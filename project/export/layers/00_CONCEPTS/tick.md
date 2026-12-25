---
doc_id: "00_CONCEPTS/tick"
domain: "rules"
target_product: "both"
summary: "Хаб понятия Тик и тикрейт: все упоминания в базе + проекция на наш продукт."
depends_on: []
last_updated: "2026-12-22"
---

# Понятие: Тик и тикрейт

> **Суть документа (TL;DR):** Фиксированный шаг симуляции: всё считается от состояния на начало тика. Это хаб-страница для ИИ-агента: **§2 — все упоминания** понятия в базе (ссылки-указатели), **§3 — где понятие работает в нашем продукте**. Читать точечно, не перечитывая базу.

## 1. Канон и определение

Фиксированный шаг симуляции: всё считается от состояния на начало тика. Источник определения: [S1_match_loop.md](../specs/simulation/S1_match_loop.md).

## 2. Все упоминания в базе (34 вхождений, 24 файлов)

**00_ARCHITECT_GUIDE.md** (1):
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 6. Полный реестр файлов базы (авто-генерация; обновлять при добавлении файлов — чек-лист конституции §6)](../00_ARCHITECT_GUIDE.md#6-полный-реестр-файлов-базы-авто-генерация-обновлять-при-добавлении-файлов-чек-лист-конституции-6) — 1 упом.

**00_GLOSSARY_AND_CONCEPT_MAP.md** (2):
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок A. Игровые форматы и правила](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-a-игровые-форматы-и-правила) — 1 упом.
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок B. Физика, мяч и движок матча](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-b-физика-мяч-и-движок-матча) — 1 упом.

**00_KB_STANDARDS_AND_RULES.md** (1):
- [00 — КОНСТИТУЦИЯ БАЗЫ ЗНАНИЙ: стандарты и правила (KB Standards & Rules) › 1. Контекст проекта (для чего существует база)](../00_KB_STANDARDS_AND_RULES.md#1-контекст-проекта-для-чего-существует-база) — 1 упом.

**football_math_analysis/00_control_stand.md** (1):
- [00 — Единый числововой стенд: А (прессинг/владение) vs Б (низкий блок/контратаки) › Куда смотреть дальше (Связанные разделы)](../football_math_analysis/00_control_stand.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**football_math_analysis/01_probability_and_statistics.md** (1):
- [Раздел1 — Теория вероятностей и статистика › Куда смотреть дальше (Связанные разделы)](../football_math_analysis/01_probability_and_statistics.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**football_math_analysis/02_graph_theory.md** (1):
- [Раздел2 — Теория графов и сетевой анализ › Куда смотреть дальше (Связанные разделы)](../football_math_analysis/02_graph_theory.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**football_math_analysis/03_euclidean_geometry.md** (1):
- [Раздел3 — Классическая (евклидова) геометрия › Куда смотреть дальше (Связанные разделы)](../football_math_analysis/03_euclidean_geometry.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**football_math_analysis/05_mathematical_analysis.md** (1):
- [Раздел5 — Математический анализ: xG-поверхность, оптимизация, временные ряды › Куда смотреть дальше (Связанные разделы)](../football_math_analysis/05_mathematical_analysis.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**football_math_analysis/06_game_theory.md** (1):
- [Раздел6 — Теория игр: пенальти, равновесие Нэша, аутдрафтинг › Куда смотреть дальше (Связанные разделы)](../football_math_analysis/06_game_theory.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**football_math_analysis/07_pipeline_and_priorities.md** (1):
- [Раздел7 — Итог: единый аналитический пайплайн и приоритеты данных › Куда смотреть дальше (Связанные разделы)](../football_math_analysis/07_pipeline_and_priorities.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**football_math_analysis/README.md** (1):
- [football_math_analysis — база знаний: математика и геометрия футбола › Куда смотреть дальше (Связанные разделы)](../football_math_analysis/README.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**game_mechanics/2.11_match_simulation_modes.md** (1):
- [(шапка файла)](../game_mechanics/2.11_match_simulation_modes.md) — 1 упом.

**game_mechanics/2.13_fluid_formations_inmatch_dynamics.md** (2):
- [(шапка файла)](../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md) — 1 упом.
- [13 — Динамическое взаимодействие игроков и гибкие схемы (In-Match Dynamics) › 5. Масштабирование](../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#5-масштабирование) — 1 упом.

**game_mechanics/2.14_chemistry_partnerships_soft_integration.md** (2):
- [14 — Сыгранность, футбольные связки и мягкое внедрение (Chemistry & Links) › 3. Обратное влияние связок на команду (без «читов»)](../game_mechanics/2.14_chemistry_partnerships_soft_integration.md#3-обратное-влияние-связок-на-команду-без-читов) — 1 упом.
- [14 — Сыгранность, футбольные связки и мягкое внедрение (Chemistry & Links) › Куда смотреть дальше (Связанные разделы)](../game_mechanics/2.14_chemistry_partnerships_soft_integration.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**game_mechanics/2.16_netcode_multiplayer_sim_loops.md** (4):
- [16 — Сетевой код, двухконтурный движок и хуки CHAOS_MODE › 1. Сервер-авторитет и интерполяция](../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#1-сервер-авторитет-и-интерполяция) — 1 упом.
- [16 — Сетевой код, двухконтурный движок и хуки CHAOS_MODE › 2. Двухконтурный движок: полный такт и быстрый фон](../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#2-двухконтурный-движок-полный-такт-и-быстрый-фон) — 1 упом.
- [16 — Сетевой код, двухконтурный движок и хуки CHAOS_MODE › 5. Тикрейты и чек-лист**✅ Применено (23–24.12): M12-шаги1–6** — `core/events/EventSystem.ts` (хуки OnTick/OnPass/](../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#5-тикрейты-и-чек-лист-применено-232412-m12-шаги16-coreeventseventsystemts-хуки-ontickonpass) — 1 упом.
- [16 — Сетевой код, двухконтурный движок и хуки CHAOS_MODE › 5. Тикрейты и чек-лист](../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#5-тикрейты-и-чек-лист) — 1 упом.

**game_mechanics/2.1_match_simulation.md** (2):
- [Блок2.1 — Игровой процесс и симуляция матча (Match Simulation) › 6. Сетевая физика мяча и авторитет сервера [Этап1-обогащение] › 6.3 Тикрейты и производительность](../game_mechanics/2.1_match_simulation.md#63-тикрейты-и-производительность) — 2 упом.

**game_mechanics/2.24_match_event_taxonomy.md** (1):
- [Блок 2.24 — Таксономия матчевых событий (поиск 23.12) › Применено (24.12, контракт v2)](../game_mechanics/2.24_match_event_taxonomy.md#применено-2412-контракт-v2) — 1 упом.

**game_mechanics/2.32_tactical_schools_genealogy.md** (1):
- [1. Зачем (B-08) › 4. A-таблица (применение)](../game_mechanics/2.32_tactical_schools_genealogy.md#4-a-таблица-применение) — 1 упом.

**game_mechanics/2.9_worldgen_schedules_bg_sim.md** (2):
- [2.9 — Генерация мира, календари и фоновая симуляция лиг › 4. Фоновая симуляция параллельных лиг (производительность) › 4.3 Бюджеты кадра и памяти](../game_mechanics/2.9_worldgen_schedules_bg_sim.md#43-бюджеты-кадра-и-памяти) — 2 упом.

**gamedev_industry_and_competitors/4.3_aaa_football_manager.md** (1):
- [4.3 — Football Manager (Sports Interactive): эталон менеджерской глубины › 2. Устройство движка › 2.1 Match Engine (2D/3D)](../gamedev_industry_and_competitors/4.3_aaa_football_manager.md#21-match-engine-2d3d) — 1 упом.

**specs/architecture/determinism_and_saves.md** (1):
- [Детерминизм, сейвы и replay (determinism_and_saves) › 6. Стыковки](../specs/architecture/determinism_and_saves.md#6-стыковки) — 1 упом.

**specs/architecture/engine_architecture.md** (3):
- [Спецификация архитектуры симулятора (engine_architecture) › 1. Архитектурное решение (и почему не ECS)](../specs/architecture/engine_architecture.md#1-архитектурное-решение-и-почему-не-ecs) — 1 упом.
- [Спецификация архитектуры симулятора (engine_architecture) › 2. Модульная карта (кто что считает)](../specs/architecture/engine_architecture.md#2-модульная-карта-кто-что-считает) — 1 упом.
- [Спецификация архитектуры симулятора (engine_architecture) › 6. Граничные случаи](../specs/architecture/engine_architecture.md#6-граничные-случаи) — 1 упом.

**specs/architecture/performance_tiers.md** (1):
- [Тиры производительности симуляции (performance_tiers) › 4. Тесты](../specs/architecture/performance_tiers.md#4-тесты) — 1 упом.

**specs/simulation/S1_match_loop.md** (1):
- [S1 — Главный цикл матча (match loop): спецификация › 3. Модель времени](../specs/simulation/S1_match_loop.md#3-модель-времени) — 1 упом.

## 3. В нашем контексте (продукт)

- Модель времени — [S1 §3](../specs/simulation/S1_match_loop.md#3-модель-времени)
- Бюджет T0 ≤16.67 мс/кадр ([A3](../specs/architecture/performance_tiers.md), [4.15 §2](../gamedev_industry_and_competitors/4.15_roblox_engine_rules.md#2-кадр-и-код))
- Тикрейты/кадры — [2.1 §6.3](../game_mechanics/2.1_match_simulation.md#63-тикрейты-и-производительность)
- Реализация в продукте: `fixed_dt` 1/60 Гц, подшаги мяча — [wave2](../../../extract/rr/docs/plan/mutangol_wave2_plan.md)

## 4. Смежные понятия

[Детерминизм и seed](determinism.md), [Двухконтурность (full-tick / quick-sim)](two_loop.md), [Сжатие времени матча](time_scale.md)

## 5. История изменений

- **2026-12-22** — хаб создан генератором `links_audit/kb_concepts.py` (автосбор упоминаний + курация).

- **Входные зависимости (на чём базируется этот модуль):** [S1_match_loop.md](../specs/simulation/S1_match_loop.md).
- **Исходящие связи (где этот модуль используется):** см. §2 — все документы с упоминаниями.
