// tests/ai.restDefence.test.ts — AI-07-шаг3: rest-defence-инвариант §12.4 (restDefenceCount,
// лимит «Давят»), формат-фильтрация триггеров §12.6, loss-line → авто-counterpress (БЗ 2.26 A3б),
// count-behind-ball/plus-one (A3а), balance-player (A3в), rest-attack binder/wide (A5),
// QA «длинный в канал: 2+1 уязвим vs 5+1 иммунитет» (A4).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle, validateConfig } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import {
  countBehindBall,
  isChannelCovered,
  lossLineZone,
  restAttackBinderId,
} from "../core/ai/AiSystem";
import {
  ALL_PRESS_TRIGGERS,
  STYLE_TABLE_FALLBACK,
  formatPressTriggers,
  restDefenceSpecFor,
  stylePressAvailable,
} from "../core/ai/styleSelector";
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
  "mutations.json",
  "ball_registry.json",
  "schema_meta.json",
  "manifest.json",
];
function loadCfg(): ImmutableConfig {
  const b: ConfigBundle = {};
  for (const n of FILES) b[n] = JSON.parse(readFileSync(join(CFG_DIR, n), "utf8")) as unknown;
  const parsed = parseConfigBundle(b);
  expect(validateConfig(parsed.cfg)).toEqual([]);
  return parsed.cfg;
}
const cfg = loadCfg();

describe("AI-07-шаг3: rest-defence (§12.4/§12.6, БЗ 2.26)", () => {
  it("(1) restDefenceSpecFor: 3v3 1/1/1, 5v5 1/2/2, 11v11 2/3/3 — страховка и «Давят» (§12.6)", () => {
    expect(restDefenceSpecFor("3v3")).toEqual({ restMin: 1, restMax: 1, pressers: 1 });
    expect(restDefenceSpecFor("5v5")).toEqual({ restMin: 1, restMax: 2, pressers: 2 });
    expect(restDefenceSpecFor("11v11")).toEqual({ restMin: 2, restMax: 3, pressers: 3 });
  });

  it("(2) formatPressTriggers §12.6: 3v3 — pass_back/bad_touch; 5v5 — +pass_to_wing; 11v11 — все 4", () => {
    expect(formatPressTriggers("3v3")).toEqual(["pass_back", "bad_touch"]);
    expect(formatPressTriggers("5v5")).toEqual(["pass_back", "bad_touch", "pass_to_wing"]);
    expect(formatPressTriggers("11v11")).toEqual([...ALL_PRESS_TRIGGERS]);
    expect(formatPressTriggers("11v11").size()).toBe(4);
  });

  it("(3) stylePressAvailable: стиль без триггера формата не стартует cp (wing_play×3v3 и др.)", () => {
    expect(stylePressAvailable(STYLE_TABLE_FALLBACK.wing_play, "3v3")).toBe(false);
    expect(stylePressAvailable(STYLE_TABLE_FALLBACK.wing_play, "5v5")).toBe(true);
    expect(stylePressAvailable(STYLE_TABLE_FALLBACK.direct, "3v3")).toBe(true);
    expect(stylePressAvailable(STYLE_TABLE_FALLBACK.tiki_taka, "3v3")).toBe(true);
    expect(stylePressAvailable(STYLE_TABLE_FALLBACK.high_press, "3v3")).toBe(true);
    expect(stylePressAvailable(STYLE_TABLE_FALLBACK.total_football, "11v11")).toBe(true);
    expect(stylePressAvailable(STYLE_TABLE_FALLBACK.catenaccio, "11v11")).toBe(false);
    expect(stylePressAvailable(STYLE_TABLE_FALLBACK.park_the_bus, "5v5")).toBe(false);
  });

  it("(4) loss-line (БЗ 2.26 A3б): потеря в финальной трети → зона авто-counterpress; вне — блок", () => {
    // dirSign=+1 (halfX=30): зона x ≥ halfX/3 = 10.
    expect(lossLineZone(10, 1, 30)).toBe(true);
    expect(lossLineZone(29.9, 1, 30)).toBe(true);
    expect(lossLineZone(9.9, 1, 30)).toBe(false);
    expect(lossLineZone(-15, 1, 30)).toBe(false);
    expect(lossLineZone(0, 1, 30)).toBe(false);
    // dirSign=−1: зона x ≤ −10.
    expect(lossLineZone(-10, -1, 30)).toBe(true);
    expect(lossLineZone(-30, -1, 30)).toBe(true);
    expect(lossLineZone(15, -1, 30)).toBe(false);
  });

  it("(5) count-behind-ball (A3а): полевые позади мяча, GK не считается, чужие считаются своими", () => {
    const players = [
      { id: 0, teamId: 0, role: "ST", pos: { x: -5, z: 0 } },
      { id: 1, teamId: 0, role: "DF", pos: { x: 5, z: 0 } },
      { id: 2, teamId: 0, role: "GK", pos: { x: -14, z: 0 } },
      { id: 3, teamId: 1, role: "ST", pos: { x: -8, z: 0 } },
    ];
    expect(countBehindBall(players, 0, 0, 1)).toBe(1); // x=-5 позади (x<0), GK не в счёте
    expect(countBehindBall(players, 1, 0, 1)).toBe(1); // x=-8 позади
    expect(countBehindBall(players, 0, 10, 1)).toBe(2); // оба полевых позади мяча x=10
    expect(countBehindBall(players, 0, -20, 1)).toBe(0); // мяч глубже всех — никто не «позади»
  });

  it("(6) restAttackBinderId (A5): самый продвинутый полевой; при равенстве — центральнее; GK исключён", () => {
    const players = [
      { id: 0, teamId: 0, role: "DF", pos: { x: -6, z: 0 } },
      { id: 1, teamId: 0, role: "ST", pos: { x: 12, z: 5 } },
      { id: 2, teamId: 0, role: "MF", pos: { x: 8, z: -1 } },
      { id: 3, teamId: 0, role: "GK", pos: { x: -14, z: 0 } },
      { id: 4, teamId: 1, role: "ST", pos: { x: 20, z: 0 } },
    ];
    expect(restAttackBinderId(players, 0, 1)).toBe(1); // x=12 — самый продвинутый полевой team0
    const tie = [
      { id: 7, teamId: 0, role: "ST", pos: { x: 8, z: 5 } },
      { id: 8, teamId: 0, role: "ST", pos: { x: 8, z: -1 } },
      { id: 9, teamId: 0, role: "GK", pos: { x: 30, z: 0 } }, // GK с максимальным prog не выигрывает
    ];
    expect(restAttackBinderId(tie, 0, 1)).toBe(8); // равенство prog → |z|=1 < 5
  });

  it("(7) QA A4: длинный в канал — структура 2+1 уязвима, 5+1 иммунна (isChannelCovered)", () => {
    const target = { x: 28, z: -14 }; // канал за спиной линии
    const passSec = 2.5; // длинный ~40 м при ~16 м/с
    const defSpeed = 7; // м/с защитника
    const twoPlusOne = [
      { x: 10, z: -6 },
      { x: 10, z: 6 },
      { x: 0, z: 0 }, // 2 ЦЗ + опорник (профиль Aggressive 2+1)
    ];
    const fivePlusOne = [
      { x: 10, z: -6 },
      { x: 10, z: 6 },
      { x: 0, z: 0 },
      { x: 20, z: -10 },
      { x: 20, z: 4 },
      { x: 8, z: -12 }, // +3 игрока (профиль Conservative 5+1)
    ];
    expect(isChannelCovered(twoPlusOne, target, passSec, defSpeed)).toBe(false); // уязвимость канала
    expect(isChannelCovered(fivePlusOne, target, passSec, defSpeed)).toBe(true); // переходо-иммунитет
  });

  it("(8) интеграция: бот-матч с loss-line гейтом — окна потери есть, повтор детерминирован", () => {
    const opts = { seed: 77, halfTimeTicks: 3600, halfTimeBreakTicks: 2 };
    const run = (): [number, number] => {
      const sim = new MatchSim(cfg, opts);
      let state = createMatchState(cfg, opts);
      for (let t = 0; t < 8000; t++) {
        const r = sim.stepBot(state);
        state = r.state;
        if (state.phase === "full_time") break;
      }
      return [state.lostTick[0], state.lostTick[1]];
    };
    const a = run();
    expect(a).toEqual(run()); // детерминизм от seed
    // Потери в финальной трети в 8000 тиках неизбежны (атаки обеих сторон) — окно открыто.
    expect(a[0] !== -1 || a[1] !== -1).toBe(true);
  }, 30000); // два бот-матча ~4 с в простое; под нагрузкой — запас
});
