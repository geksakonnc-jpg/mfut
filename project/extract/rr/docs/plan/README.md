# МУТАНГОЛ — карта плановых документов

> **Канон планов теперь здесь:** `docs/plan/` (внутри проекта).
> Ранее документы лежали в глобальной папке `.opencode/plan` на машине владельца (там остались копии + чужие проекты).
> При расхождении — **приоритет у `docs/plan/`**.

## Активный статус

- **`HANDOFF.md`** — текущий статус сборки (обновляется Оркестратором в конце каждой Волны; ≤ 40 строк). Единственный источник правды о том, что сделано.

## Планы и канон

| Документ | Что это |
|---|---|
| `mutangol_app_plan.md` | Главный план приложения: слои, волны, этапы M01–M11, DoD, Roblox Arcade + Sim. |
| `mutangol_client_plan.md` | Слой 4: `presentation/`, `client/ui/`, Game Feel, DoD C1–C8. |
| `mutangol_mvp_controls_plan.md` | Канон управления MVP: физика, символы, порядок тика, раскладки, `Controls.json`. |
| `mutangol_wave1_plan.md` | План Волны 1: каркас TS, `shared/contracts.ts`, `design_system.json`, моки UI. |
| `mutangol_wave2_plan.md` | План Волны 2: M01–M03 + 3D-полигон, точные спецификации и Gate 2. |
| `physics_architecture_report.md` | Архитектурный отчёт: физика + симуляция (справочник). |
| `physics_ball_report.md` | Справочник физики мяча (реалистичные числа, arcade-sim 3v3). |
| `physics_character_report.md` | Справочник физики/перемещения персонажа (60 Гц). |

## Roblox-версия (H9/H10/H14; ядро и Sim не затрагиваются)

| Документ | Что это |
|---|---|
| `ARCH_RB_DECISION.md` | Решения Архитектора A–P, §11a-рекомендация (DataStore слоя 3 с MVP+1), порядок работ, СТОП-правило. |
| `ROBLOX_VISUAL_INDEX.md` | H10.0 — индекс визуального пакета, пиллары «лучший футбольный сим», блокеры и порядок работ. |
| `ROBLOX_VISUAL_PLAN.md` | Базовый H10: VFX мяча/моментов, HUD, воронка, персонажи P1–P10, контент-фабрика. |
| `ROBLOX_VISUAL_ENV_PLAN.md` | H10.1 — стадионы, 12 покрытий, свет, погода, толпа. |
| `ROBLOX_VISUAL_CINEMA_PLAN.md` | H10.2 — камера, кат-камеры, ролики in-engine, повторы, «Кинотеатр». |
| `ROBLOX_VISUAL_UI_PLAN.md` | H10.3 — «сразу матч», первая сессия, тач-UI, RU/EN, настройки, доступность, мета-экраны. |
| `ROBLOX_VISUAL_CHARACTERS_PLAN.md` | H10.4 — R15/Humanoid или примитивный риг, роли/GK, процедурные позы, LOD. |
| `ROBLOX_VISUAL_AUDIO_PLAN.md` | H10.5 — шины, звуки покрытий/погоды, свистки, музыка, стоковые `rbxassetid`/заглушки. |
| `ROBLOX_VISUAL_PERF_PLAN.md` | H10.6 — Low-дефолт на мобилках, бюджеты, culling/LOD, `[Metrics]`, авто-деградация. |
| `ROBLOX_MODES_PLAN.md` | H9 — форматы/режимы, MVP-сессия, привязка к H14 P1–P6. |
| `ROBLOX_META_PLAN.md` | H14 — P1 сохранения/профиль, P2 карьера, P3 клубы, P4 ранкед, P5 события, P6 Robux. |
| `ROBLOX_ARCADE_MVP_PLAN.md` | Базовая Волна 6: транспорт, Luau-бюджет, сборка; расширения — H9/H10/H14. |

## Мастер-планы дополнений (v1.0, 2026-12-20)

| Документ | Что это |
|---|---|
| `MUTANGOL_VISUAL_MASTER_PLAN.md` | Визуальный мастер-план: арт-направление «Clean Broadcast», P0–P3 VFX, фазы V0–V4, бюджеты, QA, тикеты V4-01…V4-07. Зонтик над H10.0–H10.6. |
| `MUTANGOL_MODES_MONETIZATION_PLAN.md` | Режимы как данные (`config/modes.json`): Solo/Co-op/PvP, ~40 режимов, чемпионат и кооп, экономика и free-to-play монетизация только косметикой (M0–M3), тикеты MD-01…MD-20, $M-01…$M-07. |
| `MUTANGOL_TACTICS_RULES_REFEREE_ANTHRO_PLAN.md` | Тактики и ИИ v6: 9 стилей × 3 сложности, поведение ботов и роли, схемы (§10), 16 архетипов (§11), контрпрессинг (§12), вратарская тактика (§13), метрики `stats/**` (§14), правила/разметка/зоны, судейская бригада, `BodySpec` (AI/RL/RF/AN-тикеты). |
| `MUTANGOL_LOCALIZATION_PLAN.md` | Локализация (слой 4 + `locales/<lang>.json`): RU/EN MUST с первого дня, фазы R0–R3, `LocaleController`, `meme.sit`/`meme.com`, `displayKey`/`captionKey`, `copyrightSafe`, H8, LOC-01…LOC-06. |
| `MUTANGOL_FOOTBALL_MEMES_PLAN.md` | Футбольные мемы v3: два файла (`memes_situational` / `memes_commentary`), две оси (sit/com × intl/local), 8 триггеров, частоты по режимам (P3), конструктор C12, MEM-01…MEM-05 + полный справочный каталог (342 записи). |
| `MUTANGOL_CONSTRUCTORS_PLAN.md` | Студия Конфигураторов M10: дерево модулей C1–C12, «один конфиг — один владелец», Живой Полигон (без ID), фазы S0–S5, экспорт через `tools/genConfig.ts` (этап 7). |
| `MUTANGOL_BUILD_CONFIGURATOR_PLAN.md` | Конфигуратор сборки: схема `build.json` (`modules += memes`, `locales`), BuildLoader-инварианты, `manifest (buildId)` ≠ `cfg_hash`, профили R0–R3, Sim-профиль после Gate 2. |

## Демо-пакет «ARCADE FEEL» (активный тикет — для Техлида)

| Документ | Что это |
|---|---|
| `PROMPT_DEMO_BUILD.md` | **Активный тикет DEMO BUILD v3**: Фаза −1 (гигиена WIP), Фаза 0 (верификация 0.1–0.10), Фаза 1 (1.1–1.11), Фаза 2 (headless-батчи режима C), Фаза 3 (Studio smoke, 12 пунктов). Статус: ГОТОВ, НЕ АКТИВЕН до закрытия NODES-FIX, H13, H4c, H4b-script. |
| `SPEC_DEMO_ARCADE.md` | Спека демо v1.3 (справочник): цель «хочется ли играть второй матч», режимы A (1 человек + AI vs боты) и C (бот vs бот), форматы 3v3/5v5, пороги §6/§11, блокеры §10, заморозка §12. |

## Конфиги

- `config/*.json` — канонические конфиги (11 файлов, `cfg_hash` в `config/manifest.json`).
- **ЗАПРЕЩЕНО читать целиком** `config/schema_meta.json` и `config/Controls.json` (тяжёлые; см. `AGENTS.md`).

## Правила

- Инварианты и запреты — `AGENTS.md` (корень проекта).
- Обзор проекта и команды CI — `README.md`.
