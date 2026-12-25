---
doc_id: "specs/architecture/build_and_publish_pipeline"
domain: "physics_engine"
target_product: "both"
summary: "Тулчейн сборки и публикации: git→TS→rbxtsc→Rojo→.rbxl (наш канон, проверен CI); что из «обязательности Studio» верно, а что нет (сборка и публикация возможны без Studio — Open Cloud API); альтернативы Rojo и их неприменимость к нашему git-first режиму."
concepts: ["determinism"]
depends_on:
  - "gamedev_industry_and_competitors/4.14_roblox_architecture"
  - "specs/architecture/engine_architecture"
last_updated: "2026-12-24"
---

# Тулчейн сборки и публикации (build_and_publish_pipeline)

> **Суть документа (TL;DR):** наш канон — **git (источник истины) → TypeScript → rbxtsc → Rojo 7.8.1 → `build/game.rbxl`**, проверен CI в Linux-песочнице. Обзорная заметка «Studio нельзя заменить» **неточна**: сборку делает `rojo build` (без Studio), публикацию — Open Cloud Place Publishing API (без Studio, но с ограничением по типам инстансов). Studio остаётся обязательной для playtest/smoke (H4b, гейт K) и для инстансов `EditableImage/EditableMesh/PartOperation/SurfaceAppearance/BaseWrap`. Альтернативы (Argon/Azul/браузерные ИИ-конструкторы/другие движки) к нам не применимы.

## 1. Канонический пайплайн (наш стек — проверен, не менять)

```
src/**/*.ts  →  rbxtsc (roblox-ts)  →  out/**/*.lua  →  rojo build  →  build/game.rbxl
```

- **Rojo 7.8.1** — бинарники в `tools/` (linux-x86_64 и win32 .exe, в `.gitignore`), вызов через `tools/rojoBuild.mjs` (выбор бинарника по платформе); `npm run build:roblox` — полный конвейер: genRobloxConfig → rbxtsc → копирование assets/config → rojo build. Сборка доказана в Linux-песочнице: `build/game.rbxl` 487 КБ.
- **CI после правок (4 команды):** `npm run typecheck` · `npm run lint:core` · `npx rbxtsc -p tsconfig.roblox.json` · `npx vitest run`.
- Режим — **«fully managed»** по терминологии официальной доки Roblox: «Git is the source of truth, CI builds and publishes your places» ([create.roblox.com/docs/projects/rojo](https://create.roblox.com/docs/projects/rojo), ред. 14.12.2026). Режим «Partially managed» (код в git, ассеты в Roblox/Team Create) — не наш.
- **Пиннинг версий:** официальная дока рекомендует Rokit (`rokit.toml`) против расхождения версий Rojo между машинами; у нас тот же эффект даёт зафиксированный бинарник + обёртка в git. Rokit — опция, если появятся Linux/Win-машины с частыми обновлениями.

## 2. Семантическая проверка обзорной заметки «альтернативы Studio»

Заметка (сводка внешнего ИИ, 12.2026) утверждала: «Studio — обязательное финальное звено для сборки, тестирования и загрузки». Проверка по фактам:

| Утверждение | Вердикт | Факт |
|---|---|---|
| Сборка только в Studio | **неточно** | `rojo build` собирает `.rbxl`/`.rbxlx` из файловой системы без Studio (доказано CI: `build/game.rbxl`, см. §1) |
| Загрузка/публикация только из Studio | **неточно** | Open Cloud **Place Publishing API** — см. §3 |
| Тестирование/playtest — только Studio | **верно** | H4b-smoke, playtest-гейт (ARCH_RB_DECISION K), визуальное ревью — человек в Studio |
| Rojo + VS Code/Cursor + roblox-ts — основной путь для сложной архитектуры и ИИ-агентов | **верно, это наш стек** | roblox-ts официально: [roblox-ts.com/docs/guides/syncing-with-rojo](https://roblox-ts.com/docs/guides/syncing-with-rojo/) |
| Azul — альтернатива Rojo (Studio как источник) | **не верифицировано** | в официальном списке альтернатив Rojo (rojo.space/docs/v7/rojo-alternatives) Azul нет; не применяем |
| Argon — двухсторонняя синхронизация (VS Code ↔ Studio) | **верно, но не нам** | two-way sync делает Studio источником истины — противоположно нашему git-first; не применяем |
| Lune / rbxmk / Lync — прочие альтернативы | справочно | Lune/rbxmk — рантаймы Luau для пост-обработки `.rbxl` (headless-скрипты); Lync — как Argon. Не нужны текущему пайплайну |
| Браузерные ИИ-конструкторы (Roblox Build, PromptBlox, Obby.fun, Nilo) — прототипы без ПК | **не применимо** | наш класс сложности — полноценный сим (262 vitest-теста, схема 1363 поля); не верифицировано, вне области |
| UEFN / Mixos / Godot — выход из экосистемы | **вне области** | платформа закреплена решением ARCH_RB_DECISION (Roblox-only) |
| Blender — вместо Part-моделирования | отложено | в MVP персонажи — R15/примитивы (ARCH_RB_DECISION L, кастомные ассеты отклонены); Blender — опция пост-MVP для 3D-контента |

## 3. Публикация без Studio (Open Cloud Place Publishing API)

- Эндпоинт: `POST https://apis.roblox.com/universes/v1/{universeId}/places/{placeId}/versions?versionType=Published|Saved`, заголовок `x-api-key`, тело — `.rbxl` (`application/octet-stream`) или `.rbxlx` (`application/xml`). Права ключа: `universe-places` (write) или `universe:publish`; ключ создаётся в Creator Dashboard под пользователем (не группой).
- `versionType=Saved` — версия без публикации игрокам (staging), `Published` — на игроков. Источник: [create.roblox.com/docs/cloud/guides/usage-place-publishing](https://create.roblox.com/docs/cloud/guides/usage-place-publishing).
- **Ограничение:** API **не обновляет** `EditableImage`, `EditableMesh`, `PartOperation`, `SurfaceAppearance`, `BaseWrap` — такие правки только через Studio. В нашем MVP эти типы не используются (нативные Part/R15) — ограничение сейчас не блокирует.
- **Статус у нас:** не подключено. Тикет **T-PUBLISH-OC** (нужен API-ключ и Universe/Place ID владельца) → тогда CI сможет публиковать `build/game.rbxl` без Studio. До тех пор публикация — вручную из Studio.
- Синхронизация «файлы → открытая Studio» (`rojo serve` + плагин) — отдельный сценарий для сессий человека; в CI не используется.

## 4. Границы Studio (что остаётся за ней)

1. **H4b-smoke и playtest-гейт** (ARCH_RB_DECISION C/K): ручной прогон матча, `[Metrics]` p95, контраст, 10+ сессий — человек в Studio.
2. **Инстансы вне Open Cloud API** (§3) — при их появлении.
3. **Визуальное ревью/настройка сцены** в реальном времени (`rojo serve` — синхронизация в открытую Studio).
4. Публикация до момента подключения T-PUBLISH-OC.

## 5. Источники

- [create.roblox.com/docs/projects/rojo](https://create.roblox.com/docs/projects/rojo) — офиц. дока Rojo (ред. 14.12.2026): файл-first, режимы Partially/Fully managed, Rokit.
- [create.roblox.com/docs/cloud/guides/usage-place-publishing](https://create.roblox.com/docs/cloud/guides/usage-place-publishing) — Place Publishing API: эндпоинт, права, ограничения по инстансам.
- [roblox-ts.com/docs/guides/syncing-with-rojo](https://roblox-ts.com/docs/guides/syncing-with-rojo/) — офиц. гайд связки rbxtsc + Rojo.
- [rojo.space/docs/v7/rojo-alternatives](https://rojo.space/docs/v7/rojo-alternatives/) — список альтернатив: Lune, rbxmk, Argon, Lync (Azul отсутствует).
- [github.com/argon-rbx/argon-legacy](https://github.com/argon-rbx/argon-legacy) — Argon: two-way sync VS Code ↔ Studio.
- Связано: [4.14 Roblox-архитектура](../../gamedev_industry_and_competitors/4.14_roblox_architecture.md), [engine_architecture](engine_architecture.md), [determinism_and_saves](determinism_and_saves.md).
