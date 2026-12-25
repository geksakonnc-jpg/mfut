// studio/memeBuilder.ts — MEM-03 (C12): конструктор мемов над config/memes_*.json.
// CRUD + фильтры + валидация (validateMemesCatalog/validateMemeLocales из MEM-01) +
// copyrightSafe-линтер (словарь, без RegExp) + «Тест триггера» (принудительный показ,
// включая training — ручной тест C12). Слой 5: config не пишет (экспорт — через genConfig).
import situationalJson from "../config/memes_situational.json";
import commentaryJson from "../config/memes_commentary.json";
import localesRuJson from "../config/locales/ru.json";
import localesEnJson from "../config/locales/en.json";
import {
  validateMemesCatalog,
  validateMemeLocales,
  type CommentaryMeme,
  type MemeLocaleDoc,
  type MemesFile,
  type SituationalMeme,
} from "../presentation/memesCatalog";
import {
  createMemeController,
  memeEventHash,
  type MemeControllerConfig,
  type MemeShown,
} from "../presentation/MemeController";
import { triggersForEvent } from "../presentation/MemeController";
import type { MatchEvent } from "../shared/contracts";

type JsonObject = Record<string, unknown>;

const SIT_SOURCE = situationalJson as unknown as MemesFile<SituationalMeme>;
const COM_SOURCE = commentaryJson as unknown as MemesFile<CommentaryMeme>;

/** Запрещённые сущности copyrightSafe-линтера C12 (словарь; бренды/лиги/товарные знаки). */
const COPYRIGHT_BLACKLIST: readonly string[] = [
  "fifa",
  "uefa",
  "premier league",
  "la liga",
  "serie a",
  "bundesliga",
  "ligue 1",
  "champions league",
  "nike",
  "adidas",
  "puma",
  "reebok",
  "new balance",
  "messi",
  "ronaldo",
  "neymar",
  "mbappe",
  "mbappé",
  "haaland",
  "maradona",
  "pelé",
  "pele",
];

export interface MemeFilter {
  readonly scope: string; // "" = все
  readonly era: string; // "" = все
  readonly trigger: string; // "" = все
}

export interface MemeBuilderState {
  readonly situational: MemesFile<SituationalMeme>;
  readonly commentary: MemesFile<CommentaryMeme>;
  readonly selectedId: string | null;
  readonly filter: MemeFilter;
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function createMemeBuilder(): MemeBuilderState {
  return {
    situational: clone(SIT_SOURCE),
    commentary: clone(COM_SOURCE),
    selectedId: null,
    filter: { scope: "", era: "", trigger: "" },
  };
}

export function selectMeme(state: MemeBuilderState, id: string | null): MemeBuilderState {
  if (id !== null && findMeme(state, id) === undefined) return state;
  return { ...state, selectedId: id };
}

export function setMemeFilter(state: MemeBuilderState, patch: Partial<MemeFilter>): MemeBuilderState {
  return { ...state, filter: { ...state.filter, ...patch } };
}

export function findMeme(
  state: MemeBuilderState,
  id: string,
): SituationalMeme | CommentaryMeme | undefined {
  for (let i = 0; i < state.situational.memes.length; i++) {
    const m = state.situational.memes[i];
    if (m.id === id) return m;
  }
  for (let i = 0; i < state.commentary.memes.length; i++) {
    const m = state.commentary.memes[i];
    if (m.id === id) return m;
  }
  return undefined;
}

export function isSituational(state: MemeBuilderState, id: string): boolean {
  for (let i = 0; i < state.situational.memes.length; i++) {
    if (state.situational.memes[i].id === id) return true;
  }
  return false;
}

/** Отфильтрованный список (scope/era/trigger; "" — без фильтра). */
export function filteredMemes(state: MemeBuilderState): ReadonlyArray<{
  id: string;
  kind: "situational" | "commentary";
  trigger: string;
  rarity: string;
  era: string;
  scope: string;
  enabled: boolean;
}> {
  const out: Array<{
    id: string;
    kind: "situational" | "commentary";
    trigger: string;
    rarity: string;
    era: string;
    scope: string;
    enabled: boolean;
  }> = [];
  const f = state.filter;
  const take = (m: SituationalMeme | CommentaryMeme, kind: "situational" | "commentary"): void => {
    if (f.scope !== "" && m.scope !== f.scope) return;
    if (f.era !== "" && m.era !== f.era) return;
    if (f.trigger !== "" && m.trigger !== f.trigger) return;
    out.push({
      id: m.id,
      kind,
      trigger: m.trigger,
      rarity: m.rarity,
      era: m.era,
      scope: m.scope,
      enabled: m.enabled,
    });
  };
  for (let i = 0; i < state.situational.memes.length; i++) take(state.situational.memes[i], "situational");
  for (let i = 0; i < state.commentary.memes.length; i++) take(state.commentary.memes[i], "commentary");
  return out;
}

/** Уникальный id с префиксом (sit_/com_): id+«_2», «_3», … */
function uniqueId(base: string, state: MemeBuilderState): string {
  let n = 1;
  let id = base;
  while (findMeme(state, id) !== undefined) {
    n += 1;
    id = `${base}_${n}`;
  }
  return id;
}

/** CRUD: новый мем (enabled=false до заполнения; displayKey/captionKey по id). */
export function addMeme(
  state: MemeBuilderState,
  kind: "situational" | "commentary",
): { readonly state: MemeBuilderState; readonly id: string } {
  const id = uniqueId(kind === "situational" ? "sit_new_meme" : "com_new_meme", state);
  if (kind === "situational") {
    const m: SituationalMeme = {
      id,
      scope: "intl",
      country: null,
      era: "world",
      category: "goal",
      trigger: "goal",
      rarity: "common",
      formats: ["3v3", "5v5", "11v11"],
      frequencyProfile: { arcade: 0.1, standard: 0.05, ranked: 0 },
      copyrightSafe: true,
      enabled: false,
      displayKey: `meme.sit.${id}`,
      visual: { type: "banner", token: `fx.meme.${id}` },
      audio: { type: "crowdRoar", token: null },
    };
    const situational = { ...state.situational, memes: [...state.situational.memes, m] };
    return { state: { ...state, situational, selectedId: id }, id };
  }
  const m: CommentaryMeme = {
    id,
    scope: "intl",
    country: null,
    era: "world",
    category: "quote",
    trigger: "quote",
    rarity: "common",
    formats: ["3v3", "5v5", "11v11"],
    frequencyProfile: { arcade: 0.1, standard: 0.05, ranked: 0 },
    copyrightSafe: true,
    enabled: false,
    captionKey: `meme.com.${id}.caption`,
    audio: { type: "voice", token: null, voiceStatus: "post-gate2" },
  };
  const commentary = { ...state.commentary, memes: [...state.commentary.memes, m] };
  return { state: { ...state, commentary, selectedId: id }, id };
}

/** CRUD: обновление полей выбранного мема (только известные поля; id/ключи не трогаем). */
export function updateMeme(
  state: MemeBuilderState,
  id: string,
  patch: Partial<SituationalMeme>,
): MemeBuilderState {
  const fix = <T extends SituationalMeme | CommentaryMeme>(m: T): T => {
    const next: JsonObject = { ...m } as unknown as JsonObject;
    const allow = [
      "scope",
      "country",
      "era",
      "category",
      "trigger",
      "rarity",
      "formats",
      "frequencyProfile",
      "enabled",
      "visual",
      "audio",
    ];
    const p = patch as unknown as JsonObject;
    for (const k of allow) {
      if (p[k] !== undefined) next[k] = p[k];
    }
    // category = trigger (единый справочник C-§1).
    if (p["trigger"] !== undefined) next["category"] = p["trigger"];
    return next as unknown as T;
  };
  const situational = {
    ...state.situational,
    memes: state.situational.memes.map((m) => (m.id === id ? fix(m) : m)),
  };
  const commentary = {
    ...state.commentary,
    memes: state.commentary.memes.map((m) => (m.id === id ? fix(m) : m)),
  };
  return { ...state, situational, commentary };
}

export function removeMeme(state: MemeBuilderState, id: string): MemeBuilderState {
  const situational = {
    ...state.situational,
    memes: state.situational.memes.filter((m) => m.id !== id),
  };
  const commentary = {
    ...state.commentary,
    memes: state.commentary.memes.filter((m) => m.id !== id),
  };
  const selectedId = state.selectedId === id ? null : state.selectedId;
  return { ...state, situational, commentary, selectedId };
}

/** Валидация текущего состояния (MEM-01 валидаторы: схема + локали RU/EN). */
export function validateBuilder(state: MemeBuilderState): string[] {
  const locales: Record<string, MemeLocaleDoc> = {
    ru: localesRuJson as unknown as MemeLocaleDoc,
    en: localesEnJson as unknown as MemeLocaleDoc,
  };
  const errs = validateMemesCatalog(state.situational, state.commentary);
  return errs.concat(validateMemeLocales(locales, state.situational, state.commentary));
}

function lower(s: string): string {
  return s.toLowerCase();
}

/** copyrightSafe-линтер C12: словарь запрещённых сущностей по всем текстам (id/ключи/локали). */
export function lintCopyrightSafe(state: MemeBuilderState): string[] {
  const errs: string[] = [];
  const check = (text: string, where: string): void => {
    const lt = lower(text);
    for (let i = 0; i < COPYRIGHT_BLACKLIST.length; i++) {
      const w = COPYRIGHT_BLACKLIST[i];
      if (lt.indexOf(w) >= 0) errs.push(`${where}: запрещённая сущность «${w}» (${text})`);
    }
  };
  const checkMeme = (m: SituationalMeme | CommentaryMeme, kind: string): void => {
    check(m.id, `${kind}:${m.id} id`);
    const ru = localesRuJson as unknown as MemeLocaleDoc;
    const en = localesEnJson as unknown as MemeLocaleDoc;
    const ruDoc = ru.meme.sit[m.id] ?? ru.meme.com[m.id];
    const enDoc = en.meme.sit[m.id] ?? en.meme.com[m.id];
    if (ruDoc !== undefined) {
      const d = ruDoc as { displayName?: string; description?: string; caption?: string };
      if (d.displayName !== undefined) check(d.displayName, `${kind}:${m.id} ru.displayName`);
      if (d.description !== undefined) check(d.description, `${kind}:${m.id} ru.description`);
      if (d.caption !== undefined) check(d.caption, `${kind}:${m.id} ru.caption`);
    }
    if (enDoc !== undefined) {
      const d = enDoc as { displayName?: string; description?: string; caption?: string };
      if (d.displayName !== undefined) check(d.displayName, `${kind}:${m.id} en.displayName`);
      if (d.description !== undefined) check(d.description, `${kind}:${m.id} en.description`);
      if (d.caption !== undefined) check(d.caption, `${kind}:${m.id} en.caption`);
    }
  };
  for (let i = 0; i < state.situational.memes.length; i++) checkMeme(state.situational.memes[i], "sit");
  for (let i = 0; i < state.commentary.memes.length; i++) checkMeme(state.commentary.memes[i], "com");
  return errs;
}

/**
 * «Тест триггера» C12 (Полигон): принудительный показ кандидата по типу события,
 * БЕЗ frequencyProfile (ручной тест, включая training) и без анти-спама окон —
 * только enabled/format-фильтры + детерминированный выбор hash(0,0,id).
 */
export function testTrigger(
  state: MemeBuilderState,
  eventType: string,
  cfg: Pick<MemeControllerConfig, "format" | "mode">,
): MemeShown | null {
  const triggers = triggersForEvent(eventType);
  if (triggers.length === 0) return null;
  const cands: Array<{ id: string; trigger: string; rarity: string; kind: "situational" | "commentary" }> = [];
  const push = (id: string, trigger: string, rarity: string, enabled: boolean, formats: string[], kind: "situational" | "commentary"): void => {
    if (!enabled) return;
    if (formats.indexOf(cfg.format) < 0) return;
    if (triggers.indexOf(trigger) < 0) return;
    cands.push({ id, trigger, rarity, kind });
  };
  for (let i = 0; i < state.situational.memes.length; i++) {
    const m = state.situational.memes[i];
    push(m.id, m.trigger, m.rarity, m.enabled, m.formats, "situational");
  }
  for (let i = 0; i < state.commentary.memes.length; i++) {
    const m = state.commentary.memes[i];
    push(m.id, m.trigger, m.rarity, m.enabled, m.formats, "commentary");
  }
  if (cands.length === 0) return null;
  // Детерминированный выбор (тот же hash, что в MemeController; seed/tick=0 — ручной тест).
  const h = memeEventHash(0, 0, `test:${eventType}`);
  const sorted = cands.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const pick = sorted[h % sorted.length];
  if (pick === undefined) return null;
  const textKey =
    pick.kind === "situational"
      ? `meme.sit.${pick.id}`
      : `meme.com.${pick.id}.caption`;
  return {
    id: pick.id,
    kind: pick.kind,
    trigger: pick.trigger,
    rarity: pick.rarity,
    tick: 0,
    textKey,
  };
}
