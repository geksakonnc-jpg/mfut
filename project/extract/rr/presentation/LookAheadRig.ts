// presentation/LookAheadRig.ts — слой 4: камера с упреждением (60% мяч + 25% скорость + 15% партнёр).
// Чистый TS (без движков, без core/). Сглаживание — экспоненциальное в render time.

import designSystemJson from "../assets/design_system.json";
import type { CameraHint, MatchSnapshot, PlayerSnap, Vec3 } from "../shared/contracts";
import { isNil } from "../shared/luau";
import {
  type CameraState,
  type DesignSystem,
  type FocusWeights,
  type InterpolatedState,
  type LookAheadOptions,
} from "./types";

/** Веса фокуса по умолчанию (канон: 0.60 / 0.25 / 0.15). */
export const DEFAULT_FOCUS_WEIGHTS: FocusWeights = { ball: 0.6, velocity: 0.25, openPartner: 0.15 };
/** Время упреждения по скорости, с. */
export const DEFAULT_LEAD_TIME_SEC = 0.25;
/** Частоты сглаживания (Гц): позиция 60, velocity-точка 25, партнёр 15. */
export const DEFAULT_POS_HZ = 60;
export const DEFAULT_VEL_HZ = 25;
export const DEFAULT_PARTNER_HZ = 15;
/** Базовый FOV камеры по умолчанию, град (презентационное значение). */
export const DEFAULT_BASE_FOV_DEG = 60;
/** Частота сглаживания fovKick, Гц. */
export const DEFAULT_FOV_HZ = 12;

const DEFAULT_DESIGN = designSystemJson as unknown as DesignSystem;

function clamp(x: number, a: number, b: number): number {
  return x < a ? a : x > b ? b : x;
}

function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function scale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function len(a: Vec3): number {
  return math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
}

function dist(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return math.sqrt(dx * dx + dy * dy + dz * dz);
}

function normalize(a: Vec3): Vec3 {
  const l = len(a);
  return l > 1e-12 ? scale(a, 1 / l) : { x: 0, y: 0, z: 0 };
}

/** Экспоненциальное сглаживание: cur += (target - cur) * (1 - exp(-hz*dt)). */
export function expSmooth(cur: Vec3, target: Vec3, hz: number, dt: number): Vec3 {
  const k = 1 - math.exp(-hz * math.max(0, dt));
  return {
    x: cur.x + (target.x - cur.x) * k,
    y: cur.y + (target.y - cur.y) * k,
    z: cur.z + (target.z - cur.z) * k,
  };
}

/** Веса: из cameraHint.focusWeight (если валидны), иначе базовые; нормируются к сумме 1. */
export function resolveFocusWeights(base: FocusWeights, hint?: CameraHint | undefined): FocusWeights {
  const src = hint?.focusWeight;
  if (src !== undefined && src.ball >= 0 && src.velocity >= 0 && src.openPartner >= 0) {
    const sum = src.ball + src.velocity + src.openPartner;
    if (sum > 1e-9) return { ball: src.ball / sum, velocity: src.velocity / sum, openPartner: src.openPartner / sum };
  }
  const sum = base.ball + base.velocity + base.openPartner;
  if (sum > 1e-9) return { ball: base.ball / sum, velocity: base.velocity / sum, openPartner: base.openPartner / sum };
  return { ...DEFAULT_FOCUS_WEIGHTS };
}

/**
 * Самый открытый партнёр: игрок команды lastTouchTeamId (или владельца мяча), не владелец,
 * с максимальной дистанцией до ближайшего соперника. Если нет — ball.pos.
 */
export function findOpenPartner(players: readonly PlayerSnap[], ball: InterpolatedState["ball"]): Vec3 {
  const ballPos: Vec3 = { x: ball.pos.x, y: ball.pos.y, z: ball.pos.z };
  let teamId: number | undefined = undefined;
  if (!isNil(ball.lastTouchTeamId)) {
    teamId = ball.lastTouchTeamId;
  } else if (!isNil(ball.ownerId)) {
    const owner = players.find((p) => p.id === ball.ownerId);
    if (owner !== undefined) teamId = owner.teamId;
  }
  if (teamId === undefined) return ballPos;

  let best: PlayerSnap | undefined = undefined;
  let bestOpenness = -math.huge;
  for (let i = 0; i < players.size(); i++) {
    const p = players[i];
    if (p === undefined || p.teamId !== teamId || p.id === ball.ownerId) continue;
    let nearestOpp = math.huge;
    for (let j = 0; j < players.size(); j++) {
      const o = players[j];
      if (o === undefined || o.teamId === teamId) continue;
      const d = dist(p.pos, o.pos);
      if (d < nearestOpp) nearestOpp = d;
    }
    if (nearestOpp > bestOpenness) {
      bestOpenness = nearestOpp;
      best = p;
    }
  }
  return best !== undefined ? { x: best.pos.x, y: best.pos.y, z: best.pos.z } : ballPos;
}

/** Компоненты фокуса при данных весах (чистая функция для тестов). */
export interface FocusComponents {
  ballPoint: Vec3;
  velocityPoint: Vec3;
  partnerPoint: Vec3;
  target: Vec3;
  weights: FocusWeights;
}

export function computeFocus(
  view: InterpolatedState,
  leadTimeSec: number = DEFAULT_LEAD_TIME_SEC,
  weights: FocusWeights = DEFAULT_FOCUS_WEIGHTS,
  hint?: CameraHint | undefined,
): FocusComponents {
  const w = resolveFocusWeights(weights, hint);
  const ballPoint: Vec3 = { x: view.ball.pos.x, y: view.ball.pos.y, z: view.ball.pos.z };
  // velocity-точка: ball.pos + ball.vel * leadTimeSec
  const velocityPoint = add(ballPoint, scale(view.ball.vel, leadTimeSec));
  const partnerPoint = findOpenPartner(view.players, view.ball);
  const target: Vec3 = {
    x: w.ball * ballPoint.x + w.velocity * velocityPoint.x + w.openPartner * partnerPoint.x,
    y: w.ball * ballPoint.y + w.velocity * velocityPoint.y + w.openPartner * partnerPoint.y,
    z: w.ball * ballPoint.z + w.velocity * velocityPoint.z + w.openPartner * partnerPoint.z,
  };
  return { ballPoint, velocityPoint, partnerPoint, target, weights: w };
}

/**
 * LookAheadRig: камера с упреждением.
 * Каждая из трёх точек сглаживается экспонентой со своей частотой (posHz 60 / velHz 25 / partnerHz 15),
 * итоговый фокус — взвешенная сумма. При телепорте/смене epoch/teleportSeq — мгновенный snap.
 */
export class LookAheadRig {
  private readonly leadTimeSec: number;
  private readonly posHz: number;
  private readonly velHz: number;
  private readonly partnerHz: number;
  private readonly baseWeights: FocusWeights;
  private readonly fovMaxDeg: number;
  private readonly baseFovDeg: number;
  readonly smoothingHz: { posHz: number; velHz: number; partnerHz: number };

  private smoothBall: Vec3 | undefined = undefined;
  private smoothVel: Vec3 | undefined = undefined;
  private smoothPartner: Vec3 | undefined = undefined;
  focus: Vec3 = { x: 0, y: 0, z: 0 };
  private camPos: Vec3 = { x: -12, y: 8, z: 0 };
  fovKickDeg = 0;
  private initialized = false;
  private prevKey: { epoch: number; teleportSeq: number } | undefined = undefined;
  private prevTeleported = false;

  constructor(opts: LookAheadOptions = {}) {
    this.leadTimeSec = opts.leadTimeSec ?? DEFAULT_LEAD_TIME_SEC;
    this.posHz = opts.posHz ?? DEFAULT_POS_HZ;
    this.velHz = opts.velHz ?? DEFAULT_VEL_HZ;
    this.partnerHz = opts.partnerHz ?? DEFAULT_PARTNER_HZ;
    this.smoothingHz = { posHz: this.posHz, velHz: this.velHz, partnerHz: this.partnerHz };
    this.baseWeights = opts.weights ?? { ...DEFAULT_FOCUS_WEIGHTS };
    const design = opts.design ?? DEFAULT_DESIGN;
    this.fovMaxDeg = design.presentation.fx.fovKick.maxDeg;
    this.baseFovDeg = opts.baseFovDeg ?? DEFAULT_BASE_FOV_DEG;
  }

  /** Сброс сглаживания (следующий update — snap). */
  reset(): void {
    this.smoothBall = undefined;
    this.smoothVel = undefined;
    this.smoothPartner = undefined;
    this.focus = { x: 0, y: 0, z: 0 };
    this.camPos = { x: -12, y: 8, z: 0 };
    this.fovKickDeg = 0;
    this.initialized = false;
    this.prevKey = undefined;
    this.prevTeleported = false;
  }

  /**
   * Обновить камеру по интерполированному состоянию.
   * renderDt — шаг рендера, с. При телепорте/epoch/teleportSeq mismatch или view.snap — snap камеры.
   */
  update(view: InterpolatedState, renderDt: number, snapshot?: MatchSnapshot): CameraState {
    const snap =
      !this.initialized ||
      view.snap ||
      (snapshot !== undefined &&
        (snapshot.teleported === true ||
          (this.prevKey !== undefined &&
            (snapshot.epoch !== this.prevKey.epoch || snapshot.teleportSeq !== this.prevKey.teleportSeq))));
    if (snapshot !== undefined) this.prevKey = { epoch: snapshot.epoch, teleportSeq: snapshot.teleportSeq };
    this.prevTeleported = snapshot?.teleported ?? view.snap;

    const { ballPoint, velocityPoint, partnerPoint, target, weights } = computeFocus(
      view,
      this.leadTimeSec,
      this.baseWeights,
      snapshot?.cameraHint,
    );
    void weights;

    const dt = math.max(0, renderDt);
    if (snap || this.smoothBall === undefined || this.smoothVel === undefined || this.smoothPartner === undefined) {
      this.smoothBall = { ...ballPoint };
      this.smoothVel = { ...velocityPoint };
      this.smoothPartner = { ...partnerPoint };
      this.focus = { ...target };
    } else {
      this.smoothBall = expSmooth(this.smoothBall, ballPoint, this.posHz, dt);
      this.smoothVel = expSmooth(this.smoothVel, velocityPoint, this.velHz, dt);
      this.smoothPartner = expSmooth(this.smoothPartner, partnerPoint, this.partnerHz, dt);
      const w = resolveFocusWeights(this.baseWeights, snapshot?.cameraHint);
      const sb = this.smoothBall;
      const sv = this.smoothVel;
      const sp = this.smoothPartner;
      this.focus = {
        x: w.ball * sb.x + w.velocity * sv.x + w.openPartner * sp.x,
        y: w.ball * sb.y + w.velocity * sv.y + w.openPartner * sp.y,
        z: w.ball * sb.z + w.velocity * sv.z + w.openPartner * sp.z,
      };
    }

    // fovKick: fov = base - k*chargeRatio^2; k = maxDeg (6) → при chargeRatio = 1 кик ровно 6°
    let charge = 0;
    for (let i = 0; i < view.players.size(); i++) {
      const p = view.players[i];
      if (p !== undefined && p.chargeRatio > charge) charge = p.chargeRatio;
    }
    const targetKick = this.fovMaxDeg * clamp(charge, 0, 1) * clamp(charge, 0, 1);
    if (snap) {
      this.fovKickDeg = targetKick;
      this.camPos = this.computeCamPos(this.focus);
    } else {
      const kf = 1 - math.exp(-DEFAULT_FOV_HZ * dt);
      this.fovKickDeg += (targetKick - this.fovKickDeg) * kf;
      const kp = 1 - math.exp(-DEFAULT_FOV_HZ * dt);
      const want = this.computeCamPos(this.focus);
      this.camPos = {
        x: this.camPos.x + (want.x - this.camPos.x) * kp,
        y: this.camPos.y + (want.y - this.camPos.y) * kp,
        z: this.camPos.z + (want.z - this.camPos.z) * kp,
      };
    }
    this.initialized = true;
    return this.getCamera();
  }

  /** Текущее состояние камеры: { pos, lookAt, fovDeg, fovKickDeg }. */
  getCamera(override?: { pos?: Vec3; lookAt?: Vec3 }): CameraState {
    const pos = override?.pos ?? this.camPos;
    const lookAt = override?.lookAt ?? this.focus;
    return {
      pos: { ...pos },
      lookAt: { ...lookAt },
      fovDeg: this.baseFovDeg - this.fovKickDeg,
      fovKickDeg: this.fovKickDeg,
    };
  }

  private computeCamPos(focus: Vec3): Vec3 {
    return { x: focus.x - 12, y: math.max(6, focus.y + 8), z: focus.z };
  }
}
