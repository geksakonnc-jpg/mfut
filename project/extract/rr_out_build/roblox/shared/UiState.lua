-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/shared/UiState.ts — чистая сессионная логика UI Roblox (H10.3), без Roblox-сервисов.
-- Настройки, дефолт качества по мобилке, цели сессии, JIT-туториал, загрузка/таймаут,
-- спектатор join-in-progress (≤3 c), resync-причины, доступность и воронка first-launch.
-- Кросс-платформенный модуль (Node/Vitest + roblox-ts): без Map/Set/RegExp/Date.now/Math.random.
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local isNil = _luau.isNil
local objectKeys = _luau.objectKeys
local ARCADE_RESYNC_GAP_TICKS = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "init.shared").ARCADE_RESYNC_GAP_TICKS
local UI_TOKENS = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "UiTokens").UI_TOKENS
--* Порог «мобильного» экрана (меньшая сторона viewport, px) — эвристика определения touch-устройства. 
local MOBILE_SCREEN_MAX_DIM_PX = 720
--* Окно «голевого паса» после паса до гола (тики 60 Гц, 10 с) — отображение события, не физика. 
local GOAL_PASS_WINDOW_TICKS = 600
local function clamp(x, lo, hi)
	return if x < lo then lo elseif x > hi then hi else x
end
-- ───────────────────────────── Настройки ─────────────────────────────
local function qualityOptions()
	local opts = UI_TOKENS.settingsTokens.quality.options
	return { opts[1], opts[2], opts[3] }
end
local function toQuality(raw)
	if raw == "low" or raw == "med" or raw == "high" then
		return raw
	end
	if raw == "medium" then
		return "med"
	end
	return UI_TOKENS.settingsTokens.quality.mobileDefault
end
--* Мобильное устройство: TouchEnabled или маленький экран (портрет/компакт). 
local function detectMobileDevice(touchEnabled, viewportX, viewportY)
	if touchEnabled then
		return true
	end
	local minDim = if viewportX < viewportY then viewportX else viewportY
	return minDim > 0 and minDim <= MOBILE_SCREEN_MAX_DIM_PX
end
--* Дефолт качества: mobile → low, pc/console → med (токены settingsTokens.quality). 
local function defaultQualityFor(isMobile)
	local q = UI_TOKENS.settingsTokens.quality
	return toQuality(if isMobile then q.mobileDefault else q.pcConsoleDefault)
end
local function defaultVolume(bus)
	local vols = UI_TOKENS.settingsTokens.audio.defaultVolumes
	local v = vols[bus]
	if v == nil then
		return UI_TOKENS.settingsTokens.audio.max
	end
	return clamp(v, UI_TOKENS.settingsTokens.audio.min, UI_TOKENS.settingsTokens.audio.max)
end
local function defaultVolumeStep()
	return UI_TOKENS.settingsTokens.audio.step
end
local function createDefaultSettings(lang, isMobile)
	local reduced = UI_TOKENS.settingsTokens.camera.reducedEffects
	return {
		masterVolume = defaultVolume("master"),
		musicVolume = defaultVolume("music"),
		sfxVolume = defaultVolume("sfx"),
		muted = false,
		quality = defaultQualityFor(isMobile),
		qualityManual = false,
		cameraShake = UI_TOKENS.settingsTokens.camera.shakeEnabled and not reduced,
		showHints = UI_TOKENS.settingsTokens.hints.showTutorials,
		lang = lang,
		uiScale = UI_TOKENS.a11yTokens.uiScale.default,
		colorBlind = "off",
		reducedEffects = reduced,
	}
end
local function clampVolume(v)
	local a = UI_TOKENS.settingsTokens.audio
	return clamp(v, a.min, a.max)
end
local function stepVolume(current, dir)
	local a = UI_TOKENS.settingsTokens.audio
	local steps = math.floor((clampVolume(current) + dir * a.step) * 100 + (if dir >= 0 then 0.5 else -0.5)) / 100
	return clamp(steps, a.min, a.max)
end
local function setQuality(settings, quality)
	settings.quality = quality
	settings.qualityManual = true
	return settings
end
local function clampUiScale(v)
	local s = UI_TOKENS.a11yTokens.uiScale
	local steps = math.floor((v - s.min) / s.step + 0.5)
	local snapped = s.min + steps * s.step
	return clamp(snapped, s.min, s.max)
end
local function stepUiScale(current, dir)
	local s = UI_TOKENS.a11yTokens.uiScale
	return clampUiScale(current + dir * s.step)
end
local function colorBlindModes()
	local modes = UI_TOKENS.a11yTokens.colorBlindness.modes
	local out = { "off" }
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #modes) then
				break
			end
			local m = modes[i + 1]
			if m == "protanopia" or m == "deuteranopia" or m == "tritanopia" then
				table.insert(out, m)
			end
		end
	end
	return out
end
local function nextColorBlind(current)
	local modes = colorBlindModes()
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #modes) then
				break
			end
			if modes[i + 1] == current then
				return if i + 1 < #modes then modes[i + 2] else modes[1]
			end
		end
	end
	return "off"
end
local function nextQuality(current)
	local opts = qualityOptions()
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #opts) then
				break
			end
			if opts[i + 1] == current then
				return if i + 1 < #opts then opts[i + 2] else opts[1]
			end
		end
	end
	return opts[1]
end
--* Альтернативные цвета команд при цветовой слепоте (a11yTokens.colorBlindness.alternativeTeamColors). 
local function alternativeTeamHex(teamId)
	local alt = UI_TOKENS.a11yTokens.colorBlindness.alternativeTeamColors
	return alt[tostring(teamId)]
end
local function teamShapeMarker(teamId)
	local m = UI_TOKENS.a11yTokens.colorBlindness.teamShapeMarkers
	local v = m[tostring(teamId)]
	return if v ~= nil then v else "circle"
end
local function teamPatternMarker(teamId)
	local m = UI_TOKENS.a11yTokens.colorBlindness.teamPatternMarkers
	local v = m[tostring(teamId)]
	return if v ~= nil then v else "solid"
end
local function effectiveCameraShake(settings)
	return settings.cameraShake and not settings.reducedEffects
end
local function screenFlashesEnabled(settings)
	return not settings.reducedEffects and UI_TOKENS.a11yTokens.motion.screenFlashesEnabled
end
-- ───────────────────────────── Воронка запуска ─────────────────────────────
--[[
	*
	 * Первый запуск → сразу матч 3v3 (lobbyTokens.firstLaunch.directToMatch);
	 * повторный вход → экран «Быстрый матч» (меню, без обязательного лобби).
	 
]]
local function decideFunnel(returningPlayer)
	local lb = UI_TOKENS.lobbyTokens
	local firstDirect = lb.firstLaunch.directToMatch
	local direct = not returningPlayer and firstDirect
	return {
		directToMatch = direct,
		showMenu = not direct,
		loadingKeys = if direct then { "loading.title", "lobby.firstLaunchTip" } else {},
		format = lb.quickMatch.defaultFormat,
		mode = lb.quickMatch.defaultMode,
		timeLimitS = lb.firstLaunch.maxFirstSessionS,
	}
end
--* Текст совместимости HUD для баннера mismatch (если версии разошлись). 
local function shouldShowHudMismatch(checkOk)
	return not checkOk
end
-- ───────────────────────────── Цели сессии (O) ─────────────────────────────
local SESSION_UNLOCK_KEYS = { "lobby.unlock.celebration", "lobby.unlock.awayKit", "lobby.unlock.stadiumLights", "lobby.unlock.captainArmband" }
local function goalLabelKey(id)
	return "lobby.goal." .. id
end
--[[
	*
	 * Три цели первой сессии (score / goalPass / tackleOrSave): мгновенный флекс-наград и
	 * превью следующего анлока. Только сессия, без DataStore. Считает только события сервера.
	 
]]
local SessionGoals
do
	SessionGoals = setmetatable({}, {
		__tostring = function()
			return "SessionGoals"
		end,
	})
	SessionGoals.__index = SessionGoals
	function SessionGoals.new(...)
		local self = setmetatable({}, SessionGoals)
		return self:constructor(...) or self
	end
	function SessionGoals:constructor()
		self.ids = {}
		self.done = {}
		self.progress = {}
		self.lastPassTick = -1
		local goals = UI_TOKENS.lobbyTokens.sessionGoals.goals
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #goals) then
					break
				end
				local id = goals[i + 1]
				local _exp = self.ids
				table.insert(_exp, id)
				self.done[id] = false
				self.progress[id] = 0
			end
		end
	end
	function SessionGoals:reset()
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.ids) then
					break
				end
				self.done[self.ids[i + 1]] = false
				self.progress[self.ids[i + 1]] = 0
			end
		end
		self.lastPassTick = -1
	end
	function SessionGoals:complete(id, out)
		if self.done[id] == true then
			return nil
		end
		self.done[id] = true
		self.progress[id] = 1
		local _out = out
		local _id = id
		table.insert(_out, _id)
	end
	function SessionGoals:recordEvents(events, teamId, playerId)
		local completed = {}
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
				if ev.type == "pass" then
					local mine = if ev.playerId == nil or playerId == nil then ev.teamId == teamId else ev.playerId == playerId
					if mine then
						self.lastPassTick = ev.tick
					end
					continue
				end
				if ev.type == "goal" then
					local goalTeam = if ev.teamId ~= nil then ev.teamId else ev.data.teamId
					if goalTeam ~= teamId then
						continue
					end
					local scorer = ev.data.scorerId
					local scorerIsMe = playerId ~= nil and not isNil(scorer) and scorer == playerId
					if playerId == nil or scorerIsMe then
						self:complete("score", completed)
					end
					local recentPass = self.lastPassTick >= 0 and ev.tick - self.lastPassTick <= GOAL_PASS_WINDOW_TICKS
					if recentPass and (isNil(scorer) or playerId == nil or scorer ~= playerId) then
						self:complete("goalPass", completed)
					end
					self.lastPassTick = -1
					continue
				end
				if ev.type == "tackle" or ev.type == "tackle_hit" then
					local tackler = ev.data.tacklerId
					local mine = if playerId ~= nil then tackler == playerId else ev.teamId == teamId
					if mine then
						self:complete("tackleOrSave", completed)
					end
					continue
				end
				if ev.type == "gk_save" then
					if ev.teamId == teamId then
						self:complete("tackleOrSave", completed)
					end
				end
			end
		end
		return completed
	end
	function SessionGoals:goals()
		local out = {}
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.ids) then
					break
				end
				local id = self.ids[i + 1]
				local _arg0 = {
					id = id,
					labelKey = goalLabelKey(id),
					done = self.done[id] == true,
					progress = self.progress[id],
					target = 1,
				}
				table.insert(out, _arg0)
			end
		end
		return out
	end
	function SessionGoals:completedCount()
		local n = 0
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.ids) then
					break
				end
				if self.done[self.ids[i + 1]] == true then
					n += 1
				end
			end
		end
		return n
	end
	function SessionGoals:nextUnlockKey()
		local idx = self:completedCount()
		if idx >= #SESSION_UNLOCK_KEYS then
			return nil
		end
		return SESSION_UNLOCK_KEYS[idx + 1]
	end
end
-- ───────────────────────────── JIT-туториал ─────────────────────────────
local function tutorialLabelKey(step)
	return "tutorial.hint." .. step
end
--[[
	*
	 * Just-in-time подсказки первого матча (move/shoot/pass/tackle): не дольше maxDurationS,
	 * не более maxHints, одна активная, cooldown между показами, скип всегда доступен, повтор из меню.
	 
]]
local TutorialState
do
	TutorialState = setmetatable({}, {
		__tostring = function()
			return "TutorialState"
		end,
	})
	TutorialState.__index = TutorialState
	function TutorialState.new(...)
		local self = setmetatable({}, TutorialState)
		return self:constructor(...) or self
	end
	function TutorialState:constructor(enabled)
		self.skipped = false
		self.done = {}
		self.order = {}
		self.activeStep = nil
		self.activeUntil = 0
		self.cooldownUntil = 0
		self.shown = 0
		self.startedAt = -1
		self.enabled = enabled
		local steps = UI_TOKENS.tutorialTokens.firstMatch.steps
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
				local _order = self.order
				local _arg0 = steps[i + 1]
				table.insert(_order, _arg0)
				self.done[steps[i + 1]] = false
			end
		end
	end
	function TutorialState:setEnabled(enabled)
		self.enabled = enabled
	end
	function TutorialState:isEnabled()
		return self.enabled
	end
	function TutorialState:skip()
		self.skipped = true
		self.activeStep = nil
		self.activeUntil = 0
	end
	function TutorialState:isSkipped()
		return self.skipped
	end
	TutorialState["repeat"] = function(self, nowSec)
		self.skipped = false
		self.shown = 0
		self.activeStep = nil
		self.activeUntil = 0
		self.cooldownUntil = 0
		self.startedAt = nowSec
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.order) then
					break
				end
				self.done[self.order[i + 1]] = false
			end
		end
	end
	function TutorialState:withinDuration(nowSec)
		if self.startedAt < 0 then
			return true
		end
		return nowSec - self.startedAt <= UI_TOKENS.tutorialTokens.firstMatch.maxDurationS
	end
	function TutorialState:markStarted(nowSec)
		if self.startedAt < 0 then
			self.startedAt = nowSec
		end
	end
	function TutorialState:trigger(step, nowSec)
		if not self.enabled or self.skipped then
			return nil
		end
		if self.done[step] == true then
			return nil
		end
		if not self:withinDuration(nowSec) then
			return nil
		end
		local cfg = UI_TOKENS.tutorialTokens
		if self.shown >= cfg.firstMatch.maxHints then
			return nil
		end
		if self.activeStep ~= nil and self.activeStep ~= step then
			if nowSec < self.activeUntil then
				return nil
			end
			self.activeStep = nil
		end
		if nowSec < self.cooldownUntil then
			return nil
		end
		self:markStarted(nowSec)
		self.activeStep = step
		self.activeUntil = nowSec + cfg.hint.showDurationS
		self.cooldownUntil = nowSec + cfg.hint.cooldownS
		self.shown += 1
		return self:view(step)
	end
	function TutorialState:view(step)
		local idx = 0
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.order) then
					break
				end
				if self.order[i + 1] == step then
					idx = i
				end
			end
		end
		return {
			step = step,
			labelKey = tutorialLabelKey(step),
			index = idx + 1,
			total = #self.order,
		}
	end
	function TutorialState:activeHint(nowSec)
		if self.activeStep == nil then
			return nil
		end
		if nowSec >= self.activeUntil then
			self.activeStep = nil
			return nil
		end
		return self:view(self.activeStep)
	end
	function TutorialState:notifyAction(step, nowSec)
		if self.done[step] == true then
			return nil
		end
		if UI_TOKENS.tutorialTokens.triggers.completeOnAction ~= true then
			return nil
		end
		self.done[step] = true
		if self.activeStep == step then
			self.activeStep = nil
			self.cooldownUntil = nowSec + UI_TOKENS.tutorialTokens.hint.cooldownS
		end
	end
	function TutorialState:isDone(step)
		return self.done[step] == true
	end
	function TutorialState:shownCount()
		return self.shown
	end
	function TutorialState:isComplete()
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.order) then
					break
				end
				if self.done[self.order[i + 1]] ~= true then
					return false
				end
			end
		end
		return #self.order > 0
	end
end
-- ───────────────────────────── Загрузка / таймаут ─────────────────────────────
local LOADING_TIP_KEYS = { "loading.tip1", "loading.tip2", "loading.tip3", "loading.tip4" }
--* Экран загрузки/матчмейкинга: прогресс, совет, таймер, отмена, таймаут (timeoutS из токенов). 
local LoadingState
do
	LoadingState = setmetatable({}, {
		__tostring = function()
			return "LoadingState"
		end,
	})
	LoadingState.__index = LoadingState
	function LoadingState.new(...)
		local self = setmetatable({}, LoadingState)
		return self:constructor(...) or self
	end
	function LoadingState:constructor()
		self.statusValue = "idle"
		self.progressValue = 0
		self.elapsedS = 0
	end
	function LoadingState:start()
		self.statusValue = "loading"
		self.progressValue = 0
		self.elapsedS = 0
	end
	function LoadingState:cancel()
		if self.statusValue == "loading" then
			self.statusValue = "cancelled"
		end
	end
	function LoadingState:stop()
		if self.statusValue == "loading" then
			self.statusValue = "idle"
		end
	end
	function LoadingState:tick(dt)
		if self.statusValue ~= "loading" then
			return self.statusValue
		end
		local timeoutS = UI_TOKENS.lobbyTokens.loading.timeoutS
		self.elapsedS += dt
		-- Авто-прогресс до 95% за timeoutS; 100% ставится при получении первого снапшота.
		local auto = if timeoutS > 0 then math.min(0.95, self.elapsedS / timeoutS) else 0.95
		if auto > self.progressValue then
			self.progressValue = auto
		end
		if self.elapsedS >= timeoutS then
			self.statusValue = "timeout"
		end
		return self.statusValue
	end
	function LoadingState:setProgress(p)
		self.progressValue = clamp(p, 0, 1)
	end
	function LoadingState:status()
		return self.statusValue
	end
	function LoadingState:isActive()
		return self.statusValue == "loading"
	end
	function LoadingState:elapsed()
		return self.elapsedS
	end
	function LoadingState:remainingS()
		return math.max(0, UI_TOKENS.lobbyTokens.loading.timeoutS - self.elapsedS)
	end
	function LoadingState:tipKey()
		local tips = LOADING_TIP_KEYS
		local timeoutS = UI_TOKENS.lobbyTokens.loading.timeoutS
		local perTip = if #tips > 0 then timeoutS / #tips else timeoutS
		local idx = if perTip > 0 then math.floor(self.elapsedS / perTip) else 0
		while idx >= #tips do
			idx -= #tips
		end
		if idx < 0 then
			idx = 0
		end
		return tips[idx + 1]
	end
	function LoadingState:view()
		return {
			status = self.statusValue,
			progress = self.progressValue,
			percent = math.floor(self.progressValue * 100),
			elapsedS = self.elapsedS,
			remainingS = self:remainingS(),
			tipKey = self:tipKey(),
		}
	end
end
-- ───────────────────────────── Join-in-progress / спектатор ─────────────────────────────
--* Короткий спектатор-режим при входе в идущий матч: ≤ spectatorMaxS, кнопка «В игру». 
local SpectatorState
do
	SpectatorState = setmetatable({}, {
		__tostring = function()
			return "SpectatorState"
		end,
	})
	SpectatorState.__index = SpectatorState
	function SpectatorState.new(...)
		local self = setmetatable({}, SpectatorState)
		return self:constructor(...) or self
	end
	function SpectatorState:constructor()
		self.activeValue = false
		self.noSlotValue = false
		self.elapsed = 0
		self.joinedValue = false
	end
	function SpectatorState:begin(noSlot)
		self.activeValue = true
		self.noSlotValue = noSlot
		self.elapsed = 0
		self.joinedValue = false
	end
	function SpectatorState:joinNow()
		self.joinedValue = true
		self.activeValue = false
	end
	SpectatorState["end"] = function(self)
		self.activeValue = false
		self.joinedValue = true
	end
	function SpectatorState:isActive()
		return self.activeValue
	end
	function SpectatorState:isNoSlot()
		return self.noSlotValue
	end
	function SpectatorState:hasJoined()
		return self.joinedValue
	end
	function SpectatorState:remainingS()
		local maxS = UI_TOKENS.lobbyTokens.joinInProgress.spectatorMaxS
		return math.max(0, maxS - self.elapsed)
	end
	function SpectatorState:canJoin()
		return UI_TOKENS.lobbyTokens.joinInProgress.enterButton == true
	end
	function SpectatorState:tick(dt)
		if not self.activeValue then
			return false
		end
		if self.noSlotValue then
			return false
		end
		self.elapsed += dt
		local maxS = UI_TOKENS.lobbyTokens.joinInProgress.spectatorMaxS
		if self.elapsed >= maxS then
			self.activeValue = false
			self.joinedValue = true
			return true
		end
		return false
	end
end
-- ───────────────────────────── Resync / reconnect ─────────────────────────────
local function resyncReasonKey(reason)
	return "resync.reason." .. reason
end
--* Отслеживание структурных расхождений tick и молчания сервера (без блокировки снапшотов). 
local ResyncTracker
do
	ResyncTracker = setmetatable({}, {
		__tostring = function()
			return "ResyncTracker"
		end,
	})
	ResyncTracker.__index = ResyncTracker
	function ResyncTracker.new(...)
		local self = setmetatable({}, ResyncTracker)
		return self:constructor(...) or self
	end
	function ResyncTracker:constructor()
		self.lastTick = -1
		self.silentS = 0
		self.activeReason = nil
		self.activeUntil = 0
		self.persistentValue = false
	end
	function ResyncTracker:reset()
		self.lastTick = -1
		self.silentS = 0
		self.activeReason = nil
		self.activeUntil = 0
		self.persistentValue = false
	end
	function ResyncTracker:observeTick(tick, nowSec)
		local reason = nil
		if self.lastTick >= 0 then
			local delta = tick - self.lastTick
			if delta < 0 then
				reason = "tickRegression"
			elseif delta > ARCADE_RESYNC_GAP_TICKS then
				reason = "tickGap"
			end
		end
		self.lastTick = tick
		self.silentS = 0
		if reason ~= nil then
			self:trigger(reason, nowSec, false)
		end
		return reason
	end
	function ResyncTracker:trigger(reason, nowSec, persistent)
		self.activeReason = reason
		self.persistentValue = persistent
		self.activeUntil = nowSec + UI_TOKENS.tutorialTokens.hint.showDurationS
	end
	function ResyncTracker:tick(dt, nowSec)
		self.silentS += dt
		local timeoutS = UI_TOKENS.lobbyTokens.loading.timeoutS
		if self.lastTick >= 0 and self.silentS >= timeoutS and self.activeReason == nil then
			self:trigger("reconnect", nowSec, true)
		end
	end
	function ResyncTracker:noteSnapshot()
		if self.activeReason ~= nil and not self.persistentValue then
			self.activeReason = nil
			self.activeUntil = 0
		end
	end
	function ResyncTracker:clear()
		self.activeReason = nil
		self.activeUntil = 0
		self.persistentValue = false
	end
	function ResyncTracker:active(nowSec)
		if self.activeReason == nil then
			return nil
		end
		if not self.persistentValue and nowSec >= self.activeUntil then
			self.activeReason = nil
			return nil
		end
		local reason = self.activeReason
		return {
			reason = reason,
			titleKey = "resync.title",
			reasonKey = resyncReasonKey(reason),
			persistent = self.persistentValue,
		}
	end
end
-- ───────────────────────────── Форматирование HUD ─────────────────────────────
--* Значения счётчика для результата/статистики (из событий сервера, не физика). 
local function createMatchTally()
	return {
		goals = 0,
		shots = 0,
		passes = 0,
		tackles = 0,
		saves = 0,
		mvpId = nil,
	}
end
--* Накопить статистику по событиям для экрана результата (только подсчёт серверных событий). 
local function tallyEvents(tally, events, teamId, playerId)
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
			local own = ev.teamId == teamId
			local byMe = playerId ~= nil and ev.playerId == playerId
			if ev.type == "goal" then
				local goalTeam = if ev.teamId ~= nil then ev.teamId else ev.data.teamId
				if goalTeam == teamId then
					tally.goals += 1
				end
				local scorer = ev.data.scorerId
				if not isNil(scorer) and tally.mvpId == nil then
					tally.mvpId = scorer
				end
				if playerId ~= nil and not isNil(scorer) and scorer == playerId then
					tally.mvpId = playerId
				end
			elseif ev.type == "shot" then
				if own or byMe then
					tally.shots += 1
				end
			elseif ev.type == "pass" then
				if own or byMe then
					tally.passes += 1
				end
			elseif ev.type == "tackle" or ev.type == "tackle_hit" then
				if byMe or ev.teamId == teamId or (playerId ~= nil and ev.data.tacklerId == playerId) then
					tally.tackles += 1
					if tally.mvpId == nil and playerId ~= nil then
						tally.mvpId = playerId
					end
				end
			elseif ev.type == "gk_save" then
				if own then
					tally.saves += 1
					if tally.mvpId == nil and playerId ~= nil then
						tally.mvpId = playerId
					end
				end
			end
		end
	end
end
--* Список ключей для отладочной/тестовой проверки (без обхода через Object.keys в Luau). 
local function settingsKeys(settings)
	local out = {}
	local keys = objectKeys(settings)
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
			local _arg0 = tostring(keys[i + 1])
			table.insert(out, _arg0)
		end
	end
	return out
end
return {
	qualityOptions = qualityOptions,
	toQuality = toQuality,
	detectMobileDevice = detectMobileDevice,
	defaultQualityFor = defaultQualityFor,
	defaultVolume = defaultVolume,
	defaultVolumeStep = defaultVolumeStep,
	createDefaultSettings = createDefaultSettings,
	clampVolume = clampVolume,
	stepVolume = stepVolume,
	setQuality = setQuality,
	clampUiScale = clampUiScale,
	stepUiScale = stepUiScale,
	colorBlindModes = colorBlindModes,
	nextColorBlind = nextColorBlind,
	nextQuality = nextQuality,
	alternativeTeamHex = alternativeTeamHex,
	teamShapeMarker = teamShapeMarker,
	teamPatternMarker = teamPatternMarker,
	effectiveCameraShake = effectiveCameraShake,
	screenFlashesEnabled = screenFlashesEnabled,
	decideFunnel = decideFunnel,
	shouldShowHudMismatch = shouldShowHudMismatch,
	resyncReasonKey = resyncReasonKey,
	createMatchTally = createMatchTally,
	tallyEvents = tallyEvents,
	settingsKeys = settingsKeys,
	MOBILE_SCREEN_MAX_DIM_PX = MOBILE_SCREEN_MAX_DIM_PX,
	GOAL_PASS_WINDOW_TICKS = GOAL_PASS_WINDOW_TICKS,
	SESSION_UNLOCK_KEYS = SESSION_UNLOCK_KEYS,
	SessionGoals = SessionGoals,
	TutorialState = TutorialState,
	LOADING_TIP_KEYS = LOADING_TIP_KEYS,
	LoadingState = LoadingState,
	SpectatorState = SpectatorState,
	ResyncTracker = ResyncTracker,
}
