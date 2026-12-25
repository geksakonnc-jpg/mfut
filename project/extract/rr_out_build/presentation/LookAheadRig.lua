-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- presentation/LookAheadRig.ts — слой 4: камера с упреждением (60% мяч + 25% скорость + 15% партнёр).
-- Чистый TS (без движков, без core/). Сглаживание — экспоненциальное в render time.
local designSystemJson = TS.import(script, game:GetService("ReplicatedStorage"), "assets", "design_system")
local isNil = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").isNil
--* Веса фокуса по умолчанию (канон: 0.60 / 0.25 / 0.15). 
local DEFAULT_FOCUS_WEIGHTS = {
	ball = 0.6,
	velocity = 0.25,
	openPartner = 0.15,
}
--* Время упреждения по скорости, с. 
local DEFAULT_LEAD_TIME_SEC = 0.25
--* Частоты сглаживания (Гц): позиция 60, velocity-точка 25, партнёр 15. 
local DEFAULT_POS_HZ = 60
local DEFAULT_VEL_HZ = 25
local DEFAULT_PARTNER_HZ = 15
--* Базовый FOV камеры по умолчанию, град (презентационное значение). 
local DEFAULT_BASE_FOV_DEG = 60
--* Частота сглаживания fovKick, Гц. 
local DEFAULT_FOV_HZ = 12
local DEFAULT_DESIGN = designSystemJson
local function clamp(x, a, b)
	return if x < a then a elseif x > b then b else x
end
local function add(a, b)
	return {
		x = a.x + b.x,
		y = a.y + b.y,
		z = a.z + b.z,
	}
end
local function scale(a, s)
	return {
		x = a.x * s,
		y = a.y * s,
		z = a.z * s,
	}
end
local function len(a)
	return math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z)
end
local function dist(a, b)
	local dx = a.x - b.x
	local dy = a.y - b.y
	local dz = a.z - b.z
	return math.sqrt(dx * dx + dy * dy + dz * dz)
end
local function normalize(a)
	local l = len(a)
	return if l > 1e-12 then scale(a, 1 / l) else {
		x = 0,
		y = 0,
		z = 0,
	}
end
--* Экспоненциальное сглаживание: cur += (target - cur) * (1 - exp(-hz*dt)). 
local function expSmooth(cur, target, hz, dt)
	local k = 1 - math.exp(-hz * math.max(0, dt))
	return {
		x = cur.x + (target.x - cur.x) * k,
		y = cur.y + (target.y - cur.y) * k,
		z = cur.z + (target.z - cur.z) * k,
	}
end
--* Веса: из cameraHint.focusWeight (если валидны), иначе базовые; нормируются к сумме 1. 
local function resolveFocusWeights(base, hint)
	local _src = hint
	if _src ~= nil then
		_src = _src.focusWeight
	end
	local src = _src
	if src ~= nil and src.ball >= 0 and src.velocity >= 0 and src.openPartner >= 0 then
		local sum = src.ball + src.velocity + src.openPartner
		if sum > 1e-9 then
			return {
				ball = src.ball / sum,
				velocity = src.velocity / sum,
				openPartner = src.openPartner / sum,
			}
		end
	end
	local sum = base.ball + base.velocity + base.openPartner
	if sum > 1e-9 then
		return {
			ball = base.ball / sum,
			velocity = base.velocity / sum,
			openPartner = base.openPartner / sum,
		}
	end
	local _object = table.clone(DEFAULT_FOCUS_WEIGHTS)
	setmetatable(_object, nil)
	return _object
end
--[[
	*
	 * Самый открытый партнёр: игрок команды lastTouchTeamId (или владельца мяча), не владелец,
	 * с максимальной дистанцией до ближайшего соперника. Если нет — ball.pos.
	 
]]
local function findOpenPartner(players, ball)
	local ballPos = {
		x = ball.pos.x,
		y = ball.pos.y,
		z = ball.pos.z,
	}
	local teamId = nil
	if not isNil(ball.lastTouchTeamId) then
		teamId = ball.lastTouchTeamId
	elseif not isNil(ball.ownerId) then
		-- ▼ ReadonlyArray.find ▼
		local _callback = function(p)
			return p.id == ball.ownerId
		end
		local _result
		for _i, _v in players do
			if _callback(_v, _i - 1, players) == true then
				_result = _v
				break
			end
		end
		-- ▲ ReadonlyArray.find ▲
		local owner = _result
		if owner ~= nil then
			teamId = owner.teamId
		end
	end
	if teamId == nil then
		return ballPos
	end
	local best = nil
	local bestOpenness = -math.huge
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #players) then
				break
			end
			local p = players[i + 1]
			if p == nil or p.teamId ~= teamId or p.id == ball.ownerId then
				continue
			end
			local nearestOpp = math.huge
			do
				local j = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						j += 1
					else
						_shouldIncrement_1 = true
					end
					if not (j < #players) then
						break
					end
					local o = players[j + 1]
					if o == nil or o.teamId == teamId then
						continue
					end
					local d = dist(p.pos, o.pos)
					if d < nearestOpp then
						nearestOpp = d
					end
				end
			end
			if nearestOpp > bestOpenness then
				bestOpenness = nearestOpp
				best = p
			end
		end
	end
	return if best ~= nil then {
		x = best.pos.x,
		y = best.pos.y,
		z = best.pos.z,
	} else ballPos
end
--* Компоненты фокуса при данных весах (чистая функция для тестов). 
local function computeFocus(view, leadTimeSec, weights, hint)
	if leadTimeSec == nil then
		leadTimeSec = DEFAULT_LEAD_TIME_SEC
	end
	if weights == nil then
		weights = DEFAULT_FOCUS_WEIGHTS
	end
	local w = resolveFocusWeights(weights, hint)
	local ballPoint = {
		x = view.ball.pos.x,
		y = view.ball.pos.y,
		z = view.ball.pos.z,
	}
	-- velocity-точка: ball.pos + ball.vel * leadTimeSec
	local velocityPoint = add(ballPoint, scale(view.ball.vel, leadTimeSec))
	local partnerPoint = findOpenPartner(view.players, view.ball)
	local target = {
		x = w.ball * ballPoint.x + w.velocity * velocityPoint.x + w.openPartner * partnerPoint.x,
		y = w.ball * ballPoint.y + w.velocity * velocityPoint.y + w.openPartner * partnerPoint.y,
		z = w.ball * ballPoint.z + w.velocity * velocityPoint.z + w.openPartner * partnerPoint.z,
	}
	return {
		ballPoint = ballPoint,
		velocityPoint = velocityPoint,
		partnerPoint = partnerPoint,
		target = target,
		weights = w,
	}
end
--[[
	*
	 * LookAheadRig: камера с упреждением.
	 * Каждая из трёх точек сглаживается экспонентой со своей частотой (posHz 60 / velHz 25 / partnerHz 15),
	 * итоговый фокус — взвешенная сумма. При телепорте/смене epoch/teleportSeq — мгновенный snap.
	 
]]
local LookAheadRig
do
	LookAheadRig = setmetatable({}, {
		__tostring = function()
			return "LookAheadRig"
		end,
	})
	LookAheadRig.__index = LookAheadRig
	function LookAheadRig.new(...)
		local self = setmetatable({}, LookAheadRig)
		return self:constructor(...) or self
	end
	function LookAheadRig:constructor(opts)
		if opts == nil then
			opts = {}
		end
		self.smoothBall = nil
		self.smoothVel = nil
		self.smoothPartner = nil
		self.focus = {
			x = 0,
			y = 0,
			z = 0,
		}
		self.camPos = {
			x = -12,
			y = 8,
			z = 0,
		}
		self.fovKickDeg = 0
		self.initialized = false
		self.prevKey = nil
		self.prevTeleported = false
		local _condition = opts.leadTimeSec
		if _condition == nil then
			_condition = DEFAULT_LEAD_TIME_SEC
		end
		self.leadTimeSec = _condition
		local _condition_1 = opts.posHz
		if _condition_1 == nil then
			_condition_1 = DEFAULT_POS_HZ
		end
		self.posHz = _condition_1
		local _condition_2 = opts.velHz
		if _condition_2 == nil then
			_condition_2 = DEFAULT_VEL_HZ
		end
		self.velHz = _condition_2
		local _condition_3 = opts.partnerHz
		if _condition_3 == nil then
			_condition_3 = DEFAULT_PARTNER_HZ
		end
		self.partnerHz = _condition_3
		self.smoothingHz = {
			posHz = self.posHz,
			velHz = self.velHz,
			partnerHz = self.partnerHz,
		}
		local _condition_4 = opts.weights
		if _condition_4 == nil then
			local _object = table.clone(DEFAULT_FOCUS_WEIGHTS)
			setmetatable(_object, nil)
			_condition_4 = _object
		end
		self.baseWeights = _condition_4
		local design = opts.design or DEFAULT_DESIGN
		self.fovMaxDeg = design.presentation.fx.fovKick.maxDeg
		local _condition_5 = opts.baseFovDeg
		if _condition_5 == nil then
			_condition_5 = DEFAULT_BASE_FOV_DEG
		end
		self.baseFovDeg = _condition_5
	end
	function LookAheadRig:reset()
		self.smoothBall = nil
		self.smoothVel = nil
		self.smoothPartner = nil
		self.focus = {
			x = 0,
			y = 0,
			z = 0,
		}
		self.camPos = {
			x = -12,
			y = 8,
			z = 0,
		}
		self.fovKickDeg = 0
		self.initialized = false
		self.prevKey = nil
		self.prevTeleported = false
	end
	function LookAheadRig:update(view, renderDt, snapshot)
		local snap = not self.initialized or view.snap or (snapshot ~= nil and (snapshot.teleported == true or (self.prevKey ~= nil and (snapshot.epoch ~= self.prevKey.epoch or snapshot.teleportSeq ~= self.prevKey.teleportSeq))))
		if snapshot ~= nil then
			self.prevKey = {
				epoch = snapshot.epoch,
				teleportSeq = snapshot.teleportSeq,
			}
		end
		local _result = snapshot
		if _result ~= nil then
			_result = _result.teleported
		end
		local _condition = _result
		if _condition == nil then
			_condition = view.snap
		end
		self.prevTeleported = _condition
		local _exp = view
		local _exp_1 = self.leadTimeSec
		local _exp_2 = self.baseWeights
		local _result_1 = snapshot
		if _result_1 ~= nil then
			_result_1 = _result_1.cameraHint
		end
		local _binding = computeFocus(_exp, _exp_1, _exp_2, _result_1)
		local ballPoint = _binding.ballPoint
		local velocityPoint = _binding.velocityPoint
		local partnerPoint = _binding.partnerPoint
		local target = _binding.target
		local weights = _binding.weights
		local _ = weights
		local _1 = nil
		local dt = math.max(0, renderDt)
		if snap or self.smoothBall == nil or self.smoothVel == nil or self.smoothPartner == nil then
			local _object = table.clone(ballPoint)
			setmetatable(_object, nil)
			self.smoothBall = _object
			local _object_1 = table.clone(velocityPoint)
			setmetatable(_object_1, nil)
			self.smoothVel = _object_1
			local _object_2 = table.clone(partnerPoint)
			setmetatable(_object_2, nil)
			self.smoothPartner = _object_2
			local _object_3 = table.clone(target)
			setmetatable(_object_3, nil)
			self.focus = _object_3
		else
			self.smoothBall = expSmooth(self.smoothBall, ballPoint, self.posHz, dt)
			self.smoothVel = expSmooth(self.smoothVel, velocityPoint, self.velHz, dt)
			self.smoothPartner = expSmooth(self.smoothPartner, partnerPoint, self.partnerHz, dt)
			local _exp_3 = self.baseWeights
			local _result_2 = snapshot
			if _result_2 ~= nil then
				_result_2 = _result_2.cameraHint
			end
			local w = resolveFocusWeights(_exp_3, _result_2)
			local sb = self.smoothBall
			local sv = self.smoothVel
			local sp = self.smoothPartner
			self.focus = {
				x = w.ball * sb.x + w.velocity * sv.x + w.openPartner * sp.x,
				y = w.ball * sb.y + w.velocity * sv.y + w.openPartner * sp.y,
				z = w.ball * sb.z + w.velocity * sv.z + w.openPartner * sp.z,
			}
		end
		-- fovKick: fov = base - k*chargeRatio^2; k = maxDeg (6) → при chargeRatio = 1 кик ровно 6°
		local charge = 0
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #view.players) then
					break
				end
				local p = view.players[i + 1]
				if p ~= nil and p.chargeRatio > charge then
					charge = p.chargeRatio
				end
			end
		end
		local targetKick = self.fovMaxDeg * clamp(charge, 0, 1) * clamp(charge, 0, 1)
		if snap then
			self.fovKickDeg = targetKick
			self.camPos = self:computeCamPos(self.focus)
		else
			local kf = 1 - math.exp(-DEFAULT_FOV_HZ * dt)
			self.fovKickDeg += (targetKick - self.fovKickDeg) * kf
			local kp = 1 - math.exp(-DEFAULT_FOV_HZ * dt)
			local want = self:computeCamPos(self.focus)
			self.camPos = {
				x = self.camPos.x + (want.x - self.camPos.x) * kp,
				y = self.camPos.y + (want.y - self.camPos.y) * kp,
				z = self.camPos.z + (want.z - self.camPos.z) * kp,
			}
		end
		self.initialized = true
		return self:getCamera()
	end
	function LookAheadRig:getCamera(override)
		local _result = override
		if _result ~= nil then
			_result = _result.pos
		end
		local _condition = _result
		if _condition == nil then
			_condition = self.camPos
		end
		local pos = _condition
		local _result_1 = override
		if _result_1 ~= nil then
			_result_1 = _result_1.lookAt
		end
		local _condition_1 = _result_1
		if _condition_1 == nil then
			_condition_1 = self.focus
		end
		local lookAt = _condition_1
		local _object = {}
		local _left = "pos"
		local _object_1 = table.clone(pos)
		setmetatable(_object_1, nil)
		_object[_left] = _object_1
		local _left_1 = "lookAt"
		local _object_2 = table.clone(lookAt)
		setmetatable(_object_2, nil)
		_object[_left_1] = _object_2
		_object.fovDeg = self.baseFovDeg - self.fovKickDeg
		_object.fovKickDeg = self.fovKickDeg
		return _object
	end
	function LookAheadRig:computeCamPos(focus)
		return {
			x = focus.x - 12,
			y = math.max(6, focus.y + 8),
			z = focus.z,
		}
	end
end
return {
	expSmooth = expSmooth,
	resolveFocusWeights = resolveFocusWeights,
	findOpenPartner = findOpenPartner,
	computeFocus = computeFocus,
	DEFAULT_FOCUS_WEIGHTS = DEFAULT_FOCUS_WEIGHTS,
	DEFAULT_LEAD_TIME_SEC = DEFAULT_LEAD_TIME_SEC,
	DEFAULT_POS_HZ = DEFAULT_POS_HZ,
	DEFAULT_VEL_HZ = DEFAULT_VEL_HZ,
	DEFAULT_PARTNER_HZ = DEFAULT_PARTNER_HZ,
	DEFAULT_BASE_FOV_DEG = DEFAULT_BASE_FOV_DEG,
	DEFAULT_FOV_HZ = DEFAULT_FOV_HZ,
	LookAheadRig = LookAheadRig,
}
