// roblox/shared/init.shared.ts — общие константы Roblox Arcade MVP (без движков/физики).
// Используется сервером (ArcadeMatch) и клиентом (сетевой cadence), не импортирует configBundle.

import { CONTRACT_VERSION } from "../../shared/contracts";

/** Версия контракта, с которой работает Roblox-клиент/сервер. */
export const ARCADE_CONTRACT_VERSION = CONTRACT_VERSION;
/** Частота симуляции/сети (60 Гц). */
export const ARCADE_TICK_HZ = 60;
/** Снимок раз в N тиков = 20 Гц. */
export const ARCADE_SNAPSHOT_INTERVAL_TICKS = 3;
/** Обратный отсчёт до старта после первого игрока, с (MVP). */
export const ARCADE_COUNTDOWN_SEC = 3;
/** Игроков в матче 3v3 (3 полевых + GK на команду). */
export const ARCADE_SLOTS_PER_MATCH = 8;
/** Слотов в матче 3v3 (4+4). */
export const ARCADE_MATCH_SLOTS_3V3 = 8;
/** Слотов в матче 5v5 (6+6: GK + 5 полевых на команду). */
export const ARCADE_MATCH_SLOTS_5V5 = 12;
/** Частота отправки пакетов ввода клиентом, Гц (1.1: согласованный cadence). */
export const ARCADE_INPUT_SEND_HZ = 30;
/** Пауза перед авто-рестартом матча в режиме C после full_time, сек. */
export const ARCADE_C_REMATCH_DELAY_SEC = 3;

// ─────────────── Транспорт/сессия (R1 part 2.1, план v3) ───────────────
/** Полный снапшот: каждые 100 тиков (кроме входа и ответа на resync). */
export const ARCADE_FULL_SNAPSHOT_INTERVAL_TICKS = 100;
/** Структурный разрыв tick > 10 тиков → resync + snap позиций. */
export const ARCADE_RESYNC_GAP_TICKS = 10;
/** Grace-период слота после выхода игрока (сек): слот не отдаётся боту. */
export const ARCADE_GRACE_SEC = 30;
/** Валидация ввода: не более 8 пакетов за 200 мс с одного игрока (запас над 30 Гц). */
export const ARCADE_INPUT_RATE_WINDOW_SEC = 0.2;
export const ARCADE_INPUT_RATE_MAX = 8;
/** Серверный кулдаун запросов resync от одного игрока (сек). */
export const ARCADE_RESYNC_COOLDOWN_SEC = 0.5;
/** Пороги рывка (м): выше → snap позиций, без lerp. */
export const ARCADE_BALL_SNAP_DIST_M = 4.5;
export const ARCADE_PLAYER_SNAP_DIST_M = 2.5;

/** u32-арифметика без переполнения (JS number, wrap-safe). */
export const U32_MOD = 4294967296;
export const U32_HALF = 2147483648;

export function u32ForwardDelta(nextVal: number, prev: number): number {
  let d = (nextVal - prev) % U32_MOD;
  if (d < 0) d += U32_MOD;
  return d;
}

/** Следующий u32-seq клиента (0..0xFFFFFFFF, wrap-safe). */
export function nextU32Seq(seq: number): number {
  // Без global math: модуль импортируется и в Node вне тестового полифилла.
  if (seq >= U32_MOD - 1) return 0;
  const trunc = seq - (seq % 1);
  return trunc + 1;
}

/** Wrap-safe сравнение seq ввода: новее ли seq, чем lastSeq. */
export function isNewerU32Seq(seq: number, lastSeq: number): boolean {
  const d = u32ForwardDelta(seq, lastSeq);
  return d > 0 && d < U32_HALF;
}

/** Wrap-safe регрессия tick: tick «позади» lastTick вне окна полупериода. */
export function isTickRegression(tick: number, lastTick: number): boolean {
  return u32ForwardDelta(tick, lastTick) >= U32_HALF;
}
