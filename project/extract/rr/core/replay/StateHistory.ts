// core/replay/StateHistory.ts — кольцевой буфер последних снимков для реплея/перемотки.
// Чистый детерминированный TS strict: без движков/DOM/IO/Set/Map/RegExp/времени/случайности.
// Снимки копируются на входе и выходе, чтобы реплей был побитово идентичен исходному.
import {
  CONTRACT_VERSION,
  type BallSnap,
  type MatchSnapshot,
  type PlayerSnap,
  type Vec3,
} from "../../shared/contracts";

/** Ёмкость кольцевого буфера по умолчанию (120 тиков = 2 с при 60 Гц). */
export const STATE_HISTORY_CAPACITY = 120;

function cloneVec(v: Vec3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

function clonePlayer(p: PlayerSnap): PlayerSnap {
  const out: PlayerSnap = {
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
      hasBall: p.flags.hasBall,
      shielding: p.flags.shielding,
      sprinting: p.flags.sprinting,
      sliding: p.flags.sliding,
      recovering: p.flags.recovering,
      stunned: p.flags.stunned,
      knockedDown: p.flags.knockedDown,
      gkDive: p.flags.gkDive,
      charging: p.flags.charging,
    },
    chargeRatio: p.chargeRatio,
    kickCooldownTicks: p.kickCooldownTicks,
    slideTicks: p.slideTicks,
  };
  if (p.teleportSeq !== undefined) out.teleportSeq = p.teleportSeq;
  return out;
}

function cloneBall(b: BallSnap): BallSnap {
  const out: BallSnap = {
    pos: cloneVec(b.pos),
    vel: cloneVec(b.vel),
    spin: cloneVec(b.spin),
    state: b.state,
    ownerId: b.ownerId,
    lastTouchTeamId: b.lastTouchTeamId,
    passTargetId: b.passTargetId,
    rehitLockTicks: b.rehitLockTicks,
  };
  if (b.teleportSeq !== undefined) out.teleportSeq = b.teleportSeq;
  return out;
}

/** Глубокая копия снимка (все поля контракта, включая опциональные teleportSeq). */
export function cloneMatchSnapshot(s: MatchSnapshot): MatchSnapshot {
  const players: PlayerSnap[] = [];
  for (let i = 0; i < s.players.size(); i++) {
    const p = s.players[i];
    if (p !== undefined) players.push(clonePlayer(p));
  }
  const tc0 = s.teamContext[0];
  const tc1 = s.teamContext[1];
  return {
    contractVersion: s.contractVersion,
    cfgHash: s.cfgHash,
    tick: s.tick,
    epoch: s.epoch,
    teleportSeq: s.teleportSeq,
    teleported: s.teleported,
    phase: s.phase,
    half: s.half,
    clock: {
      elapsedTicks: s.clock.elapsedTicks,
      inPlayTicks: s.clock.inPlayTicks,
      halfTimeTicks: s.clock.halfTimeTicks,
    },
    score: [s.score[0], s.score[1]],
    players,
    ball: cloneBall(s.ball),
    teamContext: [
      { teamId: tc0.teamId, controlPreset: tc0.controlPreset, formation: tc0.formation },
      { teamId: tc1.teamId, controlPreset: tc1.controlPreset, formation: tc1.formation },
    ],
    cameraHint: {
      focusWeight: {
        ball: s.cameraHint.focusWeight.ball,
        velocity: s.cameraHint.focusWeight.velocity,
        openPartner: s.cameraHint.focusWeight.openPartner,
      },
      fovKickDeg: s.cameraHint.fovKickDeg,
    },
    activeTactic: s.activeTactic,
  };
}

/** Побитовое сравнение чисел (различает -0 и +0, NaN считается равным NaN). */
function bitEq(a: number, b: number): boolean {
  if (math.isnan(a) && math.isnan(b)) return true;
  if (a === 0 && b === 0) return 1 / a === 1 / b;
  return a === b;
}

function bitEqVec(a: Vec3, b: Vec3): boolean {
  return bitEq(a.x, b.x) && bitEq(a.y, b.y) && bitEq(a.z, b.z);
}

/** Побитовое равенство двух снимков (все поля контракта, включая порядок игроков). */
export function snapshotsBitEqual(a: MatchSnapshot, b: MatchSnapshot): boolean {
  if (
    a.contractVersion !== b.contractVersion ||
    a.cfgHash !== b.cfgHash ||
    a.tick !== b.tick ||
    a.epoch !== b.epoch ||
    a.teleportSeq !== b.teleportSeq ||
    a.teleported !== b.teleported ||
    a.phase !== b.phase ||
    a.half !== b.half ||
    a.activeTactic !== b.activeTactic
  ) {
    return false;
  }
  if (
    a.clock.elapsedTicks !== b.clock.elapsedTicks ||
    a.clock.inPlayTicks !== b.clock.inPlayTicks ||
    a.clock.halfTimeTicks !== b.clock.halfTimeTicks
  ) {
    return false;
  }
  if (a.score[0] !== b.score[0] || a.score[1] !== b.score[1]) return false;
  if (a.players.size() !== b.players.size()) return false;
  for (let i = 0; i < a.players.size(); i++) {
    const pa = a.players[i];
    const pb = b.players[i];
    if (pa === undefined || pb === undefined) return false;
    if (
      pa.id !== pb.id ||
      pa.teamId !== pb.teamId ||
      pa.role !== pb.role ||
      pa.yaw !== pb.yaw ||
      pa.animState !== pb.animState ||
      pa.animPhase !== pb.animPhase ||
      pa.stamina !== pb.stamina ||
      pa.activeFoot !== pb.activeFoot ||
      pa.chargeRatio !== pb.chargeRatio ||
      pa.kickCooldownTicks !== pb.kickCooldownTicks ||
      pa.slideTicks !== pb.slideTicks ||
      pa.teleportSeq !== pb.teleportSeq
    ) {
      return false;
    }
    if (!bitEqVec(pa.pos, pb.pos) || !bitEqVec(pa.vel, pb.vel)) return false;
    if (
      pa.flags.hasBall !== pb.flags.hasBall ||
      pa.flags.shielding !== pb.flags.shielding ||
      pa.flags.sprinting !== pb.flags.sprinting ||
      pa.flags.sliding !== pb.flags.sliding ||
      pa.flags.recovering !== pb.flags.recovering ||
      pa.flags.stunned !== pb.flags.stunned ||
      pa.flags.knockedDown !== pb.flags.knockedDown ||
      pa.flags.gkDive !== pb.flags.gkDive ||
      pa.flags.charging !== pb.flags.charging
    ) {
      return false;
    }
  }
  const ba = a.ball;
  const bb = b.ball;
  if (
    ba.state !== bb.state ||
    ba.ownerId !== bb.ownerId ||
    ba.lastTouchTeamId !== bb.lastTouchTeamId ||
    ba.passTargetId !== bb.passTargetId ||
    ba.rehitLockTicks !== bb.rehitLockTicks ||
    ba.teleportSeq !== bb.teleportSeq
  ) {
    return false;
  }
  if (!bitEqVec(ba.pos, bb.pos) || !bitEqVec(ba.vel, bb.vel) || !bitEqVec(ba.spin, bb.spin)) return false;
  for (let t = 0; t < 2; t++) {
    const ta = a.teamContext[t];
    const tb = b.teamContext[t];
    if (ta.teamId !== tb.teamId || ta.controlPreset !== tb.controlPreset || ta.formation !== tb.formation) return false;
  }
  if (
    a.cameraHint.fovKickDeg !== b.cameraHint.fovKickDeg ||
    !bitEq(a.cameraHint.focusWeight.ball, b.cameraHint.focusWeight.ball) ||
    !bitEq(a.cameraHint.focusWeight.velocity, b.cameraHint.focusWeight.velocity) ||
    !bitEq(a.cameraHint.focusWeight.openPartner, b.cameraHint.focusWeight.openPartner)
  ) {
    return false;
  }
  return true;
}

/**
 * Кольцевой буфер снимков (по умолчанию 120 тиков).
 * push() кладёт копию снимка; при переполнении вытесняется самый старый.
 * rewind(n) возвращает копию снимка на n тиков назад от последнего (0 — последний).
 */
export class StateHistory {
  private readonly capacity: number;
  private readonly slots: Array<MatchSnapshot | undefined>;
  private head = 0; // индекс следующей записи
  private count = 0;
  size = 0;
  maxSize: number;
  latest: MatchSnapshot | undefined = undefined;
  oldest: MatchSnapshot | undefined = undefined;

  constructor(capacity: number = STATE_HISTORY_CAPACITY) {
    const c = math.floor(capacity);
    this.capacity = c >= 1 ? c : STATE_HISTORY_CAPACITY;
    const slots: Array<MatchSnapshot | undefined> = [];
    for (let i = 0; i < this.capacity; i++) slots[i] = undefined;
    this.slots = slots;
    this.maxSize = this.capacity;
  }

  private syncView(): void {
    this.size = this.count;
    this.latest = this.at(0);
    this.oldest = this.count > 0 ? this.at(this.count - 1) : undefined;
  }

  clear(): void {
    for (let i = 0; i < this.capacity; i++) this.slots[i] = undefined;
    this.head = 0;
    this.count = 0;
    this.syncView();
  }

  /** Добавить снимок (сохраняется глубокая копия). */
  push(snapshot: MatchSnapshot): void {
    if (snapshot.contractVersion !== CONTRACT_VERSION) {
      error("contractVersion mismatch");
    }
    this.slots[this.head] = cloneMatchSnapshot(snapshot);
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) this.count += 1;
    this.syncView();
  }

  /**
   * Снимок на `ticks` тиков назад от последнего (0 = последний).
   * Значение клампится к самому старому доступному; пустая история → null.
   * Возвращается глубокая копия.
   */
  rewind(ticks: number): MatchSnapshot | undefined {
    let back = math.floor(ticks);
    if (!math.isfinite(back) || back < 0) back = 0;
    return this.at(back);
  }

  /** Снимок на `ticksBack` позиций назад от последнего (0 = последний). */
  at(ticksBack: number): MatchSnapshot | undefined {
    if (this.count === 0) return undefined;
    let back = math.floor(ticksBack);
    if (!math.isfinite(back) || back < 0) back = 0;
    if (back >= this.count) back = this.count - 1;
    const idx = (this.head - 1 - back + this.capacity * 2) % this.capacity;
    const snap = this.slots[idx];
    return snap !== undefined ? cloneMatchSnapshot(snap) : undefined;
  }

  /** Найти снимок по номеру тика (точное совпадение) или null. */
  byTick(tick: number): MatchSnapshot | undefined {
    for (let back = 0; back < this.count; back++) {
      const s = this.at(back);
      if (s !== undefined && s.tick === tick) return s;
    }
    return undefined;
  }
}

export const Replay = { StateHistory, cloneMatchSnapshot, snapshotsBitEqual, STATE_HISTORY_CAPACITY };
