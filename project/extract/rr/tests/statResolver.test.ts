// tests/statResolver.test.ts — M04: Stat & Preset Engine (bakePlayerProfile → CachedPlayerPhysics).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import {
  bakePlayerProfile,
  weakFootMultiplier,
  weakFootPassMultiplier,
} from "../stats/StatResolver";
import type { PlayerSpec } from "../stats/StatResolver";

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

const cfg: ImmutableConfig = parseConfigBundle(loadBundle()).cfg;

function makeSpec(overrides?: Partial<PlayerSpec>): PlayerSpec {
  const stats: Record<string, number> = {
    sprint_speed: 75,
    acceleration: 75,
    agility: 75,
    balance: 75,
    strength: 75,
    stamina: 75,
    jumping: 75,
    ball_control: 75,
    dribbling: 75,
    short_passing: 75,
    long_passing: 75,
    crossing: 75,
    curve: 75,
    finishing: 75,
    shot_power: 75,
    long_shots: 75,
    volleys: 75,
    standing_tackle: 75,
    sliding_tackle: 75,
    interceptions: 75,
    positioning: 75,
    gk_reflexes: 70,
    gk_diving: 70,
    gk_handling: 70,
    gk_positioning: 70,
  };
  const base: PlayerSpec = {
    id: 1,
    role: "FWD",
    stats,
    preferredFoot: "right",
    weakFoot: 3,
    traits: [],
    preferredRoles: [],
  };
  return { ...base, ...overrides, stats: { ...stats, ...(overrides?.stats ?? {}) } };
}

const env = { stadium: "mvp_60x40_classic", weather: "clear" };
const flags: Record<string, boolean> = {};

describe("stats/StatResolver — M04", () => {
  it("stat 99 + speedster + arcade_rush → v_max ≤ 9.3, first_touch_damping ≤ 0.96", () => {
    const spec = makeSpec({
      stats: { sprint_speed: 99, ball_control: 99 },
      preferredRoles: ["speedster"],
    });
    const p = bakePlayerProfile(cfg, spec, "standard", "arcade_rush", env, flags);
    expect(p.v_max).toBeLessThanOrEqual(9.3);
    expect(p.first_touch_damping).toBeLessThanOrEqual(0.96);
    // speedster + arcade_rush реально разгоняют sprint
    const base = bakePlayerProfile(cfg, makeSpec(), "standard", "normal", env, flags);
    expect(p.v_max).toBeGreaterThan(base.v_max);
  });

  it("pro presets → dribble_magnet_force === 0.0 при любом dribbling", () => {
    const low = makeSpec({ stats: { dribbling: 1 } });
    const high = makeSpec({ stats: { dribbling: 99 } });
    expect(bakePlayerProfile(cfg, low, "pro", "normal", env, flags).magnet_force).toBe(0.0);
    expect(bakePlayerProfile(cfg, high, "pro", "normal", env, flags).magnet_force).toBe(0.0);
  });

  it("rookie → dribble_magnet_force > 0", () => {
    const p = bakePlayerProfile(cfg, makeSpec(), "rookie", "normal", env, flags);
    expect(p.magnet_force).toBeGreaterThan(0);
    expect(p.magnet_force).toBe(18.0);
  });

  it("детерминизм: одинаковый spec → глубоко равные результаты", () => {
    const spec = makeSpec({ preferredRoles: ["speedster", "finisher"], traits: ["velvet_touch"] });
    const a = bakePlayerProfile(cfg, spec, "standard", "arcade_rush", env, flags);
    const b = bakePlayerProfile(cfg, spec, "standard", "arcade_rush", env, flags);
    expect(a).toEqual(b);
  });

  it("статы вне 1..99 клампятся (не падают)", () => {
    const spec = makeSpec({ stats: { sprint_speed: 200, acceleration: -5 } });
    const p = bakePlayerProfile(cfg, spec, "standard", "normal", env, flags);
    // кламп в 1..99 не выбрасывает ошибку и даёт конечный профиль
    expect(Number.isFinite(p.v_max)).toBe(true);
    expect(Number.isFinite(p.a0)).toBe(true);
  });

  it("профиль не зависит от formatId (функция не принимает formatId)", () => {
    // bakePlayerProfile принимает (cfg, spec, controlPreset, tempo, env, flags) — без formatId.
    expect(bakePlayerProfile.length).toBe(6);
  });

  it("слабая нога: both/foot=5 → 1.0, иначе penalty", () => {
    expect(weakFootMultiplier(cfg, "both", 1)).toBe(1.0);
    expect(weakFootMultiplier(cfg, "right", 5)).toBe(1.0);
    expect(weakFootMultiplier(cfg, "right", 1)).toBe(0.7);
    expect(weakFootPassMultiplier(cfg, "right", 1)).toBe(0.95);
  });
});
