// presentation/types.ts — типы слоя 4 (презентация). Чистый TS, без движков и без core/.
// Числа физики здесь не дублируются: всё берётся из assets/design_system.json и config/*.json.

import type { BallSnap, MatchSnapshot, PlayerSnap, Vec3 } from "../shared/contracts";

/** Частота симуляции (60 Гц, physics.fixed_dt = 1/60). Клиент не импортирует core/. */
export const TICK_HZ = 60;
/** Длительность одного тика, мс. */
export const TICK_MS = 1000 / TICK_HZ;
/** Шаг рендера по умолчанию (60 FPS), с. */
export const DEFAULT_RENDER_DT = 1 / TICK_HZ;

/** Интерполированное состояние между двумя снимками (или snap к одному). */
export interface InterpolatedState {
  tickA: number;
  tickB: number;
  alpha: number; // 0..1, экстраполяция запрещена
  players: PlayerSnap[];
  ball: BallSnap;
  snap: boolean; // true — без lerp (телепорт/сброс/dead/set_piece)
  phase: MatchSnapshot["phase"];
}

/** Вход камеры для рендера. */
export interface CameraState {
  pos: Vec3;
  lookAt: Vec3;
  fovDeg: number;
  fovKickDeg: number;
}

/** Выход JuiceController (только рендер). */
export interface JuiceOutput {
  timeScale: number;
  hitstopActive: boolean;
  slowMoActive: boolean;
  trauma: number;
  shake: Vec3;
  fovKickDeg: number;
  squash: number;
  trailActive: boolean;
}

// ───────────────────── Дизайн-система (срез) ─────────────────────

export interface FxHitstop {
  minMs: number;
  maxMs: number;
  timeScale: number;
  catchUpAllowed: boolean;
}

export interface FxSlowMo {
  timeScale: number;
  minMs: number;
  maxMs: number;
  triggers: string[];
}

export interface FxTrauma {
  k: number;
  decayPerSec: number;
  amplitude: string;
  clamp: [number, number];
}

export interface FxTrail {
  speedThresholdMps: number;
}

export interface FxSound {
  whooshSpeedThresholdMps: number;
  crowdFormula: string;
}

export interface FxFovKick {
  maxDeg: number;
  formula: string;
}

export interface FxSquash {
  min: number;
  max: number;
  decayMs: number;
}

export interface PresentationFx {
  hitstop: FxHitstop;
  slowMo: FxSlowMo;
  trauma: FxTrauma;
  trail: FxTrail;
  sound: FxSound;
  fovKick: FxFovKick;
  squash: FxSquash;
}

export interface Palette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  accentStrong: string;
  danger: string;
  warning: string;
  success: string;
  team: Record<"0" | "1", string>;
  overcharge: string;
}

export interface HudChargeToken {
  widthPx: number;
  heightPx: number;
  safeCapZoneColor: string;
  overchargeColor: string;
  markerWidthPx: number;
  trackColor: string;
  fillColor: string;
}

export interface HudTokens {
  chargeBar: HudChargeToken;
  [key: string]: unknown;
}

export interface DesignSystem {
  version: string | number;
  palette: Palette;
  hudTokens: HudTokens;
  presentation: { fx: PresentationFx };
}

/** Опции LookAheadRig. */
export interface LookAheadOptions {
  /** Время упреждения по вектору скорости, с (дефолт 0.25). */
  leadTimeSec?: number;
  /** Частота сглаживания позиции, Гц (дефолт 60). */
  posHz?: number;
  /** Частота сглаживания velocity-точки, Гц (дефолт 25). */
  velHz?: number;
  /** Частота сглаживания третьей точки (партнёр/открытое пространство), Гц (дефолт 15). */
  partnerHz?: number;
  /** Дизайн-система (для fovKick.maxDeg); по умолчанию assets/design_system.json. */
  design?: DesignSystem;
  /** Базовый FOV камеры, град (дефолт 60). */
  baseFovDeg?: number;
  /** Веса фокуса по умолчанию (если в снимке нет cameraHint.focusWeight). */
  weights?: FocusWeights;
}

export interface FocusWeights {
  ball: number;
  velocity: number;
  openPartner: number;
}

/** Опции JuiceController. */
export interface JuiceOptions {
  /** Опорный импульс удара, Н·с (дефолт 10). */
  jRef?: number;
  /** Опорная скорость попадания в штангу, м/с (дефолт 36). */
  postMaxSpeed?: number;
  /** Амплитуда тряски в метрах при trauma = 1 (дефолт 0.25). */
  shakeMaxOffsetM?: number;
  /** Частота сглаживания fovKick, Гц (дефолт 12). */
  fovSmoothHz?: number;
  /** Базовый FOV камеры для расчёта fovKickDeg, град (дефолт 60). */
  baseFovDeg?: number;
  /** Дизайн-система; по умолчанию assets/design_system.json. */
  design?: DesignSystem;
}
