---
doc_id: "specs/qa/qa_strategy"
domain: "physics_engine"
target_product: "both"
summary: "GAP-9: стратегия тестов симуляции — пирамида (детерминизм, мета, перф, ИИ, регресс), smoke-набор, CI-пороги."
concepts: ["determinism", "k1k7", "utility", "xg"]
depends_on:
  - "specs/architecture/determinism_and_saves"
  - "specs/qa/balance_protocol"
  - "game_mechanics/2.7_game_modes"
last_updated: "2026-12-22"
---

# Стратегия QA симуляции (qa_strategy)

> **Суть документа (TL;DR):** GAP-9. Пирамида тестов движка: **[детерминизм](../../00_CONCEPTS/determinism.md)** (один [seed](../../00_CONCEPTS/determinism.md) — один матч) → **юнит** (формулы [xG](../../00_CONCEPTS/xg.md)/P/[utility](../../00_CONCEPTS/utility.md) монотонны) → **регресс** ([K1–K7](../../00_CONCEPTS/k1k7.md)-коридоры не уехали) → **перф** (бюджеты тиров) → **ИИ-сэнс** (не вырождаются ли стратегии) → **smoke** (матч до финала на CI). Полный прогон баланса — отдельным циклом [Q1](balance_protocol.md). Пороги — `[ДОПУЩЕНИЕ]`.

## 1. Пирамида и что она ловит

| Уровень | Тесты | Ловит | Частота |
|---|---|---|---|
| L0 [детерминизм](../../00_CONCEPTS/determinism.md) | `test-det`, `test-det-order`, `test-save-load`, `test-replay` ([A2 §4](../architecture/determinism_and_saves.md#4-тесты)) | гонки, порядок итераций, float-сюрпризы | каждый коммит |
| L1 юнит | [xG](../../00_CONCEPTS/xg.md): монотонность по дистанции/давлению ([S2 §5](../simulation/S2_xg_function.md#5-калибровка-и-верификация)); P: строки суммы=1 ([S3 §3](../simulation/S3_phase_transitions.md#3-матрица-переходов-p-допущение-d-08)); [utility](../../00_CONCEPTS/utility.md): больше очков — лучше ([S4 §5](../simulation/S4_agent_decision.md#5-верификация)) | сломанная формула | каждый коммит |
| L2 регресс | коридоры [K1–K7](../../00_CONCEPTS/k1k7.md) на1000 матчей ([Q1 §3](balance_protocol.md#3-пороги-приёмки-все-допущение-коридоры-d-03)) | «тихая» правка сломала баланс | на мерже спеков коэффициентов |
| L3 перф | `test-perf-t0`, `test-tier-equivalence`, `test-ff-speed` ([A3 §4](../architecture/performance_tiers.md#4-тесты)) | деградация тика, расхождение тиров | ночь |
| L4 ИИ-сэнс | `test-ai-no-degenerate`, `test-ai-crisis` ([I1 §5](../ai/opponent_managers.md#5-тесты)) | вырождение профилей | неделю |
| L5 smoke | полный матч T0 [seed](../../00_CONCEPTS/determinism.md)=42 → финальный счёт совпал с золотым файлом | «сломался целиком» | каждый коммит |

## 2. Золотые файлы (golden)

- 3 референс-матча ([seed](../../00_CONCEPTS/determinism.md)=1/42/999): лог фаз + итоговый счёт + хэши. Расхождение = L0/L5 FAIL.
- Золотые обновляются ТОЛЬКО осознанным коммитом с обоснованием в changelog.

## 3. Smoke-набор на CI (≤5 минут `[ДОПУЩЕНИЕ]`)

```text
det×3 → unit-набор → golden-матч×1 → K-коридоры-быстро(1000 T2) → perf-budget(1 прогон)
```

- Пропуск L0/L5 = мерж заблокирован (правило QA из [2.7 §6.5](../../game_mechanics/2.7_game_modes.md#65-чек-лист-баланса-qa-стенд)).
- Тесты пишутся по рецепту [реестр §4](../../00_ASSUMPTIONS_REGISTER.md#4-рецепты-тестов-как-писать-проверку): всегда указание PASS/FAIL и порога.

## 4. Что НЕ тестируем автотестами

- «Ощущение матча» — только итерации UX и `test-drama-kpis` ([E1 §5](../experience/match_experience.md#5-тесты)); планировать2–3 итерации (риск из [аудита §5.4](../../../ENGINE_READINESS_GAPS.md#5-как-продолжать-в-этой-системе)).
- Визуальные ассеты/UI — ручной чек-лист по [U1](../ui/ui_map.md).

## 5. Граничные случаи

- Флейки (нестабильные) — тест с шумом переносится в L2/L3 (ночь), не в CI-блокер.
- Новый GAP-спека → её тесты добавляются в пирамиду в тот же PR (правило встраивания).

## 6. Стыковки

[Детерминизм](../../00_CONCEPTS/determinism.md) — [A2](../architecture/determinism_and_saves.md). Баланс-цикл — [Q1](balance_protocol.md). Калибровка метрик — [S2 §5](../simulation/S2_xg_function.md#5-калибровка-и-верификация).

## 7. История изменений

- **2026-12-22** — создан (закрывает GAP-9): пирамида L0–L5, золотые файлы, smoke-набор CI, границы автотестов.

- **Входные зависимости (на чём базируется этот модуль):** [A2](../architecture/determinism_and_saves.md); [Q1](balance_protocol.md); [2.7 §6.5](../../game_mechanics/2.7_game_modes.md#65-чек-лист-баланса-qa-стенд); [I1 §5](../ai/opponent_managers.md#5-тесты); [E1 §5](../experience/match_experience.md#5-тесты).
- **Исходящие связи (где этот модуль используется):** [GAP-9 аудит](../../../ENGINE_READINESS_GAPS.md); [engine_architecture](../architecture/engine_architecture.md#1-архитектурное-решение-и-почему-не-ecs) — этот модуль используется в «engine_architecture».
