// roblox/shared/PerfDegrade.ts — авто-деградация H10.6: p95 кадра > thresholdMs → шаг(и) из токенов.
// Все порог/окно/шаги/maxStepsPerEvent — из perfBudgets.autoDegrade; без влияния на геймплей.
// Ручной выбор качества фиксирует профиль (manual override) и отключает авто-деградацию.
// Кросс-платформенный модуль (Node/Vitest + roblox-ts): без Set/Map/RegExp.

import { arraySlice, sortBy } from "../../shared/luau";
import { getPerfBudgets, type PerfAutoDegradeTokens } from "./QualityPresets";

/** Функция расчёта p95 (клиент передаёт computeP95 из Metrics.ts; дефолт — та же формула). */
export type FrameP95Fn = (values: readonly number[]) => number;

function defaultComputeP95(values: readonly number[]): number {
  const n = values.size();
  if (n <= 0) return 0;
  const sorted = arraySlice(values, 0);
  sortBy(sorted, (a, b) => a - b);
  let idx = math.ceil(0.95 * n) - 1;
  if (idx < 0) idx = 0;
  if (idx >= n) idx = n - 1;
  return sorted[idx];
}

export interface DegradeDecision {
  readonly changed: boolean;
  readonly appliedStep: string | undefined;
  readonly newlyApplied: readonly string[];
  readonly p95Ms: number;
  readonly totalApplied: number;
}

function emptyDecision(p95Ms: number, applied: readonly string[]): DegradeDecision {
  return {
    changed: false,
    appliedStep: undefined,
    newlyApplied: [],
    p95Ms,
    totalApplied: applied.size(),
  };
}

export class PerfAutoDegrader {
  private readonly config: PerfAutoDegradeTokens;
  private readonly p95Fn: FrameP95Fn;
  private samples: number[] = [];
  private applied: string[] = [];
  private manualOverride = false;
  private lastP95Ms = 0;

  constructor(config?: PerfAutoDegradeTokens, p95Fn?: FrameP95Fn) {
    this.config = config !== undefined ? config : getPerfBudgets().autoDegrade;
    this.p95Fn = p95Fn !== undefined ? p95Fn : defaultComputeP95;
  }

  /** Ручной выбор качества из настроек: приоритетнее авто-деградации. */
  setManualOverride(active: boolean): void {
    this.manualOverride = active;
    if (active) this.samples = [];
  }

  isManualOverride(): boolean {
    return this.manualOverride;
  }

  /** Сброс накопленных шагов/окна (например, при смене профиля вручную); manual-флаг сохраняется. */
  reset(): void {
    this.samples = [];
    this.applied = [];
    this.lastP95Ms = 0;
  }

  private hasApplied(step: string): boolean {
    for (let i = 0; i < this.applied.size(); i++) {
      if (this.applied[i] === step) return true;
    }
    return false;
  }

  /**
   * Учесть длительность кадра (мс). При заполненном окне windowSamples считает p95;
   * если p95 > thresholdMs — применяет до maxStepsPerEvent шагов и сбрасывает окно для нового замера.
   */
  noteFrameMs(frameMs: number): DegradeDecision {
    if (!(frameMs > 0)) return emptyDecision(this.lastP95Ms, this.applied);
    if (!this.config.enabled || this.manualOverride) {
      return emptyDecision(this.lastP95Ms, this.applied);
    }
    const windowSize = this.config.windowSamples;
    if (!(windowSize > 0)) return emptyDecision(this.lastP95Ms, this.applied);

    this.samples.push(frameMs);
    while (this.samples.size() > windowSize) this.samples.shift();
    if (this.samples.size() < windowSize) return emptyDecision(this.lastP95Ms, this.applied);

    this.lastP95Ms = this.p95Fn(this.samples);
    if (this.lastP95Ms <= this.config.thresholdMs) {
      return emptyDecision(this.lastP95Ms, this.applied);
    }

    let budgetSteps = math.floor(this.config.maxStepsPerEvent);
    if (budgetSteps < 0) budgetSteps = 0;
    const newlyApplied: string[] = [];
    const steps = this.config.steps;
    for (let i = 0; i < steps.size() && newlyApplied.size() < budgetSteps; i++) {
      const step = steps[i];
      if (this.hasApplied(step)) continue;
      this.applied.push(step);
      newlyApplied.push(step);
    }

    if (newlyApplied.size() === 0) {
      return emptyDecision(this.lastP95Ms, this.applied);
    }
    // Следующий шаг — только после нового полного окна замеров.
    this.samples = [];
    const firstStep = newlyApplied[0];
    return {
      changed: true,
      appliedStep: firstStep,
      newlyApplied,
      p95Ms: this.lastP95Ms,
      totalApplied: this.applied.size(),
    };
  }

  getP95Ms(): number {
    return this.lastP95Ms;
  }

  getAppliedSteps(): string[] {
    return arraySlice(this.applied, 0);
  }

  getConfig(): PerfAutoDegradeTokens {
    return this.config;
  }
}
