---
doc_id: "layers.00_ARCHITECT_GUIDE"
domain: "rules"
target_product: "both"
summary: "Путеводитель архитектора: дерево базы, рубрикатор «где что смотреть», матрица2 продуктов, чек-лист входа, инструкция по YAML/TL;DR/якорям."
concepts: ["anti_cheat", "arcade", "chaos", "chemistry", "club_archetypes", "derby", "determinism", "drama", "ece", "epv", "fans", "fatigue", "ffp", "fifty_one", "funnels", "glazer_out", "injuries", "k1k7", "liveops", "locker_room", "maslow", "media_hype", "monetization", "monte_carlo", "obso", "offside", "penalties", "pitch_control", "poisson", "ppda", "pressing", "pressure", "referee_ai", "regens", "retention", "scouting", "server_authority", "sim", "storylines", "tick", "tifo", "time_scale", "transfer", "two_loop", "ultras", "unwritten", "utility", "var", "wage", "xg"]
depends_on: ["export/layers/00_KB_STANDARDS_AND_RULES.md", "export/layers/00_GLOSSARY_AND_CONCEPT_MAP.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Единая точка входа для Системного Архитектора: как читать базу, где что смотреть, как делить на два продукта и как пользоваться стандартом документации.

# 00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний)

> **Конституция базы (читать ПЕРВОЙ):**
> [00_KB_STANDARDS_AND_RULES.md](./00_KB_STANDARDS_AND_RULES.md) —
> норматив оформления, SSOT, словари, антигаллюцинации, чек-лист §6.
> Любая правка базы начинается оттуда; навигация — отсюда.

> **Назначение:** точка входа для агента-Системного Архитектора перед
> написанием плана разработки. Копируется целиком. База = **живой футбольный
> мир** (не сухие клише): правила, история, философия, крах, тень,
> [раздевалка](00_CONCEPTS/locker_room.md), экономика, математика, геймдев.
> **Дата:**22.12.2026. **Статус:** справочный слой (не план).

---

## 0. Как читать эту базу (3 правила)

1. **DRY:** не переписывать — **ссылаться** (правила форматов уже в
   `RULES_AUDIT_PLAN.md`, [мем](00_CONCEPTS/chaos.md)ы в `extract/rr/docs/plan/MUTANGOL_FOOTBALL_MEMES_FINAL.md`,
   математика в `football_math_analysis/`).
2. **Слои = знания, не код:** архитектор строит **план** из этих слоёв;
   слои **не включены в план** до его решения.
3. **Антигаллюционация:** факты — со ссылками/источниками; допущения
   помечены `[А]/[СТЕНД]/[ДОПУЩЕНИЕ]`; чужие цифры не выдумывать.

---

## 1. Полное дерево базы с аннотациями

```
project/  ← КОРЕНЬ ПРОЕКТА (полный путь: /home/user/project/) (переносим; все пути ниже — относительные от него)
├── extract/rr/docs/plan/MUTANGOL_FOOTBALL_MEMES_FINAL.md ← КАТАЛОГ342 мемов+триггеры (хаос-режим; в проекте с 22.12)
├── extract/rr/docs/plan/SPEC_DEMO_ARCADE.md ← спека демо-аркады (Roblox; в проекте, свежая)
├── plan_*.md                            ← рабочие планы этапа (не база знаний); PROMPT_* → archive/root/ (неактуально)
│
export/
├── RULES_AUDIT_PLAN.md                  ← ★ ПОЛНЫЕ ПРАВИЛА ВСЕХ ФОРМАТОВ:
│        IFAB11×11, FIFA Futsal18 глав, AMF, UEFS3×3, F3x3, BSWW пляжный
│        (FIFA2025-26,17 разделов), уличный/панна, зимний, «Квадрат» + реестр
│        ruleset (ifab.football, fifa.futsal, …) + источники-URL
├── archive/ARCHITECT_HANDOFF_v4.md, ARCHITECT_T1_DECISION.md ← прежние эстафеты (в корне архива с 24.12, неактуальны)
├── DEMO_BUILD_REPORT.md                 ← отчёт демо-сборки (живёт в export/; дубль корня — в архиве)
│
├── data/                                ← ДАННЫЕ: our_match (канон), league, matches,
│        statsbomb (2015-16), players, teams (CSV)
│
├── match_scouting/                      ← v2-скайутинг (15 файлов): матчи/сезон/вердикты/
│        глубокий анализ/совещания
│
└── layers/                              ← ★ ГЛАВНАЯ БАЗА ЗНАНИЙ (ниже)
```

### `export/layers/` (корень базы)

```
layers/
├── README.md                            ← индекс слоёв01–26 + новых папок
├── 00_KB_STANDARDS_AND_RULES.md         ← ★ КОНСТИТУЦИЯ: стандарты/правила/чек-лист
├── 00_ARCHITECT_GUIDE.md                ← ЭТОТ ФАЙЛ
├── 00_GLOSSARY_AND_CONCEPT_MAP.md       ← глоссарий-карта понятий (блоки0–H)
├── 00_ASSUMPTIONS_REGISTER.md           ← ★ РЕЕСТР ДОПУЩЕНИЙ: статусы, тесты, журнал
│
├── foundations/                         ← КОРНИ
│   ├── 01_club_structure_and_ecosystem.md   ← структура клуба-экосистемы, ядро8-блоков
│   ├── 02_origin_history_gentlemens_clubs.md← история: джентльмены, кодификация1863
│   ├── 06_proto_football_world.md           ← протофутбол мира (Цзюй→folk football→раскол)
│   └── 15_philosophy_of_football.md         ← философия: Кройф/Хуизинга/школы
│
├── philosophy_analyses/                 ←6 разборов: Пифагор/Платон/Аристотель/Ницше/
│        Сартр-Камус/Дерида (футбол через течения)
│
├── power_economy/                       ← ДЕНЬГИ/ВЛАСТЬ
│   ├── 03_politics_money_power.md           ← политика/деньги/власть
│   ├── 16_economy_football_marx_maslow.md   ← маркс+Маслоу+3 теории (игры/повед./институты)
│   ├── 17_sponsors.md                       ← спонсоры, бан беттинга2026/27
│   └── 18_sports_corporations.md            ← Adidas/Nike, данные, агенты, MCO
│
├── people/                              ← ЛЮДИ
│   ├── 07_medicine_block.md                 ← медицина/травмы
│   ├── 08_coaching_art_development.md       ← искусство тренерства/развитие
│   ├── 09_footballer_class_and_media_figures.md ← класс игроков+медиа-персоны+рынок труда
│   ├── 19_coaches_typology.md               ←6 типов тренеров, география
│   └── 20_scouts_typology.md                ← скауты: сети, методы, ROI ошибок
│
├── society_media/                       ← ОБЩЕСТВО/МЕДИА
│   ├── 04_fans_emotions_society.md          ← фаны/эмоции/общество/ультрас-вход
│   └── 13_media_influence.md                ← медиа-волны, ТВ-права, влияние
│
├── world_map/                           ← ГЕОГРАФИЯ/КРАХИ/РЕГЛАМЕНТЫ
│   ├── 05_boom_bust_cases.md                ← ★ кейсы взлётов-крахов (Анжи и др.)
│   ├── 10_countries_federations.md          ← страны/федерации/лиги
│   ├── 11_clubs_boom_bust_by_country.md     ← крахи по странам
│   ├── 12_lower_amateur_alternative_leagues.md ← ниже топа: любители/альтернативы
│   ├── 13_premier_league_regulations.md     ← АПЛ: homegrown25/8, PSR→SCR/SSR
│   ├── 14_la_liga_regulations.md            ← Ла Лига: LCPD,1:1/1:2, кейс Барса
│   └── 15_conederation_tournaments.md       ← UEFA FSR+ЛЧ-36, Либертадорес-2026
│
├── broadcast_our_match/                 ← ТРАНСЛЯЦИИ (съёмки+стандарты)
│   ├── 21_tv_director_match.md …24_around_football_relationships.md ← сценарий канон-матча
│   ├── 25_broadcast_camera_rules.md         ← FIFA/UEFA/LaLiga-норматив камер
│   └── 26_cameras_in_football_simulators.md ← камеры в FC/eFootball/PES
│
├── future/
│   └── 14_future_of_football.md             ← Суперлига-2026, тренды
│
├── football_math_analysis/              ← ★ МАТЕМАТИКА (13 файлов, свой README)
│   ├──00_control_stand.md (стенд А vs Б,5 матчей),01 Пуассон/Байес/xG/PPDA,
│   ├──02 графы/PageRank,03 евклидова геометрия/Вороной/Pitch Control/гомография,
│   ├──04_non_euclidean/ (мяч S², гиперболика H², риманово M),05 анализ/Лагранж,
│   ├──06 теория игр/пенальти-равновесие,07 пайплайн/приоритеты данных,
│   └──08 EPV (ценность владения),09 OBSO (офф-балл шанс гола)
│
├── game_mechanics/                      ← ★ ЭТАП2+1: МЕХАНИКИ (2.1–2.17)
│   ├── 2.1_match_simulation.md            ← физика сред/действия/судейство/сетевая физика
│   ├── 2.2_formats_integrator.md          ← единая матрица форматов + фолы/судейство
│   ├── 2.3_players_attributes_roles.md    ← атрибуты/роли/усталость/травмы/развитие
│   ├── 2.4_tactics_schemes_staff.md       ←4 фазы/схемы/ИИ-соперники/штаб
│   ├── 2.5_club_management_economy_atmosphere.md ← трансферы/финансы/FFP/раздевалка
│   ├── 2.6_world_structure_leagues.md     ← пирамиды/конференции/регламенты/календарь
│   ├── 2.7_game_modes.md                  ← режимы + баланс прогрессии + хаос-точки
│   ├── 2.8_ux_ui_controls.md              ← UX/UI и управление (клавиши/геймпад/тач)
│   ├── 2.9_worldgen_schedules_bg_sim.md   ← календари/генерация мира/фоновая симуляция
│   ├── 2.10_audio_commentary_atmosphere.md ← аудио/комментарий/атмосфера/мем-звуки
│   ├── 2.11_match_simulation_modes.md     ← Прогноз (Fast-Sim) vs Полный прогон движком
│   ├── 2.12_match_time_compression.md     ←45' vs3–6', k_time, матрица «физика×время»
│   ├── 2.13_fluid_formations_inmatch_dynamics.md ← гибкие схемы, решения по метрикам, триггеры
│   ├── 2.14_chemistry_partnerships_soft_integration.md ← сыгранность, связки, разрыв, Soft Integration
│   ├── 2.15_balance_constants_tables.md   ← константы покрытий/формул/анти-инфляции
│   ├── 2.16_netcode_multiplayer_sim_loops.md ← сервер-авторитет, античит,2 контура, CHAOS-хуки
│   └── 2.17_procedural_regens_events_liveops.md ← регенсы, события-кризисы, LiveOps
│
├── football_culture/                    ← ★ ЭТАП3: ЖИВОЙ ФУТБОЛ (новые)
│   ├── dark_side/  A1 договорняки/беттинг · A2 коррупция/судьи ·
│   │               A3 теневые трансферы/агенты · A4 допинг · A5 ультрас/трибуны
│   ├── locker_room/ B1 неписаные правила · B2 анатомия раздевалки ·
│   │               B3 психология игроков/тренеров
│   ├── business/   V1 архетипы клубного бизнеса · V2 медиа/хайп/информационные войны
│   └── alt_formats_culture/ G1 улица/панна · G2 футзал · G3 пляж/зима
│
└── gamedev_industry_and_competitors/    ← ★ ЭТАП4: ЭНЦИКЛОПЕДИЯ ГЕЙМДЕВА (новые)
    ├──4.1 EA Sports FC ·4.2 eFootball ·4.3 Football Manager
    ├──4.4 Rematch ·4.5 физика (PSO/Supraball/Rocket League) ·4.6 аркада (Sociable/Kopanito/Street)
    ├──4.7 мобильные матч-игры (FC Mobile/DLS) ·4.8 мобильные менеджеры/нарратив (Top Eleven/OSM/Score!Hero)
    ├──4.9 Roblox Blue Lock-тип ·4.10 SLS/Touch ·4.11 TPS Street ·4.12 Goal Kick/симуляторы
    └──4.13 ★ ANTI-PATTERNS (чек-лист для плана)
```

---

## 2. Карта «Где что смотреть» (рубрикатор перед планом)

| Задача архитектора | Смотреть |
|---|---|
| **Как считать матч/физику/вероятности** | `game_mechanics/2.1` → `football_math_analysis/01,03,06` |
| **Динамическое взаимодействие/[сыгранность](00_CONCEPTS/chemistry.md)** | `game_mechanics/2.13`, `2.14` + метрики `math02/03/09` |
| **Симуляция: режимы, время, баланс** | `game_mechanics/2.11`, `2.12`, `2.15` (+ `2.9` [quick-sim](00_CONCEPTS/two_loop.md)) |
| **Сетевая архитектура и [LiveOps](00_CONCEPTS/liveops.md)** | `game_mechanics/2.16`, `2.17` (+ `2.1` §6) |
| **Допущения/проверки/статусы утверждений** | `00_ASSUMPTIONS_REGISTER.md` (журнал §5) |
| **Какие форматы/правила поддерживать** | `export/RULES_AUDIT_PLAN.md` (полный) → `game_mechanics/2.2` |
| **Что такое игрок/атбуты/[усталост](00_CONCEPTS/fatigue.md)ь/развитие** | `game_mechanics/2.3` + `people/07` |
| **Тактика/схемы/ИИ-тренеры** | `game_mechanics/2.4` + `people/19` + `foundations/15` |
| **Менеджмент/экономика/[трансфер](00_CONCEPTS/transfer.md)ы/[FFP](00_CONCEPTS/ffp.md)** | `game_mechanics/2.5` + `power_economy/16–18` + `people/09` |
| **Лиги/турниры/календарь/конференции** | `game_mechanics/2.6` + `world_map/10–12` |
| **Режимы входа/мета-циклы** | `game_mechanics/2.7` + `extract/rr/docs/plan/SPEC_DEMO_ARCADE.md` |
| **Культура/дух/[раздевалка](00_CONCEPTS/locker_room.md)/психика** | `football_culture/locker_room/*` + `society_media/04` |
| **Теневые риски (для менеджера-[симулятор](00_CONCEPTS/sim.md)а)** | `football_culture/dark_side/*` |
| **Бизнес-модели клубов/хайп** | `football_culture/business/*` |
| **Субкультуры малых форматов** | `football_culture/alt_formats_culture/*` + `RULES_AUDIT_PLAN` |
| **Конкуренты: как сделано/чего избегать** | `gamedev_industry_and_competitors/4.1–4.13` (вкл. анти-паттерны) |
| **Грабли/чек-лист до плана** | **`gamedev_industry_and_competitors/4.13`** |
| **[Хаос-режим](00_CONCEPTS/chaos.md): [мутант](00_CONCEPTS/chaos.md)ы/[мем](00_CONCEPTS/chaos.md)ы** | `extract/rr/docs/plan/MUTANGOL_FOOTBALL_MEMES_FINAL.md` (каталог342) + стыковки в `2.*` |
| **Правила/форматы полные тексты** | `export/RULES_AUDIT_PLAN.md` |
| **Математика/метрики/формулы** | `football_math_analysis/` (свой README+стенд) |
| **Трансляции/камеры/ТВ-реализация** | `broadcast_our_match/21–26` |
| **История/философия/крахи** | `foundations/*`, `philosophy_analyses/*`, `world_map/05,11` |
| **Реальные данные для калибровки** | `export/data/` (our_match, statsbomb, league) |
| **Прежние эстафеты/решения** | `archive/export/` (перенесены 22.12, неактуальны) |

---

## 3. Матрица разделения на2 продукта (единая база → два продукта)

| Слой базы | **[Аркад](00_CONCEPTS/arcade.md)а Roblox** (фан/короткие сессии) | **Полный [симулятор](00_CONCEPTS/sim.md)+менеджер** (хардкор/глубина) |
|---|---|---|
| `game_mechanics/2.1` физика |упрощённые пресеты сред |полные $\mu$/погода/тайминги |
| `2.1` действия/судейство |без [офсайд](00_CONCEPTS/offside.md)а (опц.), мягкие карточки |полный IFAB+[VAR](00_CONCEPTS/var.md)-логика |
| `2.2` форматы |11×11 +5×5/3×3 + панна |все ruleset + AMF |
| `2.3` игроки |6–10 атрибутов, стамина-бар |30–60 атрибутов, [травм](00_CONCEPTS/injuries.md)ы/академия |
| `2.4` тактика |3 пресета + «ярость» |4 фазы×10+ параметров |
| `2.5` менеджмент |монета-прогресс, косметика базы |полная экономика/[FFP](00_CONCEPTS/ffp.md)/[раздевалка](00_CONCEPTS/locker_room.md) |
| `2.6` лиги |1–2 вымышленные лиги, ивенты |дерево стран/турниров/сборные |
| `2.7` режимы | **быстрый матч+улица+онлайн+хаос** | **кариера менеджера+Be a Pro** |
| `football_culture` |атмосфера/ритуалы/[мем](00_CONCEPTS/chaos.md)ы (light) | **теневые риски/[раздевалка](00_CONCEPTS/locker_room.md)/психика (deep)** |
| `gamedev` референсы |SLS/Blue Lock/Goal Kick ([удержани](00_CONCEPTS/retention.md)е) |FM/eFootball (глубина) |
| `4.13` anti-patterns | juice без обмана, [сервер-авторитет](00_CONCEPTS/server_authority.md) |честная драма без DDA, UI-слои |
| **Фишка** | **[мутант](00_CONCEPTS/chaos.md)ы+[мем](00_CONCEPTS/chaos.md)ы как первоклассный режим** (MUTANGOL) | **тот же хаос как опциональный плагин** |

**Принцип:** одна предметная ядра → **две оболочки слоёв** (упрощение/разворачивание);
**общее:** физика-ядро, форматы-ruleset, [мем](00_CONCEPTS/chaos.md)ы-триггеры, честность-драма.

---

## 4. Эстафета архитектору (чек-лист входа)

1. Прочитать **`4.13` (anti-patterns)** и **`RULES_AUDIT_PLAN`** (правила —
   сверху вниз: канон → производные → [аркад](00_CONCEPTS/arcade.md)а).
2. Зафиксировать **оболочки** по матрице §3 (что упрощаем/разворачиваем).
3. Использовать **`football_math_analysis`** как формульное ядро (не
   переизобретать [Пуассон](00_CONCEPTS/poisson.md)/[xG](00_CONCEPTS/xg.md)/равновесия).
4. Включить **теневой слой** (dark_side) в менеджер-риски, **культуру**
   (locker_room) — в мораль-систему, **[мем](00_CONCEPTS/chaos.md)ы** (MUTANGOL) — в presentation.
5. План писать **новыми файлами** (не трогая базу): ссылки на слои —
   по таблице §2.

**База готова к эстафете. Архитектору — план; база — не трогать.**

## 5. Глоссарий и стандарт документации (как пользоваться)

### 5.1 Глоссарий-карта понятий
- **Вторая точка входа:** [00_GLOSSARY_AND_CONCEPT_MAP.md](./00_GLOSSARY_AND_CONCEPT_MAP.md)
  — алфавитно-тематический реестр всех терминов (блоки A–H: правила,
  физика, тактика/[раздевалка](00_CONCEPTS/locker_room.md), экономика/тень, математика, геймдев,
  [аркад](00_CONCEPTS/arcade.md)а/[мутант](00_CONCEPTS/chaos.md)ы, культура/ТВ). Каждая запись: определение →
  **Source of Truth** (якорная ссылка-канон) → **Cross** (смежное).

### 5.2 Машиночитаемая шапка (YAML Frontmatter)
Каждый файл базы начинается с валидного YAML-блока:

```yaml
---
doc_id: "layers.game_mechanics.2.1_match_simulation"
domain: "<rules | physics_engine | rpg_stats | tactics | management_economy | dark_side_lore | history_philosophy | math_metrics | gamedev_competitors | chaos_mode | ui_audio_world>"
target_product: "<both | full_sim_manager | arcade_roblox>"
summary: "<1 строка: содержимое>"
depends_on: ["<цели блока «Входные зависимости» подвала; пути от корня workspace>"]
last_updated: "2026-12-22"
---
```

- **Читать сверху вниз по `domain`** — быстрый фильтр темы;
- **`target_product`** — к какому продукту относится (матрица §3);
- **`depends_on`** — от каких файлов зависит (не наоборот читать).

### 5.3 TL;DR-блоки
Сразу после YAML — `> **Суть документа (TL;DR):** ...` (2–3 предложения:
о чём файл и какие решения закрывает). **Если TL;DR не отвечает на ваш
вопрос — файл можно не читать целиком**, уходите по якорю из глоссария.

### 5.4 Якорные ссылки и подвалы связей
- В конце каждого файла — раздел **«Куда смотреть дальше (Связанные
  разделы)»**: входные зависимости и исходящие связи — прямые ссылки
  с якорями `../папка/файл.md#якорь`;
- Якорь = заголовок: строчные, пробелы→`-`, пунктуация удалена;
- **Пять сквозных цепочек** прошиты подвалами: правила↔физика↔управление;
  метрики↔математика↔ИИ; тень↔экономика↔крахи↔кариера; [раздевалка](00_CONCEPTS/locker_room.md)↔
  мораль↔FM-диалоги; Roblox-конкуренты↔сетевая физика↔[мутант](00_CONCEPTS/chaos.md)ы.

### 5.5 Рекомендуемый порядок чтения для плана
1. **Этот файл** (дерево §1 → рубрикатор §2 → матрица §3 → чек-лист §4);
2. **Глоссарий** (найти каждый термин плана → канон-ссылка);
3. **`gamedev_industry_and_competitors/4.13`** (анти-паттерны — жёсткие
   ограничения плана);
4. **`game_mechanics/2.*`** (контракты подсистем) — по TL;DR+якорям,
   не целиком;
5. Остальное — точечно по таблице §2 и `depends_on`-цепочкам.

---



## 6. Полный реестр файлов базы (авто-генерация; обновлять при добавлении файлов — чек-лист конституции §6)

| Файл | domain | summary |
|---|---|---|
| `export/RULES_AUDIT_PLAN.md` | rules | Канон правил всех форматов: источники-своды, реестр ruleset, инвентарь, метрики-план, архи |
| `export/layers/00_ARCHITECT_GUIDE.md` | rules | Путеводитель архитектора: дерево базы, рубрикатор «где что смотреть», матрица2 продуктов,  |
| `export/layers/00_ASSUMPTIONS_REGISTER.md` | rules | Реестр допущений/гипотез/спорных мест базы: протокол статусов (допущение→подтверждено/опро |
| `export/layers/00_CONCEPTS/anti_cheat.md` | rules | Хаб понятия Античит: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/arcade.md` | rules | Хаб понятия Аркада (ARCADE_ROBLOX): все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/chaos.md` | rules | Хаб понятия Мутанты и мемы (CHAOS_MODE): все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/chemistry.md` | rules | Хаб понятия Сыгранность (chemistry): все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/club_archetypes.md` | rules | Хаб понятия Архетипы клубов: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/derby.md` | rules | Хаб понятия Дерби: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/determinism.md` | rules | Хаб понятия Детерминизм и seed: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/drama.md` | rules | Хаб понятия Драматургия и tension: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/ece.md` | rules | Хаб понятия ECE (expected calibration error): все упоминания в базе + проекция на наш прод |
| `export/layers/00_CONCEPTS/epv.md` | rules | Хаб понятия EPV (expected possession value): все упоминания в базе + проекция на наш проду |
| `export/layers/00_CONCEPTS/fans.md` | rules | Хаб понятия Болельщики и эмоции: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/fatigue.md` | rules | Хаб понятия Форма и усталость: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/ffp.md` | rules | Хаб понятия FFP / фейр-плей: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/fifty_one.md` | rules | Хаб понятия 50+1: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/funnels.md` | rules | Хаб понятия Воронки вовлечения: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/glazer_out.md` | rules | Хаб понятия Glazer Out (протесты): все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/injuries.md` | rules | Хаб понятия Травмы: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/k1k7.md` | rules | Хаб понятия K1–K7 (цели калибровки): все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/liveops.md` | rules | Хаб понятия LiveOps-циклы: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/locker_room.md` | rules | Хаб понятия Раздевалка: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/maslow.md` | rules | Хаб понятия Пирамида Маслоу: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/media_hype.md` | rules | Хаб понятия Медиа-волны и хайп: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/monetization.md` | rules | Хаб понятия Монетизация: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/monte_carlo.md` | rules | Хаб понятия Монте-Карло: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/obso.md` | rules | Хаб понятия OBSO (off-ball scoring opportunity): все упоминания в базе + проекция на наш п |
| `export/layers/00_CONCEPTS/offside.md` | rules | Хаб понятия Офсайд: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/penalties.md` | rules | Хаб понятия Пенальти: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/phases.md` | rules | Хаб понятия Фазы матча и матрица P: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/pitch_control.md` | rules | Хаб понятия Pitch control: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/poisson.md` | rules | Хаб понятия Пуассон (Poisson): все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/ppda.md` | rules | Хаб понятия PPDA: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/pressing.md` | rules | Хаб понятия Прессинг: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/pressure.md` | rules | Хаб понятия Pressure (давление прикрытия): все упоминания в базе + проекция на наш продукт |
| `export/layers/00_CONCEPTS/red_cards.md` | rules | Хаб понятия Красные карточки: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/referee_ai.md` | rules | Хаб понятия ИИ-судья: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/regens.md` | rules | Хаб понятия Регены и юниоры: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/retention.md` | rules | Хаб понятия Удержание (D1/D7/D30): все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/scouting.md` | rules | Хаб понятия Скаутинг: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/server_authority.md` | rules | Хаб понятия Сервер-авторитет: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/sim.md` | rules | Хаб понятия Симулятор (FULL_SIM_MANAGER): все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/storylines.md` | rules | Хаб понятия Сезонные сюжеты: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/tick.md` | rules | Хаб понятия Тик и тикрейт: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/tifo.md` | rules | Хаб понятия Тифо и хореография трибун: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/time_scale.md` | rules | Хаб понятия Сжатие времени матча: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/transfer.md` | rules | Хаб понятия Трансферный рынок: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/two_loop.md` | rules | Хаб понятия Двухконтурность (full-tick / quick-sim): все упоминания в базе + проекция на н |
| `export/layers/00_CONCEPTS/ultras.md` | rules | Хаб понятия Ультрас: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/unwritten.md` | rules | Хаб понятия Неписаные правила: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/utility.md` | rules | Хаб понятия Utility (утилита решений): все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/var.md` | rules | Хаб понятия ВАР (VAR): все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/wage.md` | rules | Хаб понятия Зарплаты и payroll: все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPTS/xg.md` | rules | Хаб понятия xG (expected goals): все упоминания в базе + проекция на наш продукт. |
| `export/layers/00_CONCEPT_INDEX.md` | rules | Индекс концепт-слоя: термин → хаб (все упоминания + наш контекст). Точка входа ИИ-агента. |
| `export/layers/00_GLOSSARY_AND_CONCEPT_MAP.md` | rules | Глоссарий-карта понятий (блоки A–I): термин → определение → Source of Truth-якорь → cross- |
| `export/layers/00_KB_CHANGELOG.md` | rules | Журнал правок базы знаний: построчные ссылочные записи «что/когда/тип/ссылка»; ведётся по  |
| `export/layers/00_KB_STANDARDS_AND_RULES.md` | rules | Конституция базы знаний: стандарты оформления, архитектура папок/SSOT, 11 домен, словари,  |
| `export/layers/README.md` | rules | Индекс слоёв базы: структура папок, аннотации документов, связи между слоями. |
| `export/layers/broadcast_our_match/21_tv_director_match.md` | ui_audio_world | Режиссёр трансляции: двухтраковая модель канала, план камер C1–C8, хронометраж канона, кон |
| `export/layers/broadcast_our_match/22_cameramen_match.md` | ui_audio_world | Операторы: ремесло взгляда, бригада C1–C8+R1–R2, разбор3 эпизодов канона, конфликты профес |
| `export/layers/broadcast_our_match/23_stadium_journalists_match.md` | ui_audio_world | Журналисты: три зоны=три правды (репортёр/ТВ/блогер), версии одного матча, конфликты [Сцен |
| `export/layers/broadcast_our_match/24_around_football_relationships.md` | ui_audio_world | Околофутбольные узлы: игроки/тренеры/судьи/фаны/семьи/медиа —8 связей и матрица рисков [Сц |
| `export/layers/broadcast_our_match/25_broadcast_camera_rules.md` | ui_audio_world | Правила трансляций: стандарт позиций FIFA/UEFA/LaLiga (Annex E), геометрия камер, роли, бю |
| `export/layers/broadcast_our_match/26_cameras_in_football_simulators.md` | ui_audio_world | Камеры в симуляторах: пресеты FC/eFootball/FM, слайдеры, моды «как ТВ», сравнение с реальн |
| `export/layers/broadcast_our_match/27_crowd_chants_matchday.md` | ui_audio_world | Стадионные кричалки/ритуалы: типы (call-and-response, хоры capo, гимны, минуты молчания),  |
| `export/layers/broadcast_our_match/28_anthem_moments_ceremony.md` | ui_audio_world | Гимны и пре-матч церемонии: UEFA-1992 (Britten/Handel), FIFA-гимн с1994, протокол нацгимно |
| `export/layers/engine_data/D0_engine_data_schema.md` | management_economy | Схема данных движка менеджера:5 таблиц (clubs, players, fixtures_history, market_values, i |
| `export/layers/engine_data/D1_clubs_leagues_dataset.md` | management_economy | Реальные данные клубов Эредивизи-2026/27:18 клубов (город, вместимость, история, титулы),  |
| `export/layers/engine_data/D2_squads_players_dataset.md` | management_economy | Данные игроков для движка: реальные бомбардиры и вратари всех18 клубов Эредивизи (сезоны20 |
| `export/layers/engine_data/D3_match_history_calibration.md` | management_economy | Калибровочный датасет: полная итоговая таблица Эредивизи2025/26 (fbref,18 клубов), вычисле |
| `export/layers/engine_data/D4_market_injuries_dataset.md` | management_economy | Модели вместо несуществующих открытых датасетов: формула трансферной стоимости [ДОПУЩЕНИЕ] |
| `export/layers/football_culture/alt_formats_culture/G1_street_football_culture.md` | history_philosophy | Улица: панна-кодекс, респект/стиль/музыка, форматы-контейнеры (1×1/3×3/квадрат). |
| `export/layers/football_culture/alt_formats_culture/G2_futsal_culture.md` | history_philosophy | Футзал: бразильская/испанские школы,5-й полевой, тактические фолы-ресурс. |
| `export/layers/football_culture/alt_formats_culture/G3_beach_winter_culture.md` | history_philosophy | Пляжный (шоу/карнавал) и зимний (суровость/оранжевый мяч) футболы: дух и характер. |
| `export/layers/football_culture/business/V1_club_business_archetypes.md` | management_economy | 5 архетипов клубного бизнеса (донор/мешок/50+1/лифт/любительский) с циклами и рисками. |
| `export/layers/football_culture/business/V2_media_hype_info_wars.md` | management_economy | Медиа-войны: инсайды-слухи, пресс-конференции-оружие, мем-троллинг, подпитка хаоса. |
| `export/layers/football_culture/dark_side/A1_match_fixing_betting.md` | dark_side_lore | Договорняки: организация синдикатов, продукты ставок/spot-fixing, детекция (Sportradar/Fed |
| `export/layers/football_culture/dark_side/A2_corruption_federation_referees.md` | dark_side_lore | Коррупция: откаты за права/выборы, судейская предвзятость, почему работает, игровой смысл. |
| `export/layers/football_culture/dark_side/A3_shadow_transfers_agents.md` | dark_side_lore | Теневые трансферы: агентские войны/серые комиссии, фиктивные сделки/обход FFP, шантаж конт |
| `export/layers/football_culture/dark_side/A4_doping_pharmacology.md` | dark_side_lore | Допинг: эволюция фармакологии, ВАДА/TUE-регуляция, цена форсированного восстановления. |
| `export/layers/football_culture/dark_side/A5_ultras_tribunes_politics.md` | dark_side_lore | Околофутбол: иерархия фан-движений, перфомансы/ритуал, тёмная сторона, игровой смысл. |
| `export/layers/football_culture/locker_room/B1_unwritten_rules_code.md` | rpg_stats | Неписаные правила: фэйр-плей-код, «грязный» тактический код, архетипы приёмов, смысл для и |
| `export/layers/football_culture/locker_room/B2_locker_room_anatomy.md` | rpg_stats | Анатомия раздевалки: кланы, капитан-иерархия, посвящения, сливы тренера, эффект нового тре |
| `export/layers/football_culture/locker_room/B3_player_coach_psychology.md` | rpg_stats | Психика: синдромы игроков (2-й сезон/звёздная болезнь/страх пенальти/выгорание), тренеры,  |
| `export/layers/football_language/01_on_field_callouts_slang.md` | rules | Команды и жаргон игроков на поле: короткие вызовы (man on/time/turn…), локализации по язык |
| `export/layers/football_language/02_referee_commands_signals.md` | rules | Судейский язык: свисток-паттерны, формализованные жесты (IFAB), вербальные команды (Advant |
| `export/layers/football_math_analysis/00_control_stand.md` | math_metrics | Единый числовой стенд А vs Б: таблица5 матчей, агрегаты, производные, соглашения [СТЕНД]. |
| `export/layers/football_math_analysis/01_probability_and_statistics.md` | math_metrics | Вероятности/статистика: Пуассон, Байес, xG, PPDA, EMA — аппарат, формулы, стенд, применени |
| `export/layers/football_math_analysis/02_graph_theory.md` | math_metrics | Графы: эволюция пасов, PageRank, центральность — аппарат, формулы, стенд, применение. |
| `export/layers/football_math_analysis/03_euclidean_geometry.md` | math_metrics | Евклидова геометрия: кинематика, Pitch Control, Вороной, гомография — формулы и стенд. |
| `export/layers/football_math_analysis/04_non_euclidean/04a_spherical_ball_geometry.md` | math_metrics | Сферическая геометрия мяча S²: вращение, эффект Магнуса, дуги — формулы и стенд. |
| `export/layers/football_math_analysis/04_non_euclidean/04b_hyperbolic_tactics.md` | math_metrics | Гиперболическая геометрия H² как пространство представления тактики — формулы и стенд. |
| `export/layers/football_math_analysis/04_non_euclidean/04c_riemannian_state_space.md` | math_metrics | Риманова геометрия: многообразие состояний команды, метрика-форма — формулы и стенд. |
| `export/layers/football_math_analysis/05_mathematical_analysis.md` | math_metrics | Матанализ: xG-поверхность, оптимизация, временные ряды — формулы и стенд. |
| `export/layers/football_math_analysis/06_game_theory.md` | math_metrics | Теория игр: пенальти-равновесие, Нэш, аутдрафтинг — формулы и стенд. |
| `export/layers/football_math_analysis/07_pipeline_and_priorities.md` | math_metrics | Итоговый пайплайн: L1 event → L2 CV → L3 трекинг, формулы-вехи, приоритеты данных. |
| `export/layers/football_math_analysis/08_epv.md` | math_metrics | EPV (Expected Possession Value): ожидаемая ценность владения — формула, компоненты (Pitch  |
| `export/layers/football_math_analysis/09_obso_off_ball_scoring_opportunity.md` | math_metrics | OBSO (Off-Ball Scoring Opportunity): шанс гола без мяча по Spearman-2018 — формула (score  |
| `export/layers/football_math_analysis/README.md` | math_metrics | Индекс матбазы: дерево разделов, антигаллюционационные правила, навигация, стенд-соглашени |
| `export/layers/foundations/01_club_structure_and_ecosystem.md` | management_economy | Структура клуба: типология по5 осям, карта ролей/решений, внешнее окружение, эпистемология |
| `export/layers/foundations/02_origin_history_gentlemens_clubs.md` | history_philosophy | История зарождения клубов (таверны/школы/1863), вертикаль власти, любители vs профессионал |
| `export/layers/foundations/06_proto_football_world.md` | history_philosophy | Протофутбол народов мира: независимые изобретения, раскол1863–71, прямые потомки и архаики |
| `export/layers/foundations/15_philosophy_of_football.md` | history_philosophy | Философия футбола: Хуизинга и «магический круг», Кройф-геометрия, школы как философии, фил |
| `export/layers/foundations/16_air_disasters_rebuild.md` | history_philosophy | Авиакатастрофы в футболе и восстановление: Суперга-1949 (Торино), Мюнхен-1958 (Ман Юнайтед |
| `export/layers/future/14_future_of_football.md` | history_philosophy | Будущее: Суперлига-3 жизни, реформы турниров, санкции,7 трендов,3 сценария2035. |
| `export/layers/game_analytics/M1_monetization_analytics.md` | math_metrics | Аналитика монетизации: бенчмарки ARPDAU/IAP-конверсий по моделям F2P (с честной оценкой ка |
| `export/layers/game_analytics/M2_engagement_funnels.md` | math_metrics | Воронки вовлечения и монетизации: бенчмарки удержания D1/D7/D30 (GameAnalytics/Adjust/жанр |
| `export/layers/game_analytics/M3_popular_mechanics.md` | math_metrics | Справка-аналитика популярных игровых механик: таксономия GameRefinery (4 категории/12 жанр |
| `export/layers/game_analytics/M4_player_behavior_patterns.md` | math_metrics | Аналитика паттернов поведения игроков: таксономия Бартла (4 типа/8 подтипов, ограничения), |
| `export/layers/game_mechanics/2.10_audio_commentary_atmosphere.md` | ui_audio_world | Аудио: крауд-система/кричалки, звуки покрытий, динамический комментарий, мем-вставки хаос- |
| `export/layers/game_mechanics/2.11_match_simulation_modes.md` | physics_engine | Режимы симуляции матча: Прогноз (Fast-Sim, без движка) vs Полный прогон (Full-Tick, наш дв |
| `export/layers/game_mechanics/2.12_match_time_compression.md` | rules | Время матча: реальность (90'+остановки) vs игра (EA6'/тайм, eFootball5',3–20' опции), коэф |
| `export/layers/game_mechanics/2.13_fluid_formations_inmatch_dynamics.md` | tactics | Динамическое взаимодействие22 игроков: гибкие схемы (фазовый морфинг4-3-3→3-2-5, контрпрес |
| `export/layers/game_mechanics/2.14_chemistry_partnerships_soft_integration.md` | rpg_stats | Сыгранность и связки: накопление дуэтов/треугольников, влияние тактики клуба на профиль, о |
| `export/layers/game_mechanics/2.15_balance_constants_tables.md` | math_metrics | Таблицы баланса: покрытия/погода (дополнение к μ/e из2.1), формулы «атрибуты/сыгранность → |
| `export/layers/game_mechanics/2.16_netcode_multiplayer_sim_loops.md` | physics_engine | Сетевая архитектура: сервер-авторитет (дополнение к2.1 §6), интерполяция/prediction, антич |
| `export/layers/game_mechanics/2.17_procedural_regens_events_liveops.md` | ui_audio_world | Процедурный мир и LiveOps: генератор регенов (имена/атрибуты/потолок/скрытые черты со связ |
| `export/layers/game_mechanics/2.18_training_drills_methods.md` | rules | Методика тренировок: rondo (каталог форматов), прессинг-триггеры, SSG, периодизация — конт |
| `export/layers/game_mechanics/2.19_kit_uniform_customization.md` | rules | Форма/экипировка (kit): обязательный состав Law4, цвета/контраст UEFA, номера → customizat |
| `export/layers/game_mechanics/2.1_match_simulation.md` | physics_engine | Симуляция матча: tick-модель, поверхности/погода, действия+P_success, судейство, форматы,  |
| `export/layers/game_mechanics/2.20_ball_eras_registry.md` | rules | Эпохи футбольных мячей (1930→Trionda-2026): панели/материалы/аэродинамика → ball_registry+ |
| `export/layers/game_mechanics/2.21_tactics_ai_presets_registry.md` | rules | Реестр тактического конструктора → пресеты ИИ:4 фазы, схемы, formula a*, реакция ИИ-соперн |
| `export/layers/game_mechanics/2.22_ball_aerodynamics_specs.md` | rules | Аэродинамика мяча (drag crisis, knuckle, Magnus) + техтребования FIFA Quality → числа для  |
| `export/layers/game_mechanics/2.23_ball_era_aerodynamics.md` | rules | Аэродинамика восьми эпох мяча (vcrit/швы/Cd/knuckle по ветротоннельным измерениям) → уточн |
| `export/layers/game_mechanics/2.24_match_event_taxonomy.md` | rules | Таксономия матчевых событий по канонам Opta/Wyscout → категории event bus и правила stats_ |
| `export/layers/game_mechanics/2.25_coaching_philosophies_registry.md` | rules | Тренерские философии:5 школ,4 компонента, индекс per-coach файлов (coaches/), литература/р |
| `export/layers/game_mechanics/2.26_rest_defence_transitions.md` | rules | Rest-defence/rest-attack: профили2+1/3+2/5+1, формы1-2-1/2-3/3-3, plus-one, loss-line, ста |
| `export/layers/game_mechanics/2.27_tactical_periodization.md` | rules | Тактическая периодизация (Фраде):4 момента игры, макро/мезо/микро-принципы, морфоцикл Sun– |
| `export/layers/game_mechanics/2.28_eredivisie_club_dna.md` | rules | ДНК клубов Эредивизи-2026/27 (D1×2.25): Ajax-позиционная, PSV-Босз-прессинг, Feyenoord-кон |
| `export/layers/game_mechanics/2.29_set_pieces_schemes.md` | rules | Стандарты: атака-схемы угловых (flick/train/short/third-man/edge), инсвинг>аутсинг, гибрид |
| `export/layers/game_mechanics/2.2_formats_integrator.md` | rules | Интегратор форматов: master-таблица параметров ruleset, судейские нюансы/фолы (Этап1), арк |
| `export/layers/game_mechanics/2.30_goalkeeper_training.md` | rules | Вратарская подготовка: структура сессии (4 блока/6-4-2), set-position (+20% сейва, грейдин |
| `export/layers/game_mechanics/2.31_performance_metrics_canon.md` | rules | Канон метрик: PPDA (<8/11-12/14+, зоны, intent≠quality), field tilt (формула, пары-диагноз |
| `export/layers/game_mechanics/2.32_tactical_schools_genealogy.md` | rules | Генеалогия тактических школ:2-3-5→WM→катеначчо→тотал-футбол→Сакки→тики-така→гегенпрессинг→ |
| `export/layers/game_mechanics/2.33_game_state_schools.md` | rules | Школы счёт-состояния: even/positive/negative, архетипы-ведения (Моуринью-засов/Пеп-La-Paus |
| `export/layers/game_mechanics/2.34_tactics_timeline.md` | rules | Таймлайн-эволюции тактик с-датами (1870s→2020s: пирамида→WM→4-2-4→катеначчо→тотал→Сакки→пр |
| `export/layers/game_mechanics/2.35_counter_structures.md` | rules | Контр-структуры «схема ломает схему»: back-three vs2-ST-воронка-Симеоне (3v2-схлопывание), |
| `export/layers/game_mechanics/2.3_players_attributes_roles.md` | rpg_stats | Игроки: каталог атрибутов, позиции/роли, физиология/усталость/травмы, возраст/академия/раз |
| `export/layers/game_mechanics/2.4_tactics_schemes_staff.md` | tactics | Тактика: конструктор фаз/схем/прессинга, персонал клуба, ИИ-соперники. |
| `export/layers/game_mechanics/2.5_club_management_economy_atmosphere.md` | management_economy | Менеджмент: трансферы/скаутинг/контракты, финансы/инфраструктура/FFP, психология/раздевалк |
| `export/layers/game_mechanics/2.6_world_structure_leagues.md` | rules | Мир: системы турниров (лиги/конференции/кубки), регламенты и календарь. |
| `export/layers/game_mechanics/2.7_game_modes.md` | rules | Режимы: полный список входов (кариера/быстрый матч/онлайн/хаос), общие системы, баланс про |
| `export/layers/game_mechanics/2.8_ux_ui_controls.md` | ui_audio_world | UX/UI и управление: слоистый UI менеджера, HUD аркады, схемы ввода (клавиши/геймпад/тач),  |
| `export/layers/game_mechanics/2.9_worldgen_schedules_bg_sim.md` | ui_audio_world | Генерация мира: календари (circle/constraints/кубки), процедурные клубы, фоновая quick-sim |
| `export/layers/game_mechanics/coaches/2.25.10_michels.md` | rules | Михелс: тотальный футбол S4-отец, cover-and-replace,4-3-3-1970, офсайд-ловушка Blankenburg |
| `export/layers/game_mechanics/coaches/2.25.11_herrera.md` | rules | Эррера: катеначчо S3-отец,5-3-2+либеро Пиччи, «3 паса до штрафной», атакующий Фаччетти → п |
| `export/layers/game_mechanics/coaches/2.25.12_simeone.md` | rules | Симеоне: cholismo S3×S4, узкий4-4-2-банки ≤25 м, фаннел-ловушки флангов,26 пропусков-2013/ |
| `export/layers/game_mechanics/coaches/2.25.13_nagelsmann.md` | rules | Нагельсманн: морфинг-формации (3-2-4-1/4-2-3-1), роли вместо зон, press волны, «5 линий/3  |
| `export/layers/game_mechanics/coaches/2.25.14_conte.md` | rules | Конте:3-5-2/3-4-3-прагматизм, винг-бэки-двигатель, интенсивность+ман-менеджмент → пресет S |
| `export/layers/game_mechanics/coaches/2.25.15_allegri.md` | rules | Аллегри: результативный прагматизм S3,4-4-2-дефолт, адаптация-сценарии (инверсии/длинные/м |
| `export/layers/game_mechanics/coaches/2.25.16_gasperini.md` | rules | Гасперини: ман-ориентированный прессинг,3-4-2-1, box-midfield, фланг-катбэки, хаос-персона |
| `export/layers/game_mechanics/coaches/2.25.17_bielsa.md` | rules | Бьелса: ман-опека со свободным ЦЗ, перегруз-недогруз-принцип,4-1-4-1, ловушки+интенсивност |
| `export/layers/game_mechanics/coaches/2.25.18_dezerbi.md` | rules | Де Дзерби: провокация-давления/искусственный переход, штык-под-мяч, двойной опорник, third |
| `export/layers/game_mechanics/coaches/2.25.19_ancelotti.md` | rules | Анчелотти: система-под-игроков (4-4-2-любимое), компактный mid-block15.1 мин, «менять одну |
| `export/layers/game_mechanics/coaches/2.25.1_lobanovsky.md` | rules | Лобановский: научный метод (ТТД/Зеленцов), контрпрессинг-пионер, модель соперника,4-4-2/ро |
| `export/layers/game_mechanics/coaches/2.25.20_arteta.md` | rules | Артета: инвертный-ФБ→3-2-5/бокс, «пять-линий-атаки», позиционность-против-ман-опеки-ротаци |
| `export/layers/game_mechanics/coaches/2.25.21_vangal.md` | rules | Ван Гал: философия>система (4-3-3↔5-3-2-по-кадру), ЧМ-2014-контр-на-Испанию, юность-40-деб |
| `export/layers/game_mechanics/coaches/2.25.22_zidane.md` | rules | Зидан:3×ЛЧ-подряд (один-XI-2017/18), ротация-кадров-как-инструмент,4-3-3↔ромб-Иско, фланги |
| `export/layers/game_mechanics/coaches/2.25.23_enrique.md` | rules | Энрике: позиционка-5-линий, «перегрузить-чтобы-изолировать»,3-2-5↔4-1-4-1-с-ман-опекой, го |
| `export/layers/game_mechanics/coaches/2.25.24_diniz.md` | rules | Диниз: антипозиционность (Dinizismo), притяжение-пресса-комбо/дриблингом, карусель-кикоффо |
| `export/layers/game_mechanics/coaches/2.25.25_ferguson.md` | rules | Фергюсон: хамелеон-эволюция (4-4-2→Кантона-10→после-Моуринью4-3-3/CR7-Тевес79), реакция-на |
| `export/layers/game_mechanics/coaches/2.25.26_wenger.md` | rules | Венгер: Несокрушимые (49-без-поражений,4-4-2→4-2-3-1), «переделал-каждого-в-техника», атак |
| `export/layers/game_mechanics/coaches/2.25.27_kachalin.md` | rules | Качалин: атака-как-главная-цель (цитата), первый-Кубок-Европы-1960, преемственность-сборно |
| `export/layers/game_mechanics/coaches/2.25.28_slugky.md` | rules | Слуцкий: два-кита (отношения+тактика), письма-счастья/индивидуализация, аналитика-ЦСКА (xG |
| `export/layers/game_mechanics/coaches/2.25.29_chernyshov.md` | rules | Черчесов: прагматизм-ЧМ-2018 (низкий-блок+стандарты, Испания-1:1-пенальти), разбор-соперни |
| `export/layers/game_mechanics/coaches/2.25.2_sacchi.md` | rules | Сакки:4-4-2 зонная, компактность ≤25 м, офсайд-ловушка, три типа прессинга, shadow-play →  |
| `export/layers/game_mechanics/coaches/2.25.3_mourinho.md` | rules | Моуринью: прагматизм S3, тактическая периодизация Фраде (4 момента), низкий блок/контратак |
| `export/layers/game_mechanics/coaches/2.25.4_guardiola.md` | rules | Гвардиола: позиционная игра S1, полу-зоны/инверсии, build-up+rest-defence, false9 → пресет |
| `export/layers/game_mechanics/coaches/2.25.5_sarri.md` | rules | Сарри: вертикальная позиционная (S1-вариант), региcта/меzzala, circuits/third-man, темп-ри |
| `export/layers/game_mechanics/coaches/2.25.6_berdyev.md` | rules | Бердыев: компактный блок S3×S4, дозированный прессинг,4-4-2/позднее5-3-2, матёрый опорник  |
| `export/layers/game_mechanics/coaches/2.25.7_klopp.md` | rules | Клопп: гегенпрессинг S2,5-секундное правило, триггеры, компактность35–40 м, эволюция Dortm |
| `export/layers/game_mechanics/coaches/2.25.8_rangnick.md` | rules | Рангник: школа Red Bull, метрики8 с отбор/10 с удар, пространственные триггеры,4-2-2-2, ac |
| `export/layers/game_mechanics/coaches/2.25.9_cruyff.md` | rules | Кройф: отец позиционной игры S1,4-3-3 «5 линий», блок45×60 м/9 м, диагонали,3-4-3 Barcelon |
| `export/layers/gamedev_industry_and_competitors/4.10_roblox_sls_touch.md` | gamedev_competitors | SLS/Touch: прилипание vs хитбокс, индикаторы силы/подкрутки, подкаты/дайвинги. |
| `export/layers/gamedev_industry_and_competitors/4.11_roblox_tps_street.md` | gamedev_competitors | TPS Street: ручной контроль/финты/навесы, кланы/лиги — хардкор-ниша Roblox. |
| `export/layers/gamedev_industry_and_competitors/4.12_roblox_simulators.md` | gamedev_competitors | Goal Kick/SSL-симуляторы: прокачка удара, питомцы/бусты, дейлики/ребирты/трейды/косметика. |
| `export/layers/gamedev_industry_and_competitors/4.13_anti_patterns.md` | gamedev_competitors | Реестр анти-паттернов: рельсы/DDA/инфляция/имба-мета/UI-ад/рассинхрон + чек-лист плана. |
| `export/layers/gamedev_industry_and_competitors/4.14_roblox_architecture.md` | gamedev_competitors | Архитектура Roblox: клиент-серверная модель, репликация, контейнеры дата-модели, Script/Lo |
| `export/layers/gamedev_industry_and_competitors/4.15_roblox_engine_rules.md` | gamedev_competitors | Правила движка Roblox: бюджет60 FPS/16.67 мс, event-driven код, физика60/120/240 Гц, strea |
| `export/layers/gamedev_industry_and_competitors/4.16_roblox_app_writing_rules.md` | gamedev_competitors | Правила написания приложений (опытов) на Roblox: структура проекта, серверная безопасность |
| `export/layers/gamedev_industry_and_competitors/4.17_roblox_platform_rules.md` | gamedev_competitors | Правила площадки Roblox: Community Standards (безопасность/гражданность/доверие/приватност |
| `export/layers/gamedev_industry_and_competitors/4.1_aaa_ea_sports_fc.md` | gamedev_competitors | EA Sports FC: HyperMotion/Motion Matching, сетевой код22 игроков, UT-монетизация, ошибки E |
| `export/layers/gamedev_industry_and_competitors/4.2_aaa_efootball.md` | gamedev_competitors | eFootball: физика мяча-твёрдого тела, Player ID, провал UE-запуска2022 при F2P. |
| `export/layers/gamedev_industry_and_competitors/4.3_aaa_football_manager.md` | gamedev_competitors | FM: вероятностные деревья, БД500к/регены/скаутинг, боли (чит-мета/диалоги/микроменеджмент) |
| `export/layers/gamedev_industry_and_competitors/4.4_indie_rematch.md` | gamedev_competitors | Rematch:5×5 от3-го лица, одно тело=один игрок, без фолов, паркур/комбо. |
| `export/layers/gamedev_industry_and_competitors/4.5_indie_physics_soccer.md` | gamedev_competitors | PSO/Supraball/Rocket League: контакт-физика без рельсов, сервер-авторитет против читов. |
| `export/layers/gamedev_industry_and_competitors/4.6_indie_arcade_classics.md` | gamedev_competitors | Sociable/Kopanito/Street/Volta: комбо-финты, суперудары, борт-отражения, juice. |
| `export/layers/gamedev_industry_and_competitors/4.7_mobile_match_games.md` | gamedev_competitors | Mobile-матч: стик+свайпы, короткие сессии, гача; DLS = баланс матч+стройка клуба. |
| `export/layers/gamedev_industry_and_competitors/4.8_mobile_managers_narrative.md` | gamedev_competitors | Mobile-менеджеры: Top Eleven/OSM (10-15 мин/день, асинхрон), Score! Hero (нарратив-эпизоды |
| `export/layers/gamedev_industry_and_competitors/4.9_roblox_anime_blue_lock.md` | gamedev_competitors | Blue Lock-хиты Roblox: Flow/awakening, гача-стили, дриблинг-рывки, вирусность. |
| `export/layers/national_teams/01_powerhouses_reference.md` | rules | Сборные-справочник: титулы ЧМ (1930–2026), тренеры-победители, тактические идентичности ве |
| `export/layers/national_teams/02_pre_tournament_problems.md` | rules | Проблемы сборных перед большими турнирами: календарь/усталость клубов, дефицит окон FIFA,  |
| `export/layers/national_teams/03_denmark_euro92_case.md` | rules | Феномен Дании-1992: замена Югославии за10 дней, конфликт со стилем,5-3-2 Нильсена, back-pa |
| `export/layers/national_teams/04_schools_philosophies.md` | rules | Национальные школы-как-философии: матрица нация→философия→S-школа→пресет (Нидерланды/Итали |
| `export/layers/people/07_medicine_block.md` | rpg_stats | Медицина: хронология до биопаспорта, допинг-бой, кардиология, что медицина изменила в игре |
| `export/layers/people/08_coaching_art_development.md` | rpg_stats | Эволюция тренерского/менеджерского/скаутского искусства: эпохи тактики, методы, системы по |
| `export/layers/people/09_footballer_class_and_media_figures.md` | management_economy | Класс футболистов: от рабочего к медийной звезде, две «заслуженности» (спорт/деньги), влия |
| `export/layers/people/19_coaches_typology.md` | tactics | Тренеры:6 типов по стилю,3 философских лагеря, география/образование, рынок труда. |
| `export/layers/people/20_scouts_typology.md` | rpg_stats | Скауты: структура служб/сетей, методы поиска, критерии отбора, цена ошибок. |
| `export/layers/people/21_academy_philosophies.md` | rpg_stats | Философии академий-развития: три-модели (La Masia =3-столпа/IDP, Ajax De Toekomst = TIPS/4 |
| `export/layers/people/22_coach_market_events.md` | rpg_stats | Тренерский рынок-события: хронометраж-увольнений (UEFA1.31г, PL0.87г/474-дня,44%-за-год),  |
| `export/layers/philosophy_analyses/aristotle_virtue_mean_football.md` | history_philosophy | Аристотелизм: телос (гол), золотая середина тактики, команда>игрока, форма/материя. |
| `export/layers/philosophy_analyses/derrida_play_deconstruction_football.md` | history_philosophy | Дерида/Витгенштейн/Гадамер: деконструкция бинарностей, правила=языковая игра, игра-событие |
| `export/layers/philosophy_analyses/existentialism_sartre_camus_football.md` | history_philosophy | Экзистенциализм: Сартр (другая команда, судья-одиночество), Камус (нравственность поля). |
| `export/layers/philosophy_analyses/nietzsche_will_to_power_football.md` | history_philosophy | Ницше: excellence vs правило, «рабская» негативная игра, дионисийское/аполлоновское. |
| `export/layers/philosophy_analyses/plato_ideal_forms_football.md` | history_philosophy | Платон: идеальная форма игры и игрока, канон-как-идея, красота vs результат. |
| `export/layers/philosophy_analyses/pythagoras_numbers_geometry_football.md` | history_philosophy | Пифагореизм: число/геометрия/гармония, ритмомахия → статистика и анализ. |
| `export/layers/power_economy/03_politics_money_power.md` | management_economy | Политика/деньги/власть: спорт-вошинг, коррупция FIFA2015, четыре денежных сдвига, кейс Абр |
| `export/layers/power_economy/16_economy_football_marx_maslow.md` | management_economy | Экономика: марксистский разбор, пирамида Маслоу (клуб/игрок/болельщик),3 теории (игры/пове |
| `export/layers/power_economy/17_sponsors.md` | management_economy | Спонсоры: виды мест, хронология/рекорды, уход беттинга2026/27, отраслевая карта, власть сп |
| `export/layers/power_economy/18_sports_corporations.md` | management_economy | Корпорации над клубами: Adidas–Nike, продавцы данных, агенты-посредники, MCO/PE-фонды, мед |
| `export/layers/society_media/04_fans_emotions_society.md` | ui_audio_world | Фаны: механика чувства, трибунная культура/протесты, трагедии-регуляторы, эмоции против де |
| `export/layers/society_media/13_media_influence.md` | ui_audio_world | Медиа-волны (газеты→радио→ТВ→кабель→интернет) и влияние на экономику/менеджмент/игру/фанов |
| `export/layers/specs/ai/opponent_managers.md` | management_economy | GAP-6: ИИ-менеджеры-соперники — архетипы, utility-функции решений, рисковые профили, реакц |
| `export/layers/specs/architecture/build_and_publish_pipeline.md` | physics_engine | Тулчейн сборки и публикации: git→TS→rbxtsc→Rojo→.rbxl (наш канон, проверен CI); что из «об |
| `export/layers/specs/architecture/determinism_and_saves.md` | physics_engine | GAP-3: детерминизм и сейвы — seed/PRNG, иммутабельный порядок шагов, формат сейва (состоян |
| `export/layers/specs/architecture/engine_architecture.md` | physics_engine | GAP-3: архитектура симулятора — event-driven + фиксированный такт, сервер-авторитет, модул |
| `export/layers/specs/architecture/performance_tiers.md` | physics_engine | GAP-3: тиры производительности — что считать точно при ×1/×60/×240, что статистически, бюд |
| `export/layers/specs/career/player_development.md` | management_economy | GAP-4: развитие игрока — кривые роста по возрасту, тренировочные нагрузки, форма/усталость |
| `export/layers/specs/career/transfer_market.md` | management_economy | GAP-5: трансферный рынок — формула цены, поведение ИИ-клубов (архетипы), окна, продажа/пок |
| `export/layers/specs/career/wage_model.md` | management_economy | GAP-5: зарплатная модель — формула зарплаты, зарплатный потолок к выручке, рост по контрак |
| `export/layers/specs/content/name_generation.md` | rules | GAP-11: генерация имён — пулы по нациям, имена игроков-регенов, названия клубов, уникально |
| `export/layers/specs/content/season_storylines.md` | rules | GAP-12: генератор сезонных сюжетов — дуга доска→кризис→восстановление, таблица событий с в |
| `export/layers/specs/experience/match_experience.md` | ui_audio_world | GAP-7: ощущение матча — кривая напряжения90 минут, генератор ключевых моментов, что видит/ |
| `export/layers/specs/qa/balance_protocol.md` | physics_engine | GAP-8: методология балансировки — прогон10⁴ матчей, сбор распределений, сверка с реальными |
| `export/layers/specs/qa/qa_strategy.md` | physics_engine | GAP-9: стратегия тестов симуляции — пирамида (детерминизм, мета, перф, ИИ, регресс), smoke |
| `export/layers/specs/simulation/S1_match_loop.md` | physics_engine | L3-спецификация главного цикла матча: входы/выходы, модель времени (такт × k_time), псевдо |
| `export/layers/specs/simulation/S2_xg_function.md` | physics_engine | L3-спецификация xG-функции: форма модели (логистика vs градиентный бустинг), факторы удара |
| `export/layers/specs/simulation/S3_phase_transitions.md` | physics_engine | L3-спецификация фазовых переходов матча: марковский автомат состояний (BUILDUP/MID/FINAL/S |
| `export/layers/specs/simulation/S4_agent_decision.md` | physics_engine | L3-спецификация решений агентов: utility-модель действий (плюм/удар/дриблинг/прессинг) с ш |
| `export/layers/specs/ui/ui_map.md` | ui_audio_world | GAP-10: экранная карта менеджера — дерево навигации, день-за-днём, матч-дей HUD, progressi |
| `export/layers/world_map/05_boom_bust_cases.md` | history_philosophy | Таксономия владельцев и хронологии падений/взлётов: Анжи, Leeds, Rangers, Parma, Leicester |
| `export/layers/world_map/10_countries_federations.md` | history_philosophy | Страны/федерации: FIFA и6 конфедераций, великая пятёрка, три типа футбольных государств. |
| `export/layers/world_map/11_clubs_boom_bust_by_country.md` | history_philosophy | Клубы по странам: Россия-патроны, Англия-пирамиды, Италия-концерны, Германия-институты, Юж |
| `export/layers/world_map/12_lower_amateur_alternative_leagues.md` | history_philosophy | Низшие/любительские/альтернативные лиги: пирамиды Англии/Германии, Медиалига, «вне пирамид |
| `export/layers/world_map/13_premier_league_regulations.md` | history_philosophy | АПЛ: регламент-2025/26 →2026/27 — состав25/homegrown8, уход PSR (14:6,21.11.2025), SCR85%+ |
| `export/layers/world_map/14_la_liga_regulations.md` | history_philosophy | Ла Лига: индивидуальные лимиты LCPD (правила1:1/1:2), минимум30% оборота, временные визы,  |
| `export/layers/world_map/15_conederation_tournaments.md` | history_philosophy | Конфедерации: UEFA FSR (football earnings60/90 млн €, SCR70% с2025/26, санкции30.06.2026), |

## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [Конституция](00_KB_STANDARDS_AND_RULES.md#6-чек-лист-синхронизации-прогнать-перед-завершением-любой-правки) — норматив оформления; [Глоссарий](00_GLOSSARY_AND_CONCEPT_MAP.md#блок-a-игровые-форматы-и-правила) — реестр понятий-приложение.
- **Исходящие связи (где это используется):** [Глоссарий понятий](00_GLOSSARY_AND_CONCEPT_MAP.md#00-глоссарий-и-карта-понятий-glossary-concept-map) — термин → канон-якорь.
