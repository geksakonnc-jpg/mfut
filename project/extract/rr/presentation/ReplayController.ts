// presentation/ReplayController.ts — слой 4: воспроизведение матча из истории состояний.
// Без импорта core/: история подключается структурно (HistoryLike).
// Slow-mo на гол: 0.35× на 800 мс (config/audio_map.json + assets/design_system.json),
// рендер-время только; тик снимка не меняется контроллером, физика не считается.

import audioMapJson from "../config/audio_map.json";
import designSystemJson from "../assets/design_system.json";
import type { MatchEvent, MatchSnapshot } from "../shared/contracts";
import { SnapshotBuffer } from "./SnapshotBuffer";
import type { HistoryLike } from "./StateHistoryBridge";
import { TICK_HZ, type DesignSystem, type InterpolatedState } from "./types";

interface AudioMapSlowMo {
  slow_mo?: Record<string, { timeScale: number; duration_s: number }>;
}

const DESIGN = designSystemJson as unknown as DesignSystem;
const AUDIO = audioMapJson as unknown as AudioMapSlowMo;

/** Параметры slow-mo по умолчанию: из audio_map.slow_mo.goal, иначе из design_system. */
export function replayGoalSlowMo(): { timeScale: number; durationMs: number } {
  const fx = DESIGN.presentation.fx.slowMo;
  const goal = AUDIO.slow_mo?.["goal"];
  const rawTs = goal !== undefined ? goal.timeScale : fx.timeScale;
  const timeScale = rawTs <= 0 ? 0 : rawTs >= 1 ? 1 : rawTs;
  const rawMs = goal !== undefined ? goal.duration_s * 1000 : fx.maxMs;
  const durationMs = rawMs < fx.minMs ? fx.minMs : rawMs > fx.maxMs ? fx.maxMs : rawMs;
  return { timeScale, durationMs };
}

export interface ReplayControllerOptions {
  /** История снимков (StateHistory или совместимый объект). */
  history?: HistoryLike;
  /** Буфер интерполяции (по умолчанию новый SnapshotBuffer). */
  buffer?: SnapshotBuffer;
  /** Переопределение slow-mo (по умолчанию goal: 0.35× / 800 мс). */
  slowMo?: { timeScale: number; durationMs: number };
  /** Скорость воспроизведения (1 = реальное время; по умолчанию 1). */
  speed?: number;
}

export interface ReplayOutput {
  /** Ближайший (floor) снимок в текущей позиции курсора или undefined. */
  snapshot: MatchSnapshot | undefined;
  /** Интерполированное состояние из SnapshotBuffer на курсоре или undefined. */
  view: InterpolatedState | undefined;
  /** Текущий курсор в тиках (дробный). */
  cursorTick: number;
  /** Активный timeScale (1 или 0.35 при slow-mo). */
  timeScale: number;
  slowMoActive: boolean;
  slowMoRemainingMs: number;
  playing: boolean;
  done: boolean;
}

export class ReplayController {
  private historyRef: HistoryLike | undefined;
  private readonly buffer: SnapshotBuffer;
  private readonly slowMo: { timeScale: number; durationMs: number };
  private speed: number;

  cursorTick = 0;
  isPlaying = false;
  isDone = false;
  slowMoActive = false;
  private slowMoRemainingMs = 0;
  private loadedCount = 0;

  constructor(opts: ReplayControllerOptions = {}) {
    this.historyRef = opts.history;
    this.buffer = opts.buffer ?? new SnapshotBuffer();
    this.slowMo = opts.slowMo ?? replayGoalSlowMo();
    const sp = opts.speed ?? 1;
    this.speed = math.isfinite(sp) && sp > 0 ? sp : 1;
    if (this.historyRef !== undefined) this.load(this.historyRef);
  }

  /** Подключить историю (сбрасывает курсор в начало и останавливает воспроизведение). */
  load(history: HistoryLike): void {
    this.historyRef = history;
    this.loadedCount = history.size > 0 ? history.size : 0;
    this.buffer.clear();
    this.slowMoRemainingMs = 0;
    this.slowMoActive = false;
    this.isPlaying = false;
    this.isDone = false;
    this.cursorTick = this.oldestTick();
  }

  private history(): HistoryLike | undefined {
    return this.historyRef;
  }

  private snapshotAtBack(back: number): MatchSnapshot | undefined {
    const h = this.historyRef;
    if (h === undefined) return undefined;
    if (back < 0 || !math.isfinite(back)) return undefined;
    if (h.rewind !== undefined) return h.rewind(back);
    return h.at(back);
  }

  private oldestTick(): number {
    const h = this.historyRef;
    if (h === undefined || h.size <= 0) return 0;
    const s = this.snapshotAtBack(h.size - 1);
    return s !== undefined ? s.tick : 0;
  }

  private newestTick(): number {
    const s = this.snapshotAtBack(0);
    return s !== undefined ? s.tick : 0;
  }

  /** Запуск воспроизведения; fromTicksBack — с позиции ticksBack от последнего снимка. */
  play(fromTicksBack?: number): void {
    const h = this.historyRef;
    if (h === undefined || h.size <= 0) {
      this.isPlaying = false;
      this.isDone = true;
      return;
    }
    if (fromTicksBack !== undefined) {
      this.seek(fromTicksBack);
    } else if (this.cursorTick >= this.newestTick() || this.cursorTick < this.oldestTick()) {
      this.cursorTick = this.oldestTick();
    }
    this.isPlaying = true;
    this.isDone = false;
  }

  pause(): void {
    this.isPlaying = false;
  }

  /** Перемотка на ticksBack тиков назад от последнего снимка (0 — последний). */
  seek(ticksBack: number): MatchSnapshot | undefined {
    const s = this.snapshotAtBack(ticksBack);
    if (s === undefined) return undefined;
    this.cursorTick = s.tick;
    this.isDone = false;
    return s;
  }

  /** События матча: гол запускает slow-mo 0.35× на 800 мс. */
  onEvent(ev: MatchEvent): void {
    if (ev.type !== "goal") return;
    this.slowMoRemainingMs = math.max(this.slowMoRemainingMs, this.slowMo.durationMs);
    this.slowMoActive = this.slowMoRemainingMs > 0;
  }

  /** Найти floor/ceil снимки по курсору (тики в истории монотонны). */
  private frameAt(cursor: number): { floor: MatchSnapshot | undefined; ceil: MatchSnapshot | undefined } {
    const h = this.historyRef;
    if (h === undefined || h.size <= 0) return { floor: undefined, ceil: undefined };
    let floor: MatchSnapshot | undefined = undefined;
    let ceil: MatchSnapshot | undefined = undefined;
    for (let back = h.size - 1; back >= 0; back--) {
      const s = this.snapshotAtBack(back);
      if (s === undefined) continue;
      if (s.tick <= cursor) {
        if (floor === undefined || s.tick > floor.tick) floor = s;
      }
      if (s.tick >= cursor) {
        if (ceil === undefined || s.tick < ceil.tick) ceil = s;
      }
    }
    if (floor === undefined && ceil !== undefined) floor = ceil;
    if (ceil === undefined && floor !== undefined) ceil = floor;
    return { floor, ceil };
  }

  private sampleView(cursor: number, floor: MatchSnapshot | undefined, ceil: MatchSnapshot | undefined): InterpolatedState | undefined {
    if (floor === undefined) return undefined;
    if (ceil !== undefined && ceil.tick !== floor.tick) {
      // Пара [floor, ceil] → интерполяция ровно в дробной позиции курсора.
      this.buffer.clear();
      this.buffer.push(floor);
      this.buffer.push(ceil);
    } else {
      // Целый тик либо единственный снимок: снимаем snap/предыдущий.
      const latest = this.buffer.latest;
      if (latest === undefined || latest.tick !== floor.tick) {
        this.buffer.push(floor);
      } else {
        // Повторный push того же снимка сохраняет предыдущий кадр для alpha=1.
        this.buffer.push(floor);
      }
    }
    return this.buffer.sample(cursor * (1000 / TICK_HZ));
  }

  /**
   * Шаг воспроизведения. dtSec — реальное время кадра (с).
   * Курсор движется со скоростью dt * TICK_HZ * speed * timeScale.
   */
  update(dtSec: number): ReplayOutput {
    const dt = math.isfinite(dtSec) && dtSec > 0 ? dtSec : 0;
    const dtMs = dt * 1000;
    const slowActive = this.slowMoRemainingMs > 0;
    const timeScale = slowActive ? this.slowMo.timeScale : 1;
    if (slowActive) {
      this.slowMoRemainingMs = math.max(0, this.slowMoRemainingMs - dtMs);
    }
    this.slowMoActive = this.slowMoRemainingMs > 0;

    const h = this.historyRef;
    if (h === undefined || h.size <= 0) {
      return {
        snapshot: undefined,
        view: undefined,
        cursorTick: this.cursorTick,
        timeScale,
        slowMoActive: slowActive,
        slowMoRemainingMs: this.slowMoRemainingMs,
        playing: false,
        done: true,
      };
    }
    this.loadedCount = h.size;
    const newest = this.newestTick();
    const oldest = this.oldestTick();
    if (!this.isPlaying) {
      // Стоим на месте: возвращаем кадр текущего курсора (без продвижения).
      const fr = this.frameAt(this.cursorTick);
      return {
        snapshot: fr.floor,
        view: this.sampleView(this.cursorTick, fr.floor, fr.ceil),
        cursorTick: this.cursorTick,
        timeScale,
        slowMoActive: slowActive,
        slowMoRemainingMs: this.slowMoRemainingMs,
        playing: false,
        done: this.isDone,
      };
    }

    if (this.cursorTick < oldest) this.cursorTick = oldest;
    this.cursorTick += dt * TICK_HZ * this.speed * timeScale;
    if (this.cursorTick >= newest) {
      this.cursorTick = newest;
      this.isPlaying = false;
      this.isDone = true;
    }
    const fr = this.frameAt(this.cursorTick);
    return {
      snapshot: fr.floor,
      view: this.sampleView(this.cursorTick, fr.floor, fr.ceil),
      cursorTick: this.cursorTick,
      timeScale,
      slowMoActive: slowActive,
      slowMoRemainingMs: this.slowMoRemainingMs,
      playing: this.isPlaying,
      done: this.isDone,
    };
  }
}

export const Replay = { ReplayController, replayGoalSlowMo };
