-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/client/ArcadeInput.ts — аркадное управление Roblox MVP: стик + 3 кнопки (A/B/X) + Y (спринт) + свайп-финты.
-- Маппинг идёт в профиль `standard` ActionResolver (config/Controls.json):
--   BTN_A (пас)    → S = pass.ground | W = pass.through | A = pass.lofted
--   BTN_B (удар)   → D = shot.normal | ^C+D = shot.finesse | ^Q+D = shot.chip
--   BTN_X (отбор)  → D:x2 = def.standing_tackle (два раздельных тапа D в окне double_tap) | A = def.slide
--   BTN_Y (спринт) → E:hold = drib.sprint (только удержание; авто-спринта нет)
--   свайп          → 4 авто-финта (drib.stepover / drib.body_feint / drib.elastico / drib.la_croqueta)
-- Профиль `arcade` в Controls.json НЕ добавляется в MVP; все пороги авто-правил — константы ниже.
-- Клиент НЕ отправляет playerId (его назначает сервер); пакет = ClientInputPacket (InputFrame без playerId).
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local isNil = _luau.isNil
local strCharCodeAt = _luau.strCharCodeAt
local t = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "Locale").t
-- ─────────────── MVP-пороги авто-правил (единственное место, не из Controls.json) ───────────────
--* Дистанция до партнёра > 20 м → pass.lofted (вместо pass.ground). 
local ARCADE_PASS_LOFT_DIST_M = 20
--* Угол на ворота > 30° → shot.finesse (вместо shot.normal). 
local ARCADE_GOAL_FINESSE_ANGLE_DEG = 30
--* Спринт активен (BTN_Y) и дистанция до мяча > 2 м → def.slide (вместо def.standing_tackle). 
local ARCADE_TACKLE_SLIDE_DIST_M = 2
--* GK 1v1: вратарь ближе 6 м и полевых соперников между игроком и воротами нет → shot.chip. 
local ARCADE_GK_1V1_DIST_M = 6
--* Оси стика: InputFrame.move — целые -127..127 (контракт shared/contracts.ts). 
local ARCADE_MOVE_MAX = 127
--* Режим управления: внутреннее поле клиента (в payload НЕ отправляется, contracts.ts не меняем). 
--* Состояние контекста для авто-правил (считается из снимка; клиент ничего не симулирует). 
--* Подсказка кнопки для HUD (источник — этот файл, НЕ Controls.json). 
-- ─────────────── Биты профиля standard (соглашение ActionResolver: A=0 … Z=25) ───────────────
local function letterBit(letter)
	local c = strCharCodeAt(letter, 0)
	local u = if c >= 97 and c <= 122 then c - 32 else c
	return bit32.lshift(1, (bit32.band((u - 65), 31)))
end
local BIT_A = letterBit("A")
local BIT_D = letterBit("D")
local BIT_E = letterBit("E")
local BIT_Q = letterBit("Q")
local BIT_S = letterBit("S")
local BIT_W = letterBit("W")
local MOD_C = letterBit("C")
--* Один кадр-пульс действия (стандартные биты без спринта; спринт добавляется в buildFrame). 
local function dist2D(a, b)
	local dx = a.x - b.x
	local dz = a.z - b.z
	return math.sqrt(dx * dx + dz * dz)
end
local function clamp(x, a, b)
	return if x < a then a elseif x > b then b else x
end
local function findPlayer(snap, id)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #snap.players) then
				break
			end
			local p = snap.players[i + 1]
			if p ~= nil and p.id == id then
				return p
			end
		end
	end
	return nil
end
--[[
	*
	 * Авто-правила паса/удара/отбора по снимку (чистая функция, без физики и предсказаний).
	 * Команда 0 атакует +X (ворота на x = +goalLineX), команда 1 — −X (x = −goalLineX).
	 * Геометрия поля/ворот приходит из снапшота (1.10): 3v3 — 30, 5v5 — 37.5.
	 
]]
local function resolveArcadeContext(snap, controlledPlayerId, teamId, sprintHeld, geometry)
	local me = findPlayer(snap, controlledPlayerId)
	local hasBall = not isNil(snap.ball.ownerId) and snap.ball.ownerId == controlledPlayerId
	if me == nil then
		return {
			hasBall = hasBall,
			passIntent = "pass.ground",
			shotIntent = "shot.normal",
			tackleIntent = "def.standing_tackle",
		}
	end
	local attackDir = if teamId == 0 then 1 else -1
	-- ── Пас: ближайший партнёр-полевой; «за спиной защиты» → through, дистанция > 20 м → lofted.
	local partner = nil
	local partnerDist = math.huge
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #snap.players) then
				break
			end
			local q = snap.players[i + 1]
			if q == nil or q.teamId ~= me.teamId or q.id == me.id or q.role == "GK" then
				continue
			end
			local d = dist2D(me.pos, q.pos)
			if d < partnerDist then
				partnerDist = d
				partner = q
			end
		end
	end
	local passIntent = "pass.ground"
	if partner ~= nil then
		local hasOutfieldOpp = false
		local maxOppAdvance = -math.huge
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #snap.players) then
					break
				end
				local o = snap.players[i + 1]
				if o == nil or o.teamId == me.teamId or o.role == "GK" then
					continue
				end
				hasOutfieldOpp = true
				local adv = o.pos.x * attackDir
				if adv > maxOppAdvance then
					maxOppAdvance = adv
				end
			end
		end
		local partnerBeyondDefense = hasOutfieldOpp and partner.pos.x * attackDir > maxOppAdvance
		if partnerBeyondDefense then
			passIntent = "pass.through"
		elseif partnerDist > ARCADE_PASS_LOFT_DIST_M then
			passIntent = "pass.lofted"
		end
	end
	-- ── Удар: GK 1v1 → chip; угол на ворота > 30° → finesse; иначе normal.
	local goalX = attackDir * geometry.goalLineX
	local gdx = math.abs(goalX - me.pos.x)
	local gdz = math.abs(me.pos.z)
	local angleDeg = math.atan2(gdz, if gdx > 1e-6 then gdx else 1e-6) * (180 / math.pi)
	local gk = nil
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #snap.players) then
				break
			end
			local o = snap.players[i + 1]
			if o ~= nil and o.teamId ~= me.teamId and o.role == "GK" then
				gk = o
				break
			end
		end
	end
	local gkOneOnOne = false
	if gk ~= nil and dist2D(me.pos, gk.pos) <= ARCADE_GK_1V1_DIST_M then
		local selfAdvance = me.pos.x * attackDir
		local outfieldAhead = false
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #snap.players) then
					break
				end
				local o = snap.players[i + 1]
				if o == nil or o.teamId == me.teamId or o.role == "GK" then
					continue
				end
				if o.pos.x * attackDir > selfAdvance then
					outfieldAhead = true
					break
				end
			end
		end
		gkOneOnOne = not outfieldAhead
	end
	local shotIntent = if gkOneOnOne then "shot.chip" elseif angleDeg > ARCADE_GOAL_FINESSE_ANGLE_DEG then "shot.finesse" else "shot.normal"
	-- ── Отбор: спринт удержан и до мяча > 2 м → slide, иначе standing_tackle.
	local ballDist = dist2D(me.pos, snap.ball.pos)
	local tackleIntent = if sprintHeld and ballDist > ARCADE_TACKLE_SLIDE_DIST_M then "def.slide" else "def.standing_tackle"
	return {
		hasBall = hasBall,
		passIntent = passIntent,
		shotIntent = shotIntent,
		tackleIntent = tackleIntent,
	}
end
--* Подсказки кнопок для HUD (RU + EN) — строки только из Locale (без хардкод-литералов). 
local function getArcadeHints(ctx)
	local pair = function(key)
		return { t("ru", key), t("en", key) }
	end
	local pl = pair("hint." .. ctx.passIntent)
	local sl = pair("hint." .. ctx.shotIntent)
	local tl = pair("hint." .. ctx.tackleIntent)
	local spr = pair("hint.sprint")
	local sw = pair("hint.switch")
	return { {
		button = "A",
		intent = ctx.passIntent,
		ru = pl[1],
		en = pl[2],
	}, {
		button = "B",
		intent = ctx.shotIntent,
		ru = sl[1],
		en = sl[2],
	}, {
		button = "X",
		intent = ctx.tackleIntent,
		ru = tl[1],
		en = tl[2],
	}, {
		button = "Y",
		intent = "drib.sprint",
		ru = spr[1],
		en = spr[2],
	}, {
		button = "Z",
		intent = "def.change_player",
		ru = sw[1],
		en = sw[2],
	} }
end
--* Свайп-финт: выбирается по доминирующей оси жеста (4 авто-финта). 
local function feintForSwipe(dx, dz)
	if math.abs(dx) >= math.abs(dz) then
		return if dx >= 0 then "drib.stepover" else "drib.body_feint"
	end
	return if dz >= 0 then "drib.elastico" else "drib.la_croqueta"
end
--[[
	*
	 * H5: явный маппинг свайп-финтов (FeintId) в action, который реально резолвит профиль standard.
	 * Ограничение MVP (core/ActionResolver не меняем): все DIR_*-токены профиля standard
	 * трактуются резолвером как dir="any", поэтому ^C+DIR у stepover/body_feint/elastico
	 * даёт самый ранний ^C+DIR-экшен (drib.ball_roll), а la_croqueta (^Q+^C+DIR) резолвится точно.
	 
]]
local FEINT_ACTION_MAP = {
	["drib.stepover"] = "drib.ball_roll",
	["drib.body_feint"] = "drib.ball_roll",
	["drib.elastico"] = "drib.ball_roll",
	["drib.la_croqueta"] = "drib.la_croqueta",
}
--* Action профиля standard, в который резолвится свайп-финт (см. FEINT_ACTION_MAP). 
local function resolvedActionForFeint(feint)
	return FEINT_ACTION_MAP[feint]
end
--* Биты модификаторов свайп-финта: 3 финта → ^C, la_croqueta → ^Q|^C. 
local function feintModifiers(feint)
	return if resolvedActionForFeint(feint) == "drib.la_croqueta" then bit32.bor(BIT_Q, MOD_C) else MOD_C
end
--[[
	*
	 * Стандартные биты профиля standard для интента (пульсы кадров).
	 * Соответствие финтов и целевых action — в FEINT_ACTION_MAP / resolvedActionForFeint.
	 * Намерение финта (FeintId) выбирается свайпом на клиенте и доступно через getLastSwipeFeint().
	 
]]
local function pulsesForIntent(intent, dirX, dirZ)
	repeat
		if intent == "pass.ground" then
			return { {
				buttons = BIT_S,
				modifiers = 0,
			} }
		end
		if intent == "pass.lofted" then
			return { {
				buttons = BIT_A,
				modifiers = 0,
			} }
		end
		if intent == "pass.through" then
			return { {
				buttons = BIT_W,
				modifiers = 0,
			} }
		end
		if intent == "shot.normal" then
			return { {
				buttons = BIT_D,
				modifiers = 0,
			} }
		end
		if intent == "shot.finesse" then
			return { {
				buttons = BIT_D,
				modifiers = MOD_C,
			} }
		end
		if intent == "shot.chip" then
			return { {
				buttons = BIT_D,
				modifiers = BIT_Q,
			} }
		end
		if intent == "def.slide" then
			return { {
				buttons = BIT_A,
				modifiers = 0,
			} }
		end
		if intent == "def.standing_tackle" then
			-- Стандартный биндинг def.standing_tackle = ["D:x2"]: два раздельных тапа D в окне double_tap.
			return { {
				buttons = BIT_D,
				modifiers = 0,
			}, {
				buttons = 0,
				modifiers = 0,
			}, {
				buttons = BIT_D,
				modifiers = 0,
			} }
		end
		if intent == "drib.stepover" then
			-- ["^C","DIR_ARC90"] — модификатор ^C + направление стика; резолвится в drib.ball_roll.
			return { {
				buttons = 0,
				modifiers = feintModifiers(intent),
				moveX = dirX,
				moveZ = dirZ,
			} }
		end
		if intent == "drib.body_feint" then
			-- ["^C","DIR_SIDE>BACK"]; резолвится в drib.ball_roll.
			return { {
				buttons = 0,
				modifiers = feintModifiers(intent),
				moveX = dirX,
				moveZ = dirZ,
			} }
		end
		if intent == "drib.elastico" then
			-- ["^C","DIR_ARC"]; резолвится в drib.ball_roll.
			return { {
				buttons = 0,
				modifiers = feintModifiers(intent),
				moveX = dirX,
				moveZ = dirZ,
			} }
		end
		if intent == "drib.la_croqueta" then
			-- ["^Q","^C","DIR_LR"] — два модификатора, резолвится точно в drib.la_croqueta.
			return { {
				buttons = 0,
				modifiers = feintModifiers(intent),
				moveX = dirX,
				moveZ = dirZ,
			} }
		end
		if intent == "def.change_player" then
			-- Профиль standard: def.change_player = ["Q","NO_DIR"] — импульс бита Q без направления.
			return { {
				buttons = BIT_Q,
				modifiers = 0,
				moveX = 0,
				moveZ = 0,
			} }
		end
		if intent == "drib.sprint" then
			return { {
				buttons = BIT_E,
				modifiers = 0,
			} }
		end
		return { {
			buttons = 0,
			modifiers = 0,
		} }
	until true
end
--* Аркадный ввод: стик, 3 кнопки + спринт, свайп-финты → ClientInputPacket (без playerId). 
local ArcadeInput
do
	ArcadeInput = setmetatable({}, {
		__tostring = function()
			return "ArcadeInput"
		end,
	})
	ArcadeInput.__index = ArcadeInput
	function ArcadeInput.new(...)
		local self = setmetatable({}, ArcadeInput)
		return self:constructor(...) or self
	end
	function ArcadeInput:constructor()
		self.stickX = 0
		self.stickZ = 0
		self.sprintHeld = false
		self.down = {}
		self.pressQueue = {}
		self.pulses = {}
		self.lastSwipeFeint = nil
		self.controlMode = "player"
	end
	function ArcadeInput:setControlMode(mode)
		self.controlMode = mode
	end
	function ArcadeInput:getControlMode()
		return self.controlMode
	end
	function ArcadeInput:setStick(x, z)
		self.stickX = clamp(x, -1, 1)
		self.stickZ = clamp(z, -1, 1)
	end
	function ArcadeInput:getStick()
		return {
			x = self.stickX,
			z = self.stickZ,
		}
	end
	function ArcadeInput:isSprintHeld()
		return self.sprintHeld
	end
	function ArcadeInput:isDown(button)
		return self.down[button] == true
	end
	function ArcadeInput:setDown(button, value)
		if value then
			self.down[button] = true
		else
			self.down[button] = nil
		end
	end
	function ArcadeInput:press(button)
		if self:isDown(button) then
			return nil
		end
		self:setDown(button, true)
		if button == "Y" then
			self.sprintHeld = true
			return nil
		end
		local _pressQueue = self.pressQueue
		local _button = button
		table.insert(_pressQueue, _button)
	end
	function ArcadeInput:release(button)
		if not self:isDown(button) then
			return nil
		end
		self:setDown(button, false)
		if button == "Y" then
			self.sprintHeld = false
		end
	end
	function ArcadeInput:releaseAll()
		local keys = { "A", "B", "X", "Y", "Z" }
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
				self:release(keys[i + 1])
			end
		end
		self.stickX = 0
		self.stickZ = 0
	end
	function ArcadeInput:clearQueued()
		self.pressQueue = {}
		self.pulses = {}
	end
	function ArcadeInput:swipe(dx, dz)
		local feint = feintForSwipe(dx, dz)
		self.lastSwipeFeint = feint
		local len = math.sqrt(dx * dx + dz * dz)
		local nx = dx
		local nz = dz
		if len < 1e-6 then
			nx = 0
			nz = 1
			len = 1
		end
		nx = nx / len
		nz = nz / len
		local extra = pulsesForIntent(feint, nx, nz)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #extra) then
					break
				end
				local _pulses = self.pulses
				local _arg0 = extra[i + 1]
				table.insert(_pulses, _arg0)
			end
		end
		return feint
	end
	function ArcadeInput:getLastSwipeFeint()
		return self.lastSwipeFeint
	end
	function ArcadeInput:enqueueButton(button, ctx)
		local intent = nil
		if button == "A" then
			intent = ctx.passIntent
		elseif button == "B" then
			intent = ctx.shotIntent
		elseif button == "X" then
			intent = ctx.tackleIntent
		elseif button == "Z" then
			intent = "def.change_player"
		end
		if intent == nil then
			return nil
		end
		local dirX = if self.stickX ~= 0 or self.stickZ ~= 0 then self.stickX else 0
		local dirZ = if self.stickX ~= 0 or self.stickZ ~= 0 then self.stickZ else 1
		local extra = pulsesForIntent(intent, dirX, dirZ)
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #extra) then
					break
				end
				local _pulses = self.pulses
				local _arg0 = extra[i + 1]
				table.insert(_pulses, _arg0)
			end
		end
	end
	function ArcadeInput:buildFrame(ctx, tick, seq)
		if #self.pressQueue > 0 then
			local queue = self.pressQueue
			self.pressQueue = {}
			do
				local i = 0
				local _shouldIncrement = false
				while true do
					if _shouldIncrement then
						i += 1
					else
						_shouldIncrement = true
					end
					if not (i < #queue) then
						break
					end
					self:enqueueButton(queue[i + 1], ctx)
				end
			end
		end
		local buttons = 0
		local modifiers = 0
		local mx = self.stickX
		local mz = self.stickZ
		if #self.pulses > 0 then
			local pulse = table.remove(self.pulses, 1)
			if pulse ~= nil then
				buttons = pulse.buttons
				modifiers = pulse.modifiers
				if pulse.moveX ~= nil and pulse.moveZ ~= nil then
					mx = pulse.moveX
					mz = pulse.moveZ
				end
			end
		end
		if self.sprintHeld then
			buttons = bit32.bor(buttons, BIT_E)
		end
		local moveX = clamp(math.floor(mx * ARCADE_MOVE_MAX + (if mx >= 0 then 0.5 else -0.5)), -ARCADE_MOVE_MAX, ARCADE_MOVE_MAX)
		local moveZ = clamp(math.floor(mz * ARCADE_MOVE_MAX + (if mz >= 0 then 0.5 else -0.5)), -ARCADE_MOVE_MAX, ARCADE_MOVE_MAX)
		return {
			tick = tick,
			move = {
				x = moveX,
				z = moveZ,
			},
			buttons = buttons,
			modifiers = modifiers,
			dpad = 0,
			seq = seq,
		}
	end
end
return {
	resolveArcadeContext = resolveArcadeContext,
	getArcadeHints = getArcadeHints,
	feintForSwipe = feintForSwipe,
	resolvedActionForFeint = resolvedActionForFeint,
	ARCADE_PASS_LOFT_DIST_M = ARCADE_PASS_LOFT_DIST_M,
	ARCADE_GOAL_FINESSE_ANGLE_DEG = ARCADE_GOAL_FINESSE_ANGLE_DEG,
	ARCADE_TACKLE_SLIDE_DIST_M = ARCADE_TACKLE_SLIDE_DIST_M,
	ARCADE_GK_1V1_DIST_M = ARCADE_GK_1V1_DIST_M,
	ARCADE_MOVE_MAX = ARCADE_MOVE_MAX,
	FEINT_ACTION_MAP = FEINT_ACTION_MAP,
	ArcadeInput = ArcadeInput,
}
