// tests/client.presentation.test.ts — W2-Client-1: SnapshotBuffer, LookAheadRig, JuiceController, PolygonScene.
import { describe, expect, it } from "vitest";
import {
  CONTRACT_VERSION,
  type BallSnap,
  type MatchEvent,
  type MatchSnapshot,
  type PlayerSnap,
  type Vec3,
} from "../shared/contracts";
import { SnapshotBuffer } from "../presentation/SnapshotBuffer";
import { computeFocus, LookAheadRig, DEFAULT_FOCUS_WEIGHTS, findOpenPartner } from "../presentation/LookAheadRig";
import { JuiceController, eventJNorm } from "../presentation/JuiceController";
import { PolygonScene, SAFE_CHARGE_CAP } from "../client/polygon/PolygonScene";
import designSystemJson from "../assets/design_system.json";
import type { DesignSystem, InterpolatedState } from "../presentation/types";

const design = designSystemJson as unknown as DesignSystem;
const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

function mkPlayer(id: number, teamId: 0 | 1, pos: Vec3, over: Partial<PlayerSnap> = {}): PlayerSnap {
  return {
    id,
    teamId,
    role: id === 0 || id === 3 ? "GK" : "MID",
    pos,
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

function mkBall(pos: Vec3, vel: Vec3 = v3(0, 0, 0), over: Partial<BallSnap> = {}): BallSnap {
  return {
    pos,
    vel,
    spin: v3(0, 0, 0),
    state: "free",
    ownerId: null,
    lastTouchTeamId: null,
    passTargetId: null,
    rehitLockTicks: 0,
    ...over,
  };
}

function mkSnapshot(tick: number, over: Partial<MatchSnapshot> = {}): MatchSnapshot {
  const players = over.players ?? [
    mkPlayer(1, 0, v3(0, 0, 0)),
    mkPlayer(2, 1, v3(2, 0, 0)),
  ];
  return {
    contractVersion: CONTRACT_VERSION,
    cfgHash: "x",
    tick,
    epoch: 0,
    teleportSeq: 0,
    teleported: false,
    phase: "in_play",
    half: 1,
    clock: { elapsedTicks: tick, inPlayTicks: tick, halfTimeTicks: 10800 },
    score: [0, 0],
    players,
    ball: over.ball ?? mkBall(v3(0, 0.11, 0)),
    teamContext: [
      { teamId: 0, controlPreset: "standard", formation: "3v3" },
      { teamId: 1, controlPreset: "standard", formation: "3v3" },
    ],
    cameraHint: { focusWeight: { ball: 0.6, velocity: 0.25, openPartner: 0.15 }, fovKickDeg: 0 },
    activeTactic: "balanced",
    ...over,
  };
}

function mkView(over: Partial<InterpolatedState> = {}): InterpolatedState {
  return {
    tickA: 0,
    tickB: 1,
    alpha: 0,
    players: [mkPlayer(1, 0, v3(0, 0, 0)), mkPlayer(2, 1, v3(2, 0, 0))],
    ball: mkBall(v3(0, 0.11, 0)),
    snap: false,
    phase: "in_play",
    ...over,
  };
}

describe("SnapshotBuffer", () => {
  it("интерполирует между снимками и не экстраполирует за latest", () => {
    const buf = new SnapshotBuffer();
    buf.push(mkSnapshot(10, { players: [mkPlayer(1, 0, v3(0, 0, 0))], ball: mkBall(v3(0, 0.11, 0)) }));
    buf.push(mkSnapshot(11, { players: [mkPlayer(1, 0, v3(1, 0, 0))], ball: mkBall(v3(2, 0.11, 0)) }));
    expect(buf.wasReset).toBe(false);
    expect(buf.previous?.tick).toBe(10);
    expect(buf.latest?.tick).toBe(11);
    // tick 10.5 → alpha 0.5 (renderTime = 10.5 * 1000/60)
    const mid = buf.sample((10.5 * 1000) / 60)!;
    expect(mid.alpha).toBeCloseTo(0.5, 6);
    expect(mid.players[0]!.pos.x).toBeCloseTo(0.5, 6);
    expect(mid.ball.pos.x).toBeCloseTo(1, 6);
    // экстраполяция запрещена
    const far = buf.sample(100000)!;
    expect(far.alpha).toBe(1);
    expect(far.players[0]!.pos.x).toBe(1);
    expect(far.ball.pos.x).toBe(2);
  });

  it("contractVersion mismatch → throw", () => {
    const buf = new SnapshotBuffer();
    expect(() => buf.push(mkSnapshot(1, { contractVersion: 999 as unknown as typeof CONTRACT_VERSION }))).toThrow(
      "contractVersion mismatch",
    );
    expect(buf.latest).toBeUndefined();
  });

  it("teleported → сброс буфера, sample даёт snap без lerp", () => {
    const buf = new SnapshotBuffer();
    buf.push(mkSnapshot(1, { players: [mkPlayer(1, 0, v3(0, 0, 0))] }));
    buf.push(mkSnapshot(2, { teleported: true, teleportSeq: 1, epoch: 1, players: [mkPlayer(1, 0, v3(25, 0, 0))] }));
    expect(buf.wasReset).toBe(true);
    expect(buf.previous).toBeUndefined();
    expect(buf.size).toBe(1);
    const s = buf.sample(2 * (1000 / 60))!;
    expect(s.snap).toBe(true);
    expect(s.alpha).toBe(1);
    expect(s.players[0]!.pos.x).toBe(25);
  });

  it("epoch/teleportSeq/игрок teleportSeq → сброс", () => {
    const buf = new SnapshotBuffer();
    buf.push(mkSnapshot(1));
    buf.push(mkSnapshot(2, { epoch: 2 }));
    expect(buf.wasReset).toBe(true);
    buf.push(mkSnapshot(3));
    buf.push(mkSnapshot(4, { teleportSeq: 3 }));
    expect(buf.wasReset).toBe(true);
    buf.push(mkSnapshot(5));
    buf.push(mkSnapshot(6, { players: [mkPlayer(1, 0, v3(0, 0, 0), { teleportSeq: 7 }), mkPlayer(2, 1, v3(2, 0, 0))] }));
    expect(buf.wasReset).toBe(true);
    const s = buf.sample(6 * (1000 / 60))!;
    expect(s.snap).toBe(true);
  });

  it("cfgHash сменился → сброс", () => {
    const buf = new SnapshotBuffer();
    buf.push(mkSnapshot(1));
    buf.push(mkSnapshot(2, { cfgHash: "y" }));
    expect(buf.wasReset).toBe(true);
    expect(buf.size).toBe(1);
  });

  it("held-ball привязан к владельцу", () => {
    const buf = new SnapshotBuffer();
    const p10 = mkPlayer(1, 0, v3(0, 0, 0));
    const p11 = mkPlayer(1, 0, v3(2, 0, 0));
    buf.push(
      mkSnapshot(10, {
        players: [p10],
        ball: mkBall(v3(0.3, 1.0, 0), v3(0, 0, 0), { state: "held", ownerId: 1 }),
      }),
    );
    buf.push(
      mkSnapshot(11, {
        players: [p11],
        ball: mkBall(v3(2.5, 1.1, 0), v3(0, 0, 0), { state: "held", ownerId: 1 }),
      }),
    );
    const mid = buf.sample((10.5 * 1000) / 60)!;
    expect(mid.alpha).toBeCloseTo(0.5, 6);
    // владелец интерп = x 1.0; offset из latest = 2.5 - 2 = 0.5 → ball.x = 1.5
    expect(mid.players[0]!.pos.x).toBeCloseTo(1, 6);
    expect(mid.ball.pos.x).toBeCloseTo(1.5, 6);
    expect(mid.ball.pos.y).toBeCloseTo(1.1, 6);
  });

  it("dead/set_piece → snap без экстраполяции", () => {
    const buf = new SnapshotBuffer();
    buf.push(mkSnapshot(10, { players: [mkPlayer(1, 0, v3(0, 0, 0))] }));
    buf.push(mkSnapshot(11, { phase: "dead", players: [mkPlayer(1, 0, v3(1, 0, 0))] }));
    const mid = buf.sample((10.5 * 1000) / 60)!;
    expect(mid.snap).toBe(true);
    expect(mid.players[0]!.pos.x).toBe(1);
  });

  it("новый игрок из latest; yaw кратчайшим углом; animState от latest", () => {
    const buf = new SnapshotBuffer();
    buf.push(
      mkSnapshot(10, {
        players: [mkPlayer(1, 0, v3(0, 0, 0), { yaw: 3.1, animState: "walk", animPhase: 0.2, teleportSeq: undefined })],
        ball: mkBall(v3(0, 0.11, 0)),
      }),
    );
    buf.push(
      mkSnapshot(11, {
        players: [
          mkPlayer(1, 0, v3(2, 0, 0), { yaw: -3.1, animState: "sprint", animPhase: 0.8 }),
          mkPlayer(9, 1, v3(5, 0, 0)),
        ],
        ball: mkBall(v3(0, 0.11, 0)),
      }),
    );
    const mid = buf.sample((10.5 * 1000) / 60)!;
    const p1 = mid.players.find((p) => p.id === 1)!;
    expect(p1.animState).toBe("sprint");
    expect(p1.animPhase).toBe(0.8);
    // кратчайший угол от 3.1 к -3.1 (Δ=+0.083 rad через π) → ~3.1416
    expect(Math.abs(p1.yaw)).toBeGreaterThan(3.1);
    const p9 = mid.players.find((p) => p.id === 9)!;
    expect(p9.pos.x).toBe(5);
  });
});

describe("LookAheadRig", () => {
  it("веса по умолчанию 0.60/0.25/0.15 и фокус = взвешенная сумма", () => {
    expect(DEFAULT_FOCUS_WEIGHTS).toEqual({ ball: 0.6, velocity: 0.25, openPartner: 0.15 });
    const players = [
      mkPlayer(1, 0, v3(0, 0, -10)), // владелец
      mkPlayer(2, 0, v3(5, 0, 0)), // партнёр: ближайший соперник далеко (20)
      mkPlayer(3, 0, v3(0, 0, 8)), // партнёр: ближайший соперник близко (2)
      mkPlayer(4, 1, v3(10, 0, 10)),
      mkPlayer(5, 1, v3(0, 0, 10)),
    ];
    const view = mkView({
      players,
      ball: mkBall(v3(0, 0.11, 0), v3(4, 0, 0), { ownerId: 1, lastTouchTeamId: 0 }),
    });
    const partner = findOpenPartner(view.players, view.ball);
    expect(partner).toEqual(v3(5, 0, 0)); // игрок 2 (дистанция до соперника 5, 11 vs 2)
    const f = computeFocus(view, 0.25);
    expect(f.weights).toEqual({ ball: 0.6, velocity: 0.25, openPartner: 0.15 });
    // ball=(0,.11,0), velPoint=(0+.25*4, .11, 0)=(1,.11,0), partner=(5,0,0)
    expect(f.velocityPoint.x).toBeCloseTo(1, 9);
    expect(f.target.x).toBeCloseTo(0.6 * 0 + 0.25 * 1 + 0.15 * 5, 9);
    expect(f.target.y).toBeCloseTo(0.6 * 0.11 + 0.25 * 0.11, 9);
    // hint переопределяет веса
    const f2 = computeFocus(view, 0.25, DEFAULT_FOCUS_WEIGHTS, {
      focusWeight: { ball: 1, velocity: 0, openPartner: 0 },
      fovKickDeg: 0,
    });
    expect(f2.target.x).toBeCloseTo(0, 9);
  });

  it("snap при телепорте (teleported/epoch), иначе экспоненциальное сглаживание", () => {
    const rig = new LookAheadRig();
    expect(rig.smoothingHz).toEqual({ posHz: 60, velHz: 25, partnerHz: 15 });
    const snap = mkSnapshot(0);
    const v1 = mkView({ ball: mkBall(v3(0, 0.11, 0)), players: [mkPlayer(1, 0, v3(0, 0, 0))] });
    const c1 = rig.update(v1, 1 / 60, snap);
    expect(c1.lookAt.x).toBeCloseTo(0, 9);
    // без телепорта — сглаживание: за один кадр не доходит до target
    const v2 = mkView({ ball: mkBall(v3(10, 0.11, 0)), players: [mkPlayer(1, 0, v3(10, 0, 0))] });
    const c2 = rig.update(v2, 1 / 60, mkSnapshot(1));
    expect(c2.lookAt.x).toBeGreaterThan(0);
    expect(c2.lookAt.x).toBeLessThan(10);
    // экспонента: каждая точка сглаживается со своей частотой (60/25/15), lookAt — 0.6/0.25/0.15
    // lookAt = 0.6*smBall(60Гц) + 0.25*smVelocity(25Гц) + 0.15*smPartner(15Гц); партнёр (соперник 2) неподвижен
    // lookAt = 0.6*smBall(60Гц) + 0.25*smVelocity(25Гц) + 0.15*smPartner(15Гц)
    const exp60 = 1 - Math.exp(-60 / 60);
    const exp25 = 1 - Math.exp(-25 / 60);
    const exp15 = 1 - Math.exp(-15 / 60);
    // c2: мяч (0.6*10*exp60) + velocity-точка (0.25*(10*exp25 + 10*exp60 - 10*exp25 - ... )) — точная сумма:
    // smVel = (0,10,0)*exp25 + (10,0,0)*k... факт: velocity-точка = ball + vel*lead = (10,..) → x-компонента сглаживается 25Гц.
    // c2: в v2 игроки [id1 team0 x=10, id2 team1 x=2], мяч без lastTouchTeamId/ownerId.
    // teamId не определён (lastTouchTeamId=null, ownerId=null) → findOpenPartner возвращает ball.pos=(10,0.11,0),
    // поэтому партнёрская точка тоже x=10 (а не соперник 2). Итог: 0.6*10*e60 + 0.25*10*e25 + 0.15*10*e15.
    expect(c2.lookAt.x).toBeCloseTo(0.6 * 10 * exp60 + 0.25 * 10 * exp25 + 0.15 * 10 * exp15, 6);
    // телепорт — мгновенно target (с velocity-точкой)
    const snapT = mkSnapshot(2, { teleported: true, epoch: 1, teleportSeq: 1 });
    const c3 = rig.update(v2, 1 / 60, snapT);
    expect(c3.lookAt.x).toBeCloseTo(10, 9);
    // view.snap (буфер сбросился) — тоже snap
    const v4 = mkView({ ball: mkBall(v3(20, 0.11, 0)), players: [mkPlayer(1, 0, v3(20, 0, 0))], snap: true });
    const c4 = rig.update(v4, 1 / 60);
    expect(c4.lookAt.x).toBeCloseTo(20, 9);
  });

  it("fovKick = maxDeg * chargeRatio² ≤ 6° и fov = base - kick", () => {
    const rig = new LookAheadRig();
    const at = (charge: number) => {
      rig.reset();
      const view = mkView({ players: [mkPlayer(1, 0, v3(0, 0, 0), { chargeRatio: charge })] });
      return rig.update(view, 1 / 60, mkSnapshot(0));
    };
    const c0 = at(0);
    expect(c0.fovKickDeg).toBeCloseTo(0, 9);
    expect(c0.fovDeg).toBeCloseTo(60, 9);
    expect(at(0.5).fovKickDeg).toBeCloseTo(6 * 0.25, 9);
    const c1 = at(1);
    expect(c1.fovKickDeg).toBeCloseTo(6, 9);
    expect(c1.fovKickDeg).toBeLessThanOrEqual(6 + 1e-9);
    expect(c1.fovDeg).toBeCloseTo(54, 9);
    expect(at(1.5).fovKickDeg).toBeLessThanOrEqual(6 + 1e-9);
  });
});

function ev<T extends MatchEvent["type"]>(type: T, data?: unknown): MatchEvent {
  const base = { type, tick: 1, pos: v3(0, 0, 0) };
  return (data === undefined ? base : { ...base, data }) as MatchEvent;
}

describe("JuiceController", () => {
  it("hitstop 40–90 мс, timeScale в пределах, без catch-up (после — сразу 1.0)", () => {
    const jc = new JuiceController();
    expect(jc.update(1 / 60).timeScale).toBe(1);

    // ball_kick с нулевым импульсом → minMs = 40
    jc.onEvent(ev("ball_kick", { impulse: v3(0, 0, 0), spin: v3(0, 0, 0), shotType: "normal", chargeRatio: 0, speed: 0 }));
    const o0 = jc.update(0.016);
    expect(o0.hitstopActive).toBe(true);
    expect(o0.timeScale).toBe(0);
    jc.reset();

    // ball_kick с J_ref = 10 → maxMs = 90
    jc.onEvent(ev("ball_kick", { impulse: v3(10, 0, 0), spin: v3(0, 0, 0), shotType: "power", chargeRatio: 0.9, speed: 20 }));
    let steps = 0;
    let scaleSeen: number[] = [];
    while (jc.update(0.001).hitstopActive && steps < 200) {
      scaleSeen.push(jc.update(0).timeScale);
      steps++;
    }
    // 90 мс шагами 1 мс → ~90 тиков, timeScale = 0 на всех
    expect(steps).toBeGreaterThanOrEqual(85);
    expect(steps).toBeLessThanOrEqual(92);
    expect(scaleSeen.every((s) => s === 0)).toBe(true);
    // после hitstop — сразу 1.0, никакого 1.15×
    const after = jc.update(0.016);
    expect(after.hitstopActive).toBe(false);
    expect(after.timeScale).toBe(1);
    expect(after.timeScale).not.toBeGreaterThan(1);

    // промежуточный импульс 5 Н·с → 65 мс
    jc.reset();
    jc.onEvent(ev("ball_kick", { impulse: v3(5, 0, 0), spin: v3(0, 0, 0), shotType: "normal", chargeRatio: 0.5, speed: 10 }));
    let ms = 0;
    while (jc.update(0.005).hitstopActive && ms < 500) ms += 5;
    expect(ms).toBeGreaterThanOrEqual(60);
    expect(ms).toBeLessThanOrEqual(70);
  });

  it("post_hit/tackle_hit/goal — нормировка и длительность в [40, 90]", () => {
    expect(eventJNorm(ev("post_hit", { speedBefore: 36, speedAfter: 10, normal: v3(0, 1, 0), pos: v3(0, 0, 0) }))).toBe(1);
    expect(eventJNorm(ev("post_hit", { speedBefore: 18, speedAfter: 5, normal: v3(0, 1, 0), pos: v3(0, 0, 0) }))).toBeCloseTo(0.5, 9);
    expect(eventJNorm(ev("goal", { teamId: 0, shotSpeed: 25, scorerId: 1 }))).toBe(1);
    expect(eventJNorm(ev("tackle_hit", { tacklerId: 1, clean: false }))).toBe(0.5);
    const jc = new JuiceController();
    jc.onEvent(ev("tackle_hit", { tacklerId: 1, clean: false }));
    const o = jc.update(0.01);
    expect(o.hitstopActive).toBe(true);
    expect(o.timeScale).toBe(0);
    expect(jc.traumaValue).toBeCloseTo(0.55 * 0.5, 9);
  });

  it("slowMo 0.35× 400–800 мс на goal, hitstop раньше slowMo", () => {
    const jc = new JuiceController();
    jc.onEvent(ev("goal", { teamId: 0, shotSpeed: 25, scorerId: 1 }));
    // hitstop и slowMo запушены в один момент (t=0) и тикают параллельно в реальном времени кадра.
    // hitstop (goal → J=1) = 90 мс; slowMo = 800 мс от события.
    let elapsed = 0;
    let hitMs = 0;
    let o = jc.update(0.005);
    elapsed += 5;
    expect(o.hitstopActive).toBe(true);
    expect(o.timeScale).toBe(0);
    while (o.hitstopActive && elapsed < 2000) {
      hitMs += 5;
      o = jc.update(0.005);
      elapsed += 5;
    }
    expect(hitMs).toBeGreaterThanOrEqual(85);
    expect(hitMs).toBeLessThanOrEqual(95);
    // hitstop истёк на кадре с elapsed=100; этот кадр ещё шёл с timeScale=0.
    // Следующий кадр: hitstop неактивен → slowMo 0.35.
    if (elapsed < 800) {
      o = jc.update(0.005);
      elapsed += 5;
      expect(o.slowMoActive).toBe(true);
      expect(o.timeScale).toBe(0.35);
    }
    // до 800 мс timeScale == 0.35
    while (elapsed < 790) {
      o = jc.update(0.005);
      elapsed += 5;
      expect(o.slowMoActive).toBe(true);
      expect(o.timeScale).toBe(0.35);
    }
    // при сумме >= 800 мс slowMo выключен, timeScale = 1
    while (elapsed < 805) {
      o = jc.update(0.005);
      elapsed += 5;
    }
    expect(o.slowMoActive).toBe(false);
    expect(o.timeScale).toBe(1);

    // penalty и knockdown — триггеры slowMo с minMs 400 (J=0 → 400 мс)
    for (const t of ["penalty", "knockdown"] as const) {
      jc.reset();
      jc.onEvent(ev(t));
      let ms = 0;
      let out = jc.update(0.005);
      ms += 5;
      expect(out.slowMoActive).toBe(true);
      expect(out.timeScale).toBe(0.35);
      while (out.slowMoActive && ms < 3000) {
        out = jc.update(0.005);
        ms += 5;
      }
      expect(ms).toBeGreaterThanOrEqual(400);
      expect(ms).toBeLessThanOrEqual(410);
    }
  });

  it("trauma: +k·J_norm, clamp [0,1], decay −1.8/с, амплитуда trauma²", () => {
    const jc = new JuiceController();
    jc.onEvent(ev("goal", { teamId: 0, shotSpeed: 25, scorerId: 1 }));
    // trauma = clamp(0 + k * J_norm, 0, 1) = 0.55 * 1 = 0.55 (канон: накопление, не clamp к 1)
    expect(jc.traumaValue).toBeCloseTo(0.55, 9);
    // повторные события накапливают trauma и клампятся к 1
    jc.onEvent(ev("goal", { teamId: 0, shotSpeed: 25, scorerId: 1 }));
    jc.onEvent(ev("goal", { teamId: 0, shotSpeed: 25, scorerId: 1 }));
    expect(jc.traumaValue).toBe(1);
    // шаг 0.05 с: hitstop активен (90 мс) → render time не идёт → decay 0
    const o1 = jc.update(0.05);
    expect(o1.trauma).toBeCloseTo(1, 9);
    // амплитуда trauma² = 1 → детерминированная тряска в пределах 0.25*sqrt(3)
    const mag = Math.sqrt(o1.shake.x ** 2 + o1.shake.y ** 2 + o1.shake.z ** 2);
    expect(mag).toBeLessThanOrEqual(0.25 * Math.sqrt(3) + 1e-9);
    const again = new JuiceController();
    again.onEvent(ev("goal", { teamId: 0, shotSpeed: 25, scorerId: 1 }));
    again.onEvent(ev("goal", { teamId: 0, shotSpeed: 25, scorerId: 1 }));
    again.onEvent(ev("goal", { teamId: 0, shotSpeed: 25, scorerId: 1 }));
    expect(again.update(0.05).shake).toEqual(o1.shake);
  });

  it("trauma decay −1.8/с в render time", () => {
    const jc = new JuiceController();
    jc.onEvent(ev("ball_kick", { impulse: v3(10, 0, 0), spin: v3(0, 0, 0), shotType: "power", chargeRatio: 0.9, speed: 20 }));
    expect(jc.traumaValue).toBeCloseTo(0.55, 9);
    // 1 шаг 0.05 с в hitstop (render time 0) → без decay
    jc.update(0.05);
    expect(jc.traumaValue).toBeCloseTo(0.55, 9);
    // ещё 0.05 с: на начало кадра hitstop ещё активен (осталось 40 мс) → в этом кадре timeScale=0, decay нет
    const oMid = jc.update(0.05);
    expect(oMid.trauma).toBeCloseTo(0.55, 9);
    // следующий кадр 0.05 с: hitstop истёк → timeScale=1, renderDt=0.05 → −0.09
    const o = jc.update(0.05);
    expect(o.hitstopActive).toBe(false);
    expect(o.timeScale).toBe(1);
    expect(o.trauma).toBeCloseTo(0.55 - 0.09, 6);
    // далее 0.1 с → −0.18
    const o2 = jc.update(0.1);
    expect(o2.trauma).toBeCloseTo(0.55 - 0.09 - 0.18, 6);
  });

  it("trail: порог 22 м/с и исключения dead/held", () => {
    const jc = new JuiceController();
    jc.onSnapshot(mkSnapshot(1, { ball: mkBall(v3(0, 0.11, 0), v3(22, 0, 0), { state: "in_flight_shot" }) }));
    expect(jc.update(1 / 60).trailActive).toBe(false);
    jc.onSnapshot(mkSnapshot(2, { ball: mkBall(v3(0, 0.11, 0), v3(22.01, 0, 0), { state: "in_flight_shot" }) }));
    expect(jc.update(1 / 60).trailActive).toBe(true);
    jc.onSnapshot(mkSnapshot(3, { ball: mkBall(v3(0, 0.11, 0), v3(30, 0, 0), { state: "dead" }) }));
    expect(jc.update(1 / 60).trailActive).toBe(false);
    jc.onSnapshot(mkSnapshot(4, { ball: mkBall(v3(0, 0.11, 0), v3(30, 0, 0), { state: "held", ownerId: 1 }) }));
    expect(jc.update(1 / 60).trailActive).toBe(false);
    jc.onSnapshot(mkSnapshot(5, { ball: mkBall(v3(0, 0.11, 0), v3(30, 0, 0), { state: "goal" }) }));
    expect(jc.update(1 / 60).trailActive).toBe(true);
  });

  it("squash 0.10–0.28 и линейный decay за 80 мс", () => {
    const jc = new JuiceController();
    jc.onEvent(ev("ball_kick", { impulse: v3(10, 0, 0), spin: v3(0, 0, 0), shotType: "power", chargeRatio: 0.9, speed: 20 }));
    // первый кадр 10 мс: squash уже с decay за 10 мс от момента kick
    expect(jc.update(0.01).squash).toBeCloseTo(0.28 * (1 - 10 / 80), 6);
    // ещё 30 мс → 40 мс от начала
    expect(jc.update(0.03).squash).toBeCloseTo(0.28 * (1 - 40 / 80), 6);
    // 80 мс → 0
    expect(jc.update(0.04).squash).toBe(0);
    expect(jc.update(0.05).squash).toBe(0);
    // J = 0 → min = 0.10
    jc.reset();
    jc.onEvent(ev("ball_kick", { impulse: v3(0, 0, 0), spin: v3(0, 0, 0), shotType: "normal", chargeRatio: 0, speed: 0 }));
    expect(jc.update(0.001).squash).toBeCloseTo(0.1 * (1 - 1 / 80), 3);
    expect(jc.update(0.039).squash).toBeCloseTo(0.1 * (1 - 40 / 80), 3);
    expect(jc.update(0.05).squash).toBe(0);
  });

  it("tick снимка не меняется (I2): события/update не трогают MatchSnapshot", () => {
    const jc = new JuiceController();
    const snap = mkSnapshot(123);
    const before = { tick: snap.tick, hash: JSON.stringify(snap) };
    jc.onSnapshot(snap);
    jc.onEvent(ev("goal", { teamId: 0, shotSpeed: 25, scorerId: 1 }));
    jc.onEvent(ev("ball_kick", { impulse: v3(10, 0, 0), spin: v3(0, 0, 0), shotType: "power", chargeRatio: 1, speed: 30 }));
    for (let i = 0; i < 30; i++) jc.update(0.016);
    expect(snap.tick).toBe(before.tick);
    expect(JSON.stringify(snap)).toBe(before.hash);
    expect(jc.lastTick).toBe(123);
  });

  it("fovKickDeg ≤ 6° при chargeRatio ≤ 1", () => {
    const jc = new JuiceController();
    jc.onSnapshot(mkSnapshot(1, { players: [mkPlayer(1, 0, v3(0, 0, 0), { chargeRatio: 1 })] }));
    let o = jc.update(0.016);
    for (let i = 0; i < 200; i++) o = jc.update(0.016);
    expect(o.fovKickDeg).toBeCloseTo(6, 3);
    expect(o.fovKickDeg).toBeLessThanOrEqual(6 + 1e-9);
  });
});

describe("PolygonScene smoke", () => {
  function stubCtx() {
    const calls: Record<string, number> = {};
    const log = (name: string) => (..._args: unknown[]) => {
      calls[name] = (calls[name] ?? 0) + 1;
    };
    const ctx: Record<string, unknown> = {
      canvas: { width: 800, height: 600 },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      font: "",
      textAlign: "left",
      textBaseline: "alphabetic",
      globalAlpha: 1,
      beginPath: log("beginPath"),
      closePath: log("closePath"),
      moveTo: log("moveTo"),
      lineTo: log("lineTo"),
      arc: log("arc"),
      ellipse: log("ellipse"),
      rect: log("rect"),
      fill: log("fill"),
      stroke: log("stroke"),
      fillRect: log("fillRect"),
      strokeRect: log("strokeRect"),
      save: log("save"),
      restore: log("restore"),
      translate: log("translate"),
      rotate: log("rotate"),
      scale: log("scale"),
      fillText: log("fillText"),
      setLineDash: log("setLineDash"),
    };
    return { ctx, calls };
  }

  it("создание с stub-canvas, updateView/resize/dispose не падают и рисуют", () => {
    const { ctx, calls } = stubCtx();
    const canvas = { width: 800, height: 600, getContext: (id: string) => (id === "2d" ? ctx : null) };
    const scene = new PolygonScene({
      canvas,
      fieldHalfX: 30,
      fieldHalfZ: 20,
      goalHalfWidth: 2.5,
      goalHeight: 2,
      design,
    });
    const view = mkView({
      players: [
        mkPlayer(1, 0, v3(0, 0, 0), { chargeRatio: 0.2 }),
        mkPlayer(2, 1, v3(2, 0, 0), { chargeRatio: 0.9, animState: "gk_dive_low", role: "GK", flags: { ...mkPlayer(2, 1, v3(2, 0, 0)).flags, charging: true } }),
        mkPlayer(3, 1, v3(3, 0, 4), { animState: "tackle_slide" }),
        mkPlayer(4, 0, v3(4, 0, -4), { animState: "kick_follow" }),
      ],
      ball: mkBall(v3(1, 0.11, 0), v3(30, 0, 0), { state: "in_flight_shot" }),
    });
    const camera = { pos: v3(-20, 12, 0), lookAt: v3(0, 1, 0), fovDeg: 60, fovKickDeg: 0 };
    expect(() => scene.updateView(view, camera)).not.toThrow();
    expect(calls["fillRect"] ?? 0).toBeGreaterThan(0);
    expect(calls["fillText"] ?? 0).toBeGreaterThanOrEqual(4);
    expect(calls["ellipse"] ?? 0).toBeGreaterThanOrEqual(8);
    expect(calls["lineTo"] ?? 0).toBeGreaterThan(0);
    // шкала заряда overcharge: цвет palette.overcharge встречается в stroke/fill
    const styles: string[] = [];
    const origFillRect = ctx["fillRect"] as (...a: unknown[]) => void;
    ctx["fillRect"] = (...a: unknown[]) => {
      styles.push(String(ctx["fillStyle"]));
      origFillRect(...a);
    };
    scene.updateView(view, camera);
    expect(styles).toContain(design.palette.overcharge);
    ctx["fillRect"] = origFillRect;

    // resize и повторная отрисовка
    scene.resize(640, 480);
    expect(scene.size).toEqual({ width: 640, height: 480 });
    expect(canvas.width).toBe(640);
    expect(() => scene.updateView(view, camera)).not.toThrow();
    // dispose: дальше no-op без ошибок
    scene.dispose();
    expect(() => scene.updateView({ ...view, players: [] }, camera)).not.toThrow();
    // SAFE_CHARGE_CAP из config/player.json = 0.85
    expect(SAFE_CHARGE_CAP).toBe(0.85);
  });

  it("устойчив к getContext() = null (SSR/тестовая среда)", () => {
    const canvas = { width: 320, height: 240, getContext: (_id: string) => null };
    const scene = new PolygonScene({ canvas, fieldHalfX: 30, fieldHalfZ: 20, goalHalfWidth: 2.5, goalHeight: 2, design });
    expect(() => scene.updateView(mkView(), { pos: v3(-20, 12, 0), lookAt: v3(0, 1, 0), fovDeg: 60, fovKickDeg: 0 })).not.toThrow();
    scene.dispose();
  });
});
