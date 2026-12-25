// studio/aimPreview.ts — M10-шаг2: aim-preview (DoD M10: «изменение grass_wet.mu или curve в UI
// мгновенно перестраивает траекторию тестового удара в окне предпросмотра без перезапуска»).
// Тестовый удар — golden-условия m03: 28 м/с, elevation 10° (physics.golden.shot_28ms_10deg).
// Только чтение config/*.json + core/physics/stepBall; никакого DOM (рисует client/ui/AimPreview).
import physicsJson from "../config/physics.json";
import surfacesJson from "../config/surfaces.json";
import matchJson from "../config/match.json";
import type { PhysicsConfig, SurfacesConfig } from "../core/config/types";
import { makeBall, stepBall } from "../core/physics/stepBall";
import type { BallEnv, BallState } from "../core/physics/types";

type JsonObject = Record<string, unknown>;

const PHYSICS = physicsJson as unknown as PhysicsConfig;
const SURFACES = surfacesJson as unknown as SurfacesConfig;
const MATCH = matchJson as unknown as JsonObject;

const DEG = Math.PI / 180;
/** Сколько тиков максимум симулируем (4 с при fixed_dt). */
const MAX_TICKS = 240;

export interface AimShotPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface AimShotTrajectory {
  readonly points: readonly AimShotPoint[];
  /** Поверхность, с которой считали (overrides["field.surface"] или grass_dry). */
  readonly surfaceId: string;
  readonly ticks: number;
  readonly landed: boolean;
  /** Дальность по X от точки удара до касания земли, м. */
  readonly rangeX: number;
  /** Пик высоты, м. */
  readonly peakY: number;
}

function numberOr(base: number, override: string | undefined): number {
  if (override === undefined) return base;
  const n = Number(override);
  return Number.isFinite(n) ? n : base;
}

/** Поверхность из overrides: ключ `field.surface` должен быть в surfaces.json (enum в StudioApp). */
function surfaceIdFor(overrides: Readonly<Record<string, string>>): string {
  const v = overrides["field.surface"];
  if (v !== undefined && SURFACES.surfaces[v] !== undefined) return v;
  return "grass_dry";
}

/**
 * Траектория тестового удара по текущим overrides (Gate M10 — пересчёт на каждый вызов).
 * Старт: своя половина (−length/4), удар к +X (чужие ворота); e5Mult — из weather.e5_mult;
 * поверхность (mu/e5/трение) — из field.surface. Возвращает точки до первого касания (MAX_TICKS).
 */
export function computeShotTrajectory(
  overrides: Readonly<Record<string, string>>,
): AimShotTrajectory {
  const field = MATCH["field"] as JsonObject;
  const length = numberOr(field["length"] as number, overrides["field.length"]);
  const surfaceId = surfaceIdFor(overrides);
  const e5Mult = numberOr(1, overrides["weather.e5_mult"]);

  const g = PHYSICS.golden.shot_28ms_10deg;
  const R = PHYSICS.ball.R;
  const startX = -length / 4;
  let ball: BallState = makeBall(
    { x: startX, y: R, z: 0 },
    { x: g.v0 * Math.cos(g.angle_deg * DEG), y: g.v0 * Math.sin(g.angle_deg * DEG), z: 0 },
  );
  const env: BallEnv = {
    cfg: PHYSICS,
    surfaces: SURFACES,
    surfaceId,
    planes: [{ n: { x: 0, y: 1, z: 0 }, d: 0, kind: "ground", surfaceId }],
    spheres: [],
    dt: PHYSICS.fixed_dt,
    e5Mult,
  };

  const points: AimShotPoint[] = [{ x: ball.pos.x, y: ball.pos.y, z: ball.pos.z }];
  let landed = false;
  let ticks = 0;
  let peakY = ball.pos.y;
  for (let tick = 1; tick <= MAX_TICKS; tick++) {
    const r = stepBall(ball, { ...env, tSec: (tick - 1) * PHYSICS.fixed_dt });
    ball = r.ball;
    if (ball.pos.y > peakY) peakY = ball.pos.y;
    points.push({ x: ball.pos.x, y: ball.pos.y, z: ball.pos.z });
    ticks = tick;
    const ground = r.events.find((e) => e.kind === "ground");
    // Первое касание после старта (не на тике 0): landing.
    if (tick > 4 && (ground !== undefined || ball.pos.y <= R + 1e-6)) {
      landed = true;
      break;
    }
    if (ball.sleeping) {
      landed = true;
      break;
    }
  }
  const last = points[points.length - 1] as AimShotPoint;
  return {
    points,
    surfaceId,
    ticks,
    landed,
    rangeX: Math.abs(last.x - startX),
    peakY,
  };
}
