// tests/ai.gkIntegration.test.ts — M08: GK-ветка botTick принимает решения через decideGkAction
// (hold_line / foot_save / sweeper_rush / dive) вместо примитивного «держать линию у ворот».
// Проверяем ПОВЕДЕНИЕ (moves вратаря) в трёх ситуациях: дальний мяч → hold_line (не бежит к мячу),
// низкий близкий → foot_save (бежит к мячу, sprint), верховой удар в створ → dive (к прогнозу Z).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { botTick, createMatchState, type MatchOptions, type MatchState } from "../core/sim/MatchSim";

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

const SEED = 7;

function gkOf(state: MatchState, team: 0 | 1) {
  const gk = state.players.find((p) => p.teamId === team && p.role === "GK");
  expect(gk).toBeDefined();
  return gk!;
}

/** Инъекция мяча + возврат { gk, moves GK на tick } после одного botTick. */
function gkMoveAt(
  state: MatchState,
  ball: { x: number; y: number; z: number; vx: number; vy: number; vz: number },
  tick: number,
): { mx: number; mz: number; sprint: boolean } {
  state.tick = tick;
  state.clock.elapsedTicks = tick;
  state.phase = "in_play";
  state.ball.state = "free";
  state.ball.ownerId = undefined;
  state.ball.lastTouchTeamId = undefined;
  state.ball.sleeping = false;
  state.ball.pos = { x: ball.x, y: ball.y, z: ball.z };
  state.ball.vel = { x: ball.vx, y: ball.vy, z: ball.vz };
  const gk = gkOf(state, 0);
  const opts: MatchOptions = { seed: SEED };
  const bot = botTick(state, cfg, opts);
  const m = bot.moves[gk.id];
  expect(m).toBeDefined();
  return { mx: m.x, mz: m.z, sprint: m.sprint };
}

describe("M08: интеграция decideGkAction в botTick (GK-ветка)", () => {
  it("hold_line: дальний мяч — вратарь держит линию (шаг к step_out), без спринта и смещений", () => {
    const state = createMatchState(cfg, { seed: SEED });
    const gk = gkOf(state, 0);
    // Мяч в центре поля (30 м от ворот team0): вне зон foot_save(5 м) и dive(20 м от ворот).
    const mv = gkMoveAt(state, { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0 }, 100);
    // hold_line: цель = goalLine + step_out[1..0]/2 (±1.9 м от ворот), Z — биссектриса (при ball.z=0 → центр):
    // GK уже на -29.1 → шаг к -28.1 даёт mx>0 (от ворот в поле), mz=0, спринта нет.
    expect(mv.mx).toBeGreaterThan(0);
    expect(mv.mz).toBe(0);
    expect(mv.sprint).toBe(false);
    // Дальше от ворот, чем step_out: вратарь НЕ выходит к мячу в центр поля (иначе mx ушёл бы в 1
    // «к мячу» с большим шагом — здесь цель фиксирована, проверяем через отсутствие спринта/dive).
    expect(gk.pos.x).toBeLessThan(-28.5);
  });

  it("foot_save: низкий мяч в досягаемости — вратарь идёт на мяч и включает спринт", () => {
    const state = createMatchState(cfg, { seed: SEED });
    const gk = gkOf(state, 0);
    // Мяч в 0.5 м перед вратарём (≤ FOOT_REACH_M 0.9), низко (y < 0.5): foot_save-зона.
    // saved зависит от детерминированного rng botHash(tick, id) (chance 0.7) — ищем тик среди десяти.
    let found = false;
    for (let tick = 200; tick < 210 && !found; tick++) {
      const mv = gkMoveAt(state, { x: gk.pos.x + 0.5, y: 0.3, z: 0, vx: -2, vy: 0, vz: 0 }, tick);
      if (mv.sprint) {
        // Цель = мяч (targetX = ball.x > gk.x) → движение строго к мячу, а не к step_out.
        expect(mv.mx).toBeGreaterThan(0);
        found = true;
      }
    }
    expect(found).toBe(true);
  });

  it("dive: верховой удар в створ с прогнозом по Z — вратарь идёт к прогнозу Z, спринт", () => {
    const state = createMatchState(cfg, { seed: SEED });
    const gk = gkOf(state, 0);
    // Мяч высоко (y≥0.5), в 7.5 м от GK (≤ step_out[1]+6=8.4), летит в ворота (vel.x<0 при goalLineX<0),
    // прогноз fz = 0 + 1.6*1.5 = 2.4 м ≤ half_width 2.5 (стен). hold_line при ball.z=0 дал бы mz=0.
    const mv = gkMoveAt(state, { x: gk.pos.x + 7.5, y: 1.6, z: 0, vx: -14, vy: 0, vz: 1.6 }, 300);
    expect(mv.mz).toBeGreaterThan(0.5);
    expect(mv.sprint).toBe(true);
  });
});
