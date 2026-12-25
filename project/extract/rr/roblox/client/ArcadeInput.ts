// roblox/client/ArcadeInput.ts — аркадное управление Roblox MVP: стик + 3 кнопки (A/B/X) + Y (спринт) + свайп-финты.
// Маппинг идёт в профиль `standard` ActionResolver (config/Controls.json):
//   BTN_A (пас)    → S = pass.ground | W = pass.through | A = pass.lofted
//   BTN_B (удар)   → D = shot.normal | ^C+D = shot.finesse | ^Q+D = shot.chip
//   BTN_X (отбор)  → D:x2 = def.standing_tackle (два раздельных тапа D в окне double_tap) | A = def.slide
//   BTN_Y (спринт) → E:hold = drib.sprint (только удержание; авто-спринта нет)
//   свайп          → 4 авто-финта (drib.stepover / drib.body_feint / drib.elastico / drib.la_croqueta)
// Профиль `arcade` в Controls.json НЕ добавляется в MVP; все пороги авто-правил — константы ниже.
// Клиент НЕ отправляет playerId (его назначает сервер); пакет = ClientInputPacket (InputFrame без playerId).

import type { MatchSnapshot, PlayerSnap, TeamId, Vec3 } from "../../shared/contracts";
import { isNil, strCharCodeAt } from "../../shared/luau";
import type { ArcadeFieldGeometry } from "../shared/ArcadeFormats";
import { t } from "../shared/Locale";
import type { ClientInputPacket } from "../shared/ArcadeProtocol";

// ─────────────── MVP-пороги авто-правил (единственное место, не из Controls.json) ───────────────
/** Дистанция до партнёра > 20 м → pass.lofted (вместо pass.ground). */
export const ARCADE_PASS_LOFT_DIST_M = 20;
/** Угол на ворота > 30° → shot.finesse (вместо shot.normal). */
export const ARCADE_GOAL_FINESSE_ANGLE_DEG = 30;
/** Спринт активен (BTN_Y) и дистанция до мяча > 2 м → def.slide (вместо def.standing_tackle). */
export const ARCADE_TACKLE_SLIDE_DIST_M = 2;
/** GK 1v1: вратарь ближе 6 м и полевых соперников между игроком и воротами нет → shot.chip. */
export const ARCADE_GK_1V1_DIST_M = 6;
/** Оси стика: InputFrame.move — целые -127..127 (контракт shared/contracts.ts). */
export const ARCADE_MOVE_MAX = 127;

export type ArcadeButton = "A" | "B" | "X" | "Y" | "Z";
/** Режим управления: внутреннее поле клиента (в payload НЕ отправляется, contracts.ts не меняем). */
export type ArcadeControlMode = "team" | "player";
export type FeintId = "drib.stepover" | "drib.body_feint" | "drib.elastico" | "drib.la_croqueta";

export type PassIntent = "pass.ground" | "pass.lofted" | "pass.through";
export type ShotIntent = "shot.normal" | "shot.finesse" | "shot.chip";
export type TackleIntent = "def.standing_tackle" | "def.slide";
export type SprintIntent = "drib.sprint";
export type SwitchIntent = "def.change_player";
export type ArcadeIntent = PassIntent | ShotIntent | TackleIntent | FeintId | SprintIntent | SwitchIntent;

/** Состояние контекста для авто-правил (считается из снимка; клиент ничего не симулирует). */
export interface ArcadeContext {
  hasBall: boolean;
  passIntent: PassIntent;
  shotIntent: ShotIntent;
  tackleIntent: TackleIntent;
}

/** Подсказка кнопки для HUD (источник — этот файл, НЕ Controls.json). */
export interface ArcadeHint {
  button: ArcadeButton;
  intent: ArcadeIntent;
  ru: string;
  en: string;
}

// ─────────────── Биты профиля standard (соглашение ActionResolver: A=0 … Z=25) ───────────────
function letterBit(letter: string): number {
  const c = strCharCodeAt(letter, 0);
  const u = c >= 97 && c <= 122 ? c - 32 : c;
  return 1 << ((u - 65) & 31);
}

const BIT_A = letterBit("A"); // pass.lofted / def.slide
const BIT_D = letterBit("D"); // shot.* / def.standing_tackle (D:x2)
const BIT_E = letterBit("E"); // drib.sprint (E:hold)
const BIT_Q = letterBit("Q"); // ^Q (shot.chip); ^Q+^C = drib.la_croqueta
const BIT_S = letterBit("S"); // pass.ground
const BIT_W = letterBit("W"); // pass.through
const MOD_C = letterBit("C"); // ^C (shot.finesse; ^C+DIR — финты)

/** Один кадр-пульс действия (стандартные биты без спринта; спринт добавляется в buildFrame). */
interface Pulse {
  buttons: number;
  modifiers: number;
  /** Принудительный вектор стика для свайп-финта; иначе берётся текущий стик. */
  moveX?: number;
  moveZ?: number;
}

function dist2D(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return math.sqrt(dx * dx + dz * dz);
}

function clamp(x: number, a: number, b: number): number {
  return x < a ? a : x > b ? b : x;
}

function findPlayer(snap: MatchSnapshot, id: number): PlayerSnap | undefined {
  for (let i = 0; i < snap.players.size(); i++) {
    const p = snap.players[i];
    if (p !== undefined && p.id === id) return p;
  }
  return undefined;
}

/**
 * Авто-правила паса/удара/отбора по снимку (чистая функция, без физики и предсказаний).
 * Команда 0 атакует +X (ворота на x = +goalLineX), команда 1 — −X (x = −goalLineX).
 * Геометрия поля/ворот приходит из снапшота (1.10): 3v3 — 30, 5v5 — 37.5.
 */
export function resolveArcadeContext(
  snap: MatchSnapshot,
  controlledPlayerId: number,
  teamId: TeamId,
  sprintHeld: boolean,
  geometry: ArcadeFieldGeometry,
): ArcadeContext {
  const me = findPlayer(snap, controlledPlayerId);
  const hasBall = !isNil(snap.ball.ownerId) && snap.ball.ownerId === controlledPlayerId;
  if (me === undefined) {
    return { hasBall, passIntent: "pass.ground", shotIntent: "shot.normal", tackleIntent: "def.standing_tackle" };
  }
  const attackDir = teamId === 0 ? 1 : -1;

  // ── Пас: ближайший партнёр-полевой; «за спиной защиты» → through, дистанция > 20 м → lofted.
  let partner: PlayerSnap | undefined = undefined;
  let partnerDist = math.huge;
  for (let i = 0; i < snap.players.size(); i++) {
    const q = snap.players[i];
    if (q === undefined || q.teamId !== me.teamId || q.id === me.id || q.role === "GK") continue;
    const d = dist2D(me.pos, q.pos);
    if (d < partnerDist) {
      partnerDist = d;
      partner = q;
    }
  }
  let passIntent: PassIntent = "pass.ground";
  if (partner !== undefined) {
    let hasOutfieldOpp = false;
    let maxOppAdvance = -math.huge;
    for (let i = 0; i < snap.players.size(); i++) {
      const o = snap.players[i];
      if (o === undefined || o.teamId === me.teamId || o.role === "GK") continue;
      hasOutfieldOpp = true;
      const adv = o.pos.x * attackDir;
      if (adv > maxOppAdvance) maxOppAdvance = adv;
    }
    const partnerBeyondDefense = hasOutfieldOpp && partner.pos.x * attackDir > maxOppAdvance;
    if (partnerBeyondDefense) {
      passIntent = "pass.through";
    } else if (partnerDist > ARCADE_PASS_LOFT_DIST_M) {
      passIntent = "pass.lofted";
    }
  }

  // ── Удар: GK 1v1 → chip; угол на ворота > 30° → finesse; иначе normal.
  const goalX = attackDir * geometry.goalLineX;
  const gdx = math.abs(goalX - me.pos.x);
  const gdz = math.abs(me.pos.z);
  const angleDeg = math.atan2(gdz, gdx > 1e-6 ? gdx : 1e-6) * (180 / math.pi);
  let gk: PlayerSnap | undefined = undefined;
  for (let i = 0; i < snap.players.size(); i++) {
    const o = snap.players[i];
    if (o !== undefined && o.teamId !== me.teamId && o.role === "GK") {
      gk = o;
      break;
    }
  }
  let gkOneOnOne = false;
  if (gk !== undefined && dist2D(me.pos, gk.pos) <= ARCADE_GK_1V1_DIST_M) {
    const selfAdvance = me.pos.x * attackDir;
    let outfieldAhead = false;
    for (let i = 0; i < snap.players.size(); i++) {
      const o = snap.players[i];
      if (o === undefined || o.teamId === me.teamId || o.role === "GK") continue;
      if (o.pos.x * attackDir > selfAdvance) {
        outfieldAhead = true;
        break;
      }
    }
    gkOneOnOne = !outfieldAhead;
  }
  const shotIntent: ShotIntent = gkOneOnOne
    ? "shot.chip"
    : angleDeg > ARCADE_GOAL_FINESSE_ANGLE_DEG
      ? "shot.finesse"
      : "shot.normal";

  // ── Отбор: спринт удержан и до мяча > 2 м → slide, иначе standing_tackle.
  const ballDist = dist2D(me.pos, snap.ball.pos);
  const tackleIntent: TackleIntent =
    sprintHeld && ballDist > ARCADE_TACKLE_SLIDE_DIST_M ? "def.slide" : "def.standing_tackle";

  return { hasBall, passIntent, shotIntent, tackleIntent };
}

/** Подсказки кнопок для HUD (RU + EN) — строки только из Locale (без хардкод-литералов). */
export function getArcadeHints(ctx: ArcadeContext): ArcadeHint[] {
  const pair = (key: string): [string, string] => [t("ru", key), t("en", key)];
  const pl = pair("hint." + ctx.passIntent);
  const sl = pair("hint." + ctx.shotIntent);
  const tl = pair("hint." + ctx.tackleIntent);
  const spr = pair("hint.sprint");
  const sw = pair("hint.switch");
  return [
    { button: "A", intent: ctx.passIntent, ru: pl[0], en: pl[1] },
    { button: "B", intent: ctx.shotIntent, ru: sl[0], en: sl[1] },
    { button: "X", intent: ctx.tackleIntent, ru: tl[0], en: tl[1] },
    { button: "Y", intent: "drib.sprint", ru: spr[0], en: spr[1] },
    { button: "Z", intent: "def.change_player", ru: sw[0], en: sw[1] },
  ];
}

/** Свайп-финт: выбирается по доминирующей оси жеста (4 авто-финта). */
export function feintForSwipe(dx: number, dz: number): FeintId {
  if (math.abs(dx) >= math.abs(dz)) {
    return dx >= 0 ? "drib.stepover" : "drib.body_feint";
  }
  return dz >= 0 ? "drib.elastico" : "drib.la_croqueta";
}

/**
 * H5: явный маппинг свайп-финтов (FeintId) в action, который реально резолвит профиль standard.
 * Ограничение MVP (core/ActionResolver не меняем): все DIR_*-токены профиля standard
 * трактуются резолвером как dir="any", поэтому ^C+DIR у stepover/body_feint/elastico
 * даёт самый ранний ^C+DIR-экшен (drib.ball_roll), а la_croqueta (^Q+^C+DIR) резолвится точно.
 */
export const FEINT_ACTION_MAP: Record<FeintId, string> = {
  "drib.stepover": "drib.ball_roll",
  "drib.body_feint": "drib.ball_roll",
  "drib.elastico": "drib.ball_roll",
  "drib.la_croqueta": "drib.la_croqueta",
};

/** Action профиля standard, в который резолвится свайп-финт (см. FEINT_ACTION_MAP). */
export function resolvedActionForFeint(feint: FeintId): string {
  return FEINT_ACTION_MAP[feint];
}

/** Биты модификаторов свайп-финта: 3 финта → ^C, la_croqueta → ^Q|^C. */
function feintModifiers(feint: FeintId): number {
  return resolvedActionForFeint(feint) === "drib.la_croqueta" ? BIT_Q | MOD_C : MOD_C;
}

/**
 * Стандартные биты профиля standard для интента (пульсы кадров).
 * Соответствие финтов и целевых action — в FEINT_ACTION_MAP / resolvedActionForFeint.
 * Намерение финта (FeintId) выбирается свайпом на клиенте и доступно через getLastSwipeFeint().
 */
function pulsesForIntent(intent: ArcadeIntent, dirX: number, dirZ: number): Pulse[] {
  switch (intent) {
    case "pass.ground":
      return [{ buttons: BIT_S, modifiers: 0 }];
    case "pass.lofted":
      return [{ buttons: BIT_A, modifiers: 0 }];
    case "pass.through":
      return [{ buttons: BIT_W, modifiers: 0 }];
    case "shot.normal":
      return [{ buttons: BIT_D, modifiers: 0 }];
    case "shot.finesse":
      return [{ buttons: BIT_D, modifiers: MOD_C }];
    case "shot.chip":
      return [{ buttons: BIT_D, modifiers: BIT_Q }];
    case "def.slide":
      return [{ buttons: BIT_A, modifiers: 0 }];
    case "def.standing_tackle":
      // Стандартный биндинг def.standing_tackle = ["D:x2"]: два раздельных тапа D в окне double_tap.
      return [
        { buttons: BIT_D, modifiers: 0 },
        { buttons: 0, modifiers: 0 },
        { buttons: BIT_D, modifiers: 0 },
      ];
    case "drib.stepover":
      // ["^C","DIR_ARC90"] — модификатор ^C + направление стика; резолвится в drib.ball_roll.
      return [{ buttons: 0, modifiers: feintModifiers(intent), moveX: dirX, moveZ: dirZ }];
    case "drib.body_feint":
      // ["^C","DIR_SIDE>BACK"]; резолвится в drib.ball_roll.
      return [{ buttons: 0, modifiers: feintModifiers(intent), moveX: dirX, moveZ: dirZ }];
    case "drib.elastico":
      // ["^C","DIR_ARC"]; резолвится в drib.ball_roll.
      return [{ buttons: 0, modifiers: feintModifiers(intent), moveX: dirX, moveZ: dirZ }];
    case "drib.la_croqueta":
      // ["^Q","^C","DIR_LR"] — два модификатора, резолвится точно в drib.la_croqueta.
      return [{ buttons: 0, modifiers: feintModifiers(intent), moveX: dirX, moveZ: dirZ }];
    case "def.change_player":
      // Профиль standard: def.change_player = ["Q","NO_DIR"] — импульс бита Q без направления.
      return [{ buttons: BIT_Q, modifiers: 0, moveX: 0, moveZ: 0 }];
    case "drib.sprint":
      return [{ buttons: BIT_E, modifiers: 0 }];
    default:
      return [{ buttons: 0, modifiers: 0 }];
  }
}

/** Аркадный ввод: стик, 3 кнопки + спринт, свайп-финты → ClientInputPacket (без playerId). */
export class ArcadeInput {
  private stickX = 0;
  private stickZ = 0;
  private sprintHeld = false;
  private readonly down: Record<string, boolean> = {};
  private pressQueue: ArcadeButton[] = [];
  private pulses: Pulse[] = [];
  private lastSwipeFeint: FeintId | undefined = undefined;
  /** Внутреннее поле клиента; в ClientInputPacket/InputFrame НЕ входит. */
  private controlMode: ArcadeControlMode = "player";

  setControlMode(mode: ArcadeControlMode): void {
    this.controlMode = mode;
  }

  getControlMode(): ArcadeControlMode {
    return this.controlMode;
  }

  setStick(x: number, z: number): void {
    this.stickX = clamp(x, -1, 1);
    this.stickZ = clamp(z, -1, 1);
  }

  getStick(): { x: number; z: number } {
    return { x: this.stickX, z: this.stickZ };
  }

  isSprintHeld(): boolean {
    return this.sprintHeld;
  }

  private isDown(button: ArcadeButton): boolean {
    return this.down[button] === true;
  }

  private setDown(button: ArcadeButton, value: boolean): void {
    if (value) this.down[button] = true;
    else delete this.down[button];
  }

  /** Нажатие кнопки (edge-triggered: удержание не повторяет действие). */
  press(button: ArcadeButton): void {
    if (this.isDown(button)) return;
    this.setDown(button, true);
    if (button === "Y") {
      this.sprintHeld = true; // BTN_Y:hold → drib.sprint (E:hold); без авто-спринта
      return;
    }
    this.pressQueue.push(button);
  }

  release(button: ArcadeButton): void {
    if (!this.isDown(button)) return;
    this.setDown(button, false);
    if (button === "Y") this.sprintHeld = false;
  }

  releaseAll(): void {
    const keys = ["A", "B", "X", "Y", "Z"];
    for (let i = 0; i < keys.size(); i++) {
      this.release(keys[i] as ArcadeButton);
    }
    this.stickX = 0;
    this.stickZ = 0;
  }

  /** Сбросить накопленные нажатия и кадры-пульсы (смена матча/эпохи). */
  clearQueued(): void {
    this.pressQueue = [];
    this.pulses = [];
  }

  /** Свайп (dx, dz в экранных/мировых осях): 4 авто-финта. */
  swipe(dx: number, dz: number): FeintId {
    const feint = feintForSwipe(dx, dz);
    this.lastSwipeFeint = feint;
    let len = math.sqrt(dx * dx + dz * dz);
    let nx = dx;
    let nz = dz;
    if (len < 1e-6) {
      nx = 0;
      nz = 1;
      len = 1;
    }
    nx = nx / len;
    nz = nz / len;
    const extra = pulsesForIntent(feint, nx, nz);
    for (let i = 0; i < extra.size(); i++) this.pulses.push(extra[i]);
    return feint;
  }

  getLastSwipeFeint(): FeintId | undefined {
    return this.lastSwipeFeint;
  }

  private enqueueButton(button: ArcadeButton, ctx: ArcadeContext): void {
    let intent: ArcadeIntent | undefined = undefined;
    if (button === "A") intent = ctx.passIntent;
    else if (button === "B") intent = ctx.shotIntent;
    else if (button === "X") intent = ctx.tackleIntent;
    else if (button === "Z") intent = "def.change_player";
    if (intent === undefined) return;
    const dirX = this.stickX !== 0 || this.stickZ !== 0 ? this.stickX : 0;
    const dirZ = this.stickX !== 0 || this.stickZ !== 0 ? this.stickZ : 1;
    const extra = pulsesForIntent(intent, dirX, dirZ);
    for (let i = 0; i < extra.size(); i++) this.pulses.push(extra[i]);
  }

  /**
   * Кадр для отправки на сервер. tick/seq — локальные монотонные счётчики клиента;
   * playerId в пакет не входит (его назначает сервер).
   */
  buildFrame(ctx: ArcadeContext, tick: number, seq: number): ClientInputPacket {
    if (this.pressQueue.size() > 0) {
      const queue = this.pressQueue;
      this.pressQueue = [];
      for (let i = 0; i < queue.size(); i++) {
        this.enqueueButton(queue[i], ctx);
      }
    }
    let buttons = 0;
    let modifiers = 0;
    let mx = this.stickX;
    let mz = this.stickZ;
    if (this.pulses.size() > 0) {
      const pulse = this.pulses.shift();
      if (pulse !== undefined) {
        buttons = pulse.buttons;
        modifiers = pulse.modifiers;
        if (pulse.moveX !== undefined && pulse.moveZ !== undefined) {
          mx = pulse.moveX;
          mz = pulse.moveZ;
        }
      }
    }
    if (this.sprintHeld) buttons = buttons | BIT_E;
    const moveX = clamp(math.floor(mx * ARCADE_MOVE_MAX + (mx >= 0 ? 0.5 : -0.5)), -ARCADE_MOVE_MAX, ARCADE_MOVE_MAX);
    const moveZ = clamp(math.floor(mz * ARCADE_MOVE_MAX + (mz >= 0 ? 0.5 : -0.5)), -ARCADE_MOVE_MAX, ARCADE_MOVE_MAX);
    return {
      tick,
      move: { x: moveX, z: moveZ },
      buttons,
      modifiers,
      dpad: 0,
      seq,
    };
  }
}
