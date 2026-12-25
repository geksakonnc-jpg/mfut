-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local objectKeys = _luau.objectKeys
local isArray = _luau.isArray
local strEndsWith = _luau.strEndsWith
-- stats/StatResolver.ts — M04: Stat & Preset Engine (чистое детерминированное ядро, TS strict).
--
-- Назначение: один раз при инициализации матча "запекает" 20 статов игрока + роль + traits +
-- control/tempo-пресеты в плоский кэш готовых физических чисел (м/с, м/с², Н, рад/с, с).
-- MatchSim в рантайме читает ТОЛЬКО числа из CachedPlayerPhysics — никаких S(X)^gamma на ходу.
--
-- Инварианты ядра (проверяются lint:core): без BigInt/Set/Map/RegExp/Date/math.random/DOM/движков;
-- контейнеры — только Record<string, T> и массивы; все числа — из config/*.json (иначе RangeError).
local _configAccess = TS.import(script, game:GetService("ReplicatedStorage"), "core", "config", "configAccess")
local cfgObject = _configAccess.cfgObject
local cfgNumber = _configAccess.cfgNumber
local cfgNumberArray = _configAccess.cfgNumberArray
local cfgRequireNumber = _configAccess.cfgRequireNumber
local _mathx = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "mathx")
local clamp = _mathx.clamp
local clamp01 = _mathx.clamp01
-- ─────────────────────────────── Вход ───────────────────────────────
--* Роль игрока (совпадает с RoleId контракта; "GK" — вратарь). 
--* 20 статов игрока (имена — канон из player.json.stats.blocks). Числа в 1..99. 
--[[
	*
	 * Спецификация игрока для бакинга. Не содержит formatId/rule_set (профиль от них не зависит —
	 * форматы живут в M08/M09).
	 
]]
--* Пресет управления команды. 
--* Пресет темпа матча. 
--* Стадион (id пресета) + погода (id пресета) — влияют на трение/глушение через множители. 
--* Флаги (все false в MVP); передаются для будущих хуков, ядро их не умножает на магию. 
-- ─────────────────────────────── Выход: плоский кэш ───────────────────────────────
--* Модель omega_max(v) = base_deg_s / (1 + (v / v_ref)^exp), рад/с. 
--* Плоский кэш физики игрока (готовые числа для M05/M06/M08). 
-- ─────────────────────────────── Скалирование ───────────────────────────────
--* Нормализованный stat t = (stat - 1) / 98 (канон для статов без attributes-входа). 
local function statT(stat)
	return (clamp(stat, 1, 99) - 1) / 98
end
--* Кривая стата: base + range * t^gamma (канон S(X)). Применяется ТОЛЬКО при бакинге. 
local function statCurve(stat, base, range, gamma)
	local t = statT(stat)
	return base + range * math.pow(t, gamma)
end
--* Проверка/кламп статов в 1..99. Возвращает очищенную копию (или null при пустых). 
local function sanitizeStats(stats, statNames)
	local out = {}
	for _, name in statNames do
		local raw = stats[name]
		if not (type(raw) == "number") or not math.isfinite(raw) then
			error("statResolver: отсутствует или не число stat " .. name)
		end
		out[name] = clamp(raw, 1, 99)
	end
	return out
end
--* Достаёт traits-эффекты как Record<string, number> из gameplay.roles_and_traits.traits[id].effects. 
local function traitEffects(cfg, traitIds)
	local acc = {}
	local raw = (cfg.gameplay)
	local rolesAndTraits = cfgObject(raw.roles_and_traits)
	local traitsObj = cfgObject(if rolesAndTraits then rolesAndTraits.traits else nil)
	if not traitsObj then
		return acc
	end
	for _, id in traitIds do
		local t = cfgObject(traitsObj[id])
		if not t then
			continue
		end
		local effects = cfgObject(t.effects)
		if not effects then
			continue
		end
		for _1, key in objectKeys(effects) do
			local n = cfgNumber(effects[key])
			if n ~= nil then
				local _condition = acc[key]
				if _condition == nil then
					_condition = 1
				end
				acc[key] = _condition * (if strEndsWith(key, "_add") or strEndsWith(key, "_restore") then 0 else 1) + n
			end
		end
	end
	return acc
end
-- ─────────────────────────────── Главная функция ───────────────────────────────
--[[
	*
	 * Запекает PlayerSpec в CachedPlayerPhysics. Все кривые/множители применяются один раз здесь;
	 * результат — плоский кэш готовых чисел. Детерминирована (без RNG/времени).
	 
]]
local weakFootMultiplier
local function bakePlayerProfile(cfg, playerSpec, controlPreset, tempo, env, featureFlags)
	local _ = featureFlags
	local _1 = nil
	-- ── Сырые секции конфига ──
	local gameplay = cfg.gameplay
	local playerRaw = cfg.player
	local statScaling = cfgObject(gameplay.stat_scaling)
	local attributes = cfgObject(if statScaling then statScaling.attributes else nil)
	local ballAssistScaling = cfgObject(if statScaling then statScaling.ball_assist_scaling else nil)
	local rolesAndTraits = cfgObject(gameplay.roles_and_traits)
	local roles = cfgObject(if rolesAndTraits then rolesAndTraits.roles else nil)
	local traits = cfgObject(if rolesAndTraits then rolesAndTraits.traits else nil)
	local hardCaps = cfgObject(if rolesAndTraits then rolesAndTraits.hard_caps else nil)
	local presets = cfgObject(gameplay.gameplay_presets)
	local controlPresets = cfgObject(if presets then presets.control_presets else nil)
	local tempoPresets = cfgObject(if presets then presets.tempo_presets else nil)
	local control = cfgObject(if controlPresets then controlPresets[controlPreset] else nil)
	local tempoPreset = cfgObject(if tempoPresets then tempoPresets[tempo] else nil)
	local ballAssist = cfgObject(if control then control.ball_assist else nil)
	-- ── Справочные базы player.json (дефолтный пресет; НЕ магия — из cfg) ──
	local statsObj = cfgObject(playerRaw.stats)
	local defaultStats = cfgObject(if statsObj then statsObj.default else nil)
	local refDefaults = cfgObject(playerRaw._reference_defaults)
	local speedsRef = cfgObject(if refDefaults then refDefaults.speeds else nil)
	local accelRef = cfgObject(if refDefaults then refDefaults.accel else nil)
	local decelRef = cfgObject(if refDefaults then refDefaults.decel else nil)
	local omegaRef = cfgObject(if refDefaults then refDefaults.omega else nil)
	local staminaRef = cfgObject(if refDefaults then refDefaults.stamina else nil)
	local kickRef = cfgObject(if refDefaults then refDefaults.kick else nil)
	local dribbleRaw = cfgObject(playerRaw.dribble)
	local gkRaw = cfgObject(playerRaw.gk)
	local passRaw = cfgObject(playerRaw.pass)
	-- ── Список 20 статов (из player.json.stats.blocks, сведён в массив) ──
	local statNames = {}
	local blocks = cfgObject(if statsObj then statsObj.blocks else nil)
	if blocks then
		for _2, blockKey in objectKeys(blocks) do
			local arr = blocks[blockKey]
			if isArray(arr) then
				for _3, name in arr do
					if type(name) == "string" and (table.find(statNames, name) or 0) - 1 < 0 then
						table.insert(statNames, name)
					end
				end
			end
		end
	end
	local stats = sanitizeStats(playerSpec.stats, if #statNames > 0 then statNames else objectKeys(playerSpec.stats))
	local defaultStat = function(name)
		local _result
		if defaultStats then
			local _condition = cfgNumber(defaultStats[name])
			if _condition == nil then
				_condition = 75
			end
			_result = _condition
		else
			_result = 75
		end
		return _result
	end
	local s = function(name)
		local _arg0 = stats[name]
		return if type(_arg0) == "number" then stats[name] else defaultStat(name)
	end
	-- ── Ключевые константы скалирования ──
	local gamma = cfgRequireNumber(statScaling, "stat_curve_gamma", "gameplay.stat_scaling")
	local hardCapVMax = cfgRequireNumber(hardCaps, "max_sprint_speed_mps", "gameplay.roles_and_traits.hard_caps")
	local hardCapDamping = cfgRequireNumber(hardCaps, "max_first_touch_damping", "gameplay.roles_and_traits.hard_caps")
	local hardCapMassMult = cfgRequireNumber(hardCaps, "max_effective_mass_mult", "gameplay.roles_and_traits.hard_caps")
	local minShotSpread = cfgRequireNumber(hardCaps, "min_shot_spread_deg", "gameplay.roles_and_traits.hard_caps")
	-- ── Attributes-входы (gameplay.stat_scaling.attributes.*) ──
	local attr = function(name)
		local a = cfgObject(if attributes then attributes[name] else nil)
		if not a then
			return nil
		end
		local base = cfgNumber(a.base)
		local range = cfgNumber(a.range)
		if base == nil or range == nil then
			return nil
		end
		return {
			base = base,
			range = range,
		}
	end
	-- ── Базовые скорости (справочные) ──
	local baseWalk = cfgRequireNumber(speedsRef, "walk", "player._reference_defaults.speeds")
	local baseJog = cfgRequireNumber(speedsRef, "jog", "player._reference_defaults.speeds")
	local baseRun = cfgRequireNumber(speedsRef, "run", "player._reference_defaults.speeds")
	local baseSprint = cfgRequireNumber(speedsRef, "sprint", "player._reference_defaults.speeds")
	local baseSprintMax = cfgRequireNumber(speedsRef, "sprint_max", "player._reference_defaults.speeds")
	-- ── sprint_speed: attributes-вход побеждает справочную базу ──
	local sprintAttr = attr("sprint_speed")
	local sprintRaw = if sprintAttr then statCurve(s(if sprintAttr then "sprint_speed" else "sprint_speed"), sprintAttr.base, sprintAttr.range, gamma) else baseSprintMax
	-- ── role / trait множители на физические выходы ──
	local multSprint = 1
	local multAccel = 1
	local multStaminaDrain = 1
	local multEffectiveMass = 1
	local multStability = 1
	local multTurnAccel = 1
	local multPassSpread = 1
	local multFirstTouch = 1
	local multShotSpread = 1
	local multShotPower = 1
	local multJumping = 1
	-- role stat_mults (по preferredRoles)
	for _2, roleId in playerSpec.preferredRoles do
		local r = cfgObject(if roles then roles[roleId] else nil)
		local m = cfgObject(if r then r.stat_mults else nil)
		if not m then
			continue
		end
		local g = function(k)
			return cfgNumber(m[k])
		end
		local ms = g("sprint_speed")
		if ms ~= nil then
			multSprint *= ms
		end
		local ma = g("acceleration")
		if ma ~= nil then
			multAccel *= ma
		end
		local md = g("stamina_drain")
		if md ~= nil then
			multStaminaDrain *= md
		end
		local me = g("effective_mass")
		if me ~= nil then
			multEffectiveMass *= me
		end
		local mst = g("stability")
		if mst ~= nil then
			multStability *= mst
		end
		local mt = g("turn_accel")
		if mt ~= nil then
			multTurnAccel *= mt
		end
		local mp = g("pass_spread")
		if mp ~= nil then
			multPassSpread *= mp
		end
		local mf = g("first_touch_damping")
		if mf ~= nil then
			multFirstTouch *= mf
		end
		local msh = g("shot_spread")
		if msh ~= nil then
			multShotSpread *= msh
		end
		local msp = g("shot_power")
		if msp ~= nil then
			multShotPower *= msp
		end
		local mj = g("jumping")
		if mj ~= nil then
			multJumping *= mj
		end
	end
	-- traits effects (числовые эффекты на физику)
	local tEff = traitEffects(cfg, playerSpec.traits)
	local tGet = function(k, def)
		local _condition = cfgNumber(tEff[k])
		if _condition == nil then
			_condition = def
		end
		return _condition
	end
	local effectiveMassTrait = tGet("effective_mass_mult", 1)
	local stabilityTrait = tGet("stability_mult", 1)
	local firstTouchAdd = tGet("first_touch_damping_add", 0)
	local firstTouchDampingTraitMult = tGet("first_touch_damping_mult", 1)
	local turnSlipAdd = tGet("turn_slip_angle_add_deg", 0)
	local driftSlipMult = tGet("drift_slip_mult", 1)
	local magnusSpinMult = tGet("magnus_spin_mult", 1)
	local shotSpreadMult = tGet("shot_spread_mult", 1)
	local clearSpeedMult = tGet("clear_speed_mult", 1)
	local pushImpulseMult = tGet("push_impulse_mult", 1)
	local fatiguePenaltyMult = tGet("fatigue_penalty_mult", 1)
	-- ── tempo множители ──
	local tempoSpeedMult = cfgRequireNumber(tempoPreset, "player_speed_mult", "gameplay.gameplay_presets.tempo_presets." .. tempo)
	local tempoStaminaDrainMult = cfgRequireNumber(tempoPreset, "stamina_drain_mult", "gameplay.gameplay_presets.tempo_presets." .. tempo)
	-- ── Скорости (с role/trait/tempo множителями и hard cap) ──
	local sprintScaled = sprintRaw * multSprint * tempoSpeedMult
	local v_max = math.min(sprintScaled, hardCapVMax)
	-- интерполяция остальных гейтов от базы к v_max
	local v_walk = baseWalk * tempoSpeedMult
	local v_jog = baseJog * tempoSpeedMult
	local v_run = baseRun * tempoSpeedMult
	local v_sprint = math.min(baseSprint * multSprint * tempoSpeedMult, v_max)
	-- ── Ускорение/замедление ──
	local accelAttr = attr("acceleration")
	local a0 = (if accelAttr then statCurve(s("acceleration"), accelAttr.base, accelAttr.range, gamma) else cfgRequireNumber(accelRef, "sprint", "player._reference_defaults.accel")) * multAccel
	local brakeMultBase = cfgRequireNumber(decelRef, "brake_mult", "player._reference_defaults.decel")
	local sprintBrakeMult = cfgRequireNumber(cfgObject(if control then control.player_inertia else nil), "sprint_braking_decel_mult", "gameplay.gameplay_presets.control_presets." .. controlPreset .. ".player_inertia")
	local decel = cfgRequireNumber(decelRef, "sprint", "player._reference_defaults.decel") * sprintBrakeMult
	local brake_mult = brakeMultBase * sprintBrakeMult
	local aLatBase = cfgRequireNumber(refDefaults, "a_lat", "player._reference_defaults")
	local agilityAttr = attr("agility")
	local agilityMult = if agilityAttr then statCurve(s("agility"), agilityAttr.base, agilityAttr.range, gamma) else 1
	local a_lat = aLatBase * agilityMult
	local strafeRef = cfgObject(if refDefaults then refDefaults.strafe else nil)
	local backpedalRef = cfgObject(if refDefaults then refDefaults.backpedal else nil)
	local strafe_mult = cfgRequireNumber(strafeRef, "run", "player._reference_defaults.strafe")
	local backpedal_mult = cfgRequireNumber(backpedalRef, "run", "player._reference_defaults.backpedal")
	local omega = {
		base_deg_s = cfgRequireNumber(omegaRef, "base_deg_s", "player._reference_defaults.omega") * multTurnAccel,
		v_ref = cfgRequireNumber(omegaRef, "v_ref", "player._reference_defaults.omega"),
		exp = cfgRequireNumber(omegaRef, "exp", "player._reference_defaults.omega"),
	}
	-- ── Stamina ──
	local staminaAttr = attr("stamina")
	local drainMultBase = if staminaAttr then statCurve(s("stamina"), staminaAttr.base, staminaAttr.range, gamma) else 1
	local drainMult = drainMultBase * multStaminaDrain * tempoStaminaDrainMult
	local staminaMax = cfgRequireNumber(staminaRef, "max", "player._reference_defaults.stamina")
	local regenArr = cfgNumberArray(if staminaRef then staminaRef.regen else nil)
	local drainSprint = cfgRequireNumber(staminaRef, "drain_sprint", "player._reference_defaults.stamina") * drainMult
	local drainRun = cfgRequireNumber(staminaRef, "drain_run", "player._reference_defaults.stamina") * drainMult
	local drainJog = cfgRequireNumber(staminaRef, "drain_jog", "player._reference_defaults.stamina") * drainMult
	local fatigueThreshold = cfgRequireNumber(statScaling, "fatigue_threshold", "gameplay.stat_scaling")
	local fatigueMaxPenalty = cfgRequireNumber(statScaling, "fatigue_max_penalty", "gameplay.stat_scaling") * fatiguePenaltyMult
	-- ── Dribble / первое касание (ball_assist из control_presets) ──
	local magnetForceCfg = cfgRequireNumber(ballAssist, "dribble_magnet_force", "gameplay.gameplay_presets.control_presets." .. controlPreset .. ".ball_assist")
	-- pro → 0.0 независимо от stat (контракт DoD #3): сила магнита принудительно нулевая.
	local magnet_force = if controlPreset == "pro" then 0.0 else magnetForceCfg
	local leash_radius = cfgRequireNumber(ballAssist, "dribble_leash_radius_m", "gameplay.gameplay_presets.control_presets." .. controlPreset .. ".ball_assist")
	local target_offset = cfgRequireNumber(ballAssist, "dribble_target_offset_m", "gameplay.gameplay_presets.control_presets." .. controlPreset .. ".ball_assist")
	local dampingCfg = cfgRequireNumber(ballAssist, "first_touch_damping", "gameplay.gameplay_presets.control_presets." .. controlPreset .. ".ball_assist")
	local firstTouchStatWeight = cfgRequireNumber(ballAssistScaling, "first_touch_stat_weight", "gameplay.stat_scaling.ball_assist_scaling")
	local firstTouchShieldBonus = cfgRequireNumber(ballAssistScaling, "first_touch_shield_bonus", "gameplay.stat_scaling.ball_assist_scaling")
	local firstTouchStat = (s("ball_control") - 1) / 98
	local first_touch_damping = dampingCfg + (firstTouchStat * firstTouchStatWeight) * firstTouchShieldBonus
	first_touch_damping = first_touch_damping * firstTouchDampingTraitMult * multFirstTouch + firstTouchAdd
	first_touch_damping = math.min(first_touch_damping, hardCapDamping)
	local turn_slip_angle_deg = cfgRequireNumber(ballAssist, "turn_slip_angle_deg", "gameplay.gameplay_presets.control_presets." .. controlPreset .. ".ball_assist") + turnSlipAdd
	local turn_slip_speed_threshold = cfgRequireNumber(ballAssist, "turn_slip_speed_threshold_mps", "gameplay.gameplay_presets.control_presets." .. controlPreset .. ".ball_assist")
	local slip_cooldown_s = cfgRequireNumber(ballAssist, "slip_cooldown_sec", "gameplay.gameplay_presets.control_presets." .. controlPreset .. ".ball_assist")
	local lose_dist = cfgRequireNumber(dribbleRaw, "lose_dist", "player.dribble")
	local knockOnArr = cfgNumberArray(if dribbleRaw then dribbleRaw.knock_on_speed else nil)
	local _condition = knockOnArr[1]
	if _condition == nil then
		_condition = 8.5
	end
	local knock_on_speed_min = _condition
	local _condition_1 = knockOnArr[2]
	if _condition_1 == nil then
		_condition_1 = 11.5
	end
	local knock_on_speed_max = _condition_1
	local trap_max_rel_speed = cfgRequireNumber(dribbleRaw, "trap_max_rel_speed", "player.dribble")
	-- ── Kick / shot ──
	local shotPowerAttr = attr("shot_power")
	local vBallMaxCfg = cfgRequireNumber(kickRef, "v_ball_max", "player._reference_defaults.kick")
	local vBallMult = cfgRequireNumber(kickRef, "v_ball_mult", "player._reference_defaults.kick")
	local v_ball_max = if shotPowerAttr then statCurve(s("shot_power"), shotPowerAttr.base, shotPowerAttr.range, gamma) * multShotPower else vBallMaxCfg * multShotPower
	local u_foot_max = v_ball_max / vBallMult
	local sigmaAngleArr = cfgNumberArray(if kickRef then kickRef.sigma_angle_deg else nil)
	local finishingAttr = attr("finishing")
	local _result
	if finishingAttr then
		_result = statCurve(s("finishing"), finishingAttr.base, finishingAttr.range, gamma)
	else
		local _condition_2 = sigmaAngleArr[2]
		if _condition_2 == nil then
			_condition_2 = 6
		end
		_result = _condition_2
	end
	local sigmaAngleBase = _result
	local sigma_angle_deg = math.max(sigmaAngleBase * multShotSpread * shotSpreadMult, minShotSpread)
	local sigma_v = cfgRequireNumber(kickRef, "sigma_v", "player._reference_defaults.kick")
	local curveAttr = attr("curve")
	local curveBase = cfgRequireNumber(kickRef, "k_spin", "player._reference_defaults.kick")
	local curve_rad_s = (if curveAttr then statCurve(s("curve"), curveAttr.base, curveAttr.range, gamma) else curveBase) * magnusSpinMult
	-- ── Pass ──
	local passSpeedArr = cfgNumberArray(if passRaw then passRaw.speed else nil)
	local _condition_2 = passSpeedArr[1]
	if _condition_2 == nil then
		_condition_2 = 6.5
	end
	local pass_speed_min = _condition_2
	local _condition_3 = passSpeedArr[2]
	if _condition_3 == nil then
		_condition_3 = 16
	end
	local pass_speed_max = _condition_3
	local assistPass = cfgObject(playerRaw.assist_pass)
	local coneDeg = cfgObject(if assistPass then assistPass.cone_deg else nil)
	local pass_cone_deg = (cfgRequireNumber(coneDeg, "ground", "player.assist_pass.cone_deg") * multPassSpread)
	local dmax = cfgObject(if assistPass then assistPass.dmax else nil)
	local pass_dmax = cfgRequireNumber(dmax, "ground", "player.assist_pass.dmax")
	-- ── Масса / эффективная масса ──
	local strengthAttr = attr("strength")
	local strengthMult = if strengthAttr then statCurve(s("strength"), strengthAttr.base, strengthAttr.range, gamma) else 1
	local massBase = cfgRequireNumber(playerRaw, "mass", "player")
	local gkMassBase = cfgRequireNumber(playerRaw, "gk_mass", "player")
	local mass = (if playerSpec.role == "GK" then gkMassBase else massBase) * strengthMult
	local collisionPhysics = cfgObject((cfg.gameplay).collision_physics)
	local effMassScaling = cfgObject(if collisionPhysics then collisionPhysics.effective_mass_scaling else nil)
	local effMassBase = cfgRequireNumber(effMassScaling, "base_mult", "gameplay.collision_physics.effective_mass_scaling")
	local effMassStrengthWeight = cfgRequireNumber(effMassScaling, "strength_weight", "gameplay.collision_physics.effective_mass_scaling")
	local effective_mass_mult = effMassBase + strengthMult * effMassStrengthWeight
	effective_mass_mult *= multEffectiveMass * effectiveMassTrait * stabilityTrait
	effective_mass_mult = math.min(effective_mass_mult, hardCapMassMult)
	-- ── GK ──
	local reactRange = cfgNumberArray(if gkRaw then gkRaw.react_range else nil)
	local reactBase = cfgRequireNumber(gkRaw, "react_s", "player.gk")
	local gkReflexAttr = attr("gk_reflexes")
	local react_s = if gkReflexAttr then statCurve(s("gk_reflexes"), gkReflexAttr.base, gkReflexAttr.range, gamma) else reactBase
	local reach_max = cfgRequireNumber(gkRaw, "reach_max", "player.gk")
	local catch_speed = cfgRequireNumber(gkRaw, "catch_speed", "player.gk")
	local parry_speed = cfgRequireNumber(gkRaw, "parry_speed", "player.gk")
	local diveSpeedArr = cfgNumberArray(if gkRaw then gkRaw.dive_speed else nil)
	local _condition_4 = diveSpeedArr[2]
	if _condition_4 == nil then
		_condition_4 = 6.8
	end
	local dive_speed = _condition_4
	-- ── Слабая нога ──
	local weakFootMult = weakFootMultiplier(cfg, playerSpec.preferredFoot, playerSpec.weakFoot)
	local _object = {
		v_walk = v_walk,
		v_jog = v_jog,
		v_run = v_run,
		v_sprint = v_sprint,
		v_max = v_max,
		a0 = a0,
		decel = decel,
		brake_mult = brake_mult,
		a_lat = a_lat,
		strafe_mult = strafe_mult,
		backpedal_mult = backpedal_mult,
		omega = omega,
		stamina_max = staminaMax,
		drain_sprint = drainSprint,
		drain_run = drainRun,
		drain_jog = drainJog,
	}
	local _left = "regen_low"
	local _condition_5 = regenArr[1]
	if _condition_5 == nil then
		_condition_5 = 0.8
	end
	_object[_left] = _condition_5
	local _left_1 = "regen_high"
	local _condition_6 = regenArr[2]
	if _condition_6 == nil then
		_condition_6 = 2.5
	end
	_object[_left_1] = _condition_6
	_object.sprint_low = cfgRequireNumber(staminaRef, "sprint_low", "player._reference_defaults.stamina")
	_object.sprint_low_mult = cfgRequireNumber(staminaRef, "sprint_low_mult", "player._reference_defaults.stamina")
	_object.fatigue_threshold = fatigueThreshold
	_object.fatigue_max_penalty = fatigueMaxPenalty
	_object.magnet_force = magnet_force
	_object.leash_radius = leash_radius
	_object.target_offset = target_offset
	_object.first_touch_damping = first_touch_damping
	_object.turn_slip_angle_deg = turn_slip_angle_deg
	_object.turn_slip_speed_threshold = turn_slip_speed_threshold
	_object.slip_cooldown_s = slip_cooldown_s
	_object.lose_dist = lose_dist
	_object.knock_on_speed_min = knock_on_speed_min
	_object.knock_on_speed_max = knock_on_speed_max
	_object.trap_max_rel_speed = trap_max_rel_speed
	_object.u_foot_max = u_foot_max
	_object.v_ball_max = v_ball_max
	_object.v_ball_mult = vBallMult
	_object.sigma_angle_deg = sigma_angle_deg
	_object.sigma_v = sigma_v
	_object.curve_rad_s = curve_rad_s
	_object.pass_speed_min = pass_speed_min
	_object.pass_speed_max = pass_speed_max
	_object.pass_cone_deg = pass_cone_deg
	_object.pass_dmax = pass_dmax
	_object.mass = mass
	_object.effective_mass_mult = effective_mass_mult
	_object.react_s = react_s
	_object.reach_max = reach_max
	_object.catch_speed = catch_speed
	_object.parry_speed = parry_speed
	_object.dive_speed = dive_speed
	_object.weak_foot_mult = weakFootMult
	return _object
end
-- ─────────────────────────────── Слабая нога ───────────────────────────────
--* Множитель слабой ноги: [0]=pass, [1]=shot из player.json.stats.foot.weak_foot_penalty. 
function weakFootMultiplier(cfg, preferredFoot, weakFoot)
	if preferredFoot == "both" or weakFoot >= 5 then
		return 1
	end
	local statsObj = cfgObject((cfg.player).stats)
	local foot = cfgObject(if statsObj then statsObj.foot else nil)
	local penalty = cfgObject(if foot then foot.weak_foot_penalty else nil)
	local key = tostring(math.max(1, math.min(5, math.floor(weakFoot))))
	local arr = cfgNumberArray(if penalty then penalty[key] else nil)
	local _condition = arr[2]
	if _condition == nil then
		_condition = 1
	end
	return _condition
end
--* Множитель для пасов слабой ногой (отдельный вызов, [0] = pass). 
local function weakFootPassMultiplier(cfg, preferredFoot, weakFoot)
	if preferredFoot == "both" or weakFoot >= 5 then
		return 1
	end
	local statsObj = cfgObject((cfg.player).stats)
	local foot = cfgObject(if statsObj then statsObj.foot else nil)
	local penalty = cfgObject(if foot then foot.weak_foot_penalty else nil)
	local key = tostring(math.max(1, math.min(5, math.floor(weakFoot))))
	local arr = cfgNumberArray(if penalty then penalty[key] else nil)
	local _condition = arr[1]
	if _condition == nil then
		_condition = 1
	end
	return _condition
end
return {
	bakePlayerProfile = bakePlayerProfile,
	weakFootMultiplier = weakFootMultiplier,
	weakFootPassMultiplier = weakFootPassMultiplier,
	clamp01 = clamp01,
}
