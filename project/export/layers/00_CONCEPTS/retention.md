---
doc_id: "00_CONCEPTS/retention"
domain: "rules"
target_product: "both"
summary: "Хаб понятия Удержание (D1/D7/D30): все упоминания в базе + проекция на наш продукт."
depends_on: []
last_updated: "2026-12-22"
---

# Понятие: Удержание (D1/D7/D30)

> **Суть документа (TL;DR):** Доля вернувшихся игроков: D1/median≈22% — целевые пороги наших воронок. Это хаб-страница для ИИ-агента: **§2 — все упоминания** понятия в базе (ссылки-указатели), **§3 — где понятие работает в нашем продукте**. Читать точечно, не перечитывая базу.

## 1. Канон и определение

Доля вернувшихся игроков: D1/median≈22% — целевые пороги наших воронок. Источник определения: [M2_engagement_funnels.md](../game_analytics/M2_engagement_funnels.md).

## 2. Все упоминания в базе (37 вхождений, 21 файлов)

**00_ARCHITECT_GUIDE.md** (3):
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 3. Матрица разделения на2 продукта (единая база → два продукта)](../00_ARCHITECT_GUIDE.md#3-матрица-разделения-на2-продукта-единая-база-два-продукта) — 1 упом.
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 6. Полный реестр файлов базы (авто-генерация; обновлять при добавлении файлов — чек-лист конституции §6)](../00_ARCHITECT_GUIDE.md#6-полный-реестр-файлов-базы-авто-генерация-обновлять-при-добавлении-файлов-чек-лист-конституции-6) — 2 упом.

**00_ASSUMPTIONS_REGISTER.md** (1):
- [00 — Реестр допущений, проверок и статусов утверждений › Куда смотреть дальше (Связанные разделы)](../00_ASSUMPTIONS_REGISTER.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**00_GLOSSARY_AND_CONCEPT_MAP.md** (2):
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок F. Геймдев, конкуренты и антипаттерны](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-f-геймдев-конкуренты-и-антипаттерны) — 2 упом.

**00_KB_CHANGELOG.md** (1):
- [00 — ЖУРНАЛ ПРАВОК БАЗЫ ЗНАНИЙ (KB Changelog) › 2. Журнал](../00_KB_CHANGELOG.md#2-журнал) — 1 упом.

**game_analytics/M2_engagement_funnels.md** (4):
- [M2 — Воронки вовлечения и монетизации: бенчмарки и правила › 1. Источники (снимок2026-12-19)](../game_analytics/M2_engagement_funnels.md#1-источники-снимок2026-12-19) — 1 упом.
- [M2 — Воронки вовлечения и монетизации: бенчмарки и правила › 2. Удержание: цифры (2025 данные, classic retention)](../game_analytics/M2_engagement_funnels.md#2-удержание-цифры-2025-данные-classic-retention) — 1 упом.
- [M2 — Воронки вовлечения и монетизации: бенчмарки и правила › 5. Правила проектирования воронок (чек-лист)](../game_analytics/M2_engagement_funnels.md#5-правила-проектирования-воронок-чек-лист) — 2 упом.

**game_analytics/M3_popular_mechanics.md** (1):
- [M3 — Справка: популярные игровые механики (аналитика трендов) › 3. Тренды механик 2025-26](../game_analytics/M3_popular_mechanics.md#3-тренды-механик-2025-26) — 1 упом.

**game_analytics/M4_player_behavior_patterns.md** (2):
- [(шапка файла)](../game_analytics/M4_player_behavior_patterns.md) — 1 упом.
- [M4 — Аналитика паттернов поведения игроков › 4. Измеримые паттерны (из данных)](../game_analytics/M4_player_behavior_patterns.md#4-измеримые-паттерны-из-данных) — 1 упом.

**game_mechanics/2.17_procedural_regens_events_liveops.md** (2):
- [17 — Процедурная генерация мира и LiveOps-циклы › 3. Циклы удержания (LiveOps)](../game_mechanics/2.17_procedural_regens_events_liveops.md#3-циклы-удержания-liveops) — 1 упом.
- [17 — Процедурная генерация мира и LiveOps-циклы › Куда смотреть дальше (Связанные разделы)](../game_mechanics/2.17_procedural_regens_events_liveops.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**game_mechanics/2.18_training_drills_methods.md** (3):
- [Слой 18 — Тренировочные упражнения: rondo, SSG, прессинг-триггеры › 1. Rondo: каталог форматов (по источникам)](../game_mechanics/2.18_training_drills_methods.md#1-rondo-каталог-форматов-по-источникам) — 1 упом.
- [Слой 18 — Тренировочные упражнения: rondo, SSG, прессинг-триггеры › 2. Прессинг-триггеры (обучение чтению)](../game_mechanics/2.18_training_drills_methods.md#2-прессинг-триггеры-обучение-чтению) — 1 упом.
- [Слой 18 — Тренировочные упражнения: rondo, SSG, прессинг-триггеры › 3. Прочие блоки методики](../game_mechanics/2.18_training_drills_methods.md#3-прочие-блоки-методики) — 1 упом.

**game_mechanics/2.33_game_state_schools.md** (2):
- [1. Game State Model (ядро)](../game_mechanics/2.33_game_state_schools.md#1-game-state-model-ядро) — 1 упом.
- [1. Game State Model (ядро) › 2. Три школы-ведения-счёта (архетип → механика → факт)](../game_mechanics/2.33_game_state_schools.md#2-три-школы-ведения-счёта-архетип-механика-факт) — 1 упом.

**game_mechanics/2.7_game_modes.md** (2):
- [Блок2.7 — Пользовательские игровые режимы (Game Modes) › 2. Игровые сущности, параметры и состояния › 2.2 Общие системы режимов](../game_mechanics/2.7_game_modes.md#22-общие-системы-режимов) — 1 упом.
- [Блок2.7 — Пользовательские игровые режимы (Game Modes) › 6. Баланс прогрессии: кривые, потолки, сезоны [Этап1-обогащение]](../game_mechanics/2.7_game_modes.md#6-баланс-прогрессии-кривые-потолки-сезоны-этап1-обогащение) — 1 упом.

**game_mechanics/2.8_ux_ui_controls.md** (1):
- [2.8 — UX/UI и управление: два полюса (плотный менеджер vs чистая аркада) › 4. Управление: схемы ввода › 4.1 Клавиатура + мышь (PC/Roblox-десктоп)](../game_mechanics/2.8_ux_ui_controls.md#41-клавиатура-мышь-pcroblox-десктоп) — 1 упом.

**game_mechanics/coaches/2.25.18_dezerbi.md** (1):
- [Тренер: Роберто Де Дзерби (файл18 реестра2.25) › 3. Применение](../game_mechanics/coaches/2.25.18_dezerbi.md#3-применение) — 1 упом.

**gamedev_industry_and_competitors/4.12_roblox_simulators.md** (2):
- [4.12 — Roblox: Goal Kick Simulator / Super Striker League: прогресс-циклы](../gamedev_industry_and_competitors/4.12_roblox_simulators.md#412-roblox-goal-kick-simulator-super-striker-league-прогресс-циклы) — 1 упом.
- [4.12 — Roblox: Goal Kick Simulator / Super Striker League: прогресс-циклы › 1. Механики](../gamedev_industry_and_competitors/4.12_roblox_simulators.md#1-механики) — 1 упом.

**gamedev_industry_and_competitors/4.17_roblox_platform_rules.md** (1):
- [17 — Правила площадки Roblox (политики для разработчика) › Куда смотреть дальше (Связанные разделы)](../gamedev_industry_and_competitors/4.17_roblox_platform_rules.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**gamedev_industry_and_competitors/4.1_aaa_ea_sports_fc.md** (1):
- [4.1 — EA Sports FC (ex-FIFA): AAA-эталон массового симулятора › 2. Технологии (что копировать/избегать) › 2.3 Мета-гейм Ultimate Team (монетизация)](../gamedev_industry_and_competitors/4.1_aaa_ea_sports_fc.md#23-мета-гейм-ultimate-team-монетизация) — 1 упом.

**gamedev_industry_and_competitors/4.2_aaa_efootball.md** (1):
- [4.2 — eFootball (ex-PES): физика мяча, Player ID и провал F2P-запуска › 3. Провал запуска eFootball2022 (кейс-изучение)](../gamedev_industry_and_competitors/4.2_aaa_efootball.md#3-провал-запуска-efootball2022-кейс-изучение) — 1 упом.

**gamedev_industry_and_competitors/4.8_mobile_managers_narrative.md** (2):
- [(шапка файла)](../gamedev_industry_and_competitors/4.8_mobile_managers_narrative.md) — 1 упом.
- [4.8 — Мобильные менеджеры и нарратив: Top Eleven, OSM, Score! Hero › 1. Top Eleven & Online Soccer Manager (OSM)](../gamedev_industry_and_competitors/4.8_mobile_managers_narrative.md#1-top-eleven-online-soccer-manager-osm) — 1 упом.

**gamedev_industry_and_competitors/4.9_roblox_anime_blue_lock.md** (2):
- [(шапка файла)](../gamedev_industry_and_competitors/4.9_roblox_anime_blue_lock.md) — 1 упом.
- [4.9 — Roblox: Blue Lock Rivals / Project Egoist / Neo Egoist League › 2. Механики удержания](../gamedev_industry_and_competitors/4.9_roblox_anime_blue_lock.md#2-механики-удержания) — 1 упом.

**specs/content/season_storylines.md** (1):
- [Сезонные сюжеты и событийный генератор (season_storylines) › 6. Стыковки](../specs/content/season_storylines.md#6-стыковки) — 1 упом.

**specs/simulation/S4_agent_decision.md** (2):
- [S4 — Решения агентов: спецификация › 3. Действия и утилиты](../specs/simulation/S4_agent_decision.md#3-действия-и-утилиты) — 1 упом.
- [S4 — Решения агентов: спецификация › 6. Граничные случаи](../specs/simulation/S4_agent_decision.md#6-граничные-случаи) — 1 упом.

## 3. В нашем контексте (продукт)

- Бенчмарки и цели — [M2 §2/§4](../game_analytics/M2_engagement_funnels.md#4-целевые-пороги-нашего-менеджера-допущение)
- Цель D-06 в реестре — [реестр](../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо)
- Прогрессия/сохранения MVP (без DataStore) — [ROBLOX_META](../../../extract/rr/docs/plan/ROBLOX_META_PLAN.md)

## 4. Смежные понятия

[Воронки вовлечения](funnels.md), [LiveOps-циклы](liveops.md), [Монетизация](monetization.md)

## 5. История изменений

- **2026-12-22** — хаб создан генератором `links_audit/kb_concepts.py` (автосбор упоминаний + курация).

- **Входные зависимости (на чём базируется этот модуль):** [M2_engagement_funnels.md](../game_analytics/M2_engagement_funnels.md).
- **Исходящие связи (где этот модуль используется):** см. §2 — все документы с упоминаниями.
