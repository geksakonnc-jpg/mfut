// tests/memes.catalog.test.ts — MEM-01: каталог мемов v3 (MEMES_PLAN C-§1/§2, B-2 blacklist,
// B-7/MEM-04 баланс-пороги, локали RU/EN). Конфиги memes_*.json — не в cfg_hash (H8/manifest).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  MEME_CATEGORIES,
  validateMemeLocales,
  validateMemesCatalog,
  type CommentaryMeme,
  type MemesFile,
  type MemeLocaleDoc,
  type SituationalMeme,
} from "../presentation/memesCatalog";

function load<T>(rel: string): T {
  return JSON.parse(readFileSync(join(process.cwd(), rel), "utf8")) as T;
}
const sit = load<MemesFile<SituationalMeme>>("config/memes_situational.json");
const com = load<MemesFile<CommentaryMeme>>("config/memes_commentary.json");
const ru = load<MemeLocaleDoc>("config/locales/ru.json");
const en = load<MemeLocaleDoc>("config/locales/en.json");

// B-2 + copyrightSafe: имена/клубы/бренды не проходят ни в id, ни в ключах, ни в строках локалей.
// Термин-исключение (план): panenka — термин, не персона; в список не входит.
const BANNED = [
  "shakira",
  "haaland",
  "ronaldo",
  "cristiano",
  "messi",
  "maradona",
  "pele",
  "beckham",
  "bergkamp",
  "cruyff",
  "guardiola",
  "zidane",
  "neymar",
  "mbappe",
  "xavi",
  "iniesta",
  "modric",
  "lewandowski",
  "griezmann",
  "barcelona",
  "realmadrid",
  "manchester",
  "juventus",
  "bayern",
  "liverpool",
  "chelsea",
  "arsenal",
  "premier",
  "laliga",
];

function collectStrings(): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  for (const m of sit.memes) {
    out.push({ where: `sit:${m.id}`, text: m.id });
    out.push({ where: `sit:${m.id}`, text: m.displayKey });
    out.push({ where: `sit:${m.id}`, text: `${m.visual.token} ${m.audio.token ?? ""}` });
  }
  for (const m of com.memes) {
    out.push({ where: `com:${m.id}`, text: m.id });
    out.push({ where: `com:${m.id}`, text: m.captionKey });
  }
  for (const [lang, doc] of [
    ["ru", ru],
    ["en", en],
  ] as const) {
    for (const [id, e] of Object.entries(doc.meme.sit)) {
      out.push({ where: `locale-${lang}:sit:${id}`, text: `${id} ${e.displayName ?? ""} ${e.description ?? ""}` });
    }
    for (const [id, e] of Object.entries(doc.meme.com)) {
      out.push({ where: `locale-${lang}:com:${id}`, text: `${id} ${e.caption ?? ""}` });
    }
  }
  return out;
}

describe("MEM-01 — каталог мемов v3 (config memes_* + локали)", () => {
  it("схема: validateMemesCatalog чист (префиксы, оси, единый справочник8, copyrightSafe)", () => {
    expect(validateMemesCatalog(sit, com)).toEqual([]);
    expect(sit.memes.length + com.memes.length).toBeGreaterThanOrEqual(10); // R1b: ≥10 базовых
    expect(sit.version).toBe("2.0");
    expect(com.version).toBe("2.0");
  });

  it("покрытие триггеров: все8 категорий есть в каталоге (category=trigger)", () => {
    const present = new Set([...sit.memes, ...com.memes].map((m) => m.category));
    expect([...present].sort()).toEqual([...MEME_CATEGORIES].sort());
  });

  it("blacklist B-2: ни id, ни displayKey/captionKey, ни строки локалей RU/EN не содержат имён/клубов", () => {
    const hits: string[] = [];
    for (const { where, text } of collectStrings()) {
      const low = text.toLowerCase();
      for (const tok of BANNED) {
        // слово-граница: tok не часть более длинного слова (pele ≠ pellet).
        const re = new RegExp(`(^|[^a-z0-9])${tok}([^a-z0-9]|$)`);
        if (re.test(low)) hits.push(`${where}: «${tok}» в «${text}»`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("локали RU/EN: полное покрытие каталога без лишних ключей (формат-фильтрация B-§3)", () => {
    expect(validateMemeLocales({ ru, en }, sit, com)).toEqual([]);
  });

  it("баланс B-7/MEM-04: legendary.arcade ≤0.10, ranked только epic/legendary ≤0.05, монотонность", () => {
    for (const m of [...sit.memes, ...com.memes]) {
      const fp = m.frequencyProfile;
      expect(fp.arcade).toBeGreaterThanOrEqual(fp.standard);
      expect(fp.standard).toBeGreaterThanOrEqual(fp.ranked);
      if (m.rarity === "legendary") expect(fp.arcade).toBeLessThanOrEqual(0.1);
      if (fp.ranked > 0) {
        expect(["epic", "legendary"]).toContain(m.rarity);
        expect(fp.ranked).toBeLessThanOrEqual(0.05);
      }
    }
  });

  it("B-4: arcade_5v5 нигде не встречается; голос только commentary (post-gate2)", () => {
    const all = JSON.stringify({ sit, com });
    expect(all).not.toContain("arcade_5v5");
    for (const m of sit.memes) {
      expect(m.audio.type).not.toBe("voice");
      expect(m.audio.voiceStatus).toBeUndefined();
    }
    for (const m of com.memes) {
      expect(m.audio.type).toBe("voice");
      expect(m.audio.voiceStatus).toBe("post-gate2");
      expect(m.audio.token).toBeNull();
    }
  });
});
