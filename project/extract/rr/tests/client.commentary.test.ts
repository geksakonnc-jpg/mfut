// tests/client.commentary.test.ts — Client-2 (Волна 4): CommentaryController.
import { describe, expect, it } from "vitest";
import type { MatchEvent, Vec3 } from "../shared/contracts";
import {
  CommentaryController,
  COOLDOWN_TICKS,
  formatCommentary,
  PRIORITY,
} from "../presentation/CommentaryController";

const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

function ev<T extends MatchEvent["type"]>(type: T, tick: number, data?: unknown): MatchEvent {
  const base = { type, tick, pos: v3(0, 0, 0) };
  return (data === undefined ? base : { ...base, data }) as MatchEvent;
}

describe("CommentaryController", () => {
  it("goal → «ГОЛ! {scorer}» и «ГОЛ!» без scorerId", () => {
    const c = new CommentaryController();
    const line = c.onEvent(ev("goal", 10, { teamId: 0, shotSpeed: 25, scorerId: 7 }));
    expect(line).toEqual({ tick: 10, eventType: "goal", priority: PRIORITY.goal, text: "ГОЛ! 7" });
    expect(c.lastLine).toEqual(line);

    c.reset();
    expect(c.lastLine).toBeUndefined();
    const noScorer = c.onEvent(ev("goal", 20, { teamId: 1, shotSpeed: 18, scorerId: null }));
    expect(noScorer?.text).toBe("ГОЛ!");
    expect(formatCommentary(ev("goal", 30, { teamId: 0, shotSpeed: 20, scorerId: null }))).toBe("ГОЛ!");
    expect(formatCommentary(ev("goal", 31, { teamId: 0, shotSpeed: 20, scorerId: 3 }))).toBe("ГОЛ! 3");
  });

  it("post_hit/gk_save/tackle_hit/penalty дают свои шаблоны; прочие события → null", () => {
    expect(formatCommentary(ev("post_hit", 1, { speedBefore: 20, speedAfter: 8, normal: v3(0, 1, 0), pos: v3(0, 0, 0) }))).toBe("Штанга!");
    expect(formatCommentary(ev("gk_save", 2, { kind: "catch", speed: 15, pos: v3(0, 0, 0) }))).toBe("Сейв!");
    expect(formatCommentary(ev("tackle_hit", 3, { tacklerId: 4, clean: true }))).toBe("Чистый отбор!");
    expect(formatCommentary(ev("penalty", 4))).toBe("Пенальти!");
    expect(formatCommentary(ev("ball_kick", 5, { impulse: v3(1, 0, 0), spin: v3(0, 0, 0), shotType: "normal", chargeRatio: 0.2, speed: 10 }))).toBeUndefined();
    expect(formatCommentary(ev("pass", 6))).toBeUndefined();
    expect(formatCommentary(ev("shot", 7))).toBeUndefined();
    expect(formatCommentary(ev("kickoff", 8))).toBeUndefined();

    const c = new CommentaryController();
    const lines = c.onEvents([
      ev("ball_kick", 9, { impulse: v3(1, 0, 0), spin: v3(0, 0, 0), shotType: "normal", chargeRatio: 0.2, speed: 10 }),
      ev("post_hit", 10, { speedBefore: 20, speedAfter: 8, normal: v3(0, 1, 0), pos: v3(0, 0, 0) }),
      ev("gk_save", 500, { kind: "parry", speed: 12, pos: v3(0, 0, 0) }),
      ev("tackle_hit", 900, { tacklerId: 2, clean: true }),
      ev("penalty", 1400),
    ]);
    expect(lines.map((l) => l.text)).toEqual(["Штанга!", "Сейв!", "Чистый отбор!", "Пенальти!"]);
    expect(lines.map((l) => l.priority)).toEqual([PRIORITY.post_hit, PRIORITY.gk_save, PRIORITY.tackle_hit, PRIORITY.penalty]);
    expect(c.lastLine?.text).toBe("Пенальти!");
  });

  it("cooldown 2.0 с = 120 тиков: tackle_hit на 60-м тике в окне игнорируется, после 120 — показывается", () => {
    expect(COOLDOWN_TICKS).toBe(120);
    const c = new CommentaryController();
    const first = c.onEvent(ev("tackle_hit", 0, { tacklerId: 1, clean: true }));
    expect(first?.text).toBe("Чистый отбор!");
    expect(c.onEvent(ev("tackle_hit", 60, { tacklerId: 2, clean: true }))).toBeUndefined();
    expect(c.onEvent(ev("tackle_hit", 119, { tacklerId: 3, clean: true }))).toBeUndefined();
    expect(c.lastLine?.tick).toBe(0);
    const after = c.onEvent(ev("tackle_hit", 120, { tacklerId: 4, clean: true }));
    expect(after?.tick).toBe(120);
    expect(after?.text).toBe("Чистый отбор!");
  });

  it("приоритет: goal на 30 перебивает cooldown tackle_hit с тика 0, а tackle_hit на 30 после goal на 10 — игнорируется", () => {
    const c = new CommentaryController();
    expect(c.onEvent(ev("tackle_hit", 0, { tacklerId: 1, clean: true }))?.text).toBe("Чистый отбор!");
    // 30 < 120, но приоритет goal (10) > tackle_hit (5) → перебивает
    const goal = c.onEvent(ev("goal", 30, { teamId: 0, shotSpeed: 25, scorerId: 9 }));
    expect(goal).toEqual({ tick: 30, eventType: "goal", priority: PRIORITY.goal, text: "ГОЛ! 9" });
    expect(c.lastLine?.tick).toBe(30);

    // обратный случай: goal на 10 → tackle_hit на 30 (в окне, приоритет ниже) не выдаётся
    c.reset();
    expect(c.onEvent(ev("goal", 10, { teamId: 0, shotSpeed: 25, scorerId: 5 }))?.text).toBe("ГОЛ! 5");
    expect(c.onEvent(ev("tackle_hit", 30, { tacklerId: 1, clean: true }))).toBeUndefined();
    expect(c.lastLine?.tick).toBe(10);
  });
});
