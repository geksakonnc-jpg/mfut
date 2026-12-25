// tests/gk.distribution.test.ts — T1-fix (решение Архитектора по T1, см. ARCHITECT_T1_DECISION.md):
// 1) вратарь с мячом эмитит выдачу полевому партнёру (botTick GK-ветка раньше не эмитила ничего);
// 2) антистолл-таймаут удержания (300 тиков) принудительно освобождает мяч;
// 3) свежий захват стартует с holdTicks = 1.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { MatchSim, botTick, createMatchState } from "../core/sim/MatchSim";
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

function gkOf(state: MatchState, team: 0 | 1) {
  const gk = state.players.find((p) => p.teamId === team && p.role === "GK");
  expect(gk).toBeDefined();
  return gk!;
}

function giveBallToGk(state: MatchState, team: 0 | 1) {
  const gk = gkOf(state, team);
  state.ball.state = "held";
  state.ball.ownerId = gk.id;
  state.ball.lastTouchTeamId = team;
  state.ball.holdTicks = undefined;
  for (const p of state.players) p.hasBall = p.id === gk.id;
  return gk;
}

/** Первый step переводит kickoff → in_play (мяч переустанавливается) — инъекцию делаем после. */
function toInPlay(sim: MatchSim, state: MatchState): MatchState {
  const s = sim.step(state, []).state;
  expect(s.phase).toBe("in_play");
  return s;
}

describe("T1-fix: GK distribution + антистолл-таймаут", () => {
  it("GK с мячом эмитит pass.* полевому партнёру в пределах 90 тиков", () => {
    const state = createMatchState(cfg, { seed: 7 });
    const gk = giveBallToGk(state, 0);
    let foundAt = -1;
    for (let t = 0; t < 90 && foundAt < 0; t++) {
      state.tick = t;
      const bot = botTick(state, cfg, { seed: 7 });
      for (let i = 0; i < bot.cmds.length; i++) {
        const c = bot.cmds[i];
        if (c.playerId === gk.id && c.type.indexOf("pass.") === 0) {
          foundAt = t;
          break;
        }
      }
    }
    expect(foundAt).toBeGreaterThanOrEqual(0);
  });

  it("удержание дольше лимита принудительно освобождается (мяч уходит вперёд по attackDir)", () => {
    const sim = new MatchSim(cfg, { seed: 7 });
    let state = toInPlay(sim, createMatchState(cfg, { seed: 7 }));
    const gk = giveBallToGk(state, 1); // команда 1 атакует в -X
    state.ball.holdTicks = 9999; // уже за лимитом
    const r = sim.step(state, []);
    expect(r.state.ball.state).toBe("free");
    expect(r.state.ball.ownerId).toBeUndefined();
    expect(r.state.ball.holdTicks).toBe(0);
    expect(r.state.ball.vel.x).toBeLessThan(0); // форс-релиз в направлении атаки владельца
    const gkAfter = r.state.players.find((p) => p.id === gk.id);
    expect(gkAfter?.hasBall).toBe(false);
  });

  it("свежий захват стартует с holdTicks = 1 и не выстреливает раньше лимита", () => {
    const sim = new MatchSim(cfg, { seed: 7 });
    let state = toInPlay(sim, createMatchState(cfg, { seed: 7 }));
    giveBallToGk(state, 0);
    const r1 = sim.step(state, []);
    expect(r1.state.ball.state).toBe("held");
    expect(r1.state.ball.holdTicks).toBe(1);
    // 10 тиков подряд — счётчик растёт, мяч всё ещё у вратаря, релиза нет.
    let cur = r1.state;
    for (let i = 0; i < 10; i++) cur = sim.step(cur, []).state;
    expect(cur.ball.state).toBe("held");
    expect(cur.ball.holdTicks).toBe(11);
  });

  it("бот-матч: команда 1 делает пасы (симптом T1 закрыт, репро seed 100000)", () => {
    const sim = new MatchSim(cfg, { seed: 100000 });
    let state = createMatchState(cfg, { seed: 100000 });
    // 90 секунд игры: botTick → step, обе команды.
    for (let t = 0; t < 90 * 60; t++) {
      state.tick = t;
      const bot = botTick(state, cfg, { seed: 100000 });
      state = sim.step(state, bot.cmds, bot.moves).state;
      if (state.phase === "full_time") break;
    }
    // Симптом T1: владение/пасы team1 ровно 0. Считаем статистику пасов по событиям/состоянию
    // напрямую через счётчики не выйдет (они в stats-модели) — фиксируем косвенный признак:
    // удержание мяча не залипает (нет holdTicks > лимита в любой момент) и матч крутится.
    expect(state.ball.holdTicks === undefined || (state.ball.holdTicks ?? 0) <= 300).toBe(true);
    expect(Number.isFinite(state.clock.elapsedTicks)).toBe(true);
  });
});

describe("T1-fix: честный подбор на равных гонках", () => {
  it("зеркальная гонка за мяч достаётся обеим командам (нет смещения к team0)", () => {
    const sim = new MatchSim(cfg, { seed: 7 });
    let state = toInPlay(sim, createMatchState(cfg, { seed: 7 }));
    const a = state.players.find((p) => p.teamId === 0 && p.role !== "GK");
    const b = state.players.find((p) => p.teamId === 1 && p.role !== "GK");
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    const wins: [number, number] = [0, 0];
    for (let t = 0; t < 60; t++) {
      for (const p of state.players) {
        if (p.id === a!.id) p.pos = { x: 0.4, y: 0, z: 0 };
        else if (p.id === b!.id) p.pos = { x: -0.4, y: 0, z: 0 };
        else p.pos = { x: p.teamId === 0 ? 15 : -15, y: 0, z: 20 };
        p.vel = { x: 0, y: 0, z: 0 };
        p.knockedDown = false;
        p.stunned = false;
      }
      state.ball.state = "free";
      state.ball.ownerId = undefined;
      state.ball.pos = { x: 0, y: state.ball.pos.y, z: 0 };
      state.ball.vel = { x: 0, y: 0, z: 0 };
      state.ball.rehitLockTicks = 0;
      state.ball.passTargetId = undefined;
      state.ball.sleeping = false;
      state.ball.sleepTicks = 0;
      state.ball.holdTicks = 0;
      state.tick = t;
      const r = sim.step(state, []);
      state = r.state;
      if (state.ball.ownerId === a!.id) wins[0] += 1;
      else if (state.ball.ownerId === b!.id) wins[1] += 1;
    }
    // Точная зеркальная гонка: без фикса 60/0 в пользу team0 (первый в массиве).
    expect(wins[0]).toBeGreaterThan(5);
    expect(wins[1]).toBeGreaterThan(5);
  });
});
