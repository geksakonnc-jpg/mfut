// presentation/SnapshotBuffer.ts — кольцевой буфер последних MatchSnapshot с интерполяцией.
// Слой 4: только чтение снимков; никакой физики/правил (I1). Без импортов core/.

import {
  CONTRACT_VERSION,
  type BallSnap,
  type MatchSnapshot,
  type PlayerSnap,
  type Vec3,
} from "../shared/contracts";
import { isNil } from "../shared/luau";
import { TICK_HZ, type InterpolatedState } from "./types";

const DEFAULT_CAPACITY = 2;

function clamp01(x: number): number {
  return x <= 0 ? 0 : x >= 1 ? 1 : x;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function lerpVec(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) };
}

/** Кратчайшая интерполяция угла (рад): разница в пределах [-π, π]. */
function lerpAngle(a: number, b: number, t: number): number {
  const twoPi = math.pi * 2;
  let d = (b - a) % twoPi;
  if (d > math.pi) d -= twoPi;
  if (d < -math.pi) d += twoPi;
  return a + d * clamp01(t);
}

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
    flags: { ...p.flags },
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

function findPlayer(players: readonly PlayerSnap[], id: number): PlayerSnap | undefined {
  for (let i = 0; i < players.size(); i++) {
    const p = players[i];
    if (p !== undefined && p.id === id) return p;
  }
  return undefined;
}

/** Изменился ли teleportSeq у мяча или у любого игрока, присутствующего в обоих снимках. */
function entityTeleportChanged(prev: MatchSnapshot, nextS: MatchSnapshot): boolean {
  if (prev.ball.teleportSeq !== nextS.ball.teleportSeq) return true;
  for (let i = 0; i < nextS.players.size(); i++) {
    const p = nextS.players[i];
    if (p === undefined) continue;
    const old = findPlayer(prev.players, p.id);
    if (old !== undefined && old.teleportSeq !== p.teleportSeq) return true;
  }
  return false;
}

/**
 * Буфер из последних снимков (2 по умолчанию: previous + latest).
 * При телепорте / смене epoch / teleportSeq / cfgHash буфер сбрасывается и sample() даёт snap.
 */
export class SnapshotBuffer {
  private readonly capacity: number;
  private snaps: MatchSnapshot[] = [];
  latest: MatchSnapshot | undefined = undefined;
  previous: MatchSnapshot | undefined = undefined;
  wasReset = false;
  size = 0;

  constructor(capacity: number = DEFAULT_CAPACITY) {
    const c = math.floor(capacity);
    this.capacity = c >= 2 ? c : DEFAULT_CAPACITY;
  }

  private syncView(): void {
    const n = this.snaps.size();
    this.size = n;
    this.latest = n > 0 ? this.snaps[n - 1] : undefined;
    this.previous = n > 1 ? this.snaps[n - 2] : undefined;
  }

  clear(): void {
    this.snaps = [];
    this.wasReset = false;
    this.syncView();
  }

  push(snapshot: MatchSnapshot): void {
    if (snapshot.contractVersion !== CONTRACT_VERSION) {
      error("contractVersion mismatch");
    }
    const prev = this.latest;
    if (prev !== undefined) {
      const cfgChanged = snapshot.cfgHash !== prev.cfgHash;
      const teleported =
        snapshot.teleported === true ||
        snapshot.epoch !== prev.epoch ||
        snapshot.teleportSeq !== prev.teleportSeq ||
        entityTeleportChanged(prev, snapshot);
      if (cfgChanged || teleported) {
        this.snaps = [snapshot];
        this.wasReset = true;
        this.syncView();
        return;
      }
    }
    this.wasReset = false;
    this.snaps.push(snapshot);
    while (this.snaps.size() > this.capacity) this.snaps.shift();
    this.syncView();
  }

  /**
   * Интерполированное состояние на момент renderTimeMs.
   * renderTick = renderTimeMs/1000*TICK_HZ; alpha = clamp((renderTick - tickA)/(tickB - tickA), 0, 1).
   * Экстраполяция запрещена (alpha <= 1). При телепорте/dead/set_piece/отсутствии пары — snap.
   */
  sample(renderTimeMs: number): InterpolatedState | undefined {
    const latest = this.latest;
    if (latest === undefined) return undefined;
    const prev = this.previous;
    const noLerpPhase = latest.phase === "dead" || latest.phase === "set_piece";
    if (prev === undefined || this.wasReset || latest.teleported === true || noLerpPhase) {
      const tickA = latest.tick;
      return {
        tickA,
        tickB: latest.tick,
        alpha: 1,
        players: latest.players.map(clonePlayer),
        ball: cloneBall(latest.ball),
        snap: true,
        phase: latest.phase,
      };
    }

    const tickA = prev.tick;
    const tickB = latest.tick;
    const renderTick = (renderTimeMs / 1000) * TICK_HZ;
    const alpha = tickB === tickA ? (renderTick >= tickB ? 1 : 0) : clamp01((renderTick - tickA) / (tickB - tickA));

    if (alpha <= 0) {
      return {
        tickA,
        tickB,
        alpha: 0,
        players: prev.players.map(clonePlayer),
        ball: cloneBall(prev.ball),
        snap: false,
        phase: latest.phase,
      };
    }
    if (alpha >= 1) {
      return {
        tickA,
        tickB,
        alpha: 1,
        players: latest.players.map(clonePlayer),
        ball: cloneBall(latest.ball),
        snap: false,
        phase: latest.phase,
      };
    }

    const players: PlayerSnap[] = [];
    for (let i = 0; i < latest.players.size(); i++) {
      const b = latest.players[i];
      if (b === undefined) continue;
      const a = findPlayer(prev.players, b.id);
      if (a === undefined) {
        // новый игрок — из latest без интерполяции
        players.push(clonePlayer(b));
        continue;
      }
      const player = clonePlayer(b);
      player.pos = lerpVec(a.pos, b.pos, alpha);
      player.vel = lerpVec(a.vel, b.vel, alpha);
      player.yaw = lerpAngle(a.yaw, b.yaw, alpha);
      player.stamina = lerp(a.stamina, b.stamina, alpha);
      player.chargeRatio = lerp(a.chargeRatio, b.chargeRatio, alpha);
      // animState / animPhase / flags / activeFoot / счётчики — от latest
      players.push(player);
    }

    const aBall = prev.ball;
    const bBall = latest.ball;
    const ball = cloneBall(bBall);
    ball.pos = lerpVec(aBall.pos, bBall.pos, alpha);
    ball.vel = lerpVec(aBall.vel, bBall.vel, alpha);
    ball.spin = lerpVec(aBall.spin, bBall.spin, alpha);
    if (bBall.state === "held" && !isNil(bBall.ownerId)) {
      // мяч в руках: привязан к владельцу (интерп. позиция владельца + смещение из latest)
      const ownerLatest = findPlayer(latest.players, bBall.ownerId);
      const ownerInterp = findPlayer(players, bBall.ownerId);
      if (ownerLatest !== undefined && ownerInterp !== undefined) {
        ball.pos = {
          x: ownerInterp.pos.x + (bBall.pos.x - ownerLatest.pos.x),
          y: ownerInterp.pos.y + (bBall.pos.y - ownerLatest.pos.y),
          z: ownerInterp.pos.z + (bBall.pos.z - ownerLatest.pos.z),
        };
      }
    }

    return { tickA, tickB, alpha, players, ball, snap: false, phase: latest.phase };
  }
}
