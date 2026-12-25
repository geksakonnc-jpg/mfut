---
doc_id: "layers.specs.simulation.S2_xg_function"
domain: "physics_engine"
target_product: "both"
summary: "L3-спецификация xG-функции: форма модели (логистика vs градиентный бустинг), факторы удара, отдельный класс пенальти, калибровка reliability-кривой, согласованность с K7. Коэффициенты [ДОПУЩЕНИЕ] D-07 с планом подгонки на StatBomb open data."
concepts: ["ece", "epv", "k1k7", "obso", "penalties", "pressure", "utility", "xg"]
depends_on: ["export/layers/football_math_analysis/01_probability_and_statistics.md", "export/layers/football_math_analysis/08_epv.md", "export/layers/football_math_analysis/09_obso_off_ball_scoring_opportunity.md", "export/layers/game_mechanics/2.3_players_attributes_roles.md", "export/layers/engine_data/D3_match_history_calibration.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Как считать шанс гола: $[xG](../../00_CONCEPTS/xg.md)=\sigma(\beta_0+\sum_i \beta_i f_i(\text{удар}))$ — логистическая модель с факторами (дистанция, угол, часть тела, давление, фаза); альтернатива для точности — градиентный бустинг (чёрный ящик → только для эталона). Коэффициенты — `[ДОПУЩЕНИЕ]` **D-07**: подгонка на открытых данных StatBomb + reliability-кривая → `[ПОДТВЕРЖДЕНО: test-[xg](../../00_CONCEPTS/xg.md)-fit]`. [Пенальти](../../00_CONCEPTS/penalties.md) — отдельный класс. Суммарный [xG](../../00_CONCEPTS/xg.md) топ-бомбардира сверяется с [K7](../../00_CONCEPTS/k1k7.md).

# S2 — xG-функция: спецификация

## 1. Источники и рамки

- Открытые события для подгонки: [StatsBomb open data](https://github.com/statsbomb/open-data) (лицензия CC, реальные матчи с координатами ударов).
- Связанные метрики базы: [EPV](../../00_CONCEPTS/epv.md) — [мат08](../../football_math_analysis/08_epv.md#1-что-это), [OBSO](../../00_CONCEPTS/obso.md) — [мат09 §2](../../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#2-формула), статистика — [мат01 §2](../../football_math_analysis/01_probability_and_statistics.md#2-метрики-и-формулы).
- Антигаллюцинация: **никаких «готовых» коэффициентов из памяти** — только форма модели и план подгонки ([§5](#5-калибровка-и-верификация)).

## 2. Форма модели (канон)

$$[xG](../../00_CONCEPTS/xg.md)(\text{удар}) = \sigma\Big(\beta_0 + \beta_d\,f_d(d) + \beta_a\,g_a(\alpha) + \sum_{p}\beta_p\,\mathbb{1}[\text{part}=p] + \beta_{pr}\,[pressure](../../00_CONCEPTS/pressure.md) + \beta_{ph}\,phase + \beta_{h}\,home\Big)$$

где $\sigma(z)=1/(1+e^{-z})$; $d$ — дистанция до ворот, $\alpha$ — угол обзора, `part` — нога/голова/со штрафной, `[pressure](../../00_CONCEPTS/pressure.md)` — давление обороняющихся, `phase` — открытая игра/стандарт.

| Фактор | Тип | Ожидаемый знак $\beta$ | Статус |
|---|---|---|---|
| дистанция $f_d(d)$ (обратная, напр. $1/d$ или лог) | непрерывный | **−** | `[ДОПУЩЕНИЕ]` D-07 |
| угол $\alpha$ | непрерывный | **+** | D-07 |
| часть тела (нога > голова) | категория | **+ / −** | D-07 |
| давление (число оппонентов в радиусе) | ординал | **−** | D-07 |
| фаза (стандарт > открытая?) | категория | empir. | D-07 |
| домашний фактор | бинарный | малый **+** | D-07 |

**Два кандидата:** (А) **логистическая регрессия** — интерпретируема, стабильна на малых данных, принимается по умолчанию; (Б) **градиентный бустинг** — верхняя граница точности, но чёрный ящик → только эталон для сравнения A/B, не продакшн-решение без интерпретации.

## 3. Штрафной удар — отдельный класс

[Пенальти](../../00_CONCEPTS/penalties.md) не входит в общую регрессию: своя модель $xG_{pen}=\sigma(\beta_{pen})$ с ожидаемой полосой **~0.75–0.80 `[ДОПУЩЕНИЕ]`** (проверка: подгонка на серии [пенальти](../../00_CONCEPTS/penalties.md) открытых данных → `[ПОДТВЕРЖДЕНО: test-[xg](../../00_CONCEPTS/xg.md)-pen]`). [Пенальти](../../00_CONCEPTS/penalties.md) в матче всегда резолвится этой моделью ([S1 §6](S1_match_loop.md#6-граничные-случаи)).

## 4. Согласованность с базой

- Сумма [xG](../../00_CONCEPTS/xg.md) по матчу → метрика в пост-отчёте (мир [world15-статистики](../../football_math_analysis/01_probability_and_statistics.md#2-метрики-и-формулы)).
- **[K7](../../00_CONCEPTS/k1k7.md):** суммарный [xG](../../00_CONCEPTS/xg.md) лучшего бомбардира сезона должен быть сопоставим с его голами (20–30, [D3 §4](../../engine_data/D3_match_history_calibration.md#4-таблица-целевых-метрик-для-движка-чек-лист-калибровки)): систематический перекос (голы ≫ [xG](../../00_CONCEPTS/xg.md)) → недооценка элитных финишеров → чинить через фактор «качество завершения» (вклад в $R_{role}$ — [2.3 §2.1](../../game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог)).
- Не подменять: **[xG](../../00_CONCEPTS/xg.md) ≠ [OBSO](../../00_CONCEPTS/obso.md)** (шанс без мяча — [мат09](../../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#1-что-это)) и ≠ [EPV](../../00_CONCEPTS/epv.md) (ценность владения — [мат08](../../football_math_analysis/08_epv.md#1-что-это)).

## 5. Калибровка и верификация

1. **Подгонка (тест фактологический):** выборка ≥1000 ударов из StatBomb open data → обучить (А) → коэффициенты с CIs → `[ПОДТВЕРЖДЕНО: test-[xg](../../00_CONCEPTS/xg.md)-fit]` или `[ОПРОВЕРЖЕНО]` (плохая устойчивость) + строка в [журнале §5](../../00_ASSUMPTIONS_REGISTER.md#5-журнал-статусов-история-раньше-теперь).
2. **Reliability-кривая:** бины по [xG](../../00_CONCEPTS/xg.md) (0.05 шаг) — наблюдаемая частота гола ≈ среднему [xG](../../00_CONCEPTS/xg.md) бина; метрика **[ECE](../../00_CONCEPTS/ece.md)** ≤0.05 `[ДОПУЩЕНИЕ: порог]`.
3. **A/B:** логистика vs бустинг — если бустинг лучше <2 п.п. по [ECE](../../00_CONCEPTS/ece.md) → берём логистику (проще, интерпретируемее).
4. Прогон в матче:10 000 матчей → [K1–K7](../../00_CONCEPTS/k1k7.md) ([S1 §8](S1_match_loop.md#8-планка-калибровки)).

## 6. Антипаттерны

- Не считать [xG](../../00_CONCEPTS/xg.md) «на глаз» в рантайме по одной формуле без подгонки (галлюцинация коэффициентов).
- Не смешивать пост-матчевый [xG](../../00_CONCEPTS/xg.md) (на основе фактических ударов) с live-прогнозом (на основе модели) — разные числа, оба законны, маркировать.
- Не использовать [xG](../../00_CONCEPTS/xg.md) как единственную оценку элитности — рядом идут [OBSO](../../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#1-что-это) и [EPV](../../00_CONCEPTS/epv.md).

## 7. История изменений

- **2026-12-19** — создан S2 (GAP-2): форма логистической [xG](../../00_CONCEPTS/xg.md)-модели,6 факторов с ожидаемыми знаками, отдельный класс [пенальти](../../00_CONCEPTS/penalties.md) (0.75–0.80 `[ДОПУЩЕНИЕ]`), протокол подгонки/[ECE](../../00_CONCEPTS/ece.md)/A/B; допущения коэффициентов заведены как **D-07**.

---
## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [мат01 Вероятности](../../football_math_analysis/01_probability_and_statistics.md#2-метрики-и-формулы) — $\sigma$/ошибки; [мат08 EPV](../../football_math_analysis/08_epv.md#1-что-это) и [мат09 OBSO](../../football_math_analysis/09_obso_off_ball_scoring_opportunity.md#1-что-это) — соседние метрики; [2.3 Атрибуты](../../game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог) — завершение; [D3 K7](../../engine_data/D3_match_history_calibration.md#4-таблица-целевых-метрик-для-движка-чек-лист-калибровки) — сверка.
- **Исходящие связи (где этот модуль используется):** [S1 Цикл](S1_match_loop.md#4-псевдокод-главного-цикла-сервер) — резолв ударов; [S3 Переходы](S3_phase_transitions.md#3-матрица-переходов-p-допущение-d-08) — путь к голу; [S4 Решения](S4_agent_decision.md#3-действия-и-утилиты) — [utility](../../00_CONCEPTS/utility.md) бить/пасовать; [Реестр D-07](../../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо) — статус коэффициентов; [00_ASSUMPTIONS_REGISTER](../../00_ASSUMPTIONS_REGISTER.md#1-зачем-этот-документ) — этот модуль используется в «00_ASSUMPTIONS_REGISTER»; [engine_architecture](../architecture/engine_architecture.md#1-архитектурное-решение-и-почему-не-ecs) — этот модуль используется в «engine_architecture»; [performance_tiers](../architecture/performance_tiers.md#1-таблица-тиров) — этот модуль используется в «performance_tiers»; [match_experience](../experience/match_experience.md#1-кривая-напряжения-tension) — этот модуль используется в «match_experience»; [balance_protocol](../qa/balance_protocol.md#1-цикл-шаг-за-шагом) — этот модуль используется в «balance_protocol»; [qa_strategy](../qa/qa_strategy.md#1-пирамида-и-что-она-ловит) — этот модуль используется в «qa_strategy»; [ui_map](../ui/ui_map.md#1-дерево-навигации) — этот модуль используется в «ui_map».
