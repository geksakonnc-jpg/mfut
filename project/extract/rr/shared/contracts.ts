// shared/contracts.ts — ЗАМОРОЖЕННЫЙ КОНТРАКТ МУТАНГОЛ (contractVersion = 1).
// Единственный источник правды между ядром (core/), клиентом (presentation/, client/) и Roblox.
// Правила: без типов движка/DOM; числа физики — только из config/*.json; менять только через Техлида.

/** Версия контракта. Клиент обязан отказать в подключении при несовпадении. */
export const CONTRACT_VERSION = 1 as const;

/** Базовые алиасы (TS не различает ширину — семантика в комментариях). */
export type U8 = number;
export type U16 = number;
export type U32 = number;
export type I8 = number;
export type Float = number;

/** Вектор в SI, Y-up (X — длина поля, Y — высота, Z — ширина). */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Команда: 0 — хозяева, 1 — гости. */
export type TeamId = 0 | 1;

export type Phase = "kickoff" | "in_play" | "dead" | "set_piece" | "half_time" | "full_time";
export type Half = 1 | 2;
export type RoleId = "GK" | "DEF" | "MID" | "FWD";

/** Набор типов ударов ядра (F5). Источник — Controls.json / gameplay.json. */
export type ShotType =
  | "normal"
  | "finesse"
  | "power"
  | "stunning"
  | "chip"
  | "low_driven"
  | "timed"
  | "volley"
  | "header"
  | "flair";

/** Стандарт (set.penalty / free_kick / corner / throw_in) и его подсостояние. */
export type SetPieceKind = "penalty" | "free_kick" | "corner" | "throw_in";
export type SetPieceSubstate = "normal" | "finesse" | "power" | "panenka";

/** Действие игрока (string-идентификатор из Controls.json, напр. "shot.normal"). */
export type ActionId = string;

/** Тактика (пресет из gameplay.json presets; в MVP 2 пресета). */
export type TacticId = string;

/** Пресет управления команды (F8: в "pro" assistTargetId = null). */
export type ControlPreset = "rookie" | "standard" | "pro";

/** Состояние мяча. Канон: "free" (НЕ "loose"). */
export type BallState =
  | "free"
  | "held"
  | "in_flight_pass"
  | "in_flight_shot"
  | "dead"
  | "saved"
  | "goal";

/** Поза анимации игрока (F6: gk_* — только для GK-слота). */
export type AnimState =
  | "idle"
  | "walk"
  | "jog"
  | "run"
  | "sprint"
  | "gk_dive_low"
  | "gk_dive_high"
  | "gk_catch"
  | "gk_parry"
  | "gk_punch"
  | "tackle_slide"
  | "kick_windup"
  | "kick_follow"
  | "stumble"
  | "knockdown"
  | "brake_slide"
  | "shield";

export type ActiveFoot = "left" | "right" | "both";

// ───────────────────────────── Ввод ─────────────────────────────

/**
 * Кадр ввода платформы (битовые маски — из Controls.json, профиль Standard/Alternative).
 * move: -127..127 по осям X/Z (поле), buttons/modifiers/dpad — битовые поля.
 */
export interface InputFrame {
  tick: U32;
  playerId: U8;
  move: { x: I8; z: I8 };
  buttons: U32;
  modifiers: U32;
  dpad: U8;
  seq: U32;
}

/** Команда, извлечённая из InputFrame (ActionResolver). */
export interface Command {
  playerId: U16;
  type: ActionId;
  dir: Vec3;
  charge: number; // 0..1
  tick: U32;
  seq: U32;
}

// ───────────────────────────── Снимок матча ─────────────────────────────

export interface TeamContext {
  teamId: TeamId;
  controlPreset: ControlPreset;
  formation: string; // id формации из match.formats.*.formation_uv
}

export interface CameraHint {
  /** Веса фокуса LookAheadRig: мяч 0.60, вектор скорости 0.25, открытый партнёр 0.15. */
  focusWeight: { ball: number; velocity: number; openPartner: number };
  fovKickDeg: number;
}

export interface PlayerFlags {
  hasBall: boolean;
  shielding: boolean;
  sprinting: boolean;
  sliding: boolean;
  recovering: boolean;
  stunned: boolean;
  knockedDown: boolean;
  gkDive: boolean;
  charging: boolean;
}

export interface PlayerSnap {
  id: U16;
  teamId: TeamId;
  role: RoleId;
  pos: Vec3;
  vel: Vec3;
  yaw: number; // рад
  animState: AnimState;
  animPhase: number; // 0..1
  stamina: number; // 0..1
  activeFoot: ActiveFoot; // из player.card.fields.preferredFoot + stats.foot.preferred (F7)
  flags: PlayerFlags;
  chargeRatio: number; // 0..1
  kickCooldownTicks: U16;
  slideTicks: U16;
  teleportSeq?: U32;
}

export interface BallSnap {
  pos: Vec3;
  vel: Vec3;
  spin: Vec3; // рад/с
  state: BallState;
  ownerId: U16 | null;
  lastTouchTeamId: TeamId | null;
  passTargetId: U16 | null;
  rehitLockTicks: U16;
  teleportSeq?: U32;
}

export interface MatchClock {
  elapsedTicks: U32;
  inPlayTicks: U32;
  halfTimeTicks: U32;
}

/** Снимок состояния тика (единственный вход клиента, кроме событий). */
export interface MatchSnapshot {
  contractVersion: typeof CONTRACT_VERSION;
  cfgHash: string;
  tick: U32;
  epoch: U32;
  teleportSeq: U32;
  teleported: boolean;
  phase: Phase;
  half: Half;
  clock: MatchClock;
  score: [number, number];
  players: PlayerSnap[];
  ball: BallSnap;
  teamContext: [TeamContext, TeamContext];
  cameraHint: CameraHint;
  activeTactic: TacticId;
  /** R3.4 (вариант A, additive): активный рестарт — заполняется только в фриз-фазе kickoff. */
  restartKind?: "kickoff" | "goal_kick" | "corner" | "throw_in" | "free_kick";
  restartTeam?: TeamId;
}

// ───────────────────────────── События ─────────────────────────────

export type GkSaveKind = "catch" | "parry" | "punch" | "smother";

export interface EventBase {
  tick: U32;
  teamId?: TeamId;
  playerId?: U16;
  pos: Vec3;
}

export interface BallKickEventData {
  impulse: Vec3; // Н·с
  spin: Vec3; // рад/с
  shotType: ShotType;
  chargeRatio: number;
  speed: number; // м/с
}

/** T-COACH1-шаг3а (coaches/8 A2 Рангник): данные pass-события для пространственных триггеров. */
export interface PassEventData {
  dx: number; // смещение паса по x (глобальные координаты, м)
  dz: number; // смещение паса по z (м)
  isolated: boolean; // адресат без партнёров в радиусе поддержки («изолированный фул-бэк»)
}

export interface PostHitEventData {
  speedBefore: number;
  speedAfter: number;
  normal: Vec3;
  pos: Vec3;
}

export interface GkSaveEventData {
  kind: GkSaveKind;
  speed: number;
  pos: Vec3;
}

export interface GoalEventData {
  teamId: TeamId;
  shotSpeed: number;
  scorerId: U16 | null;
}

export interface TackleEventData {
  tacklerId: U16;
  clean: boolean;
}

export interface SetPieceEventData {
  kind: SetPieceKind;
}

export interface SubstitutionEventData {
  inId: U16;
  outId: U16;
  teamId: TeamId;
}

export interface OffsideEventData {
  teamId: TeamId;
  playerId: U16;
}

/** M12-шаг6 (контракт v2, санкция владельца 24.12): данные событий мутаций. */
export interface MutationEventData {
  mutationId: string;
  /** Уровень 1..levels.size(). */
  level: number;
  tickStart: U32;
  tickEnd: U32;
}

export type MatchEvent =
  | (EventBase & { type: "kickoff" })
  | (EventBase & { type: "goal"; data: GoalEventData })
  | (EventBase & { type: "out_touch" })
  | (EventBase & { type: "out_goal_left" })
  | (EventBase & { type: "out_goal_right" })
  | (EventBase & { type: "goal_kick" })
  | (EventBase & { type: "foul" })
  | (EventBase & { type: "penalty" })
  | (EventBase & { type: "ball_held_gk" })
  | (EventBase & { type: "half_time" })
  | (EventBase & { type: "full_time" })
  | (EventBase & { type: "ball_kick"; data: BallKickEventData })
  | (EventBase & { type: "pass"; data?: PassEventData })
  | (EventBase & { type: "shot" })
  | (EventBase & { type: "tackle"; data: TackleEventData })
  | (EventBase & { type: "tackle_hit"; data: TackleEventData })
  | (EventBase & { type: "slide" })
  | (EventBase & { type: "stumble" })
  | (EventBase & { type: "knockdown" })
  | (EventBase & { type: "post_hit"; data: PostHitEventData })
  | (EventBase & { type: "gk_save"; data: GkSaveEventData })
  | (EventBase & { type: "gk_hold_start" })
  | (EventBase & { type: "set_piece"; data: SetPieceEventData })
  | (EventBase & { type: "substitution"; data: SubstitutionEventData })
  | (EventBase & { type: "offside"; data: OffsideEventData })
  | (EventBase & { type: "mutation_applied"; data: MutationEventData })
  | (EventBase & { type: "mutation_expired"; data: MutationEventData });

export type MatchEventType = MatchEvent["type"];

// ───────────────────────────── HUD ─────────────────────────────

export interface HudCharge {
  ratio: number;
  safeCap: number;
  /** Строго: isOvercharged = ratio > safeCap (F4). Для пенальти safeCap = 0.90. */
  isOvercharged: boolean;
}

export interface HudPassTarget {
  /** null при control_preset "pro" (F8). */
  playerId: U16 | null;
  kind: "ground" | "through" | "cross" | "none";
}

export interface HudSnapshot {
  score: [number, number];
  /** Чистое время in_play, без интерполяции (F13). */
  clock: MatchClock;
  half: Half;
  stamina: Record<U16, number>;
  charge: HudCharge;
  passTarget: HudPassTarget;
  tactic: TacticId;
  setPieceSubstate: SetPieceSubstate | null;
  eventBanner: { type: MatchEventType; text: string; tick: U32 } | null;
  /** R3.5: активный ввод — индикатор «кто вводит»/retreat (additive); null — ввода нет. */
  restart: { kind: "kickoff" | "goal_kick" | "corner" | "throw_in" | "free_kick"; team: TeamId | null } | null;
}
