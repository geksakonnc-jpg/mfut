-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/client/RobloxUI.ts — UI слой 4 Roblox Arcade MVP (H10.3): воронка запуска, загрузка,
-- меню/лобби, настройки-оверлей без паузы, HUD контракта B, цели сессии, JIT-обучение,
-- спектатор join-in-progress (≤3 c), resync/reconnect-экран, экран результата, RU/EN, a11y,
-- мобильные контролы и визуальное эхо ввода. Только чтение снапшотов/событий: физика/голы/офсайд
-- на клиенте НЕ считаются. Тексты — из Locale (localeTokens + дополнения), цвета/размеры — из
-- assets/design_system.json через UiTokens (без хардкод-литералов в экранах).
local buildHudFromSnapshot = TS.import(script, game:GetService("ReplicatedStorage"), "presentation", "HudBridge").buildHudFromSnapshot
local TICK_HZ = TS.import(script, game:GetService("ReplicatedStorage"), "presentation", "types").TICK_HZ
local _hud = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "hud")
local checkHudContract = _hud.checkHudContract
local hudContractVersion = _hud.hudContractVersion
local hudMismatchBannerKey = _hud.hudMismatchBannerKey
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local isNil = _luau.isNil
local objectKeys = _luau.objectKeys
local strCharCodeAt = _luau.strCharCodeAt
local strSlice = _luau.strSlice
local strStartsWith = _luau.strStartsWith
local ROBLOX_EVENT_SOUNDS = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "AudioMap").ROBLOX_EVENT_SOUNDS
local _Locale = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "Locale")
local t = _Locale.t
local tFormat = _Locale.tFormat
local tFormatMany = _Locale.tFormatMany
local UI_TOKENS = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "UiTokens").UI_TOKENS
local _UiState = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "UiState")
local SessionGoals = _UiState.SessionGoals
local LoadingState = _UiState.LoadingState
local ResyncTracker = _UiState.ResyncTracker
local SpectatorState = _UiState.SpectatorState
local TutorialState = _UiState.TutorialState
local alternativeTeamHex = _UiState.alternativeTeamHex
local clampUiScale = _UiState.clampUiScale
local clampVolume = _UiState.clampVolume
local createDefaultSettings = _UiState.createDefaultSettings
local createMatchTally = _UiState.createMatchTally
local decideFunnel = _UiState.decideFunnel
local defaultVolumeStep = _UiState.defaultVolumeStep
local detectMobileDevice = _UiState.detectMobileDevice
local nextColorBlind = _UiState.nextColorBlind
local nextQuality = _UiState.nextQuality
local screenFlashesEnabled = _UiState.screenFlashesEnabled
local setQuality = _UiState.setQuality
local stepUiScale = _UiState.stepUiScale
local stepVolume = _UiState.stepVolume
local tallyEvents = _UiState.tallyEvents
local teamPatternMarker = _UiState.teamPatternMarker
local teamShapeMarker = _UiState.teamShapeMarker
local toQuality = _UiState.toQuality
local paletteHex = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "UiTokens").paletteHex
local RobloxSound = TS.import(script, script.Parent, "RobloxSound").RobloxSound
local UiMobileControls = TS.import(script, script.Parent, "UiMobileControls").UiMobileControls
local _UiKit = TS.import(script, script.Parent, "UiKit")
local hexColor = _UiKit.hexColor
local makeButton = _UiKit.makeButton
local makeLabel = _UiKit.makeLabel
local makeOverlay = _UiKit.makeOverlay
local makePanel = _UiKit.makePanel
local makeUiRoot = _UiKit.makeUiRoot
local paletteColor = _UiKit.paletteColor
local teamColor = _UiKit.teamColor
local UI_FONT_BOLD = _UiKit.UI_FONT_BOLD
--* mm:ss из чистого времени in_play (inPlayTicks / TICK_HZ = 60). Не используем formatClock из HudBridge (баг минут). 
local function formatInPlayClock(inPlayTicks)
	local totalSeconds = math.max(0, math.floor(inPlayTicks / TICK_HZ))
	local minutes = math.floor(totalSeconds / 60)
	local seconds = totalSeconds - minutes * 60
	local mm = if minutes < 10 then "0" .. tostring(minutes) else tostring(minutes)
	local ss = if seconds < 10 then "0" .. tostring(seconds) else tostring(seconds)
	return mm .. ":" .. ss
end
local function detectLang(player)
	local raw = player.LocaleId
	return if strStartsWith(string.lower(raw), "ru") then "ru" else "en"
end
--[[
	*
	 * Не показывать нефильтрованный DisplayName: управляющие символы и разметка удаляются,
	 * длина ограничена. Если имя игрока когда-либо понадобится в HUD — только через этот фильтр.
	 
]]
local function filterDisplayName(raw)
	local out = ""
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
			if not (i < #raw and count < 20) then
				break
			end
			local code = strCharCodeAt(raw, i)
			if code < 32 or code == 60 or code == 62 then
				continue
			end
			out ..= strSlice(raw, i, i + 1)
			count += 1
		end
	end
	return out
end
--* Хуки ввода (UI → ArcadeInput) + качество (UI → QualityController); UI не хранит игровое состояние. 
local BUTTON_ROW_ORDER = { "master", "music", "sfx", "mute", "quality", "uiScale", "colorBlind", "cameraShake", "showHints", "language", "reducedEffects" }
local TUTORIAL_ACTIONS = { "move", "shoot", "pass", "tackle" }
local FLEX_SHOW_S = UI_TOKENS.hudTokens.eventBanner.durationMs / 1000
local MATCH_TEAM_DEFAULT = 0
local UI_SAFE_TOP = UI_TOKENS.mobileTokens.safeZones.topPx
local UI_SAFE_PAD = UI_TOKENS.mobileTokens.safeZones.paddingPx
local RobloxUI
do
	RobloxUI = setmetatable({}, {
		__tostring = function()
			return "RobloxUI"
		end,
	})
	RobloxUI.__index = RobloxUI
	function RobloxUI.new(...)
		local self = setmetatable({}, RobloxUI)
		return self:constructor(...) or self
	end
	function RobloxUI:constructor(player, hooks)
		self.lastSnapshot = nil
		self.lastControlledId = nil
		self.teamId = MATCH_TEAM_DEFAULT
		self.hasPlayedBefore = false
		self.openingSettings = false
		self.lobbyFormatIdx = 0
		self.lobbyModeIdx = 0
		self.observerMode = false
		self.resyncFromLoading = false
		self.flexUntil = 0
		self.tutorialPanelActive = false
		self.resultGoalShown = false
		self.lastMismatch = nil
		self.runConnection = nil
		self.disposed = false
		self.goalLabels = {}
		self.settingsRows = {}
		self.resultStatLines = {}
		self.visualsFolder = nil
		self.ballPart = nil
		self.ballHighlight = nil
		self.markers = {}
		self.lastHudSeen = false
		self.inMatchHud = false
		self.mobilePassHint = nil
		self.mobileShootHint = nil
		self.player = player
		self.hooks = hooks
		self.sound = RobloxSound.new()
		self.lang = detectLang(player)
		-- Мобильное устройство: TouchEnabled или маленький экран (mobileTokens/QualityController).
		local touchEnabled = false
		local okUis, uis = pcall(function()
			return game:GetService("UserInputService")
		end)
		if okUis and uis ~= nil then
			touchEnabled = uis.TouchEnabled
		end
		local vx = 1280
		local vy = 720
		local okCam, cam = pcall(function()
			return game:GetService("Workspace").CurrentCamera
		end)
		if okCam and cam ~= nil then
			local v = cam.ViewportSize
			vx = v.X
			vy = v.Y
		end
		self.isMobile = detectMobileDevice(touchEnabled, vx, vy)
		self.settings = createDefaultSettings(self.lang, self.isMobile)
		if hooks ~= nil and hooks.getQuality ~= nil then
			self.settings.quality = toQuality(hooks.getQuality())
		end
		self.funnel = decideFunnel(self.hasPlayedBefore)
		self.loading = LoadingState.new()
		self.spectator = SpectatorState.new()
		self.resync = ResyncTracker.new()
		self.tutorial = TutorialState.new(self.settings.showHints)
		self.goals = SessionGoals.new()
		self.tally = createMatchTally()
		-- ── ScreenGui + корень с UIScale (a11yTokens.uiScale) ──
		local gui = Instance.new("ScreenGui")
		gui.Name = "MutangolArcadeHud"
		gui.ResetOnSpawn = false
		gui.IgnoreGuiInset = true
		gui.DisplayOrder = 10
		local playerGui = player:WaitForChild("PlayerGui")
		gui.Parent = playerGui
		self.gui = gui
		local uiRoot = makeUiRoot(gui)
		self.root = uiRoot.root
		self.scale = uiRoot.scale
		self.scale.Scale = self.settings.uiScale
		-- ── HUD ──
		local sbTokens = UI_TOKENS.hudTokens.scoreboard
		self.scoreboard = makePanel(self.root, {
			name = "Scoreboard",
			pos = UDim2.new(0.5, 0, 0, UI_SAFE_TOP * 0.5 + sbTokens.heightPx * 0.5),
			size = UDim2.fromOffset(220, sbTokens.heightPx),
			bgHex = sbTokens.bg,
			transparency = 0.15,
			radiusName = "md",
			borderHex = UI_TOKENS.palette.border,
			anchor = Vector2.new(0.5, 0.5),
		})
		self.scoreLabel = makeLabel(self.scoreboard, {
			name = "Score",
			text = "0 : 0",
			pos = UDim2.new(0.5, 0, 0.5, 0),
			size = UDim2.fromOffset(150, sbTokens.heightPx - 4),
			scale = "xl",
			colorHex = sbTokens.fg,
		})
		self.scoreLabel.Font = UI_FONT_BOLD
		self.scoreLabel.AnchorPoint = Vector2.new(0.5, 0.5)
		self.clockLabel = makeLabel(self.root, {
			name = "Clock",
			text = "00:00",
			pos = UDim2.new(0.5, 0, 0, UI_SAFE_TOP * 0.5 + sbTokens.heightPx + 12),
			size = UDim2.fromOffset(96, 18),
			scale = "sm",
			colorHex = UI_TOKENS.palette.textMuted,
		})
		self.halfLabel = makeLabel(self.root, {
			name = "Half",
			text = t(self.lang, "half.first"),
			pos = UDim2.new(0, UI_SAFE_PAD + 48, 0, UI_SAFE_TOP * 0.5 + 14),
			size = UDim2.fromOffset(110, 20),
			scale = "sm",
			colorHex = UI_TOKENS.palette.textMuted,
		})
		-- Стамина: кольцо по hudTokens.staminaRing.
		local stTokens = UI_TOKENS.hudTokens.staminaRing
		local ring = makePanel(self.root, {
			name = "StaminaRing",
			pos = UDim2.new(0, UI_SAFE_PAD, 0, UI_SAFE_TOP * 0.5 + 44),
			size = UDim2.fromOffset(stTokens.diameterPx, stTokens.diameterPx),
			bgHex = stTokens.colorOk,
			transparency = 0.1,
			radiusName = "pill",
		})
		self.staminaRing = ring
		local ringHole = makePanel(ring, {
			name = "Hole",
			pos = UDim2.new(0.5, 0, 0.5, 0),
			size = UDim2.fromOffset(stTokens.diameterPx - stTokens.thicknessPx * 2, stTokens.diameterPx - stTokens.thicknessPx * 2),
			bgHex = UI_TOKENS.palette.surface,
			transparency = 0.05,
			radiusName = "pill",
			anchor = Vector2.new(0.5, 0.5),
		})
		local staminaFill = Instance.new("Frame")
		staminaFill.Name = "Fill"
		staminaFill.Size = UDim2.fromScale(1, 1)
		staminaFill.Position = UDim2.fromScale(0.5, 1)
		staminaFill.AnchorPoint = Vector2.new(0.5, 1)
		staminaFill.BackgroundColor3 = paletteColor("success")
		staminaFill.BackgroundTransparency = 0.25
		staminaFill.BorderSizePixel = 0
		staminaFill.Parent = ringHole
		local sfCorner = Instance.new("UICorner")
		sfCorner.CornerRadius = UDim.new(1, 0)
		sfCorner.Parent = staminaFill
		self.staminaFill = staminaFill
		-- Шкала заряда (safeCap / overcharge) по hudTokens.chargeBar.
		local cb = UI_TOKENS.hudTokens.chargeBar
		local chargeBar = makePanel(self.root, {
			name = "ChargeBar",
			pos = UDim2.new(0.5, 0, 1, -UI_SAFE_PAD - cb.heightPx - UI_TOKENS.spacing.scale["6"]),
			size = UDim2.fromOffset(cb.widthPx, cb.heightPx),
			bgHex = cb.trackColor,
			transparency = 0.1,
			radiusName = "sm",
			anchor = Vector2.new(0.5, 1),
		})
		local chargeFill = Instance.new("Frame")
		chargeFill.Name = "Fill"
		chargeFill.Size = UDim2.fromScale(0, 1)
		chargeFill.BackgroundColor3 = hexColor(cb.fillColor)
		chargeFill.BorderSizePixel = 0
		chargeFill.Parent = chargeBar
		local cfCorner = Instance.new("UICorner")
		cfCorner.CornerRadius = UDim.new(0, UI_TOKENS.spacing.radius.sm)
		cfCorner.Parent = chargeFill
		self.chargeFill = chargeFill
		self.chargeBarPanel = chargeBar
		local chargeCap = Instance.new("Frame")
		chargeCap.Name = "SafeCap"
		chargeCap.Size = UDim2.fromOffset(cb.markerWidthPx, cb.heightPx + 2)
		chargeCap.Position = UDim2.fromScale(0.85, 0.5)
		chargeCap.AnchorPoint = Vector2.new(0.5, 0.5)
		chargeCap.BackgroundColor3 = hexColor(cb.safeCapZoneColor)
		chargeCap.BorderSizePixel = 0
		chargeCap.Parent = chargeBar
		self.chargeCap = chargeCap
		-- Верх-право: тактика, цель паса, кнопка настроек.
		self.tacticLabel = makeLabel(self.root, {
			name = "Tactic",
			text = "",
			pos = UDim2.new(1, -(UI_SAFE_PAD + 100), 0, UI_SAFE_TOP * 0.5 + 16),
			size = UDim2.fromOffset(200, 20),
			scale = "sm",
			colorHex = UI_TOKENS.palette.text,
			alignment = Enum.TextXAlignment.Right,
		})
		self.tacticLabel.AnchorPoint = Vector2.new(1, 0.5)
		self.passTargetLabel = makeLabel(self.root, {
			name = "PassTarget",
			text = "",
			pos = UDim2.new(1, -(UI_SAFE_PAD + 100), 0, UI_SAFE_TOP * 0.5 + 38),
			size = UDim2.fromOffset(200, 20),
			scale = "sm",
			colorHex = UI_TOKENS.hudTokens.passTargetMarker.color,
			alignment = Enum.TextXAlignment.Right,
		})
		self.passTargetLabel.AnchorPoint = Vector2.new(1, 0.5)
		self.passTargetLabel.Visible = false
		self.settingsButton = makeButton(self.root, {
			name = "OpenSettings",
			text = t(self.lang, "settings.menuButton"),
			pos = UDim2.new(1, -UI_SAFE_PAD, 0, UI_SAFE_TOP * 0.5 + 62),
			size = UDim2.fromOffset(110, 30),
			variant = "ghost",
			anchor = Vector2.new(1, 0),
			scale = "xs",
		})
		self.settingsButton.MouseButton1Click:Connect(function()
			return self:openSettings()
		end)
		self.bannerLabel = makeLabel(self.root, {
			name = "Banner",
			text = "",
			pos = UDim2.fromScale(0.5, 0.3),
			size = UDim2.fromOffset(420, UI_TOKENS.hudTokens.eventBanner.heightPx),
			scale = "xl",
			colorHex = UI_TOKENS.hudTokens.eventBanner.fg,
		})
		self.bannerLabel.Font = UI_FONT_BOLD
		self.bannerLabel.TextStrokeTransparency = 0.2
		self.bannerLabel.Visible = false
		self.setPieceLabel = makeLabel(self.root, {
			name = "SetPiece",
			text = "",
			pos = UDim2.fromScale(0.5, 0.37),
			size = UDim2.fromOffset(240, 32),
			scale = "md",
			colorHex = UI_TOKENS.hudTokens.setPiecePanel.fg,
		})
		self.setPieceLabel.Visible = false
		self.restartLabel = makeLabel(self.root, {
			name = "Restart",
			text = "",
			pos = UDim2.fromScale(0.5, 0.415),
			size = UDim2.fromOffset(300, 28),
			scale = "md",
			colorHex = UI_TOKENS.hudTokens.setPiecePanel.fg,
		})
		self.restartLabel.Visible = false
		self.waitingLabel = makeLabel(self.root, {
			name = "Waiting",
			text = t(self.lang, "hud.waitingPlayers"),
			pos = UDim2.fromScale(0.5, 0.45),
			size = UDim2.fromOffset(320, 40),
			scale = "lg",
			colorHex = UI_TOKENS.palette.text,
		})
		-- ── Цели сессии (сессионно) ──
		self.goalsPanel = makePanel(self.root, {
			name = "SessionGoals",
			pos = UDim2.new(0, UI_SAFE_PAD, 0, UI_SAFE_TOP * 0.5 + 44 + stTokens.diameterPx + UI_TOKENS.spacing.scale["2"]),
			size = UDim2.fromOffset(280, 148),
			bgHex = UI_TOKENS.palette.surface,
			transparency = 0.15,
			radiusName = "md",
			borderHex = UI_TOKENS.palette.border,
		})
		self.goalsTitle = makeLabel(self.goalsPanel, {
			name = "Title",
			text = t(self.lang, "lobby.sessionGoalsTitle"),
			pos = UDim2.new(0, 12, 0, 16),
			size = UDim2.fromOffset(200, 18),
			scale = "sm",
			colorHex = UI_TOKENS.palette.accent,
			alignment = Enum.TextXAlignment.Left,
		})
		self.goalsTitle.AnchorPoint = Vector2.new(0, 0.5)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < UI_TOKENS.lobbyTokens.sessionGoals.count) then
					break
				end
				local lbl = makeLabel(self.goalsPanel, {
					name = "Goal_" .. tostring(i),
					text = "",
					pos = UDim2.new(0, 12, 0, 40 + i * 22),
					size = UDim2.fromOffset(256, 18),
					scale = "xs",
					colorHex = UI_TOKENS.palette.text,
					alignment = Enum.TextXAlignment.Left,
				})
				lbl.AnchorPoint = Vector2.new(0, 0.5)
				local _exp = self.goalLabels
				table.insert(_exp, lbl)
			end
		end
		self.goalsNextUnlock = makeLabel(self.goalsPanel, {
			name = "NextUnlock",
			text = "",
			pos = UDim2.new(0, 12, 0, 112),
			size = UDim2.fromOffset(256, 18),
			scale = "xs",
			colorHex = UI_TOKENS.palette.textMuted,
			alignment = Enum.TextXAlignment.Left,
		})
		self.goalsNextUnlock.AnchorPoint = Vector2.new(0, 0.5)
		self.goalsSessionNote = makeLabel(self.goalsPanel, {
			name = "SessionOnly",
			text = t(self.lang, "lobby.sessionOnly"),
			pos = UDim2.new(0, 12, 0, 132),
			size = UDim2.fromOffset(256, 16),
			scale = "xs",
			colorHex = UI_TOKENS.palette.textMuted,
			alignment = Enum.TextXAlignment.Left,
		})
		self.goalsSessionNote.AnchorPoint = Vector2.new(0, 0.5)
		-- ── JIT-подсказка обучения + скип ──
		self.tutorialPanel = makePanel(self.root, {
			name = "TutorialHint",
			pos = UDim2.new(0.5, 0, 0.78, 0),
			size = UDim2.fromOffset(380, 64),
			bgHex = UI_TOKENS.hudTokens.eventBanner.bg,
			transparency = 0.1,
			radiusName = "lg",
			borderHex = UI_TOKENS.palette.accent,
			anchor = Vector2.new(0.5, 0.5),
		})
		self.tutorialPanel.Visible = false
		self.tutorialLabel = makeLabel(self.tutorialPanel, {
			name = "HintText",
			text = "",
			pos = UDim2.new(0, 20, 0.5, 0),
			size = UDim2.fromOffset(260, 48),
			scale = "md",
			colorHex = UI_TOKENS.palette.text,
			alignment = Enum.TextXAlignment.Left,
		})
		self.tutorialLabel.AnchorPoint = Vector2.new(0, 0.5)
		self.tutorialSkipBtn = makeButton(self.tutorialPanel, {
			name = "Skip",
			text = t(self.lang, "tutorial.skip"),
			pos = UDim2.new(1, -12, 0.5, 0),
			size = UDim2.fromOffset(110, 34),
			variant = "ghost",
			anchor = Vector2.new(1, 0.5),
			scale = "xs",
		})
		self.tutorialSkipBtn.MouseButton1Click:Connect(function()
			self.tutorial:skip()
			self:hideTutorialHint()
		end)
		self.flexLabel = makeLabel(self.root, {
			name = "FlexReward",
			text = "",
			pos = UDim2.fromScale(0.5, 0.22),
			size = UDim2.fromOffset(440, 40),
			scale = "xl",
			colorHex = UI_TOKENS.palette.accent,
		})
		self.flexLabel.Font = UI_FONT_BOLD
		self.flexLabel.TextStrokeTransparency = 0.25
		self.flexLabel.Visible = false
		self.mismatchPanel = makePanel(self.root, {
			name = "HudMismatchBanner",
			pos = UDim2.new(0.5, 0, 0, UI_SAFE_TOP + 86),
			size = UDim2.fromOffset(480, 36),
			bgHex = UI_TOKENS.palette.warning,
			transparency = 0.05,
			radiusName = "md",
			anchor = Vector2.new(0.5, 0),
		})
		self.mismatchPanel.Visible = false
		self.mismatchLabel = makeLabel(self.mismatchPanel, {
			name = "Text",
			text = "",
			pos = UDim2.new(0.5, 0, 0.5, 0),
			size = UDim2.fromOffset(460, 30),
			scale = "sm",
			colorHex = UI_TOKENS.palette.bg,
		})
		-- ── Мобильные контролы + эхо ввода ──
		local wrappedHooks = self:makeControlHooks()
		self.controls = UiMobileControls.new(self.root, wrappedHooks, self.sound, self.lang, self.isMobile)
		self.controls:setReducedEffects(self.settings.reducedEffects)
		-- ── Overlay-экраны ──
		-- Loading.
		self.loadingOverlay = makeOverlay(self.root, "LoadingOverlay", 0.02)
		self.loadingOverlay.ZIndex = 7
		local loadPanel = makePanel(self.loadingOverlay, {
			name = "LoadingPanel",
			pos = UDim2.fromScale(0.5, 0.5),
			size = UDim2.fromOffset(500, 280),
			bgHex = UI_TOKENS.palette.surface,
			radiusName = "lg",
			borderHex = UI_TOKENS.palette.border,
			anchor = Vector2.new(0.5, 0.5),
		})
		self.loadingTitle = makeLabel(loadPanel, {
			name = "Title",
			text = t(self.lang, "loading.title"),
			pos = UDim2.new(0.5, 0, 0, 44),
			size = UDim2.fromOffset(440, 34),
			scale = "lg",
			colorHex = UI_TOKENS.palette.text,
		})
		self.loadingPercent = makeLabel(loadPanel, {
			name = "Percent",
			text = "",
			pos = UDim2.new(0.5, 0, 0, 88),
			size = UDim2.fromOffset(200, 22),
			scale = "md",
			colorHex = UI_TOKENS.palette.accent,
		})
		local loadTrack = makePanel(loadPanel, {
			name = "ProgressTrack",
			pos = UDim2.new(0.5, 0, 0, 118),
			size = UDim2.fromOffset(400, 14),
			bgHex = UI_TOKENS.palette.bg,
			radiusName = "pill",
			anchor = Vector2.new(0.5, 0.5),
		})
		local loadingFill = Instance.new("Frame")
		loadingFill.Name = "Fill"
		loadingFill.Size = UDim2.fromScale(0, 1)
		loadingFill.BackgroundColor3 = paletteColor("accent")
		loadingFill.BorderSizePixel = 0
		loadingFill.Parent = loadTrack
		local lfCorner = Instance.new("UICorner")
		lfCorner.CornerRadius = UDim.new(1, 0)
		lfCorner.Parent = loadingFill
		self.loadingFill = loadingFill
		self.loadingTip = makeLabel(loadPanel, {
			name = "Tip",
			text = "",
			pos = UDim2.new(0.5, 0, 0, 160),
			size = UDim2.fromOffset(440, 44),
			scale = "sm",
			colorHex = UI_TOKENS.palette.textMuted,
		})
		self.loadingTimer = makeLabel(loadPanel, {
			name = "Timer",
			text = "",
			pos = UDim2.new(0.5, 0, 0, 202),
			size = UDim2.fromOffset(300, 20),
			scale = "xs",
			colorHex = UI_TOKENS.palette.textMuted,
		})
		self.loadingCancelBtn = makeButton(loadPanel, {
			name = "Cancel",
			text = t(self.lang, "loading.cancel"),
			pos = UDim2.new(0.5, 0, 0, 240),
			size = UDim2.fromOffset(180, UI_TOKENS.lobbyTokens.buttons.touchHeightPx),
			variant = "secondary",
			anchor = Vector2.new(0.5, 0.5),
			scale = "md",
		})
		self.loadingCancelBtn.MouseButton1Click:Connect(function()
			self.loading:cancel()
			self.loadingOverlay.Visible = false
			self:goMenu()
		end)
		-- Меню (повторный вход → «Быстрый матч»).
		self.menuOverlay = makeOverlay(self.root, "MenuOverlay", 0.02)
		self.menuOverlay.ZIndex = 6
		local menuPanel = makePanel(self.menuOverlay, {
			name = "MenuPanel",
			pos = UDim2.fromScale(0.5, 0.5),
			size = UDim2.fromOffset(560, 560),
			bgHex = UI_TOKENS.palette.surface,
			radiusName = "lg",
			borderHex = UI_TOKENS.palette.border,
			anchor = Vector2.new(0.5, 0.5),
		})
		self.menuTitle = makeLabel(menuPanel, {
			name = "Title",
			text = t(self.lang, "lobby.title"),
			pos = UDim2.new(0.5, 0, 0, 46),
			size = UDim2.fromOffset(480, 42),
			scale = "display",
			colorHex = UI_TOKENS.palette.text,
		})
		self.menuSubtitle = makeLabel(menuPanel, {
			name = "Subtitle",
			text = t(self.lang, "lobby.subtitle"),
			pos = UDim2.new(0.5, 0, 0, 88),
			size = UDim2.fromOffset(480, 24),
			scale = "md",
			colorHex = UI_TOKENS.palette.textMuted,
		})
		self.menuQuickBtn = makeButton(menuPanel, {
			name = "QuickMatch",
			text = t(self.lang, UI_TOKENS.lobbyTokens.quickMatch.labelKey),
			pos = UDim2.new(0.5, 0, 0, 136),
			size = UDim2.fromOffset(380, UI_TOKENS.lobbyTokens.buttons.touchHeightPx),
			variant = "primary",
			anchor = Vector2.new(0.5, 0.5),
			scale = "lg",
		})
		self.menuQuickBtn.MouseButton1Click:Connect(function()
			return self:startQuickMatch()
		end)
		self.menuCustomizeBtn = makeButton(menuPanel, {
			name = "Customize",
			text = t(self.lang, UI_TOKENS.lobbyTokens.lobbyOptional.labelKey),
			pos = UDim2.new(0.5, 0, 0, 204),
			size = UDim2.fromOffset(380, UI_TOKENS.lobbyTokens.buttons.touchHeightPx),
			variant = "secondary",
			anchor = Vector2.new(0.5, 0.5),
			scale = "md",
		})
		self.menuCustomizeBtn.MouseButton1Click:Connect(function()
			return self:openLobby()
		end)
		self.menuSettingsBtn = makeButton(menuPanel, {
			name = "Settings",
			text = t(self.lang, "lobby.settings"),
			pos = UDim2.new(0.5, 0, 0, 272),
			size = UDim2.fromOffset(380, UI_TOKENS.lobbyTokens.buttons.heightPx),
			variant = "secondary",
			anchor = Vector2.new(0.5, 0.5),
			scale = "md",
		})
		self.menuSettingsBtn.MouseButton1Click:Connect(function()
			return self:openSettings()
		end)
		self.menuTutorialBtn = makeButton(menuPanel, {
			name = "ReplayTutorial",
			text = t(self.lang, "lobby.tutorial"),
			pos = UDim2.new(0.5, 0, 0, 328),
			size = UDim2.fromOffset(380, UI_TOKENS.lobbyTokens.buttons.heightPx),
			variant = "secondary",
			anchor = Vector2.new(0.5, 0.5),
			scale = "md",
		})
		self.menuTutorialBtn.MouseButton1Click:Connect(function()
			return self:repeatTutorial()
		end)
		self.menuSocialBtn = makeButton(menuPanel, {
			name = "InviteFriends",
			text = t(self.lang, "lobby.social.friends"),
			pos = UDim2.new(0.5, 0, 0, 384),
			size = UDim2.fromOffset(380, UI_TOKENS.lobbyTokens.buttons.heightPx),
			variant = "ghost",
			anchor = Vector2.new(0.5, 0.5),
			scale = "sm",
		})
		self.menuSocialBtn.MouseButton1Click:Connect(function()
			return self:promptInvite()
		end)
		self.menuSocialNote = makeLabel(menuPanel, {
			name = "SocialNote",
			text = t(self.lang, "lobby.social.note"),
			pos = UDim2.new(0.5, 0, 0, 428),
			size = UDim2.fromOffset(460, 20),
			scale = "xs",
			colorHex = UI_TOKENS.palette.textMuted,
		})
		-- Лобби (опционально по «Настроить»: формат/режим/стадион).
		self.lobbyOverlay = makeOverlay(self.root, "LobbyOverlay", 0.1)
		self.lobbyOverlay.ZIndex = 8
		local lobbyPanel = makePanel(self.lobbyOverlay, {
			name = "LobbyPanel",
			pos = UDim2.fromScale(0.5, 0.5),
			size = UDim2.fromOffset(460, 360),
			bgHex = UI_TOKENS.palette.surface,
			radiusName = "lg",
			borderHex = UI_TOKENS.palette.border,
			anchor = Vector2.new(0.5, 0.5),
		})
		self.lobbyTitle = makeLabel(lobbyPanel, {
			name = "Title",
			text = t(self.lang, "lobby.customizeTitle"),
			pos = UDim2.new(0.5, 0, 0, 34),
			size = UDim2.fromOffset(400, 30),
			scale = "lg",
			colorHex = UI_TOKENS.palette.text,
		})
		self.lobbyFormatLabel = makeLabel(lobbyPanel, {
			name = "FormatLabel",
			text = t(self.lang, "lobby.format"),
			pos = UDim2.new(0, 30, 0, 90),
			size = UDim2.fromOffset(140, 24),
			scale = "md",
			colorHex = UI_TOKENS.palette.textMuted,
			alignment = Enum.TextXAlignment.Left,
		})
		self.lobbyFormatLabel.AnchorPoint = Vector2.new(0, 0.5)
		self.lobbyFormatBtn = makeButton(lobbyPanel, {
			name = "FormatValue",
			text = t(self.lang, "lobby.format.3v3"),
			pos = UDim2.new(0, 200, 0, 78),
			size = UDim2.fromOffset(220, 40),
			variant = "secondary",
			scale = "md",
		})
		self.lobbyFormatBtn.MouseButton1Click:Connect(function()
			return self:cycleLobbyFormat()
		end)
		self.lobbyModeLabel = makeLabel(lobbyPanel, {
			name = "ModeLabel",
			text = t(self.lang, "lobby.mode"),
			pos = UDim2.new(0, 30, 0, 146),
			size = UDim2.fromOffset(140, 24),
			scale = "md",
			colorHex = UI_TOKENS.palette.textMuted,
			alignment = Enum.TextXAlignment.Left,
		})
		self.lobbyModeLabel.AnchorPoint = Vector2.new(0, 0.5)
		self.lobbyModeBtn = makeButton(lobbyPanel, {
			name = "ModeValue",
			text = t(self.lang, "lobby.mode.arcade"),
			pos = UDim2.new(0, 200, 0, 134),
			size = UDim2.fromOffset(220, 40),
			variant = "secondary",
			scale = "md",
		})
		self.lobbyModeBtn.MouseButton1Click:Connect(function()
			return self:cycleLobbyMode()
		end)
		self.lobbyStadiumLabel = makeLabel(lobbyPanel, {
			name = "Stadium",
			text = t(self.lang, "lobby.stadium") .. ": " .. t(self.lang, "lobby.stadium.default"),
			pos = UDim2.new(0, 30, 0, 204),
			size = UDim2.fromOffset(390, 24),
			scale = "sm",
			colorHex = UI_TOKENS.palette.textMuted,
			alignment = Enum.TextXAlignment.Left,
		})
		self.lobbyStadiumLabel.AnchorPoint = Vector2.new(0, 0.5)
		self.lobbyStartBtn = makeButton(lobbyPanel, {
			name = "Start",
			text = t(self.lang, "lobby.start"),
			pos = UDim2.new(0.5, 0, 0, 268),
			size = UDim2.fromOffset(240, UI_TOKENS.lobbyTokens.buttons.touchHeightPx),
			variant = "primary",
			anchor = Vector2.new(0.5, 0.5),
			scale = "md",
		})
		self.lobbyStartBtn.MouseButton1Click:Connect(function()
			return self:startQuickMatch()
		end)
		self.lobbyBackBtn = makeButton(lobbyPanel, {
			name = "Back",
			text = t(self.lang, "lobby.cancel"),
			pos = UDim2.new(0.5, 0, 0, 324),
			size = UDim2.fromOffset(180, UI_TOKENS.lobbyTokens.buttons.heightPx),
			variant = "ghost",
			anchor = Vector2.new(0.5, 0.5),
			scale = "sm",
		})
		self.lobbyBackBtn.MouseButton1Click:Connect(function()
			self.lobbyOverlay.Visible = false
		end)
		-- Настройки (оверлей без паузы матча; blocksSnapshots = false).
		self.settingsOverlay = makeOverlay(self.root, "SettingsOverlay", 0.2)
		self.settingsOverlay.ZIndex = 9
		local setPanel = makePanel(self.settingsOverlay, {
			name = "SettingsPanel",
			pos = UDim2.fromScale(0.5, 0.5),
			size = UDim2.fromOffset(620, 640),
			bgHex = UI_TOKENS.palette.surface,
			radiusName = "lg",
			borderHex = UI_TOKENS.palette.border,
			anchor = Vector2.new(0.5, 0.5),
		})
		self.settingsTitle = makeLabel(setPanel, {
			name = "Title",
			text = t(self.lang, "settings.title"),
			pos = UDim2.new(0.5, 0, 0, 28),
			size = UDim2.fromOffset(560, 30),
			scale = "lg",
			colorHex = UI_TOKENS.palette.text,
		})
		self.settingsNote = makeLabel(setPanel, {
			name = "OnlineNote",
			text = t(self.lang, "settings.onlineNote"),
			pos = UDim2.new(0.5, 0, 0, 54),
			size = UDim2.fromOffset(560, 18),
			scale = "xs",
			colorHex = UI_TOKENS.palette.textMuted,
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
				if not (i < #BUTTON_ROW_ORDER) then
					break
				end
				local key = BUTTON_ROW_ORDER[i + 1]
				self:buildSettingsRow(setPanel, key, 76 + i * 42)
			end
		end
		self.settingsReplayBtn = makeButton(setPanel, {
			name = "ReplayTutorial",
			text = t(self.lang, "settings.replayTutorial"),
			pos = UDim2.new(0, 30, 0, 558),
			size = UDim2.fromOffset(240, 44),
			variant = "secondary",
			scale = "sm",
		})
		self.settingsReplayBtn.MouseButton1Click:Connect(function()
			return self:repeatTutorial()
		end)
		self.settingsCloseBtn = makeButton(setPanel, {
			name = "Close",
			text = t(self.lang, "settings.back"),
			pos = UDim2.new(1, -30, 0, 558),
			size = UDim2.fromOffset(220, 44),
			variant = "primary",
			anchor = Vector2.new(1, 0),
			scale = "md",
		})
		self.settingsCloseBtn.MouseButton1Click:Connect(function()
			return self:closeSettings()
		end)
		-- Spectator (join-in-progress ≤3 с, кнопка «В игру»).
		self.spectatorOverlay = makeOverlay(self.root, "SpectatorOverlay", 0.25)
		self.spectatorOverlay.ZIndex = 6
		local specPanel = makePanel(self.spectatorOverlay, {
			name = "SpectatorPanel",
			pos = UDim2.fromScale(0.5, 0.5),
			size = UDim2.fromOffset(460, 280),
			bgHex = UI_TOKENS.palette.surface,
			radiusName = "lg",
			borderHex = UI_TOKENS.palette.border,
			anchor = Vector2.new(0.5, 0.5),
		})
		self.spectatorTitle = makeLabel(specPanel, {
			name = "Title",
			text = t(self.lang, "spectator.title"),
			pos = UDim2.new(0.5, 0, 0, 44),
			size = UDim2.fromOffset(400, 32),
			scale = "lg",
			colorHex = UI_TOKENS.palette.text,
		})
		self.spectatorWait = makeLabel(specPanel, {
			name = "Wait",
			text = t(self.lang, "spectator.waiting"),
			pos = UDim2.new(0.5, 0, 0, 96),
			size = UDim2.fromOffset(400, 26),
			scale = "md",
			colorHex = UI_TOKENS.palette.textMuted,
		})
		self.spectatorCountdown = makeLabel(specPanel, {
			name = "Countdown",
			text = "",
			pos = UDim2.new(0.5, 0, 0, 134),
			size = UDim2.fromOffset(400, 22),
			scale = "sm",
			colorHex = UI_TOKENS.palette.accent,
		})
		self.spectatorJoinBtn = makeButton(specPanel, {
			name = "JoinNow",
			text = t(self.lang, UI_TOKENS.lobbyTokens.joinInProgress.enterLabelKey),
			pos = UDim2.new(0.5, 0, 0, 206),
			size = UDim2.fromOffset(260, UI_TOKENS.lobbyTokens.buttons.touchHeightPx),
			variant = "primary",
			anchor = Vector2.new(0.5, 0.5),
			scale = "lg",
		})
		self.spectatorJoinBtn.MouseButton1Click:Connect(function()
			self.spectator:joinNow()
			self.spectatorOverlay.Visible = false
			self.controls:setVisible(true)
			self:requestResync()
		end)
		-- Resync / reconnect (понятная причина + путь назад).
		self.resyncOverlay = makeOverlay(self.root, "ResyncOverlay", 0.12)
		self.resyncOverlay.ZIndex = 8
		local rsPanel = makePanel(self.resyncOverlay, {
			name = "ResyncPanel",
			pos = UDim2.fromScale(0.5, 0.5),
			size = UDim2.fromOffset(480, 300),
			bgHex = UI_TOKENS.palette.surface,
			radiusName = "lg",
			borderHex = UI_TOKENS.palette.border,
			anchor = Vector2.new(0.5, 0.5),
		})
		self.resyncTitle = makeLabel(rsPanel, {
			name = "Title",
			text = t(self.lang, "resync.title"),
			pos = UDim2.new(0.5, 0, 0, 44),
			size = UDim2.fromOffset(420, 32),
			scale = "lg",
			colorHex = UI_TOKENS.palette.text,
		})
		self.resyncReason = makeLabel(rsPanel, {
			name = "Reason",
			text = "",
			pos = UDim2.new(0.5, 0, 0, 102),
			size = UDim2.fromOffset(420, 48),
			scale = "md",
			colorHex = UI_TOKENS.palette.warning,
		})
		self.resyncWaiting = makeLabel(rsPanel, {
			name = "Waiting",
			text = t(self.lang, "resync.waiting"),
			pos = UDim2.new(0.5, 0, 0, 148),
			size = UDim2.fromOffset(420, 20),
			scale = "sm",
			colorHex = UI_TOKENS.palette.textMuted,
		})
		self.resyncRetryBtn = makeButton(rsPanel, {
			name = "Retry",
			text = t(self.lang, "resync.retry"),
			pos = UDim2.new(0, 28, 0, 226),
			size = UDim2.fromOffset(190, 48),
			variant = "primary",
			scale = "md",
		})
		self.resyncRetryBtn.MouseButton1Click:Connect(function()
			return self:onResyncRetry()
		end)
		self.resyncBackBtn = makeButton(rsPanel, {
			name = "BackToMenu",
			text = t(self.lang, "resync.backToMenu"),
			pos = UDim2.new(1, -28, 0, 226),
			size = UDim2.fromOffset(190, 48),
			variant = "secondary",
			anchor = Vector2.new(1, 0),
			scale = "md",
		})
		self.resyncBackBtn.MouseButton1Click:Connect(function()
			self.resync:clear()
			self.resyncOverlay.Visible = false
			self.loading:stop()
			self:goMenu()
		end)
		-- Экран результата (счёт, MVP/статистика, «Ещё матч»/«В меню», карточка удара TBD, XP P1).
		self.resultOverlay = makeOverlay(self.root, "ResultOverlay", 0.08)
		self.resultOverlay.ZIndex = 7
		local resPanel = makePanel(self.resultOverlay, {
			name = "ResultPanel",
			pos = UDim2.fromScale(0.5, 0.5),
			size = UDim2.fromOffset(540, 620),
			bgHex = UI_TOKENS.palette.surface,
			radiusName = "lg",
			borderHex = UI_TOKENS.palette.border,
			anchor = Vector2.new(0.5, 0.5),
		})
		self.resultTitle = makeLabel(resPanel, {
			name = "Title",
			text = t(self.lang, "result.title"),
			pos = UDim2.new(0.5, 0, 0, 32),
			size = UDim2.fromOffset(480, 26),
			scale = "md",
			colorHex = UI_TOKENS.palette.textMuted,
		})
		self.resultOutcome = makeLabel(resPanel, {
			name = "Outcome",
			text = "",
			pos = UDim2.new(0.5, 0, 0, 70),
			size = UDim2.fromOffset(480, 38),
			scale = "xl",
			colorHex = UI_TOKENS.palette.accent,
		})
		self.resultScore = makeLabel(resPanel, {
			name = "Score",
			text = "0 : 0",
			pos = UDim2.new(0.5, 0, 0, 120),
			size = UDim2.fromOffset(480, 48),
			scale = "display",
			colorHex = UI_TOKENS.palette.text,
		})
		self.resultMvp = makeLabel(resPanel, {
			name = "Mvp",
			text = "",
			pos = UDim2.new(0.5, 0, 0, 166),
			size = UDim2.fromOffset(480, 22),
			scale = "md",
			colorHex = UI_TOKENS.palette.warning,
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
				if not (i < 5) then
					break
				end
				local line = makeLabel(resPanel, {
					name = "Stat_" .. tostring(i),
					text = "",
					pos = UDim2.new(0.5, 0, 0, 202 + i * 26),
					size = UDim2.fromOffset(460, 22),
					scale = "sm",
					colorHex = UI_TOKENS.palette.text,
				})
				local _exp = self.resultStatLines
				table.insert(_exp, line)
			end
		end
		self.resultFirstGoal = makeLabel(resPanel, {
			name = "FirstGoalFlex",
			text = t(self.lang, "result.firstGoalFlex"),
			pos = UDim2.new(0.5, 0, 0, 344),
			size = UDim2.fromOffset(480, 26),
			scale = "md",
			colorHex = UI_TOKENS.palette.accent,
		})
		self.resultShotCard = makeLabel(resPanel, {
			name = "ShotCard",
			text = t(self.lang, "result.shotCard"),
			pos = UDim2.new(0.5, 0, 0, 382),
			size = UDim2.fromOffset(480, 22),
			scale = "sm",
			colorHex = UI_TOKENS.palette.textMuted,
		})
		self.resultXp = makeLabel(resPanel, {
			name = "XpPlaceholder",
			text = t(self.lang, "result.xp"),
			pos = UDim2.new(0.5, 0, 0, 412),
			size = UDim2.fromOffset(480, 22),
			scale = "sm",
			colorHex = UI_TOKENS.palette.textMuted,
		})
		self.resultAgainBtn = makeButton(resPanel, {
			name = "PlayAgain",
			text = t(self.lang, "result.again"),
			pos = UDim2.new(0, 28, 0, 540),
			size = UDim2.fromOffset(230, UI_TOKENS.lobbyTokens.buttons.touchHeightPx),
			variant = "primary",
			scale = "md",
		})
		self.resultAgainBtn.MouseButton1Click:Connect(function()
			return self:playAgain()
		end)
		self.resultMenuBtn = makeButton(resPanel, {
			name = "ToMenu",
			text = t(self.lang, "result.toMenu"),
			pos = UDim2.new(1, -28, 0, 540),
			size = UDim2.fromOffset(230, UI_TOKENS.lobbyTokens.buttons.touchHeightPx),
			variant = "secondary",
			anchor = Vector2.new(1, 0),
			scale = "md",
		})
		self.resultMenuBtn.MouseButton1Click:Connect(function()
			return self:goMenu()
		end)
		-- Звук — применить сессионные настройки.
		self:applySoundSettings()
		self:refreshSettings()
		self:refreshGoals()
		self:refreshTutorialButton()
		self:refreshLoadingView()
		self:refreshMenu()
		-- Воронка: первый запуск → сразу матч 3v3 (loading до первого снапшота), повторный → меню.
		self.goalsPanel.Visible = false
		self.controls:setVisible(false)
		self:hideHudForMenu(true)
		if self.funnel.directToMatch then
			self:startLoadingDirect()
		else
			self:goMenu()
		end
		local runService = game:GetService("RunService")
		self.runConnection = runService.RenderStepped:Connect(function(dt)
			self:onTick(dt)
		end)
	end
	function RobloxUI:hintTextForButton(button, hints)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #hints) then
					break
				end
				local h = hints[i + 1]
				if h.button == button then
					return if self.lang == "ru" then h.ru else h.en
				end
			end
		end
		return nil
	end
	function RobloxUI:makeControlHooks()
		local ext = self.hooks
		return {
			onStick = function(x, z)
				if ext ~= nil and ext.onStick ~= nil then
					ext.onStick(x, z)
				end
				if x ~= 0 or z ~= 0 then
					self:onTutorialAction("move")
				end
			end,
			onButtonDown = function(button)
				if ext ~= nil and ext.onButtonDown ~= nil then
					ext.onButtonDown(button)
				end
				if button == "A" then
					self:onTutorialAction("pass")
				elseif button == "B" then
					self:onTutorialAction("shoot")
				elseif button == "X" then
					self:onTutorialAction("tackle")
				end
			end,
			onButtonUp = function(button)
				if ext ~= nil and ext.onButtonUp ~= nil then
					ext.onButtonUp(button)
				end
			end,
			onSwipe = function(dx, dz)
				if ext ~= nil and ext.onSwipe ~= nil then
					ext.onSwipe(dx, dz)
				end
			end,
		}
	end
	function RobloxUI:onTutorialAction(step)
		local now = os.clock()
		self.tutorial:notifyAction(step, now)
		if self.tutorialPanelActive then
			local hint = self.tutorial:activeHint(now)
			if hint == nil then
				self:hideTutorialHint()
			end
		end
	end
	function RobloxUI:settingLabelKey(key)
		if key == "master" then
			return "settings.master"
		end
		if key == "music" then
			return "settings.music"
		end
		if key == "sfx" then
			return "settings.sfx"
		end
		if key == "mute" then
			return "settings.mute"
		end
		if key == "quality" then
			return "settings.quality"
		end
		if key == "uiScale" then
			return "settings.uiScale"
		end
		if key == "colorBlind" then
			return "settings.colorBlind"
		end
		if key == "cameraShake" then
			return "settings.cameraShake"
		end
		if key == "showHints" then
			return "settings.showHints"
		end
		if key == "language" then
			return "settings.language"
		end
		return "settings.reducedEffects"
	end
	function RobloxUI:buildSettingsRow(panel, key, y)
		local labelKey = self:settingLabelKey(key)
		local lbl = makeLabel(panel, {
			name = "Lbl_" .. key,
			text = t(self.lang, labelKey),
			pos = UDim2.fromOffset(160, y + 16),
			size = UDim2.fromOffset(290, 28),
			scale = "sm",
			colorHex = UI_TOKENS.palette.text,
			alignment = Enum.TextXAlignment.Left,
		})
		local isStep = key == "master" or key == "music" or key == "sfx" or key == "uiScale"
		local minus = nil
		local plus = nil
		local value
		if isStep then
			minus = makeButton(panel, {
				name = "Minus_" .. key,
				text = t(self.lang, "common.minus"),
				pos = UDim2.fromOffset(318, y),
				size = UDim2.fromOffset(44, 34),
				variant = "secondary",
				scale = "md",
			})
			value = makeButton(panel, {
				name = "Val_" .. key,
				text = "",
				pos = UDim2.fromOffset(366, y),
				size = UDim2.fromOffset(120, 34),
				variant = "ghost",
				scale = "sm",
			})
			plus = makeButton(panel, {
				name = "Plus_" .. key,
				text = t(self.lang, "common.plus"),
				pos = UDim2.fromOffset(490, y),
				size = UDim2.fromOffset(44, 34),
				variant = "secondary",
				scale = "md",
			})
			minus.MouseButton1Click:Connect(function()
				return self:adjustSetting(key, -1)
			end)
			plus.MouseButton1Click:Connect(function()
				return self:adjustSetting(key, 1)
			end)
			value.MouseButton1Click:Connect(function()
				return self:adjustSetting(key, 1)
			end)
		else
			value = makeButton(panel, {
				name = "Val_" .. key,
				text = "",
				pos = UDim2.fromOffset(318, y),
				size = UDim2.fromOffset(240, 34),
				variant = "secondary",
				scale = "sm",
			})
			value.MouseButton1Click:Connect(function()
				return self:toggleSetting(key)
			end)
		end
		self.settingsRows[key] = {
			label = lbl,
			value = value,
			minus = minus,
			plus = plus,
			labelKey = labelKey,
		}
	end
	function RobloxUI:refreshSettings()
		local keys = objectKeys(self.settingsRows)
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
				local key = keys[i + 1]
				local row = self.settingsRows[key]
				row.label.Text = t(self.lang, row.labelKey)
				row.value.Text = self:settingValueText(key)
				if row.minus ~= nil then
					row.minus.Text = t(self.lang, "common.minus")
				end
				if row.plus ~= nil then
					row.plus.Text = t(self.lang, "common.plus")
				end
			end
		end
		self.settingsTitle.Text = t(self.lang, "settings.title")
		self.settingsNote.Text = t(self.lang, "settings.onlineNote")
		self.settingsReplayBtn.Text = t(self.lang, "settings.replayTutorial")
		self.settingsCloseBtn.Text = t(self.lang, "settings.back")
	end
	function RobloxUI:settingValueText(key)
		if key == "master" then
			return tostring(math.floor(self.settings.masterVolume * 100 + 0.5)) .. "%"
		end
		if key == "music" then
			return tostring(math.floor(self.settings.musicVolume * 100 + 0.5)) .. "%"
		end
		if key == "sfx" then
			return tostring(math.floor(self.settings.sfxVolume * 100 + 0.5)) .. "%"
		end
		if key == "uiScale" then
			return tostring(math.floor(self.settings.uiScale * 100 + 0.5)) .. "%"
		end
		if key == "mute" then
			return t(self.lang, if self.settings.muted then "common.on" else "common.off")
		end
		if key == "quality" then
			return t(self.lang, "settings.quality." .. self.settings.quality)
		end
		if key == "colorBlind" then
			return t(self.lang, "settings.colorBlind." .. self.settings.colorBlind)
		end
		if key == "cameraShake" then
			return t(self.lang, if self.settings.cameraShake then "common.on" else "common.off")
		end
		if key == "showHints" then
			return t(self.lang, if self.settings.showHints then "common.on" else "common.off")
		end
		if key == "language" then
			return t(self.lang, "settings.language." .. self.settings.lang)
		end
		return t(self.lang, if self.settings.reducedEffects then "common.on" else "common.off")
	end
	function RobloxUI:adjustSetting(key, dir)
		local step = defaultVolumeStep()
		if key == "master" then
			self.settings.masterVolume = clampVolume(stepVolume(self.settings.masterVolume, dir))
			self:applySoundSettings()
		elseif key == "music" then
			self.settings.musicVolume = clampVolume(stepVolume(self.settings.musicVolume, dir))
			self:applySoundSettings()
		elseif key == "sfx" then
			self.settings.sfxVolume = clampVolume(stepVolume(self.settings.sfxVolume, dir))
			self:applySoundSettings()
		elseif key == "uiScale" then
			self.settings.uiScale = stepUiScale(self.settings.uiScale, dir)
			self.scale.Scale = clampUiScale(self.settings.uiScale)
		end
		local _ = step
		local _1 = nil
		self:refreshSettings()
	end
	function RobloxUI:toggleSetting(key)
		if key == "mute" then
			self.settings.muted = not self.settings.muted
			self:applySoundSettings()
		elseif key == "quality" then
			local q = nextQuality(self.settings.quality)
			setQuality(self.settings, q)
			if self.hooks ~= nil and self.hooks.onQualityChange ~= nil then
				self.hooks.onQualityChange(q)
			end
		elseif key == "colorBlind" then
			self.settings.colorBlind = nextColorBlind(self.settings.colorBlind)
			self:restyleMarkers()
		elseif key == "cameraShake" then
			self.settings.cameraShake = not self.settings.cameraShake
		elseif key == "showHints" then
			self.settings.showHints = not self.settings.showHints
			self.tutorial:setEnabled(self.settings.showHints)
			if not self.settings.showHints then
				self:hideTutorialHint()
			end
		elseif key == "language" then
			self.settings.lang = if self.settings.lang == "ru" then "en" else "ru"
			self.lang = self.settings.lang
			self:applyLocale()
		elseif key == "reducedEffects" then
			self.settings.reducedEffects = not self.settings.reducedEffects
			self.controls:setReducedEffects(self.settings.reducedEffects)
			if self.settings.reducedEffects then
				self.settings.cameraShake = false
			end
		end
		self:refreshSettings()
	end
	function RobloxUI:applySoundSettings()
		self.sound:setVolumes(self.settings.masterVolume, self.settings.musicVolume, self.settings.sfxVolume, self.settings.muted)
	end
	function RobloxUI:refreshMenu()
		self.menuTitle.Text = t(self.lang, "lobby.title")
		self.menuSubtitle.Text = t(self.lang, "lobby.subtitle")
		self.menuQuickBtn.Text = t(self.lang, UI_TOKENS.lobbyTokens.quickMatch.labelKey)
		self.menuCustomizeBtn.Text = t(self.lang, UI_TOKENS.lobbyTokens.lobbyOptional.labelKey)
		self.menuSettingsBtn.Text = t(self.lang, "lobby.settings")
		self.menuTutorialBtn.Text = t(self.lang, "lobby.tutorial")
		self.menuSocialBtn.Text = t(self.lang, "lobby.social.friends")
		self.menuSocialNote.Text = t(self.lang, "lobby.social.note")
		self.lobbyTitle.Text = t(self.lang, "lobby.customizeTitle")
		self.lobbyFormatLabel.Text = t(self.lang, "lobby.format")
		self.lobbyModeLabel.Text = t(self.lang, "lobby.mode")
		self.lobbyStadiumLabel.Text = t(self.lang, "lobby.stadium") .. ": " .. t(self.lang, "lobby.stadium.default")
		self.lobbyStartBtn.Text = t(self.lang, "lobby.start")
		self.lobbyBackBtn.Text = t(self.lang, "lobby.cancel")
		self:refreshLobbyButtons()
		self.settingsButton.Text = t(self.lang, "settings.menuButton")
	end
	function RobloxUI:refreshLobbyButtons()
		local formats = UI_TOKENS.lobbyTokens.lobbyOptional.formats
		local modes = UI_TOKENS.lobbyTokens.lobbyOptional.modes
		if self.lobbyFormatIdx >= #formats then
			self.lobbyFormatIdx = 0
		end
		if self.lobbyModeIdx >= #modes then
			self.lobbyModeIdx = 0
		end
		local fmt = formats[self.lobbyFormatIdx + 1]
		local mode = modes[self.lobbyModeIdx + 1]
		self.lobbyFormatBtn.Text = t(self.lang, "lobby.format." .. fmt)
		self.lobbyModeBtn.Text = t(self.lang, "lobby.mode." .. mode)
	end
	function RobloxUI:refreshLoadingView()
		local v = self.loading:view()
		self.loadingTitle.Text = t(self.lang, "loading.title")
		self.loadingPercent.Text = tFormat(self.lang, "loading.progress", "p", tostring(v.percent))
		self.loadingFill.Size = UDim2.fromScale(math.clamp(v.progress, 0, 1), 1)
		self.loadingTip.Text = t(self.lang, "loading.tip") .. ": " .. t(self.lang, v.tipKey)
		self.loadingTimer.Text = tFormat(self.lang, "loading.timer", "s", tostring(math.ceil(v.remainingS)))
		self.loadingCancelBtn.Text = t(self.lang, "loading.cancel")
	end
	function RobloxUI:refreshGoals()
		self.goalsTitle.Text = t(self.lang, "lobby.sessionGoalsTitle")
		local list = self.goals:goals()
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.goalLabels) then
					break
				end
				if i < #list then
					local g = list[i + 1]
					local mark = if g.done then "[x] " else "[ ] "
					local suffix = if g.done then " " .. t(self.lang, "lobby.goalDone") else ""
					self.goalLabels[i + 1].Text = mark .. t(self.lang, g.labelKey) .. suffix
					self.goalLabels[i + 1].TextColor3 = if g.done then paletteColor("accent") else hexColor(UI_TOKENS.palette.text)
				else
					self.goalLabels[i + 1].Text = ""
				end
			end
		end
		local nextKey = self.goals:nextUnlockKey()
		self.goalsNextUnlock.Text = if nextKey ~= nil then tFormat(self.lang, "lobby.nextUnlock", "item", t(self.lang, nextKey)) else ""
		self.goalsSessionNote.Text = t(self.lang, "lobby.sessionOnly")
	end
	function RobloxUI:refreshTutorialButton()
		self.tutorialSkipBtn.Text = t(self.lang, "tutorial.skip")
	end
	function RobloxUI:refreshSpectator()
		self.spectatorTitle.Text = t(self.lang, "spectator.title")
		self.spectatorWait.Text = if self.spectator:isNoSlot() then t(self.lang, "spectator.noSlot") else t(self.lang, "spectator.waiting")
		self.spectatorCountdown.Text = if self.spectator:isNoSlot() then "" else tFormat(self.lang, "spectator.auto", "s", tostring(math.ceil(self.spectator:remainingS())))
		self.spectatorJoinBtn.Text = t(self.lang, UI_TOKENS.lobbyTokens.joinInProgress.enterLabelKey)
		self.spectatorJoinBtn.Visible = self.spectator:canJoin()
	end
	function RobloxUI:refreshResync()
		if not self.resyncOverlay.Visible then
			return nil
		end
		local active = self.resync:active(os.clock())
		self.resyncTitle.Text = t(self.lang, "resync.title")
		if active == nil then
			self.resyncReason.Text = t(self.lang, "resync.reason.timeout")
		else
			self.resyncReason.Text = t(self.lang, active.reasonKey)
		end
		self.resyncWaiting.Text = t(self.lang, "resync.waiting")
		self.resyncRetryBtn.Text = t(self.lang, "resync.retry")
		self.resyncBackBtn.Text = t(self.lang, "resync.backToMenu")
	end
	function RobloxUI:refreshResult()
		self.resultTitle.Text = t(self.lang, "result.title")
		self.resultFirstGoal.Text = t(self.lang, "result.firstGoalFlex")
		self.resultShotCard.Text = t(self.lang, "result.shotCard")
		self.resultXp.Text = t(self.lang, "result.xp")
		self.resultAgainBtn.Text = t(self.lang, "result.again")
		self.resultMenuBtn.Text = t(self.lang, "result.toMenu")
	end
	function RobloxUI:applyLocale()
		self.controls:setLang(self.lang)
		self:refreshMenu()
		self:refreshSettings()
		self:refreshLoadingView()
		self:refreshGoals()
		self:refreshTutorialButton()
		self:refreshSpectator()
		self:refreshResync()
		self:refreshResult()
		self.halfLabel.Text = t(self.lang, if self.halfLabel.Text == t("en", "half.second") or self.halfLabel.Text == t("ru", "half.second") then "half.second" else "half.first")
		self.waitingLabel.Text = t(self.lang, "hud.waitingPlayers")
		if self.lastMismatch ~= nil and not self.lastMismatch.ok then
			self.mismatchLabel.Text = tFormatMany(self.lang, hudMismatchBannerKey(), {
				expected = self.lastMismatch.expected,
				actual = self.lastMismatch.actual,
			})
		end
	end
	function RobloxUI:promptInvite()
		local okSvc, svc = pcall(function()
			return game:GetService("SocialService")
		end)
		if not okSvc or svc == nil then
			return nil
		end
		pcall(function()
			return svc:PromptGameInvite(self.player)
		end)
	end
	function RobloxUI:hideHudForMenu(hide)
		self.scoreboard.Visible = not hide
		self.scoreLabel.Visible = not hide
		self.clockLabel.Visible = not hide
		self.halfLabel.Visible = not hide
		self.staminaRing.Visible = not hide
		self.chargeBarPanel.Visible = not hide
		self.passTargetLabel.Visible = false
		self.tacticLabel.Visible = not hide
		self.bannerLabel.Visible = false
		self.setPieceLabel.Visible = false
		self.restartLabel.Visible = false
		self.waitingLabel.Visible = false
		self.goalsPanel.Visible = not hide
	end
	function RobloxUI:showMatchHud()
		self.loadingOverlay.Visible = false
		self.menuOverlay.Visible = false
		self.lobbyOverlay.Visible = false
		self.resultOverlay.Visible = false
		self.spectatorOverlay.Visible = false
		self.resyncOverlay.Visible = false
		self.inMatchHud = true
		self:hideHudForMenu(false)
		self.goalsPanel.Visible = true
		self.controls:setVisible(true)
	end
	function RobloxUI:startLoadingDirect()
		self.loading:start()
		self.loadingOverlay.Visible = true
		self.menuOverlay.Visible = false
		self.lobbyOverlay.Visible = false
		self.resultOverlay.Visible = false
		self.settingsOverlay.Visible = false
		self.spectatorOverlay.Visible = false
		self.resyncOverlay.Visible = false
		self.inMatchHud = false
		self.controls:setVisible(false)
		self:hideHudForMenu(true)
		self.goalsPanel.Visible = false
		self:refreshLoadingView()
	end
	function RobloxUI:startQuickMatch()
		-- Демо (спеки A/C): токены лобби modes ["arcade","sim"] → серверные "A"/"C".
		local mode = if self.lobbyModeIdx == 1 then "C" else "A"
		local formats = UI_TOKENS.lobbyTokens.lobbyOptional.formats
		local fmt = formats[self.lobbyFormatIdx + 1]
		-- 11v11 заморожен (SPEC §12): на сервере normalizeArcadeFormatId всё равно вернёт 3v3.
		local formatId = if fmt == "5v5" then "5v5" else "3v3"
		local _result = self.hooks
		if _result ~= nil then
			_result = _result.onSelectMode
			if _result ~= nil then
				_result(mode, formatId)
			end
		end
		self.lobbyOverlay.Visible = false
		self.menuOverlay.Visible = false
		self.settingsOverlay.Visible = false
		self:resetMatchState()
		self:startLoadingDirect()
	end
	function RobloxUI:resetMatchState()
		self.goals:reset()
		self.tally.goals = 0
		self.tally.shots = 0
		self.tally.passes = 0
		self.tally.tackles = 0
		self.tally.saves = 0
		self.tally.mvpId = nil
		local _fn = self.tutorial
		_fn["repeat"](_fn, os.clock())
		self.tutorial:setEnabled(self.settings.showHints)
		self:refreshGoals()
		self:hideTutorialHint()
		self.resultGoalShown = false
		self.flexUntil = 0
		self.flexLabel.Visible = false
	end
	function RobloxUI:goMenu()
		self.hasPlayedBefore = true
		self.loading:stop()
		self.loadingOverlay.Visible = false
		self.lobbyOverlay.Visible = false
		self.resultOverlay.Visible = false
		self.spectatorOverlay.Visible = false
		self.resyncOverlay.Visible = false
		self.inMatchHud = false
		self.controls:setVisible(false)
		self:hideHudForMenu(true)
		self.goalsPanel.Visible = true
		self.menuOverlay.Visible = true
		self:refreshMenu()
		self:refreshGoals()
	end
	function RobloxUI:openLobby()
		self.lobbyOverlay.Visible = true
		self:refreshLobbyButtons()
	end
	function RobloxUI:cycleLobbyFormat()
		local formats = UI_TOKENS.lobbyTokens.lobbyOptional.formats
		-- Демо: 11v11 заморожен (SPEC §12) — цикл только по 3v3/5v5.
		do
			local guard = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					guard += 1
				else
					_shouldIncrement = true
				end
				if not (guard < #formats) then
					break
				end
				self.lobbyFormatIdx = (self.lobbyFormatIdx + 1) % #formats
				local f = formats[self.lobbyFormatIdx + 1]
				if f == "3v3" or f == "5v5" then
					break
				end
			end
		end
		self:refreshLobbyButtons()
	end
	function RobloxUI:cycleLobbyMode()
		local modes = UI_TOKENS.lobbyTokens.lobbyOptional.modes
		self.lobbyModeIdx = (self.lobbyModeIdx + 1) % #modes
		self:refreshLobbyButtons()
	end
	function RobloxUI:openSettings()
		self.openingSettings = true
		self.settingsOverlay.Visible = true
		self:refreshSettings()
	end
	function RobloxUI:closeSettings()
		self.openingSettings = false
		self.settingsOverlay.Visible = false
	end
	function RobloxUI:repeatTutorial()
		self.settings.showHints = true
		local _fn = self.tutorial
		_fn["repeat"](_fn, os.clock())
		self.tutorial:setEnabled(true)
		self:hideTutorialHint()
		self:refreshSettings()
		if self.menuOverlay.Visible or self.loadingOverlay.Visible then
			self:startQuickMatch()
		end
	end
	function RobloxUI:showResync(reason, persistent, fromLoading)
		self.resync:trigger(reason, os.clock(), persistent)
		self.resyncFromLoading = fromLoading
		self.resyncOverlay.Visible = true
		self:refreshResync()
	end
	function RobloxUI:onResyncRetry()
		self.resync:clear()
		self.resyncOverlay.Visible = false
		if self.resyncFromLoading then
			self.resyncFromLoading = false
			self.loading:start()
			self.loadingOverlay.Visible = true
			self:refreshLoadingView()
		else
			self:requestResync()
		end
		if self.inMatchHud then
			self.controls:setVisible(true)
		end
	end
	function RobloxUI:requestResync()
		pcall(function()
			local rs = game:GetService("ReplicatedStorage")
			local folder = rs:FindFirstChild("MutangolRemotes")
			if folder == nil then
				return nil
			end
			local remote = folder:FindFirstChild("resync")
			if remote == nil then
				return nil
			end
			remote:FireServer()
		end)
	end
	function RobloxUI:resetResyncTracking()
		self.resync:reset()
		self.resyncFromLoading = false
		self.resyncOverlay.Visible = false
	end
	function RobloxUI:setObserver(isObserver)
		if isObserver == self.observerMode then
			return nil
		end
		self.observerMode = isObserver
		if isObserver then
			self.controls:setVisible(false)
		end
	end
	function RobloxUI:showTutorialHint(step, nowSec)
		if not self.settings.showHints then
			return nil
		end
		local hint = self.tutorial:trigger(step, nowSec)
		if hint == nil then
			return nil
		end
		self.tutorialLabel.Text = t(self.lang, hint.labelKey) .. "  (" .. tFormatMany(self.lang, "tutorial.step", {
			n = tostring(hint.index),
			total = tostring(hint.total),
		}) .. ")"
		self.tutorialPanel.Visible = true
		self.tutorialPanelActive = true
		self:refreshTutorialButton()
	end
	function RobloxUI:hideTutorialHint()
		self.tutorialPanel.Visible = false
		self.tutorialPanelActive = false
	end
	function RobloxUI:onGoalCompleted(completed)
		if #completed == 0 then
			return nil
		end
		local id = completed[1]
		local text = tFormat(self.lang, "lobby.flexReward", "goal", t(self.lang, "lobby.goal." .. id))
		self.flexLabel.Text = text
		self.flexLabel.Visible = true
		self.flexUntil = os.clock() + FLEX_SHOW_S
		self:refreshGoals()
	end
	function RobloxUI:openResult(snapshot)
		if self.resultOverlay.Visible then
			return nil
		end
		self.inMatchHud = false
		self.controls:setVisible(false)
		self.spectatorOverlay.Visible = false
		self:hideTutorialHint()
		self.resultOverlay.Visible = true
		self.resultTitle.Text = t(self.lang, "result.title")
		self.resultScore.Text = tostring(snapshot.score[1]) .. " : " .. tostring(snapshot.score[2])
		local my = if self.teamId == 1 then snapshot.score[2] else snapshot.score[1]
		local opp = if self.teamId == 1 then snapshot.score[1] else snapshot.score[2]
		local outcomeKey = if my > opp then "result.win" elseif my < opp then "result.lose" else "result.draw"
		self.resultOutcome.Text = t(self.lang, outcomeKey)
		self.resultOutcome.TextColor3 = if my > opp then paletteColor("accent") elseif my < opp then paletteColor("danger") else paletteColor("textMuted")
		if self.tally.mvpId ~= nil then
			self.resultMvp.Text = tFormat(self.lang, "result.mvp", "id", tostring(self.tally.mvpId))
		else
			self.resultMvp.Text = t(self.lang, "result.noStats")
		end
		local lines = { tFormat(self.lang, "result.goals", "n", tostring(self.tally.goals)), tFormat(self.lang, "result.shots", "n", tostring(self.tally.shots)), tFormat(self.lang, "result.passes", "n", tostring(self.tally.passes)), tFormat(self.lang, "result.tackles", "n", tostring(self.tally.tackles)), tFormat(self.lang, "result.saves", "n", tostring(self.tally.saves)) }
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.resultStatLines) then
					break
				end
				self.resultStatLines[i + 1].Text = if i < #lines then lines[i + 1] else ""
			end
		end
		local totalGoals = snapshot.score[1] + snapshot.score[2]
		self.resultFirstGoal.Visible = totalGoals > 0 or self.goals:completedCount() > 0
		self:refreshResult()
	end
	function RobloxUI:playAgain()
		-- Серверный рематч (1.2): новый сид/full придут от сервера; локально гасим результат.
		local _result = self.hooks
		if _result ~= nil then
			_result = _result.onRematch
			if _result ~= nil then
				_result()
			end
		end
		self.resultOverlay.Visible = false
		self:resetMatchState()
		self:requestResync()
		if self.lastSnapshot == nil then
			self:startLoadingDirect()
			return nil
		end
		self:showMatchHud()
		self.waitingLabel.Visible = true
		self.waitingLabel.Text = t(self.lang, "loading.waiting")
	end
	function RobloxUI:update(snapshot, events)
		local now = os.clock()
		self.lastSnapshot = snapshot
		-- HUD-контракт B: проверка версии + баннер mismatch (contracts.ts v1 не меняется).
		local raw = snapshot
		local chk = checkHudContract(raw, hudContractVersion)
		self.lastMismatch = chk
		if not chk.ok then
			self.mismatchPanel.Visible = true
			self.mismatchLabel.Text = tFormatMany(self.lang, hudMismatchBannerKey(), {
				expected = chk.expected,
				actual = chk.actual,
			})
		else
			self.mismatchPanel.Visible = false
		end
		-- Resync/reconnect: структурные расхождения tick + молчание сервера.
		local rsReason = self.resync:observeTick(snapshot.tick, now)
		if rsReason ~= nil then
			self:showResync(rsReason, false, false)
		else
			self.resync:noteSnapshot()
			local activeAfter = self.resync:active(now)
			if activeAfter == nil then
				self.resyncOverlay.Visible = false
			elseif activeAfter.persistent and activeAfter.reason == "reconnect" then
				self.resync:clear()
				self.resyncOverlay.Visible = false
			end
			self:refreshResync()
		end
		-- Загрузка завершена первым снапшотом (прогресс → 100%).
		if self.loading:isActive() then
			self.loading:setProgress(1)
			self.loading:stop()
			self:showMatchHud()
			if self.tutorial:isEnabled() and not self.tutorial:isComplete() then
				self:showTutorialHint("move", now)
			end
		end
		-- Атрибуты слота/команды (назначает сервер); без слота — короткий спектатор.
		local idAttr = self.player:GetAttribute("MutangolPlayerId")
		local teamAttr = self.player:GetAttribute("MutangolTeamId")
		local hasSlot = type(idAttr) == "number"
		local controlled = if hasSlot then idAttr else nil
		local teamId = if type(teamAttr) == "number" and teamAttr == 1 then 1 else 0
		self.teamId = teamId
		if controlled == nil then
			if not self.spectator:hasJoined() and not self.spectator:isActive() then
				local noSlot = self.player:GetAttribute("MutangolSpectating") == true
				self.spectator:begin(noSlot)
				self.spectatorOverlay.Visible = true
				self.controls:setVisible(false)
				self:refreshSpectator()
			elseif self.spectator:isActive() then
				self:refreshSpectator()
			end
			return nil
		end
		if self.spectator:isActive() or self.spectatorOverlay.Visible then
			local _fn = self.spectator
			_fn["end"](_fn)
			self.spectatorOverlay.Visible = false
			self.controls:setVisible(true)
		end
		if self.lastControlledId ~= nil and self.lastControlledId ~= controlled then
			self.controls:setAutoSwitch(controlled)
		end
		self.lastControlledId = controlled
		-- HUD из presentation/HudBridge (никакой физики/правил на клиенте).
		local hud = buildHudFromSnapshot(snapshot, events, {
			teamId = teamId,
			controlledPlayerId = controlled,
		})
		self.lastHudSeen = true
		self.waitingLabel.Visible = snapshot.phase == "kickoff" and snapshot.tick < UI_TOKENS.lobbyTokens.loading.timeoutS * TICK_HZ and false
		self.inMatchHud = not self.resultOverlay.Visible
		-- Звуки событий матча (config/roblox_audio_map.json; ball_kick — только при speed >= min_speed).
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
				local trigger = ROBLOX_EVENT_SOUNDS[ev.type]
				if trigger == nil then
					continue
				end
				if ev.type == "ball_kick" then
					local minSpeed = trigger.minSpeed
					local speed = (ev.data).speed
					if minSpeed ~= nil and speed < minSpeed then
						continue
					end
				end
				do
					local j = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							j += 1
						else
							_shouldIncrement_1 = true
						end
						if not (j < #trigger.keys) then
							break
						end
						self.sound:play(trigger.keys[j + 1])
					end
				end
			end
		end
		-- Тексты HUD (RU/EN из Locale).
		self.scoreLabel.Text = tostring(hud.score[1]) .. " : " .. tostring(hud.score[2])
		self.clockLabel.Text = formatInPlayClock(hud.clock.inPlayTicks)
		self.halfLabel.Text = if hud.half == 1 then t(self.lang, "half.second") else t(self.lang, "half.first")
		-- Стамина контролируемого (или максимум по команде).
		local stamina = 0
		if hud.stamina[controlled] ~= nil then
			stamina = hud.stamina[controlled]
		else
			local keys = objectKeys(hud.stamina)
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
					local v = hud.stamina[keys[i + 1]]
					if v > stamina then
						stamina = v
					end
				end
			end
		end
		stamina = math.clamp(stamina, 0, 1)
		self.staminaFill.Size = UDim2.fromScale(1, math.max(0.02, stamina))
		local stTokens = UI_TOKENS.hudTokens.staminaRing
		self.staminaFill.BackgroundColor3 = if stamina <= stTokens.lowThreshold then hexColor(stTokens.colorLow) else hexColor(stTokens.colorOk)
		self.staminaRing.BackgroundColor3 = if stamina <= stTokens.lowThreshold then hexColor(stTokens.colorLow) else hexColor(stTokens.colorOk)
		-- Заряд: ratio / safeCap / isOvercharged (строго > safeCap).
		local cb = UI_TOKENS.hudTokens.chargeBar
		local ratio = math.clamp(hud.charge.ratio, 0, 1)
		self.chargeFill.Size = UDim2.fromScale(ratio, 1)
		self.chargeFill.BackgroundColor3 = if hud.charge.isOvercharged then hexColor(cb.overchargeColor) else hexColor(cb.fillColor)
		self.chargeCap.Position = UDim2.fromScale(math.clamp(hud.charge.safeCap, 0, 1), 0.5)
		-- Цель паса: скрыта, если playerId = null (в т.ч. control_preset = pro).
		if isNil(hud.passTarget.playerId) then
			self.passTargetLabel.Visible = false
		else
			self.passTargetLabel.Visible = true
			self.passTargetLabel.Text = tFormat(self.lang, "hud.passTarget", "id", tostring(hud.passTarget.playerId))
		end
		self.tacticLabel.Text = tFormat(self.lang, "hud.tactic", "value", hud.tactic)
		if isNil(hud.setPieceSubstate) then
			self.setPieceLabel.Visible = false
		else
			local sub = hud.setPieceSubstate
			self.setPieceLabel.Visible = true
			self.setPieceLabel.Text = t(self.lang, "setpiece." .. sub)
		end
		-- R3.5: индикатор «кто вводит»/retreat (restartKind/Team из снимка).
		if isNil(hud.restart) then
			self.restartLabel.Visible = false
		else
			local rs = hud.restart
			local rsKind = t(self.lang, "restart." .. rs.kind)
			if isNil(rs.team) then
				self.restartLabel.Text = rsKind
			else
				self.restartLabel.Text = tFormatMany(self.lang, "hud.restart", {
					team = t(self.lang, "hud.team" .. tostring(rs.team)),
					kind = rsKind,
				})
			end
			self.restartLabel.Visible = true
		end
		if isNil(hud.eventBanner) then
			self.bannerLabel.Visible = false
		else
			local bannerType = hud.eventBanner.type
			local key = "banner." .. bannerType
			local localized = t(self.lang, key)
			self.bannerLabel.Visible = true
			self.bannerLabel.Text = if localized ~= key then localized else bannerType
		end
		-- Цели сессии / статистика результата / JIT-обучение (только события сервера).
		local completed = self.goals:recordEvents(events, teamId, controlled)
		if #completed > 0 then
			self:onGoalCompleted(completed)
		end
		tallyEvents(self.tally, events, teamId, controlled)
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
				if ev.type == "shot" then
					self:onTutorialAction("shoot")
				elseif ev.type == "pass" then
					self:onTutorialAction("pass")
				elseif ev.type == "tackle" or ev.type == "tackle_hit" then
					self:onTutorialAction("tackle")
				end
				if ev.type == "full_time" then
					self:openResult(snapshot)
				end
			end
		end
		if snapshot.phase == "full_time" then
			self:openResult(snapshot)
			return nil
		end
		-- JIT-триггеры подсказок по контексту владения (не более одной активной).
		if self.settings.showHints and not self.tutorial:isSkipped() and snapshot.phase == "in_play" then
			local ownerId = snapshot.ball.ownerId
			local ownerTeam = nil
			if not isNil(ownerId) then
				do
					local i = 0
					local _shouldIncrement = false
					while true do
						if _shouldIncrement then
							i += 1
						else
							_shouldIncrement = true
						end
						if not (i < #snapshot.players) then
							break
						end
						local p = snapshot.players[i + 1]
						if p ~= nil and p.id == ownerId then
							ownerTeam = p.teamId
							break
						end
					end
				end
			end
			if ownerId == controlled then
				self:showTutorialHint("shoot", now)
			elseif ownerTeam ~= nil and ownerTeam ~= teamId then
				self:showTutorialHint("tackle", now)
			elseif ownerTeam == teamId and not isNil(ownerId) then
				self:showTutorialHint("pass", now)
			end
		end
	end
	function RobloxUI:setClockTicks(inPlayTicks)
		self.clockLabel.Text = formatInPlayClock(inPlayTicks)
	end
	function RobloxUI:setHints(hints)
		self.controls:setHints(hints)
		self.mobilePassHint = self:hintTextForButton("A", hints)
		self.mobileShootHint = self:hintTextForButton("B", hints)
	end
	function RobloxUI:getHudContractB()
		local goals = {}
		local list = self.goals:goals()
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #list) then
					break
				end
				local g = list[i + 1]
				local _arg0 = {
					id = g.id,
					labelKey = g.labelKey,
					done = g.done,
					progress = g.progress,
					target = g.target,
				}
				table.insert(goals, _arg0)
			end
		end
		local hint = self.tutorial:activeHint(os.clock())
		local tutorialHint = if hint ~= nil then {
			step = hint.step,
			labelKey = hint.labelKey,
			visible = self.tutorialPanelActive,
		} else nil
		local spectatorState = if self.spectator:isActive() then {
			active = true,
			remainingS = self.spectator:remainingS(),
			canJoin = self.spectator:canJoin(),
		} else nil
		local inputEcho = {
			button = self.controls:getEchoButton(),
			stickActive = self.controls:isStickActive(),
			autoSwitchPlayerId = self.lastControlledId,
			reducedEffects = self.settings.reducedEffects,
		}
		local a11y = {
			uiScale = self.settings.uiScale,
			colorBlindness = self.settings.colorBlind,
			reducedEffects = self.settings.reducedEffects,
			screenFlashesEnabled = screenFlashesEnabled(self.settings),
		}
		return {
			hudContractVersion = hudContractVersion,
			sessionGoals = goals,
			tutorialHint = tutorialHint,
			spectator = spectatorState,
			inputEcho = inputEcho,
			a11y = a11y,
		}
	end
	function RobloxUI:onTick(dt)
		if self.disposed then
			return nil
		end
		local now = os.clock()
		if self.loading:isActive() then
			local status = self.loading:tick(dt)
			self:refreshLoadingView()
			if status == "timeout" then
				self.loadingOverlay.Visible = false
				self:showResync("timeout", true, true)
			end
		end
		if self.inMatchHud and self.lastSnapshot ~= nil then
			-- Спектатор: короткий режим ≤ spectatorMaxS, затем автовход/скрытие по кнопке.
			if self.spectator:isActive() then
				local expired = self.spectator:tick(dt)
				self:refreshSpectator()
				if expired then
					self.spectatorOverlay.Visible = false
					if self.spectatorJoinBtn ~= nil then
						self.controls:setVisible(true)
					end
					self:requestResync()
				end
			end
			-- Resync/reconnect: молчание сервера дольше timeoutS → экран причины.
			if self.resync:active(now) == nil then
				self.resync:tick(dt, now)
				local active = self.resync:active(now)
				if active ~= nil then
					self.resyncOverlay.Visible = true
					self:refreshResync()
				end
			elseif self.resyncOverlay.Visible then
				self:refreshResync()
				if self.resync:active(now) == nil then
					self.resyncOverlay.Visible = false
				end
			end
		end
		if self.flexUntil > 0 and now >= self.flexUntil then
			self.flexUntil = 0
			self.flexLabel.Visible = false
		end
		if self.tutorialPanelActive then
			local hint = self.tutorial:activeHint(now)
			if hint == nil then
				self:hideTutorialHint()
			end
		end
		self.controls:tick(dt)
	end
	function RobloxUI:ensureVisuals()
		if self.visualsFolder ~= nil then
			return self.visualsFolder
		end
		local folder = Instance.new("Folder")
		folder.Name = "MutangolArcadeVisuals"
		folder.Parent = game:GetService("Workspace")
		self.visualsFolder = folder
		local ball = Instance.new("Part")
		ball.Name = "MatchBall"
		ball.Shape = Enum.PartType.Ball
		ball.Size = Vector3.new(0.24, 0.24, 0.24)
		ball.Anchored = true
		ball.CanCollide = false
		ball.CastShadow = false
		ball.Material = Enum.Material.SmoothPlastic
		ball.Color = hexColor(paletteHex("text"))
		ball.Parent = folder
		local hl = Instance.new("Highlight")
		hl.Name = "BallHighlight"
		hl.Adornee = ball
		hl.FillColor = hexColor(paletteHex("text"))
		hl.FillTransparency = 0.65
		hl.OutlineColor = hexColor(UI_TOKENS.hudTokens.passTargetMarker.color)
		hl.OutlineTransparency = 0
		hl.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop
		hl.Parent = ball
		self.ballPart = ball
		self.ballHighlight = hl
		return folder
	end
	function RobloxUI:markerColor(teamId)
		if self.settings.colorBlind == "off" then
			return teamColor(teamId, false)
		end
		local alt = alternativeTeamHex(teamId)
		if alt ~= nil then
			return hexColor(alt)
		end
		return teamColor(teamId, true)
	end
	function RobloxUI:styleMarker(marker)
		local color = self:markerColor(marker.teamId)
		local cb = self.settings.colorBlind ~= "off"
		local shape = if cb then teamShapeMarker(marker.teamId) else "circle"
		local pattern = if cb then teamPatternMarker(marker.teamId) else "solid"
		marker.ring.Color = color
		marker.ring.Shape = if shape == "square" then Enum.PartType.Block else Enum.PartType.Cylinder
		marker.ring.Material = if pattern == "striped" then Enum.Material.ForceField else Enum.Material.Neon
		marker.outline.OutlineColor = color
		if marker.stripe ~= nil then
			marker.stripe.Color = hexColor(paletteHex("text"))
			marker.stripe.Transparency = if pattern == "striped" then 0.15 else 1
		end
	end
	function RobloxUI:restyleMarkers()
		local keys = objectKeys(self.markers)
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
				self:styleMarker(self.markers[keys[i + 1]])
			end
		end
	end
	function RobloxUI:ensureMarker(folder, id, teamId)
		local key = tostring(id)
		local existing = self.markers[key]
		if existing ~= nil then
			return existing
		end
		local ring = Instance.new("Part")
		ring.Name = "Ring_" .. key
		ring.Shape = Enum.PartType.Cylinder
		ring.Size = Vector3.new(0.1, 1.15, 1.15)
		ring.Anchored = true
		ring.CanCollide = false
		ring.CastShadow = false
		ring.Material = Enum.Material.Neon
		ring.Color = self:markerColor(teamId)
		ring.Transparency = 0.4
		ring.Parent = folder
		local outline = Instance.new("Highlight")
		outline.Name = "Outline_" .. key
		outline.Adornee = ring
		outline.FillTransparency = 1
		outline.OutlineColor = ring.Color
		outline.OutlineTransparency = 0
		outline.DepthMode = Enum.HighlightDepthMode.Occluded
		outline.Parent = ring
		local stripe = Instance.new("Part")
		stripe.Name = "Pattern_" .. key
		stripe.Shape = Enum.PartType.Cylinder
		stripe.Size = Vector3.new(0.11, 0.52, 0.52)
		stripe.Anchored = true
		stripe.CanCollide = false
		stripe.CastShadow = false
		stripe.Material = Enum.Material.Neon
		stripe.Color = hexColor(paletteHex("text"))
		stripe.Transparency = 1
		stripe.Parent = folder
		local marker = {
			ring = ring,
			outline = outline,
			stripe = stripe,
			teamId = teamId,
		}
		self.markers[key] = marker
		self:styleMarker(marker)
		return marker
	end
	function RobloxUI:applyVisuals(view)
		local folder = self:ensureVisuals()
		if self.ballPart ~= nil then
			self.ballPart.CFrame = CFrame.new(view.ball.pos.x, math.max(0.12, view.ball.pos.y), view.ball.pos.z)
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
				if not (i < #view.players) then
					break
				end
				local p = view.players[i + 1]
				if p == nil then
					continue
				end
				local marker = self:ensureMarker(folder, p.id, p.teamId)
				local rotated = CFrame.Angles(0, 0, math.pi / 2)
				local base = CFrame.new(p.pos.x, math.max(0.03, p.pos.y + 0.03), p.pos.z) * rotated
				marker.ring.CFrame = base
				if marker.stripe ~= nil then
					marker.stripe.CFrame = base
				end
			end
		end
	end
	function RobloxUI:hasHud()
		return self.lastHudSeen
	end
	function RobloxUI:dispose()
		self.disposed = true
		if self.runConnection ~= nil then
			self.runConnection:Disconnect()
			self.runConnection = nil
		end
		self.sound:dispose()
		self.controls:dispose()
		self.gui:Destroy()
		if self.visualsFolder ~= nil then
			self.visualsFolder:Destroy()
		end
		self.visualsFolder = nil
		self.ballPart = nil
		self.ballHighlight = nil
		local keys = objectKeys(self.markers)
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
				self.markers[keys[i + 1]] = nil
			end
		end
	end
end
return {
	formatInPlayClock = formatInPlayClock,
	filterDisplayName = filterDisplayName,
	RobloxUI = RobloxUI,
}
