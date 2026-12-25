-- Compiled with roblox-ts v2.3.0
-- roblox/shared/Remotes.ts — описание удалённых событий Roblox Arcade MVP.
-- RemoteEvent `snapshot` (MatchSnapshot + full/botSeed + батч MatchEvent[]),
-- `input` (InputFrame без playerId), `resync` (без payload: клиент→сервер, ответ = full в следующем тике)
-- и `control` (выбор режима/формата и рематч).
-- Клиент не отправляет playerId и не доверяет собственному tick: слот определяется по UserId на сервере.
-- Чистые типы протокола — в ArcadeProtocol.ts (реэкспорт ниже), чтобы их могли импортировать Vitest-модули.
-- ArcadeSnapshot (ArcadeProtocol.ts): full: boolean; botSeed?: number; geometry?: ArcadeFieldGeometry.
local FOLDER_NAME = "MutangolRemotes"
local SNAPSHOT_NAME = "snapshot"
local INPUT_NAME = "input"
local RESYNC_NAME = "resync"
local CONTROL_NAME = "control"
local function getReplicatedStorage()
	return game:GetService("ReplicatedStorage")
end
local function createOrFindFolder(rs)
	local existing = rs:FindFirstChild(FOLDER_NAME)
	if existing ~= nil then
		return existing
	end
	local folder = Instance.new("Folder")
	folder.Name = FOLDER_NAME
	folder.Parent = rs
	return folder
end
local function createOrFindRemote(folder, name)
	local existing = folder:FindFirstChild(name)
	if existing ~= nil then
		return existing
	end
	local remote = Instance.new("RemoteEvent")
	remote.Name = name
	remote.Parent = folder
	return remote
end
--* Сервер: создать/найти RemoteEvent'ы в ReplicatedStorage.MutangolRemotes. 
local function getServerRemotes()
	local folder = createOrFindFolder(getReplicatedStorage())
	local snapshot = createOrFindRemote(folder, SNAPSHOT_NAME)
	local input = createOrFindRemote(folder, INPUT_NAME)
	local resync = createOrFindRemote(folder, RESYNC_NAME)
	local control = createOrFindRemote(folder, CONTROL_NAME)
	return {
		snapshot = snapshot,
		input = input,
		resync = resync,
		control = control,
	}
end
--* Клиент: дождаться RemoteEvent'ы, созданные сервером. 
local function getClientRemotes()
	local rs = getReplicatedStorage()
	local folder = rs:WaitForChild(FOLDER_NAME)
	local snapshot = folder:WaitForChild(SNAPSHOT_NAME)
	local input = folder:WaitForChild(INPUT_NAME)
	local resync = folder:WaitForChild(RESYNC_NAME)
	local control = folder:WaitForChild(CONTROL_NAME)
	return {
		snapshot = snapshot,
		input = input,
		resync = resync,
		control = control,
	}
end
return {
	getServerRemotes = getServerRemotes,
	getClientRemotes = getClientRemotes,
}
