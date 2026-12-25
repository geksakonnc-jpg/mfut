# H10.1 — Стадионы, окружение, освещение, погода (план; НЕ код)
Контекст: слой 4 (`PolygonScene`/`LookAheadRig`/`client/**`), НЕ `core/**`. Геометрия/погода/покрытия — из `config/stadiums.json`, `weather.json`, `surfaces.json` (не дублировать, конфиги не менять здесь); визуальные параметры — `design_system.json` (H10-T1 разблокирован). До H4b — консервативные бюджеты H10.6 (≤2 теневых источника, ≤100 частиц, ≤30 толпы, ≤120 м, LOD 15 м; Low-дефолт мобилки). Без внешних моделей/текстур: примитивы/UI/частицы Roblox.

## MVP / Should / Later
| Пункт | Файл / слой 4 | Токен design_system | H4 | Риск |
|---|---|---|---|---|
| MUST · Поле и разметка: покрытие по `surface_id` (12 покрытий), газон/линии, штрафная, центр, углы, ворота/штанги/сетка | PolygonScene | `surfaceVisuals` (H10-T1), `palette.*` | TBD | читаемость разметки |
| MUST · Борта/периметр: `arena_boards` (борта+потолок), `classic_lines`, `sumo_ring` — по `stadiums.json` | PolygonScene | `stadiumTokens`, `palette.border/surfaceAlt` | TBD | коллизии/визуал бортов |
| MUST · Стадион-оболочка: трибуны/задник, забор/щиты, скамейки, угловые флаги, небо/горизонт, физическое табло | PolygonScene / MatchHUD | `stadiumTokens`, `crowdTokens`, `palette.bg` | TBD | перф, «серый placeholder» |
| MUST · Базовый свет: день/ясно, солнце/ambient, тени, exposure/контраст, читаемость мяча/игроков/ворот на 12 покрытиях | PolygonScene | `lightingPresets`, `palette.*`, `states.*` | TBD | тёмные покрытия/тени |
| MUST · MVP-пресеты стадиона: `mvp_60x40_classic` (3v3 — эталон первого экрана) + `arena_boards` (5v5); ночь/прожекторы (`night_floodlights`) в упрощённом виде (≤2 теневых источника) — для контраста и атмосферы | PolygonScene | `stadiumTokens`, `lightingPresets` | TBD | объём/перф |
| MUST · Толпа/атмосфера Low: ≤30 низкополигональных объектов, статичные флаги/баннеры, лёгкая анимация; на мобилках отключаема авто-деградацией | PolygonScene | `crowdTokens` | TBD | draw calls/память |
| SHOULD · Остальные пресеты (`futsal_5v5`, `street_5v5`, `beach_3v3`, `full_11v11`, `sumo_ring`) и полный `night_floodlights`; «Лунный час» (луна+тени+кокон), оверкаст | PolygonScene / LookAheadRig | `stadiumTokens`, `lightingPresets`, `palette.overcharge` | TBD | контент/перф |
| SHOULD · Погода по `weather.json`: `rain` (мокрый блеск, брызги, лужи, ≤50 частиц на мобилках), `wind` (флаги/частицы), `snow_ice` (снег/лёд), `heat` (марево); `clear` — MVP | PolygonScene / JuiceController | `weatherVisual` | TBD | перф/мобилки |
| SHOULD · Детализация: табло-анимации, угловые флаги-анимация, дождевые отражения (ПК/High); скамейки/разминка | PolygonScene | `stadiumTokens` | TBD | контент/перф |
| LATER · День/ночь-цикл, сумо-арена/форматные модели, отражения High, кастомные ассеты — post-MVP/ОТКЛОНЕНО | PolygonScene | TBD | — | контент |

## Технические ограничения
- Свет: ≤2 теневых источника (до H4b; на мобилках — упрощённые тени/без High), без тяжёлого post-processing; проверить p95 (H10.6).
- Погода — визуал поверх конфиг-множителей `weather.json`, НЕ расчёт физики; интенсивность/частицы — из `weatherVisual`.
- Геометрия/борта/цели — из `StadiumSpec`/`stadiums.json`; визуал не меняет коллизии и правила (клиент физику не считает).
- `surface_id`: визуальный материал и контраст команды на всех 12 покрытиях (`grass_dry`, `grass_wet`, `turf`, `dirt`, `concrete`, `wood`, `steel`, `plexiglass`, `post`, `board`, `net`, `sand_deep`).
- Внешние модели/текстуры/звуки запрещены; всё примитивами/UI/частицами; звук — по H10.5 (стоковые ID/заглушки).

## Токены (H10-T1, разблокированы)
`stadiumTokens`, `surfaceVisuals`, `lightingPresets`, `weatherVisual`, `crowdTokens`, `qualityPresets`, `perfBudgets` — значения TBD (Architect), структура — техлид.

## Порядок тикетов
1. MUST: `mvp_60x40_classic` (поле, разметка, ворота, борта, небо, день) + `arena_boards` + упрощённая ночь/прожекторы + толпа Low + читаемость 12 покрытий/P10.
2. MUST: стадион-оболочка (трибуны/задний план/щиты/табло) + бюджеты H10.6 (Low-дефолт, авто-деградация).
3. SHOULD: остальные пресеты + полный свет/«Лунный час» + погода.
4. LATER: детализация/цикл дня-ночи/отражения High.

## Открытые вопросы (TBD)
- Числа H4a/H4b; технология света Roblox (Future/ShadowMap/Atmosphere/Bloom) и лимиты мобилок — Studio smoke.
- Минимальный набор пресетов MVP (подтвердить `mvp_60x40_classic` + `arena_boards`); значения токенов H10-T1; D1/D7 — не блокируют.
