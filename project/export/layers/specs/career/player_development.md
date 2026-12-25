---
doc_id: "specs/career/player_development"
domain: "management_economy"
target_product: "both"
summary: "GAP-4: развитие игрока — кривые роста по возрасту, тренировочные нагрузки, форма/усталость, травмы и возврат, деградация после пика."
concepts: ["chemistry", "fatigue", "injuries", "regens"]
depends_on:
  - "game_mechanics/2.3_players_attributes_roles"
  - "engine_data/D4_market_injuries_dataset"
  - "people/08_coaching_art_development"
last_updated: "2026-12-22"
---

# Развитие игрока: рост, форма, травмы (player_development)

> **Суть документа (TL;DR):** GAP-4. Атрибут игрока — сумма четырёх слоёв: `base` (потенциал), `growth(age)` (кривая роста с пиком25–29), `training` (накопленная нагрузка с затухающей отдачей), `form(t)` (краткосрочная форма/[усталост](../../00_CONCEPTS/fatigue.md)ь). [Травм](../../00_CONCEPTS/injuries.md)ы — отдельный стейт-машина по частотам [D4](../../engine_data/D4_market_injuries_dataset.md), возврат — регресс не-пиковой формы. Все коэффициенты — `[ДОПУЩЕНИЕ]` **D-10** с подгонкой на реальные карьерные дуги (D2: возраст/клубы).

## 1. Модель атрибута (канон)

```text
attr(p, a, t) = clamp( base(p)
                     + growth(a; peak, σ)          # age-кривая
                     + train_gain(load_t, dim)     # тренировки, затухание
                     + form(t)                     # ± форма/усталость
                     - injury_penalty(inj_state),  # травма
                     1..99 )
```

- `growth`: подъём до `peak` (25–29 лет `[ДОПУЩЕНИЕ] D-10`), потом линейный спад до34+ (свободный агент-сценарии: [2.7 §6.1](../../game_mechanics/2.7_game_modes.md#61-кривые-опыта-и-атрибутов) — кривые уже концептуально описаны; здесь — числа).
- `train_gain`: `G·(1 − exp(−load/τ))` — затухающая отдача; перегрузка → рост `fatigue` вместо `gain` ([усталост](../../00_CONCEPTS/fatigue.md)ь: [2.3 §2.3](../../game_mechanics/2.3_players_attributes_roles.md#23-физиология-усталость-травмы)).
- `form(t)`: быстрый слой (±3 `[ДОПУЩЕНИЕ] D-10`), окно ~5 матчей; питается от минут, результатов, психологии ([B3 §3](../../football_culture/locker_room/B3_player_coach_psychology.md#3-модель-влияния-на-поле-формула)).

## 2. Тренировочный цикл (неделя менеджера)

| Действие | Эффект | Предел |
|---|---|---|
| интенсивная сессия | `train_gain +`, `fatigue +` | ≤3 сессий/нед `[ДОПУЩЕНИЕ]` |
| восстановление | `fatigue −`, `form +` | — |
| юношеская игра (U21) | `growth ×1.5` до21 года `[ДОПУЩЕНИЕ]` | только `age ≤21` |
| отдых перед матчем | `fatigue −−` | влияет на стартовый состав (S4) |

Методическая основа — эволюция тренировочных методов ([08 §1.3](../../people/08_coaching_art_development.md#13-развитие-тренировочных-методов-а)); психология нагрузки — [B3 §1](../../football_culture/locker_room/B3_player_coach_psychology.md#1-синдромы-и-состояния-каталог).

## 3. Травмы и возврат (стейт-машина)

```text
healthy --(p_inj(load, age, intensity))--> injured --(T_recovery)--> rehab --> healthy
```

- `p_inj` — по моделям [D4 §3](../../engine_data/D4_market_injuries_dataset.md#3-модель-травм-допущение) (частоты/сроки верифицировать на реальных данных — рецепт в D4).
- Возврат: первые `T_rehab` матчей — `form` стартует с50% и растёт (матчевая практика), `attr` не теряется при сроке <8 нед `[ДОПУЩЕНИЕ]`.
- Долгие [травм](../../00_CONCEPTS/injuries.md)ы (>6 мес) — частичная потеря `base` (3–7%) `[ДОПУЩЕНИЕ]`.
- Контекст медицины: [07 §4](../../people/07_medicine_block.md#4-что-медицина-изменила-в-самой-игре-а).

## 4. Юниоры и регены

Генерация новых игроков — [2.17 §1](../../game_mechanics/2.17_procedural_regens_events_liveops.md#1-генератор-регенов-newgens): имена — [N1](../content/name_generation.md), потенциал `base` — разброс по клубной академии (связка с [2.14](../../game_mechanics/2.14_chemistry_partnerships_soft_integration.md) — «[сыгранность](../../00_CONCEPTS/chemistry.md)» [юниор](../../00_CONCEPTS/regens.md)ов растёт быстрее).

## 5. Тесты

- **`test-dev-fit` (pass):** на D2-снимке (возраст × средний атрибут) модель даёт пик в25–29 и спад34+ в пределах ±10% `[ДОПУЩЕНИЕ]`.
- **`test-fatigue-loop` (pass):** неделя перегрузок → `fatigue` растёт, `form` падает; отдых возвращает к базе.
- **`test-injury-return` (pass):** после возврата форма монотонно растёт6 матчей.

## 6. Граничные случаи

- Игрок17 лет с высоким `base` — рост ускорен, но [травм](../../00_CONCEPTS/injuries.md)оопасность выше (кросс-терм с D4).
- Двойной отпуск/[травм](../../00_CONCEPTS/injuries.md)а подряд — кэп потерь не накапливается бесконечно (clamp).

## 7. Стыковки

- KB: [People 21 Академии](../../people/21_academy_philosophies.md) — три-модели-академий-→-модели-развития; [People 22 Рынок-тренеров](../../people/22_coach_market_events.md) — окно-доверия-тренера-как-событие-карьеры.

Влияние на состав — [S4 §2](../simulation/S4_agent_decision.md#2-общая-формула). Рынок ценит `attr+age` — [C2](transfer_market.md). Калибровка форм — D3/D-10.

## 8. История изменений

- **2026-12-22** — создан (закрывает GAP-4): модель атрибута из4 слоёв, недельный цикл, стейт-машина [травм](../../00_CONCEPTS/injuries.md), `test-dev-fit`.

- **Входные зависимости (на чём базируется этот модуль):** [2.3 §2.3](../../game_mechanics/2.3_players_attributes_roles.md#23-физиология-усталость-травмы); [D4 §3](../../engine_data/D4_market_injuries_dataset.md#3-модель-травм-допущение); [08 §1.3](../../people/08_coaching_art_development.md#13-развитие-тренировочных-методов-а); [B3 §3](../../football_culture/locker_room/B3_player_coach_psychology.md#3-модель-влияния-на-поле-формула); [2.17 §1](../../game_mechanics/2.17_procedural_regens_events_liveops.md#1-генератор-регенов-newgens).
- **Исходящие связи (где этот модуль используется):** [C2](transfer_market.md); [C3](wage_model.md); [I1](../ai/opponent_managers.md); [Q1](../qa/balance_protocol.md); [GAP-4 аудит](../../../ENGINE_READINESS_GAPS.md#p1-нужны-для-полноценного-менеджера); [Реестр D-10](../../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо); [determinism_and_saves](../architecture/determinism_and_saves.md#1-источник-недетерминизма-и-как-его-закрыть) — этот модуль используется в «determinism_and_saves»; [engine_architecture](../architecture/engine_architecture.md#1-архитектурное-решение-и-почему-не-ecs) — этот модуль используется в «engine_architecture»; [season_storylines](../content/season_storylines.md#1-дуга-сезона-скелет) — этот модуль используется в «season_storylines»; [21_academy_philosophies](../../people/21_academy_philosophies.md#2-три-модели-сравнение) — этот модуль используется в «21_academy_philosophies»; [22_coach_market_events](../../people/22_coach_market_events.md#2-хронометраж-рынка) — этот модуль используется в «22_coach_market_events».
