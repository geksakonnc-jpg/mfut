// roblox/shared/ArcadeProtocol.ts — чистые типы протокола Roblox Arcade (без Roblox API/глобалей).
// Реэкспортируются из Remotes.ts для сервера/клиента; используются чистыми модулями и Vitest.

import type { MatchEvent, MatchSnapshot } from "../../shared/contracts";
import type { ArcadeFieldGeometry, ArcadeGameMode } from "./ArcadeFormats";

/** Кадр ввода клиента → сервер: InputFrame без playerId; seq — u32 (number). */
export interface ClientInputPacket {
  tick: number;
  move: { x: number; z: number };
  buttons: number;
  modifiers: number;
  dpad: number;
  seq: number;
}

/**
 * Снапшот на проводе (shared/contracts.ts не меняем): tick — number,
 * full — признак полного снапшота (каждые 100 тиков / вход / ответ на resync).
 * botSeed передаётся ТОЛЬКО в full; клиент seed НЕ использует (только серверная детерминированная симуляция).
 * geometry — геометрия поля формата (3v3/5v5) для клиентских авто-правил (1.10).
 */
export interface ArcadeSnapshot extends MatchSnapshot {
  full: boolean;
  botSeed?: number;
  geometry?: ArcadeFieldGeometry;
}

/** Управляющий пакет клиент → сервер: выбор режима/формата до старта (или с full_time) и рематч. */
export interface ArcadeControlPacket {
  action: "selectMode" | "rematch";
  mode?: ArcadeGameMode | string;
  formatId?: string;
}

export type SnapshotCallback = (snapshot: ArcadeSnapshot, events: MatchEvent[]) => void;
export type InputCallback = (packet: ClientInputPacket) => void;
export type ResyncCallback = () => void;
export type ControlCallback = (packet: ArcadeControlPacket) => void;
