-- Compiled with roblox-ts v2.3.0
-- core/match/geometry.ts — M09-инвентарь (RULES_AUDIT §2): позиции угловых флажков.
-- Физика не нужна (маркеры); визуал-ассет — Roblox-клиент по этим координатам.
--[[
	* Позиции угловых флажков: 4 угла поля (±half_x, ±half_z); поле corner_flags=false → пусто.
	 *  Опциональные флажки средней линии (≥1 м за боковой) — не входят (IFAB: опция). 
]]
local function cornerFlagPositions(field)
	if field.corner_flags ~= true then
		return {}
	end
	return { {
		x = field.half_x,
		z = field.half_z,
	}, {
		x = field.half_x,
		z = -field.half_z,
	}, {
		x = -field.half_x,
		z = field.half_z,
	}, {
		x = -field.half_x,
		z = -field.half_z,
	} }
end
return {
	cornerFlagPositions = cornerFlagPositions,
}
