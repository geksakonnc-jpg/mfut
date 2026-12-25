-- Compiled with roblox-ts v2.3.0
-- roblox/client/SceneCulling.ts — чистый view-frustum culling + дистанционный LOD (H10.6).
-- Пороги дальности/LOD приходят из EffectiveQualityBudget (токены), не хардкодятся.
-- Кросс-платформенный модуль (Node/Vitest + roblox-ts): без Roblox-сервисов и типов движка.
local function subVec(a, b)
	return {
		x = a.x - b.x,
		y = a.y - b.y,
		z = a.z - b.z,
	}
end
local function dotVec(a, b)
	return a.x * b.x + a.y * b.y + a.z * b.z
end
local function lenVec(a)
	return math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z)
end
local function crossVec(a, b)
	return {
		x = a.y * b.z - a.z * b.y,
		y = a.z * b.x - a.x * b.z,
		z = a.x * b.y - a.y * b.x,
	}
end
local function normalizeVec(v)
	local l = lenVec(v)
	if l <= 0 then
		return {
			x = 0,
			y = 0,
			z = 0,
		}
	end
	return {
		x = v.x / l,
		y = v.y / l,
		z = v.z / l,
	}
end
--* Камера из позиции/точки взгляда (для чистых тестов и fallback). 
local function buildViewCamera(pos, lookAt, fovDeg, aspect)
	local forward = normalizeVec(subVec(lookAt, pos))
	local right = normalizeVec(crossVec(forward, {
		x = 0,
		y = 1,
		z = 0,
	}))
	if lenVec(right) <= 0 then
		right = normalizeVec(crossVec(forward, {
			x = 1,
			y = 0,
			z = 0,
		}))
	end
	local up = normalizeVec(crossVec(right, forward))
	return {
		pos = pos,
		forward = forward,
		right = right,
		up = up,
		fovDeg = fovDeg,
		aspect = aspect,
	}
end
--* Камера из базиса Roblox CFrame (LookVector/RightVector/UpVector). 
local function makeViewCamera(pos, forward, right, up, fovDeg, aspect)
	return {
		pos = pos,
		forward = normalizeVec(forward),
		right = normalizeVec(right),
		up = normalizeVec(up),
		fovDeg = fovDeg,
		aspect = aspect,
	}
end
local function isPointInFrustum(point, camera, radiusM)
	if radiusM == nil then
		radiusM = 0
	end
	local delta = subVec(point, camera.pos)
	local depth = dotVec(delta, camera.forward)
	if depth < 0 then
		return false
	end
	local tanHalf = math.tan(math.rad(camera.fovDeg) * 0.5)
	if not (tanHalf > 0) then
		return false
	end
	local halfH = depth * tanHalf + radiusM
	local halfW = halfH * camera.aspect
	local x = math.abs(dotVec(delta, camera.right))
	local y = math.abs(dotVec(delta, camera.up))
	return x <= halfW and y <= halfH
end
--[[
	*
	 * Решение по объекту сцены: дистанция ≤ drawDistanceM, точка в пирамиде видимости,
	 * LOD "far" при дистанции ≥ lodDistanceM.
	 
]]
local function evaluateCull(point, camera, drawDistanceM, lodDistanceM, radiusM)
	if radiusM == nil then
		radiusM = 0
	end
	local delta = subVec(point, camera.pos)
	local distanceM = lenVec(delta)
	local inRange = distanceM <= drawDistanceM
	local inFrustum = if inRange then isPointInFrustum(point, camera, radiusM) else false
	local lod = if distanceM >= lodDistanceM then "far" else "near"
	return {
		distanceM = distanceM,
		inFrustum = inFrustum,
		visible = inRange and inFrustum,
		lod = lod,
	}
end
return {
	subVec = subVec,
	dotVec = dotVec,
	lenVec = lenVec,
	crossVec = crossVec,
	normalizeVec = normalizeVec,
	buildViewCamera = buildViewCamera,
	makeViewCamera = makeViewCamera,
	isPointInFrustum = isPointInFrustum,
	evaluateCull = evaluateCull,
}
