# ПРОМТ ДЛЯ АРХИТЕКТОРА: NODES-MAP — разбор 5 узлов (modes/economy, bodyspec, build.json, formations/roles, memes/locales)

**Режим: PLAN.** Запись **только** в `docs/plan/`. НЕ трогать: код, `core/**`, `stats/**`, `config/*.json`, `roblox/**`, `presentation/**`, `client/**`, `assets/design_system.json`, `tests/**`, `tools/**`, `tsconfig*`, `package.json`. **Существующие планы НЕ править** — противоречия фиксируются списком в новом документе (правки — отдельным шагом после контрольного разбора).

---

## Предусловия (иначе СТОП, сообщить)

1. Отчёт `DOCS-PLAN-SYNC` получен — да.
2. Отчёт единого промта TACTICS v6 + LOCALIZATION + MEMES v3 получен — да (коммит `e488af7`).
3. Отчёт промта №2 (Constructors + Build Configurator) получен — да (коммит `307d028`).
4. `edit` в `docs/plan/` заблокирован → переключить Plan→Build, guard «только `docs/plan/**`».

## Цель

Один сводный документ — **«одна точка правды» по 5 узлам** перед стартом RB-PARALLEL-3 (H10-код): владелец, схема, зависимости, кросс-связи по планам, открытые решения. Не переоткрывать уже принятые решения — только отражать и проверять на расхождения.

## Инварианты (чек-лист §1; перенести из планов, не выдумывать)

1. H8 — предусловие новых конфигов (`modes/economy`-правки, `BodySpecMap`-данные, `build.json`, `formations.json`/`roles.json`, `memes_*.json`, `locales/*.json`, `analytics.json`): генератор + `cfg_hash` (кроме п.2).
2. `build.json`, `memes_*.json`, `locales/*.json`, `commentary*.json` — **не в `cfg_hash`** (в `manifest`/`buildId`).
3. Аркада = конфигурация ядра (`format` + `rule_set` + `control_preset`); Sim/ПК — тот же код, другой `build.json`.
4. Один JSON-источник для Roblox и Sim; UI-адаптер разный.
5. Клиент не считает (I1); метрики — `stats/**`.
6. Мемы = P3 (H4b-стоп-кран: Low без 60 FPS → режется визуал P2/P3, не тикрейт/логика).
7. RU/EN MUST (H10.3, ARCH-RB J); остальные локали — по фазам R1a→R1b→R2→R3.
8. `formats[]` — формат-фильтрация в конфигах, не в коде; `total_football` только hard + 5v5/11v11.
9. Шансы/рандом — только pcg32 матча (`Math.random` запрещён).
10. Phase-gates: 3v3 — дефолтный пресет (R0); каталог 5v5-схем — R1b; 11v11 — R2; архетипы/контрпрессинг/GK — R1b/R2; конструкторы — код после H10, конфиги после H8; UI build-профиля — R1a; мемы — R1b (10 базовых) / R2 (полный).

---

# Структура документа `docs/plan/MUTANGOL_NODES_MAP.md`

**§1. Назначение + инварианты** — чек-лист выше (10 пунктов) + правило: документ обновляется при изменении любого из 5 узлов-планов.

**§2–§6. Узлы** — каждый строго по шаблону:

| Поле | Что |
|---|---|
| (а) Владелец | конфиг-источник + план-владелец (файл в `docs/plan/`) + тикеты |
| (б) Схема/поля | кратко (ключевые поля), со ссылкой на главу плана — без дублирования |
| (в) Зависимости и фазы | H8?, phase-gate, что блокирует/блокируется |
| (г) Кросс-ссылки | какие планы/узлы ссылаются и на что |
| (д) Открытые решения (TBD) | из планов + новые, найденные при сверке |
| (е) Расхождения | противоречия между планами — факт + где написано (план, глава) + вариант решения |

### Узел 1 — `modes/economy`
`modes.json` + экономика/награды; план — `MUTANGOL_MODES_MONETIZATION_PLAN.md` (R0–R3, M-каталог, M0–M3). Обязательно отразить: граница **SessionService / ArcadeMatch** (SessionService = до/после матча; MatchSim+ArcadeMatch = исполнитель; слоты/grace/idle не дублировать); **кэш тура идемпотентен** для наград; **кооп-прогресс в профиле каждого участника**; MF0–MF3; **M-13 → R1c/SHOULD**; Definition of Top (p95 ≤16.6; D1 ≥25% ∧ D7 ≥15% после P1; слепой ≥80%; контраст ≥12) — D1/D7 через Roblox Analytics; «3–5 матчей до косметики, 5–10 сессий до Robux» — ратификация до R1; `memeFrequencyMult`/`globalMemeCooldownSec`/`eventMemeOverride` — описаны в MEMES v3 §C-4 (правка modes.json — отдельным шагом, не здесь).

### Узел 2 — `bodyspec`
Anthropometry + **BodySpecMap**; план — `MUTANGOL_TACTICS_RULES_REFEREE_ANTHRO_PLAN.md` (AN-01/AN-02) + конструктор C5 (CONSTRUCTORS §A-2). Обязательно отразить: BodySpecMap = **версионированный словарь в `shared/hud.ts` vB** (не contracts v1) — **решить до AN-01**; extreme BodySpec **1.65/58 и 2.02/98 vs hard_caps** — сверить и зафиксировать решение; подроли §3 не переписывать (таблица подролей ↔ 16 архетипов — TACTICS §11); `shared/contracts.ts` в заморозках R1 — только точечная санкционная правка.

### Узел 3 — `build.json`
Поля/инварианты/профили — `MUTANGOL_BUILD_CONFIGURATOR_PLAN.md` (§B-1…B-5) + C11. Обязательно отразить: `modes[] ⊆ modes.json` (связь с узлом 1); `modules += memes`, `locales[]` (связь с узлом 5); `manifest (buildId)` ≠ `cfg_hash`; BuildLoader-стоп до старта матча; Sim-профиль после Gate 2; `feature_flags` runtime / build.json над ними.

### Узел 4 — `formations/roles`
`formations.json` + `roles.json` — TACTICS v6 §10–§11 (+ §12–§14 контекст). Обязательно отразить: якоря `formation_uv` 3v3 фиксированы (R0); 5v5-каталог — R1b; 11v11 — R2; 4-4-2 in-possession = 4-2-4/3-2-5 (или «без изменений»); `roles.json` ≠ `gameplay.json:roles_and_traits` (строка-декларация в §11); подроли §3 не удалять; либеро только 5v5/11v11 (§3.2); restDefence 3v3 = 1; клампы 0–360 / 0–1; `expectedByStyle` → `tactics.json` (`counterPress.styles`), формулы → `analytics.json` (после H8); ppda-прочерки 4 стилей → AI-03.

### Узел 5 — `memes/locales`
`memes_situational.json` + `memes_commentary.json` + `locales/<lang>.json` — `MUTANGOL_FOOTBALL_MEMES_PLAN.md` v3 + `MUTANGOL_LOCALIZATION_PLAN.md`. Обязательно отразить: два файла / две оси sit-com × intl-local; `displayKey`/`captionKey` → локали (текстов в memes_*.json нет); blacklist MEM-01 по id + ключам + локали RU/EN; политконтент → policyReview перед MEM-01; частоты 1.0/0.5/0.15/0 + ориентиры 8–12/4–6/1–2/0 (blunder ranked ✗); детерминизм `hash(matchSeed, tick, eventId)`; `modules.memes` в build.json (узел 3); C12 — владелец, после MEM-01; LOC-01…06; озвучка — SHOULD после Gate 2.

**§7. Сводная таблица:** узел × конфиг-источник × план-владелец × H8 (да/нет) × фаза (R0/R1a/R1b/R2) × тикеты × статус (решено/TBD).

**§8. Реестр открытых решений:** единый список «вопрос — где возник — вариант(ы) — кто решает (Architect/techlead) — срок/гейт». Обязательно включить (seed из планов, не исчерпывающий): BodySpec extreme vs hard_caps (до AN-01); BodySpecMap-словарь vB (до AN-01); ratification «3–5/5–10» (до R1); D1/D7 через Analytics; M-13 → R1c; граница SessionService/ArcadeMatch; идемпотентность кэша тура; ppda-4-стиля → AI-03; TBD из LOCALIZATION §B-10; прочее — найти при сверке.

---

## Правила

- **Существующие планы не править.** Расхождения (е) — только в §8 нового документа.
- Ничего не выдумывать: поля/фазы/тикеты — цитатой-ссылкой на план (файл, глава).
- Направляющих вопросов не задавать — список решений генерировать с вариантами.
- Если узел противоречит инварианту §1 — это (е) + вариант фикса, не тихая правка.

## Гейты (DoD)

1. Создан **только** `docs/plan/MUTANGOL_NODES_MAP.md` (§1–§8); прочие файлы не тронуты (`git status`).
2. Все 5 узлов по шаблону (а)–(е); сводная таблица; реестр TBD (seed-список отражён).
3. Чек-лист 10 инвариантов перенесён без изменений сути.
4. **Git (`plan-only`):** один коммит — `docs(plan): nodes map (modes/economy, bodyspec, build.json, formations/roles, memes/locales — owners, schemas, deps, open decisions)`.

## Формат отчёта (≤ 20 строк)

- Предусловия (SYNC / e488af7 / 307d028 / guard): да/нет — 1.
- Файл создан, §1–§8 — да/нет; 5 узлов по шаблону — да/нет — 2.
- Инварианты (10) — да; сводная таблица — да; реестр TBD: N пунктов, из них seed-список отражён — да/нет — 2–3.
- Найденные расхождения: количество + топ-3 одной строкой каждое — 2–3.
- Незакрытое / правки вне нового файла: нет — 1.
- `git status`; hash коммита — 1.

---

## Порядок после

**[этот промт] → отчёт → контрольный разбор (я) на расхождения → точечные фиксы в планы (отдельный промт, если нужны) → RB-PARALLEL-3 (H10-код) не сдвигается.**
