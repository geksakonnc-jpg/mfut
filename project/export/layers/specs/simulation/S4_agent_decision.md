---
doc_id: "layers.specs.simulation.S4_agent_decision"
domain: "physics_engine"
target_product: "both"
summary: "L3-спецификация решений агентов: utility-модель действий (плюм/удар/дриблинг/прессинг) с шумом от давления, tie-break по seed, макро-решения менеджера/ИИ-соперника по профилям M4, A/B-верификация против частот StatBomb и K1–K7. Веса [ДОПУЩЕНИЕ] D-09."
concepts: ["club_archetypes", "determinism", "fatigue", "k1k7", "pressing", "pressure", "retention", "transfer", "utility", "xg"]
depends_on: ["export/layers/game_mechanics/2.13_fluid_formations_inmatch_dynamics.md", "export/layers/game_mechanics/2.3_players_attributes_roles.md", "export/layers/game_analytics/M4_player_behavior_patterns.md", "export/layers/specs/simulation/S2_xg_function.md", "export/layers/00_CONCEPTS/utility.md", "export/layers/specs/simulation/S3_phase_transitions.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Как агент выбирает действие: $a^*=\arg\max_a\,[U(a\mid s)+\varepsilon]$, $\varepsilon\sim\mathcal N(0,\sigma^2)$ с $\sigma$ от давления/самообладания; таблица [утилит](../../00_CONCEPTS/utility.md) действий (черновики через [xG](../../00_CONCEPTS/xg.md)/риски); макро-решения менеджера — по кластерам мотиваций [M4](../../game_analytics/M4_player_behavior_patterns.md#3-современные-модели-что-использовать); [детерминизм](../../00_CONCEPTS/determinism.md) — tie-break по [seed](../../00_CONCEPTS/determinism.md). Веса `[ДОПУЩЕНИЕ]` **D-09**: подгонка на частотах реальных действий + A/B n≥100.

# S4 — Решения агентов: спецификация

## 1. Источники и рамки

- Принятие решений «Атрибуты + Амплуа + Метрики» — [2.13 §2](../../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#2-решения-через-связку-атрибуты-амплуа-метрики); роли/веса — [2.3 §2.1–2.2](../../game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог); мотивации игроков — [M4](../../game_analytics/M4_player_behavior_patterns.md#3-современные-модели-что-использовать); частоты действий для сверки — [StatsBomb open data](https://github.com/statsbomb/open-data).

## 2. Общая формула

$$a^*=\arg\max_{a\in A(s)}\Big[\,U(a\mid s)+\varepsilon\,\Big],\qquad \varepsilon\sim\mathcal N(0,\sigma^2(s))$$

- $A(s)$ — допустимые действия из состояния $s$ ([S3](S3_phase_transitions.md#2-состояния-state-space)); пустое $A$ → безопасный дефолт (пас назад).
- $\sigma(s)=\sigma_0\cdot(1+\text{[pressure](../../00_CONCEPTS/pressure.md)})\cdot(1-\text{composure}/100)$ `[ДОПУЩЕНИЕ]`: чем выше давление и ниже самообладание (ментальный атрибут, [2.3 §2.1](../../game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог)), тем хаотичнее выбор.
- **[Детерминизм](../../00_CONCEPTS/determinism.md):** шум тянет из `rng` матча ([S1 §7](S1_match_loop.md#7-детерминизм-и-сейвы)); при равных $U$ — tie-break по `player_id` (стабильная сортировка).

## 3. Действия и утилиты

| Действие | $U(a\mid s)$ — черновик | Смысл |
|---|---|---|
| Удар | $[xG](../../00_CONCEPTS/xg.md)(s)$ ([S2](S2_xg_function.md)) $+\beta_1\cdot urgency(минута,счёт)-\beta_2\cdot risk$ | бить, когда выгодно и нужно |
| Пас в финальную треть | $\Delta F(s)\cdot\beta_3 + vision/100\cdot\beta_4 - turnover\_risk$ | продвижение |
| Дриблинг | $\beta_5\cdot(1-opponent\_density) + dribble/100\cdot\beta_6 - \beta_7\cdot turnover\_risk$ | разрыв линии |
| [Прессинг](../../00_CONCEPTS/pressing.md)/отбор | $\beta_8\cdot P(X\mid s)$ + press\_aggr | отбор → переход |
| Кросс/навес | $\beta_9\cdot xG_{header\_zone} - \beta_{10}$ | подача в штрафную |
| [Удержани](../../00_CONCEPTS/retention.md)е (спокойный пас) | $-\beta_{11}\cdot urgency$ | выжидание |

Все $\beta$ — **D-09 `[ДОПУЩЕНИЕ]`**; приоритеты по умолчанию: $[xG](../../00_CONCEPTS/xg.md)$-фактор важнее риска при разнице в голах ≥2 (согласуется с модификаторами скорости [S3 §4](S3_phase_transitions.md#4-модификаторы-p-многофакторные-все-допущение)).

## 4. Макро-решения (менеджер и ИИ-соперники)

- **Уровень менеджера** (замены, тактика на матч, [трансфер](../../00_CONCEPTS/transfer.md)ы): [utility](../../00_CONCEPTS/utility.md) от целей — выиграть/развивать/деньги; профиль «риска» менеджера кодируется кластерами мотиваций [M4 §3](../../game_analytics/M4_player_behavior_patterns.md#3-современные-модели-что-использовать) (Tall-профиль → долгий прогресс, Bright → атака).
- **ИИ-соперники-менеджеры** ([архетип](../../00_CONCEPTS/club_archetypes.md)ы, GAP-6) — следующий слой поверх этой спецификации: та же [utility](../../00_CONCEPTS/utility.md), другие веса целей; не разрабатывать здесь (SSOT — будущий `specs/ai/opponent_managers.md`).
- Не доверять клиенту: все макро-решения — сервер ([4.14 §7](../../gamedev_industry_and_competitors/4.14_roblox_architecture.md#7-связь-с-нашим-движком-менеджера)).

## 5. Верификация

1. **Тест фактологический (частоты):** на StatBomb ≥100 матчей посчитать доли действий (удар/пас/дриблинг/…) по состояниям → сверить с моделью при $\varepsilon=0$-матожидании: отклонение >10 п.п. в частотах → `[ОПРОВЕРЖЕНО]` и правка $\beta$ в [журнале §5](../../00_ASSUMPTIONS_REGISTER.md#5-журнал-статусов-история-раньше-теперь).
2. **A/B прогон:** n≥100 матчей на конфигурацию ([2.7 §6.5](../../game_mechanics/2.7_game_modes.md#65-чек-лист-баланса-qa-стенд)): сверка [K1–K7](../../00_CONCEPTS/k1k7.md) + отсутствие дегенераций («10 ударов с одного места», «постоянные рывки вдоль бровки»).
3. **Повторяемость:** два прогона с одинаковым [seed](../../00_CONCEPTS/determinism.md) → идентичная лента решений (автотест).

## 6. Граничные случаи

- Нет допустимых действий → [удержани](../../00_CONCEPTS/retention.md)е/сейв вратаря.
- Равные [утилит](../../00_CONCEPTS/utility.md)ы → детерминированный tie-break (§2).
- Исключённый (красная) агент → выпадает из $A$ всех остальных (нет пасов ему).
- [Усталост](../../00_CONCEPTS/fatigue.md)ь > порога `[ДОПУЩЕНИЕ]` → $\sigma$ ↑ и $\beta$ риска ↑ (ссылка на [2.3 §2.3](../../game_mechanics/2.3_players_attributes_roles.md#23-физиология-усталость-травмы)).

## 7. История изменений

- **2026-12-19** — создан S4 (GAP-2): [utility](../../00_CONCEPTS/utility.md)-формула с шумом от давления, таблица7 действий, макро-уровень по M4-кластерам, протокол верификации (частоты StatBomb + A/B + [seed](../../00_CONCEPTS/determinism.md)); веса заведены как **D-09**.

---
## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [2.13 Решения](../../game_mechanics/2.13_fluid_formations_inmatch_dynamics.md#2-решения-через-связку-атрибуты-амплуа-метрики) — связка; [2.3 Ментальные](../../game_mechanics/2.3_players_attributes_roles.md#21-система-характеристик-полный-каталог) — composure; [M4 Мотивации](../../game_analytics/M4_player_behavior_patterns.md#3-современные-модели-что-использовать) — макро-профили; [S2 xG](S2_xg_function.md) — ядро [утилит](../../00_CONCEPTS/utility.md)ы удара; [S3 Состояния](S3_phase_transitions.md#2-состояния-state-space) — $A(s)$.
- **Исходящие связи (где этот модуль используется):** [S1 Цикл](S1_match_loop.md#4-псевдокод-главного-цикла-сервер) — `choose_actor`; [Реестр D-09](../../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо) — статус весов; [GAP-6 аудит](../../../ENGINE_READINESS_GAPS.md#p1-нужны-для-полноценного-менеджера) — [архетип](../../00_CONCEPTS/club_archetypes.md)ы ИИ-соперников (будущее); [00_ASSUMPTIONS_REGISTER](../../00_ASSUMPTIONS_REGISTER.md#1-зачем-этот-документ) — этот модуль используется в «00_ASSUMPTIONS_REGISTER»; [opponent_managers](../ai/opponent_managers.md#1-профиль-ии-менеджера) — этот модуль используется в «opponent_managers»; [engine_architecture](../architecture/engine_architecture.md#1-архитектурное-решение-и-почему-не-ecs) — этот модуль используется в «engine_architecture»; [player_development](../career/player_development.md#1-модель-атрибута-канон) — этот модуль используется в «player_development»; [transfer_market](../career/transfer_market.md#1-формула-цены-канон) — этот модуль используется в «transfer_market»; [wage_model](../career/wage_model.md#1-формула-зарплаты) — этот модуль используется в «wage_model»; [balance_protocol](../qa/balance_protocol.md#1-цикл-шаг-за-шагом) — этот модуль используется в «balance_protocol»; [qa_strategy](../qa/qa_strategy.md#1-пирамида-и-что-она-ловит) — этот модуль используется в «qa_strategy».
