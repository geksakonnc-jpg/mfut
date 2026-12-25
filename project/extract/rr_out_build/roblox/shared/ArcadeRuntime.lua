-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/shared/ArcadeRuntime.ts — чистое ядро игрового цикла Roblox Arcade (без Roblox API/глобалей).
-- Порт логики ArcadeMatch: слоты формата (3v3/5v5), режимы A/C, очередь ввода 1.1,
-- рематч с новым сидом 1.2, автобаланс/наблюдатели 1.3/1.11, геометрия поля 1.10.
-- Возвращает списки доставок (broadcasts/directs) вместо FireAllClients/FireClient.
local secToTicks = TS.import(script, game:GetService("ReplicatedStorage"), "core", "config", "ConfigLoader").secToTicks
local ActionResolver = TS.import(script, game:GetService("ReplicatedStorage"), "core", "input", "ActionResolver").ActionResolver
local _MatchSim = TS.import(script, game:GetService("ReplicatedStorage"), "core", "sim", "MatchSim")
local MatchSim = _MatchSim.MatchSim
local botTick = _MatchSim.botTick
local createMatchState = _MatchSim.createMatchState
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local arraySlice = _luau.arraySlice
local strIndexOf = _luau.strIndexOf
local ArcadeSession = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "ArcadeSession").ArcadeSession
local _ArcadeFormats = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "ArcadeFormats")
local geometryForFormat = _ArcadeFormats.geometryForFormat
local nextMatchSeed = _ArcadeFormats.nextMatchSeed
local normalizeArcadeFormatId = _ArcadeFormats.normalizeArcadeFormatId
local normalizeArcadeGameMode = _ArcadeFormats.normalizeArcadeGameMode
local resolveArcadeFormat = _ArcadeFormats.resolveArcadeFormat
local _ArcadeInputQueue = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "ArcadeInputQueue")
local ServerInputQueue = _ArcadeInputQueue.ServerInputQueue
local clampMoveAxis = _ArcadeInputQueue.clampMoveAxis
local sanitizeInputPacket = _ArcadeInputQueue.sanitizeInputPacket
local _init_shared = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "init.shared")
local ARCADE_COUNTDOWN_SEC = _init_shared.ARCADE_COUNTDOWN_SEC
local ARCADE_C_REMATCH_DELAY_SEC = _init_shared.ARCADE_C_REMATCH_DELAY_SEC
local ARCADE_FULL_SNAPSHOT_INTERVAL_TICKS = _init_shared.ARCADE_FULL_SNAPSHOT_INTERVAL_TICKS
local ARCADE_GRACE_SEC = _init_shared.ARCADE_GRACE_SEC
local ARCADE_RESYNC_COOLDOWN_SEC = _init_shared.ARCADE_RESYNC_COOLDOWN_SEC
local ARCADE_SNAPSHOT_INTERVAL_TICKS = _init_shared.ARCADE_SNAPSHOT_INTERVAL_TICKS
local ARCADE_TICK_HZ = _init_shared.ARCADE_TICK_HZ
local MAX_QUEUED_INPUTS = 8
local NEAR_OPPONENT_DIST_M = 2.0
local ZERO_MOVE = {
	x = 0,
	z = 0,
	sprint = false,
}
local function findPlayerById(players, id)
	if id == nil then
		return nil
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
local function dist2D(a, b)
	local dx = a.x - b.x
	local dz = a.z - b.z
	return math.sqrt(dx * dx + dz * dz)
end
local function vecLen(v)
	return math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z)
end
local function copyMatchOptions(src, formatId, seed)
	local o = {}
	if src ~= nil then
		if src.halfTimeTicks ~= nil then
			o.halfTimeTicks = src.halfTimeTicks
		end
		if src.halfTimeBreakTicks ~= nil then
			o.halfTimeBreakTicks = src.halfTimeBreakTicks
		end
		if src.surfaceId ~= nil then
			o.surfaceId = src.surfaceId
		end
		if src.controlPreset ~= nil then
			o.controlPreset = src.controlPreset
		end
		if src.tempo ~= nil then
			o.tempo = src.tempo
		end
		if src.stadium ~= nil then
			o.stadium = src.stadium
		end
		if src.weather ~= nil then
			o.weather = src.weather
		end
		if src.tactic ~= nil then
			o.tactic = src.tactic
		end
		if src.scoringTeamAtKickoff ~= nil then
			o.scoringTeamAtKickoff = src.scoringTeamAtKickoff
		end
		if src.aiStyles ~= nil then
			o.aiStyles = { src.aiStyles[1], src.aiStyles[2] }
		end
		if src.aiDifficulty ~= nil then
			o.aiDifficulty = src.aiDifficulty
		end
		if src.aiDifficulties ~= nil then
			o.aiDifficulties = { src.aiDifficulties[1], src.aiDifficulties[2] }
		end
	end
	o.formatId = formatId
	o.seed = seed
	if o.tactic == nil then
		o.tactic = "balanced"
	end
	if o.controlPreset == nil then
		o.controlPreset = "standard"
	end
	return o
end
local ArcadeRuntime
do
	ArcadeRuntime = setmetatable({}, {
		__tostring = function()
			return "ArcadeRuntime"
		end,
	})
	ArcadeRuntime.__index = ArcadeRuntime
	function ArcadeRuntime.new(...)
		local self = setmetatable({}, ArcadeRuntime)
		return self:constructor(...) or self
	end
	function ArcadeRuntime:constructor(cfg, opts)
		self.slots = {}
		self.eventBatch = {}
		self.serverTick = 0
		self.cRematchTicksLeft = 0
		self.fullBroadcastPending = false
		self.connectedUsers = {}
		self.lastResyncTick = {}
		self.cfg = cfg
		self.fixedDt = cfg.physics.fixed_dt
		self.rawOpts = opts
		self.countdownTicksValue = if opts ~= nil and opts.countdownTicks ~= nil and opts.countdownTicks > 0 then math.max(1, math.floor(opts.countdownTicks)) else secToTicks(ARCADE_COUNTDOWN_SEC, self.fixedDt)
		self.rematchDelayTicksValue = if opts ~= nil and opts.rematchDelayTicks ~= nil and opts.rematchDelayTicks > 0 then math.max(1, math.floor(opts.rematchDelayTicks)) else secToTicks(ARCADE_C_REMATCH_DELAY_SEC, self.fixedDt)
		self.resyncCooldownTicks = math.max(1, math.round(ARCADE_RESYNC_COOLDOWN_SEC * ARCADE_TICK_HZ))
		local mode = normalizeArcadeGameMode(if opts ~= nil then opts.mode else nil)
		local formatId = normalizeArcadeFormatId(if opts ~= nil then opts.formatId else nil)
		local seedRaw = if opts ~= nil and opts.seed ~= nil and math.isfinite(opts.seed) then math.floor(opts.seed) else 1
		local seed = if seedRaw > 0 then seedRaw else 1
		self:buildMatch(seed, formatId, mode, false)
	end
	function ArcadeRuntime:makeSlot(id, teamId)
		return {
			id = id,
			teamId = teamId,
			resolver = ActionResolver.new(self.cfg),
			queue = ServerInputQueue.new({
				maxQueued = MAX_QUEUED_INPUTS,
			}),
			lastMoveX = 0,
			lastMoveZ = 0,
			frame = {
				tick = 0,
				playerId = id,
				move = {
					x = 0,
					z = 0,
				},
				buttons = 0,
				modifiers = 0,
				dpad = 0,
				seq = 0,
			},
			frameMove = {
				x = 0,
				z = 0,
			},
			resolveState = {
				context = "without_ball",
				substate = "normal",
			},
			moveOut = {
				x = 0,
				z = 0,
				sprint = false,
			},
		}
	end
	function ArcadeRuntime:buildMatch(seed, formatId, mode, rejoinConnected)
		self.mode = mode
		self.formatId = formatId
		self.formatDef = resolveArcadeFormat(formatId)
		self.botSeed = seed
		self.geometry = geometryForFormat(self.cfg, formatId)
		self.opts = copyMatchOptions(self.rawOpts, formatId, seed)
		self.sim = MatchSim.new(self.cfg, self.opts)
		self.state = createMatchState(self.cfg, self.opts)
		self.slots = {}
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.formatDef.slotIds) then
					break
				end
				local _slots = self.slots
				local _arg0 = self:makeSlot(self.formatDef.slotIds[i + 1], self.formatDef.slotTeams[i + 1])
				table.insert(_slots, _arg0)
			end
		end
		self.eventBatch = {}
		self.serverTick = 0
		self.cRematchTicksLeft = 0
		self.fullBroadcastPending = false
		self.lastResyncTick = {}
		self.session = ArcadeSession.new({
			slotIds = self.formatDef.slotIds,
			slotTeams = self.formatDef.slotTeams,
			graceTicks = secToTicks(ARCADE_GRACE_SEC, self.fixedDt),
			countdownTicks = self.countdownTicksValue,
			matchSlots = self.formatDef.matchSlots,
			mode = mode,
			allBots = mode == "C",
		})
		if rejoinConnected then
			local users = arraySlice(self.connectedUsers, 0)
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #users) then
						break
					end
					local res = self.session:addPlayer(users[i + 1])
					if res ~= nil then
						local slot = self.slots[res.slotIndex + 1]
						if slot ~= nil then
							self:resetSlotInput(slot)
						end
					end
				end
			end
		end
	end
	function ArcadeRuntime:resetSlotInput(slot)
		slot.resolver:reset()
		slot.queue:reset(false, 0)
		slot.lastMoveX = 0
		slot.lastMoveZ = 0
	end
	function ArcadeRuntime:hasConnectedUser(userId)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.connectedUsers) then
					break
				end
				if self.connectedUsers[i + 1] == userId then
					return true
				end
			end
		end
		return false
	end
	function ArcadeRuntime:join(userId, preferredTeam)
		if userId <= 0 then
			return nil
		end
		if not self:hasConnectedUser(userId) then
			local _connectedUsers = self.connectedUsers
			local _userId = userId
			table.insert(_connectedUsers, _userId)
		end
		local res = self.session:addPlayer(userId, preferredTeam)
		if res ~= nil then
			local slot = self.slots[res.slotIndex + 1]
			if slot ~= nil then
				self:resetSlotInput(slot)
			end
		end
		return res
	end
	function ArcadeRuntime:leave(userId)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.connectedUsers) then
					break
				end
				if self.connectedUsers[i + 1] == userId then
					do
						local j = i
						local _shouldIncrement_1 = false
						while true do
							if _shouldIncrement_1 then
								j += 1
							else
								_shouldIncrement_1 = true
							end
							if not (j < #self.connectedUsers - 1) then
								break
							end
							self.connectedUsers[j + 1] = self.connectedUsers[j + 2]
						end
					end
					local _exp = self.connectedUsers
					_exp[#_exp] = nil
					break
				end
			end
		end
		self.lastResyncTick["" .. tostring(userId)] = -1000000
		local idx = self.session:removePlayer(userId)
		if idx ~= nil then
			local slot = self.slots[idx + 1]
			if slot ~= nil then
				self:resetSlotInput(slot)
			end
		end
		return idx
	end
	function ArcadeRuntime:handleInput(userId, raw)
		local slotIdx = self.session:findSlotByUserId(userId)
		if slotIdx == nil then
			return "ignored"
		end
		local slot = self.slots[slotIdx + 1]
		if slot == nil then
			return "ignored"
		end
		if self.state.phase == "dead" or self.state.phase == "set_piece" then
			return "phase_ignored"
		end
		local packet = sanitizeInputPacket(raw)
		if packet == nil then
			return "invalid"
		end
		return slot.queue:accept(packet, self.serverTick)
	end
	function ArcadeRuntime:requestResync(userId)
		if userId <= 0 then
			return false
		end
		local key = "" .. tostring(userId)
		local last = self.lastResyncTick[key]
		if last ~= nil and last >= 0 and self.serverTick - last < self.resyncCooldownTicks then
			return false
		end
		self.lastResyncTick[key] = self.serverTick
		self.session:requestFull(userId)
		return true
	end
	function ArcadeRuntime:currentAssignments()
		local assignments = {}
		local observers = {}
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.connectedUsers) then
					break
				end
				local userId = self.connectedUsers[i + 1]
				local idx = self.session:findSlotByUserId(userId)
				if idx == nil then
					table.insert(observers, userId)
					continue
				end
				local slot = self.session:slotAt(idx)
				if slot == nil then
					table.insert(observers, userId)
					continue
				end
				local _arg0 = {
					userId = userId,
					slotId = slot.id,
					teamId = slot.teamId,
				}
				table.insert(assignments, _arg0)
			end
		end
		return {
			assignments = assignments,
			observers = observers,
		}
	end
	function ArcadeRuntime:selectMode(modeRaw, formatIdRaw)
		local mode = normalizeArcadeGameMode(modeRaw)
		local formatId = if formatIdRaw ~= nil then normalizeArcadeFormatId(formatIdRaw) else self.formatId
		local canChange = not self.session.started or self.state.phase == "full_time"
		if not canChange then
			local cur = self:currentAssignments()
			return {
				changed = false,
				mode = self.mode,
				formatId = self.formatId,
				seed = self.botSeed,
				assignments = cur.assignments,
				observers = cur.observers,
			}
		end
		if not self.session.started and mode == self.mode and formatId == self.formatId then
			local cur = self:currentAssignments()
			return {
				changed = false,
				mode = self.mode,
				formatId = self.formatId,
				seed = self.botSeed,
				assignments = cur.assignments,
				observers = cur.observers,
			}
		end
		local newSeed = nextMatchSeed(self.botSeed)
		self:buildMatch(newSeed, formatId, mode, true)
		self.fullBroadcastPending = true
		local cur = self:currentAssignments()
		return {
			changed = true,
			mode = self.mode,
			formatId = self.formatId,
			seed = self.botSeed,
			assignments = cur.assignments,
			observers = cur.observers,
		}
	end
	function ArcadeRuntime:requestRematch(_userId)
		if self.mode ~= "A" then
			return false
		end
		local atFullTime = self.state.phase == "full_time"
		local waiting = self.session:isIdle()
		if not atFullTime and not waiting then
			return false
		end
		self:buildMatch(nextMatchSeed(self.botSeed), self.formatId, self.mode, true)
		self.fullBroadcastPending = true
		return true
	end
	function ArcadeRuntime:fillHumanFrame(slot)
		local frame = slot.frame
		local fm = slot.frameMove
		local packet = slot.queue:pop()
		if packet ~= nil then
			slot.lastMoveX = packet.move.x
			slot.lastMoveZ = packet.move.z
			fm.x = packet.move.x
			fm.z = packet.move.z
			frame.tick = self.state.tick
			frame.playerId = slot.id
			frame.move = fm
			frame.buttons = packet.buttons
			frame.modifiers = packet.modifiers
			frame.dpad = packet.dpad
			frame.seq = packet.seq
			return frame
		end
		fm.x = slot.lastMoveX
		fm.z = slot.lastMoveZ
		frame.tick = self.state.tick
		frame.playerId = slot.id
		frame.move = fm
		frame.buttons = 0
		frame.modifiers = 0
		frame.dpad = 0
		frame.seq = slot.queue.lastSeq
		return frame
	end
	function ArcadeRuntime:stepSimulation()
		local state = self.state
		local bot = botTick(state, self.cfg, self.opts)
		local cmds = {}
		local moves = bot.moves
		local ignoreHumanInput = state.phase == "dead" or state.phase == "set_piece"
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #bot.cmds) then
					break
				end
				local c = bot.cmds[i + 1]
				if not self.session:isHumanSlot(c.playerId) then
					table.insert(cmds, c)
				end
			end
		end
		do
			local s = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					s += 1
				else
					_shouldIncrement = true
				end
				if not (s < #self.slots) then
					break
				end
				local slot = self.slots[s + 1]
				local sessionIdx = self.session:findSlotBySimId(slot.id)
				local sessionSlot = if sessionIdx ~= nil then self.session:slotAt(sessionIdx) else nil
				local humanPresent = sessionSlot ~= nil and sessionSlot.userId > 0
				if not humanPresent then
					if self.session:isSlotInGrace(slot.id) then
						moves[slot.id] = ZERO_MOVE
					end
					continue
				end
				if ignoreHumanInput then
					slot.queue:clearPending()
					moves[slot.id] = ZERO_MOVE
					continue
				end
				local p = findPlayerById(state.players, slot.id)
				if p == nil then
					continue
				end
				local frame = self:fillHumanFrame(slot)
				local dx = clampMoveAxis(frame.move.x)
				local dz = clampMoveAxis(frame.move.z)
				local hasDir = frame.move.x ~= 0 or frame.move.z ~= 0
				local nearOpp = false
				do
					local k = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							k += 1
						else
							_shouldIncrement_1 = true
						end
						if not (k < #state.players) then
							break
						end
						local q = state.players[k + 1]
						if q.teamId == p.teamId then
							continue
						end
						if dist2D(p.pos, q.pos) <= NEAR_OPPONENT_DIST_M then
							nearOpp = true
						end
					end
				end
				local ownHalf = if slot.teamId == 0 then p.pos.x <= 0 else p.pos.x >= 0
				local owner = if state.ball.state == "held" then findPlayerById(state.players, state.ball.ownerId) else nil
				local hasPoss = owner ~= nil and owner.id == p.id
				local rs = slot.resolveState
				rs.context = if hasPoss then "with_ball" else "without_ball"
				rs.substate = "normal"
				rs.ballState = state.ball.state
				rs.ballSpeedMps = vecLen(state.ball.vel)
				rs.ownHalf = ownHalf
				rs.nearOpponent = nearOpp
				rs.role = p.role
				rs.hasDir = hasDir
				local resolved = slot.resolver:resolve(frame, rs)
				local sprint = false
				do
					local k = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							k += 1
						else
							_shouldIncrement_1 = true
						end
						if not (k < #resolved) then
							break
						end
						local cmd = resolved[k + 1]
						table.insert(cmds, cmd)
						if strIndexOf(cmd.type, "sprint") >= 0 then
							sprint = true
						end
					end
				end
				local mv = slot.moveOut
				mv.x = dx
				mv.z = dz
				mv.sprint = sprint
				moves[slot.id] = mv
			end
		end
		local result = self.sim:step(state, cmds, moves)
		self.state = result.state
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #result.events) then
					break
				end
				local _eventBatch = self.eventBatch
				local _arg0 = result.events[i + 1]
				table.insert(_eventBatch, _arg0)
			end
		end
	end
	function ArcadeRuntime:makeSnapshot(full)
		local snap = self.sim:snapshot(self.state)
		snap.full = full
		snap.geometry = self.geometry
		if full then
			snap.botSeed = self.botSeed
		end
		return snap
	end
	function ArcadeRuntime:fireSnapshot(full, result)
		local snap = self:makeSnapshot(full)
		local events = self.eventBatch
		self.eventBatch = {}
		local _broadcasts = result.broadcasts
		local _arg0 = {
			snapshot = snap,
			events = events,
		}
		table.insert(_broadcasts, _arg0)
	end
	function ArcadeRuntime:processPendingFull(result)
		local userIds = self.session:takePendingFull()
		if #userIds == 0 then
			return nil
		end
		local snap = self:makeSnapshot(true)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #userIds) then
					break
				end
				local _directs = result.directs
				local _arg0 = {
					userId = userIds[i + 1],
					snapshot = snap,
					events = {},
				}
				table.insert(_directs, _arg0)
			end
		end
	end
	function ArcadeRuntime:tick()
		self.serverTick += 1
		local result = {
			broadcasts = {},
			directs = {},
			rematchRequested = false,
		}
		-- Режим C: после full_time через rematchDelayTicks — новый матч с новым сидом.
		if self.mode == "C" and self.state.phase == "full_time" then
			if self.cRematchTicksLeft <= 0 then
				self.cRematchTicksLeft = self.rematchDelayTicksValue
			end
			self.cRematchTicksLeft -= 1
			if self.cRematchTicksLeft <= 0 then
				self:buildMatch(nextMatchSeed(self.botSeed), self.formatId, "C", true)
				result.rematchRequested = true
				self:fireSnapshot(true, result)
				return result
			end
		end
		if self.fullBroadcastPending then
			self.fullBroadcastPending = false
			self:fireSnapshot(true, result)
		end
		self.session:updateGrace()
		local phase = self.session:tickStart()
		if phase == "idle" then
			self:processPendingFull(result)
			return result
		end
		if phase == "started" then
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #self.slots) then
						break
					end
					local s = self.slots[i + 1]
					s.queue:clearPending()
					s.resolver:reset()
					s.lastMoveX = 0
					s.lastMoveZ = 0
				end
			end
		elseif phase == "counting" then
			self:processPendingFull(result)
			if self.serverTick % ARCADE_SNAPSHOT_INTERVAL_TICKS == 0 then
				self:fireSnapshot(false, result)
			end
			return result
		end
		self:stepSimulation()
		if self.mode == "C" and self.state.phase == "full_time" and self.cRematchTicksLeft <= 0 then
			self.cRematchTicksLeft = self.rematchDelayTicksValue
		end
		self:processPendingFull(result)
		if self.state.tick % ARCADE_FULL_SNAPSHOT_INTERVAL_TICKS == 0 then
			self:fireSnapshot(true, result)
		elseif self.state.tick % ARCADE_SNAPSHOT_INTERVAL_TICKS == 0 then
			self:fireSnapshot(false, result)
		end
		return result
	end
	function ArcadeRuntime:currentMode()
		return self.mode
	end
	function ArcadeRuntime:currentFormatId()
		return self.formatId
	end
	function ArcadeRuntime:currentSeed()
		return self.botSeed
	end
	function ArcadeRuntime:getGeometry()
		return self.geometry
	end
	function ArcadeRuntime:getState()
		return self.state
	end
	function ArcadeRuntime:getSession()
		return self.session
	end
	function ArcadeRuntime:getConnectedUsers()
		return arraySlice(self.connectedUsers, 0)
	end
	function ArcadeRuntime:getServerTick()
		return self.serverTick
	end
end
return {
	ArcadeRuntime = ArcadeRuntime,
}
