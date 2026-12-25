-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- presentation/SnapshotBuffer.ts — кольцевой буфер последних MatchSnapshot с интерполяцией.
-- Слой 4: только чтение снимков; никакой физики/правил (I1). Без импортов core/.
local CONTRACT_VERSION = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "contracts").CONTRACT_VERSION
local isNil = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").isNil
local TICK_HZ = TS.import(script, game:GetService("ReplicatedStorage"), "presentation", "types").TICK_HZ
local DEFAULT_CAPACITY = 2
local function clamp01(x)
	return if x <= 0 then 0 elseif x >= 1 then 1 else x
end
local function lerp(a, b, t)
	return a + (b - a) * clamp01(t)
end
local function lerpVec(a, b, t)
	return {
		x = lerp(a.x, b.x, t),
		y = lerp(a.y, b.y, t),
		z = lerp(a.z, b.z, t),
	}
end
--* Кратчайшая интерполяция угла (рад): разница в пределах [-π, π]. 
local function lerpAngle(a, b, t)
	local twoPi = math.pi * 2
	local d = (b - a) % twoPi
	if d > math.pi then
		d -= twoPi
	end
	if d < -math.pi then
		d += twoPi
	end
	return a + d * clamp01(t)
end
local function cloneVec(v)
	return {
		x = v.x,
		y = v.y,
		z = v.z,
	}
end
local function clonePlayer(p)
	local _object = {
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
	}
	local _left = "flags"
	local _object_1 = table.clone(p.flags)
	setmetatable(_object_1, nil)
	_object[_left] = _object_1
	_object.chargeRatio = p.chargeRatio
	_object.kickCooldownTicks = p.kickCooldownTicks
	_object.slideTicks = p.slideTicks
	local out = _object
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
local function findPlayer(players, id)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #players) then
				break
			end
			local p = players[i + 1]
			if p ~= nil and p.id == id then
				return p
			end
		end
	end
	return nil
end
--* Изменился ли teleportSeq у мяча или у любого игрока, присутствующего в обоих снимках. 
local function entityTeleportChanged(prev, nextS)
	if prev.ball.teleportSeq ~= nextS.ball.teleportSeq then
		return true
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
			if not (i < #nextS.players) then
				break
			end
			local p = nextS.players[i + 1]
			if p == nil then
				continue
			end
			local old = findPlayer(prev.players, p.id)
			if old ~= nil and old.teleportSeq ~= p.teleportSeq then
				return true
			end
		end
	end
	return false
end
--[[
	*
	 * Буфер из последних снимков (2 по умолчанию: previous + latest).
	 * При телепорте / смене epoch / teleportSeq / cfgHash буфер сбрасывается и sample() даёт snap.
	 
]]
local SnapshotBuffer
do
	SnapshotBuffer = setmetatable({}, {
		__tostring = function()
			return "SnapshotBuffer"
		end,
	})
	SnapshotBuffer.__index = SnapshotBuffer
	function SnapshotBuffer.new(...)
		local self = setmetatable({}, SnapshotBuffer)
		return self:constructor(...) or self
	end
	function SnapshotBuffer:constructor(capacity)
		if capacity == nil then
			capacity = DEFAULT_CAPACITY
		end
		self.snaps = {}
		self.latest = nil
		self.previous = nil
		self.wasReset = false
		self.size = 0
		local c = math.floor(capacity)
		self.capacity = if c >= 2 then c else DEFAULT_CAPACITY
	end
	function SnapshotBuffer:syncView()
		local n = #self.snaps
		self.size = n
		self.latest = if n > 0 then self.snaps[n] else nil
		self.previous = if n > 1 then self.snaps[n - 1] else nil
	end
	function SnapshotBuffer:clear()
		self.snaps = {}
		self.wasReset = false
		self:syncView()
	end
	function SnapshotBuffer:push(snapshot)
		if snapshot.contractVersion ~= CONTRACT_VERSION then
			error("contractVersion mismatch")
		end
		local prev = self.latest
		if prev ~= nil then
			local cfgChanged = snapshot.cfgHash ~= prev.cfgHash
			local teleported = snapshot.teleported == true or snapshot.epoch ~= prev.epoch or snapshot.teleportSeq ~= prev.teleportSeq or entityTeleportChanged(prev, snapshot)
			if cfgChanged or teleported then
				self.snaps = { snapshot }
				self.wasReset = true
				self:syncView()
				return nil
			end
		end
		self.wasReset = false
		local _snaps = self.snaps
		local _snapshot = snapshot
		table.insert(_snaps, _snapshot)
		while #self.snaps > self.capacity do
			table.remove(self.snaps, 1)
		end
		self:syncView()
	end
	function SnapshotBuffer:sample(renderTimeMs)
		local latest = self.latest
		if latest == nil then
			return nil
		end
		local prev = self.previous
		local noLerpPhase = latest.phase == "dead" or latest.phase == "set_piece"
		if prev == nil or self.wasReset or latest.teleported == true or noLerpPhase then
			local tickA = latest.tick
			local _object = {
				tickA = tickA,
				tickB = latest.tick,
				alpha = 1,
			}
			local _left = "players"
			local _exp = latest.players
			-- ▼ ReadonlyArray.map ▼
			local _newValue = table.create(#_exp)
			for _k, _v in _exp do
				_newValue[_k] = clonePlayer(_v, _k - 1, _exp)
			end
			-- ▲ ReadonlyArray.map ▲
			_object[_left] = _newValue
			_object.ball = cloneBall(latest.ball)
			_object.snap = true
			_object.phase = latest.phase
			return _object
		end
		local tickA = prev.tick
		local tickB = latest.tick
		local renderTick = (renderTimeMs / 1000) * TICK_HZ
		local alpha = if tickB == tickA then (if renderTick >= tickB then 1 else 0) else clamp01((renderTick - tickA) / (tickB - tickA))
		if alpha <= 0 then
			local _object = {
				tickA = tickA,
				tickB = tickB,
				alpha = 0,
			}
			local _left = "players"
			local _exp = prev.players
			-- ▼ ReadonlyArray.map ▼
			local _newValue = table.create(#_exp)
			for _k, _v in _exp do
				_newValue[_k] = clonePlayer(_v, _k - 1, _exp)
			end
			-- ▲ ReadonlyArray.map ▲
			_object[_left] = _newValue
			_object.ball = cloneBall(prev.ball)
			_object.snap = false
			_object.phase = latest.phase
			return _object
		end
		if alpha >= 1 then
			local _object = {
				tickA = tickA,
				tickB = tickB,
				alpha = 1,
			}
			local _left = "players"
			local _exp = latest.players
			-- ▼ ReadonlyArray.map ▼
			local _newValue = table.create(#_exp)
			for _k, _v in _exp do
				_newValue[_k] = clonePlayer(_v, _k - 1, _exp)
			end
			-- ▲ ReadonlyArray.map ▲
			_object[_left] = _newValue
			_object.ball = cloneBall(latest.ball)
			_object.snap = false
			_object.phase = latest.phase
			return _object
		end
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
				if not (i < #latest.players) then
					break
				end
				local b = latest.players[i + 1]
				if b == nil then
					continue
				end
				local a = findPlayer(prev.players, b.id)
				if a == nil then
					-- новый игрок — из latest без интерполяции
					local _arg0 = clonePlayer(b)
					table.insert(players, _arg0)
					continue
				end
				local player = clonePlayer(b)
				player.pos = lerpVec(a.pos, b.pos, alpha)
				player.vel = lerpVec(a.vel, b.vel, alpha)
				player.yaw = lerpAngle(a.yaw, b.yaw, alpha)
				player.stamina = lerp(a.stamina, b.stamina, alpha)
				player.chargeRatio = lerp(a.chargeRatio, b.chargeRatio, alpha)
				-- animState / animPhase / flags / activeFoot / счётчики — от latest
				table.insert(players, player)
			end
		end
		local aBall = prev.ball
		local bBall = latest.ball
		local ball = cloneBall(bBall)
		ball.pos = lerpVec(aBall.pos, bBall.pos, alpha)
		ball.vel = lerpVec(aBall.vel, bBall.vel, alpha)
		ball.spin = lerpVec(aBall.spin, bBall.spin, alpha)
		if bBall.state == "held" and not isNil(bBall.ownerId) then
			-- мяч в руках: привязан к владельцу (интерп. позиция владельца + смещение из latest)
			local ownerLatest = findPlayer(latest.players, bBall.ownerId)
			local ownerInterp = findPlayer(players, bBall.ownerId)
			if ownerLatest ~= nil and ownerInterp ~= nil then
				ball.pos = {
					x = ownerInterp.pos.x + (bBall.pos.x - ownerLatest.pos.x),
					y = ownerInterp.pos.y + (bBall.pos.y - ownerLatest.pos.y),
					z = ownerInterp.pos.z + (bBall.pos.z - ownerLatest.pos.z),
				}
			end
		end
		return {
			tickA = tickA,
			tickB = tickB,
			alpha = alpha,
			players = players,
			ball = ball,
			snap = false,
			phase = latest.phase,
		}
	end
end
return {
	SnapshotBuffer = SnapshotBuffer,
}
