-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local strCharCodeAt = _luau.strCharCodeAt
local strIndexOf = _luau.strIndexOf
local strSlice = _luau.strSlice
local hypot = _luau.hypot
-- core/sim/AttackSystem.ts — M06: Attack (пасы/удары) + Elevation Solver + first_time / rebound / trap_and_turn.
-- Чистое детерминированное ядро TS strict (60 Гц): без движков/DOM/IO, без BigInt/Set/Map/RegExp/Date.now/math.random.
-- Все числа — из config/*.json (через cfg) или CachedPlayerPhysics (профиль игрока); RNG — только Pcg32Rng/Pcg32State.
local _configAccess = TS.import(script, game:GetService("ReplicatedStorage"), "core", "config", "configAccess")
local cfgLookup = _configAccess.cfgLookup
local cfgNumber = _configAccess.cfgNumber
local cfgNumberArray = _configAccess.cfgNumberArray
local cfgObject = _configAccess.cfgObject
local cfgRequireNumber = _configAccess.cfgRequireNumber
local _mathx = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "mathx")
local clamp = _mathx.clamp
local clamp01 = _mathx.clamp01
local degToRad = _mathx.degToRad
local radToDeg = _mathx.radToDeg
local _vec3 = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "vec3")
local add = _vec3.add
local len = _vec3.len
local normalize = _vec3.normalize
local scale = _vec3.scale
local sub = _vec3.sub
local zero = _vec3.zero
local stepBall = TS.import(script, game:GetService("ReplicatedStorage"), "core", "physics", "stepBall").stepBall
-- ─────────────────────────────── Типы входа/выхода ───────────────────────────────
--* Роль/сторона мяча для контекста атаки. 
--* Состояние мяча для атаки (совместимо с BallSnap). 
--* Состояние игрока-атакующего (совместимо с PlayerSnap + расширения M06). 
--* Дополнительные параметры вызова execute (все опциональны). 
--* Результат разброса (σ_final мультипликативная). 
--* Результат Elevation Solver. 
--* Результат выбора адресата паса. 
--* Результат trap_and_turn. 
--* Результат execute. 
-- ─────────────────────────────── Конфиг-хелперы ───────────────────────────────
local function playerSection(cfg)
	return (cfg.player) or {}
end
local function gameplaySection(cfg)
	return (cfg.gameplay) or {}
end
local function shotAssistCfg(cfg)
	return cfgObject(playerSection(cfg).shot_assist)
end
local function passCfg(cfg)
	return cfgObject(playerSection(cfg).pass)
end
local function assistPassCfg(cfg)
	return cfgObject(playerSection(cfg).assist_pass)
end
local function firstTouchCfg(cfg)
	return cfgObject(playerSection(cfg).first_touch)
end
local function errorModelCfg(cfg)
	return cfgObject(playerSection(cfg).error_model)
end
local function cooldownsCfg(cfg)
	return cfgObject(playerSection(cfg).cooldowns_ticks)
end
--* aim_assist для control_preset (rookie/standard/pro) из gameplay.gameplay_presets.control_presets. 
local function aimAssistFor(cfg, controlPreset)
	local gp = gameplaySection(cfg)
	local presets = cfgObject(gp.gameplay_presets)
	local cp = cfgObject(if presets then presets.control_presets else nil)
	local preset = cfgObject(if cp then cp[controlPreset] else nil)
	return cfgObject(if preset then preset.aim_assist else nil)
end
--* Окно rebound_bonus (с): из cfg, если есть; иначе параметр/дефолт 0.3 (из ТЗ M06). 
local function reboundWindowS(cfg, override)
	if override ~= nil and math.isfinite(override) then
		return override
	end
	local em = errorModelCfg(cfg)
	local fromEm = if em then cfgNumber(em.rebound_window_s) else nil
	if fromEm ~= nil then
		return fromEm
	end
	local ft = firstTouchCfg(cfg)
	local fromFt = if ft then cfgNumber(ft.rebound_window_s) else nil
	if fromFt ~= nil then
		return fromFt
	end
	-- В player.json ключа нет — используем параметр-дефолт 0.3 с (ТЗ M06, бэклог «rebound_bonus»).
	return 0.3
end
--* Скорость гравитации мяча из cfg.physics.ball.g. 
local function gravityOf(cfg)
	local p = cfg.physics
	local ball = cfgObject(p.ball)
	return cfgRequireNumber(ball, "g", "physics.ball")
end
--* Максимальная скорость мяча из cfg.physics.ball.max_speed. 
local function maxBallSpeedOf(cfg)
	local p = cfg.physics
	local ball = cfgObject(p.ball)
	return cfgRequireNumber(ball, "max_speed", "physics.ball")
end
--* target_z_half: строка-формула "goal.half_width - 0.25" либо число. 
local firstNumberInString
local function targetZHalfOf(cfg, override)
	if override ~= nil and math.isfinite(override) then
		return override
	end
	local sa = shotAssistCfg(cfg)
	local raw = if sa then sa.target_z_half else nil
	local n = cfgNumber(raw)
	if n ~= nil then
		return n
	end
	local goal = cfgObject((cfg.match).goal)
	local _result
	if goal then
		local _condition = cfgNumber(goal.half_width)
		if _condition == nil then
			_condition = 2.5
		end
		_result = _condition
	else
		_result = 2.5
	end
	local halfW = _result
	local _result_1
	if sa then
		local _condition = cfgNumber(sa.post_margin_m)
		if _condition == nil then
			_condition = 0.25
		end
		_result_1 = _condition
	else
		_result_1 = 0.25
	end
	local margin = _result_1
	if type(raw) == "string" then
		-- Парсим число из строки-формулы "goal.half_width - 0.25" БЕЗ RegExp (запрещён в core/).
		local num = firstNumberInString(raw)
		if num ~= nil then
			return math.max(0, halfW - math.abs(num))
		end
	end
	return math.max(0, halfW - margin)
end
--* Первое число (возможен знак) в строке; без RegExp. 
function firstNumberInString(s)
	do
		local _i = 0
		local _shouldIncrement = false
		while true do
			local i = _i
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #s) then
				break
			end
			local c = strCharCodeAt(s, i)
			if (c >= 48 and c <= 57) or c == 45 or c == 43 then
				local j = i + 1
				while j < #s do
					local d = strCharCodeAt(s, j)
					if (d >= 48 and d <= 57) or d == 46 then
						j += 1
					else
						break
					end
				end
				local n = tonumber(strSlice(s, i, j))
				if n ~= nil and math.isfinite(n) then
					return n
				end
				i = j
			end
			_i = i
		end
	end
	return nil
end
-- ─────────────────────────────── Контекст with_ball / first_time ───────────────────────────────
--[[
	*
	 * Контекст атаки: во время in_flight_pass/in_flight_shot при владении командой (и пока мяч не коснулся
	 * соперника и не стал free/held/dead) атакующий остаётся в with_ball — принимающий может shot.volley (first_time).
	 
]]
local function attackContext(ball, team)
	local st = ball.state
	local inFlight = st == "in_flight_pass" or st == "in_flight_shot"
	if inFlight then
		if team.opponentTouched == true then
			return "without_ball"
		end
		if not team.hasPossession then
			return "without_ball"
		end
		if ball.lastTouchTeamId ~= nil and ball.lastTouchTeamId ~= team.teamId then
			return "without_ball"
		end
		return "with_ball"
	end
	if st == "free" or st == "dead" then
		return "without_ball"
	end
	if st == "held" then
		if ball.ownerId ~= nil and team.hasPossession then
			return "with_ball"
		end
		return "without_ball"
	end
	-- saved / goal — вне владения
	return "without_ball"
end
--* first_time: мяч in_flight_pass/in_flight_shot, владение командой, принимающий бьёт в касание. 
local function isFirstTime(ball, team, receiver)
	local st = ball.state
	local inFlight = st == "in_flight_pass" or st == "in_flight_shot"
	if not inFlight then
		return false
	end
	if attackContext(ball, team) ~= "with_ball" then
		return false
	end
	if ball.passTargetId ~= nil and receiver then
		if ball.passTargetId ~= receiver.id then
			return false
		end
	end
	return if receiver then receiver.firstTime == true else true
end
-- ─────────────────────────────── Error model (σ_final мультипликативная) ───────────────────────────────
local function weakFootPenaltyRow(cfg, weakFoot)
	local _fn = math
	local _condition = weakFoot
	if _condition == nil then
		_condition = 5
	end
	local wf = clamp(_fn.floor(_condition), 1, 5)
	local em = errorModelCfg(cfg)
	local mwf = cfgObject(if em then em.M_weak_foot else nil)
	local arr = cfgNumberArray(if mwf then mwf[tostring(wf)] else nil)
	local _condition_1 = arr[1]
	if _condition_1 == nil then
		_condition_1 = 1
	end
	local _condition_2 = arr[2]
	if _condition_2 == nil then
		_condition_2 = 1
	end
	return { _condition_1, _condition_2 }
end
--[[
	*
	 * σ_final = σ_base(stat) * M_weak_foot * M_duel_balance * M_body_angle * M_fatigue.
	 * σ_base — из профиля (profile.sigma_angle_deg) или stat; множители — из player.error_model.
	 
]]
local function computeErrorModel(cfg, player, profile)
	local em = errorModelCfg(cfg)
	local sigmaBaseDeg = math.max(0, profile.sigma_angle_deg)
	-- M_weak_foot: [pass, shot] из error_model.M_weak_foot (либо профиль weak_foot_mult).
	local row = weakFootPenaltyRow(cfg, player.weakFoot)
	local mWeakFoot = row[2]
	if player.weakFoot == nil and profile.weak_foot_mult > 0 then
		mWeakFoot = profile.weak_foot_mult
	end
	if player.weakFoot == 5 then
		mWeakFoot = 1
	end
	-- M_duel_balance: per_contact * контакты (до max) при длительности контакта; decay_s — окно.
	local mDuel = cfgObject(if em then em.M_duel_balance else nil)
	local _result
	if mDuel then
		local _condition = cfgNumber(mDuel.per_contact)
		if _condition == nil then
			_condition = 0.12
		end
		_result = _condition
	else
		_result = 0.12
	end
	local perContact = _result
	local _result_1
	if mDuel then
		local _condition = cfgNumber(mDuel.max)
		if _condition == nil then
			_condition = 0.6
		end
		_result_1 = _condition
	else
		_result_1 = 0.6
	end
	local duelMax = _result_1
	local _condition = player.duelContactS
	if _condition == nil then
		_condition = 0
	end
	local duelS = _condition
	local mDuelBalance = 1 + clamp(if duelS > 0 then perContact * (if duelS > 0 then 1 else 0) else 0, 0, duelMax)
	-- M_body_angle: линейно до max_deg, penalty_at_90 при 90+.
	local mBody = cfgObject(if em then em.M_body_angle else nil)
	local _result_2
	if mBody then
		local _condition_1 = cfgNumber(mBody.max_deg)
		if _condition_1 == nil then
			_condition_1 = 75
		end
		_result_2 = _condition_1
	else
		_result_2 = 75
	end
	local maxDeg = _result_2
	local _result_3
	if mBody then
		local _condition_1 = cfgNumber(mBody.penalty_at_90)
		if _condition_1 == nil then
			_condition_1 = 0.35
		end
		_result_3 = _condition_1
	else
		_result_3 = 0.35
	end
	local penaltyAt90 = _result_3
	local _fn = math
	local _condition_1 = player.bodyAngleDeg
	if _condition_1 == nil then
		_condition_1 = 0
	end
	local bodyAngle = _fn.abs(_condition_1)
	local mBodyAngle = 1
	if bodyAngle > 0 and maxDeg > 0 then
		if bodyAngle >= 90 then
			mBodyAngle = 1 + penaltyAt90
		else
			mBodyAngle = 1 + penaltyAt90 * clamp01(bodyAngle / maxDeg)
		end
	end
	-- M_fatigue: 1 + 0.10*(0.40-E)/0.40 при E<0.40, иначе 1.0 (E — энергия 0..1; stamina — 0..100).
	local mFat = cfgObject(if em then em.M_fatigue else nil)
	local _ = mFat
	local _1 = nil
	local E = if player.energy ~= nil then clamp01(player.energy) elseif player.stamina ~= nil then clamp01(player.stamina / 100) else 1
	local mFatigue = if E < 0.4 then 1 + 0.1 * ((0.4 - E) / 0.4) else 1.0
	local sigmaFinalDeg = sigmaBaseDeg * mWeakFoot * mDuelBalance * mBodyAngle * mFatigue
	return {
		sigmaBaseDeg = sigmaBaseDeg,
		mWeakFoot = mWeakFoot,
		mDuelBalance = mDuelBalance,
		mBodyAngle = mBodyAngle,
		mFatigue = mFatigue,
		sigmaFinalDeg = sigmaFinalDeg,
	}
end
-- ─────────────────────────────── Elevation Solver ───────────────────────────────
--* surfaceId мяча из cfg.player.surface (дефолт grass_dry). 
local function surfaceIdOf(cfg)
	local raw = cfg.player
	local s = raw.surface
	return if type(s) == "string" then s else "grass_dry"
end
--* Окружение полёта мяча для численного прогноза (та же физика, что в матче). 
local function flightEnvOf(cfg)
	return {
		cfg = cfg.physics,
		surfaces = cfg.surfaces,
		surfaceId = surfaceIdOf(cfg),
		dt = cfg.physics.fixed_dt,
		useDrag = true,
		useMagnus = true,
		useKnuckle = true,
		gravity = 1,
	}
end
--[[
	*
	 * Численный прогноз высоты мяча на дистанции `distance` по оси X (реальная физика stepBall).
	 * Возвращает y в точке пересечения линии x = startX + distance и время полёта.
	 
]]
local function simulateHeightAtDistance(cfg, speed, angleRad, distance, startY, spin)
	if spin == nil then
		spin = zero()
	end
	local dt = cfg.physics.fixed_dt
	local env = flightEnvOf(cfg)
	local vx0 = speed * math.cos(angleRad)
	local vy0 = speed * math.sin(angleRad)
	if vx0 <= 1e-6 or distance <= 0 then
		return {
			y = startY,
			t = 0,
		}
	end
	local b = {
		pos = {
			x = 0,
			y = startY,
			z = 0,
		},
		vel = {
			x = vx0,
			y = vy0,
			z = 0,
		},
		spin = {
			x = spin.x,
			y = spin.y,
			z = spin.z,
		},
		sleeping = false,
		sleepTicks = 0,
	}
	local prevX = b.pos.x
	local prevY = b.pos.y
	local t = 0
	local maxSteps = 600
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < maxSteps) then
				break
			end
			local res = stepBall(b, env)
			b = res.ball
			t += dt
			if prevX < distance and b.pos.x >= distance then
				local denom = b.pos.x - prevX
				local k = if denom > 1e-9 then (distance - prevX) / denom else 1
				return {
					y = prevY + (b.pos.y - prevY) * k,
					t = t,
				}
			end
			prevX = b.pos.x
			prevY = b.pos.y
			if b.pos.y <= 0.12 and b.vel.y <= 0 then
				break
			end
		end
	end
	return {
		y = b.pos.y,
		t = t,
	}
end
--[[
	*
	 * Аналитический прогноз высоты мяча через дистанцию d (drag_comp + gravity).
	 * Упрощённая баллистика (оставлена для справки/тестов); solveElevation использует численный прогноз.
	 
]]
local function predictHeightAtDistance(speed, angleRad, distance, g, kDragComp, dragTimeFactor, startY)
	if speed <= 1e-6 or distance <= 0 then
		return {
			y = startY,
			t = 0,
		}
	end
	local vx = speed * math.cos(angleRad)
	local vy = speed * math.sin(angleRad)
	if vx <= 1e-6 then
		return {
			y = startY,
			t = 0,
		}
	end
	-- Горизонтальное сопротивление: x(t) = vx*(1 - exp(-k*t))/k → t = -ln(1 - k*d/vx)/k.
	local k = math.max(0, kDragComp)
	local t
	if k > 1e-9 then
		local ratio = (k * distance) / vx
		if ratio >= 0.999 then
			-- Не долетает с drag: оценка по времени без drag с учётом drag_time_factor.
			t = (distance / vx) * math.max(0.01, dragTimeFactor)
		else
			t = -math.log(1 - ratio) / k
		end
	else
		t = distance / vx
	end
	local y = startY + vy * t - 0.5 * g * t * t
	return {
		y = y,
		t = t,
	}
end
--[[
	*
	 * Elevation Solver: подбирает угол возвышения (и скорость) так, чтобы мяч на дистанции d
	 * пришёл в целевую высоту targetY. Подбор — бисекцией по углу с ЧИСЛЕННЫМ прогнозом (stepBall),
	 * т.к. аналитика не учитывает drag/Magnus реальной физики.
	 *   • charge ≤ safe_charge_cap: targetY = goalH - crossbar_margin (~1.65–1.90).
	 *   • charge > safe_charge_cap: targetY = goalH + overcharge_max_y_add * (charge - cap)/(1 - cap) → y > 2.0.
	 
]]
local function solveElevation(cfg, opts)
	local sa = shotAssistCfg(cfg)
	local _result
	if sa then
		local _condition = cfgNumber(sa.safe_charge_cap)
		if _condition == nil then
			_condition = 0.85
		end
		_result = _condition
	else
		_result = 0.85
	end
	local cap = _result
	local _result_1
	if sa then
		local _condition = cfgNumber(sa.min_target_y)
		if _condition == nil then
			_condition = 0.15
		end
		_result_1 = _condition
	else
		_result_1 = 0.15
	end
	local minTargetY = _result_1
	local _result_2
	if sa then
		local _condition = cfgNumber(sa.crossbar_margin_m)
		if _condition == nil then
			_condition = 0.2
		end
		_result_2 = _condition
	else
		_result_2 = 0.2
	end
	local crossbarMargin = _result_2
	local _result_3
	if sa then
		local _condition = cfgNumber(sa.overcharge_max_y_add)
		if _condition == nil then
			_condition = 1.5
		end
		_result_3 = _condition
	else
		_result_3 = 1.5
	end
	local overchargeAdd = _result_3
	local goalH = (cfg.match.goal).height
	local _condition = opts.startY
	if _condition == nil then
		_condition = 0
	end
	local startY = _condition
	local charge = clamp01(opts.charge)
	local speed = math.max(1e-3, opts.speed)
	local spin = opts.spin or zero()
	local overcharged = charge > cap
	-- Целевая высота: базовая — под перекладиной (safe), при overcharge — выше перекладины.
	local targetY
	if opts.targetY ~= nil then
		targetY = opts.targetY
	elseif not overcharged then
		local safeLow = math.max(minTargetY, 0.15)
		local safeHigh = math.max(safeLow, goalH - crossbarMargin)
		targetY = safeHigh
	else
		local overFrac = (charge - cap) / math.max(1e-6, 1 - cap)
		targetY = goalH + overchargeAdd * overFrac
	end
	-- Бисекция по углу [0, 85°] с численным прогнозом высоты на дистанции d.
	local maxAngle = degToRad(85)
	local lo = 0
	local hi = maxAngle
	local bestAngle = 0
	local bestPred = {
		y = 0,
		t = 0,
	}
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < 40) then
				break
			end
			local mid = 0.5 * (lo + hi)
			local pred = simulateHeightAtDistance(cfg, speed, mid, opts.distance, startY, spin)
			bestAngle = mid
			bestPred = pred
			if pred.y < targetY then
				lo = mid
			else
				hi = mid
			end
		end
	end
	local angleRad = clamp(bestAngle, 0, maxAngle)
	local vx = speed * math.cos(angleRad)
	local vy = speed * math.sin(angleRad)
	return {
		vx = vx,
		vy = vy,
		vz = 0,
		speed = speed,
		angleDeg = radToDeg(angleRad),
		targetY = targetY,
		flightTimeS = bestPred.t,
		overcharged = overcharged,
		chargeRatio = charge,
	}
end
-- ─────────────────────────────── Shot Aim Assist ───────────────────────────────
--[[
	*
	 * Подбор направления удара в створ: горизонтальный конус (horizontal_cone_deg), post_margin_m, target_z_half.
	 * Возвращает единичный горизонтальный вектор (x,z) и угол коррекции.
	 
]]
local function aimShotAtGoal(cfg, opts)
	local sa = shotAssistCfg(cfg)
	local _result
	if sa then
		local _condition = cfgNumber(sa.horizontal_cone_deg)
		if _condition == nil then
			_condition = 40
		end
		_result = _condition
	else
		_result = 40
	end
	local coneDeg = _result
	local _result_1
	if sa then
		local _condition = cfgNumber(sa.post_margin_m)
		if _condition == nil then
			_condition = 0.25
		end
		_result_1 = _condition
	else
		_result_1 = 0.25
	end
	local postMargin = _result_1
	local zHalf = targetZHalfOf(cfg, opts.goalHalfWidth)
	local targetZ = clamp(0, -(zHalf - postMargin), zHalf - postMargin)
	-- Вектор на створ: цель (goalLineX, targetZ) в системе атаки.
	local goalX = if opts.attackDirX >= 0 then opts.goalLineX else -math.abs(opts.goalLineX)
	local toGoal = {
		x = goalX - opts.from.x,
		y = 0,
		z = targetZ - opts.from.z,
	}
	local dg = len(toGoal)
	local dirLen = hypot(opts.dir.x, opts.dir.z)
	if dg < 1e-6 or dirLen < 1e-6 then
		return {
			dir = normalize({
				x = if opts.attackDirX >= 0 then 1 else -1,
				y = 0,
				z = 0,
			}),
			aimOffsetDeg = 0,
			targetZ = targetZ,
			inCone = true,
		}
	end
	local dHat = {
		x = opts.dir.x / dirLen,
		y = 0,
		z = opts.dir.z / dirLen,
	}
	local gHat = {
		x = toGoal.x / dg,
		y = 0,
		z = toGoal.z / dg,
	}
	local cosAng = clamp(dHat.x * gHat.x + dHat.z * gHat.z, -1, 1)
	local angDeg = radToDeg(math.acos(cosAng))
	local inCone = angDeg <= coneDeg
	if not inCone or opts.assistWeight <= 0 then
		return {
			dir = dHat,
			aimOffsetDeg = 0,
			targetZ = targetZ,
			inCone = inCone,
		}
	end
	-- Смешивание направления к створу с весом assistWeight (0..1) и поправкой на конус.
	local w = clamp01(opts.assistWeight) * (1 - angDeg / math.max(1e-6, coneDeg)) * 0.5 + clamp01(opts.assistWeight) * 0.5
	local blended = {
		x = dHat.x + (gHat.x - dHat.x) * w,
		y = 0,
		z = dHat.z + (gHat.z - dHat.z) * w,
	}
	local out = normalize(blended)
	local outAng = radToDeg(math.acos(clamp(out.x * dHat.x + out.z * dHat.z, -1, 1)))
	return {
		dir = out,
		aimOffsetDeg = outAng,
		targetZ = targetZ,
		inCone = inCone,
	}
end
-- ─────────────────────────────── Assisted Pass ───────────────────────────────
--[[
	*
	 * Выбор адресата паса по cone_deg/dmax/corridor/weights из player.assist_pass.
	 * Возвращает лучшего адресата (score ≤ score_max) либо none.
	 
]]
local function selectPassTarget(cfg, from, dir, kind, teammates, manualTargetId)
	local ap = assistPassCfg(cfg)
	local _result
	if ap then
		local _condition = cfgNumber(if cfgObject(ap.cone_deg) then (cfgObject(ap.cone_deg))[kind] else nil)
		if _condition == nil then
			_condition = 22
		end
		_result = _condition
	else
		_result = 22
	end
	local coneDeg = _result
	local _result_1
	if ap then
		local _condition = cfgNumber(if cfgObject(ap.dmax) then (cfgObject(ap.dmax))[kind] else nil)
		if _condition == nil then
			_condition = 26
		end
		_result_1 = _condition
	else
		_result_1 = 26
	end
	local dmax = _result_1
	local weightsArr = if ap then cfgNumberArray(ap.weights) else {}
	local _condition = weightsArr[1]
	if _condition == nil then
		_condition = 0.55
	end
	local wDist = _condition
	local _condition_1 = weightsArr[2]
	if _condition_1 == nil then
		_condition_1 = 0.35
	end
	local wAngle = _condition_1
	local _condition_2 = weightsArr[3]
	if _condition_2 == nil then
		_condition_2 = 0.1
	end
	local wOpen = _condition_2
	local _result_2
	if ap then
		local _condition_3 = cfgNumber(ap.score_max)
		if _condition_3 == nil then
			_condition_3 = 0.9
		end
		_result_2 = _condition_3
	else
		_result_2 = 0.9
	end
	local scoreMax = _result_2
	if manualTargetId ~= nil then
		for _, t in teammates do
			if t.id == manualTargetId then
				local d = len(sub(t.pos, from.pos))
				return {
					targetId = t.id,
					score = 1,
					kind = kind,
					distance = d,
				}
			end
		end
	end
	local dirH = {
		x = dir.x,
		y = 0,
		z = dir.z,
	}
	local dl = hypot(dirH.x, dirH.z)
	local dHat = if dl > 1e-9 then {
		x = dirH.x / dl,
		y = 0,
		z = dirH.z / dl,
	} else {
		x = 1,
		y = 0,
		z = 0,
	}
	local best = {
		targetId = nil,
		score = 0,
		kind = "none",
		distance = 0,
	}
	for _, t in teammates do
		if t.id == from.id then
			continue
		end
		local to = {
			x = t.pos.x - from.pos.x,
			y = 0,
			z = t.pos.z - from.pos.z,
		}
		local d = hypot(to.x, to.z)
		if d < 1e-6 or d > dmax then
			continue
		end
		local tHat = {
			x = to.x / d,
			y = 0,
			z = to.z / d,
		}
		local cosAng = clamp(dHat.x * tHat.x + dHat.z * tHat.z, -1, 1)
		local angDeg = radToDeg(math.acos(cosAng))
		if angDeg > coneDeg then
			continue
		end
		local distScore = 1 - d / dmax
		local angleScore = 1 - angDeg / math.max(1e-6, coneDeg)
		-- Открытость: расстояние до ближайшего соперника (если заданы в teammates? — используем позицию цели как прокси).
		local openScore = 0.5
		local score = clamp01(wDist * distScore + wAngle * angleScore + wOpen * openScore) * scoreMax
		if score > best.score then
			best = {
				targetId = t.id,
				score = score,
				kind = kind,
				distance = d,
			}
		end
	end
	return best
end
--[[
	*
	 * Магнит приёма: в pro magnet_force = 0 → не притягивает; иначе сила притяжения по magnet_radius/magnet_speed.
	 
]]
local function applyPassMagnet(cfg, profile, ball, receiver)
	if profile.magnet_force <= 0 then
		return {
			ball = ball,
			magnetApplied = 0,
		}
	end
	local ap = assistPassCfg(cfg)
	local _result
	if ap then
		local _condition = cfgNumber(ap.magnet_radius)
		if _condition == nil then
			_condition = 0.55
		end
		_result = _condition
	else
		_result = 0.55
	end
	local radius = _result
	local _result_1
	if ap then
		local _condition = cfgNumber(ap.magnet_speed)
		if _condition == nil then
			_condition = 2.2
		end
		_result_1 = _condition
	else
		_result_1 = 2.2
	end
	local magnetSpeed = _result_1
	local _result_2
	if ap then
		local _condition = cfgNumber(ap.magnet_off_radius)
		if _condition == nil then
			_condition = 3.0
		end
		_result_2 = _condition
	else
		_result_2 = 3.0
	end
	local offRadius = _result_2
	local to = sub(receiver.pos, ball.pos)
	local d = len(to)
	if d > radius or d > offRadius or d < 1e-6 then
		return {
			ball = ball,
			magnetApplied = 0,
		}
	end
	local strength = profile.magnet_force
	local pull = scale(normalize(to), math.min(magnetSpeed, strength) * (1 - d / radius))
	local _object = table.clone(ball)
	setmetatable(_object, nil)
	_object.vel = add(ball.vel, pull)
	local out = _object
	return {
		ball = out,
		magnetApplied = strength,
	}
end
-- ─────────────────────────────── trap_and_turn (DIR_BACK) ───────────────────────────────
--[[
	*
	 * Первое касание с направлением назад от скорости мяча (DIR_BACK): гашение с разворотом корпуса.
	 * Использует player.first_touch.angle_back_deg и cushion_speed_mult.
	 
]]
local function trapAndTurn(cfg, ball, player, stickDir)
	local ft = firstTouchCfg(cfg)
	local _result
	if ft then
		local _condition = cfgNumber(ft.angle_back_deg)
		if _condition == nil then
			_condition = 120
		end
		_result = _condition
	else
		_result = 120
	end
	local angleBackDeg = _result
	local _result_1
	if ft then
		local _condition = cfgNumber(ft.cushion_speed_mult)
		if _condition == nil then
			_condition = 0.55
		end
		_result_1 = _condition
	else
		_result_1 = 0.55
	end
	local cushionMult = _result_1
	local _result_2
	if ft then
		local _condition = cfgNumber(ft.angle_fwd_deg)
		if _condition == nil then
			_condition = 45
		end
		_result_2 = _condition
	else
		_result_2 = 45
	end
	local angleFwdDeg = _result_2
	local _result_3
	if ft then
		local _condition = cfgNumber(ft.push_through_speed_mult)
		if _condition == nil then
			_condition = 1.05
		end
		_result_3 = _condition
	else
		_result_3 = 1.05
	end
	local pushMult = _result_3
	local vBall = {
		x = ball.vel.x,
		y = 0,
		z = ball.vel.z,
	}
	local vb = hypot(vBall.x, vBall.z)
	local stickH = {
		x = stickDir.x,
		y = 0,
		z = stickDir.z,
	}
	local sl = hypot(stickH.x, stickH.z)
	if vb < 1e-6 or sl < 1e-6 then
		return {
			kind = "trap",
			vel = ball.vel,
			speedMult = cushionMult,
			yaw = player.yaw,
			angleBetweenDeg = 0,
		}
	end
	local vHat = {
		x = vBall.x / vb,
		y = 0,
		z = vBall.z / vb,
	}
	local sHat = {
		x = stickH.x / sl,
		y = 0,
		z = stickH.z / sl,
	}
	local cosAng = clamp(vHat.x * sHat.x + vHat.z * sHat.z, -1, 1)
	local angleBetweenDeg = radToDeg(math.acos(cosAng))
	if angleBetweenDeg >= angleBackDeg then
		-- DIR_BACK: гашение + разворот корпуса к направлению паса.
		local vel = scale(ball.vel, cushionMult)
		local yaw = math.atan2(sHat.x, sHat.z)
		return {
			kind = "turn",
			vel = vel,
			speedMult = cushionMult,
			yaw = yaw,
			angleBetweenDeg = angleBetweenDeg,
		}
	end
	if angleBetweenDeg <= angleFwdDeg then
		-- Проброс вперёд (push through): лёгкое ускорение мяча.
		local vel = scale(ball.vel, pushMult)
		return {
			kind = "push_through",
			vel = vel,
			speedMult = pushMult,
			yaw = player.yaw,
			angleBetweenDeg = angleBetweenDeg,
		}
	end
	local vel = scale(ball.vel, cushionMult)
	return {
		kind = "trap",
		vel = vel,
		speedMult = cushionMult,
		yaw = player.yaw,
		angleBetweenDeg = angleBetweenDeg,
	}
end
-- ─────────────────────────────── Shot type / action helpers ───────────────────────────────
--* Действие → ShotType (по контракту ShotType). 
local function shotTypeOf(action)
	if action == "shot.finesse" then
		return "finesse"
	end
	if action == "shot.power" then
		return "power"
	end
	if action == "shot.stunning" then
		return "stunning"
	end
	if action == "shot.chip" then
		return "chip"
	end
	if action == "shot.low_driven" then
		return "low_driven"
	end
	if action == "shot.timed" then
		return "timed"
	end
	if action == "shot.volley" then
		return "volley"
	end
	if action == "shot.header" then
		return "header"
	end
	if action == "shot.flair" then
		return "flair"
	end
	return "normal"
end
--* Вид паса по actionId (pass.ground/through/lofted/driven/...). 
local function passKindOf(action)
	if action == "pass.through" or action == "pass.chipped_through" or action == "pass.threaded" then
		return "through"
	end
	if action == "pass.lofted" or action == "pass.low_cross" or action == "pass.driven_cross" or action == "pass.stunning_cross" then
		return "lofted"
	end
	if action == "pass.driven" or action == "pass.stunning" then
		return "driven"
	end
	return "ground"
end
local function reboundBonusFor(cfg, player, opts)
	local _exp = cfg
	local _result = opts
	if _result ~= nil then
		_result = _result.reboundWindowS
	end
	local windowS = reboundWindowS(_exp, _result)
	local since = player.sinceReboundS
	if since == nil then
		return 1
	end
	if since >= 0 and since <= windowS then
		return 1.25
	end
	return 1
end
local function cooldownFor(cfg, isShot)
	local cd = cooldownsCfg(cfg)
	if isShot then
		local _result
		if cd then
			local _condition = cfgNumber(cd.kick)
			if _condition == nil then
				_condition = 15
			end
			_result = _condition
		else
			_result = 15
		end
		return _result
	end
	local _result
	if cd then
		local _condition = cfgNumber(cd.pass)
		if _condition == nil then
			_condition = 12
		end
		_result = _condition
	else
		_result = 12
	end
	return _result
end
-- ─────────────────────────────── AttackSystem ───────────────────────────────
local AttackSystem
do
	AttackSystem = setmetatable({}, {
		__tostring = function()
			return "AttackSystem"
		end,
	})
	AttackSystem.__index = AttackSystem
	function AttackSystem.new(...)
		local self = setmetatable({}, AttackSystem)
		return self:constructor(...) or self
	end
	function AttackSystem:constructor()
	end
	function AttackSystem:execute(cmd, player, ball, team, rng, cfg, profile, opts)
		local action = cmd.type
		local isShot = strIndexOf(action, "shot.") == 0
		local isPass = strIndexOf(action, "pass.") == 0
		local errorModel = computeErrorModel(cfg, player, profile)
		local ctx = attackContext(ball, team)
		local cdTicks = cooldownFor(cfg, isShot)
		if not isShot and not isPass then
			return {
				ball = ball,
				events = {},
				context = ctx,
				cooldownTicks = 0,
				reboundBonus = 1,
				error = errorModel,
				action = "none",
			}
		end
		-- Контекст: в without_ball атака недоступна (кроме first_time, где контекст уже with_ball).
		local firstTime = isFirstTime(ball, team, player)
		if ctx ~= "with_ball" and not firstTime then
			return {
				ball = ball,
				events = {},
				context = ctx,
				cooldownTicks = 0,
				reboundBonus = 1,
				error = errorModel,
				action = "none",
			}
		end
		-- Кулдауны: если ещё не истекли — команда отклоняется.
		local _condition = isShot
		if _condition then
			local _condition_1 = player.kickCooldownTicks
			if _condition_1 == nil then
				_condition_1 = 0
			end
			_condition = _condition_1 > 0
		end
		if _condition then
			local _object = {
				ball = ball,
				events = {},
				context = ctx,
			}
			local _left = "cooldownTicks"
			local _condition_1 = player.kickCooldownTicks
			if _condition_1 == nil then
				_condition_1 = 0
			end
			_object[_left] = _condition_1
			_object.reboundBonus = 1
			_object.error = errorModel
			_object.action = "none"
			return _object
		end
		local _condition_1 = isPass
		if _condition_1 then
			local _condition_2 = player.passCooldownTicks
			if _condition_2 == nil then
				_condition_2 = 0
			end
			_condition_1 = _condition_2 > 0
		end
		if _condition_1 then
			local _object = {
				ball = ball,
				events = {},
				context = ctx,
			}
			local _left = "cooldownTicks"
			local _condition_2 = player.passCooldownTicks
			if _condition_2 == nil then
				_condition_2 = 0
			end
			_object[_left] = _condition_2
			_object.reboundBonus = 1
			_object.error = errorModel
			_object.action = "none"
			return _object
		end
		local reboundBonus = reboundBonusFor(cfg, player, opts)
		local aimAssist = aimAssistFor(cfg, team.controlPreset or "standard")
		local _result
		if aimAssist then
			local _condition_2 = cfgNumber(aimAssist.shot_goal_assist_weight)
			if _condition_2 == nil then
				_condition_2 = 0
			end
			_result = _condition_2
		else
			_result = 0
		end
		local assistWeightShot = _result
		local _result_1
		if aimAssist then
			local _condition_2 = cfgNumber(aimAssist.shot_elevation_solver_weight)
			if _condition_2 == nil then
				_condition_2 = 0
			end
			_result_1 = _condition_2
		else
			_result_1 = 0
		end
		local assistWeightElev = _result_1
		local _result_2
		if aimAssist then
			local _condition_2 = cfgNumber(aimAssist.pass_cone_assist_deg)
			if _condition_2 == nil then
				_condition_2 = 0
			end
			_result_2 = _condition_2
		else
			_result_2 = 0
		end
		local passConeAssist = _result_2
		local _result_3
		if aimAssist then
			local _condition_2 = cfgNumber(aimAssist.pass_power_auto_scale)
			if _condition_2 == nil then
				_condition_2 = 0
			end
			_result_3 = _condition_2
		else
			_result_3 = 0
		end
		local passPowerAuto = _result_3
		local _result_4 = opts
		if _result_4 ~= nil then
			_result_4 = _result_4.attackDirX
		end
		local _condition_2 = _result_4
		if _condition_2 == nil then
			_condition_2 = (if team.teamId == 0 then 1 else -1)
		end
		local attackDirX = _condition_2
		local _result_5 = opts
		if _result_5 ~= nil then
			_result_5 = _result_5.goalLineX
		end
		local _condition_3 = _result_5
		if _condition_3 == nil then
			_condition_3 = (cfg.match.goal).line_x
		end
		local goalLineX = _condition_3
		local goalH = (cfg.match.goal).height
		local events = {}
		local charge = clamp01(cmd.charge)
		local dirIn = if cmd.dir and (cmd.dir.x ~= 0 or cmd.dir.z ~= 0) then cmd.dir else {
			x = attackDirX,
			y = 0,
			z = 0,
		}
		if isShot then
			local shotType = shotTypeOf(action)
			-- Скорость удара: из профиля v_ball_max и charge (не магические числа).
			local shotAssist = shotAssistCfg(cfg)
			local _result_6
			if shotAssist then
				local _condition_4 = cfgNumber(shotAssist.safe_charge_cap)
				if _condition_4 == nil then
					_condition_4 = 0.85
				end
				_result_6 = _condition_4
			else
				_result_6 = 0.85
			end
			local safeCap = _result_6
			-- M12-шаг2: OnShot → effect_param (power_shot: shot_power_mult), клэмп — капом скорости ниже.
			local _exp = profile.v_ball_max * (0.55 + 0.45 * charge) * reboundBonus
			local _result_7 = opts
			if _result_7 ~= nil then
				_result_7 = _result_7.shotPowerMult
			end
			local _condition_4 = _result_7
			if _condition_4 == nil then
				_condition_4 = 1
			end
			local speedBase = _exp * _condition_4
			local speed = math.min(maxBallSpeedOf(cfg), math.max(profile.pass_speed_min, speedBase))
			-- Дистанция до створа: из opts или по проекции на ось атаки.
			local _result_8 = opts
			if _result_8 ~= nil then
				_result_8 = _result_8.shotDistanceM
			end
			local _condition_5 = _result_8
			if _condition_5 == nil then
				_condition_5 = math.max(1, math.abs(goalLineX - player.pos.x))
			end
			local distance = _condition_5
			-- Aim Assist по горизонтали.
			local _exp_1 = cfg
			local _object = {
				from = player.pos,
				dir = dirIn,
				goalLineX = goalLineX,
				attackDirX = attackDirX,
			}
			local _left = "goalHalfWidth"
			local _result_9 = opts
			if _result_9 ~= nil then
				_result_9 = _result_9.goalHalfWidth
			end
			_object[_left] = _result_9
			_object.assistWeight = assistWeightShot
			local aim = aimShotAtGoal(_exp_1, _object)
			-- Спин: curve_rad_s * (finesse/flair) + k_spin * charge (из cfg).
			local _result_10 = (playerSection(cfg)._reference_defaults)
			if _result_10 ~= nil then
				_result_10 = _result_10.kick
			end
			local kickRef = cfgObject(_result_10)
			local _ = kickRef
			local _1 = nil
			local curveScale = if shotType == "finesse" or shotType == "flair" then 1 else 0.25
			-- RNG-розыгрыш ошибок (детерминированный порядок: yaw, speed, spin-sign).
			local sigmaRad = degToRad(errorModel.sigmaFinalDeg / math.max(0.1, reboundBonus))
			local rngN1 = rng:nextFloat() * 2 - 1
			local rngN2 = rng:nextFloat() * 2 - 1
			local rngN3 = rng:nextFloat() * 2 - 1
			local spinY = profile.curve_rad_s * curveScale * (0.5 + 0.5 * charge) * (if rngN3 >= 0 then 1 else -1)
			local spin = {
				x = 0,
				y = spinY,
				z = 0,
			}
			-- Elevation Solver (если включён) — угол возвышения под целевую высоту на дистанции.
			local solverEnabled = if shotAssist then shotAssist.elevation_solver == true else true
			local vx
			local vy
			local vz
			local elevation
			if solverEnabled and assistWeightElev > 0 then
				local _exp_2 = cfg
				local _object_1 = {
					distance = distance,
					charge = charge,
					speed = speed,
					startY = ball.pos.y,
				}
				local _left_1 = "targetY"
				local _result_11 = opts
				if _result_11 ~= nil then
					_result_11 = _result_11.targetY
				end
				_object_1[_left_1] = _result_11
				_object_1.spin = spin
				elevation = solveElevation(_exp_2, _object_1)
				-- Solver управляет вертикалью (целевая высота в створе); при весе > 0 — чистый solver.
				vy = elevation.vy
				local vh = math.sqrt(math.max(1e-6, speed * speed - vy * vy))
				vx = aim.dir.x * vh
				vz = aim.dir.z * vh
			else
				-- Без solver: низкий удар по направлению (low_driven_target_y / min_target_y).
				local lowAngle = degToRad(10)
				vx = aim.dir.x * speed * math.cos(lowAngle)
				vz = aim.dir.z * speed * math.cos(lowAngle)
				vy = speed * math.sin(lowAngle)
			end
			-- Ошибка σ_final: RNG-разброс направления (горизонталь); σ_v — к горизонтальной скорости,
			-- вертикаль задана Elevation Solver (иначе разброс скорости выбивал бы удар из створа).
			local yawErr = rngN1 * sigmaRad
			local cosY = math.cos(yawErr)
			local sinY = math.sin(yawErr)
			local rx = vx * cosY - vz * sinY
			local rz = vx * sinY + vz * cosY
			local speedErr = 1 + rngN2 * profile.sigma_v
			local vFinal = {
				x = rx * speedErr,
				y = vy,
				z = rz * speedErr,
			}
			local _object_1 = table.clone(ball)
			setmetatable(_object_1, nil)
			_object_1.vel = vFinal
			_object_1.spin = spin
			_object_1.state = "in_flight_shot"
			_object_1.ownerId = player.id
			_object_1.lastTouchTeamId = player.teamId
			_object_1.passTargetId = nil
			local newBall = _object_1
			local impulse = scale(vFinal, cfg.physics.ball.m)
			local speedFinal = len(vFinal)
			local _arg0 = {
				type = "ball_kick",
				tick = cmd.tick,
				teamId = player.teamId,
				playerId = player.id,
				pos = ball.pos,
				data = {
					impulse = impulse,
					spin = spin,
					shotType = shotType,
					chargeRatio = charge,
					speed = speedFinal,
				},
			}
			table.insert(events, _arg0)
			local _arg0_1 = {
				type = "shot",
				tick = cmd.tick,
				teamId = player.teamId,
				playerId = player.id,
				pos = ball.pos,
			}
			table.insert(events, _arg0_1)
			local _2 = elevation
			local _3 = nil
			local _4 = safeCap
			local _5 = nil
			local _6 = goalH
			local _7 = nil
			return {
				ball = newBall,
				events = events,
				context = ctx,
				cooldownTicks = cdTicks,
				reboundBonus = reboundBonus,
				error = errorModel,
				action = "shot",
				shotType = shotType,
			}
		end
		-- ── PASS ──
		local kind = passKindOf(action)
		local pass = passCfg(cfg)
		local speedArr = if pass then cfgNumberArray(pass.speed) else {}
		local _condition_4 = speedArr[1]
		if _condition_4 == nil then
			_condition_4 = profile.pass_speed_min
		end
		local pMin = _condition_4
		local _condition_5 = speedArr[2]
		if _condition_5 == nil then
			_condition_5 = profile.pass_speed_max
		end
		local pMax = _condition_5
		local _result_6
		if pass then
			local _condition_6 = cfgNumber(pass.max)
			if _condition_6 == nil then
				_condition_6 = 21
			end
			_result_6 = _condition_6
		else
			_result_6 = 21
		end
		local pMaxAbs = _result_6
		local _result_7
		if pass then
			local _condition_6 = cfgNumber(pass.charge_max)
			if _condition_6 == nil then
				_condition_6 = 0.25
			end
			_result_7 = _condition_6
		else
			_result_7 = 0.25
		end
		local pChargeMax = _result_7
		local _result_8 = opts
		if _result_8 ~= nil then
			_result_8 = _result_8.teammates
		end
		local _condition_6 = _result_8
		if _condition_6 == nil then
			_condition_6 = {}
		end
		local teammates = _condition_6
		local _exp = cfg
		local _exp_1 = player
		local _result_9 = opts
		if _result_9 ~= nil then
			_result_9 = _result_9.passTargetId
		end
		local target = selectPassTarget(_exp, _exp_1, dirIn, kind, teammates, _result_9)
		-- Скорость паса: авто-масштаб по дистанции + charge (charge_max) + профиль.
		local dist = if target.distance > 0 then target.distance else 10
		local autoSpeed = clamp(pMin + (pMax - pMin) * clamp01(dist / math.max(1, profile.pass_dmax)), pMin, pMax)
		local chargeFrac = if pChargeMax > 0 then clamp01(charge / pChargeMax) else 0
		-- M12-шаг2: OnPass → effect_param (pass_power_mult), множитель до клэмпа [pMin, cap].
		local _result_10 = opts
		if _result_10 ~= nil then
			_result_10 = _result_10.passPowerMult
		end
		local _condition_7 = _result_10
		if _condition_7 == nil then
			_condition_7 = 1
		end
		local speed = clamp(autoSpeed * _condition_7 * (1 - passPowerAuto + passPowerAuto * (0.5 + 0.5 * chargeFrac)), pMin, math.min(pMaxAbs, profile.pass_speed_max))
		-- Направление: на адресата (с упреждением lead), иначе — dirIn.
		local aimDir
		if target.targetId ~= nil then
			-- ▼ ReadonlyArray.find ▼
			local _callback = function(t)
				return t.id == target.targetId
			end
			local _result_11
			for _i, _v in teammates do
				if _callback(_v, _i - 1, teammates) == true then
					_result_11 = _v
					break
				end
			end
			-- ▲ ReadonlyArray.find ▲
			local tgt = _result_11
			if tgt then
				local leadFrac = if kind == "through" then 1 else 0.65
				local lead = scale(tgt.vel, leadFrac)
				local to = sub(add(tgt.pos, lead), player.pos)
				aimDir = normalize({
					x = to.x,
					y = 0,
					z = to.z,
				})
			else
				aimDir = normalize({
					x = dirIn.x,
					y = 0,
					z = dirIn.z,
				})
			end
		else
			aimDir = normalize({
				x = dirIn.x,
				y = 0,
				z = dirIn.z,
			})
		end
		-- pass_cone_assist_deg: небольшой доворот к адресату (для rookie/standard; pro = 3°).
		local _ = passConeAssist
		local _1 = nil
		local lofted = kind == "lofted" or kind == "through"
		local _result_11
		if lofted then
			local _result_12
			if assistPassCfg(cfg) then
				local _condition_8 = cfgNumber(assistPassCfg(cfg).loft_angle_deg)
				if _condition_8 == nil then
					_condition_8 = 26
				end
				_result_12 = _condition_8
			else
				_result_12 = 26
			end
			_result_11 = degToRad(_result_12)
		else
			_result_11 = 0
		end
		local loftAngle = _result_11
		local vx = aimDir.x * speed * math.cos(loftAngle)
		local vz = aimDir.z * speed * math.cos(loftAngle)
		local vy = speed * math.sin(loftAngle)
		-- Ошибка σ_final для паса.
		local sigmaRad = degToRad(errorModel.sigmaFinalDeg / math.max(0.1, reboundBonus))
		local yawErr = (rng:nextFloat() * 2 - 1) * sigmaRad
		local cosY = math.cos(yawErr)
		local sinY = math.sin(yawErr)
		local rx = vx * cosY - vz * sinY
		local rz = vx * sinY + vz * cosY
		local speedErr = 1 + (rng:nextFloat() * 2 - 1) * profile.sigma_v
		local vFinal = {
			x = rx * speedErr,
			y = vy * speedErr,
			z = rz * speedErr,
		}
		-- Backspin для навесных/через: assist_pass.backspin.
		local ap = assistPassCfg(cfg)
		local _result_12
		if ap then
			local _condition_8 = cfgNumber(ap.backspin)
			if _condition_8 == nil then
				_condition_8 = 18
			end
			_result_12 = _condition_8
		else
			_result_12 = 18
		end
		local backspin = _result_12
		local spin = if lofted then {
			x = 0,
			y = 0,
			z = backspin,
		} else zero()
		local _object = table.clone(ball)
		setmetatable(_object, nil)
		_object.vel = vFinal
		_object.spin = spin
		_object.state = "in_flight_pass"
		_object.ownerId = player.id
		_object.lastTouchTeamId = player.teamId
		_object.passTargetId = target.targetId
		local newBall = _object
		local impulse = scale(vFinal, cfg.physics.ball.m)
		local shotType = "normal"
		local _arg0 = {
			type = "ball_kick",
			tick = cmd.tick,
			teamId = player.teamId,
			playerId = player.id,
			pos = ball.pos,
			data = {
				impulse = impulse,
				spin = spin,
				shotType = shotType,
				chargeRatio = charge,
				speed = len(vFinal),
			},
		}
		table.insert(events, _arg0)
		-- T-COACH1-шаг3а: смещение и изоляция адресата — сырьё пространственных триггеров (§12.2+).
		do
			local _result_13
			if target.targetId ~= nil then
				-- ▼ ReadonlyArray.find ▼
				local _callback = function(tm)
					return tm.id == target.targetId
				end
				local _result_14
				for _i, _v in teammates do
					if _callback(_v, _i - 1, teammates) == true then
						_result_14 = _v
						break
					end
				end
				-- ▲ ReadonlyArray.find ▲
				_result_13 = _result_14
			else
				_result_13 = nil
			end
			local tgt = _result_13
			local isolated = false
			if tgt ~= nil then
				local near = 0
				do
					local mi = 0
					local _shouldIncrement = false
					while true do
						if _shouldIncrement then
							mi += 1
						else
							_shouldIncrement = true
						end
						if not (mi < #teammates) then
							break
						end
						local tm = teammates[mi + 1]
						if tm.id == tgt.id or tm.id == player.id then
							continue
						end
						local ddx = tm.pos.x - tgt.pos.x
						local ddz = tm.pos.z - tgt.pos.z
						if ddx * ddx + ddz * ddz <= 5 * 5 then
							near += 1
						end
					end
				end
				isolated = near == 0
			end
			local pdata = if tgt ~= nil then {
				dx = tgt.pos.x - player.pos.x,
				dz = tgt.pos.z - player.pos.z,
				isolated = isolated,
			} else {
				dx = 0,
				dz = 0,
				isolated = false,
			}
			local _arg0_1 = {
				type = "pass",
				tick = cmd.tick,
				teamId = player.teamId,
				playerId = player.id,
				pos = ball.pos,
				data = pdata,
			}
			table.insert(events, _arg0_1)
		end
		-- Магнит приёма (если адресат есть): в pro magnet_force = 0 → без притяжения.
		local ballOut = newBall
		local magnetApplied = 0
		if target.targetId ~= nil then
			-- ▼ ReadonlyArray.find ▼
			local _callback = function(t)
				return t.id == target.targetId
			end
			local _result_13
			for _i, _v in teammates do
				if _callback(_v, _i - 1, teammates) == true then
					_result_13 = _v
					break
				end
			end
			-- ▲ ReadonlyArray.find ▲
			local receiver = _result_13
			if receiver then
				local m = applyPassMagnet(cfg, profile, ballOut, receiver)
				ballOut = m.ball
				magnetApplied = m.magnetApplied
			end
		end
		return {
			ball = ballOut,
			events = events,
			context = ctx,
			cooldownTicks = cdTicks,
			reboundBonus = reboundBonus,
			error = errorModel,
			action = "pass",
			passTarget = target,
			magnetApplied = magnetApplied,
		}
	end
end
--* Функциональные обёртки (для удобства тестов/вызывающих). 
local function executePass(cmd, player, ball, team, rng, cfg, profile, opts)
	return AttackSystem.new():execute(cmd, player, ball, team, rng, cfg, profile, opts)
end
local function executeShot(cmd, player, ball, team, rng, cfg, profile, opts)
	return AttackSystem.new():execute(cmd, player, ball, team, rng, cfg, profile, opts)
end
--* Экспорт для тестов/вызывающих: cfgLookup доступен для кастомных ключей rebound. 
return {
	aimAssistFor = aimAssistFor,
	reboundWindowS = reboundWindowS,
	attackContext = attackContext,
	isFirstTime = isFirstTime,
	computeErrorModel = computeErrorModel,
	simulateHeightAtDistance = simulateHeightAtDistance,
	predictHeightAtDistance = predictHeightAtDistance,
	solveElevation = solveElevation,
	aimShotAtGoal = aimShotAtGoal,
	selectPassTarget = selectPassTarget,
	applyPassMagnet = applyPassMagnet,
	trapAndTurn = trapAndTurn,
	shotTypeOf = shotTypeOf,
	passKindOf = passKindOf,
	executePass = executePass,
	executeShot = executeShot,
	AttackSystem = AttackSystem,
	cfgLookup = cfgLookup,
}
