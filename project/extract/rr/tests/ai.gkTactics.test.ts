// tests/ai.gkTactics.test.ts — AI-08 (TACTICS §13, БЗ 2.26 A1): gkBuildUp §1.3 + лимиты форматов
// §13.3 (build-up не в3v3, sweeper_hold «полно» —11v11), rest_defence_profile A1 (holdCount),
// decideGkAction: cross_claim (§13.2 контроль штрафной), sweeper_hold20–30 м, style-driven rush.
import { describe, expect, it } from "vitest";
import { pcg32Float } from "../core/math/rng";
import type { ImmutableConfig } from "../core/config/types";
import {
  GK_CROSS_CLAIM_HEIGHT_M,
  GK_SWEEPER_HOLD_MAX_M,
  GK_SWEEPER_HOLD_MIN_M,
  decideGkAction,
} from "../core/ai/goalkeeper";
import type { GkDecisionRequest } from "../core/ai/goalkeeper";
import {
  STYLE_TABLE_FALLBACK,
  effectiveGkBuildUp,
  possessionHoldCount,
  possessionHoldDepthM,
  readStyleBase,
} from "../core/ai/styleSelector";

describe("AI-08: gkBuildUp (§1.3) + rest_defence_profile (БЗ 2.26 A1)", () => {
  it("(1) STYLE_TABLE: gkBuildUp по §1.3 и restDefenceProfile по темпераменту стиля", () => {
    const gk: Record<string, string> = {
      tiki_taka: "short",
      spartak: "short",
      wing_play: "short",
      total_football: "sweeper",
      high_press: "sweeper",
      catenaccio: "long",
      park_the_bus: "long",
      counter: "long",
      direct: "long",
    };
    for (const id of Object.keys(gk)) {
      const key = id as keyof typeof STYLE_TABLE_FALLBACK;
      expect(STYLE_TABLE_FALLBACK[key].gkBuildUp, id).toBe(gk[id]);
    }
    // A1: агрессивный пресет →2+1; прагматик/низкий блок →5+1; прочие →3+2.
    expect(STYLE_TABLE_FALLBACK.high_press.restDefenceProfile).toBe("2+1");
    expect(STYLE_TABLE_FALLBACK.total_football.restDefenceProfile).toBe("2+1");
    expect(STYLE_TABLE_FALLBACK.catenaccio.restDefenceProfile).toBe("5+1");
    expect(STYLE_TABLE_FALLBACK.park_the_bus.restDefenceProfile).toBe("5+1");
    expect(STYLE_TABLE_FALLBACK.counter.restDefenceProfile).toBe("5+1");
    expect(STYLE_TABLE_FALLBACK.tiki_taka.restDefenceProfile).toBe("3+2");
    expect(STYLE_TABLE_FALLBACK.direct.restDefenceProfile).toBe("3+2");
  });

  it("(2) effectiveGkBuildUp (§13.3): build-up (short) в3v3 запрещён → long; длинные переводы везде", () => {
    expect(effectiveGkBuildUp("short", "3v3")).toBe("long");
    expect(effectiveGkBuildUp("short", "5v5")).toBe("short");
    expect(effectiveGkBuildUp("short", "11v11")).toBe("short");
    expect(effectiveGkBuildUp("long", "3v3")).toBe("long");
    expect(effectiveGkBuildUp("long", "5v5")).toBe("long");
    expect(effectiveGkBuildUp("long", "11v11")).toBe("long");
    expect(effectiveGkBuildUp("sweeper", "3v3")).toBe("long");
    expect(effectiveGkBuildUp("sweeper", "11v11")).toBe("long");
  });

  it("(3) possessionHoldCount (A1): структура за мячом —2+1→3 /3+2→5 /5+1→6, но ≤outfield−1", () => {
    expect(possessionHoldCount("2+1", 3)).toBe(2); // 3v3: все кроме1 вперёд
    expect(possessionHoldCount("5+1", 3)).toBe(2); // лимит структуры не важнее состава
    expect(possessionHoldCount("2+1", 5)).toBe(3);
    expect(possessionHoldCount("3+2", 5)).toBe(4);
    expect(possessionHoldCount("5+1", 5)).toBe(4);
    expect(possessionHoldCount("2+1", 11)).toBe(3);
    expect(possessionHoldCount("3+2", 11)).toBe(5);
    expect(possessionHoldCount("5+1", 11)).toBe(6);
    expect(possessionHoldCount("5+1", 1)).toBe(0);
    expect(possessionHoldCount("2+1", 2)).toBe(1);
    // A8 (10–15 м): агрессивный профиль держит выше, прагматик — ниже (калибровка M10/перегон).
    expect(possessionHoldDepthM("2+1")).toBe(10);
    expect(possessionHoldDepthM("3+2")).toBe(12);
    expect(possessionHoldDepthM("5+1")).toBe(15);
  });

  it("(4) readStyleBase: override gkBuildUp/restDefenceProfile из конфига; мусор → fallback", () => {
    const ok = {
      match: { ai: { styles: { tiki_taka: { gkBuildUp: "long", restDefenceProfile: "5+1" } } } },
    } as unknown as ImmutableConfig;
    const b = readStyleBase(ok, "tiki_taka");
    expect(b.gkBuildUp).toBe("long");
    expect(b.restDefenceProfile).toBe("5+1");
    const bad = {
      match: { ai: { styles: { tiki_taka: { gkBuildUp: "wrong", restDefenceProfile: "9+9" } } } },
    } as unknown as ImmutableConfig;
    const b2 = readStyleBase(bad, "tiki_taka");
    expect(b2.gkBuildUp).toBe("short"); // fallback §1.3
    expect(b2.restDefenceProfile).toBe("3+2");
    const empty = readStyleBase(undefined, "high_press");
    expect(empty.gkBuildUp).toBe("sweeper");
    expect(empty.restDefenceProfile).toBe("2+1");
  });
});

describe("AI-08: decideGkAction — §13.2 новые ветки", () => {
  const base: GkDecisionRequest = {
    role: "GK",
    gkPos: { x: -52.5, z: 0 },
    goalLineX: -52.5,
    gkSpeed: 6,
    ball: { pos: { x: -45, y: 2.0, z: 5 }, vel: { x: -2, y: -1, z: 0 } },
    attacker: { pos: { x: -10, z: 5 }, speed: 5 },
    boxDepthM: 12,
    formatId: "11v11",
  };

  it("(5) cross_claim: навес в штрафной достижим и не выше cross_claim_height → ловля (не dive)", () => {
    const d = decideGkAction(base);
    expect(d.action).toBe("cross_claim");
    expect(GK_CROSS_CLAIM_HEIGHT_M).toBe(2.15);
    // Цель — прогноз мяча на horizon1.5с: x=-48, z=5.
    expect(d.targetX).toBeCloseTo(-48, 5);
    expect(d.targetZ).toBeCloseTo(5, 5);
  });

  it("(6) cross_claim не срабатывает вне штрафной (глубже boxDepth)", () => {
    const d = decideGkAction({ ...base, ball: { pos: { x: -30, y: 2.0, z: 5 }, vel: { x: -2, y: -1, z: 0 } } });
    expect(d.action).not.toBe("cross_claim");
  });

  it("(7) sweeper_hold: gkBuildUp=sweeper +11v11 + далёкий мяч → позиция20–30 м от ворот", () => {
    const d = decideGkAction({
      ...base,
      buildUp: "sweeper",
      ball: { pos: { x: -20, y: 0.1, z: 4 }, vel: { x: 0, y: 0, z: 0 } },
      attacker: { pos: { x: -20, z: 4 }, speed: 3 },
    });
    expect(d.action).toBe("sweeper_hold");
    const out = Math.abs(d.targetX - -52.5);
    expect(out).toBeGreaterThanOrEqual(GK_SWEEPER_HOLD_MIN_M);
    expect(out).toBeLessThanOrEqual(GK_SWEEPER_HOLD_MAX_M);
  });

  it("(8) sweeper_hold «полно» только11v11 (§13.3): в5v5 — упрощённый режим → hold_line", () => {
    const d = decideGkAction({
      ...base,
      buildUp: "sweeper",
      formatId: "5v5",
      ball: { pos: { x: -20, y: 0.1, z: 4 }, vel: { x: 0, y: 0, z: 0 } },
      attacker: { pos: { x: -20, z: 4 }, speed: 3 },
    });
    expect(d.action).toBe("hold_line");
  });

  it("(9) style-driven sweeper (§13.2): заброс за линией → rush без роли sweeper_gk; перед линией — нет", () => {
    const behind = decideGkAction({
      ...base,
      buildUp: "sweeper",
      formatId: "5v5",
      ballBehindLine: true,
      ball: { pos: { x: -40, y: 0.2, z: 3 }, vel: { x: 0, y: 0, z: 0 } },
      attacker: { pos: { x: -10, z: 3 }, speed: 7 },
    });
    expect(behind.action).toBe("sweeper_rush");
    expect(behind.reason).toBe("in_box");
    expect(Math.abs(behind.targetX - -52.5)).toBeLessThanOrEqual(18);
    // Мяч перед линией обороны (не заброс) — стиль-сweeper не покидает ворота.
    const front = decideGkAction({
      ...base,
      buildUp: "sweeper",
      formatId: "5v5",
      ballBehindLine: false,
      ball: { pos: { x: -40, y: 0.2, z: 3 }, vel: { x: 0, y: 0, z: 0 } },
      attacker: { pos: { x: -10, z: 3 }, speed: 7 },
    });
    expect(front.action).not.toBe("sweeper_rush");
  });

  it("(10) без buildUp и без роли — поведение прежнее: hold_line/foot_save/dive не задеты", () => {
    const hold = decideGkAction({
      ...base,
      ball: { pos: { x: 0, y: 0.11, z: 10 }, vel: { x: 0, y: 0, z: 0 } },
      attacker: { pos: { x: 0, z: 10 }, speed: 7 },
    });
    expect(hold.action).toBe("hold_line");
    const low = decideGkAction(
      {
        ...base,
        ball: { pos: { x: -50, y: 0.2, z: 0.5 }, vel: { x: -1, y: 0, z: 0 } },
        attacker: { pos: { x: -30, z: 0 }, speed: 7 },
      },
      pcg32Float(1),
    );
    // Низкий близкий мяч — приоритет foot_save/dive/hold_line, но НЕ claim (y<1) и НЕ sweeper_hold.
    expect(["foot_save", "dive", "hold_line"]).toContain(low.action);
  });
});
