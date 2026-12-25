-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local objectKeys = _luau.objectKeys
local arraySlice = _luau.arraySlice
local sortBy = _luau.sortBy
-- core/sim/DefenseSystem.ts — M07: оборона (standing_tackle, slide, contain, jockey, shoulder_charge).
-- Чистый детерминированный TS strict (60 Гц): без движков/DOM/IO, без BigInt/Set/Map/RegExp/Date.now/math.random.
-- Все числа — из config/gameplay.json (tackle_physics, collision_physics), config/player.json и профиля игрока.
local _configAccess = TS.import(script, game:GetService("ReplicatedStorage"), "core", "config", "configAccess")
local cfgNumber = _configAccess.cfgNumber
local cfgObject = _configAccess.cfgObject
local cfgRequireNumber = _configAccess.cfgRequireNumber
local secToTicks = TS.import(script, game:GetService("ReplicatedStorage"), "core", "config", "ConfigLoader").secToTicks
local _mathx = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "mathx")
local clamp = _mathx.clamp
local clamp01 = _mathx.clamp01
local degToRad = _mathx.degToRad
local _vec3 = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "vec3")
local add = _vec3.add
local len = _vec3.len
local scale = _vec3.scale
local sub = _vec3.sub
local zero = _vec3.zero
local _contestResolver = TS.import(script, game:GetService("ReplicatedStorage"), "core", "physics", "contestResolver")
local resolveContest = _contestResolver.resolveContest
local resolveTackleFoul = _contestResolver.resolveTackleFoul
--* Мяч для защиты (совместим с BallSnap/BallState). 
--* Игрок для защиты: локомоция + идентификация/статы. 
--* Сила плеча, Н (план M07: F=350 Н ≤0.25 с, Δv≈1.2 м/с при массе 75 кг, J≤87.5 Н·с). 
local SHOULDER_FORCE_N = 350
--* Максимальная длительность толчка плечом, с (план M07). 
local SHOULDER_MAX_DURATION_S = 0.25
--* Допуск позиционного контакта, м (из collision_physics.penetration_slop_m). 
local POSITION_EPS = 1e-9
local function gameplayRaw(cfg)
	return (cfg.gameplay) or {}
end
local function playerRaw(cfg)
	return (cfg.player) or {}
end
local function tackleCfg(cfg)
	local g = gameplayRaw(cfg)
	return cfgObject(g.tackle_physics) or {}
end
local function collisionCfg(cfg)
	local g = gameplayRaw(cfg)
	return cfgObject(g.collision_physics) or {}
end
local function standingCfg(cfg)
	return cfgObject(tackleCfg(cfg).standing_tackle) or {}
end
local function slidingCfg(cfg)
	return cfgObject(tackleCfg(cfg).sliding_tackle) or {}
end
local function foulCfg(cfg)
	return cfgObject(tackleCfg(cfg).foul_rules) or {}
end
local function v2Modes(cfg)
	local g = gameplayRaw(cfg)
	return cfgObject(g.v2_modes) or {}
end
local function colliderCfg(cfg)
	return cfgObject(playerRaw(cfg).collider) or {}
end
local function tacklePlayerCfg(cfg)
	return cfgObject(playerRaw(cfg).tackle) or {}
end
local function statT(player, stat)
	local raw = if player.stats then player.stats[stat] else nil
	if not (type(raw) == "number") or not math.isfinite(raw) then
		return 0.5
	end
	return clamp01((clamp(raw, 1, 99) - 1) / 98)
end
local function strengthOf(player)
	if player.strength ~= nil and math.isfinite(player.strength) then
		return clamp01(player.strength)
	end
	local raw = if player.stats then player.stats.strength else nil
	if type(raw) == "number" and math.isfinite(raw) then
		return clamp01(raw / 99)
	end
	return 0.5
end
local function massOf(player)
	if player.mass ~= nil and math.isfinite(player.mass) and player.mass > 0 then
		return player.mass
	end
	if player.profile and player.profile.mass > 0 then
		return player.profile.mass
	end
	return 75
end
local function effectiveMass(cfg, player)
	if player.effectiveMass ~= nil and math.isfinite(player.effectiveMass) then
		return math.max(0, player.effectiveMass)
	end
	local col = collisionCfg(cfg)
	local ems = cfgObject(col.effective_mass_scaling) or {}
	local _condition = cfgNumber(ems.base_mult)
	if _condition == nil then
		_condition = 0.8
	end
	local base = _condition
	local _condition_1 = cfgNumber(ems.strength_weight)
	if _condition_1 == nil then
		_condition_1 = 0.45
	end
	local sw = _condition_1
	local _condition_2 = cfgNumber(ems.shield_stance_bonus)
	if _condition_2 == nil then
		_condition_2 = 0.25
	end
	local shield = _condition_2
	local mult = base + sw * strengthOf(player) + (if player.shielding then shield else 0)
	return math.max(0, massOf(player) * mult)
end
local function cloneVec(v)
	return {
		x = v.x,
		y = v.y,
		z = v.z,
	}
end
local function cloneBall(b)
	local out = {
		pos = cloneVec(b.pos),
		vel = cloneVec(b.vel),
		spin = cloneVec(b.spin),
		state = b.state,
		ownerId = b.ownerId,
		lastTouchTeamId = b.lastTouchTeamId,
		passTargetId = b.passTargetId,
		rehitLockTicks = if b.rehitLockTicks ~= nil then b.rehitLockTicks else 0,
	}
	if b.sleeping ~= nil then
		out.sleeping = b.sleeping
	end
	if b.sleepTicks ~= nil then
		out.sleepTicks = b.sleepTicks
	end
	return out
end
local function clonePlayer(p)
	local _object = table.clone(p)
	setmetatable(_object, nil)
	_object.pos = cloneVec(p.pos)
	_object.vel = cloneVec(p.vel)
	_object.profile = p.profile
	local out = _object
	if p.stats then
		local st = {}
		for _, k in objectKeys(p.stats) do
			st[k] = p.stats[k]
		end
		out.stats = st
	end
	return out
end
local function horizDist(a, b)
	local dx = a.x - b.x
	local dz = a.z - b.z
	return math.sqrt(dx * dx + dz * dz)
end
local function horizNormalize(v)
	local l = math.sqrt(v.x * v.x + v.z * v.z)
	if l < 1e-9 then
		return {
			x = 0,
			y = 0,
			z = 0,
		}
	end
	return {
		x = v.x / l,
		y = 0,
		z = v.z / l,
	}
end
local function facingOf(yaw)
	return {
		x = math.sin(yaw),
		y = 0,
		z = math.cos(yaw),
	}
end
local function makeRuntime()
	return {
		mode = "idle",
		timer = 0,
		cooldown = 0,
		slideDir = zero(),
		slideSpeed = 0,
		ballFirst = false,
		contactTick = -1,
		foulEmitted = false,
		chargeTicks = 0,
		chargeTargetId = nil,
		hitDone = false,
	}
end
local function eventBase(tick, player, pos)
	return {
		tick = tick,
		teamId = player.teamId,
		playerId = player.id,
		pos = cloneVec(pos),
	}
end
--* Срез правил: только используемые поля. 
local function ruleBool(r, key, fallback)
	if not r then
		return fallback
	end
	local v = r[key]
	return if type(v) == "boolean" then v else fallback
end
--* R3.3: ключ rule_set читается в обоих написаниях (конфиг — snake_case, легаси-фикстуры — camelCase). 
local function ruleBoolAny(r, keySnake, keyCamel, fallback)
	if not r then
		return fallback
	end
	local v1 = r[keySnake]
	if type(v1) == "boolean" then
		return v1
	end
	local v2 = r[keyCamel]
	if type(v2) == "boolean" then
		return v2
	end
	return fallback
end
--[[
	*
	 * DefenseSystem: детерминированный шаг оборонительных действий.
	 * step(players, ball, cmds, ruleSet, opts?) -> { players, ball, events, modes }.
	 * Входы не мутируются; внутренние таймеры (windup/active/recovery) хранятся по id игрока.
	 
]]
local surfaceOf
local DefenseSystem
do
	DefenseSystem = setmetatable({}, {
		__tostring = function()
			return "DefenseSystem"
		end,
	})
	DefenseSystem.__index = DefenseSystem
	function DefenseSystem.new(...)
		local self = setmetatable({}, DefenseSystem)
		return self:constructor(...) or self
	end
	function DefenseSystem:constructor(cfg)
		self.runtimes = {}
		self.cfg = cfg
	end
	function DefenseSystem:reset()
		self.runtimes = {}
	end
	function DefenseSystem:runtimeOf(id)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.runtimes) then
					break
				end
				if self.runtimes[i + 1].id == id then
					return self.runtimes[i + 1].rt
				end
			end
		end
		local rt = makeRuntime()
		local _runtimes = self.runtimes
		local _arg0 = {
			id = id,
			rt = rt,
		}
		table.insert(_runtimes, _arg0)
		return rt
	end
	function DefenseSystem:step(playersIn, ballIn, cmds, ruleSet, opts)
		local cfg = self.cfg
		local dt = cfg.physics.fixed_dt
		local _result = opts
		if _result ~= nil then
			_result = _result.tick
		end
		local tick = if _result ~= nil then opts.tick else 0
		local players = {}
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #playersIn) then
					break
				end
				local _arg0 = clonePlayer(playersIn[i + 1])
				table.insert(players, _arg0)
			end
		end
		local ball = cloneBall(ballIn)
		local events = {}
		local modes = {}
		local ballR = cfg.physics.ball.R
		local stCfg = standingCfg(cfg)
		local slCfg = slidingCfg(cfg)
		local flCfg = foulCfg(cfg)
		local colCfg = collisionCfg(cfg)
		local plTackle = tacklePlayerCfg(cfg)
		local _condition = cfgNumber(colCfg.character_capsule_radius_m)
		if _condition == nil then
			_condition = cfgNumber(colliderCfg(cfg).r)
			if _condition == nil then
				_condition = 0.32
			end
		end
		local colR = _condition
		local _condition_1 = cfgNumber(colCfg.player_cylinder_radius_m)
		if _condition_1 == nil then
			_condition_1 = 0.35
		end
		local cylinderR = _condition_1
		local sumoFoulDisabled = v2Modes(cfg).sumo_foul_disabled == true
		local _result_1 = opts
		if _result_1 ~= nil then
			_result_1 = _result_1.foulsEnabled
		end
		local foulsEnabled = if _result_1 ~= nil then opts.foulsEnabled else not sumoFoulDisabled
		local _condition_2 = cfgNumber(flCfg.ball_first_grace_ticks)
		if _condition_2 == nil then
			_condition_2 = 6
		end
		local ballFirstGrace = _condition_2
		local _condition_3 = cfgNumber(flCfg.sliding_rear_cos_threshold)
		if _condition_3 == nil then
			_condition_3 = 0.65
		end
		local slideRearCos = _condition_3
		local _condition_4 = cfgNumber(flCfg.standing_rear_cos_threshold)
		if _condition_4 == nil then
			_condition_4 = 0.57
		end
		local standingRearCos = _condition_4
		local _condition_5 = cfgNumber(flCfg.play_advantage_window_sec)
		if _condition_5 == nil then
			_condition_5 = 2.5
		end
		local playAdvantageTicks = secToTicks(_condition_5, dt)
		-- 1) Декремент таймеров/кулдаунов/локов мяча.
		if ball.rehitLockTicks ~= nil and ball.rehitLockTicks > 0 then
			ball.rehitLockTicks -= 1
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
				if not (i < #players) then
					break
				end
				local p = players[i + 1]
				local rt = self:runtimeOf(p.id)
				if rt.cooldown > 0 then
					rt.cooldown -= 1
				end
			end
		end
		-- 2) Применение команд (детерминированный порядок: playerId, seq).
		local sorted = arraySlice(cmds)
		sortBy(sorted, function(a, b)
			return if a.playerId ~= b.playerId then a.playerId - b.playerId else a.seq - b.seq
		end)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #sorted) then
					break
				end
				local cmd = sorted[i + 1]
				local player = nil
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
						if players[j + 1].id == cmd.playerId then
							player = players[j + 1]
							break
						end
					end
				end
				if player == nil then
					continue
				end
				local rt = self:runtimeOf(player.id)
				local action = cmd.type
				if action == "def.standing_tackle" or action == "def.pressure" then
					if rt.mode == "idle" and rt.cooldown <= 0 and not player.sliding and not player.knockedDown and not player.stunned then
						rt.mode = "standing_windup"
						rt.timer = math.max(0, math.round(cfgRequireNumber(stCfg, "windup_ticks", "tackle_physics.standing_tackle")))
						rt.hitDone = false
						rt.ballFirst = false
					end
				elseif action == "def.contain" or action == "def.jockey" or action == "def.sprint_jockey" then
					if not player.sliding and not player.knockedDown and not player.stunned then
						local jockey = action == "def.jockey" or action == "def.sprint_jockey"
						rt.mode = if jockey then "jockey" else "contain"
						rt.timer = 2
						player.shielding = false
						player.animState = if jockey then "jog" else "walk"
					end
				elseif action == "def.slide" or action == "def.hard_slide" then
					local _result_2 = opts
					if _result_2 ~= nil then
						_result_2 = _result_2.surfaceId
					end
					local _condition_6 = _result_2
					if _condition_6 == nil then
						_condition_6 = surfaceOf(cfg)
					end
					local surfaceId = _condition_6
					local hard = surfaceId == "concrete" or surfaceId == "wood"
					local autoForbid = ruleBoolAny(ruleSet, "auto_forbid_slide_on_hard", "autoForbidSlideOnHard", false)
					local forbid = ruleBoolAny(ruleSet, "forbid_slide_tackles", "forbidSlideTackles", false) or (hard and autoForbid)
					if forbid then
						-- На твёрдом покрытии/по правилам подкат = стоячий блок (без tackle_slide и без фолов-подкатов).
						if rt.mode ~= "standing_windup" and rt.mode ~= "standing_active" and rt.cooldown <= 0 then
							rt.mode = "standing_windup"
							rt.timer = math.max(0, math.round(cfgRequireNumber(stCfg, "windup_ticks", "tackle_physics.standing_tackle")))
							rt.hitDone = false
							rt.ballFirst = false
						end
					elseif not player.sliding and rt.mode ~= "slide_recovering" and not player.knockedDown and not player.stunned then
						local dirIn = if cmd.dir and (cmd.dir.x ~= 0 or cmd.dir.z ~= 0) then cmd.dir else facingOf(player.yaw)
						local dir = horizNormalize(dirIn)
						local useDir = if dir.x == 0 and dir.z == 0 then facingOf(player.yaw) else dir
						local stat = statT(player, "sliding_tackle")
						local _condition_7 = cfgNumber(slCfg.base_speed_mps)
						if _condition_7 == nil then
							_condition_7 = 7.2
						end
						local base = _condition_7
						local _condition_8 = cfgNumber(slCfg.stat_speed_bonus_mps)
						if _condition_8 == nil then
							_condition_8 = 2.3
						end
						local bonus = _condition_8
						local _condition_9 = cfgNumber(slCfg.sprint_carry_mult)
						if _condition_9 == nil then
							_condition_9 = 1.25
						end
						local sprintMult = _condition_9
						local _condition_10 = cfgNumber(plTackle.v_max)
						if _condition_10 == nil then
							_condition_10 = 8.8
						end
						local cap = _condition_10
						local carry = if player.sprinting then sprintMult else 1
						local speed = math.min(cap, (base + bonus * stat) * carry)
						rt.mode = "sliding"
						local _fn = math
						local _condition_11 = cfgNumber(plTackle.duration_s)
						if _condition_11 == nil then
							_condition_11 = 0.9
						end
						rt.timer = _fn.max(1, secToTicks(_condition_11, dt))
						rt.slideDir = useDir
						rt.slideSpeed = speed
						local _condition_12 = cfgNumber(plTackle.duration_s)
						if _condition_12 == nil then
							_condition_12 = 0.9
						end
						rt.cooldown = secToTicks(_condition_12, dt) + math.round(cfgRequireNumber(slCfg, "recovery_ticks", "tackle_physics.sliding_tackle"))
						rt.ballFirst = false
						rt.contactTick = -1
						rt.foulEmitted = false
						rt.hitDone = false
						player.sliding = true
						player.animState = "tackle_slide"
						player.vel = scale(useDir, speed)
						local _object = {
							type = "slide",
						}
						for _k, _v in eventBase(tick, player, player.pos) do
							_object[_k] = _v
						end
						table.insert(events, _object)
					end
				elseif action == "def.shoulder_charge" then
					if not player.sliding and not player.knockedDown and not player.stunned then
						rt.mode = "shoulder"
						rt.chargeTicks = math.max(1, secToTicks(SHOULDER_MAX_DURATION_S, dt))
						rt.chargeTargetId = nil
						player.animState = "shield"
					end
				end
			end
		end
		-- helpers for contest integration
		local contestPlayers = function()
			local arr = {}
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
					local _object = {
						id = p.id,
						teamId = p.teamId,
						pos = p.pos,
						vel = p.vel,
						effectiveMass = effectiveMass(cfg, p),
						strength = strengthOf(p),
					}
					local _left = "role"
					local _role = p.role
					_object[_left] = if type(_role) == "string" then p.role else nil
					table.insert(arr, _object)
				end
			end
			return arr
		end
		local applyContest = function(tackler)
			if ball.ownerId ~= nil then
				return nil
			end
			local res = resolveContest(ball, contestPlayers())
			if res.contested and res.winnerId ~= nil and res.ownerId ~= nil then
				ball.ownerId = res.ownerId
				ball.state = "held"
				ball.lastTouchTeamId = res.lastTouchTeamId
				do
					local k = 0
					local _shouldIncrement = false
					while true do
						if _shouldIncrement then
							k += 1
						else
							_shouldIncrement = true
						end
						if not (k < #players) then
							break
						end
						if players[k + 1].id == res.winnerId then
							players[k + 1].hasBall = true
						elseif players[k + 1].hasBall then
							players[k + 1].hasBall = false
						end
					end
				end
			elseif res.contested and res.ownerId == nil then
				ball.ownerId = nil
				ball.state = "free"
			end
			local _ = tackler
			local _1 = nil
		end
		-- 3) Продвижение активных состояний защиты.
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
				local rt = self:runtimeOf(p.id)
				if rt.mode == "standing_windup" then
					rt.timer -= 1
					if rt.timer <= 0 then
						rt.mode = "standing_active"
						rt.timer = math.max(1, math.round(cfgRequireNumber(stCfg, "active_ticks", "tackle_physics.standing_tackle")))
						rt.hitDone = false
					end
					p.animState = "kick_windup"
				elseif rt.mode == "standing_active" then
					p.animState = "kick_windup"
					-- Попытка отбора: конус ±cone_half_angle, радиус base + stat, высота мяча <= max_ball_height.
					local canTry = not rt.hitDone and ball.ownerId ~= p.id
					local hit = false
					if canTry then
						local dir = facingOf(p.yaw)
						local toBall = sub(ball.pos, p.pos)
						local dist = horizDist(p.pos, ball.pos)
						local stat = statT(p, "standing_tackle")
						local _condition_6 = cfgNumber(stCfg.base_radius_m)
						if _condition_6 == nil then
							_condition_6 = 0.75
						end
						local _condition_7 = cfgNumber(stCfg.stat_radius_bonus_m)
						if _condition_7 == nil then
							_condition_7 = 0.35
						end
						local radius = _condition_6 + _condition_7 * stat
						local _condition_8 = cfgNumber(stCfg.max_ball_height_m)
						if _condition_8 == nil then
							_condition_8 = 0.65
						end
						local maxH = _condition_8
						local _condition_9 = cfgNumber(stCfg.cone_half_angle_deg)
						if _condition_9 == nil then
							_condition_9 = 37.5
						end
						local cone = degToRad(_condition_9)
						local toBallH = horizNormalize(toBall)
						local cosAng = dir.x * toBallH.x + dir.z * toBallH.z
						local ballSpeed = len(ball.vel)
						local _condition_10 = cfgNumber(stCfg.steal_max_ball_speed_mps)
						if _condition_10 == nil then
							_condition_10 = 4.0
						end
						local stealMax = _condition_10
						local speedOk = ball.ownerId == nil or ballSpeed <= stealMax
						if dist <= radius and ball.pos.y <= maxH and cosAng >= math.cos(cone) and speedOk then
							hit = true
							rt.hitDone = true
							rt.ballFirst = true
							local _condition_11 = cfgNumber(stCfg.poke_base_speed_mps)
							if _condition_11 == nil then
								_condition_11 = 6.5
							end
							local _condition_12 = cfgNumber(stCfg.poke_stat_speed_bonus_mps)
							if _condition_12 == nil then
								_condition_12 = 3.0
							end
							local poke = _condition_11 + _condition_12 * stat
							local dirPoke = if toBallH.x == 0 and toBallH.z == 0 then dir else toBallH
							local prevOwner = ball.ownerId
							ball.ownerId = nil
							ball.state = "free"
							ball.lastTouchTeamId = p.teamId
							ball.vel = {
								x = dirPoke.x * poke,
								y = 0,
								z = dirPoke.z * poke,
							}
							local _fn = math
							local _condition_13 = ball.rehitLockTicks
							if _condition_13 == nil then
								_condition_13 = 0
							end
							ball.rehitLockTicks = _fn.max(_condition_13, 1)
							if prevOwner ~= nil then
								do
									local k = 0
									local _shouldIncrement_1 = false
									while true do
										if _shouldIncrement_1 then
											k += 1
										else
											_shouldIncrement_1 = true
										end
										if not (k < #players) then
											break
										end
										if players[k + 1].id == prevOwner then
											players[k + 1].hasBall = false
										end
									end
								end
							end
							applyContest(p)
							local _object = {
								type = "tackle",
							}
							for _k, _v in eventBase(tick, p, ball.pos) do
								_object[_k] = _v
							end
							_object.data = {
								tacklerId = p.id,
								clean = true,
							}
							table.insert(events, _object)
							local _object_1 = {
								type = "tackle_hit",
							}
							for _k, _v in eventBase(tick, p, ball.pos) do
								_object_1[_k] = _v
							end
							_object_1.data = {
								tacklerId = p.id,
								clean = true,
							}
							table.insert(events, _object_1)
						end
					end
					-- Контакт с соперником без мяча (фол при отборе сзади/без касания мяча первым).
					if not hit and foulsEnabled and not rt.foulEmitted then
						do
							local k = 0
							local _shouldIncrement_1 = false
							while true do
								if _shouldIncrement_1 then
									k += 1
								else
									_shouldIncrement_1 = true
								end
								if not (k < #players) then
									break
								end
								local opp = players[k + 1]
								if opp.teamId == p.teamId then
									continue
								end
								local d = horizDist(p.pos, opp.pos)
								if d <= colR + colR + POSITION_EPS then
									local toOpp = horizNormalize(sub(opp.pos, p.pos))
									local oppFacing = facingOf(opp.yaw)
									local rearCos = oppFacing.x * toOpp.x + oppFacing.z * toOpp.z
									local fr = resolveTackleFoul({
										ballFirstTouched = rt.ballFirst,
										highFootContact = false,
									})
									if fr.foul and rearCos >= standingRearCos then
										rt.foulEmitted = true
										local _object = {
											type = "foul",
										}
										for _k, _v in eventBase(tick, p, p.pos) do
											_object[_k] = _v
										end
										table.insert(events, _object)
										local _ = playAdvantageTicks
										local _1 = nil
									end
									break
								end
							end
						end
					end
					rt.timer -= 1
					if rt.timer <= 0 then
						local missed = not rt.hitDone
						rt.mode = "recovering"
						rt.timer = if missed then math.max(1, math.round(cfgRequireNumber(stCfg, "miss_recovery_ticks", "tackle_physics.standing_tackle"))) else 1
						p.recovering = missed
						if missed then
							local _condition_6 = cfgNumber(stCfg.miss_speed_mult)
							if _condition_6 == nil then
								_condition_6 = 0.5
							end
							local mult = _condition_6
							p.vel = scale(p.vel, mult)
						end
					end
				elseif rt.mode == "recovering" then
					p.recovering = true
					p.animState = "idle"
					rt.timer -= 1
					if rt.timer <= 0 then
						rt.mode = "idle"
						p.recovering = false
						rt.cooldown = math.max(rt.cooldown, 0)
					end
				elseif rt.mode == "sliding" then
					p.sliding = true
					p.animState = "tackle_slide"
					local _condition_6 = cfgNumber(slCfg.base_decel_mps2)
					if _condition_6 == nil then
						_condition_6 = 11.5
					end
					local decel = _condition_6
					local _condition_7 = cfgNumber(slCfg.stop_speed_threshold_mps)
					if _condition_7 == nil then
						_condition_7 = 1.8
					end
					local stopTh = _condition_7
					rt.slideSpeed = math.max(0, rt.slideSpeed - decel * dt)
					local move = scale(rt.slideDir, rt.slideSpeed)
					p.vel = move
					p.pos = add(p.pos, scale(move, dt))
					local _condition_8 = cfgNumber(slCfg.body_radius_m)
					if _condition_8 == nil then
						_condition_8 = 0.38
					end
					local bodyR = _condition_8
					-- Капсула подката: отрезок [pos, pos + dir * length], радиус foot/body, высота capsule_height.
					if not rt.hitDone then
						local stat = statT(p, "sliding_tackle")
						local _condition_9 = cfgNumber(slCfg.capsule_base_length_m)
						if _condition_9 == nil then
							_condition_9 = 1.35
						end
						local _condition_10 = cfgNumber(slCfg.capsule_stat_length_bonus_m)
						if _condition_10 == nil then
							_condition_10 = 0.35
						end
						local capLen = _condition_9 + _condition_10 * stat
						local _condition_11 = cfgNumber(slCfg.capsule_height_m)
						if _condition_11 == nil then
							_condition_11 = 0.45
						end
						local capH = _condition_11
						local _condition_12 = cfgNumber(slCfg.foot_radius_m)
						if _condition_12 == nil then
							_condition_12 = 0.32
						end
						local footR = _condition_12
						local rel = sub(ball.pos, p.pos)
						local proj = clamp(rel.x * rt.slideDir.x + rel.z * rt.slideDir.z, 0, capLen)
						local closest = {
							x = p.pos.x + rt.slideDir.x * proj,
							y = p.pos.y,
							z = p.pos.z + rt.slideDir.z * proj,
						}
						local dH = horizDist(closest, ball.pos)
						local reach = math.max(footR, bodyR) + ballR
						if dH <= reach and ball.pos.y <= capH + ballR and ball.ownerId ~= p.id then
							rt.hitDone = true
							rt.ballFirst = true
							local _condition_13 = cfgNumber(slCfg.clear_base_speed_mps)
							if _condition_13 == nil then
								_condition_13 = 9.0
							end
							local _condition_14 = cfgNumber(slCfg.clear_stat_speed_bonus_mps)
							if _condition_14 == nil then
								_condition_14 = 4.0
							end
							local clear = _condition_13 + _condition_14 * stat
							local _condition_15 = cfgNumber(slCfg.clear_lateral_bias)
							if _condition_15 == nil then
								_condition_15 = 0.35
							end
							local bias = _condition_15
							local latSide = rel.x * rt.slideDir.z - rel.z * rt.slideDir.x
							local latSign = if latSide >= 0 then 1 else -1
							local lateral = {
								x = rt.slideDir.z * latSign,
								y = 0,
								z = -rt.slideDir.x * latSign,
							}
							local outDir = horizNormalize({
								x = rt.slideDir.x + lateral.x * bias,
								y = 0,
								z = rt.slideDir.z + lateral.z * bias,
							})
							local prevOwner = ball.ownerId
							ball.ownerId = nil
							ball.state = "free"
							ball.lastTouchTeamId = p.teamId
							ball.vel = {
								x = outDir.x * clear,
								y = 0,
								z = outDir.z * clear,
							}
							local _fn = math
							local _condition_16 = ball.rehitLockTicks
							if _condition_16 == nil then
								_condition_16 = 0
							end
							ball.rehitLockTicks = _fn.max(_condition_16, math.round(cfgRequireNumber(slCfg, "rehit_cooldown_ticks", "tackle_physics.sliding_tackle")))
							if prevOwner ~= nil then
								do
									local k = 0
									local _shouldIncrement_1 = false
									while true do
										if _shouldIncrement_1 then
											k += 1
										else
											_shouldIncrement_1 = true
										end
										if not (k < #players) then
											break
										end
										if players[k + 1].id == prevOwner then
											players[k + 1].hasBall = false
										end
									end
								end
							end
							applyContest(p)
							local _object = {
								type = "tackle",
							}
							for _k, _v in eventBase(tick, p, ball.pos) do
								_object[_k] = _v
							end
							_object.data = {
								tacklerId = p.id,
								clean = true,
							}
							table.insert(events, _object)
							local _object_1 = {
								type = "tackle_hit",
							}
							for _k, _v in eventBase(tick, p, ball.pos) do
								_object_1[_k] = _v
							end
							_object_1.data = {
								tacklerId = p.id,
								clean = true,
							}
							table.insert(events, _object_1)
						end
					end
					-- Контакт с соперником: фол, если подкат сзади (cos > threshold) и мяч не коснулся первым.
					if foulsEnabled and not rt.foulEmitted then
						do
							local k = 0
							local _shouldIncrement_1 = false
							while true do
								if _shouldIncrement_1 then
									k += 1
								else
									_shouldIncrement_1 = true
								end
								if not (k < #players) then
									break
								end
								local opp = players[k + 1]
								if opp.teamId == p.teamId then
									continue
								end
								local d = horizDist(p.pos, opp.pos)
								local contactDist = bodyR + colR + POSITION_EPS
								if d <= contactDist then
									local toOpp = horizNormalize(sub(opp.pos, p.pos))
									local oppFacing = facingOf(opp.yaw)
									local rearCos = oppFacing.x * toOpp.x + oppFacing.z * toOpp.z
									if rearCos >= slideRearCos then
										local fr = resolveTackleFoul({
											ballFirstTouched = rt.ballFirst,
											highFootContact = false,
										})
										if fr.foul then
											rt.foulEmitted = true
											local _object = {
												type = "foul",
											}
											for _k, _v in eventBase(tick, p, p.pos) do
												_object[_k] = _v
											end
											table.insert(events, _object)
										end
									elseif not rt.ballFirst then
										if rt.contactTick < 0 then
											rt.contactTick = tick
										end
										if tick - rt.contactTick >= ballFirstGrace then
											local fr = resolveTackleFoul({
												ballFirstTouched = false,
												highFootContact = false,
											})
											if fr.foul then
												rt.foulEmitted = true
												local _object = {
													type = "foul",
												}
												for _k, _v in eventBase(tick, p, p.pos) do
													_object[_k] = _v
												end
												table.insert(events, _object)
											end
										end
									end
									break
								end
							end
						end
					end
					rt.timer -= 1
					if rt.timer <= 0 or rt.slideSpeed <= stopTh then
						local recovery = math.max(1, math.round(cfgRequireNumber(slCfg, "recovery_ticks", "tackle_physics.sliding_tackle")))
						rt.mode = "slide_recovering"
						rt.timer = recovery
						rt.cooldown = math.max(rt.cooldown, recovery)
						p.sliding = false
						p.recovering = true
						p.animState = "knockdown"
						p.vel = zero()
					end
				elseif rt.mode == "slide_recovering" then
					p.recovering = true
					p.sliding = false
					p.vel = scale(p.vel, 0)
					p.animState = "knockdown"
					rt.timer -= 1
					if rt.timer <= 0 then
						rt.mode = "idle"
						p.recovering = false
						p.animState = "idle"
					end
				elseif rt.mode == "shoulder" then
					-- Толчок плечом: F=350 Н, длительность ≤ 0.25 с; импульс J=F*dt накапливается на цели.
					p.animState = "shield"
					local target = nil
					if rt.chargeTargetId ~= nil then
						do
							local k = 0
							local _shouldIncrement_1 = false
							while true do
								if _shouldIncrement_1 then
									k += 1
								else
									_shouldIncrement_1 = true
								end
								if not (k < #players) then
									break
								end
								if players[k + 1].id == rt.chargeTargetId then
									target = players[k + 1]
									break
								end
							end
						end
					end
					if target == nil then
						local bestD = math.huge
						local triggerDist = cylinderR * 2
						do
							local k = 0
							local _shouldIncrement_1 = false
							while true do
								if _shouldIncrement_1 then
									k += 1
								else
									_shouldIncrement_1 = true
								end
								if not (k < #players) then
									break
								end
								local opp = players[k + 1]
								if opp.teamId == p.teamId then
									continue
								end
								local d = horizDist(p.pos, opp.pos)
								if d <= triggerDist and d < bestD then
									bestD = d
									target = opp
								end
							end
						end
						if target ~= nil then
							rt.chargeTargetId = target.id
							local _object = {
								type = "tackle_hit",
							}
							for _k, _v in eventBase(tick, p, target.pos) do
								_object[_k] = _v
							end
							_object.data = {
								tacklerId = p.id,
								clean = true,
							}
							table.insert(events, _object)
						end
					end
					if target ~= nil then
						local dir = horizNormalize(sub(target.pos, p.pos))
						local useDir = if dir.x == 0 and dir.z == 0 then facingOf(p.yaw) else dir
						local impulse = SHOULDER_FORCE_N * dt
						local m = math.max(1, massOf(target))
						local dv = impulse / m
						target.vel = {
							x = target.vel.x + useDir.x * dv,
							y = target.vel.y,
							z = target.vel.z + useDir.z * dv,
						}
						local thr = cfgObject(colCfg.stability_thresholds) or {}
						local _condition_6 = cfgNumber(thr.base_impulse_ns)
						if _condition_6 == nil then
							_condition_6 = 180
						end
						local baseImp = _condition_6
						local totalImp = impulse * rt.chargeTicks
						local _condition_7 = cfgNumber(thr.knockdown_ratio_min)
						if _condition_7 == nil then
							_condition_7 = 1.15
						end
						if totalImp >= baseImp * _condition_7 then
							target.knockedDown = true
							target.animState = "knockdown"
						else
							local _condition_8 = cfgNumber(thr.stumble_ratio_min)
							if _condition_8 == nil then
								_condition_8 = 0.65
							end
							if totalImp >= baseImp * _condition_8 then
								target.stunned = true
								target.animState = "stumble"
							end
						end
					end
					rt.chargeTicks -= 1
					if rt.chargeTicks <= 0 then
						rt.mode = "idle"
						rt.chargeTargetId = nil
						p.animState = "idle"
					end
				elseif rt.mode == "contain" or rt.mode == "jockey" then
					-- Содержание/джокинг: удержание позиции, разворот к мячу, замедление.
					local toBall = horizNormalize(sub(ball.pos, p.pos))
					if toBall.x ~= 0 or toBall.z ~= 0 then
						p.yaw = math.atan2(toBall.x, toBall.z)
					end
					p.animState = if rt.mode == "jockey" then "jog" else "walk"
					rt.timer -= 1
					if rt.timer <= 0 then
						rt.mode = "idle"
					end
				end
				if rt.mode == "idle" then
					if p.knockedDown then
						p.animState = "knockdown"
					elseif p.stunned then
						p.animState = "stumble"
					end
				end
				modes[p.id] = rt.mode
			end
		end
		-- 4) Мяч в руках/дриблинге следует за владельцем (позиция обновляется в MatchSim; здесь только флаги).
		return {
			players = players,
			ball = ball,
			events = events,
			modes = modes,
		}
	end
end
function surfaceOf(cfg)
	local raw = playerRaw(cfg).surface
	return if type(raw) == "string" and #raw > 0 then raw else "grass_dry"
end
--* Автономные функции-обёртки (для unit-тестов и внешних вызовов). 
local function stepDefense(cfg, players, ball, cmds, ruleSet, opts)
	return DefenseSystem.new(cfg):step(players, ball, cmds, ruleSet, opts)
end
local Defense = {
	DefenseSystem = DefenseSystem,
	stepDefense = stepDefense,
}
return {
	stepDefense = stepDefense,
	SHOULDER_FORCE_N = SHOULDER_FORCE_N,
	SHOULDER_MAX_DURATION_S = SHOULDER_MAX_DURATION_S,
	DefenseSystem = DefenseSystem,
	Defense = Defense,
}
