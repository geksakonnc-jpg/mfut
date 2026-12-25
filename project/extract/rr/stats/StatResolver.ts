import { objectKeys, isArray, strEndsWith } from "../shared/luau";
// stats/StatResolver.ts — M04: Stat & Preset Engine (чистое детерминированное ядро, TS strict).
//
// Назначение: один раз при инициализации матча "запекает" 20 статов игрока + роль + traits +
// control/tempo-пресеты в плоский кэш готовых физических чисел (м/с, м/с², Н, рад/с, с).
// MatchSim в рантайме читает ТОЛЬКО числа из CachedPlayerPhysics — никаких S(X)^gamma на ходу.
//
// Инварианты ядра (проверяются lint:core): без BigInt/Set/Map/RegExp/Date/math.random/DOM/движков;
// контейнеры — только Record<string, T> и массивы; все числа — из config/*.json (иначе RangeError).
import type { ActiveFoot } from "../shared/contracts";
import type { ImmutableConfig } from "../core/config/types";
import { cfgObject, cfgNumber, cfgNumberArray, cfgRequireNumber } from "../core/config/configAccess";
import { clamp, clamp01 } from "../core/math/mathx";

// ─────────────────────────────── Вход ───────────────────────────────

/** Роль игрока (совпадает с RoleId контракта; "GK" — вратарь). */
export type PlayerRole = "GK" | "DEF" | "MID" | "FWD";

/** 20 статов игрока (имена — канон из player.json.stats.blocks). Числа в 1..99. */
export type PlayerStatMap = Record<string, number>;

/**
 * Спецификация игрока для бакинга. Не содержит formatId/rule_set (профиль от них не зависит —
 * форматы живут в M08/M09).
 */
export interface PlayerSpec {
  id: number;
  role: PlayerRole;
  /** 20 статов (sprint_speed, acceleration, ... gk_positioning). */
  stats: PlayerStatMap;
  /** "left" | "right" | "both". */
  preferredFoot: ActiveFoot;
  /** 1..5 (сила слабой ноги). */
  weakFoot: number;
  /** Список trait-id из gameplay.roles_and_traits.traits (string, не union). */
  traits: string[];
  /** Список role-id из gameplay.roles_and_traits.roles (string, не union). */
  preferredRoles: string[];
}

/** Пресет управления команды. */
export type ControlPreset = "rookie" | "standard" | "pro";
/** Пресет темпа матча. */
export type TempoPreset = "tactical" | "normal" | "arcade_rush";

/** Стадион (id пресета) + погода (id пресета) — влияют на трение/глушение через множители. */
export interface BakeEnvironment {
  stadium: string;
  weather: string;
}

/** Флаги (все false в MVP); передаются для будущих хуков, ядро их не умножает на магию. */
export type FeatureFlags = Record<string, boolean>;

// ─────────────────────────────── Выход: плоский кэш ───────────────────────────────

/** Модель omega_max(v) = base_deg_s / (1 + (v / v_ref)^exp), рад/с. */
export interface OmegaCurve {
  base_deg_s: number;
  v_ref: number;
  exp: number;
}

/** Плоский кэш физики игрока (готовые числа для M05/M06/M08). */
export interface CachedPlayerPhysics {
  // скорости (м/с), с hard cap и tempo/role-множителями
  v_walk: number;
  v_jog: number;
  v_run: number;
  v_sprint: number;
  v_max: number;
  // ускорения/замедления (м/с²)
  a0: number;
  decel: number;
  brake_mult: number;
  a_lat: number;
  strafe_mult: number;
  backpedal_mult: number;
  omega: OmegaCurve;
  // stamina
  stamina_max: number;
  drain_sprint: number;
  drain_run: number;
  drain_jog: number;
  regen_low: number;
  regen_high: number;
  sprint_low: number;
  sprint_low_mult: number;
  fatigue_threshold: number;
  fatigue_max_penalty: number;
  // dribble / первый касание
  magnet_force: number;
  leash_radius: number;
  target_offset: number;
  first_touch_damping: number;
  turn_slip_angle_deg: number;
  turn_slip_speed_threshold: number;
  slip_cooldown_s: number;
  lose_dist: number;
  knock_on_speed_min: number;
  knock_on_speed_max: number;
  trap_max_rel_speed: number;
  // kick / shot
  u_foot_max: number;
  v_ball_max: number;
  v_ball_mult: number;
  sigma_angle_deg: number;
  sigma_v: number;
  curve_rad_s: number;
  // pass
  pass_speed_min: number;
  pass_speed_max: number;
  pass_cone_deg: number;
  pass_dmax: number;
  // коллизии / масса
  mass: number;
  effective_mass_mult: number;
  // GK
  react_s: number;
  reach_max: number;
  catch_speed: number;
  parry_speed: number;
  dive_speed: number;
  // слабая нога
  weak_foot_mult: number;
}

// ─────────────────────────────── Скалирование ───────────────────────────────

/** Нормализованный stat t = (stat - 1) / 98 (канон для статов без attributes-входа). */
function statT(stat: number): number {
  return (clamp(stat, 1, 99) - 1) / 98;
}

/** Кривая стата: base + range * t^gamma (канон S(X)). Применяется ТОЛЬКО при бакинге. */
function statCurve(stat: number, base: number, range: number, gamma: number): number {
  const t = statT(stat);
  return base + range * math.pow(t, gamma);
}

/** Проверка/кламп статов в 1..99. Возвращает очищенную копию (или null при пустых). */
function sanitizeStats(stats: PlayerStatMap, statNames: string[]): PlayerStatMap {
  const out: PlayerStatMap = {};
  for (const name of statNames) {
    const raw = stats[name];
    if (!typeIs(raw, "number") || !math.isfinite(raw)) {
      error("statResolver: отсутствует или не число stat " + name);
    }
    out[name] = clamp(raw, 1, 99);
  }
  return out;
}

/** Достаёт traits-эффекты как Record<string, number> из gameplay.roles_and_traits.traits[id].effects. */
function traitEffects(cfg: ImmutableConfig, traitIds: string[]): Record<string, number> {
  const acc: Record<string, number> = {};
  const raw = (cfg.gameplay as unknown as Record<string, unknown>);
  const rolesAndTraits = cfgObject(raw["roles_and_traits"]);
  const traitsObj = cfgObject(rolesAndTraits ? rolesAndTraits["traits"] : undefined);
  if (!traitsObj) return acc;
  for (const id of traitIds) {
    const t = cfgObject(traitsObj[id]);
    if (!t) continue;
    const effects = cfgObject(t["effects"]);
    if (!effects) continue;
    for (const key of objectKeys(effects)) {
      const n = cfgNumber(effects[key]);
      if (n !== undefined) acc[key] = (acc[key] ?? 1) * (strEndsWith(key, "_add") || strEndsWith(key, "_restore") ? 0 : 1) + n;
    }
  }
  return acc;
}

// ─────────────────────────────── Главная функция ───────────────────────────────

/**
 * Запекает PlayerSpec в CachedPlayerPhysics. Все кривые/множители применяются один раз здесь;
 * результат — плоский кэш готовых чисел. Детерминирована (без RNG/времени).
 */
export function bakePlayerProfile(
  cfg: ImmutableConfig,
  playerSpec: PlayerSpec,
  controlPreset: ControlPreset,
  tempo: TempoPreset,
  env: BakeEnvironment,
  featureFlags: FeatureFlags,
): CachedPlayerPhysics {
  void featureFlags; // MVP: все флаги false; ядро не читает косметику/мутации.

  // ── Сырые секции конфига ──
  const gameplay = cfg.gameplay as unknown as Record<string, unknown>;
  const playerRaw = cfg.player as unknown as Record<string, unknown>;
  const statScaling = cfgObject(gameplay["stat_scaling"]);
  const attributes = cfgObject(statScaling ? statScaling["attributes"] : undefined);
  const ballAssistScaling = cfgObject(statScaling ? statScaling["ball_assist_scaling"] : undefined);
  const rolesAndTraits = cfgObject(gameplay["roles_and_traits"]);
  const roles = cfgObject(rolesAndTraits ? rolesAndTraits["roles"] : undefined);
  const traits = cfgObject(rolesAndTraits ? rolesAndTraits["traits"] : undefined);
  const hardCaps = cfgObject(rolesAndTraits ? rolesAndTraits["hard_caps"] : undefined);

  const presets = cfgObject(gameplay["gameplay_presets"]);
  const controlPresets = cfgObject(presets ? presets["control_presets"] : undefined);
  const tempoPresets = cfgObject(presets ? presets["tempo_presets"] : undefined);
  const control = cfgObject(controlPresets ? controlPresets[controlPreset] : undefined);
  const tempoPreset = cfgObject(tempoPresets ? tempoPresets[tempo] : undefined);
  const ballAssist = cfgObject(control ? control["ball_assist"] : undefined);

  // ── Справочные базы player.json (дефолтный пресет; НЕ магия — из cfg) ──
  const statsObj = cfgObject(playerRaw["stats"]);
  const defaultStats = cfgObject(statsObj ? statsObj["default"] : undefined);
  const refDefaults = cfgObject(playerRaw["_reference_defaults"]);
  const speedsRef = cfgObject(refDefaults ? refDefaults["speeds"] : undefined);
  const accelRef = cfgObject(refDefaults ? refDefaults["accel"] : undefined);
  const decelRef = cfgObject(refDefaults ? refDefaults["decel"] : undefined);
  const omegaRef = cfgObject(refDefaults ? refDefaults["omega"] : undefined);
  const staminaRef = cfgObject(refDefaults ? refDefaults["stamina"] : undefined);
  const kickRef = cfgObject(refDefaults ? refDefaults["kick"] : undefined);
  const dribbleRaw = cfgObject(playerRaw["dribble"]);
  const gkRaw = cfgObject(playerRaw["gk"]);
  const passRaw = cfgObject(playerRaw["pass"]);

  // ── Список 20 статов (из player.json.stats.blocks, сведён в массив) ──
  const statNames: string[] = [];
  const blocks = cfgObject(statsObj ? statsObj["blocks"] : undefined);
  if (blocks) {
    for (const blockKey of objectKeys(blocks)) {
      const arr = blocks[blockKey];
      if (isArray(arr)) {
        for (const name of arr) if (typeIs(name, "string") && statNames.indexOf(name) < 0) statNames.push(name);
      }
    }
  }

  const stats = sanitizeStats(playerSpec.stats, statNames.size() > 0 ? statNames : objectKeys(playerSpec.stats));
  const defaultStat = (name: string): number => (defaultStats ? cfgNumber(defaultStats[name]) ?? 75 : 75);
  const s = (name: string): number => (typeIs(stats[name], "number") ? stats[name] : defaultStat(name));

  // ── Ключевые константы скалирования ──
  const gamma = cfgRequireNumber(statScaling, "stat_curve_gamma", "gameplay.stat_scaling");
  const hardCapVMax = cfgRequireNumber(hardCaps, "max_sprint_speed_mps", "gameplay.roles_and_traits.hard_caps");
  const hardCapDamping = cfgRequireNumber(hardCaps, "max_first_touch_damping", "gameplay.roles_and_traits.hard_caps");
  const hardCapMassMult = cfgRequireNumber(hardCaps, "max_effective_mass_mult", "gameplay.roles_and_traits.hard_caps");
  const minShotSpread = cfgRequireNumber(hardCaps, "min_shot_spread_deg", "gameplay.roles_and_traits.hard_caps");

  // ── Attributes-входы (gameplay.stat_scaling.attributes.*) ──
  const attr = (name: string): { base: number; range: number } | undefined => {
    const a = cfgObject(attributes ? attributes[name] : undefined);
    if (!a) return undefined;
    const base = cfgNumber(a["base"]);
    const range = cfgNumber(a["range"]);
    if (base === undefined || range === undefined) return undefined;
    return { base, range };
  };

  // ── Базовые скорости (справочные) ──
  const baseWalk = cfgRequireNumber(speedsRef, "walk", "player._reference_defaults.speeds");
  const baseJog = cfgRequireNumber(speedsRef, "jog", "player._reference_defaults.speeds");
  const baseRun = cfgRequireNumber(speedsRef, "run", "player._reference_defaults.speeds");
  const baseSprint = cfgRequireNumber(speedsRef, "sprint", "player._reference_defaults.speeds");
  const baseSprintMax = cfgRequireNumber(speedsRef, "sprint_max", "player._reference_defaults.speeds");

  // ── sprint_speed: attributes-вход побеждает справочную базу ──
  const sprintAttr = attr("sprint_speed");
  const sprintRaw = sprintAttr ? statCurve(s(sprintAttr ? "sprint_speed" : "sprint_speed"), sprintAttr.base, sprintAttr.range, gamma) : baseSprintMax;

  // ── role / trait множители на физические выходы ──
  let multSprint = 1;
  let multAccel = 1;
  let multStaminaDrain = 1;
  let multEffectiveMass = 1;
  let multStability = 1;
  let multTurnAccel = 1;
  let multPassSpread = 1;
  let multFirstTouch = 1;
  let multShotSpread = 1;
  let multShotPower = 1;
  let multJumping = 1;

  // role stat_mults (по preferredRoles)
  for (const roleId of playerSpec.preferredRoles) {
    const r = cfgObject(roles ? roles[roleId] : undefined);
    const m = cfgObject(r ? r["stat_mults"] : undefined);
    if (!m) continue;
    const g = (k: string): number | undefined => cfgNumber(m[k]);
    const ms = g("sprint_speed"); if (ms !== undefined) multSprint *= ms;
    const ma = g("acceleration"); if (ma !== undefined) multAccel *= ma;
    const md = g("stamina_drain"); if (md !== undefined) multStaminaDrain *= md;
    const me = g("effective_mass"); if (me !== undefined) multEffectiveMass *= me;
    const mst = g("stability"); if (mst !== undefined) multStability *= mst;
    const mt = g("turn_accel"); if (mt !== undefined) multTurnAccel *= mt;
    const mp = g("pass_spread"); if (mp !== undefined) multPassSpread *= mp;
    const mf = g("first_touch_damping"); if (mf !== undefined) multFirstTouch *= mf;
    const msh = g("shot_spread"); if (msh !== undefined) multShotSpread *= msh;
    const msp = g("shot_power"); if (msp !== undefined) multShotPower *= msp;
    const mj = g("jumping"); if (mj !== undefined) multJumping *= mj;
  }

  // traits effects (числовые эффекты на физику)
  const tEff = traitEffects(cfg, playerSpec.traits);
  const tGet = (k: string, def: number): number => cfgNumber(tEff[k]) ?? def;
  const effectiveMassTrait = tGet("effective_mass_mult", 1);
  const stabilityTrait = tGet("stability_mult", 1);
  const firstTouchAdd = tGet("first_touch_damping_add", 0);
  const firstTouchDampingTraitMult = tGet("first_touch_damping_mult", 1);
  const turnSlipAdd = tGet("turn_slip_angle_add_deg", 0);
  const driftSlipMult = tGet("drift_slip_mult", 1);
  const magnusSpinMult = tGet("magnus_spin_mult", 1);
  const shotSpreadMult = tGet("shot_spread_mult", 1);
  const clearSpeedMult = tGet("clear_speed_mult", 1);
  const pushImpulseMult = tGet("push_impulse_mult", 1);
  const fatiguePenaltyMult = tGet("fatigue_penalty_mult", 1);

  // ── tempo множители ──
  const tempoSpeedMult = cfgRequireNumber(tempoPreset, "player_speed_mult", "gameplay.gameplay_presets.tempo_presets." + tempo);
  const tempoStaminaDrainMult = cfgRequireNumber(tempoPreset, "stamina_drain_mult", "gameplay.gameplay_presets.tempo_presets." + tempo);

  // ── Скорости (с role/trait/tempo множителями и hard cap) ──
  const sprintScaled = sprintRaw * multSprint * tempoSpeedMult;
  const v_max = math.min(sprintScaled, hardCapVMax);
  // интерполяция остальных гейтов от базы к v_max
  const v_walk = baseWalk * tempoSpeedMult;
  const v_jog = baseJog * tempoSpeedMult;
  const v_run = baseRun * tempoSpeedMult;
  const v_sprint = math.min(baseSprint * multSprint * tempoSpeedMult, v_max);

  // ── Ускорение/замедление ──
  const accelAttr = attr("acceleration");
  const a0 = (accelAttr ? statCurve(s("acceleration"), accelAttr.base, accelAttr.range, gamma) : cfgRequireNumber(accelRef, "sprint", "player._reference_defaults.accel")) * multAccel;
  const brakeMultBase = cfgRequireNumber(decelRef, "brake_mult", "player._reference_defaults.decel");
  const sprintBrakeMult = cfgRequireNumber(cfgObject(control ? control["player_inertia"] : undefined), "sprint_braking_decel_mult", "gameplay.gameplay_presets.control_presets." + controlPreset + ".player_inertia");
  const decel = cfgRequireNumber(decelRef, "sprint", "player._reference_defaults.decel") * sprintBrakeMult;
  const brake_mult = brakeMultBase * sprintBrakeMult;

  const aLatBase = cfgRequireNumber(refDefaults, "a_lat", "player._reference_defaults");
  const agilityAttr = attr("agility");
  const agilityMult = agilityAttr ? statCurve(s("agility"), agilityAttr.base, agilityAttr.range, gamma) : 1;
  const a_lat = aLatBase * agilityMult;
  const strafeRef = cfgObject(refDefaults ? refDefaults["strafe"] : undefined);
  const backpedalRef = cfgObject(refDefaults ? refDefaults["backpedal"] : undefined);
  const strafe_mult = cfgRequireNumber(strafeRef, "run", "player._reference_defaults.strafe");
  const backpedal_mult = cfgRequireNumber(backpedalRef, "run", "player._reference_defaults.backpedal");

  const omega: OmegaCurve = {
    base_deg_s: cfgRequireNumber(omegaRef, "base_deg_s", "player._reference_defaults.omega") * multTurnAccel,
    v_ref: cfgRequireNumber(omegaRef, "v_ref", "player._reference_defaults.omega"),
    exp: cfgRequireNumber(omegaRef, "exp", "player._reference_defaults.omega"),
  };

  // ── Stamina ──
  const staminaAttr = attr("stamina");
  const drainMultBase = staminaAttr ? statCurve(s("stamina"), staminaAttr.base, staminaAttr.range, gamma) : 1;
  const drainMult = drainMultBase * multStaminaDrain * tempoStaminaDrainMult;
  const staminaMax = cfgRequireNumber(staminaRef, "max", "player._reference_defaults.stamina");
  const regenArr = cfgNumberArray(staminaRef ? staminaRef["regen"] : undefined);
  const drainSprint = cfgRequireNumber(staminaRef, "drain_sprint", "player._reference_defaults.stamina") * drainMult;
  const drainRun = cfgRequireNumber(staminaRef, "drain_run", "player._reference_defaults.stamina") * drainMult;
  const drainJog = cfgRequireNumber(staminaRef, "drain_jog", "player._reference_defaults.stamina") * drainMult;
  const fatigueThreshold = cfgRequireNumber(statScaling, "fatigue_threshold", "gameplay.stat_scaling");
  const fatigueMaxPenalty = cfgRequireNumber(statScaling, "fatigue_max_penalty", "gameplay.stat_scaling") * fatiguePenaltyMult;

  // ── Dribble / первое касание (ball_assist из control_presets) ──
  const magnetForceCfg = cfgRequireNumber(ballAssist, "dribble_magnet_force", "gameplay.gameplay_presets.control_presets." + controlPreset + ".ball_assist");
  // pro → 0.0 независимо от stat (контракт DoD #3): сила магнита принудительно нулевая.
  const magnet_force = controlPreset === "pro" ? 0.0 : magnetForceCfg;
  const leash_radius = cfgRequireNumber(ballAssist, "dribble_leash_radius_m", "gameplay.gameplay_presets.control_presets." + controlPreset + ".ball_assist");
  const target_offset = cfgRequireNumber(ballAssist, "dribble_target_offset_m", "gameplay.gameplay_presets.control_presets." + controlPreset + ".ball_assist");

  const dampingCfg = cfgRequireNumber(ballAssist, "first_touch_damping", "gameplay.gameplay_presets.control_presets." + controlPreset + ".ball_assist");
  const firstTouchStatWeight = cfgRequireNumber(ballAssistScaling, "first_touch_stat_weight", "gameplay.stat_scaling.ball_assist_scaling");
  const firstTouchShieldBonus = cfgRequireNumber(ballAssistScaling, "first_touch_shield_bonus", "gameplay.stat_scaling.ball_assist_scaling");
  const firstTouchStat = (s("ball_control") - 1) / 98; // 0..1
  let first_touch_damping = dampingCfg + (firstTouchStat * firstTouchStatWeight) * firstTouchShieldBonus;
  first_touch_damping = first_touch_damping * firstTouchDampingTraitMult * multFirstTouch + firstTouchAdd;
  first_touch_damping = math.min(first_touch_damping, hardCapDamping);

  const turn_slip_angle_deg = cfgRequireNumber(ballAssist, "turn_slip_angle_deg", "gameplay.gameplay_presets.control_presets." + controlPreset + ".ball_assist") + turnSlipAdd;
  const turn_slip_speed_threshold = cfgRequireNumber(ballAssist, "turn_slip_speed_threshold_mps", "gameplay.gameplay_presets.control_presets." + controlPreset + ".ball_assist");
  const slip_cooldown_s = cfgRequireNumber(ballAssist, "slip_cooldown_sec", "gameplay.gameplay_presets.control_presets." + controlPreset + ".ball_assist");

  const lose_dist = cfgRequireNumber(dribbleRaw, "lose_dist", "player.dribble");
  const knockOnArr = cfgNumberArray(dribbleRaw ? dribbleRaw["knock_on_speed"] : undefined);
  const knock_on_speed_min = knockOnArr[0] ?? 8.5;
  const knock_on_speed_max = knockOnArr[1] ?? 11.5;
  const trap_max_rel_speed = cfgRequireNumber(dribbleRaw, "trap_max_rel_speed", "player.dribble");

  // ── Kick / shot ──
  const shotPowerAttr = attr("shot_power");
  const vBallMaxCfg = cfgRequireNumber(kickRef, "v_ball_max", "player._reference_defaults.kick");
  const vBallMult = cfgRequireNumber(kickRef, "v_ball_mult", "player._reference_defaults.kick");
  const v_ball_max = shotPowerAttr
    ? statCurve(s("shot_power"), shotPowerAttr.base, shotPowerAttr.range, gamma) * multShotPower
    : vBallMaxCfg * multShotPower;
  const u_foot_max = v_ball_max / vBallMult;

  const sigmaAngleArr = cfgNumberArray(kickRef ? kickRef["sigma_angle_deg"] : undefined);
  const finishingAttr = attr("finishing");
  const sigmaAngleBase = finishingAttr
    ? statCurve(s("finishing"), finishingAttr.base, finishingAttr.range, gamma)
    : (sigmaAngleArr[1] ?? 6);
  const sigma_angle_deg = math.max(sigmaAngleBase * multShotSpread * shotSpreadMult, minShotSpread);
  const sigma_v = cfgRequireNumber(kickRef, "sigma_v", "player._reference_defaults.kick");

  const curveAttr = attr("curve");
  const curveBase = cfgRequireNumber(kickRef, "k_spin", "player._reference_defaults.kick");
  const curve_rad_s = (curveAttr ? statCurve(s("curve"), curveAttr.base, curveAttr.range, gamma) : curveBase) * magnusSpinMult;

  // ── Pass ──
  const passSpeedArr = cfgNumberArray(passRaw ? passRaw["speed"] : undefined);
  const pass_speed_min = passSpeedArr[0] ?? 6.5;
  const pass_speed_max = passSpeedArr[1] ?? 16;
  const assistPass = cfgObject(playerRaw["assist_pass"]);
  const coneDeg = cfgObject(assistPass ? assistPass["cone_deg"] : undefined);
  const pass_cone_deg = (cfgRequireNumber(coneDeg, "ground", "player.assist_pass.cone_deg") * multPassSpread);
  const dmax = cfgObject(assistPass ? assistPass["dmax"] : undefined);
  const pass_dmax = cfgRequireNumber(dmax, "ground", "player.assist_pass.dmax");

  // ── Масса / эффективная масса ──
  const strengthAttr = attr("strength");
  const strengthMult = strengthAttr ? statCurve(s("strength"), strengthAttr.base, strengthAttr.range, gamma) : 1;
  const massBase = cfgRequireNumber(playerRaw, "mass", "player");
  const gkMassBase = cfgRequireNumber(playerRaw, "gk_mass", "player");
  const mass = (playerSpec.role === "GK" ? gkMassBase : massBase) * strengthMult;
  const collisionPhysics = cfgObject((cfg.gameplay as unknown as Record<string, unknown>)["collision_physics"]);
  const effMassScaling = cfgObject(collisionPhysics ? collisionPhysics["effective_mass_scaling"] : undefined);
  const effMassBase = cfgRequireNumber(effMassScaling, "base_mult", "gameplay.collision_physics.effective_mass_scaling");
  const effMassStrengthWeight = cfgRequireNumber(effMassScaling, "strength_weight", "gameplay.collision_physics.effective_mass_scaling");
  let effective_mass_mult = effMassBase + strengthMult * effMassStrengthWeight;
  effective_mass_mult *= multEffectiveMass * effectiveMassTrait * stabilityTrait;
  effective_mass_mult = math.min(effective_mass_mult, hardCapMassMult);

  // ── GK ──
  const reactRange = cfgNumberArray(gkRaw ? gkRaw["react_range"] : undefined);
  const reactBase = cfgRequireNumber(gkRaw, "react_s", "player.gk");
  const gkReflexAttr = attr("gk_reflexes");
  const react_s = gkReflexAttr
    ? statCurve(s("gk_reflexes"), gkReflexAttr.base, gkReflexAttr.range, gamma)
    : reactBase;
  const reach_max = cfgRequireNumber(gkRaw, "reach_max", "player.gk");
  const catch_speed = cfgRequireNumber(gkRaw, "catch_speed", "player.gk");
  const parry_speed = cfgRequireNumber(gkRaw, "parry_speed", "player.gk");
  const diveSpeedArr = cfgNumberArray(gkRaw ? gkRaw["dive_speed"] : undefined);
  const dive_speed = diveSpeedArr[1] ?? 6.8;

  // ── Слабая нога ──
  const weakFootMult = weakFootMultiplier(cfg, playerSpec.preferredFoot, playerSpec.weakFoot);

  return {
    v_walk,
    v_jog,
    v_run,
    v_sprint,
    v_max,
    a0,
    decel,
    brake_mult,
    a_lat,
    strafe_mult,
    backpedal_mult,
    omega,
    stamina_max: staminaMax,
    drain_sprint: drainSprint,
    drain_run: drainRun,
    drain_jog: drainJog,
    regen_low: regenArr[0] ?? 0.8,
    regen_high: regenArr[1] ?? 2.5,
    sprint_low: cfgRequireNumber(staminaRef, "sprint_low", "player._reference_defaults.stamina"),
    sprint_low_mult: cfgRequireNumber(staminaRef, "sprint_low_mult", "player._reference_defaults.stamina"),
    fatigue_threshold: fatigueThreshold,
    fatigue_max_penalty: fatigueMaxPenalty,
    magnet_force,
    leash_radius,
    target_offset,
    first_touch_damping,
    turn_slip_angle_deg,
    turn_slip_speed_threshold,
    slip_cooldown_s,
    lose_dist,
    knock_on_speed_min,
    knock_on_speed_max,
    trap_max_rel_speed,
    u_foot_max,
    v_ball_max,
    v_ball_mult: vBallMult,
    sigma_angle_deg,
    sigma_v,
    curve_rad_s,
    pass_speed_min,
    pass_speed_max,
    pass_cone_deg,
    pass_dmax,
    mass,
    effective_mass_mult,
    react_s,
    reach_max,
    catch_speed,
    parry_speed,
    dive_speed,
    weak_foot_mult: weakFootMult,
  };
}

// ─────────────────────────────── Слабая нога ───────────────────────────────

/** Множитель слабой ноги: [0]=pass, [1]=shot из player.json.stats.foot.weak_foot_penalty. */
export function weakFootMultiplier(cfg: ImmutableConfig, preferredFoot: ActiveFoot, weakFoot: number): number {
  if (preferredFoot === "both" || weakFoot >= 5) return 1;
  const statsObj = cfgObject((cfg.player as unknown as Record<string, unknown>)["stats"]);
  const foot = cfgObject(statsObj ? statsObj["foot"] : undefined);
  const penalty = cfgObject(foot ? foot["weak_foot_penalty"] : undefined);
  const key = tostring(math.max(1, math.min(5, math.floor(weakFoot))));
  const arr = cfgNumberArray(penalty ? penalty[key] : undefined);
  return arr[1] ?? 1; // [1] = shot multiplier
}

/** Множитель для пасов слабой ногой (отдельный вызов, [0] = pass). */
export function weakFootPassMultiplier(cfg: ImmutableConfig, preferredFoot: ActiveFoot, weakFoot: number): number {
  if (preferredFoot === "both" || weakFoot >= 5) return 1;
  const statsObj = cfgObject((cfg.player as unknown as Record<string, unknown>)["stats"]);
  const foot = cfgObject(statsObj ? statsObj["foot"] : undefined);
  const penalty = cfgObject(foot ? foot["weak_foot_penalty"] : undefined);
  const key = tostring(math.max(1, math.min(5, math.floor(weakFoot))));
  const arr = cfgNumberArray(penalty ? penalty[key] : undefined);
  return arr[0] ?? 1; // [0] = pass multiplier
}

export { clamp01 };
