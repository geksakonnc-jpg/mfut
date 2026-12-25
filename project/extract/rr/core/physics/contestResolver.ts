// core/physics/contestResolver.ts — борьба за мяч (contested ball 50/50), приоритет мяча (ball_first_priority), игра высокой ногой (high_foot_height).
// Чистый детерминированный TS strict, без движков/DOM/Set/Map/RegExp/BigInt/Date.now/math.random.
// Канон (HANDOFF, Волна 4): contested_ball — 2+ игрока разных команд в радиусе < 0.7 м от мяча и ownerId === null.
import type { BallSnap, TeamId, U16 } from "../../shared/contracts";
import { isNil } from "../../shared/luau";

// ───────────────────────────── Пороги (default-параметры, явно заданы тикетом) ─────────────────────────────
/** Радиус борьбы 50/50, м (contested_ball: < 0.7 м). */
export const CONTESTED_RADIUS_M = 0.7;
/** Высота игры ногой, м (high_foot_height: контакт ВЫШЕ 1.2 м — фол; ровно 1.2 — не фол). */
export const HIGH_FOOT_HEIGHT_M = 1.2;
/** Допуск сравнения score/дистанции при определении ничьи. */
const SCORE_EPS = 1e-9;

/** Участник борьбы: минимальный срез PlayerSnap + боевые атрибуты. */
export interface ContestPlayer {
  id: U16;
  teamId: TeamId;
  pos: { x: number; y: number; z: number };
  /** Скорость, м/с (не используется в score; для вызывающей стороны). */
  vel?: { x: number; y: number; z: number };
  /** Эффективная масса, кг (если задана — приоритетнее mass). */
  effectiveMass?: number;
  /** Масса, кг (альтернатива effectiveMass). */
  mass?: number;
  /** Сила 0..1 (player.json.stats.strength / 99; вне диапазона клампится). */
  strength: number;
  /** Роль (RoleId или строка-расширение, напр. "sweeper_gk"); не влияет на score. */
  role?: string;
}

/** Срез мяча, достаточный для resolveContest (BallSnap совместим). */
export type ContestBall = Pick<BallSnap, "pos" | "vel" | "ownerId" | "lastTouchTeamId">;

export interface ContestOptions {
  /** Радиус борьбы, м (default 0.7). */
  contestedRadius?: number;
}

export interface ContestResult {
  /** Победитель борьбы или undefined (нет борьбы / ничья). */
  winnerId: U16 | undefined;
  /** Новый владелец мяча (undefined — мяч свободен). */
  ownerId: U16 | undefined;
  /** Команда последнего касания (undefined — касания нет / ничья). */
  lastTouchTeamId: TeamId | undefined;
  /** true — 2+ игрока разных команд в радиусе при свободном мяче. */
  contested: boolean;
  /** id участников борьбы в радиусе (в порядке входного списка). */
  participants: U16[];
}

/** Эффективная масса игрока: effectiveMass, иначе mass, иначе 1 (нейтральная). */
export function effectiveMassOf(p: ContestPlayer): number {
  if (typeIs(p.effectiveMass, "number") && math.isfinite(p.effectiveMass)) return math.max(0, p.effectiveMass);
  if (typeIs(p.mass, "number") && math.isfinite(p.mass)) return math.max(0, p.mass);
  return 1;
}

/** score = effectiveMass * clamp(strength, 0, 1). */
export function contestScore(p: ContestPlayer): number {
  const s = math.min(1, math.max(0, p.strength));
  return effectiveMassOf(p) * s;
}

/** Горизонтальная дистанция до мяча (XZ; высота мяча/игрока не влияет на радиус борьбы). */
export function distanceToBallXZ(p: { pos: { x: number; z: number } }, ball: { pos: { x: number; z: number } }): number {
  const dx = p.pos.x - ball.pos.x;
  const dz = p.pos.z - ball.pos.z;
  return math.sqrt(dx * dx + dz * dz);
}

/**
 * Борьба за мяч (contested ball 50/50).
 * Условие борьбы: ball.ownerId === null и 2+ игрока РАЗНЫХ команд в радиусе contestedRadius (<= 0.7 м по XZ).
 * Победитель: max score = effectiveMass * strength.
 * При равенстве score (в пределах 1e-9): 1) ближе к мячу (меньшая дистанция XZ); 2) при равенстве дистанции — ничья
 *   (неразличимые участники): ownerId = null, lastTouchTeamId = null (мяч остаётся свободным).
 * Если борьбы нет (ownerId != null; 0/1 участник; все участники одной команды): возвращается текущее состояние мяча,
 *   winnerId = ball.ownerId (если мяч уже у кого-то) либо null.
 * Чисто, без мутаций входа.
 */
export function resolveContest(ball: ContestBall, players: ContestPlayer[], opts?: ContestOptions): ContestResult {
  const radius = opts?.contestedRadius !== undefined ? opts.contestedRadius : CONTESTED_RADIUS_M;
  const curOwner = ball.ownerId;
  const curLastTouch = ball.lastTouchTeamId;
  if (!isNil(curOwner)) {
    return { winnerId: curOwner, ownerId: curOwner, lastTouchTeamId: !isNil(curLastTouch) ? curLastTouch : undefined, contested: false, participants: [] };
  }
  const participants: U16[] = [];
  const inRadius: ContestPlayer[] = [];
  for (let i = 0; i < players.size(); i++) {
    const p = players[i];
    if (distanceToBallXZ(p, ball) <= radius) {
      participants.push(p.id);
      inRadius.push(p);
    }
  }
  let hasTeam0 = false;
  let hasTeam1 = false;
  for (let i = 0; i < inRadius.size(); i++) {
    if (inRadius[i].teamId === 0) hasTeam0 = true;
    else hasTeam1 = true;
  }
  const contested = hasTeam0 && hasTeam1;
  if (!contested) {
    return { winnerId: undefined, ownerId: undefined, lastTouchTeamId: undefined, contested: false, participants };
  }
  let best = inRadius[0];
  let bestScore = contestScore(best);
  let bestDist = distanceToBallXZ(best, ball);
  let tie = false;
  for (let i = 1; i < inRadius.size(); i++) {
    const p = inRadius[i];
    const sc = contestScore(p);
    const d = distanceToBallXZ(p, ball);
    if (sc > bestScore + SCORE_EPS) {
      best = p;
      bestScore = sc;
      bestDist = d;
      tie = false;
    } else if (math.abs(sc - bestScore) <= SCORE_EPS) {
      // Равный score: решает близость к мячу.
      if (d < bestDist - SCORE_EPS) {
        best = p;
        bestScore = sc;
        bestDist = d;
        tie = false;
      } else if (math.abs(d - bestDist) <= SCORE_EPS) {
        // Равные score и дистанция — ничья.
        tie = true;
      }
    }
  }
  if (tie) {
    return { winnerId: undefined, ownerId: undefined, lastTouchTeamId: undefined, contested: true, participants };
  }
  return { winnerId: best.id, ownerId: best.id, lastTouchTeamId: best.teamId, contested: true, participants };
}

/** Игра высокой ногой: контакт строго ВЫШЕ highFootHeight (default 1.2 м). Ровно 1.2 — не фол. */
export function isHighFoot(contactHeight: number, highFootHeight: number = HIGH_FOOT_HEIGHT_M): boolean {
  return contactHeight > highFootHeight;
}

/** Опции resolveTackleFoul. */
export interface TackleFoulOptions {
  /** Приоритет мяча: если отбор/подкат первым коснулся мяча — фол не свистится. Default true. */
  ballFirstPriority?: boolean;
  /** Высота игры ногой, м (default 1.2). */
  highFootHeight?: number;
}

/** Вход resolveTackleFoul. */
export interface TackleFoulRequest {
  /** Отбор/подкат первым коснулся мяча до контакта с игроком. */
  ballFirstTouched: boolean;
  /** Контакт ногой/подкатом с мячом/соперником выше highFootHeight. */
  highFootContact: boolean;
  /** Высота контакта ноги, м (альтернатива флагу highFootContact). */
  contactHeight?: number;
  opts?: TackleFoulOptions;
}

export interface TackleFoulResult {
  foul: boolean;
  reason: "clean" | "ball_first" | "high_foot" | "foul";
}

/**
 * Решение о фоле отбора.
 * Приоритеты:
 *   1) Высокая нога (highFootContact или контакт выше highFootHeight) — фол всегда (reason "high_foot").
 *   2) ballFirstPriority (default true) и ballFirstTouched — фола нет (reason "ball_first").
 *   3) Контакт с игроком без касания мяча первым (contactHeight <= highFootHeight) — фол (reason "foul").
 *   4) Иначе чисто (reason "clean").
 */
export function resolveTackleFoul(req: TackleFoulRequest, opts?: TackleFoulOptions): TackleFoulResult {
  const merged: TackleFoulOptions = opts ?? req.opts ?? {};
  const ballFirstPriority = merged.ballFirstPriority !== false;
  const highFootHeight = merged.highFootHeight !== undefined ? merged.highFootHeight : HIGH_FOOT_HEIGHT_M;
  const highFoot = req.highFootContact || (req.contactHeight !== undefined && isHighFoot(req.contactHeight, highFootHeight));
  if (highFoot) return { foul: true, reason: "high_foot" };
  if (ballFirstPriority && req.ballFirstTouched) return { foul: false, reason: "ball_first" };
  return { foul: true, reason: "foul" };
}
