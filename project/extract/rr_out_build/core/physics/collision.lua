-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- core/physics/collision.ts — контакты мяча с плоскостями (земля/борта/сетка) и сферами (штанги/крестовины).
-- Импульсный решатель §3.4 + anti-tunnel: контакт сферы прерывает подшаг.
local _vec3 = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "vec3")
local cross = _vec3.cross
local dot = _vec3.dot
local len = _vec3.len
local normalize = _vec3.normalize
local scale = _vec3.scale
local _surface = TS.import(script, game:GetService("ReplicatedStorage"), "core", "physics", "surface")
local eSurface = _surface.eSurface
local resolveSurfaceContact = _surface.resolveSurfaceContact
--[[
	*
	 * Плоскость: dot(pos, n) >= d, n — единичная нормаль ВНУТРЬ области.
	 * Мяч касается, если dot(pos, n) - R < d и движется к плоскости (dot(v,n) < 0).
	 * Возвращает true, если был контакт.
	 
]]
local function resolvePlaneContact(ball, n, d, ctx)
	local dist = dot(ball.pos, n) - d
	local vnSigned = dot(ball.vel, n)
	-- Событие контакта фиксируется по касанию на входе (dot(pos,n) - d < R),
	-- до позиционной коррекции — иначе многократная коррекция «съедает» нормаль.
	-- Допуск нужен потому, что после выталкивания dist == R ± ulp.
	local wasContact = dist < ctx.R
	if wasContact then
		-- Выталкивание: pos += n * (R - dist).
		local push = ctx.R - dist
		if push > 0 then
			ball.pos = {
				x = ball.pos.x + n.x * push,
				y = ball.pos.y + n.y * push,
				z = ball.pos.z + n.z * push,
			}
		end
	end
	local speedBefore = len(ball.vel)
	-- Движется от плоскости — только позиционная коррекция (не событие).
	if not wasContact or vnSigned >= 0 then
		return nil
	end
	local vnAbs = -vnSigned
	-- Нормальная скорость до удара (vnSigned < 0 → сближение).
	local eRaw = if vnAbs < ctx.bounceThreshold then 0 else eSurface(vnAbs, ctx.surface, ctx.eMin, ctx.e5Mult)
	-- Тангенциальная скорость: v_t = v - vn*n (вектор); |v_t|.
	local vnVec = scale(n, vnSigned)
	local vtx = ball.vel.x - vnVec.x
	local vty = ball.vel.y - vnVec.y
	local vtz = ball.vel.z - vnVec.z
	local vtLen = math.sqrt(vtx * vtx + vty * vty + vtz * vtz)
	if vtLen < 1e-9 then
		-- Чисто нормальный удар без трения: v' = -e*vn*n.
		ball.vel = scale(n, eRaw * vnAbs)
		local _object = {
			kind = ctx.kind or "ground",
			pos = ball.pos,
			normal = n,
			speedBefore = speedBefore,
			speedAfter = len(ball.vel),
		}
		for _k, _v in (if ctx.surfaceId ~= nil then {
			surfaceId = ctx.surfaceId,
		} else {}) do
			_object[_k] = _v
		end
		return _object
	end
	local tx = vtx / vtLen
	local ty = vty / vtLen
	local tz = vtz / vtLen
	local tHat = {
		x = tx,
		y = ty,
		z = tz,
	}
	-- b = n × t̂; omega_b = dot(omega, b) (backspin > 0).
	local b = cross(n, tHat)
	local omegaB = dot(ball.spin, b)
	local res = resolveSurfaceContact(-vnAbs, vtLen, omegaB, ctx.R, ctx.m, ctx.surface, eRaw)
	-- Сборка v': vn' = res.vnAfter * n + vt' * t̂ (vt' может быть < 0 — отскок назад).
	local vnNew = scale(n, res.vnAfter)
	local vtNew = scale(tHat, res.vtAfter)
	ball.vel = {
		x = vnNew.x + vtNew.x,
		y = vnNew.y + vtNew.y,
		z = vnNew.z + vtNew.z,
	}
	-- Спин: заменить компоненту вдоль b: omega' = omega + (omega_b' - omega_b)*b.
	local dOmegaB = res.omegaBAfter - omegaB
	ball.spin = {
		x = ball.spin.x + b.x * dOmegaB,
		y = ball.spin.y + b.y * dOmegaB,
		z = ball.spin.z + b.z * dOmegaB,
	}
	local _object = {
		kind = ctx.kind or "ground",
		pos = ball.pos,
		normal = n,
		speedBefore = speedBefore,
		speedAfter = len(ball.vel),
	}
	for _k, _v in (if ctx.surfaceId ~= nil then {
		surfaceId = ctx.surfaceId,
	} else {}) do
		_object[_k] = _v
	end
	return _object
end
--[[
	*
	 * Сфера (статика: штанга/перекладина/крестовина): d = pos - c; при |d| < R + r_s —
	 * выталкивание и импульсный решатель §3.4 (M_eff = ∞):
	 *   u = v + ω × r_c, r_c = -R*n;  u_n = u·n;  J_n = -(1+e)*u_n*m (если u_n < 0);
	 *   u_t = u - u_n*n;  K_t = 1/m + R²/I;  J_t = clamp(-|u_t|/K_t, ±mu*J_n) вдоль t̂;
	 *   v += J/m;  ω += (r_c × J)/I.
	 
]]
local function resolveSphereContact(ball, col, ctx)
	local dx = ball.pos.x - col.center.x
	local dy = ball.pos.y - col.center.y
	local dz = ball.pos.z - col.center.z
	local dist = math.sqrt(dx * dx + dy * dy + dz * dz)
	local minDist = ctx.R + col.r
	if dist >= minDist or dist < 1e-12 then
		return nil
	end
	local inv = 1 / dist
	local n = {
		x = dx * inv,
		y = dy * inv,
		z = dz * inv,
	}
	local push = minDist - dist
	ball.pos = {
		x = ball.pos.x + n.x * push,
		y = ball.pos.y + n.y * push,
		z = ball.pos.z + n.z * push,
	}
	local speedBefore = len(ball.vel)
	-- r_c = -R*n (от центра мяча к точке контакта).
	local rc = {
		x = -ctx.R * n.x,
		y = -ctx.R * n.y,
		z = -ctx.R * n.z,
	}
	-- u = v + ω × r_c.
	local wCrossRc = cross(ball.spin, rc)
	local u = {
		x = ball.vel.x + wCrossRc.x,
		y = ball.vel.y + wCrossRc.y,
		z = ball.vel.z + wCrossRc.z,
	}
	local un = dot(u, n)
	if un >= 0 then
		-- Разошлись — только позиционная коррекция (но вернуть событие, чтобы anti-tunnel считал контакт).
		local _object = {
			kind = "sphere",
			pos = ball.pos,
			normal = n,
			speedBefore = speedBefore,
			speedAfter = len(ball.vel),
		}
		for _k, _v in (if ctx.surfaceId ~= nil then {
			surfaceId = ctx.surfaceId,
		} else {}) do
			_object[_k] = _v
		end
		return _object
	end
	local e = eSurface(math.abs(un), ctx.surface, ctx.eMin, ctx.e5Mult)
	local jn = -(1 + e) * un * ctx.m
	-- u_t = u - un*n.
	local ut = {
		x = u.x - un * n.x,
		y = u.y - un * n.y,
		z = u.z - un * n.z,
	}
	local utLen = len(ut)
	local kt = 1 / ctx.m + (ctx.R * ctx.R) / ctx.I
	local jtStick = -utLen / kt
	local jtMax = ctx.surface.mu * jn
	local jtMag = math.min(math.abs(jtStick), jtMax)
	-- J = jn*n + jtMag * (-t̂), t̂ = normalize(u_t).
	local jx = jn * n.x
	local jy = jn * n.y
	local jz = jn * n.z
	if utLen > 1e-9 then
		local th = normalize(ut)
		jx += -th.x * jtMag
		jy += -th.y * jtMag
		jz += -th.z * jtMag
	end
	local J = {
		x = jx,
		y = jy,
		z = jz,
	}
	-- v += J/m; ω += (r_c × J)/I.
	ball.vel = {
		x = ball.vel.x + J.x / ctx.m,
		y = ball.vel.y + J.y / ctx.m,
		z = ball.vel.z + J.z / ctx.m,
	}
	local rcCrossJ = cross(rc, J)
	ball.spin = {
		x = ball.spin.x + rcCrossJ.x / ctx.I,
		y = ball.spin.y + rcCrossJ.y / ctx.I,
		z = ball.spin.z + rcCrossJ.z / ctx.I,
	}
	local _object = {
		kind = "sphere",
		pos = ball.pos,
		normal = n,
		speedBefore = speedBefore,
		speedAfter = len(ball.vel),
	}
	for _k, _v in (if ctx.surfaceId ~= nil then {
		surfaceId = ctx.surfaceId,
	} else {}) do
		_object[_k] = _v
	end
	return _object
end
--[[
	*
	 * Sweep-проверка: летит ли отрезок p0→p1 (центр мяча) внутрь сферы радиуса R + r_s.
	 * Возвращает параметр t ∈ [0,1] первого касания или -1 (нет контакта). Нужна для anti-tunnel
	 * при |v|·dt_sub > 0.5·R.
	 
]]
local function sweepSphereVsSphere(p0, p1, center, radius)
	local d = {
		x = p1.x - p0.x,
		y = p1.y - p0.y,
		z = p1.z - p0.z,
	}
	local f = {
		x = p0.x - center.x,
		y = p0.y - center.y,
		z = p0.z - center.z,
	}
	local a = dot(d, d)
	if a < 1e-18 then
		return if dot(f, f) <= radius * radius then 0 else -1
	end
	local b = 2 * dot(f, d)
	local c = dot(f, f) - radius * radius
	if c <= 0 then
		return 0
	end
	local disc = b * b - 4 * a * c
	if disc < 0 then
		return -1
	end
	local sq = math.sqrt(disc)
	local t1 = (-b - sq) / (2 * a)
	local t2 = (-b + sq) / (2 * a)
	if t1 >= 0 and t1 <= 1 then
		return t1
	end
	if t2 >= 0 and t1 < 0 and t2 <= 1 then
		return t2
	end
	return -1
end
--* Sweep отрезка против плоскости dot(pos,n) >= d+R: возвращает t ∈ [0,1] или -1. 
local function sweepSphereVsPlane(p0, p1, n, d, R)
	local a = dot(p0, n) - (d + R)
	local b = dot(p1, n) - (d + R)
	if a < 0 then
		return 0
	end
	if b >= 0 then
		return -1
	end
	return a / (a - b)
end
return {
	resolvePlaneContact = resolvePlaneContact,
	resolveSphereContact = resolveSphereContact,
	sweepSphereVsSphere = sweepSphereVsSphere,
	sweepSphereVsPlane = sweepSphereVsPlane,
}
