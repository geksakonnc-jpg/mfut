-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- core/ai/goalkeeper.ts — простой ИИ вратаря: hold_line / foot_save / sweeper_rush / dive.
-- Интегрирует core/physics/gkResolver.ts (foot_save + sweeper_keeper). Чистый TS strict, без движков/DOM.
-- Числа — из match.json.ai (gk_bisector_step_out, gk_bisector_k, gk_forecast_horizon_s, gk_rush_margin_s) и gkResolver (пороги).
local _gkResolver = TS.import(script, game:GetService("ReplicatedStorage"), "core", "physics", "gkResolver")
local FOOT_SAVE_MAX_BALL_Y_M = _gkResolver.FOOT_SAVE_MAX_BALL_Y_M
local FOOT_SAVE_MAX_DIST_M = _gkResolver.FOOT_SAVE_MAX_DIST_M
local SWEEPER_GK_ROLE = _gkResolver.SWEEPER_GK_ROLE
local outDistFromGoal = _gkResolver.outDistFromGoal
local resolveFootSave = _gkResolver.resolveFootSave
local shouldSweeperRush = _gkResolver.shouldSweeperRush
--* Срез match.json.ai, нужный вратарю (числа из конфига). 
--* Запрос решения вратаря. 
--* Дефолты match.json.ai (если ai не переданы). 
local GK_AI_DEFAULTS = {
	gk_bisector_step_out = { 1.4, 2.4 },
	gk_bisector_k = 0.035,
	gk_forecast_horizon_s = 1.5,
	gk_rush_margin_s = 0.15,
	goalHalfWidth = 3.66,
}
--* Радиус угрозы от ворот (м): дальше — бисектриса без реакции на прогноз. 
local GK_THREAT_RANGE_M = 20
--* Доп. радиус для dive от step_out[1] (м): мяч в пределах этой зоны от вратаря при верховом ударе. 
local GK_DIVE_EXTRA_RANGE_M = 6
--* AI-08 (§13.2): контроль штрафной при навесах — зеркало player.json gk (cross_claim_height/radius). 
local GK_CROSS_CLAIM_HEIGHT_M = 2.15
local GK_CROSS_CLAIM_RADIUS_M = 1.5
--* AI-08 (§13.2): зона удержания sweeper-keeper —20–30 м от ворот («полно»,11v11). 
local GK_SWEEPER_HOLD_MIN_M = 20
local GK_SWEEPER_HOLD_MAX_M = 30
local function distXZ(ax, az, bx, bz)
	local dx = ax - bx
	local dz = az - bz
	return math.sqrt(dx * dx + dz * dz)
end
--[[
	*
	 * Решение ИИ вратаря (порядок приоритетов):
	 *   1) foot_save: мяч низом (y < 0.5) и в 5 м → resolveFootSave; если attempted && saved → "foot_save" (точка = мяч).
	 *   2) sweeper_rush: role === "sweeper_gk" и shouldSweeperRush (зона 18 м от ворот, t_gk + gk_rush_margin_s < t_att) → "sweeper_rush".
	 *   3) dive: верховой/дальний удар в створ: прогноз мяча на gk_forecast_horizon_s (ball + vel*t), |forecast.z| <= goalHalfWidth,
	 *      мяч летит к нашим воротам (vel.x * dirSign < 0), мяч в зоне угрозы <= 20 м от ворот и не дальше step_out[1] + 6 м от вратаря → "dive" (цель по Z — прогноз).
	 *   4) hold_line: выход от ворот на step_out (середина gk_bisector_step_out) и смещение по Z к биссектрисе мяч—центр ворот (вес gk_bisector_k).
	 
]]
local function decideGkAction(req, rng)
	local ai = req.ai or {}
	local stepOut = ai.gk_bisector_step_out or GK_AI_DEFAULTS.gk_bisector_step_out
	local bisK = if ai.gk_bisector_k ~= nil then ai.gk_bisector_k else GK_AI_DEFAULTS.gk_bisector_k
	local horizon = if ai.gk_forecast_horizon_s ~= nil then ai.gk_forecast_horizon_s else GK_AI_DEFAULTS.gk_forecast_horizon_s
	local rushMargin = if ai.gk_rush_margin_s ~= nil then ai.gk_rush_margin_s else GK_AI_DEFAULTS.gk_rush_margin_s
	local centerZ = if req.goalCenterZ ~= nil then req.goalCenterZ else 0
	local halfW = if req.goalHalfWidth ~= nil then req.goalHalfWidth else GK_AI_DEFAULTS.goalHalfWidth
	local dirSign = if req.goalLineX < 0 then 1 else -1
	local ballDist = distXZ(req.gkPos.x, req.gkPos.z, req.ball.pos.x, req.ball.pos.z)
	local ballY = req.ball.pos.y
	-- AI-08 (§13): sweeper-keeper активен либо ролью (AI-05), либо gkBuildUp стиля (§1.3).
	local sweeperActive = req.role == SWEEPER_GK_ROLE or req.buildUp == "sweeper"
	local boxDepth = if req.boxDepthM ~= nil then req.boxDepthM else 12
	-- 1) foot_save: низовой мяч в пределах 5 м.
	if ballDist <= FOOT_SAVE_MAX_DIST_M and ballY < FOOT_SAVE_MAX_BALL_Y_M then
		local fs = resolveFootSave({
			distM = ballDist,
			ballY = ballY,
		}, rng)
		if fs.attempted and fs.saved then
			return {
				action = "foot_save",
				targetX = req.ball.pos.x,
				targetZ = req.ball.pos.z,
				saved = true,
			}
		end
	end
	-- 2) sweeper_keeper: выход либеро. AI-08 (§13.2): стиль-сweeper (gkBuildUp) перехватывает
	-- только забросы ЗА линией обороны; роль sweeper_gk (AI-05) — прежняя широкая зона18 м (M08).
	if sweeperActive then
		local styleOnly = req.role ~= SWEEPER_GK_ROLE
		if not styleOnly or req.ballBehindLine == true then
			local sw = shouldSweeperRush({
				role = SWEEPER_GK_ROLE,
				gkPos = req.gkPos,
				goalLineX = req.goalLineX,
				ballPos = {
					x = req.ball.pos.x,
					z = req.ball.pos.z,
				},
				attacker = req.attacker,
				gkSpeed = req.gkSpeed,
				marginS = rushMargin,
			})
			if sw.rush then
				return {
					action = "sweeper_rush",
					targetX = sw.targetX,
					targetZ = sw.targetZ,
					reason = sw.reason,
				}
			end
		end
	end
	-- 3) dive: верховой/дальний удар летит в створ — прогноз на horizon.
	local fz = req.ball.pos.z + req.ball.vel.z * horizon
	local towardGoal = req.ball.vel.x * dirSign < 0
	local forecastInGoal = math.abs(fz - centerZ) <= halfW
	local ballNearGoal = outDistFromGoal(req.goalLineX, req.ball.pos.x) <= GK_THREAT_RANGE_M
	if forecastInGoal and towardGoal and ballNearGoal and ballY >= FOOT_SAVE_MAX_BALL_Y_M and ballDist <= stepOut[2] + GK_DIVE_EXTRA_RANGE_M then
		return {
			action = "dive",
			targetX = req.gkPos.x,
			targetZ = fz,
		}
	end
	-- 3b) AI-08 (§13.2): контроль штрафной при навесах — воздушный мяч в штрафной, достижимый
	-- за horizon и не выше cross_claim_height (2.15 м); приоритет ниже dive (удар в створ — сейв).
	local fcx = req.ball.pos.x + req.ball.vel.x * horizon
	local fcy = req.ball.pos.y + req.ball.vel.y * horizon
	local inBox = outDistFromGoal(req.goalLineX, req.ball.pos.x) <= boxDepth
	local claimReach = req.gkSpeed * horizon + GK_CROSS_CLAIM_RADIUS_M
	if ballY >= 1.0 and inBox and fcy <= GK_CROSS_CLAIM_HEIGHT_M and distXZ(req.gkPos.x, req.gkPos.z, fcx, fz) <= claimReach then
		return {
			action = "cross_claim",
			targetX = fcx,
			targetZ = fz,
		}
	end
	-- 3c) AI-08 (§13.2/§13.3): sweeper-keeper держится20–30 м от ворот при далёком мяче.
	-- «Полно» (удержание) — только11v11; в3v3/5v5 — упрощённый режим (без удержания, только rush).
	local ballOut = outDistFromGoal(req.goalLineX, req.ball.pos.x)
	if sweeperActive and req.formatId == "11v11" and ballOut > GK_THREAT_RANGE_M then
		local holdOut = math.min(GK_SWEEPER_HOLD_MAX_M, math.max(GK_SWEEPER_HOLD_MIN_M, ballOut * 0.7))
		local dzH = req.ball.pos.z - centerZ
		local dGoalH = math.max(1e-6, distXZ(req.ball.pos.x, req.ball.pos.z, req.goalLineX, centerZ))
		local wH = math.min(1, (bisK * dGoalH) / (1 + bisK * dGoalH))
		return {
			action = "sweeper_hold",
			targetX = req.goalLineX + dirSign * holdOut,
			targetZ = centerZ + dzH * wH,
		}
	end
	-- 4) hold_line: выход от ворот на step_out (середина диапазона) + смещение по Z к биссектрисе.
	local stepOutM = stepOut[1] + (stepOut[2] - stepOut[1]) * 0.5
	local targetX = req.goalLineX + dirSign * stepOutM
	local dz = req.ball.pos.z - centerZ
	local dGoal = math.max(1e-6, distXZ(req.ball.pos.x, req.ball.pos.z, req.goalLineX, centerZ))
	local w = math.min(1, (bisK * dGoal) / (1 + bisK * dGoal))
	local targetZ = centerZ + dz * w
	return {
		action = "hold_line",
		targetX = targetX,
		targetZ = targetZ,
	}
end
return {
	decideGkAction = decideGkAction,
	GK_AI_DEFAULTS = GK_AI_DEFAULTS,
	GK_THREAT_RANGE_M = GK_THREAT_RANGE_M,
	GK_DIVE_EXTRA_RANGE_M = GK_DIVE_EXTRA_RANGE_M,
	GK_CROSS_CLAIM_HEIGHT_M = GK_CROSS_CLAIM_HEIGHT_M,
	GK_CROSS_CLAIM_RADIUS_M = GK_CROSS_CLAIM_RADIUS_M,
	GK_SWEEPER_HOLD_MIN_M = GK_SWEEPER_HOLD_MIN_M,
	GK_SWEEPER_HOLD_MAX_M = GK_SWEEPER_HOLD_MAX_M,
}
