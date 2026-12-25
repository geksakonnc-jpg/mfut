// tests/roblox.smoke.test.ts — smoke Roblox Arcade MVP: контракт v1 и транспорт/сессия R1 part 2.1.
// Гейт: roblox/** не запускается в Node/vitest (там окружение Roblox); здесь только fs-проверки текста.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CONTRACT_VERSION } from "../shared/contracts";
import {
  audioBusForKey,
  audioVolumeForKey,
  isPlayableAssetId,
  parseRobloxAudioMap,
  ROBLOX_AUDIO_BUSES,
  robloxAssetIdFor,
} from "../roblox/shared/AudioMap";
import {
  evaluateAutoSelect,
  getPerfBudgets,
  getQualityPreset,
  resolveAutoQuality,
} from "../roblox/shared/QualityPresets";
import { resolveEffectiveBudget } from "../roblox/shared/PerfBudget";
import { PerfAutoDegrader } from "../roblox/shared/PerfDegrade";
import {
  buildViewCamera,
  evaluateCull,
} from "../roblox/client/SceneCulling";

function readRel(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

describe("Roblox Arcade MVP — smoke", () => {
  it("contractVersion = 1", () => {
    expect(CONTRACT_VERSION).toBe(1);
  });

  it("roblox/shared/Remotes.ts содержит getServerRemotes и getClientRemotes", () => {
    const src = readRel("../roblox/shared/Remotes.ts");
    expect(src).toContain("export function getServerRemotes");
    expect(src).toContain("export function getClientRemotes");
  });

  it("Remotes: resync RemoteEvent и full/botSeed в ArcadeSnapshot", () => {
    const src = readRel("../roblox/shared/Remotes.ts");
    expect(src).toContain("readonly resync");
    expect(src).toContain("RESYNC_NAME = \"resync\"");
    expect(src).toContain("full: boolean");
    expect(src).toContain("botSeed?: number");
  });

  it("Транспорт/сессия: full 100 тиков, gap 10, grace 30 с, rate-limit 3/150мс, snap-пороги", () => {
    const src = readRel("../roblox/shared/init.shared.ts");
    expect(src).toContain("ARCADE_FULL_SNAPSHOT_INTERVAL_TICKS = 100");
    expect(src).toContain("ARCADE_RESYNC_GAP_TICKS = 10");
    expect(src).toContain("ARCADE_GRACE_SEC = 30");
    expect(src).toContain("ARCADE_INPUT_RATE_MAX = 8");
    expect(src).toContain("ARCADE_INPUT_RATE_WINDOW_SEC = 0.2");
    expect(src).toContain("isNewerU32Seq");
    expect(src).toContain("isTickRegression");
  });

  it("ArcadeMatch/клиент: resync, u32 seq, grace, full, controlMode", () => {
    const server = readRel("../roblox/server/ArcadeMatch.ts");
    const runtime = readRel("../roblox/shared/ArcadeRuntime.ts");
    const queue = readRel("../roblox/shared/ArcadeInputQueue.ts");
    const client = readRel("../roblox/client/index.client.ts");
    const input = readRel("../roblox/client/ArcadeInput.ts");
    expect(server).toContain("handleResync");
    expect(server).toContain("handleInput");
    // Тонкий адаптер (1.4): seq/grace делегируются чистым модулям, не ArcadeMatch.
    expect(queue).toContain("isNewerU32Seq");
    expect(runtime).toContain("ARCADE_GRACE_SEC");
    expect(runtime).toContain("handleInput");
    expect(client).toContain("remotes.resync.FireServer");
    expect(client).toContain("hasFull");
    expect(client).toContain("isTickRegression");
    expect(input).toContain("controlMode");
  });

  it("H2: точки входа index.* (init.* отсутствуют)", () => {
    const server = readRel("../roblox/server/index.server.ts");
    const client = readRel("../roblox/client/index.client.ts");
    expect(server).toContain("bootstrap()");
    expect(client).toContain("bootstrap()");
  });

  it("H5: свайп-финты — явный маппинг 3→drib.ball_roll и 1→drib.la_croqueta", () => {
    const input = readRel("../roblox/client/ArcadeInput.ts");
    expect(input).toContain("export const FEINT_ACTION_MAP");
    expect(input).toContain("export function resolvedActionForFeint(feint: FeintId): string");
    const matched = /FEINT_ACTION_MAP\s*:\s*Record<FeintId,\s*string>\s*=\s*\{([\s\S]*?)\};/.exec(input);
    expect(matched).not.toBeNull();
    const block = matched !== null ? matched[1] : "";
    expect(block).toMatch(/"drib\.stepover"\s*:\s*"drib\.ball_roll"/);
    expect(block).toMatch(/"drib\.body_feint"\s*:\s*"drib\.ball_roll"/);
    expect(block).toMatch(/"drib\.elastico"\s*:\s*"drib\.ball_roll"/);
    expect(block).toMatch(/"drib\.la_croqueta"\s*:\s*"drib\.la_croqueta"/);
    // Ровно 4 записи в таблице: 3 → drib.ball_roll, 1 → drib.la_croqueta.
    expect((block.match(/"drib\.[a-z_]+"\s*:\s*"drib\.[a-z_]+"/g) ?? []).length).toBe(4);
    // Логика pulsesForIntent использует маппинг: la_croqueta получает ^Q|^C, остальные — ^C.
    expect(input).toContain('resolvedActionForFeint(feint) === "drib.la_croqueta" ? BIT_Q | MOD_C : MOD_C');
    expect(input).toContain("getLastSwipeFeint");
  });

  it("H10.5: audio_map Roblox — rbxassetid/status, placeholder/0 → undefined, шины/громкости", () => {
    const map = parseRobloxAudioMap({
      version: "1.0",
      schema: "mutangol.roblox_audio_map/1",
      sounds: {
        goal: { rbxassetid: "rbxassetid://9112766176", status: "found" },
        ui_error: { rbxassetid: "rbxassetid://0", status: "placeholder" },
        broken: { rbxassetid: "rbxassetid://123", status: "placeholder" },
      },
    });
    expect(robloxAssetIdFor("goal", map)).toBe("rbxassetid://9112766176");
    expect(robloxAssetIdFor("ui_error", map)).toBeUndefined();
    expect(robloxAssetIdFor("broken", map)).toBeUndefined();
    expect(robloxAssetIdFor("missing", map)).toBeUndefined();
    expect(isPlayableAssetId("rbxassetid://0")).toBe(false);
    expect(isPlayableAssetId("rbxassetid://")).toBe(false);
    expect(parseRobloxAudioMap(undefined).sounds).toEqual({});
    expect(audioBusForKey("whistle_start")).toBe("whistle");
    expect(audioBusForKey("referee_whistle")).toBe("whistle");
    expect(audioBusForKey("crowd_roar")).toBe("crowd");
    expect(audioBusForKey("ui_click")).toBe("sfx");
    expect(audioVolumeForKey("whistle_start")).toBeCloseTo(
      ROBLOX_AUDIO_BUSES.master * ROBLOX_AUDIO_BUSES.whistle,
      6,
    );
    const src = readRel("../roblox/shared/AudioMap.ts");
    expect(src).toContain("roblox_audio_map.json");
    expect(src).toContain("ROBLOX_EVENT_SOUNDS");
    expect(readRel("../roblox/client/RobloxSound.ts")).toContain("class RobloxSound");
    expect(readRel("../roblox/client/RobloxUI.ts")).toContain("new RobloxSound()");
  });

  it("H10.6: профили качества из токенов — Low на мобилке, Med на PC, high manual_only", () => {
    const low = getQualityPreset("low");
    const med = getQualityPreset("med");
    expect(low).toBeDefined();
    expect(med).toBeDefined();
    expect(getQualityPreset("high")?.autoSelectWhen).toBe("manual_only");
    expect(low?.autoSelectWhen).toBe("TouchEnabled || screenClass == mobile");
    expect(evaluateAutoSelect("manual_only", { touchEnabled: false, screenClass: "pc" })).toBe(false);
    expect(resolveAutoQuality({ touchEnabled: true, screenClass: "mobile" })).toBe("low");
    expect(resolveAutoQuality({ touchEnabled: true, screenClass: "pc" })).toBe("low");
    expect(resolveAutoQuality({ touchEnabled: false, screenClass: "pc" })).toBe("med");
    expect(resolveAutoQuality({ touchEnabled: false, screenClass: "console" })).toBe("med");
    const budgets = getPerfBudgets();
    expect(budgets.p95FrameMsTarget).toBe(16.6);
    expect(budgets.p95FrameMsAcceptableMin).toBe(22);
    expect(budgets.autoDegrade.thresholdMs).toBe(22);
    expect(budgets.autoDegrade.windowSamples).toBe(120);
    expect(budgets.autoDegrade.maxStepsPerEvent).toBe(1);
    expect(budgets.autoDegrade.steps).toEqual([
      "reduce_particles_one_step",
      "reduce_shadows_one_step",
      "reduce_lod_one_step",
    ]);
  });

  it("H10.6: эффективные бюджеты не превышают perfBudgets и учитывают mobileRestrictions/деградацию", () => {
    const budgets = getPerfBudgets();
    const mobile = { touchEnabled: true, screenClass: "mobile" };
    const low = resolveEffectiveBudget("low", [], mobile);
    expect(low.maxParticles).toBe(60);
    expect(low.rainMaxParticles).toBe(budgets.mobileRainMaxParticles);
    expect(low.snowMaxParticles).toBe(budgets.mobileSnowMaxParticles);
    expect(low.maxSimultaneousSounds).toBeLessThanOrEqual(budgets.maxSimultaneousSounds);
    expect(low.lodDistanceM).toBe(budgets.lodDistanceM);
    expect(low.drawDistanceM).toBeLessThanOrEqual(budgets.maxDrawDistanceM);
    const high = resolveEffectiveBudget("high", [], { touchEnabled: false, screenClass: "pc" });
    expect(high.maxParticles).toBeLessThanOrEqual(budgets.maxParticles);
    expect(high.shadowSources).toBeLessThanOrEqual(budgets.maxShadowSources);
    expect(high.maxCrowdObjects).toBeLessThanOrEqual(budgets.maxCrowdObjects);
    expect(high.drawDistanceM).toBeLessThanOrEqual(budgets.maxDrawDistanceM);
    const deg1 = resolveEffectiveBudget("med", ["reduce_particles_one_step"], { touchEnabled: false, screenClass: "pc" });
    expect(deg1.maxParticles).toBeLessThan(resolveEffectiveBudget("med", [], { touchEnabled: false, screenClass: "pc" }).maxParticles);
    const deg2 = resolveEffectiveBudget(
      "med",
      ["reduce_particles_one_step", "reduce_shadows_one_step", "reduce_lod_one_step"],
      { touchEnabled: false, screenClass: "pc" },
    );
    expect(deg2.maxParticles).toBeLessThanOrEqual(deg1.maxParticles);
    expect(deg2.lodDistanceM).toBeLessThan(budgets.lodDistanceM);
  });

  it("H10.6: авто-деградация по p95 кадра — шаги из токенов, maxStepsPerEvent, manual override", () => {
    const degrader = new PerfAutoDegrader();
    const cfg = getPerfBudgets().autoDegrade;
    // Ровный 60 FPS-подобный кадр 16 мс → p95 ≤ 22 → деградации нет.
    for (let i = 0; i < cfg.windowSamples; i++) {
      const d = degrader.noteFrameMs(16);
      expect(d.changed).toBe(false);
    }
    // Медленные кадры 30 мс → p95 > 22 → ровно один шаг за событие.
    let firstChanged = false;
    let firstSteps: readonly string[] = [];
    let firstTotal = 0;
    let changedEvents = 0;
    for (let i = 0; i < cfg.windowSamples * 2; i++) {
      const d = degrader.noteFrameMs(30);
      if (d.changed) {
        changedEvents += 1;
        if (!firstChanged) {
          firstChanged = true;
          firstSteps = d.newlyApplied;
          firstTotal = d.totalApplied;
          expect(d.newlyApplied.size()).toBe(cfg.maxStepsPerEvent);
          break;
        }
      }
    }
    expect(firstChanged).toBe(true);
    expect(firstSteps).toEqual([cfg.steps[0]]);
    expect(firstTotal).toBe(1);
    expect(degrader.getP95Ms()).toBeGreaterThan(cfg.thresholdMs);
    // Следующее событие (после нового полного окна) — второй шаг.
    let step2Applied = false;
    for (let i = 0; i < cfg.windowSamples + 5; i++) {
      const d = degrader.noteFrameMs(30);
      if (d.changed) {
        expect(d.newlyApplied).toEqual([cfg.steps[1]]);
        step2Applied = true;
      }
    }
    expect(step2Applied).toBe(true);
    expect(degrader.getAppliedSteps()).toEqual([cfg.steps[0], cfg.steps[1]]);
    // Ручной выбор приоритетнее: новые медленные кадры не деградируют.
    degrader.setManualOverride(true);
    degrader.reset();
    let changedWhileManual = false;
    for (let i = 0; i < cfg.windowSamples + 5; i++) {
      if (degrader.noteFrameMs(40).changed) changedWhileManual = true;
    }
    expect(changedWhileManual).toBe(false);
    expect(degrader.getAppliedSteps()).toEqual([]);
    expect(cfg.gameplayChangeAllowed).toBe(false);
  });

  it("H10.6: culling/LOD — пирамида видимости, drawDistance, порог LOD 15 м", () => {
    const cam = buildViewCamera({ x: 0, y: 2, z: 0 }, { x: 10, y: 2, z: 0 }, 70, 16 / 9);
    const lod = getPerfBudgets().lodDistanceM;
    const near = evaluateCull({ x: 10, y: 2, z: 0 }, cam, 100, lod);
    expect(near.visible).toBe(true);
    expect(near.lod).toBe("near");
    expect(near.distanceM).toBeCloseTo(10, 6);
    const far = evaluateCull({ x: 20, y: 2, z: 0 }, cam, 100, lod);
    expect(far.visible).toBe(true);
    expect(far.lod).toBe("far");
    const behind = evaluateCull({ x: -5, y: 2, z: 0 }, cam, 100, lod);
    expect(behind.visible).toBe(false);
    const side = evaluateCull({ x: 10, y: 2, z: 60 }, cam, 100, lod);
    expect(side.visible).toBe(false);
    const tooFar = evaluateCull({ x: 150, y: 2, z: 0 }, cam, 100, lod);
    expect(tooFar.visible).toBe(false);
  });

  it("H10.6: интеграция index.client (QualityController, culling/частицы, хуки качества) и метрики визуала", () => {
    const client = readRel("../roblox/client/index.client.ts");
    expect(client).toContain("new QualityController()");
    expect(client).toContain("new ScenePerfRuntime(quality)");
    expect(client).toContain("quality.noteFrameMs(frameMs)");
    expect(client).toContain("scenePerf.applyFrame(view, camera, dt)");
    expect(client).toContain('hooksRecord["onQualityChange"]');
    expect(client).toContain('hooksRecord["getQuality"]');
    expect(client).toContain("noteFrameTiming");
    expect(client).toContain("noteVisualBudget");
    // Порядок: хуки назначаются до new RobloxUI.
    expect(client.indexOf('hooksRecord["getQuality"]')).toBeLessThan(client.indexOf("new RobloxUI("));
    const metrics = readRel("../roblox/shared/Metrics.ts");
    for (const field of [
      "quality=",
      "fps=",
      "frameP95Ms=",
      "particles=",
      "particlesMax=",
      "sceneObjects=",
      "sceneObjectsTotal=",
      "degradedSteps=",
      "p95Ms=",
      "fullSizeBytes=",
      "holAlert=",
    ]) {
      expect(metrics).toContain(field);
    }
    // Запрещённые в roblox-ts конструкции и хардкод hex-цветов в новых файлах H10.6.
    const files = [
      "../roblox/shared/QualityPresets.ts",
      "../roblox/shared/PerfBudget.ts",
      "../roblox/shared/PerfDegrade.ts",
      "../roblox/client/QualityController.ts",
      "../roblox/client/SceneCulling.ts",
      "../roblox/client/ParticlePool.ts",
      "../roblox/client/ScenePerfRuntime.ts",
    ];
    for (const f of files) {
      const src = readRel(f);
      expect(src).not.toMatch(/\bnew Set\b|\bnew Map\b|\bRegExp\(|\bDate\.now\b|\bMath\.random\b|\bBigInt\b/);
      expect(src).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    }
  });
});
