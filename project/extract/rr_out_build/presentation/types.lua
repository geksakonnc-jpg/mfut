-- Compiled with roblox-ts v2.3.0
-- presentation/types.ts — типы слоя 4 (презентация). Чистый TS, без движков и без core/.
-- Числа физики здесь не дублируются: всё берётся из assets/design_system.json и config/*.json.
--* Частота симуляции (60 Гц, physics.fixed_dt = 1/60). Клиент не импортирует core/. 
local TICK_HZ = 60
--* Длительность одного тика, мс. 
local TICK_MS = 1000 / TICK_HZ
--* Шаг рендера по умолчанию (60 FPS), с. 
local DEFAULT_RENDER_DT = 1 / TICK_HZ
--* Интерполированное состояние между двумя снимками (или snap к одному). 
--* Вход камеры для рендера. 
--* Выход JuiceController (только рендер). 
-- ───────────────────── Дизайн-система (срез) ─────────────────────
--* Опции LookAheadRig. 
--* Опции JuiceController. 
return {
	TICK_HZ = TICK_HZ,
	TICK_MS = TICK_MS,
	DEFAULT_RENDER_DT = DEFAULT_RENDER_DT,
}
