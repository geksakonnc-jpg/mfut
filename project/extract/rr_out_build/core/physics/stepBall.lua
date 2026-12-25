-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- core/physics/stepBall.ts — шаг мяча (M03): Symplectic Euler kick-first, подшаги, аэродинамика,
-- Магнус, knuckle, анти-туннель (sweep), сон. Канон: mutangol_mvp_controls_plan.md §3.1–3.4.
-- Запрещено: BigInt, Set, Map, RegExp, Date.now, math.random, движки/DOM.
local _vec3 = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "vec3")
local cross = _vec3.cross
local len = _vec3.len
local normalize = _vec3.normalize
local scale = _vec3.scale
local zero = _vec3.zero
local _collision = TS.import(script, game:GetService("ReplicatedStorage"), "core", "physics", "collision")
local resolvePlaneContact = _collision.resolvePlaneContact
local resolveSphereContact = _collision.resolveSphereContact
local sweepSphereVsSphere = _collision.sweepSphereVsSphere
local surfaceOf = TS.import(script, game:GetService("ReplicatedStorage"), "core", "physics", "surface").surfaceOf
--* Интерполяция Cd по таблице Cd_table (линейно; вне диапазона — крайние значения). 
local function cdAt(v, cdTable)
	local n = #cdTable
	if n == 0 then
		return 0.25
	end
	if v <= cdTable[1][1] then
		return cdTable[1][2]
	end
	if v >= cdTable[n][1] then
		return cdTable[n][2]
	end
	do
		local i = 1
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < n) then
				break
			end
			local a = cdTable[i]
			local b = cdTable[i + 1]
			if v <= b[1] then
				local span = b[1] - a[1]
				local k = if span > 0 then (v - a[1]) / span else 0
				return a[2] + (b[2] - a[2]) * k
			end
		end
	end
	return cdTable[n][2]
end
--* Cl(Sp) = min(Cl_max, Cl_c * Sp^Cl_p); Sp = R*|ω|/|v|. 
local function clAt(spinRatio, aero)
	if spinRatio <= 0 then
		return 0
	end
	local raw = aero.Cl_c * math.pow(spinRatio, aero.Cl_p)
	return if raw < aero.Cl_max then raw else aero.Cl_max
end
--[[
	*
	 * Аэродинамические ускорения: drag, Magnus, knuckle.
	 * drag:    a_D = -k_aero * Cd(|v|) * |v| * v
	 * Magnus:  a_L = k_aero * Cl * |v|² * (normalize(ω) × normalize(v)); 0 при |ω| <= 1e-4
	 * Knuckle: |a_K| = force_N/m, направление ⟂ v по фазе 2π·f·t; только при v >= v_min и |ω| < omega_max.
	 
]]
local function aeroAccel(v, omega, ball, aero, tSec, opts)
	local _result = opts
	if _result ~= nil then
		_result = _result.useDrag
	end
	local useDrag = _result ~= false
	local _result_1 = opts
	if _result_1 ~= nil then
		_result_1 = _result_1.useMagnus
	end
	local useMagnus = _result_1 ~= false
	local _result_2 = opts
	if _result_2 ~= nil then
		_result_2 = _result_2.useKnuckle
	end
	local useKnuckle = _result_2 ~= false
	local speed = len(v)
	local out = {
		aDrag = zero(),
		aMagnus = zero(),
		aKnuckle = zero(),
	}
	if speed < 1e-9 then
		return out
	end
	local vHat = scale(v, 1 / speed)
	if useDrag then
		local cd = cdAt(speed, aero.Cd_table)
		local k = -ball.k_aero * cd * speed
		out.aDrag = scale(v, k)
	end
	local wAbs = len(omega)
	if useMagnus and wAbs > 1e-4 then
		local spinRatio = (ball.R * wAbs) / speed
		local cl = clAt(spinRatio, aero)
		local wHat = scale(omega, 1 / wAbs)
		local dir = cross(wHat, vHat)
		out.aMagnus = scale(dir, ball.k_aero * cl * speed * speed)
	end
	local kn = aero.knuckle
	if useKnuckle and kn.enabled and speed >= kn.v_min and wAbs < kn.omega_max then
		-- Направление ⟂ v: базис (e1 ⟂ v, e2 = v̂ × e1).
		local ref = if math.abs(vHat.y) < 0.9 then {
			x = 0,
			y = 1,
			z = 0,
		} else {
			x = 1,
			y = 0,
			z = 0,
		}
		local e1 = normalize(cross(vHat, ref))
		local e2 = normalize(cross(vHat, e1))
		local phase = 2 * math.pi * kn.freq_hz * tSec
		local c = math.cos(phase)
		local s = math.sin(phase)
		local mag = kn.force_N / ball.m
		out.aKnuckle = {
			x = (e1.x * c + e2.x * s) * mag,
			y = (e1.y * c + e2.y * s) * mag,
			z = (e1.z * c + e2.z * s) * mag,
		}
	end
	return out
end
--* Суммарное ускорение (гравитация + аэродинамика). 
local function totalAccel(v, omega, ball, aero, tSec, gravityMul, opts)
	local a = aeroAccel(v, omega, ball, aero, tSec, opts)
	return {
		x = a.aDrag.x + a.aMagnus.x + a.aKnuckle.x,
		y = a.aDrag.y + a.aMagnus.y + a.aKnuckle.y - ball.g * gravityMul,
		z = a.aDrag.z + a.aMagnus.z + a.aKnuckle.z,
	}
end
--* Клонирование состояния мяча. 
local function cloneBall(b)
	return {
		pos = {
			x = b.pos.x,
			y = b.pos.y,
			z = b.pos.z,
		},
		vel = {
			x = b.vel.x,
			y = b.vel.y,
			z = b.vel.z,
		},
		spin = {
			x = b.spin.x,
			y = b.spin.y,
			z = b.spin.z,
		},
		sleeping = b.sleeping,
		sleepTicks = b.sleepTicks,
	}
end
--* Создать состояние мяча. 
local function makeBall(pos, vel, spin)
	return {
		pos = {
			x = pos.x,
			y = pos.y,
			z = pos.z,
		},
		vel = {
			x = vel.x,
			y = vel.y,
			z = vel.z,
		},
		spin = if spin then {
			x = spin.x,
			y = spin.y,
			z = spin.z,
		} else zero(),
		sleeping = false,
		sleepTicks = 0,
	}
end
local function dot0(pos, pl)
	return pos.x * pl.n.x + pos.y * pl.n.y + pos.z * pl.n.z - pl.d
end
--* Грубый префильтр: сфера в пределах радиуса R + r_s от отрезка p0→p1 (AABB). 
local function anySphereNear(p0, p1, sph, R)
	local m = R + sph.r
	local c = sph.center
	local minX = math.min(p0.x, p1.x) - m
	local maxX = math.max(p0.x, p1.x) + m
	local minY = math.min(p0.y, p1.y) - m
	local maxY = math.max(p0.y, p1.y) + m
	local minZ = math.min(p0.z, p1.z) - m
	local maxZ = math.max(p0.z, p1.z) + m
	return c.x >= minX and c.x <= maxX and c.y >= minY and c.y <= maxY and c.z >= minZ and c.z <= maxZ
end
--* Грубый префильтр: отрезок p0→p1 в пределах R по нормали от плоскости. 
local function anyPlaneNear(p0, p1, planes, R)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #planes) then
				break
			end
			local pl = planes[i + 1]
			local g0 = dot0(p0, pl) - R
			local g1 = dot0(p1, pl) - R
			if g0 < R and g1 < R then
				return true
			end
		end
	end
	return false
end
local function ctxFor(p, surfaceId, kind)
	local _object = {
		R = p.R,
		m = p.m,
		I = p.I,
		eMin = p.eMin,
		e5Mult = p.e5Mult,
		bounceThreshold = p.bounceThreshold,
		surface = if surfaceId ~= nil then surfaceOf(p.surfaces, surfaceId) else p.fallback,
		kind = kind,
	}
	for _k, _v in (if surfaceId ~= nil then {
		surfaceId = surfaceId,
	} else {}) do
		_object[_k] = _v
	end
	return _object
end
--[[
	*
	 * Один шаг мяча (60 Гц tick): n подшагов (2, или 3 при |v| > ball_substeps_fast_speed),
	 * Symplectic Euler kick-first, аэродинамика, контакты (плоскости/сферы) и анти-туннель.
	 * Контакт со сферой прерывает подшаги немедленно (anti_tunnel: contact interrupts substeps).
	 
]]
local function stepBall(state, env)
	local cfg = env.cfg
	local ballCfg = cfg.ball
	local R = if env.ballRadius ~= nil then env.ballRadius else ballCfg.R
	local dt = if env.dt > 0 then env.dt else cfg.fixed_dt
	local gravityMul = if env.gravity ~= nil then env.gravity else 1
	local e5Mult = if env.e5Mult ~= nil then env.e5Mult else 1
	local surface = surfaceOf(env.surfaces, env.surfaceId)
	local events = {}
	local ball = cloneBall(state)
	if ball.sleeping then
		return {
			ball = ball,
			events = events,
			interrupted = false,
		}
	end
	local p = {
		R = R,
		m = ballCfg.m,
		I = ballCfg.I,
		eMin = env.surfaces.e_min,
		e5Mult = e5Mult,
		bounceThreshold = cfg.bounce_threshold,
		surfaces = env.surfaces,
		fallback = surface,
	}
	local aopts = {
		useDrag = env.useDrag ~= false,
		useMagnus = env.useMagnus ~= false,
		useKnuckle = env.useKnuckle ~= false,
	}
	local tBase = if env.tSec ~= nil then env.tSec else 0
	local isGround = function(n)
		return n.y > 0.999 and math.abs(n.x) < 1e-6 and math.abs(n.z) < 1e-6
	end
	local speed0 = len(ball.vel)
	local fastSpeed = if cfg.ball_substeps_fast_speed > 0 then cfg.ball_substeps_fast_speed else 20
	local nSub = if speed0 > fastSpeed then cfg.ball_substeps_fast else cfg.ball_substeps
	local dtSub = dt / nSub
	local planes = env.planes or {}
	local spheres = env.spheres or {}
	local interrupted = false
	local groundTouched = false
	do
		local sub = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				sub += 1
			else
				_shouldIncrement = true
			end
			if not (sub < nSub) then
				break
			end
			local tSub = tBase + sub * dtSub
			local p0 = {
				x = ball.pos.x,
				y = ball.pos.y,
				z = ball.pos.z,
			}
			-- 1) Symplectic Euler kick-first: v += a*dt; pos += v*dt.
			local acc = totalAccel(ball.vel, ball.spin, ballCfg, cfg.aero, tSub, gravityMul, aopts)
			ball.vel = {
				x = ball.vel.x + acc.x * dtSub,
				y = ball.vel.y + acc.y * dtSub,
				z = ball.vel.z + acc.z * dtSub,
			}
			-- Затухание спина: dω/dt = -k_omega*ω*(|v|/20).
			local sp = len(ball.vel)
			local decay = 1 - ballCfg.k_omega * (sp / 20) * dtSub
			local dk = if decay > 0 then decay else 0
			ball.spin = {
				x = ball.spin.x * dk,
				y = ball.spin.y * dk,
				z = ball.spin.z * dk,
			}
			-- Потолок скорости (страховка от взрыва): 1.2 * max_speed.
			local vmax = ballCfg.max_speed * 1.2
			if sp > vmax then
				local s = vmax / sp
				ball.vel = {
					x = ball.vel.x * s,
					y = ball.vel.y * s,
					z = ball.vel.z * s,
				}
			end
			ball.pos = {
				x = ball.pos.x + ball.vel.x * dtSub,
				y = ball.pos.y + ball.vel.y * dtSub,
				z = ball.pos.z + ball.vel.z * dtSub,
			}
			local p1 = {
				x = ball.pos.x,
				y = ball.pos.y,
				z = ball.pos.z,
			}
			local stepLen = len({
				x = p1.x - p0.x,
				y = p1.y - p0.y,
				z = p1.z - p0.z,
			})
			local needSweep = stepLen > 0.5 * R
			-- 2) Анти-туннель: sweep мяча ТОЛЬКО против сфер (штанги/крестовины).
			--    Срабатывает только если подшаг > sweep_ratio*R И отрезок пересекает сферу.
			--    Плоскости (земля/борта) sweep-ом НЕ обрабатываются: полный подшаг + обычный контакт
			--    (см. блок 3), иначе укорачивание подшага искажает golden-баллистику.
			if needSweep and #spheres > 0 then
				local bestT = 2
				local bestSphere = -1
				do
					local i = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							i += 1
						else
							_shouldIncrement_1 = true
						end
						if not (i < #spheres) then
							break
						end
						if not anySphereNear(p0, p1, spheres[i + 1], R) then
							continue
						end
						local tHit = sweepSphereVsSphere(p0, p1, spheres[i + 1].center, R + spheres[i + 1].r)
						if tHit >= 0 and tHit < bestT then
							bestT = tHit
							bestSphere = i
						end
					end
				end
				if bestSphere >= 0 then
					local sph = spheres[bestSphere + 1]
					ball.pos = {
						x = p0.x + (p1.x - p0.x) * bestT,
						y = p0.y + (p1.y - p0.y) * bestT,
						z = p0.z + (p1.z - p0.z) * bestT,
					}
					local ctx = ctxFor(p, sph.surfaceId, "sphere")
					-- Точка касания найдена sweep-ом на границе dist == R + r_s; сдвигаем мяч на eps внутрь
					-- (к центру сферы), чтобы resolveSphereContact увидел контакт (dist < minDist).
					do
						local ddx = sph.center.x - ball.pos.x
						local ddy = sph.center.y - ball.pos.y
						local ddz = sph.center.z - ball.pos.z
						local _condition = math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz)
						if not (_condition ~= 0 and _condition == _condition and _condition) then
							_condition = 1
						end
						local dl = _condition
						local k = 1e-7 / dl
						ball.pos = {
							x = ball.pos.x + ddx * k,
							y = ball.pos.y + ddy * k,
							z = ball.pos.z + ddz * k,
						}
					end
					local hit = resolveSphereContact(ball, sph, ctx)
					if hit then
						table.insert(events, hit)
					end
					interrupted = true
					break
				end
			end
			-- 3) Обычные контакты по всем плоскостям (позиционная коррекция + импульс).
			--    Плоскости sweep-ом не режутся: интегрируем полный подшаг (v += a·dt; pos += v·dt),
			--    затем resolvePlaneContact выталкивает мяч на y=R и применяет импульс.
			--    Канон golden-баллистики (R=27.334, H=1.205, tick 59) требует полного тика.
			do
				local i = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						i += 1
					else
						_shouldIncrement_1 = true
					end
					if not (i < #planes) then
						break
					end
					local pl = planes[i + 1]
					if pl.kind == "ground" or isGround(pl.n) then
						groundTouched = true
					end
					local hit = resolvePlaneContact(ball, pl.n, pl.d, ctxFor(p, pl.surfaceId, pl.kind or "ground"))
					if hit then
						table.insert(events, hit)
					end
				end
			end
			-- 4) Сферы (штанги/крестовины) — контакт прерывает подшаги.
			local sphereHit = false
			do
				local i = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						i += 1
					else
						_shouldIncrement_1 = true
					end
					if not (i < #spheres) then
						break
					end
					local sph = spheres[i + 1]
					local hit = resolveSphereContact(ball, sph, ctxFor(p, sph.surfaceId, "sphere"))
					if hit then
						table.insert(events, hit)
						sphereHit = true
					end
				end
			end
			if sphereHit then
				interrupted = true
				break
			end
		end
	end
	-- 5) Накат/покой: трение качения по горизонтали, подтягивание спина к качению, сон.
	if groundTouched then
		local vh = math.sqrt(ball.vel.x * ball.vel.x + ball.vel.z * ball.vel.z)
		local aRR = surface.mu_r * ballCfg.g * dt
		if vh > 1e-9 then
			local k = if vh > aRR then (vh - aRR) / vh else 0
			ball.vel = {
				x = ball.vel.x * k,
				y = ball.vel.y,
				z = ball.vel.z * k,
			}
		end
		-- ω_roll = (n × v_h)/R, n=(0,1,0): n×v = (v.z, 0, -v.x).
		local rollX = ball.vel.z / R
		local rollZ = -ball.vel.x / R
		local kOm = math.max(0, 1 - surface.mu_r * 10 * dt)
		ball.spin = {
			x = ball.spin.x + (rollX - ball.spin.x) * (1 - kOm),
			y = ball.spin.y * kOm,
			z = ball.spin.z + (rollZ - ball.spin.z) * (1 - kOm),
		}
	end
	local speedNow = len(ball.vel)
	if groundTouched and speedNow < cfg.sleep_speed then
		ball.sleepTicks += 1
		if ball.sleepTicks >= cfg.sleep_ticks then
			ball.sleeping = true
			ball.vel = zero()
			ball.spin = zero()
		end
	else
		ball.sleepTicks = 0
	end
	return {
		ball = ball,
		events = events,
		interrupted = interrupted,
	}
end
return {
	cdAt = cdAt,
	clAt = clAt,
	aeroAccel = aeroAccel,
	totalAccel = totalAccel,
	cloneBall = cloneBall,
	makeBall = makeBall,
	stepBall = stepBall,
}
