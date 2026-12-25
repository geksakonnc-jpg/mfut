-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/shared/AudioMap.ts — карта звуков Roblox (config/roblox_audio_map.json) и аудио-шины.
-- Источник asset id: config/roblox_audio_map.json (H10.5a), попадает в рантайм через
-- ROBLOX_CONFIG_BUNDLE (tools/genRobloxConfig.mjs копирует все config/*.json, кроме schema_meta.json).
-- Не путать с config/audio_map.json (общая карта событий/криков/slow-mo, не Roblox).
-- Кросс-платформенный модуль (Node/Vitest + roblox-ts), без Roblox-сервисов.
local ROBLOX_CONFIG_BUNDLE = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "configBundle").ROBLOX_CONFIG_BUNDLE
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local isPlainObject = _luau.isPlainObject
local objectKeys = _luau.objectKeys
local strStartsWith = _luau.strStartsWith
--* Имя файла карты в configBundle. 
local ROBLOX_AUDIO_MAP_FILE = "roblox_audio_map.json"
local function readString(rec, key)
	local v = rec[key]
	return if type(v) == "string" then v else ""
end
--* Разбор сырого JSON карты в устойчивую структуру (отсутствие полей — пустые значения, без ошибок). 
local function parseRobloxAudioMap(raw)
	local sounds = {}
	if not isPlainObject(raw) then
		return {
			version = "",
			schema = "",
			sounds = sounds,
		}
	end
	local version = readString(raw, "version")
	local schema = readString(raw, "schema")
	local rawSounds = raw.sounds
	if isPlainObject(rawSounds) then
		local keys = objectKeys(rawSounds)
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
				local key = keys[i + 1]
				local entry = rawSounds[key]
				if not isPlainObject(entry) then
					continue
				end
				sounds[key] = {
					rbxassetid = readString(entry, "rbxassetid"),
					status = readString(entry, "status"),
				}
			end
		end
	end
	return {
		version = version,
		schema = schema,
		sounds = sounds,
	}
end
--* Валидный ли это rbxassetid (не пустой и не rbxassetid://0). 
local function isPlayableAssetId(assetId)
	return strStartsWith(assetId, "rbxassetid://") and assetId ~= "rbxassetid://" and assetId ~= "rbxassetid://0"
end
--* Играбельная запись: status === "found" и валидный rbxassetid. Placeholder/0 — тихий пропуск. 
local function isPlayableAudioEntry(entry)
	return entry ~= nil and entry.status == "found" and isPlayableAssetId(entry.rbxassetid)
end
--* Карта из configBundle (если файла нет в бандле — пустая карта, тихий fallback). 
local ROBLOX_AUDIO_MAP = parseRobloxAudioMap(ROBLOX_CONFIG_BUNDLE[ROBLOX_AUDIO_MAP_FILE])
--* rbxassetid по ключу или undefined (нет ключа / placeholder / rbxassetid://0). 
local function robloxAssetIdFor(key, map)
	if map == nil then
		map = ROBLOX_AUDIO_MAP
	end
	local entry = map.sounds[key]
	if not isPlayableAudioEntry(entry) then
		return nil
	end
	return entry.rbxassetid
end
-- ───────────────────── Аудио-шины и громкости ─────────────────────
-- TBD(H10-T3): отдельные volume-токены в assets/design_system.json не заведены;
-- значения ниже синхронизированы с секцией audioBuses (H10-T1) и вынесены в одну таблицу.
-- Когда шины появятся в configBundle — заменить ROBLOX_AUDIO_BUSES на чтение из бандла.
local ROBLOX_AUDIO_BUSES = {
	master = 0.9,
	sfx = 0.85,
	crowd = 0.7,
	music = 0.6,
	whistle = 0.8,
}
--* Шина по ключу звука: свистки → whistle, трибуны/эмбиент → crowd, музыка → music, остальное → sfx. 
local function audioBusForKey(key)
	if strStartsWith(key, "whistle_") or key == "referee_whistle" then
		return "whistle"
	end
	if strStartsWith(key, "crowd_") or strStartsWith(key, "ambience_") then
		return "crowd"
	end
	if strStartsWith(key, "music_") then
		return "music"
	end
	return "sfx"
end
--* Итоговая громкость Sound = master * gain шины, clamp [0, 1]. 
local function audioVolumeForKey(key, buses)
	if buses == nil then
		buses = ROBLOX_AUDIO_BUSES
	end
	local bus = audioBusForKey(key)
	local gain = buses[bus]
	local v = buses.master * gain
	return if v < 0 then 0 elseif v > 1 then 1 else v
end
-- ───────────────────── События матча → ключи звуков ─────────────────────
local function readBallKickMinSpeed()
	local raw = ROBLOX_CONFIG_BUNDLE["audio_map.json"]
	if not isPlainObject(raw) then
		return nil
	end
	local events = raw.events
	if not isPlainObject(events) then
		return nil
	end
	local ballKick = events.ball_kick
	if not isPlainObject(ballKick) then
		return nil
	end
	local minSpeed = ballKick.min_speed
	return if type(minSpeed) == "number" then minSpeed else nil
end
local ROBLOX_BALL_KICK_MIN_SPEED = readBallKickMinSpeed()
--* Соответствие типов MatchEvent ключам config/roblox_audio_map.json. 
local ROBLOX_EVENT_SOUNDS = {
	kickoff = {
		keys = { "whistle_start" },
	},
	goal = {
		keys = { "crowd_roar" },
	},
	out_touch = {
		keys = { "whistle_out" },
	},
	out_goal_left = {
		keys = { "whistle_out" },
	},
	out_goal_right = {
		keys = { "whistle_out" },
	},
	foul = {
		keys = { "whistle_foul" },
	},
	penalty = {
		keys = { "whistle_penalty" },
	},
	half_time = {
		keys = { "whistle_halftime" },
	},
	full_time = {
		keys = { "whistle_fulltime" },
	},
	ball_kick = {
		keys = { "kick" },
		minSpeed = ROBLOX_BALL_KICK_MIN_SPEED,
	},
	shot = {
		keys = { "crowd_anticipation" },
	},
	post_hit = {
		keys = { "post_ding" },
	},
	gk_save = {
		keys = { "gk_save" },
	},
	tackle_hit = {
		keys = { "body_thud" },
	},
}
return {
	parseRobloxAudioMap = parseRobloxAudioMap,
	isPlayableAssetId = isPlayableAssetId,
	isPlayableAudioEntry = isPlayableAudioEntry,
	robloxAssetIdFor = robloxAssetIdFor,
	audioBusForKey = audioBusForKey,
	audioVolumeForKey = audioVolumeForKey,
	ROBLOX_AUDIO_MAP_FILE = ROBLOX_AUDIO_MAP_FILE,
	ROBLOX_AUDIO_MAP = ROBLOX_AUDIO_MAP,
	ROBLOX_AUDIO_BUSES = ROBLOX_AUDIO_BUSES,
	ROBLOX_BALL_KICK_MIN_SPEED = ROBLOX_BALL_KICK_MIN_SPEED,
	ROBLOX_EVENT_SOUNDS = ROBLOX_EVENT_SOUNDS,
}
