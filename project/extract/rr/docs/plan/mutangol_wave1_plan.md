# МУТАНГОЛ — План Волны 1 (Техлид): каркас, `shared/contracts.ts`, `design_system.json`

Версия: 1.0 (Волна 1, заморозка контрактов). Автор: Техлид (маршрутизация `relaymodels`: Архитектор/Техлид — `deepseek-v4-pro`; Core/Client — `deepseek-v4.1-flash-1017`; UI — `mimo-v2.6-flash`).
Статус: **документ-спецификация; Волна 1 выполнена** (ред. 22.12 — прежняя строка «кода TS ещё нет» историческая; канон статуса — `HANDOFF.md`).

## 0. Сверка конфигов — ✅ выполнена

- `cfg_hash e780139c99ec8928` — исторический (канон ныне `manifest.json 0c3bdbd9…`, ред. 22.12); `schema_meta` = **1277 полей (54 curated)**.
- `match.formats` 3v3/5v5/11v11 (`formation_uv`, `ball_preset`, `default_rule_set`) ✓; `match.rule_set` 11 полей (по умолчанию выкл.) + `rule_set_presets` (`arcade_3v3`, `futsal_5v5`, `street_5v5`, `beach_3v3`, `classic_11v11`) ✓.
- `surfaces.json` = 12 (+`sand_deep {e5:0.35, a_roll:2.8}`); `physics.ball_presets.futsal_low_bounce {e5_mult:0.7, R:0.1}`; интегратор `symplectic_euler` kick-first ✓; `stadiums` = 7 (+`futsal_5v5`, `street_5v5`, `beach_3v3`) ✓.
- `player.shot_assist.safe_charge_cap = 0.85`; `stats.foot.preferred ∈ {left,right,both}`; `card.fields.preferredFoot` ✓.

## 1. Каркас TS-проекта

| Файл | Содержание |
|---|---|
| `package.json` | `"type": "module"`, 0 runtime-зависимостей в core; scripts: `typecheck` (`tsc --noEmit -p tsconfig.json`), `lint:core` (`node tools/lintCore.mjs`), `test` (`vitest run`), `dev` (`vite`), `build:roblox` (`rojo build default.project.json -o build/game.rbxl`); devDeps: `typescript, vitest, vite, @roblox-ts/roblox-ts, rojo, @types/node` |
| `tsconfig.json` | `strict:true`, `noUncheckedIndexedAccess:true`, `exactOptionalPropertyTypes:true`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `forceConsistentCasingInFileNames`; `target:ES2020`, `module:ESNext`, `moduleResolution:bundler`, `lib:["ES2020"]` (без DOM); include `core, stats, shared, input, replay, tests` |
| `tsconfig.roblox.json` | extends `tsconfig.json`; `types:[]`, `moduleResolution:node`; include `core, stats, shared, roblox` |
| `default.project.json` | Rojo `name:"Mutangol"`, `tree:{"$path":"roblox"}` (точки входа — Волна 5) |
| `tools/lintCore.mjs` | чистый Node (Windows-safe, без bash), сканирует `core/**` и `stats/**`: запрет `BigInt`, `new Set`, `new Map`, `RegExp`/литерал `/…/` (кроме комментариев), `Date.now()`, `Math.random()`, `performance.now()`; запрет импортов движков/DOM (`three`, `babylonjs`, `react`, `roact`, `@rbxts`, `vite`, `document`, `window`, `navigator`, `HTMLElement`, `Canvas`, `requestAnimationFrame`); запрет литерала `"loose"`/`'loose'` (канон `free`); exit 1 при находке |

## 2. `shared/contracts.ts` (заморозка, `contractVersion = 1`)

Базовое: `uint8/u16/u32 = number`; `Vec3 {x,y,z}` (SI, Y-up); `contractVersion` экспортируется (mismatch у клиента → отказ подключения).

| Тип | Поля |
|---|---|
| `InputFrame` | `tick:u32; playerId:u8; move:{x:i8,z:i8}; buttons:u32; modifiers:u32; dpad:u8; seq:u32` (битмаски из `Controls.json`) |
| `Command` | `playerId:u16; type:ActionId; dir:Vec3; charge:number(0..1); tick:u32; seq:u32` |
| `MatchSnapshot` | `contractVersion; cfgHash:string; tick:u32; epoch:u32; teleportSeq:u32; teleported:boolean; phase:Phase; half:1\|2; clock:{elapsedTicks,inPlayTicks,halfTimeTicks}; score:[number,number]; players:PlayerSnap[]; ball:BallSnap; teamContext:[TeamContext,TeamContext]; cameraHint:CameraHint; activeTactic:TacticId`; `Phase='kickoff'|'in_play'|'dead'|'set_piece'|'half_time'|'full_time'` |
| `PlayerSnap` | `id:u16; teamId:0\|1; role:RoleId; pos; vel; yaw; animState; animPhase(0..1); stamina(0..1); activeFoot:'left'\|'right'\|'both'; flags; chargeRatio; kickCooldownTicks; slideTicks; teleportSeq?`; `animState: idle\|walk\|jog\|run\|sprint\|gk_dive_low\|gk_dive_high\|gk_catch\|gk_parry\|gk_punch\|tackle_slide\|kick_windup\|kick_follow\|stumble\|knockdown\|brake_slide\|shield` (`gk_*` только GK-слот); `flags: {hasBall,shielding,sprinting,sliding,recovering,stunned,knockedDown,gkDive,charging}`; `activeFoot` из `card.fields.preferredFoot` + `stats.foot.preferred` (не `preferredFoot`) |
| `BallSnap` | `pos; vel; spin(рад/с); state:BallState; ownerId:u16\|null; lastTouchTeamId:0\|1\|null; passTargetId:u16\|null; rehitLockTicks:u16; teleportSeq?`; `BallState='free'\|'held'\|'in_flight_pass'\|'in_flight_shot'\|'dead'\|'saved'\|'goal'` |
| `MatchEvent` | дискриминированный union, база `{type,tick,teamId?,playerId?,pos}`; 26 типов: `kickoff, goal, out_touch, out_goal_left, out_goal_right, goal_kick, foul, penalty, ball_held_gk, half_time, full_time, ball_kick, pass, shot, tackle, tackle_hit, slide, stumble, knockdown, post_hit, gk_save, gk_hold_start, set_piece, substitution, offside`; `ball_kick{impulse:Vec3, spin:Vec3, shotType:ShotType, chargeRatio, speed}`; `post_hit{speedBefore, speedAfter, normal:Vec3, pos}`; `gk_save{kind:'catch'\|'parry'\|'punch'\|'smother', speed, pos}`; `goal{teamId, shotSpeed, scorerId}`; `tackle/tackle_hit{tacklerId, clean}`; `set_piece{kind}`; `substitution{inId,outId,teamId}`; `offside{teamId,playerId}`; `ShotType='normal'\|'finesse'\|'power'\|'stunning'\|'chip'\|'low_driven'\|'timed'\|'volley'\|'header'\|'flair'` |
| `hud.*` | `hud.score`; `hud.clock` (без интерполяции, тикает только `in_play`); `hud.half`; `hud.stamina`; `hud.charge{ratio, safeCap, isOvercharged}` (`isOvercharged = ratio > safeCap`); `hud.passTarget{playerId\|null, kind}` (`null` при pro); `hud.tactic`; `hud.setPieceSubstate`; `hud.eventBanner` |
| Сервисные | `TeamContext = {teamId, controlPreset:'rookie'\|'standard'\|'pro', formation}`; `CameraHint = {focusWeight{ball,velocity,openPartner}, fovKickDeg}` |

## 3. `assets/design_system.json` (презентация, чисел ядра нет)

`palette` (bg/surface/border/text/accent/danger/warning/success/team.0/team.1) · `typography` (sans + mono для табло) · `spacing` 8-pt + `radius` + `shadow` · `button` (5 состояний) · `hudTokens` (staminaRing, chargeBar с overcharge-зоной, passTargetMarker, eventBanner, tacticIndicator) · `presentation.fx` (hitstop 40–90 мс `timeScale=0`; slow-mo 0.35× 400–800 мс; trauma `k`/decay −1.8/с/амплитуда `trauma²`; trail/sound порог 22 м/с; fov ≤6°; squash 0.10–0.28, 80 мс) · `animationTokens` · `audioBuses` (master/sfx/crowd/music/whistle + ducking) · `version`+`schema`.

## 4. Моки (UI, только токены `design_system`, без физики)

- `client/ui/MatchHUD.tsx` — табло (score + чистое время), кольцо стамины, шкала заряда (зона `ratio > safeCap`), маркер паса (скрыт в pro), тактика, баннер, панель стандарта + substate, подсказка кнопок из `Controls.json`.
- `client/ui/StudioUI.tsx` — каркас 5 модулей + Живой Полигон (заглушки).

## 5. Крайние случаи

`state="free"` (не `"loose"`); null-поля строго `| null` (не `undefined` при `exactOptionalPropertyTypes`); `assistTargetId=null` при pro; `isOvercharged` от `safe_charge_cap` (пенальти 0.90 из `set_pieces.penalty.overcharge_threshold`); `activeFoot` из card+stats; `gk_*` только у GK; телепорт (`teleported`/`epoch`/`teleportSeq`) → сброс буфера интерполяции (snap); `contractVersion` mismatch → отказ подключения.

## 6. Gate 1 (DoD)

`npm run typecheck` = 0 **и** `npm run lint:core` = 0 → `contracts.ts` + `design_system.json` заморожены → `HANDOFF.md` (≤ 40 строк) → `/new`.

## 7. Исполнители (Волна 1 после утверждения)

| Тикет | Роль | Модель (`relaymodels/…`) | Файлы |
|---|---|---|---|
| W1-1 | Техлид | `deepseek-v4-pro` | `package.json`, `tsconfig.json`, `tsconfig.roblox.json`, `default.project.json`, `tools/lintCore.mjs`, `shared/contracts.ts` |
| W1-2 | UI-дизайнер (`general`) | `mimo-v2.6-flash` | `assets/design_system.json`, `client/ui/MatchHUD.tsx`, `client/ui/StudioUI.tsx` |

Оба тикета независимы по файлам; запускаются параллельно, приёмка — Техлид (typecheck + lint:core).
