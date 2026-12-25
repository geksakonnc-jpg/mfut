---
doc_id: "specs/ui/ui_map"
domain: "ui_audio_world"
target_product: "both"
summary: "GAP-10: экранная карта менеджера — дерево навигации, день-за-днём, матч-дей HUD, progressive disclosure, адаптация под Roblox/мобильный."
concepts: ["arcade", "drama", "epv", "fatigue", "funnels", "liveops", "scouting", "transfer", "xg"]
depends_on:
  - "game_mechanics/2.8_ux_ui_controls"
  - "game_analytics/M2_engagement_funnels"
  - "specs/experience/match_experience"
last_updated: "2026-12-22"
---

# Экранная карта менеджера (ui_map)

> **Суть документа (TL;DR):** GAP-10. Полное дерево экранов: **меню → карьера (цикл дня: тренировка/[трансфер](../../00_CONCEPTS/transfer.md)ы/[скаутинг](../../00_CONCEPTS/scouting.md)/входящие) → матч-дей (стартовый состав → live HUD → пост-матч) → настройки**. Принципы — progressive disclosure ([2.8 §2.1](../../game_mechanics/2.8_ux_ui_controls.md#21-слоистый-ui-progressive-disclosure)) и mobile-first читаемость ([2.8 §3.1](../../game_mechanics/2.8_ux_ui_controls.md#31-приоритеты-читаемости-мобильный-экран-первый-калибр)); длина сессии — в [воронк](../../00_CONCEPTS/funnels.md)ах [M2 §5](../../game_analytics/M2_engagement_funnels.md#5-правила-проектирования-воронок-чек-лист).

## 1. Дерево навигации

```text
Main Menu
├─ Новая карьера / Продолжить
├─ Настройки (звук, скорость времени, сложность)
└─ Карьера (Hub)
   ├─ День (Day Loop)
   │  ├─ Тренировка (недельный план — C1)
   │  ├─ Состав & Тактика (→ S4-плейбук)
   │  ├─ Трансферы (список/скауты/сделки — C2)
   │  ├─ Входящие (письма, пресса, совет директоров — N2)
   │  └─ Финансы (бюджет, payroll — C3)
   ├─ Матч-дей
   │  ├─ Превью: состав, прогноз, ставки экспертов
   │  ├─ Live HUD (см. §3)
   │  └─ Пост-матч: статистика (xG-бар), реакция прессы
   ├─ Лига (таблицы, календарь — 2.9)
   └─ Профиль клуба (история, трибуны — 04)
```

## 2. День-за-днём (минимальный экран)

Один экран-хаб с4 карточками и одной главной кнопкой «Дальше» — не лабиринт ([2.8 §2](../../game_mechanics/2.8_ux_ui_controls.md#2-полный-менеджер-борьба-с-перегрузом)):

1. **Состав** (11 стартовых + планы замен) — иконки формы/[усталост](../../00_CONCEPTS/fatigue.md)и из C1.
2. **[Трансфер](../../00_CONCEPTS/transfer.md)ы** (крестик сделок, если окно открыто).
3. **[Скаутинг](../../00_CONCEPTS/scouting.md)** (3 приоритетных цели — что обновляется раз в неделю).
4. **Входящие** (непрочитано = число).

Правило: ни один день не требует >3 кликов до «Дальше» `[ДОПУЩЕНИЕ]`.

## 3. Матч-дей HUD (live)

| Элемент | Источник | Позиция |
|---|---|---|
| счёт + время | S1 clock | верх-центр |
| [xG](../../00_CONCEPTS/xg.md)-бар (два числа) | [S2](../simulation/S2_xg_function.md) | под счётом |
| momentum-полоса [tension](../../00_CONCEPTS/drama.md) | [E1 §1](../experience/match_experience.md#1-кривая-напряжения-tension) | над счётом |
| действия матча (лента) | события S1 | правый край |
| кнопки управления | ускорение ×1/×4/×16 ([2.12](../../game_mechanics/2.12_match_time_compression.md#2-коэффициент-сжатия-времени)) | низ-право |

Плотность — [аркад](../../00_CONCEPTS/arcade.md)ный минимализм с приоритетом читаемости ([2.8 §3](../../game_mechanics/2.8_ux_ui_controls.md#3-аркада-roblox-минимализм-hud)); джус и обратная связь — [2.8 §3.2](../../game_mechanics/2.8_ux_ui_controls.md#32-джус-и-обратная-связь).

## 4. Progressive disclosure (слои)

- **Слой1:** счёт/время/события — всем.
- **Слой2:** [xG](../../00_CONCEPTS/xg.md), форма, статистика — по кнопке.
- **Слой3:** [EPV](../../00_CONCEPTS/epv.md)/детали ([мат08](../../football_math_analysis/08_epv.md#1-что-это)) — для «менеджеров-аналитиков», отдельный toggle.

## 5. Стыковка с воронками

- D1-сессия: матч-дей за ≤10 мин `[ДОПУЩЕНИЕ]` — бенчмарк сессий 5–9 мин (M2 §2).
- Входящие как канал реактивации (push-логика [LiveOps](../../00_CONCEPTS/liveops.md)) — [2.17 §3](../../game_mechanics/2.17_procedural_regens_events_liveops.md#3-циклы-удержания-liveops).

## 6. Тесты

- **`test-nav-reach` (pass):** из хаба любой экран ≤3 кликов `[ДОПУЩЕНИЕ]`.
- **`test-day-flow` (pass):** симуляция «новичка» проходит день без подсказок (ручной чек по [2.8 §2.4](../../game_mechanics/2.8_ux_ui_controls.md#24-онбординг-и-доступность)).

## 7. История изменений

- **2026-12-22** — создан (закрывает GAP-10): дерево навигации, day-loop, матч-дей HUD, слои disclosure, связка с M2/2.17.

- **Входные зависимости (на чём базируется этот модуль):** [2.8 §2.1](../../game_mechanics/2.8_ux_ui_controls.md#21-слоистый-ui-progressive-disclosure); [2.8 §3.1](../../game_mechanics/2.8_ux_ui_controls.md#31-приоритеты-читаемости-мобильный-экран-первый-калибр); [M2 §5](../../game_analytics/M2_engagement_funnels.md#5-правила-проектирования-воронок-чек-лист); [E1 §1](../experience/match_experience.md#1-кривая-напряжения-tension); [S2](../simulation/S2_xg_function.md).
- **Исходящие связи (где этот модуль используется):** [GAP-10 аудит](../../../ENGINE_READINESS_GAPS.md); [engine_architecture](../architecture/engine_architecture.md#1-архитектурное-решение-и-почему-не-ecs) — этот модуль используется в «engine_architecture»; [season_storylines](../content/season_storylines.md#1-дуга-сезона-скелет) — этот модуль используется в «season_storylines»; [qa_strategy](../qa/qa_strategy.md#1-пирамида-и-что-она-ловит) — этот модуль используется в «qa_strategy»; [time_scale](../../00_CONCEPTS/time_scale.md#1-канон-и-определение) — этот модуль используется в «time_scale».
