// presentation/HudBridge.ts — слой 4: MatchSnapshot + MatchEvent[] → HudSnapshot для UI.
// Чистый TS (без движков, без React/DOM, без core/). Никакой физики/голов/таймера своей логикой:
// score/clock/half/tactic/players/ball берутся ровно из снимка, баннер — из событий ядра.

import type {
  ControlPreset,
  HudCharge,
  HudPassTarget,
  HudSnapshot,
  MatchClock,
  MatchEvent,
  MatchEventType,
  MatchSnapshot,
  Phase,
  SetPieceSubstate,
  TeamId,
  U16,
  U32,
} from "../shared/contracts";
import { LUA_NIL, isNil } from "../shared/luau";
import { TICK_HZ } from "./types";

/**
 * Порог перезаряда обычного удара (F4): config/player.json → shot_assist.safe_charge_cap = 0.85.
 * То же значение экспортирует client/polygon/PolygonScene.ts (SAFE_CHARGE_CAP); здесь оно не
 * импортируется из client/, чтобы presentation/ не зависел от client/ — арифметика строго > (F4).
 */
export const SAFE_CHARGE_CAP_DEFAULT = 0.85;
/**
 * Порог перезаряда пенальти (contracts.ts HudCharge: «Для пенальти safeCap = 0.90»):
 * config/gameplay.json → set_pieces.penalty.overcharge_threshold = 0.9.
 */
export const PENALTY_SAFE_CHARGE_CAP = 0.9;

/** Сколько тиков (от snap.tick) баннер события остаётся на экране. 90 тиков = 1.5 с при TICK_HZ. */
export const DEFAULT_BANNER_TTL_TICKS: U32 = 90;

/** Подписи баннера на русском (по типу события ядра). */
const BANNER_TEXT: Record<MatchEventType, string> = {
  kickoff: "Розыгрыш",
  goal: "ГОЛ!",
  out_touch: "Аут",
  out_goal_left: "Аут у ворот",
  out_goal_right: "Аут у ворот",
  goal_kick: "Удар от ворот",
  foul: "Фол",
  penalty: "Пенальти!",
  ball_held_gk: "Мяч у вратаря",
  half_time: "Перерыв",
  full_time: "Матч окончен",
  ball_kick: "Удар",
  pass: "Пас",
  shot: "Удар!",
  tackle: "Отбор",
  tackle_hit: "Отбор",
  slide: "Подкат",
  stumble: "Спотыкание",
  knockdown: "Падение",
  post_hit: "Штанга!",
  gk_save: "Сейв!",
  gk_hold_start: "Мяч зафиксирован",
  set_piece: "Стандарт",
  substitution: "Замена",
  offside: "Офсайд",
  mutation_applied: "Мутация!",
  mutation_expired: "Мутация завершена",
};

/** Значимые для баннера события (тихие: kickoff/pass/tackle/slide/substitution — без баннера). */
const BANNER_EVENT_TYPES: readonly MatchEventType[] = [
  "goal",
  "foul",
  "penalty",
  "offside",
  "half_time",
  "full_time",
  "set_piece",
  "post_hit",
  "gk_save",
  "shot",
];

export interface HudBridgeOptions {
  /** Команда с точки зрения игрока (0 — хозяева, 1 — гости). По умолчанию 0. */
  readonly teamId?: TeamId;
  /** Контролируемый игрок: его chargeRatio и stamina берутся в приоритет. */
  readonly controlledPlayerId?: U16;
  /** Подсостояние стандарта с клиента (если известен текущий выбор). undefined — не задано. */
  readonly setPieceSubstate?: SetPieceSubstate | undefined;
  /** Время жизни баннера в тиках от snap.tick. По умолчанию DEFAULT_BANNER_TTL_TICKS. */
  readonly bannerTtlTicks?: U32;
}

function clamp01(value: number): number {
  if (value < 0) {
    return 0;
  }
  if (value > 1) {
    return 1;
  }
  return value;
}

/** Команда с точки зрения opts.teamId; если контекст не найден — консервативно "pro". */
function resolveControlPreset(snap: MatchSnapshot, teamId: TeamId): ControlPreset {
  for (let i = 0; i < snap.teamContext.size(); i++) {
    const ctx = snap.teamContext[i];
    if (ctx !== undefined && ctx.teamId === teamId) {
      return ctx.controlPreset;
    }
  }
  return "pro";
}

/**
 * charge.ratio: у контролируемого игрока (opts.controlledPlayerId), а если он не задан —
 * максимум chargeRatio среди игроков снимка (кто-то из команды заряжает удар). Снимок уже
 * хранит chargeRatio 0..1; ratio = chargeRatio (F4: isOvercharged строго ratio > safeCap).
 */
function resolveChargeRatio(snap: MatchSnapshot, controlledPlayerId: U16 | undefined): number {
  if (controlledPlayerId !== undefined) {
    for (let i = 0; i < snap.players.size(); i++) {
      const p = snap.players[i];
      if (p !== undefined && p.id === controlledPlayerId) {
        return clamp01(p.chargeRatio);
      }
    }
  }
  let max = 0;
  for (let i = 0; i < snap.players.size(); i++) {
    const p = snap.players[i];
    if (p !== undefined && p.chargeRatio > max) {
      max = p.chargeRatio;
    }
  }
  return clamp01(max);
}

function buildCharge(snap: MatchSnapshot, controlledPlayerId: U16 | undefined, isPenalty: boolean): HudCharge {
  const ratio = resolveChargeRatio(snap, controlledPlayerId);
  const safeCap = isPenalty ? PENALTY_SAFE_CHARGE_CAP : SAFE_CHARGE_CAP_DEFAULT;
  // F4: строго больше, равенство порогу — ещё не перезаряд.
  return { ratio, safeCap, isOvercharged: ratio > safeCap };
}

function buildStamina(snap: MatchSnapshot): Record<U16, number> {
  const out: Record<U16, number> = {};
  for (let i = 0; i < snap.players.size(); i++) {
    const p = snap.players[i];
    if (p !== undefined) {
      out[p.id] = clamp01(p.stamina);
    }
  }
  return out;
}

/** Последнее событие-стандарт в окне (по убыванию тика) или null. */
function lastSetPieceEvent(events: readonly MatchEvent[], snapTick: U32, ttlTicks: U32): MatchEvent | undefined {
  let best: MatchEvent | undefined = undefined;
  for (let i = 0; i < events.size(); i++) {
    const e = events[i];
    if (e === undefined || e.type !== "set_piece") {
      continue;
    }
    if (e.tick > snapTick + ttlTicks || e.tick + ttlTicks < snapTick) {
      continue;
    }
    if (best === undefined || e.tick > best.tick) {
      best = e;
    }
  }
  return best;
}

/**
 * Подсостояние стандарта: если phase !== "set_piece" → undefined. Иначе:
 * 1) явный opts.setPieceSubstate (клиентская настройка выбора направления/силы),
 * 2) "normal" — стартовое подсостояние любого стандарта (включая пенальти, contracts.ts).
 */
function resolveSetPieceSubstate(snap: MatchSnapshot, opts: HudBridgeOptions): SetPieceSubstate | undefined {
  if (snap.phase !== "set_piece") {
    return undefined;
  }
  if (opts.setPieceSubstate !== undefined) {
    return opts.setPieceSubstate;
  }
  return "normal";
}

/** Определение kind паса по последнему событию pass/shot с тем же playerId (простое правило). */
function lastPassKind(events: readonly MatchEvent[], passTargetId: U16, snapTick: U32, ttlTicks: U32): HudPassTarget["kind"] {
  let best: MatchEvent | undefined = undefined;
  for (let i = 0; i < events.size(); i++) {
    const e = events[i];
    if (e === undefined) {
      continue;
    }
    if (e.type !== "pass" && e.type !== "shot") {
      continue;
    }
    if (e.playerId !== passTargetId) {
      continue;
    }
    if (e.tick > snapTick + ttlTicks || e.tick + ttlTicks < snapTick) {
      continue;
    }
    if (best === undefined || e.tick > best.tick) {
      best = e;
    }
  }
  if (best === undefined) {
    return "none";
  }
  return best.type === "pass" ? "ground" : "none";
}

/**
 * passTarget (F8): при controlPreset "pro" маркер скрыт — playerId = nil (LUA_NIL), kind = "none".
 * В "standard"/"rookie": playerId = ball.passTargetId; kind = "ground", если последнее событие
 * pass с playerId = passTargetId в окне bannerTtlTicks; иначе "none".
 */
function buildPassTarget(
  snap: MatchSnapshot,
  events: readonly MatchEvent[],
  preset: ControlPreset,
  ttlTicks: U32,
): HudPassTarget {
  if (preset === "pro") {
    return { playerId: LUA_NIL, kind: "none" };
  }
  const id = snap.ball.passTargetId;
  if (isNil(id)) {
    return { playerId: LUA_NIL, kind: "none" };
  }
  return { playerId: id, kind: lastPassKind(events, id, snap.tick, ttlTicks) };
}

/** Баннер: последнее значимое событие в окне [snap.tick - ttlTicks, snap.tick] (включительно). */
function buildEventBanner(
  events: readonly MatchEvent[],
  snapTick: U32,
  ttlTicks: U32,
): HudSnapshot["eventBanner"] {
  let best: MatchEvent | undefined = undefined;
  for (let i = 0; i < events.size(); i++) {
    const e = events[i];
    if (e === undefined || e.tick > snapTick || e.tick + ttlTicks < snapTick) {
      continue;
    }
    let meaningful = false;
    for (let k = 0; k < BANNER_EVENT_TYPES.size(); k++) {
      if (BANNER_EVENT_TYPES[k] === e.type) {
        meaningful = true;
        break;
      }
    }
    if (!meaningful) {
      continue;
    }
    if (best === undefined || e.tick > best.tick) {
      best = e;
    }
  }
  if (best === undefined) {
    return LUA_NIL;
  }
  return { type: best.type, text: BANNER_TEXT[best.type], tick: best.tick };
}

/** R3.5: индикатор ввода — kind/team из additive-полей снимка (null — ввода нет). */
function buildRestart(snap: MatchSnapshot): HudSnapshot["restart"] {
  const kind = snap.restartKind;
  if (kind === undefined) return LUA_NIL;
  const team = snap.restartTeam;
  return { kind, team: team !== undefined ? team : LUA_NIL };
}

/**
 * Главная функция: MatchSnapshot + события ядра → HudSnapshot (контракт shared/contracts.ts).
 * Часы — чистое время in_play из снимка (F13), без интерполяции.
 */
export function buildHudFromSnapshot(
  snap: MatchSnapshot,
  events: readonly MatchEvent[],
  opts: HudBridgeOptions = {},
): HudSnapshot {
  const ttlTicks = opts.bannerTtlTicks ?? DEFAULT_BANNER_TTL_TICKS;
  const teamId: TeamId = opts.teamId ?? 0;
  const preset = resolveControlPreset(snap, teamId);
  const setPieceEvent = lastSetPieceEvent(events, snap.tick, ttlTicks);
  const isPenalty =
    snap.phase === "set_piece" &&
    setPieceEvent !== undefined &&
    setPieceEvent.type === "set_piece" &&
    setPieceEvent.data.kind === "penalty";
  const substate = resolveSetPieceSubstate(snap, opts);

  const clock: MatchClock = {
    elapsedTicks: snap.clock.elapsedTicks,
    inPlayTicks: snap.clock.inPlayTicks,
    halfTimeTicks: snap.clock.halfTimeTicks,
  };

  return {
    score: [snap.score[0], snap.score[1]],
    clock,
    half: snap.half,
    stamina: buildStamina(snap),
    charge: buildCharge(snap, opts.controlledPlayerId, isPenalty),
    passTarget: buildPassTarget(snap, events, preset, ttlTicks),
    tactic: snap.activeTactic,
    setPieceSubstate: substate !== undefined ? substate : LUA_NIL,
    eventBanner: buildEventBanner(events, snap.tick, ttlTicks),
    restart: buildRestart(snap),
  };
}

/** mm:ss из чистого времени in_play (inPlayTicks / TICK_HZ), без магических чисел. */
export function formatClock(clock: MatchClock): string {
  const totalSeconds = math.floor(clock.inPlayTicks / TICK_HZ);
  const minutes = math.floor(totalSeconds / TICK_HZ);
  const seconds = totalSeconds - minutes * TICK_HZ;
  // минуты и секунды padded до 2 цифр
  const mm = minutes < 10 ? `0${tostring(minutes)}` : tostring(minutes);
  const ss = seconds < 10 ? `0${tostring(seconds)}` : tostring(seconds);
  return `${mm}:${ss}`;
}

/** Подпись баннера по типу события (рус.). */
export function bannerTextFor(evType: MatchEventType): string {
  return BANNER_TEXT[evType];
}
