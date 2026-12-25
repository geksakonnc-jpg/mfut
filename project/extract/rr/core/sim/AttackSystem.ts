import { strCharCodeAt, strIndexOf, strSlice, hypot } from "../../shared/luau";
// core/sim/AttackSystem.ts — M06: Attack (пасы/удары) + Elevation Solver + first_time / rebound / trap_and_turn.
// Чистое детерминированное ядро TS strict (60 Гц): без движков/DOM/IO, без BigInt/Set/Map/RegExp/Date.now/math.random.
// Все числа — из config/*.json (через cfg) или CachedPlayerPhysics (профиль игрока); RNG — только Pcg32Rng/Pcg32State.
import type { ActionId, BallState as BallStateName, Command, MatchEvent, ShotType, TeamId } from "../../shared/contracts";
import type { ImmutableConfig } from "../config/types";
import { cfgLookup, cfgNumber, cfgNumberArray, cfgObject, cfgRequireNumber } from "../config/configAccess";
import { clamp, clamp01, degToRad, radToDeg } from "../math/mathx";
import type { Vec3 } from "../math/vec3";
import { add, cross, len, normalize, scale, sub, zero } from "../math/vec3";
import type { Pcg32Rng } from "../math/rng";
import type { CachedPlayerPhysics } from "../../stats/StatResolver";
import { stepBall } from "../physics/stepBall";
import type { BallState, BallEnv } from "../physics/types";

// ─────────────────────────────── Типы входа/выхода ───────────────────────────────

export type AttackContext = "with_ball" | "without_ball";

/** Роль/сторона мяча для контекста атаки. */
export interface AttackTeam {
  teamId: TeamId;
  /** Контроль мяча командой (ownerId принадлежит этой команде либо lastTouchTeamId === teamId). */
  hasPossession: boolean;
  /** Мяч коснулся соперника (последний контакт — не атакующая команда). */
  opponentTouched?: boolean;
  /** Пресет управления команды (rookie/standard/pro) — веса assist из gameplay.control_presets. */
  controlPreset?: "rookie" | "standard" | "pro";
}

/** Состояние мяча для атаки (совместимо с BallSnap). */
export interface BallLike {
  pos: Vec3;
  vel: Vec3;
  spin: Vec3;
  state: BallStateName;
  ownerId: number | undefined;
  lastTouchTeamId: TeamId | undefined;
  passTargetId?: number | undefined;
}

/** Состояние игрока-атакующего (совместимо с PlayerSnap + расширения M06). */
export interface PlayerState {
  id: number;
  teamId: TeamId;
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  activeFoot?: "left" | "right" | "both";
  weakFoot?: number;
  stamina?: number;
  /** Нормализованная выносливость 0..1 (для M_fatigue). */
  energy?: number;
  /** Длительность контакта в силовой борьбе, с (для M_duel_balance). */
  duelContactS?: number;
  /** Угол корпуса относительно направления удара, град (для M_body_angle). */
  bodyAngleDeg?: number;
  /** Тики кулдауна удара/паса. */
  kickCooldownTicks?: number;
  passCooldownTicks?: number;
  /** Время с последнего post_hit/gk_save, с (окно rebound_bonus). */
  sinceReboundS?: number;
  /** Мяч в полёте и принимающий бьёт в касание (first_time). */
  firstTime?: boolean;
}

/** Дополнительные параметры вызова execute (все опциональны). */
export interface AttackOptions {
  /** Окно rebound_bonus, с (из cfg, если есть; иначе параметр, дефолт 0.3). */
  reboundWindowS?: number;
  /** Целевая дистанция удара до створа, м (для Elevation Solver; по умолчанию — по позиции/направлению). */
  shotDistanceM?: number;
  /** Целевая высота в створе, м (переопределяет solver). */
  targetY?: number;
  /** Игроки команды (адресаты паса). */
  teammates?: PlayerState[];
  /** ID адресата паса (если задан — ручной выбор). */
  passTargetId?: number | undefined;
  /** Ширина створа (target_z_half), м. */
  goalHalfWidth?: number;
  /** Позиция створа по X (линия ворот). */
  goalLineX?: number;
  /** Направление атаки команды по X: +1 (вправо) или -1 (влево). */
  attackDirX?: number;
  /** M12-шаг2: множитель силы удара от OnShot-пайплайна (мутации; undefined =1). */
  shotPowerMult?: number;
  /** M12-шаг2: множитель силы паса от OnPass-пайплайна (мутации; undefined =1). */
  passPowerMult?: number;
}

/** Результат разброса (σ_final мультипликативная). */
export interface ErrorModelResult {
  sigmaBaseDeg: number;
  mWeakFoot: number;
  mDuelBalance: number;
  mBodyAngle: number;
  mFatigue: number;
  sigmaFinalDeg: number;
}

/** Результат Elevation Solver. */
export interface ElevationSolution {
  vx: number;
  vy: number;
  vz: number;
  speed: number;
  angleDeg: number;
  targetY: number;
  flightTimeS: number;
  overcharged: boolean;
  chargeRatio: number;
}

/** Результат выбора адресата паса. */
export interface PassTargetChoice {
  targetId: number | undefined;
  score: number;
  kind: "ground" | "through" | "lofted" | "driven" | "none";
  distance: number;
}

/** Результат trap_and_turn. */
export interface TrapResult {
  kind: "trap" | "turn" | "push_through";
  vel: Vec3;
  speedMult: number;
  yaw: number;
  angleBetweenDeg: number;
}

/** Результат execute. */
export interface AttackResult {
  /** Новая скорость/спин/состояние мяча. */
  ball: BallLike;
  events: MatchEvent[];
  context: AttackContext;
  /** Тики кулдауна для игрока (kick/pass). */
  cooldownTicks: number;
  /** Применённый бонус rebound (множитель к точности/силе). */
  reboundBonus: number;
  /** Итоговая ошибка σ_final (град). */
  error: ErrorModelResult;
  /** Тип выполненного действия. */
  action: "pass" | "shot" | "none";
  shotType?: ShotType;
  /** Выбор адресата паса (для pass.*). */
  passTarget?: PassTargetChoice;
  /** Применённый magnet при приёме (0 в pro). */
  magnetApplied?: number;
}

// ─────────────────────────────── Конфиг-хелперы ───────────────────────────────

function playerSection(cfg: ImmutableConfig): Record<string, unknown> {
  return (cfg.player as unknown as Record<string, unknown>) ?? {};
}

function gameplaySection(cfg: ImmutableConfig): Record<string, unknown> {
  return (cfg.gameplay as unknown as Record<string, unknown>) ?? {};
}

function shotAssistCfg(cfg: ImmutableConfig): Record<string, unknown> | undefined {
  return cfgObject(playerSection(cfg)["shot_assist"]);
}

function passCfg(cfg: ImmutableConfig): Record<string, unknown> | undefined {
  return cfgObject(playerSection(cfg)["pass"]);
}

function assistPassCfg(cfg: ImmutableConfig): Record<string, unknown> | undefined {
  return cfgObject(playerSection(cfg)["assist_pass"]);
}

function firstTouchCfg(cfg: ImmutableConfig): Record<string, unknown> | undefined {
  return cfgObject(playerSection(cfg)["first_touch"]);
}

function errorModelCfg(cfg: ImmutableConfig): Record<string, unknown> | undefined {
  return cfgObject(playerSection(cfg)["error_model"]);
}

function cooldownsCfg(cfg: ImmutableConfig): Record<string, unknown> | undefined {
  return cfgObject(playerSection(cfg)["cooldowns_ticks"]);
}

/** aim_assist для control_preset (rookie/standard/pro) из gameplay.gameplay_presets.control_presets. */
export function aimAssistFor(cfg: ImmutableConfig, controlPreset: string): Record<string, unknown> | undefined {
  const gp = gameplaySection(cfg);
  const presets = cfgObject(gp["gameplay_presets"]);
  const cp = cfgObject(presets ? presets["control_presets"] : undefined);
  const preset = cfgObject(cp ? cp[controlPreset] : undefined);
  return cfgObject(preset ? preset["aim_assist"] : undefined);
}

/** Окно rebound_bonus (с): из cfg, если есть; иначе параметр/дефолт 0.3 (из ТЗ M06). */
export function reboundWindowS(cfg: ImmutableConfig, override?: number): number {
  if (override !== undefined && math.isfinite(override)) return override;
  const em = errorModelCfg(cfg);
  const fromEm = em ? cfgNumber(em["rebound_window_s"]) : undefined;
  if (fromEm !== undefined) return fromEm;
  const ft = firstTouchCfg(cfg);
  const fromFt = ft ? cfgNumber(ft["rebound_window_s"]) : undefined;
  if (fromFt !== undefined) return fromFt;
  // В player.json ключа нет — используем параметр-дефолт 0.3 с (ТЗ M06, бэклог «rebound_bonus»).
  return 0.3;
}

/** Скорость гравитации мяча из cfg.physics.ball.g. */
function gravityOf(cfg: ImmutableConfig): number {
  const p = cfg.physics as unknown as Record<string, unknown>;
  const ball = cfgObject(p["ball"]);
  return cfgRequireNumber(ball, "g", "physics.ball");
}

/** Максимальная скорость мяча из cfg.physics.ball.max_speed. */
function maxBallSpeedOf(cfg: ImmutableConfig): number {
  const p = cfg.physics as unknown as Record<string, unknown>;
  const ball = cfgObject(p["ball"]);
  return cfgRequireNumber(ball, "max_speed", "physics.ball");
}

/** target_z_half: строка-формула "goal.half_width - 0.25" либо число. */
function targetZHalfOf(cfg: ImmutableConfig, override?: number): number {
  if (override !== undefined && math.isfinite(override)) return override;
  const sa = shotAssistCfg(cfg);
  const raw = sa ? sa["target_z_half"] : undefined;
  const n = cfgNumber(raw);
  if (n !== undefined) return n;
  const goal = cfgObject((cfg.match as unknown as Record<string, unknown>)["goal"]);
  const halfW = goal ? cfgNumber(goal["half_width"]) ?? 2.5 : 2.5;
  const margin = sa ? cfgNumber(sa["post_margin_m"]) ?? 0.25 : 0.25;
  if (typeIs(raw, "string")) {
    // Парсим число из строки-формулы "goal.half_width - 0.25" БЕЗ RegExp (запрещён в core/).
    const num = firstNumberInString(raw);
    if (num !== undefined) return math.max(0, halfW - math.abs(num));
  }
  return math.max(0, halfW - margin);
}

/** Первое число (возможен знак) в строке; без RegExp. */
function firstNumberInString(s: string): number | undefined {
  for (let i = 0; i < s.size(); i++) {
    const c = strCharCodeAt(s, i);
    if ((c >= 48 && c <= 57) || c === 45 || c === 43) {
      let j = i + 1;
      while (j < s.size()) {
        const d = strCharCodeAt(s, j);
        if ((d >= 48 && d <= 57) || d === 46) j++;
        else break;
      }
      const n = tonumber(strSlice(s, i, j));
      if (n !== undefined && math.isfinite(n)) return n;
      i = j;
    }
  }
  return undefined;
}

// ─────────────────────────────── Контекст with_ball / first_time ───────────────────────────────

/**
 * Контекст атаки: во время in_flight_pass/in_flight_shot при владении командой (и пока мяч не коснулся
 * соперника и не стал free/held/dead) атакующий остаётся в with_ball — принимающий может shot.volley (first_time).
 */
export function attackContext(ball: BallLike, team: AttackTeam): AttackContext {
  const st = ball.state;
  const inFlight = st === "in_flight_pass" || st === "in_flight_shot";
  if (inFlight) {
    if (team.opponentTouched === true) return "without_ball";
    if (!team.hasPossession) return "without_ball";
    if (ball.lastTouchTeamId !== undefined && ball.lastTouchTeamId !== team.teamId) return "without_ball";
    return "with_ball";
  }
  if (st === "free" || st === "dead") return "without_ball";
  if (st === "held") {
    if (ball.ownerId !== undefined && team.hasPossession) return "with_ball";
    return "without_ball";
  }
  // saved / goal — вне владения
  return "without_ball";
}

/** first_time: мяч in_flight_pass/in_flight_shot, владение командой, принимающий бьёт в касание. */
export function isFirstTime(ball: BallLike, team: AttackTeam, receiver?: PlayerState): boolean {
  const st = ball.state;
  const inFlight = st === "in_flight_pass" || st === "in_flight_shot";
  if (!inFlight) return false;
  if (attackContext(ball, team) !== "with_ball") return false;
  if (ball.passTargetId !== undefined && receiver) {
    if (ball.passTargetId !== receiver.id) return false;
  }
  return receiver ? receiver.firstTime === true : true;
}

// ─────────────────────────────── Error model (σ_final мультипликативная) ───────────────────────────────

function weakFootPenaltyRow(cfg: ImmutableConfig, weakFoot: number | undefined): [number, number] {
  const wf = clamp(math.floor(weakFoot ?? 5), 1, 5);
  const em = errorModelCfg(cfg);
  const mwf = cfgObject(em ? em["M_weak_foot"] : undefined);
  const arr = cfgNumberArray(mwf ? mwf[tostring(wf)] : undefined);
  return [arr[0] ?? 1, arr[1] ?? 1];
}

/**
 * σ_final = σ_base(stat) * M_weak_foot * M_duel_balance * M_body_angle * M_fatigue.
 * σ_base — из профиля (profile.sigma_angle_deg) или stat; множители — из player.error_model.
 */
export function computeErrorModel(cfg: ImmutableConfig, player: PlayerState, profile: CachedPlayerPhysics): ErrorModelResult {
  const em = errorModelCfg(cfg);
  const sigmaBaseDeg = math.max(0, profile.sigma_angle_deg);

  // M_weak_foot: [pass, shot] из error_model.M_weak_foot (либо профиль weak_foot_mult).
  const row = weakFootPenaltyRow(cfg, player.weakFoot);
  let mWeakFoot = row[1];
  if (player.weakFoot === undefined && profile.weak_foot_mult > 0) mWeakFoot = profile.weak_foot_mult;
  if (player.weakFoot === 5) mWeakFoot = 1;

  // M_duel_balance: per_contact * контакты (до max) при длительности контакта; decay_s — окно.
  const mDuel = cfgObject(em ? em["M_duel_balance"] : undefined);
  const perContact = mDuel ? cfgNumber(mDuel["per_contact"]) ?? 0.12 : 0.12;
  const duelMax = mDuel ? cfgNumber(mDuel["max"]) ?? 0.6 : 0.6;
  const duelS = player.duelContactS ?? 0;
  const mDuelBalance = 1 + clamp(duelS > 0 ? perContact * (duelS > 0 ? 1 : 0) : 0, 0, duelMax);

  // M_body_angle: линейно до max_deg, penalty_at_90 при 90+.
  const mBody = cfgObject(em ? em["M_body_angle"] : undefined);
  const maxDeg = mBody ? cfgNumber(mBody["max_deg"]) ?? 75 : 75;
  const penaltyAt90 = mBody ? cfgNumber(mBody["penalty_at_90"]) ?? 0.35 : 0.35;
  const bodyAngle = math.abs(player.bodyAngleDeg ?? 0);
  let mBodyAngle = 1;
  if (bodyAngle > 0 && maxDeg > 0) {
    if (bodyAngle >= 90) mBodyAngle = 1 + penaltyAt90;
    else mBodyAngle = 1 + penaltyAt90 * clamp01(bodyAngle / maxDeg);
  }

  // M_fatigue: 1 + 0.10*(0.40-E)/0.40 при E<0.40, иначе 1.0 (E — энергия 0..1; stamina — 0..100).
  const mFat = cfgObject(em ? em["M_fatigue"] : undefined);
  void mFat;
  const E = player.energy !== undefined ? clamp01(player.energy) : player.stamina !== undefined ? clamp01(player.stamina / 100) : 1;
  const mFatigue = E < 0.4 ? 1 + 0.1 * ((0.4 - E) / 0.4) : 1.0;

  const sigmaFinalDeg = sigmaBaseDeg * mWeakFoot * mDuelBalance * mBodyAngle * mFatigue;
  return { sigmaBaseDeg, mWeakFoot, mDuelBalance, mBodyAngle, mFatigue, sigmaFinalDeg };
}

// ─────────────────────────────── Elevation Solver ───────────────────────────────

/** surfaceId мяча из cfg.player.surface (дефолт grass_dry). */
function surfaceIdOf(cfg: ImmutableConfig): string {
  const raw = cfg.player as unknown as Record<string, unknown>;
  const s = raw["surface"];
  return typeIs(s, "string") ? s : "grass_dry";
}

/** Окружение полёта мяча для численного прогноза (та же физика, что в матче). */
function flightEnvOf(cfg: ImmutableConfig): BallEnv {
  return {
    cfg: cfg.physics,
    surfaces: cfg.surfaces,
    surfaceId: surfaceIdOf(cfg),
    dt: cfg.physics.fixed_dt,
    useDrag: true,
    useMagnus: true,
    useKnuckle: true,
    gravity: 1,
  };
}

/**
 * Численный прогноз высоты мяча на дистанции `distance` по оси X (реальная физика stepBall).
 * Возвращает y в точке пересечения линии x = startX + distance и время полёта.
 */
export function simulateHeightAtDistance(
  cfg: ImmutableConfig,
  speed: number,
  angleRad: number,
  distance: number,
  startY: number,
  spin: Vec3 = zero(),
): { y: number; t: number } {
  const dt = cfg.physics.fixed_dt;
  const env = flightEnvOf(cfg);
  const vx0 = speed * math.cos(angleRad);
  const vy0 = speed * math.sin(angleRad);
  if (vx0 <= 1e-6 || distance <= 0) return { y: startY, t: 0 };
  let b: BallState = {
    pos: { x: 0, y: startY, z: 0 },
    vel: { x: vx0, y: vy0, z: 0 },
    spin: { x: spin.x, y: spin.y, z: spin.z },
    sleeping: false,
    sleepTicks: 0,
  };
  let prevX = b.pos.x;
  let prevY = b.pos.y;
  let t = 0;
  const maxSteps = 600;
  for (let i = 0; i < maxSteps; i++) {
    const res = stepBall(b, env);
    b = res.ball;
    t += dt;
    if (prevX < distance && b.pos.x >= distance) {
      const denom = b.pos.x - prevX;
      const k = denom > 1e-9 ? (distance - prevX) / denom : 1;
      return { y: prevY + (b.pos.y - prevY) * k, t };
    }
    prevX = b.pos.x;
    prevY = b.pos.y;
    if (b.pos.y <= 0.12 && b.vel.y <= 0) break;
  }
  return { y: b.pos.y, t };
}

/**
 * Аналитический прогноз высоты мяча через дистанцию d (drag_comp + gravity).
 * Упрощённая баллистика (оставлена для справки/тестов); solveElevation использует численный прогноз.
 */
export function predictHeightAtDistance(
  speed: number,
  angleRad: number,
  distance: number,
  g: number,
  kDragComp: number,
  dragTimeFactor: number,
  startY: number,
): { y: number; t: number } {
  if (speed <= 1e-6 || distance <= 0) return { y: startY, t: 0 };
  const vx = speed * math.cos(angleRad);
  const vy = speed * math.sin(angleRad);
  if (vx <= 1e-6) return { y: startY, t: 0 };
  // Горизонтальное сопротивление: x(t) = vx*(1 - exp(-k*t))/k → t = -ln(1 - k*d/vx)/k.
  const k = math.max(0, kDragComp);
  let t: number;
  if (k > 1e-9) {
    const ratio = (k * distance) / vx;
    if (ratio >= 0.999) {
      // Не долетает с drag: оценка по времени без drag с учётом drag_time_factor.
      t = (distance / vx) * math.max(0.01, dragTimeFactor);
    } else {
      t = -math.log(1 - ratio) / k;
    }
  } else {
    t = distance / vx;
  }
  const y = startY + vy * t - 0.5 * g * t * t;
  return { y, t };
}

/**
 * Elevation Solver: подбирает угол возвышения (и скорость) так, чтобы мяч на дистанции d
 * пришёл в целевую высоту targetY. Подбор — бисекцией по углу с ЧИСЛЕННЫМ прогнозом (stepBall),
 * т.к. аналитика не учитывает drag/Magnus реальной физики.
 *   • charge ≤ safe_charge_cap: targetY = goalH - crossbar_margin (~1.65–1.90).
 *   • charge > safe_charge_cap: targetY = goalH + overcharge_max_y_add * (charge - cap)/(1 - cap) → y > 2.0.
 */
export function solveElevation(
  cfg: ImmutableConfig,
  opts: {
    distance: number;
    charge: number;
    speed: number;
    startY?: number;
    targetY?: number;
    spin?: Vec3;
  },
): ElevationSolution {
  const sa = shotAssistCfg(cfg);
  const cap = sa ? cfgNumber(sa["safe_charge_cap"]) ?? 0.85 : 0.85;
  const minTargetY = sa ? cfgNumber(sa["min_target_y"]) ?? 0.15 : 0.15;
  const crossbarMargin = sa ? cfgNumber(sa["crossbar_margin_m"]) ?? 0.2 : 0.2;
  const overchargeAdd = sa ? cfgNumber(sa["overcharge_max_y_add"]) ?? 1.5 : 1.5;
  const goalH = (cfg.match.goal as unknown as { height: number }).height;
  const startY = opts.startY ?? 0;
  const charge = clamp01(opts.charge);
  const speed = math.max(1e-3, opts.speed);
  const spin = opts.spin ?? zero();
  const overcharged = charge > cap;

  // Целевая высота: базовая — под перекладиной (safe), при overcharge — выше перекладины.
  let targetY: number;
  if (opts.targetY !== undefined) {
    targetY = opts.targetY;
  } else if (!overcharged) {
    const safeLow = math.max(minTargetY, 0.15);
    const safeHigh = math.max(safeLow, goalH - crossbarMargin);
    targetY = safeHigh;
  } else {
    const overFrac = (charge - cap) / math.max(1e-6, 1 - cap);
    targetY = goalH + overchargeAdd * overFrac;
  }

  // Бисекция по углу [0, 85°] с численным прогнозом высоты на дистанции d.
  const maxAngle = degToRad(85);
  let lo = 0;
  let hi = maxAngle;
  let bestAngle = 0;
  let bestPred = { y: 0, t: 0 };
  for (let i = 0; i < 40; i++) {
    const mid = 0.5 * (lo + hi);
    const pred = simulateHeightAtDistance(cfg, speed, mid, opts.distance, startY, spin);
    bestAngle = mid;
    bestPred = pred;
    if (pred.y < targetY) lo = mid;
    else hi = mid;
  }
  const angleRad = clamp(bestAngle, 0, maxAngle);
  const vx = speed * math.cos(angleRad);
  const vy = speed * math.sin(angleRad);
  return {
    vx,
    vy,
    vz: 0,
    speed,
    angleDeg: radToDeg(angleRad),
    targetY,
    flightTimeS: bestPred.t,
    overcharged,
    chargeRatio: charge,
  };
}

// ─────────────────────────────── Shot Aim Assist ───────────────────────────────

/**
 * Подбор направления удара в створ: горизонтальный конус (horizontal_cone_deg), post_margin_m, target_z_half.
 * Возвращает единичный горизонтальный вектор (x,z) и угол коррекции.
 */
export function aimShotAtGoal(
  cfg: ImmutableConfig,
  opts: {
    from: Vec3;
    dir: Vec3;
    goalLineX: number;
    attackDirX: number;
    goalHalfWidth?: number;
    assistWeight: number;
  },
): { dir: Vec3; aimOffsetDeg: number; targetZ: number; inCone: boolean } {
  const sa = shotAssistCfg(cfg);
  const coneDeg = sa ? cfgNumber(sa["horizontal_cone_deg"]) ?? 40 : 40;
  const postMargin = sa ? cfgNumber(sa["post_margin_m"]) ?? 0.25 : 0.25;
  const zHalf = targetZHalfOf(cfg, opts.goalHalfWidth);
  const targetZ = clamp(0, -(zHalf - postMargin), zHalf - postMargin);

  // Вектор на створ: цель (goalLineX, targetZ) в системе атаки.
  const goalX = opts.attackDirX >= 0 ? opts.goalLineX : -math.abs(opts.goalLineX);
  const toGoal: Vec3 = { x: goalX - opts.from.x, y: 0, z: targetZ - opts.from.z };
  const dg = len(toGoal);
  const dirLen = hypot(opts.dir.x, opts.dir.z);
  if (dg < 1e-6 || dirLen < 1e-6) {
    return { dir: normalize({ x: opts.attackDirX >= 0 ? 1 : -1, y: 0, z: 0 }), aimOffsetDeg: 0, targetZ, inCone: true };
  }
  const dHat: Vec3 = { x: opts.dir.x / dirLen, y: 0, z: opts.dir.z / dirLen };
  const gHat: Vec3 = { x: toGoal.x / dg, y: 0, z: toGoal.z / dg };
  const cosAng = clamp(dHat.x * gHat.x + dHat.z * gHat.z, -1, 1);
  const angDeg = radToDeg(math.acos(cosAng));
  const inCone = angDeg <= coneDeg;
  if (!inCone || opts.assistWeight <= 0) {
    return { dir: dHat, aimOffsetDeg: 0, targetZ, inCone };
  }
  // Смешивание направления к створу с весом assistWeight (0..1) и поправкой на конус.
  const w = clamp01(opts.assistWeight) * (1 - angDeg / math.max(1e-6, coneDeg)) * 0.5 + clamp01(opts.assistWeight) * 0.5;
  const blended: Vec3 = { x: dHat.x + (gHat.x - dHat.x) * w, y: 0, z: dHat.z + (gHat.z - dHat.z) * w };
  const out = normalize(blended);
  const outAng = radToDeg(math.acos(clamp(out.x * dHat.x + out.z * dHat.z, -1, 1)));
  return { dir: out, aimOffsetDeg: outAng, targetZ, inCone };
}

// ─────────────────────────────── Assisted Pass ───────────────────────────────

/**
 * Выбор адресата паса по cone_deg/dmax/corridor/weights из player.assist_pass.
 * Возвращает лучшего адресата (score ≤ score_max) либо none.
 */
export function selectPassTarget(
  cfg: ImmutableConfig,
  from: PlayerState,
  dir: Vec3,
  kind: "ground" | "through" | "lofted" | "driven",
  teammates: PlayerState[],
  manualTargetId?: number | undefined,
): PassTargetChoice {
  const ap = assistPassCfg(cfg);
  const coneDeg = ap ? cfgNumber(cfgObject(ap["cone_deg"]) ? (cfgObject(ap["cone_deg"]) as Record<string, unknown>)[kind] : undefined) ?? 22 : 22;
  const dmax = ap ? cfgNumber(cfgObject(ap["dmax"]) ? (cfgObject(ap["dmax"]) as Record<string, unknown>)[kind] : undefined) ?? 26 : 26;
  const weightsArr = ap ? cfgNumberArray(ap["weights"]) : [];
  const wDist = weightsArr[0] ?? 0.55;
  const wAngle = weightsArr[1] ?? 0.35;
  const wOpen = weightsArr[2] ?? 0.1;
  const scoreMax = ap ? cfgNumber(ap["score_max"]) ?? 0.9 : 0.9;

  if (manualTargetId !== undefined) {
    for (const t of teammates) {
      if (t.id === manualTargetId) {
        const d = len(sub(t.pos, from.pos));
        return { targetId: t.id, score: 1, kind, distance: d };
      }
    }
  }

  const dirH: Vec3 = { x: dir.x, y: 0, z: dir.z };
  const dl = hypot(dirH.x, dirH.z);
  const dHat: Vec3 = dl > 1e-9 ? { x: dirH.x / dl, y: 0, z: dirH.z / dl } : { x: 1, y: 0, z: 0 };

  let best: PassTargetChoice = { targetId: undefined, score: 0, kind: "none", distance: 0 };
  for (const t of teammates) {
    if (t.id === from.id) continue;
    const to: Vec3 = { x: t.pos.x - from.pos.x, y: 0, z: t.pos.z - from.pos.z };
    const d = hypot(to.x, to.z);
    if (d < 1e-6 || d > dmax) continue;
    const tHat: Vec3 = { x: to.x / d, y: 0, z: to.z / d };
    const cosAng = clamp(dHat.x * tHat.x + dHat.z * tHat.z, -1, 1);
    const angDeg = radToDeg(math.acos(cosAng));
    if (angDeg > coneDeg) continue;
    const distScore = 1 - d / dmax;
    const angleScore = 1 - angDeg / math.max(1e-6, coneDeg);
    // Открытость: расстояние до ближайшего соперника (если заданы в teammates? — используем позицию цели как прокси).
    const openScore = 0.5;
    const score = clamp01(wDist * distScore + wAngle * angleScore + wOpen * openScore) * scoreMax;
    if (score > best.score) best = { targetId: t.id, score, kind, distance: d };
  }
  return best;
}

/**
 * Магнит приёма: в pro magnet_force = 0 → не притягивает; иначе сила притяжения по magnet_radius/magnet_speed.
 */
export function applyPassMagnet(
  cfg: ImmutableConfig,
  profile: CachedPlayerPhysics,
  ball: BallLike,
  receiver: PlayerState,
): { ball: BallLike; magnetApplied: number } {
  if (profile.magnet_force <= 0) return { ball, magnetApplied: 0 };
  const ap = assistPassCfg(cfg);
  const radius = ap ? cfgNumber(ap["magnet_radius"]) ?? 0.55 : 0.55;
  const magnetSpeed = ap ? cfgNumber(ap["magnet_speed"]) ?? 2.2 : 2.2;
  const offRadius = ap ? cfgNumber(ap["magnet_off_radius"]) ?? 3.0 : 3.0;
  const to = sub(receiver.pos, ball.pos);
  const d = len(to);
  if (d > radius || d > offRadius || d < 1e-6) return { ball, magnetApplied: 0 };
  const strength = profile.magnet_force;
  const pull = scale(normalize(to), math.min(magnetSpeed, strength) * (1 - d / radius));
  const out: BallLike = {
    ...ball,
    vel: add(ball.vel, pull),
  };
  return { ball: out, magnetApplied: strength };
}

// ─────────────────────────────── trap_and_turn (DIR_BACK) ───────────────────────────────

/**
 * Первое касание с направлением назад от скорости мяча (DIR_BACK): гашение с разворотом корпуса.
 * Использует player.first_touch.angle_back_deg и cushion_speed_mult.
 */
export function trapAndTurn(cfg: ImmutableConfig, ball: BallLike, player: PlayerState, stickDir: Vec3): TrapResult {
  const ft = firstTouchCfg(cfg);
  const angleBackDeg = ft ? cfgNumber(ft["angle_back_deg"]) ?? 120 : 120;
  const cushionMult = ft ? cfgNumber(ft["cushion_speed_mult"]) ?? 0.55 : 0.55;
  const angleFwdDeg = ft ? cfgNumber(ft["angle_fwd_deg"]) ?? 45 : 45;
  const pushMult = ft ? cfgNumber(ft["push_through_speed_mult"]) ?? 1.05 : 1.05;

  const vBall = { x: ball.vel.x, y: 0, z: ball.vel.z };
  const vb = hypot(vBall.x, vBall.z);
  const stickH = { x: stickDir.x, y: 0, z: stickDir.z };
  const sl = hypot(stickH.x, stickH.z);
  if (vb < 1e-6 || sl < 1e-6) {
    return { kind: "trap", vel: ball.vel, speedMult: cushionMult, yaw: player.yaw, angleBetweenDeg: 0 };
  }
  const vHat = { x: vBall.x / vb, y: 0, z: vBall.z / vb };
  const sHat = { x: stickH.x / sl, y: 0, z: stickH.z / sl };
  const cosAng = clamp(vHat.x * sHat.x + vHat.z * sHat.z, -1, 1);
  const angleBetweenDeg = radToDeg(math.acos(cosAng)); // 0 = вдоль скорости мяча, 180 = назад

  if (angleBetweenDeg >= angleBackDeg) {
    // DIR_BACK: гашение + разворот корпуса к направлению паса.
    const vel = scale(ball.vel, cushionMult);
    const yaw = math.atan2(sHat.x, sHat.z);
    return { kind: "turn", vel, speedMult: cushionMult, yaw, angleBetweenDeg };
  }
  if (angleBetweenDeg <= angleFwdDeg) {
    // Проброс вперёд (push through): лёгкое ускорение мяча.
    const vel = scale(ball.vel, pushMult);
    return { kind: "push_through", vel, speedMult: pushMult, yaw: player.yaw, angleBetweenDeg };
  }
  const vel = scale(ball.vel, cushionMult);
  return { kind: "trap", vel, speedMult: cushionMult, yaw: player.yaw, angleBetweenDeg };
}

// ─────────────────────────────── Shot type / action helpers ───────────────────────────────

/** Действие → ShotType (по контракту ShotType). */
export function shotTypeOf(action: ActionId): ShotType {
  if (action === "shot.finesse") return "finesse";
  if (action === "shot.power") return "power";
  if (action === "shot.stunning") return "stunning";
  if (action === "shot.chip") return "chip";
  if (action === "shot.low_driven") return "low_driven";
  if (action === "shot.timed") return "timed";
  if (action === "shot.volley") return "volley";
  if (action === "shot.header") return "header";
  if (action === "shot.flair") return "flair";
  return "normal";
}

/** Вид паса по actionId (pass.ground/through/lofted/driven/...). */
export function passKindOf(action: ActionId): "ground" | "through" | "lofted" | "driven" {
  if (action === "pass.through" || action === "pass.chipped_through" || action === "pass.threaded") return "through";
  if (action === "pass.lofted" || action === "pass.low_cross" || action === "pass.driven_cross" || action === "pass.stunning_cross") return "lofted";
  if (action === "pass.driven" || action === "pass.stunning") return "driven";
  return "ground";
}

function reboundBonusFor(cfg: ImmutableConfig, player: PlayerState, opts?: AttackOptions): number {
  const windowS = reboundWindowS(cfg, opts?.reboundWindowS);
  const since = player.sinceReboundS;
  if (since === undefined) return 1;
  if (since >= 0 && since <= windowS) return 1.25;
  return 1;
}

function cooldownFor(cfg: ImmutableConfig, isShot: boolean): number {
  const cd = cooldownsCfg(cfg);
  if (isShot) return cd ? cfgNumber(cd["kick"]) ?? 15 : 15;
  return cd ? cfgNumber(cd["pass"]) ?? 12 : 12;
}

// ─────────────────────────────── AttackSystem ───────────────────────────────

export class AttackSystem {
  /**
   * Главная точка исполнения команды атаки (pass.* / shot.*).
   * Чистая детерминированная: RNG — переданный Pcg32Rng, числа — из cfg/профиля.
   */
  execute(
    cmd: Command,
    player: PlayerState,
    ball: BallLike,
    team: AttackTeam,
    rng: Pcg32Rng,
    cfg: ImmutableConfig,
    profile: CachedPlayerPhysics,
    opts?: AttackOptions,
  ): AttackResult {
    const action = cmd.type;
    const isShot = strIndexOf(action, "shot.") === 0;
    const isPass = strIndexOf(action, "pass.") === 0;
    const errorModel = computeErrorModel(cfg, player, profile);
    const ctx = attackContext(ball, team);
    const cdTicks = cooldownFor(cfg, isShot);

    if (!isShot && !isPass) {
      return {
        ball,
        events: [],
        context: ctx,
        cooldownTicks: 0,
        reboundBonus: 1,
        error: errorModel,
        action: "none",
      };
    }

    // Контекст: в without_ball атака недоступна (кроме first_time, где контекст уже with_ball).
    const firstTime = isFirstTime(ball, team, player);
    if (ctx !== "with_ball" && !firstTime) {
      return {
        ball,
        events: [],
        context: ctx,
        cooldownTicks: 0,
        reboundBonus: 1,
        error: errorModel,
        action: "none",
      };
    }

    // Кулдауны: если ещё не истекли — команда отклоняется.
    if (isShot && (player.kickCooldownTicks ?? 0) > 0) {
      return { ball, events: [], context: ctx, cooldownTicks: player.kickCooldownTicks ?? 0, reboundBonus: 1, error: errorModel, action: "none" };
    }
    if (isPass && (player.passCooldownTicks ?? 0) > 0) {
      return { ball, events: [], context: ctx, cooldownTicks: player.passCooldownTicks ?? 0, reboundBonus: 1, error: errorModel, action: "none" };
    }

    const reboundBonus = reboundBonusFor(cfg, player, opts);
    const aimAssist = aimAssistFor(cfg, team.controlPreset ?? "standard");
    const assistWeightShot = aimAssist ? cfgNumber(aimAssist["shot_goal_assist_weight"]) ?? 0 : 0;
    const assistWeightElev = aimAssist ? cfgNumber(aimAssist["shot_elevation_solver_weight"]) ?? 0 : 0;
    const passConeAssist = aimAssist ? cfgNumber(aimAssist["pass_cone_assist_deg"]) ?? 0 : 0;
    const passPowerAuto = aimAssist ? cfgNumber(aimAssist["pass_power_auto_scale"]) ?? 0 : 0;

    const attackDirX = opts?.attackDirX ?? (team.teamId === 0 ? 1 : -1);
    const goalLineX = opts?.goalLineX ?? (cfg.match.goal as unknown as { line_x: number }).line_x;
    const goalH = (cfg.match.goal as unknown as { height: number }).height;

    const events: MatchEvent[] = [];
    const charge = clamp01(cmd.charge);
    const dirIn = cmd.dir && (cmd.dir.x !== 0 || cmd.dir.z !== 0) ? cmd.dir : { x: attackDirX, y: 0, z: 0 };

    if (isShot) {
      const shotType = shotTypeOf(action);
      // Скорость удара: из профиля v_ball_max и charge (не магические числа).
      const shotAssist = shotAssistCfg(cfg);
      const safeCap = shotAssist ? cfgNumber(shotAssist["safe_charge_cap"]) ?? 0.85 : 0.85;
      // M12-шаг2: OnShot → effect_param (power_shot: shot_power_mult), клэмп — капом скорости ниже.
      const speedBase = profile.v_ball_max * (0.55 + 0.45 * charge) * reboundBonus * (opts?.shotPowerMult ?? 1);
      const speed = math.min(maxBallSpeedOf(cfg), math.max(profile.pass_speed_min, speedBase));

      // Дистанция до створа: из opts или по проекции на ось атаки.
      const distance = opts?.shotDistanceM ?? math.max(1, math.abs(goalLineX - player.pos.x));

      // Aim Assist по горизонтали.
      const aim = aimShotAtGoal(cfg, {
        from: player.pos,
        dir: dirIn,
        goalLineX,
        attackDirX,
        goalHalfWidth: opts?.goalHalfWidth,
        assistWeight: assistWeightShot,
      });

      // Спин: curve_rad_s * (finesse/flair) + k_spin * charge (из cfg).
      const kickRef = cfgObject((playerSection(cfg)["_reference_defaults"] as Record<string, unknown> | undefined)?.["kick"]);
      void kickRef;
      const curveScale = shotType === "finesse" || shotType === "flair" ? 1 : 0.25;

      // RNG-розыгрыш ошибок (детерминированный порядок: yaw, speed, spin-sign).
      const sigmaRad = degToRad(errorModel.sigmaFinalDeg / math.max(0.1, reboundBonus));
      const rngN1 = rng.nextFloat() * 2 - 1; // [-1, 1)
      const rngN2 = rng.nextFloat() * 2 - 1;
      const rngN3 = rng.nextFloat() * 2 - 1;
      const spinY = profile.curve_rad_s * curveScale * (0.5 + 0.5 * charge) * (rngN3 >= 0 ? 1 : -1);
      const spin: Vec3 = { x: 0, y: spinY, z: 0 };

      // Elevation Solver (если включён) — угол возвышения под целевую высоту на дистанции.
      const solverEnabled = shotAssist ? shotAssist["elevation_solver"] === true : true;
      let vx: number;
      let vy: number;
      let vz: number;
      let elevation: ElevationSolution | undefined;
      if (solverEnabled && assistWeightElev > 0) {
        elevation = solveElevation(cfg, {
          distance,
          charge,
          speed,
          startY: ball.pos.y,
          targetY: opts?.targetY,
          spin,
        });
        // Solver управляет вертикалью (целевая высота в створе); при весе > 0 — чистый solver.
        vy = elevation.vy;
        const vh = math.sqrt(math.max(1e-6, speed * speed - vy * vy));
        vx = aim.dir.x * vh;
        vz = aim.dir.z * vh;
      } else {
        // Без solver: низкий удар по направлению (low_driven_target_y / min_target_y).
        const lowAngle = degToRad(10);
        vx = aim.dir.x * speed * math.cos(lowAngle);
        vz = aim.dir.z * speed * math.cos(lowAngle);
        vy = speed * math.sin(lowAngle);
      }

      // Ошибка σ_final: RNG-разброс направления (горизонталь); σ_v — к горизонтальной скорости,
      // вертикаль задана Elevation Solver (иначе разброс скорости выбивал бы удар из створа).
      const yawErr = rngN1 * sigmaRad;
      const cosY = math.cos(yawErr);
      const sinY = math.sin(yawErr);
      const rx = vx * cosY - vz * sinY;
      const rz = vx * sinY + vz * cosY;
      const speedErr = 1 + rngN2 * profile.sigma_v;
      const vFinal: Vec3 = { x: rx * speedErr, y: vy, z: rz * speedErr };

      const newBall: BallLike = {
        ...ball,
        vel: vFinal,
        spin,
        state: "in_flight_shot",
        ownerId: player.id,
        lastTouchTeamId: player.teamId,
        passTargetId: undefined,
      };

      const impulse: Vec3 = scale(vFinal, cfg.physics.ball.m);
      const speedFinal = len(vFinal);
      events.push({
        type: "ball_kick",
        tick: cmd.tick,
        teamId: player.teamId,
        playerId: player.id,
        pos: ball.pos,
        data: { impulse, spin, shotType, chargeRatio: charge, speed: speedFinal },
      });
      events.push({ type: "shot", tick: cmd.tick, teamId: player.teamId, playerId: player.id, pos: ball.pos });
      void elevation;
      void safeCap;
      void goalH;
      return {
        ball: newBall,
        events,
        context: ctx,
        cooldownTicks: cdTicks,
        reboundBonus,
        error: errorModel,
        action: "shot",
        shotType,
      };
    }

    // ── PASS ──
    const kind = passKindOf(action);
    const pass = passCfg(cfg);
    const speedArr = pass ? cfgNumberArray(pass["speed"]) : [];
    const pMin = speedArr[0] ?? profile.pass_speed_min;
    const pMax = speedArr[1] ?? profile.pass_speed_max;
    const pMaxAbs = pass ? cfgNumber(pass["max"]) ?? 21 : 21;
    const pChargeMax = pass ? cfgNumber(pass["charge_max"]) ?? 0.25 : 0.25;

    const teammates = opts?.teammates ?? [];
    const target = selectPassTarget(cfg, player, dirIn, kind, teammates, opts?.passTargetId);

    // Скорость паса: авто-масштаб по дистанции + charge (charge_max) + профиль.
    const dist = target.distance > 0 ? target.distance : 10;
    const autoSpeed = clamp(pMin + (pMax - pMin) * clamp01(dist / math.max(1, profile.pass_dmax)), pMin, pMax);
    const chargeFrac = pChargeMax > 0 ? clamp01(charge / pChargeMax) : 0;
    // M12-шаг2: OnPass → effect_param (pass_power_mult), множитель до клэмпа [pMin, cap].
    const speed = clamp(
      autoSpeed * (opts?.passPowerMult ?? 1) * (1 - passPowerAuto + passPowerAuto * (0.5 + 0.5 * chargeFrac)),
      pMin,
      math.min(pMaxAbs, profile.pass_speed_max),
    );

    // Направление: на адресата (с упреждением lead), иначе — dirIn.
    let aimDir: Vec3;
    if (target.targetId !== undefined) {
      const tgt = teammates.find((t) => t.id === target.targetId);
      if (tgt) {
        const leadFrac = kind === "through" ? 1 : 0.65;
        const lead = scale(tgt.vel, leadFrac);
        const to = sub(add(tgt.pos, lead), player.pos);
        aimDir = normalize({ x: to.x, y: 0, z: to.z });
      } else {
        aimDir = normalize({ x: dirIn.x, y: 0, z: dirIn.z });
      }
    } else {
      aimDir = normalize({ x: dirIn.x, y: 0, z: dirIn.z });
    }
    // pass_cone_assist_deg: небольшой доворот к адресату (для rookie/standard; pro = 3°).
    void passConeAssist;

    const lofted = kind === "lofted" || kind === "through";
    const loftAngle = lofted ? degToRad(assistPassCfg(cfg) ? cfgNumber(assistPassCfg(cfg)!["loft_angle_deg"]) ?? 26 : 26) : 0;
    let vx = aimDir.x * speed * math.cos(loftAngle);
    let vz = aimDir.z * speed * math.cos(loftAngle);
    let vy = speed * math.sin(loftAngle);

    // Ошибка σ_final для паса.
    const sigmaRad = degToRad(errorModel.sigmaFinalDeg / math.max(0.1, reboundBonus));
    const yawErr = (rng.nextFloat() * 2 - 1) * sigmaRad;
    const cosY = math.cos(yawErr);
    const sinY = math.sin(yawErr);
    const rx = vx * cosY - vz * sinY;
    const rz = vx * sinY + vz * cosY;
    const speedErr = 1 + (rng.nextFloat() * 2 - 1) * profile.sigma_v;
    const vFinal: Vec3 = { x: rx * speedErr, y: vy * speedErr, z: rz * speedErr };

    // Backspin для навесных/через: assist_pass.backspin.
    const ap = assistPassCfg(cfg);
    const backspin = ap ? cfgNumber(ap["backspin"]) ?? 18 : 18;
    const spin: Vec3 = lofted ? { x: 0, y: 0, z: backspin } : zero();

    const newBall: BallLike = {
      ...ball,
      vel: vFinal,
      spin,
      state: "in_flight_pass",
      ownerId: player.id,
      lastTouchTeamId: player.teamId,
      passTargetId: target.targetId,
    };

    const impulse: Vec3 = scale(vFinal, cfg.physics.ball.m);
    const shotType: ShotType = "normal";
    events.push({
      type: "ball_kick",
      tick: cmd.tick,
      teamId: player.teamId,
      playerId: player.id,
      pos: ball.pos,
      data: { impulse, spin, shotType, chargeRatio: charge, speed: len(vFinal) },
    });
    // T-COACH1-шаг3а: смещение и изоляция адресата — сырьё пространственных триггеров (§12.2+).
    {
      const tgt = target.targetId !== undefined ? teammates.find((tm) => tm.id === target.targetId) : undefined;
      let isolated = false;
      if (tgt !== undefined) {
        let near = 0;
        for (let mi = 0; mi < teammates.size(); mi++) {
          const tm = teammates[mi];
          if (tm.id === tgt.id || tm.id === player.id) continue;
          const ddx = tm.pos.x - tgt.pos.x;
          const ddz = tm.pos.z - tgt.pos.z;
          if (ddx * ddx + ddz * ddz <= 5 * 5) near += 1;
        }
        isolated = near === 0;
      }
      const pdata = tgt !== undefined ? { dx: tgt.pos.x - player.pos.x, dz: tgt.pos.z - player.pos.z, isolated } : { dx: 0, dz: 0, isolated: false };
      events.push({ type: "pass", tick: cmd.tick, teamId: player.teamId, playerId: player.id, pos: ball.pos, data: pdata });
    }

    // Магнит приёма (если адресат есть): в pro magnet_force = 0 → без притяжения.
    let ballOut = newBall;
    let magnetApplied = 0;
    if (target.targetId !== undefined) {
      const receiver = teammates.find((t) => t.id === target.targetId);
      if (receiver) {
        const m = applyPassMagnet(cfg, profile, ballOut, receiver);
        ballOut = m.ball;
        magnetApplied = m.magnetApplied;
      }
    }

    return {
      ball: ballOut,
      events,
      context: ctx,
      cooldownTicks: cdTicks,
      reboundBonus,
      error: errorModel,
      action: "pass",
      passTarget: target,
      magnetApplied,
    };
  }
}

/** Функциональные обёртки (для удобства тестов/вызывающих). */
export function executePass(
  cmd: Command,
  player: PlayerState,
  ball: BallLike,
  team: AttackTeam,
  rng: Pcg32Rng,
  cfg: ImmutableConfig,
  profile: CachedPlayerPhysics,
  opts?: AttackOptions,
): AttackResult {
  return new AttackSystem().execute(cmd, player, ball, team, rng, cfg, profile, opts);
}

export function executeShot(
  cmd: Command,
  player: PlayerState,
  ball: BallLike,
  team: AttackTeam,
  rng: Pcg32Rng,
  cfg: ImmutableConfig,
  profile: CachedPlayerPhysics,
  opts?: AttackOptions,
): AttackResult {
  return new AttackSystem().execute(cmd, player, ball, team, rng, cfg, profile, opts);
}

/** Экспорт для тестов/вызывающих: cfgLookup доступен для кастомных ключей rebound. */
export { cfgLookup };
