---
doc_id: "layers.engine_data.D1_clubs_leagues_dataset"
domain: "management_economy"
target_product: "both"
summary: "Реальные данные клубов Эредивизи-2026/27:18 клубов (город, вместимость, история, титулы), посещаемость-2025/26, структура лиги и вылета/промоушена. Источники: Wikipedia + fbref (снимок19.12.2026)."
concepts: ["penalties", "wage"]
depends_on: ["export/layers/engine_data/D0_engine_data_schema.md", "export/layers/game_mechanics/2.6_world_structure_leagues.md", "export/layers/game_mechanics/2.5_club_management_economy_atmosphere.md", "export/layers/00_KB_STANDARDS_AND_RULES.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Наполнение таблицы `clubs` реальными данными:18 клубов Эредивизи сезона2026/27 (города, вместимость, история титулов — Wikipedia), итоговые позиции и посещаемость-2025/26 (fbref), структура лиги и правила вылета по факту сезона2025/26. Это первый «живой» датасет GAP-1.

# D1 — Клубы и лига: реальный датасет Эредивизи

## 1. Источники и дата снимка

- **Города/вместимость/история:** [Wikipedia — Eredivisie, § Current teams (2026–27)](https://en.wikipedia.org/wiki/Eredivisie), снимок **2026-12-19**.
  ⚠️ На странице стоит дисклеймер редколлегии («Table and map need to be corrected for the2026-27 season», август2026) — колонки позиций в ней доверяем частично, см. §2.
- **Позиции/очки/посещаемость:** [FBref — Eredivisie2026-27](https://fbref.com/en/comps/23/Eredivisie-Stats) и [итоги2025-26](https://fbref.com/en/comps/23/2025-2026/Eredivisie-Stats), снимок **2026-12-19**. **fbref — SSOT для таблиц** (суммы сходятся: ΣGF = ΣGA =972 за2025/26).

## 2. Реестр клубов Эредивизи-сезона2026/27

| Клуб | Город | Вместимость | Дебют | Сезонов | Титулов Эредивизи | Посещ.2025/26 | Поз.2025/26 (fbref) | squad (fbref) |
|---|---|---|---|---|---|---|---|---|
| ADO Den Haag | The Hague |15,000 |1957–58 |48 |0 | — | промоушен | [4e7459b7](https://fbref.com/en/squads/4e7459b7/ADO-Den-Haag-Stats) |
| Ajax | Amsterdam |55,865 |1956–57 |71 |28 |51,092 |5 | [19c3f8c4](https://fbref.com/en/squads/19c3f8c4/Ajax-Stats) |
| AZ | Alkmaar |19,478 |1968–69 |48 |2 |18,406 |7 | [3986b791](https://fbref.com/en/squads/3986b791/AZ-Alkmaar-Stats) |
| Cambuur | Leeuwarden |15,000 |1992–93 |10 |0 | — | промоушен | [5c9e307a](https://fbref.com/en/squads/5c9e307a/Cambuur-Stats) |
| Excelsior | Rotterdam |4,500 |1970–71 |25 |0 |4,386 |13 | [740cb7d4](https://fbref.com/en/squads/740cb7d4/Excelsior-Stats) |
| Feyenoord | Rotterdam |51,137 |1956–57 |71 |11 |47,500 |2 | [fb4ca611](https://fbref.com/en/squads/fb4ca611/Feyenoord-Stats) |
| Fortuna Sittard | Sittard |10,300 |1968–69 |28 |0 |10,770 |11 | [bd08295c](https://fbref.com/en/squads/bd08295c/Fortuna-Sittard-Stats) |
| Go Ahead Eagles | Deventer |10,000 |1963–64 |37 |0 |9,541 |12 | [e33d6108](https://fbref.com/en/squads/e33d6108/Go-Ahead-Eagles-Stats) |
| Groningen | Groningen |22,500 |1971–72 |47 |0 |22,306 |9 | [bec05adb](https://fbref.com/en/squads/bec05adb/Groningen-Stats) |
| Heerenveen | Heerenveen |27,224 |1990–91 |35 |0 |23,255 |8 | [193ff7aa](https://fbref.com/en/squads/193ff7aa/Heerenveen-Stats) |
| NEC | Nijmegen |12,500 |1967–68 |46 |0 |12,625 |3 | [fc629994](https://fbref.com/en/squads/fc629994/NEC-Nijmegen-Stats) |
| PEC Zwolle | Zwolle |13,250 |1978–79 |26 |0 |13,882 |15 | [e3db180b](https://fbref.com/en/squads/e3db180b/Zwolle-Stats) |
| PSV | Eindhoven |36,500 |1956–57 |71 |23 |34,441 |1 | [e334d850](https://fbref.com/en/squads/e334d850/PSV-Eindhoven-Stats) |
| Sparta Rotterdam | Rotterdam |11,026 |1956–57 |61 |1 |9,968 |10 | [146a68ce](https://fbref.com/en/squads/146a68ce/Sparta-Rotterdam-Stats) |
| Telstar | Velsen-Zuid |5,260 |1964–65 |16 |0 |5,232 |14 | [9babc1f9](https://fbref.com/en/squads/9babc1f9/Telstar-Stats) |
| Twente | Enschede |30,205 |1956–57 |67 |8 |29,453 |4 | [a1f721d3](https://fbref.com/en/squads/a1f721d3/Twente-Stats) |
| Utrecht | Utrecht |23,750 |1970–71 |57 |0 |23,839 |6 | [2a428619](https://fbref.com/en/squads/2a428619/Utrecht-Stats) |
| Willem II | Tilburg |14,700 |1956–57 |48 |1 | — | промоушен | [f0479d7b](https://fbref.com/en/squads/f0479d7b/Willem-II-Stats) |

**Расхождение источников (зафиксировано, не скрыто):** в колонке «позиция2025/26» у Wikipedia для середины таблицы
расхождение с fbref (Fortuna/Sparta/Excelsior сдвинуты на1–3 места); принят **fbref как SSOT** (суммы очков/голов
сходятся идеально). Пример конфликта источников → правило [реестра §2](../00_ASSUMPTIONS_REGISTER.md#2-протокол-статусов-жизненный-цикл-утверждения): остаёмся на проверяемом источнике.

## 3. Структура лиги (по факту2025/26 и2026/27)

- **18 клубов,34 тура,306 матчей** в сезоне (подтверждено fbref: MP=34 у всех в итоговой таблице).
- Исторически:18 клубов с1966 года (Wikipedia: «18 clubs:1966–present»).
- **Вылет/промоушен по итогам2025/26 (факт):**17-й (NAC Breda) и18-й (Heracles) вылетели напрямую;
 16-й (Volendam) играл стыковой с Эерстедивизи и уступил Willem II (матч3–3, победа по сумме/правилам источника).
  В2026/27 пришли **Willem II, Cambuur, ADO Den Haag**.
- **Еврокубки-2025/26 (факт fbref):** ЛЧ — PSV, Feyenoord, NEC; ЛЕ — Twente, AZ (кубок); ЛК — Ajax (плей-офф);
  стыковой турнир за ЛК выиграл Ajax (финал: Utrecht–Ajax1–1, [пенальти](../00_CONCEPTS/penalties.md)).
- **Кросс-ссылки:** системы турниров — [2.6 §2.1](../game_mechanics/2.6_world_structure_leagues.md#21-системы-турниров);
  регламенты/календарь — [2.6 §2.2](../game_mechanics/2.6_world_structure_leagues.md#22-регламенты-и-календарь);
  экономика вместимости/посещаемости — [2.5 §2.2](../game_mechanics/2.5_club_management_economy_atmosphere.md#22-финансы-и-инфраструктура).

## 4. Производные показатели (для экономики и баланса)

Из колонок «вместимость» (Wikipedia) и «средняя посещаемость» (fbref,2025/26) — **заполняемость** (вычислено):

| Клуб | Посещаемость | Вместимость | Заполняемость |
|---|---|---|---|
| Ajax |51,092 |55,865 |91% |
| Feyenoord |47,500 |51,137 |93% |
| PSV |34,441 |36,500 |94% |
| Excelsior |4,386 |4,500 |**98%** |
| Telstar |5,232 |5,260 |**99%** |
| Go Ahead Eagles |9,541 |10,000 |95% |
| Willem II (промоушен) | — |14,700 | — |

> Вывод для движка: **заполняемость слабо коррелирует с размером клуба** — малые клубы заполняют стадионы
> почти полностью. Для моделей доходов (атмосфера/билеты, [2.5 §2.2](../game_mechanics/2.5_club_management_economy_atmosphere.md#22-финансы-и-инфраструктура))
> это отдельный фактор, а не «вместимость × цена».

## 5. Данные вне текущего охвата (в чек-листе полноты D0)

- Города/вместимость других лиг Топ-5 — не снимались (протокол тот же).
- Бюджеты/[зарплат](../00_CONCEPTS/wage.md)ы клубов — открытых свободных данных нет → `[ДОПУЩЕНИЕ]`, модель в [D4](D4_market_injuries_dataset.md).

## 6. История изменений

- **2026-12-19** — создан D1:18 клубов (Wikipedia+fbref), структура лиги по факту2025/26, заполняемость, фиксация расхождения Wikipedia/fbref.

---
## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [D0 Схема данных](D0_engine_data_schema.md#2-таблица-clubs-клубы) — таблица clubs; [2.6 Структура лиг](../game_mechanics/2.6_world_structure_leagues.md#21-системы-турниров) — смысл системы; [2.5 Экономика](../game_mechanics/2.5_club_management_economy_atmosphere.md#22-финансы-и-инфраструктура) — посещаемость→доходы; [Конституция §5.3](../00_KB_STANDARDS_AND_RULES.md#53-антигаллюцинации-числа-и-факты) — правило источников.
- **Исходящие связи (где этот модуль используется):** [D2 Игроки](D2_squads_players_dataset.md) — club_id-связка; [D3 История](D3_match_history_calibration.md) — позиции/посещаемость; [D0 Чек-лист полноты](D0_engine_data_schema.md#7-чек-лист-полноты-gap-1-живой) — статус GAP-1; [name_generation](../specs/content/name_generation.md#1-игроки-национальный-пайплайн) — этот модуль используется в «name_generation».
