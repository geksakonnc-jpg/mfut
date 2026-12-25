// tests/fouls.rules.test.ts — R3.3 (RULES_AUDIT Этап2/K6): фол → свободный, накопление, стенка,
// gk_backpass, restart-таймаут→turnover, forbid_slide_tackles (ключи rule_set подключены).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { MatchSim, createMatchState, toMatchSnapshot } from "../core/sim/MatchSim";
import type { MatchPlayer, MatchState } from "../core/sim/MatchSim";
import type { Command, MatchEvent } from "../shared/contracts";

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
  const opts = { seed, halfTimeTicks: 6000, halfTimeBreakTicks: 1, ...(formatId !== undefined ? { formatId } : {}) };
  const sim = new MatchSim(cfg, opts);
  return { sim, state: createMatchState(cfg, opts) };
}

function toInPlay(sim: MatchSim, state: MatchState): MatchState {
  return sim.stepBot(state).state;
}

function pById(s: MatchState, id: number): MatchPlayer {
  for (let i = 0; i < s.players.size(); i++) if (s.players[i].id === id) return s.players[i];
  throw new Error("player " + id + " not found");
}

function fieldPlayer(s: MatchState, team: number): number {
  for (let i = 0; i < s.players.size(); i++) {
    const p = s.players[i];
    if (p.teamId === team && p.role !== "GK") return p.id;
  }
  throw new Error("no field player on team " + team);
}

function slideCmd(id: number): Command {
  return { playerId: id, type: "def.slide", dir: { x: 1, y: 0, z: 0 }, charge: 0, tick: 0, seq: 1 };
}

/**
 * Дуэль по канону defense.test («подкат сзади в ноги без мяча — фол»): подкатчик team1 на (0,0),
 * жертва team0 на (0.55,0) — оба yaw=π/2 (контакт сзади, rearCos=1), мяч свободен далеко (-5,5),
 * чтобы подкат не засчитался как чистый отбор (ballFirst → без фола).
 */
function placeDuel(s: MatchState, victimId: number, sliderId: number): void {
  const v = pById(s, victimId);
  const d = pById(s, sliderId);
  for (let i = 0; i < s.players.size(); i++) {
    const p = s.players[i];
    p.sliding = false;
    p.recovering = false;
    p.stunned = false;
    p.knockedDown = false;
    p.hasBall = false;
    p.vel = { x: 0, y: 0, z: 0 };
    if (p.id !== victimId && p.id !== sliderId) p.pos = { x: 30, y: 0, z: 15 };
  }
  v.pos = { x: 0.55, y: 0, z: 0 };
  v.yaw = Math.PI / 2;
  d.pos = { x: 0, y: 0, z: 0 };
  d.yaw = Math.PI / 2;
  s.ball = {
    pos: { x: -5, y: 0.11, z: 5 },
    vel: { x: 0, y: 0, z: 0 },
    spin: { x: 0, y: 0, z: 0 },
    state: "free",
    ownerId: undefined,
    lastTouchTeamId: v.teamId,
    passTargetId: undefined,
    rehitLockTicks: 0,
    sleeping: false,
    sleepTicks: 0,
  };
  s.lastTouchPlayerId = victimId;
  s.restart = { kind: "none", team: 0, pos: { x: 0, y: 0, z: 0 }, takerId: undefined };
  s.phase = "in_play";
  s.phaseTicks = 0;
}

/** Цикл «фол → потеря преимущества → свисток»: windup3 (как defense.test), затем мяч у нарушителя. */
function foulCycle(sim: MatchSim, s0: MatchState, victimId: number, sliderId: number): { state: MatchState; events: MatchEvent[] } {
  let s = s0;
  const evs: MatchEvent[] = [];
  // Разогон кулдаунов подката (мяч свободен далеко, рестартов нет).
  placeDuel(s, victimId, sliderId);
  for (let t = 0; t < 60; t++) s = sim.step(s, []).state;
  // Дуэль: cmd только на первом тике (windup), затем idle-тики до контакта.
  placeDuel(s, victimId, sliderId);
  let r = sim.step(s, [slideCmd(sliderId)]);
  s = r.state;
  for (let k = 0; k < r.events.length; k++) evs.push(r.events[k]);
  for (let t = 0; t < 3; t++) {
    r = sim.step(s, []);
    s = r.state;
    for (let k = 0; k < r.events.length; k++) evs.push(r.events[k]);
  }
  // Преимущество потеряно: мяч у нарушителя (team1) → немедленный свисток.
  s.ball.state = "held";
  s.ball.ownerId = sliderId;
  s.ball.lastTouchTeamId = 1;
  s.ball.pos = { x: 0, y: 0.11, z: 0 };
  s.lastTouchPlayerId = sliderId;
  r = sim.step(s, []);
  s = r.state;
  for (let k = 0; k < r.events.length; k++) evs.push(r.events[k]);
  return { state: s, events: evs };
}

function dist2D(a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

describe("R3.3: фол-сет (RULES_AUDIT Этап2/K6)", () => {
  it("фол без преимущества → свободный: placement по позиции, команда пострадавшей, стенка9.15 (11v11)", () => {
    const { sim, state } = fresh(1, "11v11");
    let s = toInPlay(sim, state);
    const victim = fieldPlayer(s, 0);
    const slider = fieldPlayer(s, 1);
    const { state: s2, events } = foulCycle(sim, s, victim, slider);
    const whistle = events.find((e) => e.type === "foul");
    expect(whistle).toBeDefined();
    expect(s2.restart.kind).toBe("free_kick");
    expect(s2.restart.team).toBe(0);
    expect(s2.phase).toBe("kickoff"); // фриз-фаза ввода
    expect(toMatchSnapshot(s2).restartKind).toBe("free_kick");
    // Placement = позиция фола (подкатчик стартовал на (0,0) и сместился на ~0.14 м к жертве).
    expect(Math.abs(s2.restart.pos.x)).toBeLessThan(0.5);
    expect(Math.abs(s2.restart.pos.z)).toBeLessThan(0.5);
    // Стенка: соперники (team1) ≥ wall_dist_m.11 =9.15 от точки.
    const wallD = cfg.match.restart.wall_dist_m["11"];
    expect(wallD).toBe(9.15);
    for (let i = 0; i < s2.players.size(); i++) {
      const p = s2.players[i];
      if (p.teamId === 0) continue;
      expect(dist2D(p.pos, s2.restart.pos)).toBeGreaterThanOrEqual(wallD - 1e-6);
    }
    // Тейкер — из команды пострадавшей.
    expect(s2.restart.takerId).toBeDefined();
    expect(pById(s2, s2.restart.takerId as number).teamId).toBe(0);
  });

  it("накопление фолов (5v5, limit=5):6-й фол тайма → удар с10-м отметки по центру, без стенки", () => {
    const { sim, state } = fresh(1, "5v5");
    let s = toInPlay(sim, state);
    const victim = fieldPlayer(s, 0);
    const slider = fieldPlayer(s, 1);
    expect(cfg.match.rule_set_presets["futsal_5v5"]["accumulated_fouls_limit"]).toBe(5);
    const halfX = cfg.match.formats["5v5"].field[0] / 2;
    for (let n = 1; n <= 6; n++) {
      const r = foulCycle(sim, s, victim, slider);
      s = r.state;
      expect(s.restart.kind, "цикл " + n).toBe("free_kick");
      if (n <= 5) {
        // Обычный фол: placement по позиции, стенка5 м.
        expect(s.restart.pos.x, "цикл " + n).toBeCloseTo(0, 1);
        const wallD = cfg.match.restart.wall_dist_m["5"];
        for (let i = 0; i < s.players.size(); i++) {
          const p = s.players[i];
          if (p.teamId === 0) continue;
          expect(dist2D(p.pos, s.restart.pos), "цикл " + n).toBeGreaterThanOrEqual(wallD - 1e-6);
        }
      } else {
        // K6: с6-го —10-метровая отметка по центру (team0 атакует +x), retreat обычный (без стенки).
        expect(s.restart.pos.x).toBeCloseTo(halfX - 10, 3);
        expect(s.restart.pos.z).toBeCloseTo(0, 6);
        const retreatD = cfg.match.restart.dist_m["5"]; //4.5 — без стенки5.0
        let minOpp = Infinity;
        for (let i = 0; i < s.players.size(); i++) {
          const p = s.players[i];
          if (p.teamId === 0) continue;
          minOpp = Math.min(minOpp, dist2D(p.pos, s.restart.pos));
        }
        expect(minOpp).toBeGreaterThanOrEqual(retreatD - 1e-6);
        expect(minOpp).toBeLessThan(cfg.match.restart.wall_dist_m["5"] + 1.5);
      }
    }
  });

  it("gk_backpass: gk_can_catch_backpass=false (5v5) — GK не берёт касание своих; true (3v3) — берёт", () => {
    function setup(formatId: string, seed: number): { sim: MatchSim; s: MatchState; gk: number; mate: number } {
      const { sim, state } = fresh(seed, formatId);
      let s = toInPlay(sim, state);
      let gk = -1;
      let mate = -1;
      for (let i = 0; i < s.players.size(); i++) {
        const p = s.players[i];
        if (p.teamId === 0 && p.role === "GK") gk = p.id;
        if (p.teamId === 0 && p.role !== "GK" && mate < 0) mate = p.id;
      }
      expect(gk).toBeGreaterThan(0);
      expect(mate).toBeGreaterThan(0);
      // Мяч свободен в пределах поля (x=-20 внутри у всех форматов), последнее касание — свой.
      for (let i = 0; i < s.players.size(); i++) {
        const p = s.players[i];
        p.pos = p.id === gk ? { x: -20, y: 0, z: 0 } : { x: 20, y: 0, z: 8 };
        p.vel = { x: 0, y: 0, z: 0 };
        p.hasBall = false;
      }
      s.ball = {
        pos: { x: -20, y: 0.11, z: 0.5 },
        vel: { x: 0, y: 0, z: 0 },
        spin: { x: 0, y: 0, z: 0 },
        state: "free",
        ownerId: undefined,
        lastTouchTeamId: 0,
        passTargetId: undefined,
        rehitLockTicks: 0,
        sleeping: false,
        sleepTicks: 0,
      };
      s.lastTouchPlayerId = mate;
      s.restart = { kind: "none", team: 0, pos: { x: 0, y: 0, z: 0 }, takerId: undefined };
      s.phase = "in_play";
      s.phaseTicks = 0;
      return { sim, s, gk, mate };
    }
    // Негатив: futsal_5v5 (gk_can_catch_backpass=false).
    {
      const { sim, s, gk } = setup("5v5", 2);
      const r = sim.step(s, []);
      expect(r.state.ball.state).not.toBe("held"); // бэкпасс GK не берёт
      expect(r.state.ball.ownerId).not.toBe(gk);
    }
    // Позитив: arcade_3v3 (gk_can_catch_backpass=true) — берёт.
    {
      const { sim, s, gk } = setup("3v3", 2);
      const r = sim.step(s, []);
      expect(r.state.ball.state).toBe("held");
      expect(r.state.ball.ownerId).toBe(gk);
    }
  });

  it("restart-таймаут (5v5:4 с + turnover): просрочка ввода → мяч сопернику + фол-событие", () => {
    const { sim, state } = fresh(3, "5v5");
    let s = toInPlay(sim, state);
    const taker = fieldPlayer(s, 0);
    const t = pById(s, taker);
    t.pos = { x: 0, y: 0, z: 0 };
    s.ball = {
      pos: { x: 0, y: 0.11, z: 0 },
      vel: { x: 0, y: 0, z: 0 },
      spin: { x: 0, y: 0, z: 0 },
      state: "held",
      ownerId: taker,
      lastTouchTeamId: 0,
      passTargetId: undefined,
      rehitLockTicks: 0,
      sleeping: false,
      sleepTicks: 0,
    };
    s.restart = { kind: "free_kick", team: 0, pos: { x: 0, y: 0.11, z: 0 }, takerId: taker };
    s.phase = "kickoff";
    s.phaseTicks = 1;
    const evs: MatchEvent[] = [];
    // Фриз-фаза (1 тик) + >4 с (240 тиков) удержания без ввода.
    for (let i = 0; i < 260; i++) {
      const r = sim.step(s, []);
      s = r.state;
      for (let k = 0; k < r.events.length; k++) evs.push(r.events[k]);
    }
    expect(s.restart.kind).toBe("none");
    expect(s.ball.state).toBe("held");
    const holder = pById(s, s.ball.ownerId as number);
    expect(holder.teamId).toBe(1); // turnover сопернику
    // Мяч у нового держателя (смещение facing-офсета) — около точки ввода.
    expect(Math.abs(s.ball.pos.x)).toBeLessThan(2);
    const fo = evs.find((e) => e.type === "foul");
    expect(fo).toBeDefined();
    expect(fo?.teamId).toBe(0); // просрочка = фол вводящей
  });

  it("forbid_slide_tackles (5v5=true): подкат не выполняется (snake-ключи rule_set подключены)", () => {
    const { sim, state } = fresh(1, "5v5");
    let s = toInPlay(sim, state);
    const victim = fieldPlayer(s, 0);
    const slider = fieldPlayer(s, 1);
    placeDuel(s, victim, slider);
    const r = sim.step(s, [slideCmd(slider)]);
    const hasSlide = r.events.some((e) => e.type === "slide");
    expect(hasSlide).toBe(false);
    const d = pById(r.state, slider);
    expect(d.pos.x).toBeCloseTo(0, 3); // подкат не сдвинул
    expect((d as unknown as { sliding: boolean }).sliding).toBe(false);
  });
});
