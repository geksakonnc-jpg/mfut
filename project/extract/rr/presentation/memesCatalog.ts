// presentation/memesCatalog.ts — MEM-01: валидация каталога мемов (MEMES_PLAN v3, C-§1/§2).
// Слой 4/данные: ноль изменений core/** и MatchSim (C-§1). Чистые функции для
// tests/memes.catalog и конструктора C12. Luau-safe API: shared/luau (str*/objectKeys),
// без RegExp/Object.keys/trim/includes — rbxtsc.
// Схемы: category=trigger (единый справочник из8), copyrightSafe=true,
// frequencyProfile-пороги B-7/MEM-04 (каталоговый уровень; режимная матрица modes.json — MEM-04).

import { isNil, objectKeys, strCharCodeAt, strIndexOf, strStartsWith } from "../shared/luau";

export const MEME_CATEGORIES = [
  "goal",
  "pass",
  "celebration",
  "quote",
  "blunder",
  "foul",
  "save",
  "tackle",
] as const;
export const MEME_RARITIES = ["common", "rare", "epic", "legendary"] as const;
export const MEME_ERAS = ["70s", "80s", "90s", "00s", "10s", "20s", "world"] as const;
export const MEME_FORMATS = ["3v3", "5v5", "11v11"] as const; // arcade_5v5 не существует (B-4)

export interface MemeFrequencyProfile {
  arcade: number;
  standard: number;
  ranked: number;
}

export interface MemeBase {
  id: string;
  scope: "intl" | "local";
  country: string | null;
  era: string;
  category: string;
  trigger: string;
  rarity: string;
  formats: string[];
  frequencyProfile: MemeFrequencyProfile;
  copyrightSafe: boolean;
  enabled: boolean;
  policyReview?: boolean;
}

export interface SituationalMeme extends MemeBase {
  displayKey: string;
  visual: { type: string; token: string };
  audio: { type: string; token: string | null; voiceStatus?: string };
}

export interface CommentaryMeme extends MemeBase {
  captionKey: string;
  audio: { type: string; token: string | null; voiceStatus?: string };
}

export interface MemesFile<T> {
  version: string;
  memes: T[];
}

export interface MemeLocaleDoc {
  lang: string;
  meme: {
    sit: Record<string, { displayName?: string; description?: string }>;
    com: Record<string, { caption?: string }>;
  };
}

function inList(list: ReadonlyArray<string>, v: string): boolean {
  return list.indexOf(v) >= 0;
}

/** snake_case slug: первый символ a-z, далее a-z0-9_; без RegExp. */
function isSlug(s: string): boolean {
  const len = s.size();
  if (len === 0 || len > 64) return false;
  for (let i = 0; i < len; i++) {
    const c = strCharCodeAt(s, i);
    const isLower = c >= 97 && c <= 122;
    const isDigit = c >= 48 && c <= 57;
    if (i === 0 && !isLower) return false;
    if (i > 0 && !(isLower || isDigit || c === 95)) return false;
  }
  return true;
}

/** B-1: в токенах не бывает markdown-ссылок "[текст](...)". */
function hasMarkdownToken(s: string): boolean {
  return strIndexOf(s, "](") >= 0 || strIndexOf(s, "[") >= 0;
}

/** Непустая строка без trim: любой символ вне пробела/таба/перевода. */
function nonEmpty(s: string): boolean {
  const len = s.size();
  for (let i = 0; i < len; i++) {
    const c = strCharCodeAt(s, i);
    if (c !== 32 && c !== 9 && c !== 10 && c !== 13) return true;
  }
  return false;
}

/** Валидация обоих файлов каталога. Возвращает список ошибок (пусто = чисто). */
export function validateMemesCatalog(
  situational: MemesFile<SituationalMeme>,
  commentary: MemesFile<CommentaryMeme>,
): string[] {
  const errs: string[] = [];
  const seen: string[] = [];

  const checkBase = (m: MemeBase, file: string, prefix: string): void => {
    const tag = `${file}:${m.id}`;
    if (seen.indexOf(m.id) >= 0) errs.push(`${tag}: дубликат id`);
    seen.push(m.id);
    if (!strStartsWith(m.id, prefix)) errs.push(`${tag}: id должен начинаться с ${prefix}`);
    if (!isSlug(m.id)) errs.push(`${tag}: id не snake_case slug`);
    if (m.scope !== "intl" && m.scope !== "local") errs.push(`${tag}: scope intl|local`);
    if (m.scope === "intl" && !isNil(m.country)) errs.push(`${tag}: intl → country=null`);
    if (m.scope === "local" && (isNil(m.country) || m.country.size() !== 2)) {
      errs.push(`${tag}: local → country (код2 буквы)`);
    }
    if (!inList(MEME_ERAS, m.era)) errs.push(`${tag}: era вне справочника`);
    if (!inList(MEME_CATEGORIES, m.category)) errs.push(`${tag}: category вне8`);
    if (!inList(MEME_CATEGORIES, m.trigger)) errs.push(`${tag}: trigger вне8`);
    if (m.category !== m.trigger) errs.push(`${tag}: category ≠ trigger (единый справочник C-§1)`);
    if (!inList(MEME_RARITIES, m.rarity)) errs.push(`${tag}: rarity вне4`);
    if (m.formats.size() === 0) errs.push(`${tag}: formats пуст`);
    for (let i = 0; i < m.formats.size(); i++) {
      const f = m.formats[i];
      if (!inList(MEME_FORMATS, f)) errs.push(`${tag}: формат ${f} неизвестен`);
      if (f === "arcade_5v5") errs.push(`${tag}: arcade_5v5 не существует (B-4)`);
    }
    if (m.copyrightSafe !== true) errs.push(`${tag}: copyrightSafe обязан быть true`);
    if (!typeIs(m.enabled, "boolean")) errs.push(`${tag}: enabled boolean`);
    // B-3: политконтент — только enabled:false при policyReview:true (до ревью Roblox).
    if (m.policyReview === true && m.enabled !== false) errs.push(`${tag}: policyReview → enabled:false`);
    const fp = m.frequencyProfile;
    const keys = ["arcade", "standard", "ranked"] as const;
    for (let i = 0; i < keys.size(); i++) {
      const v = fp[keys[i]];
      if (!typeIs(v, "number") || v < 0 || v > 1) errs.push(`${tag}: frequencyProfile.${keys[i]} вне [0,1]`);
    }
    // Баланс каталога: монотонность arcade ≥ standard ≥ ranked.
    if (fp.arcade < fp.standard || fp.standard < fp.ranked) {
      errs.push(`${tag}: frequencyProfile не монотонен arcade≥standard≥ranked`);
    }
    // B-7: legendary + arcade0.6 запрещён (канон-пример legendary arcade0.08 → порог0.10).
    if (m.rarity === "legendary" && fp.arcade > 0.1) {
      errs.push(`${tag}: legendary.arcade >0.10 (B-7: легендарные реже)`);
    }
    // MEM-04 (каталоговый уровень): ranked — только epic/legendary и ≤0.05.
    if (fp.ranked > 0 && m.rarity !== "epic" && m.rarity !== "legendary") {
      errs.push(`${tag}: ranked только для epic/legendary (MEM-04)`);
    }
    if (fp.ranked > 0.05) errs.push(`${tag}: ranked >0.05 (MEM-04: ≤2 мема/матч)`);
  };

  for (let i = 0; i < situational.memes.size(); i++) {
    const m = situational.memes[i];
    checkBase(m, "situational", "sit_");
    const tag = `situational:${m.id}`;
    if (m.displayKey !== `meme.sit.${m.id}`) errs.push(`${tag}: displayKey ≠ meme.sit.<id>`);
    if (hasMarkdownToken(m.visual.token)) errs.push(`${tag}: visual.token — markdown запрещён (B-1)`);
    if (hasMarkdownToken(m.audio.token ?? "")) errs.push(`${tag}: audio.token — markdown запрещён (B-1)`);
    if (m.audio.type === "voice") errs.push(`${tag}: situational без голоса (voice только commentary)`);
    if (m.audio.voiceStatus !== undefined) errs.push(`${tag}: voiceStatus только в commentary`);
  }
  for (let i = 0; i < commentary.memes.size(); i++) {
    const m = commentary.memes[i];
    checkBase(m, "commentary", "com_");
    const tag = `commentary:${m.id}`;
    if (m.captionKey !== `meme.com.${m.id}.caption`) errs.push(`${tag}: captionKey ≠ meme.com.<id>.caption`);
    if (m.audio.type !== "voice") errs.push(`${tag}: commentary audio.type=voice`);
    if (m.audio.voiceStatus !== "post-gate2") errs.push(`${tag}: voiceStatus=post-gate2 (голос после Gate 2)`);
    if (!isNil(m.audio.token)) errs.push(`${tag}: voice token=null до Gate 2`);
  }
  return errs;
}

/** Локали: покрытие всех id из каталога (RU и EN обязательны) без лишних ключей. */
export function validateMemeLocales(
  locales: Record<string, MemeLocaleDoc>,
  situational: MemesFile<SituationalMeme>,
  commentary: MemesFile<CommentaryMeme>,
): string[] {
  const errs: string[] = [];
  const sitIds: string[] = [];
  for (let i = 0; i < situational.memes.size(); i++) sitIds.push(situational.memes[i].id);
  const comIds: string[] = [];
  for (let i = 0; i < commentary.memes.size(); i++) comIds.push(commentary.memes[i].id);
  const langs = ["ru", "en"];
  for (let li = 0; li < langs.size(); li++) {
    const lang = langs[li];
    const doc = locales[lang];
    if (doc === undefined) {
      errs.push(`locale:${lang}: файл отсутствует (RU и EN обязательны)`);
      continue;
    }
    if (doc.lang !== lang) errs.push(`locale:${lang}: поле lang=${doc.lang}`);
    const sitDoc = doc.meme.sit ?? {};
    const comDoc = doc.meme.com ?? {};
    const sitKeys = objectKeys(sitDoc);
    const comKeys = objectKeys(comDoc);
    for (let i = 0; i < sitIds.size(); i++) {
      const id = sitIds[i];
      const e = sitDoc[id];
      if (e === undefined) errs.push(`locale:${lang}: нет строки для ${id}`);
      else {
        if (!nonEmpty(e.displayName ?? "")) errs.push(`locale:${lang}: ${id}.displayName пуст`);
        if (!nonEmpty(e.description ?? "")) errs.push(`locale:${lang}: ${id}.description пуст`);
      }
    }
    for (let i = 0; i < comIds.size(); i++) {
      const id = comIds[i];
      const e = comDoc[id];
      if (e === undefined) errs.push(`locale:${lang}: нет caption для ${id}`);
      else if (!nonEmpty(e.caption ?? "")) errs.push(`locale:${lang}: ${id}.caption пуст`);
    }
    for (let i = 0; i < sitKeys.size(); i++) {
      const k = sitKeys[i] as string;
      if (sitIds.indexOf(k) < 0) errs.push(`locale:${lang}: лишний meme.sit.${k} (нет в конфиге)`);
    }
    for (let i = 0; i < comKeys.size(); i++) {
      const k = comKeys[i] as string;
      if (comIds.indexOf(k) < 0) errs.push(`locale:${lang}: лишний meme.com.${k} (нет в конфиге)`);
    }
  }
  return errs;
}
