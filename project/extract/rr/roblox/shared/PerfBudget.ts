// roblox/shared/PerfBudget.ts — эффективные бюджеты качества H10.6 из qualityPresets/perfBudgets.
// Все лимиты — из токенов; шаги авто-деградации (steps) уменьшают бюджет производными долями
// (доля выводится из числа шагов данного типа в токене, без числовых литералов лимитов).
// Кросс-платформенный модуль (Node/Vitest + roblox-ts).

import { arraySlice, strStartsWith } from "../../shared/luau";
import {
  getPerfBudgets,
  getQualityPreset,
  getQualityProfiles,
  isMobilePlatform,
  type QualityPlatformEnv,
  type QualityPreset,
} from "./QualityPresets";

export interface EffectiveQualityBudget {
  readonly profile: string;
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
  readonly appliedSteps: readonly string[];
}

export const STEP_PREFIX_PARTICLES = "reduce_particles";
export const STEP_PREFIX_SHADOWS = "reduce_shadows";
export const STEP_PREFIX_LOD = "reduce_lod";
export const STEP_PREFIX_CROWD = "reduce_crowd";
export const STEP_DISABLE_CROWD = "disable_crowd";

function countSteps(steps: readonly string[], prefix: string): number {
  let count = 0;
  for (let i = 0; i < steps.size(); i++) {
    if (strStartsWith(steps[i], prefix)) count += 1;
  }
  return count;
}

function countApplied(applied: readonly string[], prefix: string): number {
  let count = 0;
  for (let i = 0; i < applied.size(); i++) {
    if (strStartsWith(applied[i], prefix)) count += 1;
  }
  return count;
}

function hasAppliedExact(applied: readonly string[], step: string): boolean {
  for (let i = 0; i < applied.size(); i++) {
    if (applied[i] === step) return true;
  }
  return false;
}

/**
 * Доля бюджета после шагов деградации: totalSteps — число шагов данного типа в токене,
 * appliedCount — сколько уже применено. Доля = (осталось + 1) / (total + 1):
 * при 1 шаге и его применении — половина бюджета; при 0 шагов — 1 (без изменений).
 */
export function degradationRatio(totalSteps: number, appliedCount: number): number {
  if (totalSteps <= 0) return 1;
  let remaining = totalSteps - appliedCount;
  if (remaining < 0) remaining = 0;
  return (remaining + 1) / (totalSteps + 1);
}

function resolvePreset(profile: string): QualityPreset {
  const direct = getQualityPreset(profile);
  if (direct !== undefined) return direct;
  const profiles = getQualityProfiles();
  for (let i = 0; i < profiles.size(); i++) {
    const p = getQualityPreset(profiles[i]);
    if (p !== undefined) return p;
  }
  error("qualityPresets is empty");
}

/** Эффективный бюджет профиля с учётом шагов деградации и mobileRestrictions. */
export function resolveEffectiveBudget(
  profile: string,
  appliedSteps: readonly string[] = [],
  platform?: QualityPlatformEnv,
): EffectiveQualityBudget {
  const preset = resolvePreset(profile);
  const perf = getPerfBudgets();
  const steps = perf.autoDegrade.steps;

  const particlesTotal = countSteps(steps, STEP_PREFIX_PARTICLES);
  const particlesApplied = countApplied(appliedSteps, STEP_PREFIX_PARTICLES);
  const particlesRatio = degradationRatio(particlesTotal, particlesApplied);

  const shadowsTotal = countSteps(steps, STEP_PREFIX_SHADOWS);
  const shadowsApplied = countApplied(appliedSteps, STEP_PREFIX_SHADOWS);
  const shadowsRatio = degradationRatio(shadowsTotal, shadowsApplied);

  const lodTotal = countSteps(steps, STEP_PREFIX_LOD);
  const lodApplied = countApplied(appliedSteps, STEP_PREFIX_LOD);
  const lodRatio = degradationRatio(lodTotal, lodApplied);

  const crowdTotal = countSteps(steps, STEP_PREFIX_CROWD);
  const crowdApplied = countApplied(appliedSteps, STEP_PREFIX_CROWD);
  const crowdRatio = degradationRatio(crowdTotal, crowdApplied);

  let maxParticles = math.min(preset.maxParticles, perf.maxParticles);
  maxParticles = math.floor(maxParticles * particlesRatio);

  let shadowSources = math.min(preset.shadowSources, perf.maxShadowSources);
  shadowSources = math.floor(shadowSources * shadowsRatio);

  let maxCrowdObjects = math.min(preset.maxCrowdObjects, perf.maxCrowdObjects);
  maxCrowdObjects = math.floor(maxCrowdObjects * crowdRatio);
  let crowdEnabled = preset.crowdEnabled;
  if (hasAppliedExact(appliedSteps, STEP_DISABLE_CROWD)) crowdEnabled = false;

  let drawDistanceM = math.min(preset.drawDistanceM, perf.maxDrawDistanceM);
  let lodDistanceM = math.min(preset.lodDistanceM, perf.lodDistanceM);
  lodDistanceM = lodDistanceM * lodRatio;

  let rainMaxParticles = math.min(preset.rainMaxParticles, perf.maxParticles);
  let snowMaxParticles = math.min(preset.snowMaxParticles, perf.maxParticles);
  let maxSimultaneousSounds = math.min(preset.maxSimultaneousSounds, perf.maxSimultaneousSounds);
  let postProcessing = preset.postProcessing;
  const reflections = preset.reflections;
  let highShadows = preset.highShadows;
  let commentatorVoice = preset.commentatorVoice;
  let customAssets = preset.customAssets;

  if (platform !== undefined && isMobilePlatform(platform)) {
    const mr = perf.mobileRestrictions;
    highShadows = false;
    postProcessing = false;
    commentatorVoice = false;
    customAssets = false;
    maxCrowdObjects = math.min(maxCrowdObjects, mr.maxCrowdObjects);
    rainMaxParticles = math.min(rainMaxParticles, mr.rainSnowMaxParticles, perf.mobileRainMaxParticles);
    snowMaxParticles = math.min(snowMaxParticles, mr.rainSnowMaxParticles, perf.mobileSnowMaxParticles);
  }

  // Бюджеты не могут превышать perfBudgets.* ни при каких обстоятельствах.
  maxParticles = math.min(maxParticles, perf.maxParticles);
  shadowSources = math.min(shadowSources, perf.maxShadowSources);
  maxCrowdObjects = math.min(maxCrowdObjects, perf.maxCrowdObjects);
  maxSimultaneousSounds = math.min(maxSimultaneousSounds, perf.maxSimultaneousSounds);
  drawDistanceM = math.min(drawDistanceM, perf.maxDrawDistanceM);

  return {
    profile,
    shadowSources,
    shadowQuality: preset.shadowQuality,
    highShadows,
    maxParticles,
    rainMaxParticles,
    snowMaxParticles,
    maxCrowdObjects,
    crowdEnabled,
    maxSimultaneousSounds,
    drawDistanceM,
    lodDistanceM,
    postProcessing,
    reflections,
    commentatorVoice,
    customAssets,
    appliedSteps: arraySlice(appliedSteps, 0),
  };
}
