---
doc_id: "layers.engine_data.D2_squads_players_dataset"
domain: "management_economy"
target_product: "both"
summary: "Данные игроков для движка: реальные бомбардиры и вратари всех18 клубов Эредивизи (сезоны2025/26 и2026/27, fbref), схема таблицы players по SSOT2.3, позиционные шаблоны атрибутов [ДОПУЩЕНИЕ] и протокол добора составов."
concepts: ["injuries"]
depends_on: ["export/layers/game_mechanics/2.3_players_attributes_roles.md", "export/layers/engine_data/D0_engine_data_schema.md", "export/layers/engine_data/D1_clubs_leagues_dataset.md", "export/layers/people/20_scouts_typology.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Первый реальный срез `players`: топ-бомбардиры и вратари18 клубов за два сезона (fbref,19.12.2026), схема колонок со SSOT-атрибутов в [2.3 §2.1](../game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог), позиционные шаблоны значений `[ДОПУЩЕНИЕ]` для генерации недостающих составов и протокол добора остальных ≈450 игроков.

# D2 — Игроки: реальные персоналии, схема и шаблоны атрибутов

## 1. Источник

[FBref Eredivisie](https://fbref.com/en/comps/23/Eredivisie-Stats) (сезон2026/27) и
[итоги2025/26](https://fbref.com/en/comps/23/2025-2026/Eredivisie-Stats) — колонки *Top Team Scorer* и *Goalkeeper*.
Снимок **2026-12-19**. Это **списки-якоря** (подтверждённые персоналии), не полные составы.

## 2. Топ-бомбардиры и вратари: сезон2025/26 (итог)

| Клуб | Бомбартир (голы) | Вратарь |
|---|---|---|
| PSV | [Ricardo Pepi](https://fbref.com/en/players/a2b1ed42/Ricardo-Pepi) —16 | Matej Kovar |
| Feyenoord | [Ayase Ueda](https://fbref.com/en/players/c0295327/Ayase-Ueda) —25 | Timon Wellenreuther |
| NEC | Bryan Linssen —12 | Gonzalo Crettaz |
| Twente | Kristian Nökkvi Hlynsson —10 | Lars Unnerstall |
| Ajax | [Mika Godts](https://fbref.com/en/players/da84230f/Mika-Godts) —17 | Vitezslav Jaros |
| Utrecht | Gjivai Zechiël —8 | Vasilios Barkas |
| AZ | Troy Parrott —16 | Rome-Jayden Owusu-Oduro |
| Heerenveen | Jacob Trenskow —12 | Bernt Klaverboer |
| Groningen | Thom van Bergen —9 | Etienne Vaessen |
| Sparta R. | Tobias Lauritsen —12 | Joel Drommel |
| Fortuna Sittard | Kaj Sierhuis —12 | Mattijs Branderhorst |
| Go Ahead Eagles | Mathis Suray —12 | Jari De Busser |
| Excelsior | Noah Naujoks —10 | Stijn van Gassel |
| Telstar | Patrick Brouwer, Jochem van de Kamp —7 | Ronald Koeman Jr. |
| Zwolle | Koen Kostons —11 | Tom de Graaff |
| Volendam | Robert Mühren —6 | Kayne van Oevelen |
| NAC Breda | Boy Kemper, Sydney van Hooijdonk —5 | Daniel Bielica |
| Heracles | Jizz Hornkamp —10 | Timo Jansink |

## 3. Срез сезона2026/27 (на19.12.2026, лидеры по голам)

| Клуб | Бомбартир (голы) | Вратарь |
|---|---|---|
| PSV | Sven Mijnans —10 | Matej Kovar |
| Ajax | Julian Brandt, Tolu Arokodare —9 | Marc-André ter Stegen |
| Heerenveen | Jacob Trenskow —7 | Bernt Klaverboer |
| Twente | Wout Weghorst —9 | Joel Drommel |
| AZ | Mexx Meerdink —8 | Jari De Busser |
| Feyenoord | Anis Hadj Moussa —8 | Tjark Ernst |
| Fortuna | Anthony Descotte —6 | Mattijs Branderhorst |
| NEC | Tjaronn Chery, Bryan Linssen —4 | Gonzalo Crettaz |
| Groningen | Thom van Bergen —13 | Etienne Vaessen |
| Go Ahead | Søren Tengstedt —9 | Kjetil Haug |
| Excelsior | Aymen Sliti, Irakli Yegoian —5 | Stijn van Gassel |
| Cambuur | Rafik el Arguioui —8 | Thijs Jansen |
| Utrecht | Artem Stepanov —8 | Vasilios Barkas |
| Zwolle | Koen Kostons —4 | Jasper Schendelaar |
| Sparta R. | Milan Zonneveld —9 | Filip Bednarek |
| Telstar | Tyrone Owusu —5 | Ronald Koeman Jr. |
| ADO | Yannick Eduardo —5 | Kilian Nikiema |
| Willem II | Devin Haen —5 | Maxime Delanghe |

**Пересечения:** Trenskow (Heerenveen) и van Bergen (Groningen) — в обоих сезонах топ-3; Kovar/Branderhorst/
De Busser/Crettaz/Vaessen/Koeman Jr. — вратари-«постоянцы» двух сезонов (кандидаты в стартовые значения формы).

## 4. Схема таблицы `players` и позиционные шаблоны `[ДОПУЩЕНИЕ]`

**Колонки атрибутов — ровно каталог [2.3 §2.1](../game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог)**
(технические/физические/ментальные/вратарские), шкала $a_k\in[0,100]$; сводный рейтинг роли — формула
$R_{role}=\sum_k w_k^{role}\cdot a_k$ оттуда же (SSOT, не дублировать).

**Шаблоны-прототипы для генерации недостающих игроков** — все числа `[ДОПУЩЕНИЕ]` (план проверки: [реестр D-04](../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо)):

| Позиция | Ядро атрибутов (высокие) | Слабые зоны | Базовый коридор $R_{role}$ |
|---|---|---|---|
| GK | реакция, чтение игры, ладони, работа на линии | дриблинг, скорость |65–80 `[ДОПУЩЕНИЕ]` |
| CB | сила/стойка, позиционная дисциплина, головая | ускорение, дриблинг |65–80 `[ДОПУЩЕНИЕ]` |
| FB | выносливость, ускорение, пас | сила, игра головой |60–75 `[ДОПУЩЕНИЕ]` |
| DM | позиционная дисциплина, vision, контроль | финиш |65–80 `[ДОПУЩЕНИЕ]` |
| CM | пас, vision, выносливость, контроль под давлением | сила |65–82 `[ДОПУЩЕНИЕ]` |
| AM | vision, пас, дриблинг, стандарты | игра головой |65–82 `[ДОПУЩЕНИЕ]` |
| WG | ускорение, дриблинг, феинты | игра головой, сила |60–78 `[ДОПУЩЕНИЕ]` |
| ST | удар, позиционная дисциплина, сила | пас-видение |65–82 `[ДОПУЩЕНИЕ]` |

Значения вне коридоров — только из реального скандинга (см. §5). Формулы «атрибуты → физика» —
[2.15 §2](../game_mechanics/2.15_balance_constants_tables.md#2-формулы-атрибуты-усталость-сыгранность);
решения в матче — [2.13 §2](../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#2-решения-через-связку-атрибуты-амплуа-метрики).

## 5. Протокол добора остальных игроков (≈450)

1. **Приоритет:** составы топ-6 клубов сезона2026/27 (PSV, Ajax, Heerenveen, Twente, AZ, Feyenoord) → ~150 игроков.
2. **Источник колонок age/nationality/позиция:** страница клуба на fbref (`squads/{id}`) — один запрос на клуб.
3. **Атрибуты:** открытых полных датасетов нет → два пути:
   - ручной скандинг по критериям [people/20 §3](../people/20_scouts_typology.md#3-критерии-отбора-кого-ищут) (медленно, честно);
   - генерация из шаблонов §4 с привязкой к реальным бомбардирам §2/§3 как «якорям» (быстро, `[ДОПУЩЕНИЕ]`).
4. **Каждый ввод в таблицу** — с датой источника; спорные значения — в журнал [реестра §5](../00_ASSUMPTIONS_REGISTER.md#5-журнал-статусов-история-раньше-теперь).

## 6. История изменений

- **2026-12-19** — создан D2:36 персоналий2025/26 +18 срез2026/27 (fbref), схема players по SSOT2.3,8 позиционных шаблонов `[ДОПУЩЕНИЕ]` (реестр D-04), протокол добора.

---
## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [2.3 Каталог атрибутов (SSOT)](../game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог) — колонки и формулы; [2.3 Физиология/травмы](../game_mechanics/2.3_players_attributes_roles.md#23-физиология-усталость-травмы) — form/fitness; [D0 Схема](D0_engine_data_schema.md#3-таблица-players-игроки) — таблица players; [D1 Клубы](D1_clubs_leagues_dataset.md#2-реестр-клубов-эредивизи-сезона202627) — club_id; [Скауты §3](../people/20_scouts_typology.md#3-критерии-отбора-кого-ищут) — критерии добора.
- **Исходящие связи (где этот модуль используется):** [D3 Калибровка](D3_match_history_calibration.md) — бомбардиры vs модель гола; [D4 Рынок](D4_market_injuries_dataset.md) — атрибуты → цена; [Реестр D-04](../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо) — шаблоны; [M3_popular_mechanics](../game_analytics/M3_popular_mechanics.md#1-источники-снимок2026-12-19) — этот модуль используется в «M3_popular_mechanics»; [S1_match_loop](../specs/simulation/S1_match_loop.md#1-назначение) — этот модуль используется в «S1_match_loop»; [injuries](../00_CONCEPTS/injuries.md#1-канон-и-определение) — этот модуль используется в «injuries».
