-- Compiled with roblox-ts v2.3.0
-- core/math/mathx.ts — чистые скалярные хелперы (без движков/DOM). Детерминированы.
--* Ограничение x в [a, b] (без NaN-защиты: NaN пробрасывается намеренно, чтобы ловить ошибки). 
local function clamp(x, a, b)
	return if x < a then a elseif x > b then b else x
end
--* clamp01(x) = clamp(x, 0, 1). 
local function clamp01(x)
	return if x < 0 then 0 elseif x > 1 then 1 else x
end
--* Линейная интерполяция a + (b - a) * t (t не клампится). 
local function lerp(a, b, t)
	return a + (b - a) * t
end
--* Градусы → радианы. 
local function degToRad(deg)
	return (deg * math.pi) / 180
end
--* Радианы → градусы. 
local function radToDeg(rad)
	return (rad * 180) / math.pi
end
--* Знак числа: -1, 0 или +1. 
local function sign(x)
	return if x > 0 then 1 elseif x < 0 then -1 else 0
end
--* Знак, где 0 трактуется как +1 (удобно для направлений/осей). 
local function sign01(x)
	return if x < 0 then -1 else 1
end
--* Плавная ступень Эрмита: t0=0, t1=1, производная 0 на концах; t клампится в [0, 1]. 
local function smoothstep(edge0, edge1, x)
	if edge0 == edge1 then
		return if x < edge0 then 0 else 1
	end
	local t = clamp01((x - edge0) / (edge1 - edge0))
	return t * t * (3 - 2 * t)
end
--* Сравнение с допуском: |a - b| <= eps. 
local function approx(a, b, eps)
	return math.abs(a - b) <= eps
end
return {
	clamp = clamp,
	clamp01 = clamp01,
	lerp = lerp,
	degToRad = degToRad,
	radToDeg = radToDeg,
	sign = sign,
	sign01 = sign01,
	smoothstep = smoothstep,
	approx = approx,
}
