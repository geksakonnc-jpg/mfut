// roblox/server/ArcadeMatch.ts — тонкий серверный адаптер Roblox Arcade MVP поверх ArcadeRuntime.
// Вся игровая логика (слоты/grace/очередь ввода/режимы/форматы/геометрия/снапшоты) — в
// roblox/shared/ArcadeRuntime (чистый детерминированный модуль, покрыт Vitest).
// Адаптер: Players + Heartbeat → runtime.tick(); доставка broadcasts/directs через RemoteEvent
// `snapshot`; атрибуты MutangolPlayerId/MutangolTeamId/MutangolSpectating; `control` →
// selectMode/rematch; метрики full-снапшотов и периодический отчёт сервера.
// DataStore/Robux не используются (MVP).

import type { ImmutableConfig } from "../../core/config/types";
import {
  ArcadeRuntime,
  type ArcadeRuntimeOptions,
  type ArcadeSelectModeResult,
} from "../shared/ArcadeRuntime";
import type { ArcadeRemotes } from "../shared/Remotes";
import {
  METRICS,
  METRICS_SERVER_REPORT_EVERY_TICKS,
  maybeReportMetrics,
  noteFullSnapshotSize,
} from "../shared/Metrics";

/** Ограничитель накопленного dt, чтобы догоняющий тик не превышал >N подшагов. */
const MAX_ACCUM_SEC = 0.25;

export class ArcadeMatch {
  private readonly remotes: ArcadeRemotes;
  private readonly runtime: ArcadeRuntime;
  private readonly fixedDt: number;
  private readonly playersByUserId: Record<string, Player> = {};
  private accumulator = 0;
  private serverTick = 0;
  private connections: RBXScriptConnection[] = [];
  private running = false;

  constructor(cfg: ImmutableConfig, remotes: ArcadeRemotes, opts?: ArcadeRuntimeOptions) {
    this.remotes = remotes;
    this.runtime = new ArcadeRuntime(cfg, opts);
    this.fixedDt = cfg.physics.fixed_dt;
  }

  /** Запуск: подписка на игроков и Heartbeat (60 Гц шаг симуляции по fixed_dt). */
  start(): void {
    if (this.running) return;
    this.running = true;
    const players = game.GetService("Players");
    this.connections.push(players.PlayerAdded.Connect((p) => this.onPlayerAdded(p)));
    this.connections.push(players.PlayerRemoving.Connect((p) => this.onPlayerRemoving(p)));
    const existing = players.GetPlayers();
    for (let i = 0; i < existing.size(); i++) {
      this.onPlayerAdded(existing[i]);
    }
    const runService = game.GetService("RunService");
    this.connections.push(runService.Heartbeat.Connect((dt) => this.onHeartbeat(dt)));
  }

  stop(): void {
    this.running = false;
    for (let i = 0; i < this.connections.size(); i++) this.connections[i].Disconnect();
    this.connections = [];
  }

  private onPlayerAdded(player: Player): void {
    this.playersByUserId["" + player.UserId] = player;
    const join = this.runtime.join(player.UserId);
    if (join !== undefined) {
      player.SetAttribute("MutangolPlayerId", join.slotId);
      player.SetAttribute("MutangolTeamId", join.teamId);
      player.SetAttribute("MutangolSpectating", false);
    } else {
      player.SetAttribute("MutangolPlayerId", undefined);
      player.SetAttribute("MutangolTeamId", undefined);
      player.SetAttribute("MutangolSpectating", true);
    }
  }

  private onPlayerRemoving(player: Player): void {
    this.runtime.leave(player.UserId);
    delete this.playersByUserId["" + player.UserId];
    player.SetAttribute("MutangolPlayerId", undefined);
    player.SetAttribute("MutangolTeamId", undefined);
    player.SetAttribute("MutangolSpectating", undefined);
  }

  /** Приём пакета `input`: санитизация/rate-limit/очередь — в ArcadeRuntime. */
  handleInput(player: Player, raw: unknown): void {
    this.runtime.handleInput(player.UserId, raw);
  }

  /** Запрос resync: полный снапшот в следующем тике (кулдаун/очередь — в ArcadeRuntime). */
  handleResync(player: Player): void {
    this.runtime.requestResync(player.UserId);
  }

  /** Управление: выбор режима/формата (до старта или на full_time) и рематч. */
  handleControl(player: Player, raw: unknown): void {
    if (!typeIs(raw, "table")) return;
    const packet = raw as Record<string, unknown>;
    const action = packet["action"];
    if (!typeIs(action, "string")) return;
    if (action === "selectMode") {
      const modeRaw = packet["mode"];
      const mode: string = typeIs(modeRaw, "string") ? modeRaw : this.runtime.currentMode();
      const formatRaw = packet["formatId"];
      const formatId: string | undefined = typeIs(formatRaw, "string") ? formatRaw : undefined;
      const result = this.runtime.selectMode(mode, formatId);
      if (result.changed) this.syncAssignments(result);
      return;
    }
    if (action === "rematch") {
      this.runtime.requestRematch(player.UserId);
    }
  }

  /** После смены режима/формата обновить атрибуты ВСЕХ текущих игроков (слоты/наблюдатели). */
  private syncAssignments(result: ArcadeSelectModeResult): void {
    for (let i = 0; i < result.assignments.size(); i++) {
      const a = result.assignments[i];
      const player = this.playersByUserId["" + a.userId];
      if (player === undefined) continue;
      player.SetAttribute("MutangolPlayerId", a.slotId);
      player.SetAttribute("MutangolTeamId", a.teamId);
      player.SetAttribute("MutangolSpectating", false);
    }
    for (let i = 0; i < result.observers.size(); i++) {
      const player = this.playersByUserId["" + result.observers[i]];
      if (player === undefined) continue;
      player.SetAttribute("MutangolPlayerId", undefined);
      player.SetAttribute("MutangolTeamId", undefined);
      player.SetAttribute("MutangolSpectating", true);
    }
  }

  private onHeartbeat(dt: number): void {
    if (!this.running) return;
    if (!(this.fixedDt > 0)) return;
    this.accumulator += dt;
    if (this.accumulator > MAX_ACCUM_SEC) this.accumulator = MAX_ACCUM_SEC;
    while (this.accumulator >= this.fixedDt) {
      this.accumulator -= this.fixedDt;
      this.runTick();
    }
  }

  private runTick(): void {
    const result = this.runtime.tick();
    this.serverTick += 1;
    if (METRICS && this.serverTick % METRICS_SERVER_REPORT_EVERY_TICKS === 0) {
      maybeReportMetrics("server", os.clock());
    }
    for (let i = 0; i < result.broadcasts.size(); i++) {
      const b = result.broadcasts[i];
      if (b.snapshot.full) noteFullSnapshotSize(b.snapshot);
      this.remotes.snapshot.FireAllClients(b.snapshot, b.events);
    }
    for (let i = 0; i < result.directs.size(); i++) {
      const d = result.directs[i];
      const player = this.playersByUserId["" + d.userId];
      if (player === undefined) continue;
      if (d.snapshot.full) noteFullSnapshotSize(d.snapshot);
      this.remotes.snapshot.FireClient(player, d.snapshot, d.events);
    }
  }
}
