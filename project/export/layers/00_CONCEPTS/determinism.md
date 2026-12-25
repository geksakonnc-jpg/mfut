---
doc_id: "00_CONCEPTS/determinism"
domain: "rules"
target_product: "both"
summary: "Хаб понятия Детерминизм и seed: все упоминания в базе + проекция на наш продукт."
depends_on: []
last_updated: "2026-12-22"
---

# Понятие: Детерминизм и seed

> **Суть документа (TL;DR):** Один seed + иммутабельный порядок шагов = одинаковый матч при повторном прогоне. Это хаб-страница для ИИ-агента: **§2 — все упоминания** понятия в базе (ссылки-указатели), **§3 — где понятие работает в нашем продукте**. Читать точечно, не перечитывая базу.

## 1. Канон и определение

Один seed + иммутабельный порядок шагов = одинаковый матч при повторном прогоне. Источник определения: [determinism_and_saves.md](../specs/architecture/determinism_and_saves.md).

## 2. Все упоминания в базе (45 вхождений, 14 файлов)

**00_ARCHITECT_GUIDE.md** (3):
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 6. Полный реестр файлов базы (авто-генерация; обновлять при добавлении файлов — чек-лист конституции §6)](../00_ARCHITECT_GUIDE.md#6-полный-реестр-файлов-базы-авто-генерация-обновлять-при-добавлении-файлов-чек-лист-конституции-6) — 3 упом.

**00_GLOSSARY_AND_CONCEPT_MAP.md** (1):
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок I. Процесс и артефакты проекта (по планам)](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-i-процесс-и-артефакты-проекта-по-планам) — 1 упом.

**README.md** (2):
- [Слои знаний (layers) — вложенные документы расширения › Индекс документов › `specs/simulation/` (СПЕЦИФИКАЦИИ ДВИЖКА — GAP-2)](../README.md#specssimulation-спецификации-движка-gap-2) — 1 упом.
- [Слои знаний (layers) — вложенные документы расширения › Индекс документов › `specs/architecture/` (СПЕЦИФИКАЦИИ ДВИЖКА — GAP-3)](../README.md#specsarchitecture-спецификации-движка-gap-3) — 1 упом.

**foundations/15_philosophy_of_football.md** (1):
- [Слой 15 — Философия футбола: что это за игра и как её понимали по-разному › 4. Философские оси (на чём спорит футбол)](../foundations/15_philosophy_of_football.md#4-философские-оси-на-чём-спорит-футбол) — 1 упом.

**game_mechanics/2.1_match_simulation.md** (2):
- [Блок2.1 — Игровой процесс и симуляция матча (Match Simulation) › 6. Сетевая физика мяча и авторитет сервера [Этап1-обогащение] › 6.3 Тикрейты и производительность](../game_mechanics/2.1_match_simulation.md#63-тикрейты-и-производительность) — 1 упом.
- [Блок2.1 — Игровой процесс и симуляция матча (Match Simulation) › 6. Сетевая физика мяча и авторитет сервера [Этап1-обогащение] › 6.4 Чек-лист сетевых тестов (обязателен до релиза)](../game_mechanics/2.1_match_simulation.md#64-чек-лист-сетевых-тестов-обязателен-до-релиза) — 1 упом.

**game_mechanics/2.24_match_event_taxonomy.md** (1):
- [Блок 2.24 — Таксономия матчевых событий (поиск 23.12) › Куда смотреть дальше](../game_mechanics/2.24_match_event_taxonomy.md#куда-смотреть-дальше) — 1 упом.

**game_mechanics/2.9_worldgen_schedules_bg_sim.md** (5):
- [2.9 — Генерация мира, календари и фоновая симуляция лиг › 2. Алгоритмы календарей › 2.5 Валидация расписания (инварианты-чек-лист)](../game_mechanics/2.9_worldgen_schedules_bg_sim.md#25-валидация-расписания-инварианты-чек-лист) — 1 упом.
- [2.9 — Генерация мира, календари и фоновая симуляция лиг › 3. Генерация мира](../game_mechanics/2.9_worldgen_schedules_bg_sim.md#3-генерация-мира) — 1 упом.
- [2.9 — Генерация мира, календари и фоновая симуляция лиг › 4. Фоновая симуляция параллельных лиг (производительность) › 4.2 Детерминизм и сиды](../game_mechanics/2.9_worldgen_schedules_bg_sim.md#42-детерминизм-и-сиды) — 3 упом.

**game_mechanics/coaches/2.25.8_rangnick.md** (1):
- [Тренер: Ральф Рангник (файл8 реестра2.25) › 5. Применение (обязательная привязка)](../game_mechanics/coaches/2.25.8_rangnick.md#5-применение-обязательная-привязка) — 1 упом.

**specs/architecture/determinism_and_saves.md** (11):
- [Детерминизм, сейвы и replay (determinism_and_saves)](../specs/architecture/determinism_and_saves.md#детерминизм-сейвы-и-replay-determinismandsaves) — 2 упом.
- [Детерминизм, сейвы и replay (determinism_and_saves) › 1. Источник недетерминизма — и как его закрыть](../specs/architecture/determinism_and_saves.md#1-источник-недетерминизма-и-как-его-закрыть) — 4 упом.
- [Детерминизм, сейвы и replay (determinism_and_saves) › 3. Replay и контрольные хэши](../specs/architecture/determinism_and_saves.md#3-replay-и-контрольные-хэши) — 1 упом.
- [Детерминизм, сейвы и replay (determinism_and_saves) › 4. Тесты](../specs/architecture/determinism_and_saves.md#4-тесты) — 1 упом.
- [Детерминизм, сейвы и replay (determinism_and_saves) › 5. Граничные случаи](../specs/architecture/determinism_and_saves.md#5-граничные-случаи) — 1 упом.
- [Детерминизм, сейвы и replay (determinism_and_saves) › 6. Стыковки](../specs/architecture/determinism_and_saves.md#6-стыковки) — 1 упом.
- [Детерминизм, сейвы и replay (determinism_and_saves) › 7. История изменений](../specs/architecture/determinism_and_saves.md#7-история-изменений) — 1 упом.

**specs/architecture/engine_architecture.md** (3):
- [Спецификация архитектуры симулятора (engine_architecture) › 1. Архитектурное решение (и почему не ECS)](../specs/architecture/engine_architecture.md#1-архитектурное-решение-и-почему-не-ecs) — 1 упом.
- [Спецификация архитектуры симулятора (engine_architecture) › 2. Модульная карта (кто что считает)](../specs/architecture/engine_architecture.md#2-модульная-карта-кто-что-считает) — 1 упом.
- [Спецификация архитектуры симулятора (engine_architecture) › 3. Поток данных одного тика (сквозной)](../specs/architecture/engine_architecture.md#3-поток-данных-одного-тика-сквозной) — 1 упом.

**specs/architecture/performance_tiers.md** (1):
- [Тиры производительности симуляции (performance_tiers) › 3. Динамическая деградация (rules)](../specs/architecture/performance_tiers.md#3-динамическая-деградация-rules) — 1 упом.

**specs/qa/qa_strategy.md** (5):
- [Стратегия QA симуляции (qa_strategy)](../specs/qa/qa_strategy.md#стратегия-qa-симуляции-qastrategy) — 1 упом.
- [Стратегия QA симуляции (qa_strategy) › 1. Пирамида и что она ловит](../specs/qa/qa_strategy.md#1-пирамида-и-что-она-ловит) — 2 упом.
- [Стратегия QA симуляции (qa_strategy) › 2. Золотые файлы (golden)](../specs/qa/qa_strategy.md#2-золотые-файлы-golden) — 1 упом.
- [Стратегия QA симуляции (qa_strategy) › 6. Стыковки](../specs/qa/qa_strategy.md#6-стыковки) — 1 упом.

**specs/simulation/S1_match_loop.md** (5):
- [(шапка файла)](../specs/simulation/S1_match_loop.md) — 1 упом.
- [S1 — Главный цикл матча (match loop): спецификация › 2. Входы и выходы](../specs/simulation/S1_match_loop.md#2-входы-и-выходы) — 1 упом.
- [S1 — Главный цикл матча (match loop): спецификация › 7. Детерминизм и сейвы](../specs/simulation/S1_match_loop.md#7-детерминизм-и-сейвы) — 2 упом.
- [S1 — Главный цикл матча (match loop): спецификация › 9. История изменений](../specs/simulation/S1_match_loop.md#9-история-изменений) — 1 упом.

**specs/simulation/S4_agent_decision.md** (4):
- [(шапка файла)](../specs/simulation/S4_agent_decision.md) — 1 упом.
- [S4 — Решения агентов: спецификация › 2. Общая формула](../specs/simulation/S4_agent_decision.md#2-общая-формула) — 1 упом.
- [S4 — Решения агентов: спецификация › 5. Верификация](../specs/simulation/S4_agent_decision.md#5-верификация) — 1 упом.
- [S4 — Решения агентов: спецификация › 7. История изменений](../specs/simulation/S4_agent_decision.md#7-история-изменений) — 1 упом.

## 3. В нашем контексте (продукт)

- Спека: формат сейва, хэши replay, тесты `test-det*` — [A2](../specs/architecture/determinism_and_saves.md)
- Закреплено в цикле матча ([S1 §7](../specs/simulation/S1_match_loop.md#7-детерминизм-и-сейвы))
- Золотые файлы и регрессия — [Q2 §2](../specs/qa/qa_strategy.md#2-золотые-файлы-golden)
- Детерминизм фоновых лиг — [2.9 §4.2](../game_mechanics/2.9_worldgen_schedules_bg_sim.md#42-детерминизм-и-сиды)
- Конфиг-детерминизм продукта: `cfg_hash`, golden-тесты, seed матча — [app plan](../../../extract/rr/docs/plan/mutangol_app_plan.md), [wave2](../../../extract/rr/docs/plan/mutangol_wave2_plan.md)

## 4. Смежные понятия

[Тик и тикрейт](tick.md), [Фазы матча и матрица P](phases.md), [Двухконтурность (full-tick / quick-sim)](two_loop.md)

## 5. История изменений

- **2026-12-22** — хаб создан генератором `links_audit/kb_concepts.py` (автосбор упоминаний + курация).

- **Входные зависимости (на чём базируется этот модуль):** [determinism_and_saves.md](../specs/architecture/determinism_and_saves.md).
- **Исходящие связи (где этот модуль используется):** см. §2 — все документы с упоминаниями.
