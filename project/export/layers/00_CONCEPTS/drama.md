---
doc_id: "00_CONCEPTS/drama"
domain: "rules"
target_product: "both"
summary: "Хаб понятия Драматургия и tension: все упоминания в базе + проекция на наш продукт."
depends_on: []
last_updated: "2026-12-22"
---

# Понятие: Драматургия и tension

> **Суть документа (TL;DR):** Кривая напряжения матча и генератор ключевых моментов — «ощущение футбола». Это хаб-страница для ИИ-агента: **§2 — все упоминания** понятия в базе (ссылки-указатели), **§3 — где понятие работает в нашем продукте**. Читать точечно, не перечитывая базу.

## 1. Канон и определение

Кривая напряжения матча и генератор ключевых моментов — «ощущение футбола». Источник определения: [match_experience.md](../specs/experience/match_experience.md).

## 2. Все упоминания в базе (21 вхождений, 10 файлов)

**00_ARCHITECT_GUIDE.md** (1):
- [00 — ПУТЕВОДИТЕЛЬ СИСТЕМНОГО АРХИТЕКТОРА (единый навигатор базы знаний) › 6. Полный реестр файлов базы (авто-генерация; обновлять при добавлении файлов — чек-лист конституции §6)](../00_ARCHITECT_GUIDE.md#6-полный-реестр-файлов-базы-авто-генерация-обновлять-при-добавлении-файлов-чек-лист-конституции-6) — 1 упом.

**00_ASSUMPTIONS_REGISTER.md** (1):
- [00 — Реестр допущений, проверок и статусов утверждений › 3. Инвентарь: где что лежит сейчас (скан2026-12-22) › 3.1 Числовые допущения `[ДОПУЩЕНИЕ]` (поимённо)](../00_ASSUMPTIONS_REGISTER.md#31-числовые-допущения-допущение-поимённо) — 1 упом.

**00_KB_CHANGELOG.md** (1):
- [00 — ЖУРНАЛ ПРАВОК БАЗЫ ЗНАНИЙ (KB Changelog) › 2. Журнал](../00_KB_CHANGELOG.md#2-журнал) — 1 упом.

**README.md** (1):
- [Слои знаний (layers) — вложенные документы расширения › Индекс документов › `specs/experience/` (СПЕЦИФИКАЦИИ ДВИЖКА — GAP-7)](../README.md#specsexperience-спецификации-движка-gap-7) — 1 упом.

**football_culture/alt_formats_culture/G2_futsal_culture.md** (1):
- [Модуль Г.2 — Культура футзала (бразильская и испанская школы) › 2. Две школы и их эстетика](../football_culture/alt_formats_culture/G2_futsal_culture.md#2-две-школы-и-их-эстетика) — 1 упом.

**football_culture/alt_formats_culture/G3_beach_winter_culture.md** (1):
- [Модуль Г.3 — Культура пляжного и зимнего футбола › 1. Пляжный футбол: шоу и карнавал](../football_culture/alt_formats_culture/G3_beach_winter_culture.md#1-пляжный-футбол-шоу-и-карнавал) — 1 упом.

**foundations/16_air_disasters_rebuild.md** (1):
- [Слой 16 — Авиакатастрофы и возрождение: Суперга, Мюнхен, Замбия › 2. Общая формула возрождения **[А]**](../foundations/16_air_disasters_rebuild.md#2-общая-формула-возрождения-а) — 1 упом.

**game_mechanics/2.27_tactical_periodization.md** (3):
- [(шапка файла)](../game_mechanics/2.27_tactical_periodization.md) — 1 упом.
- [Блок 2.27 — Тактическая периодизация (backlog B-02, P0; поиск23.12) › 2. Морфоцикл (стандарт:1 матч в неделю — Вс)](../game_mechanics/2.27_tactical_periodization.md#2-морфоцикл-стандарт1-матч-в-неделю-вс) — 1 упом.
- [Блок 2.27 — Тактическая периодизация (backlog B-02, P0; поиск23.12) › 4. Применение (обязательная привязка)](../game_mechanics/2.27_tactical_periodization.md#4-применение-обязательная-привязка) — 1 упом.

**specs/experience/match_experience.md** (10):
- [Ощущение матча: дизайн-драматургия (match_experience)](../specs/experience/match_experience.md#ощущение-матча-дизайн-драматургия-matchexperience) — 1 упом.
- [Ощущение матча: дизайн-драматургия (match_experience) › 1. Кривая напряжения (tension)](../specs/experience/match_experience.md#1-кривая-напряжения-tension) — 2 упом.
- [Ощущение матча: дизайн-драматургия (match_experience) › 2. Генератор ключевых моментов (драма)](../specs/experience/match_experience.md#2-генератор-ключевых-моментов-драма) — 1 упом.
- [Ощущение матча: дизайн-драматургия (match_experience) › 3. Тайм-лайн: что видит игрок](../specs/experience/match_experience.md#3-тайм-лайн-что-видит-игрок) — 3 упом.
- [Ощущение матча: дизайн-драматургия (match_experience) › 4. Стыковка с симуляцией](../specs/experience/match_experience.md#4-стыковка-с-симуляцией) — 1 упом.
- [Ощущение матча: дизайн-драматургия (match_experience) › 5. Тесты](../specs/experience/match_experience.md#5-тесты) — 1 упом.
- [Ощущение матча: дизайн-драматургия (match_experience) › 8. История изменений](../specs/experience/match_experience.md#8-история-изменений) — 1 упом.

**specs/ui/ui_map.md** (1):
- [Экранная карта менеджера (ui_map) › 3. Матч-дей HUD (live)](../specs/ui/ui_map.md#3-матч-дей-hud-live) — 1 упом.

## 3. В нашем контексте (продукт)

- Спека GAP-7 — [E1](../specs/experience/match_experience.md): tension-функция, таблица моментов, D-14
- Подача: комментарий [2.10](../game_mechanics/2.10_audio_commentary_atmosphere.md), джус HUD [2.8 §3.2](../game_mechanics/2.8_ux_ui_controls.md#32-джус-и-обратная-связь)
- Приёмка `test-drama-kpis` — [E1 §5](../specs/experience/match_experience.md#5-тесты)

## 4. Смежные понятия

[Сжатие времени матча](time_scale.md), [Фазы матча и матрица P](phases.md), [Сезонные сюжеты](storylines.md), [Дерби](derby.md)

## 5. История изменений

- **2026-12-22** — хаб создан генератором `links_audit/kb_concepts.py` (автосбор упоминаний + курация).

- **Входные зависимости (на чём базируется этот модуль):** [match_experience.md](../specs/experience/match_experience.md).
- **Исходящие связи (где этот модуль используется):** см. §2 — все документы с упоминаниями.
