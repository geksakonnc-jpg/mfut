// tests/bench.step.test.ts — бенчмарк p99 stepBall на 10 000 тиков (цель ≤ 0.3 мс).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import { parseConfigBundle } from "../core/config/ConfigLoader";
import type { ConfigBundle, ImmutableConfig } from "../core/config/types";
import { makeBall, stepBall } from "../core/physics/stepBall";
import type { BallEnv, BallState, PlaneCollider } from "../core/physics/types";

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

const N = 10000;
const WARMUP = 1000;
const P99_LIMIT_MS = 0.3;

function freshBall(): BallState {
  return makeBall({ x: 0, y: cfg.physics.ball.R, z: 0 }, { x: 12, y: 1.5, z: 4 }, { x: 0, y: 0, z: 30 });
}

describe("bench stepBall", () => {
  it(`p99 stepBall ≤ ${P99_LIMIT_MS} мс на ${N} тиках`, () => {
    const planes: PlaneCollider[] = [{ n: { x: 0, y: 1, z: 0 }, d: 0, surfaceId: "grass_dry", kind: "ground" }];
    const env: BallEnv = {
      cfg: cfg.physics,
      surfaces: cfg.surfaces,
      surfaceId: "grass_dry",
      planes,
      spheres: [],
      dt: cfg.physics.fixed_dt,
    };
    let ball = freshBall();
    // Прогрев.
    for (let i = 0; i < WARMUP; i++) {
      const r = stepBall(ball, { ...env, tSec: i * cfg.physics.fixed_dt });
      ball = r.ball;
      if (i % 300 === 299) ball = freshBall();
    }

    const samples: number[] = [];
    ball = freshBall();
    const dt = cfg.physics.fixed_dt;
    for (let i = 0; i < N; i++) {
      if (i % 300 === 299) ball = freshBall();
      const t0 = performance.now();
      const r = stepBall(ball, { ...env, tSec: i * dt });
      const t1 = performance.now();
      ball = r.ball;
      samples.push(t1 - t0);
    }
    samples.sort((a, b) => a - b);
    const p50 = samples[Math.floor(N * 0.5)];
    const p99 = samples[Math.min(N - 1, Math.floor(N * 0.99))];
    const max = samples[N - 1];
    console.log(`bench stepBall: p50=${p50.toFixed(5)}ms p99=${p99.toFixed(5)}ms max=${max.toFixed(5)}ms (N=${N})`);
    expect(Number.isFinite(p99)).toBe(true);
    expect(p99).toBeLessThanOrEqual(P99_LIMIT_MS);
  });
});
