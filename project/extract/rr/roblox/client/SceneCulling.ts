// roblox/client/SceneCulling.ts — чистый view-frustum culling + дистанционный LOD (H10.6).
// Пороги дальности/LOD приходят из EffectiveQualityBudget (токены), не хардкодятся.
// Кросс-платформенный модуль (Node/Vitest + roblox-ts): без Roblox-сервисов и типов движка.

import type { Vec3 } from "../../shared/contracts";

export type LodTier = "near" | "far";

export interface ViewCamera {
  readonly pos: Vec3;
  readonly forward: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly fovDeg: number;
  readonly aspect: number;
}

export interface CullResult {
  readonly distanceM: number;
  readonly inFrustum: boolean;
  readonly visible: boolean;
  readonly lod: LodTier;
}

export function subVec(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function dotVec(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function lenVec(a: Vec3): number {
  return math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
}

export function crossVec(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function normalizeVec(v: Vec3): Vec3 {
  const l = lenVec(v);
  if (l <= 0) return { x: 0, y: 0, z: 0 };
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

/** Камера из позиции/точки взгляда (для чистых тестов и fallback). */
export function buildViewCamera(pos: Vec3, lookAt: Vec3, fovDeg: number, aspect: number): ViewCamera {
  const forward = normalizeVec(subVec(lookAt, pos));
  let right = normalizeVec(crossVec(forward, { x: 0, y: 1, z: 0 }));
  if (lenVec(right) <= 0) {
    right = normalizeVec(crossVec(forward, { x: 1, y: 0, z: 0 }));
  }
  const up = normalizeVec(crossVec(right, forward));
  return { pos, forward, right, up, fovDeg, aspect };
}

/** Камера из базиса Roblox CFrame (LookVector/RightVector/UpVector). */
export function makeViewCamera(
  pos: Vec3,
  forward: Vec3,
  right: Vec3,
  up: Vec3,
  fovDeg: number,
  aspect: number,
): ViewCamera {
  return {
    pos,
    forward: normalizeVec(forward),
    right: normalizeVec(right),
    up: normalizeVec(up),
    fovDeg,
    aspect,
  };
}

export function isPointInFrustum(point: Vec3, camera: ViewCamera, radiusM: number = 0): boolean {
  const delta = subVec(point, camera.pos);
  const depth = dotVec(delta, camera.forward);
  if (depth < 0) return false;
  const tanHalf = math.tan(math.rad(camera.fovDeg) * 0.5);
  if (!(tanHalf > 0)) return false;
  const halfH = depth * tanHalf + radiusM;
  const halfW = halfH * camera.aspect;
  const x = math.abs(dotVec(delta, camera.right));
  const y = math.abs(dotVec(delta, camera.up));
  return x <= halfW && y <= halfH;
}

/**
 * Решение по объекту сцены: дистанция ≤ drawDistanceM, точка в пирамиде видимости,
 * LOD "far" при дистанции ≥ lodDistanceM.
 */
export function evaluateCull(
  point: Vec3,
  camera: ViewCamera,
  drawDistanceM: number,
  lodDistanceM: number,
  radiusM: number = 0,
): CullResult {
  const delta = subVec(point, camera.pos);
  const distanceM = lenVec(delta);
  const inRange = distanceM <= drawDistanceM;
  const inFrustum = inRange ? isPointInFrustum(point, camera, radiusM) : false;
  const lod: LodTier = distanceM >= lodDistanceM ? "far" : "near";
  return {
    distanceM,
    inFrustum,
    visible: inRange && inFrustum,
    lod,
  };
}
