-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- presentation/TutorialController.ts — слой 4: состояние обучающего оверлея (пропуск/завершение шагов).
-- Чистый TS без React/DOM/core; шаги и триггеры — из presentation/TutorialSteps.ts и config/tutorial.json.
local tutorialJson = TS.import(script, game:GetService("ReplicatedStorage"), "config", "tutorial")
local arraySlice = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").arraySlice
local tutorialStepsFor = TS.import(script, game:GetService("ReplicatedStorage"), "presentation", "TutorialSteps").tutorialStepsFor
local MAX_TUTORIAL_STEPS = 10
local DEFAULT_TUTORIAL_CONFIG = tutorialJson
local function createTutorialState()
	return {
		seen = {},
		skipped = false,
		completed = false,
	}
end
--* Все шаги конфига отмечены просмотренными. 
local function allStepsSeen(state, cfg)
	if cfg == nil then
		cfg = DEFAULT_TUTORIAL_CONFIG
	end
	if #cfg.steps == 0 then
		return false
	end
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
			if not state.seen[cfg.steps[i + 1].id] then
				return false
			end
		end
	end
	return true
end
--* Помечает шаг просмотренным; завершает туториал, когда просмотрены все шаги. 
local function completeTutorialStep(state, stepId, cfg)
	if cfg == nil then
		cfg = DEFAULT_TUTORIAL_CONFIG
	end
	local _object = table.clone(state.seen)
	setmetatable(_object, nil)
	_object[stepId] = true
	local seen = _object
	local nextState = {
		seen = seen,
		skipped = state.skipped,
		completed = state.completed,
	}
	if not nextState.completed and allStepsSeen(nextState, cfg) then
		nextState.completed = true
	end
	return nextState
end
--* Принудительное завершение туториала. 
local function completeTutorial(state)
	local _object = {}
	local _left = "seen"
	local _object_1 = table.clone(state.seen)
	setmetatable(_object_1, nil)
	_object[_left] = _object_1
	_object.skipped = state.skipped
	_object.completed = true
	return _object
end
--* Пропуск туториала: больше шаги не показываются. 
local function skipTutorial(state)
	local _object = {}
	local _left = "seen"
	local _object_1 = table.clone(state.seen)
	setmetatable(_object_1, nil)
	_object[_left] = _object_1
	_object.skipped = true
	_object.completed = true
	return _object
end
--* Активные шаги для оверлея (не более MAX_TUTORIAL_STEPS); после пропуска/завершения — пусто. 
local function activeTutorialSteps(state, snapshot, events, cfg)
	if cfg == nil then
		cfg = DEFAULT_TUTORIAL_CONFIG
	end
	if state.skipped or state.completed then
		return {}
	end
	return arraySlice(tutorialStepsFor(snapshot, events, state.seen, cfg), 0, MAX_TUTORIAL_STEPS)
end
--* Отмечает все текущие активные шаги просмотренными (для автоперехода по таймеру/действию). 
local function acknowledgeActiveSteps(state, snapshot, events, cfg)
	if cfg == nil then
		cfg = DEFAULT_TUTORIAL_CONFIG
	end
	local active = activeTutorialSteps(state, snapshot, events, cfg)
	local nextState = state
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #active) then
				break
			end
			nextState = completeTutorialStep(nextState, active[i + 1].id, cfg)
		end
	end
	return nextState
end
return {
	createTutorialState = createTutorialState,
	allStepsSeen = allStepsSeen,
	completeTutorialStep = completeTutorialStep,
	completeTutorial = completeTutorial,
	skipTutorial = skipTutorial,
	activeTutorialSteps = activeTutorialSteps,
	acknowledgeActiveSteps = acknowledgeActiveSteps,
	MAX_TUTORIAL_STEPS = MAX_TUTORIAL_STEPS,
	DEFAULT_TUTORIAL_CONFIG = DEFAULT_TUTORIAL_CONFIG,
}
