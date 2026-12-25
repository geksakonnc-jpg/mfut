// tests/gate1.smoke.test.ts — smoke-тест Gate 1: контракт и design_system валидны и согласованы.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CONTRACT_VERSION, type MatchSnapshot, type HudSnapshot } from "../shared/contracts";

describe("Gate 1 — contracts", () => {
  it("contractVersion = 1", () => {
    expect(CONTRACT_VERSION).toBe(1);
  });

  it("MatchSnapshot и HudSnapshot собираются без движков", () => {
    const snap: MatchSnapshot = {
      contractVersion: CONTRACT_VERSION,
      cfgHash: "1dbc6cfa98cfbabe33c1689e16d459e8dd0cad76a68ccedf34636782349a4639",
      tick: 0,
      epoch: 0,
      teleportSeq: 0,
      teleported: false,
      phase: "in_play",
      half: 1,
      clock: { elapsedTicks: 0, inPlayTicks: 0, halfTimeTicks: 10800 },
      score: [0, 0],
      players: [],
      ball: {
        pos: { x: 0, y: 0.11, z: 0 },
        vel: { x: 0, y: 0, z: 0 },
        spin: { x: 0, y: 0, z: 0 },
        state: "free",
        ownerId: null,
        lastTouchTeamId: null,
        passTargetId: null,
        rehitLockTicks: 0,
      },
      teamContext: [
        { teamId: 0, controlPreset: "standard", formation: "3v3" },
        { teamId: 1, controlPreset: "pro", formation: "3v3" },
      ],
      cameraHint: { focusWeight: { ball: 0.6, velocity: 0.25, openPartner: 0.15 }, fovKickDeg: 0 },
      activeTactic: "balanced",
    };
    const hud: HudSnapshot = {
      score: snap.score,
      clock: snap.clock,
      half: snap.half,
      stamina: {},
      charge: { ratio: 0.9, safeCap: 0.85, isOvercharged: true },
      passTarget: { playerId: null, kind: "none" },
      tactic: snap.activeTactic,
      setPieceSubstate: null,
      eventBanner: null,
      restart: null,
    };
    expect(hud.charge.isOvercharged).toBe(hud.charge.ratio > hud.charge.safeCap);
    expect(snap.ball.state).toBe("free");
  });
});

describe("Gate 1 — design_system", () => {
  const raw = readFileSync(new URL("../assets/design_system.json", import.meta.url), "utf8");
  const ds = JSON.parse(raw) as Record<string, any>;

  it("обязательные секции на месте", () => {
    for (const key of ["version", "schema", "palette", "typography", "spacing", "button", "hudTokens", "presentation", "animationTokens", "audioBuses", "states"]) {
      expect(ds[key], key).toBeDefined();
    }
  });

  it("presentation.fx соответствует канону (hitstop 40–90, без catch-up, trauma −1.8/с, 22 м/с)", () => {
    const fx = ds.presentation.fx;
    expect(fx.hitstop.minMs).toBe(40);
    expect(fx.hitstop.maxMs).toBe(90);
    expect(fx.hitstop.timeScale).toBe(0);
    expect(fx.hitstop.catchUpAllowed).toBe(false);
    expect(fx.trauma.decayPerSec).toBe(1.8);
    expect(fx.trauma.amplitude).toBe("trauma^2");
    expect(fx.trail.speedThresholdMps).toBe(22);
    expect(fx.sound.whooshSpeedThresholdMps).toBe(22);
    expect(fx.fovKick.maxDeg).toBeLessThanOrEqual(6);
    expect(fx.squash.max).toBeLessThanOrEqual(0.28);
  });

  it("нет чисел физики мяча (g, e5, масса)", () => {
    expect(raw).not.toMatch(/"g"\s*:/);
    expect(raw).not.toMatch(/"e5"\s*:/);
  });
});
