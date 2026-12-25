// tests/roblox.session.test.ts — unit-тесты чистой логики D9 (сессия/grace/idle/first full)
// и D13 (клиентский gate рендера до первого full).
import { describe, expect, it } from "vitest";
import { ArcadeSession } from "../roblox/shared/ArcadeSession";
import { ClientRenderGate } from "../roblox/shared/RenderGate";

const TICK_HZ = 60;
const GRACE_TICKS = 30 * TICK_HZ; // 1800 тиков = 30 с
const COUNTDOWN_TICKS = 3 * TICK_HZ;

function makeSession(): ArcadeSession {
  return new ArcadeSession({
    slotIds: [1, 2, 3, 4, 101, 102, 103, 104],
    slotTeams: [0, 0, 0, 0, 1, 1, 1, 1],
    graceTicks: GRACE_TICKS,
    countdownTicks: COUNTDOWN_TICKS,
    matchSlots: 8,
  });
}

function tickGrace(session: ArcadeSession, ticks: number): void {
  for (let i = 0; i < ticks; i++) session.updateGrace();
}

describe("D9: сессия Roblox Arcade — grace 30 с / idle / первый full", () => {
  it("выход игрока → слот удерживается в grace ~30 с, бот слот не занимает", () => {
    const session = makeSession();
    const join = session.addPlayer(1001);
    expect(join).toBeDefined();
    if (join === undefined) return;
    expect(join.slotId).toBe(1);

    session.removePlayer(1001);
    const slot = session.slotAt(join.slotIndex);
    expect(slot).toBeDefined();
    expect(session.humanCount()).toBe(0);
    expect(session.isSlotInGrace(join.slotId)).toBe(true);
    // Слот человека/grace: бот-команды для него игнорируются.
    expect(session.isHumanSlot(join.slotId)).toBe(true);
    expect(slot?.graceUserId).toBe(1001);
    expect(slot?.graceTicks).toBe(GRACE_TICKS);

    // Другой игрок не занимает grace-слот (получает следующий свободный).
    const other = session.addPlayer(2002);
    expect(other).toBeDefined();
    expect(other?.slotIndex).not.toBe(join.slotIndex);
    expect(session.isSlotInGrace(join.slotId)).toBe(true);

    // Через 29.98 с слот всё ещё удерживается, не бот.
    tickGrace(session, GRACE_TICKS - 1);
    expect(session.isSlotInGrace(join.slotId)).toBe(true);
    expect(session.isHumanSlot(join.slotId)).toBe(true);
    expect(slot?.graceUserId).toBe(1001);
  });

  it("возврат с тем же UserId в пределах grace → слот возвращается игроку", () => {
    const session = makeSession();
    const first = session.addPlayer(1001);
    expect(first).toBeDefined();
    if (first === undefined) return;
    session.takePendingFull(); // первый full при входе

    session.removePlayer(1001);
    // Часть grace истекла, но не весь.
    tickGrace(session, 100);
    expect(session.isSlotInGrace(first.slotId)).toBe(true);

    const back = session.addPlayer(1001);
    expect(back).toBeDefined();
    expect(back?.slotIndex).toBe(first.slotIndex);
    expect(back?.slotId).toBe(first.slotId);
    expect(back?.returnedFromGrace).toBe(true);
    expect(back?.needsFull).toBe(true);

    const slot = session.slotAt(first.slotIndex);
    expect(slot?.userId).toBe(1001);
    expect(slot?.graceUserId).toBe(0);
    expect(slot?.graceTicks).toBe(0);
    expect(session.isSlotInGrace(first.slotId)).toBe(false);
    expect(session.isHumanSlot(first.slotId)).toBe(true);
  });

  it("истечение grace → слот отдаётся боту", () => {
    const session = makeSession();
    const join = session.addPlayer(1001);
    expect(join).toBeDefined();
    if (join === undefined) return;
    session.removePlayer(1001);
    tickGrace(session, GRACE_TICKS);

    const slot = session.slotAt(join.slotIndex);
    expect(slot?.graceTicks).toBe(0);
    expect(slot?.graceUserId).toBe(0);
    expect(session.isSlotInGrace(join.slotId)).toBe(false);
    expect(session.isHumanSlot(join.slotId)).toBe(false);

    // Освободившийся слот снова доступен новому игроку.
    const next = session.addPlayer(3003);
    expect(next).toBeDefined();
    expect(next?.slotIndex).toBe(join.slotIndex);
  });

  it("выход всех игроков (после истечения grace) → idle, симуляция не тикает", () => {
    const session = makeSession();
    session.addPlayer(1001);
    session.addPlayer(1002);
    session.removePlayer(1001);
    session.removePlayer(1002);
    tickGrace(session, GRACE_TICKS);
    expect(session.humanCount()).toBe(0);
    expect(session.isIdle()).toBe(true);
    expect(session.started).toBe(false);
    expect(session.countdownTicks).toBe(0);
    // Тик в idle не продвигает матч и не запускает отсчёт.
    expect(session.tickStart()).toBe("idle");
    expect(session.tickStart()).toBe("idle");
    expect(session.countdownTicks).toBe(0);
    expect(session.started).toBe(false);
  });

  it("вход новичка (late-join) → первым отдаётся full-снапшот", () => {
    const session = makeSession();
    session.addPlayer(1001);
    expect(session.takePendingFull()).toEqual([1001]);
    // Повторный запрос того же тика не дублирует получателя.
    session.requestFull(1001);
    expect(session.takePendingFull()).toEqual([1001]);
    expect(session.takePendingFull()).toEqual([]);

    // Матч уже идёт: отсчёт доходит до старта.
    for (let i = 0; i < COUNTDOWN_TICKS; i++) session.tickStart();
    expect(session.tickStart()).toBe("running");
    expect(session.started).toBe(true);

    // Late-join новичок: ему назначен первый full (только он).
    const late = session.addPlayer(2002);
    expect(late).toBeDefined();
    expect(late?.needsFull).toBe(true);
    expect(session.pendingFullCount()).toBe(1);
    expect(session.takePendingFull()).toEqual([2002]);
  });

  it("первый full назначается только после входа; наблюдатель без слота full не получает", () => {
    const session = makeSession();
    for (let i = 0; i < 8; i++) session.addPlayer(5000 + i);
    session.takePendingFull();
    const observer = session.addPlayer(9999);
    expect(observer).toBeUndefined();
    expect(session.pendingFullCount()).toBe(0);
  });
});

describe("D13: клиентский gate рендера", () => {
  it("рендер/интерполяция заблокированы до первого full, разблокируются сразу после", () => {
    const gate = new ClientRenderGate();
    expect(gate.hasFullSnapshot()).toBe(false);
    expect(gate.isRenderAllowed()).toBe(false);

    // Не-full до первого full игнорируется — gate остаётся закрыт.
    const early = gate.acceptSnapshot(false);
    expect(early.apply).toBe(false);
    expect(early.firstFull).toBe(false);
    expect(gate.hasFullSnapshot()).toBe(false);
    expect(gate.isRenderAllowed()).toBe(false);

    // Первый full применяется и сразу разблокирует рендер.
    const first = gate.acceptSnapshot(true);
    expect(first.apply).toBe(true);
    expect(first.firstFull).toBe(true);
    expect(gate.hasFullSnapshot()).toBe(true);
    expect(gate.isRenderAllowed()).toBe(true);

    // Последующие снапшоты (в т.ч. не-full) применяются без повторного firstFull.
    const regular = gate.acceptSnapshot(false);
    expect(regular.apply).toBe(true);
    expect(regular.firstFull).toBe(false);
    const fullLater = gate.acceptSnapshot(true);
    expect(fullLater.apply).toBe(true);
    expect(fullLater.firstFull).toBe(false);
    expect(gate.isRenderAllowed()).toBe(true);
  });
});
