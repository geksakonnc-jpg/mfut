// tests/m12.contractV2.test.ts — M12-шаг6: контракт v2 (санкция владельца 24.12 «делать сейчас»).
// События мутаций в MatchEvent: mutation_applied (тик активации) / mutation_expired (тик tickEnd).
// Публикация — только в events[] шага: stateFingerprint/replay не меняются (события — выходной поток).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { MatchSim, createMatchState } from "../core/sim/MatchSim";
import type { MatchEvent } from "../shared/contracts";
import { ALL_MATCH_EVENT_TYPES, EVENT_CATEGORY } from "../stats/MatchEventStats";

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
  "mutations.json",
  "manifest.json",
];
function loadBundle(): ConfigBundle {
  const b: ConfigBundle = {};
  for (const name of FILES) b[name] = JSON.parse(readFileSync(join(CFG_DIR, name), "utf8")) as unknown;
  return b;
}
const cfg: ImmutableConfig = parseConfigBundle(loadBundle()).cfg;

type MutationEvent = Extract<MatchEvent, { type: "mutation_applied" | "mutation_expired" }>;

/** Полный матч seed77 (golden M12) → все mutation-события всех тиков. */
function runMutations(): { mutEvents: MutationEvent[]; steps: number } {
  const opts = { seed: 77, halfTimeTicks: 3600, halfTimeBreakTicks: 2, mutations: true };
  const sim = new MatchSim(cfg, opts);
  let state = createMatchState(cfg, opts);
  const mutEvents: MutationEvent[] = [];
  let steps = 0;
  for (let t = 0; t < 8000; t++) {
    const r = sim.stepBot(state);
    state = r.state;
    steps += 1;
    for (let i = 0; i < r.events.size(); i++) {
      const ev = r.events[i];
      if (ev.type === "mutation_applied" || ev.type === "mutation_expired") {
        mutEvents.push(ev as MutationEvent);
      }
    }
    if (state.phase === "full_time") break;
  }
  expect(steps).toBeGreaterThan(4000);
  return { mutEvents, steps };
}

describe("M12-шаг6: контракт v2 — события мутаций в MatchEvent", () => {
  it("таксономия: +mutation_applied/мutation_expired в union, EVENT_CATEGORY и ALL (полнота typecheck)", () => {
    expect(ALL_MATCH_EVENT_TYPES.length).toBe(27);
    expect(Object.keys(EVENT_CATEGORY).length).toBe(ALL_MATCH_EVENT_TYPES.length);
    expect(EVENT_CATEGORY["mutation_applied"]).toBe("misc");
    expect(EVENT_CATEGORY["mutation_expired"]).toBe("misc");
    expect(ALL_MATCH_EVENT_TYPES.indexOf("mutation_applied")).toBeGreaterThanOrEqual(0);
    expect(ALL_MATCH_EVENT_TYPES.indexOf("mutation_expired")).toBeGreaterThanOrEqual(0);
  });

  it("публикация: applied на tickStart, expired на tickEnd; data согласована; глобальная без teamId", () => {
    const { mutEvents } = runMutations();
    const applied = mutEvents.filter((e) => e.type === "mutation_applied");
    const expired = mutEvents.filter((e) => e.type === "mutation_expired");
    // golden seed77: ровно одна активация big_ball (4093..4693), матч её доигрывает
    expect(applied.size()).toBe(1);
    expect(expired.size()).toBe(1);
    const a = applied[0];
    const x = expired[0];
    expect(a.data.mutationId).toBe("big_ball");
    expect(a.tick).toBe(a.data.tickStart);
    expect(a.tick).toBe(4093);
    expect(x.tick).toBe(x.data.tickEnd);
    expect(x.tick).toBe(4693);
    // global-мутация (team_scope=global) — teamId в событии отсутствует
    expect("teamId" in a).toBe(false);
    // data applied == data expired (одна и та же активация)
    expect(JSON.stringify(x.data)).toBe(JSON.stringify(a.data));
  }, 30000);

  it("детерминизм + выключенный флаг: два прогона побитово равны, mutations:false → нет событий", () => {
    const on1 = runMutations();
    const on2 = runMutations();
    expect(JSON.stringify(on2.mutEvents)).toBe(JSON.stringify(on1.mutEvents));
    // флаг off: scheduler не создаётся → mutation-событий нет
    const opts = { seed: 77, halfTimeTicks: 3600, halfTimeBreakTicks: 2, mutations: false };
    const sim = new MatchSim(cfg, opts);
    let state = createMatchState(cfg, opts);
    let found = 0;
    for (let t = 0; t < 8000; t++) {
      const r = sim.stepBot(state);
      state = r.state;
      for (let i = 0; i < r.events.size(); i++) {
        const ev = r.events[i];
        if (ev.type === "mutation_applied" || ev.type === "mutation_expired") found += 1;
      }
      if (state.phase === "full_time") break;
    }
    expect(found).toBe(0);
    expect(JSON.stringify(state.mutations)).toBe("[]");
  }, 30000);
});
