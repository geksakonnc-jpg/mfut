// tests/physics.contest.test.ts — contested ball 50/50, ball_first_priority, high_foot_height (core/physics/contestResolver.ts).
import { describe, expect, it } from "vitest";
import {
  CONTESTED_RADIUS_M,
  HIGH_FOOT_HEIGHT_M,
  isHighFoot,
  resolveContest,
  resolveTackleFoul,
} from "../core/physics/contestResolver";
import type { ContestBall, ContestPlayer } from "../core/physics/contestResolver";

function ball(ownerId: number | null = null): ContestBall {
  return { pos: { x: 0, y: 0.11, z: 0 }, vel: { x: 0, y: 0, z: 0 }, ownerId, lastTouchTeamId: null };
}

function pl(id: number, teamId: 0 | 1, x: number, z: number, mass: number, strength: number): ContestPlayer {
  return { id, teamId, pos: { x, y: 0, z }, effectiveMass: mass, strength };
}

describe("contestResolver — Волна 4 (защита)", () => {
  it("(1) 2 игрока разных команд в 0.7 м и ownerId=null → contested=true, победитель по effectiveMass*strength", () => {
    // A: 80*0.9 = 72; B: 75*0.6 = 45 → побеждает A (id 10, team 0).
    const a = pl(10, 0, 0.3, 0, 80, 0.9);
    const b = pl(11, 1, -0.4, 0, 75, 0.6);
    const r = resolveContest(ball(), [a, b]);
    expect(CONTESTED_RADIUS_M).toBe(0.7);
    expect(r.contested).toBe(true);
    expect(r.winnerId).toBe(10);
    expect(r.ownerId).toBe(10);
    expect(r.lastTouchTeamId).toBe(0);
    expect(r.participants).toEqual([10, 11]);
    // Обратный порядок и перевес силой: C: 80*0.3 = 24 vs B: 75*0.9 = 67.5 → B (team 1).
    const r2 = resolveContest(ball(), [pl(20, 0, 0.2, 0, 80, 0.3), pl(21, 1, 0.5, 0, 75, 0.9)]);
    expect(r2.contested).toBe(true);
    expect(r2.winnerId).toBe(21);
    expect(r2.lastTouchTeamId).toBe(1);
  });

  it("(2) 1 игрок в радиусе → contested=false, ownerId=null", () => {
    const r = resolveContest(ball(), [pl(1, 0, 0.3, 0, 80, 0.9), pl(2, 0, 0.2, 0.1, 75, 0.5)]);
    expect(r.contested).toBe(false);
    expect(r.winnerId).toBeUndefined();
    expect(r.ownerId).toBeUndefined();
    expect(r.lastTouchTeamId).toBeUndefined();
    expect(r.participants).toEqual([1, 2]);
    // Мяч уже у владельца (ownerId != null) → борьбы нет, состояние сохраняется.
    const owned = resolveContest(
      { ...ball(5), lastTouchTeamId: 1 },
      [pl(1, 0, 0.3, 0, 80, 0.9), pl(2, 1, -0.3, 0, 80, 0.9)],
    );
    expect(owned.contested).toBe(false);
    expect(owned.ownerId).toBe(5);
    expect(owned.lastTouchTeamId).toBe(1);
  });

  it("(3) игроки дальше 0.7 м → contested=false", () => {
    const r = resolveContest(ball(), [pl(1, 0, 0.75, 0, 80, 0.9), pl(2, 1, -0.8, 0, 75, 0.5)]);
    expect(r.contested).toBe(false);
    expect(r.ownerId).toBeUndefined();
    expect(r.participants).toEqual([]);
    // Ровно на границе 0.7 — ещё в радиусе (<=).
    const edge = resolveContest(ball(), [pl(1, 0, 0.7, 0, 80, 0.9), pl(2, 1, -0.7, 0, 75, 0.5)]);
    expect(edge.contested).toBe(true);
  });

  it("(4) ничья (равные массы/сила и дистанция) → ownerId=null и lastTouchTeamId=null", () => {
    const r = resolveContest(ball(), [pl(1, 0, 0.3, 0, 75, 0.8), pl(2, 1, -0.3, 0, 75, 0.8)]);
    expect(r.contested).toBe(true);
    expect(r.winnerId).toBeUndefined();
    expect(r.ownerId).toBeUndefined();
    expect(r.lastTouchTeamId).toBeUndefined();
    // Равные масса/сила, но разная дистанция → выигрывает ближайший к мячу.
    const near = resolveContest(ball(), [pl(1, 0, 0.5, 0, 75, 0.8), pl(2, 1, 0.1, 0, 75, 0.8)]);
    expect(near.contested).toBe(true);
    expect(near.winnerId).toBe(2);
  });

  it("(5) ball_first_priority: сначала коснулся мяча → foul=false (ball_first); без касания мяча — foul", () => {
    const clean = resolveTackleFoul({ ballFirstTouched: true, highFootContact: false });
    expect(clean.foul).toBe(false);
    expect(clean.reason).toBe("ball_first");
    const late = resolveTackleFoul({ ballFirstTouched: false, highFootContact: false });
    expect(late.foul).toBe(true);
    expect(late.reason).toBe("foul");
    // При ballFirstPriority=false даже касание мяча первым — фол.
    const disabled = resolveTackleFoul({ ballFirstTouched: true, highFootContact: false }, { ballFirstPriority: false });
    expect(disabled.foul).toBe(true);
    expect(disabled.reason).toBe("foul");
  });

  it("(6) high_foot_height: контакт > 1.2 → фол, ровно 1.2 → не фол; высокий контакт приоритетнее ball_first", () => {
    expect(HIGH_FOOT_HEIGHT_M).toBe(1.2);
    expect(isHighFoot(1.21)).toBe(true);
    expect(isHighFoot(1.2)).toBe(false);
    expect(isHighFoot(0.3)).toBe(false);
    const high = resolveTackleFoul({ ballFirstTouched: true, highFootContact: false, contactHeight: 1.21 });
    expect(high.foul).toBe(true);
    expect(high.reason).toBe("high_foot");
    const edge = resolveTackleFoul({ ballFirstTouched: true, highFootContact: false, contactHeight: 1.2 });
    expect(edge.foul).toBe(false);
    expect(edge.reason).toBe("ball_first");
    const flag = resolveTackleFoul({ ballFirstTouched: false, highFootContact: true });
    expect(flag.foul).toBe(true);
    expect(flag.reason).toBe("high_foot");
  });
});
