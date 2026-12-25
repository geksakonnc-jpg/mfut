// tests/memes.controller.test.ts — MEM-02: MemeController (триггеры MatchEvent, детерминизм C-§4,
// цепочка фильтров C-§4.2, метрика meme_triggered). DoD: 0 правок ядра (контроллер — слой 4).
import { describe, expect, it } from "vitest";
import type { MatchEvent } from "../shared/contracts";
import situationalJson from "../config/memes_situational.json";
import commentaryJson from "../config/memes_commentary.json";
import {
  createMemeController,
  memeEventHash,
  onMatchEvents,
  type MemeControllerConfig,
} from "../presentation/MemeController";
import type {
  CommentaryMeme,
  MemesFile,
  SituationalMeme,
} from "../presentation/memesCatalog";

const SIT = situationalJson as unknown as MemesFile<SituationalMeme>;
const COM = commentaryJson as unknown as MemesFile<CommentaryMeme>;

function cfg(over: Partial<MemeControllerConfig>): MemeControllerConfig {
  return { matchSeed: 777, mode: "arcade", format: "3v3", situational: SIT, commentary: COM, ...over };
}

function sit(over: Partial<SituationalMeme>): SituationalMeme {
  return {
    id: "sit_t_one",
    scope: "intl",
    country: null,
    era: "world",
    category: "goal",
    trigger: "goal",
    rarity: "epic",
    formats: ["3v3", "5v5", "11v11"],
    frequencyProfile: { arcade: 1, standard: 1, ranked: 1 },
    copyrightSafe: true,
    enabled: true,
    displayKey: "meme.sit.sit_t_one",
    visual: { type: "banner", token: "fx.meme.t" },
    audio: { type: "crowdRoar", token: null },
    ...over,
  };
}

function goalEvent(tick: number): MatchEvent {
  return {
    type: "goal",
    tick,
    pos: { x: 0, y: 0, z: 0 },
    data: { scorerId: 1, teamId: 0 },
  } as unknown as MatchEvent;
}

function fixtureConfig(over: Partial<MemeControllerConfig>): MemeControllerConfig {
  const situational: MemesFile<SituationalMeme> = {
    version: "test",
    memes: [
      sit({}),
      sit({ id: "sit_t_two", rarity: "common", displayKey: "meme.sit.sit_t_two" }),
      sit({ id: "sit_t_off", enabled: false, displayKey: "meme.sit.sit_t_off" }),
      sit({ id: "sit_t_5v5", formats: ["5v5"], displayKey: "meme.sit.sit_t_5v5" }),
    ],
  };
  const commentary: MemesFile<CommentaryMeme> = { version: "test", memes: [] };
  return { matchSeed: 777, mode: "arcade", format: "3v3", situational, commentary, ...over };
}

describe("MEM-02 MemeController: триггеры, фильтры, детерминизм", () => {
  it("детерминизм: одинаковые входы → идентичные shown; hash различается от seed/tick/id", () => {
    const c = fixtureConfig({});
    const evs = [goalEvent(0)];
    const a = onMatchEvents(createMemeController(), c, evs, 10);
    const b = onMatchEvents(createMemeController(), c, evs, 10);
    expect(JSON.stringify(a.shown)).toBe(JSON.stringify(b.shown));
    expect(a.shown.length).toBe(1); // fp arcade=1 → показ обязательно
    // hash: детерминирован и чувствителен ко всем аргументам
    expect(memeEventHash(1, 2, "goal:2:0")).toBe(memeEventHash(1, 2, "goal:2:0"));
    expect(memeEventHash(1, 2, "goal:2:0")).not.toBe(memeEventHash(2, 2, "goal:2:0"));
    expect(memeEventHash(1, 2, "goal:2:0")).not.toBe(memeEventHash(1, 3, "goal:2:0"));
    expect(memeEventHash(1, 2, "goal:2:0")).not.toBe(memeEventHash(1, 2, "goal:2:1"));
  });

  it("фильтры: enabled=false и чужой формат не показываются; метрика считается", () => {
    const c = fixtureConfig({});
    const s0 = createMemeController();
    // Серия событий через minInterval (arcade 20 с = 1200 тиков), чтобы пройти анти-спам.
    let s = s0;
    const allShown: string[] = [];
    for (let i = 0; i < 6; i++) {
      const r = onMatchEvents(s, c, [goalEvent(i * 2000)], i * 2000 + 10);
      s = r.state;
      for (const sh of r.shown) allShown.push(sh.id);
    }
    expect(allShown.length).toBeGreaterThan(0);
    expect(allShown.indexOf("sit_t_off")).toBe(-1); // enabled=false
    expect(allShown.indexOf("sit_t_5v5")).toBe(-1); // формат не тот
    // Анти-спам: без повторов id
    const uniq = new Set(allShown);
    expect(uniq.size).toBe(allShown.length);
    // Метрика: {id, mode, format, rarity}
    expect(s.metrics.length).toBeGreaterThan(0);
    const row = s.metrics[0];
    expect(row?.mode).toBe("arcade");
    expect(row?.format).toBe("3v3");
    expect(row?.count).toBeGreaterThanOrEqual(1);
  });

  it("ranked-гейт: только epic/legendary, blunder выкл (fp ranked=0 у common — заведомо пусто)", () => {
    const situational: MemesFile<SituationalMeme> = {
      version: "test",
      memes: [
        sit({ id: "sit_r_epic", rarity: "epic", frequencyProfile: { arcade: 1, standard: 1, ranked: 1 } }),
        sit({ id: "sit_r_blunder", category: "blunder", trigger: "blunder", rarity: "legendary", frequencyProfile: { arcade: 1, standard: 1, ranked: 1 } }),
        sit({ id: "sit_r_common", rarity: "common", frequencyProfile: { arcade: 1, standard: 1, ranked: 1 } }),
      ],
    };
    const c = fixtureConfig({ mode: "ranked", situational, format: "5v5" });
    const r = onMatchEvents(createMemeController(), c, [goalEvent(0)], 10);
    // blunder исключён ranked-гейтом (trigger blunder не матчится с goal-событием и так);
    // common исключён rarity-гейтом → показ только epic.
    expect(r.shown.length).toBe(1);
    expect(r.shown[0]?.id).toBe("sit_r_epic");
  });

  it("training: fp=0 → никогда не показывает (реальный каталог)", () => {
    const c = cfg({ mode: "training" });
    const r = onMatchEvents(createMemeController(), c, [goalEvent(0), goalEvent(2000)], 4000);
    expect(r.shown.length).toBe(0);
  });

  it("окно показа: старое событие (гол >1.5 с назад) не показывается", () => {
    const c = fixtureConfig({});
    const r = onMatchEvents(createMemeController(), c, [goalEvent(0)], 60 * 10); // 10 с спустя
    expect(r.shown.length).toBe(0);
    // и сразу — показывается
    const r2 = onMatchEvents(createMemeController(), c, [goalEvent(0)], 60 * 1);
    expect(r2.shown.length).toBe(1);
  });

  it("maxPerMatch arcade=12: длинная серия не превышает потолок", () => {
    const c = fixtureConfig({});
    let s = createMemeController();
    for (let i = 0; i < 20; i++) {
      const r = onMatchEvents(s, c, [goalEvent(i * 2000)], i * 2000 + 10);
      s = r.state;
    }
    expect(s.shownCount).toBeLessThanOrEqual(12);
    expect(s.shownCount).toBeGreaterThanOrEqual(2);
  });

  it("инвариант слоя: контроллер не трогает MatchState (чистые функции, state копируется)", () => {
    const c = fixtureConfig({});
    const s0 = createMemeController();
    const r = onMatchEvents(s0, c, [goalEvent(0)], 10);
    expect(r.state).not.toBe(s0);
    expect(s0.shownCount).toBe(0); // исходный state не мутирован
    expect(s0.metrics.length).toBe(0);
  });
});
