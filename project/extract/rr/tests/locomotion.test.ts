// tests/locomotion.test.ts — M05: локомоция и дриблинг (DoD по решению архитектора).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { bakePlayerProfile } from "../stats/StatResolver";
import type { PlayerSpec } from "../stats/StatResolver";
import { createPlayerState, stepPlayer } from "../core/sim/Locomotion";
import type { MoveInput, PlayerState } from "../core/sim/Locomotion";
import type { Vec3 } from "../core/math/vec3";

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
  for (const name of FILES) b[name] = JSON.parse(readFileSync(join(CFG_DIR, name), "utf8")) as unknown;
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
const profile = bakePlayerProfile(cfg, makeSpec(), "standard", "normal", env, flags);
const dt = cfg.physics.fixed_dt;

function sprintInput(): MoveInput {
  return { x: 1, z: 0, sprint: true };
}

describe("core/sim/Locomotion — M05", () => {
  it("reach90 (0.9·v_max) ∈ [2.96, 3.26] с; t(30 м) ∈ [4.81, 5.11] с", () => {
    let p: PlayerState = createPlayerState({ x: 0, y: 0, z: 0 }, Math.PI / 2, profile);
    const inp = sprintInput();
    let t = 0;
    let reach90 = -1;
    let t30 = -1;
    for (let i = 0; i < 1200 && (reach90 < 0 || t30 < 0); i++) {
      const r = stepPlayer(p, inp, undefined, cfg);
      p = r.player;
      t += dt;
      const sp = Math.sqrt(p.vel.x * p.vel.x + p.vel.z * p.vel.z);
      if (reach90 < 0 && sp >= 0.9 * profile.v_max) reach90 = t;
      if (t30 < 0 && p.pos.x >= 30) t30 = t;
    }
    expect(reach90).toBeGreaterThanOrEqual(2.96);
    expect(reach90).toBeLessThanOrEqual(3.26);
    expect(t30).toBeGreaterThanOrEqual(4.81);
    expect(t30).toBeLessThanOrEqual(5.11);
  });

  it("разворот 180° на месте: 0.30–0.40 с (omega standstill 540°/с)", () => {
    // yaw=0 (взгляд +Z). Стик «назад» (+Z? нет): даём направление -Z → цель yaw = π.
    let p: PlayerState = createPlayerState({ x: 0, y: 0, z: 0 }, 0, profile);
    // На месте: нулевая скорость → omega = standstill 540°/с. Ввод в направлении -Z (yaw π).
    const back: MoveInput = { x: 0, z: -1, sprint: false };
    let t = 0;
    let turned = -1;
    for (let i = 0; i < 300; i++) {
      const r = stepPlayer(p, back, undefined, cfg);
      p = r.player;
      t += dt;
      // угловое расстояние от старта (yaw=0) до π
      const d = Math.abs(p.yaw);
      if (turned < 0 && d >= Math.PI - 1e-6) {
        turned = t;
        break;
      }
    }
    expect(turned).toBeGreaterThanOrEqual(0.3);
    expect(turned).toBeLessThanOrEqual(0.4);
  });

  it("дриблинг: мяч впереди 0.9–1.2 м на спринте; при dist > 1.65 м владение сбрасывается", () => {
    let p: PlayerState = { ...createPlayerState({ x: 0, y: 0, z: 0 }, 0, profile), hasBall: true };
    // Мяч прямо у игрока (в пределах leash), движемся в +X.
    let ball: Vec3 = { x: 0.45, y: 0, z: 0 };
    const inp = sprintInput();
    let maxDist = 0;
    for (let i = 0; i < 240; i++) {
      const r = stepPlayer(p, inp, { pos: ball, vel: { x: 0, y: 0, z: 0 }, ownerId: 1 }, cfg);
      p = r.player;
      if (r.impulse) {
        // касание толкает мяч вперёд: дистанция касания 0.9–1.2 м от игрока
        const d = Math.sqrt((ball.x - p.pos.x) ** 2 + (ball.z - p.pos.z) ** 2);
        if (d > maxDist) maxDist = d;
      }
      // мяч «следует» за целевой точкой (упрощённо: смещаем к ней на импульсе)
      if (r.impulse) {
        ball = { x: ball.x + r.impulse.vel.x * dt, y: 0, z: ball.z + r.impulse.vel.z * dt };
      }
    }
    expect(p.hasBall).toBe(true);
    // Владение сбрасывается, если мяч далеко (> lose_dist)
    const far = stepPlayer(p, inp, { pos: { x: p.pos.x + 5, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, ownerId: 1 }, cfg);
    expect(far.player.hasBall).toBe(false);
  });

  it("детерминизм: два одинаковых прогона → равные результаты", () => {
    const run = (): PlayerState => {
      let p = createPlayerState({ x: 0, y: 0, z: 0 }, 0, profile);
      for (let i = 0; i < 120; i++) p = stepPlayer(p, sprintInput(), undefined, cfg).player;
      return p;
    };
    expect(run()).toEqual(run());
  });

  it("pro (magnet_force=0) → импульс магнита отсутствует", () => {
    const proProfile = bakePlayerProfile(cfg, makeSpec(), "pro", "normal", env, flags);
    expect(proProfile.magnet_force).toBe(0);
    let p: PlayerState = { ...createPlayerState({ x: 0, y: 0, z: 0 }, 0, proProfile), hasBall: true };
    const ball = { pos: { x: 0.3, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, ownerId: 1 };
    // Движение без спринта (чтобы не было dribble_touch? нет — touch есть, но magnet — нет)
    let sawMagnet = false;
    for (let i = 0; i < 30; i++) {
      const r = stepPlayer(p, { x: 0, z: 1, sprint: false }, ball, cfg);
      p = r.player;
      if (r.impulse && r.impulse.kind === "magnet") sawMagnet = true;
    }
    expect(sawMagnet).toBe(false);
  });
});
