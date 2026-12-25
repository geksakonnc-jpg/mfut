// presentation/TutorialSteps.ts — слой 4: выбор шагов обучающего оверлея по фазе/событиям.
// Чистый TS (без React/DOM/core); числа/тексты — из config/tutorial.json. Детерминировано.
import type { MatchEvent, MatchSnapshot } from "../shared/contracts";
import tutorialJson from "../config/tutorial.json";

export interface TutorialStepConfig {
  id: string;
  trigger: string;
  title: string;
  text: string;
}

export interface TutorialConfig {
  version?: string;
  steps: TutorialStepConfig[];
}

export type TutorialStep = TutorialStepConfig;

const DEFAULT_TUTORIAL = tutorialJson as unknown as TutorialConfig;

/** Предикат активации триггера по текущему снимку и событиям тика. */
export function triggerActive(trigger: string, snapshot: MatchSnapshot, events: readonly MatchEvent[]): boolean {
  switch (trigger) {
    case "kickoff":
      return snapshot.phase === "kickoff";
    case "in_play":
      return snapshot.phase === "in_play";
    case "has_ball":
      return snapshot.players.some((p) => p.flags.hasBall);
    case "shot_charged":
      return snapshot.players.some((p) => p.chargeRatio > 0.3);
    case "opponent_ball":
      return snapshot.phase === "in_play" && snapshot.ball.state === "held";
    case "goal":
      return events.some((e) => e.type === "goal");
    case "foul":
      return events.some((e) => e.type === "foul");
    case "half_time":
      return events.some((e) => e.type === "half_time");
    case "full_time":
      return events.some((e) => e.type === "full_time");
    default:
      return false;
  }
}

/** Шаги, которые сейчас активны и ещё не просмотрены (seen по id). */
export function tutorialStepsFor(
  snapshot: MatchSnapshot,
  events: readonly MatchEvent[],
  seen: Record<string, boolean>,
  cfg: TutorialConfig = DEFAULT_TUTORIAL,
): TutorialStep[] {
  const out: TutorialStep[] = [];
  for (let i = 0; i < cfg.steps.size(); i++) {
    const step = cfg.steps[i];
    if (seen[step.id]) continue;
    if (triggerActive(step.trigger, snapshot, events)) out.push(step);
  }
  return out;
}
