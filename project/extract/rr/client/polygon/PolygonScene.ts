// client/polygon/PolygonScene.ts — 3D-полигон (прототип) на Canvas2D с перспективной проекцией.
// Без внешних зависимостей (Three.js/Babylon.js не в devDeps) и без core/ (DoD C1).
// Никакой физики/голов/таймера: только InterpolatedState + CameraState + design_system/palette (I1).

import playerJson from "../../config/player.json";
import type { InterpolatedState, DesignSystem, CameraState } from "../../presentation/types";
import type { PlayerSnap, Vec3 } from "../../shared/contracts";

/** Минимальный контекст Canvas2D (структурный, чтобы работал stub-canvas в тестах). */
export interface Ctx2D {
  canvas: { width: number; height: number };
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  globalAlpha: number;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, r: number, start: number, end: number, ccw?: boolean): void;
  ellipse(x: number, y: number, rx: number, ry: number, rot: number, start: number, end: number): void;
  rect(x: number, y: number, w: number, h: number): void;
  fill(): void;
  stroke(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(a: number): void;
  scale(x: number, y: number): void;
  fillText(text: string, x: number, y: number): void;
  setLineDash(seg: number[]): void;
}

export interface StubCanvas {
  width: number;
  height: number;
  getContext(id: string): unknown;
}

export interface PolygonSceneOptions {
  canvas: HTMLCanvasElement | StubCanvas;
  fieldHalfX: number;
  fieldHalfZ: number;
  goalHalfWidth: number;
  goalHeight: number;
  design: DesignSystem;
  /** Радиус мяча, м (дефолт — ball.R из physics.json не импортируем: параметр). */
  ballRadius?: number;
  /** Радиус штанги, м (дефолт 0.06 — параметр). */
  postRadius?: number;
  /** Периметр (штрафная зона), м — парные опции для разметки. */
  penaltyBoxDepth?: number;
  penaltyBoxHalfWidth?: number;
  centerCircleRadius?: number;
}

/** Порог перезаряда из config/player.json (F4, DoD C5): safe_charge_cap. */
export const SAFE_CHARGE_CAP: number = (playerJson as { shot_assist: { safe_charge_cap: number } }).shot_assist
  .safe_charge_cap;
/** Радиус коллайдера игрока (config/player.json collider.r). */
export const PLAYER_COLLIDER_RADIUS: number = (playerJson as { collider: { r: number } }).collider.r;
/** Высота капсулы игрока (config/player.json collider.height). */
export const PLAYER_HEIGHT: number = (playerJson as { collider: { height: number } }).collider.height;

const DEFAULT_BALL_RADIUS = 0.11;
const DEFAULT_POST_RADIUS = 0.06;
// Разметка по умолчанию — презентационные значения в метрах (не физика).
const DEFAULT_PENALTY_DEPTH = 9;
const DEFAULT_PENALTY_HALF_WIDTH = 11;
const DEFAULT_CENTER_CIRCLE_RADIUS = 4;

interface Projected {
  x: number;
  y: number;
  depth: number;
  visible: boolean;
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}
function norm(a: Vec3): Vec3 {
  const l = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
  return l > 1e-12 ? { x: a.x / l, y: a.y / l, z: a.z / l } : { x: 0, y: 0, z: 1 };
}

export class PolygonScene {
  private readonly canvas: HTMLCanvasElement | StubCanvas;
  private readonly ctx: Ctx2D | null;
  private readonly fieldHalfX: number;
  private readonly fieldHalfZ: number;
  private readonly goalHalfWidth: number;
  private readonly goalHeight: number;
  private readonly design: DesignSystem;
  private readonly ballRadius: number;
  private readonly postRadius: number;
  private readonly penaltyDepth: number;
  private readonly penaltyHalfWidth: number;
  private readonly centerCircleRadius: number;
  private width: number;
  private height: number;
  private disposed = false;
  private lastView: InterpolatedState | null = null;
  private lastCamera: CameraState | null = null;

  constructor(opts: PolygonSceneOptions) {
    this.canvas = opts.canvas;
    this.fieldHalfX = opts.fieldHalfX;
    this.fieldHalfZ = opts.fieldHalfZ;
    this.goalHalfWidth = opts.goalHalfWidth;
    this.goalHeight = opts.goalHeight;
    this.design = opts.design;
    this.ballRadius = opts.ballRadius ?? DEFAULT_BALL_RADIUS;
    this.postRadius = opts.postRadius ?? DEFAULT_POST_RADIUS;
    this.penaltyDepth = opts.penaltyBoxDepth ?? DEFAULT_PENALTY_DEPTH;
    this.penaltyHalfWidth = opts.penaltyBoxHalfWidth ?? DEFAULT_PENALTY_HALF_WIDTH;
    this.centerCircleRadius = opts.centerCircleRadius ?? DEFAULT_CENTER_CIRCLE_RADIUS;
    this.width = opts.canvas.width;
    this.height = opts.canvas.height;
    const raw = opts.canvas.getContext("2d");
    this.ctx = (raw as Ctx2D | null) ?? null;
  }

  get size(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  resize(w: number, h: number): void {
    if (w <= 0 || h <= 0) return;
    this.width = w;
    this.height = h;
    this.canvas.width = w;
    this.canvas.height = h;
  }

  dispose(): void {
    this.disposed = true;
    this.lastView = null;
    this.lastCamera = null;
  }

  /** Отрисовать кадр по интерполированному состоянию и камере. Не считает физику (I1). */
  updateView(view: InterpolatedState, camera: CameraState): void {
    if (this.disposed) return;
    this.lastView = view;
    this.lastCamera = camera;
    const ctx = this.ctx;
    if (ctx === null) return;
    const palette = this.design.palette;
    const fx = this.design.presentation.fx;
    const base = this.cameraBasis(camera);

    ctx.save();
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, this.width, this.height);

    this.drawField(ctx, camera, base, palette);
    this.drawGoals(ctx, camera, base, palette);
    this.drawPlayers(ctx, view, camera, base, palette);
    this.drawBall(ctx, view, camera, base, palette, fx.trail.speedThresholdMps);
    ctx.restore();
  }

  // ───────────── Проекция ─────────────

  private cameraBasis(camera: CameraState): { fwd: Vec3; right: Vec3; up: Vec3; focal: number } {
    const fwd = norm(sub(camera.lookAt, camera.pos));
    const worldUp: Vec3 = { x: 0, y: 1, z: 0 };
    let right = cross(fwd, worldUp);
    if (right.x * right.x + right.y * right.y + right.z * right.z < 1e-9) right = { x: 1, y: 0, z: 0 };
    right = norm(right);
    const up = norm(cross(right, fwd));
    const fovRad = (Math.max(1, Math.min(170, camera.fovDeg)) * Math.PI) / 180;
    const focal = this.height / 2 / Math.tan(fovRad / 2);
    return { fwd, right, up, focal };
  }

  private project(
    p: Vec3,
    camera: CameraState,
    base: { fwd: Vec3; right: Vec3; up: Vec3; focal: number },
  ): Projected {
    const d = sub(p, camera.pos);
    const depth = dot(d, base.fwd);
    if (depth <= 0.05) return { x: 0, y: 0, depth, visible: false };
    const sx = dot(d, base.right);
    const sy = dot(d, base.up);
    const x = this.width / 2 + (sx * base.focal) / depth;
    const y = this.height / 2 - (sy * base.focal) / depth;
    return { x, y, depth, visible: true };
  }

  private line(
    ctx: Ctx2D,
    a: Vec3,
    b: Vec3,
    camera: CameraState,
    base: { fwd: Vec3; right: Vec3; up: Vec3; focal: number },
  ): void {
    const pa = this.project(a, camera, base);
    const pb = this.project(b, camera, base);
    if (!pa.visible || !pb.visible) {
      if (!pa.visible && !pb.visible) return;
      // клип по ближней плоскости: дотянуть ближайшую точку к камере
      const near = 0.1;
      const clip = (p: Vec3, vis: boolean): Vec3 => (vis ? p : { x: camera.pos.x + base.fwd.x * near, y: camera.pos.y + base.fwd.y * near, z: camera.pos.z + base.fwd.z * near });
      const ca = clip(a, pa.visible);
      const cb = clip(b, pb.visible);
      const qa = this.project(ca, camera, base);
      const qb = this.project(cb, camera, base);
      if (qa.visible && qb.visible) {
        ctx.moveTo(qa.x, qa.y);
        ctx.lineTo(qb.x, qb.y);
      }
      return;
    }
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
  }

  // ───────────── Поле и разметка ─────────────

  private drawField(
    ctx: Ctx2D,
    camera: CameraState,
    base: { fwd: Vec3; right: Vec3; up: Vec3; focal: number },
    palette: DesignSystem["palette"],
  ): void {
    const hx = this.fieldHalfX;
    const hz = this.fieldHalfZ;
    const corners: Vec3[] = [
      { x: -hx, y: 0, z: -hz },
      { x: hx, y: 0, z: -hz },
      { x: hx, y: 0, z: hz },
      { x: -hx, y: 0, z: hz },
    ];
    const proj = corners.map((c) => this.project(c, camera, base));
    if (proj.every((p) => p.visible)) {
      ctx.beginPath();
      ctx.moveTo(proj[0]!.x, proj[0]!.y);
      ctx.lineTo(proj[1]!.x, proj[1]!.y);
      ctx.lineTo(proj[2]!.x, proj[2]!.y);
      ctx.lineTo(proj[3]!.x, proj[3]!.y);
      ctx.closePath();
      ctx.fillStyle = palette.surface;
      ctx.fill();
    }

    ctx.strokeStyle = palette.textMuted;
    ctx.lineWidth = 2;
    ctx.beginPath();
    // периметр
    for (let i = 0; i < 4; i++) this.line(ctx, corners[i]!, corners[(i + 1) % 4]!, camera, base);
    // средняя линия
    this.line(ctx, { x: 0, y: 0, z: -hz }, { x: 0, y: 0, z: hz }, camera, base);
    // штрафные с обеих сторон
    for (const sx of [-1, 1]) {
      const x0 = sx * hx;
      const x1 = sx * (hx - this.penaltyDepth);
      const pw = this.penaltyHalfWidth;
      this.line(ctx, { x: x0, y: 0, z: -pw }, { x: x1, y: 0, z: -pw }, camera, base);
      this.line(ctx, { x: x1, y: 0, z: -pw }, { x: x1, y: 0, z: pw }, camera, base);
      this.line(ctx, { x: x1, y: 0, z: pw }, { x: x0, y: 0, z: pw }, camera, base);
    }
    ctx.stroke();

    // центральный круг (аппроксимация 24 сегментами)
    const segs = 24;
    ctx.beginPath();
    const r = this.centerCircleRadius;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      this.line(
        ctx,
        { x: Math.cos(a0) * r, y: 0, z: Math.sin(a0) * r },
        { x: Math.cos(a1) * r, y: 0, z: Math.sin(a1) * r },
        camera,
        base,
      );
    }
    ctx.stroke();
  }

  private drawGoals(
    ctx: Ctx2D,
    camera: CameraState,
    base: { fwd: Vec3; right: Vec3; up: Vec3; focal: number },
    palette: DesignSystem["palette"],
  ): void {
    const hx = this.fieldHalfX;
    const gw = this.goalHalfWidth;
    const gh = this.goalHeight;
    const pr = this.postRadius;
    ctx.strokeStyle = palette.text;
    ctx.lineWidth = Math.max(2, pr * 2 * 10);
    ctx.beginPath();
    for (const sx of [-1, 1]) {
      const x = sx * hx;
      // штанги
      this.line(ctx, { x, y: 0, z: -gw }, { x, y: gh, z: -gw }, camera, base);
      this.line(ctx, { x, y: 0, z: gw }, { x, y: gh, z: gw }, camera, base);
      // перекладина
      this.line(ctx, { x, y: gh, z: -gw }, { x, y: gh, z: gw }, camera, base);
    }
    ctx.stroke();
  }

  // ───────────── Игроки ─────────────

  private drawPlayers(
    ctx: Ctx2D,
    view: InterpolatedState,
    camera: CameraState,
    base: { fwd: Vec3; right: Vec3; up: Vec3; focal: number },
    palette: DesignSystem["palette"],
  ): void {
    const players = view.players;
    // сортировка по глубине (дальние — раньше)
    const order = players
      .map((p, i) => ({ i, depth: dot(sub(p.pos, camera.pos), base.fwd) }))
      .sort((a, b) => b.depth - a.depth);
    for (const item of order) {
      const p = players[item.i];
      if (p === undefined) continue;
      const teamColor = p.teamId === 0 ? palette.team["0"] : palette.team["1"];
      this.drawPlayer(ctx, p, camera, base, palette, teamColor);
    }
  }

  private drawPlayer(
    ctx: Ctx2D,
    p: PlayerSnap,
    camera: CameraState,
    base: { fwd: Vec3; right: Vec3; up: Vec3; focal: number },
    palette: DesignSystem["palette"],
    teamColor: string,
  ): void {
    const foot = this.project(p.pos, camera, base);
    if (!foot.visible) return;
    const head = this.project({ x: p.pos.x, y: p.pos.y + PLAYER_HEIGHT, z: p.pos.z }, camera, base);
    const scale = base.focal / Math.max(0.1, foot.depth);
    const radius = Math.max(2, PLAYER_COLLIDER_RADIUS * scale);
    const height = Math.abs(foot.y - head.y);
    const isGk = p.animState.startsWith("gk_") || p.role === "GK";

    ctx.save();
    // признак animState: gk_* — золотая рамка; tackle_slide/knockdown — приплюснутая форма; kick_* — вытянутая
    const sliding = p.animState === "tackle_slide" || p.animState === "knockdown" || p.animState === "brake_slide";
    const kicking = p.animState === "kick_windup" || p.animState === "kick_follow";
    const w = sliding ? radius * 1.9 : radius;
    const h = sliding ? height * 0.45 : kicking ? height * 1.12 : height;

    // тень
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = palette.bg;
    ctx.beginPath();
    ctx.ellipse(foot.x, foot.y, w * 0.9, w * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // тело (капсула: прямоугольник + полукруги)
    ctx.fillStyle = isGk ? palette.warning : teamColor;
    ctx.beginPath();
    ctx.ellipse(foot.x, foot.y - h / 2, w, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isGk) {
      ctx.strokeStyle = palette.warning;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (p.flags.charging) {
      // заряд: кольцо вокруг тела
      ctx.strokeStyle = p.chargeRatio > SAFE_CHARGE_CAP ? palette.overcharge : palette.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(foot.x, foot.y - h / 2, w + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // id
    ctx.fillStyle = palette.text;
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(p.id), foot.x, foot.y - h / 2);

    // шкала заряда над игроком, при chargeRatio > safe_charge_cap — цвет overcharge
    if (p.chargeRatio > 0) {
      const barW = Math.max(18, w * 2);
      const barH = 4;
      const bx = foot.x - barW / 2;
      const by = foot.y - h - 10;
      ctx.fillStyle = palette.surfaceAlt;
      ctx.fillRect(bx, by, barW, barH);
      const over = p.chargeRatio > SAFE_CHARGE_CAP;
      ctx.fillStyle = over ? palette.overcharge : palette.accent;
      ctx.fillRect(bx, by, barW * Math.max(0, Math.min(1, p.chargeRatio)), barH);
      // маркер безопасной зоны
      ctx.fillStyle = palette.textMuted;
      ctx.fillRect(bx + barW * SAFE_CHARGE_CAP, by - 1, 1.5, barH + 2);
    }
    ctx.restore();
  }

  // ───────────── Мяч и шлейф ─────────────

  private drawBall(
    ctx: Ctx2D,
    view: InterpolatedState,
    camera: CameraState,
    base: { fwd: Vec3; right: Vec3; up: Vec3; focal: number },
    palette: DesignSystem["palette"],
    speedThresholdMps: number,
  ): void {
    const ball = view.ball;
    const pos = ball.pos;
    const proj = this.project(pos, camera, base);
    if (!proj.visible) return;
    const speed = Math.sqrt(ball.vel.x * ball.vel.x + ball.vel.y * ball.vel.y + ball.vel.z * ball.vel.z);
    const trail = speed > speedThresholdMps && ball.state !== "dead" && ball.state !== "held";

    if (trail) {
      // шлейф: отрезок назад по скорости (только визуально)
      const inv = speed > 1e-9 ? 1 / speed : 0;
      const tail: Vec3 = {
        x: pos.x - ball.vel.x * inv * 1.5,
        y: pos.y - ball.vel.y * inv * 1.5,
        z: pos.z - ball.vel.z * inv * 1.5,
      };
      const tp = this.project(tail, camera, base);
      if (tp.visible) {
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = Math.max(2, (this.ballRadius * 2 * base.focal) / Math.max(0.1, proj.depth));
        ctx.beginPath();
        ctx.moveTo(proj.x, proj.y);
        ctx.lineTo(tp.x, tp.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    const r = Math.max(2, (this.ballRadius * base.focal) / Math.max(0.1, proj.depth));
    ctx.fillStyle = palette.text;
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export { SAFE_CHARGE_CAP as defaultSafeChargeCap };
