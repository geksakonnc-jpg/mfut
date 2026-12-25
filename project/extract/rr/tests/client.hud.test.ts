// tests/client.hud.test.ts — Client-1 (Волна 3): HudBridge + buildHudViewModel (без DOM).
import { beforeAll, describe, expect, it } from "vitest";
import {
  CONTRACT_VERSION,
  type BallSnap,
  type HudSnapshot,
  type MatchEvent,
  type MatchSnapshot,
  type PlayerSnap,
  type TeamContext,
  type Vec3,
} from "../shared/contracts";
import {
  buildHudFromSnapshot,
  formatClock,
  PENALTY_SAFE_CHARGE_CAP,
  SAFE_CHARGE_CAP_DEFAULT,
  DEFAULT_BANNER_TTL_TICKS,
} from "../presentation/HudBridge";
import rawDesign from "../assets/design_system.json";

// buildHudViewModel живёт в client/ui/MatchHUD.tsx; tsconfig.json (tests) не задаёт jsx,
// поэтому .tsx импортируется динамически (esbuild/vitest), а типы берутся из структур (ниже).
interface HudVmShape {
  readonly scoreboard: { readonly home: number; readonly away: number; readonly clockText: string; readonly halfLabel: string };
  readonly stamina: { readonly visible: boolean; readonly percent: number; readonly color: string };
  readonly charge: { readonly overcharged: boolean; readonly label: string };
  readonly passTarget: { readonly visible: boolean; readonly playerId: number | null; readonly label: string };
  readonly banner: { readonly visible: boolean; readonly text: string };
  readonly setPiece: { readonly visible: boolean };
}
type BuildVmFn = (hud: HudSnapshot, snapshot?: undefined, design?: unknown, activePlayerId?: number) => HudVmShape;
type IdleFn = () => HudSnapshot;

interface HudTokensShape {
  readonly staminaRing: { readonly colorOk: string; readonly colorLow: string };
  readonly chargeBar: { readonly safeCapZoneColor: string; readonly overchargeColor: string };
  readonly passTargetMarker: { readonly hiddenWhenPro: boolean };
}
const design = rawDesign as unknown as { hudTokens: HudTokensShape };
const hudTokens = design.hudTokens;

let buildHudViewModel: BuildVmFn;
let idleHudSnapshot: IdleFn;
beforeAll(async () => {
  const modPath = "../client/ui/MatchHUD";
  const mod = (await import(/* @vite-ignore */ modPath)) as { buildHudViewModel: BuildVmFn; idleHudSnapshot: IdleFn };
  buildHudViewModel = mod.buildHudViewModel;
  idleHudSnapshot = mod.idleHudSnapshot;
});

const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const vm = (hud: HudSnapshot, activePlayerId?: number): HudVmShape => buildHudViewModel(hud, undefined, design, activePlayerId);

function mkPlayer(id: number, teamId: 0 | 1, over: Partial<PlayerSnap> = {}): PlayerSnap {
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
      hasBall: false,
      shielding: false,
      sprinting: false,
      sliding: false,
      recovering: false,
      stunned: false,
      knockedDown: false,
      gkDive: false,
      charging: false,
    },
    chargeRatio: 0,
    kickCooldownTicks: 0,
    slideTicks: 0,
    ...over,
  };
}

function mkBall(over: Partial<BallSnap> = {}): BallSnap {
  return {
    pos: v3(0, 0.11, 0),
    vel: v3(0, 0, 0),
    spin: v3(0, 0, 0),
    state: "free",
    ownerId: null,
    lastTouchTeamId: null,
    passTargetId: null,
    rehitLockTicks: 0,
    ...over,
  };
}

function mkSnapshot(over: Partial<MatchSnapshot> = {}): MatchSnapshot {
  return {
    contractVersion: CONTRACT_VERSION,
    cfgHash: "x",
    tick: 100,
    epoch: 0,
    teleportSeq: 0,
    teleported: false,
    phase: "in_play",
    half: 1,
    clock: { elapsedTicks: 100, inPlayTicks: 100, halfTimeTicks: 10800 },
    score: [0, 0],
    players: [mkPlayer(1, 0), mkPlayer(2, 1)],
    ball: mkBall(),
    teamContext: [
      { teamId: 0, controlPreset: "standard", formation: "3v3" },
      { teamId: 1, controlPreset: "standard", formation: "3v3" },
    ],
    cameraHint: { focusWeight: { ball: 0.6, velocity: 0.25, openPartner: 0.15 }, fovKickDeg: 0 },
    activeTactic: "balanced",
    ...over,
  };
}

const ctx = (controlPreset: TeamContext["controlPreset"]): [TeamContext, TeamContext] => [
  { teamId: 0, controlPreset, formation: "3v3" },
  { teamId: 1, controlPreset: "standard", formation: "3v3" },
];

describe("HudBridge: score и clock из snapshot", () => {
  it("переносит score/clock/half/tactic ровно из снимка и форматирует mm:ss", () => {
    const snap = mkSnapshot({
      score: [2, 1],
      half: 2,
      clock: { elapsedTicks: 5000, inPlayTicks: 3661, halfTimeTicks: 10800 },
      activeTactic: "press",
    });
    const hud = buildHudFromSnapshot(snap, []);
    expect(hud.score).toEqual([2, 1]);
    expect(hud.clock).toEqual({ elapsedTicks: 5000, inPlayTicks: 3661, halfTimeTicks: 10800 });
    expect(hud.half).toBe(2);
    expect(hud.tactic).toBe("press");
    expect(formatClock(hud.clock)).toBe("01:01");
    const view = vm(hud);
    expect(view.scoreboard.home).toBe(2);
    expect(view.scoreboard.away).toBe(1);
    expect(view.scoreboard.clockText).toBe("01:01");
    expect(view.scoreboard.halfLabel).toBe("2-я половина");
  });
});

describe("HudBridge: stamina map", () => {
  it("собирает stamina по всем players и показывает кольцо контролируемого игрока", () => {
    const snap = mkSnapshot({
      players: [mkPlayer(1, 0, { stamina: 0.42 }), mkPlayer(2, 1, { stamina: 0.9 }), mkPlayer(7, 0, { stamina: 0.25 })],
    });
    const hud = buildHudFromSnapshot(snap, []);
    expect(hud.stamina).toEqual({ 1: 0.42, 2: 0.9, 7: 0.25 });
    const view = vm(hud, 1);
    expect(view.stamina.visible).toBe(true);
    expect(view.stamina.percent).toBe(42);
    // lowThreshold 0.3: 0.42 — норма, 0.25 — низкий заряд (colorLow)
    expect(view.stamina.color).toBe(hudTokens.staminaRing.colorOk);
    const low = vm(hud, 7);
    expect(low.stamina.color).toBe(hudTokens.staminaRing.colorLow);
  });
});

describe("HudBridge: charge / isOvercharged (F4)", () => {
  it("ratio 0.86 > 0.85 → isOvercharged true; ratio 0.85 → false (строго >)", () => {
    const over = buildHudFromSnapshot(
      mkSnapshot({ players: [mkPlayer(1, 0, { chargeRatio: 0.86 }), mkPlayer(2, 1)] }),
      [],
      { controlledPlayerId: 1 },
    );
    expect(over.charge.safeCap).toBe(SAFE_CHARGE_CAP_DEFAULT);
    expect(over.charge.ratio).toBe(0.86);
    expect(over.charge.isOvercharged).toBe(true);
    const viewOver = vm(over, 1);
    expect(viewOver.charge.overcharged).toBe(true);
    expect(viewOver.charge.label).toContain("Пережатие");

    const edge = buildHudFromSnapshot(
      mkSnapshot({ players: [mkPlayer(1, 0, { chargeRatio: 0.85 }), mkPlayer(2, 1)] }),
      [],
      { controlledPlayerId: 1 },
    );
    expect(edge.charge.isOvercharged).toBe(false);
    const viewEdge = vm(edge, 1);
    expect(viewEdge.charge.overcharged).toBe(false);
    // без controlledPlayerId — максимум по игрокам
    const auto = buildHudFromSnapshot(
      mkSnapshot({ players: [mkPlayer(1, 0, { chargeRatio: 0.2 }), mkPlayer(2, 1, { chargeRatio: 0.88 })] }),
      [],
    );
    expect(auto.charge.ratio).toBe(0.88);
    expect(auto.charge.isOvercharged).toBe(true);
    // пенальти: safeCap 0.90 → 0.90 не перезаряд, 0.91 — перезаряд
    const pen = mkSnapshot({ phase: "set_piece", players: [mkPlayer(1, 0, { chargeRatio: 0.9 })] });
    const penEvents: MatchEvent[] = [{ type: "set_piece", tick: 100, pos: v3(0, 0, 0), data: { kind: "penalty" } }];
    const penHud = buildHudFromSnapshot(pen, penEvents, { controlledPlayerId: 1 });
    expect(penHud.charge.safeCap).toBe(PENALTY_SAFE_CHARGE_CAP);
    expect(penHud.charge.isOvercharged).toBe(false);
    expect(penHud.setPieceSubstate).toBe("normal");
    const penOver = buildHudFromSnapshot(
      mkSnapshot({ phase: "set_piece", players: [mkPlayer(1, 0, { chargeRatio: 0.91 })] }),
      penEvents,
      { controlledPlayerId: 1 },
    );
    expect(penOver.charge.isOvercharged).toBe(true);
  });
});

describe("HudBridge: passTarget (F8)", () => {
  it("в pro — playerId null и kind none; в standard — playerId = ball.passTargetId", () => {
    const snapPro = mkSnapshot({ ball: mkBall({ passTargetId: 5 }), teamContext: ctx("pro") });
    const pro = buildHudFromSnapshot(snapPro, [], { teamId: 0 });
    expect(pro.passTarget.playerId).toBeUndefined();
    expect(pro.passTarget.kind).toBe("none");
    const viewPro = vm(pro);
    expect(viewPro.passTarget.visible).toBe(false);

    const snapStd = mkSnapshot({ ball: mkBall({ passTargetId: 5 }), teamContext: ctx("standard") });
    const std = buildHudFromSnapshot(snapStd, [], { teamId: 0 });
    expect(std.passTarget.playerId).toBe(5);
    expect(std.passTarget.kind).toBe("none");
    // маркер паса: с событием pass на цель → ground и виден в standard
    const passEvents: MatchEvent[] = [{ type: "pass", tick: 95, playerId: 5, pos: v3(0, 0, 0) }];
    const stdPass = buildHudFromSnapshot(snapStd, passEvents, { teamId: 0 });
    expect(stdPass.passTarget.kind).toBe("ground");
    const viewStd = vm(stdPass);
    expect(viewStd.passTarget.visible).toBe(true);
    expect(viewStd.passTarget.playerId).toBe(5);
    expect(viewStd.passTarget.label).toContain("#5");
  });
});

describe("HudBridge: баннер и пустой HUD", () => {
  it("eventBanner берёт последнее значимое событие в окне TTL; idleHudSnapshot → пустой ViewModel", () => {
    const events: MatchEvent[] = [
      { type: "goal", tick: 40, pos: v3(0, 0, 0), data: { teamId: 0, shotSpeed: 20, scorerId: 3 } },
      { type: "pass", tick: 99, pos: v3(0, 0, 0) },
    ];
    const hud = buildHudFromSnapshot(mkSnapshot({ tick: 100 }), events);
    expect(hud.eventBanner).not.toBeUndefined();
    expect(hud.eventBanner?.type).toBe("goal");
    expect(hud.eventBanner?.text).toBe("ГОЛ!");
    expect(hud.eventBanner?.tick).toBe(40);
    // за пределами TTL — баннер исчезает
    const stale = buildHudFromSnapshot(mkSnapshot({ tick: 100 + DEFAULT_BANNER_TTL_TICKS + 1 }), events);
    expect(stale.eventBanner).toBeUndefined();
    const view = vm(hud);
    expect(view.banner.visible).toBe(true);
    expect(view.banner.text).toBe("ГОЛ!");

    const idle = vm(idleHudSnapshot());
    expect(idle.scoreboard.clockText).toBe("00:00");
    expect(idle.stamina.visible).toBe(false);
    expect(idle.passTarget.visible).toBe(false);
    expect(idle.banner.visible).toBe(false);
    expect(idle.setPiece.visible).toBe(false);
  });

  it("R3.5: restart-индикатор — kind/team из снимка в hud.restart; без полей → null", () => {
    const withR = buildHudFromSnapshot(mkSnapshot({ restartKind: "free_kick", restartTeam: 1 }), []);
    expect(withR.restart).not.toBeNull();
    if (withR.restart !== null) {
      expect(withR.restart.kind).toBe("free_kick");
      expect(withR.restart.team).toBe(1);
    }
    const ko = buildHudFromSnapshot(mkSnapshot({ restartKind: "kickoff", restartTeam: 0 }), []);
    expect(ko.restart?.kind).toBe("kickoff");
    expect(ko.restart?.team).toBe(0);
    const without = buildHudFromSnapshot(mkSnapshot({}), []);
    expect(without.restart).toBeUndefined(); // LUA_NIL → undefined в Node (как eventBanner)
  });
});
