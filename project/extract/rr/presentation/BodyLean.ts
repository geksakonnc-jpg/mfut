// presentation/BodyLean.ts — слой 4: наклон корпуса (body lean) по ускорению/скорости. Только рендер.
// Не считает физику и не меняет tick; входы — prevVel/vel/yaw/flags (из PlayerSnap). Детерминированно.
// Все числа — из config/fx_map.json (body_lean); без math.random.
import type { Vec3 } from "../shared/contracts";
import fxMapJson from "../config/fx_map.json";

/** Параметры наклона корпуса из config/fx_map.json. */
export interface BodyLeanConfig {
  max_pitch_deg: number;
  max_roll_deg: number;
  speed_scale_mps: number;
  accel_smooth_hz: number;
}

/** Флаги игрока, гасящие наклон. */
export interface BodyLeanFlags {
  sprinting: boolean;
  sliding: boolean;
  shielding: boolean;
  knockedDown: boolean;
}

export interface BodyLeanResult {
  pitchDeg: number;
  rollDeg: number;
}

const DEFAULT_CFG: BodyLeanConfig = {
  max_pitch_deg: 14,
  max_roll_deg: 10,
  speed_scale_mps: 8.0,
  accel_smooth_hz: 6.0,
};

function num(v: unknown, fallback: number): number {
  return typeIs(v, "number") && math.isfinite(v) ? v : fallback;
}

/** Чтение body_lean из config/fx_map.json. */
export function readBodyLeanConfig(): BodyLeanConfig {
  const raw = (fxMapJson as { body_lean?: Record<string, unknown> }).body_lean ?? {};
  return {
    max_pitch_deg: num(raw["max_pitch_deg"], DEFAULT_CFG.max_pitch_deg),
    max_roll_deg: num(raw["max_roll_deg"], DEFAULT_CFG.max_roll_deg),
    speed_scale_mps: num(raw["speed_scale_mps"], DEFAULT_CFG.speed_scale_mps),
    accel_smooth_hz: num(raw["accel_smooth_hz"], DEFAULT_CFG.accel_smooth_hz),
  };
}

function clamp1(x: number): number {
  return x < -1 ? -1 : x > 1 ? 1 : x;
}

/** Горизонтальное ускорение (вперед/вбок) из смены скорости; undefined при dt <= 0. */
function leanAccel(prevVel: Vec3, vel: Vec3, yaw: number, dt: number): { fwd: number; lat: number } | undefined {
  if (!(dt > 0)) return undefined;
  const ax = (vel.x - prevVel.x) / dt;
  const az = (vel.z - prevVel.z) / dt;
  const fx = math.sin(yaw);
  const fz = math.cos(yaw);
  // facing = (sin yaw, cos yaw); левый бок = (-cos yaw, sin yaw).
  const fwd = ax * fx + az * fz;
  const lat = ax * -fz + az * fx;
  return { fwd, lat };
}

function toDeg(fwd: number, lat: number, cfg: BodyLeanConfig): BodyLeanResult {
  const k = cfg.speed_scale_mps > 0 ? cfg.speed_scale_mps : 1;
  return {
    pitchDeg: clamp1(fwd / k) * cfg.max_pitch_deg,
    rollDeg: clamp1(lat / k) * cfg.max_roll_deg,
  };
}

/**
 * Мгновенный наклон корпуса (без сглаживания). sliding/shielding/knockedDown → 0.
 * pitch ∝ ускорению вдоль facing, roll ∝ ускорению вбок; кламп [−max, +max].
 */
export function computeBodyLean(
  prevVel: Vec3,
  vel: Vec3,
  yaw: number,
  flags: BodyLeanFlags,
  dt: number,
  cfg?: BodyLeanConfig,
): BodyLeanResult {
  const c = cfg ?? readBodyLeanConfig();
  if (flags.sliding || flags.shielding || flags.knockedDown) return { pitchDeg: 0, rollDeg: 0 };
  const acc = leanAccel(prevVel, vel, yaw, dt);
  if (acc === undefined) return { pitchDeg: 0, rollDeg: 0 };
  return toDeg(acc.fwd, acc.lat, c);
}

/** Сглаженный (EMA) наклон корпуса для покадрового рендера. Детерминирован (без math.random). */
export class BodyLeanRig {
  private fwd = 0;
  private lat = 0;
  private readonly cfg: BodyLeanConfig;

  constructor(cfg?: BodyLeanConfig) {
    this.cfg = cfg ?? readBodyLeanConfig();
  }

  reset(): void {
    this.fwd = 0;
    this.lat = 0;
  }

  update(prevVel: Vec3, vel: Vec3, yaw: number, flags: BodyLeanFlags, dt: number): BodyLeanResult {
    if (flags.sliding || flags.shielding || flags.knockedDown) {
      this.fwd = 0;
      this.lat = 0;
      return { pitchDeg: 0, rollDeg: 0 };
    }
    const acc = leanAccel(prevVel, vel, yaw, dt);
    if (acc === undefined) return { pitchDeg: 0, rollDeg: 0 };
    const k = 1 - math.exp(-this.cfg.accel_smooth_hz * math.max(0, dt));
    this.fwd += (acc.fwd - this.fwd) * k;
    this.lat += (acc.lat - this.lat) * k;
    return toDeg(this.fwd, this.lat, this.cfg);
  }
}
