-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/shared/ArcadeInputQueue.ts — чистый транспорт ввода Roblox Arcade (1.1):
-- cadence клиента 30 Гц + latch edge-битов, серверная очередь с rate-limit по тикам
-- (8 пакетов / 0.2 с = 12 тиков), wrap-safe u32 seq и сохранением edge-пакетов при переполнении.
-- Кросс-платформенный модуль (Node/Vitest + roblox-ts).
local arraySlice = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").arraySlice
local _init_shared = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "init.shared")
local ARCADE_INPUT_RATE_MAX = _init_shared.ARCADE_INPUT_RATE_MAX
local ARCADE_INPUT_RATE_WINDOW_SEC = _init_shared.ARCADE_INPUT_RATE_WINDOW_SEC
local ARCADE_TICK_HZ = _init_shared.ARCADE_TICK_HZ
local U32_MOD = _init_shared.U32_MOD
local isNewerU32Seq = _init_shared.isNewerU32Seq
local MOVE_LIMIT = 127
local AXIS_LIMIT = 1
local MAX_DPAD = 255
local function isFiniteNumber(v)
	return type(v) == "number" and math.isfinite(v)
end
local function clampInt(v, lo, hi)
	local f = math.floor(v + (if v >= 0 then 0.5 else -0.5))
	return if f < lo then lo elseif f > hi then hi else f
end
local function readFinite(v)
	return if isFiniteNumber(v) then v else 0
end
--* Санитизация пакета ввода (seq u32; tick клиента не доверенный → 0). 
local function sanitizeInputPacket(raw)
	local _raw = raw
	if not (type(_raw) == "table") then
		return nil
	end
	local t = raw
	local seqVal = t.seq
	if not isFiniteNumber(seqVal) then
		return nil
	end
	local seq = math.floor(seqVal)
	if seq < 0 or seq >= U32_MOD then
		return nil
	end
	local mx = 0
	local mz = 0
	local mv = t.move
	if type(mv) == "table" then
		local mt = mv
		mx = clampInt(readFinite(mt.x), -MOVE_LIMIT, MOVE_LIMIT)
		mz = clampInt(readFinite(mt.z), -MOVE_LIMIT, MOVE_LIMIT)
	end
	local buttons = math.max(0, math.floor(readFinite(t.buttons)))
	local modifiers = math.max(0, math.floor(readFinite(t.modifiers)))
	local dpad = clampInt(readFinite(t.dpad), 0, MAX_DPAD)
	return {
		tick = 0,
		move = {
			x = mx,
			z = mz,
		},
		buttons = buttons,
		modifiers = modifiers,
		dpad = dpad,
		seq = seq,
	}
end
--* Есть ли в пакете edge-ввод (кнопки/модификаторы/dpad), который нельзя терять. 
local function queueHasEdges(buttons, modifiers, dpad)
	if dpad == nil then
		dpad = 0
	end
	return buttons ~= 0 or modifiers ~= 0 or dpad ~= 0
end
local function packetHasEdges(packet)
	return queueHasEdges(packet.buttons, packet.modifiers, packet.dpad)
end
--[[
	*
	 * Клиентский cadence-таймер: накопить dt и вернуть число пакетов к отправке (30 Гц → 1 каждые 2 тика 60 Гц).
	 * Не использует Date/performance — только детерминированный аккумулятор.
	 
]]
local function advanceSendClock(accumSec, dtSec, sendHz)
	if not (sendHz > 0) or not math.isfinite(sendHz) then
		return {
			accum = 0,
			count = 0,
		}
	end
	if not math.isfinite(dtSec) or dtSec <= 0 then
		return {
			accum = if math.isfinite(accumSec) and accumSec > 0 then accumSec else 0,
			count = 0,
		}
	end
	local interval = 1 / sendHz
	local pendingSec = (if math.isfinite(accumSec) and accumSec > 0 then accumSec else 0) + dtSec
	local count = 0
	while pendingSec >= interval - 1e-9 do
		pendingSec -= interval
		count += 1
	end
	if pendingSec < 0 then
		pendingSec = 0
	end
	return {
		accum = pendingSec,
		count = count,
	}
end
local EDGE_BITS = 32
local EDGE_COUNT_MAX = 4
local function zeroCounts()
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
			if not (i < EDGE_BITS) then
				break
			end
			table.insert(out, 0)
		end
	end
	return out
end
--[[
	*
	 * Latch edge-битов между отправками 30 Гц: короткое нажатие на 60 Гц тике не теряется —
	 * бит накапливается до следующего пакета, затем очищается.
	 * Повторные нажатия одного бита в одном 30 Гц окне считаются счётчиком (saturating):
	 * каждое следующее нажатие доставляется отдельным пакетом (важно для D:x2 / double-tap).
	 * Наблюдение level-состояния: повторное нажатие фиксируется по фронту 0→1 (prev-маска),
	 * поэтому удержание кнопки не порождает лишних edge-пакетов.
	 
]]
local InputEdgeLatch
do
	InputEdgeLatch = setmetatable({}, {
		__tostring = function()
			return "InputEdgeLatch"
		end,
	})
	InputEdgeLatch.__index = InputEdgeLatch
	function InputEdgeLatch.new(...)
		local self = setmetatable({}, InputEdgeLatch)
		return self:constructor(...) or self
	end
	function InputEdgeLatch:constructor()
		self.pendingButtons = zeroCounts()
		self.pendingModifiers = zeroCounts()
		self.pendingDpad = zeroCounts()
		self.prevButtons = 0
		self.prevModifiers = 0
		self.prevDpad = 0
	end
	function InputEdgeLatch:accumulate(prev, mask, counts)
		local m = bit32.bor(mask, 0)
		local rising = bit32.band(m, bit32.bnot(prev))
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < EDGE_BITS) then
					break
				end
				if (bit32.band(rising, (bit32.lshift(1, i)))) ~= 0 then
					local c = counts[i + 1]
					if c < EDGE_COUNT_MAX then
						counts[i + 1] = c + 1
					end
				end
			end
		end
		return m
	end
	function InputEdgeLatch:drain(counts)
		local out = 0
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < EDGE_BITS) then
					break
				end
				if counts[i + 1] > 0 then
					out = bit32.bor(out, (bit32.lshift(1, i)))
					counts[i + 1] -= 1
				end
			end
		end
		return out
	end
	function InputEdgeLatch:hasAny(counts)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < EDGE_BITS) then
					break
				end
				if counts[i + 1] > 0 then
					return true
				end
			end
		end
		return false
	end
	function InputEdgeLatch:clear(counts)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < EDGE_BITS) then
					break
				end
				counts[i + 1] = 0
			end
		end
	end
	function InputEdgeLatch:observe(buttons, modifiers, dpad)
		if dpad == nil then
			dpad = 0
		end
		self.prevButtons = InputEdgeLatch:accumulate(self.prevButtons, buttons, self.pendingButtons)
		self.prevModifiers = InputEdgeLatch:accumulate(self.prevModifiers, modifiers, self.pendingModifiers)
		self.prevDpad = InputEdgeLatch:accumulate(self.prevDpad, dpad, self.pendingDpad)
	end
	function InputEdgeLatch:take()
		return {
			buttons = InputEdgeLatch:drain(self.pendingButtons),
			modifiers = InputEdgeLatch:drain(self.pendingModifiers),
			dpad = InputEdgeLatch:drain(self.pendingDpad),
		}
	end
	function InputEdgeLatch:hasPending()
		return InputEdgeLatch:hasAny(self.pendingButtons) or InputEdgeLatch:hasAny(self.pendingModifiers) or InputEdgeLatch:hasAny(self.pendingDpad)
	end
	function InputEdgeLatch:reset()
		InputEdgeLatch:clear(self.pendingButtons)
		InputEdgeLatch:clear(self.pendingModifiers)
		InputEdgeLatch:clear(self.pendingDpad)
		self.prevButtons = 0
		self.prevModifiers = 0
		self.prevDpad = 0
	end
end
--[[
	*
	 * Серверная очередь ввода слота:
	 * - валидация seq/u32 (невалидный пакет не тратит квоту rate-limit);
	 * - rate-limit по целочисленным тикам (8 пакетов / 12 тиков), окно сбрасывается по nowTick;
	 * - wrap-safe сравнение seq (дубликаты/устаревшие отбрасываются);
	 * - при переполнении дропается самый старый не-edge пакет (edge-нажатия сохраняются).
	 
]]
local ServerInputQueue
do
	ServerInputQueue = setmetatable({}, {
		__tostring = function()
			return "ServerInputQueue"
		end,
	})
	ServerInputQueue.__index = ServerInputQueue
	function ServerInputQueue.new(...)
		local self = setmetatable({}, ServerInputQueue)
		return self:constructor(...) or self
	end
	function ServerInputQueue:constructor(opts)
		self.items = {}
		self.rateWindowStart = -1
		self.rateCount = 0
		self.hasAccepted = false
		self.overflowDropped = 0
		self.rateDropped = 0
		self.staleDropped = 0
		self.invalidDropped = 0
		local o = opts or {}
		self.maxQueued = if o.maxQueued ~= nil and o.maxQueued > 0 then math.floor(o.maxQueued) else 8
		self.rateMax = if o.rateMax ~= nil and o.rateMax > 0 then math.floor(o.rateMax) else ARCADE_INPUT_RATE_MAX
		local defaultWindow = math.max(1, math.round(ARCADE_INPUT_RATE_WINDOW_SEC * ARCADE_TICK_HZ))
		self.rateWindowTicks = if o.rateWindowTicks ~= nil and o.rateWindowTicks > 0 then math.floor(o.rateWindowTicks) else defaultWindow
		local hasInit = o.initialSeq ~= nil and math.isfinite(o.initialSeq)
		local init = if hasInit then math.floor(o.initialSeq) else 0
		self.lastSeq = ((init % U32_MOD) + U32_MOD) % U32_MOD
		-- Без явного initialSeq первый валидный пакет принимается с любым seq (включая 0).
		self.hasAccepted = hasInit
	end
	function ServerInputQueue:accept(packet, nowTick)
		if type(packet) ~= "table" then
			self.invalidDropped += 1
			return "invalid"
		end
		local seqRaw = packet.seq
		if not isFiniteNumber(seqRaw) then
			self.invalidDropped += 1
			return "invalid"
		end
		local seq = math.floor(seqRaw)
		if seq < 0 or seq >= U32_MOD then
			self.invalidDropped += 1
			return "invalid"
		end
		local tick = if math.isfinite(nowTick) then math.floor(nowTick) else 0
		if self.rateWindowStart < 0 or tick - self.rateWindowStart >= self.rateWindowTicks then
			self.rateWindowStart = tick
			self.rateCount = 0
		end
		if self.rateCount >= self.rateMax then
			self.rateDropped += 1
			return "rate_limited"
		end
		-- Дубликаты/устаревшие пакеты не должны расходовать квоту rate-limit.
		if self.hasAccepted and not isNewerU32Seq(seq, self.lastSeq) then
			self.staleDropped += 1
			return "stale"
		end
		self.rateCount += 1
		self.hasAccepted = true
		self.lastSeq = seq
		local mvUnknown = packet.move
		local mx = 0
		local mz = 0
		if type(mvUnknown) == "table" then
			local mv = mvUnknown
			mx = readFinite(mv.x)
			mz = readFinite(mv.z)
		end
		local queued = {
			tick = 0,
			move = {
				x = mx,
				z = mz,
			},
			buttons = if isFiniteNumber(packet.buttons) then math.max(0, math.floor(packet.buttons)) else 0,
			modifiers = if isFiniteNumber(packet.modifiers) then math.max(0, math.floor(packet.modifiers)) else 0,
			dpad = if isFiniteNumber(packet.dpad) then clampInt(packet.dpad, 0, MAX_DPAD) else 0,
			seq = seq,
		}
		if #self.items >= self.maxQueued then
			local dropIdx = -1
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #self.items) then
						break
					end
					if not packetHasEdges(self.items[i + 1]) then
						dropIdx = i
						break
					end
				end
			end
			if dropIdx < 0 then
				dropIdx = 0
			end
			do
				local j = dropIdx
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						j += 1
					else
						_shouldIncrement = true
					end
					if not (j < #self.items - 1) then
						break
					end
					self.items[j + 1] = self.items[j + 2]
				end
			end
			local _exp = self.items
			_exp[#_exp] = nil
			self.overflowDropped += 1
		end
		local _exp = self.items
		table.insert(_exp, queued)
		return "accepted"
	end
	function ServerInputQueue:tryPush(packet, nowTick)
		return self:accept(packet, nowTick) == "accepted"
	end
	function ServerInputQueue:push(packet, nowTick)
		return self:tryPush(packet, nowTick)
	end
	function ServerInputQueue:pop()
		return table.remove(self.items, 1)
	end
	function ServerInputQueue:peek()
		return self.items[1]
	end
	function ServerInputQueue:pendingCount()
		return #self.items
	end
	function ServerInputQueue:size()
		return #self.items
	end
	function ServerInputQueue:pending()
		return arraySlice(self.items, 0)
	end
	function ServerInputQueue:clearPending()
		while #self.items > 0 do
			local _exp = self.items
			_exp[#_exp] = nil
		end
	end
	function ServerInputQueue:reset(keepSeq, seq)
		if keepSeq == nil then
			keepSeq = false
		end
		while #self.items > 0 do
			local _exp = self.items
			_exp[#_exp] = nil
		end
		self.rateWindowStart = -1
		self.rateCount = 0
		self.overflowDropped = 0
		self.rateDropped = 0
		self.staleDropped = 0
		self.invalidDropped = 0
		if not keepSeq then
			local init = if seq ~= nil and math.isfinite(seq) then math.floor(seq) else 0
			self.lastSeq = ((init % U32_MOD) + U32_MOD) % U32_MOD
		end
	end
end
--* Нормализация оси стика InputFrame (-127..127) к [-1, 1]. 
local function clampMoveAxis(v)
	if not math.isfinite(v) then
		return 0
	end
	local n = v / MOVE_LIMIT
	return if n < -AXIS_LIMIT then -AXIS_LIMIT elseif n > AXIS_LIMIT then AXIS_LIMIT else n
end
return {
	sanitizeInputPacket = sanitizeInputPacket,
	queueHasEdges = queueHasEdges,
	packetHasEdges = packetHasEdges,
	advanceSendClock = advanceSendClock,
	clampMoveAxis = clampMoveAxis,
	InputEdgeLatch = InputEdgeLatch,
	ServerInputQueue = ServerInputQueue,
}
