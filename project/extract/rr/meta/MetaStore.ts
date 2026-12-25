// meta/MetaStore.ts — слой 3: мета-статистика матча (владение, удары, xG, фолы, оценка added time).
// Чистый TS без React/DOM/core. Map/Set не используются (сериализация через JSON.stringify тривиальна).
// xG считается ВНЕ ядра (оценка для дисплея); added time — оценка по коэффициентам config/meta.json.
import type { MatchEvent, MatchEventType, MatchSnapshot } from "../shared/contracts";
import metaJson from "../config/meta.json";

export interface MetaSnapshot {
  possession: [number, number];
  shots: [number, number];
  shotsOnTarget: [number, number];
  xg: [number, number];
  fouls: [number, number];
  addedTimeEstimateSec: number;
  advantageActive: boolean;
}

export interface MetaConfig {
  added_time: { goal_sec: number; foul_sec: number; out_sec: number; penalty_sec: number };
  xg: { base: number; distance_decay_m: number; angle_weight: number };
}

const DEFAULT_CFG: MetaConfig = {
  added_time: { goal_sec: 0.5, foul_sec: 0.15, out_sec: 0.2, penalty_sec: 0.5 },
  xg: { base: 0.05, distance_decay_m: 18.0, angle_weight: 0.5 },
};

function num(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

/** Чтение rules.added_time и xg.model из config/meta.json. */
export function readMetaConfig(): MetaConfig {
  const j = metaJson as { rules?: { added_time?: Record<string, unknown> }; xg?: { model?: Record<string, unknown> } };
  const at = j.rules?.added_time ?? {};
  const xg = j.xg?.model ?? {};
  return {
    added_time: {
      goal_sec: num(at["goal_sec"], DEFAULT_CFG.added_time.goal_sec),
      foul_sec: num(at["foul_sec"], DEFAULT_CFG.added_time.foul_sec),
      out_sec: num(at["out_sec"], DEFAULT_CFG.added_time.out_sec),
      penalty_sec: num(at["penalty_sec"], DEFAULT_CFG.added_time.penalty_sec),
    },
    xg: {
      base: num(xg["base"], DEFAULT_CFG.xg.base),
      distance_decay_m: num(xg["distance_decay_m"], DEFAULT_CFG.xg.distance_decay_m),
      angle_weight: num(xg["angle_weight"], DEFAULT_CFG.xg.angle_weight),
    },
  };
}

/** Простая оценка xG вне ядра: ближе к воротам/центру → выше. Детерминировано. */
export function estimateXg(ev: MatchEvent, cfg: MetaConfig): number {
  const x = Math.abs(ev.pos.x);
  const z = Math.abs(ev.pos.z);
  const d = Math.sqrt(x * x + z * z);
  const distFactor = Math.max(0, 1 - d / cfg.xg.distance_decay_m);
  const v = cfg.xg.base + cfg.xg.angle_weight * distFactor;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Секунды added time (оценка для дисплея) за событие типа. */
export function addedSecForEvent(type: MatchEventType, cfg: MetaConfig): number {
  switch (type) {
    case "goal":
      return cfg.added_time.goal_sec;
    case "foul":
      return cfg.added_time.foul_sec;
    case "penalty":
      return cfg.added_time.penalty_sec;
    case "out_touch":
    case "out_goal_left":
    case "out_goal_right":
    case "goal_kick":
      return cfg.added_time.out_sec;
    default:
      return 0;
  }
}

export class MetaStore {
  private possessionTicks: [number, number] = [0, 0];
  private inPlayTicks = 0;
  private shots: [number, number] = [0, 0];
  private shotsOnTarget: [number, number] = [0, 0];
  private xg: [number, number] = [0, 0];
  private fouls: [number, number] = [0, 0];
  private addedTimeEstimateSec = 0;
  private advantageActive = false;
  private readonly cfg: MetaConfig;

  constructor(cfg?: MetaConfig) {
    this.cfg = cfg ?? readMetaConfig();
  }

  onSnapshot(s: MatchSnapshot): void {
    if (s.phase !== "in_play") return;
    this.inPlayTicks += 1;
    const t = s.ball.lastTouchTeamId;
    if (t === 0) this.possessionTicks[0] += 1;
    else if (t === 1) this.possessionTicks[1] += 1;
  }

  onEvent(e: MatchEvent): void {
    const team = e.teamId;
    switch (e.type) {
      case "shot":
        if (team === 0 || team === 1) {
          this.shots[team] += 1;
          this.xg[team] += estimateXg(e, this.cfg);
        }
        break;
      case "goal":
        if (team === 0 || team === 1) this.shotsOnTarget[team] += 1;
        break;
      case "foul":
        if (team === 0 || team === 1) this.fouls[team] += 1;
        break;
      default:
        break;
    }
    this.addedTimeEstimateSec += addedSecForEvent(e.type, this.cfg);
  }

  snapshot(): MetaSnapshot {
    const denom = this.inPlayTicks > 0 ? this.inPlayTicks : 1;
    return {
      possession: [this.possessionTicks[0] / denom, this.possessionTicks[1] / denom],
      shots: [this.shots[0], this.shots[1]],
      shotsOnTarget: [this.shotsOnTarget[0], this.shotsOnTarget[1]],
      xg: [this.xg[0], this.xg[1]],
      fouls: [this.fouls[0], this.fouls[1]],
      addedTimeEstimateSec: this.addedTimeEstimateSec,
      advantageActive: this.advantageActive,
    };
  }

  /** Ядро не передаёт состояние преимущества через замороженный контракт — выставляется клиентом явно. */
  setAdvantageActive(active: boolean): void {
    this.advantageActive = active;
  }

  reset(): void {
    this.possessionTicks = [0, 0];
    this.inPlayTicks = 0;
    this.shots = [0, 0];
    this.shotsOnTarget = [0, 0];
    this.xg = [0, 0];
    this.fouls = [0, 0];
    this.addedTimeEstimateSec = 0;
    this.advantageActive = false;
  }
}
