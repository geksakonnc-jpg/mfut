-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- presentation/JuiceController.ts — слой 4: hitstop / slow-mo / trauma / shake / squash / trail / fovKick / звук.
-- Только рендер: НЕ меняет MatchSnapshot.tick и не считает физику (I1, I2).
-- Все числа — из assets/design_system.json (presentation.fx) и config/audio_map.json (звук/крики/slow-mo).
local designSystemJson = TS.import(script, game:GetService("ReplicatedStorage"), "assets", "design_system")
local audioMapJson = TS.import(script, game:GetService("ReplicatedStorage"), "config", "audio_map")
local DEFAULT_DESIGN = designSystemJson
--* Секция звука/криков/slow-mo из config/audio_map.json (импорт JSON, как design_system). 
local DEFAULT_AUDIO_MAP = audioMapJson
--* Расширенный выход JuiceController: совместим с JuiceOutput (extends), плюс звук/крики/slow-mo. 
--* Опорный импульс удара по умолчанию, Н·с (J_ref). 
local DEFAULT_J_REF = 10
--* Опорная скорость попадания в штангу по умолчанию, м/с. 
local DEFAULT_POST_MAX_SPEED = 36
--* Максимальная амплитуда тряски при trauma = 1, м (презентационный параметр). 
local DEFAULT_SHAKE_MAX_OFFSET_M = 0.25
--* Частота сглаживания fovKick, Гц. 
local DEFAULT_FOV_SMOOTH_HZ = 12
--* Базовый FOV камеры, град. 
local DEFAULT_BASE_FOV_DEG = 60
--* Нормированный «удар» события: J_norm ∈ [0, 1]. 
local clamp01
local function eventJNorm(ev, jRef, postMaxSpeed)
	if jRef == nil then
		jRef = DEFAULT_J_REF
	end
	if postMaxSpeed == nil then
		postMaxSpeed = DEFAULT_POST_MAX_SPEED
	end
	local _exp = ev.type
	repeat
		if _exp == "ball_kick" then
			local data = ev.data
			local imp = data.impulse
			local mag = math.sqrt(imp.x * imp.x + imp.y * imp.y + imp.z * imp.z)
			return clamp01(mag / jRef)
		end
		if _exp == "post_hit" then
			local data = ev.data
			return clamp01(data.speedBefore / postMaxSpeed)
		end
		if _exp == "goal" then
			return 1
		end
		if _exp == "tackle_hit" then
			return 0.5
		end
		return 0
	until true
end
function clamp01(x)
	return if x <= 0 then 0 elseif x >= 1 then 1 else x
end
local function clamp(x, a, b)
	return if x < a then a elseif x > b then b else x
end
--* Детерминированная sin-сумма тряски (без math.random). 
local function shakeNoise(t, phase)
	return math.sin(t * 37.0 + phase) * 0.55 + math.sin(t * 61.7 + phase * 1.7) * 0.3 + math.sin(t * 97.3 + phase * 2.3) * 0.15
end
--[[
	*
	 * JuiceController: чисто рендер-время (render time).
	 * onEvent(ev) — триггеры hitstop/slowMo/trauma/squash; onSnapshot(snap) — trail/состояние мяча;
	 * update(renderDt, view?) — decay таймеров и выдача JuiceOutput. renderTime растёт на renderDt (с учётом timeScale).
	 
]]
local JuiceController
do
	JuiceController = setmetatable({}, {
		__tostring = function()
			return "JuiceController"
		end,
	})
	JuiceController.__index = JuiceController
	function JuiceController.new(...)
		local self = setmetatable({}, JuiceController)
		return self:constructor(...) or self
	end
	function JuiceController:constructor(opts)
		if opts == nil then
			opts = {}
		end
		self.renderTime = 0
		self.hitstopRemainingMs = 0
		self.hitstopTotalMs = 0
		self.slowMoRemainingMs = 0
		self.slowMoTotalMs = 0
		self.slowMoTimeScale = 1.0
		self.traumaValue = 0
		self.squash = 0
		self.squashStart = 0
		self.squashTimerMs = 0
		self.trailActive = false
		self.ballSpeedMps = 0
		self.currentFovKick = 0
		self.currentChargeRatio = 0
		self.lastTick = -1
		self.hitstopActive = false
		self.slowMoActive = false
		self.pendingSounds = {}
		self.crowdReaction = nil
		self.bounceSound = nil
		self.eventTick = nil
		self.fovDeg = 0
		self.fx = (opts.design or DEFAULT_DESIGN).presentation.fx
		self.audioMap = opts.audioMap or DEFAULT_AUDIO_MAP
		local _condition = opts.jRef
		if _condition == nil then
			_condition = DEFAULT_J_REF
		end
		self.jRef = _condition
		local _condition_1 = opts.postMaxSpeed
		if _condition_1 == nil then
			_condition_1 = DEFAULT_POST_MAX_SPEED
		end
		self.postMaxSpeed = _condition_1
		local _condition_2 = opts.shakeMaxOffsetM
		if _condition_2 == nil then
			_condition_2 = DEFAULT_SHAKE_MAX_OFFSET_M
		end
		self.shakeMaxOffsetM = _condition_2
		local _condition_3 = opts.fovSmoothHz
		if _condition_3 == nil then
			_condition_3 = DEFAULT_FOV_SMOOTH_HZ
		end
		self.fovSmoothHz = _condition_3
		local _condition_4 = opts.baseFovDeg
		if _condition_4 == nil then
			_condition_4 = DEFAULT_BASE_FOV_DEG
		end
		self.baseFovDeg = _condition_4
		self.fovDeg = self.baseFovDeg - self.currentFovKick
		self.slowMoTimeScale = self.fx.slowMo.timeScale
	end
	function JuiceController:reset()
		self.renderTime = 0
		self.hitstopRemainingMs = 0
		self.hitstopTotalMs = 0
		self.slowMoRemainingMs = 0
		self.slowMoTotalMs = 0
		self.slowMoTimeScale = self.fx.slowMo.timeScale
		self.traumaValue = 0
		self.squash = 0
		self.squashStart = 0
		self.squashTimerMs = 0
		self.trailActive = false
		self.ballSpeedMps = 0
		self.currentFovKick = 0
		self.fovDeg = self.baseFovDeg
		self.currentChargeRatio = 0
		self.lastTick = -1
		self.hitstopActive = false
		self.slowMoActive = false
		self.pendingSounds = {}
		self.crowdReaction = nil
		self.bounceSound = nil
		self.eventTick = nil
	end
	function JuiceController:onBounce(surfaceId)
		local sound = self.audioMap.bounce_sound[surfaceId]
		if sound == nil then
			return nil
		end
		self.bounceSound = sound
		local _exp = self.pendingSounds
		table.insert(_exp, sound)
		return sound
	end
	function JuiceController:onEvent(ev)
		local fx = self.fx
		local j = eventJNorm(ev, self.jRef, self.postMaxSpeed)
		local jNum = if math.isfinite(j) then j else 0
		self.eventTick = ev.tick
		-- ── Hitstop (timeScale = 0 на 40..90 мс) ──
		local hitstopTriggers = {
			ball_kick = jNum,
			post_hit = jNum,
			goal = 1,
			tackle_hit = 0.5,
		}
		local hsJ = hitstopTriggers[ev.type]
		if hsJ ~= nil then
			local minMs = fx.hitstop.minMs
			local maxMs = fx.hitstop.maxMs
			local dur = minMs + (maxMs - minMs) * hsJ
			if dur > self.hitstopRemainingMs then
				self.hitstopRemainingMs = dur
				self.hitstopTotalMs = dur
			end
			self.hitstopActive = true
		end
		-- ── Slow-Mo (0.35× на 400..800 мс) по триггерам из design_system ──
		local _triggers = fx.slowMo.triggers
		local _type = ev.type
		if (table.find(_triggers, _type) or 0) - 1 >= 0 then
			local _goalSlow = self.audioMap.slow_mo
			if _goalSlow ~= nil then
				_goalSlow = _goalSlow[ev.type]
			end
			local goalSlow = _goalSlow
			local dur
			local ts
			if goalSlow ~= nil then
				-- goal: фиксированные параметры из audio_map (timeScale 0.35, 0.8 с), clamp к канону design_system [minMs, maxMs].
				ts = clamp(goalSlow.timeScale, 0, 1)
				dur = clamp(goalSlow.duration_s * 1000, fx.slowMo.minMs, fx.slowMo.maxMs)
			else
				local minMs = fx.slowMo.minMs
				local maxMs = fx.slowMo.maxMs
				local jSlow = if ev.type == "goal" then 1 elseif jNum > 0 then jNum else 0
				dur = minMs + (maxMs - minMs) * clamp01(jSlow)
				ts = fx.slowMo.timeScale
			end
			self.slowMoTimeScale = ts
			if dur > self.slowMoRemainingMs then
				self.slowMoRemainingMs = dur
				self.slowMoTotalMs = dur
			end
			self.slowMoActive = true
		end
		-- ── Звук события из audio_map.events (ball_kick — только при speed >= min_speed) ──
		local sfx = self.audioMap.events[ev.type]
		if sfx ~= nil then
			local play = true
			if ev.type == "ball_kick" then
				local data = ev.data
				local _condition = sfx.min_speed
				if _condition == nil then
					_condition = 0
				end
				local minSpeed = _condition
				play = data.speed >= minSpeed
			end
			if play then
				do
					local i = 0
					local _shouldIncrement = false
					while true do
						if _shouldIncrement then
							i += 1
						else
							_shouldIncrement = true
						end
						if not (i < #sfx.sounds) then
							break
						end
						local s = sfx.sounds[i + 1]
						if s ~= nil then
							local _exp = self.pendingSounds
							table.insert(_exp, s)
						end
					end
				end
			end
		end
		-- ── Реакция трибун по crowd_reaction_event_map (goal/shot/foul/penalty; near_goal на post_hit/gk_save) ──
		local _crowdKey = self.audioMap.crowd_reaction_event_map
		if _crowdKey ~= nil then
			_crowdKey = _crowdKey[ev.type]
		end
		local crowdKey = _crowdKey
		if crowdKey ~= nil then
			local reaction = self.audioMap.crowd_reactions[crowdKey]
			if reaction ~= nil then
				self.crowdReaction = reaction.sound
			end
		end
		-- ── Trauma: trauma = clamp(trauma + k * J_norm, 0, 1) ──
		if ev.type == "ball_kick" or ev.type == "post_hit" or ev.type == "goal" or ev.type == "tackle_hit" then
			local c = fx.trauma.clamp
			self.traumaValue = clamp(self.traumaValue + fx.trauma.k * jNum, c[1], c[2])
		end
		-- ── Squash: ball_kick → clamp(min + (max-min)*J_norm, min, max), decay 80 мс ──
		if ev.type == "ball_kick" then
			local sMin = fx.squash.min
			local sMax = fx.squash.max
			self.squash = clamp(sMin + (sMax - sMin) * jNum, sMin, sMax)
			self.squashStart = self.squash
			self.squashTimerMs = 0
		end
	end
	function JuiceController:onSnapshot(snap)
		self.lastTick = snap.tick
		self.trailActive = snap.ball.state ~= "dead" and snap.ball.state ~= "held" and snap.ball.vel.x * snap.ball.vel.x + snap.ball.vel.y * snap.ball.vel.y + snap.ball.vel.z * snap.ball.vel.z > self.fx.trail.speedThresholdMps * self.fx.trail.speedThresholdMps
		self.ballSpeedMps = math.sqrt(snap.ball.vel.x * snap.ball.vel.x + snap.ball.vel.y * snap.ball.vel.y + snap.ball.vel.z * snap.ball.vel.z)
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
				if not (i < #snap.players) then
					break
				end
				local p = snap.players[i + 1]
				if p ~= nil and p.chargeRatio > charge then
					charge = p.chargeRatio
				end
			end
		end
		self.currentChargeRatio = clamp01(charge)
	end
	function JuiceController:onView(view)
		self.trailActive = view.ball.state ~= "dead" and view.ball.state ~= "held" and view.ball.vel.x * view.ball.vel.x + view.ball.vel.y * view.ball.vel.y + view.ball.vel.z * view.ball.vel.z > self.fx.trail.speedThresholdMps * self.fx.trail.speedThresholdMps
		self.ballSpeedMps = math.sqrt(view.ball.vel.x * view.ball.vel.x + view.ball.vel.y * view.ball.vel.y + view.ball.vel.z * view.ball.vel.z)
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
		self.currentChargeRatio = clamp01(charge)
	end
	function JuiceController:update(renderDt)
		local fx = self.fx
		local dtMs = math.max(0, renderDt) * 1000
		-- ── RenderClock ──
		local hitstopWas = self.hitstopRemainingMs > 0
		local slowMoWas = self.slowMoRemainingMs > 0
		local timeScale
		if hitstopWas then
			timeScale = fx.hitstop.timeScale
		elseif slowMoWas then
			timeScale = self.slowMoTimeScale
		else
			timeScale = 1.0
		end
		-- catch-up 1.15× ЗАПРЕЩЁН (catchUpAllowed = false): после hitstop — сразу 1.0 (или slowMo 0.35).
		local effectiveDtMs = dtMs * timeScale
		self.renderTime += math.max(0, renderDt) * timeScale
		-- Таймеры hitstop/slowMo тикают в реальном времени кадра.
		if self.hitstopRemainingMs > 0 then
			self.hitstopRemainingMs = math.max(0, self.hitstopRemainingMs - dtMs)
		end
		if self.slowMoRemainingMs > 0 then
			self.slowMoRemainingMs = math.max(0, self.slowMoRemainingMs - dtMs)
		end
		self.hitstopActive = self.hitstopRemainingMs > 0
		self.slowMoActive = self.slowMoRemainingMs > 0
		-- ── Trauma decay: −1.8/с в render time, амплитуда trauma² ──
		local decay = fx.trauma.decayPerSec * (effectiveDtMs / 1000)
		self.traumaValue = clamp(self.traumaValue - decay, fx.trauma.clamp[1], fx.trauma.clamp[2])
		local amp = self.traumaValue * self.traumaValue
		local t = self.renderTime
		local shake = {
			x = amp * self.shakeMaxOffsetM * shakeNoise(t, 0.0),
			y = amp * self.shakeMaxOffsetM * shakeNoise(t, 2.1),
			z = amp * self.shakeMaxOffsetM * shakeNoise(t, 4.2),
		}
		-- ── Squash decay: линейно к 0 за decayMs (80 мс) ──
		if self.squash > 0 then
			self.squashTimerMs += dtMs
			local k = 1 - self.squashTimerMs / fx.squash.decayMs
			self.squash = if k > 0 then self.squashStart * k else 0
			if self.squash < 0 then
				self.squash = 0
			end
		end
		-- ── fovKick: fov = base - k*chargeRatio²; k = maxDeg ──
		local targetKick = fx.fovKick.maxDeg * self.currentChargeRatio * self.currentChargeRatio
		local kf = 1 - math.exp(-self.fovSmoothHz * math.max(0, renderDt))
		self.currentFovKick += (targetKick - self.currentFovKick) * kf
		self.fovDeg = self.baseFovDeg - self.currentFovKick
		local trail = self.fx.trail.speedThresholdMps
		local _ = trail
		local _1 = nil
		local sounds = self.pendingSounds
		self.pendingSounds = {}
		return {
			timeScale = timeScale,
			hitstopActive = self.hitstopActive,
			slowMoActive = self.slowMoActive,
			trauma = self.traumaValue,
			shake = shake,
			fovKickDeg = self.currentFovKick,
			squash = self.squash,
			trailActive = self.trailActive,
			sounds = sounds,
			crowdReaction = self.crowdReaction,
			bounceSound = self.bounceSound,
			slowMoRemainingMs = self.slowMoRemainingMs,
			slowMoTimeScale = self.slowMoTimeScale,
			eventTick = self.eventTick,
		}
	end
end
return {
	eventJNorm = eventJNorm,
	shakeNoise = shakeNoise,
	DEFAULT_J_REF = DEFAULT_J_REF,
	DEFAULT_POST_MAX_SPEED = DEFAULT_POST_MAX_SPEED,
	DEFAULT_SHAKE_MAX_OFFSET_M = DEFAULT_SHAKE_MAX_OFFSET_M,
	DEFAULT_FOV_SMOOTH_HZ = DEFAULT_FOV_SMOOTH_HZ,
	DEFAULT_BASE_FOV_DEG = DEFAULT_BASE_FOV_DEG,
	JuiceController = JuiceController,
}
