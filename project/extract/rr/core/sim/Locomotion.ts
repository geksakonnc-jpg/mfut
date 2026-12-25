// core/sim/Locomotion.ts — M05: локомоция и дриблинг (60 Гц, чистый детерминированный TS).
//
// Модель разгона (решение архитектора): a(v) = a0 * (1 - v / v_max_sprint),
//   где v_max_sprint = CachedPlayerPhysics.v_max (baked sprint_speed), a0 = инстант-кап из
//   cfg.player._reference_defaults.accel.walk (= 6.0 м/с²; НЕ accel.sprint=3.6 и НЕ baked a0).
//   Kp — из cfg.player._reference_defaults.accel.Kp (= 8/с).
//   Поворот: omega_max(v) = base/(1+(v/v_ref)^exp), при v < 1.0 м/с — standstill_deg_s (540°/с).
//   Разворот 180° на месте: 180/540 = 0.333 с (DoD 0.30–0.40 с).
//   Торможение/разворот: isBraking → a_decel = decel * brake_mult.
//
// Инварианты ядра: без BigInt/Set/Map/RegExp/Date/math.random/DOM/движков; числа — из cfg/профиля.
import type { AnimState } from "../../shared/contracts";
import type { ImmutableConfig } from "../config/types";
import { cfgNumber, cfgObject, cfgRequireNumber } from "../config/configAccess";
import type { CachedPlayerPhysics } from "../../stats/StatResolver";
import type { Vec3 } from "../math/vec3";
import { add, dot, len, scale, sub, zero, clampLen } from "../math/vec3";
import { clamp, clamp01, degToRad } from "../math/mathx";

/** Ввод перемещения: направление стика в мире (x,z ∈ [-1,1]) + удержание спринта. */
export interface MoveInput {
  x: number;
  z: number;
  sprint: boolean;
}

/** Минимальный «взгляд» на мяч (совместим с BallState/BallSnap). */
export interface BallLike {
  pos: Vec3;
  vel: Vec3;
  ownerId: number | undefined;
}

/** Импульс мячу от дриблинга/касания (может отсутствовать). */
export interface BallImpulse {
  vel: Vec3;
  spin?: Vec3;
  kind: "dribble_touch" | "knock_on" | "magnet";
}

/** Состояние игрока на тике (расширяет нужное для M06/M08/M09). */
export interface PlayerState {
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  animState: AnimState;
  animPhase: number;
  stamina: number; // 0..1
  sprinting: boolean;
  hasBall: boolean;
  sliding: boolean;
  recovering: boolean;
  stunned: boolean;
  knockedDown: boolean;
  shielding: boolean;
  charging: boolean;
  chargeRatio: number;
  profile: CachedPlayerPhysics;
}

/** Результат шага: новое состояние игрока + опциональный импульс мячу. */
export interface StepPlayerResult {
  player: PlayerState;
  impulse: BallImpulse | undefined;
}

/** Скорость ниже этого порога считается «на месте» (поворот 540°/с, канон). */
const STANDSTILL_SPEED = 1.0;

/** Кратчайший угол поворота из a в b в диапазоне (-π, π]. */
function shortestAngle(a: number, b: number): number {
  let d = b - a;
  while (d > math.pi) d -= 2 * math.pi;
  while (d < -math.pi) d += 2 * math.pi;
  return d;
}

/** omega_max(v) в рад/с: при v < STANDSTILL_SPEED — standstill_deg_s, иначе кривая omega. */
function omegaMaxRad(v: number, profile: CachedPlayerPhysics, standstillDeg: number): number {
  const speed = math.abs(v);
  if (speed < STANDSTILL_SPEED) return degToRad(standstillDeg);
  const o = profile.omega;
  return degToRad(o.base_deg_s / (1 + math.pow(speed / o.v_ref, o.exp)));
}

/** Инстант-кап a0 и Kp из справочных значений конфига (без магических чисел в TS). */
function instantAccelCap(cfg: ImmutableConfig): number {
  const playerRaw = cfg.player as unknown as Record<string, unknown>;
  const ref = cfgObject(playerRaw["_reference_defaults"]);
  const accel = cfgObject(ref ? ref["accel"] : undefined);
  return cfgRequireNumber(accel, "walk", "player._reference_defaults.accel");
}

function accelKp(cfg: ImmutableConfig): number {
  const playerRaw = cfg.player as unknown as Record<string, unknown>;
  const ref = cfgObject(playerRaw["_reference_defaults"]);
  const accel = cfgObject(ref ? ref["accel"] : undefined);
  return cfgRequireNumber(accel, "Kp", "player._reference_defaults.accel");
}

function standstillDeg(cfg: ImmutableConfig): number {
  const playerRaw = cfg.player as unknown as Record<string, unknown>;
  const ref = cfgObject(playerRaw["_reference_defaults"]);
  const omega = cfgObject(ref ? ref["omega"] : undefined);
  return cfgRequireNumber(omega, "standstill_deg_s", "player._reference_defaults.omega");
}

/** «На месте»: нет ввода или скорость < STANDSTILL_SPEED. */
function animForSpeed(v: number, profile: CachedPlayerPhysics): AnimState {
  const s = math.abs(v);
  if (s < 0.05) return "idle";
  if (s < profile.v_walk) return "walk";
  if (s < profile.v_jog) return "jog";
  if (s < profile.v_run) return "run";
  return "sprint";
}

/** Целевая скорость по вводу: sprint → v_sprint (или v_max при stamina>=low), иначе v_run/jog/walk. */
function targetSpeed(move: MoveInput, profile: CachedPlayerPhysics, stamina: number): number {
  const hasDir = math.abs(move.x) > 1e-9 || math.abs(move.z) > 1e-9;
  if (!hasDir) return 0;
  if (move.sprint) {
    // Спринт недоступен при stamina < sprint_low (0..1): v_max × sprint_low_mult.
    const low = profile.sprint_low / profile.stamina_max;
    if (stamina < low) return profile.v_max * profile.sprint_low_mult;
    return profile.v_max;
  }
  return profile.v_run;
}

/** Нормализованное направление ввода в мире (y=0); zero при отсутствии. */
function inputDir(move: MoveInput): Vec3 {
  const l = math.sqrt(move.x * move.x + move.z * move.z);
  if (l < 1e-9) return zero();
  return { x: move.x / l, y: 0, z: move.z / l };
}

/**
 * Один тик локомоции: (player, moveInput, ball, cfg, mults?) -> { player, impulse }.
 * Чистая функция: входы не мутируются, возвращаются новые объекты.
 * mults — M12-шаг2 effect_param от пайплайна: runSpeed (×целевой скорости),
 * dribble (>1 — касание мягче, мяч «липче»); undefined =1.
 */
export function stepPlayer(
  prev: PlayerState,
  moveInput: MoveInput,
  ball: BallLike | undefined,
  cfg: ImmutableConfig,
  mults?: { runSpeed?: number; dribble?: number },
): StepPlayerResult {
  const dt = cfg.physics.fixed_dt;
  const profile = prev.profile;
  const a0 = instantAccelCap(cfg);
  const Kp = accelKp(cfg);
  const standstill = standstillDeg(cfg);

  const dir = inputDir(moveInput);
  const hasInput = dir.x !== 0 || dir.z !== 0;
  const targetYaw = hasInput ? math.atan2(dir.x, dir.z) : prev.yaw;
  const speed = len(prev.vel);
  const yawDiff = shortestAngle(prev.yaw, targetYaw);

  // Разворот «на месте» (< 1 м/с): при большом угле игрок сначала поворачивается (540°/с),
  // не разгоняясь по новому направлению. Канон: «Поворот «на месте» (<1 м/с) — 540°/с».
  const rotateInPlace = hasInput && speed < STANDSTILL_SPEED && math.abs(yawDiff) > math.pi / 3;

  let vState = rotateInPlace ? 0 : targetSpeed(moveInput, profile, prev.stamina);
  // M12-шаг2: run_speed_mult (speed_burst) — множитель целевой скорости; ускорение/кап
  // профиля не меняются (разгон остаётся плавным, H11-нагрузка не растёт).
  const runMul = mults?.runSpeed !== undefined && mults.runSpeed > 0 ? mults.runSpeed : 1;
  if (runMul !== 1) vState = vState * runMul;
  const vTarget = scale(dir, vState);

  const isBraking = hasInput && (dot(prev.vel, vTarget) < 0 || len(vTarget) < speed);

  // ── Разгон/торможение ──
  let vel: Vec3 = prev.vel;
  if (rotateInPlace) {
    const dv = a0 * dt;
    if (speed > dv) vel = scale(prev.vel, (speed - dv) / speed);
    else vel = zero();
  } else if (isBraking) {
    const aDecel = profile.decel * profile.brake_mult;
    const dv = aDecel * dt;
    if (speed > dv) {
      vel = scale(prev.vel, (speed - dv) / speed);
    } else {
      vel = zero();
    }
  } else {
    // a_vec = clamp_len(Kp*(vTarget - v), 0, a0*(1 - |v|/v_max_eff));
    // M12-шаг2: v_max_eff = v_max × runSpeed — иначе кап разгона обнуляет цель >v_max.
    const err = sub(vTarget, prev.vel);
    const vMaxEff = profile.v_max * runMul;
    const accel = clampLen(scale(err, Kp), math.max(0, a0 * (1 - speed / vMaxEff)));
    vel = add(prev.vel, scale(accel, dt));
    // ограничение целевой скоростью (не перескакивать vState)
    const newSpeed = len(vel);
    if (newSpeed > vState && vState > 0) {
      vel = scale(vel, vState / newSpeed);
    }
  }

  // ── Поворот (yaw) ──
  const speedAfter = len(vel);
  let yaw = prev.yaw;
  if (hasInput) {
    const wMax = omegaMaxRad(speedAfter, profile, standstill);
    const dTheta = clamp(yawDiff, -wMax * dt, wMax * dt);
    yaw = yaw + dTheta;
  }

  // ── Позиция ──
  const pos = add(prev.pos, scale(vel, dt));

  // ── Стамина (0..1) ──
  let stamina = prev.stamina;
  if (moveInput.sprint && hasInput) {
    stamina -= (profile.drain_sprint / profile.stamina_max) * dt;
  } else if (hasInput && len(vel) > profile.v_jog) {
    stamina -= (profile.drain_run / profile.stamina_max) * dt;
  } else if (hasInput) {
    stamina -= (profile.drain_jog / profile.stamina_max) * dt;
  } else {
    stamina += (profile.regen_high / profile.stamina_max) * dt;
  }
  stamina = clamp01(stamina);

  // ── Дриблинг / касание мяча ──
  let hasBall = prev.hasBall;
  let impulse: BallImpulse | undefined = undefined;
  if (ball && hasBall) {
    const toBall = sub(ball.pos, prev.pos);
    const dist = math.sqrt(toBall.x * toBall.x + toBall.z * toBall.z);
    if (dist > profile.lose_dist) {
      hasBall = false;
    } else if (hasInput) {
      // Целевая точка касания впереди: 0.9..1.2 м (locomotion_reference.dribble_touch_dist_m).
      const touchDist = profile.target_offset + profile.leash_radius * 0.5;
      const targetPoint = add(prev.pos, scale(dir, touchDist));
      const toTarget = sub(targetPoint, ball.pos);
      const dTarget = len(toTarget);
      if (dTarget > 1e-6) {
        // M12-шаг2: dribble_control_mult (sticky_ball) — >1 делает касание мягче
        // (импульс ÷ mult), мяч остаётся ближе к игроку.
        const ctrlMul = mults?.dribble !== undefined && mults.dribble > 0 ? mults.dribble : 1;
        const pushSpeed = math.max(speedAfter, profile.v_jog) / ctrlMul;
        const newVel = scale(toTarget, pushSpeed / dTarget);
        impulse = { vel: newVel, kind: "dribble_touch" };
      }
    }
    // Магнит: в pro magnet_force === 0 → импульс магнита не создаётся.
    if (impulse === undefined && profile.magnet_force > 0 && hasInput) {
      const toBallN = sub(ball.pos, prev.pos);
      const d = len(toBallN);
      if (d > 1e-6 && d < profile.leash_radius) {
        const pull = scale(toBallN, profile.magnet_force / profile.stamina_max);
        impulse = { vel: add(ball.vel, scale(pull, dt)), kind: "magnet" };
      }
    }
  }

  // ── Анимация ──
  let animState: AnimState;
  if (prev.knockedDown) animState = "knockdown";
  else if (prev.stunned) animState = "stumble";
  else if (prev.sliding) animState = "tackle_slide";
  else if (isBraking && speedAfter > 0.5) animState = "brake_slide";
  else if (prev.shielding) animState = "shield";
  else animState = animForSpeed(speedAfter, profile);

  const nextS: PlayerState = {
    pos,
    vel,
    yaw,
    animState,
    animPhase: prev.animPhase,
    stamina,
    sprinting: moveInput.sprint && hasInput && stamina >= profile.sprint_low / profile.stamina_max,
    hasBall,
    sliding: prev.sliding,
    recovering: prev.recovering,
    stunned: prev.stunned,
    knockedDown: prev.knockedDown,
    shielding: prev.shielding,
    charging: prev.charging,
    chargeRatio: prev.chargeRatio,
    profile,
  };

  return { player: nextS, impulse };
}

/** Фабрика начального состояния игрока в покое (удобно для тестов/M06/M08). */
export function createPlayerState(pos: Vec3, yaw: number, profile: CachedPlayerPhysics): PlayerState {
  return {
    pos,
    vel: zero(),
    yaw,
    animState: "idle",
    animPhase: 0,
    stamina: 1,
    sprinting: false,
    hasBall: false,
    sliding: false,
    recovering: false,
    stunned: false,
    knockedDown: false,
    shielding: false,
    charging: false,
    chargeRatio: 0,
    profile,
  };
}

/** Экспорт для тестов/отладки. */
export const Locomotion = { stepPlayer, createPlayerState };
