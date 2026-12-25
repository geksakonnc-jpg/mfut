---
doc_id: "layers.specs.simulation.S3_phase_transitions"
domain: "physics_engine"
target_product: "both"
summary: "L3-спецификация фазовых переходов матча: марковский автомат состояний (BUILDUP/MID/FINAL/SHOT/TURNOVER/TRANSITION/SETPIECE), шаблон матрицы переходов [ДОПУЩЕНИЕ] D-08, модификаторы (счёт/время/красные/сыгранность), согласованность путей с K1, план подгонки на события StatBomb."
concepts: ["chemistry", "fatigue", "k1k7", "phases", "pressing", "red_cards", "utility", "xg"]
depends_on: ["export/layers/football_math_analysis/01_probability_and_statistics.md", "export/layers/game_mechanics/2.13_fluid_formations_inmatch_dynamics.md", "export/layers/game_mechanics/2.14_chemistry_partnerships_soft_integration.md", "export/layers/engine_data/D3_match_history_calibration.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Как владение превращается в гол: марковский автомат из7 состояний, [матрица переходов](../../00_CONCEPTS/phases.md) $P$ (строки =1), вероятность гола за матч = сумма путей $P(\text{путь}\to\text{SHOT})\cdot [xG](../../00_CONCEPTS/xg.md)$ — и **эта сумма обязана сойтись с [K1](../../00_CONCEPTS/k1k7.md) =3.18**. Модификаторы $P$ от счёта/времени/красных/связок — все `[ДОПУЩЕНИЕ]` (D-08) с планом подгонки на открытых событийных данных.

# S3 — Фазовые переходы: спецификация

## 1. Источники

- Математический аппарат марковских цепей — [мат01 §1–2](../../football_math_analysis/01_probability_and_statistics.md#1-математический-аппарат-и-обоснование); стыковка триггеров тактики — [2.13 §3](../../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#3-триггеры-смены-тактики-по-ходу-матча-in-match-shifts); [сыгранность](../../00_CONCEPTS/chemistry.md) — [2.14 §3](../../game_mechanics/2.14_chemistry_partnerships_soft_integration.md#3-обратное-влияние-связок-на-команду-без-читов).
- Данные для подгонки: [StatsBomb open data](https://github.com/statsbomb/open-data) (последовательности событий).

## 2. Состояния (state space)

| Код | Состояние | Описание |
|---|---|---|
| `B` | Build-up | начало/розыгрыш от обороны |
| `M` | Mid-third | мяч в средней трети |
| `F` | Final third | вход в атакующую треть |
| `S` | Shot | удар — терминальное «хорошее» состояние |
| `X` | Turnover→Transition | потеря → быстрый переход соперника |
| `D` | Defense | оборона против перехода |
| `P` | Set-piece | стандарт (угловой/штрафной/свободный) |

Состояние команды-соперника — зеркальное; полное состояние матча = пара $(state_{home}, state_{away})$ + счёт + минута.

## 3. Матрица переходов $P$ `[ДОПУЩЕНИЕ]` (D-08)

$$P=\begin{pmatrix} P_{BB} & P_{BM} & P_{BX} & \cdots \\ & \ddots & & \\ \end{pmatrix},\qquad \sum_j P_{ij}=1\ \forall i$$

Шаблон коридоров (значения — `[ДОПУЩЕНИЕ]`, подгонка §5):

| из\в | B | M | F | S | X | P |
|---|---|---|---|---|---|---|
| B | .45–.65 | .20–.35 | — | — | .08–.18 | .03–.08 |
| M | — | .35–.55 | .20–.35 | .05–.10 | .10–.20 | .03–.07 |
| F | — | .10–.20 | .30–.45 | .12–.22 | .08–.15 | .05–.10 |
| X (переход) | .15–.30 | .25–.40 | .20–.35 | .10–.18 | — | — |

**Согласованность с голами (жёсткий чек):** $\sum_{\text{пути}} P(\text{путь}\to S)\cdot [xG](../../00_CONCEPTS/xg.md) \approx [K1](../../00_CONCEPTS/k1k7.md)=3.18$ гола/матч ([D3 §2](../../engine_data/D3_match_history_calibration.md#2-вычисленные-агрегаты-цели-калибровки)) на обеих командах суммарно. Рассинхрон >±0.15 → правка коридоров, не «костыля» в [xG](../../00_CONCEPTS/xg.md).

## 4. Модификаторы $P$ (многофакторные, все `[ДОПУЩЕНИЕ]`)

| Фактор | Влияние (черновик) | Источник в базе |
|---|---|---|
| Отставание/победа | отставание → $P_{F}, P_{S}$ ×1.2–1.5, $P_{B}$ ×0.7 | [2.13 §3](../../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#3-триггеры-смены-тактики-по-ходу-матча-in-match-shifts) (триггеры) |
| Минуты ([усталост](../../00_CONCEPTS/fatigue.md)ь) | конец матча → $P_{X}$ ×1.1–1.3 (ошибки) | [2.3 §2.3](../../game_mechanics/2.3_players_attributes_roles.md#23-физиология-усталость-травмы) |
| [Красная карточк](../../00_CONCEPTS/red_cards.md)а | в minority: $P_{F},P_{S}$ ×0.6–0.8 | [S1 §6](S1_match_loop.md#6-граничные-случаи) |
| [Сыгранность](../../00_CONCEPTS/chemistry.md) $C_{связки}$ | ±5–10% на $P_{BM},P_{MF}$ | [2.14 §3](../../game_mechanics/2.14_chemistry_partnerships_soft_integration.md#3-обратное-влияние-связок-на-команду-без-читов) |
| Домашний фактор | базовый +к очкам хозяев58.2% — через симметричный сдвиг $P$ | [D3 §2](../../engine_data/D3_match_history_calibration.md#2-вычисленные-агрегаты-цели-калибровки) |
| Тактика ([прессинг](../../00_CONCEPTS/pressing.md)) | высокий [прессинг](../../00_CONCEPTS/pressing.md): $P_{X}$ ↑ и $P_{B}$ соперника ↑ | [2.4](../../game_mechanics/2.4_tactics_schemes_staff.md) |

## 5. Подгонка и верификация

1. **Тест фактологический:** из последовательностей StatBomb (≥100 матчей) выстроить эмпирическую $P$ → сверить с коридорами §3 → `[ПОДТВЕРЖДЕНО: test-phase-fit]`.
2. **Чек сумм:** строки $P$ =1 (математический тест — [рецепт §4](../../00_ASSUMPTIONS_REGISTER.md#4-рецепты-тестов-как-писать-проверку)).
3. **Чек гола:** $P\cdot [xG](../../00_CONCEPTS/xg.md) \to [K1](../../00_CONCEPTS/k1k7.md)$ ([S1 §8](S1_match_loop.md#8-планка-калибровки)), K2 (ничьи) — через симметрию сил.
4. Плейтест решений: n≥100 матчей на тактику — [2.7 §6.5](../../game_mechanics/2.7_game_modes.md#65-чек-лист-баланса-qa-стенд).

## 6. Граничные случаи

- `P` при вратаре с мячом: из `D` — путь в `B` с вероятностью «длинный/короткий» ×[ДОПУЩЕНИЕ].
- Стандарт `P`: микро-цикл (штрафной → отражение → добивание) — упрощённо один узел `P → S | X | M`.
- Каждый переход — один «узел» цикла [S1 §3](S1_match_loop.md#3-модель-времени); время между узлами масштабируется $k_{time}$.

## 7. История изменений

- **2026-12-19** — создан S3 (GAP-2):7 состояний, шаблон матрицы с коридорами `[ДОПУЩЕНИЕ]`,6 модификаторов, жёсткий чек «пути→[K1](../../00_CONCEPTS/k1k7.md)», протокол подгонки на StatBomb.

---
## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [мат01 Марков/метрики](../../football_math_analysis/01_probability_and_statistics.md#1-математический-аппарат-и-обоснование) — аппарат; [2.13 Триггеры](../../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#3-триггеры-смены-тактики-по-ходу-матча-in-match-shifts) — смены тактики; [2.14 Сыгранность](../../game_mechanics/2.14_chemistry_partnerships_soft_integration.md#3-обратное-влияние-связок-на-команду-без-читов) — $C$; [D3](../../engine_data/D3_match_history_calibration.md#2-вычисленные-агрегаты-цели-калибровки) — цели.
- **Исходящие связи (где этот модуль используется):** [S1 Цикл](S1_match_loop.md#5-фазовый-автомат-контракт-к-s3) — контракт фаз; [S2 xG](S2_xg_function.md) — резолв `S`; [S4 Решения](S4_agent_decision.md#2-общая-формула) — [utility](../../00_CONCEPTS/utility.md) зависит от состояния; [Реестр D-08](../../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо) — статус $P$; [00_ASSUMPTIONS_REGISTER](../../00_ASSUMPTIONS_REGISTER.md#1-зачем-этот-документ) — этот модуль используется в «00_ASSUMPTIONS_REGISTER»; [engine_architecture](../architecture/engine_architecture.md#1-архитектурное-решение-и-почему-не-ecs) — этот модуль используется в «engine_architecture»; [balance_protocol](../qa/balance_protocol.md#1-цикл-шаг-за-шагом) — этот модуль используется в «balance_protocol»; [qa_strategy](../qa/qa_strategy.md#1-пирамида-и-что-она-ловит) — этот модуль используется в «qa_strategy»; [pitch_control](../../00_CONCEPTS/pitch_control.md#1-канон-и-определение) — этот модуль используется в «pitch_control».
