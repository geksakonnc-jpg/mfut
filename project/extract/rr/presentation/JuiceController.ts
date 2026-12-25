// presentation/JuiceController.ts — слой 4: hitstop / slow-mo / trauma / shake / squash / trail / fovKick / звук.
// Только рендер: НЕ меняет MatchSnapshot.tick и не считает физику (I1, I2).
// Все числа — из assets/design_system.json (presentation.fx) и config/audio_map.json (звук/крики/slow-mo).

import designSystemJson from "../assets/design_system.json";
import audioMapJson from "../config/audio_map.json";
import type { BallKickEventData, MatchEvent, MatchSnapshot, PostHitEventData, Vec3 } from "../shared/contracts";
import type { DesignSystem, InterpolatedState, JuiceOptions, JuiceOutput } from "./types";

const DEFAULT_DESIGN = designSystemJson as unknown as DesignSystem;

/** Секция звука/криков/slow-mo из config/audio_map.json (импорт JSON, как design_system). */
export interface AudioMap {
  version?: string;
  events: Record<string, { sounds: string[]; min_speed?: number }>;
  bounce_sound: Record<string, string>;
  crowd_reactions: Record<string, { intensity: number; sound: string }>;
  crowd_reaction_event_map?: Record<string, string>;
  slow_mo?: Record<string, { timeScale: number; duration_s: number }>;
}

const DEFAULT_AUDIO_MAP = audioMapJson as unknown as AudioMap;

/** Расширенный выход JuiceController: совместим с JuiceOutput (extends), плюс звук/крики/slow-mo. */
export interface JuiceOutputEx extends JuiceOutput {
  sounds: string[];
  crowdReaction: string | undefined;
  bounceSound: string | undefined;
  slowMoActive: boolean;
  slowMoRemainingMs: number;
  slowMoTimeScale: number;
  /** Отладочное: тик из последнего события (не меняет tick симуляции). */
  eventTick: number | undefined;
}

/** Опорный импульс удара по умолчанию, Н·с (J_ref). */
export const DEFAULT_J_REF = 10;
/** Опорная скорость попадания в штангу по умолчанию, м/с. */
export const DEFAULT_POST_MAX_SPEED = 36;
/** Максимальная амплитуда тряски при trauma = 1, м (презентационный параметр). */
export const DEFAULT_SHAKE_MAX_OFFSET_M = 0.25;
/** Частота сглаживания fovKick, Гц. */
export const DEFAULT_FOV_SMOOTH_HZ = 12;
/** Базовый FOV камеры, град. */
export const DEFAULT_BASE_FOV_DEG = 60;

/** Нормированный «удар» события: J_norm ∈ [0, 1]. */
export function eventJNorm(
  ev: MatchEvent,
  jRef: number = DEFAULT_J_REF,
  postMaxSpeed: number = DEFAULT_POST_MAX_SPEED,
): number {
  switch (ev.type) {
    case "ball_kick": {
      const data = ev.data as BallKickEventData;
      const imp = data.impulse;
      const mag = math.sqrt(imp.x * imp.x + imp.y * imp.y + imp.z * imp.z);
      return clamp01(mag / jRef);
    }
    case "post_hit": {
      const data = ev.data as PostHitEventData;
      return clamp01(data.speedBefore / postMaxSpeed);
    }
    case "goal":
      return 1;
    case "tackle_hit":
      return 0.5;
    default:
      return 0;
  }
}

function clamp01(x: number): number {
  return x <= 0 ? 0 : x >= 1 ? 1 : x;
}

function clamp(x: number, a: number, b: number): number {
  return x < a ? a : x > b ? b : x;
}

/** Детерминированная sin-сумма тряски (без math.random). */
export function shakeNoise(t: number, phase: number): number {
  return (
    math.sin(t * 37.0 + phase) * 0.55 +
    math.sin(t * 61.7 + phase * 1.7) * 0.3 +
    math.sin(t * 97.3 + phase * 2.3) * 0.15
  );
}

/**
 * JuiceController: чисто рендер-время (render time).
 * onEvent(ev) — триггеры hitstop/slowMo/trauma/squash; onSnapshot(snap) — trail/состояние мяча;
 * update(renderDt, view?) — decay таймеров и выдача JuiceOutput. renderTime растёт на renderDt (с учётом timeScale).
 */
export class JuiceController {
  private readonly fx: DesignSystem["presentation"]["fx"];
  private readonly audioMap: AudioMap;
  private readonly jRef: number;
  private readonly postMaxSpeed: number;
  private readonly shakeMaxOffsetM: number;
  private readonly fovSmoothHz: number;
  private readonly baseFovDeg: number;

  private renderTime = 0;
  private hitstopRemainingMs = 0;
  private hitstopTotalMs = 0;
  private slowMoRemainingMs = 0;
  private slowMoTotalMs = 0;
  private slowMoTimeScale = 1.0;
  traumaValue = 0;
  private squash = 0;
  private squashStart = 0;
  private squashTimerMs = 0;
  private trailActive = false;
  ballSpeedMps = 0;
  private currentFovKick = 0;
  private currentChargeRatio = 0;
  lastTick = -1;
  private hitstopActive = false;
  private slowMoActive = false;
  private pendingSounds: string[] = [];
  private crowdReaction: string | undefined = undefined;
  private bounceSound: string | undefined = undefined;
  private eventTick: number | undefined = undefined;
  fovDeg = 0;

  constructor(opts: JuiceOptions & { audioMap?: AudioMap } = {}) {
    this.fx = (opts.design ?? DEFAULT_DESIGN).presentation.fx;
    this.audioMap = opts.audioMap ?? DEFAULT_AUDIO_MAP;
    this.jRef = opts.jRef ?? DEFAULT_J_REF;
    this.postMaxSpeed = opts.postMaxSpeed ?? DEFAULT_POST_MAX_SPEED;
    this.shakeMaxOffsetM = opts.shakeMaxOffsetM ?? DEFAULT_SHAKE_MAX_OFFSET_M;
    this.fovSmoothHz = opts.fovSmoothHz ?? DEFAULT_FOV_SMOOTH_HZ;
    this.baseFovDeg = opts.baseFovDeg ?? DEFAULT_BASE_FOV_DEG;
    this.fovDeg = this.baseFovDeg - this.currentFovKick;
    this.slowMoTimeScale = this.fx.slowMo.timeScale;
  }

  reset(): void {
    this.renderTime = 0;
    this.hitstopRemainingMs = 0;
    this.hitstopTotalMs = 0;
    this.slowMoRemainingMs = 0;
    this.slowMoTotalMs = 0;
    this.slowMoTimeScale = this.fx.slowMo.timeScale;
    this.traumaValue = 0;
    this.squash = 0;
    this.squashStart = 0;
    this.squashTimerMs = 0;
    this.trailActive = false;
    this.ballSpeedMps = 0;
    this.currentFovKick = 0;
    this.fovDeg = this.baseFovDeg;
    this.currentChargeRatio = 0;
    this.lastTick = -1;
    this.hitstopActive = false;
    this.slowMoActive = false;
    this.pendingSounds = [];
    this.crowdReaction = undefined;
    this.bounceSound = undefined;
    this.eventTick = undefined;
  }

  /** Звук отскока мяча от поверхности (surfaceId из config/surfaces.json). Кладёт в pendingSounds. */
  onBounce(surfaceId: string): string | undefined {
    const sound = this.audioMap.bounce_sound[surfaceId];
    if (sound === undefined) return undefined;
    this.bounceSound = sound;
    this.pendingSounds.push(sound);
    return sound;
  }

  /** Обработка игрового события: hitstop, slow-mo, trauma, squash. Не меняет tick. */
  onEvent(ev: MatchEvent): void {
    const fx = this.fx;
    const j = eventJNorm(ev, this.jRef, this.postMaxSpeed);
    const jNum = math.isfinite(j) ? j : 0;
    this.eventTick = ev.tick;

    // ── Hitstop (timeScale = 0 на 40..90 мс) ──
    const hitstopTriggers: Record<string, number> = {
      ball_kick: jNum,
      post_hit: jNum,
      goal: 1,
      tackle_hit: 0.5,
    };
    const hsJ = hitstopTriggers[ev.type];
    if (hsJ !== undefined) {
      const minMs = fx.hitstop.minMs;
      const maxMs = fx.hitstop.maxMs;
      const dur = minMs + (maxMs - minMs) * hsJ;
      if (dur > this.hitstopRemainingMs) {
        this.hitstopRemainingMs = dur;
        this.hitstopTotalMs = dur;
      }
      this.hitstopActive = true;
    }

    // ── Slow-Mo (0.35× на 400..800 мс) по триггерам из design_system ──
    if (fx.slowMo.triggers.indexOf(ev.type) >= 0) {
      const goalSlow = this.audioMap.slow_mo?.[ev.type];
      let dur: number;
      let ts: number;
      if (goalSlow !== undefined) {
        // goal: фиксированные параметры из audio_map (timeScale 0.35, 0.8 с), clamp к канону design_system [minMs, maxMs].
        ts = clamp(goalSlow.timeScale, 0, 1);
        dur = clamp(goalSlow.duration_s * 1000, fx.slowMo.minMs, fx.slowMo.maxMs);
      } else {
        const minMs = fx.slowMo.minMs;
        const maxMs = fx.slowMo.maxMs;
        const jSlow = ev.type === "goal" ? 1 : jNum > 0 ? jNum : 0;
        dur = minMs + (maxMs - minMs) * clamp01(jSlow);
        ts = fx.slowMo.timeScale;
      }
      this.slowMoTimeScale = ts;
      if (dur > this.slowMoRemainingMs) {
        this.slowMoRemainingMs = dur;
        this.slowMoTotalMs = dur;
      }
      this.slowMoActive = true;
    }

    // ── Звук события из audio_map.events (ball_kick — только при speed >= min_speed) ──
    const sfx = this.audioMap.events[ev.type];
    if (sfx !== undefined) {
      let play = true;
      if (ev.type === "ball_kick") {
        const data = ev.data as BallKickEventData;
        const minSpeed = sfx.min_speed ?? 0;
        play = data.speed >= minSpeed;
      }
      if (play) {
        for (let i = 0; i < sfx.sounds.size(); i++) {
          const s = sfx.sounds[i];
          if (s !== undefined) this.pendingSounds.push(s);
        }
      }
    }

    // ── Реакция трибун по crowd_reaction_event_map (goal/shot/foul/penalty; near_goal на post_hit/gk_save) ──
    const crowdKey = this.audioMap.crowd_reaction_event_map?.[ev.type];
    if (crowdKey !== undefined) {
      const reaction = this.audioMap.crowd_reactions[crowdKey];
      if (reaction !== undefined) this.crowdReaction = reaction.sound;
    }

    // ── Trauma: trauma = clamp(trauma + k * J_norm, 0, 1) ──
    if (ev.type === "ball_kick" || ev.type === "post_hit" || ev.type === "goal" || ev.type === "tackle_hit") {
      const c = fx.trauma.clamp;
      this.traumaValue = clamp(this.traumaValue + fx.trauma.k * jNum, c[0], c[1]);
    }

    // ── Squash: ball_kick → clamp(min + (max-min)*J_norm, min, max), decay 80 мс ──
    if (ev.type === "ball_kick") {
      const sMin = fx.squash.min;
      const sMax = fx.squash.max;
      this.squash = clamp(sMin + (sMax - sMin) * jNum, sMin, sMax);
      this.squashStart = this.squash;
      this.squashTimerMs = 0;
    }
  }

  /** Снимок: trail и заряд (chargeRatio) для fovKick. Tick не изменяется. */
  onSnapshot(snap: MatchSnapshot): void {
    this.lastTick = snap.tick;
    this.trailActive =
      snap.ball.state !== "dead" &&
      snap.ball.state !== "held" &&
      snap.ball.vel.x * snap.ball.vel.x +
        snap.ball.vel.y * snap.ball.vel.y +
        snap.ball.vel.z * snap.ball.vel.z >
        this.fx.trail.speedThresholdMps * this.fx.trail.speedThresholdMps;
    this.ballSpeedMps = math.sqrt(
      snap.ball.vel.x * snap.ball.vel.x + snap.ball.vel.y * snap.ball.vel.y + snap.ball.vel.z * snap.ball.vel.z,
    );
    let charge = 0;
    for (let i = 0; i < snap.players.size(); i++) {
      const p = snap.players[i];
      if (p !== undefined && p.chargeRatio > charge) charge = p.chargeRatio;
    }
    this.currentChargeRatio = clamp01(charge);
  }

  /** Можно передать InterpolatedState (мяч/заряд) вместо отдельного снимка. */
  onView(view: InterpolatedState): void {
    this.trailActive =
      view.ball.state !== "dead" &&
      view.ball.state !== "held" &&
      view.ball.vel.x * view.ball.vel.x +
        view.ball.vel.y * view.ball.vel.y +
        view.ball.vel.z * view.ball.vel.z >
        this.fx.trail.speedThresholdMps * this.fx.trail.speedThresholdMps;
    this.ballSpeedMps = math.sqrt(
      view.ball.vel.x * view.ball.vel.x + view.ball.vel.y * view.ball.vel.y + view.ball.vel.z * view.ball.vel.z,
    );
    let charge = 0;
    for (let i = 0; i < view.players.size(); i++) {
      const p = view.players[i];
      if (p !== undefined && p.chargeRatio > charge) charge = p.chargeRatio;
    }
    this.currentChargeRatio = clamp01(charge);
  }

  /**
   * Обновление по renderDt (с). Время рендера идёт с учётом timeScale (hitstop → 0, slowMo → 0.35).
   * Возвращает JuiceOutput.
   */
  update(renderDt: number): JuiceOutputEx {
    const fx = this.fx;
    const dtMs = math.max(0, renderDt) * 1000;

    // ── RenderClock ──
    const hitstopWas = this.hitstopRemainingMs > 0;
    const slowMoWas = this.slowMoRemainingMs > 0;
    let timeScale: number;
    if (hitstopWas) {
      timeScale = fx.hitstop.timeScale;
    } else if (slowMoWas) {
      timeScale = this.slowMoTimeScale;
    } else {
      timeScale = 1.0;
    }
    // catch-up 1.15× ЗАПРЕЩЁН (catchUpAllowed = false): после hitstop — сразу 1.0 (или slowMo 0.35).
    const effectiveDtMs = dtMs * timeScale;
    this.renderTime += math.max(0, renderDt) * timeScale;

    // Таймеры hitstop/slowMo тикают в реальном времени кадра.
    if (this.hitstopRemainingMs > 0) {
      this.hitstopRemainingMs = math.max(0, this.hitstopRemainingMs - dtMs);
    }
    if (this.slowMoRemainingMs > 0) {
      this.slowMoRemainingMs = math.max(0, this.slowMoRemainingMs - dtMs);
    }
    this.hitstopActive = this.hitstopRemainingMs > 0;
    this.slowMoActive = this.slowMoRemainingMs > 0;

    // ── Trauma decay: −1.8/с в render time, амплитуда trauma² ──
    const decay = fx.trauma.decayPerSec * (effectiveDtMs / 1000);
    this.traumaValue = clamp(this.traumaValue - decay, fx.trauma.clamp[0], fx.trauma.clamp[1]);
    const amp = this.traumaValue * this.traumaValue;
    const t = this.renderTime;
    const shake: Vec3 = {
      x: amp * this.shakeMaxOffsetM * shakeNoise(t, 0.0),
      y: amp * this.shakeMaxOffsetM * shakeNoise(t, 2.1),
      z: amp * this.shakeMaxOffsetM * shakeNoise(t, 4.2),
    };

    // ── Squash decay: линейно к 0 за decayMs (80 мс) ──
    if (this.squash > 0) {
      this.squashTimerMs += dtMs;
      const k = 1 - this.squashTimerMs / fx.squash.decayMs;
      this.squash = k > 0 ? this.squashStart * k : 0;
      if (this.squash < 0) this.squash = 0;
    }

    // ── fovKick: fov = base - k*chargeRatio²; k = maxDeg ──
    const targetKick = fx.fovKick.maxDeg * this.currentChargeRatio * this.currentChargeRatio;
    const kf = 1 - math.exp(-this.fovSmoothHz * math.max(0, renderDt));
    this.currentFovKick += (targetKick - this.currentFovKick) * kf;
    this.fovDeg = this.baseFovDeg - this.currentFovKick;

    const trail = this.fx.trail.speedThresholdMps;
    void trail;

    const sounds = this.pendingSounds;
    this.pendingSounds = [];

    return {
      timeScale,
      hitstopActive: this.hitstopActive,
      slowMoActive: this.slowMoActive,
      trauma: this.traumaValue,
      shake,
      fovKickDeg: this.currentFovKick,
      squash: this.squash,
      trailActive: this.trailActive,
      sounds,
      crowdReaction: this.crowdReaction,
      bounceSound: this.bounceSound,
      slowMoRemainingMs: this.slowMoRemainingMs,
      slowMoTimeScale: this.slowMoTimeScale,
      eventTick: this.eventTick,
    };
  }

}
