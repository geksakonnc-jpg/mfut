// tests/matchEventStats.test.ts — M09-остаток (P0): event bus + таксономия (КБ 2.24, Opta/Wyscout).
// Полнота категорий, агрегация byType/byCategory/byTeam/goals, bus (копия/reset),
// интеграция: полный Bot vs Bot-матч + частотный sanity-gate A5 (shots < passes).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { MatchSim, createMatchState } from "../core/sim/MatchSim";
import {
  ALL_MATCH_EVENT_TYPES,
  EVENT_CATEGORIES,
  EVENT_CATEGORY,
  createMatchEventBus,
  createMatchEventStats,
  summarizeMatchEvents,
} from "../stats/MatchEventStats";
import type { MatchEvent } from "../shared/contracts";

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
  "schema_meta.json",
  "manifest.json",
];
function loadBundle(): ConfigBundle {
  const b: ConfigBundle = {};
  for (const name of FILES) b[name] = JSON.parse(readFileSync(join(CFG_DIR, name), "utf8")) as unknown;
  return b;
}
const cfg: ImmutableConfig = parseConfigBundle(loadBundle()).cfg;

const BASE = { tick: 0, pos: { x: 0, y: 0, z: 0 } };

describe("stats/MatchEventStats — M09 event bus + таксономия (КБ 2.24)", () => {
  it("таксономия полна:25 типов union ↔ EVENT_CATEGORY,9 категорий", () => {
    expect(ALL_MATCH_EVENT_TYPES.length).toBe(27); // +mutation_applied/мutation_expired (M12-контракт v2)
    expect(EVENT_CATEGORIES.length).toBe(9);
    expect(Object.keys(EVENT_CATEGORY).length).toBe(ALL_MATCH_EVENT_TYPES.length);
    for (const t of ALL_MATCH_EVENT_TYPES) {
      expect(EVENT_CATEGORY[t]).toBeDefined();
      expect(EVENT_CATEGORIES.indexOf(EVENT_CATEGORY[t])).toBeGreaterThanOrEqual(0);
    }
    // канон-типы из Opta/Wyscout покрыты (A1)
    const canon: MatchEvent["type"][] = ["pass", "shot", "tackle", "foul", "offside", "goal", "gk_save", "set_piece"];
    for (const t of canon) expect(EVENT_CATEGORY[t]).toBeDefined();
  });

  it("агрегация синтетических событий: byType/byCategory/byTeam/goals", () => {
    const events: MatchEvent[] = [
      { ...BASE, type: "pass", teamId: 0 },
      { ...BASE, type: "pass", teamId: 0 },
      { ...BASE, type: "shot", teamId: 0 },
      { ...BASE, type: "tackle", teamId: 1, data: { tacklerId: 5, clean: true } },
      { ...BASE, type: "foul", teamId: 1 },
      { ...BASE, type: "goal", data: { teamId: 0, shotSpeed: 25.4, scorerId: 3 } },
      { ...BASE, type: "half_time" }, // без teamId → только глобально
    ];
    const s = summarizeMatchEvents(events);
    expect(s.total).toBe(7);
    expect(s.byType.pass).toBe(2);
    expect(s.byType.goal).toBe(1);
    expect(s.byCategory.possession).toBe(2);
    expect(s.byCategory.shot).toBe(2); // shot + goal
    expect(s.byCategory.duel).toBe(1);
    expect(s.byCategory.discipline).toBe(1);
    expect(s.byCategory.period).toBe(1);
    expect(s.goals).toEqual([1, 0]);
    expect(s.byTeam[0].byType.pass).toBe(2);
    expect(s.byTeam[0].byCategory.shot).toBe(2);
    expect(s.byTeam[1].byCategory.duel).toBe(1);
    expect(s.byTeam[0].byType.half_time).toBe(0); // неаргументированное — не в команде
    expect(s.byTeam[1].byType.goal).toBe(0);
  });

  it("bus: ingest → snapshot (копия) → reset", () => {
    const bus = createMatchEventBus();
    bus.ingest([{ ...BASE, type: "pass", teamId: 0 }]);
    bus.ingest([{ ...BASE, type: "shot", teamId: 1 }]);
    const snap = bus.snapshot();
    expect(snap.total).toBe(2);
    expect(snap.byType.pass).toBe(1);
    expect(snap.byType.shot).toBe(1);
    snap.byType.pass = 99; // мутация копии не задевает шину
    expect(bus.snapshot().byType.pass).toBe(1);
    bus.reset();
    expect(bus.snapshot().total).toBe(0);
    expect(createMatchEventStats().total).toBe(0);
  });

  it("интеграция: полный матч Bot vs Bot → шина согласована + частотный sanity-gate (A5)", () => {
    // Реальная длина тайма (3600 тиков ≈60 с игрового времени) — короткие40-тиковые
    // таймы не доходят до in_play (только kickoff/half_time/full_time).
    const opts = { seed: 77, halfTimeTicks: 3600, halfTimeBreakTicks: 2 };
    const sim = new MatchSim(cfg, opts);
    let state = createMatchState(cfg, opts);
    const bus = createMatchEventBus();
    let steps = 0;
    let done = false;
    for (let t = 0; t < 8000; t++) {
      const r = sim.stepBot(state);
      bus.ingest(r.events);
      steps += 1;
      state = r.state;
      if (state.phase === "full_time") {
        done = true;
        break;
      }
    }
    expect(done).toBe(true);
    const s = bus.snapshot();
    expect(steps).toBeGreaterThanOrEqual(1000); // матч доигран в реальной длине
    expect(s.total).toBeGreaterThanOrEqual(3); // kickoff + half_time + full_time минимум
    // A5 (частоты Wyscout, порядок): shots < passes (на полном матчевом профиле)
    expect(s.byType.pass).toBeGreaterThan(0);
    expect(s.byType.shot).toBeGreaterThan(0);
    expect(s.byType.shot).toBeLessThan(s.byType.pass);
    expect(s.byCategory.duel).toBeGreaterThanOrEqual(0);
    expect(s.goals[0] + s.goals[1]).toBe(s.byType.goal);
    expect(s.goals[0] + s.goals[1]).toBeGreaterThan(0); // профиль: голы есть (3,1)
    // сумма категорий = total
    let catSum = 0;
    for (const c of EVENT_CATEGORIES) catSum += s.byCategory[c];
    expect(catSum).toBe(s.total);
    // детерминизм: тот же матч → битово тот же снимок
    const sim2 = new MatchSim(cfg, opts);
    let state2 = createMatchState(cfg, opts);
    const bus2 = createMatchEventBus();
    for (let t = 0; t < 8000; t++) {
      const r = sim2.stepBot(state2);
      bus2.ingest(r.events);
      state2 = r.state;
      if (state2.phase === "full_time") break;
    }
    expect(JSON.stringify(bus2.snapshot())).toBe(JSON.stringify(s));
  }, 30000); // CPU-конкурентность: полный матч ~6 с реального времени (прецедент ai.counterPress)
});
