---
doc_id: "layers.README"
domain: "rules"
target_product: "both"
summary: "Индекс слоёв базы: структура папок, аннотации документов, связи между слоями."
concepts: ["chaos", "determinism", "drama", "fans", "fatigue", "funnels", "injuries", "k1k7", "locker_room", "maslow", "monetization", "penalties", "phases", "pressing", "regens", "sim", "storylines", "transfer", "utility", "var", "wage", "xg"]
depends_on: ["export/layers/00_ARCHITECT_GUIDE.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Навигационный индекс всей базы знаний: дерево папок, краткие описания всех документов и карта связей между слоями.

# Слои знаний (layers) — вложенные документы расширения

> **Папка `export/layers/` — вложенные документы.** НЕ включать в план/работу
> до вердикта архитектора. Статус: **расширение / справочный материал**.
> Документы **дополняют** план и `export/match_scouting/`, **не заменяют**.
> Каждый слой = отдельный `.md`; факты — с источниками (URL/канон); **[А]** —
> аналитический блок; **[Сценарий]** — художественный слой (для съёмок).

## Структура папок (вложенность)

```
export/layers/
├── README.md                    ← этот индекс
├── foundations/                 ← корни: история, ядро, философия
│   ├── 01_club_structure_and_ecosystem.md
│   ├── 02_origin_history_gentlemens_clubs.md
│   ├── 06_proto_football_world.md
│   ├── 15_philosophy_of_football.md
│   └── 16_air_disasters_rebuild.md
├── power_economy/               ← деньги, власть, корпорации
│   ├── 03_politics_money_power.md
│   ├── 16_economy_football_marx_maslow.md
│   ├── 17_sponsors.md
│   └── 18_sports_corporations.md
├── people/                      ← люди: тренеры, скауты, игроки
│   ├── 07_medicine_block.md
│   ├── 08_coaching_art_development.md
│   ├── 09_footballer_class_and_media_figures.md
│   ├── 19_coaches_typology.md
│   ├── 20_scouts_typology.md
│   ├── 21_academy_philosophies.md
│   └── 22_coach_market_events.md
├── society_media/               ← общество и медиа
│   ├── 04_fans_emotions_society.md
│   └── 13_media_influence.md
├── football_language/           ← ЭТАП2+1: язык поля (01 жаргон → T-LOC1,02 судейские сигналы)
│   ├── 01_on_field_callouts_slang.md
│   └── 02_referee_commands_signals.md
├── national_teams/              ← сборные: титулы/ДНК/турниры/школы (01–04 → T-NT1…4)
│   ├── 01_powerhouses_reference.md
│   ├── 02_pre_tournament_problems.md
│   ├── 03_denmark_euro92_case.md
│   └── 04_schools_philosophies.md
├── philosophy_analyses/         ← философские разборы (по течениям)
│   ├── pythagoras_numbers_geometry_football.md
│   ├── plato_ideal_forms_football.md
│   ├── aristotle_virtue_mean_football.md
│   ├── nietzsche_will_to_power_football.md
│   ├── existentialism_sartre_camus_football.md
│   └── derrida_play_deconstruction_football.md
├── world_map/                   ← география: лиги, страны, карты
│   ├── 05_boom_bust_cases.md
│   ├── 10_countries_federations.md
│   ├── 11_clubs_boom_bust_by_country.md
│   ├── 12_lower_amateur_alternative_leagues.md
│   ├── 13_premier_league_regulations.md
│   ├── 14_la_liga_regulations.md
│   └── 15_conederation_tournaments.md
├── broadcast_our_match/         ← съёмки и трансляции (сценарий + стандарты)
│   ├── 21_tv_director_match.md
│   ├── 22_cameramen_match.md
│   ├── 23_stadium_journalists_match.md
│   ├── 24_around_football_relationships.md
│   ├── 25_broadcast_camera_rules.md
│   ├── 26_cameras_in_football_simulators.md
│   ├── 27_crowd_chants_matchday.md
│   └── 28_anthem_moments_ceremony.md
├── future/
│   └── 14_future_of_football.md
├── football_math_analysis/       ← БАЗА: математика и геометрия футбола (см. свой README)
│   ├── README.md (индекс+карта)
│   ├── 00_control_stand.md (единый стенд А vs Б,5 матчей)
│   ├── 01_probability_and_statistics.md
│   ├── 02_graph_theory.md
│   ├── 03_euclidean_geometry.md
│   ├── 04_non_euclidean/ (04a мяч S², 04b гиперболика H², 04c риманово M)
│   ├── 05_mathematical_analysis.md
│   ├── 06_game_theory.md
│   └── 07_pipeline_and_priorities.md
├── game_mechanics/              ← ЭТАП2+1: игровые механики (2.1–2.35; coaches/ = тренерские философии2.25.x)
│   ├── 2.1_match_simulation.md … 2.7_game_modes.md
│   ├── 2.8_ux_ui_controls.md · 2.9_worldgen_schedules_bg_sim.md ·
│   │   2.10_audio_commentary_atmosphere.md (обогащение: UX/календари/аудио)
│   └── coaches/              ← Тренерские философии: per-coach (2.25.1–2.25.29: Лобановский…Черчесов, реестр2.25 (очередь B-05 закрыта))
├── engine_data/                 ← ДАННЫЕ ДВИЖКА (GAP-1: клубы/игроки/история/модели)
│   ├── D0_engine_data_schema.md (схема5 таблиц + чек-лист полноты)
│   ├── D1_clubs_leagues_dataset.md (18 клубов Эредивизи-2026/27: реальные)
│   ├── D2_squads_players_dataset.md (бомбардиры/вратари ×2 сезона + шаблоны)
│   ├── D3_match_history_calibration.md (таблица2025/26 + цели K1–K7)
│   └── D4_market_injuries_dataset.md (модели цен/травм [ДОПУЩЕНИЕ])
├── football_culture/            ← ЭТАП3: живой футбол
│   ├── dark_side/ (A1–A5) · locker_room/ (B1–B3) · business/ (V1–V2) ·
│   └── alt_formats_culture/ (G1–G3)
├── gamedev_industry_and_competitors/ ← ЭТАП4: энциклопедия геймдева (4.1–4.17)
│   ├──4.1–4.6 AAA/Steam ·4.7–4.8 mobile ·4.9–4.12 Roblox ·4.13 anti-patterns
│   ├──4.14–4.17 Roblox: архитектура/движок/приложения/правила площадки
├── game_analytics/               ← АНАЛИТИКА: монетизация/воронки/механики/поведение
│   ├── M1_monetization_analytics.md (бенчмарки ARPDAU/IAP + экономика Roblox)
│   ├── M2_engagement_funnels.md (D1/D7/D30 перцентили + правила воронок)
│   ├── M3_popular_mechanics.md (таксономия +13 трендов-механик2025-26)
│   └── M4_player_behavior_patterns.md (Бартл/Yee/Quantic Foundry + сессии)
├── specs/simulation/              ← СПЕЦИФИКАЦИИ ДВИЖКА (GAP-2: как считать матч)
├── specs/architecture/            ← СПЕЦИФИКАЦИИ ДВИЖКА (GAP-3: архитектура/детерминизм/перф)
├── specs/career/                  ← СПЕЦИФИКАЦИИ ДВИЖКА (GAP-4,5: развитие/трансферы/зарплаты)
├── specs/ai/                      ← СПЕЦИФИКАЦИИ ДВИЖКА (GAP-6: ИИ-менеджеры)
├── specs/experience/              ← СПЕЦИФИКАЦИИ ДВИЖКА (GAP-7: ощущение матча)
├── specs/qa/                      ← СПЕЦИФИКАЦИИ ДВИЖКА (GAP-8,9: баланс/QA)
├── specs/ui/                      ← СПЕЦИФИКАЦИИ ДВИЖКА (GAP-10: экранная карта)
├── specs/content/                 ← СПЕЦИФИКАЦИИ ДВИЖКА (GAP-11,12: имена/сюжеты)
├── 00_CONCEPTS/                   ← КОНЦЕПТ-СЛОЙ: хабы понятий (все упоминания + наш контекст)
├── 00_CONCEPT_INDEX.md            ← ТОЧКА ВХОДА АГЕНТА: термин → хаб
├── 00_KB_CHANGELOG.md            ← ЖУРНАЛ ПРАВОК БАЗЫ (ссылочный, §7.4 конституции)
│   ├── S1_match_loop.md (главный цикл: псевдокод, фазы, seed, K1–K7)
│   ├── S2_xg_function.md (xG-модель, факторы, калибровка) [D-07]
│   ├── S3_phase_transitions.md (марковский автомат, матрица P) [D-08]
│   └── S4_agent_decision.md (utility решений, шум, A/B) [D-09]
├── 00_KB_STANDARDS_AND_RULES.md ← ★ КОНСТИТУЦИЯ базы (стандарты/правила/чек-лист)
├── 00_GLOSSARY_AND_CONCEPT_MAP.md ← ★ ГЛОССАРИЙ-КАРТА понятий (термины → канон-якоря)
├── 00_ASSUMPTIONS_REGISTER.md ← ★ РЕЕСТР ДОПУЩЕНИЙ (статусы, тесты, журнал)
├── 00_ARCHITECT_GUIDE.md        ← ЭТАП5: ★ ГЛАВНЫЙ ПУТЕВОДИТЕЛЬ (начинать с него)
└── (прежние слои01–26, README — выше по дереву)
```

## Индекс документов

### `foundations/`
| # | Файл | Краткое содержание |
|---|---|---|
| 01 | `foundations/01_club_structure_and_ecosystem.md` | Структура клуба: типология по5 осям, карта ролей/решений, внешнее окружение, эпистемология оценок. |
| 02 | `foundations/02_origin_history_gentlemens_clubs.md` | История зарождения клубов (таверны/школы/1863), вертикаль власти, любители vs профессионалы, джентль |
| 06 | `foundations/06_proto_football_world.md` | Протофутбол народов мира: независимые изобретения, раскол1863–71, прямые потомки и архаики в большом |
| 16 | `foundations/16_air_disasters_rebuild.md` | **Катастрофы и восстановление:** Мюнхен-58, Суперга-49, Ла-Молина-1930, Кадис-87, Хихон-1983 → правила-безопасности, эпохи-восстановления, что-это-изменило-в-игре |
| 15 | `foundations/15_philosophy_of_football.md` | **Философия:** Хуизинга, Кройф, школы (позиционизм/геген[прессинг](00_CONCEPTS/pressing.md)/катеначчо), оси спора, «игра vs серьёзность» |

### `power_economy/`
| # | Файл | Краткое содержание |
|---|---|---|
| 03 | `power_economy/03_politics_money_power.md` | Политика/деньги/власть: спорт-вошинг, коррупция FIFA2015, четыре денежных сдвига, кейс Абрамовича/Ch |
| 03 | `power_economy/03_politics_money_power.md` | **Власть и деньги:** политика-власти-в-футболе, деньги-как-инструмент-контроля |
| 16 | `power_economy/16_economy_football_marx_maslow.md` | **Экономика:** маркс-разбор (товар/труд/прибавочная стоимость/отчуждение) + 3 пирамиды [Маслоу](00_CONCEPTS/maslow.md) (клуб/игрок/[болельщик](00_CONCEPTS/fans.md)) + **3 доп. теории: теория игр ([пенальти](00_CONCEPTS/penalties.md)-минимакс,3-очки), поведенческая (loss aversion/action bias/дискриминация), институционализм (Sloane/Rottenberg/Neale)** |
| 17 | `power_economy/17_sponsors.md` | **Спонсоры:** front/sleeve/kit, хронология (Hitachi-1979 → Emirates €100 млн), бан беттинга2026/27, отраслевая карта |
| 18 | `power_economy/18_sports_corporations.md` | **Корпорации:** Adidas/Nike/Puma-дуополия, данные (Opta/StatsBomb), агенты ($1,3 млрд), MCO/PE (CFG/Red Bull/777/Silver Lake), ТВ |

### `people/`
| # | Файл | Краткое содержание |
|---|---|---|
| 07 | `people/07_medicine_block.md` | Медицина: хронология до биопаспорта, допинг-бой, кардиология, что медицина изменила в игре. |
| 08 | `people/08_coaching_art_development.md` | Эволюция тренерского/менеджерского/скаутского искусства: эпохи тактики, методы, системы поиска. |
| 09 | `people/09_footballer_class_and_media_figures.md` | Класс футболистов: от рабочего к медийной звезде, две «заслуженности» (спорт/деньги), влияние на про |
| 19 | `people/19_coaches_typology.md` | **Тренеры:**6 типов, тактик vs man-manager, UEFA-география (63/48/43), рынок труда (увольнения:0.87г PL-25/26 — канон в `people/22`) |
| 20 | `people/20_scouts_typology.md` | **Скауты:** структуры сетей (Leicester/Everton-200), методы (Хернандес/Бейл/Коулман/Карр), критерии, ROI ошибок |
| 21 | `people/21_academy_philosophies.md` | **Академии:** три-модели (La-Masia-IDP, Ajax-TIPS/Coerver, Динамо-научная-18%-rule) +5-практик → [реген](00_CONCEPTS/regens.md)сы/кареьра |
| 22 | `people/22_coach_market_events.md` | **Рынок-тренеров:** хронометраж-увольнений (1.31/0.87г), окно-доверия, bounce-миф, давление-медиа → события-карьеры |

### `society_media/`
| # | Файл | Краткое содержание |
|---|---|---|
| 04 | `society_media/04_fans_emotions_society.md` | Фаны: механика чувства, трибунная культура/протесты, трагедии-регуляторы, эмоции против денег. |
| 13 | `society_media/13_media_influence.md` | Медиа:4 волны, ТВ-права, влияние на экономику/игру/фанов |

### `football_language/`
| # | Файл | Краткое содержание |
|---|---|---|
| 01 | `football_language/01_on_field_callouts_slang.md` | Жаргон-и-команды-на-поле: канон-озвучки-для-локализации (T-LOC1) |
| 02 | `football_language/02_referee_commands_signals.md` | Судейские-жесты-и-фразы: сигналы-для-судьи-ИИ-и-UI (тикет E) |

### `national_teams/`
| # | Файл | Краткое содержание |
|---|---|---|
| 01 | `national_teams/01_powerhouses_reference.md` | Сборные-справочник: титулы-ЧМ-до-2026, тренеры-победители, тактические-ДНК-великих-наций (T-NT1) |
| 02 | `national_teams/02_pre_tournament_problems.md` | Турнирные-проблемы: [усталост](00_CONCEPTS/fatigue.md)ь-окна-[травм](00_CONCEPTS/injuries.md)ы-тинкеры (T-NT2) |
| 03 | `national_teams/03_denmark_euro92_case.md` | Дания-1992: замена-Югославии-→-титул,5-3-2, back-pass-→-запрет-UEFA (T-NT3) |
| 04 | `national_teams/04_schools_philosophies.md` | Школы-как-философии: матрица-нация×S-школа×пресет-+-механика-сборных (T-NT1-расширение) |

### `world_map/`
| # | Файл | Краткое содержание |
|---|---|---|
| 05 | `world_map/05_boom_bust_cases.md` | Таксономия владельцев и хронологии падений/взлётов: Анжи, Leeds, Rangers, Parma, Leicester, Brighton |
| 10 | `world_map/10_countries_federations.md` | Страны/федерации: FIFA и6 конфедераций, великая пятёрка, три типа футбольных государств. |
| 11 | `world_map/11_clubs_boom_bust_by_country.md` | Клубы по странам: Россия-патроны, Англия-пирамиды, Италия-концерны, Германия-институты, Южная Америк |
| 12 | `world_map/12_lower_amateur_alternative_leagues.md` | Ниже топа: любители, альтернативы (Медиалига) |
| 13 | `world_map/13_premier_league_regulations.md` | АПЛ: регламент-2025/26 →2026/27 — состав25/homegrown8, уход PSR (14:6,21.11.2025), SCR85%+allowance3 |
| 14 | `world_map/14_la_liga_regulations.md` | Ла Лига: индивидуальные лимиты LCPD (правила1:1/1:2), минимум30% оборота, временные визы, ставка50%  |
| 15 | `world_map/15_conederation_tournaments.md` | Конфедерации: UEFA FSR (football earnings60/90 млн €, SCR70% с2025/26, санкции30.06.2026), формат ЛЧ |

### `broadcast_our_match/` (съёмки нашего матча — **[Сценарий]**)
| # | Файл | Краткое содержание |
|---|---|---|
| 21 | `broadcast_our_match/21_tv_director_match.md` | **Режиссёр:** двухтраковая модель, план C1–C8, хронометраж по канону (23'/43'/55'/67'/78'/82') |
| 22 | `broadcast_our_match/22_cameramen_match.md` | **Операторы:** роли C1–C8+R1–R2, три ключевых плана (сейв/дальний/дубль), ремесло |
| 23 | `broadcast_our_match/23_stadium_journalists_match.md` | **Журналисты:**3 версии (пресс-ложа/микст-зона/трибуна), конфликты профессии |
| 24 | `broadcast_our_match/24_around_football_relationships.md` | **Околофутбол:**8 узлов (игроки/тренеры/судьи/фаны/семьи/медиа/сотрудники), матрица рисков |
| 25 | `broadcast_our_match/25_broadcast_camera_rules.md` | **Правила трансляций:** норматив FIFA/UEFA/LaLiga (позиции,12–15°, offside-16м, зоны10×2, railcam), геометрия «что может/не может каждая камера», правила режиссёра, бюджетные составы |
| 26 | `broadcast_our_match/26_cameras_in_football_simulators.md` | **Камеры в [симулятор](00_CONCEPTS/sim.md)ах:** EA FC (9–12 пресетов, слайдеры Height/Zoom0–20, мета Co-Op/Tele Broadcast), eFootball/PES (13 видов, Dynamic Wide, моды BroadCastCam/SpiderCam/FreeCam), FM, сравнение с реальной трансляцией |
| 27 | `broadcast_our_match/27_crowd_chants_matchday.md` | Кричалки/ритуалы-трибун без-лирики → крауд-аудио (IP: без-текстов-песен) |
| 28 | `broadcast_our_match/28_anthem_moments_ceremony.md` | Гимны-и-церемонии: UEFA-1992 Бриттен/Гендель, FIFA-с-1994, протокол-ЧМ-2026 → anthem-moment-эфира (IP: без-мелодий) |

### `philosophy_analyses/` (философские разборы — по течениям)
| Файл | Краткое содержание |
|---|---|
| `pythagoras_numbers_geometry_football.md` | **Пифагореизм:** всё есть число; поле-геометрия, гармония-пропорции (2:1/3:2/4:3), тетрактис1+2+3+4=10 (=11 игроков!), rithmomachia «Игра философов», [xG](00_CONCEPTS/xg.md)-математизация и её риск |
| `plato_ideal_forms_football.md` | **Платонизм:** идеальная форма игры/игрока, красота-как-объективная (Кройф-14), методология-как-поиск формы; **антитеза Дерида** («одна истинная игра» ломает игру) |
| `aristotle_virtue_mean_football.md` | **Аристотелизм:** телос (гол→трофей→наследие), золотая середина тактики (канон52/48 как мера), добродетели-таблица, команда-как-полис |
| `nietzsche_will_to_power_football.md` | **Ницшеанство:** excellence vs правило, **негативный футбол = рабская мораль**, дионисийское/аполлоновское в каноне (гол Молота vs угловой), «Бог мёртв» ([VAR](00_CONCEPTS/var.md)/[xG](00_CONCEPTS/xg.md)) |
| `existentialism_sartre_camus_football.md` | **Экзистенциализм:** Сартр «всё осложняет другая команда», «стать Богом-обладанием-мячом», матч=мини-общество (fusion-финал), одиночество судьи, Камус-«нравственность из футбола» |
| `derrida_play_deconstruction_football.md` | **Дерида/Витгенштейн/Гадамер:** «за бархатной линией — ничего», деконструкция бинарностей, правила=языковые игры, игра без «ядра» — методологический скепсис для модели |

### `future/`
| # | Файл | Краткое содержание |
|---|---|---|
| 14 | `future/14_future_of_football.md` | Будущее: Суперлига-2026, ЛЧ-36, бан РФ,7 трендов/3 сценария |

### `engine_data/` (ДАННЫЕ ДВИЖКА — GAP-1)
- [D0 Схема данных:5 таблиц, источники, чек-лист полноты](engine_data/D0_engine_data_schema.md)
- [D1 Клубы Эредивизи-2026/27 (реальные,18 шт.)](engine_data/D1_clubs_leagues_dataset.md)
- [D2 Игроки: бомбардиры/вратари ×2 сезона + шаблоны `[ДОПУЩЕНИЕ]`](engine_data/D2_squads_players_dataset.md)
- [D3 История и калибровка: таблица2025/26 + цели K1–K7](engine_data/D3_match_history_calibration.md)
- [D4 Рынок и травмы: модели `[ДОПУЩЕНИЕ]` + рецепты верификации](engine_data/D4_market_injuries_dataset.md)

### `game_analytics/` (АНАЛИТИКА: монетизация, воронки, механики, поведение)
- [M1 Аналитика монетизации: ARPDAU/IAP-бенчмарки + экономика Roblox](game_analytics/M1_monetization_analytics.md)
- [M2 Воронки вовлечения: D1/D7/D30 перцентили + правила + цели D-06](game_analytics/M2_engagement_funnels.md)
- [M3 Популярные механики: таксономия +13 трендов2025-26](game_analytics/M3_popular_mechanics.md)
- [M4 Паттерны поведения: Бартл/Yee/Quantic Foundry + сессионные данные](game_analytics/M4_player_behavior_patterns.md)

### `specs/simulation/` (СПЕЦИФИКАЦИИ ДВИЖКА — GAP-2)
- [S1 Главный цикл матча: псевдокод, фазовый автомат, seed, калибровка K1–K7](specs/simulation/S1_match_loop.md)
- [S2 xG-функция: форма модели, факторы, reliability-кривая [D-07]](specs/simulation/S2_xg_function.md)
- [S3 Фазовые переходы: марковский автомат, матрица P [D-08]](specs/simulation/S3_phase_transitions.md)
- [S4 Решения агентов: utility + шум, макро-профили M4 [D-09]](specs/simulation/S4_agent_decision.md)

### `specs/architecture/` (СПЕЦИФИКАЦИИ ДВИЖКА — GAP-3)
- [Архитектура: event-driven + фикс-такт, модульная карта, контракты](specs/architecture/engine_architecture.md)
- [Детерминизм и сейвы: seed, snapshot+лог, replay-хэши, test-det](specs/architecture/determinism_and_saves.md)
- [Тиры производительности: T0/T1/T2, бюджеты, деградация](specs/architecture/performance_tiers.md)

### `specs/career/` (СПЕЦИФИКАЦИИ ДВИЖКА — GAP-4, GAP-5)
- [Развитие игрока: рост/форма/травмы [D-10]](specs/career/player_development.md)
- [Трансферный рынок: цена, утилита ИИ-клубов [D-11]](specs/career/transfer_market.md)
- [Зарплатная модель: формула, потолок payroll [D-12]](specs/career/wage_model.md)

### `specs/ai/` (СПЕЦИФИКАЦИИ ДВИЖКА — GAP-6)
- [ИИ-менеджеры: профили, utility, кризисы, эволюция [D-13]](specs/ai/opponent_managers.md)

### `specs/experience/` (СПЕЦИФИКАЦИИ ДВИЖКА — GAP-7)
- [Ощущение матча: tension-кривая, драма-генератор [D-14]](specs/experience/match_experience.md)

### `specs/qa/` (СПЕЦИФИКАЦИИ ДВИЖКА — GAP-8, GAP-9)
- [Протокол балансировки:10⁴ матчей → K1–K7 → правка](specs/qa/balance_protocol.md)
- [QA-стратегия: пирамида L0–L5, золотые файлы, smoke-CI](specs/qa/qa_strategy.md)

### `specs/ui/` (СПЕЦИФИКАЦИИ ДВИЖКА — GAP-10)
- [Экранная карта менеджера: дерево, day-loop, матч-дей HUD](specs/ui/ui_map.md)

### `specs/content/` (СПЕЦИФИКАЦИИ ДВИЖКА — GAP-11, GAP-12)
- [Генерация имён: пулы по нациям, клубы [D-16]](specs/content/name_generation.md)
- [Сезонные сюжеты: дуга, таблица событий [D-15]](specs/content/season_storylines.md)

### `00_CONCEPTS/` + `00_CONCEPT_INDEX.md` (КОНЦЕПТ-СЛОЙ — быстрый доступ для ИИ-агента)
- [Индекс понятий — точка входа](00_CONCEPT_INDEX.md):52 хаба, термин → хаб
- Хаб: TL;DR + **все упоминания** (файл#якорь, включая простой текст) + «в нашем контексте» + смежные понятия
- Упоминания в текстах статей автоматически линкуются на хабы (навигация из любой статьи)
- Генератор (запускать ПЕРЕД миграцией): `python3 links_audit/kb_concepts.py && python3 links_audit/migrate_v2.py`

## Канон вне layers (extract/rr — приоритет!)
- **Канон планов:** `extract/rr/docs/plan/` — карта: [docs/plan/README.md](../../extract/rr/docs/plan/README.md). При расхождении с `uploads/` — **приоритет у `docs/plan/`** (правило [AGENTS.md](../../extract/rr/AGENTS.md)); `uploads/` перенесён в `archive/uploads/` (22.12: дубли и устаревшее; полезное — в `extract/rr/docs/plan/`)
- **Статус сборки — единственный источник правды:** [HANDOFF.md](../../extract/rr/HANDOFF.md) (cfg_hash, что закрыто по Волны/Gate, активный тикет, долги)
- **Числа/конфиги:** `extract/rr/config/*.json` (11 файлов; `cfg_hash` и `field_count` — в `manifest.json`/`schema_meta.json`)
- **Протокол разработки:** [AGENTS.md](../../extract/rr/AGENTS.md) — слои, запреты (не читать целиком `schema_meta.json`/`Controls.json`), кросс-платформенные правила
- **Физика-числа и конвенции (P0):** отчёты `physics_architecture_report.md`, `physics_ball_report.md`, `physics_character_report.md` (в `extract/rr/docs/plan/`) + чек-лист P0 в [plan_review.md](../../plan_review.md) — **в layers этих констант НЕТ** (slide_to_roll, golden Магнуса k=0.053, конвенция §3.3, knuckle-калибр): не выдумывать, сверяться с `config/*.json`/отчётами

## Обязательное наполнение базы (весь цикл)
Любая работа по продукту/базе завершается внесением найденного — это норматив, а не пожелание: таблица роутинга (куда вносить) и логика создания нового раздела — [конституция §7](00_KB_STANDARDS_AND_RULES.md#7-обязательное-внесение-найденного-в-базу-весь-цикл-разработки). Закрытие: `python3 links_audit/kb_concepts.py && python3 links_audit/migrate_v2.py` ×2 → broken=0.
- **Журнал правок:** [00_KB_CHANGELOG.md](00_KB_CHANGELOG.md) — одна строка на шаг, только ссылки; отчёт юзеру после каждого шага — формат §7.4.

## Связи между слоями (главное)

- **Корень:** `foundations/01` (ядро) → `02` (суть) → `06` (правила) →
  `15` (философия) — **«что такое футбол»**.
- **Экономика:** `03` (деньги) → `16` (маркс+[Маслоу](00_CONCEPTS/maslow.md)) → `17` (спонсоры) →
  `18` (корпорации) — **«кто платит и зачем»**.
- **Люди:** `07` (игроки) → `19` (тренеры) → `20` (скауты) → `09` (рынок) —
  **«кто играет/работает/ищет»**.
- **Съёмки:** `21` (режиссёр) → `22` (операторы) → `23` (журналисты) →
  `24` (околофутбол) — **«как наш матч видят и о нём говорят»** (сценарий);
  `25` (правила трансляций: FIFA/UEFA/LaLiga-норматив) и `26` (камеры
  [симулятор](00_CONCEPTS/sim.md)ов: FC/eFootball) — **«чем и как снимают/показывают»**.
- **Внешнее:** `05` (FIFA/UEFA) + `13` (медиа) + `04` (фаны) + `10–12`
  (география) + `14` (будущее) — **«внешний контекст»**.
- **Философия:** `philosophy_analyses/` (Пифагор/Платон/Аристотель/
  Ницше/Сартр-Камус/Дерида) + `foundations/15` (философия футбола) —
  **«как мыслят футбол»**: разборы течений → корень ядра.
- **Математика:** `football_math_analysis/` — **строгая база** (разделы00–09,
  единый стенд А vs Б): вероятность/графы/геометрии/анализ/теория игр →
  **инструментарий для ядра симуляции и планировщика** (см. его README).
- **Этапы2–5 + обогащение (дозаполнение):** `game_mechanics/`
  (механики: дозаполнение 2.1–2.10 (+UX/UI, календари/фоновая симуляция,
  аудио), полный ряд сегодня — 2.1–2.35),
  `football_culture/` (теневая сторона/[раздевалка](00_CONCEPTS/locker_room.md)/бизнес/субкультуры),
  `gamedev_industry_and_competitors/` (энциклопедия конкурентов+anti-patterns),
  **`00_ARCHITECT_GUIDE.md` — вход для Системного Архитектора**;
  **DRY:** правила форматов → `export/RULES_AUDIT_PLAN.md`,
  [мем](00_CONCEPTS/chaos.md)ы/[мутант](00_CONCEPTS/chaos.md)ы → `extract/rr/docs/plan/MUTANGOL_FOOTBALL_MEMES_FINAL.md`.

**Не в плане. Материал для архитектора. Слой15–24 записаны22.12.2026.**

---

## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [Путеводитель](00_ARCHITECT_GUIDE.md#1-полное-дерево-базы-с-аннотациями) — структура базы.
- **Исходящие связи (где это используется):** [Путеводитель](00_ARCHITECT_GUIDE.md#1-полное-дерево-базы-с-аннотациями) — подробное дерево с аннотациями; [Глоссарий понятий](00_GLOSSARY_AND_CONCEPT_MAP.md#00-глоссарий-и-карта-понятий-glossary-concept-map) — термин → канон-якорь.
