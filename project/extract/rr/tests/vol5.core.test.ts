// tests/vol5.core.test.ts — Волна 5: MatchClock (added time), PlayAdvantage, fingerprint addedTimeTicks.
import { describe, expect, it } from "vitest";
import type { MatchEvent, Vec3 } from "../shared/contracts";
import {
  addedTicksForEvent,
  readAddedTimeConfig,
  shouldEndHalf,
  type AddedTimeConfig,
} from "../core/match/MatchClock";
import {
  stepPlayAdvantage,
  type PlayAdvantageState,
} from "../core/sim/PlayAdvantage";
import { stateFingerprint, type MatchState } from "../core/sim/MatchSim";

const DT = 1 / 60;
const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

function foulEvent(teamId: 0 | 1, playerId: number, pos: Vec3, tick = 10): MatchEvent {
  return { type: "foul", tick, teamId, playerId, pos };
}

function pendingState(over: Partial<Extract<PlayAdvantageState, { kind: "pending" }>> = {}): PlayAdvantageState {
  return {
    kind: "pending",
    fouledTeam: 1,
    offenderTeam: 0,
    offenderId: 5,
    foulPos: v3(1, 0, 2),
    remainingTicks: 150,
    ...over,
  };
}

describe("MatchClock: added time", () => {
  it("добавляет тики за goal/out/foul/penalty из config/meta.json", () => {
    const cfg: AddedTimeConfig = readAddedTimeConfig();
    expect(cfg).toEqual({ goal_sec: 0.5, foul_sec: 0.15, out_sec: 0.2, penalty_sec: 0.5 });
    expect(addedTicksForEvent("goal", cfg, DT)).toBe(30);
    expect(addedTicksForEvent("foul", cfg, DT)).toBe(9);
    expect(addedTicksForEvent("penalty", cfg, DT)).toBe(30);
    expect(addedTicksForEvent("out_touch", cfg, DT)).toBe(12);
    expect(addedTicksForEvent("out_goal_left", cfg, DT)).toBe(12);
    expect(addedTicksForEvent("out_goal_right", cfg, DT)).toBe(12);
    expect(addedTicksForEvent("goal_kick", cfg, DT)).toBe(12);
    expect(addedTicksForEvent("pass", cfg, DT)).toBe(0);
    expect(addedTicksForEvent("shot", cfg, DT)).toBe(0);
  });

  it("shouldEndHalf завершает половину на halfTimeTicks + addedTimeTicks", () => {
    expect(shouldEndHalf(10829, 10800, 30)).toBe(false);
    expect(shouldEndHalf(10830, 10800, 30)).toBe(true);
    expect(shouldEndHalf(10800, 10800, 0)).toBe(true);
    expect(shouldEndHalf(5400, 10800, 0)).toBe(false);
  });
});

describe("PlayAdvantage: отложенный свисток", () => {
  it("фол → pending без немедленного события, окно тикает", () => {
    const r1 = stepPlayAdvantage(
      { kind: "none" },
      [foulEvent(0, 5, v3(1, 0, 2), 10)],
      [],
      undefined,
      false,
      150,
      10,
    );
    expect(r1.emitted).toEqual([]);
    expect(r1.state.kind).toBe("pending");
    if (r1.state.kind === "pending") {
      expect(r1.state.fouledTeam).toBe(1);
      expect(r1.state.offenderTeam).toBe(0);
      expect(r1.state.offenderId).toBe(5);
      expect(r1.state.remainingTicks).toBe(150);
    }
    const r2 = stepPlayAdvantage(r1.state, [], [], undefined, false, 150, 11);
    expect(r2.emitted).toEqual([]);
    expect(r2.state.kind).toBe("pending");
    if (r2.state.kind === "pending") expect(r2.state.remainingTicks).toBe(149);
  });

  it("пас или удар пострадавшей команды отменяет свисток", () => {
    const pass: MatchEvent = { type: "pass", tick: 12, teamId: 1, pos: v3(0, 0, 0) };
    const rPass = stepPlayAdvantage(pendingState(), [], [pass], 1, true, 150, 12);
    expect(rPass.state.kind).toBe("none");
    expect(rPass.emitted).toEqual([]);

    const shot: MatchEvent = { type: "shot", tick: 13, teamId: 1, pos: v3(0, 0, 0) };
    const rShot = stepPlayAdvantage(pendingState(), [], [shot], 1, true, 150, 13);
    expect(rShot.state.kind).toBe("none");
    expect(rShot.emitted).toEqual([]);

    // сигнал нарушителя (team 0) преимущество не реализует
    const offenderPass: MatchEvent = { type: "pass", tick: 14, teamId: 0, pos: v3(0, 0, 0) };
    const rOff = stepPlayAdvantage(pendingState(), [], [offenderPass], undefined, false, 150, 14);
    expect(rOff.state.kind).toBe("pending");
  });

  it("возврат мяча нарушителю (held) → свисток сейчас; истечение окна без владения пострадавшей → свисток", () => {
    const rReturn = stepPlayAdvantage(pendingState(), [], [], 0, true, 150, 20);
    expect(rReturn.state.kind).toBe("none");
    expect(rReturn.emitted.length).toBe(1);
    const ev = rReturn.emitted[0];
    expect(ev.type).toBe("foul");
    expect(ev.teamId).toBe(0);
    expect(ev.playerId).toBe(5);
    expect(ev.tick).toBe(20);
    expect(ev.pos).toEqual(v3(1, 0, 2));

    // последний тик окна, владение не у пострадавшей → свисток
    const last = stepPlayAdvantage(pendingState({ remainingTicks: 1 }), [], [], 0, false, 150, 30);
    expect(last.state.kind).toBe("none");
    expect(last.emitted.length).toBe(1);
    expect(last.emitted[0].type).toBe("foul");

    // истечение окна при владении пострадавшей → преимущество удержано, свистка нет
    const held = stepPlayAdvantage(pendingState({ remainingTicks: 1 }), [], [], 1, true, 150, 31);
    expect(held.state.kind).toBe("none");
    expect(held.emitted).toEqual([]);
  });
});

describe("MatchSim fingerprint", () => {
  it("stateFingerprint включает addedTimeTicks (at...)", () => {
    const base = {
      tick: 0,
      phase: "in_play",
      half: 1,
      score: [0, 0],
      clock: { elapsedTicks: 0, inPlayTicks: 0, halfTimeTicks: 0 },
      addedTimeTicks: 0,
      epoch: 1,
      teleportSeq: 1,
      teleported: false,
      ball: {
        pos: v3(0, 0.11, 0),
        vel: v3(0, 0, 0),
        spin: v3(0, 0, 0),
        state: "free",
        ownerId: null,
        lastTouchTeamId: null,
      },
      players: [],
      rng: { hi: 1, lo: 2 },
      restart: { kind: "none", team: 0, pos: { x: 0, y: 0, z: 0 }, takerId: undefined },
      initialKickoffTeam: 0,
    } as unknown as MatchState;

    const fp0 = stateFingerprint(base);
    expect(fp0).toContain("at0");
    expect(stateFingerprint(base)).toBe(fp0);

    const withAdded = { ...base, addedTimeTicks: 30 } as unknown as MatchState;
    const fp30 = stateFingerprint(withAdded);
    expect(fp30).toContain("at30");
    expect(fp30).not.toBe(fp0);
  });
});
