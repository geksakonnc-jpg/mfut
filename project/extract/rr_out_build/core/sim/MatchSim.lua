-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local objectKeys = _luau.objectKeys
local isArray = _luau.isArray
local arraySlice = _luau.arraySlice
local sortBy = _luau.sortBy
local strCharCodeAt = _luau.strCharCodeAt
local strIndexOf = _luau.strIndexOf
local imul32 = _luau.imul32
local intToHex = _luau.intToHex
local LUA_NIL = _luau.LUA_NIL
-- core/sim/MatchSim.ts — M08/M09: полный матчевый тик (60 Гц, чистый детерминированный TS strict).
-- Порядок тика: фаза/ввод → ActionResolver (stepInput) → Locomotion → AttackSystem → DefenseSystem →
--   дриблинг/stepBall → подбор мяча → гол/аут/таймер половины → MatchState + MatchSnapshot + MatchEvent[].
-- Инварианты ядра: без движков/DOM/IO, без BigInt/Set/Map/RegExp/Date.now/math.random/performance.now.
-- Все числа — из config/*.json (через cfg) и CachedPlayerPhysics; RNG — только Pcg32Rng/Pcg32State.
local CONTRACT_VERSION = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "contracts").CONTRACT_VERSION
local _ConfigLoader = TS.import(script, game:GetService("ReplicatedStorage"), "core", "config", "ConfigLoader")
local resolveFormat = _ConfigLoader.resolveFormat
local secToTicks = _ConfigLoader.secToTicks
local weatherBootsGrip = _ConfigLoader.weatherBootsGrip
local _configAccess = TS.import(script, game:GetService("ReplicatedStorage"), "core", "config", "configAccess")
local cfgNumber = _configAccess.cfgNumber
local cfgObject = _configAccess.cfgObject
local Pcg32Rng = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "rng").Pcg32Rng
local _vec3 = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "vec3")
local len = _vec3.len
local zero = _vec3.zero
local clamp = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "mathx").clamp
local stepBall = TS.import(script, game:GetService("ReplicatedStorage"), "core", "physics", "stepBall").stepBall
local _Locomotion = TS.import(script, game:GetService("ReplicatedStorage"), "core", "sim", "Locomotion")
local createPlayerState = _Locomotion.createPlayerState
local stepPlayer = _Locomotion.stepPlayer
local AttackSystem = TS.import(script, game:GetService("ReplicatedStorage"), "core", "sim", "AttackSystem").AttackSystem
local DefenseSystem = TS.import(script, game:GetService("ReplicatedStorage"), "core", "sim", "DefenseSystem").DefenseSystem
local ActionResolver = TS.import(script, game:GetService("ReplicatedStorage"), "core", "input", "ActionResolver").ActionResolver
local bakePlayerProfile = TS.import(script, game:GetService("ReplicatedStorage"), "stats", "StatResolver").bakePlayerProfile
local _MatchClock = TS.import(script, game:GetService("ReplicatedStorage"), "core", "match", "MatchClock")
local addedTicksForEvent = _MatchClock.addedTicksForEvent
local readAddedTimeConfig = _MatchClock.readAddedTimeConfig
local shouldEndHalf = _MatchClock.shouldEndHalf
local stepPlayAdvantage = TS.import(script, game:GetService("ReplicatedStorage"), "core", "sim", "PlayAdvantage").stepPlayAdvantage
local _EventSystem = TS.import(script, game:GetService("ReplicatedStorage"), "core", "events", "EventSystem")
local createModifierPipeline = _EventSystem.createModifierPipeline
local createMutationScheduler = _EventSystem.createMutationScheduler
local _AiSystem = TS.import(script, game:GetService("ReplicatedStorage"), "core", "ai", "AiSystem")
local botTick = _AiSystem.botTick
local lossLineZone = _AiSystem.lossLineZone
-- ─────────────────────────────── Типы состояния матча ───────────────────────────────
--* T1-fix: предел непрерывного удержания — 300 тиков (5 с при 60 Гц), форс-релиз. 
local BALL_HOLD_LIMIT_TICKS = 300
--* R3.1: типы единого механизма рестартов; "none" — активного рестарта нет (игра идёт). 
local function rawRecord(v)
	local _v = v
	return if type(_v) == "table" then v else {}
end
local function cloneVec(v)
	return {
		x = v.x,
		y = v.y,
		z = v.z,
	}
end
local function clampFinite(v, fallback)
	return if math.isfinite(v) then v else fallback
end
local function clampPlayerPos(p, halfX, halfZ, margin)
	local mx = math.max(0, halfX - margin)
	local mz = math.max(0, halfZ - margin)
	p.pos = {
		x = clamp(clampFinite(p.pos.x, 0), -mx, mx),
		y = clampFinite(p.pos.y, 0),
		z = clamp(clampFinite(p.pos.z, 0), -mz, mz),
	}
	p.vel = {
		x = clampFinite(p.vel.x, 0),
		y = 0,
		z = clampFinite(p.vel.z, 0),
	}
	p.yaw = clampFinite(p.yaw, 0)
end
local function resolveMatchConfig(cfg, opts)
	local _result = opts
	if _result ~= nil then
		_result = _result.formatId
	end
	local _condition = _result
	if _condition == nil then
		_condition = "3v3"
	end
	local formatId = _condition
	local rf = resolveFormat(cfg, formatId)
	if rf == nil then
		error("unknown formatId: " .. formatId)
	end
	local matchRaw = rawRecord(cfg.match)
	local _condition_1 = cfgNumber(matchRaw.half_time_s)
	if _condition_1 == nil then
		_condition_1 = 180
	end
	local halfTimeS = _condition_1
	local _result_1 = opts
	if _result_1 ~= nil then
		_result_1 = _result_1.halfTimeTicks
	end
	local halfTimeTicks = if _result_1 ~= nil then math.max(1, math.round(opts.halfTimeTicks)) else secToTicks(halfTimeS, cfg.physics.fixed_dt)
	local _result_2 = opts
	if _result_2 ~= nil then
		_result_2 = _result_2.halfTimeBreakTicks
	end
	local halfTimeBreakTicks = if _result_2 ~= nil then math.max(1, math.round(opts.halfTimeBreakTicks)) else 1
	local playerRaw = rawRecord(cfg.player)
	local _result_3 = opts
	if _result_3 ~= nil then
		_result_3 = _result_3.surfaceId
	end
	local _condition_2 = _result_3
	if _condition_2 == nil then
		local _arg0 = playerRaw.surface
		_condition_2 = (if type(_arg0) == "string" then (playerRaw.surface) else "grass_dry")
	end
	local surfaceId = _condition_2
	local boundsRaw = cfgObject(matchRaw.field_bounds_guard) or {}
	local _condition_3 = cfgNumber(boundsRaw.clamp_margin_m)
	if _condition_3 == nil then
		_condition_3 = 0.05
	end
	local clampMargin = _condition_3
	local collider = cfgObject(playerRaw.collider) or {}
	local _condition_4 = cfgNumber(collider.r)
	if _condition_4 == nil then
		_condition_4 = 0.32
	end
	local colR = _condition_4
	local ballR = cfg.physics.ball.R
	local _condition_5 = cfgNumber(collider.duel_trigger_r)
	if _condition_5 == nil then
		_condition_5 = 0.35
	end
	local duelTrigger = _condition_5
	local pickupRadius = colR + ballR + duelTrigger
	local cdRaw = cfgObject(playerRaw.cooldowns_ticks) or {}
	local _fn = math
	local _fn_1 = math
	local _condition_6 = cfgNumber(cdRaw.kick)
	if _condition_6 == nil then
		_condition_6 = 15
	end
	local cooldownKick = _fn.max(0, _fn_1.round(_condition_6))
	local _fn_2 = math
	local _fn_3 = math
	local _condition_7 = cfgNumber(cdRaw.pass)
	if _condition_7 == nil then
		_condition_7 = 12
	end
	local cooldownPass = _fn_2.max(0, _fn_3.round(_condition_7))
	-- R3.2: блок match.restart → числа формата (dist_m/type по outfield_players).
	local restartRaw = cfgObject(matchRaw.restart) or {}
	local restartDistRaw = cfgObject(restartRaw.dist_m) or {}
	local restartTypeRaw = cfgObject(restartRaw.type) or {}
	local restartOkey = "" .. tostring(rf.format.outfield_players)
	local _condition_8 = cfgNumber(restartDistRaw[restartOkey])
	if _condition_8 == nil then
		_condition_8 = (if rf.format.outfield_players <= 3 then 3 elseif rf.format.outfield_players <= 5 then 4.5 else 9.15)
	end
	local restartDistM = _condition_8
	-- R3.3: стенка свободного (K6):3 м UEFS /5 м FIFA /9.15 м IFAB.
	local restartWallRaw = cfgObject(restartRaw.wall_dist_m) or {}
	local _condition_9 = cfgNumber(restartWallRaw[restartOkey])
	if _condition_9 == nil then
		_condition_9 = (if rf.format.outfield_players <= 3 then 3 elseif rf.format.outfield_players <= 5 then 5 else 9.15)
	end
	local wallDistM = _condition_9
	local _arg0 = restartTypeRaw[restartOkey]
	local restartGoalLineType = if type(_arg0) == "string" then (restartTypeRaw[restartOkey]) else "corner_or_goal_kick"
	local _arg0_1 = restartRaw.kickoff_team
	local restartKickoffTeam = if type(_arg0_1) == "string" then (restartRaw.kickoff_team) else "conceding"
	local goal = rf.goal
	return {
		format = rf,
		formatId = formatId,
		halfTimeTicks = halfTimeTicks,
		halfTimeBreakTicks = halfTimeBreakTicks,
		surfaceId = surfaceId,
		ruleSet = rf.ruleSet,
		goalHalfWidth = goal.half_width,
		goalHeight = goal.height,
		goalLineX = goal.line_x,
		halfX = rf.field.half_x,
		halfZ = rf.field.half_z,
		clampMargin = clampMargin,
		pickupRadius = pickupRadius,
		ballRadius = ballR,
		cooldownKick = cooldownKick,
		cooldownPass = cooldownPass,
		attackDir = { 1, -1 },
		restartDistM = restartDistM,
		wallDistM = wallDistM,
		restartGoalLineType = restartGoalLineType,
		restartKickoffTeam = restartKickoffTeam,
	}
end
local function defaultStats(cfg)
	local playerRaw = rawRecord(cfg.player)
	local statsRaw = cfgObject(playerRaw.stats) or {}
	local def = cfgObject(statsRaw.default) or {}
	local out = {}
	local keys = objectKeys(def)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #keys) then
				break
			end
			local k = keys[i + 1]
			local v = cfgNumber(def[k])
			if v ~= nil then
				out[k] = v
			end
		end
	end
	return out
end
--[[
	*
	 * M09 #15 (RULES_AUDIT, решение владельца 21.12 «смена сторон — ДА»): attackDir
	 * зеркально во 2-м тайме. Конфиг rc пересоздаётся на каждом вызове resolveMatchConfig,
	 * поэтому flip живёт производным от state.half — rc не мутирует (детерминизм/replay).
	 
]]
local function withHalfAttackDir(rc, half)
	if half ~= 2 then
		return rc
	end
	local flipped = { rc.attackDir[2], rc.attackDir[1] }
	local _object = table.clone(rc)
	setmetatable(_object, nil)
	_object.attackDir = flipped
	return _object
end
local allVZero
local function formationPositions(cfg, rc)
	local matchRaw = rawRecord(cfg.match)
	local aiRaw = cfgObject(matchRaw.ai) or {}
	local format = rc.format.format
	local total = math.max(1, math.round(format.total_per_team))
	local scaleX = rc.halfX / 30
	local scaleZ = rc.halfZ / 20
	local result = {}
	-- M09 #15: зеркальное переформирование при смене сторон (mirror от attackDir).
	local mirror = if rc.attackDir[1] >= 0 then 1 else -1
	do
		local team = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				team += 1
			else
				_shouldIncrement = true
			end
			if not (team < 2) then
				break
			end
			local anchors = if team == 0 then aiRaw.anchors_team_0 else aiRaw.anchors_team_1
			local usedAnchors = false
			if isArray(anchors) and #anchors >= total then
				local sorted = arraySlice(anchors)
				sortBy(sorted, function(a, b)
					local _condition = cfgNumber(rawRecord(a).slot)
					if _condition == nil then
						_condition = 0
					end
					local sa = _condition
					local _condition_1 = cfgNumber(rawRecord(b).slot)
					if _condition_1 == nil then
						_condition_1 = 0
					end
					local sb = _condition_1
					return sa - sb
				end)
				do
					local i = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							i += 1
						else
							_shouldIncrement_1 = true
						end
						if not (i < total) then
							break
						end
						local a = rawRecord(sorted[i + 1])
						local roleRaw = a.role
						local role = if roleRaw == "GK" or roleRaw == "DEF" or roleRaw == "MID" or roleRaw == "FWD" then roleRaw else "MID"
						local _condition = cfgNumber(a.x)
						if _condition == nil then
							_condition = 0
						end
						local ax = mirror * _condition * scaleX
						local _condition_1 = cfgNumber(a.z)
						if _condition_1 == nil then
							_condition_1 = 0
						end
						local az = _condition_1 * scaleZ
						local _arg0 = {
							role = role,
							x = ax,
							z = az,
						}
						table.insert(result, _arg0)
					end
				end
				usedAnchors = true
			end
			if not usedAnchors then
				local fu = if isArray(format.formation_uv) then arraySlice(format.formation_uv) else {}
				sortBy(fu, function(a, b)
					return a.slot - b.slot
				end)
				do
					local i = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							i += 1
						else
							_shouldIncrement_1 = true
						end
						if not (i < total) then
							break
						end
						local s = if #fu > 0 then fu[math.min(i, #fu - 1) + 1] else {
							slot = i,
							role = if i == 0 then "GK" else "MID",
							u = 0.05 + 0.25 * i,
							v = 0,
						}
						local role = if s.role == "GK" or s.role == "DEF" or s.role == "MID" or s.role == "FWD" then s.role else "MID"
						local u = clamp(s.u, 0, 1)
						local x
						if team == 0 then
							x = -rc.halfX + u * rc.halfX
						else
							x = rc.halfX - u * rc.halfX
						end
						x = mirror * x
						-- Небольшой разброс по Z для не-GK слотов, чтобы боты не стояли в одной точке.
						local z = if role == "GK" then 0 else ((if i % 2 == 0 then -1 else 1) * math.min(rc.halfZ * 0.35, 3 + i * 1.5)) * (if allVZero(fu) then 1 else clamp(s.v, -1, 1))
						local _arg0 = {
							role = role,
							x = x,
							z = z,
						}
						table.insert(result, _arg0)
					end
				end
			end
		end
	end
	return result
end
function allVZero(fu)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #fu) then
				break
			end
			if math.abs(fu[i + 1].v) > 1e-9 then
				return false
			end
		end
	end
	return true
end
local function clonePlayer(p)
	local stats = {}
	local keys = objectKeys(p.stats)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #keys) then
				break
			end
			stats[keys[i + 1]] = p.stats[keys[i + 1]]
		end
	end
	local _object = table.clone(p)
	setmetatable(_object, nil)
	_object.pos = cloneVec(p.pos)
	_object.vel = cloneVec(p.vel)
	_object.stats = stats
	_object.profile = p.profile
	return _object
end
local function cloneBall(b)
	local _object = {
		pos = cloneVec(b.pos),
		vel = cloneVec(b.vel),
		spin = cloneVec(b.spin),
		state = b.state,
		ownerId = b.ownerId,
		lastTouchTeamId = b.lastTouchTeamId,
		passTargetId = b.passTargetId,
	}
	local _left = "rehitLockTicks"
	local _condition = b.rehitLockTicks
	if _condition == nil then
		_condition = 0
	end
	_object[_left] = _condition
	_object.sleeping = b.sleeping == true
	local _left_1 = "sleepTicks"
	local _condition_1 = b.sleepTicks
	if _condition_1 == nil then
		_condition_1 = 0
	end
	_object[_left_1] = _condition_1
	local _left_2 = "holdTicks"
	local _condition_2 = b.holdTicks
	if _condition_2 == nil then
		_condition_2 = 0
	end
	_object[_left_2] = _condition_2
	return _object
end
local function cloneRng(r)
	return {
		hi = r.hi,
		lo = r.lo,
		incHi = r.incHi,
		incLo = r.incLo,
	}
end
local function cloneState(s)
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
			if not (i < #s.players) then
				break
			end
			local _arg0 = clonePlayer(s.players[i + 1])
			table.insert(players, _arg0)
		end
	end
	local _object = table.clone(s)
	setmetatable(_object, nil)
	local _left = "clock"
	local _object_1 = table.clone(s.clock)
	setmetatable(_object_1, nil)
	_object[_left] = _object_1
	_object.score = { s.score[1], s.score[2] }
	_object.players = players
	_object.ball = cloneBall(s.ball)
	local _left_1 = "restart"
	local _object_2 = table.clone(s.restart)
	setmetatable(_object_2, nil)
	_object_2.pos = cloneVec(s.restart.pos)
	_object[_left_1] = _object_2
	_object.rng = cloneRng(s.rng)
	local _left_2 = "teamContext"
	local _object_3 = table.clone(s.teamContext[1])
	setmetatable(_object_3, nil)
	local _object_4 = table.clone(s.teamContext[2])
	setmetatable(_object_4, nil)
	_object[_left_2] = { _object_3, _object_4 }
	local _left_3 = "cameraHint"
	local _object_5 = {}
	local _left_4 = "focusWeight"
	local _object_6 = table.clone(s.cameraHint.focusWeight)
	setmetatable(_object_6, nil)
	_object_5[_left_4] = _object_6
	_object_5.fovKickDeg = s.cameraHint.fovKickDeg
	_object[_left_3] = _object_5
	_object.mutations = arraySlice(s.mutations)
	_object.lostTick = if s.lostTick ~= nil then { s.lostTick[1], s.lostTick[2] } else { -1, -1 }
	_object.transitionPassCount = if s.transitionPassCount ~= nil then { s.transitionPassCount[1], s.transitionPassCount[2] } else { 0, 0 }
	_object.pressTriggerTick = if s.pressTriggerTick ~= nil then { s.pressTriggerTick[1], s.pressTriggerTick[2] } else { -1, -1 }
	_object.pressTriggerKind = if s.pressTriggerKind ~= nil then { s.pressTriggerKind[1], s.pressTriggerKind[2] } else { 0, 0 }
	return _object
end
local function findPlayerById(players, id)
	if id == nil then
		return nil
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
			if players[i + 1].id == id then
				return players[i + 1]
			end
		end
	end
	return nil
end
local function dist2D(a, b)
	local dx = a.x - b.x
	local dz = a.z - b.z
	return math.sqrt(dx * dx + dz * dz)
end
local function facingOf(yaw)
	return {
		x = math.sin(yaw),
		y = 0,
		z = math.cos(yaw),
	}
end
local function eventPos(p)
	return {
		x = p.x,
		y = p.y,
		z = p.z,
	}
end
local function matchRulesBool(rules, key, fallback)
	local v = rules[key]
	return if type(v) == "boolean" then v else fallback
end
-- ─────────────────────────────── Создание матча ───────────────────────────────
local function createMatchState(cfg, opts)
	local rc = resolveMatchConfig(cfg, opts)
	local dt = cfg.physics.fixed_dt
	local stats = defaultStats(cfg)
	local positions = formationPositions(cfg, rc)
	local _object = {}
	local _left = "stadium"
	local _result = opts
	if _result ~= nil then
		_result = _result.stadium
	end
	local _condition = _result
	if _condition == nil then
		_condition = "mvp_60x40_classic"
	end
	_object[_left] = _condition
	local _left_1 = "weather"
	local _result_1 = opts
	if _result_1 ~= nil then
		_result_1 = _result_1.weather
	end
	local _condition_1 = _result_1
	if _condition_1 == nil then
		_condition_1 = "clear"
	end
	_object[_left_1] = _condition_1
	local env = _object
	local _result_2 = opts
	if _result_2 ~= nil then
		_result_2 = _result_2.controlPreset
	end
	local _condition_2 = _result_2
	if _condition_2 == nil then
		_condition_2 = "standard"
	end
	local controlPreset = _condition_2
	local _result_3 = opts
	if _result_3 ~= nil then
		_result_3 = _result_3.tempo
	end
	local _condition_3 = _result_3
	if _condition_3 == nil then
		_condition_3 = "normal"
	end
	local tempo = _condition_3
	local total = math.max(1, math.round(rc.format.format.total_per_team))
	local players = {}
	do
		local team = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				team += 1
			else
				_shouldIncrement = true
			end
			if not (team < 2) then
				break
			end
			do
				local slot = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						slot += 1
					else
						_shouldIncrement_1 = true
					end
					if not (slot < total) then
						break
					end
					local fp = positions[team * total + slot + 1] or {
						role = "MID",
						x = 0,
						z = 0,
					}
					local id = if team == 0 then slot + 1 else 101 + slot
					local spec = {
						id = id,
						role = fp.role,
						stats = stats,
						preferredFoot = "right",
						weakFoot = 3,
						traits = {},
						preferredRoles = {},
					}
					local profile = bakePlayerProfile(cfg, spec, controlPreset, tempo, env, {})
					local base = createPlayerState({
						x = fp.x,
						y = 0,
						z = fp.z,
					}, if team == 0 then math.pi / 2 else -math.pi / 2, profile)
					local _object_1 = table.clone(base)
					setmetatable(_object_1, nil)
					_object_1.id = id
					_object_1.teamId = team
					_object_1.role = fp.role
					_object_1.activeFoot = "right"
					_object_1.weakFoot = 3
					_object_1.stats = stats
					_object_1.kickCooldownTicks = 0
					_object_1.passCooldownTicks = 0
					_object_1.slideTicks = 0
					_object_1.gkDive = false
					_object_1.teleportSeq = 1
					_object_1.pos = {
						x = fp.x,
						y = 0,
						z = fp.z,
					}
					local mp = _object_1
					table.insert(players, mp)
				end
			end
		end
	end
	local _result_4 = opts
	if _result_4 ~= nil then
		_result_4 = _result_4.seed
	end
	local _condition_4 = _result_4
	if _condition_4 == nil then
		_condition_4 = 1
	end
	local rngSeed = _condition_4
	-- R2: начальный кикофф — seed_alternating (пара сида); scoringTeamAtKickoff — явный override.
	local _result_5 = opts
	if _result_5 ~= nil then
		_result_5 = _result_5.scoringTeamAtKickoff
	end
	local initialKickoffTeam = if _result_5 ~= nil then opts.scoringTeamAtKickoff else (rngSeed % 2)
	local rng = Pcg32Rng.new(rngSeed)
	local rngState = rng.state:snapshot()
	local ball = {
		pos = {
			x = 0,
			y = rc.ballRadius,
			z = 0,
		},
		vel = zero(),
		spin = zero(),
		state = "free",
		ownerId = nil,
		lastTouchTeamId = nil,
		passTargetId = nil,
		rehitLockTicks = 0,
		sleeping = false,
		sleepTicks = 0,
	}
	local teamContext = { {
		teamId = 0,
		controlPreset = controlPreset,
		formation = rc.formatId,
	}, {
		teamId = 1,
		controlPreset = controlPreset,
		formation = rc.formatId,
	} }
	local cameraHint = {
		focusWeight = {
			ball = 0.6,
			velocity = 0.25,
			openPartner = 0.15,
		},
		fovKickDeg = 0,
	}
	local _ = dt
	local _1 = nil
	local _object_1 = {
		tick = 0,
		phase = "kickoff",
		half = 1,
		halfElapsedTicks = 0,
		halfTimeTicks = rc.halfTimeTicks,
		addedTimeTicks = 0,
		phaseTicks = 1,
		deadTicks = 0,
		clock = {
			elapsedTicks = 0,
			inPlayTicks = 0,
			halfTimeTicks = 0,
		},
		score = { 0, 0 },
		players = players,
		ball = ball,
		rng = rngState,
		epoch = 1,
		teleportSeq = 1,
		teleported = true,
		cfgHash = cfg.manifest.cfg_hash,
		formatId = rc.formatId,
	}
	local _left_2 = "activeTactic"
	local _result_6 = opts
	if _result_6 ~= nil then
		_result_6 = _result_6.tactic
	end
	local _condition_5 = _result_6
	if _condition_5 == nil then
		_condition_5 = "balanced"
	end
	_object_1[_left_2] = _condition_5
	_object_1.teamContext = teamContext
	_object_1.cameraHint = cameraHint
	_object_1.lastTouchPlayerId = nil
	_object_1.initialKickoffTeam = initialKickoffTeam
	_object_1.restart = {
		kind = "kickoff",
		team = initialKickoffTeam,
		pos = {
			x = 0,
			y = rc.ballRadius,
			z = 0,
		},
		takerId = nil,
	}
	_object_1.mutations = {}
	_object_1.lostTick = { -1, -1 }
	_object_1.transitionPassCount = { 0, 0 }
	_object_1.pressTriggerTick = { -1, -1 }
	_object_1.pressTriggerKind = { 0, 0 }
	return _object_1
end
--* Публичный алиас фабрики. 
local function createMatch(cfg, opts)
	return createMatchState(cfg, opts)
end
-- ─────────────────────────────── Снимок ───────────────────────────────
local function toMatchSnapshot(state)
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
			if not (i < #state.players) then
				break
			end
			local p = state.players[i + 1]
			local snap = {
				id = p.id,
				teamId = p.teamId,
				role = p.role,
				pos = cloneVec(p.pos),
				vel = cloneVec(p.vel),
				yaw = p.yaw,
				animState = p.animState,
				animPhase = p.animPhase,
				stamina = p.stamina,
				activeFoot = p.activeFoot,
				flags = {
					hasBall = p.hasBall,
					shielding = p.shielding,
					sprinting = p.sprinting,
					sliding = p.sliding,
					recovering = p.recovering,
					stunned = p.stunned,
					knockedDown = p.knockedDown,
					gkDive = p.gkDive,
					charging = p.charging,
				},
				chargeRatio = p.chargeRatio,
				kickCooldownTicks = math.max(0, math.round(p.kickCooldownTicks)),
				slideTicks = math.max(0, math.round(p.slideTicks)),
				teleportSeq = p.teleportSeq,
			}
			table.insert(players, snap)
		end
	end
	local b = state.ball
	local _object = {
		pos = cloneVec(b.pos),
		vel = cloneVec(b.vel),
		spin = cloneVec(b.spin),
		state = b.state,
		ownerId = if b.ownerId ~= nil then b.ownerId else LUA_NIL,
		lastTouchTeamId = if b.lastTouchTeamId ~= nil then b.lastTouchTeamId else LUA_NIL,
		passTargetId = if b.passTargetId ~= nil then b.passTargetId else LUA_NIL,
	}
	local _left = "rehitLockTicks"
	local _fn = math
	local _fn_1 = math
	local _condition = b.rehitLockTicks
	if _condition == nil then
		_condition = 0
	end
	_object[_left] = _fn.max(0, _fn_1.round(_condition))
	_object.teleportSeq = state.teleportSeq
	local ball = _object
	local _object_1 = {
		contractVersion = CONTRACT_VERSION,
		cfgHash = state.cfgHash,
		tick = state.tick,
		epoch = state.epoch,
		teleportSeq = state.teleportSeq,
		teleported = state.teleported,
		phase = state.phase,
		half = state.half,
	}
	local _left_1 = "clock"
	local _object_2 = table.clone(state.clock)
	setmetatable(_object_2, nil)
	_object_1[_left_1] = _object_2
	_object_1.score = { state.score[1], state.score[2] }
	_object_1.players = players
	_object_1.ball = ball
	local _left_2 = "teamContext"
	local _object_3 = table.clone(state.teamContext[1])
	setmetatable(_object_3, nil)
	local _object_4 = table.clone(state.teamContext[2])
	setmetatable(_object_4, nil)
	_object_1[_left_2] = { _object_3, _object_4 }
	local _left_3 = "cameraHint"
	local _object_5 = {}
	local _left_4 = "focusWeight"
	local _object_6 = table.clone(state.cameraHint.focusWeight)
	setmetatable(_object_6, nil)
	_object_5[_left_4] = _object_6
	_object_5.fovKickDeg = state.cameraHint.fovKickDeg
	_object_1[_left_3] = _object_5
	_object_1.activeTactic = state.activeTactic
	for _k, _v in (if state.restart.kind ~= "none" then {
		restartKind = state.restart.kind,
		restartTeam = state.restart.team,
	} else {}) do
		_object_1[_k] = _v
	end
	return _object_1
end
--* Детерминированный хэш состояния (FNV-1a по канонической строке; без RNG/времени). 
local stateFingerprint
local function hashMatchState(state)
	local text = stateFingerprint(state)
	local h = bit32.rshift(2166136261, 0)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #text) then
				break
			end
			h = bit32.rshift((bit32.bxor(h, strCharCodeAt(text, i))), 0)
			h = bit32.rshift(imul32(h, 16777619), 0)
		end
	end
	return intToHex(h)
end
local function numKey(v)
	-- Нормализация -0 и нечисловых значений для побитового сравнения.
	if not math.isfinite(v) then
		return "NaN"
	end
	return if v == 0 then "0" else tostring(v)
end
function stateFingerprint(state)
	local parts = {}
	local _arg0 = "t" .. tostring(state.tick)
	local _arg1 = "ph" .. state.phase
	local _arg2 = "h" .. tostring(state.half)
	local _arg3 = "sc" .. tostring(state.score[1]) .. ":" .. tostring(state.score[2])
	-- ▼ Array.push ▼
	table.insert(parts, _arg0)
	table.insert(parts, _arg1)
	table.insert(parts, _arg2)
	table.insert(parts, _arg3)
	-- ▲ Array.push ▲
	local _arg0_1 = "et" .. tostring(state.clock.elapsedTicks)
	local _arg1_1 = "ip" .. tostring(state.clock.inPlayTicks)
	local _arg2_1 = "ht" .. tostring(state.clock.halfTimeTicks)
	-- ▼ Array.push ▼
	table.insert(parts, _arg0_1)
	table.insert(parts, _arg1_1)
	table.insert(parts, _arg2_1)
	-- ▲ Array.push ▲
	local _arg0_2 = "at" .. tostring(state.addedTimeTicks)
	table.insert(parts, _arg0_2)
	local _arg0_3 = "rk" .. state.restart.kind
	local _arg1_2 = "rt" .. tostring(state.restart.team)
	local _arg2_2 = "rtp" .. (if state.restart.takerId == nil then "n" else tostring(state.restart.takerId))
	local _arg3_1 = "rx" .. numKey(state.restart.pos.x)
	local _arg4 = "ry" .. numKey(state.restart.pos.y)
	local _arg5 = "rz" .. numKey(state.restart.pos.z)
	local _arg6 = "ik" .. tostring(state.initialKickoffTeam)
	-- ▼ Array.push ▼
	table.insert(parts, _arg0_3)
	table.insert(parts, _arg1_2)
	table.insert(parts, _arg2_2)
	table.insert(parts, _arg3_1)
	table.insert(parts, _arg4)
	table.insert(parts, _arg5)
	table.insert(parts, _arg6)
	-- ▲ Array.push ▲
	local _arg0_4 = "ep" .. tostring(state.epoch)
	local _arg1_3 = "ts" .. tostring(state.teleportSeq)
	local _arg2_3 = "tp" .. tostring((if state.teleported then 1 else 0))
	-- ▼ Array.push ▼
	table.insert(parts, _arg0_4)
	table.insert(parts, _arg1_3)
	table.insert(parts, _arg2_3)
	-- ▲ Array.push ▲
	local b = state.ball
	local _arg1_4 = numKey(b.pos.x)
	local _arg2_4 = numKey(b.pos.y)
	local _arg3_2 = numKey(b.pos.z)
	local _arg4_1 = numKey(b.vel.x)
	local _arg5_1 = numKey(b.vel.y)
	local _arg6_1 = numKey(b.vel.z)
	local _arg7 = numKey(b.spin.x)
	local _arg8 = numKey(b.spin.y)
	local _arg9 = numKey(b.spin.z)
	local _state = b.state
	local _arg11 = if b.ownerId == nil then "n" else tostring(b.ownerId)
	local _arg12 = if b.lastTouchTeamId == nil then "n" else tostring(b.lastTouchTeamId)
	-- ▼ Array.push ▼
	table.insert(parts, "b")
	table.insert(parts, _arg1_4)
	table.insert(parts, _arg2_4)
	table.insert(parts, _arg3_2)
	table.insert(parts, _arg4_1)
	table.insert(parts, _arg5_1)
	table.insert(parts, _arg6_1)
	table.insert(parts, _arg7)
	table.insert(parts, _arg8)
	table.insert(parts, _arg9)
	table.insert(parts, _state)
	table.insert(parts, _arg11)
	table.insert(parts, _arg12)
	-- ▲ Array.push ▲
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #state.players) then
				break
			end
			local p = state.players[i + 1]
			local _arg0_5 = "p" .. tostring(p.id)
			local _arg1_5 = numKey(p.pos.x)
			local _arg2_5 = numKey(p.pos.y)
			local _arg3_3 = numKey(p.pos.z)
			local _arg4_2 = numKey(p.vel.x)
			local _arg5_2 = numKey(p.vel.z)
			local _arg6_2 = numKey(p.yaw)
			local _arg7_1 = numKey(p.stamina)
			local _arg8_1 = numKey(p.kickCooldownTicks)
			local _arg9_1 = numKey(p.passCooldownTicks)
			local _animState = p.animState
			local _arg11_1 = tostring(if p.hasBall then 1 else 0)
			local _arg12_1 = tostring(if p.sliding then 1 else 0)
			local _arg13 = tostring(if p.knockedDown then 1 else 0)
			local _arg14 = tostring(if p.stunned then 1 else 0)
			-- ▼ Array.push ▼
			table.insert(parts, _arg0_5)
			table.insert(parts, _arg1_5)
			table.insert(parts, _arg2_5)
			table.insert(parts, _arg3_3)
			table.insert(parts, _arg4_2)
			table.insert(parts, _arg5_2)
			table.insert(parts, _arg6_2)
			table.insert(parts, _arg7_1)
			table.insert(parts, _arg8_1)
			table.insert(parts, _arg9_1)
			table.insert(parts, _animState)
			table.insert(parts, _arg11_1)
			table.insert(parts, _arg12_1)
			table.insert(parts, _arg13)
			table.insert(parts, _arg14)
			-- ▲ Array.push ▲
		end
	end
	local _arg0_5 = "r" .. tostring(state.rng.hi) .. ":" .. tostring(state.rng.lo)
	table.insert(parts, _arg0_5)
	local muts = if state.mutations ~= nil then state.mutations else {}
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #muts) then
				break
			end
			local mu = muts[i + 1]
			local _arg0_6 = "mu" .. mu.mutationId .. ":" .. tostring(mu.level) .. ":" .. (if mu.teamId == nil then "n" else tostring(mu.teamId)) .. ":" .. tostring(mu.tickStart) .. ":" .. tostring(mu.tickEnd)
			table.insert(parts, _arg0_6)
		end
	end
	-- AI-07: тики потерь (должны совпадать у реплея/эталона).
	local lt = if state.lostTick ~= nil then state.lostTick else { -1, -1 }
	local _arg0_6 = "lt" .. tostring(lt[1]) .. ":" .. tostring(lt[2])
	table.insert(parts, _arg0_6)
	local tp = if state.transitionPassCount ~= nil then state.transitionPassCount else { 0, 0 }
	local _arg0_7 = "tp" .. tostring(tp[1]) .. ":" .. tostring(tp[2])
	table.insert(parts, _arg0_7)
	local ptt = if state.pressTriggerTick ~= nil then state.pressTriggerTick else { -1, -1 }
	local ptk = if state.pressTriggerKind ~= nil then state.pressTriggerKind else { 0, 0 }
	local _arg0_8 = "pt" .. tostring(ptt[1]) .. ":" .. tostring(ptt[2]) .. ":" .. tostring(ptk[1]) .. ":" .. tostring(ptk[2])
	table.insert(parts, _arg0_8)
	return table.concat(parts, "|")
end
-- ─────────────────────────────── Боты (детерминированные) ───────────────────────────────
-- M08 (AI-03): botTick (вместе с botHash/applyAimError/makeCmd/norm2D/microOf) вынесен
-- в core/ai/AiSystem.ts; здесь — реэкспорт для обратной совместимости (Match.botTick, тесты).
-- ─────────────────────────────── MatchSim ───────────────────────────────
local sanitizeState, pickRestartTaker
local MatchSim
do
	MatchSim = setmetatable({}, {
		__tostring = function()
			return "MatchSim"
		end,
	})
	MatchSim.__index = MatchSim
	function MatchSim.new(...)
		local self = setmetatable({}, MatchSim)
		return self:constructor(...) or self
	end
	function MatchSim:constructor(cfg, opts)
		self.pa = {
			kind = "none",
		}
		self.foulCounts = { 0, 0 }
		self.foulHalf = 1
		self.cfg = cfg
		self.opts = opts
		self.defense = DefenseSystem.new(cfg)
		self.resolver = ActionResolver.new(cfg)
		self.attack = AttackSystem.new()
		self.addedTimeCfg = readAddedTimeConfig()
		local g = rawRecord(cfg.gameplay)
		local tackle = cfgObject(g.tackle_physics) or {}
		local foulRules = cfgObject(tackle.foul_rules) or {}
		local _condition = cfgNumber(foulRules.play_advantage_window_sec)
		if _condition == nil then
			_condition = 2.5
		end
		self.paWindowTicks = secToTicks(_condition, cfg.physics.fixed_dt)
		local _exp = cfg
		local _result = opts
		if _result ~= nil then
			_result = _result.weather
		end
		local _condition_1 = _result
		if _condition_1 == nil then
			_condition_1 = "clear"
		end
		self.bootsGrip = weatherBootsGrip(_exp, _condition_1)
		-- M12: chaos-мутации — расписание от match-seed + Modifier Pipeline (KB 2.16 §4).
		local mutCfg = cfg.mutations
		local _result_1 = opts
		if _result_1 ~= nil then
			_result_1 = _result_1.mutations
		end
		local mutForced = _result_1 == true
		local _condition_2 = mutForced
		if not _condition_2 then
			local _result_2 = opts
			if _result_2 ~= nil then
				_result_2 = _result_2.mutations
			end
			local _condition_3 = _result_2 ~= false
			if _condition_3 then
				_condition_3 = mutCfg ~= nil and mutCfg.enabled
			end
			_condition_2 = _condition_3
		end
		local mutOn = _condition_2
		if mutOn and mutCfg ~= nil then
			local rc0 = resolveMatchConfig(cfg, opts)
			local matchTicks = rc0.halfTimeTicks * 2
			local _result_2 = opts
			if _result_2 ~= nil then
				_result_2 = _result_2.seed
			end
			local _condition_3 = _result_2
			if _condition_3 == nil then
				_condition_3 = 1
			end
			self.mutSched = createMutationScheduler(mutCfg, _condition_3, cfg.physics.fixed_dt, matchTicks)
			self.mutPipe = createModifierPipeline(mutCfg.max_active, mutCfg.max_multiplier)
		else
			self.mutSched = nil
			self.mutPipe = nil
		end
	end
	function MatchSim:activeModifiers()
		return if self.mutPipe ~= nil then self.mutPipe:activeCount() else 0
	end
	function MatchSim:mutKey(mu)
		return mu.mutationId .. "@" .. tostring(mu.tickStart) .. "@" .. (if mu.teamId == nil then "g" else tostring(mu.teamId))
	end
	function MatchSim:syncMutPipe(state)
		local pipe = self.mutPipe
		local _defs = self.cfg.mutations
		if _defs ~= nil then
			_defs = _defs.mutations
		end
		local defs = _defs
		if pipe == nil or defs == nil then
			return nil
		end
		local tick = state.tick
		local muts = state.mutations
		-- Желаемые активные (окно содержит тик).
		local want = {}
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #muts) then
					break
				end
				local mu = muts[i + 1]
				if tick >= mu.tickStart and tick < mu.tickEnd then
					local _arg0 = self:mutKey(mu)
					table.insert(want, _arg0)
				end
			end
		end
		-- Удаление истёкших/снятых.
		local inPipe = pipe:ids()
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #inPipe) then
					break
				end
				local keep = false
				do
					local j = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							j += 1
						else
							_shouldIncrement_1 = true
						end
						if not (j < #want) then
							break
						end
						if want[j + 1] == inPipe[i + 1] then
							keep = true
							break
						end
					end
				end
				if not keep then
					pipe:remove(inPipe[i + 1])
				end
			end
		end
		-- Добавление стартовавших.
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #want) then
					break
				end
				local key = want[i + 1]
				local present = false
				do
					local j = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							j += 1
						else
							_shouldIncrement_1 = true
						end
						if not (j < #inPipe) then
							break
						end
						if inPipe[j + 1] == key then
							present = true
							break
						end
					end
				end
				if present then
					continue
				end
				local act
				do
					local j = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							j += 1
						else
							_shouldIncrement_1 = true
						end
						if not (j < #muts) then
							break
						end
						if self:mutKey(muts[j + 1]) == key then
							act = muts[j + 1]
							break
						end
					end
				end
				if act == nil then
					continue
				end
				local defI = -1
				do
					local j = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							j += 1
						else
							_shouldIncrement_1 = true
						end
						if not (j < #defs) then
							break
						end
						if defs[j + 1].id == act.mutationId then
							defI = j
							break
						end
					end
				end
				if defI < 0 then
					continue
				end
				local def = defs[defI + 1]
				local lvl = def.levels[act.level]
				if lvl == nil then
					continue
				end
				local effects = {}
				effects[def.effect_param] = lvl.mult
				pipe:add({
					id = key,
					priority = def.priority,
					maxMultiplier = def.max_multiplier,
					effects = effects,
					active = true,
					teamId = act.teamId,
				})
			end
		end
	end
	function MatchSim:reset()
		self.defense:reset()
		self.resolver:reset()
		self.pa = {
			kind = "none",
		}
	end
	function MatchSim:snapshot(state)
		return toMatchSnapshot(state)
	end
	function MatchSim:rc()
		return resolveMatchConfig(self.cfg, self.opts)
	end
	function MatchSim:step(state, cmds, moves)
		local cfg = self.cfg
		-- M09 #15: attackDir производный от тайма (flip во 2-м тайме).
		local rc = withHalfAttackDir(self:rc(), state.half)
		local dt = cfg.physics.fixed_dt
		local nextS = cloneState(state)
		local events = {}
		nextS.teleported = false
		nextS.tick = state.tick + 1
		nextS.clock.elapsedTicks = state.clock.elapsedTicks + 1
		-- M12: активации chaos-мутаций по расписанию (детерминировано от seed) + OnTick пайплайна.
		if self.mutSched ~= nil then
			local acts = self.mutSched:activationsAt(nextS.tick)
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #acts) then
						break
					end
					local act = acts[i + 1]
					local _exp = nextS.mutations
					table.insert(_exp, act)
					-- M12-шаг6 (контракт v2, санкция 24.12): событие активации мутации.
					local _object = {
						type = "mutation_applied",
						tick = nextS.tick,
					}
					for _k, _v in (if act.teamId ~= nil then {
						teamId = act.teamId,
					} else {}) do
						_object[_k] = _v
					end
					_object.pos = eventPos(nextS.ball.pos)
					_object.data = {
						mutationId = act.mutationId,
						level = act.level,
						tickStart = act.tickStart,
						tickEnd = act.tickEnd,
					}
					table.insert(events, _object)
				end
			end
			if self.mutPipe ~= nil then
				self.mutPipe:publish("OnTick", {
					tick = nextS.tick,
				})
			end
		end
		-- M12-шаг6: истечение — ровно на тик tickEnd (записи в state.mutations не удаляются —
		-- история/replay; событие публикуется единожды, тик детерминирован).
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #nextS.mutations) then
					break
				end
				local mu = nextS.mutations[i + 1]
				if nextS.tick == mu.tickEnd then
					local _object = {
						type = "mutation_expired",
						tick = nextS.tick,
					}
					for _k, _v in (if mu.teamId ~= nil then {
						teamId = mu.teamId,
					} else {}) do
						_object[_k] = _v
					end
					_object.pos = eventPos(nextS.ball.pos)
					_object.data = {
						mutationId = mu.mutationId,
						level = mu.level,
						tickStart = mu.tickStart,
						tickEnd = mu.tickEnd,
					}
					table.insert(events, _object)
				end
			end
		end
		-- M12-шаг2: пайплайн — производная от state.mutations (fingerprint/replay — источник истины).
		self:syncMutPipe(nextS)
		-- Хэши фаз (A2 §3, DoD Волны4): fnv1a(serialize(state)) на каждом конце фазы.
		local finish = function()
			-- AI-07-шаг2 (TACTICS §12): детект ball_lost — владение ушло от команды
			-- (пас T→T не считается: nextTeam === prevTeam). Запись lostTick[team] = тик итога.
			local prevOwner = state.ball.ownerId
			if prevOwner ~= nil and state.lostTick ~= nil then
				local _prevTeam = findPlayerById(state.players, prevOwner)
				if _prevTeam ~= nil then
					_prevTeam = _prevTeam.teamId
				end
				local prevTeam = _prevTeam
				local nextOwner = nextS.ball.ownerId
				local _result
				if nextOwner ~= nil then
					local _result_1 = findPlayerById(nextS.players, nextOwner)
					if _result_1 ~= nil then
						_result_1 = _result_1.teamId
					end
					_result = _result_1
				else
					_result = nil
				end
				local nextTeam = _result
				if prevTeam ~= nil and nextTeam ~= prevTeam then
					-- AI-07-шаг3 (БЗ 2.26 loss-line, A3б): потеря в финальной трети → авто-counterpress;
					-- потеря вне зоны → возврат в блок (окно не открываем, прошлое окно сбрасываем).
					local dirS = rc.attackDir[prevTeam + 1]
					if lossLineZone(nextS.ball.pos.x, dirS, rc.halfX) then
						nextS.lostTick[prevTeam + 1] = nextS.tick
					else
						nextS.lostTick[prevTeam + 1] = -1
					end
					if nextS.transitionPassCount ~= nil then
						nextS.transitionPassCount[prevTeam + 1] = 0
					end
				end
			end
			-- T-COACH1-шаг2 (Эррера «≤3 паса»): рост счётчика пасов команды с момента потери.
			if nextS.transitionPassCount ~= nil then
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
						local ev = events[i + 1]
						if ev.type == "pass" and ev.teamId ~= nil then
							nextS.transitionPassCount[ev.teamId + 1] += 1
						end
					end
				end
			end
			-- T-COACH1-шаг3а (coaches/8 A2 Рангник): пространственные триггеры — свежий pass-событие
			-- соперника фиксируется ПРОТИВОПОЛОЖНОЙ команде (кто пасует назад/боково/в изоляцию — на него давят).
			if nextS.pressTriggerTick ~= nil and nextS.pressTriggerKind ~= nil then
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
						local ev = events[i + 1]
						if ev.type ~= "pass" or ev.teamId == nil or ev.data == nil then
							continue
						end
						local dirT = rc.attackDir[ev.teamId + 1]
						local advance = ev.data.dx * dirT
						local kind = 0
						if advance < -2 then
							kind = 1
						elseif math.abs(advance) <= 2 and math.abs(ev.data.dz) >= 5 then
							kind = 2
						elseif ev.data.isolated then
							kind = 3
						end
						if kind > 0 then
							local opp = 1 - ev.teamId
							nextS.pressTriggerTick[opp + 1] = nextS.tick
							nextS.pressTriggerKind[opp + 1] = kind
						end
					end
				end
			end
			local out = {
				state = nextS,
				events = events,
				snapshot = toMatchSnapshot(nextS),
			}
			if nextS.phase ~= state.phase then
				out.phaseHash = hashMatchState(nextS)
			end
			return out
		end
		-- ── 1. Фазовые переходы (kickoff / half_time / full_time) ──
		if nextS.phase == "kickoff" then
			nextS.phaseTicks -= 1
			if nextS.phaseTicks <= 0 then
				nextS.phase = "in_play"
				nextS.phaseTicks = 0
				-- R3.3: рестарт живёт, пока тейкер не отдал мяч (таймаут ввода/стенка читают restartKind).
				local frs = nextS.restart
				local takerHolds = frs.kind ~= "none" and frs.takerId ~= nil and nextS.ball.state == "held" and nextS.ball.ownerId == frs.takerId
				if not takerHolds then
					nextS.restart = {
						kind = "none",
						team = 0,
						pos = {
							x = 0,
							y = 0,
							z = 0,
						},
						takerId = nil,
					}
				end
				local _arg0 = {
					type = "kickoff",
					tick = nextS.tick,
					pos = eventPos(nextS.ball.pos),
				}
				table.insert(events, _arg0)
			end
			return finish()
		end
		if nextS.phase == "half_time" then
			nextS.clock.halfTimeTicks += 1
			nextS.phaseTicks -= 1
			if nextS.phaseTicks <= 0 then
				nextS.half = 2
				nextS.halfElapsedTicks = 0
				-- R3.3: счётчики накопления фолов — по таймам.
				self.foulCounts = { 0, 0 }
				self.foulHalf = 2
				-- M09 #15: смена сторон — attackDir зеркально со 2-м таймом (flip производный от half).
				rc = withHalfAttackDir(self:rc(), 2)
				-- R3.6: кикофф 2-го тайма — команда, НЕ открывавшая матч.
				self:applyRestart(nextS, rc, "kickoff", (1 - nextS.initialKickoffTeam), {
					x = 0,
					y = rc.ballRadius,
					z = 0,
				})
				local _arg0 = {
					type = "kickoff",
					tick = nextS.tick,
					pos = eventPos(nextS.ball.pos),
				}
				table.insert(events, _arg0)
			end
			return finish()
		end
		if nextS.phase == "full_time" then
			return finish()
		end
		-- ── 2. Кулдауны игроков ──
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #nextS.players) then
					break
				end
				local p = nextS.players[i + 1]
				if p.kickCooldownTicks > 0 then
					p.kickCooldownTicks -= 1
				end
				if p.passCooldownTicks > 0 then
					p.passCooldownTicks -= 1
				end
				if p.sliding then
					p.slideTicks = math.max(0, p.slideTicks - 1)
				else
					p.slideTicks = 0
				end
			end
		end
		-- ── 3. Локомоция/дриблинг ──
		local heldBefore = if nextS.ball.state == "held" then findPlayerById(nextS.players, nextS.ball.ownerId) else nil
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #nextS.players) then
					break
				end
				local p = nextS.players[i + 1]
				p.hasBall = heldBefore ~= nil and heldBefore.id == p.id
			end
		end
		local ballLoco = {
			pos = nextS.ball.pos,
			vel = nextS.ball.vel,
			ownerId = nextS.ball.ownerId,
		}
		-- M12-шаг2: командные effect_param на тик (OnTick-публикация с teamId → Locomotion).
		local mutsActive = self.mutPipe ~= nil and self.mutPipe:activeCount() > 0
		local runMulT = { 1, 1 }
		local drbMulT = { 1, 1 }
		if mutsActive and self.mutPipe ~= nil then
			do
				local t = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						t += 1
					else
						_shouldIncrement = true
					end
					if not (t < 2) then
						break
					end
					local tm = self.mutPipe:publish("OnTick", {
						run_speed_mult = 1,
						dribble_control_mult = 1,
					}, t)
					runMulT[t + 1] = tm.run_speed_mult
					drbMulT[t + 1] = tm.dribble_control_mult
				end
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
				if not (i < #nextS.players) then
					break
				end
				local p = nextS.players[i + 1]
				if p.sliding or p.knockedDown or p.stunned then
					continue
				end
				local rawMove = if moves ~= nil then moves[p.id] else nil
				local held = rawMove or {
					x = 0,
					z = 0,
					sprint = false,
				}
				local mv = if p.recovering then {
					x = 0,
					z = 0,
					sprint = false,
				} else held
				local stepped = if mutsActive or self.bootsGrip ~= 1 then stepPlayer(p, mv, ballLoco, cfg, {
					runSpeed = runMulT[p.teamId + 1] * self.bootsGrip,
					dribble = drbMulT[p.teamId + 1],
				}) else stepPlayer(p, mv, ballLoco, cfg)
				local np = stepped.player
				p.pos = np.pos
				p.vel = np.vel
				p.yaw = np.yaw
				p.animState = np.animState
				p.animPhase = np.animPhase
				p.stamina = np.stamina
				p.sprinting = np.sprinting
				p.hasBall = np.hasBall
				p.shielding = p.shielding
			end
		end
		-- ── 4. AttackSystem: удары/пасы ──
		local attackCmds = {}
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #cmds) then
					break
				end
				local c = cmds[i + 1]
				if strIndexOf(c.type, "shot.") == 0 or strIndexOf(c.type, "pass.") == 0 then
					table.insert(attackCmds, c)
				end
			end
		end
		sortBy(attackCmds, function(a, b)
			return if a.playerId ~= b.playerId then a.playerId - b.playerId else a.seq - b.seq
		end)
		if #attackCmds > 0 then
			local rng = Pcg32Rng.new(0)
			rng.state:restore(nextS.rng)
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #attackCmds) then
						break
					end
					local cmd = attackCmds[i + 1]
					local p = findPlayerById(nextS.players, cmd.playerId)
					if p == nil then
						continue
					end
					local _condition = nextS.ball.state == "held"
					if _condition then
						local _result = findPlayerById(nextS.players, nextS.ball.ownerId)
						if _result ~= nil then
							_result = _result.teamId
						end
						_condition = _result == p.teamId
					end
					local _condition_1 = _condition
					if not _condition_1 then
						_condition_1 = nextS.ball.lastTouchTeamId == p.teamId
					end
					local teamHasPossession = _condition_1
					local team = {
						teamId = p.teamId,
						hasPossession = teamHasPossession,
						opponentTouched = nextS.ball.lastTouchTeamId ~= nil and nextS.ball.lastTouchTeamId ~= p.teamId,
						controlPreset = nextS.teamContext[p.teamId + 1].controlPreset,
					}
					local attackPlayer = {
						id = p.id,
						teamId = p.teamId,
						pos = p.pos,
						vel = p.vel,
						yaw = p.yaw,
						activeFoot = p.activeFoot,
						weakFoot = p.weakFoot,
						stamina = p.stamina,
						energy = p.stamina,
						kickCooldownTicks = p.kickCooldownTicks,
						passCooldownTicks = p.passCooldownTicks,
					}
					local mates = {}
					do
						local k = 0
						local _shouldIncrement_1 = false
						while true do
							if _shouldIncrement_1 then
								k += 1
							else
								_shouldIncrement_1 = true
							end
							if not (k < #nextS.players) then
								break
							end
							local m = nextS.players[k + 1]
							if m.teamId ~= p.teamId or m.id == p.id then
								continue
							end
							local _arg0 = {
								id = m.id,
								teamId = m.teamId,
								pos = m.pos,
								vel = m.vel,
								yaw = m.yaw,
								activeFoot = m.activeFoot,
								weakFoot = m.weakFoot,
								stamina = m.stamina,
								energy = m.stamina,
							}
							table.insert(mates, _arg0)
						end
					end
					local opts = {
						teammates = mates,
						passTargetId = nil,
						goalHalfWidth = rc.goalHalfWidth,
						goalLineX = rc.goalLineX,
						attackDirX = rc.attackDir[p.teamId + 1],
					}
					-- M12-шаг2: OnShot/OnPass → effect_param (shot_power_mult / pass_power_mult).
					if self.mutPipe ~= nil and self.mutPipe:activeCount() > 0 then
						local shotMul = self.mutPipe:publish("OnShot", {
							shot_power_mult = 1,
						}, p.teamId)
						local passMul = self.mutPipe:publish("OnPass", {
							pass_power_mult = 1,
						}, p.teamId)
						opts.shotPowerMult = shotMul.shot_power_mult
						opts.passPowerMult = passMul.pass_power_mult
					end
					local res = self.attack:execute(cmd, attackPlayer, nextS.ball, team, rng, cfg, p.profile, opts)
					if res.action ~= "none" then
						nextS.ball.vel = cloneVec(res.ball.vel)
						nextS.ball.spin = cloneVec(res.ball.spin)
						nextS.ball.state = res.ball.state
						nextS.ball.ownerId = res.ball.ownerId
						nextS.ball.lastTouchTeamId = res.ball.lastTouchTeamId
						nextS.ball.passTargetId = res.ball.passTargetId
						local _fn = math
						local _condition_2 = nextS.ball.rehitLockTicks
						if _condition_2 == nil then
							_condition_2 = 0
						end
						nextS.ball.rehitLockTicks = _fn.max(_condition_2, 2)
						nextS.ball.sleeping = false
						nextS.ball.sleepTicks = 0
						do
							local e = 0
							local _shouldIncrement_1 = false
							while true do
								if _shouldIncrement_1 then
									e += 1
								else
									_shouldIncrement_1 = true
								end
								if not (e < #res.events) then
									break
								end
								local _arg0 = res.events[e + 1]
								table.insert(events, _arg0)
							end
						end
						if res.action == "shot" then
							p.kickCooldownTicks = res.cooldownTicks
						else
							p.passCooldownTicks = res.cooldownTicks
						end
						p.hasBall = false
						nextS.lastTouchPlayerId = p.id
					end
				end
			end
			nextS.rng = rng.state:snapshot()
		end
		-- ── 5. DefenseSystem: отборы/подкаты/contain/jockey/плечо ──
		local defenseCmds = {}
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #cmds) then
					break
				end
				local c = cmds[i + 1]
				if strIndexOf(c.type, "def.") == 0 then
					table.insert(defenseCmds, c)
				end
			end
		end
		local defRes = self.defense:step(nextS.players, nextS.ball, defenseCmds, rc.ruleSet, {
			tick = nextS.tick,
			surfaceId = rc.surfaceId,
		})
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #defRes.players) then
					break
				end
				local src = defRes.players[i + 1]
				local dst = nextS.players[i + 1]
				if dst == nil or src == nil then
					continue
				end
				-- DefenseSystem клонирует игрока целиком (...p), поэтому MatchPlayer-поля сохранены.
				nextS.players[i + 1] = src
			end
		end
		nextS.ball = defRes.ball
		local paFouls = {}
		do
			local e = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					e += 1
				else
					_shouldIncrement = true
				end
				if not (e < #defRes.events) then
					break
				end
				local ev = defRes.events[e + 1]
				if ev.type == "foul" then
					table.insert(paFouls, ev)
					continue
				end
				table.insert(events, ev)
				if (ev.type == "tackle" or ev.type == "tackle_hit" or ev.type == "slide") and ev.playerId ~= nil then
					nextS.lastTouchPlayerId = ev.playerId
				end
			end
		end
		-- ── 6. Мяч: дриблинг (held) или шаг физики ──
		local ownerNow = if nextS.ball.state == "held" then findPlayerById(nextS.players, nextS.ball.ownerId) else nil
		if nextS.ball.state == "held" then
			if ownerNow == nil or ownerNow.knockedDown then
				nextS.ball.state = "free"
				nextS.ball.ownerId = nil
				nextS.ball.sleeping = false
			else
				ownerNow.hasBall = true
				local dir = facingOf(ownerNow.yaw)
				local touchDist = ownerNow.profile.target_offset + ownerNow.profile.leash_radius * 0.5
				nextS.ball.pos = {
					x = ownerNow.pos.x + dir.x * touchDist,
					y = rc.ballRadius,
					z = ownerNow.pos.z + dir.z * touchDist,
				}
				nextS.ball.vel = cloneVec(ownerNow.vel)
				nextS.ball.spin = zero()
				nextS.ball.sleeping = false
				nextS.ball.sleepTicks = 0
				-- T1-fix: счётчик непрерывного удержания + антистолл-таймаут (решение Архитектора по T1).
				local holdContinues = state.ball.state == "held" and state.ball.ownerId ~= nil and state.ball.ownerId == nextS.ball.ownerId
				local _result
				if holdContinues then
					local _condition = state.ball.holdTicks
					if _condition == nil then
						_condition = 0
					end
					_result = _condition + 1
				else
					_result = 1
				end
				nextS.ball.holdTicks = _result
				local _condition = nextS.ball.holdTicks
				if _condition == nil then
					_condition = 0
				end
				if _condition > BALL_HOLD_LIMIT_TICKS then
					local releaseDirX = rc.attackDir[ownerNow.teamId + 1]
					nextS.ball.state = "free"
					nextS.ball.ownerId = nil
					nextS.ball.holdTicks = 0
					nextS.ball.vel = {
						x = releaseDirX * 16,
						y = 0,
						z = 0,
					}
					local _fn = math
					local _condition_1 = nextS.ball.rehitLockTicks
					if _condition_1 == nil then
						_condition_1 = 0
					end
					nextS.ball.rehitLockTicks = _fn.max(_condition_1, 15)
					nextS.ball.sleeping = false
					nextS.ball.sleepTicks = 0
					ownerNow.hasBall = false
				end
			end
		else
			nextS.ball.holdTicks = 0
			local planes = { {
				n = {
					x = 0,
					y = 1,
					z = 0,
				},
				d = 0,
				surfaceId = rc.surfaceId,
				kind = "ground",
			} }
			local _object = {
				pos = cloneVec(nextS.ball.pos),
				vel = cloneVec(nextS.ball.vel),
				spin = cloneVec(nextS.ball.spin),
				sleeping = nextS.ball.sleeping == true,
			}
			local _left = "sleepTicks"
			local _condition = nextS.ball.sleepTicks
			if _condition == nil then
				_condition = 0
			end
			_object[_left] = _condition
			local physIn = _object
			-- M09-инвентарь-б: физпресет формата (ball_preset) → отскок/радиус stepBall.
			local bp = cfg.physics.ball_presets[rc.format.format.ball_preset]
			local _object_1 = {
				cfg = cfg.physics,
				surfaces = cfg.surfaces,
				surfaceId = rc.surfaceId,
				planes = planes,
				spheres = {},
				dt = dt,
				tSec = nextS.clock.elapsedTicks * dt,
			}
			for _k, _v in (if bp ~= nil then {
				e5Mult = bp.e5_mult,
				ballRadius = bp.R,
			} else {}) do
				_object_1[_k] = _v
			end
			local env = _object_1
			local stepped = stepBall(physIn, env)
			nextS.ball.pos = cloneVec(stepped.ball.pos)
			nextS.ball.vel = cloneVec(stepped.ball.vel)
			nextS.ball.spin = cloneVec(stepped.ball.spin)
			nextS.ball.sleeping = stepped.ball.sleeping
			nextS.ball.sleepTicks = stepped.ball.sleepTicks
			do
				local h = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						h += 1
					else
						_shouldIncrement = true
					end
					if not (h < #stepped.events) then
						break
					end
					local hit = stepped.events[h + 1]
					if hit.kind == "post" or hit.kind == "sphere" then
						local _arg0 = {
							type = "post_hit",
							tick = nextS.tick,
							pos = eventPos(hit.pos),
							data = {
								speedBefore = hit.speedBefore,
								speedAfter = hit.speedAfter,
								normal = cloneVec(hit.normal),
								pos = eventPos(hit.pos),
							},
						}
						table.insert(events, _arg0)
					end
				end
			end
		end
		-- ── 6а. R3.3: завершение рестарта при отдаче мяча тейкером; просрочка ввода → turnover ──
		if nextS.phase == "in_play" and nextS.restart.kind ~= "none" then
			local rs = nextS.restart
			local takerHolds = nextS.ball.state == "held" and nextS.ball.ownerId == rs.takerId
			if not takerHolds then
				nextS.restart = {
					kind = "none",
					team = 0,
					pos = {
						x = 0,
						y = 0,
						z = 0,
					},
					takerId = nil,
				}
			elseif rc.ruleSet.turnover_on_timeout == true and ownerNow ~= nil then
				local toS = cfgNumber(rc.ruleSet.restart_timeout_sec)
				local _condition = toS ~= nil and toS > 0
				if _condition then
					local _condition_1 = nextS.ball.holdTicks
					if _condition_1 == nil then
						_condition_1 = 0
					end
					_condition = _condition_1 > secToTicks(toS, dt)
				end
				if _condition then
					-- Просроченный ввод (futsal K6:4 с) → мяч ближайшему сопернику у точки + фол-событие.
					local best
					local bestD = math.huge
					do
						local i = 0
						local _shouldIncrement = false
						while true do
							if _shouldIncrement then
								i += 1
							else
								_shouldIncrement = true
							end
							if not (i < #nextS.players) then
								break
							end
							local q = nextS.players[i + 1]
							if q.teamId == rs.team or q.knockedDown or q.stunned then
								continue
							end
							local d = dist2D(q.pos, rs.pos)
							if d < bestD or (d == bestD and best ~= nil and q.id < best.id) then
								bestD = d
								best = q
							end
						end
					end
					if best ~= nil then
						nextS.teleportSeq += 1
						best.pos = {
							x = rs.pos.x,
							y = 0,
							z = rs.pos.z,
						}
						best.vel = zero()
						best.animState = "idle"
						best.animPhase = 0
						best.teleportSeq = nextS.teleportSeq
						clampPlayerPos(best, rc.halfX, rc.halfZ, rc.clampMargin)
						nextS.ball = {
							pos = {
								x = rs.pos.x,
								y = rc.ballRadius,
								z = rs.pos.z,
							},
							vel = zero(),
							spin = zero(),
							state = "held",
							ownerId = best.id,
							lastTouchTeamId = best.teamId,
							passTargetId = nil,
							rehitLockTicks = 0,
							sleeping = false,
							sleepTicks = 0,
						}
						nextS.lastTouchPlayerId = best.id
						do
							local i = 0
							local _shouldIncrement = false
							while true do
								if _shouldIncrement then
									i += 1
								else
									_shouldIncrement = true
								end
								if not (i < #nextS.players) then
									break
								end
								nextS.players[i + 1].hasBall = nextS.players[i + 1].id == best.id
							end
						end
						local _arg0 = {
							type = "foul",
							tick = nextS.tick,
							teamId = rs.team,
							pos = eventPos(rs.pos),
						}
						table.insert(events, _arg0)
						nextS.restart = {
							kind = "none",
							team = 0,
							pos = {
								x = 0,
								y = 0,
								z = 0,
							},
							takerId = nil,
						}
					end
				end
			end
		end
		-- ── 7. Подбор мяча (free / in_flight после lock) ──
		if nextS.ball.state ~= "held" and nextS.ball.state ~= "dead" and nextS.ball.state ~= "goal" then
			local _condition = nextS.ball.rehitLockTicks
			if _condition == nil then
				_condition = 0
			end
			local lock = _condition
			if lock > 0 then
				nextS.ball.rehitLockTicks = lock - 1
			else
				local best = nil
				local bestD = math.huge
				do
					local i = 0
					local _shouldIncrement = false
					while true do
						if _shouldIncrement then
							i += 1
						else
							_shouldIncrement = true
						end
						if not (i < #nextS.players) then
							break
						end
						local p = nextS.players[i + 1]
						if p.knockedDown or p.stunned then
							continue
						end
						local d = dist2D(p.pos, nextS.ball.pos)
						if d > rc.pickupRadius then
							continue
						end
						if nextS.ball.pos.y > 1.2 then
							continue
						end
						-- Приоритет адресату паса, если он в радиусе подбора.
						local prefer = nextS.ball.passTargetId ~= nil and nextS.ball.passTargetId == p.id
						local score = d - (if prefer then 1.0 else 0)
						local betterPick = score < bestD
						if best ~= nil and score == bestD then
							-- T1-fix: точная равная гонка — детерминированное чередование по чётности тика.
							-- Раньше строгий `<` всегда отдавал равный подбор первому в массиве (team0),
							-- что и удерживало win0=100% и нулевые passes/цели team1 (решение по T1).
							betterPick = if nextS.tick % 2 == 0 then p.id < best.id else p.id > best.id
						end
						if betterPick then
							bestD = score
							best = p
						end
					end
				end
				-- R3.3: GK не берёт бэкпасс при gk_can_catch_backpass=false [упрощение: любое касание своих].
				if best ~= nil and best.role == "GK" and rc.ruleSet.gk_can_catch_backpass == false then
					local ltId = nextS.lastTouchPlayerId
					if ltId ~= nil and ltId ~= best.id then
						local ltP = findPlayerById(nextS.players, ltId)
						if ltP ~= nil and ltP.teamId == best.teamId then
							best = nil
						end
					end
				end
				if best ~= nil then
					nextS.ball.state = "held"
					nextS.ball.ownerId = best.id
					nextS.ball.lastTouchTeamId = best.teamId
					nextS.ball.passTargetId = nil
					nextS.ball.rehitLockTicks = 0
					nextS.ball.sleeping = false
					nextS.ball.sleepTicks = 0
					do
						local i = 0
						local _shouldIncrement = false
						while true do
							if _shouldIncrement then
								i += 1
							else
								_shouldIncrement = true
							end
							if not (i < #nextS.players) then
								break
							end
							nextS.players[i + 1].hasBall = nextS.players[i + 1].id == best.id
						end
					end
					nextS.lastTouchPlayerId = best.id
				end
			end
		end
		-- ── 8. Границы поля для игроков ──
		if rawRecord(rawRecord(cfg.match).field_bounds_guard).clamp_players ~= false then
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #nextS.players) then
						break
					end
					clampPlayerPos(nextS.players[i + 1], rc.halfX, rc.halfZ, rc.clampMargin)
				end
			end
		end
		-- ── 9. Гол / аут ──
		if nextS.phase == "in_play" then
			local b = nextS.ball
			local overGoalLine = b.pos.x > rc.halfX or b.pos.x < -rc.halfX
			local inGoalZ = math.abs(b.pos.z) <= rc.goalHalfWidth
			local underBar = b.pos.y <= rc.goalHeight
			if overGoalLine and inGoalZ and underBar then
				local scoringTeam = if b.pos.x > 0 then 0 else 1
				nextS.score[scoringTeam + 1] += 1
				local scorer = nextS.lastTouchPlayerId
				local _object = {
					type = "goal",
					tick = nextS.tick,
					teamId = scoringTeam,
				}
				for _k, _v in (if scorer ~= nil then {
					playerId = scorer,
				} else {}) do
					_object[_k] = _v
				end
				_object.pos = eventPos(b.pos)
				_object.data = {
					teamId = scoringTeam,
					shotSpeed = len(b.vel),
					scorerId = if scorer ~= nil then scorer else LUA_NIL,
				}
				table.insert(events, _object)
				-- R3.1/R2: после гола — кикофф с центра пропустившей (held-старт тейкера).
				local kickoffTeam = if rc.restartKickoffTeam == "conceding" then (1 - scoringTeam) else scoringTeam
				self:applyRestart(nextS, rc, "kickoff", kickoffTeam, {
					x = 0,
					y = rc.ballRadius,
					z = 0,
				})
			elseif math.abs(b.pos.z) > rc.halfZ or math.abs(b.pos.x) > rc.halfX then
				local isTouch = math.abs(b.pos.z) > rc.halfZ
				local _object = {
					type = if isTouch then "out_touch" elseif b.pos.x > 0 then "out_goal_right" else "out_goal_left",
					tick = nextS.tick,
				}
				for _k, _v in (if b.lastTouchTeamId ~= nil then {
					teamId = b.lastTouchTeamId,
				} else {}) do
					_object[_k] = _v
				end
				_object.pos = eventPos(b.pos)
				table.insert(events, _object)
				-- R3.1: тип/команда рестарта по lastTouchTeamId (R2-таблица, разрез по формату restart.type).
				local lastTouch = b.lastTouchTeamId
				if isTouch then
					-- Аут с боковой → вбрасывание команде, НЕ коснувшейся последней (Law15).
					local throwTeam = if lastTouch ~= nil then (1 - lastTouch) else 0
					local exitX = math.max(-rc.halfX, math.min(rc.halfX, b.pos.x))
					local side = if b.pos.z >= 0 then 1 else -1
					self:applyRestart(nextS, rc, "throw_in", throwTeam, {
						x = exitX,
						y = rc.ballRadius,
						z = side * rc.halfZ,
					})
				else
					-- Аут за воротами: команда, оборонявшая эту линию (x>0 → линия team1, атака team0).
					local defending = if b.pos.x > 0 then 1 else 0
					local attacking = (1 - defending)
					local pb = rc.format.format.penalty_box
					local inset = (if pb.length > 0 then pb[1] else 12) / 3
					local gkX = (if defending == 1 then 1 else -1) * (rc.halfX - inset)
					if rc.restartGoalLineType == "goal_line" then
						--3v3 (UEFS): без угловых — ввод с линии ворот, противоположной последнему касанию.
						local lineTeam = if lastTouch ~= nil then (1 - lastTouch) else defending
						self:applyRestart(nextS, rc, "goal_kick", lineTeam, {
							x = gkX,
							y = rc.ballRadius,
							z = 0,
						})
					elseif lastTouch == defending then
						-- Угол: оборона последняя касалась → атакующей (FIFA/IFAB).
						local cornerX = (if defending == 1 then 1 else -1) * rc.halfX
						local cornerZ = (if b.pos.z >= 0 then 1 else -1) * rc.halfZ
						self:applyRestart(nextS, rc, "corner", attacking, {
							x = cornerX,
							y = rc.ballRadius,
							z = cornerZ,
						})
					else
						-- Удар от ворот: атака последняя (или нет касания) → GK обороны.
						self:applyRestart(nextS, rc, "goal_kick", defending, {
							x = gkX,
							y = rc.ballRadius,
							z = 0,
						})
					end
				end
			end
		end
		-- ── 10. Таймер половины (half_time / full_time) ──
		if nextS.phase == "in_play" then
			nextS.halfElapsedTicks += 1
			nextS.clock.inPlayTicks += 1
			if shouldEndHalf(nextS.halfElapsedTicks, nextS.halfTimeTicks, nextS.addedTimeTicks) then
				if nextS.half == 1 then
					nextS.phase = "half_time"
					nextS.phaseTicks = rc.halfTimeBreakTicks
					local _arg0 = {
						type = "half_time",
						tick = nextS.tick,
						pos = eventPos(nextS.ball.pos),
					}
					table.insert(events, _arg0)
				else
					nextS.phase = "full_time"
					nextS.phaseTicks = 0
					local _arg0 = {
						type = "full_time",
						tick = nextS.tick,
						pos = eventPos(nextS.ball.pos),
					}
					table.insert(events, _arg0)
				end
			end
		end
		-- ── 11. Преимущество (отложенный свисток) и компенсированное время ──
		local paRes = stepPlayAdvantage(self.pa, paFouls, events, nextS.ball.lastTouchTeamId, nextS.ball.state == "held", self.paWindowTicks, nextS.tick)
		self.pa = paRes.state
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #paRes.emitted) then
					break
				end
				local _arg0 = paRes.emitted[i + 1]
				table.insert(events, _arg0)
			end
		end
		-- ── 11а. R3.3: свисток фола → свободный удар (placement по позиции фола; Этап2/K6) ──
		if nextS.phase == "in_play" and nextS.ball.state ~= "goal" and nextS.ball.state ~= "dead" then
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #paRes.emitted) then
						break
					end
					local evF = paRes.emitted[i + 1]
					if evF.type ~= "foul" or evF.teamId == nil then
						continue
					end
					local offender = evF.teamId
					local fouled = (1 - offender)
					self.foulCounts[offender + 1] += 1
					local _condition = cfgNumber(rc.ruleSet.accumulated_fouls_limit)
					if _condition == nil then
						_condition = 0
					end
					local limit = _condition
					local posF = {
						x = evF.pos.x,
						y = rc.ballRadius,
						z = evF.pos.z,
					}
					local minDF
					if limit > 0 and self.foulCounts[offender + 1] > limit then
						-- K6: с limit+1-го фола тайма — удар с10-метровой отметки по центру, без стенки.
						posF = {
							x = rc.attackDir[fouled + 1] * (rc.halfX - 10),
							y = rc.ballRadius,
							z = 0,
						}
						minDF = rc.restartDistM
					elseif rc.ruleSet.free_kick_wall_allowed ~= false then
						minDF = rc.wallDistM
					end
					self:applyRestart(nextS, rc, "free_kick", fouled, posF, minDF)
				end
			end
		end
		-- Компенсированное время фиксируется только до достижения базового лимита половины
		-- (регламент: added time считается на 45/90 мин), поэтому условие строго < halfTimeTicks.
		if nextS.halfElapsedTicks < nextS.halfTimeTicks then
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
					nextS.addedTimeTicks += addedTicksForEvent(events[i + 1].type, self.addedTimeCfg, dt)
				end
			end
		end
		-- Защита от NaN/Inf на выходе (никаких «взрывов» в авто-матчах).
		sanitizeState(nextS, rc)
		return finish()
	end
	function MatchSim:stepInput(state, frames)
		local rc = self:rc()
		local cmds = {}
		local moves = {}
		local cfg = self.cfg
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #frames) then
					break
				end
				local frame = frames[i + 1]
				local p = findPlayerById(state.players, frame.playerId)
				if p == nil then
					continue
				end
				local dx = frame.move.x / 127
				local dz = frame.move.z / 127
				local hasDir = math.abs(frame.move.x) > 0 or math.abs(frame.move.z) > 0
				-- Ближайший соперник для nearOpponent.
				local nearOpp = false
				do
					local k = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							k += 1
						else
							_shouldIncrement_1 = true
						end
						if not (k < #state.players) then
							break
						end
						local q = state.players[k + 1]
						if q.teamId == p.teamId then
							continue
						end
						if dist2D(p.pos, q.pos) <= 2.0 then
							nearOpp = true
						end
					end
				end
				local ownHalf = if rc.attackDir[p.teamId + 1] > 0 then p.pos.x <= 0 else p.pos.x >= 0
				local _condition = state.ball.state == "held"
				if _condition then
					local _result = findPlayerById(state.players, state.ball.ownerId)
					if _result ~= nil then
						_result = _result.id
					end
					_condition = _result == p.id
				end
				local hasPoss = _condition
				local rs = {
					context = if hasPoss then "with_ball" else "without_ball",
					substate = "normal",
					ballState = state.ball.state,
					ballSpeedMps = len(state.ball.vel),
					ownHalf = ownHalf,
					nearOpponent = nearOpp,
					role = p.role,
					hasDir = hasDir,
				}
				local resolved = self.resolver:resolve(frame, rs)
				local sprint = false
				do
					local c = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							c += 1
						else
							_shouldIncrement_1 = true
						end
						if not (c < #resolved) then
							break
						end
						local cmd = resolved[c + 1]
						table.insert(cmds, cmd)
						if strIndexOf(cmd.type, "sprint") >= 0 then
							sprint = true
						end
					end
				end
				moves[p.id] = {
					x = clamp(dx, -1, 1),
					z = clamp(dz, -1, 1),
					sprint = sprint,
				}
				local _ = cfg
				local _1 = nil
			end
		end
		return self:step(state, cmds, moves)
	end
	function MatchSim:stepBot(state)
		local bot = botTick(state, self.cfg, self.opts)
		return self:step(state, bot.cmds, bot.moves)
	end
	function MatchSim:applyRestart(nextS, rc, kind, team, pos, minDistM)
		self.defense:reset()
		self.pa = {
			kind = "none",
		}
		nextS.teleportSeq += 1
		nextS.epoch += 1
		local positions = formationPositions(self.cfg, rc)
		local total = math.max(1, math.round(rc.format.format.total_per_team))
		--1) Все игроки — в позиции формации (детерминированный сброс).
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #nextS.players) then
					break
				end
				local p = nextS.players[i + 1]
				local pt = p.teamId
				local slot = if pt == 0 then p.id - 1 else p.id - 101
				local fp = positions[pt * total + slot + 1] or positions[i % #positions + 1] or {
					role = p.role,
					x = 0,
					z = 0,
				}
				p.pos = {
					x = fp.x,
					y = 0,
					z = fp.z,
				}
				p.vel = zero()
				p.yaw = if pt == 0 then math.pi / 2 else -math.pi / 2
				p.animState = "idle"
				p.animPhase = 0
				p.hasBall = false
				p.sliding = false
				p.recovering = false
				p.stunned = false
				p.knockedDown = false
				p.shielding = false
				p.charging = false
				p.chargeRatio = 0
				p.sprinting = false
				p.slideTicks = 0
				p.gkDive = false
				p.teleportSeq = nextS.teleportSeq
				clampPlayerPos(p, rc.halfX, rc.halfZ, rc.clampMargin)
			end
		end
		--2) Retreat: соперники команды ввода — не ближе restartDistM к точке (R2 dist_m), статически при телепорте.
		local _condition = minDistM
		if _condition == nil then
			_condition = rc.restartDistM
		end
		local minD = _condition
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #nextS.players) then
					break
				end
				local p = nextS.players[i + 1]
				if p.teamId == team then
					continue
				end
				local dx0 = p.pos.x - pos.x
				local dz0 = p.pos.z - pos.z
				local d0 = math.sqrt(dx0 * dx0 + dz0 * dz0)
				if d0 >= minD then
					continue
				end
				local dx = dx0
				local dz = dz0
				if d0 < 1e-6 then
					-- Точка совпала с позицией — детерминированный отпор к своим воротам.
					dx = if p.teamId == 0 then -1 else 1
					dz = 0
				end
				local n = math.sqrt(dx * dx + dz * dz)
				p.pos.x = pos.x + (dx / n) * minD
				p.pos.z = pos.z + (dz / n) * minD
				clampPlayerPos(p, rc.halfX, rc.halfZ, rc.clampMargin)
				p.teleportSeq = nextS.teleportSeq
			end
		end
		--3) Taker: designated по типу рестарта.
		local taker = pickRestartTaker(nextS.players, kind, team, pos)
		if taker ~= nil then
			taker.pos = {
				x = pos.x,
				y = 0,
				z = pos.z,
			}
			taker.vel = zero()
			taker.animState = "idle"
			taker.animPhase = 0
			taker.teleportSeq = nextS.teleportSeq
			clampPlayerPos(taker, rc.halfX, rc.halfZ, rc.clampMargin)
		end
		--4) Held-старт у вводящей команды (мяч у тейкера; фриз-фаза «замораживает» игроков).
		nextS.ball = {
			pos = if taker ~= nil then {
				x = taker.pos.x,
				y = rc.ballRadius,
				z = taker.pos.z,
			} else {
				x = pos.x,
				y = rc.ballRadius,
				z = pos.z,
			},
			vel = zero(),
			spin = zero(),
			state = if taker ~= nil then "held" else "free",
			ownerId = if taker ~= nil then taker.id else nil,
			lastTouchTeamId = team,
			passTargetId = nil,
			rehitLockTicks = 0,
			sleeping = false,
			sleepTicks = 0,
		}
		nextS.lastTouchPlayerId = if taker ~= nil then taker.id else nil
		nextS.restart = {
			kind = kind,
			team = team,
			pos = {
				x = pos.x,
				y = pos.y,
				z = pos.z,
			},
			takerId = if taker ~= nil then taker.id else nil,
		}
		nextS.phase = "kickoff"
		nextS.phaseTicks = 1
		nextS.teleported = true
	end
end
--* R3.1: тейкер — GK для goal_kick (ближайший вратарь), иначе ближайший к точке ввода (tie → первый, id по возрастанию). 
function pickRestartTaker(players, kind, team, pos)
	if kind == "goal_kick" then
		local gk
		local bestG = math.huge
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
				if p.teamId ~= team or p.role ~= "GK" then
					continue
				end
				local d = dist2D(p.pos, pos)
				if d < bestG then
					bestG = d
					gk = p
				end
			end
		end
		if gk ~= nil then
			return gk
		end
	end
	local best
	local bestD = math.huge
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
			if p.teamId ~= team then
				continue
			end
			local d = dist2D(p.pos, pos)
			if d < bestD then
				bestD = d
				best = p
			end
		end
	end
	return best
end
function sanitizeState(s, rc)
	local checkVec = function(v)
		return {
			x = if math.isfinite(v.x) then v.x else 0,
			y = if math.isfinite(v.y) then v.y else rc.ballRadius,
			z = if math.isfinite(v.z) then v.z else 0,
		}
	end
	s.ball.pos = checkVec(s.ball.pos)
	s.ball.vel = checkVec(s.ball.vel)
	s.ball.spin = checkVec(s.ball.spin)
	if s.ball.pos.y < rc.ballRadius then
		s.ball.pos.y = rc.ballRadius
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
			if not (i < #s.players) then
				break
			end
			local p = s.players[i + 1]
			p.pos = checkVec(p.pos)
			p.vel = checkVec(p.vel)
			if p.pos.y < 0 then
				p.pos.y = 0
			end
			p.yaw = if math.isfinite(p.yaw) then p.yaw else 0
			p.stamina = if math.isfinite(p.stamina) then clamp(p.stamina, 0, 1) else 1
			p.animPhase = if math.isfinite(p.animPhase) then p.animPhase else 0
		end
	end
	-- R3.1: санитизация рестарта (позиция finite, команды0/1).
	s.restart.pos = checkVec(s.restart.pos)
	if s.restart.team ~= 0 and s.restart.team ~= 1 then
		s.restart.team = 0
	end
	if s.initialKickoffTeam ~= 0 and s.initialKickoffTeam ~= 1 then
		s.initialKickoffTeam = 0
	end
end
--* Функциональная обёртка для одного тика (создаёт новый экземпляр защитной системы). 
local function stepMatch(cfg, state, cmds, moves)
	return MatchSim.new(cfg):step(state, cmds, moves)
end
local Match = {
	MatchSim = MatchSim,
	createMatchState = createMatchState,
	createMatch = createMatch,
	toMatchSnapshot = toMatchSnapshot,
	stepMatch = stepMatch,
	botTick = botTick,
	hashMatchState = hashMatchState,
}
return {
	resolveMatchConfig = resolveMatchConfig,
	withHalfAttackDir = withHalfAttackDir,
	findPlayerById = findPlayerById,
	dist2D = dist2D,
	createMatchState = createMatchState,
	createMatch = createMatch,
	toMatchSnapshot = toMatchSnapshot,
	hashMatchState = hashMatchState,
	stateFingerprint = stateFingerprint,
	stepMatch = stepMatch,
	botTick = botTick,
	MatchSim = MatchSim,
	Match = Match,
}
