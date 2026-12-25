---
doc_id: "specs/ai/opponent_managers"
domain: "management_economy"
target_product: "both"
summary: "GAP-6: ИИ-менеджеры-соперники — архетипы, utility-функции решений, рисковые профили, реакции на кризисы, эволюция с сезонами."
concepts: ["club_archetypes", "injuries", "regens", "storylines", "transfer", "utility"]
depends_on:
  - "specs/simulation/S4_agent_decision"
  - "game_analytics/M4_player_behavior_patterns"
  - "football_culture/business/V1_club_business_archetypes"
last_updated: "2026-12-22"
---

# ИИ-соперники-менеджеры (opponent_managers)

> **Суть документа (TL;DR):** GAP-6. Каждый ИИ-клуб получает **профиль** ([архетип](../../00_CONCEPTS/club_archetypes.md) × риск-толерантность × горизонт планирования), который параметризует [utility](../../00_CONCEPTS/utility.md) всех его решений: [трансфер](../../00_CONCEPTS/transfer.md)ы, состав, тактика, кризисы. Тот же математический каркас, что у игрока ([S4](../simulation/S4_agent_decision.md)), но с другими весами — иначе соперник «не чувствуется человеком». Профили калибруются на паттернах игроков ([M4](../../game_analytics/M4_player_behavior_patterns.md)) и [архетип](../../00_CONCEPTS/club_archetypes.md)ах бизнеса ([V1](../../football_culture/business/V1_club_business_archetypes.md)); веса — `[ДОПУЩЕНИЕ]` **D-13**.

## 1. Профиль ИИ-менеджера

```text
profile = { archetype, risk, horizon, loyalty, media_sens }
```

| Параметр | Значения | Влияет на |
|---|---|---|
| `archetype` | Донор / Мешок / Народный / Лифт / Медийный ([V1 §1](../../football_culture/business/V1_club_business_archetypes.md#1-пять-архетипов-жизненные-циклы)) | [трансфер](../../00_CONCEPTS/transfer.md)ный margin, типичные сделки ([C2](../career/transfer_market.md)) |
| `risk` | 0..1 | размер ставок, готовность к риску в переговорах |
| `horizon` | 1..5 лет | [юниор](../../00_CONCEPTS/regens.md)ы vs готовые ([C1](../career/player_development.md)) |
| `loyalty` | 0..1 | частота увольнений тренера, терпимость к падению формы |
| `media_sens` | 0..1 | реакция на прессу/кризис ([V2](../../football_culture/business/V2_media_hype_info_wars.md)) |

Матчевая идентичность — в профиле тактики (наступательный/сдержанный — связка с [M4 §3](../../game_analytics/M4_player_behavior_patterns.md#3-современные-модели-что-использовать)).

## 2. Решения и их utility

Все решения — `choose(argmax(U) + ε·noise)`, как в [S4 §2](../simulation/S4_agent_decision.md#2-общая-формула):

- **[Трансфер](../../00_CONCEPTS/transfer.md):** `U = bid_value(p) − price − wage_ask + hype^media_sens` (см. [C2 §2](../career/transfer_market.md#2-спрос-утилита-ии-клуба)).
- **Состав:** ожидаемые очки следующего матча × `loyalty` к ветеранам (конфликт с ростом [юниор](../../00_CONCEPTS/regens.md)ов при `horizon≥4`).
- **Тактика mid-match:** тот же выбор действий, что у ИИ-агентов поля ([S4 §3](../simulation/S4_agent_decision.md#3-действия-и-утилиты)) — менеджер меняет план, план меняет веса.
- **Увольнение тренера:** при `rollover_score < порога × (1 − loyalty)` `[ДОПУЩЕНИЕ D-13]` — частота увольнений калибруется на реальных лигах (данные — добор GAP-1).

Равновесия и агрессивность — аппарат [мат06](../../football_math_analysis/06_game_theory.md#1-математический-аппарат-и-обоснование).

## 3. Реакции на кризис (сценарии)

| Кризис | Реакция по профилю |
|---|---|
|3 матча без побед | `risk>0.5` → паническая покупка; `risk<0.3` → терпение, ротация |
| [травм](../../00_CONCEPTS/injuries.md)а звезды | `horizon≥3` → доверие [юниор](../../00_CONCEPTS/regens.md)у; иначе — срочный рынок ([C2](../career/transfer_market.md)) |
| финансовый провал | `archetype=Народный` → продажа звёзды; `Мешок` → субсидия (если есть) |
| Медиа-скандал | `media_sens` высокий → публичное заявление, спешные решения ([V2](../../football_culture/business/V2_media_hype_info_wars.md)) |

Кризисные механики как «чувство мира» — [B3 §1](../../football_culture/locker_room/B3_player_coach_psychology.md#1-синдромы-и-состояния-каталог); сезонные [сюжет](../../00_CONCEPTS/storylines.md)ы — [N2](../content/season_storylines.md).

## 4. Эволюция с сезонами

- Профиль не статичен: провал сезона → `risk +0.1` (кап ±0.3), успешный сезон → `horizon +0.5` года `[ДОПУЩЕНИЕ D-13]`.
- Смена президента/[архетип](../../00_CONCEPTS/club_archetypes.md)а клуба — сброс части параметров ([V1 §1](../../football_culture/business/V1_club_business_archetypes.md#1-пять-архетипов-жизненные-циклы)).

## 5. Тесты

- **`test-ai-fit` (pass):** распределение [трансфер](../../00_CONCEPTS/transfer.md)ов ИИ-клубов по возрасту/цене соответствует реальным профилям [архетип](../../00_CONCEPTS/club_archetypes.md)ов (медианная ошибка ≤30%) `[ДОПУЩЕНИЕ]`.
- **`test-ai-no-degenerate` (pass):** за500 сезонов ни один профиль не вырождается в «всегда один и тот же ход» (энтропия решений > порога) `[ДОПУЩЕНИЕ]`.
- **`test-ai-crisis` (pass):** на синтетическом кризисе каждый [архетип](../../00_CONCEPTS/club_archetypes.md) выбирает реакцию из своей строки таблицы §3.

## 6. Граничные случаи

- Два клуба одного [архетип](../../00_CONCEPTS/club_archetypes.md)а — различаются сидом шума, не детерминированно одинаковы.
- Профиль без данных (новый клуб) — дефолт `Сбалансированный` из M4.

## 7. Стыковки

Связка атрибутов клуба — [2.14 §3](../../game_mechanics/2.14_chemistry_partnerships_soft_integration.md#3-обратное-влияние-связок-на-команду-без-читов). Решения на поле — S4. Допущение D-13 — в [реестре](../../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо).

## 8. История изменений

- **2026-12-22** — создан (закрывает GAP-6): профиль из5 параметров, [utility](../../00_CONCEPTS/utility.md) решений, таблица кризисных реакций, сезонная эволюция, `test-ai-fit`.

- **Входные зависимости (на чём базируется этот модуль):** [S4](../simulation/S4_agent_decision.md); [M4 §3](../../game_analytics/M4_player_behavior_patterns.md#3-современные-модели-что-использовать); [V1 §1](../../football_culture/business/V1_club_business_archetypes.md#1-пять-архетипов-жизненные-циклы); [C1](../career/player_development.md); [C2](../career/transfer_market.md).
- **Исходящие связи (где этот модуль используется):** [N2](../content/season_storylines.md); [GAP-6 аудит](../../../ENGINE_READINESS_GAPS.md#p1-нужны-для-полноценного-менеджера); [Реестр D-13](../../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо); [qa_strategy](../qa/qa_strategy.md#1-пирамида-и-что-она-ловит) — этот модуль используется в «qa_strategy»; [00_KB_CHANGELOG](../../00_KB_CHANGELOG.md#1-формат-строки) — этот модуль используется в «00_KB_CHANGELOG».
