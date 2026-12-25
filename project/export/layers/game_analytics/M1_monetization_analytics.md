---
doc_id: "layers.game_analytics.M1_monetization_analytics"
domain: "math_metrics"
target_product: "both"
summary: "Аналитика монетизации: бенчмарки ARPDAU/IAP-конверсий по моделям F2P (с честной оценкой качества источников) + полная экономика Roblox для разработчика (70/30/90, DevEx $0.0038/$0.0054, paid access, Creator Rewards). Источники: AppsFlyer/Game Growth Advisor/create.roblox.com."
concepts: ["funnels", "monetization"]
depends_on: ["export/layers/gamedev_industry_and_competitors/4.17_roblox_platform_rules.md", "export/layers/game_mechanics/2.5_club_management_economy_atmosphere.md", "export/layers/engine_data/D4_market_injuries_dataset.md", "export/layers/00_KB_STANDARDS_AND_RULES.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Справочные цифры для бизнес-модели менеджера: [ARPDAU](../00_CONCEPTS/monetization.md)-диапазоны по моделям (hypercasual $0.03–0.08 … hybrid-casual $0.15–0.50; для IAP-мидкора публичных бенчмарков НЕТ — модель от своего payer share), IAP-конверсия2–5% (казуал) /5–10% (мидкор), [battle pass](../00_CONCEPTS/monetization.md)12–18%,40% трат — в первые7 дней; плюс щедро документированная экономика Roblox (70% внутриигровых продаж, DevEx $0.0038 за Earned R$). Качество источников помечено честно.

# M1 — Аналитика монетизации: бенчмарки и экономика площадок

## 1. Источники (снимок2026-12-19)

- [Game Growth Advisor — F2P Monetization Models2026](https://gamegrowthadvisor.com/blog/2026-04-02-f2p-monetization-models-comparison-2026/) — [ARPDAU](../00_CONCEPTS/monetization.md)-диапазоны, честный разбор пробелов.
- [Playio — ARPDAU benchmarks](https://blog.playio.co/arpdau-benchmarks-mobile-games), [NextApp — monetization statistics2026](https://blog.nextappinc.com/mobile-game-monetization-statistics/) — сводные диапазоны/конверсии.
- [Roblox Monetize](https://create.roblox.com/docs/monetize), [DevEx](https://create.roblox.com/docs/production/monetization/developer-exchange), [Paid access](https://create.roblox.com/docs/production/monetization/paid-access-local-currency) — экономика площадки.
- Маркеры качества: **[Tier A]** — первичный отчёт измерителя (AppsFlyer/Adjust/GameAnalytics); **[Tier B]** — агрегатор с указанием первоисточника; **[Tier C]** — вторичный обзор (использовать только как ориентир).

## 2. Бенчмарки F2P-мобайл (все числа — сводные)

| Метрика | Диапазон | Качество |
|---|---|---|
| IAP-конверсия (доля DAU с покупкой) | казуал **2–5%**, мидкор **5–10%**, топ-F2P3–5% | [Tier B] |
| [Battle pass](../00_CONCEPTS/monetization.md) конверсия | **12–18%** (в3–6× выше обычной IAP) | [Tier B] |
| Доля трат в первые7 дней после установки | **~40%** всех IAP-трат | [Tier C] |
| Доля топ-плательщиков | **~90% выручки** — у самой верхушки плательщиков (осторожно: «1.8%=95%» — миф без первоисточника, опровергнут GGA) | [Tier B] |
| [ARPDAU](../00_CONCEPTS/monetization.md) hypercasual (ads) | **$0.03–0.08** | [Tier B] |
| [ARPDAU](../00_CONCEPTS/monetization.md) casual ads-only | **$0.01–0.05** | [Tier B] |
| [ARPDAU](../00_CONCEPTS/monetization.md) hybrid-casual (ads+IAP) | **$0.15–0.50** | [Tier B] |
| [ARPDAU](../00_CONCEPTS/monetization.md) IAP-мидкор/казино | **публичного бенчмарка нет** — считать от своего payer share × ARPPU | [Tier A — AppsFlyer: midcore≈90% дохода из IAP, казино≈83%] |
| D90 выручка на пользователя (реклама) | casual **$0.55**, казино $0.47, мидкор $0.40, hypercasual $0.22 | [Tier A — AppsFlyer, окно01.2025–03.2026] |
| D90 покупки на платящего | казино **$11.40**, мидкор $9.80, casual $7.26 | [Tier A — AppsFlyer] |
| Доля игр с гибридной моделью | AppsFlyer: **<30%** (casual33%); TopOn (H1'25): **72%** разработчиков «IAP+ads» — **расхождение источников, не усреднять** | [Tier A×2] |

**Правило чтения:** рекламный [ARPDAU](../00_CONCEPTS/monetization.md) = показы × eCPM /1000; IAP-[ARPDAU](../00_CONCEPTS/monetization.md) = конверсия × ARPPU; **дельфин-выбросы искажают среднее** — всегда смотреть7-дневное скользящее и [ARPDAU](../00_CONCEPTS/monetization.md) без топ-1% плательщиков.

## 3. Экономика Roblox для разработчика

| Канал | Доля разработчика | Источник |
|---|---|---|
| Продажи внутри опыта (Robux) | **~70%** | [Monetize docs](https://create.roblox.com/docs/monetize) |
| Marketplace (аватары/модели/плагины) | **30%** (Creator Store плагины —100% net) | там же |
| Продажи за реальные деньги (paid access, плагины) | **до90%** | там же |
| Paid access (local currency) | **$9.99→50%, $29.99→60%, $49.99→70%** | [Paid access](https://create.roblox.com/docs/production/monetization/paid-access-local-currency) |
| Creator Rewards (engagement) | выплаты за вовлечённость — канал «для новичков» | Monetize docs |
| Реклама в опыте | Rewarded Video/Billboard; доля — по правилам площадки | там же |

**DevEx (вывод средств):** курс **$0.0038 за1 Earned Robux** ($114 за30 000), для покупок US-игроков18+ — **$0.0054**; требования:13+, ≥30 000 Earned Robux, публичные игры, ≤1 заявки/месяц ([DevEx docs](https://create.roblox.com/docs/production/monetization/developer-exchange)). Правила площадки — [4.17 §5](../gamedev_industry_and_competitors/4.17_roblox_platform_rules.md#5-правила-монетизации-площадкой).

## 4. Выбор модели для футбольного менеджера (выводы)

1. **Профиль — мидкор:** IAP-доминант + косметика/пропуски; конверсия-цель — из полосы5–10% (см. [M2 §4](M2_engagement_funnels.md#4-целевые-пороги-нашего-менеджера-допущение)).
2. **Roblox-версия:** ставка на passes/developer products (70%) + Creator Rewards как ранний канал; гача — только со шансами100% ([4.17 §5](../gamedev_industry_and_competitors/4.17_roblox_platform_rules.md#5-правила-монетизации-площадкой)).
3. **Не смешивать** рекламный и IAP [ARPDAU](../00_CONCEPTS/monetization.md) в одной метрике; не брать чужие бенчмарки чужой модели.
4. Цены/экономика симуляции — модель [D4](../engine_data/D4_market_injuries_dataset.md#2-модель-трансферной-стоимости-допущение); анти-инфляция — [2.15 §4](../game_mechanics/2.15_balance_constants_tables.md#4-анти-инфляционный-баланс-экономики-и-прогрессии).

## 5. Что измерять с первого дня (чек-лист)

- [ ] [ARPDAU](../00_CONCEPTS/monetization.md) (общий и без топ-1%), payer share, time-to-first-purchase.
- [ ] Конверсия в [battle pass](../00_CONCEPTS/monetization.md)/пропуск отдельно от прочей IAP.
- [ ] D90 LTV-когорты (реклама и покупки раздельно).
- [ ] Эксперименты — только когортно (иначе каннибализм не виден).

## 6. История изменений

- **2026-12-19** — создан M1:11 бенчмарков F2P с маркерами качества [Tier A/B/C] + таблица экономики Roblox (70/30/90, DevEx, paid access); расхождение TopOn↔AppsFlyer зафиксировано, не усреднено.

---
## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [4.17 Правила площадки](../gamedev_industry_and_competitors/4.17_roblox_platform_rules.md#5-правила-монетизации-площадкой) — легальные рамки; [2.5 Экономика клуба](../game_mechanics/2.5_club_management_economy_atmosphere.md#22-финансы-и-инфраструктура) — внутриигровые деньги; [D4 Модель рынка](../engine_data/D4_market_injuries_dataset.md) — цены игроков; [Конституция §5.3](../00_KB_STANDARDS_AND_RULES.md#53-антигаллюцинации-числа-и-факты) — маркеры источников.
- **Исходящие связи (где этот модуль используется):** [M2 Воронки](M2_engagement_funnels.md#3-воронка-монетизации) — куда ведём; [4.16 Правила приложений](../gamedev_industry_and_competitors/4.16_roblox_app_writing_rules.md#7-применение-к-футбольному-менеджеру) — Roblox-каналы; [D0 Чек-лист полноты](../engine_data/D0_engine_data_schema.md#7-чек-лист-полноты-gap-1-живой) — GAP-1; [M3_popular_mechanics](M3_popular_mechanics.md#1-источники-снимок2026-12-19) — этот модуль используется в «M3_popular_mechanics»; [M4_player_behavior_patterns](M4_player_behavior_patterns.md#1-источники-снимок2026-12-19) — этот модуль используется в «M4_player_behavior_patterns»; [transfer_market](../specs/career/transfer_market.md#1-формула-цены-канон) — этот модуль используется в «transfer_market»; [wage_model](../specs/career/wage_model.md#1-формула-зарплаты) — этот модуль используется в «wage_model»; [funnels](../00_CONCEPTS/funnels.md#1-канон-и-определение) — этот модуль используется в «funnels»; [wage](../00_CONCEPTS/wage.md#1-канон-и-определение) — этот модуль используется в «wage».
