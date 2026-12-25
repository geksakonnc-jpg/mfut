---
doc_id: "layers.00_GLOSSARY_AND_CONCEPT_MAP"
domain: "rules"
target_product: "both"
summary: "Глоссарий-карта понятий (блоки A–I): термин → определение → Source of Truth-якорь → cross-ссылки."
concepts: ["anti_cheat", "arcade", "chaos", "chemistry", "club_archetypes", "derby", "determinism", "epv", "fatigue", "ffp", "fifty_one", "injuries", "liveops", "locker_room", "media_hype", "monetization", "obso", "offside", "penalties", "pitch_control", "poisson", "ppda", "pressing", "pressure", "referee_ai", "regens", "retention", "scouting", "server_authority", "sim", "tick", "tifo", "time_scale", "transfer", "two_loop", "ultras", "unwritten", "var", "wage", "xg"]
depends_on: ["export/layers/00_ARCHITECT_GUIDE.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Алфавитно-тематический реестр всех терминов с якорными ссылками на канон-разделы. Вторая точка входа после путеводителя.

# 00 — ГЛОССАРИЙ И КАРТА ПОНЯТИЙ (Glossary & Concept Map)

> **Назначение:** алфавитно-тематический реестр всех сущностей, метрик,
> правил и механик проекта. Ищете термин → здесь → прямая якорная ссылка
> на Source of Truth. **Читать вместе с
> [Путеводителем](./00_ARCHITECT_GUIDE.md#0-как-читать-эту-базу-3-правила)**
> (там — дерево, рубрикатор и инструкция по YAML/TL;DR/якорям).
>
> **Формат записи:** `Термин — определение` → **Source of Truth** (канон)
> → **Cross** (смежные документы). Пути — относительно `export/layers/`.

---

## Блок0. Профили продукта (канон)

- **[FULL_SIM_MANAGER](00_CONCEPTS/sim.md)** — хардкорный «Футбольный [симулятор](00_CONCEPTS/sim.md) + Менеджер»:
  глубокая симуляция (тик25 Гц), тактика, экономика, лиги и конференции,
  [раздевалка](00_CONCEPTS/locker_room.md) и теневая сторона.
  - **Source:** [Конституция → Контекст](./00_KB_STANDARDS_AND_RULES.md#1-контекст-проекта-для-чего-существует-база)
  - **Cross:** [Матрица продуктов](./00_ARCHITECT_GUIDE.md#3-матрица-разделения-на2-продукта-единая-база-два-продукта),
    [2.7 Режимы](./game_mechanics/2.7_game_modes.md#21-режимы-полный-список)
- **[ARCADE_ROBLOX](00_CONCEPTS/arcade.md)** — [аркад](00_CONCEPTS/arcade.md)ная версия для Roblox: короткие сессии,
  упрощённая физика/экономика, зрелищные способности, минимальный HUD.
  - **Source:** [Конституция → Контекст](./00_KB_STANDARDS_AND_RULES.md#1-контекст-проекта-для-чего-существует-база)
  - **Cross:** [2.8 UX/HUD](./game_mechanics/2.8_ux_ui_controls.md#3-аркада-roblox-минимализм-hud),
    [4.9–4.12 референсы](./gamedev_industry_and_competitors/4.9_roblox_anime_blue_lock.md#2-механики-удержания)
- **[CHAOS_MODE](00_CONCEPTS/chaos.md)** — сквозной [хаос-режим](00_CONCEPTS/chaos.md) [мутант](00_CONCEPTS/chaos.md)ов и [мем](00_CONCEPTS/chaos.md)ов: подключается
  поверх базового футбола **обоих** продуктов (rarity-гейт).
  - **Source:** [MUTANGOL → Сводка](../../extract/rr/docs/plan/MUTANGOL_FOOTBALL_MEMES_FINAL.md#1-сводка)
  - **Cross:** [2.7 Гейтинг](./game_mechanics/2.7_game_modes.md#64-мутантымемы-в-прогрессии-гейтинг),
    [Конституция → Контекст](./00_KB_STANDARDS_AND_RULES.md#1-контекст-проекта-для-чего-существует-база)

## Блок A. Игровые форматы и правила

- **Канон правил (RULES_AUDIT_PLAN)** — единый источник полных сводов
  правил всех форматов (IFAB, FIFA Futsal, AMF, UEFS, F3x3, BSWW, уличный,
  зимний) + реестр ruleset и источники-URL; производные слои не дублируют.
  - **Source:** [RULES_AUDIT_PLAN](../RULES_AUDIT_PLAN.md)
  - **Cross:** [2.2 Интегратор](./game_mechanics/2.2_formats_integrator.md#1-суть),
    [2.1 Судейство](./game_mechanics/2.1_match_simulation.md#23-судейство-и-стандарты)
- **IFAB /11×11** — базовый формат:105×68,2×45 «грязное» время, [офсайд](00_CONCEPTS/offside.md)
  есть, [VAR](00_CONCEPTS/var.md) на топ-уровне.
  - **Source:** [2.2 → Матрица](./game_mechanics/2.2_formats_integrator.md#2-матрица-параметров-движка-master-table)
  - **Cross:** [RULES](../RULES_AUDIT_PLAN.md#r1-чек-лист-всех-правил-аудит-что-есть-что-делать)
- **Футзал (5×5)** —40×20,2×20 чистое время,5-й фол → дабл-[пенальти](00_CONCEPTS/penalties.md),
  пас вратарю1 касание/4 шага/1 сек, борт-отражения.
  - **Source:** [2.2 → Матрица](./game_mechanics/2.2_formats_integrator.md#2-матрица-параметров-движка-master-table)
  - **Cross:** [G2 Культура](./football_culture/alt_formats_culture/G2_futsal_culture.md#2-две-школы-и-их-эстетика),
    [2.2 → Фолы](./game_mechanics/2.2_formats_integrator.md#61-матрица-фоловнаказаний-по-форматам)
- **Пляжный (BSWW)** —3×12, нет ничьих (ОТ→[пенальти](00_CONCEPTS/penalties.md)), игра верхом,
  босиком; регламент FIFA2025-26 (17 разделов).
  - **Source:** [RULES](../RULES_AUDIT_PLAN.md)
  - **Cross:** [G3 Пляж](./football_culture/alt_formats_culture/G3_beach_winter_culture.md#1-пляжный-футбол-шоу-и-карнавал),
    [2.2 → Матрица](./game_mechanics/2.2_formats_integrator.md#2-матрица-параметров-движка-master-table)
- **Зимний футбол** — оранжевый мяч, красная разметка, скольжение,
  договорные размеры; свод у организаторов.
  - **Source:** [RULES](../RULES_AUDIT_PLAN.md)
  - **Cross:** [G3 Зима](./football_culture/alt_formats_culture/G3_beach_winter_culture.md#2-зимний-футбол-суровость-и-характер)
- **Уличный / панна** — борт/клетка, панна-нокаут (проброс = очко),
  кодекс двора вместо судьи.
  - **Source:** [G1 Культура](./football_culture/alt_formats_culture/G1_street_football_culture.md#3-форматы-контейнеры)
  - **Cross:** [RULES](../RULES_AUDIT_PLAN.md), [2.1 Стандарты](./game_mechanics/2.1_match_simulation.md#23-судейство-и-стандарты)
- **[Офсайд](00_CONCEPTS/offside.md)** — активное участие в момент паса; **ВЫКЛ** для футзала,
  пляжного, мини, уличного.
  - **Source:** [2.1 → Судейство](./game_mechanics/2.1_match_simulation.md#23-судейство-и-стандарты)
  - **Cross:** [2.2 → Матрица](./game_mechanics/2.2_formats_integrator.md#2-матрица-параметров-движка-master-table)
- **Дабл-[пенальти](00_CONCEPTS/penalties.md)** — прямой удар с10 м после5-го накопленного фола
  (футзал); главный «ресурс-фол» формата.
  - **Source:** [2.2 → Фолы](./game_mechanics/2.2_formats_integrator.md#61-матрица-фоловнаказаний-по-форматам)
  - **Cross:** [G2 Фолы-ресурс](./football_culture/alt_formats_culture/G2_futsal_culture.md#3-тактические-фолы-как-ресурс)
- **Ruleset-Registry** — движок правил: `Registry.get(format_id)` →
  флаги → пересчёт производных → [аркад](00_CONCEPTS/arcade.md)ный слой-оверрайды.
  - **Source:** [2.2 → Мультиформатность](./game_mechanics/2.2_formats_integrator.md#3-мультиформатность-в-одном-движке)
  - **Cross:** [2.9 Валидация](./game_mechanics/2.9_worldgen_schedules_bg_sim.md#25-валидация-расписания-инварианты-чек-лист)

- **[Сжатие времени](00_CONCEPTS/time_scale.md) матча (Time compression)** — отношение реального
  времени матча к игровому ($k_{time}=T_{real}/T_{game}$): дефолты EA FC
  **6'/тайм (12' матч)**, eFootball **5'/тайм**; плотность голов растёт в k раз.
  - **Source:** [2.12 → Время матча](./game_mechanics/2.12_match_time_compression.md#1-реальные-цифры-длительности)
  - **Cross:** [2.15 Временные множители](./game_mechanics/2.15_balance_constants_tables.md#3-временные-множители)
- **Режим прогноза (Fast-Sim) vs Полный прогон (Full-Tick)** — считать
  матч вероятностно (миллисекунды, фон, лиги) или тика в [тик](00_CONCEPTS/tick.md) с физикой
  (матч игрока, реплеи).
  - **Source:** [2.11 → Режимы](./game_mechanics/2.11_match_simulation_modes.md#1-суть-двух-режимов)
  - **Cross:** [2.9 quick-sim](./game_mechanics/2.9_worldgen_schedules_bg_sim.md#41-двухслойная-модель-quick-sim-vs-full-tick)

## Блок B. Физика, мяч и движок матча

- **Tick-модель** — цикл `состояние → решение ИИ → физика → событие`;
  физика60–120 Гц, решения ИИ5–20 Гц, тактика0,1–1 Гц.
  - **Source:** [2.1 → Суть](./game_mechanics/2.1_match_simulation.md#1-суть-механики)
  - **Cross:** [2.9 Тикрейты](./game_mechanics/2.9_worldgen_schedules_bg_sim.md#43-бюджеты-кадра-и-памяти)
- **Surface presets (поверхности)** — $\mu_s, e, c_r$ по покрытиям:
  газон/мокрый/паркет/песок/снег/улица + погодные модификаторы.
  - **Source:** [2.1 → Среда](./game_mechanics/2.1_match_simulation.md#21-среда-и-поверхность-surface-model)
  - **Cross:** [2.10 Звуки покрытий](./game_mechanics/2.10_audio_commentary_atmosphere.md#3-звуки-ударов-и-покрытий),
    [RULES Мячи](../RULES_AUDIT_PLAN.md)
- **P_success (фактор успеха действия)** — сигмоида от skill/fatigue/
  [pressure](00_CONCEPTS/pressure.md)/morale/difficulty; ошибки = $1-P_{success}$.
  - **Source:** [2.1 → Действия](./game_mechanics/2.1_match_simulation.md#22-каталог-действий)
  - **Cross:** [2.3 Атрибуты](./game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог),
    [2.1 → Мутанты](./game_mechanics/2.1_match_simulation.md#5-точки-стыковки-с-мутантамимемами-ссылки)
- **Сетевая физика / [сервер-авторитет](00_CONCEPTS/server_authority.md)** — сервер считает мяч и события,
  клиент — только своё тело (prediction + reconciliation + интерполяция);
  лаг-компенсация удара; чек-лист пинг-тестов.
  - **Source:** [2.1 → Сетевая физика](./game_mechanics/2.1_match_simulation.md#6-сетевая-физика-мяча-и-авторитет-сервера-этап1-обогащение)
  - **Cross:** [4.13 §6](./gamedev_industry_and_competitors/4.13_anti_patterns.md#6-рассинхрон-мяча-в-мультиплеере-особенно-roblox),
    [4.5 Сервер-авторитет](./gamedev_industry_and_competitors/4.5_indie_physics_soccer.md#22-сетевая-архитектура-сервер-авторитет),
    [4.1 Сетевой код](./gamedev_industry_and_competitors/4.1_aaa_ea_sports_fc.md#22-сетевой-код-22-игрока-online)
- **[Pitch Control](00_CONCEPTS/pitch_control.md)** — вероятность контроля зоны игроком (геометрия
  дистанций/скоростей); источник $[pressure](00_CONCEPTS/pressure.md)$ в P_success.
  - **Source:** [мат03 → Метрики](./football_math_analysis/03_euclidean_geometry.md#2-метрики-и-формулы)
  - **Cross:** [2.1 Давление](./game_mechanics/2.1_match_simulation.md#22-каталог-действий)
- **Эффект Магнуса** — $\vec F\propto\vec\omega\times\vec v$:
  подкрутка → изгиб траектории (физика, не кривая анимации).
  - **Source:** [мат04a → Метрики](./football_math_analysis/04_non_euclidean/04a_spherical_ball_geometry.md#2-метрики-и-формулы)
  - **Cross:** [4.5 Честная физика](./gamedev_industry_and_competitors/4.5_indie_physics_soccer.md#21-без-рельсовых-анимаций)
- **Честная физика (contact model)** — мяч = rigid body, удар = импульс
  в точке контакта; дриблинг = spring-damper, не магнит.
  - **Source:** [4.5 → Эталоны](./gamedev_industry_and_competitors/4.5_indie_physics_soccer.md#1-три-эталона)
  - **Cross:** [2.1 Действия](./game_mechanics/2.1_match_simulation.md#22-каталог-действий),
    [4.2 eFootball-вес](./gamedev_industry_and_competitors/4.2_aaa_efootball.md#21-физика-мяча-как-независимого-твёрдого-тела)
- **[ИИ-судья](00_CONCEPTS/referee_ai.md)** — восприятие-конусы → $P(foul)$ по шкале формата →
  эскалация карточек; [VAR](00_CONCEPTS/var.md)-ревью-окно; bias-настройка «домашнего судейства».
  - **Source:** [2.2 → ИИ-судья](./game_mechanics/2.2_formats_integrator.md#63-ии-судья-архитектура-решений)
  - **Cross:** [A2 Коррупция](./football_culture/dark_side/A2_corruption_federation_referees.md#2-судейская-предвзятость-и-давление)

- **[Сервер-авторитет](00_CONCEPTS/server_authority.md) (Server-Authoritative)** — положение мяча и мир
  определяет только сервер: клиент шлёт ввод, чужих игроков интерполирует;
  движение игрока — prediction + серверная ревалидация.
  - **Source:** [2.1 §6 → Сетевая физика](./game_mechanics/2.1_match_simulation.md#6-сетевая-физика-мяча-и-авторитет-сервера-этап1-обогащение)
  - **Cross:** [2.16 → Мультиплеер](./game_mechanics/2.16_netcode_multiplayer_sim_loops.md#1-сервер-авторитет-и-интерполяция)
- **[Двухконтурн](00_CONCEPTS/two_loop.md)ый движок** — контур1: полный такт **25 Гц** (матч игрока);
  контур2: fast-sim (миллисекунды, десятки фоновых матчей, what-if).
  - **Source:** [2.16 → Контуры](./game_mechanics/2.16_netcode_multiplayer_sim_loops.md#2-двухконтурный-движок-полный-такт-и-быстрый-фон)
  - **Cross:** [2.11 Режимы](./game_mechanics/2.11_match_simulation_modes.md#1-суть-двух-режимов)

## Блок C. Атрибуты, тактика, раздевалка

- **Система характеристик** — полный каталог атрибутов (skill-ветки
  действий + физиология); старт-диапазоны и потолки.
  - **Source:** [2.3 → Характеристики](./game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог)
  - **Cross:** [2.1 P_success](./game_mechanics/2.1_match_simulation.md#22-каталог-действий)
- **Роли/позиции** — функциональные роли поверх амплуа (кто что делает
  в фазах без мяча/с мячом).
  - **Source:** [2.3 → Позиции](./game_mechanics/2.3_players_attributes_roles.md#22-позиции-и-роли)
  - **Cross:** [2.4 Тактический конструктор](./game_mechanics/2.4_tactics_schemes_staff.md#21-тактический-конструктор)
- **[Усталост](00_CONCEPTS/fatigue.md)ь / [травм](00_CONCEPTS/injuries.md)ы** — $F$-модель (мгновенная/хроническая),
  [реген](00_CONCEPTS/regens.md)ерация, риск [травм](00_CONCEPTS/injuries.md)ы по нагрузке.
  - **Source:** [2.3 → Физиология](./game_mechanics/2.3_players_attributes_roles.md#23-физиология-усталость-травмы)
  - **Cross:** [07 Медицина](./people/07_medicine_block.md#2-допинг-короткий-боев)
- **Развитие/академия** — возрастная кривая, потенциал, [реген](00_CONCEPTS/regens.md)еры,
  «второй сезон»-синдром.
  - **Source:** [2.3 → Возраст](./game_mechanics/2.3_players_attributes_roles.md#24-возраст-академия-развитие)
  - **Cross:** [B3 Психика](./football_culture/locker_room/B3_player_coach_psychology.md#1-синдромы-и-состояния-каталог)
- **Тактический конструктор** — фазы игры, схемы, [прессинг](00_CONCEPTS/pressing.md)-триггеры,
  установки по сопернику.
  - **Source:** [2.4 → Конструктор](./game_mechanics/2.4_tactics_schemes_staff.md#21-тактический-конструктор)
  - **Cross:** [2.4 → ИИ соперников](./game_mechanics/2.4_tactics_schemes_staff.md#22-персонал-клуба-и-ии-соперников)
- **Штаб/персонал** — роли (тренер вратарей, фитнес, аналитик) →
  модификаторы тренировок/матчей.
  - **Source:** [2.4 → Персонал](./game_mechanics/2.4_tactics_schemes_staff.md#22-персонал-клуба-и-ии-соперников)
  - **Cross:** [19 Тренеры](./people/19_coaches_typology.md#1-шесть-тренерских-типов-типология-по-стилю)
- **[Раздевалка](00_CONCEPTS/locker_room.md) (анатомия)** — кланы, капитан-«дядька», посвящение,
  «слив тренера», эффект нового тренера3–5 туров.
  - **Source:** [B2 → Динамика](./football_culture/locker_room/B2_locker_room_anatomy.md#23-динамика-сливы-эффекты)
  - **Cross:** [2.5 Психология](./game_mechanics/2.5_club_management_economy_atmosphere.md#23-психология-раздевалка-медиа),
    [4.3 FM-диалоги](./gamedev_industry_and_competitors/4.3_aaa_football_manager.md#3-главные-боли-fm-anti-patterns-в-чистом-виде)
- **[Неписаные правила](00_CONCEPTS/unwritten.md)** — фэйр-плей-код vs «грязный» код (тактфолы,
  сушка, нырки); кара не свистком, а репутацией.
  - **Source:** [B1 → Каталог](./football_culture/locker_room/B1_unwritten_rules_code.md#2-каталог-неписаных-правил)
  - **Cross:** [15 Философия](./foundations/15_philosophy_of_football.md#1-игра-против-серьёзности-хуизинга-и-магический-круг)
- **Психика игрока/тренера** — синдромы: второй сезон, звёздная
  болезнь, страх [пенальти](00_CONCEPTS/penalties.md), выгорание; модель влияния на поле.
  - **Source:** [B3 → Синдромы](./football_culture/locker_room/B3_player_coach_psychology.md#1-синдромы-и-состояния-каталог)
  - **Cross:** [B3 → Формула](./football_culture/locker_room/B3_player_coach_psychology.md#3-модель-влияния-на-поле-формула)

- **Fluid Formations (гибкие схемы)** — расстановка как набор состояний
  по4 фазам: владение4-3-3→3-2-5 (инвертированный фулбек),6-секундный
  контр[прессинг](00_CONCEPTS/pressing.md), низкий блок4-4-2/5-3-2, переходы по зонам роста xT.
  - **Source:** [2.13 → Динамика поля](./game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#1-гибкие-схемы-фазовый-морфинг-fluid-formations)
  - **Cross:** [2.4 Конструктор](./game_mechanics/2.4_tactics_schemes_staff.md#21-тактический-конструктор)
- **[Сыгранность](00_CONCEPTS/chemistry.md) (Chemistry / Partnerships)** — согласованность дуэтов и
  треугольников, играющих рядом: растёт от совместных минут и стабильности
  схемы; снижает задержку решений → рост [PPDA](00_CONCEPTS/ppda.md)/xT/Packing.
  - **Source:** [2.14 → Сыгранность](./game_mechanics/2.14_chemistry_partnerships_soft_integration.md#1-что-такое-сыгранность)
  - **Cross:** [2.15 Константы](./game_mechanics/2.15_balance_constants_tables.md#2-формулы-атрибуты-усталость-сыгранность)
- **Разрыв связки (Disruption)** — потеря ключевого партнёра или резкая
  смена тактики: тактический рассинхрон «на память», падение морали и
  xA/[xG](00_CONCEPTS/xg.md) зависимых игроков.
  - **Source:** [2.14 §4](./game_mechanics/2.14_chemistry_partnerships_soft_integration.md#4-эффект-разрыва-связки-disruption)
  - **Cross:** [2.5 Трансферы](./game_mechanics/2.5_club_management_economy_atmosphere.md#21-трансферы-скаутинг-контракты)
- **Soft Integration (мягкое внедрение)** — протоколы без шока результата:
  ротация в концовках, предсезонные тренировки связок, менторство
  ветерана, подбор новичка по совместимости.
  - **Source:** [2.14 §5](./game_mechanics/2.14_chemistry_partnerships_soft_integration.md#5-мягкое-внедрение-soft-integration-protocols)
  - **Cross:** [B1 Раздевалка](./football_culture/locker_room/B1_unwritten_rules_code.md#4-симуляторный-смысл)

## Блок D. Экономика, трансферы и теневая сторона

- **[Трансфер](00_CONCEPTS/transfer.md)ный цикл** — [скаутинг](00_CONCEPTS/scouting.md) → оценка → переговоры → контракт;
  ключевые цены и окна.
  - **Source:** [2.5 → Трансферы](./game_mechanics/2.5_club_management_economy_atmosphere.md#21-трансферы-скаутинг-контракты)
  - **Cross:** [09 Класс игроков](./people/09_footballer_class_and_media_figures.md#2-заслужили-ли-они-две-математики-а)
- **Финансы клуба** — доходы/расходы, [зарплат](00_CONCEPTS/wage.md)ный потолок, [FFP](00_CONCEPTS/ffp.md)-окна.
  - **Source:** [2.5 → Финансы](./game_mechanics/2.5_club_management_economy_atmosphere.md#22-финансы-и-инфраструктура)
  - **Cross:** [16 Экономика](./power_economy/16_economy_football_marx_maslow.md#3-три-другие-экономические-теории-дополнение-к-марксу)
- **[Архетип](00_CONCEPTS/club_archetypes.md)ы клубов** — донор-инкубатор, мешок,[50+1](00_CONCEPTS/fifty_one.md), клуб-лифт,
  любительский/медийный (жизненные циклы).
  - **Source:** [V1 → Архетипы](./football_culture/business/V1_club_business_archetypes.md#1-пять-архетипов-жизненные-циклы)
  - **Cross:** [05 Крахи](./world_map/05_boom_bust_cases.md#1-таксономия-владельцев-зачем-они-покупают-клуб),
    [2.5 Финансы](./game_mechanics/2.5_club_management_economy_atmosphere.md#22-финансы-и-инфраструктура)
- **Договорняки/беттинг** — организация фиксации, spot-fixing
  ([пенальти](00_CONCEPTS/penalties.md)/красные/угловые), синдикаты, Sportradar/Federbet-детекция.
  - **Source:** [A1 → Механизмы](./football_culture/dark_side/A1_match_fixing_betting.md#1-как-организуются-договорняки)
  - **Cross:** [A1 → Санкции](./football_culture/dark_side/A1_match_fixing_betting.md#3-детекция-и-санкции),
    [2.7 Режимы-кариера](./game_mechanics/2.7_game_modes.md#21-режимы-полный-список)
- **Коррупция/судейство** — откаты за ТВ-права и выборы, домашнее
  судейство, Ферги-тайм, Кальчополи/Негрейра.
  - **Source:** [A2 → Откаты](./football_culture/dark_side/A2_corruption_federation_referees.md#1-откаты-при-выборах-и-распределении-прав)
  - **Cross:** [2.2 bias](./game_mechanics/2.2_formats_integrator.md#62-домашнее-судейство-как-настройка-реалистика)
- **Теневые [трансфер](00_CONCEPTS/transfer.md)ы** — двойные комиссии, TPO, фиктивные [трансфер](00_CONCEPTS/transfer.md)ы,
  обход [FFP](00_CONCEPTS/ffp.md), шантаж истекающими контрактами.
  - **Source:** [A3 → Агентские войны](./football_culture/dark_side/A3_shadow_transfers_agents.md#1-агентские-войны-и-серые-комиссии)
  - **Cross:** [A3 → FFP](./football_culture/dark_side/A3_shadow_transfers_agents.md#2-фиктивные-трансферы-и-обход-ffp),
    [05 Падения](./world_map/05_boom_bust_cases.md#2-падения-хронологии)
- **Допинг/фармакология** — ЭПО/кровяные/стимуляторы, TUE, ВАДА,
  ранний закат после «ускорения».
  - **Source:** [A4 → Регуляция](./football_culture/dark_side/A4_doping_pharmacology.md#2-регуляция-вада-tue-допинг-офицеры)
  - **Cross:** [07 Медицина](./people/07_medicine_block.md#4-что-медицина-изменила-в-самой-игре-а)
- **[Ультрас](00_CONCEPTS/ultras.md)/трибуны** — иерархия, перфомансы, «12-й игрок» ([xG](00_CONCEPTS/xg.md)-буст),
  договорные драки фирм, расизм-фильтр.
  - **Source:** [A5 → Иерархия](./football_culture/dark_side/A5_ultras_tribunes_politics.md#1-иерархия-фанатских-движений)
  - **Cross:** [04 Фаны](./society_media/04_fans_emotions_society.md#2-фан-движения-от-трибун-к-политике),
    [2.10 Кричалки](./game_mechanics/2.10_audio_commentary_atmosphere.md#23-кричалки-ультрас)
- **Спонсоры/корпорации** — беттинг-уход2026/27, Adidas–Nike-дуополия,
  MCO/PE-фонды над клубами.
  - **Source:** [17 Беттинг](./power_economy/17_sponsors.md#3-беттинг-большой-уход-кейс-регулятора)
  - **Cross:** [18 MCO](./power_economy/18_sports_corporations.md#4-конгломераты-владельцев-mco-pe-фонды-стратегии)
- **Крахи клубов** — «сахарный папа» (Анжи), пирамиды-души (Leeds),
  смерть с материнской компанией (Parma/Leeds-тип).
  - **Source:** [05 → Падения](./world_map/05_boom_bust_cases.md#2-падения-хронологии)
  - **Cross:** [05 → Таблицы](./world_map/05_boom_bust_cases.md#4-сводные-таблицы-для-моделирования),
    [11 По странам](./world_map/11_clubs_boom_bust_by_country.md#7-сводная-таблица-генов-падений-по-странам-а)

- **Spot-fixing** — фиксация **отдельного события** матча ([пенальти](00_CONCEPTS/penalties.md)/
  красная/угловый/тотал) вместо всего исхода.
  - **Source:** [A1 → Механизмы ставок](./football_culture/dark_side/A1_match_fixing_betting.md#2-механизмы-и-продукты-ставок)
  - **Cross:** [A1 → Санкции](./football_culture/dark_side/A1_match_fixing_betting.md#3-детекция-и-санкции)
- **[FFP](00_CONCEPTS/ffp.md) (финансовый fair play)** — лимиты на соотношение расходов и
  доходов клуба; обход через фиктивные [трансфер](00_CONCEPTS/transfer.md)ы/завышенные спонсорства.
  - **Source:** [A3 → Обход FFP](./football_culture/dark_side/A3_shadow_transfers_agents.md#2-фиктивные-трансферы-и-обход-ffp)
  - **Cross:** [2.5 Финансы](./game_mechanics/2.5_club_management_economy_atmosphere.md#22-финансы-и-инфраструктура)
- **TPO (Third-Party Ownership)** — права на игрока принадлежат
  третьей стороне (фонду/инвестору); запрещено/ограничено во многих
  юрисдикциях, серая зона рынка.
  - **Source:** [A3 → Агентские войны](./football_culture/dark_side/A3_shadow_transfers_agents.md#1-агентские-войны-и-серые-комиссии)
  - **Cross:** [A3 → FFP](./football_culture/dark_side/A3_shadow_transfers_agents.md#2-фиктивные-трансферы-и-обход-ffp)
- **TUE (терапевтическое разрешение)** — легальное разрешение на
  запрещённое вещество по медицинским показаниям; слой над ВАДА-контролем.
  - **Source:** [A4 → Регуляция](./football_culture/dark_side/A4_doping_pharmacology.md#2-регуляция-вада-tue-допинг-офицеры)
  - **Cross:** [07 Медицина](./people/07_medicine_block.md#2-допинг-короткий-боев)
- **Ферги-тайм** — синдром компенсируемого времени «на стороне гранда»:
  психологическое давление на судью → добавленные/списанные минуты.
  - **Source:** [A2 → Предвзятость](./football_culture/dark_side/A2_corruption_federation_referees.md#2-судейская-предвзятость-и-давление)
  - **Cross:** [2.2 ИИ-судья](./game_mechanics/2.2_formats_integrator.md#63-ии-судья-архитектура-решений)
- **Кальчополи (Calciopoli,2006)** — скандал теле-договорённостей
  судей с клубами Серии А; [архетип](00_CONCEPTS/club_archetypes.md) системной коррупции чемпионата.
  - **Source:** [A2](./football_culture/dark_side/A2_corruption_federation_referees.md)
  - **Cross:** [05 Падения](./world_map/05_boom_bust_cases.md#2-падения-хронологии)

- **PSR (Profitability and Sustainability Rules)** — финансовые правила
  АПЛ до2025/26: убыток ≤£105 млн за3 года; заменены SCR/SSR с2026/27
  (голосование21.11.2025,14:6).
  - **Source:** [13 → АПЛ](./world_map/13_premier_league_regulations.md#2-финансовые-правила-psr-и-scr)
  - **Cross:** [2.5 Трансферы](./game_mechanics/2.5_club_management_economy_atmosphere.md#21-трансферы-скаутинг-контракты)
- **SCR (Squad Cost Ratio)** — затраты на состав ÷ футбольный доход:
  УЕФА **70%** (с2025/26), АПЛ **85%** (+30 п.п. разрешение; красная
  зона >115% → санкции).
  - **Source:** [13 → АПЛ](./world_map/13_premier_league_regulations.md#2-финансовые-правила-psr-и-scr)
  - **Cross:** [15 → UEFA](./world_map/15_conederation_tournaments.md#1-uefa-финансовая-устойчивость-и-лч)
- **LCPD (Límite de Coste de Plantilla Deportiva)** — индивидуальный
  лимит состава клуба Ла Лиги ([зарплат](00_CONCEPTS/wage.md)ы+соцвзносы+агентские+амортизация);
  проверка до регистрации; режимы1:1 (в лимите) и доли реинвестиции.
  - **Source:** [14 → Ла Лига](./world_map/14_la_liga_regulations.md#1-лимит-стоимости-состава-lcpd)
  - **Cross:** [13 → АПЛ](./world_map/13_premier_league_regulations.md#2-финансовые-правила-psr-и-scr)

## Блок E. Математика и метрики

- **Единый стенд (А vs Б)** — контрольные агрегаты5 матчей
  (очки/голы/[xG](00_CONCEPTS/xg.md)/владение/[PPDA](00_CONCEPTS/ppda.md)) для проверки всех формул.
  - **Source:** [мат00 → Таблица](./football_math_analysis/00_control_stand.md#1-таблица-матчей)
  - **Cross:** [мат00 → Агрегаты](./football_math_analysis/00_control_stand.md#2-агрегаты-проверка-сумм)
- **[Пуассон](00_CONCEPTS/poisson.md)-модель счёта** — $\lambda$-темп → $P(k)$ голов; независимые
  головые потоки по половинам.
  - **Source:** [мат01 → Метрики](./football_math_analysis/01_probability_and_statistics.md#2-метрики-и-формулы)
  - **Cross:** [2.9 quick-sim](./game_mechanics/2.9_worldgen_schedules_bg_sim.md#41-двухслойная-модель-quick-sim-vs-full-tick)
- **[xG](00_CONCEPTS/xg.md) / PSxG / xT** — [ожидаемые голы](00_CONCEPTS/xg.md)/после-сейв/угроза; поверхность
  [xG](00_CONCEPTS/xg.md)-вероятности по геометрии удара.
  - **Source:** [мат05 → Метрики](./football_math_analysis/05_mathematical_analysis.md#2-метрики-и-формулы)
  - **Cross:** [RULES Метрики-план](../RULES_AUDIT_PLAN.md)
- **[PPDA](00_CONCEPTS/ppda.md)** — пропущенные действия-[прессинг](00_CONCEPTS/pressing.md)а на оборонительное действие
  (интенсивность [прессинг](00_CONCEPTS/pressing.md)а); в стенде8,16 vs16,26.
  - **Source:** [мат01 → Метрики](./football_math_analysis/01_probability_and_statistics.md#2-метрики-и-формулы)
  - **Cross:** [мат00 Стенд](./football_math_analysis/00_control_stand.md#3-производные-данные-для-разделов)
- **Графы/PageRank** — «кто через кого атакует»: эволюция пасов →
  PageRank-центральность игроков.
  - **Source:** [мат02 → Метрики](./football_math_analysis/02_graph_theory.md#2-метрики-и-формулы)
  - **Cross:** [2.4 ИИ](./game_mechanics/2.4_tactics_schemes_staff.md#22-персонал-клуба-и-ии-соперников)
- **Теория игр: [пенальти](00_CONCEPTS/penalties.md)** — равновесие Нэша-микш, q*-точка битья
  (0,39/0,22/0,39), аутдрафтинг.
  - **Source:** [мат06 → Метрики](./football_math_analysis/06_game_theory.md#2-метрики-и-формулы)
  - **Cross:** [16 Поведенческая](./power_economy/16_economy_football_marx_maslow.md#31-теория-игр-palacios-huerta-beautiful-game-theory)
- **Неелидова/нелинейная геометрия (S²/H²/M)** — мяч на сфере,
  тактика в гиперболике, состояние команды на римановом многообразии.
  - **Source:** [мат04a](./football_math_analysis/04_non_euclidean/04a_spherical_ball_geometry.md#2-метрики-и-формулы)
  - **Cross:** [мат04b](./football_math_analysis/04_non_euclidean/04b_hyperbolic_tactics.md#2-метрики-и-формулы),
    [мат04c](./football_math_analysis/04_non_euclidean/04c_riemannian_state_space.md#2-метрики-и-формулы)
- **Аналитический пайплайн** — приоритеты данных: L1 event → L2 CV →
  L3 трекинг (что доступно и когда).
  - **Source:** [мат07 → Приоритеты](./football_math_analysis/07_pipeline_and_priorities.md#4-приоритеты-по-затратности-данных-практический-итог)
  - **Cross:** [мат README](./football_math_analysis/README.md#навигация-что-где-лежит)

- **xA (expected assists)** — [xG](00_CONCEPTS/xg.md) **финальной передачи**: креативность
  без зависимости от финишера.
  - **Source:** [мат01 → Метрики](./football_math_analysis/01_probability_and_statistics.md#2-метрики-и-формулы)
  - **Cross:** [RULES → Модуль статистики](../RULES_AUDIT_PLAN.md) (канон-таблица метрик)
- **xT (expected threat)** — прирост **угрозы** позиции от действия;
  веса графа и вклад в очки ($w_{ij}=\sum xT$).
  - **Source:** [мат02 → Метрики](./football_math_analysis/02_graph_theory.md#2-метрики-и-формулы)
  - **Cross:** [2.5 Оценка игрока](./game_mechanics/2.5_club_management_economy_atmosphere.md#21-трансферы-скаутинг-контракты)
- **VAEP (value of actions above expected)** — ценность действий выше
  ожидаемой: вклад действия в вероятность очка; в оценке [трансфер](00_CONCEPTS/transfer.md)ов
  $V=f(age,\ potential,\ VAEP/xT,\dots)$.
  - **Source:** [2.5 → Трансферы](./game_mechanics/2.5_club_management_economy_atmosphere.md#21-трансферы-скаутинг-контракты)
  - **Cross:** [2.3 Ссылки](./game_mechanics/2.3_players_attributes_roles.md#5-стыковки-с-мутантамимемами-ссылки)
- **[EPV](00_CONCEPTS/epv.md) (expected possession value)** — ожидаемая ценность владения:
  $\mathbb{E}[G\mid\mathcal{T}_t]$ — вероятность гола для текущего
  владения в каждой точке поля; [Pitch Control](00_CONCEPTS/pitch_control.md) × ценность позиции ×
  модели действий (Fernández-Bornn-Cervone,2018–2020); требует трекинг.
  - **Source:** [мат08 → EPV](./football_math_analysis/08_epv.md#1-что-это)
  - **Cross:** [мат09 OBSO](./football_math_analysis/09_obso_off_ball_scoring_opportunity.md#1-что-это),
    [мат07 Пайплайн](./football_math_analysis/07_pipeline_and_priorities.md#4-приоритеты-по-затратности-данных-практический-итог)
- **[OBSO](00_CONCEPTS/obso.md) (off-ball scoring opportunity)** — шанс гола при следующем
  событии для офф-балл позиций (Spearman,2018): score × PPCF × transition,
  сумма по полю для каждого атакующего на каждый кадр трекинга.
  - **Source:** [мат09 → OBSO](./football_math_analysis/09_obso_off_ball_scoring_opportunity.md#1-что-это)
  - **Cross:** [мат08 EPV](./football_math_analysis/08_epv.md#4-связи-с-другими-метриками),
    [мат03 Pitch Control](./football_math_analysis/03_euclidean_geometry.md#2-метрики-и-формулы)
- **Packing (IMPECT)** — «вывод соперников из игры» пасом: сколько
  игроков вычеркнуто передачей; продаётся как модель (IMPECT),
  упомянут в слоях01/08.
  - **Source:** [01 → Внешний слой](./foundations/01_club_structure_and_ecosystem.md#52-статистические-компании-и-внешняя-аналитика)
  - **Cross:** [08 Data-led](./people/08_coaching_art_development.md#1-тренерское-искусство-эпохи-тактики-и-методов)

## Блок F. Геймдев, конкуренты и антипаттерны

- **EA Sports FC** — эталон массового [симулятор](00_CONCEPTS/sim.md)а: HyperMotion/Motion
  Matching, сервер-предсказание, Ultimate Team-[монетизац](00_CONCEPTS/monetization.md)ия.
  - **Source:** [4.1 → Технологии](./gamedev_industry_and_competitors/4.1_aaa_ea_sports_fc.md#2-технологии-что-копироватьизбегать)
  - **Cross:** [4.1 UT](./gamedev_industry_and_competitors/4.1_aaa_ea_sports_fc.md#23-мета-гейм-ultimate-team-монетизация)
- **eFootball/PES** — физика мяча-твёрдого тела, Player ID; провал
  UE-запуска2022 (сырость/нет режимов при F2P).
  - **Source:** [4.2 → Провал](./gamedev_industry_and_competitors/4.2_aaa_efootball.md#3-провал-запуска-efootball2022-кейс-изучение)
  - **Cross:** [4.2 → Физика](./gamedev_industry_and_competitors/4.2_aaa_efootball.md#21-физика-мяча-как-независимого-твёрдого-тела)
- **Football Manager** — вероятностные деревья решений,500к+ БД/[реген](00_CONCEPTS/regens.md)ы;
  боли: чит-мета, кривые диалоги, микроменеджмент.
  - **Source:** [4.3 → Движок](./gamedev_industry_and_competitors/4.3_aaa_football_manager.md#2-устройство-движка)
  - **Cross:** [4.3 → Боли](./gamedev_industry_and_competitors/4.3_aaa_football_manager.md#3-главные-боли-fm-anti-patterns-в-чистом-виде)
- **Rematch** —5×5 от третьего лица, один игрок=одно тело, без
  фолов/[офсайд](00_CONCEPTS/offside.md)а, паркур/комбо.
  - **Source:** [4.4 → Механики](./gamedev_industry_and_competitors/4.4_indie_rematch.md#2-механики-что-уникально)
  - **Cross:** [2.7 Режимы](./game_mechanics/2.7_game_modes.md#21-режимы-полный-список)
- **Rocket League / PSO / Supraball** — эталоны «честной физики»:
  импульс-контакт, [сервер-авторитет](00_CONCEPTS/server_authority.md) против читов.
  - **Source:** [4.5 → Три эталона](./gamedev_industry_and_competitors/4.5_indie_physics_soccer.md#1-три-эталона)
  - **Cross:** [4.5 → Сеть](./gamedev_industry_and_competitors/4.5_indie_physics_soccer.md#22-сетевая-архитектура-сервер-авторитет)
- **[Аркад](00_CONCEPTS/arcade.md)а-классика (Sociable/Kopanito/Street/Volta)** — комбо-финты,
  суперудары, борт-отражения, juice.
  - **Source:** [4.6 → Каталог](./gamedev_industry_and_competitors/4.6_indie_arcade_classics.md#1-каталог-аркадных-референсов)
  - **Cross:** [2.8 Джус](./game_mechanics/2.8_ux_ui_controls.md#32-джус-и-обратная-связь)
- **Мобильные матч-игры (FC Mobile/DLS)** — стик+свайпы, короткие
  сессии, гача; DLS = баланс матч+стройка клуба.
  - **Source:** [4.7 → Управление-выводы](./gamedev_industry_and_competitors/4.7_mobile_match_games.md#3-управление-выводы-для-проектирования)
  - **Cross:** [2.8 Тачскрин](./game_mechanics/2.8_ux_ui_controls.md#43-тачскрин-мобильный-roblox)
- **Мобильные менеджеры (Top Eleven/OSM/Score! Hero)** —10-15 мин/день,
  асинхронные матчи, эпизодическая нарратив-карьера.
  - **Source:** [4.8 → Синтез](./gamedev_industry_and_competitors/4.8_mobile_managers_narrative.md#3-синтез-для-наших-режимов)
  - **Cross:** [2.7 Режимы](./game_mechanics/2.7_game_modes.md#21-режимы-полный-список)
- **Blue Lock-хиты Roblox** — Flow/awakening, гача-стили, вирусные
  вау-голы; редкость-гейт.
  - **Source:** [4.9 → Механики удержания](./gamedev_industry_and_competitors/4.9_roblox_anime_blue_lock.md#2-механики-удержания)
  - **Cross:** [MUTANGOL Сводка](../../extract/rr/docs/plan/MUTANGOL_FOOTBALL_MEMES_FINAL.md#1-сводка)
- **SLS/Touch Football** — прилипание vs хитбокс, индикаторы силы/
  подкрутки, подкаты/дайвинги.
  - **Source:** [4.10 → Реализация](./gamedev_industry_and_competitors/4.10_roblox_sls_touch.md#1-sls-touch-football-как-реализовано-управление)
  - **Cross:** [2.8 Управление](./game_mechanics/2.8_ux_ui_controls.md#4-управление-схемы-ввода)
- **TPS Street Soccer** — ручной контроль/финты/навесы, кланы-лиги
  как хардкор-ниша Roblox.
  - **Source:** [4.11 → Механики](./gamedev_industry_and_competitors/4.11_roblox_tps_street.md#2-механики)
  - **Cross:** [G1 Улица](./football_culture/alt_formats_culture/G1_street_football_culture.md#2-кодексы-и-ценности)
- **[Симулятор](00_CONCEPTS/sim.md)ы Roblox (Goal Kick и др.)** — прокачка удара, питомцы/
  бустеры, дейлики/ребирты/трейды/косметика.
  - **Source:** [4.12 → Механики](./gamedev_industry_and_competitors/4.12_roblox_simulators.md#1-механики)
  - **Cross:** [2.7 Аркадная прогрессия](./game_mechanics/2.7_game_modes.md#63-аркадная-прогрессия-roblox)
- **Anti-Patterns (реестр)** — рельсы-анимации, скрытый DDA,
  инфляция экономики, имба-мета, UI-ад, рассинхрон мяча.
  - **Source:** [4.13 → Чек-лист](./gamedev_industry_and_competitors/4.13_anti_patterns.md#7-сводный-чек-лист-перед-планом-архитектора)
  - **Cross:** [4.13 §2 DDA](./gamedev_industry_and_competitors/4.13_anti_patterns.md#2-скрытый-скриптинг-dda-dynamic-difficulty-adjustment)

- **Regens / Newgens** — процедурно сгенерированные игроки: имя по
  региону, стартовые атрибуты и потолок потенциала, скрытые черты
  (в т.ч. падкость на теневые схемы агентов).
  - **Source:** [2.17 §1](./game_mechanics/2.17_procedural_regens_events_liveops.md#1-генератор-регенов-newgens)
  - **Cross:** [2.3 Развитие](./game_mechanics/2.3_players_attributes_roles.md#24-возраст-академия-развитие)
- **[LiveOps](00_CONCEPTS/liveops.md)** — циклы [удержани](00_CONCEPTS/retention.md)я: ARCADE — петля матча3–5' → награда →
  прокачка → рейтинг (дейлик/сезонный пропуск); FULL — сценарии вызовов
  и долгая карьера.
  - **Source:** [2.17 §3](./game_mechanics/2.17_procedural_regens_events_liveops.md#3-циклы-удержания-liveops)
  - **Cross:** [2.7 Режимы](./game_mechanics/2.7_game_modes.md#21-режимы-полный-список)
- **[Античит](00_CONCEPTS/anti_cheat.md)** — серверные валидации: скорость, дистанция удара, хитбоксы,
  валюта и выдача наград [LiveOps](00_CONCEPTS/liveops.md); клиентские геометрии — косметика.
  - **Source:** [2.16 §3](./game_mechanics/2.16_netcode_multiplayer_sim_loops.md#3-античит-и-эксплойты-roblox-и-онлайн-pvp)
  - **Cross:** [2.1 §6.4 Чек-лист](./game_mechanics/2.1_match_simulation.md#64-чек-лист-сетевых-тестов-обязателен-до-релиза)

## Блок G. Аркада Roblox и Мутанты/Мемы

- **[Хаос-режим](00_CONCEPTS/chaos.md)** — опциональный слой поверх любых форматов: [мутант](00_CONCEPTS/chaos.md)ы+
  [мем](00_CONCEPTS/chaos.md)ы с редкость-гейтом; в [аркад](00_CONCEPTS/arcade.md)е — первоклассный режим.
  - **Source:** [2.7 → Режимы](./game_mechanics/2.7_game_modes.md#21-режимы-полный-список)
  - **Cross:** [2.7 → Гейтинг](./game_mechanics/2.7_game_modes.md#64-мутантымемы-в-прогрессии-гейтинг),
    [MUTANGOL §2](../../extract/rr/docs/plan/MUTANGOL_FOOTBALL_MEMES_FINAL.md#2-как-мемы-вписываются-в-геймплей)
- **[Мутант](00_CONCEPTS/chaos.md)ы (способности)** — временные/результативные модификаторы
  $P_{success}$/$\mu_s$/таймингов; формат-специфичные мутации.
  - **Source:** [2.1 → Мутанты](./game_mechanics/2.1_match_simulation.md#5-точки-стыковки-с-мутантамимемами-ссылки)
  - **Cross:** [2.2 Мутанты по форматам](./game_mechanics/2.2_formats_integrator.md#5-стыковки-с-мутантамимемами-ссылки)
- **[Мем](00_CONCEPTS/chaos.md)ы (триггерная цепочка)** — `MatchEvent` → триггер
  `goal|pass|...` → окно показа; редкость=частота; presentation-layer
  (на $P_{success}$ не влияют).
  - **Source:** [MUTANGOL → Триггеры](../../extract/rr/docs/plan/MUTANGOL_FOOTBALL_MEMES_FINAL.md#21-триггерная-цепочка-ядро-не-меняем)
  - **Cross:** [MUTANGOL → Частота](../../extract/rr/docs/plan/MUTANGOL_FOOTBALL_MEMES_FINAL.md#23-частота-и-редкость-по-режимам),
    [2.10 Мем-вставки](./game_mechanics/2.10_audio_commentary_atmosphere.md#5-мемные-звуковые-вставки-хаос-режим)
- **Каталог342 записей** — полный реестр [мем](00_CONCEPTS/chaos.md)ов с эпохами/триггерами;
  импорт в `config/memes.json`.
  - **Source:** [MUTANGOL → Приложение](../../extract/rr/docs/plan/MUTANGOL_FOOTBALL_MEMES_FINAL.md#7-приложение-полный-каталог-342-записи)
  - **Cross:** [MUTANGOL → Импорт](../../extract/rr/docs/plan/MUTANGOL_FOOTBALL_MEMES_FINAL.md#4-правила-импорта-в-configmemesjson)
- **Редкость-гейт** — частота [мутант](00_CONCEPTS/chaos.md)а/[мем](00_CONCEPTS/chaos.md)а = редкость; [аркад](00_CONCEPTS/arcade.md)а-гача =
  стили/косметика, не покупка победы.
  - **Source:** [2.7 → Гейтинг](./game_mechanics/2.7_game_modes.md#64-мутантымемы-в-прогрессии-гейтинг)
  - **Cross:** [4.12 Риски](./gamedev_industry_and_competitors/4.12_roblox_simulators.md#3-риски)
- **Спека демо-[аркад](00_CONCEPTS/arcade.md)ы** — протокол feel-тестирования (пороги решений,
  матрица теста).
  - **Source:** [SPEC → Пороги](../../extract/rr/docs/plan/SPEC_DEMO_ARCADE.md#6-пороги-решений)
  - **Cross:** [SPEC → Цель](../../extract/rr/docs/plan/SPEC_DEMO_ARCADE.md#1-цель)

- **Карьера менеджера** — флагманский режим `[FULL_SIM_MANAGER](00_CONCEPTS/sim.md)`: сезоны,
  [трансфер](00_CONCEPTS/transfer.md)ы, тактика, экономика, теневые события-риски.
  - **Source:** [2.7 → Режимы](./game_mechanics/2.7_game_modes.md#21-режимы-полный-список)
  - **Cross:** [Матрица продуктов](./00_ARCHITECT_GUIDE.md#3-матрица-разделения-на2-продукта-единая-база-два-продукта)
- **Be a Pro (карьера игрока)** — режим от лица футболиста: матчи,
  решения вне поля, лайфстайл-ветки.
  - **Source:** [2.7 → Режимы](./game_mechanics/2.7_game_modes.md#21-режимы-полный-список)
  - **Cross:** [4.8 Нарратив-паттерны](./gamedev_industry_and_competitors/4.8_mobile_managers_narrative.md#3-синтез-для-наших-режимов)
- **Быстрый матч** — вход без прогрессии: выбор команд/формата → матч
  сразу (ядро и [аркад](00_CONCEPTS/arcade.md)ы, и менеджера).
  - **Source:** [2.7 → Режимы](./game_mechanics/2.7_game_modes.md#21-режимы-полный-список)
  - **Cross:** [SPEC Демо](../../extract/rr/docs/plan/SPEC_DEMO_ARCADE.md#1-цель)
- **Онлайн/клановые лиги** — PvP-матчи и клан-турниры (Roblox);
  **[сервер-авторитет](00_CONCEPTS/server_authority.md)** мяча обязателен.
  - **Source:** [2.7 → Режимы](./game_mechanics/2.7_game_modes.md#21-режимы-полный-список)
  - **Cross:** [4.11 TPS-лиги](./gamedev_industry_and_competitors/4.11_roblox_tps_street.md#2-механики),
    [2.1 Сетевая физика](./game_mechanics/2.1_match_simulation.md#6-сетевая-физика-мяча-и-авторитет-сервера-этап1-обогащение)

## Блок H. Культура, медиа и трансляции

- **Кино-матч (режиссёр/план камер C1–C8)** — двухтраковая модель
  канала и хронометраж-нарезка канона Веста2:1 Гром.
  - **Source:** [21 → Роль режиссёра](./broadcast_our_match/21_tv_director_match.md#0-роль-режиссёра-что-он-держит-в-голове)
  - **Cross:** [25 Правила камер](./broadcast_our_match/25_broadcast_camera_rules.md#1-стандарт-позиций-fifa-uefa-laliga-норматив)
- **Норматив камер (FIFA/UEFA/LaLiga)** — обязательный «скелет»
  позиций (Annex E), геометрия «что может/не может».
  - **Source:** [25 → Стандарт](./broadcast_our_match/25_broadcast_camera_rules.md#1-стандарт-позиций-fifa-uefa-laliga-норматив)
  - **Cross:** [26 Симуляторы](./broadcast_our_match/26_cameras_in_football_simulators.md#4-сравнительная-таблица-реальная-трансляция-vs-симулятор-а)
- **Камеры в [симулятор](00_CONCEPTS/sim.md)ах** — пресеты FC (9–12), eFootball (13),
  слайдеры Height/Zoom; «как настоящая трансляция»-моды.
  - **Source:** [26 → EA](./broadcast_our_match/26_cameras_in_football_simulators.md#1-ea-sports-fc-fifa-система-пресетов)
  - **Cross:** [2.8 Камера-UX](./game_mechanics/2.8_ux_ui_controls.md#5-камера-как-часть-ux-dry)
- **Три правды матча** — репортёр/ТВ-журналист/блогер: версии одного
  события (нарратив-слои).
  - **Source:** [23 → Три зоны](./broadcast_our_match/23_stadium_journalists_match.md#0-три-зоны-наблюдения-три-правды)
  - **Cross:** [2.10 Комментарий](./game_mechanics/2.10_audio_commentary_atmosphere.md#4-комментарий)
- **[Медиа-вол](00_CONCEPTS/media_hype.md)ны** — газеты→радио→ТВ→кабель→интернет: что каждая
  ломала в экономике/игре/фан-культуре.
  - **Source:** [13 → Хронология](./society_media/13_media_influence.md#1-хронология-волн)
  - **Cross:** [V2 Инсайдеры](./football_culture/business/V2_media_hype_info_wars.md#1-футбольные-инсайдеры-экономика-слухов)
- **Инсайдеры/информационные войны** — генерация слухов как давление
  на цены, пресс-конференции-оружие, [мем](00_CONCEPTS/chaos.md)-войны соцсетей.
  - **Source:** [V2 → Инсайдеры](./football_culture/business/V2_media_hype_info_wars.md#1-футбольные-инсайдеры-экономика-слухов)
  - **Cross:** [V2 → Мемы](./football_culture/business/V2_media_hype_info_wars.md#3-мемы-и-троллинг-соцсети-как-поле-боя)
- **Крауд-система** — слои ambient→buildup→reaction, интенсивность
  $f$(счёт/[xG](00_CONCEPTS/xg.md)/[дерби](00_CONCEPTS/derby.md)/мандраж), кричалки-триггеры.
  - **Source:** [2.10 → Трибуны](./game_mechanics/2.10_audio_commentary_atmosphere.md#2-система-трибун-крауд)
  - **Cross:** [A512-й игрок](./football_culture/dark_side/A5_ultras_tribunes_politics.md#4-симуляторный-смысл)
- **UX-контракт** — слоистый UI менеджера vs минимальный HUD [аркад](00_CONCEPTS/arcade.md)ы;
  схемы ввода (клавиши/геймпад/тач).
  - **Source:** [2.8 → Суть](./game_mechanics/2.8_ux_ui_controls.md#1-суть-и-проблема)
  - **Cross:** [4.13 §5 UI-ад](./gamedev_industry_and_competitors/4.13_anti_patterns.md#5-ui-ад-менеджера-vs-пустая-аркада)
- **Календари/фоновая симуляция** — circle-method, constraints разведения
  матчей, [quick-sim](00_CONCEPTS/two_loop.md) по сидам, бюджеты кадра.
  - **Source:** [2.9 → Календари](./game_mechanics/2.9_worldgen_schedules_bg_sim.md#2-алгоритмы-календарей)
  - **Cross:** [2.9 → Фоновая симуляция](./game_mechanics/2.9_worldgen_schedules_bg_sim.md#4-фоновая-симуляция-параллельных-лиг-производительность)
- **Баланс прогрессии** — лог-кривая XP, потолки-потенциалы,
  анти-инфляция3–5 сезонов, QA-стенд.
  - **Source:** [2.7 → Баланс](./game_mechanics/2.7_game_modes.md#6-баланс-прогрессии-кривые-потолки-сезоны-этап1-обогащение)
  - **Cross:** [4.13 §3 Инфляция](./gamedev_industry_and_competitors/4.13_anti_patterns.md#3-сломанная-экономика-менеджера-инфляция)

---

> **Правило проверки:** каждый якорь выше валиден по единому slugify
> (строчные, пробелы→дефисы, пунктуация удалена) — проверено
> link-чекером базы (0 битых ссылок при передаче архитектору).

---

## Блок I. Процесс и артефакты проекта (по планам)

- **DoD (Definition of Done)** — критерии приёмки модуля/волны; канонические
  пороги чисел фиксируются решением архитектора (пример: M05 — `reach90`,
  `t30` — в HANDOFF).
  - **Source:** [app plan §5](../../extract/rr/docs/plan/mutangol_app_plan.md)
  - **Cross:** [HANDOFF](../../extract/rr/HANDOFF.md)
- **Gate (гейт)** — контрольная точка волны (по коду закрыты Gate 1–5).
  - **Source:** [HANDOFF](../../extract/rr/HANDOFF.md)
  - **Cross:** [app plan §11a](../../extract/rr/docs/plan/mutangol_app_plan.md)
- **Волна (Wave)** — единица поставки кода: Волны 1–3 и 5 закрыты,
  следующая — Волна 4 (M07–M09).
  - **Source:** [HANDOFF](../../extract/rr/HANDOFF.md)
  - **Cross:** [app plan §11](../../extract/rr/docs/plan/mutangol_app_plan.md)
- **Tier 1/2/3** — уровни планов при ревизии: Tier 1 — мастер-планы,
  Tier 2 — специализированные, Tier 3 — входы (спеки/отчёты).
  - **Source:** [plan_arch_task](../../plan_arch_task.md)
  - **Cross:** [plan_arch_verdict](../../plan_arch_verdict.md)
- **`cfg_hash`** — sha256-хэш канонических `config/*.json`; меняется любой
  правкой конфига ([детерминизм](00_CONCEPTS/determinism.md) симуляции). Вне `cfg_hash`: `build.json`,
  `locales`, `memes_*` → `manifest`/`buildId`.
  - **Source:** [app plan](../../extract/rr/docs/plan/mutangol_app_plan.md)
  - **Cross:** [wave2](../../extract/rr/docs/plan/mutangol_wave2_plan.md)
- **golden-тест** — золотые регрессионные тесты физики (баллистика, знак
  Магнуса); эталон — Q2.
  - **Source:** [Q2 §2](./specs/qa/qa_strategy.md#2-золотые-файлы-golden)
  - **Cross:** [wave2](../../extract/rr/docs/plan/mutangol_wave2_plan.md)
- **HANDOFF** — файл статуса кода проекта: что закрыто, следующая волна,
  долги, блокеры (канон статуса, читать первым).
  - **Source:** [HANDOFF](../../extract/rr/HANDOFF.md)
  - **Cross:** [app plan](../../extract/rr/docs/plan/mutangol_app_plan.md)

---

## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [Путеводитель](00_ARCHITECT_GUIDE.md#1-полное-дерево-базы-с-аннотациями) — структура базы.
- **Исходящие связи (где это используется):** [Путеводитель §5](00_ARCHITECT_GUIDE.md#5-глоссарий-и-стандарт-документации-как-пользоваться) — инструкция по стандарту.
