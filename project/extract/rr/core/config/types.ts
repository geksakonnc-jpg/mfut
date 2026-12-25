// core/config/types.ts — типы конфигурации МУТАНГОЛ (M02). Чистые TS-типы; источники — config/*.json.
// ConfigBundle = 11 JSON-файлов по именам: Controls.json, physics.json, ..., manifest.json.
export interface ConfigBundle {
  [fileName: string]: unknown;
}

export interface Vec2Like {
  x: number;
  y: number;
}

// ───────────── physics.json ─────────────
export interface BallConfig {
  R: number;
  m: number;
  I: number;
  A: number;
  rho: number;
  g: number;
  k_aero: number;
  k_omega: number;
  max_speed: number;
}

export interface KnuckleConfig {
  v_min: number;
  omega_max: number;
  force_N: number;
  freq_hz: number;
  enabled: boolean;
}

export interface AeroConfig {
  Cd_table: Array<[number, number]>;
  Cd_vc: number;
  Cd_vs: number;
  Cd_spin_b: number;
  Cl_max: number;
  Cl_c: number;
  Cl_p: number;
  knuckle: KnuckleConfig;
}

export interface GoldenShotConfig {
  v0: number;
  angle_deg: number;
  R: number;
  H: number;
  T: number;
  tick: number;
}

/** M09-инвентарь-б: физпрофиль мяча-пресета (e5-множитель отскока + радиус). */
export interface BallPresetConfig {
  e5_mult: number;
  R: number;
  note?: string;
}

export interface PhysicsConfig {
  fixed_dt: number;
  ball_substeps: number;
  ball_substeps_fast: number;
  ball_substeps_fast_speed: number;
  sleep_speed: number;
  sleep_ticks: number;
  bounce_threshold: number;
  ball: BallConfig;
  /** M09-инвентарь-б: пресеты мячей (standard/futsal/beach/micro/heavy/light) — применяются
   *  через формат `ball_preset` → stepBall-env (e5Mult/ballRadius). */
  ball_presets: Record<string, BallPresetConfig>;
  aero: AeroConfig;
  golden: {
    shot_28ms_10deg: GoldenShotConfig;
  };
}

// ───────────── surfaces.json ─────────────
export interface SurfaceConfig {
  e5: number;
  e_c: number;
  mu: number;
  mu_r: number;
  a_roll: number;
}

export interface SurfacesConfig {
  bounce_threshold: number;
  e_min: number;
  net_tangent_damp: number;
  surfaces: Record<string, SurfaceConfig>;
}

// ───────────── player.json ─────────────
export interface KickReferenceConfig {
  u_foot: string;
  v_ball_mult: number;
  v_ball_max: number;
  [key: string]: unknown;
}

export interface PlayerConfig {
  mass: number;
  gk_mass: number;
  collider: { shape: string; r: number; height: number; half: number; shoulder: number };
  _reference_defaults: {
    kick: KickReferenceConfig;
    [key: string]: unknown;
  };
}

// ───────────── match.json ─────────────
export interface FieldConfig {
  length: number;
  width: number;
  half_x: number;
  half_z: number;
  has_perimeter_boards: boolean;
  /** M09-инвентарь (RULES_AUDIT §2): угловые флажки — IFAB обязателен (default true). */
  corner_flags: boolean;
  boards_offset_x?: number;
  boards_offset_z?: number;
  boards_height?: number;
  [key: string]: unknown;
}

export interface GoalConfig {
  width: number;
  height: number;
  half_width: number;
  post_r: number;
  line_x: number;
  depth_x: number;
  /** M09-инвентарь (RULES_AUDIT §1): глубина сетки-зоны за линией (м) — канон футзала
   *  ≥0.8 верх / ≥1.0 низ; данные для визуала/будущей зоны гашения (гашение уже surfaces net). */
  net_depth: number;
}

export interface FormatConfig {
  /** M09-инвентарь (RULES_AUDIT §1): сечение штанги/перекладины per-format (радиус, м);
   *  IFAB ≤0.06 (Ø12 см), футзал 0.04 (Ø8 см = ширина линий) [ДОПУЩЕНИЕ для 5v5]. */
  post_r: number;
  outfield_players: number;
  total_per_team: number;
  field: [number, number];
  goal: [number, number];
  penalty_box: [number, number];
  penalty_spot: number;
  offside: boolean;
  ball_preset: string;
  default_rule_set: string;
  formation_uv: Array<{ slot: number; role: string; u: number; v: number }>;
}

export interface RuleSetConfig {
  [key: string]: unknown;
}

/** R3.2: блок match.restart (ключи R2): конфиг → валидация ConfigLoader → resolveMatchConfig. */
export interface RestartConfig {
  kickoffTeam: string;
  initialKickoffTeam: string;
  retreat: string;
  dist_m: Record<string, number>;
  /** R3.3: дистанция стенки свободного по формату (K6:3/5/9.15 м). */
  wall_dist_m: Record<string, number>;
  type: Record<string, string>;
}

export interface MatchConfig {
  field: FieldConfig;
  goal: GoalConfig;
  formats: Record<string, FormatConfig>;
  rule_set: string;
  rule_set_presets: Record<string, RuleSetConfig>;
  restart: RestartConfig;
  [key: string]: unknown;
}

// ───────────── gameplay.json ─────────────
export interface GameplayConfig {
  version: string;
  set_pieces: { penalty: Record<string, unknown>; [key: string]: unknown };
  collision_physics: Record<string, unknown>;
}

// ───────────── остальные (минимальный срез) ─────────────
export interface ControlsConfig {
  version: string;
  [key: string]: unknown;
}

export interface WeatherConfig {
  version: string;
  presets: Record<string, unknown>;
  [key: string]: unknown;
}

export interface StadiumPresetConfig {
  boundary_mode?: string;
  surface_id?: string;
  [key: string]: unknown;
}

export interface StadiumsConfig {
  presets: Record<string, StadiumPresetConfig>;
  [key: string]: unknown;
}

export interface FeatureFlagsConfig {
  version: string;
  [key: string]: unknown;
}

/** T-BALL1: профиль одной эпохи мяча (ball_registry.json, eras[]). */
export interface BallEraProfile {
  id: string;
  label: string;
  years: [number, number];
  panels: number;
  seam_length_cm: number;
  vcrit_mps: number;
  knuckle_window_mps: [number, number];
  ball: { m: number; I: number; k_aero: number };
  aero: {
    Cd_table: Array<[number, number]>;
    knuckle: { v_min: number; omega_max: number; force_N: number; freq_hz: number; enabled: boolean };
  };
  sources?: string;
  assumptions?: string;
}

/** T-BALL1: реестр эпох мяча. Опционален в bundle (тесты без него валидны). */
export interface BallRegistryConfig {
  version: string;
  eras: BallEraProfile[];
  [key: string]: unknown;
}

export interface ManifestConfig {
  version: string;
  order: string[];
  files: Record<string, string>;
  cfg_hash: string;
  [key: string]: unknown;
}

/** Полный типизированный набор конфигурации. */
export interface ImmutableConfig {
  physics: PhysicsConfig;
  surfaces: SurfacesConfig;
  player: PlayerConfig;
  match: MatchConfig;
  gameplay: GameplayConfig;
  controls: ControlsConfig;
  weather: WeatherConfig;
  stadiums: StadiumsConfig;
  featureFlags: FeatureFlagsConfig;
  manifest: ManifestConfig;
  /** T-BALL1: реестр эпох (ball_registry.json); отсутствует, если файла нет в bundle. */
  ballRegistry?: BallRegistryConfig;
  /** M12: каталог chaos-мутаций (mutations.json); отсутствует, если файла нет в bundle. */
  mutations?: MutationsConfig;
}

/** M12: уровень мутации (config/mutations.json). */
export interface MutationLevelConfig {
  duration_s: number;
  mult: number;
}

/** M12: определение мутации каталога. */
export interface MutationDefConfig {
  id: string;
  team_scope: "team" | "global";
  /** Приоритет в Modifier Pipeline (меньше = раньше). */
  priority: number;
  /** Hard cap множителя этого эффекта (не даёт сломать игровые капы). */
  max_multiplier: number;
  /** Имя параметра-множителя (hook-params ключ). */
  effect_param: string;
  levels: MutationLevelConfig[];
}

/** M12 EventSystem: каталог chaos-мутаций + правила расписания (антифрустрация). */
export interface MutationsConfig {
  enabled: boolean;
  max_per_match: number;
  max_active: number;
  max_multiplier: number;
  min_gap_seconds: number;
  anti_frustration: {
    min_match_seconds: number;
    max_last_seconds: number;
  };
  mutations: MutationDefConfig[];
}

/** Ошибка валидации (единый формат для UI/логов). */
export interface ValidationError {
  file: string;
  path: string;
  message: string;
}

/** Результат parseConfigBundle: cfg может быть null при критических ошибках структуры. */
export interface ParseConfigResult {
  cfg: ImmutableConfig;
  errors: ValidationError[];
  cfgHash: string;
  version: string;
}

/** Результат resolveFormat: формат + его rule_set. */
export interface ResolvedFormat {
  field: FieldConfig;
  goal: GoalConfig;
  penaltySpot: number;
  ballPreset: string;
  defaultRuleSet: string;
  ruleSet: RuleSetConfig;
  format: FormatConfig;
}

// ───────────── Коллайдеры и мяч (используются physics/ и тестами) ─────────────
export interface PlaneCollider {
  /** Единичная нормаль, направленная ВНУТРЬ допустимой области. */
  n: { x: number; y: number; z: number };
  /** Плоскость: dot(pos, n) >= d (земля: n=(0,1,0), d=0). */
  d: number;
  /** Привязанная поверхность (из surfaces.json) и/или роль для событий. */
  surfaceId?: string;
  kind?: "ground" | "board" | "sphere" | "post";
}

export interface SphereCollider {
  center: { x: number; y: number; z: number };
  r: number;
  static: boolean;
  surfaceId?: string;
}
