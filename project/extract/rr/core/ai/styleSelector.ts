// core/ai/styleSelector.ts — 9 стилей ИИ (канон TACTICS §12.7) + контрпрессинг-поля + выбор по ситуации.
// AI-07-шаг1 (24.12): counterPressTicks/pressTriggers по §12.7; новые id — total_football/spartak/wing_play/direct/catenaccio.
// Чистый TS strict, без движков/DOM/Set/Map/RegExp/BigInt/Date.now/math.random.
// Источник чисел: match.json.ai.difficulty_presets (decision_ticks/error_mult/tackle_chance/use_finesse) — ядро;
//   match.json.ai.styles в конфиге отсутствует → профили стилей — fallback-таблица STYLE_TABLE_FALLBACK (при наличии cfg.match.ai.styles читается оттуда).
import type { ImmutableConfig } from "../config/types";

export type AiStyleId =
  | "high_press"
  | "total_football"
  | "tiki_taka"
  | "spartak"
  | "wing_play"
  | "direct"
  | "catenaccio"
  | "counter"
  | "park_the_bus";

/** Триггеры контрпрессинга (TACTICS §12.2). */
export type PressTrigger =
  | "pass_back"
  | "pass_to_wing"
  | "bad_touch"
  | "pass_center_back"
  // T-COACH1-шаг3а (coaches/8 A2 Рангник): пространственные триггеры.
  | "pass_square" // пас поперёк/боковой (advance≈0 при z-сдвиге ≥5 м)
  | "isolated_fullback"; // изолированный адресат (нет партнёров в5 м)

/** Все четыре триггера (11v11-канон §12.6). */
export const ALL_PRESS_TRIGGERS: readonly PressTrigger[] = ["pass_back", "pass_to_wing", "bad_touch", "pass_center_back"];

/** T-COACH1-шаг3а: пространственные триггеры Рангника (coaches/8 A2) — отдельный канал (spatialOn),
 *  НЕ входят в §12.6/§12.7 «все4»: их ловит pressTriggerTick/Kind, реакция — только у
 *  «все-триггерных» стилей (pressTriggers == ALL, §12.7 all). */
export const SPATIAL_PRESS_TRIGGERS: readonly PressTrigger[] = ["pass_square", "isolated_fullback"];

/** AI-08 (БЗ 2.26 A1; TACTICS §12.4): профиль rest-defence — структура за мячом при владении:
 *  агрессивный пресет →2+1, сбалансированный →3+2, прагматик →5+1. */
export type RestDefenceProfile = "2+1" | "3+2" | "5+1";

/** AI-08 (TACTICS §1.3/§13): розыгрыш вратаря — короткий через DEF | длинный вынос | sweeper-keeper. */
export type GkBuildUp = "short" | "long" | "sweeper";
export type AiDifficulty = "easy" | "normal" | "hard";

export interface AiStyleProfile {
  id: AiStyleId;
  label: string;
  /** Вес пасового решения (0..1): выше — больше пасов и короче/умнее поддержка. */
  passBiasWeight: number;
  /** Агрессия прессинга (0..1): выше — выше линия обороны/давление на владеющего. */
  pressAggression: number;
  /** Высота линии/обороны (0..1): 0 — глубокая оборонительная линия, 1 — высокая. */
  lineHeight: number;
  /** Темп (0..1): скорость решений и продвижения мяча. */
  tempo: number;
  /** Интервал принятия решений (тики 60 Гц; берётся из difficulty_presets). */
  decisionTicks: number;
  /** Шанс успешного отбора (0..1; из difficulty_presets). */
  tackleChance: number;
  /** Множитель ошибки исполнения (из difficulty_presets; >1 — хуже). */
  errorMult: number;
  /** Разрешение кручёных/тонких ударов (из difficulty_presets). */
  useFinesse: boolean;
  /** Окно контрпрессинга после потери (тики 60 Гц, 0–360; TACTICS §12.1, база стиля §12.7). */
  counterPressTicks: number;
  /** Триггеры контрпрессинга стиля (TACTICS §12.2; формат-фильтр §12.6 — применять при вызове). */
  pressTriggers: readonly PressTrigger[];
  /** Профиль rest-defence за мячом (БЗ 2.26 A1 → позиция ЦЗ/опорника при владении). */
  restDefenceProfile: RestDefenceProfile;
  /** Розыгрыш вратаря (TACTICS §1.3/§13; лимиты форматов §13.3 — см. effectiveGkBuildUp). */
  gkBuildUp: GkBuildUp;
  /** T-COACH1-шаг2 (coaches/2 A1 Рангник: «отбор → удар в течение10 с» = transition_deadline):
   *  окно перехода в тиках от потери (0 = выкл); отсчёт от lostTick — [ДОПУЩЕНИЕ]. */
  transitionShotTicks: number;
  /** T-COACH1-шаг3в-а (2.25.18 A1): bait_deep — провокация-удержание глубже, пока соперник не
   *  прессует (default false — включается тренерскими пресетами3в-в). */
  provocationBait?: boolean;
  /** T-COACH1-шаг3в-а (2.25.18 A1): tempo_jump — скок-темпа (спринт-предпочтение в окне60
   *  тиков после перехода = потеря соперником) [ДОПУЩЕНИЕ-60]. */
  tempoJump?: boolean;
  /** T-COACH1-шаг3в-б б1 (2.25.13 Нагельсманн, plan:338): морфинг-структуры по триггеру
   *  владения — два под-профиля позиционных параметров (in-poss ↔ OOP). */
  morph?: MorphSpec;
  /** T-COACH1-шаг3в-б б2 (2.25.16/17/23): ман-опека — DEF/MID держат опекаемых
   *  (упрощение на GK/DEF/MID/FWD-категориях [ДОПУЩЕНИЕ]; FB/CB-роли — позже). */
  manMarking?: boolean;
  /** Бьелса spare_cb=1: DEF с max id не опекает (свободный ЦЗ-страховка) [ДОПУЩЕНИЕ]. */
  spareCenterBack?: boolean;
  /** Сложность, применённая к профилю. */
  difficulty: AiDifficulty;
}

export interface SelectStyleOptions {
  styleId?: AiStyleId;
  difficulty?: AiDifficulty;
  /** Разница мячей scoreDiff = мои - соперника (положительно — ведём). */
  scoreDiff?: number;
  /** Минута матча (0..120; default 0). */
  minute?: number;
}

export interface DifficultyPreset {
  decision_ticks: number;
  error_mult: number;
  tackle_chance: number;
  use_finesse: boolean;
}

/** Дефолтный профиль стиля (без полей сложности). */
export type StyleBase = Pick<AiStyleProfile, "id" | "label" | "passBiasWeight" | "pressAggression" | "lineHeight" | "tempo" | "counterPressTicks" | "pressTriggers" | "restDefenceProfile" | "gkBuildUp" | "transitionShotTicks">;

/**
 * Fallback-таблица стилей (match.json.ai.styles отсутствует; не трогаем конфиги).
 * Поля-числа — поведенческие веса 0..1, заданы как дефолтные профили ИИ (тикет).
 */
export const STYLE_TABLE_FALLBACK: Record<AiStyleId, StyleBase> = {
  // Канон-числа §12.7: counterPressTicks/pressAggression/триггеры. park_the_bus press 0.15 (§12.7).
  high_press: { id: "high_press", label: "Высокий прессинг", passBiasWeight: 0.5, pressAggression: 0.95, lineHeight: 0.9, tempo: 0.8, counterPressTicks: 360, pressTriggers: ALL_PRESS_TRIGGERS , restDefenceProfile: "2+1", gkBuildUp: "sweeper", transitionShotTicks: 0 },
  total_football: { id: "total_football", label: "Тотальный футбол", passBiasWeight: 0.8, pressAggression: 0.8, lineHeight: 0.7, tempo: 0.65, counterPressTicks: 300, pressTriggers: ALL_PRESS_TRIGGERS , restDefenceProfile: "2+1", gkBuildUp: "sweeper", transitionShotTicks: 0 },
  tiki_taka: { id: "tiki_taka", label: "Тики-така", passBiasWeight: 0.9, pressAggression: 0.55, lineHeight: 0.7, tempo: 0.45, counterPressTicks: 240, pressTriggers: ["pass_back", "bad_touch"] , restDefenceProfile: "3+2", gkBuildUp: "short", transitionShotTicks: 0 },
  spartak: { id: "spartak", label: "Спартак-стиль", passBiasWeight: 0.5, pressAggression: 0.5, lineHeight: 0.5, tempo: 0.5, counterPressTicks: 180, pressTriggers: ["pass_back", "bad_touch"] , restDefenceProfile: "3+2", gkBuildUp: "short", transitionShotTicks: 0 },
  wing_play: { id: "wing_play", label: "Игра флангами", passBiasWeight: 0.55, pressAggression: 0.45, lineHeight: 0.45, tempo: 0.7, counterPressTicks: 120, pressTriggers: ["pass_to_wing"] , restDefenceProfile: "3+2", gkBuildUp: "short", transitionShotTicks: 0 },
  direct: { id: "direct", label: "Прямой футбол", passBiasWeight: 0.3, pressAggression: 0.4, lineHeight: 0.4, tempo: 0.85, counterPressTicks: 60, pressTriggers: ["pass_back"] , restDefenceProfile: "3+2", gkBuildUp: "long", transitionShotTicks: 0 },
  catenaccio: { id: "catenaccio", label: "Катеначчо", passBiasWeight: 0.3, pressAggression: 0.3, lineHeight: 0.2, tempo: 0.35, counterPressTicks: 0, pressTriggers: [] , restDefenceProfile: "5+1", gkBuildUp: "long", transitionShotTicks: 0 },
  counter: { id: "counter", label: "Контратака", passBiasWeight: 0.45, pressAggression: 0.35, lineHeight: 0.35, tempo: 0.9, counterPressTicks: 0, pressTriggers: [] , restDefenceProfile: "5+1", gkBuildUp: "long", transitionShotTicks: 0 },
  park_the_bus: { id: "park_the_bus", label: "Автобус", passBiasWeight: 0.25, pressAggression: 0.15, lineHeight: 0.1, tempo: 0.25, counterPressTicks: 0, pressTriggers: [] , restDefenceProfile: "5+1", gkBuildUp: "long", transitionShotTicks: 0 },
};

export const AI_STYLE_IDS: AiStyleId[] = ["high_press", "total_football", "tiki_taka", "spartak", "wing_play", "direct", "catenaccio", "counter", "park_the_bus"];

// === AI-07-шаг3 (TACTICS §12.4/§12.6, БЗ 2.26) ===

/** Спецификация rest-defence по формату (§12.4): restMin/restMax — диапазон страховки за мячом
 *  («всегда ≥ restDefenceCount»), pressers — максимум игроков в прессинге («Давят» §12.6). */
export interface RestDefenceSpec {
  restMin: number;
  restMax: number;
  pressers: number;
}

export function restDefenceSpecFor(formatId: string): RestDefenceSpec {
  if (formatId === "11v11") return { restMin: 2, restMax: 3, pressers: 3 };
  if (formatId === "5v5") return { restMin: 1, restMax: 2, pressers: 2 };
  return { restMin: 1, restMax: 1, pressers: 1 };
}

/** Триггеры прессинга, доступные формату (§12.6): 3v3 — pass_back/bad_touch; 5v5 — +pass_to_wing;
 *  11v11 — все 4 (включая pass_center_back). */
export function formatPressTriggers(formatId: string): PressTrigger[] {
  if (formatId === "3v3") return ["pass_back", "bad_touch"];
  if (formatId === "5v5") return ["pass_back", "bad_touch", "pass_to_wing"];
  return [...ALL_PRESS_TRIGGERS];
}

/** Формат-фильтрация триггеров (§12.6): есть ли у стиля хотя бы один триггер этого формата —
 *  без него контрпрессинг стиля не стартует (cpOn в AiSystem). */
export function stylePressAvailable(profile: { pressTriggers: readonly PressTrigger[] }, formatId: string): boolean {
  const avail = formatPressTriggers(formatId);
  for (let i = 0; i < profile.pressTriggers.size(); i++) {
    for (let j = 0; j < avail.size(); j++) {
      if (profile.pressTriggers[i] === avail[j]) return true;
    }
  }
  return false;
}

// === AI-08 (TACTICS §13, БЗ 2.26 A1) ===

/** Лимит §13.3: build-up (short) в3v3 запрещён → длинный вынос; sweeper распределяет длинно
 *  (длинные переводы — во всех форматах). */
export function effectiveGkBuildUp(buildUp: GkBuildUp, formatId: string): "short" | "long" {
  if (buildUp === "short" && formatId !== "3v3") return "short";
  return "long";
}

/** A1 (БЗ 2.26): сколько глубоких полевых держит структуру за мячом при владении (rest-defence):
 * 2+1 →3,3+2 →5,5+1 →6, но не больше outfield−1 (минимум1 игрок вперёд). */
export function possessionHoldCount(profile: RestDefenceProfile, outfieldCount: number): number {
  const structural = profile === "2+1" ? 3 : profile === "3+2" ? 5 : 6;
  return math.min(structural, math.max(0, outfieldCount - 1));
}

/** A8 (БЗ 2.26): глубина задника —10–15 м позади мяча по профилю (агрессивный выше →10,
 * прагматик ниже →15); якорь слайдера M10, калибровка перегоном200×2. */
export function possessionHoldDepthM(profile: RestDefenceProfile): number {
  return profile === "2+1" ? 10 : profile === "3+2" ? 12 : 15;
}

// ─────────── T-COACH1-шаг1: школьные пресеты ИИ (БЗ 2.25 A1/A3; план §14.12) ───────────

/** Школа тренерской философии (БЗ 2.25 §1: S1 позиционная … S5 реляционизм). */
export type SchoolId = "S1" | "S2" | "S3" | "S4" | "S5";

export const SCHOOL_IDS: readonly SchoolId[] = ["S1", "S2", "S3", "S4", "S5"];

/** Профиль школы: дельты поверх базового стиля (A1: «школьные пресеты поверх AiStyleProfile»).
 * Значения — [ДОПУЩЕНИЕ-калибровка] (2.25 A3: «значения калибровать перегоном200×2»);
 * знаки — по ядрам школ из2.25 §1 (см. комментарии). */
export interface SchoolProfile {
  id: SchoolId;
  label: string;
  /** A1-параметры: вес паса (короткая/вертикальная поддержка). */
  passBiasWeightDelta: number;
  /** A1: агрессия давления («потеря = триггер» у S2, «минимизация риска» у S3). */
  pressAggressionDelta: number;
  /** A1: высота линии (высокая у S1/S2/S4, низкий блок у S3). */
  lineHeightDelta: number;
  /** A1: темп решений/продвижения (вертикаль S2, выдержка S1/S3). */
  tempoDelta: number;
  /** Опциональный якорь окна контрпрессинга школы (тики; клэмп §12.10–360).
   * S2:300 = «5-секундное правило» Клоппа (coaches/7 A1) — эталон короткого окна гегена. */
  counterPressTicks?: number;
}

export const SCHOOL_TABLE: Record<SchoolId, SchoolProfile> = {
  // S1 позиционная (Кройф/Гвардиола/Артета/Энрике): владение как оборона, выдержка, высокая линия.
  S1: { id: "S1", label: "Позиционная", passBiasWeightDelta: 0.1, pressAggressionDelta: 0, lineHeightDelta: 0.05, tempoDelta: -0.05 },
  // S2 гегенпрессинг (Рангник/Клопп/Нагельсманн): потеря=триггер, давление, вертикаль;
  // окно5 с (Клопп, coaches/7 A1) →300 тиков, клэмп §12.1.
  S2: { id: "S2", label: "Гегенпрессинг", passBiasWeightDelta: -0.05, pressAggressionDelta: 0.15, lineHeightDelta: 0.1, tempoDelta: 0.1, counterPressTicks: 300 },
  // S3 катеначчо→прагматизм (Эррера/Моуринью/Симеоне/Аллегри): низкий блок, контр-атака, риск↓.
  S3: { id: "S3", label: "Прагматизм", passBiasWeightDelta: -0.05, pressAggressionDelta: -0.1, lineHeightDelta: -0.15, tempoDelta: -0.05 },
  // S4 тотальный футбол (Михелс/Лобановский/Сакки): универсализм, компактность, высокая линия.
  S4: { id: "S4", label: "Тотальный", passBiasWeightDelta: 0.05, pressAggressionDelta: 0.05, lineHeightDelta: 0.1, tempoDelta: 0.05 },
  // S5 реляционизм (Диниз/Анчелотти): свобода/гибкость, слабая структура без дисциплины.
  S5: { id: "S5", label: "Реляционизм", passBiasWeightDelta: 0.05, pressAggressionDelta: -0.05, lineHeightDelta: 0, tempoDelta: 0.05 },
};

/** Школа из cfg.match.ai.school (H8: оверрайд в match.json; невалидное/нет ключа → undefined = без изменений).
 * NOTE: prod readMatch не копирует "ai" (gap отдельной задачей — как у styles): в проде fallback-only. */
export function readSchoolId(cfg: ImmutableConfig | undefined): SchoolId | undefined {
  const ai = cfg ? asObj((cfg.match as unknown as Record<string, unknown>)["ai"]) : {};
  const v = ai["school"];
  if (type(v) === "string") {
    const s = v as string;
    for (let i = 0; i < SCHOOL_IDS.size(); i++) if (SCHOOL_IDS[i] === s) return s as SchoolId;
  }
  return undefined;
}

/** «Школа поверх стиля» (A1): дельты4-параметров с клэмпом0..1; прочие поля профиля не меняются.
 * school=null → тот же профиль (инвариант: без cfg поведение бит-в-бит не меняется). */
export function effectiveSchoolProfile(base: AiStyleProfile, school: SchoolId | undefined): AiStyleProfile {
  if (school === undefined) return base;
  const s = SCHOOL_TABLE[school];
  const clamp01 = (x: number): number => math.max(0, math.min(1, x));
  return {
    ...base,
    passBiasWeight: clamp01(base.passBiasWeight + s.passBiasWeightDelta),
    pressAggression: clamp01(base.pressAggression + s.pressAggressionDelta),
    lineHeight: clamp01(base.lineHeight + s.lineHeightDelta),
    tempo: clamp01(base.tempo + s.tempoDelta),
    // Школьный якорь окна (S2=300): замена с клэмпом §12.1 (0–360).
    counterPressTicks:
      s.counterPressTicks !== undefined
        ? math.max(0, math.min(360, s.counterPressTicks))
        : base.counterPressTicks,
  };
}

// ─────────── T-COACH1-шаг3б: club-DNA Эредивизи (БЗ 2.28 A1/A6) ───────────

/** Клуб D1 (2.28,18 шт): архетипы-профили; имена тренеров — IP-этап (A6), в симе — только клуб-ид. */
export type ClubDnaId =
  | "ajax" | "psv" | "feyenoord" | "twente" | "az"
  | "nec" | "utrecht" | "groningen" | "heerenveen"
  | "ado" | "cambuur" | "willem2"
  | "excelsior" | "telstar" | "goahead" | "fortuna" | "pec" | "sparta";

export const CLUB_DNA_IDS: readonly ClubDnaId[] = [
  "ajax", "psv", "feyenoord", "twente", "az",
  "nec", "utrecht", "groningen", "heerenveen",
  "ado", "cambuur", "willem2",
  "excelsior", "telstar", "goahead", "fortuna", "pec", "sparta",
];

/** Пресет клуба: школа (×дельты) + опциональные якоря2.28 A1. Значения дельт —
 *  [АРХЕТИПЫ-ДОПУЩЕНИЕ] по правилу дефолта2.28 §1 (топ=S1/S2, середина=S3×S4, аутсайдер=S3). */
export interface ClubDnaProfile {
  id: ClubDnaId;
  label: string;
  school: SchoolId;
  restDefenceProfile?: RestDefenceProfile;
  counterPressTicks?: number;
  passBiasWeightDelta?: number;
  pressAggressionDelta?: number;
  lineHeightDelta?: number;
  tempoDelta?: number;
}

export const CLUB_DNA_TABLE: Record<ClubDnaId, ClubDnaProfile> = {
  // Топ-4 по источникам2.28 §1:
  // Ajax (Михель, S1×S2): владение=старт, ранний пресс+мгновенный отбор, «11 атакуют» →2+1.
  ajax: { id: "ajax", label: "Ajax", school: "S1", restDefenceProfile: "2+1", passBiasWeightDelta: 0.05, pressAggressionDelta: 0.05 },
  // PSV (Босз, S2×S1): press-window↑ (360 = макс §12.1), оборона впереди → vulnerability = высокая линия.
  psv: { id: "psv", label: "PSV", school: "S2", counterPressTicks: 360, lineHeightDelta: 0.05, pressAggressionDelta: 0.05 },
  // Feyenoord (ван Бронкхорст, S3×S2): быстрый контр-вертикаль.
  feyenoord: { id: "feyenoord", label: "Feyenoord", school: "S3", tempoDelta: 0.1 },
  // Twente (ван ден Бром, S3): лучшая оборона-25/26 → low-block5+1.
  twente: { id: "twente", label: "Twente", school: "S3", restDefenceProfile: "5+1", lineHeightDelta: -0.05 },
  // AZ: S1-модерн [ДОПУЩЕНИЕ].
  az: { id: "az", label: "AZ", school: "S1" },
  // Середина: S3×S4 смесь [ДОПУЩЕНИЕ] — компактность+вертикаль при подъёме.
  nec: { id: "nec", label: "NEC", school: "S3", tempoDelta: 0.05 },
  utrecht: { id: "utrecht", label: "Utrecht", school: "S3", tempoDelta: 0.05 },
  groningen: { id: "groningen", label: "Groningen", school: "S3", tempoDelta: 0.05 },
  heerenveen: { id: "heerenveen", label: "Heerenveen", school: "S3", tempoDelta: 0.05 },
  // Промоушен: S3 underdog [ДОПУЩЕНИЕ] — низкий блок+дозированный пресс.
  ado: { id: "ado", label: "ADO", school: "S3", restDefenceProfile: "5+1", pressAggressionDelta: -0.05 },
  cambuur: { id: "cambuur", label: "Cambuur", school: "S3", restDefenceProfile: "5+1", pressAggressionDelta: -0.05 },
  willem2: { id: "willem2", label: "Willem II", school: "S3", restDefenceProfile: "5+1", pressAggressionDelta: -0.05 },
  // Мелкие: S3-дефолт [ДОПУЩЕНИЕ].
  excelsior: { id: "excelsior", label: "Excelsior", school: "S3" },
  telstar: { id: "telstar", label: "Telstar", school: "S3" },
  goahead: { id: "goahead", label: "Go Ahead", school: "S3" },
  fortuna: { id: "fortuna", label: "Fortuna", school: "S3" },
  pec: { id: "pec", label: "PEC", school: "S3" },
  sparta: { id: "sparta", label: "Sparta", school: "S3" },
};

/** Клуб из строки (MatchOptions.aiClubs); невалидное → undefined (без пресета). */
export function normalizeClubId(v: string | undefined): ClubDnaId | undefined {
  if (v === undefined) return undefined;
  for (let i = 0; i < CLUB_DNA_IDS.size(); i++) if (CLUB_DNA_IDS[i] === v) return v as ClubDnaId;
  return undefined;
}

/** «Клуб поверх профиля» (2.28 A1): клубная школа + клуб-дельты/якоря; club=undefined → бит-в-бит. */
export function clubDnaProfile(base: AiStyleProfile, club: ClubDnaId | undefined): AiStyleProfile {
  if (club === undefined) return base;
  const c = CLUB_DNA_TABLE[club];
  const out = effectiveSchoolProfile(base, c.school);
  const clamp01 = (x: number): number => math.max(0, math.min(1, x));
  const r: AiStyleProfile = {
    ...out,
    passBiasWeight: c.passBiasWeightDelta !== undefined ? clamp01(out.passBiasWeight + c.passBiasWeightDelta) : out.passBiasWeight,
    pressAggression: c.pressAggressionDelta !== undefined ? clamp01(out.pressAggression + c.pressAggressionDelta) : out.pressAggression,
    lineHeight: c.lineHeightDelta !== undefined ? clamp01(out.lineHeight + c.lineHeightDelta) : out.lineHeight,
    tempo: c.tempoDelta !== undefined ? clamp01(out.tempo + c.tempoDelta) : out.tempo,
    restDefenceProfile: c.restDefenceProfile !== undefined ? c.restDefenceProfile : out.restDefenceProfile,
    counterPressTicks:
      c.counterPressTicks !== undefined ? math.max(0, math.min(360, c.counterPressTicks)) : out.counterPressTicks,
  };
  return r;
}

/** Нормализация id стиля ИИ: валидный id одного из 4 стилей, иначе undefined. */
/** T-COACH1-шаг3в-б б1: дельты структурных параметров под фазу владения. */
export interface MorphParams {
  /** Сдвиг lineHeight (→ lineRatio позиционной линии), клэмп 0..1 к базе. */
  lineHeightDelta?: number;
  /** Множитель ширины z-раскидки позиционных (>1 — шире, <1 — компактнее). */
  widthDelta?: number;
  /** Сдвиг pressAggression для спринт-порога давления. */
  pressAggressionDelta?: number;
}

/** Морфинг-спека: два под-профиля по триггеру владения (2.25.13: in-poss ↔ OOP). */
export interface MorphSpec {
  inPossession: MorphParams;
  outOfPossession: MorphParams;
}

/** Параметры морфинга для фазы: hasBall=нашё ли владение (триггер — ownerTeam, спека б1).
 *  Без morph → undefined (бит-в-бит поведения). Дельты НЕ клэмпятся здесь — применяются
 *  в точке использования (lineRatio/spd/width). */
export function morphParamsFor(profile: AiStyleProfile, hasBall: boolean): MorphParams | undefined {
  const m = profile.morph;
  if (m === undefined) return undefined;
  return hasBall ? m.inPossession : m.outOfPossession;
}

/** T-COACH1-шаг3в-а (2.25.15 A1): словарь «вариантов под соперника» — [ДОПУЩЕНИЕ-конфигурация
 *  по смыслу: против пресса → глубже/ниже темп, против блока → перегруз-изоляция]. */
export const ADAPTATION_TABLE: Partial<Record<AiStyleId, Partial<AiStyleProfile>>> = {
  tiki_taka: { tempo: 0.55 },
  high_press: { tempo: 0.7, passBiasWeight: 0.6 },
  total_football: { tempo: 0.65 },
  catenaccio: { tempo: 0.65, lineHeight: 0.55 },
  counter: { tempo: 0.65 },
  park_the_bus: { tempo: 0.6 },
  wing_play: { passBiasWeight: 0.6 },
  direct: { tempo: 0.65 },
  spartak: { tempo: 0.65 },
};

/** Вариант-профиль под соперника (oppStyleId мусор/нет варианта → бит-в-бит base). */
export function effectiveAdaptedProfile(base: AiStyleProfile, oppStyleId: AiStyleId | undefined): AiStyleProfile {
  if (oppStyleId === undefined) return base;
  const v = ADAPTATION_TABLE[oppStyleId];
  if (v === undefined) return base;
  const c01 = (x: number): number => math.max(0, math.min(1, x));
  const out: AiStyleProfile = { ...base };
  if (v.lineHeight !== undefined) out.lineHeight = c01(v.lineHeight);
  if (v.tempo !== undefined) out.tempo = c01(v.tempo);
  if (v.passBiasWeight !== undefined) out.passBiasWeight = c01(v.passBiasWeight);
  return out;
}

export function normalizeAiStyleId(raw: unknown): AiStyleId | undefined {
  if (
    raw === "high_press" || raw === "total_football" || raw === "tiki_taka" || raw === "spartak" ||
    raw === "wing_play" || raw === "direct" || raw === "catenaccio" || raw === "counter" || raw === "park_the_bus"
  ) {
    return raw;
  }
  return undefined;
}

/** Fallback difficulty_presets (если cfg.match.ai.difficulty_presets отсутствует). */
export const DIFFICULTY_FALLBACK: Record<AiDifficulty, DifficultyPreset> = {
  easy: { decision_ticks: 24, error_mult: 1.6, tackle_chance: 0.45, use_finesse: false },
  normal: { decision_ticks: 12, error_mult: 1.0, tackle_chance: 0.65, use_finesse: true },
  hard: { decision_ticks: 5, error_mult: 0.65, tackle_chance: 0.85, use_finesse: true },
};

/** Пороги выбора стиля по счёту/времени (дефолты тикета, не из конфига). */
export const STYLE_RULES = {
  /** Проигрываем (scoreDiff < 0) — high_press. */
  losingThreshold: 0,
  /** Ведём крупно (scoreDiff >= bigLead) и минута >= lateMinute — park_the_bus. */
  bigLead: 2,
  lateMinute: 75,
  /** Ведём (scoreDiff > 0) — counter. Ничья/лёгкий перевес — tiki_taka. */
} as const;

function asObj(v: unknown): Record<string, unknown> {
  return type(v) === "table" ? (v as Record<string, unknown>) : {};
}

function num(v: unknown, fallback: number): number {
  return type(v) === "number" && math.isfinite(v as number) ? (v as number) : fallback;
}

/** Значение-enum из конфига: строка из allowed, иначе fallback (H8: override в match.json.ai.styles). */
function oneOf<T extends string>(v: unknown, fallback: T, allowed: readonly T[]): T {
  if (type(v) === "string") {
    const s = v as string;
    for (let i = 0; i < allowed.size(); i++) if (allowed[i] === s) return s as T;
  }
  return fallback;
}

/** Прочитать difficulty_presets из cfg.match.ai (fallback DIFFICULTY_FALLBACK). */
export function readDifficultyPreset(cfg: ImmutableConfig | undefined, difficulty: AiDifficulty): DifficultyPreset {
  const fb = DIFFICULTY_FALLBACK[difficulty];
  const ai = cfg ? asObj((cfg.match as unknown as Record<string, unknown>)["ai"]) : {};
  const presets = asObj(ai["difficulty_presets"]);
  const p = asObj(presets[difficulty]);
  return {
    decision_ticks: num(p["decision_ticks"], fb.decision_ticks),
    error_mult: num(p["error_mult"], fb.error_mult),
    tackle_chance: num(p["tackle_chance"], fb.tackle_chance),
    use_finesse: type(p["use_finesse"]) === "boolean" ? (p["use_finesse"] as boolean) : fb.use_finesse,
  };
}

/** Прочитать базовый профиль стиля: cfg.match.ai.styles[id] (если есть) иначе STYLE_TABLE_FALLBACK[id]. */
export function readStyleBase(cfg: ImmutableConfig | undefined, id: AiStyleId): StyleBase {
  const fb = STYLE_TABLE_FALLBACK[id];
  const ai = cfg ? asObj((cfg.match as unknown as Record<string, unknown>)["ai"]) : {};
  const styles = asObj(ai["styles"]);
  const s = asObj(styles[id]);
  return {
    id,
    label: type(s["label"]) === "string" ? (s["label"] as string) : fb.label,
    passBiasWeight: num(s["passBiasWeight"], fb.passBiasWeight),
    pressAggression: num(s["pressAggression"], fb.pressAggression),
    lineHeight: num(s["lineHeight"], fb.lineHeight),
    tempo: num(s["tempo"], fb.tempo),
    // counterPressTicks можно задать в match.json.ai.styles[id]; триггеры — только fallback
    // (массивы из config — после H8/tactics.json).
    counterPressTicks: num(s["counterPressTicks"], fb.counterPressTicks),
    pressTriggers: fb.pressTriggers,
    // AI-08: override в match.json.ai.styles[id]; массивы/тактики — после H8/tactics.json.
    restDefenceProfile: oneOf(s["restDefenceProfile"], fb.restDefenceProfile, ["2+1", "3+2", "5+1"]),
    gkBuildUp: oneOf(s["gkBuildUp"], fb.gkBuildUp, ["short", "long", "sweeper"]),
    // T-COACH1-шаг2: override match.json.ai.styles[id].transitionShotTicks (0 = выкл).
    transitionShotTicks: math.max(0, num(s["transitionShotTicks"], fb.transitionShotTicks)),
  };
}

/** Детерминированный выбор стиля по ситуации: проигрываем → high_press; ведём крупно в конце → park_the_bus; ведём → counter; иначе → tiki_taka. */
export function pickStyleBySituation(scoreDiff: number, minute: number): AiStyleId {
  if (scoreDiff < STYLE_RULES.losingThreshold) return "high_press";
  if (scoreDiff >= STYLE_RULES.bigLead && minute >= STYLE_RULES.lateMinute) return "park_the_bus";
  if (scoreDiff > 0) return "counter";
  return "tiki_taka";
}

/**
 * Выбор профиля ИИ-стиля.
 * Если styleId задан — берётся он; иначе — pickStyleBySituation(scoreDiff ?? 0, minute ?? 0).
 * difficulty (default "normal") берёт decisionTicks/tackleChance/errorMult/useFinesse из match.json.ai.difficulty_presets.
 */
export function selectAiStyle(cfg: ImmutableConfig, opts?: SelectStyleOptions): AiStyleProfile {
  const o = opts ?? {};
  const difficulty: AiDifficulty = o.difficulty !== undefined ? o.difficulty : "normal";
  const scoreDiff = o.scoreDiff !== undefined ? o.scoreDiff : 0;
  const minute = o.minute !== undefined ? o.minute : 0;
  const id: AiStyleId = o.styleId !== undefined ? o.styleId : pickStyleBySituation(scoreDiff, minute);
  const base = readStyleBase(cfg, id);
  const dp = readDifficultyPreset(cfg, difficulty);
  const profile: AiStyleProfile = {
    ...base,
    decisionTicks: dp.decision_ticks,
    tackleChance: dp.tackle_chance,
    errorMult: dp.error_mult,
    useFinesse: dp.use_finesse,
    difficulty,
  };
  // T-COACH1-шаг1 (2.25 A1): школа из cfg.match.ai.school поверх базового стиля.
  return effectiveSchoolProfile(profile, readSchoolId(cfg));
}


// ─────────── T-COACH1-шаг3в-в: тренерские пресеты (БЗ coaches/2.25.19–29, plan:343/344) ───────────

/** Нейтральные архетип-пресеты тренеров (IP A6: без имён реальных лиц — решение владельца). */
export type CoachPresetId =
  | "midblock_master" | "invert_architect" | "squad_selector" | "rotation_master"
  | "overload_isolator" | "numeric_overload" | "era_manager" | "youth_builder"
  | "individual_messages" | "onboarding_guru" | "provoker" | "adaptive_pragmatist"
  | "morph_master" | "gasperrini" | "bielsa";

export const COACH_PRESET_IDS: readonly CoachPresetId[] = [
  "midblock_master", "invert_architect", "squad_selector", "rotation_master",
  "overload_isolator", "numeric_overload", "era_manager", "youth_builder",
  "individual_messages", "onboarding_guru", "provoker", "adaptive_pragmatist",
  "morph_master", "gasperrini", "bielsa",
];

/** Пресет тренера: layer=match — профильные дельты/флаги; layer=career — pendingMechanics
 *  (нет механики в матче → Волна7/кластеры A–B). */
export interface CoachPreset {
  id: CoachPresetId;
  /** Нейтральный архетип-ярлык (IP A6). */
  label: string;
  /** Файл-источник coaches/2.25.x (трассировка БЗ). */
  source: string;
  layer: "match" | "career";
  school: SchoolId;
  passBiasWeightDelta?: number;
  pressAggressionDelta?: number;
  lineHeightDelta?: number;
  tempoDelta?: number;
  provocationBait?: boolean;
  tempoJump?: boolean;
  restDefenceProfile?: RestDefenceProfile;
  counterPressTicks?: number;
  /** Морфинг-подпрофили (шаг3в-б б1 — механика реализована). */
  morph?: MorphSpec;
  /** Ман-опека (шаг3в-б б2 — механика реализована). */
  manMarking?: boolean;
  spareCenterBack?: boolean;
  /** Механики без реализации: "man_mark" → шаг3в-б б2; "fb_invert" → FB-роли;
   *  остальные → Волна7 (кластеры A–B). */
  pendingMechanics?: string[];
}

export const COACH_PRESETS: Record<CoachPresetId, CoachPreset> = {
  // Батч4-часть1 (plan:343):
  midblock_master: { id: "midblock_master", label: "Мастер-мидблок", source: "coaches/2.25.19", layer: "match", school: "S3", lineHeightDelta: -0.05, pressAggressionDelta: -0.05 }, // [ДОПУЩЕНИЕ] «экранирование центра» → ниже/умереннее; «≤1 правка за окно» — нет механики
  invert_architect: { id: "invert_architect", label: "Архитектор-инверсия", source: "coaches/2.25.20", layer: "match", school: "S1", passBiasWeightDelta: 0.05, tempoDelta: 0.05, pendingMechanics: ["fb_invert"] }, // [ДОПУЩЕНИЕ] fb_invert-семантика → build-up-вес
  squad_selector: { id: "squad_selector", label: "Селектор-ролей", source: "coaches/2.25.21", layer: "match", school: "S4", pressAggressionDelta: 0.05, pendingMechanics: ["morphing"] }, // [ДОПУЩЕНИЕ]; морфинг-по-кадру → 3в-б
  rotation_master: { id: "rotation_master", label: "Мастер-ротаций", source: "coaches/2.25.22", layer: "career", school: "S4", pendingMechanics: ["rotation"] }, // rotation-budget-по-усталости → нет в матче
  overload_isolator: { id: "overload_isolator", label: "Перегруз-изолятор", source: "coaches/2.25.23", layer: "match", school: "S1", tempoDelta: 0.05, passBiasWeightDelta: 0.05, manMarking: true }, // [ДОПУЩЕНИЕ] overload→isolate; «ман-на-90» → manMarking ✓ (б2)
  numeric_overload: { id: "numeric_overload", label: "Числовой-перегруз", source: "coaches/2.25.24", layer: "match", school: "S4", tempoDelta: 0.05, pendingMechanics: ["restart_carousel"] }, // [ДОПУЩЕНИЕ]; карусель-рестарта → setpiece_schemes (T-TACT1d)
  // Батч4-часть2 (plan:344):
  era_manager: { id: "era_manager", label: "Менеджер-эпох", source: "coaches/2.25.25", layer: "career", school: "S3", pendingMechanics: ["era_rule"] }, // правило-смены-эпохи → карьера; ответ-на-посессионного → ADAPTATION_TABLE (generic)
  youth_builder: { id: "youth_builder", label: "Строитель-молодёжи", source: "coaches/2.25.26", layer: "career", school: "S1", pendingMechanics: ["academy"] }, // развитие-схемы-от-состава → кластер A (Волна7)
  individual_messages: { id: "individual_messages", label: "Индивидуал-коммуникатор", source: "coaches/2.25.28", layer: "career", school: "S3", pendingMechanics: ["individual_messages"] }, // Слуцкий: месседж×аналитика → кластер B (Волна7)
  onboarding_guru: { id: "onboarding_guru", label: "Гуру-онбординга", source: "coaches/2.25.29", layer: "career", school: "S3", pendingMechanics: ["onboarding"] }, // Черчесов: сложность ИИ по матчам цикла → progression
  // Батч3 — уже реализованные механики (3в-а):
  provoker: { id: "provoker", label: "Провокатор", source: "coaches/2.25.18", layer: "match", school: "S1", provocationBait: true, tempoJump: true }, // Де Дзерби: bait_deep + tempo_jump (2.25.18 A1)
  adaptive_pragmatist: { id: "adaptive_pragmatist", label: "Адаптивный-прагматик", source: "coaches/2.25.15", layer: "match", school: "S3" }, // Аллегри: адаптация-словарь уже generic (ADAPTATION_TABLE), пресет — якорь школы
  // Шаг3в-б б1 (plan:338): Нагельсманн in-poss3-2-4-1 ↔ OOP4-4-2 по триггеру владения.
  morph_master: { id: "morph_master", label: "Мастер-морфинга", source: "coaches/2.25.13", layer: "match", school: "S2",
    morph: {
      inPossession: { lineHeightDelta: 0.05, widthDelta: 0.1 },      // шире+выше при владении [ДОПУЩЕНИЕ]
      outOfPossession: { lineHeightDelta: -0.05, widthDelta: -0.15, pressAggressionDelta: 0.05 }, // компактнее без мяча [ДОПУЩЕНИЕ]
    } },
  // Шаг3в-б б2 (plan:338): man-mark-механика.
  gasperrini: { id: "gasperrini", label: "Мастер-опеки", source: "coaches/2.25.16", layer: "match", school: "S2", manMarking: true }, // man_orient=on, trap-фланг → позже [ДОПУЩЕНИЕ-школа]
  bielsa: { id: "bielsa", label: "Умный-хаос", source: "coaches/2.25.17", layer: "match", school: "S2", manMarking: true, spareCenterBack: true, pressAggressionDelta: 0.05 }, // man_mark+spare_cb=1, интенсивность [ДОПУЩЕНИЕ]
};

/** Пресет из строки (MatchOptions.aiCoaches); невалидное → undefined. */
export function normalizeCoachId(v: string | undefined): CoachPresetId | undefined {
  if (v === undefined) return undefined;
  for (let i = 0; i < COACH_PRESET_IDS.size(); i++) if (COACH_PRESET_IDS[i] === v) return v as CoachPresetId;
  return undefined;
}

/** Применение пресета: дельты (c01) + флаги + якоря поверх base. */
export function coachPresetApply(base: AiStyleProfile, c: CoachPreset): AiStyleProfile {
  const c01 = (x: number): number => math.max(0, math.min(1, x));
  const out: AiStyleProfile = { ...base };
  if (c.passBiasWeightDelta !== undefined) out.passBiasWeight = c01(base.passBiasWeight + c.passBiasWeightDelta);
  if (c.pressAggressionDelta !== undefined) out.pressAggression = c01(base.pressAggression + c.pressAggressionDelta);
  if (c.lineHeightDelta !== undefined) out.lineHeight = c01(base.lineHeight + c.lineHeightDelta);
  if (c.tempoDelta !== undefined) out.tempo = c01(base.tempo + c.tempoDelta);
  if (c.provocationBait === true) out.provocationBait = true;
  if (c.tempoJump === true) out.tempoJump = true;
  if (c.restDefenceProfile !== undefined) out.restDefenceProfile = c.restDefenceProfile;
  if (c.counterPressTicks !== undefined) out.counterPressTicks = math.max(0, math.min(360, c.counterPressTicks));
  if (c.morph !== undefined) out.morph = c.morph;
  if (c.manMarking === true) out.manMarking = true;
  if (c.spareCenterBack === true) out.spareCenterBack = true;
  return out;
}

/** «Тренер поверх клуба» (2.28 A2): дельты/флаги пресета; id=undefined → бит-в-бит. */
export function coachPresetProfile(base: AiStyleProfile, id: CoachPresetId | undefined): AiStyleProfile {
  if (id === undefined) return base;
  return coachPresetApply(base, COACH_PRESETS[id]);
}
