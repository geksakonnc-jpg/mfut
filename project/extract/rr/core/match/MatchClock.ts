// core/match/MatchClock.ts — компенсированное время (added time) в конце половины.
// Чистый детерминированный TS strict: без движков/DOM/IO, без BigInt/Set/Map/RegExp/Date.now/math.random.
// Все числа — из config/meta.json (rules.added_time); fallback — канонические значения.
// added time НЕ входит в замороженный shared/contracts.ts (MatchClock/HudSnapshot) и живёт только в ядре.
import type { MatchEventType } from "../../shared/contracts";
import metaJson from "../../config/meta.json";

/** Параметры компенсированного времени (сек за событие). */
export interface AddedTimeConfig {
  goal_sec: number;
  foul_sec: number;
  out_sec: number;
  penalty_sec: number;
}

/** Канонические значения по умолчанию (если meta.json отсутствует/повреждён). */
const DEFAULT_ADDED_TIME: AddedTimeConfig = {
  goal_sec: 0.5,
  foul_sec: 0.15,
  out_sec: 0.2,
  penalty_sec: 0.5,
};

function num(v: unknown, fallback: number): number {
  return typeIs(v, "number") && math.isfinite(v) ? v : fallback;
}

/** Чтение rules.added_time из config/meta.json. */
export function readAddedTimeConfig(): AddedTimeConfig {
  const raw = (metaJson as { rules?: { added_time?: Record<string, unknown> } }).rules?.added_time ?? {};
  return {
    goal_sec: num(raw["goal_sec"], DEFAULT_ADDED_TIME.goal_sec),
    foul_sec: num(raw["foul_sec"], DEFAULT_ADDED_TIME.foul_sec),
    out_sec: num(raw["out_sec"], DEFAULT_ADDED_TIME.out_sec),
    penalty_sec: num(raw["penalty_sec"], DEFAULT_ADDED_TIME.penalty_sec),
  };
}

/** Тихо добавляемого времени (в тиках) за событие указанного типа; 0 для событий без паузы. */
export function addedTicksForEvent(evType: MatchEventType, cfg: AddedTimeConfig, dt: number): number {
  let sec = 0;
  switch (evType) {
    case "goal":
      sec = cfg.goal_sec;
      break;
    case "foul":
      sec = cfg.foul_sec;
      break;
    case "penalty":
      sec = cfg.penalty_sec;
      break;
    case "out_touch":
    case "out_goal_left":
    case "out_goal_right":
    case "goal_kick":
      sec = cfg.out_sec;
      break;
    default:
      return 0;
  }
  return sec > 0 ? math.max(1, math.round(sec / dt)) : 0;
}

/** Завершается ли половина: halfElapsed >= halfTimeTicks + addedTimeTicks. */
export function shouldEndHalf(halfElapsed: number, halfTimeTicks: number, addedTimeTicks: number): boolean {
  return halfElapsed >= halfTimeTicks + addedTimeTicks;
}
