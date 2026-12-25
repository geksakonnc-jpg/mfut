import { objectKeys, isArray } from "../../shared/luau";
// core/config/ConfigLoader.ts — разбор, валидация и выборка конфигурации МУТАНГОЛ (M02).
// Чистые функции без Node IO: bundle (12 JSON) передаёт адаптер (tests/ или tools/loadConfigBundle.ts).
import type {
  BallEraProfile,
  BallRegistryConfig,
  ConfigBundle,
  ControlsConfig,
  FeatureFlagsConfig,
  GameplayConfig,
  ImmutableConfig,
  ManifestConfig,
  MatchConfig,
  MutationsConfig,
  BallPresetConfig,
  PhysicsConfig,
  PlayerConfig,
  ResolvedFormat,
  RestartConfig,
  StadiumsConfig,
  SurfacesConfig,
  ValidationError,
  WeatherConfig,
} from "./types";
import type { SurfaceConfig } from "./types";

/** Ожидаемое число файлов в manifest.order (Controls, physics, surfaces, player, match, weather, stadiums, feature_flags, gameplay, mutations, ball_registry, schema_meta). */
export const MANIFEST_FILE_COUNT = 12;

/** Число действий в профиле клавиатуры standard (Controls.json, профиль standard.keyboard). */
export const STANDARD_KEYBOARD_ACTION_COUNT = 84;

function asObj(v: unknown): Record<string, unknown> {
  return typeIs(v, "table") ? (v as Record<string, unknown>) : {};
}

function num(v: unknown, fallback: number): number {
  return typeIs(v, "number") && math.isfinite(v) ? v : fallback;
}

function str(v: unknown, fallback: string): string {
  return typeIs(v, "string") ? v : fallback;
}

function readPhysics(b: Record<string, unknown>): PhysicsConfig {
  const p = asObj(b["physics.json"]);
  const ball = asObj(p["ball"]);
  const aero = asObj(p["aero"]);
  const kn = asObj(aero["knuckle"]);
  const golden = asObj(asObj(p["golden"])["shot_28ms_10deg"]);
  const cdTable: Array<[number, number]> = [];
  const rawCd = isArray(aero["Cd_table"]) ? (aero["Cd_table"] as unknown[]) : [];
  for (const row of rawCd) {
    if (isArray(row) && row.size() >= 2) {
      cdTable.push([num(row[0], 0), num(row[1], 0)]);
    }
  }
  const bpRaw = asObj(p["ball_presets"]);
  const ballPresets: Record<string, BallPresetConfig> = {};
  for (const k of objectKeys(bpRaw)) {
    const bp = asObj(bpRaw[k]);
    ballPresets[k] = {
      e5_mult: num(bp["e5_mult"], 1),
      R: num(bp["R"], 0.11),
      ...(typeIs(bp["note"], "string") ? { note: bp["note"] as string } : {}),
    };
  }
  return {
    fixed_dt: num(p["fixed_dt"], 1 / 60),
    ball_substeps: num(p["ball_substeps"], 2),
    ball_substeps_fast: num(p["ball_substeps_fast"], 3),
    ball_substeps_fast_speed: num(p["ball_substeps_fast_speed"], 20),
    sleep_speed: num(p["sleep_speed"], 0.15),
    sleep_ticks: num(p["sleep_ticks"], 30),
    bounce_threshold: num(p["bounce_threshold"], 0.5),
    ball_presets: ballPresets,
    ball: {
      R: num(ball["R"], 0.11),
      m: num(ball["m"], 0.43),
      I: num(ball["I"], 0.0035),
      A: num(ball["A"], 0.03801),
      rho: num(ball["rho"], 1.2),
      g: num(ball["g"], 9.81),
      k_aero: num(ball["k_aero"], 0.053),
      k_omega: num(ball["k_omega"], 0.15),
      max_speed: num(ball["max_speed"], 36),
    },
    aero: {
      Cd_table: cdTable,
      Cd_vc: num(aero["Cd_vc"], 15),
      Cd_vs: num(aero["Cd_vs"], 1.5),
      Cd_spin_b: num(aero["Cd_spin_b"], 0.5),
      Cl_max: num(aero["Cl_max"], 0.42),
      Cl_c: num(aero["Cl_c"], 1.15),
      Cl_p: num(aero["Cl_p"], 0.83),
      knuckle: {
        v_min: num(kn["v_min"], 26),
        omega_max: num(kn["omega_max"], 2.5),
        force_N: num(kn["force_N"], 2.8),
        freq_hz: num(kn["freq_hz"], 0.3),
        enabled: kn["enabled"] === true,
      },
    },
    golden: {
      shot_28ms_10deg: {
        v0: num(golden["v0"], 28),
        angle_deg: num(golden["angle_deg"], 10),
        R: num(golden["R"], 27.334),
        H: num(golden["H"], 1.205),
        T: num(golden["T"], 0.991),
        tick: num(golden["tick"], 59),
      },
    },
  };
}

function readSurfaces(b: Record<string, unknown>): SurfacesConfig {
  const s = asObj(b["surfaces.json"]);
  const raw = asObj(s["surfaces"]);
  const surfaces: Record<string, SurfaceConfig> = {};
  for (const key of objectKeys(raw)) {
    const v = asObj(raw[key]);
    surfaces[key] = {
      e5: num(v["e5"], 0),
      e_c: num(v["e_c"], 0),
      mu: num(v["mu"], 0),
      mu_r: num(v["mu_r"], 0),
      a_roll: num(v["a_roll"], 0),
    };
  }
  return {
    bounce_threshold: num(s["bounce_threshold"], 0.5),
    e_min: num(s["e_min"], 0.4),
    net_tangent_damp: num(s["net_tangent_damp"], 0.3),
    surfaces,
  };
}

function readPlayer(b: Record<string, unknown>): PlayerConfig {
  const p = asObj(b["player.json"]);
  const col = asObj(p["collider"]);
  const ref = asObj(p["_reference_defaults"]);
  const kick = asObj(ref["kick"]);
  return {
    mass: num(p["mass"], 70),
    gk_mass: num(p["gk_mass"], 75),
    collider: {
      shape: str(col["shape"], "cylinder"),
      r: num(col["r"], 0.32),
      height: num(col["height"], 1.8),
      half: num(col["half"], 0.9),
      shoulder: num(col["shoulder"], 0.35),
    },
    _reference_defaults: {
      kick: {
        u_foot: str(kick["u_foot"], ""),
        v_ball_mult: num(kick["v_ball_mult"], 1.24),
        v_ball_max: num(kick["v_ball_max"], 36),
        ...kick,
      },
    },
    ...p,
  };
}

/** R3.2: блок match.restart (ключи R2) с дефолтами. */
function readRestart(m: Record<string, unknown>): RestartConfig {
  const r = asObj(m["restart"]);
  const distRaw = asObj(r["dist_m"]);
  const dist: Record<string, number> = {};
  for (const k of objectKeys(distRaw)) dist[k] = num(distRaw[k], 0);
  const wallRaw = asObj(r["wall_dist_m"]);
  const wall: Record<string, number> = {};
  for (const k of objectKeys(wallRaw)) wall[k] = num(wallRaw[k], 0);
  const typeRaw = asObj(r["type"]);
  const typ: Record<string, string> = {};
  for (const k of objectKeys(typeRaw)) typ[k] = str(typeRaw[k], "corner_or_goal_kick");
  return {
    kickoffTeam: str(r["kickoff_team"], "conceding"),
    initialKickoffTeam: str(r["initial_kickoff_team"], "seed_alternating"),
    retreat: str(r["retreat"], "own_half"),
    dist_m: dist,
    wall_dist_m: wall,
    type: typ,
  };
}

function readMatch(b: Record<string, unknown>): MatchConfig {
  const m = asObj(b["match.json"]);
  const f = asObj(m["field"]);
  const g = asObj(m["goal"]);
  const formats: MatchConfig["formats"] = {};
  const rawFormats = asObj(m["formats"]);
  for (const key of objectKeys(rawFormats)) {
    const v = asObj(rawFormats[key]);
    const field = isArray(v["field"]) ? (v["field"] as unknown[]) : [60, 40];
    const goal = isArray(v["goal"]) ? (v["goal"] as unknown[]) : [5, 2];
    const pb = isArray(v["penalty_box"]) ? (v["penalty_box"] as unknown[]) : [12, 8];
    const fu = isArray(v["formation_uv"]) ? (v["formation_uv"] as unknown[]) : [];
    const formation: Array<{ slot: number; role: string; u: number; v: number }> = [];
    for (const row of fu) {
      const r = asObj(row);
      formation.push({ slot: num(r["slot"], 0), role: str(r["role"], ""), u: num(r["u"], 0), v: num(r["v"], 0) });
    }
    formats[key] = {
      outfield_players: num(v["outfield_players"], 3),
      total_per_team: num(v["total_per_team"], 4),
      field: [num(field[0], 60), num(field[1], 40)],
      goal: [num(goal[0], 5), num(goal[1], 2)],
      penalty_box: [num(pb[0], 12), num(pb[1], 8)],
      penalty_spot: num(v["penalty_spot"], 9),
      offside: v["offside"] === true,
      ball_preset: str(v["ball_preset"], "standard"),
      default_rule_set: str(v["default_rule_set"], ""),
      formation_uv: formation,
      // M09-инвентарь (RULES_AUDIT §1): per-format сечение штанг; default = общий goal.post_r.
      post_r: num(v["post_r"], num(g["post_r"], 0.06)),
    };
  }
  const rulePresets: Record<string, Record<string, unknown>> = {};
  const rawPresets = asObj(m["rule_set_presets"]);
  for (const key of objectKeys(rawPresets)) {
    rulePresets[key] = asObj(rawPresets[key]);
  }
  return {
    field: {
      length: num(f["length"], 60),
      width: num(f["width"], 40),
      half_x: num(f["half_x"], 30),
      half_z: num(f["half_z"], 20),
      has_perimeter_boards: f["has_perimeter_boards"] === true,
      ...(typeIs(f["boards_offset_x"], "number") ? { boards_offset_x: f["boards_offset_x"] as number } : {}),
      ...(typeIs(f["boards_offset_z"], "number") ? { boards_offset_z: f["boards_offset_z"] as number } : {}),
      ...(typeIs(f["boards_height"], "number") ? { boards_height: f["boards_height"] as number } : {}),
      ...f,
      // M09-инвентарь (RULES_AUDIT §2): угловые флажки; default true (IFAB обязателен).
      corner_flags: f["corner_flags"] !== false,
    },
    goal: {
      width: num(g["width"], 5),
      height: num(g["height"], 2),
      half_width: num(g["half_width"], 2.5),
      post_r: num(g["post_r"], 0.06),
      line_x: num(g["line_x"], 30),
      depth_x: num(g["depth_x"], 1.8),
      net_depth: num(g["net_depth"], 1.0),
    },
    formats,
    rule_set: str(m["rule_set"], ""),
    rule_set_presets: rulePresets,
    restart: readRestart(m),
  };
}

/** M09-инвентарь-б (R1: weather-only минимум): grip подошвы погодного пресета → множитель
 *  runSpeed игрока; нет пресета/поля → 1 (clear-матчи бит-в-бит). */
export function weatherBootsGrip(cfg: ImmutableConfig, weatherId: string): number {
  const wp = cfg.weather.presets[weatherId];
  if (wp === undefined) return 1;
  const g = asObj(wp);
  return num(g["boots_grip"], 1);
}

function readGameplay(b: Record<string, unknown>): GameplayConfig {
  const g = asObj(b["gameplay.json"]);
  const sp = asObj(g["set_pieces"]);
  return {
    version: str(g["version"], ""),
    set_pieces: { penalty: asObj(sp["penalty"]), ...sp },
    collision_physics: asObj(g["collision_physics"]),
    ...g,
  };
}

/** T-BALL1: id эпохи из feature_flags.ball_physics_presets.era (null JSON/пусто = выкл → undefined). */
function readEraId(ff: FeatureFlagsConfig): string | undefined {
  const presets: unknown = ff["ball_physics_presets"];
  if (typeIs(presets, "table")) {
    const era: unknown = (presets as Record<string, unknown>)["era"];
    if (typeIs(era, "string") && era !== "") return era;
  }
  return undefined;
}

/** T-BALL1: индекс эпохи по id (-1 если нет). */
function findEraIndex(reg: BallRegistryConfig, id: string): number {
  for (let i = 0; i < reg.eras.size(); i++) {
    if (reg.eras[i].id === id) return i;
  }
  return -1;
}

/** T-BALL1: перечень id эпох (для текста ошибки валидации). */
function eraIds(reg: BallRegistryConfig): string {
  let s = "";
  for (let i = 0; i < reg.eras.size(); i++) {
    s = s + (i > 0 ? ", " : "") + reg.eras[i].id;
  }
  return s;
}

/** T-BALL1: разбор опционального ball_registry.json (tolerant; санити — в validateConfig). */
function readBallRegistry(raw: unknown): BallRegistryConfig {
  const r = asObj(raw);
  const eras: BallEraProfile[] = [];
  const erasRaw = r["eras"];
  if (isArray(erasRaw)) {
    for (let i = 0; i < erasRaw.size(); i++) {
      if (!typeIs(erasRaw[i], "table")) continue;
      const e = asObj(erasRaw[i]);
      const ball = asObj(e["ball"]);
      const aero = asObj(e["aero"]);
      const kn = asObj(aero["knuckle"]);
      const cd: Array<[number, number]> = [];
      const rawCd = isArray(aero["Cd_table"]) ? (aero["Cd_table"] as unknown[]) : [];
      for (let j = 0; j < rawCd.size(); j++) {
        const row = rawCd[j];
        if (isArray(row) && row.size() >= 2) cd.push([num(row[0], 0), num(row[1], 0)]);
      }
      const yrs = isArray(e["years"]) ? (e["years"] as unknown[]) : [];
      const win = isArray(e["knuckle_window_mps"]) ? (e["knuckle_window_mps"] as unknown[]) : [];
      eras.push({
        id: str(e["id"], ""),
        label: str(e["label"], ""),
        years: [num(yrs.size() > 0 ? yrs[0] : 0, 0), num(yrs.size() > 1 ? yrs[1] : 0, 0)],
        panels: num(e["panels"], 0),
        seam_length_cm: num(e["seam_length_cm"], 0),
        vcrit_mps: num(e["vcrit_mps"], 0),
        knuckle_window_mps: [num(win.size() > 0 ? win[0] : 0, 0), num(win.size() > 1 ? win[1] : 0, 0)],
        ball: { m: num(ball["m"], 0), I: num(ball["I"], 0), k_aero: num(ball["k_aero"], 0) },
        aero: {
          Cd_table: cd,
          knuckle: {
            v_min: num(kn["v_min"], 0),
            omega_max: num(kn["omega_max"], 0),
            force_N: num(kn["force_N"], 0),
            freq_hz: num(kn["freq_hz"], 0),
            enabled: kn["enabled"] === true,
          },
        },
        sources: str(e["sources"], ""),
        assumptions: str(e["assumptions"], ""),
      });
    }
  }
  return { version: str(r["version"], ""), eras };
}

/** T-BALL1: мерж эпохи в physics (масса/инерция/k_aero/Cd_table/knuckle; R/A/rho/g не трогаем). */
function applyEra(p: PhysicsConfig, era: BallEraProfile): void {
  p.ball.m = era.ball.m;
  p.ball.I = era.ball.I;
  p.ball.k_aero = era.ball.k_aero;
  const cd: Array<[number, number]> = [];
  for (let i = 0; i < era.aero.Cd_table.size(); i++) {
    const row = era.aero.Cd_table[i];
    cd.push([row[0], row[1]]);
  }
  p.aero.Cd_table = cd;
  p.aero.knuckle = {
    v_min: era.aero.knuckle.v_min,
    omega_max: era.aero.knuckle.omega_max,
    force_N: era.aero.knuckle.force_N,
    freq_hz: era.aero.knuckle.freq_hz,
    enabled: era.aero.knuckle.enabled,
  };
}

/** M12: разбор каталога chaos-мутаций (mutations.json); дефолты при неполном объекте. */
function readMutations(raw: unknown): MutationsConfig {
  const r = asObj(raw);
  const af = asObj(r["anti_frustration"]);
  const defsRaw = r["mutations"];
  const defs: Array<import("./types").MutationDefConfig> = [];
  if (isArray(defsRaw)) {
    for (let i = 0; i < defsRaw.size(); i++) {
      const e = asObj(defsRaw[i]);
      const levelsRaw = e["levels"];
      const levels: Array<import("./types").MutationLevelConfig> = [];
      if (isArray(levelsRaw)) {
        for (let j = 0; j < levelsRaw.size(); j++) {
          const lv = asObj(levelsRaw[j]);
          levels.push({ duration_s: num(lv["duration_s"], 0), mult: num(lv["mult"], 0) });
        }
      }
      const scope = str(e["team_scope"], "global");
      defs.push({
        id: str(e["id"], ""),
        team_scope: scope === "team" ? "team" : "global",
        priority: num(e["priority"], 0),
        max_multiplier: num(e["max_multiplier"], 1),
        effect_param: str(e["effect_param"], ""),
        levels,
      });
    }
  }
  return {
    enabled: r["enabled"] === true,
    max_per_match: num(r["max_per_match"], 0),
    max_active: num(r["max_active"], 0),
    max_multiplier: num(r["max_multiplier"], 1),
    min_gap_seconds: num(r["min_gap_seconds"], 0),
    anti_frustration: {
      min_match_seconds: num(af["min_match_seconds"], 0),
      max_last_seconds: num(af["max_last_seconds"], 0),
    },
    mutations: defs,
  };
}

/** Разбор bundle из 12 JSON-файлов (имена = имена файлов в config/). Без IO. */
export function parseConfigBundle(bundle: ConfigBundle): { cfg: ImmutableConfig; cfgHash: string; version: string } {
  const b = asObj(bundle);
  const manifestRaw = asObj(b["manifest.json"]);
  const orderRaw = manifestRaw["order"];
  const order: Array<string> = [];
  if (isArray(orderRaw)) {
    for (let i = 0; i < orderRaw.size(); i++) order.push(str(orderRaw[i], ""));
  }
  const filesRaw = asObj(manifestRaw["files"]);
  const files: Record<string, string> = {};
  for (const k of objectKeys(filesRaw)) files[k] = str(filesRaw[k], "");
  const manifest: ManifestConfig = {
    version: str(manifestRaw["version"], ""),
    order,
    files,
    cfg_hash: str(manifestRaw["cfg_hash"], ""),
  };
  // T-BALL1: опциональный реестр эпох + флаг era (null = выкл; вкл = мерж профиля в physics).
  const featureFlags = asObj(b["feature_flags.json"]) as unknown as FeatureFlagsConfig;
  const ballRegistry =
    b["ball_registry.json"] !== undefined ? readBallRegistry(b["ball_registry.json"]) : undefined;
  const mutations = b["mutations.json"] !== undefined ? readMutations(b["mutations.json"]) : undefined;
  const physics = readPhysics(b);
  const eraId = readEraId(featureFlags);
  if (eraId !== undefined && ballRegistry !== undefined) {
    const eraIdx = findEraIndex(ballRegistry, eraId);
    if (eraIdx >= 0) applyEra(physics, ballRegistry.eras[eraIdx]);
  }
  const cfg: ImmutableConfig = {
    physics,
    surfaces: readSurfaces(b),
    player: readPlayer(b),
    match: readMatch(b),
    gameplay: readGameplay(b),
    controls: asObj(b["Controls.json"]) as unknown as ControlsConfig,
    weather: asObj(b["weather.json"]) as unknown as WeatherConfig,
    stadiums: asObj(b["stadiums.json"]) as unknown as StadiumsConfig,
    featureFlags,
    ballRegistry,
    mutations,
    manifest,
  };
  return { cfg, cfgHash: manifest.cfg_hash, version: manifest.version };
}

/** Валидация инвариантов конфига (safe/range). Возвращает список ошибок; пустой = OK. */
export function validateConfig(cfg: ImmutableConfig): ValidationError[] {
  const errors: ValidationError[] = [];
  const push = (file: string, path: string, message: string): void => {
    errors.push({ file, path, message });
  };
  const { ball, fixed_dt, ball_substeps, ball_substeps_fast, sleep_ticks } = cfg.physics;
  if (!(ball.m > 0)) push("physics.json", "ball.m", "mass must be > 0");
  if (!(ball.R > 0)) push("physics.json", "ball.R", "radius must be > 0");
  if (!(ball.I > 0)) push("physics.json", "ball.I", "inertia must be > 0");
  if (!(ball.g > 0)) push("physics.json", "ball.g", "gravity must be > 0");
  if (!(ball.k_aero >= 0)) push("physics.json", "ball.k_aero", "k_aero must be >= 0");
  if (!(ball.k_omega >= 0)) push("physics.json", "ball.k_omega", "k_omega must be >= 0");
  if (!(ball.max_speed > 0)) push("physics.json", "ball.max_speed", "max_speed must be > 0");
  if (!(fixed_dt > 0)) push("physics.json", "fixed_dt", "fixed_dt must be > 0");
  if (!(ball_substeps >= 1)) push("physics.json", "ball_substeps", "ball_substeps must be >= 1");
  if (!(ball_substeps_fast >= ball_substeps)) push("physics.json", "ball_substeps_fast", "ball_substeps_fast must be >= ball_substeps");
  if (!(sleep_ticks >= 1)) push("physics.json", "sleep_ticks", "sleep_ticks must be >= 1");
  const kn = cfg.physics.aero.knuckle;
  if (!(kn.freq_hz > 0)) push("physics.json", "aero.knuckle.freq_hz", "freq_hz must be > 0");
  if (!(kn.v_min > 0)) push("physics.json", "aero.knuckle.v_min", "v_min must be > 0");
  if (!(kn.omega_max > 0)) push("physics.json", "aero.knuckle.omega_max", "omega_max must be > 0");
  if (!(kn.force_N >= 0)) push("physics.json", "aero.knuckle.force_N", "force_N must be >= 0");
  if (!(cfg.physics.aero.Cl_max >= 0)) push("physics.json", "aero.Cl_max", "Cl_max must be >= 0");
  if (!(cfg.physics.aero.Cl_p > 0)) push("physics.json", "aero.Cl_p", "Cl_p must be > 0");
  if (!isArray(cfg.physics.aero.Cd_table) || cfg.physics.aero.Cd_table.size() < 2) {
    push("physics.json", "aero.Cd_table", "Cd_table must have >= 2 points");
  }
  if (!(cfg.surfaces.e_min > 0 && cfg.surfaces.e_min <= 1)) push("surfaces.json", "e_min", "e_min must be in (0, 1]");
  const surfNames = objectKeys(cfg.surfaces.surfaces);
  if (surfNames.size() !== 12) push("surfaces.json", "surfaces", "expected 12 surfaces, got " + surfNames.size());
  for (const name of surfNames) {
    const s = cfg.surfaces.surfaces[name];
    if (!s) continue;
    if (!(s.mu > 0)) push("surfaces.json", "surfaces." + name + ".mu", "mu must be > 0");
    if (!(s.e5 > 0 && s.e5 <= 1)) push("surfaces.json", "surfaces." + name + ".e5", "e5 must be in (0, 1]");
    if (!(s.e_c >= 0)) push("surfaces.json", "surfaces." + name + ".e_c", "e_c must be >= 0");
    if (!(s.mu_r >= 0)) push("surfaces.json", "surfaces." + name + ".mu_r", "mu_r must be >= 0");
    if (!(s.a_roll >= 0)) push("surfaces.json", "surfaces." + name + ".a_roll", "a_roll must be >= 0");
  }
  // Стадионы ссылаются на существующие поверхности.
  const presets = (cfg.stadiums as unknown as { presets?: Record<string, { surface_id?: string }> }).presets ?? {};
  for (const id of objectKeys(presets)) {
    const sid = presets[id]?.surface_id;
    if (typeIs(sid, "string") && !(sid in cfg.surfaces.surfaces)) {
      push("stadiums.json", "presets." + id + ".surface_id", "unknown surface_id: " + sid);
    }
  }
  const formatNames = objectKeys(cfg.match.formats);
  if (formatNames.size() === 0) push("match.json", "formats", "no formats");
  for (const name of formatNames) {
    const f = cfg.match.formats[name];
    if (!f) continue;
    if (!(f.penalty_spot >= 0)) push("match.json", "formats." + name + ".penalty_spot", "penalty_spot must be >= 0");
    if (!(f.total_per_team >= 1)) push("match.json", "formats." + name + ".total_per_team", "total_per_team must be >= 1");
    if (!(f.default_rule_set in cfg.match.rule_set_presets)) {
      push("match.json", "formats." + name + ".default_rule_set", "unknown rule_set: " + f.default_rule_set);
    }
    // R3.2: ключи рестартов присутствуют для каждого формата и валидны (R2).
    const okey = "" + f.outfield_players;
    if (!(okey in cfg.match.restart.dist_m)) {
      push("match.json", "restart.dist_m", "missing dist_m for outfield_players=" + okey);
    } else if (!(cfg.match.restart.dist_m[okey] > 0)) {
      push("match.json", "restart.dist_m." + okey, "dist_m must be > 0");
    }
    // R3.3: стенка свободного (K6) — ключ обязателен и >0 для каждого формата.
    if (!(okey in cfg.match.restart.wall_dist_m)) {
      push("match.json", "restart.wall_dist_m", "missing wall_dist_m for outfield_players=" + okey);
    } else if (!(cfg.match.restart.wall_dist_m[okey] > 0)) {
      push("match.json", "restart.wall_dist_m." + okey, "wall_dist_m must be > 0");
    }
    if (!(okey in cfg.match.restart.type)) {
      push("match.json", "restart.type", "missing type for outfield_players=" + okey);
    } else {
      const rtyp = cfg.match.restart.type[okey];
      if (rtyp !== "goal_line" && rtyp !== "corner_or_goal_kick") {
        push("match.json", "restart.type." + okey, "unsupported restart type: " + rtyp);
      }
    }
  }
  if (cfg.match.restart.kickoffTeam !== "conceding") {
    push("match.json", "restart.kickoff_team", "unsupported kickoff_team: " + cfg.match.restart.kickoffTeam);
  }
  if (cfg.match.restart.initialKickoffTeam !== "seed_alternating") {
    push("match.json", "restart.initial_kickoff_team", "unsupported initial_kickoff_team: " + cfg.match.restart.initialKickoffTeam);
  }
  if (cfg.match.restart.retreat !== "own_half") {
    push("match.json", "restart.retreat", "unsupported retreat: " + cfg.match.restart.retreat);
  }
  const orderLen = cfg.manifest.order.size();
  if (orderLen !== MANIFEST_FILE_COUNT) {
    push("manifest.json", "order", "expected " + MANIFEST_FILE_COUNT + " files, got " + orderLen);
  }
  if (!(cfg.manifest.cfg_hash.size() === 64)) push("manifest.json", "cfg_hash", "cfg_hash must be sha256 hex (64 chars)");
  if (!(cfg.player.mass > 0)) push("player.json", "mass", "mass must be > 0");
  if (!(cfg.player.collider.r > 0)) push("player.json", "collider.r", "r must be > 0");
  // T-BALL1: реестр эпох мяча и флаг era (ball_registry.json).
  const ffPresets: unknown = cfg.featureFlags["ball_physics_presets"];
  if (typeIs(ffPresets, "table")) {
    const eraRaw: unknown = (ffPresets as Record<string, unknown>)["era"];
    if (typeIs(eraRaw, "string") && eraRaw !== "") {
      const regEra = cfg.ballRegistry;
      if (regEra === undefined) {
        push(
          "ball_registry.json",
          "feature_flags.ball_physics_presets.era",
          'era "' + eraRaw + '" задан, но ball_registry.json отсутствует в bundle',
        );
      } else if (findEraIndex(regEra, eraRaw) < 0) {
        push(
          "ball_registry.json",
          "eras.id",
          'unknown era "' + eraRaw + '"; available: ' + eraIds(regEra),
        );
      }
    }
  }
  const reg = cfg.ballRegistry;
  if (reg !== undefined) {
    for (let i = 0; i < reg.eras.size(); i++) {
      const era = reg.eras[i];
      const at = (field: string): string => "eras[" + era.id + "]." + field;
      if (era.id === "") push("ball_registry.json", at("id"), "id must be non-empty");
      if (!(era.ball.m > 0)) push("ball_registry.json", at("ball.m"), "mass must be > 0");
      if (!(era.ball.I > 0)) push("ball_registry.json", at("ball.I"), "I must be > 0");
      if (!(era.ball.k_aero >= 0)) push("ball_registry.json", at("ball.k_aero"), "k_aero must be >= 0");
      const cd = era.aero.Cd_table;
      if (cd.size() < 2) {
        push("ball_registry.json", at("aero.Cd_table"), "need >= 2 points");
      } else {
        for (let j = 0; j < cd.size(); j++) {
          if (!(cd[j][1] > 0)) push("ball_registry.json", at("aero.Cd_table"), "Cd must be > 0");
          if (j > 0 && !(cd[j][0] > cd[j - 1][0])) {
            push("ball_registry.json", at("aero.Cd_table"), "v must be strictly increasing");
          }
        }
      }
      if (!(era.aero.knuckle.v_min > 0)) push("ball_registry.json", at("aero.knuckle.v_min"), "v_min must be > 0");
      if (!(era.aero.knuckle.force_N >= 0)) push("ball_registry.json", at("aero.knuckle.force_N"), "force_N must be >= 0");
      if (!(era.aero.knuckle.freq_hz > 0)) push("ball_registry.json", at("aero.knuckle.freq_hz"), "freq_hz must be > 0");
    }
  }
  // M12: каталог мутаций (mutations.json).
  const mut = cfg.mutations;
  if (mut !== undefined) {
    if (!(mut.max_per_match >= 1)) push("mutations.json", "max_per_match", "must be >= 1");
    if (!(mut.max_active >= 1)) push("mutations.json", "max_active", "must be >= 1");
    if (!(mut.max_multiplier >= 1)) push("mutations.json", "max_multiplier", "must be >= 1");
    if (!(mut.min_gap_seconds >= 0)) push("mutations.json", "min_gap_seconds", "must be >= 0");
    if (!(mut.anti_frustration.min_match_seconds >= 0)) push("mutations.json", "anti_frustration.min_match_seconds", "must be >= 0");
    if (!(mut.anti_frustration.max_last_seconds >= 0)) push("mutations.json", "anti_frustration.max_last_seconds", "must be >= 0");
    const seen: Record<string, boolean> = {};
    for (let i = 0; i < mut.mutations.size(); i++) {
      const def = mut.mutations[i];
      const at = (field: string): string => "mutations[" + def.id + "]." + field;
      if (def.id === "") push("mutations.json", "id", "id must be non-empty");
      if (seen[def.id] === true) push("mutations.json", at("id"), "duplicate id");
      seen[def.id] = true;
      if (!(def.max_multiplier >= 1)) push("mutations.json", at("max_multiplier"), "max_multiplier must be >= 1");
      if (def.effect_param === "") push("mutations.json", at("effect_param"), "effect_param must be non-empty");
      if (def.levels.size() < 1) push("mutations.json", at("levels"), "need >= 1 level");
      for (let j = 0; j < def.levels.size(); j++) {
        const lv = def.levels[j];
        if (!(lv.duration_s > 0)) push("mutations.json", at("levels[" + j + "].duration_s"), "duration_s must be > 0");
        if (!(lv.mult > 0)) push("mutations.json", at("levels[" + j + "].mult"), "mult must be > 0");
      }
    }
  }
  return errors;
}

/**
 * Выбор формата матча (3v3/5v5/11v11): формат побеждает глобальный match.rule_set.
 * Возвращает null, если formatId неизвестен (плюс ошибка в errors).
 */
export function resolveFormat(
  cfg: ImmutableConfig,
  formatId: string,
  errors?: ValidationError[],
): ResolvedFormat | undefined {
  const format = cfg.match.formats[formatId];
  if (!format) {
    if (errors) errors.push({ file: "match.json", path: "formats." + formatId, message: "unknown formatId: " + formatId });
    return undefined;
  }
  const rulePreset = cfg.match.rule_set_presets[format.default_rule_set];
  if (!rulePreset) {
    if (errors) {
      errors.push({ file: "match.json", path: "formats." + formatId + ".default_rule_set", message: "unknown rule_set: " + format.default_rule_set });
    }
    return undefined;
  }
  const field = { ...cfg.match.field };
  field.length = format.field[0];
  field.width = format.field[1];
  field.half_x = format.field[0] / 2;
  field.half_z = format.field[1] / 2;
  const goal = { ...cfg.match.goal };
  goal.width = format.goal[0];
  goal.height = format.goal[1];
  goal.half_width = format.goal[0] / 2;
  // M09-инвентарь: сечение штанг per-format (5v5-футзал 0.04, иначе общий 0.06).
  goal.post_r = format.post_r;
  return {
    field,
    goal,
    penaltySpot: format.penalty_spot,
    ballPreset: format.ball_preset,
    defaultRuleSet: format.default_rule_set,
    ruleSet: rulePreset,
    format,
  };
}

/** sec → тики (60 Гц) по fixed_dt из конфига. */
export function secToTicks(seconds: number, fixedDt: number): number {
  // Половина от нуля (как Luau math.round), но без global math — для Node вне тестового полифилла.
  const q = seconds / fixedDt;
  const trunc = q - (q % 1);
  if (q >= 0) return trunc + (q - trunc >= 0.5 ? 1 : 0);
  return trunc - (trunc - q >= 0.5 ? 1 : 0);
}

/** Получить поверхность по id; null для неизвестного. */
export function getSurface(cfg: ImmutableConfig, surfaceId: string): SurfaceConfig | undefined {
  return cfg.surfaces.surfaces[surfaceId];
}
