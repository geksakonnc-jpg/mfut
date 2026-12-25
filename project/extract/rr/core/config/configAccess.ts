import { isArray } from "../../shared/luau";
// core/config/configAccess.ts — чистые безопасные геттеры для "сырых" секций конфига (player.assist_pass,
// player.shot_assist, controls.*). Без IO, без движков; числа берутся ТОЛЬКО из cfg (никаких копий констант).
import type { ImmutableConfig } from "./types";

/** Вложенный объект или undefined. */
export function cfgObject(v: unknown): Record<string, unknown> | undefined {
  return typeIs(v, "table") ? (v as Record<string, unknown>) : undefined;
}

/** Конечное число из unknown; undefined, если не число. */
export function cfgNumber(v: unknown): number | undefined {
  return typeIs(v, "number") && math.isfinite(v) ? v : undefined;
}

/** Строка из unknown; undefined, если не строка. */
export function cfgString(v: unknown): string | undefined {
  return typeIs(v, "string") ? v : undefined;
}

/** Массив чисел из unknown (только конечные элементы). */
export function cfgNumberArray(v: unknown): number[] {
  const out: number[] = [];
  if (!isArray(v)) return out;
  for (const x of v) {
    const n = cfgNumber(x);
    if (n !== undefined) out.push(n);
  }
  return out;
}

/** Ключ по имени в Record<string, unknown>. */
export function cfgChild(obj: Record<string, unknown> | undefined, key: string): Record<string, unknown> | undefined {
  return obj ? cfgObject(obj[key]) : undefined;
}

/** Поле объекта с дефолтом-ошибкой: если конфиг неполон — RangeError (лучше упасть, чем взять магическое число). */
export function cfgRequireNumber(obj: Record<string, unknown> | undefined, key: string, where: string): number {
  const n = cfgNumber(obj ? obj[key] : undefined);
  if (n === undefined) error("cfg: отсутствует числовой ключ " + where + "." + key);
  return n;
}

/** Секция конфига как Record (например cfg.controls / cfg.player). */
export function cfgSection(cfg: ImmutableConfig, key: "controls" | "player" | "match" | "gameplay"): Record<string, unknown> {
  return (cfg[key] as unknown as Record<string, unknown>) ?? {};
}

/** Точечный поиск ключа по пути "a.b.c" в сыром объекте конфига. */
export function cfgLookup(raw: unknown, path: string): unknown {
  let cur: unknown = raw;
  const parts = string.split(path, ".");
  for (const part of parts) {
    const o = cfgObject(cur);
    if (!o) return undefined;
    cur = o[part];
  }
  return cur;
}
