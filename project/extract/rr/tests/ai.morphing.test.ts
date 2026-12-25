// tests/ai.morphing.test.ts — T-COACH1-шаг3в-б б1: морфинг-структуры (2.25.13, plan:338).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle, validateConfig } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import {
  COACH_PRESETS,
  COACH_PRESET_IDS,
  STYLE_TABLE_FALLBACK,
  coachPresetApply,
  morphParamsFor,
} from "../core/ai/styleSelector";
import { MatchSim, createMatchState, hashMatchState } from "../core/sim/MatchSim";

const CFG_DIR = join(process.cwd(), "config");
const FILES = [
  "Controls.json", "physics.json", "surfaces.json", "player.json", "match.json",
  "weather.json", "stadiums.json", "feature_flags.json", "gameplay.json",
  "mutations.json", "ball_registry.json", "schema_meta.json", "manifest.json",
];
function loadCfg(): ImmutableConfig {
  const b: ConfigBundle = {};
  for (const n of FILES) b[n] = JSON.parse(readFileSync(join(CFG_DIR, n), "utf8")) as unknown;
  const parsed = parseConfigBundle(b);
  expect(validateConfig(parsed.cfg)).toEqual([]);
  return parsed.cfg;
}
const cfg = loadCfg();

const base = {
  ...STYLE_TABLE_FALLBACK.tiki_taka,
  decisionTicks: 8,
  tackleChance: 0.4,
  errorMult: 1,
  useFinesse: true,
  difficulty: "normal" as const,
};

describe("T-COACH1-шаг3в-б б1: морфинг-структуры (Нагельсманн)", () => {
  it("(1) реестр ×15: morph_master — два разных под-профиля, дельты в пределах", () => {
    expect(COACH_PRESET_IDS.size()).toBe(15);
    const c = COACH_PRESETS.morph_master;
    expect(c.morph).toBeDefined();
    const ip = c.morph!.inPossession;
    const oop = c.morph!.outOfPossession;
    expect(ip.lineHeightDelta).not.toBe(oop.lineHeightDelta);
    expect(ip.widthDelta).not.toBe(oop.widthDelta);
    // дельты сдержанные
    for (const p of [ip, oop]) {
      for (const d of [p.lineHeightDelta, p.pressAggressionDelta]) {
        if (d !== undefined) expect(Math.abs(d) <= 0.15).toBe(true);
      }
      if (p.widthDelta !== undefined) expect(Math.abs(p.widthDelta) <= 0.25).toBe(true);
    }
    // у остальных пресетов морфинга нет (кроме morph_master)
    for (const id of COACH_PRESET_IDS) {
      if (id === "morph_master") continue;
      expect(COACH_PRESETS[id].morph, id).toBeUndefined();
    }
  });

  it("(2) morphParamsFor: триггер владения → подпрофиль; без morph → undefined", () => {
    const withMorph = coachPresetApply(base, COACH_PRESETS.morph_master);
    expect(withMorph.morph).toBeDefined();
    const inP = morphParamsFor(withMorph, true);
    const oop = morphParamsFor(withMorph, false);
    expect(inP).toBe(COACH_PRESETS.morph_master.morph!.inPossession);
    expect(oop).toBe(COACH_PRESETS.morph_master.morph!.outOfPossession);
    expect(inP).not.toBe(oop);
    // без morph — бит-в-бит
    expect(morphParamsFor(base, true)).toBeUndefined();
    expect(morphParamsFor(base, false)).toBeUndefined();
    // спека-якорь: effLineH = lineHeight + delta (клэмп 0..1), lineRatio = 0.35+0.45*eff
    const lh = base.lineHeight;
    const effIn = Math.max(0, Math.min(1, lh + ip_delta()));
    expect(0.35 + 0.45 * effIn).toBeGreaterThan(0.35 + 0.45 * lh);
  });

  it("(3) coachPresetApply: morph копируется; пресеты без morph — не добавляют", () => {
    const prov = coachPresetApply(base, COACH_PRESETS.provoker);
    expect(prov.morph).toBeUndefined();
    expect(prov.provocationBait).toBe(true);
    const morphed = coachPresetApply(base, COACH_PRESETS.morph_master);
    expect(morphed.morph).toBe(COACH_PRESETS.morph_master.morph);
    expect(morphed.id).toBe(base.id);
  });

  it("(4) botTick-интеграция: морфинг меняет поведение; повтор детерминирован", () => {
    const run = (aiCoaches?: [string, string]): { hash: string; steps: number } => {
      const opts = { seed: 77, halfTimeTicks: 1800, halfTimeBreakTicks: 2, aiCoaches };
      const sim = new MatchSim(cfg, opts);
      let state = createMatchState(cfg, opts);
      let steps = 0;
      while (state.phase !== "full_time" && steps < 4000) {
        state = sim.stepBot(state).state;
        steps += 1;
      }
      return { hash: hashMatchState(state), steps };
    };
    const morphA = run(["morph_master", "morph_master"]);
    const morphB = run(["morph_master", "morph_master"]);
    const plain = run(undefined);
    expect(morphA.steps).toBeGreaterThan(0);
    expect(morphA.hash).toBe(morphB.hash); // детерминизм
    expect(morphA.hash).not.toBe(plain.hash); // морфинг реально влияет
  });
});

function ip_delta(): number {
  return COACH_PRESETS.morph_master.morph!.inPossession.lineHeightDelta ?? 0;
}
