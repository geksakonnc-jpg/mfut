# H10.5 — Звук и атмосфера (план; НЕ код)
Контекст: слой 4 (`presentation/JuiceController.ts`, `CommentaryController.ts`, `client/ui/**`, `roblox/**`), НЕ `core/**`. Звук — единственный слой с ассетами (модерация Roblox): MVP — стоковые `rbxassetid` + тихие заглушки (`config/audio_map.json`, `fx_map.json`, `design_system.audioBuses`); кастом — отдельным тикетом после Gate 2. **H10.5a (до кода H10.5): проверить наличие стоковых ID** для свистка, удара, гола, UI-клика, атмосферы; если нет — тихие заглушки. Конфиги не менять здесь (отдельный тикет вне ядра). Токены `volume.*`, `surfaceSfx`, `musicLayers`, `ambiencePresets`, `commentaryLines` — H10-T3 (разблокированы). Мобилки: ≤4 одновременных звука, без голоса комментатора в MVP.

## MVP / Should / Later
| Пункт | Файл / слой 4 | Токен design_system | H4 | Риск |
|---|---|---|---|---|
| MUST · Шины `sfx`, `music`, `whistle`, `ui`, `ambience`, `commentary` (`audioBuses`), громкости/приглушение в меню/настройках; в онлайн-матче без паузы | JuiceController / RobloxUI | `audioBuses.*`, `volume.*` (H10-T3) | нет | громкость/клиппинг |
| MUST · H10.5a: аудит стоковых `rbxassetid` (свисток, удар, гол, UI-клик, атмосфера) — 1 итерация до кода; зафиксировать в `audio_map.json`/`fx_map.json` отдельным тикетом; fallback — тихие заглушки | RobloxUI / JuiceController | `audio_map.json`, `fx_map.json` | нет | пустой звук |
| MUST · Удары/касания мяча по `surface_id` + `weather.json` (студ-хруст расширить: газон/бетон/дерево/металл/песок/лёд/стекло) | JuiceController | `audioBuses.sfx`, `fx.sound`, `surfaceSfx` | TBD | ассеты/модерация |
| MUST · UI-звуки: клик/подтверждение/назад/ошибка/таймер/гол/свисток; тизер мутанта/флекс гола | RobloxUI / MatchHUD | `audioBuses.ui`, `fx.sound` | нет | перегруз |
| MUST · Свисток: старт/гол/аут/фол/перерыв/финал/пенальти (+ reverb-свист) | JuiceController / ReplayController | `audioBuses.whistle`, `fx.sound` | TBD | тайминги |
| MUST · Музыкальные слои: меню/матч/напряжение/гол/финал по `u`/`states.*`; бесшовные переходы, ducking под свисток | JuiceController | `audioBuses.music`, `states.*`, `musicLayers` | TBD | лицензии/модерация |
| MUST · Атмосфера стадиона: петля трибун, усиление на опасных моментах/голах; дождь/ветер/снег по `weather.json`; лимит источников на мобилках | JuiceController / PolygonScene | `audioBuses.ambience`, `ambiencePresets` | TBD | перф/петли |
| MUST · Заглушки: если `rbxassetid` пуст/не загрузился — тихий fallback без спама ошибок | JuiceController | `audio_map.json`, `fx_map.json` | нет | пустые звуки |
| SHOULD · Голос комментатора (`CommentaryController`): короткие фразы на гол/сейв/офсайд/пенальти, очередь/приоритеты, не перебивает свисток; на мобилках MVP отключён | CommentaryController | `audioBuses.commentary`, `commentaryLines` | TBD | модерация/перф |
| SHOULD · Реакции толпы на события и «Момент матча»/повтор — приглушение мира + акцент; RU/EN титры комментатора (голос — TBD) | JuiceController / ReplayController | `audioBuses.ambience/music`, `commentaryLines` | TBD | синхрон H10.2 |
| LATER · Кастомная музыка/голос/звуки, динамический микс по позиции/камере, 3D-звук, шаринг клипов | client/** | TBD | — | пост-MVP/модерация |

## Правила звука
- Все ID/шины/громкости — из `design_system.audioBuses`, `config/audio_map.json`, `config/fx_map.json`; никаких хардкод-литералов в `presentation/**`; правки `config/audio_map.json` — отдельным тикетом (вне ядра).
- MVP: только стоковые `rbxassetid` + типовые заглушки; аудио не грузится из внешних URL; кастом — отдельный тикет после Gate 2; H10.5 не блокируется отсутствием ID.
- Звук — визуально-презентационный слой: не влияет на `core/**`, физику и детерминизм; события — из серверного состояния/`MatchEvent`.
- Ducking при меню/кино/настройках; громкость/отключение — в настройках (H10.3), с H14 P1 — сохраняются в профиле (сессия до P1).
- Мобильная оптимизация: ≤4 одновременных источника/петли, без тяжёлого стриминга; проверить p95 (H10.6).
- Звук не «спойлерит» исход: частоты/тайминги — по событиям, не предсказание.

## Зависимости и токены
- H10 (базовые музыка/свист/студ-хруст) расширяется; H10-T3 (`volume.*`, `surfaceSfx`, `musicLayers`, `ambiencePresets`, `commentaryLines`); H10.1 (погода), H10.3 (UI/настройки/RU-EN), H10.2 (приглушение в повторах), H10.6 (лимит звуков).

## Порядок тикетов
1. MUST: H10.5a аудит стоковых ID → шины/громкости + UI-звуки + свистки + fallback-заглушки (тикет на `audio_map.json`/`fx_map.json`).
2. MUST: звуки покрытий/погоды + музыкальные слои + атмосфера трибун (петли, лимит мобилок).
3. SHOULD: комментатор (очередь/приоритеты, титры RU/EN) + реакции толпы + приглушение в повторах.
4. LATER: кастом/3D-звук/шаринг.

## Открытые вопросы (TBD)
- Наличие/состав стоковых `rbxassetid` (H10.5a, Studio smoke); голос комментатора vs титры.
- Значения `volume.*`/`surfaceSfx`/`musicLayers`/`ambiencePresets`/`commentaryLines` (Architect); числа H4b, D1/D7 — не блокируют.
