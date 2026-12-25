---
doc_id: "00_CONCEPTS/pitch_control"
domain: "rules"
target_product: "both"
summary: "Хаб понятия Pitch control: все упоминания в базе + проекция на наш продукт."
depends_on: []
last_updated: "2026-12-22"
---

# Понятие: Pitch control

> **Суть документа (TL;DR):** Контроль территории: вероятность, что игрок первым доберётся до точки поля. Это хаб-страница для ИИ-агента: **§2 — все упоминания** понятия в базе (ссылки-указатели), **§3 — где понятие работает в нашем продукте**. Читать точечно, не перечитывая базу.

## 1. Канон и определение

Контроль территории: вероятность, что игрок первым доберётся до точки поля. Источник определения: [01_probability_and_statistics.md](../football_math_analysis/01_probability_and_statistics.md).

## 2. Все упоминания в базе (31 вхождений, 13 файлов)

**00_ARCHITECT_GUIDE.md** (2):
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 6. Полный реестр файлов базы (авто-генерация; обновлять при добавлении файлов — чек-лист конституции §6)](../00_ARCHITECT_GUIDE.md#6-полный-реестр-файлов-базы-авто-генерация-обновлять-при-добавлении-файлов-чек-лист-конституции-6) — 2 упом.

**00_GLOSSARY_AND_CONCEPT_MAP.md** (3):
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок B. Физика, мяч и движок матча](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-b-физика-мяч-и-движок-матча) — 1 упом.
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок E. Математика и метрики](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-e-математика-и-метрики) — 2 упом.

**00_KB_STANDARDS_AND_RULES.md** (1):
- [00 — КОНСТИТУЦИЯ БАЗЫ ЗНАНИЙ: стандарты и правила (KB Standards & Rules) › 5. Каноническая терминология, антигаллюцинации и Глоссарий › 5.1 Единый словарь](../00_KB_STANDARDS_AND_RULES.md#51-единый-словарь) — 1 упом.

**football_math_analysis/00_control_stand.md** (1):
- [00 — Единый числововой стенд: А (прессинг/владение) vs Б (низкий блок/контратаки) › 3. Производные данные для разделов](../football_math_analysis/00_control_stand.md#3-производные-данные-для-разделов) — 1 упом.

**football_math_analysis/03_euclidean_geometry.md** (6):
- [(шапка файла)](../football_math_analysis/03_euclidean_geometry.md) — 1 упом.
- [Раздел3 — Классическая (евклидова) геометрия › (2) Метрики и формулы](../football_math_analysis/03_euclidean_geometry.md#2-метрики-и-формулы) — 1 упом.
- [Раздел3 — Классическая (евклидова) геометрия › (3) Числовой пример (стенд)](../football_math_analysis/03_euclidean_geometry.md#3-числовой-пример-стенд) — 1 упом.
- [Раздел3 — Классическая (евклидова) геометрия › (4) Практическое применение](../football_math_analysis/03_euclidean_geometry.md#4-практическое-применение) — 2 упом.
- [Раздел3 — Классическая (евклидова) геометрия › Куда смотреть дальше (Связанные разделы)](../football_math_analysis/03_euclidean_geometry.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**football_math_analysis/04_non_euclidean/04b_hyperbolic_tactics.md** (1):
- [Раздел4.2 — Гиперболическая геометрия ($\mathbb{H}^2$) как пространство представления тактики › (3) Числовой пример (стенд)](../football_math_analysis/04_non_euclidean/04b_hyperbolic_tactics.md#3-числовой-пример-стенд) — 1 упом.

**football_math_analysis/04_non_euclidean/04c_riemannian_state_space.md** (2):
- [Раздел4.3 — Риманова геометрия и многообразия: пространство состояний команды › (3) Числовой пример (стенд)](../football_math_analysis/04_non_euclidean/04c_riemannian_state_space.md#3-числовой-пример-стенд) — 1 упом.
- [Раздел4.3 — Риманова геометрия и многообразия: пространство состояний команды › (4) Практическое применение](../football_math_analysis/04_non_euclidean/04c_riemannian_state_space.md#4-практическое-применение) — 1 упом.

**football_math_analysis/07_pipeline_and_priorities.md** (3):
- [Раздел7 — Итог: единый аналитический пайплайн и приоритеты данных › (3) Числовой стенд-контроль: одна проверка сквозь всё](../football_math_analysis/07_pipeline_and_priorities.md#3-числовой-стенд-контроль-одна-проверка-сквозь-всё) — 1 упом.
- [Раздел7 — Итог: единый аналитический пайплайн и приоритеты данных › (4) Приоритеты по затратности данных (практический итог)](../football_math_analysis/07_pipeline_and_priorities.md#4-приоритеты-по-затратности-данных-практический-итог) — 2 упом.

**football_math_analysis/08_epv.md** (4):
- [08 — EPV (Expected Possession Value): ожидаемая ценность владения › 2. Три компонента модели](../football_math_analysis/08_epv.md#2-три-компонента-модели) — 2 упом.
- [08 — EPV (Expected Possession Value): ожидаемая ценность владения › 4. Связи с другими метриками](../football_math_analysis/08_epv.md#4-связи-с-другими-метриками) — 1 упом.
- [08 — EPV (Expected Possession Value): ожидаемая ценность владения › Куда смотреть дальше (Связанные разделы)](../football_math_analysis/08_epv.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**football_math_analysis/09_obso_off_ball_scoring_opportunity.md** (3):
- [09 — OBSO (Off-Ball Scoring Opportunity): шанс гола без мяча › 2. Формула](../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#2-формула) — 1 упом.
- [09 — OBSO (Off-Ball Scoring Opportunity): шанс гола без мяча › 4. Связи с метриками базы](../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#4-связи-с-метриками-базы) — 1 упом.
- [09 — OBSO (Off-Ball Scoring Opportunity): шанс гола без мяча › Куда смотреть дальше (Связанные разделы)](../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**football_math_analysis/README.md** (1):
- [football_math_analysis — база знаний: математика и геометрия футбола › Навигация (что где лежит)](../football_math_analysis/README.md#навигация-что-где-лежит) — 1 упом.

**game_mechanics/2.13_fluid_formations_inmatch_dynamics.md** (2):
- [13 — Динамическое взаимодействие игроков и гибкие схемы (In-Match Dynamics) › 2. Решения через связку «Атрибуты + Амплуа + Метрики»](../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#2-решения-через-связку-атрибуты-амплуа-метрики) — 1 упом.
- [13 — Динамическое взаимодействие игроков и гибкие схемы (In-Match Dynamics) › Куда смотреть дальше (Связанные разделы)](../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**game_mechanics/2.1_match_simulation.md** (2):
- [Блок2.1 — Игровой процесс и симуляция матча (Match Simulation)](../game_mechanics/2.1_match_simulation.md#блок21-игровой-процесс-и-симуляция-матча-match-simulation) — 1 упом.
- [Блок2.1 — Игровой процесс и симуляция матча (Match Simulation) › 2. Игровые сущности, параметры и состояния › 2.2 Каталог действий](../game_mechanics/2.1_match_simulation.md#22-каталог-действий) — 1 упом.

## 3. В нашем контексте (продукт)

- Аппарат — [мат01](../football_math_analysis/01_probability_and_statistics.md)
- Кандидат для модели «давления» в S3-модификаторах ([S3](../specs/simulation/S3_phase_transitions.md))

## 4. Смежные понятия

[EPV (expected possession value)](epv.md), [OBSO (off-ball scoring opportunity)](obso.md), [xG (expected goals)](xg.md)

## 5. История изменений

- **2026-12-22** — хаб создан генератором `links_audit/kb_concepts.py` (автосбор упоминаний + курация).

- **Входные зависимости (на чём базируется этот модуль):** [01_probability_and_statistics.md](../football_math_analysis/01_probability_and_statistics.md).
- **Исходящие связи (где этот модуль используется):** см. §2 — все документы с упоминаниями.
