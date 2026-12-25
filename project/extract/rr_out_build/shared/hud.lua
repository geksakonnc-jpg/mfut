-- Compiled with roblox-ts v2.3.0
-- shared/hud.ts — HUD-контракт версии B (H10.3). Отдельный слой поверх contracts.ts v1:
-- contracts.ts не меняется; здесь только версия HUD и дополнительные структуры отображения.
-- Кросс-платформенный TS (Node/Vitest + Roblox/robox-ts), без движков и без расчёта физики.
--* Версия HUD-контракта (B). Клиент/UI сравнивают её и показывают баннер при расхождении. 
local hudContractVersion = "B"
local HUD_CONTRACT_VERSION = hudContractVersion
--* Состояние цели первой сессии (сессионно, без DataStore). 
--* Подсказка just-in-time обучения в HUD. 
--* Короткий режим наблюдателя при входе в идущий матч. 
--* Визуальное эхо ввода (только клиент; без физики). 
--* Настройки доступности, влияющие на HUD. 
--* Дополнительный блок HUD версии B (совместим с HudSnapshot из contracts.ts v1). 
--* Результат проверки версии HUD-контракта. 
--* Проверка совместимости произвольного значения с версией HUD-контракта. 
local function isHudContractCompatible(version)
	return version == hudContractVersion
end
--* Проверка объекта/snapshot на поле hudContractVersion (undefined — считаем v1-совместимым). 
local function readHudContractVersion(raw)
	local v = raw.hudContractVersion
	if type(v) == "string" then
		return v
	end
	return nil
end
--* Сверить версию HUD из входящих данных с ожидаемой. 
local function checkHudContract(raw, expected)
	if expected == nil then
		expected = hudContractVersion
	end
	local actual = readHudContractVersion(raw)
	if actual == nil then
		return {
			ok = true,
			expected = expected,
			actual = expected,
		}
	end
	return {
		ok = actual == expected,
		expected = expected,
		actual = actual,
	}
end
--* Текст баннера расхождения версий (ключ локали + фактические значения). 
local function hudMismatchBannerKey()
	return "hud.mismatch"
end
--* Форматирование баннера расхождения: key|expected|actual. 
local function hudMismatchBannerData(check)
	return check.expected .. "|" .. check.actual
end
return {
	isHudContractCompatible = isHudContractCompatible,
	readHudContractVersion = readHudContractVersion,
	checkHudContract = checkHudContract,
	hudMismatchBannerKey = hudMismatchBannerKey,
	hudMismatchBannerData = hudMismatchBannerData,
	hudContractVersion = hudContractVersion,
	HUD_CONTRACT_VERSION = HUD_CONTRACT_VERSION,
}
