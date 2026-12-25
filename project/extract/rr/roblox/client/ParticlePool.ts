// roblox/client/ParticlePool.ts — пул Part-частиц H10.6 (переиспользование вместо создания каждый кадр).
// Ёмкость/лимит/время жизни/цвет приходят из EffectiveQualityBudget и токенов design_system.json.
// Только визуал: не влияет на геймплей/симуляцию.

import type { Vec3 } from "../../shared/contracts";

interface ParticleSlot {
  part: Part | undefined;
  active: boolean;
  age: number;
  pos: Vec3;
  vel: Vec3;
}

export class ParticlePool {
  private readonly parent: Instance;
  private readonly slots: ParticleSlot[] = [];
  private readonly capacity: number;
  private readonly lifetimeSec: number;
  private readonly color: Color3;
  private readonly sizeStuds: number;
  private activeLimit: number;
  private activeCount = 0;
  private allocatedCount = 0;

  constructor(parent: Instance, capacity: number, lifetimeSec: number, colorHex: string, sizeStuds: number) {
    this.parent = parent;
    this.capacity = math.max(0, math.floor(capacity));
    this.activeLimit = this.capacity;
    this.lifetimeSec = lifetimeSec;
    this.sizeStuds = sizeStuds;
    this.color = Color3.fromHex(colorHex);
    for (let i = 0; i < this.capacity; i++) {
      this.slots.push({
        part: undefined,
        active: false,
        age: 0,
        pos: { x: 0, y: 0, z: 0 },
        vel: { x: 0, y: 0, z: 0 },
      });
    }
  }

  private ensurePart(slot: ParticleSlot): Part {
    const existing = slot.part;
    if (existing !== undefined) return existing;
    const p = new Instance("Part");
    p.Name = "MutangolParticle";
    p.Shape = Enum.PartType.Ball;
    p.Anchored = true;
    p.CanCollide = false;
    p.CastShadow = false;
    p.Material = Enum.Material.Neon;
    p.Color = this.color;
    p.Size = new Vector3(this.sizeStuds, this.sizeStuds, this.sizeStuds);
    p.Parent = this.parent;
    slot.part = p;
    this.allocatedCount += 1;
    return p;
  }

  private deactivateSlot(slot: ParticleSlot): void {
    if (!slot.active) return;
    slot.active = false;
    slot.age = 0;
    this.activeCount -= 1;
    const p = slot.part;
    if (p !== undefined) p.Parent = undefined;
  }

  /** Лимит активных частиц из бюджета (авто-деградация/профиль); лишние сразу освобождаются. */
  setActiveLimit(limit: number): void {
    let clamped = math.floor(limit);
    if (clamped < 0) clamped = 0;
    if (clamped > this.capacity) clamped = this.capacity;
    this.activeLimit = clamped;
    if (this.activeCount > this.activeLimit) {
      for (let i = this.slots.size() - 1; i >= 0 && this.activeCount > this.activeLimit; i--) {
        this.deactivateSlot(this.slots[i]);
      }
    }
  }

  getActiveLimit(): number {
    return this.activeLimit;
  }

  /** Занять свободный слот пула; при достижении лимита — false (частица пропускается). */
  emit(pos: Vec3, vel: Vec3): boolean {
    if (this.activeCount >= this.activeLimit) return false;
    let target: ParticleSlot | undefined = undefined;
    for (let i = 0; i < this.slots.size(); i++) {
      if (!this.slots[i].active) {
        target = this.slots[i];
        break;
      }
    }
    if (target === undefined) return false;
    const part = this.ensurePart(target);
    target.active = true;
    target.age = 0;
    target.pos = { x: pos.x, y: pos.y, z: pos.z };
    target.vel = { x: vel.x, y: vel.y, z: vel.z };
    part.CFrame = new CFrame(target.pos.x, target.pos.y, target.pos.z);
    part.Parent = this.parent;
    this.activeCount += 1;
    return true;
  }

  /** Продвинуть активные частицы на dt; истёкшие возвращаются в пул. */
  update(dt: number): void {
    if (!(dt > 0)) return;
    for (let i = 0; i < this.slots.size(); i++) {
      const slot = this.slots[i];
      if (!slot.active) continue;
      slot.age += dt;
      if (slot.age >= this.lifetimeSec) {
        this.deactivateSlot(slot);
        continue;
      }
      slot.pos = {
        x: slot.pos.x + slot.vel.x * dt,
        y: slot.pos.y + slot.vel.y * dt,
        z: slot.pos.z + slot.vel.z * dt,
      };
      const part = slot.part;
      if (part !== undefined) {
        part.CFrame = new CFrame(slot.pos.x, slot.pos.y, slot.pos.z);
      }
    }
  }

  clear(): void {
    for (let i = 0; i < this.slots.size(); i++) {
      this.deactivateSlot(this.slots[i]);
    }
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  getCapacity(): number {
    return this.capacity;
  }

  getAllocatedCount(): number {
    return this.allocatedCount;
  }
}
