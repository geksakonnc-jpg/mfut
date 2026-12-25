---
doc_id: "layers.football_math_analysis.09_obso"
domain: "math_metrics"
target_product: "both"
summary: "OBSO (Off-Ball Scoring Opportunity): шанс гола без мяча по Spearman-2018 — формула (score × PPCF × transition), ограничения, связь с EPV/xG+ и статус данных."
concepts: ["epv", "obso", "pitch_control", "xg"]
depends_on: ["export/layers/football_math_analysis/03_euclidean_geometry.md", "export/layers/football_math_analysis/08_epv.md", "export/layers/football_math_analysis/07_pipeline_and_priorities.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** [OBSO](../00_CONCEPTS/obso.md) — вероятность гола при следующем событии для НАБОРЫ офф-балл позиций: сумма по полю «шанс забить × контроль зоны × куда придёт мяч». Модель Spearman-2018, трекинг-данные; считается «на каждый кадр для каждого атакующего игрока».

# 09 — OBSO (Off-Ball Scoring Opportunity): шанс гола без мяча

## 1. Что это

**[OBSO](../00_CONCEPTS/obso.md) (Off-Ball Scoring Opportunity)** — офф-балл шанс гола: вероятность,
что команда забьёт при **следующем** on-ball событии, с учётом позиций
**всех** атакующих игроков, а не только с мячом. Модель предложена
**William Spearman (2018)** в работе *«Beyond [Expected Goals](../00_CONCEPTS/xg.md)»*
(диссертация/статья, лондонский проект по трекинг-данным).

Интуиция: игрок без мяча «производит» шанс, если он (а) в зоне, из которой
можно забить, (б) может контролировать доставку, (в) туда реально придёт мяч.

## 2. Формула

Для кадра игры $D$ (позиции и скорости игроков) — сумма по всем точкам
поля $r$ (по Spearman; изложение в обзорах MLSA-25 и архивных статьях):

$$P_{[OBSO](../00_CONCEPTS/obso.md)}(G \mid D) = \sum_{r \in \mathbb{R}^2} P(S_r \mid C_r, T_r, D)\; P(C_r \mid T_r, D)\; P(T_r \mid D)$$

Три множителя:

1. **Score model** $P(S_r)$ — вероятность гола, если следующее событие
   произойдёт в точке $r$ (по сути [xG](../00_CONCEPTS/xg.md)-поверхность);
2. **PPCF** (Potential [Pitch Control](../00_CONCEPTS/pitch_control.md) Field) $P(C_r)$ — вероятность, что
   команда **контролирует** мяч в точке $r$ (достигает и обрабатывает);
3. **Transition model** $P(T_r)$ — куда **реально** придёт мяч при текущем
   расстановке (по распределениям реальных передач).

Все три считаются на каждом кадре трекинга → для каждого атакующего игрока
получается временной ряд [OBSO](../00_CONCEPTS/obso.md) (оценка позиционного вклада без касания мяча).

## 3. Ограничения (честно, из литературы)

- **Точечно-голевая природа:** зоны далеко от ворот оцениваются низко,
  хотя там происходят переходы — модель «заточена» под шанс, а не под
  ценность зоны (критика и развитие: OBPV, CRSV — см. источники).
- Требует **трекинг-данные** (как [EPV](../00_CONCEPTS/epv.md)): по одним event-данным не считается.
- Зависит от модулей score/PPCF/transition — каждая ошибка домножается.
- Развития: **[xG](../00_CONCEPTS/xg.md)+** (Pipping-Gamón и др.,2026) — шансы, которые не были
  нанесены; адаптации для навесов (Lund-тезис,2025): Decision Quality,
  Player [OBSO](../00_CONCEPTS/obso.md), Receiver Overperformance.

## 4. Связи с метриками базы

| Метрика | Отношение к [OBSO](../00_CONCEPTS/obso.md) |
|---|---|
| [xG](../00_CONCEPTS/xg.md) | первый множитель (score model) — «[xG](../00_CONCEPTS/xg.md) для точки» |
| [Pitch Control](../00_CONCEPTS/pitch_control.md) / PPCF | второй множитель — контроль зоны |
| [EPV](../00_CONCEPTS/epv.md) | соседняя off-ball парадигма на том же трекинге (см. [мат08 → EPV](08_epv.md#1-что-это)) |
| VAEP | event-level альтернатива без трекинга |

## 5. Источники (внешние, проверяемые)

- Spearman W. (2018), *Beyond [Expected Goals](../00_CONCEPTS/xg.md)* — исходная модель [OBSO](../00_CONCEPTS/obso.md)
  (упоминается и цитируется в обзорах ниже) **[Источник]**
- Обзор формулы и критики (MLSA-25, KU Leuven): P(G|D) = Σ P(S)P(C)P(T) —
  https://dtai.cs.kuleuven.be/events/MLSA25/papers/MLSA25_paper_005.pdf **[Источник]**
- Мульти-спорт платформа (формула [OBSO](../00_CONCEPTS/obso.md), BIMOS, сравнение) —
  https://arxiv.org/html/2603.06585v1 **[Источник]**
- Практический разбор (временные ряды [OBSO](../00_CONCEPTS/obso.md), кейс атаки) —
  https://medium.com/@marin11amf11/the-value-of-positioning-an-innovative-approach-to-measuring-player-impact-in-football-b1de3d88ba1b **[Источник]**

> **[А]** Собственных числовых значений [OBSO](../00_CONCEPTS/obso.md) в базе нет; стенд-числа
> (А vs Б) к этой метрике не применялись — не выдумывать.

---
## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [мат03 Pitch Control](03_euclidean_geometry.md#2-метрики-и-формулы) — PPCF-слой; [мат08 EPV](08_epv.md#1-что-это) — рамка ценности владения; [мат07 Пайплайн](07_pipeline_and_priorities.md#4-приоритеты-по-затратности-данных-практический-итог) — L3-трекинг.
- **Исходящие связи (где этот модуль используется):** [Глоссарий → OBSO](../00_GLOSSARY_AND_CONCEPT_MAP.md#блок-e-математика-и-метрики) — термин в каноне; [мат08 EPV](08_epv.md#4-связи-с-другими-метриками) — взаимная стыковка; [Путеводитель](../00_ARCHITECT_GUIDE.md#6-полный-реестр-файлов-базы-авто-генерация-обновлять-при-добавлении-файлов-чек-лист-конституции-6) — реестр; [2.13_fluid_formations_inmatch_dynamics](../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#1-гибкие-схемы-фазовый-морфинг-fluid-formations) — этот модуль используется в «2.13_fluid_formations_inmatch_dynamics»; [S2_xg_function](../specs/simulation/S2_xg_function.md#1-источники-и-рамки) — этот модуль используется в «S2_xg_function».
