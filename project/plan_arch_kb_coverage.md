# МАТРИЦА ПОКРЫТИЯ: база знаний ↔ планы (что из БЗ НЕ в игре и НЕ в плане)

Дата: 2026-12-22 · Метод: свип 20 ключевых терминов/механик базы по **всем** планам (docs/plan + root plan_*) + блочный разбор `specs/`, `game_mechanics/`, `engine_data/`, `game_analytics/`, `football_culture/`
Связь: дополнение к `plan_arch_audit_full.md` (там — противоречия; здесь — **пробелы покрытия**), встраивается в `plan_arch_new_plan.md` §10.

## 1. ✅ Покрыто планами (доказательство)

| Блок БЗ | Покрытие | Где в планах |
|---|---|---|
| 2.2 форматы/match (матрица полей) | ✓ | client plan §9.1 = config `match.json` (сверено audit A12) |
| 2.8 управление/раскладки | ✓ | `mvp_controls_plan` (Tier1) |
| 2.15 balance constants | ✓ | `config/*` (числа в конфиге) |
| 2.16 сетевой код/античит | ✓ | `plan_mp_arch` D1–D16 + H-реестр (audit A9) |
| 2.7 режимы/гейтинг | ✓ | `MODES_MONETIZATION` (Tier2) |
| 2.10 комментарий/аудио | ✓ | `CommentaryController`, `MEMES_PLAN` (commentary), `audio_map` |
| 2.17 liveops-циклы | ✓ | MODES фаза R3 (R-реестр) |
| ТВ/кинотеатр/камеры | ✓ | `ROBLOX_VISUAL_CINEMA`, Кинотеатр в app_plan M11 |
| Сохранения/DataStore | ✓ (отложено осознанно) | H14 P1 после §11a (R-22) |
| xG (S2) | ✓ (вне ядра осознанно) | F15: `stats.xg` убран из MatchState — в менеджер-слой |
| Мутанты/мемы/chaos | ✓ | MEMES v3 + новый M12 (Modifier Pipeline) |

## 2. ⚠️ Частично (упомянуто, не разложено в тикеты)

| Что | Статус в планах | Чего не хватает |
|---|---|---|
| **Карьера/Менеджер** | app_plan этап 8 + M11 + меню — одной строкой-контейнером | декомпозиции спек C1 (развитие), C2 (трансферы), C3 (зарплаты) на тикеты |
| **Сыгранность/химия связок** (2.14) | только упоминание в controls | механика `C_связки` в матче и её влияние на ИИ |
| **Имена игроков** (N1) | слабые упоминания (nodes_map, controls) | генератор + словари |
| **Драматургия/tension** (E1) | 0 по термину; частично — Game Feel | `test-drama-kpis`, кривая напряжения как приёмка |

## 3. ❌ Не в планах вовсе (свип = 0–1 попадание)

| Кластер | Что из БЗ | Источники БЗ |
|---|---|---|
| **Менеджерский слой (кластер A)** | трансферный рынок · зарплатная модель · академия/регенсы · ИИ-менеджеры-соперники · экранная карта менеджера · календари/фоновые лиги (quick-sim) · k_time (сжатие времени) · сезонные сюжеты · травмы (механика) · тёмная сторона (договорняки/коррупция) | `specs/career/C1–C3`, `specs/ai/I1`, `specs/ui/U1`, `specs/content/N1–N2`, `game_mechanics/2.6/2.9/2.12`, `engine_data/D4`, `football_culture/dark_side/*` |
| **Полный матч-цикл менеджера (кластер B)** | событийный цикл S1, фазовый автомат S3, решения агентов S4, баланс-цикл Q1 (K1–K7, 10⁴ матчей), QA-пирамида Q2, планка калибровки | `specs/simulation/S1–S4`, `specs/qa/Q1–Q2` (частично отмечено audit A8 — но без фазы в плане) |

## 4. Почему это не попало в план (признание)

1. Фаза D писалась **по траектории кода** (что дальше: Волна 4 → M12 → v2), а не свипом «вся база → план».
2. Аудит ловил **противоречия** (БЗ↔код↔планы), а не **покрытие** — менеджерский слой был отмечен стыковкой (audit B1/A8), но не разложен.
3. Существующие планы выросли из MVP-матча и наследовали этот горизонт: app_plan упоминает «Карьера/Менеджер» строкой-контейнером (этап 8), но спеки C1–C3/I1/U1/N1–N2 никогда не декомпозировались.

## 5. Фазирование добра (решение архитектора)

| Когда | Что | Основание |
|---|---|---|
| **Сейчас (Этап 0)** | эта матрица + строка-заглушка в app_plan этап 8/M11: «компоненты Карьеры декомпозируются тикетами по `plan_arch_kb_coverage.md` при старте этапа» | чтобы база не жила вне плана |
| **Не блокирует** | ничего из кластера A/B не блокирует Волны 4–6 | MVP-траектория не зависит от менеджер-слоя |
| **Волна 7 «Карьера/Менеджер»** (после Волны 6/v2) | кластер B (S1–S4 цикл + k_time + Q1/Q2) и кластер A (C1–C3, I1, U1, N1–N2, 2.9 фоновые лиги, травмы, химия, тёмная сторона, сюжеты) — декомпозиция в отдельный план при старте этапа | полнота FULL_SIM_MANAGER — то, ради чего база и собиралась |

## 6. Итог

- Покрыто: **11 блоков** (весь MVP-контур: физика, правила, управление, режимы, комментар, сеть, мемы, визуал).
- Частично: **4** (карьера-строка, химия, имена, драматургия).
- Не в плане: **2 кластера** → Волна 7 + заглушка сейчас.

## 6а. Вторая волна добра (полный свип180 заголовков базы + проверочные grep, 22.12)

| # | Что из БЗ нет в плане | Доказательство | Куда |
|---|---|---|---|
| 1 | **Данные движка D0–D4**: реальный датасет Эредивизи (клубы, персоналии, история матчей), модели рынка/травм, пайплайн импорта и калибровки | ни один план не содержит пайплайна данных; D3 (K1–K7) — вход только для будущего QA | **кластер C — «Данные»**, тикет при старте менеджера (до Q1) |
| 2 | **VAR** — хаб `var.md` + правила (проекция на продукт); в планах только как мем | grep VAR по планам = MEMES-доки | строка в R1-правила: defer (только 11v11/top) либо тикет — **решение при разборе правил** |
| 3 | **Тифо/хореография трибун** — концепт + культура (ultras/tifo) | grep «тифо» по планам =0 (есть crowd_reactions-жемчужина и трибуны-визуал, но тифо-механики нет) | контент-бэклог VISUAL/культуры |
| 4 | **Неевклидова геометрия тактики** — football_math §4.1–4.3 (сферическая мяча, гиперболическая тактики, риманова состояний) | в планах/коде отсутствует | кластер B (аппарат S3/тактического ИИ) |
| 5 | **Регламенты реальных лиг и финансовые правила** — Премьер-Лига, Ла Лига, конфедерационные турниры, **50+1, FFP** | grep «50+1/FFP» =0 | кластер A (контент карьеры) |
| 6 | **Скаутинг** (D4, концепт) | в кластер A не был выписан явно | дополнить кластер A |

**Проверено и НЕ является пробелом** (ложные кандидаты отсеяны): замены ✓ (TACTICS/MODES/ARCH_RB), погода/ветер/дождь ✓ (weather,13 файлов), зрители/трибуны ✓ (VISUAL), кубки/турниры ✓ (MODES), карточки ✓ (TACTICS/controls), судейский инвентарь → док «Судейство» (запланирован), стадион-«строительство» — и в базе отсутствует.

## 7. Модели в ядре против базы (сверка кода, 22.12)

| Модель БЗ | В ядре (`core/`, `stats/`, `config/`) | Доказательство / пробелы |
|---|---|---|
| **Физическая** | **✓ почти полное** | `stepBall`: Cd-таблица, Cl/Magnus (знак-тест), knuckle, затухание спина (18 канон-механизмов); `surface.ts`: формула §3.3 `e(v)=clamp(e5·e5Mult·(1−e_c·max(0,v−5)), e_min, …)`, Stick/Slip; `collision.ts`: импульсный решатель §3.4 (`M_eff`), капсула 0.32, сферы штанг (`kind: post/sphere`); `Locomotion`: `omega_max(v)`, standstill 540°/с, `decel×brake_mult`, стамина 0..1; **12 поверхностей** = `surfaces.json` (матрица 2.15); 60 Гц + подшаги, golden-тесты. **Пробелы:** конвенция штанг 4 vs 6 сфер (plan_review №16), SLIP-конвенция §3.3 (P0-4), физхвосты H7 (slide_to_roll, величина Магнуса, knuckle-калибр) |
| **Математическая** | **✓ для ядра; ❌ менеджерская — по дизайну (F15)** | В ядре: `mathx` (clamp/lerp/smoothstep/…), PCG32, `StatResolver` запекает **20 статов** + роль + traits, формулы-как-данные в config (`fatigue = clamp(0.75+0.25·st/100,…)`, `t_fly`, `angle_gain`, added_time по событиям). **Не в ядре:** xG-логит S2 (в `meta.json` только параметры `{base 0.05, decay 18, angle 0.5}`, код не считает — F15 ✓), Пуассон/EPV/OBSO/PPDA-агрегаты, utility S4, графы/теория игр (`football_math`, 13 файлов) → менеджер-слой/Волна 7 + K1–K7 (Q1) |
| **Геометрическая** | **✓ базовая полная** | `match.json`: поле 60×40, ворота 5×2 (`half_width` 2.5, `post_r` 0.06, `line_x` 30), штрафная 8.0 (3v3) — сверено с матрицей client §9.1 и БЗ 2.2; `formation_uv` для 3 форматов ✓; анти-туннель — плоскости + сферы. **Нет:** `formations.json`/`roles.json` (H8), динамические формации 2.13 (в TACTICS, не в коде) |
| **Экономическая** | **❌ отсутствует полностью и осознанно** | конфигов `economy/modes/formations/tactics/shop/transfer` нет (H8 не пройден); в ядре ни salary/wage/transfer/currency; `feature_flags`: `enable_monetization/cosmetics = false`; DataStore = P1 после §11a (R-22). KB-модели (`wage_model` — payroll-потолок, `power_economy`, MODES §9 `economy/shop`, дефолты R-21) ждут **R0–R3 / Волны 7**. `meta.json` = только `rules/xg-параметры/history` |
| **Инвентарь: мячи (ось формата × эпоха)** | **⚠️ формата — частично; ❌ эпох — нет** | KB `RULES_AUDIT` 🎒: `BallItem`, ось формата (№5/№4/пляжный/58–60 micro) + **ось эпох** (`ball_era_1…8`, 1960–2026+, кризис/книбл/швы, IP-безопасно), реализация = `config/ball_registry.json` + era-физика в ядре («сейчас `k_aero` константа — кризиса/книбла нет»). **Код:** `ball_presets` = `standard` + `futsal_low_bounce` ✓ (ось формата: 5v5 ✓,3v3/11v11 ✓); **нет**: пляжный лёгкий, micro58–60, `heavy/light` = `None`-заглушки, **`ball_registry.json` и эпохи — отсутствуют** |
| **Инвентарь: прочее** | **⚠️ по своду RULES_AUDIT 🧰** | ворота-габариты ✓ per-format; **`post_r` единый0.06 — нужен per-format** (футзал0.04, пляж0.05–0.10) → R1; **сетка-глубина ✗**; **угловые флажки ✗ (в коде нет вообще)** → R1; boots-grip⚠️ (weather `boots_grip` есть, ось «подошва×покрытие» — решение R1); судейский инвентарь → док «Судейство» |

**Вердикт:** ядро равно базе по **физике и геометрии** (с3 открытыми физхвостами), по **математике ядра** — равно (формулы в config,20 статов), а **менеджерская математика и экономическая модель в ядре отсутствуют по дизайну** — это слои Волны 7/R0, что и зафиксировано в §5–6 этой матрицы.

## 8. Полный послойный реестр использования БЗ (скан127 содержательных слоёв; 2026-12-19, требование §13 плана)

Метод: токены имени файла → grep по коду/конфигу `extract/rr` (✅), планам/аудитам (`plan_*.md`, `docs/plan`, `export/*.md`) (📋), иначе ⏳ с причиной. Хабы `00_CONCEPTS` (52) — справочный слой терминов: применяется как канон терминологии через `00_CONCEPT_INDEX`/глоссарий (учёт — доменной строкой ниже, не поимённо: поимённый grep по общеупотребимым терминам даёт ложные срабатывания). Статусы ⏳ без причины не допускаются (§13.2); причины — из §10/§10.1/§6а/§7 этой матрицы. Скан-файл: `kb_usage_scan.tsv`.


### 00_гейт-доки — ✅6 · 📋0 · ⏳0

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| 00_ARCHITECT_GUIDE.md | ✅ гейт-док | код×1; план×28 · tests/gk.distribution.test.ts;plan_arch_audit_full.md;plan_a | канон/стандарты БЗ (глоссарий, допущения, архит.-гайд) — применяется к документам и коду |
| 00_ASSUMPTIONS_REGISTER.md | ✅ гейт-док | план×6 · plan_arch_audit_kb_map.md;plan_arch_kb_deepread.md | канон/стандарты БЗ (глоссарий, допущения, архит.-гайд) — применяется к документам и коду |
| 00_CONCEPT_INDEX.md | ✅ гейт-док | план×5 · plan_arch_prompt.md;plan_arch_task.md | канон/стандарты БЗ (глоссарий, допущения, архит.-гайд) — применяется к документам и коду |
| 00_GLOSSARY_AND_CONCEPT_MAP.md | ✅ гейт-док | план×5 · plan_arch_audit_full.md;plan_arch_task.md | канон/стандарты БЗ (глоссарий, допущения, архит.-гайд) — применяется к документам и коду |
| 00_KB_STANDARDS_AND_RULES.md | ✅ гейт-док | план×5 · plan_arch_audit_kb_map.md;plan_arch_kb_deepread.md | канон/стандарты БЗ (глоссарий, допущения, архит.-гайд) — применяется к документам и коду |
| README.md | ✅ гейт-док | план×13 · plan_arch_audit_kb_map.md;plan_arch_kb_deepread.md | канон/стандарты БЗ (глоссарий, допущения, архит.-гайд) — применяется к документам и коду |

### game_mechanics — ✅14 · 📋3 · ⏳0

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| game_mechanics/2.10_audio_commentary_atmosphere.md | ✅ код/конфиг | код×12; план×24 · config/roblox_audio_map.json;tests/client.commentary.test.ts |  |
| game_mechanics/2.11_match_simulation_modes.md | ✅ код/конфиг | код×10; план×30 · core/sim/DefenseSystem.ts;config/gameplay.json;plan_arch_aud |  |
| game_mechanics/2.12_match_time_compression.md | ✅ код/конфиг | код×54; план×32 · core/input/ActionResolver.ts;core/match/MatchClock.ts;plan_a |  |
| game_mechanics/2.13_fluid_formations_inmatch_dynamics.md | ✅ код/конфиг | код×1; план×6 · roblox/client/RobloxUI.ts;plan_arch_kb_coverage.md;docs/plan |  |
| game_mechanics/2.14_chemistry_partnerships_soft_integration.md | ✅ код/конфиг | код×3; план×5 · core/sim/DefenseSystem.ts;config/roblox_audio_map.json;docs/ |  |
| game_mechanics/2.15_balance_constants_tables.md | ✅ код/конфиг | код×15; план×13 · core/sim/AttackSystem.ts;core/sim/MatchSim.ts;plan_arch_audi |  |
| game_mechanics/2.17_procedural_regens_events_liveops.md | ✅ код/конфиг | код×30; план×19 · core/physics/stepBall.ts;core/physics/types.ts;plan_arch_aud |  |
| game_mechanics/2.1_match_simulation.md | ✅ код/конфиг | код×1; план×13 · roblox/shared/ArcadeRuntime.ts;plan_arch_audit_full.md;plan_ |  |
| game_mechanics/2.2_formats_integrator.md | ✅ код/конфиг | код×18; план×16 · core/config/ConfigLoader.ts;core/config/types.ts;plan_arch_a |  |
| game_mechanics/2.3_players_attributes_roles.md | ✅ код/конфиг | код×40; план×22 · core/config/ConfigLoader.ts;core/config/types.ts;plan_arch_k |  |
| game_mechanics/2.5_club_management_economy_atmosphere.md | ✅ код/конфиг | код×2; план×13 · config/roblox_audio_map.json;roblox/shared/configBundle.ts;p |  |
| game_mechanics/2.6_world_structure_leagues.md | ✅ код/конфиг | код×4; план×15 · config/gameplay.json;config/schema_meta.json;plan_arch_audit |  |
| game_mechanics/2.7_game_modes.md | ✅ код/конфиг | код×9; план×25 · core/sim/DefenseSystem.ts;config/gameplay.json;plan_arch_aud |  |
| game_mechanics/2.8_ux_ui_controls.md | ✅ код/конфиг | код×28; план×22 · core/config/ConfigLoader.ts;core/config/configAccess.ts;plan |  |
| game_mechanics/2.16_netcode_multiplayer_sim_loops.md | 📋 план/аудит | план×8 · plan_arch_audit_full.md;docs/plan/MUTANGOL_FOOTBALL_MEMES_FI | частично config; контент-механики → §13.3/Волна 7 |
| game_mechanics/2.4_tactics_schemes_staff.md | 📋 план/аудит | план×21 · plan_arch_kb_coverage.md;plan_arch_kb_deepread.md | частично config; контент-механики → §13.3/Волна 7 |
| game_mechanics/2.9_worldgen_schedules_bg_sim.md | 📋 план/аудит | план×2 · plan_arch_kb_deepread.md;export/RULES_AUDIT_PLAN.md | частично config; контент-механики → §13.3/Волна 7 |

### engine_data — ✅3 · 📋2 · ⏳0

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| engine_data/D0_engine_data_schema.md | ✅ код/конфиг | код×27; план×33 · core/config/ConfigLoader.ts;config/fx_map.json;plan_arch_aud |  |
| engine_data/D2_squads_players_dataset.md | ✅ код/конфиг | код×39; план×18 · core/config/ConfigLoader.ts;core/config/types.ts;plan_arch_k |  |
| engine_data/D3_match_history_calibration.md | ✅ код/конфиг | код×6; план×12 · core/replay/StateHistory.ts;config/meta.json;plan_arch_kb_co |  |
| engine_data/D1_clubs_leagues_dataset.md | 📋 план/аудит | план×7 · plan_arch_kb_deepread.md;plan_arch_new_plan.md | кластер C (данные) → Волна 7, вход до Q1 |
| engine_data/D4_market_injuries_dataset.md | 📋 план/аудит | план×6 · plan_arch_kb_deepread.md;plan_arch_new_plan.md | кластер C (данные) → Волна 7, вход до Q1 |

### specs — ✅10 · 📋7 · ⏳0

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| specs/ai/opponent_managers.md | ✅ код/конфиг | код×12; план×5 · core/input/ActionResolver.ts;core/match/offside.ts;plan_arch |  |
| specs/architecture/determinism_and_saves.md | ✅ код/конфиг | код×3; план×6 · roblox/client/RobloxUI.ts;roblox/shared/Locale.ts;plan_arch_ |  |
| specs/architecture/engine_architecture.md | ✅ код/конфиг | код×2; план×26 · tests/statResolver.test.ts;tools/lintCore.mjs;plan_arch_audi |  |
| specs/architecture/performance_tiers.md | ✅ код/конфиг | код×4; план×8 · core/sim/MatchSim.ts;tests/bench.step.test.ts;plan_arch_kb_d |  |
| specs/content/name_generation.md | ✅ код/конфиг | код×38; план×12 · core/config/ConfigLoader.ts;core/config/types.ts;plan_arch_k |  |
| specs/qa/balance_protocol.md | ✅ код/конфиг | код×20; план×13 · core/sim/AttackSystem.ts;core/sim/MatchSim.ts;plan_arch_audi |  |
| specs/simulation/S1_match_loop.md | ✅ код/конфиг | код×3; план×7 · config/roblox_audio_map.json;roblox/client/RobloxSound.ts;pl |  |
| specs/simulation/S2_xg_function.md | ✅ код/конфиг | код×77; план×2 · core/ai/goalkeeper.ts;core/ai/styleSelector.ts;docs/plan/mut |  |
| specs/simulation/S3_phase_transitions.md | ✅ код/конфиг | код×20; план×19 · core/physics/stepBall.ts;core/replay/StateHistory.ts;plan_ar |  |
| specs/simulation/S4_agent_decision.md | ✅ код/конфиг | код×19; план×22 · core/ai/goalkeeper.ts;core/ai/styleSelector.ts;plan_arch_new |  |
| specs/career/player_development.md | 📋 план/аудит | план×2 · plan_arch_kb_deepread.md;export/ENGINE_READINESS_GAPS.md | спека → тикеты §10/§11 (Волна 7 / действующие планы) |
| specs/career/transfer_market.md | 📋 план/аудит | план×8 · plan_arch_kb_coverage.md;plan_arch_kb_deepread.md | спека → тикеты §10/§11 (Волна 7 / действующие планы) |
| specs/career/wage_model.md | 📋 план/аудит | план×3 · plan_arch_kb_coverage.md;plan_arch_kb_deepread.md | спека → тикеты §10/§11 (Волна 7 / действующие планы) |
| specs/content/season_storylines.md | 📋 план/аудит | план×5 · plan_arch_kb_deepread.md;plan_arch_r_decisions.md | спека → тикеты §10/§11 (Волна 7 / действующие планы) |
| specs/experience/match_experience.md | 📋 план/аудит | план×10 · plan_arch_kb_deepread.md;plan_arch_task.md | спека → тикеты §10/§11 (Волна 7 / действующие планы) |
| specs/qa/qa_strategy.md | 📋 план/аудит | план×3 · plan_arch_audit_full.md;plan_arch_kb_deepread.md | спека → тикеты §10/§11 (Волна 7 / действующие планы) |
| specs/ui/ui_map.md | 📋 план/аудит | план×2 · plan_arch_kb_deepread.md;export/ENGINE_READINESS_GAPS.md | спека → тикеты §10/§11 (Волна 7 / действующие планы) |

### football_math_analysis — ✅6 · 📋6 · ⏳1

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| football_math_analysis/08_epv.md | ⏳ отложено | —  | §7 матрицы: EPV-агрегаты → менеджер-слой/Q1 → Волна 7 |
| football_math_analysis/00_control_stand.md | ✅ код/конфиг | код×61; план×47 · core/config/ConfigLoader.ts;core/config/configAccess.ts;plan |  |
| football_math_analysis/02_graph_theory.md | ✅ код/конфиг | код×4; план×7 · tests/gate1.smoke.test.ts;roblox/client/UiKit.ts;docs/plan/R |  |
| football_math_analysis/03_euclidean_geometry.md | ✅ код/конфиг | код×7; план×7 · tests/roblox.runtime.test.ts;roblox/client/ArcadeInput.ts;pl |  |
| football_math_analysis/04_non_euclidean/04a_spherical_ball_geometry.md | ✅ код/конфиг | код×7; план×7 · tests/roblox.runtime.test.ts;roblox/client/ArcadeInput.ts;pl |  |
| football_math_analysis/04_non_euclidean/04c_riemannian_state_space.md | ✅ код/конфиг | код×50; план×30 · core/input/ActionResolver.ts;core/math/rng.ts;plan_arch_audi |  |
| football_math_analysis/09_obso_off_ball_scoring_opportunity.md | ✅ код/конфиг | код×3; план×5 · core/sim/MatchSim.ts;tools/phase2Batches.ts;plan_arch_kb_cov |  |
| football_math_analysis/01_probability_and_statistics.md | 📋 план/аудит | план×2 · docs/plan/physics_character_report.md;export/RULES_AUDIT_PLA | кластер B/статистика → M12 + Q1 (§7) |
| football_math_analysis/04_non_euclidean/04b_hyperbolic_tactics.md | 📋 план/аудит | план×20 · plan_arch_kb_coverage.md;plan_arch_kb_deepread.md | кластер B/статистика → M12 + Q1 (§7) |
| football_math_analysis/05_mathematical_analysis.md | 📋 план/аудит | план×1 · export/RULES_AUDIT_PLAN.md | кластер B/статистика → M12 + Q1 (§7) |
| football_math_analysis/06_game_theory.md | 📋 план/аудит | план×1 · export/RULES_AUDIT_PLAN.md | кластер B/статистика → M12 + Q1 (§7) |
| football_math_analysis/07_pipeline_and_priorities.md | 📋 план/аудит | план×6 · plan_arch_audit_full.md;plan_arch_audit_kb_map.md | кластер B/статистика → M12 + Q1 (§7) |
| football_math_analysis/README.md | 📋 план/аудит | план×13 · plan_arch_audit_kb_map.md;plan_arch_kb_deepread.md | кластер B/статистика → M12 + Q1 (§7) |

### game_analytics — ✅2 · 📋2 · ⏳0

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| game_analytics/M1_monetization_analytics.md | ✅ код/конфиг | код×3; план×26 · config/feature_flags.json;config/schema_meta.json;plan_arch_ |  |
| game_analytics/M4_player_behavior_patterns.md | ✅ код/конфиг | код×1; план×1 · tools/lintCore.mjs;docs/plan/physics_ball_report.md |  |
| game_analytics/M2_engagement_funnels.md | 📋 план/аудит | план×4 · plan_arch_r_decisions.md;docs/plan/MUTANGOL_NODES_MAP.md | менеджер-аналитика → §11/Волна 7 |
| game_analytics/M3_popular_mechanics.md | 📋 план/аудит | план×11 · plan_arch_audit_full.md;plan_arch_audit_kb_map.md | менеджер-аналитика → §11/Волна 7 |

### broadcast_our_match — ✅5 · 📋0 · ⏳1

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| broadcast_our_match/22_cameramen_match.md | ⏳ отложено | —  | тикет C (§13.3) — правила камер → Roblox-ветка (§4) |
| broadcast_our_match/21_tv_director_match.md | ✅ код/конфиг | код×1; план×1 · tools/lintCore.mjs;export/RULES_AUDIT_PLAN.md |  |
| broadcast_our_match/23_stadium_journalists_match.md | ✅ код/конфиг | код×29; план×13 · core/config/ConfigLoader.ts;core/config/types.ts;docs/plan/A |  |
| broadcast_our_match/24_around_football_relationships.md | ✅ код/конфиг | код×1; план×22 · roblox/shared/Locale.ts;plan_arch_audit_kb_map.md;plan_arch_ |  |
| broadcast_our_match/25_broadcast_camera_rules.md | ✅ код/конфиг | код×18; план×16 · core/replay/StateHistory.ts;core/sim/MatchSim.ts;plan_arch_a |  |
| broadcast_our_match/26_cameras_in_football_simulators.md | ✅ код/конфиг | код×3; план×22 · roblox/client/RobloxUI.ts;roblox/shared/Locale.ts;plan_arch_ |  |

### football_culture — ✅6 · 📋4 · ⏳3

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| football_culture/dark_side/A1_match_fixing_betting.md | ⏳ отложено | —  | кластер A «тёмная сторона» (§10, §10.1 батч5) → Волна 7 |
| football_culture/dark_side/A4_doping_pharmacology.md | ⏳ отложено | —  | кластер A (§10.1 батч5, A1–A5 теневые события) → Волна 7 |
| football_culture/locker_room/B3_player_coach_psychology.md | ⏳ отложено | —  | §10.1 батч5 (B3 perf_mental) → контент Волны 7 |
| football_culture/alt_formats_culture/G1_street_football_culture.md | ✅ код/конфиг | код×5; план×29 · config/match.json;config/schema_meta.json;plan_arch_audit_kb |  |
| football_culture/alt_formats_culture/G2_futsal_culture.md | ✅ код/конфиг | код×7; план×16 · core/physics/types.ts;config/match.json;plan_arch_audit_kb_m |  |
| football_culture/alt_formats_culture/G3_beach_winter_culture.md | ✅ код/конфиг | код×4; план×11 · config/match.json;config/schema_meta.json;plan_arch_audit_kb |  |
| football_culture/business/V2_media_hype_info_wars.md | ✅ код/конфиг | код×5; план×6 · core/match/offside.ts;config/physics.json;plan_arch_audit_kb |  |
| football_culture/dark_side/A3_shadow_transfers_agents.md | ✅ код/конфиг | код×5; план×14 · tests/roblox.smoke.test.ts;roblox/client/ParticlePool.ts;pla |  |
| football_culture/locker_room/B1_unwritten_rules_code.md | ✅ код/конфиг | код×15; план×14 · core/input/ActionResolver.ts;core/sim/AttackSystem.ts;plan_a |  |
| football_culture/business/V1_club_business_archetypes.md | 📋 план/аудит | план×7 · plan_arch_kb_deepread.md;plan_arch_new_plan.md | кластер A/контент → §10/Волна 7 |
| football_culture/dark_side/A2_corruption_federation_referees.md | 📋 план/аудит | план×1 · docs/plan/MUTANGOL_TACTICS_RULES_REFEREE_ANTHRO_PLAN.md | кластер A/контент → §10/Волна 7 |
| football_culture/dark_side/A5_ultras_tribunes_politics.md | 📋 план/аудит | план×1 · plan_arch_kb_coverage.md | кластер A/контент → §10/Волна 7 |
| football_culture/locker_room/B2_locker_room_anatomy.md | 📋 план/аудит | план×1 · export/RULES_AUDIT_PLAN.md | кластер A/контент → §10/Волна 7 |

### gamedev_industry_and_competitors — ✅16 · 📋1 · ⏳0

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| gamedev_industry_and_competitors/4.10_roblox_sls_touch.md | ✅ код/конфиг | код×61; план×48 · core/match/MatchClock.ts;core/physics/contestResolver.ts;pla |  |
| gamedev_industry_and_competitors/4.11_roblox_tps_street.md | ✅ код/конфиг | код×39; план×46 · shared/contracts.ts;shared/hud.ts;plan_arch_audit_full.md;pl |  |
| gamedev_industry_and_competitors/4.12_roblox_simulators.md | ✅ код/конфиг | код×36; план×45 · shared/contracts.ts;shared/hud.ts;plan_arch_audit_full.md;pl |  |
| gamedev_industry_and_competitors/4.13_anti_patterns.md | ✅ код/конфиг | код×11; план×7 · core/physics/collision.ts;core/physics/stepBall.ts;plan_arch |  |
| gamedev_industry_and_competitors/4.14_roblox_architecture.md | ✅ код/конфиг | код×36; план×45 · shared/contracts.ts;shared/hud.ts;plan_arch_audit_full.md;pl |  |
| gamedev_industry_and_competitors/4.15_roblox_engine_rules.md | ✅ код/конфиг | код×38; план×50 · shared/contracts.ts;shared/hud.ts;plan_arch_audit_full.md;pl |  |
| gamedev_industry_and_competitors/4.16_roblox_app_writing_rules.md | ✅ код/конфиг | код×36; план×45 · shared/contracts.ts;shared/hud.ts;plan_arch_audit_full.md;pl |  |
| gamedev_industry_and_competitors/4.17_roblox_platform_rules.md | ✅ код/конфиг | код×38; план×48 · shared/contracts.ts;shared/hud.ts;plan_arch_audit_full.md;pl |  |
| gamedev_industry_and_competitors/4.1_aaa_ea_sports_fc.md | ✅ код/конфиг | код×2; план×5 · config/roblox_audio_map.json;roblox/shared/configBundle.ts;d |  |
| gamedev_industry_and_competitors/4.3_aaa_football_manager.md | ✅ код/конфиг | код×1; план×24 · roblox/shared/Locale.ts;plan_arch_audit_kb_map.md;plan_arch_ |  |
| gamedev_industry_and_competitors/4.4_indie_rematch.md | ✅ код/конфиг | код×7; план×5 · tests/roblox.runtime.test.ts;roblox/client/RobloxUI.ts;plan_ |  |
| gamedev_industry_and_competitors/4.5_indie_physics_soccer.md | ✅ код/конфиг | код×47; план×25 · core/ai/goalkeeper.ts;core/config/ConfigLoader.ts;plan_arch_ |  |
| gamedev_industry_and_competitors/4.6_indie_arcade_classics.md | ✅ код/конфиг | код×29; план×33 · core/sim/DefenseSystem.ts;core/sim/MatchSim.ts;plan_arch_aud |  |
| gamedev_industry_and_competitors/4.7_mobile_match_games.md | ✅ код/конфиг | код×9; план×9 · tests/roblox.smoke.test.ts;roblox/client/QualityController.t |  |
| gamedev_industry_and_competitors/4.8_mobile_managers_narrative.md | ✅ код/конфиг | код×9; план×12 · tests/roblox.smoke.test.ts;roblox/client/QualityController.t |  |
| gamedev_industry_and_competitors/4.9_roblox_anime_blue_lock.md | ✅ код/конфиг | код×53; план×49 · core/input/ActionResolver.ts;core/match/MatchClock.ts;plan_a |  |
| gamedev_industry_and_competitors/4.2_aaa_efootball.md | 📋 план/аудит | план×3 · plan_arch_kb_deepread.md;plan_arch_new_plan.md | продуктовые решения → §10.1 (уже отражены в плане) |

### people — ✅2 · 📋2 · ⏳1

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| people/19_coaches_typology.md | ⏳ отложено | —  | §10.1 батч6 (6 типов тренеров) → кластер A → Волна 7 |
| people/07_medicine_block.md | ✅ код/конфиг | код×7; план×5 · core/input/ActionResolver.ts;config/player.json;plan_arch_au |  |
| people/09_footballer_class_and_media_figures.md | ✅ код/конфиг | код×34; план×19 · core/input/ActionResolver.ts;core/math/rng.ts;plan_arch_audi |  |
| people/08_coaching_art_development.md | 📋 план/аудит | план×2 · plan_arch_kb_deepread.md;export/ENGINE_READINESS_GAPS.md | §10.1 батчи5–6 → кластер A → Волна 7 |
| people/20_scouts_typology.md | 📋 план/аудит | план×1 · export/RULES_AUDIT_PLAN.md | §10.1 батчи5–6 → кластер A → Волна 7 |

### power_economy — ✅3 · 📋0 · ⏳1

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| power_economy/17_sponsors.md | ⏳ отложено | —  | §10.1 батч6 (спонсоры, power17–18) → Волна 7 |
| power_economy/03_politics_money_power.md | ✅ код/конфиг | код×14; план×12 · core/sim/AttackSystem.ts;shared/contracts.ts;plan_arch_audit |  |
| power_economy/16_economy_football_marx_maslow.md | ✅ код/конфиг | код×1; план×24 · roblox/shared/Locale.ts;plan_arch_audit_kb_map.md;plan_arch_ |  |
| power_economy/18_sports_corporations.md | ✅ код/конфиг | код×2; план×5 · config/roblox_audio_map.json;roblox/shared/configBundle.ts;d |  |

### society_media — ✅1 · 📋1 · ⏳0

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| society_media/13_media_influence.md | ✅ код/конфиг | код×4; план×6 · config/physics.json;config/schema_meta.json;plan_arch_audit_ |  |
| society_media/04_fans_emotions_society.md | 📋 план/аудит | план×4 · plan_arch_audit_kb_map.md;plan_arch_kb_deepread.md | §10.1 батч6 → Волна 7 |

### foundations — ✅4 · 📋0 · ⏳0

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| foundations/01_club_structure_and_ecosystem.md | ✅ код/конфиг | код×4; план×7 · config/gameplay.json;config/schema_meta.json;plan_arch_kb_de |  |
| foundations/02_origin_history_gentlemens_clubs.md | ✅ код/конфиг | код×8; план×17 · core/replay/StateHistory.ts;config/meta.json;plan_arch_kb_co |  |
| foundations/06_proto_football_world.md | ✅ код/конфиг | код×10; план×30 · shared/luau.ts;tests/roblox.runtime.test.ts;plan_arch_audit_ |  |
| foundations/15_philosophy_of_football.md | ✅ код/конфиг | код×1; план×22 · roblox/shared/Locale.ts;plan_arch_audit_kb_map.md;plan_arch_ |  |

### philosophy_analyses — ✅6 · 📋0 · ⏳0

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| philosophy_analyses/aristotle_virtue_mean_football.md | ✅ код/конфиг | код×2; план×22 · tests/ai.botStyles.test.ts;roblox/shared/Locale.ts;plan_arch |  |
| philosophy_analyses/derrida_play_deconstruction_football.md | ✅ код/конфиг | код×1; план×22 · roblox/shared/Locale.ts;plan_arch_audit_kb_map.md;plan_arch_ |  |
| philosophy_analyses/existentialism_sartre_camus_football.md | ✅ код/конфиг | код×1; план×22 · roblox/shared/Locale.ts;plan_arch_audit_kb_map.md;plan_arch_ |  |
| philosophy_analyses/nietzsche_will_to_power_football.md | ✅ код/конфиг | код×14; план×27 · core/sim/AttackSystem.ts;shared/contracts.ts;plan_arch_audit |  |
| philosophy_analyses/plato_ideal_forms_football.md | ✅ код/конфиг | код×1; план×23 · roblox/shared/Locale.ts;plan_arch_audit_kb_map.md;plan_arch_ |  |
| philosophy_analyses/pythagoras_numbers_geometry_football.md | ✅ код/конфиг | код×8; план×28 · tests/roblox.runtime.test.ts;roblox/client/ArcadeInput.ts;pl |  |

### future — ✅1 · 📋0 · ⏳0

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| future/14_future_of_football.md | ✅ код/конфиг | код×1; план×23 · roblox/shared/Locale.ts;plan_arch_audit_kb_map.md;plan_arch_ |  |

### world_map — ✅1 · 📋4 · ⏳2

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| world_map/10_countries_federations.md | ⏳ отложено | —  | НОВАЯ привязка аудита: страны/федерации → кластер A, фоновые лиги (2.9) → Волна 7 |
| world_map/15_conederation_tournaments.md | ⏳ отложено | —  | §6а п.5 (конфедерационные турниры) → кластер A → Волна 7 |
| world_map/12_lower_amateur_alternative_leagues.md | ✅ код/конфиг | код×12; план×10 · shared/contracts.ts;config/Controls.json;docs/plan/_gen_app_ |  |
| world_map/05_boom_bust_cases.md | 📋 план/аудит | план×2 · docs/plan/mutangol_wave1_plan.md;docs/plan/physics_character | кластер A → Волна 7 (регламенты/фоновые лиги) |
| world_map/11_clubs_boom_bust_by_country.md | 📋 план/аудит | план×11 · plan_arch_kb_deepread.md;plan_arch_new_plan.md | кластер A → Волна 7 (регламенты/фоновые лиги) |
| world_map/13_premier_league_regulations.md | 📋 план/аудит | план×10 · plan_arch_audit_full.md;plan_arch_task.md | кластер A → Волна 7 (регламенты/фоновые лиги) |
| world_map/14_la_liga_regulations.md | 📋 план/аудит | план×1 · export/RULES_AUDIT_PLAN.md | кластер A → Волна 7 (регламенты/фоновые лиги) |

### 00_CONCEPTS (52 хаба) — ✅ справочный слой

| Слой | Статус | Evidence | Привязка/причина |
|---|---|---|---|
| 00_CONCEPTS/*.md (52) | ✅ канон | `00_CONCEPT_INDEX`, глоссарий, все планы | Терминологический слой: применяется как свод определений во всех документах/спеках; ведётся через `concepts_curated.py` + журнал КБ |

**Итог (все238 файла; +58 батчей F/F-2/kit/anthem/ball/tactics/aero/era-aero/taxonomy/coaches×3/rest-defence/periodization/club-DNA/set-pieces/GK/metrics-canon/schools/game-state):** ✅ применяется — 86 (80 код/конфиг +6 гейт-доков) +52 хаба `00_CONCEPTS` = **138** · 📋 в плане/аудите с привязкой — **74** (вкл.42 новых слоёв батчей …schools/game-state) · ⏳ отложено с причиной — **9** (все причины записаны; одна новая привязка: `world_map/10`). **Без причины — 0.**

**§8.1 Батч F/F-2 (2026-12-19, новые слои — инициатива владельца):** `football_language/01_on_field_callouts_slang` (жаргон/команды на поле, локализация → план §14.11 T-LOC1) · `football_language/02_referee_commands_signals` (судейские жесты/фразы → §14.11 тикет E) · `broadcast_our_match/27_crowd_chants_matchday` (кричалки/ритуалы без лирики → §14.11 крауд-аудио) · `game_mechanics/2.18_training_drills_methods` (rondo/SSG/триггеры → §14.11 карьера+практика) · `national_teams/01_powerhouses_reference` (титулы/тренеры ЧМ до-2026, тактические ДНК → §14.11 T-NT1) · `national_teams/02_pre_tournament_problems` (усталость/окна/травмы/тинкеры → §14.11 T-NT2) · `national_teams/03_denmark_euro92_case` (замена Югославии → титул,5-3-2, back-pass → запрет UEFA → §14.11 T-NT3) · `foundations/16_air_disasters_rebuild` (Суперга/Мюнхен/Замбия → возрождения → §14.11 T-NT4). Все — 📋 с привязкой; broken=0; метод §8 — тот же, верификация на свипе волны.

**§8.2 КБ-слой kit (2026-12-23, уточнение владельца):** `game_mechanics/2.19_kit_uniform_customization` (форма/экипировка: Law4-комплект + UEFA-контраст/номера → wardrobe-слоты/auto-kit/UGC-фильтр → план §14.11 T-KIT1; «форма/обмундирование» = одежда, НЕ shape). 📋 с привязкой; broken=0.
**§8.23 КБ-слой нац.школ (2026-12-23, B-10):** `national_teams/04_schools_philosophies` — расширение01-до-«школ-как-философий»: матрица-нация×S-школа×пресет (Нидерланды=тотал-S4-Михелс-финалы-74/78, Италия=S3-катеначчо-82/06, Испания=S1-тики-08–12, Германия=S2-геген-Рангник-Клопп, Бразилия=d’arte-свобода-дебаты-82-против-94/02, Англия=прямота-модерн-[A], Аргентина=S3×S4-Менотти-Билардо) + механика-сборных (ожидания-нации-давят-на-тренера, короткие-сборы-→-проще-схемы, перенос-клуб-S-школы-в-сборную) → A1–A5 (T-NT1-пресеты-сборных, локализация-комментария, сюжет-«выбор-философии»-в-карьере, selectAiStyle-через-S1–S5). Источники — поиск23.12. 📋 T-NT1/локализация/сборные-режимы; broken=0.
**§8.24 КБ-слой академий (2026-12-23, B-11):** `people/21_academy_philosophies` — три-модели-развития: **La-Masia** (Кройф-1979→88-мост-из-Ajax;3-столпа-позиционная-игра/комплекс/идентичность; IDP-с-квартальными-целями; рондо-+позиционные-игры-+адапт.-периодизация; директор-→-координаторы-стадий-→-методолог-отдел; Pep-22-дебютанта) × **De-Toekomst** (философия-от-первой-команды-Михелса-1965; TIPS-порядок-объяснён-техника-раньше-всего/скорость-последней-как-предиктор-потолка;4-3-3-номера=роли-для-12-летних-+единая-схема-→-переходы-без-переучивания; ротации-до-U13; Coerver-1на1; positiespel-≠-рondo) × **Динамо-научная** (Киев-кибернетика-1957; Зеленцов-1968-→-Лобановский-лаборатория; коалиционные-действия/зоны/правило-18%/пульс-нагрузок;3–0-Атлетико-Лион-86; Шевченко-Ребров-99) +5-лучших-практик-барсахаба-→-A1–A5 (регенс-TIPS-оси-→-квартальный-IDP-рост, единая-схема-→-selectAiStyle-без-штрафа-возраста, QA-18%-×-2.24-парность-дуэлей, скан-сдвигов-возраста-в-карусели-академии). Источники — поиск23.12. 📋 T-LOC4/кареьра-академии/регенсы; broken=0.
**§8.25 КБ-слой рынка-тренеров (2026-12-23, B-12):** `people/22_coach_market_events` — хронометраж: UEFA-2022/23-средний-срок-1.31г-(48-лиг,-<5%-из-1209-≥5лет), PL-2026-уволенные-0.87г-рекорд-LMA, старт-2026/27-474-дня-рекорд-и-9-клубов-новыми-тренерами-(впервые-с-1946/47),44%-уходят-за-год,2.4г-средний-PL-против-5.9г-CEO-FTSE,0.98-увольнений-на-клуб-EU, доли-смен-б-5-лиг-55/50/50/44/35% + механики: окно-доверия-ноябрь-декабрь-32%-смен-и-выживание-56%-до-декабря-против-3/24-после, триггер-результаты-vs-букмекеры-(Bryson-1860), bounce-миф-нет-улучшения-за-20-игр, стабильность-+26-очков-за-7-сезонов-/-−4%-капы-игроков, тренер-контролирует-≤15%-но-единственный-рычаг; давление-медиа-(Amorim-5-бродкастеров-/-burnout-LMA) → A1–A5 (окно-доверия-как-маятник-карьеры, QA-баланса-смены-тренера-без-вечного-bounce, медиа-V2-по-прогнозу-экспертов,10-матчей-канон-доказательства, бонус-консистентности). Источники — поиск23.12. 📋 события-карьеры/медиа-V2/QA; broken=0.
**§8.26 КБ-слой контр-структур (2026-12-23, B-16):** `game_mechanics/2.35_counter_structures` — три-контр-пары: (1) **back-three-против2-ST-воронки** (3v2-на-первой-линии-→-воронка-схлопывается-+-рецепты-ломать-терпением/half-spaces/70+-минутами-+-ответ-Симеоне-сам-→-back-3-57%→71%-3-1-4-2/3-5-2-+-цена-винг-бэков-и-контратаки); (2) **прессинг-vs-глубокий-блок** (Rest-Attack-3-профиля-широкий-аутлет/пивот/забег-+-3-контра-длительное-владение/5-й-защитчик/фол-3-сек-+-граница-прессинга-из-00_CONCEPTS); (3) **персональный-vs-сборная-атака-Лиссабон-25.05.1967** (Бургнич-на-Джонстоне-/-66-перехватов-Inter-против-свободных-фул-бэков-Стайна-/-39-ударов-/-усталость-меток-к-63-мин-/-2-1-→-«победа-футбола»-+-трещина-катеначчо-→-тотал-70-е) + таблица-контр-решений-ИИ-по-триггерам-схемы-соперника-и3-QA-сценария-перегона → A1–A5 (T-TACT1-контр-пресеты, Rest-Attack-в-ИИ, режим-последних-минут, событие-«опека-расплылась», пресет-S3-3-ЦЗ-канон). Источники — поиск23.12. 📋 T-TACT1/QA-перегона; broken=0.

**§8.3 КБ-слой anthem (2026-12-23, наполнение БЗ):** `broadcast_our_match/28_anthem_moments_ceremony` (гимны/церемонии: UEFA-1992 Бриттен/Гендель, FIFA-гимн с1994 Ламберт, протокол ЧМ-2026 → anthem-moment эфира C/камеры/крауд/тривиа → план §14.11 T-ANT1; IP: без текстов/мелодий). 📋 с привязкой; broken=0.

**§8.4 КБ-слой ball eras (2026-12-23, наполнение БЗ):** `game_mechanics/2.20_ball_eras_registry` (эпохи мячей1930→Trionda-2026: панели/материалы/knuckle/умные → физика→правила → ball_registry+era/флаг ball_physics_presets → план §14.11 T-BALL1; IP: эпохи-инвентарь без брендов). 📋 с привязкой; broken=0.
**§8.5 КБ-слой tactics-пресеты (2026-12-23, наполнение БЗ):** `game_mechanics/2.21_tactics_ai_presets_registry` (конструктор2.4 → пресеты ИИ: 4 фазы→AiStyleProfile, a*→utility botTick, реакция соперника ✅, вратарь4 действия ✅ M08, тикеты T-TACT1a–g → план §14.11 T-TACT1). 📋 с привязкой; broken=0.
**§8.6 КБ-слой aero+specs (2026-12-23, поиск интернет):** `game_mechanics/2.22_ball_aerodynamics_specs` (drag crisis/knuckle/Magnus + FIFA Quality Pro-спеки → числа T-BALL1/T-BALL2; A8–A10 с причинами/этапами) → план §14.11 T-BALL2. 📋 с привязкой; broken=0.
**§8.7 КБ-слой aero по эпохам (2026-12-23, поиск интернет):** `game_mechanics/2.23_ball_era_aerodynamics` (измеренная аэродинамика 8 эпох ball_registry: vcrit/швы/масса/хвост Cd/knuckle — RMIT/PMC/arXiv/Trionda-2026/NASA/NXCT-1966; A2–A8 → правки реестра, A10–A13 с причинами/этапами) → план §14.11 T-BALL3. 📋 с привязкой; broken=0.
**§8.8 КБ-слой event taxonomy (2026-12-23, поиск интернет):** `game_mechanics/2.24_match_event_taxonomy` (канон Opta/Wyscout: дефиниции pass/duel/assist/shot, парность won/lost, частоты shots≈1.5%/duels≈28%, Wyscout-схема полей → категории event bus + sanity-gate теста; A6–A10 с причинами/этапами) → P0 M09-остаток: `stats/MatchEventStats.ts` (event bus → stats_v1 → M12). 📋 с привязкой; broken=0.
**§8.9 КБ-батч «Тренерские философии» (2026-12-23, инициатива владельца):** `game_mechanics/2.25_coaching_philosophies_registry` (реестр:5 школ S1–S5 ×4 компонента C1–C4, индекс coaches/, банк литературы/ресурсов — Уилсон/Кокс/Шульце-Мармелинг/Перарнау/Качалин + FIFA TC/UEFA/Spielverlagerung/КиберЛенинка/РФС/Academy2020; A1–A9 → T-COACH1/2, M10, комментарий, IP-этап) + `game_mechanics/coaches/2.25.1_lobanovsky` (ТТД/Зеленцов, контрпресс-пионер, модель соперника-дублем,4-4-2/ромб, ≤750 ч) + `2.25.2_sacchi` (зонная без либеро, компактность ≤25 м, офсайд-блок, partial/total/fake, shadow-play) + `2.25.3_mourinho` (прагматизм S3, периодизация Фраде4 момента, оп-опека, media-война) + `2.25.4_guardiola` (полу-зоны/инверсии, build-up3vs1, rest-defence2-3, false9) + `2.25.5_sarri` (региcта/third-man/circuits,4-1-4-1↔4-4-2, план-Б-урок) + `2.25.6_berdyev` (дозированный прессинг-в-зонах,0,67–0,87, underdog-кейс Рубин-2009, двое впереди) — каждый с A-таблицей применения/этапов. Кросс-ссылки: `people/19`, `2.21`, `2.18`, `locker_room`. 📋 с привязкой (T-COACH1/2 + расширение T-TACT1/T-LORE4/T-LORE1); broken=0.
**§8.10 КБ-батч coaches/2 (2026-12-23, продолжение очереди B-05):** `coaches/2.25.7_klopp` (5-сек правило, триггеры,35–40 м, эволюция Dortmund→Liverpool) + `2.25.8_rangnick` (метрики **8 с отбор/10 с удар**,5 пространственных триггеров,25–30 м,4-2-2-2, «act don’t react», исток-матч с Динамо-1983) + `2.25.9_cruyff` (4-3-3=5 линий, блок45×60/9 м, диагонали-запрет,3-4-3 Barcelona-92, La Masia) + `2.25.10_michels` (cover-and-replace,4-3-3-1970, офсайд-ловушка-либеро, «поле больше/меньше»,4 сессии-день) + `2.25.11_herrera` (катеначчо:5-3-2+Пиччи, ≤3 паса, Фаччетти75 голов, Лиссабон-67-урок) + `2.25.12_simeone` (cholismo: узкий4-4-2 ≤25 м, фаннел-3-игрока,26 пропусков-13/14,50% ударов-снаружи,3v2-слабость vs back-three) — каждый с A-таблицей. Источники — поиск23.12. 📋 с привязкой (T-COACH1/2, B-04/07/16); broken=0.
**§8.11 КБ-слой rest-defence (2026-12-23, backlog B-01/P0):** `game_mechanics/2.26_rest_defence_transitions` (канон Spielverlagerung/DFB/SOCCERATH: профили риска **2+1/3+2/5+1**, зонные формы **1-2-1/2-3/3-3** при норме **≥4 и ≤5** игроков за мячом, **plus-one**, **loss-line**, **balance-player**, «никогда оба фул-бэка за мячом», дистанции **10–15 м**, линия владения↔45/15 м пространства контры; rest-attack: **binder+wide-runners**, **4-2-3-1 = лучшая структура**, паттерны «третий человек»/«широкий сброс») → A1–A8 → AI-07/08 (`rest_defence_profile`, count-behind-ball, фул-бэк-кап), T-COACH1, M10-слайдер глубины задника, practice T-LOC4; калибровка перегоном200×2. 📋 с привязкой; broken=0.
**§8.12 КБ-слой периодизация (2026-12-23, backlog B-02/P0):** `game_mechanics/2.27_tactical_periodization` (Фраде/Порту: супра-принцип специфики, **4 момента игры**, иерархия **макро/мезо/микро**, **морфоцикл** Вс–Сб: recovery→**tension→duration→speed→activation**, **horizontal alternation** (соседние дни ≠ одна доминанта), **propensity** (целевое поведение постоянно), **complex progression**, RPE×минуты,6 типов упражнений fundamental→competitive; «4-3-3 ≠ игровая модель») → A1–A8: карьера-блоки недели/режимы практики (`2.18`4 кнопки), критерий качества упражнения (частота целевого поведения), иерархия инструкций ИИ (макро→мезо→микро → AI-05/06/07), RPE→acute:chronic [ДОПУЩЕНИЕ-Q1]. 📋 с привязкой; broken=0.
**§8.13 КБ-слой club DNA (2026-12-23, backlog B-03/P0):** `game_mechanics/2.28_eredivisie_club_dna` (производный D1×2.25: **Ajax/Мишель** — позиционная,4-4-2-пресс №10, build-up «1 ФБ внутрь» =3ЦЗ+опорник-rest-defence, «11 атакуют»; **PSV/Босз** — высокий пресс/ротации/отбор за секунды,4-3-3+3ЦЗ-опция, **дыра45 пропусков при101 голе**; **Feyenoord/ван Бронкхорст** — вертикальный контр; **Twente** —40 пропусков-оборона;14 остальных — архетипы-дефолты по бюджету [ДОПУЩЕНИЕ] со свип-правилом) → A1–A6: `club_dna → AiStyleProfile` (T-COACH1), QA-сценарий «доминанта vs длинный через первую линию», underdog-шаблон промоушен (T-COCP2), смена тренера→событие карьера; IP: имена тренеров — этап-решение. 📋 с привязкой; broken=0.
**§8.14 КБ-слой стандарты (2026-12-23, backlog B-04/P0):** `game_mechanics/2.29_set_pieces_schemes` (атака: **near-post flick** (60% голов — вторая фаза), **«поезд»** против зоны, **короткий+третий**, far-post overload-stagger, screen, edge pull-back; подача: **инсвинг>аутсинг**, коридор неопределённости (край6-ти↔пенальти), повторяемость>хореографии; оборона: **гибрид** (3–4 зона +3–4 персонал + GK-скрин + D-сапёр), **second-ball survival ≥5 с**, вынос широк/вперёд/за D, «ball and man»; rest-defence углового **2+1**; библиотека-лимит2–3/сторону, ритм10–15 мин×2/нед) → A1–A6: `setpiece_schemes.json` (T-TACT1d, phase-gate R1b/R2), метрика second-ball (связка `2.24`), практика T-LOC4, AI-08-позиции; ШП-линия → этап R1. 📋 с привязкой; broken=0.
**§8.15 КБ-батч coaches/3 (2026-12-23, продолжение B-05):** `coaches/2.25.13_nagelsmann` (морфинг3-2-4-1↔4-4-2, инверсные ФБ, роли>зон, press-волна-триггер) + `2.25.14_conte` (3-5/3-4-3, винг-бэки+двойной щит, смена схемы по ходу, интенсивность) + `2.25.15_allegri` (4-4-2-дефолт, сценарная адаптация/инверсии/длинные, PPDA11.29-чтение) + `2.25.16_gasperini` (ман-пресс11 с правилами-передачами, box-midfield, фланг-катбэки,15.3 фола) + `2.25.17_bielsa` (свободный-ЦЗ, перегруз/недогруз, слепые-зоны, press4-1-4-1, риск1v1) + `2.25.18_dezerbi` (провокация-штык/искусственный переход, up-back-through, двойной опорник, темп-скачки, риск48 high-turnovers) — каждый с A-таблицей; источники — поиск23.12. 📋 T-COACH1/2, B-16; broken=0.
**§8.16 КБ-слой GK-подготовки (2026-12-23, B-06):** `game_mechanics/2.30_goalkeeper_training.md` — сессии (4-блока10/15/20/10+5,6-4-2,30-мин;24 ч-дайв/стоп-при-усталости, категории ошибок technical/perceptual/tactical), set-position (ФИФА +20% сейва/87% set/глубина<1 м, грейдинг LevelUp: set-timing30/угол25/глубина20/механика25), distribution (short≤25/mid25–50/long>50, выход≤1.5 с, окно3→2 с, decision-quality≠completion, goal-kick3–4 паттерна, trade-off профиля), sweeper (FIFA come/stay/support,3+1), кроссы (claim/punch/leave, ранний-вызов, exit-план), реакция (3–5 ярдов, half-reset, eyes-on-hands, parry-в-широк,3 категории), block-save1v1 (TFA), цели8/10/7/10/85%/80% → A1–A7 (GK-AI set-timing, goal-kick в `setpiece_schemes.json`-restart-14, block-save-симуляция, danger-парри B-11, T-LOC4, наём×2.28). Источники — поиск23.12. 📋 T-COACH2, T-LOC4, T-TACT1d-restart; broken=0.
**§8.17 КБ-слой канона метрик (2026-12-23, B-07):** `game_mechanics/2.31_performance_metrics_canon.md` — PPDA (определение/зоны от центра-поля, пороги <8 душащий /11–12 средняя /14+ сидеть, Бьелса9.3 vs Ньюкасл18.3, intent≠quality, шум→окна), field tilt ((финальные-пасы-команды/все)×100 и касания-в-атак-половине,70/30), xG/npxG (ретро≠предсказание, пенальти~76%), xT (зональная-угроза-до-удара, кредит-билдапа), progressive-пороги (30/15/10 м), deep-progressions, pressures (StatsBomb-intent), **пары-диагнозы** (высокий-tilt+низкий-xG=территория-без-создания; низкий-PPDA+высокий-xG-доп=пресс-проходится; низкий-PPDA+низкий-tilt=некоординированный; низкий-tilt+высокий-xG=контры-профиль) → A1–A7 (AI-07/08-чтение-пресса-врага из2.28-DNA, KPI-дашборд-пар-диагноз, xT-награды-билдаперам, progressive-фильтр-в2.24, окна5/8/10 подтверждены, npxG-нормировка). Источники — поиск23.12. 📋 T-COACH1, AI-07/08, статистика-2.24; broken=0.
**§8.18 КБ-слой генеалогии школ (2026-12-23, B-17):** `game_mechanics/2.32_tactical_schools_genealogy.md` — лента:2-3-5/kick-and-rush → правило-офсайда-1925+WM-Chapman → катеначчо (Rappan-verrou, libero, Эррера-Интер-Кубки-64/65, Фаччетти-контратака, энергия-90-мин) → тотал-футбол (Хоган-MTK-1910-е-предвестники, Михелс+Кройф-Ajax-Кубки-71/73, Нидерланды-74, ротации-против-ман, тезис-«контроль-пространства») → Сакки-1987 (зоны, высокая-линия, офсайд-ловушка, компакт-4-4-2) → тики-така (Кройф-Барса-88–96, термин-Монтес-2006, Испания-тройка, false9,6-секунд-правило, риски-циклов) → гегенпрессинг («ближайшие3–4-за5-с», Клопп-«пресс-лучше-плеймейкера», lineage-Хоган→Рангник(→Гросс-Сакки)→Франк→Клопп/Тухель) → интеграция (Нагельсманн-интеллект-геген, Тухель, Пеп-инверсии) + контр-пары (катеначчо↔тотал, тики↔геген, ман↔зона) → A1–A6 (T-LORE1-timeline, ancestry-AiStyleProfile×2.28, философское-дерби T-COACH2, press→fail→recover-enum, QA-контр-пары). Источники — поиск23.12. 📋 T-LORE1, T-COACH2, AI-07; broken=0.
**§8.19 КБ-слой школ счёт-состояния (2026-12-23, B-08):** `game_mechanics/2.33_game_state_schools.md` — Game State Model (even/pos/neg + пространственная-логика-состояний), три-школы: засов (Моуринью/Симеоне: приглашение-пресса-контр-за-спинами; Интер-2010-ЛЧ: красный-Мотта-20-й, Пике-84-й,1-0-финал; Спурс-2020: «если-4→так»-готовые-ответы+emergency-principles), La-Pausa (Пеп/Артета: U-цикл-медленного-темпа-как-защита, cruise-контроль-при-лидере), контр-на-погоне (Лестер-16/Реал-2022: Куртуа-9-сейвов-при-1-0), метрики-сдвига (PPDA11.2→11.6, высота48→47, владение55→49), «1-0-ловушка» (PPDA>20 / нет-выхода / усталость-88, парковка-рано→xT-кумуляция), искажение-метрик-состоянием (впереди-выглядят-хуже) → A1–A7 (selectAiStyle-по-счёту×2.25.1/2/6+2.28, целевые-метрики-по-состоянию, QA-флаг-ранней-парковки, La-Pausa-темп-ИИ, KPI-фильтр-состояния, словарь-контр-схем). Источники — поиск23.12. 📋 AI-05/08, T-COACH1, комментарий; broken=0.
**§8.20 КБ-батч coaches/4-часть1 (2026-12-23, B-05):** `coaches/2.25.19_ancelotti` (4-4-2-любимое/4-3-3→4-4-2-без-мяча, mid-block15.1 мин-vs-Сити-ЛЧ-25, одна-деталь-за-раз-Рэйо3-3, транзишн-1-2-наверх) + `2.25.20_arteta` (инверт-ФБ-Зинченко→Тимбер/Калафьори,3-2-5/бокс, «пять-линий», позиционные-игроки-против-ман,4-4-2-мид-блок+контрпресс, Жове-ст-стандарты,26-пропуск/19-сухих) + `2.25.21_vangal` (философия>формация-гибкость, ЧМ-2014-5-3-2-контр-Испании-5-1,40-дебютов, селекция-под-роль, научная-подготовка) + `2.25.22_zidane` (3×ЛЧ-ротация-кадров, один-XI-2017/18, фланг-2-4-4-крестинг, ромб-Иско-/false-10, Кроос-94%) + `2.25.23_enrique` (супрематии, перегруз-→-изоляция,3-2-5↔4-1-4-1-с-ман-опекой-всех, голландская-карусель, PPDA5.07) + `2.25.24_diniz` (антипозиционность/«против-Пепа», притяжение-пресса-дриблом, карусель-кикоффов, числовой-перегруз-превыше-тайминга, футзал-наследие) — каждый с A-таблицей; источники — поиск23.12. 📋 T-COACH1/2, AI-05/06/08, T-TACT1d-restart; broken=0.
**§8.21 КБ-батч coaches/4-часть2 (2026-12-23, B-05 завершён):** `coaches/2.25.25_ferguson` (хамелеон:4-4-2-1993-Кантона-10-против-Норвича,0:4-Барселона-1994-→4-4-1-1, после-Моуринью-4-3-3-Каррик-«Макелеле»+Квирос-Роуни-Роналду-Тевес-79-голов-ЛЧ-08, ложный-девятка-08, «stay-with-runner»-22/48-против-Венгера) + `2.25.26_wenger` (Несокрушимые-49-матчей,4-4-2-Грэм-4-ФБ→4-2-3-1-Виейра/Жилберту/Бергкамп-10, «переделал-каждого-в-техника»-Лорен/Коул/Туре, контры-Хайбери-1998, наука-АПЛ) + `2.25.27_kachalin` (Евро-1960-финал-2:1, цитата-«оборона-не-цель-→-атака-форма-я», сборная-как-постоянный-организм-со-школой, Огоньков-из-дубля-1956) + `2.25.28_slugky` (два-кита-отношения+тактика, письма-счастья/«тренирую-конкретно-тебя», аналитика-ЦСКА-xG/трекинг/нагрузки-→-ЛЧ, видео-кейсы-Витесс-3-4-3, стресс-канон) + `2.25.29_chernyshov` (ЧМ-2018-низкий-блок-5-3-2-Испания-1:1-пенальти, «выжженная-земля», Саудовия-→-навесы, онбординг-минимум-правил-→-видео, конкуренция-позиций, Ференцварош) — каждый с A-таблицей; источники — поиск23.12. **Очередь-реестра-закрыта:29/29.** 📋 T-COACH1/2, T-LORE1/4, карьера; broken=0.
**§8.22 КБ-слой таймлайна (2026-12-23, B-09):** `game_mechanics/2.34_tactics_timeline.md` — датированный-ряд:1870s-Queen’s-Парк-пас →1880s-Preston-2-3-5 → **29.08.1925**-Хайбери-офсайд-3→2-→-WM-Чепмена/Букан →1930-40-WM → **1953**-Уэмбли-Венгрия-Хидегкути → **1958**-4-2-4 →1950-60-Раппан-верrou-→-Эррера-Кубки-64/65 → конец-60-х→**1974**-тотал-финал → **1988–90**-Сакки-зоны/линия-→-libero-умер → **1992**-правило-обратного-паса-→-смысл-прессинга →90-00-макелеле/4-2-3-1 → **2008–12**-тики-Испания →2000-10-геген-5-сек →2010-20-полу-зоны/инверсные-ФБ → **2020-е**-S5-карусели/реляционизм + таблица-стыковки-школ-S1–S5-к-эпохам (реестр2.25) → A1–A5 (T-LORE7-свитки-таймлайна, музей-UI-эпох-как-пресет-песочницы, ancestry×2.32, QA-узел-правила-1992). Источники — поиск23.12. 📋 T-LORE1/7, музей-UI; broken=0.

## 9. Смысловой аудит использования (работа со смыслом, а не с текстом; 2026-12-19)

**Метод:** читается **утверждение слоя** (журнал глубинного чтения `plan_arch_kb_deepread.md` —181 слой прочитан целиком) → проверяется **механика/число/правило** в коде/конфиге/плане (не слово-кандидат) → вердикт: смысл реализован / смысл запланирован / смысл отложен с причиной / **смысловое расхождение → тикет**. §8 = факт-скан (evidence по токенам); §9 = смысловой слой поверх него. Оба обновляются на свипе волны.

###9.1 Смысловые вердикты по доменам (сверка «что утверждает ↔ что в игре»)

| Домен | Что утверждает слой (суть) | Где смысл в игре | Вердикт |
|---|---|---|---|
| `engine_data` физика/данные |18 канон-механик физики; формулы поверхности/коллизий; датасет D0–D4 с K1–K7 | `stepBall`/`surface`/`collision` + golden-тесты; числа конфигов = формулы §3.3/§3.4; K1–K7 = вход Q1 | ✅ смысл в коде (матрица §7) |
| `game_mechanics`2.1/2.2/2.3 |60 Гц+подшаги, офсайд-гейт,2-компонентная усталость | `config.physics`, `offside.ts`, `fatigue_threshold=0.4/fatigue_max_penalty=0.22` в `gameplay.json` (проверено числом) | ✅ |
| Размеры полей/ворот (2.2 → `match.json`) | канон FIFA:11v11 =105×68, ворота7.32×2.44 | **проверено числом:** `formats["11v11"]` =105×68 /7.32×2.44 — дословно канон | ✅ смысл применён |
| «futsal» в конфиге | FIFA-футзал40×20/3×2; у нас5v5 =75×48 | **решение владельца21.12:** официальные размеры — в канон RULES_AUDIT, аркада — отдельным ruleset, боевые значения — **до этапной миграции** | ✅ не конфликт — статус «этапная миграция» зафиксирован |
| `broadcast21–26` | UEFA Annex E: углы12–15°, offside-16м, бюджет3/6/12+ камер, пресеты FC/eFootball | базовая камера есть (`CameraHint` в контракте, роблокс-клиент); **нормативы/пресеты — нет** | ⏳ смысл → тикет C (§13.3), Roblox-ветка |
| `football_math` | Пуассон/Bayes, смешанные стратегии пенальти (q*≈.39/.22/.39), EPV=L3, «на трекинг не гнаться» | вход Q1/quick-sim + решение по данным (L1 StatsBomb достаточно) | 📋 смысл → кластер B/Q1; решение «не гнаться» зафиксировано |
| `game_analytics` M2 | целевые пороги D1≥32%… [ДОПУЩЕНИЕ D-06] | не в игре (нет релизной воронки) | 📋 → метрики релиза/Волна 7 |
| `2.7` режимы |7 режимов, включая Be a Pro | Be a Pro = профиль FULL_SIM (GUIDE §3) → в плане (§10/Волна 7) | ✅ смысл привязан (не пробел) |
| `2.10` аудио/комментарий | state-machine комментария, крауд-слои | `CommentaryController`, `audio_map` ✓; кричалки — backlog | ✅ частично; backlog — с причиной (контент-этап) |
| `specs` S1–S4/Q1/Q2 | менеджер-цикл, K1–K7, пирамида L0–L5 | тикеты Волны 7 + QA-разделение §7 (A8) | 📋 смысл в плане |
| теневые события/культура/Power/People | договорняки, допинг, тренеры, спонсоры, SCR-регламенты | кластер A → Волна 7 (§10.1) | ⏳ с причиной (нет модуля менеджера) |

###9.2 Смысловые расхождения и устаревания (найдены смысловым сканом)

| # | Слой | Расхождение смысла | Disposition |
|---|---|---|---|
|1|`2.15` константы | per-surface множители стамины/проскальзывания/травмы (§1 таблицы) **в конфиге отсутствуют** (есть только `e5/e_c/mu/…` и погодный `stamina_drain_mult`) | ⏳ тикет: конфиг-добор (P2), причина: доделка к Волне 4/кластеру A |
|2|`2.1` симуляция | P_success σ-модель (skill/fatigue/pressure/morale) не формализована — код резолвит физически | ⏳ P2: уточнить слой/тикет |
|3|`2.12` время | планы «матч 2×2 мин» vs KB «сессия3–5'» | ⏳ P2: зафиксировать единообразно |
|4|`broadcast25–26` | нормативы камер Annex E не отражены | ⏳ тикет C (§13.3) |
|5|`2.13` §6 | «канона антропометрии в базе НЕТ» — заявлено «устарело» | ✅ **сверено23.12 (санкция делегирована агенту): утверждение ВЕРНО** (BodySpec/anthropometry.json нет,2.3/2.4 без антропометрии) → опровержение отклонено; в §6 добавлены якоря R-01/R-02/R-18 |
|6|`specs I1` §3 | иероглифы «媒体-скандал» (опечатка) | ✅ **исправлено23.12** («Медиа-скандал») |
|7|`REGISTER` P-01 | «канона антропометрии нет» — возможно, устарел (сверка с5) | ✅ **сверено23.12:** решения R-01/02/18 есть, реализации нет → задача активна, статус уточнён |
|8|`00_*` README-дерево | дефолты-полир (K=8 подтверждён; «2.1–2.10» vs2.17) | ✅ **исправлено23.12:** диапазоны→2.1–2.20; **K8 в базе не найден → K1–K7 оставлены** (без источника не правим) |
|9|`math07` | EPV/OBSO = L3-трекинг (дорого) — решение «не гнаться» | ✅ решение зафиксировано (не пробел) |
|10|`world10` страны/федерации | не имел явной привязки (пойман §8) | ✅ привязан: кластер A/фоновые лиги → Волна 7 |

**Итог §9:** смысловой скан подтверждает §8 и добавляет **4 тикета содержания** (per-surface, P_success, время, камеры) + **4 правки БЗ №5–8 — применены23.12** (санкция делегирована агенту владельцем:3 исправления +1 подтверждение с уточнением) +1 новую привязку. Смысл «в игре» проверялся числом/механикой (105×68, fatigue0.4/0.22, CameraHint, ruleset-решение21.12), а не совпадением слов.
