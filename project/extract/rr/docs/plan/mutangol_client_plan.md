# МУТАНГОЛ — ТЗ клиента, графики, UI и Game Feel (слой 4 `presentation/` + `client/ui/`)

Версия: 0.2 (аудит ТЗ коллеги, принято с правками). Статус: **принять с правками** — после исправлений из §1.
Связанные документы: `mutangol_mvp_controls_plan.md` (база ядра, §8.3 `MatchEvent`, §8.5г слои), `mutangol_app_plan.md` (§2 слои, §5 M10/M11), `config/*.json` (единственный источник чисел; `cfg_hash 3caa2d4fe8c45882…`).

## 0. Жёсткие инварианты слоя 4

| # | Инвариант |
|---|---|
| I1 | Клиент читает **только** `MatchSnapshot` (снимок состояния тика) + `MatchEvent[]` из `MatchSim.step`. Никакой физики, голов, столкновений, фолов и таймера на клиенте. |
| I2 | Симуляция — 60 Гц, детерминирована; hitstop / Slow-Mo / тряска / зум / FOV / шлейфы / звук — **только рендер** и **никогда** не меняют `tick` симуляции. |
| I3 | Числа берутся из `config/*.json` (`physics.json`, `player.json`, `gameplay.json`, `match.json`, `Controls.json`); хардкод в клиенте запрещён. |
| I4 | Контракт `shared/contracts.ts` — **часть ядра (слой 1/M09)**, версионируется (`contractVersion`); клиент не импортирует типы движка. |
| I5 | Порядок выдачи: **сначала `shared/contracts.ts`, затем `design_system.json`** (см. §6). |
| I6 | Порядок шагов клиентского кадра: `pollInput → predictLocal (без симуляции) → receiveSnapshot (epoch guard, interpolation) → renderClock.update(dt) → presentationFx.update(renderDt) → applyTransforms → HUD → audio`. |

## 1. Фундаментальные исправления (что нельзя принимать как есть)

| # | Было в ТЗ коллеги | Исправление (канон) | Почему |
|---|---|---|---|
| F1 | Клиент сам считает головы/столкновения/таймер по `ball.pos` | Только `MatchSnapshot` + `MatchEvent[]`; клиент не дублирует правила | Рассинхрон с 60 Гц-симуляцией, дрейф детерминизма, читерство в реплее |
| F2 | `hitstop` / `Slow-Mo` через «catch-up 1.15×» по тикам | `renderClock` (клиентское время): `timeScale` ∈ [0.05, 1.0], hitstop 40–90 мс (timeScale 0), Slow-Mo 0.35× на 0.4–0.8 с; `catch-up` запрещён | Тик симуляции 60 Гц неизменен; catch-up ломает запись/реплей и побитовый хэш |
| F3 | Телепорт «на кадре события» | В контракте: `teleported: boolean` + `epoch: uint32` + `teleportSeq: uint32`; при смене `epoch/teleportSeq` — **сброс буфера интерполяции** (snap, без сглаживания через поле) | Телепорт стандарта/кикоффа может случиться в любом тике, а не в тике события; иначе клиент «протянет» игрока через всё поле |
| F4 | `isOvercharged = charge > 0.85` (жёстко) | `isOvercharged = chargeRatio > safe_charge_cap`, где `safe_charge_cap = 0.85` из `player.json.shot_assist`; для пенальти — `set_pieces.penalty.overcharge_threshold = 0.90` | Числа из конфига; у пенальти свой порог 0.90 и `σ×2.2` |
| F5 | `isStunning = charge > 0.7` | Тип удара приходит из ядра: `shotType ∈ {normal, finesse, power, stunning, chip, low_driven, timed, volley, header, flair}`; `shot.stunning` = E(держ.)+удар, `speed_mult 1.15`, заряд 0.3–0.7; `shot.power` = 34±4, заряд 0.2–0.6 | `charge > 0.7` — не правило ядра (0.7 — верх заряда stunning, а не порог) |
| F6 | `animState` без GK/защитных состояний | Добавить: `gk_dive_low`, `gk_dive_high`, `gk_catch`, `gk_parry`, `gk_punch`, `tackle_slide`, `kick_windup`, `kick_follow`, `stumble`, `knockdown`, `brake_slide`, `shield`; `gk_*` — только для GK-слота | Анимации вратаря и отборов — часть Game Feel; без них клиент «угадывает» |
| F7 | `activeFoot` из поля `preferredFoot` игрока | В `player.json` нет `preferredFoot`; источник — `player.card.fields` (`preferredFoot`, `weakFoot` 1–5) + `stats.foot.preferred` (`left/right/both`) и `weak_foot_penalty` | Иначе клиент читает несуществующее поле |
| F8 | `assistTargetId` / `activeTactic` всегда | Только при `control_preset != "pro"`: в `pro` `pass_cone_assist_deg 3`, `pass_power_auto_scale 0`, `shot_goal_assist_weight 0`, `dribble_magnet_force 0`; в pro `assistTargetId = null`, маркер адресата скрыт | В pro ассистов 0 — HUD не должен показывать несуществующую помощь |
| F9 | `ball_kick` без величин | `ball_kick { playerId, impulse: Vec3 (Н·с), spin: Vec3 (рад/с), shotType, chargeRatio, speed }` | Нужны для шлейфа/звука/камеры; спин — рад/с (как в `surfaces.json`: `vc = vt + R·omega_b`) |
| F10 | `post_hit` без скоростей | `post_hit { speedBefore, speedAfter, normal, pos }`; `gk_save { kind: catch|parry|punch|smother, speed, pos }`; `goal { teamId, shotSpeed, scorerId }` | Звук/тряска масштабируются от `speedBefore`; `kind` — по матрице §3.11 (`catch ≤ 18`, `parry > 22`, 18–22 — 50/50) |
| F11 | `trauma` «накапливается по событию» | `trauma = clamp(trauma + k·J_norm, 0, 1)`, затухание `−1.8/с` в **render time**; амплитуда = `trauma²`; `k` из `design_system.json` (не из физики) | Стандартная модель trauma²; hitstop не влияет на затухание симуляции |
| F12 | «Звук по координате ball.x» | Динамика трибун от **прогресса к воротам атаки**: `u = clamp((ball.x·attackDir + half_x)/(2·half_x), 0, 1)`; whoosh при `|v| > 22 м/с` (порог `post_hit`/`ball_kick.speed`) | `ball.x` без знака — бессмысленная метрика; звук должен быть по «стороне поля атаки» |
| F13 | Таймер и счёт интерполируются | HUD-числа (счёт, чистое время, половина) берутся из `MatchSnapshot` **без интерполяции**; таймер идёт только при `in_play` (`halves 2`, `half_time_s 180`, `overtime false`); при `dead` — не тикает | Интерполяция «плавает» на секундах и ломает чистый таймер §8 |
| F14 | `Highlight Reel` = окно `tick − 180..+60` | Реплей — из `ReplayPlayer`/`StateHistory` (запись тиков), окно ±N тиков вокруг события с предзаписью; без записи — невозможно | «tick − 180» не существует без буфера истории |
| F15 | `PostMatchScreen` xG считается клиентом | xG — вне ядра; либо **опциональный слой 3** (`meta/`), либо убрать из MVP; `PostMatchScreen` показывает только `MatchSnapshot` (счёт, статистика из событий) | Ядро не обязано считать xG; клиент не должен выдумывать вероятность |
| F16 | «Roblox-адаптер: RenderStepped + Part» без деталей | `RunService.RenderStepped` (кадр) / `Heartbeat` (после физики), `Part Anchored = true, CanCollide = false, CanTouch = false`, `SurfaceGui`/`ScreenGui`, `SoundService`; движение — только установка `CFrame` из снимка (не физика движка) | На Roblox нельзя доверять физике движка (серверная авторитетность ядра) |
| F17 | `ball.lastImpactForce` на клиенте | Поле добавляется в `MatchSnapshot` (M09) или вычисляется из `MatchEvent` (`ball_kick.impulse`, `post_hit.speedBefore/After`); клиент не хранит «силу» сам | Клиент не должен иметь собственное состояние физики |
| F18 | Стопки без указания | Roblox: `roblox-ts` + `Rojo`; Web/Steam: `Three.js`/`Babylon.js` + `React`; звук: `Web Audio API` (браузер) / `SoundService` (Roblox) | Согласовано с `mutangol_app_plan.md` §7 |

## 2. Контракт `shared/contracts.ts` (выдаётся первым, M09)

Минимальный набор (без типов движка; `Vec3 = {x,y,z}`, единицы SI, Y-up):

| Тип | Поля |
|---|---|
| `InputFrame` | `tick: uint32; playerId: uint8; move: {x: i8, z: i8}; buttons: uint32; modifiers: uint32; dpad: uint8; seq: uint32` (битовые маски — из `Controls.json`, профиль Standard/Alternative) |
| `Command` | `playerId; type: ActionId (string из Controls.json); dir: Vec3; charge: float; tick: uint32; seq: uint32` |
| `MatchSnapshot` | `contractVersion; cfgHash; tick: uint32; epoch: uint32; teleportSeq: uint32; teleported: boolean; phase: 'kickoff'|'in_play'|'dead'|'set_piece'|'half_time'|'full_time'; half: 1|2; clock: {elapsedTicks, inPlayTicks, halfTimeTicks}; score: [int,int]; players: PlayerSnap[]; ball: BallSnap; teamContext: [Context, Context]; cameraHint; activeTactic` |
| `PlayerSnap` | `id; teamId; role; pos: Vec3; vel: Vec3; yaw: float; animState; animPhase: float (0..1); stamina: float (0..1); activeFoot: 'left'|'right'|'both'; flags: {hasBall, shielding, sprinting, sliding, recovering, stunned, knockedDown, gkDive, charging}; chargeRatio: float; kickCooldownTicks; slideTicks` |
| `BallSnap` | `pos: Vec3; vel: Vec3; spin: Vec3 (рад/с); state: 'free'|'held'|'in_flight_pass'|'in_flight_shot'|'dead'|'saved'|'goal'; ownerId: uint16|null; lastTouchTeamId: 0|1|null; passTargetId: uint16|null; rehitLockTicks` |
| `MatchEvent` | `type; tick; teamId?; playerId?; pos: Vec3; data: Record<string, unknown>`; типы: `kickoff, goal, out_touch, out_goal_left, out_goal_right, goal_kick, foul, penalty, ball_held_gk, half_time, full_time, ball_kick, pass, shot, tackle, tackle_hit, slide, stumble, knockdown, post_hit, gk_save, gk_hold_start, set_piece, substitution` |
| `hud.*` | `hud.score`, `hud.clock` (только `in_play`), `hud.half`, `hud.stamina`, `hud.charge{ratio, safeCap, isOvercharged}`, `hud.passTarget{playerId|null, kind}`, `hud.tactic`, `hud.setPieceSubstate`, `hud.eventBanner` |

Правила: `teleported = true` ровно в тике, где ядро переместило сущность (стандарт/кикофф/возврат); `epoch` инкрементируется на каждом телепорте (глобально для матча), `teleportSeq` — для конкретного игрока/мяча (в `PlayerSnap`/`BallSnap` допустимо добавить `teleportSeq`). `contractVersion` проверяется клиентом при старте; несовпадение → ошибка подключения.

## 3. Game Feel (только рендер)

| Блок | Правило | Числа/источник |
|---|---|---|
| `RenderClock` | `timeScale` 1.0 норма; hitstop 0 при событии `ball_kick`/`post_hit`/`goal`/`tackle_hit` на 40–90 мс (по `impulse`/`speedBefore`); Slow-Mo 0.35× на 0.4–0.8 с при `goal`/`penalty`/`knockdown`; `renderDt = dt·timeScale` | Порог/длительности — `design_system.json.presentation.fx` |
| `Trauma` | `trauma += k·J_norm` (clamp 0..1), `−1.8/с` (render time), амплитуда `trauma²`; тряска камеры + небольшой FOV-кик | `J_norm` = `impulse` (Н·с) / опорный импульс; `k` — в `design_system.json` |
| Камера | `LookAheadRig` (слой 4): фокус 60% мяч + 25% вектор скорости + 15% самый открытый партнёр; сглаживание в render time; при `teleported` — snap камеры | `mutangol_app_plan.md` §2.5 |
| Процедурная анимация | `lean` (наклон по ускорению/скорости), `FootIK` (по поверхности/скорости), `Head Look-At` (мяч/цель), `Squash&Stretch` (прыжок/удар), `brake_slide`, `shield`, `kick_windup/follow`, `stumble/knockdown` по `animState` | `animState` из `PlayerSnap` |
| Шлейф мяча | `BallTrail` — при `|v| > 22 м/с` или `spin` > порога; цвет/ширина от `shotType`; **не** рисуется при `dead`/`held` | `BallSnap.vel/spin` |
| Частицы | `SurfaceParticles` по `surface_id` (трава/газон/бетон/снег) и `weather.presets` (дождь/ветер); пыль при подкате; брызги дождя | `stadiums.json.surface_id`, `weather.json` |
| Звук | `CrowdAudioEngine`: динамический слой от `u = clamp((ball.x·attackDir + half_x)/(2·half_x), 0, 1)` (близость к воротам атаки), всплеск на `goal`/`post_hit`/`gk_save`; whoosh `|v| > 22`; удар — по `ball_kick.impulse` | `physics.json` порог 22 м/с; `match.json.field.half_x` |
| Индикаторы мира | `WorldIndicators`: маркер активного игрока, адресат паса (`assistTargetId` только при `control_preset != pro`), шкала заряда и зона пережатия (`chargeRatio` vs `safe_charge_cap`), кольцо выносливости, индикатор тактики | `Controls.json`, `gameplay.json` presets |
| HUD | `MatchHUD`: счёт/чистое время/половина без интерполяции; баннер события из `MatchEvent`; панель стандарта (`set.penalty/free_kick/corner/throw_in` + substate `normal/finesse/power/panenka`); подсказка кнопок из `Controls.json` профиля | `MatchSnapshot.hud.*` |
| Меню/Лобби | Главное меню (Быстрый матч, Карьера, Режимы, Тренировка, Кинотеатр, Студия), лобби (команды, схемы/роли, раскладка, пресет управления, стадион, покрытие, погода, темп) | `mutangol_app_plan.md` §8 |
| Кинотеатр | `HighlightReel` из `ReplayPlayer`/`StateHistory`; выбор окна вокруг `MatchEvent` (предзапись + постзапись), камера кинематографическая (рендер) | M09 `ReplayPlayer`, `StateHistory` |
| `PostMatchScreen` | Счёт, голы, карточки событий из `MatchSnapshot`/`MatchEvent`; xG — **вне ядра** (опционально слой 3), по умолчанию не показывается | F15 |

## 4. Адаптеры платформ

| Платформа | Рендер | Ввод | Звук |
|---|---|---|---|
| Roblox (`roblox-ts` → Luau, Rojo) | `RunService.RenderStepped` (кадр), `Heartbeat` (после физики); `Part` с `Anchored = true, CanCollide = false, CanTouch = false`; `CFrame` только из снимка; `SurfaceGui`/`ScreenGui`; `BillboardGui` для индикаторов | `UserInputService`/`ContextActionService` → `InputFrame` (маски из `Controls.json`) | `SoundService` |
| Web/Steam (Three.js/Babylon.js + React) | `requestAnimationFrame`; интерполяция между снимками; Canvas/DOM HUD | Keyboard/Gamepad API → `InputFrame` | `Web Audio API` |
| Mobile | тот же Web-клиент (Capacitor) + виртуальные стики/кнопки → `InputFrame`; HUD-масштаб от DPI | Touch → `InputFrame` | `Web Audio API` |

Интерполяция: буфер из 2 последних снимков, `alpha = (renderTime − t0)/(t1 − t0)`; при `teleported`/`epoch`/`teleportSeq` mismatch — сброс буфера и snap к новому снимку. `ball` при `held` привязан к владельцу (без экстраполяции); экстраполяция запрещена при `dead`/`set_piece`.

## 5. Дизайн-система `design_system.json` (выдаётся вторым)

Единый JSON-источник для UI/UX (читается клиентом и Студией M10): палитра (основная/команды/предупреждения), типографика (размеры/вес), сетка/отступы, радиусы, тени, иконки, состояния кнопок, токены HUD (размер кольца выносливости, шкалы заряда, маркера), `presentation.fx` (hitstop, slow-mo, trauma k, затухание, пороги шлейфа/звука), токены анимации (длительности lean/brake/shield), звуковые шины. Без чисел физики ядра — только презентационные параметры.

## 6. Ответ на вопрос «Что выдаём первым: `shared/contracts.ts` или `design_system.json`?»

**Первым — `shared/contracts.ts`.** Контракт — часть ядра (слой 1/M09): без него клиент, HUD, Студия и реплей не могут компилироваться и не знают полей `MatchSnapshot`/`MatchEvent`/`animState`/`hud.*`. `design_system.json` — чисто презентационный источник, его можно версионировать независимо и подключать после стабилизации контракта (он не блокирует M01–M09). Порядок: `contracts.ts` (вместе с M09-заглушкой типов) → `design_system.json` → адаптеры платформ → Game Feel поверх событий.

## 7. Приёмка слоя 4 (DoD)

| # | Проверка |
|---|---|
| C1 | Клиент не импортирует `core/` физику; `lint:layers` = 0 (только `shared/contracts` + `MatchSnapshot`/`MatchEvent`) |
| C2 | При `teleported`/`epoch` буфер интерполяции сбрасывается; тест: телепорт в произвольном тике не «протягивает» игрока |
| C3 | `renderClock` не меняет `MatchSnapshot.tick`; hitstop/Slow-Mo в записи реплея не влияют на хэш |
| C4 | HUD-таймер не тикает в `dead`; счёт/время совпадают с `MatchSnapshot` побитово |
| C5 | `isOvercharged` считается от `safe_charge_cap` (0.85) / пенальти 0.90; тест на границе |
| C6 | `assistTargetId = null` и маркер скрыт при `control_preset = "pro"` |
| C7 | 100 авто-матчей: 0 NaN, 0 «протяжек» при телепортах, звук/шлейф только по событиям/снимкам |
| C8 | `contractVersion` mismatch → отказ подключения с понятной ошибкой |

## 8. Что сделано по аудиту (статус)

- Создан `mutangol_client_plan.md` v0.2 в `.opencode (глобально, у владельца)\plan` (этот файл); исходное ТЗ коллеги в чате не сохранялось.
- `_gen_config.py` → `bad: 0`, `manifest_ok True`, `cfg_hash 3caa2d4fe8c45882…`; `_check_dup.py` → `bad: 0`.
- `config/schema_meta.json` — **1277 полей** (ред. 22.12: прежние «1035»/«1032» устарели; канон — `manifest.json`).
- Решение по вопросу коллеги: первым — `shared/contracts.ts`, затем `design_system.json` (§6).

## 9. v0.3 — форматы 3v3 / 5v5 / 11v11, `rule_set`, песок, Hitstop (аудит предложения коллеги)

Версия 0.3 (канон). Принято с правками; числа — в `config/*.json` (`cfg_hash` пересчитывается `_gen_config.py`). Итоговый мастер-план — `mutangol_app_plan.md` v1.0.

### 9.1 Форматы (`match.formats.*`)

| Формат | Полевые + GK | Всего | Поле, м | Ворота, м | Штрафная (глуб. × шир.), м | Точка пенальти, м | Офсайд | R_safe = clamp(0.14·min(L,W), 3.0, 9.15) |
|---|---|---|---|---|---|---|---|---|
| `3v3` (MVP) | 3 + 1 | 8 | 60 × 40 | 5.0 × 2.0 | 12.0 × 8.0 | 9.0 | выкл | 5.6 м |
| `5v5` (зал/арена) | 5 + 1 | 12 | 75 × 48 | 5.0 × 2.0 | 14.0 × 10.0 | 10.0 | выкл | 6.7 м |
| `11v11` | 11 + 1 | 24 | 105 × 68 | 7.32 × 2.44 | 16.5 × 40.3 | 11.0 | **вкл** | 9.15 м |

- `formation_uv` — якоря команды в UV (`u` 0 — свои ворота, 1 — чужие; `v ∈ [−0.5, 0.5]`): 3v3 `GK(0.03,0) · DEF(0.25,0) · MID(0.50,0) · FWD(0.78,0)`; 5v5 `GK · DEF×2 (0.24, ∓0.25) · MID(0.52,0) · FWD×2 (0.78, ∓0.22)`; 11v11 `GK(0.02,0) · DEF×4 (0.20–0.22) · MID×3 (0.45–0.48) · FWD×3 (0.76–0.80)`.
- Магических `30.0 / 20.0 / 2.5 / 2.0` в `MatchSim`/`DefenseSystem` нет: геометрия — из `format.field`, `format.goal`, `format.penalty_box`, `format.penalty_spot`; `match.field/goal/penalty_box/team_size` остаются алиасами формата `3v3`.
- ИИ 5v5/11v11 — те же UV-якоря и `ai_adaptation` (`R_support = clamp(0.22·min(L,W), 5.5, 14)`, `R_sep = clamp(0.11·min(L,W), 3, 7.5)`), роли из `formation_uv.role`; отдельный код ИИ не нужен.

### 9.2 Тонкие правила `match.rule_set.*` (по умолчанию выключены — аркадный 3v3 не душим; включаются в лобби / Студии M10)

| Параметр | 3v3 (default) | 5v5 / улица / пляж | Что делает ядро |
|---|---|---|---|
| `offside_enabled` | `false` | `true` только 11v11 | фиксация в момент паса: приёмник на чужой половине впереди линии мяча и впереди второго защитника на `> 0.15 м` → свисток, свободный удар |
| `gk_backpass_limit` | `0` (выкл) | `1` (футзал/пляж) | пасы своему GK за одно владение; повторный без касания соперника → свободный удар |
| `gk_can_catch_backpass` | `true` | `false` (футзал/пляж/11v11) | после паса своего GK не берёт мяч в руки (принимает ногой/корпусом) |
| `restart_timeout_sec` | `5.0` (мягкий авто-розыгрыш) | `4.0` (футзал/пляж) | лимит на стандарт/владение GK |
| `turnover_on_timeout` | `false` | `true` | задержка > таймера → мяч сопернику (свободный удар) |
| `forbid_slide_tackles` | `false` | `true` | `def.slide/hard_slide` → стоячий отбор/блок без контакта с соперником |
| `auto_forbid_slide_on_hard` | `false` | `true` | авто-запрет подкатов на `concrete` / `wood` |
| `free_kick_wall_allowed` | `true` | `false` (пляж) | стенка при штрафном запрещена (коридор удара свободен) |
| `board_over_top_rule` | `"roll_in_opponent"` | `"roll_in_opponent"` / `"drop_ball"` | перелёт выше `boards_height` (1.0 м) в `arena_boards` → ввод низом с линии вылета сопернику |
| `allow_draws` | `true` | `false` (пляж) | ничьи нет → овертайм до золотого гола (в 11v11/3v3 не включать) |
| `accumulated_fouls_limit` | `0` (выкл) | `5` (футзал) | 6-й командный фол → дабл-пенальти с 10 м без стенки |

### 9.3 Поверхности и мяч

| ID | e5 | a_roll, м/с² | Назначение |
|---|---|---|---|
| `sand_deep` (новое в `surfaces.json`) | 0.35 | 2.8 | пляж: мяч почти не катится → навесы, `shot.volley`, удары в падении |
| `futsal_low_bounce` (`physics.json.ball_presets`) | e5 × 0.70 (≈0.48) | — | мяч №4 зала: меньше отскок, стелется по паркету (`ball_preset` формата) |

### 9.4 Пресеты стадионов (`stadiums.json.presets`)

`mvp_60x40_classic` (60×40, `classic_lines`, трава) · `arena_boards` (60×40, `arena_boards`, `turf`, потолок 7.5 м) · `futsal_5v5` (75×48, `arena_boards`, `wood`, 5v5) · `street_5v5` (75×48, `arena_boards`, `concrete`, `forbid_slide_tackles`) · `beach_3v3` (60×40, `classic_lines`, `sand_deep`, `free_kick_wall_allowed=false`, `allow_draws=false`) · `sumo_ring` (v2, флаг `false`) · `full_11v11` (105×68, `classic_lines`, `grass_dry`, `offside_enabled=true`).

### 9.5 Game Feel: исправления к п. 4 мастер-плана (F2/F11)

| Было в мастер-плане | Канон v0.3 |
|---|---|
| «Hitstop 33–50 мс + плавный догон» | hitstop **40–90 мс** (`timeScale = 0`), догон 1.15× **запрещён** (F2); после hitstop `renderClock` сразу 1.0 |
| «Squash до 28%» | сжатие по нормали контакта `0.10–0.28` (≤28%), затухание 80 мс — только для `ball_kick`/`post_hit`/`gk_save` |
| «Сужает FOV при заряде» | допустимо: `fov = base − k·chargeRatio²` (≤ 6°), в `design_system.json.presentation.fx` |

### 9.6 Волны реализации (сводка в `mutangol_app_plan.md` §11)

| Волна | Содержание | Gate |
|---|---|---|
| 1 | `package.json`, `tsconfig` strict, `shared/contracts.ts` (заморожен), `design_system.json` | `typecheck`, `lint:core`, `lint:layers` = 0 |
| 2 | M01–M03 + `PolygonScene.ts`, `SnapshotBuffer`, `LookAheadRig` | golden 28 м/с 10°, знак Магнуса, 100k фаззинга |
| 3 | M04–M06 + `JuiceController`, `MatchHUD.tsx`, ввод клавиатура/геймпад | полигон: спринт, пас на ход, кручёный удар |
| 4 | M07–M09 + `HighlightRecorder`, `MatchRuleSet`, форматы 3v3/5v5/11v11 | 100 авто-матчей, реплей-хэш, p99 ≤ 0.3 мс |
| 5 | M10 (`StudioUI.tsx`: формат, `rule_set`, `sand_deep`, Живой Полигон) + roblox-ts/Rojo | CI 1–4 зелёные; слайдер мгновенно меняет траекторию |
| 6 | v2: `feature_flags` (Лунный час, сумо, 5 слотов мутаций, косметика) | рейтинг `lock_control_preset: "pro"` |

### 9.7 Замечания к коду коллеги (принимать только после правок)

| # | Ошибка в предложенном коде | Правка |
|---|---|---|
| 1 | `resolvePlayerDuel` без `dt` и без капсул `0.32` | сигнатура `resolvePlayerDuel(pA, pB, dt, cfg)`, `M_eff`, `T_stab`, `R = J/T_stab` из `gameplay.collision_physics` |
| 2 | `executeStandingTackle` — `dot ≥ 0.79`, `v0 = 8.8`, `actionLockTicks 54`, `recovery 48` — магические | `standing ±37.5° (cos ≥ 0.793)`, `v0 = max(1.25·v, 7.2+2.3·S)`, `recovery 33`, `rehit 12` из `gameplay.tackle_physics` |
| 3 | `events.push({type:"whistle", reason:"foul"})` | канонические `MatchEvent`: `foul`, `out_touch`, `goal_kick`, `set_piece`, `offside`; поля `teamId/playerId/pos/data` |
| 4 | `gkBackpassCount = []` — сброс без правил | сброс при касании соперника/перехвате и при новом владении; счётчик — `[team0, team1]` |
| 5 | `state.tick += 1` после расчёта `clockRemainingSec` | порядок 8 шагов: `… → rules/events → history/clock → tick++` |
| 6 | `ballKind = "loose"` vs контракт `"free"` | единый словарь `BallSnap.state: 'free'|'held'|'in_flight_pass'|'in_flight_shot'|'dead'|'saved'|'goal'` |
| 7 | `stats.xg` в `MatchState` | xG — **вне ядра** (F15): убрать из `MatchState`/`HudSnapshot` |
| 8 | `isOvercharged` / `assistTargetId` в `buildHud` — `false`/`targetReceiverId` всегда | `isOvercharged = chargeRatio > safe_charge_cap` (0.85; пенальти 0.90); `assistTargetId = null` при `control_preset = "pro"` (F4/F8) |
| 9 | `activeFoot` в `PlayerSnap` из `preferredFoot` | из `player.card.fields` + `stats.foot` (F7) |
| 10 | `hitstop` с «плавным догоном» | hitstop 40–90 мс, догон запрещён (F2) |
| 11 | `isPlayerOffside`: `+0.15` и второй защитник | офсайд только при `offside_enabled` и `formatId = "11v11"`; линия — мяч, предпоследний соперник, линия середины поля |
| 12 | `sand_deep` без `futsal_low_bounce` | `physics.json.ball_presets.futsal_low_bounce{e5_mult:0.70}` + `format.ball_preset` |

### 9.8 Статус v0.3

| Пункт | Состояние |
|---|---|
| `config/*.json` | `formats` 3v3/5v5/11v11, `rule_set`, `sand_deep`, `futsal_low_bounce`, `stadiums` +3, `schema_meta` пересчитан, `cfg_hash` пересчитан |
| `mutangol_app_plan.md` | v1.0: 5 слоёв, форматы/`rule_set`, волны 1–6, §10; 1035 полей; §5 M04 + `MatchRuleSet`, M08 — форматы |
| `mutangol_mvp_controls_plan.md` | 1035 полей, ссылка на форматы §9 |
| `корень репо` | не тронут |
