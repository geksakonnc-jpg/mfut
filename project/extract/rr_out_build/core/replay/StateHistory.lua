-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- core/replay/StateHistory.ts — кольцевой буфер последних снимков для реплея/перемотки.
-- Чистый детерминированный TS strict: без движков/DOM/IO/Set/Map/RegExp/времени/случайности.
-- Снимки копируются на входе и выходе, чтобы реплей был побитово идентичен исходному.
local CONTRACT_VERSION = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "contracts").CONTRACT_VERSION
--* Ёмкость кольцевого буфера по умолчанию (120 тиков = 2 с при 60 Гц). 
local STATE_HISTORY_CAPACITY = 120
local function cloneVec(v)
	return {
		x = v.x,
		y = v.y,
		z = v.z,
	}
end
local function clonePlayer(p)
	local out = {
		id = p.id,
		teamId = p.teamId,
		role = p.role,
		pos = cloneVec(p.pos),
		vel = cloneVec(p.vel),
		yaw = p.yaw,
		animState = p.animState,
		animPhase = p.animPhase,
		stamina = p.stamina,
		activeFoot = p.activeFoot,
		flags = {
			hasBall = p.flags.hasBall,
			shielding = p.flags.shielding,
			sprinting = p.flags.sprinting,
			sliding = p.flags.sliding,
			recovering = p.flags.recovering,
			stunned = p.flags.stunned,
			knockedDown = p.flags.knockedDown,
			gkDive = p.flags.gkDive,
			charging = p.flags.charging,
		},
		chargeRatio = p.chargeRatio,
		kickCooldownTicks = p.kickCooldownTicks,
		slideTicks = p.slideTicks,
	}
	if p.teleportSeq ~= nil then
		out.teleportSeq = p.teleportSeq
	end
	return out
end
local function cloneBall(b)
	local out = {
		pos = cloneVec(b.pos),
		vel = cloneVec(b.vel),
		spin = cloneVec(b.spin),
		state = b.state,
		ownerId = b.ownerId,
		lastTouchTeamId = b.lastTouchTeamId,
		passTargetId = b.passTargetId,
		rehitLockTicks = b.rehitLockTicks,
	}
	if b.teleportSeq ~= nil then
		out.teleportSeq = b.teleportSeq
	end
	return out
end
--* Глубокая копия снимка (все поля контракта, включая опциональные teleportSeq). 
local function cloneMatchSnapshot(s)
	local players = {}
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #s.players) then
				break
			end
			local p = s.players[i + 1]
			if p ~= nil then
				local _arg0 = clonePlayer(p)
				table.insert(players, _arg0)
			end
		end
	end
	local tc0 = s.teamContext[1]
	local tc1 = s.teamContext[2]
	return {
		contractVersion = s.contractVersion,
		cfgHash = s.cfgHash,
		tick = s.tick,
		epoch = s.epoch,
		teleportSeq = s.teleportSeq,
		teleported = s.teleported,
		phase = s.phase,
		half = s.half,
		clock = {
			elapsedTicks = s.clock.elapsedTicks,
			inPlayTicks = s.clock.inPlayTicks,
			halfTimeTicks = s.clock.halfTimeTicks,
		},
		score = { s.score[1], s.score[2] },
		players = players,
		ball = cloneBall(s.ball),
		teamContext = { {
			teamId = tc0.teamId,
			controlPreset = tc0.controlPreset,
			formation = tc0.formation,
		}, {
			teamId = tc1.teamId,
			controlPreset = tc1.controlPreset,
			formation = tc1.formation,
		} },
		cameraHint = {
			focusWeight = {
				ball = s.cameraHint.focusWeight.ball,
				velocity = s.cameraHint.focusWeight.velocity,
				openPartner = s.cameraHint.focusWeight.openPartner,
			},
			fovKickDeg = s.cameraHint.fovKickDeg,
		},
		activeTactic = s.activeTactic,
	}
end
--* Побитовое сравнение чисел (различает -0 и +0, NaN считается равным NaN). 
local function bitEq(a, b)
	if math.isnan(a) and math.isnan(b) then
		return true
	end
	if a == 0 and b == 0 then
		return 1 / a == 1 / b
	end
	return a == b
end
local function bitEqVec(a, b)
	return bitEq(a.x, b.x) and bitEq(a.y, b.y) and bitEq(a.z, b.z)
end
--* Побитовое равенство двух снимков (все поля контракта, включая порядок игроков). 
local function snapshotsBitEqual(a, b)
	if a.contractVersion ~= b.contractVersion or a.cfgHash ~= b.cfgHash or a.tick ~= b.tick or a.epoch ~= b.epoch or a.teleportSeq ~= b.teleportSeq or a.teleported ~= b.teleported or a.phase ~= b.phase or a.half ~= b.half or a.activeTactic ~= b.activeTactic then
		return false
	end
	if a.clock.elapsedTicks ~= b.clock.elapsedTicks or a.clock.inPlayTicks ~= b.clock.inPlayTicks or a.clock.halfTimeTicks ~= b.clock.halfTimeTicks then
		return false
	end
	if a.score[1] ~= b.score[1] or a.score[2] ~= b.score[2] then
		return false
	end
	if #a.players ~= #b.players then
		return false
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
			if not (i < #a.players) then
				break
			end
			local pa = a.players[i + 1]
			local pb = b.players[i + 1]
			if pa == nil or pb == nil then
				return false
			end
			if pa.id ~= pb.id or pa.teamId ~= pb.teamId or pa.role ~= pb.role or pa.yaw ~= pb.yaw or pa.animState ~= pb.animState or pa.animPhase ~= pb.animPhase or pa.stamina ~= pb.stamina or pa.activeFoot ~= pb.activeFoot or pa.chargeRatio ~= pb.chargeRatio or pa.kickCooldownTicks ~= pb.kickCooldownTicks or pa.slideTicks ~= pb.slideTicks or pa.teleportSeq ~= pb.teleportSeq then
				return false
			end
			if not bitEqVec(pa.pos, pb.pos) or not bitEqVec(pa.vel, pb.vel) then
				return false
			end
			if pa.flags.hasBall ~= pb.flags.hasBall or pa.flags.shielding ~= pb.flags.shielding or pa.flags.sprinting ~= pb.flags.sprinting or pa.flags.sliding ~= pb.flags.sliding or pa.flags.recovering ~= pb.flags.recovering or pa.flags.stunned ~= pb.flags.stunned or pa.flags.knockedDown ~= pb.flags.knockedDown or pa.flags.gkDive ~= pb.flags.gkDive or pa.flags.charging ~= pb.flags.charging then
				return false
			end
		end
	end
	local ba = a.ball
	local bb = b.ball
	if ba.state ~= bb.state or ba.ownerId ~= bb.ownerId or ba.lastTouchTeamId ~= bb.lastTouchTeamId or ba.passTargetId ~= bb.passTargetId or ba.rehitLockTicks ~= bb.rehitLockTicks or ba.teleportSeq ~= bb.teleportSeq then
		return false
	end
	if not bitEqVec(ba.pos, bb.pos) or not bitEqVec(ba.vel, bb.vel) or not bitEqVec(ba.spin, bb.spin) then
		return false
	end
	do
		local t = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				t += 1
			else
				_shouldIncrement = true
			end
			if not (t < 2) then
				break
			end
			local ta = a.teamContext[t + 1]
			local tb = b.teamContext[t + 1]
			if ta.teamId ~= tb.teamId or ta.controlPreset ~= tb.controlPreset or ta.formation ~= tb.formation then
				return false
			end
		end
	end
	if a.cameraHint.fovKickDeg ~= b.cameraHint.fovKickDeg or not bitEq(a.cameraHint.focusWeight.ball, b.cameraHint.focusWeight.ball) or not bitEq(a.cameraHint.focusWeight.velocity, b.cameraHint.focusWeight.velocity) or not bitEq(a.cameraHint.focusWeight.openPartner, b.cameraHint.focusWeight.openPartner) then
		return false
	end
	return true
end
--[[
	*
	 * Кольцевой буфер снимков (по умолчанию 120 тиков).
	 * push() кладёт копию снимка; при переполнении вытесняется самый старый.
	 * rewind(n) возвращает копию снимка на n тиков назад от последнего (0 — последний).
	 
]]
local StateHistory
do
	StateHistory = setmetatable({}, {
		__tostring = function()
			return "StateHistory"
		end,
	})
	StateHistory.__index = StateHistory
	function StateHistory.new(...)
		local self = setmetatable({}, StateHistory)
		return self:constructor(...) or self
	end
	function StateHistory:constructor(capacity)
		if capacity == nil then
			capacity = STATE_HISTORY_CAPACITY
		end
		self.head = 0
		self.count = 0
		self.size = 0
		self.latest = nil
		self.oldest = nil
		local c = math.floor(capacity)
		self.capacity = if c >= 1 then c else STATE_HISTORY_CAPACITY
		local slots = {}
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < self.capacity) then
					break
				end
				slots[i + 1] = nil
			end
		end
		self.slots = slots
		self.maxSize = self.capacity
	end
	function StateHistory:syncView()
		self.size = self.count
		self.latest = self:at(0)
		self.oldest = if self.count > 0 then self:at(self.count - 1) else nil
	end
	function StateHistory:clear()
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < self.capacity) then
					break
				end
				self.slots[i + 1] = nil
			end
		end
		self.head = 0
		self.count = 0
		self:syncView()
	end
	function StateHistory:push(snapshot)
		if snapshot.contractVersion ~= CONTRACT_VERSION then
			error("contractVersion mismatch")
		end
		self.slots[self.head + 1] = cloneMatchSnapshot(snapshot)
		self.head = (self.head + 1) % self.capacity
		if self.count < self.capacity then
			self.count += 1
		end
		self:syncView()
	end
	function StateHistory:rewind(ticks)
		local back = math.floor(ticks)
		if not math.isfinite(back) or back < 0 then
			back = 0
		end
		return self:at(back)
	end
	function StateHistory:at(ticksBack)
		if self.count == 0 then
			return nil
		end
		local back = math.floor(ticksBack)
		if not math.isfinite(back) or back < 0 then
			back = 0
		end
		if back >= self.count then
			back = self.count - 1
		end
		local idx = (self.head - 1 - back + self.capacity * 2) % self.capacity
		local snap = self.slots[idx + 1]
		return if snap ~= nil then cloneMatchSnapshot(snap) else nil
	end
	function StateHistory:byTick(tick)
		do
			local back = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					back += 1
				else
					_shouldIncrement = true
				end
				if not (back < self.count) then
					break
				end
				local s = self:at(back)
				if s ~= nil and s.tick == tick then
					return s
				end
			end
		end
		return nil
	end
end
local Replay = {
	StateHistory = StateHistory,
	cloneMatchSnapshot = cloneMatchSnapshot,
	snapshotsBitEqual = snapshotsBitEqual,
	STATE_HISTORY_CAPACITY = STATE_HISTORY_CAPACITY,
}
return {
	cloneMatchSnapshot = cloneMatchSnapshot,
	snapshotsBitEqual = snapshotsBitEqual,
	STATE_HISTORY_CAPACITY = STATE_HISTORY_CAPACITY,
	StateHistory = StateHistory,
	Replay = Replay,
}
