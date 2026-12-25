---
doc_id: "00_CONCEPTS/server_authority"
domain: "rules"
target_product: "both"
summary: "Хаб понятия Сервер-авторитет: все упоминания в базе + проекция на наш продукт."
depends_on: []
last_updated: "2026-12-22"
---

# Понятие: Сервер-авторитет

> **Суть документа (TL;DR):** На Roblox истина всегда на сервере: клиент рендерит и шлёт ввод, симуляция — серверная. Это хаб-страница для ИИ-агента: **§2 — все упоминания** понятия в базе (ссылки-указатели), **§3 — где понятие работает в нашем продукте**. Читать точечно, не перечитывая базу.

## 1. Канон и определение

На Roblox истина всегда на сервере: клиент рендерит и шлёт ввод, симуляция — серверная. Источник определения: [4.14_roblox_architecture.md](../gamedev_industry_and_competitors/4.14_roblox_architecture.md).

## 2. Все упоминания в базе (24 вхождений, 8 файлов)

**00_ARCHITECT_GUIDE.md** (5):
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 3. Матрица разделения на2 продукта (единая база → два продукта)](../00_ARCHITECT_GUIDE.md#3-матрица-разделения-на2-продукта-единая-база-два-продукта) — 1 упом.
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 6. Полный реестр файлов базы (авто-генерация; обновлять при добавлении файлов — чек-лист конституции §6)](../00_ARCHITECT_GUIDE.md#6-полный-реестр-файлов-базы-авто-генерация-обновлять-при-добавлении-файлов-чек-лист-конституции-6) — 4 упом.

**00_GLOSSARY_AND_CONCEPT_MAP.md** (5):
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок B. Физика, мяч и движок матча](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-b-физика-мяч-и-движок-матча) — 3 упом.
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок F. Геймдев, конкуренты и антипаттерны](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-f-геймдев-конкуренты-и-антипаттерны) — 1 упом.
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок G. Аркада Roblox и Мутанты/Мемы](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-g-аркада-roblox-и-мутантымемы) — 1 упом.

**game_mechanics/2.16_netcode_multiplayer_sim_loops.md** (2):
- [16 — Сетевой код, двухконтурный движок и хуки CHAOS_MODE › 1. Сервер-авторитет и интерполяция](../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#1-сервер-авторитет-и-интерполяция) — 1 упом.
- [16 — Сетевой код, двухконтурный движок и хуки CHAOS_MODE › Куда смотреть дальше (Связанные разделы)](../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**game_mechanics/2.7_game_modes.md** (1):
- [Блок2.7 — Пользовательские игровые режимы (Game Modes) › 2. Игровые сущности, параметры и состояния › 2.1 Режимы (полный список)](../game_mechanics/2.7_game_modes.md#21-режимы-полный-список) — 1 упом.

**gamedev_industry_and_competitors/4.13_anti_patterns.md** (3):
- [4.13 — Реестр главных ошибок (Anti-Patterns) для Системного Архитектора › 6. Рассинхрон мяча в мультиплеере (особенно Roblox)](../gamedev_industry_and_competitors/4.13_anti_patterns.md#6-рассинхрон-мяча-в-мультиплеере-особенно-roblox) — 2 упом.
- [4.13 — Реестр главных ошибок (Anti-Patterns) для Системного Архитектора › 7. Сводный чек-лист перед планом архитектора](../gamedev_industry_and_competitors/4.13_anti_patterns.md#7-сводный-чек-лист-перед-планом-архитектора) — 1 упом.

**gamedev_industry_and_competitors/4.1_aaa_ea_sports_fc.md** (2):
- [4.1 — EA Sports FC (ex-FIFA): AAA-эталон массового симулятора › 2. Технологии (что копировать/избегать) › 2.2 Сетевой код (22 игрока online)](../gamedev_industry_and_competitors/4.1_aaa_ea_sports_fc.md#22-сетевой-код-22-игрока-online) — 2 упом.

**gamedev_industry_and_competitors/4.5_indie_physics_soccer.md** (3):
- [4.5 — Pro Soccer Online / Supraball / Rocket League: эталоны честной физики › 2. Как делается «честная физика» › 2.2 Сетевая архитектура: сервер-авторитет](../gamedev_industry_and_competitors/4.5_indie_physics_soccer.md#22-сетевая-архитектура-сервер-авторитет) — 1 упом.
- [4.5 — Pro Soccer Online / Supraball / Rocket League: эталоны честной физики › 3. Что взять в наш проект](../gamedev_industry_and_competitors/4.5_indie_physics_soccer.md#3-что-взять-в-наш-проект) — 1 упом.
- [4.5 — Pro Soccer Online / Supraball / Rocket League: эталоны честной физики › Куда смотреть дальше (Связанные разделы)](../gamedev_industry_and_competitors/4.5_indie_physics_soccer.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**specs/architecture/engine_architecture.md** (3):
- [Спецификация архитектуры симулятора (engine_architecture)](../specs/architecture/engine_architecture.md#спецификация-архитектуры-симулятора-enginearchitecture) — 1 упом.
- [Спецификация архитектуры симулятора (engine_architecture) › 1. Архитектурное решение (и почему не ECS)](../specs/architecture/engine_architecture.md#1-архитектурное-решение-и-почему-не-ecs) — 1 упом.
- [Спецификация архитектуры симулятора (engine_architecture) › 7. История изменений](../specs/architecture/engine_architecture.md#7-история-изменений) — 1 упом.

## 3. В нашем контексте (продукт)

- Канон — [4.14 §2](../gamedev_industry_and_competitors/4.14_roblox_architecture.md#2-клиент-серверная-модель-ядро)
- Сетевой контур — [2.16 §1](../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#1-сервер-авторитет-и-интерполяция)
- Архитектурное решение A1 — [A1](../specs/architecture/engine_architecture.md)
- Транспорт/resync в продукте (решения D1–D16) — [plan_mp_arch](../../../plan_mp_arch.md)

## 4. Смежные понятия

[Античит](anti_cheat.md), [Двухконтурность (full-tick / quick-sim)](two_loop.md)

## 5. История изменений

- **2026-12-22** — хаб создан генератором `links_audit/kb_concepts.py` (автосбор упоминаний + курация).

- **Входные зависимости (на чём базируется этот модуль):** [4.14_roblox_architecture.md](../gamedev_industry_and_competitors/4.14_roblox_architecture.md).
- **Исходящие связи (где этот модуль используется):** см. §2 — все документы с упоминаниями.
