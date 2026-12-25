-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/client/index.client.ts — клиентская точка входа Roblox Arcade MVP.
-- Камера (LookAheadRig), интерполяция (SnapshotBuffer), HUD/маркеры (RobloxUI),
-- ввод (ArcadeInput) → RemoteEvent `input` (InputFrame без playerId).
-- Транспорт/сессия (R1 part 2.1): tick/full, resync по структурному расхождению tick,
-- D13 — рендер не стартует до первого full; full — снап позиций только при первом входе,
-- ответе на resync или структурном расхождении (совпавший full обновляет часы/ростер без снапа).
-- Клиент не считает физику/столкновения/голы и не хранит игровое состояние, кроме буфера снимков.
local CONTRACT_VERSION = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "contracts").CONTRACT_VERSION
local LookAheadRig = TS.import(script, game:GetService("ReplicatedStorage"), "presentation", "LookAheadRig").LookAheadRig
local SnapshotBuffer = TS.import(script, game:GetService("ReplicatedStorage"), "presentation", "SnapshotBuffer").SnapshotBuffer
local TICK_HZ = TS.import(script, game:GetService("ReplicatedStorage"), "presentation", "types").TICK_HZ
local isNil = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").isNil
local getClientRemotes = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "Remotes").getClientRemotes
local ClientRenderGate = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "RenderGate").ClientRenderGate
local advanceSendClock = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "ArcadeInputQueue").advanceSendClock
local _init_shared = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "init.shared")
local ARCADE_BALL_SNAP_DIST_M = _init_shared.ARCADE_BALL_SNAP_DIST_M
local ARCADE_INPUT_SEND_HZ = _init_shared.ARCADE_INPUT_SEND_HZ
local ARCADE_PLAYER_SNAP_DIST_M = _init_shared.ARCADE_PLAYER_SNAP_DIST_M
local ARCADE_RESYNC_GAP_TICKS = _init_shared.ARCADE_RESYNC_GAP_TICKS
local ARCADE_SNAPSHOT_INTERVAL_TICKS = _init_shared.ARCADE_SNAPSHOT_INTERVAL_TICKS
local isTickRegression = _init_shared.isTickRegression
local nextU32Seq = _init_shared.nextU32Seq
local u32ForwardDelta = _init_shared.u32ForwardDelta
local _Metrics = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "Metrics")
local METRICS = _Metrics.METRICS
local maybeReportMetrics = _Metrics.maybeReportMetrics
local noteButtonPress = _Metrics.noteButtonPress
local noteFrameTiming = _Metrics.noteFrameTiming
local noteHolBreak = _Metrics.noteHolBreak
local noteJerkSnap = _Metrics.noteJerkSnap
local noteSnapReason = _Metrics.noteSnapReason
local noteSnapshotApplied = _Metrics.noteSnapshotApplied
local noteVisualBudget = _Metrics.noteVisualBudget
local _ArcadeInput = TS.import(script, script, "ArcadeInput")
local ArcadeInput = _ArcadeInput.ArcadeInput
local getArcadeHints = _ArcadeInput.getArcadeHints
local resolveArcadeContext = _ArcadeInput.resolveArcadeContext
local QualityController = TS.import(script, script, "QualityController").QualityController
local RobloxUI = TS.import(script, script, "RobloxUI").RobloxUI
local ScenePerfRuntime = TS.import(script, script, "ScenePerfRuntime").ScenePerfRuntime
local function readOwnSlot(player)
	local idAttr = player:GetAttribute("MutangolPlayerId")
	if not (type(idAttr) == "number") then
		return nil
	end
	local teamAttr = player:GetAttribute("MutangolTeamId")
	local teamId = if type(teamAttr) == "number" and teamAttr == 1 then 1 else 0
	return {
		id = idAttr,
		teamId = teamId,
	}
end
local function findPlayerSnap(players, id)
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
			if p ~= nil and p.id == id then
				return p
			end
		end
	end
	return nil
end
local function dist3(a, b)
	local dx = a.x - b.x
	local dy = a.y - b.y
	local dz = a.z - b.z
	return math.sqrt(dx * dx + dy * dy + dz * dz)
end
--* Пороги рывка: мяч > 4.5 м, игрок > 2.5 м → snap позиций (не lerp). 
local function exceedsJerkThreshold(prev, nextS)
	if prev == nil then
		return false
	end
	if dist3(prev.ball.pos, nextS.ball.pos) > ARCADE_BALL_SNAP_DIST_M then
		return true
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
			if not (i < #nextS.players) then
				break
			end
			local p = nextS.players[i + 1]
			if p == nil then
				continue
			end
			local old = findPlayerSnap(prev.players, p.id)
			if old ~= nil and dist3(old.pos, p.pos) > ARCADE_PLAYER_SNAP_DIST_M then
				return true
			end
		end
	end
	return false
end
--* Детализация порогов D5 для метрик (вызывается только при METRICS; snap-решение не меняет). 
local function jerkDetails(prev, nextS)
	if prev == nil then
		return {
			ball = false,
			players = 0,
		}
	end
	local ball = dist3(prev.ball.pos, nextS.ball.pos) > ARCADE_BALL_SNAP_DIST_M
	local players = 0
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #nextS.players) then
				break
			end
			local p = nextS.players[i + 1]
			if p == nil then
				continue
			end
			local old = findPlayerSnap(prev.players, p.id)
			if old ~= nil and dist3(old.pos, p.pos) > ARCADE_PLAYER_SNAP_DIST_M then
				players += 1
			end
		end
	end
	return {
		ball = ball,
		players = players,
	}
end
local function bootstrap()
	local players = game:GetService("Players")
	local localPlayer = players.LocalPlayer
	local remotes = getClientRemotes()
	local buffer = SnapshotBuffer.new()
	local rig = LookAheadRig.new()
	local input = ArcadeInput.new()
	local lastSnapshotLocalMs = 0
	local hintsKey = ""
	local sendAccum = 0
	local localTick = 0
	local localSeq = 0
	local lastBotSeed = nil
	-- D13/структурный resync: рендер не стартует до первого full (hasFull — внутри ClientRenderGate).
	local renderGate = ClientRenderGate.new()
	local lastAppliedTick = -1
	local awaitingResyncFull = false
	local lastResyncRequestMs = -1
	-- H10.6: профиль качества из токенов (Low по умолчанию на мобилках), p95-авто-деградация.
	local quality = QualityController.new()
	-- Стик: экранные оси (nx вправо, nz вниз) → мировые (X — длина, Z — ширина).
	-- Камера смотрит вдоль +X, поэтому «вверх» экрана = +X, «вправо» = +Z.
	local uiHooks = {
		onStick = function(x, z)
			input:setStick(-z, x)
		end,
		onButtonDown = function(b)
			input:press(b)
			if METRICS then
				noteButtonPress(os.clock())
			end
		end,
		onButtonUp = function(b)
			input:release(b)
		end,
		onSwipe = function(dx, dz)
			input:swipe(-dz, dx)
		end,
		onSelectMode = function(mode, formatId)
			remotes.control:FireServer({
				action = "selectMode",
				mode = mode,
				formatId = formatId,
			})
		end,
		onRematch = function()
			remotes.control:FireServer({
				action = "rematch",
			})
		end,
	}
	-- Безопасная привязка хуков качества (RobloxUI H10-C подхватывает их после слияния).
	local hooksRecord = uiHooks
	hooksRecord.onQualityChange = function(raw)
		quality:setQuality(raw)
	end
	hooksRecord.getQuality = function()
		return quality:getQuality()
	end
	local ui = RobloxUI.new(localPlayer, uiHooks)
	local scenePerf = ScenePerfRuntime.new(quality)
	quality:onChange(function()
		scenePerf:enforceSoundLimit()
	end)
	local function computeContext()
		-- Наблюдатель (1.11): ввод не отправляется, геометрия/слот не нужны.
		if localPlayer:GetAttribute("MutangolSpectating") == true then
			return nil
		end
		local own = readOwnSlot(localPlayer)
		if own == nil then
			return nil
		end
		local snap = buffer.latest
		if snap == nil or snap.geometry == nil then
			return nil
		end
		return resolveArcadeContext(snap, own.id, own.teamId, input:isSprintHeld(), snap.geometry)
	end
	local function updateHints(ctx)
		local key = ctx.passIntent .. "|" .. ctx.shotIntent .. "|" .. ctx.tackleIntent
		if key == hintsKey then
			return nil
		end
		hintsKey = key
		ui:setHints(getArcadeHints(ctx))
	end
	local function requestResync()
		local nowMs = os.clock() * 1000
		-- Анти-спам: повторный структурный запрос не чаще 500 мс.
		if awaitingResyncFull and lastResyncRequestMs >= 0 and nowMs - lastResyncRequestMs < 500 then
			return nil
		end
		lastResyncRequestMs = nowMs
		awaitingResyncFull = true
		remotes.resync:FireServer()
	end
	remotes.snapshot.OnClientEvent:Connect(function(snapshot, events)
		if snapshot.contractVersion ~= CONTRACT_VERSION then
			warn("[Mutangol] contractVersion mismatch: " .. tostring(snapshot.contractVersion))
			return nil
		end
		-- Наблюдение HOL на клиенте: только неструктурные пропуски снапшотов
		-- (tickDelta > 3 и <= ARCADE_RESYNC_GAP_TICKS). Разрыв > 10 — структурный resync
		-- (snapStructural), в holBreaks не дублируется; решение не меняет.
		if METRICS and lastAppliedTick >= 0 and not isTickRegression(snapshot.tick, lastAppliedTick) then
			local obsTickDelta = u32ForwardDelta(snapshot.tick, lastAppliedTick)
			if obsTickDelta > ARCADE_SNAPSHOT_INTERVAL_TICKS and obsTickDelta <= ARCADE_RESYNC_GAP_TICKS then
				local missing = math.floor((obsTickDelta - 1) / ARCADE_SNAPSHOT_INTERVAL_TICKS)
				if missing < 1 then
					missing = 1
				end
				noteHolBreak("tick", missing, os.clock())
			end
		end
		local decision = renderGate:acceptSnapshot(snapshot.full == true)
		if not decision.apply then
			return nil
		end
		local isFull = snapshot.full == true
		local hasSeed = isFull and snapshot.botSeed ~= nil
		-- Новый матч/рематч/selectMode (1.2): full с новым botSeed — сброс локальной эпохи ввода.
		local seedChanged = hasSeed and (lastBotSeed == nil or snapshot.botSeed ~= lastBotSeed)
		local epochReset = decision.firstFull or seedChanged
		local snapPositions = false
		if epochReset then
			if hasSeed then
				lastBotSeed = snapshot.botSeed
			end
			snapPositions = true
			localTick = 0
			localSeq = 0
			sendAccum = 0
			input:releaseAll()
			input:clearQueued()
			awaitingResyncFull = false
			lastResyncRequestMs = -1
			ui:resetResyncTracking()
			if METRICS then
				noteSnapReason(if decision.firstFull then "first" else "resync")
			end
		else
			-- Единственные триггеры resync — структурные: разрыв tick > 10 или регрессия tick.
			local structuralMismatch = false
			if lastAppliedTick >= 0 then
				if isTickRegression(snapshot.tick, lastAppliedTick) then
					structuralMismatch = true
				elseif u32ForwardDelta(snapshot.tick, lastAppliedTick) > ARCADE_RESYNC_GAP_TICKS then
					structuralMismatch = true
				end
			end
			if structuralMismatch then
				snapPositions = true
				if METRICS then
					noteSnapReason("structural")
				end
				requestResync()
			elseif isFull and awaitingResyncFull then
				snapPositions = true
				awaitingResyncFull = false
				if METRICS then
					noteSnapReason("resync")
				end
			elseif exceedsJerkThreshold(buffer.latest, snapshot) then
				snapPositions = true
				if METRICS then
					local jd = jerkDetails(buffer.latest, snapshot)
					noteJerkSnap(jd.ball, jd.players)
				end
			end
			-- Иначе full совпал с локальным → обновляем часы/ростер БЕЗ снапа позиций.
		end
		local batch = if isNil(events) then {} else events
		if snapPositions then
			buffer:clear()
		end
		buffer:push(snapshot)
		lastAppliedTick = snapshot.tick
		lastSnapshotLocalMs = os.clock() * 1000
		-- Наблюдатель (1.11): UI показывает статус наблюдателя, ввод не шлётся.
		ui:setObserver(localPlayer:GetAttribute("MutangolSpectating") == true)
		ui:update(snapshot, batch)
		local ctx = computeContext()
		if ctx ~= nil then
			updateHints(ctx)
		end
		if METRICS then
			local appliedClock = os.clock()
			noteSnapshotApplied(appliedClock)
			maybeReportMetrics("client", appliedClock)
		end
	end)
	local runService = game:GetService("RunService")
	runService.RenderStepped:Connect(function(dt)
		if not renderGate:isRenderAllowed() then
			return nil
		end
		local latest = buffer.latest
		if latest == nil then
			return nil
		end
		-- Оценка времени рендера на шкале тиков сервера (интерполяция между prev и latest).
		local localNowMs = os.clock() * 1000
		local renderTimeMs = (latest.tick - ARCADE_SNAPSHOT_INTERVAL_TICKS) * (1000 / TICK_HZ) + math.max(0, localNowMs - lastSnapshotLocalMs)
		local frameMs = dt * 1000
		quality:noteFrameMs(frameMs)
		local view = buffer:sample(renderTimeMs)
		local camera = game:GetService("Workspace").CurrentCamera
		if view ~= nil then
			local cam = rig:update(view, dt, latest)
			if camera ~= nil then
				camera.CameraType = Enum.CameraType.Scriptable
				camera.CFrame = CFrame.lookAt(Vector3.new(cam.pos.x, cam.pos.y, cam.pos.z), Vector3.new(cam.lookAt.x, cam.lookAt.y, cam.lookAt.z))
				camera.FieldOfView = cam.fovDeg
			end
			ui:applyVisuals(view)
			-- H10.6: culling/LOD маркеров, пул частиц и бюджеты — только визуал (D13 уже пройден).
			scenePerf:applyFrame(view, camera, dt)
		end
		if METRICS then
			noteFrameTiming(frameMs, quality:getP95FrameMs())
			local budget = quality:getEffectiveBudget()
			local stats = scenePerf:getObjectStats()
			noteVisualBudget({
				quality = quality:getQuality(),
				particlesActive = scenePerf:getActiveParticles(),
				particlesMax = budget.maxParticles,
				sceneObjectsVisible = stats.visible,
				sceneObjectsTotal = stats.total,
				degradedSteps = quality:getAppliedSteps(),
			})
		end
		-- Часы HUD: tick + elapsed с интерполяцией между обновлениями (in_play растёт только в in_play).
		local elapsedTicks = math.max(0, ((localNowMs - lastSnapshotLocalMs) / 1000) * TICK_HZ)
		local extra = if latest.phase == "in_play" then math.min(elapsedTicks, ARCADE_SNAPSHOT_INTERVAL_TICKS) else 0
		ui:setClockTicks(latest.clock.inPlayTicks + extra)
		-- Отправка кадров ввода 30 Гц (1.1); на один пакет — один buildFrame (пульсы D,0,D не теряются).
		local clk = advanceSendClock(sendAccum, dt, ARCADE_INPUT_SEND_HZ)
		sendAccum = clk.accum
		local sendCount = clk.count
		if sendCount > 4 then
			sendCount = 4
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
				if not (i < sendCount) then
					break
				end
				local ctx = computeContext()
				if ctx == nil then
					break
				end
				updateHints(ctx)
				localTick += 1
				localSeq = nextU32Seq(localSeq)
				local frame = input:buildFrame(ctx, localTick, localSeq)
				remotes.input:FireServer(frame)
			end
		end
	end)
end
bootstrap()
