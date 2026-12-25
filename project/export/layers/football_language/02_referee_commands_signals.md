---
doc_id: "layers.football_language.02_referee_commands_signals"
domain: "rules"
target_product: "both"
summary: "Судейский язык: свисток-паттерны, формализованные жесты (IFAB), вербальные команды (Advantage/Play On и практика), флаги ассистента — для referee AI, HUD-иконок и локализации."
concepts: ["offside", "penalties", "red_cards", "var"]
depends_on: ["export/layers/00_CONCEPTS/referee_ai.md", "export/layers/00_CONCEPTS/var.md", "export/layers/00_CONCEPTS/red_cards.md", "export/layers/00_CONCEPTS/offside.md", "export/RULES_AUDIT_PLAN.md", "export/layers/broadcast_our_match/25_broadcast_camera_rules.md"]
last_updated: "2026-12-19"
---

> **Суть документа (TL;DR):** Судья общается свистком + жестом + редкой фразой; формализована LOTG только «Advantage/Play On», жесты — канон, фразы — практика по странам. Это готовая таблица состояний для referee AI и HUD.

# Слой 02 — Судейские команды: свисток, жесты, фразы (и их локализация)

> **Статус:** батч F (2026-12-19), добавлено по инициативе владельца; использование — план §14.11 (тикет E, Волна 6).
> **Дата:** 19.12.2026. Источники — в конце. **[А]** — аналитика.

## Главный тезис

Судья — единственный участник, чья «речь» **нормирована**: жесты и свисток читают игроки, тренеры и зрители на любом языке (это и есть «конституция наблюдения» broadcast25). Вербальный слой минимален: LOTG описывает **только** «Advantage / Play On»; остальные фразы — практика. Для игры это **готовая конечный автомат**: состояние → свисток-паттерн → жест → (опц.) локализованная фраза.

---

## 1. Свисток

- **Длинный/резкий** — серьёзное нарушение; **короткие** — рутинные остановки; свисток **не нужен** для аута/углового/гейт-кика (брать можно без свистка).
- Обязателен: старт/конец тайма, [пенальти](../00_CONCEPTS/penalties.md), остановка игры.
- Длина тона = часть сообщения (серьёзность) **[А]**.

## 2. Жесты (канон; источники — практика IFAB-гайдов)

| Ситуация | Жест |
|---|---|
| Прямой штрафной | рука вперёд **в направлении игры** атакующих |
| Непрямой штрафной | рука **прямо вверх**, держать до касания мяча |
| [Пенальти](../00_CONCEPTS/penalties.md) | чёткое указание **на точку** |
| Угловой | рука под45° вниз к флажку атакующей стороны |
| Гейт-кик | одна рука — к вратарской, другая — в поле |
| **Advantage** | **обе руки вперёд-вверх**, ладонями вперёд + фраза «Play on!/Advantage!» |
| Нет нарушения | (old school) руки за спиной / жест «ничего нет» |
| Замена/пауза | руки, скрещённые над головой, дважды |
| Жёлтая/[красная карточк](../00_CONCEPTS/red_cards.md)а | карточка **над головой**, вытянутая рука |
| Фол (ассистент) | флаг вверх + мелкое махание → направление свободного |
| **Оффсайд (ассистент)** | флаг вверх; после свистка: **45° вверх = дальняя**, **горизонталь = середняя**, **45° вниз = ближняя** зона |

## 3. Вербальные команды

- **Формализовано LOTG:** только **«Advantage» / «Play On»** (объявляется внятно, с жестом; если выгоды нет — возврат к фолу; фол карается на следующей остановке).
- **Практика (не LOTG):** «Easy» (смягчить контакт), «No more of that» (предупреждение группе), «Straight up» (честный верховой), «looked for advantage, saw none» (объяснение позднего свистка), «Clean/nothing there».
- **Важное различение (US-mechanics):** «play on» ≠ «не фол»: «play on» привязан к преимуществу; «фола нет» — молчание/жест **[А]**.
- **Локализация:** жесты — универсальны; фразы судьи — на языке соревнования/настройке локали; игроки кричат своим (→ слой01).

## 4. Применение в нашей игре (→ тикет E, Волна 6; referee AI)

1. **Referee AI state machine:** событие фола/преимущества → выбор: свисток-паттерн + жест-анимация + (опц.) реплика на языке лиги — бэкенд `referee` модуль, фронтенд-анимации судьи.
2. **HUD-иконки:** жесты как пиктограммы решений (угловой/штрафной/[офсайд](../00_CONCEPTS/offside.md)/карточка) — additive HUD (санкционирован RULES_AUDIT).
3. **Ассистенты:** флаг-коды оффсайда (45°/горизонталь/45°) → анимации линейного — читаемость «показать≠доказать» (связь с broadcast25).
4. **Локализация фраз** — слой `football_language` (T-LOC1), общий пул с вызовами игроков.
5. **Свисток-аудио:** паттерны длинный/короткий — в audio_map (2.10).

## Источники (реальные)

- Coaching American Soccer — «Soccer Referee and Assistant Referee Signals»: жесты (direct/indirect, penalty, advantage, карточки, флаг AR с зонами) — https://coachingamericansoccer.com/officiating/soccer-referee-signals/
- JudgeMate — «Football Referee — Signals, Cards & [VAR](../00_CONCEPTS/var.md)» (2026): канон жестов, флаг AR, advantage — https://www.judgemate.com/en/guides/football-referee-guide
- Sportmentary — «Soccer Referee Hand Signals Explained» (2026): LOTG-ссылки (Laws5/6), свисток-практика — https://sportmentary.com/soccer/soccer-basics/soccer-referee-hand-signals/
- BigSoccer — «Referee Phrases» (2007): вербальная практика («play on» vs «advantage», «easy», «no more of that») — https://www.bigsoccer.com/threads/referee-phrases.501905/
- TeachMeSports — «Soccer Referee Signals for Parents» (2026): стартовые сигналы для UI-пиктограмм — https://www.teachmesports.com/sports/soccer/referee-signals/

## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости:** [referee_ai](../00_CONCEPTS/referee_ai.md), [var](../00_CONCEPTS/var.md), [red_cards](../00_CONCEPTS/red_cards.md), [offside](../00_CONCEPTS/offside.md) — каноны; [RULES_AUDIT](../../RULES_AUDIT_PLAN.md) — Этап2 фол-сет; [25 Broadcast Annex E](../broadcast_our_match/25_broadcast_camera_rules.md) — «геометрия истины».
- **Исходящие связи (где это используется):** план `plan_arch_new_plan.md` §13.3 (тикет E) + §14.11; [2.2 форматы](../game_mechanics/2.2_formats_integrator.md) — судейские нюансы per-ruleset; [00_KB_CHANGELOG](../00_KB_CHANGELOG.md#1-формат-строки) — этот модуль используется в «00_KB_CHANGELOG».
