---
doc_id: "specs/career/transfer_market"
domain: "management_economy"
target_product: "both"
summary: "GAP-5: трансферный рынок — формула цены, поведение ИИ-клубов (архетипы), окна, продажа/покупка, связка с C1 ростом и D4 данными."
concepts: ["club_archetypes", "transfer", "utility", "wage"]
depends_on:
  - "engine_data/D4_market_injuries_dataset"
  - "game_mechanics/2.5_club_management_economy_atmosphere"
  - "football_culture/business/V1_club_business_archetypes"
last_updated: "2026-12-22"
---

# Трансферный рынок: цена и поведение ИИ (transfer_market)

> **Суть документа (TL;DR):** GAP-5, часть1 из2. Цена игрока — формула из атрибутов, возраста, позиционной редкости, контракта и формы; спрос — [утилит](../../00_CONCEPTS/utility.md)арные ставки ИИ-клубов по [архетип](../../00_CONCEPTS/club_archetypes.md)ам (донор/мешок/народный/лифт/полупро — [V1](../../football_culture/business/V1_club_business_archetypes.md)); окна и переговоры — состояния сделки. Все коэффициенты — `[ДОПУЩЕНИЕ]` **D-11**, подгонка — на снимке Transfermarkt (см. [D4](../../engine_data/D4_market_injuries_dataset.md)).

## 1. Формула цены (канон)

```text
price(p) = base_value(attr_score)
         × age_factor(age; peak=27)          # U23 ↑, 30+ ↓ экспоненциально
         × pos_rarity(pos)                   # ВР/ОП дороже [ДОПУЩЕНИЕ D-11]
         × contract_factor(years_left)       # <1 года ↓↓
         × form_factor(last_season)          # ±15% [ДОПУЩЕНИЕ]
         × league_factor(home_league)
```

- `base_value`: степенная зависимость от сводного рейтинга атрибутов (`k·attr^γ`, `γ≈2.6` `[ДОПУЩЕНИЕ D-11]`) — форма общепринятая, число подгоняется.
- Сущности клубов/контрактов — [2.5 §2.1](../../game_mechanics/2.5_club_management_economy_atmosphere.md#21-трансферы-скаутинг-контракты).
- Рост/деградация цены = отражение [C1](player_development.md) кривой на рынке.

## 2. Спрос: утилита ИИ-клуба

```text
bid(club, p) = Σ role_need(pos) × attr_fit(p) × age_fit
             + star_factor(club) × hype(p)      # медийность ([V2](../../football_culture/business/V2_media_hype_info_wars.md))
             − wage_ask(p) / budget(club)
             + desperation(club_state)          # окно закрывается, травма в составе
```

Ставка делается, если `bid > asking × margin(club)`; `margin` зависит от [архетип](../../00_CONCEPTS/club_archetypes.md)а:

| [Архетип](../../00_CONCEPTS/club_archetypes.md) ([V1 §1](../../football_culture/business/V1_club_business_archetypes.md#1-пять-архетипов-жизненные-циклы)) | Поведение на рынке |
|---|---|
| Донор/инкубатор | продаёт дорого, покупает дёшево и молодых |
| Мешок (госкорпорация) | платит выше рынка за звёзд, без продаж |
| Народный (501) | только свободные агенты и аренда |
| Клуб-лифт | быстрые перепродажи, маржа20–40% `[ДОПУЩЕНИЕ]` |
| Полупро/медийный | хайп-сделки ради внимания ([M1](../../game_analytics/M1_monetization_analytics.md)) |

[Утилит](../../00_CONCEPTS/utility.md)арная основа — [S4 §2](../simulation/S4_agent_decision.md#2-общая-формула); равновесие переговоров — [мат06 §4](../../football_math_analysis/06_game_theory.md#4-практическое-применение).

## 3. Окна и состояния сделки

```text
scout → offer → negotiate(counter×3) → agree → medical → signed
                 ↘ reject/expire
```

- Окна: летнее/зимнее (календарь — [2.9 §2](../../game_mechanics/2.9_worldgen_schedules_bg_sim.md#2-алгоритмы-календарей)); вне окна — только свободные агенты.
- Переговоры: цена + [зарплат](../../00_CONCEPTS/wage.md)а ([C3](wage_model.md)) + роль в команде; каждая сторона — свой [utility](../../00_CONCEPTS/utility.md), шум переговоров — как в S4.
- Теневой рынок как «тёмный» модификатор (агенты, нелегальные пути) — flavor по [A3](../../football_culture/dark_side/A3_shadow_transfers_agents.md) `[ДОПУЩЕНИЕ D-11: доля теневых сделок ~5%]`.

## 4. Тесты

- **`test-price-fit` (pass):** на снимке Transfermarkt модель объясняет цены (R² ≥0.7 либо медианная ошибка ≤30%) `[ДОПУЩЕНИЕ]` — снимок входит в добор GAP-1.
- **`test-market-balance` (pass):** без вмешательства сумма цен состава топ-клуба ±20% от эмпирической `[ДОПУЩЕНИЕ]`.
- **`test-window-flow` (pass):** в окне >60% сделок, вне окна — только free agents `[ДОПУЩЕНИЕ]`.

## 5. Граничные случаи

- Отказ игрока (личные условия) — сделка рушится на `agree`, возврат в `negotiate` один раз.
- Банкротство клуба — принудительные продажи по70% цены `[ДОПУЩЕНИЕ]` (связка с [V1 §2](../../football_culture/business/V1_club_business_archetypes.md#2-сводная-матрица-архетипов)).

## 6. Стыковки

[Зарплат](../../00_CONCEPTS/wage.md)а в сделке — [C3](wage_model.md). Рост игрока меняет цену — [C1](player_development.md). Данные для подгонки — D4/D-11 в [реестре](../../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо).

## 7. История изменений

- **2026-12-22** — создан (закрывает GAP-5, часть1): формула цены, [утилит](../../00_CONCEPTS/utility.md)а ИИ-клубов по [архетип](../../00_CONCEPTS/club_archetypes.md)ам V1, состояния сделки, `test-price-fit`.

- **Входные зависимости (на чём базируется этот модуль):** [2.5 §2.1](../../game_mechanics/2.5_club_management_economy_atmosphere.md#21-трансферы-скаутинг-контракты); [V1 §1](../../football_culture/business/V1_club_business_archetypes.md#1-пять-архетипов-жизненные-циклы); [D4](../../engine_data/D4_market_injuries_dataset.md); [S4 §2](../simulation/S4_agent_decision.md#2-общая-формула); [мат06 §4](../../football_math_analysis/06_game_theory.md#4-практическое-применение).
- **Исходящие связи (где этот модуль используется):** [C3](wage_model.md); [I1](../ai/opponent_managers.md); [N2](../content/season_storylines.md); [GAP-5 аудит](../../../ENGINE_READINESS_GAPS.md#p1-нужны-для-полноценного-менеджера); [Реестр D-11](../../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо); [engine_architecture](../architecture/engine_architecture.md#1-архитектурное-решение-и-почему-не-ecs) — этот модуль используется в «engine_architecture»; [media_hype](../../00_CONCEPTS/media_hype.md#1-канон-и-определение) — этот модуль используется в «media_hype»; [transfer](../../00_CONCEPTS/transfer.md#1-канон-и-определение) — этот модуль используется в «transfer»; [22_coach_market_events](../../people/22_coach_market_events.md#2-хронометраж-рынка) — этот модуль используется в «22_coach_market_events».
