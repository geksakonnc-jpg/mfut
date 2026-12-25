// client/ui/StudioUI.tsx — Слой 5: визуальный конфигуратор M10 поверх config/*.json (без хуков: props + callbacks).
// Правила: только токены design_system (designSystem из MatchHUD), без расчёта физики — значения читаются из config/*.json.
// Живой Полигон использует presentation/PolygonScene.ts (SAFE_CHARGE_CAP/PLAYER_COLLIDER_RADIUS/PLAYER_HEIGHT + поля match.json).

import type { ReactElement } from "react";
import { designSystem } from "./MatchHUD";
import type { DesignSystem } from "./MatchHUD";
import matchJson from "../../config/match.json";
import playerJson from "../../config/player.json";
import weatherJson from "../../config/weather.json";
import stadiumsJson from "../../config/stadiums.json";
import surfacesJson from "../../config/surfaces.json";
import {
  SAFE_CHARGE_CAP,
  PLAYER_COLLIDER_RADIUS,
  PLAYER_HEIGHT,
} from "../polygon/PolygonScene";

export interface StudioField {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly source: string;
  readonly editable: boolean;
  /** "bool" → чекбокс (rule_set, M10-шаг2); иначе — текстовое поле. */
  readonly kind?: "bool";
}

export interface StudioModule {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly status: string;
  readonly fields: readonly string[];
  readonly values: readonly StudioField[];
}

export interface StudioPanel {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly items: readonly string[];
}

export interface StudioViewModel {
  readonly title: string;
  readonly subtitle: string;
  readonly modules: readonly StudioModule[];
  readonly activeModuleId: string;
  readonly polygons: readonly StudioPanel[];
}

export interface StudioFieldChange {
  readonly moduleId: string;
  readonly key: string;
  readonly value: string;
}

export interface StudioUIProps {
  readonly design?: DesignSystem;
  /** Активный модуль (по умолчанию — первый). */
  readonly activeModuleId?: string;
  /** Редактируемые значения поверх config/*.json: ключ — `${moduleId}.${key}`. */
  readonly overrides?: Readonly<Record<string, string>>;
  /** Колбэк изменения поля (без хуков: состояние держит родитель). */
  readonly onChange?: (change: StudioFieldChange) => void;
  /** Колбэк выбора модуля. */
  readonly onSelectModule?: (moduleId: string) => void;
  /** Активный формат матча (M10-шаг2: 3v3/5v5/11v11). */
  readonly activeFormatId?: string;
  /** Колбэк переключателя форматов → StudioApp.selectFormat (override field.length/width). */
  readonly onSelectFormat?: (formatId: string) => void;
  /** Окно aim-preview (DoD M10): рисуется в панели «Живой Полигон». */
  readonly aimPreview?: ReactElement;
  /** Дополнительная панель (MEM-03: C12-конструктор мемов) — после секций. */
  readonly extraPanel?: ReactElement;
}

type Style = Record<string, string | number>;

const px = (value: number): string => `${value}px`;

// ───────────── Срезы config/*.json (только чтение значений) ─────────────

interface MatchCfg {
  field: { length: number; width: number; half_x: number; half_z: number; center_circle_radius: number };
  goal: { width: number; height: number; half_width: number; post_r: number };
  penalty_box: { depth: number; width: number; half_z: number };
  penalty_spot: number;
  team_size: number;
  half_time_s: number;
  halves: number;
  rule_set: {
    offside_enabled: boolean;
    gk_backpass_limit: number;
    gk_can_catch_backpass: boolean;
    restart_timeout_sec: number;
    turnover_on_timeout: boolean;
    forbid_slide_tackles: boolean;
    auto_forbid_slide_on_hard: boolean;
    free_kick_wall_allowed: boolean;
    allow_draws: boolean;
    accumulated_fouls_limit: number;
    board_over_top_rule: string;
  };
  rule_set_presets: Record<string, Record<string, unknown>>;
  ai: { difficulty_presets: Record<string, Record<string, unknown>> };
  formats: Record<string, { field: [number, number] }>;
}
interface PlayerCfg {
  card: { preferredRoles: string[]; work_rate_levels: string[] };
  stats: { scale: [number, number]; blocks: Record<string, string[]>; default: Record<string, number> };
  shot_assist: { safe_charge_cap: number; horizontal_cone_deg: number; elevation_solver: boolean };
  collider: { shape: string; r: number; height: number };
  pass: { speed: [number, number]; max: number; charge_max: number };
}
interface WeatherCfg {
  presets: Record<string, { surface_mult: { mu: number; e5: number; a_roll: number }; boots_grip: number; stamina_drain_mult: number; wind_vel: [number, number, number] }>;
}
interface StadiumsCfg {
  presets: Record<string, { dimensions: { length: number; width: number; goal: [number, number] }; boundary_mode: string; surface_id: string; weather_default: string }>;
  boundary_modes: string[];
}
interface SurfacesCfg {
  surfaces: Record<string, { e5: number; mu: number; a_roll: number }>;
}

const MATCH = matchJson as unknown as MatchCfg;
const PLAYER = playerJson as unknown as PlayerCfg;
const WEATHER = weatherJson as unknown as WeatherCfg;
const STADIUMS = stadiumsJson as unknown as StadiumsCfg;
const SURFACES = surfacesJson as unknown as SurfacesCfg;

const fmt = (v: number): string => (Math.round(v * 1000) / 1000).toString();

function overrideOf(overrides: Readonly<Record<string, string>> | undefined, moduleId: string, key: string, fallback: string): string {
  const v = overrides === undefined ? undefined : overrides[`${moduleId}.${key}`];
  return v === undefined ? fallback : v;
}

function buildModules(overrides: Readonly<Record<string, string>> | undefined): readonly StudioModule[] {
  const surfaceIds = Object.keys(SURFACES.surfaces);
  const weatherIds = Object.keys(WEATHER.presets);
  const stadiumIds = Object.keys(STADIUMS.presets);
  const rulePresets = Object.keys(MATCH.rule_set_presets);
  const diffIds = Object.keys(MATCH.ai.difficulty_presets);
  const blockIds = Object.keys(PLAYER.stats.blocks);
  const defaultStat = PLAYER.stats.default.sprint_speed ?? 0;
  const w0 = WEATHER.presets.clear;
  const st0 = STADIUMS.presets.mvp_60x40_classic;
  const surf0 = SURFACES.surfaces[st0?.surface_id ?? "grass_dry"];

  const field: StudioModule = {
    id: "field",
    title: "Поле / Стадион",
    subtitle: "Размеры, ворота, штрафная, покрытие, пресет стадиона",
    status: "live",
    fields: ["field.length", "field.width", "goal", "penalty_box", "surfaces", "stadiums"],
    values: [
      { key: "length", label: "Длина поля, м", value: overrideOf(overrides, "field", "length", fmt(MATCH.field.length)), source: "match.field.length", editable: true },
      { key: "width", label: "Ширина поля, м", value: overrideOf(overrides, "field", "width", fmt(MATCH.field.width)), source: "match.field.width", editable: true },
      { key: "goal", label: "Ворота (ширина×высота), м", value: `${fmt(MATCH.goal.width)}×${fmt(MATCH.goal.height)}`, source: "match.goal", editable: false },
      { key: "penalty_depth", label: "Глубина штрафной, м", value: overrideOf(overrides, "field", "penalty_depth", fmt(MATCH.penalty_box.depth)), source: "match.penalty_box.depth", editable: true },
      { key: "surface", label: "Покрытие", value: overrideOf(overrides, "field", "surface", st0?.surface_id ?? surfaceIds[0] ?? ""), source: `surfaces[${surfaceIds.length}] · e5 ${fmt(surf0?.e5 ?? 0)}, mu ${fmt(surf0?.mu ?? 0)}`, editable: true },
      { key: "stadium", label: "Стадион", value: overrideOf(overrides, "field", "stadium", stadiumIds[0] ?? "mvp_60x40_classic"), source: `stadiums[${stadiumIds.length}] · boundary ${STADIUMS.boundary_modes.join("/")}`, editable: true },
    ],
  };

  // Чекбоксы rule_set (M10-шаг2): ключ StudioUI rules.<bool> → default из match.rule_set.
  const RULE_BOOL_DEFS: ReadonlyArray<{ key: string; label: string; def: keyof typeof MATCH.rule_set }> = [
    { key: "offside", label: "Офсайд", def: "offside_enabled" },
    { key: "gk_catch_backpass", label: "Вратарь ловит обратный пас", def: "gk_can_catch_backpass" },
    { key: "turnover_on_timeout", label: "Потеря мяча по таймауту", def: "turnover_on_timeout" },
    { key: "forbid_slide", label: "Запрет подкатов", def: "forbid_slide_tackles" },
    { key: "auto_forbid_slide", label: "Авто-запрет подкатов на hard", def: "auto_forbid_slide_on_hard" },
    { key: "free_kick_wall", label: "Стенка на штрафном", def: "free_kick_wall_allowed" },
    { key: "allow_draws", label: "Зачёт ничьих", def: "allow_draws" },
  ];
  const boolValues: readonly StudioField[] = RULE_BOOL_DEFS.map((d) => ({
    key: d.key,
    label: d.label,
    value: overrideOf(overrides, "rules", d.key, String(MATCH.rule_set[d.def])),
    source: `match.rule_set.${d.def}`,
    editable: true,
    kind: "bool" as const,
  }));

  const rules: StudioModule = {
    id: "rules",
    title: "Правила / rule_set",
    subtitle: "Тонкие правила матча (чекбоксы), пресеты arcade/futsal/street/beach/classic, ИИ",
    status: "live",
    fields: ["match.rule_set", "rule_set_presets", "ai.difficulty_presets"],
    values: [
      ...boolValues,
      { key: "gk_backpass", label: "Лимит паса вратарю", value: overrideOf(overrides, "rules", "gk_backpass", String(MATCH.rule_set.gk_backpass_limit)), source: "match.rule_set.gk_backpass_limit · 0..1", editable: true },
      { key: "accumulated_fouls", label: "Лимит накопленных фолов", value: overrideOf(overrides, "rules", "accumulated_fouls", String(MATCH.rule_set.accumulated_fouls_limit)), source: "match.rule_set.accumulated_fouls_limit · 0..10", editable: true },
      { key: "board_over_top", label: "Мяч через борт", value: overrideOf(overrides, "rules", "board_over_top", String(MATCH.rule_set.board_over_top_rule)), source: "match.rule_set.board_over_top_rule", editable: true },
      { key: "restart_timeout", label: "Таймаут возобновления, с", value: overrideOf(overrides, "rules", "restart_timeout", fmt(MATCH.rule_set.restart_timeout_sec)), source: "match.rule_set.restart_timeout_sec", editable: true },
      { key: "rule_preset", label: "Пресет правил", value: overrideOf(overrides, "rules", "rule_preset", rulePresets[0] ?? "arcade_3v3"), source: `rule_set_presets: ${rulePresets.join(", ")}`, editable: true },
      { key: "difficulty", label: "Сложность ИИ", value: overrideOf(overrides, "rules", "difficulty", diffIds[1] ?? diffIds[0] ?? "normal"), source: `ai.difficulty_presets: ${diffIds.join(", ")}`, editable: true },
      { key: "half_time", label: "Длительность тайма, с", value: fmt(MATCH.half_time_s), source: "match.half_time_s", editable: false },
    ],
  };

  const players: StudioModule = {
    id: "players",
    title: "Игроки / Статы",
    subtitle: "Карточка, блоки статов, предпочитаемая нога, коллайдер, safe_charge_cap",
    status: "live",
    fields: ["player.card", "stats.blocks", "player.shot_assist", "player.collider"],
    values: [
      { key: "roles", label: "Роли", value: PLAYER.card.preferredRoles.join(" / "), source: "player.card.preferredRoles", editable: false },
      { key: "stat_scale", label: "Шкала статов", value: `${PLAYER.stats.scale[0]}..${PLAYER.stats.scale[1]}`, source: "player.stats.scale", editable: false },
      { key: "stat_blocks", label: "Блоки статов", value: `${blockIds.length} · ${blockIds.join(", ")}`, source: "player.stats.blocks", editable: false },
      { key: "sprint_speed", label: "sprint_speed (debug)", value: overrideOf(overrides, "players", "sprint_speed", fmt(defaultStat)), source: "player.stats.default.sprint_speed", editable: true },
      { key: "work_rate", label: "Work rate", value: overrideOf(overrides, "players", "work_rate", PLAYER.card.work_rate_levels[1] ?? "med"), source: `player.card.work_rate_levels: ${PLAYER.card.work_rate_levels.join(", ")}`, editable: true },
      { key: "safe_charge_cap", label: "safe_charge_cap (F4)", value: fmt(SAFE_CHARGE_CAP), source: `player.shot_assist.safe_charge_cap = ${fmt(PLAYER.shot_assist.safe_charge_cap)} · poly ${fmt(SAFE_CHARGE_CAP)}`, editable: false },
      { key: "collider", label: "Коллайдер", value: `${PLAYER.collider.shape} r=${fmt(PLAYER_COLLIDER_RADIUS)} h=${fmt(PLAYER_HEIGHT)}`, source: "player.collider · PolygonScene", editable: false },
    ],
  };

  const weather: StudioModule = {
    id: "weather",
    title: "Погода",
    subtitle: "Пресеты погоды, ветер, множители поверхностей и стамины",
    status: "live",
    fields: ["weather.presets", "wind"],
    values: [
      { key: "preset", label: "Пресет погоды", value: overrideOf(overrides, "weather", "preset", weatherIds[0] ?? "clear"), source: `weather.presets: ${weatherIds.join(", ")}`, editable: true },
      { key: "wind", label: "Ветер, м/с (x,y,z)", value: overrideOf(overrides, "weather", "wind", (w0?.wind_vel ?? [0, 0, 0]).join(", ")), source: "weather.presets.clear.wind_vel", editable: true },
      { key: "mu_mult", label: "Множитель μ", value: overrideOf(overrides, "weather", "mu_mult", fmt(w0?.surface_mult.mu ?? 1)), source: "weather.presets.clear.surface_mult.mu", editable: true },
      { key: "e5_mult", label: "Множитель e5", value: overrideOf(overrides, "weather", "e5_mult", fmt(w0?.surface_mult.e5 ?? 1)), source: "weather.presets.clear.surface_mult.e5", editable: true },
      { key: "stamina_mult", label: "Расход стамины ×", value: overrideOf(overrides, "weather", "stamina_mult", fmt(w0?.stamina_drain_mult ?? 1)), source: "weather.presets.clear.stamina_drain_mult", editable: true },
      { key: "boots_grip", label: "Сцепление бутс", value: overrideOf(overrides, "weather", "boots_grip", fmt(w0?.boots_grip ?? 1)), source: "weather.presets.clear.boots_grip", editable: true },
    ],
  };

  const polygon: StudioModule = {
    id: "polygon",
    title: "Полигон",
    subtitle: "Живой Полигон: спринт, пас на ход, кручёный удар, интерполяция",
    status: "live",
    fields: ["PolygonScene", "SnapshotBuffer", "LookAheadRig", "JuiceController"],
    values: [
      { key: "field_half_x", label: "Полудлина поля, м", value: overrideOf(overrides, "polygon", "field_half_x", fmt(MATCH.field.half_x)), source: "match.field.half_x", editable: true },
      { key: "field_half_z", label: "Полуширина поля, м", value: overrideOf(overrides, "polygon", "field_half_z", fmt(MATCH.field.half_z)), source: "match.field.half_z", editable: true },
      { key: "goal_half_width", label: "Полуширина ворот, м", value: fmt(MATCH.goal.half_width), source: "match.goal.half_width", editable: false },
      { key: "goal_height", label: "Высота ворот, м", value: fmt(MATCH.goal.height), source: "match.goal.height", editable: false },
      { key: "safe_charge_cap", label: "safe_charge_cap (PolygonScene)", value: fmt(SAFE_CHARGE_CAP), source: "client/polygon/PolygonScene.SAFE_CHARGE_CAP", editable: false },
      { key: "player", label: "Игрок (PolygonScene)", value: `r=${fmt(PLAYER_COLLIDER_RADIUS)} h=${fmt(PLAYER_HEIGHT)}`, source: "PLAYER_COLLIDER_RADIUS · PLAYER_HEIGHT", editable: false },
    ],
  };

  return [field, rules, players, weather, polygon];
}

export function buildStudioViewModel(
  overrides?: Readonly<Record<string, string>>,
  activeModuleId?: string,
): StudioViewModel {
  const modules = buildModules(overrides);
  const active =
    activeModuleId !== undefined && modules.some((m: StudioModule) => m.id === activeModuleId)
      ? activeModuleId
      : modules.length > 0
        ? (modules[0] as StudioModule).id
        : "field";

  const st0 = STADIUMS.presets.mvp_60x40_classic;
  const surf0 = SURFACES.surfaces[st0?.surface_id ?? "grass_dry"];
  const polygons: readonly StudioPanel[] = [
    {
      id: "live",
      title: "Живой Полигон",
      body: `PolygonScene: поле ${fmt(MATCH.field.half_x * 2)}×${fmt(MATCH.field.half_z * 2)} м, ворота ${fmt(MATCH.goal.width)}×${fmt(MATCH.goal.height)} м, штрафная ${fmt(MATCH.penalty_box.depth)}×${fmt(MATCH.penalty_box.width)} м, поверхность ${st0?.surface_id ?? "grass_dry"} (e5 ${fmt(surf0?.e5 ?? 0)}, μ ${fmt(surf0?.mu ?? 0)}).`,
      items: [
        `Play / Pause`,
        `Step 1 tick`,
        `Teleport reset`,
        `Charge % (safe cap ${fmt(SAFE_CHARGE_CAP)})`,
        `SAFE_CHARGE_CAP ${fmt(SAFE_CHARGE_CAP)} · col r ${fmt(PLAYER_COLLIDER_RADIUS)} · h ${fmt(PLAYER_HEIGHT)}`,
      ],
    },
  ];

  return {
    title: "Студия МУТАНГОЛ",
    subtitle: "M10 · конфигуратор config/*.json + design_system.json",
    modules,
    activeModuleId: active,
    polygons,
  };
}

// ───────────── Стили по токенам design_system ─────────────

function shellStyle(design: DesignSystem): Style {
  return {
    display: "flex",
    flexDirection: "column",
    gap: px(design.spacing.scale[3]),
    padding: px(design.spacing.scale[4]),
    background: design.palette.bg,
    color: design.palette.text,
    fontFamily: design.typography.fontFamily.sans,
    minHeight: "100%",
  };
}

function tabStyle(design: DesignSystem, active: boolean): Style {
  const button = active ? design.button.states.focus : design.button.states.default;
  const size = design.button.sizes.md;
  return {
    height: px(size.heightPx),
    paddingLeft: px(size.paddingXPx),
    paddingRight: px(size.paddingXPx),
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: button.bg,
    color: button.fg,
    border: `${px(design.spacing.borderWidth)} solid ${button.border}`,
    borderRadius: px(design.spacing.radius.pill),
    opacity: button.opacity,
    fontFamily: design.typography.fontFamily.sans,
    fontSize: px(design.typography.scale[size.font].sizePx),
    fontWeight: design.typography.scale[size.font].weight,
    whiteSpace: "nowrap",
    cursor: "pointer",
  };
}

function cardStyle(design: DesignSystem): Style {
  return {
    display: "flex",
    flexDirection: "column",
    gap: px(design.spacing.scale[1]),
    padding: px(design.spacing.scale[3]),
    background: design.palette.surface,
    border: `${px(design.spacing.borderWidth)} solid ${design.palette.border}`,
    borderRadius: px(design.spacing.radius.lg),
    boxShadow: design.spacing.shadow.md,
  };
}

function chipStyle(design: DesignSystem): Style {
  const size = design.button.sizes.sm;
  return {
    padding: `${px(design.spacing.scale[1])} ${px(size.paddingXPx)}`,
    background: design.palette.surfaceAlt,
    color: design.palette.textMuted,
    borderRadius: px(design.spacing.radius.sm),
    fontSize: px(design.typography.scale[size.font].sizePx),
    fontWeight: design.typography.scale[size.font].weight,
  };
}

function panelStyle(design: DesignSystem): Style {
  return {
    display: "flex",
    flexDirection: "column",
    gap: px(design.spacing.scale[2]),
    padding: px(design.spacing.scale[3]),
    background: design.palette.surfaceAlt,
    border: `${px(design.spacing.borderWidth)} solid ${design.palette.accent}`,
    borderRadius: px(design.spacing.radius.lg),
    boxShadow: design.spacing.shadow.lg,
  };
}

function inputStyle(design: DesignSystem, editable: boolean): Style {
  const size = design.button.sizes.sm;
  return {
    height: px(size.heightPx),
    paddingLeft: px(design.spacing.scale[1]),
    paddingRight: px(design.spacing.scale[1]),
    background: editable ? design.palette.bg : design.palette.surfaceAlt,
    color: editable ? design.palette.text : design.palette.textMuted,
    border: `${px(design.spacing.borderWidth)} solid ${design.palette.border}`,
    borderRadius: px(design.spacing.radius.sm),
    fontFamily: design.typography.fontFamily.mono,
    fontSize: px(design.typography.scale.sm.sizePx),
    minWidth: px(120),
  };
}

function rowStyle(design: DesignSystem): Style {
  return {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1.4fr)",
    alignItems: "center",
    gap: px(design.spacing.scale[2]),
    paddingTop: px(design.spacing.scale[1]),
    paddingBottom: px(design.spacing.scale[1]),
    borderTop: `${px(design.spacing.borderWidth)} solid ${design.palette.border}`,
  };
}

export function StudioUI(props: StudioUIProps): ReactElement {
  const design = props.design === undefined ? designSystem : props.design;
  const vm = buildStudioViewModel(props.overrides, props.activeModuleId);
  const scale = design.typography.scale;
  const onChange = props.onChange;
  const onSelectModule = props.onSelectModule;
  const activeFormatId = props.activeFormatId ?? "3v3";
  const onSelectFormat = props.onSelectFormat;
  const formatIds = Object.keys(MATCH.formats);
  const activeModule: StudioModule | undefined = vm.modules.find((m: StudioModule) => m.id === vm.activeModuleId);

  return (
    <div style={shellStyle(design)}>
      <header style={{ display: "flex", flexDirection: "column", gap: px(design.spacing.scale[1]) }}>
        <span style={{ fontSize: px(scale.display.sizePx), fontWeight: scale.display.weight }}>{vm.title}</span>
        <span style={{ color: design.palette.textMuted, fontSize: px(scale.md.sizePx) }}>{vm.subtitle}</span>
      </header>

      <nav
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
          gap: px(design.spacing.scale[1]),
        }}
      >
        {vm.modules.map((module: StudioModule) => (
          <button
            key={module.id}
            type="button"
            style={tabStyle(design, module.id === vm.activeModuleId)}
            onClick={onSelectModule === undefined ? undefined : () => onSelectModule(module.id)}
          >
            {module.title}
          </button>
        ))}
      </nav>

      <div style={{ display: "flex", alignItems: "center", gap: px(design.spacing.scale[2]) }}>
        <span style={{ color: design.palette.textMuted, fontSize: px(scale.sm.sizePx) }}>
          Формат матча (match.formats → field.length/width)
        </span>
        {formatIds.map((id: string) => (
          <button
            key={id}
            type="button"
            style={tabStyle(design, id === activeFormatId)}
            onClick={onSelectFormat === undefined ? undefined : () => onSelectFormat(id)}
          >
            {id}
          </button>
        ))}
      </div>

      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: px(design.spacing.scale[2]),
        }}
      >
        {vm.modules.map((module: StudioModule) => (
          <article key={module.id} style={cardStyle(design)}>
            <span style={{ fontSize: px(scale.lg.sizePx), fontWeight: scale.lg.weight }}>{module.title}</span>
            <span style={{ color: design.palette.textMuted, fontSize: px(scale.sm.sizePx) }}>{module.subtitle}</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: px(design.spacing.scale[1]) }}>
              {module.fields.map((field: string) => (
                <span key={field} style={chipStyle(design)}>
                  {field}
                </span>
              ))}
            </div>
            <span style={{ color: design.states.ok, fontSize: px(scale.xs.sizePx) }}>{module.status}</span>
          </article>
        ))}
      </section>

      {activeModule === undefined ? null : (
        <section style={panelStyle(design)}>
          <span style={{ fontSize: px(scale.xl.sizePx), fontWeight: scale.xl.weight }}>{`Модуль: ${activeModule.title}`}</span>
          {activeModule.values.map((f: StudioField) => (
            <div key={f.key} style={rowStyle(design)}>
              <span style={{ fontSize: px(scale.sm.sizePx), fontWeight: scale.sm.weight }}>{f.label}</span>
              {f.kind === "bool" ? (
                <input
                  type="checkbox"
                  checked={f.value === "true"}
                  disabled={!f.editable}
                  onChange={
                    onChange === undefined || !f.editable
                      ? undefined
                      : (ev) =>
                          onChange({
                            moduleId: activeModule.id,
                            key: f.key,
                            value: String(ev.currentTarget.checked),
                          })
                  }
                  style={{ width: px(18), height: px(18), justifySelf: "start" }}
                />
              ) : (
                <input
                  type="text"
                  value={f.value}
                  readOnly={!f.editable}
                  disabled={!f.editable}
                  style={inputStyle(design, f.editable)}
                  onChange={
                    onChange === undefined || !f.editable
                      ? undefined
                      : (ev) =>
                          onChange({ moduleId: activeModule.id, key: f.key, value: ev.currentTarget.value })
                  }
                  onInput={
                    onChange === undefined || !f.editable
                      ? undefined
                      : (ev) =>
                          onChange({ moduleId: activeModule.id, key: f.key, value: ev.currentTarget.value })
                  }
                />
              )}
              <span style={{ color: design.palette.textMuted, fontSize: px(scale.xs.sizePx), fontFamily: design.typography.fontFamily.mono }}>
                {f.source}
              </span>
            </div>
          ))}
        </section>
      )}

      {vm.polygons.map((panel: StudioPanel) => (
        <section key={panel.id} style={panelStyle(design)}>
          <span style={{ fontSize: px(scale.xl.sizePx), fontWeight: scale.xl.weight }}>{panel.title}</span>
          <span style={{ color: design.palette.text, fontSize: px(scale.md.sizePx) }}>{panel.body}</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: px(design.spacing.scale[1]) }}>
            {panel.items.map((item: string) => (
              <span key={item} style={tabStyle(design, false)}>
                {item}
              </span>
            ))}
          </div>
          {props.aimPreview === undefined ? null : props.aimPreview}
        </section>
      ))}

      {props.extraPanel === undefined ? null : props.extraPanel}

      <footer
        style={{
          display: "flex",
          justifyContent: "space-between",
          borderTop: `${px(design.spacing.borderWidth)} solid ${design.palette.border}`,
          paddingTop: px(design.spacing.scale[2]),
          color: design.palette.textMuted,
          fontSize: px(scale.xs.sizePx),
        }}
      >
        <span>{`design_system ${design.version} · ${design.schema}`}</span>
        <span>{"конфигуратор M10 · config/*.json → Полигон"}</span>
      </footer>
    </div>
  );
}
