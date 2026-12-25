// roblox/shared/RenderGate.ts — чистый клиентский gate рендера (D13) без Roblox-сервисов.
// До первого full снапшоты не применяются, рендер/интерполяция заблокированы;
// сразу после первого full gate разблокирован. Кросс-платформенный модуль (Node/Vitest + roblox-ts).

export interface RenderGateDecision {
  readonly apply: boolean;
  readonly firstFull: boolean;
}

export class ClientRenderGate {
  private unlocked = false;

  hasFullSnapshot(): boolean {
    return this.unlocked;
  }

  isRenderAllowed(): boolean {
    return this.unlocked;
  }

  /**
   * Решение по входящему снапшоту:
   * - до первого full: не-full игнорируется (apply=false), первый full разблокирует;
   * - после первого full: применяются все снапшоты, firstFull=false.
   */
  acceptSnapshot(full: boolean): RenderGateDecision {
    if (!this.unlocked) {
      if (!full) return { apply: false, firstFull: false };
      this.unlocked = true;
      return { apply: true, firstFull: true };
    }
    return { apply: true, firstFull: false };
  }
}
