-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/shared/ArcadeFormats.ts — чистые описания форматов/режимов Roblox Arcade (3v3, 5v5; A/C)
-- и геометрия поля из config/*.json. Без Roblox-глобалей (Node/Vitest + roblox-ts).
local resolveFormat = TS.import(script, game:GetService("ReplicatedStorage"), "core", "config", "ConfigLoader").resolveFormat
local imul32 = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").imul32
local _init_shared = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "init.shared")
local ARCADE_MATCH_SLOTS_3V3 = _init_shared.ARCADE_MATCH_SLOTS_3V3
local ARCADE_MATCH_SLOTS_5V5 = _init_shared.ARCADE_MATCH_SLOTS_5V5
local U32_MOD = _init_shared.U32_MOD
--* Режимы демо: A — 1 человек + AI-партнёры против ботов; C — все боты (наблюдатели). 
--* 3v3: 8 слотов (4+4: GK + 3 полевых на команду). 
local ARCADE_FORMAT_3V3 = {
	id = "3v3",
	label = "3v3",
	slotIds = { 1, 2, 3, 4, 101, 102, 103, 104 },
	slotTeams = { 0, 0, 0, 0, 1, 1, 1, 1 },
	teamSize = 4,
	matchSlots = ARCADE_MATCH_SLOTS_3V3,
}
--* 5v5: 12 слотов (6+6: GK + 5 полевых на команду). 
local ARCADE_FORMAT_5V5 = {
	id = "5v5",
	label = "5v5",
	slotIds = { 1, 2, 3, 4, 5, 6, 101, 102, 103, 104, 105, 106 },
	slotTeams = { 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1 },
	teamSize = 6,
	matchSlots = ARCADE_MATCH_SLOTS_5V5,
}
local ARCADE_FORMATS = {
	["3v3"] = ARCADE_FORMAT_3V3,
	["5v5"] = ARCADE_FORMAT_5V5,
}
--* Удаление пробельных ASCII-символов по краям (без JS String.prototype.trim). 
local function trimAscii(s)
	local len = #s
	local a = 1
	local b = len
	while a <= b do
		local bytes = { string.byte(s, a) }
		local c = if bytes[1] ~= nil then (bytes[1]) else 0
		if c > 32 then
			break
		end
		a += 1
	end
	while b >= a do
		local bytes = { string.byte(s, b) }
		local c = if bytes[1] ~= nil then (bytes[1]) else 0
		if c > 32 then
			break
		end
		b -= 1
	end
	if a > b then
		return ""
	end
	return string.sub(s, a, b)
end
--* Нормализация id формата: неизвестное значение → 3v3. 
local function normalizeArcadeFormatId(raw)
	if type(raw) == "string" then
		local s = string.lower(trimAscii(raw))
		if s == "5v5" then
			return "5v5"
		end
	end
	return "3v3"
end
local function resolveArcadeFormat(formatId)
	local id = normalizeArcadeFormatId(formatId)
	return ARCADE_FORMATS[id]
end
--* Нормализация режима: "A" | "C"; неизвестное/пустое → "A". 
local function normalizeArcadeGameMode(raw)
	if type(raw) == "string" then
		local s = string.upper(trimAscii(raw))
		if s == "C" then
			return "C"
		end
	end
	return "A"
end
--* Следующий сид матча (LCG, детерминированный; новый на каждый матч/рематч). 
local function nextMatchSeed(prevSeed)
	local base = if math.isfinite(prevSeed) then math.floor(prevSeed) else 0
	local nextSeed = (imul32(base, 1664525) + 1013904223) % U32_MOD
	if nextSeed < 0 then
		nextSeed += U32_MOD
	end
	if nextSeed == 0 then
		nextSeed = 1
	end
	return nextSeed
end
--* Геометрия поля/ворот для клиентских авто-правил (из конфига формата). 
--[[
	*
	 * Геометрия поля для формата из config/match.json через resolveFormat.
	 * base goal.line_x в конфиге задан под 3v3 (30) и не масштабируется resolveFormat,
	 * поэтому линия ворот берётся из half_x поля формата (MatchSim считает голы по halfX).
	 
]]
local function geometryForFormat(cfg, formatId)
	local id = normalizeArcadeFormatId(formatId)
	local rf = resolveFormat(cfg, id)
	if rf == nil then
		local field = cfg.match.field
		local goal = cfg.match.goal
		return {
			formatId = id,
			halfX = field.half_x,
			halfZ = field.half_z,
			goalLineX = field.half_x,
			goalHalfWidth = goal.half_width,
			goalHeight = goal.height,
		}
	end
	return {
		formatId = id,
		halfX = rf.field.half_x,
		halfZ = rf.field.half_z,
		goalLineX = rf.field.half_x,
		goalHalfWidth = rf.goal.half_width,
		goalHeight = rf.goal.height,
	}
end
return {
	normalizeArcadeFormatId = normalizeArcadeFormatId,
	resolveArcadeFormat = resolveArcadeFormat,
	normalizeArcadeGameMode = normalizeArcadeGameMode,
	nextMatchSeed = nextMatchSeed,
	geometryForFormat = geometryForFormat,
	ARCADE_FORMAT_3V3 = ARCADE_FORMAT_3V3,
	ARCADE_FORMAT_5V5 = ARCADE_FORMAT_5V5,
	ARCADE_FORMATS = ARCADE_FORMATS,
}
