// presentation/TutorialController.ts — слой 4: состояние обучающего оверлея (пропуск/завершение шагов).
// Чистый TS без React/DOM/core; шаги и триггеры — из presentation/TutorialSteps.ts и config/tutorial.json.
import tutorialJson from "../config/tutorial.json";
import { arraySlice } from "../shared/luau";
import {
  tutorialStepsFor,
  type TutorialConfig,
  type TutorialStep,
} from "./TutorialSteps";
import type { MatchEvent, MatchSnapshot } from "../shared/contracts";

export const MAX_TUTORIAL_STEPS = 10;

export const DEFAULT_TUTORIAL_CONFIG = tutorialJson as unknown as TutorialConfig;

export interface TutorialState {
  seen: Record<string, boolean>;
  skipped: boolean;
  completed: boolean;
}

export function createTutorialState(): TutorialState {
  return { seen: {}, skipped: false, completed: false };
}

/** Все шаги конфига отмечены просмотренными. */
export function allStepsSeen(state: TutorialState, cfg: TutorialConfig = DEFAULT_TUTORIAL_CONFIG): boolean {
  if (cfg.steps.size() === 0) return false;
  for (let i = 0; i < cfg.steps.size(); i++) {
    if (!state.seen[cfg.steps[i].id]) return false;
  }
  return true;
}

/** Помечает шаг просмотренным; завершает туториал, когда просмотрены все шаги. */
export function completeTutorialStep(
  state: TutorialState,
  stepId: string,
  cfg: TutorialConfig = DEFAULT_TUTORIAL_CONFIG,
): TutorialState {
  const seen: Record<string, boolean> = { ...state.seen, [stepId]: true };
  const nextState: TutorialState = { seen, skipped: state.skipped, completed: state.completed };
  if (!nextState.completed && allStepsSeen(nextState, cfg)) nextState.completed = true;
  return nextState;
}

/** Принудительное завершение туториала. */
export function completeTutorial(state: TutorialState): TutorialState {
  return { seen: { ...state.seen }, skipped: state.skipped, completed: true };
}

/** Пропуск туториала: больше шаги не показываются. */
export function skipTutorial(state: TutorialState): TutorialState {
  return { seen: { ...state.seen }, skipped: true, completed: true };
}

/** Активные шаги для оверлея (не более MAX_TUTORIAL_STEPS); после пропуска/завершения — пусто. */
export function activeTutorialSteps(
  state: TutorialState,
  snapshot: MatchSnapshot,
  events: readonly MatchEvent[],
  cfg: TutorialConfig = DEFAULT_TUTORIAL_CONFIG,
): TutorialStep[] {
  if (state.skipped || state.completed) return [];
  return arraySlice(tutorialStepsFor(snapshot, events, state.seen, cfg), 0, MAX_TUTORIAL_STEPS);
}

/** Отмечает все текущие активные шаги просмотренными (для автоперехода по таймеру/действию). */
export function acknowledgeActiveSteps(
  state: TutorialState,
  snapshot: MatchSnapshot,
  events: readonly MatchEvent[],
  cfg: TutorialConfig = DEFAULT_TUTORIAL_CONFIG,
): TutorialState {
  const active = activeTutorialSteps(state, snapshot, events, cfg);
  let nextState = state;
  for (let i = 0; i < active.size(); i++) {
    nextState = completeTutorialStep(nextState, active[i].id, cfg);
  }
  return nextState;
}
