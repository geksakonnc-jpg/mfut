// presentation/MemeController.ts — MEM-02: подписка на MatchEvent → выбор мема по триггеру.
// Слой 4 (C-§5): 0 изменений core/** и MatchSim — контроллер ничего не пишет в MatchState
// (инвариант RF-01) и не влияет на hashMatchState. Детерминизм C-§4: выбор = hash(matchSeed,
// tick, eventId) — один и тот же мем в матче, повторе и Кинотеатре у всех зрителей.
// Цепочка фильтров C-§4.2: enabled → formats → rarity-гейт режима → анти-спам → окно показа
// → частота frequencyProfile[mode] → детерминированный выбор. Метрика meme_triggered.
// Luau-safe: без Map/Set/RegExp/Date.now/Math.random (rbxtsc → presentation в roblox-сборке).

import type { MatchEvent } from "../shared/contracts";
import { arraySlice, imul32, objectKeys, sortBy, strCharCodeAt } from "../shared/luau";
import type { CommentaryMeme, MemesFile, MemeBase, SituationalMeme } from "./memesCatalog";
import { TICK_HZ } from "./types";

/** Событие → триггеры мемов (C-§1: единый справочник категорий; category = trigger). */
const EVENT_TRIGGERS: Readonly<Record<string, readonly string[]>> = {
  goal: ["goal", "celebration"],
  gk_save: ["save"],
  tackle_hit: ["tackle"],
  foul: ["foul"],
  pass: ["pass"],
  half_time: ["quote"],
};

/** Окна показа (C-§4.2), с. «Сейв — до возобновления» без фазы матча не вычисляется → 3 с. */
const WINDOW_S: Readonly<Record<string, number>> = {
  goal: 1.5,
  gk_save: 3.0,
  tackle_hit: 2.0,
  foul: 2.0,
  pass: 1.5,
  half_time: 6.0,
};

/** Анти-спам minIntervalSec (C-§4.1) и maxPerMatch по ориентирам частоты за матч. */
const MODE_MIN_INTERVAL_S: Readonly<Record<string, number>> = {
  arcade: 20,
  standard: 45,
  ranked: 90,
};
const MODE_MAX_PER_MATCH: Readonly<Record<string, number>> = {
  arcade: 12,
  standard: 6,
  ranked: 2,
};

export type MemeMode = "arcade" | "standard" | "ranked" | "training";

export interface MemeControllerConfig {
  readonly matchSeed: number;
  readonly mode: MemeMode;
  readonly format: string;
  readonly situational: MemesFile<SituationalMeme>;
  readonly commentary: MemesFile<CommentaryMeme>;
}

export interface MemeShown {
  readonly id: string;
  readonly kind: "situational" | "commentary";
  readonly trigger: string;
  readonly rarity: string;
  readonly tick: number;
  /** Ключ локали: displayKey (situational) или captionKey (commentary). */
  readonly textKey: string;
}

/** Метрика meme_triggered {id, mode, format, rarity} (C-§4: серверная, для тюнинга). */
export interface MemeMetricRow {
  readonly id: string;
  readonly mode: string;
  readonly format: string;
  readonly rarity: string;
  readonly count: number;
}

export interface MemeControllerState {
  readonly metrics: readonly MemeMetricRow[];
  /** id, показанные в этом матче (анти-спам: повтор запрещён). */
  readonly usedIds: readonly string[];
  /** Тик последнего показа (minInterval). */
  readonly lastShownTick: number;
  /** Сколько мемов показано за матч (maxPerMatch). */
  readonly shownCount: number;
}

export function createMemeController(): MemeControllerState {
  return { metrics: [], usedIds: [], lastShownTick: -1000000, shownCount: 0 };
}

/**
 * Детерминированный hash(matchSeed, tick, eventId) — C-§4. FNV-подобный раунд на imul32;
 * одинаковые аргументы → одинаковый результат в матче/повторе/Кинотеатре, любой рантайм.
 */
export function memeEventHash(matchSeed: number, tick: number, eventId: string): number {
  let h = 2166136261;
  const mix = (v: number): void => {
    h = imul32(h ^ (v >>> 0), 16777619) >>> 0;
  };
  mix(matchSeed);
  mix(tick);
  for (let i = 0; i < eventId.size(); i++) {
    mix(strCharCodeAt(eventId, i));
  }
  // Финальная сглаживающая смесь (avalanche) — 2 раунда.
  h = (h ^ (h >>> 15)) >>> 0;
  h = imul32(h, 2246822519) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  return h >>> 0;
}

function fpValue(m: MemeBase, mode: MemeMode): number {
  if (mode === "training") return 0;
  if (mode === "arcade") return m.frequencyProfile.arcade;
  if (mode === "standard") return m.frequencyProfile.standard;
  return m.frequencyProfile.ranked;
}

/** Проходит ли мем фильтры C-§4.2 до шанса (enabled/formats/rarity-гейт/анти-спам). */
function passesFilters(
  m: MemeBase,
  cfg: MemeControllerConfig,
  state: MemeControllerState,
): boolean {
  if (m.enabled !== true) return false;
  if (m.formats.indexOf(cfg.format) < 0) return false;
  // Rarity-гейт ranked (C-§4.1): только epic/legendary, blunder выкл.
  if (cfg.mode === "ranked") {
    if (m.category === "blunder") return false;
    if (m.rarity !== "epic" && m.rarity !== "legendary") return false;
  }
  // Частота режима: fp=0 (training/ranked-common) → никогда.
  if (fpValue(m, cfg.mode) <= 0) return false;
  // Анти-спам: id уже показан в матче.
  if (state.usedIds.indexOf(m.id) >= 0) return false;
  return true;
}

function metricIndex(metrics: readonly MemeMetricRow[], id: string): number {
  for (let i = 0; i < metrics.size(); i++) {
    if ((metrics[i] as MemeMetricRow).id === id) return i;
  }
  return -1;
}

/**
 * Обработка пачки событий. Чистая: state не мутируется, новый state + shown[].
 * events — свежие события (от HUD/сима), nowTick — тик вызова (окно показа C-§4.2).
 */
export function onMatchEvents(
  state: MemeControllerState,
  cfg: MemeControllerConfig,
  events: readonly MatchEvent[],
  nowTick: number,
): { readonly state: MemeControllerState; readonly shown: readonly MemeShown[] } {
  let s = state;
  const shown: MemeShown[] = [];

  const maxPerMatch = MODE_MAX_PER_MATCH[cfg.mode] ?? 0;
  const minIntervalTicks = (MODE_MIN_INTERVAL_S[cfg.mode] ?? 3600) * TICK_HZ;

  for (let ei = 0; ei < events.size(); ei++) {
    const ev = events[ei] as MatchEvent;
    if (s.shownCount >= maxPerMatch) break;
    const triggers = EVENT_TRIGGERS[ev.type];
    if (triggers === undefined) continue;

    // Окно показа (C-§4.2): событие уже должно быть свежим относительно nowTick.
    const windowTicks = (WINDOW_S[ev.type] ?? 1.5) * TICK_HZ;
    if (nowTick - ev.tick > windowTicks) continue;
    // Анти-спам: minInterval от последнего показа.
    if (ev.tick - s.lastShownTick < minIntervalTicks) continue;

    // Кандидаты: оба каталога, триггер совпал, фильтры прошли.
    const cands: Array<{ m: MemeBase; kind: "situational" | "commentary" }> = [];
    for (let i = 0; i < cfg.situational.memes.size(); i++) {
      const m = cfg.situational.memes[i] as SituationalMeme;
      if (triggers.indexOf(m.trigger) >= 0 && passesFilters(m, cfg, s)) {
        cands.push({ m, kind: "situational" });
      }
    }
    for (let i = 0; i < cfg.commentary.memes.size(); i++) {
      const m = cfg.commentary.memes[i] as CommentaryMeme;
      if (triggers.indexOf(m.trigger) >= 0 && passesFilters(m, cfg, s)) {
        cands.push({ m, kind: "commentary" });
      }
    }
    if (cands.size() === 0) continue;

    // Детерминированный hash события (eventId: type+tick+индекс в пачке).
    const h = memeEventHash(cfg.matchSeed, ev.tick, `${ev.type}:${ev.tick}:${ei}`);

    // Частота frequencyProfile[mode]: шанс показа.
    const chance = (h % 10000) / 10000;
    let maxFp = 0;
    for (let i = 0; i < cands.size(); i++) {
      const fp = fpValue((cands[i] as { m: MemeBase; kind: "situational" | "commentary" }).m, cfg.mode);
      if (fp > maxFp) maxFp = fp;
    }
    if (chance >= maxFp) continue;

    // Детерминированный выбор: сортировка по id → индекс из старшего слова hash.
    sortBy(cands, (a, b) => (a.m.id < b.m.id ? -1 : a.m.id > b.m.id ? 1 : 0));
    const idx = (h >>> 16) % cands.size();
    const pick = cands[idx] as { m: MemeBase; kind: "situational" | "commentary" };

    // Применение показа.
    const textKey =
      pick.kind === "situational"
        ? ((pick.m as SituationalMeme).displayKey ?? "")
        : ((pick.m as CommentaryMeme).captionKey ?? "");
    shown.push({
      id: pick.m.id,
      kind: pick.kind,
      trigger: pick.m.trigger,
      rarity: pick.m.rarity,
      tick: ev.tick,
      textKey,
    });

    const used = arraySlice(s.usedIds);
    used.push(pick.m.id);
    const mi = metricIndex(s.metrics, pick.m.id);
    const metrics = arraySlice(s.metrics);
    if (mi >= 0) {
      const row = metrics[mi] as MemeMetricRow;
      metrics[mi] = { ...row, count: row.count + 1 };
    } else {
      metrics.push({
        id: pick.m.id,
        mode: cfg.mode,
        format: cfg.format,
        rarity: pick.m.rarity,
        count: 1,
      });
    }
    s = {
      metrics,
      usedIds: used,
      lastShownTick: ev.tick,
      shownCount: s.shownCount + 1,
    };
  }
  return { state: s, shown };
}

/** Развёртка метрики в строки {id, mode, format, rarity} (серверная, C-§4). */
export function metricRows(state: MemeControllerState): readonly MemeMetricRow[] {
  return state.metrics;
}

/** Все ключи режимов частоты (для C12/MEM-04). */
export const FREQUENCY_MODE_KEYS = ["arcade", "standard", "ranked"] as const;

/** Длина справочника триггеров (экспорт для тестов). */
export function eventTriggerCount(): number {
  return objectKeys(EVENT_TRIGGERS).size();
}

/** Триггеры мемов для типа события (C12 «Тест триггера» использует тот же маппинг). */
export function triggersForEvent(eventType: string): readonly string[] {
  const t = EVENT_TRIGGERS[eventType];
  return t !== undefined ? t : [];
}
