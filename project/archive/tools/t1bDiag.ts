// tools/t1bDiag.ts — диагностика T1b: откуда берётся асимметрия в зеркальных матчах
// (дефолтные стили, одинаковый difficulty). Замеряет локализацию перекоса:
//   1) спорные подборы (кто реально ближе к мячу vs кто забрал) — порядок обработки;
//   2) первый касание после кикоффа/сброса;
//   3) зональное владение (своя атака/центр/своя зона);
//   4) удары по зонам;   5) исходы релизов мяча (удержание/GK-пас: удержал vs потерял);
//   6) агрегаты: голы/удары/пасы/владение.
// Запуск: npx vite-node tools/t1bDiag.ts -- [matchesPerFormat]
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
const HALF_X = cfg.match.field.half_x;

interface ContestAgg {
  cleanWin: [number, number]; // победитель был строго ближе
  equalWon: [number, number]; // дистанции равны (|d0-d1|<=5см) — кто забрал
  stealWrong: [number, number]; // stealWrong[t] = team t забрал, хотя БЛИЖЕ был opponent
  total: number;
}
interface FormatAgg {
  matches: number;
  fullTime: number;
  contests: ContestAgg;
  firstTouchAfterKickoff: [number, number]; // первый подбор в окне3с после кикоффа
  possessionTicks: [number, number];
  zonePoss: { t0: [number, number, number]; t1: [number, number, number] }; // [атака, центр, своя]
  shots: [number, number];
  shotsByZone: { t0: [number, number, number]; t1: [number, number, number] };
  goals: [number, number];
  passes: [number, number];
  releases: [number, number]; // held→free в in_play по команде владельца
  releaseRetain: [number, number]; // после релиза мяч забрала ЖЕ команда (в течение окна)
  releaseTurn: [number, number]; // забрал соперник
  gkPasses: [number, number]; // релизы с passTargetId (GK-пас/пасс)
  forcedReleases: [number, number]; // таймаут-удержания
}

function freshAgg(): FormatAgg {
  return {
    matches: 0,
    fullTime: 0,
    contests: { cleanWin: [0, 0], equalWon: [0, 0], stealWrong: [0, 0], total: 0 },
    firstTouchAfterKickoff: [0, 0],
    possessionTicks: [0, 0],
    zonePoss: { t0: [0, 0, 0], t1: [0, 0, 0] },
    shots: [0, 0],
    shotsByZone: { t0: [0, 0, 0], t1: [0, 0, 0] },
    goals: [0, 0],
    passes: [0, 0],
    releases: [0, 0],
    releaseRetain: [0, 0],
    releaseTurn: [0, 0],
    gkPasses: [0, 0],
    forcedReleases: [0, 0],
  };
}

// зона относительно атаки команды: 0=атака, 1=центр, 2=своя
function zoneOf(team: TeamId, x: number): 0 | 1 | 2 {
  const third = HALF_X / 3;
  if (team === 0) return x > third ? 0 : x < -third ? 2 : 1;
  return x < -third ? 0 : x > third ? 2 : 1;
}

function nearestByTeam(state: MatchState, ballX: number, ballZ: number): [number, number] {
  let d0 = Infinity;
  let d1 = Infinity;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    const dx = p.pos.x - ballX;
    const dz = p.pos.z - ballZ;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (p.teamId === 0) { if (d < d0) d0 = d; } else if (d < d1) d1 = d;
  }
  return [d0, d1];
}

function runMatch(seed: number, formatId: "3v3" | "5v5", agg: FormatAgg): void {
  const o: MatchOptions = { seed, formatId }; // дефолтные стили/сложности — зеркало
  const sim = new MatchSim(cfg, o);
  let state = createMatchState(cfg, o);
  const teamOf: Record<number, TeamId> = {};
  for (let i = 0; i < state.players.length; i++) teamOf[state.players[i].id] = state.players[i].teamId;

  let prevState = state.ball.state as string;
  let prevOwnerId = state.ball.ownerId;
  let prevHoldTicks = state.ball.holdTicks ?? 0;
  let kickoffWindow = 0; // тики окна первого касания после кикоффа
  let releaseWindow: { team: TeamId; ticks: number } | null = null;
  let guard = 0;
  const maxTicks = 60000;

  while (state.phase !== "full_time" && guard < maxTicks) {
    const bot = botTick(state, cfg, o);
    const res = sim.step(state, bot.cmds, bot.moves);
    const prevPhase = state.phase;
    state = res.state;
    guard++;

    for (let i = 0; i < res.events.length; i++) {
      const ev: MatchEvent = res.events[i];
      if (ev.type === "kickoff") kickoffWindow = Math.round(3 * TICK_HZ);
      else if (ev.type === "shot" && ev.teamId !== undefined) {
        agg.shots[ev.teamId]++;
        const z = zoneOf(ev.teamId, ev.pos.x);
        if (ev.teamId === 0) agg.shotsByZone.t0[z]++; else agg.shotsByZone.t1[z]++;
      } else if (ev.type === "goal" && ev.data !== undefined && ev.data.teamId !== undefined) {
        agg.goals[ev.data.teamId as number]++;
      } else if (ev.type === "pass" && ev.teamId !== undefined) {
        agg.passes[ev.teamId]++;
      }
    }

    const now = state.ball.state as string;
    const nowOwner = state.ball.ownerId;
    const inPlay = state.phase === "in_play";

    // ── подбор: free/sleeping → held ──
    if (prevState !== "held" && now === "held" && nowOwner !== undefined) {
      const ownerTeam = teamOf[nowOwner];
      if (ownerTeam !== undefined && inPlay && prevPhase === "in_play") {
        const [d0, d1] = nearestByTeam(state, state.ball.pos.x, state.ball.pos.z);
        agg.contests.total++;
        const EPS = 0.05;
        const ownerD = ownerTeam === 0 ? d0 : d1;
        const otherD = ownerTeam === 0 ? d1 : d0;
        if (Math.abs(d0 - d1) <= EPS) agg.contests.equalWon[ownerTeam]++;
        else if (otherD < ownerD - EPS) agg.contests.stealWrong[ownerTeam]++;
        else agg.contests.cleanWin[ownerTeam]++;
      }
      if (kickoffWindow > 0) {
        agg.firstTouchAfterKickoff[ownerTeam ?? 0]++;
        kickoffWindow = 0;
      }
      // исход окна релиза
      if (releaseWindow !== null) {
        if (ownerTeam === releaseWindow.team) agg.releaseRetain[releaseWindow.team]++;
        else agg.releaseTurn[releaseWindow.team]++;
        releaseWindow = null;
      }
    }

    // ── релиз: held → free в in_play (не сброс-гол/аут) ──
    if (prevState === "held" && now !== "held" && inPlay && prevOwnerId !== undefined) {
      const t = teamOf[prevOwnerId];
      if (t !== undefined) {
        agg.releases[t]++;
        if (state.ball.passTargetId !== undefined) agg.gkPasses[t]++;
        else if (prevHoldTicks > 300) agg.forcedReleases[t]++;
        releaseWindow = { team: t, ticks: Math.round(1.5 * TICK_HZ) };
      }
    }
    if (releaseWindow !== null) {
      releaseWindow.ticks--;
      if (releaseWindow.ticks <= 0) releaseWindow = null;
    }
    if (kickoffWindow > 0) kickoffWindow--;

    // ── владение/зоны ──
    if (inPlay && now === "held" && nowOwner !== undefined) {
      const t = teamOf[nowOwner];
      if (t !== undefined) {
        agg.possessionTicks[t]++;
        const z = zoneOf(t, state.ball.pos.x);
        if (t === 0) agg.zonePoss.t0[z]++; else agg.zonePoss.t1[z]++;
      }
    }

    prevState = now;
    prevOwnerId = nowOwner;
    prevHoldTicks = state.ball.holdTicks ?? 0;
  }

  agg.matches++;
  if (state.phase === "full_time") agg.fullTime++;
}

const N = Number(process.argv[2] ?? 20);
const formats: Array<"3v3" | "5v5"> = ["3v3", "5v5"];
const out: Record<string, FormatAgg> = {};

for (const f of formats) {
  const agg = freshAgg();
  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    runMatch(700000 + i, f, agg);
    if ((i + 1) % 5 === 0) console.log(`[${f}] ${i + 1}/${N} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  out[f] = agg;
}

writeFileSync("tools/phase2_out/t1bDiag.json", JSON.stringify(out, null, 1));

function pct(a: number, b: number): string {
  const s = a + b;
  return s > 0 ? `${((a / s) * 100).toFixed(1)}%` : "n/a";
}
for (const f of formats) {
  const a = out[f];
  const c = a.contests;
  const held = a.possessionTicks[0] + a.possessionTicks[1];
  console.log(`\n===== ${f} (${a.matches} матчей, полных: ${a.fullTime}) =====`);
  console.log(`Подборы всего: ${c.total} | чистые победы: ${c.cleanWin[0]}:${c.cleanWin[1]} | равные (кто забрал): ${c.equalWon[0]}:${c.equalWon[1]} | СПОРЫ ПРОИГРАННЫЙ БЫЛ БЛИЖЕ: team0 забрал при ближнем team1 = ${c.stealWrong[0]}, обратно = ${c.stealWrong[1]}`);
  console.log(`Первое касание после кикоффа: ${a.firstTouchAfterKickoff[0]}:${a.firstTouchAfterKickoff[1]}`);
  console.log(`Владение: ${pct(a.possessionTicks[0], a.possessionTicks[1])} (ticks ${a.possessionTicks[0]}:${a.possessionTicks[1]})`);
  console.log(`Зоны владения team0 [атака,центр,своя]: ${a.zonePoss.t0.join(",")} | team1: ${a.zonePoss.t1.join(",")}`);
  console.log(`Голы: ${a.goals[0]}:${a.goals[1]} | удары: ${a.shots[0]}:${a.shots[1]} | пасы: ${a.passes[0]}:${a.passes[1]}`);
  console.log(`Удары по зонам team0: ${a.shotsByZone.t0.join(",")} | team1: ${a.shotsByZone.t1.join(",")}`);
  console.log(`Релизы: ${a.releases[0]}:${a.releases[1]} | удержал: ${a.releaseRetain[0]}:${a.releaseRetain[1]} | потерял: ${a.releaseTurn[0]}:${a.releaseTurn[1]} | GK-пасы: ${a.gkPasses[0]}:${a.gkPasses[1]} | таймаут: ${a.forcedReleases[0]}:${a.forcedReleases[1]}`);
}
console.log("\nt1bDiag: tools/phase2_out/t1bDiag.json");
