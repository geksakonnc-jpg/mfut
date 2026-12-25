// roblox/client/ScenePerfRuntime.ts — подключение H10.6 к визуалу Roblox-клиента.
// Применяет EffectiveQualityBudget: view-frustum culling + дистанционный LOD к маркерам игроков
// (RobloxUI создаёт их в MutangolArcadeVisuals), пул частиц (след мяча) и лимит одновременных звуков.
// Не меняет RobloxUI.ts и не влияет на геймплей/приём снапшотов (Zero-Teleport/D13 не затрагиваются).

import type { InterpolatedState } from "../../presentation/types";
import { strStartsWith } from "../../shared/luau";
import { evaluateCull, makeViewCamera, type ViewCamera } from "./SceneCulling";
import { ParticlePool } from "./ParticlePool";
import type { QualityController } from "./QualityController";
import { getPerfBudgets, getVisualFxTokens } from "../shared/QualityPresets";

const VISUALS_FOLDER_NAME = "MutangolArcadeVisuals";
const MARKER_PREFIX = "Ring_";
const PARTICLE_FOLDER_NAME = "MutangolArcadeParticles";
const AUDIO_FOLDER_NAME = "MutangolArcadeAudio";
/** Геометрический размер частицы (studs), не лимит/порог/цвет. */
const PARTICLE_SIZE_STUDS = 0.12;

interface TrackedMarker {
  ring: Part;
  outline: Highlight | undefined;
  hidden: boolean;
  lodFar: boolean;
  lodInitialized: boolean;
}

export interface SceneObjectStats {
  readonly visible: number;
  readonly total: number;
}

export class ScenePerfRuntime {
  private readonly controller: QualityController;
  private readonly workspace: Workspace;
  private readonly soundService: SoundService | undefined;
  private readonly particleFolder: Folder;
  private readonly particles: ParticlePool;
  private readonly trailSpeedThresholdMps: number;

  private readonly markers: Record<string, TrackedMarker> = {};
  private readonly markerOrder: string[] = [];
  private visibleObjects = 0;
  private totalObjects = 0;

  constructor(controller: QualityController) {
    this.controller = controller;
    this.workspace = game.GetService("Workspace");
    const [ok, service] = pcall(() => game.GetService("SoundService"));
    this.soundService = ok ? service : undefined;

    const fx = getVisualFxTokens();
    const perf = getPerfBudgets();
    this.trailSpeedThresholdMps = fx.trailSpeedThresholdMps;

    const folder = new Instance("Folder");
    folder.Name = PARTICLE_FOLDER_NAME;
    folder.Parent = this.workspace;
    this.particleFolder = folder;
    this.particles = new ParticlePool(
      folder,
      perf.maxParticles,
      fx.particleLifetimeSec,
      fx.particleColorHex,
      PARTICLE_SIZE_STUDS,
    );
  }

  /** Кадр рендера (после ui.applyVisuals): culling/LOD маркеров + частицы + лимит бюджета. */
  applyFrame(view: InterpolatedState, camera: Camera | undefined, dt: number): void {
    const budget = this.controller.getEffectiveBudget();
    this.particles.setActiveLimit(budget.maxParticles);
    this.particles.update(dt);

    const vx = view.ball.vel.x;
    const vy = view.ball.vel.y;
    const vz = view.ball.vel.z;
    const ballSpeed = math.sqrt(vx * vx + vy * vy + vz * vz);
    if (this.trailSpeedThresholdMps > 0 && ballSpeed >= this.trailSpeedThresholdMps) {
      this.particles.emit(view.ball.pos, { x: 0, y: 0, z: 0 });
    }

    this.applyMarkerCulling(camera, budget.drawDistanceM, budget.lodDistanceM);
  }

  private discoverMarkers(folder: Instance): void {
    const children = folder.GetChildren();
    for (let i = 0; i < children.size(); i++) {
      const child = children[i];
      if (!strStartsWith(child.Name, MARKER_PREFIX)) continue;
      if (this.markers[child.Name] !== undefined) continue;
      const ring = child as Part;
      const outline = ring.FindFirstChildOfClass("Highlight");
      this.markers[child.Name] = {
        ring,
        outline,
        hidden: false,
        lodFar: false,
        lodInitialized: false,
      };
      this.markerOrder.push(child.Name);
    }
  }

  private applyMarkerCulling(camera: Camera | undefined, drawDistanceM: number, lodDistanceM: number): void {
    const folder = this.workspace.FindFirstChild(VISUALS_FOLDER_NAME);
    if (folder === undefined) {
      this.visibleObjects = 0;
      this.totalObjects = 0;
      return;
    }
    this.discoverMarkers(folder);

    if (camera === undefined) {
      this.visibleObjects = this.markerOrder.size();
      this.totalObjects = this.markerOrder.size();
      return;
    }

    const cf = camera.CFrame;
    const pos = cf.Position;
    const look = cf.LookVector;
    const right = cf.RightVector;
    const up = cf.UpVector;
    const viewport = camera.ViewportSize;
    let aspect = 1;
    if (viewport.Y > 0 && viewport.X > 0) aspect = viewport.X / viewport.Y;
    const viewCam: ViewCamera = makeViewCamera(
      { x: pos.X, y: pos.Y, z: pos.Z },
      { x: look.X, y: look.Y, z: look.Z },
      { x: right.X, y: right.Y, z: right.Z },
      { x: up.X, y: up.Y, z: up.Z },
      camera.FieldOfView,
      aspect,
    );

    let visible = 0;
    for (let i = 0; i < this.markerOrder.size(); i++) {
      const marker = this.markers[this.markerOrder[i]];
      if (marker === undefined) continue;
      const ringPos = marker.ring.Position;
      const decision = evaluateCull(
        { x: ringPos.X, y: ringPos.Y, z: ringPos.Z },
        viewCam,
        drawDistanceM,
        lodDistanceM,
      );
      if (!decision.visible) {
        if (!marker.hidden) {
          marker.ring.Parent = undefined;
          marker.hidden = true;
        }
        continue;
      }
      if (marker.hidden) {
        marker.ring.Parent = folder;
        marker.hidden = false;
      }
      visible += 1;
      const far = decision.lod === "far";
      if (!marker.lodInitialized || marker.lodFar !== far) {
        marker.lodFar = far;
        marker.lodInitialized = true;
        const outline = marker.outline;
        if (outline !== undefined) {
          outline.Enabled = !far;
        } else {
          marker.outline = marker.ring.FindFirstChildOfClass("Highlight");
          if (marker.outline !== undefined) marker.outline.Enabled = !far;
        }
      }
    }
    this.visibleObjects = visible;
    this.totalObjects = this.markerOrder.size();
  }

  /** Лимит одновременных звуков из бюджета (≤4): останавливает лишние активные Sound. */
  enforceSoundLimit(): void {
    const limit = this.controller.getEffectiveBudget().maxSimultaneousSounds;
    const service = this.soundService;
    if (service === undefined) return;
    const folder = service.FindFirstChild(AUDIO_FOLDER_NAME);
    if (folder === undefined) return;
    const children = folder.GetChildren();
    const playing: Sound[] = [];
    for (let i = 0; i < children.size(); i++) {
      const child = children[i];
      if (child.IsA("Sound") && child.IsPlaying) {
        playing.push(child);
      }
    }
    let excess = playing.size() - limit;
    for (let i = playing.size() - 1; i >= 0 && excess > 0; i--) {
      const snd = playing[i];
      pcall(() => snd.Stop());
      excess -= 1;
    }
  }

  getActiveParticles(): number {
    return this.particles.getActiveCount();
  }

  getParticleCapacity(): number {
    return this.particles.getCapacity();
  }

  getObjectStats(): SceneObjectStats {
    return { visible: this.visibleObjects, total: this.totalObjects };
  }

  dispose(): void {
    this.particles.clear();
    pcall(() => this.particleFolder.Destroy());
    this.markersReset();
  }

  private markersReset(): void {
    for (let i = 0; i < this.markerOrder.size(); i++) {
      delete this.markers[this.markerOrder[i]];
    }
    while (this.markerOrder.size() > 0) this.markerOrder.pop();
  }
}
