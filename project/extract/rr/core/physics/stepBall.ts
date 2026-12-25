// core/physics/stepBall.ts — шаг мяча (M03): Symplectic Euler kick-first, подшаги, аэродинамика,
// Магнус, knuckle, анти-туннель (sweep), сон. Канон: mutangol_mvp_controls_plan.md §3.1–3.4.
// Запрещено: BigInt, Set, Map, RegExp, Date.now, math.random, движки/DOM.
import type { Vec3 } from "../math/vec3";
import { cross, len, normalize, scale, zero } from "../math/vec3";
import type { AeroConfig, BallConfig, SurfacesConfig } from "../config/types";
import type { AeroAccel, BallEnv, BallHit, BallState, PlaneCollider, SphereCollider, StepResult } from "./types";
import type { ContactContext } from "./collision";
import { resolvePlaneContact, resolveSphereContact, sweepSphereVsSphere } from "./collision";
import { surfaceOf } from "./surface";

/** Интерполяция Cd по таблице Cd_table (линейно; вне диапазона — крайние значения). */
export function cdAt(v: number, cdTable: Array<[number, number]>): number {
  const n = cdTable.size();
  if (n === 0) return 0.25;
  if (v <= cdTable[0][0]) return cdTable[0][1];
  if (v >= cdTable[n - 1][0]) return cdTable[n - 1][1];
  for (let i = 1; i < n; i++) {
    const a = cdTable[i - 1];
    const b = cdTable[i];
    if (v <= b[0]) {
      const span = b[0] - a[0];
      const k = span > 0 ? (v - a[0]) / span : 0;
      return a[1] + (b[1] - a[1]) * k;
    }
  }
  return cdTable[n - 1][1];
}

/** Cl(Sp) = min(Cl_max, Cl_c * Sp^Cl_p); Sp = R*|ω|/|v|. */
export function clAt(spinRatio: number, aero: AeroConfig): number {
  if (spinRatio <= 0) return 0;
  const raw = aero.Cl_c * math.pow(spinRatio, aero.Cl_p);
  return raw < aero.Cl_max ? raw : aero.Cl_max;
}

/**
 * Аэродинамические ускорения: drag, Magnus, knuckle.
 * drag:    a_D = -k_aero * Cd(|v|) * |v| * v
 * Magnus:  a_L = k_aero * Cl * |v|² * (normalize(ω) × normalize(v)); 0 при |ω| <= 1e-4
 * Knuckle: |a_K| = force_N/m, направление ⟂ v по фазе 2π·f·t; только при v >= v_min и |ω| < omega_max.
 */
export function aeroAccel(
  v: Vec3,
  omega: Vec3,
  ball: BallConfig,
  aero: AeroConfig,
  tSec: number,
  opts?: { useDrag?: boolean; useMagnus?: boolean; useKnuckle?: boolean },
): AeroAccel {
  const useDrag = opts?.useDrag !== false;
  const useMagnus = opts?.useMagnus !== false;
  const useKnuckle = opts?.useKnuckle !== false;
  const speed = len(v);
  const out: AeroAccel = { aDrag: zero(), aMagnus: zero(), aKnuckle: zero() };
  if (speed < 1e-9) return out;
  const vHat = scale(v, 1 / speed);
  if (useDrag) {
    const cd = cdAt(speed, aero.Cd_table);
    const k = -ball.k_aero * cd * speed;
    out.aDrag = scale(v, k);
  }
  const wAbs = len(omega);
  if (useMagnus && wAbs > 1e-4) {
    const spinRatio = (ball.R * wAbs) / speed;
    const cl = clAt(spinRatio, aero);
    const wHat = scale(omega, 1 / wAbs);
    const dir = cross(wHat, vHat);
    out.aMagnus = scale(dir, ball.k_aero * cl * speed * speed);
  }
  const kn = aero.knuckle;
  if (useKnuckle && kn.enabled && speed >= kn.v_min && wAbs < kn.omega_max) {
    // Направление ⟂ v: базис (e1 ⟂ v, e2 = v̂ × e1).
    const ref: Vec3 = math.abs(vHat.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
    const e1 = normalize(cross(vHat, ref));
    const e2 = normalize(cross(vHat, e1));
    const phase = 2 * math.pi * kn.freq_hz * tSec;
    const c = math.cos(phase);
    const s = math.sin(phase);
    const mag = kn.force_N / ball.m;
    out.aKnuckle = {
      x: (e1.x * c + e2.x * s) * mag,
      y: (e1.y * c + e2.y * s) * mag,
      z: (e1.z * c + e2.z * s) * mag,
    };
  }
  return out;
}

/** Суммарное ускорение (гравитация + аэродинамика). */
export function totalAccel(
  v: Vec3,
  omega: Vec3,
  ball: BallConfig,
  aero: AeroConfig,
  tSec: number,
  gravityMul: number,
  opts?: { useDrag?: boolean; useMagnus?: boolean; useKnuckle?: boolean },
): Vec3 {
  const a = aeroAccel(v, omega, ball, aero, tSec, opts);
  return {
    x: a.aDrag.x + a.aMagnus.x + a.aKnuckle.x,
    y: a.aDrag.y + a.aMagnus.y + a.aKnuckle.y - ball.g * gravityMul,
    z: a.aDrag.z + a.aMagnus.z + a.aKnuckle.z,
  };
}

/** Клонирование состояния мяча. */
export function cloneBall(b: BallState): BallState {
  return {
    pos: { x: b.pos.x, y: b.pos.y, z: b.pos.z },
    vel: { x: b.vel.x, y: b.vel.y, z: b.vel.z },
    spin: { x: b.spin.x, y: b.spin.y, z: b.spin.z },
    sleeping: b.sleeping,
    sleepTicks: b.sleepTicks,
  };
}

/** Создать состояние мяча. */
export function makeBall(pos: Vec3, vel: Vec3, spin?: Vec3): BallState {
  return {
    pos: { x: pos.x, y: pos.y, z: pos.z },
    vel: { x: vel.x, y: vel.y, z: vel.z },
    spin: spin ? { x: spin.x, y: spin.y, z: spin.z } : zero(),
    sleeping: false,
    sleepTicks: 0,
  };
}

function dot0(pos: Vec3, pl: PlaneCollider): number {
  return pos.x * pl.n.x + pos.y * pl.n.y + pos.z * pl.n.z - pl.d;
}

/** Грубый префильтр: сфера в пределах радиуса R + r_s от отрезка p0→p1 (AABB). */
function anySphereNear(p0: Vec3, p1: Vec3, sph: SphereCollider, R: number): boolean {
  const m = R + sph.r;
  const c = sph.center;
  const minX = math.min(p0.x, p1.x) - m, maxX = math.max(p0.x, p1.x) + m;
  const minY = math.min(p0.y, p1.y) - m, maxY = math.max(p0.y, p1.y) + m;
  const minZ = math.min(p0.z, p1.z) - m, maxZ = math.max(p0.z, p1.z) + m;
  return c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY && c.z >= minZ && c.z <= maxZ;
}

/** Грубый префильтр: отрезок p0→p1 в пределах R по нормали от плоскости. */
function anyPlaneNear(p0: Vec3, p1: Vec3, planes: PlaneCollider[], R: number): boolean {
  for (let i = 0; i < planes.size(); i++) {
    const pl = planes[i];
    const g0 = dot0(p0, pl) - R;
    const g1 = dot0(p1, pl) - R;
    if (g0 < R && g1 < R) return true;
  }
  return false;
}

interface ContactParams {
  R: number;
  m: number;
  I: number;
  eMin: number;
  e5Mult: number;
  bounceThreshold: number;
  surfaces: SurfacesConfig;
  fallback: ReturnType<typeof surfaceOf>;
}

function ctxFor(  p: ContactParams,
  surfaceId: string | undefined,
  kind: "ground" | "board" | "sphere" | "post",
): ContactContext {
  return {
    R: p.R,
    m: p.m,
    I: p.I,
    eMin: p.eMin,
    e5Mult: p.e5Mult,
    bounceThreshold: p.bounceThreshold,
    surface: surfaceId !== undefined ? surfaceOf(p.surfaces, surfaceId) : p.fallback,
    kind,
    ...(surfaceId !== undefined ? { surfaceId } : {}),
  };
}

/**
 * Один шаг мяча (60 Гц tick): n подшагов (2, или 3 при |v| > ball_substeps_fast_speed),
 * Symplectic Euler kick-first, аэродинамика, контакты (плоскости/сферы) и анти-туннель.
 * Контакт со сферой прерывает подшаги немедленно (anti_tunnel: contact interrupts substeps).
 */
export function stepBall(state: BallState, env: BallEnv): StepResult {
  const cfg = env.cfg;
  const ballCfg = cfg.ball;
  const R = env.ballRadius !== undefined ? env.ballRadius : ballCfg.R;
  const dt = env.dt > 0 ? env.dt : cfg.fixed_dt;
  const gravityMul = env.gravity !== undefined ? env.gravity : 1;
  const e5Mult = env.e5Mult !== undefined ? env.e5Mult : 1;
  const surface = surfaceOf(env.surfaces, env.surfaceId);
  const events: BallHit[] = [];
  const ball = cloneBall(state);
  if (ball.sleeping) return { ball, events, interrupted: false };

  const p: ContactParams = {
    R,
    m: ballCfg.m,
    I: ballCfg.I,
    eMin: env.surfaces.e_min,
    e5Mult,
    bounceThreshold: cfg.bounce_threshold,
    surfaces: env.surfaces,
    fallback: surface,
  };
  const aopts = {
    useDrag: env.useDrag !== false,
    useMagnus: env.useMagnus !== false,
    useKnuckle: env.useKnuckle !== false,
  };
  const tBase = env.tSec !== undefined ? env.tSec : 0;
  const isGround = (n: Vec3): boolean => n.y > 0.999 && math.abs(n.x) < 1e-6 && math.abs(n.z) < 1e-6;

  const speed0 = len(ball.vel);
  const fastSpeed = cfg.ball_substeps_fast_speed > 0 ? cfg.ball_substeps_fast_speed : 20;
  const nSub = speed0 > fastSpeed ? cfg.ball_substeps_fast : cfg.ball_substeps;
  const dtSub = dt / nSub;
  const planes: PlaneCollider[] = env.planes ?? [];
  const spheres: SphereCollider[] = env.spheres ?? [];
  let interrupted = false;
  let groundTouched = false;

  for (let sub = 0; sub < nSub; sub++) {
    const tSub = tBase + sub * dtSub;
    const p0: Vec3 = { x: ball.pos.x, y: ball.pos.y, z: ball.pos.z };

    // 1) Symplectic Euler kick-first: v += a*dt; pos += v*dt.
    const acc = totalAccel(ball.vel, ball.spin, ballCfg, cfg.aero, tSub, gravityMul, aopts);
    ball.vel = {
      x: ball.vel.x + acc.x * dtSub,
      y: ball.vel.y + acc.y * dtSub,
      z: ball.vel.z + acc.z * dtSub,
    };
    // Затухание спина: dω/dt = -k_omega*ω*(|v|/20).
    const sp = len(ball.vel);
    const decay = 1 - ballCfg.k_omega * (sp / 20) * dtSub;
    const dk = decay > 0 ? decay : 0;
    ball.spin = { x: ball.spin.x * dk, y: ball.spin.y * dk, z: ball.spin.z * dk };
    // Потолок скорости (страховка от взрыва): 1.2 * max_speed.
    const vmax = ballCfg.max_speed * 1.2;
    if (sp > vmax) {
      const s = vmax / sp;
      ball.vel = { x: ball.vel.x * s, y: ball.vel.y * s, z: ball.vel.z * s };
    }
    ball.pos = {
      x: ball.pos.x + ball.vel.x * dtSub,
      y: ball.pos.y + ball.vel.y * dtSub,
      z: ball.pos.z + ball.vel.z * dtSub,
    };
    const p1: Vec3 = { x: ball.pos.x, y: ball.pos.y, z: ball.pos.z };
    const stepLen = len({ x: p1.x - p0.x, y: p1.y - p0.y, z: p1.z - p0.z });
    const needSweep = stepLen > 0.5 * R; // integrator.sweep_ratio

    // 2) Анти-туннель: sweep мяча ТОЛЬКО против сфер (штанги/крестовины).
    //    Срабатывает только если подшаг > sweep_ratio*R И отрезок пересекает сферу.
    //    Плоскости (земля/борта) sweep-ом НЕ обрабатываются: полный подшаг + обычный контакт
    //    (см. блок 3), иначе укорачивание подшага искажает golden-баллистику.
    if (needSweep && spheres.size() > 0) {
      let bestT = 2;
      let bestSphere = -1;
      for (let i = 0; i < spheres.size(); i++) {
        if (!anySphereNear(p0, p1, spheres[i], R)) continue;
        const tHit = sweepSphereVsSphere(p0, p1, spheres[i].center, R + spheres[i].r);
        if (tHit >= 0 && tHit < bestT) {
          bestT = tHit;
          bestSphere = i;
        }
      }
      if (bestSphere >= 0) {
        const sph = spheres[bestSphere];
        ball.pos = {
          x: p0.x + (p1.x - p0.x) * bestT,
          y: p0.y + (p1.y - p0.y) * bestT,
          z: p0.z + (p1.z - p0.z) * bestT,
        };
        const ctx = ctxFor(p, sph.surfaceId, "sphere");
        // Точка касания найдена sweep-ом на границе dist == R + r_s; сдвигаем мяч на eps внутрь
        // (к центру сферы), чтобы resolveSphereContact увидел контакт (dist < minDist).
        {
          const ddx = sph.center.x - ball.pos.x, ddy = sph.center.y - ball.pos.y, ddz = sph.center.z - ball.pos.z;
          const dl = math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz) || 1;
          const k = 1e-7 / dl;
          ball.pos = { x: ball.pos.x + ddx * k, y: ball.pos.y + ddy * k, z: ball.pos.z + ddz * k };
        }
        const hit = resolveSphereContact(ball, sph, ctx);
        if (hit) events.push(hit);
        interrupted = true;
        break;
      }
    }
    // 3) Обычные контакты по всем плоскостям (позиционная коррекция + импульс).
    //    Плоскости sweep-ом не режутся: интегрируем полный подшаг (v += a·dt; pos += v·dt),
    //    затем resolvePlaneContact выталкивает мяч на y=R и применяет импульс.
    //    Канон golden-баллистики (R=27.334, H=1.205, tick 59) требует полного тика.
    for (let i = 0; i < planes.size(); i++) {
      const pl = planes[i];
      if (pl.kind === "ground" || isGround(pl.n)) groundTouched = true;
      const hit = resolvePlaneContact(ball, pl.n, pl.d, ctxFor(p, pl.surfaceId, pl.kind ?? "ground"));
      if (hit) events.push(hit);
    }

    // 4) Сферы (штанги/крестовины) — контакт прерывает подшаги.
    let sphereHit = false;
    for (let i = 0; i < spheres.size(); i++) {
      const sph = spheres[i];
      const hit = resolveSphereContact(ball, sph, ctxFor(p, sph.surfaceId, "sphere"));
      if (hit) {
        events.push(hit);
        sphereHit = true;
      }
    }
    if (sphereHit) {
      interrupted = true;
      break;
    }
  }

  // 5) Накат/покой: трение качения по горизонтали, подтягивание спина к качению, сон.
  if (groundTouched) {
    const vh = math.sqrt(ball.vel.x * ball.vel.x + ball.vel.z * ball.vel.z);
    const aRR = surface.mu_r * ballCfg.g * dt;
    if (vh > 1e-9) {
      const k = vh > aRR ? (vh - aRR) / vh : 0;
      ball.vel = { x: ball.vel.x * k, y: ball.vel.y, z: ball.vel.z * k };
    }
    // ω_roll = (n × v_h)/R, n=(0,1,0): n×v = (v.z, 0, -v.x).
    const rollX = ball.vel.z / R;
    const rollZ = -ball.vel.x / R;
    const kOm = math.max(0, 1 - surface.mu_r * 10 * dt);
    ball.spin = {
      x: ball.spin.x + (rollX - ball.spin.x) * (1 - kOm),
      y: ball.spin.y * kOm,
      z: ball.spin.z + (rollZ - ball.spin.z) * (1 - kOm),
    };
  }
  const speedNow = len(ball.vel);
  if (groundTouched && speedNow < cfg.sleep_speed) {
    ball.sleepTicks += 1;
    if (ball.sleepTicks >= cfg.sleep_ticks) {
      ball.sleeping = true;
      ball.vel = zero();
      ball.spin = zero();
    }
  } else {
    ball.sleepTicks = 0;
  }
  return { ball, events, interrupted };
}
