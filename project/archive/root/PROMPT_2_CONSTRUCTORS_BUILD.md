# ПРОМТ №2 ДЛЯ АРХИТЕКТОРА: CONSTRUCTORS + BUILD CONFIGURATOR (два плана)

**Режим: PLAN.** Запись **только** в `docs/plan/`. НЕ трогать: код, `core/**`, `stats/**`, `config/*.json` (в т.ч. `Controls.json`, `modes.json` — правки конфигов НЕ делать; сами конфиги описывать текстом плана), `roblox/**`, `presentation/**`, `client/**`, `assets/design_system.json`, `tests/**`, `tools/**` (в т.ч. `tools/genConfig.ts`, `tools/genRobloxConfig.mjs` — НЕ менять), `tsconfig*`, `package.json`.

---

## Предусловия (иначе СТОП, сообщить)

1. Отчёт `DOCS-PLAN-SYNC` получен — **да** (3 `MUTANGOL_*` в `docs/plan/`, 14 правок).
2. `edit` в `docs/plan/` заблокирован → переключить Plan→Build, guard «только `docs/plan/**`».
3. Оба файла создаются **сразу в `docs/plan/`** — отдельный перенос (бывший SYNC-2) не нужен; если среда записывает вне `docs/plan/` → перенести и отметить в отчёте.

## Контекст (не переоткрывать; уже в `docs/plan/`)

TACTICS v6 (§10–§14), `MUTANGOL_LOCALIZATION_PLAN.md` (RU/EN MUST, `locales/<lang>.json`), `MUTANGOL_FOOTBALL_MEMES_PLAN.md` v3 (два файла мемов, C12, MEM-01…05), README-строки.

Существующие решения: **«один конфиг — один владелец»**; **аркада = конфигурация ядра**; Roblox+Sim = **один JSON-источник, UI разный**; ядро не трогать — только `config/*.json` + `design_system.json` + `build.json` **через генератор**; `feature_flags` = runtime, `build.json` — над ними; **build.json → manifest (buildId), НЕ в cfg_hash**; **H8 — предусловие** конфигов; код конструкторов — **после H10-кода** (параллельно — только со вторым ресурсом; приоритет RB-PARALLEL-3 не меняется); MVP = standard + mapping (решение techlead).

---

# ЧАСТЬ A — новый документ `MUTANGOL_CONSTRUCTORS_PLAN.md` (Plan, `docs/plan/`)

## A-§1. Концепция

Студия Конфигураторов (M10, §3 mutangol_app_plan): 5 модулей + **Живой Полигон**; `tools/genConfig.ts` (этап 7); rule_set-чекбоксы (§188). Конструктор = CRUD + валидация схемы + предпросмотр в Полигоне + экспорт через существующий генератор (генераторы в этом промте не меняются — только план интеграции).

## A-§2. Дерево модулей C1–C12 (нумерация (б); «один конфиг — один владелец»)

| # | Модуль | Владелец |
|---|---|---|
| **C1** | физика / поверхности | `config/physics`-конфиги |
| **C2** | игрок | `player.json` |
| **C3** | команды | `teams.json` |
| **C4** | тактика | `tactics.json` (пороги стилей `counterPress.styles` — из TACTICS v6 §14) |
| **C5** | антропометрия + данные **BodySpecMap** | версионированный словарь (решение C12 SYNC: `shared/hud.ts` vB — здесь данные/конструктор, не код) |
| **C6** | финт-комбинации | `feint_combos.json` |
| **C7** | стадионы / погода | стадионы-конфиги |
| **C8** | ввод | **`Controls.json` — единственный владелец; отдельным тикетом; в этом промте не трогать** |
| **C9** | режимы / геймплей | `modes.json` / `gameplay.json` |
| **C10** | дизайн-система v2 | `design_system.json`, `fx_map`, `audio_map` |
| **C11** | build-профиль + Живой Полигон | `build.json`; Полигон — **без ID** (превью, не экспорт) |
| **C12** | конструктор мемов | `memes_situational.json` + `memes_commentary.json`; привязка `displayKey`/`captionKey` к `locales/<lang>.json`; фаза S — **после MEM-01** (строка из MEMES v3 §C-5; дозакрытие кросс-дока D-1) |

Каждый модуль в плане: поля/схема → валидатор → UI-привязка → Полигон → экспорт → DoD.

## A-§3. Фазы S0–S5

**S0** спека/схема → **S1** валидатор + golden-совместимость (не трогать `tests/golden/*`) → **S2** UI-модуль → **S3** Живой Полигон → **S4** экспорт через генератор → **S5** принятие. Код — после **H10-кода**; данные/конфиги — после **H8**; Controls (C8) — отдельный тикет по согласованию с techlead.

## A-§4. Строки-декларации

Ядро/MatchSim/golden не трогать; генераторы не менять (интеграция — текстом); один JSON-источник для Roblox и Sim, UI разный; feature_flags runtime / build.json над ними; MVP = standard + mapping; phase-gate: конфиги после H8, код после H10.

---

# ЧАСТЬ B — новый документ `MUTANGOL_BUILD_CONFIGURATOR_PLAN.md` (Plan, `docs/plan/`)

## B-§1. Схема `build.json`

`{ buildId, platform, modules[], modes[] ⊆ modes.json, visualTier, featureFlags, content, locales: ["ru","en",...] }`

- `modules[]` — вкл. подсистемы, включая **`memes`** (оба файла MEMES v3) — строка **`modules += memes`** (дозакрытие кросс-дока D-2).
- `modes[]` — только подмножество `modes.json` (валидация при загрузке).
- `locales` — из LOCALIZATION B-§4; `visualTier` на локали не влияет.
- `feature_flags` — runtime; `build.json` — уровень над ними.

## B-§2. BuildLoader-инварианты (валидация при загрузке)

- `ranked` ⇒ `pvp`; `training` ⇒ без наград/прогресса; режим ∈ `modes.json`; модуль ⇒ его зависимости (напр. `memes` ⇒ H8-конфиги существуют); `visualTier` ∈ допустимых; `buildId` уникален в manifest; **профиль обязан проходить до старта матча, ошибка — стоп**.
- **build.json → manifest (`buildId`), НЕ в `cfg_hash`** (детерминизм симуляции не зависит от профиля сборки).

## B-§3. Профили R0…R3

Таблица «фаза × модули × режимы × локали» (R0 MVP: standard/mapping, RU/EN, memes off; R1a: косметика/конструкторы UI, +ES/PT/DE/FR/IT; R1b: контент-модули, +TR/PL/UA/KZ; R2: полный набор, +AR/JA/KO/ZH/HI/ID, RTL). Мемы — по phase-gate MEMES v3 (R1b — 10 базовых, R2 — полный).

## B-§4. Sim/ПК и UI

- **Sim/ПК = отдельный `build.json` после Gate 2** (тот же код, другой профиль — аркада = конфигурация ядра).
- **UI конструктора build-профиля — R1a** (до R1a — редактирование JSON вручную).

## B-§5. Строки-декларации

Один JSON-источник, UI разный; manifest ≠ cfg_hash; H8 — предусловие modules-конфигов; Sim-профиль — после Gate 2; C11 (конструктор build.json) — из CONSTRUCTORS плана, здесь — схема и инварианты.

---

# Гейты и формат отчёта

## Гейты (DoD)

1. Изменены/созданы **только** `docs/plan/MUTANGOL_CONSTRUCTORS_PLAN.md` и `docs/plan/MUTANGOL_BUILD_CONFIGURATOR_PLAN.md` (+ при необходимости строка в `docs/plan/README.md`, если строк на эти два файла нет). Код/конфиги/тесты не тронуты (`git status`).
2. **A:** дерево C1–C12 (C8 = Controls отдельным тикетом; C12 = мемы со ссылкой на MEMES v3); «один конфиг — один владелец»; фазы S0–S5; фазы (код после H10, конфиги после H8); M10-связка (5 модулей + Полигон, `genConfig.ts`, §188).
3. **B:** `build.json`-поля (включая `locales` и `modules += memes`); BuildLoader-инварианты; manifest ≠ cfg_hash; профили R0…R3; Sim отдельный после Gate 2; UI — R1a.
4. **Git (`plan-only`):** один коммит: `docs(plan): constructors plan (C1-C12, one-owner, S0-S5) + build configurator plan (build.json, BuildLoader invariants, R0-R3 profiles, memes+locales modules)`.

## Формат отчёта (≤ 15 строк)

- Предусловия (SYNC / guard): да/нет.
- A: файл создан; C1–C12; один-владелец; S0–S5; фазы H8/H10; M10 — да/нет по пункту.
- B: файл создан; поля build.json; инварианты; manifest ≠ cfg_hash; R0…R3; Sim/Gate 2; UI R1a; `modules += memes` + `locales` — да/нет по пункту.
- Незакрытое: список или «нет».
- `git status` (вне `docs/plan/` — нет); hash коммита.

---

## Порядок после

**[этот промт №2] → разбор узлов (modes/economy, bodyspec, build.json, formations/roles, memes/locales) → RB-PARALLEL-3 (H10-код) не сдвигается.** SYNC-2 отпадает (файлы создаются сразу в `docs/plan/`).
