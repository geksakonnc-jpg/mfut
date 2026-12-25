---
doc_id: "specs/architecture/engine_architecture"
domain: "physics_engine"
target_product: "both"
summary: "GAP-3: архитектура симулятора — event-driven + фиксированный такт, сервер-авторитет, модульная карта (S1–S4 + фоновые лиги), контракты интерфейсов, поток данных матча."
concepts: ["anti_cheat", "determinism", "fatigue", "server_authority", "sim", "tick", "utility", "xg"]
depends_on:
  - "specs/simulation/S1_match_loop"
  - "game_mechanics/2.16_netcode_multiplayer_sim_loops"
  - "gamedev_industry_and_competitors/4.14_roblox_architecture"
last_updated: "2026-12-22"
---

# Спецификация архитектуры симулятора (engine_architecture)

> **Суть документа (TL;DR):** GAP-3, часть1 из3. **Выбор схемы:** event-driven ядро с фиксированным игровым тактом (timestep), [сервер-авторитет](../../00_CONCEPTS/server_authority.md) (Roblox-контекст: [4.14 §2](../../gamedev_industry_and_competitors/4.14_roblox_architecture.md#2-клиент-серверная-модель-ядро)), один контур симуляции и отдельный контур представления ([2.16 §2](../../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#2-двухконтурный-движок-полный-такт-и-быстрый-фон)). Документ фиксирует модульную карту (какие модули есть, кто что считает), поток данных одного тика и контракты интерфейсов между модулями — чтобы GAP-3 «инженерная архитектура» перестал быть концептом и стал чертежом.

## 1. Архитектурное решение (и почему не ECS)

- **Схема:** event-driven ядро + фиксированный такт. [Симулятор](../../00_CONCEPTS/sim.md) менеджера — не физический движок сплошного тела: событий на [тик](../../00_CONCEPTS/tick.md) мало (22 агента × handful действий), поэтому полный event-loop дешевле, чем ECS-итерация по миллионам компонентов. ECS остаётся опцией на будущее, если появится пофрагментная физика ([2.1 §6.3](../../game_mechanics/2.1_match_simulation.md#63-тикрейты-и-производительность)).
- **Такт:** фиксированный `dt` серверного цикла — см. [S1 §3 Модель времени](../simulation/S1_match_loop.md#3-модель-времени). Все формулы ([xG](../../00_CONCEPTS/xg.md), переходы, [utility](../../00_CONCEPTS/utility.md)) считаются от состояния на начало тика — это основа [детерминизм](../../00_CONCEPTS/determinism.md)а ([A2](determinism_and_saves.md)).
- **[Сервер-авторитет](../../00_CONCEPTS/server_authority.md):** клиент только рендерит и шлёт ввод; на Roblox это нативная модель ([4.14 §2](../../gamedev_industry_and_competitors/4.14_roblox_architecture.md#2-клиент-серверная-модель-ядро), [2.16 §1](../../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#1-сервер-авторитет-и-интерполяция)). Латентность компенсируется предсказанием представления, НЕ симуляции.
- **Два контура:** полный такт — для «фокусного» матча игрока; быстрый фон — для параллельных лиг ([2.16 §2](../../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#2-двухконтурный-движок-полный-такт-и-быстрый-фон), [2.9 §4.1](../../game_mechanics/2.9_worldgen_schedules_bg_sim.md#41-двухслойная-модель-quick-sim-vs-full-tick)). Тиры производительности — [A3](performance_tiers.md).

## 2. Модульная карта (кто что считает)

| Модуль | Ответственность | Вход | Выход | Спека |
|---|---|---|---|---|
| `match_loop` | главный цикл, фазы, [тик](../../00_CONCEPTS/tick.md) | [seed](../../00_CONCEPTS/determinism.md), составы, тактики | события, итог | [S1](../simulation/S1_match_loop.md) |
| `xg_function` | шанс удара/гола | позиция, контекст | p ∈ [0,1] | [S2](../simulation/S2_xg_function.md) |
| `phase_transitions` | смены фаз/контекста | состояние матча | новая фаза, модификаторы | [S3](../simulation/S3_phase_transitions.md) |
| `agent_decision` | выбор действий акторов | состояние, роль, план | действие + [utility](../../00_CONCEPTS/utility.md) | [S4](../simulation/S4_agent_decision.md) |
| `background_sim` | быстрая симуляция чужих лиг | результат-события | очки/таблицы | [2.9 §4](../../game_mechanics/2.9_worldgen_schedules_bg_sim.md#4-фоновая-симуляция-параллельных-лиг-производительность) |
| `career_state` | контракты, цены, рост | рынок, тренировки | изменения игроков | [C1](../career/player_development.md), [C2](../career/transfer_market.md) |
| `presentation` | рендер, HUD, звук | события симуляции | картинка/звук | [U1](../ui/ui_map.md), [2.10](../../game_mechanics/2.10_audio_commentary_atmosphere.md) |

## 3. Поток данных одного тика (сквозной)

```text
tick(n):
  1. clock.advance(dt)                       → время (S1 §3)
  2. physics.resolve(prev_actions)           → позиции/мяч (S1 §4, шаг2)
  3. phase_transitions.update(state)         → фаза, модификаторы P (S3)
  4. for each actor: choose_actor(state)     → действия (S4, utility+шум)
  5. resolve_actions(actions, state)         → статистика/события (S1 §4, шаг5)
       └─ при ударе: xg = xg_function(...)   → вероятность гола (S2)
  6. emit(events) → presentation + save_log  → HUD/сейв (A2)
```

Порядок шагов **иммутабелен** — любое переупорядочивание ломает [детерминизм](../../00_CONCEPTS/determinism.md) (чек в [A2](determinism_and_saves.md)).

## 4. Контракты интерфейсов (минимальные сигнатуры)

- `xg_function.shot(context) -> float` — контекст: дистанция, угол, тип удара, передача, давление, [усталост](../../00_CONCEPTS/fatigue.md)ь ([S2 §2](../simulation/S2_xg_function.md#2-форма-модели-канон)).
- `phase_transitions.next(state, rng) -> phase` — только через матрицу P с модификаторами ([S3 §3](../simulation/S3_phase_transitions.md#3-матрица-переходов-p-допущение-d-08)).
- `agent_decision.choose(state, actor) -> action` — [utility](../../00_CONCEPTS/utility.md) + ε-шум,7 действий ([S4 §3](../simulation/S4_agent_decision.md#3-действия-и-утилиты)).
- `match_loop.step(state) -> events[]` — чистая функция от `(state, rng)`; side-effects только в presentation.

## 5. Стыковки с базой

Сетевой контур и [античит](../../00_CONCEPTS/anti_cheat.md): [2.16 §3](../../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#3-античит-и-эксплойты-roblox-и-онлайн-pvp). Судья как модуль решений: [2.2 §6.3](../../game_mechanics/2.2_formats_integrator.md#63-ии-судья-архитектура-решений). Кадровые бюджеты: [4.15 §2](../../gamedev_industry_and_competitors/4.15_roblox_engine_rules.md#2-кадр-и-код).

## 6. Граничные случаи

- **Нет активных действий** — [тик](../../00_CONCEPTS/tick.md) не пуст: clock и фазы всё равно продвигаются (S1 §6).
- **Ошибочное состояние** (NaN позиции) — валидация состояния перед шагом4, фиксация в лог (A2 §save).
- **Разные платформы** — float-сравнение запрещено; хэш-контроль см. A2.

## 7. История изменений

- **2026-12-22** — создан (закрывает GAP-3, часть1 из3): схема event-driven + фикс-такт, модульная карта, поток тика, контракты интерфейсов.

- **Входные зависимости (на чём базируется этот модуль):** [S1 §3 Модель времени](../simulation/S1_match_loop.md#3-модель-времени) — такт; [2.16 §2](../../game_mechanics/2.16_netcode_multiplayer_sim_loops.md#2-двухконтурный-движок-полный-такт-и-быстрый-фон) — контуры; [4.14 §2](../../gamedev_industry_and_competitors/4.14_roblox_architecture.md#2-клиент-серверная-модель-ядро) — [сервер-авторитет](../../00_CONCEPTS/server_authority.md); [A2](determinism_and_saves.md); [A3](performance_tiers.md).
- **Исходящие связи (где этот модуль используется):** [GAP-3 аудит](../../../ENGINE_READINESS_GAPS.md#3-чего-не-хватает-12-пробелов-по-приоритету); [Q2](../qa/qa_strategy.md); [build_and_publish_pipeline](build_and_publish_pipeline.md#1-канонический-пайплайн-наш-стек-проверен-не-менять) — этот модуль используется в «build_and_publish_pipeline».
