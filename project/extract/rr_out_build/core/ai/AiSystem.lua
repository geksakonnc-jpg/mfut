-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- core/ai/AiSystem.ts — M08 (AI-03): ИИ ботов (botTick) вынесен из MatchSim.ts.
-- Решения: стили (selectAiStyle), роли — GK через decideGkAction (hold_line / foot_save / sweeper_rush / dive),
-- utility-выбор (удар/пас/пресс/открытие/подбор), chaser + анти-стая (двойной пресс, разнесение линий,
-- открытие в ширину). Детерминизм: botHash вместо RNG; rng foot_save = pcg32Float(botHash(tick, id)).
-- Числа — из config/*.json (через cfg) и CachedPlayerPhysics; без движков/DOM/IO.
local imul32 = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").imul32
local pcg32Float = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "rng").pcg32Float
local clamp = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "mathx").clamp
local _styleSelector = TS.import(script, game:GetService("ReplicatedStorage"), "core", "ai", "styleSelector")
local ALL_PRESS_TRIGGERS = _styleSelector.ALL_PRESS_TRIGGERS
local clubDnaProfile = _styleSelector.clubDnaProfile
local coachPresetProfile = _styleSelector.coachPresetProfile
local effectiveAdaptedProfile = _styleSelector.effectiveAdaptedProfile
local effectiveGkBuildUp = _styleSelector.effectiveGkBuildUp
local normalizeAiStyleId = _styleSelector.normalizeAiStyleId
local normalizeClubId = _styleSelector.normalizeClubId
local morphParamsFor = _styleSelector.morphParamsFor
local normalizeCoachId = _styleSelector.normalizeCoachId
local possessionHoldCount = _styleSelector.possessionHoldCount
local possessionHoldDepthM = _styleSelector.possessionHoldDepthM
local restDefenceSpecFor = _styleSelector.restDefenceSpecFor
local selectAiStyle = _styleSelector.selectAiStyle
local stylePressAvailable = _styleSelector.stylePressAvailable
local decideGkAction = TS.import(script, game:GetService("ReplicatedStorage"), "core", "ai", "goalkeeper").decideGkAction
local _MatchSim = TS.import(script, game:GetService("ReplicatedStorage"), "core", "sim", "MatchSim")
local dist2D = _MatchSim.dist2D
local findPlayerById = _MatchSim.findPlayerById
local resolveMatchConfig = _MatchSim.resolveMatchConfig
local withHalfAttackDir = _MatchSim.withHalfAttackDir
local function microOf(state, id)
	-- Детерминированная «фаза» игрока без RNG: id и тик.
	return (state.tick + id * 13) % 17
end
local function normalizeAiDifficulty(raw)
	if raw == "easy" or raw == "normal" or raw == "hard" then
		return raw
	end
	return nil
end
--* Детерминированный целочисленный хэш (без RNG) для вероятностных гейтов бота. 
local function botHash(a, b)
	local h = bit32.rshift(imul32(bit32.bxor((bit32.bor((a + 1), 0)), 0x9e3779b9), 0x85ebca6b), 0)
	h = bit32.rshift((bit32.bxor(h, (bit32.bor((b * 131 + 17), 0)))), 0)
	h = bit32.rshift(imul32(h, 0xc2b2ae35), 0)
	h = bit32.rshift((bit32.bxor(h, (bit32.rshift(h, 13)))), 0)
	return h
end
--* Детерминированное отклонение направления удара/паса от errorMult (сложность). 
local function applyAimError(dir, errorMult, tick, id)
	if dir.x == 0 and dir.z == 0 then
		return dir
	end
	local strength = math.max(0, errorMult - 0.35) * 0.16
	if strength <= 0 then
		return dir
	end
	local signed = (botHash(tick * 73 + id * 37, id * 11 + tick) % 2001) / 1000 - 1
	local ang = signed * strength
	if ang == 0 then
		return dir
	end
	local c = math.cos(ang)
	local s = math.sin(ang)
	return {
		x = dir.x * c - dir.z * s,
		y = 0,
		z = dir.x * s + dir.z * c,
	}
end
-- === AI-07-шаг2 (TACTICS §12): контрпрессинг — фазы и cover-shadow геометрия ===
--[[
	*
	 * Фаза контрпрессинга по возрасту окна от потери (TACTICS §12.1):
	 * 0 — выкл (нет потери/окно вышло/стиль с counterPressTicks=0), 1–4 — W1–W4.
	 * Окна: W1 [0,60), W2 [60,180), W3 [120,240) (перекрываются), W4 [240,360) — таймер один.
	 
]]
local function counterPressPhase(ageTicks, counterPressTicks)
	if counterPressTicks <= 0 or ageTicks < 0 or ageTicks >= counterPressTicks then
		return 0
	end
	if ageTicks < 60 then
		return 1
	end
	if ageTicks < 180 then
		return 2
	end
	if ageTicks < 240 then
		return 3
	end
	return 4
end
--[[
	* T-COACH1-шаг2 (coaches/2 A1 Рангник: «отбор → удар в течение10 с» = transition_deadline):
	 *  окно перехода: активно, пока age от потери (lostTick — [ДОПУЩЕНИЕ]: отбор обычно в первые секунды)
	 *  < transitionShotTicks;0 = выкл. Клэмп окна — §12.1 (0–360) при чтении профиля. 
]]
local function transitionShotActive(transAgeTicks, transitionShotTicks)
	return transitionShotTicks > 0 and transAgeTicks >= 0 and transAgeTicks < transitionShotTicks
end
--[[
	* T-COACH1-шаг3а (coaches/8 A2): доступность пространственного триггера формату и стилю.
	 *  §12.6: pass_back — все форматы; isolated_fullback — только где есть ФБ-роли (5v5/11v11);
	 *  pass_square — все [ДОПУЩЕНИЕ]. Стиль — через profile.pressTriggers (все-триггеры: ALL). 
]]
local function spatialTriggerAvailable(kind, profile, formatId)
	if kind == 1 then
		-- pass_back — старый канал: presence в стилевом списке.
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #profile.pressTriggers) then
					break
				end
				if profile.pressTriggers[i + 1] == "pass_back" then
					return true
				end
			end
		end
		return false
	end
	if kind == 2 or kind == 3 then
		if kind == 3 and formatId == "3v3" then
			return false
		end
		-- Пространственные — только у «все-триггерных» стилей (§12.7 all: pressTriggers == ALL).
		return #profile.pressTriggers == #ALL_PRESS_TRIGGERS
	end
	return false
end
--* §12.3: cover shadow — точка на линии ball→target на расстоянии radius от target (со стороны мяча). 
local function computeCoverShadow(ball, target, radius)
	local dx = ball.x - target.x
	local dz = ball.z - target.z
	local d = math.sqrt(dx * dx + dz * dz)
	if d < 1e-9 then
		return {
			x = target.x,
			z = target.z,
		}
	end
	local t = math.min(radius, d) / d
	return {
		x = target.x + dx * t,
		z = target.z + dz * t,
	}
end
--* §12.3: перекрыт ли адресат — defender в радиусе coverShadowRadius от shadow-точки. 
local function isCovered(defender, shadow, radius)
	local dx = defender.x - shadow.x
	local dz = defender.z - shadow.z
	return dx * dx + dz * dz <= radius * radius
end
-- === AI-07-шаг3 (TACTICS §12.4/§12.6, БЗ 2.26) ===
--[[
	* Зона loss-line (БЗ 2.26 A3б): потеря в финальной трети направления атаки → авто-counterpress;
	 *  потеря вне зоны → возврат в блок. Экспорт — для MatchSim.finish и unit-теста. 
]]
local function lossLineZone(ballX, dirSign, halfX)
	return ballX * dirSign >= halfX / 3
end
--* Count-behind-ball (БЗ 2.26 A3а): сколько полевых игроков команды позади мяча (GK не считается). 
local function countBehindBall(players, teamId, ballX, dirSign)
	local n = 0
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
			local q = players[i + 1]
			if q.teamId ~= teamId or q.role == "GK" then
				continue
			end
			if q.pos.x * dirSign < ballX * dirSign then
				n += 1
			end
		end
	end
	return n
end
--[[
	* Rest-attack (БЗ 2.26 A5): id binder — самый продвинутый полевой игрок команды
	 *  (при равенстве прогресса — центральнее); GK исключён. 
]]
-- ─────────── T-COACH1-шаг3в-б б2: ман-опека (2.25.16/17/23) ───────────
--[[
	* Раскладка man-mark на тик (детерминировано: маркеры DEF/MID по id, опекаемые non-GK,
	 *  greedy «ближайший незанятый», tie → меньший oppId). spareCenterBack → DEF с max id
	 *  вне опеки (свободный ЦЗ). Упрощение [ДОПУЩЕНИЕ]: роли только GK/DEF/MID/FWD. 
]]
local function computeManMarks(players, profiles)
	local out = {}
	do
		local team = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				team += 1
			else
				_shouldIncrement = true
			end
			if not (team < 2) then
				break
			end
			local prof = profiles[team + 1]
			if prof.manMarking ~= true then
				continue
			end
			local markers = {}
			do
				local i = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						i += 1
					else
						_shouldIncrement_1 = true
					end
					if not (i < #players) then
						break
					end
					local q = players[i + 1]
					if q.teamId ~= team then
						continue
					end
					if q.role == "DEF" or q.role == "MID" then
						local _markers = markers
						local _arg0 = {
							id = q.id,
							role = q.role,
							pos = q.pos,
						}
						table.insert(_markers, _arg0)
					end
				end
			end
			if prof.spareCenterBack == true then
				local spareId = -1
				local maxId = -1
				do
					local i = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							i += 1
						else
							_shouldIncrement_1 = true
						end
						if not (i < #markers) then
							break
						end
						local m = markers[i + 1]
						if m.role == "DEF" and m.id > maxId then
							maxId = m.id
							spareId = m.id
						end
					end
				end
				if spareId >= 0 then
					local kept = {}
					do
						local i = 0
						local _shouldIncrement_1 = false
						while true do
							if _shouldIncrement_1 then
								i += 1
							else
								_shouldIncrement_1 = true
							end
							if not (i < #markers) then
								break
							end
							if markers[i + 1].id ~= spareId then
								local _arg0 = markers[i + 1]
								table.insert(kept, _arg0)
							end
						end
					end
					markers = kept
				end
			end
			table.sort(markers, function(a, b)
				return a.id < b.id
			end)
			local opp = {}
			do
				local i = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						i += 1
					else
						_shouldIncrement_1 = true
					end
					if not (i < #players) then
						break
					end
					local q = players[i + 1]
					if q.teamId == team or q.role == "GK" then
						continue
					end
					local _arg0 = {
						id = q.id,
						pos = q.pos,
					}
					table.insert(opp, _arg0)
				end
			end
			table.sort(opp, function(a, b)
				return a.id < b.id
			end)
			local taken = {}
			do
				local i = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						i += 1
					else
						_shouldIncrement_1 = true
					end
					if not (i < #opp) then
						break
					end
					table.insert(taken, false)
				end
			end
			do
				local mi = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						mi += 1
					else
						_shouldIncrement_1 = true
					end
					if not (mi < #markers) then
						break
					end
					local m = markers[mi + 1]
					local best = -1
					local bestD = math.huge
					do
						local oi = 0
						local _shouldIncrement_2 = false
						while true do
							if _shouldIncrement_2 then
								oi += 1
							else
								_shouldIncrement_2 = true
							end
							if not (oi < #opp) then
								break
							end
							if taken[oi + 1] then
								continue
							end
							local mdx = m.pos.x - opp[oi + 1].pos.x
							local mdz = m.pos.z - opp[oi + 1].pos.z
							local d = math.sqrt(mdx * mdx + mdz * mdz)
							if d < bestD then
								bestD = d
								best = oi
							end
						end
					end
					if best >= 0 then
						taken[best + 1] = true
						local _arg0 = {
							markerId = m.id,
							oppId = opp[best + 1].id,
							targetX = opp[best + 1].pos.x,
							targetZ = opp[best + 1].pos.z,
						}
						table.insert(out, _arg0)
					end
				end
			end
		end
	end
	return out
end
local function restAttackBinderId(players, teamId, dirSign)
	local best = -1
	local bestProg = -math.huge
	local bestAbsZ = math.huge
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
			local q = players[i + 1]
			if q.teamId ~= teamId or q.role == "GK" then
				continue
			end
			local prog = q.pos.x * dirSign
			local absZ = math.abs(q.pos.z)
			if prog > bestProg or (prog == bestProg and absZ < bestAbsZ) then
				best = q.id
				bestProg = prog
				bestAbsZ = absZ
			end
		end
	end
	return best
end
--[[
	* QA (БЗ 2.26 A4): достаёт ли один из защитников до канального паса за passSec при defSpeed (м/с).
	 *  «Длинный в канал при 2+1 vs иммунитет 5+1» — сценарий проверяется на структурах защитников. 
]]
local function isChannelCovered(defenders, target, passSec, defSpeed)
	local reach = passSec * defSpeed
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
			local d = defenders[i + 1]
			local dx = d.x - target.x
			local dz = d.z - target.z
			if dx * dx + dz * dz <= reach * reach then
				return true
			end
		end
	end
	return false
end
local function makeCmd(playerId, commandType, dir, charge, tick, seq)
	return {
		playerId = playerId,
		type = commandType,
		dir = {
			x = dir.x,
			y = 0,
			z = dir.z,
		},
		charge = charge,
		tick = tick,
		seq = seq,
	}
end
local function norm2D(x, z)
	local l = math.sqrt(x * x + z * z)
	if l < 1e-9 then
		return {
			x = 0,
			y = 0,
			z = 0,
		}
	end
	return {
		x = x / l,
		y = 0,
		z = z / l,
	}
end
--[[
	*
	 * Детерминированный бот (Bot vs Bot) для 3v3/5v5/11v11:
	 * владеющий ведёт мяч к воротам соперника и бьёт/пасёт, остальные открываются/прессингуют.
	 
]]
-- === M12-шаг3 (B1-5): реакция ИИ на активные мутанты ===
--[[
	* Окно мутанта покрывает tick ([tickStart, tickEnd)): speed_burst/power_shot —
	 *  командные (по teamId: своя/чужая), giant_gk/low_gravity — среда для обеих сторон.
	 *  big_ball — кинофизика (без реакции ИИ); sticky_ball — без реакции (роль дриблинга
	 *  не меняет решения о позиции/ударе). Экспорт — для unit-теста m12.aiReaction. 
]]
local function readAiMutations(state, teamId)
	local out = {
		own = {
			speedBurst = false,
			powerShot = false,
		},
		opp = {
			speedBurst = false,
			powerShot = false,
		},
		giantGk = false,
		lowGrav = false,
	}
	local muts = if state.mutations ~= nil then state.mutations else {}
	local t = state.tick
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #muts) then
				break
			end
			local mu = muts[i + 1]
			if t < mu.tickStart or t >= mu.tickEnd then
				continue
			end
			if mu.mutationId == "giant_gk" then
				out.giantGk = true
			elseif mu.mutationId == "low_gravity" then
				out.lowGrav = true
			elseif mu.mutationId == "speed_burst" or mu.mutationId == "power_shot" then
				local tgt = if mu.teamId == teamId then out.own else out.opp
				if mu.mutationId == "speed_burst" then
					tgt.speedBurst = true
				else
					tgt.powerShot = true
				end
			end
		end
	end
	return out
end
local function botTick(state, cfg, opts)
	-- M09 #15: боты читают attackDir производным от тайма (flip во 2-м тайме).
	local rc = withHalfAttackDir(resolveMatchConfig(cfg, opts), state.half)
	local mutsByTeam = { readAiMutations(state, 0), readAiMutations(state, 1) }
	local moves = {}
	local cmds = {}
	local heldOwner = if state.ball.state == "held" then findPlayerById(state.players, state.ball.ownerId) else nil
	local ownerTeam = if heldOwner ~= nil then heldOwner.teamId else state.ball.lastTouchTeamId
	local minute = math.floor(state.clock.elapsedTicks / 60 / 60)
	local profileFor = function(team)
		local _result = opts
		if _result ~= nil then
			_result = _result.aiStyles
			if _result ~= nil then
				_result = _result[team + 1]
			end
		end
		local styleId = normalizeAiStyleId(_result)
		local _result_1 = opts
		if _result_1 ~= nil then
			_result_1 = _result_1.aiDifficulties
			if _result_1 ~= nil then
				_result_1 = _result_1[team + 1]
			end
		end
		local perTeam = normalizeAiDifficulty(_result_1)
		local _result_2
		if perTeam ~= nil then
			_result_2 = perTeam
		else
			local _result_3 = opts
			if _result_3 ~= nil then
				_result_3 = _result_3.aiDifficulty
			end
			_result_2 = normalizeAiDifficulty(_result_3)
		end
		local difficulty = _result_2
		local so = {
			scoreDiff = state.score[team + 1] - state.score[1 - team + 1],
			minute = minute,
		}
		if styleId ~= nil then
			so.styleId = styleId
		end
		if difficulty ~= nil then
			so.difficulty = difficulty
		end
		-- T-COACH1-шаг3б (2.28 A1): club-DNA-пресет клуба поверх стиля/школы (по командам).
		local _exp = selectAiStyle(cfg, so)
		local _result_3 = opts
		if _result_3 ~= nil then
			_result_3 = _result_3.aiClubs
			if _result_3 ~= nil then
				_result_3 = _result_3[team + 1]
			end
		end
		local withClub = clubDnaProfile(_exp, normalizeClubId(_result_3))
		-- T-COACH1-шаг3в-в (2.28 A2): тренер-философия поверх ДНК (клуб → тренер → адаптация).
		local _result_4 = opts
		if _result_4 ~= nil then
			_result_4 = _result_4.aiCoaches
			if _result_4 ~= nil then
				_result_4 = _result_4[team + 1]
			end
		end
		local withCoach = coachPresetProfile(withClub, normalizeCoachId(_result_4))
		-- T-COACH1-шаг3в-а (2.25.15 A1): адаптация-словарь — вариант под стиль соперника.
		-- self-match (стили совпали) → без адаптации: варианты контрастны по определению («под
		-- другого соперника»), иначе ломаются канон-гейты botStyles (3)(4).
		local oppStyle
		local _result_5 = opts
		if _result_5 ~= nil then
			_result_5 = _result_5.aiStyles
		end
		local _condition = _result_5 ~= nil
		if _condition then
			_condition = opts.aiStyles[team + 1] ~= opts.aiStyles[1 - team + 1]
		end
		if _condition then
			oppStyle = normalizeAiStyleId(opts.aiStyles[1 - team + 1])
		end
		return effectiveAdaptedProfile(withCoach, oppStyle)
	end
	local profiles = { profileFor(0), profileFor(1) }
	-- T-COACH1-б2: раскладка ман-опеки на тик (пусто, если никто не manMarking).
	local manMarks = computeManMarks(state.players, profiles)
	local seq = 1
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #state.players) then
				break
			end
			local p = state.players[i + 1]
			local dirSign = rc.attackDir[p.teamId + 1]
			local ownGoalX = -rc.halfX * dirSign
			local oppGoalX = rc.halfX * dirSign
			local ball = state.ball
			local mut = if p.teamId == 1 then mutsByTeam[2] else mutsByTeam[1]
			local mx = 0
			local mz = 0
			local sprint = false
			local isOwner = heldOwner ~= nil and heldOwner.id == p.id
			if p.role == "GK" then
				-- M08: решения вратаря — decideGkAction (hold_line / foot_save / sweeper_rush / dive).
				-- gk_bisector/forecast/rush-числа: GK_AI_DEFAULTS сверены с match.json.ai (1.4/2.4, 0.035, 1.5, 0.15).
				local attX = ball.pos.x
				local attZ = ball.pos.z
				local attSpeed = 0
				local attDist = math.huge
				do
					local k = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							k += 1
						else
							_shouldIncrement_1 = true
						end
						if not (k < #state.players) then
							break
						end
						local q = state.players[k + 1]
						if q.teamId == p.teamId then
							continue
						end
						local dq = dist2D(q.pos, ball.pos)
						if dq < attDist then
							attDist = dq
							attX = q.pos.x
							attZ = q.pos.z
							attSpeed = math.sqrt(q.vel.x * q.vel.x + q.vel.z * q.vel.z)
						end
					end
				end
				-- AI-08 (§13.2): мяч за линией обороны — ближе к нашим воротам, чем самый глубокий полевой.
				local deepestOut = math.huge
				do
					local k = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							k += 1
						else
							_shouldIncrement_1 = true
						end
						if not (k < #state.players) then
							break
						end
						local q = state.players[k + 1]
						if q.teamId ~= p.teamId or q.role == "GK" then
							continue
						end
						local outQ = (q.pos.x - ownGoalX) * dirSign
						if outQ < deepestOut then
							deepestOut = outQ
						end
					end
				end
				local ballOutOwn = (ball.pos.x - ownGoalX) * dirSign
				local decision = decideGkAction({
					role = p.role,
					gkPos = {
						x = p.pos.x,
						z = p.pos.z,
					},
					goalLineX = ownGoalX,
					gkSpeed = p.profile.v_max,
					ball = {
						pos = ball.pos,
						vel = ball.vel,
					},
					attacker = {
						pos = {
							x = attX,
							z = attZ,
						},
						speed = attSpeed,
					},
					goalHalfWidth = rc.goalHalfWidth,
					buildUp = profiles[p.teamId + 1].gkBuildUp,
					formatId = state.formatId,
					boxDepthM = rc.format.format.penalty_box[1],
					ballBehindLine = ballOutOwn < deepestOut,
				}, pcg32Float(botHash(state.tick, p.id)))
				mx = decision.targetX - p.pos.x
				mz = decision.targetZ - p.pos.z
				sprint = decision.action == "sweeper_rush" or decision.action == "dive" or decision.action == "foot_save" or decision.action == "cross_claim"
				-- T1-fix: вратарь с мячом распределяет его полевым партнёрам (раньше ветка не эмитила
				-- ни одной команды — удержание не завершалось; решение Архитектора по T1).
				if isOwner then
					local gkProfile = profiles[p.teamId + 1]
					local gkPassInterval = math.max(10, math.round(gkProfile.decisionTicks * 2))
					local gkPassNow = (state.tick + p.id * 3) % gkPassInterval == 0
					if gkPassNow then
						-- AI-08 (§13.2/§13.3): розыгрыш по gkBuildUp — short (build-up2+1/3+1: только5v5/11v11,
						-- в3v3 запрещён) → свободный адресат (§1.3 «если не прессингуют»); long → длинные переводы:
						-- диагональ на фланг/на target_man (самый продвинутый + широкий); sweeper — §1.3 не задаёт
						-- отдельный канал распределения → прежний generic-выбор цели (T1), без изобретений.
						local distMode = if gkProfile.gkBuildUp == "sweeper" then "generic" else effectiveGkBuildUp(gkProfile.gkBuildUp, state.formatId)
						local pickBest = function(useShort, useGeneric)
							local b = nil
							local bs = -math.huge
							do
								local k = 0
								local _shouldIncrement_1 = false
								while true do
									if _shouldIncrement_1 then
										k += 1
									else
										_shouldIncrement_1 = true
									end
									if not (k < #state.players) then
										break
									end
									local m = state.players[k + 1]
									if m.teamId ~= p.teamId or m.id == p.id or m.role == "GK" then
										continue
									end
									local d = dist2D(p.pos, m.pos)
									if d < 4 then
										continue
									end
									local advance = (m.pos.x - p.pos.x) * dirSign
									local score
									if useShort then
										-- Свободный DEF (build-up2+1/3+1): оппонент ближе5 м → адресат под прессингом, пропускаем.
										local pressed = false
										do
											local j = 0
											local _shouldIncrement_2 = false
											while true do
												if _shouldIncrement_2 then
													j += 1
												else
													_shouldIncrement_2 = true
												end
												if not (j < #state.players) then
													break
												end
												local o = state.players[j + 1]
												if o.teamId == p.teamId then
													continue
												end
												if dist2D(o.pos, m.pos) < 5 then
													pressed = true
													break
												end
											end
										end
										if pressed then
											continue
										end
										score = (if m.role == "DEF" then 10 else 0) + advance * 0.1 - d * 0.1
									elseif useGeneric then
										score = advance - math.abs(d - 20) * 0.05
									else
										score = advance + math.abs(m.pos.z) * 0.4 - d * 0.02
									end
									if score > bs then
										bs = score
										b = m
									end
								end
							end
							return b
						end
						local best = if distMode == "short" then pickBest(true, false) or pickBest(false, false) else pickBest(false, distMode == "generic")
						if best ~= nil then
							local dirPass = norm2D(best.pos.x - p.pos.x, best.pos.z - p.pos.z)
							local power = if distMode == "long" then 0.75 else 0.45
							local _exp = p.id
							local _exp_1 = applyAimError(dirPass, gkProfile.errorMult, state.tick + 5, p.id)
							local _exp_2 = state.tick
							local _original = seq
							seq += 1
							local _arg0 = makeCmd(_exp, "pass.ground", _exp_1, power, _exp_2, _original)
							table.insert(cmds, _arg0)
						else
							-- Фолбэк: все цели в радиусе <4 — выбиваем вперёд, чтобы удержание не залипало.
							local clearDir = norm2D(dirSign * 12, -p.pos.z * 0.3)
							local _exp = p.id
							local _exp_1 = state.tick
							local _original = seq
							seq += 1
							local _arg0 = makeCmd(_exp, "pass.ground", clearDir, 0.6, _exp_1, _original)
							table.insert(cmds, _arg0)
						end
					end
				end
			elseif isOwner then
				local profile = profiles[p.teamId + 1]
				local dx = oppGoalX - p.pos.x
				local dz = 0 - p.pos.z
				local distGoal = math.abs(oppGoalX - p.pos.x)
				mx = dx
				mz = dz
				sprint = true
				local decisionTicks = math.max(1, math.round(profile.decisionTicks))
				local decideNow = (state.tick + p.id) % decisionTicks == 0
				-- T-COACH1-шаг2: бонус перехода «отбор → удар в течение N тиков» (coaches/2 A1):
				-- в окне — дальность удара ×1.5 и кап +10 [ДОПУЩЕНИЕ-калибровка].
				local lostTOwn = if state.lostTick ~= nil then state.lostTick[p.teamId + 1] else -1
				-- Эррера «≤3 паса» (coaches/2): бонус действует, пока цепочка перехода не превысила3 паса.
				local tpCount = if state.transitionPassCount ~= nil then state.transitionPassCount[p.teamId + 1] else 0
				local transOn = transitionShotActive(if lostTOwn >= 0 then state.tick - lostTOwn else -1, profile.transitionShotTicks) and tpCount <= 3
				local shootRange = (9 + profile.tempo * 12) * (if transOn then 1.5 else 1)
				local passInterval = math.max(4, math.round(((30 - 18 * profile.passBiasWeight) * decisionTicks) / 12))
				local passNow = (state.tick + p.id * 5) % passInterval == 0
				local shotRoll = botHash(state.tick, p.id) % 100
				-- M12-шаг3 (B1-5): среда мутантов сужает кап «бить»: giant_gk −15, low_gravity −10.
				local shotCap = 80 - (if mut.giantGk then 15 else 0) - (if mut.lowGrav then 10 else 0) + (if transOn then 10 else 0)
				-- Удар по воротам: дальность зависит от темпа стиля, решение — от decisionTicks.
				if distGoal < shootRange and decideNow and shotRoll < shotCap then
					local dirToGoal = norm2D(oppGoalX - p.pos.x, 0 - p.pos.z)
					local _exp = p.id
					local _exp_1 = applyAimError(dirToGoal, profile.errorMult, state.tick, p.id)
					local _exp_2 = state.tick
					local _original = seq
					seq += 1
					local _arg0 = makeCmd(_exp, "shot.normal", _exp_1, 0.82, _exp_2, _original)
					table.insert(cmds, _arg0)
				elseif passNow then
					-- Пас партнёру в диапазоне, зависящем от passBiasWeight (выше — короче).
					local minPassDist = 2.5
					local maxPassDist = 8 + 16 * (1 - profile.passBiasWeight)
					local best = nil
					local bestScore = -math.huge
					local mates = state.players
					do
						local k = 0
						local _shouldIncrement_1 = false
						while true do
							if _shouldIncrement_1 then
								k += 1
							else
								_shouldIncrement_1 = true
							end
							if not (k < #mates) then
								break
							end
							local m = mates[k + 1]
							if m.teamId ~= p.teamId or m.id == p.id or m.role == "GK" then
								continue
							end
							local d = dist2D(p.pos, m.pos)
							if d < minPassDist or d > maxPassDist then
								continue
							end
							local advance = (m.pos.x - p.pos.x) * dirSign
							local score = advance - math.abs(d - maxPassDist * 0.55) * 0.2
							if score > bestScore then
								bestScore = score
								best = m
							end
						end
					end
					if best ~= nil then
						local dirPass = norm2D(best.pos.x - p.pos.x, best.pos.z - p.pos.z)
						local _exp = p.id
						local _exp_1 = applyAimError(dirPass, profile.errorMult, state.tick + 3, p.id)
						local _exp_2 = state.tick
						local _original = seq
						seq += 1
						local _arg0 = makeCmd(_exp, "pass.ground", _exp_1, 0.3, _exp_2, _original)
						table.insert(cmds, _arg0)
					end
				end
			else
				local profile = profiles[p.teamId + 1]
				local sameTeamHasBall = ownerTeam == p.teamId
				local isOpponentBall = heldOwner ~= nil and heldOwner.teamId ~= p.teamId
				-- AI-07-шаг2 (§12): окно контрпрессинга от lostTick; фаза W1–W4; stamina≥0.35 (§12.5).
				local lostT = if state.lostTick ~= nil then state.lostTick[p.teamId + 1] else -1
				local cpAge = if lostT >= 0 then state.tick - lostT else -1
				local cpPhase = if lostT >= 0 and lostT > state.tick - 600 then counterPressPhase(cpAge, profile.counterPressTicks) else 0
				-- AI-07-шаг3 (§12.6): формат-фильтрация триггеров — без доступного триггера формата cp не стартует.
				-- T-COACH1-шаг3а (coaches/8 A2): свежий (<1 с) пространственный триггер соперника
				-- (назад/поперёк/изолированный адресат) → W1-давление как дополнительный путь включения.
				local trigTick = if state.pressTriggerTick ~= nil then state.pressTriggerTick[p.teamId + 1] else -1
				local trigKind = if state.pressTriggerKind ~= nil then state.pressTriggerKind[p.teamId + 1] else 0
				local spatialOn = trigTick >= state.tick - 60 and spatialTriggerAvailable(trigKind, profile, state.formatId)
				local cpOn = (cpPhase > 0 or spatialOn) and p.stamina >= 0.35 and stylePressAvailable(profile, state.formatId)
				-- AI-07-шаг3 (§12.4): rest-defence-спека формата + progress-координата мяча (dirSign — выше).
				local rd = restDefenceSpecFor(state.formatId)
				local ballProg = ball.pos.x * dirSign
				-- Ближайший (и при высоком прессинге — второй ближайший) к мячу полевой игрок команды.
				-- Попутно — count-behind-ball, полевые с прогрессом (rest-attack A5 / rest-defence A1).
				local chaserId = -1
				local chaserDist = math.huge
				local secondChaserId = -1
				local secondChaserDist = math.huge
				local outfieldCount = 0
				local teamBehind = 0
				local ownOutfield = {}
				do
					local k = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							k += 1
						else
							_shouldIncrement_1 = true
						end
						if not (k < #state.players) then
							break
						end
						local q = state.players[k + 1]
						if q.teamId ~= p.teamId or q.role == "GK" then
							continue
						end
						outfieldCount += 1
						local qProg = q.pos.x * dirSign
						if qProg < ballProg then
							teamBehind += 1
						end
						local _arg0 = {
							id = q.id,
							z = q.pos.z,
							prog = qProg,
						}
						table.insert(ownOutfield, _arg0)
						local d = dist2D(q.pos, ball.pos)
						if d < chaserDist then
							secondChaserDist = chaserDist
							secondChaserId = chaserId
							chaserDist = d
							chaserId = q.id
						elseif d < secondChaserDist then
							secondChaserDist = d
							secondChaserId = q.id
						end
					end
				end
				-- M12-шаг3 (B1-5): свой speed_burst → порог двойного пресса 0.8→0.6 (разгон обгоняет дистанцию).
				-- AI-07-шаг3 (§12.6): второй прессингующий — только при лимите «Давят» (3v3 — 1, без двойного).
				local pressThreshold = if mut.own.speedBurst then 0.6 else 0.8
				local doublePress = profile.pressAggression > pressThreshold and rd.pressers >= 2 and outfieldCount >= 3 and secondChaserId >= 0
				-- AI-07-шаг3 (§12.4 + БЗ 2.26 A3а): прессинг стартует, если за мячом остаётся ≥ restDefenceCount
				-- (count-behind-ball); второй — плюс plus-one (≥1 больше, чем соперников вверху).
				local oppAhead = 0
				do
					local k = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							k += 1
						else
							_shouldIncrement_1 = true
						end
						if not (k < #state.players) then
							break
						end
						local q = state.players[k + 1]
						if q.teamId == p.teamId or q.role == "GK" then
							continue
						end
						if q.pos.x * dirSign > ballProg then
							oppAhead += 1
						end
					end
				end
				local behindExclP = teamBehind - (if p.pos.x * dirSign < ballProg then 1 else 0)
				local restOkP = behindExclP >= rd.restMin
				local isPrimary = chaserId == p.id
				local isSecond = doublePress and secondChaserId == p.id
				local isChaser = (isPrimary and restOkP) or (isSecond and restOkP and behindExclP >= oppAhead + 1)
				if sameTeamHasBall then
					-- AI-08 (БЗ 2.26 A1): структура за мячом — глубокие holdCount полевых держат10–15 м
					-- позади мяча (A8, якорь M10) и не идут вперёд; в их числе всегда balance-player (A3в).
					local holdCount = possessionHoldCount(profile.restDefenceProfile, outfieldCount)
					local pProgHold = p.pos.x * dirSign
					local deeperThanP = 0
					do
						local k2 = 0
						local _shouldIncrement_1 = false
						while true do
							if _shouldIncrement_1 then
								k2 += 1
							else
								_shouldIncrement_1 = true
							end
							if not (k2 < #ownOutfield) then
								break
							end
							if ownOutfield[k2 + 1].prog < pProgHold then
								deeperThanP += 1
							end
						end
					end
					if deeperThanP < holdCount then
						-- T-COACH1-шаг3в-а (2.25.18 A1 bait_deep): провокация-удержание — глубже на6м
						-- (само удержание и провоцирует пресс); fallback «не прессуют» → B-16 [ДОПУЩЕНИЕ-6м].
						local baitBonus = if profile.provocationBait == true then 6 else 0
						local holdX = clamp((ballProg - possessionHoldDepthM(profile.restDefenceProfile) - baitBonus) * dirSign, -rc.halfX + 2, rc.halfX - 2)
						local laneH = if p.id % 2 == 0 then -1 else 1
						local holdZ = clamp(laneH * rc.halfZ * 0.3, -rc.halfZ + 2, rc.halfZ - 2)
						mx = holdX - p.pos.x
						mz = holdZ - p.pos.z
						sprint = false
					else
						-- Открывание: сместиться вперёд и в ширину (темп и passBiasWeight задают глубину).
						local lane = if p.id % 2 == 0 then -1 else 1
						local supportAdvance = (4 + 10 * profile.tempo) * (1 - 0.3 * profile.passBiasWeight)
						local targetX = clamp(p.pos.x + dirSign * supportAdvance, -rc.halfX + 3, rc.halfX - 3)
						local laneRatio = 0.28 + 0.14 * (1 - profile.lineHeight) + 0.08 * profile.passBiasWeight
						local targetZ = clamp(lane * (rc.halfZ * laneRatio) + math.sin(state.tick * 0.02 + p.id) * 1.5, -rc.halfZ + 2, rc.halfZ - 2)
						mx = targetX - p.pos.x
						mz = targetZ - p.pos.z
						sprint = chaserDist > 8
					end
				elseif isChaser then
					-- Прессинг/подбор: бежать к упреждающей точке мяча.
					local lead = if heldOwner ~= nil then 0.12 else 0.25
					local tx = ball.pos.x + ball.vel.x * lead
					local tz = ball.pos.z + ball.vel.z * lead
					mx = tx - p.pos.x
					mz = tz - p.pos.z
					sprint = true
					local tackleChancePct = math.round(profile.tackleChance * 100)
					local tackleRoll = botHash(state.tick, p.id) % 100
					if isOpponentBall and dist2D(p.pos, ball.pos) < 1.1 and microOf(state, p.id) == 3 and tackleRoll < tackleChancePct then
						local _exp = p.id
						local _exp_1 = norm2D(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z)
						local _exp_2 = state.tick
						local _original = seq
						seq += 1
						local _arg0 = makeCmd(_exp, "def.standing_tackle", _exp_1, 0, _exp_2, _original)
						table.insert(cmds, _arg0)
					end
					-- AI-07 W4 (§12.5): тактический фол-предохранитель — окно240–360 (2 с), шанс0.3,
					-- только pcg32Float(botHash);11v11/5v5 вкл,3v3 выкл (§12.6: outfield ≤3 → выкл).
					if cpOn and cpPhase == 4 and isOpponentBall and rc.format.format.outfield_players >= 4 then
						local dBall = dist2D(p.pos, ball.pos)
						if dBall < 2.5 and pcg32Float(botHash(state.tick, p.id * 7 + 3))() < 0.3 then
							local _exp = p.id
							local _exp_1 = norm2D(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z)
							local _exp_2 = state.tick
							local _original = seq
							seq += 1
							local _arg0 = makeCmd(_exp, "def.standing_tackle", _exp_1, 0, _exp_2, _original)
							table.insert(cmds, _arg0)
						end
					end
				elseif cpOn and cpPhase == 2 then
					-- AI-07 W2 (§12.1/§12.3): cover shadow вокруг ближайшего адресата (ведущего мяч) —
					-- геометрия «теневой» позиции на линии ball→target, не персональная опека.
					-- Радиус §12.6: 3v3-семейство (≤3 полевых) — 1.0 м, 5v5/11v11 — 1.5 м.
					local shadowR = if rc.format.format.outfield_players <= 3 then 1.0 else 1.5
					local tgtX = ball.pos.x
					local tgtZ = ball.pos.z
					local bestD = math.huge
					do
						local k = 0
						local _shouldIncrement_1 = false
						while true do
							if _shouldIncrement_1 then
								k += 1
							else
								_shouldIncrement_1 = true
							end
							if not (k < #state.players) then
								break
							end
							local q = state.players[k + 1]
							if q.teamId == p.teamId then
								continue
							end
							local dq = dist2D(q.pos, ball.pos)
							if dq < bestD then
								bestD = dq
								tgtX = q.pos.x
								tgtZ = q.pos.z
							end
						end
					end
					local shadow = computeCoverShadow(ball.pos, {
						x = tgtX,
						z = tgtZ,
					}, shadowR)
					mx = shadow.x - p.pos.x
					mz = shadow.z - p.pos.z
					sprint = dist2D(p.pos, {
						x = shadow.x,
						y = 0,
						z = shadow.z,
					}) > 3
				else
					-- Страховка: линия обороны между своими воротами и мячом зависит от lineHeight.
					-- M12-шаг3 (B1-5): страховка линии против мутантов: чужой speed_burst ×0.85,
					-- чужой power_shot ×1.1 (бить дешевле своей скорости), свой speed_burst ×1.1 (дерзость).
					-- AI-07 W3 (§12.1): подъём линии в контрпрессинге — множитель к lineHeight, не отдельное число.
					-- T-COACH1-шаг3в-б б1 (2.25.13 Нагельсманн, plan:338): морфинг-структуры — триггер =
					-- владение (ownerTeam): in-poss ↔ OOP-подпрофиль; без morph → бит-в-бит.
					local morphNow = morphParamsFor(profile, ownerTeam == p.teamId)
					local _exp = profile.lineHeight
					local _result = morphNow
					if _result ~= nil then
						_result = _result.lineHeightDelta
					end
					local _condition = _result
					if _condition == nil then
						_condition = 0
					end
					local effLineH = clamp(_exp + _condition, 0, 1)
					local lineRatio = 0.35 + 0.45 * effLineH
					if cpOn and cpPhase == 3 then
						lineRatio = clamp(lineRatio * 1.2, 0, 1)
					end
					if mut.opp.speedBurst then
						lineRatio *= 0.85
					end
					if mut.opp.powerShot then
						lineRatio *= 1.1
					end
					if mut.own.speedBurst then
						lineRatio *= 1.1
					end
					lineRatio = clamp(lineRatio, 0, 1)
					local tx = clamp((1 - lineRatio) * ownGoalX + lineRatio * ball.pos.x, -rc.halfX + 2, rc.halfX - 2)
					local _result_1 = morphNow
					if _result_1 ~= nil then
						_result_1 = _result_1.widthDelta
					end
					local _condition_1 = _result_1
					if _condition_1 == nil then
						_condition_1 = 0
					end
					local widthMul = 1 + _condition_1
					local tz = clamp(ball.pos.z * 0.5 + (if p.id % 2 == 0 then -1 else 1) * 2.2 * widthMul, -rc.halfZ + 2, rc.halfZ - 2)
					-- T-COACH1-шаг3в-а (2.25.18 A1 tempo_jump): скок-темпа — спринт в окне60 тиков после
					-- перехода (соперник потерял мяч) [ДОПУЩЕНИЕ-60].
					local oppLost = if state.lostTick ~= nil then state.lostTick[1 - p.teamId + 1] else -1
					local tempoJumpNow = profile.tempoJump == true and oppLost >= 0 and state.tick - oppLost < 60
					local _exp_1 = profile.pressAggression
					local _result_2 = morphNow
					if _result_2 ~= nil then
						_result_2 = _result_2.pressAggressionDelta
					end
					local _condition_2 = _result_2
					if _condition_2 == nil then
						_condition_2 = 0
					end
					local effPress = clamp(_exp_1 + _condition_2, 0, 1)
					local spd = (effPress > 0.7 and dist2D(p.pos, ball.pos) < 14) or tempoJumpNow
					-- AI-07-шаг3 (§12.4 + БЗ 2.26): восстановление инварианта — при teamBehind < restDefenceCount
					-- держаться в 10–15 м позади мяча (A8-якорь → слайдер M10); вне окна cp — rest-attack роли A5.
					local pProg = p.pos.x * dirSign
					local pBehind = pProg < ballProg
					-- T-COACH1-б2 (2.25.16/17): ман-опека-цель (DEF/MID); приоритет: страховка §12.4 >
					-- man-mark > rest-attack > зона. Цель = опекаемый −1м к своим воротам [ДОПУЩЕНИЕ].
					local manTarget
					if profile.manMarking == true and (p.role == "DEF" or p.role == "MID") then
						do
							local k3 = 0
							local _shouldIncrement_1 = false
							while true do
								if _shouldIncrement_1 then
									k3 += 1
								else
									_shouldIncrement_1 = true
								end
								if not (k3 < #manMarks) then
									break
								end
								if manMarks[k3 + 1].markerId == p.id then
									manTarget = manMarks[k3 + 1]
									break
								end
							end
						end
					end
					if teamBehind < rd.restMin then
						tx = clamp((ballProg - 12) * dirSign, -rc.halfX + 2, rc.halfX - 2)
						tz = clamp(ball.pos.z * 0.5 + (if p.id % 2 == 0 then -1 else 1) * 1.5, -rc.halfZ + 2, rc.halfZ - 2)
						spd = false
					elseif manTarget ~= nil then
						local toGoal = if ownGoalX >= manTarget.targetX then 1 else -1
						tx = clamp(manTarget.targetX + toGoal * 1, -rc.halfX + 2, rc.halfX - 2)
						tz = clamp(manTarget.targetZ, -rc.halfZ + 2, rc.halfZ - 2)
						spd = dist2D(p.pos, {
							x = manTarget.targetX,
							y = 0,
							z = manTarget.targetZ,
						}) > 6
					elseif not cpOn then
						-- Rest-attack (A5): binder высоко-центром, wide-runners (≥5 полевых) high-and-wide —
						-- остаются впереди, только если их уход сохраняет count-behind-ball ≥ restDefenceCount.
						local binderId = restAttackBinderId(state.players, p.teamId, dirSign)
						local binderProg = 0
						do
							local k2 = 0
							local _shouldIncrement_1 = false
							while true do
								if _shouldIncrement_1 then
									k2 += 1
								else
									_shouldIncrement_1 = true
								end
								if not (k2 < #ownOutfield) then
									break
								end
								if ownOutfield[k2 + 1].id == binderId then
									binderProg = ownOutfield[k2 + 1].prog
									break
								end
							end
						end
						local binderOk = binderId >= 0 and teamBehind - (if binderProg < ballProg then 1 else 0) >= rd.restMin
						if binderId >= 0 and p.id == binderId and binderOk then
							tx = clamp(oppGoalX - dirSign * 16, -rc.halfX + 2, rc.halfX - 2)
							tz = clamp(p.pos.z * 0.3, -rc.halfZ * 0.35, rc.halfZ * 0.35)
							spd = false
						elseif binderId >= 0 and p.id ~= binderId and teamBehind - (if pBehind then 1 else 0) >= rd.restMin then
							local wideBudget = if outfieldCount >= 10 then 2 elseif outfieldCount >= 5 then 1 else 0
							local rank = 0
							local absZ = math.abs(p.pos.z)
							do
								local k2 = 0
								local _shouldIncrement_1 = false
								while true do
									if _shouldIncrement_1 then
										k2 += 1
									else
										_shouldIncrement_1 = true
									end
									if not (k2 < #ownOutfield) then
										break
									end
									local q2 = ownOutfield[k2 + 1]
									if q2.id == binderId then
										continue
									end
									if math.abs(q2.z) > absZ then
										rank += 1
									end
								end
							end
							if rank < wideBudget then
								tx = clamp(oppGoalX - dirSign * 20, -rc.halfX + 2, rc.halfX - 2)
								tz = (if p.pos.z >= 0 then 1 else -1) * rc.halfZ * 0.7
								spd = false
							end
						end
					end
					mx = tx - p.pos.x
					mz = tz - p.pos.z
					sprint = spd
				end
			end
			local d = norm2D(mx, mz)
			local speedScale = 1
			moves[p.id] = {
				x = clamp(d.x * speedScale, -1, 1),
				z = clamp(d.z * speedScale, -1, 1),
				sprint = sprint,
			}
		end
	end
	return {
		cmds = cmds,
		moves = moves,
	}
end
return {
	counterPressPhase = counterPressPhase,
	transitionShotActive = transitionShotActive,
	spatialTriggerAvailable = spatialTriggerAvailable,
	computeCoverShadow = computeCoverShadow,
	isCovered = isCovered,
	lossLineZone = lossLineZone,
	countBehindBall = countBehindBall,
	computeManMarks = computeManMarks,
	restAttackBinderId = restAttackBinderId,
	isChannelCovered = isChannelCovered,
	readAiMutations = readAiMutations,
	botTick = botTick,
}
