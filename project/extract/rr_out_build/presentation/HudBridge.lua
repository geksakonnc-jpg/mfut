-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- presentation/HudBridge.ts — слой 4: MatchSnapshot + MatchEvent[] → HudSnapshot для UI.
-- Чистый TS (без движков, без React/DOM, без core/). Никакой физики/голов/таймера своей логикой:
-- score/clock/half/tactic/players/ball берутся ровно из снимка, баннер — из событий ядра.
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local LUA_NIL = _luau.LUA_NIL
local isNil = _luau.isNil
local TICK_HZ = TS.import(script, game:GetService("ReplicatedStorage"), "presentation", "types").TICK_HZ
--[[
	*
	 * Порог перезаряда обычного удара (F4): config/player.json → shot_assist.safe_charge_cap = 0.85.
	 * То же значение экспортирует client/polygon/PolygonScene.ts (SAFE_CHARGE_CAP); здесь оно не
	 * импортируется из client/, чтобы presentation/ не зависел от client/ — арифметика строго > (F4).
	 
]]
local SAFE_CHARGE_CAP_DEFAULT = 0.85
--[[
	*
	 * Порог перезаряда пенальти (contracts.ts HudCharge: «Для пенальти safeCap = 0.90»):
	 * config/gameplay.json → set_pieces.penalty.overcharge_threshold = 0.9.
	 
]]
local PENALTY_SAFE_CHARGE_CAP = 0.9
--* Сколько тиков (от snap.tick) баннер события остаётся на экране. 90 тиков = 1.5 с при TICK_HZ. 
local DEFAULT_BANNER_TTL_TICKS = 90
--* Подписи баннера на русском (по типу события ядра). 
local BANNER_TEXT = {
	kickoff = "Розыгрыш",
	goal = "ГОЛ!",
	out_touch = "Аут",
	out_goal_left = "Аут у ворот",
	out_goal_right = "Аут у ворот",
	goal_kick = "Удар от ворот",
	foul = "Фол",
	penalty = "Пенальти!",
	ball_held_gk = "Мяч у вратаря",
	half_time = "Перерыв",
	full_time = "Матч окончен",
	ball_kick = "Удар",
	pass = "Пас",
	shot = "Удар!",
	tackle = "Отбор",
	tackle_hit = "Отбор",
	slide = "Подкат",
	stumble = "Спотыкание",
	knockdown = "Падение",
	post_hit = "Штанга!",
	gk_save = "Сейв!",
	gk_hold_start = "Мяч зафиксирован",
	set_piece = "Стандарт",
	substitution = "Замена",
	offside = "Офсайд",
	mutation_applied = "Мутация!",
	mutation_expired = "Мутация завершена",
}
--* Значимые для баннера события (тихие: kickoff/pass/tackle/slide/substitution — без баннера). 
local BANNER_EVENT_TYPES = { "goal", "foul", "penalty", "offside", "half_time", "full_time", "set_piece", "post_hit", "gk_save", "shot" }
local function clamp01(value)
	if value < 0 then
		return 0
	end
	if value > 1 then
		return 1
	end
	return value
end
--* Команда с точки зрения opts.teamId; если контекст не найден — консервативно "pro". 
local function resolveControlPreset(snap, teamId)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #snap.teamContext) then
				break
			end
			local ctx = snap.teamContext[i + 1]
			if ctx ~= nil and ctx.teamId == teamId then
				return ctx.controlPreset
			end
		end
	end
	return "pro"
end
--[[
	*
	 * charge.ratio: у контролируемого игрока (opts.controlledPlayerId), а если он не задан —
	 * максимум chargeRatio среди игроков снимка (кто-то из команды заряжает удар). Снимок уже
	 * хранит chargeRatio 0..1; ratio = chargeRatio (F4: isOvercharged строго ratio > safeCap).
	 
]]
local function resolveChargeRatio(snap, controlledPlayerId)
	if controlledPlayerId ~= nil then
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #snap.players) then
					break
				end
				local p = snap.players[i + 1]
				if p ~= nil and p.id == controlledPlayerId then
					return clamp01(p.chargeRatio)
				end
			end
		end
	end
	local max = 0
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #snap.players) then
				break
			end
			local p = snap.players[i + 1]
			if p ~= nil and p.chargeRatio > max then
				max = p.chargeRatio
			end
		end
	end
	return clamp01(max)
end
local function buildCharge(snap, controlledPlayerId, isPenalty)
	local ratio = resolveChargeRatio(snap, controlledPlayerId)
	local safeCap = if isPenalty then PENALTY_SAFE_CHARGE_CAP else SAFE_CHARGE_CAP_DEFAULT
	-- F4: строго больше, равенство порогу — ещё не перезаряд.
	return {
		ratio = ratio,
		safeCap = safeCap,
		isOvercharged = ratio > safeCap,
	}
end
local function buildStamina(snap)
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
			if not (i < #snap.players) then
				break
			end
			local p = snap.players[i + 1]
			if p ~= nil then
				out[p.id] = clamp01(p.stamina)
			end
		end
	end
	return out
end
--* Последнее событие-стандарт в окне (по убыванию тика) или null. 
local function lastSetPieceEvent(events, snapTick, ttlTicks)
	local best = nil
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
			local e = events[i + 1]
			if e == nil or e.type ~= "set_piece" then
				continue
			end
			if e.tick > snapTick + ttlTicks or e.tick + ttlTicks < snapTick then
				continue
			end
			if best == nil or e.tick > best.tick then
				best = e
			end
		end
	end
	return best
end
--[[
	*
	 * Подсостояние стандарта: если phase !== "set_piece" → undefined. Иначе:
	 * 1) явный opts.setPieceSubstate (клиентская настройка выбора направления/силы),
	 * 2) "normal" — стартовое подсостояние любого стандарта (включая пенальти, contracts.ts).
	 
]]
local function resolveSetPieceSubstate(snap, opts)
	if snap.phase ~= "set_piece" then
		return nil
	end
	if opts.setPieceSubstate ~= nil then
		return opts.setPieceSubstate
	end
	return "normal"
end
--* Определение kind паса по последнему событию pass/shot с тем же playerId (простое правило). 
local function lastPassKind(events, passTargetId, snapTick, ttlTicks)
	local best = nil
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
			local e = events[i + 1]
			if e == nil then
				continue
			end
			if e.type ~= "pass" and e.type ~= "shot" then
				continue
			end
			if e.playerId ~= passTargetId then
				continue
			end
			if e.tick > snapTick + ttlTicks or e.tick + ttlTicks < snapTick then
				continue
			end
			if best == nil or e.tick > best.tick then
				best = e
			end
		end
	end
	if best == nil then
		return "none"
	end
	return if best.type == "pass" then "ground" else "none"
end
--[[
	*
	 * passTarget (F8): при controlPreset "pro" маркер скрыт — playerId = nil (LUA_NIL), kind = "none".
	 * В "standard"/"rookie": playerId = ball.passTargetId; kind = "ground", если последнее событие
	 * pass с playerId = passTargetId в окне bannerTtlTicks; иначе "none".
	 
]]
local function buildPassTarget(snap, events, preset, ttlTicks)
	if preset == "pro" then
		return {
			playerId = LUA_NIL,
			kind = "none",
		}
	end
	local id = snap.ball.passTargetId
	if isNil(id) then
		return {
			playerId = LUA_NIL,
			kind = "none",
		}
	end
	return {
		playerId = id,
		kind = lastPassKind(events, id, snap.tick, ttlTicks),
	}
end
--* Баннер: последнее значимое событие в окне [snap.tick - ttlTicks, snap.tick] (включительно). 
local function buildEventBanner(events, snapTick, ttlTicks)
	local best = nil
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
			local e = events[i + 1]
			if e == nil or e.tick > snapTick or e.tick + ttlTicks < snapTick then
				continue
			end
			local meaningful = false
			do
				local k = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						k += 1
					else
						_shouldIncrement_1 = true
					end
					if not (k < #BANNER_EVENT_TYPES) then
						break
					end
					if BANNER_EVENT_TYPES[k + 1] == e.type then
						meaningful = true
						break
					end
				end
			end
			if not meaningful then
				continue
			end
			if best == nil or e.tick > best.tick then
				best = e
			end
		end
	end
	if best == nil then
		return LUA_NIL
	end
	return {
		type = best.type,
		text = BANNER_TEXT[best.type],
		tick = best.tick,
	}
end
--* R3.5: индикатор ввода — kind/team из additive-полей снимка (null — ввода нет). 
local function buildRestart(snap)
	local kind = snap.restartKind
	if kind == nil then
		return LUA_NIL
	end
	local team = snap.restartTeam
	return {
		kind = kind,
		team = if team ~= nil then team else LUA_NIL,
	}
end
--[[
	*
	 * Главная функция: MatchSnapshot + события ядра → HudSnapshot (контракт shared/contracts.ts).
	 * Часы — чистое время in_play из снимка (F13), без интерполяции.
	 
]]
local function buildHudFromSnapshot(snap, events, opts)
	if opts == nil then
		opts = {}
	end
	local _condition = opts.bannerTtlTicks
	if _condition == nil then
		_condition = DEFAULT_BANNER_TTL_TICKS
	end
	local ttlTicks = _condition
	local _condition_1 = opts.teamId
	if _condition_1 == nil then
		_condition_1 = 0
	end
	local teamId = _condition_1
	local preset = resolveControlPreset(snap, teamId)
	local setPieceEvent = lastSetPieceEvent(events, snap.tick, ttlTicks)
	local isPenalty = snap.phase == "set_piece" and setPieceEvent ~= nil and setPieceEvent.type == "set_piece" and setPieceEvent.data.kind == "penalty"
	local substate = resolveSetPieceSubstate(snap, opts)
	local clock = {
		elapsedTicks = snap.clock.elapsedTicks,
		inPlayTicks = snap.clock.inPlayTicks,
		halfTimeTicks = snap.clock.halfTimeTicks,
	}
	return {
		score = { snap.score[1], snap.score[2] },
		clock = clock,
		half = snap.half,
		stamina = buildStamina(snap),
		charge = buildCharge(snap, opts.controlledPlayerId, isPenalty),
		passTarget = buildPassTarget(snap, events, preset, ttlTicks),
		tactic = snap.activeTactic,
		setPieceSubstate = if substate ~= nil then substate else LUA_NIL,
		eventBanner = buildEventBanner(events, snap.tick, ttlTicks),
		restart = buildRestart(snap),
	}
end
--* mm:ss из чистого времени in_play (inPlayTicks / TICK_HZ), без магических чисел. 
local function formatClock(clock)
	local totalSeconds = math.floor(clock.inPlayTicks / TICK_HZ)
	local minutes = math.floor(totalSeconds / TICK_HZ)
	local seconds = totalSeconds - minutes * TICK_HZ
	-- минуты и секунды padded до 2 цифр
	local mm = if minutes < 10 then `0{tostring(minutes)}` else tostring(minutes)
	local ss = if seconds < 10 then `0{tostring(seconds)}` else tostring(seconds)
	return `{mm}:{ss}`
end
--* Подпись баннера по типу события (рус.). 
local function bannerTextFor(evType)
	return BANNER_TEXT[evType]
end
return {
	buildHudFromSnapshot = buildHudFromSnapshot,
	formatClock = formatClock,
	bannerTextFor = bannerTextFor,
	SAFE_CHARGE_CAP_DEFAULT = SAFE_CHARGE_CAP_DEFAULT,
	PENALTY_SAFE_CHARGE_CAP = PENALTY_SAFE_CHARGE_CAP,
	DEFAULT_BANNER_TTL_TICKS = DEFAULT_BANNER_TTL_TICKS,
}
