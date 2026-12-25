-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/shared/PerfDegrade.ts — авто-деградация H10.6: p95 кадра > thresholdMs → шаг(и) из токенов.
-- Все порог/окно/шаги/maxStepsPerEvent — из perfBudgets.autoDegrade; без влияния на геймплей.
-- Ручной выбор качества фиксирует профиль (manual override) и отключает авто-деградацию.
-- Кросс-платформенный модуль (Node/Vitest + roblox-ts): без Set/Map/RegExp.
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local arraySlice = _luau.arraySlice
local sortBy = _luau.sortBy
local getPerfBudgets = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "QualityPresets").getPerfBudgets
--* Функция расчёта p95 (клиент передаёт computeP95 из Metrics.ts; дефолт — та же формула). 
local function defaultComputeP95(values)
	local n = #values
	if n <= 0 then
		return 0
	end
	local sorted = arraySlice(values, 0)
	sortBy(sorted, function(a, b)
		return a - b
	end)
	local idx = math.ceil(0.95 * n) - 1
	if idx < 0 then
		idx = 0
	end
	if idx >= n then
		idx = n - 1
	end
	return sorted[idx + 1]
end
local function emptyDecision(p95Ms, applied)
	return {
		changed = false,
		appliedStep = nil,
		newlyApplied = {},
		p95Ms = p95Ms,
		totalApplied = #applied,
	}
end
local PerfAutoDegrader
do
	PerfAutoDegrader = setmetatable({}, {
		__tostring = function()
			return "PerfAutoDegrader"
		end,
	})
	PerfAutoDegrader.__index = PerfAutoDegrader
	function PerfAutoDegrader.new(...)
		local self = setmetatable({}, PerfAutoDegrader)
		return self:constructor(...) or self
	end
	function PerfAutoDegrader:constructor(config, p95Fn)
		self.samples = {}
		self.applied = {}
		self.manualOverride = false
		self.lastP95Ms = 0
		self.config = if config ~= nil then config else getPerfBudgets().autoDegrade
		self.p95Fn = if p95Fn ~= nil then p95Fn else defaultComputeP95
	end
	function PerfAutoDegrader:setManualOverride(active)
		self.manualOverride = active
		if active then
			self.samples = {}
		end
	end
	function PerfAutoDegrader:isManualOverride()
		return self.manualOverride
	end
	function PerfAutoDegrader:reset()
		self.samples = {}
		self.applied = {}
		self.lastP95Ms = 0
	end
	function PerfAutoDegrader:hasApplied(step)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.applied) then
					break
				end
				if self.applied[i + 1] == step then
					return true
				end
			end
		end
		return false
	end
	function PerfAutoDegrader:noteFrameMs(frameMs)
		if not (frameMs > 0) then
			return emptyDecision(self.lastP95Ms, self.applied)
		end
		if not self.config.enabled or self.manualOverride then
			return emptyDecision(self.lastP95Ms, self.applied)
		end
		local windowSize = self.config.windowSamples
		if not (windowSize > 0) then
			return emptyDecision(self.lastP95Ms, self.applied)
		end
		local _samples = self.samples
		local _frameMs = frameMs
		table.insert(_samples, _frameMs)
		while #self.samples > windowSize do
			table.remove(self.samples, 1)
		end
		if #self.samples < windowSize then
			return emptyDecision(self.lastP95Ms, self.applied)
		end
		self.lastP95Ms = self.p95Fn(self.samples)
		if self.lastP95Ms <= self.config.thresholdMs then
			return emptyDecision(self.lastP95Ms, self.applied)
		end
		local budgetSteps = math.floor(self.config.maxStepsPerEvent)
		if budgetSteps < 0 then
			budgetSteps = 0
		end
		local newlyApplied = {}
		local steps = self.config.steps
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #steps and #newlyApplied < budgetSteps) then
					break
				end
				local step = steps[i + 1]
				if self:hasApplied(step) then
					continue
				end
				local _exp = self.applied
				table.insert(_exp, step)
				table.insert(newlyApplied, step)
			end
		end
		if #newlyApplied == 0 then
			return emptyDecision(self.lastP95Ms, self.applied)
		end
		-- Следующий шаг — только после нового полного окна замеров.
		self.samples = {}
		local firstStep = newlyApplied[1]
		return {
			changed = true,
			appliedStep = firstStep,
			newlyApplied = newlyApplied,
			p95Ms = self.lastP95Ms,
			totalApplied = #self.applied,
		}
	end
	function PerfAutoDegrader:getP95Ms()
		return self.lastP95Ms
	end
	function PerfAutoDegrader:getAppliedSteps()
		return arraySlice(self.applied, 0)
	end
	function PerfAutoDegrader:getConfig()
		return self.config
	end
end
return {
	PerfAutoDegrader = PerfAutoDegrader,
}
