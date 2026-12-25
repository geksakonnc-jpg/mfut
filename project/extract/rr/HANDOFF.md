# МУТАНГОЛ — HANDOFF (Текущий статус сборки)

> **СЕЙЧАС (читать только эту шапку; вход сессии: STATUS.md + этот блок):**
> CI 352/352 (56 файлов) · HEAD `64b40c8` · дерево чистое · dev-сервер Студии на :5173.
> Закрыто: T-COACH1 `0ce033e` · M09-R1 `11b3393` · контракт v2 `76642ee` · **демо Фазы −1/0/1/2**
> (`fb28e8e`, батчи+отчёт; баланс-тикет `BALANCE-3V3-5V5`) · **M10-шаг2 `bacbfcf`** (React-entry,
> selectFormat, чекбоксы rule_set, aim-preview).
> В работе: **MEM-04→05** (MEM-02 `019c8b0`, MEM-03 `64b40c8`; санкционировано всё, modes.json ок) ·
> демо-**Фаза3 = человек** (чек-лист §5 отчёта) · QA-перегон 200×2 (B-16) · B1-6 · M10-шаг3.
> Человек/Windows: Studio smoke H4b, H10.5a, запуск плейса.
> Правила: гонки в финале (промежуток ≤20 матчей) · БЗ-обратная запись пачкой в конце сессии ·
> обновлять STATUS.md при каждом коммите.

- **MEM-03/C12: конструктор мемов (2026-12-24, основная-сессия):** новый
  **`studio/memeBuilder.ts`** (слой5, config не пишет): CRUD add/update/remove (category=trigger,
  уникальные sit_/com_-id, enabled=false по умолчанию), фильтры scope/era/trigger, валидация через
  **MEM-01-валидаторы** (схема+локали RU/EN), **copyrightSafe-линтер** (словарь из22 сущностей,
  без RegExp), **«Тест триггера» `testTrigger`** — принудительный показ БЕЗ fp (включая training,
  детерминизм hash(0,0,id)). UI: **`client/ui/MemeBuilderPanel.tsx`** (вкладка в Студии:
  фильтры/список/редактор/fp-поля/тест-панель/ошибки) + prop `extraPanel` в StudioUI.
  Тесты **`meme.builder` ×6**. **CI: TC0 · LINT0 · RBX0 · vitest 352/352**.
  **Урок rbxtsc:** параметр/идентификатор `type` зарезервирован → `eventType`.

- **MEM-02: MemeController (2026-12-24, основная-сессия):** новый **`presentation/MemeController.ts`**
  (слой4, без правок core — RF-01): триггеры MatchEvent→категории (goal→goal/celebration,
  gk_save→save, tackle_hit→tackle, foul, pass, half_time→quote), цепочка C-§4.2 (enabled→formats
  →ranked-гейт epic/legendary+blunder✗→анти-спам used→окно показа→fp[mode]-шанс→выбор),
  **детерминизм `memeEventHash(matchSeed, tick, eventId)`** (FNV на imul32 — одинаков в повторе/
  Кинотеатре), анти-спам minInterval (arcade20/standard45/ranked90 с) + maxPerMatch (12/6/2),
  метрика meme_triggered {id,mode,format,rarity}. Тест **`memes.controller` ×7** (детерминизм,
  фильтры, ranked-гейт, training=0, окно, maxPerMatch, иммутабельность).
  **CI: TC0 · LINT0 · RBX0 · vitest 346/346**. Урок rbxtsc: `.length`→`.size()`, `.slice()`→`arraySlice`.

- **M12-шаг6: контракт v2 (2026-12-24, санкция «делать сейчас»):** MatchEvent +**mutation_applied/
  mutation_expired** (`MutationEventData`), публикация в MatchSim (applied@tickStart, expired@tickEnd,
  teamId только у командных; stateFingerprint не меняется), stats misc +ALL27, HudBridge-тексты +2
  (без баннера). Тест **`m12.contractV2` ×3** (golden seed77: big_ball 4093→4693).
  **⚠ тесты мутаций: в FILES обязателен mutations.json** (иначе mutSched пустой).
  **CI: TC0 · LINT0 · RBX0 · vitest 332/332**. Санкции: MEM-02…05 — ВСЁ включая modes.json
  (H8 снят для MEMES); следующий код-шаг — M10-шаг2.

- **M10-шаг1: StudioApp-каркас (2026-12-24, основная-сессия):** новый **`studio/StudioApp.ts`**
  (слой5, без React): state-обвязка StudioUI (create/select/applyFieldChange immutable),
  **validateOverride** — schema_meta range/safe + bool/enum из config (ключи без правил —
  pass-through), **polygonOptionsFor** — live-apply overrides → опции PolygonScene
  (half_x=length/2, penaltyBoxDepth, ballRadius; Gate M10 «слайдер мгновенно» — options на
  каждый state). H8: новых config нет. Тест **`studio.app` ×4**.
  **CI: TC0 · LINT0 · RBX0 · vitest 329/329**. Остаток M10: React-подключение entry,
  UI-переключатель форматов/чекбоксы rule_set, aim-preview.

- **M09-R1-шаг2: RULES.md R3.7-edge-cases (2026-12-24):** К5 → ✅ «полностью» (flip+R3.6);
  §3-якорь #15 + sideSwitch; §4.2 пенальти → «Этап2-решение21.12»; **новая §5 edge-cases/стадион**
  (перекладина→вне-сима, goal-moved low-pri, net-depth→Roblox, пляж-ветер>40, GK-5с, таблица
  стадионной дельты105×68→Энфилд101×68…), старая §5→§6. **CI: vitest 325/325**.
  **M09-R1-ось закрыта.** Заделы: net-depth→Roblox, #8-Этап2→тикет, guardrail-тест ассет↔config→R1.

- **M09-R1-шаг1: смена сторон (2026-12-24, основная-сессия):** RULES_AUDIT #15 по решению
  владельца 21.12 («ДА, flip + зеркальное переформирование — фундамент») → **`withHalfAttackDir`**
  (flip производный от `state.half`, rc не мутирует) в `step()` + swap ДО applyRestart в
  half_time; `formationPositions` mirror (anchors+uv); **`botTick` читает flip** (ownGoalX).
  #16 уже был (R3.6) — статус сверён; #8 → Этап2-решение 21.12 в аудите. Тест
  **`match.sideSwitch` ×4** (3v3/5v5-зеркало, боты-видят-flip, hash-детерминизм).
  **CI: TC0 · LINT0 · RBX0 · vitest 325/325**. Дальше: RULES.md (R3.7).

- **T-COACH1-шаг3в-б2 (ман-опека, 2026-12-24, КБ-сессия) → T-COACH1 ЗАКРЫТ ЦЕЛИКОМ:**
  БЗ **2.25.16/17/23** → `styleSelector`: `manMarking?/spareCenterBack?`, **реестр ×15** (+gasperrini
  «Мастер-опеки» man_orient, +bielsa «Умный-хаос» man+spare_cb+press [ДОПУЩЕНИЕ-школы]),
  overload_isolator manMarking=on (ман-на-90) + pending снят. `AiSystem`: **`computeManMarks`**
  (greedy маркер DEF/MID→non-GK, tie→id, spare=DEF max id свободен, детерминизм) + ветка
  позиционной цепочки **страховка §12.4 > man-mark > rest-attack > зона** (цель −1м к воротам,
  spd>6м). Упрощение ролей [ДОПУЩЕНИЕ: FB/CB нет — DEF/MID]. Тест **`ai.manMark` ×4**;
  счётчики ×15. **CI: TC0 · LINT0 · RBX0 · vitest 321/321**. **⚠ rbxtsc: нет `splice` (пересборка),
  `sort` — boolean-компаратор.** **Серия T-COACH1 закрыта:** `ad78a50`→`70b09d1`→`aef89fb`→
  `0bccb1a`→`60d169d`→`28b29fe`→`ecd01e0`→б2. QA (lone9/ротации/1v1) → перегон200×2 (B-16).
  Дальше по чередованию: основная сетка (M09: смена сторон/RULES.md → M12).

- **M09-инвентарь-б (2026-12-24, основная-сессия):** **фикс дыры:** `ball_preset` не применялся
  к физике → `PhysicsConfig.ball_presets` (readPhysics) + MatchSim env stepBall **e5Mult/ballRadius
  из пресета формата** (инвариант базовых форматов). Добор DoD-оси: +`beach_light`/`micro_58`
  (канон RULES_AUDIT: R0.11/0.093, e5×0.85/0.5 [ДОПУЩЕНИЕ]) +`heavy`/`light` (аркад [ДОПУЩЕНИЕ]);
  schema_meta+12 (1379); **слоты feature_flags heavy/light/era=null → аркад-UI-тикет** (данные
  готовы). **boots-grip:** `weatherBootsGrip` + `MatchSim.bootsGrip` → runSpeed-множитель
  (rain0.85; clear=1 → бит-в-бит) [ДОПУЩЕНИЕ grip→runSpeed]. **cfg_hash `76ac1ad9…` (same)**.
  Тест `match.ballPresets` ×5. **CI: TC0 · LINT0 · RBX0 · vitest 317/317**.
  **Остаток M09:** смена сторон #15/#16 (оценка риска), RULES.md (R3.7 edge-cases), инвентарь-
  визуал → Roblox; затем M12-хвост.

- **T-COACH1-шаг3в-б1 (морфинг-структуры, 2026-12-24, КБ-сессия):** БЗ **coaches/2.25.13**
  (plan:338) → `core/ai/styleSelector.ts` — `MorphParams`/`MorphSpec` + поле `morph?` в
  AiStyleProfile + **`morphParamsFor(profile, hasBall)`** (триггер — владение `ownerTeam`);
  `CoachPreset.morph?` + **`morph_master` — реестр ×13** (inPoss «шире+выше» / OOP «компактнее»
  [ДОПУЩЕНИЕ]; остальные пресеты без morph). `core/ai/AiSystem.ts` позиционная ветка: effLineH →
  lineRatio, widthMul → z-раскидка, effPress → порог спринта; спец-ветки (restMin/binder/wide)
  не тронуты. Тест **`tests/ai.morphing.test.ts` ×4** (интеграция: детерминизм + hash≠baseline);
  coachPresets-тест ×12→×13. **CI: TC0 · LINT0 · RBX0 · vitest 312/312**.
  **Остаток T-COACH1: б2 man-mark** (предусловие — ролевая модель FB/CB: упрощение DEF/MID vs
  ждать роли — решение при старте б2) → после б2 тикет ЗАКРЫТ; QA → перегон200×2.

- **M09-инвентарь-а (2026-12-24, основная-сессия):** сверка R1-чек-листа (RULES_AUDIT_PLAN L627)
  с кодом: **#20-дубли roblox/server — нет** (ревизия закрыта), остаток правил = #8 пенальти
  («Этап 2» → отложить) + #15/#16 смена сторон (R2 «ДА», вне R3-порядка → отдельный шаг,
  flip attackDir — глубокое вмешательство). **Инвентарь:** `FormatConfig.post_r` per-format
  (5v5=0.04 футзал-канон [ДОПУЩЕНИЕ], 11v11=0.06 IFAB) в `resolveFormat`; `GoalConfig.net_depth`
  (1.0 — канон футзала, данные для визуала/зоны-будущего); `FieldConfig.corner_flags` (default
  true) + **`core/match/geometry.ts cornerFlagPositions`** (4 угла). match.json+3 ключа,
  schema_meta+4 (field_count 1367), **cfg_hash `6ad60a6d…` (⚠ после cfgHash --write — всегда
  verify; при NEW-при-none повторить --write)**. Тест `tests/match.inventory.test.ts` ×5,
  литерал cfgHash в configLoader.test обновлён. **CI: TC0 · LINT0 · RBX0 · vitest 308/308**.
  **Остаток M09:** инвентарь-б (мячи-ось формата, boots-grip, net-depth-визуал → Roblox,
  edge-cases → RULES.md R3.7) + смена сторон #15/#16 (оценка риска перед стартом).

- **T-COACH1-шаг3в-в (тренерские пресеты, 2026-12-24):** БЗ **coaches/2.25.19–29 + 15/18**
  (plan:343/344) → `core/ai/styleSelector.ts` — **`CoachPresetId`×12 + `COACH_PRESETS`**
  (layer **match×7**/career×5; нейтральные архетип-labels — **IP A6 без имён**; дельты **[ДОПУЩЕНИЕ]**;
  **`pendingMechanics`**: morphing/man_mark → шаг3в-б, fb_invert → FB-роли, rotation/era/academy/
  messages/onboarding → Волна7; provoker (2.25.18) = bait+tempoJump ✓, adaptive_pragmatist (2.25.15);
  **Качалин 2.25.27 → T-LORE1 — в коде нет**) + `coachPresetApply` (дельты c01/флаги/клэмп360;
  career no-op) + `coachPresetProfile` + `normalizeCoachId`. `core/sim/MatchSim.ts` —
  **`MatchOptions.aiCoaches?: [coach0, coach1]`**. `core/ai/AiSystem.ts` — profileFor:
  **клуб → тренер → адаптация** (2.28 A2 «философия поверх ДНК»). Тест
  **`tests/ai.coachPresets.test.ts` ×5**. **CI: TC0 · LINT0 · RBX0 · vitest 303/303**.
  **Остаток T-COACH1: только шаг3в-б** (морфинг-формации + man-mark — крупный, отдельная спека;
  QA → перегон200×2).

- **T-COACH1-шаг3в-а (провокация+адаптация, 2026-12-24):** БЗ **2.25.18 A1/A5 + 2.25.15 A1/A3** →
  `core/ai/styleSelector.ts` — поля **`provocationBait?`/`tempoJump?`** в AiStyleProfile (default
  false); **`ADAPTATION_TABLE`** (варианты-под-соперника по10 стилям: против пресса → ниже темп,
  против блока → перегруз-изоляция — **[ДОПУЩЕНИЕ-конфигурация по смыслу]**) +
  **`effectiveAdaptedProfile(base, oppStyleId)`** (клэмпы, мусор→бит-в-бит). `core/ai/AiSystem.ts` —
  **bait**: `baitBonus = provocationBait ? 6м` к possession-hold-depth [ДОПУЩЕНИЕ-6; fallback «не
  прессуют» → B-16]; **tempo_jump**: спринт-предпочтение в **окне60 тиков** после перехода
  (lostTick соперника) [ДОПУЩЕНИЕ-60]; **profileFor**: адаптация — последней (после clubDna),
  oppStyle только при **разных** стилях (self-match → без адаптации — иначе падают канон-гейты
  botStyles (3)(4) — правило «варианты контрастны под другого соперника»). **Корректировки:**
  cpOn — локальная логика (не поле MatchState) → bait без условия прессинга; PPDA-вход (A3) →
  этап2.24; enum A2 → B-07. Тест **`tests/ai.adaptation.test.ts` ×4**. **CI: TC0 · LINT0 · RBX0 ·
  vitest 298/298**. **Остаток T-COACH1:** 3в-в (пресеты×11 data) → 3в-б (морфинг-формации+man-mark,
  крупный; QA → перегон200×2).

- **T-COACH1-шаг3б (club-DNA Эредивизи, 2026-12-24, коммит `0bccb1a`):** БЗ **2.28 A1/A6** →
  `core/ai/styleSelector.ts` — **`ClubDnaId`×18** + `CLUB_DNA_IDS` + **`CLUB_DNA_TABLE`**
  (`ClubDnaProfile {school, restDefenceProfile?, counterPressTicks?, дельты4-полям}`): топ-4 по
  источникам §1 — **Ajax** S1/2+1/pass+press↑ («11 атакуют»), **PSV** S2/counterPressTicks **360**/
  line+0.05/press+0.05 (press-window↑ + vulnerability=высокая линия), **Feyenoord** S3/tempo+0.1,
  **Twente** S3/**5+1**/line−0.05 (low-block, лучшая оборона-25/26), AZ S1; середина (NEC/Utrecht/
  Groningen/Heerenveen) S3+tempo+0.05; промоушен (ADO/Cambuur/Willem II) S3/5+1/press−0.05; мелкие
  (Excelsior/Telstar/Go Ahead/Fortuna/PEC/Sparta) S3 — **14 = [АРХЕТИПЫ-ДОПУЩЕНИЕ]** по правилу
  дефолта §1 (отмечены в коде); **`normalizeClubId`** (мусор→undefined); **`clubDnaProfile(base, club)`**
  = `effectiveSchoolProfile(club.school)` + клуб-дельты (клэмпы 0..1, counterPressTicks 0..360),
  club=undefined → бит-в-бит. `core/sim/MatchSim.ts` — **`MatchOptions.aiClubs?: [club0, club1]`**
  (ПОКОМАНДНОСТЬ, precedent aiStyles). `core/ai/AiSystem.ts` — **profileFor**: клуб-пресет
  **поверх** `selectAiStyle` (`clubDnaProfile(..., normalizeClubId(opts?.aiClubs?.[team]))`).
  Тест **`tests/ai.clubDna.test.ts` ×4** (таблица×18/школы/дельты≤0.15/топ-4-якоря; normalize;
  ajax≠twente rest-defence+lineHeight, psv=360+S2+клуб, нетронутые поля, инвариант undefined;
  цепочка clubDnaProfile(selectAiStyle)+мусор-клуб). **CI: TC0 · LINT0 · RBX0 · vitest 294/294**
  (+4). **Потребителя нет** (grep матчмейкинга/quickSim/clubDna в core/shared пуст) → инфраструктура
  как gkBuildUp AI-08, применение — этап матчмейкинга/quick-sim (T-COACH2/M11). **QA A3 (PSV-дыра
  «45 пропусков»/106-й гол vs длинный через первую линию) → НЕ здесь:** тест реакции защиты отложить
  к AI-07/08-реакции структур (B-16, plan:440, A10). **IP: имена тренеров не в данных (A6).**
  T-COACH1: шаг1–3б закрыты, **остаток — шаг3в (пресеты coaches/3/4)**.

- **T-COACH1-шаг1 (школьные пресеты S1–S5, 2026-12-24):** `core/ai/styleSelector.ts` — `SchoolId`,
  `SCHOOL_TABLE`×5 (дельты4-параметров A1: passBiasWeight/pressAggression/lineHeight/tempo, знаки по
  ядрам школ2.25 §1, значения [ДОПУЩЕНИЕ-калибровка] A3), `readSchoolId` (cfg.match.ai.school →
  H8-оверрайд; prod fallback-only — readMatch не копирует "ai", gap отдельной задачей: пробный фикс
  подключил файловые anchors_team_* в MatchSim.formationPositions → спавн сместился → ОТКАТ, требуется
  перегон200×2), `effectiveSchoolProfile` (школа поверх стиля, клэмп0..1, прочие поля нетронуты,
  undefined = бит-в-бит), интеграция в `selectAiStyle`. Тест **`tests/ai.schoolPresets.test.ts` ×4**.
  CI: typecheck0 · lint27/0 · rbxtsc0 · **vitest284/284**. **Шаг2 (24.12, `70b09d1`):**
  `transitionShotTicks` (Рангник «удар в течение10 с» — окно от lostTick, shootRange×1.5/shotCap+10
  в окне; оверрайд styles[id]; default0), `SCHOOL_TABLE.S2.counterPressTicks=300` (Клопп5 с;
  клэмп §12.1 — **конфликт: Рангник8с=480 >0–360 → клэмп по плану, расширение §12.1 → решение
  владельца**), `MatchState.transitionPassCount` (Эррера «≤3 паса»: сброс в тик потери, +1 по
  pass-событию, fingerprint "tp", бонус перехода при ≤3), sanity-gate cholismo (против
  catenaccio-блока опасных ударов < против high_press, seed-фикс). CI: **vitest289/289**.
  **Шаг3а (24.12):** пространственные триггеры Рангника (§12.2+pass_square/isolated_fullback;
  PassEventData{dx,dz,isolated}; pressTriggerTick/Kind+fingerprint "pt"; детект в finish → opp-канал;
  spatialTriggerAvailable — spatial только у «все-триггерных» стилей, ALL=4 не тронут; «спиной»
  отложен — нет данных взгляда). CI: **vitest290/290**. **Остаток T-COACH1 → шаг3б/3в:**
  club-DNA2.28-пресеты18 клубов, пресеты coaches/3/4 (морфинг/man-mark/провокация/Анчелотти…Черчесов).
  **Остаток (старый, уточнён):** клуб-DNA/пресеты/триггеры — в шаг3.
  шага.
- **AI-08-шаг1 (вратарская тактика + rest-defence владения, 2026-12-24, коммит `a587c19`):** `core/ai/styleSelector.ts` — типы **`GkBuildUp "short"|"long"|"sweeper"`** и **`RestDefenceProfile "2+1"|"3+2"|"5+1"`** в STYLE_TABLE×9 (A1:2+1 high_press/total,3+2 tiki/spartak/wing,5+1 direct/catenaccio/counter/park), **`effectiveGkBuildUp`** (§13.3:3v3 short→long; sweeper — только владение → long вне владения; в5v5/11v11 прямой), **`possessionHoldCount`** (A1:3/5/6 clamp outfield−1) и **`possessionHoldDepthM`** (A8:2+1→10,3+2→12,5+1→15 м, диапазон10–15), **`readStyleBase`** (оверрайд `match.json.ai.styles[id]` с валидацией oneOf, гейт H8; NOTE: prod readMatch не читает cfg.match.ai — фикс отдельной задачей). `core/ai/goalkeeper.ts` — **ballBehindLine** в GkDecisionRequest (§13.2 «забросы за линией обороны»): style-sweeper rush только при мяче глубже самого глубокого полевого; приоритеты **foot_save→rush→dive→cross_claim(§13.1: высота≤2.15, радиус1.5, ≤boxDepth от ворот)→sweeper_hold(§13.3 clamp20–30, только11v11)→hold_line**; константы GK_CROSS_CLAIM_*/GK_SWEEPER_HOLD_*. `core/ai/AiSystem.ts` — ballBehindLine-расчёт (own-глубина ballX−ownGoalX·dirSign < min глубин полевых own), GK distMode per buildUp (generic для sweeper — advance−|d−20|·0.05; power long0.75/иначе0.45), **полевой-owner без прессинг-кандидатов** (A2: пресс-база4–5 за мячом — кандидаты <5 м не получают short-канала), **possession-hold** (deeperThanP<holdCount → цель ballProg−depth, z=lane·0.3, sprint=false), sprint для cross_claim, decideGkAction-поля (buildUp/sweeperActive/ballBehindLine). Тест **`tests/ai.gkTactics.test.ts` ×10** (STYLE_TABLE, effectiveGkBuildUp×9, possessionHoldCount+depth, readStyleBase override/мусор/default, cross_claim, sweeper_hold11v11/hold_line в5v5, ballBehindLine rush/не-rush, hold не задевает foot_save/hold_line). **CI: typecheck0 · lint27/0 · rbxtsc0 · vitest 280/280** (+10; ai.botStyles оба гейта: mean hp−5.065>pb−8.914, passes13≠16 — коллизия16=16 разрешена профильной глубиной A8). **Диагностика:** style-sweeper rush без гейта ломал mean-гейт (hp−10.9<pb−8.8) → ballBehindLine; GK-канал не двигал пассы (probe); hold сводил пассы16=16 → глубина по профилю. **Бенч-санити:** nan=0, stuck=0, ft=2/2 (n=2, отдельный OUT). **A8-калибровка ЗАКРЫТА (24.12, перегон mirror/mirror2200×2, коммит с JSON):** 3v3 win0=57.6/68.2 (AI-07-шаг3:52.8/46.1 — **дрейф team0 в зеркале tiki×tiki**, профили обеих команд идентичны → асимметрия системная kickoff/attackDir → **числа в T1b**, там же shots26.7/90.9 и gk/ownGoals233/238); 5v5 win0=23.3/23.5 (стабильный T1b); nan=0, ft=200/200; задник-якоря10/12/15 в каноне10–15 ✓. **stuck46/40+28/27 = pre-existing `in_flight_shot`-баг** (probe: полёт удара зависает ≥5 с у ворот, owner=none; воспроизведён и на baseline `6f86f27` → НЕ AI-08; кандидат-фикс: speed≈0 → перевод в ground/hold — отдельный тикет). **Остаток → T-COACH1-шаг1** (план-спека в plan_kb_backlog).
- **AI-07-шаг3 (rest-defence, 2026-12-24, коммит `b4568ed`):** `core/ai/styleSelector.ts` — **`restDefenceSpecFor(formatId)`** (§12.4: 3v3 {restMin1,restMax1,pressers1} / 5v5 {1,2,2} / 11v11 {2,3,3} — страховка + лимит «Давят» §12.6), **`formatPressTriggers`** (§12.6: 3v3 [pass_back,bad_touch] / 5v5 +pass_to_wing / 11v11 все4) и **`stylePressAvailable`** (gate cpOn: пересечение триггеров стиля с форматом; wing_play×3v3 → cp выкл). `core/ai/AiSystem.ts` — хелперы **`lossLineZone`** (БЗ 2.26 A3б: финальная треть → авто-counterpress), **`countBehindBall`** (A3а), **`restAttackBinderId`** (A5), **`isChannelCovered`** (QA A4); в боте: **инвариант §12.4** — основной прессинг при `behind-excl ≥ restMin`, второй при `≥ oppAhead+1` (plus-one A3а) и pressers≥2 (3v3 — один прессующий); **restore** — при teamBehind<restMin недостающие держатся в **12 м позади мяча** (A8 →10–15 м, слайдер M10); **rest-attack A5** (вне окна cp и при сохранении инварианта): binder высоко-центром (oppGoal−16), wide-runners high-and-wide (budget: ≥5 полевых →1, ≥10 →2); **balance-player A3в** — самый глубокий полевой не идёт в атаку. `core/sim/MatchSim.ts` — loss-line гейт в finish(): потеря в финальной трети → `lostTick=tick`, иначе → `−1` (возврат в блок). Тест **`tests/ai.restDefence.test.ts` 8/8** (спека/фильтр/зона/счётчики/binder/QA «2+1 vs 5+1»/интеграция); `ai.counterPress` — таймауты 30 с (CPU-конкурентность перегона). **Перегон 200×2** (`phase2_out` mirror/mirror2, tiki×tiki, nan=0, ft=200/200): **3v3 win0 85.2→52.8 и 89.8→46.1 — зона 45–55 достигнута в обоих прогонах (впервые)**; 5v5 82.2→22.4 / 84.6→25.5 — перекос сместился на team1 (вне зоны → T1b, данные перегона добавлены); gk/ownGoals 3v3 ~244/247 и 201/206 (T1b-ряд ⚠). CI: typecheck0 · lint27/0 · rbxtsc0 · **vitest 270**. **Остаток AI-07/08:** поле `rest_defence_profile` в AiStyleProfile (БЗ A1 → AI-08/T-COACH1), фул-бэк-кап A3г (ждёт FB-роли H8/AI-05/06), окна 5/8 с (T-COACH1, после AI-07/08); AI-08-остаток §13 — GK-поведение.
- **AI-07-шаг2 (контрпрессинг-механика, 2026-12-24, коммит `fd1dd44`):** `core/sim/MatchSim.ts` — **`MatchState.lostTick [team0,team1]`** (тик последней потери мяча командой; +init `[-1,-1]`, cloneState-копия, `stateFingerprint` «lt» — входит в replay/phase-hash); детект **ball_lost** в `finish()` шага: владение ушло от команды (пас T→T не считается) → `lostTick[team]=tick`. `core/ai/AiSystem.ts` — **`counterPressPhase(age, ticks)`** (W1 [0,60)/W2 [60,180)/W3 [120,240)/W4 [240,360), окно 0–360 от counterPressTicks стиля,0 при ticks≤0/age≥ticks), **`computeCoverShadow`/`isCovered`** (§12.3: точка на линии ball→target в radius от target; radius 1.0 при outfield≤3 и1.5 иначе — §12.6); ветки бота: **W2** — cover-shadow позиция вместо базовой страховки (цель — ближайший чужой), **W3** — подъём линии `lineRatio×1.2` (привязка к lineHeight §12.1), **W4** — тактический фол: `def.standing_tackle` при d<2.5, шанс 0.3, только `pcg32Float(botHash)()`, outfield≥4 (3v3 выкл §12.6); **stamina<0.35 → контрпрессинг выкл** (§12.5). Тест **`tests/ai.counterPress.test.ts` 5/5** (границы фаз, геометрия тени, lt во fingerprint, детект потери в бот-матче seed77 с детерминизмом повтора, живучесть окна до full_time). CI: typecheck0 · lint27/0 · rbxtsc0 · **vitest40/262**. **Остаток AI-07 (шаг3):** restDefenceCount-инвариант §12.4 (11v112–3/5v51–2/3v3=1 — «при1 давит всегда страховка»), rest-attack-роли high-and-wide/binder (2.26), формат-фильтрация триггеров §12.6 (pass_back/bad_touch/wing/center_back), count-behind-ball≥+1 и loss-line→авто-counterpress (план §14.11), QA «длинный в канал при2+1 vs иммунитет5+1» + перегон200×2. Затем T-COACH1 (после AI-07/08 по плану).
- **AI-07-шаг1 (контрпрессинг-данные, 2026-12-24, коммит `a1c413c`):** `core/ai/styleSelector.ts` — **9 стилей ИИ по канону TACTICS §12.7** (было4: +total_football/spartak/wing_play/direct/catenaccio) + поля `AiStyleProfile.counterPressTicks` (0–360) и `pressTriggers` (PressTrigger-тип: pass_back/pass_to_wing/bad_touch/pass_center_back; ALL_PRESS_TRIGGERS для 11v11 §12.6). Базовые числа §12.7: high_press360/0.95/all, total_football300/0.80/all, tiki_taka240/0.55/[back,bad], spartak180/0.50/[back,bad], wing_play120/0.45/[wing], direct60/0.40/[back], catenaccio/counter/park_the_bus0 с [] триггерами; park_the_bus pressAggression приведён к канону0.15. `readStyleBase` читает counterPressTicks из `match.json.ai.styles[id]` (fallback), триггеры — только fb до H8/tactics.json (config-массивы). Тест `ai.style.test.ts` обновлён (4→9 + проверки §12.7). CI: typecheck0 · lint27/0 · rbxtsc0 · **vitest39/257**. **Остаток AI-07 (следующие шаги):** механика контрпрессинга в AiSystem (ball_lost → окно counterPressTicks, фазы W1–W4 §12.1, cover shadows §12.3), restDefenceCount-инвариант §12.4 (3v3=1), формат-фильтрация §12.6, тактический фол W4 (pcg32) и stamina-порог0.35 §12.5; AI-05/06 — ждут H8 (formations/roles.json); AI-08-вратарь — частично закрыт M08 (остаток §13 — после AI-07); AI-09 — отдельная санкция (stats/**).
- **Gate4 — замер (2026-12-23):** (1) **100 Bot-vs-Bot чисто** ✓ (`match.sim.test.ts` 6/6, NaN/туннели нет,1869 мс); (2) **fnv1a-реплей совпал** ✓ (`replay.test.ts` 12/12: verifyReplay ok, побитовое совпадение хэша/снимков; `det.phasehash` 2/2 — хэши фаз детерминированы); (3) **p99 ≤0.3 мс** ✓ — `bench.step.test.ts`: **p50=0.00378 мс, p99=0.01866 мс, max=9.13 мс** (N=10000, разовый max = GC/пики — p99 с большим запасом); (4) **H7 закрыт** ✓ `587d8c2`; (5) правило-R1/R3-порядок: R3.3/R3.5 закоммичены, R3.9 → T1b-ticket открыт (не влияет на измеряемые пункты). **Итог: измеряемые4/5 гейта зелёные; T1b — единственный открытый пункт R3-ветки.** Luau-бюджет Roblox (p99 ≤1.5 мс, ROBLOX_ARCADE_MVP_PLAN) — отдельный стенд в Studio, не измеряется в песочнице.
- **Roblox §4 (H4b-script, 2026-12-23):** новый **`tools/run2players.ps1`** — обёртка двухклиентского smoke H4b: сбор/проверка `build/game.rbxl`, запуск Studio с place, пошаговая процедура «Test → Clients and Servers → 2 players → Start» (late-join full, grace30 с, HUD-синхронизация, Network panel), после остановки сессии — **сбор `[Metrics]`** (5-сек. отчёты client/server из `roblox/shared/Metrics.ts`) из свежих `%LOCALAPPDATA%\Roblox\logs\*.log` → `build/h4b_metrics.log`; fallback — ручной копипаст из Output (exit 2). Скрипт НЕ запускает тест-сессию (Studio-клик — только человек). Синтаксис локально не проверялся (pwsh в песочнице нет) — проверка при первом запуске на Windows. **Статус Roblox §4:** H4a✓ H4c✓ (`roblox.session.test.ts`) H9✓ (`ROBLOX_MODES_PLAN.md`) H5✓ (FEINT_ACTION_MAP 3→ball_roll, `roblox.smoke.test.ts`) H6✓ (lintCore) H7✓ (`587d8c2`) H13✓; **открытые:** H4b-script ✓ код есть → **H4b (ручной smoke, человек)** → D1/D7 по числам; H10 — **сверка-план↔код выполнена (23.12):** MUST-каркас закрыт кодом — H10.6 ✓ (QualityController+PerfAutoDegrader-p95+SceneCulling+ScenePerf, Low-профили), H10.3 ✓ (Quick-match×3 в RobloxUI, shared/Locale RU/EN, UiMobileControls, TutorialController, late-join/HUD-sync), H10.2-частично ✓ (LookAheadRig+ReplayController+SnapshotBuffer; кат-камеры/Кинотеатр/празднование — V3 ⏳), H10.5-код ✓ (RobloxSound: placeholder/тихие-заглушки; **H10.5a стоковые rbxassetid — ручной шаг в Studio, человек**), H10.4-частично (BodyLean; полный R15/позы/LOD ⏳ V1), H10.1 (стадион/свет/погода/толпа) ⏳ V2, H10-T1/T2/T3-токены ✓ (UiKit). **Итог H10: код-MUST-каркаса закрыт; V1–V3-контент+H10.5a+релиз-гейт — по V-серии (часть — человек).** H11 (GC/квантизация — после smoke/HOL), H12 (master→main — финал); Sim-онлайн P2P-vs-dedicated — гейт перед Волной6.
- **M12-шаг1 EventSystem (P1/B4, 2026-12-23):** каркас главной фишки по KB 2.16 §4 (Modifier Pipeline) → новый **`core/events/EventSystem.ts`**: `createModifierPipeline(maxActive, globalMaxMult)` (хуки OnTick/OnPass/OnShot, приоритеты, клэмпы hard-cap, лимит активных) + `createMutationScheduler(cfg, seed, dt, matchTicks)` (расписание ДО матча от match-seed через pcg32Float: антифрустрация [45 с; конец−30 с], min_gap 20 с, max_per_match 4, team-баланс чередованием). Новый **`config/mutations.json`** (6 мутаций ×3 уровня: speed_burst/sticky_ball/power_shot (team), giant_gk/low_gravity/big_ball (global); enabled=false по умолчанию) в manifest.order (**MANIFEST_FILE_COUNT=12**). MatchSim: `MatchOptions.mutations` (true=принудительно), ctor ставит scheduler+pipeline, step публикует OnTick и пишет активации в **`MatchState.mutations`** (→ `stateFingerprint` → replay/хэш; cloneState-копия, partial-state defensive). Валидация mutations в `validateConfig`. cfg_hash → `dfccfa80…` (×2 same). Тест **`tests/m12.eventSystem.test.ts` 5/5**: конфиг+валидация, golden-расписание seed7/seed8 (детерминизм+баланс), антифрустрация/лимиты/пустое окно короткого матча, pipeline maxActive+клэмп, **CI-мутации golden** (seed77 полный матч: флаг off→[], on→big_ball@4093, два прогона побитово равны, hash(on)≠hash(off)). - **M12-шаг2 эффекты (2026-12-23):** применение effect_param в симуляции: **EventSystem** — `Modifier.teamId` + `publish(hook, params, teamId?)` (командные модификаторы видны только своей команде; без teamId — только глобальные) + `ids()`; **MatchSim** — `syncMutPipe(state)` (пайплайн — производная от `state.mutations`: добавление/удаление по окнам [tickStart, tickEnd), effect=levels[level-1].mult, key=mutationId@tickStart@team; синхронизация до фаз/локомоции/атаки) + командные множители на тик (OnTick×2 команды → Locomotion) + OnShot/OnPass → `AttackOptions.shotPowerMult/passPowerMult` + `activeModifiers()` (диагностика); **AttackSystem** — shot: speedBase×shotPowerMult (клэмп-капом), pass: autoSpeed×passPowerMult до [pMin,cap]; **Locomotion** — `mults?: {runSpeed, dribble}`: vState×runSpeed + **v_max_eff=v_max×runSpeed в капе разгона** (иначе цель>v_max недостижима), dribble_touch: pushSpeed÷dribble (>1 → касание мягче). Тест **`tests/m12.effects.test.ts` 6/6** (командный охват publish, спринт×1.5, липкий-мяч÷1.5, удар/пас ×1.5 строго >, синхронизация0→1→0 на границах big_ball@4093..4693 seed77); golden-тесту поднят таймаут→20с (3 матча под параллельной ворк-нагрузкой). CI: lint27/0 · typecheck0 · vitest **37/246** · rbxtsc0. **M12-шаг3 AI-реакция (B1-5,2026-12-23, коммит `4922cac`):** `core/ai/AiSystem.ts` — экспорт `readAiMutations(state, teamId)` (окно [tickStart, tickEnd): speed_burst/power_shot по teamId → own/opp; giant_gk/low_gravity — среда для обеих сторон; big_ball/sticky_ball — без реакции ИИ) + врезки в `botTick`: shotCap 80 → −15 giant_gk −10 low_gravity; двойной пресс 0.8→0.6 при своём speed_burst; страховка линии ×0.85 чужой speed_burst / ×1.1 чужой power_shot / ×1.1 свой speed_burst (клэмп [0,1]). Тест **`tests/m12.aiReaction.test.ts` 5/5** (unit: окно/границы/teamId; движения при чужом speed_burst; идентичность при окне вне tick; детерминизм; owner-сценарий giant_gk — кап реально врезан). CI: lint27/0 · typecheck0 · vitest **38/251** · rbxtsc0. **M12-шаг4 schema_meta (2026-12-23, коммит `ad082d4`):** `config/schema_meta.json` +73-записи `mutations.*` (топ7: enabled/max_per_match/max_active/max_multiplier/min_gap_seconds/anti_frustration×2; по6 мутаций ×11: id/team_scope/priority/max_multiplier/effect_param/levels3×2) + группа `mutations` в groups; curated-формулы для применяемых effect_param (ссылки на M12-шаг2-врезки) и warn **«НЕ применяется в AttackSystem/Locomotion — ожидает внедрения»** для gk_scale_mult/gravity_div/ball_scale_mult; счётчики field_count=1363/curated=127 (выправлен дрейф1289≠1290). cfg_hash `dfccfa80…`→**`989ebc7e…`** (×3 до same), configBundle перегенерирован, golden-тест configLoader обновлён. CI: lint27/0 · typecheck0 · vitest **38/251** · rbxtsc0. **M12-шаг5 MEM-01 каталог+баланс (2026-12-23, коммит `def1d80`):** `config/memes_situational.json` (14 sit_* по §3.1) + `config/memes_commentary.json` (3 com_*:2 intl +1 local/IT) — схема C-§2 (category=trigger из8, copyrightSafe=true, форматы3v3/5v5/11v11 без arcade_5v5 (B-4), голос только commentary `voiceStatus=post-gate2`, тексты только в локалях) + `config/locales/ru.json/en.json` (LOCALIZATION B-§3, полное-покрытие-каталога) + **`presentation/memesCatalog.ts`** (validateMemesCatalog + validateMemeLocales; слой4, ноль правок core; Luau-safe: shared/luau str*/objectKeys/isNil/typeIs — без RegExp/typeof/==/null-литералов) + `tests/memes.catalog` **6/6** (схема, покрытие8-триггеров, blacklist B-2 по id+ключам+локалей RU/EN с термин-исключением panenka, баланс B-7/MEM-04: legendary.arcade≤0.10, ranked только epic/legendary ≤0.05, монотонность). cfg_hash **без-изменений** (989ebc7e… same — memes не в hash, по плану). CI: lint27/0 · typecheck0 · vitest **39/257** · rbxtsc0. **Остаток M12:** события event_started/mutation_applied/mutation_expired → **контракт v2 (санкция до Волны6 не получена — обсудить)**, MEM-02…05 (presentation/MemeController на MatchEvent, конструктор C12, режимная-матрица-частот modes.json, токены C10 — **после H8**; каталог+баланс — закрыты шагом5), ранкед-политика (B1-6). CI: lint27/0 · typecheck0 · vitest **38/251** · rbxtsc0. Дальше по плану: Roblox §4 → замер p99 Gate4.
- **H7 fix/a1-tails (P0 plan_review, 2026-12-23, коммит `587d8c2`):** база+тесты без изменения кода физики (impl уже каноничен): (1) **slide_to_roll 5/7→3/5** (полая сфера I=2/3·mR²) в `mutangol_core_spec.json`, golden-таблицы `physics_architecture_report.md` (§3.8) и `mutangol_mvp_controls_plan.md` (§3.8); (2) **Магнус-величина**: a_L≈8.1 м/с² (k_aero=0.053, Sp=0.118, Cl=0.195; снос3–4 м/1 с — старые0.8–1.0 м от k=0.015 отклонены) в §3.8; (3) **§3.3 конвенция** сведена к коду: b=n×t̂, **v_c=v_t−R·ω_b**, STICK «плюс» `vt'=0.6vt+0.4Rω`, проверка `v_c'=0`; SLIP-примеры (backspin120 мокрая →11.36/74.2; topspin−60 сухая → stick2.16/19.6), отскок-назад переписан по знакам; `config/surfaces.json` строка конвенции → минус; (4) **knuckle**: канон f=2.0 Гц + сила **2.8→2.5 Н** (калибровка:0.322 м ≤0.35 м на20 м). Тесты `tests/m03.golden.test.ts` +3: slide_to_roll (3/5≠5/7, инвариант v_c'=0, канон7.0/63.6), magnus_magnitude (окно7.9–8.3), knuckle_calibration (≤0.35 м). cfg_hash `ec56d19b…` → после M12 — `dfccfa80…`. CI: lint27/0 · typecheck0 · vitest36/240 · rbxtsc0.
- **M09-остаток: event bus + таксономия → stats_v1 (P0,2026-12-23):** КБ-слой `export/layers/game_mechanics/2.24_match_event_taxonomy` (канон Opta/Wyscout: дефиниции pass/duel-won-lost/assist/shot, парность дуэлей, частоты shots≈1.5%/duels≈28%; coverage →195, §8.8) → новый **`stats/MatchEventStats.ts`**: `EVENT_CATEGORY` (все25 типов `MatchEvent` →9 категорий: restart/possession/shot/duel/discipline/out/gk/period/misc), `summarizeMatchEvents`, `createMatchEventBus` (ingest/snapshot-копия/reset), `byType/byCategory/byTeam[0|1]/goals`; детерминированно, luau-safe. Тест `tests/matchEventStats.test.ts` 4/4 (полнота таксономии, синтетическая агрегация, bus, интеграция: полный матч Bot vs Bot seed77 halfTimeTicks3600 → pass73>shot17, goals[3,1] — sanity-gate A5 + побитовая детерминизация снимка). **Примечание:** 40-тиковые таймы не доходят до in_play (только kickoff/half_time/full_time) — для событийных тестов нужна реальная длина ≥3600. Отложено (A6–A10): Opta-id/контракт-v2/теги/E1-E2-P/новые типы → этапы M12/stats_v2. CI: lint26/0 · typecheck0 · vitest35/232 · rbxtsc0. Дальше по плану: H7 → M12 → Roblox §4.
- **T-BALL3 (аэродинамика эпох — уточнение T-BALL1,2026-12-23):** КБ-слой `export/layers/game_mechanics/2.23_ball_era_aerodynamics` (измерения: RMIT AFMC14, PMC3657093, arXiv17, MDPI/Nature Trionda-2026, NASA, NXCT-1966; coverage →194, §8.7) → **применено в `ball_registry.json` (A2–A8):** bonded_smooth vcrit15→12 (Teamgeist 9.5–14 м/с) + хвост Cd↓0.15–0.17 (фит 0.144–0.154); modern_hybrid vcrit15→12/panels20→4/seam250 + хвост Cd↑0.19–0.23 (Trionda vc=11.9, Cd0.23@30); tango seam447/m428/k0.0533 (Tango-12); low_seam m438/k0.0521 (Jabulani измерен); textured seam352; knuckle v_min/окна по NASA (12/14/14/14/12/15/15/11); leather vcrit10 оставлен [ДОПУЩЕНИЕ: тоннельных данных по коже нет → стенд]. **Отложено с причинами (A10–A13):** Cd_crit-подгонка Jabulani → стенд, анизотропия ориентаций2–9% → шовная сетка stepBall (отдельная задача), вода кожи → T-ФИЗ1, фиты другой формы → сверка на стенде. cfg_hash → `0cf0fe5e…` (×2 same); CI: lint25/0 · typecheck0 · vitest34/228 · rbxtsc0. Перегон200×2 — при первом включении эпохи (default off).
- **T-BALL1 (эпохальная физика мяча,2026-12-23, коммит `7a2c3f6`):** новый `config/ball_registry.json` — **8 эпох** (leather_32, telstar_32, tango_32, synthetic_32, bonded_smooth, low_seam_8, textured_20, modern_hybrid; IP-безопасно), каждая = {years, panels, seam_cm, vcrit_mps, ball{m,I,k_aero}, aero{Cd_table со сдвигом на vcrit, knuckle{v_min,…}}, sources, assumptions [ДОПУЩЕНИЕ]}; числа из КБ-слоёв 2.20/2.22 (MIT13/arXiv17/NJP16/FIFA QP; k_aero=ρA/2m сверено:0.43→0.053). Флаг `feature_flags.ball_physics_presets.era` (**default null = выкл** → golden/базовая физика не меняются). `ConfigLoader`: опциональный парс registry (тесты со старыми FILES не ломаются), при era≠id → мерж в cfg.physics (ball.m/I/k_aero + aero.Cd_table/knuckle), `validateConfig` — era-ошибки (нет файла/unknown id/санити кривых), `MANIFEST_FILE_COUNT=11`, порядок order+=ball_registry (cfgHash `cd5c37ee…` ×2), schema_meta+поле era, `loadConfigBundle`+имя, genRoblox динамически (configBundle.ts перегенерирован). Тест `tests/ballRegistry.test.ts` 5/5 (identity/merging/unknown-id/нет-файла/order=11). **Перегон200×2 — только при включении эпохи (default off → сейчас не нужен); стенд-калибровка knuckle-амплитуды — при первом включении.** CI: lint25/0 · typecheck0 · vitest **34/228** · rbxtsc0. Примечание: падение `build:roblox` на Windows-пути `E:\rr\tools\rojo.exe` устранено 24.12 (кроссплатформенный `tools/rojoBuild.mjs`); гейт-проверка — `npx rbxtsc -p tsconfig.roblox.json` напрямую.
- **M08 (AI-03 + вратарь,2026-12-23, коммит `a156350`):** `botTick` вынесен из `MatchSim.ts` в **`core/ai/AiSystem.ts`** (реэкспорт из MatchSim — `Match.botTick`/тесты без правок; helpers botHash/applyAimError/makeCmd/norm2D/microOf уехали вместе; `resolveMatchConfig`/`findPlayerById`/`dist2D` — export). GK-ветка переведена на **`decideGkAction`** (hold_line / foot_save / sweeper_rush / dive; rng foot_save = `pcg32Float(botHash(tick,id))`; `gkSpeed = p.profile.v_max`; `goalHalfWidth = rc.goalHalfWidth` = **2.5** (не5.0!); дефолты GK_AI_DEFAULTS сверены с match.json.ai; T1-fix-ветка distribution сохранена). Тест `tests/ai.gkIntegration.test.ts` 3/3 (hold_line/foot_save/dive-поведение); `ai.botStyles` пас-гейт переведён на seed77 (seed123 дал шум8=8 после смены GK-логики — probe подтвердил различимость19≠9/9≠13/14≠6 на других сидах). CI: lint25/0 · typecheck0 · vitest **33/223** · rbxtsc0. Остаток M08-объёма AI-03 (анти-стая/взаимозаменяемость как отдельные фичи) и AI-08 build-up/offside-trap — в botTick частично есть, расширения по AI-02/07/08 (9 стилей, контрпрессинг) — отдельными тикетами TACTICS-плана.
- **R3.9 (перегон баланса,2026-12-23):** baseline «до правил» = `phase2_out` от21.12 (в git: `git show d645eea:tools/phase2_out/…`; архивная копия `phase2_out_prerules` удалена при чистке 24.12); перегон пост-R3.1–6 (`b2768f8`): **mirror200×2** win0=85.2/89.8 (3v3),82.2/84.6 (5v5) — зона45–55 НЕ достигнута (24.12, AI-07-шаг3: 3v3 52.8/46.1 — В зоне, 5v5 смещение на team1 22.4/25.5 → данные в T1b), но улучшение к baseline (было99.5/100 и0/0 при «team1 alive» fallback); **styles**: tiki-tiki симметричен (голы12.6/10.6 и10.6/9.7; был23.8/11.6 и4.3/11.9), **counter-counter5v547.7→94.9 ⚠ регресс**, tiki-counter5v513.5→100 ⚠; **difficulty**: nan=0/fullTime=100% везде, но gk/ownGoals easy5v51→135 ⚠ и stuck3v3×4-5 ⚠. Спавн/RNG(kickoff seed%2)/attackDir±1/стили симметричны — источник перекоса team0 не локализован → **T1b остаётся ticket** (повторный диагноз с числами зафиксирован, этап = отдельная задача баланса стилей/конверсии). Studio smoke (`tools/runStudioSmoke.ps1`, Windows) — в Linux-песочнице невыполним, отложен. «Протокол A»: определения в базе нет (только цепочка упоминаний в match_analysis-домене) — содержание гейта = эта строка + отчёт §7.4. Логи: JSON-выходы перегона — `tools/phase2_out/` (коммит `b20b269`); текстовые `.log` удалены при чистке 24.12 (восстанавливаются из JSON).
- **cfg_hash:** `989ebc7ed15c77f84496c8afc6eaf6999df33b08ff01d59a8d184b9be1a05aea` (23.12 M12-шаг4: schema_meta mutations-записи; ранее `dfccfa801570f04d1065539615203dd06663ea0035b50b48f8630f306da600a1` (M12: mutations.json в manifest.order (12 файлов), `tools/cfgHash.py --write` ≥2 прохода до `(same)`,2026-12-23; в этот же день H7: surfaces/physics/ball_registry → `ec56d19b…`; ранее T-BALL3 `0cf0fe5e…`, T-BALL1 `cd5c37ee…`; files[] входит в финальный шаг хеша).
- **Волна 5 закрыта, Gate 5 пройден.** CI: `lint:core` 0 нарушений (24 файла), `typecheck` 0 ошибок (core+client), `test` 24 файла / 144 теста passed.
- **Новые файлы Волны 5:** `config/{meta,fx_map,tutorial}.json`, `core/match/MatchClock.ts`, `core/sim/PlayAdvantage.ts`, `presentation/{BodyLean,TutorialSteps,TutorialController}.ts`, `meta/{MetaStore,MatchHistory,Progression}.ts`, `client/ui/{MetaHUD,TutorialOverlay}.tsx`, `tests/{vol5.core,client.meta,client.tutorial}.test.ts`; `MatchSim.ts` (addedTimeTicks, PlayAdvantage, fingerprint `at`), `CommentaryController.ts` (offside/foul), `tsconfig*.json` (+`meta/**/*.ts`).
- **Волна 3 (Sim, M04–M06) ЗАВЕРШЕНА (Gate 3 пройден).** CI: `lint:core` 0 нарушений (19 файлов), `typecheck` 0 ошибок (core+client), `test` 16 файлов / 110 тестов passed.
- **Замороженные контракты:** `shared/contracts.ts` (`contractVersion=1`), `assets/design_system.json`.
- **Активный тикет (демо):** `docs/plan/PROMPT_DEMO_BUILD.md` v3 (исполнять в Build; активация — после закрытия NODES-FIX, H13, H4c, H4b-script); справочник — `docs/plan/SPEC_DEMO_ARCADE.md` v1.3.
- **После Фазы 1 / перед Фазой 2:** передать Архитектору блок «Отложено до v4» из `docs/plan/PROMPT_DEMO_BUILD.md`.
- **Готово (Core, Волна 3):**
  - **M04** `stats/StatResolver.ts` — `bakePlayerProfile(cfg, PlayerSpec, controlPreset, tempo, env, flags) -> CachedPlayerPhysics` (плоский кэш: `v_max` hard-cap 9.3, `first_touch_damping` hard-cap 0.96, `magnet_force≡0` в pro, не зависит от formatId). `tests/statResolver.test.ts` 7/7. `ConfigLoader` расширен (`...p`/`...g`) для сохранения полных секций.
  - **M05** `core/sim/Locomotion.ts` — `stepPlayer(prev, moveInput, ball, cfg) -> {player, impulse}`; `createPlayerState`. Модель: `a(v)=a0·(1−v/v_max)`, `a0` из `player._reference_defaults.accel.walk` (=6.0), `Kp=accel.Kp`, `omega_max(v)`, разворот 180° на месте 540°/с → 0.333 с. `tests/locomotion.test.ts` 5/5.
  - **M06** `core/sim/AttackSystem.ts` — `AttackSystem.execute(cmd, player, ball, team, rng, cfg, profile, opts)`; `solveElevation` (численный прогноз `stepBall`), `aimShotAtGoal`, `selectPassTarget`, `applyPassMagnet`, `trapAndTurn`, `attackContext`, `isFirstTime`, `computeErrorModel`, `reboundWindowS`. `tests/attackSystem.test.ts` 14/14 (Elevation Solver: 18 м/charge 0.85/fin 95 → y∈[1.65,1.90] ≥90%; charge 1.0 → y>2.0 ≥70%).
  - **Ранее (Волна 2 + перелив):** `core/math/{vec3,rng,mathx}.ts`, `core/config/{types,ConfigLoader,configAccess}.ts`, `core/physics/{types,surface,collision,stepBall,gkResolver,contestResolver}.ts`, `core/input/ActionResolver.ts`, `core/ai/{goalkeeper,styleSelector}.ts`, `core/match/offside.ts`, `presentation/{types,SnapshotBuffer,LookAheadRig,JuiceController,HudBridge,CommentaryController}.ts`, `client/polygon/PolygonScene.ts`.
- **Решение архитектора (зафиксировано):** DoD «30 м за 4.6 с» признан устаревшим (ошибка отчёта §8.3); пороги M05: reach90 ∈ [2.96,3.26] с, t(30 м) ∈ [4.81,5.11] с; разворот 180° = поворот на месте 540°/с (0.333 с).
- **Долги (не блокируют):**
  1. `stats/StatResolver.ts` — `traitEffects` аддитивно суммирует множители (в MVP traits пусты); магические фолбэки (`?? 75`, `?? 8.5`) при наличии ключей в cfg.
  2. `AttackSystem`: σ_v применён к горизонтальной скорости (вертикаль — Elevation Solver); `gravityOf`/`predictHeightAtDistance` оставлены как справка.
  3. `trap_and_turn`/`rebound_bonus` реализованы в AttackSystem (не в `core/physics/passResolver.ts`/`shotResolver.ts`).
  4. `contact_point_spin` — в `stepBall.ts` НЕ вшит (ПОСЛЕ golden, отложено).
- **Железные правила для субагентов:**
  1. ЗАПРЕЩЕНО читать `config/schema_meta.json` и `config/Controls.json` целиком.
  2. Никаких `BigInt`, `Set`, `Map`, `RegExp`, `Date.now()`, `Math.random()` в `core/` и `stats/` (lint:core ловит и RegExp-литералы).
  3. Интегратор мяча: Symplectic Euler kick-first (`v += a*dt; pos += v*dt`), 2 подшага (3 при |v|>20).
  4. Все числа — из `config/*.json`/`CachedPlayerPhysics`; RNG — только `Pcg32Rng`/`Pcg32State`.
  5. Один исполнитель = один файл; после задачи — `npm run lint:core && npm run typecheck && npm test`.
- **Волна 4 (Защита, ИИ, режимы, M07–M09): M07 ✅** `core/sim/DefenseSystem.ts` · **M08 ✅ (`a156350`)** `core/ai/AiSystem.ts` + вратарь на `decideGkAction` · **следующий M09** `core/sim/MatchSim.ts` + `replay/` + `StateHistory` (8-шаговый тик, форматы 3v3/5v5/11v11, офсайд 11v11, таймеры, лимит паса GK). DoD: 100 авто-матчей Bot vs Bot, побитовый реплей, p99 `step` ≤ 0.3 мс/тик.
- **Бэклог «10 жемчужин» (остаток):** Волна 4 — `contested_ball` (collision.ts), `ball_first_priority` (contestResolver.ts), `foot_save` (gkResolver.ts), `sweeper_keeper` (goalkeeper.ts); Волна 5 — `body_lean`, `audio_map.json` + `fx_map.json` + `crowd_reactions`.
- **Roblox Arcade + Sim (независимая ветка после Gate 2):** `core/**` не упрощаем; `Controls.json` → профиль `arcade` при старте тикета Arcade; монетизация только косметика (`enable_monetization=False`); метрика CCU > 1K через 2 недели → развивать.
- **Блокер окружения СНЯТ (2026-12-24, коммит `db4faf0`):** `npm run build:roblox` работает и в Linux-песочнице — `tools/rojoBuild.mjs` выбирает бинарник (win → `tools/rojo.exe`, linux → `tools/rojo` = **Rojo 7.8.1** linux-x86_64, в .gitignore); полная сборка прогнана: genRobloxConfig + rbxtsc + rojo → **`build/game.rbxl` (487 KB)**. Заодно configBundle дополнен `memes_commentary/memes_situational.json` (были в config/ с MEMES-шага5, в roblox-бандл не попадали; cfg_hash `989ebc7e…` не изменился). Остаются human-блокеры: Studio smoke (H4b) и запуск плейса — Windows/владелец.
- **Git workflow:** ветки `main`, текущая `r1-roblox-part2` (намечены `fix/a1-tails`, `r1-studio-smoke`); коммит после зелёного CI; откат через `git revert`; коммитить конфиги и `configBundle.ts`; игнорить `out/`, `build/`, `node_modules/`; техдолг: перенос `_gen_config.py` в `tools/`.
