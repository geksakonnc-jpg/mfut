// core/match/geometry.ts — M09-инвентарь (RULES_AUDIT §2): позиции угловых флажков.
// Физика не нужна (маркеры); визуал-ассет — Roblox-клиент по этим координатам.

import type { FieldConfig } from "../config/types";

/** Позиции угловых флажков: 4 угла поля (±half_x, ±half_z); поле corner_flags=false → пусто.
 *  Опциональные флажки средней линии (≥1 м за боковой) — не входят (IFAB: опция). */
export function cornerFlagPositions(field: FieldConfig): Array<{ x: number; z: number }> {
  if (field.corner_flags !== true) return [];
  return [
    { x: field.half_x, z: field.half_z },
    { x: field.half_x, z: -field.half_z },
    { x: -field.half_x, z: field.half_z },
    { x: -field.half_x, z: -field.half_z },
  ];
}
