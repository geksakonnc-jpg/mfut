// presentation/CommentaryController.ts — слой 4: текстовый комментарий по MatchEvent[]. Только рендер.
// Не меняет tick симуляции и не считает физику. Номер тика берётся из ev.tick (без Date.now).
// Реплики отбираются по приоритету и cooldown (вычисляется из COOLDOWN_S и TICK_HZ, без магических тиков).

import type { GoalEventData, MatchEvent, MatchEventType } from "../shared/contracts";
import { isNil } from "../shared/luau";
import { TICK_HZ } from "./types";

/** Приоритеты реплик: больше — важнее. */
export const PRIORITY: Record<string, number> = {
  goal: 10,
  penalty: 9,
  gk_save: 7,
  post_hit: 7,
  offside: 6,
  tackle_hit: 5,
  foul: 4,
};

/** Окно cooldown между репликами, с. */
export const COOLDOWN_S = 2.0;
/** Окно cooldown в тиках: `COOLDOWN_S * TICK_HZ`. */
export const COOLDOWN_TICKS = COOLDOWN_S * TICK_HZ;

/** Выданная реплика комментатора. */
export interface CommentaryLine {
  tick: number;
  eventType: MatchEventType;
  priority: number;
  text: string;
}

/**
 * Шаблон реплики для события или undefined, если событие без комментария.
 * goal → «ГОЛ! {scorer}» (scorerId: имя/ID из data.scorerId; nil → «ГОЛ!»);
 * post_hit → «Штанга!»; gk_save → «Сейв!»; tackle_hit → «Чистый отбор!» (clean); penalty → «Пенальти!».
 */
export function formatCommentary(ev: MatchEvent): string | undefined {
  switch (ev.type) {
    case "goal": {
      const data = ev.data as GoalEventData;
      return isNil(data.scorerId) ? "ГОЛ!" : `ГОЛ! ${data.scorerId}`;
    }
    case "post_hit":
      return "Штанга!";
    case "gk_save":
      return "Сейв!";
    case "tackle_hit":
      return ev.data.clean ? "Чистый отбор!" : "Отбор!";
    case "penalty":
      return "Пенальти!";
    case "offside":
      return "Офсайд!";
    case "foul":
      return "Фол!";
    default:
      return undefined;
  }
}

/**
 * CommentaryController: cooldown 2.0 с (120 тиков).
 * Правило: если с последней выданной реплики прошло < COOLDOWN_TICKS тиков, новая реплика
 * показывается только при строго более высоком приоритете (перебивает текущую реплику).
 * Реплики с равным/меньшим приоритетом в окне cooldown игнорируются; события без реплики — тоже.
 */
export class CommentaryController {
  lastLine: CommentaryLine | undefined = undefined;
  private lastTick: number | undefined = undefined;

  onEvent(ev: MatchEvent): CommentaryLine | undefined {
    const text = formatCommentary(ev);
    if (text === undefined) return undefined;
    const priority = PRIORITY[ev.type];
    if (priority === undefined) return undefined;
    if (this.lastTick !== undefined) {
      const elapsed = ev.tick - this.lastTick;
      if (elapsed < COOLDOWN_TICKS && priority <= (this.lastLine?.priority ?? 0)) {
        return undefined;
      }
    }
    const line: CommentaryLine = { tick: ev.tick, eventType: ev.type, priority, text };
    this.lastLine = line;
    this.lastTick = ev.tick;
    return line;
  }

  onEvents(events: readonly MatchEvent[]): CommentaryLine[] {
    const out: CommentaryLine[] = [];
    for (let i = 0; i < events.size(); i++) {
      const line = this.onEvent(events[i]);
      if (line !== undefined) out.push(line);
    }
    return out;
  }

  reset(): void {
    this.lastLine = undefined;
    this.lastTick = undefined;
  }
}
