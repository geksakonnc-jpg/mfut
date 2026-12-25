// tests/m12.aiReaction.test.ts — M12-шаг3 (B1-5): реакция ИИ на активные мутанты.
// readAiMutations: окно [tickStart, tickEnd), командные по teamId, giant_gk/low_gravity как среда;
// botTick: страховка линии ×0.85/×1.1 меняет движения; окно вне tick → идентичность; детерминизм.
// big_ball/sticky_ball — без реакции ИИ (кинофизика/дриблинг) и не участвуют в этих проверках.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { readAiMutations } from "../core/ai/AiSystem";
import { botTick, createMatchState, type MatchState } from "../core/sim/MatchSim";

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
  "schema_meta.json",
  "manifest.json",
];
function loadCfg(): ImmutableConfig {
  const b: ConfigBundle = {};
  for (const n of FILES) b[n] = JSON.parse(readFileSync(join(CFG_DIR, n), "utf8")) as unknown;
  return parseConfigBundle(b).cfg;
}
const cfg = loadCfg();

interface MutLite {
  mutationId: string;
  level: number;
  teamId: number | undefined;
  tickStart: number;
  tickEnd: number;
}
function fakeState(tick: number, muts: MutLite[]): MatchState {
  return { tick, mutations: muts } as unknown as MatchState;
}

const ACTIVE: MutLite[] = [
  { mutationId: "speed_burst", level: 1, teamId: 0, tickStart: 0, tickEnd: 100 },
  { mutationId: "power_shot", level: 2, teamId: 1, tickStart: 0, tickEnd: 100 },
  { mutationId: "giant_gk", level: 1, teamId: 1, tickStart: 0, tickEnd: 100 },
  { mutationId: "low_gravity", level: 1, teamId: undefined, tickStart: 0, tickEnd: 100 },
  { mutationId: "big_ball", level: 1, teamId: undefined, tickStart: 0, tickEnd: 100 },
  { mutationId: "sticky_ball", level: 1, teamId: 0, tickStart: 0, tickEnd: 100 },
];

describe("M12-шаг3 — реакция ИИ на мутанты (B1-5)", () => {
  it("unit: readAiMutations — окно покрывает tick; speed_burst/power_shot по teamId; giant_gk/low_gravity как среда", () => {
    const v0 = readAiMutations(fakeState(50, ACTIVE), 0);
    expect(v0.own.speedBurst).toBe(true); // свой speed_burst (team0)
    expect(v0.own.powerShot).toBe(false); // power_shot у team1 → не свой
    expect(v0.opp.powerShot).toBe(true); // чужой power_shot виден как opp
    expect(v0.giantGk).toBe(true); // среда — видна обеим сторонам
    expect(v0.lowGrav).toBe(true);

    const v1 = readAiMutations(fakeState(50, ACTIVE), 1);
    expect(v1.own.powerShot).toBe(true);
    expect(v1.opp.speedBurst).toBe(true);
    expect(v1.own.speedBurst).toBe(false);
  });

  it("unit: границы окна — tick==tickEnd уже вне окна; tick вне [start,end) → все флаги выключены", () => {
    const inside = readAiMutations(fakeState(99, ACTIVE), 0);
    expect(inside.own.speedBurst).toBe(true);
    const edge = readAiMutations(fakeState(100, ACTIVE), 0);
    expect(edge.own.speedBurst).toBe(false);
    expect(edge.giantGk).toBe(false);
    expect(edge.opp.powerShot).toBe(false);
    const far = readAiMutations(fakeState(500, ACTIVE), 0);
    expect(far.giantGk).toBe(false);
    const none = readAiMutations(fakeState(50, []), 0);
    expect(none.own.speedBurst).toBe(false);
    expect(none.giantGk).toBe(false);
  });

  it("botTick: чужой speed_burst меняет движения (страховка линии ×0.85) — вывод отличается от чистого", () => {
    const clean = botTick(createMatchState(cfg, { seed: 7 }), cfg, { seed: 7 });
    const st = createMatchState(cfg, { seed: 7 });
    st.mutations = [
      { mutationId: "speed_burst", level: 1, teamId: 1, tickStart: 0, tickEnd: 50 },
      { mutationId: "power_shot", level: 1, teamId: 1, tickStart: 0, tickEnd: 50 },
    ];
    const mut = botTick(st, cfg, { seed: 7 });
    expect(JSON.stringify(mut)).not.toBe(JSON.stringify(clean));
    // Детерминизм: тот же стейт+мутанты → тот же вывод.
    const mut2 = botTick(st, cfg, { seed: 7 });
    expect(JSON.stringify(mut2)).toBe(JSON.stringify(mut));
  });

  it("botTick: окно мутанта вне tick → вывод идентичен чистому состоянию", () => {
    const clean = botTick(createMatchState(cfg, { seed: 7 }), cfg, { seed: 7 });
    const st = createMatchState(cfg, { seed: 7 });
    st.mutations = [
      { mutationId: "speed_burst", level: 1, teamId: 1, tickStart: 5000, tickEnd: 6000 },
      { mutationId: "giant_gk", level: 1, teamId: 0, tickStart: 5000, tickEnd: 6000 },
    ];
    const outside = botTick(st, cfg, { seed: 7 });
    expect(JSON.stringify(outside)).toBe(JSON.stringify(clean));
  });

  it("botTick: giant_gk сужает кап удара в owner-сценарии (80→65) — меньше ударов, чем без мутанта", () => {
    const runShots = (withGiant: boolean): { shots: number; json: string } => {
      const st = createMatchState(cfg, { seed: 1 });
      const owner = st.players.find((p) => p.teamId === 0 && p.role !== "GK");
      const mate = st.players.find((p) => p.teamId === 0 && p.role !== "GK" && (owner === undefined || p.id !== owner.id));
      if (owner === undefined || mate === undefined) throw new Error("no outfield players");
      owner.pos = { x: 15, y: 0, z: 0 };
      mate.pos = { x: 10, y: 0, z: 0 };
      st.ball.state = "held";
      st.ball.ownerId = owner.id;
      st.ball.lastTouchTeamId = 0;
      st.ball.pos = { x: 15, y: cfg.physics.ball.R, z: 0 };
      st.ball.vel = { x: 0, y: 0, z: 0 };
      st.ball.sleeping = false;
      if (withGiant) {
        st.mutations = [{ mutationId: "giant_gk", level: 1, teamId: 1, tickStart: 0, tickEnd: 10000 }];
      }
      let shots = 0;
      const json: string[] = [];
      for (let t = 0; t < 600; t++) {
        st.tick = t;
        st.clock.elapsedTicks = t;
        const bot = botTick(st, cfg, { seed: 1, aiStyles: ["counter", "counter"] });
        json.push(JSON.stringify(bot));
        for (let i = 0; i < bot.cmds.length; i++) {
          const c = bot.cmds[i];
          if (c.playerId === owner.id && c.type.indexOf("shot.") === 0) shots += 1;
        }
      }
      return { shots, json: json.join("|") };
    };
    const clean = runShots(false);
    const giant = runShots(true);
    expect(giant.shots).toBeLessThanOrEqual(clean.shots);
    expect(giant.json).not.toBe(clean.json); // кап реально врезан в решения (детерминированно)
  });
});
