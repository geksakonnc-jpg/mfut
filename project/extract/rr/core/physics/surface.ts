import { objectKeys } from "../../shared/luau";
// core/physics/surface.ts — отскок от поверхностей, Stick/Slip (Mencke/Cross), качение.
// Канон: mutangol_mvp_controls_plan.md §3.3; config/surfaces.json.
import type { SurfaceConfig, SurfacesConfig } from "../config/types";

/** e(v) = clamp(e5*e5Mult*(1 - e_c*max(0, v-5)), e_min, e5*e5Mult). */
export function eSurface(vAbs: number, surf: SurfaceConfig, eMin: number, e5Mult: number): number {
  const e5 = surf.e5 * e5Mult;
  const raw = e5 * (1 - surf.e_c * math.max(0, vAbs - 5));
  const lo = eMin < e5 ? eMin : e5;
  return raw < lo ? lo : raw > e5 ? e5 : raw;
}

/** Результат тангенциального отклика на контакт с плоскостью (нормаль n внутрь). */
export interface SurfaceContactResult {
  /** Новая нормальная скорость (вдоль n, уже отброшенная: >= 0). */
  vnAfter: number;
  /** Новая тангенциальная скорость (скаляр вдоль t̂; может быть < 0 — отскок назад). */
  vtAfter: number;
  /** Новая продольная проекция спина (вокруг b = n × t̂; backspin > 0). */
  omegaBAfter: number;
  /** true, если сцепление (stick), иначе скольжение (slip). */
  stick: boolean;
  /** Нормальный импульс J_n = m*(1+e)*|v_n| (Н·с). */
  jn: number;
  /** e_n, использованный при отскоке. */
  e: number;
}

/**
 * Тангенциальный отклик (n — нормаль внутрь, vn = v·n (сближение < 0), vt — |v_t| >= 0,
 * omegaB — спин вокруг b = n × t̂, backspin > 0; vc = vt - R*omegaB).
 * STICK (числовой пример канона: 7.0 / 63.6): vt' = 0.6*vt + 0.4*R*omegaB; omegaB' = 0.6*vt/R + 0.4*omegaB.
 * SLIP (Coulomb): vt' = vt - mu*(1+e)*|vn|*s; omegaB' = omegaB + 3*mu*(1+e)*|vn|*s/(2R), s = sign(vc).
 * Примечание: пример SLIP «10.9» из канона по этим формулам не воспроизводится (см. тест).
 */
export function resolveSurfaceContact(
  vn: number,
  vt: number,
  omegaB: number,
  R: number,
  m: number,
  surf: SurfaceConfig,
  e: number,
): SurfaceContactResult {
  const vnAbs = math.abs(vn);
  const jn = m * (1 + e) * vnAbs;
  const vc = vt - R * omegaB;
  const denom = 2.5 * (1 + e) * vnAbs;
  const stickCond = vnAbs > 1e-9 ? surf.mu >= math.abs(vc) / denom : true;
  if (stickCond) {
    const vtAfter = 0.6 * vt + 0.4 * R * omegaB;
    const omegaAfter = (0.6 * vt) / R + 0.4 * omegaB;
    return { vnAfter: e * vnAbs, vtAfter, omegaBAfter: omegaAfter, stick: true, jn, e };
  }
  const s = vc > 0 ? 1 : vc < 0 ? -1 : 0;
  const dv = surf.mu * (1 + e) * vnAbs * s;
  const vtAfter = vt - dv;
  const omegaAfter = omegaB + (3.0 * dv) / (2 * R);
  return { vnAfter: e * vnAbs, vtAfter, omegaBAfter: omegaAfter, stick: false, jn, e };
}

/** Получить поверхность по id; fallback — первая из surfaces.json. */
export function surfaceOf(surfaces: SurfacesConfig, surfaceId: string): SurfaceConfig {
  const s = surfaces.surfaces[surfaceId];
  if (s) return s;
  const keys = objectKeys(surfaces.surfaces);
  const first = keys.size() > 0 ? surfaces.surfaces[keys[0]] : undefined;
  if (first) return first;
  return { e5: 0.6, e_c: 0.01, mu: 0.5, mu_r: 0.08, a_roll: 0.8 };
}
