-- Compiled with roblox-ts v2.3.0
-- roblox/shared/RenderGate.ts — чистый клиентский gate рендера (D13) без Roblox-сервисов.
-- До первого full снапшоты не применяются, рендер/интерполяция заблокированы;
-- сразу после первого full gate разблокирован. Кросс-платформенный модуль (Node/Vitest + roblox-ts).
local ClientRenderGate
do
	ClientRenderGate = setmetatable({}, {
		__tostring = function()
			return "ClientRenderGate"
		end,
	})
	ClientRenderGate.__index = ClientRenderGate
	function ClientRenderGate.new(...)
		local self = setmetatable({}, ClientRenderGate)
		return self:constructor(...) or self
	end
	function ClientRenderGate:constructor()
		self.unlocked = false
	end
	function ClientRenderGate:hasFullSnapshot()
		return self.unlocked
	end
	function ClientRenderGate:isRenderAllowed()
		return self.unlocked
	end
	function ClientRenderGate:acceptSnapshot(full)
		if not self.unlocked then
			if not full then
				return {
					apply = false,
					firstFull = false,
				}
			end
			self.unlocked = true
			return {
				apply = true,
				firstFull = true,
			}
		end
		return {
			apply = true,
			firstFull = false,
		}
	end
end
return {
	ClientRenderGate = ClientRenderGate,
}
