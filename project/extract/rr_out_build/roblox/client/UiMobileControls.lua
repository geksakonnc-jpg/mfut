-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/client/UiMobileControls.ts — мобильный ввод-UI Roblox (H10.3): виртуальный стик,
-- 3 основные кнопки (пас/удар/отбор) + спринт/смена, безопасные зоны, портрет/ландшафт,
-- крупные хит-зоны, визуальное эхо ввода (только клиент, без физики) и индикатор автопереключения.
-- Все цвета/размеры/тайминги — из mobileTokens/palette/typography (assets/design_system.json).
local _Locale = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "Locale")
local t = _Locale.t
local tFormat = _Locale.tFormat
local UI_TOKENS = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "UiTokens").UI_TOKENS
local _UiKit = TS.import(script, script.Parent, "UiKit")
local makeLabel = _UiKit.makeLabel
local paletteColor = _UiKit.paletteColor
local UI_FONT_BOLD = _UiKit.UI_FONT_BOLD
local SWIPE_MIN_DIST_RATIO = 0.4
local SWIPE_WINDOW_S = 0.4
local AUTO_SWITCH_SHOW_S = 1.2
--* Мобильные контролы + визуальное эхо ввода и индикатор автопереключения. 
local UiMobileControls
do
	UiMobileControls = setmetatable({}, {
		__tostring = function()
			return "UiMobileControls"
		end,
	})
	UiMobileControls.__index = UiMobileControls
	function UiMobileControls.new(...)
		local self = setmetatable({}, UiMobileControls)
		return self:constructor(...) or self
	end
	function UiMobileControls:constructor(parent, hooks, sound, lang, isMobile)
		self.buttons = {}
		self.hints = {}
		self.reducedEffects = false
		self.echoButton = nil
		self.echoUntil = 0
		self.stickEchoUntil = 0
		self.indicatorUntil = 0
		self.autoSwitchId = nil
		self.stickActive = false
		self.originX = 0
		self.originY = 0
		self.dragStartX = 0
		self.dragStartY = 0
		self.dragStartClock = 0
		self.dragMaxDist = 0
		self.lastViewportX = -1
		self.lastViewportY = -1
		self.portrait = false
		self.hooks = hooks
		self.sound = sound
		self.lang = lang
		self.mobile = isMobile
		local controls = Instance.new("Frame")
		controls.Name = "MobileControls"
		controls.Size = UDim2.fromScale(1, 1)
		controls.Position = UDim2.fromScale(0, 0)
		controls.BackgroundTransparency = 1
		controls.BorderSizePixel = 0
		controls.ZIndex = 3
		controls.Parent = parent
		self.container = controls
		local root = Instance.new("Frame")
		root.Name = "ControlsLayer"
		root.Size = UDim2.fromScale(1, 1)
		root.BackgroundTransparency = 1
		root.BorderSizePixel = 0
		root.Parent = controls
		self.root = root
		-- ── Стик (динамический центр + крупная хит-зона) ──
		local st = UI_TOKENS.mobileTokens.stick
		local stickHit = Instance.new("Frame")
		stickHit.Name = "StickHitArea"
		stickHit.Size = UDim2.fromOffset(st.hitAreaPx, st.hitAreaPx)
		stickHit.AnchorPoint = Vector2.new(0, 1)
		stickHit.Position = UDim2.new(0, UI_TOKENS.mobileTokens.safeZones.paddingPx, 1, -UI_TOKENS.mobileTokens.safeZones.paddingPx)
		stickHit.BackgroundColor3 = paletteColor("surface")
		stickHit.BackgroundTransparency = 1 - st.opacity
		stickHit.BorderSizePixel = 0
		stickHit.Active = true
		stickHit.Parent = root
		local hitCorner = Instance.new("UICorner")
		hitCorner.CornerRadius = UDim.new(1, 0)
		hitCorner.Parent = stickHit
		self.stickHit = stickHit
		local visual = Instance.new("Frame")
		visual.Name = "StickBase"
		visual.Size = UDim2.fromOffset(st.diameterPx, st.diameterPx)
		visual.Position = UDim2.fromScale(0.5, 0.5)
		visual.AnchorPoint = Vector2.new(0.5, 0.5)
		visual.BackgroundColor3 = paletteColor("surfaceAlt")
		visual.BackgroundTransparency = 1 - st.opacity
		visual.BorderSizePixel = 0
		visual.Parent = stickHit
		local baseCorner = Instance.new("UICorner")
		baseCorner.CornerRadius = UDim.new(1, 0)
		baseCorner.Parent = visual
		local baseStroke = Instance.new("UIStroke")
		baseStroke.Color = paletteColor("border")
		baseStroke.Thickness = UI_TOKENS.spacing.borderWidth
		baseStroke.Parent = visual
		self.stickVisual = visual
		local knob = Instance.new("Frame")
		knob.Name = "Knob"
		knob.Size = UDim2.fromOffset(st.knobDiameterPx, st.knobDiameterPx)
		knob.Position = UDim2.fromScale(0.5, 0.5)
		knob.AnchorPoint = Vector2.new(0.5, 0.5)
		knob.BackgroundColor3 = paletteColor("accent")
		knob.BackgroundTransparency = 0.15
		knob.BorderSizePixel = 0
		knob.Parent = stickHit
		local knobCorner = Instance.new("UICorner")
		knobCorner.CornerRadius = UDim.new(1, 0)
		knobCorner.Parent = knob
		self.knob = knob
		stickHit.InputBegan:Connect(function(input)
			if input.UserInputType ~= Enum.UserInputType.Touch and input.UserInputType ~= Enum.UserInputType.MouseButton1 then
				return nil
			end
			self.stickActive = true
			self.originX = input.Position.X
			self.originY = input.Position.Y
			self.dragStartX = input.Position.X
			self.dragStartY = input.Position.Y
			self.dragStartClock = os.clock()
			self.dragMaxDist = 0
			self.stickEchoUntil = self:nowSec() + st.flashMs / 1000
			if not self.reducedEffects then
				self.stickVisual.BackgroundColor3 = paletteColor("surfaceAlt")
				self.stickVisual.BackgroundTransparency = 1 - math.min(1, st.opacity + 0.15)
				self.knob.BackgroundColor3 = paletteColor("accentStrong")
			end
		end)
		stickHit.InputChanged:Connect(function(input)
			if not self.stickActive then
				return nil
			end
			if input.UserInputType ~= Enum.UserInputType.Touch and input.UserInputType ~= Enum.UserInputType.MouseMovement then
				return nil
			end
			local radius = math.max(1, st.diameterPx * 0.5)
			local rawX = (input.Position.X - self.originX) / radius
			local rawY = (input.Position.Y - self.originY) / radius
			local len = math.sqrt(rawX * rawX + rawY * rawY)
			local nx = rawX
			local ny = rawY
			if len > 1 then
				nx = rawX / len
				ny = rawY / len
			end
			local mag = math.min(1, len)
			local ox = nx
			local oy = ny
			if mag < st.deadZone then
				ox = 0
				oy = 0
			end
			self.knob.Position = UDim2.fromScale(0.5 + nx * 0.32, 0.5 + ny * 0.32)
			local ddx = input.Position.X - self.dragStartX
			local ddy = input.Position.Y - self.dragStartY
			local d = math.sqrt(ddx * ddx + ddy * ddy)
			if d > self.dragMaxDist then
				self.dragMaxDist = d
			end
			if self.hooks.onStick ~= nil then
				self.hooks.onStick(ox, oy)
			end
		end)
		stickHit.InputEnded:Connect(function(input)
			if input.UserInputType ~= Enum.UserInputType.Touch and input.UserInputType ~= Enum.UserInputType.MouseButton1 then
				return nil
			end
			if not self.stickActive then
				return nil
			end
			self.stickActive = false
			self.knob.Position = UDim2.fromScale(0.5, 0.5)
			if self.hooks.onStick ~= nil then
				self.hooks.onStick(0, 0)
			end
			local elapsed = os.clock() - self.dragStartClock
			if self.dragMaxDist >= st.diameterPx * SWIPE_MIN_DIST_RATIO and elapsed <= SWIPE_WINDOW_S then
				local dx = input.Position.X - self.dragStartX
				local dz = input.Position.Y - self.dragStartY
				if self.hooks.onSwipe ~= nil then
					self.hooks.onSwipe(dx, dz)
				end
			end
		end)
		-- ── Кнопки: 3 основные + 2 вторичные ──
		local bt = UI_TOKENS.mobileTokens.buttons
		self:addButton("A", "mobile.pass", bt.touchSizePx, "primary")
		self:addButton("B", "mobile.shoot", bt.touchSizePx, "primary")
		self:addButton("X", "mobile.tackle", bt.touchSizePx, "primary")
		self:addButton("Y", "mobile.sprint", bt.sizePx, "secondary")
		self:addButton("Z", "mobile.switch", bt.sizePx, "secondary")
		-- ── Индикатор автопереключения игрока ──
		local ind = makeLabel(root, {
			name = "AutoSwitchIndicator",
			text = "",
			pos = UDim2.new(0.5, 0, 0, UI_TOKENS.mobileTokens.safeZones.topPx + UI_TOKENS.hudTokens.scoreboard.heightPx),
			size = UDim2.fromOffset(260, 28),
			scale = "sm",
			colorHex = UI_TOKENS.palette.accent,
		})
		ind.Font = UI_FONT_BOLD
		ind.TextStrokeTransparency = 0.3
		ind.Visible = false
		ind.ZIndex = 6
		self.indicator = ind
		self:applyLayoutFromCamera()
	end
	function UiMobileControls:nowSec()
		return os.clock()
	end
	function UiMobileControls:addButton(button, localeKey, sizePx, kind)
		local bt = UI_TOKENS.mobileTokens.buttons
		local hitSize = math.floor(sizePx * bt.hitAreaScale)
		local input = Instance.new("TextButton")
		input.Name = "Btn_" .. button
		input.Size = UDim2.fromOffset(hitSize, hitSize)
		input.BackgroundTransparency = 1
		input.Text = ""
		input.AutoButtonColor = false
		input.BorderSizePixel = 0
		input.Parent = self.root
		local visual = Instance.new("Frame")
		visual.Name = "Visual"
		visual.Size = UDim2.fromOffset(sizePx, sizePx)
		visual.Position = UDim2.fromScale(0.5, 0.5)
		visual.AnchorPoint = Vector2.new(0.5, 0.5)
		local bg = if kind == "primary" then paletteColor("accent") else paletteColor("surfaceAlt")
		visual.BackgroundColor3 = bg
		visual.BackgroundTransparency = 1 - bt.opacity
		visual.BorderSizePixel = 0
		visual.Parent = input
		local corner = Instance.new("UICorner")
		corner.CornerRadius = UDim.new(1, 0)
		corner.Parent = visual
		local stroke = Instance.new("UIStroke")
		stroke.Color = if kind == "primary" then paletteColor("accentStrong") else paletteColor("border")
		stroke.Thickness = UI_TOKENS.spacing.borderWidth
		stroke.Parent = visual
		local label = makeLabel(visual, {
			name = "Label",
			text = t(self.lang, localeKey),
			pos = UDim2.fromScale(0.5, 0.5),
			size = UDim2.fromScale(0.9, 0.9),
			scale = "xs",
			colorHex = if kind == "primary" then UI_TOKENS.palette.bg else UI_TOKENS.palette.text,
		})
		label.Font = UI_FONT_BOLD
		label.TextSize = bt.iconSizePx
		label.TextScaled = true
		local rec = {
			button = button,
			input = input,
			visual = visual,
			label = label,
			defaultBg = bg,
			baseScale = 1,
			flashUntil = 0,
			pressed = false,
		}
		local _exp = self.buttons
		table.insert(_exp, rec)
		input.InputBegan:Connect(function(inp)
			if inp.UserInputType ~= Enum.UserInputType.Touch and inp.UserInputType ~= Enum.UserInputType.MouseButton1 then
				return nil
			end
			if rec.pressed then
				return nil
			end
			rec.pressed = true
			self.echoButton = button
			self.echoUntil = self:nowSec() + bt.flashMs / 1000
			if self.sound ~= nil then
				self.sound:play("ui_click")
			end
			if not self.reducedEffects then
				rec.visual.BackgroundColor3 = paletteColor("accent")
				rec.visual.BackgroundTransparency = 0.05
				rec.visual.Size = UDim2.fromOffset(sizePx * bt.pressScale, sizePx * bt.pressScale)
				rec.label.TextColor3 = paletteColor("bg")
			end
			if self.hooks.onButtonDown ~= nil then
				self.hooks.onButtonDown(button)
			end
		end)
		input.InputEnded:Connect(function(inp)
			if inp.UserInputType ~= Enum.UserInputType.Touch and inp.UserInputType ~= Enum.UserInputType.MouseButton1 then
				return nil
			end
			if not rec.pressed then
				return nil
			end
			rec.pressed = false
			self.echoButton = nil
			if not self.reducedEffects then
				rec.flashUntil = self:nowSec() + bt.flashMs / 1000
			else
				rec.visual.BackgroundColor3 = rec.defaultBg
				rec.visual.BackgroundTransparency = 1 - bt.opacity
				rec.visual.Size = UDim2.fromOffset(sizePx, sizePx)
				rec.label.TextColor3 = if kind == "primary" then paletteColor("bg") else paletteColor("text")
			end
			if self.hooks.onButtonUp ~= nil then
				self.hooks.onButtonUp(button)
			end
		end)
	end
	function UiMobileControls:buttonByLetter(letter)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.buttons) then
					break
				end
				if self.buttons[i + 1].button == letter then
					return self.buttons[i + 1]
				end
			end
		end
		return nil
	end
	function UiMobileControls:layoutButtons(portrait)
		local bt = UI_TOKENS.mobileTokens.buttons
		local pad = UI_TOKENS.mobileTokens.safeZones.paddingPx
		local gapPx = bt.gapPx
		local primary = bt.touchSizePx
		local secondary = bt.sizePx
		local shoot = self:buttonByLetter("B")
		local pass = self:buttonByLetter("A")
		local tackle = self:buttonByLetter("X")
		local sprint = self:buttonByLetter("Y")
		local sw = self:buttonByLetter("Z")
		if shoot ~= nil then
			shoot.input.AnchorPoint = Vector2.new(1, 1)
			shoot.input.Position = UDim2.new(1, -pad, 1, -pad)
		end
		if pass ~= nil then
			pass.input.AnchorPoint = Vector2.new(1, 1)
			if portrait then
				pass.input.Position = UDim2.new(1, -pad - primary - gapPx, 1, -pad)
			else
				pass.input.Position = UDim2.new(1, -pad - primary - gapPx, 1, -pad - primary * 0.55)
			end
		end
		if tackle ~= nil then
			tackle.input.AnchorPoint = Vector2.new(1, 1)
			if portrait then
				tackle.input.Position = UDim2.new(1, -pad - primary - gapPx, 1, -pad - primary - gapPx)
			else
				tackle.input.Position = UDim2.new(1, -pad, 1, -pad - primary - gapPx)
			end
		end
		if sprint ~= nil then
			sprint.input.AnchorPoint = Vector2.new(1, 1)
			sprint.input.Position = UDim2.new(1, -pad - primary - gapPx, 1, -pad - (primary + gapPx) * 2)
		end
		if sw ~= nil then
			sw.input.AnchorPoint = Vector2.new(1, 1)
			sw.input.Position = UDim2.new(1, -pad, 1, -pad - (primary + gapPx) * 2)
		end
		if secondary < 0 then
			return nil
		end
	end
	function UiMobileControls:applyLayoutFromCamera()
		local vx = 1280
		local vy = 720
		local ok, camera = pcall(function()
			return game:GetService("Workspace").CurrentCamera
		end)
		if ok and camera ~= nil then
			local v = camera.ViewportSize
			vx = v.X
			vy = v.Y
		end
		if vx == self.lastViewportX and vy == self.lastViewportY then
			return nil
		end
		self.lastViewportX = vx
		self.lastViewportY = vy
		local portrait = vy > vx
		self.portrait = portrait
		self:layoutButtons(portrait)
	end
	function UiMobileControls:isPortrait()
		return self.portrait
	end
	function UiMobileControls:isMobile()
		return self.mobile
	end
	function UiMobileControls:setVisible(visible)
		self.container.Visible = visible
		if not visible then
			if self.stickActive and self.hooks.onStick ~= nil then
				self.hooks.onStick(0, 0)
			end
			self.stickActive = false
			self.knob.Position = UDim2.fromScale(0.5, 0.5)
		end
	end
	function UiMobileControls:setReducedEffects(reduced)
		self.reducedEffects = reduced
		if reduced then
			local bt = UI_TOKENS.mobileTokens.buttons
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #self.buttons) then
						break
					end
					local b = self.buttons[i + 1]
					b.visual.BackgroundColor3 = b.defaultBg
					b.visual.BackgroundTransparency = 1 - bt.opacity
					b.label.TextColor3 = if b.button == "A" or b.button == "B" or b.button == "X" then paletteColor("bg") else paletteColor("text")
				end
			end
		end
	end
	function UiMobileControls:setLang(lang)
		self.lang = lang
		self:refreshLabels()
	end
	function UiMobileControls:setHints(hints)
		self.hints = hints
		self:refreshLabels()
	end
	function UiMobileControls:hintFor(button)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.hints) then
					break
				end
				local h = self.hints[i + 1]
				if h.button == button then
					return if self.lang == "ru" then h.ru else h.en
				end
			end
		end
		return nil
	end
	function UiMobileControls:refreshLabels()
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.buttons) then
					break
				end
				local b = self.buttons[i + 1]
				local hint = self:hintFor(b.button)
				if hint ~= nil then
					b.label.Text = hint
				elseif b.button == "A" then
					b.label.Text = t(self.lang, "mobile.pass")
				elseif b.button == "B" then
					b.label.Text = t(self.lang, "mobile.shoot")
				elseif b.button == "X" then
					b.label.Text = t(self.lang, "mobile.tackle")
				elseif b.button == "Y" then
					b.label.Text = t(self.lang, "mobile.sprint")
				else
					b.label.Text = t(self.lang, "mobile.switch")
				end
			end
		end
		if self.autoSwitchId ~= nil then
			self.indicator.Text = tFormat(self.lang, "echo.autoSwitch", "id", tostring(self.autoSwitchId))
		end
	end
	function UiMobileControls:setAutoSwitch(playerId)
		self.autoSwitchId = playerId
		if playerId == nil then
			self.indicator.Visible = false
			return nil
		end
		self.indicator.Text = tFormat(self.lang, "echo.autoSwitch", "id", tostring(playerId))
		self.indicator.Visible = true
		self.indicatorUntil = self:nowSec() + AUTO_SWITCH_SHOW_S
	end
	function UiMobileControls:getEchoButton()
		return self.echoButton
	end
	function UiMobileControls:isStickActive()
		return self.stickActive
	end
	function UiMobileControls:tick(dt)
		local now = self:nowSec()
		self:applyLayoutFromCamera()
		local bt = UI_TOKENS.mobileTokens.buttons
		local st = UI_TOKENS.mobileTokens.stick
		if not self.reducedEffects then
			if not self.stickActive and self.stickEchoUntil > 0 and now >= self.stickEchoUntil then
				self.stickEchoUntil = 0
				self.stickVisual.BackgroundColor3 = paletteColor("surfaceAlt")
				self.stickVisual.BackgroundTransparency = 1 - st.opacity
				self.knob.BackgroundColor3 = paletteColor("accent")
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
					if not (i < #self.buttons) then
						break
					end
					local b = self.buttons[i + 1]
					if not b.pressed and b.flashUntil > 0 and now >= b.flashUntil then
						b.flashUntil = 0
						b.visual.BackgroundColor3 = b.defaultBg
						b.visual.BackgroundTransparency = 1 - bt.opacity
						local sz = if b.button == "A" or b.button == "B" or b.button == "X" then bt.touchSizePx else bt.sizePx
						b.visual.Size = UDim2.fromOffset(sz, sz)
						b.label.TextColor3 = if b.button == "A" or b.button == "B" or b.button == "X" then paletteColor("bg") else paletteColor("text")
					end
				end
			end
		end
		if self.indicator.Visible and now >= self.indicatorUntil then
			self.indicator.Visible = false
		end
		if dt < 0 then
			return nil
		end
	end
	function UiMobileControls:dispose()
		self.container:Destroy()
	end
end
return {
	UiMobileControls = UiMobileControls,
}
