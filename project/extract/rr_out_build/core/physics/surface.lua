-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
local objectKeys = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").objectKeys
-- core/physics/surface.ts — отскок от поверхностей, Stick/Slip (Mencke/Cross), качение.
-- Канон: mutangol_mvp_controls_plan.md §3.3; config/surfaces.json.
--* e(v) = clamp(e5*e5Mult*(1 - e_c*max(0, v-5)), e_min, e5*e5Mult). 
local function eSurface(vAbs, surf, eMin, e5Mult)
	local e5 = surf.e5 * e5Mult
	local raw = e5 * (1 - surf.e_c * math.max(0, vAbs - 5))
	local lo = if eMin < e5 then eMin else e5
	return if raw < lo then lo elseif raw > e5 then e5 else raw
end
--* Результат тангенциального отклика на контакт с плоскостью (нормаль n внутрь). 
--[[
	*
	 * Тангенциальный отклик (n — нормаль внутрь, vn = v·n (сближение < 0), vt — |v_t| >= 0,
	 * omegaB — спин вокруг b = n × t̂, backspin > 0; vc = vt - R*omegaB).
	 * STICK (числовой пример канона: 7.0 / 63.6): vt' = 0.6*vt + 0.4*R*omegaB; omegaB' = 0.6*vt/R + 0.4*omegaB.
	 * SLIP (Coulomb): vt' = vt - mu*(1+e)*|vn|*s; omegaB' = omegaB + 3*mu*(1+e)*|vn|*s/(2R), s = sign(vc).
	 * Примечание: пример SLIP «10.9» из канона по этим формулам не воспроизводится (см. тест).
	 
]]
local function resolveSurfaceContact(vn, vt, omegaB, R, m, surf, e)
	local vnAbs = math.abs(vn)
	local jn = m * (1 + e) * vnAbs
	local vc = vt - R * omegaB
	local denom = 2.5 * (1 + e) * vnAbs
	local stickCond = if vnAbs > 1e-9 then surf.mu >= math.abs(vc) / denom else true
	if stickCond then
		local vtAfter = 0.6 * vt + 0.4 * R * omegaB
		local omegaAfter = (0.6 * vt) / R + 0.4 * omegaB
		return {
			vnAfter = e * vnAbs,
			vtAfter = vtAfter,
			omegaBAfter = omegaAfter,
			stick = true,
			jn = jn,
			e = e,
		}
	end
	local s = if vc > 0 then 1 elseif vc < 0 then -1 else 0
	local dv = surf.mu * (1 + e) * vnAbs * s
	local vtAfter = vt - dv
	local omegaAfter = omegaB + (3.0 * dv) / (2 * R)
	return {
		vnAfter = e * vnAbs,
		vtAfter = vtAfter,
		omegaBAfter = omegaAfter,
		stick = false,
		jn = jn,
		e = e,
	}
end
--* Получить поверхность по id; fallback — первая из surfaces.json. 
local function surfaceOf(surfaces, surfaceId)
	local s = surfaces.surfaces[surfaceId]
	if s then
		return s
	end
	local keys = objectKeys(surfaces.surfaces)
	local first = if #keys > 0 then surfaces.surfaces[keys[1]] else nil
	if first then
		return first
	end
	return {
		e5 = 0.6,
		e_c = 0.01,
		mu = 0.5,
		mu_r = 0.08,
		a_roll = 0.8,
	}
end
return {
	eSurface = eSurface,
	resolveSurfaceContact = resolveSurfaceContact,
	surfaceOf = surfaceOf,
}
