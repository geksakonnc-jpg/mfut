-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- presentation/TutorialSteps.ts — слой 4: выбор шагов обучающего оверлея по фазе/событиям.
-- Чистый TS (без React/DOM/core); числа/тексты — из config/tutorial.json. Детерминировано.
local tutorialJson = TS.import(script, game:GetService("ReplicatedStorage"), "config", "tutorial")
local DEFAULT_TUTORIAL = tutorialJson
--* Предикат активации триггера по текущему снимку и событиям тика. 
local function triggerActive(trigger, snapshot, events)
	repeat
		if trigger == "kickoff" then
			return snapshot.phase == "kickoff"
		end
		if trigger == "in_play" then
			return snapshot.phase == "in_play"
		end
		if trigger == "has_ball" then
			local _exp = snapshot.players
			-- ▼ ReadonlyArray.some ▼
			local _result = false
			local _callback = function(p)
				return p.flags.hasBall
			end
			for _k, _v in _exp do
				if _callback(_v, _k - 1, _exp) then
					_result = true
					break
				end
			end
			-- ▲ ReadonlyArray.some ▲
			return _result
		end
		if trigger == "shot_charged" then
			local _exp = snapshot.players
			-- ▼ ReadonlyArray.some ▼
			local _result = false
			local _callback = function(p)
				return p.chargeRatio > 0.3
			end
			for _k, _v in _exp do
				if _callback(_v, _k - 1, _exp) then
					_result = true
					break
				end
			end
			-- ▲ ReadonlyArray.some ▲
			return _result
		end
		if trigger == "opponent_ball" then
			return snapshot.phase == "in_play" and snapshot.ball.state == "held"
		end
		if trigger == "goal" then
			-- ▼ ReadonlyArray.some ▼
			local _result = false
			local _callback = function(e)
				return e.type == "goal"
			end
			for _k, _v in events do
				if _callback(_v, _k - 1, events) then
					_result = true
					break
				end
			end
			-- ▲ ReadonlyArray.some ▲
			return _result
		end
		if trigger == "foul" then
			-- ▼ ReadonlyArray.some ▼
			local _result = false
			local _callback = function(e)
				return e.type == "foul"
			end
			for _k, _v in events do
				if _callback(_v, _k - 1, events) then
					_result = true
					break
				end
			end
			-- ▲ ReadonlyArray.some ▲
			return _result
		end
		if trigger == "half_time" then
			-- ▼ ReadonlyArray.some ▼
			local _result = false
			local _callback = function(e)
				return e.type == "half_time"
			end
			for _k, _v in events do
				if _callback(_v, _k - 1, events) then
					_result = true
					break
				end
			end
			-- ▲ ReadonlyArray.some ▲
			return _result
		end
		if trigger == "full_time" then
			-- ▼ ReadonlyArray.some ▼
			local _result = false
			local _callback = function(e)
				return e.type == "full_time"
			end
			for _k, _v in events do
				if _callback(_v, _k - 1, events) then
					_result = true
					break
				end
			end
			-- ▲ ReadonlyArray.some ▲
			return _result
		end
		return false
	until true
end
--* Шаги, которые сейчас активны и ещё не просмотрены (seen по id). 
local function tutorialStepsFor(snapshot, events, seen, cfg)
	if cfg == nil then
		cfg = DEFAULT_TUTORIAL
	end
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
			if not (i < #cfg.steps) then
				break
			end
			local step = cfg.steps[i + 1]
			if seen[step.id] then
				continue
			end
			if triggerActive(step.trigger, snapshot, events) then
				table.insert(out, step)
			end
		end
	end
	return out
end
return {
	triggerActive = triggerActive,
	tutorialStepsFor = tutorialStepsFor,
}
