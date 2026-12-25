// core/events/EventSystem.ts — M12 EventSystem: Modifier Pipeline (KB 2.16 §4) + расписание chaos-событий.
// Ядро публикует хуки (OnTick/OnPass/OnShot), модификаторы подписываются и меняют параметры
// (×сила удара и т.п.) с приоритетом и лимитами; включение/выключение = добавление/удаление
// декоратора — базовый футбол не переписывается. Детерминизм: расписание целиком вычисляется
// от match-seed до начала матча (pcg32Float), без Date.now/math.random.
// Антифрустрация (plan_review B1-4): не в первые min_match_seconds и не в последние
// max_last_seconds; пауза min_gap_seconds между активациями; лимит max_per_match.
// Luau-safe: индексные циклы, .size(), без Map/Set/RegExp/BigInt.
import { pcg32Float } from "../math/rng";
import { objectKeys } from "../../shared/luau";
import { secToTicks } from "../config/ConfigLoader";
import type { MutationsConfig } from "../config/types";

export type HookId = "OnTick" | "OnPass" | "OnShot";

/** Параметры хука: ключ → множитель (1 = без изменений). */
export interface HookParams {
  [key: string]: number;
}

export interface Modifier {
  id: string;
  /** Приоритет (меньше = раньше). */
  priority: number;
  /** Hard cap итогового множителя этого модификатора. */
  maxMultiplier: number;
  /** Множители, которые модификатор применяет к параметрам хука. */
  effects: { [param: string]: number };
  active: boolean;
  /** Командный охват: undefined — глобальный (применяется к любой публикации). */
  teamId?: number;
}

export interface ModifierPipeline {
  /** Регистрация декоратора; false — превышен лимит maxActive. */
  add(m: Modifier): boolean;
  remove(id: string): boolean;
  activeCount(): number;
  /** Публикация хука: копия params, умноженная на effects активных модификаторов
   *  по приоритету, с клэмпом по maxMultiplier модификатора и globalMaxMult.
   *  teamId — команда-получатель: командные модификаторы (m.teamId) применяются
   *  только при точном совпадении; публикация без teamId их не видит (M12-шаг2). */
  publish(hook: HookId, params: HookParams, teamId?: number): HookParams;
  /** Идентификаторы модификаторов в пайплайне (синхронизация из состояния, тесты). */
  ids(): ReadonlyArray<string>;
}

/** KB 2.16 §4: Decorator/Modifier Pipeline с приоритетами и лимитами. */
export function createModifierPipeline(maxActive: number, globalMaxMult: number): ModifierPipeline {
  const mods: Array<Modifier> = [];
  const clamp = (v: number, cap: number): number => (v > cap ? cap : v);
  return {
    add(m: Modifier): boolean {
      for (let i = 0; i < mods.size(); i++) if (mods[i].id === m.id) return false;
      if (mods.size() >= maxActive) return false;
      mods.push(m);
      // Сортировка по приоритету (вставка в отсортированный порядок).
      for (let i = mods.size() - 1; i > 0; i--) {
        if (mods[i].priority < mods[i - 1].priority) {
          const t = mods[i];
          mods[i] = mods[i - 1];
          mods[i - 1] = t;
        }
      }
      return true;
    },
    remove(id: string): boolean {
      for (let i = 0; i < mods.size(); i++) {
        if (mods[i].id === id) {
          for (let j = i; j < mods.size() - 1; j++) mods[j] = mods[j + 1];
          mods.pop();
          return true;
        }
      }
      return false;
    },
    activeCount(): number {
      return mods.size();
    },
    publish(_hook: HookId, params: HookParams, teamId?: number): HookParams {
      const out: HookParams = {};
      const pKeys = objectKeys(params);
      for (let i = 0; i < pKeys.size(); i++) out[pKeys[i]] = params[pKeys[i]];
      for (let i = 0; i < mods.size(); i++) {
        const m = mods[i];
        if (!m.active) continue;
        if (m.teamId !== undefined && (teamId === undefined || m.teamId !== teamId)) continue;
        const eKeys = objectKeys(m.effects);
        for (let j = 0; j < eKeys.size(); j++) {
          const p = eKeys[j];
          const cap = m.maxMultiplier < globalMaxMult ? m.maxMultiplier : globalMaxMult;
          const cur = out[p] !== undefined ? out[p] : 1;
          out[p] = clamp(cur * m.effects[p], cap);
        }
      }
      return out;
    },
    ids(): ReadonlyArray<string> {
      const out: string[] = [];
      for (let i = 0; i < mods.size(); i++) out.push(mods[i].id);
      return out;
    },
  };
}

/** Активация мутации в расписании (попадает в MatchState → stateFingerprint/replay). */
export interface MutationActivation {
  mutationId: string;
  /** Уровень 1..levels.size(). */
  level: number;
  /** Команда-получатель или undefined (global-мутация). */
  teamId: number | undefined;
  tickStart: number;
  tickEnd: number;
}

export interface MutationScheduler {
  /** Полное предвычисленное расписание (детерминировано от seed). */
  schedule(): ReadonlyArray<MutationActivation>;
  /** Активации, стартующие на этом тике. */
  activationsAt(tick: number): Array<MutationActivation>;
}

/**
 * Расписание chaos-событий: детерминировано от match-seed, соблюдает антифрустрацию
 * (окно [min_match_seconds; matchEnd − max_last_seconds]), паузу между активациями,
 * лимит max_per_match и баланс команд (team-мутации чередуются зеркально).
 */
export function createMutationScheduler(
  cfg: MutationsConfig,
  seed: number,
  fixedDt: number,
  matchTicks: number,
): MutationScheduler {
  const acts: Array<MutationActivation> = [];
  // Гейт enabled живёт у вызывающего (MatchSim/opts.mutations): сам планировщик
  // строит расписание, когда каталог непуст и задан лимит — так тесты могут
  // проверять расписание независимо от флага в конфиге.
  if (cfg.mutations.size() > 0 && cfg.max_per_match >= 1) {
    const rnd = pcg32Float(seed);
    const minStart = secToTicks(cfg.anti_frustration.min_match_seconds, fixedDt);
    const maxLast = secToTicks(cfg.anti_frustration.max_last_seconds, fixedDt);
    const gap = secToTicks(cfg.min_gap_seconds, fixedDt);
    const windowEnd = matchTicks - maxLast;
    let t = minStart;
    let lastTeam = 1; // первая team-мутация уйдёт команде 0.
    for (let i = 0; i < cfg.max_per_match && t + gap < windowEnd; i++) {
      const remaining = windowEnd - t;
      if (remaining <= gap + 1) break;
      const jump = math.floor(rnd() * (remaining - gap));
      const tickStart = t + jump;
      const defIdx = math.floor(rnd() * cfg.mutations.size());
      const def = cfg.mutations[defIdx];
      const lvlIdx = math.floor(rnd() * def.levels.size());
      const level = lvlIdx + 1;
      const durTicks = secToTicks(def.levels[lvlIdx].duration_s, fixedDt);
      let team: number | undefined;
      if (def.team_scope === "team") {
        team = lastTeam === 0 ? 1 : 0;
        lastTeam = team;
      }
      let tickEnd = tickStart + durTicks;
      if (tickEnd > matchTicks) tickEnd = matchTicks;
      acts.push({ mutationId: def.id, level, teamId: team, tickStart, tickEnd });
      t = tickStart + gap;
    }
  }
  return {
    schedule(): ReadonlyArray<MutationActivation> {
      return acts;
    },
    activationsAt(tick: number): Array<MutationActivation> {
      const out: Array<MutationActivation> = [];
      for (let i = 0; i < acts.size(); i++) {
        if (acts[i].tickStart === tick) out.push(acts[i]);
      }
      return out;
    },
  };
}
