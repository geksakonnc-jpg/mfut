---
doc_id: "00_CONCEPTS/sim"
domain: "rules"
target_product: "both"
summary: "Хаб понятия Симулятор (FULL_SIM_MANAGER): все упоминания в базе + проекция на наш продукт."
depends_on: []
last_updated: "2026-12-22"
---

# Понятие: Симулятор (FULL_SIM_MANAGER)

> **Суть документа (TL;DR):** Хардкорный «Футбольный симулятор + Менеджер»: глубокая симуляция, тактика, экономика, лиги. Это хаб-страница для ИИ-агента: **§2 — все упоминания** понятия в базе (ссылки-указатели), **§3 — где понятие работает в нашем продукте**. Читать точечно, не перечитывая базу.

## 1. Канон и определение

Хардкорный «Футбольный симулятор + Менеджер»: глубокая симуляция, тактика, экономика, лиги. Источник определения: [2.1_match_simulation.md](../game_mechanics/2.1_match_simulation.md).

## 2. Все упоминания в базе (75 вхождений, 41 файлов)

**00_ARCHITECT_GUIDE.md** (6):
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 2. Карта «Где что смотреть» (рубрикатор перед планом)](../00_ARCHITECT_GUIDE.md#2-карта-где-что-смотреть-рубрикатор-перед-планом) — 1 упом.
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 3. Матрица разделения на2 продукта (единая база → два продукта)](../00_ARCHITECT_GUIDE.md#3-матрица-разделения-на2-продукта-единая-база-два-продукта) — 1 упом.
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 6. Полный реестр файлов базы (авто-генерация; обновлять при добавлении файлов — чек-лист конституции §6)](../00_ARCHITECT_GUIDE.md#6-полный-реестр-файлов-базы-авто-генерация-обновлять-при-добавлении-файлов-чек-лист-конституции-6) — 4 упом.

**00_GLOSSARY_AND_CONCEPT_MAP.md** (6):
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок0. Профили продукта (канон)](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок0-профили-продукта-канон) — 1 упом.
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок F. Геймдев, конкуренты и антипаттерны](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-f-геймдев-конкуренты-и-антипаттерны) — 2 упом.
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок G. Аркада Roblox и Мутанты/Мемы](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-g-аркада-roblox-и-мутантымемы) — 1 упом.
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок H. Культура, медиа и трансляции](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-h-культура-медиа-и-трансляции) — 2 упом.

**00_KB_STANDARDS_AND_RULES.md** (2):
- [00 — КОНСТИТУЦИЯ БАЗЫ ЗНАНИЙ: стандарты и правила (KB Standards & Rules) › 1. Контекст проекта (для чего существует база)](../00_KB_STANDARDS_AND_RULES.md#1-контекст-проекта-для-чего-существует-база) — 1 упом.
- [00 — КОНСТИТУЦИЯ БАЗЫ ЗНАНИЙ: стандарты и правила (KB Standards & Rules) › 5. Каноническая терминология, антигаллюцинации и Глоссарий › 5.1 Единый словарь](../00_KB_STANDARDS_AND_RULES.md#51-единый-словарь) — 1 упом.

**README.md** (2):
- [Слои знаний (layers) — вложенные документы расширения › Индекс документов › `broadcast_our_match/` (съёмки нашего матча — **[Сценарий]**)](../README.md#broadcastourmatch-съёмки-нашего-матча-сценарий) — 1 упом.
- [Слои знаний (layers) — вложенные документы расширения › Связи между слоями (главное)](../README.md#связи-между-слоями-главное) — 1 упом.

**broadcast_our_match/25_broadcast_camera_rules.md** (2):
- [(шапка файла)](../broadcast_our_match/25_broadcast_camera_rules.md) — 1 упом.
- [Слой 25 — Правила трансляций: раскладка камер и работа режиссёра/операторов › Куда смотреть дальше (Связанные разделы)](../broadcast_our_match/25_broadcast_camera_rules.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**broadcast_our_match/26_cameras_in_football_simulators.md** (8):
- [Слой 26 — Камеры в футбольных симуляторах: как игра «смотрит» на матч](../broadcast_our_match/26_cameras_in_football_simulators.md#слой-26-камеры-в-футбольных-симуляторах-как-игра-смотрит-на-матч) — 1 упом.
- [Слой 26 — Камеры в футбольных симуляторах: как игра «смотрит» на матч › Главный тезис](../broadcast_our_match/26_cameras_in_football_simulators.md#главный-тезис) — 2 упом.
- [Слой 26 — Камеры в футбольных симуляторах: как игра «смотрит» на матч › 3. Football Manager и прочие (кратко)](../broadcast_our_match/26_cameras_in_football_simulators.md#3-football-manager-и-прочие-кратко) — 1 упом.
- [Слой 26 — Камеры в футбольных симуляторах: как игра «смотрит» на матч › 4. Сравнительная таблица: реальная трансляция vs симулятор **[А]**](../broadcast_our_match/26_cameras_in_football_simulators.md#4-сравнительная-таблица-реальная-трансляция-vs-симулятор-а) — 4 упом.

**football_culture/alt_formats_culture/G1_street_football_culture.md** (1):
- [Модуль Г.1 — Дух и эстетика уличного футбола › 4. Масштабирование](../football_culture/alt_formats_culture/G1_street_football_culture.md#4-масштабирование) — 1 упом.

**football_culture/alt_formats_culture/G2_futsal_culture.md** (2):
- [Модуль Г.2 — Культура футзала (бразильская и испанская школы) › 2. Две школы и их эстетика](../football_culture/alt_formats_culture/G2_futsal_culture.md#2-две-школы-и-их-эстетика) — 1 упом.
- [Модуль Г.2 — Культура футзала (бразильская и испанская школы) › 4. Масштабирование](../football_culture/alt_formats_culture/G2_futsal_culture.md#4-масштабирование) — 1 упом.

**football_culture/alt_formats_culture/G3_beach_winter_culture.md** (1):
- [Модуль Г.3 — Культура пляжного и зимнего футбола › 3. Масштабирование](../football_culture/alt_formats_culture/G3_beach_winter_culture.md#3-масштабирование) — 1 упом.

**football_culture/business/V1_club_business_archetypes.md** (2):
- [Модуль В.1 — Архетипы клубного бизнеса (выживание и модели) › 1. Пять архетипов (жизненные циклы) › 1.5 Любительский / полупро / медийный клуб](../football_culture/business/V1_club_business_archetypes.md#15-любительский-полупро-медийный-клуб) — 1 упом.
- [Модуль В.1 — Архетипы клубного бизнеса (выживание и модели) › 3. Масштабирование](../football_culture/business/V1_club_business_archetypes.md#3-масштабирование) — 1 упом.

**football_culture/business/V2_media_hype_info_wars.md** (1):
- [Модуль В.2 — Медиа, хайп и информационные войны › 4. Симуляторный смысл](../football_culture/business/V2_media_hype_info_wars.md#4-симуляторный-смысл) — 1 упом.

**football_culture/dark_side/A1_match_fixing_betting.md** (3):
- [Модуль А.1 — Договорные матчи и нелегальный беттинг (Match-Fixing & Betting Syndicates)](../football_culture/dark_side/A1_match_fixing_betting.md#модуль-а1-договорные-матчи-и-нелегальный-беттинг-match-fixing-betting-syndicates) — 1 упом.
- [Модуль А.1 — Договорные матчи и нелегальный беттинг (Match-Fixing & Betting Syndicates) › 4. Симуляторный/игровой смысл (для архитектора)](../football_culture/dark_side/A1_match_fixing_betting.md#4-симуляторныйигровой-смысл-для-архитектора) — 2 упом.

**football_culture/dark_side/A2_corruption_federation_referees.md** (1):
- [Модуль А.2 — Коррупция в федерациях и судействе › 4. Симуляторный смысл](../football_culture/dark_side/A2_corruption_federation_referees.md#4-симуляторный-смысл) — 1 упом.

**football_culture/dark_side/A3_shadow_transfers_agents.md** (1):
- [Модуль А.3 — Теневые трансферные схемы и агентские войны › 4. Симуляторный смысл](../football_culture/dark_side/A3_shadow_transfers_agents.md#4-симуляторный-смысл) — 1 упом.

**football_culture/dark_side/A4_doping_pharmacology.md** (2):
- [Модуль А.4 — Допинг, фармакология и серая медицина › 3. Цена форсированного восстановления](../football_culture/dark_side/A4_doping_pharmacology.md#3-цена-форсированного-восстановления) — 1 упом.
- [Модуль А.4 — Допинг, фармакология и серая медицина › 4. Симуляторный смысл](../football_culture/dark_side/A4_doping_pharmacology.md#4-симуляторный-смысл) — 1 упом.

**football_culture/dark_side/A5_ultras_tribunes_politics.md** (1):
- [Модуль А.5 — Околофутбол, ультрас и политика трибун › 4. Симуляторный смысл](../football_culture/dark_side/A5_ultras_tribunes_politics.md#4-симуляторный-смысл) — 1 упом.

**football_culture/locker_room/B1_unwritten_rules_code.md** (1):
- [Модуль Б.1 — Кодекс поля: неписаные правила (Unwritten Rules) › 4. Симуляторный смысл](../football_culture/locker_room/B1_unwritten_rules_code.md#4-симуляторный-смысл) — 1 упом.

**football_culture/locker_room/B2_locker_room_anatomy.md** (1):
- [Модуль Б.2 — Анатомия раздевалки (Lockеr Room Anatomy) › 4. Масштабирование](../football_culture/locker_room/B2_locker_room_anatomy.md#4-масштабирование) — 1 упом.

**football_culture/locker_room/B3_player_coach_psychology.md** (1):
- [Модуль Б.3 — Психология игроков и тренеров › 4. Симуляторный смысл](../football_culture/locker_room/B3_player_coach_psychology.md#4-симуляторный-смысл) — 1 упом.

**football_math_analysis/06_game_theory.md** (2):
- [Раздел6 — Теория игр: пенальти, равновесие Нэша, аутдрафтинг › (3) Числевой пример (стенд)](../football_math_analysis/06_game_theory.md#3-числевой-пример-стенд) — 1 упом.
- [Раздел6 — Теория игр: пенальти, равновесие Нэша, аутдрафтинг › (4) Практическое применение](../football_math_analysis/06_game_theory.md#4-практическое-применение) — 1 упом.

**game_analytics/M3_popular_mechanics.md** (1):
- [M3 — Справка: популярные игровые механики (аналитика трендов) › Куда смотреть дальше (Связанные разделы)](../game_analytics/M3_popular_mechanics.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**game_mechanics/2.12_match_time_compression.md** (1):
- [12 — Время матча: реальность vs игра (сжатие времени) › 5. Матрица «что если»: физика × время (главный ответ на запрос)](../game_mechanics/2.12_match_time_compression.md#5-матрица-что-если-физика-время-главный-ответ-на-запрос) — 1 упом.

**game_mechanics/2.13_fluid_formations_inmatch_dynamics.md** (1):
- [13 — Динамическое взаимодействие игроков и гибкие схемы (In-Match Dynamics) › 5. Масштабирование](../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#5-масштабирование) — 1 упом.

**game_mechanics/2.14_chemistry_partnerships_soft_integration.md** (1):
- [14 — Сыгранность, футбольные связки и мягкое внедрение (Chemistry & Links) › 6. Масштабирование](../game_mechanics/2.14_chemistry_partnerships_soft_integration.md#6-масштабирование) — 1 упом.

**game_mechanics/2.17_procedural_regens_events_liveops.md** (1):
- [17 — Процедурная генерация мира и LiveOps-циклы › 3. Циклы удержания (LiveOps)](../game_mechanics/2.17_procedural_regens_events_liveops.md#3-циклы-удержания-liveops) — 1 упом.

**game_mechanics/2.1_match_simulation.md** (3):
- [Блок2.1 — Игровой процесс и симуляция матча (Match Simulation) › 4. Масштабирование: Полный симулятор vs Аркада Roblox](../game_mechanics/2.1_match_simulation.md#4-масштабирование-полный-симулятор-vs-аркада-roblox) — 2 упом.
- [Блок2.1 — Игровой процесс и симуляция матча (Match Simulation) › 5. Точки стыковки с Мутантами/Мемами + ссылки](../game_mechanics/2.1_match_simulation.md#5-точки-стыковки-с-мутантамимемами-ссылки) — 1 упом.

**game_mechanics/2.2_formats_integrator.md** (2):
- [Блок2.2 — Сводный интегратор всех видов футбола (единая матрица для движка) › 3. Мультиформатность в одном движке](../game_mechanics/2.2_formats_integrator.md#3-мультиформатность-в-одном-движке) — 1 упом.
- [Блок2.2 — Сводный интегратор всех видов футбола (единая матрица для движка) › 4. Масштабирование](../game_mechanics/2.2_formats_integrator.md#4-масштабирование) — 1 упом.

**game_mechanics/2.3_players_attributes_roles.md** (1):
- [Блок2.3 — Футболисты: атрибуты, роли, физиология и прогресс › 4. Масштабирование](../game_mechanics/2.3_players_attributes_roles.md#4-масштабирование) — 1 упом.

**game_mechanics/2.4_tactics_schemes_staff.md** (1):
- [Блок2.4 — Тактика, схемы и тренерский штаб › 4. Масштабирование](../game_mechanics/2.4_tactics_schemes_staff.md#4-масштабирование) — 1 упом.

**game_mechanics/2.5_club_management_economy_atmosphere.md** (1):
- [Блок2.5 — Клубный менеджмент, экономика и атмосфера › 4. Масштабирование](../game_mechanics/2.5_club_management_economy_atmosphere.md#4-масштабирование) — 1 упом.

**game_mechanics/2.6_world_structure_leagues.md** (1):
- [Блок2.6 — Структура футбольного мира: лиги, конференции и регламенты › 4. Масштабирование](../game_mechanics/2.6_world_structure_leagues.md#4-масштабирование) — 1 упом.

**game_mechanics/2.7_game_modes.md** (2):
- [Блок2.7 — Пользовательские игровые режимы (Game Modes) › 1. Суть](../game_mechanics/2.7_game_modes.md#1-суть) — 1 упом.
- [Блок2.7 — Пользовательские игровые режимы (Game Modes) › 4. Масштабирование](../game_mechanics/2.7_game_modes.md#4-масштабирование) — 1 упом.

**gamedev_industry_and_competitors/4.11_roblox_tps_street.md** (1):
- [4.11 — Roblox: TPS: Street Soccer (Tactical Pitch Soccer) › 3. Что взять](../gamedev_industry_and_competitors/4.11_roblox_tps_street.md#3-что-взять) — 1 упом.

**gamedev_industry_and_competitors/4.12_roblox_simulators.md** (2):
- [(шапка файла)](../gamedev_industry_and_competitors/4.12_roblox_simulators.md) — 1 упом.
- [4.12 — Roblox: Goal Kick Simulator / Super Striker League: прогресс-циклы](../gamedev_industry_and_competitors/4.12_roblox_simulators.md#412-roblox-goal-kick-simulator-super-striker-league-прогресс-циклы) — 1 упом.

**gamedev_industry_and_competitors/4.14_roblox_architecture.md** (1):
- [(шапка файла)](../gamedev_industry_and_competitors/4.14_roblox_architecture.md) — 1 упом.

**gamedev_industry_and_competitors/4.1_aaa_ea_sports_fc.md** (2):
- [(шапка файла)](../gamedev_industry_and_competitors/4.1_aaa_ea_sports_fc.md) — 1 упом.
- [4.1 — EA Sports FC (ex-FIFA): AAA-эталон массового симулятора](../gamedev_industry_and_competitors/4.1_aaa_ea_sports_fc.md#41-ea-sports-fc-ex-fifa-aaa-эталон-массового-симулятора) — 1 упом.

**gamedev_industry_and_competitors/4.2_aaa_efootball.md** (2):
- [4.2 — eFootball (ex-PES): физика мяча, Player ID и провал F2P-запуска › 3. Провал запуска eFootball2022 (кейс-изучение)](../gamedev_industry_and_competitors/4.2_aaa_efootball.md#3-провал-запуска-efootball2022-кейс-изучение) — 1 упом.
- [4.2 — eFootball (ex-PES): физика мяча, Player ID и провал F2P-запуска › 4. Что взять в наш проект](../gamedev_industry_and_competitors/4.2_aaa_efootball.md#4-что-взять-в-наш-проект) — 1 упом.

**gamedev_industry_and_competitors/4.3_aaa_football_manager.md** (1):
- [(шапка файла)](../gamedev_industry_and_competitors/4.3_aaa_football_manager.md) — 1 упом.

**gamedev_industry_and_competitors/4.5_indie_physics_soccer.md** (1):
- [4.5 — Pro Soccer Online / Supraball / Rocket League: эталоны честной физики › 3. Что взять в наш проект](../gamedev_industry_and_competitors/4.5_indie_physics_soccer.md#3-что-взять-в-наш-проект) — 1 упом.

**gamedev_industry_and_competitors/4.6_indie_arcade_classics.md** (1):
- [4.6 — Sociable Soccer / Kopanito / FIFA Street / Volta: аркадная «сочность» › 3. Применение к нашим продуктам](../gamedev_industry_and_competitors/4.6_indie_arcade_classics.md#3-применение-к-нашим-продуктам) — 1 упом.

**specs/architecture/engine_architecture.md** (2):
- [Спецификация архитектуры симулятора (engine_architecture)](../specs/architecture/engine_architecture.md#спецификация-архитектуры-симулятора-enginearchitecture) — 1 упом.
- [Спецификация архитектуры симулятора (engine_architecture) › 1. Архитектурное решение (и почему не ECS)](../specs/architecture/engine_architecture.md#1-архитектурное-решение-и-почему-не-ecs) — 1 упом.

## 3. В нашем контексте (продукт)

- Профиль продукта — [00 Контекст](../00_KB_STANDARDS_AND_RULES.md#1-контекст-проекта-для-чего-существует-база)
- Как считается матч — [2.1](../game_mechanics/2.1_match_simulation.md)
- Модель матча — спеки [S1–S4](../specs/simulation/S1_match_loop.md)
- План приложения (слои, M01–M11, волны) — [app plan](../../../extract/rr/docs/plan/mutangol_app_plan.md)

## 4. Смежные понятия

[Аркада (ARCADE_ROBLOX)](arcade.md), [Двухконтурность (full-tick / quick-sim)](two_loop.md), [Фазы матча и матрица P](phases.md)

## 5. История изменений

- **2026-12-22** — хаб создан генератором `links_audit/kb_concepts.py` (автосбор упоминаний + курация).

- **Входные зависимости (на чём базируется этот модуль):** [2.1_match_simulation.md](../game_mechanics/2.1_match_simulation.md).
- **Исходящие связи (где этот модуль используется):** см. §2 — все документы с упоминаниями.
