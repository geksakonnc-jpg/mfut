-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- presentation/CommentaryController.ts — слой 4: текстовый комментарий по MatchEvent[]. Только рендер.
-- Не меняет tick симуляции и не считает физику. Номер тика берётся из ev.tick (без Date.now).
-- Реплики отбираются по приоритету и cooldown (вычисляется из COOLDOWN_S и TICK_HZ, без магических тиков).
local isNil = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").isNil
local TICK_HZ = TS.import(script, game:GetService("ReplicatedStorage"), "presentation", "types").TICK_HZ
--* Приоритеты реплик: больше — важнее. 
local PRIORITY = {
	goal = 10,
	penalty = 9,
	gk_save = 7,
	post_hit = 7,
	offside = 6,
	tackle_hit = 5,
	foul = 4,
}
--* Окно cooldown между репликами, с. 
local COOLDOWN_S = 2.0
--* Окно cooldown в тиках: `COOLDOWN_S * TICK_HZ`. 
local COOLDOWN_TICKS = COOLDOWN_S * TICK_HZ
--* Выданная реплика комментатора. 
--[[
	*
	 * Шаблон реплики для события или undefined, если событие без комментария.
	 * goal → «ГОЛ! {scorer}» (scorerId: имя/ID из data.scorerId; nil → «ГОЛ!»);
	 * post_hit → «Штанга!»; gk_save → «Сейв!»; tackle_hit → «Чистый отбор!» (clean); penalty → «Пенальти!».
	 
]]
local function formatCommentary(ev)
	local _exp = ev.type
	repeat
		if _exp == "goal" then
			local data = ev.data
			return if isNil(data.scorerId) then "ГОЛ!" else `ГОЛ! {data.scorerId}`
		end
		if _exp == "post_hit" then
			return "Штанга!"
		end
		if _exp == "gk_save" then
			return "Сейв!"
		end
		if _exp == "tackle_hit" then
			return if ev.data.clean then "Чистый отбор!" else "Отбор!"
		end
		if _exp == "penalty" then
			return "Пенальти!"
		end
		if _exp == "offside" then
			return "Офсайд!"
		end
		if _exp == "foul" then
			return "Фол!"
		end
		return nil
	until true
end
--[[
	*
	 * CommentaryController: cooldown 2.0 с (120 тиков).
	 * Правило: если с последней выданной реплики прошло < COOLDOWN_TICKS тиков, новая реплика
	 * показывается только при строго более высоком приоритете (перебивает текущую реплику).
	 * Реплики с равным/меньшим приоритетом в окне cooldown игнорируются; события без реплики — тоже.
	 
]]
local CommentaryController
do
	CommentaryController = setmetatable({}, {
		__tostring = function()
			return "CommentaryController"
		end,
	})
	CommentaryController.__index = CommentaryController
	function CommentaryController.new(...)
		local self = setmetatable({}, CommentaryController)
		return self:constructor(...) or self
	end
	function CommentaryController:constructor()
		self.lastLine = nil
		self.lastTick = nil
	end
	function CommentaryController:onEvent(ev)
		local text = formatCommentary(ev)
		if text == nil then
			return nil
		end
		local priority = PRIORITY[ev.type]
		if priority == nil then
			return nil
		end
		if self.lastTick ~= nil then
			local elapsed = ev.tick - self.lastTick
			local _condition = elapsed < COOLDOWN_TICKS
			if _condition then
				local _result = self.lastLine
				if _result ~= nil then
					_result = _result.priority
				end
				local _condition_1 = _result
				if _condition_1 == nil then
					_condition_1 = 0
				end
				_condition = priority <= _condition_1
			end
			if _condition then
				return nil
			end
		end
		local line = {
			tick = ev.tick,
			eventType = ev.type,
			priority = priority,
			text = text,
		}
		self.lastLine = line
		self.lastTick = ev.tick
		return line
	end
	function CommentaryController:onEvents(events)
		local out = {}
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #events) then
					break
				end
				local line = self:onEvent(events[i + 1])
				if line ~= nil then
					table.insert(out, line)
				end
			end
		end
		return out
	end
	function CommentaryController:reset()
		self.lastLine = nil
		self.lastTick = nil
	end
end
return {
	formatCommentary = formatCommentary,
	PRIORITY = PRIORITY,
	COOLDOWN_S = COOLDOWN_S,
	COOLDOWN_TICKS = COOLDOWN_TICKS,
	CommentaryController = CommentaryController,
}
