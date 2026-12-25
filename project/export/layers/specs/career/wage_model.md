---
doc_id: "specs/career/wage_model"
domain: "management_economy"
target_product: "both"
summary: "GAP-5: зарплатная модель — формула зарплаты, зарплатный потолок к выручке, рост по контрактам, влияние на бюджет и трансферный рынок."
concepts: ["club_archetypes", "fans", "ffp", "funnels", "injuries", "transfer", "utility", "wage"]
depends_on:
  - "specs/career/transfer_market"
  - "game_mechanics/2.5_club_management_economy_atmosphere"
  - "game_analytics/M1_monetization_analytics"
last_updated: "2026-12-22"
---

# Зарплатная модель клуба (wage_model)

> **Суть документа (TL;DR):** GAP-5, часть2 из2. [Зарплат](../../00_CONCEPTS/wage.md)а игрока — `f(атрибуты, роль, возраст, лига, звёздность)`; клуб живёт под потолком `wage_bill ≤ X% выручки` (фин[фейр-плей](../../00_CONCEPTS/ffp.md)-инспирация), [зарплат](../../00_CONCEPTS/wage.md)ы растут по контракту и при переподписании. Коэффициенты — `[ДОПУЩЕНИЕ]` **D-12**; выручка — из [M1](../../game_analytics/M1_monetization_analytics.md) и [2.5 §2.2](../../game_mechanics/2.5_club_management_economy_atmosphere.md#22-финансы-и-инфраструктура).

## 1. Формула зарплаты

```text
wage(p, club) = base(attr_score)
              × role_factor(pos)            # голкипер/ВТ дороже [ДОПУЩЕНИЕ D-12]
              × age_curve(age)              # пик → рост с опытом, после33 ↓
              × star(p)                     # звезда ×1.5–3 [ДОПУЩЕНИЕ]
              × league_index(league)        # Топ-лиги ×2–4 [ДОПУЩЕНИЕ]
              × club_tier(club)             # бюджет клуба
```

- `base(attr)` — та же степенная шкала, что в цене ([C2 §1](transfer_market.md#1-формула-цены-канон)), но с меньшим показателем ([зарплат](../../00_CONCEPTS/wage.md)а растёт медленнее цены): `γ_wage ≈1.8` `[ДОПУЩЕНИЕ]`.
- Звёздность — не атрибут, а функция от гол/пасов и медийности ([V2](../../football_culture/business/V2_media_hype_info_wars.md)).

## 2. Зарплатный потолок (правило клуба)

```text
wage_bill(состав18–25) ≤ 0.6 × recurring_revenue   # [ДОПУЩЕНИЕ D-12]0.55–0.70
recurring_revenue = TV + спонсоры + билеты + (доля IAP клуба из M1)
```

- Превышение → штрафы/запрет регистрации новых ([2.6](../../game_mechanics/2.6_world_structure_leagues.md) — регламенты лиг как источник истины для лимитов).
- Выручка и [воронк](../../00_CONCEPTS/funnels.md)а — [M1](../../game_analytics/M1_monetization_analytics.md), [болельщик](../../00_CONCEPTS/fans.md)и как база выручки — [04 §1](../../society_media/04_fans_emotions_society.md#1-за-что-любит-простой-народ-механика-чувства).

## 3. Динамика контракта

| Событие | Изменение |
|---|---|
| продление (18–30 мес до конца) | `wage ×(1 + raise)` , `raise` =5–15% `[ДОПУЩЕНИЕ]` |
| переподписание после пикового сезона | до ×1.4 (кросс-клемма с [C2](transfer_market.md) спросом) |
| [травм](../../00_CONCEPTS/injuries.md)а >6 мес | шанс снижения роли, без автоснижения [зарплат](../../00_CONCEPTS/wage.md)ы (жёсткость контракта) |
| понижение в классе (религация) | `league_index ↓`, пересмотр через1 окно |

Контрактные переговоры — тот же паттерн [utility](../../00_CONCEPTS/utility.md)+шум, что и решения агентов ([S4 §3](../simulation/S4_agent_decision.md#3-действия-и-утилиты)).

## 4. Тесты

- **`test-wage-fit` (pass):** на публичных вилках [зарплат](../../00_CONCEPTS/wage.md) лиг (данные — добор GAP-1) медианная ошибка ≤35% `[ДОПУЩЕНИЕ]`.
- **`test-wage-ceiling` (pass):** ни один ИИ-клуб не превышает потолок дольше2 окон подряд (исключение — [архетип](../../00_CONCEPTS/club_archetypes.md) «мешок» с допустимым дефицитом, [V1 §1.2](../../football_culture/business/V1_club_business_archetypes.md#12-клуб-мешок-госкорпорация)).
- **`test-wage-share` (pass):** топ-3 [зарплат](../../00_CONCEPTS/wage.md)ы клуба = 45–65% [payroll](../../00_CONCEPTS/wage.md) `[ДОПУЩЕНИЕ]`.

## 5. Граничные случаи

- Свободный агент без клуба — [зарплат](../../00_CONCEPTS/wage.md)а = рынок без `club_tier`.
- Дублирующий состав (U21) — отдельный [payroll](../../00_CONCEPTS/wage.md) с потолком30% от основного `[ДОПУЩЕНИЕ]`.

## 6. Стыковки

Цена [трансфер](../../00_CONCEPTS/transfer.md)а и [зарплат](../../00_CONCEPTS/wage.md)а связаны через `wage_ask` в [утилит](../../00_CONCEPTS/utility.md)е покупателя ([C2 §2](transfer_market.md#2-спрос-утилита-ии-клуба)). Бюджет клуба — [2.5 §2.2](../../game_mechanics/2.5_club_management_economy_atmosphere.md#22-финансы-и-инфраструктура). Допущение D-12 — в [реестре](../../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо).

## 7. История изменений

- **2026-12-22** — создан (закрывает GAP-5, часть2): формула [зарплат](../../00_CONCEPTS/wage.md)ы, потолок [payroll](../../00_CONCEPTS/wage.md)/revenue, динамика контрактов, `test-wage-fit`.

- **Входные зависимости (на чём базируется этот модуль):** [C2](transfer_market.md); [2.5 §2.2](../../game_mechanics/2.5_club_management_economy_atmosphere.md#22-финансы-и-инфраструктура); [M1](../../game_analytics/M1_monetization_analytics.md); [S4 §3](../simulation/S4_agent_decision.md#3-действия-и-утилиты).
- **Исходящие связи (где этот модуль используется):** [C2 §2](transfer_market.md#2-спрос-утилита-ии-клуба); [N2](../content/season_storylines.md); [GAP-5 аудит](../../../ENGINE_READINESS_GAPS.md#p1-нужны-для-полноценного-менеджера); [Реестр D-12](../../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо); [player_development](player_development.md#1-модель-атрибута-канон) — этот модуль используется в «player_development»; [name_generation](../content/name_generation.md#1-игроки-национальный-пайплайн) — этот модуль используется в «name_generation»; [monetization](../../00_CONCEPTS/monetization.md#1-канон-и-определение) — этот модуль используется в «monetization».
