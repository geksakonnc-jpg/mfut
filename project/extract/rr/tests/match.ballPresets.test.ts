// tests/match.ballPresets.test.ts — M09-инвентарь-б: мячи-ось формата + boots-grip (RULES_AUDIT §🎒).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle, resolveFormat, validateConfig, weatherBootsGrip } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig, ValidationError } from "../core/config/types";

const CFG_DIR = join(process.cwd(), "config");
const FILES = [
  "Controls.json", "physics.json", "surfaces.json", "player.json", "match.json",
  "weather.json", "stadiums.json", "feature_flags.json", "gameplay.json",
  "mutations.json", "ball_registry.json", "schema_meta.json", "manifest.json",
];
function loadCfg(): ImmutableConfig {
  const b: ConfigBundle = {};
  for (const n of FILES) b[n] = JSON.parse(readFileSync(join(CFG_DIR, n), "utf8")) as unknown;
  const parsed = parseConfigBundle(b);
  expect(validateConfig(parsed.cfg)).toEqual([]);
  return parsed.cfg;
}
const cfg = loadCfg();

describe("M09-инвентарь-б: ball_presets (ось форматов) + boots-grip", () => {
  it("(1) пресеты: standard/futsal + добор beach/micro/heavy/light (канон RULES_AUDIT)", () => {
    const bp = cfg.physics.ball_presets;
    expect(Object.keys(bp).length).toBe(6);
    expect(bp.standard.e5_mult).toBe(1.0);
    expect(bp.futsal_low_bounce.e5_mult).toBe(0.7);
    expect(bp.futsal_low_bounce.R).toBe(0.1);
    // добор оси форматов/аркады [ДОПУЩЕНИЕ-числа]
    expect(bp.beach_light).toBeDefined();
    expect(bp.beach_light.R).toBeCloseTo(0.11, 6); // №5 лёгкий68–70 см
    expect(bp.micro_58.R).toBeCloseTo(0.093, 6); // UEFS/AMF58–60 см
    expect(bp.micro_58.e5_mult).toBeLessThan(0.6); // «мёртвый» отскок ≤50 см с2 м
    expect(bp.heavy).toBeDefined();
    expect(bp.heavy.e5_mult).toBeLessThan(1.0);
    expect(bp.light).toBeDefined();
    expect(bp.light.e5_mult).toBeGreaterThan(1.0);
  });

  it("(2) связка формат → пресет → физпрофиль (resolveFormat-канал)", () => {
    const e: ValidationError[] = [];
    const f5 = resolveFormat(cfg, "5v5", e);
    const f11 = resolveFormat(cfg, "11v11", e);
    expect(e.length).toBe(0);
    expect(f5!.ballPreset).toBe("futsal_low_bounce");
    expect(f11!.ballPreset).toBe("standard");
    // каждый пресет формата существует в ball_presets (env-канал stepBall не пуст)
    for (const id of ["3v3", "5v5", "11v11"]) {
      const f = resolveFormat(cfg, id, e);
      expect(cfg.physics.ball_presets[f!.ballPreset], id).toBeDefined();
    }
    // e5-канал: futsal-отскок ниже стандартного (e5_mult0.7 <1)
    expect(cfg.physics.ball_presets[f5!.ballPreset].e5_mult).toBeLessThan(
      cfg.physics.ball_presets[f11!.ballPreset].e5_mult,
    );
  });

  it("(3) weatherBootsGrip: clear/rain по пресетам, неизвестный погода → 1", () => {
    expect(weatherBootsGrip(cfg, "clear")).toBe(1.0);
    expect(weatherBootsGrip(cfg, "rain")).toBeCloseTo(0.85, 6);
    expect(weatherBootsGrip(cfg, "wind")).toBeCloseTo(1.0, 6);
    expect(weatherBootsGrip(cfg, "nonsense")).toBe(1);
    // инвариант: clear-матчи бит-в-бит (grip=1 → ветка stepPlayer без mults)
    expect(weatherBootsGrip(cfg, "clear")).toBe(1);
  });

  it("(4) schema_meta покрывает новые пресеты; field_count сходится", () => {
    const s = JSON.parse(readFileSync(join(CFG_DIR, "schema_meta.json"), "utf8")) as {
      fields: Record<string, unknown>;
      field_count: number;
    };
    for (const name of ["beach_light", "micro_58", "heavy", "light"]) {
      expect(s.fields[`physics.ball_presets.${name}.e5_mult`], name).toBeDefined();
      expect(s.fields[`physics.ball_presets.${name}.R`], name).toBeDefined();
    }
    expect(s.field_count).toBe(Object.keys(s.fields).length);
  });

  it("(5) feature_flags: слоты heavy/light/era остаются null (выбор = аркад-UI-тикет)", () => {
    const ff = JSON.parse(readFileSync(join(CFG_DIR, "feature_flags.json"), "utf8")) as {
      ball_physics_presets: Record<string, unknown>;
    };
    expect(ff.ball_physics_presets.heavy).toBeNull();
    expect(ff.ball_physics_presets.light).toBeNull();
    expect(ff.ball_physics_presets.era).toBeNull(); // default off (H8)
  });
});
