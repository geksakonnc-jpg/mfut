---
doc_id: "00_CONCEPTS/epv"
domain: "rules"
target_product: "both"
summary: "Хаб понятия EPV (expected possession value): все упоминания в базе + проекция на наш продукт."
depends_on: []
last_updated: "2026-12-22"
---

# Понятие: EPV (expected possession value)

> **Суть документа (TL;DR):** Оценка ценности владения: сколько стоит каждое положение мяча в терминах ожидаемых голов. Это хаб-страница для ИИ-агента: **§2 — все упоминания** понятия в базе (ссылки-указатели), **§3 — где понятие работает в нашем продукте**. Читать точечно, не перечитывая базу.

## 1. Канон и определение

Оценка ценности владения: сколько стоит каждое положение мяча в терминах ожидаемых голов. Источник определения: [08_epv.md](../football_math_analysis/08_epv.md).

## 2. Все упоминания в базе (34 вхождений, 10 файлов)

**00_ARCHITECT_GUIDE.md** (2):
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 6. Полный реестр файлов базы (авто-генерация; обновлять при добавлении файлов — чек-лист конституции §6)](../00_ARCHITECT_GUIDE.md#6-полный-реестр-файлов-базы-авто-генерация-обновлять-при-добавлении-файлов-чек-лист-конституции-6) — 2 упом.

**00_ASSUMPTIONS_REGISTER.md** (1):
- [00 — Реестр допущений, проверок и статусов утверждений › 3. Инвентарь: где что лежит сейчас (скан2026-12-22) › 3.4 Уже подтверждено (эталоны формата «раньше → теперь»)](../00_ASSUMPTIONS_REGISTER.md#34-уже-подтверждено-эталоны-формата-раньше-теперь) — 1 упом.

**00_GLOSSARY_AND_CONCEPT_MAP.md** (3):
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок E. Математика и метрики](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-e-математика-и-метрики) — 3 упом.

**00_KB_STANDARDS_AND_RULES.md** (1):
- [00 — КОНСТИТУЦИЯ БАЗЫ ЗНАНИЙ: стандарты и правила (KB Standards & Rules) › 5. Каноническая терминология, антигаллюцинации и Глоссарий › 5.1 Единый словарь](../00_KB_STANDARDS_AND_RULES.md#51-единый-словарь) — 1 упом.

**football_math_analysis/08_epv.md** (16):
- [(шапка файла)](../football_math_analysis/08_epv.md) — 1 упом.
- [08 — EPV (Expected Possession Value): ожидаемая ценность владения](../football_math_analysis/08_epv.md#08-epv-expected-possession-value-ожидаемая-ценность-владения) — 1 упом.
- [08 — EPV (Expected Possession Value): ожидаемая ценность владения › 1. Что это](../football_math_analysis/08_epv.md#1-что-это) — 2 упом.
- [08 — EPV (Expected Possession Value): ожидаемая ценность владения › 2. Три компонента модели](../football_math_analysis/08_epv.md#2-три-компонента-модели) — 3 упом.
- [08 — EPV (Expected Possession Value): ожидаемая ценность владения › 3. Требования к данным (статус в базе)](../football_math_analysis/08_epv.md#3-требования-к-данным-статус-в-базе) — 2 упом.
- [08 — EPV (Expected Possession Value): ожидаемая ценность владения › 4. Связи с другими метриками](../football_math_analysis/08_epv.md#4-связи-с-другими-метриками) — 4 упом.
- [08 — EPV (Expected Possession Value): ожидаемая ценность владения › 5. Источники (внешние, проверяемые)](../football_math_analysis/08_epv.md#5-источники-внешние-проверяемые) — 2 упом.
- [08 — EPV (Expected Possession Value): ожидаемая ценность владения › Куда смотреть дальше (Связанные разделы)](../football_math_analysis/08_epv.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**football_math_analysis/09_obso_off_ball_scoring_opportunity.md** (4):
- [09 — OBSO (Off-Ball Scoring Opportunity): шанс гола без мяча › 3. Ограничения (честно, из литературы)](../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#3-ограничения-честно-из-литературы) — 1 упом.
- [09 — OBSO (Off-Ball Scoring Opportunity): шанс гола без мяча › 4. Связи с метриками базы](../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#4-связи-с-метриками-базы) — 1 упом.
- [09 — OBSO (Off-Ball Scoring Opportunity): шанс гола без мяча › Куда смотреть дальше (Связанные разделы)](../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#куда-смотреть-дальше-связанные-разделы) — 2 упом.

**football_math_analysis/README.md** (1):
- [football_math_analysis — база знаний: математика и геометрия футбола › Навигация (что где лежит)](../football_math_analysis/README.md#навигация-что-где-лежит) — 1 упом.

**game_mechanics/2.24_match_event_taxonomy.md** (1):
- [Блок 2.24 — Таксономия матчевых событий (поиск 23.12) › 3. Применение (обязательная привязка)](../game_mechanics/2.24_match_event_taxonomy.md#3-применение-обязательная-привязка) — 1 упом.

**specs/simulation/S2_xg_function.md** (4):
- [S2 — xG-функция: спецификация › 1. Источники и рамки](../specs/simulation/S2_xg_function.md#1-источники-и-рамки) — 1 упом.
- [S2 — xG-функция: спецификация › 4. Согласованность с базой](../specs/simulation/S2_xg_function.md#4-согласованность-с-базой) — 1 упом.
- [S2 — xG-функция: спецификация › 6. Антипаттерны](../specs/simulation/S2_xg_function.md#6-антипаттерны) — 1 упом.
- [S2 — xG-функция: спецификация › Куда смотреть дальше (Связанные разделы)](../specs/simulation/S2_xg_function.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**specs/ui/ui_map.md** (1):
- [Экранная карта менеджера (ui_map) › 4. Progressive disclosure (слои)](../specs/ui/ui_map.md#4-progressive-disclosure-слои) — 1 упом.

## 3. В нашем контексте (продукт)

- Канон — [мат08](../football_math_analysis/08_epv.md)
- Слой3 UI для «менеджеров-аналитиков» ([U1](../specs/ui/ui_map.md))
- Связь с OBSO и pitch control — смежные метрики

## 4. Смежные понятия

[OBSO (off-ball scoring opportunity)](obso.md), [Pitch control](pitch_control.md), [xG (expected goals)](xg.md)

## 5. История изменений

- **2026-12-22** — хаб создан генератором `links_audit/kb_concepts.py` (автосбор упоминаний + курация).

- **Входные зависимости (на чём базируется этот модуль):** [08_epv.md](../football_math_analysis/08_epv.md).
- **Исходящие связи (где этот модуль используется):** см. §2 — все документы с упоминаниями.
