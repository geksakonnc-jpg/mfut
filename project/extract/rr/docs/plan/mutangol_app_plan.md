# МУТАНГОЛ — План всего приложения (Roblox → Steam/ПК → мобилки): слои, Студия, дорожная карта, платформа

Версия: 1.0 (итоговый мастер-план; канон). **Ревизия архитектора 2026-12-22:** статус волн (§11), DoD M05 → канон HANDOFF, `schema_meta` 1277, §11/§11a срок Arcade — см. `plan_arch_verdict.md`. **Ревизия Фазы D 2026-12-19:** M12 EventSystem, модуль метрик `core/stats/`, Волна 7 (режим Менеджера + B2B-аналитика) и пробелы структуры — см. `plan_arch_new_plan.md` §3, §11–§12 (этот файл не дублирует: M-номера/фазы там). **База ядра** — управление, физика, FSM, MVP-матч и конфиги ядра — в `mutangol_mvp_controls_plan.md` (§1–8); клиент/графика/UI/Game Feel — в `mutangol_client_plan.md` (§0–9, включая форматы 3v3/5v5/11v11, `rule_set`, `sand_deep`); стартовый статус оркестратора — `HANDOFF.md`. Этот документ описывает **приложение целиком**: слои 1–5, Студию Конфигураторов (M10), клиент и Game Feel (M11), форматы и настраиваемый `MatchRuleSet`, волны реализации 1–6 и маршрутизацию мультиагентной схемы (§11–12), декомпозицию на 11 модулей × 4 фазы, CI и платформенный выбор (TypeScript → Roblox → Steam/мобилки). Числа и формулы НЕ дублируются — источник истины `config/*.json` и база.

---

## 1. Границы: что где

| Документ | Что внутри | Не внутри |
|---|---|---|
| `mutangol_mvp_controls_plan.md` (база) | §0 термины, §1–2 раскладки/действия, §3 физика ядра (мяч, поверхности, персонаж, дриблинг, удар, пас, GK, ИИ 3v3), §4 FSM, §5 приоритет кодинга, §6–7 `Controls.json` и авто-тест, §8.1–8.4 матч, §8.5–8.5г конфиги/архитектура слоёв 1–2/гибрид/декомпозиция | Студия, Meta-Game, Presentation-адаптеры, экраны, выбор платформы, дорожная карта 0–8 (только ссылка) |
| `mutangol_app_plan.md` (этот файл) | 5 слоёв приложения, Студия Конфигураторов, AAA-механики слоёв 3–5, дорожная карта 0–8, 11 модулей M01–M11 × 4 фазы с DoD, CI 4 уровня, выбор TypeScript/roblox-ts/Rojo/Vitest/Vite, 4 правила Roblox, стек, экраны Меню/Лобби/HUD | Числа физики/управления (ссылка на базу и `config/*.json`) |
| `mutangol_client_plan.md` (v0.3) | Инварианты слоя 4 (I1–I6), правки F1–F18, контракт `shared/contracts.ts`, Game Feel, адаптеры платформ, `design_system.json`, DoD C1–C8, §9 форматы 3v3/5v5/11v11, `rule_set`, `sand_deep`, замечания к коду коллеги | Числа физики ядра (ссылка на базу и `config/*.json`) |
| `config/*.json` + `_gen_config.py` | Единственный источник чисел (11 файлов: `Controls`, `physics`, `surfaces`, `player`, `match`, `weather`, `stadiums`, `feature_flags`, `gameplay`, `schema_meta`, `manifest`) | — |
| `mutangol_app_plan.json` | Машиночитаемая сводка этого плана: слои, модули M01–M11 с фазами/DoD, этапы 0–8, CI, стек, `runtime`, экраны (генерируется `_gen_app_plan.py` из этого документа; §9) | — |
| `mutangol_core_spec.json` | Машиночитаемая сводка контрактов ядра (генерируется `_gen_app_plan.py` из `config/*.json` и §8.5г базы; §9) | — |

---

## 2. Пять изолированных слоёв приложения

```
СЛОЙ 5  TUNING & MODDING STUDIO (внешние визуальные конфигураторы)
  └─ Тюнер физики · Конструктор игроков/команд · Редактор стадионов/погоды
     · Редактор раскладок/комбо · Редактор правил v2 · Живой Полигон (M10)
        │ генерирует/валидирует config/*.json + schema_meta.json
СЛОЙ 4  PRESENTATION & PLATFORM ADAPTERS (рендер, звук, UI, ввод)
  └─ InputAdapter (OS → InputFrame) · Interpolator (тик N..N+1 → FPS)
     · Look-Ahead Camera Rig · CosmeticRenderer (скины/ауры/VFX)
СЛОЙ 3  APPLICATION, META-GAME & NETCODE (режимы, менеджер, реплеи, сеть)
  └─ MatchCoordinator (лобби, фазы, стандарты, Replay Recorder/Player)
     · StateHistory (буфер снимков 2 с = 120 тиков для Rollback) · Career/Manager
СЛОЙ 2  STAT & MODIFIER ENGINE (1 раз при спавне матча)
  └─ StatResolver (20 статов + Role + Traits → CachedPlayerPhysics)
     · PresetMixer (Rookie/Standard/Pro + Tempo + Stadium + Weather)
     · V2 Hook Processor (Lunar Gravity, Mutations, Sumo Rules — по флагам)
СЛОЙ 1  DETERMINISTIC CORE (60 Hz, чистый код, без типов движка)
  └─ core/math (Vec3, Mathx, PCG32 RNG) · core/physics (Ball, Magnus, Stick/Slip,
     Capsules/OBB) · core/sim (MatchSim.step, BallFSM, ActionResolver,
     AiController, GkAI) — контракты и физика: база §3–4
```

Зависимости строго сверху вниз: нижние модули ничего не знают о верхних. `core/` не импортирует типов движков: `UnityEngine`, `godot`, `Roblox`, `GameObject`, `BasePart`, `Rigidbody`, `PhysicsServer`, `Time.deltaTime` → 0 совпадений (lint M01).

**Обработчики слоя 1 (детали ядра — в базе):**
- `InputAdapter` — OS-события → `InputFrame` (битмаска, оси −1..1, тик), кольцевой буфер **9 тиков = 0.15 с**, Super Cancel.
- `ActionResolver` — `InputFrame` + `Snapshot` (контекст, `BallState`, таймеры) → `Command` (`action_id`, `strength 0..1`, `dir`, `spin`, `tick`).
- `MatchSim.step(state, cmds, cfg) -> (nextState, events)` — строгий 8-шаговый контракт тика: `input → context → commands → players → ball substeps → contacts/tackles → rules/events → history/clock`.
- `Interpolator`/`Renderer` — prev/curr snapshot + alpha → кадр (движок только рендер/звук/UI/камера; физика движка для мяча/контактов **не** используется).

**Скрытые AAA-механики (в `core/sim`, детали — база §3.6/§3.7/§3.13 и `_ref`):**
1. **First-Touch Directional Trap**: угол между скоростью мяча и стиком определяет проброс на ход без потери темпа или гашение с разворотом корпуса; параметры `player.first_touch` (45°/120°, push ×1.05).
2. **Мультипликативная ошибка**: `σ_final = σ_base(stat) × M_weak_foot × M_duel_balance × M_body_angle × M_fatigue`; параметры `player.error_model`.
3. **Анти-пинбол**: `rehit_lock = 8 тиков` (0.133 с) после рикошета + микро-импульс выталкивания мяча из скопления ≥ 3 капсул (в `core/physics`, отдельно от `rehit_cooldown_ticks 12` подката).
4. **Проактивный ИИ и тактики D-pad**: генератор открываний в свободные коридоры, забегания по `pass.one_two` (окно 2.5 с), динамический сдвиг UV-якорей при смене менталитета, командном прессинге (`tactic.team_press`), смене флангов (`tactic.switch_flanks`).
5. **Look-Ahead Camera Rig** (слой 4, не ядро): фокус 60% мяч + 25% вектор скорости мяча + 15% самый открытый партнёр в атаке.

**«Спящие» хуки (`feature_flags.json`, все `false` в MVP):** `enable_mutations`, `enable_lunar_events`, `enable_sumo_mode`, `enable_monetization`, `enable_cosmetics`; косметика (`skinId, bootsId, auraId, celebrationId, ballSkinId`) — только рендер; мутации 5 слотов × 1–3; «Луна-свиток» ≤ 1/матч и запрет в последние 30 с.

---

## 3. Студия Конфигураторов (Tuning & Modding Studio, M10)

Автономное Web-приложение (Vite + TypeScript + HTML5 Canvas) поверх тех же `config/*.json` и `schema_meta.json`, без запуска Roblox Studio.

| Модуль | Что умеет | Источник/контроль |
|---|---|---|
| Тюнер физики и пресетов | ползунки аэродинамики, 11 поверхностей, порогов STUMBLE/knockdown, подкатов, пресетов Rookie/Standard/Pro; живые графики разгона 0–30 м и дуги Магнуса; подсветка выхода за Hard Caps | `physics.json`, `surfaces.json`, `gameplay.json`; `schema_meta.fields.*.range` |
| Конструктор игроков и команд | 20 статов (1–99), выбор из 6 ролей, до 3 traits, рабочая нога, слоты мутаций; пересчёт в реальные м/с, градусы разброса, время реакции | `player.json`, `gameplay.stat_scaling`, `roles_and_traits` |
| Редактор стадионов и погоды | габариты поля/ворот, `boundary_mode` (classic_lines/arena_boards/sumo_ring), покрытие, ветер/погода; 2D-схема адаптации зон ИИ | `stadiums.json`, `weather.json`, `ai_adaptation` |
| Редактор раскладок и комбо | визуальный биндинг кнопок, тайминги hold/double-tap, встроенный валидатор конфликтов в реальном времени | `Controls.json`, `_check_dup.check_dups`/Vitest |
| Редактор правил и режимов v2 | регламент матча, форматы 3v3/5v5/11v11, `rule_set` (лимит паса GK, 4 с, запрет подкатов, стенка, офсайд, борты), фолы, «Лунный час», «Сумо-футбол» | `feature_flags.json`, `gameplay.v2_modes`, `set_pieces.v2_modifiers`, `match.formats`, `match.rule_set` |
| Живой Полигон | запуск `MatchSim` внутри Студии: тестовые удары, прогон 100 симуляций, Diff/A-B пресетов, Hot-Reload в клиент | `core/` как библиотека (M01–M09) |

**Жёсткая приёмка (DoD):** Студия не сохраняет значения вне критических лимитов `schema_meta.json` (`range`/`enum`) и конфликтующие раскладки в одном контексте; изменение `grass_wet.mu` или `curve` в UI мгновенно перестраивает траекторию тестового удара в окне предпросмотра без перезапуска.

---

## 4. Дорожная карта разработки (Этапы 0–8)

Этапы 0–6 — MVP-ядро (критерии — также в базе §5); 7 — Студия; 8 — матчевый цикл, Менеджер, v2. Ниже — расширенная DoD-таблица.

| Этап | Модули и задачи | Критерий готовности (DoD) |
|---|---|---|
| 0. Фундамент и метаданные | Синхронизация конфигов, `config/schema_meta.json` (подсказки/диапазоны), **TS-проект: `package.json`, `tsconfig.json` (strict), Vitest, roblox-ts + Rojo**, `Vec3`, `Mathx`, **PCG32 RNG**, примитивы геометрии, загрузчик конфигов с `cfgHash` | 0 конфликтов в `Controls.json`; unit-тесты математики и RNG 100% |
| 1. Физика мяча и поля | `stepBall` (Symplectic Euler, подшаги), Cd(Re), Магнус, knuckleball, Stick/Slip (11 поверхностей), сон мяча, коллайдеры поля и ворот (4 сферы-стыка крестовины) | Golden 28 м/с 10° (R 27.334, H 1.205, T 0.991); 100k тиков фаззинга без туннелирования/NaN |
| 2. Локомоция и Stat Engine | Движение (walk/jog/run/sprint), торможение с фазой гашения инерции, `omega_max(v)`, стамина, `StatResolver` (20 статов + роли + traits), `PresetMixer` | Спринт 0–30 м t30 ∈ [4.81, 5.11] с (канон HANDOFF); ощутимая разница инерции и магнита Rookie vs Pro |
| 3. Ввод, BallFSM и атака | `InputAdapter` (буфер 9 тиков, Super Cancel), BallFSM (5 состояний + guard), все пасы и удары, Assisted Pass + магнит приёма, контекстный приём по углу стика, Shot Aim Assist + Elevation Solver, `σ_final` | Прототип «Арена 1v0/2v0»: пасы на ход с упреждением, кручёные удары в девятку, приём на ход |
| 4. Дриблинг, финты и борьба | Шаговый дриблинг с окном перехвата, `shield`, `knock_on`, ложные замахи, финты (RS / C+DIR), столкновения игрок–игрок (`M_eff`, STUMBLE, knockdown), анти-пинбол (`rehit_lock 8`) | Защитник выбивает мяч в окне между касаниями; силовой игрок укрывает мяч корпусом |
| 5. Защита, подкаты и судейство | Жокей (contain), плечо, отбор стоя (cone), подкат (slide/hard_slide, recovery, быстрый подъём), фолы (grace 6 тиков, преимущество 2.5 с, штрафной, пенальти) | Подкат в мяч продолжает игру; подкат сзади в ноги ставит стандарт и отводит соперников за R_safe |
| 6. Вратарь и ИИ 3v3 | `GkAI` (биссектриса, прогноз 45 шагов, матрица сейвов, catch vs parry в сторону углового, выход 1v1, игра на выходах), `AiController` (chaser/cover/marker, генератор открываний, стеночка 1-2, Separation Force, тактики D-pad) | 100 авто-матчей Bot 3v3 vs Bot 3v3 без сбоев, адекватный % сейвов и командная игра |
| 7. Студия Конфигураторов (v1) | 5 модулей Студии поверх `config/*.json` и `schema_meta.json`, подключение `MatchSim` в «Живой Полигон», A/B пресетов, Hot-Reload | Любой параметр физики/стата/поля настраивается через UI и тестируется на полигоне без правки кода |
| 8. Матчевый цикл, Менеджер и v2 | Полный цикл (2×3 мин, стандарты, стенка, паненка, реплеи, буфер снимков rollback), стадионы (`arena_boards`, `full_11v11`), погода, Карьера/Менеджер (компоненты — трансферы/зарплаты/развитие/ИИ-менеджеры/экраны/сюжеты — декомпозируются тикетами по `plan_arch_kb_coverage.md` при старте этапа; Волна 7), активация `feature_flags` («Лунный час», «Сумо-футбол», 5 слотов мутаций, косметика) | Полноценное приложение с карьерой, реплеями, сетевым заделом и режимами v2 поверх единого ядра |

**Соответствие этапам:** этап 0 = M01+M02, 1 = M03, 2 = M04+M05, 3 = M05+M06, 4 = M05+M07, 5 = M07, 6 = M08, 7 = M10, 8 = M09+M11.

---

## 5. Декомпозиция на 11 модулей и 4 фазы (границы, контракты, DoD)

Граф зависимостей направленный сверху вниз; нижние модули ничего не знают о верхних.

```
ФАЗА 4  M10 Studio, M11 Meta-Game/Career/V2 + клиент
ФАЗА 3  M07 Defense/Tackle/Referee, M08 GK & Team AI, M09 MatchCoordinator & Replay
ФАЗА 2  M04 Stat & Preset Engine, M05 Locomotion & Dribbling, M06 Input Resolver & Attack
ФАЗА 1  M01 Math/RNG/Geometry, M02 Config Loader/Validator, M03 Ball & World Physics
```

| Модуль | Ответственность / контракт | Жёсткая приёмка (DoD) |
|---|---|---|
| **M01** `core/math` + `core/geometry` | `Vec3`, `Mathx`, `Rng` (**PCG32**, u32 через `Math.imul`; Mulberry32), `Sphere/Capsule/Aabb/Obb/Plane`, `contactSphere*` | lint-изоляция движков = 0 + lint запрещённых конструкций (BigInt/Set-Map/RegExp) = 0; `Rng(seed=1)` первые 10 `uint32` побитово = `tests/golden/rng_pcg32.json`; выталкивание сферы из центра OBB за 1 вызов по оси минимального перекрытия; погрешность глубины/нормали ≤ 1e-5 |
| **M02** `core/config` | `ConfigLoader.load(jsonBundle) -> Result<ImmutableConfig, ValidationError[]>`; 11 файлов; градусы→радианы, секунды→тики (×60); `cfgHash`; выбор `match.formats[formatId]` + `match.rule_set` → `MatchRuleSet` | `player._reference_defaults`; `_check_dup.py` — относительные пути + единый `ALLOW`; `schema_meta.json` — 1277 полей (0 непокрытых; ред. 22.12 — ранее устаревшее 1035); CI-тест конфликтов = 0 для 6 комбинаций; изменение 1 значения меняет `cfg_hash` (`manifest.json`); отрицательная масса/неизвестный `surfaceId`/стат вне 1–99/неизвестный `formatId` → `ValidationError` до старта |
| **M03** `core/physics` | `PhysicsWorld.stepBall(ballState, world, dt, rng) -> BallState` | golden 28 м/с 10°: R 27.334±0.05, H 1.205±0.01, T 0.991 с (тик 59±1); знак Магнуса: `v=(+1,0,0)`, `ω=(0,+1,0)` → `a` строго по −Z; 1000 выстрелов в крестовину (4 сферы R=0.06) — 0 застреваний/пролётов; 100k тиков фаззинга в `arena_boards` (≤36 м/с) — 0 NaN/Inf, `pos.y ≥ R−1e-4` |
| **M04** `stats/` | `StatResolver.bakePlayerProfile(playerSpec, controlPreset, tempo, stadium, weather, featureFlags) -> CachedPlayerPhysics` | в `MatchSim.step` нет `S(X)^1.25` (только кэш); статы 99 + speedster + arcade_rush → `v_max ≤ 9.3`, `damping ≤ 0.96`; в `pro` `dribble_magnet_force ≡ 0.0 Н` независимо от `dribbling`; профиль не зависит от `formatId`/`rule_set` (форматы — только M08/M09) |
| **M05** `core/sim/locomotion` | `Locomotion.stepPlayer(player, moveInput, ball, cfg) -> (PlayerState, BallImpulse?)` | спринт 30 м с места: `t30` ∈ [4.81, 5.11] с, `reach90` ∈ [2.96, 3.26] с (стат 75; **решение архитектора, HANDOFF** — заменяет прежние 4.6/3.15); разворот 180° ≈ 0.333 с гашения инерции; мяч в спринте в `loose/in_flight` 0.9–1.2 м впереди, при `dist > 1.65 м` владение сбрасывается |
| **M06** `input/` + `core/sim/attack` | `ActionResolver.resolve(inputBuffer, snapshot) -> Command[]`; `AttackExecutor.execute(cmd, player, ball, team, rng)` | during `in_flight.pass/shot` атака остаётся `with_ball` до касания соперника/`loose` (принимающий может `shot.volley`); Elevation Solver: 100 ударов 18 м, charge 0.85, finishing 95 → 1.65≤y≤1.90 (≥90%), charge 1.0 → y>2.0 (≥70%); клавиатура `Z+DIR`: гистерезис — `drib.shield` при v < 1.1 м/с, `drib.close` при v > 1.5 м/с (в [1.1, 1.5] сохраняется текущее действие) |
| **M07** `core/sim/defense` | `DefenseSystem.step(players, ball, cmds, ruleSet) -> (Players', Ball', MatchEvents[])`; `ruleSet.forbidSlideTackles`/`autoForbidSlideOnHard` (surface `concrete`/`wood`) → `def.slide` = стоячий блок; `freeKickWallAllowed` | подкат в мяч ≤6 тиков до ног — 0 фолов на 50 сценариев; подкат сзади (cos>0.65) в ноги без мяча — фол в 100%, окно преимущества 2.5 с, штрафной/пенальти; 4 капсулы вокруг мяча — выход из скопления ≤15 тиков (0.25 с); на `wood`/`concrete` при `autoForbidSlideOnHard` подкат не создаёт `tackle_slide` и 0 фолов-подкатов |
| **M08** `core/sim/ai` | `GkAI` + `AiController.produceCommands(matchState, teamId, cfg) -> Command[]`; якоря из `match.formats[formatId].formation_uv` (3v3/5v5/11v11), `R_support`/`R_sep` из `ai_adaptation`; `gk_backpass`/`gk_can_catch_backpass` учитываются GK-логикой | сложность easy/normal/hard меняет только `decision_ticks` и `error_mult` (физика бота неизменна); GK не прыгает, если прогноз мимо (`|hitZ|>half_width+0.45` или `hitY>height+0.45`); parry в 100% в сторону ближайшего углового; 100 полных Bot vs Bot без зависаний для 3v3, 5v5 и 11v11, средняя дистанция союзников в атаке >4.0 м (3v3) |
| **M09** `core/sim/match` + `replay/` | `MatchSim.step(state, cmds, cfg) -> (nextState, events)` (8-шаговый тик); `ReplayPlayer.verify(replayFile) -> bool`; `StateHistory`; `MatchRuleSet` (геометрия из `format`, без магических `30/20/2.5/2.0`); офсайд (11v11, `offside_enabled`), таймер стандарта/GK (`restart_timeout_sec`, `turnover_on_timeout`), лимит паса GK (`gk_backpass_limit`), `board_over_top_rule`, `allow_draws`, `accumulated_fouls_limit` | запись 10 000 тиков со случайным вводом воспроизводится с нуля с тем же финальным хэшем `MatchState`; откат на 15 тиков через `StateHistory`, инъекция запоздалой команды и догон = непрерывному выполнению, за <2.0 мс; в `dead` ни один защитник не пересекает `R_safe` (3v3 5.6 м, 5v5 6.7 м, 11v11 9.15 м); p99 `step` ≤ 0.3 мс/тик; в 3v3 с дефолтным `rule_set` все ограничения выключены (0 изменений относительно v0.3); офсайд срабатывает только в 11v11; при `turnover_on_timeout` задержка > 4 с отдаёт мяч сопернику; 6-й командный фол в футзале → дабл-пенальти 10 м без стенки |
| **M10** `studio/` | 5 модулей поверх `config/*.json` + `schema_meta.json`; ядро M01–M09 как библиотека для Полигона | Студия не сохраняет значения вне `range`/`enum` и конфликтующие раскладки; изменение `grass_wet.mu`/`curve` мгновенно перестраивает траекторию без перезапуска |
| **M11** `meta/` + `client/` | Экраны (Меню/Лобби/HUD/Кинотеатр), Look-Ahead Camera Rig, интерполятор, Карьера/Менеджер, `feature_flags` v2, Hot-Reload F5 | «Лунный час» (`gravity × 0.35`) адаптирует навесы; «Сумо-футбол»: фолы/нокдауны отключены, выталкивание за круг → штраф 5 с; рейтинг `lock_control_preset: "pro"` переводит всех на Pro; «Луна-свиток» ≤1/матч и не позднее 30 с до конца |

---

## 6. Сводная матрица контроля качества (CI/CD)

Ни один этап не закрывается без прохождения пайплайна.

| Уровень | Что проверяется | Требование |
|---|---|---|
| 1 Unit & Math | векторы, геометрия, **PCG32**, lint-изоляция `core/` + запрещённые конструкции (BigInt/Set-Map/RegExp) | 100% unit-тестов |
| 2 Config & Controls | `cfgHash` (`manifest.json`), `schema_meta`-покрытие, `_check_dup.check_dups` для 6 комбинаций | 0 конфликтов, `manifest_ok True` |
| 3 Physics Golden | golden 28 м/с 10°, знак Магнуса, Stick/Slip, 100k фаззинга | 0 NaN/туннелей, все допуски |
| 4 Simulation & AI | 100 авто-матчей Bot vs Bot, побитовый реплей, скорость `MatchSim.step` | p99 ≤ 0.3 мс/тик, хэши совпадают |

---

## 7. Выбор языка и платформа: TypeScript → Roblox → Steam/мобилки

**Решение закрыто: TypeScript (strict).** Один код ядра M01–M09 для Roblox (транспиляция `roblox-ts` → Luau), браузерной Студии M10 (Vite + Canvas без запуска Roblox Studio) и Steam/мобилок (вариант А: Web-клиент **Babylon.js / Three.js / PlayCanvas** + Electron/Tauri/Capacitor; вариант Б: порт в Unity/C#/Godot ≈ 2 дня на ~1500 строк TS-ядра).

| Причина | Детали |
|---|---|
| roblox-ts → Luau | строгий TS компилируется в чистый оптимизированный Luau; ядро пишется один раз |
| Студия M10 в браузере | тот же TS-код без правок в Vite/React/Canvas; Полигон и golden за миллисекунды на ПК |
| Steam (ПК) и мобилки | вариант А — Web-клиент + Electron/Tauri (Steam) / Capacitor (iOS/Android); вариант Б — ближайший к C# порт ~1500 строк |

**4 правила Roblox, заложенные в ядро:**
1. **Никаких BigInt и u64**: Luau `number` = double; RNG — **PCG32** (u32 через `Math.imul`, Luau `bit32`), альтернатива Mulberry32/Xoroshiro128; `SplitMix64` исключён. Тики `u32` (≈2.2 года при 60 Гц).
2. **Без `Set`/`Map` со сложными ключами и `RegExp`** в `core/`: массивы + `Record<string, T>` / числовые ID; простая строковая логика (таблицы Luau).
3. **Физика движка Roblox для мяча не используется**: PGS не детерминирован, зависит от `NetworkOwnership`/пинга, плохо дружит с Магнусом; мяч — визуальный `Part` (`Anchored = true`, `CanCollide = false`), позиция каждый кадр из `Interpolator` (`CFrame`).
4. **Клиент-сервер**: `MatchSim.step` крутится на сервере (или локально в Studio), клиенты шлют только компактный `InputFrame` (битмаска кнопок + вектор стика) — без читерства со скоростью/ударами. `StateHistory` 120 тиков — rollback/реплеи.

**Стек:** TypeScript `strict: true`, 0 сторонних зависимостей в `core/` · `roblox-ts` + `Rojo` · `Vitest` (golden ~0.2 с) · `Vite + TS + HTML5 Canvas` (Студия). Пакеты: `core/` (math, physics, sim, input, replay, config), `stats/`, `roblox/` (Rojo-адаптер: Heartbeat + accumulator, InputBegan/Ended → InputFrame, Part-мяч), `studio/` (Vite), `tools/genConfig.ts` (перенос `_gen_config.py`), `tests/golden/`.

**Первый практический шаг (при переходе в реализацию):** TS-проект (`package.json`, `tsconfig.json`, Vitest, roblox-ts/Rojo-заготовка) + **M01** (`Vec3`, `Mathx`, PCG32/Mulberry32, примитивы) + **M02** (`ConfigLoader`, `cfgHash`, `schema_meta`-валидация) + **M03** (`stepBall`, Symplectic Euler, Магнус, Stick/Slip) + golden 28 м/с 10° (R 27.334, H 1.205, T 0.991). `_gen_config.py` остаётся источником JSON до появления `tools/genConfig.ts`.

**Параметры платформы (в `mutangol_app_plan.json`):** `runtime{platform roblox_ts, language typescript_strict, rng pcg32_u32, robots [roblox-ts, rojo, vitest, vite_studio], core_no_bigint, core_no_engine_physics, server_authoritative}`, `builds{roblox, steam_pc, mobile}`, `stacks{...}`.

---

## 8. Пользовательские экраны приложения

- **Главное меню:** Быстрый матч (3v3 / 11v11, PvE / локальный PvP), Карьера / Менеджер, Режимы МУТАНГОЛ (Арена с бортами, Лунный час, Сумо-футбол), Тренировка и Полигон (с дебаг-векторами), Кинотеатр повторов, кнопка запуска Студии Конфигураторов.
- **Предматчевое лобби:** команды, **формат (3v3 / 5v5 / 11v11)**, схемы и роли, раскладка (Standard / Alternative), пресет управления (Rookie / Standard / Pro; `lock_control_preset`), стадион, покрытие (включая `sand_deep`), погода, темп матча, **тонкие правила `rule_set`** (по умолчанию выключены; чекбоксы для футзала/улицы/пляжа).
- **Игровой HUD:** кольцо выносливости и шкала заряда (зона пережатия `chargeRatio > safe_charge_cap`) у ног активного игрока, маркер адресата паса (Target Lock; скрыт при `control_preset = "pro"`), индикатор активной тактики D-pad, табло счёта/чистого времени (без интерполяции), баннер события, панель стандарта (`set.*` + substate), активное событие v2; см. `mutangol_client_plan.md` §3.

---

## 9. Машиночитаемая сводка

- `mutangol_app_plan.json` — слои, модули M01–M11 с фазами/зависимостями/DoD, этапы 0–8, CI, стек, `runtime`, экраны, DoD на серверную авторитетность.
- `mutangol_core_spec.json` — контракты и допуски ядра (для `core/`): векторы, RNG, физика, golden, лимиты платформы (BigInt/Set/RegExp), `cfgHash`.
- Источник чисел — `config/*.json`; генератор — `_gen_config.py`; этот план чисел не дублирует.

---

## 10. Форматы 3v3 / 5v5 / 11v11 и `MatchRuleSet` (сводка v1.0; детали и таблицы — `mutangol_client_plan.md` §9)

| Формат | Полевые + GK | Поле, м | Ворота, м | Штрафная, м | Точка пенальти | Офсайд | `R_safe` |
|---|---|---|---|---|---|---|---|
| `3v3` (MVP) | 3 + 1 | 60 × 40 | 5.0 × 2.0 | 12 × 8 | 9.0 | выкл | 5.6 м |
| `5v5` (зал/арена) | 5 + 1 | 75 × 48 | 5.0 × 2.0 | 14 × 10 | 10.0 | выкл | 6.7 м |
| `11v11` | 11 + 1 | 105 × 68 | 7.32 × 2.44 | 16.5 × 40.3 | 11.0 | **вкл** | 9.15 м |

- `match.formats.*` — `outfield_players`, `total_per_team`, `field`, `goal`, `penalty_box`, `penalty_spot`, `offside`, `formation_uv` (якоря GK/DEF/MID/FWD в UV), `ball_preset`, `default_rule_set`. `match.field/goal/penalty_box/team_size` = алиасы `3v3`; `goal_option_11v11`/`penalty_area_11v11` оставлены как справочные.
- `match.rule_set.*` — тонкие правила, **по умолчанию выключены** (аркадный 3v3 не душим): `offside_enabled`, `gk_backpass_limit`, `gk_can_catch_backpass`, `restart_timeout_sec`, `turnover_on_timeout`, `forbid_slide_tackles`, `auto_forbid_slide_on_hard`, `free_kick_wall_allowed`, `board_over_top_rule`, `allow_draws`, `accumulated_fouls_limit`. Включаются в лобби и Студии M10 (чекбоксы/ползунки из `schema_meta.json`).
- `surfaces.json`: +`sand_deep` (e5 0.35, a_roll 2.8); `physics.json.ball_presets.futsal_low_bounce` (e5 × 0.70); `stadiums.json`: +`futsal_5v5`, `street_5v5`, `beach_3v3`; `full_11v11`/`arena_boards`/`mvp_60x40_classic`/`sumo_ring` — как были.
- Код: `MatchSim`/`DefenseSystem` не содержат магических `30.0/20.0/2.5/2.0`; геометрия и правила — из `MatchRuleSet`. Правки к предложенному коду коллеги — `mutangol_client_plan.md` §9.7 (12 пунктов: капсулы 0.32 + `dt`, `standing ±37.5°`, `recovery 33`, канонические события, сброс `gkBackpassCount`, порядок 8 шагов, `loose→free`, xG вне ядра, `isOvercharged`/`assistTargetId`, `activeFoot`, hitstop без догона, офсайд только 11v11, `futsal_low_bounce`).
- Game Feel (поправки к §4 клиентского ТЗ): hitstop **40–90 мс** (`timeScale = 0`), догон 1.15× запрещён; Squash 0.10–0.28 по нормали контакта, затухание 80 мс; FOV-кик ≤ 6° при заряде.

## 11. Волны реализации 1–6 (мультиагентный пайплайн)

| Волна | Агенты и задачи | Gate / DoD |
|---|---|---|
| 1. Контракты и UI | Техлид: `package.json`, `tsconfig` strict, `shared/contracts.ts`, `lint:core.mjs`; UI: `design_system.json`, макеты HUD/Меню/Лобби | `typecheck` и `lint:core` зелёные; `contracts.ts` заморожен |
| 2. Физика и 3D-полигон | Core: M01–M03; Client: `PolygonScene.ts`, `SnapshotBuffer`, `LookAheadRig` | golden 28 м/с 10° (R 27.334, H 1.205, T 0.991), знак Магнуса, 100k фаззинга |
| 3. Локомоция, атака, HUD | Core: M04–M06; Client+UI: `JuiceController`, `MatchHUD.tsx`, кольца/шкалы, ввод клавиатура/геймпад | играбельный полигон: спринт с инерцией, пас на ход с магнитом, кручёный удар |
| 4. Защита, ИИ, режимы | Core: M07–M09 (`MatchRuleSet`, форматы 3v3/5v5/11v11, офсайд 11v11, таймеры, лимит паса GK); Client: `HighlightRecorder`, анимации сейвов/подкатов, звук | 100 авто-матчей Bot vs Bot, побитовый реплей, p99 ≤ 0.3 мс/тик |
| 5. Студия, QA, Roblox | M10 (`StudioApp`, `StudioUI.tsx`, валидация `schema_meta`, формат/`rule_set`/`sand_deep`, Живой Полигон) + **Roblox Arcade** (roblox-ts/Rojo, `arcade`-профиль, `RobloxUI`, переключатель Arcade↔Full — по §11a: отдельная ветка **после Gate 2 параллельно Волне 3**, не «в составе Волны 5»); QA | CI 1–4 зелёные; ползунок мгновенно меняет траекторию; **Arcade — независимая ветка после Gate 2**, CCU замер через 2 недели |
| 6. Версия v2 | `feature_flags`: «Лунный час», «Сумо-футбол», 5 слотов мутаций, косметика, «Луна-свиток» | v2 поверх единого ядра, рейтинг `lock_control_preset: "pro"` |

**Статус (ред. архитектора 22.12):** Волны **1–3 и 5 закрыты** (Gate 1/3/5, 144 теста — канон статуса `HANDOFF.md`); **следующая — Волна 4 (M07–M09)**; Волна 6 (v2) не начата; активный тикет демо (`SPEC_DEMO_ARCADE.md`). Матрица кода — HANDOFF; архитектура/конфиги/контракт спроектированы (см. ревизию в шапке). **Дополнения Фазы D (2026-12-19, см. `plan_arch_new_plan.md`):** M12 EventSystem (§3), модуль статистики `core/stats/` и Волна 7 «Менеджер + B2B» (§11), пробелы структуры к закрытию — event bus, конфиги ball_registry/attributes/stats, data/-слой, Q1-раннер (§12).

---

## 11a. Roblox Arcade + Sim: два независимых продукта на одном ядре (сразу после Gate 2)

**Позиция в плане:** после Gate 2 — **параллельно** две ветки на одном `core/**`:
- **MUTANGOL SIM (PC/Steam)** — полный симулятор: Волны 3–6 (M04–M11).
- **MUTANGOL ARCADE (Roblox)** — воронка для молодой аудитории: 3v3 на 60×40, 3 кнопки + стик, 2×2 мин, косметика.
Общее: `core/**`, `stats/**`, `shared/contracts.ts`, `config/{physics,surfaces,match,...}.json`. Разное: ввод (`profile`), UI, presentation, платформа. Обе ветки **независимы**: правки Arcade не трогают Sim-волны и наоборот — только через `ConfigLoader` и профили.

**Конфигуратор с переключателем «Arcade ↔ Full» (обязателен и в Roblox):**
- Переменная-переключатель: `mode: "arcade" | "full"` + `profile: "arcade" | "standard" | "alternative"` в `ConfigLoader` (`Config::forMode(mode)`).
- В режиме **arcade** отдельные вещи выносятся из Full: 3–4 авто-финта, 3 удара (normal/finesse/chip), 3 паса (ground/through/lofted), авто-пас/удар (assist max), упрощённая камера/UI, 2×2 мин.
- **Обратно (arcade → full)** ничего не ломается: профиль `standard`/`alternative` и все 10+ ударов / 12 пасов / 20+ финтов остаются доступными — переключатель только выбирает подмножество и раскладку.
- **Roblox-версия конфигуратора**: `StudioUI.tsx` + Roblox-аналог (меню/лобби): переключатель `Arcade/Full`, чекбоксы выноса отдельных механик (например, «без подкатов», «без кручёных», «только 3 кнопки»), применение через `ConfigLoader` без пересборки `cfg_hash` (runtime-override пишет подмножество в `mode_overrides`, не в `config/*.json`).

**Стратегия**: «упрощённый вход, полное ядро на будущее». `core/**` — общее ядро, НЕ упрощаем/НЕ переписываем.
- `core/**` — ядро физики (Magnus, Stick/Slip, 12 поверхностей) — «вау» на фоне аркад.
- `Controls.json` → новый профиль `arcade` (3 кнопки + стик, авто-пас/удар, 3–4 авто-финта) — вносится в `_gen_config.py` при старте тикета Arcade (после Gate 2).
- `presentation/**` → отдельный `RobloxUI` (мобильная раскладка, авто-прицел), `roblox/**` → `roblox-ts` + Rojo, `out/` для Luau, `src/{client,server,shared}`; установить `rojo` + `roblox-ts` (сейчас `build:roblox` — блокер среды).
- Монетизация: только косметика (`ball_skin`, `aura`, `trail`, `celebration`), НЕ pay-to-win (`enable_monetization` — `False` до тикета Arcade).
- Цель: воронка «дети → симулятор» через 2–3 года. Метрика: CCU > 1K через 2 недели после запуска → развивать; < 100 → закрыть.

**Тикет «Roblox Arcade MVP» (после Gate 2, ~2 недели, параллельно Sim-волне 3):** 3v3 на 60×40, 3 кнопки + стик, авто-пас/удар, `RobloxUI`, `roblox/**` (roblox-ts + Rojo), косметика, **переключатель Arcade/Full** в лобби Roblox; замер CCU через 2 недели.

**Заготовка профиля (вносится при старте тикета Arcade):**
```json
"profiles": {
  "standard": {}, "alternative": {},
  "arcade": {
    "mobile": {"move": "LS", "pass": "BTN_A", "shoot": "BTN_B", "tackle": "BTN_X", "sprint": "BTN_Y:hold", "feint": "SWIPE_DIR"},
    "gamepad": {"move": "LS", "pass": "A", "shoot": "X", "tackle": "B", "sprint": "RB:hold", "feint": "RS_DIR"}
  }
}
```
`arcade` — отдельный профиль с другими `actionId`; `check_dups` сравнивает внутри профиля — разные профили не конфликтуют. **Не делать сейчас:** не упрощать `core/**`, не добавлять `arcade` в `Controls.json` до Gate 2, не переписывать `stepBall.ts` под мобильный, не включать `enable_monetization`, не запускать Roblox до Gate 2.

---

## 12. Экономия токенов и маршрутизация мультиагентной схемы (DeepSeek Harness / OpenCode + RelayModels)

Стартовый статус для оркестратора — `HANDOFF.md` (шаблон, перезаписывается в конце каждой волны, **≤ 40 строк**).

| Роль | Модель (по цене/качеству) | Зона ответственности | Запрещено |
|---|---|---|---|
| Архитектор / Оркестратор | `qwen3.8-max` (0.3x) или `deepseek-v4-pro` (0.6x) | Декомпозиция на атомарные тикеты, ведение `HANDOFF.md`, приёмка волн, `/new` между этапами | Читать целиком `schema_meta.json` (291 КБ) и `Controls.json` (72 КБ) |
| Техлид | `qwen3.8-max` (0.3x) | Владение `shared/contracts.ts`, `package.json`, `tsconfig*`, ревью diff-ов, CI (`vitest`, `lint:core`, `typecheck`) | Верстка UI; дублирование числовых констант в TS |
| Core-субагент | `deepseek-v4.1-flash` (0.19x) или `qwen3.7-plus` (0.1x) | `core/**`, `stats/**`, `tests/**` строго по сигнатурам `shared/contracts.ts` | Менять `shared/contracts.ts`; импортировать Three.js/Roblox/DOM |
| Client/Graphics-субагент | `deepseek-v4.1-flash` (0.19x) | `presentation/**` (камера, Hitstop, Squash & Stretch), `client/polygon/**`, `roblox/**` | Считать физику мяча, голы или фолы на клиенте |
| UI/Граф-дизайнер | `deepseek-v4.1-flash` (0.19x) или `mimo-v2.5` (0.05x) | `client/ui/**` (`MatchHUD.tsx`, `StudioUI.tsx`) строго по токенам `assets/design_system.json` | Лезть в `core/` и `presentation/`; свои цвета/шрифты |

**Железные правила против раздувания контекста:**

1. `config/schema_meta.json` и `config/Controls.json` субагентам читать целиком **запрещено** — только срез типов `shared/contracts.ts` и маленькие `physics.json`, `surfaces.json`, `match.json`, `gameplay.json` (точечно `grep`/`read`).
2. Атомарность: 1 тикет = 1–2 файла; на входе — `shared/contracts.ts` + целевой файл; никаких «перепиши весь проект».
3. После закрытия волны и зелёного CI Архитектор обновляет `HANDOFF.md` (что готово, `cfg_hash`, следующая задача) и открывает `/new`, не таща историю.
4. Автофильтр до ревью: `npm run lint:core && npm run typecheck && npm test`; упал тест — ошибка сразу субагенту, без траты токенов Техлида.

**Волны сборки (MVP — 5 волн, v2 — 6-я):**

| Волна | Содержание | Gate |
|---|---|---|
| 1. Контракты и дизайн-система | Техлид: каркас (`package.json`, `tsconfig.json`, `tsconfig.roblox.json`, `default.project.json`, `tools/lintCore.mjs`), заморозка `shared/contracts.ts`; UI: `assets/design_system.json`, `MatchHUD.tsx`, `StudioUI.tsx` на мок-данных | `typecheck` + `lint:core` = 0 → `HANDOFF.md` → `/new` |
| 2. Физика ядра и 3D-полигон (параллельно) | Core: `core/math/{vec3.ts, rng.ts}`, `core/config/ConfigLoader.ts`, `core/physics/stepBall.ts` (Symplectic Euler kick-first, Магнус, Stick/Slip 12 поверхностей включая `sand_deep`, 4 сферы-стыка), `tests/m03.golden.test.ts`; Client: `presentation/{SnapshotBuffer.ts, LookAheadRig.ts, JuiceController.ts}`, `client/polygon/PolygonScene.ts` | `npm test`: golden 28 м/с 10° (R 27.334, H 1.205, тик 59) + знак Магнуса |
| 3. Статы, локомоция, атака, живой клиент | Core: `stats/StatResolver.ts`, `core/sim/Locomotion.ts`, `core/input/ActionResolver.ts` (буфер 9 тиков, гистерезис Z+DIR [1.1, 1.5]), `core/sim/AttackSystem.ts` (Assisted Pass + Elevation Solver); Client: `client/input/BrowserInputAdapter.ts`, `client/App.tsx` | `npm run dev`: полигон — спринт с инерцией, пас на ход, кручёный удар, живой HUD |
| 4. Защита, вратарь, ИИ, форматы | Core: `core/sim/DefenseSystem.ts`, `core/sim/AiSystem.ts`, `core/sim/MatchSim.ts` (8-шаговый тик, `StateHistory` rollback, форматы 3v3/5v5/11v11, офсайд 11v11, таймер 4 с, лимит паса GK); Техлид: `tests/full_match.sim.test.ts` (детерминизм 300 тиков, откат на 15 тиков) | матч с ботами без NaN/зависаний, p99 `step` ≤ 0.3 мс |
| 5. Студия, Roblox, v2 | Client+UI: `studio/StudioApp.ts` + `StudioUI.tsx` (валидация `schema_meta`, переключатель форматов, чекбоксы `MatchRuleSet`); `roblox/server/main.server.ts`, `roblox/client/main.client.ts`, `npm run build:roblox`; v2: `feature_flags.json` («Лунный час», «Сумо-футбол», мутации) | CI 1–4 зелёные; `build:roblox`; v2 поверх единого ядра |

**Первый промпт Оркестратору (Волна 1):** «Прочитай `HANDOFF.md` и `mutangol_app_plan.md` §5, §11, §12; разверни Волну 1: Техлид — каркас + `shared/contracts.ts` по `mutangol_client_plan.md` §2, UI-дизайнер — `assets/design_system.json` + моки HUD/Студии. Прогони `npm run typecheck && npm run lint:core`. Закрой Gate 1, обнови `HANDOFF.md`, открой `/new`.»
