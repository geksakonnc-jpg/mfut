---
doc_id: "00_CONCEPT_INDEX"
domain: "rules"
target_product: "both"
summary: "Индекс концепт-слоя: термин → хаб (все упоминания + наш контекст). Точка входа ИИ-агента."
depends_on: []
last_updated: "2026-12-22"
---

# 00 — ИНДЕКС ПОНЯТИЙ (CONCEPT INDEX)

> **Суть документа (TL;DR):** 52 проектных понятий → хабы с **всеми упоминаниями** и блоком **«в нашем контексте»**. Первая точка входа архитектора-агента: не держи базу в контексте — держи этот индекс и открытые по запросу хабы.

## Как пользоваться (инструкция для ИИ-агента)

1. В тексте статьи встретилась [ссылка на хаб](00_CONCEPTS/xg.md) → открой его.
2. Термина нет в тексте → найди в таблице ниже → открой хаб.
3. В хабе: **§2** — все упоминания по файлам/секциям (точечно дочитывай нужные),
   **§3** — где понятие работает в НАШЕМ продукте (спеки/тесты/модули),
   **§4** — смежные понятия (пересечения).
4. Спор/дубль с глоссарием: глоссарий `00_GLOSSARY_AND_CONCEPT_MAP.md` даёт
   определение и Source of Truth; хаб — полноту упоминаний и проекцию.
5. Новое понятие → запись в `links_audit/concepts_curated.py` →
   `python3 links_audit/kb_concepts.py && python3 links_audit/migrate_v2.py`.

## Таблица понятий

### Вовлечение

| Понятие | Хаб | Алиасы | Упоминаний |
|---|---|---|---|
| Медиа-волны и хайп | [хаб](00_CONCEPTS/media_hype.md) | `медиа-вол` | 10 |
| Сезонные сюжеты | [хаб](00_CONCEPTS/storylines.md) | `сюжет` | 16 |

### Карьера

| Понятие | Хаб | Алиасы | Упоминаний |
|---|---|---|---|
| FFP / фейр-плей | [хаб](00_CONCEPTS/ffp.md) | `ffp`, `фейр-плей` | 33 |
| Архетипы клубов | [хаб](00_CONCEPTS/club_archetypes.md) | `архетип` | 91 |
| Зарплаты и payroll | [хаб](00_CONCEPTS/wage.md) | `зарплат`, `payroll` | 86 |
| Регены и юниоры | [хаб](00_CONCEPTS/regens.md) | `реген`, `юниор` | 49 |
| Скаутинг | [хаб](00_CONCEPTS/scouting.md) | `скаутинг` | 40 |
| Травмы | [хаб](00_CONCEPTS/injuries.md) | `травм` | 87 |
| Трансферный рынок | [хаб](00_CONCEPTS/transfer.md) | `трансфер` | 126 |
| Форма и усталость | [хаб](00_CONCEPTS/fatigue.md) | `усталост` | 65 |

### Культура

| Понятие | Хаб | Алиасы | Упоминаний |
|---|---|---|---|
| 50+1 | [хаб](00_CONCEPTS/fifty_one.md) | `50+1` | 33 |
| Glazer Out (протесты) | [хаб](00_CONCEPTS/glazer_out.md) | `glazer`, `глейзер` | 14 |
| Болельщики и эмоции | [хаб](00_CONCEPTS/fans.md) | `болельщик` | 57 |
| Дерби | [хаб](00_CONCEPTS/derby.md) | `дерби` | 21 |
| Неписаные правила | [хаб](00_CONCEPTS/unwritten.md) | `неписаные правила` | 6 |
| Пирамида Маслоу | [хаб](00_CONCEPTS/maslow.md) | `маслоу` | 20 |
| Раздевалка | [хаб](00_CONCEPTS/locker_room.md) | `раздевалка` | 37 |
| Сыгранность (chemistry) | [хаб](00_CONCEPTS/chemistry.md) | `сыгранность` | 25 |
| Тифо и хореография трибун | [хаб](00_CONCEPTS/tifo.md) | `тифо`, `хореограф` | 24 |
| Ультрас | [хаб](00_CONCEPTS/ultras.md) | `ультрас` | 22 |

### Метрики

| Понятие | Хаб | Алиасы | Упоминаний |
|---|---|---|---|
| ECE (expected calibration error) | [хаб](00_CONCEPTS/ece.md) | `ece` | 7 |
| EPV (expected possession value) | [хаб](00_CONCEPTS/epv.md) | `epv` | 34 |
| K1–K7 (цели калибровки) | [хаб](00_CONCEPTS/k1k7.md) | `k1`, `k7`, `k1–k7` | 31 |
| OBSO (off-ball scoring opportunity) | [хаб](00_CONCEPTS/obso.md) | `obso` | 29 |
| Pitch control | [хаб](00_CONCEPTS/pitch_control.md) | `pitch control` | 31 |
| PPDA | [хаб](00_CONCEPTS/ppda.md) | `ppda` | 53 |
| Pressure (давление прикрытия) | [хаб](00_CONCEPTS/pressure.md) | `pressure` | 24 |
| xG (expected goals) | [хаб](00_CONCEPTS/xg.md) | `xg`, `expected goals`, `ожидаемые голы` | 144 |
| Монте-Карло | [хаб](00_CONCEPTS/monte_carlo.md) | `монте-карло` | 2 |
| Прессинг | [хаб](00_CONCEPTS/pressing.md) | `прессинг`, `контр-прессинг` | 139 |
| Пуассон (Poisson) | [хаб](00_CONCEPTS/poisson.md) | `пуассон`, `poisson` | 27 |

### Модель матча

| Понятие | Хаб | Алиасы | Упоминаний |
|---|---|---|---|
| Utility (утилита решений) | [хаб](00_CONCEPTS/utility.md) | `утилит`, `utility` | 44 |
| Двухконтурность (full-tick / quick-sim) | [хаб](00_CONCEPTS/two_loop.md) | `двухконтурн`, `quick-sim` | 26 |
| Детерминизм и seed | [хаб](00_CONCEPTS/determinism.md) | `детерминизм`, `seed`, `сид` | 45 |
| Драматургия и tension | [хаб](00_CONCEPTS/drama.md) | `драматург`, `tension` | 21 |
| Мутанты и мемы (CHAOS_MODE) | [хаб](00_CONCEPTS/chaos.md) | `мутант`, `мем`, `chaos_mode`, `хаос-режим` | 120 |
| Сжатие времени матча | [хаб](00_CONCEPTS/time_scale.md) | `тайм-ускорен`, `сжатие времени` | 8 |
| Тик и тикрейт | [хаб](00_CONCEPTS/tick.md) | `тикрейт`, `тик` | 34 |
| Фазы матча и матрица P | [хаб](00_CONCEPTS/phases.md) | `фазовый автомат`, `матрица переходов` | 6 |

### Правила

| Понятие | Хаб | Алиасы | Упоминаний |
|---|---|---|---|
| ВАР (VAR) | [хаб](00_CONCEPTS/var.md) | `вар`, `var` | 34 |
| ИИ-судья | [хаб](00_CONCEPTS/referee_ai.md) | `ии-судья` | 6 |
| Красные карточки | [хаб](00_CONCEPTS/red_cards.md) | `красная карточк` | 5 |
| Офсайд | [хаб](00_CONCEPTS/offside.md) | `офсайд` | 49 |
| Пенальти | [хаб](00_CONCEPTS/penalties.md) | `пенальти` | 79 |

### Продукт

| Понятие | Хаб | Алиасы | Упоминаний |
|---|---|---|---|
| LiveOps-циклы | [хаб](00_CONCEPTS/liveops.md) | `liveops`, `live ops` | 34 |
| Античит | [хаб](00_CONCEPTS/anti_cheat.md) | `античит` | 9 |
| Аркада (ARCADE_ROBLOX) | [хаб](00_CONCEPTS/arcade.md) | `аркад`, `arcade_roblox` | 114 |
| Воронки вовлечения | [хаб](00_CONCEPTS/funnels.md) | `воронк` | 30 |
| Монетизация | [хаб](00_CONCEPTS/monetization.md) | `монетизац`, `arpdau`, `battle pass` | 49 |
| Сервер-авторитет | [хаб](00_CONCEPTS/server_authority.md) | `сервер-авторитет` | 24 |
| Симулятор (FULL_SIM_MANAGER) | [хаб](00_CONCEPTS/sim.md) | `симулятор`, `full_sim_manager` | 75 |
| Удержание (D1/D7/D30) | [хаб](00_CONCEPTS/retention.md) | `удержани`, `retention` | 37 |
