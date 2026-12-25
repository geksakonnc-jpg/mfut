-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/client/QualityController.ts — клиентский контроллер качества H10.6.
-- Платформа (TouchEnabled/экран) → авто-профиль из токенов (Low на мобилках);
-- ручной выбор из настроек фиксирует профиль (manual override) и приоритетнее авто-деградации;
-- p95 кадра > thresholdMs → шаг деградации (частицы/тени/LOD) без влияния на геймплей.
local _QualityPresets = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "QualityPresets")
local getPerfBudgets = _QualityPresets.getPerfBudgets
local isMobilePlatform = _QualityPresets.isMobilePlatform
local normalizeQuality = _QualityPresets.normalizeQuality
local resolveAutoQuality = _QualityPresets.resolveAutoQuality
local resolveEffectiveBudget = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "PerfBudget").resolveEffectiveBudget
local PerfAutoDegrader = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "PerfDegrade").PerfAutoDegrader
local computeP95 = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "Metrics").computeP95
local function detectPlatformEnv()
	local touchEnabled = false
	local gamepadEnabled = false
	local keyboardEnabled = false
	local ok, service = pcall(function()
		return game:GetService("UserInputService")
	end)
	if ok then
		touchEnabled = service.TouchEnabled
		gamepadEnabled = service.GamepadEnabled
		keyboardEnabled = service.KeyboardEnabled
	end
	local screenClass = "pc"
	if touchEnabled then
		screenClass = "mobile"
	elseif gamepadEnabled and not keyboardEnabled then
		screenClass = "console"
	end
	return {
		touchEnabled = touchEnabled,
		screenClass = screenClass,
	}
end
local QualityController
do
	QualityController = setmetatable({}, {
		__tostring = function()
			return "QualityController"
		end,
	})
	QualityController.__index = QualityController
	function QualityController.new(...)
		local self = setmetatable({}, QualityController)
		return self:constructor(...) or self
	end
	function QualityController:constructor(platform)
		self.manual = false
		self.listeners = {}
		self.platform = if platform ~= nil then platform else detectPlatformEnv()
		self.degrader = PerfAutoDegrader.new(getPerfBudgets().autoDegrade, computeP95)
		self.profile = resolveAutoQuality(self.platform)
	end
	function QualityController:getQuality()
		return self.profile
	end
	function QualityController:setQuality(raw)
		local normalized = normalizeQuality(raw)
		if normalized == nil then
			return false
		end
		self.profile = normalized
		self.manual = true
		self.degrader:setManualOverride(true)
		self.degrader:reset()
		self:notify()
		return true
	end
	function QualityController:isManual()
		return self.manual
	end
	function QualityController:getPlatform()
		return {
			touchEnabled = self.platform.touchEnabled,
			screenClass = self.platform.screenClass,
		}
	end
	function QualityController:isMobile()
		return isMobilePlatform(self.platform)
	end
	function QualityController:noteFrameMs(frameMs)
		local decision = self.degrader:noteFrameMs(frameMs)
		if decision.changed then
			self:notify()
		end
		return decision.changed
	end
	function QualityController:getEffectiveBudget()
		return resolveEffectiveBudget(self.profile, self.degrader:getAppliedSteps(), self.platform)
	end
	function QualityController:getP95FrameMs()
		return self.degrader:getP95Ms()
	end
	function QualityController:getAppliedSteps()
		return self.degrader:getAppliedSteps()
	end
	function QualityController:onChange(listener)
		local _listeners = self.listeners
		local _listener = listener
		table.insert(_listeners, _listener)
	end
	function QualityController:notify()
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.listeners) then
					break
				end
				self.listeners[i + 1]()
			end
		end
	end
end
return {
	QualityController = QualityController,
}
