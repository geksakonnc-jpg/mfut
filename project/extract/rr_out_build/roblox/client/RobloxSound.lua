-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/client/RobloxSound.ts — загрузка и проигрывание Sound-объектов Roblox по config/roblox_audio_map.json.
-- Только презентация: не считает физику/события. Placeholder/отсутствующий ключ/недоступный сервис — тихий no-op.
-- Громкость — из ROBLOX_AUDIO_BUSES (audioBuses, см. roblox/shared/AudioMap.ts) + пользовательские
-- настройки master/music/sfx/mute (settingsTokens.audio, оверлей настроек H10.3).
local objectKeys = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").objectKeys
local _AudioMap = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "AudioMap")
local audioBusForKey = _AudioMap.audioBusForKey
local audioVolumeForKey = _AudioMap.audioVolumeForKey
local ROBLOX_AUDIO_BUSES = _AudioMap.ROBLOX_AUDIO_BUSES
local robloxAssetIdFor = _AudioMap.robloxAssetIdFor
local AUDIO_FOLDER_NAME = "MutangolArcadeAudio"
local function getSoundService()
	local ok, service = pcall(function()
		return game:GetService("SoundService")
	end)
	if not ok then
		return nil
	end
	return service
end
local function clamp01(v)
	if v < 0 then
		return 0
	end
	if v > 1 then
		return 1
	end
	return v
end
--* Ленивая загрузка Sound по ключу карты; placeholder и ошибки кэшируются как «нет звука» (без спама). 
local RobloxSound
do
	RobloxSound = setmetatable({}, {
		__tostring = function()
			return "RobloxSound"
		end,
	})
	RobloxSound.__index = RobloxSound
	function RobloxSound.new(...)
		local self = setmetatable({}, RobloxSound)
		return self:constructor(...) or self
	end
	function RobloxSound:constructor()
		self.sounds = {}
		self.soundKeys = {}
		self.unavailable = {}
		self.masterVolume = ROBLOX_AUDIO_BUSES.master
		self.sfxVolume = ROBLOX_AUDIO_BUSES.sfx
		self.musicVolume = ROBLOX_AUDIO_BUSES.music
		self.masterMuted = false
		self.folder = self:createFolder()
	end
	function RobloxSound:createFolder()
		local service = getSoundService()
		if service == nil then
			return nil
		end
		local ok, folder = pcall(function()
			local f = Instance.new("Folder")
			f.Name = AUDIO_FOLDER_NAME
			f.Parent = service
			return f
		end)
		if not ok then
			return nil
		end
		return folder
	end
	function RobloxSound:currentBuses()
		return {
			master = self.masterVolume,
			sfx = self.sfxVolume,
			crowd = ROBLOX_AUDIO_BUSES.crowd,
			music = self.musicVolume,
			whistle = ROBLOX_AUDIO_BUSES.whistle,
		}
	end
	function RobloxSound:volumeFor(key)
		if self.masterMuted then
			return 0
		end
		-- Итог = master * gain шины (AudioMap) для пользовательских master/music/sfx.
		return clamp01(audioVolumeForKey(key, self:currentBuses()))
	end
	function RobloxSound:setVolumes(master, music, sfx, muted)
		self.masterVolume = clamp01(master)
		self.musicVolume = clamp01(music)
		self.sfxVolume = clamp01(sfx)
		self.masterMuted = muted
		local keys = objectKeys(self.sounds)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #keys) then
					break
				end
				local soundKey = keys[i + 1]
				local sound = self.sounds[soundKey]
				local mapKey = self.soundKeys[soundKey]
				if sound ~= nil and mapKey ~= nil then
					local v = self:volumeFor(mapKey)
					pcall(function()
						sound.Volume = v
					end)
				end
			end
		end
	end
	function RobloxSound:setMuted(muted)
		self:setVolumes(self.masterVolume, self.musicVolume, self.sfxVolume, muted)
	end
	function RobloxSound:isMuted()
		return self.masterMuted
	end
	function RobloxSound:busFor(key)
		return audioBusForKey(key)
	end
	function RobloxSound:ensureSound(key)
		local cached = self.sounds[key]
		if cached ~= nil then
			return cached
		end
		if self.unavailable[key] == true then
			return nil
		end
		local folder = self.folder
		if folder == nil then
			self.unavailable[key] = true
			return nil
		end
		local assetId = robloxAssetIdFor(key)
		if assetId == nil then
			-- Нет ключа / status=placeholder / rbxassetid://0 — тихая заглушка.
			self.unavailable[key] = true
			return nil
		end
		local ok, sound = pcall(function()
			local s = Instance.new("Sound")
			s.Name = "Sfx_" .. key
			s.SoundId = assetId
			s.Volume = self:volumeFor(key)
			s.Looped = false
			s.Parent = folder
			return s
		end)
		if not ok then
			self.unavailable[key] = true
			return nil
		end
		self.sounds[key] = sound
		self.soundKeys[key] = key
		return sound
	end
	function RobloxSound:play(key)
		if self.masterMuted then
			return nil
		end
		local sound = self:ensureSound(key)
		if sound == nil then
			return nil
		end
		local ok = pcall(function()
			sound.Volume = self:volumeFor(key)
			sound.TimePosition = 0
			sound:Play()
		end)
		if not ok then
			self.unavailable[key] = true
		end
	end
	function RobloxSound:hasSound(key)
		return self.folder ~= nil and self.unavailable[key] ~= true and robloxAssetIdFor(key) ~= nil
	end
	function RobloxSound:dispose()
		local folder = self.folder
		if folder ~= nil then
			pcall(function()
				return folder:Destroy()
			end)
		end
		local keys = objectKeys(self.sounds)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #keys) then
					break
				end
				self.sounds[keys[i + 1]] = nil
				self.soundKeys[keys[i + 1]] = nil
			end
		end
		self.folder = nil
	end
end
return {
	RobloxSound = RobloxSound,
}
