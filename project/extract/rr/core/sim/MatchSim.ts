import { objectKeys, isArray, arraySlice, sortBy, strCharCodeAt, strIndexOf, imul32, intToHex, LUA_NIL } from "../../shared/luau";
// core/sim/MatchSim.ts — M08/M09: полный матчевый тик (60 Гц, чистый детерминированный TS strict).
// Порядок тика: фаза/ввод → ActionResolver (stepInput) → Locomotion → AttackSystem → DefenseSystem →
//   дриблинг/stepBall → подбор мяча → гол/аут/таймер половины → MatchState + MatchSnapshot + MatchEvent[].
// Инварианты ядра: без движков/DOM/IO, без BigInt/Set/Map/RegExp/Date.now/math.random/performance.now.
// Все числа — из config/*.json (через cfg) и CachedPlayerPhysics; RNG — только Pcg32Rng/Pcg32State.
import {
  CONTRACT_VERSION,
  type ActiveFoot,
  type BallSnap,
  type BallState as BallContractState,
  type CameraHint,
  type Command,
  type Half,
  type InputFrame,
  type MatchClock,
  type MatchEvent,
  type MatchSnapshot,
  type Phase,
  type PlayerSnap,
  type RoleId,
  type TeamContext,
  type TeamId,
  type Vec3,
} from "../../shared/contracts";
import type { FormatConfig, ImmutableConfig, ResolvedFormat, RuleSetConfig } from "../config/types";
import { resolveFormat, secToTicks, weatherBootsGrip } from "../config/ConfigLoader";
import { cfgNumber, cfgNumberArray, cfgObject, cfgRequireNumber } from "../config/configAccess";
import { Pcg32Rng, type RngState } from "../math/rng";
import { len, zero } from "../math/vec3";
import { clamp } from "../math/mathx";
import { stepBall } from "../physics/stepBall";
import type { BallEnv, BallHit, BallState as PhysicsBallState, PlaneCollider } from "../physics/types";
import { createPlayerState, stepPlayer, type MoveInput, type PlayerState as LocoPlayerState } from "./Locomotion";
import { AttackSystem, type AttackOptions, type AttackTeam, type PlayerState as AttackPlayerState } from "./AttackSystem";
import { DefenseSystem, type DefenseBall, type DefensePlayer } from "./DefenseSystem";
import { ActionResolver, type ResolveState } from "../input/ActionResolver";
import { bakePlayerProfile, type CachedPlayerPhysics, type PlayerSpec } from "../../stats/StatResolver";
import { addedTicksForEvent, readAddedTimeConfig, shouldEndHalf, type AddedTimeConfig } from "../match/MatchClock";
import { stepPlayAdvantage, type PlayAdvantageState } from "./PlayAdvantage";
import {
  createModifierPipeline,
  createMutationScheduler,
  type ModifierPipeline,
  type MutationActivation,
  type MutationScheduler,
} from "../events/EventSystem";
import {
  normalizeAiStyleId,
  selectAiStyle,
  type AiDifficulty,
  type AiStyleProfile,
  type SelectStyleOptions,
} from "../ai/styleSelector";
import { botTick, lossLineZone } from "../ai/AiSystem";

// ─────────────────────────────── Типы состояния матча ───────────────────────────────

export interface MatchPlayer extends DefensePlayer, LocoPlayerState {
  id: number;
  teamId: TeamId;
  role: RoleId;
  activeFoot: ActiveFoot;
  weakFoot: number;
  stats: Record<string, number>;
  kickCooldownTicks: number;
  passCooldownTicks: number;
  slideTicks: number;
  gkDive: boolean;
  teleportSeq: number;
}

export interface MatchBall extends DefenseBall {
  state: BallContractState;
  sleeping: boolean;
  sleepTicks: number;
  /** T1-fix: тики непрерывного удержания одним владельцем (антистолл; решение Архитектора по T1). */
  holdTicks?: number;
}

/** T1-fix: предел непрерывного удержания — 300 тиков (5 с при 60 Гц), форс-релиз. */
const BALL_HOLD_LIMIT_TICKS = 300;

/** R3.1: типы единого механизма рестартов; "none" — активного рестарта нет (игра идёт). */
export type RestartKind = "none" | "kickoff" | "goal_kick" | "corner" | "throw_in" | "free_kick";

export interface RestartState {
  kind: RestartKind;
  team: TeamId;
  pos: Vec3;
  takerId: number | undefined;
}

export interface MatchState {
  tick: number;
  phase: Phase;
  half: Half;
  halfElapsedTicks: number;
  halfTimeTicks: number;
  addedTimeTicks: number;
  phaseTicks: number;
  deadTicks: number;
  clock: MatchClock;
  score: [number, number];
  players: MatchPlayer[];
  ball: MatchBall;
  rng: RngState;
  epoch: number;
  teleportSeq: number;
  teleported: boolean;
  cfgHash: string;
  formatId: string;
  activeTactic: string;
  teamContext: [TeamContext, TeamContext];
  cameraHint: CameraHint;
  lastTouchPlayerId: number | undefined;
  /** R3.1: активный рестарт (фриз-фаза kickoff); kind "none" — игры без рестарта. */
  restart: RestartState;
  /** Команда, открывавшая матч: кикофф 2-го тайма — «не начинавшая» (R3.6). */
  initialKickoffTeam: TeamId;
  /** M12: активированные chaos-мутации (log; входит в stateFingerprint/replay). */
  mutations: MutationActivation[];
  /** AI-07 (TACTICS §12): тик последней потери мяча командой [team0, team1]; −1 — не было.
   *  Детерминировано от тика симуляции, входит в stateFingerprint/replay. */
  lostTick: [number, number];
  /** T-COACH1-шаг2 (coaches/2, Эррера «≤3 паса»): пасы команды с момента потери (сброс в lostTick);
   *  входит в stateFingerprint/replay. */
  transitionPassCount: [number, number];
  /** T-COACH1-шаг3а (coaches/8 A2): тик/вид последнего пространственного триггера ПРОТИВ команды
   *  (0 = нет;1=pass_back,2=pass_square,3=isolated_fullback); входит в stateFingerprint/replay. */
  pressTriggerTick: [number, number];
  pressTriggerKind: [number, number];
}

export interface MatchOptions {
  seed?: number;
  formatId?: string;
  /** Переопределение длительности половины в тиках (для коротких тестов/матчей). */
  halfTimeTicks?: number;
  /** Длительность паузы half_time в тиках (по умолчанию 1 тик для детерминизма). */
  halfTimeBreakTicks?: number;
  surfaceId?: string;
  controlPreset?: "rookie" | "standard" | "pro";
  tempo?: "tactical" | "normal" | "arcade_rush";
  stadium?: string;
  weather?: string;
  tactic?: string;
  scoringTeamAtKickoff?: TeamId;
  /** Стиль ИИ по командам [team0, team1]; невалидный/пустой id → выбор по ситуации. */
  aiStyles?: [string, string];
  /** Сложность ИИ для обеих команд (undefined → "normal"). */
  aiDifficulty?: "easy" | "normal" | "hard";
  /** Сложность ИИ по командам [team0, team1] (приоритетнее aiDifficulty). */
  aiDifficulties?: [string, string];
  /** T-COACH1-шаг3б: клубы-участники (club-DNA 2.28) [club0, club1]; невалидный id → без пресета. */
  aiClubs?: [string, string];
  /** T-COACH1-шаг3в-в: тренерские пресеты (coaches/2.25) [coach0, coach1]; невалидный id → без пресета. */
  aiCoaches?: [string, string];
  /** M12: true — включить chaos-мутации принудительно; false — выключить даже при enabled в конфиге. */
  mutations?: boolean;
}

export interface MatchStepResult {
  state: MatchState;
  events: MatchEvent[];
  snapshot: MatchSnapshot;
  /** state_hash на конце фазы (fnv1a по stateFingerprint, канон A2 §3): заполняется только при переходе фазы. */
  phaseHash?: string;
}

export interface MatchBotInput {
  cmds: Command[];
  moves: Record<number, MoveInput>;
}

interface ResolvedMatchConfig {
  format: ResolvedFormat;
  formatId: string;
  halfTimeTicks: number;
  halfTimeBreakTicks: number;
  surfaceId: string;
  ruleSet: RuleSetConfig;
  goalHalfWidth: number;
  goalHeight: number;
  goalLineX: number;
  halfX: number;
  halfZ: number;
  clampMargin: number;
  pickupRadius: number;
  ballRadius: number;
  cooldownKick: number;
  cooldownPass: number;
  attackDir: [number, number];
  /** R3.2: дистанция retreat от точки ввода (match.restart.dist_m по формату). */
  restartDistM: number;
  /** R3.3: дистанция стенки свободного (match.restart.wall_dist_m:3/5/9.15 м). */
  wallDistM: number;
  /** R3.2: аут за воротами: "goal_line" (3v3, UEFS) | "corner_or_goal_kick". */
  restartGoalLineType: string;
  /** R3.2: команда кикоффа после гола (R2: "conceding"). */
  restartKickoffTeam: string;
}

function rawRecord(v: unknown): Record<string, unknown> {
  return typeIs(v, "table") ? (v as Record<string, unknown>) : {};
}

function cloneVec(v: Vec3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

function clampFinite(v: number, fallback: number): number {
  return math.isfinite(v) ? v : fallback;
}

function clampPlayerPos(p: MatchPlayer, halfX: number, halfZ: number, margin: number): void {
  const mx = math.max(0, halfX - margin);
  const mz = math.max(0, halfZ - margin);
  p.pos = {
    x: clamp(clampFinite(p.pos.x, 0), -mx, mx),
    y: clampFinite(p.pos.y, 0),
    z: clamp(clampFinite(p.pos.z, 0), -mz, mz),
  };
  p.vel = { x: clampFinite(p.vel.x, 0), y: 0, z: clampFinite(p.vel.z, 0) };
  p.yaw = clampFinite(p.yaw, 0);
}

export function resolveMatchConfig(cfg: ImmutableConfig, opts?: MatchOptions): ResolvedMatchConfig {
  const formatId = opts?.formatId ?? "3v3";
  const rf = resolveFormat(cfg, formatId);
  if (rf === undefined) error("unknown formatId: " + formatId);
  const matchRaw = rawRecord(cfg.match);
  const halfTimeS = cfgNumber(matchRaw["half_time_s"]) ?? 180;
  const halfTimeTicks = opts?.halfTimeTicks !== undefined ? math.max(1, math.round(opts.halfTimeTicks)) : secToTicks(halfTimeS, cfg.physics.fixed_dt);
  const halfTimeBreakTicks = opts?.halfTimeBreakTicks !== undefined ? math.max(1, math.round(opts.halfTimeBreakTicks)) : 1;
  const playerRaw = rawRecord(cfg.player);
  const surfaceId = opts?.surfaceId ?? (typeIs(playerRaw["surface"], "string") ? (playerRaw["surface"] as string) : "grass_dry");
  const boundsRaw = cfgObject(matchRaw["field_bounds_guard"]) ?? {};
  const clampMargin = cfgNumber(boundsRaw["clamp_margin_m"]) ?? 0.05;
  const collider = cfgObject(playerRaw["collider"]) ?? {};
  const colR = cfgNumber(collider["r"]) ?? 0.32;
  const ballR = cfg.physics.ball.R;
  const duelTrigger = cfgNumber(collider["duel_trigger_r"]) ?? 0.35;
  const pickupRadius = colR + ballR + duelTrigger;
  const cdRaw = cfgObject(playerRaw["cooldowns_ticks"]) ?? {};
  const cooldownKick = math.max(0, math.round(cfgNumber(cdRaw["kick"]) ?? 15));
  const cooldownPass = math.max(0, math.round(cfgNumber(cdRaw["pass"]) ?? 12));
  // R3.2: блок match.restart → числа формата (dist_m/type по outfield_players).
  const restartRaw = cfgObject(matchRaw["restart"]) ?? {};
  const restartDistRaw = cfgObject(restartRaw["dist_m"]) ?? {};
  const restartTypeRaw = cfgObject(restartRaw["type"]) ?? {};
  const restartOkey = "" + rf.format.outfield_players;
  const restartDistM =
    cfgNumber(restartDistRaw[restartOkey]) ?? (rf.format.outfield_players <= 3 ? 3 : rf.format.outfield_players <= 5 ? 4.5 : 9.15);
  // R3.3: стенка свободного (K6):3 м UEFS /5 м FIFA /9.15 м IFAB.
  const restartWallRaw = cfgObject(restartRaw["wall_dist_m"]) ?? {};
  const wallDistM =
    cfgNumber(restartWallRaw[restartOkey]) ?? (rf.format.outfield_players <= 3 ? 3 : rf.format.outfield_players <= 5 ? 5 : 9.15);
  const restartGoalLineType = typeIs(restartTypeRaw[restartOkey], "string") ? (restartTypeRaw[restartOkey] as string) : "corner_or_goal_kick";
  const restartKickoffTeam = typeIs(restartRaw["kickoff_team"], "string") ? (restartRaw["kickoff_team"] as string) : "conceding";
  const goal = rf.goal;
  return {
    format: rf,
    formatId,
    halfTimeTicks,
    halfTimeBreakTicks,
    surfaceId,
    ruleSet: rf.ruleSet,
    goalHalfWidth: goal.half_width,
    goalHeight: goal.height,
    goalLineX: goal.line_x,
    halfX: rf.field.half_x,
    halfZ: rf.field.half_z,
    clampMargin,
    pickupRadius,
    ballRadius: ballR,
    cooldownKick,
    cooldownPass,
    attackDir: [1, -1],
    restartDistM,
    wallDistM,
    restartGoalLineType,
    restartKickoffTeam,
  };
}

function defaultStats(cfg: ImmutableConfig): Record<string, number> {
  const playerRaw = rawRecord(cfg.player);
  const statsRaw = cfgObject(playerRaw["stats"]) ?? {};
  const def = cfgObject(statsRaw["default"]) ?? {};
  const out: Record<string, number> = {};
  const keys = objectKeys(def);
  for (let i = 0; i < keys.size(); i++) {
    const k = keys[i];
    const v = cfgNumber(def[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/**
 * M09 #15 (RULES_AUDIT, решение владельца 21.12 «смена сторон — ДА»): attackDir
 * зеркально во 2-м тайме. Конфиг rc пересоздаётся на каждом вызове resolveMatchConfig,
 * поэтому flip живёт производным от state.half — rc не мутирует (детерминизм/replay).
 */
export function withHalfAttackDir(rc: ResolvedMatchConfig, half: Half): ResolvedMatchConfig {
  if (half !== 2) return rc;
  const flipped: [number, number] = [rc.attackDir[1], rc.attackDir[0]];
  return { ...rc, attackDir: flipped };
}

function formationPositions(cfg: ImmutableConfig, rc: ResolvedMatchConfig): Array<{ role: RoleId; x: number; z: number }> {
  const matchRaw = rawRecord(cfg.match);
  const aiRaw = cfgObject(matchRaw["ai"]) ?? {};
  const format = rc.format.format as FormatConfig;
  const total = math.max(1, math.round(format.total_per_team));
  const scaleX = rc.halfX / 30;
  const scaleZ = rc.halfZ / 20;
  const result: Array<{ role: RoleId; x: number; z: number }> = [];
  // M09 #15: зеркальное переформирование при смене сторон (mirror от attackDir).
  const mirror = rc.attackDir[0] >= 0 ? 1 : -1;
  for (let team = 0; team < 2; team++) {
    const anchors = team === 0 ? aiRaw["anchors_team_0"] : aiRaw["anchors_team_1"];
    let usedAnchors = false;
    if (isArray(anchors) && anchors.size() >= total) {
      const sorted = arraySlice(anchors);
      sortBy(sorted, (a, b) => {
        const sa = cfgNumber(rawRecord(a)["slot"]) ?? 0;
        const sb = cfgNumber(rawRecord(b)["slot"]) ?? 0;
        return sa - sb;
      });
      for (let i = 0; i < total; i++) {
        const a = rawRecord(sorted[i]);
        const roleRaw = a["role"];
        const role: RoleId = roleRaw === "GK" || roleRaw === "DEF" || roleRaw === "MID" || roleRaw === "FWD" ? roleRaw : "MID";
        const ax = mirror * (cfgNumber(a["x"]) ?? 0) * scaleX;
        const az = (cfgNumber(a["z"]) ?? 0) * scaleZ;
        result.push({ role, x: ax, z: az });
      }
      usedAnchors = true;
    }
    if (!usedAnchors) {
      const fu = isArray(format.formation_uv) ? arraySlice(format.formation_uv) : [];
      sortBy(fu, (a, b) => a.slot - b.slot);
      for (let i = 0; i < total; i++) {
        const s = fu.size() > 0 ? fu[math.min(i, fu.size() - 1)] : { slot: i, role: i === 0 ? "GK" : "MID", u: 0.05 + 0.25 * i, v: 0 };
        const role: RoleId = s.role === "GK" || s.role === "DEF" || s.role === "MID" || s.role === "FWD" ? s.role : "MID";
        const u = clamp(s.u, 0, 1);
        let x: number;
        if (team === 0) x = -rc.halfX + u * rc.halfX;
        else x = rc.halfX - u * rc.halfX;
        x = mirror * x;
        // Небольшой разброс по Z для не-GK слотов, чтобы боты не стояли в одной точке.
        const z = role === "GK" ? 0 : ((i % 2 === 0 ? -1 : 1) * math.min(rc.halfZ * 0.35, 3 + i * 1.5)) * (allVZero(fu) ? 1 : clamp(s.v, -1, 1));
        result.push({ role, x, z });
      }
    }
  }
  return result;
}

function allVZero(fu: Array<{ v: number }>): boolean {
  for (let i = 0; i < fu.size(); i++) if (math.abs(fu[i].v) > 1e-9) return false;
  return true;
}

function clonePlayer(p: MatchPlayer): MatchPlayer {
  const stats: Record<string, number> = {};
  const keys = objectKeys(p.stats);
  for (let i = 0; i < keys.size(); i++) stats[keys[i]] = p.stats[keys[i]];
  return {
    ...p,
    pos: cloneVec(p.pos),
    vel: cloneVec(p.vel),
    stats,
    profile: p.profile,
  };
}

function cloneBall(b: MatchBall): MatchBall {
  return {
    pos: cloneVec(b.pos),
    vel: cloneVec(b.vel),
    spin: cloneVec(b.spin),
    state: b.state,
    ownerId: b.ownerId,
    lastTouchTeamId: b.lastTouchTeamId,
    passTargetId: b.passTargetId,
    rehitLockTicks: b.rehitLockTicks ?? 0,
    sleeping: b.sleeping === true,
    sleepTicks: b.sleepTicks ?? 0,
    holdTicks: b.holdTicks ?? 0,
  };
}

function cloneRng(r: RngState): RngState {
  return { hi: r.hi, lo: r.lo, incHi: r.incHi, incLo: r.incLo };
}

function cloneState(s: MatchState): MatchState {
  const players: MatchPlayer[] = [];
  for (let i = 0; i < s.players.size(); i++) players.push(clonePlayer(s.players[i]));
  return {
    ...s,
    clock: { ...s.clock },
    score: [s.score[0], s.score[1]],
    players,
    ball: cloneBall(s.ball),
    restart: { ...s.restart, pos: cloneVec(s.restart.pos) },
    rng: cloneRng(s.rng),
    teamContext: [{ ...s.teamContext[0] }, { ...s.teamContext[1] }],
    cameraHint: {
      focusWeight: { ...s.cameraHint.focusWeight },
      fovKickDeg: s.cameraHint.fovKickDeg,
    },
    mutations: arraySlice(s.mutations),
    lostTick: s.lostTick !== undefined ? [s.lostTick[0], s.lostTick[1]] : [-1, -1],
    transitionPassCount:
      s.transitionPassCount !== undefined ? [s.transitionPassCount[0], s.transitionPassCount[1]] : [0, 0],
    pressTriggerTick: s.pressTriggerTick !== undefined ? [s.pressTriggerTick[0], s.pressTriggerTick[1]] : [-1, -1],
    pressTriggerKind: s.pressTriggerKind !== undefined ? [s.pressTriggerKind[0], s.pressTriggerKind[1]] : [0, 0],
  };
}

export function findPlayerById(players: readonly MatchPlayer[], id: number | undefined): MatchPlayer | undefined {
  if (id === undefined) return undefined;
  for (let i = 0; i < players.size(); i++) if (players[i].id === id) return players[i];
  return undefined;
}

export function dist2D(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return math.sqrt(dx * dx + dz * dz);
}

function facingOf(yaw: number): Vec3 {
  return { x: math.sin(yaw), y: 0, z: math.cos(yaw) };
}

function eventPos(p: Vec3): Vec3 {
  return { x: p.x, y: p.y, z: p.z };
}

function matchRulesBool(rules: RuleSetConfig, key: string, fallback: boolean): boolean {
  const v = rules[key];
  return typeIs(v, "boolean") ? v : fallback;
}

// ─────────────────────────────── Создание матча ───────────────────────────────

export function createMatchState(cfg: ImmutableConfig, opts?: MatchOptions): MatchState {
  const rc = resolveMatchConfig(cfg, opts);
  const dt = cfg.physics.fixed_dt;
  const stats = defaultStats(cfg);
  const positions = formationPositions(cfg, rc);
  const env = { stadium: opts?.stadium ?? "mvp_60x40_classic", weather: opts?.weather ?? "clear" };
  const controlPreset = opts?.controlPreset ?? "standard";
  const tempo = opts?.tempo ?? "normal";
  const total = math.max(1, math.round(rc.format.format.total_per_team));
  const players: MatchPlayer[] = [];
  for (let team = 0; team < 2; team++) {
    for (let slot = 0; slot < total; slot++) {
      const fp = positions[team * total + slot] ?? { role: "MID" as RoleId, x: 0, z: 0 };
      const id = team === 0 ? slot + 1 : 101 + slot;
      const spec: PlayerSpec = {
        id,
        role: fp.role,
        stats,
        preferredFoot: "right",
        weakFoot: 3,
        traits: [],
        preferredRoles: [],
      };
      const profile: CachedPlayerPhysics = bakePlayerProfile(cfg, spec, controlPreset, tempo, env, {});
      const base = createPlayerState({ x: fp.x, y: 0, z: fp.z }, team === 0 ? math.pi / 2 : -math.pi / 2, profile);
      const mp: MatchPlayer = {
        ...base,
        id,
        teamId: team as TeamId,
        role: fp.role,
        activeFoot: "right",
        weakFoot: 3,
        stats,
        kickCooldownTicks: 0,
        passCooldownTicks: 0,
        slideTicks: 0,
        gkDive: false,
        teleportSeq: 1,
        pos: { x: fp.x, y: 0, z: fp.z },
      };
      players.push(mp);
    }
  }
  const rngSeed = opts?.seed ?? 1;
  // R2: начальный кикофф — seed_alternating (пара сида); scoringTeamAtKickoff — явный override.
  const initialKickoffTeam: TeamId = opts?.scoringTeamAtKickoff !== undefined ? opts.scoringTeamAtKickoff : ((rngSeed % 2) as TeamId);
  const rng = new Pcg32Rng(rngSeed);
  const rngState = rng.state.snapshot();
  const ball: MatchBall = {
    pos: { x: 0, y: rc.ballRadius, z: 0 },
    vel: zero(),
    spin: zero(),
    state: "free",
    ownerId: undefined,
    lastTouchTeamId: undefined,
    passTargetId: undefined,
    rehitLockTicks: 0,
    sleeping: false,
    sleepTicks: 0,
  };
  const teamContext: [TeamContext, TeamContext] = [
    { teamId: 0, controlPreset, formation: rc.formatId },
    { teamId: 1, controlPreset, formation: rc.formatId },
  ];
  const cameraHint: CameraHint = {
    focusWeight: { ball: 0.6, velocity: 0.25, openPartner: 0.15 },
    fovKickDeg: 0,
  };
  void dt;
  return {
    tick: 0,
    phase: "kickoff",
    half: 1,
    halfElapsedTicks: 0,
    halfTimeTicks: rc.halfTimeTicks,
    addedTimeTicks: 0,
    phaseTicks: 1,
    deadTicks: 0,
    clock: { elapsedTicks: 0, inPlayTicks: 0, halfTimeTicks: 0 },
    score: [0, 0],
    players,
    ball,
    rng: rngState,
    epoch: 1,
    teleportSeq: 1,
    teleported: true,
    cfgHash: cfg.manifest.cfg_hash,
    formatId: rc.formatId,
    activeTactic: opts?.tactic ?? "balanced",
    teamContext,
    cameraHint,
    lastTouchPlayerId: undefined,
    initialKickoffTeam,
    restart: { kind: "kickoff", team: initialKickoffTeam, pos: { x: 0, y: rc.ballRadius, z: 0 }, takerId: undefined },
    mutations: [],
    lostTick: [-1, -1],
    transitionPassCount: [0, 0],
    pressTriggerTick: [-1, -1],
    pressTriggerKind: [0, 0],
  };
}

/** Публичный алиас фабрики. */
export function createMatch(cfg: ImmutableConfig, opts?: MatchOptions): MatchState {
  return createMatchState(cfg, opts);
}

// ─────────────────────────────── Снимок ───────────────────────────────

export function toMatchSnapshot(state: MatchState): MatchSnapshot {
  const players: PlayerSnap[] = [];
  for (let i = 0; i < state.players.size(); i++) {
    const p = state.players[i];
    const snap: PlayerSnap = {
      id: p.id,
      teamId: p.teamId,
      role: p.role,
      pos: cloneVec(p.pos),
      vel: cloneVec(p.vel),
      yaw: p.yaw,
      animState: p.animState,
      animPhase: p.animPhase,
      stamina: p.stamina,
      activeFoot: p.activeFoot,
      flags: {
        hasBall: p.hasBall,
        shielding: p.shielding,
        sprinting: p.sprinting,
        sliding: p.sliding,
        recovering: p.recovering,
        stunned: p.stunned,
        knockedDown: p.knockedDown,
        gkDive: p.gkDive,
        charging: p.charging,
      },
      chargeRatio: p.chargeRatio,
      kickCooldownTicks: math.max(0, math.round(p.kickCooldownTicks)),
      slideTicks: math.max(0, math.round(p.slideTicks)),
      teleportSeq: p.teleportSeq,
    };
    players.push(snap);
  }
  const b = state.ball;
  const ball: BallSnap = {
    pos: cloneVec(b.pos),
    vel: cloneVec(b.vel),
    spin: cloneVec(b.spin),
    state: b.state,
    ownerId: b.ownerId !== undefined ? b.ownerId : LUA_NIL,
    lastTouchTeamId: b.lastTouchTeamId !== undefined ? b.lastTouchTeamId : LUA_NIL,
    passTargetId: b.passTargetId !== undefined ? b.passTargetId : LUA_NIL,
    rehitLockTicks: math.max(0, math.round(b.rehitLockTicks ?? 0)),
    teleportSeq: state.teleportSeq,
  };
  return {
    contractVersion: CONTRACT_VERSION,
    cfgHash: state.cfgHash,
    tick: state.tick,
    epoch: state.epoch,
    teleportSeq: state.teleportSeq,
    teleported: state.teleported,
    phase: state.phase,
    half: state.half,
    clock: { ...state.clock },
    score: [state.score[0], state.score[1]],
    players,
    ball,
    teamContext: [{ ...state.teamContext[0] }, { ...state.teamContext[1] }],
    cameraHint: { focusWeight: { ...state.cameraHint.focusWeight }, fovKickDeg: state.cameraHint.fovKickDeg },
    activeTactic: state.activeTactic,
    ...(state.restart.kind !== "none" ? { restartKind: state.restart.kind, restartTeam: state.restart.team } : {}),
  };
}

/** Детерминированный хэш состояния (FNV-1a по канонической строке; без RNG/времени). */
export function hashMatchState(state: MatchState): string {
  const text = stateFingerprint(state);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.size(); i++) {
    h = (h ^ strCharCodeAt(text, i)) >>> 0;
    h = imul32(h, 16777619) >>> 0;
  }
  return intToHex(h);
}

function numKey(v: number): string {
  // Нормализация -0 и нечисловых значений для побитового сравнения.
  if (!math.isfinite(v)) return "NaN";
  return v === 0 ? "0" : tostring(v);
}

export function stateFingerprint(state: MatchState): string {
  const parts: string[] = [];
  parts.push("t" + state.tick, "ph" + state.phase, "h" + state.half, "sc" + state.score[0] + ":" + state.score[1]);
  parts.push("et" + state.clock.elapsedTicks, "ip" + state.clock.inPlayTicks, "ht" + state.clock.halfTimeTicks);
  parts.push("at" + state.addedTimeTicks);
  parts.push(
    "rk" + state.restart.kind,
    "rt" + tostring(state.restart.team),
    "rtp" + (state.restart.takerId === undefined ? "n" : tostring(state.restart.takerId)),
    "rx" + numKey(state.restart.pos.x), "ry" + numKey(state.restart.pos.y), "rz" + numKey(state.restart.pos.z),
    "ik" + state.initialKickoffTeam,
  );
  parts.push("ep" + state.epoch, "ts" + state.teleportSeq, "tp" + (state.teleported ? 1 : 0));
  const b = state.ball;
  parts.push(
    "b",
    numKey(b.pos.x), numKey(b.pos.y), numKey(b.pos.z),
    numKey(b.vel.x), numKey(b.vel.y), numKey(b.vel.z),
    numKey(b.spin.x), numKey(b.spin.y), numKey(b.spin.z),
    b.state, b.ownerId === undefined ? "n" : tostring(b.ownerId), b.lastTouchTeamId === undefined ? "n" : tostring(b.lastTouchTeamId),
  );
  for (let i = 0; i < state.players.size(); i++) {
    const p = state.players[i];
    parts.push(
      "p" + p.id,
      numKey(p.pos.x), numKey(p.pos.y), numKey(p.pos.z),
      numKey(p.vel.x), numKey(p.vel.z),
      numKey(p.yaw), numKey(p.stamina), numKey(p.kickCooldownTicks), numKey(p.passCooldownTicks),
      p.animState,
      tostring(p.hasBall ? 1 : 0),
      tostring(p.sliding ? 1 : 0),
      tostring(p.knockedDown ? 1 : 0),
      tostring(p.stunned ? 1 : 0),
    );
  }
  parts.push("r" + state.rng.hi + ":" + state.rng.lo);
  const muts = state.mutations !== undefined ? state.mutations : []; // partial-state литералы (тесты)
  for (let i = 0; i < muts.size(); i++) {
    const mu = muts[i];
    parts.push(
      "mu" + mu.mutationId + ":" + mu.level + ":" + (mu.teamId === undefined ? "n" : tostring(mu.teamId)) +
        ":" + mu.tickStart + ":" + mu.tickEnd,
    );
  }
  // AI-07: тики потерь (должны совпадать у реплея/эталона).
  const lt = state.lostTick !== undefined ? state.lostTick : [-1, -1];
  parts.push("lt" + lt[0] + ":" + lt[1]);
  const tp = state.transitionPassCount !== undefined ? state.transitionPassCount : [0, 0];
  parts.push("tp" + tp[0] + ":" + tp[1]);
  const ptt = state.pressTriggerTick !== undefined ? state.pressTriggerTick : [-1, -1];
  const ptk = state.pressTriggerKind !== undefined ? state.pressTriggerKind : [0, 0];
  parts.push("pt" + ptt[0] + ":" + ptt[1] + ":" + ptk[0] + ":" + ptk[1]);
  return parts.join("|");
}

// ─────────────────────────────── Боты (детерминированные) ───────────────────────────────

// M08 (AI-03): botTick (вместе с botHash/applyAimError/makeCmd/norm2D/microOf) вынесен
// в core/ai/AiSystem.ts; здесь — реэкспорт для обратной совместимости (Match.botTick, тесты).
export { botTick };

// ─────────────────────────────── MatchSim ───────────────────────────────

export class MatchSim {
  private readonly cfg: ImmutableConfig;
  private readonly opts: MatchOptions | undefined;
  private readonly defense: DefenseSystem;
  private readonly resolver: ActionResolver;
  private readonly attack: AttackSystem;
  private readonly addedTimeCfg: AddedTimeConfig;
  private readonly paWindowTicks: number;
  private readonly mutPipe: ModifierPipeline | undefined;
  private readonly mutSched: MutationScheduler | undefined;
  /** M09-инвентарь-б (R1 weather-only): grip подошвы = множитель runSpeed (clear → 1). */
  private readonly bootsGrip: number;
  private pa: PlayAdvantageState = { kind: "none" };
  /** R3.3: счётчики фолов по таймам (накопление K6: с limit+1 — удар с10-м отметки). */
  private foulCounts: [number, number] = [0, 0];
  private foulHalf = 1;

  constructor(cfg: ImmutableConfig, opts?: MatchOptions) {
    this.cfg = cfg;
    this.opts = opts;
    this.defense = new DefenseSystem(cfg);
    this.resolver = new ActionResolver(cfg);
    this.attack = new AttackSystem();
    this.addedTimeCfg = readAddedTimeConfig();
    const g = rawRecord(cfg.gameplay);
    const tackle = cfgObject(g["tackle_physics"]) ?? {};
    const foulRules = cfgObject(tackle["foul_rules"]) ?? {};
    this.paWindowTicks = secToTicks(cfgNumber(foulRules["play_advantage_window_sec"]) ?? 2.5, cfg.physics.fixed_dt);
    this.bootsGrip = weatherBootsGrip(cfg, opts?.weather ?? "clear");
    // M12: chaos-мутации — расписание от match-seed + Modifier Pipeline (KB 2.16 §4).
    const mutCfg = cfg.mutations;
    const mutForced = opts?.mutations === true;
    const mutOn = mutForced || (opts?.mutations !== false && mutCfg !== undefined && mutCfg.enabled);
    if (mutOn && mutCfg !== undefined) {
      const rc0 = resolveMatchConfig(cfg, opts);
      const matchTicks = rc0.halfTimeTicks * 2;
      this.mutSched = createMutationScheduler(mutCfg, opts?.seed ?? 1, cfg.physics.fixed_dt, matchTicks);
      this.mutPipe = createModifierPipeline(mutCfg.max_active, mutCfg.max_multiplier);
    } else {
      this.mutSched = undefined;
      this.mutPipe = undefined;
    }
  }

  /** M12-шаг2: число активных модификаторов пайплайна (тесты/диагностика синхронизации). */
  activeModifiers(): number {
    return this.mutPipe !== undefined ? this.mutPipe.activeCount() : 0;
  }

  private mutKey(mu: MutationActivation): string {
    return mu.mutationId + "@" + mu.tickStart + "@" + (mu.teamId === undefined ? "g" : tostring(mu.teamId));
  }

  /** M12-шаг2: синхронизация pipeline с активными мутациями состояния.
   * Добавляет/удаляет модификаторы по окнам [tickStart, tickEnd); командные (team_scope=team)
   * получают teamId → publish(hook, params, teamId) видит их только для своей команды.
   * Детерминировано: содержимое пайплайна — чистая функция от state на текущий тик. */
  private syncMutPipe(state: MatchState): void {
    const pipe = this.mutPipe;
    const defs = this.cfg.mutations?.mutations;
    if (pipe === undefined || defs === undefined) return;
    const tick = state.tick;
    const muts = state.mutations;
    // Желаемые активные (окно содержит тик).
    const want: string[] = [];
    for (let i = 0; i < muts.size(); i++) {
      const mu = muts[i];
      if (tick >= mu.tickStart && tick < mu.tickEnd) want.push(this.mutKey(mu));
    }
    // Удаление истёкших/снятых.
    const inPipe = pipe.ids();
    for (let i = 0; i < inPipe.size(); i++) {
      let keep = false;
      for (let j = 0; j < want.size(); j++) {
        if (want[j] === inPipe[i]) {
          keep = true;
          break;
        }
      }
      if (!keep) pipe.remove(inPipe[i]);
    }
    // Добавление стартовавших.
    for (let i = 0; i < want.size(); i++) {
      const key = want[i];
      let present = false;
      for (let j = 0; j < inPipe.size(); j++) {
        if (inPipe[j] === key) {
          present = true;
          break;
        }
      }
      if (present) continue;
      let act: MutationActivation | undefined;
      for (let j = 0; j < muts.size(); j++) {
        if (this.mutKey(muts[j]) === key) {
          act = muts[j];
          break;
        }
      }
      if (act === undefined) continue;
      let defI = -1;
      for (let j = 0; j < defs.size(); j++) {
        if (defs[j].id === act.mutationId) {
          defI = j;
          break;
        }
      }
      if (defI < 0) continue;
      const def = defs[defI];
      const lvl = def.levels[act.level - 1];
      if (lvl === undefined) continue;
      const effects: { [param: string]: number } = {};
      effects[def.effect_param] = lvl.mult;
      pipe.add({
        id: key,
        priority: def.priority,
        maxMultiplier: def.max_multiplier,
        effects,
        active: true,
        teamId: act.teamId,
      });
    }
  }

  reset(): void {
    this.defense.reset();
    this.resolver.reset();
    this.pa = { kind: "none" };
  }

  snapshot(state: MatchState): MatchSnapshot {
    return toMatchSnapshot(state);
  }

  private rc(): ResolvedMatchConfig {
    return resolveMatchConfig(this.cfg, this.opts);
  }

  /** Полный тик по уже разрешённым командам (и опциональным move-вводам игроков). */
  step(state: MatchState, cmds: readonly Command[], moves?: Record<number, MoveInput>): MatchStepResult {
    const cfg = this.cfg;
    // M09 #15: attackDir производный от тайма (flip во 2-м тайме).
    let rc = withHalfAttackDir(this.rc(), state.half);
    const dt = cfg.physics.fixed_dt;
    const nextS = cloneState(state);
    const events: MatchEvent[] = [];
    nextS.teleported = false;
    nextS.tick = state.tick + 1;
    nextS.clock.elapsedTicks = state.clock.elapsedTicks + 1;

    // M12: активации chaos-мутаций по расписанию (детерминировано от seed) + OnTick пайплайна.
    if (this.mutSched !== undefined) {
      const acts = this.mutSched.activationsAt(nextS.tick);
      for (let i = 0; i < acts.size(); i++) {
        const act = acts[i];
        nextS.mutations.push(act);
        // M12-шаг6 (контракт v2, санкция 24.12): событие активации мутации.
        events.push({
          type: "mutation_applied",
          tick: nextS.tick,
          ...(act.teamId !== undefined ? { teamId: act.teamId as TeamId } : {}),
          pos: eventPos(nextS.ball.pos),
          data: {
            mutationId: act.mutationId,
            level: act.level,
            tickStart: act.tickStart,
            tickEnd: act.tickEnd,
          },
        });
      }
      if (this.mutPipe !== undefined) this.mutPipe.publish("OnTick", { tick: nextS.tick });
    }
    // M12-шаг6: истечение — ровно на тик tickEnd (записи в state.mutations не удаляются —
    // история/replay; событие публикуется единожды, тик детерминирован).
    for (let i = 0; i < nextS.mutations.size(); i++) {
      const mu = nextS.mutations[i];
      if (nextS.tick === mu.tickEnd) {
        events.push({
          type: "mutation_expired",
          tick: nextS.tick,
          ...(mu.teamId !== undefined ? { teamId: mu.teamId as TeamId } : {}),
          pos: eventPos(nextS.ball.pos),
          data: {
            mutationId: mu.mutationId,
            level: mu.level,
            tickStart: mu.tickStart,
            tickEnd: mu.tickEnd,
          },
        });
      }
    }
    // M12-шаг2: пайплайн — производная от state.mutations (fingerprint/replay — источник истины).
    this.syncMutPipe(nextS);

    // Хэши фаз (A2 §3, DoD Волны4): fnv1a(serialize(state)) на каждом конце фазы.
    const finish = (): MatchStepResult => {
      // AI-07-шаг2 (TACTICS §12): детект ball_lost — владение ушло от команды
      // (пас T→T не считается: nextTeam === prevTeam). Запись lostTick[team] = тик итога.
      const prevOwner = state.ball.ownerId;
      if (prevOwner !== undefined && state.lostTick !== undefined) {
        const prevTeam = findPlayerById(state.players, prevOwner)?.teamId;
        const nextOwner = nextS.ball.ownerId;
        const nextTeam = nextOwner !== undefined ? findPlayerById(nextS.players, nextOwner)?.teamId : undefined;
        if (prevTeam !== undefined && nextTeam !== prevTeam) {
          // AI-07-шаг3 (БЗ 2.26 loss-line, A3б): потеря в финальной трети → авто-counterpress;
          // потеря вне зоны → возврат в блок (окно не открываем, прошлое окно сбрасываем).
          const dirS = rc.attackDir[prevTeam];
          if (lossLineZone(nextS.ball.pos.x, dirS, rc.halfX)) nextS.lostTick[prevTeam] = nextS.tick;
          else nextS.lostTick[prevTeam] = -1;
          if (nextS.transitionPassCount !== undefined) nextS.transitionPassCount[prevTeam] = 0;
        }
      }
      // T-COACH1-шаг2 (Эррера «≤3 паса»): рост счётчика пасов команды с момента потери.
      if (nextS.transitionPassCount !== undefined) {
        for (let i = 0; i < events.size(); i++) {
          const ev = events[i];
          if (ev.type === "pass" && ev.teamId !== undefined) nextS.transitionPassCount[ev.teamId] += 1;
        }
      }
      // T-COACH1-шаг3а (coaches/8 A2 Рангник): пространственные триггеры — свежий pass-событие
      // соперника фиксируется ПРОТИВОПОЛОЖНОЙ команде (кто пасует назад/боково/в изоляцию — на него давят).
      if (nextS.pressTriggerTick !== undefined && nextS.pressTriggerKind !== undefined) {
        for (let i = 0; i < events.size(); i++) {
          const ev = events[i];
          if (ev.type !== "pass" || ev.teamId === undefined || ev.data === undefined) continue;
          const dirT = rc.attackDir[ev.teamId];
          const advance = ev.data.dx * dirT;
          let kind = 0;
          if (advance < -2) kind = 1; // пас назад
          else if (math.abs(advance) <= 2 && math.abs(ev.data.dz) >= 5) kind = 2; // поперёк (square/горизонтальный)
          else if (ev.data.isolated) kind = 3; // изолированный адресат (фул-бэк-прокси)
          if (kind > 0) {
            const opp = 1 - ev.teamId;
            nextS.pressTriggerTick[opp] = nextS.tick;
            nextS.pressTriggerKind[opp] = kind;
          }
        }
      }
      const out: MatchStepResult = { state: nextS, events, snapshot: toMatchSnapshot(nextS) };
      if (nextS.phase !== state.phase) out.phaseHash = hashMatchState(nextS);
      return out;
    };

    // ── 1. Фазовые переходы (kickoff / half_time / full_time) ──
    if (nextS.phase === "kickoff") {
      nextS.phaseTicks -= 1;
      if (nextS.phaseTicks <= 0) {
        nextS.phase = "in_play";
        nextS.phaseTicks = 0;
        // R3.3: рестарт живёт, пока тейкер не отдал мяч (таймаут ввода/стенка читают restartKind).
        const frs = nextS.restart;
        const takerHolds =
          frs.kind !== "none" &&
          frs.takerId !== undefined &&
          nextS.ball.state === "held" &&
          nextS.ball.ownerId === frs.takerId;
        if (!takerHolds) {
          nextS.restart = { kind: "none", team: 0, pos: { x: 0, y: 0, z: 0 }, takerId: undefined };
        }
        events.push({ type: "kickoff", tick: nextS.tick, pos: eventPos(nextS.ball.pos) });
      }
      return finish();
    }
    if (nextS.phase === "half_time") {
      nextS.clock.halfTimeTicks += 1;
      nextS.phaseTicks -= 1;
      if (nextS.phaseTicks <= 0) {
        nextS.half = 2;
        nextS.halfElapsedTicks = 0;
        // R3.3: счётчики накопления фолов — по таймам.
        this.foulCounts = [0, 0];
        this.foulHalf = 2;
        // M09 #15: смена сторон — attackDir зеркально со 2-м таймом (flip производный от half).
        rc = withHalfAttackDir(this.rc(), 2);
        // R3.6: кикофф 2-го тайма — команда, НЕ открывавшая матч.
        this.applyRestart(nextS, rc, "kickoff", (1 - nextS.initialKickoffTeam) as TeamId, { x: 0, y: rc.ballRadius, z: 0 });
        events.push({ type: "kickoff", tick: nextS.tick, pos: eventPos(nextS.ball.pos) });
      }
      return finish();
    }
    if (nextS.phase === "full_time") {
      return finish();
    }

    // ── 2. Кулдауны игроков ──
    for (let i = 0; i < nextS.players.size(); i++) {
      const p = nextS.players[i];
      if (p.kickCooldownTicks > 0) p.kickCooldownTicks -= 1;
      if (p.passCooldownTicks > 0) p.passCooldownTicks -= 1;
      if (p.sliding) p.slideTicks = math.max(0, p.slideTicks - 1);
      else p.slideTicks = 0;
    }

    // ── 3. Локомоция/дриблинг ──
    const heldBefore = nextS.ball.state === "held" ? findPlayerById(nextS.players, nextS.ball.ownerId) : undefined;
    for (let i = 0; i < nextS.players.size(); i++) {
      const p = nextS.players[i];
      p.hasBall = heldBefore !== undefined && heldBefore.id === p.id;
    }
    const ballLoco = { pos: nextS.ball.pos, vel: nextS.ball.vel, ownerId: nextS.ball.ownerId };
    // M12-шаг2: командные effect_param на тик (OnTick-публикация с teamId → Locomotion).
    const mutsActive = this.mutPipe !== undefined && this.mutPipe.activeCount() > 0;
    let runMulT: number[] = [1, 1];
    let drbMulT: number[] = [1, 1];
    if (mutsActive && this.mutPipe !== undefined) {
      for (let t = 0; t < 2; t++) {
        const tm = this.mutPipe.publish("OnTick", { run_speed_mult: 1, dribble_control_mult: 1 }, t);
        runMulT[t] = tm.run_speed_mult;
        drbMulT[t] = tm.dribble_control_mult;
      }
    }
    for (let i = 0; i < nextS.players.size(); i++) {
      const p = nextS.players[i];
      if (p.sliding || p.knockedDown || p.stunned) continue;
      const rawMove = moves !== undefined ? moves[p.id] : undefined;
      const held = rawMove ?? { x: 0, z: 0, sprint: false };
      const mv: MoveInput = p.recovering ? { x: 0, z: 0, sprint: false } : held;
      const stepped = mutsActive || this.bootsGrip !== 1
        ? stepPlayer(p, mv, ballLoco, cfg, { runSpeed: runMulT[p.teamId] * this.bootsGrip, dribble: drbMulT[p.teamId] })
        : stepPlayer(p, mv, ballLoco, cfg);
      const np = stepped.player;
      p.pos = np.pos;
      p.vel = np.vel;
      p.yaw = np.yaw;
      p.animState = np.animState;
      p.animPhase = np.animPhase;
      p.stamina = np.stamina;
      p.sprinting = np.sprinting;
      p.hasBall = np.hasBall;
      p.shielding = p.shielding;
    }

    // ── 4. AttackSystem: удары/пасы ──
    const attackCmds: Command[] = [];
    for (let i = 0; i < cmds.size(); i++) {
      const c = cmds[i];
      if (strIndexOf(c.type, "shot.") === 0 || strIndexOf(c.type, "pass.") === 0) attackCmds.push(c);
    }
    sortBy(attackCmds, (a, b) => (a.playerId !== b.playerId ? a.playerId - b.playerId : a.seq - b.seq));
    if (attackCmds.size() > 0) {
      const rng = new Pcg32Rng(0);
      rng.state.restore(nextS.rng);
      for (let i = 0; i < attackCmds.size(); i++) {
        const cmd = attackCmds[i];
        const p = findPlayerById(nextS.players, cmd.playerId);
        if (p === undefined) continue;
        const teamHasPossession =
          (nextS.ball.state === "held" && findPlayerById(nextS.players, nextS.ball.ownerId)?.teamId === p.teamId) ||
          nextS.ball.lastTouchTeamId === p.teamId;
        const team: AttackTeam = {
          teamId: p.teamId,
          hasPossession: teamHasPossession,
          opponentTouched: nextS.ball.lastTouchTeamId !== undefined && nextS.ball.lastTouchTeamId !== p.teamId,
          controlPreset: nextS.teamContext[p.teamId].controlPreset,
        };
        const attackPlayer: AttackPlayerState = {
          id: p.id,
          teamId: p.teamId,
          pos: p.pos,
          vel: p.vel,
          yaw: p.yaw,
          activeFoot: p.activeFoot,
          weakFoot: p.weakFoot,
          stamina: p.stamina,
          energy: p.stamina,
          kickCooldownTicks: p.kickCooldownTicks,
          passCooldownTicks: p.passCooldownTicks,
        };
        const mates: AttackPlayerState[] = [];
        for (let k = 0; k < nextS.players.size(); k++) {
          const m = nextS.players[k];
          if (m.teamId !== p.teamId || m.id === p.id) continue;
          mates.push({
            id: m.id,
            teamId: m.teamId,
            pos: m.pos,
            vel: m.vel,
            yaw: m.yaw,
            activeFoot: m.activeFoot,
            weakFoot: m.weakFoot,
            stamina: m.stamina,
            energy: m.stamina,
          });
        }
        const opts: AttackOptions = {
          teammates: mates,
          passTargetId: undefined,
          goalHalfWidth: rc.goalHalfWidth,
          goalLineX: rc.goalLineX,
          attackDirX: rc.attackDir[p.teamId],
        };
        // M12-шаг2: OnShot/OnPass → effect_param (shot_power_mult / pass_power_mult).
        if (this.mutPipe !== undefined && this.mutPipe.activeCount() > 0) {
          const shotMul = this.mutPipe.publish("OnShot", { shot_power_mult: 1 }, p.teamId);
          const passMul = this.mutPipe.publish("OnPass", { pass_power_mult: 1 }, p.teamId);
          opts.shotPowerMult = shotMul.shot_power_mult;
          opts.passPowerMult = passMul.pass_power_mult;
        }
        const res = this.attack.execute(cmd, attackPlayer, nextS.ball, team, rng, cfg, p.profile, opts);
        if (res.action !== "none") {
          nextS.ball.vel = cloneVec(res.ball.vel);
          nextS.ball.spin = cloneVec(res.ball.spin);
          nextS.ball.state = res.ball.state;
          nextS.ball.ownerId = res.ball.ownerId;
          nextS.ball.lastTouchTeamId = res.ball.lastTouchTeamId;
          nextS.ball.passTargetId = res.ball.passTargetId;
          nextS.ball.rehitLockTicks = math.max(nextS.ball.rehitLockTicks ?? 0, 2);
          nextS.ball.sleeping = false;
          nextS.ball.sleepTicks = 0;
          for (let e = 0; e < res.events.size(); e++) events.push(res.events[e]);
          if (res.action === "shot") p.kickCooldownTicks = res.cooldownTicks;
          else p.passCooldownTicks = res.cooldownTicks;
          p.hasBall = false;
          nextS.lastTouchPlayerId = p.id;
        }
      }
      nextS.rng = rng.state.snapshot();
    }

    // ── 5. DefenseSystem: отборы/подкаты/contain/jockey/плечо ──
    const defenseCmds: Command[] = [];
    for (let i = 0; i < cmds.size(); i++) {
      const c = cmds[i];
      if (strIndexOf(c.type, "def.") === 0) defenseCmds.push(c);
    }
    const defRes = this.defense.step(nextS.players, nextS.ball, defenseCmds, rc.ruleSet, {
      tick: nextS.tick,
      surfaceId: rc.surfaceId,
    });
    for (let i = 0; i < defRes.players.size(); i++) {
      const src = defRes.players[i];
      const dst = nextS.players[i];
      if (dst === undefined || src === undefined) continue;
      // DefenseSystem клонирует игрока целиком (...p), поэтому MatchPlayer-поля сохранены.
      nextS.players[i] = src as MatchPlayer;
    }
    nextS.ball = defRes.ball as MatchBall;
    const paFouls: MatchEvent[] = [];
    for (let e = 0; e < defRes.events.size(); e++) {
      const ev = defRes.events[e];
      if (ev.type === "foul") {
        paFouls.push(ev);
        continue;
      }
      events.push(ev);
      if ((ev.type === "tackle" || ev.type === "tackle_hit" || ev.type === "slide") && ev.playerId !== undefined) {
        nextS.lastTouchPlayerId = ev.playerId;
      }
    }

    // ── 6. Мяч: дриблинг (held) или шаг физики ──
    const ownerNow = nextS.ball.state === "held" ? findPlayerById(nextS.players, nextS.ball.ownerId) : undefined;
    if (nextS.ball.state === "held") {
      if (ownerNow === undefined || ownerNow.knockedDown) {
        nextS.ball.state = "free";
        nextS.ball.ownerId = undefined;
        nextS.ball.sleeping = false;
      } else {
        ownerNow.hasBall = true;
        const dir = facingOf(ownerNow.yaw);
        const touchDist = ownerNow.profile.target_offset + ownerNow.profile.leash_radius * 0.5;
        nextS.ball.pos = {
          x: ownerNow.pos.x + dir.x * touchDist,
          y: rc.ballRadius,
          z: ownerNow.pos.z + dir.z * touchDist,
        };
        nextS.ball.vel = cloneVec(ownerNow.vel);
        nextS.ball.spin = zero();
        nextS.ball.sleeping = false;
        nextS.ball.sleepTicks = 0;
        // T1-fix: счётчик непрерывного удержания + антистолл-таймаут (решение Архитектора по T1).
        const holdContinues =
          state.ball.state === "held" && state.ball.ownerId !== undefined && state.ball.ownerId === nextS.ball.ownerId;
        nextS.ball.holdTicks = holdContinues ? (state.ball.holdTicks ?? 0) + 1 : 1;
        if ((nextS.ball.holdTicks ?? 0) > BALL_HOLD_LIMIT_TICKS) {
          const releaseDirX = rc.attackDir[ownerNow.teamId];
          nextS.ball.state = "free";
          nextS.ball.ownerId = undefined;
          nextS.ball.holdTicks = 0;
          nextS.ball.vel = { x: releaseDirX * 16, y: 0, z: 0 };
          nextS.ball.rehitLockTicks = math.max(nextS.ball.rehitLockTicks ?? 0, 15);
          nextS.ball.sleeping = false;
          nextS.ball.sleepTicks = 0;
          ownerNow.hasBall = false;
        }
      }
    } else {
      nextS.ball.holdTicks = 0; // T1-fix: мяч не удержан — сбрасываем счётчик.
      const planes: PlaneCollider[] = [{ n: { x: 0, y: 1, z: 0 }, d: 0, surfaceId: rc.surfaceId, kind: "ground" }];
      const physIn: PhysicsBallState = {
        pos: cloneVec(nextS.ball.pos),
        vel: cloneVec(nextS.ball.vel),
        spin: cloneVec(nextS.ball.spin),
        sleeping: nextS.ball.sleeping === true,
        sleepTicks: nextS.ball.sleepTicks ?? 0,
      };
      // M09-инвентарь-б: физпресет формата (ball_preset) → отскок/радиус stepBall.
      const bp = cfg.physics.ball_presets[rc.format.format.ball_preset];
      const env: BallEnv = {
        cfg: cfg.physics,
        surfaces: cfg.surfaces,
        surfaceId: rc.surfaceId,
        planes,
        spheres: [],
        dt,
        tSec: nextS.clock.elapsedTicks * dt,
        ...(bp !== undefined ? { e5Mult: bp.e5_mult, ballRadius: bp.R } : {}),
      };
      const stepped = stepBall(physIn, env);
      nextS.ball.pos = cloneVec(stepped.ball.pos);
      nextS.ball.vel = cloneVec(stepped.ball.vel);
      nextS.ball.spin = cloneVec(stepped.ball.spin);
      nextS.ball.sleeping = stepped.ball.sleeping;
      nextS.ball.sleepTicks = stepped.ball.sleepTicks;
      for (let h = 0; h < stepped.events.size(); h++) {
        const hit: BallHit = stepped.events[h];
        if (hit.kind === "post" || hit.kind === "sphere") {
          events.push({
            type: "post_hit",
            tick: nextS.tick,
            pos: eventPos(hit.pos),
            data: {
              speedBefore: hit.speedBefore,
              speedAfter: hit.speedAfter,
              normal: cloneVec(hit.normal),
              pos: eventPos(hit.pos),
            },
          });
        }
      }
    }

    // ── 6а. R3.3: завершение рестарта при отдаче мяча тейкером; просрочка ввода → turnover ──
    if (nextS.phase === "in_play" && nextS.restart.kind !== "none") {
      const rs = nextS.restart;
      const takerHolds = nextS.ball.state === "held" && nextS.ball.ownerId === rs.takerId;
      if (!takerHolds) {
        nextS.restart = { kind: "none", team: 0, pos: { x: 0, y: 0, z: 0 }, takerId: undefined };
      } else if (rc.ruleSet["turnover_on_timeout"] === true && ownerNow !== undefined) {
        const toS = cfgNumber(rc.ruleSet["restart_timeout_sec"]);
        if (toS !== undefined && toS > 0 && (nextS.ball.holdTicks ?? 0) > secToTicks(toS, dt)) {
          // Просроченный ввод (futsal K6:4 с) → мяч ближайшему сопернику у точки + фол-событие.
          let best: MatchPlayer | undefined;
          let bestD = math.huge;
          for (let i = 0; i < nextS.players.size(); i++) {
            const q = nextS.players[i];
            if (q.teamId === rs.team || q.knockedDown || q.stunned) continue;
            const d = dist2D(q.pos, rs.pos);
            if (d < bestD || (d === bestD && best !== undefined && q.id < best.id)) {
              bestD = d;
              best = q;
            }
          }
          if (best !== undefined) {
            nextS.teleportSeq += 1;
            best.pos = { x: rs.pos.x, y: 0, z: rs.pos.z };
            best.vel = zero();
            best.animState = "idle";
            best.animPhase = 0;
            best.teleportSeq = nextS.teleportSeq;
            clampPlayerPos(best, rc.halfX, rc.halfZ, rc.clampMargin);
            nextS.ball = {
              pos: { x: rs.pos.x, y: rc.ballRadius, z: rs.pos.z },
              vel: zero(),
              spin: zero(),
              state: "held",
              ownerId: best.id,
              lastTouchTeamId: best.teamId,
              passTargetId: undefined,
              rehitLockTicks: 0,
              sleeping: false,
              sleepTicks: 0,
            };
            nextS.lastTouchPlayerId = best.id;
            for (let i = 0; i < nextS.players.size(); i++) nextS.players[i].hasBall = nextS.players[i].id === best.id;
            events.push({ type: "foul", tick: nextS.tick, teamId: rs.team, pos: eventPos(rs.pos) });
            nextS.restart = { kind: "none", team: 0, pos: { x: 0, y: 0, z: 0 }, takerId: undefined };
          }
        }
      }
    }

    // ── 7. Подбор мяча (free / in_flight после lock) ──
    if (nextS.ball.state !== "held" && nextS.ball.state !== "dead" && nextS.ball.state !== "goal") {
      const lock = nextS.ball.rehitLockTicks ?? 0;
      if (lock > 0) {
        nextS.ball.rehitLockTicks = lock - 1;
      } else {
        let best: MatchPlayer | undefined = undefined;
        let bestD = math.huge;
        for (let i = 0; i < nextS.players.size(); i++) {
          const p = nextS.players[i];
          if (p.knockedDown || p.stunned) continue;
          const d = dist2D(p.pos, nextS.ball.pos);
          if (d > rc.pickupRadius) continue;
          if (nextS.ball.pos.y > 1.2) continue;
          // Приоритет адресату паса, если он в радиусе подбора.
          const prefer = nextS.ball.passTargetId !== undefined && nextS.ball.passTargetId === p.id;
          const score = d - (prefer ? 1.0 : 0);
          let betterPick = score < bestD;
          if (best !== undefined && score === bestD) {
            // T1-fix: точная равная гонка — детерминированное чередование по чётности тика.
            // Раньше строгий `<` всегда отдавал равный подбор первому в массиве (team0),
            // что и удерживало win0=100% и нулевые passes/цели team1 (решение по T1).
            betterPick = nextS.tick % 2 === 0 ? p.id < best.id : p.id > best.id;
          }
          if (betterPick) {
            bestD = score;
            best = p;
          }
        }
        // R3.3: GK не берёт бэкпасс при gk_can_catch_backpass=false [упрощение: любое касание своих].
        if (best !== undefined && best.role === "GK" && rc.ruleSet["gk_can_catch_backpass"] === false) {
          const ltId = nextS.lastTouchPlayerId;
          if (ltId !== undefined && ltId !== best.id) {
            const ltP = findPlayerById(nextS.players, ltId);
            if (ltP !== undefined && ltP.teamId === best.teamId) best = undefined;
          }
        }
        if (best !== undefined) {
          nextS.ball.state = "held";
          nextS.ball.ownerId = best.id;
          nextS.ball.lastTouchTeamId = best.teamId;
          nextS.ball.passTargetId = undefined;
          nextS.ball.rehitLockTicks = 0;
          nextS.ball.sleeping = false;
          nextS.ball.sleepTicks = 0;
          for (let i = 0; i < nextS.players.size(); i++) nextS.players[i].hasBall = nextS.players[i].id === best.id;
          nextS.lastTouchPlayerId = best.id;
        }
      }
    }

    // ── 8. Границы поля для игроков ──
    if (rawRecord(rawRecord(cfg.match)["field_bounds_guard"])["clamp_players"] !== false) {
      for (let i = 0; i < nextS.players.size(); i++) clampPlayerPos(nextS.players[i], rc.halfX, rc.halfZ, rc.clampMargin);
    }

    // ── 9. Гол / аут ──
    if (nextS.phase === "in_play") {
      const b = nextS.ball;
      const overGoalLine = b.pos.x > rc.halfX || b.pos.x < -rc.halfX;
      const inGoalZ = math.abs(b.pos.z) <= rc.goalHalfWidth;
      const underBar = b.pos.y <= rc.goalHeight;
      if (overGoalLine && inGoalZ && underBar) {
        const scoringTeam: TeamId = b.pos.x > 0 ? 0 : 1;
        nextS.score[scoringTeam] += 1;
        const scorer = nextS.lastTouchPlayerId;
        events.push({
          type: "goal",
          tick: nextS.tick,
          teamId: scoringTeam,
          ...(scorer !== undefined ? { playerId: scorer } : {}),
          pos: eventPos(b.pos),
          data: { teamId: scoringTeam, shotSpeed: len(b.vel), scorerId: scorer !== undefined ? scorer : LUA_NIL },
        });
        // R3.1/R2: после гола — кикофф с центра пропустившей (held-старт тейкера).
        const kickoffTeam: TeamId = rc.restartKickoffTeam === "conceding" ? ((1 - scoringTeam) as TeamId) : scoringTeam;
        this.applyRestart(nextS, rc, "kickoff", kickoffTeam, { x: 0, y: rc.ballRadius, z: 0 });
      } else if (math.abs(b.pos.z) > rc.halfZ || math.abs(b.pos.x) > rc.halfX) {
        const isTouch = math.abs(b.pos.z) > rc.halfZ;
        events.push({
          type: isTouch ? "out_touch" : b.pos.x > 0 ? "out_goal_right" : "out_goal_left",
          tick: nextS.tick,
          ...(b.lastTouchTeamId !== undefined ? { teamId: b.lastTouchTeamId } : {}),
          pos: eventPos(b.pos),
        });
        // R3.1: тип/команда рестарта по lastTouchTeamId (R2-таблица, разрез по формату restart.type).
        const lastTouch = b.lastTouchTeamId;
        if (isTouch) {
          // Аут с боковой → вбрасывание команде, НЕ коснувшейся последней (Law15).
          const throwTeam: TeamId = lastTouch !== undefined ? ((1 - lastTouch) as TeamId) : 0;
          const exitX = math.max(-rc.halfX, math.min(rc.halfX, b.pos.x));
          const side = b.pos.z >= 0 ? 1 : -1;
          this.applyRestart(nextS, rc, "throw_in", throwTeam, { x: exitX, y: rc.ballRadius, z: side * rc.halfZ });
        } else {
          // Аут за воротами: команда, оборонявшая эту линию (x>0 → линия team1, атака team0).
          const defending: TeamId = b.pos.x > 0 ? 1 : 0;
          const attacking: TeamId = (1 - defending) as TeamId;
          const pb = rc.format.format.penalty_box;
          const inset = (pb.length > 0 ? pb[0] : 12) / 3;
          const gkX = (defending === 1 ? 1 : -1) * (rc.halfX - inset);
          if (rc.restartGoalLineType === "goal_line") {
            //3v3 (UEFS): без угловых — ввод с линии ворот, противоположной последнему касанию.
            const lineTeam: TeamId = lastTouch !== undefined ? ((1 - lastTouch) as TeamId) : defending;
            this.applyRestart(nextS, rc, "goal_kick", lineTeam, { x: gkX, y: rc.ballRadius, z: 0 });
          } else if (lastTouch === defending) {
            // Угол: оборона последняя касалась → атакующей (FIFA/IFAB).
            const cornerX = (defending === 1 ? 1 : -1) * rc.halfX;
            const cornerZ = (b.pos.z >= 0 ? 1 : -1) * rc.halfZ;
            this.applyRestart(nextS, rc, "corner", attacking, { x: cornerX, y: rc.ballRadius, z: cornerZ });
          } else {
            // Удар от ворот: атака последняя (или нет касания) → GK обороны.
            this.applyRestart(nextS, rc, "goal_kick", defending, { x: gkX, y: rc.ballRadius, z: 0 });
          }
        }
      }
    }

    // ── 10. Таймер половины (half_time / full_time) ──
    if (nextS.phase === "in_play") {
      nextS.halfElapsedTicks += 1;
      nextS.clock.inPlayTicks += 1;
      if (shouldEndHalf(nextS.halfElapsedTicks, nextS.halfTimeTicks, nextS.addedTimeTicks)) {
        if (nextS.half === 1) {
          nextS.phase = "half_time";
          nextS.phaseTicks = rc.halfTimeBreakTicks;
          events.push({ type: "half_time", tick: nextS.tick, pos: eventPos(nextS.ball.pos) });
        } else {
          nextS.phase = "full_time";
          nextS.phaseTicks = 0;
          events.push({ type: "full_time", tick: nextS.tick, pos: eventPos(nextS.ball.pos) });
        }
      }
    }

    // ── 11. Преимущество (отложенный свисток) и компенсированное время ──
    const paRes = stepPlayAdvantage(
      this.pa,
      paFouls,
      events,
      nextS.ball.lastTouchTeamId,
      nextS.ball.state === "held",
      this.paWindowTicks,
      nextS.tick,
    );
    this.pa = paRes.state;
    for (let i = 0; i < paRes.emitted.size(); i++) events.push(paRes.emitted[i]);

    // ── 11а. R3.3: свисток фола → свободный удар (placement по позиции фола; Этап2/K6) ──
    if (nextS.phase === "in_play" && nextS.ball.state !== "goal" && nextS.ball.state !== "dead") {
      for (let i = 0; i < paRes.emitted.size(); i++) {
        const evF = paRes.emitted[i];
        if (evF.type !== "foul" || evF.teamId === undefined) continue;
        const offender = evF.teamId;
        const fouled = (1 - offender) as TeamId;
        this.foulCounts[offender] += 1;
        const limit = cfgNumber(rc.ruleSet["accumulated_fouls_limit"]) ?? 0;
        let posF = { x: evF.pos.x, y: rc.ballRadius, z: evF.pos.z };
        let minDF: number | undefined;
        if (limit > 0 && this.foulCounts[offender] > limit) {
          // K6: с limit+1-го фола тайма — удар с10-метровой отметки по центру, без стенки.
          posF = { x: rc.attackDir[fouled] * (rc.halfX - 10), y: rc.ballRadius, z: 0 };
          minDF = rc.restartDistM;
        } else if (rc.ruleSet["free_kick_wall_allowed"] !== false) {
          minDF = rc.wallDistM;
        }
        this.applyRestart(nextS, rc, "free_kick", fouled, posF, minDF);
      }
    }

    // Компенсированное время фиксируется только до достижения базового лимита половины
    // (регламент: added time считается на 45/90 мин), поэтому условие строго < halfTimeTicks.
    if (nextS.halfElapsedTicks < nextS.halfTimeTicks) {
      for (let i = 0; i < events.size(); i++) {
        nextS.addedTimeTicks += addedTicksForEvent(events[i].type, this.addedTimeCfg, dt);
      }
    }

    // Защита от NaN/Inf на выходе (никаких «взрывов» в авто-матчах).
    sanitizeState(nextS, rc);

    return finish();
  }

  /** Полный тик с входом InputFrame[]: InputFrame → ActionResolver → step(). */
  stepInput(state: MatchState, frames: readonly InputFrame[]): MatchStepResult {
    const rc = this.rc();
    const cmds: Command[] = [];
    const moves: Record<number, MoveInput> = {};
    const cfg = this.cfg;
    for (let i = 0; i < frames.size(); i++) {
      const frame = frames[i];
      const p = findPlayerById(state.players, frame.playerId);
      if (p === undefined) continue;
      const dx = frame.move.x / 127;
      const dz = frame.move.z / 127;
      const hasDir = math.abs(frame.move.x) > 0 || math.abs(frame.move.z) > 0;
      // Ближайший соперник для nearOpponent.
      let nearOpp = false;
      for (let k = 0; k < state.players.size(); k++) {
        const q = state.players[k];
        if (q.teamId === p.teamId) continue;
        if (dist2D(p.pos, q.pos) <= 2.0) nearOpp = true;
      }
      const ownHalf = rc.attackDir[p.teamId] > 0 ? p.pos.x <= 0 : p.pos.x >= 0;
      const hasPoss = state.ball.state === "held" && findPlayerById(state.players, state.ball.ownerId)?.id === p.id;
      const rs: ResolveState = {
        context: hasPoss ? "with_ball" : "without_ball",
        substate: "normal",
        ballState: state.ball.state,
        ballSpeedMps: len(state.ball.vel),
        ownHalf,
        nearOpponent: nearOpp,
        role: p.role,
        hasDir,
      };
      const resolved = this.resolver.resolve(frame, rs);
      let sprint = false;
      for (let c = 0; c < resolved.size(); c++) {
        const cmd = resolved[c];
        cmds.push(cmd);
        if (strIndexOf(cmd.type, "sprint") >= 0) sprint = true;
      }
      moves[p.id] = { x: clamp(dx, -1, 1), z: clamp(dz, -1, 1), sprint };
      void cfg;
    }
    return this.step(state, cmds, moves);
  }

  /** Один тик с детерминированным ботом (Bot vs Bot). */
  stepBot(state: MatchState): MatchStepResult {
    const bot = botTick(state, this.cfg, this.opts);
    return this.step(state, bot.cmds, bot.moves);
  }

  /**
   * R3.1: единый механизм рестартов вместо «броска в центр».
   * Placement по типу, taker (GK для goal_kick / ближайший к точке), held-старт вводящей команды,
   * соперники ≥ minDistM ?? rc.restartDistM (R3.3: свободный — стенка wall_dist_m), статически при телепорте,
   * атрибуция — у вызывающего кода по lastTouchTeamId.
   */
  private applyRestart(
    nextS: MatchState,
    rc: ResolvedMatchConfig,
    kind: Exclude<RestartKind, "none">,
    team: TeamId,
    pos: Vec3,
    minDistM?: number,
  ): void {
    this.defense.reset();
    this.pa = { kind: "none" };
    nextS.teleportSeq += 1;
    nextS.epoch += 1;
    const positions = formationPositions(this.cfg, rc);
    const total = math.max(1, math.round(rc.format.format.total_per_team));
    //1) Все игроки — в позиции формации (детерминированный сброс).
    for (let i = 0; i < nextS.players.size(); i++) {
      const p = nextS.players[i];
      const pt = p.teamId;
      const slot = pt === 0 ? p.id - 1 : p.id - 101;
      const fp = positions[pt * total + slot] ?? positions[i % positions.size()] ?? { role: p.role, x: 0, z: 0 };
      p.pos = { x: fp.x, y: 0, z: fp.z };
      p.vel = zero();
      p.yaw = pt === 0 ? math.pi / 2 : -math.pi / 2;
      p.animState = "idle";
      p.animPhase = 0;
      p.hasBall = false;
      p.sliding = false;
      p.recovering = false;
      p.stunned = false;
      p.knockedDown = false;
      p.shielding = false;
      p.charging = false;
      p.chargeRatio = 0;
      p.sprinting = false;
      p.slideTicks = 0;
      p.gkDive = false;
      p.teleportSeq = nextS.teleportSeq;
      clampPlayerPos(p, rc.halfX, rc.halfZ, rc.clampMargin);
    }
    //2) Retreat: соперники команды ввода — не ближе restartDistM к точке (R2 dist_m), статически при телепорте.
    const minD = minDistM ?? rc.restartDistM;
    for (let i = 0; i < nextS.players.size(); i++) {
      const p = nextS.players[i];
      if (p.teamId === team) continue;
      const dx0 = p.pos.x - pos.x;
      const dz0 = p.pos.z - pos.z;
      const d0 = math.sqrt(dx0 * dx0 + dz0 * dz0);
      if (d0 >= minD) continue;
      let dx = dx0;
      let dz = dz0;
      if (d0 < 1e-6) {
        // Точка совпала с позицией — детерминированный отпор к своим воротам.
        dx = p.teamId === 0 ? -1 : 1;
        dz = 0;
      }
      const n = math.sqrt(dx * dx + dz * dz);
      p.pos.x = pos.x + (dx / n) * minD;
      p.pos.z = pos.z + (dz / n) * minD;
      clampPlayerPos(p, rc.halfX, rc.halfZ, rc.clampMargin);
      p.teleportSeq = nextS.teleportSeq;
    }
    //3) Taker: designated по типу рестарта.
    const taker = pickRestartTaker(nextS.players, kind, team, pos);
    if (taker !== undefined) {
      taker.pos = { x: pos.x, y: 0, z: pos.z };
      taker.vel = zero();
      taker.animState = "idle";
      taker.animPhase = 0;
      taker.teleportSeq = nextS.teleportSeq;
      clampPlayerPos(taker, rc.halfX, rc.halfZ, rc.clampMargin);
    }
    //4) Held-старт у вводящей команды (мяч у тейкера; фриз-фаза «замораживает» игроков).
    nextS.ball = {
      pos:
        taker !== undefined
          ? { x: taker.pos.x, y: rc.ballRadius, z: taker.pos.z }
          : { x: pos.x, y: rc.ballRadius, z: pos.z },
      vel: zero(),
      spin: zero(),
      state: taker !== undefined ? "held" : "free",
      ownerId: taker !== undefined ? taker.id : undefined,
      lastTouchTeamId: team,
      passTargetId: undefined,
      rehitLockTicks: 0,
      sleeping: false,
      sleepTicks: 0,
    };
    nextS.lastTouchPlayerId = taker !== undefined ? taker.id : undefined;
    nextS.restart = { kind, team, pos: { x: pos.x, y: pos.y, z: pos.z }, takerId: taker !== undefined ? taker.id : undefined };
    nextS.phase = "kickoff";
    nextS.phaseTicks = 1;
    nextS.teleported = true;
  }
}

/** R3.1: тейкер — GK для goal_kick (ближайший вратарь), иначе ближайший к точке ввода (tie → первый, id по возрастанию). */
function pickRestartTaker(players: MatchPlayer[], kind: Exclude<RestartKind, "none">, team: TeamId, pos: Vec3): MatchPlayer | undefined {
  if (kind === "goal_kick") {
    let gk: MatchPlayer | undefined;
    let bestG = math.huge;
    for (let i = 0; i < players.size(); i++) {
      const p = players[i];
      if (p.teamId !== team || p.role !== "GK") continue;
      const d = dist2D(p.pos, pos);
      if (d < bestG) {
        bestG = d;
        gk = p;
      }
    }
    if (gk !== undefined) return gk;
  }
  let best: MatchPlayer | undefined;
  let bestD = math.huge;
  for (let i = 0; i < players.size(); i++) {
    const p = players[i];
    if (p.teamId !== team) continue;
    const d = dist2D(p.pos, pos);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function sanitizeState(s: MatchState, rc: ResolvedMatchConfig): void {
  const checkVec = (v: Vec3): Vec3 => ({
    x: math.isfinite(v.x) ? v.x : 0,
    y: math.isfinite(v.y) ? v.y : rc.ballRadius,
    z: math.isfinite(v.z) ? v.z : 0,
  });
  s.ball.pos = checkVec(s.ball.pos);
  s.ball.vel = checkVec(s.ball.vel);
  s.ball.spin = checkVec(s.ball.spin);
  if (s.ball.pos.y < rc.ballRadius) s.ball.pos.y = rc.ballRadius;
  for (let i = 0; i < s.players.size(); i++) {
    const p = s.players[i];
    p.pos = checkVec(p.pos);
    p.vel = checkVec(p.vel);
    if (p.pos.y < 0) p.pos.y = 0;
    p.yaw = math.isfinite(p.yaw) ? p.yaw : 0;
    p.stamina = math.isfinite(p.stamina) ? clamp(p.stamina, 0, 1) : 1;
    p.animPhase = math.isfinite(p.animPhase) ? p.animPhase : 0;
  }
  // R3.1: санитизация рестарта (позиция finite, команды0/1).
  s.restart.pos = checkVec(s.restart.pos);
  if (s.restart.team !== 0 && s.restart.team !== 1) s.restart.team = 0;
  if (s.initialKickoffTeam !== 0 && s.initialKickoffTeam !== 1) s.initialKickoffTeam = 0;
}

/** Функциональная обёртка для одного тика (создаёт новый экземпляр защитной системы). */
export function stepMatch(cfg: ImmutableConfig, state: MatchState, cmds: readonly Command[], moves?: Record<number, MoveInput>): MatchStepResult {
  return new MatchSim(cfg).step(state, cmds, moves);
}

export const Match = { MatchSim, createMatchState, createMatch, toMatchSnapshot, stepMatch, botTick, hashMatchState };
