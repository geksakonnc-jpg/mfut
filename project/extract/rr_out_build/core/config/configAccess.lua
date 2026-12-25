-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
local isArray = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").isArray
-- core/config/configAccess.ts — чистые безопасные геттеры для "сырых" секций конфига (player.assist_pass,
-- player.shot_assist, controls.*). Без IO, без движков; числа берутся ТОЛЬКО из cfg (никаких копий констант).
--* Вложенный объект или undefined. 
local function cfgObject(v)
	local _v = v
	return if type(_v) == "table" then v else nil
end
--* Конечное число из unknown; undefined, если не число. 
local function cfgNumber(v)
	local _v = v
	local _condition = type(_v) == "number"
	if _condition then
		_condition = math.isfinite(v)
	end
	return if _condition then v else nil
end
--* Строка из unknown; undefined, если не строка. 
local function cfgString(v)
	local _v = v
	return if type(_v) == "string" then v else nil
end
--* Массив чисел из unknown (только конечные элементы). 
local function cfgNumberArray(v)
	local out = {}
	if not isArray(v) then
		return out
	end
	for _, x in v do
		local n = cfgNumber(x)
		if n ~= nil then
			table.insert(out, n)
		end
	end
	return out
end
--* Ключ по имени в Record<string, unknown>. 
local function cfgChild(obj, key)
	return if obj then cfgObject(obj[key]) else nil
end
--* Поле объекта с дефолтом-ошибкой: если конфиг неполон — RangeError (лучше упасть, чем взять магическое число). 
local function cfgRequireNumber(obj, key, where)
	local n = cfgNumber(if obj then obj[key] else nil)
	if n == nil then
		error("cfg: отсутствует числовой ключ " .. where .. "." .. key)
	end
	return n
end
--* Секция конфига как Record (например cfg.controls / cfg.player). 
local function cfgSection(cfg, key)
	return (cfg[key]) or {}
end
--* Точечный поиск ключа по пути "a.b.c" в сыром объекте конфига. 
local function cfgLookup(raw, path)
	local cur = raw
	local parts = string.split(path, ".")
	for _, part in parts do
		local o = cfgObject(cur)
		if not o then
			return nil
		end
		cur = o[part]
	end
	return cur
end
return {
	cfgObject = cfgObject,
	cfgNumber = cfgNumber,
	cfgString = cfgString,
	cfgNumberArray = cfgNumberArray,
	cfgChild = cfgChild,
	cfgRequireNumber = cfgRequireNumber,
	cfgSection = cfgSection,
	cfgLookup = cfgLookup,
}
