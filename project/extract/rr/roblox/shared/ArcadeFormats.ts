// roblox/shared/ArcadeFormats.ts — чистые описания форматов/режимов Roblox Arcade (3v3, 5v5; A/C)
// и геометрия поля из config/*.json. Без Roblox-глобалей (Node/Vitest + roblox-ts).

import type { ImmutableConfig } from "../../core/config/types";
import { resolveFormat } from "../../core/config/ConfigLoader";
import { imul32 } from "../../shared/luau";
import { ARCADE_MATCH_SLOTS_3V3, ARCADE_MATCH_SLOTS_5V5, U32_MOD } from "./init.shared";

export type ArcadeFormatId = "3v3" | "5v5";

/** Режимы демо: A — 1 человек + AI-партнёры против ботов; C — все боты (наблюдатели). */
export type ArcadeGameMode = "A" | "C";

export interface ArcadeFormatDef {
  readonly id: ArcadeFormatId;
  readonly label: string;
  /** Id слотов: команда 0 — 1..N, команда 1 — 101..100+N. */
  readonly slotIds: readonly number[];
  readonly slotTeams: readonly number[];
  readonly teamSize: number;
  readonly matchSlots: number;
}

/** 3v3: 8 слотов (4+4: GK + 3 полевых на команду). */
export const ARCADE_FORMAT_3V3: ArcadeFormatDef = {
  id: "3v3",
  label: "3v3",
  slotIds: [1, 2, 3, 4, 101, 102, 103, 104],
  slotTeams: [0, 0, 0, 0, 1, 1, 1, 1],
  teamSize: 4,
  matchSlots: ARCADE_MATCH_SLOTS_3V3,
};

/** 5v5: 12 слотов (6+6: GK + 5 полевых на команду). */
export const ARCADE_FORMAT_5V5: ArcadeFormatDef = {
  id: "5v5",
  label: "5v5",
  slotIds: [1, 2, 3, 4, 5, 6, 101, 102, 103, 104, 105, 106],
  slotTeams: [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1],
  teamSize: 6,
  matchSlots: ARCADE_MATCH_SLOTS_5V5,
};

export const ARCADE_FORMATS: Record<ArcadeFormatId, ArcadeFormatDef> = {
  "3v3": ARCADE_FORMAT_3V3,
  "5v5": ARCADE_FORMAT_5V5,
};

/** Удаление пробельных ASCII-символов по краям (без JS String.prototype.trim). */
function trimAscii(s: string): string {
  const len = s.size();
  let a = 1;
  let b = len;
  while (a <= b) {
    const bytes = string.byte(s, a);
    const c = bytes[0] !== undefined ? (bytes[0] as number) : 0;
    if (c > 32) break;
    a += 1;
  }
  while (b >= a) {
    const bytes = string.byte(s, b);
    const c = bytes[0] !== undefined ? (bytes[0] as number) : 0;
    if (c > 32) break;
    b -= 1;
  }
  if (a > b) return "";
  return string.sub(s, a, b);
}

/** Нормализация id формата: неизвестное значение → 3v3. */
export function normalizeArcadeFormatId(raw: unknown): ArcadeFormatId {
  if (type(raw) === "string") {
    const s = string.lower(trimAscii(raw as string));
    if (s === "5v5") return "5v5";
  }
  return "3v3";
}

export function resolveArcadeFormat(formatId?: string): ArcadeFormatDef {
  const id = normalizeArcadeFormatId(formatId);
  return ARCADE_FORMATS[id];
}

/** Нормализация режима: "A" | "C"; неизвестное/пустое → "A". */
export function normalizeArcadeGameMode(raw: unknown): ArcadeGameMode {
  if (type(raw) === "string") {
    const s = string.upper(trimAscii(raw as string));
    if (s === "C") return "C";
  }
  return "A";
}

/** Следующий сид матча (LCG, детерминированный; новый на каждый матч/рематч). */
export function nextMatchSeed(prevSeed: number): number {
  const base = math.isfinite(prevSeed) ? math.floor(prevSeed) : 0;
  let nextSeed = (imul32(base, 1664525) + 1013904223) % U32_MOD;
  if (nextSeed < 0) nextSeed += U32_MOD;
  if (nextSeed === 0) nextSeed = 1;
  return nextSeed;
}

/** Геометрия поля/ворот для клиентских авто-правил (из конфига формата). */
export interface ArcadeFieldGeometry {
  readonly formatId: ArcadeFormatId;
  readonly halfX: number;
  readonly halfZ: number;
  /** Линия ворот = край поля по X (для 3v3 30, для 5v5 37.5). */
  readonly goalLineX: number;
  readonly goalHalfWidth: number;
  readonly goalHeight: number;
}

/**
 * Геометрия поля для формата из config/match.json через resolveFormat.
 * base goal.line_x в конфиге задан под 3v3 (30) и не масштабируется resolveFormat,
 * поэтому линия ворот берётся из half_x поля формата (MatchSim считает голы по halfX).
 */
export function geometryForFormat(cfg: ImmutableConfig, formatId?: string): ArcadeFieldGeometry {
  const id = normalizeArcadeFormatId(formatId);
  const rf = resolveFormat(cfg, id);
  if (rf === undefined) {
    const field = cfg.match.field;
    const goal = cfg.match.goal;
    return {
      formatId: id,
      halfX: field.half_x,
      halfZ: field.half_z,
      goalLineX: field.half_x,
      goalHalfWidth: goal.half_width,
      goalHeight: goal.height,
    };
  }
  return {
    formatId: id,
    halfX: rf.field.half_x,
    halfZ: rf.field.half_z,
    goalLineX: rf.field.half_x,
    goalHalfWidth: rf.goal.half_width,
    goalHeight: rf.goal.height,
  };
}
