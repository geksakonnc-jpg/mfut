// tests/ai.style.test.ts — styleSelector: 9 стилей (TACTICS §12.7), контрпрессинг-поля, fallback difficulty_presets, выбор по ситуации.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import {
  AI_STYLE_IDS,
  DIFFICULTY_FALLBACK,
  STYLE_TABLE_FALLBACK,
  normalizeAiStyleId,
  pickStyleBySituation,
  readDifficultyPreset,
  selectAiStyle,
} from "../core/ai/styleSelector";

const CFG_DIR = join(process.cwd(), "config");
function loadCfg(): ImmutableConfig {
  const b: ConfigBundle = {};
  for (const n of ["physics.json", "surfaces.json", "player.json", "match.json", "manifest.json"]) {
    b[n] = JSON.parse(readFileSync(join(CFG_DIR, n), "utf8")) as unknown;
  }
  return parseConfigBundle(b).cfg;
}
const cfg = loadCfg();

describe("styleSelector — Волна 4 (стили ИИ)", () => {
  it("(1) 4 стиля: selectAiStyle по styleId отдаёт профиль с уникальными id и корректными полями", () => {
    expect(AI_STYLE_IDS).toEqual(["high_press", "total_football", "tiki_taka", "spartak", "wing_play", "direct", "catenaccio", "counter", "park_the_bus"]);
    const seen: string[] = [];
    for (const id of AI_STYLE_IDS) {
      const p = selectAiStyle(cfg, { styleId: id, difficulty: "hard" });
      expect(p.id).toBe(id);
      expect(p.label).toBe(STYLE_TABLE_FALLBACK[id].label);
      expect(p.passBiasWeight).toBe(STYLE_TABLE_FALLBACK[id].passBiasWeight);
      expect(p.pressAggression).toBe(STYLE_TABLE_FALLBACK[id].pressAggression);
      expect(p.lineHeight).toBe(STYLE_TABLE_FALLBACK[id].lineHeight);
      expect(p.tempo).toBe(STYLE_TABLE_FALLBACK[id].tempo);
      expect(p.difficulty).toBe("hard");
      seen.push(p.id);
    }
    expect(seen).toHaveLength(9);
    // Контрпрессинг-поля (AI-07-шаг1, канон §12.7): high_press360/all, park_the_bus0/[].
    expect(STYLE_TABLE_FALLBACK.high_press.counterPressTicks).toBe(360);
    expect(STYLE_TABLE_FALLBACK.high_press.pressTriggers).toHaveLength(4);
    expect(STYLE_TABLE_FALLBACK.tiki_taka.counterPressTicks).toBe(240);
    expect(STYLE_TABLE_FALLBACK.direct.pressTriggers).toEqual(["pass_back"]);
    expect(STYLE_TABLE_FALLBACK.park_the_bus.counterPressTicks).toBe(0);
    expect(STYLE_TABLE_FALLBACK.park_the_bus.pressTriggers).toEqual([]);
    expect(STYLE_TABLE_FALLBACK.park_the_bus.pressAggression).toBe(0.15);
    expect(STYLE_TABLE_FALLBACK.catenaccio.counterPressTicks).toBe(0);
    // high_press агрессивнее tiki_taka; park_the_bus — самая низкая линия.
    expect(STYLE_TABLE_FALLBACK.high_press.pressAggression).toBeGreaterThan(STYLE_TABLE_FALLBACK.tiki_taka.pressAggression);
    expect(STYLE_TABLE_FALLBACK.park_the_bus.lineHeight).toBeLessThan(STYLE_TABLE_FALLBACK.counter.lineHeight);
  });

  it("(2) fallback difficulty_presets (ai.styles в конфиге нет): decision_ticks/tackle_chance/error_mult/use_finesse из match.json.ai", () => {
    const stylesRaw = ((cfg.match as unknown as Record<string, unknown>)["ai"] ?? {}) as Record<string, unknown>;
    expect(stylesRaw["styles"]).toBeUndefined();
    // Явный профиль difficulty_presets из match.json.ai: selectAiStyle берёт числа оттуда.
    const forced = {
      ...cfg,
      match: {
        ...cfg.match,
        ai: {
          ...(stylesRaw as object),
          styles: { tiki_taka: { label: "X", passBiasWeight: 0.33, pressAggression: 0.44, lineHeight: 0.55, tempo: 0.66 } },
          difficulty_presets: {
            easy: { decision_ticks: 30, error_mult: 2.0, tackle_chance: 0.3, use_finesse: false },
            normal: { decision_ticks: 12, error_mult: 1.0, tackle_chance: 0.65, use_finesse: true },
            hard: { decision_ticks: 4, error_mult: 0.5, tackle_chance: 0.9, use_finesse: true },
          },
        },
      },
    } as unknown as ImmutableConfig;
    const fromCfgEasy = selectAiStyle(forced, { styleId: "tiki_taka", difficulty: "easy" });
    expect(fromCfgEasy.decisionTicks).toBe(30);
    expect(fromCfgEasy.tackleChance).toBe(0.3);
    expect(fromCfgEasy.errorMult).toBe(2.0);
    expect(fromCfgEasy.useFinesse).toBe(false);
    expect(fromCfgEasy.passBiasWeight).toBe(0.33);
    expect(fromCfgEasy.tempo).toBe(0.66);
    // Fallback: пустой cfg → DIFFICULTY_FALLBACK / STYLE_TABLE_FALLBACK.
    const empty = { match: {} } as unknown as ImmutableConfig;
    const fb = selectAiStyle(empty, { styleId: "counter", difficulty: "hard" });
    expect(fb.decisionTicks).toBe(DIFFICULTY_FALLBACK.hard.decision_ticks);
    expect(fb.pressAggression).toBe(STYLE_TABLE_FALLBACK.counter.pressAggression);
    const ai = (cfg.match as unknown as { ai?: { difficulty_presets?: Record<string, unknown> } }).ai;
    const presets = ai?.difficulty_presets;
    expect(presets).toBeUndefined(); // match.json.ai в readMatch не парсится (срез ai не попадает в ImmutableConfig) → fallback.
    for (const d of ["easy", "normal", "hard"] as const) {
      const fromCfg = readDifficultyPreset(cfg, d);
      const p = selectAiStyle(cfg, { styleId: "tiki_taka", difficulty: d });
      expect({ decision_ticks: p.decisionTicks, error_mult: p.errorMult, tackle_chance: p.tackleChance, use_finesse: p.useFinesse }).toEqual(fromCfg);
      expect(fromCfg).toEqual(DIFFICULTY_FALLBACK[d]);
    }
    const easy = selectAiStyle(cfg, { styleId: "counter", difficulty: "easy" });
    const hard = selectAiStyle(cfg, { styleId: "counter", difficulty: "hard" });
    expect(easy.decisionTicks).toBe(DIFFICULTY_FALLBACK.easy.decision_ticks);
    expect(hard.decisionTicks).toBe(DIFFICULTY_FALLBACK.hard.decision_ticks);
    expect(easy.useFinesse).toBe(false);
    expect(hard.useFinesse).toBe(true);
    expect(easy.errorMult).toBeGreaterThan(hard.errorMult);
    expect(hard.tackleChance).toBeGreaterThan(easy.tackleChance);
  });

  it("(3) выбор по ситуации: проигрываем → high_press; ведём крупно в конце → park_the_bus; ведём → counter; ничья → tiki_taka", () => {
    expect(pickStyleBySituation(-1, 30)).toBe("high_press");
    expect(selectAiStyle(cfg, { scoreDiff: -2, minute: 80 }).id).toBe("high_press");
    expect(selectAiStyle(cfg, { scoreDiff: 2, minute: 80 }).id).toBe("park_the_bus");
    expect(pickStyleBySituation(3, 75)).toBe("park_the_bus");
    expect(selectAiStyle(cfg, { scoreDiff: 1, minute: 30 }).id).toBe("counter");
    expect(selectAiStyle(cfg, { scoreDiff: 0, minute: 45 }).id).toBe("tiki_taka");
    // Явный styleId важнее ситуации.
    expect(selectAiStyle(cfg, { styleId: "park_the_bus", scoreDiff: -3, minute: 10 }).id).toBe("park_the_bus");
    // difficulty по умолчанию — normal.
    expect(selectAiStyle(cfg, { scoreDiff: 0 }).difficulty).toBe("normal");
  });

  it("(4) normalizeAiStyleId: валидные 9 id → id, остальное → undefined", () => {
    for (const id of AI_STYLE_IDS) expect(normalizeAiStyleId(id)).toBe(id);
    expect(normalizeAiStyleId("")).toBeUndefined();
    expect(normalizeAiStyleId("bogus")).toBeUndefined();
    expect(normalizeAiStyleId(undefined)).toBeUndefined();
    expect(normalizeAiStyleId(null)).toBeUndefined();
    expect(normalizeAiStyleId(123)).toBeUndefined();
  });
});
