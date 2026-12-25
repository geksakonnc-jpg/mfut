// tests/replay.test.ts — кольцевой буфер StateHistory: ёмкость 120, rewind, изоляция копий, побитовый реплей.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { MatchSim, createMatchState, toMatchSnapshot } from "../core/sim/MatchSim";
import {
  STATE_HISTORY_CAPACITY,
  StateHistory,
  cloneMatchSnapshot,
  snapshotsBitEqual,
} from "../core/replay/StateHistory";
import { CONTRACT_VERSION, type InputFrame, type MatchSnapshot } from "../shared/contracts";
import { pcg32, pcg32Float } from "../core/math/rng";
import {
  REPLAY_RECORDING_VERSION,
  ReplaySession,
  cloneReplayRecording,
  recordReplay,
  rebuildReplayHistory,
  verifyReplay,
} from "../replay/ReplaySession";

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

function makeSnapshots(count: number, opts = { seed: 17, halfTimeTicks: 100000, halfTimeBreakTicks: 1 }): MatchSnapshot[] {
  const sim = new MatchSim(cfg, opts);
  let state = createMatchState(cfg, opts);
  const out: MatchSnapshot[] = [];
  out.push(toMatchSnapshot(state));
  for (let i = 1; i < count; i++) {
    const r = sim.stepBot(state);
    state = r.state;
    out.push(r.snapshot);
  }
  return out;
}

describe("StateHistory (replay)", () => {
  it("ёмкость 120: вытесняет старые снимки по кольцу", () => {
    const history = new StateHistory();
    expect(history.maxSize).toBe(STATE_HISTORY_CAPACITY);
    expect(history.size).toBe(0);
    expect(history.latest).toBeUndefined();
    expect(history.rewind(5)).toBeUndefined();

    const snaps = makeSnapshots(130);
    for (const s of snaps) history.push(s);
    expect(history.size).toBe(120);
    const newest = history.latest;
    expect(newest).not.toBeUndefined();
    expect(newest?.tick).toBe(snaps[snaps.length - 1].tick);
    const oldest = history.oldest;
    expect(oldest?.tick).toBe(snaps[10].tick);
    // rewind за пределами истории клампится к самому старому.
    const clamped = history.rewind(9999);
    expect(clamped?.tick).toBe(snaps[10].tick);
    expect(history.rewind(-3)?.tick).toBe(newest?.tick);
  });

  it("rewind(k) возвращает побитово идентичный снимок k тиков назад (реплей)", () => {
    const opts = { seed: 23, halfTimeTicks: 100000, halfTimeBreakTicks: 1 };
    const sim = new MatchSim(cfg, opts);
    let state = createMatchState(cfg, opts);
    const history = new StateHistory();
    const recorded: MatchSnapshot[] = [];
    for (let i = 0; i < 150; i++) {
      const r = i === 0 ? { state, snapshot: toMatchSnapshot(state) } : sim.stepBot(state);
      state = r.state;
      const snap = toMatchSnapshot(state);
      history.push(snap);
      recorded.push(cloneMatchSnapshot(snap));
      if (i > 0) {
        // Последний снимок совпадает с только что записанным побитово.
        const latest = history.latest;
        expect(latest).not.toBeUndefined();
        expect(snapshotsBitEqual(latest as MatchSnapshot, recorded[recorded.length - 1])).toBe(true);
      }
    }
    expect(history.size).toBe(120);
    // Сверяем всю доступную глубину 0..119 с исходными снимками.
    for (let back = 0; back < 120; back++) {
      const got = history.rewind(back);
      const want = recorded[recorded.length - 1 - back];
      expect(got).not.toBeUndefined();
      expect(snapshotsBitEqual(got as MatchSnapshot, want)).toBe(true);
      if (got !== undefined) {
        expect(got.ball.pos.x).toBe(want.ball.pos.x);
        expect(got.ball.pos.z).toBe(want.ball.pos.z);
        expect(got.players.length).toBe(want.players.length);
      }
    }
    // byTick находит снимок по тику.
    const target = recorded[recorded.length - 1 - 40];
    const found = history.byTick(target.tick);
    expect(found).not.toBeUndefined();
    expect(snapshotsBitEqual(found as MatchSnapshot, target)).toBe(true);
  });

  it("глубокая изоляция копий: мутация исходника/выдачи не портит историю", () => {
    const snaps = makeSnapshots(5);
    const history = new StateHistory();
    history.push(snaps[4]);
    const before = history.latest as MatchSnapshot;
    const reference = cloneMatchSnapshot(before);

    // Мутируем исходный снимок после push.
    snaps[4].ball.pos.x = 12345;
    snaps[4].players[0].pos.y = 777;
    snaps[4].score[0] = 99;
    expect(snapshotsBitEqual(history.latest as MatchSnapshot, reference)).toBe(true);

    // Мутируем выданную копию.
    const copy = history.rewind(0) as MatchSnapshot;
    copy.ball.vel.z = -999;
    copy.players[1].flags.hasBall = !copy.players[1].flags.hasBall;
    expect(snapshotsBitEqual(history.rewind(0) as MatchSnapshot, reference)).toBe(true);
  });

  it("контракт: неверная версия отклоняется, clear очищает буфер", () => {
    const history = new StateHistory(8);
    const snap = toMatchSnapshot(createMatchState(cfg, { seed: 1 }));
    const bad: MatchSnapshot = { ...snap, contractVersion: (CONTRACT_VERSION + 1) as typeof CONTRACT_VERSION };
    expect(() => history.push(bad)).toThrow();
    expect(history.size).toBe(0);

    history.push(snap);
    history.push(snap);
    expect(history.size).toBe(2);
    history.clear();
    expect(history.size).toBe(0);
    expect(history.latest).toBeUndefined();
    expect(history.rewind(1)).toBeUndefined();
  });
});

describe("H13: реплей = запись входов + сид, воспроизведение через ReplayController", () => {
  const TICKS = 240;
  const MATCH_SEED = 1337;
  const opts = { seed: MATCH_SEED, halfTimeTicks: 100000, halfTimeBreakTicks: 1 };

  function makeInputTicks(seed: number, ticks: number, playerIds: number[]): InputFrame[][] {
    const u32 = pcg32(seed);
    const flt = pcg32Float(seed ^ 0x5bd1e995);
    const out: InputFrame[][] = [];
    for (let t = 0; t < ticks; t++) {
      const frames: InputFrame[] = [];
      for (const playerId of playerIds) {
        const fx = flt();
        const fz = flt();
        const mx = Math.max(-127, Math.min(127, Math.round((fx * 2 - 1) * 127)));
        const mz = Math.max(-127, Math.min(127, Math.round((fz * 2 - 1) * 127)));
        frames.push({
          tick: t + 1,
          playerId,
          move: { x: mx, z: mz },
          buttons: u32() & 0x3f,
          modifiers: u32() & 0x3,
          dpad: u32() & 0x7,
          seq: t + 1,
        });
      }
      out.push(frames);
    }
    return out;
  }

  const baseState = createMatchState(cfg, opts);
  const playerIds = baseState.players.map((p) => p.id);
  const inputTicks = makeInputTicks(MATCH_SEED ^ 0x9e3779b9, TICKS, playerIds);

  it("запись N тиков + verifyReplay: ok=true, побитовое совпадение хэша и снимков", () => {
    const rec = recordReplay(cfg, opts, inputTicks);
    expect(rec.version).toBe(REPLAY_RECORDING_VERSION);
    expect(rec.seed).toBe(MATCH_SEED);
    expect(rec.ticks).toBe(TICKS);
    expect(rec.inputTicks.length).toBe(TICKS);
    expect(rec.finalHash.length).toBeGreaterThan(0);
    expect(rec.cfgHash).toBe(cfg.manifest.cfg_hash);
    expect(rec.finalSnapshot.contractVersion).toBe(CONTRACT_VERSION);

    const ver = verifyReplay(rec, cfg);
    expect(ver.ok).toBe(true);
    expect(ver.hashEqual).toBe(true);
    expect(ver.snapshotEqual).toBe(true);
    expect(ver.controllerSnapshotEqual).toBe(true);
    expect(ver.controllerDone).toBe(true);
    expect(ver.cfgHashEqual).toBe(true);
    expect(ver.expectedHash).toBe(rec.finalHash);
    expect(ver.actualHash).toBe(rec.finalHash);
    expect(ver.playback.controllerDone).toBe(true);
    expect(ver.playback.finalHash).toBe(rec.finalHash);
    expect(ver.historySize).toBe(TICKS + 1);
    expect(snapshotsBitEqual(ver.finalSnapshot, rec.finalSnapshot)).toBe(true);
    expect(ver.controllerSnapshot).not.toBeUndefined();
    expect(snapshotsBitEqual(ver.controllerSnapshot as MatchSnapshot, ver.finalSnapshot)).toBe(true);

    // rebuildReplayHistory даёт тот же финальный снимок/hash без контроллера.
    const rebuilt = rebuildReplayHistory(rec, cfg);
    expect(snapshotsBitEqual(rebuilt.finalSnapshot, rec.finalSnapshot)).toBe(true);
    expect(rebuilt.history.size).toBe(TICKS + 1);
  });

  it("один сид → один матч: запись детерминирована и повторный независимый прогон совпадает", () => {
    const recA = recordReplay(cfg, opts, inputTicks);
    const recB = recordReplay(cfg, opts, inputTicks);
    // Запись дважды с одинаковым seed/логом → одинаковый финальный хэш и снимок.
    expect(recA.finalHash).toBe(recB.finalHash);
    expect(snapshotsBitEqual(recA.finalSnapshot, recB.finalSnapshot)).toBe(true);

    // Независимый прогон: снова генерируем тот же лог из того же seed ввода.
    const inputTicks2 = makeInputTicks(MATCH_SEED ^ 0x9e3779b9, TICKS, playerIds);
    expect(inputTicks2.length).toBe(inputTicks.length);
    const recC = recordReplay(cfg, opts, inputTicks2);
    expect(recC.finalHash).toBe(recA.finalHash);
    expect(snapshotsBitEqual(recC.finalSnapshot, recA.finalSnapshot)).toBe(true);

    // Клон записи (глубокая копия) воспроизводится тем же хэшем.
    const cloned = cloneReplayRecording(recA);
    expect(cloned.finalHash).toBe(recA.finalHash);
    const verClone = ReplaySession.verifyReplay(cloned, cfg);
    expect(verClone.ok).toBe(true);
    expect(verClone.actualHash).toBe(recA.finalHash);

    // Другой сид записи меняет финальный хэш (реплей не «залипает» на одном сиде).
    const recOther = recordReplay(cfg, { ...opts, seed: MATCH_SEED + 1 }, inputTicks);
    expect(recOther.finalHash).not.toBe(recA.finalHash);
    expect(verifyReplay(recOther, cfg).ok).toBe(true);
  });

  describe("негативные проверки H13 (T2d: cfgHash/version/ticks/seed/fingerprint)", () => {
    const baseRecording = recordReplay(cfg, opts, inputTicks);

    it("подмена cfgHash → ok=false, cfgHashEqual=false", () => {
      const rec = cloneReplayRecording(baseRecording);
      rec.cfgHash = rec.cfgHash + "_tampered";
      const ver = verifyReplay(rec, cfg);
      expect(ver.ok).toBe(false);
      expect(ver.cfgHashEqual).toBe(false);
    });

    it("рассогласование recording.seed и recording.options.seed → ok=false, seedEqual=false", () => {
      const recSeed = cloneReplayRecording(baseRecording);
      recSeed.seed = recSeed.seed + 1;
      const verSeed = verifyReplay(recSeed, cfg);
      expect(verSeed.ok).toBe(false);
      expect(verSeed.seedEqual).toBe(false);

      const recOpt = cloneReplayRecording(baseRecording);
      recOpt.options.seed = recOpt.options.seed + 1;
      const verOpt = verifyReplay(recOpt, cfg);
      expect(verOpt.ok).toBe(false);
      expect(verOpt.seedEqual).toBe(false);
    });

    it("подмена finalHash → ok=false, hashEqual=false", () => {
      const rec = cloneReplayRecording(baseRecording);
      rec.finalHash = rec.finalHash + "_tampered";
      const ver = verifyReplay(rec, cfg);
      expect(ver.ok).toBe(false);
      expect(ver.hashEqual).toBe(false);
    });

    it("finalFingerprint: подмена → ok=false; удаление (legacy) не ломает ok", () => {
      const rec = cloneReplayRecording(baseRecording);
      expect(typeof rec.finalFingerprint).toBe("string");
      rec.finalFingerprint = (rec.finalFingerprint as string) + "_tampered";
      const ver = verifyReplay(rec, cfg);
      expect(ver.ok).toBe(false);
      expect(ver.fingerprintEqual).toBe(false);

      const legacy = cloneReplayRecording(baseRecording);
      delete legacy.finalFingerprint;
      const verLegacy = verifyReplay(legacy, cfg);
      expect(verLegacy.fingerprintEqual).toBe(true);
      expect(verLegacy.ok).toBe(true);
    });

    it("некорректные ticks/inputTicks → ok=false без исключения", () => {
      // ticks !== inputTicks.length
      const recLen = cloneReplayRecording(baseRecording);
      recLen.inputTicks.pop();
      const verLen = verifyReplay(recLen, cfg);
      expect(verLen.ok).toBe(false);
      expect(verLen.ticksValid).toBe(true);
      expect(verLen.ticksEqualInputTicks).toBe(false);
      expect(verLen.playback.steps).toBe(0);

      // дробный ticks
      const recFrac = cloneReplayRecording(baseRecording);
      recFrac.ticks = 2.5;
      const verFrac = verifyReplay(recFrac, cfg);
      expect(verFrac.ok).toBe(false);
      expect(verFrac.ticksValid).toBe(false);
      expect(verFrac.ticksEqualInputTicks).toBe(false);

      // отрицательный ticks
      const recNeg = cloneReplayRecording(baseRecording);
      recNeg.ticks = -1;
      const verNeg = verifyReplay(recNeg, cfg);
      expect(verNeg.ok).toBe(false);
      expect(verNeg.ticksValid).toBe(false);
    });

    it("пустые тики: валидная запись с 0 тиков проходит verifyReplay", () => {
      const recEmpty = recordReplay(cfg, opts, []);
      expect(recEmpty.ticks).toBe(0);
      const ver = verifyReplay(recEmpty, cfg);
      expect(ver.ok).toBe(true);
      expect(ver.ticksEqualInputTicks).toBe(true);
    });
  });
});
