// tests/ballRegistry.test.ts — T-BALL1: ball_registry.json + флаг feature_flags.ball_physics_presets.era.
// era=null (default) → физика идентична базе; era=id → мерж профиля; bad id/нет файла → ошибки валидации.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MANIFEST_FILE_COUNT, parseConfigBundle, validateConfig } from "../core/config/ConfigLoader";
import type { ConfigBundle } from "../core/config/types";

const CFG_DIR = join(process.cwd(), "config");
const BASE_FILES = [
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

function readJson(name: string): unknown {
  return JSON.parse(readFileSync(join(CFG_DIR, name), "utf8")) as unknown;
}

function baseBundle(): ConfigBundle {
  const b: ConfigBundle = {};
  for (const n of BASE_FILES) b[n] = readJson(n);
  return b;
}

function bundleWithRegistry(): ConfigBundle {
  const b = baseBundle();
  b["ball_registry.json"] = readJson("ball_registry.json");
  return b;
}

function setEra(b: ConfigBundle, era: unknown): void {
  const ff = b["feature_flags.json"] as Record<string, unknown>;
  const presets = ff["ball_physics_presets"] as Record<string, unknown>;
  presets["era"] = era;
}

describe("T-BALL1 — ball_registry + era", () => {
  it("era=null (default): физика идентична базовому bundle, валидация чистая, 8 эпох", () => {
    const cfgA = parseConfigBundle(bundleWithRegistry()).cfg;
    const cfgB = parseConfigBundle(baseBundle()).cfg;
    expect(cfgA.physics.ball.m).toBe(cfgB.physics.ball.m);
    expect(cfgA.physics.ball.k_aero).toBe(cfgB.physics.ball.k_aero);
    expect(cfgA.physics.aero.Cd_table).toEqual(cfgB.physics.aero.Cd_table);
    expect(cfgA.physics.aero.knuckle.v_min).toBe(26);
    expect(validateConfig(cfgA)).toEqual([]);
    expect(validateConfig(cfgB)).toEqual([]);
    expect(cfgA.ballRegistry !== undefined).toBe(true);
    expect(cfgA.ballRegistry?.eras.size()).toBe(8);
  });

  it("era=low_seam_8: мерж массы/k_aero/I (438 г — измеренная масса), Cd_table со сдвигом на vcrit=20, knuckle v_min=15", () => {
    const b = bundleWithRegistry();
    setEra(b, "low_seam_8");
    const cfg = parseConfigBundle(b).cfg;
    expect(cfg.physics.ball.m).toBe(0.438);
    expect(cfg.physics.ball.k_aero).toBe(0.0521);
    expect(cfg.physics.ball.I).toBe(0.00357);
    const cd = cfg.physics.aero.Cd_table;
    expect(cd[0][0]).toBe(0); // cd(0) не двигается
    const at20 = cd.find((r) => r[0] === 20);
    expect(at20 !== undefined).toBe(true);
    expect(at20?.[1]).toBe(0.33); // кризис-центр сдвинут на vcrit=20
    for (let i = 1; i < cd.length; i++) expect(cd[i][0]).toBeGreaterThan(cd[i - 1][0]);
    expect(cfg.physics.aero.knuckle.v_min).toBe(15);
    expect(validateConfig(cfg)).toEqual([]);
  });

  it("era=unknown id → ошибка валидации с id и списком доступных эпох", () => {
    const b = bundleWithRegistry();
    setEra(b, "nope");
    const cfg = parseConfigBundle(b).cfg;
    const errs = validateConfig(cfg);
    expect(errs.length > 0).toBe(true);
    expect(errs[0].message).toContain("nope");
    expect(errs[0].message).toContain("leather_32");
    // физика не меняется при неизвестном id
    expect(cfg.physics.ball.m).toBe(0.43);
  });

  it("era задан, но ball_registry.json отсутствует → ошибка; физика остаётся базовой", () => {
    const b = baseBundle();
    setEra(b, "leather_32");
    const cfg = parseConfigBundle(b).cfg;
    const errs = validateConfig(cfg);
    expect(errs.some((e) => e.message.includes("отсутствует"))).toBe(true);
    expect(cfg.physics.ball.m).toBe(0.43);
    expect(cfg.physics.ball.k_aero).toBe(0.053);
  });

  it("manifest.order = MANIFEST_FILE_COUNT (12, +mutations.json M12) и содержит ball_registry.json", () => {
    const cfg = parseConfigBundle(bundleWithRegistry()).cfg;
    expect(MANIFEST_FILE_COUNT).toBe(12);
    expect(cfg.manifest.order.size()).toBe(MANIFEST_FILE_COUNT);
    expect(cfg.manifest.order).toContain("ball_registry.json");
    expect(validateConfig(cfg)).toEqual([]);
  });
});
