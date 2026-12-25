---
doc_id: "00_CONCEPTS/xg"
domain: "rules"
target_product: "both"
summary: "Хаб понятия xG (expected goals): все упоминания в базе + проекция на наш продукт."
depends_on: []
last_updated: "2026-12-22"
---

# Понятие: xG (expected goals)

> **Суть документа (TL;DR):** Вероятность гола с текущей позиции/контекста удара — базовая метрика качества симуляции. Это хаб-страница для ИИ-агента: **§2 — все упоминания** понятия в базе (ссылки-указатели), **§3 — где понятие работает в нашем продукте**. Читать точечно, не перечитывая базу.

## 1. Канон и определение

Вероятность гола с текущей позиции/контекста удара — базовая метрика качества симуляции. Источник определения: [S2_xg_function.md](../specs/simulation/S2_xg_function.md), [01_probability_and_statistics.md](../football_math_analysis/01_probability_and_statistics.md).

## 2. Все упоминания в базе (144 вхождений, 48 файлов)

**00_ARCHITECT_GUIDE.md** (6):
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 4. Эстафета архитектору (чек-лист входа)](../00_ARCHITECT_GUIDE.md#4-эстафета-архитектору-чек-лист-входа) — 1 упом.
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 6. Полный реестр файлов базы (авто-генерация; обновлять при добавлении файлов — чек-лист конституции §6)](../00_ARCHITECT_GUIDE.md#6-полный-реестр-файлов-базы-авто-генерация-обновлять-при-добавлении-файлов-чек-лист-конституции-6) — 5 упом.

**00_ASSUMPTIONS_REGISTER.md** (1):
- [00 — Реестр допущений, проверок и статусов утверждений › 3. Инвентарь: где что лежит сейчас (скан2026-12-22) › 3.1 Числовые допущения `[ДОПУЩЕНИЕ]` (поимённо)](../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо) — 1 упом.

**00_GLOSSARY_AND_CONCEPT_MAP.md** (7):
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок C. Атрибуты, тактика, раздевалка](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-c-атрибуты-тактика-раздевалка) — 1 упом.
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок D. Экономика, трансферы и теневая сторона](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-d-экономика-трансферы-и-теневая-сторона) — 1 упом.
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок E. Математика и метрики](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-e-математика-и-метрики) — 4 упом.
- [00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map) › Блок H. Культура, медиа и трансляции](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-h-культура-медиа-и-трансляции) — 1 упом.

**00_KB_CHANGELOG.md** (2):
- [00 — ЖУРНАЛ ПРАВОК БАЗЫ ЗНАНИЙ (KB Changelog) › 2. Журнал](../00_KB_CHANGELOG.md#2-журнал) — 2 упом.

**00_KB_STANDARDS_AND_RULES.md** (1):
- [00 — КОНСТИТУЦИЯ БАЗЫ ЗНАНИЙ: стандарты и правила (KB Standards & Rules) › 5. Каноническая терминология, антигаллюцинации и Глоссарий › 5.1 Единый словарь](../00_KB_STANDARDS_AND_RULES.md#51-единый-словарь) — 1 упом.

**README.md** (3):
- [Слои знаний (layers) — вложенные документы расширения › Индекс документов › `philosophy_analyses/` (философские разборы — по течениям)](../README.md#philosophyanalyses-философские-разборы-по-течениям) — 2 упом.
- [Слои знаний (layers) — вложенные документы расширения › Индекс документов › `specs/simulation/` (СПЕЦИФИКАЦИИ ДВИЖКА — GAP-2)](../README.md#specssimulation-спецификации-движка-gap-2) — 1 упом.

**broadcast_our_match/23_stadium_journalists_match.md** (1):
- [Слой 23 — Съёмки нашего матча: журналисты на стадионе (Веста2:1 Гром) › 1. Версия1: текст-репортёр (пресс-ложа) **[Сценарий]**](../broadcast_our_match/23_stadium_journalists_match.md#1-версия1-текст-репортёр-пресс-ложа-сценарий) — 1 упом.

**engine_data/D3_match_history_calibration.md** (1):
- [D3 — История матчей и калибровочные цели движка › Куда смотреть дальше (Связанные разделы)](../engine_data/D3_match_history_calibration.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**football_culture/dark_side/A5_ultras_tribunes_politics.md** (2):
- [Модуль А.5 — Околофутбол, ультрас и политика трибун › 2. Хореография и ритуал (game-feel трибун)](../football_culture/dark_side/A5_ultras_tribunes_politics.md#2-хореография-и-ритуал-game-feel-трибун) — 1 упом.
- [Модуль А.5 — Околофутбол, ультрас и политика трибун › 5. Стыковки + ссылки](../football_culture/dark_side/A5_ultras_tribunes_politics.md#5-стыковки-ссылки) — 1 упом.

**football_math_analysis/00_control_stand.md** (6):
- [00 — Единый числововой стенд: А (прессинг/владение) vs Б (низкий блок/контратаки) › 1. Таблица матчей](../football_math_analysis/00_control_stand.md#1-таблица-матчей) — 1 упом.
- [00 — Единый числововой стенд: А (прессинг/владение) vs Б (низкий блок/контратаки) › 2. Агрегаты (проверка сумм)](../football_math_analysis/00_control_stand.md#2-агрегаты-проверка-сумм) — 3 упом.
- [00 — Единый числововой стенд: А (прессинг/владение) vs Б (низкий блок/контратаки) › 3. Производные данные для разделов](../football_math_analysis/00_control_stand.md#3-производные-данные-для-разделов) — 1 упом.
- [00 — Единый числововой стенд: А (прессинг/владение) vs Б (низкий блок/контратаки) › 4. Соглашения](../football_math_analysis/00_control_stand.md#4-соглашения) — 1 упом.

**football_math_analysis/01_probability_and_statistics.md** (7):
- [Раздел1 — Теория вероятностей и статистика › (2) Метрики и формулы](../football_math_analysis/01_probability_and_statistics.md#2-метрики-и-формулы) — 3 упом.
- [Раздел1 — Теория вероятностей и статистика › (4) Практическое применение](../football_math_analysis/01_probability_and_statistics.md#4-практическое-применение) — 4 упом.

**football_math_analysis/04_non_euclidean/04a_spherical_ball_geometry.md** (1):
- [Раздел4.1 — Сферическая (эллиптическая) геометрия: геометрия мяча ($S^2$) › (4) Практическое применение](../football_math_analysis/04_non_euclidean/04a_spherical_ball_geometry.md#4-практическое-применение) — 1 упом.

**football_math_analysis/05_mathematical_analysis.md** (10):
- [(шапка файла)](../football_math_analysis/05_mathematical_analysis.md) — 1 упом.
- [Раздел5 — Математический анализ: xG-поверхность, оптимизация, временные ряды](../football_math_analysis/05_mathematical_analysis.md#раздел5-математический-анализ-xg-поверхность-оптимизация-временные-ряды) — 2 упом.
- [Раздел5 — Математический анализ: xG-поверхность, оптимизация, временные ряды › (1) Математический аппарат и обоснование](../football_math_analysis/05_mathematical_analysis.md#1-математический-аппарат-и-обоснование) — 2 упом.
- [Раздел5 — Математический анализ: xG-поверхность, оптимизация, временные ряды › (2) Метрики и формулы](../football_math_analysis/05_mathematical_analysis.md#2-метрики-и-формулы) — 2 упом.
- [Раздел5 — Математический анализ: xG-поверхность, оптимизация, временные ряды › (3) Числовой пример (стенд)](../football_math_analysis/05_mathematical_analysis.md#3-числовой-пример-стенд) — 2 упом.
- [Раздел5 — Математический анализ: xG-поверхность, оптимизация, временные ряды › (4) Практическое применение](../football_math_analysis/05_mathematical_analysis.md#4-практическое-применение) — 1 упом.

**football_math_analysis/07_pipeline_and_priorities.md** (3):
- [Раздел7 — Итог: единый аналитический пайплайн и приоритеты данных › (3) Числовой стенд-контроль: одна проверка сквозь всё](../football_math_analysis/07_pipeline_and_priorities.md#3-числовой-стенд-контроль-одна-проверка-сквозь-всё) — 1 упом.
- [Раздел7 — Итог: единый аналитический пайплайн и приоритеты данных › (4) Приоритеты по затратности данных (практический итог)](../football_math_analysis/07_pipeline_and_priorities.md#4-приоритеты-по-затратности-данных-практический-итог) — 2 упом.

**football_math_analysis/08_epv.md** (3):
- [08 — EPV (Expected Possession Value): ожидаемая ценность владения › 2. Три компонента модели](../football_math_analysis/08_epv.md#2-три-компонента-модели) — 1 упом.
- [08 — EPV (Expected Possession Value): ожидаемая ценность владения › 3. Требования к данным (статус в базе)](../football_math_analysis/08_epv.md#3-требования-к-данным-статус-в-базе) — 1 упом.
- [08 — EPV (Expected Possession Value): ожидаемая ценность владения › 4. Связи с другими метриками](../football_math_analysis/08_epv.md#4-связи-с-другими-метриками) — 1 упом.

**football_math_analysis/09_obso_off_ball_scoring_opportunity.md** (5):
- [09 — OBSO (Off-Ball Scoring Opportunity): шанс гола без мяча › 1. Что это](../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#1-что-это) — 1 упом.
- [09 — OBSO (Off-Ball Scoring Opportunity): шанс гола без мяча › 2. Формула](../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#2-формула) — 1 упом.
- [09 — OBSO (Off-Ball Scoring Opportunity): шанс гола без мяча › 3. Ограничения (честно, из литературы)](../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#3-ограничения-честно-из-литературы) — 1 упом.
- [09 — OBSO (Off-Ball Scoring Opportunity): шанс гола без мяча › 4. Связи с метриками базы](../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#4-связи-с-метриками-базы) — 1 упом.
- [09 — OBSO (Off-Ball Scoring Opportunity): шанс гола без мяча › 5. Источники (внешние, проверяемые)](../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#5-источники-внешние-проверяемые) — 1 упом.

**football_math_analysis/README.md** (6):
- [football_math_analysis — база знаний: математика и геометрия футбола › Навигация (что где лежит)](../football_math_analysis/README.md#навигация-что-где-лежит) — 3 упом.
- [football_math_analysis — база знаний: математика и геометрия футбола › Сквозные соглация стенда (кратко)](../football_math_analysis/README.md#сквозные-соглация-стенда-кратко) — 3 упом.

**foundations/01_club_structure_and_ecosystem.md** (2):
- [Слой 01 — Футбольный клуб: структура, виды, управление и внешнее окружение › 3. Внутренняя структура управления: полная карта ролей › 3.5 Скаутинг и аналитика](../foundations/01_club_structure_and_ecosystem.md#35-скаутинг-и-аналитика) — 1 упом.
- [Слой 01 — Футбольный клуб: структура, виды, управление и внешнее окружение › 6. Эпистемология: как люди решают «этот игрок/клуб — топ» › 6.1 Три архетипа (по источникам2024–2026)](../foundations/01_club_structure_and_ecosystem.md#61-три-архетипа-по-источникам20242026) — 1 упом.

**game_mechanics/2.10_audio_commentary_atmosphere.md** (3):
- [2.10 — Аудио-дизайн, комментарии и атмосфера стадиона › 2. Система трибун (крауд) › 2.1 Слои и интенсивность](../game_mechanics/2.10_audio_commentary_atmosphere.md#21-слои-и-интенсивность) — 2 упом.
- [2.10 — Аудио-дизайн, комментарии и атмосфера стадиона › 4. Комментарий › 4.1 Архитектура: state-machine + банки фраз](../game_mechanics/2.10_audio_commentary_atmosphere.md#41-архитектура-state-machine-банки-фраз) — 1 упом.

**game_mechanics/2.11_match_simulation_modes.md** (1):
- [11 — Режимы симуляции матча: Прогноз vs Полный прогон движком › 1. Суть двух режимов](../game_mechanics/2.11_match_simulation_modes.md#1-суть-двух-режимов) — 1 упом.

**game_mechanics/2.12_match_time_compression.md** (1):
- [12 — Время матча: реальность vs игра (сжатие времени) › 4. Что меняется в физике и механике при сжатии](../game_mechanics/2.12_match_time_compression.md#4-что-меняется-в-физике-и-механике-при-сжатии) — 1 упом.

**game_mechanics/2.13_fluid_formations_inmatch_dynamics.md** (1):
- [13 — Динамическое взаимодействие игроков и гибкие схемы (In-Match Dynamics) › 2. Решения через связку «Атрибуты + Амплуа + Метрики»](../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#2-решения-через-связку-атрибуты-амплуа-метрики) — 1 упом.

**game_mechanics/2.14_chemistry_partnerships_soft_integration.md** (1):
- [14 — Сыгранность, футбольные связки и мягкое внедрение (Chemistry & Links) › 4. Эффект разрыва связки (Disruption)](../game_mechanics/2.14_chemistry_partnerships_soft_integration.md#4-эффект-разрыва-связки-disruption) — 1 упом.

**game_mechanics/2.1_match_simulation.md** (1):
- [Блок2.1 — Игровой процесс и симуляция матча (Match Simulation)](../game_mechanics/2.1_match_simulation.md#блок21-игровой-процесс-и-симуляция-матча-match-simulation) — 1 упом.

**game_mechanics/2.24_match_event_taxonomy.md** (1):
- [Блок 2.24 — Таксономия матчевых событий (поиск 23.12) › Куда смотреть дальше](../game_mechanics/2.24_match_event_taxonomy.md#куда-смотреть-дальше) — 1 упом.

**game_mechanics/2.26_rest_defence_transitions.md** (1):
- [Блок 2.26 — Rest-defence и переходы (backlog B-01, P0; поиск23.12) › 3. Применение (обязательная привязка)](../game_mechanics/2.26_rest_defence_transitions.md#3-применение-обязательная-привязка) — 1 упом.

**game_mechanics/2.29_set_pieces_schemes.md** (1):
- [Блок 2.29 — Стандарты: схемы угловых/штрафных (backlog B-04, P0; поиск23.12) › 1. Атака: набор схем (маленький и чёткий)](../game_mechanics/2.29_set_pieces_schemes.md#1-атака-набор-схем-маленький-и-чёткий) — 1 упом.

**game_mechanics/2.31_performance_metrics_canon.md** (11):
- [(шапка файла)](../game_mechanics/2.31_performance_metrics_canon.md) — 1 упом.
- [1. Зачем канон (B-07) › 2. Метрики (определение → формула/порог → ловушки)](../game_mechanics/2.31_performance_metrics_canon.md#2-метрики-определение-формулапорог-ловушки) — 2 упом.
- [1. Зачем канон (B-07) › 3. Пары-диагнозы (матрица интерпретации)](../game_mechanics/2.31_performance_metrics_canon.md#3-пары-диагнозы-матрица-интерпретации) — 3 упом.
- [1. Зачем канон (B-07) › 4. Шум и окна](../game_mechanics/2.31_performance_metrics_canon.md#4-шум-и-окна) — 1 упом.
- [1. Зачем канон (B-07) › 5. A-таблица (применение)](../game_mechanics/2.31_performance_metrics_canon.md#5-a-таблица-применение) — 3 упом.
- [1. Зачем канон (B-07) › Куда смотреть дальше (Связанные разделы)](../game_mechanics/2.31_performance_metrics_canon.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**game_mechanics/2.8_ux_ui_controls.md** (1):
- [2.8 — UX/UI и управление: два полюса (плотный менеджер vs чистая аркада) › 2. Полный менеджер: борьба с перегрузом › 2.3 Данные: читаемость](../game_mechanics/2.8_ux_ui_controls.md#23-данные-читаемость) — 1 упом.

**game_mechanics/coaches/2.25.20_arteta.md** (1):
- [Тренер: Микель Артета (файл20 реестра2.25) › 2. Модель](../game_mechanics/coaches/2.25.20_arteta.md#2-модель) — 1 упом.

**game_mechanics/coaches/2.25.28_slugky.md** (3):
- [(шапка файла)](../game_mechanics/coaches/2.25.28_slugky.md) — 1 упом.
- [Тренер: Леонид Слуцкий (файл28 реестра2.25) › 2. Модель](../game_mechanics/coaches/2.25.28_slugky.md#2-модель) — 1 упом.
- [Тренер: Леонид Слуцкий (файл28 реестра2.25) › 3. Применение](../game_mechanics/coaches/2.25.28_slugky.md#3-применение) — 1 упом.

**people/09_footballer_class_and_media_figures.md** (2):
- [Слой 09 — Класс футболистов: от заводского цеха к медиа-звезде — и заслужил ли он этого › 2. Заслужили ли они? Две математики **[А]** › 2.1 Спортивная «заслуженность» (голы, титулы, стабильность)](../people/09_footballer_class_and_media_figures.md#21-спортивная-заслуженность-голы-титулы-стабильность) — 1 упом.
- [Слой 09 — Класс футболистов: от заводского цеха к медиа-звезде — и заслужил ли он этого › 4. Что это меняет для проекта **[А]**](../people/09_footballer_class_and_media_figures.md#4-что-это-меняет-для-проекта-а) — 1 упом.

**people/20_scouts_typology.md** (1):
- [Слой 20 — Скауты: как находят игроков, кого ищут и почему ошибаются › 5. Для нашего проекта **[А]**](../people/20_scouts_typology.md#5-для-нашего-проекта-а) — 1 упом.

**philosophy_analyses/derrida_play_deconstruction_football.md** (1):
- [Дерида и философия игры: деконструкция футбола (и Витгенштейн с Гадамером) › Разбор футбола › 2. Деконструкция бинарностей матча](../philosophy_analyses/derrida_play_deconstruction_football.md#2-деконструкция-бинарностей-матча) — 1 упом.

**philosophy_analyses/nietzsche_will_to_power_football.md** (1):
- [Ницшеанство: воля к силе, excellence и «рабская» негативная игра › Разбор футбола › 4. «Бог мёртв» и смерть «идеальной игры»](../philosophy_analyses/nietzsche_will_to_power_football.md#4-бог-мёртв-и-смерть-идеальной-игры) — 1 упом.

**philosophy_analyses/pythagoras_numbers_geometry_football.md** (3):
- [Пифагореизм: футбол как число, геометрия и гармония › Разбор футбола › 1. Площадка — геометрия как храм чисел](../philosophy_analyses/pythagoras_numbers_geometry_football.md#1-площадка-геометрия-как-храм-чисел) — 1 упом.
- [Пифагореизм: футбол как число, геометрия и гармония › Разбор футбола › 3. Число и статистика](../philosophy_analyses/pythagoras_numbers_geometry_football.md#3-число-и-статистика) — 1 упом.
- [Пифагореизм: футбол как число, геометрия и гармония › Источники](../philosophy_analyses/pythagoras_numbers_geometry_football.md#источники) — 1 упом.

**power_economy/16_economy_football_marx_maslow.md** (1):
- [Слой 16 — Экономика футбола: марксистский разбор и пирамида Маслоу › 1. Марксистский разбор: футбол как экономический организм **[А]** › 1.1 Товар: матч как «спектакль-продукт»](../power_economy/16_economy_football_marx_maslow.md#11-товар-матч-как-спектакль-продукт) — 1 упом.

**society_media/13_media_influence.md** (2):
- [Слой 13 — Медиа: как газеты, радио, ТВ и интернет переделали футбол › 1. Хронология волн › 1.3 Телевидение (1950–90-е): образ, анализ и рождение «новой эры»](../society_media/13_media_influence.md#13-телевидение-195090-е-образ-анализ-и-рождение-новой-эры) — 1 упом.
- [Слой 13 — Медиа: как газеты, радио, ТВ и интернет переделали футбол › 2. Влияние на четыре мишени (по вашему списку) **[А]** › 2.3 На игру и механику](../society_media/13_media_influence.md#23-на-игру-и-механику) — 1 упом.

**specs/architecture/engine_architecture.md** (1):
- [Спецификация архитектуры симулятора (engine_architecture) › 1. Архитектурное решение (и почему не ECS)](../specs/architecture/engine_architecture.md#1-архитектурное-решение-и-почему-не-ecs) — 1 упом.

**specs/architecture/performance_tiers.md** (4):
- [Тиры производительности симуляции (performance_tiers) › 1. Таблица тиров](../specs/architecture/performance_tiers.md#1-таблица-тиров) — 1 упом.
- [Тиры производительности симуляции (performance_tiers) › 2. Что считать точно, а что — статистически](../specs/architecture/performance_tiers.md#2-что-считать-точно-а-что-статистически) — 3 упом.

**specs/experience/match_experience.md** (2):
- [Ощущение матча: дизайн-драматургия (match_experience) › 2. Генератор ключевых моментов (драма)](../specs/experience/match_experience.md#2-генератор-ключевых-моментов-драма) — 1 упом.
- [Ощущение матча: дизайн-драматургия (match_experience) › 3. Тайм-лайн: что видит игрок](../specs/experience/match_experience.md#3-тайм-лайн-что-видит-игрок) — 1 упом.

**specs/qa/balance_protocol.md** (2):
- [Протокол балансировки симуляцией (balance_protocol) › 2. Матрица диагностики (какой модуль виноват в FAIL)](../specs/qa/balance_protocol.md#2-матрица-диагностики-какой-модуль-виноват-в-fail) — 1 упом.
- [Протокол балансировки симуляцией (balance_protocol) › 3. Пороги приёмки (все `[ДОПУЩЕНИЕ]`, коридоры D-03)](../specs/qa/balance_protocol.md#3-пороги-приёмки-все-допущение-коридоры-d-03) — 1 упом.

**specs/qa/qa_strategy.md** (2):
- [Стратегия QA симуляции (qa_strategy)](../specs/qa/qa_strategy.md#стратегия-qa-симуляции-qastrategy) — 1 упом.
- [Стратегия QA симуляции (qa_strategy) › 1. Пирамида и что она ловит](../specs/qa/qa_strategy.md#1-пирамида-и-что-она-ловит) — 1 упом.

**specs/simulation/S1_match_loop.md** (5):
- [(шапка файла)](../specs/simulation/S1_match_loop.md) — 1 упом.
- [S1 — Главный цикл матча (match loop): спецификация › 2. Входы и выходы](../specs/simulation/S1_match_loop.md#2-входы-и-выходы) — 1 упом.
- [S1 — Главный цикл матча (match loop): спецификация › 4. Псевдокод главного цикла (сервер)](../specs/simulation/S1_match_loop.md#4-псевдокод-главного-цикла-сервер) — 1 упом.
- [S1 — Главный цикл матча (match loop): спецификация › 6. Граничные случаи](../specs/simulation/S1_match_loop.md#6-граничные-случаи) — 1 упом.
- [S1 — Главный цикл матча (match loop): спецификация › Куда смотреть дальше (Связанные разделы)](../specs/simulation/S1_match_loop.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**specs/simulation/S2_xg_function.md** (13):
- [(шапка файла)](../specs/simulation/S2_xg_function.md) — 1 упом.
- [S2 — xG-функция: спецификация](../specs/simulation/S2_xg_function.md#s2-xg-функция-спецификация) — 1 упом.
- [S2 — xG-функция: спецификация › 2. Форма модели (канон)](../specs/simulation/S2_xg_function.md#2-форма-модели-канон) — 1 упом.
- [S2 — xG-функция: спецификация › 3. Штрафной удар — отдельный класс](../specs/simulation/S2_xg_function.md#3-штрафной-удар-отдельный-класс) — 1 упом.
- [S2 — xG-функция: спецификация › 4. Согласованность с базой](../specs/simulation/S2_xg_function.md#4-согласованность-с-базой) — 3 упом.
- [S2 — xG-функция: спецификация › 5. Калибровка и верификация](../specs/simulation/S2_xg_function.md#5-калибровка-и-верификация) — 2 упом.
- [S2 — xG-функция: спецификация › 6. Антипаттерны](../specs/simulation/S2_xg_function.md#6-антипаттерны) — 3 упом.
- [S2 — xG-функция: спецификация › 7. История изменений](../specs/simulation/S2_xg_function.md#7-история-изменений) — 1 упом.

**specs/simulation/S3_phase_transitions.md** (4):
- [(шапка файла)](../specs/simulation/S3_phase_transitions.md) — 1 упом.
- [S3 — Фазовые переходы: спецификация › 3. Матрица переходов $P$ `[ДОПУЩЕНИЕ]` (D-08)](../specs/simulation/S3_phase_transitions.md#3-матрица-переходов-p-допущение-d-08) — 1 упом.
- [S3 — Фазовые переходы: спецификация › 5. Подгонка и верификация](../specs/simulation/S3_phase_transitions.md#5-подгонка-и-верификация) — 1 упом.
- [S3 — Фазовые переходы: спецификация › Куда смотреть дальше (Связанные разделы)](../specs/simulation/S3_phase_transitions.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**specs/simulation/S4_agent_decision.md** (4):
- [(шапка файла)](../specs/simulation/S4_agent_decision.md) — 1 упом.
- [S4 — Решения агентов: спецификация › 3. Действия и утилиты](../specs/simulation/S4_agent_decision.md#3-действия-и-утилиты) — 2 упом.
- [S4 — Решения агентов: спецификация › Куда смотреть дальше (Связанные разделы)](../specs/simulation/S4_agent_decision.md#куда-смотреть-дальше-связанные-разделы) — 1 упом.

**specs/ui/ui_map.md** (2):
- [Экранная карта менеджера (ui_map) › 3. Матч-дей HUD (live)](../specs/ui/ui_map.md#3-матч-дей-hud-live) — 1 упом.
- [Экранная карта менеджера (ui_map) › 4. Progressive disclosure (слои)](../specs/ui/ui_map.md#4-progressive-disclosure-слои) — 1 упом.

## 3. В нашем контексте (продукт)

- Модуль `xg_function` — [S2](../specs/simulation/S2_xg_function.md): канон logit, 6 факторов, штрафные отдельным классом
- Приёмка: ECE ≤0.05 ([Q1](../specs/qa/balance_protocol.md)) и сверка с K-целями [D3](../engine_data/D3_match_history_calibration.md)
- Фоновые лиги: λ атак = xG-плотность ([A3](../specs/architecture/performance_tiers.md))
- Pressure-фича для xG — [мат01](../football_math_analysis/01_probability_and_statistics.md)

## 4. Смежные понятия

[ECE (expected calibration error)](ece.md), [Pressure (давление прикрытия)](pressure.md), [K1–K7 (цели калибровки)](k1k7.md), [EPV (expected possession value)](epv.md)

## 5. История изменений

- **2026-12-22** — хаб создан генератором `links_audit/kb_concepts.py` (автосбор упоминаний + курация).

- **Входные зависимости (на чём базируется этот модуль):** [S2_xg_function.md](../specs/simulation/S2_xg_function.md), [01_probability_and_statistics.md](../football_math_analysis/01_probability_and_statistics.md).
- **Исходящие связи (где этот модуль используется):** см. §2 — все документы с упоминаниями.
