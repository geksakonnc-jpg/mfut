-- Compiled with roblox-ts v2.3.0
-- stats/MatchEventStats.ts — M09-остаток (P0): event bus + таксономия MatchEvent → stats_v1.
-- Категории — по КБ-слою layers/game_mechanics/2.24_match_event_taxonomy (канон Opta/Wyscout):
-- possession (pass/ball_kick), shot (goal/shot/post_hit/penalty), duel (tackle/slide/knockdown),
-- discipline (foul/offside), restart (kickoff/set_piece/goal_kick), out, gk, period, misc.
-- Детерминированно (без RNG/таймеров) → воспроизводимо в реплее/CI. luau-safe: индексные циклы.
--* Категория каждого типа union MatchEvent (полноту контролирует typecheck). 
local EVENT_CATEGORY = {
	kickoff = "restart",
	set_piece = "restart",
	goal_kick = "restart",
	goal = "shot",
	penalty = "shot",
	shot = "shot",
	post_hit = "shot",
	pass = "possession",
	ball_kick = "possession",
	tackle = "duel",
	tackle_hit = "duel",
	slide = "duel",
	knockdown = "duel",
	foul = "discipline",
	offside = "discipline",
	out_touch = "out",
	out_goal_left = "out",
	out_goal_right = "out",
	ball_held_gk = "gk",
	gk_save = "gk",
	gk_hold_start = "gk",
	half_time = "period",
	full_time = "period",
	substitution = "misc",
	stumble = "misc",
	mutation_applied = "misc",
	mutation_expired = "misc",
}
--* Все типы union (для инициализации/клонирования; согласованность с EVENT_CATEGORY — в тесте). 
local ALL_MATCH_EVENT_TYPES = { "kickoff", "goal", "out_touch", "out_goal_left", "out_goal_right", "goal_kick", "foul", "penalty", "ball_held_gk", "half_time", "full_time", "ball_kick", "pass", "shot", "tackle", "tackle_hit", "slide", "stumble", "knockdown", "post_hit", "gk_save", "gk_hold_start", "set_piece", "substitution", "offside", "mutation_applied", "mutation_expired" }
local EVENT_CATEGORIES = { "restart", "possession", "shot", "duel", "discipline", "out", "gk", "period", "misc" }
local function zeroTypeCounts()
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
			if not (i < #ALL_MATCH_EVENT_TYPES) then
				break
			end
			out[ALL_MATCH_EVENT_TYPES[i + 1]] = 0
		end
	end
	return out
end
local function zeroCategoryCounts()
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
			if not (i < #EVENT_CATEGORIES) then
				break
			end
			out[EVENT_CATEGORIES[i + 1]] = 0
		end
	end
	return out
end
local function emptyTeamStats()
	return {
		byType = zeroTypeCounts(),
		byCategory = zeroCategoryCounts(),
	}
end
local function createMatchEventStats()
	return {
		total = 0,
		byType = zeroTypeCounts(),
		byCategory = zeroCategoryCounts(),
		byTeam = { emptyTeamStats(), emptyTeamStats() },
		goals = { 0, 0 },
	}
end
--* Команда-владелец события: явное teamId в data (goal/offside/substitution) либо в EventBase. 
local function teamOf(ev)
	if ev.type == "goal" then
		return ev.data.teamId
	end
	if ev.type == "offside" then
		return ev.data.teamId
	end
	if ev.type == "substitution" then
		return ev.data.teamId
	end
	return ev.teamId
end
local function applyMatchEvent(stats, ev)
	local cat = EVENT_CATEGORY[ev.type]
	stats.total += 1
	stats.byType[ev.type] += 1
	stats.byCategory[cat] += 1
	local t = teamOf(ev)
	if t ~= nil then
		stats.byTeam[t + 1].byType[ev.type] += 1
		stats.byTeam[t + 1].byCategory[cat] += 1
		if ev.type == "goal" then
			stats.goals[t + 1] += 1
		end
	end
end
local function cloneStats(src)
	local out = createMatchEventStats()
	out.total = src.total
	out.goals = { src.goals[1], src.goals[2] }
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #ALL_MATCH_EVENT_TYPES) then
				break
			end
			local t = ALL_MATCH_EVENT_TYPES[i + 1]
			out.byType[t] = src.byType[t]
			out.byTeam[1].byType[t] = src.byTeam[1].byType[t]
			out.byTeam[2].byType[t] = src.byTeam[2].byType[t]
		end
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
			if not (i < #EVENT_CATEGORIES) then
				break
			end
			local c = EVENT_CATEGORIES[i + 1]
			out.byCategory[c] = src.byCategory[c]
			out.byTeam[1].byCategory[c] = src.byTeam[1].byCategory[c]
			out.byTeam[2].byCategory[c] = src.byTeam[2].byCategory[c]
		end
	end
	return out
end
--* Одноразовая агрегация списка событий (тесты/отчёты). 
local function summarizeMatchEvents(events)
	local stats = createMatchEventStats()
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
			applyMatchEvent(stats, events[i + 1])
		end
	end
	return stats
end
--* Накопительная шина событий матча (stats_v1; позже → M12/UI). 
local function createMatchEventBus()
	local stats = createMatchEventStats()
	return {
		ingest = function(self, events)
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
					applyMatchEvent(stats, events[i + 1])
				end
			end
		end,
		snapshot = function(self)
			return cloneStats(stats)
		end,
		reset = function(self)
			stats = createMatchEventStats()
		end,
	}
end
return {
	createMatchEventStats = createMatchEventStats,
	applyMatchEvent = applyMatchEvent,
	summarizeMatchEvents = summarizeMatchEvents,
	createMatchEventBus = createMatchEventBus,
	EVENT_CATEGORY = EVENT_CATEGORY,
	ALL_MATCH_EVENT_TYPES = ALL_MATCH_EVENT_TYPES,
	EVENT_CATEGORIES = EVENT_CATEGORIES,
}
