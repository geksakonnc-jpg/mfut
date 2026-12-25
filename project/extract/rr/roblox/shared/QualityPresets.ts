// roblox/shared/QualityPresets.ts — токен-срез H10.6 из assets/design_system.json.
// Профили качества Low/Med/High, perfBudgets, авто-выбор по autoSelectWhen (без хардкода правил).
// Кросс-платформенный модуль (Node/Vitest + roblox-ts): без Roblox-сервисов, Set/Map/RegExp.

import designSystemJson from "../../assets/design_system.json";
import { arraySlice, objectKeys, strCharCodeAt, strSlice, strStartsWith } from "../../shared/luau";

/** Имя профиля качества (low / med / high — ключи qualityPresets). */
export type QualityProfileName = string;

export interface QualityPreset {
  readonly tbdUntilH4b?: boolean;
  readonly label: string;
  readonly platformDefault: string;
  readonly autoSelectWhen: string;
  readonly shadowSources: number;
  readonly shadowQuality: string;
  readonly highShadows: boolean;
  readonly maxParticles: number;
  readonly rainMaxParticles: number;
  readonly snowMaxParticles: number;
  readonly maxCrowdObjects: number;
  readonly crowdEnabled: boolean;
  readonly maxSimultaneousSounds: number;
  readonly drawDistanceM: number;
  readonly lodDistanceM: number;
  readonly postProcessing: boolean;
  readonly reflections: string;
  readonly commentatorVoice: boolean;
  readonly customAssets: boolean;
}

export interface PerfAutoDegradeTokens {
  readonly enabled: boolean;
  readonly metric: string;
  readonly trigger: string;
  readonly thresholdMs: number;
  readonly windowSamples: number;
  readonly steps: readonly string[];
  readonly maxStepsPerEvent: number;
  readonly gameplayChangeAllowed: boolean;
  readonly manualOverrideInSettings: boolean;
  readonly note?: string;
}

export interface PerfMobileRestrictions {
  readonly defaultQuality: string;
  readonly highShadowsAllowed: boolean;
  readonly postProcessingAllowed: boolean;
  readonly maxCrowdObjects: number;
  readonly rainSnowMaxParticles: number;
  readonly commentatorVoiceAllowed: boolean;
  readonly customAssetsAllowed: boolean;
}

export interface PerfBudgets {
  readonly tbdUntilH4b: boolean;
  readonly valuesSource: string;
  readonly maxShadowSources: number;
  readonly maxParticles: number;
  readonly maxCrowdObjects: number;
  readonly maxSimultaneousSounds: number;
  readonly maxDrawDistanceM: number;
  readonly lodDistanceM: number;
  readonly mobileRainMaxParticles: number;
  readonly mobileSnowMaxParticles: number;
  readonly p95FrameMsTarget: number;
  readonly p95FrameMsTargetFps: number;
  readonly p95FrameMsAcceptableMin: number;
  readonly p95FrameMsAcceptableMinFps: number;
  readonly autoDegrade: PerfAutoDegradeTokens;
  readonly mobileRestrictions: PerfMobileRestrictions;
}

export interface QualitySettingsTokens {
  readonly options: readonly string[];
  readonly autoDefault: boolean;
  readonly mobileDefault: string;
  readonly pcConsoleDefault: string;
  readonly manualOverride: boolean;
  readonly source: string;
}

export interface VisualFxTokens {
  readonly trailSpeedThresholdMps: number;
  readonly particleLifetimeSec: number;
  readonly particleColorHex: string;
}

interface DesignQualitySlice {
  readonly qualityPresets: Record<string, QualityPreset>;
  readonly perfBudgets: PerfBudgets;
  readonly settingsTokens?: { readonly quality?: QualitySettingsTokens };
  readonly mobileTokens?: { readonly defaultQuality?: string };
  readonly presentation?: {
    readonly fx?: {
      readonly trail?: { readonly speedThresholdMps?: number };
    };
  };
  readonly palette?: { readonly accent?: string };
  readonly animationTokens?: {
    readonly shadow?: { readonly durationMs?: number };
  };
}

const TOKENS = designSystemJson as unknown as DesignQualitySlice;

/** Порядок профилей — из settingsTokens.quality.options (fallback — ключи qualityPresets). */
export function getQualityProfiles(): string[] {
  const settings = TOKENS.settingsTokens;
  if (settings !== undefined && settings.quality !== undefined) {
    const opts = settings.quality.options;
    if (opts !== undefined && opts.size() > 0) return arraySlice(opts, 0);
  }
  return objectKeys(TOKENS.qualityPresets);
}

export function isQualityProfile(name: string): boolean {
  return TOKENS.qualityPresets[name] !== undefined;
}

/** Нормализация строки из настроек (регистр → как в токенах); неизвестное → undefined. */
export function normalizeQuality(raw: string): QualityProfileName | undefined {
  const lower = string.lower(raw);
  if (isQualityProfile(lower)) return lower;
  return undefined;
}

export function getQualityPreset(name: string): QualityPreset | undefined {
  return TOKENS.qualityPresets[name];
}

export function getPerfBudgets(): PerfBudgets {
  return TOKENS.perfBudgets;
}

export function getQualitySettingsTokens(): QualitySettingsTokens | undefined {
  const settings = TOKENS.settingsTokens;
  return settings !== undefined ? settings.quality : undefined;
}

/** Визуальные пороги/цвета для клиентских эффектов (только из токенов). */
export function getVisualFxTokens(): VisualFxTokens {
  let trailSpeed = 0;
  const presentation = TOKENS.presentation;
  if (presentation !== undefined && presentation.fx !== undefined && presentation.fx.trail !== undefined) {
    const v = presentation.fx.trail.speedThresholdMps;
    if (typeIs(v, "number")) trailSpeed = v;
  }
  let lifetimeMs = 0;
  const animation = TOKENS.animationTokens;
  if (animation !== undefined && animation.shadow !== undefined) {
    const v = animation.shadow.durationMs;
    if (typeIs(v, "number")) lifetimeMs = v;
  }
  let colorHex = "";
  const palette = TOKENS.palette;
  if (palette !== undefined && palette.accent !== undefined && typeIs(palette.accent, "string")) {
    colorHex = palette.accent;
  }
  return {
    trailSpeedThresholdMps: trailSpeed,
    particleLifetimeSec: lifetimeMs / 1000,
    particleColorHex: colorHex,
  };
}

// ───────────────────── autoSelectWhen: мини-вычислитель без RegExp ─────────────────────

export interface QualityPlatformEnv {
  readonly touchEnabled: boolean;
  readonly screenClass: string;
}

interface EvalValue {
  readonly isStr: boolean;
  readonly boolVal: boolean;
  readonly strVal: string;
}

function boolVal(v: boolean): EvalValue {
  return { isStr: false, boolVal: v, strVal: v ? "true" : "false" };
}

function strVal(s: string): EvalValue {
  return { isStr: true, boolVal: s !== "" && s !== "false", strVal: s };
}

function isSpaceCode(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13;
}

function tokenizeExpr(expr: string): string[] {
  const out: string[] = [];
  const n = expr.size();
  let i = 0;
  while (i < n) {
    const c = strCharCodeAt(expr, i);
    if (isSpaceCode(c)) {
      i += 1;
      continue;
    }
    const two = strSlice(expr, i, i + 2);
    if (two === "||" || two === "&&" || two === "==" || two === "!=") {
      out.push(two);
      i += 2;
      continue;
    }
    const one = strSlice(expr, i, i + 1);
    if (one === "!" || one === "(" || one === ")") {
      out.push(one);
      i += 1;
      continue;
    }
    let j = i;
    while (j < n) {
      const cj = strCharCodeAt(expr, j);
      const ch = strSlice(expr, j, j + 1);
      if (isSpaceCode(cj) || ch === "|" || ch === "&" || ch === "=" || ch === "!" || ch === "(" || ch === ")") {
        break;
      }
      j += 1;
    }
    if (j === i) {
      i += 1;
      continue;
    }
    out.push(strSlice(expr, i, j));
    i = j;
  }
  return out;
}

function valueToBool(v: EvalValue): boolean {
  if (v.isStr) return v.strVal !== "" && v.strVal !== "false";
  return v.boolVal;
}

function valuesEqual(a: EvalValue, b: EvalValue): boolean {
  if (a.isStr || b.isStr) return a.strVal === b.strVal;
  return a.boolVal === b.boolVal;
}

function evalIdentifier(word: string, env: QualityPlatformEnv): EvalValue {
  if (word === "TouchEnabled") return boolVal(env.touchEnabled);
  if (word === "screenClass") return strVal(env.screenClass);
  if (word === "true") return boolVal(true);
  if (word === "false") return boolVal(false);
  return strVal(word);
}

function parseAutoExpr(expr: string, env: QualityPlatformEnv): EvalValue {
  const toks = tokenizeExpr(expr);
  let pos = 0;

  function peek(): string | undefined {
    return pos < toks.size() ? toks[pos] : undefined;
  }

  function parseUnary(): EvalValue {
    const t = peek();
    if (t === undefined) return boolVal(false);
    if (t === "!") {
      pos += 1;
      return boolVal(!valueToBool(parseUnary()));
    }
    if (t === "(") {
      pos += 1;
      const inner = parseOr();
      if (peek() === ")") pos += 1;
      return inner;
    }
    pos += 1;
    return evalIdentifier(t, env);
  }

  function parseCompare(): EvalValue {
    let left = parseUnary();
    const op = peek();
    if (op === "==" || op === "!=") {
      pos += 1;
      const right = parseUnary();
      const eq = valuesEqual(left, right);
      left = boolVal(op === "==" ? eq : !eq);
    }
    return left;
  }

  function parseAnd(): EvalValue {
    let left = parseCompare();
    while (peek() === "&&") {
      pos += 1;
      const right = parseCompare();
      left = boolVal(valueToBool(left) && valueToBool(right));
    }
    return left;
  }

  function parseOr(): EvalValue {
    let left = parseAnd();
    while (peek() === "||") {
      pos += 1;
      const right = parseAnd();
      left = boolVal(valueToBool(left) || valueToBool(right));
    }
    return left;
  }

  return parseOr();
}

/** Вычислить autoSelectWhen из токена (manual_only → false). */
export function evaluateAutoSelect(expr: string, env: QualityPlatformEnv): boolean {
  const lower = string.lower(expr);
  if (strStartsWith(lower, "manual_only")) return false;
  return valueToBool(parseAutoExpr(expr, env));
}

/** Мобильная платформа по токену autoSelectWhen мобильного профиля (mobileRestrictions.defaultQuality). */
export function isMobilePlatform(env: QualityPlatformEnv): boolean {
  const mobileName = TOKENS.perfBudgets.mobileRestrictions.defaultQuality;
  const mobilePreset = TOKENS.qualityPresets[mobileName];
  if (mobilePreset === undefined) return false;
  return evaluateAutoSelect(mobilePreset.autoSelectWhen, env);
}

/** Авто-выбор профиля: по autoSelectWhen профилей, затем settingsTokens/mobileRestrictions. */
export function resolveAutoQuality(env: QualityPlatformEnv): QualityProfileName {
  const profiles = getQualityProfiles();
  for (let i = 0; i < profiles.size(); i++) {
    const name = profiles[i];
    const preset = TOKENS.qualityPresets[name];
    if (preset === undefined) continue;
    if (evaluateAutoSelect(preset.autoSelectWhen, env)) return name;
  }
  const settings = getQualitySettingsTokens();
  const mobile = isMobilePlatform(env);
  let fallback: string | undefined = undefined;
  if (settings !== undefined) {
    fallback = mobile ? settings.mobileDefault : settings.pcConsoleDefault;
  }
  if (fallback === undefined && mobile) {
    fallback = TOKENS.perfBudgets.mobileRestrictions.defaultQuality;
  }
  if (fallback !== undefined) {
    const normalized = normalizeQuality(fallback);
    if (normalized !== undefined) return normalized;
  }
  if (profiles.size() === 0) return "";
  return mobile ? profiles[0] : profiles[profiles.size() - 1];
}
