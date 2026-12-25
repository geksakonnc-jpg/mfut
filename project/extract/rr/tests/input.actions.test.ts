// tests/input.actions.test.ts — ActionResolver: 8 тестов (Волна 3, Core-1).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import type { InputFrame } from "../shared/contracts";
import { ActionResolver } from "../core/input/ActionResolver";
import type { ResolveState } from "../core/input/ActionResolver";

const CFG_DIR = join(process.cwd(), "config");
const FILES = ["Controls.json", "physics.json", "surfaces.json", "player.json", "match.json", "weather.json", "stadiums.json", "feature_flags.json", "gameplay.json", "schema_meta.json", "manifest.json"];

function loadCfg(): ImmutableConfig {
  const b: ConfigBundle = {};
  for (const name of FILES) b[name] = JSON.parse(readFileSync(join(CFG_DIR, name), "utf8")) as unknown;
  return parseConfigBundle(b).cfg;
}

/** Бит кнопки по букве: A-Z → 1 << ((code-65)&31). */
function bit(letter: string): number {
  const c = letter.toUpperCase().charCodeAt(0);
  return 1 << ((c - 65) & 31);
}

function frame(tick: number, buttons: string[], modifiers: string[] = [], moveX = 0, moveZ = 0): InputFrame {
  let b = 0;
  for (const x of buttons) b |= bit(x);
  let m = 0;
  for (const x of modifiers) m |= bit(x);
  return { tick, playerId: 7, move: { x: moveX, z: moveZ }, buttons: b, modifiers: m, dpad: 0, seq: tick };
}

const WB: ResolveState = { context: "with_ball", substate: "normal", ballState: "free", ballSpeedMps: 0, ownHalf: false, nearOpponent: false, role: "MID" };
const NB: ResolveState = { context: "without_ball", substate: "normal", ballState: "free", ballSpeedMps: 0, ownHalf: false, nearOpponent: false, role: "MID" };
const types = (cmds: { type: string }[]): string[] => cmds.map((c) => c.type);

describe("ActionResolver — 8 тестов", () => {
  const cfg = loadCfg();

  it("(1) pass.ground по кнопке S (with_ball)", () => {
    const r = new ActionResolver(cfg);
    const cmds = r.resolve(frame(1, ["S"], [], 0, 100), WB);
    expect(types(cmds)).toContain("pass.ground");
    const c = cmds.find((x) => x.type === "pass.ground");
    expect(c?.dir).toEqual({ x: 0, y: 0, z: 1 });
    expect(c?.charge).toBe(0);
    expect(c?.tick).toBe(1);
    expect(c?.seq).toBe(1);
    // ^Z+S — pass.manual
    const r2 = new ActionResolver(cfg);
    const manual = r2.resolve(frame(1, ["S"], ["Z"], 0, 100), WB);
    expect(types(manual)).toContain("pass.manual");
  });

  it("(2) shot.normal одиночный D (без фантомного shot.timed / shot.low_driven)", () => {
    const r = new ActionResolver(cfg);
    const first = r.resolve(frame(1, ["D"]), WB);
    expect(types(first)).toContain("shot.normal");
    expect(types(first)).not.toContain("shot.timed");
    expect(types(first)).not.toContain("shot.low_driven");
  });

  it("(3) shot.timed — второе D в окне 0.25 с; без второго D — только shot.normal", () => {
    const r = new ActionResolver(cfg);
    const first = r.resolve(frame(10, ["D"]), WB);
    expect(types(first)).toContain("shot.normal");
    const second = r.resolve(frame(20, ["D"]), WB);
    expect(types(second)).toContain("shot.timed");
    // вне окна (17 тиков > 15)
    const r2 = new ActionResolver(cfg);
    r2.resolve(frame(10, ["D"]), WB);
    const late = r2.resolve(frame(27, ["D"]), WB);
    expect(types(late)).not.toContain("shot.timed");
    expect(types(late)).toContain("shot.normal");
  });

  it("(4) drib.sprint (hold E) vs drib.knock_on (x2 E)", () => {
    const r = new ActionResolver(cfg);
    const tap = r.resolve(frame(1, ["E"]), WB);
    expect(types(tap)).toContain("drib.sprint");
    expect(types(tap)).not.toContain("drib.knock_on");
    expect(types(r.resolve(frame(2, ["E"]), WB))).toContain("drib.sprint");
    const r2 = new ActionResolver(cfg);
    r2.resolve(frame(1, ["E"]), WB);
    const x2 = r2.resolve(frame(5, ["E"]), WB);
    expect(types(x2)).toContain("drib.knock_on");
  });

  it("(5) гистерезис shield/close: 1.0 → shield, 1.3 → shield (полоса), 1.6 → close", () => {
    const r = new ActionResolver(cfg);
    const st = (v: number): ResolveState => ({ ...WB, ballSpeedMps: v });
    // drib.shield = ["^Z","DIR_ANY"], drib.close = ["^Z","DIR"]; нажатие = ^Z + направление (move).
    const c1 = r.resolve(frame(1, [], ["Z"], 100, 0), st(1.0));
    expect(types(c1)).toContain("drib.shield");
    expect(r.isShieldActive()).toBe(true);
    const c2 = r.resolve(frame(2, [], ["Z"], 100, 0), st(1.3));
    expect(types(c2)).toContain("drib.shield");
    expect(r.isShieldActive()).toBe(true);
    const c3 = r.resolve(frame(3, [], ["Z"], 100, 0), st(1.6));
    expect(types(c3)).toContain("drib.close");
    expect(r.isShieldActive()).toBe(false);
  });

  it("(6) def.clear при free+ownHalf vs def.pressure иначе", () => {
    const r = new ActionResolver(cfg);
    const clear = r.resolve(frame(1, ["D"]), { ...NB, ballState: "free", ownHalf: true });
    expect(types(clear)).toContain("def.clear");
    expect(types(clear)).not.toContain("def.pressure");
    const pressure = r.resolve(frame(2, ["D"]), { ...NB, ballState: "free", ownHalf: false });
    expect(types(pressure)).toContain("def.pressure");
    const pressure2 = r.resolve(frame(3, ["D"]), { ...NB, ballState: "held", ownHalf: true });
    expect(types(pressure2)).toContain("def.pressure");
  });

  it("(7) GK-фильтр: def.gk_rush только для role GK", () => {
    const r = new ActionResolver(cfg);
    const gk = r.resolve(frame(1, ["W"]), { ...NB, role: "GK" });
    expect(types(gk)).toContain("def.gk_rush");
    const r2 = new ActionResolver(cfg);
    const mid = r2.resolve(frame(1, ["W"]), { ...NB, role: "MID" });
    expect(types(mid)).not.toContain("def.gk_rush");
    expect(types(mid)).not.toContain("def.gk_rush_to_contain");
  });

  it("(8) penalty substate → set.paneka (приоритет penalty > setpiece)", () => {
    const r = new ActionResolver(cfg);
    const pen = r.resolve(frame(1, ["D"], ["Z"]), { ...WB, substate: "penalty", ballState: "dead" });
    expect(types(pen)).toContain("set.paneka");
    expect(types(pen)).not.toContain("set.driven");
    const r2 = new ActionResolver(cfg);
    const sp = r2.resolve(frame(1, ["D"], ["Z"]), { ...WB, substate: "setpiece", ballState: "dead" });
    expect(types(sp)).toContain("set.driven");
    expect(types(sp)).not.toContain("set.paneka");
    const r3 = new ActionResolver(cfg);
    const inPlay = r3.resolve(frame(1, ["D"], ["Z"]), { ...WB, substate: "normal", ballState: "free" });
    expect(types(inPlay).some((t) => t.indexOf("set.") === 0)).toBe(false);
  });
});
