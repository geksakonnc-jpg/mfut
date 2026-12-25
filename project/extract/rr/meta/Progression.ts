// meta/Progression.ts — слой 3: XP, уровни, дивизионы, дневные челленджи и выборка последних матчей.
// Чистый TS без React/DOM/core. Детерминировано: никаких Date.now/Math.random.
import type { MatchRecord } from "./MatchHistory";

export interface XpRules {
  per_goal: number;
  per_assist: number;
  per_win: number;
  per_draw: number;
  per_loss: number;
}

export const DEFAULT_XP_RULES: XpRules = {
  per_goal: 100,
  per_assist: 50,
  per_win: 200,
  per_draw: 50,
  per_loss: 10,
};

export type MatchOutcome = "win" | "draw" | "loss";

export interface MatchXpInput {
  goals: number;
  assists: number;
  outcome: MatchOutcome;
}

function nonNegInt(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.floor(v);
}

function outcomeXp(outcome: MatchOutcome, rules: XpRules): number {
  switch (outcome) {
    case "win":
      return rules.per_win;
    case "draw":
      return rules.per_draw;
    case "loss":
      return rules.per_loss;
  }
}

/** XP за матч: голы/ассисты + бонус за исход. */
export function computeMatchXp(input: MatchXpInput, rules: XpRules = DEFAULT_XP_RULES): number {
  const goals = nonNegInt(input.goals) * rules.per_goal;
  const assists = nonNegInt(input.assists) * rules.per_assist;
  return goals + assists + outcomeXp(input.outcome, rules);
}

export const XP_PER_LEVEL = 1000;

export interface LevelInfo {
  level: number;
  totalXp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  progress: number;
}

/** Уровень с 1; каждые XP_PER_LEVEL XP повышают уровень. */
export function levelFromXp(xp: number): LevelInfo {
  const safe = nonNegInt(xp);
  const level = Math.floor(safe / XP_PER_LEVEL) + 1;
  const xpIntoLevel = safe % XP_PER_LEVEL;
  return {
    level,
    totalXp: safe,
    xpIntoLevel,
    xpForNextLevel: XP_PER_LEVEL,
    progress: xpIntoLevel / XP_PER_LEVEL,
  };
}

export interface Division {
  id: string;
  title: string;
  minLevel: number;
}

export const DIVISIONS: readonly Division[] = [
  { id: "bronze", title: "Бронза", minLevel: 1 },
  { id: "silver", title: "Серебро", minLevel: 5 },
  { id: "gold", title: "Золото", minLevel: 10 },
  { id: "platinum", title: "Платина", minLevel: 15 },
  { id: "legend", title: "Легенда", minLevel: 20 },
];

/** Дивизион по уровню (последний, чей minLevel <= level). */
export function divisionForLevel(level: number): Division {
  const lv = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  let out = DIVISIONS[0];
  for (let i = 0; i < DIVISIONS.length; i++) {
    if (DIVISIONS[i].minLevel <= lv) out = DIVISIONS[i];
  }
  return out;
}

export interface PlayerProgress extends LevelInfo {
  division: Division;
}

export function progressFromXp(xp: number): PlayerProgress {
  const info = levelFromXp(xp);
  return { ...info, division: divisionForLevel(info.level) };
}

export interface ChallengeTemplate {
  id: string;
  title: string;
  description: string;
  metric: string;
  target: number;
  rewardXp: number;
}

export interface DailyChallenge extends ChallengeTemplate {
  progress: number;
  completed: boolean;
}

export const CHALLENGE_POOL: readonly ChallengeTemplate[] = [
  { id: "score_2", title: "Дубль", description: "Забейте 2 гола за день", metric: "goals", target: 2, rewardXp: 150 },
  { id: "assist_2", title: "Дирижёр", description: "Отдайте 2 голевых паса", metric: "assists", target: 2, rewardXp: 120 },
  { id: "win_1", title: "Победитель", description: "Выиграйте матч", metric: "wins", target: 1, rewardXp: 200 },
  { id: "win_2", title: "Серия", description: "Выиграйте 2 матча", metric: "wins", target: 2, rewardXp: 300 },
  { id: "clean_sheet", title: "Сухарь", description: "Сыграйте матч на ноль", metric: "cleanSheets", target: 1, rewardXp: 180 },
  { id: "shots_5", title: "Снайпер", description: "Нанесите 5 ударов в створ", metric: "shotsOnTarget", target: 5, rewardXp: 140 },
];

export const DAILY_CHALLENGE_COUNT = 3;

/** 3 дневных челленджа: детерминированная ротация пула по номеру дня. */
export function dailyChallenges(
  dayIndex: number,
  progress?: Record<string, number>,
  pool: readonly ChallengeTemplate[] = CHALLENGE_POOL,
): DailyChallenge[] {
  if (pool.length === 0) return [];
  const day = Number.isFinite(dayIndex) ? Math.abs(Math.floor(dayIndex)) : 0;
  const base = day % pool.length;
  const count = Math.min(DAILY_CHALLENGE_COUNT, pool.length);
  const out: DailyChallenge[] = [];
  for (let i = 0; i < count; i++) {
    const tpl = pool[(base + i) % pool.length];
    const raw = progress !== undefined ? progress[tpl.id] ?? 0 : 0;
    const p = Math.min(tpl.target, nonNegInt(raw));
    out.push({ ...tpl, progress: p, completed: p >= tpl.target });
  }
  return out;
}

/** Последние матчи (новые первыми), не более limit. */
export function recentMatches(records: readonly MatchRecord[], limit = 5): MatchRecord[] {
  const n = nonNegInt(limit);
  if (n === 0 || records.length === 0) return [];
  const start = Math.max(0, records.length - n);
  const out: MatchRecord[] = [];
  for (let i = records.length - 1; i >= start; i--) out.push(records[i]);
  return out;
}
