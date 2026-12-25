-- Compiled with roblox-ts v2.3.0
-- roblox/shared/ArcadeSession.ts — чистая логика сессии Roblox Arcade (D9 + режимы A/C) без Roblox-сервисов.
-- Слоты, grace 30 с, возврат по UserId, idle при 0 людей, первый full новичку.
-- Режим A (1 живой игрок в команде 0, остальные наблюдатели), режим C (все боты, наблюдатели).
-- Кросс-платформенный модуль (Node/Vitest + roblox-ts).
--* Фаза пре-старта/тика: idle (симуляция ждёт), counting, старт в этом тике, running. 
local ArcadeSession
do
	ArcadeSession = setmetatable({}, {
		__tostring = function()
			return "ArcadeSession"
		end,
	})
	ArcadeSession.__index = ArcadeSession
	function ArcadeSession.new(...)
		local self = setmetatable({}, ArcadeSession)
		return self:constructor(...) or self
	end
	function ArcadeSession:constructor(opts)
		self.slots = {}
		self.pendingFullUserIds = {}
		self.waiting = true
		self.started = false
		self.countdownTicks = 0
		self.graceTicksMax = opts.graceTicks
		self.countdownMax = opts.countdownTicks
		self.matchSlots = opts.matchSlots
		self.mode = opts.mode
		self.allBots = opts.allBots == true or opts.mode == "C"
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #opts.slotIds) then
					break
				end
				local _slots = self.slots
				local _arg0 = {
					id = opts.slotIds[i + 1],
					teamId = opts.slotTeams[i + 1],
					userId = 0,
					graceUserId = 0,
					graceTicks = 0,
				}
				table.insert(_slots, _arg0)
			end
		end
		if self.allBots then
			-- Режим C: 0 людей — все слоты боты, матч идёт сразу.
			self.waiting = false
			self.started = true
			self.countdownTicks = 0
		end
	end
	function ArcadeSession:slotCount()
		return #self.slots
	end
	function ArcadeSession:slotAt(index)
		return self.slots[index + 1]
	end
	function ArcadeSession:findSlotBySimId(id)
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
				if self.slots[i + 1].id == id then
					return i
				end
			end
		end
		return nil
	end
	function ArcadeSession:findSlotByUserId(userId)
		if userId <= 0 then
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
				if not (i < #self.slots) then
					break
				end
				local s = self.slots[i + 1]
				if s.userId == userId then
					return i
				end
			end
		end
		return nil
	end
	function ArcadeSession:humanCount()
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
				if not (i < #self.slots) then
					break
				end
				if self.slots[i + 1].userId > 0 then
					n += 1
				end
			end
		end
		return n
	end
	function ArcadeSession:countTeamHumans(teamId)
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
				if not (i < #self.slots) then
					break
				end
				local s = self.slots[i + 1]
				if s.teamId == teamId and s.userId > 0 then
					n += 1
				end
			end
		end
		return n
	end
	function ArcadeSession:findFreeSlotInTeam(teamId)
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
				if s.teamId == teamId and s.userId == 0 and s.graceTicks <= 0 then
					return i
				end
			end
		end
		return -1
	end
	function ArcadeSession:hasGraceSlot()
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
				if self.slots[i + 1].userId == 0 and self.slots[i + 1].graceTicks > 0 then
					return true
				end
			end
		end
		return false
	end
	function ArcadeSession:isHumanSlot(simId)
		local idx = self:findSlotBySimId(simId)
		if idx == nil then
			return false
		end
		local s = self.slots[idx + 1]
		return s.userId > 0 or s.graceTicks > 0
	end
	function ArcadeSession:isSlotInGrace(simId)
		local idx = self:findSlotBySimId(simId)
		if idx == nil then
			return false
		end
		local s = self.slots[idx + 1]
		return s.userId == 0 and s.graceTicks > 0
	end
	function ArcadeSession:isIdle()
		return self.waiting
	end
	function ArcadeSession:addPlayer(userId, preferredTeam)
		if userId <= 0 then
			return nil
		end
		if self:findSlotByUserId(userId) ~= nil then
			return nil
		end
		-- Режим C: все слоты — боты; подключившийся клиент — только наблюдатель.
		if self.allBots then
			self:requestFull(userId)
			return nil
		end
		-- 1) Возврат в свой слот в течение grace (по UserId).
		local slotIndex = -1
		local returnedFromGrace = false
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
				if s.userId == 0 and s.graceUserId == userId and s.graceTicks > 0 then
					slotIndex = i
					returnedFromGrace = true
					break
				end
			end
		end
		if slotIndex < 0 then
			if self.mode == "A" then
				-- Режим A: строго 1 живой игрок в команде 0; остальные — наблюдатели.
				if self:humanCount() > 0 or self:hasGraceSlot() then
					self:requestFull(userId)
					return nil
				end
				slotIndex = self:findFreeSlotInTeam(0)
				if slotIndex < 0 then
					self:requestFull(userId)
					return nil
				end
			else
				-- 2) Автобаланс (или явный preferredTeam): свободный слот в выбранной команде.
				local preferred = -1
				if preferredTeam == 0 or preferredTeam == 1 then
					preferred = preferredTeam
					slotIndex = self:findFreeSlotInTeam(preferred)
					if slotIndex < 0 then
						preferred = 1 - preferred
						slotIndex = self:findFreeSlotInTeam(preferred)
					end
				else
					local c0 = self:countTeamHumans(0)
					local c1 = self:countTeamHumans(1)
					preferred = if c0 <= c1 then 0 else 1
					slotIndex = self:findFreeSlotInTeam(preferred)
					if slotIndex < 0 then
						slotIndex = self:findFreeSlotInTeam(1 - preferred)
					end
				end
			end
		end
		if slotIndex < 0 then
			-- Наблюдатель: в режимах A/C получает первый full; в legacy-режиме — нет (D9).
			if self.mode == "A" then
				self:requestFull(userId)
			end
			return nil
		end
		local slot = self.slots[slotIndex + 1]
		slot.userId = userId
		slot.graceUserId = 0
		slot.graceTicks = 0
		self:requestFull(userId)
		if self.waiting then
			self.waiting = false
			self.countdownTicks = self.countdownMax
		end
		-- Все слоты матча заняты людьми — старт немедленно, без ожидания отсчёта.
		if not self.started and self:humanCount() >= self.matchSlots then
			self.countdownTicks = 0
		end
		return {
			slotIndex = slotIndex,
			slotId = slot.id,
			teamId = slot.teamId,
			returnedFromGrace = returnedFromGrace,
			needsFull = true,
		}
	end
	function ArcadeSession:removePlayer(userId)
		self:removePendingFull(userId)
		local slotIndex = self:findSlotByUserId(userId)
		if slotIndex == nil then
			return nil
		end
		local slot = self.slots[slotIndex + 1]
		slot.userId = 0
		slot.graceUserId = userId
		slot.graceTicks = self.graceTicksMax
		if not self.allBots and self:humanCount() == 0 then
			self.waiting = true
			self.started = false
			self.countdownTicks = 0
		end
		return slotIndex
	end
	function ArcadeSession:updateGrace()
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
				if s.userId == 0 and s.graceTicks > 0 then
					s.graceTicks -= 1
					if s.graceTicks <= 0 then
						s.graceTicks = 0
						s.graceUserId = 0
					end
				end
			end
		end
	end
	function ArcadeSession:requestFull(userId)
		if userId <= 0 then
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
				if not (i < #self.pendingFullUserIds) then
					break
				end
				if self.pendingFullUserIds[i + 1] == userId then
					return nil
				end
			end
		end
		local _pendingFullUserIds = self.pendingFullUserIds
		local _userId = userId
		table.insert(_pendingFullUserIds, _userId)
	end
	function ArcadeSession:removePendingFull(userId)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.pendingFullUserIds) then
					break
				end
				if self.pendingFullUserIds[i + 1] == userId then
					local last = #self.pendingFullUserIds - 1
					self.pendingFullUserIds[i + 1] = self.pendingFullUserIds[last + 1]
					local _exp = self.pendingFullUserIds
					_exp[#_exp] = nil
					return nil
				end
			end
		end
	end
	function ArcadeSession:pendingFullCount()
		return #self.pendingFullUserIds
	end
	function ArcadeSession:takePendingFull()
		local out = self.pendingFullUserIds
		self.pendingFullUserIds = {}
		return out
	end
	function ArcadeSession:tickStart()
		if self.waiting then
			return "idle"
		end
		if not self.started then
			if self.countdownTicks > 0 then
				self.countdownTicks -= 1
			end
			if self.countdownTicks <= 0 then
				self.started = true
				return "started"
			end
			return "counting"
		end
		return "running"
	end
end
return {
	ArcadeSession = ArcadeSession,
}
