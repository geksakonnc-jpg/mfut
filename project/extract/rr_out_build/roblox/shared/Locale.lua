-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/shared/Locale.ts — ресурс строк RU/EN для Roblox UI (H10.3).
-- Базовые строки — из assets/design_system.json (localeTokens.strings, H10-T2, файл заморожен).
-- Дополнительные строки UI добавлены здесь (тот же ресурс, без хардкод-текста в экранах).
-- Кросс-платформенный модуль (Node/Vitest + roblox-ts).
local designSystemJson = TS.import(script, game:GetService("ReplicatedStorage"), "assets", "design_system")
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local objectKeys = _luau.objectKeys
local strReplaceLiteral = _luau.strReplaceLiteral
local LOCALE_JSON = designSystemJson
local SUPPLEMENTAL_RU = {
	["common.retry"] = "Повторить",
	["common.menu"] = "Меню",
	["common.on"] = "Вкл",
	["common.off"] = "Выкл",
	["common.plus"] = "+",
	["common.minus"] = "-",
	["common.soon"] = "Скоро",
	["common.loading"] = "Загрузка…",
	["half.first"] = "1-й тайм",
	["half.second"] = "2-й тайм",
	["banner.kickoff"] = "Розыгрыш",
	["banner.goal"] = "ГОЛ!",
	["banner.out_touch"] = "Аут",
	["banner.out_goal_left"] = "Аут у ворот",
	["banner.out_goal_right"] = "Аут у ворот",
	["banner.goal_kick"] = "Удар от ворот",
	["banner.foul"] = "Фол",
	["banner.penalty"] = "Пенальти!",
	["banner.ball_held_gk"] = "Мяч у вратаря",
	["banner.half_time"] = "Перерыв",
	["banner.full_time"] = "Матч окончен",
	["banner.ball_kick"] = "Удар",
	["banner.pass"] = "Пас",
	["banner.shot"] = "Удар!",
	["banner.tackle"] = "Отбор",
	["banner.tackle_hit"] = "Отбор",
	["banner.slide"] = "Подкат",
	["banner.stumble"] = "Спотыкание",
	["banner.knockdown"] = "Падение",
	["banner.post_hit"] = "Штанга!",
	["banner.gk_save"] = "Сейв!",
	["banner.gk_hold_start"] = "Мяч зафиксирован",
	["banner.set_piece"] = "Стандарт",
	["banner.substitution"] = "Замена",
	["banner.offside"] = "Офсайд",
	["setpiece.normal"] = "Стандарт",
	["setpiece.finesse"] = "Финт",
	["setpiece.power"] = "Сила",
	["setpiece.panenka"] = "Паненка",
	["hud.tactic"] = "Тактика: {value}",
	["hud.passTarget"] = "Пас → #{id}",
	["hud.waitingPlayers"] = "Ожидание игроков…",
	["hud.team0"] = "Хозяева",
	["hud.team1"] = "Гости",
	["hud.mismatch"] = "Версия HUD не совпадает: ожидается {expected}, получено {actual}",
	["hud.stamina"] = "Стамина",
	["hud.charge"] = "Заряд",
	["hud.restart"] = "Ввод {team}: {kind}",
	["restart.kickoff"] = "Розыгрыш",
	["restart.goal_kick"] = "Удар от ворот",
	["restart.corner"] = "Угловой",
	["restart.throw_in"] = "Вбрасывание",
	["restart.free_kick"] = "Свободный удар",
	["lobby.title"] = "МУТАНГОЛ",
	["lobby.subtitle"] = "Аркадный футбол 3v3",
	["lobby.firstLaunchTip"] = "Сразу матч 3v3: играй и забивай!",
	["lobby.customizeTitle"] = "Настройка матча",
	["lobby.format"] = "Формат",
	["lobby.mode"] = "Режим",
	["lobby.stadium"] = "Стадион",
	["lobby.mode.arcade"] = "Аркада",
	["lobby.mode.sim"] = "Симуляция",
	["lobby.format.3v3"] = "3v3",
	["lobby.format.5v5"] = "5v5",
	["lobby.format.11v11"] = "11v11",
	["lobby.stadium.default"] = "Классика 60×40",
	["lobby.social"] = "Играть с друзьями",
	["lobby.social.friends"] = "Пригласить друзей",
	["lobby.social.invites"] = "Инвайты",
	["lobby.social.privateServer"] = "Приватный сервер",
	["lobby.social.party"] = "Пати",
	["lobby.social.note"] = "Roblox-нативные приглашения",
	["lobby.start"] = "В матч",
	["lobby.cancel"] = "Отмена",
	["lobby.sessionGoalsTitle"] = "Цели сессии",
	["lobby.goal.score"] = "Забить гол",
	["lobby.goal.goalPass"] = "Голевой пас",
	["lobby.goal.tackleOrSave"] = "Отбор или сейв",
	["lobby.goalDone"] = "Готово!",
	["lobby.flexReward"] = "Флекс: {goal}!",
	["lobby.nextUnlock"] = "Далее откроется: {item}",
	["lobby.unlock.celebration"] = "празднование гола",
	["lobby.unlock.awayKit"] = "гостевая форма",
	["lobby.unlock.stadiumLights"] = "огни стадиона",
	["lobby.unlock.captainArmband"] = "капитанская повязка",
	["lobby.sessionOnly"] = "Только на эту сессию",
	["lobby.tutorial"] = "Повторить обучение",
	["lobby.settings"] = "Настройки",
	["lobby.backToMenu"] = "В меню",
	["loading.title"] = "Подключение к матчу…",
	["loading.tip1"] = "Спринт + подкат = подкат в скольжении",
	["loading.tip2"] = "Удерживай удар для силы, не перезаряжай",
	["loading.tip3"] = "Свайп по стику — финт",
	["loading.tip4"] = "Зелёная зона шкалы заряда — безопасно",
	["loading.timer"] = "Время: {s} с",
	["loading.cancel"] = "Отмена",
	["loading.tip"] = "Совет",
	["loading.waiting"] = "Ожидание игроков…",
	["loading.progress"] = "Загрузка {p}%",
	["resync.title"] = "Пересинхронизация…",
	["resync.reason.tickGap"] = "Пропуск снапшотов — запрашиваем полное состояние",
	["resync.reason.tickRegression"] = "Матч перезапущен — синхронизируемся",
	["resync.reason.reconnect"] = "Связь с сервером потеряна — переподключаемся",
	["resync.reason.timeout"] = "Сервер не отвечает",
	["resync.reason.hudMismatch"] = "Версия HUD не совпадает",
	["resync.retry"] = "Повторить",
	["resync.backToMenu"] = "В меню",
	["resync.waiting"] = "Ждём ответ сервера…",
	["spectator.title"] = "Вы наблюдаете за матчем",
	["spectator.join"] = "В игру",
	["spectator.waiting"] = "Ищем свободный слот…",
	["spectator.auto"] = "Вход через {s} с",
	["spectator.noSlot"] = "Все места заняты — вы в очереди",
	["tutorial.title"] = "Обучение",
	["tutorial.hint.move"] = "Двигай стик, чтобы бежать",
	["tutorial.hint.shoot"] = "Удерживай удар для силы",
	["tutorial.hint.pass"] = "Пасуй партнёру",
	["tutorial.hint.tackle"] = "Подкат отбирает мяч",
	["tutorial.hint.sprint"] = "Спринт помогает догнать мяч",
	["tutorial.hint.switch"] = "Смена игрока",
	["tutorial.step"] = "{n}/{total}",
	["tutorial.done"] = "Обучение завершено",
	["tutorial.replay"] = "Повторить обучение",
	["result.title"] = "Матч окончен",
	["result.win"] = "Победа!",
	["result.draw"] = "Ничья",
	["result.lose"] = "Поражение",
	["result.mvp"] = "MVP: #{id}",
	["result.stats"] = "Статистика",
	["result.goals"] = "Голы: {n}",
	["result.shots"] = "Удары: {n}",
	["result.passes"] = "Пасы: {n}",
	["result.tackles"] = "Отборы: {n}",
	["result.saves"] = "Сейвы: {n}",
	["result.again"] = "Ещё матч",
	["result.toMenu"] = "В меню",
	["result.shotCard"] = "Карточка удара — скоро",
	["result.xp"] = "XP и уровень — в следующем обновлении",
	["result.firstGoalFlex"] = "Первый гол — это вау!",
	["result.noStats"] = "Пока нет событий",
	["settings.master"] = "Общая громкость",
	["settings.music"] = "Музыка",
	["settings.sfx"] = "Эффекты",
	["settings.mute"] = "Без звука",
	["settings.quality.low"] = "Низкое",
	["settings.quality.med"] = "Среднее",
	["settings.quality.high"] = "Высокое",
	["settings.uiScale"] = "Масштаб интерфейса",
	["settings.colorBlind"] = "Цветовая слепота",
	["settings.colorBlind.off"] = "Выкл",
	["settings.colorBlind.protanopia"] = "Протанопия",
	["settings.colorBlind.deuteranopia"] = "Дейтеранопия",
	["settings.colorBlind.tritanopia"] = "Тританопия",
	["settings.reducedEffects"] = "Меньше эффектов",
	["settings.language.ru"] = "Русский",
	["settings.language.en"] = "English",
	["settings.onlineNote"] = "Онлайн-матч не ставится на паузу",
	["settings.replayTutorial"] = "Повторить обучение",
	["settings.back"] = "Закрыть",
	["settings.menuButton"] = "Настройки",
	["settings.teamShapes"] = "Формы команд: круг / квадрат",
	["mobile.pass"] = "Пас",
	["mobile.shoot"] = "Удар",
	["mobile.tackle"] = "Отбор",
	["mobile.sprint"] = "Спринт",
	["mobile.switch"] = "Смена",
	["mobile.move"] = "Ход",
	["mobile.press"] = "Ввод",
	["echo.autoSwitch"] = "Автопереключение: #{id}",
	["hint.pass.ground"] = "Пас",
	["hint.pass.through"] = "Пас вразрез",
	["hint.pass.lofted"] = "Навес",
	["hint.shot.normal"] = "Удар",
	["hint.shot.finesse"] = "Финт-удар",
	["hint.shot.chip"] = "Черпак",
	["hint.tackle.standing"] = "Отбор",
	["hint.tackle.slide"] = "Подкат",
	["hint.sprint"] = "Спринт",
	["hint.switch"] = "Смена",
}
local SUPPLEMENTAL_EN = {
	["common.retry"] = "Retry",
	["common.menu"] = "Menu",
	["common.on"] = "On",
	["common.off"] = "Off",
	["common.plus"] = "+",
	["common.minus"] = "-",
	["common.soon"] = "Soon",
	["common.loading"] = "Loading…",
	["half.first"] = "1st half",
	["half.second"] = "2nd half",
	["banner.kickoff"] = "Kick-off",
	["banner.goal"] = "GOAL!",
	["banner.out_touch"] = "Throw-in",
	["banner.out_goal_left"] = "Goal line out",
	["banner.out_goal_right"] = "Goal line out",
	["banner.goal_kick"] = "Goal kick",
	["banner.foul"] = "Foul",
	["banner.penalty"] = "Penalty!",
	["banner.ball_held_gk"] = "Keeper holds",
	["banner.half_time"] = "Half-time",
	["banner.full_time"] = "Full-time",
	["banner.ball_kick"] = "Kick",
	["banner.pass"] = "Pass",
	["banner.shot"] = "Shot!",
	["banner.tackle"] = "Tackle",
	["banner.tackle_hit"] = "Tackle",
	["banner.slide"] = "Slide",
	["banner.stumble"] = "Stumble",
	["banner.knockdown"] = "Knockdown",
	["banner.post_hit"] = "Post!",
	["banner.gk_save"] = "Save!",
	["banner.gk_hold_start"] = "Ball held",
	["banner.set_piece"] = "Set piece",
	["banner.substitution"] = "Substitution",
	["banner.offside"] = "Offside",
	["setpiece.normal"] = "Set piece",
	["setpiece.finesse"] = "Finesse",
	["setpiece.power"] = "Power",
	["setpiece.panenka"] = "Panenka",
	["hud.tactic"] = "Tactic: {value}",
	["hud.passTarget"] = "Pass → #{id}",
	["hud.waitingPlayers"] = "Waiting for players…",
	["hud.team0"] = "Home",
	["hud.team1"] = "Away",
	["hud.mismatch"] = "HUD version mismatch: expected {expected}, got {actual}",
	["hud.stamina"] = "Stamina",
	["hud.charge"] = "Charge",
	["hud.restart"] = "Restart {team}: {kind}",
	["restart.kickoff"] = "Kick-off",
	["restart.goal_kick"] = "Goal kick",
	["restart.corner"] = "Corner",
	["restart.throw_in"] = "Throw-in",
	["restart.free_kick"] = "Free kick",
	["lobby.title"] = "MUTANGOL",
	["lobby.subtitle"] = "Arcade football 3v3",
	["lobby.firstLaunchTip"] = "Straight into a 3v3 match: play and score!",
	["lobby.customizeTitle"] = "Match Setup",
	["lobby.format"] = "Format",
	["lobby.mode"] = "Mode",
	["lobby.stadium"] = "Stadium",
	["lobby.mode.arcade"] = "Arcade",
	["lobby.mode.sim"] = "Sim",
	["lobby.format.3v3"] = "3v3",
	["lobby.format.5v5"] = "5v5",
	["lobby.format.11v11"] = "11v11",
	["lobby.stadium.default"] = "Classic 60×40",
	["lobby.social"] = "Play with friends",
	["lobby.social.friends"] = "Invite friends",
	["lobby.social.invites"] = "Invites",
	["lobby.social.privateServer"] = "Private server",
	["lobby.social.party"] = "Party",
	["lobby.social.note"] = "Native Roblox invites",
	["lobby.start"] = "Start Match",
	["lobby.cancel"] = "Cancel",
	["lobby.sessionGoalsTitle"] = "Session Goals",
	["lobby.goal.score"] = "Score a goal",
	["lobby.goal.goalPass"] = "Goal pass",
	["lobby.goal.tackleOrSave"] = "Tackle or save",
	["lobby.goalDone"] = "Done!",
	["lobby.flexReward"] = "Flex: {goal}!",
	["lobby.nextUnlock"] = "Next unlock: {item}",
	["lobby.unlock.celebration"] = "goal celebration",
	["lobby.unlock.awayKit"] = "away kit",
	["lobby.unlock.stadiumLights"] = "stadium lights",
	["lobby.unlock.captainArmband"] = "captain armband",
	["lobby.sessionOnly"] = "This session only",
	["lobby.tutorial"] = "Replay tutorial",
	["lobby.settings"] = "Settings",
	["lobby.backToMenu"] = "Main menu",
	["loading.title"] = "Connecting to match…",
	["loading.tip1"] = "Sprint + tackle = slide tackle",
	["loading.tip2"] = "Hold shoot for power, avoid overcharge",
	["loading.tip3"] = "Swipe the stick to feint",
	["loading.tip4"] = "Green charge zone is safe",
	["loading.timer"] = "Time: {s}s",
	["loading.cancel"] = "Cancel",
	["loading.tip"] = "Tip",
	["loading.waiting"] = "Waiting for players…",
	["loading.progress"] = "Loading {p}%",
	["resync.title"] = "Resyncing…",
	["resync.reason.tickGap"] = "Snapshot gap — requesting full state",
	["resync.reason.tickRegression"] = "Match restarted — resyncing",
	["resync.reason.reconnect"] = "Connection lost — reconnecting",
	["resync.reason.timeout"] = "Server is not responding",
	["resync.reason.hudMismatch"] = "HUD version mismatch",
	["resync.retry"] = "Retry",
	["resync.backToMenu"] = "Main menu",
	["resync.waiting"] = "Waiting for server…",
	["spectator.title"] = "You are spectating",
	["spectator.join"] = "Join Now",
	["spectator.waiting"] = "Looking for a free slot…",
	["spectator.auto"] = "Joining in {s}s",
	["spectator.noSlot"] = "All slots are taken — you are in queue",
	["tutorial.title"] = "Tutorial",
	["tutorial.hint.move"] = "Move the stick to run",
	["tutorial.hint.shoot"] = "Hold Shoot for power",
	["tutorial.hint.pass"] = "Pass to a teammate",
	["tutorial.hint.tackle"] = "Tackle to win the ball",
	["tutorial.hint.sprint"] = "Sprint helps you chase the ball",
	["tutorial.hint.switch"] = "Switch player",
	["tutorial.step"] = "{n}/{total}",
	["tutorial.done"] = "Tutorial complete",
	["tutorial.replay"] = "Replay tutorial",
	["result.title"] = "Full-time",
	["result.win"] = "Victory!",
	["result.draw"] = "Draw",
	["result.lose"] = "Defeat",
	["result.mvp"] = "MVP: #{id}",
	["result.stats"] = "Stats",
	["result.goals"] = "Goals: {n}",
	["result.shots"] = "Shots: {n}",
	["result.passes"] = "Passes: {n}",
	["result.tackles"] = "Tackles: {n}",
	["result.saves"] = "Saves: {n}",
	["result.again"] = "Play Again",
	["result.toMenu"] = "Main menu",
	["result.shotCard"] = "Shot card — coming soon",
	["result.xp"] = "XP and level — coming soon",
	["result.firstGoalFlex"] = "First goal — what a moment!",
	["result.noStats"] = "No events yet",
	["settings.master"] = "Master volume",
	["settings.music"] = "Music",
	["settings.sfx"] = "SFX",
	["settings.mute"] = "Mute all",
	["settings.quality.low"] = "Low",
	["settings.quality.med"] = "Medium",
	["settings.quality.high"] = "High",
	["settings.uiScale"] = "UI scale",
	["settings.colorBlind"] = "Color blindness",
	["settings.colorBlind.off"] = "Off",
	["settings.colorBlind.protanopia"] = "Protanopia",
	["settings.colorBlind.deuteranopia"] = "Deuteranopia",
	["settings.colorBlind.tritanopia"] = "Tritanopia",
	["settings.reducedEffects"] = "Reduce effects",
	["settings.language.ru"] = "Russian",
	["settings.language.en"] = "English",
	["settings.onlineNote"] = "Online match is never paused",
	["settings.replayTutorial"] = "Replay tutorial",
	["settings.back"] = "Close",
	["settings.menuButton"] = "Settings",
	["settings.teamShapes"] = "Team shapes: circle / square",
	["mobile.pass"] = "Pass",
	["mobile.shoot"] = "Shoot",
	["mobile.tackle"] = "Tackle",
	["mobile.sprint"] = "Sprint",
	["mobile.switch"] = "Switch",
	["mobile.move"] = "Move",
	["mobile.press"] = "Input",
	["echo.autoSwitch"] = "Auto-switch: #{id}",
	["hint.pass.ground"] = "Pass",
	["hint.pass.through"] = "Through",
	["hint.pass.lofted"] = "Lofted",
	["hint.shot.normal"] = "Shoot",
	["hint.shot.finesse"] = "Finesse",
	["hint.shot.chip"] = "Chip",
	["hint.tackle.standing"] = "Tackle",
	["hint.tackle.slide"] = "Slide",
	["hint.sprint"] = "Sprint",
	["hint.switch"] = "Switch",
}
local function buildStrings()
	local raw = LOCALE_JSON.localeTokens.strings
	local out = {}
	local langs = objectKeys(raw)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #langs) then
				break
			end
			local lang = langs[i + 1]
			local dict = {}
			local src = raw[lang]
			local keys = objectKeys(src)
			do
				local k = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						k += 1
					else
						_shouldIncrement_1 = true
					end
					if not (k < #keys) then
						break
					end
					local key = keys[k + 1]
					dict[key] = src[key]
				end
			end
			out[lang] = dict
		end
	end
	if out.ru == nil then
		out.ru = {}
	end
	if out.en == nil then
		out.en = {}
	end
	local ruKeys = objectKeys(SUPPLEMENTAL_RU)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #ruKeys) then
				break
			end
			local key = ruKeys[i + 1]
			if out.ru[key] == nil then
				out.ru[key] = SUPPLEMENTAL_RU[key]
			end
		end
	end
	local enKeys = objectKeys(SUPPLEMENTAL_EN)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #enKeys) then
				break
			end
			local key = enKeys[i + 1]
			if out.en[key] == nil then
				out.en[key] = SUPPLEMENTAL_EN[key]
			end
		end
	end
	return out
end
--* Итоговый ресурс строк: design_system localeTokens.strings + дополнения UI. 
local LOCALE_STRINGS = buildStrings()
--* Строка по ключу с fallback: lang → en → ключ (без хардкод-литералов в экранах). 
local function t(lang, key)
	local dict = LOCALE_STRINGS[lang]
	if dict ~= nil and dict[key] ~= nil then
		return dict[key]
	end
	local en = LOCALE_STRINGS.en
	if en ~= nil and en[key] ~= nil then
		return en[key]
	end
	return key
end
--* Подстановка {token} → value в шаблон строки. 
local function tFormat(lang, key, token, value)
	return strReplaceLiteral(t(lang, key), "{" .. token .. "}", value)
end
--* Множественная подстановка по Record<token, value>. 
local function tFormatMany(lang, key, values)
	local out = t(lang, key)
	local keys = objectKeys(values)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #keys) then
				break
			end
			local k = keys[i + 1]
			out = strReplaceLiteral(out, "{" .. k .. "}", values[k])
		end
	end
	return out
end
--* Есть ли ключ в ресурсе (для безопасного выбора подписей). 
local function hasLocaleKey(lang, key)
	local dict = LOCALE_STRINGS[lang]
	return dict ~= nil and dict[key] ~= nil
end
--* Нормализовать язык из строки локали/настройки. 
local function normalizeLang(raw)
	local lower = string.lower(raw)
	if lower == "ru" or lower == "en" then
		return lower
	end
	return "en"
end
return {
	t = t,
	tFormat = tFormat,
	tFormatMany = tFormatMany,
	hasLocaleKey = hasLocaleKey,
	normalizeLang = normalizeLang,
	LOCALE_STRINGS = LOCALE_STRINGS,
}
