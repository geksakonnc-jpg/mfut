// stats/MatchEventStats.ts — M09-остаток (P0): event bus + таксономия MatchEvent → stats_v1.
// Категории — по КБ-слою layers/game_mechanics/2.24_match_event_taxonomy (канон Opta/Wyscout):
// possession (pass/ball_kick), shot (goal/shot/post_hit/penalty), duel (tackle/slide/knockdown),
// discipline (foul/offside), restart (kickoff/set_piece/goal_kick), out, gk, period, misc.
// Детерминированно (без RNG/таймеров) → воспроизводимо в реплее/CI. luau-safe: индексные циклы.
import type { MatchEvent, MatchEventType, TeamId } from "../shared/contracts";

export type EventCategory =
  | "restart"
  | "possession"
  | "shot"
  | "duel"
  | "discipline"
  | "out"
  | "gk"
  | "period"
  | "misc";

/** Категория каждого типа union MatchEvent (полноту контролирует typecheck). */
export const EVENT_CATEGORY: Record<MatchEventType, EventCategory> = {
  kickoff: "restart",
  set_piece: "restart",
  goal_kick: "restart",
  goal: "shot",
  penalty: "shot",
  shot: "shot",
  post_hit: "shot",
  pass: "possession",
  ball_kick: "possession",
  tackle: "duel",
  tackle_hit: "duel",
  slide: "duel",
  knockdown: "duel",
  foul: "discipline",
  offside: "discipline",
  out_touch: "out",
  out_goal_left: "out",
  out_goal_right: "out",
  ball_held_gk: "gk",
  gk_save: "gk",
  gk_hold_start: "gk",
  half_time: "period",
  full_time: "period",
  substitution: "misc",
  stumble: "misc",
  mutation_applied: "misc",
  mutation_expired: "misc",
};

/** Все типы union (для инициализации/клонирования; согласованность с EVENT_CATEGORY — в тесте). */
export const ALL_MATCH_EVENT_TYPES: MatchEventType[] = [
  "kickoff",
  "goal",
  "out_touch",
  "out_goal_left",
  "out_goal_right",
  "goal_kick",
  "foul",
  "penalty",
  "ball_held_gk",
  "half_time",
  "full_time",
  "ball_kick",
  "pass",
  "shot",
  "tackle",
  "tackle_hit",
  "slide",
  "stumble",
  "knockdown",
  "post_hit",
  "gk_save",
  "gk_hold_start",
  "set_piece",
  "substitution",
  "offside",
  "mutation_applied",
  "mutation_expired",
];

export const EVENT_CATEGORIES: EventCategory[] = [
  "restart",
  "possession",
  "shot",
  "duel",
  "discipline",
  "out",
  "gk",
  "period",
  "misc",
];

export type TypeCounts = Record<MatchEventType, number>;
export type CategoryCounts = Record<EventCategory, number>;

export interface TeamEventStats {
  byType: TypeCounts;
  byCategory: CategoryCounts;
}

export interface MatchEventStats {
  /** Всего учтённых событий. */
  total: number;
  byType: TypeCounts;
  byCategory: CategoryCounts;
  /** Индекс = TeamId (0/1). События без teamId учитываются только глобально. */
  byTeam: [TeamEventStats, TeamEventStats];
  /** Голы по командам (из data.teamId события goal). */
  goals: [number, number];
}

function zeroTypeCounts(): TypeCounts {
  const out = {} as TypeCounts;
  for (let i = 0; i < ALL_MATCH_EVENT_TYPES.size(); i++) out[ALL_MATCH_EVENT_TYPES[i]] = 0;
  return out;
}

function zeroCategoryCounts(): CategoryCounts {
  const out = {} as CategoryCounts;
  for (let i = 0; i < EVENT_CATEGORIES.size(); i++) out[EVENT_CATEGORIES[i]] = 0;
  return out;
}

function emptyTeamStats(): TeamEventStats {
  return { byType: zeroTypeCounts(), byCategory: zeroCategoryCounts() };
}

export function createMatchEventStats(): MatchEventStats {
  return {
    total: 0,
    byType: zeroTypeCounts(),
    byCategory: zeroCategoryCounts(),
    byTeam: [emptyTeamStats(), emptyTeamStats()],
    goals: [0, 0],
  };
}

/** Команда-владелец события: явное teamId в data (goal/offside/substitution) либо в EventBase. */
function teamOf(ev: MatchEvent): TeamId | undefined {
  if (ev.type === "goal") return ev.data.teamId;
  if (ev.type === "offside") return ev.data.teamId;
  if (ev.type === "substitution") return ev.data.teamId;
  return ev.teamId;
}

export function applyMatchEvent(stats: MatchEventStats, ev: MatchEvent): void {
  const cat = EVENT_CATEGORY[ev.type];
  stats.total += 1;
  stats.byType[ev.type] += 1;
  stats.byCategory[cat] += 1;
  const t = teamOf(ev);
  if (t !== undefined) {
    stats.byTeam[t].byType[ev.type] += 1;
    stats.byTeam[t].byCategory[cat] += 1;
    if (ev.type === "goal") stats.goals[t] += 1;
  }
}

function cloneStats(src: MatchEventStats): MatchEventStats {
  const out = createMatchEventStats();
  out.total = src.total;
  out.goals = [src.goals[0], src.goals[1]];
  for (let i = 0; i < ALL_MATCH_EVENT_TYPES.size(); i++) {
    const t = ALL_MATCH_EVENT_TYPES[i];
    out.byType[t] = src.byType[t];
    out.byTeam[0].byType[t] = src.byTeam[0].byType[t];
    out.byTeam[1].byType[t] = src.byTeam[1].byType[t];
  }
  for (let i = 0; i < EVENT_CATEGORIES.size(); i++) {
    const c = EVENT_CATEGORIES[i];
    out.byCategory[c] = src.byCategory[c];
    out.byTeam[0].byCategory[c] = src.byTeam[0].byCategory[c];
    out.byTeam[1].byCategory[c] = src.byTeam[1].byCategory[c];
  }
  return out;
}

/** Одноразовая агрегация списка событий (тесты/отчёты). */
export function summarizeMatchEvents(events: MatchEvent[]): MatchEventStats {
  const stats = createMatchEventStats();
  for (let i = 0; i < events.size(); i++) applyMatchEvent(stats, events[i]);
  return stats;
}

export interface MatchEventBus {
  /** Поглотить события одного шага MatchSim (r.events). */
  ingest(events: MatchEvent[]): void;
  /** Снимок-копия (мутации снимка не влияют на шину). */
  snapshot(): MatchEventStats;
  reset(): void;
}

/** Накопительная шина событий матча (stats_v1; позже → M12/UI). */
export function createMatchEventBus(): MatchEventBus {
  let stats = createMatchEventStats();
  return {
    ingest(events: MatchEvent[]): void {
      for (let i = 0; i < events.size(); i++) applyMatchEvent(stats, events[i]);
    },
    snapshot(): MatchEventStats {
      return cloneStats(stats);
    },
    reset(): void {
      stats = createMatchEventStats();
    },
  };
}
