// presentation/StateHistoryBridge.ts — слой 4: мост между историей состояний и SnapshotBuffer.
// Без импорта core/: история подключается по структурному интерфейсу (duck typing).
// Живой тик идёт в оба буфера; перемотка берёт снимок из истории и пересобирает SnapshotBuffer,
// чтобы интерполяция продолжилась от точки перемотки (включая teleport-snap).

import type { MatchSnapshot } from "../shared/contracts";
import { SnapshotBuffer } from "./SnapshotBuffer";
import type { InterpolatedState } from "./types";

/** Минимальный структурный контракт истории (совместим с core/replay/StateHistory). */
export interface HistoryLike {
  readonly size: number;
  at(ticksBack: number): MatchSnapshot | undefined;
  rewind?(ticksBack: number): MatchSnapshot | undefined;
  push?(snapshot: MatchSnapshot): void;
}

export interface StateHistoryBridgeOptions {
  /** Буфер интерполяции (по умолчанию создаётся новый SnapshotBuffer ёмкостью 2). */
  buffer?: SnapshotBuffer;
  /** Дублировать ли живые снимки в SnapshotBuffer (по умолчанию true). */
  feedBuffer?: boolean;
  /** Писать ли живые снимки в историю, если у неё есть push() (по умолчанию true). */
  recordHistory?: boolean;
}

export class StateHistoryBridge {
  readonly history: HistoryLike;
  readonly buffer: SnapshotBuffer;
  historySize: number;
  private readonly feedBuffer: boolean;
  private readonly recordHistory: boolean;

  constructor(history: HistoryLike, opts: StateHistoryBridgeOptions = {}) {
    this.history = history;
    this.buffer = opts.buffer ?? new SnapshotBuffer();
    this.historySize = history.size;
    this.feedBuffer = opts.feedBuffer ?? true;
    this.recordHistory = opts.recordHistory ?? true;
  }

  /** Снимок из истории на ticksBack тиков назад (0 — последний), либо undefined. */
  snapshotAt(ticksBack: number): MatchSnapshot | undefined {
    if (ticksBack < 0 || !math.isfinite(ticksBack)) return undefined;
    const h = this.history;
    if (h.rewind !== undefined) return h.rewind(ticksBack);
    return h.at(ticksBack);
  }

  /** Живой тик: снимок кладётся в SnapshotBuffer (интерполяция) и в историю (реплей). */
  pushLive(snapshot: MatchSnapshot): void {
    if (this.feedBuffer) this.buffer.push(snapshot);
    if (this.recordHistory && this.history.push !== undefined) this.history.push(snapshot);
    this.historySize = this.history.size;
  }

  /**
   * Перемотка на ticksBack тиков назад: возвращает снимок из истории и пересобирает
   * SnapshotBuffer парой [предыдущий, целевой], чтобы sample() дал корректную интерполяцию
   * (или snap при телепорте/смене epoch).
   */
  rewind(ticksBack: number): MatchSnapshot | undefined {
    const target = this.snapshotAt(ticksBack);
    if (target === undefined) return undefined;
    this.buffer.clear();
    const olderBack = math.floor(ticksBack) + 1;
    if (olderBack < this.history.size) {
      const older = this.snapshotAt(olderBack);
      if (older !== undefined) this.buffer.push(older);
    }
    this.buffer.push(target);
    return target;
  }

  /** Интерполированное состояние из буфера (renderTimeMs в миллисекундах рендер-времени). */
  sample(renderTimeMs: number): InterpolatedState | undefined {
    return this.buffer.sample(renderTimeMs);
  }

  clearBuffer(): void {
    this.buffer.clear();
  }
}

export const Bridge = { StateHistoryBridge };
