-- Compiled with roblox-ts v2.3.0
-- core/math/vec3.ts — операции с вектором SI (Y-up). Чистые функции, без аллокаций в горячих путях.
local vec3 = function(x, y, z)
	return {
		x = x,
		y = y,
		z = z,
	}
end
local zero = function()
	return {
		x = 0,
		y = 0,
		z = 0,
	}
end
local add = function(a, b)
	return {
		x = a.x + b.x,
		y = a.y + b.y,
		z = a.z + b.z,
	}
end
local sub = function(a, b)
	return {
		x = a.x - b.x,
		y = a.y - b.y,
		z = a.z - b.z,
	}
end
local scale = function(a, s)
	return {
		x = a.x * s,
		y = a.y * s,
		z = a.z * s,
	}
end
local dot = function(a, b)
	return a.x * b.x + a.y * b.y + a.z * b.z
end
local cross = function(a, b)
	return {
		x = a.y * b.z - a.z * b.y,
		y = a.z * b.x - a.x * b.z,
		z = a.x * b.y - a.y * b.x,
	}
end
local lenSq = function(a)
	return a.x * a.x + a.y * a.y + a.z * a.z
end
local len = function(a)
	return math.sqrt(lenSq(a))
end
local normalize = function(a)
	local l = len(a)
	return if l > 1e-12 then scale(a, 1 / l) else zero()
end
local clampLen = function(a, maxLen)
	local l = len(a)
	return if l > maxLen and l > 1e-12 then scale(a, maxLen / l) else a
end
return {
	vec3 = vec3,
	zero = zero,
	add = add,
	sub = sub,
	scale = scale,
	dot = dot,
	cross = cross,
	lenSq = lenSq,
	len = len,
	normalize = normalize,
	clampLen = clampLen,
}
