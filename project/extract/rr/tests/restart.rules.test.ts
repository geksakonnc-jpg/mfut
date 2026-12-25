// tests/restart.rules.test.ts — R3.1–R3.6 (RULES_AUDIT): единый механизм рестартов.
// Атрибуция по lastTouchTeamId, held-старт, retreat-дистанция, taker (GK), кикофф 2-го тайма «не начинавшая».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { MatchSim, createMatchState, toMatchSnapshot } from "../core/sim/MatchSim";
import type { MatchState } from "../core/sim/MatchSim";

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

function fresh(seed = 1, formatId?: string): { sim: MatchSim; state: MatchState } {
  const opts = { seed, halfTimeTicks: 600, halfTimeBreakTicks: 1, ...(formatId !== undefined ? { formatId } : {}) };
  const sim = new MatchSim(cfg, opts);
  return { sim, state: createMatchState(cfg, opts) };
}

/** Первый тик: kickoff → in_play (без движения), затем подстановка мяча. */
function toInPlay(sim: MatchSim, state: MatchState): MatchState {
  return sim.stepBot(state).state;
}

function dist2D(a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

describe("R3: единый механизм рестартов", () => {
  it("после гола — кикофф пропустившей, held-старт тейкера, restartKind в снапшоте", () => {
    const { sim, state } = fresh();
    let s = toInPlay(sim, state);
    const halfX = cfg.match.formats["3v3"].field[0] / 2;
    // Гол в ворота team1 (линия +X, защищает team1) → забивает team0 → пропускает team1.
    s.ball.pos = { x: halfX + 1, y: 0.1, z: 0 };
    const r = sim.step(s, []);
    expect(r.state.phase).toBe("kickoff");
    expect(r.state.restart.kind).toBe("kickoff");
    expect(r.state.restart.team).toBe(1);
    expect(r.snapshot.restartKind).toBe("kickoff");
    expect(r.snapshot.restartTeam).toBe(1);
    expect(r.state.ball.state).toBe("held");
    expect(r.state.ball.ownerId).toBe(r.state.restart.takerId);
    expect(r.state.ball.ownerId).not.toBeUndefined();
  });

  it("retreat: соперники вводящей команды ≥ dist_m от точки ввода", () => {
    const { sim, state } = fresh();
    let s = toInPlay(sim, state);
    const halfX = cfg.match.formats["3v3"].field[0] / 2;
    s.ball.pos = { x: halfX + 1, y: 0.1, z: 0 };
    const r = sim.step(s, []);
    const restartTeam = r.state.restart.team;
    const distM = cfg.match.restart.dist_m["3"]; //3v3 → 3.0
    for (let i = 0; i < r.state.players.size(); i++) {
      const p = r.state.players[i];
      if (p.teamId === restartTeam) continue;
      expect(dist2D(p.pos, r.state.restart.pos)).toBeGreaterThanOrEqual(distM - 1e-6);
    }
  });

  it("угол (11v11): оборона последняя касалась → угловой атакующей, позиция в углу", () => {
    const { sim, state } = fresh(1, "11v11");
    let s = toInPlay(sim, state);
    const f = cfg.match.formats["11v11"];
    const halfX = f.field[0] / 2;
    const halfZ = f.field[1] / 2;
    // Аут за воротами team1 (линия +X): последнее касание — оборона team1 → угол team0.
    s.ball.pos = { x: halfX + 1, y: 0.1, z: halfZ / 2 };
    s.ball.lastTouchTeamId = 1;
    const r = sim.step(s, []);
    expect(r.state.restart.kind).toBe("corner");
    expect(r.state.restart.team).toBe(0);
    expect(r.state.restart.pos.x).toBeCloseTo(halfX, 6);
    expect(r.state.restart.pos.z).toBeCloseTo(halfZ, 6);
    expect(r.snapshot.restartKind).toBe("corner");
  });

  it("удар от ворот (11v11): атака последняя → GK тейкер обороны", () => {
    const { sim, state } = fresh(1, "11v11");
    let s = toInPlay(sim, state);
    const f = cfg.match.formats["11v11"];
    const halfX = f.field[0] / 2;
    const halfZ = f.field[1] / 2;
    // Последнее касание — атакующая team0 → удар от ворот team1.
    s.ball.pos = { x: halfX + 1, y: 0.1, z: halfZ / 2 };
    s.ball.lastTouchTeamId = 0;
    const r = sim.step(s, []);
    expect(r.state.restart.kind).toBe("goal_kick");
    expect(r.state.restart.team).toBe(1);
    let taker: { role: string; teamId: number } | undefined;
    for (let i = 0; i < r.state.players.size(); i++) {
      if (r.state.players[i].id === r.state.restart.takerId) taker = r.state.players[i];
    }
    expect(taker).toBeDefined();
    expect(taker?.role).toBe("GK");
    expect(taker?.teamId).toBe(1);
  });

  it("вбрасывание с боковой: команда, НЕ коснувшаяся последней", () => {
    const { sim, state } = fresh();
    let s = toInPlay(sim, state);
    const f = cfg.match.formats["3v3"];
    const halfZ = f.field[1] / 2;
    s.ball.pos = { x: 5, y: 0.1, z: halfZ + 1 };
    s.ball.lastTouchTeamId = 0;
    const r = sim.step(s, []);
    expect(r.state.restart.kind).toBe("throw_in");
    expect(r.state.restart.team).toBe(1);
    expect(r.state.restart.pos.z).toBeCloseTo(halfZ, 6);
    expect(r.state.restart.pos.x).toBeCloseTo(5, 6);
    // И наоборот: касание team1 → вбрасывание team0.
    const f2 = fresh();
    let s2 = toInPlay(f2.sim, f2.state);
    s2.ball.pos = { x: -5, y: 0.1, z: -halfZ - 1 };
    s2.ball.lastTouchTeamId = 1;
    const r2 = f2.sim.step(s2, []);
    expect(r2.state.restart.kind).toBe("throw_in");
    expect(r2.state.restart.team).toBe(0);
    expect(r2.state.restart.pos.z).toBeCloseTo(-halfZ, 6);
  });

  it("2-й тайм — кикофф НЕ начинавшей команды", () => {
    const opts = { seed: 42, halfTimeTicks: 40, halfTimeBreakTicks: 1 };
    const sim = new MatchSim(cfg, opts);
    let s = createMatchState(cfg, opts);
    const initial = s.restart.team;
    for (let t = 0; t < 2000 && !(s.half === 2 && s.phase === "kickoff"); t++) {
      s = sim.stepBot(s).state;
    }
    expect(s.half).toBe(2);
    expect(s.phase).toBe("kickoff");
    expect(s.restart.kind).toBe("kickoff");
    expect(s.restart.team).toBe(1 - initial);
  });

  it("начальный кикофф — seed_alternating (пара сида) + restartKind в снапшоте", () => {
    const a = fresh(42);
    expect(a.state.restart.kind).toBe("kickoff");
    expect(a.state.restart.team).toBe(0); //42 % 2 = 0
    expect(toMatchSnapshot(a.state).restartKind).toBe("kickoff");
    expect(toMatchSnapshot(a.state).restartTeam).toBe(0);
    const b = fresh(7);
    expect(b.state.restart.team).toBe(1); //7 % 2 = 1
  });
});
