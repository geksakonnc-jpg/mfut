# МУТАНГОЛ

Платформо- и языконезависимое ядро футбола **3v3 / 5v5 / 11v11** (PES-база, без мутантов): детерминированная симуляция 60 Гц, тонкие правила `rule_set`, клиент читает только `MatchSnapshot` + `MatchEvent[]`.

## Структура

```
корень репозитория (относительные пути)
├─ core/            ядро: math, config, physics, sim, ai, input (TS strict, без движков и DOM)
├─ stats/           резолвер статов (20 статов + GK)
├─ shared/          замороженный контракт shared/contracts.ts (contractVersion = 1)
├─ input/           ActionResolver / маски ввода
├─ replay/          ReplayPlayer, StateHistory
├─ tests/           vitest: golden-тесты, фулл-матч, фаззинг
├─ assets/          design_system.json (презентация, без чисел физики)
├─ client/          web-клиент: client/ui (MatchHUD, StudioUI), client/polygon
├─ presentation/    SnapshotBuffer, LookAheadRig, JuiceController (только рендер)
├─ studio/          M10 Студия (конфиг, полигон)
├─ roblox/          roblox-ts точки входа + Rojo (default.project.json)
├─ tools/           lintCore.mjs — CI-линтер ядра
├─ config/          копия канонических config/*.json (11 файлов, cfg_hash)
├─ tsconfig.json         ядро (core, stats, shared, input, replay, tests)
├─ tsconfig.client.json  клиент/презентация/студия (JSX, DOM)
├─ tsconfig.roblox.json  roblox-ts
└─ default.project.json  Rojo
```

Канон плана и конфигов: `docs/plan/` (`mutangol_app_plan.md` v1.0, `mutangol_client_plan.md` v0.3, `mutangol_mvp_controls_plan.md` v0.4; карта — `docs/plan/README.md`). Актуальный статус сборки — `HANDOFF.md` в корне. (Копии документов ранее лежали в глобальной папке `.opencode/plan` владельца; при расхождении приоритет у `docs/plan/`.)

## Команды

| Команда | Что делает |
|---|---|
| `npm run typecheck` | `tsc --noEmit -p tsconfig.json` (ядро) |
| `npm run typecheck:client` | `tsc --noEmit -p tsconfig.client.json` (клиент/UI) |
| `npm run lint:core` | запреты в `core/` и `stats/`: BigInt, Set/Map, RegExp, `Date.now()`, `Math.random()`, движки/DOM, литерал `"loose"` |
| `npm test` | `vitest run` |
| `npm run dev` | Vite (полигон/клиент) |
| `npm run build:roblox` | `rojo build default.project.json -o build/game.rbxl` |

## Инварианты (не нарушать)

1. Клиент читает **только** `MatchSnapshot` + `MatchEvent[]`; никакой физики, голов, фолов и таймера на клиенте.
2. Hitstop / Slow-Mo / тряска / FOV / шлейфы / звук — только рендер (`renderClock`); «catch-up 1.15×» **запрещён**.
3. Числа — только из `config/*.json`; хардкод констант в TS запрещён.
4. `assistTargetId = null` при `control_preset = "pro"`; `isOvercharged = chargeRatio > safe_charge_cap` (0.85; пенальти 0.90).
5. `activeFoot` — из `player.card.fields` + `stats.foot` (не `preferredFoot`).
6. Интегратор — Symplectic Euler kick-first (`v += a·dt; pos += v·dt`), 60 Гц, 2 подшага мяча; Y-up (X — длина, Z — ширина).
7. RNG — PCG32/Mulberry32 (u32, `Math.imul`); в `core/`/`stats/` запрещены BigInt, Set/Map, RegExp, `Date.now()`, `Math.random()`.
8. `BallSnap.state` — канон `"free"` (не `"loose"`); `gk_*` анимации — только у GK-слота.
9. `shared/contracts.ts` — заморожен (меняет только Техлид); при `contractVersion` mismatch клиент отказывает в подключении.
10. Телепорт (`teleported` / `epoch` / `teleportSeq`) → сброс буфера интерполяции (snap).

## Ограничения для исполнителей

- НЕ читать целиком `config/schema_meta.json` и `config/Controls.json` — только срез типов `shared/contracts.ts` и маленькие конфиги.
- Владелец файла — один исполнитель; параллельно — разные файлы.
- Автофильтр до ревью: `npm run lint:core && npm run typecheck && npm test`; упал тест → ошибка сразу исполнителю.
- Маршрутизация моделей (`relaymodels`): Архитектор/Техлид — `deepseek-v4-pro`; Core/Client — `deepseek-v4.1-flash-1017`; UI — `mimo-v2.6-flash`.

## Статус

Волна 1 (каркас + `shared/contracts.ts` + `design_system.json` + моки UI) — Gate 1: `npm run typecheck` = 0, `npm run lint:core` = 0. Дальше — Волна 2: M01–M03 (`core/math/{vec3,rng}.ts`, `core/config/ConfigLoader.ts`, `core/physics/stepBall.ts`, `tests/m03.golden.test.ts`) + `presentation/{SnapshotBuffer,LookAheadRig,JuiceController}.ts`, `client/polygon/PolygonScene.ts`.
