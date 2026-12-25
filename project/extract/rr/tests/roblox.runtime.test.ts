// tests/roblox.runtime.test.ts — сценарные тесты чистой логики Roblox Arcade:
// 1.1 ввод (30 Гц, edge-события, rate-limit, wrap-seq), 1.2 рематч/новый сид,
// 1.3/1.11 слоты/выбор команды/наблюдатели, 1.9 5v5 (12 слотов), режим C (авто-рестарт).
import { describe, expect, it } from "vitest";
import { parseConfigBundle, secToTicks } from "../core/config/ConfigLoader";
import type { ImmutableConfig } from "../core/config/types";
import { ActionResolver, type ResolveState } from "../core/input/ActionResolver";
import { defaultConfigDir, loadConfigBundleFromDisk } from "../tools/loadConfigBundle";
import type { InputFrame } from "../shared/contracts";
import { ArcadeRuntime } from "../roblox/shared/ArcadeRuntime";
import { ArcadeSession } from "../roblox/shared/ArcadeSession";
import {
  InputEdgeLatch,
  ServerInputQueue,
  advanceSendClock,
} from "../roblox/shared/ArcadeInputQueue";
import {
  ARCADE_FORMAT_3V3,
  ARCADE_FORMAT_5V5,
  geometryForFormat,
  nextMatchSeed,
  resolveArcadeFormat,
} from "../roblox/shared/ArcadeFormats";
import {
  ARCADE_INPUT_SEND_HZ,
  ARCADE_RESYNC_COOLDOWN_SEC,
  ARCADE_TICK_HZ,
  U32_MOD,
  nextU32Seq,
} from "../roblox/shared/init.shared";
import type { ClientInputPacket } from "../roblox/shared/ArcadeProtocol";

function loadCfg(): ImmutableConfig {
  const bundle = loadConfigBundleFromDisk(defaultConfigDir());
  const parsed = parseConfigBundle(bundle as never);
  return parsed.cfg;
}

const CFG = loadCfg();

const DT = 1 / 60;

function bit(letter: string): number {
  const c = letter.toUpperCase().charCodeAt(0);
  return 1 << ((c - 65) & 31);
}

const BIT_S = bit("S");
const BIT_D = bit("D");

const WB: ResolveState = {
  context: "with_ball",
  substate: "normal",
  ballState: "free",
  ballSpeedMps: 0,
  ownHalf: false,
  nearOpponent: false,
  role: "MID",
};

function makePacket(seq: number, buttons = 0, modifiers = 0, dpad = 0, x = 0, z = 100): ClientInputPacket {
  return { tick: 0, move: { x, z }, buttons, modifiers, dpad, seq };
}

interface ClientServerResult {
  sends: number;
  actions: number;
  latencies: number[];
  rejected: number;
  dropped: number;
}

/**
 * Прогон связки клиент 60 Гц (InputEdgeLatch + advanceSendClock 30 Гц) →
 * ServerInputQueue (1 pop на тик 60 Гц) → ActionResolver.
 */
function runClientServer(
  cfg: ImmutableConfig,
  totalTicks: number,
  pressTicks: Record<number, number>,
  state: ResolveState,
  holdMove = false,
): ClientServerResult & { actionTypes: string[] } {
  const queue = new ServerInputQueue({ maxQueued: 8 });
  const latch = new InputEdgeLatch();
  const resolver = new ActionResolver(cfg);
  let accum = 0;
  let seq = 1;
  let sends = 0;
  let rejected = 0;
  let serverTick = 0;
  let actions = 0;
  const latencies: number[] = [];
  const pendingPressTicks: number[] = [];
  const encodedPressTicks: number[] = [];
  const actionTypes: string[] = [];
  let lastMoveZ = 100;
  let lastButtons = 0;
  let lastModifiers = 0;
  let lastDpad = 0;
  const recordedActions: { type: string; tick: number }[] = [];

  for (let t = 0; t < totalTicks; t++) {
    const pressedBit = pressTicks[t] !== undefined ? pressTicks[t] : 0;
    if (pressedBit !== 0) encodedPressTicks.push(t);
    latch.observe(pressedBit, 0, 0);
    if (!holdMove) {
      // Движение всегда вперёд (для pass.ground нужна направленность).
      lastMoveZ = 100;
    }
    const clk = advanceSendClock(accum, DT, ARCADE_INPUT_SEND_HZ);
    accum = clk.accum;
    for (let k = 0; k < clk.count; k++) {
      const edge = latch.take();
      const packet = makePacket(seq, edge.buttons, edge.modifiers, edge.dpad, 0, lastMoveZ);
      seq += 1;
      sends += 1;
      if (edge.buttons !== 0) {
        const pressTick = encodedPressTicks.shift();
        if (pressTick !== undefined) pendingPressTicks.push(pressTick);
      }
      const accepted = queue.accept(packet, t);
      if (accepted !== "accepted") rejected += 1;
      lastButtons = edge.buttons;
      lastModifiers = edge.modifiers;
      lastDpad = edge.dpad;
    }
    serverTick += 1;
    const popped = queue.pop();
    let frame: InputFrame;
    if (popped !== undefined) {
      frame = {
        tick: serverTick,
        playerId: 7,
        move: { x: popped.move.x, z: popped.move.z },
        buttons: popped.buttons,
        modifiers: popped.modifiers,
        dpad: popped.dpad,
        seq: popped.seq,
      };
    } else {
      frame = {
        tick: serverTick,
        playerId: 7,
        move: { x: 0, z: lastMoveZ },
        buttons: 0,
        modifiers: 0,
        dpad: 0,
        seq: queue.lastSeq,
      };
    }
    void lastButtons;
    void lastModifiers;
    void lastDpad;
    const cmds = resolver.resolve(frame, state);
    for (let i = 0; i < cmds.length; i++) {
      const type = cmds[i].type;
      recordedActions.push({ type, tick: serverTick });
      if (type === "pass.ground" || type === "shot.normal" || type === "shot.timed" || type === "drib.sprint") {
        actionTypes.push(type);
      }
      if (type === "pass.ground") {
        actions += 1;
        const pressTick = pendingPressTicks.shift();
        if (pressTick !== undefined) latencies.push(t - pressTick);
      }
    }
  }
  return {
    sends,
    actions,
    latencies,
    rejected,
    dropped: queue.overflowDropped + queue.rateDropped + queue.staleDropped + queue.invalidDropped,
    actionTypes,
  };
}

function p95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const idx = Math.ceil(sorted.length * 0.95) - 1;
  return sorted[idx < 0 ? 0 : idx];
}

describe("1.1 Ввод: 30 Гц cadence, edge-события, rate-limit, seq wrap", () => {
  it("60 с при 30 Гц: 1800 отправок, 0 потерянных нажатий, p95 ≤ 9 тиков (150 мс)", () => {
    const pressTicks: Record<number, number> = {};
    const totalTicks = 60 * 60;
    let expectedPresses = 0;
    for (let t = 20; t < totalTicks; t += 30) {
      pressTicks[t] = BIT_S;
      expectedPresses += 1;
    }
    const res = runClientServer(CFG, totalTicks, pressTicks, WB);
    expect(expectedPresses).toBe(120);
    expect(res.sends).toBe(1800);
    expect(res.rejected).toBe(0);
    expect(res.dropped).toBe(0);
    // 0 потерянных нажатий: каждое нажатие S дало ровно один pass.ground.
    expect(res.actions).toBe(expectedPresses);
    expect(res.latencies.length).toBe(expectedPresses);
    expect(p95(res.latencies)).toBeLessThanOrEqual(9);
  });

  it("двойной тап D (D:x2) не теряется через 30 Гц latch/очередь → shot.timed", () => {
    // Два отдельных нажатия D с разрывом 4 тика (в окне 0.25 с = 15 тиков).
    const res = runClientServer(CFG, 20, { 1: BIT_D, 5: BIT_D }, WB);
    expect(res.actionTypes).toContain("shot.normal");
    expect(res.actionTypes).toContain("shot.timed");
    expect(res.dropped).toBe(0);
  });

  it("InputEdgeLatch: два нажатия одного бита в одном 30 Гц окне не склеиваются (счётчик)", () => {
    const latch = new InputEdgeLatch();
    // Два раздельных тапа D до одного take() (окно 33 мс): 0→1, 1→0, 0→1.
    latch.observe(BIT_D, 0, 0);
    latch.observe(0, 0, 0);
    latch.observe(BIT_D, 0, 0);
    expect(latch.hasPending()).toBe(true);
    expect(latch.take().buttons).toBe(BIT_D);
    expect(latch.take().buttons).toBe(BIT_D);
    expect(latch.take().buttons).toBe(0);
    expect(latch.hasPending()).toBe(false);

    // Удержание (level без фронта 0→1) не повторяет action.
    latch.observe(0, 0, 0);
    latch.observe(BIT_D, 0, 0);
    expect(latch.take().buttons).toBe(BIT_D);
    latch.observe(BIT_D, 0, 0);
    expect(latch.take().buttons).toBe(0);
    latch.observe(0, 0, 0);
    latch.observe(BIT_D, 0, 0);
    expect(latch.take().buttons).toBe(BIT_D);

    // reset() очищает и счётчики, и prev-маску.
    latch.observe(BIT_S, 0, 0);
    latch.reset();
    expect(latch.take().buttons).toBe(0);
    latch.observe(BIT_S, 0, 0);
    expect(latch.take().buttons).toBe(BIT_S);
  });

  it("rate-limit: 8 пакетов / 0.2 с (12 тиков), невалидный не тратит квоту", () => {
    const q = new ServerInputQueue({ maxQueued: 16 });
    for (let seq = 1; seq <= 8; seq++) {
      expect(q.accept(makePacket(seq), 100)).toBe("accepted");
    }
    expect(q.accept(makePacket(9), 100)).toBe("rate_limited");
    expect(q.rateDropped).toBe(1);
    // Через 11 тиков окно ещё не истекло.
    expect(q.accept(makePacket(10), 111)).toBe("rate_limited");
    // Через 12 тиков — новое окно.
    expect(q.accept(makePacket(11), 112)).toBe("accepted");

    // Невалидный seq не расходует квоту и не сдвигает окно.
    const q2 = new ServerInputQueue({ maxQueued: 16 });
    expect(q2.accept({ tick: 0, move: { x: 0, z: 0 }, buttons: 0, modifiers: 0, dpad: 0, seq: -1 }, 50)).toBe("invalid");
    for (let seq = 1; seq <= 8; seq++) {
      expect(q2.accept(makePacket(seq), 50)).toBe("accepted");
    }
    expect(q2.invalidDropped).toBe(1);
    expect(q2.rateDropped).toBe(0);
  });

  it("переполнение очереди: дропается самый старый не-edge пакет, edge-нажатия сохраняются", () => {
    const q = new ServerInputQueue({ maxQueued: 4, rateMax: 100 });
    for (let seq = 1; seq <= 4; seq++) q.accept(makePacket(seq), 0);
    expect(q.accept(makePacket(5, BIT_S), 0)).toBe("accepted");
    expect(q.accept(makePacket(6, BIT_D), 0)).toBe("accepted");
    const items = q.pending();
    expect(items.length).toBe(4);
    expect(items.some((p) => p.buttons === BIT_S)).toBe(true);
    expect(items.some((p) => p.buttons === BIT_D)).toBe(true);
    expect(q.overflowDropped).toBe(2);
    // Первыми дропнуты движения seq1 и seq2.
    expect(items.some((p) => p.seq === 1)).toBe(false);
    expect(items.some((p) => p.seq === 2)).toBe(false);
  });

  it("seq u32 wrap-safe: переход через 2^32 принимается, старые/дубли отбрасываются", () => {
    const q = new ServerInputQueue({ maxQueued: 8, initialSeq: U32_MOD - 2 });
    expect(q.accept(makePacket(U32_MOD - 1), 0)).toBe("accepted");
    expect(q.accept(makePacket(0), 0)).toBe("accepted");
    expect(q.accept(makePacket(1), 0)).toBe("accepted");
    expect(q.accept(makePacket(1), 0)).toBe("stale");
    expect(q.accept(makePacket(U32_MOD - 1), 0)).toBe("stale");
    expect(q.accept(makePacket(0), 0)).toBe("stale");
    expect(q.staleDropped).toBe(3);
    expect(q.pending().map((p) => p.seq)).toEqual([U32_MOD - 1, 0, 1]);
  });
});

describe("1.2 Рематч-жизненный цикл: 10/10, новый сид, полный сброс", () => {
  it("режим A: 10 рематчей подряд, все сиды уникальны, матч каждый раз доходит до full_time", () => {
    const rt = new ArcadeRuntime(CFG, {
      mode: "A",
      seed: 1000,
      countdownTicks: 1,
      halfTimeTicks: 12,
      halfTimeBreakTicks: 1,
    });
    const join = rt.join(1);
    expect(join).toBeDefined();
    expect(join?.slotId).toBe(1);
    const seeds: number[] = [rt.currentSeed()];

    for (let m = 0; m < 10; m++) {
      let reached = false;
      for (let i = 0; i < 1000; i++) {
        rt.tick();
        if (rt.getState().phase === "full_time") {
          reached = true;
          break;
        }
      }
      expect(reached).toBe(true);
      const beforeSeed = rt.currentSeed();
      const beforeTick = rt.getState().tick;
      expect(beforeTick).toBeGreaterThan(0);

      expect(rt.requestRematch(1)).toBe(true);
      expect(rt.currentSeed()).not.toBe(beforeSeed);
      expect(rt.currentSeed()).toBe(nextMatchSeed(beforeSeed));
      seeds.push(rt.currentSeed());

      // Полный сброс: новый state/MatchSim, слоты и сессия пересобраны, сид новый.
      expect(rt.getState().tick).toBe(0);
      expect(rt.getState().phase).toBe("kickoff");
      const slotIdx = rt.getSession().findSlotByUserId(1);
      expect(slotIdx).toBeDefined();
      expect(rt.getSession().slotAt(slotIdx ?? -1)?.id).toBe(1);
      // Во время нового матча рематч недоступен.
      expect(rt.requestRematch(1)).toBe(false);
    }
    expect(seeds.length).toBe(11);
    expect(new Set(seeds).size).toBe(11);
  });

  it("режим C: после full_time авто-рестарт с новым сидом (3v3 и 5v5)", () => {
    const formats = ["3v3", "5v5"] as const;
    for (const fmt of formats) {
      const expectedPlayers = fmt === "5v5" ? 12 : 8;
      const expectedHalfX = fmt === "5v5" ? 37.5 : 30;
      const rt = new ArcadeRuntime(CFG, {
        mode: "C",
        formatId: fmt,
        seed: 77,
        halfTimeTicks: 6,
        halfTimeBreakTicks: 2,
        rematchDelayTicks: 4,
      });
      expect(rt.getSession().isIdle()).toBe(false);
      expect(rt.getSession().started).toBe(true);
      expect(rt.getSession().humanCount()).toBe(0);
      const oldSeed = rt.currentSeed();

      let reached = false;
      let sawGeometry = false;
      let sawPlayers = false;
      for (let i = 0; i < 1000; i++) {
        const res = rt.tick();
        for (let b = 0; b < res.broadcasts.length; b++) {
          const snap = res.broadcasts[b].snapshot;
          if (snap.players.length === expectedPlayers) sawPlayers = true;
          if (snap.geometry !== undefined && snap.geometry.halfX === expectedHalfX) sawGeometry = true;
        }
        if (rt.getState().phase === "full_time") {
          reached = true;
          break;
        }
      }
      expect(reached).toBe(true);
      expect(sawPlayers).toBe(true);
      expect(sawGeometry).toBe(true);

      let rematchResult: ReturnType<ArcadeRuntime["tick"]> | undefined;
      for (let i = 0; i < 50; i++) {
        const res = rt.tick();
        if (res.rematchRequested) {
          rematchResult = res;
          break;
        }
      }
      expect(rematchResult).toBeDefined();
      expect(rt.currentSeed()).not.toBe(oldSeed);
      expect(rt.currentSeed()).toBe(nextMatchSeed(oldSeed));
      expect(rt.getState().phase).toBe("kickoff");
      expect(rt.getState().tick).toBe(0);
      expect(rt.getSession().isIdle()).toBe(false);
      const fullSnap = rematchResult?.broadcasts[0]?.snapshot;
      expect(fullSnap).toBeDefined();
      expect(fullSnap?.full).toBe(true);
      expect(fullSnap?.botSeed).toBe(rt.currentSeed());
      expect(fullSnap?.players.length).toBe(expectedPlayers);
      expect(fullSnap?.geometry?.halfX).toBe(expectedHalfX);
    }
  });
});

describe("1.3 / 1.11 Слоты: выбор команды, автобаланс, режим A — 1 человек + наблюдатели", () => {
  it("явный выбор команды (preferredTeam) и fallback при заполненной команде", () => {
    const s = new ArcadeSession({
      slotIds: ARCADE_FORMAT_3V3.slotIds,
      slotTeams: ARCADE_FORMAT_3V3.slotTeams,
      graceTicks: 1800,
      countdownTicks: 180,
      matchSlots: 8,
    });
    const p1 = s.addPlayer(1, 1);
    expect(p1?.teamId).toBe(1);
    expect(p1?.slotId).toBe(101);
    const p2 = s.addPlayer(2, 0);
    expect(p2?.teamId).toBe(0);
    expect(p2?.slotId).toBe(1);
    const p3 = s.addPlayer(3, 1);
    expect(p3?.teamId).toBe(1);
    expect(p3?.slotId).toBe(102);

    // Команда 1 заполнена (4 слота) → 5-й с явным pref=1 уходит в команду 0.
    expect(s.addPlayer(4, 1)?.teamId).toBe(1);
    expect(s.addPlayer(5, 1)?.teamId).toBe(1);
    const overflow = s.addPlayer(6, 1);
    expect(overflow).toBeDefined();
    expect(overflow?.teamId).toBe(0);
    expect([1, 2, 101, 102, 103, 104]).toContain(overflow?.slotId);
  });

  it("автобаланс: 8 игроков 3v3 → 4/4, все слоты уникальны", () => {
    const s = new ArcadeSession({
      slotIds: ARCADE_FORMAT_3V3.slotIds,
      slotTeams: ARCADE_FORMAT_3V3.slotTeams,
      graceTicks: 1800,
      countdownTicks: 180,
      matchSlots: 8,
    });
    const slots: number[] = [];
    const teams: number[] = [];
    for (let i = 1; i <= 8; i++) {
      const r = s.addPlayer(100 + i);
      expect(r).toBeDefined();
      slots.push(r?.slotId ?? -1);
      teams.push(r?.teamId ?? -1);
    }
    expect(new Set(slots).size).toBe(8);
    expect(teams.filter((t) => t === 0).length).toBe(4);
    expect(teams.filter((t) => t === 1).length).toBe(4);
    expect(s.humanCount()).toBe(8);
  });

  it("режим A: только первый живой игрок получает слот команды 0, остальные — наблюдатели", () => {
    const rt = new ArcadeRuntime(CFG, { mode: "A", seed: 9, countdownTicks: 1 });
    const first = rt.join(1);
    expect(first).toBeDefined();
    expect(first?.slotId).toBe(1);
    expect(first?.teamId).toBe(0);
    // Второй и третий клиенты — только наблюдатели, даже с явным предпочтением команды.
    expect(rt.join(2)).toBeUndefined();
    expect(rt.join(3, 0)).toBeUndefined();
    expect(rt.getSession().humanCount()).toBe(1);
    expect(rt.getSession().findSlotByUserId(2)).toBeUndefined();
    expect(rt.getSession().isHumanSlot(1)).toBe(true);
    expect(rt.getSession().isHumanSlot(2)).toBe(false);

    const res = rt.tick();
    const directUsers = res.directs.map((d) => d.userId);
    expect(directUsers).toContain(1);
    expect(directUsers).toContain(2);
    expect(directUsers).toContain(3);
    const observerSnap = res.directs.find((d) => d.userId === 2)?.snapshot;
    expect(observerSnap?.full).toBe(true);
    expect(observerSnap?.players.length).toBe(8);
    expect(observerSnap?.geometry?.halfX).toBe(30);
    expect(observerSnap?.players.find((p) => p.id === 1)?.teamId).toBe(0);

    // Ввод наблюдателя игнорируется; ввод единственного живого игрока принимается.
    expect(rt.handleInput(2, makePacket(1))).toBe("ignored");
    expect(rt.handleInput(3, makePacket(1))).toBe("ignored");
    expect(rt.handleInput(1, makePacket(1))).toBe("accepted");
  });

  it("режим A: все живые игроки вышли → idle (симуляция ждёт), возврат в grace возобновляет", () => {
    const rt = new ArcadeRuntime(CFG, {
      mode: "A",
      seed: 3,
      countdownTicks: 1,
      halfTimeTicks: 30,
      halfTimeBreakTicks: 1,
    });
    rt.join(1);
    rt.tick();
    expect(rt.getState().tick).toBe(1);
    expect(rt.leave(1)).toBeDefined();
    expect(rt.getSession().isIdle()).toBe(true);
    const frozen = rt.getState().tick;
    const idleRes = rt.tick();
    expect(idleRes.broadcasts.length).toBe(0);
    expect(rt.getState().tick).toBe(frozen);

    const back = rt.join(1);
    expect(back).toBeDefined();
    expect(back?.returnedFromGrace).toBe(true);
    expect(back?.slotId).toBe(1);
    expect(rt.getSession().isIdle()).toBe(false);
  });
});

describe("1.9 / 1.10 5v5 (12 слотов) и геометрия поля; режим C наблюдатель; выбор режима", () => {
  it("форматы и геометрия: 3v3 (8 слотов, 30×20) и 5v5 (12 слотов, 37.5×24)", () => {
    expect(ARCADE_FORMAT_3V3.slotIds).toEqual([1, 2, 3, 4, 101, 102, 103, 104]);
    expect(ARCADE_FORMAT_3V3.slotIds.length).toBe(8);
    expect(ARCADE_FORMAT_5V5.slotIds).toEqual([1, 2, 3, 4, 5, 6, 101, 102, 103, 104, 105, 106]);
    expect(ARCADE_FORMAT_5V5.slotIds.length).toBe(12);
    expect(resolveArcadeFormat("5v5").matchSlots).toBe(12);
    expect(resolveArcadeFormat(undefined).id).toBe("3v3");

    const g3 = geometryForFormat(CFG, "3v3");
    expect(g3.formatId).toBe("3v3");
    expect(g3.halfX).toBe(30);
    expect(g3.halfZ).toBe(20);
    expect(g3.goalLineX).toBe(30);
    expect(g3.goalHalfWidth).toBe(2.5);
    expect(g3.goalHeight).toBe(2);

    const g5 = geometryForFormat(CFG, "5v5");
    expect(g5.formatId).toBe("5v5");
    expect(g5.halfX).toBe(37.5);
    expect(g5.halfZ).toBe(24);
    expect(g5.goalLineX).toBe(37.5);
    expect(g5.goalHalfWidth).toBe(2.5);
    expect(g5.goalHeight).toBe(2);

    expect(geometryForFormat(CFG, "5v5").halfX).toBeGreaterThan(g3.halfX);
  });

  it("5v5 автобаланс на 12 слотов: 6/6, полный набор id 1..6 / 101..106", () => {
    const s = new ArcadeSession({
      slotIds: ARCADE_FORMAT_5V5.slotIds,
      slotTeams: ARCADE_FORMAT_5V5.slotTeams,
      graceTicks: 1800,
      countdownTicks: 180,
      matchSlots: 12,
    });
    const slots: number[] = [];
    const teams: number[] = [];
    for (let i = 0; i < 12; i++) {
      const r = s.addPlayer(500 + i);
      expect(r).toBeDefined();
      slots.push(r?.slotId ?? -1);
      teams.push(r?.teamId ?? -1);
    }
    expect(slots.slice().sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 101, 102, 103, 104, 105, 106]);
    expect(teams.filter((t) => t === 0).length).toBe(6);
    expect(teams.filter((t) => t === 1).length).toBe(6);
    expect(s.humanCount()).toBe(12);
  });

  it("5v5 полный матч режима C: 12 акторов, геометрия 5v5 в снапшоте, авто-рестарт", () => {
    const rt = new ArcadeRuntime(CFG, {
      mode: "C",
      formatId: "5v5",
      seed: 42,
      halfTimeTicks: 8,
      halfTimeBreakTicks: 1,
      rematchDelayTicks: 3,
    });
    expect(rt.getGeometry().halfX).toBe(37.5);
    expect(rt.getGeometry().halfZ).toBe(24);
    let snap: ReturnType<ArcadeRuntime["tick"]>["broadcasts"][number]["snapshot"] | undefined;
    let reached = false;
    for (let i = 0; i < 1000; i++) {
      const res = rt.tick();
      if (res.broadcasts.length > 0) snap = res.broadcasts[res.broadcasts.length - 1].snapshot;
      if (rt.getState().phase === "full_time") {
        reached = true;
        break;
      }
    }
    expect(reached).toBe(true);
    expect(snap).toBeDefined();
    expect(snap?.players.length).toBe(12);
    expect(snap?.players.map((p) => p.id).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 101, 102, 103, 104, 105, 106]);
    expect(snap?.geometry?.formatId).toBe("5v5");
    expect(snap?.geometry?.halfX).toBe(37.5);
    expect(snap?.geometry?.halfZ).toBe(24);
    expect(snap?.geometry?.goalLineX).toBe(37.5);

    const oldSeed = rt.currentSeed();
    let rematchTick = -1;
    for (let i = 0; i < 30; i++) {
      const res = rt.tick();
      if (res.rematchRequested) {
        rematchTick = i;
        break;
      }
    }
    expect(rematchTick).toBeGreaterThanOrEqual(0);
    expect(rt.currentSeed()).toBe(nextMatchSeed(oldSeed));
    expect(rt.currentFormatId()).toBe("5v5");
    expect(rt.getState().tick).toBe(0);
    expect(rt.getState().players.length).toBe(12);
  });

  it("режим C без людей: крутится сразу, наблюдатель получает full с геометрией, ввод игнорируется", () => {
    const rt = new ArcadeRuntime(CFG, { mode: "C", seed: 55, countdownTicks: 1 });
    expect(rt.join(777)).toBeUndefined();
    expect(rt.getSession().findSlotByUserId(777)).toBeUndefined();
    expect(rt.getSession().humanCount()).toBe(0);
    const res = rt.tick();
    const direct = res.directs.find((d) => d.userId === 777);
    expect(direct).toBeDefined();
    expect(direct?.snapshot.full).toBe(true);
    expect(direct?.snapshot.botSeed).toBe(55);
    expect(direct?.snapshot.geometry?.formatId).toBe("3v3");
    expect(direct?.snapshot.players.length).toBe(8);
    expect(rt.handleInput(777, makePacket(1))).toBe("ignored");
    // Нет людей — матч всё равно идёт (не idle).
    for (let i = 0; i < 10; i++) rt.tick();
    expect(rt.getState().tick).toBeGreaterThan(5);
    expect(rt.getSession().isIdle()).toBe(false);
  });

  it("resync: внеочередной full и серверный кулдаун", () => {
    const rt = new ArcadeRuntime(CFG, { mode: "C", seed: 8, countdownTicks: 1 });
    expect(rt.requestResync(0)).toBe(false);
    expect(rt.requestResync(500)).toBe(true);
    expect(rt.requestResync(500)).toBe(false); // кулдаун
    const res = rt.tick();
    const direct = res.directs.find((d) => d.userId === 500);
    expect(direct?.snapshot.full).toBe(true);
    expect(direct?.snapshot.botSeed).toBe(8);
    const cooldownTicks = Math.max(1, Math.round(ARCADE_RESYNC_COOLDOWN_SEC * ARCADE_TICK_HZ));
    for (let i = 0; i < cooldownTicks - 2; i++) rt.tick();
    expect(rt.requestResync(500)).toBe(false);
    rt.tick();
    expect(rt.requestResync(500)).toBe(true);
  });

  it("selectMode: до старта C/5v5 (новый сид, 12 игроков, наблюдатели), запрет во время матча, разрешён на full_time", () => {
    const rt = new ArcadeRuntime(CFG, {
      mode: "A",
      seed: 11,
      countdownTicks: 2,
      halfTimeTicks: 6,
      halfTimeBreakTicks: 1,
      rematchDelayTicks: 4,
    });
    rt.join(10);
    rt.join(11);
    expect(rt.getSession().started).toBe(false);

    const sel = rt.selectMode("C", "5v5");
    expect(sel.changed).toBe(true);
    expect(sel.mode).toBe("C");
    expect(sel.formatId).toBe("5v5");
    expect(sel.seed).toBe(nextMatchSeed(11));
    expect(sel.assignments.length).toBe(0);
    expect(sel.observers).toContain(10);
    expect(sel.observers).toContain(11);
    expect(rt.getSession().isIdle()).toBe(false);
    expect(rt.getSession().started).toBe(true);

    let snap: ReturnType<ArcadeRuntime["tick"]>["broadcasts"][number]["snapshot"] | undefined;
    for (let i = 0; i < 10; i++) {
      const res = rt.tick();
      if (res.broadcasts.length > 0) snap = res.broadcasts[res.broadcasts.length - 1].snapshot;
    }
    expect(snap).toBeDefined();
    expect(snap?.players.length).toBe(12);
    expect(snap?.geometry?.formatId).toBe("5v5");
    expect(snap?.geometry?.halfX).toBe(37.5);
    const snapUsers = snap?.players.map((p) => p.id).sort((a, b) => a - b);
    expect(snapUsers).toEqual([1, 2, 3, 4, 5, 6, 101, 102, 103, 104, 105, 106]);

    // Во время идущего матча смена режима/формата отклоняется.
    const modeBefore = rt.currentMode();
    const fmtBefore = rt.currentFormatId();
    const seedBefore = rt.currentSeed();
    const rejected = rt.selectMode("A", "3v3");
    expect(rejected.changed).toBe(false);
    expect(rt.currentMode()).toBe(modeBefore);
    expect(rt.currentFormatId()).toBe(fmtBefore);
    expect(rt.currentSeed()).toBe(seedBefore);

    // На full_time переключение разрешено (новый сид, пересборка слотов/наблюдателей).
    let reached = false;
    for (let i = 0; i < 2000; i++) {
      rt.tick();
      if (rt.getState().phase === "full_time") {
        reached = true;
        break;
      }
    }
    expect(reached).toBe(true);
    const sel2 = rt.selectMode("A", "3v3");
    expect(sel2.changed).toBe(true);
    expect(sel2.mode).toBe("A");
    expect(sel2.formatId).toBe("3v3");
    expect(sel2.seed).toBe(nextMatchSeed(seedBefore));
    expect(sel2.assignments.length).toBe(1);
    expect(sel2.assignments[0].userId).toBe(10);
    expect(sel2.assignments[0].teamId).toBe(0);
    expect(sel2.observers).toContain(11);
    expect(rt.getSession().humanCount()).toBe(1);
    expect(rt.getState().tick).toBe(0);
  });

  it("опции MatchOptions (aiStyles/aiDifficulties и пр.) не мутируются и доходят до матча", () => {
    const opts = {
      mode: "C" as const,
      seed: 21,
      formatId: "3v3",
      halfTimeTicks: 6,
      halfTimeBreakTicks: 1,
      aiStyles: ["tiki_taka", "counter"] as [string, string],
      aiDifficulty: "normal" as const,
      aiDifficulties: ["easy", "hard"] as [string, string],
    };
    const before = JSON.stringify(opts);
    const rt = new ArcadeRuntime(CFG, opts);
    for (let i = 0; i < 20; i++) rt.tick();
    expect(JSON.stringify(opts)).toBe(before);
    expect(rt.getState().formatId).toBe("3v3");
    expect(rt.getState().tick).toBeGreaterThan(0);
  });
});

describe("Архитектурные фло (ревью Phase 1): full после rematch/selectMode, idle-full, seq=0, stale-rate", () => {
  it("rematch и selectMode шлют full-снапшот на следующем тике (без ожидания tick 100)", () => {
    const rt = new ArcadeRuntime(CFG, {
      mode: "A",
      seed: 5,
      countdownTicks: 1,
      halfTimeTicks: 4,
      halfTimeBreakTicks: 1,
    });
    rt.join(1);

    // selectMode до старта: pending fullBroadcast → full в первом же тике.
    const sel = rt.selectMode("A", "5v5");
    expect(sel.changed).toBe(true);
    expect(sel.formatId).toBe("5v5");
    const first = rt.tick();
    expect(first.broadcasts.length).toBeGreaterThan(0);
    expect(first.broadcasts[0].snapshot.full).toBe(true);
    expect(first.broadcasts[0].snapshot.botSeed).toBe(rt.currentSeed());
    expect(first.broadcasts[0].snapshot.geometry?.formatId).toBe("5v5");

    // Доиграть до full_time и сделать рематч: следующий тик обязан быть full.
    let reached = false;
    for (let i = 0; i < 3000; i++) {
      rt.tick();
      if (rt.getState().phase === "full_time") {
        reached = true;
        break;
      }
    }
    expect(reached).toBe(true);
    const oldSeed = rt.currentSeed();
    expect(rt.requestRematch(1)).toBe(true);
    expect(rt.currentSeed()).toBe(nextMatchSeed(oldSeed));
    const res = rt.tick();
    const fullSnap = res.broadcasts[0]?.snapshot;
    expect(fullSnap).toBeDefined();
    expect(fullSnap?.full).toBe(true);
    expect(fullSnap?.botSeed).toBe(rt.currentSeed());
    expect(fullSnap?.geometry?.formatId).toBe("5v5");
  });

  it("idle-сессия не теряет pendingFull наблюдателя (grace-слот в режиме A)", () => {
    const rt = new ArcadeRuntime(CFG, { mode: "A", seed: 9, countdownTicks: 2 });
    rt.join(1);
    rt.leave(1);
    expect(rt.getSession().isIdle()).toBe(true);

    // Второй игрок при занятом grace-слоте становится наблюдателем и должен получить full в idle.
    const observerJoin = rt.join(2);
    expect(observerJoin).toBeUndefined();
    const res = rt.tick();
    const direct = res.directs.find((d) => d.userId === 2);
    expect(direct).toBeDefined();
    expect(direct?.snapshot.full).toBe(true);
    expect(direct?.snapshot.botSeed).toBe(9);
  });

  it("seq=0 принимается первым пакетом; stale-пакеты не расходуют rate-квоту", () => {
    const q = new ServerInputQueue({ maxQueued: 8 });
    expect(q.accept(makePacket(0), 0)).toBe("accepted");
    expect(q.accept(makePacket(0), 0)).toBe("stale");
    expect(q.accept(makePacket(1), 0)).toBe("accepted");

    const q2 = new ServerInputQueue({ maxQueued: 8, rateMax: 2, rateWindowTicks: 12 });
    expect(q2.accept(makePacket(1), 10)).toBe("accepted");
    expect(q2.accept(makePacket(1), 10)).toBe("stale");
    expect(q2.accept(makePacket(1), 10)).toBe("stale");
    expect(q2.rateDropped).toBe(0);
    expect(q2.accept(makePacket(2), 10)).toBe("accepted");
    expect(q2.accept(makePacket(3), 10)).toBe("rate_limited");
  });

  it("nextU32Seq/secToTicks работают без global math (Node-safe арифметика)", () => {
    expect(nextU32Seq(0)).toBe(1);
    expect(nextU32Seq(41.9)).toBe(42);
    expect(nextU32Seq(U32_MOD - 1)).toBe(0);
    expect(secToTicks(0.5, 1 / 60)).toBe(30);
    expect(secToTicks(1.25, 1 / 60)).toBe(75);
    expect(secToTicks(0.025, 1 / 60)).toBe(2);
  });
});
