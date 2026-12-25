// tests/physics.gk.test.ts — foot_save, sweeper_keeper (core/physics/gkResolver.ts) и ИИ вратаря (core/ai/goalkeeper.ts).
import { describe, expect, it } from "vitest";
import { pcg32Float } from "../core/math/rng";
import {
  FOOT_SAVE_CHANCE,
  FOOT_SAVE_MAX_BALL_Y_M,
  FOOT_SAVE_MAX_DIST_M,
  FOOT_REACH_M,
  SWEEPER_GK_ROLE,
  SWEEPER_MAX_OUT_DIST_M,
  resolveFootSave,
  shouldSweeperRush,
} from "../core/physics/gkResolver";
import type { FootSaveRequest, SweeperRequest } from "../core/physics/gkResolver";
import { decideGkAction } from "../core/ai/goalkeeper";
import type { GkDecisionRequest } from "../core/ai/goalkeeper";

function sweep(over: Partial<SweeperRequest> = {}): SweeperRequest {
  return {
    role: SWEEPER_GK_ROLE,
    gkPos: { x: -52.5, z: 0 },
    goalLineX: -52.5,
    ballPos: { x: -40, z: 3 },
    attacker: { pos: { x: -30, z: 3 }, speed: 7 },
    gkSpeed: 6,
    ...over,
  };
}

describe("gkResolver + goalkeeper — Волна 4 (вратарь)", () => {
  it("(1) foot_save: мяч низом y=0.3 в 4 м (в пределах reach 0.9) → attempted=true; rng исход детерминирован", () => {
    expect(FOOT_SAVE_MAX_BALL_Y_M).toBe(0.5);
    expect(FOOT_SAVE_MAX_DIST_M).toBe(5);
    expect(FOOT_REACH_M).toBe(0.9);
    expect(FOOT_SAVE_CHANCE).toBe(0.7);
    const far = resolveFootSave({ distM: 4, ballY: 0.3 }, pcg32Float(1));
    expect(far.attempted).toBe(true);
    expect(far.saved).toBe(false); // 4 м > 0.9 м — вне досягаемости
    let savedCount = 0;
    for (let i = 0; i < 100; i++) {
      if (resolveFootSave({ distM: 0.8, ballY: 0.3 }, pcg32Float(1000 + i)).saved) savedCount++;
    }
    expect(savedCount).toBeGreaterThan(40);
    expect(savedCount).toBeLessThan(100);
  });

  it("(2) мяч верхом (y=0.8) → attempted=false", () => {
    const r = resolveFootSave({ distM: 0.5, ballY: 0.8 }, pcg32Float(7));
    expect(r.attempted).toBe(false);
    expect(r.saved).toBe(false);
  });

  it("(3) мяч в 6 м → attempted=false; ровно 5 м → attempted=true", () => {
    expect(resolveFootSave({ distM: 6, ballY: 0.3 }, pcg32Float(7)).attempted).toBe(false);
    expect(resolveFootSave({ distM: 5, ballY: 0.3 }, pcg32Float(7)).attempted).toBe(true);
  });

  it("(4) foot_save детерминирован по seed; доля saved ≈ 0.7 при 2000 попытках", () => {
    const a = resolveFootSave({ distM: 0.6, ballY: 0.2 }, pcg32Float(424242));
    const b = resolveFootSave({ distM: 0.6, ballY: 0.2 }, pcg32Float(424242));
    expect(a).toEqual(b);
    const rng = pcg32Float(987654321);
    let saved = 0;
    const n = 2000;
    for (let i = 0; i < n; i++) {
      const r = resolveFootSave({ distM: 0.6, ballY: 0.2 }, rng);
      expect(r.attempted).toBe(true);
      if (r.saved) saved++;
    }
    const share = saved / n;
    expect(share).toBeGreaterThan(0.65);
    expect(share).toBeLessThan(0.75);
  });

  it("(5) sweeper_gk: успевает раньше нападающего → rush=true, target в пределах 18 м от ворот; медленный → rush=false (too_slow)", () => {
    expect(SWEEPER_MAX_OUT_DIST_M).toBe(18);
    // t_gk = dist(-52.5,0 → -40,3)=~12.86/6=2.14 c; t_att = dist(-30,3 → -40,3)=10/7=1.43 c → не успевает.
    const slow = shouldSweeperRush(sweep());
    expect(slow.rush).toBe(false);
    expect(slow.reason).toBe("too_slow");
    // Нападающий далеко: t_att = dist(-10,3 → -40,3)=30/7=4.29 c > 2.14 → успевает.
    const fast = shouldSweeperRush(sweep({ attacker: { pos: { x: -10, z: 3 }, speed: 7 } }));
    expect(fast.rush).toBe(true);
    expect(fast.reason).toBe("in_box");
    expect(fast.targetX).toBe(-40);
    expect(Math.abs(fast.targetX - -52.5)).toBeLessThanOrEqual(SWEEPER_MAX_OUT_DIST_M);
    // Вне зоны 18 м → out_of_range; не sweeper → not_sweeper.
    expect(shouldSweeperRush(sweep({ ballPos: { x: -30, z: 0 }, attacker: { pos: { x: 0, z: 0 }, speed: 1 } })).reason).toBe("out_of_range");
    expect(shouldSweeperRush(sweep({ role: "GK" })).reason).toBe("not_sweeper");
  });

  it("(6) decideGkAction: foot_save при низком мяче и успешном броске; sweeper_rush у либеро; hold_line иначе", () => {
    const base: GkDecisionRequest = {
      role: "GK",
      gkPos: { x: -52.5, z: 0 },
      goalLineX: -52.5,
      gkSpeed: 6,
      ball: { pos: { x: -52.5 + 0.6, y: 0.2, z: 0.1 }, vel: { x: 0, y: 0, z: 0 } },
      attacker: { pos: { x: -30, z: 0 }, speed: 7 },
    };
    // С seed 0 (pcg32Float(0) первый бросок) — либо foot_save, либо (если не saved) hold_line; проверим оба через перебор seed.
    let sawFootSave = false;
    for (let s = 0; s < 20 && !sawFootSave; s++) {
      const d = decideGkAction(base, pcg32Float(s));
      if (d.action === "foot_save") {
        sawFootSave = true;
        expect(d.saved).toBe(true);
      } else {
        // Если бросок не выпал — не foot_save (hold_line/dive/sweeper_rush допустимы по логике decideGkAction).
        expect(["hold_line", "dive", "sweeper_rush"]).toContain(d.action);
      }
    }
    expect(sawFootSave).toBe(true);
    // Либеро и медленный нападающий → sweeper_rush (мяч низом далеко: y=0.2, dist ~12 м > 5 м → foot_save не срабатывает).
    const sw = decideGkAction({
      ...base,
      role: SWEEPER_GK_ROLE,
      ball: { pos: { x: -40, y: 0.2, z: 3 }, vel: { x: 0, y: 0, z: 0 } },
      attacker: { pos: { x: -10, z: 3 }, speed: 7 },
    });
    expect(sw.action).toBe("sweeper_rush");
    expect(sw.reason).toBe("in_box");
    expect(Math.abs(sw.targetX - -52.5)).toBeLessThanOrEqual(SWEEPER_MAX_OUT_DIST_M);
    // Мяч далеко в центре → hold_line на выходе из штрафной (step_out 1.4..2.4 → 1.9 м от ворот).
    const hold = decideGkAction({
      ...base,
      ball: { pos: { x: 0, y: 0.11, z: 10 }, vel: { x: 0, y: 0, z: 0 } },
      attacker: { pos: { x: 0, z: 10 }, speed: 7 },
    });
    expect(hold.action).toBe("hold_line");
    expect(hold.targetX).toBeCloseTo(-52.5 + 1.9, 9);
    expect(hold.targetZ).toBeGreaterThanOrEqual(0);
    expect(hold.targetZ).toBeLessThanOrEqual(10);
  });
});
