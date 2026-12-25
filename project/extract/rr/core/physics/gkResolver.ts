// core/physics/gkResolver.ts — вратарь: foot_save (игра ногой по низкому мячу) и sweeper_keeper (выход либеро из штрафной).
// Чистый детерминированный TS strict, без движков/DOM/Set/Map/RegExp/BigInt/Date.now/math.random.
// Случайность — только Rng (PCG32, core/math/rng.ts), передаваемый параметром (детерминизм реплеев).
import type { Rng } from "../math/rng";
import { pcg32Float } from "../math/rng";

// ───────────────────────────── Пороги (default-значения, явно заданы тикетом) ─────────────────────────────
/** foot_save: мяч низом — высота мяча строго ниже порога, м (default 0.5). */
export const FOOT_SAVE_MAX_BALL_Y_M = 0.5;
/** foot_save: максимальная дистанция мяч—вратарь, м (default 5). */
export const FOOT_SAVE_MAX_DIST_M = 5;
/** foot_save: досягаемость ноги вратаря, м (default 0.9). */
export const FOOT_REACH_M = 0.9;
/** foot_save: вероятность сейва при попадании в досягаемость (default 0.7). */
export const FOOT_SAVE_CHANCE = 0.7;
/** sweeper_keeper: максимальный выход от ворот по X, м (default 18). */
export const SWEEPER_MAX_OUT_DIST_M = 18;
/** sweeper_keeper: имя роли-либеро (строка-расширение RoleId; shared/contracts.ts не меняется). */
export const SWEEPER_GK_ROLE = "sweeper_gk";

/** Запрос foot_save. */
export interface FootSaveRequest {
  /** Горизонтальная дистанция мяч — вратарь (XZ), м. */
  distM: number;
  /** Высота центра мяча от земли, м. */
  ballY: number;
  /** Переопределение порога высоты (default FOOT_SAVE_MAX_BALL_Y_M = 0.5). */
  maxBallY?: number;
  /** Переопределение максимальной дистанции (default FOOT_SAVE_MAX_DIST_M = 5). */
  maxDistM?: number;
  /** Переопределение досягаемости ноги (default FOOT_REACH_M = 0.9). */
  reachM?: number;
  /** Переопределение вероятности сейва (default FOOT_SAVE_CHANCE = 0.7). */
  chance?: number;
}

/** Результат foot_save. */
export interface FootSaveResult {
  /** Вратарь пробует сыграть ногой: мяч низом (ballY < 0.5) и дистанция <= 5 м. */
  attempted: boolean;
  /** Мяч в досягаемости ноги (distM <= reachM) и бросок rng успешен (u < chance). */
  saved: boolean;
  /** Досягаемость ноги, м. */
  reachM: number;
  /** Вероятность сейва при попадании в досягаемость. */
  chance: number;
}

/**
 * foot_save: мяч низом (ballY < 0.5 м) и distM <= 5 м → вратарь пробует сыграть ногой.
 * Сейв: мяч в пределах досягаемости (distM <= 0.9 м) И бросок rng < chance (0.7).
 * rng потребляется ТОЛЬКО когда attempted && distM <= reachM (детерминизм).
 * Если rng не передан — fallback PCG32 seed 0.
 */
export function resolveFootSave(req: FootSaveRequest, rng?: Rng): FootSaveResult {
  const maxBallY = req.maxBallY !== undefined ? req.maxBallY : FOOT_SAVE_MAX_BALL_Y_M;
  const maxDistM = req.maxDistM !== undefined ? req.maxDistM : FOOT_SAVE_MAX_DIST_M;
  const reachM = req.reachM !== undefined ? req.reachM : FOOT_REACH_M;
  const chance = req.chance !== undefined ? req.chance : FOOT_SAVE_CHANCE;
  const attempted = req.distM >= 0 && req.ballY >= 0 && req.ballY < maxBallY && req.distM <= maxDistM;
  if (!attempted) return { attempted: false, saved: false, reachM, chance };
  if (req.distM > reachM) return { attempted: true, saved: false, reachM, chance };
  const r = rng !== undefined ? rng : pcg32Float(0);
  const u = r();
  const p = math.min(1, math.max(0, chance));
  return { attempted: true, saved: u < p, reachM, chance };
}

/** Запрос sweeper_keeper. */
export interface SweeperRequest {
  /** Роль вратаря (строка; "sweeper_gk" — либеро-вратарь). */
  role: string;
  /** Позиция вратаря (X — длина, Z — ширина), м. */
  gkPos: { x: number; z: number };
  /** X линии своих ворот (goal.line_x = ±field.half_x), м. */
  goalLineX: number;
  /** Мяч (X, Z), м. */
  ballPos: { x: number; z: number };
  /** Ближайший нападающий соперника: позиция и скорость, м/с. */
  attacker: { pos: { x: number; z: number }; speed: number };
  /** Скорость вратаря, м/с. */
  gkSpeed: number;
  /** Максимальный выход ОТ ВОРОТ (от goalLineX) по X, м (default 18). */
  maxOutDistM?: number;
  /** Запас времени вратаря, с: rush, если t_gk + marginS < t_att (default 0; goalkeeper.ts передаёт gk_rush_margin_s). */
  marginS?: number;
}

export interface SweeperResult {
  rush: boolean;
  targetX: number;
  targetZ: number;
  reason: "in_box" | "out_of_range" | "too_slow" | "not_sweeper";
}

function dist2(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return math.sqrt(dx * dx + dz * dz);
}

/** Расстояние выхода от линии ворот по X (модуль), м. */
export function outDistFromGoal(goalLineX: number, x: number): number {
  return math.abs(x - goalLineX);
}

/**
 * sweeper_keeper: выход либеро-вратаря из зоны у своих ворот.
 * Конвенция: вратарь у своих ворот на goalLineX (например -52.5); «выход» = |x - goalLineX|.
 * Приоритеты причин:
 *   1) role !== "sweeper_gk" → not_sweeper (rush=false, цель = текущая позиция вратаря).
 *   2) Выход до мяча от ворот > maxOutDistM (18) → out_of_range.
 *   3) Время добегания: t_gk = dist(gk, ball)/gkSpeed, t_att = dist(attacker, ball)/attacker.speed.
 *      Если не t_gk + marginS < t_att → too_slow.
 *   4) Иначе rush=true; цель — ball (X, Z), при этом X не дальше maxOutDistM от ворот и не ближе текущей позиции вратаря.
 */
export function shouldSweeperRush(req: SweeperRequest): SweeperResult {
  const maxOutDistM = req.maxOutDistM !== undefined ? req.maxOutDistM : SWEEPER_MAX_OUT_DIST_M;
  const marginS = req.marginS !== undefined ? req.marginS : 0;
  const stay = (reason: SweeperResult["reason"]): SweeperResult => ({
    rush: false,
    targetX: req.gkPos.x,
    targetZ: req.gkPos.z,
    reason,
  });
  if (req.role !== SWEEPER_GK_ROLE) return stay("not_sweeper");
  const ballOut = outDistFromGoal(req.goalLineX, req.ballPos.x);
  if (ballOut > maxOutDistM) return stay("out_of_range");
  const gkSpeed = math.max(1e-6, req.gkSpeed);
  const attSpeed = math.max(1e-6, req.attacker.speed);
  const tGk = dist2(req.gkPos.x, req.gkPos.z, req.ballPos.x, req.ballPos.z) / gkSpeed;
  const tAtt = dist2(req.attacker.pos.x, req.attacker.pos.z, req.ballPos.x, req.ballPos.z) / attSpeed;
  if (!(tGk + marginS < tAtt)) return stay("too_slow");
  const dirSign = req.goalLineX < 0 ? 1 : -1; // «в поле» от своих ворот
  const maxX = req.goalLineX + dirSign * maxOutDistM;
  let targetX = req.ballPos.x;
  if (dirSign > 0) {
    targetX = math.min(targetX, maxX);
    targetX = math.max(targetX, req.gkPos.x);
  } else {
    targetX = math.max(targetX, maxX);
    targetX = math.min(targetX, req.gkPos.x);
  }
  return { rush: true, targetX, targetZ: req.ballPos.z, reason: "in_box" };
}
