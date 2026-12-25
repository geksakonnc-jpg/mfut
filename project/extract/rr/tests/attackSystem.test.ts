// tests/attackSystem.test.ts — M06: AttackSystem (Elevation Solver, first_time, rebound, pro magnet, trap_and_turn).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { bakePlayerProfile } from "../stats/StatResolver";
import type { PlayerSpec } from "../stats/StatResolver";
import { Pcg32Rng } from "../core/math/rng";
import { stepBall } from "../core/physics/stepBall";
import type { BallState } from "../core/physics/types";
import type { BallEnv } from "../core/physics/types";
import type { Command, TeamId } from "../shared/contracts";
import {
  AttackSystem,
  aimShotAtGoal,
  applyPassMagnet,
  attackContext,
  computeErrorModel,
  isFirstTime,
  reboundWindowS,
  selectPassTarget,
  solveElevation,
  trapAndTurn,
} from "../core/sim/AttackSystem";
import type { AttackTeam, BallLike, PlayerState } from "../core/sim/AttackSystem";

function makeBall(over?: Partial<BallLike>): BallLike {
  return {
    pos: { x: 0, y: 0.11, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    spin: { x: 0, y: 0, z: 0 },
    state: "held",
    ownerId: 1,
    lastTouchTeamId: 0,
    passTargetId: undefined,
    ...over,
  };
}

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

const ALL_STATS: Record<string, number> = {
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

function makeSpec(overrides?: Partial<PlayerSpec>, statsOverrides?: Record<string, number>): PlayerSpec {
  const base: PlayerSpec = {
    id: 1,
    role: "FWD",
    stats: { ...ALL_STATS, ...(statsOverrides ?? {}) },
    preferredFoot: "right",
    weakFoot: 3,
    traits: [],
    preferredRoles: [],
  };
  return { ...base, ...overrides, stats: { ...ALL_STATS, ...(statsOverrides ?? {}), ...(overrides?.stats ?? {}) } };
}

const env = { stadium: "mvp_60x40_classic", weather: "clear" };
const flags: Record<string, boolean> = {};

function makePlayer(over?: Partial<PlayerState>): PlayerState {
  return {
    id: 1,
    teamId: 0,
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    activeFoot: "right",
    weakFoot: 3,
    stamina: 100,
    energy: 1,
    ...over,
  };
}

function makeCmd(over?: Partial<Command>): Command {
  return { playerId: 1, type: "shot.normal", dir: { x: 1, y: 0, z: 0 }, charge: 0.85, tick: 1, seq: 1, ...over };
}

function teamOf(teamId: TeamId, hasPossession: boolean, opponentTouched = false): AttackTeam {
  return { teamId, hasPossession, opponentTouched };
}

function surfaceIdOf(cfgIn: ImmutableConfig): string {
  const raw = cfgIn.player as unknown as Record<string, unknown>;
  const s = raw["surface"];
  return typeof s === "string" ? s : "grass_dry";
}

/** Интегрирует мяч до достижения x = goalLineX (или до приземления), возвращает высоту y на линии. */
function flightYAtGoalLine(start: BallLike, goalLineX: number, cfgIn: ImmutableConfig): { y: number; hit: boolean } {
  const envB: BallEnv = {
    cfg: cfgIn.physics,
    surfaces: cfgIn.surfaces,
    surfaceId: surfaceIdOf(cfgIn),
    dt: cfgIn.physics.fixed_dt,
    useDrag: true,
    useMagnus: true,
    useKnuckle: true,
    gravity: 1,
  };
  let b: BallState = { pos: { ...start.pos }, vel: { ...start.vel }, spin: { ...start.spin }, sleeping: false, sleepTicks: 0 };
  let prev = { x: b.pos.x, y: b.pos.y, z: b.pos.z };
  for (let i = 0; i < 400; i++) {
    const res = stepBall(b, envB);
    b = res.ball;
    if (prev.x < goalLineX && b.pos.x >= goalLineX) {
      const denom = b.pos.x - prev.x;
      const k = denom > 1e-9 ? (goalLineX - prev.x) / denom : 1;
      return { y: prev.y + (b.pos.y - prev.y) * k, hit: true };
    }
    prev = { x: b.pos.x, y: b.pos.y, z: b.pos.z };
    if (b.pos.y <= 0.12 && b.vel.y <= 0) break;
  }
  return { y: b.pos.y, hit: false };
}

describe("core/sim/AttackSystem — M06", () => {
  it("Elevation Solver: 18 м, charge 0.85, finishing 95 → y ∈ [1.65, 1.90] у ≥90/100", () => {
    const profile = bakePlayerProfile(cfg, makeSpec({}, { finishing: 95 }), "standard", "normal", env, flags);
    const goalLineX = (cfg.match.goal as unknown as { line_x: number }).line_x;
    const distance = 18;
    const startX = goalLineX - distance;
    const system = new AttackSystem();
    let inRange = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const rng = new Pcg32Rng(seed);
      const player = makePlayer({ pos: { x: startX, y: 0, z: 0 }, kickCooldownTicks: 0 });
      const ball = makeBall({ pos: { x: startX, y: 0.11, z: 0 } });
      const cmd = makeCmd({ type: "shot.normal", charge: 0.85, dir: { x: 1, y: 0, z: 0 } });
      const res = system.execute(cmd, player, ball, teamOf(0, true), rng, cfg, profile, {
        shotDistanceM: distance,
        attackDirX: 1,
        goalLineX,
      });
      const flight = flightYAtGoalLine(res.ball, goalLineX, cfg);
      if (flight.hit && flight.y >= 1.65 && flight.y <= 1.9) inRange++;
    }
    expect(inRange).toBeGreaterThanOrEqual(90);
  });

  it("Elevation Solver: charge 1.0 (overcharge) → y > 2.0 у ≥70/100", () => {
    const profile = bakePlayerProfile(cfg, makeSpec({}, { finishing: 95 }), "standard", "normal", env, flags);
    const goalLineX = (cfg.match.goal as unknown as { line_x: number }).line_x;
    const distance = 18;
    const startX = goalLineX - distance;
    const system = new AttackSystem();
    let above = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const rng = new Pcg32Rng(seed);
      const player = makePlayer({ pos: { x: startX, y: 0, z: 0 }, kickCooldownTicks: 0 });
      const ball = makeBall({ pos: { x: startX, y: 0.11, z: 0 } });
      const cmd = makeCmd({ type: "shot.normal", charge: 1.0, dir: { x: 1, y: 0, z: 0 } });
      const res = system.execute(cmd, player, ball, teamOf(0, true), rng, cfg, profile, {
        shotDistanceM: distance,
        attackDirX: 1,
        goalLineX,
      });
      const flight = flightYAtGoalLine(res.ball, goalLineX, cfg);
      if (flight.hit && flight.y > 2.0) above++;
    }
    expect(above).toBeGreaterThanOrEqual(70);
  });

  it("solveElevation: safe-цель в [1.65,1.90], overcharge добавляет overcharge_max_y_add", () => {
    const solSafe = solveElevation(cfg, { distance: 18, charge: 0.85, speed: 25, startY: 0.11 });
    expect(solSafe.targetY).toBeGreaterThanOrEqual(1.65);
    expect(solSafe.targetY).toBeLessThanOrEqual(1.9);
    expect(solSafe.overcharged).toBe(false);
    const solOver = solveElevation(cfg, { distance: 18, charge: 1.0, speed: 25, startY: 0.11 });
    expect(solOver.overcharged).toBe(true);
    expect(solOver.targetY).toBeGreaterThan(2.0);
  });

  it("first_time: in_flight_pass + приём своей команды → with_ball; после соперника/free → without_ball", () => {
    const ballPass: BallLike = makeBall({ state: "in_flight_pass", ownerId: 1, lastTouchTeamId: 0, passTargetId: 2 });
    expect(attackContext(ballPass, teamOf(0, true))).toBe("with_ball");
    expect(attackContext(ballPass, teamOf(0, true, true))).toBe("without_ball");
    expect(attackContext({ ...ballPass, state: "free" }, teamOf(0, true))).toBe("without_ball");
    const receiver = makePlayer({ id: 2, firstTime: true });
    expect(isFirstTime(ballPass, teamOf(0, true), receiver)).toBe(true);
    const shotBall: BallLike = makeBall({ state: "in_flight_shot", ownerId: 1, lastTouchTeamId: 0, passTargetId: 2 });
    expect(attackContext(shotBall, teamOf(0, true))).toBe("with_ball");
    expect(attackContext(shotBall, teamOf(1, true))).toBe("without_ball");
  });

  it("first_time: shot.volley разрешён при in_flight_pass и контексте with_ball", () => {
    const profile = bakePlayerProfile(cfg, makeSpec(), "standard", "normal", env, flags);
    const rng = new Pcg32Rng(42);
    const ball = makeBall({ state: "in_flight_pass", ownerId: 1, lastTouchTeamId: 0, passTargetId: 2, pos: { x: 10, y: 0.5, z: 0 } });
    const receiver = makePlayer({ id: 2, pos: { x: 12, y: 0, z: 0 }, firstTime: true });
    const cmd = makeCmd({ playerId: 2, type: "shot.volley", charge: 0.6 });
    const res = new AttackSystem().execute(cmd, receiver, ball, teamOf(0, true), rng, cfg, profile, { shotDistanceM: 18, goalLineX: 30, attackDirX: 1 });
    expect(res.action).toBe("shot");
    expect(res.shotType).toBe("volley");
    expect(res.ball.state).toBe("in_flight_shot");
    expect(res.events.some((e) => e.type === "ball_kick")).toBe(true);
    // без first_time и без владения — отказ
    const resDenied = new AttackSystem().execute(cmd, makePlayer({ id: 2 }), ball, teamOf(1, false), new Pcg32Rng(42), cfg, profile);
    expect(resDenied.action).toBe("none");
  });

  it("rebound_bonus: окно 0.3 с после post_hit/gk_save → бонус есть; позже — нет", () => {
    const win = reboundWindowS(cfg);
    expect(win).toBe(0.3);
    const profile = bakePlayerProfile(cfg, makeSpec(), "standard", "normal", env, flags);
    const ball = makeBall({ state: "held", ownerId: 1, lastTouchTeamId: 0, pos: { x: 12, y: 0.11, z: 0 } });
    const cmd = makeCmd({ charge: 0.85 });
    const inWin = makePlayer({ id: 1, sinceReboundS: 0.1, pos: { x: 12, y: 0, z: 0 } });
    const outWin = makePlayer({ id: 1, sinceReboundS: 0.6, pos: { x: 12, y: 0, z: 0 } });
    const r1 = new AttackSystem().execute(cmd, inWin, ball, teamOf(0, true), new Pcg32Rng(7), cfg, profile);
    const r2 = new AttackSystem().execute(cmd, outWin, ball, teamOf(0, true), new Pcg32Rng(7), cfg, profile);
    expect(r1.reboundBonus).toBeGreaterThan(1);
    expect(r2.reboundBonus).toBe(1);
  });

  it("детерминизм: одинаковый seed → глубоко равные результаты", () => {
    const profile = bakePlayerProfile(cfg, makeSpec(), "standard", "normal", env, flags);
    const ball = makeBall({ state: "held", ownerId: 1, lastTouchTeamId: 0, pos: { x: 12, y: 0.11, z: 0 } });
    const player = makePlayer({ id: 1, pos: { x: 12, y: 0, z: 0 } });
    const cmd = makeCmd({ charge: 0.85 });
    const a = new AttackSystem().execute(cmd, player, ball, teamOf(0, true), new Pcg32Rng(1234), cfg, profile, { shotDistanceM: 18, goalLineX: 30, attackDirX: 1 });
    const b = new AttackSystem().execute(cmd, player, ball, teamOf(0, true), new Pcg32Rng(1234), cfg, profile, { shotDistanceM: 18, goalLineX: 30, attackDirX: 1 });
    expect(a).toEqual(b);
  });

  it("pro (magnet_force=0): магнит приёма не притягивает; standard/rookie — притягивает", () => {
    const pro = bakePlayerProfile(cfg, makeSpec(), "pro", "normal", env, flags);
    const std = bakePlayerProfile(cfg, makeSpec(), "standard", "normal", env, flags);
    expect(pro.magnet_force).toBe(0);
    expect(std.magnet_force).toBeGreaterThan(0);
    const receiver = makePlayer({ id: 2, pos: { x: 1, y: 0, z: 0 } });
    const ball = makeBall({ state: "in_flight_pass", pos: { x: 0.9, y: 0.11, z: 0 }, vel: { x: 0, y: 0, z: 0 } });
    const mPro = applyPassMagnet(cfg, pro, ball, receiver);
    expect(mPro.magnetApplied).toBe(0);
    expect(mPro.ball.vel).toEqual(ball.vel);
    const mStd = applyPassMagnet(cfg, std, ball, receiver);
    expect(mStd.magnetApplied).toBeGreaterThan(0);
    expect(mStd.ball.vel.x).toBeGreaterThan(0);
  });

  it("trap_and_turn (DIR_BACK): приём назад гасит скорость cushion_speed_mult (0.55) с разворотом", () => {
    const cushion = (cfg.player as unknown as Record<string, Record<string, number>>)["first_touch"]["cushion_speed_mult"];
    expect(cushion).toBeCloseTo(0.55, 6);
    const ball = makeBall({ vel: { x: 10, y: 0, z: 0 } });
    const player = makePlayer({ yaw: 0 });
    // Стик направлен назад относительно скорости мяча (DIR_BACK: угол 180° ≥ angle_back_deg 120°).
    const res = trapAndTurn(cfg, ball, player, { x: -1, y: 0, z: 0 });
    expect(res.kind).toBe("turn");
    expect(res.speedMult).toBeCloseTo(0.55, 6);
    expect(res.vel.x).toBeCloseTo(10 * 0.55, 6);
    expect(res.yaw).not.toBe(player.yaw);
  });

  it("σ_final мультипликативная: weak foot / duel / body angle / fatigue множат σ_base", () => {
    const profile = bakePlayerProfile(cfg, makeSpec(), "standard", "normal", env, flags);
    const clean = computeErrorModel(cfg, makePlayer({ weakFoot: 5, energy: 1, bodyAngleDeg: 0, duelContactS: 0 }), profile);
    expect(clean.sigmaFinalDeg).toBeCloseTo(profile.sigma_angle_deg, 6);
    const weak = computeErrorModel(cfg, makePlayer({ weakFoot: 1, energy: 1 }), profile);
    expect(weak.mWeakFoot).toBeLessThan(1);
    const tired = computeErrorModel(cfg, makePlayer({ weakFoot: 5, energy: 0.1 }), profile);
    expect(tired.mFatigue).toBeGreaterThan(1);
    const angled = computeErrorModel(cfg, makePlayer({ weakFoot: 5, bodyAngleDeg: 90 }), profile);
    expect(angled.mBodyAngle).toBeGreaterThan(1);
    const duel = computeErrorModel(cfg, makePlayer({ weakFoot: 5, duelContactS: 0.4 }), profile);
    expect(duel.mDuelBalance).toBeGreaterThanOrEqual(1);
  });

  it("selectPassTarget: конус/dmax/веса выбирают адресата; за конусом — none", () => {
    const from = makePlayer({ id: 1, pos: { x: 0, y: 0, z: 0 } });
    const near = makePlayer({ id: 2, pos: { x: 10, y: 0, z: 0 } });
    const behind = makePlayer({ id: 3, pos: { x: -10, y: 0, z: 0 } });
    const choice = selectPassTarget(cfg, from, { x: 1, y: 0, z: 0 }, "ground", [from, near, behind]);
    expect(choice.targetId).toBe(2);
    expect(choice.score).toBeGreaterThan(0);
    const none = selectPassTarget(cfg, from, { x: -1, y: 0, z: 0 }, "ground", [from, near]);
    expect(none.targetId).toBeUndefined();
  });

  it("aimShotAtGoal: вне конуса направление не меняется; в конусе — доворот к створу", () => {
    const from = makePlayer({ id: 1, pos: { x: 12, y: 0, z: 0 } });
    const wide = aimShotAtGoal(cfg, { from: from.pos, dir: { x: 0, y: 0, z: 1 }, goalLineX: 30, attackDirX: 1, assistWeight: 0.45 });
    expect(wide.inCone).toBe(false);
    const inCone = aimShotAtGoal(cfg, { from: from.pos, dir: { x: 1, y: 0, z: 0.05 }, goalLineX: 30, attackDirX: 1, assistWeight: 0.85 });
    expect(inCone.inCone).toBe(true);
    expect(inCone.aimOffsetDeg).toBeGreaterThanOrEqual(0);
  });

  it("execute pass: событие ball_kick с BallKickEventData и in_flight_pass", () => {
    const profile = bakePlayerProfile(cfg, makeSpec(), "standard", "normal", env, flags);
    const player = makePlayer({ id: 1, pos: { x: 0, y: 0, z: 0 } });
    const mate = makePlayer({ id: 2, teamId: 0, pos: { x: 10, y: 0, z: 0 } });
    const ball = makeBall({ state: "held", ownerId: 1, lastTouchTeamId: 0, pos: { x: 0.3, y: 0.11, z: 0 } });
    const cmd = makeCmd({ type: "pass.ground", charge: 0.2 });
    const res = new AttackSystem().execute(cmd, player, ball, teamOf(0, true), new Pcg32Rng(99), cfg, profile, {
      teammates: [player, mate],
      passTargetId: 2,
    });
    expect(res.action).toBe("pass");
    expect(res.ball.state).toBe("in_flight_pass");
    expect(res.ball.passTargetId).toBe(2);
    const kick = res.events.find((e) => e.type === "ball_kick");
    expect(kick).toBeDefined();
    if (kick && kick.type === "ball_kick") {
      expect(kick.data.shotType).toBe("normal");
      expect(kick.data.chargeRatio).toBeCloseTo(0.2, 6);
      expect(kick.data.speed).toBeGreaterThan(0);
      expect(kick.data.impulse.x).not.toBe(0);
    }
    expect(res.cooldownTicks).toBe(12);
  });

  it("кулдауны: при kickCooldownTicks > 0 удар отклоняется", () => {
    const profile = bakePlayerProfile(cfg, makeSpec(), "standard", "normal", env, flags);
    const player = makePlayer({ id: 1, kickCooldownTicks: 5 });
    const ball = makeBall({ state: "held", ownerId: 1, lastTouchTeamId: 0 });
    const res = new AttackSystem().execute(makeCmd(), player, ball, teamOf(0, true), new Pcg32Rng(1), cfg, profile);
    expect(res.action).toBe("none");
  });
});
