---
doc_id: "layers.football_math_analysis.README"
domain: "math_metrics"
target_product: "both"
summary: "Индекс матбазы: дерево разделов, антигаллюционационные правила, навигация, стенд-соглашения."
concepts: ["epv", "obso", "penalties", "pitch_control", "poisson", "ppda", "pressing", "tick", "xg"]
depends_on: ["export/RULES_AUDIT_PLAN.md", "export/layers/football_math_analysis/00_control_stand.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Вход в формульную базу: правила честности чисел и карта разделов00–09.

# football_math_analysis — база знаний: математика и геометрия футбола

> **Назначение:** информационный слой для агента-планировщика. Строгий
> математический анализ применения математики в футболе.
> **Дата:**22.12.2026. **Статус:** расширение; НЕ в плане до вердикта архитектора.
> **Родитель:** `export/layers/` (см. общий README).

## Антигаллюционационные правила (обязательны при чтении)

1. **Физическое поле — евклидово:** $\mathbb{R}^2$, ровно $105\times68$ м.
   Все «неевклидовые» структуры — **только пространства представления
   данных** (поверхность мяча $S^2$, эмбеддинги графов $\mathbb{H}^2$,
   многообразие состояний $\mathcal{M}$, метрика давления) — это проговаривается
   **прямо в каждом файле**.
2. **Числовой стенд — условный** (задан задачей): Команда А (высокое
   владение/[прессинг](../00_CONCEPTS/pressing.md)) vs Команда Б (низкий блок/контратаки), **5 матчей**.
   Все расчёты во всех файлах опираются **только на цифры стенда**
   (файл `00_control_stand.md`). Не путать с реальной статистикой клубов.
3. **Метафоры без математической основы запрещены:** каждая аналогия
   (в т.ч. «ГТР = поле давления») помечена как **аналогия** и снабжена
   строгой формулой того, что именно переносится.
4. **Реальные эмпирические факты** (например, минимакс-[пенальти](../00_CONCEPTS/penalties.md)
   Palacios-Huerta) — со ссылкой на источник; всё остальное — вывод из формул.

## Дерево файлов

```
football_math_analysis/
├── README.md                          ← этот индекс (карта базы)
├── 00_control_stand.md                ← ЕДИНЫЙ ЧИСЛОВОЙ СТЕНД: А vs Б,5 матчей
├── 01_probability_and_statistics.md   ← раздел1: Пуассон, серийность, xG/xA/PPDA, Байес
├── 02_graph_theory.md                 ← раздел2: сеть пасов, центральности, PageRank
├── 03_euclidean_geometry.md           ← раздел3: треугольники, Вороной/Pitch Control,
│                                        оболочка, Делоне, кинематика, гомография
├── 04_non_euclidean/                  ← раздел4: НЕЕВКЛИДОВЫЕ ПРОСТРАНСТВА ПРЕДСТАВЛЕНИЯ
│   ├── 04a_spherical_ball_geometry.md   ← мяч S²: Магнус, Эйлер, кривизна Земли
│   ├── 04b_hyperbolic_tactics.md        ← H²: вложение иерархии и сети пасов
│   └── 04c_riemannian_state_space.md    ← M: многообразие состояний, Риччи, давление
├── 05_mathematical_analysis.md        ← раздел5: xG-поверхность, ∇, Лагранж, ряды
├── 06_game_theory.md                  ← раздел6: пенальти, равновесие Нэша, аутдрафтинг
├── 07_pipeline_and_priorities.md      ← раздел7: сводный пайплайн, приоритеты данных
├── 08_epv.md                          ← раздел8: EPV — ожидаемая ценность владения
└── 09_obso_off_ball_scoring_opportunity.md ← раздел9: OBSO — шанс гола без мяча
```

## Навигация (что где лежит)

| Файл | Раздел | Содержание (одной строкой) |
|---|---|---|
| `00_control_stand.md` | стенд | Полная таблица5 матчей (счёты, [xG](../00_CONCEPTS/xg.md), владение, [PPDA](../00_CONCEPTS/ppda.md)), агрегаты, соглашения о координатах/зонах |
| `01_probability_and_statistics.md` | **1** | [Пуассон](../00_CONCEPTS/poisson.md)-матрица счётов по [xG](../00_CONCEPTS/xg.md); биномиал и кластер Неймана–Скотта; строгие [xG](../00_CONCEPTS/xg.md)/xA/[PPDA](../00_CONCEPTS/ppda.md); байесово обновление Gamma-[Poisson](../00_CONCEPTS/poisson.md) |
| `02_graph_theory.md` | **2** | Граф пасов (веса, xT); degree/betweenness/closeness/eigenvector; кластеризация; PageRank с расчётом |
| `03_euclidean_geometry.md` | **3** | Треугольники/ромбы/линия обороны; Вороной + [Pitch Control](../00_CONCEPTS/pitch_control.md); выпуклая оболочка; Делоне; кривизна дуги; гомография $H$ |
| `04a_spherical_ball_geometry.md` | **4.1** | $S^2$ мяча: сферический избыток, $\vec a_M$ Магнуса + отклонение углового, Эйлер $V-E+F=2$ (почему12 пятиугольников), $\Delta h\approx L^2/2R_\oplus$ |
| `04b_hyperbolic_tactics.md` | **4.2** | Диск Пуанкаре $K=-1$: формула $d(u,v)=\operatorname{arcosh}(1+2\|u-v\|^2/\dots)$; иерархия А vs Б на числах; гиперболические Вороной |
| `04c_riemannian_state_space.md` | **4.3** | $\mathcal{M}\subset\mathbb{R}^{44}$; кривые-перестроения; конформная метрика давления $g_{ij}=e^{2\phi}\delta_{ij}$; дискретная Олливье–Риччи; аналогия ГТР (помечена) |
| `05_mathematical_analysis.md` | **5** | $[xG](../00_CONCEPTS/xg.md)(x,y,\theta,p)$, $\nabla [xG](../00_CONCEPTS/xg.md)$ по зонам; условная оптимизация [прессинг](../00_CONCEPTS/pressing.md)а (Лагранж, энергобюджет); SMA/EMA и регрессия к среднему |
| `06_game_theory.md` | **6** | Матрица [пенальти](../00_CONCEPTS/penalties.md), смешанное равновесие $(q^*,r^*)$ с расчётом, устойчивость/аутдрафтинг |
| `07_pipeline_and_priorities.md` | **7** | Единый пайплайн: где евклидова геометрия достаточна, где $\mathbb{H}^2$ даёт преимущество (на числах); приоритеты: event-данные → CV → оптический трекинг |
| `08_epv.md` | **8** | [EPV](../00_CONCEPTS/epv.md) — ожидаемая ценность владения: формула, компоненты, требования трекинга (Fernández-Bornn-Cervone) |
| `09_obso_off_ball_scoring_opportunity.md` | **9** | [OBSO](../00_CONCEPTS/obso.md) — шанс гола без мяча (Spearman): score × PPCF × transition, ограничения |

## Сквозные соглация стенда (кратко)

- **Координаты поля:** евклидова $\mathbb{R}^2$; атака А — **вправо**;
  ворота А-соперника в $x=105$, центр ворот $(105,34)$; поле $[0,105]\times[0,68]$.
- **Команда А:** владение $60{,}4\%$, [PPDA](../00_CONCEPTS/ppda.md) $8{,}2$, [xG](../00_CONCEPTS/xg.md) $9{,}2$, голы $8$, очки $8$.
- **Команда Б:** владение $39{,}6\%$, [PPDA](../00_CONCEPTS/ppda.md) $16{,}3$, [xG](../00_CONCEPTS/xg.md) $5{,}8$, голы $6$, очки $11$.
- **Смысл стенда:** А доминирует по контролю и [xG](../00_CONCEPTS/xg.md), Б — по результату:
  **контроль ≠ очки** (центральная иллюстрация всей базы).

---

## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [Правила-канон](../../RULES_AUDIT_PLAN.md#источники-полные-своды-правил) — о чём считаем; [Стенд-контроль](00_control_stand.md#1-таблица-матчей) — контрольные числа.
- **Исходящие связи (где это используется):** [Симуляция-ядро](../game_mechanics/2.1_match_simulation.md#1-суть-механики) — формулы → [тик](../00_CONCEPTS/tick.md)-модель; [ИИ-соперники](../game_mechanics/2.4_tactics_schemes_staff.md#22-персонал-клуба-и-ии-соперников) — метрики → решения ИИ; [2.10_audio_commentary_atmosphere](../game_mechanics/2.10_audio_commentary_atmosphere.md#1-суть) — этот модуль используется в «2.10_audio_commentary_atmosphere»; [2.2_formats_integrator](../game_mechanics/2.2_formats_integrator.md#1-суть) — этот модуль используется в «2.2_formats_integrator»; [2.3_players_attributes_roles](../game_mechanics/2.3_players_attributes_roles.md#1-суть) — этот модуль используется в «2.3_players_attributes_roles»; [2.5_club_management_economy_atmosphere](../game_mechanics/2.5_club_management_economy_atmosphere.md#1-суть) — этот модуль используется в «2.5_club_management_economy_atmosphere»; [2.6_world_structure_leagues](../game_mechanics/2.6_world_structure_leagues.md#1-суть) — этот модуль используется в «2.6_world_structure_leagues»; [2.7_game_modes](../game_mechanics/2.7_game_modes.md#1-суть) — этот модуль используется в «2.7_game_modes»; [2.8_ux_ui_controls](../game_mechanics/2.8_ux_ui_controls.md#1-суть-и-проблема) — этот модуль используется в «2.8_ux_ui_controls»; [2.9_worldgen_schedules_bg_sim](../game_mechanics/2.9_worldgen_schedules_bg_sim.md#1-суть-три-инженерные-задачи) — этот модуль используется в «2.9_worldgen_schedules_bg_sim»; [D3_match_history_calibration](../engine_data/D3_match_history_calibration.md#1-итоговая-таблица-эредивизи202526-реальные-данные) — этот модуль используется в «D3_match_history_calibration».
