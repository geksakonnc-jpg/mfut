-- Compiled with roblox-ts v2.3.0
-- core/sim/PlayAdvantage.ts — преимущество (отложенный свисток) после фола.
-- Чистый детерминированный TS strict: без движков/DOM/IO, без BigInt/Set/Map/RegExp/Date.now/math.random.
-- Машина состояний (как offside.ts): foul-событие не эмитится сразу, а задерживается на окно
-- play_advantage_window_sec (config/gameplay.json → tackle_physics.foul_rules); отменяется, если
-- пострадавшая команда реализовала преимущество (пас/удар/гол), иначе — свисток при потере/истечении окна.
local function cloneVec(v)
	return {
		x = v.x,
		y = v.y,
		z = v.z,
	}
end
--* Сигнал реализации преимущества: пас/удар/гол пострадавшей команды. 
local function isSignal(ev)
	return ev.type == "pass" or ev.type == "shot" or ev.type == "goal"
end
local function makeWhistle(st, nowTick)
	local base = {
		type = "foul",
		tick = nowTick,
		teamId = st.offenderTeam,
		pos = cloneVec(st.foulPos),
	}
	local _result
	if st.offenderId == nil then
		_result = base
	else
		local _object = table.clone(base)
		setmetatable(_object, nil)
		_object.playerId = st.offenderId
		_result = _object
	end
	return _result
end
--[[
	*
	 * Один шаг машины преимущества (вызывается раз в тик после полной сборки событий и мяча).
	 * - none + foul → pending (свисток отложен);
	 * - pending: сигнал от fouledTeam (pass/shot/goal) → отмена (преимущество реализовано);
	 * - pending: мяч у нарушителя (lastTouchTeamId === offenderTeam && held) → свисток сейчас;
	 * - pending: окно истекло → отмена при владении fouledTeam, иначе свисток.
	 
]]
local function stepPlayAdvantage(state, foulEvents, signals, lastTouchTeamId, ballHeld, windowTicks, nowTick)
	local none = {
		state = {
			kind = "none",
		},
		emitted = {},
	}
	if state.kind == "none" then
		if #foulEvents == 0 then
			return none
		end
		local f = foulEvents[1]
		local offenderTeam = f.teamId
		if offenderTeam == nil then
			return none
		end
		local pending = {
			kind = "pending",
			fouledTeam = if offenderTeam == 0 then 1 else 0,
			offenderTeam = offenderTeam,
			offenderId = f.playerId,
			foulPos = cloneVec(f.pos),
			remainingTicks = math.max(1, math.round(windowTicks)),
		}
		return {
			state = pending,
			emitted = {},
		}
	end
	-- 1) Преимущество реализовано: пас/удар/гол от пострадавшей команды → отмена.
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #signals) then
				break
			end
			local s = signals[i + 1]
			if isSignal(s) and s.teamId == state.fouledTeam then
				return none
			end
		end
	end
	-- 2) Мяч вернулся к нарушителю → свисток сейчас.
	if lastTouchTeamId == state.offenderTeam and ballHeld then
		return {
			state = {
				kind = "none",
			},
			emitted = { makeWhistle(state, nowTick) },
		}
	end
	-- 3) Истечение окна.
	local remaining = state.remainingTicks - 1
	if remaining <= 0 then
		if lastTouchTeamId == state.fouledTeam then
			return none
		end
		return {
			state = {
				kind = "none",
			},
			emitted = { makeWhistle(state, nowTick) },
		}
	end
	local _object = {}
	local _left = "state"
	local _object_1 = table.clone(state)
	setmetatable(_object_1, nil)
	_object_1.remainingTicks = remaining
	_object[_left] = _object_1
	_object.emitted = {}
	return _object
end
return {
	stepPlayAdvantage = stepPlayAdvantage,
}
