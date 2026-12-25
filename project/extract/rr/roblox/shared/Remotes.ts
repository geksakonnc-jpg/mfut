// roblox/shared/Remotes.ts — описание удалённых событий Roblox Arcade MVP.
// RemoteEvent `snapshot` (MatchSnapshot + full/botSeed + батч MatchEvent[]),
// `input` (InputFrame без playerId), `resync` (без payload: клиент→сервер, ответ = full в следующем тике)
// и `control` (выбор режима/формата и рематч).
// Клиент не отправляет playerId и не доверяет собственному tick: слот определяется по UserId на сервере.
// Чистые типы протокола — в ArcadeProtocol.ts (реэкспорт ниже), чтобы их могли импортировать Vitest-модули.

import type {
  ArcadeControlPacket,
  ClientInputPacket,
  ControlCallback,
  InputCallback,
  ResyncCallback,
  SnapshotCallback,
} from "./ArcadeProtocol";

export type {
  ArcadeControlPacket,
  ArcadeSnapshot,
  ClientInputPacket,
  ControlCallback,
  InputCallback,
  ResyncCallback,
  SnapshotCallback,
} from "./ArcadeProtocol";

// ArcadeSnapshot (ArcadeProtocol.ts): full: boolean; botSeed?: number; geometry?: ArcadeFieldGeometry.
export interface ArcadeRemotes {
  readonly snapshot: RemoteEvent<SnapshotCallback>;
  readonly input: RemoteEvent<InputCallback>;
  /** Без payload: запрос полного снапшота (ответ full в следующем тике, вне очереди). */
  readonly resync: RemoteEvent<ResyncCallback>;
  /** Управление режимом/форматом и рематч (protocol выбора режима, tickets 1.2/1.3/1.9). */
  readonly control: RemoteEvent<ControlCallback>;
}

const FOLDER_NAME = "MutangolRemotes";
const SNAPSHOT_NAME = "snapshot";
const INPUT_NAME = "input";
const RESYNC_NAME = "resync";
const CONTROL_NAME = "control";

function getReplicatedStorage(): ReplicatedStorage {
  return game.GetService("ReplicatedStorage");
}

function createOrFindFolder(rs: ReplicatedStorage): Folder {
  const existing = rs.FindFirstChild(FOLDER_NAME);
  if (existing !== undefined) {
    return existing as Folder;
  }
  const folder = new Instance("Folder");
  folder.Name = FOLDER_NAME;
  folder.Parent = rs;
  return folder;
}

function createOrFindRemote<T extends Callback>(folder: Folder, name: string): RemoteEvent<T> {
  const existing = folder.FindFirstChild(name);
  if (existing !== undefined) {
    return existing as RemoteEvent<T>;
  }
  const remote = new Instance("RemoteEvent");
  remote.Name = name;
  remote.Parent = folder;
  return remote as RemoteEvent<T>;
}

/** Сервер: создать/найти RemoteEvent'ы в ReplicatedStorage.MutangolRemotes. */
export function getServerRemotes(): ArcadeRemotes {
  const folder = createOrFindFolder(getReplicatedStorage());
  const snapshot = createOrFindRemote<SnapshotCallback>(folder, SNAPSHOT_NAME);
  const input = createOrFindRemote<InputCallback>(folder, INPUT_NAME);
  const resync = createOrFindRemote<ResyncCallback>(folder, RESYNC_NAME);
  const control = createOrFindRemote<ControlCallback>(folder, CONTROL_NAME);
  return { snapshot, input, resync, control };
}

/** Клиент: дождаться RemoteEvent'ы, созданные сервером. */
export function getClientRemotes(): ArcadeRemotes {
  const rs = getReplicatedStorage();
  const folder = rs.WaitForChild(FOLDER_NAME) as Folder;
  const snapshot = folder.WaitForChild(SNAPSHOT_NAME) as RemoteEvent<SnapshotCallback>;
  const input = folder.WaitForChild(INPUT_NAME) as RemoteEvent<InputCallback>;
  const resync = folder.WaitForChild(RESYNC_NAME) as RemoteEvent<ResyncCallback>;
  const control = folder.WaitForChild(CONTROL_NAME) as RemoteEvent<ControlCallback>;
  return { snapshot, input, resync, control };
}
