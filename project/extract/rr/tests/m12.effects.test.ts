// tests/m12.effects.test.ts — M12-шаг2: применение effect_param в симуляции:
// OnShot/OnPass → AttackSystem (сила удара/паса), OnTick → Locomotion (скорость/дриблинг),
// командный охват publish(hook, params, teamId), синхронизация пайплайна из state.mutations.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle, validateConfig } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { createModifierPipeline } from "../core/events/EventSystem";
import { AttackSystem } from "../core/sim/AttackSystem";
import type { AttackTeam, BallLike, PlayerState } from "../core/sim/AttackSystem";
import { createPlayerState, stepPlayer } from "../core/sim/Locomotion";
import type { PlayerState as LocoPlayerState } from "../core/sim/Locomotion";
import { bakePlayerProfile } from "../stats/StatResolver";
import type { PlayerSpec } from "../stats/StatResolver";
import { Pcg32Rng } from "../core/math/rng";
import { MatchSim, createMatchState } from "../core/sim/MatchSim";
import type { Command, TeamId } from "../shared/contracts";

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
  "mutations.json",
  "ball_registry.json",
  "schema_meta.json",
  "manifest.json",
];
function loadCfg(): ImmutableConfig {
  const b: ConfigBundle = {};
  for (const n of FILES) b[n] = JSON.parse(readFileSync(join(CFG_DIR, n), "utf8")) as unknown;
  const parsed = parseConfigBundle(b);
  expect(validateConfig(parsed.cfg)).toEqual([]);
  return parsed.cfg;
}
const cfg = loadCfg();

const ALL_STATS: Record<string, number> = {
  sprint_speed: 75, acceleration: 75, agility: 75, balance: 75, strength: 75,
  stamina: 75, jumping: 75, ball_control: 75, dribbling: 75, short_passing: 75,
  long_passing: 75, crossing: 75, curve: 75, finishing: 75, shot_power: 75,
  long_shots: 75, volleys: 75, standing_tackle: 75, sliding_tackle: 75,
  interceptions: 75, positioning: 75, gk_reflexes: 70, gk_diving: 70,
  gk_handling: 70, gk_positioning: 70,
};
function makeSpec(): PlayerSpec {
  return { id: 1, role: "FWD", stats: { ...ALL_STATS }, preferredFoot: "right", weakFoot: 3, traits: [], preferredRoles: [] };
}
const env = { stadium: "mvp_60x40_classic", weather: "clear" };
const flags: Record<string, boolean> = {};

function makeAttackPlayer(over?: Partial<PlayerState>): PlayerState {
  return {
    id: 1, teamId: 0, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0,
    activeFoot: "right", weakFoot: 3, stamina: 100, energy: 1, ...over,
  } as PlayerState;
}
function makeBall(over?: Partial<BallLike>): BallLike {
  return {
    pos: { x: 0, y: 0.11, z: 0 }, vel: { x: 0, y: 0, z: 0 }, spin: { x: 0, y: 0, z: 0 },
    state: "held", ownerId: 1, lastTouchTeamId: 0, passTargetId: undefined, ...over,
  };
}
function makeCmd(over?: Partial<Command>): Command {
  return { playerId: 1, type: "shot.normal", dir: { x: 1, y: 0, z: 0 }, charge: 0.85, tick: 1, seq: 1, ...over } as Command;
}
function teamOf(teamId: TeamId, hasPossession: boolean): AttackTeam {
  return { teamId, hasPossession, opponentTouched: false };
}
function velMag(v: { x: number; y: number; z: number }): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

describe("M12-шаг2 — командный охват pipeline", () => {
  it("командный модификатор виден только своей команде; глобальный — всем", () => {
    const pipe = createModifierPipeline(4, 2.0);
    expect(pipe.add({ id: "sb0", priority: 10, maxMultiplier: 1.75, effects: { run_speed_mult: 1.5 }, active: true, teamId: 0 })).toBe(true);
    expect(pipe.add({ id: "gk", priority: 40, maxMultiplier: 1.5, effects: { gk_scale_mult: 1.4 }, active: true })).toBe(true);
    expect(pipe.publish("OnTick", { run_speed_mult: 1, gk_scale_mult: 1 }, 0)).toEqual({ run_speed_mult: 1.5, gk_scale_mult: 1.4 });
    expect(pipe.publish("OnTick", { run_speed_mult: 1, gk_scale_mult: 1 }, 1)).toEqual({ run_speed_mult: 1, gk_scale_mult: 1.4 });
    // Публикация без teamId командные не видит (глобальные — видит).
    expect(pipe.publish("OnTick", { run_speed_mult: 1, gk_scale_mult: 1 })).toEqual({ run_speed_mult: 1, gk_scale_mult: 1.4 });
    expect(pipe.ids().size()).toBe(2);
    expect(pipe.remove("sb0")).toBe(true);
    expect(pipe.ids().size()).toBe(1);
  });
});

describe("M12-шаг2 — Locomotion: run_speed_mult / dribble_control_mult", () => {
  it("runSpeed=1.5 → дальность спринта за120 тиков больше базовой (и не более ×2)", () => {
    const profile = bakePlayerProfile(cfg, makeSpec(), "standard", "normal", env, flags);
    const runFor = (mult?: number): number => {
      let p = createPlayerState({ x: 0, y: 0, z: 0 }, Math.PI / 2, profile);
      const inp = { x: 1, z: 0, sprint: true };
      for (let i = 0; i < 120; i++) {
        const r = stepPlayer(p, inp, undefined, cfg, mult !== undefined ? { runSpeed: mult } : undefined);
        p = r.player;
      }
      return p.pos.x;
    };
    const base = runFor(undefined);
    const boosted = runFor(1.5);
    expect(boosted).toBeGreaterThan(base);
    expect(boosted).toBeLessThan(base * 2);
    expect(base).toBeGreaterThan(1); // спринт реально идёт (регресс-страховка)
  });

  it("dribble=1.5 → касание мягче (импульс dribble_touch меньше базового)", () => {
    const profile = bakePlayerProfile(cfg, makeSpec(), "standard", "normal", env, flags);
    const touch = (mult?: number): number => {
      const p: LocoPlayerState = { ...createPlayerState({ x: 0, y: 0, z: 0 }, Math.PI / 2, profile), hasBall: true };
      const ball = { pos: { x: 0.5, y: 0.11, z: 0 }, vel: { x: 0, y: 0, z: 0 }, ownerId: 1 };
      const r = stepPlayer(p, { x: 1, z: 0, sprint: false }, ball, cfg, mult !== undefined ? { dribble: mult } : undefined);
      expect(r.impulse).toBeDefined();
      expect(r.impulse?.kind).toBe("dribble_touch");
      return velMag(r.impulse?.vel ?? { x: 0, y: 0, z: 0 });
    };
    const base = touch(undefined);
    const sticky = touch(1.5);
    expect(base).toBeGreaterThan(0);
    expect(sticky).toBeLessThan(base);
    expect(sticky).toBeCloseTo(base / 1.5, 5);
  });
});

describe("M12-шаг2 — AttackSystem: shot_power_mult / pass_power_mult", () => {
  it("shotPowerMult=1.5 → скорость удара строго больше (одинаковый RNG, без клэмпа-равенства)", () => {
    const profile = bakePlayerProfile(cfg, makeSpec(), "standard", "normal", env, flags);
    const system = new AttackSystem();
    const shoot = (mult?: number): number => {
      const rng = new Pcg32Rng(7);
      const res = system.execute(
        makeCmd({ charge: 0.4 }),
        makeAttackPlayer({ pos: { x: 12, y: 0, z: 0 }, kickCooldownTicks: 0 }),
        makeBall({ pos: { x: 12, y: 0.11, z: 0 } }),
        teamOf(0, true),
        rng,
        cfg,
        profile,
        { shotDistanceM: 18, attackDirX: 1, goalLineX: 30, shotPowerMult: mult },
      );
      expect(res.action).toBe("shot");
      return velMag(res.ball.vel);
    };
    const base = shoot(undefined);
    const boosted = shoot(1.5);
    expect(base).toBeGreaterThan(0);
    expect(boosted).toBeGreaterThan(base); // raw < cap: min(cap, raw×1.5) > raw
  });

  it("passPowerMult=1.5 → скорость паса строго больше (charge=charge_max → factor=1)", () => {
    const profile = bakePlayerProfile(cfg, makeSpec(), "standard", "normal", env, flags);
    const system = new AttackSystem();
    const pass = (mult?: number): number => {
      const rng = new Pcg32Rng(11);
      const mate = makeAttackPlayer({ id: 2, pos: { x: 3, y: 0, z: 0 } });
      const res = system.execute(
        makeCmd({ type: "pass.normal", charge: 0.5, dir: { x: 1, y: 0, z: 0 } }),
        makeAttackPlayer({ pos: { x: 0, y: 0, z: 0 }, passCooldownTicks: 0 }),
        makeBall({ pos: { x: 0, y: 0.11, z: 0 } }),
        teamOf(0, true),
        rng,
        cfg,
        profile,
        { teammates: [mate], passPowerMult: mult },
      );
      expect(res.action).toBe("pass");
      return velMag(res.ball.vel);
    };
    const base = pass(undefined);
    const boosted = pass(1.5);
    expect(base).toBeGreaterThan(0);
    expect(boosted).toBeGreaterThan(base);
  });
});

describe("M12-шаг2 — MatchSim: синхронизация пайплайна из state.mutations", () => {
  it("окно big_ball@4093..4693 (seed77): activeModifiers0→1→0 на границах окна", () => {
    const opts = { seed: 77, halfTimeTicks: 3600, halfTimeBreakTicks: 2, mutations: true };
    const sim = new MatchSim(cfg, opts);
    let state = createMatchState(cfg, opts);
    let sawOn = false;
    let sawOffAfter = false;
    for (let t = 0; t < 5200; t++) {
      const r = sim.stepBot(state);
      state = r.state;
      if (state.tick === 4092) expect(sim.activeModifiers()).toBe(0);
      if (state.tick === 4093) {
        expect(sim.activeModifiers()).toBe(1);
        sawOn = true;
      }
      if (state.tick >= 4693) {
        expect(sim.activeModifiers()).toBe(0);
        sawOffAfter = true;
        break;
      }
    }
    expect(sawOn).toBe(true);
    expect(sawOffAfter).toBe(true);
    expect(state.mutations.size()).toBe(1);
  }, 30000);
});
