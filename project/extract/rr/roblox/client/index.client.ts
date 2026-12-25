// roblox/client/index.client.ts — клиентская точка входа Roblox Arcade MVP.
// Камера (LookAheadRig), интерполяция (SnapshotBuffer), HUD/маркеры (RobloxUI),
// ввод (ArcadeInput) → RemoteEvent `input` (InputFrame без playerId).
// Транспорт/сессия (R1 part 2.1): tick/full, resync по структурному расхождению tick,
// D13 — рендер не стартует до первого full; full — снап позиций только при первом входе,
// ответе на resync или структурном расхождении (совпавший full обновляет часы/ростер без снапа).
// Клиент не считает физику/столкновения/голы и не хранит игровое состояние, кроме буфера снимков.

import {
  CONTRACT_VERSION,
  type MatchEvent,
  type MatchSnapshot,
  type PlayerSnap,
  type TeamId,
  type Vec3,
} from "../../shared/contracts";
import { LookAheadRig } from "../../presentation/LookAheadRig";
import { SnapshotBuffer } from "../../presentation/SnapshotBuffer";
import { TICK_HZ } from "../../presentation/types";
import { isNil } from "../../shared/luau";
import { getClientRemotes, type ArcadeSnapshot, type ClientInputPacket } from "../shared/Remotes";
import { ClientRenderGate } from "../shared/RenderGate";
import { advanceSendClock } from "../shared/ArcadeInputQueue";
import {
  ARCADE_BALL_SNAP_DIST_M,
  ARCADE_INPUT_SEND_HZ,
  ARCADE_PLAYER_SNAP_DIST_M,
  ARCADE_RESYNC_GAP_TICKS,
  ARCADE_SNAPSHOT_INTERVAL_TICKS,
  isTickRegression,
  nextU32Seq,
  u32ForwardDelta,
} from "../shared/init.shared";
import {
  METRICS,
  maybeReportMetrics,
  noteButtonPress,
  noteFrameTiming,
  noteHolBreak,
  noteJerkSnap,
  noteSnapReason,
  noteSnapshotApplied,
  noteVisualBudget,
} from "../shared/Metrics";
import { ArcadeInput, getArcadeHints, resolveArcadeContext, type ArcadeContext } from "./ArcadeInput";
import { QualityController } from "./QualityController";
import { RobloxUI, type RobloxUIHooks } from "./RobloxUI";
import { ScenePerfRuntime } from "./ScenePerfRuntime";

interface OwnSlot {
  id: number;
  teamId: TeamId;
}

function readOwnSlot(player: Player): OwnSlot | undefined {
  const idAttr = player.GetAttribute("MutangolPlayerId");
  if (!typeIs(idAttr, "number")) return undefined;
  const teamAttr = player.GetAttribute("MutangolTeamId");
  const teamId: TeamId = typeIs(teamAttr, "number") && teamAttr === 1 ? 1 : 0;
  return { id: idAttr, teamId };
}

function findPlayerSnap(players: readonly PlayerSnap[], id: number): PlayerSnap | undefined {
  for (let i = 0; i < players.size(); i++) {
    const p = players[i];
    if (p !== undefined && p.id === id) return p;
  }
  return undefined;
}

function dist3(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Пороги рывка: мяч > 4.5 м, игрок > 2.5 м → snap позиций (не lerp). */
function exceedsJerkThreshold(prev: MatchSnapshot | undefined, nextS: ArcadeSnapshot): boolean {
  if (prev === undefined) return false;
  if (dist3(prev.ball.pos, nextS.ball.pos) > ARCADE_BALL_SNAP_DIST_M) return true;
  for (let i = 0; i < nextS.players.size(); i++) {
    const p = nextS.players[i];
    if (p === undefined) continue;
    const old = findPlayerSnap(prev.players, p.id);
    if (old !== undefined && dist3(old.pos, p.pos) > ARCADE_PLAYER_SNAP_DIST_M) return true;
  }
  return false;
}

/** Детализация порогов D5 для метрик (вызывается только при METRICS; snap-решение не меняет). */
function jerkDetails(prev: MatchSnapshot | undefined, nextS: ArcadeSnapshot): { ball: boolean; players: number } {
  if (prev === undefined) return { ball: false, players: 0 };
  const ball = dist3(prev.ball.pos, nextS.ball.pos) > ARCADE_BALL_SNAP_DIST_M;
  let players = 0;
  for (let i = 0; i < nextS.players.size(); i++) {
    const p = nextS.players[i];
    if (p === undefined) continue;
    const old = findPlayerSnap(prev.players, p.id);
    if (old !== undefined && dist3(old.pos, p.pos) > ARCADE_PLAYER_SNAP_DIST_M) players += 1;
  }
  return { ball, players };
}

function bootstrap(): void {
  const players = game.GetService("Players");
  const localPlayer = players.LocalPlayer;
  const remotes = getClientRemotes();

  const buffer = new SnapshotBuffer();
  const rig = new LookAheadRig();
  const input = new ArcadeInput();

  let lastSnapshotLocalMs = 0;
  let hintsKey = "";
  let sendAccum = 0;
  let localTick = 0;
  let localSeq = 0;
  let lastBotSeed: number | undefined = undefined;

  // D13/структурный resync: рендер не стартует до первого full (hasFull — внутри ClientRenderGate).
  const renderGate = new ClientRenderGate();
  let lastAppliedTick = -1;
  let awaitingResyncFull = false;
  let lastResyncRequestMs = -1;

  // H10.6: профиль качества из токенов (Low по умолчанию на мобилках), p95-авто-деградация.
  const quality = new QualityController();

  // Стик: экранные оси (nx вправо, nz вниз) → мировые (X — длина, Z — ширина).
  // Камера смотрит вдоль +X, поэтому «вверх» экрана = +X, «вправо» = +Z.
  const uiHooks: RobloxUIHooks = {
    onStick: (x, z) => {
      input.setStick(-z, x);
    },
    onButtonDown: (b) => {
      input.press(b);
      if (METRICS) noteButtonPress(os.clock());
    },
    onButtonUp: (b) => {
      input.release(b);
    },
    onSwipe: (dx, dz) => {
      input.swipe(-dz, dx);
    },
    onSelectMode: (mode, formatId) => {
      remotes.control.FireServer({ action: "selectMode", mode, formatId });
    },
    onRematch: () => {
      remotes.control.FireServer({ action: "rematch" });
    },
  };
  // Безопасная привязка хуков качества (RobloxUI H10-C подхватывает их после слияния).
  const hooksRecord = uiHooks as unknown as Record<string, unknown>;
  hooksRecord["onQualityChange"] = (raw: string) => {
    quality.setQuality(raw);
  };
  hooksRecord["getQuality"] = () => quality.getQuality();
  const ui = new RobloxUI(localPlayer, uiHooks);
  const scenePerf = new ScenePerfRuntime(quality);
  quality.onChange(() => {
    scenePerf.enforceSoundLimit();
  });

  function computeContext(): ArcadeContext | undefined {
    // Наблюдатель (1.11): ввод не отправляется, геометрия/слот не нужны.
    if (localPlayer.GetAttribute("MutangolSpectating") === true) return undefined;
    const own = readOwnSlot(localPlayer);
    if (own === undefined) return undefined;
    const snap = buffer.latest as ArcadeSnapshot | undefined;
    if (snap === undefined || snap.geometry === undefined) return undefined;
    return resolveArcadeContext(snap, own.id, own.teamId, input.isSprintHeld(), snap.geometry);
  }

  function updateHints(ctx: ArcadeContext): void {
    const key = ctx.passIntent + "|" + ctx.shotIntent + "|" + ctx.tackleIntent;
    if (key === hintsKey) return;
    hintsKey = key;
    ui.setHints(getArcadeHints(ctx));
  }

  function requestResync(): void {
    const nowMs = os.clock() * 1000;
    // Анти-спам: повторный структурный запрос не чаще 500 мс.
    if (awaitingResyncFull && lastResyncRequestMs >= 0 && nowMs - lastResyncRequestMs < 500) return;
    lastResyncRequestMs = nowMs;
    awaitingResyncFull = true;
    remotes.resync.FireServer();
  }

  remotes.snapshot.OnClientEvent.Connect((snapshot: ArcadeSnapshot, events: MatchEvent[]) => {
    if (snapshot.contractVersion !== CONTRACT_VERSION) {
      warn("[Mutangol] contractVersion mismatch: " + tostring(snapshot.contractVersion));
      return;
    }

    // Наблюдение HOL на клиенте: только неструктурные пропуски снапшотов
    // (tickDelta > 3 и <= ARCADE_RESYNC_GAP_TICKS). Разрыв > 10 — структурный resync
    // (snapStructural), в holBreaks не дублируется; решение не меняет.
    if (METRICS && lastAppliedTick >= 0 && !isTickRegression(snapshot.tick, lastAppliedTick)) {
      const obsTickDelta = u32ForwardDelta(snapshot.tick, lastAppliedTick);
      if (obsTickDelta > ARCADE_SNAPSHOT_INTERVAL_TICKS && obsTickDelta <= ARCADE_RESYNC_GAP_TICKS) {
        let missing = math.floor((obsTickDelta - 1) / ARCADE_SNAPSHOT_INTERVAL_TICKS);
        if (missing < 1) missing = 1;
        noteHolBreak("tick", missing, os.clock());
      }
    }

    const decision = renderGate.acceptSnapshot(snapshot.full === true);
    if (!decision.apply) return; // D13: до первого full не-full игнорируем

    const isFull = snapshot.full === true;
    const hasSeed = isFull && snapshot.botSeed !== undefined;
    // Новый матч/рематч/selectMode (1.2): full с новым botSeed — сброс локальной эпохи ввода.
    const seedChanged = hasSeed && (lastBotSeed === undefined || snapshot.botSeed !== lastBotSeed);
    const epochReset = decision.firstFull || seedChanged;

    let snapPositions = false;
    if (epochReset) {
      if (hasSeed) lastBotSeed = snapshot.botSeed;
      snapPositions = true;
      localTick = 0;
      localSeq = 0;
      sendAccum = 0;
      input.releaseAll();
      input.clearQueued();
      awaitingResyncFull = false;
      lastResyncRequestMs = -1;
      ui.resetResyncTracking();
      if (METRICS) noteSnapReason(decision.firstFull ? "first" : "resync");
    } else {
      // Единственные триггеры resync — структурные: разрыв tick > 10 или регрессия tick.
      let structuralMismatch = false;
      if (lastAppliedTick >= 0) {
        if (isTickRegression(snapshot.tick, lastAppliedTick)) {
          structuralMismatch = true;
        } else if (u32ForwardDelta(snapshot.tick, lastAppliedTick) > ARCADE_RESYNC_GAP_TICKS) {
          structuralMismatch = true;
        }
      }
      if (structuralMismatch) {
        snapPositions = true; // (в) структурное расхождение
        if (METRICS) noteSnapReason("structural");
        requestResync();
      } else if (isFull && awaitingResyncFull) {
        snapPositions = true; // (б) ответ на resync
        awaitingResyncFull = false;
        if (METRICS) noteSnapReason("resync");
      } else if (exceedsJerkThreshold(buffer.latest, snapshot)) {
        snapPositions = true; // порог рывка мяча/игрока → snap, не lerp
        if (METRICS) {
          const jd = jerkDetails(buffer.latest, snapshot);
          noteJerkSnap(jd.ball, jd.players);
        }
      }
      // Иначе full совпал с локальным → обновляем часы/ростер БЕЗ снапа позиций.
    }

    const batch = isNil(events) ? [] : events;
    if (snapPositions) buffer.clear();
    buffer.push(snapshot);
    lastAppliedTick = snapshot.tick;
    lastSnapshotLocalMs = os.clock() * 1000;
    // Наблюдатель (1.11): UI показывает статус наблюдателя, ввод не шлётся.
    ui.setObserver(localPlayer.GetAttribute("MutangolSpectating") === true);
    ui.update(snapshot, batch);
    const ctx = computeContext();
    if (ctx !== undefined) updateHints(ctx);
    if (METRICS) {
      const appliedClock = os.clock();
      noteSnapshotApplied(appliedClock);
      maybeReportMetrics("client", appliedClock);
    }
  });

  const runService = game.GetService("RunService");
  runService.RenderStepped.Connect((dt: number) => {
    if (!renderGate.isRenderAllowed()) return; // D13: рендер не стартует до первого full
    const latest = buffer.latest;
    if (latest === undefined) return;

    // Оценка времени рендера на шкале тиков сервера (интерполяция между prev и latest).
    const localNowMs = os.clock() * 1000;
    const renderTimeMs =
      (latest.tick - ARCADE_SNAPSHOT_INTERVAL_TICKS) * (1000 / TICK_HZ) + math.max(0, localNowMs - lastSnapshotLocalMs);
    const frameMs = dt * 1000;
    quality.noteFrameMs(frameMs);
    const view = buffer.sample(renderTimeMs);
    const camera = game.GetService("Workspace").CurrentCamera;
    if (view !== undefined) {
      const cam = rig.update(view, dt, latest);
      if (camera !== undefined) {
        camera.CameraType = Enum.CameraType.Scriptable;
        camera.CFrame = CFrame.lookAt(
          new Vector3(cam.pos.x, cam.pos.y, cam.pos.z),
          new Vector3(cam.lookAt.x, cam.lookAt.y, cam.lookAt.z),
        );
        camera.FieldOfView = cam.fovDeg;
      }
      ui.applyVisuals(view);
      // H10.6: culling/LOD маркеров, пул частиц и бюджеты — только визуал (D13 уже пройден).
      scenePerf.applyFrame(view, camera, dt);
    }
    if (METRICS) {
      noteFrameTiming(frameMs, quality.getP95FrameMs());
      const budget = quality.getEffectiveBudget();
      const stats = scenePerf.getObjectStats();
      noteVisualBudget({
        quality: quality.getQuality(),
        particlesActive: scenePerf.getActiveParticles(),
        particlesMax: budget.maxParticles,
        sceneObjectsVisible: stats.visible,
        sceneObjectsTotal: stats.total,
        degradedSteps: quality.getAppliedSteps(),
      });
    }

    // Часы HUD: tick + elapsed с интерполяцией между обновлениями (in_play растёт только в in_play).
    const elapsedTicks = math.max(0, ((localNowMs - lastSnapshotLocalMs) / 1000) * TICK_HZ);
    const extra = latest.phase === "in_play" ? math.min(elapsedTicks, ARCADE_SNAPSHOT_INTERVAL_TICKS) : 0;
    ui.setClockTicks(latest.clock.inPlayTicks + extra);

    // Отправка кадров ввода 30 Гц (1.1); на один пакет — один buildFrame (пульсы D,0,D не теряются).
    const clk = advanceSendClock(sendAccum, dt, ARCADE_INPUT_SEND_HZ);
    sendAccum = clk.accum;
    let sendCount = clk.count;
    if (sendCount > 4) sendCount = 4; // защита от всплеска после долгого кадра
    for (let i = 0; i < sendCount; i++) {
      const ctx = computeContext();
      if (ctx === undefined) break; // наблюдатель/нет геометрии — ввод не отправляется
      updateHints(ctx);
      localTick += 1;
      localSeq = nextU32Seq(localSeq); // u32 wrap-safe seq (сравнение — на сервере)
      const frame: ClientInputPacket = input.buildFrame(ctx, localTick, localSeq);
      remotes.input.FireServer(frame);
    }
  });
}

bootstrap();
