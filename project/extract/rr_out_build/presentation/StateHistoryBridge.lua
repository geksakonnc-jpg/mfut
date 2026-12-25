-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- presentation/StateHistoryBridge.ts — слой 4: мост между историей состояний и SnapshotBuffer.
-- Без импорта core/: история подключается по структурному интерфейсу (duck typing).
-- Живой тик идёт в оба буфера; перемотка берёт снимок из истории и пересобирает SnapshotBuffer,
-- чтобы интерполяция продолжилась от точки перемотки (включая teleport-snap).
local SnapshotBuffer = TS.import(script, game:GetService("ReplicatedStorage"), "presentation", "SnapshotBuffer").SnapshotBuffer
--* Минимальный структурный контракт истории (совместим с core/replay/StateHistory). 
local StateHistoryBridge
do
	StateHistoryBridge = setmetatable({}, {
		__tostring = function()
			return "StateHistoryBridge"
		end,
	})
	StateHistoryBridge.__index = StateHistoryBridge
	function StateHistoryBridge.new(...)
		local self = setmetatable({}, StateHistoryBridge)
		return self:constructor(...) or self
	end
	function StateHistoryBridge:constructor(history, opts)
		if opts == nil then
			opts = {}
		end
		self.history = history
		self.buffer = opts.buffer or SnapshotBuffer.new()
		self.historySize = history.size
		local _condition = opts.feedBuffer
		if _condition == nil then
			_condition = true
		end
		self.feedBuffer = _condition
		local _condition_1 = opts.recordHistory
		if _condition_1 == nil then
			_condition_1 = true
		end
		self.recordHistory = _condition_1
	end
	function StateHistoryBridge:snapshotAt(ticksBack)
		if ticksBack < 0 or not math.isfinite(ticksBack) then
			return nil
		end
		local h = self.history
		if h.rewind ~= nil then
			return h:rewind(ticksBack)
		end
		return h:at(ticksBack)
	end
	function StateHistoryBridge:pushLive(snapshot)
		if self.feedBuffer then
			self.buffer:push(snapshot)
		end
		if self.recordHistory and self.history.push ~= nil then
			self.history:push(snapshot)
		end
		self.historySize = self.history.size
	end
	function StateHistoryBridge:rewind(ticksBack)
		local target = self:snapshotAt(ticksBack)
		if target == nil then
			return nil
		end
		self.buffer:clear()
		local olderBack = math.floor(ticksBack) + 1
		if olderBack < self.history.size then
			local older = self:snapshotAt(olderBack)
			if older ~= nil then
				self.buffer:push(older)
			end
		end
		self.buffer:push(target)
		return target
	end
	function StateHistoryBridge:sample(renderTimeMs)
		return self.buffer:sample(renderTimeMs)
	end
	function StateHistoryBridge:clearBuffer()
		self.buffer:clear()
	end
end
local Bridge = {
	StateHistoryBridge = StateHistoryBridge,
}
return {
	StateHistoryBridge = StateHistoryBridge,
	Bridge = Bridge,
}
