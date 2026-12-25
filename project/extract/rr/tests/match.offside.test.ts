// tests/match.offside.test.ts — офсайд: только 11v11 + rule_set.offside_enabled true; lineX; допуск +0.15; offsideAiAvoidance.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ConfigBundle, FormatConfig, ImmutableConfig, RuleSetConfig } from "../core/config/types";
import { parseConfigBundle, resolveFormat } from "../core/config/ConfigLoader";
import {
  OFFSIDE_OUTFIELD_PLAYERS_11,
  OFFSIDE_TOLERANCE_M,
  isPlayerOffside,
  offsideAiAvoidance,
  offsideCheck,
  offsideLineX,
} from "../core/match/offside";
import type { OffsidePlayer } from "../core/match/offside";

const CFG_DIR = join(process.cwd(), "config");
function loadCfg(): ImmutableConfig {
  const b: ConfigBundle = {};
  for (const n of ["physics.json", "surfaces.json", "player.json", "match.json", "manifest.json"]) {
    b[n] = JSON.parse(readFileSync(join(CFG_DIR, n), "utf8")) as unknown;
  }
  return parseConfigBundle(b).cfg;
}
const cfg = loadCfg();
const f11 = resolveFormat(cfg, "11v11");
const f3 = resolveFormat(cfg, "3v3");
if (f11 === undefined || f3 === undefined) throw new Error("resolveFormat failed");
const fmt11: FormatConfig = f11.format;
const rule11: RuleSetConfig = f11.ruleSet;
const fmt3: FormatConfig = f3.format;
const rule3: RuleSetConfig = f3.ruleSet;

function p(id: number, teamId: 0 | 1, x: number, z = 0, role = "DEF"): OffsidePlayer {
  return { id, teamId, pos: { x, y: 0, z }, role };
}

// Атака team 0 в +X (ворота соперника на +X). Защитники team 1: GK на 50, два защитника на 40 и 35 → предпоследний = 40.
// Вратарь соперника дальше всех (50) → предпоследний = 40. Мяч у партнёра на x=10.
const defenders: OffsidePlayer[] = [p(1, 1, 50, 0, "GK"), p(2, 1, 40, -10), p(3, 1, 35, 10)];
const mate = p(9, 0, 10, 0, "MID");
const teammates: OffsidePlayer[] = [mate];
const ballPos = { x: 10, y: 0.11, z: 0 };

describe("offside — Волна 4 (офсайд 11v11)", () => {
  it("(1) 11v11 + offside_enabled=true: атакующий за предпоследним защитником и впереди мяча и за серединой → offside=true, lineX=40", () => {
    expect(OFFSIDE_OUTFIELD_PLAYERS_11).toBe(11);
    expect(fmt11.outfield_players).toBe(11);
    expect(rule11["offside_enabled"]).toBe(true);
    const attacker = p(10, 0, 45, 0, "FWD");
    const line = offsideLineX(0, 1, [...teammates, attacker, ...defenders], ballPos, fmt11).lineX;
    expect(line).toBeCloseTo(40, 9);
    const r = isPlayerOffside(attacker, teammates, defenders, ballPos, 0, 1, fmt11, rule11);
    expect(r.offside).toBe(true);
    expect(r.lineX).toBeCloseTo(40, 9);
    expect(r.marginOut).toBeCloseTo(5, 9);
    // Мяч впереди предпоследнего (x=45) → линия = мяч 45; игрок на 44 — не офсайд.
    const lineBall = offsideLineX(0, 1, [...teammates, attacker, ...defenders], { x: 45, y: 0.11, z: 0 }, fmt11).lineX;
    expect(lineBall).toBeCloseTo(45, 9);
    const behindBall = isPlayerOffside(p(11, 0, 44.5, 0, "FWD"), teammates, defenders, { x: 45, y: 0.11, z: 0 }, 0, 1, fmt11, rule11);
    expect(behindBall.offside).toBe(false);
    // Защитники за серединой (x=-5, -10) и мяч на -8 → линия = середина 0; игрок на 1 — офсайд.
    const deepDef = [p(1, 1, 50, 0, "GK"), p(2, 1, -5, 0), p(3, 1, -10, 0)];
    const lineMid = offsideLineX(0, 1, [...teammates, ...deepDef], { x: -8, y: 0.11, z: 0 }, fmt11).lineX;
    expect(lineMid).toBeCloseTo(0, 9);
    expect(offsideCheck(p(10, 0, 1, 0, "FWD"), teammates, deepDef, { x: -8, y: 0.11, z: 0 }, 0, 1, fmt11, rule11).offside).toBe(true);
    // Зеркало: атака team 1 в -X (ворота team 0 на -X). Защитники team 0: GK -50, DEF -40, -35 → линия -40; атакующий на -45 — офсайд.
    const def0 = [p(1, 0, -50, 0, "GK"), p(2, 0, -40, 0), p(3, 0, -35, 0)];
    const att1 = p(20, 1, -45, 0, "FWD");
    const rMirror = isPlayerOffside(att1, [p(21, 1, -10, 0, "MID")], def0, { x: -10, y: 0.11, z: 0 }, 1, -1, fmt11, rule11);
    expect(rMirror.lineX).toBeCloseTo(-40, 9);
    expect(rMirror.offside).toBe(true);
    expect(rMirror.marginOut).toBeCloseTo(5, 9);
  });

  it("(2) не 11v11 (3v3) или offside_enabled=false → offside=false", () => {
    expect(fmt3.outfield_players).toBe(3);
    expect(rule3["offside_enabled"]).toBe(false);
    const attacker = p(10, 0, 45, 0, "FWD");
    // 3v3 + arcade_3v3: выключено форматом и правилом.
    const r3 = offsideCheck(attacker, teammates, defenders, ballPos, 0, 1, fmt3, rule3);
    expect(r3.offside).toBe(false);
    // 11v11, но rule_set.offside_enabled=false → выключено.
    const rOff = offsideCheck(attacker, teammates, defenders, ballPos, 0, 1, fmt11, { ...rule11, offside_enabled: false });
    expect(rOff.offside).toBe(false);
    // Формат без offside (копия 11v11 с offside=false) → выключено.
    const rFmt = offsideCheck(attacker, teammates, defenders, ballPos, 0, 1, { ...fmt11, offside: false }, rule11);
    expect(rFmt.offside).toBe(false);
  });

  it("(3) допуск +0.15 м: ровно на линии и на +0.15 → не офсайд; +0.16 → офсайд", () => {
    expect(OFFSIDE_TOLERANCE_M).toBe(0.15);
    // Линия = 40 (предпоследний защитник).
    const onLine = offsideCheck(p(10, 0, 40, 0, "FWD"), teammates, defenders, ballPos, 0, 1, fmt11, rule11);
    expect(onLine.offside).toBe(false);
    expect(onLine.marginOut).toBeCloseTo(0, 9);
    const plusTol = offsideCheck(p(10, 0, 40.15, 0, "FWD"), teammates, defenders, ballPos, 0, 1, fmt11, rule11);
    expect(plusTol.offside).toBe(false);
    expect(plusTol.marginOut).toBeCloseTo(0.15, 9);
    const overTol = offsideCheck(p(10, 0, 40.16, 0, "FWD"), teammates, defenders, ballPos, 0, 1, fmt11, rule11);
    expect(overTol.offside).toBe(true);
    expect(overTol.marginOut).toBeCloseTo(0.16, 9);
  });

  it("(4) offsideAiAvoidance: для атаки в +X возвращает targetX <= lineX + 0.15; если не в офсайде — текущая позиция", () => {
    const attacker = p(10, 0, 45, 2, "FWD");
    const av = offsideAiAvoidance(attacker, teammates, defenders, ballPos, 0, 1, fmt11, rule11);
    expect(av.offside).toBe(true);
    expect(av.lineX).toBeCloseTo(40, 9);
    expect(av.targetX).toBeLessThanOrEqual(av.lineX + OFFSIDE_TOLERANCE_M + 1e-12);
    expect(av.targetX).toBeCloseTo(40.15, 9);
    // Откат к targetX снимает офсайд.
    const after = offsideCheck({ ...attacker, pos: { x: av.targetX, y: 0, z: 2 } }, teammates, defenders, ballPos, 0, 1, fmt11, rule11);
    expect(after.offside).toBe(false);
    // Игрок не в офсайде → текущая позиция.
    const onside = p(12, 0, 39, 2, "FWD");
    const av2 = offsideAiAvoidance(onside, teammates, defenders, ballPos, 0, 1, fmt11, rule11);
    expect(av2.offside).toBe(false);
    expect(av2.targetX).toBe(39);
    // Зеркало (атака в -X): targetX >= lineX - 0.15.
    const def0 = [p(1, 0, -50, 0, "GK"), p(2, 0, -40, 0), p(3, 0, -35, 0)];
    const att1 = p(20, 1, -45, 0, "FWD");
    const avM = offsideAiAvoidance(att1, [p(21, 1, -10, 0, "MID")], def0, { x: -10, y: 0.11, z: 0 }, 1, -1, fmt11, rule11);
    expect(avM.offside).toBe(true);
    expect(avM.targetX).toBeGreaterThanOrEqual(avM.lineX - OFFSIDE_TOLERANCE_M - 1e-12);
  });
});
