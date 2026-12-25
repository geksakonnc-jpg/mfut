// tests/client.tutorial.test.ts — Волна 5: выбор шагов, пропуск, завершение туториала.
import { describe, expect, it } from "vitest";
import type { MatchEvent, MatchSnapshot, PlayerSnap, Vec3 } from "../shared/contracts";
import { CONTRACT_VERSION } from "../shared/contracts";
import { tutorialStepsFor } from "../presentation/TutorialSteps";
import {
  activeTutorialSteps,
  completeTutorial,
  completeTutorialStep,
  createTutorialState,
  DEFAULT_TUTORIAL_CONFIG,
  skipTutorial,
} from "../presentation/TutorialController";

const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

function player(id: number, teamId: 0 | 1, hasBall: boolean, chargeRatio: number): PlayerSnap {
  return {
    id,
    teamId,
    role: "MID",
    pos: v3(0, 0, 0),
    vel: v3(0, 0, 0),
    yaw: 0,
    animState: "idle",
    animPhase: 0,
    stamina: 1,
    activeFoot: "right",
    flags: {
      hasBall,
      shielding: false,
      sprinting: false,
      sliding: false,
      recovering: false,
      stunned: false,
      knockedDown: false,
      gkDive: false,
      charging: chargeRatio > 0,
    },
    chargeRatio,
    kickCooldownTicks: 0,
    slideTicks: 0,
  };
}

function snapshot(over: Partial<MatchSnapshot> = {}): MatchSnapshot {
  return {
    contractVersion: CONTRACT_VERSION,
    cfgHash: "x",
    tick: 1,
    epoch: 0,
    teleportSeq: 0,
    teleported: false,
    phase: "in_play",
    half: 1,
    clock: { elapsedTicks: 1, inPlayTicks: 1, halfTimeTicks: 10800 },
    score: [0, 0],
    players: [player(1, 0, false, 0), player(2, 1, false, 0)],
    ball: {
      pos: v3(0, 0.11, 0),
      vel: v3(0, 0, 0),
      spin: v3(0, 0, 0),
      state: "free",
      ownerId: null,
      lastTouchTeamId: null,
      passTargetId: null,
      rehitLockTicks: 0,
    },
    teamContext: [
      { teamId: 0, controlPreset: "standard", formation: "3v3" },
      { teamId: 1, controlPreset: "standard", formation: "3v3" },
    ],
    cameraHint: { focusWeight: { ball: 0.6, velocity: 0.25, openPartner: 0.15 }, fovKickDeg: 0 },
    activeTactic: "balanced",
    ...over,
  };
}

describe("Туториал: выбор шагов", () => {
  it("выбирает шаги по триггерам и не повторяет просмотренные", () => {
    const kickoff = tutorialStepsFor(snapshot({ phase: "kickoff" }), [], {});
    expect(kickoff.map((s) => s.id)).toEqual(["move"]);

    const withBall = tutorialStepsFor(
      snapshot({ phase: "in_play", players: [player(1, 0, true, 0), player(2, 1, false, 0)] }),
      [],
      {},
    );
    expect(withBall.map((s) => s.id)).toEqual(["pass"]);

    const goalEvent: MatchEvent = {
      type: "goal",
      tick: 5,
      pos: v3(0, 0, 0),
      data: { teamId: 0, shotSpeed: 10, scorerId: null },
    };
    const goalStep = tutorialStepsFor(snapshot({ phase: "in_play" }), [goalEvent], {});
    expect(goalStep.map((s) => s.id)).toEqual(["goal"]);

    const seen = tutorialStepsFor(snapshot({ phase: "kickoff" }), [], { move: true });
    expect(seen.map((s) => s.id)).toEqual([]);
  });
});

describe("Туториал: пропуск", () => {
  it("skipTutorial закрывает оверлей и скрывает шаги", () => {
    const s0 = createTutorialState();
    const activeBefore = activeTutorialSteps(s0, snapshot({ phase: "kickoff" }), []);
    expect(activeBefore.length).toBeGreaterThan(0);

    const skipped = skipTutorial(s0);
    expect(skipped.skipped).toBe(true);
    expect(skipped.completed).toBe(true);
    const activeAfter = activeTutorialSteps(skipped, snapshot({ phase: "kickoff" }), []);
    expect(activeAfter).toEqual([]);
  });
});

describe("Туториал: завершение", () => {
  it("отметка всех шагов завершает туториал; completeTutorial завершает принудительно", () => {
    let state = createTutorialState();
    for (const step of DEFAULT_TUTORIAL_CONFIG.steps) {
      expect(state.completed).toBe(false);
      state = completeTutorialStep(state, step.id);
    }
    expect(state.completed).toBe(true);
    expect(activeTutorialSteps(state, snapshot({ phase: "kickoff" }), [])).toEqual([]);

    const forced = completeTutorial(createTutorialState());
    expect(forced.completed).toBe(true);
    expect(forced.skipped).toBe(false);
  });
});
