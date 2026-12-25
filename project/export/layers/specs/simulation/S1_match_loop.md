---
doc_id: "layers.specs.simulation.S1_match_loop"
domain: "physics_engine"
target_product: "both"
summary: "L3-спецификация главного цикла матча: входы/выходы, модель времени (такт × k_time), псевдокод серверного цикла, фазовый автомат, граничные случаи, детерминизм по seed, калибровка K1–K7. Закрывает ядро GAP-2."
concepts: ["arcade", "chemistry", "determinism", "fatigue", "injuries", "k1k7", "penalties", "phases", "pressing", "red_cards", "tick", "two_loop", "xg"]
depends_on: ["export/layers/game_mechanics/2.12_match_time_compression.md", "export/layers/game_mechanics/2.11_match_simulation_modes.md", "export/layers/00_CONCEPTS/two_loop.md", "export/layers/game_mechanics/2.3_players_attributes_roles.md", "export/layers/engine_data/D3_match_history_calibration.md", "export/layers/00_KB_STANDARDS_AND_RULES.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Чертёж «как из22 игроков рождается счёт» на уровне менеджера: серверный цикл с событийным разрешением действий, масштабирование времени по [2.12](../../game_mechanics/2.12_match_time_compression.md#2-коэффициент-сжатия-времени), [двухконтурн](../../00_CONCEPTS/two_loop.md)ость [2.11](../../game_mechanics/2.11_match_simulation_modes.md#1-суть-двух-режимов), [фазовый автомат](../../00_CONCEPTS/phases.md) → [S3](S3_phase_transitions.md), решения агентов → [S4](S4_agent_decision.md), шансы → [S2 xG](S2_xg_function.md). Всё считает сервер; [детерминизм](../../00_CONCEPTS/determinism.md) — [seed](../../00_CONCEPTS/determinism.md); сверка — цели [K1–K7](../../00_CONCEPTS/k1k7.md) из [D3](../../engine_data/D3_match_history_calibration.md#4-таблица-целевых-метрик-для-движка-чек-лист-калибровки).

# S1 — Главный цикл матча (match loop): спецификация

## 1. Назначение

Закрывает ядро **GAP-2** ([аудит §3](../../../ENGINE_READINESS_GAPS.md#3-чего-не-хватает-12-пробелов-по-приоритету)): это **L3-спецификация** (входы/выходы/псевдокод/граничные случаи), а не справка. Уровень абстракции — **менеджерский матч** (статистико-событийный), не пофрагментная физика; физика мяча для [аркад](../../00_CONCEPTS/arcade.md)ного продукта — [2.1 §6.3](../../game_mechanics/2.1_match_simulation.md#63-тикрейты-и-производительность).

## 2. Входы и выходы

| Вход | Источник в базе |
|---|---|
| Составы, роли, атрибуты $a_k$, форма/[усталост](../../00_CONCEPTS/fatigue.md)ь/мораль | [2.3 §2.1](../../game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог), [D2](../../engine_data/D2_squads_players_dataset.md) |
| Тактика/схема, [прессинг](../../00_CONCEPTS/pressing.md)-уровень | [2.4](../../game_mechanics/2.4_tactics_schemes_staff.md), [2.13 §3](../../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#3-триггеры-смены-тактики-по-ходу-матча-in-match-shifts) |
| [Сыгранность](../../00_CONCEPTS/chemistry.md) связок $C_{связки}$ | [2.14 §3](../../game_mechanics/2.14_chemistry_partnerships_soft_integration.md#3-обратное-влияние-связок-на-команду-без-читов) |
| Покрытие/погода (μ, множители) | [2.15 §1](../../game_mechanics/2.15_balance_constants_tables.md#1-матрица-покрытий-и-погоды-дополнение-к21) |
| [seed](../../00_CONCEPTS/determinism.md) ([детерминизм](../../00_CONCEPTS/determinism.md)) | §7 этого файла |

| Выход | Назначение |
|---|---|
| Счёт, статистика ( удары, [xG](../../00_CONCEPTS/xg.md), владение) | пост-матч отчёт; сверка [K1–K7](../../00_CONCEPTS/k1k7.md) |
| Лента событий (минута, тип, акторы) | комментарий [2.10](../../game_mechanics/2.10_audio_commentary_atmosphere.md), «чувство матча» |
| [Травм](../../00_CONCEPTS/injuries.md)ы/наказания в матче | → [D4 injuries](../../engine_data/D4_market_injuries_dataset.md#3-модель-травм-допущение) |
| Итоговые изменения игроков ([усталост](../../00_CONCEPTS/fatigue.md)ь, форма) | → мир между матчами |

## 3. Модель времени

- Базовая шкала — **гейм-минуты**0…90+компенсация; реальное время сжатия — множитель $k_{time}$ ([2.12 §2](../../game_mechanics/2.12_match_time_compression.md#2-коэффициент-сжатия-времени), правило D-03 реестра).
- **Событийный, а не покадровый шаг:** действие разрешается не каждый [тик](../../00_CONCEPTS/tick.md), а на событийных узлах (передача завершена, потеря, удар) — между узлами время симуляции идёт «прыжками». Параметр частоты узлов $\Delta\tau$ — **внешний параметр**, подбирается сверкой производительности ([4.15 §2](../../gamedev_industry_and_competitors/4.15_roblox_engine_rules.md#2-кадр-и-код)) и стабильности K-метрик; в формулах — только как переменная, без зашитого числа.
- При $\times240$ и выше — **статистический режим** для нефокусных матчей (см. §5 [2.11](../../game_mechanics/2.11_match_simulation_modes.md#4-связи-с-архитектурой-двухконтурность)).

## 4. Псевдокод главного цикла (сервер)

```text
function simulate_match(home, away, seed, k_time, mode):
    rng = RNG(seed)                      # детерминизм
    state = init_state(home, away)       # составы, формы, C_связки, погода
    minute = 0; score = {home:0, away:0}; events = []
    while minute < 90 + stoppage(state):
        phase = choose_phase(state)            # S3: фазовый автомат
        actor = choose_actor(state, phase)     # S4: utility + шум от rng
        outcome = resolve(actor, phase, state, rng)
        state, ev = apply(state, outcome)      # счёт/усталость/травма/наказание
        events.append(ev); minute += advance(state, k_time)
        if mode == STATISTICAL and not focal:
            return fast_forward(state, rng)    # агрегатный досчёт до конца
    return MatchResult(score, stats(events), state.changes)
```

Инварианты: (1) один `rng` на матч → повторимость; (2) `apply` — единственное место мутаций состояния; (3) голы засчитываются только через `resolve` с типом SHOT и прошедшим [S2 xG](S2_xg_function.md).

## 5. Фазовый автомат (контракт к S3)

Состояния: `BUILDUP → MID → FINAL → SHOT | TURNOVER → TRANSITION_DEF → …`, плюс `SETPIECE`. Цикл берёт текущую фазу у [S3](S3_phase_transitions.md#2-состояния-state-space); переходы и вероятности — там же. Смена тактики игроком вживую — триггеры [2.13 §3](../../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#3-триггеры-смены-тактики-по-ходу-матча-in-match-shifts) (модифицирует матрицу переходов, не ломает цикл).

## 6. Граничные случаи

| Случай | Правило |
|---|---|
| Компенсация времени | `stoppage(state)` растёт с заменами/[травм](../../00_CONCEPTS/injuries.md)ами/симуляциями $[ДОПУЩЕНИЕ]$ (коридор1–5 мин) — в реестре через D-08 |
| [Красная карточк](../../00_CONCEPTS/red_cards.md)а | убрать агента; модификаторы матрицы S3 ×[ДОПУЩЕНИЕ]; не нулевой «10 vs11» |
| [Пенальти](../../00_CONCEPTS/penalties.md) | отдельный класс [xG](../../00_CONCEPTS/xg.md) ([S2 §3](S2_xg_function.md#3-штрафной-удар-отдельный-класс)) |
| [Травм](../../00_CONCEPTS/injuries.md)а в матче | бросок [D4](../../engine_data/D4_market_injuries_dataset.md#3-модель-травм-допущение) с вероятностью от нагрузки [2.3 §2.3](../../game_mechanics/2.3_players_attributes_roles.md#23-физиология-усталость-травмы); замена — пауза цикла на1 «узел» |
| Ничья | допустима (K2 — доля ничьих26.1%); тайм-аутов нет |

## 7. Детерминизм и сейвы

- Один `[seed](../../00_CONCEPTS/determinism.md)` (матч = hash(season, round, home, away, season_nonce)) → **одинаковый результат при повторном прогоне** — обязательное условие отладки и баланса.
- Состояние матча сериализуется на узлах фаз — это точка сейва/тикового восстановления.
- Клиенту — только снимок (счёт, фаза, лента): [4.14 §2](../../gamedev_industry_and_competitors/4.14_roblox_architecture.md#2-клиент-серверная-модель-ядро).

## 8. Планка калибровки

Прогон10 000 сезонов → сверка **[K1–K7](../../00_CONCEPTS/k1k7.md)** ([D3 §4](../../engine_data/D3_match_history_calibration.md#4-таблица-целевых-метрик-для-движка-чек-лист-калибровки)): голы/матч3.18±0.15, ничьи26.1%±3, очки хозяев58.2%±3 и т.д. Режимы и QA — [2.11 §1](../../game_mechanics/2.11_match_simulation_modes.md#1-суть-двух-режимов), [2.7 §6.5](../../game_mechanics/2.7_game_modes.md#65-чек-лист-баланса-qa-стенд).

## 9. История изменений

- **2026-12-19** — создан S1 (GAP-2): I/O-контракт, событийный цикл с $k_{time}$, псевдокод, [фазовый автомат](../../00_CONCEPTS/phases.md) (→S3),6 граничных случаев, [seed](../../00_CONCEPTS/determinism.md)-[детерминизм](../../00_CONCEPTS/determinism.md), привязка к [K1–K7](../../00_CONCEPTS/k1k7.md).

---
## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [2.12 Время](../../game_mechanics/2.12_match_time_compression.md#2-коэффициент-сжатия-времени) — $k_{time}$; [2.11 Режимы](../../game_mechanics/2.11_match_simulation_modes.md#1-суть-двух-режимов) — [двухконтурн](../../00_CONCEPTS/two_loop.md)ость; [2.3 Атрибуты](../../game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог) — входы; [D3 Калибровка](../../engine_data/D3_match_history_calibration.md#4-таблица-целевых-метрик-для-движка-чек-лист-калибровки) — цели; [Конституция §5.3](../../00_KB_STANDARDS_AND_RULES.md#53-антигаллюцинации-числа-и-факты) — числа.
- **Исходящие связи (где этот модуль используется):** [S2 xG](S2_xg_function.md) — разрешение ударов; [S3 Переходы](S3_phase_transitions.md) — фазы цикла; [S4 Решения](S4_agent_decision.md) — выбор актора; [4.14 Roblox](../../gamedev_industry_and_competitors/4.14_roblox_architecture.md#7-связь-с-нашим-движком-менеджера) — серверный хостинг; [determinism_and_saves](../architecture/determinism_and_saves.md#1-источник-недетерминизма-и-как-его-закрыть) — этот модуль используется в «determinism_and_saves»; [engine_architecture](../architecture/engine_architecture.md#1-архитектурное-решение-и-почему-не-ecs) — этот модуль используется в «engine_architecture»; [performance_tiers](../architecture/performance_tiers.md#1-таблица-тиров) — этот модуль используется в «performance_tiers»; [match_experience](../experience/match_experience.md#1-кривая-напряжения-tension) — этот модуль используется в «match_experience»; [balance_protocol](../qa/balance_protocol.md#1-цикл-шаг-за-шагом) — этот модуль используется в «balance_protocol»; [monte_carlo](../../00_CONCEPTS/monte_carlo.md#1-канон-и-определение) — этот модуль используется в «monte_carlo»; [sim](../../00_CONCEPTS/sim.md#1-канон-и-определение) — этот модуль используется в «sim».
