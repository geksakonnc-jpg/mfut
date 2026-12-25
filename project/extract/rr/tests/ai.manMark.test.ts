// tests/ai.manMark.test.ts — T-COACH1-шаг3в-б б2: ман-опека (2.25.16/17/23, plan:338).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle, validateConfig } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import {
  COACH_PRESETS,
  COACH_PRESET_IDS,
  STYLE_TABLE_FALLBACK,
  coachPresetApply,
} from "../core/ai/styleSelector";
import { computeManMarks } from "../core/ai/AiSystem";
import { MatchSim, createMatchState, hashMatchState } from "../core/sim/MatchSim";

const CFG_DIR = join(process.cwd(), "config");
const FILES = [
  "Controls.json", "physics.json", "surfaces.json", "player.json", "match.json",
  "weather.json", "stadiums.json", "feature_flags.json", "gameplay.json",
  "mutations.json", "ball_registry.json", "schema_meta.json", "manifest.json",
];
function loadCfg(): ImmutableConfig {
  const b: ConfigBundle = {};
  for (const n of FILES) b[n] = JSON.parse(readFileSync(join(CFG_DIR, n), "utf8")) as unknown;
  const parsed = parseConfigBundle(b);
  expect(validateConfig(parsed.cfg)).toEqual([]);
  return parsed.cfg;
}
const cfg = loadCfg();

const base = {
  ...STYLE_TABLE_FALLBACK.tiki_taka,
  decisionTicks: 8,
  tackleChance: 0.4,
  errorMult: 1,
  useFinesse: true,
  difficulty: "normal" as const,
};

interface FakeP { id: number; teamId: number; role: string; pos: { x: number; z: number } }
function fakePlayers(): FakeP[] {
  return [
    { id: 1, teamId: 0, role: "GK", pos: { x: -28, z: 0 } },
    { id: 2, teamId: 0, role: "DEF", pos: { x: -15, z: -6 } },
    { id: 3, teamId: 0, role: "DEF", pos: { x: -15, z: 6 } },
    { id: 4, teamId: 0, role: "MID", pos: { x: -5, z: 0 } },
    { id: 5, teamId: 0, role: "FWD", pos: { x: 5, z: 0 } },
    { id: 101, teamId: 1, role: "GK", pos: { x: 28, z: 0 } },
    { id: 102, teamId: 1, role: "DEF", pos: { x: 15, z: -6 } },
    { id: 103, teamId: 1, role: "DEF", pos: { x: 15, z: 6 } },
    { id: 104, teamId: 1, role: "MID", pos: { x: 5, z: 0 } },
    { id: 105, teamId: 1, role: "FWD", pos: { x: -5, z: 0 } },
  ];
}

describe("T-COACH1-шаг3в-б б2: ман-опека", () => {
  it("(1) пресеты ×15: gasperrini/bielsa manMarking, spare у бьелсы, Энрике pending снят", () => {
    expect(COACH_PRESET_IDS.size()).toBe(15);
    expect(COACH_PRESETS.gasperrini.manMarking).toBe(true);
    expect(COACH_PRESETS.gasperrini.spareCenterBack).toBeUndefined();
    expect(COACH_PRESETS.bielsa.manMarking).toBe(true);
    expect(COACH_PRESETS.bielsa.spareCenterBack).toBe(true);
    // Энрике: «ман-на-90» → manMarking ✓, маркер pending снят
    expect(COACH_PRESETS.overload_isolator.manMarking).toBe(true);
    expect(COACH_PRESETS.overload_isolator.pendingMechanics).toBeUndefined();
    // морфинг-пресет без man-mark и наоборот
    expect(COACH_PRESETS.morph_master.manMarking).toBeUndefined();
    expect(COACH_PRESETS.provoker.manMarking).toBeUndefined();
    // пресет-применение
    const p = coachPresetApply(base, COACH_PRESETS.bielsa);
    expect(p.manMarking).toBe(true);
    expect(p.spareCenterBack).toBe(true);
    expect(p.pressAggression).toBeCloseTo(base.pressAggression + 0.05, 6);
  });

  it("(2) computeManMarks: раскладка DEF/MID → non-GK, без дублей, tie→id, детерминизм", () => {
    const players = fakePlayers();
    const prof0 = coachPresetApply(base, COACH_PRESETS.gasperrini); // team0 manMarking
    const prof1 = { ...base }; // team1 без
    const marks = computeManMarks(players, [prof0, prof1]);
    // маркеры team0: DEF id2,id3 + MID id4 →3 записи (GK/FWD не маркеры)
    expect(marks.size()).toBe(3);
    for (const m of marks) {
      expect([2, 3, 4].indexOf(m.markerId)).toBeGreaterThanOrEqual(0);
      expect([102, 103, 104, 105].indexOf(m.oppId)).toBeGreaterThanOrEqual(0); // non-GK team1
    }
    // без дублей опекаемых
    const seen: Record<number, boolean> = {};
    for (const m of marks) {
      expect(seen[m.oppId]).toBeFalsy();
      seen[m.oppId] = true;
    }
    // детерминизм
    const marks2 = computeManMarks(players, [prof0, prof1]);
    expect(JSON.stringify(marks)).toBe(JSON.stringify(marks2));
    // расстояния: greedy ближайший — id2(-15,-6) ближе к102(15,-6)? нет — по X: все опекаемые...
    // якорь: у каждого маркера цель опекаемый, а не undefined
    for (const m of marks) expect(typeof m.targetX).toBe("number");
  });

  it("(3) spare_cb: DEF max id team вне опеки; без manMarking → пусто", () => {
    const players = fakePlayers();
    const prof0 = coachPresetApply(base, COACH_PRESETS.bielsa); // spare=true
    const marks = computeManMarks(players, [prof0, { ...base }]);
    // DEF id3 (max) свободен → маркеры только id2 (DEF) и id4 (MID) =2
    expect(marks.size()).toBe(2);
    for (const m of marks) expect(m.markerId === 3).toBe(false);
    // оба профиля без man-marking → пусто
    expect(computeManMarks(players, [{ ...base }, { ...base }]).size()).toBe(0);
  });

  it("(4) botTick-интеграция: man-mark меняет поведение; повтор детерминирован", () => {
    const run = (aiCoaches?: [string, string]): { hash: string; steps: number } => {
      const opts = { seed: 77, halfTimeTicks: 1800, halfTimeBreakTicks: 2, aiCoaches };
      const sim = new MatchSim(cfg, opts);
      let state = createMatchState(cfg, opts);
      let steps = 0;
      while (state.phase !== "full_time" && steps < 4000) {
        state = sim.stepBot(state).state;
        steps += 1;
      }
      return { hash: hashMatchState(state), steps };
    };
    const manA = run(["gasperrini", "gasperrini"]);
    const manB = run(["gasperrini", "gasperrini"]);
    const plain = run(undefined);
    expect(manA.steps).toBeGreaterThan(0);
    expect(manA.hash).toBe(manB.hash); // детерминизм
    expect(manA.hash).not.toBe(plain.hash); // ман-опека влияет
  });
});
