-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- core/match/MatchClock.ts — компенсированное время (added time) в конце половины.
-- Чистый детерминированный TS strict: без движков/DOM/IO, без BigInt/Set/Map/RegExp/Date.now/math.random.
-- Все числа — из config/meta.json (rules.added_time); fallback — канонические значения.
-- added time НЕ входит в замороженный shared/contracts.ts (MatchClock/HudSnapshot) и живёт только в ядре.
local metaJson = TS.import(script, game:GetService("ReplicatedStorage"), "config", "meta")
--* Параметры компенсированного времени (сек за событие). 
--* Канонические значения по умолчанию (если meta.json отсутствует/повреждён). 
local DEFAULT_ADDED_TIME = {
	goal_sec = 0.5,
	foul_sec = 0.15,
	out_sec = 0.2,
	penalty_sec = 0.5,
}
local function num(v, fallback)
	local _v = v
	local _condition = type(_v) == "number"
	if _condition then
		_condition = math.isfinite(v)
	end
	return if _condition then v else fallback
end
--* Чтение rules.added_time из config/meta.json. 
local function readAddedTimeConfig()
	local _result = metaJson.rules
	if _result ~= nil then
		_result = _result.added_time
	end
	local _condition = _result
	if _condition == nil then
		_condition = {}
	end
	local raw = _condition
	return {
		goal_sec = num(raw.goal_sec, DEFAULT_ADDED_TIME.goal_sec),
		foul_sec = num(raw.foul_sec, DEFAULT_ADDED_TIME.foul_sec),
		out_sec = num(raw.out_sec, DEFAULT_ADDED_TIME.out_sec),
		penalty_sec = num(raw.penalty_sec, DEFAULT_ADDED_TIME.penalty_sec),
	}
end
--* Тихо добавляемого времени (в тиках) за событие указанного типа; 0 для событий без паузы. 
local function addedTicksForEvent(evType, cfg, dt)
	local sec = 0
	repeat
		local _fallthrough = false
		if evType == "goal" then
			sec = cfg.goal_sec
			break
		end
		if evType == "foul" then
			sec = cfg.foul_sec
			break
		end
		if evType == "penalty" then
			sec = cfg.penalty_sec
			break
		end
		if evType == "out_touch" then
			_fallthrough = true
		end
		if _fallthrough or evType == "out_goal_left" then
			_fallthrough = true
		end
		if _fallthrough or evType == "out_goal_right" then
			_fallthrough = true
		end
		if _fallthrough or evType == "goal_kick" then
			sec = cfg.out_sec
			break
		end
		return 0
	until true
	return if sec > 0 then math.max(1, math.round(sec / dt)) else 0
end
--* Завершается ли половина: halfElapsed >= halfTimeTicks + addedTimeTicks. 
local function shouldEndHalf(halfElapsed, halfTimeTicks, addedTimeTicks)
	return halfElapsed >= halfTimeTicks + addedTimeTicks
end
return {
	readAddedTimeConfig = readAddedTimeConfig,
	addedTicksForEvent = addedTicksForEvent,
	shouldEndHalf = shouldEndHalf,
}
