// tests/ai.clubDna.test.ts — T-COACH1-шаг3б: club-DNA Эредивизи (БЗ 2.28 A1/A6) → AiStyleProfile.
import { describe, expect, it } from "vitest";
import type { ImmutableConfig } from "../core/config/types";
import {
  CLUB_DNA_IDS,
  CLUB_DNA_TABLE,
  SCHOOL_IDS,
  STYLE_TABLE_FALLBACK,
  clubDnaProfile,
  normalizeClubId,
  selectAiStyle,
} from "../core/ai/styleSelector";

const base = {
  ...STYLE_TABLE_FALLBACK.tiki_taka,
  decisionTicks: 8,
  tackleChance: 0.4,
  errorMult: 1,
  useFinesse: true,
  difficulty: "normal" as const,
};

describe("T-COACH1-шаг3б: club-DNA18 клубов (2.28 A1)", () => {
  it("(1) CLUB_DNA_TABLE:18 клубов, школы валидны, топ-4 по источникам §1", () => {
    expect(CLUB_DNA_IDS.size()).toBe(18);
    for (const id of CLUB_DNA_IDS) {
      const c = CLUB_DNA_TABLE[id];
      expect(c.id, id).toBe(id);
      expect(c.label.length, id).toBeGreaterThan(0);
      expect(SCHOOL_IDS.indexOf(c.school) >= 0, id).toBe(true);
      // архетипные дельты — сдержанные
      for (const d of [c.passBiasWeightDelta, c.pressAggressionDelta, c.lineHeightDelta, c.tempoDelta]) {
        if (d !== undefined) expect(Math.abs(d) <= 0.15, id).toBe(true);
      }
    }
    // Источники §1: Ajax —2+1 («11 атакуют»/ранний пресс), PSV — press-window360, Twente — low-block5+1.
    expect(CLUB_DNA_TABLE.ajax.restDefenceProfile).toBe("2+1");
    expect(CLUB_DNA_TABLE.psv.counterPressTicks).toBe(360);
    expect(CLUB_DNA_TABLE.psv.lineHeightDelta).toBeGreaterThan(0); // vulnerability = высокая линия
    expect(CLUB_DNA_TABLE.twente.restDefenceProfile).toBe("5+1");
    expect(CLUB_DNA_TABLE.feyenoord.tempoDelta).toBeGreaterThan(0); // контр-вертикаль
    // IP A6: без имен тренеров — только клуб-ид/нейтральные label
    expect(CLUB_DNA_TABLE.ajax.label).toBe("Ajax");
  });

  it("(2) normalizeClubId: валид/мусор/undefined", () => {
    expect(normalizeClubId("psv")).toBe("psv");
    expect(normalizeClubId("real_madrid")).toBeUndefined();
    expect(normalizeClubId(undefined)).toBeUndefined();
  });

  it("(3) clubDnaProfile: школа клуба+дельты; инвариант undefined = бит-в-бит", () => {
    const ajax = clubDnaProfile(base, "ajax");
    expect(ajax.restDefenceProfile).toBe("2+1");
    expect(ajax.pressAggression).toBeCloseTo(base.pressAggression + CLUB_DNA_TABLE.ajax.pressAggressionDelta!, 6);
    expect(ajax.id).toBe("tiki_taka"); // клуб не заменяет стиль
    const twente = clubDnaProfile(base, "twente");
    expect(twente.restDefenceProfile).toBe("5+1");
    expect(twente.lineHeight).toBeLessThan(ajax.lineHeight); // low-block vs агрессивный
    const psv = clubDnaProfile(base, "psv");
    expect(psv.counterPressTicks).toBe(360);
    expect(psv.lineHeight).toBeCloseTo(base.lineHeight + SCHOOL_LINE_HEIGHT_S2_PLUS(), 6);
    // прочие поля нетронуты
    expect(ajax.decisionTicks).toBe(base.decisionTicks);
    expect(ajax.gkBuildUp).toBe(base.gkBuildUp);
    expect(ajax.difficulty).toBe(base.difficulty);
    expect(clubDnaProfile(base, undefined)).toBe(base);
  });

  it("(4) интеграция: clubDnaProfile(selectAiStyle) — ajax≠twente; мусор-клуб → без изменений", () => {
    const cfg = { match: {} } as unknown as ImmutableConfig;
    const plain = selectAiStyle(cfg, { styleId: "tiki_taka" });
    const ajax = clubDnaProfile(plain, "ajax");
    const twente = clubDnaProfile(plain, "twente");
    expect(ajax.restDefenceProfile).not.toBe(twente.restDefenceProfile);
    expect(ajax.lineHeight).not.toBe(twente.lineHeight);
    expect(clubDnaProfile(plain, normalizeClubId("garbage"))).toBe(plain);
  });
});

/** S2-дельта lineHeight (клуб psv использует школу S2) — контроль слоя школа→клуб. */
function SCHOOL_LINE_HEIGHT_S2_PLUS(): number {
  // см. SCHOOL_TABLE.S2.lineHeightDelta =0.1; psv дополнительно +0.05 → итог +0.15
  return 0.1 + CLUB_DNA_TABLE.psv.lineHeightDelta!;
}
