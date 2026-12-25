-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- presentation/memesCatalog.ts — MEM-01: валидация каталога мемов (MEMES_PLAN v3, C-§1/§2).
-- Слой 4/данные: ноль изменений core/** и MatchSim (C-§1). Чистые функции для
-- tests/memes.catalog и конструктора C12. Luau-safe API: shared/luau (str*/objectKeys),
-- без RegExp/Object.keys/trim/includes — rbxtsc.
-- Схемы: category=trigger (единый справочник из8), copyrightSafe=true,
-- frequencyProfile-пороги B-7/MEM-04 (каталоговый уровень; режимная матрица modes.json — MEM-04).
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local isNil = _luau.isNil
local objectKeys = _luau.objectKeys
local strCharCodeAt = _luau.strCharCodeAt
local strIndexOf = _luau.strIndexOf
local strStartsWith = _luau.strStartsWith
local MEME_CATEGORIES = { "goal", "pass", "celebration", "quote", "blunder", "foul", "save", "tackle" }
local MEME_RARITIES = { "common", "rare", "epic", "legendary" }
local MEME_ERAS = { "70s", "80s", "90s", "00s", "10s", "20s", "world" }
local MEME_FORMATS = { "3v3", "5v5", "11v11" }
local function inList(list, v)
	local _list = list
	local _v = v
	return (table.find(_list, _v) or 0) - 1 >= 0
end
--* snake_case slug: первый символ a-z, далее a-z0-9_; без RegExp. 
local function isSlug(s)
	local len = #s
	if len == 0 or len > 64 then
		return false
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
			if not (i < len) then
				break
			end
			local c = strCharCodeAt(s, i)
			local isLower = c >= 97 and c <= 122
			local isDigit = c >= 48 and c <= 57
			if i == 0 and not isLower then
				return false
			end
			if i > 0 and not (isLower or isDigit or c == 95) then
				return false
			end
		end
	end
	return true
end
--* B-1: в токенах не бывает markdown-ссылок "[текст](...)". 
local function hasMarkdownToken(s)
	return strIndexOf(s, "](") >= 0 or strIndexOf(s, "[") >= 0
end
--* Непустая строка без trim: любой символ вне пробела/таба/перевода. 
local function nonEmpty(s)
	local len = #s
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < len) then
				break
			end
			local c = strCharCodeAt(s, i)
			if c ~= 32 and c ~= 9 and c ~= 10 and c ~= 13 then
				return true
			end
		end
	end
	return false
end
--* Валидация обоих файлов каталога. Возвращает список ошибок (пусто = чисто). 
local function validateMemesCatalog(situational, commentary)
	local errs = {}
	local seen = {}
	local checkBase = function(m, file, prefix)
		local tag = `{file}:{m.id}`
		local _id = m.id
		if (table.find(seen, _id) or 0) - 1 >= 0 then
			local _arg0 = `{tag}: дубликат id`
			table.insert(errs, _arg0)
		end
		local _id_1 = m.id
		table.insert(seen, _id_1)
		if not strStartsWith(m.id, prefix) then
			local _arg0 = `{tag}: id должен начинаться с {prefix}`
			table.insert(errs, _arg0)
		end
		if not isSlug(m.id) then
			local _arg0 = `{tag}: id не snake_case slug`
			table.insert(errs, _arg0)
		end
		if m.scope ~= "intl" and m.scope ~= "local" then
			local _arg0 = `{tag}: scope intl|local`
			table.insert(errs, _arg0)
		end
		if m.scope == "intl" and not isNil(m.country) then
			local _arg0 = `{tag}: intl → country=null`
			table.insert(errs, _arg0)
		end
		if m.scope == "local" and (isNil(m.country) or #m.country ~= 2) then
			local _arg0 = `{tag}: local → country (код2 буквы)`
			table.insert(errs, _arg0)
		end
		if not inList(MEME_ERAS, m.era) then
			local _arg0 = `{tag}: era вне справочника`
			table.insert(errs, _arg0)
		end
		if not inList(MEME_CATEGORIES, m.category) then
			local _arg0 = `{tag}: category вне8`
			table.insert(errs, _arg0)
		end
		if not inList(MEME_CATEGORIES, m.trigger) then
			local _arg0 = `{tag}: trigger вне8`
			table.insert(errs, _arg0)
		end
		if m.category ~= m.trigger then
			local _arg0 = `{tag}: category ≠ trigger (единый справочник C-§1)`
			table.insert(errs, _arg0)
		end
		if not inList(MEME_RARITIES, m.rarity) then
			local _arg0 = `{tag}: rarity вне4`
			table.insert(errs, _arg0)
		end
		if #m.formats == 0 then
			local _arg0 = `{tag}: formats пуст`
			table.insert(errs, _arg0)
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
				if not (i < #m.formats) then
					break
				end
				local f = m.formats[i + 1]
				if not inList(MEME_FORMATS, f) then
					local _arg0 = `{tag}: формат {f} неизвестен`
					table.insert(errs, _arg0)
				end
				if f == "arcade_5v5" then
					local _arg0 = `{tag}: arcade_5v5 не существует (B-4)`
					table.insert(errs, _arg0)
				end
			end
		end
		if m.copyrightSafe ~= true then
			local _arg0 = `{tag}: copyrightSafe обязан быть true`
			table.insert(errs, _arg0)
		end
		local _enabled = m.enabled
		if not (type(_enabled) == "boolean") then
			local _arg0 = `{tag}: enabled boolean`
			table.insert(errs, _arg0)
		end
		-- B-3: политконтент — только enabled:false при policyReview:true (до ревью Roblox).
		if m.policyReview == true and m.enabled ~= false then
			local _arg0 = `{tag}: policyReview → enabled:false`
			table.insert(errs, _arg0)
		end
		local fp = m.frequencyProfile
		local keys = { "arcade", "standard", "ranked" }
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
				local v = fp[keys[i + 1]]
				if not (type(v) == "number") or v < 0 or v > 1 then
					local _arg0 = `{tag}: frequencyProfile.{keys[i + 1]} вне [0,1]`
					table.insert(errs, _arg0)
				end
			end
		end
		-- Баланс каталога: монотонность arcade ≥ standard ≥ ranked.
		if fp.arcade < fp.standard or fp.standard < fp.ranked then
			local _arg0 = `{tag}: frequencyProfile не монотонен arcade≥standard≥ranked`
			table.insert(errs, _arg0)
		end
		-- B-7: legendary + arcade0.6 запрещён (канон-пример legendary arcade0.08 → порог0.10).
		if m.rarity == "legendary" and fp.arcade > 0.1 then
			local _arg0 = `{tag}: legendary.arcade >0.10 (B-7: легендарные реже)`
			table.insert(errs, _arg0)
		end
		-- MEM-04 (каталоговый уровень): ranked — только epic/legendary и ≤0.05.
		if fp.ranked > 0 and m.rarity ~= "epic" and m.rarity ~= "legendary" then
			local _arg0 = `{tag}: ranked только для epic/legendary (MEM-04)`
			table.insert(errs, _arg0)
		end
		if fp.ranked > 0.05 then
			local _arg0 = `{tag}: ranked >0.05 (MEM-04: ≤2 мема/матч)`
			table.insert(errs, _arg0)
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
			if not (i < #situational.memes) then
				break
			end
			local m = situational.memes[i + 1]
			checkBase(m, "situational", "sit_")
			local tag = `situational:{m.id}`
			if m.displayKey ~= `meme.sit.{m.id}` then
				local _arg0 = `{tag}: displayKey ≠ meme.sit.<id>`
				table.insert(errs, _arg0)
			end
			if hasMarkdownToken(m.visual.token) then
				local _arg0 = `{tag}: visual.token — markdown запрещён (B-1)`
				table.insert(errs, _arg0)
			end
			local _condition = m.audio.token
			if _condition == nil then
				_condition = ""
			end
			if hasMarkdownToken(_condition) then
				local _arg0 = `{tag}: audio.token — markdown запрещён (B-1)`
				table.insert(errs, _arg0)
			end
			if m.audio.type == "voice" then
				local _arg0 = `{tag}: situational без голоса (voice только commentary)`
				table.insert(errs, _arg0)
			end
			if m.audio.voiceStatus ~= nil then
				local _arg0 = `{tag}: voiceStatus только в commentary`
				table.insert(errs, _arg0)
			end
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
			if not (i < #commentary.memes) then
				break
			end
			local m = commentary.memes[i + 1]
			checkBase(m, "commentary", "com_")
			local tag = `commentary:{m.id}`
			if m.captionKey ~= `meme.com.{m.id}.caption` then
				local _arg0 = `{tag}: captionKey ≠ meme.com.<id>.caption`
				table.insert(errs, _arg0)
			end
			if m.audio.type ~= "voice" then
				local _arg0 = `{tag}: commentary audio.type=voice`
				table.insert(errs, _arg0)
			end
			if m.audio.voiceStatus ~= "post-gate2" then
				local _arg0 = `{tag}: voiceStatus=post-gate2 (голос после Gate 2)`
				table.insert(errs, _arg0)
			end
			if not isNil(m.audio.token) then
				local _arg0 = `{tag}: voice token=null до Gate 2`
				table.insert(errs, _arg0)
			end
		end
	end
	return errs
end
--* Локали: покрытие всех id из каталога (RU и EN обязательны) без лишних ключей. 
local function validateMemeLocales(locales, situational, commentary)
	local errs = {}
	local sitIds = {}
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #situational.memes) then
				break
			end
			local _id = situational.memes[i + 1].id
			table.insert(sitIds, _id)
		end
	end
	local comIds = {}
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #commentary.memes) then
				break
			end
			local _id = commentary.memes[i + 1].id
			table.insert(comIds, _id)
		end
	end
	local langs = { "ru", "en" }
	do
		local li = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				li += 1
			else
				_shouldIncrement = true
			end
			if not (li < #langs) then
				break
			end
			local lang = langs[li + 1]
			local doc = locales[lang]
			if doc == nil then
				local _arg0 = `locale:{lang}: файл отсутствует (RU и EN обязательны)`
				table.insert(errs, _arg0)
				continue
			end
			if doc.lang ~= lang then
				local _arg0 = `locale:{lang}: поле lang={doc.lang}`
				table.insert(errs, _arg0)
			end
			local sitDoc = doc.meme.sit or {}
			local comDoc = doc.meme.com or {}
			local sitKeys = objectKeys(sitDoc)
			local comKeys = objectKeys(comDoc)
			do
				local i = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						i += 1
					else
						_shouldIncrement_1 = true
					end
					if not (i < #sitIds) then
						break
					end
					local id = sitIds[i + 1]
					local e = sitDoc[id]
					if e == nil then
						local _arg0 = `locale:{lang}: нет строки для {id}`
						table.insert(errs, _arg0)
					else
						local _condition = e.displayName
						if _condition == nil then
							_condition = ""
						end
						if not nonEmpty(_condition) then
							local _arg0 = `locale:{lang}: {id}.displayName пуст`
							table.insert(errs, _arg0)
						end
						local _condition_1 = e.description
						if _condition_1 == nil then
							_condition_1 = ""
						end
						if not nonEmpty(_condition_1) then
							local _arg0 = `locale:{lang}: {id}.description пуст`
							table.insert(errs, _arg0)
						end
					end
				end
			end
			do
				local i = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						i += 1
					else
						_shouldIncrement_1 = true
					end
					if not (i < #comIds) then
						break
					end
					local id = comIds[i + 1]
					local e = comDoc[id]
					if e == nil then
						local _arg0 = `locale:{lang}: нет caption для {id}`
						table.insert(errs, _arg0)
					else
						local _condition = e.caption
						if _condition == nil then
							_condition = ""
						end
						if not nonEmpty(_condition) then
							local _arg0 = `locale:{lang}: {id}.caption пуст`
							table.insert(errs, _arg0)
						end
					end
				end
			end
			do
				local i = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						i += 1
					else
						_shouldIncrement_1 = true
					end
					if not (i < #sitKeys) then
						break
					end
					local k = sitKeys[i + 1]
					if (table.find(sitIds, k) or 0) - 1 < 0 then
						local _arg0 = `locale:{lang}: лишний meme.sit.{k} (нет в конфиге)`
						table.insert(errs, _arg0)
					end
				end
			end
			do
				local i = 0
				local _shouldIncrement_1 = false
				while true do
					if _shouldIncrement_1 then
						i += 1
					else
						_shouldIncrement_1 = true
					end
					if not (i < #comKeys) then
						break
					end
					local k = comKeys[i + 1]
					if (table.find(comIds, k) or 0) - 1 < 0 then
						local _arg0 = `locale:{lang}: лишний meme.com.{k} (нет в конфиге)`
						table.insert(errs, _arg0)
					end
				end
			end
		end
	end
	return errs
end
return {
	validateMemesCatalog = validateMemesCatalog,
	validateMemeLocales = validateMemeLocales,
	MEME_CATEGORIES = MEME_CATEGORIES,
	MEME_RARITIES = MEME_RARITIES,
	MEME_ERAS = MEME_ERAS,
	MEME_FORMATS = MEME_FORMATS,
}
