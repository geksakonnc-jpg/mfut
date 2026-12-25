# МУТАНГОЛ — Конфигуратор сборки (`build.json`, BuildLoader, профили R0–R3) v1.0

Статус: **PLAN** (не код). Дополняет `MUTANGOL_CONSTRUCTORS_PLAN.md` (C11 — UI build-профиля), `MUTANGOL_LOCALIZATION_PLAN.md` (B-§4), `MUTANGOL_FOOTBALL_MEMES_PLAN.md` v3, `MUTANGOL_MODES_MONETIZATION_PLAN.md`, `ARCH_RB_DECISION.md`.
Границы: только план (`docs/plan/`); код/конфиги/тесты не трогать. **Один JSON-источник для Roblox и Sim, UI разный**; **H8 — предусловие** modules-конфигов; Sim-профиль — после Gate 2.

---

## B-§1. Схема `build.json`

```json
{
  "buildId": "rb-arcade-r0",
  "platform": "roblox",
  "modules": ["physics", "player", "teams", "tactics", "bodies", "feints", "stadiums", "input", "modes", "design_v2", "memes"],
  "modes": ["arcade_3v3", "futsal_5v5"],
  "visualTier": "low",
  "featureFlags": { "memes": false },
  "content": { "catalog": "mvp" },
  "locales": ["ru", "en"]
}
```

- `buildId` — уникальный идентификатор профиля сборки (уникален в `manifest`).
- `platform` — целевая платформа (`roblox`; Sim/ПК — отдельный профиль после Gate 2).
- **`modules[]`** — вкл. подсистемы, включая **`memes`** (**`modules += memes`** — оба файла MEMES v3: `memes_situational.json` + `memes_commentary.json`, дозакрытие кросс-дока D-2); при `memes` не в списке цепочка мемов не стартует. **Канон (NODES-FIX A-3): массив строк; объект `modules{}`/`modules.memes: bool` не используется; `locales` в схеме `build.json` — ровно один раз (корневой `locales[]`, без дубля в `content`).**
- **`modes[]`** — только подмножество `modes.json` (валидация при загрузке); режимы берутся по `id` из `modes.json`.
- **`locales`** — из `MUTANGOL_LOCALIZATION_PLAN.md` B-§4 (`locales: ["ru","en",...]`, RU/EN MUST в R0); `visualTier` на локали **не влияет**.
- `visualTier` — `low` / `med` / `high` (влияет на «тяжесть» визуала, включая мемы: Low — только текстовые/простые; High — VFX; мемы = P3).
- `featureFlags` (и `feature_flags.json`) — **runtime**; `build.json` — уровень **над ними** (профиль сборки).
- `content` — состав контента (каталог/наборы; ссылки, не копии конфигов).

---

## B-§2. BuildLoader-инварианты (валидация при загрузке)

Проверяются при загрузке профиля **до старта матча**; любая ошибка → **стоп** (матч не стартует), понятная диагностика.

1. **`ranked` ⇒ `pvp`** (режим ranked допустим только с pvp-составом).
2. **`training` ⇒ без наград/прогресса** (никаких наград/XP/прогресса в training-режимах).
3. **Режим ∈ `modes.json`** (каждый `id` из `modes[]` существует; лишние/неизвестные — ошибка).
4. **Модуль ⇒ его зависимости** (напр. `memes` ⇒ H8-конфиги `memes_situational.json`/`memes_commentary.json` существуют и валидны; `design_v2` ⇒ `design_system.json` v2; `tactics` ⇒ `tactics.json`; и т.д. по дереву C1–C12).
5. **`visualTier` ∈ допустимых** (`low`/`med`/`high`); несовместимые комбинации — ошибка.
6. **`buildId` уникален в `manifest`** (повтор/коллизия — ошибка).
7. **Профиль обязан проходить валидацию до старта матча; ошибка — стоп.**

**Инвариант хеша:** **`build.json → manifest (buildId)`**, **НЕ в `cfg_hash`** — детерминизм симуляции не зависит от профиля сборки; `cfg_hash` считается только по каноническим `config/*.json`; `locales/*.json`, `memes_*.json`, `commentary*.json`, `build.json` — в `manifest`/`buildId`.

---

## B-§3. Профили R0…R3 (фаза × модули × режимы × локали)

| Фаза | Модули | Режимы | Локали | Примечания |
|---|---|---|---|---|
| **R0 (MVP)** | базовые: физика, игрок, команды (миним.), тактика (без расширенных фаз), ввод (`standard` + маппинг), режимы, дизайн v1 | `standard` + маппинг (`arcade_3v3` пресет по умолчанию; `futsal_5v5` / `street_5v5` — по rule_set); **memes off** | **RU, EN (MUST)** | без DataStore/Robux; `visualTier` low на мобилках; `tools/genRobloxConfig.mjs`/`tools/genConfig.ts` как есть |
| **R1a** | + косметика, **UI конструкторов** (C1–C12 по фазам S; C11 UI build-профиля — R1a) | + стандартные режимы | **+ ES, PT, DE, FR, IT** | тексты без озвучки (LOC-03) |
| **R1b** | + контент-модули: схемы 5v5 (TACTICS v6 §10), архетипы (§11), контрпрессинг (§12), GK (§13), **memes** (оба файла; 10 базовых мемов в аркаде, MEM-01/MEM-02) | + аркада/ивенты | **+ TR, PL, UA, KZ** | H8 обязателен; локали мемов RU/EN (LOC-01) |
| **R2** | полный набор: 11v11-схемы, полный каталог мемов (20+), матрица частот всех режимов, конструктор C12; метрики `stats/**` (отдельная санкция) | полный набор `modes.json` | **+ AR, JA, KO, ZH, HI, ID (RTL — AR)** | LOC-04; RTL UI-адаптер |
| **R3** | расширения по метрикам | по метрикам Roblox Dashboard | + прочие языки | решение Architect/владелец |

Мемы — по phase-gate MEMES v3: **R0 — off**, **R1b — 10 базовых в аркаде**, **R2 — полный каталог + конструктор C12**; частоты по режимам (`memeFrequencyMult`/`globalMemeCooldownSec`, MEMES v3 §C-4).

---

## B-§4. Sim/ПК и UI

- **Sim/ПК = отдельный `build.json` после Gate 2** (тот же код ядра, другой профиль — **аркада = конфигурация ядра**; UI-адаптер разный, JSON-источник один).
- **UI конструктора build-профиля (C11) — R1a**; до R1a — редактирование `build.json` вручную (JSON).
- UI конструктора не меняет генераторы; экспорт — существующими `tools/genConfig.ts` / `tools/genRobloxConfig.mjs`.

---

## B-§5. Строки-декларации

Один JSON-источник, UI разный; **`manifest` ≠ `cfg_hash`** (`build.json` → `buildId` в manifest, не в `cfg_hash`); **H8 — предусловие** modules-конфигов; **Sim-профиль — после Gate 2**; **C11 (конструктор `build.json`) — из `MUTANGOL_CONSTRUCTORS_PLAN.md`** (здесь — схема и инварианты); **`modules += memes`** (оба файла MEMES v3) и **`locales`** (LOCALIZATION B-§4) — в составе `build.json`; MVP = `standard` + маппинг; `ranked` ⇒ `pvp`; `training` ⇒ без наград/прогресса; ошибка загрузки профиля — стоп до старта матча.
