-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/shared/Metrics.ts — лёгкая инструментация H4a/H4b (только наблюдение, транспорт не меняет).
-- Всё под флагом METRICS: при false функции возвращаются сразу, счётчики/логи не работают.
-- Luau/roblox-ts-совместимо: без Node API, Set/Map/RegExp/Math.random/Date.now; только массивы и Record.
--
-- Счётчики:
-- - D5 snap: snapD5 — число snap-срабатываний по порогам (мяч > 4.5 м / игрок > 2.5 м),
--   snapD5Ball — из них с превышением мяча, snapD5Players — с превышением хотя бы одного игрока,
--   snapD5PlayerCount — суммарное число игроков, превысивших порог.
--   Также счётчики причин snap: first / structural / resync.
-- - HOL (сервер, основной счётчик, с поправкой на rate-limit):
--     expectedDelta = 1 + droppedSinceAccept,
--     где droppedSinceAccept — пакеты, отброшенные rate-limit (или проигнорированные
--     в dead/set_piece) с момента последнего принятого seq.
--     Разрыв = u32ForwardDelta(packet.seq, lastSeq) > expectedDelta;
--     missing = seqDelta - expectedDelta.
--   HOL (клиент, по снапшотам): только неструктурные пропуски:
--     tickDelta > SNAPSHOT_INTERVAL_TICKS (3) и tickDelta <= RESYNC_GAP_TICKS (10);
--     missing = max(1, floor((tickDelta - 1) / 3)).
--     tickDelta > 10 — структурный resync (snapStructural), в HOL не дублируется.
--   Каждое событие пишется в скользящее окно 120 с; holAlert = в окне >= 3 разрывов.
--   holAlert пересчитывается при prune окна (в noteHolBreak и reportMetrics).
--   holAlertCount — число переходов в состояние тревоги.
-- - p95 «кнопка → вид»: метка os.clock() на нажатии кнопки, при применении снапшота
--   задержки (мс) добавляются в массив; p95 = отсортированная копия, индекс ceil(0.95*n)-1.
-- - full-пакет: прокси размера JSONEncode(snap) + string.len (точные байты — Studio Network panel).
--
-- Модуль раздельный в Luau VM клиента и сервера (отдельные экземпляры состояния).
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local arraySlice = _luau.arraySlice
local sortBy = _luau.sortBy
--* Главный выключатель инструментации. false → никаких вычислений и логов. 
local METRICS = true
--* Период периодического [Metrics]-отчёта, с. 
local METRICS_REPORT_INTERVAL_SEC = 5
--* Окно подсчёта HOL-разрывов, с. 
local METRICS_HOL_WINDOW_SEC = 120
--* Порог числа HOL-разрывов в окне для тревоги. 
local METRICS_HOL_BREAKS_ALERT = 3
--* Максимум хранимых задержек p95 (старые вытесняются). 
local METRICS_MAX_LATENCIES = 4096
--* Максимум ожидающих нажатий (старые вытесняются). 
local METRICS_MAX_PENDING_PRESSES = 64
--* Время жизни ожидающего нажатия, с (старше — отбрасывается без замера). 
local METRICS_PENDING_PRESS_TTL_SEC = 5
--* Периодический отчёт сервера: раз в N тиков (при 60 Гц = 5 с). 
local METRICS_SERVER_REPORT_EVERY_TICKS = 300
-- Luau-глобал JSONEncode отсутствует в декларациях @rbxts/types; вызов только через pcall.
-- ─────────────── Счётчики snap D5 и причин ───────────────
local snapApplied = 0
local snapFirst = 0
local snapStructural = 0
local snapResync = 0
local snapD5 = 0
local snapD5Ball = 0
local snapD5Players = 0
local snapD5PlayerCount = 0
-- ─────────────── HOL-разрывы ───────────────
local holBreaksTotal = 0
local holMissingTotal = 0
local holAlert = false
local holAlertCount = 0
local holBreakClocks = {}
-- ─────────────── p95 «кнопка → вид» ───────────────
local pendingPressClocks = {}
local latenciesMs = {}
local buttonPresses = 0
local latencySamples = 0
-- ─────────────── Full-пакет ───────────────
local fullCount = 0
local lastFullBytes = -1
-- ─────────────── Визуальные метрики H10.6 (аддитивно) ───────────────
--* Снимок визуального бюджета/сцены для [Metrics] (качество, частицы, объекты, шаги деградации). 
local visualFrames = 0
local visualFrameMsSum = 0
local lastFrameP95Ms = 0
local lastVisualState = {
	quality = "",
	particlesActive = 0,
	particlesMax = 0,
	sceneObjectsVisible = 0,
	sceneObjectsTotal = 0,
	degradedSteps = {},
}
local lastReportClock = -1
local function pruneHolWindow(nowSec)
	local cutoff = nowSec - METRICS_HOL_WINDOW_SEC
	local arr = holBreakClocks
	local write = 0
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #arr) then
				break
			end
			local t = arr[i + 1]
			if t >= cutoff then
				arr[write + 1] = t
				write += 1
			end
		end
	end
	while #arr > write do
		arr[#arr] = nil
	end
	-- Пересчёт тревоги по актуальному окну (снятие без инкремента holAlertCount).
	if holAlert and #arr < METRICS_HOL_BREAKS_ALERT then
		holAlert = false
	end
end
local function prunePendingPressClocks(nowSec)
	local cutoff = nowSec - METRICS_PENDING_PRESS_TTL_SEC
	local arr = pendingPressClocks
	local write = 0
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #arr) then
				break
			end
			local t = arr[i + 1]
			if t >= cutoff then
				arr[write + 1] = t
				write += 1
			end
		end
	end
	while #arr > write do
		arr[#arr] = nil
	end
	while #arr > METRICS_MAX_PENDING_PRESSES do
		table.remove(arr, 1)
	end
end
--* Наблюдение HOL-разрыва: kind = "seq" | "tick", missing — оценка пропущенных пакетов/снапшотов. 
local function noteHolBreak(kind, missing, nowSec)
	if not METRICS then
		return nil
	end
	holBreaksTotal += 1
	if missing > 0 then
		holMissingTotal += missing
	end
	local _nowSec = nowSec
	table.insert(holBreakClocks, _nowSec)
	pruneHolWindow(nowSec)
	local inWindow = #holBreakClocks
	if inWindow >= METRICS_HOL_BREAKS_ALERT then
		if not holAlert then
			holAlert = true
			holAlertCount += 1
			print("[Metrics] HOL alert: " .. tostring(inWindow) .. " breaks in " .. tostring(METRICS_HOL_WINDOW_SEC) .. "s (last=" .. kind .. ", missing=" .. tostring(missing) .. ")")
		end
	else
		holAlert = false
	end
end
--* Причина snap позиций (first / structural / resync). 
local function noteSnapReason(reason)
	if not METRICS then
		return nil
	end
	if reason == "first" then
		snapFirst += 1
	elseif reason == "structural" then
		snapStructural += 1
	elseif reason == "resync" then
		snapResync += 1
	end
end
--* D5 snap по порогам рывка: мяч > 4.5 м, игроки > 2.5 м (наблюдение, решение принято вызывающим). 
local function noteJerkSnap(ballExceeded, playerExceededCount)
	if not METRICS then
		return nil
	end
	snapD5 += 1
	if ballExceeded then
		snapD5Ball += 1
	end
	if playerExceededCount > 0 then
		snapD5Players += 1
	end
	if playerExceededCount > 0 then
		snapD5PlayerCount += playerExceededCount
	end
end
--* Метка нажатия кнопки (os.clock, сек). 
local function noteButtonPress(nowSec)
	if not METRICS then
		return nil
	end
	buttonPresses += 1
	local _nowSec = nowSec
	table.insert(pendingPressClocks, _nowSec)
	prunePendingPressClocks(nowSec)
end
--* Применение снапшота/кадра: закрывает ожидающие нажатия и копит задержки (мс). 
local function noteSnapshotApplied(nowSec)
	if not METRICS then
		return nil
	end
	snapApplied += 1
	prunePendingPressClocks(nowSec)
	if #pendingPressClocks == 0 then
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
			if not (i < #pendingPressClocks) then
				break
			end
			local ms = (nowSec - pendingPressClocks[i + 1]) * 1000
			if ms < 0 then
				ms = 0
			end
			local _ms = ms
			table.insert(latenciesMs, _ms)
			latencySamples += 1
			if #latenciesMs > METRICS_MAX_LATENCIES then
				table.remove(latenciesMs, 1)
			end
		end
	end
	while #pendingPressClocks > 0 do
		pendingPressClocks[#pendingPressClocks] = nil
	end
end
--* p95: отсортированная копия, индекс ceil(0.95*n)-1 (0 при пустом массиве). 
local function computeP95(values)
	local n = #values
	if n <= 0 then
		return 0
	end
	local sorted = arraySlice(values, 0)
	sortBy(sorted, function(a, b)
		return a - b
	end)
	local idx = math.ceil(0.95 * n) - 1
	if idx < 0 then
		idx = 0
	end
	if idx >= n then
		idx = n - 1
	end
	return sorted[idx + 1]
end
--* Прокси размера full-пакета: JSONEncode + string.len; -1 при недоступности/ошибке. 
local function estimateJsonBytes(value)
	if not METRICS then
		return -1
	end
	local ok, res = pcall(function()
		return JSONEncode(value)
	end)
	if not ok then
		return -1
	end
	if type(res) == "string" then
		return #res
	end
	return -1
end
--* Лог прокси-размера full-пакета: `[Metrics] fullSizeBytes=...`. 
local function noteFullSnapshotSize(snapshot)
	if not METRICS then
		return -1
	end
	fullCount += 1
	local bytes = estimateJsonBytes(snapshot)
	if bytes >= 0 then
		lastFullBytes = bytes
	end
	print("[Metrics] fullSizeBytes=" .. tostring(bytes) .. " (proxy=JSONEncode)")
	return bytes
end
--* Кадр рендера: копит интервальную fps-статистику и последний p95 кадра (мс). 
local function noteFrameTiming(frameMs, p95FrameMs)
	if not METRICS then
		return nil
	end
	if not (frameMs > 0) then
		return nil
	end
	visualFrames += 1
	visualFrameMsSum += frameMs
	if p95FrameMs >= 0 then
		lastFrameP95Ms = p95FrameMs
	end
end
--* Текущее состояние визуального бюджета/сцены для периодического [Metrics]-отчёта. 
local function noteVisualBudget(state)
	if not METRICS then
		return nil
	end
	lastVisualState = {
		quality = state.quality,
		particlesActive = state.particlesActive,
		particlesMax = state.particlesMax,
		sceneObjectsVisible = state.sceneObjectsVisible,
		sceneObjectsTotal = state.sceneObjectsTotal,
		degradedSteps = arraySlice(state.degradedSteps, 0),
	}
end
local function round1(v)
	return math.floor(v * 10 + 0.5) / 10
end
--* Отчёт `[Metrics]` по текущему состоянию (сбрасывает только окно HOL по времени). 
local function reportMetrics(tag, nowSec)
	if not METRICS then
		return nil
	end
	pruneHolWindow(nowSec)
	prunePendingPressClocks(nowSec)
	local p95 = computeP95(latenciesMs)
	local avgFrameMs = if visualFrames > 0 then visualFrameMsSum / visualFrames else 0
	local fps = if avgFrameMs > 0 then 1000 / avgFrameMs else 0
	local degradedText = "none"
	if #lastVisualState.degradedSteps > 0 then
		degradedText = ""
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #lastVisualState.degradedSteps) then
					break
				end
				degradedText ..= (if i > 0 then "|" else "") .. lastVisualState.degradedSteps[i + 1]
			end
		end
	end
	print("[Metrics] " .. tag .. " snapsApplied=" .. tostring(snapApplied) .. " snapD5=" .. tostring(snapD5) .. " snapBall=" .. tostring(snapD5Ball) .. " snapPlayerEvents=" .. tostring(snapD5Players) .. " snapPlayerCount=" .. tostring(snapD5PlayerCount) .. " snapFirst=" .. tostring(snapFirst) .. " snapStructural=" .. tostring(snapStructural) .. " snapResync=" .. tostring(snapResync) .. " holBreaksTotal=" .. tostring(holBreaksTotal) .. " holMissingTotal=" .. tostring(holMissingTotal) .. " holBreaks2m=" .. tostring(#holBreakClocks) .. " holAlert=" .. tostring(holAlert) .. " holAlertCount=" .. tostring(holAlertCount) .. " press=" .. tostring(buttonPresses) .. " latSamples=" .. tostring(latencySamples) .. " p95Ms=" .. tostring(round1(p95)) .. " fullCount=" .. tostring(fullCount) .. " fullSizeBytes=" .. tostring(lastFullBytes) .. " quality=" .. (if #lastVisualState.quality > 0 then lastVisualState.quality else "unknown") .. " fps=" .. tostring(round1(fps)) .. " frameP95Ms=" .. tostring(round1(lastFrameP95Ms)) .. " particles=" .. tostring(lastVisualState.particlesActive) .. " particlesMax=" .. tostring(lastVisualState.particlesMax) .. " sceneObjects=" .. tostring(lastVisualState.sceneObjectsVisible) .. " sceneObjectsTotal=" .. tostring(lastVisualState.sceneObjectsTotal) .. " degradedSteps=" .. degradedText)
	visualFrames = 0
	visualFrameMsSum = 0
end
--* Периодический отчёт (не чаще METRICS_REPORT_INTERVAL_SEC). 
local function maybeReportMetrics(tag, nowSec)
	if not METRICS then
		return nil
	end
	if lastReportClock >= 0 and nowSec - lastReportClock < METRICS_REPORT_INTERVAL_SEC then
		return nil
	end
	lastReportClock = nowSec
	reportMetrics(tag, nowSec)
end
return {
	noteHolBreak = noteHolBreak,
	noteSnapReason = noteSnapReason,
	noteJerkSnap = noteJerkSnap,
	noteButtonPress = noteButtonPress,
	noteSnapshotApplied = noteSnapshotApplied,
	computeP95 = computeP95,
	estimateJsonBytes = estimateJsonBytes,
	noteFullSnapshotSize = noteFullSnapshotSize,
	noteFrameTiming = noteFrameTiming,
	noteVisualBudget = noteVisualBudget,
	reportMetrics = reportMetrics,
	maybeReportMetrics = maybeReportMetrics,
	METRICS = METRICS,
	METRICS_REPORT_INTERVAL_SEC = METRICS_REPORT_INTERVAL_SEC,
	METRICS_HOL_WINDOW_SEC = METRICS_HOL_WINDOW_SEC,
	METRICS_HOL_BREAKS_ALERT = METRICS_HOL_BREAKS_ALERT,
	METRICS_MAX_LATENCIES = METRICS_MAX_LATENCIES,
	METRICS_MAX_PENDING_PRESSES = METRICS_MAX_PENDING_PRESSES,
	METRICS_PENDING_PRESS_TTL_SEC = METRICS_PENDING_PRESS_TTL_SEC,
	METRICS_SERVER_REPORT_EVERY_TICKS = METRICS_SERVER_REPORT_EVERY_TICKS,
}
