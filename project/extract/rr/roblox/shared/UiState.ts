// roblox/shared/UiState.ts — чистая сессионная логика UI Roblox (H10.3), без Roblox-сервисов.
// Настройки, дефолт качества по мобилке, цели сессии, JIT-туториал, загрузка/таймаут,
// спектатор join-in-progress (≤3 c), resync-причины, доступность и воронка first-launch.
// Кросс-платформенный модуль (Node/Vitest + roblox-ts): без Map/Set/RegExp/Date.now/Math.random.

import type { MatchEvent, TeamId } from "../../shared/contracts";
import { isNil, objectKeys } from "../../shared/luau";
import { ARCADE_RESYNC_GAP_TICKS } from "./init.shared";
import type { Lang } from "./Locale";
import { UI_TOKENS } from "./UiTokens";

export type UiQuality = "low" | "med" | "high";
export type ColorBlindMode = "off" | "protanopia" | "deuteranopia" | "tritanopia";
export type UiScreen = "loading" | "match" | "menu" | "lobby" | "result";

/** Порог «мобильного» экрана (меньшая сторона viewport, px) — эвристика определения touch-устройства. */
export const MOBILE_SCREEN_MAX_DIM_PX = 720;
/** Окно «голевого паса» после паса до гола (тики 60 Гц, 10 с) — отображение события, не физика. */
export const GOAL_PASS_WINDOW_TICKS = 600;

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

// ───────────────────────────── Настройки ─────────────────────────────

export interface UiSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  quality: UiQuality;
  qualityManual: boolean;
  cameraShake: boolean;
  showHints: boolean;
  lang: Lang;
  uiScale: number;
  colorBlind: ColorBlindMode;
  reducedEffects: boolean;
}

export function qualityOptions(): UiQuality[] {
  const opts = UI_TOKENS.settingsTokens.quality.options;
  return [opts[0] as UiQuality, opts[1] as UiQuality, opts[2] as UiQuality];
}

export function toQuality(raw: string): UiQuality {
  if (raw === "low" || raw === "med" || raw === "high") return raw;
  if (raw === "medium") return "med";
  return UI_TOKENS.settingsTokens.quality.mobileDefault as UiQuality;
}

/** Мобильное устройство: TouchEnabled или маленький экран (портрет/компакт). */
export function detectMobileDevice(touchEnabled: boolean, viewportX: number, viewportY: number): boolean {
  if (touchEnabled) return true;
  const minDim = viewportX < viewportY ? viewportX : viewportY;
  return minDim > 0 && minDim <= MOBILE_SCREEN_MAX_DIM_PX;
}

/** Дефолт качества: mobile → low, pc/console → med (токены settingsTokens.quality). */
export function defaultQualityFor(isMobile: boolean): UiQuality {
  const q = UI_TOKENS.settingsTokens.quality;
  return toQuality(isMobile ? q.mobileDefault : q.pcConsoleDefault);
}

export function defaultVolume(bus: string): number {
  const vols = UI_TOKENS.settingsTokens.audio.defaultVolumes as unknown as Record<string, number>;
  const v = vols[bus];
  if (v === undefined) return UI_TOKENS.settingsTokens.audio.max;
  return clamp(v, UI_TOKENS.settingsTokens.audio.min, UI_TOKENS.settingsTokens.audio.max);
}

export function defaultVolumeStep(): number {
  return UI_TOKENS.settingsTokens.audio.step;
}

export function createDefaultSettings(lang: Lang, isMobile: boolean): UiSettings {
  const reduced = UI_TOKENS.settingsTokens.camera.reducedEffects;
  return {
    masterVolume: defaultVolume("master"),
    musicVolume: defaultVolume("music"),
    sfxVolume: defaultVolume("sfx"),
    muted: false,
    quality: defaultQualityFor(isMobile),
    qualityManual: false,
    cameraShake: UI_TOKENS.settingsTokens.camera.shakeEnabled && !reduced,
    showHints: UI_TOKENS.settingsTokens.hints.showTutorials,
    lang,
    uiScale: UI_TOKENS.a11yTokens.uiScale.default,
    colorBlind: "off",
    reducedEffects: reduced,
  };
}

export function clampVolume(v: number): number {
  const a = UI_TOKENS.settingsTokens.audio;
  return clamp(v, a.min, a.max);
}

export function stepVolume(current: number, dir: number): number {
  const a = UI_TOKENS.settingsTokens.audio;
  const steps = math.floor((clampVolume(current) + dir * a.step) * 100 + (dir >= 0 ? 0.5 : -0.5)) / 100;
  return clamp(steps, a.min, a.max);
}

export function setQuality(settings: UiSettings, quality: UiQuality): UiSettings {
  settings.quality = quality;
  settings.qualityManual = true;
  return settings;
}

export function clampUiScale(v: number): number {
  const s = UI_TOKENS.a11yTokens.uiScale;
  const steps = math.floor((v - s.min) / s.step + 0.5);
  const snapped = s.min + steps * s.step;
  return clamp(snapped, s.min, s.max);
}

export function stepUiScale(current: number, dir: number): number {
  const s = UI_TOKENS.a11yTokens.uiScale;
  return clampUiScale(current + dir * s.step);
}

export function colorBlindModes(): ColorBlindMode[] {
  const modes = UI_TOKENS.a11yTokens.colorBlindness.modes;
  const out: ColorBlindMode[] = ["off"];
  for (let i = 0; i < modes.size(); i++) {
    const m = modes[i];
    if (m === "protanopia" || m === "deuteranopia" || m === "tritanopia") out.push(m);
  }
  return out;
}

export function nextColorBlind(current: ColorBlindMode): ColorBlindMode {
  const modes = colorBlindModes();
  for (let i = 0; i < modes.size(); i++) {
    if (modes[i] === current) return i + 1 < modes.size() ? modes[i + 1] : modes[0];
  }
  return "off";
}

export function nextQuality(current: UiQuality): UiQuality {
  const opts = qualityOptions();
  for (let i = 0; i < opts.size(); i++) {
    if (opts[i] === current) return i + 1 < opts.size() ? opts[i + 1] : opts[0];
  }
  return opts[0];
}

/** Альтернативные цвета команд при цветовой слепоте (a11yTokens.colorBlindness.alternativeTeamColors). */
export function alternativeTeamHex(teamId: number): string | undefined {
  const alt = UI_TOKENS.a11yTokens.colorBlindness.alternativeTeamColors as unknown as Record<string, string>;
  return alt[tostring(teamId)];
}

export function teamShapeMarker(teamId: number): string {
  const m = UI_TOKENS.a11yTokens.colorBlindness.teamShapeMarkers as unknown as Record<string, string>;
  const v = m[tostring(teamId)];
  return v !== undefined ? v : "circle";
}

export function teamPatternMarker(teamId: number): string {
  const m = UI_TOKENS.a11yTokens.colorBlindness.teamPatternMarkers as unknown as Record<string, string>;
  const v = m[tostring(teamId)];
  return v !== undefined ? v : "solid";
}

export function effectiveCameraShake(settings: UiSettings): boolean {
  return settings.cameraShake && !settings.reducedEffects;
}

export function screenFlashesEnabled(settings: UiSettings): boolean {
  return !settings.reducedEffects && UI_TOKENS.a11yTokens.motion.screenFlashesEnabled;
}

// ───────────────────────────── Воронка запуска ─────────────────────────────

export interface FunnelDecision {
  directToMatch: boolean;
  showMenu: boolean;
  loadingKeys: string[];
  format: string;
  mode: string;
  timeLimitS: number;
}

/**
 * Первый запуск → сразу матч 3v3 (lobbyTokens.firstLaunch.directToMatch);
 * повторный вход → экран «Быстрый матч» (меню, без обязательного лобби).
 */
export function decideFunnel(returningPlayer: boolean): FunnelDecision {
  const lb = UI_TOKENS.lobbyTokens;
  const firstDirect = lb.firstLaunch.directToMatch;
  const direct = !returningPlayer && firstDirect;
  return {
    directToMatch: direct,
    showMenu: !direct,
    loadingKeys: direct ? ["loading.title", "lobby.firstLaunchTip"] : [],
    format: lb.quickMatch.defaultFormat,
    mode: lb.quickMatch.defaultMode,
    timeLimitS: lb.firstLaunch.maxFirstSessionS,
  };
}

/** Текст совместимости HUD для баннера mismatch (если версии разошлись). */
export function shouldShowHudMismatch(checkOk: boolean): boolean {
  return !checkOk;
}

// ───────────────────────────── Цели сессии (O) ─────────────────────────────

export interface SessionGoalView {
  id: string;
  labelKey: string;
  done: boolean;
  progress: number;
  target: number;
}

export const SESSION_UNLOCK_KEYS: string[] = [
  "lobby.unlock.celebration",
  "lobby.unlock.awayKit",
  "lobby.unlock.stadiumLights",
  "lobby.unlock.captainArmband",
];

function goalLabelKey(id: string): string {
  return "lobby.goal." + id;
}

/**
 * Три цели первой сессии (score / goalPass / tackleOrSave): мгновенный флекс-наград и
 * превью следующего анлока. Только сессия, без DataStore. Считает только события сервера.
 */
export class SessionGoals {
  private readonly ids: string[] = [];
  private readonly done: Record<string, boolean> = {};
  private readonly progress: Record<string, number> = {};
  private lastPassTick = -1;

  constructor() {
    const goals = UI_TOKENS.lobbyTokens.sessionGoals.goals;
    for (let i = 0; i < goals.size(); i++) {
      const id = goals[i];
      this.ids.push(id);
      this.done[id] = false;
      this.progress[id] = 0;
    }
  }

  reset(): void {
    for (let i = 0; i < this.ids.size(); i++) {
      this.done[this.ids[i]] = false;
      this.progress[this.ids[i]] = 0;
    }
    this.lastPassTick = -1;
  }

  private complete(id: string, out: string[]): void {
    if (this.done[id] === true) return;
    this.done[id] = true;
    this.progress[id] = 1;
    out.push(id);
  }

  /** Учесть батч событий; вернуть id только что выполненных целей (для флекс-баннера). */
  recordEvents(events: readonly MatchEvent[], teamId: TeamId, playerId: number | undefined): string[] {
    const completed: string[] = [];
    for (let i = 0; i < events.size(); i++) {
      const ev = events[i];
      if (ev.type === "pass") {
        const mine = ev.playerId === undefined || playerId === undefined ? ev.teamId === teamId : ev.playerId === playerId;
        if (mine) this.lastPassTick = ev.tick;
        continue;
      }
      if (ev.type === "goal") {
        const goalTeam = ev.teamId !== undefined ? ev.teamId : ev.data.teamId;
        if (goalTeam !== teamId) continue;
        const scorer = ev.data.scorerId;
        const scorerIsMe = playerId !== undefined && !isNil(scorer) && scorer === playerId;
        if (playerId === undefined || scorerIsMe) this.complete("score", completed);
        const recentPass = this.lastPassTick >= 0 && ev.tick - this.lastPassTick <= GOAL_PASS_WINDOW_TICKS;
        if (recentPass && (isNil(scorer) || playerId === undefined || scorer !== playerId)) {
          this.complete("goalPass", completed);
        }
        this.lastPassTick = -1;
        continue;
      }
      if (ev.type === "tackle" || ev.type === "tackle_hit") {
        const tackler = ev.data.tacklerId;
        const mine = playerId !== undefined ? tackler === playerId : ev.teamId === teamId;
        if (mine) this.complete("tackleOrSave", completed);
        continue;
      }
      if (ev.type === "gk_save") {
        if (ev.teamId === teamId) this.complete("tackleOrSave", completed);
      }
    }
    return completed;
  }

  goals(): SessionGoalView[] {
    const out: SessionGoalView[] = [];
    for (let i = 0; i < this.ids.size(); i++) {
      const id = this.ids[i];
      out.push({
        id,
        labelKey: goalLabelKey(id),
        done: this.done[id] === true,
        progress: this.progress[id],
        target: 1,
      });
    }
    return out;
  }

  completedCount(): number {
    let n = 0;
    for (let i = 0; i < this.ids.size(); i++) {
      if (this.done[this.ids[i]] === true) n += 1;
    }
    return n;
  }

  /** Превью следующего анлока (сессионно, без DataStore). */
  nextUnlockKey(): string | undefined {
    const idx = this.completedCount();
    if (idx >= SESSION_UNLOCK_KEYS.size()) return undefined;
    return SESSION_UNLOCK_KEYS[idx];
  }
}

// ───────────────────────────── JIT-туториал ─────────────────────────────

export interface TutorialHintView {
  step: string;
  labelKey: string;
  index: number;
  total: number;
}

function tutorialLabelKey(step: string): string {
  return "tutorial.hint." + step;
}

/**
 * Just-in-time подсказки первого матча (move/shoot/pass/tackle): не дольше maxDurationS,
 * не более maxHints, одна активная, cooldown между показами, скип всегда доступен, повтор из меню.
 */
export class TutorialState {
  private enabled: boolean;
  private skipped = false;
  private readonly done: Record<string, boolean> = {};
  private readonly order: string[] = [];
  private activeStep: string | undefined = undefined;
  private activeUntil = 0;
  private cooldownUntil = 0;
  private shown = 0;
  private startedAt = -1;

  constructor(enabled: boolean) {
    this.enabled = enabled;
    const steps = UI_TOKENS.tutorialTokens.firstMatch.steps;
    for (let i = 0; i < steps.size(); i++) {
      this.order.push(steps[i]);
      this.done[steps[i]] = false;
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  skip(): void {
    this.skipped = true;
    this.activeStep = undefined;
    this.activeUntil = 0;
  }

  isSkipped(): boolean {
    return this.skipped;
  }

  /** Повтор обучения из меню/настроек. */
  repeat(nowSec: number): void {
    this.skipped = false;
    this.shown = 0;
    this.activeStep = undefined;
    this.activeUntil = 0;
    this.cooldownUntil = 0;
    this.startedAt = nowSec;
    for (let i = 0; i < this.order.size(); i++) this.done[this.order[i]] = false;
  }

  private withinDuration(nowSec: number): boolean {
    if (this.startedAt < 0) return true;
    return nowSec - this.startedAt <= UI_TOKENS.tutorialTokens.firstMatch.maxDurationS;
  }

  private markStarted(nowSec: number): void {
    if (this.startedAt < 0) this.startedAt = nowSec;
  }

  /** Запросить показ подсказки шага (если ещё не выполнена и позволяет окно/кулдаун). */
  trigger(step: string, nowSec: number): TutorialHintView | undefined {
    if (!this.enabled || this.skipped) return undefined;
    if (this.done[step] === true) return undefined;
    if (!this.withinDuration(nowSec)) return undefined;
    const cfg = UI_TOKENS.tutorialTokens;
    if (this.shown >= cfg.firstMatch.maxHints) return undefined;
    if (this.activeStep !== undefined && this.activeStep !== step) {
      if (nowSec < this.activeUntil) return undefined;
      this.activeStep = undefined;
    }
    if (nowSec < this.cooldownUntil) return undefined;
    this.markStarted(nowSec);
    this.activeStep = step;
    this.activeUntil = nowSec + cfg.hint.showDurationS;
    this.cooldownUntil = nowSec + cfg.hint.cooldownS;
    this.shown += 1;
    return this.view(step);
  }

  private view(step: string): TutorialHintView {
    let idx = 0;
    for (let i = 0; i < this.order.size(); i++) {
      if (this.order[i] === step) idx = i;
    }
    return { step, labelKey: tutorialLabelKey(step), index: idx + 1, total: this.order.size() };
  }

  /** Активная подсказка (с авто-скрытием по showDurationS). */
  activeHint(nowSec: number): TutorialHintView | undefined {
    if (this.activeStep === undefined) return undefined;
    if (nowSec >= this.activeUntil) {
      this.activeStep = undefined;
      return undefined;
    }
    return this.view(this.activeStep);
  }

  /** Игрок выполнил действие: цель подсказки достигнута (completeOnAction). */
  notifyAction(step: string, nowSec: number): void {
    if (this.done[step] === true) return;
    if (UI_TOKENS.tutorialTokens.triggers.completeOnAction !== true) return;
    this.done[step] = true;
    if (this.activeStep === step) {
      this.activeStep = undefined;
      this.cooldownUntil = nowSec + UI_TOKENS.tutorialTokens.hint.cooldownS;
    }
  }

  /** Шаг уже выполнен? */
  isDone(step: string): boolean {
    return this.done[step] === true;
  }

  shownCount(): number {
    return this.shown;
  }

  /** Все шаги выполнены? */
  isComplete(): boolean {
    for (let i = 0; i < this.order.size(); i++) {
      if (this.done[this.order[i]] !== true) return false;
    }
    return this.order.size() > 0;
  }
}

// ───────────────────────────── Загрузка / таймаут ─────────────────────────────

export type LoadingStatus = "idle" | "loading" | "cancelled" | "timeout";

export interface LoadingView {
  status: LoadingStatus;
  progress: number;
  percent: number;
  elapsedS: number;
  remainingS: number;
  tipKey: string;
}

export const LOADING_TIP_KEYS: string[] = ["loading.tip1", "loading.tip2", "loading.tip3", "loading.tip4"];

/** Экран загрузки/матчмейкинга: прогресс, совет, таймер, отмена, таймаут (timeoutS из токенов). */
export class LoadingState {
  private statusValue: LoadingStatus = "idle";
  private progressValue = 0;
  private elapsedS = 0;

  start(): void {
    this.statusValue = "loading";
    this.progressValue = 0;
    this.elapsedS = 0;
  }

  cancel(): void {
    if (this.statusValue === "loading") this.statusValue = "cancelled";
  }

  stop(): void {
    if (this.statusValue === "loading") this.statusValue = "idle";
  }

  tick(dt: number): LoadingStatus {
    if (this.statusValue !== "loading") return this.statusValue;
    const timeoutS = UI_TOKENS.lobbyTokens.loading.timeoutS;
    this.elapsedS += dt;
    // Авто-прогресс до 95% за timeoutS; 100% ставится при получении первого снапшота.
    const auto = timeoutS > 0 ? math.min(0.95, this.elapsedS / timeoutS) : 0.95;
    if (auto > this.progressValue) this.progressValue = auto;
    if (this.elapsedS >= timeoutS) this.statusValue = "timeout";
    return this.statusValue;
  }

  setProgress(p: number): void {
    this.progressValue = clamp(p, 0, 1);
  }

  status(): LoadingStatus {
    return this.statusValue;
  }

  isActive(): boolean {
    return this.statusValue === "loading";
  }

  elapsed(): number {
    return this.elapsedS;
  }

  remainingS(): number {
    return math.max(0, UI_TOKENS.lobbyTokens.loading.timeoutS - this.elapsedS);
  }

  tipKey(): string {
    const tips = LOADING_TIP_KEYS;
    const timeoutS = UI_TOKENS.lobbyTokens.loading.timeoutS;
    const perTip = tips.size() > 0 ? timeoutS / tips.size() : timeoutS;
    let idx = perTip > 0 ? math.floor(this.elapsedS / perTip) : 0;
    while (idx >= tips.size()) idx -= tips.size();
    if (idx < 0) idx = 0;
    return tips[idx];
  }

  view(): LoadingView {
    return {
      status: this.statusValue,
      progress: this.progressValue,
      percent: math.floor(this.progressValue * 100),
      elapsedS: this.elapsedS,
      remainingS: this.remainingS(),
      tipKey: this.tipKey(),
    };
  }
}

// ───────────────────────────── Join-in-progress / спектатор ─────────────────────────────

/** Короткий спектатор-режим при входе в идущий матч: ≤ spectatorMaxS, кнопка «В игру». */
export class SpectatorState {
  private activeValue = false;
  private noSlotValue = false;
  private elapsed = 0;
  private joinedValue = false;

  begin(noSlot: boolean): void {
    this.activeValue = true;
    this.noSlotValue = noSlot;
    this.elapsed = 0;
    this.joinedValue = false;
  }

  /** Автоматический/ручной вход в игру. */
  joinNow(): void {
    this.joinedValue = true;
    this.activeValue = false;
  }

  end(): void {
    this.activeValue = false;
    this.joinedValue = true;
  }

  isActive(): boolean {
    return this.activeValue;
  }

  isNoSlot(): boolean {
    return this.noSlotValue;
  }

  hasJoined(): boolean {
    return this.joinedValue;
  }

  remainingS(): number {
    const maxS = UI_TOKENS.lobbyTokens.joinInProgress.spectatorMaxS;
    return math.max(0, maxS - this.elapsed);
  }

  canJoin(): boolean {
    return UI_TOKENS.lobbyTokens.joinInProgress.enterButton === true;
  }

  /** Тик спектатора; true — истекло окно spectatorMaxS (вход в игру). Без слота не истекает. */
  tick(dt: number): boolean {
    if (!this.activeValue) return false;
    if (this.noSlotValue) return false;
    this.elapsed += dt;
    const maxS = UI_TOKENS.lobbyTokens.joinInProgress.spectatorMaxS;
    if (this.elapsed >= maxS) {
      this.activeValue = false;
      this.joinedValue = true;
      return true;
    }
    return false;
  }
}

// ───────────────────────────── Resync / reconnect ─────────────────────────────

export type ResyncReason = "tickGap" | "tickRegression" | "reconnect" | "timeout" | "hudMismatch";

export function resyncReasonKey(reason: ResyncReason): string {
  return "resync.reason." + reason;
}

export interface ResyncView {
  reason: ResyncReason;
  titleKey: string;
  reasonKey: string;
  persistent: boolean;
}

/** Отслеживание структурных расхождений tick и молчания сервера (без блокировки снапшотов). */
export class ResyncTracker {
  private lastTick = -1;
  private silentS = 0;
  private activeReason: ResyncReason | undefined = undefined;
  private activeUntil = 0;
  private persistentValue = false;

  reset(): void {
    this.lastTick = -1;
    this.silentS = 0;
    this.activeReason = undefined;
    this.activeUntil = 0;
    this.persistentValue = false;
  }

  /** Наблюдение tick входящего снапшота: регрессия или разрыв > ARCADE_RESYNC_GAP_TICKS. */
  observeTick(tick: number, nowSec: number): ResyncReason | undefined {
    let reason: ResyncReason | undefined = undefined;
    if (this.lastTick >= 0) {
      const delta = tick - this.lastTick;
      if (delta < 0) reason = "tickRegression";
      else if (delta > ARCADE_RESYNC_GAP_TICKS) reason = "tickGap";
    }
    this.lastTick = tick;
    this.silentS = 0;
    if (reason !== undefined) this.trigger(reason, nowSec, false);
    return reason;
  }

  trigger(reason: ResyncReason, nowSec: number, persistent: boolean): void {
    this.activeReason = reason;
    this.persistentValue = persistent;
    this.activeUntil = nowSec + UI_TOKENS.tutorialTokens.hint.showDurationS;
  }

  /** Тик: молчание сервера дольше lobbyTokens.loading.timeoutS → reconnect-экран. */
  tick(dt: number, nowSec: number): void {
    this.silentS += dt;
    const timeoutS = UI_TOKENS.lobbyTokens.loading.timeoutS;
    if (this.lastTick >= 0 && this.silentS >= timeoutS && this.activeReason === undefined) {
      this.trigger("reconnect", nowSec, true);
    }
  }

  /** Входящий снапшот сбрасывает transient resync-экран; reconnect держится до явного retry. */
  noteSnapshot(): void {
    if (this.activeReason !== undefined && !this.persistentValue) {
      this.activeReason = undefined;
      this.activeUntil = 0;
    }
  }

  clear(): void {
    this.activeReason = undefined;
    this.activeUntil = 0;
    this.persistentValue = false;
  }

  active(nowSec: number): ResyncView | undefined {
    if (this.activeReason === undefined) return undefined;
    if (!this.persistentValue && nowSec >= this.activeUntil) {
      this.activeReason = undefined;
      return undefined;
    }
    const reason = this.activeReason;
    return {
      reason,
      titleKey: "resync.title",
      reasonKey: resyncReasonKey(reason),
      persistent: this.persistentValue,
    };
  }
}

// ───────────────────────────── Форматирование HUD ─────────────────────────────

/** Значения счётчика для результата/статистики (из событий сервера, не физика). */
export interface MatchTally {
  goals: number;
  shots: number;
  passes: number;
  tackles: number;
  saves: number;
  mvpId: number | undefined;
}

export function createMatchTally(): MatchTally {
  return { goals: 0, shots: 0, passes: 0, tackles: 0, saves: 0, mvpId: undefined };
}

/** Накопить статистику по событиям для экрана результата (только подсчёт серверных событий). */
export function tallyEvents(tally: MatchTally, events: readonly MatchEvent[], teamId: TeamId, playerId: number | undefined): void {
  for (let i = 0; i < events.size(); i++) {
    const ev = events[i];
    const own = ev.teamId === teamId;
    const byMe = playerId !== undefined && ev.playerId === playerId;
    if (ev.type === "goal") {
      const goalTeam = ev.teamId !== undefined ? ev.teamId : ev.data.teamId;
      if (goalTeam === teamId) tally.goals += 1;
      const scorer = ev.data.scorerId;
      if (!isNil(scorer) && tally.mvpId === undefined) tally.mvpId = scorer;
      if (playerId !== undefined && !isNil(scorer) && scorer === playerId) tally.mvpId = playerId;
    } else if (ev.type === "shot") {
      if (own || byMe) tally.shots += 1;
    } else if (ev.type === "pass") {
      if (own || byMe) tally.passes += 1;
    } else if (ev.type === "tackle" || ev.type === "tackle_hit") {
      if (byMe || ev.teamId === teamId || (playerId !== undefined && ev.data.tacklerId === playerId)) {
        tally.tackles += 1;
        if (tally.mvpId === undefined && playerId !== undefined) tally.mvpId = playerId;
      }
    } else if (ev.type === "gk_save") {
      if (own) {
        tally.saves += 1;
        if (tally.mvpId === undefined && playerId !== undefined) tally.mvpId = playerId;
      }
    }
  }
}

/** Список ключей для отладочной/тестовой проверки (без обхода через Object.keys в Luau). */
export function settingsKeys(settings: UiSettings): string[] {
  const out: string[] = [];
  const keys = objectKeys(settings);
  for (let i = 0; i < keys.size(); i++) out.push(tostring(keys[i]));
  return out;
}
