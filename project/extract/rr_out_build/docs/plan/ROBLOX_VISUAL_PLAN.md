# H10 — ROBLOX_VISUAL_PLAN (Roblox-версия; план; НЕ код)
Контекст: визуал = слой 4 (`presentation/**`, `client/**`, `roblox/**`), НЕ `core/**`; **Sim/ПК ВНЕ**. Числа физики только из `config/*.json`, презентационные — из `assets/design_system.json` (токены H10-T1/T2/T3 разблокированы сейчас). **MVP** — сессионно; **MVP+1 (H14 P1)** — DataStore слоя 3 после ратификации §11a. H4b-числа — вход H10.6; без них — консервативные бюджеты + Low-дефолт на мобилках. Без внешних моделей/текстур/видео; Roblox-нативный R15/Humanoid/встроенные движения разрешены; звук — стоковые `rbxassetid` + заглушки.

## Must / Should / Later (слой 4; токены design_system; H4 TBD; риск)
| Пункт | Файл | Токен | H4 | Риск |
|---|---|---|---|---|
| MUST · Ранее включено (сохранить): Beam-связи передач; заряд-мутация + пасть; кокон Лунного часа (луны + тень); дуга стандарта; призрак гола (`ReplayController`); табло-колба; глаза GK | PolygonScene / ReplayController / MatchHUD | `hudTokens.chargeBar`, `scoreboard`, `setPiecePanel`, `palette.overcharge` | TBD | регрессия существующего |
| MUST · Мяч: двухцветный мяч (0 строк логики); вакуум-призрак (пунктир без Магнуса + сплошная реальная); helix-trail | PolygonScene | `presentation.fx.trail`, `palette.team.0/1`; `twoToneBall` (H10-T3) | TBD | визуальный шум, перф |
| MUST · Моменты: post-hit freeze 80 мс + металлическая вспышка + микро-кик камеры; offside-линия; сейв по `gk_save.kind` (catch — впитывание, parry — волна); timed-finishing кольцо + timeScale 0.5 на 60 мс | JuiceController / LookAheadRig / MatchHUD | `fx.hitstop`, `fx.slowMo`, `fx.trauma`, `fx.fovKick`; 80/60 мс/0.5 — TBD | TBD (kind из ядра) | тайминги хардкодом |
| MUST · HUD: лестница риска на дуге (0.85/0.90); призрак-адресат паса (arcade/rookie only, в pro скрыт); подсказка чтения замаха (rookie only); «организм HUD» (дыхание при stamina < 0.2) | MatchHUD | `hudTokens.passTargetMarker.hiddenWhenPro`, `staminaRing.lowThreshold`, `chargeBar`; notches из конфига | TBD | протечка pro-подсказок |
| MUST · Поле/камера/звук: цепочка передач (3+ паса → линия 1.5 с); камера штрафного «взгляд GK» 0.3 с; студ-хруст по `surface_id` | PolygonScene / LookAheadRig / JuiceController | `audioBuses.sfx`, `fx.fovKick`; тайминги TBD | TBD | звук → модерация |
| MUST · Воронка: экран-флекс первого гола; тизер мутанта (сессионно, без DataStore); **повтор гола** и «сразу матч» — см. H10.2/H10.3; первый матч ≤3 мин с лёгкими ботами, 3 цели сессии (O), визуальное эхо ввода (P) | MatchHUD / PolygonScene / ReplayController | `hudTokens.eventBanner`, `palette.accent` | TBD | объём UI, перф |
| MUST · Запуск/находимость: иконка, тумбнейл-режим (in-engine скриншот матча), описание/теги, трейлер in-engine — до релиза | MatchHUD / LookAheadRig | `palette.*`, `typography` | TBD | слабый трафик |
| SHOULD · Мяч-фидбек: контактная звезда + вектор силы; отскок-«пип» по реституции; streamlines (>25 м/с — порог только через `fx.trail.speedThresholdMps`) | PolygonScene / JuiceController | `fx.squash`, `fx.trail.speedThresholdMps` | TBD (реституция из config) | шум, перф |
| SHOULD · Моменты-косметика: tension-виньетка; комбо-серия (3 гола подряд); доп. стадионы/погода/ролики/Кинотеатр — H10.1/H10.2 | MatchHUD / JuiceController | `states.danger`, `palette.accentStrong`; порог 3 — TBD | TBD | перегруз |
| SHOULD · Звук: расширенные шины/музыка/трибуны/комментатор (H10.5); стоковые ID проверить до кода (H10.5a) | JuiceController | `audioBuses.*`, `fx.sound` | TBD | ассеты Roblox |
| LATER · Зритель/фото-режим/шаринг/кастомная музыка/скины (P6 Robux-косметика — H14) | client/** | TBD | — | пост-MVP/модерация |

## Персонажи (P1–P10; расширение — H10.4)
| Пункт | Файл / слой 4 | Токен | H4 | Риск |
|---|---|---|---|---|
| P1 форма по ролям (`rolePalette.{gk,def,mid,fwd}`), локальный игрок выделен — MUST | PolygonScene | `palette.team.0/1` + `rolePalette.*` (H10-T3) | нет | читаемость ролей |
| P2 номер + имя на спине (имя фильтрованное) — SHOULD | PolygonScene / MatchHUD | `typography.fontFamily` | нет | фильтр имён |
| P3 след бутс по `surface_id` (пыль/брызги/царапины) — SHOULD | PolygonScene / JuiceController | `fx.trail` | TBD | перф |
| P4 поза `animState` читается силуэтом: Roblox R15/Humanoid или примитивный риг + процедурные позы (наклон/масштаб/конечности, без внешних скелетных ассетов) — MUST | PolygonScene / BodyLean | `animationTokens.*` + `characterTokens` (H10-T3) | нет | читаемость/перф |
| P5 индикатор shielding (дуга-щит) + маркер hasBall в мире — MUST | PolygonScene | `hudTokens.passTargetMarker`, `animationTokens.shield` | нет | перегруз мира |
| P6 усталость на силуэте (stamina < 0.2 — покачивание + десатурация) — MUST | PolygonScene | `hudTokens.staminaRing.lowThreshold`, `states.low` | TBD | порог из конфига |
| P7 GK-режим: глаза на шлеме/маске (две светящиеся точки к мячу) + перчатки — MUST | PolygonScene | `palette.warning`, `rolePalette.gk` | нет | дубль с «глаза GK» |
| P8 телепорт-след 0.2 с (при `teleportSeq`; snap, не лерп) — MUST | PolygonScene | `fx.trail`; 0.2 с — TBD | TBD | Zero-Teleport |
| P9 тизер мутанта на персонаже (сессионно, без DataStore) — SHOULD | PolygonScene | `palette.overcharge` | нет | перф, читаемость |
| P10 контраст team.0/team.1 + GK + локального игрока на 12 поверхностях — MUST | PolygonScene / MatchHUD | `palette.team.0/1`, `surface`, `border` | нет | контраст/доступность |

## Контент-фабрика (№13–15) — после H13/H4; планировать сейчас, код после smoke
| Пункт | Файл | Токен | H4 | Риск |
|---|---|---|---|---|
| Авто-режиссёр «Момент матча» (MatchEvent + реплей H13) | ReplayController / MatchHUD | `hudTokens.eventBanner` | TBD | выбор моментов |
| Карточка удара после матча | MatchHUD | `scoreboard`, `typography` | TBD | объём UI |
| «Повтори» после гола (MUST — H10.2) | ReplayController / MatchHUD | `eventBanner`, `fx.slowMo` | TBD | задержка потока |

## Порядок тикетов Wave 2 (Roblox-ветка)
1. H4c (unit D9/D13) ∥ H4b-script; H10-T1/T2/T3 (токены); H10.5a (стоковые звуки); ратификация §11a; H5 → H6 → H7(A1).
2. MUST-каркас по H10.0: H10.6 (Low-дефолт/бюджеты/авто-деградация) → H10.1 (стадион/свет/толпа) → H10.3 (сразу матч/join-in-progress/тач-UI/RU-EN) → H10.4 (риг/позы) → H10.2 (камера/повтор гола) → H10.5 (звуки).
3. Ядро A (вакуум-призрак + двухцветный мяч + helix-trail) + HUD-контракт vB (`shared/hud.ts`, `contracts.ts` v1 не трогать) → trail-токен → 3 теста `PolygonScene.project()` → grep-чек литералов → баннер mismatch.
4. SHOULD: H10.1 (стадионы/погода), H10.2 (ролики/Кинотеатр), H10.3 (мета-экраны/тренировка), H10.4 (реакции), H10.5 (комментатор), контент-фабрика №13–15 (после H13/H4).
5. H14 P1 (MVP+1) после H10-кода/H4b → P2–P6; H11 (квантизация/prediction-lite) до ранкеда; H12 (master→main).
6. Релиз-гейт: Studio smoke ПК+мобилки (портрет/ландшафт), `[Metrics]` p95, контраст P10, 10+ playtest-сессий, RU/EN, иконка/тумбнейл/трейлер.

## ОТКЛОНЕНО / границы
ОТКЛОНЕНО: граффити-штамп, кастомные скелетные ассеты/анимации, кастомные скины/UGC, лица/эмоции, внешние видео/модели/текстуры, лутбоксы/трейд/подарки в первой версии.
Звук — единственный слой с ассетами (стоковые `rbxassetid` + заглушки; кастом — тикет после Gate 2); ядро (`core/**`, `stats/**`, `shared/contracts.ts`) не трогается — любые требования правки ядра = СТОП.

## Открытые вопросы (TBD)
- Числа H4b (p95/память/снапы/full/HOL); ратификация §11a; значения токенов H10-T1/T2/T3; наличие стоковых `rbxassetid`; сроки H4b/H4c.
