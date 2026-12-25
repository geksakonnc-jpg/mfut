---
doc_id: "specs/architecture/determinism_and_saves"
domain: "physics_engine"
target_product: "both"
summary: "GAP-3: детерминизм и сейвы — seed/PRNG, иммутабельный порядок шагов, формат сейва (состояние+лог), replay-хэши, тесты одинаковости."
concepts: ["determinism", "tick", "two_loop"]
depends_on:
  - "specs/simulation/S1_match_loop"
  - "specs/architecture/engine_architecture"
  - "game_mechanics/2.9_worldgen_schedules_bg_sim"
last_updated: "2026-12-22"
---

# Детерминизм, сейвы и replay (determinism_and_saves)

> **Суть документа (TL;DR):** GAP-3, часть2 из3. Матч воспроизводим, если выполнены три условия: (1) один [seed](../../00_CONCEPTS/determinism.md) → один PRNG-поток с фиксированным порядком чтения; (2) иммутабельный порядок шагов тика (архитектура §3); (3) состояние сериализуется целиком (snapshot) плюс лог действий для replay. Документ задаёт формат сейва, правило хэширования и набор тестов (`test-det`), без которых нет отладки, баланса и «повторов» (audit GAP-3, «Почему P0»).

## 1. Источник недетерминизма — и как его закрыть

| Источник | Риск | Решение |
|---|---|---|
| Случайные числа | разные результаты при одном [seed](../../00_CONCEPTS/determinism.md) | один `rng` на матч, читается только в определённом порядке (S1 §7) |
| Порядок итерации по агентам | гонки, «случайные» ничьи | сортировка акторов по `actor_id` перед шагом4 ([S1 §4](../simulation/S1_match_loop.md#4-псевдокод-главного-цикла-сервер)) |
| float/физика платформ | расхождение Roblox-клиентов | симуляция считается на сервере в одном потоке; клиент не считает ([4.14 §2](../../gamedev_industry_and_competitors/4.14_roblox_architecture.md#2-клиент-серверная-модель-ядро)) |
| Время «на стене» | разная скорость кадров | фиксированный dt, не delta-time ([S1 §3](../simulation/S1_match_loop.md#3-модель-времени)) |
| Фоновые лиги | параллельные потоки | [quick-sim](../../00_CONCEPTS/two_loop.md) на отдельном [seed](../../00_CONCEPTS/determinism.md)-ветвлении ([2.9 §4.2](../../game_mechanics/2.9_worldgen_schedules_bg_sim.md#42-детерминизм-и-сиды)) |

**PRNG:** выбор — PCG32 или xoshiro128** `[ДОПУЩЕНИЕ]` (достаточно быстрый, детерминированный на всех платформах, без float в ядре). Семя матча: `[seed](../../00_CONCEPTS/determinism.md) = hash(season, match_id, nonce)` — воспроизводим по номеру матча.

## 2. Формат сейва

```text
save := {
  meta:   { version, seed, match_id, tick },        # версия схемы — обязательна
  state:  { phase, clock, score, actors[22], ball },# полный snapshot
  log:    [ {tick, actor_id, action, rng_draws} ]   # лог действий для replay
}
```

- **Snapshot** — источник истины для продолжения; **log** — источник истины для replay/c отладки.
- При изменении схемы — миграция по `version` или отказ (никогда не грузить «примерно»).
- Объём: один матч-сейв — десятки КБ `[ДОПУЩЕНИЕ]`; допустимо хранить snapshot только на тиках фаз (между фазами — 5 снимков), лог — целиком.

## 3. Replay и контрольные хэши

- `state_hash = fnv1a(serialize(state))` на каждом конце фазы.
- Replay: `[seed](../../00_CONCEPTS/determinism.md) + log` → пересчёт → сравнение хэшей фаз. Расхождение = баг [детерминизм](../../00_CONCEPTS/determinism.md)а (тест `test-det-fail`).
- Хэши пишутся в телеметрию — так QA ловит регрессии на живых серверах ([Q2](../qa/qa_strategy.md)).

## 4. Тесты

- **`test-det` (pass):** один матч, один [seed](../../00_CONCEPTS/determinism.md), 2 прогона → все хэши фаз совпадают.
- **`test-det-order` (pass):** перемешивание порядка входных событий (не акторов) не меняет результат.
- **`test-save-load` (pass):** save на фазе → load → продолжение идентичному эталону.
- **`test-replay` (pass):** replay по логу воспроизводит итоговый счёт.
- Порог:0 расхождений в1000 прогонов `[ДОПУЩЕНИЕ]`.

## 5. Граничные случаи

- **[Seed](../../00_CONCEPTS/determinism.md)=0** — валиден, не «выключатель отладки».
- **Лог повреждён** — матч не воспроизводится, но snapshot грузится (игра продолжается).
- **Версия сейва старше** — миграция или отказ с внятной ошибкой.

## 6. Стыковки

Сохранение прогресса карьеры — тот же принцип snapshot+log, но с версией схемы данных ([C1](../career/player_development.md)). [Детерминизм](../../00_CONCEPTS/determinism.md) фоновых лиг: [2.9 §4.2](../../game_mechanics/2.9_worldgen_schedules_bg_sim.md#42-детерминизм-и-сиды). Связь с [тикрейт](../../00_CONCEPTS/tick.md)ами: [S1 §7](../simulation/S1_match_loop.md#7-детерминизм-и-сейвы).

## 7. История изменений

- **2026-12-22** — создан (закрывает GAP-3, часть2 из3): таблица источников не[детерминизм](../../00_CONCEPTS/determinism.md)а, формат сейва, хэши replay, набор `test-det*`.

- **Входные зависимости (на чём базируется этот модуль):** [S1 §7](../simulation/S1_match_loop.md#7-детерминизм-и-сейвы); [2.9 §4.2](../../game_mechanics/2.9_worldgen_schedules_bg_sim.md#42-детерминизм-и-сиды); [A1](engine_architecture.md); [4.14 §2](../../gamedev_industry_and_competitors/4.14_roblox_architecture.md#2-клиент-серверная-модель-ядро).
- **Исходящие связи (где этот модуль используется):** [Q1](../qa/balance_protocol.md); [Q2](../qa/qa_strategy.md); [A3](performance_tiers.md); [GAP-3 аудит](../../../ENGINE_READINESS_GAPS.md#3-чего-не-хватает-12-пробелов-по-приоритету); [00_ASSUMPTIONS_REGISTER](../../00_ASSUMPTIONS_REGISTER.md#1-зачем-этот-документ) — этот модуль используется в «00_ASSUMPTIONS_REGISTER»; [build_and_publish_pipeline](build_and_publish_pipeline.md#1-канонический-пайплайн-наш-стек-проверен-не-менять) — этот модуль используется в «build_and_publish_pipeline».
