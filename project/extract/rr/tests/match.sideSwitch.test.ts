// tests/match.sideSwitch.test.ts — M09 #15 (RULES_AUDIT «смена сторон», решение владельца 21.12
// «ДА: flip attackDir + зеркальное переформирование — фундамент»).
// #16 (кикофф 2-го тайма «не начинавшая») покрыт в restart.rules.test.ts — здесь не дублируем.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { MatchSim, createMatchState, findPlayerById, hashMatchState } from "../core/sim/MatchSim";
import type { MatchOptions, MatchState } from "../core/sim/MatchSim";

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

function gk0X(s: MatchState): number {
  const gk = findPlayerById(s.players, 1); // team0, slot0 = GK
  expect(gk).toBeDefined();
  return gk!.pos.x;
}

/** Гоняет до границы таймов: half===2 && phase==="kickoff" (после applyRestart-зеркала). */
function toHalf2(sim: MatchSim, s: MatchState, limit = 3000): MatchState {
  for (let t = 0; t < limit && !(s.half === 2 && s.phase === "kickoff"); t++) {
    s = sim.stepBot(s).state;
  }
  expect(s.half).toBe(2);
  expect(s.phase).toBe("kickoff");
  return s;
}

describe("M09 #15: смена сторон (flip attackDir + зеркальное переформирование)", () => {
  it("3v3 (anchors-ветка): GK team0 зеркалится на +x во 2-м тайме, ровно одно зеркало", () => {
    const opts: MatchOptions = { seed: 42, halfTimeTicks: 40, halfTimeBreakTicks: 1 };
    const sim = new MatchSim(cfg, opts);
    const s0 = createMatchState(cfg, opts);
    const before = gk0X(s0);
    expect(before).toBeLessThan(0); // 1-й тайм: attackDir[0]=+1, свои ворота слева (anchors x<0)
    const s2 = toHalf2(sim, s0);
    const after = gk0X(s2);
    expect(after).toBeCloseTo(-before, 6); // зеркало позиции (mirror = -1)
    expect(after).toBeGreaterThan(0);
  });

  it("5v5 (uv-ветка формации, anchors не покрывают total=5): зеркало z-стабильно, x инвертирован", () => {
    const opts: MatchOptions = { seed: 7, halfTimeTicks: 40, halfTimeBreakTicks: 1, formatId: "5v5" };
    const sim = new MatchSim(cfg, opts);
    const s0 = createMatchState(cfg, opts);
    const gk0 = findPlayerById(s0.players, 1)!;
    const beforeX = gk0.pos.x;
    const beforeZ = gk0.pos.z;
    expect(beforeX).toBeLessThan(0);
    const s2 = toHalf2(sim, s0);
    const gk2 = findPlayerById(s2.players, 1)!;
    expect(gk2.pos.x).toBeCloseTo(-beforeX, 6);
    expect(gk2.pos.z).toBeCloseTo(beforeZ, 6); // смена сторон — зеркало по X, Z не трогаем
  });

  it("боты видят flip: после 2-го тайма GK остаётся у СВОИХ (+x) ворот, а не бежит к -x", () => {
    const opts: MatchOptions = { seed: 42, halfTimeTicks: 600, halfTimeBreakTicks: 1 };
    const sim = new MatchSim(cfg, opts);
    let s = createMatchState(cfg, opts);
    expect(gk0X(s)).toBeLessThan(0); // 1-й тайм: у левых
    s = toHalf2(sim, s);
    expect(gk0X(s)).toBeGreaterThan(0);
    //300 тиков in_play 2-го тайма: если botTick читает attackDir без flip (ownGoalX=-x),
    // GK уйдёт к левым воротам → x<0. С flip — держит +x (свои ворота во 2-м тайме).
    for (let t = 0; t < 300 && s.phase !== "full_time"; t++) {
      s = sim.stepBot(s).state;
    }
    expect(s.half).toBe(2);
    expect(gk0X(s)).toBeGreaterThan(0);
  });

  it("детерминизм: два прогона до границы таймов дают одинаковый hash (flip не ломает replay)", () => {
    const run = (): string => {
      const opts: MatchOptions = { seed: 42, halfTimeTicks: 40, halfTimeBreakTicks: 1 };
      const sim = new MatchSim(cfg, opts);
      const s = toHalf2(sim, createMatchState(cfg, opts));
      return hashMatchState(s);
    };
    expect(run()).toBe(run());
  });
});
