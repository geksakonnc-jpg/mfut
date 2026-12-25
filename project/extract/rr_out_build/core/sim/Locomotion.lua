-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- core/sim/Locomotion.ts — M05: локомоция и дриблинг (60 Гц, чистый детерминированный TS).
--
-- Модель разгона (решение архитектора): a(v) = a0 * (1 - v / v_max_sprint),
--   где v_max_sprint = CachedPlayerPhysics.v_max (baked sprint_speed), a0 = инстант-кап из
--   cfg.player._reference_defaults.accel.walk (= 6.0 м/с²; НЕ accel.sprint=3.6 и НЕ baked a0).
--   Kp — из cfg.player._reference_defaults.accel.Kp (= 8/с).
--   Поворот: omega_max(v) = base/(1+(v/v_ref)^exp), при v < 1.0 м/с — standstill_deg_s (540°/с).
--   Разворот 180° на месте: 180/540 = 0.333 с (DoD 0.30–0.40 с).
--   Торможение/разворот: isBraking → a_decel = decel * brake_mult.
--
-- Инварианты ядра: без BigInt/Set/Map/RegExp/Date/math.random/DOM/движков; числа — из cfg/профиля.
local _configAccess = TS.import(script, game:GetService("ReplicatedStorage"), "core", "config", "configAccess")
local cfgObject = _configAccess.cfgObject
local cfgRequireNumber = _configAccess.cfgRequireNumber
local _vec3 = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "vec3")
local add = _vec3.add
local dot = _vec3.dot
local len = _vec3.len
local scale = _vec3.scale
local sub = _vec3.sub
local zero = _vec3.zero
local clampLen = _vec3.clampLen
local _mathx = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "mathx")
local clamp = _mathx.clamp
local clamp01 = _mathx.clamp01
local degToRad = _mathx.degToRad
--* Ввод перемещения: направление стика в мире (x,z ∈ [-1,1]) + удержание спринта. 
--* Минимальный «взгляд» на мяч (совместим с BallState/BallSnap). 
--* Импульс мячу от дриблинга/касания (может отсутствовать). 
--* Состояние игрока на тике (расширяет нужное для M06/M08/M09). 
--* Результат шага: новое состояние игрока + опциональный импульс мячу. 
--* Скорость ниже этого порога считается «на месте» (поворот 540°/с, канон). 
local STANDSTILL_SPEED = 1.0
--* Кратчайший угол поворота из a в b в диапазоне (-π, π]. 
local function shortestAngle(a, b)
	local d = b - a
	while d > math.pi do
		d -= 2 * math.pi
	end
	while d < -math.pi do
		d += 2 * math.pi
	end
	return d
end
--* omega_max(v) в рад/с: при v < STANDSTILL_SPEED — standstill_deg_s, иначе кривая omega. 
local function omegaMaxRad(v, profile, standstillDeg)
	local speed = math.abs(v)
	if speed < STANDSTILL_SPEED then
		return degToRad(standstillDeg)
	end
	local o = profile.omega
	return degToRad(o.base_deg_s / (1 + math.pow(speed / o.v_ref, o.exp)))
end
--* Инстант-кап a0 и Kp из справочных значений конфига (без магических чисел в TS). 
local function instantAccelCap(cfg)
	local playerRaw = cfg.player
	local ref = cfgObject(playerRaw._reference_defaults)
	local accel = cfgObject(if ref then ref.accel else nil)
	return cfgRequireNumber(accel, "walk", "player._reference_defaults.accel")
end
local function accelKp(cfg)
	local playerRaw = cfg.player
	local ref = cfgObject(playerRaw._reference_defaults)
	local accel = cfgObject(if ref then ref.accel else nil)
	return cfgRequireNumber(accel, "Kp", "player._reference_defaults.accel")
end
local function standstillDeg(cfg)
	local playerRaw = cfg.player
	local ref = cfgObject(playerRaw._reference_defaults)
	local omega = cfgObject(if ref then ref.omega else nil)
	return cfgRequireNumber(omega, "standstill_deg_s", "player._reference_defaults.omega")
end
--* «На месте»: нет ввода или скорость < STANDSTILL_SPEED. 
local function animForSpeed(v, profile)
	local s = math.abs(v)
	if s < 0.05 then
		return "idle"
	end
	if s < profile.v_walk then
		return "walk"
	end
	if s < profile.v_jog then
		return "jog"
	end
	if s < profile.v_run then
		return "run"
	end
	return "sprint"
end
--* Целевая скорость по вводу: sprint → v_sprint (или v_max при stamina>=low), иначе v_run/jog/walk. 
local function targetSpeed(move, profile, stamina)
	local hasDir = math.abs(move.x) > 1e-9 or math.abs(move.z) > 1e-9
	if not hasDir then
		return 0
	end
	if move.sprint then
		-- Спринт недоступен при stamina < sprint_low (0..1): v_max × sprint_low_mult.
		local low = profile.sprint_low / profile.stamina_max
		if stamina < low then
			return profile.v_max * profile.sprint_low_mult
		end
		return profile.v_max
	end
	return profile.v_run
end
--* Нормализованное направление ввода в мире (y=0); zero при отсутствии. 
local function inputDir(move)
	local l = math.sqrt(move.x * move.x + move.z * move.z)
	if l < 1e-9 then
		return zero()
	end
	return {
		x = move.x / l,
		y = 0,
		z = move.z / l,
	}
end
--[[
	*
	 * Один тик локомоции: (player, moveInput, ball, cfg, mults?) -> { player, impulse }.
	 * Чистая функция: входы не мутируются, возвращаются новые объекты.
	 * mults — M12-шаг2 effect_param от пайплайна: runSpeed (×целевой скорости),
	 * dribble (>1 — касание мягче, мяч «липче»); undefined =1.
	 
]]
local function stepPlayer(prev, moveInput, ball, cfg, mults)
	local dt = cfg.physics.fixed_dt
	local profile = prev.profile
	local a0 = instantAccelCap(cfg)
	local Kp = accelKp(cfg)
	local standstill = standstillDeg(cfg)
	local dir = inputDir(moveInput)
	local hasInput = dir.x ~= 0 or dir.z ~= 0
	local targetYaw = if hasInput then math.atan2(dir.x, dir.z) else prev.yaw
	local speed = len(prev.vel)
	local yawDiff = shortestAngle(prev.yaw, targetYaw)
	-- Разворот «на месте» (< 1 м/с): при большом угле игрок сначала поворачивается (540°/с),
	-- не разгоняясь по новому направлению. Канон: «Поворот «на месте» (<1 м/с) — 540°/с».
	local rotateInPlace = hasInput and speed < STANDSTILL_SPEED and math.abs(yawDiff) > math.pi / 3
	local vState = if rotateInPlace then 0 else targetSpeed(moveInput, profile, prev.stamina)
	-- M12-шаг2: run_speed_mult (speed_burst) — множитель целевой скорости; ускорение/кап
	-- профиля не меняются (разгон остаётся плавным, H11-нагрузка не растёт).
	local _result = mults
	if _result ~= nil then
		_result = _result.runSpeed
	end
	local _condition = _result ~= nil
	if _condition then
		_condition = mults.runSpeed > 0
	end
	local runMul = if _condition then mults.runSpeed else 1
	if runMul ~= 1 then
		vState = vState * runMul
	end
	local vTarget = scale(dir, vState)
	local isBraking = hasInput and (dot(prev.vel, vTarget) < 0 or len(vTarget) < speed)
	-- ── Разгон/торможение ──
	local vel = prev.vel
	if rotateInPlace then
		local dv = a0 * dt
		if speed > dv then
			vel = scale(prev.vel, (speed - dv) / speed)
		else
			vel = zero()
		end
	elseif isBraking then
		local aDecel = profile.decel * profile.brake_mult
		local dv = aDecel * dt
		if speed > dv then
			vel = scale(prev.vel, (speed - dv) / speed)
		else
			vel = zero()
		end
	else
		-- a_vec = clamp_len(Kp*(vTarget - v), 0, a0*(1 - |v|/v_max_eff));
		-- M12-шаг2: v_max_eff = v_max × runSpeed — иначе кап разгона обнуляет цель >v_max.
		local err = sub(vTarget, prev.vel)
		local vMaxEff = profile.v_max * runMul
		local accel = clampLen(scale(err, Kp), math.max(0, a0 * (1 - speed / vMaxEff)))
		vel = add(prev.vel, scale(accel, dt))
		-- ограничение целевой скоростью (не перескакивать vState)
		local newSpeed = len(vel)
		if newSpeed > vState and vState > 0 then
			vel = scale(vel, vState / newSpeed)
		end
	end
	-- ── Поворот (yaw) ──
	local speedAfter = len(vel)
	local yaw = prev.yaw
	if hasInput then
		local wMax = omegaMaxRad(speedAfter, profile, standstill)
		local dTheta = clamp(yawDiff, -wMax * dt, wMax * dt)
		yaw = yaw + dTheta
	end
	-- ── Позиция ──
	local pos = add(prev.pos, scale(vel, dt))
	-- ── Стамина (0..1) ──
	local stamina = prev.stamina
	if moveInput.sprint and hasInput then
		stamina -= (profile.drain_sprint / profile.stamina_max) * dt
	elseif hasInput and len(vel) > profile.v_jog then
		stamina -= (profile.drain_run / profile.stamina_max) * dt
	elseif hasInput then
		stamina -= (profile.drain_jog / profile.stamina_max) * dt
	else
		stamina += (profile.regen_high / profile.stamina_max) * dt
	end
	stamina = clamp01(stamina)
	-- ── Дриблинг / касание мяча ──
	local hasBall = prev.hasBall
	local impulse = nil
	if ball and hasBall then
		local toBall = sub(ball.pos, prev.pos)
		local dist = math.sqrt(toBall.x * toBall.x + toBall.z * toBall.z)
		if dist > profile.lose_dist then
			hasBall = false
		elseif hasInput then
			-- Целевая точка касания впереди: 0.9..1.2 м (locomotion_reference.dribble_touch_dist_m).
			local touchDist = profile.target_offset + profile.leash_radius * 0.5
			local targetPoint = add(prev.pos, scale(dir, touchDist))
			local toTarget = sub(targetPoint, ball.pos)
			local dTarget = len(toTarget)
			if dTarget > 1e-6 then
				-- M12-шаг2: dribble_control_mult (sticky_ball) — >1 делает касание мягче
				-- (импульс ÷ mult), мяч остаётся ближе к игроку.
				local _result_1 = mults
				if _result_1 ~= nil then
					_result_1 = _result_1.dribble
				end
				local _condition_1 = _result_1 ~= nil
				if _condition_1 then
					_condition_1 = mults.dribble > 0
				end
				local ctrlMul = if _condition_1 then mults.dribble else 1
				local pushSpeed = math.max(speedAfter, profile.v_jog) / ctrlMul
				local newVel = scale(toTarget, pushSpeed / dTarget)
				impulse = {
					vel = newVel,
					kind = "dribble_touch",
				}
			end
		end
		-- Магнит: в pro magnet_force === 0 → импульс магнита не создаётся.
		if impulse == nil and profile.magnet_force > 0 and hasInput then
			local toBallN = sub(ball.pos, prev.pos)
			local d = len(toBallN)
			if d > 1e-6 and d < profile.leash_radius then
				local pull = scale(toBallN, profile.magnet_force / profile.stamina_max)
				impulse = {
					vel = add(ball.vel, scale(pull, dt)),
					kind = "magnet",
				}
			end
		end
	end
	-- ── Анимация ──
	local animState
	if prev.knockedDown then
		animState = "knockdown"
	elseif prev.stunned then
		animState = "stumble"
	elseif prev.sliding then
		animState = "tackle_slide"
	elseif isBraking and speedAfter > 0.5 then
		animState = "brake_slide"
	elseif prev.shielding then
		animState = "shield"
	else
		animState = animForSpeed(speedAfter, profile)
	end
	local nextS = {
		pos = pos,
		vel = vel,
		yaw = yaw,
		animState = animState,
		animPhase = prev.animPhase,
		stamina = stamina,
		sprinting = moveInput.sprint and hasInput and stamina >= profile.sprint_low / profile.stamina_max,
		hasBall = hasBall,
		sliding = prev.sliding,
		recovering = prev.recovering,
		stunned = prev.stunned,
		knockedDown = prev.knockedDown,
		shielding = prev.shielding,
		charging = prev.charging,
		chargeRatio = prev.chargeRatio,
		profile = profile,
	}
	return {
		player = nextS,
		impulse = impulse,
	}
end
--* Фабрика начального состояния игрока в покое (удобно для тестов/M06/M08). 
local function createPlayerState(pos, yaw, profile)
	return {
		pos = pos,
		vel = zero(),
		yaw = yaw,
		animState = "idle",
		animPhase = 0,
		stamina = 1,
		sprinting = false,
		hasBall = false,
		sliding = false,
		recovering = false,
		stunned = false,
		knockedDown = false,
		shielding = false,
		charging = false,
		chargeRatio = 0,
		profile = profile,
	}
end
--* Экспорт для тестов/отладки. 
local Locomotion = {
	stepPlayer = stepPlayer,
	createPlayerState = createPlayerState,
}
return {
	stepPlayer = stepPlayer,
	createPlayerState = createPlayerState,
	Locomotion = Locomotion,
}
