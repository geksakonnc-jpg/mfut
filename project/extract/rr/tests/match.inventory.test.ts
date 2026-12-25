// tests/match.inventory.test.ts — M09-инвентарь (RULES_AUDIT §1/§2): post_r/net_depth/corner_flags.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseConfigBundle, resolveFormat } from "../core/config/ConfigLoader";
import type { ConfigBundle, ValidationError } from "../core/config/types";
import { cornerFlagPositions } from "../core/match/geometry";

const CFG_DIR = join(process.cwd(), "config");
const FILES = [
  "Controls.json", "physics.json", "surfaces.json", "player.json", "match.json",
  "weather.json", "stadiums.json", "feature_flags.json", "gameplay.json",
  "schema_meta.json", "manifest.json",
];

function loadCfg() {
  const b: ConfigBundle = {};
  for (const name of FILES) b[name] = JSON.parse(readFileSync(join(CFG_DIR, name), "utf8")) as unknown;
  return parseConfigBundle(b).cfg;
}

describe("M09-инвентарь: сечение штанг, сетка, угловые флажки (RULES_AUDIT §1/§2)", () => {
  const cfg = loadCfg();
  const e: ValidationError[] = [];

  it("(1) per-format post_r: 5v5-футзал 0.04 (Ø8 см), 11v11-IFAB 0.06 (Ø12 см)", () => {
    expect(cfg.match.formats["5v5"].post_r).toBeCloseTo(0.04, 6);
    expect(cfg.match.formats["11v11"].post_r).toBeCloseTo(0.06, 6);
    expect(cfg.match.formats["3v3"].post_r).toBeCloseTo(0.06, 6); // default общего goal.post_r
    const f5 = resolveFormat(cfg, "5v5", e);
    const f11 = resolveFormat(cfg, "11v11", e);
    expect(f5).toBeDefined();
    expect(f11).toBeDefined();
    expect(f5!.goal.post_r).toBeCloseTo(0.04, 6);
    expect(f11!.goal.post_r).toBeCloseTo(0.06, 6);
    // габариты формата при этом не пострадали
    expect(f5!.goal.width).toBe(5.0);
    expect(f11!.goal.width).toBe(7.32);
    expect(e.length).toBe(0);
  });

  it("(2) net_depth: конфиг-канон футзала ≥1.0 (глубина сетки-зоны)", () => {
    expect(cfg.match.goal.net_depth).toBeGreaterThanOrEqual(1.0);
    const f3 = resolveFormat(cfg, "3v3", e);
    expect(f3!.goal.net_depth).toBeCloseTo(cfg.match.goal.net_depth, 6);
  });

  it("(3) corner_flags: default true (IFAB обязателен); false → выкл", () => {
    expect(cfg.match.field.corner_flags).toBe(true);
    const off = { ...cfg.match.field, corner_flags: false };
    expect(cornerFlagPositions(off).length).toBe(0);
  });

  it("(4) cornerFlagPositions: ровно 4 угла, симметрия ±half, на границах поля", () => {
    const pos = cornerFlagPositions(cfg.match.field);
    expect(pos.length).toBe(4);
    const hx = cfg.match.field.half_x;
    const hz = cfg.match.field.half_z;
    const seen: Record<string, boolean> = {};
    for (const p of pos) {
      expect(Math.abs(Math.abs(p.x) - hx)).toBeLessThan(1e-9);
      expect(Math.abs(Math.abs(p.z) - hz)).toBeLessThan(1e-9);
      seen[p.x + ":" + p.z] = true;
    }
    expect(Object.keys(seen).length).toBe(4);
  });

  it("(5) schema_meta покрывает новые ключи", () => {
    const s = JSON.parse(readFileSync(join(CFG_DIR, "schema_meta.json"), "utf8")) as {
      fields: Record<string, unknown>;
      field_count: number;
    };
    for (const k of ["match.goal.net_depth", "match.field.corner_flags", "match.formats.*.post_r", "match.formats.5v5.post_r"]) {
      expect(s.fields[k], k).toBeDefined();
    }
    expect(s.field_count).toBe(Object.keys(s.fields).length);
  });
});
