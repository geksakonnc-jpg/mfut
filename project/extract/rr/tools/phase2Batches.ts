// tools/phase2Batches.ts — headless-харнесс Фазы 2 (режим C, детерминированные сиды).
// Запуск: npx vite-node tools/phase2Batches.ts -- [mirror|styles|difficulty|all] [matches]
// Метрики считаются только по MatchEvent[] + MatchState (клиент/сервер не задействованы).
import "../tests/setupTests";
import { writeFileSync } from "node:fs";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ImmutableConfig } from "../core/config/types";
import { MatchSim, botTick, createMatchState, type MatchOptions, type MatchState } from "../core/sim/MatchSim";
import type { MatchEvent, TeamId } from "../shared/contracts";
import { defaultConfigDir, loadConfigBundleFromDisk } from "./loadConfigBundle";

const cfg: ImmutableConfig = parseConfigBundle(loadConfigBundleFromDisk(defaultConfigDir())).cfg;
const DT = cfg.physics.fixed_dt;
const TICK_HZ = 1 / DT;

interface MatchMetrics {
  seed: number;
  format: "3v3" | "5v5";
  team0Style: string;
  team1Style: string;
  difficulty0: string;
  difficulty1: string;
  controlPreset: string;
  ticks: number;
  goals: [number, number];
  shots: [number, number];
  passes: [number, number];
  tackles: [number, number];
  turnovers: [number, number];
  possessionPct: number; // team0, по held-тикам
  stuckIncidents: number;
  gkGoals: number;
  ownGoals: number;
  firstShotSec: number | null;
  firstGoalSec: number | null;
  nanCount: number;
  fullTime: boolean;
}

function isFiniteNum(v: number): boolean {
  return Number.isFinite(v);
}

function checkNaN(state: MatchState): number {
  let bad = 0;
  if (!isFiniteNum(state.score[0]) || !isFiniteNum(state.score[1])) bad++;
  if (!isFiniteNum(state.ball.pos.x) || !isFiniteNum(state.ball.pos.y) || !isFiniteNum(state.ball.pos.z)) bad++;
  if (!isFiniteNum(state.ball.vel.x) || !isFiniteNum(state.ball.vel.y) || !isFiniteNum(state.ball.vel.z)) bad++;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (
      !isFiniteNum(p.pos.x) || !isFiniteNum(p.pos.y) || !isFiniteNum(p.pos.z) ||
      !isFiniteNum(p.vel.x) || !isFiniteNum(p.vel.z) || !isFiniteNum(p.yaw)
    ) {
      bad++;
    }
  }
  return bad;
}

function runMatch(seed: number, formatId: "3v3" | "5v5", opts: MatchOptions): MatchMetrics {
  const o: MatchOptions = { ...opts, seed, formatId };
  const sim = new MatchSim(cfg, o);
  let state = createMatchState(cfg, o);
  const teamOf: Record<number, TeamId> = {};
  const roleOf: Record<number, string> = {};
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    teamOf[p.id] = p.teamId;
    roleOf[p.id] = p.role;
  }
  const goals: [number, number] = [0, 0];
  const shots: [number, number] = [0, 0];
  const passes: [number, number] = [0, 0];
  const tackles: [number, number] = [0, 0];
  const turnovers: [number, number] = [0, 0];
  const possTicks: [number, number] = [0, 0];
  let stuckIncidents = 0;
  let stuckTicks = 0;
  let gkGoals = 0;
  let ownGoals = 0;
  let firstShotSec: number | null = null;
  let firstGoalSec: number | null = null;
  let nanCount = 0;
  let prevOwnerTeam: TeamId | undefined = undefined;
  let prevBallX = state.ball.pos.x;
  let prevBallZ = state.ball.pos.z;
  let guard = 0;
  const maxTicks = 60000;

  while (state.phase !== "full_time" && guard < maxTicks) {
    const bot = botTick(state, cfg, o);
    const res = sim.step(state, bot.cmds, bot.moves);
    state = res.state;
    guard++;
    const inPlay = state.phase === "in_play";

    if (guard % 15 === 0) nanCount += checkNaN(state);

    const events: MatchEvent[] = res.events;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === "goal") {
        const scoringTeam = ev.data.teamId;
        goals[scoringTeam]++;
        if (firstGoalSec === null) firstGoalSec = state.clock.inPlayTicks / TICK_HZ;
        const scorerId = ev.data.scorerId;
        if (scorerId !== null && scorerId !== undefined) {
          const st = teamOf[scorerId];
          if (st !== undefined && st !== scoringTeam) ownGoals++;
          if (roleOf[scorerId] === "GK") gkGoals++;
        }
      } else if (ev.type === "shot" && ev.teamId !== undefined) {
        shots[ev.teamId]++;
        if (firstShotSec === null) firstShotSec = state.clock.inPlayTicks / TICK_HZ;
      } else if (ev.type === "pass" && ev.teamId !== undefined) {
        passes[ev.teamId]++;
      } else if (ev.type === "tackle") {
        let team: TeamId | undefined = ev.teamId;
        if (team === undefined && ev.data !== undefined) team = teamOf[ev.data.tacklerId];
        if (team !== undefined) tackles[team]++;
      }
    }

    if (inPlay) {
      const b = state.ball;
      if (b.state === "held" && b.ownerId !== undefined) {
        const ownerTeam = teamOf[b.ownerId];
        if (ownerTeam !== undefined) {
          possTicks[ownerTeam]++;
          if (prevOwnerTeam !== undefined && prevOwnerTeam !== ownerTeam) turnovers[prevOwnerTeam]++;
          prevOwnerTeam = ownerTeam;
        }
      }
      const dx = b.pos.x - prevBallX;
      const dz = b.pos.z - prevBallZ;
      prevBallX = b.pos.x;
      prevBallZ = b.pos.z;
      if (dx * dx + dz * dz < 0.02 * 0.02) {
        stuckTicks++;
        if (stuckTicks === Math.round(5 * TICK_HZ)) stuckIncidents++;
      } else {
        stuckTicks = 0;
      }
    } else {
      prevOwnerTeam = undefined;
      prevBallX = state.ball.pos.x;
      prevBallZ = state.ball.pos.z;
      stuckTicks = 0;
    }
  }

  const heldTotal = possTicks[0] + possTicks[1];
  const possessionPct = heldTotal > 0 ? (possTicks[0] / heldTotal) * 100 : 50;
  return {
    seed,
    format: formatId,
    team0Style: opts.aiStyles ? opts.aiStyles[0] : "auto",
    team1Style: opts.aiStyles ? opts.aiStyles[1] : "auto",
    difficulty0: opts.aiDifficulties ? opts.aiDifficulties[0] : (opts.aiDifficulty ?? "normal"),
    difficulty1: opts.aiDifficulties ? opts.aiDifficulties[1] : (opts.aiDifficulty ?? "normal"),
    controlPreset: opts.controlPreset ?? "standard",
    ticks: guard,
    goals: [state.score[0], state.score[1]],
    shots,
    passes,
    tackles,
    turnovers,
    possessionPct,
    stuckIncidents,
    gkGoals,
    ownGoals,
    firstShotSec,
    firstGoalSec,
    nanCount,
    fullTime: state.phase === "full_time",
  };
}

interface Aggregate {
  label: string;
  format: string;
  matches: number;
  fullTime: number;
  wins0: number;
  wins1: number;
  draws: number;
  winrate0Pct: number; // среди результативных матчей
  drawPct: number;
  avgGoals0: number;
  avgGoals1: number;
  avgTotalGoals: number;
  avgPossession0Pct: number;
  avgShots0: number;
  avgShots1: number;
  avgPasses0: number;
  avgPasses1: number;
  avgTackles0: number;
  avgTackles1: number;
  avgTurnovers0: number;
  avgTurnovers1: number;
  stuckTotal: number;
  gkGoalsTotal: number;
  ownGoalsTotal: number;
  avgFirstShotSec: number | null;
  avgFirstGoalSec: number | null;
  scoreDistribution: Record<string, number>;
  nanCount: number;
}

function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < nums.length; i++) s += nums[i];
  return s / nums.length;
}

function aggregate(label: string, format: string, list: MatchMetrics[]): Aggregate {
  let wins0 = 0;
  let wins1 = 0;
  let draws = 0;
  let g0 = 0;
  let g1 = 0;
  let poss = 0;
  let stuck = 0;
  let gk = 0;
  let og = 0;
  let nan = 0;
  let fullTime = 0;
  let s0 = 0;
  let s1 = 0;
  let p0 = 0;
  let p1 = 0;
  let t0 = 0;
  let t1 = 0;
  let to0 = 0;
  let to1 = 0;
  const firstShots: number[] = [];
  const firstGoals: number[] = [];
  const dist: Record<string, number> = {};
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (m.fullTime) fullTime++;
    if (m.goals[0] > m.goals[1]) wins0++;
    else if (m.goals[1] > m.goals[0]) wins1++;
    else draws++;
    g0 += m.goals[0];
    g1 += m.goals[1];
    poss += m.possessionPct;
    stuck += m.stuckIncidents;
    gk += m.gkGoals;
    og += m.ownGoals;
    nan += m.nanCount;
    s0 += m.shots[0];
    s1 += m.shots[1];
    p0 += m.passes[0];
    p1 += m.passes[1];
    t0 += m.tackles[0];
    t1 += m.tackles[1];
    to0 += m.turnovers[0];
    to1 += m.turnovers[1];
    if (m.firstShotSec !== null) firstShots.push(m.firstShotSec);
    if (m.firstGoalSec !== null) firstGoals.push(m.firstGoalSec);
    const key = m.goals[0] + "-" + m.goals[1];
    dist[key] = (dist[key] ?? 0) + 1;
  }
  const n = list.length;
  const decisive = wins0 + wins1;
  return {
    label,
    format,
    matches: n,
    fullTime,
    wins0,
    wins1,
    draws,
    winrate0Pct: decisive > 0 ? (wins0 / decisive) * 100 : 50,
    drawPct: n > 0 ? (draws / n) * 100 : 0,
    avgGoals0: g0 / n,
    avgGoals1: g1 / n,
    avgTotalGoals: (g0 + g1) / n,
    avgPossession0Pct: poss / n,
    avgShots0: s0 / n,
    avgShots1: s1 / n,
    avgPasses0: p0 / n,
    avgPasses1: p1 / n,
    avgTackles0: t0 / n,
    avgTackles1: t1 / n,
    avgTurnovers0: to0 / n,
    avgTurnovers1: to1 / n,
    stuckTotal: stuck,
    gkGoalsTotal: gk,
    ownGoalsTotal: og,
    avgFirstShotSec: firstShots.length > 0 ? avg(firstShots) : null,
    avgFirstGoalSec: firstGoals.length > 0 ? avg(firstGoals) : null,
    scoreDistribution: dist,
    nanCount: nan,
  };
}

const args = process.argv.slice(2);
const mode = args[0] ?? "mirror";
const defaultMatches = 200;

function mirrorBatch(n: number, seedBase: number): { runs: MatchMetrics[]; aggs: Aggregate[] } {
  const formats: Array<"3v3" | "5v5"> = ["3v3", "5v5"];
  const runs: MatchMetrics[] = [];
  const aggs: Aggregate[] = [];
  for (let f = 0; f < formats.length; f++) {
    const formatId = formats[f];
    const list: MatchMetrics[] = [];
    for (let i = 0; i < n; i++) {
      const seed = seedBase + i;
      const m = runMatch(seed, formatId, { aiStyles: ["tiki_taka", "tiki_taka"], aiDifficulty: "normal", controlPreset: "standard" });
      list.push(m);
    }
    runs.push(...list);
    aggs.push(aggregate("mirror tiki_taka vs tiki_taka", formatId, list));
  }
  return { runs, aggs };
}

function stylesBatch(n: number): { runs: MatchMetrics[]; aggs: Aggregate[] } {
  // 2.2: 2 стиля × 1 пресет (controlPreset=standard, difficulty=normal), все неупорядоченные пары.
  const styles = ["tiki_taka", "counter"];
  const formats: Array<"3v3" | "5v5"> = ["3v3", "5v5"];
  const runs: MatchMetrics[] = [];
  const aggs: Aggregate[] = [];
  let seed = 200000;
  for (let f = 0; f < formats.length; f++) {
    const formatId = formats[f];
    for (let a = 0; a < styles.length; a++) {
      for (let b = a; b < styles.length; b++) {
        const list: MatchMetrics[] = [];
        for (let i = 0; i < n; i++) {
          const m = runMatch(seed++, formatId, {
            aiStyles: [styles[a], styles[b]],
            aiDifficulty: "normal",
            controlPreset: "standard",
          });
          list.push(m);
        }
        runs.push(...list);
        aggs.push(aggregate(styles[a] + " vs " + styles[b], formatId, list));
      }
    }
  }
  return { runs, aggs };
}

function difficultyBatch(n: number): { runs: MatchMetrics[]; aggs: Aggregate[] } {
  const diffs = ["easy", "normal", "hard"];
  const formats: Array<"3v3" | "5v5"> = ["3v3", "5v5"];
  const runs: MatchMetrics[] = [];
  const aggs: Aggregate[] = [];
  let seed = 300000;
  for (let f = 0; f < formats.length; f++) {
    const formatId = formats[f];
    for (let d = 0; d < diffs.length; d++) {
      const list: MatchMetrics[] = [];
      for (let i = 0; i < n; i++) {
        const m = runMatch(seed++, formatId, {
          aiStyles: ["tiki_taka", "tiki_taka"],
          aiDifficulty: diffs[d] as "easy" | "normal" | "hard",
          controlPreset: "standard",
        });
        list.push(m);
      }
      runs.push(...list);
      aggs.push(aggregate("difficulty " + diffs[d] + " (both teams)", formatId, list));
    }
  }
  return { runs, aggs };
}

function fmt(v: number, digits = 2): string {
  return v.toFixed(digits);
}

function printAgg(a: Aggregate): void {
  console.log(
    [
      a.label,
      a.format,
      "n=" + a.matches,
      "ft=" + a.fullTime,
      "W0=" + a.wins0,
      "W1=" + a.wins1,
      "D=" + a.draws,
      "win0%=" + fmt(a.winrate0Pct, 1),
      "draw%=" + fmt(a.drawPct, 1),
      "goals=" + fmt(a.avgGoals0) + "/" + fmt(a.avgGoals1),
      "poss0%=" + fmt(a.avgPossession0Pct, 1),
      "shots=" + fmt(a.avgShots0) + "/" + fmt(a.avgShots1),
      "passes=" + fmt(a.avgPasses0) + "/" + fmt(a.avgPasses1),
      "tackles=" + fmt(a.avgTackles0) + "/" + fmt(a.avgTackles1),
      "turnovers=" + fmt(a.avgTurnovers0) + "/" + fmt(a.avgTurnovers1),
      "stuck=" + a.stuckTotal,
      "gkGoals=" + a.gkGoalsTotal,
      "ownGoals=" + a.ownGoalsTotal,
      "firstShot=" + (a.avgFirstShotSec === null ? "n/a" : fmt(a.avgFirstShotSec, 1)),
      "firstGoal=" + (a.avgFirstGoalSec === null ? "n/a" : fmt(a.avgFirstGoalSec, 1)),
      "nan=" + a.nanCount,
      "scores=" + JSON.stringify(a.scoreDistribution),
    ].join(" | "),
  );
}

const t0 = Date.now();
const outDir = "tools/phase2_out";
if (mode === "bench") {
  const n = Number(args[1] ?? 1);
  const r = mirrorBatch(n, 100000);
  for (const a of r.aggs) printAgg(a);
  console.log("ticks/match sample:", r.runs.slice(0, 2).map((m) => m.ticks).join(","));
} else if (mode === "mirror" || mode === "mirror2") {
  const n = Number(args[1] ?? defaultMatches);
  const seedBase = mode === "mirror2" ? 150000 : 100000;
  const r = mirrorBatch(n, seedBase);
  for (const a of r.aggs) printAgg(a);
  writeFileSync(outDir + "/" + mode + ".json", JSON.stringify(r, null, 2));
} else if (mode === "styles") {
  const n = Number(args[1] ?? 100);
  const r = stylesBatch(n);
  for (const a of r.aggs) printAgg(a);
  writeFileSync(outDir + "/styles.json", JSON.stringify(r, null, 2));
} else if (mode === "difficulty") {
  const n = Number(args[1] ?? 30);
  const r = difficultyBatch(n);
  for (const a of r.aggs) printAgg(a);
  writeFileSync(outDir + "/difficulty.json", JSON.stringify(r, null, 2));
} else if (mode === "all") {
  const mirrorN = Number(args[1] ?? defaultMatches);
  const stylesN = Number(args[2] ?? 100);
  const diffN = Number(args[3] ?? 30);
  const mirror = mirrorBatch(mirrorN, 100000);
  for (const a of mirror.aggs) printAgg(a);
  const styles = stylesBatch(stylesN);
  for (const a of styles.aggs) printAgg(a);
  const diff = difficultyBatch(diffN);
  for (const a of diff.aggs) printAgg(a);
  writeFileSync(outDir + "/all.json", JSON.stringify({ mirror, styles, difficulty: diff }, null, 2));
} else {
  console.error("unknown mode:", mode);
  process.exit(1);
}
console.log("elapsed_ms=" + (Date.now() - t0));
