-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- presentation/ReplayController.ts — слой 4: воспроизведение матча из истории состояний.
-- Без импорта core/: история подключается структурно (HistoryLike).
-- Slow-mo на гол: 0.35× на 800 мс (config/audio_map.json + assets/design_system.json),
-- рендер-время только; тик снимка не меняется контроллером, физика не считается.
local audioMapJson = TS.import(script, game:GetService("ReplicatedStorage"), "config", "audio_map")
local designSystemJson = TS.import(script, game:GetService("ReplicatedStorage"), "assets", "design_system")
local SnapshotBuffer = TS.import(script, game:GetService("ReplicatedStorage"), "presentation", "SnapshotBuffer").SnapshotBuffer
local TICK_HZ = TS.import(script, game:GetService("ReplicatedStorage"), "presentation", "types").TICK_HZ
local DESIGN = designSystemJson
local AUDIO = audioMapJson
--* Параметры slow-mo по умолчанию: из audio_map.slow_mo.goal, иначе из design_system. 
local function replayGoalSlowMo()
	local fx = DESIGN.presentation.fx.slowMo
	local _goal = AUDIO.slow_mo
	if _goal ~= nil then
		_goal = _goal.goal
	end
	local goal = _goal
	local rawTs = if goal ~= nil then goal.timeScale else fx.timeScale
	local timeScale = if rawTs <= 0 then 0 elseif rawTs >= 1 then 1 else rawTs
	local rawMs = if goal ~= nil then goal.duration_s * 1000 else fx.maxMs
	local durationMs = if rawMs < fx.minMs then fx.minMs elseif rawMs > fx.maxMs then fx.maxMs else rawMs
	return {
		timeScale = timeScale,
		durationMs = durationMs,
	}
end
local ReplayController
do
	ReplayController = setmetatable({}, {
		__tostring = function()
			return "ReplayController"
		end,
	})
	ReplayController.__index = ReplayController
	function ReplayController.new(...)
		local self = setmetatable({}, ReplayController)
		return self:constructor(...) or self
	end
	function ReplayController:constructor(opts)
		if opts == nil then
			opts = {}
		end
		self.cursorTick = 0
		self.isPlaying = false
		self.isDone = false
		self.slowMoActive = false
		self.slowMoRemainingMs = 0
		self.loadedCount = 0
		self.historyRef = opts.history
		self.buffer = opts.buffer or SnapshotBuffer.new()
		self.slowMo = opts.slowMo or replayGoalSlowMo()
		local _condition = opts.speed
		if _condition == nil then
			_condition = 1
		end
		local sp = _condition
		self.speed = if math.isfinite(sp) and sp > 0 then sp else 1
		if self.historyRef ~= nil then
			self:load(self.historyRef)
		end
	end
	function ReplayController:load(history)
		self.historyRef = history
		self.loadedCount = if history.size > 0 then history.size else 0
		self.buffer:clear()
		self.slowMoRemainingMs = 0
		self.slowMoActive = false
		self.isPlaying = false
		self.isDone = false
		self.cursorTick = self:oldestTick()
	end
	function ReplayController:history()
		return self.historyRef
	end
	function ReplayController:snapshotAtBack(back)
		local h = self.historyRef
		if h == nil then
			return nil
		end
		if back < 0 or not math.isfinite(back) then
			return nil
		end
		if h.rewind ~= nil then
			return h:rewind(back)
		end
		return h:at(back)
	end
	function ReplayController:oldestTick()
		local h = self.historyRef
		if h == nil or h.size <= 0 then
			return 0
		end
		local s = self:snapshotAtBack(h.size - 1)
		return if s ~= nil then s.tick else 0
	end
	function ReplayController:newestTick()
		local s = self:snapshotAtBack(0)
		return if s ~= nil then s.tick else 0
	end
	function ReplayController:play(fromTicksBack)
		local h = self.historyRef
		if h == nil or h.size <= 0 then
			self.isPlaying = false
			self.isDone = true
			return nil
		end
		if fromTicksBack ~= nil then
			self:seek(fromTicksBack)
		elseif self.cursorTick >= self:newestTick() or self.cursorTick < self:oldestTick() then
			self.cursorTick = self:oldestTick()
		end
		self.isPlaying = true
		self.isDone = false
	end
	function ReplayController:pause()
		self.isPlaying = false
	end
	function ReplayController:seek(ticksBack)
		local s = self:snapshotAtBack(ticksBack)
		if s == nil then
			return nil
		end
		self.cursorTick = s.tick
		self.isDone = false
		return s
	end
	function ReplayController:onEvent(ev)
		if ev.type ~= "goal" then
			return nil
		end
		self.slowMoRemainingMs = math.max(self.slowMoRemainingMs, self.slowMo.durationMs)
		self.slowMoActive = self.slowMoRemainingMs > 0
	end
	function ReplayController:frameAt(cursor)
		local h = self.historyRef
		if h == nil or h.size <= 0 then
			return {
				floor = nil,
				ceil = nil,
			}
		end
		local floor = nil
		local ceil = nil
		do
			local back = h.size - 1
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					back -= 1
				else
					_shouldIncrement = true
				end
				if not (back >= 0) then
					break
				end
				local s = self:snapshotAtBack(back)
				if s == nil then
					continue
				end
				if s.tick <= cursor then
					if floor == nil or s.tick > floor.tick then
						floor = s
					end
				end
				if s.tick >= cursor then
					if ceil == nil or s.tick < ceil.tick then
						ceil = s
					end
				end
			end
		end
		if floor == nil and ceil ~= nil then
			floor = ceil
		end
		if ceil == nil and floor ~= nil then
			ceil = floor
		end
		return {
			floor = floor,
			ceil = ceil,
		}
	end
	function ReplayController:sampleView(cursor, floor, ceil)
		if floor == nil then
			return nil
		end
		if ceil ~= nil and ceil.tick ~= floor.tick then
			-- Пара [floor, ceil] → интерполяция ровно в дробной позиции курсора.
			self.buffer:clear()
			self.buffer:push(floor)
			self.buffer:push(ceil)
		else
			-- Целый тик либо единственный снимок: снимаем snap/предыдущий.
			local latest = self.buffer.latest
			if latest == nil or latest.tick ~= floor.tick then
				self.buffer:push(floor)
			else
				-- Повторный push того же снимка сохраняет предыдущий кадр для alpha=1.
				self.buffer:push(floor)
			end
		end
		return self.buffer:sample(cursor * (1000 / TICK_HZ))
	end
	function ReplayController:update(dtSec)
		local dt = if math.isfinite(dtSec) and dtSec > 0 then dtSec else 0
		local dtMs = dt * 1000
		local slowActive = self.slowMoRemainingMs > 0
		local timeScale = if slowActive then self.slowMo.timeScale else 1
		if slowActive then
			self.slowMoRemainingMs = math.max(0, self.slowMoRemainingMs - dtMs)
		end
		self.slowMoActive = self.slowMoRemainingMs > 0
		local h = self.historyRef
		if h == nil or h.size <= 0 then
			return {
				snapshot = nil,
				view = nil,
				cursorTick = self.cursorTick,
				timeScale = timeScale,
				slowMoActive = slowActive,
				slowMoRemainingMs = self.slowMoRemainingMs,
				playing = false,
				done = true,
			}
		end
		self.loadedCount = h.size
		local newest = self:newestTick()
		local oldest = self:oldestTick()
		if not self.isPlaying then
			-- Стоим на месте: возвращаем кадр текущего курсора (без продвижения).
			local fr = self:frameAt(self.cursorTick)
			return {
				snapshot = fr.floor,
				view = self:sampleView(self.cursorTick, fr.floor, fr.ceil),
				cursorTick = self.cursorTick,
				timeScale = timeScale,
				slowMoActive = slowActive,
				slowMoRemainingMs = self.slowMoRemainingMs,
				playing = false,
				done = self.isDone,
			}
		end
		if self.cursorTick < oldest then
			self.cursorTick = oldest
		end
		self.cursorTick += dt * TICK_HZ * self.speed * timeScale
		if self.cursorTick >= newest then
			self.cursorTick = newest
			self.isPlaying = false
			self.isDone = true
		end
		local fr = self:frameAt(self.cursorTick)
		return {
			snapshot = fr.floor,
			view = self:sampleView(self.cursorTick, fr.floor, fr.ceil),
			cursorTick = self.cursorTick,
			timeScale = timeScale,
			slowMoActive = slowActive,
			slowMoRemainingMs = self.slowMoRemainingMs,
			playing = self.isPlaying,
			done = self.isDone,
		}
	end
end
local Replay = {
	ReplayController = ReplayController,
	replayGoalSlowMo = replayGoalSlowMo,
}
return {
	replayGoalSlowMo = replayGoalSlowMo,
	ReplayController = ReplayController,
	Replay = Replay,
}
