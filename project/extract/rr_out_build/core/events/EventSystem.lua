-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- core/events/EventSystem.ts — M12 EventSystem: Modifier Pipeline (KB 2.16 §4) + расписание chaos-событий.
-- Ядро публикует хуки (OnTick/OnPass/OnShot), модификаторы подписываются и меняют параметры
-- (×сила удара и т.п.) с приоритетом и лимитами; включение/выключение = добавление/удаление
-- декоратора — базовый футбол не переписывается. Детерминизм: расписание целиком вычисляется
-- от match-seed до начала матча (pcg32Float), без Date.now/math.random.
-- Антифрустрация (plan_review B1-4): не в первые min_match_seconds и не в последние
-- max_last_seconds; пауза min_gap_seconds между активациями; лимит max_per_match.
-- Luau-safe: индексные циклы, .size(), без Map/Set/RegExp/BigInt.
local pcg32Float = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "rng").pcg32Float
local objectKeys = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").objectKeys
local secToTicks = TS.import(script, game:GetService("ReplicatedStorage"), "core", "config", "ConfigLoader").secToTicks
--* Параметры хука: ключ → множитель (1 = без изменений). 
--* KB 2.16 §4: Decorator/Modifier Pipeline с приоритетами и лимитами. 
local function createModifierPipeline(maxActive, globalMaxMult)
	local mods = {}
	local clamp = function(v, cap)
		return if v > cap then cap else v
	end
	return {
		add = function(self, m)
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #mods) then
						break
					end
					if mods[i + 1].id == m.id then
						return false
					end
				end
			end
			if #mods >= maxActive then
				return false
			end
			local _m = m
			table.insert(mods, _m)
			-- Сортировка по приоритету (вставка в отсортированный порядок).
			do
				local i = #mods - 1
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i -= 1
					else
						_shouldIncrement = true
					end
					if not (i > 0) then
						break
					end
					if mods[i + 1].priority < mods[i].priority then
						local t = mods[i + 1]
						mods[i + 1] = mods[i]
						mods[i] = t
					end
				end
			end
			return true
		end,
		remove = function(self, id)
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #mods) then
						break
					end
					if mods[i + 1].id == id then
						do
							local j = i
							local _shouldIncrement_1 = false
							while true do
								if _shouldIncrement_1 then
									j += 1
								else
									_shouldIncrement_1 = true
								end
								if not (j < #mods - 1) then
									break
								end
								mods[j + 1] = mods[j + 2]
							end
						end
						mods[#mods] = nil
						return true
					end
				end
			end
			return false
		end,
		activeCount = function(self)
			return #mods
		end,
		publish = function(self, _hook, params, teamId)
			local out = {}
			local pKeys = objectKeys(params)
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #pKeys) then
						break
					end
					out[pKeys[i + 1]] = params[pKeys[i + 1]]
				end
			end
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #mods) then
						break
					end
					local m = mods[i + 1]
					if not m.active then
						continue
					end
					if m.teamId ~= nil and (teamId == nil or m.teamId ~= teamId) then
						continue
					end
					local eKeys = objectKeys(m.effects)
					do
						local j = 0
						local _shouldIncrement_1 = false
						while true do
							if _shouldIncrement_1 then
								j += 1
							else
								_shouldIncrement_1 = true
							end
							if not (j < #eKeys) then
								break
							end
							local p = eKeys[j + 1]
							local cap = if m.maxMultiplier < globalMaxMult then m.maxMultiplier else globalMaxMult
							local cur = if out[p] ~= nil then out[p] else 1
							out[p] = clamp(cur * m.effects[p], cap)
						end
					end
				end
			end
			return out
		end,
		ids = function(self)
			local out = {}
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #mods) then
						break
					end
					local _id = mods[i + 1].id
					table.insert(out, _id)
				end
			end
			return out
		end,
	}
end
--* Активация мутации в расписании (попадает в MatchState → stateFingerprint/replay). 
--[[
	*
	 * Расписание chaos-событий: детерминировано от match-seed, соблюдает антифрустрацию
	 * (окно [min_match_seconds; matchEnd − max_last_seconds]), паузу между активациями,
	 * лимит max_per_match и баланс команд (team-мутации чередуются зеркально).
	 
]]
local function createMutationScheduler(cfg, seed, fixedDt, matchTicks)
	local acts = {}
	-- Гейт enabled живёт у вызывающего (MatchSim/opts.mutations): сам планировщик
	-- строит расписание, когда каталог непуст и задан лимит — так тесты могут
	-- проверять расписание независимо от флага в конфиге.
	if #cfg.mutations > 0 and cfg.max_per_match >= 1 then
		local rnd = pcg32Float(seed)
		local minStart = secToTicks(cfg.anti_frustration.min_match_seconds, fixedDt)
		local maxLast = secToTicks(cfg.anti_frustration.max_last_seconds, fixedDt)
		local gap = secToTicks(cfg.min_gap_seconds, fixedDt)
		local windowEnd = matchTicks - maxLast
		local t = minStart
		local lastTeam = 1
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < cfg.max_per_match and t + gap < windowEnd) then
					break
				end
				local remaining = windowEnd - t
				if remaining <= gap + 1 then
					break
				end
				local jump = math.floor(rnd() * (remaining - gap))
				local tickStart = t + jump
				local defIdx = math.floor(rnd() * #cfg.mutations)
				local def = cfg.mutations[defIdx + 1]
				local lvlIdx = math.floor(rnd() * #def.levels)
				local level = lvlIdx + 1
				local durTicks = secToTicks(def.levels[lvlIdx + 1].duration_s, fixedDt)
				local team
				if def.team_scope == "team" then
					team = if lastTeam == 0 then 1 else 0
					lastTeam = team
				end
				local tickEnd = tickStart + durTicks
				if tickEnd > matchTicks then
					tickEnd = matchTicks
				end
				local _arg0 = {
					mutationId = def.id,
					level = level,
					teamId = team,
					tickStart = tickStart,
					tickEnd = tickEnd,
				}
				table.insert(acts, _arg0)
				t = tickStart + gap
			end
		end
	end
	return {
		schedule = function(self)
			return acts
		end,
		activationsAt = function(self, tick)
			local out = {}
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #acts) then
						break
					end
					if acts[i + 1].tickStart == tick then
						local _arg0 = acts[i + 1]
						table.insert(out, _arg0)
					end
				end
			end
			return out
		end,
	}
end
return {
	createModifierPipeline = createModifierPipeline,
	createMutationScheduler = createMutationScheduler,
}
