// tests/m12.eventSystem.test.ts — M12 EventSystem: Modifier Pipeline (KB 2.16 §4),
// расписание chaos-событий (антифрустрация/баланс/лимиты), детерминизм от match-seed,
// CI-мутации (golden «флаг → эффект детерминирован и воспроизводим в реплее» — plan_review B1-8).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle, validateConfig } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig, MutationsConfig } from "../core/config/types";
import { createModifierPipeline, createMutationScheduler } from "../core/events/EventSystem";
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
function load(): { cfg: ImmutableConfig; mut: MutationsConfig } {
  const b: ConfigBundle = {};
  for (const n of FILES) b[n] = JSON.parse(readFileSync(join(CFG_DIR, n), "utf8")) as unknown;
  const parsed = parseConfigBundle(b);
  const errs = validateConfig(parsed.cfg);
  expect(errs).toEqual([]);
  const mut = parsed.cfg.mutations;
  expect(mut).toBeDefined();
  return { cfg: parsed.cfg, mut: mut as MutationsConfig };
}
const { cfg, mut } = load();
const DT = cfg.physics.fixed_dt; // 1/60
const FULL_MATCH_TICKS = 21600; // дефолт: 2 × half_time_s=180

describe("M12 EventSystem — каталог, расписание, пайплайн", () => {
  it("config: каталог мутаций читается и валидируется (6 мутаций ×3 уровня, выключен по умолчанию)", () => {
    expect(mut.enabled).toBe(false); // MVP: флаг выключен, включается точечно
    expect(mut.mutations.size()).toBe(6);
    expect(mut.max_per_match).toBe(4);
    expect(mut.max_active).toBe(2);
    expect(mut.max_multiplier).toBe(2.0);
    expect(mut.anti_frustration.min_match_seconds).toBe(45);
    expect(mut.anti_frustration.max_last_seconds).toBe(30);
    for (let i = 0; i < mut.mutations.size(); i++) {
      const def = mut.mutations[i];
      expect(def.levels.size()).toBe(3);
      expect(def.id.size() > 0).toBe(true);
      expect(def.max_multiplier).toBeGreaterThanOrEqual(1);
      expect(def.effect_param.size() > 0).toBe(true);
    }
  });

  it("golden: расписание детерминировано от seed (seed=7 и seed=8 зафиксированы)", () => {
    const s7 = createMutationScheduler(mut, 7, DT, FULL_MATCH_TICKS);
    expect(JSON.stringify(s7.schedule())).toBe(
      JSON.stringify([{ mutationId: "power_shot", level: 3, teamId: 0, tickStart: 18253, tickEnd: 18853 }]),
    );
    // Двойной вызов → побитово то же расписание.
    const s7b = createMutationScheduler(mut, 7, DT, FULL_MATCH_TICKS);
    expect(JSON.stringify(s7b.schedule())).toBe(JSON.stringify(s7.schedule()));
    // Другой seed → другое расписание (и team-баланс: sticky_ball team0 → team1).
    const s8 = createMutationScheduler(mut, 8, DT, FULL_MATCH_TICKS);
    expect(JSON.stringify(s8.schedule())).toBe(
      JSON.stringify([
        { mutationId: "sticky_ball", level: 1, teamId: 0, tickStart: 15380, tickEnd: 15980 },
        { mutationId: "sticky_ball", level: 1, teamId: 1, tickStart: 18535, tickEnd: 19135 },
      ]),
    );
  });

  it("антифрустрация + лимиты: окно [45 с; конец − 30 с], пауза ≥20 с, ≤ max_per_match", () => {
    const s = createMutationScheduler(mut, 8, DT, FULL_MATCH_TICKS);
    const acts = s.schedule();
    expect(acts.size()).toBeGreaterThan(0);
    expect(acts.size()).toBeLessThanOrEqual(mut.max_per_match);
    const minStart = Math.round(mut.anti_frustration.min_match_seconds / DT);
    const windowEnd = FULL_MATCH_TICKS - Math.round(mut.anti_frustration.max_last_seconds / DT);
    const gap = Math.round(mut.min_gap_seconds / DT);
    let prevStart = -1;
    for (let i = 0; i < acts.size(); i++) {
      const a = acts[i];
      expect(a.tickStart).toBeGreaterThanOrEqual(minStart); // не в первые 45 с
      expect(a.tickStart).toBeLessThanOrEqual(windowEnd); // не в последние 30 с
      expect(a.tickEnd).toBeLessThanOrEqual(FULL_MATCH_TICKS);
      if (prevStart >= 0) expect(a.tickStart - prevStart).toBeGreaterThanOrEqual(gap);
      prevStart = a.tickStart;
      const def = mut.mutations.find((d) => d.id === a.mutationId);
      expect(def).toBeDefined();
      expect(a.level).toBeGreaterThanOrEqual(1);
      expect(a.level).toBeLessThanOrEqual((def as NonNullable<typeof def>).levels.size());
    }
    // Короткий матч: окно антифрустрации не помещается → расписание пусто.
    const short = createMutationScheduler(mut, 7, DT, 80);
    expect(short.schedule().size()).toBe(0);
  });

  it("Modifier Pipeline: лимит maxActive + клэмп hard-cap множителя (KB 2.16 §4)", () => {
    const pipe = createModifierPipeline(mut.max_active, mut.max_multiplier);
    const mk = (id: string, mult: number): { id: string; priority: number; maxMultiplier: number; effects: Record<string, number>; active: boolean } => ({
      id,
      priority: 10,
      maxMultiplier: 2.0,
      effects: { shot_power_mult: mult },
      active: true,
    });
    expect(pipe.add(mk("a", 1.5))).toBe(true);
    expect(pipe.add(mk("b", 1.2))).toBe(true);
    expect(pipe.add(mk("c", 1.1))).toBe(false); // max_active = 2
    expect(pipe.activeCount()).toBe(2);
    expect(pipe.remove("a")).toBe(true);
    expect(pipe.add(mk("c", 1.1))).toBe(true);
    // Клэмп: ×9 от мода не превышает maxMultiplier мода и глобальный cap.
    const out = pipe.publish("OnShot", { shot_power_mult: 9 });
    expect(out.shot_power_mult).toBeLessThanOrEqual(2.0);
    // Без модификаторов параметры не меняются.
    const pipe2 = createModifierPipeline(2, 2.0);
    const clean = pipe2.publish("OnPass", { pass_power_mult: 1.4 });
    expect(clean.pass_power_mult).toBe(1.4);
  });

  it("CI-мутации golden: флаг → эффект детерминирован и воспроизводим (seed=77, полный матч)", () => {
    const base = { seed: 77, halfTimeTicks: 3600, halfTimeBreakTicks: 2 };
    const run = (mutations: boolean): { hash: string; mutJson: string } => {
      const opts = { ...base, mutations };
      const sim = new MatchSim(cfg, opts);
      let state = createMatchState(cfg, opts);
      let steps = 0;
      for (let t = 0; t < 8000; t++) {
        const r = sim.stepBot(state);
        state = r.state;
        steps += 1;
        if (state.phase === "full_time") break;
      }
      expect(steps).toBeGreaterThan(4000); // матч доигран
      return { hash: hashMatchState(state), mutJson: JSON.stringify(state.mutations) };
    };
    const off = run(false);
    const on1 = run(true);
    const on2 = run(true);
    // (1) флаг выключен → нет мутаций; (2) включен → лог непуст;
    expect(off.mutJson).toBe("[]");
    const expectedOn = JSON.stringify([
      { mutationId: "big_ball", level: 1, teamId: undefined, tickStart: 4093, tickEnd: 4693 },
    ]);
    expect(on1.mutJson).toBe(expectedOn);
    // (3) детерминизм: два прогона с одинаковым seed → побитово одинаковые лог и хэш;
    expect(on2.mutJson).toBe(on1.mutJson);
    expect(on2.hash).toBe(on1.hash);
    // (4) эффект флага различим в state hash (мутации входят в fingerprint/replay).
    expect(on1.hash).not.toBe(off.hash);
    // (5) антифрустрация и на реальном матчевом прогоне.
    const acts = JSON.parse(on1.mutJson) as Array<{ tickStart: number; tickEnd: number }>;
    expect(acts.size()).toBeGreaterThan(0);
    for (let i = 0; i < acts.size(); i++) {
      expect(acts[i].tickStart).toBeGreaterThanOrEqual(45 / DT);
      expect(acts[i].tickStart).toBeLessThanOrEqual(7200 - 30 / DT);
    }
  }, 20000); // M12-шаг2:3 полных матча; под параллельной ворк-нагрузкой5с мало
});
