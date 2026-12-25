// tests/client.meta.test.ts — Волна 5: XP, уровень, дивизион, челлендж, история (последние 5 матчей).
import { describe, expect, it } from "vitest";
import {
  computeMatchXp,
  dailyChallenges,
  DEFAULT_XP_RULES,
  divisionForLevel,
  levelFromXp,
  progressFromXp,
  recentMatches,
  XP_PER_LEVEL,
} from "../meta/Progression";
import { MatchHistory, type MatchRecord } from "../meta/MatchHistory";
import { MetaStore } from "../meta/MetaStore";

function rec(id: string): MatchRecord {
  return {
    id,
    cfgHash: "x",
    seed: 1,
    finalScore: [1, 0],
    durationTicks: 60,
    events: [],
    meta: new MetaStore().snapshot(),
  };
}

describe("Мета: XP", () => {
  it("per_goal 100, per_assist 50, per_win 200, per_draw 50, per_loss 10", () => {
    expect(DEFAULT_XP_RULES).toEqual({
      per_goal: 100,
      per_assist: 50,
      per_win: 200,
      per_draw: 50,
      per_loss: 10,
    });
    expect(computeMatchXp({ goals: 1, assists: 0, outcome: "loss" })).toBe(100 + 10);
    expect(computeMatchXp({ goals: 0, assists: 1, outcome: "loss" })).toBe(50 + 10);
    expect(computeMatchXp({ goals: 0, assists: 0, outcome: "win" })).toBe(200);
    expect(computeMatchXp({ goals: 0, assists: 0, outcome: "draw" })).toBe(50);
    expect(computeMatchXp({ goals: 0, assists: 0, outcome: "loss" })).toBe(10);
    expect(computeMatchXp({ goals: 2, assists: 1, outcome: "win" })).toBe(200 + 50 + 200);
  });
});

describe("Мета: уровень и дивизион", () => {
  it("levelFromXp и divisionForLevel", () => {
    expect(XP_PER_LEVEL).toBe(1000);
    const l1 = levelFromXp(0);
    expect(l1.level).toBe(1);
    expect(l1.xpIntoLevel).toBe(0);
    expect(l1.progress).toBe(0);
    const l2 = levelFromXp(1000);
    expect(l2.level).toBe(2);
    expect(l2.xpIntoLevel).toBe(0);
    const l3 = levelFromXp(2500);
    expect(l3.level).toBe(3);
    expect(l3.xpIntoLevel).toBe(500);
    expect(l3.progress).toBe(0.5);

    expect(divisionForLevel(1).id).toBe("bronze");
    expect(divisionForLevel(4).id).toBe("bronze");
    expect(divisionForLevel(5).id).toBe("silver");
    expect(divisionForLevel(10).id).toBe("gold");
    expect(divisionForLevel(15).id).toBe("platinum");
    expect(divisionForLevel(20).id).toBe("legend");

    const p = progressFromXp(12000);
    expect(p.level).toBe(13);
    expect(p.division.id).toBe("gold");
  });
});

describe("Мета: дневные челленджи", () => {
  it("ровно 3 детерминированных челленджа в день, прогресс/завершение", () => {
    const a = dailyChallenges(0);
    const b = dailyChallenges(0);
    expect(a.length).toBe(3);
    expect(a.map((c) => c.id)).toEqual(b.map((c) => c.id));
    expect(new Set(a.map((c) => c.id)).size).toBe(3);

    const d1 = dailyChallenges(1);
    expect(d1.map((c) => c.id)).not.toEqual(a.map((c) => c.id));

    const first = a[0];
    const prog = dailyChallenges(0, { [first.id]: first.target });
    const matched = prog.find((c) => c.id === first.id);
    expect(matched?.progress).toBe(first.target);
    expect(matched?.completed).toBe(true);
    expect(prog.filter((c) => c.id !== first.id).every((c) => !c.completed)).toBe(true);
  });
});

describe("Мета: история последних 5 матчей", () => {
  it("MatchHistory хранит записи, recentMatches возвращает последние 5 (новые первыми)", () => {
    const history = new MatchHistory(50);
    for (let i = 1; i <= 7; i++) history.push(rec(`m${i}`));
    expect(history.list().length).toBe(7);
    const recent = recentMatches(history.list(), 5);
    expect(recent.length).toBe(5);
    expect(recent.map((r) => r.id)).toEqual(["m7", "m6", "m5", "m4", "m3"]);
    expect(recentMatches([], 5)).toEqual([]);
    expect(recentMatches(history.list(), 0)).toEqual([]);
  });
});
