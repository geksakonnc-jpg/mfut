// core/ai/AiSystem.ts — M08 (AI-03): ИИ ботов (botTick) вынесен из MatchSim.ts.
// Решения: стили (selectAiStyle), роли — GK через decideGkAction (hold_line / foot_save / sweeper_rush / dive),
// utility-выбор (удар/пас/пресс/открытие/подбор), chaser + анти-стая (двойной пресс, разнесение линий,
// открытие в ширину). Детерминизм: botHash вместо RNG; rng foot_save = pcg32Float(botHash(tick, id)).
// Числа — из config/*.json (через cfg) и CachedPlayerPhysics; без движков/DOM/IO.
import {
  type Command,
  type TeamId,
  type Vec3,
} from "../../shared/contracts";
import type { ImmutableConfig } from "../config/types";
import { imul32 } from "../../shared/luau";
import { pcg32Float } from "../math/rng";
import { clamp } from "../math/mathx";
import type { MoveInput } from "../sim/Locomotion";
import {
  ALL_PRESS_TRIGGERS,
  clubDnaProfile,
  coachPresetProfile,
  effectiveAdaptedProfile,
  effectiveGkBuildUp,
  normalizeAiStyleId,
  normalizeClubId,
  morphParamsFor,
  normalizeCoachId,
  possessionHoldCount,
  possessionHoldDepthM,
  restDefenceSpecFor,
  selectAiStyle,
  stylePressAvailable,
  type AiDifficulty,
  type AiStyleId,
  type AiStyleProfile,
  type SelectStyleOptions,
} from "./styleSelector";
import { decideGkAction } from "./goalkeeper";
import {
  dist2D,
  findPlayerById,
  resolveMatchConfig,
  withHalfAttackDir,
  type MatchBotInput,
  type MatchOptions,
  type MatchPlayer,
  type MatchState,
} from "../sim/MatchSim";

function microOf(state: MatchState, id: number): number {
  // Детерминированная «фаза» игрока без RNG: id и тик.
  return (state.tick + id * 13) % 17;
}

function normalizeAiDifficulty(raw: unknown): AiDifficulty | undefined {
  if (raw === "easy" || raw === "normal" || raw === "hard") return raw;
  return undefined;
}

/** Детерминированный целочисленный хэш (без RNG) для вероятностных гейтов бота. */
function botHash(a: number, b: number): number {
  let h = imul32(((a + 1) | 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  h = (h ^ ((b * 131 + 17) | 0)) >>> 0;
  h = imul32(h, 0xc2b2ae35) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  return h;
}

/** Детерминированное отклонение направления удара/паса от errorMult (сложность). */
function applyAimError(dir: Vec3, errorMult: number, tick: number, id: number): Vec3 {
  if (dir.x === 0 && dir.z === 0) return dir;
  const strength = math.max(0, errorMult - 0.35) * 0.16;
  if (strength <= 0) return dir;
  const signed = (botHash(tick * 73 + id * 37, id * 11 + tick) % 2001) / 1000 - 1;
  const ang = signed * strength;
  if (ang === 0) return dir;
  const c = math.cos(ang);
  const s = math.sin(ang);
  return { x: dir.x * c - dir.z * s, y: 0, z: dir.x * s + dir.z * c };
}

// === AI-07-шаг2 (TACTICS §12): контрпрессинг — фазы и cover-shadow геометрия ===

/**
 * Фаза контрпрессинга по возрасту окна от потери (TACTICS §12.1):
 * 0 — выкл (нет потери/окно вышло/стиль с counterPressTicks=0), 1–4 — W1–W4.
 * Окна: W1 [0,60), W2 [60,180), W3 [120,240) (перекрываются), W4 [240,360) — таймер один.
 */
export function counterPressPhase(ageTicks: number, counterPressTicks: number): number {
  if (counterPressTicks <= 0 || ageTicks < 0 || ageTicks >= counterPressTicks) return 0;
  if (ageTicks < 60) return 1;
  if (ageTicks < 180) return 2;
  if (ageTicks < 240) return 3;
  return 4;
}

/** T-COACH1-шаг2 (coaches/2 A1 Рангник: «отбор → удар в течение10 с» = transition_deadline):
 *  окно перехода: активно, пока age от потери (lostTick — [ДОПУЩЕНИЕ]: отбор обычно в первые секунды)
 *  < transitionShotTicks;0 = выкл. Клэмп окна — §12.1 (0–360) при чтении профиля. */
export function transitionShotActive(transAgeTicks: number, transitionShotTicks: number): boolean {
  return transitionShotTicks > 0 && transAgeTicks >= 0 && transAgeTicks < transitionShotTicks;
}

/** T-COACH1-шаг3а (coaches/8 A2): доступность пространственного триггера формату и стилю.
 *  §12.6: pass_back — все форматы; isolated_fullback — только где есть ФБ-роли (5v5/11v11);
 *  pass_square — все [ДОПУЩЕНИЕ]. Стиль — через profile.pressTriggers (все-триггеры: ALL). */
export function spatialTriggerAvailable(
  kind: number,
  profile: { pressTriggers: readonly string[] },
  formatId: string,
): boolean {
  if (kind === 1) {
    // pass_back — старый канал: presence в стилевом списке.
    for (let i = 0; i < profile.pressTriggers.size(); i++) {
      if (profile.pressTriggers[i] === "pass_back") return true;
    }
    return false;
  }
  if (kind === 2 || kind === 3) {
    if (kind === 3 && formatId === "3v3") return false; // ФБ-ролей в3v3 нет
    // Пространственные — только у «все-триггерных» стилей (§12.7 all: pressTriggers == ALL).
    return profile.pressTriggers.size() === ALL_PRESS_TRIGGERS.size();
  }
  return false;
}

/** §12.3: cover shadow — точка на линии ball→target на расстоянии radius от target (со стороны мяча). */
export function computeCoverShadow(ball: { x: number; z: number }, target: { x: number; z: number }, radius: number): { x: number; z: number } {
  const dx = ball.x - target.x;
  const dz = ball.z - target.z;
  const d = math.sqrt(dx * dx + dz * dz);
  if (d < 1e-9) return { x: target.x, z: target.z };
  const t = math.min(radius, d) / d;
  return { x: target.x + dx * t, z: target.z + dz * t };
}

/** §12.3: перекрыт ли адресат — defender в радиусе coverShadowRadius от shadow-точки. */
export function isCovered(defender: { x: number; z: number }, shadow: { x: number; z: number }, radius: number): boolean {
  const dx = defender.x - shadow.x;
  const dz = defender.z - shadow.z;
  return dx * dx + dz * dz <= radius * radius;
}

// === AI-07-шаг3 (TACTICS §12.4/§12.6, БЗ 2.26) ===

/** Зона loss-line (БЗ 2.26 A3б): потеря в финальной трети направления атаки → авто-counterpress;
 *  потеря вне зоны → возврат в блок. Экспорт — для MatchSim.finish и unit-теста. */
export function lossLineZone(ballX: number, dirSign: number, halfX: number): boolean {
  return ballX * dirSign >= halfX / 3;
}

/** Count-behind-ball (БЗ 2.26 A3а): сколько полевых игроков команды позади мяча (GK не считается). */
export function countBehindBall(
  players: Array<{ id: number; teamId: number; role: string; pos: { x: number } }>,
  teamId: number,
  ballX: number,
  dirSign: number,
): number {
  let n = 0;
  for (let i = 0; i < players.size(); i++) {
    const q = players[i];
    if (q.teamId !== teamId || q.role === "GK") continue;
    if (q.pos.x * dirSign < ballX * dirSign) n += 1;
  }
  return n;
}

/** Rest-attack (БЗ 2.26 A5): id binder — самый продвинутый полевой игрок команды
 *  (при равенстве прогресса — центральнее); GK исключён. */
// ─────────── T-COACH1-шаг3в-б б2: ман-опека (2.25.16/17/23) ───────────

export interface ManMarkAssignment {
  markerId: number;
  oppId: number;
  targetX: number;
  targetZ: number;
}

/** Раскладка man-mark на тик (детерминировано: маркеры DEF/MID по id, опекаемые non-GK,
 *  greedy «ближайший незанятый», tie → меньший oppId). spareCenterBack → DEF с max id
 *  вне опеки (свободный ЦЗ). Упрощение [ДОПУЩЕНИЕ]: роли только GK/DEF/MID/FWD. */
export function computeManMarks(
  players: ReadonlyArray<{ id: number; teamId: number; role: string; pos: { x: number; z: number } }>,
  profiles: [AiStyleProfile, AiStyleProfile],
): ManMarkAssignment[] {
  const out: ManMarkAssignment[] = [];
  for (let team = 0; team < 2; team++) {
    const prof = profiles[team];
    if (prof.manMarking !== true) continue;
    let markers: Array<{ id: number; role: string; pos: { x: number; z: number } }> = [];
    for (let i = 0; i < players.size(); i++) {
      const q = players[i];
      if (q.teamId !== team) continue;
      if (q.role === "DEF" || q.role === "MID") markers.push({ id: q.id, role: q.role, pos: q.pos });
    }
    if (prof.spareCenterBack === true) {
      let spareId = -1;
      let maxId = -1;
      for (let i = 0; i < markers.size(); i++) {
        const m = markers[i];
        if (m.role === "DEF" && m.id > maxId) {
          maxId = m.id;
          spareId = m.id;
        }
      }
      if (spareId >= 0) {
        const kept: Array<{ id: number; role: string; pos: { x: number; z: number } }> = [];
        for (let i = 0; i < markers.size(); i++) if (markers[i].id !== spareId) kept.push(markers[i]);
        markers = kept;
      }
    }
    markers.sort((a, b) => a.id < b.id); // rbxtsc: boolean-компаратор
    const opp: Array<{ id: number; pos: { x: number; z: number } }> = [];
    for (let i = 0; i < players.size(); i++) {
      const q = players[i];
      if (q.teamId === team || q.role === "GK") continue;
      opp.push({ id: q.id, pos: q.pos });
    }
    opp.sort((a, b) => a.id < b.id); // rbxtsc: boolean-компаратор
    const taken: boolean[] = [];
    for (let i = 0; i < opp.size(); i++) taken.push(false);
    for (let mi = 0; mi < markers.size(); mi++) {
      const m = markers[mi];
      let best = -1;
      let bestD = math.huge;
      for (let oi = 0; oi < opp.size(); oi++) {
        if (taken[oi]) continue;
        const mdx = m.pos.x - opp[oi].pos.x;
        const mdz = m.pos.z - opp[oi].pos.z;
        const d = math.sqrt(mdx * mdx + mdz * mdz);
        if (d < bestD) {
          bestD = d;
          best = oi;
        }
      }
      if (best >= 0) {
        taken[best] = true;
        out.push({ markerId: m.id, oppId: opp[best].id, targetX: opp[best].pos.x, targetZ: opp[best].pos.z });
      }
    }
  }
  return out;
}

export function restAttackBinderId(
  players: Array<{ id: number; teamId: number; role: string; pos: { x: number; z: number } }>,
  teamId: number,
  dirSign: number,
): number {
  let best = -1;
  let bestProg = -math.huge;
  let bestAbsZ = math.huge;
  for (let i = 0; i < players.size(); i++) {
    const q = players[i];
    if (q.teamId !== teamId || q.role === "GK") continue;
    const prog = q.pos.x * dirSign;
    const absZ = math.abs(q.pos.z);
    if (prog > bestProg || (prog === bestProg && absZ < bestAbsZ)) {
      best = q.id;
      bestProg = prog;
      bestAbsZ = absZ;
    }
  }
  return best;
}

/** QA (БЗ 2.26 A4): достаёт ли один из защитников до канального паса за passSec при defSpeed (м/с).
 *  «Длинный в канал при 2+1 vs иммунитет 5+1» — сценарий проверяется на структурах защитников. */
export function isChannelCovered(
  defenders: Array<{ x: number; z: number }>,
  target: { x: number; z: number },
  passSec: number,
  defSpeed: number,
): boolean {
  const reach = passSec * defSpeed;
  for (let i = 0; i < defenders.size(); i++) {
    const d = defenders[i];
    const dx = d.x - target.x;
    const dz = d.z - target.z;
    if (dx * dx + dz * dz <= reach * reach) return true;
  }
  return false;
}

function makeCmd(playerId: number, commandType: string, dir: Vec3, charge: number, tick: number, seq: number): Command {
  return { playerId, type: commandType, dir: { x: dir.x, y: 0, z: dir.z }, charge, tick, seq };
}

function norm2D(x: number, z: number): Vec3 {
  const l = math.sqrt(x * x + z * z);
  if (l < 1e-9) return { x: 0, y: 0, z: 0 };
  return { x: x / l, y: 0, z: z / l };
}

/**
 * Детерминированный бот (Bot vs Bot) для 3v3/5v5/11v11:
 * владеющий ведёт мяч к воротам соперника и бьёт/пасёт, остальные открываются/прессингуют.
 */

// === M12-шаг3 (B1-5): реакция ИИ на активные мутанты ===
export interface AiTeamMut {
  speedBurst: boolean;
  powerShot: boolean;
}
export interface AiMutations {
  own: AiTeamMut;
  opp: AiTeamMut;
  giantGk: boolean;
  lowGrav: boolean;
}

/** Окно мутанта покрывает tick ([tickStart, tickEnd)): speed_burst/power_shot —
 *  командные (по teamId: своя/чужая), giant_gk/low_gravity — среда для обеих сторон.
 *  big_ball — кинофизика (без реакции ИИ); sticky_ball — без реакции (роль дриблинга
 *  не меняет решения о позиции/ударе). Экспорт — для unit-теста m12.aiReaction. */
export function readAiMutations(state: MatchState, teamId: TeamId): AiMutations {
  const out: AiMutations = {
    own: { speedBurst: false, powerShot: false },
    opp: { speedBurst: false, powerShot: false },
    giantGk: false,
    lowGrav: false,
  };
  const muts = state.mutations !== undefined ? state.mutations : [];
  const t = state.tick;
  for (let i = 0; i < muts.size(); i++) {
    const mu = muts[i];
    if (t < mu.tickStart || t >= mu.tickEnd) continue;
    if (mu.mutationId === "giant_gk") out.giantGk = true;
    else if (mu.mutationId === "low_gravity") out.lowGrav = true;
    else if (mu.mutationId === "speed_burst" || mu.mutationId === "power_shot") {
      const tgt = mu.teamId === teamId ? out.own : out.opp;
      if (mu.mutationId === "speed_burst") tgt.speedBurst = true;
      else tgt.powerShot = true;
    }
  }
  return out;
}

export function botTick(state: MatchState, cfg: ImmutableConfig, opts?: MatchOptions): MatchBotInput {
  // M09 #15: боты читают attackDir производным от тайма (flip во 2-м тайме).
  const rc = withHalfAttackDir(resolveMatchConfig(cfg, opts), state.half);
  const mutsByTeam: [AiMutations, AiMutations] = [readAiMutations(state, 0), readAiMutations(state, 1)];
  const moves: Record<number, MoveInput> = {};
  const cmds: Command[] = [];
  const heldOwner = state.ball.state === "held" ? findPlayerById(state.players, state.ball.ownerId) : undefined;
  const ownerTeam: TeamId | undefined = heldOwner !== undefined ? heldOwner.teamId : state.ball.lastTouchTeamId;
  const minute = math.floor(state.clock.elapsedTicks / 60 / 60);
  const profileFor = (team: TeamId): AiStyleProfile => {
    const styleId = normalizeAiStyleId(opts?.aiStyles?.[team]);
    const perTeam = normalizeAiDifficulty(opts?.aiDifficulties?.[team]);
    const difficulty = perTeam !== undefined ? perTeam : normalizeAiDifficulty(opts?.aiDifficulty);
    const so: SelectStyleOptions = { scoreDiff: state.score[team] - state.score[1 - team], minute };
    if (styleId !== undefined) so.styleId = styleId;
    if (difficulty !== undefined) so.difficulty = difficulty;
    // T-COACH1-шаг3б (2.28 A1): club-DNA-пресет клуба поверх стиля/школы (по командам).
    const withClub = clubDnaProfile(selectAiStyle(cfg, so), normalizeClubId(opts?.aiClubs?.[team]));
    // T-COACH1-шаг3в-в (2.28 A2): тренер-философия поверх ДНК (клуб → тренер → адаптация).
    const withCoach = coachPresetProfile(withClub, normalizeCoachId(opts?.aiCoaches?.[team]));
    // T-COACH1-шаг3в-а (2.25.15 A1): адаптация-словарь — вариант под стиль соперника.
    // self-match (стили совпали) → без адаптации: варианты контрастны по определению («под
    // другого соперника»), иначе ломаются канон-гейты botStyles (3)(4).
    let oppStyle: AiStyleId | undefined;
    if (opts?.aiStyles !== undefined && opts.aiStyles[team] !== opts.aiStyles[1 - team]) {
      oppStyle = normalizeAiStyleId(opts.aiStyles[1 - team]);
    }
    return effectiveAdaptedProfile(withCoach, oppStyle);
  };
  const profiles: [AiStyleProfile, AiStyleProfile] = [profileFor(0), profileFor(1)];
  // T-COACH1-б2: раскладка ман-опеки на тик (пусто, если никто не manMarking).
  const manMarks = computeManMarks(state.players, profiles);
  let seq = 1;
  for (let i = 0; i < state.players.size(); i++) {
    const p = state.players[i];
    const dirSign = rc.attackDir[p.teamId];
    const ownGoalX = -rc.halfX * dirSign;
    const oppGoalX = rc.halfX * dirSign;
    const ball = state.ball;
    const mut = p.teamId === 1 ? mutsByTeam[1] : mutsByTeam[0];
    let mx = 0;
    let mz = 0;
    let sprint = false;
    const isOwner = heldOwner !== undefined && heldOwner.id === p.id;

    if (p.role === "GK") {
      // M08: решения вратаря — decideGkAction (hold_line / foot_save / sweeper_rush / dive).
      // gk_bisector/forecast/rush-числа: GK_AI_DEFAULTS сверены с match.json.ai (1.4/2.4, 0.035, 1.5, 0.15).
      let attX = ball.pos.x;
      let attZ = ball.pos.z;
      let attSpeed = 0;
      let attDist = math.huge;
      for (let k = 0; k < state.players.size(); k++) {
        const q = state.players[k];
        if (q.teamId === p.teamId) continue;
        const dq = dist2D(q.pos, ball.pos);
        if (dq < attDist) {
          attDist = dq;
          attX = q.pos.x;
          attZ = q.pos.z;
          attSpeed = math.sqrt(q.vel.x * q.vel.x + q.vel.z * q.vel.z);
        }
      }
      // AI-08 (§13.2): мяч за линией обороны — ближе к нашим воротам, чем самый глубокий полевой.
      let deepestOut = math.huge;
      for (let k = 0; k < state.players.size(); k++) {
        const q = state.players[k];
        if (q.teamId !== p.teamId || q.role === "GK") continue;
        const outQ = (q.pos.x - ownGoalX) * dirSign;
        if (outQ < deepestOut) deepestOut = outQ;
      }
      const ballOutOwn = (ball.pos.x - ownGoalX) * dirSign;
      const decision = decideGkAction(
        {
          role: p.role,
          gkPos: { x: p.pos.x, z: p.pos.z },
          goalLineX: ownGoalX,
          gkSpeed: p.profile.v_max,
          ball: { pos: ball.pos, vel: ball.vel },
          attacker: { pos: { x: attX, z: attZ }, speed: attSpeed },
          goalHalfWidth: rc.goalHalfWidth,
          // AI-08 (§13): розыгрыш/удержание по gkBuildUp + лимиты форматов §13.3.
          buildUp: profiles[p.teamId].gkBuildUp,
          formatId: state.formatId,
          boxDepthM: rc.format.format.penalty_box[0],
          ballBehindLine: ballOutOwn < deepestOut,
        },
        pcg32Float(botHash(state.tick, p.id)),
      );
      mx = decision.targetX - p.pos.x;
      mz = decision.targetZ - p.pos.z;
      sprint =
        decision.action === "sweeper_rush" ||
        decision.action === "dive" ||
        decision.action === "foot_save" ||
        decision.action === "cross_claim";
      // T1-fix: вратарь с мячом распределяет его полевым партнёрам (раньше ветка не эмитила
      // ни одной команды — удержание не завершалось; решение Архитектора по T1).
      if (isOwner) {
        const gkProfile = profiles[p.teamId];
        const gkPassInterval = math.max(10, math.round(gkProfile.decisionTicks * 2));
        const gkPassNow = (state.tick + p.id * 3) % gkPassInterval === 0;
        if (gkPassNow) {
          // AI-08 (§13.2/§13.3): розыгрыш по gkBuildUp — short (build-up2+1/3+1: только5v5/11v11,
          // в3v3 запрещён) → свободный адресат (§1.3 «если не прессингуют»); long → длинные переводы:
          // диагональ на фланг/на target_man (самый продвинутый + широкий); sweeper — §1.3 не задаёт
          // отдельный канал распределения → прежний generic-выбор цели (T1), без изобретений.
          const distMode: "short" | "long" | "generic" =
            gkProfile.gkBuildUp === "sweeper" ? "generic" : effectiveGkBuildUp(gkProfile.gkBuildUp, state.formatId);
          const pickBest = (useShort: boolean, useGeneric: boolean): MatchPlayer | undefined => {
            let b: MatchPlayer | undefined = undefined;
            let bs = -math.huge;
            for (let k = 0; k < state.players.size(); k++) {
              const m = state.players[k];
              if (m.teamId !== p.teamId || m.id === p.id || m.role === "GK") continue;
              const d = dist2D(p.pos, m.pos);
              if (d < 4) continue;
              const advance = (m.pos.x - p.pos.x) * dirSign;
              let score: number;
              if (useShort) {
                // Свободный DEF (build-up2+1/3+1): оппонент ближе5 м → адресат под прессингом, пропускаем.
                let pressed = false;
                for (let j = 0; j < state.players.size(); j++) {
                  const o = state.players[j];
                  if (o.teamId === p.teamId) continue;
                  if (dist2D(o.pos, m.pos) < 5) {
                    pressed = true;
                    break;
                  }
                }
                if (pressed) continue;
                score = (m.role === "DEF" ? 10 : 0) + advance * 0.1 - d * 0.1;
              } else if (useGeneric) {
                score = advance - math.abs(d - 20) * 0.05;
              } else {
                score = advance + math.abs(m.pos.z) * 0.4 - d * 0.02;
              }
              if (score > bs) {
                bs = score;
                b = m;
              }
            }
            return b;
          };
          const best =
            distMode === "short" ? pickBest(true, false) ?? pickBest(false, false) : pickBest(false, distMode === "generic");
          if (best !== undefined) {
            const dirPass = norm2D(best.pos.x - p.pos.x, best.pos.z - p.pos.z);
            const power = distMode === "long" ? 0.75 : 0.45;
            cmds.push(
              makeCmd(p.id, "pass.ground", applyAimError(dirPass, gkProfile.errorMult, state.tick + 5, p.id), power, state.tick, seq++),
            );
          } else {
            // Фолбэк: все цели в радиусе <4 — выбиваем вперёд, чтобы удержание не залипало.
            const clearDir = norm2D(dirSign * 12, -p.pos.z * 0.3);
            cmds.push(makeCmd(p.id, "pass.ground", clearDir, 0.6, state.tick, seq++));
          }
        }
      }
    } else if (isOwner) {
      const profile = profiles[p.teamId];
      const dx = oppGoalX - p.pos.x;
      const dz = 0 - p.pos.z;
      const distGoal = math.abs(oppGoalX - p.pos.x);
      mx = dx;
      mz = dz;
      sprint = true;
      const decisionTicks = math.max(1, math.round(profile.decisionTicks));
      const decideNow = (state.tick + p.id) % decisionTicks === 0;
      // T-COACH1-шаг2: бонус перехода «отбор → удар в течение N тиков» (coaches/2 A1):
      // в окне — дальность удара ×1.5 и кап +10 [ДОПУЩЕНИЕ-калибровка].
      const lostTOwn = state.lostTick !== undefined ? state.lostTick[p.teamId] : -1;
      // Эррера «≤3 паса» (coaches/2): бонус действует, пока цепочка перехода не превысила3 паса.
      const tpCount = state.transitionPassCount !== undefined ? state.transitionPassCount[p.teamId] : 0;
      const transOn =
        transitionShotActive(lostTOwn >= 0 ? state.tick - lostTOwn : -1, profile.transitionShotTicks) &&
        tpCount <= 3;
      const shootRange = (9 + profile.tempo * 12) * (transOn ? 1.5 : 1);
      const passInterval = math.max(4, math.round(((30 - 18 * profile.passBiasWeight) * decisionTicks) / 12));
      const passNow = (state.tick + p.id * 5) % passInterval === 0;
      const shotRoll = botHash(state.tick, p.id) % 100;
      // M12-шаг3 (B1-5): среда мутантов сужает кап «бить»: giant_gk −15, low_gravity −10.
      const shotCap = 80 - (mut.giantGk ? 15 : 0) - (mut.lowGrav ? 10 : 0) + (transOn ? 10 : 0);
      // Удар по воротам: дальность зависит от темпа стиля, решение — от decisionTicks.
      if (distGoal < shootRange && decideNow && shotRoll < shotCap) {
        const dirToGoal = norm2D(oppGoalX - p.pos.x, 0 - p.pos.z);
        cmds.push(makeCmd(p.id, "shot.normal", applyAimError(dirToGoal, profile.errorMult, state.tick, p.id), 0.82, state.tick, seq++));
      } else if (passNow) {
        // Пас партнёру в диапазоне, зависящем от passBiasWeight (выше — короче).
        const minPassDist = 2.5;
        const maxPassDist = 8 + 16 * (1 - profile.passBiasWeight);
        let best: MatchPlayer | undefined = undefined;
        let bestScore = -math.huge;
        const mates = state.players;
        for (let k = 0; k < mates.size(); k++) {
          const m = mates[k];
          if (m.teamId !== p.teamId || m.id === p.id || m.role === "GK") continue;
          const d = dist2D(p.pos, m.pos);
          if (d < minPassDist || d > maxPassDist) continue;
          const advance = (m.pos.x - p.pos.x) * dirSign;
          const score = advance - math.abs(d - maxPassDist * 0.55) * 0.2;
          if (score > bestScore) {
            bestScore = score;
            best = m;
          }
        }
        if (best !== undefined) {
          const dirPass = norm2D(best.pos.x - p.pos.x, best.pos.z - p.pos.z);
          cmds.push(makeCmd(p.id, "pass.ground", applyAimError(dirPass, profile.errorMult, state.tick + 3, p.id), 0.3, state.tick, seq++));
        }
      }
    } else {
      const profile = profiles[p.teamId];
      const sameTeamHasBall = ownerTeam === p.teamId;
      const isOpponentBall = heldOwner !== undefined && heldOwner.teamId !== p.teamId;
      // AI-07-шаг2 (§12): окно контрпрессинга от lostTick; фаза W1–W4; stamina≥0.35 (§12.5).
      const lostT = state.lostTick !== undefined ? state.lostTick[p.teamId] : -1;
      const cpAge = lostT >= 0 ? state.tick - lostT : -1;
      const cpPhase = lostT >= 0 && lostT > state.tick - 600 ? counterPressPhase(cpAge, profile.counterPressTicks) : 0;
      // AI-07-шаг3 (§12.6): формат-фильтрация триггеров — без доступного триггера формата cp не стартует.
      // T-COACH1-шаг3а (coaches/8 A2): свежий (<1 с) пространственный триггер соперника
      // (назад/поперёк/изолированный адресат) → W1-давление как дополнительный путь включения.
      const trigTick = state.pressTriggerTick !== undefined ? state.pressTriggerTick[p.teamId] : -1;
      const trigKind = state.pressTriggerKind !== undefined ? state.pressTriggerKind[p.teamId] : 0;
      const spatialOn =
        trigTick >= state.tick - 60 && spatialTriggerAvailable(trigKind, profile, state.formatId);
      const cpOn =
        (cpPhase > 0 || spatialOn) && p.stamina >= 0.35 && stylePressAvailable(profile, state.formatId);
      // AI-07-шаг3 (§12.4): rest-defence-спека формата + progress-координата мяча (dirSign — выше).
      const rd = restDefenceSpecFor(state.formatId);
      const ballProg = ball.pos.x * dirSign;
      // Ближайший (и при высоком прессинге — второй ближайший) к мячу полевой игрок команды.
      // Попутно — count-behind-ball, полевые с прогрессом (rest-attack A5 / rest-defence A1).
      let chaserId = -1;
      let chaserDist = math.huge;
      let secondChaserId = -1;
      let secondChaserDist = math.huge;
      let outfieldCount = 0;
      let teamBehind = 0;
      const ownOutfield: Array<{ id: number; z: number; prog: number }> = [];
      for (let k = 0; k < state.players.size(); k++) {
        const q = state.players[k];
        if (q.teamId !== p.teamId || q.role === "GK") continue;
        outfieldCount += 1;
        const qProg = q.pos.x * dirSign;
        if (qProg < ballProg) teamBehind += 1;
        ownOutfield.push({ id: q.id, z: q.pos.z, prog: qProg });
        const d = dist2D(q.pos, ball.pos);
        if (d < chaserDist) {
          secondChaserDist = chaserDist;
          secondChaserId = chaserId;
          chaserDist = d;
          chaserId = q.id;
        } else if (d < secondChaserDist) {
          secondChaserDist = d;
          secondChaserId = q.id;
        }
      }
      // M12-шаг3 (B1-5): свой speed_burst → порог двойного пресса 0.8→0.6 (разгон обгоняет дистанцию).
      // AI-07-шаг3 (§12.6): второй прессингующий — только при лимите «Давят» (3v3 — 1, без двойного).
      const pressThreshold = mut.own.speedBurst ? 0.6 : 0.8;
      const doublePress = profile.pressAggression > pressThreshold && rd.pressers >= 2 && outfieldCount >= 3 && secondChaserId >= 0;
      // AI-07-шаг3 (§12.4 + БЗ 2.26 A3а): прессинг стартует, если за мячом остаётся ≥ restDefenceCount
      // (count-behind-ball); второй — плюс plus-one (≥1 больше, чем соперников вверху).
      let oppAhead = 0;
      for (let k = 0; k < state.players.size(); k++) {
        const q = state.players[k];
        if (q.teamId === p.teamId || q.role === "GK") continue;
        if (q.pos.x * dirSign > ballProg) oppAhead += 1;
      }
      const behindExclP = teamBehind - (p.pos.x * dirSign < ballProg ? 1 : 0);
      const restOkP = behindExclP >= rd.restMin;
      const isPrimary = chaserId === p.id;
      const isSecond = doublePress && secondChaserId === p.id;
      const isChaser = (isPrimary && restOkP) || (isSecond && restOkP && behindExclP >= oppAhead + 1);
      if (sameTeamHasBall) {
        // AI-08 (БЗ 2.26 A1): структура за мячом — глубокие holdCount полевых держат10–15 м
        // позади мяча (A8, якорь M10) и не идут вперёд; в их числе всегда balance-player (A3в).
        const holdCount = possessionHoldCount(profile.restDefenceProfile, outfieldCount);
        const pProgHold = p.pos.x * dirSign;
        let deeperThanP = 0;
        for (let k2 = 0; k2 < ownOutfield.size(); k2++) {
          if (ownOutfield[k2].prog < pProgHold) deeperThanP += 1;
        }
        if (deeperThanP < holdCount) {
          // T-COACH1-шаг3в-а (2.25.18 A1 bait_deep): провокация-удержание — глубже на6м
          // (само удержание и провоцирует пресс); fallback «не прессуют» → B-16 [ДОПУЩЕНИЕ-6м].
          const baitBonus = profile.provocationBait === true ? 6 : 0;
          const holdX = clamp((ballProg - possessionHoldDepthM(profile.restDefenceProfile) - baitBonus) * dirSign, -rc.halfX + 2, rc.halfX - 2);
          const laneH = p.id % 2 === 0 ? -1 : 1;
          const holdZ = clamp(laneH * rc.halfZ * 0.3, -rc.halfZ + 2, rc.halfZ - 2);
          mx = holdX - p.pos.x;
          mz = holdZ - p.pos.z;
          sprint = false;
        } else {
          // Открывание: сместиться вперёд и в ширину (темп и passBiasWeight задают глубину).
          const lane = p.id % 2 === 0 ? -1 : 1;
          const supportAdvance = (4 + 10 * profile.tempo) * (1 - 0.3 * profile.passBiasWeight);
          const targetX = clamp(p.pos.x + dirSign * supportAdvance, -rc.halfX + 3, rc.halfX - 3);
          const laneRatio = 0.28 + 0.14 * (1 - profile.lineHeight) + 0.08 * profile.passBiasWeight;
          const targetZ = clamp(lane * (rc.halfZ * laneRatio) + math.sin(state.tick * 0.02 + p.id) * 1.5, -rc.halfZ + 2, rc.halfZ - 2);
          mx = targetX - p.pos.x;
          mz = targetZ - p.pos.z;
          sprint = chaserDist > 8;
        }
      } else if (isChaser) {
        // Прессинг/подбор: бежать к упреждающей точке мяча.
        const lead = heldOwner !== undefined ? 0.12 : 0.25;
        const tx = ball.pos.x + ball.vel.x * lead;
        const tz = ball.pos.z + ball.vel.z * lead;
        mx = tx - p.pos.x;
        mz = tz - p.pos.z;
        sprint = true;
        const tackleChancePct = math.round(profile.tackleChance * 100);
        const tackleRoll = botHash(state.tick, p.id) % 100;
        if (isOpponentBall && dist2D(p.pos, ball.pos) < 1.1 && microOf(state, p.id) === 3 && tackleRoll < tackleChancePct) {
          cmds.push(makeCmd(p.id, "def.standing_tackle", norm2D(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z), 0, state.tick, seq++));
        }
        // AI-07 W4 (§12.5): тактический фол-предохранитель — окно240–360 (2 с), шанс0.3,
        // только pcg32Float(botHash);11v11/5v5 вкл,3v3 выкл (§12.6: outfield ≤3 → выкл).
        if (cpOn && cpPhase === 4 && isOpponentBall && rc.format.format.outfield_players >= 4) {
          const dBall = dist2D(p.pos, ball.pos);
          if (dBall < 2.5 && pcg32Float(botHash(state.tick, p.id * 7 + 3))() < 0.3) {
            cmds.push(makeCmd(p.id, "def.standing_tackle", norm2D(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z), 0, state.tick, seq++));
          }
        }
      } else if (cpOn && cpPhase === 2) {
        // AI-07 W2 (§12.1/§12.3): cover shadow вокруг ближайшего адресата (ведущего мяч) —
        // геометрия «теневой» позиции на линии ball→target, не персональная опека.
        // Радиус §12.6: 3v3-семейство (≤3 полевых) — 1.0 м, 5v5/11v11 — 1.5 м.
        const shadowR = rc.format.format.outfield_players <= 3 ? 1.0 : 1.5;
        let tgtX = ball.pos.x;
        let tgtZ = ball.pos.z;
        let bestD = math.huge;
        for (let k = 0; k < state.players.size(); k++) {
          const q = state.players[k];
          if (q.teamId === p.teamId) continue;
          const dq = dist2D(q.pos, ball.pos);
          if (dq < bestD) {
            bestD = dq;
            tgtX = q.pos.x;
            tgtZ = q.pos.z;
          }
        }
        const shadow = computeCoverShadow(ball.pos, { x: tgtX, z: tgtZ }, shadowR);
        mx = shadow.x - p.pos.x;
        mz = shadow.z - p.pos.z;
        sprint = dist2D(p.pos, { x: shadow.x, y: 0, z: shadow.z }) > 3;
      } else {
        // Страховка: линия обороны между своими воротами и мячом зависит от lineHeight.
        // M12-шаг3 (B1-5): страховка линии против мутантов: чужой speed_burst ×0.85,
        // чужой power_shot ×1.1 (бить дешевле своей скорости), свой speed_burst ×1.1 (дерзость).
        // AI-07 W3 (§12.1): подъём линии в контрпрессинге — множитель к lineHeight, не отдельное число.
        // T-COACH1-шаг3в-б б1 (2.25.13 Нагельсманн, plan:338): морфинг-структуры — триггер =
        // владение (ownerTeam): in-poss ↔ OOP-подпрофиль; без morph → бит-в-бит.
        const morphNow = morphParamsFor(profile, ownerTeam === p.teamId);
        const effLineH = clamp(profile.lineHeight + (morphNow?.lineHeightDelta ?? 0), 0, 1);
        let lineRatio = 0.35 + 0.45 * effLineH;
        if (cpOn && cpPhase === 3) lineRatio = clamp(lineRatio * 1.2, 0, 1);
        if (mut.opp.speedBurst) lineRatio *= 0.85;
        if (mut.opp.powerShot) lineRatio *= 1.1;
        if (mut.own.speedBurst) lineRatio *= 1.1;
        lineRatio = clamp(lineRatio, 0, 1);
        let tx = clamp((1 - lineRatio) * ownGoalX + lineRatio * ball.pos.x, -rc.halfX + 2, rc.halfX - 2);
        const widthMul = 1 + (morphNow?.widthDelta ?? 0);
        let tz = clamp(ball.pos.z * 0.5 + (p.id % 2 === 0 ? -1 : 1) * 2.2 * widthMul, -rc.halfZ + 2, rc.halfZ - 2);
        // T-COACH1-шаг3в-а (2.25.18 A1 tempo_jump): скок-темпа — спринт в окне60 тиков после
        // перехода (соперник потерял мяч) [ДОПУЩЕНИЕ-60].
        const oppLost = state.lostTick !== undefined ? state.lostTick[1 - p.teamId] : -1;
        const tempoJumpNow = profile.tempoJump === true && oppLost >= 0 && state.tick - oppLost < 60;
        const effPress = clamp(profile.pressAggression + (morphNow?.pressAggressionDelta ?? 0), 0, 1);
        let spd = (effPress > 0.7 && dist2D(p.pos, ball.pos) < 14) || tempoJumpNow;
        // AI-07-шаг3 (§12.4 + БЗ 2.26): восстановление инварианта — при teamBehind < restDefenceCount
        // держаться в 10–15 м позади мяча (A8-якорь → слайдер M10); вне окна cp — rest-attack роли A5.
        const pProg = p.pos.x * dirSign;
        const pBehind = pProg < ballProg;
        // T-COACH1-б2 (2.25.16/17): ман-опека-цель (DEF/MID); приоритет: страховка §12.4 >
        // man-mark > rest-attack > зона. Цель = опекаемый −1м к своим воротам [ДОПУЩЕНИЕ].
        let manTarget: ManMarkAssignment | undefined;
        if (profile.manMarking === true && (p.role === "DEF" || p.role === "MID")) {
          for (let k3 = 0; k3 < manMarks.size(); k3++) {
            if (manMarks[k3].markerId === p.id) {
              manTarget = manMarks[k3];
              break;
            }
          }
        }
        if (teamBehind < rd.restMin) {
          tx = clamp((ballProg - 12) * dirSign, -rc.halfX + 2, rc.halfX - 2);
          tz = clamp(ball.pos.z * 0.5 + (p.id % 2 === 0 ? -1 : 1) * 1.5, -rc.halfZ + 2, rc.halfZ - 2);
          spd = false;
        } else if (manTarget !== undefined) {
          const toGoal = ownGoalX >= manTarget.targetX ? 1 : -1;
          tx = clamp(manTarget.targetX + toGoal * 1, -rc.halfX + 2, rc.halfX - 2);
          tz = clamp(manTarget.targetZ, -rc.halfZ + 2, rc.halfZ - 2);
          spd = dist2D(p.pos, { x: manTarget.targetX, y: 0, z: manTarget.targetZ }) > 6;
        } else if (!cpOn) {
          // Rest-attack (A5): binder высоко-центром, wide-runners (≥5 полевых) high-and-wide —
          // остаются впереди, только если их уход сохраняет count-behind-ball ≥ restDefenceCount.
          const binderId = restAttackBinderId(state.players, p.teamId, dirSign);
          let binderProg = 0;
          for (let k2 = 0; k2 < ownOutfield.size(); k2++) {
            if (ownOutfield[k2].id === binderId) {
              binderProg = ownOutfield[k2].prog;
              break;
            }
          }
          const binderOk = binderId >= 0 && teamBehind - (binderProg < ballProg ? 1 : 0) >= rd.restMin;
          if (binderId >= 0 && p.id === binderId && binderOk) {
            tx = clamp(oppGoalX - dirSign * 16, -rc.halfX + 2, rc.halfX - 2);
            tz = clamp(p.pos.z * 0.3, -rc.halfZ * 0.35, rc.halfZ * 0.35);
            spd = false;
          } else if (binderId >= 0 && p.id !== binderId && teamBehind - (pBehind ? 1 : 0) >= rd.restMin) {
            const wideBudget = outfieldCount >= 10 ? 2 : outfieldCount >= 5 ? 1 : 0;
            let rank = 0;
            const absZ = math.abs(p.pos.z);
            for (let k2 = 0; k2 < ownOutfield.size(); k2++) {
              const q2 = ownOutfield[k2];
              if (q2.id === binderId) continue;
              if (math.abs(q2.z) > absZ) rank += 1;
            }
            if (rank < wideBudget) {
              tx = clamp(oppGoalX - dirSign * 20, -rc.halfX + 2, rc.halfX - 2);
              tz = (p.pos.z >= 0 ? 1 : -1) * rc.halfZ * 0.7;
              spd = false;
            }
          }
        }
        mx = tx - p.pos.x;
        mz = tz - p.pos.z;
        sprint = spd;
      }
    }

    const d = norm2D(mx, mz);
    const speedScale = 1;
    moves[p.id] = {
      x: clamp(d.x * speedScale, -1, 1),
      z: clamp(d.z * speedScale, -1, 1),
      sprint,
    };
  }
  return { cmds, moves };
}

