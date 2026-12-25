// tests/ai.schoolPresets.test.ts — T-COACH1-шаг1: школьные пресеты ИИ поверх AiStyleProfile (БЗ 2.25 A1/A3).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { MatchSim, botTick, createMatchState, findPlayerById, resolveMatchConfig } from "../core/sim/MatchSim";
import type { MatchOptions } from "../core/sim/MatchSim";
import {
  SCHOOL_IDS,
  SCHOOL_TABLE,
  effectiveSchoolProfile,
  readSchoolId,
  selectAiStyle,
} from "../core/ai/styleSelector";
import { STYLE_TABLE_FALLBACK, readStyleBase } from "../core/ai/styleSelector";
import { transitionShotActive } from "../core/ai/AiSystem";

describe("T-COACH1-шаг1: школы S1–S5 поверх стилей (2.25 A1)", () => {
  it("(1) SCHOOL_TABLE:5 школ, дельты — числа, знаки по ядрам §1", () => {
    expect(SCHOOL_IDS.size()).toBe(5);
    for (const id of SCHOOL_IDS) {
      const s = SCHOOL_TABLE[id];
      expect(s.id, id).toBe(id);
      expect(s.label.length, id).toBeGreaterThan(0);
      for (const d of [s.passBiasWeightDelta, s.pressAggressionDelta, s.lineHeightDelta, s.tempoDelta]) {
        expect(Number.isFinite(d), id).toBe(true);
        expect(Math.abs(d) <= 0.2, id).toBe(true); // дельты — сдержанные (калибровка A3)
      }
    }
    // Знаки по ядрам: S2 давит/вертикаль; S3 — низкий блок/риск↓; S4 — высокая линия.
    expect(SCHOOL_TABLE.S2.pressAggressionDelta).toBeGreaterThan(0);
    expect(SCHOOL_TABLE.S2.tempoDelta).toBeGreaterThan(0);
    expect(SCHOOL_TABLE.S3.lineHeightDelta).toBeLessThan(0);
    expect(SCHOOL_TABLE.S3.pressAggressionDelta).toBeLessThan(0);
    expect(SCHOOL_TABLE.S4.lineHeightDelta).toBeGreaterThan(0);
    expect(SCHOOL_TABLE.S1.passBiasWeightDelta).toBeGreaterThan(0);
  });

  it("(2) readSchoolId: валидное значение из cfg; мусор/отсутствие → null", () => {
    const ok = { match: { ai: { school: "S3" } } } as unknown as ImmutableConfig;
    expect(readSchoolId(ok)).toBe("S3");
    const bad = { match: { ai: { school: "S99" } } } as unknown as ImmutableConfig;
    expect(readSchoolId(bad)).toBeUndefined();
    const absent = { match: {} } as unknown as ImmutableConfig;
    expect(readSchoolId(absent)).toBeUndefined();
    expect(readSchoolId(undefined)).toBeUndefined();
  });

  it("(3) effectiveSchoolProfile: дельты к4-полям с клэмпом0..1; прочие поля не меняются", () => {
    const base = { ...STYLE_TABLE_FALLBACK.tiki_taka, decisionTicks: 8, tackleChance: 0.4, errorMult: 1, useFinesse: true, difficulty: "normal" as const };
    const s2 = effectiveSchoolProfile(base, "S2");
    expect(s2.pressAggression).toBeCloseTo(Math.min(1, base.pressAggression + SCHOOL_TABLE.S2.pressAggressionDelta), 6);
    expect(s2.lineHeight).toBeCloseTo(Math.min(1, base.lineHeight + SCHOOL_TABLE.S2.lineHeightDelta), 6);
    expect(s2.tempo).toBeCloseTo(Math.min(1, base.tempo + SCHOOL_TABLE.S2.tempoDelta), 6);
    // S2-якорь окна (шаг2): замена на300 (Клопп5 с), клэмп §12.1
    expect(s2.counterPressTicks).toBe(300);
    // прочие поля — нетронуты
    expect(s2.restDefenceProfile).toBe(base.restDefenceProfile);
    expect(s2.gkBuildUp).toBe(base.gkBuildUp);
    expect(s2.decisionTicks).toBe(base.decisionTicks);
    expect(s2.difficulty).toBe(base.difficulty);
    // клэмп сверху: high_press (0.95) + S2 (0.15) → 1.0
    const hp = { ...STYLE_TABLE_FALLBACK.high_press, decisionTicks: 8, tackleChance: 0.4, errorMult: 1, useFinesse: true, difficulty: "normal" as const };
    const hpS2 = effectiveSchoolProfile(hp, "S2");
    expect(hpS2.pressAggression).toBe(1);
    expect(hpS2.lineHeight).toBe(1);
    // school=undefined → бит-в-бит тот же профиль (инвариант: без cfg поведение не меняется)
    expect(effectiveSchoolProfile(base, undefined)).toBe(base);
  });

  it("(4) интеграция selectAiStyle: cfg.match.ai.school применяется; без school — без изменений", () => {
    const without = { match: {} } as unknown as ImmutableConfig;
    const plain = selectAiStyle(without, { styleId: "tiki_taka" });
    expect(plain.lineHeight).toBe(STYLE_TABLE_FALLBACK.tiki_taka.lineHeight);

    const withSchool = { match: { ai: { school: "S3" } } } as unknown as ImmutableConfig;
    const s3 = selectAiStyle(withSchool, { styleId: "tiki_taka" });
    expect(s3.lineHeight).toBeCloseTo(plain.lineHeight + SCHOOL_TABLE.S3.lineHeightDelta, 6);
    expect(s3.pressAggression).toBeCloseTo(plain.pressAggression + SCHOOL_TABLE.S3.pressAggressionDelta, 6);
    expect(s3.id).toBe("tiki_taka"); // школа не заменяет стиль — модифицирует

    const badSchool = { match: { ai: { school: "nope" } } } as unknown as ImmutableConfig;
    expect(selectAiStyle(badSchool, { styleId: "tiki_taka" }).lineHeight).toBe(plain.lineHeight);
  });

  it("(5) T-COACH1-шаг2: школьное окно S2=300 (Клопп5 с) с клэмпом §12.1; стили без transitionShotTicks", () => {
    const base = { ...STYLE_TABLE_FALLBACK.high_press, decisionTicks: 8, tackleChance: 0.4, errorMult: 1, useFinesse: true, difficulty: "normal" as const };
    expect(effectiveSchoolProfile(base, "S2").counterPressTicks).toBe(300); // замена360→300
    const park = { ...STYLE_TABLE_FALLBACK.park_the_bus, decisionTicks: 8, tackleChance: 0.4, errorMult: 1, useFinesse: true, difficulty: "normal" as const };
    expect(effectiveSchoolProfile(park, "S2").counterPressTicks).toBe(300); // школа поверх стиля
    expect(effectiveSchoolProfile(base, "S1").counterPressTicks).toBe(base.counterPressTicks); // у S1 якоря нет
    // STYLE_TABLE: transitionShotTicks выкл по умолчанию (поведение не меняется без оверрайда)
    for (const id of Object.keys(STYLE_TABLE_FALLBACK)) {
      const key = id as keyof typeof STYLE_TABLE_FALLBACK;
      expect(STYLE_TABLE_FALLBACK[key].transitionShotTicks, id).toBe(0);
    }
    // readStyleBase: оверрайд transitionShotTicks; мусор/отрицательное →0
    const ok = { match: { ai: { styles: { tiki_taka: { transitionShotTicks: 600 } } } } } as unknown as ImmutableConfig;
    expect(readStyleBase(ok, "tiki_taka").transitionShotTicks).toBe(600);
    const bad = { match: { ai: { styles: { tiki_taka: { transitionShotTicks: -5 } } } } } as unknown as ImmutableConfig;
    expect(readStyleBase(bad, "tiki_taka").transitionShotTicks).toBe(0);
    expect(readStyleBase(undefined, "tiki_taka").transitionShotTicks).toBe(0);
  });

  it("(6) transitionShotActive: окно отбора→удара (10 с =600 тиков);0 = выкл", () => {
    expect(transitionShotActive(0, 600)).toBe(true);
    expect(transitionShotActive(599, 600)).toBe(true);
    expect(transitionShotActive(600, 600)).toBe(false);
    expect(transitionShotActive(-1, 600)).toBe(false);
    expect(transitionShotActive(100, 0)).toBe(false); // выкл
    expect(transitionShotActive(300, 300)).toBe(false); // граница-в-долях
    expect(transitionShotActive(299, 300)).toBe(true);
  });

  it("(7) sanity-gate cholismo (coaches/12 A2): против catenaccio-блока опасных ударов меньше", () => {
    // Канон A2: «хороший блок → мало ударов из опасных зон»; cholismo-прокси = catenaccio
    // (S3-оборона; Симеоне-наследник катеначчо). Опасный удар = shot ≤14 м до чужих ворот.
    const CFG_DIR = join(process.cwd(), "config");
    const FILES = [
      "Controls.json", "physics.json", "surfaces.json", "player.json", "match.json",
      "weather.json", "stadiums.json", "feature_flags.json", "gameplay.json",
      "schema_meta.json", "manifest.json",
    ];
    const raw: ConfigBundle = {};
    for (const name of FILES) raw[name] = JSON.parse(readFileSync(join(CFG_DIR, name), "utf8")) as unknown;
    const cfg = parseConfigBundle(raw).cfg;

    const dangerTeam0 = (defStyle: string, seed: number): number => {
      const opts: MatchOptions = { seed, halfTimeTicks: 1505, halfTimeBreakTicks: 1, aiStyles: ["tiki_taka", defStyle] };
      const rc = resolveMatchConfig(cfg, opts);
      const sim = new MatchSim(cfg, opts);
      let state = createMatchState(cfg, opts);
      let danger = 0;
      for (let t = 0; t < 1500; t++) {
        const bot = botTick(state, cfg, opts);
        for (let i = 0; i < bot.cmds.length; i++) {
          const c = bot.cmds[i];
          if (c.type.indexOf("shot.") !== 0) continue;
          const pl = findPlayerById(state.players, c.playerId);
          if (pl === undefined || pl.role !== "FWD" && pl.role !== "MID" && pl.role !== "DEF") continue;
          if (pl.teamId !== 0) continue;
          const oppGoalX = rc.attackDir[0] * rc.halfX;
          if (Math.abs(oppGoalX - pl.pos.x) <= 14) danger += 1;
        }
        state = sim.step(state, bot.cmds, bot.moves).state;
      }
      return danger;
    };

    const SEEDS = [100000, 100001, 100002, 100003, 100004, 100005];
    let vsBlock = 0;
    let vsHighPress = 0;
    for (const seed of SEEDS) {
      vsBlock += dangerTeam0("catenaccio", seed);
      vsHighPress += dangerTeam0("high_press", seed);
    }
    // Гейт: против блока (cholismo-прокси) — строго меньше опасных ударов, чем против высокого пресса.
    expect(vsBlock).toBeLessThan(vsHighPress);
  }, 30000);
});
