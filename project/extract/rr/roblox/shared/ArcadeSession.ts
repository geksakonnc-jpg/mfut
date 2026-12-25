// roblox/shared/ArcadeSession.ts — чистая логика сессии Roblox Arcade (D9 + режимы A/C) без Roblox-сервисов.
// Слоты, grace 30 с, возврат по UserId, idle при 0 людей, первый full новичку.
// Режим A (1 живой игрок в команде 0, остальные наблюдатели), режим C (все боты, наблюдатели).
// Кросс-платформенный модуль (Node/Vitest + roblox-ts).

import type { ArcadeGameMode } from "./ArcadeFormats";

export interface ArcadeSessionOptions {
  readonly slotIds: readonly number[];
  readonly slotTeams: readonly number[];
  /** Длительность grace в тиках (secToTicks(ARCADE_GRACE_SEC, fixedDt)). */
  readonly graceTicks: number;
  /** Обратный отсчёт до старта в тиках. */
  readonly countdownTicks: number;
  /** Число людей для немедленного старта (8 для 3v3, 12 для 5v5). */
  readonly matchSlots: number;
  /** Режим демо: "A" (1 человек + AI), "C" (все боты). undefined — legacy-авто-заполнение слотов. */
  readonly mode?: ArcadeGameMode;
  /** Все слоты — боты (режим C): сессия стартует сразу, без ожидания людей. */
  readonly allBots?: boolean;
}

export interface SessionSlot {
  readonly id: number;
  readonly teamId: number;
  /** UserId владельца слота (0 — нет). */
  userId: number;
  /** UserId игрока в grace-периоде (0 — нет). */
  graceUserId: number;
  /** Оставшиеся тики grace. */
  graceTicks: number;
}

export interface SlotJoinResult {
  readonly slotIndex: number;
  readonly slotId: number;
  readonly teamId: number;
  readonly returnedFromGrace: boolean;
  readonly needsFull: boolean;
}

/** Фаза пре-старта/тика: idle (симуляция ждёт), counting, старт в этом тике, running. */
export type StartPhase = "idle" | "counting" | "started" | "running";

export class ArcadeSession {
  private readonly slots: SessionSlot[] = [];
  private readonly graceTicksMax: number;
  private readonly countdownMax: number;
  private readonly matchSlots: number;
  private pendingFullUserIds: number[] = [];
  public readonly mode: ArcadeGameMode | undefined;
  public readonly allBots: boolean;
  public waiting = true;
  public started = false;
  public countdownTicks = 0;

  constructor(opts: ArcadeSessionOptions) {
    this.graceTicksMax = opts.graceTicks;
    this.countdownMax = opts.countdownTicks;
    this.matchSlots = opts.matchSlots;
    this.mode = opts.mode;
    this.allBots = opts.allBots === true || opts.mode === "C";
    for (let i = 0; i < opts.slotIds.size(); i++) {
      this.slots.push({
        id: opts.slotIds[i],
        teamId: opts.slotTeams[i],
        userId: 0,
        graceUserId: 0,
        graceTicks: 0,
      });
    }
    if (this.allBots) {
      // Режим C: 0 людей — все слоты боты, матч идёт сразу.
      this.waiting = false;
      this.started = true;
      this.countdownTicks = 0;
    }
  }

  slotCount(): number {
    return this.slots.size();
  }

  slotAt(index: number): SessionSlot | undefined {
    return this.slots[index];
  }

  findSlotBySimId(id: number): number | undefined {
    for (let i = 0; i < this.slots.size(); i++) {
      if (this.slots[i].id === id) return i;
    }
    return undefined;
  }

  /** Индекс слота, занятого игроком с данным UserId (не grace). */
  findSlotByUserId(userId: number): number | undefined {
    if (userId <= 0) return undefined;
    for (let i = 0; i < this.slots.size(); i++) {
      const s = this.slots[i];
      if (s.userId === userId) return i;
    }
    return undefined;
  }

  humanCount(): number {
    let n = 0;
    for (let i = 0; i < this.slots.size(); i++) {
      if (this.slots[i].userId > 0) n += 1;
    }
    return n;
  }

  private countTeamHumans(teamId: number): number {
    let n = 0;
    for (let i = 0; i < this.slots.size(); i++) {
      const s = this.slots[i];
      if (s.teamId === teamId && s.userId > 0) n += 1;
    }
    return n;
  }

  private findFreeSlotInTeam(teamId: number): number {
    for (let i = 0; i < this.slots.size(); i++) {
      const s = this.slots[i];
      if (s.teamId === teamId && s.userId === 0 && s.graceTicks <= 0) return i;
    }
    return -1;
  }

  private hasGraceSlot(): boolean {
    for (let i = 0; i < this.slots.size(); i++) {
      if (this.slots[i].userId === 0 && this.slots[i].graceTicks > 0) return true;
    }
    return false;
  }

  /** Слот «человека» (подключён или в grace): бот-команды для него игнорируются. */
  isHumanSlot(simId: number): boolean {
    const idx = this.findSlotBySimId(simId);
    if (idx === undefined) return false;
    const s = this.slots[idx];
    return s.userId > 0 || s.graceTicks > 0;
  }

  isSlotInGrace(simId: number): boolean {
    const idx = this.findSlotBySimId(simId);
    if (idx === undefined) return false;
    const s = this.slots[idx];
    return s.userId === 0 && s.graceTicks > 0;
  }

  isIdle(): boolean {
    return this.waiting;
  }

  /**
   * Вход игрока: слот из grace по UserId, иначе свободный слот.
   * preferredTeam (опционально) — явный выбор команды; без него автобаланс по числу людей.
   * В режиме A слот команды 0 получает только первый живой игрок, остальные — наблюдатели.
   * В режиме C все — наблюдатели. Наблюдатели получают первый full (requestFull).
   * Возвращает undefined, если игрок — наблюдатель.
   */
  addPlayer(userId: number, preferredTeam?: number): SlotJoinResult | undefined {
    if (userId <= 0) return undefined;
    if (this.findSlotByUserId(userId) !== undefined) return undefined;

    // Режим C: все слоты — боты; подключившийся клиент — только наблюдатель.
    if (this.allBots) {
      this.requestFull(userId);
      return undefined;
    }

    // 1) Возврат в свой слот в течение grace (по UserId).
    let slotIndex = -1;
    let returnedFromGrace = false;
    for (let i = 0; i < this.slots.size(); i++) {
      const s = this.slots[i];
      if (s.userId === 0 && s.graceUserId === userId && s.graceTicks > 0) {
        slotIndex = i;
        returnedFromGrace = true;
        break;
      }
    }

    if (slotIndex < 0) {
      if (this.mode === "A") {
        // Режим A: строго 1 живой игрок в команде 0; остальные — наблюдатели.
        if (this.humanCount() > 0 || this.hasGraceSlot()) {
          this.requestFull(userId);
          return undefined;
        }
        slotIndex = this.findFreeSlotInTeam(0);
        if (slotIndex < 0) {
          this.requestFull(userId);
          return undefined;
        }
      } else {
        // 2) Автобаланс (или явный preferredTeam): свободный слот в выбранной команде.
        let preferred = -1;
        if (preferredTeam === 0 || preferredTeam === 1) {
          preferred = preferredTeam;
          slotIndex = this.findFreeSlotInTeam(preferred);
          if (slotIndex < 0) {
            preferred = 1 - preferred;
            slotIndex = this.findFreeSlotInTeam(preferred);
          }
        } else {
          const c0 = this.countTeamHumans(0);
          const c1 = this.countTeamHumans(1);
          preferred = c0 <= c1 ? 0 : 1;
          slotIndex = this.findFreeSlotInTeam(preferred);
          if (slotIndex < 0) slotIndex = this.findFreeSlotInTeam(1 - preferred);
        }
      }
    }
    if (slotIndex < 0) {
      // Наблюдатель: в режимах A/C получает первый full; в legacy-режиме — нет (D9).
      if (this.mode === "A") this.requestFull(userId);
      return undefined;
    }

    const slot = this.slots[slotIndex];
    slot.userId = userId;
    slot.graceUserId = 0;
    slot.graceTicks = 0;
    this.requestFull(userId); // первый full новичку/вернувшемуся

    if (this.waiting) {
      this.waiting = false;
      this.countdownTicks = this.countdownMax;
    }
    // Все слоты матча заняты людьми — старт немедленно, без ожидания отсчёта.
    if (!this.started && this.humanCount() >= this.matchSlots) {
      this.countdownTicks = 0;
    }
    return {
      slotIndex,
      slotId: slot.id,
      teamId: slot.teamId,
      returnedFromGrace,
      needsFull: true,
    };
  }

  /**
   * Выход игрока: слот удерживается в grace за UserId (бот его не занимает).
   * Если людей не осталось — idle (симуляция ждёт нового игрока), кроме режима C (все боты).
   */
  removePlayer(userId: number): number | undefined {
    this.removePendingFull(userId);
    const slotIndex = this.findSlotByUserId(userId);
    if (slotIndex === undefined) return undefined;
    const slot = this.slots[slotIndex];
    slot.userId = 0;
    slot.graceUserId = userId;
    slot.graceTicks = this.graceTicksMax;
    if (!this.allBots && this.humanCount() === 0) {
      this.waiting = true;
      this.started = false;
      this.countdownTicks = 0;
    }
    return slotIndex;
  }

  /** Тик grace: по истечении слот освобождается под бота. */
  updateGrace(): void {
    for (let i = 0; i < this.slots.size(); i++) {
      const s = this.slots[i];
      if (s.userId === 0 && s.graceTicks > 0) {
        s.graceTicks -= 1;
        if (s.graceTicks <= 0) {
          s.graceTicks = 0;
          s.graceUserId = 0;
        }
      }
    }
  }

  requestFull(userId: number): void {
    if (userId <= 0) return;
    for (let i = 0; i < this.pendingFullUserIds.size(); i++) {
      if (this.pendingFullUserIds[i] === userId) return;
    }
    this.pendingFullUserIds.push(userId);
  }

  removePendingFull(userId: number): void {
    for (let i = 0; i < this.pendingFullUserIds.size(); i++) {
      if (this.pendingFullUserIds[i] === userId) {
        const last = this.pendingFullUserIds.size() - 1;
        this.pendingFullUserIds[i] = this.pendingFullUserIds[last];
        this.pendingFullUserIds.pop();
        return;
      }
    }
  }

  pendingFullCount(): number {
    return this.pendingFullUserIds.size();
  }

  /** Забрать список получателей первого full (в следующем тике) и очистить очередь. */
  takePendingFull(): number[] {
    const out = this.pendingFullUserIds;
    this.pendingFullUserIds = [];
    return out;
  }

  /** Тик пре-старта: idle не тикает симуляцию; отсчёт уменьшается до старта. */
  tickStart(): StartPhase {
    if (this.waiting) return "idle";
    if (!this.started) {
      if (this.countdownTicks > 0) this.countdownTicks -= 1;
      if (this.countdownTicks <= 0) {
        this.started = true;
        return "started";
      }
      return "counting";
    }
    return "running";
  }
}
