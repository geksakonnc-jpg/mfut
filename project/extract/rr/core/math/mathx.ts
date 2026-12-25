// core/math/mathx.ts — чистые скалярные хелперы (без движков/DOM). Детерминированы.
/** Ограничение x в [a, b] (без NaN-защиты: NaN пробрасывается намеренно, чтобы ловить ошибки). */
export function clamp(x: number, a: number, b: number): number {
  return x < a ? a : x > b ? b : x;
}

/** clamp01(x) = clamp(x, 0, 1). */
export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/** Линейная интерполяция a + (b - a) * t (t не клампится). */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Градусы → радианы. */
export function degToRad(deg: number): number {
  return (deg * math.pi) / 180;
}

/** Радианы → градусы. */
export function radToDeg(rad: number): number {
  return (rad * 180) / math.pi;
}

/** Знак числа: -1, 0 или +1. */
export function sign(x: number): number {
  return x > 0 ? 1 : x < 0 ? -1 : 0;
}

/** Знак, где 0 трактуется как +1 (удобно для направлений/осей). */
export function sign01(x: number): number {
  return x < 0 ? -1 : 1;
}

/** Плавная ступень Эрмита: t0=0, t1=1, производная 0 на концах; t клампится в [0, 1]. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Сравнение с допуском: |a - b| <= eps. */
export function approx(a: number, b: number, eps: number): boolean {
  return math.abs(a - b) <= eps;
}
