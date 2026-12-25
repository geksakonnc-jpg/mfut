# МУТАНГОЛ — План локализации (RU/EN MUST с первого дня; слои 4 + данные) v1.0

Статус: **PLAN** (не код). Дополняет `MUTANGOL_TACTICS_RULES_REFEREE_ANTHRO_PLAN.md`, `MUTANGOL_FOOTBALL_MEMES_PLAN.md`, `ROBLOX_VISUAL_UI_PLAN.md` (H10.3), `ARCH_RB_DECISION.md` (J).

Границы: **презентационный слой** (слой 4 + данные `locales/*.json`). `MatchSim`, `core/**`, `stats/**` не трогать; `MatchEvent` не расширять. `config/locales/*.json`, `config/memes_*.json`, `config/commentary*.json`, `config/analytics.json` — **не в `cfg_hash`** (в `manifest`/`buildId`); влияние на детерминизм симуляции — ноль. **H8 — предусловие** (генератор + `cfg_hash`).

---

## Ключевое решение: два файла мемов + две оси

Мемы делятся **по двум осям**:
1. **Тип доставки:** **голосовые/комментаторские** (`commentary`, префикс `com_`) vs **ситуационные/движенческие** (`situational`, префикс `sit_` — анимация/VFX/жест, без голоса).
2. **Охват:** **интернациональные** (`scope: "intl"`) vs **локальные** (`scope: "local"` + `country`).

| Файл | Что | Охват |
|---|---|---|
| `config/memes_situational.json` | Ситуационные/движенческие (анимация, VFX, жест, поза, бросок, удар, курьёз) — **без голоса** | `intl` + `local/<country>` (поле `scope`) |
| `config/memes_commentary.json` | Голосовые/комментаторские (фразы, реплики, каламбуры, цитаты) — **только текст/титры на MVP**, голос — SHOULD после Gate 2 | `intl` + `local/<country>` (поле `scope`) |

**Почему два файла (не переоткрывать):** разная природа (визуал/анимация vs текст/голос); разная локализация (короткие `displayName`/`description` vs юмор-каламбур); разные риски (VFX-бюджет P3/деградация vs голос-ассеты/модерация/политконтент); разные частоты (ситуационные — чаще, часть вау-воронки; комментаторские — реже, фоновый слой).

**Не дублировать:** общее id-пространство (префиксы `sit_`/`com_`), общие `triggerEvent` (маппинг производных — `MUTANGOL_FOOTBALL_MEMES_PLAN.md` C-§1), общий `copyrightSafe`.

**Правило отбора в `intl`:** узнаваемо на ≥3 континентах / в ≥5 странах; описание — через ситуацию, не через личность/клуб. В `local/<country>` — `country` обязателен; `displayKey`/`captionKey` — через локали (без имён/брендов).

**Правило пополнения (новый мем):** определить оси (sit/com × intl/local) → файл и префикс `id` → `scope`/`country`/`era`/`category`/`trigger`/`rarity`/`formats[]`/`frequencyProfile` → ключи в `locales/<lang>.json` (RU **и** EN обязательны) → blacklist-тест → политический контент = policyReview до MEM-01. Голос (`voiceStatus`) — только после Gate 2.

---

## B-§1. Концепция и границы

- Локализация = **слой 4 + данные** (`locales/*.json`), не ядро. `MatchSim`/`MatchEvent` не трогать.
- **Языки MVP:** RU, EN — MUST (H10.3, ARCH-RB J). Остальные — по фазам (§2).
- **Источник строк:** `locales/<lang>.json`; ключи — `ui.*`, `meme.sit.<id>.*`, `meme.com.<id>.*`, `commentary.*`. **Никаких хардкод-строк** в `presentation/**`, `client/**`, `roblox/**` (grep-чек — расширить).
- **Один JSON-источник** для Roblox и Sim; UI-адаптер разный.
- **Озвучка** — SHOULD, после Gate 2 (звук — ассеты, модерация Roblox).

## B-§2. Языки и фазы

| Фаза | Языки | Что |
|---|---|---|
| **MVP (R0)** | RU, EN | Все UI-строки; `captionKey`/`displayKey` мемов (sit/com); подсказки; настройки; переключение |
| **R1a** | + ES, PT, DE, FR, IT | Локали мемов/UI; тексты без озвучки |
| **R1b** | + TR, PL, UA, KZ | По спросу/аудитории; мемы с учётом страны |
| **R2** | + AR, JA, KO, ZH, HI, ID | Азиатский/арабский рынок; RTL (AR) |
| **R3** | + прочие | По метрикам Roblox Dashboard |

Правило: новый язык — отдельный тикет; перевод — не машинный (ревью носителем/игровым дизайнером); мемы — с учётом культурного контекста.

## B-§3. Схема `locales/<lang>.json`

```json
{
  "lang": "ru",
  "version": "1.0",
  "locale": "ru-RU",
  "fallback": "en",
  "rtl": false,
  "ui": { "menu.quick_match": "Быстрый матч", "menu.settings": "Настройки" },
  "meme": {
    "sit": { "sit_hand_of_fate": { "displayName": "Рука судьбы", "description": "Гол рукой в четвертьфинале." } },
    "com": { "com_why_always_me": { "caption": "Почему всегда я?" } }
  },
  "commentary": { "goal_common": "Гол!", "save_parry": "Сейв!" },
  "settings": { "language": "Язык" }
}
```

- `lang`, `version`, `locale` (BCP-47), `fallback` (`en`), `rtl` (для AR).
- Секции: `ui`, `meme.sit`, `meme.com`, `commentary`, `settings`.
- **Формат-фильтрация:** `meme.sit`/`meme.com` — только id, существующие в `memes_situational.json`/`memes_commentary.json`; отсутствующий ключ → fallback `en`.
- **RTL:** для AR — `rtl: true`; UI-адаптер учитывает.

## B-§4. Интеграция

- **Слой 4:** `presentation/LocaleController.ts` — загрузка `locales/<lang>.json`, `t(key)`, `tMemeSit(id)`, `tMemeCom(id)`, `tCommentary(key)`; fallback `en`; переключение в настройках (H10.3).
- **HUD:** `MatchHUD` — строки через `LocaleController`; ключи мемов — из локалей (не из `memes_*.json` — там только `displayKey`/`captionKey`).
- **Мемы:** `memes_situational.json` → `displayKey` (`meme.sit.<id>`); `memes_commentary.json` → `captionKey` (`meme.com.<id>.caption`); тексты — в локалях; **без имён/клубов/брендов** (`copyrightSafe: true`).
- **Настройки:** язык — в настройках (H10.3); RU/EN MUST; остальные — по фазе.
- **Roblox:** `LocalizationService` (RU/EN); `Experience Guidelines`; **никакого UGC**.
- **Sim/ПК:** тот же JSON; UI-адаптер (Web/клиент).
- **Build:** `build.json` — `locales: ["ru", "en", ...]`; `visualTier` — не влияет на локали.

## B-§5. Озвучка и комментатор (SHOULD, после Gate 2)

- **MVP:** только текст/титры (`commentary` + `meme.com.<id>.caption`); голос — отдельный тикет после Gate 2.
- **Комментатор:** `CommentaryController` (H10.5) — фразы из `locales/<lang>.json:commentary` + `meme.com.<id>.caption`; RU/EN MUST; остальные — по фазе.
- **Ревью:** носитель/игровой дизайнер; без имён/клубов/брендов (`copyrightSafe`).

## B-§6. Phase-gate

| Фаза | Что |
|---|---|
| **R0 (MVP)** | RU/EN — `locales/ru.json`, `locales/en.json`; UI-строки; `displayKey`/`captionKey` мемов; переключение; `LocaleController`; grep-чек хардкод-строк |
| **R1a** | +ES, PT, DE, FR, IT — локали; тексты без озвучки |
| **R1b** | +TR, PL, UA, KZ; мемы с учётом страны |
| **R2** | +AR, JA, KO, ZH, HI, ID; RTL (AR); ревью носителей |
| **R3** | +прочие — по метрикам Roblox Dashboard |

## B-§7. Требования к переводу и культурному контексту

- **Не машинный перевод** — ревью носителем/игровым дизайнером; особенно мемы.
- **Мемы:** `displayName`/`description`/`caption` — без имён/клубов/брендов; `copyrightSafe: true`; культурный контекст — ревью; **политические мемы — на ревью политики Roblox (Experience Guidelines) перед MEM-01; при сомнении — вырезать**.
- **Одинаковые ключи:** все языки — полный набор ключей; отсутствующий ключ → fallback `en`.
- **Плюрализация/род/числа:** RU — падежи; EN — plural; `{count}` — форматирование на клиенте (без вычислений физики).
- **Имена игроков:** только фильтрованные (`DisplayName` — уже в 2.1/H10); в локалях — не хранить имена.

## B-§8. Тикеты

- **LOC-01:** `locales/ru.json`, `locales/en.json` + `LocaleController` — DoD: RU/EN, fallback `en`, переключение; ключи `ui`/`meme.sit`/`meme.com`/`commentary`.
- **LOC-02:** grep-чек хардкод-строк в `presentation/**`, `client/**`, `roblox/**` (расширить H10 grep-чек) — DoD: 0 литералов (кроме fallback-ключей).
- **LOC-03:** +ES, PT, DE, FR, IT — R1a.
- **LOC-04:** +TR, PL, UA, KZ — R1b; RTL (AR) — R2.
- **LOC-05:** комментатор/озвучка (SHOULD, после Gate 2) — `commentary` + `meme.com.<id>.caption`; голос — отдельный тикет.
- **LOC-06:** Sim/ПК UI-адаптер — после Gate 2.

## B-§9. Строки-декларации

Локализация — презентационный слой; `MatchSim`/`MatchEvent` не трогать; H8 — предусловие `locales/*.json` + `memes_*.json`; `locales/*.json`/`memes_*.json`/`commentary*.json` — не в `cfg_hash` (в `manifest`); RU/EN MUST; один JSON-источник для Roblox и Sim; мемы — `displayKey`/`captionKey` + локали; `copyrightSafe`; политические мемы — ревью политики Roblox; озвучка — SHOULD после Gate 2.

## B-§10. TBD

- Языки R1a/R1b/R2 — по метрикам Roblox Dashboard (CCU/retention по регионам) — решение Architect/владелец.
- Озвучка — голос vs титры (объём модерации/ассетов).
- RTL (AR) — UI-адаптер.
- Локали мемов — культурный ревью (носитель) — процесс.
- Sim/ПК — UI-адаптер локалей — после Gate 2.
