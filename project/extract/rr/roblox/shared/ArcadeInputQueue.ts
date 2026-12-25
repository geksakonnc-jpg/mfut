// roblox/shared/ArcadeInputQueue.ts — чистый транспорт ввода Roblox Arcade (1.1):
// cadence клиента 30 Гц + latch edge-битов, серверная очередь с rate-limit по тикам
// (8 пакетов / 0.2 с = 12 тиков), wrap-safe u32 seq и сохранением edge-пакетов при переполнении.
// Кросс-платформенный модуль (Node/Vitest + roblox-ts).

import { arraySlice } from "../../shared/luau";
import type { ClientInputPacket } from "./ArcadeProtocol";
import {
  ARCADE_INPUT_RATE_MAX,
  ARCADE_INPUT_RATE_WINDOW_SEC,
  ARCADE_TICK_HZ,
  U32_MOD,
  isNewerU32Seq,
} from "./init.shared";

const MOVE_LIMIT = 127;
const AXIS_LIMIT = 1;
const MAX_DPAD = 255;

function isFiniteNumber(v: unknown): v is number {
  return type(v) === "number" && math.isfinite(v as number);
}

function clampInt(v: number, lo: number, hi: number): number {
  const f = math.floor(v + (v >= 0 ? 0.5 : -0.5));
  return f < lo ? lo : f > hi ? hi : f;
}

function readFinite(v: unknown): number {
  return isFiniteNumber(v) ? v : 0;
}

/** Санитизация пакета ввода (seq u32; tick клиента не доверенный → 0). */
export function sanitizeInputPacket(raw: unknown): ClientInputPacket | undefined {
  if (!typeIs(raw, "table")) return undefined;
  const t = raw as Record<string, unknown>;
  const seqVal = t["seq"];
  if (!isFiniteNumber(seqVal)) return undefined;
  const seq = math.floor(seqVal);
  if (seq < 0 || seq >= U32_MOD) return undefined;
  let mx = 0;
  let mz = 0;
  const mv = t["move"];
  if (typeIs(mv, "table")) {
    const mt = mv as Record<string, unknown>;
    mx = clampInt(readFinite(mt["x"]), -MOVE_LIMIT, MOVE_LIMIT);
    mz = clampInt(readFinite(mt["z"]), -MOVE_LIMIT, MOVE_LIMIT);
  }
  const buttons = math.max(0, math.floor(readFinite(t["buttons"])));
  const modifiers = math.max(0, math.floor(readFinite(t["modifiers"])));
  const dpad = clampInt(readFinite(t["dpad"]), 0, MAX_DPAD);
  return { tick: 0, move: { x: mx, z: mz }, buttons, modifiers, dpad, seq };
}

/** Есть ли в пакете edge-ввод (кнопки/модификаторы/dpad), который нельзя терять. */
export function queueHasEdges(buttons: number, modifiers: number, dpad: number = 0): boolean {
  return buttons !== 0 || modifiers !== 0 || dpad !== 0;
}

export function packetHasEdges(packet: ClientInputPacket): boolean {
  return queueHasEdges(packet.buttons, packet.modifiers, packet.dpad);
}

export interface SendClockResult {
  readonly accum: number;
  readonly count: number;
}

/**
 * Клиентский cadence-таймер: накопить dt и вернуть число пакетов к отправке (30 Гц → 1 каждые 2 тика 60 Гц).
 * Не использует Date/performance — только детерминированный аккумулятор.
 */
export function advanceSendClock(accumSec: number, dtSec: number, sendHz: number): SendClockResult {
  if (!(sendHz > 0) || !math.isfinite(sendHz)) return { accum: 0, count: 0 };
  if (!math.isfinite(dtSec) || dtSec <= 0) {
    return { accum: math.isfinite(accumSec) && accumSec > 0 ? accumSec : 0, count: 0 };
  }
  const interval = 1 / sendHz;
  let pendingSec = (math.isfinite(accumSec) && accumSec > 0 ? accumSec : 0) + dtSec;
  let count = 0;
  while (pendingSec >= interval - 1e-9) {
    pendingSec -= interval;
    count += 1;
  }
  if (pendingSec < 0) pendingSec = 0;
  return { accum: pendingSec, count };
}

const EDGE_BITS = 32;
const EDGE_COUNT_MAX = 4;

function zeroCounts(): number[] {
  const out: number[] = [];
  for (let i = 0; i < EDGE_BITS; i++) out.push(0);
  return out;
}

/**
 * Latch edge-битов между отправками 30 Гц: короткое нажатие на 60 Гц тике не теряется —
 * бит накапливается до следующего пакета, затем очищается.
 * Повторные нажатия одного бита в одном 30 Гц окне считаются счётчиком (saturating):
 * каждое следующее нажатие доставляется отдельным пакетом (важно для D:x2 / double-tap).
 * Наблюдение level-состояния: повторное нажатие фиксируется по фронту 0→1 (prev-маска),
 * поэтому удержание кнопки не порождает лишних edge-пакетов.
 */
export class InputEdgeLatch {
  private pendingButtons = zeroCounts();
  private pendingModifiers = zeroCounts();
  private pendingDpad = zeroCounts();
  private prevButtons = 0;
  private prevModifiers = 0;
  private prevDpad = 0;

  private static accumulate(prev: number, mask: number, counts: number[]): number {
    const m = mask | 0;
    const rising = m & ~prev;
    for (let i = 0; i < EDGE_BITS; i++) {
      if ((rising & (1 << i)) !== 0) {
        const c = counts[i];
        if (c < EDGE_COUNT_MAX) counts[i] = c + 1;
      }
    }
    return m;
  }

  private static drain(counts: number[]): number {
    let out = 0;
    for (let i = 0; i < EDGE_BITS; i++) {
      if (counts[i] > 0) {
        out = out | (1 << i);
        counts[i] -= 1;
      }
    }
    return out;
  }

  private static hasAny(counts: number[]): boolean {
    for (let i = 0; i < EDGE_BITS; i++) {
      if (counts[i] > 0) return true;
    }
    return false;
  }

  private static clear(counts: number[]): void {
    for (let i = 0; i < EDGE_BITS; i++) counts[i] = 0;
  }

  observe(buttons: number, modifiers: number, dpad: number = 0): void {
    this.prevButtons = InputEdgeLatch.accumulate(this.prevButtons, buttons, this.pendingButtons);
    this.prevModifiers = InputEdgeLatch.accumulate(this.prevModifiers, modifiers, this.pendingModifiers);
    this.prevDpad = InputEdgeLatch.accumulate(this.prevDpad, dpad, this.pendingDpad);
  }

  take(): { buttons: number; modifiers: number; dpad: number } {
    return {
      buttons: InputEdgeLatch.drain(this.pendingButtons),
      modifiers: InputEdgeLatch.drain(this.pendingModifiers),
      dpad: InputEdgeLatch.drain(this.pendingDpad),
    };
  }

  hasPending(): boolean {
    return (
      InputEdgeLatch.hasAny(this.pendingButtons) ||
      InputEdgeLatch.hasAny(this.pendingModifiers) ||
      InputEdgeLatch.hasAny(this.pendingDpad)
    );
  }

  reset(): void {
    InputEdgeLatch.clear(this.pendingButtons);
    InputEdgeLatch.clear(this.pendingModifiers);
    InputEdgeLatch.clear(this.pendingDpad);
    this.prevButtons = 0;
    this.prevModifiers = 0;
    this.prevDpad = 0;
  }
}

export type InputAcceptResult = "accepted" | "invalid" | "rate_limited" | "stale";

export interface ServerInputQueueOptions {
  /** Максимум пакетов в очереди (по умолчанию 8). */
  readonly maxQueued?: number;
  /** Максимум валидных пакетов за окно (по умолчанию ARCADE_INPUT_RATE_MAX = 8). */
  readonly rateMax?: number;
  /** Окно в тиках (по умолчанию 0.2 с * 60 = 12). */
  readonly rateWindowTicks?: number;
  /** Начальный lastSeq (для проверки wrap-safe). */
  readonly initialSeq?: number;
}

/**
 * Серверная очередь ввода слота:
 * - валидация seq/u32 (невалидный пакет не тратит квоту rate-limit);
 * - rate-limit по целочисленным тикам (8 пакетов / 12 тиков), окно сбрасывается по nowTick;
 * - wrap-safe сравнение seq (дубликаты/устаревшие отбрасываются);
 * - при переполнении дропается самый старый не-edge пакет (edge-нажатия сохраняются).
 */
export class ServerInputQueue {
  public lastSeq: number;
  private readonly items: ClientInputPacket[] = [];
  private readonly maxQueued: number;
  private readonly rateMax: number;
  private readonly rateWindowTicks: number;
  private rateWindowStart = -1;
  private rateCount = 0;
  private hasAccepted = false;
  public overflowDropped = 0;
  public rateDropped = 0;
  public staleDropped = 0;
  public invalidDropped = 0;

  constructor(opts?: ServerInputQueueOptions) {
    const o = opts ?? {};
    this.maxQueued = o.maxQueued !== undefined && o.maxQueued > 0 ? math.floor(o.maxQueued) : 8;
    this.rateMax = o.rateMax !== undefined && o.rateMax > 0 ? math.floor(o.rateMax) : ARCADE_INPUT_RATE_MAX;
    const defaultWindow = math.max(1, math.round(ARCADE_INPUT_RATE_WINDOW_SEC * ARCADE_TICK_HZ));
    this.rateWindowTicks = o.rateWindowTicks !== undefined && o.rateWindowTicks > 0 ? math.floor(o.rateWindowTicks) : defaultWindow;
    const hasInit = o.initialSeq !== undefined && math.isfinite(o.initialSeq);
    const init = hasInit ? math.floor(o.initialSeq as number) : 0;
    this.lastSeq = ((init % U32_MOD) + U32_MOD) % U32_MOD;
    // Без явного initialSeq первый валидный пакет принимается с любым seq (включая 0).
    this.hasAccepted = hasInit;
  }

  accept(packet: ClientInputPacket, nowTick: number): InputAcceptResult {
    if (type(packet) !== "table") {
      this.invalidDropped += 1;
      return "invalid";
    }
    const seqRaw = packet.seq;
    if (!isFiniteNumber(seqRaw)) {
      this.invalidDropped += 1;
      return "invalid";
    }
    const seq = math.floor(seqRaw);
    if (seq < 0 || seq >= U32_MOD) {
      this.invalidDropped += 1;
      return "invalid";
    }
    const tick = math.isfinite(nowTick) ? math.floor(nowTick) : 0;
    if (this.rateWindowStart < 0 || tick - this.rateWindowStart >= this.rateWindowTicks) {
      this.rateWindowStart = tick;
      this.rateCount = 0;
    }
    if (this.rateCount >= this.rateMax) {
      this.rateDropped += 1;
      return "rate_limited";
    }
    // Дубликаты/устаревшие пакеты не должны расходовать квоту rate-limit.
    if (this.hasAccepted && !isNewerU32Seq(seq, this.lastSeq)) {
      this.staleDropped += 1;
      return "stale";
    }
    this.rateCount += 1;
    this.hasAccepted = true;
    this.lastSeq = seq;

    const mvUnknown: unknown = packet.move;
    let mx = 0;
    let mz = 0;
    if (typeIs(mvUnknown, "table")) {
      const mv = mvUnknown as Record<string, unknown>;
      mx = readFinite(mv["x"]);
      mz = readFinite(mv["z"]);
    }
    const queued: ClientInputPacket = {
      tick: 0,
      move: { x: mx, z: mz },
      buttons: isFiniteNumber(packet.buttons) ? math.max(0, math.floor(packet.buttons)) : 0,
      modifiers: isFiniteNumber(packet.modifiers) ? math.max(0, math.floor(packet.modifiers)) : 0,
      dpad: isFiniteNumber(packet.dpad) ? clampInt(packet.dpad, 0, MAX_DPAD) : 0,
      seq,
    };

    if (this.items.size() >= this.maxQueued) {
      let dropIdx = -1;
      for (let i = 0; i < this.items.size(); i++) {
        if (!packetHasEdges(this.items[i])) {
          dropIdx = i;
          break;
        }
      }
      if (dropIdx < 0) dropIdx = 0;
      for (let j = dropIdx; j < this.items.size() - 1; j++) {
        this.items[j] = this.items[j + 1];
      }
      this.items.pop();
      this.overflowDropped += 1;
    }
    this.items.push(queued);
    return "accepted";
  }

  tryPush(packet: ClientInputPacket, nowTick: number): boolean {
    return this.accept(packet, nowTick) === "accepted";
  }

  push(packet: ClientInputPacket, nowTick: number): boolean {
    return this.tryPush(packet, nowTick);
  }

  pop(): ClientInputPacket | undefined {
    return this.items.shift();
  }

  peek(): ClientInputPacket | undefined {
    return this.items[0];
  }

  pendingCount(): number {
    return this.items.size();
  }

  size(): number {
    return this.items.size();
  }

  pending(): ClientInputPacket[] {
    return arraySlice(this.items, 0);
  }

  /** Очистить накопленные пакеты (например, при старте матча), сохранив lastSeq/rate. */
  clearPending(): void {
    while (this.items.size() > 0) this.items.pop();
  }

  /** Полный сброс слота; keepSeq=true сохраняет lastSeq (старт матча). */
  reset(keepSeq: boolean = false, seq?: number): void {
    while (this.items.size() > 0) this.items.pop();
    this.rateWindowStart = -1;
    this.rateCount = 0;
    this.overflowDropped = 0;
    this.rateDropped = 0;
    this.staleDropped = 0;
    this.invalidDropped = 0;
    if (!keepSeq) {
      const init = seq !== undefined && math.isfinite(seq) ? math.floor(seq) : 0;
      this.lastSeq = ((init % U32_MOD) + U32_MOD) % U32_MOD;
    }
  }
}

/** Нормализация оси стика InputFrame (-127..127) к [-1, 1]. */
export function clampMoveAxis(v: number): number {
  if (!math.isfinite(v)) return 0;
  const n = v / MOVE_LIMIT;
  return n < -AXIS_LIMIT ? -AXIS_LIMIT : n > AXIS_LIMIT ? AXIS_LIMIT : n;
}
