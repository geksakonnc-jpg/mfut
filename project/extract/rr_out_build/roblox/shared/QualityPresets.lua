-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/shared/QualityPresets.ts — токен-срез H10.6 из assets/design_system.json.
-- Профили качества Low/Med/High, perfBudgets, авто-выбор по autoSelectWhen (без хардкода правил).
-- Кросс-платформенный модуль (Node/Vitest + roblox-ts): без Roblox-сервисов, Set/Map/RegExp.
local designSystemJson = TS.import(script, game:GetService("ReplicatedStorage"), "assets", "design_system")
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local arraySlice = _luau.arraySlice
local objectKeys = _luau.objectKeys
local strCharCodeAt = _luau.strCharCodeAt
local strSlice = _luau.strSlice
local strStartsWith = _luau.strStartsWith
--* Имя профиля качества (low / med / high — ключи qualityPresets). 
local TOKENS = designSystemJson
--* Порядок профилей — из settingsTokens.quality.options (fallback — ключи qualityPresets). 
local function getQualityProfiles()
	local settings = TOKENS.settingsTokens
	if settings ~= nil and settings.quality ~= nil then
		local opts = settings.quality.options
		if opts ~= nil and #opts > 0 then
			return arraySlice(opts, 0)
		end
	end
	return objectKeys(TOKENS.qualityPresets)
end
local function isQualityProfile(name)
	return TOKENS.qualityPresets[name] ~= nil
end
--* Нормализация строки из настроек (регистр → как в токенах); неизвестное → undefined. 
local function normalizeQuality(raw)
	local lower = string.lower(raw)
	if isQualityProfile(lower) then
		return lower
	end
	return nil
end
local function getQualityPreset(name)
	return TOKENS.qualityPresets[name]
end
local function getPerfBudgets()
	return TOKENS.perfBudgets
end
local function getQualitySettingsTokens()
	local settings = TOKENS.settingsTokens
	return if settings ~= nil then settings.quality else nil
end
--* Визуальные пороги/цвета для клиентских эффектов (только из токенов). 
local function getVisualFxTokens()
	local trailSpeed = 0
	local presentation = TOKENS.presentation
	if presentation ~= nil and presentation.fx ~= nil and presentation.fx.trail ~= nil then
		local v = presentation.fx.trail.speedThresholdMps
		if type(v) == "number" then
			trailSpeed = v
		end
	end
	local lifetimeMs = 0
	local animation = TOKENS.animationTokens
	if animation ~= nil and animation.shadow ~= nil then
		local v = animation.shadow.durationMs
		if type(v) == "number" then
			lifetimeMs = v
		end
	end
	local colorHex = ""
	local palette = TOKENS.palette
	local _condition = palette ~= nil and palette.accent ~= nil
	if _condition then
		local _accent = palette.accent
		_condition = type(_accent) == "string"
	end
	if _condition then
		colorHex = palette.accent
	end
	return {
		trailSpeedThresholdMps = trailSpeed,
		particleLifetimeSec = lifetimeMs / 1000,
		particleColorHex = colorHex,
	}
end
-- ───────────────────── autoSelectWhen: мини-вычислитель без RegExp ─────────────────────
local function boolVal(v)
	return {
		isStr = false,
		boolVal = v,
		strVal = if v then "true" else "false",
	}
end
local function strVal(s)
	return {
		isStr = true,
		boolVal = s ~= "" and s ~= "false",
		strVal = s,
	}
end
local function isSpaceCode(c)
	return c == 32 or c == 9 or c == 10 or c == 13
end
local function tokenizeExpr(expr)
	local out = {}
	local n = #expr
	local i = 0
	while i < n do
		local c = strCharCodeAt(expr, i)
		if isSpaceCode(c) then
			i += 1
			continue
		end
		local two = strSlice(expr, i, i + 2)
		if two == "||" or two == "&&" or two == "==" or two == "!=" then
			table.insert(out, two)
			i += 2
			continue
		end
		local one = strSlice(expr, i, i + 1)
		if one == "!" or one == "(" or one == ")" then
			table.insert(out, one)
			i += 1
			continue
		end
		local j = i
		while j < n do
			local cj = strCharCodeAt(expr, j)
			local ch = strSlice(expr, j, j + 1)
			if isSpaceCode(cj) or ch == "|" or ch == "&" or ch == "=" or ch == "!" or ch == "(" or ch == ")" then
				break
			end
			j += 1
		end
		if j == i then
			i += 1
			continue
		end
		local _arg0 = strSlice(expr, i, j)
		table.insert(out, _arg0)
		i = j
	end
	return out
end
local function valueToBool(v)
	if v.isStr then
		return v.strVal ~= "" and v.strVal ~= "false"
	end
	return v.boolVal
end
local function valuesEqual(a, b)
	if a.isStr or b.isStr then
		return a.strVal == b.strVal
	end
	return a.boolVal == b.boolVal
end
local function evalIdentifier(word, env)
	if word == "TouchEnabled" then
		return boolVal(env.touchEnabled)
	end
	if word == "screenClass" then
		return strVal(env.screenClass)
	end
	if word == "true" then
		return boolVal(true)
	end
	if word == "false" then
		return boolVal(false)
	end
	return strVal(word)
end
local function parseAutoExpr(expr, env)
	local toks = tokenizeExpr(expr)
	local pos = 0
	local function peek()
		return if pos < #toks then toks[pos + 1] else nil
	end
	local parseOr
	local function parseUnary()
		local t = peek()
		if t == nil then
			return boolVal(false)
		end
		if t == "!" then
			pos += 1
			return boolVal(not valueToBool(parseUnary()))
		end
		if t == "(" then
			pos += 1
			local inner = parseOr()
			if peek() == ")" then
				pos += 1
			end
			return inner
		end
		pos += 1
		return evalIdentifier(t, env)
	end
	local function parseCompare()
		local left = parseUnary()
		local op = peek()
		if op == "==" or op == "!=" then
			pos += 1
			local right = parseUnary()
			local eq = valuesEqual(left, right)
			left = boolVal(if op == "==" then eq else not eq)
		end
		return left
	end
	local function parseAnd()
		local left = parseCompare()
		while peek() == "&&" do
			pos += 1
			local right = parseCompare()
			left = boolVal(valueToBool(left) and valueToBool(right))
		end
		return left
	end
	function parseOr()
		local left = parseAnd()
		while peek() == "||" do
			pos += 1
			local right = parseAnd()
			left = boolVal(valueToBool(left) or valueToBool(right))
		end
		return left
	end
	return parseOr()
end
--* Вычислить autoSelectWhen из токена (manual_only → false). 
local function evaluateAutoSelect(expr, env)
	local lower = string.lower(expr)
	if strStartsWith(lower, "manual_only") then
		return false
	end
	return valueToBool(parseAutoExpr(expr, env))
end
--* Мобильная платформа по токену autoSelectWhen мобильного профиля (mobileRestrictions.defaultQuality). 
local function isMobilePlatform(env)
	local mobileName = TOKENS.perfBudgets.mobileRestrictions.defaultQuality
	local mobilePreset = TOKENS.qualityPresets[mobileName]
	if mobilePreset == nil then
		return false
	end
	return evaluateAutoSelect(mobilePreset.autoSelectWhen, env)
end
--* Авто-выбор профиля: по autoSelectWhen профилей, затем settingsTokens/mobileRestrictions. 
local function resolveAutoQuality(env)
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
			local name = profiles[i + 1]
			local preset = TOKENS.qualityPresets[name]
			if preset == nil then
				continue
			end
			if evaluateAutoSelect(preset.autoSelectWhen, env) then
				return name
			end
		end
	end
	local settings = getQualitySettingsTokens()
	local mobile = isMobilePlatform(env)
	local fallback = nil
	if settings ~= nil then
		fallback = if mobile then settings.mobileDefault else settings.pcConsoleDefault
	end
	if fallback == nil and mobile then
		fallback = TOKENS.perfBudgets.mobileRestrictions.defaultQuality
	end
	if fallback ~= nil then
		local normalized = normalizeQuality(fallback)
		if normalized ~= nil then
			return normalized
		end
	end
	if #profiles == 0 then
		return ""
	end
	return if mobile then profiles[1] else profiles[#profiles]
end
return {
	getQualityProfiles = getQualityProfiles,
	isQualityProfile = isQualityProfile,
	normalizeQuality = normalizeQuality,
	getQualityPreset = getQualityPreset,
	getPerfBudgets = getPerfBudgets,
	getQualitySettingsTokens = getQualitySettingsTokens,
	getVisualFxTokens = getVisualFxTokens,
	evaluateAutoSelect = evaluateAutoSelect,
	isMobilePlatform = isMobilePlatform,
	resolveAutoQuality = resolveAutoQuality,
}
