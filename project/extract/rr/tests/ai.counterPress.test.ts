// tests/ai.counterPress.test.ts — AI-07-шаг2 (TACTICS §12): контрпрессинг-механика:
// фазы W1–W4 (counterPressPhase), cover-shadow геометрия §12.3, детект ball_lost → lostTick
// в MatchSim, учёт lostTick в stateFingerprint, живучесть окна в бот-матче.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle, validateConfig } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import {
  spatialTriggerAvailable, computeCoverShadow, counterPressPhase, isCovered } from "../core/ai/AiSystem";
import { ALL_PRESS_TRIGGERS } from "../core/ai/styleSelector";
import { MatchSim, createMatchState, hashMatchState } from "../core/sim/MatchSim";

const CFG_DIR = join(process.cwd(), "config");
const FILES = [
  "Controls.json",
  "physics.json",
  "surfaces.json",
  "player.json",
  "match.json",
  "weather.json",
  "stadiums.json",
  "feature_flags.json",
  "gameplay.json",
  "mutations.json",
  "ball_registry.json",
  "schema_meta.json",
  "manifest.json",
];
function loadCfg(): ImmutableConfig {
  const b: ConfigBundle = {};
  for (const n of FILES) b[n] = JSON.parse(readFileSync(join(CFG_DIR, n), "utf8")) as unknown;
  const parsed = parseConfigBundle(b);
  expect(validateConfig(parsed.cfg)).toEqual([]);
  return parsed.cfg;
}
const cfg = loadCfg();

describe("AI-07-шаг2: контрпрессинг (§12)", () => {
  it("(1) counterPressPhase: окна W1–W4 по возрасту, выкл при age<0 / age>=ticks / ticks<=0", () => {
    // Нет потери или окно вышло.
    expect(counterPressPhase(-1, 360)).toBe(0);
    expect(counterPressPhase(360, 360)).toBe(0);
    expect(counterPressPhase(500, 360)).toBe(0);
    // Стиль без контрпрессинга (catenaccio/counter/park_the_bus: counterPressTicks=0).
    expect(counterPressPhase(10, 0)).toBe(0);
    expect(counterPressPhase(100, 50)).toBe(0); // окно короче возраста
    // Границы фаз (§12.1): W1 [0,60), W2 [60,180), W3 [120,240), W4 [240,360).
    expect(counterPressPhase(0, 360)).toBe(1);
    expect(counterPressPhase(59, 360)).toBe(1);
    expect(counterPressPhase(60, 360)).toBe(2);
    expect(counterPressPhase(179, 360)).toBe(2);
    expect(counterPressPhase(180, 360)).toBe(3);
    expect(counterPressPhase(239, 360)).toBe(3);
    expect(counterPressPhase(240, 360)).toBe(4);
    expect(counterPressPhase(359, 360)).toBe(4);
    // Окно стиля короче360 (tiki_taka240): W4 [240, ticks) пуста при ticks=240.
    expect(counterPressPhase(239, 240)).toBe(3);
    expect(counterPressPhase(240, 240)).toBe(0);
  });

  it("(2) computeCoverShadow/isCovered (§12.3): точка на линии ball→target в radius от target", () => {
    const ball = { x: 0, z: 0 };
    const target = { x: 10, z: 0 };
    const shadow = computeCoverShadow(ball, target, 1.5);
    expect(shadow.x).toBeCloseTo(8.5, 6);
    expect(shadow.z).toBeCloseTo(0, 6);
    // Точка именно на линии ball→target (между ними).
    expect(shadow.x).toBeGreaterThanOrEqual(Math.min(ball.x, target.x));
    expect(shadow.x).toBeLessThanOrEqual(Math.max(ball.x, target.x));
    // isCovered: радиус1.5 от shadow-точки.
    expect(isCovered({ x: 8.7, z: 0.5 }, shadow, 1.5)).toBe(true);
    expect(isCovered({ x: 5, z: 5 }, shadow, 1.5)).toBe(false);
    // Вырожденный случай: target ≈ ball — возвращаем target.
    const deg = computeCoverShadow({ x: 3, z: 3 }, { x: 3, z: 3 }, 1.5);
    expect(deg.x).toBe(3);
    expect(deg.z).toBe(3);
    // Радиус больше дистанции — не выходим за мяч.
    const clampCase = computeCoverShadow({ x: 1, z: 0 }, { x: 0, z: 0 }, 5);
    expect(clampCase.x).toBeCloseTo(1, 6);
  });

  it("(3) stateFingerprint учитывает lostTick: смена тика потери меняет хэш", () => {
    const state = createMatchState(cfg, { seed: 77 });
    const h0 = hashMatchState(state);
    state.lostTick[0] = 123;
    const h1 = hashMatchState(state);
    expect(h1).not.toBe(h0);
    state.lostTick[1] = 456;
    expect(hashMatchState(state)).not.toBe(h1);
    state.lostTick[0] = -1;
    state.lostTick[1] = -1;
    expect(hashMatchState(state)).toBe(h0);
  });

  it("(4) детект ball_lost в step: бот-матч фиксирует потери в lostTick (детерминированно, переживает шаги)", () => {
    const opts = { seed: 77, halfTimeTicks: 3600, halfTimeBreakTicks: 2 };
    const run = (): [number, number] => {
      const sim = new MatchSim(cfg, opts);
      let state = createMatchState(cfg, opts);
      for (let t = 0; t < 8000; t++) {
        const r = sim.stepBot(state);
        state = r.state;
        if (state.phase === "full_time") break;
      }
      // Потери в бот-матче неизбежны (отборы/выбитые) и записаны хотя бы для одной команды.
      expect(state.lostTick[0] !== -1 || state.lostTick[1] !== -1).toBe(true);
      // Окно переживает шаги (cloneState копирует lostTick, не ссылкой): повтор идентичен.
      return [state.lostTick[0], state.lostTick[1]];
    };
    const a = run();
    const b = run();
    expect(a).toEqual(b); // детерминизм от seed
  }, 30000); // два бот-матча ~4 с в простое; под нагрузкой — запас

  it("(5) окно живёт в бот-матче с заданным lostTick: матч доигрывается, состояние валидно", () => {
    const opts = { seed: 2026, halfTimeTicks: 3600, halfTimeBreakTicks: 2, aiStyles: ["tiki_taka", "high_press"] as ["tiki_taka", "high_press"] };
    const sim = new MatchSim(cfg, opts);
    let state = createMatchState(cfg, opts);
    // Симулируем свежую потерю для команды1 — high_press (counterPressTicks=360) в W1.
    state.lostTick[1] = state.tick;
    let steps = 0;
    for (let t = 0; t < 8000; t++) {
      const r = sim.stepBot(state);
      state = r.state;
      steps += 1;
      if (state.phase === "full_time") break;
    }
    expect(steps).toBeGreaterThan(4000);
    expect(Number.isFinite(state.ball.pos.x)).toBe(true);
    expect(state.lostTick[1]).toBeGreaterThanOrEqual(0);
  });

  it("(6) T-COACH1-шаг2: stateFingerprint учитывает transitionPassCount (Эррера «≤3 паса»)", () => {
    const state = createMatchState(cfg, { seed: 77 });
    const h0 = hashMatchState(state);
    state.transitionPassCount[0] = 3;
    const h1 = hashMatchState(state);
    expect(h1).not.toBe(h0);
    state.transitionPassCount[1] = 1;
    expect(hashMatchState(state)).not.toBe(h1);
    state.transitionPassCount[0] = 0;
    state.transitionPassCount[1] = 0;
    expect(hashMatchState(state)).toBe(h0);
  });

  it("(7) transitionPassCount в бот-матче: сброс в тик потери, рост от пасов, детерминизм", () => {
    const run = (): { maxTp: number; resetViolations: number; finalTp: number } => {
      const opts = { seed: 77, halfTimeTicks: 3600, halfTimeBreakTicks: 2 };
      const sim = new MatchSim(cfg, opts);
      let state = createMatchState(cfg, opts);
      let maxTp = 0;
      let resetViolations = 0;
      let steps = 0;
      while (state.phase !== "full_time" && steps < 8000) {
        const r = sim.stepBot(state);
        state = r.state;
        steps += 1;
        const lt = state.lostTick;
        const tp = state.transitionPassCount;
        for (let team = 0; team < 2; team++) {
          // Сброс счётчика — в тот же шаг записи lostTick (finish: потеря →0).
          if (lt !== undefined && lt[team] === state.tick && tp !== undefined && tp[team] !== 0) resetViolations += 1;
          if (tp !== undefined && tp[team] > maxTp) maxTp = tp[team];
        }
      }
      return { maxTp, resetViolations, finalTp: state.transitionPassCount !== undefined ? state.transitionPassCount[0] + state.transitionPassCount[1] : -1 };
    };
    const a = run();
    const b = run();
    expect(a.resetViolations).toBe(0); // сброс всегда в тик потери
    expect(a.maxTp).toBeGreaterThan(0); // пасы реально копятся
    expect(a.maxTp).toBeLessThanOrEqual(200); // счётчик не разрастается (сбрасывается при потерях)
    expect(a).toEqual(b); // детерминизм
    expect(a.finalTp).toBeGreaterThanOrEqual(0);
  });

  it("(8) T-COACH1-шаг3а: пространственные триггеры — детект в бот-матче, fingerprint, реакция", () => {
    // Детект: в seed77-матче pressTriggerKind фиксируется (pass_back/поперёк/изоляция).
    const opts = { seed: 77, halfTimeTicks: 3600, halfTimeBreakTicks: 2 };
    const runTriggers = (): { hits: number; kinds: number[] } => {
      const sim = new MatchSim(cfg, opts);
      let state = createMatchState(cfg, opts);
      let hits = 0;
      const kinds: number[] = [];
      let steps = 0;
      while (state.phase !== "full_time" && steps < 8000) {
        const r = sim.stepBot(state);
        state = r.state;
        steps += 1;
        const ptt = state.pressTriggerTick;
        const ptk = state.pressTriggerKind;
        if (ptt !== undefined && ptk !== undefined) {
          for (let team = 0; team < 2; team++) {
            if (ptk[team] > 0 && ptt[team] === state.tick) {
              hits += 1;
              if (kinds.indexOf(ptk[team]) < 0) kinds.push(ptk[team]);
            }
          }
        }
      }
      return { hits, kinds };
    };
    const a = runTriggers();
    const b = runTriggers();
    expect(a.hits).toBeGreaterThan(0); // триггеры реально детектируются
    expect(a).toEqual(b); // детерминизм
    // fingerprint учитывает pressTriggerTick/Kind
    const state = createMatchState(cfg, { seed: 77 });
    const h0 = hashMatchState(state);
    state.pressTriggerTick[0] = 55;
    state.pressTriggerKind[0] = 1;
    expect(hashMatchState(state)).not.toBe(h0);
    state.pressTriggerTick[0] = -1;
    state.pressTriggerKind[0] = 0;
    expect(hashMatchState(state)).toBe(h0);
    // spatialTriggerAvailable: стиль (tiki: pass_back) × формат (изоляция не в3v3)
    const tiki = { pressTriggers: ["pass_back", "bad_touch"] as readonly string[] };
    const all = { pressTriggers: [...ALL_PRESS_TRIGGERS] }; // «все-триггерный» стиль (§12.7 all)
    expect(spatialTriggerAvailable(1, tiki, "3v3")).toBe(true); // pass_back везде
    expect(spatialTriggerAvailable(1, { pressTriggers: [] as readonly string[] }, "3v3")).toBe(false);
    expect(spatialTriggerAvailable(2, all, "3v3")).toBe(true); // square — все форматы [ДОПУЩЕНИЕ]
    expect(spatialTriggerAvailable(2, tiki, "3v3")).toBe(false); // не-все-стиль не ловит spatial
    expect(spatialTriggerAvailable(3, all, "3v3")).toBe(false); // ФБ нет в3v3
    expect(spatialTriggerAvailable(3, all, "5v5")).toBe(true);
    expect(spatialTriggerAvailable(3, all, "11v11")).toBe(true);
    expect(spatialTriggerAvailable(0, all, "3v3")).toBe(false); // нет триггера
    expect(spatialTriggerAvailable(1, tiki, "5v5")).toBe(true);
  });
});
