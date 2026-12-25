// roblox/shared/Metrics.ts — лёгкая инструментация H4a/H4b (только наблюдение, транспорт не меняет).
// Всё под флагом METRICS: при false функции возвращаются сразу, счётчики/логи не работают.
// Luau/roblox-ts-совместимо: без Node API, Set/Map/RegExp/Math.random/Date.now; только массивы и Record.
//
// Счётчики:
// - D5 snap: snapD5 — число snap-срабатываний по порогам (мяч > 4.5 м / игрок > 2.5 м),
//   snapD5Ball — из них с превышением мяча, snapD5Players — с превышением хотя бы одного игрока,
//   snapD5PlayerCount — суммарное число игроков, превысивших порог.
//   Также счётчики причин snap: first / structural / resync.
// - HOL (сервер, основной счётчик, с поправкой на rate-limit):
//     expectedDelta = 1 + droppedSinceAccept,
//     где droppedSinceAccept — пакеты, отброшенные rate-limit (или проигнорированные
//     в dead/set_piece) с момента последнего принятого seq.
//     Разрыв = u32ForwardDelta(packet.seq, lastSeq) > expectedDelta;
//     missing = seqDelta - expectedDelta.
//   HOL (клиент, по снапшотам): только неструктурные пропуски:
//     tickDelta > SNAPSHOT_INTERVAL_TICKS (3) и tickDelta <= RESYNC_GAP_TICKS (10);
//     missing = max(1, floor((tickDelta - 1) / 3)).
//     tickDelta > 10 — структурный resync (snapStructural), в HOL не дублируется.
//   Каждое событие пишется в скользящее окно 120 с; holAlert = в окне >= 3 разрывов.
//   holAlert пересчитывается при prune окна (в noteHolBreak и reportMetrics).
//   holAlertCount — число переходов в состояние тревоги.
// - p95 «кнопка → вид»: метка os.clock() на нажатии кнопки, при применении снапшота
//   задержки (мс) добавляются в массив; p95 = отсортированная копия, индекс ceil(0.95*n)-1.
// - full-пакет: прокси размера JSONEncode(snap) + string.len (точные байты — Studio Network panel).
//
// Модуль раздельный в Luau VM клиента и сервера (отдельные экземпляры состояния).

import { arraySlice, sortBy } from "../../shared/luau";

/** Главный выключатель инструментации. false → никаких вычислений и логов. */
export const METRICS = true;

/** Период периодического [Metrics]-отчёта, с. */
export const METRICS_REPORT_INTERVAL_SEC = 5;
/** Окно подсчёта HOL-разрывов, с. */
export const METRICS_HOL_WINDOW_SEC = 120;
/** Порог числа HOL-разрывов в окне для тревоги. */
export const METRICS_HOL_BREAKS_ALERT = 3;
/** Максимум хранимых задержек p95 (старые вытесняются). */
export const METRICS_MAX_LATENCIES = 4096;
/** Максимум ожидающих нажатий (старые вытесняются). */
export const METRICS_MAX_PENDING_PRESSES = 64;
/** Время жизни ожидающего нажатия, с (старше — отбрасывается без замера). */
export const METRICS_PENDING_PRESS_TTL_SEC = 5;
/** Периодический отчёт сервера: раз в N тиков (при 60 Гц = 5 с). */
export const METRICS_SERVER_REPORT_EVERY_TICKS = 300;

// Luau-глобал JSONEncode отсутствует в декларациях @rbxts/types; вызов только через pcall.
declare function JSONEncode(value: unknown): string;

// ─────────────── Счётчики snap D5 и причин ───────────────
let snapApplied = 0;
let snapFirst = 0;
let snapStructural = 0;
let snapResync = 0;
let snapD5 = 0;
let snapD5Ball = 0;
let snapD5Players = 0;
let snapD5PlayerCount = 0;

// ─────────────── HOL-разрывы ───────────────
let holBreaksTotal = 0;
let holMissingTotal = 0;
let holAlert = false;
let holAlertCount = 0;
const holBreakClocks: number[] = [];

// ─────────────── p95 «кнопка → вид» ───────────────
const pendingPressClocks: number[] = [];
const latenciesMs: number[] = [];
let buttonPresses = 0;
let latencySamples = 0;

// ─────────────── Full-пакет ───────────────
let fullCount = 0;
let lastFullBytes = -1;

// ─────────────── Визуальные метрики H10.6 (аддитивно) ───────────────
/** Снимок визуального бюджета/сцены для [Metrics] (качество, частицы, объекты, шаги деградации). */
export interface VisualMetricsState {
  readonly quality: string;
  readonly particlesActive: number;
  readonly particlesMax: number;
  readonly sceneObjectsVisible: number;
  readonly sceneObjectsTotal: number;
  readonly degradedSteps: readonly string[];
}

let visualFrames = 0;
let visualFrameMsSum = 0;
let lastFrameP95Ms = 0;
let lastVisualState: VisualMetricsState = {
  quality: "",
  particlesActive: 0,
  particlesMax: 0,
  sceneObjectsVisible: 0,
  sceneObjectsTotal: 0,
  degradedSteps: [],
};

let lastReportClock = -1;

function pruneHolWindow(nowSec: number): void {
  const cutoff = nowSec - METRICS_HOL_WINDOW_SEC;
  const arr = holBreakClocks;
  let write = 0;
  for (let i = 0; i < arr.size(); i++) {
    const t = arr[i];
    if (t >= cutoff) {
      arr[write] = t;
      write += 1;
    }
  }
  while (arr.size() > write) arr.pop();
  // Пересчёт тревоги по актуальному окну (снятие без инкремента holAlertCount).
  if (holAlert && arr.size() < METRICS_HOL_BREAKS_ALERT) holAlert = false;
}

function prunePendingPressClocks(nowSec: number): void {
  const cutoff = nowSec - METRICS_PENDING_PRESS_TTL_SEC;
  const arr = pendingPressClocks;
  let write = 0;
  for (let i = 0; i < arr.size(); i++) {
    const t = arr[i];
    if (t >= cutoff) {
      arr[write] = t;
      write += 1;
    }
  }
  while (arr.size() > write) arr.pop();
  while (arr.size() > METRICS_MAX_PENDING_PRESSES) arr.shift();
}

/** Наблюдение HOL-разрыва: kind = "seq" | "tick", missing — оценка пропущенных пакетов/снапшотов. */
export function noteHolBreak(kind: string, missing: number, nowSec: number): void {
  if (!METRICS) return;
  holBreaksTotal += 1;
  if (missing > 0) holMissingTotal += missing;
  holBreakClocks.push(nowSec);
  pruneHolWindow(nowSec);
  const inWindow = holBreakClocks.size();
  if (inWindow >= METRICS_HOL_BREAKS_ALERT) {
    if (!holAlert) {
      holAlert = true;
      holAlertCount += 1;
      print(
        "[Metrics] HOL alert: " +
          tostring(inWindow) +
          " breaks in " +
          tostring(METRICS_HOL_WINDOW_SEC) +
          "s (last=" +
          kind +
          ", missing=" +
          tostring(missing) +
          ")",
      );
    }
  } else {
    holAlert = false;
  }
}

/** Причина snap позиций (first / structural / resync). */
export function noteSnapReason(reason: string): void {
  if (!METRICS) return;
  if (reason === "first") snapFirst += 1;
  else if (reason === "structural") snapStructural += 1;
  else if (reason === "resync") snapResync += 1;
}

/** D5 snap по порогам рывка: мяч > 4.5 м, игроки > 2.5 м (наблюдение, решение принято вызывающим). */
export function noteJerkSnap(ballExceeded: boolean, playerExceededCount: number): void {
  if (!METRICS) return;
  snapD5 += 1;
  if (ballExceeded) snapD5Ball += 1;
  if (playerExceededCount > 0) snapD5Players += 1;
  if (playerExceededCount > 0) snapD5PlayerCount += playerExceededCount;
}

/** Метка нажатия кнопки (os.clock, сек). */
export function noteButtonPress(nowSec: number): void {
  if (!METRICS) return;
  buttonPresses += 1;
  pendingPressClocks.push(nowSec);
  prunePendingPressClocks(nowSec);
}

/** Применение снапшота/кадра: закрывает ожидающие нажатия и копит задержки (мс). */
export function noteSnapshotApplied(nowSec: number): void {
  if (!METRICS) return;
  snapApplied += 1;
  prunePendingPressClocks(nowSec);
  if (pendingPressClocks.size() === 0) return;
  for (let i = 0; i < pendingPressClocks.size(); i++) {
    let ms = (nowSec - pendingPressClocks[i]) * 1000;
    if (ms < 0) ms = 0;
    latenciesMs.push(ms);
    latencySamples += 1;
    if (latenciesMs.size() > METRICS_MAX_LATENCIES) latenciesMs.shift();
  }
  while (pendingPressClocks.size() > 0) pendingPressClocks.pop();
}

/** p95: отсортированная копия, индекс ceil(0.95*n)-1 (0 при пустом массиве). */
export function computeP95(values: readonly number[]): number {
  const n = values.size();
  if (n <= 0) return 0;
  const sorted = arraySlice(values, 0);
  sortBy(sorted, (a, b) => a - b);
  let idx = math.ceil(0.95 * n) - 1;
  if (idx < 0) idx = 0;
  if (idx >= n) idx = n - 1;
  return sorted[idx];
}

/** Прокси размера full-пакета: JSONEncode + string.len; -1 при недоступности/ошибке. */
export function estimateJsonBytes(value: unknown): number {
  if (!METRICS) return -1;
  const [ok, res] = pcall(() => JSONEncode(value));
  if (!ok) return -1;
  if (typeIs(res, "string")) return res.size();
  return -1;
}

/** Лог прокси-размера full-пакета: `[Metrics] fullSizeBytes=...`. */
export function noteFullSnapshotSize(snapshot: unknown): number {
  if (!METRICS) return -1;
  fullCount += 1;
  const bytes = estimateJsonBytes(snapshot);
  if (bytes >= 0) lastFullBytes = bytes;
  print("[Metrics] fullSizeBytes=" + tostring(bytes) + " (proxy=JSONEncode)");
  return bytes;
}

/** Кадр рендера: копит интервальную fps-статистику и последний p95 кадра (мс). */
export function noteFrameTiming(frameMs: number, p95FrameMs: number): void {
  if (!METRICS) return;
  if (!(frameMs > 0)) return;
  visualFrames += 1;
  visualFrameMsSum += frameMs;
  if (p95FrameMs >= 0) lastFrameP95Ms = p95FrameMs;
}

/** Текущее состояние визуального бюджета/сцены для периодического [Metrics]-отчёта. */
export function noteVisualBudget(state: VisualMetricsState): void {
  if (!METRICS) return;
  lastVisualState = {
    quality: state.quality,
    particlesActive: state.particlesActive,
    particlesMax: state.particlesMax,
    sceneObjectsVisible: state.sceneObjectsVisible,
    sceneObjectsTotal: state.sceneObjectsTotal,
    degradedSteps: arraySlice(state.degradedSteps, 0),
  };
}

function round1(v: number): number {
  return math.floor(v * 10 + 0.5) / 10;
}

/** Отчёт `[Metrics]` по текущему состоянию (сбрасывает только окно HOL по времени). */
export function reportMetrics(tag: string, nowSec: number): void {
  if (!METRICS) return;
  pruneHolWindow(nowSec);
  prunePendingPressClocks(nowSec);
  const p95 = computeP95(latenciesMs);
  const avgFrameMs = visualFrames > 0 ? visualFrameMsSum / visualFrames : 0;
  const fps = avgFrameMs > 0 ? 1000 / avgFrameMs : 0;
  let degradedText = "none";
  if (lastVisualState.degradedSteps.size() > 0) {
    degradedText = "";
    for (let i = 0; i < lastVisualState.degradedSteps.size(); i++) {
      degradedText += (i > 0 ? "|" : "") + lastVisualState.degradedSteps[i];
    }
  }
  print(
    "[Metrics] " +
      tag +
      " snapsApplied=" +
      tostring(snapApplied) +
      " snapD5=" +
      tostring(snapD5) +
      " snapBall=" +
      tostring(snapD5Ball) +
      " snapPlayerEvents=" +
      tostring(snapD5Players) +
      " snapPlayerCount=" +
      tostring(snapD5PlayerCount) +
      " snapFirst=" +
      tostring(snapFirst) +
      " snapStructural=" +
      tostring(snapStructural) +
      " snapResync=" +
      tostring(snapResync) +
      " holBreaksTotal=" +
      tostring(holBreaksTotal) +
      " holMissingTotal=" +
      tostring(holMissingTotal) +
      " holBreaks2m=" +
      tostring(holBreakClocks.size()) +
      " holAlert=" +
      tostring(holAlert) +
      " holAlertCount=" +
      tostring(holAlertCount) +
      " press=" +
      tostring(buttonPresses) +
      " latSamples=" +
      tostring(latencySamples) +
      " p95Ms=" +
      tostring(round1(p95)) +
      " fullCount=" +
      tostring(fullCount) +
      " fullSizeBytes=" +
      tostring(lastFullBytes) +
      " quality=" +
      (lastVisualState.quality.size() > 0 ? lastVisualState.quality : "unknown") +
      " fps=" +
      tostring(round1(fps)) +
      " frameP95Ms=" +
      tostring(round1(lastFrameP95Ms)) +
      " particles=" +
      tostring(lastVisualState.particlesActive) +
      " particlesMax=" +
      tostring(lastVisualState.particlesMax) +
      " sceneObjects=" +
      tostring(lastVisualState.sceneObjectsVisible) +
      " sceneObjectsTotal=" +
      tostring(lastVisualState.sceneObjectsTotal) +
      " degradedSteps=" +
      degradedText,
  );
  visualFrames = 0;
  visualFrameMsSum = 0;
}

/** Периодический отчёт (не чаще METRICS_REPORT_INTERVAL_SEC). */
export function maybeReportMetrics(tag: string, nowSec: number): void {
  if (!METRICS) return;
  if (lastReportClock >= 0 && nowSec - lastReportClock < METRICS_REPORT_INTERVAL_SEC) return;
  lastReportClock = nowSec;
  reportMetrics(tag, nowSec);
}
