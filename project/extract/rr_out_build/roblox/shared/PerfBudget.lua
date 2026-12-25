-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/shared/PerfBudget.ts — эффективные бюджеты качества H10.6 из qualityPresets/perfBudgets.
-- Все лимиты — из токенов; шаги авто-деградации (steps) уменьшают бюджет производными долями
-- (доля выводится из числа шагов данного типа в токене, без числовых литералов лимитов).
-- Кросс-платформенный модуль (Node/Vitest + roblox-ts).
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local arraySlice = _luau.arraySlice
local strStartsWith = _luau.strStartsWith
local _QualityPresets = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "QualityPresets")
local getPerfBudgets = _QualityPresets.getPerfBudgets
local getQualityPreset = _QualityPresets.getQualityPreset
local getQualityProfiles = _QualityPresets.getQualityProfiles
local isMobilePlatform = _QualityPresets.isMobilePlatform
local STEP_PREFIX_PARTICLES = "reduce_particles"
local STEP_PREFIX_SHADOWS = "reduce_shadows"
local STEP_PREFIX_LOD = "reduce_lod"
local STEP_PREFIX_CROWD = "reduce_crowd"
local STEP_DISABLE_CROWD = "disable_crowd"
local function countSteps(steps, prefix)
	local count = 0
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #steps) then
				break
			end
			if strStartsWith(steps[i + 1], prefix) then
				count += 1
			end
		end
	end
	return count
end
local function countApplied(applied, prefix)
	local count = 0
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #applied) then
				break
			end
			if strStartsWith(applied[i + 1], prefix) then
				count += 1
			end
		end
	end
	return count
end
local function hasAppliedExact(applied, step)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #applied) then
				break
			end
			if applied[i + 1] == step then
				return true
			end
		end
	end
	return false
end
--[[
	*
	 * Доля бюджета после шагов деградации: totalSteps — число шагов данного типа в токене,
	 * appliedCount — сколько уже применено. Доля = (осталось + 1) / (total + 1):
	 * при 1 шаге и его применении — половина бюджета; при 0 шагов — 1 (без изменений).
	 
]]
local function degradationRatio(totalSteps, appliedCount)
	if totalSteps <= 0 then
		return 1
	end
	local remaining = totalSteps - appliedCount
	if remaining < 0 then
		remaining = 0
	end
	return (remaining + 1) / (totalSteps + 1)
end
local function resolvePreset(profile)
	local direct = getQualityPreset(profile)
	if direct ~= nil then
		return direct
	end
	local profiles = getQualityProfiles()
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #profiles) then
				break
			end
			local p = getQualityPreset(profiles[i + 1])
			if p ~= nil then
				return p
			end
		end
	end
	error("qualityPresets is empty")
end
--* Эффективный бюджет профиля с учётом шагов деградации и mobileRestrictions. 
local function resolveEffectiveBudget(profile, appliedSteps, platform)
	if appliedSteps == nil then
		appliedSteps = {}
	end
	local preset = resolvePreset(profile)
	local perf = getPerfBudgets()
	local steps = perf.autoDegrade.steps
	local particlesTotal = countSteps(steps, STEP_PREFIX_PARTICLES)
	local particlesApplied = countApplied(appliedSteps, STEP_PREFIX_PARTICLES)
	local particlesRatio = degradationRatio(particlesTotal, particlesApplied)
	local shadowsTotal = countSteps(steps, STEP_PREFIX_SHADOWS)
	local shadowsApplied = countApplied(appliedSteps, STEP_PREFIX_SHADOWS)
	local shadowsRatio = degradationRatio(shadowsTotal, shadowsApplied)
	local lodTotal = countSteps(steps, STEP_PREFIX_LOD)
	local lodApplied = countApplied(appliedSteps, STEP_PREFIX_LOD)
	local lodRatio = degradationRatio(lodTotal, lodApplied)
	local crowdTotal = countSteps(steps, STEP_PREFIX_CROWD)
	local crowdApplied = countApplied(appliedSteps, STEP_PREFIX_CROWD)
	local crowdRatio = degradationRatio(crowdTotal, crowdApplied)
	local maxParticles = math.min(preset.maxParticles, perf.maxParticles)
	maxParticles = math.floor(maxParticles * particlesRatio)
	local shadowSources = math.min(preset.shadowSources, perf.maxShadowSources)
	shadowSources = math.floor(shadowSources * shadowsRatio)
	local maxCrowdObjects = math.min(preset.maxCrowdObjects, perf.maxCrowdObjects)
	maxCrowdObjects = math.floor(maxCrowdObjects * crowdRatio)
	local crowdEnabled = preset.crowdEnabled
	if hasAppliedExact(appliedSteps, STEP_DISABLE_CROWD) then
		crowdEnabled = false
	end
	local drawDistanceM = math.min(preset.drawDistanceM, perf.maxDrawDistanceM)
	local lodDistanceM = math.min(preset.lodDistanceM, perf.lodDistanceM)
	lodDistanceM = lodDistanceM * lodRatio
	local rainMaxParticles = math.min(preset.rainMaxParticles, perf.maxParticles)
	local snowMaxParticles = math.min(preset.snowMaxParticles, perf.maxParticles)
	local maxSimultaneousSounds = math.min(preset.maxSimultaneousSounds, perf.maxSimultaneousSounds)
	local postProcessing = preset.postProcessing
	local reflections = preset.reflections
	local highShadows = preset.highShadows
	local commentatorVoice = preset.commentatorVoice
	local customAssets = preset.customAssets
	if platform ~= nil and isMobilePlatform(platform) then
		local mr = perf.mobileRestrictions
		highShadows = false
		postProcessing = false
		commentatorVoice = false
		customAssets = false
		maxCrowdObjects = math.min(maxCrowdObjects, mr.maxCrowdObjects)
		rainMaxParticles = math.min(rainMaxParticles, mr.rainSnowMaxParticles, perf.mobileRainMaxParticles)
		snowMaxParticles = math.min(snowMaxParticles, mr.rainSnowMaxParticles, perf.mobileSnowMaxParticles)
	end
	-- Бюджеты не могут превышать perfBudgets.* ни при каких обстоятельствах.
	maxParticles = math.min(maxParticles, perf.maxParticles)
	shadowSources = math.min(shadowSources, perf.maxShadowSources)
	maxCrowdObjects = math.min(maxCrowdObjects, perf.maxCrowdObjects)
	maxSimultaneousSounds = math.min(maxSimultaneousSounds, perf.maxSimultaneousSounds)
	drawDistanceM = math.min(drawDistanceM, perf.maxDrawDistanceM)
	return {
		profile = profile,
		shadowSources = shadowSources,
		shadowQuality = preset.shadowQuality,
		highShadows = highShadows,
		maxParticles = maxParticles,
		rainMaxParticles = rainMaxParticles,
		snowMaxParticles = snowMaxParticles,
		maxCrowdObjects = maxCrowdObjects,
		crowdEnabled = crowdEnabled,
		maxSimultaneousSounds = maxSimultaneousSounds,
		drawDistanceM = drawDistanceM,
		lodDistanceM = lodDistanceM,
		postProcessing = postProcessing,
		reflections = reflections,
		commentatorVoice = commentatorVoice,
		customAssets = customAssets,
		appliedSteps = arraySlice(appliedSteps, 0),
	}
end
return {
	degradationRatio = degradationRatio,
	resolveEffectiveBudget = resolveEffectiveBudget,
	STEP_PREFIX_PARTICLES = STEP_PREFIX_PARTICLES,
	STEP_PREFIX_SHADOWS = STEP_PREFIX_SHADOWS,
	STEP_PREFIX_LOD = STEP_PREFIX_LOD,
	STEP_PREFIX_CROWD = STEP_PREFIX_CROWD,
	STEP_DISABLE_CROWD = STEP_DISABLE_CROWD,
}
