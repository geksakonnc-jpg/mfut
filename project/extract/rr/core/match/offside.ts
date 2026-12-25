// core/match/offside.ts — правило офсайда (только 11v11 и rule_set.offside_enabled === true).
// Чистый TS strict, без движков/DOM/Set/Map/RegExp/BigInt/Date.now/math.random.
// Канон: для атаки в +X линия офсайда = max(ball.x, secondLastDefenderX, midline);
//   игрок атакующей команды в офсайде, если player.x > line + 0.15 (допуск 15 см, marginOut = player.x - line).
//   Для атаки в -X всё зеркально по X (атакующий «впереди» = меньший X).
import type { TeamId, U16 } from "../../shared/contracts";
import { arraySlice } from "../../shared/luau";
import type { FormatConfig, RuleSetConfig } from "../config/types";

/** Допуск офсайда, м (канон: игрок на линии и в пределах +0.15 м не считается офсайдом). */
export const OFFSIDE_TOLERANCE_M = 0.15;
/** Форматовый outfield_players для 11v11 (FormatConfig.outfield_players = 11 в match.json). */
export const OFFSIDE_OUTFIELD_PLAYERS_11 = 11;

/** Минимальный срез игрока (PlayerSnap совместим). */
export interface OffsidePlayer {
  id: U16;
  teamId: TeamId;
  pos: { x: number; y: number; z: number };
  role?: string;
}

/** Минимальный срез мяча. */
export interface OffsideBall {
  pos: { x: number; y: number; z: number };
}

/** Минимальный срез формата (FormatConfig совместим). */
export type OffsideFormat = Pick<FormatConfig, "field" | "outfield_players" | "offside">;

export interface OffsideLineResult {
  /** Координата линии офсайда по X (в направлении атаки: офсайд — если игрок дальше впереди lineX). */
  lineX: number;
  /** Середина поля, м. */
  midlineX: number;
  /** X второго сзади защитника (предпоследнего, включая GK) в системе атаки; null если соперников < 2. */
  secondLastDefenderX: number | undefined;
}

export interface OffsideCheckResult {
  offside: boolean;
  lineX: number;
  /** Насколько игрок за линией, м (в направлении атаки; <= OFFSIDE_TOLERANCE_M — не офсайд). */
  marginOut: number;
}

/** Сброс X в «систему атаки»: для атаки в +X — x, для -X — -x (впереди = больше). */
function attackCoord(x: number, attackDir: 1 | -1): number {
  return attackDir > 0 ? x : -x;
}

/** Линия офсайда по X (мировые координаты).
 *  Атака в +X: lineX = max(ball.x, secondLastDefenderX, midline), где secondLastDefenderX — вторая сзади (вторая наибольшая)
 *  X-координата игроков СОПЕРНИКА (включая GK), считая в направлении атаки; midline = 0.
 *  Атака в -X: зеркально: lineX = min(ball.x, secondLastDefenderX, midline) в мировых координатах,
 *  где secondLastDefenderX — вторая наименьшая X соперников (предпоследний по направлению атаки).
 *  players — все игроки (обоих команд); фильтр по teamId !== attackingTeam.
 *  format не используется в формуле (кроме midline = 0 для всех форматов); параметр оставлен для API/будущих форматов.
 */
export function offsideLineX(
  attackingTeam: TeamId,
  attackDir: 1 | -1,
  players: OffsidePlayer[],
  ballPos: OffsideBall | { x: number; y?: number; z?: number },
  format: OffsideFormat,
): OffsideLineResult {
  void format;
  const bx = "pos" in ballPos ? (ballPos as OffsideBall).pos.x : (ballPos as { x: number }).x;
  const defenders: number[] = [];
  for (let i = 0; i < players.size(); i++) {
    const p = players[i];
    if (p.teamId !== attackingTeam) defenders.push(attackCoord(p.pos.x, attackDir));
  }
  const midline = 0;
  let secondLast: number | undefined = undefined;
  if (defenders.size() >= 2) {
    // Второе наибольшее значение в системе атаки (предпоследний защитник).
    let first = -math.huge;
    let second = -math.huge;
    for (let i = 0; i < defenders.size(); i++) {
      const v = defenders[i];
      if (v > first) {
        second = first;
        first = v;
      } else if (v > second) {
        second = v;
      }
    }
    secondLast = second;
  }
  const ballA = attackCoord(bx, attackDir);
  let lineA = math.max(ballA, midline);
  if (secondLast !== undefined) lineA = math.max(lineA, secondLast);
  const lineX = attackDir > 0 ? lineA : -lineA;
  return {
    lineX,
    midlineX: midline,
    secondLastDefenderX: secondLast === undefined ? undefined : attackDir > 0 ? secondLast : -secondLast,
  };
}

/** Проверка: применять ли офсайд для формата/набора правил (только 11v11 && offside_enabled && format.offside). */
export function isOffsideEnabledFor(format: OffsideFormat, ruleSet: RuleSetConfig): boolean {
  return format.outfield_players === OFFSIDE_OUTFIELD_PLAYERS_11 && format.offside === true && ruleSet["offside_enabled"] === true;
}

/**
 * Офсайд игрока атакующей команды в момент передачи.
 * Условие (атака в +X): marginOut = player.x - lineX; офсайд только если marginOut > OFFSIDE_TOLERANCE_M (0.15 м).
 * Для атаки в -X: marginOut = lineX - player.x (игрок «впереди» = меньший X, линия = min(...)).
 * Перед вызовом проверьте isOffsideEnabledFor/offsideCheck.
 * teammates/opponents здесь не требуются для формулы (оставляем в сигнатуре для совместимости/расширений).
 */
export function isPlayerOffside(
  player: OffsidePlayer,
  teammates: OffsidePlayer[],
  opponents: OffsidePlayer[],
  ballPos: OffsideBall | { x: number; y?: number; z?: number },
  attackingTeam: TeamId,
  attackDir: 1 | -1,
  format: OffsideFormat,
  ruleSet: RuleSetConfig,
): OffsideCheckResult {
  void teammates;
  void opponents;
  void ruleSet;
  const all: OffsidePlayer[] = opponents.size() > 0 ? arraySlice(opponents) : [];
  const lineInfo = offsideLineX(attackingTeam, attackDir, all, ballPos, format);
  const marginOut = attackDir > 0 ? player.pos.x - lineInfo.lineX : lineInfo.lineX - player.pos.x;
  const offside = marginOut > OFFSIDE_TOLERANCE_M;
  return { offside, lineX: lineInfo.lineX, marginOut };
}

/**
 * Обёртка: если формат не 11v11 (outfield_players !== 11) ИЛИ ruleSet.offside_enabled !== true ИЛИ format.offside !== true
 * → offside = false (правило не применяется), lineX = линия по формуле (для отладки), marginOut = 0.
 */
export function offsideCheck(
  player: OffsidePlayer,
  teammates: OffsidePlayer[],
  opponents: OffsidePlayer[],
  ballPos: OffsideBall | { x: number; y?: number; z?: number },
  attackingTeam: TeamId,
  attackDir: 1 | -1,
  format: OffsideFormat,
  ruleSet: RuleSetConfig,
): OffsideCheckResult {
  const enabled = isOffsideEnabledFor(format, ruleSet);
  const res = isPlayerOffside(player, teammates, opponents, ballPos, attackingTeam, attackDir, format, ruleSet);
  if (!enabled) return { offside: false, lineX: res.lineX, marginOut: 0 };
  return res;
}

/**
 * Для ИИ: целевая X-точка отката атакующего игрока, чтобы не быть в офсайде.
 * Если игрок не в офсайде (offside === false) — текущая позиция (x, offside=false).
 * Если в офсайде — lineX в направлении атаки с допуском: targetX = lineX + attackDir * OFFSIDE_TOLERANCE_M (для +X: lineX + 0.15;
 * для -X: lineX - 0.15) — не дальше этой точки; если правило отключено (не 11v11/offside_enabled false) — текущая позиция.
 */
export function offsideAiAvoidance(
  player: OffsidePlayer,
  teammates: OffsidePlayer[],
  opponents: OffsidePlayer[],
  ballPos: OffsideBall | { x: number; y?: number; z?: number },
  attackingTeam: TeamId,
  attackDir: 1 | -1,
  format: OffsideFormat,
  ruleSet: RuleSetConfig,
): { targetX: number; lineX: number; offside: boolean } {
  const res = offsideCheck(player, teammates, opponents, ballPos, attackingTeam, attackDir, format, ruleSet);
  if (!res.offside) return { targetX: player.pos.x, lineX: res.lineX, offside: false };
  // Допуск: back to lineX + tolerance (в направлении атаки, т.е. на 0.15 м позади линии — всегда offside=false).
  const safe = res.lineX + attackDir * OFFSIDE_TOLERANCE_M;
  // Не откатывать назад за текущую позицию (если вдруг lineX впереди игрока).
  const targetX = attackDir > 0 ? math.min(player.pos.x, safe) : math.max(player.pos.x, safe);
  return { targetX, lineX: res.lineX, offside: true };
}
