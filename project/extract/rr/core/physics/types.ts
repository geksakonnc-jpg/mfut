// core/physics/types.ts — типы физики мяча (M03). Чистый TS, без движков/DOM.
import type { Vec3 } from "../math/vec3";
import type { Rng } from "../math/rng";
import type { PlaneCollider, SphereCollider, SurfacesConfig } from "../config/types";
import type { PhysicsConfig } from "../config/types";

export type { PlaneCollider, SphereCollider };

/** Состояние мяча на тике (60 Гц). Y-up; X — длина поля, Z — ширина. */
export interface BallState {
  pos: Vec3;
  vel: Vec3;
  spin: Vec3; // рад/с
  sleeping: boolean;
  sleepTicks: number;
}

/** Описание контакта мяча с поверхностью/объектом (для событий и тестов). */
export interface BallHit {
  kind: "ground" | "board" | "sphere" | "post";
  pos: Vec3;
  normal: Vec3;
  speedBefore: number;
  speedAfter: number;
  /** Идентификатор поверхности, если применимо. */
  surfaceId?: string;
}

/** Окружение шага мяча. Все числа — из cfg/surfaces (никаких магических констант). */
export interface BallEnv {
  cfg: PhysicsConfig;
  surfaces: SurfacesConfig;
  surfaceId: string;
  /** Плоскости: dot(pos, n) >= d; n — нормаль внутрь допустимой области. */
  planes?: PlaneCollider[];
  spheres?: SphereCollider[];
  dt: number;
  rng?: Rng;
  /** ball_presets: futsal_low_bounce = 0.7. */
  e5Mult?: number;
  knuckleEnabled?: boolean;
  useDrag?: boolean;
  useMagnus?: boolean;
  useKnuckle?: boolean;
  gravity?: number;
  /** Накопительное время для фазы knuckle (по умолчанию 0). */
  tSec?: number;
  /** Переопределить R (preset ball: futsal 0.1). */
  ballRadius?: number;
}

export interface StepResult {
  ball: BallState;
  events: BallHit[];
  interrupted: boolean;
}

/** Вектор ускорения аэродинамики (для unit-тестов). */
export interface AeroAccel {
  aDrag: Vec3;
  aMagnus: Vec3;
  aKnuckle: Vec3;
}
