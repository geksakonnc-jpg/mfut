// tests/configLoader.test.ts — M02: разбор bundle, валидация, resolveFormat, cfgHash против manifest.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle, resolveFormat, validateConfig } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig, ValidationError } from "../core/config/types";

const CFG_DIR = join(process.cwd(), "config");
const FILES = [
  "Controls.json",
  "physics.json",
  "surfaces.json",
  "player.json",
  "match.json",
  "weather.json",
  "stadiums.json",
  "feature_flags.json",
  "gameplay.json",
  "schema_meta.json",
  "manifest.json",
];

function loadBundle(): ConfigBundle {
  const b: ConfigBundle = {};
  for (const name of FILES) {
    b[name] = JSON.parse(readFileSync(join(CFG_DIR, name), "utf8")) as unknown;
  }
  return b;
}

describe("core/config/ConfigLoader — M02", () => {
  const bundle = loadBundle();
  const parsed = parseConfigBundle(bundle);
  const cfg: ImmutableConfig = parsed.cfg;

  it("cfgHash совпадает с manifest.cfg_hash и валидация чистая", () => {
    expect(parsed.cfgHash).toBe("76ac1ad9e945293795922dd658690a24a28e003f9fb85251bfa65362949e54ec");
    expect(cfg.manifest.cfg_hash).toBe(parsed.cfgHash);
    expect(parsed.version).toBe("0.1");
    const errs = validateConfig(cfg);
    expect(errs).toEqual([]);
  });

  it("чтение ключей конфига (physics/surfaces/match)", () => {
    expect(cfg.physics.ball.R).toBe(0.11);
    expect(cfg.physics.ball.m).toBe(0.43);
    expect(cfg.physics.ball.g).toBe(9.81);
    expect(cfg.physics.fixed_dt).toBeCloseTo(1 / 60, 12);
    expect(cfg.physics.ball_substeps).toBe(2);
    expect(cfg.physics.ball_substeps_fast).toBe(3);
    expect(cfg.physics.ball_substeps_fast_speed).toBe(20);
    expect(cfg.physics.sleep_ticks).toBe(30);
    expect(cfg.physics.aero.Cd_table.length).toBe(12);
    expect(cfg.physics.aero.knuckle.v_min).toBe(26);
    expect(cfg.physics.aero.knuckle.omega_max).toBe(2.5);
    expect(cfg.physics.aero.knuckle.freq_hz).toBe(2.0);
    expect(cfg.physics.aero.knuckle.force_N).toBe(2.5); // H7: калибровка «≤0.35 м на20 м» при f=2.0 Гц
    expect(Object.keys(cfg.surfaces.surfaces).length).toBe(12);
    expect(cfg.surfaces.surfaces["grass_dry"]?.e5).toBe(0.68);
    expect(cfg.surfaces.surfaces["grass_dry"]?.mu).toBe(0.7);
    expect(cfg.surfaces.surfaces["grass_wet"]?.e_c).toBe(0.035);
    expect(cfg.surfaces.e_min).toBe(0.4);
    expect(cfg.match.field.length).toBe(60);
    expect(cfg.match.field.width).toBe(40);
    expect(cfg.match.goal.half_width).toBe(2.5);
    expect(cfg.match.goal.post_r).toBe(0.06);
    expect(cfg.player.collider.r).toBe(0.32);
  });

  it("resolveFormat: 3v3/5v5/11v11 и неизвестный формат → ошибка", () => {
    const e: ValidationError[] = [];
    const f3 = resolveFormat(cfg, "3v3", e);
    expect(f3).not.toBeUndefined();
    expect(f3?.defaultRuleSet).toBe("arcade_3v3");
    expect(f3?.penaltySpot).toBe(9);
    expect(f3?.field.length).toBe(60);
    expect(f3?.field.width).toBe(40);
    expect(f3?.field.half_x).toBe(30);
    expect(f3?.ballPreset).toBe("standard");
    expect(f3?.ruleSet).toBeTruthy();
    expect(e).toEqual([]);

    const f5 = resolveFormat(cfg, "5v5");
    expect(f5?.defaultRuleSet).toBe("futsal_5v5");
    expect(f5?.ballPreset).toBe("futsal_low_bounce");
    const f11 = resolveFormat(cfg, "11v11");
    expect(f11?.defaultRuleSet).toBe("classic_11v11");
    expect(f11?.penaltySpot).toBe(11);

    const eBad: ValidationError[] = [];
    const bad = resolveFormat(cfg, "2v2", eBad);
    expect(bad).toBeUndefined();
    expect(eBad.length).toBe(1);
    expect(eBad[0]?.file).toBe("match.json");
    expect(eBad[0]?.path).toContain("2v2");
  });

  it("валидация: отрицательная масса / радиус / mu / fixed_dt / knuckle.freq_hz → ValidationError", () => {
    const bad = structuredClone(cfg);
    bad.physics.ball.m = -1;
    bad.physics.ball.R = 0;
    bad.physics.fixed_dt = 0;
    bad.physics.ball_substeps = 0;
    bad.physics.aero.knuckle.freq_hz = 0;
    bad.surfaces.surfaces["grass_dry"] = { e5: 0.68, e_c: 0.012, mu: 0, mu_r: 0.08, a_roll: 0.8 };
    const errs = validateConfig(bad);
    const paths = errs.map((x) => x.file + ":" + x.path);
    expect(paths).toContain("physics.json:ball.m");
    expect(paths).toContain("physics.json:ball.R");
    expect(paths).toContain("physics.json:fixed_dt");
    expect(paths).toContain("physics.json:ball_substeps");
    expect(paths).toContain("physics.json:aero.knuckle.freq_hz");
    expect(paths).toContain("surfaces.json:surfaces.grass_dry.mu");
    for (const x of errs) {
      expect(typeof x.file).toBe("string");
      expect(typeof x.path).toBe("string");
      expect(typeof x.message).toBe("string");
    }
  });

  it("parseConfigBundle — без IO: пустой bundle даёт дефолты и ошибки валидации", () => {
    const p = parseConfigBundle({});
    expect(p.cfgHash).toBe("");
    expect(p.cfg.physics.ball.R).toBe(0.11);
    const errs = validateConfig(p.cfg);
    expect(errs.length).toBeGreaterThan(0);
    expect(errs.some((x) => x.file === "manifest.json")).toBe(true);
  });
});
