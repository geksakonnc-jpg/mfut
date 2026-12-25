// meta/MatchHistory.ts — слой 3: история матчей и сериализация (JSON). Чистый TS без React/DOM/core.
// Map/Set не используются: только массивы и Record. max_records — из config/meta.json.
import type { MatchEvent } from "../shared/contracts";
import type { MetaSnapshot } from "./MetaStore";
import metaJson from "../config/meta.json";

export interface MatchRecord {
  id: string;
  cfgHash: string;
  seed: number;
  finalScore: [number, number];
  durationTicks: number;
  events: MatchEvent[];
  meta: MetaSnapshot;
}

const DEFAULT_MAX_RECORDS = 50;

/** Чтение history.max_records из config/meta.json. */
export function readMaxRecords(): number {
  const j = metaJson as { history?: { max_records?: unknown } };
  const v = j.history?.max_records;
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : DEFAULT_MAX_RECORDS;
}

export class MatchHistory {
  private records: MatchRecord[] = [];
  private readonly maxRecords: number;

  constructor(maxRecords?: number) {
    this.maxRecords = maxRecords ?? readMaxRecords();
  }

  push(record: MatchRecord): void {
    this.records.push(record);
    const excess = this.records.length - this.maxRecords;
    if (excess > 0) this.records.splice(0, excess);
  }

  list(): readonly MatchRecord[] {
    return this.records;
  }

  clear(): void {
    this.records = [];
  }

  toJSON(): string {
    return JSON.stringify({ records: this.records });
  }

  fromJSON(text: string): void {
    const parsed = JSON.parse(text) as { records?: unknown };
    const arr = Array.isArray(parsed?.records) ? (parsed.records as MatchRecord[]) : [];
    this.records = arr.slice(0, this.maxRecords);
  }
}
