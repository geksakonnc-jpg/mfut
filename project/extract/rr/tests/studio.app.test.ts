// tests/studio.app.test.ts — M10-шаг1: StudioApp (состояние StudioUI, валидация schema_meta,
// live-apply опций PolygonScene). H8: новых config-файлов нет — валидация по schema_meta.
import { describe, expect, it } from "vitest";
import {
  applyFieldChange,
  createStudioApp,
  formatSizeFor,
  polygonOptionsFor,
  selectFormat,
  selectModule,
  validateOverride,
} from "../studio/StudioApp";

describe("M10 StudioApp: конфигуратор поверх config/*.json", () => {
  it("create/select: стартовое состояние, выбор модуля, мусорный moduleId игнорируется", () => {
    const s0 = createStudioApp();
    expect(s0.activeModuleId).toBe("field");
    expect(s0.overrides).toEqual({});
    const s1 = selectModule(s0, "rules");
    expect(s1.activeModuleId).toBe("rules");
    expect(s0.activeModuleId).toBe("field"); // immutable
    expect(selectModule(s1, "nope")).toBe(s1);
    expect(createStudioApp("weather").activeModuleId).toBe("weather");
  });

  it("validateOverride: schema-диапазоны (field.length [40,105]), bool, enum, пусто/мусор", () => {
    expect(validateOverride("field.length", "90").ok).toBe(true);
    const bad = validateOverride("field.length", "200");
    expect(bad.ok).toBe(false);
    expect(bad.error).toContain("вне диапазона");
    expect(validateOverride("field.length", "abc").ok).toBe(false);
    expect(validateOverride("field.length", "").ok).toBe(false);
    expect(validateOverride("rules.offside", "true").ok).toBe(true);
    expect(validateOverride("rules.offside", "yes").ok).toBe(false);
    expect(validateOverride("rules.rule_preset", "futsal_5v5").ok).toBe(true);
    expect(validateOverride("rules.rule_preset", "vampire_ball").ok).toBe(false);
    // ключ без schema-правила (players) — проходит, не выдумываем валидацию
    expect(validateOverride("players.anything", "7").ok).toBe(true);
  });

  it("applyFieldChange: валидное → override, невалидное → state без изменений + error", () => {
    const s0 = createStudioApp();
    const ok = applyFieldChange(s0, { moduleId: "field", key: "width", value: " 68 " });
    expect(ok.validation.ok).toBe(true);
    expect(ok.state.overrides["field.width"]).toBe("68"); // trim
    const bad = applyFieldChange(ok.state, { moduleId: "field", key: "length", value: "5" });
    expect(bad.validation.ok).toBe(false);
    expect(bad.state).toBe(ok.state); // без изменений
    expect(bad.state.overrides["field.length"]).toBeUndefined();
  });

  it("live-apply: polygonOptionsFor/formatSizeFor пересчитываются от overrides (Gate: мгновенно)", () => {
    const s0 = createStudioApp();
    const base = polygonOptionsFor(s0);
    expect(base.fieldHalfX).toBe(30); // match.field.length=60
    expect(base.fieldHalfZ).toBe(20);
    expect(base.ballRadius).toBeGreaterThan(0); // physics.ball.R
    const { state } = applyFieldChange(s0, { moduleId: "field", key: "length", value: "105" });
    const next = polygonOptionsFor(state);
    expect(next.fieldHalfX).toBe(52.5); // слайдер длины → half_x немедленно
    expect(next.fieldHalfZ).toBe(base.fieldHalfZ); // ширина не тронута
    const { state: st2 } = applyFieldChange(state, {
      moduleId: "field",
      key: "penalty_depth",
      value: "14",
    });
    expect(polygonOptionsFor(st2).penaltyBoxDepth).toBe(14);
    expect(formatSizeFor(st2)).toEqual({ width: 105, height: 40 });
    // детерминизм: тот же state → те же опции
    expect(polygonOptionsFor(st2)).toEqual(polygonOptionsFor(st2));
  });

  it("M10-шаг2 selectFormat: 3v3/5v5/11v11 → field.length/width из match.formats", () => {
    const s0 = createStudioApp();
    expect(s0.activeFormatId).toBe("3v3");
    const r5 = selectFormat(s0, "5v5");
    expect(r5.validation.ok).toBe(true);
    expect(r5.state.activeFormatId).toBe("5v5");
    expect(r5.state.overrides["field.length"]).toBe("75");
    expect(r5.state.overrides["field.width"]).toBe("48");
    expect(formatSizeFor(r5.state)).toEqual({ width: 75, height: 48 });
    const r11 = selectFormat(r5.state, "11v11");
    expect(r11.state.overrides["field.length"]).toBe("105");
    expect(r11.state.overrides["field.width"]).toBe("68");
    // мусорный формат → error, state неизменен
    const bad = selectFormat(r11.state, "7v7");
    expect(bad.validation.ok).toBe(false);
    expect(bad.state).toBe(r11.state);
    expect(r11.state.activeFormatId).toBe("11v11");
    // immutable: s0 не тронут
    expect(s0.overrides["field.length"]).toBeUndefined();
  });

  it("M10-шаг2 чекбоксы rule_set: bool ×7, числа gk_backpass/accumulated_fouls, enum board_over_top", () => {
    // bool-ключи (7)
    for (const k of ["offside", "gk_catch_backpass", "turnover_on_timeout", "forbid_slide", "auto_forbid_slide", "free_kick_wall", "allow_draws"]) {
      expect(validateOverride(`rules.${k}`, "true").ok).toBe(true);
      expect(validateOverride(`rules.${k}`, "false").ok).toBe(true);
      expect(validateOverride(`rules.${k}`, "yes").ok).toBe(false);
    }
    // числа (перенесены из BOOL: раньше "0" тут падал как не-bool — регресс-фикс)
    expect(validateOverride("rules.gk_backpass", "1").ok).toBe(true);
    expect(validateOverride("rules.gk_backpass", "0").ok).toBe(true);
    expect(validateOverride("rules.gk_backpass", "3").ok).toBe(false); // range [0,1]
    expect(validateOverride("rules.accumulated_fouls", "5").ok).toBe(true);
    expect(validateOverride("rules.accumulated_fouls", "99").ok).toBe(false); // range [0,10]
    // enum из rule_set_presets
    expect(validateOverride("rules.board_over_top", "roll_in_opponent").ok).toBe(true);
    expect(validateOverride("rules.board_over_top", "nope").ok).toBe(false);
  });
});
