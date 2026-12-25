---
doc_id: "layers.game_analytics.M4_player_behavior_patterns"
domain: "math_metrics"
target_product: "both"
summary: "Аналитика паттернов поведения игроков: таксономия Бартла (4 типа/8 подтипов, ограничения), модели Yee и Quantic Foundry (12 мотиваций/6 категорий/3 кластера,500k+ игроков), измеримые паттерны сессий и удержания из отчётов GameAnalytics/GameRefinery, применение к сегментации нашего менеджера."
concepts: ["arcade", "derby", "fans", "monetization", "retention"]
depends_on: ["export/layers/game_analytics/M2_engagement_funnels.md", "export/layers/game_analytics/M3_popular_mechanics.md", "export/layers/game_mechanics/2.5_club_management_economy_atmosphere.md", "export/layers/00_KB_STANDARDS_AND_RULES.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Какие модели поведения используются в индустрии и чем они ограничены: Бартл1996 (Achievers/Explorers/Socializers/Killers +8 подтипов, осторожно с экстраполяцией — предупреждал сам автор), Yee2006 (Social/Achievement/Immersion как шкалы), Quantic Foundry (12 мотиваций,6 категорий,3 кластера Bright/Tall/Wide,9 типов игроков,500k+ респондентов); плюс измеримые паттерны из бенчмарков (сессии, длина, жанровое [удержани](../00_CONCEPTS/retention.md)е) и их применение к футбольному менеджеру.

# M4 — Аналитика паттернов поведения игроков

## 1. Источники (снимок2026-12-19)

- [Bartle taxonomy of player types — Wikipedia](https://en.wikipedia.org/wiki/Bartle_taxonomy_of_player_types) (первичка: Bartle R., *Hearts, Clubs, Diamonds, Spades: Players Who Suit MUDs*,1996).
- Yee N. (2006) — факторный анализ мотиваций MMO-игроков; Quantic Foundry (Yee & Ducheneaut) — Gamer Motivation Model: [en.wikipedia-сводка](https://en.wikipedia.org/wiki/Bartle_taxonomy_of_player_types) + [обзорная статья Sage](https://journals.sagepub.com/doi/10.1177/15554120241242332) (мета-этнография2026).
- Измеримые паттерны — бенчмарки GameAnalytics/Adjust: [M2 §2](M2_engagement_funnels.md#2-удержание-цифры-2025-данные-classic-retention).

## 2. Таксономия Бартла (1996) — база, но с оговорками

- **4 типа** (масти карт): **Achievers ♦** (очки/уровни/награды), **Explorers ♿→♠** (исследование мира и механик), **Socializers ♥** (общение — игра как повод), **Killers ♣** (власть над другими, доминирование).
- **2 оси:** действие ↔ взаимодействие × мир ↔ игроки.
- **8 подтипов** (ось implicit/explicit): Planner/Opportunist, Scientist/Hacker, Networker/Friend, Politician/Griefer.
- Динамика сообщества: рост Killers вытесняет Socializers (Бартл моделировал баланс типов в MUD-сообществах).
- **Ограничения (честно):** выведено на MUD без графики; сам Бартл предупреждал против экстраполяции на казуал/одиночные игры (Casual Connect,2012); Yee (2006) факторным анализом **не подтвердил** отдельность «Explorers» — вместо коробок предложил **шкалы**.

## 3. Современные модели (что использовать)

**Yee (2006):**3 компонента — **Social, Achievement, Immersion** (шкалы, не взаимоисключающие типы; выборка — тысячи MMO-игроков).

**Quantic Foundry — Gamer Motivation Model** (Yee & Ducheneaut, рост с2010-х; опросы **500 000+** игроков):

| Категория |2 мотивации | Кластер |
|---|---|---|
| Action | Destruction, Excitement | **Bright** (с>Action+Social: адреналин, скорость) |
| Social | Competition, Community | ↑ |
| Mastery | Challenge, Strategy | **Tall** (Mastery+Achievement: долгий рост) |
| Achievement | Completion, Power | ↑ |
| Immersion | Fantasy, Story | **Wide** (Immersion+Creativity: широкий мир) |
| Creativity | Design, Discovery | ↑ |

- **9 типов игроков** по профилям: Acrobat, Gardener, Slayer, Skirmisher, Gladiator, Ninja, Bounty Hunter, Architect, Bard (доминантный + вторичный тип у каждого).
- Практика: пройти Gamer Motivation Profile → сегменты для персонализации.

## 4. Измеримые паттерны (из данных)

- **Частота/длина сессий:** мидкор — **6–7 сессий/день** (максимум среди жанров); длина — медиана **5–6 мин**, топ-25% **8–9 мин** (GameAnalytics2025).
- **Жанровые паттерны [удержани](../00_CONCEPTS/retention.md)я:** [аркад](../00_CONCEPTS/arcade.md)ы — лучший D1, быстрый спад; board/card/puzzle/casino — лучшие средние/долгие (D7/D30) ([M2 §2](M2_engagement_funnels.md#2-удержание-цифры-2025-данные-classic-retention)).
- **Региональные:** D1 — Океания25.6%, Сев. Америка23.3%, Европа22.2%, Азия17.5% (GameAnalytics2026).
- **Платформенные:** iOS D1 (топ-25%)31–33% vs Android25–27%, при том что Android — больше сессий/день (версии: качество устройств / фильтр установок / предустановки).
- **Поведенческие цепочки в играх-хитах** ([M3 §3](M3_popular_mechanics.md#3-тренды-механик-2025-26)): ингредиент-ивенты тянут игрока **через несколько событий сразу**; клубы удерживают **общими целями**; [battle pass](../00_CONCEPTS/monetization.md) превращает заход в **привычку** (D7-якорь).

## 5. Применение к нашему проекту

1. **Сегментация менеджера (по M4 + [M2](M2_engagement_funnels.md)):** Achievers → таблицы/достижения/трофеи; Killers → лиги/ранги/[дерби](../00_CONCEPTS/derby.md); Socializers → клубы/совместные цели; Explorers → тактические лаборатории/аналитика ([2.3](../game_mechanics/2.3_players_attributes_roles.md) атрибуты — не про типы, а про инструменты сегментации профилей).
2. **Профили ИИ-соперников и «персоны» [болельщик](../00_CONCEPTS/fans.md)ов** — по кластерам Quantic Foundry (Tall-игроки ценят прогресс, Bright — темп матча: [2.12](../game_mechanics/2.12_match_time_compression.md#2-коэффициент-сжатия-времени), Wide — нарратив клуба: [2.17 §2](../game_mechanics/2.17_procedural_regens_events_liveops.md#2-генератор-нарративных-событий-прессы-и-кризисов)).
3. **Осторожно с типологией:** не заменять данные опросами — валидировать сегменты своими метриками ([рецепты §4](../00_ASSUMPTIONS_REGISTER.md#4-рецепты-тестов-как-писать-проверку)).
4. Психология раздевалки/давления в базе — [B3](../football_culture/locker_room/B3_player_coach_psychology.md) (дополняет, не дублирует).

## 6. История изменений

- **2026-12-19** — создан M4: Бартл (4+8, ограничения), Yee/Quantic Foundry (12 мотиваций/6 категорий/3 кластера/9 типов),5 измеримых паттернов из бенчмарков,4 правила применения.

---
## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [M2 Бенчмарки](M2_engagement_funnels.md#2-удержание-цифры-2025-данные-classic-retention) — цифры поведения; [M3 Механики](M3_popular_mechanics.md) — чем удерживать; [2.5 Психология](../game_mechanics/2.5_club_management_economy_atmosphere.md#23-психология-раздевалка-медиа) — клубный контекст; [Конституция §5.3](../00_KB_STANDARDS_AND_RULES.md#53-антигаллюцинации-числа-и-факты) — источники.
- **Исходящие связи (где этот модуль используется):** [M1 Монетизация](M1_monetization_analytics.md) — чем платят разные типы; [4.9–4.12 Roblox](../gamedev_industry_and_competitors/4.12_roblox_simulators.md) — аудитория площадки; [S4_agent_decision](../specs/simulation/S4_agent_decision.md#1-источники-и-рамки) — этот модуль используется в «S4_agent_decision»; [opponent_managers](../specs/ai/opponent_managers.md#1-профиль-ии-менеджера) — этот модуль используется в «opponent_managers».
