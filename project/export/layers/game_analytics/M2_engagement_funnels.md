---
doc_id: "layers.game_analytics.M2_engagement_funnels"
domain: "math_metrics"
target_product: "both"
summary: "Воронки вовлечения и монетизации: бенчмарки удержания D1/D7/D30 (GameAnalytics/Adjust/жанровые полосы), правила построения воронки (onboarding→D1→D7→D30→плательщик), целевые пороги для нашего менеджера [ДОПУЩЕНИЕ] и связь с LiveOps-циклами2.17."
concepts: ["arcade", "funnels", "liveops", "monetization", "retention"]
depends_on: ["export/layers/game_analytics/M1_monetization_analytics.md", "export/layers/game_mechanics/2.17_procedural_regens_events_liveops.md", "export/layers/00_ASSUMPTIONS_REGISTER.md", "export/layers/00_KB_STANDARDS_AND_RULES.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Числовая база воронок: медианное D1≈22%, D7<4%, D30≈0.7% (GameAnalytics2026,2025 данные); топ-25% — D1>30%, D76–7%; Adjust D1=27% для игр; жанровые «хорошие» полосы (мидкор D132–40%). Правила: первый триггер покупки — в первые24 ч, [battle pass](../00_CONCEPTS/monetization.md) — D7-инструмент, события — D14–D30-якоря. Целевые пороги нашего менеджера — `[ДОПУЩЕНИЕ]` (D-06) с планом сверки.

# M2 — Воронки вовлечения и монетизации: бенчмарки и правила

## 1. Источники (снимок2026-12-19)

- **[Tier A]** [GameAnalytics Mobile & PC Gaming Benchmarks2026](https://gameanalytics.com) (данные2025, >16 000 игр, classic [retention](../00_CONCEPTS/retention.md)) — через сводки [innovecs](https://www.innovecsgames.com/blog/mobile-game-retention-benchmarks/), [moonetix](https://moonetix.com/academy/strategy/app-install-retention-benchmarks); выпуск2025 (данные2024, n=11 600) — [gamedevreports](https://gamedevreports.substack.com/p/gameanalytics-mobile-gaming-benchmarks).
- **[Tier A]** Adjust Gaming App Insights2026 (данные2024–2026) и Mobile App Trends — D1/D7/D30 игровых.
- **[Tier B]** [innovecs — жанровые «good»-полосы](https://www.innovecsgames.com/blog/mobile-game-retention-benchmarks/) (агрегация Adjust/Sensor Tower/GameAnalytics).

## 2. Удержание: цифры (2025 данные, classic retention)

| Перцентиль | D1 | D7 | D30 |
|---|---|---|---|
| P25 (слабые) |12.5% |1.7–1.9% |<0.5% |
| **P50 (медиана)** | **≈22%** | **<4%** | **0.68–0.79%** |
| P75 (хорошие) |>30% |6–7% |1.6–1.8% |
| P90 |≈40% |11–12% | — |
| P99 |64–68% |>25% |13–15% |

- Adjust (все игры,2025): **D1=27%**, D7=13%, D14=8%, D30=5%.
- Выпуск2025 (данные2024): топ-25% D1=26.5–27.7% (iOS **31–33%** vs Android25–27%); медиана D7=3.4–3.9% (спад с4–5% в2023 — тренд вниз).
- **Жанровые «good»-полосы** (мидкор/стратегия/RPG): D1 **32–40%**, D7 **10–18%**, D30 **4–9%**; казуал-пазл:27–32/8–14/3–6; экшен/[аркад](../00_CONCEPTS/arcade.md)а:24–30/5–8/1–2.5 ([аркад](../00_CONCEPTS/arcade.md)ы — лучшие D1, слабые долгие).
- Сессии (данные2024): длина — медиана **5–6 мин**, топ-25% **8–9 мин**; мидкор — **6–7 сессий/день** (лучший по частоте).

## 3. Воронка монетизации

1. **Onboarding → D1:** главный удержатель — первая сессия; D1-цель мидкора —32%+ (жанровая полоса §2).
2. **Первый триггер покупки — в первые24 часа** при «пике возбуждения»; **~40% всех IAP-трат приходятся на первые7 дней** ([M1 §2](M1_monetization_analytics.md#2-бенчмарки-f2p-мобайл-все-числа-сводные)); покупки <$5 — импульсные.
3. **D7-якорь — [battle pass](../00_CONCEPTS/monetization.md)/пропуск:** конверсия **12–18%** против2–5% обычной IAP ([M1](M1_monetization_analytics.md#2-бенчмарки-f2p-мобайл-все-числа-сводные)).
4. **D14–D30-якоря — события** (еженедельные/сезонные): удерживают средние полосы; правило GameRefinery — **переплетённые события** (см. [M3 §3](M3_popular_mechanics.md#3-тренды-механик-2025-26)) связывают несколько активностей в один прогресс.
5. **[Воронк](../00_CONCEPTS/funnels.md)а плательщика:** активация → первый триггер24ч → D7-предложение → D30-подписка/пропуск; метить time-to-first-purchase: если конверсии после D14 — точка входа сдвинута, дизайн чинить.

## 4. Целевые пороги нашего менеджера `[ДОПУЩЕНИЕ]`

Реестр **D-06** ([§3.1](../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо)):

| [Воронк](../00_CONCEPTS/funnels.md)а | Цель `[ДОПУЩЕНИЕ]` | Основание | Как проверить |
|---|---|---|---|
| D1 | **≥32%** | жанровая полоса мидкора (§2) | GA-перцентили: попасть в P75+ через30 дней после релиза → `[ПОДТВЕРЖДЕНО]` |
| D7 | **≥10%** | там же | сверка недельной когорты |
| D30 | **≥4%** | там же | месячная когорта |
| Конверсия пропуска | **≥10%** | [battle pass](../00_CONCEPTS/monetization.md)12–18% (§3) | отчёт платформы |
| Доля платящих | **3–5%** | IAP-полоса мидкора ([M1](M1_monetization_analytics.md#2-бенчмарки-f2p-мобайл-все-числа-сводные)) | monthly payer share |

## 5. Правила проектирования воронок (чек-лист)

- [ ] Каждая [воронк](../00_CONCEPTS/funnels.md)а — одна метрика и один владелец (D1 / D7 / пропуск / подписка).
- [ ] Считать **classic [retention](../00_CONCEPTS/retention.md)** (не rolling) — иначе бенчмарки §2 несопоставимы.
- [ ] Разделять каналы: платный vs органика (платные когорты обычно выше).
- [ ] События — не разовые: переплетать2–3 события в общий прогресс ([M3](M3_popular_mechanics.md#3-тренды-механик-2025-26)).
- [ ] Троттлинг и производительность — фактор [удержани](../00_CONCEPTS/retention.md)я ([4.15](../gamedev_industry_and_competitors/4.15_roblox_engine_rules.md#1-источники)).
- [ ] [LiveOps](../00_CONCEPTS/liveops.md)-циклы: дейлики/недельники/сезон — [2.17 §3](../game_mechanics/2.17_procedural_regens_events_liveops.md#3-циклы-удержания-liveops).

## 6. История изменений

- **2026-12-19** — создан M2: таблицы перцентилей D1/D7/D30 (GA2026/Adjust), жанровые полосы,5 правил [воронк](../00_CONCEPTS/funnels.md)и [монетизац](../00_CONCEPTS/monetization.md)ии, целевые пороги D-06 `[ДОПУЩЕНИЕ]` заведены в реестр.

---
## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [M1 Монетизация](M1_monetization_analytics.md#2-бенчмарки-f2p-мобайл-все-числа-сводные) — цифры покупок; [2.17 LiveOps](../game_mechanics/2.17_procedural_regens_events_liveops.md#3-циклы-удержания-liveops) — циклы; [Реестр D-06](../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо) — статус целей; [Конституция §5.3](../00_KB_STANDARDS_AND_RULES.md#53-антигаллюцинации-числа-и-факты) — маркеры.
- **Исходящие связи (где этот модуль используется):** [M3 Популярные механики](M3_popular_mechanics.md#4-механики-для-нашего-менеджера) — чем наполнять [воронк](../00_CONCEPTS/funnels.md)и; [M4 Паттерны](M4_player_behavior_patterns.md#5-применение-к-нашему-проекту) — сегментация; [4.17 Площадка](../gamedev_industry_and_competitors/4.17_roblox_platform_rules.md) — лимиты трат как фактор [воронк](../00_CONCEPTS/funnels.md)и; [season_storylines](../specs/content/season_storylines.md#1-дуга-сезона-скелет) — этот модуль используется в «season_storylines»; [ui_map](../specs/ui/ui_map.md#1-дерево-навигации) — этот модуль используется в «ui_map»; [fans](../00_CONCEPTS/fans.md#1-канон-и-определение) — этот модуль используется в «fans».
