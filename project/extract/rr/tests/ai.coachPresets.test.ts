// tests/ai.coachPresets.test.ts — T-COACH1-шаг3в-в: тренерские пресеты (coaches/2.25.19–29 + 15/18).
import { describe, expect, it } from "vitest";
import type { ImmutableConfig } from "../core/config/types";
import {
  COACH_PRESETS,
  COACH_PRESET_IDS,
  type CoachPresetId,
  SCHOOL_IDS,
  STYLE_TABLE_FALLBACK,
  coachPresetApply,
  coachPresetProfile,
  normalizeCoachId,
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

const CAREER: readonly CoachPresetId[] = ["rotation_master", "era_manager", "youth_builder", "individual_messages", "onboarding_guru"];

describe("T-COACH1-шаг3в-в: тренерские пресеты", () => {
  it("(1) реестр ×15: id/label/source валидны, нейтральные ярлыки (IP A6), |дельты| ≤0.15", () => {
    expect(COACH_PRESET_IDS.size()).toBe(15); // +morph_master (б1) +gasperrini/bielsa (б2)
    for (const id of COACH_PRESET_IDS) {
      const c = COACH_PRESETS[id];
      expect(c.id, id).toBe(id);
      expect(c.label.length, id).toBeGreaterThan(0);
      expect(c.source.startsWith("coaches/2.25."), id).toBe(true);
      expect(SCHOOL_IDS.indexOf(c.school) >= 0, id).toBe(true);
      expect(c.layer === "match" || c.layer === "career", id).toBe(true);
      for (const d of [c.passBiasWeightDelta, c.pressAggressionDelta, c.lineHeightDelta, c.tempoDelta]) {
        if (d !== undefined) expect(Math.abs(d) <= 0.15, id).toBe(true);
      }
      if (c.counterPressTicks !== undefined) expect(c.counterPressTicks >= 0 && c.counterPressTicks <= 360, id).toBe(true);
    }
    // IP A6: без имён реальных лиц — ярлыки-архетипы (нейтральные ожидаемые)
    const expectedLabels = [
      "Мастер-мидблок", "Архитектор-инверсия", "Селектор-ролей", "Мастер-ротаций",
      "Перегруз-изолятор", "Числовой-перегруз", "Менеджер-эпох", "Строитель-молодёжи",
      "Индивидуал-коммуникатор", "Гуру-онбординга", "Провокатор", "Адаптивный-прагматик",
      "Мастер-морфинга", "Мастер-опеки", "Умный-хаос",
    ];
    for (const l of expectedLabels) {
      let found = false;
      for (const id of COACH_PRESET_IDS) if (COACH_PRESETS[id].label === l) found = true;
      expect(found, l).toBe(true);
    }
    // Качалин (2.25.27) → T-LORE1 (эпиграф) — в коде нет
    let kachalin = false;
    for (const id of COACH_PRESET_IDS) if (COACH_PRESETS[id].source === "coaches/2.25.27") kachalin = true;
    expect(kachalin).toBe(false);
  });

  it("(2) слои: career-пресеты — только pendingMechanics (без дельт/флагов); match — с механиками", () => {
    for (const id of CAREER) {
      const c = COACH_PRESETS[id];
      expect(c.layer, id).toBe("career");
      expect(c.pendingMechanics !== undefined && c.pendingMechanics.size() > 0, id).toBe(true);
      expect(c.passBiasWeightDelta, id).toBeUndefined();
      expect(c.pressAggressionDelta, id).toBeUndefined();
      expect(c.lineHeightDelta, id).toBeUndefined();
      expect(c.tempoDelta, id).toBeUndefined();
      expect(c.provocationBait, id).toBeUndefined();
      expect(c.tempoJump, id).toBeUndefined();
    }
    // маркеры3в-б/FB-ролей: morphing снят б1 (механика есть), man_mark снят б2 (механика есть),
    // fb_invert остаётся (FB-ролей нет)
    expect(COACH_PRESETS.morph_master.morph).toBeDefined();
    expect(COACH_PRESETS.overload_isolator.manMarking).toBe(true);
    expect(COACH_PRESETS.overload_isolator.pendingMechanics).toBeUndefined();
    expect(COACH_PRESETS.invert_architect.pendingMechanics!.indexOf("fb_invert")).toBeGreaterThanOrEqual(0);
    // реализованные механики батча3
    expect(COACH_PRESETS.provoker.provocationBait).toBe(true);
    expect(COACH_PRESETS.provoker.tempoJump).toBe(true);
  });

  it("(3) coachPresetApply: midblock — линия/пресс ниже; флаги bait+tempo через синтетику; career no-op", () => {
    const mid = coachPresetApply(base, COACH_PRESETS.midblock_master);
    expect(mid.lineHeight).toBeCloseTo(base.lineHeight - 0.05, 6);
    expect(mid.pressAggression).toBeCloseTo(base.pressAggression - 0.05, 6);
    expect(mid.id).toBe(base.id); // стиль не заменён
    expect(mid.decisionTicks).toBe(base.decisionTicks);
    // флаги провокации (пресет provoker)
    const prov = coachPresetApply(base, COACH_PRESETS.provoker);
    expect(prov.provocationBait).toBe(true);
    expect(prov.tempoJump).toBe(true);
    // синтетика: флаги+дельты в одной записи
    const syn = coachPresetApply(base, { ...COACH_PRESETS.midblock_master, provocationBait: true, tempoJump: true, counterPressTicks: 480 });
    expect(syn.provocationBait).toBe(true);
    expect(syn.tempoJump).toBe(true);
    expect(syn.counterPressTicks).toBe(360); // клэмп §12.1
    // career-пресет без дельт = no-op (бит-в-бит полей)
    const car = coachPresetApply(base, COACH_PRESETS.era_manager);
    expect(car.lineHeight).toBe(base.lineHeight);
    expect(car.tempo).toBe(base.tempo);
    expect(car.provocationBait).toBeUndefined();
  });

  it("(4) coachPresetProfile: валидный id применяет; undefined → бит-в-бит", () => {
    expect(coachPresetProfile(base, undefined)).toBe(base);
    const applied = coachPresetProfile(base, "provoker");
    expect(applied.provocationBait).toBe(true);
    expect(normalizeCoachId("midblock_master")).toBe("midblock_master");
    expect(normalizeCoachId("mancity")).toBeUndefined();
    expect(normalizeCoachId(undefined)).toBeUndefined();
  });

  it("(5) интеграция: клуб→тренер→адаптация-цепочка (unit-якорь profileFor)", () => {
    const cfg = { match: {} } as unknown as ImmutableConfig;
    const plain = selectAiStyle(cfg, { styleId: "tiki_taka" });
    const withCoach = coachPresetProfile(plain, "midblock_master");
    expect(withCoach.lineHeight).toBeLessThan(plain.lineHeight);
    expect(coachPresetProfile(plain, normalizeCoachId("garbage"))).toBe(plain);
  });
});
