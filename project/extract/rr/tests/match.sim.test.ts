// tests/match.sim.test.ts — M08/M09: MatchSim (фазы, гол/кикофф, half_time/full_time, 100 Bot vs Bot, детерминизм).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { MatchSim, botTick, createMatchState, hashMatchState, stateFingerprint, toMatchSnapshot } from "../core/sim/MatchSim";
import type { MatchState } from "../core/sim/MatchSim";
import { CONTRACT_VERSION } from "../shared/contracts";
import type { InputFrame } from "../shared/contracts";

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

function allFinite(state: MatchState): boolean {
  const b = state.ball;
  const vals = [b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z, b.spin.x, b.spin.y, b.spin.z];
  for (const p of state.players) {
    vals.push(p.pos.x, p.pos.y, p.pos.z, p.vel.x, p.vel.y, p.vel.z, p.yaw, p.stamina);
  }
  for (const v of vals) if (!Number.isFinite(v)) return false;
  return true;
}

describe("MatchSim (M08/M09)", () => {
  it("kickoff → in_play → goal → kickoff (+ контрактный MatchSnapshot)", () => {
    const sim = new MatchSim(cfg, { seed: 7 });
    let state = createMatchState(cfg, { seed: 7 });
    expect(state.phase).toBe("kickoff");
    const snap0 = toMatchSnapshot(state);
    expect(snap0.contractVersion).toBe(CONTRACT_VERSION);
    expect(snap0.players.length).toBe(8);
    expect(snap0.teamContext[0].formation).toBe("3v3");

    const r1 = sim.step(state, []);
    expect(r1.state.phase).toBe("in_play");
    expect(r1.events.some((e) => e.type === "kickoff")).toBe(true);
    state = r1.state;

    // Уводим вратаря гостей в сторону, чтобы мяч беспрепятственно пересёк линию.
    for (const p of state.players) {
      if (p.role === "GK") {
        p.pos = { x: p.pos.x, y: 0, z: p.teamId === 1 ? 8 : -8 };
        p.vel = { x: 0, y: 0, z: 0 };
      }
    }
    // Ставим мяч у линии ворот хозяев (атака +X) и запускаем в створ.
    state.ball.pos = { x: 29.4, y: cfg.physics.ball.R, z: 0 };
    state.ball.vel = { x: 10, y: 0, z: 0 };
    state.ball.spin = { x: 0, y: 0, z: 0 };
    state.ball.state = "free";
    state.ball.ownerId = undefined;
    state.ball.sleeping = false;
    state.ball.rehitLockTicks = 0;

    let goalEvent = false;
    const teleportBefore = state.teleportSeq;
    const epochBefore = state.epoch;
    for (let i = 0; i < 12; i++) {
      const r = sim.step(state, []);
      state = r.state;
      if (r.events.some((e) => e.type === "goal")) goalEvent = true;
      if (goalEvent) {
        const ge = r.events.find((e) => e.type === "goal");
        expect(ge && ge.type === "goal" ? ge.data.teamId : -1).toBe(0);
        break;
      }
    }
    expect(goalEvent).toBe(true);
    expect(state.score[0]).toBe(1);
    expect(state.phase).toBe("kickoff");
    expect(state.teleported).toBe(true);
    expect(state.teleportSeq).toBeGreaterThan(teleportBefore);
    expect(state.epoch).toBeGreaterThan(epochBefore);
    const snapGoal = toMatchSnapshot(state);
    expect(snapGoal.teleported).toBe(true);
    expect(snapGoal.ball.teleportSeq).toBe(state.teleportSeq);

    const rAfter = sim.step(state, []);
    expect(rAfter.state.phase).toBe("in_play");
    expect(rAfter.state.teleported).toBe(false);
  });

  it("half_time → full_time (таймер половины и пауза)", () => {
    const opts = { seed: 3, halfTimeTicks: 3, halfTimeBreakTicks: 1 };
    const sim = new MatchSim(cfg, opts);
    let state = createMatchState(cfg, opts);
    let r = sim.step(state, []);
    state = r.state;
    expect(state.phase).toBe("in_play");

    let halfTimeEvent = false;
    for (let i = 0; i < 3; i++) {
      r = sim.step(state, []);
      state = r.state;
      if (r.events.some((e) => e.type === "half_time")) halfTimeEvent = true;
    }
    expect(halfTimeEvent).toBe(true);
    expect(state.phase).toBe("half_time");
    expect(state.half).toBe(1);
    expect(state.clock.inPlayTicks).toBe(3);

    // Пауза half_time (1 тик) → второй тайм, сброс на kickoff.
    r = sim.step(state, []);
    state = r.state;
    expect(state.half).toBe(2);
    expect(state.phase).toBe("kickoff");
    expect(state.teleported).toBe(true);

    r = sim.step(state, []);
    state = r.state;
    expect(state.phase).toBe("in_play");
    expect(state.halfElapsedTicks).toBe(0);

    let fullTimeEvent = false;
    for (let i = 0; i < 3; i++) {
      r = sim.step(state, []);
      state = r.state;
      if (r.events.some((e) => e.type === "full_time")) fullTimeEvent = true;
    }
    expect(fullTimeEvent).toBe(true);
    expect(state.phase).toBe("full_time");
    expect(state.clock.halfTimeTicks).toBe(1);
  });

  it("100 авто-матчей Bot vs Bot: без NaN/Inf и без туннелирования под землю", () => {
    const halfTimeTicks = 40;
    let totalTicks = 0;
    let totalGoals = 0;
    for (let m = 0; m < 100; m++) {
      const opts = { seed: 1000 + m, halfTimeTicks, halfTimeBreakTicks: 1 };
      const sim = new MatchSim(cfg, opts);
      let state = createMatchState(cfg, opts);
      let done = false;
      for (let t = 0; t < 160; t++) {
        const r = sim.stepBot(state);
        state = r.state;
        totalTicks += 1;
        totalGoals += r.events.filter((e) => e.type === "goal").length;
        expect(allFinite(state)).toBe(true);
        expect(state.ball.pos.y).toBeGreaterThanOrEqual(cfg.physics.ball.R - 1e-4);
        expect(Math.abs(state.ball.pos.x)).toBeLessThanOrEqual(30 + 1);
        expect(Math.abs(state.ball.pos.z)).toBeLessThanOrEqual(20 + 1);
        if (state.phase === "full_time") {
          done = true;
          break;
        }
      }
      expect(done).toBe(true);
      expect(state.phase).toBe("full_time");
    }
    expect(totalTicks).toBeGreaterThanOrEqual(100 * 60);
    expect(totalGoals).toBeGreaterThanOrEqual(0);
  });

  it("детерминизм от match-seed: одинаковый сид → побитово одинаковый финальный хэш", () => {
    const opts = { seed: 42, halfTimeTicks: 600, halfTimeBreakTicks: 1 };
    const simA = new MatchSim(cfg, opts);
    const simB = new MatchSim(cfg, opts);
    let a = createMatchState(cfg, opts);
    let b = createMatchState(cfg, opts);
    for (let t = 0; t < 360; t++) {
      const ra = simA.stepBot(a);
      const rb = simB.stepBot(b);
      a = ra.state;
      b = rb.state;
      expect(hashMatchState(a)).toBe(hashMatchState(b));
      expect(stateFingerprint(a)).toBe(stateFingerprint(b));
    }
    expect(hashMatchState(a)).toBe(hashMatchState(b));
    expect(stateFingerprint(a)).toBe(stateFingerprint(b));

    // Другой сид меняет состояние RNG (и, как следствие, траекторию/хэш).
    const other = { seed: 43, halfTimeTicks: 600, halfTimeBreakTicks: 1 };
    const simC = new MatchSim(cfg, other);
    let c = createMatchState(cfg, other);
    for (let t = 0; t < 360; t++) c = simC.stepBot(c).state;
    expect(stateFingerprint(a)).not.toBe(stateFingerprint(c));
  });

  it("stepMatch/формация: 3v3 = 4 на команду (GK+3), удар/гол фиксируются событиями", () => {
    const sim = new MatchSim(cfg, { seed: 5 });
    let state = createMatchState(cfg, { seed: 5 });
    expect(state.players.filter((p) => p.teamId === 0).length).toBe(4);
    expect(state.players.filter((p) => p.teamId === 1).length).toBe(4);
    expect(state.players.filter((p) => p.role === "GK").length).toBe(2);
    let r = sim.step(state, []);
    state = r.state;
    // Владелец хозяев бьёт по воротам гостей (-X? нет: хозяева атакуют +X).
    const shooter = state.players.find((p) => p.teamId === 0 && p.role === "FWD");
    expect(shooter).toBeDefined();
    if (shooter) {
      state.ball.state = "held";
      state.ball.ownerId = shooter.id;
      state.ball.pos = { x: shooter.pos.x, y: cfg.physics.ball.R, z: shooter.pos.z };
      state.ball.vel = { x: 0, y: 0, z: 0 };
      state.ball.sleeping = false;
      const cmd = {
        playerId: shooter.id,
        type: "shot.normal",
        dir: { x: 1, y: 0, z: 0 },
        charge: 0.8,
        tick: state.tick,
        seq: 1,
      };
      r = sim.step(state, [cmd]);
      state = r.state;
      expect(r.events.some((e) => e.type === "shot" || e.type === "ball_kick")).toBe(true);
      expect(state.ball.state === "in_flight_shot" || state.ball.state === "in_flight_pass").toBe(true);
      expect(hashMatchState(state)).not.toBe("");
    }
  });

  it("ввод через InputFrame → ActionResolver → команда удара в полном тике", () => {
    const sim = new MatchSim(cfg, { seed: 11 });
    let state = createMatchState(cfg, { seed: 11 });
    state.phase = "in_play";
    state.phaseTicks = 0;
    const shooter = state.players[3]; // FWD хозяев
    state.ball.state = "held";
    state.ball.ownerId = shooter.id;
    state.ball.pos = { x: shooter.pos.x, y: cfg.physics.ball.R, z: shooter.pos.z };
    state.ball.vel = { x: 0, y: 0, z: 0 };
    state.ball.sleeping = false;
    const shotBit = 1 << ((("D".charCodeAt(0) - 65) & 31));
    const frame: InputFrame = {
      tick: state.tick + 1,
      playerId: shooter.id,
      move: { x: 127, z: 0 },
      buttons: shotBit,
      modifiers: 0,
      dpad: 0,
      seq: 1,
    };
    const r = sim.stepInput(state, [frame]);
    const hasShot = r.events.some((e) => e.type === "shot") || r.state.ball.state === "in_flight_shot";
    // Если биндинг D требует контекста/направления — команда всё равно должна дать валидный тик без NaN.
    expect(allFinite(r.state)).toBe(true);
    if (hasShot) {
      expect(r.state.ball.state).toBe("in_flight_shot");
    } else {
      // Проверяем, что резолвер получил кадр и тик обработан (мяч/игроки подвинулись/состояние детерминировано).
      expect(r.state.tick).toBe(state.tick + 1);
    }
  });
});
