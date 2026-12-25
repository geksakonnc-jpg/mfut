// roblox/shared/ArcadeRuntime.ts — чистое ядро игрового цикла Roblox Arcade (без Roblox API/глобалей).
// Порт логики ArcadeMatch: слоты формата (3v3/5v5), режимы A/C, очередь ввода 1.1,
// рематч с новым сидом 1.2, автобаланс/наблюдатели 1.3/1.11, геометрия поля 1.10.
// Возвращает списки доставок (broadcasts/directs) вместо FireAllClients/FireClient.

import type { ImmutableConfig } from "../../core/config/types";
import { secToTicks } from "../../core/config/ConfigLoader";
import { ActionResolver, type ResolveState } from "../../core/input/ActionResolver";
import {
  MatchSim,
  botTick,
  createMatchState,
  type MatchOptions,
  type MatchPlayer,
  type MatchState,
} from "../../core/sim/MatchSim";
import type { Command, InputFrame, MatchEvent, TeamId, Vec3 } from "../../shared/contracts";
import { arraySlice, strIndexOf } from "../../shared/luau";
import { ArcadeSession, type SlotJoinResult, type StartPhase } from "./ArcadeSession";
import {
  geometryForFormat,
  nextMatchSeed,
  normalizeArcadeFormatId,
  normalizeArcadeGameMode,
  resolveArcadeFormat,
  type ArcadeFieldGeometry,
  type ArcadeFormatDef,
  type ArcadeFormatId,
  type ArcadeGameMode,
} from "./ArcadeFormats";
import {
  ServerInputQueue,
  clampMoveAxis,
  sanitizeInputPacket,
  type InputAcceptResult,
} from "./ArcadeInputQueue";
import type { ArcadeSnapshot, ClientInputPacket } from "./ArcadeProtocol";
import {
  ARCADE_COUNTDOWN_SEC,
  ARCADE_C_REMATCH_DELAY_SEC,
  ARCADE_FULL_SNAPSHOT_INTERVAL_TICKS,
  ARCADE_GRACE_SEC,
  ARCADE_RESYNC_COOLDOWN_SEC,
  ARCADE_SNAPSHOT_INTERVAL_TICKS,
  ARCADE_TICK_HZ,
} from "./init.shared";

export interface ArcadeRuntimeOptions extends MatchOptions {
  /** Режим демо: A (1 человек + AI), C (все боты). По умолчанию A. */
  mode?: ArcadeGameMode;
  /** Переопределение обратного отсчёта (тики; для тестов). */
  countdownTicks?: number;
  /** Переопределение паузы авто-рестарта режима C (тики; для тестов). */
  rematchDelayTicks?: number;
}

export type RuntimeInputResult = InputAcceptResult | "ignored" | "phase_ignored";

export interface ArcadeBroadcast {
  readonly snapshot: ArcadeSnapshot;
  readonly events: MatchEvent[];
}

export interface ArcadeDirect {
  readonly userId: number;
  readonly snapshot: ArcadeSnapshot;
  readonly events: MatchEvent[];
}

export interface ArcadeTickResult {
  broadcasts: ArcadeBroadcast[];
  directs: ArcadeDirect[];
  /** true в тике авто-рестарта режима C (новый сид). */
  rematchRequested: boolean;
}

export interface ArcadeAssignment {
  readonly userId: number;
  readonly slotId: number;
  readonly teamId: number;
}

export interface ArcadeSelectModeResult {
  readonly changed: boolean;
  readonly mode: ArcadeGameMode;
  readonly formatId: ArcadeFormatId;
  readonly seed: number;
  readonly assignments: ArcadeAssignment[];
  readonly observers: number[];
}

interface RuntimeSlot {
  readonly id: number;
  readonly teamId: TeamId;
  readonly resolver: ActionResolver;
  readonly queue: ServerInputQueue;
  lastMoveX: number;
  lastMoveZ: number;
  readonly frame: InputFrame;
  readonly frameMove: { x: number; z: number };
  readonly resolveState: ResolveState;
  readonly moveOut: { x: number; z: number; sprint: boolean };
}

const MAX_QUEUED_INPUTS = 8;
const NEAR_OPPONENT_DIST_M = 2.0;
const ZERO_MOVE = { x: 0, z: 0, sprint: false };

function findPlayerById(players: readonly MatchPlayer[], id: number | undefined): MatchPlayer | undefined {
  if (id === undefined) return undefined;
  for (let i = 0; i < players.size(); i++) {
    const p = players[i];
    if (p !== undefined && p.id === id) return p;
  }
  return undefined;
}

function dist2D(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return math.sqrt(dx * dx + dz * dz);
}

function vecLen(v: Vec3): number {
  return math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

function copyMatchOptions(src: ArcadeRuntimeOptions | undefined, formatId: ArcadeFormatId, seed: number): MatchOptions {
  const o: MatchOptions = {};
  if (src !== undefined) {
    if (src.halfTimeTicks !== undefined) o.halfTimeTicks = src.halfTimeTicks;
    if (src.halfTimeBreakTicks !== undefined) o.halfTimeBreakTicks = src.halfTimeBreakTicks;
    if (src.surfaceId !== undefined) o.surfaceId = src.surfaceId;
    if (src.controlPreset !== undefined) o.controlPreset = src.controlPreset;
    if (src.tempo !== undefined) o.tempo = src.tempo;
    if (src.stadium !== undefined) o.stadium = src.stadium;
    if (src.weather !== undefined) o.weather = src.weather;
    if (src.tactic !== undefined) o.tactic = src.tactic;
    if (src.scoringTeamAtKickoff !== undefined) o.scoringTeamAtKickoff = src.scoringTeamAtKickoff;
    if (src.aiStyles !== undefined) o.aiStyles = [src.aiStyles[0], src.aiStyles[1]];
    if (src.aiDifficulty !== undefined) o.aiDifficulty = src.aiDifficulty;
    if (src.aiDifficulties !== undefined) o.aiDifficulties = [src.aiDifficulties[0], src.aiDifficulties[1]];
  }
  o.formatId = formatId;
  o.seed = seed;
  if (o.tactic === undefined) o.tactic = "balanced";
  if (o.controlPreset === undefined) o.controlPreset = "standard";
  return o;
}

export class ArcadeRuntime {
  private readonly cfg: ImmutableConfig;
  private readonly fixedDt: number;
  private readonly rawOpts: ArcadeRuntimeOptions | undefined;
  private readonly countdownTicksValue: number;
  private readonly rematchDelayTicksValue: number;
  private readonly resyncCooldownTicks: number;

  private mode!: ArcadeGameMode;
  private formatId!: ArcadeFormatId;
  private formatDef!: ArcadeFormatDef;
  private botSeed!: number;
  private geometry!: ArcadeFieldGeometry;
  private opts!: MatchOptions;
  private sim!: MatchSim;
  private state!: MatchState;
  private slots: RuntimeSlot[] = [];
  private session!: ArcadeSession;
  private eventBatch: MatchEvent[] = [];
  private serverTick = 0;
  private cRematchTicksLeft = 0;
  /** После selectMode/rematch (пересборка матча) следующий тик шлёт full-снапшот всем. */
  private fullBroadcastPending = false;
  private connectedUsers: number[] = [];
  private lastResyncTick: Record<string, number> = {};

  constructor(cfg: ImmutableConfig, opts?: ArcadeRuntimeOptions) {
    this.cfg = cfg;
    this.fixedDt = cfg.physics.fixed_dt;
    this.rawOpts = opts;
    this.countdownTicksValue =
      opts !== undefined && opts.countdownTicks !== undefined && opts.countdownTicks > 0
        ? math.max(1, math.floor(opts.countdownTicks))
        : secToTicks(ARCADE_COUNTDOWN_SEC, this.fixedDt);
    this.rematchDelayTicksValue =
      opts !== undefined && opts.rematchDelayTicks !== undefined && opts.rematchDelayTicks > 0
        ? math.max(1, math.floor(opts.rematchDelayTicks))
        : secToTicks(ARCADE_C_REMATCH_DELAY_SEC, this.fixedDt);
    this.resyncCooldownTicks = math.max(1, math.round(ARCADE_RESYNC_COOLDOWN_SEC * ARCADE_TICK_HZ));

    const mode = normalizeArcadeGameMode(opts !== undefined ? opts.mode : undefined);
    const formatId = normalizeArcadeFormatId(opts !== undefined ? opts.formatId : undefined);
    const seedRaw = opts !== undefined && opts.seed !== undefined && math.isfinite(opts.seed) ? math.floor(opts.seed) : 1;
    const seed = seedRaw > 0 ? seedRaw : 1;
    this.buildMatch(seed, formatId, mode, false);
  }

  private makeSlot(id: number, teamId: TeamId): RuntimeSlot {
    return {
      id,
      teamId,
      resolver: new ActionResolver(this.cfg),
      queue: new ServerInputQueue({ maxQueued: MAX_QUEUED_INPUTS }),
      lastMoveX: 0,
      lastMoveZ: 0,
      frame: {
        tick: 0,
        playerId: id,
        move: { x: 0, z: 0 },
        buttons: 0,
        modifiers: 0,
        dpad: 0,
        seq: 0,
      },
      frameMove: { x: 0, z: 0 },
      resolveState: { context: "without_ball", substate: "normal" },
      moveOut: { x: 0, z: 0, sprint: false },
    };
  }

  /** Полная пересборка матча: слоты, сессия, MatchSim/state, резолверы, очереди, новый сид. */
  private buildMatch(seed: number, formatId: ArcadeFormatId, mode: ArcadeGameMode, rejoinConnected: boolean): void {
    this.mode = mode;
    this.formatId = formatId;
    this.formatDef = resolveArcadeFormat(formatId);
    this.botSeed = seed;
    this.geometry = geometryForFormat(this.cfg, formatId);
    this.opts = copyMatchOptions(this.rawOpts, formatId, seed);
    this.sim = new MatchSim(this.cfg, this.opts);
    this.state = createMatchState(this.cfg, this.opts);
    this.slots = [];
    for (let i = 0; i < this.formatDef.slotIds.size(); i++) {
      this.slots.push(this.makeSlot(this.formatDef.slotIds[i], this.formatDef.slotTeams[i] as TeamId));
    }
    this.eventBatch = [];
    this.serverTick = 0;
    this.cRematchTicksLeft = 0;
    this.fullBroadcastPending = false;
    this.lastResyncTick = {};
    this.session = new ArcadeSession({
      slotIds: this.formatDef.slotIds,
      slotTeams: this.formatDef.slotTeams,
      graceTicks: secToTicks(ARCADE_GRACE_SEC, this.fixedDt),
      countdownTicks: this.countdownTicksValue,
      matchSlots: this.formatDef.matchSlots,
      mode,
      allBots: mode === "C",
    });
    if (rejoinConnected) {
      const users = arraySlice(this.connectedUsers, 0);
      for (let i = 0; i < users.size(); i++) {
        const res = this.session.addPlayer(users[i]);
        if (res !== undefined) {
          const slot = this.slots[res.slotIndex];
          if (slot !== undefined) this.resetSlotInput(slot);
        }
      }
    }
  }

  private resetSlotInput(slot: RuntimeSlot): void {
    slot.resolver.reset();
    slot.queue.reset(false, 0);
    slot.lastMoveX = 0;
    slot.lastMoveZ = 0;
  }

  private hasConnectedUser(userId: number): boolean {
    for (let i = 0; i < this.connectedUsers.size(); i++) {
      if (this.connectedUsers[i] === userId) return true;
    }
    return false;
  }

  /** Вход игрока: слот по режиму/автобалансу или наблюдатель (режимы A/C). */
  join(userId: number, preferredTeam?: number): SlotJoinResult | undefined {
    if (userId <= 0) return undefined;
    if (!this.hasConnectedUser(userId)) this.connectedUsers.push(userId);
    const res = this.session.addPlayer(userId, preferredTeam);
    if (res !== undefined) {
      const slot = this.slots[res.slotIndex];
      if (slot !== undefined) this.resetSlotInput(slot);
    }
    return res;
  }

  /** Выход игрока: слот в grace 30 с (в A/legacy 0 людей → idle); наблюдатель удаляется из pendingFull. */
  leave(userId: number): number | undefined {
    for (let i = 0; i < this.connectedUsers.size(); i++) {
      if (this.connectedUsers[i] === userId) {
        for (let j = i; j < this.connectedUsers.size() - 1; j++) {
          this.connectedUsers[j] = this.connectedUsers[j + 1];
        }
        this.connectedUsers.pop();
        break;
      }
    }
    this.lastResyncTick["" + userId] = -1000000;
    const idx = this.session.removePlayer(userId);
    if (idx !== undefined) {
      const slot = this.slots[idx];
      if (slot !== undefined) this.resetSlotInput(slot);
    }
    return idx;
  }

  /** Приём пакета ввода: санитизация, rate-limit/seq/очередь через ServerInputQueue. */
  handleInput(userId: number, raw: unknown): RuntimeInputResult {
    const slotIdx = this.session.findSlotByUserId(userId);
    if (slotIdx === undefined) return "ignored";
    const slot = this.slots[slotIdx];
    if (slot === undefined) return "ignored";
    if (this.state.phase === "dead" || this.state.phase === "set_piece") return "phase_ignored";
    const packet = sanitizeInputPacket(raw);
    if (packet === undefined) return "invalid";
    return slot.queue.accept(packet, this.serverTick);
  }

  /** Запрос resync (полный снапшот в следующем тике, вне очереди); кулдаун по тикам. */
  requestResync(userId: number): boolean {
    if (userId <= 0) return false;
    const key = "" + userId;
    const last = this.lastResyncTick[key];
    if (last !== undefined && last >= 0 && this.serverTick - last < this.resyncCooldownTicks) return false;
    this.lastResyncTick[key] = this.serverTick;
    this.session.requestFull(userId);
    return true;
  }

  private currentAssignments(): { assignments: ArcadeAssignment[]; observers: number[] } {
    const assignments: ArcadeAssignment[] = [];
    const observers: number[] = [];
    for (let i = 0; i < this.connectedUsers.size(); i++) {
      const userId = this.connectedUsers[i];
      const idx = this.session.findSlotByUserId(userId);
      if (idx === undefined) {
        observers.push(userId);
        continue;
      }
      const slot = this.session.slotAt(idx);
      if (slot === undefined) {
        observers.push(userId);
        continue;
      }
      assignments.push({ userId, slotId: slot.id, teamId: slot.teamId });
    }
    return { assignments, observers };
  }

  /** Выбор режима/формата: до старта или при full_time; новый сид; пересборка слотов/сессии/матча. */
  selectMode(modeRaw: ArcadeGameMode | string, formatIdRaw?: string): ArcadeSelectModeResult {
    const mode = normalizeArcadeGameMode(modeRaw);
    const formatId = formatIdRaw !== undefined ? normalizeArcadeFormatId(formatIdRaw) : this.formatId;
    const canChange = !this.session.started || this.state.phase === "full_time";
    if (!canChange) {
      const cur = this.currentAssignments();
      return {
        changed: false,
        mode: this.mode,
        formatId: this.formatId,
        seed: this.botSeed,
        assignments: cur.assignments,
        observers: cur.observers,
      };
    }
    if (!this.session.started && mode === this.mode && formatId === this.formatId) {
      const cur = this.currentAssignments();
      return {
        changed: false,
        mode: this.mode,
        formatId: this.formatId,
        seed: this.botSeed,
        assignments: cur.assignments,
        observers: cur.observers,
      };
    }
    const newSeed = nextMatchSeed(this.botSeed);
    this.buildMatch(newSeed, formatId, mode, true);
    this.fullBroadcastPending = true;
    const cur = this.currentAssignments();
    return {
      changed: true,
      mode: this.mode,
      formatId: this.formatId,
      seed: this.botSeed,
      assignments: cur.assignments,
      observers: cur.observers,
    };
  }

  /** Рематч (режим A): только при full_time/waiting; новый сид; полный сброс матча/слотов. */
  requestRematch(_userId?: number): boolean {
    if (this.mode !== "A") return false;
    const atFullTime = this.state.phase === "full_time";
    const waiting = this.session.isIdle();
    if (!atFullTime && !waiting) return false;
    this.buildMatch(nextMatchSeed(this.botSeed), this.formatId, this.mode, true);
    this.fullBroadcastPending = true;
    return true;
  }

  private fillHumanFrame(slot: RuntimeSlot): InputFrame {
    const frame = slot.frame;
    const fm = slot.frameMove;
    const packet: ClientInputPacket | undefined = slot.queue.pop();
    if (packet !== undefined) {
      slot.lastMoveX = packet.move.x;
      slot.lastMoveZ = packet.move.z;
      fm.x = packet.move.x;
      fm.z = packet.move.z;
      frame.tick = this.state.tick;
      frame.playerId = slot.id;
      frame.move = fm;
      frame.buttons = packet.buttons;
      frame.modifiers = packet.modifiers;
      frame.dpad = packet.dpad;
      frame.seq = packet.seq;
      return frame;
    }
    fm.x = slot.lastMoveX;
    fm.z = slot.lastMoveZ;
    frame.tick = this.state.tick;
    frame.playerId = slot.id;
    frame.move = fm;
    frame.buttons = 0;
    frame.modifiers = 0;
    frame.dpad = 0;
    frame.seq = slot.queue.lastSeq;
    return frame;
  }

  private stepSimulation(): void {
    const state = this.state;
    const bot = botTick(state, this.cfg, this.opts);
    const cmds: Command[] = [];
    const moves = bot.moves;
    const ignoreHumanInput = state.phase === "dead" || state.phase === "set_piece";

    for (let i = 0; i < bot.cmds.size(); i++) {
      const c = bot.cmds[i];
      if (!this.session.isHumanSlot(c.playerId)) cmds.push(c);
    }

    for (let s = 0; s < this.slots.size(); s++) {
      const slot = this.slots[s];
      const sessionIdx = this.session.findSlotBySimId(slot.id);
      const sessionSlot = sessionIdx !== undefined ? this.session.slotAt(sessionIdx) : undefined;
      const humanPresent = sessionSlot !== undefined && sessionSlot.userId > 0;
      if (!humanPresent) {
        if (this.session.isSlotInGrace(slot.id)) moves[slot.id] = ZERO_MOVE;
        continue;
      }
      if (ignoreHumanInput) {
        slot.queue.clearPending();
        moves[slot.id] = ZERO_MOVE;
        continue;
      }
      const p = findPlayerById(state.players, slot.id);
      if (p === undefined) continue;

      const frame = this.fillHumanFrame(slot);
      const dx = clampMoveAxis(frame.move.x);
      const dz = clampMoveAxis(frame.move.z);
      const hasDir = frame.move.x !== 0 || frame.move.z !== 0;

      let nearOpp = false;
      for (let k = 0; k < state.players.size(); k++) {
        const q = state.players[k];
        if (q.teamId === p.teamId) continue;
        if (dist2D(p.pos, q.pos) <= NEAR_OPPONENT_DIST_M) nearOpp = true;
      }
      const ownHalf = slot.teamId === 0 ? p.pos.x <= 0 : p.pos.x >= 0;
      const owner = state.ball.state === "held" ? findPlayerById(state.players, state.ball.ownerId) : undefined;
      const hasPoss = owner !== undefined && owner.id === p.id;
      const rs = slot.resolveState;
      rs.context = hasPoss ? "with_ball" : "without_ball";
      rs.substate = "normal";
      rs.ballState = state.ball.state;
      rs.ballSpeedMps = vecLen(state.ball.vel);
      rs.ownHalf = ownHalf;
      rs.nearOpponent = nearOpp;
      rs.role = p.role;
      rs.hasDir = hasDir;
      const resolved = slot.resolver.resolve(frame, rs);
      let sprint = false;
      for (let k = 0; k < resolved.size(); k++) {
        const cmd = resolved[k];
        cmds.push(cmd);
        if (strIndexOf(cmd.type, "sprint") >= 0) sprint = true;
      }
      const mv = slot.moveOut;
      mv.x = dx;
      mv.z = dz;
      mv.sprint = sprint;
      moves[slot.id] = mv;
    }

    const result = this.sim.step(state, cmds, moves);
    this.state = result.state;
    for (let i = 0; i < result.events.size(); i++) this.eventBatch.push(result.events[i]);
  }

  private makeSnapshot(full: boolean): ArcadeSnapshot {
    const snap = this.sim.snapshot(this.state) as ArcadeSnapshot;
    snap.full = full;
    snap.geometry = this.geometry;
    if (full) snap.botSeed = this.botSeed;
    return snap;
  }

  private fireSnapshot(full: boolean, result: ArcadeTickResult): void {
    const snap = this.makeSnapshot(full);
    const events = this.eventBatch;
    this.eventBatch = [];
    result.broadcasts.push({ snapshot: snap, events });
  }

  private processPendingFull(result: ArcadeTickResult): void {
    const userIds = this.session.takePendingFull();
    if (userIds.size() === 0) return;
    const snap = this.makeSnapshot(true);
    for (let i = 0; i < userIds.size(); i++) {
      result.directs.push({ userId: userIds[i], snapshot: snap, events: [] });
    }
  }

  /** Один тик 60 Гц: grace, отсчёт/старт, режим C авто-рестарт, симуляция, доставки. */
  tick(): ArcadeTickResult {
    this.serverTick += 1;
    const result: ArcadeTickResult = { broadcasts: [], directs: [], rematchRequested: false };

    // Режим C: после full_time через rematchDelayTicks — новый матч с новым сидом.
    if (this.mode === "C" && this.state.phase === "full_time") {
      if (this.cRematchTicksLeft <= 0) this.cRematchTicksLeft = this.rematchDelayTicksValue;
      this.cRematchTicksLeft -= 1;
      if (this.cRematchTicksLeft <= 0) {
        this.buildMatch(nextMatchSeed(this.botSeed), this.formatId, "C", true);
        result.rematchRequested = true;
        this.fireSnapshot(true, result);
        return result;
      }
    }

    if (this.fullBroadcastPending) {
      this.fullBroadcastPending = false;
      this.fireSnapshot(true, result);
    }
    this.session.updateGrace();
    const phase: StartPhase = this.session.tickStart();
    if (phase === "idle") {
      this.processPendingFull(result);
      return result;
    }

    if (phase === "started") {
      for (let i = 0; i < this.slots.size(); i++) {
        const s = this.slots[i];
        s.queue.clearPending();
        s.resolver.reset();
        s.lastMoveX = 0;
        s.lastMoveZ = 0;
      }
    } else if (phase === "counting") {
      this.processPendingFull(result);
      if (this.serverTick % ARCADE_SNAPSHOT_INTERVAL_TICKS === 0) this.fireSnapshot(false, result);
      return result;
    }

    this.stepSimulation();
    if (this.mode === "C" && this.state.phase === "full_time" && this.cRematchTicksLeft <= 0) {
      this.cRematchTicksLeft = this.rematchDelayTicksValue;
    }
    this.processPendingFull(result);
    if (this.state.tick % ARCADE_FULL_SNAPSHOT_INTERVAL_TICKS === 0) {
      this.fireSnapshot(true, result);
    } else if (this.state.tick % ARCADE_SNAPSHOT_INTERVAL_TICKS === 0) {
      this.fireSnapshot(false, result);
    }
    return result;
  }

  // ─────────────── Геттеры (для адаптеров/тестов) ───────────────
  currentMode(): ArcadeGameMode {
    return this.mode;
  }

  currentFormatId(): ArcadeFormatId {
    return this.formatId;
  }

  currentSeed(): number {
    return this.botSeed;
  }

  getGeometry(): ArcadeFieldGeometry {
    return this.geometry;
  }

  getState(): MatchState {
    return this.state;
  }

  getSession(): ArcadeSession {
    return this.session;
  }

  getConnectedUsers(): number[] {
    return arraySlice(this.connectedUsers, 0);
  }

  getServerTick(): number {
    return this.serverTick;
  }
}
