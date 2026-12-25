// studio/StudioApp.ts — M10-шаг1: обвязка StudioUI (состояние родителя, без React/хуков).
// Слой 5 по app_plan: валидация значений через schema_meta (без новых config-файлов — H8),
// применение StudioFieldChange → overrides, live-apply параметров в PolygonScene
// (Gate M10: «ползунок мгновенно меняет траекторию» — options пересчитываются на каждый state).
import matchJson from "../config/match.json";
import surfacesJson from "../config/surfaces.json";
import stadiumsJson from "../config/stadiums.json";
import physicsJson from "../config/physics.json";
import schemaMetaJson from "../config/schema_meta.json";

type JsonObject = Record<string, unknown>;

const MATCH = matchJson as unknown as JsonObject;
const SURFACES = surfacesJson as unknown as { surfaces: JsonObject };
const STADIUMS = stadiumsJson as unknown as { presets: JsonObject };
const PHYSICS = physicsJson as unknown as JsonObject;
const SCHEMA = schemaMetaJson as unknown as { fields: JsonObject };

interface FieldSchema {
  readonly range?: number[];
  readonly safe?: number[] | null;
  readonly warn?: string;
  readonly unit?: string;
}

/** Структурный аналог StudioFieldChange из client/ui/StudioUI.tsx (без импорта React-модуля). */
export interface StudioChangeLike {
  readonly moduleId: string;
  readonly key: string;
  readonly value: string;
}

export interface StudioAppState {
  /** Редактируемые значения поверх config/*.json: ключ — `${moduleId}.${key}`. */
  readonly overrides: Readonly<Record<string, string>>;
  readonly activeModuleId: string;
  /** Активный формат матча (match.formats: 3v3/5v5/11v11). */
  readonly activeFormatId: string;
}

export interface StudioValidation {
  readonly ok: boolean;
  readonly error?: string;
}

const STUDIO_MODULES: readonly string[] = ["field", "rules", "players", "weather", "polygon"];

/** Маппинг ключей StudioUI → пути schema_meta.fields (H8: schema_meta уже существует). */
const SCHEMA_PATHS: Readonly<Record<string, string>> = {
  "field.length": "match.field.length",
  "field.width": "match.field.width",
  "field.penalty_depth": "match.penalty_box.depth",
  "rules.restart_timeout": "match.rule_set.restart_timeout_sec",
  "rules.half_time": "match.half_time_s",
  "rules.gk_backpass": "match.rule_set.gk_backpass_limit",
  "rules.accumulated_fouls": "match.rule_set.accumulated_fouls_limit",
};

/** Булевы-ключи StudioUI → пути match.rule_set (чекбоксы rule_set, M10-шаг2). */
const BOOL_PATHS: Readonly<Record<string, string>> = {
  "rules.offside": "match.rule_set.offside_enabled",
  "rules.gk_catch_backpass": "match.rule_set.gk_can_catch_backpass",
  "rules.turnover_on_timeout": "match.rule_set.turnover_on_timeout",
  "rules.forbid_slide": "match.rule_set.forbid_slide_tackles",
  "rules.auto_forbid_slide": "match.rule_set.auto_forbid_slide_on_hard",
  "rules.free_kick_wall": "match.rule_set.free_kick_wall_allowed",
  "rules.allow_draws": "match.rule_set.allow_draws",
};

/** Все bool-ключи StudioUI — порядок чекбоксов в rules-модуле (M10-шаг2). */
export const RULE_BOOL_KEYS: readonly string[] = [
  "offside",
  "gk_catch_backpass",
  "turnover_on_timeout",
  "forbid_slide",
  "auto_forbid_slide",
  "free_kick_wall",
  "allow_draws",
];

/** Уникальные значения board_over_top_rule из всех rule_set_presets. */
function boardOverTopValues(): readonly string[] {
  const presets = MATCH["rule_set_presets"] as JsonObject | undefined;
  if (presets === undefined) return [];
  const out: string[] = [];
  for (const id of Object.keys(presets)) {
    const p = presets[id] as JsonObject;
    const v = p["board_over_top_rule"];
    if (typeof v === "string" && out.indexOf(v) < 0) out.push(v);
  }
  return out;
}

/** Enum-ключи StudioUI → списки допустимых значений из config. */
function enumOptions(): Readonly<Record<string, readonly string[]>> {
  const presets = MATCH["rule_set_presets"];
  const ai = MATCH["ai"] as JsonObject | undefined;
  const diffs = ai !== undefined ? (ai["difficulty_presets"] as JsonObject | undefined) : undefined;
  return {
    "field.surface": Object.keys(SURFACES.surfaces),
    "field.stadium": Object.keys(STADIUMS.presets),
    "rules.rule_preset": presets !== undefined ? Object.keys(presets as JsonObject) : [],
    "rules.difficulty": diffs !== undefined ? Object.keys(diffs) : [],
    "rules.board_over_top": boardOverTopValues(),
  };
}

export function createStudioApp(activeModuleId?: string): StudioAppState {
  const mod =
    activeModuleId !== undefined && STUDIO_MODULES.indexOf(activeModuleId) >= 0
      ? activeModuleId
      : "field";
  return { overrides: {}, activeModuleId: mod, activeFormatId: "3v3" };
}

/**
 * M10-шаг2: выбор формата → override field.length/width из match.formats (единый источник).
 * Неверный формат → validation без изменения state; выбранный формат — в activeFormatId.
 */
export function selectFormat(
  state: StudioAppState,
  formatId: string,
): { readonly state: StudioAppState; readonly validation: StudioValidation } {
  const formats = MATCH["formats"] as JsonObject | undefined;
  const f = formats !== undefined ? (formats[formatId] as JsonObject | undefined) : undefined;
  if (f === undefined) {
    const known = formats !== undefined ? Object.keys(formats).join(", ") : "";
    return {
      state,
      validation: { ok: false, error: `формат «${formatId}» не найден (есть: ${known})` },
    };
  }
  const size = f["field"] as number[];
  const overrides: Record<string, string> = { ...state.overrides };
  overrides["field.length"] = String(size[0]);
  overrides["field.width"] = String(size[1]);
  return {
    state: { ...state, overrides, activeFormatId: formatId },
    validation: { ok: true },
  };
}

function schemaFor(key: string): FieldSchema | undefined {
  const path = SCHEMA_PATHS[key];
  if (path === undefined) return undefined;
  return SCHEMA.fields[path] as FieldSchema | undefined;
}

/**
 * Валидация одного override-значения (schema_meta: range/safe, bool, enum).
 * Ключи без schema-правил (players/weather-поля) проходят как есть — правил нет, не выдумываем.
 */
export function validateOverride(key: string, value: string): StudioValidation {
  const v = value.trim();
  if (v === "") return { ok: false, error: `${key}: пустое значение` };

  const boolPath = BOOL_PATHS[key];
  if (boolPath !== undefined) {
    if (v !== "true" && v !== "false") {
      return { ok: false, error: `${key}: ожидается true/false, получено «${v}»` };
    }
    return { ok: true };
  }

  const opts = enumOptions()[key];
  if (opts !== undefined) {
    if (opts.indexOf(v) < 0) {
      return { ok: false, error: `${key}: «${v}» не из списка [${opts.join(", ")}]` };
    }
    return { ok: true };
  }

  const schema = schemaFor(key);
  if (schema !== undefined) {
    const n = Number(v);
    if (!Number.isFinite(n)) return { ok: false, error: `${key}: «${v}» не число` };
    const range = schema.range ?? schema.safe;
    if (range !== undefined && range !== null && range.length >= 2) {
      const lo = range[0] as number;
      const hi = range[1] as number;
      if (n < lo || n > hi) {
        const warn = schema.warn !== undefined && schema.warn !== "" ? ` — ${schema.warn}` : "";
        return { ok: false, error: `${key}: ${n} вне диапазона [${lo}, ${hi}]${warn}` };
      }
    }
    return { ok: true };
  }

  // Без schema-правила — значение проходит (не валидируем то, чего нет в каноне).
  return { ok: true };
}

/** Обработчик onChange StudioUI: immutable-применение при успешной валидации. */
export function applyFieldChange(
  state: StudioAppState,
  change: StudioChangeLike,
): { readonly state: StudioAppState; readonly validation: StudioValidation } {
  const key = `${change.moduleId}.${change.key}`;
  const validation = validateOverride(key, change.value);
  if (!validation.ok) return { state, validation };
  const overrides: Record<string, string> = { ...state.overrides };
  overrides[key] = change.value.trim();
  return { state: { ...state, overrides }, validation };
}

export function selectModule(state: StudioAppState, moduleId: string): StudioAppState {
  if (STUDIO_MODULES.indexOf(moduleId) < 0 || state.activeModuleId === moduleId) return state;
  return { ...state, activeModuleId: moduleId };
}

export interface StudioPolygonOptions {
  readonly fieldHalfX: number;
  readonly fieldHalfZ: number;
  readonly goalHalfWidth: number;
  readonly goalHeight: number;
  readonly penaltyBoxDepth: number;
  readonly penaltyBoxHalfWidth: number;
  readonly centerCircleRadius: number;
  readonly ballRadius: number;
}

function numberOr(base: number, override: string | undefined): number {
  if (override === undefined) return base;
  const n = Number(override);
  return Number.isFinite(n) ? n : base;
}

/**
 * Live-apply: overrides поверх config → опции PolygonScene (Gate M10: слайдер/поле
 * меняет состояние → опции пересчитываются немедленно, сцена читает их на следующий кадр).
 */
export function polygonOptionsFor(state: StudioAppState): StudioPolygonOptions {
  const field = MATCH["field"] as JsonObject;
  const goal = MATCH["goal"] as JsonObject;
  const penalty = MATCH["penalty_box"] as JsonObject;
  const physicsBall = PHYSICS["ball"] as JsonObject;
  const length = numberOr(field["length"] as number, state.overrides["field.length"]);
  const width = numberOr(field["width"] as number, state.overrides["field.width"]);
  const penDepth = numberOr(
    penalty["depth"] as number,
    state.overrides["field.penalty_depth"],
  );
  return {
    fieldHalfX: length / 2,
    fieldHalfZ: width / 2,
    goalHalfWidth: goal["half_width"] as number,
    goalHeight: goal["height"] as number,
    penaltyBoxDepth: penDepth,
    penaltyBoxHalfWidth: penalty["half_z"] as number,
    centerCircleRadius: field["center_circle_radius"] as number,
    ballRadius: physicsBall["R"] as number,
  };
}

/** Размер поля для панели/переключателя (м). */
export function formatSizeFor(state: StudioAppState): { width: number; height: number } {
  const opts = polygonOptionsFor(state);
  return { width: opts.fieldHalfX * 2, height: opts.fieldHalfZ * 2 };
}
