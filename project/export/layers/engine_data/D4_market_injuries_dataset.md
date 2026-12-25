---
doc_id: "layers.engine_data.D4_market_injuries_dataset"
domain: "management_economy"
target_product: "both"
summary: "Модели вместо несуществующих открытых датасетов: формула трансферной стоимости [ДОПУЩЕНИЕ] с планом верификации на Transfermarkt, схема таблицы injuries и частоты травм [ДОПУЩЕНИЕ] с рецептом проверки в литературе."
concepts: ["fatigue", "injuries", "regens", "transfer"]
depends_on: ["export/layers/game_mechanics/2.3_players_attributes_roles.md", "export/layers/game_mechanics/2.5_club_management_economy_atmosphere.md", "export/layers/game_mechanics/2.15_balance_constants_tables.md", "export/layers/engine_data/D0_engine_data_schema.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Для рынка и [травм](../00_CONCEPTS/injuries.md) открытых свободных датасетов нет — здесь честные модели с маркерами `[ДОПУЩЕНИЕ]`, каждая с планом проверки (снимок Transfermarkt, обзоры спортивной медицины). Формулы — черновики для движка, статус — активные допущения [реестра D-05](../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо).

# D4 — Рынок игроков и травмы: модели `[ДОПУЩЕНИЕ]`

## 1. Почему модели, а не данные

Свободных лицензируемых датасетов цен и [травм](../00_CONCEPTS/injuries.md) нет (антигаллюцинация — [конституция §5.3](../00_KB_STANDARDS_AND_RULES.md#53-антигаллюцинации-числа-и-факты)).
Поэтому: **формула + коридоры `[ДОПУЩЕНИЕ]` + рецепт верификации** — ровно протокол [реестра §4](../00_ASSUMPTIONS_REGISTER.md#4-рецепты-тестов-как-писать-проверку).

## 2. Модель трансферной стоимости `[ДОПУЩЕНИЕ]`

$$Value = B_{pos}\cdot f_{age}(age)\cdot\Big(\tfrac{R_{role}}{70}\Big)^{2}\cdot f_{contract}\cdot f_{form}$$

| Фактор | Черновик (все `[ДОПУЩЕНИЕ]`) | Смысл |
|---|---|---|
| $B_{pos}$ | база по позиции: ST/WG1.15, CM/AM1.10, FB1.00, CB0.95, GK0.90, DM1.00 | редкость «бомбардира» |
| $f_{age}$ | пик24–27 =1.00; ×0.75 к21; ×0.55 к19; ×0.85 к30; ×0.45 к32; ×0.15 к34 | кривая стоимости (см. [2.3 §2.4](../game_mechanics/2.3_players_attributes_roles.md#24-возраст-академия-развитие)) |
| $\big(R_{role}/70\big)^2$ | рейтинг из [2.3 §2.1](../game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог) | квадрат — элитность дороже линейно |
| $f_{contract}$ | ≤1 года1.35;2–3 года1.00; ≥4 лет0.80 | риск потери игрока |
| $f_{form}$ |0.90–1.10 по текущей форме (runtime) | конъюнктура |

**Как проверить/опровергнуть (рецепт фактологический):** снять100 реальных цен
[Transfermarkt](https://www.transfermarkt.com/) (дата снимка в журнале), посчитать медианное отклонение модели:
**±30% — `[ПОДТВЕРЖДЕНО]`**, иначе `[ОПРОВЕРЖЕНО]` → калибровка $B_{pos}$ в реестре [§5](../00_ASSUMPTIONS_REGISTER.md#5-журнал-статусов-история-раньше-теперь).
Смысл в движке: [трансфер](../00_CONCEPTS/transfer.md)ный рынок и ИИ-соперники (см. [2.5 §2.1](../game_mechanics/2.5_club_management_economy_atmosphere.md#21-трансферы-скаутинг-контракты)).

## 3. Модель травм `[ДОПУЩЕНИЕ]`

**Схема таблицы `injuries`:** `injury_id, player_id, type (muscle/ligament/impact/illness), severity (1–4),
weeks_out, start_date, recurrence (bool)`.

**Частоты-черновики `[ДОПУЩЕНИЕ]`** (для симуляции сезона18 клубов ×25 игроков):

| Параметр | Значение | Смысл |
|---|---|---|
| [Травм](../00_CONCEPTS/injuries.md) за игрок-сезон | **1.8 ±1.2** | включая мелкие |
| Доля тяжёлых (severity≥3) | **15%** | >4 недель |
| Средний срок (severity2) | **2 недели** | в календарных неделях |
| Повтор той же зоны | **20%** | recurrence |
| Рост риска от нагрузки | ×1.5 при >3 матчей/10 дней | [усталост](../00_CONCEPTS/fatigue.md)ь — [2.3 §2.3](../game_mechanics/2.3_players_attributes_roles.md#23-физиология-усталость-травмы) |

**Как проверить (рецепт фактологический):** обзоры эпидемиологии [травм](../00_CONCEPTS/injuries.md) в футболе (запрос
`"injury incidence" football prospective cohort` — PubMed/Google Scholar), сверить частоту «[травм](../00_CONCEPTS/injuries.md) на игрока-сезон»
с нашими1.8: совпадение ±30% → `[ПОДТВЕРЖДЕНО: URL обзора]`; иначе `[ОПРОВЕРЖЕНО]` + правка в реестре.
Пока не сверено — все числа активные допущения **D-05**.

## 4. Связи с базой

- [Травм](../00_CONCEPTS/injuries.md)ы/[усталост](../00_CONCEPTS/fatigue.md)ь в матче — [2.3 §2.3](../game_mechanics/2.3_players_attributes_roles.md#23-физиология-усталость-травмы)
  и множители покрытий [2.15 §1](../game_mechanics/2.15_balance_constants_tables.md#1-матрица-покрытий-и-погоды-дополнение-к21) (D-01 в реестре).
- Развитие/старение → цена: [2.3 §2.4](../game_mechanics/2.3_players_attributes_roles.md#24-возраст-академия-развитие).
- Анти-инфляция экономики (скейл цен по лиге): [2.15 §4](../game_mechanics/2.15_balance_constants_tables.md#4-анти-инфляционный-баланс-экономики-и-прогрессии).
- [Реген](../00_CONCEPTS/regens.md)сы/новые поколения (цены генерируемых): [2.17 §1](../game_mechanics/2.17_procedural_regens_events_liveops.md#1-генератор-регенов-newgens).

## 5. План закрытия моделей (чек-лист)

- [ ] Снимок100 цен Transfermarkt → верификация §2 (журнал реестра §5).
- [ ] Обзор частот [травм](../00_CONCEPTS/injuries.md) → верификация §3.
- [ ] Сквозной тест: симуляция [трансфер](../00_CONCEPTS/transfer.md)ного окна → цены в коридоре реальных (±30%).

## 6. История изменений

- **2026-12-19** — создан D4: модель стоимости (6 факторов), схема injuries +5 частот `[ДОПУЩЕНИЕ]`, два рецепта верификации; допущения заведены в реестр как D-05.

---
## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [2.3 Развитие/возраст](../game_mechanics/2.3_players_attributes_roles.md#24-возраст-академия-развитие) — кривая $f_{age}$; [2.3 Травмы](../game_mechanics/2.3_players_attributes_roles.md#23-физиология-усталость-травмы) — риск; [2.5 Трансферы (SSOT)](../game_mechanics/2.5_club_management_economy_atmosphere.md#21-трансферы-скаутинг-контракты) — смысл рынка; [2.15 §4 Анти-инфляция](../game_mechanics/2.15_balance_constants_tables.md#4-анти-инфляционный-баланс-экономики-и-прогрессии) — скейл; [D0 Схема](D0_engine_data_schema.md#5-таблицы-marketvalues-и-injuries) — таблицы.
- **Исходящие связи (где этот модуль используется):** [D2 Игроки](D2_squads_players_dataset.md#5-протокол-добора-остальных-игроков-450) — атрибуты→цена; [D3 Калибровка](D3_match_history_calibration.md) — разрывы таблицы→бюджеты; [Реестр D-05](../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо) — статусы моделей; [D1_clubs_leagues_dataset](D1_clubs_leagues_dataset.md#1-источники-и-дата-снимка) — этот модуль используется в «D1_clubs_leagues_dataset»; [M1_monetization_analytics](../game_analytics/M1_monetization_analytics.md#1-источники-снимок2026-12-19) — этот модуль используется в «M1_monetization_analytics»; [S1_match_loop](../specs/simulation/S1_match_loop.md#1-назначение) — этот модуль используется в «S1_match_loop»; [player_development](../specs/career/player_development.md#1-модель-атрибута-канон) — этот модуль используется в «player_development»; [transfer_market](../specs/career/transfer_market.md#1-формула-цены-канон) — этот модуль используется в «transfer_market»; [02_pre_tournament_problems](../national_teams/02_pre_tournament_problems.md#главный-тезис) — этот модуль используется в «02_pre_tournament_problems».
