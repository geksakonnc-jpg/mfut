-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
local imul32 = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").imul32
-- core/math/rng.ts — детерминированные PRNG для ядра (Luau-совместимо: unsigned-арифметика, без BigInt).
--
-- PCG32 (XSH-RR 64/32, эталон pcg-random.org 0.9.x, pcg32-demo.c):
--   state  — 64-бит как пара u32 (hi, lo); inc = 0x14057b7ef767814f; mult = 0x5851f42d4c957f2d;
--   step(): state = state * mult + inc (mod 2^64);
--   next(): step(); xorshifted = (u32)(((state >> 18) ^ state) >> 27); rot = (u32)(state >> 59);
--           output = rotr32(xorshifted, rot);
--   init: state = 0; step(); state += seed; step().
-- Умножение 64×64 через 4×u16-разложение в double (точность < 2^53).
local PCG32_DEFAULT_INC_LO = 0xf767814f
local PCG32_DEFAULT_INC_HI = 0x14057b7e
local PCG32_MULT_LO = 0x4c957f2d
local PCG32_MULT_HI = 0x5851f42d
local TWO_POW_32 = 4294967296
local INV_TWO_POW_32 = 1 / 4294967296
--* Умножение 64-бит (hi,lo) на 64-бит (mHi,mLo) mod 2^64 через 4×u16. 
local function mul64(lo, hi, mLo, mHi)
	local a0 = bit32.band(lo, 0xffff)
	local a1 = bit32.band((bit32.rshift(lo, 16)), 0xffff)
	local a2 = bit32.band(hi, 0xffff)
	local a3 = bit32.band((bit32.rshift(hi, 16)), 0xffff)
	local b0 = bit32.band(mLo, 0xffff)
	local b1 = bit32.band((bit32.rshift(mLo, 16)), 0xffff)
	local b2 = bit32.band(mHi, 0xffff)
	local b3 = bit32.band((bit32.rshift(mHi, 16)), 0xffff)
	-- pK — суммы 16-битных произведений (double, до ~4·2^32 < 2^53); переносы — только >>> (double-совместимо, без &/|).
	local p0 = a0 * b0
	local p1 = a0 * b1 + a1 * b0
	local p2 = a0 * b2 + a1 * b1 + a2 * b0
	local p3 = a0 * b3 + a1 * b2 + a2 * b1 + a3 * b0
	local c0 = bit32.band((bit32.rshift(p0, 0)), 0xffff)
	local s1 = p1 + (bit32.rshift(p0, 16))
	local c1 = bit32.band((bit32.rshift(s1, 0)), 0xffff)
	local s2 = p2 + (bit32.rshift(s1, 16))
	local c2 = bit32.band((bit32.rshift(s2, 0)), 0xffff)
	local s3 = p3 + (bit32.rshift(s2, 16))
	local c3 = bit32.band((bit32.rshift(s3, 0)), 0xffff)
	-- Сборка без `|` (знаковый int32): c*65536 + c_lo < 2^32, double точен.
	return { c1 * 65536 + c0, c3 * 65536 + c2 }
end
--* state = state * mult + inc (mod 2^64). 
local function step64(lo, hi, incLo, incHi)
	local p = mul64(lo, hi, PCG32_MULT_LO, PCG32_MULT_HI)
	-- ВАЖНО: `>>> 0` = ToUint32 корректен для double (<2^53); `% 2^32` на double ломается при >2^32.
	local sLo = (bit32.rshift(p[1], 0)) + (bit32.rshift(incLo, 0))
	local carry = if sLo >= TWO_POW_32 then 1 else 0
	local lo2 = bit32.rshift(sLo, 0)
	local hi2 = bit32.rshift(((bit32.rshift(p[2], 0)) + (bit32.rshift(incHi, 0)) + carry), 0)
	return { lo2, hi2 }
end
--* PCG32 с явным состоянием (нужен для реплеев: snapshot/restore). 
local Pcg32State
do
	Pcg32State = setmetatable({}, {
		__tostring = function()
			return "Pcg32State"
		end,
	})
	Pcg32State.__index = Pcg32State
	function Pcg32State.new(...)
		local self = setmetatable({}, Pcg32State)
		return self:constructor(...) or self
	end
	function Pcg32State:constructor(seed, incHi, incLo)
		if incHi == nil then
			incHi = PCG32_DEFAULT_INC_HI
		end
		if incLo == nil then
			incLo = PCG32_DEFAULT_INC_LO
		end
		self.hi = 0
		self.lo = 0
		self.incHi = bit32.rshift(incHi, 0)
		self.incLo = bit32.rshift(incLo, 0)
		local s1 = step64(0, 0, self.incLo, self.incHi)
		local seedLo = bit32.rshift(seed, 0)
		local seedHi = if seed >= TWO_POW_32 then bit32.rshift(math.floor(seed / TWO_POW_32), 0) else 0
		local sLo = (bit32.rshift(s1[1], 0)) + seedLo
		local carry = if sLo >= TWO_POW_32 then 1 else 0
		local midLo = bit32.rshift(sLo, 0)
		local midHi = bit32.rshift(((bit32.rshift(s1[2], 0)) + seedHi + carry), 0)
		local s2 = step64(midLo, midHi, self.incLo, self.incHi)
		self.lo = s2[1]
		self.hi = s2[2]
	end
	function Pcg32State:nextU32()
		local s = step64(self.lo, self.hi, self.incLo, self.incHi)
		self.lo = s[1]
		self.hi = s[2]
		-- state = hi·2^32 + lo; xorshifted = (u32)(((state>>18) ^ state) >> 27); rot = state>>59.
		-- Прямое вычисление xorshifted = (u32)(state >> 27) ^ (u32)(state >> 45):
		--   state >> 27: низ 32 бит = (hi * 32) + (lo >>> 27) mod 2^32
		--   state >> 45: низ 32 бит = hi >>> 13  (lo >> 45 = 0)
		local hi = self.hi
		local lo = self.lo
		local s27 = bit32.rshift((hi * 32 + (bit32.rshift(lo, 27))), 0)
		local s45 = bit32.rshift((bit32.rshift(hi, 13)), 0)
		local xs = bit32.rshift((bit32.bxor(s27, s45)), 0)
		-- rot = state >> 59 = (hi >>> 27) & 31.
		local rot = bit32.band((bit32.rshift(hi, 27)), 31)
		return bit32.rshift((bit32.bor((bit32.rshift(xs, rot)), (bit32.lshift(xs, (bit32.band((32 - rot), 31)))))), 0)
	end
	function Pcg32State:nextFloat()
		return self:nextU32() * INV_TWO_POW_32
	end
	function Pcg32State:snapshot()
		return {
			hi = self.hi,
			lo = self.lo,
			incHi = self.incHi,
			incLo = self.incLo,
		}
	end
	function Pcg32State:restore(s)
		self.hi = bit32.rshift(s.hi, 0)
		self.lo = bit32.rshift(s.lo, 0)
		self.incHi = bit32.rshift(s.incHi, 0)
		self.incLo = bit32.rshift(s.incLo, 0)
	end
end
local Pcg32Rng
do
	Pcg32Rng = setmetatable({}, {
		__tostring = function()
			return "Pcg32Rng"
		end,
	})
	Pcg32Rng.__index = Pcg32Rng
	function Pcg32Rng.new(...)
		local self = setmetatable({}, Pcg32Rng)
		return self:constructor(...) or self
	end
	function Pcg32Rng:constructor(seed)
		self.state = Pcg32State.new(seed)
	end
	function Pcg32Rng:nextU32()
		return self.state:nextU32()
	end
	function Pcg32Rng:nextFloat()
		return self.state:nextFloat()
	end
	function Pcg32Rng:float()
		return function()
			return self.state:nextFloat()
		end
	end
end
local function pcg32(seed)
	local s = Pcg32State.new(seed)
	return function()
		return s:nextU32()
	end
end
local function pcg32Float(seed)
	local s = Pcg32State.new(seed)
	return function()
		return s:nextFloat()
	end
end
--* Mulberry32 (bryc): детерминированный float [0,1). 
local function mulberry32(seed)
	local a = bit32.rshift(seed, 0)
	return function()
		a = bit32.rshift((a + 0x6d2b79f5), 0)
		local t = imul32(bit32.bxor(a, (bit32.rshift(a, 15))), bit32.bor(a, 1))
		t = bit32.bxor((t + imul32(bit32.bxor(t, (bit32.rshift(t, 7))), bit32.bor(61, t))), t)
		return (bit32.rshift((bit32.bxor(t, (bit32.rshift(t, 14)))), 0)) * INV_TWO_POW_32
	end
end
return {
	pcg32 = pcg32,
	pcg32Float = pcg32Float,
	mulberry32 = mulberry32,
	PCG32_DEFAULT_INC_LO = PCG32_DEFAULT_INC_LO,
	PCG32_DEFAULT_INC_HI = PCG32_DEFAULT_INC_HI,
	PCG32_MULT_LO = PCG32_MULT_LO,
	PCG32_MULT_HI = PCG32_MULT_HI,
	Pcg32State = Pcg32State,
	Pcg32Rng = Pcg32Rng,
}
