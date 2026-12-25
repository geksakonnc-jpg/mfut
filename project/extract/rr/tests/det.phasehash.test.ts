// tests/det.phasehash.test.ts — Волна4 DoD (A2 §3): state_hash = fnv1a(serialize(state)) на концах фаз.
// test-det: один матч/один seed → два прогона → все хэши фаз совпадают; другой seed → последовательность другая.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { MatchSim, createMatchState } from "../core/sim/MatchSim";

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

/** Полный авто-матч bot-vs-bot; возвращает хэши фаз в порядке переходов. */
function runPhaseHashes(seed: number): string[] {
  const opts = { seed, halfTimeTicks: 600, halfTimeBreakTicks: 1 };
  const sim = new MatchSim(cfg, opts);
  let state = createMatchState(cfg, opts);
  const hashes: string[] = [];
  for (let t = 0; t < 7200 && state.phase !== "full_time"; t++) {
    const r = sim.stepBot(state);
    state = r.state;
    if (r.phaseHash !== undefined) hashes.push(r.phaseHash);
  }
  return hashes;
}

describe("test-det: хэши фаз (A2 §3, Волна4)", () => {
  it("один seed → два прогона → все хэши фаз совпадают", () => {
    const a = runPhaseHashes(42);
    const b = runPhaseHashes(42);
    // Как минимум: kickoff→in_play, in_play→half_time, half_time→kickoff, …→full_time.
    expect(a.length).toBeGreaterThanOrEqual(4);
    expect(a).toEqual(b);
    for (const h of a) expect(h).not.toBe("");
  });

  it("другой seed → другая последовательность хэшей фаз", () => {
    const a = runPhaseHashes(42);
    const c = runPhaseHashes(7);
    expect(c.length).toBeGreaterThanOrEqual(4);
    expect(c).not.toEqual(a);
  });
});
