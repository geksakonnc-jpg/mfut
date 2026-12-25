-- Compiled with roblox-ts v2.3.0
-- roblox/client/ParticlePool.ts — пул Part-частиц H10.6 (переиспользование вместо создания каждый кадр).
-- Ёмкость/лимит/время жизни/цвет приходят из EffectiveQualityBudget и токенов design_system.json.
-- Только визуал: не влияет на геймплей/симуляцию.
local ParticlePool
do
	ParticlePool = setmetatable({}, {
		__tostring = function()
			return "ParticlePool"
		end,
	})
	ParticlePool.__index = ParticlePool
	function ParticlePool.new(...)
		local self = setmetatable({}, ParticlePool)
		return self:constructor(...) or self
	end
	function ParticlePool:constructor(parent, capacity, lifetimeSec, colorHex, sizeStuds)
		self.slots = {}
		self.activeCount = 0
		self.allocatedCount = 0
		self.parent = parent
		self.capacity = math.max(0, math.floor(capacity))
		self.activeLimit = self.capacity
		self.lifetimeSec = lifetimeSec
		self.sizeStuds = sizeStuds
		self.color = Color3.fromHex(colorHex)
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
				local _exp = self.slots
				table.insert(_exp, {
					part = nil,
					active = false,
					age = 0,
					pos = {
						x = 0,
						y = 0,
						z = 0,
					},
					vel = {
						x = 0,
						y = 0,
						z = 0,
					},
				})
			end
		end
	end
	function ParticlePool:ensurePart(slot)
		local existing = slot.part
		if existing ~= nil then
			return existing
		end
		local p = Instance.new("Part")
		p.Name = "MutangolParticle"
		p.Shape = Enum.PartType.Ball
		p.Anchored = true
		p.CanCollide = false
		p.CastShadow = false
		p.Material = Enum.Material.Neon
		p.Color = self.color
		p.Size = Vector3.new(self.sizeStuds, self.sizeStuds, self.sizeStuds)
		p.Parent = self.parent
		slot.part = p
		self.allocatedCount += 1
		return p
	end
	function ParticlePool:deactivateSlot(slot)
		if not slot.active then
			return nil
		end
		slot.active = false
		slot.age = 0
		self.activeCount -= 1
		local p = slot.part
		if p ~= nil then
			p.Parent = nil
		end
	end
	function ParticlePool:setActiveLimit(limit)
		local clamped = math.floor(limit)
		if clamped < 0 then
			clamped = 0
		end
		if clamped > self.capacity then
			clamped = self.capacity
		end
		self.activeLimit = clamped
		if self.activeCount > self.activeLimit then
			do
				local i = #self.slots - 1
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i -= 1
					else
						_shouldIncrement = true
					end
					if not (i >= 0 and self.activeCount > self.activeLimit) then
						break
					end
					self:deactivateSlot(self.slots[i + 1])
				end
			end
		end
	end
	function ParticlePool:getActiveLimit()
		return self.activeLimit
	end
	function ParticlePool:emit(pos, vel)
		if self.activeCount >= self.activeLimit then
			return false
		end
		local target = nil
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
				if not self.slots[i + 1].active then
					target = self.slots[i + 1]
					break
				end
			end
		end
		if target == nil then
			return false
		end
		local part = self:ensurePart(target)
		target.active = true
		target.age = 0
		target.pos = {
			x = pos.x,
			y = pos.y,
			z = pos.z,
		}
		target.vel = {
			x = vel.x,
			y = vel.y,
			z = vel.z,
		}
		part.CFrame = CFrame.new(target.pos.x, target.pos.y, target.pos.z)
		part.Parent = self.parent
		self.activeCount += 1
		return true
	end
	function ParticlePool:update(dt)
		if not (dt > 0) then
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
				local slot = self.slots[i + 1]
				if not slot.active then
					continue
				end
				slot.age += dt
				if slot.age >= self.lifetimeSec then
					self:deactivateSlot(slot)
					continue
				end
				slot.pos = {
					x = slot.pos.x + slot.vel.x * dt,
					y = slot.pos.y + slot.vel.y * dt,
					z = slot.pos.z + slot.vel.z * dt,
				}
				local part = slot.part
				if part ~= nil then
					part.CFrame = CFrame.new(slot.pos.x, slot.pos.y, slot.pos.z)
				end
			end
		end
	end
	function ParticlePool:clear()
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
				self:deactivateSlot(self.slots[i + 1])
			end
		end
	end
	function ParticlePool:getActiveCount()
		return self.activeCount
	end
	function ParticlePool:getCapacity()
		return self.capacity
	end
	function ParticlePool:getAllocatedCount()
		return self.allocatedCount
	end
end
return {
	ParticlePool = ParticlePool,
}
