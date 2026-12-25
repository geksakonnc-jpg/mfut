-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local objectKeys = _luau.objectKeys
local isArray = _luau.isArray
local arraySlice = _luau.arraySlice
local sortBy = _luau.sortBy
local strSlice = _luau.strSlice
local strCharCodeAt = _luau.strCharCodeAt
local strIndexOf = _luau.strIndexOf
local strStartsWith = _luau.strStartsWith
local strReplaceLiteral = _luau.strReplaceLiteral
-- core/input/ActionResolver.ts — InputFrame + состояние → Command[] (Волна 3, Core-1).
-- Чистый детерминированный TS (60 Гц): без движков/DOM/IO, без Set/Map/RegExp, без Date/math.random.
--
-- БИТЫ (соглашение для Caller и тестов):
--   • buttons: буква A-Z → 1 << ((charCode - 65) & 31) (A=бит 0 … Z=бит 25).
--   • modifiers: "^X" → тот же бит для буквы X (^C → бит 2, ^Z → бит 25, ^Q → бит 16).
--
-- Раскладка НЕ хардкодится: берётся из cfg.controls.profiles.standard.keyboard (actionId → string[] токенов).
-- Токены: "S" кнопка; "^C" модификатор; ":hold" удержание; ":x2" двойное нажатие; ":charge" заряд;
-- ":timed" второй тап; ":within_Xs" окно; ">" шаг комбо; условия DIR / DIR_ANY / DIR_* / NO_DIR / DIR_NONE /
-- IN_FLIGHT / AERIAL / NEAR.
--
-- СЕМАНТИКА:
--   • Биндинг активен, если нажаты все его буквы-кнопки (buttons), нажаты все модификаторы (modifiers) и
--     выполнены условия. Биндинг без букв (drib.close ["^Z","DIR"], drib.shield ["^Z","DIR_ANY"]) активен
--     при наличии направления (move != 0).
--   • ^Z+S — pass.manual (моды дают +12 к score и бьют S); но pass.ground при ^Z+S не эмитится: у группы
--     «кнопка S» побеждает только вариант с наибольшим score (см. usedMain).
--   • :x2 / :timed (shot.low_driven ["D:x2"], shot.timed ["D",">","D:timed"], drib.knock_on ["E:x2"]) срабатывают,
--     только если эта же кнопка (или жест) была нажата в окне double_tap_window_s (по умолчанию 0.25 с).
--     Повтор в окне забирает кнопку: timed-действие эмитится, одиночные действия той же кнопки — нет.
--   • :hold (drib.sprint ["E:hold"], def.gk_rush ["W:hold"]) — на первом тике и далее после окна двойного тапа.
--   • resolve_rules: drib.shield/close — гистерезис (v < enter_below_mps → shield; v > exit_above_mps → close;
--     в полосе — прежний выбор); def.clear/pressure — free && ownHalf; def.shoulder_charge/pressure — NEAR;
--     def.change_player/manual_switch — NO_DIR/DIR; подмена победителя пары по состоянию (в materialize).
--   • substate: set.* только в penalty/setpiece (в normal — отбрасываются). Роль: def.gk_rush* только GK.
--   • Контекст: without_ball — pass.*/shot.* недоступны; with_ball — def.* недоступны.
--   • input_buffer_s: неразрешившееся нажатие хранится secToTicks(input_buffer_s, fixed_dt) тиков и
--     повторяется на следующих тиках, пока контекст совпадает.
local secToTicks = TS.import(script, game:GetService("ReplicatedStorage"), "core", "config", "ConfigLoader").secToTicks
local _configAccess = TS.import(script, game:GetService("ReplicatedStorage"), "core", "config", "configAccess")
local cfgChild = _configAccess.cfgChild
local cfgNumber = _configAccess.cfgNumber
local cfgObject = _configAccess.cfgObject
local cfgSection = _configAccess.cfgSection
local cfgString = _configAccess.cfgString
local zero = TS.import(script, game:GetService("ReplicatedStorage"), "core", "math", "vec3").zero
--* Состояние на тик, из которого резолвер получает контекст ввода. 
--* Состояние, ожидаемое предикатами условий. 
--* Разобранный токен биндинга. 
--* Разобранный биндинг: шаги + агрегаты. 
--* Правило выбора (resolve_rules): pair — два действия; choose — какое выбрать по состоянию. 
local FLAG_CONDITIONS = { "IN_FLIGHT", "AERIAL", "NEAR" }
--* Точное (не префиксное) условие направления: DIR_* — это условия, а не модификаторы. 
local function isDirCondition(raw)
	if raw == "DIR" or raw == "DIR_ANY" or raw == "NO_DIR" or raw == "DIR_NONE" then
		return true
	end
	if strIndexOf(raw, "DIR_") ~= 0 then
		return false
	end
	return #raw > 4
end
local function bitOf(letter)
	local c = strCharCodeAt(letter, 0)
	local u = if c >= 97 and c <= 122 then c - 32 else c
	return bit32.band((u - 65), 31)
end
local function isLetter(s)
	local c = strCharCodeAt(s, 0)
	return #s == 1 and c >= 65 and c <= 90
end
--* Кнопка-модификатор — только буква A-Z (бит 0..25); DIR/NEAR/DPAD/IN_FLIGHT — не кнопки. 
local function isTokenLetter(s)
	return isLetter(s)
end
--* Буква из токена кнопки/модификатора ("S" → "S", "^C" → "C"). 
local function tokenLetter(raw)
	local s = if strStartsWith(raw, "^") then strSlice(raw, 1) else raw
	local c = strCharCodeAt(s, 0)
	return string.char(if c >= 97 and c <= 122 then c - 32 else c)
end
--* Бит маски для буквы/токена. 
local function bitMask(raw)
	return bit32.lshift(1, bitOf(tokenLetter(raw)))
end
--* Предикат условия токена по состоянию. 
local function conditionMatches(cond, s)
	if cond == "DIR" then
		return s.hasDir
	end
	if cond == "NO_DIR" or cond == "DIR_NONE" then
		return not s.hasDir
	end
	if cond == "IN_FLIGHT" then
		return strIndexOf(s.ballState, "in_flight") == 0
	end
	if cond == "AERIAL" then
		return false
	end
	if cond == "NEAR" then
		return s.nearOpponent
	end
	if cond == "DIR_ANY" or strIndexOf(cond, "DIR_") == 0 then
		return s.hasDir
	end
	return true
end
--* Разбирает массив токенов биндинга (напр. ["^Z", "DIR_ANY"]). 
local function parseBinding(tokens)
	local out = {
		tokens = {},
		buttons = {},
		mods = {},
		conditions = {},
		dir = nil,
		hold = false,
		x2 = false,
		charge = false,
		timed = false,
		withinS = 0,
		combo = false,
		specificity = 0,
	}
	for _, raw in tokens do
		if raw == ">" then
			out.combo = true
			local _tokens = out.tokens
			local _arg0 = {
				raw = raw,
				kind = "sep",
				name = "",
			}
			table.insert(_tokens, _arg0)
			continue
		end
		local isDir = raw == "DIR"
		local isAnyDir = isDirCondition(raw) and not isDir and raw ~= "NO_DIR" and raw ~= "DIR_NONE"
		if isDir or isAnyDir or raw == "NO_DIR" or raw == "DIR_NONE" then
			if isDir then
				out.dir = "dir"
			elseif raw == "NO_DIR" or raw == "DIR_NONE" then
				out.dir = "none"
			else
				out.dir = "any"
			end
			local fn = function(s)
				return conditionMatches(raw, s)
			end
			local tok = {
				raw = raw,
				kind = "cond",
				name = raw,
				condition = fn,
			}
			local _exp = out.tokens
			table.insert(_exp, tok)
			local _exp_1 = out.conditions
			table.insert(_exp_1, tok)
			out.specificity += 1
			continue
		end
		if strStartsWith(raw, "^") then
			-- Модификатор разбирается ДО upper(): tokenLetter сам переводит букву в верхний регистр ("^z" → "^Z").
			local mod = "^" .. tokenLetter(raw)
			if (table.find(out.mods, mod) or 0) - 1 < 0 then
				local _exp = out.mods
				table.insert(_exp, mod)
			end
			local _tokens = out.tokens
			local _arg0 = {
				raw = raw,
				kind = "mod",
				name = mod,
			}
			table.insert(_tokens, _arg0)
			out.specificity += 1
			continue
		end
		if (table.find(FLAG_CONDITIONS, raw) or 0) - 1 >= 0 then
			local fn = function(s)
				return conditionMatches(raw, s)
			end
			local tok = {
				raw = raw,
				kind = "cond",
				name = raw,
				condition = fn,
			}
			local _exp = out.tokens
			table.insert(_exp, tok)
			local _exp_1 = out.conditions
			table.insert(_exp_1, tok)
			out.specificity += 1
			continue
		end
		local upper = string.upper(raw)
		local ci = strIndexOf(upper, ":")
		local head = if ci >= 0 then strSlice(upper, 0, ci) else upper
		if isTokenLetter(head) then
			if ci >= 0 then
				-- upper уже в верхнем регистре: суффиксы сравниваем в верхнем же регистре ("hold", "x2", "timed", "charge").
				for _1, part in string.split(strSlice(upper, ci + 1), ":") do
					if part == "HOLD" then
						out.hold = true
					elseif part == "CHARGE" then
						out.charge = true
					elseif part == "TIMED" then
						out.timed = true
					elseif part == "X2" then
						out.x2 = true
						out.timed = true
					elseif strIndexOf(part, "WITHIN_") == 0 then
						local n = tonumber(strReplaceLiteral(strSlice(part, #"WITHIN_"), "S", ""))
						if n ~= nil and math.isfinite(n) then
							out.withinS = n
						end
					end
				end
			end
			local tok = {
				raw = raw,
				kind = "button",
				name = head,
			}
			local _exp = out.tokens
			table.insert(_exp, tok)
			local _exp_1 = out.buttons
			table.insert(_exp_1, tok)
			out.specificity += 1
			continue
		end
		-- Прочие условия (STANDING, FACE_GOAL, DIR_* нестандартные) — информационные.
		local extra = {
			raw = raw,
			kind = "cond",
			name = raw,
			condition = function()
				return true
			end,
		}
		local _exp = out.conditions
		table.insert(_exp, extra)
		local _exp_1 = out.tokens
		table.insert(_exp_1, extra)
		out.specificity += 1
	end
	if out.hold then
		out.specificity += 1
	end
	if out.charge then
		out.specificity += 1
	end
	if out.timed then
		out.specificity += 1
	end
	if out.withinS > 0 then
		out.specificity += 1
	end
	return out
end
--[[
	*
	 * Строит таблицу `action → победившее действие пары` по resolve_rules.
	 * Пара (a, b) — взаимоисключающие действия: winner = chosen(s). Проигравшее действие отображается на winner;
	 * у победителя — отображение на самого себя (нет подмены). Если действие входит в несколько пар (def.pressure),
	 * его судьбу определяет ПЕРВАЯ пара в списке (приоритет); последующие её не затирают.
	 
]]
local function resolveRules(specs, s, mem)
	local out = {}
	for _, sp in specs do
		if sp.context ~= nil and sp.context ~= s.context then
			continue
		end
		local chosen = sp.choose(s)
		for _1, a in sp.pair do
			if out[a] == nil then
				out[a] = if a == chosen then a else chosen
			end
		end
		mem.last[sp.id] = chosen
	end
	return out
end
local function tapKeyOf(mainButton)
	return if mainButton ~= nil then "B:" .. mainButton else "D"
end
--[[
	*
	 * Вариант биндинга по кнопке/модам/направлению.
	 * ВАЖНО: у :timed/:x2 вариантов (D:x2, D>D:timed, E:x2) и одиночных (D, E:hold) общий вкей должен совпадать,
	 * поэтому суффиксы :timed/:x2/:hold в вкей не входят — только кнопка + моды + направление.
	 
]]
local function variantKeyOf(mainButton, b, context)
	-- Контекст (with_ball/without_ball) входит в ключ дедупа: shot.* и def.* на одной кнопке
	-- (например D) живут в разных контекстах и не должны конфликтовать за vkey.
	return context .. "|" .. tapKeyOf(mainButton) .. "|" .. table.concat(b.mods, ",") .. "|" .. tostring(b.dir)
end
--[[
	*
	 * Допустимость действия в состоянии тика (контекст / substate / роль).
	 * Используется ДО дедупа по vkey в collectHits и повторно в materialize (единый источник правды).
	 
]]
local function isActionAllowed(action, rs)
	-- set.* только в substate penalty/setpiece.
	if strIndexOf(action, "set.") == 0 and rs.substate == "normal" then
		return false
	end
	-- Роль: def.gk_rush* только GK.
	if (action == "def.gk_rush" or action == "def.gk_rush_to_contain") and rs.role ~= "GK" then
		return false
	end
	-- Контекст: в without_ball недоступны атакующие, в with_ball — защитные.
	if rs.context == "without_ball" and (strIndexOf(action, "pass.") == 0 or strIndexOf(action, "shot.") == 0) then
		return false
	end
	if rs.context == "with_ball" and strIndexOf(action, "def.") == 0 then
		return false
	end
	return true
end
--* Резолвер ввода: чистый, детерминированный; хранит таймеры двойного нажатия, буфер и гистерезис. 
local ActionResolver
do
	ActionResolver = setmetatable({}, {
		__tostring = function()
			return "ActionResolver"
		end,
	})
	ActionResolver.__index = ActionResolver
	function ActionResolver.new(...)
		local self = setmetatable({}, ActionResolver)
		return self:constructor(...) or self
	end
	function ActionResolver:constructor(cfg)
		self.entries = {}
		self.specs = {}
		self.lastTap = {}
		self.mem = {
			last = {},
		}
		self.shieldActive = false
		self.buffer = {}
		self.lastPlayerKey = ""
		self.holdStartTick = {}
		self.holdLastTick = {}
		self.prevButtonTick = {}
		self.timedHitCount = 0
		self.fixedDt = cfg.physics.fixed_dt
		local controls = cfgSection(cfg, "controls")
		local _condition = cfgNumber(controls.double_tap_window_s)
		if _condition == nil then
			_condition = 0.25
		end
		self.doubleTapTicks = secToTicks(_condition, self.fixedDt)
		local _condition_1 = cfgNumber(controls.input_buffer_s)
		if _condition_1 == nil then
			_condition_1 = 0.15
		end
		self.bufferTicks = secToTicks(_condition_1, self.fixedDt)
		local profiles = cfgObject(controls.profiles)
		local standard = cfgChild(profiles, "standard")
		local keyboard = cfgChild(standard, "keyboard")
		if keyboard then
			self:compileKeyboard(keyboard)
		end
		-- Гистерезис drib.shield / drib.close из resolve_rules (числа — из конфига).
		local enter = 1.1
		local exit = 1.5
		local rules = controls.resolve_rules
		if isArray(rules) then
			for _, r in rules do
				local hy = cfgChild(cfgObject(r), "hysteresis")
				local e = cfgNumber(if hy then hy.enter_below_mps else nil)
				local x = cfgNumber(if hy then hy.exit_above_mps else nil)
				if e ~= nil then
					enter = e
				end
				if x ~= nil then
					exit = x
				end
			end
		end
		self.enterBelowMps = enter
		self.exitAboveMps = exit
		self.specs = { {
			id = "drib.shield",
			pair = { "drib.shield", "drib.close" },
			choose = function(s)
				return if s.ballSpeedMps < self.enterBelowMps then "drib.shield" elseif s.ballSpeedMps > self.exitAboveMps then "drib.close" elseif self.shieldActive then "drib.shield" else "drib.close"
			end,
			context = "with_ball",
		}, {
			id = "def.clear",
			pair = { "def.clear", "def.pressure" },
			choose = function(s)
				return if s.ballState == "free" and s.ownHalf then "def.clear" else "def.pressure"
			end,
			context = "without_ball",
		}, {
			id = "def.shoulder_charge",
			pair = { "def.shoulder_charge", "def.pressure" },
			choose = function(s)
				return if s.nearOpponent then "def.shoulder_charge" else "def.pressure"
			end,
			context = "without_ball",
		}, {
			id = "def.change_player",
			pair = { "def.change_player", "def.manual_switch" },
			choose = function(s)
				return if s.hasDir then "def.manual_switch" else "def.change_player"
			end,
			context = "without_ball",
		}, {
			id = "set.paneka",
			pair = { "set.paneka", "set.driven" },
			choose = function(s)
				return if s.substate == "penalty" then "set.paneka" else "set.driven"
			end,
			context = "with_ball",
		} }
	end
	function ActionResolver:compileKeyboard(keyboard)
		local names = objectKeys(keyboard)
		local order = 0
		for _, action in names do
			local raw = keyboard[action]
			if not isArray(raw) then
				continue
			end
			local toks = {}
			for _1, t in raw do
				local s = cfgString(t)
				if s ~= nil then
					table.insert(toks, s)
				end
			end
			if #toks == 0 then
				continue
			end
			local binding = parseBinding(toks)
			if #binding.buttons == 0 and binding.dir == nil and #binding.conditions == 0 then
				continue
			end
			local mainButton = if #binding.buttons > 0 and binding.buttons[1] then binding.buttons[1].name else nil
			local tailButton = nil
			local tailTimed = false
			-- Комбо: главный шаг — до ">", хвост — после ">".
			--   • "D > D:timed"  — повтор D (tailTimed = true).
			--   • "D > S:within_0.18s" — fake: хвост с другой кнопкой (tailButton ≠ mainButton),
			--     он не должен превращать одиночный D в срабатывание fake-действия.
			if binding.combo then
				local sep = (table.find(toks, ">") or 0) - 1
				local tail = if sep >= 0 then arraySlice(toks, sep + 1) else {}
				local tb = parseBinding(tail)
				local tbBtn = if #tb.buttons > 0 and tb.buttons[1] then tb.buttons[1].name else nil
				tailButton = tbBtn
				if tb.timed and tbBtn ~= nil and tbBtn == mainButton then
					tailTimed = true
				end
			end
			local _entries = self.entries
			local _object = {
				action = action,
			}
			local _left = "order"
			local _original = order
			order += 1
			_object[_left] = _original
			_object.binding = binding
			_object.mainButton = mainButton
			_object.tailButton = tailButton
			_object.tailTimed = tailTimed
			table.insert(_entries, _object)
		end
	end
	function ActionResolver:reset()
		for _, k in objectKeys(self.lastTap) do
			self.lastTap[k] = nil
		end
		for _, k in objectKeys(self.mem.last) do
			self.mem.last[k] = nil
		end
		for _, k in objectKeys(self.holdStartTick) do
			self.holdStartTick[k] = nil
		end
		for _, k in objectKeys(self.holdLastTick) do
			self.holdLastTick[k] = nil
		end
		for _, k in objectKeys(self.prevButtonTick) do
			self.prevButtonTick[k] = nil
		end
		self.shieldActive = false
		self.buffer = {}
		self.lastPlayerKey = ""
	end
	function ActionResolver:clearBuffer()
		self.buffer = {}
	end
	function ActionResolver:isShieldActive()
		return self.shieldActive
	end
	function ActionResolver:resolve(frame, state)
		local sub = state.substate or "normal"
		local _condition = state.hasDir
		if _condition == nil then
			_condition = (frame.move.x ~= 0 or frame.move.z ~= 0)
		end
		local hasDir = _condition
		local _object = {
			context = state.context,
			substate = sub,
		}
		local _left = "ballState"
		local _condition_1 = state.ballState
		if _condition_1 == nil then
			_condition_1 = ""
		end
		_object[_left] = _condition_1
		local _left_1 = "ballSpeedMps"
		local _condition_2 = state.ballSpeedMps
		if _condition_2 == nil then
			_condition_2 = 0
		end
		_object[_left_1] = _condition_2
		_object.ownHalf = state.ownHalf == true
		_object.nearOpponent = state.nearOpponent == true
		_object.role = state.role
		_object.hasDir = hasDir
		local rs = _object
		local playerKey = tostring(frame.playerId)
		if playerKey ~= self.lastPlayerKey then
			self.buffer = {}
			self.lastPlayerKey = playerKey
		end
		if #self.buffer > 0 then
			local fresh = {}
			for _, b in self.buffer do
				if frame.tick - b.tick <= self.bufferTicks then
					table.insert(fresh, b)
				end
			end
			self.buffer = fresh
		end
		-- Гистерезис drib.shield / drib.close по скорости мяча.
		if state.context == "with_ball" then
			local v = rs.ballSpeedMps
			if v < self.enterBelowMps then
				self.shieldActive = true
			elseif v > self.exitAboveMps then
				self.shieldActive = false
			end
		end
		local ruleMap = resolveRules(self.specs, rs, self.mem)
		local out = {}
		local emitted = {}
		local hits = self:collectHits(frame, rs)
		for _, h in hits do
			local cmd = self:materialize(h, frame, rs, ruleMap)
			if not cmd then
				continue
			end
			local _type = cmd.type
			if (table.find(emitted, _type) or 0) - 1 >= 0 then
				continue
			end
			local _type_1 = cmd.type
			table.insert(emitted, _type_1)
			table.insert(out, cmd)
		end
		if #out == 0 then
			if frame.buttons ~= 0 or frame.modifiers ~= 0 then
				self:pushBuffer(frame, rs.context)
			end
			if #self.buffer > 0 then
				for _, b in self.buffer do
					if b.tick == frame.tick then
						continue
					end
					if b.context ~= rs.context then
						continue
					end
					-- Буферный кадр прогоняется БЕЗ побочных эффектов для lastTap (иначе затирается таймер текущего тика).
					local replay = self:collectHits(b.frame, rs, false)
					for _1, h in replay do
						local cmd = self:materialize(h, frame, rs, ruleMap)
						if not cmd then
							continue
						end
						local _type = cmd.type
						if (table.find(emitted, _type) or 0) - 1 >= 0 then
							continue
						end
						local _type_1 = cmd.type
						table.insert(emitted, _type_1)
						table.insert(out, cmd)
						local kept = {}
						for _2, x in self.buffer do
							if x ~= b then
								table.insert(kept, x)
							end
						end
						self.buffer = kept
						break
					end
					if #out > 0 then
						break
					end
				end
			end
		else
			self.buffer = {}
		end
		return out
	end
	function ActionResolver:pushBuffer(frame, context)
		if self.bufferTicks <= 0 then
			return nil
		end
		for _, b in self.buffer do
			if b.tick == frame.tick then
				return nil
			end
		end
		local _buffer = self.buffer
		local _arg0 = {
			tick = frame.tick,
			playerId = frame.playerId,
			context = context,
			frame = frame,
		}
		table.insert(_buffer, _arg0)
	end
	function ActionResolver:collectHits(frame, rs, mutateTimers)
		if mutateTimers == nil then
			mutateTimers = true
		end
		local raw = {}
		-- При mutateTimers === false (реплей буферного кадра) таймеры :x2/:timed и :hold читаются, но не меняются —
		-- иначе затирается таймер текущего тика (напр. повтор D в окне 0.25 с).
		local lastTap = self.lastTap
		local holdLast = self.holdLastTick
		local holdStart = self.holdStartTick
		local btnPrev = self.prevButtonTick
		local readTap = function(k)
			return lastTap[k]
		end
		local writeTap = function(k, v)
			if mutateTimers then
				lastTap[k] = v
			end
		end
		local clearTap = function(k)
			if mutateTimers then
				lastTap[k] = nil
			end
		end
		local setHold = function(k, v)
			if mutateTimers then
				holdLast[k] = v
			end
		end
		local setHoldStart = function(k, v)
			if mutateTimers then
				holdStart[k] = v
			end
		end
		for _, e in self.entries do
			local b = e.binding
			local condOk = true
			for _1, c in b.conditions do
				if c.condition and not c.condition(rs) then
					condOk = false
					break
				end
			end
			if not condOk then
				continue
			end
			local modsOk = true
			for _1, m in b.mods do
				if (bit32.band(frame.modifiers, bitMask(m))) == 0 then
					modsOk = false
					break
				end
			end
			if not modsOk then
				continue
			end
			if #b.buttons > 0 then
				local allDown = true
				for _1, btn in b.buttons do
					if (bit32.band(frame.buttons, bitMask(btn.name))) == 0 then
						allDown = false
						break
					end
				end
				if not allDown then
					continue
				end
			else
				if b.dir == "dir" or b.dir == "any" then
					if not rs.hasDir then
						continue
					end
				elseif b.dir == "none" then
					if rs.hasDir then
						continue
					end
				else
					continue
				end
			end
			-- Корень (а): допустимость действия по контексту/substate/роли проверяется ДО дедупа по vkey.
			-- Иначе shot.normal (order раньше) забирает vkey D в without_ball, отбрасывается позже в materialize,
			-- а def.pressure/def.clear уже пропущены как проигравшие дедуп → пустой выход.
			if not isActionAllowed(e.action, rs) then
				continue
			end
			local score = #b.buttons * 100 + b.specificity * 3 + #b.mods * 12
			-- Корень (б): set.* приоритетнее shot.*/pass.* в substate penalty/setpiece
			-- (set.paneka/set.driven на ^Z+D конфликтуют с shot.flair на ^Z+D).
			if strIndexOf(e.action, "set.") == 0 and rs.substate ~= "normal" then
				score += 1000
			end
			-- :x2/:timed: свой timed-хвост — плюс; комбо-хвост с другой кнопкой (fake) — сильный минус, если кнопка хвоста не нажата.
			if b.timed then
				score += 250
			elseif b.hold then
				score += 40
			end
			if e.tailTimed then
				score += 25
			end
			if #b.mods == 0 and frame.modifiers ~= 0 then
				score -= 30
			end
			if b.combo and e.tailButton ~= nil and e.tailButton ~= e.mainButton then
				if (bit32.band(frame.buttons, bitMask(e.tailButton))) == 0 then
					score -= 500
				end
			end
			local _arg0 = {
				entry = e,
				score = score,
			}
			table.insert(raw, _arg0)
		end
		sortBy(raw, function(a, b2)
			local _condition = b2.score - a.score
			if not (_condition ~= 0 and _condition == _condition and _condition) then
				_condition = a.entry.order - b2.entry.order
			end
			return _condition
		end)
		local out = {}
		local usedActions = {}
		local usedMain = {}
		local timedWin = {}
		local timedDone = {}
		self.timedHitCount = 0
		-- Проход 1: :x2 / :timed ("D:x2", "D > D:timed", "E:x2").
		for _, c in raw do
			local e = c.entry
			local b = e.binding
			if not b.timed and not e.tailTimed then
				continue
			end
			local key0 = tapKeyOf(e.mainButton)
			local vkey = variantKeyOf(e.mainButton, b, rs.context)
			local prevTap = readTap(vkey)
			local isRepeat = prevTap ~= nil and frame.tick - prevTap <= self.doubleTapTicks and frame.tick ~= prevTap
			-- Корень (в): :x2/:timed не должен забирать кнопку, если она нажата подряд (тик-1 тоже нажат) —
			-- это удержание, а НЕ двойной тап. Двойной тап = два раздельных нажатия в окне.
			local heldFromPrev = btnPrev[key0] == frame.tick - 1
			if not isRepeat or heldFromPrev then
				if prevTap == nil or frame.tick - prevTap > self.doubleTapTicks then
					writeTap(vkey, frame.tick)
				end
				continue
			end
			clearTap(vkey)
			local _condition = timedDone[vkey]
			if not _condition then
				local _action = e.action
				_condition = (table.find(usedActions, _action) or 0) - 1 >= 0
			end
			if _condition then
				continue
			end
			timedDone[vkey] = true
			timedWin[key0] = true
			usedMain[vkey] = true
			local _action = e.action
			table.insert(usedActions, _action)
			self.timedHitCount += 1
			table.insert(out, c)
		end
		-- Проход 2: одиночные и :hold.
		for _, c in raw do
			local e = c.entry
			local b = e.binding
			if b.timed or e.tailTimed then
				continue
			end
			local _action = e.action
			if (table.find(usedActions, _action) or 0) - 1 >= 0 then
				continue
			end
			local key0 = tapKeyOf(e.mainButton)
			local vkey = variantKeyOf(e.mainButton, b, rs.context)
			if usedMain[vkey] then
				continue
			end
			local prevTap = readTap(vkey)
			local isRepeat = prevTap ~= nil and frame.tick - prevTap <= self.doubleTapTicks and frame.tick ~= prevTap
			-- Корень (в): подряд идущее нажатие кнопки — удержание, а не двойной тап (isRepeat не блокирует).
			local heldFromPrev = btnPrev[key0] == frame.tick - 1
			local timedFiredNow = timedWin[key0] == true
			-- В этом же тике кнопка уже забрана :x2/:timed — одиночные обвязки не эмитятся.
			-- :hold — исключение: удержание (подряд идущие тики) должно идти на КАЖДОМ тике;
			-- в тике, где всё же сработал x2 (напр. второй тап после разрыва), hold не эмитится (blockByTimed).
			if timedFiredNow and not (b.hold and e.mainButton ~= nil) then
				continue
			end
			if b.hold and b.x2 then
				continue
			end
			-- Если у этой кнопки сработал timed-вариант (повтор в окне) — одиночные действия той же кнопки не эмитятся.
			local blockByTimed = timedWin[key0] and #b.buttons == 1 and e.mainButton ~= nil
			if b.hold and e.mainButton ~= nil then
				-- :hold — эмитится на КАЖДОМ тике удержания (1,2,3,...).
				-- Подряд идущие тики (tick - lastHeld === 1) — это удержание, НЕ двойной тап:
				-- поэтому для подряд идущего тика hold не блокируется timed-веткой (она лишь фиксирует повтор,
				-- который должен срабатывать на первом нажатии ПОСЛЕ разрыва, например тик 5 после тика 1).
				local lastHeld = holdLast[vkey]
				local held = lastHeld ~= nil and frame.tick - lastHeld <= 1
				if not held then
					setHoldStart(vkey, frame.tick)
				end
				setHold(vkey, frame.tick)
				if blockByTimed and not held then
					continue
				end
				usedMain[vkey] = true
				local _action_1 = e.action
				table.insert(usedActions, _action_1)
				table.insert(out, c)
				if #out >= 4 then
					break
				end
				continue
			end
			-- Корень (г): DIR/мод-биндинги без кнопок (mainButton=null) эмитятся на КАЖДОМ тике,
			-- пока мод зажат и есть направление — «повтор в окне» к ним не применяется.
			-- Удержание (heldFromPrev) — тоже не двойной тап: кнопка нажата подряд, эмитим действие.
			if isRepeat and e.mainButton ~= nil and not heldFromPrev then
				continue
			end
			if prevTap == nil or frame.tick - prevTap > self.doubleTapTicks then
				writeTap(vkey, frame.tick)
			end
			if blockByTimed then
				continue
			end
			usedMain[vkey] = true
			local _action_1 = e.action
			table.insert(usedActions, _action_1)
			table.insert(out, c)
			if #out >= 4 then
				break
			end
		end
		-- Запоминаем тик нажатия каждой физически зажатой кнопки (для определения удержания на следующем тике).
		if mutateTimers then
			for _, c in raw do
				if c.entry.mainButton == nil then
					continue
				end
				btnPrev[tapKeyOf(c.entry.mainButton)] = frame.tick
			end
		end
		return out
	end
	function ActionResolver:materialize(h, frame, rs, ruleMap)
		local e = h.entry
		local b = e.binding
		local action = e.action
		-- resolve_rules: подмена пары по состоянию (например, def.pressure → def.clear при free+ownHalf):
		-- проигравший биндинг эмитит победителя пары. Победитель отображается на себя (без подмены).
		local mapped = ruleMap[action]
		if mapped ~= nil and mapped ~= action then
			action = mapped
		end
		-- Допустимость действия по контексту/substate/роли (единый helper с collectHits).
		if not isActionAllowed(action, rs) then
			return nil
		end
		local charge = 0
		if b.charge then
			charge = 1
		end
		return {
			playerId = frame.playerId,
			type = action,
			dir = self:moveDir(frame),
			charge = charge,
			tick = frame.tick,
			seq = frame.seq,
		}
	end
	function ActionResolver:moveDir(frame)
		local x = frame.move.x
		local z = frame.move.z
		local len = math.sqrt(x * x + z * z)
		if len < 1e-9 then
			return zero()
		end
		return {
			x = x / len,
			y = 0,
			z = z / len,
		}
	end
end
return {
	tokenLetter = tokenLetter,
	bitMask = bitMask,
	conditionMatches = conditionMatches,
	parseBinding = parseBinding,
	resolveRules = resolveRules,
	ActionResolver = ActionResolver,
}
