-- Compiled with roblox-ts v2.3.0
-- core/ai/styleSelector.ts — 9 стилей ИИ (канон TACTICS §12.7) + контрпрессинг-поля + выбор по ситуации.
-- AI-07-шаг1 (24.12): counterPressTicks/pressTriggers по §12.7; новые id — total_football/spartak/wing_play/direct/catenaccio.
-- Чистый TS strict, без движков/DOM/Set/Map/RegExp/BigInt/Date.now/math.random.
-- Источник чисел: match.json.ai.difficulty_presets (decision_ticks/error_mult/tackle_chance/use_finesse) — ядро;
--   match.json.ai.styles в конфиге отсутствует → профили стилей — fallback-таблица STYLE_TABLE_FALLBACK (при наличии cfg.match.ai.styles читается оттуда).
--* Триггеры контрпрессинга (TACTICS §12.2). 
--* Все четыре триггера (11v11-канон §12.6). 
local ALL_PRESS_TRIGGERS = { "pass_back", "pass_to_wing", "bad_touch", "pass_center_back" }
--[[
	* T-COACH1-шаг3а: пространственные триггеры Рангника (coaches/8 A2) — отдельный канал (spatialOn),
	 *  НЕ входят в §12.6/§12.7 «все4»: их ловит pressTriggerTick/Kind, реакция — только у
	 *  «все-триггерных» стилей (pressTriggers == ALL, §12.7 all). 
]]
local SPATIAL_PRESS_TRIGGERS = { "pass_square", "isolated_fullback" }
--[[
	* AI-08 (БЗ 2.26 A1; TACTICS §12.4): профиль rest-defence — структура за мячом при владении:
	 *  агрессивный пресет →2+1, сбалансированный →3+2, прагматик →5+1. 
]]
--* AI-08 (TACTICS §1.3/§13): розыгрыш вратаря — короткий через DEF | длинный вынос | sweeper-keeper. 
--* Дефолтный профиль стиля (без полей сложности). 
--[[
	*
	 * Fallback-таблица стилей (match.json.ai.styles отсутствует; не трогаем конфиги).
	 * Поля-числа — поведенческие веса 0..1, заданы как дефолтные профили ИИ (тикет).
	 
]]
local STYLE_TABLE_FALLBACK = {
	high_press = {
		id = "high_press",
		label = "Высокий прессинг",
		passBiasWeight = 0.5,
		pressAggression = 0.95,
		lineHeight = 0.9,
		tempo = 0.8,
		counterPressTicks = 360,
		pressTriggers = ALL_PRESS_TRIGGERS,
		restDefenceProfile = "2+1",
		gkBuildUp = "sweeper",
		transitionShotTicks = 0,
	},
	total_football = {
		id = "total_football",
		label = "Тотальный футбол",
		passBiasWeight = 0.8,
		pressAggression = 0.8,
		lineHeight = 0.7,
		tempo = 0.65,
		counterPressTicks = 300,
		pressTriggers = ALL_PRESS_TRIGGERS,
		restDefenceProfile = "2+1",
		gkBuildUp = "sweeper",
		transitionShotTicks = 0,
	},
	tiki_taka = {
		id = "tiki_taka",
		label = "Тики-така",
		passBiasWeight = 0.9,
		pressAggression = 0.55,
		lineHeight = 0.7,
		tempo = 0.45,
		counterPressTicks = 240,
		pressTriggers = { "pass_back", "bad_touch" },
		restDefenceProfile = "3+2",
		gkBuildUp = "short",
		transitionShotTicks = 0,
	},
	spartak = {
		id = "spartak",
		label = "Спартак-стиль",
		passBiasWeight = 0.5,
		pressAggression = 0.5,
		lineHeight = 0.5,
		tempo = 0.5,
		counterPressTicks = 180,
		pressTriggers = { "pass_back", "bad_touch" },
		restDefenceProfile = "3+2",
		gkBuildUp = "short",
		transitionShotTicks = 0,
	},
	wing_play = {
		id = "wing_play",
		label = "Игра флангами",
		passBiasWeight = 0.55,
		pressAggression = 0.45,
		lineHeight = 0.45,
		tempo = 0.7,
		counterPressTicks = 120,
		pressTriggers = { "pass_to_wing" },
		restDefenceProfile = "3+2",
		gkBuildUp = "short",
		transitionShotTicks = 0,
	},
	direct = {
		id = "direct",
		label = "Прямой футбол",
		passBiasWeight = 0.3,
		pressAggression = 0.4,
		lineHeight = 0.4,
		tempo = 0.85,
		counterPressTicks = 60,
		pressTriggers = { "pass_back" },
		restDefenceProfile = "3+2",
		gkBuildUp = "long",
		transitionShotTicks = 0,
	},
	catenaccio = {
		id = "catenaccio",
		label = "Катеначчо",
		passBiasWeight = 0.3,
		pressAggression = 0.3,
		lineHeight = 0.2,
		tempo = 0.35,
		counterPressTicks = 0,
		pressTriggers = {},
		restDefenceProfile = "5+1",
		gkBuildUp = "long",
		transitionShotTicks = 0,
	},
	counter = {
		id = "counter",
		label = "Контратака",
		passBiasWeight = 0.45,
		pressAggression = 0.35,
		lineHeight = 0.35,
		tempo = 0.9,
		counterPressTicks = 0,
		pressTriggers = {},
		restDefenceProfile = "5+1",
		gkBuildUp = "long",
		transitionShotTicks = 0,
	},
	park_the_bus = {
		id = "park_the_bus",
		label = "Автобус",
		passBiasWeight = 0.25,
		pressAggression = 0.15,
		lineHeight = 0.1,
		tempo = 0.25,
		counterPressTicks = 0,
		pressTriggers = {},
		restDefenceProfile = "5+1",
		gkBuildUp = "long",
		transitionShotTicks = 0,
	},
}
local AI_STYLE_IDS = { "high_press", "total_football", "tiki_taka", "spartak", "wing_play", "direct", "catenaccio", "counter", "park_the_bus" }
-- === AI-07-шаг3 (TACTICS §12.4/§12.6, БЗ 2.26) ===
--[[
	* Спецификация rest-defence по формату (§12.4): restMin/restMax — диапазон страховки за мячом
	 *  («всегда ≥ restDefenceCount»), pressers — максимум игроков в прессинге («Давят» §12.6). 
]]
local function restDefenceSpecFor(formatId)
	if formatId == "11v11" then
		return {
			restMin = 2,
			restMax = 3,
			pressers = 3,
		}
	end
	if formatId == "5v5" then
		return {
			restMin = 1,
			restMax = 2,
			pressers = 2,
		}
	end
	return {
		restMin = 1,
		restMax = 1,
		pressers = 1,
	}
end
--[[
	* Триггеры прессинга, доступные формату (§12.6): 3v3 — pass_back/bad_touch; 5v5 — +pass_to_wing;
	 *  11v11 — все 4 (включая pass_center_back). 
]]
local function formatPressTriggers(formatId)
	if formatId == "3v3" then
		return { "pass_back", "bad_touch" }
	end
	if formatId == "5v5" then
		return { "pass_back", "bad_touch", "pass_to_wing" }
	end
	local _array = {}
	local _length = #_array
	table.move(ALL_PRESS_TRIGGERS, 1, #ALL_PRESS_TRIGGERS, _length + 1, _array)
	return _array
end
--[[
	* Формат-фильтрация триггеров (§12.6): есть ли у стиля хотя бы один триггер этого формата —
	 *  без него контрпрессинг стиля не стартует (cpOn в AiSystem). 
]]
local function stylePressAvailable(profile, formatId)
	local avail = formatPressTriggers(formatId)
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
			do
				local j = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						j += 1
					else
						_shouldIncrement_1 = true
					end
					if not (j < #avail) then
						break
					end
					if profile.pressTriggers[i + 1] == avail[j + 1] then
						return true
					end
				end
			end
		end
	end
	return false
end
-- === AI-08 (TACTICS §13, БЗ 2.26 A1) ===
--[[
	* Лимит §13.3: build-up (short) в3v3 запрещён → длинный вынос; sweeper распределяет длинно
	 *  (длинные переводы — во всех форматах). 
]]
local function effectiveGkBuildUp(buildUp, formatId)
	if buildUp == "short" and formatId ~= "3v3" then
		return "short"
	end
	return "long"
end
--[[
	* A1 (БЗ 2.26): сколько глубоких полевых держит структуру за мячом при владении (rest-defence):
	 * 2+1 →3,3+2 →5,5+1 →6, но не больше outfield−1 (минимум1 игрок вперёд). 
]]
local function possessionHoldCount(profile, outfieldCount)
	local structural = if profile == "2+1" then 3 elseif profile == "3+2" then 5 else 6
	return math.min(structural, math.max(0, outfieldCount - 1))
end
--[[
	* A8 (БЗ 2.26): глубина задника —10–15 м позади мяча по профилю (агрессивный выше →10,
	 * прагматик ниже →15); якорь слайдера M10, калибровка перегоном200×2. 
]]
local function possessionHoldDepthM(profile)
	return if profile == "2+1" then 10 elseif profile == "3+2" then 12 else 15
end
-- ─────────── T-COACH1-шаг1: школьные пресеты ИИ (БЗ 2.25 A1/A3; план §14.12) ───────────
--* Школа тренерской философии (БЗ 2.25 §1: S1 позиционная … S5 реляционизм). 
local SCHOOL_IDS = { "S1", "S2", "S3", "S4", "S5" }
--[[
	* Профиль школы: дельты поверх базового стиля (A1: «школьные пресеты поверх AiStyleProfile»).
	 * Значения — [ДОПУЩЕНИЕ-калибровка] (2.25 A3: «значения калибровать перегоном200×2»);
	 * знаки — по ядрам школ из2.25 §1 (см. комментарии). 
]]
local SCHOOL_TABLE = {
	S1 = {
		id = "S1",
		label = "Позиционная",
		passBiasWeightDelta = 0.1,
		pressAggressionDelta = 0,
		lineHeightDelta = 0.05,
		tempoDelta = -0.05,
	},
	S2 = {
		id = "S2",
		label = "Гегенпрессинг",
		passBiasWeightDelta = -0.05,
		pressAggressionDelta = 0.15,
		lineHeightDelta = 0.1,
		tempoDelta = 0.1,
		counterPressTicks = 300,
	},
	S3 = {
		id = "S3",
		label = "Прагматизм",
		passBiasWeightDelta = -0.05,
		pressAggressionDelta = -0.1,
		lineHeightDelta = -0.15,
		tempoDelta = -0.05,
	},
	S4 = {
		id = "S4",
		label = "Тотальный",
		passBiasWeightDelta = 0.05,
		pressAggressionDelta = 0.05,
		lineHeightDelta = 0.1,
		tempoDelta = 0.05,
	},
	S5 = {
		id = "S5",
		label = "Реляционизм",
		passBiasWeightDelta = 0.05,
		pressAggressionDelta = -0.05,
		lineHeightDelta = 0,
		tempoDelta = 0.05,
	},
}
--[[
	* Школа из cfg.match.ai.school (H8: оверрайд в match.json; невалидное/нет ключа → undefined = без изменений).
	 * NOTE: prod readMatch не копирует "ai" (gap отдельной задачей — как у styles): в проде fallback-only. 
]]
local asObj
local function readSchoolId(cfg)
	local ai = if cfg then asObj((cfg.match).ai) else {}
	local v = ai.school
	if type(v) == "string" then
		local s = v
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #SCHOOL_IDS) then
					break
				end
				if SCHOOL_IDS[i + 1] == s then
					return s
				end
			end
		end
	end
	return nil
end
--[[
	* «Школа поверх стиля» (A1): дельты4-параметров с клэмпом0..1; прочие поля профиля не меняются.
	 * school=null → тот же профиль (инвариант: без cfg поведение бит-в-бит не меняется). 
]]
local function effectiveSchoolProfile(base, school)
	if school == nil then
		return base
	end
	local s = SCHOOL_TABLE[school]
	local clamp01 = function(x)
		return math.max(0, math.min(1, x))
	end
	local _object = table.clone(base)
	setmetatable(_object, nil)
	_object.passBiasWeight = clamp01(base.passBiasWeight + s.passBiasWeightDelta)
	_object.pressAggression = clamp01(base.pressAggression + s.pressAggressionDelta)
	_object.lineHeight = clamp01(base.lineHeight + s.lineHeightDelta)
	_object.tempo = clamp01(base.tempo + s.tempoDelta)
	_object.counterPressTicks = if s.counterPressTicks ~= nil then math.max(0, math.min(360, s.counterPressTicks)) else base.counterPressTicks
	return _object
end
-- ─────────── T-COACH1-шаг3б: club-DNA Эредивизи (БЗ 2.28 A1/A6) ───────────
--* Клуб D1 (2.28,18 шт): архетипы-профили; имена тренеров — IP-этап (A6), в симе — только клуб-ид. 
local CLUB_DNA_IDS = { "ajax", "psv", "feyenoord", "twente", "az", "nec", "utrecht", "groningen", "heerenveen", "ado", "cambuur", "willem2", "excelsior", "telstar", "goahead", "fortuna", "pec", "sparta" }
--[[
	* Пресет клуба: школа (×дельты) + опциональные якоря2.28 A1. Значения дельт —
	 *  [АРХЕТИПЫ-ДОПУЩЕНИЕ] по правилу дефолта2.28 §1 (топ=S1/S2, середина=S3×S4, аутсайдер=S3). 
]]
local CLUB_DNA_TABLE = {
	ajax = {
		id = "ajax",
		label = "Ajax",
		school = "S1",
		restDefenceProfile = "2+1",
		passBiasWeightDelta = 0.05,
		pressAggressionDelta = 0.05,
	},
	psv = {
		id = "psv",
		label = "PSV",
		school = "S2",
		counterPressTicks = 360,
		lineHeightDelta = 0.05,
		pressAggressionDelta = 0.05,
	},
	feyenoord = {
		id = "feyenoord",
		label = "Feyenoord",
		school = "S3",
		tempoDelta = 0.1,
	},
	twente = {
		id = "twente",
		label = "Twente",
		school = "S3",
		restDefenceProfile = "5+1",
		lineHeightDelta = -0.05,
	},
	az = {
		id = "az",
		label = "AZ",
		school = "S1",
	},
	nec = {
		id = "nec",
		label = "NEC",
		school = "S3",
		tempoDelta = 0.05,
	},
	utrecht = {
		id = "utrecht",
		label = "Utrecht",
		school = "S3",
		tempoDelta = 0.05,
	},
	groningen = {
		id = "groningen",
		label = "Groningen",
		school = "S3",
		tempoDelta = 0.05,
	},
	heerenveen = {
		id = "heerenveen",
		label = "Heerenveen",
		school = "S3",
		tempoDelta = 0.05,
	},
	ado = {
		id = "ado",
		label = "ADO",
		school = "S3",
		restDefenceProfile = "5+1",
		pressAggressionDelta = -0.05,
	},
	cambuur = {
		id = "cambuur",
		label = "Cambuur",
		school = "S3",
		restDefenceProfile = "5+1",
		pressAggressionDelta = -0.05,
	},
	willem2 = {
		id = "willem2",
		label = "Willem II",
		school = "S3",
		restDefenceProfile = "5+1",
		pressAggressionDelta = -0.05,
	},
	excelsior = {
		id = "excelsior",
		label = "Excelsior",
		school = "S3",
	},
	telstar = {
		id = "telstar",
		label = "Telstar",
		school = "S3",
	},
	goahead = {
		id = "goahead",
		label = "Go Ahead",
		school = "S3",
	},
	fortuna = {
		id = "fortuna",
		label = "Fortuna",
		school = "S3",
	},
	pec = {
		id = "pec",
		label = "PEC",
		school = "S3",
	},
	sparta = {
		id = "sparta",
		label = "Sparta",
		school = "S3",
	},
}
--* Клуб из строки (MatchOptions.aiClubs); невалидное → undefined (без пресета). 
local function normalizeClubId(v)
	if v == nil then
		return nil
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
			if not (i < #CLUB_DNA_IDS) then
				break
			end
			if CLUB_DNA_IDS[i + 1] == v then
				return v
			end
		end
	end
	return nil
end
--* «Клуб поверх профиля» (2.28 A1): клубная школа + клуб-дельты/якоря; club=undefined → бит-в-бит. 
local function clubDnaProfile(base, club)
	if club == nil then
		return base
	end
	local c = CLUB_DNA_TABLE[club]
	local out = effectiveSchoolProfile(base, c.school)
	local clamp01 = function(x)
		return math.max(0, math.min(1, x))
	end
	local _object = table.clone(out)
	setmetatable(_object, nil)
	_object.passBiasWeight = if c.passBiasWeightDelta ~= nil then clamp01(out.passBiasWeight + c.passBiasWeightDelta) else out.passBiasWeight
	_object.pressAggression = if c.pressAggressionDelta ~= nil then clamp01(out.pressAggression + c.pressAggressionDelta) else out.pressAggression
	_object.lineHeight = if c.lineHeightDelta ~= nil then clamp01(out.lineHeight + c.lineHeightDelta) else out.lineHeight
	_object.tempo = if c.tempoDelta ~= nil then clamp01(out.tempo + c.tempoDelta) else out.tempo
	_object.restDefenceProfile = if c.restDefenceProfile ~= nil then c.restDefenceProfile else out.restDefenceProfile
	_object.counterPressTicks = if c.counterPressTicks ~= nil then math.max(0, math.min(360, c.counterPressTicks)) else out.counterPressTicks
	local r = _object
	return r
end
--* Нормализация id стиля ИИ: валидный id одного из 4 стилей, иначе undefined. 
--* T-COACH1-шаг3в-б б1: дельты структурных параметров под фазу владения. 
--* Морфинг-спека: два под-профиля по триггеру владения (2.25.13: in-poss ↔ OOP). 
--[[
	* Параметры морфинга для фазы: hasBall=нашё ли владение (триггер — ownerTeam, спека б1).
	 *  Без morph → undefined (бит-в-бит поведения). Дельты НЕ клэмпятся здесь — применяются
	 *  в точке использования (lineRatio/spd/width). 
]]
local function morphParamsFor(profile, hasBall)
	local m = profile.morph
	if m == nil then
		return nil
	end
	return if hasBall then m.inPossession else m.outOfPossession
end
--[[
	* T-COACH1-шаг3в-а (2.25.15 A1): словарь «вариантов под соперника» — [ДОПУЩЕНИЕ-конфигурация
	 *  по смыслу: против пресса → глубже/ниже темп, против блока → перегруз-изоляция]. 
]]
local ADAPTATION_TABLE = {
	tiki_taka = {
		tempo = 0.55,
	},
	high_press = {
		tempo = 0.7,
		passBiasWeight = 0.6,
	},
	total_football = {
		tempo = 0.65,
	},
	catenaccio = {
		tempo = 0.65,
		lineHeight = 0.55,
	},
	counter = {
		tempo = 0.65,
	},
	park_the_bus = {
		tempo = 0.6,
	},
	wing_play = {
		passBiasWeight = 0.6,
	},
	direct = {
		tempo = 0.65,
	},
	spartak = {
		tempo = 0.65,
	},
}
--* Вариант-профиль под соперника (oppStyleId мусор/нет варианта → бит-в-бит base). 
local function effectiveAdaptedProfile(base, oppStyleId)
	if oppStyleId == nil then
		return base
	end
	local v = ADAPTATION_TABLE[oppStyleId]
	if v == nil then
		return base
	end
	local c01 = function(x)
		return math.max(0, math.min(1, x))
	end
	local _object = table.clone(base)
	setmetatable(_object, nil)
	local out = _object
	if v.lineHeight ~= nil then
		out.lineHeight = c01(v.lineHeight)
	end
	if v.tempo ~= nil then
		out.tempo = c01(v.tempo)
	end
	if v.passBiasWeight ~= nil then
		out.passBiasWeight = c01(v.passBiasWeight)
	end
	return out
end
local function normalizeAiStyleId(raw)
	if raw == "high_press" or raw == "total_football" or raw == "tiki_taka" or raw == "spartak" or raw == "wing_play" or raw == "direct" or raw == "catenaccio" or raw == "counter" or raw == "park_the_bus" then
		return raw
	end
	return nil
end
--* Fallback difficulty_presets (если cfg.match.ai.difficulty_presets отсутствует). 
local DIFFICULTY_FALLBACK = {
	easy = {
		decision_ticks = 24,
		error_mult = 1.6,
		tackle_chance = 0.45,
		use_finesse = false,
	},
	normal = {
		decision_ticks = 12,
		error_mult = 1.0,
		tackle_chance = 0.65,
		use_finesse = true,
	},
	hard = {
		decision_ticks = 5,
		error_mult = 0.65,
		tackle_chance = 0.85,
		use_finesse = true,
	},
}
--* Пороги выбора стиля по счёту/времени (дефолты тикета, не из конфига). 
local STYLE_RULES = {
	losingThreshold = 0,
	bigLead = 2,
	lateMinute = 75,
}
function asObj(v)
	return if type(v) == "table" then v else {}
end
local function num(v, fallback)
	return if type(v) == "number" and math.isfinite(v) then v else fallback
end
--* Значение-enum из конфига: строка из allowed, иначе fallback (H8: override в match.json.ai.styles). 
local function oneOf(v, fallback, allowed)
	if type(v) == "string" then
		local s = v
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #allowed) then
					break
				end
				if allowed[i + 1] == s then
					return s
				end
			end
		end
	end
	return fallback
end
--* Прочитать difficulty_presets из cfg.match.ai (fallback DIFFICULTY_FALLBACK). 
local function readDifficultyPreset(cfg, difficulty)
	local fb = DIFFICULTY_FALLBACK[difficulty]
	local ai = if cfg then asObj((cfg.match).ai) else {}
	local presets = asObj(ai.difficulty_presets)
	local p = asObj(presets[difficulty])
	return {
		decision_ticks = num(p.decision_ticks, fb.decision_ticks),
		error_mult = num(p.error_mult, fb.error_mult),
		tackle_chance = num(p.tackle_chance, fb.tackle_chance),
		use_finesse = if type(p.use_finesse) == "boolean" then (p.use_finesse) else fb.use_finesse,
	}
end
--* Прочитать базовый профиль стиля: cfg.match.ai.styles[id] (если есть) иначе STYLE_TABLE_FALLBACK[id]. 
local function readStyleBase(cfg, id)
	local fb = STYLE_TABLE_FALLBACK[id]
	local ai = if cfg then asObj((cfg.match).ai) else {}
	local styles = asObj(ai.styles)
	local s = asObj(styles[id])
	return {
		id = id,
		label = if type(s.label) == "string" then (s.label) else fb.label,
		passBiasWeight = num(s.passBiasWeight, fb.passBiasWeight),
		pressAggression = num(s.pressAggression, fb.pressAggression),
		lineHeight = num(s.lineHeight, fb.lineHeight),
		tempo = num(s.tempo, fb.tempo),
		counterPressTicks = num(s.counterPressTicks, fb.counterPressTicks),
		pressTriggers = fb.pressTriggers,
		restDefenceProfile = oneOf(s.restDefenceProfile, fb.restDefenceProfile, { "2+1", "3+2", "5+1" }),
		gkBuildUp = oneOf(s.gkBuildUp, fb.gkBuildUp, { "short", "long", "sweeper" }),
		transitionShotTicks = math.max(0, num(s.transitionShotTicks, fb.transitionShotTicks)),
	}
end
--* Детерминированный выбор стиля по ситуации: проигрываем → high_press; ведём крупно в конце → park_the_bus; ведём → counter; иначе → tiki_taka. 
local function pickStyleBySituation(scoreDiff, minute)
	if scoreDiff < STYLE_RULES.losingThreshold then
		return "high_press"
	end
	if scoreDiff >= STYLE_RULES.bigLead and minute >= STYLE_RULES.lateMinute then
		return "park_the_bus"
	end
	if scoreDiff > 0 then
		return "counter"
	end
	return "tiki_taka"
end
--[[
	*
	 * Выбор профиля ИИ-стиля.
	 * Если styleId задан — берётся он; иначе — pickStyleBySituation(scoreDiff ?? 0, minute ?? 0).
	 * difficulty (default "normal") берёт decisionTicks/tackleChance/errorMult/useFinesse из match.json.ai.difficulty_presets.
	 
]]
local function selectAiStyle(cfg, opts)
	local o = opts or {}
	local difficulty = if o.difficulty ~= nil then o.difficulty else "normal"
	local scoreDiff = if o.scoreDiff ~= nil then o.scoreDiff else 0
	local minute = if o.minute ~= nil then o.minute else 0
	local id = if o.styleId ~= nil then o.styleId else pickStyleBySituation(scoreDiff, minute)
	local base = readStyleBase(cfg, id)
	local dp = readDifficultyPreset(cfg, difficulty)
	local _object = table.clone(base)
	setmetatable(_object, nil)
	_object.decisionTicks = dp.decision_ticks
	_object.tackleChance = dp.tackle_chance
	_object.errorMult = dp.error_mult
	_object.useFinesse = dp.use_finesse
	_object.difficulty = difficulty
	local profile = _object
	-- T-COACH1-шаг1 (2.25 A1): школа из cfg.match.ai.school поверх базового стиля.
	return effectiveSchoolProfile(profile, readSchoolId(cfg))
end
-- ─────────── T-COACH1-шаг3в-в: тренерские пресеты (БЗ coaches/2.25.19–29, plan:343/344) ───────────
--* Нейтральные архетип-пресеты тренеров (IP A6: без имён реальных лиц — решение владельца). 
local COACH_PRESET_IDS = { "midblock_master", "invert_architect", "squad_selector", "rotation_master", "overload_isolator", "numeric_overload", "era_manager", "youth_builder", "individual_messages", "onboarding_guru", "provoker", "adaptive_pragmatist", "morph_master", "gasperrini", "bielsa" }
--[[
	* Пресет тренера: layer=match — профильные дельты/флаги; layer=career — pendingMechanics
	 *  (нет механики в матче → Волна7/кластеры A–B). 
]]
local COACH_PRESETS = {
	midblock_master = {
		id = "midblock_master",
		label = "Мастер-мидблок",
		source = "coaches/2.25.19",
		layer = "match",
		school = "S3",
		lineHeightDelta = -0.05,
		pressAggressionDelta = -0.05,
	},
	invert_architect = {
		id = "invert_architect",
		label = "Архитектор-инверсия",
		source = "coaches/2.25.20",
		layer = "match",
		school = "S1",
		passBiasWeightDelta = 0.05,
		tempoDelta = 0.05,
		pendingMechanics = { "fb_invert" },
	},
	squad_selector = {
		id = "squad_selector",
		label = "Селектор-ролей",
		source = "coaches/2.25.21",
		layer = "match",
		school = "S4",
		pressAggressionDelta = 0.05,
		pendingMechanics = { "morphing" },
	},
	rotation_master = {
		id = "rotation_master",
		label = "Мастер-ротаций",
		source = "coaches/2.25.22",
		layer = "career",
		school = "S4",
		pendingMechanics = { "rotation" },
	},
	overload_isolator = {
		id = "overload_isolator",
		label = "Перегруз-изолятор",
		source = "coaches/2.25.23",
		layer = "match",
		school = "S1",
		tempoDelta = 0.05,
		passBiasWeightDelta = 0.05,
		manMarking = true,
	},
	numeric_overload = {
		id = "numeric_overload",
		label = "Числовой-перегруз",
		source = "coaches/2.25.24",
		layer = "match",
		school = "S4",
		tempoDelta = 0.05,
		pendingMechanics = { "restart_carousel" },
	},
	era_manager = {
		id = "era_manager",
		label = "Менеджер-эпох",
		source = "coaches/2.25.25",
		layer = "career",
		school = "S3",
		pendingMechanics = { "era_rule" },
	},
	youth_builder = {
		id = "youth_builder",
		label = "Строитель-молодёжи",
		source = "coaches/2.25.26",
		layer = "career",
		school = "S1",
		pendingMechanics = { "academy" },
	},
	individual_messages = {
		id = "individual_messages",
		label = "Индивидуал-коммуникатор",
		source = "coaches/2.25.28",
		layer = "career",
		school = "S3",
		pendingMechanics = { "individual_messages" },
	},
	onboarding_guru = {
		id = "onboarding_guru",
		label = "Гуру-онбординга",
		source = "coaches/2.25.29",
		layer = "career",
		school = "S3",
		pendingMechanics = { "onboarding" },
	},
	provoker = {
		id = "provoker",
		label = "Провокатор",
		source = "coaches/2.25.18",
		layer = "match",
		school = "S1",
		provocationBait = true,
		tempoJump = true,
	},
	adaptive_pragmatist = {
		id = "adaptive_pragmatist",
		label = "Адаптивный-прагматик",
		source = "coaches/2.25.15",
		layer = "match",
		school = "S3",
	},
	morph_master = {
		id = "morph_master",
		label = "Мастер-морфинга",
		source = "coaches/2.25.13",
		layer = "match",
		school = "S2",
		morph = {
			inPossession = {
				lineHeightDelta = 0.05,
				widthDelta = 0.1,
			},
			outOfPossession = {
				lineHeightDelta = -0.05,
				widthDelta = -0.15,
				pressAggressionDelta = 0.05,
			},
		},
	},
	gasperrini = {
		id = "gasperrini",
		label = "Мастер-опеки",
		source = "coaches/2.25.16",
		layer = "match",
		school = "S2",
		manMarking = true,
	},
	bielsa = {
		id = "bielsa",
		label = "Умный-хаос",
		source = "coaches/2.25.17",
		layer = "match",
		school = "S2",
		manMarking = true,
		spareCenterBack = true,
		pressAggressionDelta = 0.05,
	},
}
--* Пресет из строки (MatchOptions.aiCoaches); невалидное → undefined. 
local function normalizeCoachId(v)
	if v == nil then
		return nil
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
			if not (i < #COACH_PRESET_IDS) then
				break
			end
			if COACH_PRESET_IDS[i + 1] == v then
				return v
			end
		end
	end
	return nil
end
--* Применение пресета: дельты (c01) + флаги + якоря поверх base. 
local function coachPresetApply(base, c)
	local c01 = function(x)
		return math.max(0, math.min(1, x))
	end
	local _object = table.clone(base)
	setmetatable(_object, nil)
	local out = _object
	if c.passBiasWeightDelta ~= nil then
		out.passBiasWeight = c01(base.passBiasWeight + c.passBiasWeightDelta)
	end
	if c.pressAggressionDelta ~= nil then
		out.pressAggression = c01(base.pressAggression + c.pressAggressionDelta)
	end
	if c.lineHeightDelta ~= nil then
		out.lineHeight = c01(base.lineHeight + c.lineHeightDelta)
	end
	if c.tempoDelta ~= nil then
		out.tempo = c01(base.tempo + c.tempoDelta)
	end
	if c.provocationBait == true then
		out.provocationBait = true
	end
	if c.tempoJump == true then
		out.tempoJump = true
	end
	if c.restDefenceProfile ~= nil then
		out.restDefenceProfile = c.restDefenceProfile
	end
	if c.counterPressTicks ~= nil then
		out.counterPressTicks = math.max(0, math.min(360, c.counterPressTicks))
	end
	if c.morph ~= nil then
		out.morph = c.morph
	end
	if c.manMarking == true then
		out.manMarking = true
	end
	if c.spareCenterBack == true then
		out.spareCenterBack = true
	end
	return out
end
--* «Тренер поверх клуба» (2.28 A2): дельты/флаги пресета; id=undefined → бит-в-бит. 
local function coachPresetProfile(base, id)
	if id == nil then
		return base
	end
	return coachPresetApply(base, COACH_PRESETS[id])
end
return {
	restDefenceSpecFor = restDefenceSpecFor,
	formatPressTriggers = formatPressTriggers,
	stylePressAvailable = stylePressAvailable,
	effectiveGkBuildUp = effectiveGkBuildUp,
	possessionHoldCount = possessionHoldCount,
	possessionHoldDepthM = possessionHoldDepthM,
	readSchoolId = readSchoolId,
	effectiveSchoolProfile = effectiveSchoolProfile,
	normalizeClubId = normalizeClubId,
	clubDnaProfile = clubDnaProfile,
	morphParamsFor = morphParamsFor,
	effectiveAdaptedProfile = effectiveAdaptedProfile,
	normalizeAiStyleId = normalizeAiStyleId,
	readDifficultyPreset = readDifficultyPreset,
	readStyleBase = readStyleBase,
	pickStyleBySituation = pickStyleBySituation,
	selectAiStyle = selectAiStyle,
	normalizeCoachId = normalizeCoachId,
	coachPresetApply = coachPresetApply,
	coachPresetProfile = coachPresetProfile,
	ALL_PRESS_TRIGGERS = ALL_PRESS_TRIGGERS,
	SPATIAL_PRESS_TRIGGERS = SPATIAL_PRESS_TRIGGERS,
	STYLE_TABLE_FALLBACK = STYLE_TABLE_FALLBACK,
	AI_STYLE_IDS = AI_STYLE_IDS,
	SCHOOL_IDS = SCHOOL_IDS,
	SCHOOL_TABLE = SCHOOL_TABLE,
	CLUB_DNA_IDS = CLUB_DNA_IDS,
	CLUB_DNA_TABLE = CLUB_DNA_TABLE,
	ADAPTATION_TABLE = ADAPTATION_TABLE,
	DIFFICULTY_FALLBACK = DIFFICULTY_FALLBACK,
	STYLE_RULES = STYLE_RULES,
	COACH_PRESET_IDS = COACH_PRESET_IDS,
	COACH_PRESETS = COACH_PRESETS,
}
