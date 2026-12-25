import { objectKeys, isArray, arraySlice, sortBy, strSlice, strCharCodeAt, strIndexOf, strStartsWith, strReplaceLiteral } from "../../shared/luau";
// core/input/ActionResolver.ts — InputFrame + состояние → Command[] (Волна 3, Core-1).
// Чистый детерминированный TS (60 Гц): без движков/DOM/IO, без Set/Map/RegExp, без Date/math.random.
//
// БИТЫ (соглашение для Caller и тестов):
//   • buttons: буква A-Z → 1 << ((charCode - 65) & 31) (A=бит 0 … Z=бит 25).
//   • modifiers: "^X" → тот же бит для буквы X (^C → бит 2, ^Z → бит 25, ^Q → бит 16).
//
// Раскладка НЕ хардкодится: берётся из cfg.controls.profiles.standard.keyboard (actionId → string[] токенов).
// Токены: "S" кнопка; "^C" модификатор; ":hold" удержание; ":x2" двойное нажатие; ":charge" заряд;
// ":timed" второй тап; ":within_Xs" окно; ">" шаг комбо; условия DIR / DIR_ANY / DIR_* / NO_DIR / DIR_NONE /
// IN_FLIGHT / AERIAL / NEAR.
//
// СЕМАНТИКА:
//   • Биндинг активен, если нажаты все его буквы-кнопки (buttons), нажаты все модификаторы (modifiers) и
//     выполнены условия. Биндинг без букв (drib.close ["^Z","DIR"], drib.shield ["^Z","DIR_ANY"]) активен
//     при наличии направления (move != 0).
//   • ^Z+S — pass.manual (моды дают +12 к score и бьют S); но pass.ground при ^Z+S не эмитится: у группы
//     «кнопка S» побеждает только вариант с наибольшим score (см. usedMain).
//   • :x2 / :timed (shot.low_driven ["D:x2"], shot.timed ["D",">","D:timed"], drib.knock_on ["E:x2"]) срабатывают,
//     только если эта же кнопка (или жест) была нажата в окне double_tap_window_s (по умолчанию 0.25 с).
//     Повтор в окне забирает кнопку: timed-действие эмитится, одиночные действия той же кнопки — нет.
//   • :hold (drib.sprint ["E:hold"], def.gk_rush ["W:hold"]) — на первом тике и далее после окна двойного тапа.
//   • resolve_rules: drib.shield/close — гистерезис (v < enter_below_mps → shield; v > exit_above_mps → close;
//     в полосе — прежний выбор); def.clear/pressure — free && ownHalf; def.shoulder_charge/pressure — NEAR;
//     def.change_player/manual_switch — NO_DIR/DIR; подмена победителя пары по состоянию (в materialize).
//   • substate: set.* только в penalty/setpiece (в normal — отбрасываются). Роль: def.gk_rush* только GK.
//   • Контекст: without_ball — pass.*/shot.* недоступны; with_ball — def.* недоступны.
//   • input_buffer_s: неразрешившееся нажатие хранится secToTicks(input_buffer_s, fixed_dt) тиков и
//     повторяется на следующих тиках, пока контекст совпадает.
import type { ActionId, Command, InputFrame, RoleId } from "../../shared/contracts";
import type { ImmutableConfig } from "../config/types";
import { secToTicks } from "../config/ConfigLoader";
import { cfgChild, cfgNumber, cfgObject, cfgSection, cfgString } from "../config/configAccess";
import type { Vec3 } from "../math/vec3";
import { zero } from "../math/vec3";

export type ResolveContext = "with_ball" | "without_ball";
export type ResolveSubstate = "normal" | "setpiece" | "penalty";

/** Состояние на тик, из которого резолвер получает контекст ввода. */
export interface ResolveState {
  context: ResolveContext;
  substate?: ResolveSubstate;
  ballState?: string;
  ballSpeedMps?: number;
  ownHalf?: boolean;
  nearOpponent?: boolean;
  role?: RoleId | undefined;
  /** Явное наличие направления (по умолчанию move != 0). */
  hasDir?: boolean;
}

/** Состояние, ожидаемое предикатами условий. */
export interface RuleState {
  context: ResolveContext;
  substate: ResolveSubstate;
  ballState: string;
  ballSpeedMps: number;
  ownHalf: boolean;
  nearOpponent: boolean;
  role: RoleId | undefined;
  hasDir: boolean;
}

/** Разобранный токен биндинга. */
export interface ParsedToken {
  raw: string;
  kind: "button" | "mod" | "cond" | "sep";
  name: string;
  condition?: (s: RuleState) => boolean;
}

/** Разобранный биндинг: шаги + агрегаты. */
export interface ParsedBinding {
  tokens: ParsedToken[];
  buttons: ParsedToken[];
  mods: string[];
  conditions: ParsedToken[];
  /** "dir" — DIR, "any" — DIR_ANY/DIR_*, "none" — NO_DIR/DIR_NONE, null — не важно. */
  dir: "dir" | "any" | "none" | undefined;
  hold: boolean;
  /** Явное ":x2" (двойной тап → действие только при повторе в окне double_tap_window_s). */
  x2: boolean;
  charge: boolean;
  timed: boolean;
  withinS: number;
  /** ">" — комбо (последовательность шагов). */
  combo: boolean;
  /** Специфичность (кол-во условий/модов). */
  specificity: number;
}

/** Правило выбора (resolve_rules): pair — два действия; choose — какое выбрать по состоянию. */
export interface RuleSpec {
  id: string;
  pair: string[];
  choose: (s: RuleState) => string;
  /** Контекст, в котором действует пара (если задан — правило применяется только в нём). */
  context?: "with_ball" | "without_ball";
}

export interface ResolveRuleMemory {
  last: Record<string, string>;
}

const FLAG_CONDITIONS = ["IN_FLIGHT", "AERIAL", "NEAR"];

/** Точное (не префиксное) условие направления: DIR_* — это условия, а не модификаторы. */
function isDirCondition(raw: string): boolean {
  if (raw === "DIR" || raw === "DIR_ANY" || raw === "NO_DIR" || raw === "DIR_NONE") return true;
  if (strIndexOf(raw, "DIR_") !== 0) return false;
  return raw.size() > 4;
}

function bitOf(letter: string): number {
  const c = strCharCodeAt(letter, 0);
  const u = c >= 97 && c <= 122 ? c - 32 : c;
  return (u - 65) & 31;
}

function isLetter(s: string): boolean {
  const c = strCharCodeAt(s, 0);
  return s.size() === 1 && c >= 65 && c <= 90;
}

/** Кнопка-модификатор — только буква A-Z (бит 0..25); DIR/NEAR/DPAD/IN_FLIGHT — не кнопки. */
function isTokenLetter(s: string): boolean {
  return isLetter(s);
}

/** Буква из токена кнопки/модификатора ("S" → "S", "^C" → "C"). */
export function tokenLetter(raw: string): string {
  const s = strStartsWith(raw, "^") ? strSlice(raw, 1) : raw;
  const c = strCharCodeAt(s, 0);
  return string.char(c >= 97 && c <= 122 ? c - 32 : c);
}

/** Бит маски для буквы/токена. */
export function bitMask(raw: string): number {
  return 1 << bitOf(tokenLetter(raw));
}

/** Предикат условия токена по состоянию. */
export function conditionMatches(cond: string, s: RuleState): boolean {
  if (cond === "DIR") return s.hasDir;
  if (cond === "NO_DIR" || cond === "DIR_NONE") return !s.hasDir;
  if (cond === "IN_FLIGHT") return strIndexOf(s.ballState, "in_flight") === 0;
  if (cond === "AERIAL") return false;
  if (cond === "NEAR") return s.nearOpponent;
  if (cond === "DIR_ANY" || strIndexOf(cond, "DIR_") === 0) return s.hasDir;
  return true;
}

/** Разбирает массив токенов биндинга (напр. ["^Z", "DIR_ANY"]). */
export function parseBinding(tokens: readonly string[]): ParsedBinding {
  const out: ParsedBinding = {
    tokens: [],
    buttons: [],
    mods: [],
    conditions: [],
    dir: undefined,
    hold: false,
    x2: false,
    charge: false,
    timed: false,
    withinS: 0,
    combo: false,
    specificity: 0,
  };
  for (const raw of tokens) {
    if (raw === ">") {
      out.combo = true;
      out.tokens.push({ raw, kind: "sep", name: "" });
      continue;
    }
    const isDir = raw === "DIR";
    const isAnyDir = isDirCondition(raw) && !isDir && raw !== "NO_DIR" && raw !== "DIR_NONE";
    if (isDir || isAnyDir || raw === "NO_DIR" || raw === "DIR_NONE") {
      if (isDir) out.dir = "dir";
      else if (raw === "NO_DIR" || raw === "DIR_NONE") out.dir = "none";
      else out.dir = "any";
      const fn = (s: RuleState): boolean => conditionMatches(raw, s);
      const tok: ParsedToken = { raw, kind: "cond", name: raw, condition: fn };
      out.tokens.push(tok);
      out.conditions.push(tok);
      out.specificity++;
      continue;
    }
    if (strStartsWith(raw, "^")) {
      // Модификатор разбирается ДО upper(): tokenLetter сам переводит букву в верхний регистр ("^z" → "^Z").
      const mod = "^" + tokenLetter(raw);
      if (out.mods.indexOf(mod) < 0) out.mods.push(mod);
      out.tokens.push({ raw, kind: "mod", name: mod });
      out.specificity++;
      continue;
    }
    if (FLAG_CONDITIONS.indexOf(raw) >= 0) {
      const fn = (s: RuleState): boolean => conditionMatches(raw, s);
      const tok: ParsedToken = { raw, kind: "cond", name: raw, condition: fn };
      out.tokens.push(tok);
      out.conditions.push(tok);
      out.specificity++;
      continue;
    }
    const upper = raw.upper();
    const ci = strIndexOf(upper, ":");
    const head = ci >= 0 ? strSlice(upper, 0, ci) : upper;
    if (isTokenLetter(head)) {
      if (ci >= 0) {
        // upper уже в верхнем регистре: суффиксы сравниваем в верхнем же регистре ("hold", "x2", "timed", "charge").
        for (const part of string.split(strSlice(upper, ci + 1), ":")) {
          if (part === "HOLD") out.hold = true;
          else if (part === "CHARGE") out.charge = true;
          else if (part === "TIMED") out.timed = true;
          else if (part === "X2") {
            out.x2 = true;
            out.timed = true;
          } else if (strIndexOf(part, "WITHIN_") === 0) {
            const n = tonumber(strReplaceLiteral(strSlice(part, "WITHIN_".size()), "S", ""));
            if (n !== undefined && math.isfinite(n)) out.withinS = n;
          }
        }
      }
      const tok: ParsedToken = { raw, kind: "button", name: head };
      out.tokens.push(tok);
      out.buttons.push(tok);
      out.specificity++;
      continue;
    }
    // Прочие условия (STANDING, FACE_GOAL, DIR_* нестандартные) — информационные.
    const extra: ParsedToken = { raw, kind: "cond", name: raw, condition: () => true };
    out.conditions.push(extra);
    out.tokens.push(extra);
    out.specificity++;
  }
  if (out.hold) out.specificity++;
  if (out.charge) out.specificity++;
  if (out.timed) out.specificity++;
  if (out.withinS > 0) out.specificity++;
  return out;
}

/**
 * Строит таблицу `action → победившее действие пары` по resolve_rules.
 * Пара (a, b) — взаимоисключающие действия: winner = chosen(s). Проигравшее действие отображается на winner;
 * у победителя — отображение на самого себя (нет подмены). Если действие входит в несколько пар (def.pressure),
 * его судьбу определяет ПЕРВАЯ пара в списке (приоритет); последующие её не затирают.
 */
export function resolveRules(specs: readonly RuleSpec[], s: RuleState, mem: ResolveRuleMemory): Record<string, string> {
  const out: Record<string, string> = {};
  for (const sp of specs) {
    if (sp.context !== undefined && sp.context !== s.context) continue;
    const chosen = sp.choose(s);
    for (const a of sp.pair) {
      if (out[a] === undefined) out[a] = a === chosen ? a : chosen;
    }
    mem.last[sp.id] = chosen;
  }
  return out;
}

interface Compiled {
  action: ActionId;
  order: number;
  binding: ParsedBinding;
  /** Главная (первая) кнопка биндинга; для DIR-биндингов — null. */
  mainButton: string | undefined;
  /** Хвост комбо: кнопка-хвост. */
  tailButton: string | undefined;
  /** Хвост комбо несёт :timed ("D > D:timed"). */
  tailTimed: boolean;
}

interface Candidate {
  entry: Compiled;
  score: number;
}

interface BufferEntry {
  tick: number;
  playerId: number;
  context: ResolveContext;
  frame: InputFrame;
}

function tapKeyOf(mainButton: string | undefined): string {
  return mainButton !== undefined ? "B:" + mainButton : "D";
}

/**
 * Вариант биндинга по кнопке/модам/направлению.
 * ВАЖНО: у :timed/:x2 вариантов (D:x2, D>D:timed, E:x2) и одиночных (D, E:hold) общий вкей должен совпадать,
 * поэтому суффиксы :timed/:x2/:hold в вкей не входят — только кнопка + моды + направление.
 */
function variantKeyOf(mainButton: string | undefined, b: ParsedBinding, context: string): string {
  // Контекст (with_ball/without_ball) входит в ключ дедупа: shot.* и def.* на одной кнопке
  // (например D) живут в разных контекстах и не должны конфликтовать за vkey.
  return context + "|" + tapKeyOf(mainButton) + "|" + b.mods.join(",") + "|" + tostring(b.dir);
}

/**
 * Допустимость действия в состоянии тика (контекст / substate / роль).
 * Используется ДО дедупа по vkey в collectHits и повторно в materialize (единый источник правды).
 */
function isActionAllowed(action: ActionId, rs: RuleState): boolean {
  // set.* только в substate penalty/setpiece.
  if (strIndexOf(action, "set.") === 0 && rs.substate === "normal") return false;
  // Роль: def.gk_rush* только GK.
  if ((action === "def.gk_rush" || action === "def.gk_rush_to_contain") && rs.role !== "GK") return false;
  // Контекст: в without_ball недоступны атакующие, в with_ball — защитные.
  if (rs.context === "without_ball" && (strIndexOf(action, "pass.") === 0 || strIndexOf(action, "shot.") === 0)) return false;
  if (rs.context === "with_ball" && strIndexOf(action, "def.") === 0) return false;
  return true;
}

/** Резолвер ввода: чистый, детерминированный; хранит таймеры двойного нажатия, буфер и гистерезис. */
export class ActionResolver {
  private readonly entries: Compiled[] = [];
  private readonly fixedDt: number;
  private readonly doubleTapTicks: number;
  private readonly bufferTicks: number;
  private readonly enterBelowMps: number;
  private readonly exitAboveMps: number;
  private readonly specs: RuleSpec[] = [];

  /** Тик последнего нажатия по ключу варианта (кнопка|моды|dir). */
  private readonly lastTap: Record<string, number> = {};
  private readonly mem: ResolveRuleMemory = { last: {} };
  private shieldActive = false;
  private buffer: BufferEntry[] = [];
  private lastPlayerKey = "";

  /**
   * Тик, начиная с которого :hold-биндинг (E:hold, W:hold) эмитится на КАЖДОМ тике удержания.
   * -1 — ещё не удерживается (ждём первый тап).
   */
  private holdStartTick: Record<string, number> = {};
  /** Тик последнего фактического удержания (разрыв удержания > окна сбрасывает hold). */
  private holdLastTick: Record<string, number> = {};
  /**
   * Тик последнего кадра, в котором кнопка (key0) физически была нажата.
   * Подряд идущие тики (prev === tick-1) — удержание, а НЕ двойной тап: :x2/:timed на них не срабатывает.
   */
  private prevButtonTick: Record<string, number> = {};
  /** Счётчик сработавших :x2/:timed-действий по кнопке (для подавления одиночных в том же тике). */
  private timedHitCount = 0;

  constructor(cfg: ImmutableConfig) {
    this.fixedDt = cfg.physics.fixed_dt;
    const controls = cfgSection(cfg, "controls");
    this.doubleTapTicks = secToTicks(cfgNumber(controls["double_tap_window_s"]) ?? 0.25, this.fixedDt);
    this.bufferTicks = secToTicks(cfgNumber(controls["input_buffer_s"]) ?? 0.15, this.fixedDt);
    const profiles = cfgObject(controls["profiles"]);
    const standard = cfgChild(profiles, "standard");
    const keyboard = cfgChild(standard, "keyboard");
    if (keyboard) this.compileKeyboard(keyboard);
    // Гистерезис drib.shield / drib.close из resolve_rules (числа — из конфига).
    let enter = 1.1;
    let exit = 1.5;
    const rules = controls["resolve_rules"];
    if (isArray(rules)) {
      for (const r of rules) {
        const hy = cfgChild(cfgObject(r), "hysteresis");
        const e = cfgNumber(hy ? hy["enter_below_mps"] : undefined);
        const x = cfgNumber(hy ? hy["exit_above_mps"] : undefined);
        if (e !== undefined) enter = e;
        if (x !== undefined) exit = x;
      }
    }
    this.enterBelowMps = enter;
    this.exitAboveMps = exit;
    this.specs = [
      { id: "drib.shield", pair: ["drib.shield", "drib.close"], choose: (s) => (s.ballSpeedMps < this.enterBelowMps ? "drib.shield" : s.ballSpeedMps > this.exitAboveMps ? "drib.close" : this.shieldActive ? "drib.shield" : "drib.close"), context: "with_ball" },
      { id: "def.clear", pair: ["def.clear", "def.pressure"], choose: (s) => (s.ballState === "free" && s.ownHalf ? "def.clear" : "def.pressure"), context: "without_ball" },
      { id: "def.shoulder_charge", pair: ["def.shoulder_charge", "def.pressure"], choose: (s) => (s.nearOpponent ? "def.shoulder_charge" : "def.pressure"), context: "without_ball" },
      { id: "def.change_player", pair: ["def.change_player", "def.manual_switch"], choose: (s) => (s.hasDir ? "def.manual_switch" : "def.change_player"), context: "without_ball" },
      // drib.sprint / drib.knock_on: выбор решает :hold vs :x2 (повтор в окне) — НЕ подменяются по состоянию тика.
      // shot.normal / shot.timed: выбор решает одиночный тап vs повтор в окне double_tap_window_s —
      //   timed-действие НЕ затирается на shot.normal.
      // set.paneka / set.driven: оба на ^Z+D, различаются substate — пропускаем только нужный (см. choose).
      { id: "set.paneka", pair: ["set.paneka", "set.driven"], choose: (s) => (s.substate === "penalty" ? "set.paneka" : "set.driven"), context: "with_ball" },
    ];
  }

  private compileKeyboard(keyboard: Record<string, unknown>): void {
    const names = objectKeys(keyboard);
    let order = 0;
    for (const action of names) {
      const raw = keyboard[action];
      if (!isArray(raw)) continue;
      const toks: string[] = [];
      for (const t of raw) {
        const s = cfgString(t);
        if (s !== undefined) toks.push(s);
      }
      if (toks.size() === 0) continue;
      const binding = parseBinding(toks);
      if (binding.buttons.size() === 0 && binding.dir === undefined && binding.conditions.size() === 0) continue;
      const mainButton = binding.buttons.size() > 0 && binding.buttons[0] ? binding.buttons[0].name : undefined;
      let tailButton: string | undefined = undefined;
      let tailTimed = false;
      // Комбо: главный шаг — до ">", хвост — после ">".
      //   • "D > D:timed"  — повтор D (tailTimed = true).
      //   • "D > S:within_0.18s" — fake: хвост с другой кнопкой (tailButton ≠ mainButton),
      //     он не должен превращать одиночный D в срабатывание fake-действия.
      if (binding.combo) {
        const sep = toks.indexOf(">");
        const tail = sep >= 0 ? arraySlice(toks, sep + 1) : [];
        const tb = parseBinding(tail);
        const tbBtn = tb.buttons.size() > 0 && tb.buttons[0] ? tb.buttons[0].name : undefined;
        tailButton = tbBtn;
        if (tb.timed && tbBtn !== undefined && tbBtn === mainButton) tailTimed = true;
      }
      this.entries.push({ action, order: order++, binding, mainButton, tailButton, tailTimed });
    }
  }

  reset(): void {
    for (const k of objectKeys(this.lastTap)) delete this.lastTap[k];
    for (const k of objectKeys(this.mem.last)) delete this.mem.last[k];
    for (const k of objectKeys(this.holdStartTick)) delete this.holdStartTick[k];
    for (const k of objectKeys(this.holdLastTick)) delete this.holdLastTick[k];
    for (const k of objectKeys(this.prevButtonTick)) delete this.prevButtonTick[k];
    this.shieldActive = false;
    this.buffer = [];
    this.lastPlayerKey = "";
  }

  /** Сброс буфера (смена контекста/стандарт). */
  clearBuffer(): void {
    this.buffer = [];
  }

  /** Текущее состояние гистерезиса drib.shield (для тестов/отладки). */
  isShieldActive(): boolean {
    return this.shieldActive;
  }

  /** Главная точка входа: InputFrame + состояние → Command[]. */
  resolve(frame: InputFrame, state: ResolveState): Command[] {
    const sub: ResolveSubstate = state.substate ?? "normal";
    const hasDir = state.hasDir ?? (frame.move.x !== 0 || frame.move.z !== 0);
    const rs: RuleState = {
      context: state.context,
      substate: sub,
      ballState: state.ballState ?? "",
      ballSpeedMps: state.ballSpeedMps ?? 0,
      ownHalf: state.ownHalf === true,
      nearOpponent: state.nearOpponent === true,
      role: state.role,
      hasDir,
    };

    const playerKey = tostring(frame.playerId);
    if (playerKey !== this.lastPlayerKey) {
      this.buffer = [];
      this.lastPlayerKey = playerKey;
    }
    if (this.buffer.size() > 0) {
      const fresh: BufferEntry[] = [];
      for (const b of this.buffer) if (frame.tick - b.tick <= this.bufferTicks) fresh.push(b);
      this.buffer = fresh;
    }

    // Гистерезис drib.shield / drib.close по скорости мяча.
    if (state.context === "with_ball") {
      const v = rs.ballSpeedMps;
      if (v < this.enterBelowMps) this.shieldActive = true;
      else if (v > this.exitAboveMps) this.shieldActive = false;
    }
    const ruleMap = resolveRules(this.specs, rs, this.mem);

    const out: Command[] = [];
    const emitted: ActionId[] = [];
    const hits = this.collectHits(frame, rs);
    for (const h of hits) {
      const cmd = this.materialize(h, frame, rs, ruleMap);
      if (!cmd) continue;
      if (emitted.indexOf(cmd.type) >= 0) continue;
      emitted.push(cmd.type);
      out.push(cmd);
    }

    if (out.size() === 0) {
      if (frame.buttons !== 0 || frame.modifiers !== 0) this.pushBuffer(frame, rs.context);
      if (this.buffer.size() > 0) {
        for (const b of this.buffer) {
          if (b.tick === frame.tick) continue;
          if (b.context !== rs.context) continue;
          // Буферный кадр прогоняется БЕЗ побочных эффектов для lastTap (иначе затирается таймер текущего тика).
          const replay = this.collectHits(b.frame, rs, false);
          for (const h of replay) {
            const cmd = this.materialize(h, frame, rs, ruleMap);
            if (!cmd) continue;
            if (emitted.indexOf(cmd.type) >= 0) continue;
            emitted.push(cmd.type);
            out.push(cmd);
            const kept: BufferEntry[] = [];
            for (const x of this.buffer) if (x !== b) kept.push(x);
            this.buffer = kept;
            break;
          }
          if (out.size() > 0) break;
        }
      }
    } else {
      this.buffer = [];
    }
    return out;
  }

  private pushBuffer(frame: InputFrame, context: ResolveContext): void {
    if (this.bufferTicks <= 0) return;
    for (const b of this.buffer) if (b.tick === frame.tick) return;
    this.buffer.push({ tick: frame.tick, playerId: frame.playerId, context, frame });
  }

  /**
   * Собирает выполненные биндинги на кадре.
   * Проход 1: :timed/:x2 (нужен повтор в окне) — решают, активна ли таймированная ветка нажатия.
   * Проход 2: обычные/hold — для одного варианта (кнопка|моды|dir) побеждает наибольший score.
   * Возвращает не более 4 кандидатов.
   */
  private collectHits(frame: InputFrame, rs: RuleState, mutateTimers = true): Candidate[] {
    const raw: Candidate[] = [];
    // При mutateTimers === false (реплей буферного кадра) таймеры :x2/:timed и :hold читаются, но не меняются —
    // иначе затирается таймер текущего тика (напр. повтор D в окне 0.25 с).
    const lastTap = this.lastTap;
    const holdLast = this.holdLastTick;
    const holdStart = this.holdStartTick;
    const btnPrev = this.prevButtonTick;
    const readTap = (k: string): number | undefined => lastTap[k];
    const writeTap = (k: string, v: number): void => {
      if (mutateTimers) lastTap[k] = v;
    };
    const clearTap = (k: string): void => {
      if (mutateTimers) delete lastTap[k];
    };
    const setHold = (k: string, v: number): void => {
      if (mutateTimers) holdLast[k] = v;
    };
    const setHoldStart = (k: string, v: number): void => {
      if (mutateTimers) holdStart[k] = v;
    };
    for (const e of this.entries) {
      const b = e.binding;
      let condOk = true;
      for (const c of b.conditions) {
        if (c.condition && !c.condition(rs)) {
          condOk = false;
          break;
        }
      }
      if (!condOk) continue;
      let modsOk = true;
      for (const m of b.mods) {
        if ((frame.modifiers & bitMask(m)) === 0) {
          modsOk = false;
          break;
        }
      }
      if (!modsOk) continue;
      if (b.buttons.size() > 0) {
        let allDown = true;
        for (const btn of b.buttons) {
          if ((frame.buttons & bitMask(btn.name)) === 0) {
            allDown = false;
            break;
          }
        }
        if (!allDown) continue;
      } else {
        if (b.dir === "dir" || b.dir === "any") {
          if (!rs.hasDir) continue;
        } else if (b.dir === "none") {
          if (rs.hasDir) continue;
        } else {
          continue;
        }
      }
      // Корень (а): допустимость действия по контексту/substate/роли проверяется ДО дедупа по vkey.
      // Иначе shot.normal (order раньше) забирает vkey D в without_ball, отбрасывается позже в materialize,
      // а def.pressure/def.clear уже пропущены как проигравшие дедуп → пустой выход.
      if (!isActionAllowed(e.action, rs)) continue;
      let score = b.buttons.size() * 100 + b.specificity * 3 + b.mods.size() * 12;
      // Корень (б): set.* приоритетнее shot.*/pass.* в substate penalty/setpiece
      // (set.paneka/set.driven на ^Z+D конфликтуют с shot.flair на ^Z+D).
      if (strIndexOf(e.action, "set.") === 0 && rs.substate !== "normal") score += 1000;
      // :x2/:timed: свой timed-хвост — плюс; комбо-хвост с другой кнопкой (fake) — сильный минус, если кнопка хвоста не нажата.
      if (b.timed) score += 250;
      else if (b.hold) score += 40;
      if (e.tailTimed) score += 25;
      if (b.mods.size() === 0 && frame.modifiers !== 0) score -= 30;
      if (b.combo && e.tailButton !== undefined && e.tailButton !== e.mainButton) {
        if ((frame.buttons & bitMask(e.tailButton)) === 0) score -= 500;
      }
      raw.push({ entry: e, score });
    }

    sortBy(raw, (a, b2) => b2.score - a.score || a.entry.order - b2.entry.order);

    const out: Candidate[] = [];
    const usedActions: ActionId[] = [];
    const usedMain: Record<string, boolean> = {};
    const timedWin: Record<string, boolean> = {};
    const timedDone: Record<string, boolean> = {};
    this.timedHitCount = 0;

    // Проход 1: :x2 / :timed ("D:x2", "D > D:timed", "E:x2").
    for (const c of raw) {
      const e = c.entry;
      const b = e.binding;
      if (!b.timed && !e.tailTimed) continue;
      const key0 = tapKeyOf(e.mainButton);
      const vkey = variantKeyOf(e.mainButton, b, rs.context);
      const prevTap = readTap(vkey);
      const isRepeat = prevTap !== undefined && frame.tick - prevTap <= this.doubleTapTicks && frame.tick !== prevTap;
      // Корень (в): :x2/:timed не должен забирать кнопку, если она нажата подряд (тик-1 тоже нажат) —
      // это удержание, а НЕ двойной тап. Двойной тап = два раздельных нажатия в окне.
      const heldFromPrev = btnPrev[key0] === frame.tick - 1;
      if (!isRepeat || heldFromPrev) {
        if (prevTap === undefined || frame.tick - prevTap > this.doubleTapTicks) writeTap(vkey, frame.tick);
        continue;
      }
      clearTap(vkey);
      if (timedDone[vkey] || usedActions.indexOf(e.action) >= 0) continue;
      timedDone[vkey] = true;
      timedWin[key0] = true;
      usedMain[vkey] = true;
      usedActions.push(e.action);
      this.timedHitCount++;
      out.push(c);
    }

    // Проход 2: одиночные и :hold.
    for (const c of raw) {
      const e = c.entry;
      const b = e.binding;
      if (b.timed || e.tailTimed) continue;
      if (usedActions.indexOf(e.action) >= 0) continue;
      const key0 = tapKeyOf(e.mainButton);
      const vkey = variantKeyOf(e.mainButton, b, rs.context);
      if (usedMain[vkey]) continue;
      const prevTap = readTap(vkey);
      const isRepeat = prevTap !== undefined && frame.tick - prevTap <= this.doubleTapTicks && frame.tick !== prevTap;
      // Корень (в): подряд идущее нажатие кнопки — удержание, а не двойной тап (isRepeat не блокирует).
      const heldFromPrev = btnPrev[key0] === frame.tick - 1;
      const timedFiredNow = timedWin[key0] === true;
      // В этом же тике кнопка уже забрана :x2/:timed — одиночные обвязки не эмитятся.
      // :hold — исключение: удержание (подряд идущие тики) должно идти на КАЖДОМ тике;
      // в тике, где всё же сработал x2 (напр. второй тап после разрыва), hold не эмитится (blockByTimed).
      if (timedFiredNow && !(b.hold && e.mainButton !== undefined)) continue;
      if (b.hold && b.x2) continue; // ":x2:hold" (W:x2:hold) — только повтором в окне, не удержанием
      // Если у этой кнопки сработал timed-вариант (повтор в окне) — одиночные действия той же кнопки не эмитятся.
      const blockByTimed = timedWin[key0] && b.buttons.size() === 1 && e.mainButton !== undefined;
      if (b.hold && e.mainButton !== undefined) {
        // :hold — эмитится на КАЖДОМ тике удержания (1,2,3,...).
        // Подряд идущие тики (tick - lastHeld === 1) — это удержание, НЕ двойной тап:
        // поэтому для подряд идущего тика hold не блокируется timed-веткой (она лишь фиксирует повтор,
        // который должен срабатывать на первом нажатии ПОСЛЕ разрыва, например тик 5 после тика 1).
        const lastHeld = holdLast[vkey];
        const held = lastHeld !== undefined && frame.tick - lastHeld <= 1;
        if (!held) setHoldStart(vkey, frame.tick);
        setHold(vkey, frame.tick);
        if (blockByTimed && !held) continue;
        usedMain[vkey] = true;
        usedActions.push(e.action);
        out.push(c);
        if (out.size() >= 4) break;
        continue;
      }
      // Корень (г): DIR/мод-биндинги без кнопок (mainButton=null) эмитятся на КАЖДОМ тике,
      // пока мод зажат и есть направление — «повтор в окне» к ним не применяется.
      // Удержание (heldFromPrev) — тоже не двойной тап: кнопка нажата подряд, эмитим действие.
      if (isRepeat && e.mainButton !== undefined && !heldFromPrev) continue;
      if (prevTap === undefined || frame.tick - prevTap > this.doubleTapTicks) writeTap(vkey, frame.tick);
      if (blockByTimed) continue;
      usedMain[vkey] = true;
      usedActions.push(e.action);
      out.push(c);
      if (out.size() >= 4) break;
    }
    // Запоминаем тик нажатия каждой физически зажатой кнопки (для определения удержания на следующем тике).
    if (mutateTimers) {
      for (const c of raw) {
        if (c.entry.mainButton === undefined) continue;
        btnPrev[tapKeyOf(c.entry.mainButton)] = frame.tick;
      }
    }
    return out;
  }
  private materialize(h: Candidate, frame: InputFrame, rs: RuleState, ruleMap: Record<string, string>): Command | undefined {
    const e = h.entry;
    const b = e.binding;
    let action: string = e.action;
    // resolve_rules: подмена пары по состоянию (например, def.pressure → def.clear при free+ownHalf):
    // проигравший биндинг эмитит победителя пары. Победитель отображается на себя (без подмены).
    const mapped = ruleMap[action];
    if (mapped !== undefined && mapped !== action) action = mapped;
    // Допустимость действия по контексту/substate/роли (единый helper с collectHits).
    if (!isActionAllowed(action, rs)) return undefined;

    let charge = 0;
    if (b.charge) charge = 1;
    return { playerId: frame.playerId, type: action, dir: this.moveDir(frame), charge, tick: frame.tick, seq: frame.seq };
  }

  private moveDir(frame: InputFrame): Vec3 {
    const x = frame.move.x;
    const z = frame.move.z;
    const len = math.sqrt(x * x + z * z);
    if (len < 1e-9) return zero();
    return { x: x / len, y: 0, z: z / len };
  }
}
