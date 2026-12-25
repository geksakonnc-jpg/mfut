-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- core/match/offside.ts — правило офсайда (только 11v11 и rule_set.offside_enabled === true).
-- Чистый TS strict, без движков/DOM/Set/Map/RegExp/BigInt/Date.now/math.random.
-- Канон: для атаки в +X линия офсайда = max(ball.x, secondLastDefenderX, midline);
--   игрок атакующей команды в офсайде, если player.x > line + 0.15 (допуск 15 см, marginOut = player.x - line).
--   Для атаки в -X всё зеркально по X (атакующий «впереди» = меньший X).
local arraySlice = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").arraySlice
--* Допуск офсайда, м (канон: игрок на линии и в пределах +0.15 м не считается офсайдом). 
local OFFSIDE_TOLERANCE_M = 0.15
--* Форматовый outfield_players для 11v11 (FormatConfig.outfield_players = 11 в match.json). 
local OFFSIDE_OUTFIELD_PLAYERS_11 = 11
--* Минимальный срез игрока (PlayerSnap совместим). 
--* Минимальный срез мяча. 
--* Минимальный срез формата (FormatConfig совместим). 
--* Сброс X в «систему атаки»: для атаки в +X — x, для -X — -x (впереди = больше). 
local function attackCoord(x, attackDir)
	return if attackDir > 0 then x else -x
end
--[[
	* Линия офсайда по X (мировые координаты).
	 *  Атака в +X: lineX = max(ball.x, secondLastDefenderX, midline), где secondLastDefenderX — вторая сзади (вторая наибольшая)
	 *  X-координата игроков СОПЕРНИКА (включая GK), считая в направлении атаки; midline = 0.
	 *  Атака в -X: зеркально: lineX = min(ball.x, secondLastDefenderX, midline) в мировых координатах,
	 *  где secondLastDefenderX — вторая наименьшая X соперников (предпоследний по направлению атаки).
	 *  players — все игроки (обоих команд); фильтр по teamId !== attackingTeam.
	 *  format не используется в формуле (кроме midline = 0 для всех форматов); параметр оставлен для API/будущих форматов.
	 
]]
local function offsideLineX(attackingTeam, attackDir, players, ballPos, format)
	local _ = format
	local _1 = nil
	local bx = if ballPos.pos ~= nil then ballPos.pos.x else ballPos.x
	local defenders = {}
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
			if p.teamId ~= attackingTeam then
				local _arg0 = attackCoord(p.pos.x, attackDir)
				table.insert(defenders, _arg0)
			end
		end
	end
	local midline = 0
	local secondLast = nil
	if #defenders >= 2 then
		-- Второе наибольшее значение в системе атаки (предпоследний защитник).
		local first = -math.huge
		local second = -math.huge
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #defenders) then
					break
				end
				local v = defenders[i + 1]
				if v > first then
					second = first
					first = v
				elseif v > second then
					second = v
				end
			end
		end
		secondLast = second
	end
	local ballA = attackCoord(bx, attackDir)
	local lineA = math.max(ballA, midline)
	if secondLast ~= nil then
		lineA = math.max(lineA, secondLast)
	end
	local lineX = if attackDir > 0 then lineA else -lineA
	return {
		lineX = lineX,
		midlineX = midline,
		secondLastDefenderX = if secondLast == nil then nil elseif attackDir > 0 then secondLast else -secondLast,
	}
end
--* Проверка: применять ли офсайд для формата/набора правил (только 11v11 && offside_enabled && format.offside). 
local function isOffsideEnabledFor(format, ruleSet)
	return format.outfield_players == OFFSIDE_OUTFIELD_PLAYERS_11 and format.offside == true and ruleSet.offside_enabled == true
end
--[[
	*
	 * Офсайд игрока атакующей команды в момент передачи.
	 * Условие (атака в +X): marginOut = player.x - lineX; офсайд только если marginOut > OFFSIDE_TOLERANCE_M (0.15 м).
	 * Для атаки в -X: marginOut = lineX - player.x (игрок «впереди» = меньший X, линия = min(...)).
	 * Перед вызовом проверьте isOffsideEnabledFor/offsideCheck.
	 * teammates/opponents здесь не требуются для формулы (оставляем в сигнатуре для совместимости/расширений).
	 
]]
local function isPlayerOffside(player, teammates, opponents, ballPos, attackingTeam, attackDir, format, ruleSet)
	local _ = teammates
	local _1 = nil
	local _2 = opponents
	local _3 = nil
	local _4 = ruleSet
	local _5 = nil
	local all = if #opponents > 0 then arraySlice(opponents) else {}
	local lineInfo = offsideLineX(attackingTeam, attackDir, all, ballPos, format)
	local marginOut = if attackDir > 0 then player.pos.x - lineInfo.lineX else lineInfo.lineX - player.pos.x
	local offside = marginOut > OFFSIDE_TOLERANCE_M
	return {
		offside = offside,
		lineX = lineInfo.lineX,
		marginOut = marginOut,
	}
end
--[[
	*
	 * Обёртка: если формат не 11v11 (outfield_players !== 11) ИЛИ ruleSet.offside_enabled !== true ИЛИ format.offside !== true
	 * → offside = false (правило не применяется), lineX = линия по формуле (для отладки), marginOut = 0.
	 
]]
local function offsideCheck(player, teammates, opponents, ballPos, attackingTeam, attackDir, format, ruleSet)
	local enabled = isOffsideEnabledFor(format, ruleSet)
	local res = isPlayerOffside(player, teammates, opponents, ballPos, attackingTeam, attackDir, format, ruleSet)
	if not enabled then
		return {
			offside = false,
			lineX = res.lineX,
			marginOut = 0,
		}
	end
	return res
end
--[[
	*
	 * Для ИИ: целевая X-точка отката атакующего игрока, чтобы не быть в офсайде.
	 * Если игрок не в офсайде (offside === false) — текущая позиция (x, offside=false).
	 * Если в офсайде — lineX в направлении атаки с допуском: targetX = lineX + attackDir * OFFSIDE_TOLERANCE_M (для +X: lineX + 0.15;
	 * для -X: lineX - 0.15) — не дальше этой точки; если правило отключено (не 11v11/offside_enabled false) — текущая позиция.
	 
]]
local function offsideAiAvoidance(player, teammates, opponents, ballPos, attackingTeam, attackDir, format, ruleSet)
	local res = offsideCheck(player, teammates, opponents, ballPos, attackingTeam, attackDir, format, ruleSet)
	if not res.offside then
		return {
			targetX = player.pos.x,
			lineX = res.lineX,
			offside = false,
		}
	end
	-- Допуск: back to lineX + tolerance (в направлении атаки, т.е. на 0.15 м позади линии — всегда offside=false).
	local safe = res.lineX + attackDir * OFFSIDE_TOLERANCE_M
	-- Не откатывать назад за текущую позицию (если вдруг lineX впереди игрока).
	local targetX = if attackDir > 0 then math.min(player.pos.x, safe) else math.max(player.pos.x, safe)
	return {
		targetX = targetX,
		lineX = res.lineX,
		offside = true,
	}
end
return {
	offsideLineX = offsideLineX,
	isOffsideEnabledFor = isOffsideEnabledFor,
	isPlayerOffside = isPlayerOffside,
	offsideCheck = offsideCheck,
	offsideAiAvoidance = offsideAiAvoidance,
	OFFSIDE_TOLERANCE_M = OFFSIDE_TOLERANCE_M,
	OFFSIDE_OUTFIELD_PLAYERS_11 = OFFSIDE_OUTFIELD_PLAYERS_11,
}
