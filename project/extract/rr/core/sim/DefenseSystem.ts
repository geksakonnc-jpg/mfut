import { objectKeys, arraySlice, sortBy } from "../../shared/luau";
// core/sim/DefenseSystem.ts — M07: оборона (standing_tackle, slide, contain, jockey, shoulder_charge).
// Чистый детерминированный TS strict (60 Гц): без движков/DOM/IO, без BigInt/Set/Map/RegExp/Date.now/math.random.
// Все числа — из config/gameplay.json (tackle_physics, collision_physics), config/player.json и профиля игрока.
import type { BallState as BallStateName, Command, MatchEvent, RoleId, TeamId } from "../../shared/contracts";
import type { ImmutableConfig } from "../config/types";
import type { RuleSetConfig } from "../config/types";
import { cfgNumber, cfgObject, cfgRequireNumber } from "../config/configAccess";
import { secToTicks } from "../config/ConfigLoader";
import { clamp, clamp01, degToRad } from "../math/mathx";
import type { Vec3 } from "../math/vec3";
import { add, dot, len, normalize, scale, sub, zero } from "../math/vec3";
import type { PlayerState as LocomotionPlayerState, BallLike } from "./Locomotion";
import type { CachedPlayerPhysics } from "../../stats/StatResolver";
import { resolveContest, resolveTackleFoul } from "../physics/contestResolver";
import type { ContestBall } from "../physics/contestResolver";
import type { ContestPlayer } from "../physics/contestResolver";

/** Мяч для защиты (совместим с BallSnap/BallState). */
export interface DefenseBall extends BallLike {
  spin: Vec3;
  state: BallStateName;
  lastTouchTeamId: TeamId | undefined;
  passTargetId?: number | undefined;
  rehitLockTicks?: number;
  sleeping?: boolean;
  sleepTicks?: number;
}

/** Игрок для защиты: локомоция + идентификация/статы. */
export interface DefensePlayer extends LocomotionPlayerState {
  id: number;
  teamId: TeamId;
  role?: RoleId | string;
  activeFoot?: "left" | "right" | "both";
  stats?: Record<string, number>;
  strength?: number;
  effectiveMass?: number;
  mass?: number;
}

export type DefenseMode =
  | "idle"
  | "standing_windup"
  | "standing_active"
  | "recovering"
  | "sliding"
  | "slide_recovering"
  | "contain"
  | "jockey"
  | "shoulder";

export interface DefenseRuntime {
  mode: DefenseMode;
  timer: number;
  cooldown: number;
  slideDir: Vec3;
  slideSpeed: number;
  ballFirst: boolean;
  contactTick: number;
  foulEmitted: boolean;
  chargeTicks: number;
  chargeTargetId: number | undefined;
  hitDone: boolean;
}

export interface DefenseOptions {
  /** Поверхность (для autoForbidSlideOnHard); по умолчанию cfg.player.surface / grass_dry. */
  surfaceId?: string;
  /** Тик симуляции (для событий/окон). */
  tick?: number;
  /** Разрешить фолы (по умолчанию true; sumo/arcade — из ruleSet/v2_modes). */
  foulsEnabled?: boolean;
}

export interface DefenseResult {
  players: DefensePlayer[];
  ball: DefenseBall;
  events: MatchEvent[];
  modes: Record<number, DefenseMode>;
}

/** Сила плеча, Н (план M07: F=350 Н ≤0.25 с, Δv≈1.2 м/с при массе 75 кг, J≤87.5 Н·с). */
export const SHOULDER_FORCE_N = 350;
/** Максимальная длительность толчка плечом, с (план M07). */
export const SHOULDER_MAX_DURATION_S = 0.25;
/** Допуск позиционного контакта, м (из collision_physics.penetration_slop_m). */
const POSITION_EPS = 1e-9;

function gameplayRaw(cfg: ImmutableConfig): Record<string, unknown> {
  return (cfg.gameplay as unknown as Record<string, unknown>) ?? {};
}

function playerRaw(cfg: ImmutableConfig): Record<string, unknown> {
  return (cfg.player as unknown as Record<string, unknown>) ?? {};
}

function tackleCfg(cfg: ImmutableConfig): Record<string, unknown> {
  const g = gameplayRaw(cfg);
  return cfgObject(g["tackle_physics"]) ?? {};
}

function collisionCfg(cfg: ImmutableConfig): Record<string, unknown> {
  const g = gameplayRaw(cfg);
  return cfgObject(g["collision_physics"]) ?? {};
}

function standingCfg(cfg: ImmutableConfig): Record<string, unknown> {
  return cfgObject(tackleCfg(cfg)["standing_tackle"]) ?? {};
}

function slidingCfg(cfg: ImmutableConfig): Record<string, unknown> {
  return cfgObject(tackleCfg(cfg)["sliding_tackle"]) ?? {};
}

function foulCfg(cfg: ImmutableConfig): Record<string, unknown> {
  return cfgObject(tackleCfg(cfg)["foul_rules"]) ?? {};
}

function v2Modes(cfg: ImmutableConfig): Record<string, unknown> {
  const g = gameplayRaw(cfg);
  return cfgObject(g["v2_modes"]) ?? {};
}

function colliderCfg(cfg: ImmutableConfig): Record<string, unknown> {
  return cfgObject(playerRaw(cfg)["collider"]) ?? {};
}

function tacklePlayerCfg(cfg: ImmutableConfig): Record<string, unknown> {
  return cfgObject(playerRaw(cfg)["tackle"]) ?? {};
}

function statT(player: DefensePlayer, stat: string): number {
  const raw = player.stats ? player.stats[stat] : undefined;
  if (!typeIs(raw, "number") || !math.isfinite(raw)) return 0.5;
  return clamp01((clamp(raw, 1, 99) - 1) / 98);
}

function strengthOf(player: DefensePlayer): number {
  if (player.strength !== undefined && math.isfinite(player.strength)) return clamp01(player.strength);
  const raw = player.stats ? player.stats["strength"] : undefined;
  if (typeIs(raw, "number") && math.isfinite(raw)) return clamp01(raw / 99);
  return 0.5;
}

function massOf(player: DefensePlayer): number {
  if (player.mass !== undefined && math.isfinite(player.mass) && player.mass > 0) return player.mass;
  if (player.profile && player.profile.mass > 0) return player.profile.mass;
  return 75;
}

function effectiveMass(cfg: ImmutableConfig, player: DefensePlayer): number {
  if (player.effectiveMass !== undefined && math.isfinite(player.effectiveMass)) return math.max(0, player.effectiveMass);
  const col = collisionCfg(cfg);
  const ems = cfgObject(col["effective_mass_scaling"]) ?? {};
  const base = cfgNumber(ems["base_mult"]) ?? 0.8;
  const sw = cfgNumber(ems["strength_weight"]) ?? 0.45;
  const shield = cfgNumber(ems["shield_stance_bonus"]) ?? 0.25;
  const mult = base + sw * strengthOf(player) + (player.shielding ? shield : 0);
  return math.max(0, massOf(player) * mult);
}

function cloneVec(v: Vec3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

function cloneBall(b: DefenseBall): DefenseBall {
  const out: DefenseBall = {
    pos: cloneVec(b.pos),
    vel: cloneVec(b.vel),
    spin: cloneVec(b.spin),
    state: b.state,
    ownerId: b.ownerId,
    lastTouchTeamId: b.lastTouchTeamId,
    passTargetId: b.passTargetId,
    rehitLockTicks: b.rehitLockTicks !== undefined ? b.rehitLockTicks : 0,
  };
  if (b.sleeping !== undefined) out.sleeping = b.sleeping;
  if (b.sleepTicks !== undefined) out.sleepTicks = b.sleepTicks;
  return out;
}

function clonePlayer(p: DefensePlayer): DefensePlayer {
  const out: DefensePlayer = {
    ...p,
    pos: cloneVec(p.pos),
    vel: cloneVec(p.vel),
    profile: p.profile,
  };
  if (p.stats) {
    const st: Record<string, number> = {};
    for (const k of objectKeys(p.stats)) st[k] = p.stats[k];
    out.stats = st;
  }
  return out;
}

function horizDist(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return math.sqrt(dx * dx + dz * dz);
}

function horizNormalize(v: Vec3): Vec3 {
  const l = math.sqrt(v.x * v.x + v.z * v.z);
  if (l < 1e-9) return { x: 0, y: 0, z: 0 };
  return { x: v.x / l, y: 0, z: v.z / l };
}

function facingOf(yaw: number): Vec3 {
  return { x: math.sin(yaw), y: 0, z: math.cos(yaw) };
}

function makeRuntime(): DefenseRuntime {
  return {
    mode: "idle",
    timer: 0,
    cooldown: 0,
    slideDir: zero(),
    slideSpeed: 0,
    ballFirst: false,
    contactTick: -1,
    foulEmitted: false,
    chargeTicks: 0,
    chargeTargetId: undefined,
    hitDone: false,
  };
}

function eventBase(tick: number, player: DefensePlayer, pos: Vec3): { tick: number; teamId: TeamId; playerId: number; pos: Vec3 } {
  return { tick, teamId: player.teamId, playerId: player.id, pos: cloneVec(pos) };
}

/** Срез правил: только используемые поля. */
function ruleBool(r: RuleSetConfig | undefined, key: string, fallback: boolean): boolean {
  if (!r) return fallback;
  const v = r[key];
  return typeIs(v, "boolean") ? v : fallback;
}

/** R3.3: ключ rule_set читается в обоих написаниях (конфиг — snake_case, легаси-фикстуры — camelCase). */
function ruleBoolAny(r: RuleSetConfig | undefined, keySnake: string, keyCamel: string, fallback: boolean): boolean {
  if (!r) return fallback;
  const v1 = r[keySnake];
  if (typeIs(v1, "boolean")) return v1;
  const v2 = r[keyCamel];
  if (typeIs(v2, "boolean")) return v2;
  return fallback;
}

/**
 * DefenseSystem: детерминированный шаг оборонительных действий.
 * step(players, ball, cmds, ruleSet, opts?) -> { players, ball, events, modes }.
 * Входы не мутируются; внутренние таймеры (windup/active/recovery) хранятся по id игрока.
 */
export class DefenseSystem {
  private readonly cfg: ImmutableConfig;
  private runtimes: Array<{ id: number; rt: DefenseRuntime }> = [];

  constructor(cfg: ImmutableConfig) {
    this.cfg = cfg;
  }

  reset(): void {
    this.runtimes = [];
  }

  private runtimeOf(id: number): DefenseRuntime {
    for (let i = 0; i < this.runtimes.size(); i++) {
      if (this.runtimes[i].id === id) return this.runtimes[i].rt;
    }
    const rt = makeRuntime();
    this.runtimes.push({ id, rt });
    return rt;
  }

  step(
    playersIn: readonly DefensePlayer[],
    ballIn: DefenseBall,
    cmds: readonly Command[],
    ruleSet?: RuleSetConfig,
    opts?: DefenseOptions,
  ): DefenseResult {
    const cfg = this.cfg;
    const dt = cfg.physics.fixed_dt;
    const tick = opts?.tick !== undefined ? opts.tick : 0;
    const players: DefensePlayer[] = [];
    for (let i = 0; i < playersIn.size(); i++) players.push(clonePlayer(playersIn[i]));
    const ball = cloneBall(ballIn);
    const events: MatchEvent[] = [];
    const modes: Record<number, DefenseMode> = {};

    const ballR = cfg.physics.ball.R;
    const stCfg = standingCfg(cfg);
    const slCfg = slidingCfg(cfg);
    const flCfg = foulCfg(cfg);
    const colCfg = collisionCfg(cfg);
    const plTackle = tacklePlayerCfg(cfg);
    const colR = cfgNumber(colCfg["character_capsule_radius_m"]) ?? cfgNumber(colliderCfg(cfg)["r"]) ?? 0.32;
    const cylinderR = cfgNumber(colCfg["player_cylinder_radius_m"]) ?? 0.35;
    const sumoFoulDisabled = v2Modes(cfg)["sumo_foul_disabled"] === true;
    const foulsEnabled = opts?.foulsEnabled !== undefined ? opts.foulsEnabled : !sumoFoulDisabled;
    const ballFirstGrace = cfgNumber(flCfg["ball_first_grace_ticks"]) ?? 6;
    const slideRearCos = cfgNumber(flCfg["sliding_rear_cos_threshold"]) ?? 0.65;
    const standingRearCos = cfgNumber(flCfg["standing_rear_cos_threshold"]) ?? 0.57;
    const playAdvantageTicks = secToTicks(cfgNumber(flCfg["play_advantage_window_sec"]) ?? 2.5, dt);

    // 1) Декремент таймеров/кулдаунов/локов мяча.
    if (ball.rehitLockTicks !== undefined && ball.rehitLockTicks > 0) {
      ball.rehitLockTicks -= 1;
    }
    for (let i = 0; i < players.size(); i++) {
      const p = players[i];
      const rt = this.runtimeOf(p.id);
      if (rt.cooldown > 0) rt.cooldown -= 1;
    }

    // 2) Применение команд (детерминированный порядок: playerId, seq).
    const sorted = arraySlice(cmds);
    sortBy(sorted, (a, b) => (a.playerId !== b.playerId ? a.playerId - b.playerId : a.seq - b.seq));
    for (let i = 0; i < sorted.size(); i++) {
      const cmd = sorted[i];
      let player: DefensePlayer | undefined = undefined;
      for (let j = 0; j < players.size(); j++) if (players[j].id === cmd.playerId) { player = players[j]; break; }
      if (player === undefined) continue;
      const rt = this.runtimeOf(player.id);
      const action = cmd.type;

      if (action === "def.standing_tackle" || action === "def.pressure") {
        if (rt.mode === "idle" && rt.cooldown <= 0 && !player.sliding && !player.knockedDown && !player.stunned) {
          rt.mode = "standing_windup";
          rt.timer = math.max(0, math.round(cfgRequireNumber(stCfg, "windup_ticks", "tackle_physics.standing_tackle")));
          rt.hitDone = false;
          rt.ballFirst = false;
        }
      } else if (action === "def.contain" || action === "def.jockey" || action === "def.sprint_jockey") {
        if (!player.sliding && !player.knockedDown && !player.stunned) {
          const jockey = action === "def.jockey" || action === "def.sprint_jockey";
          rt.mode = jockey ? "jockey" : "contain";
          rt.timer = 2;
          player.shielding = false;
          player.animState = jockey ? "jog" : "walk";
        }
      } else if (action === "def.slide" || action === "def.hard_slide") {
        const surfaceId = opts?.surfaceId ?? surfaceOf(cfg);
        const hard = surfaceId === "concrete" || surfaceId === "wood";
        const autoForbid = ruleBoolAny(ruleSet, "auto_forbid_slide_on_hard", "autoForbidSlideOnHard", false);
        const forbid = ruleBoolAny(ruleSet, "forbid_slide_tackles", "forbidSlideTackles", false) || (hard && autoForbid);
        if (forbid) {
          // На твёрдом покрытии/по правилам подкат = стоячий блок (без tackle_slide и без фолов-подкатов).
          if (rt.mode !== "standing_windup" && rt.mode !== "standing_active" && rt.cooldown <= 0) {
            rt.mode = "standing_windup";
            rt.timer = math.max(0, math.round(cfgRequireNumber(stCfg, "windup_ticks", "tackle_physics.standing_tackle")));
            rt.hitDone = false;
            rt.ballFirst = false;
          }
        } else if (!player.sliding && rt.mode !== "slide_recovering" && !player.knockedDown && !player.stunned) {
          const dirIn = cmd.dir && (cmd.dir.x !== 0 || cmd.dir.z !== 0) ? cmd.dir : facingOf(player.yaw);
          const dir = horizNormalize(dirIn);
          const useDir = dir.x === 0 && dir.z === 0 ? facingOf(player.yaw) : dir;
          const stat = statT(player, "sliding_tackle");
          const base = cfgNumber(slCfg["base_speed_mps"]) ?? 7.2;
          const bonus = cfgNumber(slCfg["stat_speed_bonus_mps"]) ?? 2.3;
          const sprintMult = cfgNumber(slCfg["sprint_carry_mult"]) ?? 1.25;
          const cap = cfgNumber(plTackle["v_max"]) ?? 8.8;
          const carry = player.sprinting ? sprintMult : 1;
          const speed = math.min(cap, (base + bonus * stat) * carry);
          rt.mode = "sliding";
          rt.timer = math.max(1, secToTicks(cfgNumber(plTackle["duration_s"]) ?? 0.9, dt));
          rt.slideDir = useDir;
          rt.slideSpeed = speed;
          rt.cooldown = secToTicks(cfgNumber(plTackle["duration_s"]) ?? 0.9, dt) + math.round(cfgRequireNumber(slCfg, "recovery_ticks", "tackle_physics.sliding_tackle"));
          rt.ballFirst = false;
          rt.contactTick = -1;
          rt.foulEmitted = false;
          rt.hitDone = false;
          player.sliding = true;
          player.animState = "tackle_slide";
          player.vel = scale(useDir, speed);
          events.push({ type: "slide", ...eventBase(tick, player, player.pos) });
        }
      } else if (action === "def.shoulder_charge") {
        if (!player.sliding && !player.knockedDown && !player.stunned) {
          rt.mode = "shoulder";
          rt.chargeTicks = math.max(1, secToTicks(SHOULDER_MAX_DURATION_S, dt));
          rt.chargeTargetId = undefined;
          player.animState = "shield";
        }
      }
    }

    // helpers for contest integration
    const contestPlayers = (): ContestPlayer[] => {
      const arr: ContestPlayer[] = [];
      for (let i = 0; i < players.size(); i++) {
        const p = players[i];
        arr.push({
          id: p.id,
          teamId: p.teamId,
          pos: p.pos,
          vel: p.vel,
          effectiveMass: effectiveMass(cfg, p),
          strength: strengthOf(p),
          role: typeIs(p.role, "string") ? p.role : undefined,
        });
      }
      return arr;
    };

    const applyContest = (tackler: DefensePlayer): void => {
      if (ball.ownerId !== undefined) return;
      const res = resolveContest(ball as unknown as ContestBall, contestPlayers());
      if (res.contested && res.winnerId !== undefined && res.ownerId !== undefined) {
        ball.ownerId = res.ownerId;
        ball.state = "held";
        ball.lastTouchTeamId = res.lastTouchTeamId;
        for (let k = 0; k < players.size(); k++) {
          if (players[k].id === res.winnerId) {
            players[k].hasBall = true;
          } else if (players[k].hasBall) {
            players[k].hasBall = false;
          }
        }
      } else if (res.contested && res.ownerId === undefined) {
        ball.ownerId = undefined;
        ball.state = "free";
      }
      void tackler;
    };

    // 3) Продвижение активных состояний защиты.
    for (let i = 0; i < players.size(); i++) {
      const p = players[i];
      const rt = this.runtimeOf(p.id);

      if (rt.mode === "standing_windup") {
        rt.timer -= 1;
        if (rt.timer <= 0) {
          rt.mode = "standing_active";
          rt.timer = math.max(1, math.round(cfgRequireNumber(stCfg, "active_ticks", "tackle_physics.standing_tackle")));
          rt.hitDone = false;
        }
        p.animState = "kick_windup";
      } else if (rt.mode === "standing_active") {
        p.animState = "kick_windup";
        // Попытка отбора: конус ±cone_half_angle, радиус base + stat, высота мяча <= max_ball_height.
        const canTry = !rt.hitDone && ball.ownerId !== p.id;
        let hit = false;
        if (canTry) {
          const dir = facingOf(p.yaw);
          const toBall = sub(ball.pos, p.pos);
          const dist = horizDist(p.pos, ball.pos);
          const stat = statT(p, "standing_tackle");
          const radius = (cfgNumber(stCfg["base_radius_m"]) ?? 0.75) + (cfgNumber(stCfg["stat_radius_bonus_m"]) ?? 0.35) * stat;
          const maxH = cfgNumber(stCfg["max_ball_height_m"]) ?? 0.65;
          const cone = degToRad(cfgNumber(stCfg["cone_half_angle_deg"]) ?? 37.5);
          const toBallH = horizNormalize(toBall);
          const cosAng = dir.x * toBallH.x + dir.z * toBallH.z;
          const ballSpeed = len(ball.vel);
          const stealMax = cfgNumber(stCfg["steal_max_ball_speed_mps"]) ?? 4.0;
          const speedOk = ball.ownerId === undefined || ballSpeed <= stealMax;
          if (dist <= radius && ball.pos.y <= maxH && cosAng >= math.cos(cone) && speedOk) {
            hit = true;
            rt.hitDone = true;
            rt.ballFirst = true;
            const poke = (cfgNumber(stCfg["poke_base_speed_mps"]) ?? 6.5) + (cfgNumber(stCfg["poke_stat_speed_bonus_mps"]) ?? 3.0) * stat;
            const dirPoke = toBallH.x === 0 && toBallH.z === 0 ? dir : toBallH;
            const prevOwner = ball.ownerId;
            ball.ownerId = undefined;
            ball.state = "free";
            ball.lastTouchTeamId = p.teamId;
            ball.vel = { x: dirPoke.x * poke, y: 0, z: dirPoke.z * poke };
            ball.rehitLockTicks = math.max(ball.rehitLockTicks ?? 0, 1);
            if (prevOwner !== undefined) {
              for (let k = 0; k < players.size(); k++) if (players[k].id === prevOwner) players[k].hasBall = false;
            }
            applyContest(p);
            events.push({ type: "tackle", ...eventBase(tick, p, ball.pos), data: { tacklerId: p.id, clean: true } });
            events.push({ type: "tackle_hit", ...eventBase(tick, p, ball.pos), data: { tacklerId: p.id, clean: true } });
          }
        }
        // Контакт с соперником без мяча (фол при отборе сзади/без касания мяча первым).
        if (!hit && foulsEnabled && !rt.foulEmitted) {
          for (let k = 0; k < players.size(); k++) {
            const opp = players[k];
            if (opp.teamId === p.teamId) continue;
            const d = horizDist(p.pos, opp.pos);
            if (d <= colR + colR + POSITION_EPS) {
              const toOpp = horizNormalize(sub(opp.pos, p.pos));
              const oppFacing = facingOf(opp.yaw);
              const rearCos = oppFacing.x * toOpp.x + oppFacing.z * toOpp.z;
              const fr = resolveTackleFoul({ ballFirstTouched: rt.ballFirst, highFootContact: false });
              if (fr.foul && rearCos >= standingRearCos) {
                rt.foulEmitted = true;
                events.push({ type: "foul", ...eventBase(tick, p, p.pos) });
                void playAdvantageTicks;
              }
              break;
            }
          }
        }
        rt.timer -= 1;
        if (rt.timer <= 0) {
          const missed = !rt.hitDone;
          rt.mode = "recovering";
          rt.timer = missed
            ? math.max(1, math.round(cfgRequireNumber(stCfg, "miss_recovery_ticks", "tackle_physics.standing_tackle")))
            : 1;
          p.recovering = missed;
          if (missed) {
            const mult = cfgNumber(stCfg["miss_speed_mult"]) ?? 0.5;
            p.vel = scale(p.vel, mult);
          }
        }
      } else if (rt.mode === "recovering") {
        p.recovering = true;
        p.animState = "idle";
        rt.timer -= 1;
        if (rt.timer <= 0) {
          rt.mode = "idle";
          p.recovering = false;
          rt.cooldown = math.max(rt.cooldown, 0);
        }
      } else if (rt.mode === "sliding") {
        p.sliding = true;
        p.animState = "tackle_slide";
        const decel = cfgNumber(slCfg["base_decel_mps2"]) ?? 11.5;
        const stopTh = cfgNumber(slCfg["stop_speed_threshold_mps"]) ?? 1.8;
        rt.slideSpeed = math.max(0, rt.slideSpeed - decel * dt);
        const move = scale(rt.slideDir, rt.slideSpeed);
        p.vel = move;
        p.pos = add(p.pos, scale(move, dt));

        const bodyR = cfgNumber(slCfg["body_radius_m"]) ?? 0.38;
        // Капсула подката: отрезок [pos, pos + dir * length], радиус foot/body, высота capsule_height.
        if (!rt.hitDone) {
          const stat = statT(p, "sliding_tackle");
          const capLen = (cfgNumber(slCfg["capsule_base_length_m"]) ?? 1.35) + (cfgNumber(slCfg["capsule_stat_length_bonus_m"]) ?? 0.35) * stat;
          const capH = cfgNumber(slCfg["capsule_height_m"]) ?? 0.45;
          const footR = cfgNumber(slCfg["foot_radius_m"]) ?? 0.32;
          const rel = sub(ball.pos, p.pos);
          const proj = clamp(rel.x * rt.slideDir.x + rel.z * rt.slideDir.z, 0, capLen);
          const closest: Vec3 = { x: p.pos.x + rt.slideDir.x * proj, y: p.pos.y, z: p.pos.z + rt.slideDir.z * proj };
          const dH = horizDist(closest, ball.pos);
          const reach = math.max(footR, bodyR) + ballR;
          if (dH <= reach && ball.pos.y <= capH + ballR && ball.ownerId !== p.id) {
            rt.hitDone = true;
            rt.ballFirst = true;
            const clear = (cfgNumber(slCfg["clear_base_speed_mps"]) ?? 9.0) + (cfgNumber(slCfg["clear_stat_speed_bonus_mps"]) ?? 4.0) * stat;
            const bias = cfgNumber(slCfg["clear_lateral_bias"]) ?? 0.35;
            const latSide = rel.x * rt.slideDir.z - rel.z * rt.slideDir.x;
            const latSign = latSide >= 0 ? 1 : -1;
            const lateral: Vec3 = { x: rt.slideDir.z * latSign, y: 0, z: -rt.slideDir.x * latSign };
            const outDir = horizNormalize({
              x: rt.slideDir.x + lateral.x * bias,
              y: 0,
              z: rt.slideDir.z + lateral.z * bias,
            });
            const prevOwner = ball.ownerId;
            ball.ownerId = undefined;
            ball.state = "free";
            ball.lastTouchTeamId = p.teamId;
            ball.vel = { x: outDir.x * clear, y: 0, z: outDir.z * clear };
            ball.rehitLockTicks = math.max(ball.rehitLockTicks ?? 0, math.round(cfgRequireNumber(slCfg, "rehit_cooldown_ticks", "tackle_physics.sliding_tackle")));
            if (prevOwner !== undefined) {
              for (let k = 0; k < players.size(); k++) if (players[k].id === prevOwner) players[k].hasBall = false;
            }
            applyContest(p);
            events.push({ type: "tackle", ...eventBase(tick, p, ball.pos), data: { tacklerId: p.id, clean: true } });
            events.push({ type: "tackle_hit", ...eventBase(tick, p, ball.pos), data: { tacklerId: p.id, clean: true } });
          }
        }

        // Контакт с соперником: фол, если подкат сзади (cos > threshold) и мяч не коснулся первым.
        if (foulsEnabled && !rt.foulEmitted) {
          for (let k = 0; k < players.size(); k++) {
            const opp = players[k];
            if (opp.teamId === p.teamId) continue;
            const d = horizDist(p.pos, opp.pos);
            const contactDist = bodyR + colR + POSITION_EPS;
            if (d <= contactDist) {
              const toOpp = horizNormalize(sub(opp.pos, p.pos));
              const oppFacing = facingOf(opp.yaw);
              const rearCos = oppFacing.x * toOpp.x + oppFacing.z * toOpp.z;
              if (rearCos >= slideRearCos) {
                const fr = resolveTackleFoul({ ballFirstTouched: rt.ballFirst, highFootContact: false });
                if (fr.foul) {
                  rt.foulEmitted = true;
                  events.push({ type: "foul", ...eventBase(tick, p, p.pos) });
                }
              } else if (!rt.ballFirst) {
                if (rt.contactTick < 0) rt.contactTick = tick;
                if (tick - rt.contactTick >= ballFirstGrace) {
                  const fr = resolveTackleFoul({ ballFirstTouched: false, highFootContact: false });
                  if (fr.foul) {
                    rt.foulEmitted = true;
                    events.push({ type: "foul", ...eventBase(tick, p, p.pos) });
                  }
                }
              }
              break;
            }
          }
        }

        rt.timer -= 1;
        if (rt.timer <= 0 || rt.slideSpeed <= stopTh) {
          const recovery = math.max(1, math.round(cfgRequireNumber(slCfg, "recovery_ticks", "tackle_physics.sliding_tackle")));
          rt.mode = "slide_recovering";
          rt.timer = recovery;
          rt.cooldown = math.max(rt.cooldown, recovery);
          p.sliding = false;
          p.recovering = true;
          p.animState = "knockdown";
          p.vel = zero();
        }
      } else if (rt.mode === "slide_recovering") {
        p.recovering = true;
        p.sliding = false;
        p.vel = scale(p.vel, 0);
        p.animState = "knockdown";
        rt.timer -= 1;
        if (rt.timer <= 0) {
          rt.mode = "idle";
          p.recovering = false;
          p.animState = "idle";
        }
      } else if (rt.mode === "shoulder") {
        // Толчок плечом: F=350 Н, длительность ≤ 0.25 с; импульс J=F*dt накапливается на цели.
        p.animState = "shield";
        let target: DefensePlayer | undefined = undefined;
        if (rt.chargeTargetId !== undefined) {
          for (let k = 0; k < players.size(); k++) if (players[k].id === rt.chargeTargetId) { target = players[k]; break; }
        }
        if (target === undefined) {
          let bestD = math.huge;
          const triggerDist = cylinderR * 2;
          for (let k = 0; k < players.size(); k++) {
            const opp = players[k];
            if (opp.teamId === p.teamId) continue;
            const d = horizDist(p.pos, opp.pos);
            if (d <= triggerDist && d < bestD) {
              bestD = d;
              target = opp;
            }
          }
          if (target !== undefined) {
            rt.chargeTargetId = target.id;
            events.push({ type: "tackle_hit", ...eventBase(tick, p, target.pos), data: { tacklerId: p.id, clean: true } });
          }
        }
        if (target !== undefined) {
          const dir = horizNormalize(sub(target.pos, p.pos));
          const useDir = dir.x === 0 && dir.z === 0 ? facingOf(p.yaw) : dir;
          const impulse = SHOULDER_FORCE_N * dt;
          const m = math.max(1, massOf(target));
          const dv = impulse / m;
          target.vel = { x: target.vel.x + useDir.x * dv, y: target.vel.y, z: target.vel.z + useDir.z * dv };
          const thr = cfgObject(colCfg["stability_thresholds"]) ?? {};
          const baseImp = cfgNumber(thr["base_impulse_ns"]) ?? 180;
          const totalImp = impulse * rt.chargeTicks;
          if (totalImp >= baseImp * (cfgNumber(thr["knockdown_ratio_min"]) ?? 1.15)) {
            target.knockedDown = true;
            target.animState = "knockdown";
          } else if (totalImp >= baseImp * (cfgNumber(thr["stumble_ratio_min"]) ?? 0.65)) {
            target.stunned = true;
            target.animState = "stumble";
          }
        }
        rt.chargeTicks -= 1;
        if (rt.chargeTicks <= 0) {
          rt.mode = "idle";
          rt.chargeTargetId = undefined;
          p.animState = "idle";
        }
      } else if (rt.mode === "contain" || rt.mode === "jockey") {
        // Содержание/джокинг: удержание позиции, разворот к мячу, замедление.
        const toBall = horizNormalize(sub(ball.pos, p.pos));
        if (toBall.x !== 0 || toBall.z !== 0) p.yaw = math.atan2(toBall.x, toBall.z);
        p.animState = rt.mode === "jockey" ? "jog" : "walk";
        rt.timer -= 1;
        if (rt.timer <= 0) rt.mode = "idle";
      }

      if (rt.mode === "idle") {
        if (p.knockedDown) p.animState = "knockdown";
        else if (p.stunned) p.animState = "stumble";
      }
      modes[p.id] = rt.mode;
    }

    // 4) Мяч в руках/дриблинге следует за владельцем (позиция обновляется в MatchSim; здесь только флаги).
    return { players, ball, events, modes };
  }
}

function surfaceOf(cfg: ImmutableConfig): string {
  const raw = playerRaw(cfg)["surface"];
  return typeIs(raw, "string") && raw.size() > 0 ? raw : "grass_dry";
}

/** Автономные функции-обёртки (для unit-тестов и внешних вызовов). */
export function stepDefense(
  cfg: ImmutableConfig,
  players: readonly DefensePlayer[],
  ball: DefenseBall,
  cmds: readonly Command[],
  ruleSet?: RuleSetConfig,
  opts?: DefenseOptions,
): DefenseResult {
  return new DefenseSystem(cfg).step(players, ball, cmds, ruleSet, opts);
}

export const Defense = { DefenseSystem, stepDefense };
