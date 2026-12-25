---
doc_id: "layers.game_analytics.M3_popular_mechanics"
domain: "math_metrics"
target_product: "both"
summary: "Справка-аналитика популярных игровых механик: таксономия GameRefinery (4 категории/12 жанров/52 субжанра), тренды2025-26 (гибридизация, переплетённые события, ингредиент-ивенты, клубы, сезонные альбомы, battle pass, веб-сторы) и адаптация под наш менеджер."
concepts: ["funnels", "injuries", "liveops", "monetization", "retention", "sim", "transfer"]
depends_on: ["export/layers/game_analytics/M2_engagement_funnels.md", "export/layers/game_analytics/M1_monetization_analytics.md", "export/layers/game_mechanics/2.17_procedural_regens_events_liveops.md", "export/layers/game_mechanics/2.7_game_modes.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Справочник того, что реально зарабатывает и удерживает в2025–26: таксономия GameRefinery (4 категории →12 жанров →52 субжанра, ровно один субжанр на игру),13 трендов-механик с примерами хитов (гибрид-казуал, переплетённые события Coin Master, ингредиент-ивенты, клубы Stumble Guys, сезонные альбомы Whiteout Survival, [battle pass](../00_CONCEPTS/monetization.md), веб-сторы после Epic v Apple) и таблица адаптации под футбольный менеджер.

# M3 — Справка: популярные игровые механики (аналитика трендов)

## 1. Источники (снимок2026-12-19)

- [GameRefinery — Genre Taxonomy](https://www.gamerefinery.com/new-genre-taxonomy-and-why-we-need-it/) (+ docs:4 категории/12 жанров/52 субжанра).
- GameRefinery Analyst Bulletins: [октябрь2025](https://www.gamerefinery.com/mobile-game-market-review-october-2025/), [декабрь2025](https://www.gamerefinery.com/mobile-game-market-review-december-2025/), [июль–август2025](https://www.gamerefinery.com/mobile-game-market-review-july-amp-august-2025/).
- [Playio — жанры и выручка](https://blog.playio.co/mobile-game-genres-list) (свод по GameRefinery).

## 2. Таксономия (как считать «популярное»)

- **4 категории:** Casual, Midcore, Casino, Sports&Driving (у казино/спортс-драйва своя аудитория и ядро).
- **12 жанров,52 субжанра; у каждой игры ровно один субжанр** (пример: match-3 + RPG-мета = «Puzzle RPG»).
- Пример ядра по жанрам (выручка): hypercasual — реклама; hybrid-casual — IAP40–82% + реклама; puzzle — IAP-led + rewarded;4X/SLG — IAP (бандлы); шутеры — [battle pass](../00_CONCEPTS/monetization.md)/косметика; спорт — смесь.
- Правило: **«популярность» = доля топ-500 игр с механикой × её выручка**, а не лайки — для нас это значит брать механику из верхнего эшелона и сверять с [M2-воронками](M2_engagement_funnels.md#5-правила-проектирования-воронок-чек-лист).

## 3. Тренды механик 2025-26

1. **Гибрид-казуал — главная волна роста:** Color Block Jam, Pixel Flow, Screwdom, Magic Sort, All in Hole — все в топ-50 grossing2025 (простое ядро + IAP-мета + [live ops](../00_CONCEPTS/liveops.md)).
2. **Переплетённые события (interconnected):** Coin Master «Cosmic Voyage» —3 валюты в замкнутую цикло-экономику (Bits→Spaceships→Alien Currency→Spaceships) + вспомогательные дейлики/недельники.
3. **Ингредиент- и «формульные» ивенты** — главный тренд сезона: Coin Cafe, Chef’s Kitchen (Disney Solitaire), safe-cracking в Match Villains; собираешь ингредиенты из нескольких событий → общий прогресс.
4. **Клубы/командные цели:** Stumble Guys Clubs —4-недельный ивент с общими дейли/недель-целями и эксклюзивной косметикой ([удержани](../00_CONCEPTS/retention.md)е через общие цели).
5. **Сезонные альбомы:** Whiteout Survival Tundra Album — коллекция пазлов из ивентов → **постоянные баффы** в ядро (коллекция влияет на геймплей).
6. **[Battle pass](../00_CONCEPTS/monetization.md)** — базовый якорь D7 ([M2 §3](M2_engagement_funnels.md#3-воронка-монетизации)).
7. **Двойные инцентив-петли:** MONOPOLY: Bingo! — бинго-матч даёт ходы на доске Монополи, доска даёт награды бинго (два прогресса пересекаются).
8. **IP-механики, а не IP-краска:** Disney Magic Match3D — «сортировка по IP-объектам» (узнаёшь предмет из фильма → быстрее сортируешь); после остановки UA — стабильный топ-200 grossing.
9. **Экстракшн/сезонный контент в экшенах:** CoD: Mobile DMZ: Recon — сезонный ранг + постоянные Talents/Trust Level (временное + вечное прогрессии вместе).
10. **Авто-шахматные мини-режимы:** Clash Royale Merge Tactics поднял DAU; Zenless Zone Zero — PvP-автошахматы на6 игроков.
11. **Веб-сторы** (после победы Epic над Apple): Coin Master Web Value Offers — реклама в опыте → покупка дешевле вне App Store.
12. **Прогрессивные рекламные офферы:** Video Value — смотришь ролики → до3 наград; gacha-слой Scratch Time.
13. **UGC-платформы как выделенный канал:** Epic готовит прямые IAP для авторов UGC — площадки UGC-игр становятся ядром роста (контекст для [Roblox-кластера](../gamedev_industry_and_competitors/4.14_roblox_architecture.md)).

## 4. Механики для нашего менеджера

| Механика тренда | Адаптация в менеджере | Ссылка SSOT |
|---|---|---|
| [Battle pass](../00_CONCEPTS/monetization.md) | «Сезонный пропуск тренера»: миссии туров → награды | [M2 §3](M2_engagement_funnels.md#3-воронка-монетизации) |
| Переплетённые события | [Трансфер](../00_CONCEPTS/transfer.md)ное окно + кубок + [травм](../00_CONCEPTS/injuries.md)ы → общий прогресс-бар | [2.17 §2](../game_mechanics/2.17_procedural_regens_events_liveops.md#2-генератор-нарративных-событий-прессы-и-кризисов) |
| Ингредиент-ивент | «Сбор формы»: очки матчей → элементы состава-коллекции | [2.17 §1](../game_mechanics/2.17_procedural_regens_events_liveops.md#1-генератор-регенов-newgens) |
| Клубы/командные цели | Лиги друзей с общими целями (совместный прогресс) | [2.7](../game_mechanics/2.7_game_modes.md) |
| Двойная петля | Матч даёт монеты стадиона → стадион даёт баффы матча | [2.5 §2.2](../game_mechanics/2.5_club_management_economy_atmosphere.md#22-финансы-и-инфраструктура) |
| Сезонные альбомы | Коллекция легенд клуба → вечные баффы | [D2](../engine_data/D2_squads_players_dataset.md) |

**Чего не брать:** механики вне возрастной рамки площадки и платный рандом без шансов100% — [4.17 §5](../gamedev_industry_and_competitors/4.17_roblox_platform_rules.md#5-правила-монетизации-площадкой).

## 5. История изменений

- **2026-12-19** — создан M3: таксономия GameRefinery,13 трендов-механик с примерами хитов из3 бюллетеней2025, таблица адаптации под менеджер.

---
## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [M2 Воронки](M2_engagement_funnels.md) — куда ведут механики; [M1 Монетизация](M1_monetization_analytics.md) — economics механик; [2.17 LiveOps](../game_mechanics/2.17_procedural_regens_events_liveops.md) — генераторы событий; [2.7 Режимы](../game_mechanics/2.7_game_modes.md) — куда встраивать.
- **Исходящие связи (где этот модуль используется):** [M4 Паттерны](M4_player_behavior_patterns.md#4-измеримые-паттерны-из-данных) — кому какая механика; [4.12 Roblox-симуляторы](../gamedev_industry_and_competitors/4.12_roblox_simulators.md) — нишевые механики площадки; [season_storylines](../specs/content/season_storylines.md#1-дуга-сезона-скелет) — этот модуль используется в «season_storylines»; [chaos](../00_CONCEPTS/chaos.md#1-канон-и-определение) — этот модуль используется в «chaos»; [funnels](../00_CONCEPTS/funnels.md#1-канон-и-определение) — этот модуль используется в «funnels»; [sim](../00_CONCEPTS/sim.md#1-канон-и-определение) — этот модуль используется в «sim».
