-- Compiled with roblox-ts v2.3.0
-- shared/luau.ts — кросс-совместимый слой Luau (rbxts) / Node (Vitest).
-- В Luau/rbxts нет JS-глобалей (Array.isArray, Object.keys, Math.*, String.prototype.slice и т.п.),
-- поэтому core/stats/presentation используют эти обёртки и нативные Luau-глобалы (math, string, bit32).
--* Ключи собственного перечисления (замена Object.keys) через pairs (for..in не поддерживается rbxts). 
local function objectKeys(obj)
	local out = {}
	for k in pairs(obj) do
		table.insert(out, k)
	end
	return out
end
--[[
	*
	 * Замена Array.isArray.
	 * В Node массивы опознаются по числовому length; в Luau массив — таблица с числовыми ключами.
	 * Пустая таблица в Luau неотличима от пустого объекта и здесь даёт false (во всех текущих
	 * вызовах это безопасно: пустой массив обрабатывается так же, как отсутствие элементов).
	 
]]
local function isArray(v)
	if type(v) ~= "table" then
		return false
	end
	local rec = v
	-- Node.js Array: числовое свойство length.
	if type(rec.length) == "number" then
		return true
	end
	-- Luau: у массивов числовые ключи (1..n), у объектов — строковые.
	for rawKey in pairs(rec) do
		local key = rawKey
		if type(key) == "number" then
			return true
		end
	end
	return false
end
--* Таблица-объект (не массив): замена `typeof v === "object" && v !== null`. 
local function isPlainObject(v)
	local _v = v
	local _condition = type(_v) == "table"
	if _condition then
		_condition = not isArray(v)
	end
	return _condition
end
--* Тип-совместимый nil для полей `contracts.ts` с `T | null` (в рантайме undefined → nil в Luau). 
local LUA_NIL = nil
--* Проверка nil для полей контрактов (в Node-фикстурах null, в рантайме LUA_NIL/undefined); rbxts не поддерживает `==`. 
local function isNil(v)
	return type(v) == "nil"
end
--* Копия/срез массива без JS Array.prototype.slice (не входит в compiler-types). 
local function arraySlice(src, start, endIdx)
	if start == nil then
		start = 0
	end
	local len = #src
	local a = if start < 0 then len + start else start
	if a < 0 then
		a = 0
	end
	if a > len then
		a = len
	end
	local b = if endIdx == nil then len elseif endIdx < 0 then len + endIdx else endIdx
	if b < 0 then
		b = 0
	end
	if b > len then
		b = len
	end
	local out = {}
	do
		local i = a
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < b) then
				break
			end
			out[#out + 1] = src[i + 1]
		end
	end
	return out
end
--* JS String.prototype.slice (0-based, отрицательные индексы) поверх string.sub. 
local function strSlice(s, start0, end0)
	local len = #s
	local start = if start0 < 0 then len + start0 else start0
	if start < 0 then
		start = 0
	end
	if start > len then
		start = len
	end
	local endIdx = if end0 == nil then len elseif end0 < 0 then len + end0 else end0
	if endIdx < 0 then
		endIdx = 0
	end
	if endIdx > len then
		endIdx = len
	end
	if endIdx <= start then
		return ""
	end
	return string.sub(s, start + 1, endIdx)
end
--* JS String.prototype.charCodeAt (0-based); вне диапазона возвращает 0. 
local function strCharCodeAt(s, index0)
	if index0 < 0 or index0 >= #s then
		return 0
	end
	local b = string.byte(s, index0 + 1)
	return b
end
--* JS String.prototype.indexOf (0-based, -1 если не найдено); без string.find — sub-цикл. 
local function strIndexOf(s, search, fromIndex0)
	if fromIndex0 == nil then
		fromIndex0 = 0
	end
	local len = #s
	local slen = #search
	local from = fromIndex0
	if from < 0 then
		from = 0
	end
	if from > len then
		from = len
	end
	if slen == 0 then
		return from
	end
	local last = len - slen
	do
		local i = from
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i <= last) then
				break
			end
			if string.sub(s, i + 1, i + slen) == search then
				return i
			end
		end
	end
	return -1
end
--* JS String.prototype.startsWith; только string.sub, без string.find. 
local function strStartsWith(s, prefix)
	return #prefix <= #s and string.sub(s, 1, #prefix) == prefix
end
--* JS String.prototype.endsWith поверх string.sub. 
local function strEndsWith(s, suffix)
	local len = #s
	local slen = #suffix
	if slen > len then
		return false
	end
	if slen == 0 then
		return true
	end
	return string.sub(s, len - slen + 1, len) == suffix
end
--* JS String.prototype.replace(search, replacement) для литеральной первой подстроки, без RegExp. 
local function strReplaceLiteral(s, search, replacement)
	local slen = #search
	if slen == 0 then
		return replacement .. s
	end
	local idx = strIndexOf(s, search, 0)
	if idx < 0 then
		return s
	end
	return string.sub(s, 1, idx) .. replacement .. string.sub(s, idx + slen + 1)
end
-- Одноразовая проба рантайма: в Luau Array.sort принимает boolean-компаратор, в Node (JS) — числовой.
-- [2,1].sort((a,b) => a < b) в Node возвращает [2,1] (true=1 > 0), в Luau — [1,2].
local luauSortUsesBoolean = (function()
	local probe = { 2, 1 }
	table.sort(probe, function(a, b)
		return a < b
	end)
	return probe[1] == 1
end)()
--* Кросс-платформенная сортировка по числовому компаратору (см. luauSortUsesBoolean). 
local function sortBy(arr, cmp)
	local target = arr
	if luauSortUsesBoolean then
		table.sort(target, function(a, b)
			return cmp(a, b) < 0
		end)
	else
		local _cmp = cmp
		table.sort(target, _cmp)
	end
end
--* Точный эквивалент Math.imul (ToInt32) на bit32 + арифметике; без >>> и без потери точности. 
local function imul32(a, b)
	local aLow = bit32.band(a, 0xffff)
	local aHigh = bit32.band(bit32.rshift(a, 16), 0xffff)
	local bLow = bit32.band(b, 0xffff)
	local bHigh = bit32.band(bit32.rshift(b, 16), 0xffff)
	local low = aLow * bLow
	local cross = aHigh * bLow + aLow * bHigh
	local mid = bit32.lshift(bit32.band(cross, 0xffff), 16)
	local u = bit32.band(low + mid, 0xffffffff)
	return if u >= 0x80000000 then u - 0x100000000 else u
end
--* Евклидова норма двух компонент через math.sqrt (без Math.hypot). 
local function hypot(x, y)
	return math.sqrt(x * x + y * y)
end
--* Шестнадцатеричная строка беззнакового 32-битного значения (Luau string.format("%x", n)). 
local function intToHex(n)
	return string.format("%x", n)
end
return {
	objectKeys = objectKeys,
	isArray = isArray,
	isPlainObject = isPlainObject,
	isNil = isNil,
	arraySlice = arraySlice,
	strSlice = strSlice,
	strCharCodeAt = strCharCodeAt,
	strIndexOf = strIndexOf,
	strStartsWith = strStartsWith,
	strEndsWith = strEndsWith,
	strReplaceLiteral = strReplaceLiteral,
	sortBy = sortBy,
	imul32 = imul32,
	hypot = hypot,
	intToHex = intToHex,
	LUA_NIL = LUA_NIL,
}
