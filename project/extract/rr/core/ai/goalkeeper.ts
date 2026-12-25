// core/ai/goalkeeper.ts — простой ИИ вратаря: hold_line / foot_save / sweeper_rush / dive.
// Интегрирует core/physics/gkResolver.ts (foot_save + sweeper_keeper). Чистый TS strict, без движков/DOM.
// Числа — из match.json.ai (gk_bisector_step_out, gk_bisector_k, gk_forecast_horizon_s, gk_rush_margin_s) и gkResolver (пороги).
import type { Rng } from "../math/rng";
import type { GkBuildUp } from "./styleSelector";
import {
  FOOT_SAVE_MAX_BALL_Y_M,
  FOOT_SAVE_MAX_DIST_M,
  SWEEPER_GK_ROLE,
  outDistFromGoal,
  resolveFootSave,
  shouldSweeperRush,
} from "../physics/gkResolver";

/** Срез match.json.ai, нужный вратарю (числа из конфига). */
export interface GkAiConfig {
  gk_bisector_step_out?: [number, number];
  gk_bisector_k?: number;
  gk_forecast_horizon_s?: number;
  gk_rush_margin_s?: number;
}

/** Запрос решения вратаря. */
export interface GkDecisionRequest {
  /** Роль вратаря: "GK" | "sweeper_gk" (строка). */
  role: string;
  /** Позиция вратаря (X, Z), м. */
  gkPos: { x: number; z: number };
  /** X линии своих ворот (goal.line_x = ±field.half_x), м. */
  goalLineX: number;
  /** Скорость вратаря, м/с. */
  gkSpeed: number;
  /** Мяч: позиция и скорость, м / м/с. */
  ball: { pos: { x: number; y: number; z: number }; vel: { x: number; y: number; z: number } };
  /** Ближайший нападающий соперника: позиция, скорость. */
  attacker: { pos: { x: number; z: number }; speed: number };
  /** Конфиг match.json.ai (опционально; дефолты — нынешний match.json.ai). */
  ai?: GkAiConfig;
  /** Центр ворот по Z (default 0). */
  goalCenterZ?: number;
  /** Полуширина ворот (default 3.66 = 7.32/2 из match.json.goal_option_11v11). */
  goalHalfWidth?: number;
  /** AI-08: розыгрыш стиля (§1.3) — sweeper-поведение даже при роли "GK". */
  buildUp?: GkBuildUp;
  /** AI-08: идентификатор формата (§13.3: sweeper_hold «полно» — только11v11). */
  formatId?: string;
  /** AI-08: глубина своей штрафной, м (penalty_box[0]; контроль штрафной §13.2). */
  boxDepthM?: number;
  /** AI-08 (§13.2): мяч за линией обороны (ближе к воротам, чем самый глубокий полевой) —
   *  условие перехвата забросов для style-driven sweeper. */
  ballBehindLine?: boolean;
}

export type GkDecisionKind = "hold_line" | "foot_save" | "sweeper_rush" | "dive" | "cross_claim" | "sweeper_hold";

export interface GkDecision {
  action: GkDecisionKind;
  /** Целевая точка действия/позиции (X, Z), м. */
  targetX: number;
  targetZ: number;
  /** Сейв ногой состоялся (только для foot_save). */
  saved?: boolean;
  /** Причина выхода (для sweeper_rush). */
  reason?: "in_box" | "out_of_range" | "too_slow" | "not_sweeper";
}

/** Дефолты match.json.ai (если ai не переданы). */
export const GK_AI_DEFAULTS: Required<GkAiConfig> & { goalHalfWidth: number } = {
  gk_bisector_step_out: [1.4, 2.4],
  gk_bisector_k: 0.035,
  gk_forecast_horizon_s: 1.5,
  gk_rush_margin_s: 0.15,
  goalHalfWidth: 3.66,
};

/** Радиус угрозы от ворот (м): дальше — бисектриса без реакции на прогноз. */
export const GK_THREAT_RANGE_M = 20;
/** Доп. радиус для dive от step_out[1] (м): мяч в пределах этой зоны от вратаря при верховом ударе. */
export const GK_DIVE_EXTRA_RANGE_M = 6;
/** AI-08 (§13.2): контроль штрафной при навесах — зеркало player.json gk (cross_claim_height/radius). */
export const GK_CROSS_CLAIM_HEIGHT_M = 2.15;
export const GK_CROSS_CLAIM_RADIUS_M = 1.5;
/** AI-08 (§13.2): зона удержания sweeper-keeper —20–30 м от ворот («полно»,11v11). */
export const GK_SWEEPER_HOLD_MIN_M = 20;
export const GK_SWEEPER_HOLD_MAX_M = 30;

function distXZ(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return math.sqrt(dx * dx + dz * dz);
}

/**
 * Решение ИИ вратаря (порядок приоритетов):
 *   1) foot_save: мяч низом (y < 0.5) и в 5 м → resolveFootSave; если attempted && saved → "foot_save" (точка = мяч).
 *   2) sweeper_rush: role === "sweeper_gk" и shouldSweeperRush (зона 18 м от ворот, t_gk + gk_rush_margin_s < t_att) → "sweeper_rush".
 *   3) dive: верховой/дальний удар в створ: прогноз мяча на gk_forecast_horizon_s (ball + vel*t), |forecast.z| <= goalHalfWidth,
 *      мяч летит к нашим воротам (vel.x * dirSign < 0), мяч в зоне угрозы <= 20 м от ворот и не дальше step_out[1] + 6 м от вратаря → "dive" (цель по Z — прогноз).
 *   4) hold_line: выход от ворот на step_out (середина gk_bisector_step_out) и смещение по Z к биссектрисе мяч—центр ворот (вес gk_bisector_k).
 */
export function decideGkAction(req: GkDecisionRequest, rng?: Rng): GkDecision {
  const ai = req.ai ?? {};
  const stepOut = ai.gk_bisector_step_out ?? GK_AI_DEFAULTS.gk_bisector_step_out;
  const bisK = ai.gk_bisector_k !== undefined ? ai.gk_bisector_k : GK_AI_DEFAULTS.gk_bisector_k;
  const horizon = ai.gk_forecast_horizon_s !== undefined ? ai.gk_forecast_horizon_s : GK_AI_DEFAULTS.gk_forecast_horizon_s;
  const rushMargin = ai.gk_rush_margin_s !== undefined ? ai.gk_rush_margin_s : GK_AI_DEFAULTS.gk_rush_margin_s;
  const centerZ = req.goalCenterZ !== undefined ? req.goalCenterZ : 0;
  const halfW = req.goalHalfWidth !== undefined ? req.goalHalfWidth : GK_AI_DEFAULTS.goalHalfWidth;
  const dirSign = req.goalLineX < 0 ? 1 : -1; // «в поле» от своих ворот
  const ballDist = distXZ(req.gkPos.x, req.gkPos.z, req.ball.pos.x, req.ball.pos.z);
  const ballY = req.ball.pos.y;
  // AI-08 (§13): sweeper-keeper активен либо ролью (AI-05), либо gkBuildUp стиля (§1.3).
  const sweeperActive = req.role === SWEEPER_GK_ROLE || req.buildUp === "sweeper";
  const boxDepth = req.boxDepthM !== undefined ? req.boxDepthM : 12;

  // 1) foot_save: низовой мяч в пределах 5 м.
  if (ballDist <= FOOT_SAVE_MAX_DIST_M && ballY < FOOT_SAVE_MAX_BALL_Y_M) {
    const fs = resolveFootSave({ distM: ballDist, ballY }, rng);
    if (fs.attempted && fs.saved) {
      return { action: "foot_save", targetX: req.ball.pos.x, targetZ: req.ball.pos.z, saved: true };
    }
  }

  // 2) sweeper_keeper: выход либеро. AI-08 (§13.2): стиль-сweeper (gkBuildUp) перехватывает
  // только забросы ЗА линией обороны; роль sweeper_gk (AI-05) — прежняя широкая зона18 м (M08).
  if (sweeperActive) {
    const styleOnly = req.role !== SWEEPER_GK_ROLE;
    if (!styleOnly || req.ballBehindLine === true) {
      const sw = shouldSweeperRush({
        role: SWEEPER_GK_ROLE,
        gkPos: req.gkPos,
        goalLineX: req.goalLineX,
        ballPos: { x: req.ball.pos.x, z: req.ball.pos.z },
        attacker: req.attacker,
        gkSpeed: req.gkSpeed,
        marginS: rushMargin,
      });
      if (sw.rush) {
        return { action: "sweeper_rush", targetX: sw.targetX, targetZ: sw.targetZ, reason: sw.reason };
      }
    }
  }

  // 3) dive: верховой/дальний удар летит в створ — прогноз на horizon.
  const fz = req.ball.pos.z + req.ball.vel.z * horizon;
  const towardGoal = req.ball.vel.x * dirSign < 0;
  const forecastInGoal = math.abs(fz - centerZ) <= halfW;
  const ballNearGoal = outDistFromGoal(req.goalLineX, req.ball.pos.x) <= GK_THREAT_RANGE_M;
  if (forecastInGoal && towardGoal && ballNearGoal && ballY >= FOOT_SAVE_MAX_BALL_Y_M && ballDist <= stepOut[1] + GK_DIVE_EXTRA_RANGE_M) {
    return { action: "dive", targetX: req.gkPos.x, targetZ: fz };
  }

  // 3b) AI-08 (§13.2): контроль штрафной при навесах — воздушный мяч в штрафной, достижимый
  // за horizon и не выше cross_claim_height (2.15 м); приоритет ниже dive (удар в створ — сейв).
  const fcx = req.ball.pos.x + req.ball.vel.x * horizon;
  const fcy = req.ball.pos.y + req.ball.vel.y * horizon;
  const inBox = outDistFromGoal(req.goalLineX, req.ball.pos.x) <= boxDepth;
  const claimReach = req.gkSpeed * horizon + GK_CROSS_CLAIM_RADIUS_M;
  if (ballY >= 1.0 && inBox && fcy <= GK_CROSS_CLAIM_HEIGHT_M && distXZ(req.gkPos.x, req.gkPos.z, fcx, fz) <= claimReach) {
    return { action: "cross_claim", targetX: fcx, targetZ: fz };
  }

  // 3c) AI-08 (§13.2/§13.3): sweeper-keeper держится20–30 м от ворот при далёком мяче.
  // «Полно» (удержание) — только11v11; в3v3/5v5 — упрощённый режим (без удержания, только rush).
  const ballOut = outDistFromGoal(req.goalLineX, req.ball.pos.x);
  if (sweeperActive && req.formatId === "11v11" && ballOut > GK_THREAT_RANGE_M) {
    const holdOut = math.min(GK_SWEEPER_HOLD_MAX_M, math.max(GK_SWEEPER_HOLD_MIN_M, ballOut * 0.7));
    const dzH = req.ball.pos.z - centerZ;
    const dGoalH = math.max(1e-6, distXZ(req.ball.pos.x, req.ball.pos.z, req.goalLineX, centerZ));
    const wH = math.min(1, (bisK * dGoalH) / (1 + bisK * dGoalH));
    return { action: "sweeper_hold", targetX: req.goalLineX + dirSign * holdOut, targetZ: centerZ + dzH * wH };
  }

  // 4) hold_line: выход от ворот на step_out (середина диапазона) + смещение по Z к биссектрисе.
  const stepOutM = stepOut[0] + (stepOut[1] - stepOut[0]) * 0.5;
  const targetX = req.goalLineX + dirSign * stepOutM;
  const dz = req.ball.pos.z - centerZ;
  const dGoal = math.max(1e-6, distXZ(req.ball.pos.x, req.ball.pos.z, req.goalLineX, centerZ));
  const w = math.min(1, (bisK * dGoal) / (1 + bisK * dGoal));
  const targetZ = centerZ + dz * w;
  return { action: "hold_line", targetX, targetZ };
}
