// tests/client.replay.test.ts — слой 4: StateHistoryBridge и ReplayController (реплей, slow-mo 0.35×/0.8с).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { MatchSim, createMatchState, toMatchSnapshot } from "../core/sim/MatchSim";
import { StateHistory, cloneMatchSnapshot, snapshotsBitEqual } from "../core/replay/StateHistory";
import { StateHistoryBridge } from "../presentation/StateHistoryBridge";
import { ReplayController, replayGoalSlowMo } from "../presentation/ReplayController";
import { TICK_MS } from "../presentation/types";
import type { MatchEvent, MatchSnapshot } from "../shared/contracts";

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

/** Спокойная запись in_play-снимков (без телепортов) из реального MatchSim. */
function recordSnapshots(count: number): MatchSnapshot[] {
  const opts = { seed: 99, halfTimeTicks: 100000, halfTimeBreakTicks: 1 };
  const sim = new MatchSim(cfg, opts);
  let state = createMatchState(cfg, opts);
  // Первый тик: kickoff → in_play (телепорт), дальше пишем спокойные тики.
  state = sim.step(state, []).state;
  const out: MatchSnapshot[] = [];
  for (let i = 0; i < count; i++) {
    const r = sim.step(state, []);
    state = r.state;
    out.push(toMatchSnapshot(state));
  }
  return out;
}

const goalEvent = (tick: number): MatchEvent => ({
  type: "goal",
  tick,
  teamId: 0,
  pos: { x: 30, y: 0.11, z: 0 },
  data: { teamId: 0, shotSpeed: 15, scorerId: 4 },
});

describe("StateHistoryBridge", () => {
  it("pushLive пишет в SnapshotBuffer и StateHistory; rewind пересобирает буфер", () => {
    const snaps = recordSnapshots(20);
    const history = new StateHistory(120);
    const bridge = new StateHistoryBridge(history);
    for (const s of snaps) bridge.pushLive(s);
    expect(history.size).toBe(20);
    expect(bridge.historySize).toBe(20);
    expect(bridge.buffer.latest?.tick).toBe(snaps[19].tick);

    const target = bridge.rewind(5);
    expect(target).not.toBeUndefined();
    expect(snapshotsBitEqual(target as MatchSnapshot, snaps[14])).toBe(true);
    // В буфере пара [snaps[13], snaps[14]] → sample на целевом тике даёт alpha=1 и данные цели.
    expect(bridge.buffer.latest?.tick).toBe(snaps[14].tick);
    expect(bridge.buffer.previous?.tick).toBe(snaps[13].tick);
    const viewEnd = bridge.sample(snaps[14].tick * TICK_MS);
    expect(viewEnd).not.toBeUndefined();
    expect(viewEnd?.ball.pos.x).toBe(snaps[14].ball.pos.x);
    expect(viewEnd?.snap).toBe(false);

    // Середина между 13 и 14 тиком интерполируется.
    const midMs = (snaps[13].tick + 0.5) * TICK_MS;
    const viewMid = bridge.sample(midMs);
    expect(viewMid).not.toBeUndefined();
    const expectedX = (snaps[13].ball.pos.x + snaps[14].ball.pos.x) / 2;
    expect(Math.abs((viewMid?.ball.pos.x ?? 0) - expectedX)).toBeLessThan(1e-6);
    expect(viewMid?.alpha).toBeCloseTo(0.5, 6);
  });

  it("rewind возвращает копию из истории (не мутирует буфер/историю) и null при промахе", () => {
    const snaps = recordSnapshots(10);
    const bridge = new StateHistoryBridge(new StateHistory(120));
    for (const s of snaps) bridge.pushLive(s);
    const got = bridge.rewind(3) as MatchSnapshot;
    got.ball.pos.x = -12345;
    got.score[0] = 77;
    const again = bridge.rewind(3) as MatchSnapshot;
    expect(again.ball.pos.x).toBe(snaps[6].ball.pos.x);
    expect(again.score[0]).toBe(snaps[6].score[0]);
    expect(snapshotsBitEqual(again, cloneMatchSnapshot(snaps[6]))).toBe(true);
    expect(bridge.rewind(-1)).toBeUndefined();
  });
});

describe("ReplayController", () => {
  it("воспроизводит историю от старейшего к новейшему с интерполяцией и завершает в done", () => {
    const snaps = recordSnapshots(30);
    const history = new StateHistory(120);
    for (const s of snaps) history.push(s);
    const rc = new ReplayController({ history, speed: 1 });
    const oldest = rc.update(0);
    expect(oldest.snapshot?.tick).toBe(snaps[0].tick);
    expect(oldest.playing).toBe(false);
    expect(oldest.timeScale).toBe(1);

    rc.play();
    expect(rc.isPlaying).toBe(true);
    // Полтика за кадр 1/120 с → дробный курсор и интерполяция между снимками.
    const r1 = rc.update(1 / 120);
    expect(r1.cursorTick).toBeGreaterThan(snaps[0].tick);
    expect(r1.cursorTick).toBeLessThan(snaps[0].tick + 1);
    expect(r1.view).not.toBeUndefined();
    expect(r1.playing).toBe(true);
    expect(r1.done).toBe(false);
    // Позиция мяча между соседними снимками (alpha ∈ (0,1)).
    const v = r1.view;
    expect(v?.alpha).toBeGreaterThan(0);
    expect(v?.alpha).toBeLessThan(1);

    // Быстрая перемотка вперёд до конца.
    let out = r1;
    for (let i = 0; i < 40 && !out.done; i++) out = rc.update(0.05);
    expect(out.done).toBe(true);
    expect(out.playing).toBe(false);
    expect(out.cursorTick).toBe(snaps[29].tick);
    expect(out.snapshot?.tick).toBe(snaps[29].tick);
    expect(out.view?.ball.pos.x).toBe(snaps[29].ball.pos.x);

    // seek(10) → тик на 10 назад от последнего, пауза держит курсор.
    const seeked = rc.seek(10);
    expect(seeked?.tick).toBe(snaps[29].tick - 10);
    expect(seeked?.tick).toBe(snaps[19].tick);
    rc.pause();
    const held = rc.update(0.5);
    expect(held.cursorTick).toBe(snaps[19].tick);
    expect(held.playing).toBe(false);
  });

  it("slow-mo на гол: 0.35× ровно 0.8 с, затем 1×; другие события не замедляют", () => {
    const slow = replayGoalSlowMo();
    expect(slow.timeScale).toBeCloseTo(0.35, 9);
    expect(slow.durationMs).toBeCloseTo(800, 6);

    const snaps = recordSnapshots(80);
    const history = new StateHistory(120);
    for (const s of snaps) history.push(s);
    const rc = new ReplayController({ history });
    rc.play();
    // Обычный тик: 0.1 с = 6 тиков.
    const base = rc.update(0.1);
    expect(base.timeScale).toBe(1);
    expect(base.slowMoActive).toBe(false);
    expect(base.cursorTick).toBeCloseTo(snaps[0].tick + 6, 9);

    // Не-гол не запускает slow-mo.
    rc.onEvent({ type: "post_hit", tick: snaps[0].tick, pos: { x: 30, y: 1, z: 0 }, data: { speedBefore: 20, speedAfter: 8, normal: { x: -1, y: 0, z: 0 }, pos: { x: 30, y: 1, z: 0 } } });
    const noSlow = rc.update(0.1);
    expect(noSlow.timeScale).toBe(1);
    expect(noSlow.cursorTick).toBeCloseTo(snaps[0].tick + 12, 9);

    // Гол: следующие 0.1 с идут на 0.35× → +2.1 тика, остаётся 700 мс.
    rc.onEvent(goalEvent(snaps[0].tick));
    const s1 = rc.update(0.1);
    expect(s1.timeScale).toBeCloseTo(0.35, 9);
    expect(s1.slowMoActive).toBe(true);
    expect(s1.slowMoRemainingMs).toBeCloseTo(700, 6);
    expect(s1.cursorTick).toBeCloseTo(snaps[0].tick + 12 + 0.1 * 60 * 0.35, 9);

    // 7 оставшихся шагов по 0.1 с: на 8-м (реально 800 мс) slow-mo ещё активно в этом кадре, затем истекает.
    let out = s1;
    for (let i = 0; i < 6; i++) {
      out = rc.update(0.1);
      expect(out.timeScale).toBeCloseTo(0.35, 9);
    }
    expect(out.slowMoRemainingMs).toBeCloseTo(100, 6);
    out = rc.update(0.1);
    expect(out.timeScale).toBeCloseTo(0.35, 9);
    expect(out.slowMoRemainingMs).toBe(0);
    // Следующий кадр — снова 1×.
    const next = rc.update(0.01);
    expect(next.timeScale).toBe(1);
    expect(next.slowMoActive).toBe(false);
    // После s1 осталось 0.7 с slow-mo: 0.7 × 60 × 0.35 = 14.7 тика, затем 0.01 с на 1× = 0.6 тика.
    expect(next.cursorTick - s1.cursorTick).toBeCloseTo(0.7 * 60 * 0.35 + 0.01 * 60, 6);
  });
});
