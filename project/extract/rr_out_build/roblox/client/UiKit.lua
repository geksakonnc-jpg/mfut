-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/client/UiKit.ts — строительные блоки Roblox UI по токенам assets/design_system.json (H10.3).
-- Только слой 4: цвета/шрифты/размеры берутся из UiTokens (без хардкод-литералов в экранах).
local _UiTokens = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "UiTokens")
local buttonState = _UiTokens.buttonState
local paletteHex = _UiTokens.paletteHex
local radius = _UiTokens.radius
local space = _UiTokens.space
local typography = _UiTokens.typography
local UI_TOKENS = _UiTokens.UI_TOKENS
--* Единственная точка маппинга токенов шрифтов на Roblox Enum.Font. 
local UI_FONT_BOLD = Enum.Font.GothamBold
local UI_FONT_MEDIUM = Enum.Font.GothamMedium
--* Hex-токен design_system → Color3. 
local function hexColor(hex)
	return Color3.fromHex(hex)
end
--* Цвет палитры по имени токена. 
local function paletteColor(name)
	return hexColor(paletteHex(name))
end
--* Цвет команды (0/1) из palette.team с fallback на текст. 
local function teamColor(teamId, alt)
	local team = UI_TOKENS.palette.team
	if alt then
		local altColors = UI_TOKENS.a11yTokens.colorBlindness.alternativeTeamColors
		local a = altColors[tostring(teamId)]
		if a ~= nil then
			return hexColor(a)
		end
	end
	local v = team[tostring(teamId)]
	return hexColor(if v ~= nil then v else UI_TOKENS.palette.text)
end
local function typographySize(scale)
	local t = typography(scale)
	return t.sizePx
end
local function fontForScale(scale)
	local t = typography(scale)
	return if t.weight >= 700 then UI_FONT_BOLD else UI_FONT_MEDIUM
end
--* Текстовый лейбл по токенам типографики/палитры. 
local function makeLabel(parent, opts)
	local lbl = Instance.new("TextLabel")
	lbl.Name = opts.name
	lbl.Size = opts.size
	lbl.Position = opts.pos
	lbl.AnchorPoint = Vector2.new(0.5, 0.5)
	lbl.BackgroundTransparency = 1
	lbl.BorderSizePixel = 0
	lbl.Font = fontForScale(opts.scale)
	lbl.TextSize = typographySize(opts.scale)
	lbl.TextColor3 = hexColor(if opts.colorHex ~= nil then opts.colorHex else UI_TOKENS.palette.text)
	lbl.TextTransparency = if opts.transparency ~= nil then opts.transparency else 0
	lbl.TextStrokeTransparency = 1
	lbl.TextWrapped = true
	lbl.TextXAlignment = if opts.alignment ~= nil then opts.alignment else Enum.TextXAlignment.Center
	lbl.TextYAlignment = Enum.TextYAlignment.Center
	lbl.Text = opts.text
	lbl.Parent = parent
	return lbl
end
--* Панель по токенам палитры/радиусов. 
local function makePanel(parent, opts)
	local f = Instance.new("Frame")
	f.Name = opts.name
	f.Size = opts.size
	f.Position = opts.pos
	if opts.anchor ~= nil then
		f.AnchorPoint = opts.anchor
	end
	f.BackgroundColor3 = hexColor(if opts.bgHex ~= nil then opts.bgHex else UI_TOKENS.palette.surface)
	f.BackgroundTransparency = if opts.transparency ~= nil then opts.transparency else 0
	f.BorderSizePixel = 0
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, radius(if opts.radiusName ~= nil then opts.radiusName else "md"))
	corner.Parent = f
	if opts.borderHex ~= nil then
		local stroke = Instance.new("UIStroke")
		stroke.Color = hexColor(opts.borderHex)
		stroke.Thickness = if opts.borderThickness ~= nil then opts.borderThickness else UI_TOKENS.spacing.borderWidth
		stroke.Parent = f
	end
	f.Parent = parent
	return f
end
--* Кнопка: состояния и цвета из button.states / palette.*, радиус из spacing.radius. 
local styleButton
local function makeButton(parent, opts)
	local btn = Instance.new("TextButton")
	btn.Name = opts.name
	btn.Size = opts.size
	btn.Position = opts.pos
	if opts.anchor ~= nil then
		btn.AnchorPoint = opts.anchor
	end
	btn.AutoButtonColor = false
	btn.BorderSizePixel = 0
	btn.TextWrapped = true
	btn.TextScaled = false
	btn.Font = fontForScale(if opts.scale ~= nil then opts.scale else "md")
	btn.TextSize = typographySize(if opts.scale ~= nil then opts.scale else "md")
	btn.Text = opts.text
	styleButton(btn, if opts.variant ~= nil then opts.variant else "secondary", "default")
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, radius("md"))
	corner.Parent = btn
	btn.Parent = parent
	return btn
end
--* Перекрасить кнопку по состоянию (default/hover/active/disabled/focus) и варианту. 
function styleButton(btn, variant, stateName)
	local st = buttonState(stateName)
	if variant == "primary" then
		btn.BackgroundColor3 = paletteColor("accent")
		btn.TextColor3 = paletteColor("bg")
	elseif variant == "danger" then
		btn.BackgroundColor3 = paletteColor("danger")
		btn.TextColor3 = paletteColor("bg")
	elseif variant == "ghost" then
		btn.BackgroundColor3 = paletteColor("surface")
		btn.TextColor3 = paletteColor("textMuted")
	else
		btn.BackgroundColor3 = hexColor(st.bg)
		btn.TextColor3 = hexColor(st.fg)
	end
	if stateName == "disabled" then
		btn.TextTransparency = 1 - st.opacity
	else
		btn.TextTransparency = 0
	end
end
local function setLabelText(lbl, text)
	lbl.Text = text
end
local function setButtonText(btn, text)
	btn.Text = text
end
--* Затемняющая подложка оверлея (полный экран) по palette.bg. 
local function makeOverlay(parent, name, transparency)
	local f = Instance.new("Frame")
	f.Name = name
	f.Size = UDim2.fromScale(1, 1)
	f.Position = UDim2.fromScale(0, 0)
	f.BackgroundColor3 = paletteColor("bg")
	f.BackgroundTransparency = transparency
	f.BorderSizePixel = 0
	f.Active = true
	f.Visible = false
	f.ZIndex = 5
	f.Parent = parent
	return f
end
--* Прозрачный полноэкранный контейнер с UIScale (масштаб UI из a11yTokens.uiScale). 
local function makeUiRoot(gui)
	local root = Instance.new("Frame")
	root.Name = "UiRoot"
	root.Size = UDim2.fromScale(1, 1)
	root.Position = UDim2.fromScale(0, 0)
	root.BackgroundTransparency = 1
	root.BorderSizePixel = 0
	root.Parent = gui
	local scale = Instance.new("UIScale")
	scale.Scale = UI_TOKENS.a11yTokens.uiScale.default
	scale.Parent = root
	return {
		root = root,
		scale = scale,
	}
end
--* Шаг отступа из spacing.scale (для layout-ов). 
local function gap(step)
	return space(step)
end
return {
	hexColor = hexColor,
	paletteColor = paletteColor,
	teamColor = teamColor,
	typographySize = typographySize,
	fontForScale = fontForScale,
	makeLabel = makeLabel,
	makePanel = makePanel,
	makeButton = makeButton,
	styleButton = styleButton,
	setLabelText = setLabelText,
	setButtonText = setButtonText,
	makeOverlay = makeOverlay,
	makeUiRoot = makeUiRoot,
	gap = gap,
	UI_FONT_BOLD = UI_FONT_BOLD,
	UI_FONT_MEDIUM = UI_FONT_MEDIUM,
}
