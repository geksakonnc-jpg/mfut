// roblox/client/QualityController.ts — клиентский контроллер качества H10.6.
// Платформа (TouchEnabled/экран) → авто-профиль из токенов (Low на мобилках);
// ручной выбор из настроек фиксирует профиль (manual override) и приоритетнее авто-деградации;
// p95 кадра > thresholdMs → шаг деградации (частицы/тени/LOD) без влияния на геймплей.

import {
  getPerfBudgets,
  isMobilePlatform,
  normalizeQuality,
  resolveAutoQuality,
  type QualityPlatformEnv,
} from "../shared/QualityPresets";
import { resolveEffectiveBudget, type EffectiveQualityBudget } from "../shared/PerfBudget";
import { PerfAutoDegrader, type DegradeDecision } from "../shared/PerfDegrade";
import { computeP95 } from "../shared/Metrics";

function detectPlatformEnv(): QualityPlatformEnv {
  let touchEnabled = false;
  let gamepadEnabled = false;
  let keyboardEnabled = false;
  const [ok, service] = pcall(() => game.GetService("UserInputService"));
  if (ok) {
    touchEnabled = service.TouchEnabled;
    gamepadEnabled = service.GamepadEnabled;
    keyboardEnabled = service.KeyboardEnabled;
  }
  let screenClass = "pc";
  if (touchEnabled) screenClass = "mobile";
  else if (gamepadEnabled && !keyboardEnabled) screenClass = "console";
  return { touchEnabled, screenClass };
}

export class QualityController {
  private readonly platform: QualityPlatformEnv;
  private readonly degrader: PerfAutoDegrader;
  private profile: string;
  private manual = false;
  private readonly listeners: Array<() => void> = [];

  constructor(platform?: QualityPlatformEnv) {
    this.platform = platform !== undefined ? platform : detectPlatformEnv();
    this.degrader = new PerfAutoDegrader(getPerfBudgets().autoDegrade, computeP95);
    this.profile = resolveAutoQuality(this.platform);
  }

  /** Текущий профиль качества (low / med / high). */
  getQuality(): string {
    return this.profile;
  }

  /** Ручной выбор из настроек: фиксирует профиль, сбрасывает авто-деградацию, уведомляет слушателей. */
  setQuality(raw: string): boolean {
    const normalized = normalizeQuality(raw);
    if (normalized === undefined) return false;
    this.profile = normalized;
    this.manual = true;
    this.degrader.setManualOverride(true);
    this.degrader.reset();
    this.notify();
    return true;
  }

  isManual(): boolean {
    return this.manual;
  }

  getPlatform(): QualityPlatformEnv {
    return { touchEnabled: this.platform.touchEnabled, screenClass: this.platform.screenClass };
  }

  isMobile(): boolean {
    return isMobilePlatform(this.platform);
  }

  /** Учесть кадр рендера (мс); при авто-деградации возвращает true, если бюджет изменился. */
  noteFrameMs(frameMs: number): boolean {
    const decision: DegradeDecision = this.degrader.noteFrameMs(frameMs);
    if (decision.changed) this.notify();
    return decision.changed;
  }

  getEffectiveBudget(): EffectiveQualityBudget {
    return resolveEffectiveBudget(this.profile, this.degrader.getAppliedSteps(), this.platform);
  }

  getP95FrameMs(): number {
    return this.degrader.getP95Ms();
  }

  getAppliedSteps(): string[] {
    return this.degrader.getAppliedSteps();
  }

  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  private notify(): void {
    for (let i = 0; i < this.listeners.size(); i++) {
      this.listeners[i]();
    }
  }
}
