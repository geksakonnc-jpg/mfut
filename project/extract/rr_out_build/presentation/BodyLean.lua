-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- presentation/BodyLean.ts — слой 4: наклон корпуса (body lean) по ускорению/скорости. Только рендер.
-- Не считает физику и не меняет tick; входы — prevVel/vel/yaw/flags (из PlayerSnap). Детерминированно.
-- Все числа — из config/fx_map.json (body_lean); без math.random.
local fxMapJson = TS.import(script, game:GetService("ReplicatedStorage"), "config", "fx_map")
--* Параметры наклона корпуса из config/fx_map.json. 
--* Флаги игрока, гасящие наклон. 
local DEFAULT_CFG = {
	max_pitch_deg = 14,
	max_roll_deg = 10,
	speed_scale_mps = 8.0,
	accel_smooth_hz = 6.0,
}
local function num(v, fallback)
	local _v = v
	local _condition = type(_v) == "number"
	if _condition then
		_condition = math.isfinite(v)
	end
	return if _condition then v else fallback
end
--* Чтение body_lean из config/fx_map.json. 
local function readBodyLeanConfig()
	local raw = fxMapJson.body_lean or {}
	return {
		max_pitch_deg = num(raw.max_pitch_deg, DEFAULT_CFG.max_pitch_deg),
		max_roll_deg = num(raw.max_roll_deg, DEFAULT_CFG.max_roll_deg),
		speed_scale_mps = num(raw.speed_scale_mps, DEFAULT_CFG.speed_scale_mps),
		accel_smooth_hz = num(raw.accel_smooth_hz, DEFAULT_CFG.accel_smooth_hz),
	}
end
local function clamp1(x)
	return if x < -1 then -1 elseif x > 1 then 1 else x
end
--* Горизонтальное ускорение (вперед/вбок) из смены скорости; undefined при dt <= 0. 
local function leanAccel(prevVel, vel, yaw, dt)
	if not (dt > 0) then
		return nil
	end
	local ax = (vel.x - prevVel.x) / dt
	local az = (vel.z - prevVel.z) / dt
	local fx = math.sin(yaw)
	local fz = math.cos(yaw)
	-- facing = (sin yaw, cos yaw); левый бок = (-cos yaw, sin yaw).
	local fwd = ax * fx + az * fz
	local lat = ax * -fz + az * fx
	return {
		fwd = fwd,
		lat = lat,
	}
end
local function toDeg(fwd, lat, cfg)
	local k = if cfg.speed_scale_mps > 0 then cfg.speed_scale_mps else 1
	return {
		pitchDeg = clamp1(fwd / k) * cfg.max_pitch_deg,
		rollDeg = clamp1(lat / k) * cfg.max_roll_deg,
	}
end
--[[
	*
	 * Мгновенный наклон корпуса (без сглаживания). sliding/shielding/knockedDown → 0.
	 * pitch ∝ ускорению вдоль facing, roll ∝ ускорению вбок; кламп [−max, +max].
	 
]]
local function computeBodyLean(prevVel, vel, yaw, flags, dt, cfg)
	local c = cfg or readBodyLeanConfig()
	if flags.sliding or flags.shielding or flags.knockedDown then
		return {
			pitchDeg = 0,
			rollDeg = 0,
		}
	end
	local acc = leanAccel(prevVel, vel, yaw, dt)
	if acc == nil then
		return {
			pitchDeg = 0,
			rollDeg = 0,
		}
	end
	return toDeg(acc.fwd, acc.lat, c)
end
--* Сглаженный (EMA) наклон корпуса для покадрового рендера. Детерминирован (без math.random). 
local BodyLeanRig
do
	BodyLeanRig = setmetatable({}, {
		__tostring = function()
			return "BodyLeanRig"
		end,
	})
	BodyLeanRig.__index = BodyLeanRig
	function BodyLeanRig.new(...)
		local self = setmetatable({}, BodyLeanRig)
		return self:constructor(...) or self
	end
	function BodyLeanRig:constructor(cfg)
		self.fwd = 0
		self.lat = 0
		self.cfg = cfg or readBodyLeanConfig()
	end
	function BodyLeanRig:reset()
		self.fwd = 0
		self.lat = 0
	end
	function BodyLeanRig:update(prevVel, vel, yaw, flags, dt)
		if flags.sliding or flags.shielding or flags.knockedDown then
			self.fwd = 0
			self.lat = 0
			return {
				pitchDeg = 0,
				rollDeg = 0,
			}
		end
		local acc = leanAccel(prevVel, vel, yaw, dt)
		if acc == nil then
			return {
				pitchDeg = 0,
				rollDeg = 0,
			}
		end
		local k = 1 - math.exp(-self.cfg.accel_smooth_hz * math.max(0, dt))
		self.fwd += (acc.fwd - self.fwd) * k
		self.lat += (acc.lat - self.lat) * k
		return toDeg(self.fwd, self.lat, self.cfg)
	end
end
return {
	readBodyLeanConfig = readBodyLeanConfig,
	computeBodyLean = computeBodyLean,
	BodyLeanRig = BodyLeanRig,
}
