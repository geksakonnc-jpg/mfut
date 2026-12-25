// tests/client.juice.test.ts — Client-2 (Волна 4): JuiceController + config/audio_map.json.
import { describe, expect, it } from "vitest";
import type { MatchEvent, Vec3 } from "../shared/contracts";
import { JuiceController, type JuiceOutputEx } from "../presentation/JuiceController";

const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

function ev<T extends MatchEvent["type"]>(type: T, tick: number, data?: unknown): MatchEvent {
  const base = { type, tick, pos: v3(0, 0, 0) };
  return (data === undefined ? base : { ...base, data }) as MatchEvent;
}

function kick(speed: number): MatchEvent {
  return ev("ball_kick", 1, { impulse: v3(10, 0, 0), spin: v3(0, 0, 0), shotType: "power", chargeRatio: 0.9, speed });
}

describe("JuiceController — audio_map", () => {
  it("ball_kick: speed < 8.0 не даёт kick, speed >= 8.0 даёт kick", () => {
    const jc = new JuiceController();
    jc.onEvent(kick(7.9));
    const low: JuiceOutputEx = jc.update(1 / 60);
    expect(low.sounds).not.toContain("kick");

    jc.reset();
    jc.onEvent(kick(8.0));
    const atThreshold = jc.update(1 / 60);
    expect(atThreshold.sounds).toContain("kick");

    jc.reset();
    jc.onEvent(kick(20));
    expect(jc.update(1 / 60).sounds).toContain("kick");
  });

  it("goal → crowd_roar + crowdReaction + slow-mo 0.35× 0.8 с (канон design_system), затем 1.0", () => {
    const jc = new JuiceController();
    jc.onEvent(ev("goal", 1, { teamId: 0, shotSpeed: 25, scorerId: 1 }));
    // первый кадр: hitstop (90 мс) и slowMo (800 мс) тикают параллельно в реальном времени.
    let o: JuiceOutputEx = jc.update(1 / 60);
    expect(o.hitstopActive).toBe(true);
    expect(o.timeScale).toBe(0);
    expect(o.slowMoActive).toBe(true);
    expect(o.slowMoTimeScale).toBe(0.35);
    expect(o.slowMoRemainingMs).toBeGreaterThan(0);
    expect(o.sounds).toContain("crowd_roar");
    expect(o.crowdReaction).toBe("crowd_roar");
    let elapsedMs = 1000 / 60;
    // после hitstop (последний hitstop-кадр ещё отдаёт timeScale 0 при hitstopActive=false) до 790 мс
    // встречается timeScale === 0.35 на slow-фазе; к 805+ мс slowMo выключен и timeScale 1.0.
    let sawSlow = false;
    while (elapsedMs < 790) {
      o = jc.update(1 / 60);
      elapsedMs += 1000 / 60;
      if (o.timeScale === 0.35) sawSlow = true;
    }
    expect(sawSlow).toBe(true);
    while (elapsedMs < 805) {
      o = jc.update(1 / 60);
      elapsedMs += 1000 / 60;
    }
    expect(o.slowMoActive).toBe(false);
    // после slowMo — следующий кадр уже 1.0 (семантика update(): timeScale берётся до декремента)
    expect(jc.update(1 / 60).timeScale).toBe(1.0);
    expect(jc.update(1 / 60).timeScale).toBe(1.0);
  });

  it("post_hit → post_ding, gk_save → gk_save (имена из audio_map.events)", () => {
    const jc = new JuiceController();
    jc.onEvent(ev("post_hit", 1, { speedBefore: 30, speedAfter: 12, normal: v3(1, 0, 0), pos: v3(0, 1, 0) }));
    expect(jc.update(1 / 60).sounds).toContain("post_ding");

    jc.reset();
    jc.onEvent(ev("gk_save", 2, { kind: "catch", speed: 15, pos: v3(0, 1, 0) }));
    const save = jc.update(1 / 60);
    expect(save.sounds).toContain("gk_save");
  });

  it("onBounce: grass_dry → bounce_grass, concrete → bounce_concrete, неизвестная → null", () => {
    const jc = new JuiceController();
    expect(jc.onBounce("grass_dry")).toBe("bounce_grass");
    expect(jc.onBounce("concrete")).toBe("bounce_concrete");
    expect(jc.onBounce("unknown_surface")).toBeUndefined();
    const out = jc.update(1 / 60);
    expect(out.sounds).toContain("bounce_grass");
    expect(out.sounds).toContain("bounce_concrete");
    expect(out.sounds).not.toContain("null");
  });
});
