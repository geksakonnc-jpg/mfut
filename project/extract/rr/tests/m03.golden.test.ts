// tests/m03.golden.test.ts — M03: golden-баллистика, Магнус, Stick/Slip, knuckle, anti-tunnel, фаззинг 100k.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ConfigBundle, PhysicsConfig, SurfacesConfig } from "../core/config/types";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import { aeroAccel, makeBall, stepBall } from "../core/physics/stepBall";
import { eSurface, resolveSurfaceContact, surfaceOf } from "../core/physics/surface";
import { sweepSphereVsSphere } from "../core/physics/collision";
import type { BallEnv, PlaneCollider, SphereCollider } from "../core/physics/types";
import { pcg32 } from "../core/math/rng";
import type { Vec3 } from "../core/math/vec3";

const CFG_DIR = join(process.cwd(), "config");
function load(): { physics: PhysicsConfig; surfaces: SurfacesConfig } {
  const b: ConfigBundle = {};
  for (const n of ["physics.json", "surfaces.json", "manifest.json"]) {
    b[n] = JSON.parse(readFileSync(join(CFG_DIR, n), "utf8")) as unknown;
  }
  const cfg = parseConfigBundle(b).cfg;
  return { physics: cfg.physics, surfaces: cfg.surfaces };
}
const { physics, surfaces } = load();
const DEG = Math.PI / 180;
const R = physics.ball.R;
const GROUND: PlaneCollider = { n: { x: 0, y: 1, z: 0 }, d: 0, kind: "ground", surfaceId: "grass_dry" };

function noAero(env: Partial<BallEnv> & Pick<BallEnv, "cfg" | "surfaces" | "surfaceId" | "planes" | "spheres" | "dt">): BallEnv {
  return { ...env, useDrag: false, useMagnus: false, useKnuckle: false };
}

describe("M03 golden physics", () => {
  it("golden_ballistics_28_10: аналитика R/H/T ±1–1.5% (Symplectic Euler 1-го порядка), tick 59±1", () => {
    const g = physics.golden.shot_28ms_10deg;
    expect(g.v0).toBe(28);
    expect(g.angle_deg).toBe(10);
    const env = noAero({
      cfg: physics,
      surfaces,
      surfaceId: "grass_dry",
      planes: [GROUND],
      spheres: [],
      dt: physics.fixed_dt,
    });
    let ball = makeBall(
      { x: 0, y: R, z: 0 },
      { x: g.v0 * Math.cos(g.angle_deg * DEG), y: g.v0 * Math.sin(g.angle_deg * DEG), z: 0 },
    );
    let maxY = ball.pos.y;
    let landingTick = -1;
    let landingX = 0;
    const maxTicks = 200;
    for (let tick = 1; tick <= maxTicks; tick++) {
      const r = stepBall(ball, { ...env, tSec: (tick - 1) * physics.fixed_dt });
      ball = r.ball;
      if (ball.pos.y > maxY) maxY = ball.pos.y;
      // R = x при первом pos.y <= R + 1e-6 (до отскока); tick = номер тика первого касания.
      const ground = r.events.find((e) => e.kind === "ground");
      if (landingTick < 0 && (ground !== undefined || ball.pos.y <= R + 1e-6)) {
        landingTick = tick;
        landingX = ball.pos.x;
        break;
      }
    }
    // Решение архитектора (W2, golden): сравниваем с аналитикой без drag (формулы, не хардкод канона).
    // R_analytic = v0²·sin(2θ)/g, H_analytic = v0²·sin²θ/(2g), t_flight = 2·v0·sinθ/g.
    // Допуски: R ±1%, H ±1.5%, tick 59±1 — покрывают Symplectic Euler первого порядка при 2–3 подшагах.
    const ang = g.angle_deg * DEG;
    const gv = physics.ball.g;
    const rAnalytic = (g.v0 * g.v0 * Math.sin(2 * ang)) / gv;
    const hAnalytic = (g.v0 * g.v0 * Math.sin(ang) * Math.sin(ang)) / (2 * gv);
    const tAnalytic = (2 * g.v0 * Math.sin(ang)) / gv;
    const expTick = Math.round(tAnalytic / physics.fixed_dt);
    const range = landingX;
    const height = maxY - R;
    expect(Math.abs(range - rAnalytic) / rAnalytic).toBeLessThanOrEqual(0.01);
    expect(Math.abs(height - hAnalytic) / hAnalytic).toBeLessThanOrEqual(0.015);
    expect(Math.abs(landingTick - expTick)).toBeLessThanOrEqual(1);
  });

  it("magnus_sign: v=+X, ω=+Y → aMagnus.z < 0; ω=-Y → > 0", () => {
    const v: Vec3 = { x: 1, y: 0, z: 0 };
    const a1 = aeroAccel(v, { x: 0, y: 1, z: 0 }, physics.ball, physics.aero, 0, { useDrag: false, useKnuckle: false });
    expect(a1.aMagnus.z).toBeLessThan(0);
    expect(Math.abs(a1.aMagnus.x)).toBeLessThan(1e-12);
    expect(Math.abs(a1.aMagnus.y)).toBeLessThan(1e-12);
    const a2 = aeroAccel(v, { x: 0, y: -1, z: 0 }, physics.ball, physics.aero, 0, { useDrag: false, useKnuckle: false });
    expect(a2.aMagnus.z).toBeGreaterThan(0);
    // |a_L| = k_aero*Cl*|v|² с Sp = R|ω|/|v|; v=1, ω=1 → Sp=0.11, Cl=1.15*0.11^0.83.
    const sp = R * 1 / 1;
    const cl = Math.min(physics.aero.Cl_max, physics.aero.Cl_c * Math.pow(sp, physics.aero.Cl_p));
    expect(Math.abs(Math.abs(a1.aMagnus.z) - physics.ball.k_aero * cl)).toBeLessThan(1e-12);
  });

  it("stick_slip: STICK grass_dry (vt'=7.0, ω'=63.6); e(dry)>e(wet); SLIP по формуле Coulomb", () => {
    const dry = surfaceOf(surfaces, "grass_dry");
    const wet = surfaceOf(surfaces, "grass_wet");
    expect(dry.mu).toBe(0.7);
    expect(wet.mu).toBe(0.35);
    const rDry = resolveSurfaceContact(-6, 8, 50, R, physics.ball.m, dry, 0.6);
    expect(rDry.stick).toBe(true);
    expect(Math.abs(rDry.vtAfter - 7.0)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(rDry.omegaBAfter - 63.6)).toBeLessThanOrEqual(0.5);
    // Мокрая: vt=-6, ω=50 → vc = vt - R*ω = -6 - 5.5 = -11.5; μ* = 11.5/(2.5*1.6*6) = 0.479 > 0.35 → SLIP.
    const rWet50 = resolveSurfaceContact(-6, -6, 50, R, physics.ball.m, wet, 0.6);
    expect(rWet50.stick).toBe(false);
    // SLIP по формуле: vt' = vt - mu*(1+e)*|vn|*s, s=sign(vc)=-1.
    const dv = wet.mu * 1.6 * 6;
    expect(Math.abs(rWet50.vtAfter - (-6 + dv))).toBeLessThan(1e-9);
    expect(Math.abs(rWet50.omegaBAfter - (50 - (3 * dv) / (2 * R)))).toBeLessThan(1e-9);
    // Backspin 120 на мокрой (vt=-6): vc = -6 - 13.2 = -19.2; 19.2/24 = 0.8 > 0.35 → SLIP.
    const rWet120 = resolveSurfaceContact(-6, -6, 120, R, physics.ball.m, wet, 0.6);
    expect(rWet120.stick).toBe(false);
    // Отскок: e(v) на сухой выше, чем на мокрой.
    expect(eSurface(20, dry, surfaces.e_min, 1)).toBeGreaterThan(eSurface(20, wet, surfaces.e_min, 1));
    // STICK-вход: vt=2, ω=2/R, vn=-6 → vc = vt + R·ω = 4; denom = 2.5*(1+e)*|vn| = 2.5*1.6*6 = 24;
    // 4/24 = 0.167 < mu = 0.7 → STICK: vt' = 0.6*2 + 0.4*2 = 2, ω' = 0.6*2/R + 0.4*2/R = 2/R.
    const roll = resolveSurfaceContact(-6, 2, 2 / R, R, physics.ball.m, dry, 0.6);
    expect(roll.stick).toBe(true);
    expect(Math.abs(roll.vtAfter - 2)).toBeLessThan(1e-9);
    expect(Math.abs(roll.omegaBAfter - 2 / R)).toBeLessThan(1e-9);
    // SLIP по запросу: vt=10, ω=-10/R, vn=-2 → vc = vt - R*ω = 20, denom = 2.5*1.5*2 = 7.5, 20/7.5 = 2.67 > mu = 0.7 → SLIP.
    const slipRoll = resolveSurfaceContact(-2, 10, -10 / R, R, physics.ball.m, dry, 0.5);
    expect(slipRoll.stick).toBe(false);
  });

  it("knuckleball: активен при v≥26 и |ω|<2.5; ⟂ v; 0 при v<26 или |ω|>2.5", () => {
    const v30: Vec3 = { x: 30, y: 0, z: 0 };
    const k0 = aeroAccel(v30, { x: 0, y: 0, z: 0 }, physics.ball, physics.aero, 0, { useDrag: false, useMagnus: false });
    expect(Math.abs(k0.aKnuckle.x)).toBeLessThan(1e-9);
    const mag = Math.hypot(k0.aKnuckle.y, k0.aKnuckle.z);
    expect(Math.abs(mag - physics.aero.knuckle.force_N / physics.ball.m)).toBeLessThan(1e-9);
    // Фаза: при t=0 и t=1/(4f) направление меняется.
    const k1 = aeroAccel(v30, { x: 0, y: 0, z: 0 }, physics.ball, physics.aero, 1 / (4 * physics.aero.knuckle.freq_hz), {
      useDrag: false,
      useMagnus: false,
    });
    expect(Math.abs(k0.aKnuckle.y * k1.aKnuckle.y + k0.aKnuckle.z * k1.aKnuckle.z)).toBeLessThan(1e-6);
    // Выключено при ω ≥ omega_max и при v < v_min.
    const kSpin = aeroAccel(v30, { x: 5, y: 0, z: 0 }, physics.ball, physics.aero, 0, { useDrag: false, useMagnus: false });
    expect(Math.hypot(kSpin.aKnuckle.x, kSpin.aKnuckle.y, kSpin.aKnuckle.z)).toBe(0);
    const kSlow = aeroAccel({ x: 20, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, physics.ball, physics.aero, 0, {
      useDrag: false,
      useMagnus: false,
    });
    expect(Math.hypot(kSlow.aKnuckle.x, kSlow.aKnuckle.y, kSlow.aKnuckle.z)).toBe(0);
    // Аддитивен к Магнусу: с ω=2 (в пределах порога) aMagnus ≠ 0 и оба слагаемых присутствуют.
    const both = aeroAccel(v30, { x: 0, y: 2, z: 0 }, physics.ball, physics.aero, 0, { useDrag: false });
    const magnus = aeroAccel(v30, { x: 0, y: 2, z: 0 }, physics.ball, physics.aero, 0, { useDrag: false, useKnuckle: false });
    expect(magnus.aMagnus.z).toBeLessThan(0);
    expect(both.aMagnus.z).toBeCloseTo(magnus.aMagnus.z, 12);
    const kn = aeroAccel(v30, { x: 0, y: 2, z: 0 }, physics.ball, physics.aero, 0, { useDrag: false, useMagnus: false });
    expect(both.aKnuckle.z).toBeCloseTo(kn.aKnuckle.z, 12);
    expect(Math.hypot(both.aKnuckle.x, both.aKnuckle.y, both.aKnuckle.z)).toBeGreaterThan(1);
  });

  it("anti_tunnel_36: 1000 выстрелов 36 м/с в крестовину/штанги — 0 проглётов, 0 NaN, y ≥ R", () => {
    const hw = physics.ball.R; // только для ссылки
    void hw;
    const goalHalfWidth = 2.5;
    const goalHeight = 2.0;
    const lineX = 30;
    const postR = 0.06;
    const postZ = goalHalfWidth + postR;
    const spheres: SphereCollider[] = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        spheres.push({ center: { x: sx * lineX, y: 0, z: sz * postZ }, r: postR, static: true, surfaceId: "post" });
        spheres.push({ center: { x: sx * lineX, y: goalHeight, z: sz * postZ }, r: postR, static: true, surfaceId: "post" });
      }
    }
    // 4 сферы-стыка ворот (goal_corner_balls) продублированы в кольцевым списке? — в контракте 4 стыка:
    // здесь проверяем именно 4 стыка на перекладине: уже включены.
    const planes: PlaneCollider[] = [GROUND];
    const rng = pcg32(12345);
    let bad = 0;
    let hits = 0;
    for (let i = 0; i < 1000; i++) {
      // Целимся в сферы у +lineX (индексы 4..7 в списке spheres: сначала -lineX, потом +lineX).
      const target = spheres[4 + (i % 4)].center;
      const r1 = rng() / 4294967296;
      const r2 = rng() / 4294967296;
      const r3 = rng() / 4294967296;
      const high = target.y > 1;
      const from = {
        x: lineX - (high ? 1.6 : 2.4) - r1 * (high ? 0.6 : 0.8),
        y: high ? 0.9 + r2 * 0.4 : 1.1 + r2 * 0.5,
        z: target.z + (r3 - 0.5) * 0.5,
      };
      // Прицел: нижние сферы (y=0) — чуть выше центра, верхние — прямо в центр.
      const aim = { x: target.x, y: target.y + (high ? 0 : 0.10), z: target.z + (r3 - 0.5) * 0.12 };
      const sx = aim.x - from.x;
      const sy = aim.y - from.y;
      const sz = aim.z - from.z;
      // Баллистическая поправка: без неё нижние сферы (y=0) мяч недолетает, касаясь земли на 1–2 см раньше сферы.
      const g = physics.ball.g;
      const distXZ = Math.sqrt(sx * sx + sz * sz);
      const vh = 36;
      const tFlight = distXZ / vh;
      const vyComp = (sy + 0.5 * g * tFlight * tFlight) / tFlight;
      const v: Vec3 = { x: (sx / distXZ) * vh, y: vyComp, z: (sz / distXZ) * vh };
      let ball = makeBall(from, v);
      const env = noAero({ cfg: physics, surfaces, surfaceId: "grass_dry", planes, spheres, dt: physics.fixed_dt });
      let hit = false;
      let missed = false;
      for (let tick = 0; tick < 30; tick++) {
        const before = { x: ball.pos.x, y: ball.pos.y, z: ball.pos.z };
        const r = stepBall(ball, env);
        ball = r.ball;
        if (!Number.isFinite(ball.pos.x + ball.pos.y + ball.pos.z + ball.vel.x + ball.vel.y + ball.vel.z)) {
          bad++;
          break;
        }
        if (ball.pos.y < R - 1e-4) {
          bad++;
          break;
        }
        if (r.events.some((e) => e.kind === "sphere")) hit = true;
        // Проглёт: отрезок before→pos проходит через сферу, но события нет.
        for (const s of spheres) {
          const t = sweepSphereVsSphere(before, { x: ball.pos.x, y: ball.pos.y, z: ball.pos.z }, s.center, R + s.r);
          if (t >= 0 && t <= 1 && !r.events.some((e) => e.kind === "sphere")) missed = true;
        }
        if (hit) break;
      }
      if (missed && !hit) bad++;
      if (hit) hits++;
    }
    expect(bad).toBe(0);
    expect(hits).toBeGreaterThan(900);
  });

  it("fuzz_100k: 100k тиков в замкнутом поле без NaN и туннелирования", () => {
    const halfX = 30;
    const halfZ = 20;
    const planes: PlaneCollider[] = [
      GROUND,
      { n: { x: -1, y: 0, z: 0 }, d: -halfX, kind: "board", surfaceId: "boards_wood" },
      { n: { x: 1, y: 0, z: 0 }, d: -halfX, kind: "board", surfaceId: "boards_wood" },
      { n: { x: 0, y: 0, z: -1 }, d: -halfZ, kind: "board", surfaceId: "boards_wood" },
      { n: { x: 0, y: 0, z: 1 }, d: -halfZ, kind: "board", surfaceId: "boards_wood" },
    ];
    const env: BallEnv = {
      cfg: physics,
      surfaces,
      surfaceId: "grass_dry",
      planes,
      spheres: [],
      dt: physics.fixed_dt,
    };
    const rng = pcg32(777);
    let ball = makeBall({ x: 0, y: R, z: 0 }, { x: 24 + rng() * 10, y: 2 + rng() * 6, z: (rng() - 0.5) * 8 });
    let bad = 0;
    const vmax = physics.ball.max_speed * 1.2 + 1e-6;
    for (let t = 0; t < 100_000; t++) {
      if (ball.sleeping || len(ball.vel) < 0.5) {
        // Перевзводим мяч новым броском (случайные условия через PCG32).
        const vx = (rng() - 0.5) * 36;
        const vz = (rng() - 0.5) * 36;
        ball = makeBall(
          { x: (rng() - 0.5) * 40, y: R + 0.2, z: (rng() - 0.5) * 30 },
          { x: vx, y: 2 + rng() * 10, z: vz },
          { x: (rng() - 0.5) * 60, y: (rng() - 0.5) * 60, z: (rng() - 0.5) * 60 },
        );
      }
      const r = stepBall(ball, { ...env, tSec: t * physics.fixed_dt });
      ball = r.ball;
      const vals = [
        ball.pos.x, ball.pos.y, ball.pos.z,
        ball.vel.x, ball.vel.y, ball.vel.z,
        ball.spin.x, ball.spin.y, ball.spin.z,
      ];
      let nf = false;
      for (const v of vals) if (!Number.isFinite(v)) nf = true;
      const sp = len(ball.vel);
      if (nf || ball.pos.y < R - 1e-4 || Math.abs(ball.pos.x) > halfX + 0.5 || Math.abs(ball.pos.z) > halfZ + 0.5 || sp > vmax) {
        bad++;
        if (bad > 5) break;
      }
    }
    expect(bad).toBe(0);
  });

  it("H7 slide_to_roll: полая сфера I=2/3 → v' = 3/5·v0 (НЕ 5/7), инвариант v_c'=0", () => {
    const dry = surfaceOf(surfaces, "grass_dry");
    const m = physics.ball.m;
    // Канон-контакт: сильный отскок |v_n|=6 → stick с первого импульса: v_t' = 0.6*10 = 6.0 = 3/5·v0.
    const r = resolveSurfaceContact(-6, 10, 0, R, m, dry, 0.6);
    expect(r.stick).toBe(true);
    expect(Math.abs(r.vtAfter - 6.0)).toBeLessThan(0.012); // 3/5·10, допуск 2%
    expect(Math.abs(r.vtAfter - (5 / 7) * 10)).toBeGreaterThan(0.5); // НЕ 5/7 (значение сплошного шара)
    expect(Math.abs(r.vtAfter - R * r.omegaBAfter)).toBeLessThan(1e-9); // проверка v_c' = 0
    // Канон-пример §3.3: backspin 50 (v_t=8) → stick: 7.0 / 63.6.
    const r2 = resolveSurfaceContact(-6, 8, 50, R, m, dry, 0.6);
    expect(r2.stick).toBe(true);
    expect(Math.abs(r2.vtAfter - 7.0)).toBeLessThan(0.01);
    expect(Math.abs(r2.omegaBAfter - 63.6)).toBeLessThan(0.05);
    expect(Math.abs(r2.vtAfter - R * r2.omegaBAfter)).toBeLessThan(1e-9);
  });

  it("H7 magnus_magnitude: v=28, ω=30z → |a_L| ≈ 8.1 м/с² (golden, k_aero=0.053)", () => {
    const a = aeroAccel({ x: 28, y: 0, z: 0 }, { x: 0, y: 0, z: 30 }, physics.ball, physics.aero, 0, {
      useDrag: false,
      useKnuckle: false,
    });
    const sp = (R * 30) / 28; // 0.1179
    const cl = Math.min(1.15 * Math.pow(sp, 0.83), 0.42); // ≈0.195
    const expected = physics.ball.k_aero * cl * 28 * 28; // ≈8.10 м/с²
    const mag = Math.sqrt(a.aMagnus.x * a.aMagnus.x + a.aMagnus.y * a.aMagnus.y + a.aMagnus.z * a.aMagnus.z);
    expect(Math.abs(mag - expected)).toBeLessThan(1e-9);
    expect(mag).toBeGreaterThan(7.9); // golden-окно H7 (старые0.8–1.0 м от k=0.015 — отклонены)
    expect(mag).toBeLessThan(8.3);
    expect(Math.abs(Math.abs(a.aMagnus.y) - expected)).toBeLessThan(1e-12); // ось ω×v = z×x = y
    expect(expected).toBeGreaterThan(4 * 1.96); // в4+ раза больше старого a_L≈1.96
  });

  it("H7 knuckle_calibration: отклонение ≤0.35 м на20 м при f=2.0 Гц (config-канон)", () => {
    const kn = physics.aero.knuckle;
    expect(kn.freq_hz).toBeGreaterThanOrEqual(1); // H7: частота зафиксирована (канон2.0, не0.3)
    expect(kn.enabled).toBe(true);
    const v = { x: 28, y: 0, z: 0 };
    const w = { x: 0, y: 0, z: 0 };
    const flightT = 20 / 28; // 20 м при v=28
    const n = 720;
    const dt = flightT / n;
    let py = 0;
    let pz = 0;
    let vy = 0;
    let vz = 0;
    let t = 0;
    for (let i = 0; i < n; i++) {
      const a = aeroAccel(v, w, physics.ball, physics.aero, t, { useDrag: false, useMagnus: false });
      vy += a.aKnuckle.y * dt;
      vz += a.aKnuckle.z * dt;
      py += vy * dt;
      pz += vz * dt;
      t += dt;
    }
    const lateral = Math.sqrt(py * py + pz * pz);
    expect(lateral).toBeLessThanOrEqual(0.35); // калибровочный тест из §3.8
    expect(lateral).toBeGreaterThan(0.001); // ненулевое: knuckle реально активен
  });
});

function len(v: Vec3): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}
