-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- core/physics/contestResolver.ts — борьба за мяч (contested ball 50/50), приоритет мяча (ball_first_priority), игра высокой ногой (high_foot_height).
-- Чистый детерминированный TS strict, без движков/DOM/Set/Map/RegExp/BigInt/Date.now/math.random.
-- Канон (HANDOFF, Волна 4): contested_ball — 2+ игрока разных команд в радиусе < 0.7 м от мяча и ownerId === null.
local isNil = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").isNil
-- ───────────────────────────── Пороги (default-параметры, явно заданы тикетом) ─────────────────────────────
--* Радиус борьбы 50/50, м (contested_ball: < 0.7 м). 
local CONTESTED_RADIUS_M = 0.7
--* Высота игры ногой, м (high_foot_height: контакт ВЫШЕ 1.2 м — фол; ровно 1.2 — не фол). 
local HIGH_FOOT_HEIGHT_M = 1.2
--* Допуск сравнения score/дистанции при определении ничьи. 
local SCORE_EPS = 1e-9
--* Участник борьбы: минимальный срез PlayerSnap + боевые атрибуты. 
--* Срез мяча, достаточный для resolveContest (BallSnap совместим). 
--* Эффективная масса игрока: effectiveMass, иначе mass, иначе 1 (нейтральная). 
local function effectiveMassOf(p)
	local _effectiveMass = p.effectiveMass
	local _condition = type(_effectiveMass) == "number"
	if _condition then
		_condition = math.isfinite(p.effectiveMass)
	end
	if _condition then
		return math.max(0, p.effectiveMass)
	end
	local _mass = p.mass
	local _condition_1 = type(_mass) == "number"
	if _condition_1 then
		_condition_1 = math.isfinite(p.mass)
	end
	if _condition_1 then
		return math.max(0, p.mass)
	end
	return 1
end
--* score = effectiveMass * clamp(strength, 0, 1). 
local function contestScore(p)
	local s = math.min(1, math.max(0, p.strength))
	return effectiveMassOf(p) * s
end
--* Горизонтальная дистанция до мяча (XZ; высота мяча/игрока не влияет на радиус борьбы). 
local function distanceToBallXZ(p, ball)
	local dx = p.pos.x - ball.pos.x
	local dz = p.pos.z - ball.pos.z
	return math.sqrt(dx * dx + dz * dz)
end
--[[
	*
	 * Борьба за мяч (contested ball 50/50).
	 * Условие борьбы: ball.ownerId === null и 2+ игрока РАЗНЫХ команд в радиусе contestedRadius (<= 0.7 м по XZ).
	 * Победитель: max score = effectiveMass * strength.
	 * При равенстве score (в пределах 1e-9): 1) ближе к мячу (меньшая дистанция XZ); 2) при равенстве дистанции — ничья
	 *   (неразличимые участники): ownerId = null, lastTouchTeamId = null (мяч остаётся свободным).
	 * Если борьбы нет (ownerId != null; 0/1 участник; все участники одной команды): возвращается текущее состояние мяча,
	 *   winnerId = ball.ownerId (если мяч уже у кого-то) либо null.
	 * Чисто, без мутаций входа.
	 
]]
local function resolveContest(ball, players, opts)
	local _result = opts
	if _result ~= nil then
		_result = _result.contestedRadius
	end
	local radius = if _result ~= nil then opts.contestedRadius else CONTESTED_RADIUS_M
	local curOwner = ball.ownerId
	local curLastTouch = ball.lastTouchTeamId
	if not isNil(curOwner) then
		return {
			winnerId = curOwner,
			ownerId = curOwner,
			lastTouchTeamId = if not isNil(curLastTouch) then curLastTouch else nil,
			contested = false,
			participants = {},
		}
	end
	local participants = {}
	local inRadius = {}
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #players) then
				break
			end
			local p = players[i + 1]
			if distanceToBallXZ(p, ball) <= radius then
				local _id = p.id
				table.insert(participants, _id)
				table.insert(inRadius, p)
			end
		end
	end
	local hasTeam0 = false
	local hasTeam1 = false
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #inRadius) then
				break
			end
			if inRadius[i + 1].teamId == 0 then
				hasTeam0 = true
			else
				hasTeam1 = true
			end
		end
	end
	local contested = hasTeam0 and hasTeam1
	if not contested then
		return {
			winnerId = nil,
			ownerId = nil,
			lastTouchTeamId = nil,
			contested = false,
			participants = participants,
		}
	end
	local best = inRadius[1]
	local bestScore = contestScore(best)
	local bestDist = distanceToBallXZ(best, ball)
	local tie = false
	do
		local i = 1
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #inRadius) then
				break
			end
			local p = inRadius[i + 1]
			local sc = contestScore(p)
			local d = distanceToBallXZ(p, ball)
			if sc > bestScore + SCORE_EPS then
				best = p
				bestScore = sc
				bestDist = d
				tie = false
			elseif math.abs(sc - bestScore) <= SCORE_EPS then
				-- Равный score: решает близость к мячу.
				if d < bestDist - SCORE_EPS then
					best = p
					bestScore = sc
					bestDist = d
					tie = false
				elseif math.abs(d - bestDist) <= SCORE_EPS then
					-- Равные score и дистанция — ничья.
					tie = true
				end
			end
		end
	end
	if tie then
		return {
			winnerId = nil,
			ownerId = nil,
			lastTouchTeamId = nil,
			contested = true,
			participants = participants,
		}
	end
	return {
		winnerId = best.id,
		ownerId = best.id,
		lastTouchTeamId = best.teamId,
		contested = true,
		participants = participants,
	}
end
--* Игра высокой ногой: контакт строго ВЫШЕ highFootHeight (default 1.2 м). Ровно 1.2 — не фол. 
local function isHighFoot(contactHeight, highFootHeight)
	if highFootHeight == nil then
		highFootHeight = HIGH_FOOT_HEIGHT_M
	end
	return contactHeight > highFootHeight
end
--* Опции resolveTackleFoul. 
--* Вход resolveTackleFoul. 
--[[
	*
	 * Решение о фоле отбора.
	 * Приоритеты:
	 *   1) Высокая нога (highFootContact или контакт выше highFootHeight) — фол всегда (reason "high_foot").
	 *   2) ballFirstPriority (default true) и ballFirstTouched — фола нет (reason "ball_first").
	 *   3) Контакт с игроком без касания мяча первым (contactHeight <= highFootHeight) — фол (reason "foul").
	 *   4) Иначе чисто (reason "clean").
	 
]]
local function resolveTackleFoul(req, opts)
	local merged = opts or req.opts or {}
	local ballFirstPriority = merged.ballFirstPriority ~= false
	local highFootHeight = if merged.highFootHeight ~= nil then merged.highFootHeight else HIGH_FOOT_HEIGHT_M
	local highFoot = req.highFootContact or (req.contactHeight ~= nil and isHighFoot(req.contactHeight, highFootHeight))
	if highFoot then
		return {
			foul = true,
			reason = "high_foot",
		}
	end
	if ballFirstPriority and req.ballFirstTouched then
		return {
			foul = false,
			reason = "ball_first",
		}
	end
	return {
		foul = true,
		reason = "foul",
	}
end
return {
	effectiveMassOf = effectiveMassOf,
	contestScore = contestScore,
	distanceToBallXZ = distanceToBallXZ,
	resolveContest = resolveContest,
	isHighFoot = isHighFoot,
	resolveTackleFoul = resolveTackleFoul,
	CONTESTED_RADIUS_M = CONTESTED_RADIUS_M,
	HIGH_FOOT_HEIGHT_M = HIGH_FOOT_HEIGHT_M,
}
