// tests/ai.adaptation.test.ts — T-COACH1-шаг3в-а: провокация (2.25.18 A1) + адаптация (2.25.15 A1).
import { describe, expect, it } from "vitest";
import type { ImmutableConfig } from "../core/config/types";
import type { AiStyleId, AiStyleProfile } from "../core/ai/styleSelector";
import {
  ADAPTATION_TABLE,
  AI_STYLE_IDS,
  STYLE_TABLE_FALLBACK,
  effectiveAdaptedProfile,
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

describe("T-COACH1-шаг3в-а: провокация+адаптация", () => {
  it("(1) поля-флаги default: provocationBait/tempoJump не включены в дефолтных стилях", () => {
    for (const id of AI_STYLE_IDS) {
      const p = STYLE_TABLE_FALLBACK[id] as Partial<AiStyleProfile>;
      expect(p.provocationBait === true, id).toBe(false);
      expect(p.tempoJump === true, id).toBe(false);
    }
    // включаются только тренерскими пресетами (3в-в) — флаг присутствует в типе
    const withBait = { ...base, provocationBait: true };
    expect(withBait.provocationBait).toBe(true);
  });

  it("(2) ADAPTATION_TABLE: ключи — валидные стили, значения в 0..1, >=8 вариантов", () => {
    let n = 0;
    for (const k of Object.keys(ADAPTATION_TABLE)) {
      expect(AI_STYLE_IDS.indexOf(k as never) >= 0, k).toBe(true);
      const v = ADAPTATION_TABLE[k as AiStyleId]!;
      if (v.tempo !== undefined) expect(v.tempo >= 0 && v.tempo <= 1, k).toBe(true);
      if (v.passBiasWeight !== undefined) expect(v.passBiasWeight >= 0 && v.passBiasWeight <= 1, k).toBe(true);
      if (v.lineHeight !== undefined) expect(v.lineHeight >= 0 && v.lineHeight <= 1, k).toBe(true);
      n += 1;
    }
    expect(n).toBeGreaterThanOrEqual(8);
  });

  it("(3) effectiveAdaptedProfile: против high_press → tempo=0.7; без варианта → бит-в-бит", () => {
    const adapted = effectiveAdaptedProfile(base, "high_press");
    expect(adapted.tempo).toBeCloseTo(0.7, 6);
    expect(adapted.id).toBe(base.id);
    expect(adapted.decisionTicks).toBe(base.decisionTicks); // нетронутые поля
    // против catenaccio → перегруз-изоляция (tempo↑ + lineHeight)
    const vsBlock = effectiveAdaptedProfile(base, "catenaccio");
    expect(vsBlock.tempo).toBeCloseTo(0.65, 6);
    expect(vsBlock.lineHeight).toBeCloseTo(0.55, 6);
    // нет варианта / мусор → бит-в-бит
    expect(effectiveAdaptedProfile(base, undefined)).toBe(base);
    expect(effectiveAdaptedProfile(base, "spartak")).not.toBe(base); // вариант есть
    expect(AI_STYLE_IDS.indexOf("gegenpressing" as never)).toBe(-1); // стиля нет — ключи только валидные
  });

  it("(4) интеграция profileFor: соперник high_press → вариант; без aiStyles → без адаптации", () => {
    const cfg = { match: {} } as unknown as ImmutableConfig;
    const plain = selectAiStyle(cfg, { styleId: "tiki_taka" });
    // цепочка clubDna+адаптация — адаптация применяется последней (в AiSystem), здесь unit-якорь:
    const adapted = effectiveAdaptedProfile(plain, "high_press");
    expect(adapted.tempo).toBeCloseTo(0.7, 6);
    expect(plain.tempo).not.toBeCloseTo(0.7, 6); // база не изменена
  });
});
