// core/sim/PlayAdvantage.ts — преимущество (отложенный свисток) после фола.
// Чистый детерминированный TS strict: без движков/DOM/IO, без BigInt/Set/Map/RegExp/Date.now/math.random.
// Машина состояний (как offside.ts): foul-событие не эмитится сразу, а задерживается на окно
// play_advantage_window_sec (config/gameplay.json → tackle_physics.foul_rules); отменяется, если
// пострадавшая команда реализовала преимущество (пас/удар/гол), иначе — свисток при потере/истечении окна.
import type { MatchEvent, TeamId, Vec3 } from "../../shared/contracts";

export type PlayAdvantageState =
  | { kind: "none" }
  | {
      kind: "pending";
      fouledTeam: TeamId;
      offenderTeam: TeamId;
      offenderId: number | undefined;
      foulPos: Vec3;
      remainingTicks: number;
    };

export interface PlayAdvantageResult {
  state: PlayAdvantageState;
  /** События, которые нужно выпустить в поток (обычно отложенный foul). */
  emitted: MatchEvent[];
}

function cloneVec(v: Vec3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

/** Сигнал реализации преимущества: пас/удар/гол пострадавшей команды. */
function isSignal(ev: MatchEvent): boolean {
  return ev.type === "pass" || ev.type === "shot" || ev.type === "goal";
}

function makeWhistle(
  st: Extract<PlayAdvantageState, { kind: "pending" }>,
  nowTick: number,
): MatchEvent {
  const base = { type: "foul" as const, tick: nowTick, teamId: st.offenderTeam, pos: cloneVec(st.foulPos) };
  return st.offenderId === undefined ? base : { ...base, playerId: st.offenderId };
}

/**
 * Один шаг машины преимущества (вызывается раз в тик после полной сборки событий и мяча).
 * - none + foul → pending (свисток отложен);
 * - pending: сигнал от fouledTeam (pass/shot/goal) → отмена (преимущество реализовано);
 * - pending: мяч у нарушителя (lastTouchTeamId === offenderTeam && held) → свисток сейчас;
 * - pending: окно истекло → отмена при владении fouledTeam, иначе свисток.
 */
export function stepPlayAdvantage(
  state: PlayAdvantageState,
  foulEvents: readonly MatchEvent[],
  signals: readonly MatchEvent[],
  lastTouchTeamId: TeamId | undefined,
  ballHeld: boolean,
  windowTicks: number,
  nowTick: number,
): PlayAdvantageResult {
  const none: PlayAdvantageResult = { state: { kind: "none" }, emitted: [] };

  if (state.kind === "none") {
    if (foulEvents.size() === 0) return none;
    const f = foulEvents[0];
    const offenderTeam = f.teamId;
    if (offenderTeam === undefined) return none;
    const pending: PlayAdvantageState = {
      kind: "pending",
      fouledTeam: offenderTeam === 0 ? 1 : 0,
      offenderTeam,
      offenderId: f.playerId,
      foulPos: cloneVec(f.pos),
      remainingTicks: math.max(1, math.round(windowTicks)),
    };
    return { state: pending, emitted: [] };
  }

  // 1) Преимущество реализовано: пас/удар/гол от пострадавшей команды → отмена.
  for (let i = 0; i < signals.size(); i++) {
    const s = signals[i];
    if (isSignal(s) && s.teamId === state.fouledTeam) {
      return none;
    }
  }

  // 2) Мяч вернулся к нарушителю → свисток сейчас.
  if (lastTouchTeamId === state.offenderTeam && ballHeld) {
    return { state: { kind: "none" }, emitted: [makeWhistle(state, nowTick)] };
  }

  // 3) Истечение окна.
  const remaining = state.remainingTicks - 1;
  if (remaining <= 0) {
    if (lastTouchTeamId === state.fouledTeam) {
      return none; // преимущество удержано
    }
    return { state: { kind: "none" }, emitted: [makeWhistle(state, nowTick)] };
  }

  return { state: { ...state, remainingTicks: remaining }, emitted: [] };
}
