-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- presentation/MemeController.ts — MEM-02: подписка на MatchEvent → выбор мема по триггеру.
-- Слой 4 (C-§5): 0 изменений core/** и MatchSim — контроллер ничего не пишет в MatchState
-- (инвариант RF-01) и не влияет на hashMatchState. Детерминизм C-§4: выбор = hash(matchSeed,
-- tick, eventId) — один и тот же мем в матче, повторе и Кинотеатре у всех зрителей.
-- Цепочка фильтров C-§4.2: enabled → formats → rarity-гейт режима → анти-спам → окно показа
-- → частота frequencyProfile[mode] → детерминированный выбор. Метрика meme_triggered.
-- Luau-safe: без Map/Set/RegExp/Date.now/Math.random (rbxtsc → presentation в roblox-сборке).
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local arraySlice = _luau.arraySlice
local imul32 = _luau.imul32
local objectKeys = _luau.objectKeys
local sortBy = _luau.sortBy
local strCharCodeAt = _luau.strCharCodeAt
local TICK_HZ = TS.import(script, game:GetService("ReplicatedStorage"), "presentation", "types").TICK_HZ
--* Событие → триггеры мемов (C-§1: единый справочник категорий; category = trigger). 
local EVENT_TRIGGERS = {
	goal = { "goal", "celebration" },
	gk_save = { "save" },
	tackle_hit = { "tackle" },
	foul = { "foul" },
	pass = { "pass" },
	half_time = { "quote" },
}
--* Окна показа (C-§4.2), с. «Сейв — до возобновления» без фазы матча не вычисляется → 3 с. 
local WINDOW_S = {
	goal = 1.5,
	gk_save = 3.0,
	tackle_hit = 2.0,
	foul = 2.0,
	pass = 1.5,
	half_time = 6.0,
}
--* Анти-спам minIntervalSec (C-§4.1) и maxPerMatch по ориентирам частоты за матч. 
local MODE_MIN_INTERVAL_S = {
	arcade = 20,
	standard = 45,
	ranked = 90,
}
local MODE_MAX_PER_MATCH = {
	arcade = 12,
	standard = 6,
	ranked = 2,
}
--* Метрика meme_triggered {id, mode, format, rarity} (C-§4: серверная, для тюнинга). 
local function createMemeController()
	return {
		metrics = {},
		usedIds = {},
		lastShownTick = -1000000,
		shownCount = 0,
	}
end
--[[
	*
	 * Детерминированный hash(matchSeed, tick, eventId) — C-§4. FNV-подобный раунд на imul32;
	 * одинаковые аргументы → одинаковый результат в матче/повторе/Кинотеатре, любой рантайм.
	 
]]
local function memeEventHash(matchSeed, tick, eventId)
	local h = 2166136261
	local mix = function(v)
		h = bit32.rshift(imul32(bit32.bxor(h, (bit32.rshift(v, 0))), 16777619), 0)
	end
	mix(matchSeed)
	mix(tick)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #eventId) then
				break
			end
			mix(strCharCodeAt(eventId, i))
		end
	end
	-- Финальная сглаживающая смесь (avalanche) — 2 раунда.
	h = bit32.rshift((bit32.bxor(h, (bit32.rshift(h, 15)))), 0)
	h = bit32.rshift(imul32(h, 2246822519), 0)
	h = bit32.rshift((bit32.bxor(h, (bit32.rshift(h, 13)))), 0)
	return bit32.rshift(h, 0)
end
local function fpValue(m, mode)
	if mode == "training" then
		return 0
	end
	if mode == "arcade" then
		return m.frequencyProfile.arcade
	end
	if mode == "standard" then
		return m.frequencyProfile.standard
	end
	return m.frequencyProfile.ranked
end
--* Проходит ли мем фильтры C-§4.2 до шанса (enabled/formats/rarity-гейт/анти-спам). 
local function passesFilters(m, cfg, state)
	if m.enabled ~= true then
		return false
	end
	local _formats = m.formats
	local _format = cfg.format
	if (table.find(_formats, _format) or 0) - 1 < 0 then
		return false
	end
	-- Rarity-гейт ranked (C-§4.1): только epic/legendary, blunder выкл.
	if cfg.mode == "ranked" then
		if m.category == "blunder" then
			return false
		end
		if m.rarity ~= "epic" and m.rarity ~= "legendary" then
			return false
		end
	end
	-- Частота режима: fp=0 (training/ranked-common) → никогда.
	if fpValue(m, cfg.mode) <= 0 then
		return false
	end
	-- Анти-спам: id уже показан в матче.
	local _usedIds = state.usedIds
	local _id = m.id
	if (table.find(_usedIds, _id) or 0) - 1 >= 0 then
		return false
	end
	return true
end
local function metricIndex(metrics, id)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #metrics) then
				break
			end
			if (metrics[i + 1]).id == id then
				return i
			end
		end
	end
	return -1
end
--[[
	*
	 * Обработка пачки событий. Чистая: state не мутируется, новый state + shown[].
	 * events — свежие события (от HUD/сима), nowTick — тик вызова (окно показа C-§4.2).
	 
]]
local function onMatchEvents(state, cfg, events, nowTick)
	local s = state
	local shown = {}
	local _condition = MODE_MAX_PER_MATCH[cfg.mode]
	if _condition == nil then
		_condition = 0
	end
	local maxPerMatch = _condition
	local _condition_1 = MODE_MIN_INTERVAL_S[cfg.mode]
	if _condition_1 == nil then
		_condition_1 = 3600
	end
	local minIntervalTicks = _condition_1 * TICK_HZ
	do
		local ei = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				ei += 1
			else
				_shouldIncrement = true
			end
			if not (ei < #events) then
				break
			end
			local ev = events[ei + 1]
			if s.shownCount >= maxPerMatch then
				break
			end
			local triggers = EVENT_TRIGGERS[ev.type]
			if triggers == nil then
				continue
			end
			-- Окно показа (C-§4.2): событие уже должно быть свежим относительно nowTick.
			local _condition_2 = WINDOW_S[ev.type]
			if _condition_2 == nil then
				_condition_2 = 1.5
			end
			local windowTicks = _condition_2 * TICK_HZ
			if nowTick - ev.tick > windowTicks then
				continue
			end
			-- Анти-спам: minInterval от последнего показа.
			if ev.tick - s.lastShownTick < minIntervalTicks then
				continue
			end
			-- Кандидаты: оба каталога, триггер совпал, фильтры прошли.
			local cands = {}
			do
				local i = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						i += 1
					else
						_shouldIncrement_1 = true
					end
					if not (i < #cfg.situational.memes) then
						break
					end
					local m = cfg.situational.memes[i + 1]
					local _trigger = m.trigger
					local _condition_3 = (table.find(triggers, _trigger) or 0) - 1 >= 0
					if _condition_3 then
						_condition_3 = passesFilters(m, cfg, s)
					end
					if _condition_3 then
						local _arg0 = {
							m = m,
							kind = "situational",
						}
						table.insert(cands, _arg0)
					end
				end
			end
			do
				local i = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						i += 1
					else
						_shouldIncrement_1 = true
					end
					if not (i < #cfg.commentary.memes) then
						break
					end
					local m = cfg.commentary.memes[i + 1]
					local _trigger = m.trigger
					local _condition_3 = (table.find(triggers, _trigger) or 0) - 1 >= 0
					if _condition_3 then
						_condition_3 = passesFilters(m, cfg, s)
					end
					if _condition_3 then
						local _arg0 = {
							m = m,
							kind = "commentary",
						}
						table.insert(cands, _arg0)
					end
				end
			end
			if #cands == 0 then
				continue
			end
			-- Детерминированный hash события (eventId: type+tick+индекс в пачке).
			local h = memeEventHash(cfg.matchSeed, ev.tick, `{ev.type}:{ev.tick}:{ei}`)
			-- Частота frequencyProfile[mode]: шанс показа.
			local chance = (h % 10000) / 10000
			local maxFp = 0
			do
				local i = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						i += 1
					else
						_shouldIncrement_1 = true
					end
					if not (i < #cands) then
						break
					end
					local fp = fpValue((cands[i + 1]).m, cfg.mode)
					if fp > maxFp then
						maxFp = fp
					end
				end
			end
			if chance >= maxFp then
				continue
			end
			-- Детерминированный выбор: сортировка по id → индекс из старшего слова hash.
			sortBy(cands, function(a, b)
				return if a.m.id < b.m.id then -1 elseif a.m.id > b.m.id then 1 else 0
			end)
			local idx = (bit32.rshift(h, 16)) % #cands
			local pick = cands[idx + 1]
			-- Применение показа.
			local _result
			if pick.kind == "situational" then
				local _condition_3 = (pick.m).displayKey
				if _condition_3 == nil then
					_condition_3 = ""
				end
				_result = _condition_3
			else
				local _condition_3 = (pick.m).captionKey
				if _condition_3 == nil then
					_condition_3 = ""
				end
				_result = _condition_3
			end
			local textKey = _result
			local _arg0 = {
				id = pick.m.id,
				kind = pick.kind,
				trigger = pick.m.trigger,
				rarity = pick.m.rarity,
				tick = ev.tick,
				textKey = textKey,
			}
			table.insert(shown, _arg0)
			local used = arraySlice(s.usedIds)
			local _id = pick.m.id
			table.insert(used, _id)
			local mi = metricIndex(s.metrics, pick.m.id)
			local metrics = arraySlice(s.metrics)
			if mi >= 0 then
				local row = metrics[mi + 1]
				local _object = table.clone(row)
				setmetatable(_object, nil)
				_object.count = row.count + 1
				metrics[mi + 1] = _object
			else
				local _arg0_1 = {
					id = pick.m.id,
					mode = cfg.mode,
					format = cfg.format,
					rarity = pick.m.rarity,
					count = 1,
				}
				table.insert(metrics, _arg0_1)
			end
			s = {
				metrics = metrics,
				usedIds = used,
				lastShownTick = ev.tick,
				shownCount = s.shownCount + 1,
			}
		end
	end
	return {
		state = s,
		shown = shown,
	}
end
--* Развёртка метрики в строки {id, mode, format, rarity} (серверная, C-§4). 
local function metricRows(state)
	return state.metrics
end
--* Все ключи режимов частоты (для C12/MEM-04). 
local FREQUENCY_MODE_KEYS = { "arcade", "standard", "ranked" }
--* Длина справочника триггеров (экспорт для тестов). 
local function eventTriggerCount()
	return #objectKeys(EVENT_TRIGGERS)
end
--* Триггеры мемов для типа события (C12 «Тест триггера» использует тот же маппинг). 
local function triggersForEvent(eventType)
	local t = EVENT_TRIGGERS[eventType]
	return if t ~= nil then t else {}
end
return {
	createMemeController = createMemeController,
	memeEventHash = memeEventHash,
	onMatchEvents = onMatchEvents,
	metricRows = metricRows,
	eventTriggerCount = eventTriggerCount,
	triggersForEvent = triggersForEvent,
	FREQUENCY_MODE_KEYS = FREQUENCY_MODE_KEYS,
}
