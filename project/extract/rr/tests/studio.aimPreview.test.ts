// tests/studio.aimPreview.test.ts — M10-шаг2: aim-preview (DoD: пересчёт траектории от overrides).
import { describe, expect, it } from "vitest";
import { computeShotTrajectory } from "../studio/aimPreview";
import { createStudioApp, applyFieldChange } from "../studio/StudioApp";

describe("M10 aim-preview: траектория тестового удара от overrides", () => {
  it("базовый: точки есть, старт на своей половине, приземлился, без NaN", () => {
    const t = computeShotTrajectory({});
    expect(t.points.length).toBeGreaterThan(10);
    expect(t.landed).toBe(true);
    expect(t.rangeX).toBeGreaterThan(5);
    expect(t.peakY).toBeGreaterThan(0.1);
    expect(t.surfaceId).toBe("grass_dry");
    // старт: -length/4 = -15 (match.field.length=60), y = R
    expect(t.points[0]?.x).toBeCloseTo(-15, 5);
    for (const p of t.points) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      expect(Number.isFinite(p.z)).toBe(true);
    }
  });

  it("surface override (field.surface=grass_wet, DoD «grass_wet.mu») → другая траектория", () => {
    const dry = computeShotTrajectory({});
    const wet = computeShotTrajectory({ "field.surface": "grass_wet" });
    expect(wet.surfaceId).toBe("grass_wet");
    const same = JSON.stringify(dry.points) === JSON.stringify(wet.points);
    expect(same).toBe(false); // mu/e5 разные → пересчёт отличается
  });

  it("field.length override → старт дальше от центра (пересчёт геометрии)", () => {
    const small = computeShotTrajectory({});
    const big = computeShotTrajectory({ "field.length": "105" });
    expect(big.points[0]?.x).toBeCloseTo(-26.25, 5);
    expect(big.points[0]?.x).not.toBeCloseTo(small.points[0]?.x ?? 0, 5);
  });

  it("weather.e5_mult override участвует в env (детерминизм: тот же вход → тот же выход)", () => {
    const a = computeShotTrajectory({ "weather.e5_mult": "0.5" });
    const b = computeShotTrajectory({ "weather.e5_mult": "0.5" });
    expect(JSON.stringify(a.points)).toBe(JSON.stringify(b.points));
    expect(a.landed).toBe(true);
  });

  it("связка со state StudioApp: applyFieldChange(field.surface) → computeShotTrajectory различны", () => {
    const s0 = createStudioApp();
    const r = applyFieldChange(s0, { moduleId: "field", key: "surface", value: "grass_wet" });
    expect(r.validation.ok).toBe(true);
    const t0 = computeShotTrajectory(s0.overrides);
    const t1 = computeShotTrajectory(r.state.overrides);
    expect(t1.surfaceId).toBe("grass_wet");
    expect(JSON.stringify(t0.points)).not.toBe(JSON.stringify(t1.points));
  });
});
