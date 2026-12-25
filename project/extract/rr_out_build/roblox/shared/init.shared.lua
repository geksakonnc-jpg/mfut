-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/shared/init.shared.ts — общие константы Roblox Arcade MVP (без движков/физики).
-- Используется сервером (ArcadeMatch) и клиентом (сетевой cadence), не импортирует configBundle.
local CONTRACT_VERSION = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "contracts").CONTRACT_VERSION
--* Версия контракта, с которой работает Roblox-клиент/сервер. 
local ARCADE_CONTRACT_VERSION = CONTRACT_VERSION
--* Частота симуляции/сети (60 Гц). 
local ARCADE_TICK_HZ = 60
--* Снимок раз в N тиков = 20 Гц. 
local ARCADE_SNAPSHOT_INTERVAL_TICKS = 3
--* Обратный отсчёт до старта после первого игрока, с (MVP). 
local ARCADE_COUNTDOWN_SEC = 3
--* Игроков в матче 3v3 (3 полевых + GK на команду). 
local ARCADE_SLOTS_PER_MATCH = 8
--* Слотов в матче 3v3 (4+4). 
local ARCADE_MATCH_SLOTS_3V3 = 8
--* Слотов в матче 5v5 (6+6: GK + 5 полевых на команду). 
local ARCADE_MATCH_SLOTS_5V5 = 12
--* Частота отправки пакетов ввода клиентом, Гц (1.1: согласованный cadence). 
local ARCADE_INPUT_SEND_HZ = 30
--* Пауза перед авто-рестартом матча в режиме C после full_time, сек. 
local ARCADE_C_REMATCH_DELAY_SEC = 3
-- ─────────────── Транспорт/сессия (R1 part 2.1, план v3) ───────────────
--* Полный снапшот: каждые 100 тиков (кроме входа и ответа на resync). 
local ARCADE_FULL_SNAPSHOT_INTERVAL_TICKS = 100
--* Структурный разрыв tick > 10 тиков → resync + snap позиций. 
local ARCADE_RESYNC_GAP_TICKS = 10
--* Grace-период слота после выхода игрока (сек): слот не отдаётся боту. 
local ARCADE_GRACE_SEC = 30
--* Валидация ввода: не более 8 пакетов за 200 мс с одного игрока (запас над 30 Гц). 
local ARCADE_INPUT_RATE_WINDOW_SEC = 0.2
local ARCADE_INPUT_RATE_MAX = 8
--* Серверный кулдаун запросов resync от одного игрока (сек). 
local ARCADE_RESYNC_COOLDOWN_SEC = 0.5
--* Пороги рывка (м): выше → snap позиций, без lerp. 
local ARCADE_BALL_SNAP_DIST_M = 4.5
local ARCADE_PLAYER_SNAP_DIST_M = 2.5
--* u32-арифметика без переполнения (JS number, wrap-safe). 
local U32_MOD = 4294967296
local U32_HALF = 2147483648
local function u32ForwardDelta(nextVal, prev)
	local d = (nextVal - prev) % U32_MOD
	if d < 0 then
		d += U32_MOD
	end
	return d
end
--* Следующий u32-seq клиента (0..0xFFFFFFFF, wrap-safe). 
local function nextU32Seq(seq)
	-- Без global math: модуль импортируется и в Node вне тестового полифилла.
	if seq >= U32_MOD - 1 then
		return 0
	end
	local trunc = seq - (seq % 1)
	return trunc + 1
end
--* Wrap-safe сравнение seq ввода: новее ли seq, чем lastSeq. 
local function isNewerU32Seq(seq, lastSeq)
	local d = u32ForwardDelta(seq, lastSeq)
	return d > 0 and d < U32_HALF
end
--* Wrap-safe регрессия tick: tick «позади» lastTick вне окна полупериода. 
local function isTickRegression(tick, lastTick)
	return u32ForwardDelta(tick, lastTick) >= U32_HALF
end
return {
	u32ForwardDelta = u32ForwardDelta,
	nextU32Seq = nextU32Seq,
	isNewerU32Seq = isNewerU32Seq,
	isTickRegression = isTickRegression,
	ARCADE_CONTRACT_VERSION = ARCADE_CONTRACT_VERSION,
	ARCADE_TICK_HZ = ARCADE_TICK_HZ,
	ARCADE_SNAPSHOT_INTERVAL_TICKS = ARCADE_SNAPSHOT_INTERVAL_TICKS,
	ARCADE_COUNTDOWN_SEC = ARCADE_COUNTDOWN_SEC,
	ARCADE_SLOTS_PER_MATCH = ARCADE_SLOTS_PER_MATCH,
	ARCADE_MATCH_SLOTS_3V3 = ARCADE_MATCH_SLOTS_3V3,
	ARCADE_MATCH_SLOTS_5V5 = ARCADE_MATCH_SLOTS_5V5,
	ARCADE_INPUT_SEND_HZ = ARCADE_INPUT_SEND_HZ,
	ARCADE_C_REMATCH_DELAY_SEC = ARCADE_C_REMATCH_DELAY_SEC,
	ARCADE_FULL_SNAPSHOT_INTERVAL_TICKS = ARCADE_FULL_SNAPSHOT_INTERVAL_TICKS,
	ARCADE_RESYNC_GAP_TICKS = ARCADE_RESYNC_GAP_TICKS,
	ARCADE_GRACE_SEC = ARCADE_GRACE_SEC,
	ARCADE_INPUT_RATE_WINDOW_SEC = ARCADE_INPUT_RATE_WINDOW_SEC,
	ARCADE_INPUT_RATE_MAX = ARCADE_INPUT_RATE_MAX,
	ARCADE_RESYNC_COOLDOWN_SEC = ARCADE_RESYNC_COOLDOWN_SEC,
	ARCADE_BALL_SNAP_DIST_M = ARCADE_BALL_SNAP_DIST_M,
	ARCADE_PLAYER_SNAP_DIST_M = ARCADE_PLAYER_SNAP_DIST_M,
	U32_MOD = U32_MOD,
	U32_HALF = U32_HALF,
}
