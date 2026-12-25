-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- core/physics/gkResolver.ts — вратарь: foot_save (игра ногой по низкому мячу) и sweeper_keeper (выход либеро из штрафной).
-- Чистый детерминированный TS strict, без движков/DOM/Set/Map/RegExp/BigInt/Date.now/math.random.
-- Случайность — только Rng (PCG32, core/math/rng.ts), передаваемый параметром (детерминизм реплеев).
local pcg32Float = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "rng").pcg32Float
-- ───────────────────────────── Пороги (default-значения, явно заданы тикетом) ─────────────────────────────
--* foot_save: мяч низом — высота мяча строго ниже порога, м (default 0.5). 
local FOOT_SAVE_MAX_BALL_Y_M = 0.5
--* foot_save: максимальная дистанция мяч—вратарь, м (default 5). 
local FOOT_SAVE_MAX_DIST_M = 5
--* foot_save: досягаемость ноги вратаря, м (default 0.9). 
local FOOT_REACH_M = 0.9
--* foot_save: вероятность сейва при попадании в досягаемость (default 0.7). 
local FOOT_SAVE_CHANCE = 0.7
--* sweeper_keeper: максимальный выход от ворот по X, м (default 18). 
local SWEEPER_MAX_OUT_DIST_M = 18
--* sweeper_keeper: имя роли-либеро (строка-расширение RoleId; shared/contracts.ts не меняется). 
local SWEEPER_GK_ROLE = "sweeper_gk"
--* Запрос foot_save. 
--* Результат foot_save. 
--[[
	*
	 * foot_save: мяч низом (ballY < 0.5 м) и distM <= 5 м → вратарь пробует сыграть ногой.
	 * Сейв: мяч в пределах досягаемости (distM <= 0.9 м) И бросок rng < chance (0.7).
	 * rng потребляется ТОЛЬКО когда attempted && distM <= reachM (детерминизм).
	 * Если rng не передан — fallback PCG32 seed 0.
	 
]]
local function resolveFootSave(req, rng)
	local maxBallY = if req.maxBallY ~= nil then req.maxBallY else FOOT_SAVE_MAX_BALL_Y_M
	local maxDistM = if req.maxDistM ~= nil then req.maxDistM else FOOT_SAVE_MAX_DIST_M
	local reachM = if req.reachM ~= nil then req.reachM else FOOT_REACH_M
	local chance = if req.chance ~= nil then req.chance else FOOT_SAVE_CHANCE
	local attempted = req.distM >= 0 and req.ballY >= 0 and req.ballY < maxBallY and req.distM <= maxDistM
	if not attempted then
		return {
			attempted = false,
			saved = false,
			reachM = reachM,
			chance = chance,
		}
	end
	if req.distM > reachM then
		return {
			attempted = true,
			saved = false,
			reachM = reachM,
			chance = chance,
		}
	end
	local r = if rng ~= nil then rng else pcg32Float(0)
	local u = r()
	local p = math.min(1, math.max(0, chance))
	return {
		attempted = true,
		saved = u < p,
		reachM = reachM,
		chance = chance,
	}
end
--* Запрос sweeper_keeper. 
local function dist2(ax, az, bx, bz)
	local dx = ax - bx
	local dz = az - bz
	return math.sqrt(dx * dx + dz * dz)
end
--* Расстояние выхода от линии ворот по X (модуль), м. 
local function outDistFromGoal(goalLineX, x)
	return math.abs(x - goalLineX)
end
--[[
	*
	 * sweeper_keeper: выход либеро-вратаря из зоны у своих ворот.
	 * Конвенция: вратарь у своих ворот на goalLineX (например -52.5); «выход» = |x - goalLineX|.
	 * Приоритеты причин:
	 *   1) role !== "sweeper_gk" → not_sweeper (rush=false, цель = текущая позиция вратаря).
	 *   2) Выход до мяча от ворот > maxOutDistM (18) → out_of_range.
	 *   3) Время добегания: t_gk = dist(gk, ball)/gkSpeed, t_att = dist(attacker, ball)/attacker.speed.
	 *      Если не t_gk + marginS < t_att → too_slow.
	 *   4) Иначе rush=true; цель — ball (X, Z), при этом X не дальше maxOutDistM от ворот и не ближе текущей позиции вратаря.
	 
]]
local function shouldSweeperRush(req)
	local maxOutDistM = if req.maxOutDistM ~= nil then req.maxOutDistM else SWEEPER_MAX_OUT_DIST_M
	local marginS = if req.marginS ~= nil then req.marginS else 0
	local stay = function(reason)
		return {
			rush = false,
			targetX = req.gkPos.x,
			targetZ = req.gkPos.z,
			reason = reason,
		}
	end
	if req.role ~= SWEEPER_GK_ROLE then
		return stay("not_sweeper")
	end
	local ballOut = outDistFromGoal(req.goalLineX, req.ballPos.x)
	if ballOut > maxOutDistM then
		return stay("out_of_range")
	end
	local gkSpeed = math.max(1e-6, req.gkSpeed)
	local attSpeed = math.max(1e-6, req.attacker.speed)
	local tGk = dist2(req.gkPos.x, req.gkPos.z, req.ballPos.x, req.ballPos.z) / gkSpeed
	local tAtt = dist2(req.attacker.pos.x, req.attacker.pos.z, req.ballPos.x, req.ballPos.z) / attSpeed
	if not (tGk + marginS < tAtt) then
		return stay("too_slow")
	end
	local dirSign = if req.goalLineX < 0 then 1 else -1
	local maxX = req.goalLineX + dirSign * maxOutDistM
	local targetX = req.ballPos.x
	if dirSign > 0 then
		targetX = math.min(targetX, maxX)
		targetX = math.max(targetX, req.gkPos.x)
	else
		targetX = math.max(targetX, maxX)
		targetX = math.min(targetX, req.gkPos.x)
	end
	return {
		rush = true,
		targetX = targetX,
		targetZ = req.ballPos.z,
		reason = "in_box",
	}
end
return {
	resolveFootSave = resolveFootSave,
	outDistFromGoal = outDistFromGoal,
	shouldSweeperRush = shouldSweeperRush,
	FOOT_SAVE_MAX_BALL_Y_M = FOOT_SAVE_MAX_BALL_Y_M,
	FOOT_SAVE_MAX_DIST_M = FOOT_SAVE_MAX_DIST_M,
	FOOT_REACH_M = FOOT_REACH_M,
	FOOT_SAVE_CHANCE = FOOT_SAVE_CHANCE,
	SWEEPER_MAX_OUT_DIST_M = SWEEPER_MAX_OUT_DIST_M,
	SWEEPER_GK_ROLE = SWEEPER_GK_ROLE,
}
