// tests/rng.golden.test.ts — эталонный PCG32 (pcg-random.org 0.9.x, seed=1) и детерминизм Mulberry32.
import { describe, expect, it } from "vitest";
import { mulberry32, pcg32, pcg32Float, Pcg32State } from "../core/math/rng";
import { degToRad, clamp01, lerp, sign, smoothstep, radToDeg } from "../core/math/mathx";

// Эталон для pcg32_srandom_r(&rng, 1, 1442695040888963407) — первые 10 u32.
const GOLDEN_SEED1 = [
  1791099446, 124312908, 1968572995, 1080415314, 2578637408,
  2103691749, 1218125110, 776621019, 4155847760, 458002924,
];

describe("core/math/rng — PCG32 golden", () => {
  it("seed=1 совпадает с эталоном pcg-random 0.9.x (10 u32)", () => {
    const next = pcg32(1);
    const got: number[] = [];
    for (let i = 0; i < 10; i++) got.push(next());
    expect(got).toEqual(GOLDEN_SEED1);
  });

  it("два генератора с одним seed дают одинаковую последовательность", () => {
    const a = pcg32(42);
    const b = pcg32(42);
    for (let i = 0; i < 32; i++) expect(a()).toBe(b());
  });

  it("snapshot/restore восстанавливает состояние", () => {
    const g = new Pcg32State(7);
    g.nextU32();
    g.nextU32();
    const snap = g.snapshot();
    const seqA = [g.nextU32(), g.nextU32(), g.nextU32()];
    g.restore(snap);
    const seqB = [g.nextU32(), g.nextU32(), g.nextU32()];
    expect(seqB).toEqual(seqA);
  });

  it("pcg32Float в [0,1)", () => {
    const f = pcg32Float(1);
    for (let i = 0; i < 100; i++) {
      const v = f();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("mulberry32 детерминирован и в [0,1)", () => {
    const a = mulberry32(1);
    const b = mulberry32(1);
    for (let i = 0; i < 20; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe("core/math/mathx — чистые функции", () => {
  it("clamp01/lerp/sign/degToRad/radToDeg/smoothstep", () => {
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(2)).toBe(1);
    expect(lerp(0, 10, 0.5)).toBe(5);
    expect(sign(-3)).toBe(-1);
    expect(sign(0)).toBe(0);
    expect(sign(3)).toBe(1);
    expect(degToRad(180)).toBeCloseTo(Math.PI, 12);
    expect(radToDeg(Math.PI)).toBeCloseTo(180, 12);
    expect(smoothstep(0, 1, 0)).toBe(0);
    expect(smoothstep(0, 1, 1)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5, 12);
  });
});
