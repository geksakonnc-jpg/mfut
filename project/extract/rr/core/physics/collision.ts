// core/physics/collision.ts — контакты мяча с плоскостями (земля/борта/сетка) и сферами (штанги/крестовины).
// Импульсный решатель §3.4 + anti-tunnel: контакт сферы прерывает подшаг.
import type { Vec3 } from "../math/vec3";
import { cross, dot, len, normalize, scale } from "../math/vec3";
import type { BallHit, BallState, PlaneCollider, SphereCollider } from "./types";
import type { SurfaceConfig } from "../config/types";
import { eSurface, resolveSurfaceContact } from "./surface";

export interface ContactContext {
  R: number;
  m: number;
  I: number;
  eMin: number;
  e5Mult: number;
  bounceThreshold: number;
  surface: SurfaceConfig;
  /** Нормаль плоскости (для событий). */
  kind?: "ground" | "board" | "post" | "sphere";
  surfaceId?: string;
}

/**
 * Плоскость: dot(pos, n) >= d, n — единичная нормаль ВНУТРЬ области.
 * Мяч касается, если dot(pos, n) - R < d и движется к плоскости (dot(v,n) < 0).
 * Возвращает true, если был контакт.
 */
export function resolvePlaneContact(ball: BallState, n: Vec3, d: number, ctx: ContactContext): BallHit | undefined {
  const dist = dot(ball.pos, n) - d;
  const vnSigned = dot(ball.vel, n);
  // Событие контакта фиксируется по касанию на входе (dot(pos,n) - d < R),
  // до позиционной коррекции — иначе многократная коррекция «съедает» нормаль.
  // Допуск нужен потому, что после выталкивания dist == R ± ulp.
  const wasContact = dist < ctx.R;
  if (wasContact) {
    // Выталкивание: pos += n * (R - dist).
    const push = ctx.R - dist;
    if (push > 0) ball.pos = { x: ball.pos.x + n.x * push, y: ball.pos.y + n.y * push, z: ball.pos.z + n.z * push };
  }
  const speedBefore = len(ball.vel);
  // Движется от плоскости — только позиционная коррекция (не событие).
  if (!wasContact || vnSigned >= 0) return undefined;
  const vnAbs = -vnSigned;
  // Нормальная скорость до удара (vnSigned < 0 → сближение).
  const eRaw = vnAbs < ctx.bounceThreshold ? 0 : eSurface(vnAbs, ctx.surface, ctx.eMin, ctx.e5Mult);
  // Тангенциальная скорость: v_t = v - vn*n (вектор); |v_t|.
  const vnVec = scale(n, vnSigned);
  const vtx = ball.vel.x - vnVec.x;
  const vty = ball.vel.y - vnVec.y;
  const vtz = ball.vel.z - vnVec.z;
  const vtLen = math.sqrt(vtx * vtx + vty * vty + vtz * vtz);
  if (vtLen < 1e-9) {
    // Чисто нормальный удар без трения: v' = -e*vn*n.
    ball.vel = scale(n, eRaw * vnAbs);
    return {
      kind: ctx.kind ?? "ground",
      pos: ball.pos,
      normal: n,
      speedBefore,
      speedAfter: len(ball.vel),
      ...(ctx.surfaceId !== undefined ? { surfaceId: ctx.surfaceId } : {}),
    };
  }
  const tx = vtx / vtLen;
  const ty = vty / vtLen;
  const tz = vtz / vtLen;
  const tHat: Vec3 = { x: tx, y: ty, z: tz };
  // b = n × t̂; omega_b = dot(omega, b) (backspin > 0).
  const b = cross(n, tHat);
  const omegaB = dot(ball.spin, b);
  const res = resolveSurfaceContact(-vnAbs, vtLen, omegaB, ctx.R, ctx.m, ctx.surface, eRaw);
  // Сборка v': vn' = res.vnAfter * n + vt' * t̂ (vt' может быть < 0 — отскок назад).
  const vnNew = scale(n, res.vnAfter);
  const vtNew = scale(tHat, res.vtAfter);
  ball.vel = { x: vnNew.x + vtNew.x, y: vnNew.y + vtNew.y, z: vnNew.z + vtNew.z };
  // Спин: заменить компоненту вдоль b: omega' = omega + (omega_b' - omega_b)*b.
  const dOmegaB = res.omegaBAfter - omegaB;
  ball.spin = {
    x: ball.spin.x + b.x * dOmegaB,
    y: ball.spin.y + b.y * dOmegaB,
    z: ball.spin.z + b.z * dOmegaB,
  };
  return {
    kind: ctx.kind ?? "ground",
    pos: ball.pos,
    normal: n,
    speedBefore,
    speedAfter: len(ball.vel),
    ...(ctx.surfaceId !== undefined ? { surfaceId: ctx.surfaceId } : {}),
  };
}

/**
 * Сфера (статика: штанга/перекладина/крестовина): d = pos - c; при |d| < R + r_s —
 * выталкивание и импульсный решатель §3.4 (M_eff = ∞):
 *   u = v + ω × r_c, r_c = -R*n;  u_n = u·n;  J_n = -(1+e)*u_n*m (если u_n < 0);
 *   u_t = u - u_n*n;  K_t = 1/m + R²/I;  J_t = clamp(-|u_t|/K_t, ±mu*J_n) вдоль t̂;
 *   v += J/m;  ω += (r_c × J)/I.
 */
export function resolveSphereContact(ball: BallState, col: SphereCollider, ctx: ContactContext): BallHit | undefined {
  const dx = ball.pos.x - col.center.x;
  const dy = ball.pos.y - col.center.y;
  const dz = ball.pos.z - col.center.z;
  const dist = math.sqrt(dx * dx + dy * dy + dz * dz);
  const minDist = ctx.R + col.r;
  if (dist >= minDist || dist < 1e-12) return undefined;
  const inv = 1 / dist;
  const n: Vec3 = { x: dx * inv, y: dy * inv, z: dz * inv };
  const push = minDist - dist;
  ball.pos = { x: ball.pos.x + n.x * push, y: ball.pos.y + n.y * push, z: ball.pos.z + n.z * push };
  const speedBefore = len(ball.vel);
  // r_c = -R*n (от центра мяча к точке контакта).
  const rc: Vec3 = { x: -ctx.R * n.x, y: -ctx.R * n.y, z: -ctx.R * n.z };
  // u = v + ω × r_c.
  const wCrossRc = cross(ball.spin, rc);
  const u: Vec3 = { x: ball.vel.x + wCrossRc.x, y: ball.vel.y + wCrossRc.y, z: ball.vel.z + wCrossRc.z };
  const un = dot(u, n);
  if (un >= 0) {
    // Разошлись — только позиционная коррекция (но вернуть событие, чтобы anti-tunnel считал контакт).
    return {
      kind: "sphere",
      pos: ball.pos,
      normal: n,
      speedBefore,
      speedAfter: len(ball.vel),
      ...(ctx.surfaceId !== undefined ? { surfaceId: ctx.surfaceId } : {}),
    };
  }
  const e = eSurface(math.abs(un), ctx.surface, ctx.eMin, ctx.e5Mult);
  const jn = -(1 + e) * un * ctx.m; // > 0
  // u_t = u - un*n.
  const ut: Vec3 = { x: u.x - un * n.x, y: u.y - un * n.y, z: u.z - un * n.z };
  const utLen = len(ut);
  const kt = 1 / ctx.m + (ctx.R * ctx.R) / ctx.I;
  const jtStick = -utLen / kt;
  const jtMax = ctx.surface.mu * jn;
  const jtMag = math.min(math.abs(jtStick), jtMax);
  // J = jn*n + jtMag * (-t̂), t̂ = normalize(u_t).
  let jx = jn * n.x;
  let jy = jn * n.y;
  let jz = jn * n.z;
  if (utLen > 1e-9) {
    const th = normalize(ut);
    jx += -th.x * jtMag;
    jy += -th.y * jtMag;
    jz += -th.z * jtMag;
  }
  const J: Vec3 = { x: jx, y: jy, z: jz };
  // v += J/m; ω += (r_c × J)/I.
  ball.vel = { x: ball.vel.x + J.x / ctx.m, y: ball.vel.y + J.y / ctx.m, z: ball.vel.z + J.z / ctx.m };
  const rcCrossJ = cross(rc, J);
  ball.spin = {
    x: ball.spin.x + rcCrossJ.x / ctx.I,
    y: ball.spin.y + rcCrossJ.y / ctx.I,
    z: ball.spin.z + rcCrossJ.z / ctx.I,
  };
  return {
    kind: "sphere",
    pos: ball.pos,
    normal: n,
    speedBefore,
    speedAfter: len(ball.vel),
    ...(ctx.surfaceId !== undefined ? { surfaceId: ctx.surfaceId } : {}),
  };
}

/**
 * Sweep-проверка: летит ли отрезок p0→p1 (центр мяча) внутрь сферы радиуса R + r_s.
 * Возвращает параметр t ∈ [0,1] первого касания или -1 (нет контакта). Нужна для anti-tunnel
 * при |v|·dt_sub > 0.5·R.
 */
export function sweepSphereVsSphere(p0: Vec3, p1: Vec3, center: Vec3, radius: number): number {
  const d: Vec3 = { x: p1.x - p0.x, y: p1.y - p0.y, z: p1.z - p0.z };
  const f: Vec3 = { x: p0.x - center.x, y: p0.y - center.y, z: p0.z - center.z };
  const a = dot(d, d);
  if (a < 1e-18) return dot(f, f) <= radius * radius ? 0 : -1;
  const b = 2 * dot(f, d);
  const c = dot(f, f) - radius * radius;
  if (c <= 0) return 0; // уже внутри
  const disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  const sq = math.sqrt(disc);
  const t1 = (-b - sq) / (2 * a);
  const t2 = (-b + sq) / (2 * a);
  if (t1 >= 0 && t1 <= 1) return t1;
  if (t2 >= 0 && t1 < 0 && t2 <= 1) return t2;
  return -1;
}

/** Sweep отрезка против плоскости dot(pos,n) >= d+R: возвращает t ∈ [0,1] или -1. */
export function sweepSphereVsPlane(p0: Vec3, p1: Vec3, n: Vec3, d: number, R: number): number {
  const a = dot(p0, n) - (d + R);
  const b = dot(p1, n) - (d + R);
  if (a < 0) return 0;
  if (b >= 0) return -1;
  return a / (a - b);
}
