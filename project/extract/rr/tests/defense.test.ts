// tests/defense.test.ts — M07: DefenseSystem (standing, slide, contain/jockey, shoulder, fouls, hard surface).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig, RuleSetConfig } from "../core/config/types";
import { bakePlayerProfile } from "../stats/StatResolver";
import type { PlayerSpec } from "../stats/StatResolver";
import { createPlayerState } from "../core/sim/Locomotion";
import { DefenseSystem, stepDefense } from "../core/sim/DefenseSystem";
import type { DefenseBall, DefensePlayer } from "../core/sim/DefenseSystem";
import type { Command } from "../shared/contracts";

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

const STATS: Record<string, number> = {
  sprint_speed: 75, acceleration: 75, agility: 75, balance: 75, strength: 75, stamina: 75, jumping: 75,
  ball_control: 75, dribbling: 75, short_passing: 75, long_passing: 75, crossing: 75, curve: 75,
  finishing: 75, shot_power: 75, long_shots: 75, volleys: 75, standing_tackle: 75, sliding_tackle: 75,
  interceptions: 75, positioning: 75, gk_reflexes: 70, gk_diving: 70, gk_handling: 70, gk_positioning: 70,
};
const env = { stadium: "mvp_60x40_classic", weather: "clear" };

function makePlayer(id: number, teamId: 0 | 1, x: number, z: number, yaw: number): DefensePlayer {
  const spec: PlayerSpec = {
    id, role: id === 1 || id === 11 ? "GK" : "DEF", stats: { ...STATS },
    preferredFoot: "right", weakFoot: 3, traits: [], preferredRoles: [],
  };
  const profile = bakePlayerProfile(cfg, spec, "standard", "normal", env, {});
  const base = createPlayerState({ x, y: 0, z }, yaw, profile);
  return { ...base, id, teamId, role: spec.role, activeFoot: "right", stats: { ...STATS } };
}

function makeBall(over?: Partial<DefenseBall>): DefenseBall {
  return {
    pos: { x: 0.5, y: 0.11, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    spin: { x: 0, y: 0, z: 0 },
    state: "free",
    ownerId: undefined,
    lastTouchTeamId: undefined,
    passTargetId: undefined,
    rehitLockTicks: 0,
    ...over,
  };
}

function cmd(playerId: number, type: string, dir = { x: 1, y: 0, z: 0 }): Command {
  return { playerId, type, dir, charge: 0, tick: 0, seq: 1 };
}

describe("DefenseSystem (M07)", () => {
  it("standing_tackle: windup 3 + active ловит мяч в конусе и выбивает его", () => {
    const ds = new DefenseSystem(cfg);
    let players = [makePlayer(2, 0, 0, 0, Math.PI / 2), makePlayer(12, 1, 10, 10, 0)];
    let ball = makeBall({ pos: { x: 0.5, y: 0.11, z: 0 } });
    let touched = false;
    for (let t = 0; t < 5; t++) {
      const r = ds.step(players, ball, t === 0 ? [cmd(2, "def.standing_tackle")] : [], {}, { tick: t });
      players = r.players;
      ball = r.ball;
      if (r.events.some((e) => e.type === "tackle_hit")) touched = true;
    }
    expect(touched).toBe(true);
    expect(ball.ownerId).toBeUndefined();
    expect(ball.lastTouchTeamId).toBe(0);
    expect(Math.hypot(ball.vel.x, ball.vel.z)).toBeGreaterThan(5);
  });

  it("standing_tackle: промах вне конуса → recovery и contain/jockey-режимы", () => {
    const ds = new DefenseSystem(cfg);
    let players = [makePlayer(2, 0, 0, 0, Math.PI / 2), makePlayer(12, 1, 10, 10, 0)];
    const ball = makeBall({ pos: { x: -1.0, y: 0.11, z: 0 } });
    let modeAfter = "";
    for (let t = 0; t < 12; t++) {
      const r = ds.step(players, ball, t === 0 ? [cmd(2, "def.standing_tackle")] : [], {}, { tick: t });
      players = r.players;
      modeAfter = r.modes[2];
    }
    expect(modeAfter).toBe("recovering");
    expect(players[0].recovering).toBe(true);
    expect(ball.ownerId).toBeUndefined();

    const r2 = stepDefense(cfg, players, makeBall({ pos: { x: 0, y: 0.11, z: 3 } }), [cmd(2, "def.contain"), cmd(12, "def.jockey")]);
    expect(r2.modes[2]).toBe("contain");
    expect(r2.modes[12]).toBe("jockey");
    expect(r2.players[0].animState).toBe("walk");
  });

  it("slide: капсула касается мяча, выбивает его и ставит rehit lock", () => {
    const ds = new DefenseSystem(cfg);
    let players = [makePlayer(2, 0, 0, 0, Math.PI / 2), makePlayer(12, 1, 10, 10, 0)];
    let ball = makeBall({ pos: { x: 0.9, y: 0.11, z: 0 } });
    let slideEv = false;
    let hitEv = false;
    for (let t = 0; t < 3; t++) {
      const r = ds.step(players, ball, t === 0 ? [cmd(2, "def.slide")] : [], {}, { tick: t });
      players = r.players;
      ball = r.ball;
      if (r.events.some((e) => e.type === "slide")) slideEv = true;
      if (r.events.some((e) => e.type === "tackle_hit")) hitEv = true;
    }
    expect(slideEv).toBe(true);
    expect(hitEv).toBe(true);
    expect(players[0].sliding).toBe(true);
    expect(players[0].animState).toBe("tackle_slide");
    expect(ball.ownerId).toBeUndefined();
    expect(ball.lastTouchTeamId).toBe(0);
    expect(ball.rehitLockTicks).toBeGreaterThan(0);
    expect(Math.hypot(ball.vel.x, ball.vel.z)).toBeGreaterThan(8);
  });

  it("slide: подкат сзади в ноги без мяча — фол (cos > 0.65)", () => {
    const ds = new DefenseSystem(cfg);
    let players = [makePlayer(2, 0, 0, 0, Math.PI / 2), makePlayer(12, 1, 0.55, 0, Math.PI / 2)];
    const ball = makeBall({ pos: { x: -5, y: 0.11, z: 5 } });
    let foul = false;
    for (let t = 0; t < 3; t++) {
      const r = ds.step(players, ball, t === 0 ? [cmd(2, "def.slide")] : [], {}, { tick: t });
      players = r.players;
      if (r.events.some((e) => e.type === "foul")) foul = true;
    }
    expect(foul).toBe(true);
  });

  it("hard surface + autoForbidSlideOnHard: подкат = стоячий блок без tackle_slide", () => {
    const ds = new DefenseSystem(cfg);
    const players = [makePlayer(2, 0, 0, 0, Math.PI / 2), makePlayer(12, 1, 10, 10, 0)];
    const ruleSet: RuleSetConfig = { autoForbidSlideOnHard: true, forbidSlideTackles: false };
    const r = stepDefense(cfg, players, makeBall(), [cmd(2, "def.slide")], ruleSet, { surfaceId: "concrete", tick: 0 });
    expect(r.events.some((e) => e.type === "slide")).toBe(false);
    expect(r.players[0].sliding).toBe(false);
    expect(r.players[0].animState).not.toBe("tackle_slide");
    expect(r.modes[2]).toBe("standing_windup");
  });

  it("shoulder_charge: импульс 350 Н × 0.25 с даёт Δv ≈ 1.17 м/с без knockdown", () => {
    const ds = new DefenseSystem(cfg);
    let players = [makePlayer(2, 0, 0, 0, Math.PI / 2), makePlayer(12, 1, 0.6, 0, Math.PI / 2)];
    const ball = makeBall({ pos: { x: 10, y: 0.11, z: 10 } });
    for (let t = 0; t < 15; t++) {
      const r = ds.step(players, ball, t === 0 ? [cmd(2, "def.shoulder_charge")] : [], {}, { tick: t });
      players = r.players;
    }
    const target = players[1];
    const dv = Math.hypot(target.vel.x, target.vel.z);
    expect(dv).toBeGreaterThan(1.0);
    expect(dv).toBeLessThan(1.35);
    expect(target.knockedDown).toBe(false);
  });
});
