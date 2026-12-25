---
doc_id: "layers.engine_data.D0_engine_data_schema"
domain: "management_economy"
target_product: "both"
summary: "Схема данных движка менеджера:5 таблиц (clubs, players, fixtures_history, market_values, injuries), правила источников, чек-лист полноты GAP-1 и протокол обновления данных."
concepts: ["injuries", "transfer"]
depends_on: ["export/layers/game_mechanics/2.3_players_attributes_roles.md", "export/layers/game_mechanics/2.5_club_management_economy_atmosphere.md", "export/layers/game_mechanics/2.6_world_structure_leagues.md", "export/layers/00_KB_STANDARDS_AND_RULES.md", "export/layers/00_ASSUMPTIONS_REGISTER.md", "export/ENGINE_READINESS_GAPS.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Каркас слоя данных для движка: какие таблицы нужны, какие колонки и откуда они берутся (SSOT-перекрёстки в2.3/2.5/2.6/мат-разделы), правила «только реальный источник или [ДОПУЩЕНИЕ]» и живой чек-лист полноты GAP-1. Это D0 — остальные файлы D1–D4 наполняют таблицы реальными данными.

# D0 — Схема данных движка: таблицы, источники, полнота

## 1. Назначение слоя

Слой `engine_data/` закрывает **GAP-1 аудита готовности движка**
([ENGINE_READINESS_GAPS §3](../../ENGINE_READINESS_GAPS.md#3-чего-не-хватает-12-пробелов-по-приоритету)) —
«реальных данных нет». Правила слоя:

1. **Каждая цифра — либо реальный источник с URL и датой снимка, либо маркер `[ДОПУЩЕНИЕ]`** с планом проверки
   (конституция [§5.3 Антигаллюцинации](../00_KB_STANDARDS_AND_RULES.md#53-антигаллюцинации-числа-и-факты)).
2. **Данные не дублируются** — SSOT внешних таблиц остаётся на источнике (fbref/Wikipedia); здесь — снимок
   для калибровки + ссылка.
3. **Каждое допущение слоя регистрируется** в
   [реестре допущений §3.1](../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо)
   по протоколу [§5.5 конституции](../00_KB_STANDARDS_AND_RULES.md#55-статусы-утверждений-слой-эволюции-допущений).
4. **История изменений** ведётся в каждом файле слоя (§ «История изменений»).

## 2. Таблица `clubs` (клубы)

| Колонка | Тип | Источник / SSOT | Статус |
|---|---|---|---|
| `club_id` | строка (slug) | внутренний ключ | ✅ задан в [D1](D1_clubs_leagues_dataset.md#2-реестр-клубов-эредивизи-сезона202627) |
| `name` | строка | fbref/Wikipedia | ✅ D1 |
| `city` | строка | Wikipedia (Eredivisie → Current teams) | ✅ D1 |
| `stadium_capacity` | int | Wikipedia (там же) | ✅ D1 |
| `seasons_in_league`, `titles` | int | Wikipedia | ✅ D1 |
| `avg_attendance` | int | fbref (колонка Attendance) | ✅ D1 |
| `position_prev_season` | int | fbref итоговая таблица | ✅ D1 |
| `budget`, `reputation`, `staff` | int | **нет реального открытого источника** | ⏳ `[ДОПУЩЕНИЕ]` — модель в D4 |

## 3. Таблица `players` (игроки)

| Колонка | Тип | Источник / SSOT | Статус |
|---|---|---|---|
| `player_id`, `name`, `club_id`, `position` | строка | fbref squads | ✅ [D2](D2_squads_players_dataset.md) (бомбардиры/вратари всех клубов) |
| `age`, `nationality` | int/строка | fbref player pages | ⏳ точечно (звёзды), добор — протокол D2 §5 |
| Атрибуты `a_k ∈ [0,100]` | int | **каталог и формулы — [2.3 §2.1](../game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог) (SSOT)** | ⏳ шаблоны `[ДОПУЩЕНИЕ]` в D2 §4 |
| `form`, `fitness`, `morale` | float | runtime-состояния движка (формулы [2.3 §2.1](../game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог)) | 🔄 считаются симуляцией |
| `contract_until`, `wage` | дата/int | **открытых источников нет** | ⏳ `[ДОПУЩЕНИЕ]` — модель D4 |

## 4. Таблица `fixtures_history` (история матчей — калибровка)

| Колонка | Тип | Источник / SSOT | Статус |
|---|---|---|---|
| `season`, `rk`, `MP/W/D/L/GF/GA/Pts` | int | fbref итоговые таблицы | ✅ [D3](D3_match_history_calibration.md) — полный сезон2025/26 |
| `home_pts_share`, `goals_per_match` и др. производные | float | вычислены из предыдущих (формулы — [мат01 §2](../football_math_analysis/01_probability_and_statistics.md#2-метрики-и-формулы)) | ✅ D3 |
| `match_level` (счёт по турам) | строка | fbref match pages | ⏳ фаза2: парсинг сезонов2024/25–2026/27 |

## 5. Таблицы `market_values` и `injuries`

Обе — **модели**, не снимки: открытого свободного датасета нет.

| Таблица | Модель | Источники верификации | Статус |
|---|---|---|---|
| `market_values` | формула `value = f(age, a_k, contract, rarity)` | Transfermarkt (снимок цен), открытые статьи о ценообразовании | ⏳ [D4](D4_market_injuries_dataset.md#2-модель-трансферной-стоимости-допущение) |
| `injuries` | схема событий + частоты по типам | открытые спортивные медицина-обзоры (поиск по запросу — D4 §3) | ⏳ [D4](D4_market_injuries_dataset.md#3-модель-травм-допущение) |

## 6. Источники слоя (канон)

| Источник | Что берём | URL | Дата снимка |
|---|---|---|---|
| FBref (StatsBomb) | таблицы, посещаемость, бомбардиры, вратари | `https://fbref.com/en/comps/23/Eredivisie-Stats` и `/2025-2026/` | 2026-12-19 |
| Wikipedia | города, вместимость, история клубов | `https://en.wikipedia.org/wiki/Eredivisie` | 2026-12-19 |
| Transfermarkt | цены (будущие снимки) | `https://www.transfermarkt.com/` | не снимался |

## 7. Чек-лист полноты GAP-1 (живой)

| Датасет | Готовность | Что осталось |
|---|---|---|
| Клубы/лиги (D1) | **100%** для Eredivisie;0% для остальных лиг | расширение на Топ-5 лиг |
| История/калибровка (D3) | **1 итоговый сезон + срез текущего**; цель —3 сезона | дозагрузить2024/25, пос матчей |
| Игроки (D2) | **~40 персоналий** (бомбардиры+вратари ×2 сезона) + шаблоны | добить составы (≈450 игроков), атрибуты по2.3 |
| Рынок/[травм](../00_CONCEPTS/injuries.md)ы (D4) | **модели есть, калибровки нет** | снимок цен Transfermarkt, частоты [травм](../00_CONCEPTS/injuries.md) из литературы |
| Прочие лиги (не-Эредивизи) | **0%** | по тем же протоколам D1–D3 |

**Итого GAP-1: ≈45%** (было ~10% на дату аудита — см. [§7 истории](../../ENGINE_READINESS_GAPS.md#7-история-изменений-аудита)).

## 8. Как обновлять данные (протокол)

1. Снимок → в файл D1–D4 **+ дата в колонке источника**.
2. Число изменилось у источника → старое значение не стирать, а пометить в «Истории изменений» (следование
   правилу «раньше → теперь» из [реестра §5](../00_ASSUMPTIONS_REGISTER.md#5-журнал-статусов-история-раньше-теперь)).
3. Новое допущение → строка в [реестр §3.1](../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо).
4. Прогон `python3 links_audit/migrate_v2.py` ×2 (ссылки/реестр/якоря).

## 9. История изменений

- **2026-12-19** — создан D0: схема5 таблиц,3 источника, чек-лист полноты (GAP-1:10% → ~45%). Слой `engine_data/` введён в карту директорий конституции и README.

---
## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [2.3 Атрибуты (SSOT каталога)](../game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог) — колонки players; [2.5 Трансферы/финансы](../game_mechanics/2.5_club_management_economy_atmosphere.md#21-трансферы-скаутинг-контракты) — смысл market_values; [2.6 Структура лиг](../game_mechanics/2.6_world_structure_leagues.md#21-системы-турниров) — система clubs/league; [Конституция §5.3](../00_KB_STANDARDS_AND_RULES.md#53-антигаллюцинации-числа-и-факты) — антигаллюцинация; [Реестр допущений](../00_ASSUMPTIONS_REGISTER.md#1-зачем-этот-документ) — статусы `[ДОПУЩЕНИЕ]`; [Аудит GAP](../../ENGINE_READINESS_GAPS.md#3-чего-не-хватает-12-пробелов-по-приоритету) — GAP-1.
- **Исходящие связи (где этот модуль используется):** [D1 Клубы](D1_clubs_leagues_dataset.md) — реестр клубов; [D2 Игроки](D2_squads_players_dataset.md) — схема players; [D3 История](D3_match_history_calibration.md) — калибровка fixtures; [D4 Рынок/травмы](D4_market_injuries_dataset.md) — модели market/injuries; [M1_monetization_analytics](../game_analytics/M1_monetization_analytics.md#1-источники-снимок2026-12-19) — этот модуль используется в «M1_monetization_analytics»; [4.16_roblox_app_writing_rules](../gamedev_industry_and_competitors/4.16_roblox_app_writing_rules.md#1-источники) — этот модуль используется в «4.16_roblox_app_writing_rules»; [transfer](../00_CONCEPTS/transfer.md#1-канон-и-определение) — этот модуль используется в «transfer».
