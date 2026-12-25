-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/shared/UiTokens.ts — типизированные срезы токенов assets/design_system.json (H10-T2).
-- Единственный источник цветов/шрифтов/таймингов/размеров для Roblox UI (без хардкод-литералов).
local designSystemJson = TS.import(script, game:GetService("ReplicatedStorage"), "assets", "design_system")
local UI_TOKENS = designSystemJson
--* Цвет из палитры по имени (безопасное чтение строкового токена). 
local function paletteHex(name)
	local pal = UI_TOKENS.palette
	local v = pal[name]
	if type(v) == "string" then
		return v
	end
	return UI_TOKENS.palette.text
end
--* Цвет команды из палитры (0/1). 
local function teamHex(teamId)
	local t = UI_TOKENS.palette.team
	local v = t[tostring(teamId)]
	return if v ~= nil then v else UI_TOKENS.palette.text
end
--* Токен типографики по имени ступени (xs/sm/md/lg/xl/display). 
local function typography(scale)
	local s = UI_TOKENS.typography.scale
	local v = s[scale]
	return if v ~= nil then v else UI_TOKENS.typography.scale.md
end
--* Токен отступа по ступени spacing.scale. 
local function space(step)
	local s = UI_TOKENS.spacing.scale
	local v = s[tostring(step)]
	return if v ~= nil then v else 0
end
--* Радиус из spacing.radius. 
local function radius(name)
	local r = UI_TOKENS.spacing.radius
	local v = r[name]
	return if v ~= nil then v else r.md
end
--* Состояние кнопки из button.states. 
local function buttonState(name)
	local st = UI_TOKENS.button.states
	local v = st[name]
	return if v ~= nil then v else UI_TOKENS.button.states.default
end
--* Размер кнопки из button.sizes. 
local function buttonSize(name)
	local sz = UI_TOKENS.button.sizes
	local v = sz[name]
	return if v ~= nil then v else UI_TOKENS.button.sizes.md
end
return {
	paletteHex = paletteHex,
	teamHex = teamHex,
	typography = typography,
	space = space,
	radius = radius,
	buttonState = buttonState,
	buttonSize = buttonSize,
	UI_TOKENS = UI_TOKENS,
}
