// shared/hud.ts — HUD-контракт версии B (H10.3). Отдельный слой поверх contracts.ts v1:
// contracts.ts не меняется; здесь только версия HUD и дополнительные структуры отображения.
// Кросс-платформенный TS (Node/Vitest + Roblox/robox-ts), без движков и без расчёта физики.

/** Версия HUD-контракта (B). Клиент/UI сравнивают её и показывают баннер при расхождении. */
export const hudContractVersion = "B" as const;
export const HUD_CONTRACT_VERSION = hudContractVersion;
export type HudContractVersion = typeof hudContractVersion;

/** Состояние цели первой сессии (сессионно, без DataStore). */
export interface HudSessionGoal {
  id: string;
  labelKey: string;
  done: boolean;
  progress: number;
  target: number;
}

/** Подсказка just-in-time обучения в HUD. */
export interface HudTutorialHint {
  step: string;
  labelKey: string;
  visible: boolean;
}

/** Короткий режим наблюдателя при входе в идущий матч. */
export interface HudSpectatorState {
  active: boolean;
  remainingS: number;
  canJoin: boolean;
}

/** Визуальное эхо ввода (только клиент; без физики). */
export interface HudInputEchoState {
  button: string | undefined;
  stickActive: boolean;
  autoSwitchPlayerId: number | undefined;
  reducedEffects: boolean;
}

/** Настройки доступности, влияющие на HUD. */
export interface HudA11yState {
  uiScale: number;
  colorBlindness: string;
  reducedEffects: boolean;
  screenFlashesEnabled: boolean;
}

/** Дополнительный блок HUD версии B (совместим с HudSnapshot из contracts.ts v1). */
export interface HudContractB {
  hudContractVersion: HudContractVersion;
  sessionGoals: HudSessionGoal[];
  tutorialHint: HudTutorialHint | undefined;
  spectator: HudSpectatorState | undefined;
  inputEcho: HudInputEchoState;
  a11y: HudA11yState;
}

/** Результат проверки версии HUD-контракта. */
export interface HudContractCheck {
  ok: boolean;
  expected: string;
  actual: string;
}

/** Проверка совместимости произвольного значения с версией HUD-контракта. */
export function isHudContractCompatible(version: unknown): boolean {
  return version === hudContractVersion;
}

/** Проверка объекта/snapshot на поле hudContractVersion (undefined — считаем v1-совместимым). */
export function readHudContractVersion(raw: Record<string, unknown>): string | undefined {
  const v = raw["hudContractVersion"];
  if (typeIs(v, "string")) return v;
  return undefined;
}

/** Сверить версию HUD из входящих данных с ожидаемой. */
export function checkHudContract(raw: Record<string, unknown>, expected: string = hudContractVersion): HudContractCheck {
  const actual = readHudContractVersion(raw);
  if (actual === undefined) return { ok: true, expected, actual: expected };
  return { ok: actual === expected, expected, actual };
}

/** Текст баннера расхождения версий (ключ локали + фактические значения). */
export function hudMismatchBannerKey(): string {
  return "hud.mismatch";
}

/** Форматирование баннера расхождения: key|expected|actual. */
export function hudMismatchBannerData(check: HudContractCheck): string {
  return check.expected + "|" + check.actual;
}
