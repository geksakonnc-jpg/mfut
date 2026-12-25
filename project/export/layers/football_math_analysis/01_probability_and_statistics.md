---
doc_id: "layers.football_math_analysis.01_probability_and_statistics"
domain: "math_metrics"
target_product: "both"
summary: "Вероятности/статистика: Пуассон, Байес, xG, PPDA, EMA — аппарат, формулы, стенд, применение."
concepts: ["club_archetypes", "penalties", "poisson", "ppda", "pressing", "pressure", "scouting", "tick", "transfer", "var", "xg"]
depends_on: ["export/RULES_AUDIT_PLAN.md", "export/layers/football_math_analysis/00_control_stand.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Ядро вероятностной симуляции: как считать вероятности голов, [прессинг](../00_CONCEPTS/pressing.md)а и оценки сил.

# Раздел1 — Теория вероятностей и статистика

> Единая4-частная структура. Цифры — только из `00_control_stand.md`.
> **[СТЕНД]** — условные; **[ФАКТ]** — с источником.

## (1) Математический аппарат и обоснование

Футбол — **процесс редких событий** (голы — порядка1–3 за матч) при
большом числе «попыток» (удары, передачи). Это классическая область
**дискретных распределений**:

- **[Пуассон](../00_CONCEPTS/poisson.md)** — канон для счётчиков без памяти с малой интенсивностью
  ($\lambda t\ll1$ на коротких отрезках): голы на отрезке матча —
  независимые во времени прибывания (грубое, но рабочее допущение;
  его нарушение (сериальность) лечится §2 этого же файла).
- **Биномиал** — число «успехов» из фиксированного числа независимых
  испытаний: удары → голы при фиксированной конверсии.
- **Кластерный процесс Неймана–Скотта (NPP)** — родительские события
  порождают всплески потомков: **вход в последнюю треть → серия ударов**;
  именно он объясняет **сверхдисперсию** (variance) относительно [Пуассон](../00_CONCEPTS/poisson.md)а.
- **Байесовский подход** — сила команды неизвестна и эволюционирует:
  сопряжённая пара **Gamma–[Пуассон](../00_CONCEPTS/poisson.md)** даёт замкнутое обновление апостериори
  после каждого матча; априор — «знание лиги до сезона».

Почему это подходит: голы **редки** ([Poisson](../00_CONCEPTS/poisson.md)), удары **конечны**
(binomial), атаки **кластерны** (NPP), оценки **неопределены**
(Bayes).

## (2) Метрики и формулы

**[Пуассон](../00_CONCEPTS/poisson.md):**
$$P(X=k)=\frac{\lambda^k e^{-\lambda}}{k!},\qquad k=0,1,2,\dots$$
$\lambda$ — ожидаемое число голов (для стенда $\lambda_A=xG_A$ матча).

**Матрица счёта** (независимые [Пуассон](../00_CONCEPTS/poisson.md)ы соперников):
$$P(i:j)=P_A(i)\,P_B(j)=\frac{\lambda_A^i e^{-\lambda_A}}{i!}\cdot\frac{\lambda_B^j e^{-\lambda_B}}{j!}$$
**Исходы:** $P(\text{В})=\sum_{i>j}P(i:j)$, $P(\text{Н})=\sum_k P(k:k)$, $P(\text{П})=\sum_{i<j}P(i:j)$.

**Биномиал:** $P(Y=k)=\binom{n}{k}p^k(1-p)^{n-k}$, $E[Y]=np$, $\text{[Var](../00_CONCEPTS/var.md)}=np(1-p)$.

**Нейман–Скотт:** родители $\text{[Poisson](../00_CONCEPTS/poisson.md)}(\mu_p)$, потомки каждого
родителя $\text{[Poisson](../00_CONCEPTS/poisson.md)}(m)$:
$$E[N]=\mu_p m,\qquad \text{[Var](../00_CONCEPTS/var.md)}(N)=\mu_p\, m(1+m)$$
(дисперсия compound-[Poisson](../00_CONCEPTS/poisson.md): $\lambda E[Y^2]=\mu_p(m+m^2)$).

**[xG](../00_CONCEPTS/xg.md)** (модель-определение, логит):
$$[xG](../00_CONCEPTS/xg.md)=\sigma\!\big(\beta_0+\beta_1\,d+\beta_2\,\theta+\beta_3\,p+\beta_4\,\text{part}\big)$$
$d$ — дистанция до центра ворот, $\theta$ — угол удара, $p$ — давление
(число соперников в радиусе), part — «часть тела/тип удара»;
$\sigma(z)=(1+e^{-z})^{-1}$.

**xA** — это же $[xG](../00_CONCEPTS/xg.md)$, перенесённый на **созданную** передачу:
$xA=\sigma(\dots)$ по параметрам паса в зону-приёмника (угол/дистанция/давление).

**[PPDA](../00_CONCEPTS/ppda.md) (конвенция стенда):**
$$\text{[PPDA](../00_CONCEPTS/ppda.md)}=\frac{P_{\text{opp}}(Z)}{DA(Z)},\qquad Z=\text{оборонительная+средняя треть соперника}$$
$P_{\text{opp}}(Z)$ — передачи соперника в его $2/3$; $DA(Z)$ — защитные
действия команды там же (отборы, перехваты, фолы). **Меньше [PPDA](../00_CONCEPTS/ppda.md) = выше
[прессинг](../00_CONCEPTS/pressing.md).**

**Байес (Gamma-сопряжение):** приор $\lambda\sim\text{Gamma}(\alpha_0,\beta_0)$;
после $n$ матчей с $\sum g_i$ голов:
$$\lambda\mid \text{данные}\sim\text{Gamma}\Big(\alpha_0+\textstyle\sum g_i,\;\beta_0+n\Big),\qquad E[\lambda\mid\text{д}]=\frac{\alpha_0+\sum g_i}{\beta_0+n}$$

## (3) Числовой пример (стенд)

**Матч1 (А vs «Альфа»):** $\lambda_A=2{,}10$, $\lambda_B=0{,}90$.
- $P_A(0)=e^{-2{,}1}=0{,}1225$; $P_A(1)=0{,}2572$; $P_A(2)=0{,}2701$; $P_A(3)=0{,}1890$.
- $P_B(0)=e^{-0{,}9}=0{,}4066$; $P_B(1)=0{,}3659$; $P_B(2)=0{,}1647$; $P_B(3)=0{,}0494$.
- **Ключевые счёты:** $P(0{:}0)=0{,}1225\cdot0{,}4066=\mathbf{4{,}98\%}$;
  $P(1{:}1)=0{,}2572\cdot0{,}3659=\mathbf{9{,}41\%}$;
  $P(2{:}1)=0{,}2701\cdot0{,}3659=\mathbf{9{,}88\%}$.
- **Исходы (полная суммация):** $P(\text{В А})=\mathbf{65{,}1\%}$,
  $P(\text{Н})=\mathbf{19{,}8\%}$, $P(\text{В Б})=\mathbf{15{,}2\%}$
  (при том что фактически было $2{:}1$ — $P=9{,}9\%$: **типичный исход**).

**Биномиал (А,5 матчей):** $n=25$ удара в створ, $p=0{,}32$
(=$8/25$, стенда): $E[Y]=8{,}0$ = фактические голы ✓;
$P(Y=8)=\binom{25}{8}0{,}32^80{,}68^{17}\approx\mathbf{16{,}9\%}$ —
ожидаемое число голов **вполне вероятно**: реализация А **не аномальна**.

**Нейман–Скотт (А):** $\mu_p=7{,}2$, $m=1{,}9$:
$E[N]=7{,}2\cdot1{,}9=13{,}68\approx13{,}6$ удара/матч ✓ (стенд);
$\text{[Var](../00_CONCEPTS/var.md)}(N)=7{,}2\cdot1{,}9\cdot2{,}9=\mathbf{39{,}7}$ ($\sigma=6{,}3$),
тогда как чистый [Пуассон](../00_CONCEPTS/poisson.md) дал бы $\text{[Var](../00_CONCEPTS/var.md)}=13{,}7$ ($\sigma=3{,}7$).
**Всплески увеличивают дисперсию в2,9 раза** → агрегированный [Пуассон](../00_CONCEPTS/poisson.md)
**недооценивает «рваность»** матчей.

**Байес (приор лиги → А):** приор $\text{Gamma}(5{,}4;\,4{,}0)$, $E[\lambda_0]=1{,}35$.
- После матча1 (2 гола): $\text{Gamma}(7{,}4;\,5{,}0)$, $E=1{,}48$.
- После5 матчей (8 голов): $\text{Gamma}(13{,}4;\,9{,}0)$, $E[\lambda_A]=\mathbf{1{,}49}$.
- Б (6 голов): $\text{Gamma}(11{,}4;\,9{,}0)$, $E[\lambda_B]=\mathbf{1{,}27}$.
**Истинная сила А выше Б** — при том что очки обратны: **Байес отделяет
«силу» от «удачи»**.

## (4) Практическое применение

- **Прогноз матчей:** матрица [Пуассон](../00_CONCEPTS/poisson.md)а по [xG](../00_CONCEPTS/xg.md)-λ → вероятности1X2,
  тотал, корнеры; **кластерная модель** корректирует «рваные» матчи
  (дисперсию) — важно для ставок и симуляции (ядро `core/sim`).
- **[xG](../00_CONCEPTS/xg.md)/xA/[PPDA](../00_CONCEPTS/ppda.md) в [скаутинг](../00_CONCEPTS/scouting.md)е:** [xG](../00_CONCEPTS/xg.md)-недореализация (А:8 при9,2) —
  **кандидат на регрессию вверх**; $[PPDA](../00_CONCEPTS/ppda.md)\approx8{,}2$ — **идентификатор [прессинг](../00_CONCEPTS/pressing.md)-[архетип](../00_CONCEPTS/club_archetypes.md)а**
  (фильтр профиля игрока под методологию — слой01).
- **Байес в управлении:** апостериорное $\lambda$ команды — вход для
  D-решений (силы соперников, цена [трансфер](../00_CONCEPTS/transfer.md)а — слой09: «средняя сила,
  а не последний матч»).
- **Ограничения (честно):** независимость голов нарушается (серийность,
  красные карточки); $p$ конверсии нестабилен; **[xG](../00_CONCEPTS/xg.md) — модельная оценка,
  не факт** (помечать в датасетах).

---
**Источники:** Palacios-Huerta «Beautiful Game Theory» (Princeton,2014)
[ФАКТ:9000+ [пенальти](../00_CONCEPTS/penalties.md), минимакс — см.06]; определения [xG](../00_CONCEPTS/xg.md)/[PPDA](../00_CONCEPTS/ppda.md) —
общепринятые конвенции аналитики; цифры — `00_control_stand.md`.

---

## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [Правила-канон](../../RULES_AUDIT_PLAN.md#источники-полные-своды-правил) — о чём считаем; [Стенд-контроль](00_control_stand.md#1-таблица-матчей) — контрольные числа.
- **Исходящие связи (где это используется):** [Симуляция-ядро](../game_mechanics/2.1_match_simulation.md#1-суть-механики) — формулы → [тик](../00_CONCEPTS/tick.md)-модель; [ИИ-соперники](../game_mechanics/2.4_tactics_schemes_staff.md#22-персонал-клуба-и-ии-соперников) — метрики → решения ИИ; [2.8_ux_ui_controls](../game_mechanics/2.8_ux_ui_controls.md#1-суть-и-проблема) — этот модуль используется в «2.8_ux_ui_controls»; [2.9_worldgen_schedules_bg_sim](../game_mechanics/2.9_worldgen_schedules_bg_sim.md#1-суть-три-инженерные-задачи) — этот модуль используется в «2.9_worldgen_schedules_bg_sim»; [2.11_match_simulation_modes](../game_mechanics/2.11_match_simulation_modes.md#1-суть-двух-режимов) — этот модуль используется в «2.11_match_simulation_modes»; [2.12_match_time_compression](../game_mechanics/2.12_match_time_compression.md#1-реальные-цифры-длительности) — этот модуль используется в «2.12_match_time_compression»; [2.14_chemistry_partnerships_soft_integration](../game_mechanics/2.14_chemistry_partnerships_soft_integration.md#1-что-такое-сыгранность) — этот модуль используется в «2.14_chemistry_partnerships_soft_integration»; [D0_engine_data_schema](../engine_data/D0_engine_data_schema.md#1-назначение-слоя) — этот модуль используется в «D0_engine_data_schema»; [D3_match_history_calibration](../engine_data/D3_match_history_calibration.md#1-итоговая-таблица-эредивизи202526-реальные-данные) — этот модуль используется в «D3_match_history_calibration»; [S2_xg_function](../specs/simulation/S2_xg_function.md#1-источники-и-рамки) — этот модуль используется в «S2_xg_function»; [S3_phase_transitions](../specs/simulation/S3_phase_transitions.md#1-источники) — этот модуль используется в «S3_phase_transitions»; [performance_tiers](../specs/architecture/performance_tiers.md#1-таблица-тиров) — этот модуль используется в «performance_tiers»; [monte_carlo](../00_CONCEPTS/monte_carlo.md#1-канон-и-определение) — этот модуль используется в «monte_carlo»; [pitch_control](../00_CONCEPTS/pitch_control.md#1-канон-и-определение) — этот модуль используется в «pitch_control»; [pressure](../00_CONCEPTS/pressure.md#1-канон-и-определение) — этот модуль используется в «[pressure](../00_CONCEPTS/pressure.md)».
