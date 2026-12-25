---
doc_id: "layers.football_math_analysis.08_epv"
domain: "math_metrics"
target_product: "both"
summary: "EPV (Expected Possession Value): ожидаемая ценность владения — формула, компоненты (Pitch Control + ценность + модели действий), требования к трекинг-данным, стыки с xT/VAEP/xG."
concepts: ["epv", "obso", "pitch_control", "xg"]
depends_on: ["export/layers/football_math_analysis/03_euclidean_geometry.md", "export/layers/football_math_analysis/02_graph_theory.md", "export/layers/football_math_analysis/07_pipeline_and_priorities.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** [EPV](../00_CONCEPTS/epv.md) = вероятность, что текущее владение закончится голом, в каждой точке поля и каждый момент времени; считается из трекинг-данных как произведение «ценность позиции × вероятность контроля». Канон-раздел метрики; внешние числа только с источником.

# 08 — EPV (Expected Possession Value): ожидаемая ценность владения

## 1. Что это

**[EPV](../00_CONCEPTS/epv.md) (expected possession value)** — ожидаемая ценность владения: для каждого
момента $t$ владения и каждой точки поля — вероятность, что владение команды
закончится голом этой или соперника, с учётом положений всех22 игроков и мяча.
Разработана **Javier Fernández, Luke Bornn, Dan Cervone** и коллегами
(серия работ2018–2020; полная статья — arXiv:2011.09426,2020).

Определение: $G \in \{-1, +1\}$ — гол команды или соперника в конце владения,
$\mathcal{T}_t$ — снимок спатиотемпорального состояния в момент $t$:

$$EPV_t = \mathbb{E}\!\left[G \mid \mathcal{T}_t\right]$$

В отличие от xT (сетка, только позиция мяча), [EPV](../00_CONCEPTS/epv.md) — **непрерывная поверхность**
на траектории владения, условная на полное состояние игры.

## 2. Три компонента модели

1. **[Pitch Control](../00_CONCEPTS/pitch_control.md)** — для каждой точки: вероятность, что команда завладеет
   мячом в этой точке (физическая модель достижения; слой из
   [мат03 → Метрики](03_euclidean_geometry.md#2-метрики-и-формулы),
   наследует Spearman-2018 и варианты Fernández-Bornn).
2. **Ценность позиции (ball value)** — вероятность гола из точки при
   владении; непрерывный аналог xT (см. [мат02 → Метрики](02_graph_theory.md#2-метрики-и-формулы)).
3. **Модели действий** — pass / carry / shot: вероятность успешности
   каждого действия и его ценность (shot-компонента = [xG](../00_CONCEPTS/xg.md)).

Композиция по Марковскому представлению: ценность действия = прирост [EPV](../00_CONCEPTS/epv.md).
Ценность передачи из $R_i$ в $R_f$:

$$\Delta [EPV](../00_CONCEPTS/epv.md) = [EPV](../00_CONCEPTS/epv.md)(R_f) - [EPV](../00_CONCEPTS/epv.md)(R_i)$$

Ожидаемая ценность **варианта** передачи (с учётом вероятности доставки —
умножение на [Pitch Control](../00_CONCEPTS/pitch_control.md)), как в коде Friends of Tracking:

$$EEPV_{added} = P_C(R_f)\cdot [EPV](../00_CONCEPTS/epv.md)(R_f) - P_C(R_i)\cdot [EPV](../00_CONCEPTS/epv.md)(R_i)$$

## 3. Требования к данным (статус в базе)

- Нужен **трекинг** (22 игрока + мяч, частота10–25 Гц) + синхронизированные
  event-данные; по одним event-данным [EPV](../00_CONCEPTS/epv.md) не считается.
- По пайплайну базы это **L3-уровень** —
  [мат07 → Приоритеты](07_pipeline_and_priorities.md#4-приоритеты-по-затратности-данных-практический-итог):
  event → CV → трекинг. Публичной готовой [EPV](../00_CONCEPTS/epv.md)-таблицы нет (в отличие от [xG](../00_CONCEPTS/xg.md)).
- Для ядра симуляции применимо как **интерфейс оценки действий**, но не как
  вход в tick-симуляцию без трекинга.

## 4. Связи с другими метриками

| Метрика | Отношение к [EPV](../00_CONCEPTS/epv.md) |
|---|---|
| xT | статичный сеточный «предок»; [EPV](../00_CONCEPTS/epv.md) = непрерывная версия + состояние |
| [Pitch Control](../00_CONCEPTS/pitch_control.md) | один из трёх компонентов [EPV](../00_CONCEPTS/epv.md) |
| [xG](../00_CONCEPTS/xg.md) | shot-компонента модели действий [EPV](../00_CONCEPTS/epv.md) |
| VAEP | action-level оценка на event-данных; комплементарна, не эквивалентна |
| [OBSO](../00_CONCEPTS/obso.md) | off-ball оценка шанса (см. [мат09 → OBSO](09_obso_off_ball_scoring_opportunity.md#1-что-это)) |

## 5. Источники (внешние, проверяемые)

- Fernández J., Bornn L., Cervone D. *A Framework for the Fine-Grained
  Evaluation of the Instantaneous Expected Value of Soccer Possessions* —
  https://arxiv.org/abs/2011.09426 **[Источник]**
- Friends of Tracking, LaurieOnTracking `Metrica_EPV.py` ([EPV](../00_CONCEPTS/epv.md)-поверхность,
  `load_EPV_grid`, EEPV_added) —
  https://github.com/Friends-of-Tracking-Data-FoTD/LaurieOnTracking **[Источник]**
- Сводный обзор термина (компоненты, ограничения) —
  https://opentactic.ai/wiki/epv---expected-possession-value **[Источник]**

> **[А]** Числа в разделах1–4 — определения и формулы из источников;
> собственных числовых оценок [EPV](../00_CONCEPTS/epv.md) в базе нет (не выдумывать).

---
## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [мат03 Pitch Control](03_euclidean_geometry.md#2-метрики-и-формулы) — слой контроля поля; [мат02 xT/графы](02_graph_theory.md#2-метрики-и-формулы) — ценность позиции; [мат07 Пайплайн](07_pipeline_and_priorities.md#4-приоритеты-по-затратности-данных-практический-итог) — уровни данных L1–L3.
- **Исходящие связи (где этот модуль используется):** [Глоссарий → EPV](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-e-математика-и-метрики) — термин в каноне; [мат09 OBSO](09_obso_off_ball_scoring_opportunity.md#1-что-это) — off-ball продолжение темы; [Путеводитель](../00_ARCHITECT_GUIDE.md#6-полный-реестр-файлов-базы-авто-генерация-обновлять-при-добавлении-файлов-чек-лист-конституции-6) — реестр; [S2_xg_function](../specs/simulation/S2_xg_function.md#1-источники-и-рамки) — этот модуль используется в «S2_xg_function»; [ui_map](../specs/ui/ui_map.md#1-дерево-навигации) — этот модуль используется в «ui_map».
