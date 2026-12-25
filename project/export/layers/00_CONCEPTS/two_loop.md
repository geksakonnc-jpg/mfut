---
doc_id: "00_CONCEPTS/two_loop"
domain: "rules"
target_product: "both"
summary: "Хаб понятия Двухконтурность (full-tick / quick-sim): все упоминания в базе + проекция на наш продукт."
depends_on: []
last_updated: "2026-12-22"
---

# Понятие: Двухконтурность (full-tick / quick-sim)

> **Суть документа (TL;DR):** Полный такт — только фокусный матч; фоновые лиги — событийный quick-sim. Это хаб-страница для ИИ-агента: **§2 — все упоминания** понятия в базе (ссылки-указатели), **§3 — где понятие работает в нашем продукте**. Читать точечно, не перечитывая базу.

## 1. Канон и определение

Полный такт — только фокусный матч; фоновые лиги — событийный quick-sim. Источник определения: [2.16_netcode_multiplayer_sim_loops.md](../game_mechanics/2.16_netcode_multiplayer_sim_loops.md).

## 2. Все упоминания в базе (26 вхождений, 10 файлов)

**00_ARCHITECT_GUIDE.md** (3):
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 2. Карта «Где что смотреть» (рубрикатор перед планом)](../00_ARCHITECT_GUIDE.md#2-карта-где-что-смотреть-рубрикатор-перед-планом) — 1 упом.
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 6. Полный реестр файлов базы (авто-генерация; обновлять при добавлении файлов — чек-лист конституции §6)](../00_ARCHITECT_GUIDE.md#6-полный-реестр-файлов-базы-авто-генерация-обновлять-при-добавлении-файлов-чек-лист-конституции-6) — 2 упом.

**00_GLOSSARY_AND_CONCEPT_MAP.md** (4):
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок A. Игровые форматы и правила](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-a-игровые-форматы-и-правила) — 1 упом.
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок B. Физика, мяч и движок матча](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-b-физика-мяч-и-движок-матча) — 1 упом.
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок E. Математика и метрики](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-e-математика-и-метрики) — 1 упом.
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок H. Культура, медиа и трансляции](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-h-культура-медиа-и-трансляции) — 1 упом.

**game_mechanics/2.11_match_simulation_modes.md** (6):
- [(шапка файла)](../game_mechanics/2.11_match_simulation_modes.md) — 1 упом.
- [11 — Режимы симуляции матча: Прогноз vs Полный прогон движком › 2. Когда какой режим (матрица использования)](../game_mechanics/2.11_match_simulation_modes.md#2-когда-какой-режим-матрица-использования) — 1 упом.
- [11 — Режимы симуляции матча: Прогноз vs Полный прогон движком › 4. Связи с архитектурой (двухконтурность)](../game_mechanics/2.11_match_simulation_modes.md#4-связи-с-архитектурой-двухконтурность) — 3 упом.
- [11 — Режимы симуляции матча: Прогноз vs Полный прогон движком › Куда смотреть дальше (Связанные разделы)](../game_mechanics/2.11_match_simulation_modes.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**game_mechanics/2.16_netcode_multiplayer_sim_loops.md** (4):
- [(шапка файла)](../game_mechanics/2.16_netcode_multiplayer_sim_loops.md) — 1 упом.
- [16 — Сетевой код, двухконтурный движок и хуки CHAOS_MODE](../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#16-сетевой-код-двухконтурный-движок-и-хуки-chaosmode) — 1 упом.
- [16 — Сетевой код, двухконтурный движок и хуки CHAOS_MODE › 2. Двухконтурный движок: полный такт и быстрый фон](../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#2-двухконтурный-движок-полный-такт-и-быстрый-фон) — 2 упом.

**game_mechanics/2.28_eredivisie_club_dna.md** (1):
- [Блок 2.28 — ДНК клубов Эредивизи (backlog B-03, P0; поиск23.12) › 2. Применение (обязательная привязка)](../game_mechanics/2.28_eredivisie_club_dna.md#2-применение-обязательная-привязка) — 1 упом.

**game_mechanics/2.9_worldgen_schedules_bg_sim.md** (2):
- [2.9 — Генерация мира, календари и фоновая симуляция лиг › 4. Фоновая симуляция параллельных лиг (производительность) › 4.1 Двухслойная модель: quick-sim vs full-tick](../game_mechanics/2.9_worldgen_schedules_bg_sim.md#41-двухслойная-модель-quick-sim-vs-full-tick) — 2 упом.

**gamedev_industry_and_competitors/4.14_roblox_architecture.md** (1):
- [14 — Архитектура Roblox (client-server runtime) › 7. Связь с нашим движком менеджера](../gamedev_industry_and_competitors/4.14_roblox_architecture.md#7-связь-с-нашим-движком-менеджера) — 1 упом.

**specs/architecture/determinism_and_saves.md** (1):
- [Детерминизм, сейвы и replay (determinism_and_saves) › 1. Источник недетерминизма — и как его закрыть](../specs/architecture/determinism_and_saves.md#1-источник-недетерминизма-и-как-его-закрыть) — 1 упом.

**specs/architecture/performance_tiers.md** (2):
- [Тиры производительности симуляции (performance_tiers)](../specs/architecture/performance_tiers.md#тиры-производительности-симуляции-performancetiers) — 1 упом.
- [Тиры производительности симуляции (performance_tiers) › 1. Таблица тиров](../specs/architecture/performance_tiers.md#1-таблица-тиров) — 1 упом.

**specs/simulation/S1_match_loop.md** (2):
- [(шапка файла)](../specs/simulation/S1_match_loop.md) — 1 упом.
- [S1 — Главный цикл матча (match loop): спецификация › Куда смотреть дальше (Связанные разделы)](../specs/simulation/S1_match_loop.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

## 3. В нашем контексте (продукт)

- Канон — [2.16 §2](../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#2-двухконтурный-движок-полный-такт-и-быстрый-фон)
- Двухслойная модель фоновых лиг — [2.9 §4.1](../game_mechanics/2.9_worldgen_schedules_bg_sim.md#41-двухслойная-модель-quick-sim-vs-full-tick)
- Тиры T0/T1/T2 — [A3](../specs/architecture/performance_tiers.md)

## 4. Смежные понятия

[Тик и тикрейт](tick.md), [Детерминизм и seed](determinism.md), [Симулятор (FULL_SIM_MANAGER)](sim.md)

## 5. История изменений

- **2026-12-22** — хаб создан генератором `links_audit/kb_concepts.py` (автосбор упоминаний + курация).

- **Входные зависимости (на чём базируется этот модуль):** [2.16_netcode_multiplayer_sim_loops.md](../game_mechanics/2.16_netcode_multiplayer_sim_loops.md).
- **Исходящие связи (где этот модуль используется):** см. §2 — все документы с упоминаниями.
