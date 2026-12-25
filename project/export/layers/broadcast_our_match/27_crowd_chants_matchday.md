---
doc_id: "layers.broadcast_our_match.27_crowd_chants_matchday"
domain: "ui_audio_world"
target_product: "both"
summary: "Стадионные кричалки/ритуалы: типы (call-and-response, хоры capo, гимны, минуты молчания), функции давления/поддержки, матчдей-ритуалы — контент для крауд-аудио, эфира и атмосферы."
concepts: ["derby", "pressing", "pressure", "tifo", "ultras"]
depends_on: ["export/layers/00_CONCEPTS/fans.md", "export/layers/00_CONCEPTS/ultras.md", "export/layers/00_CONCEPTS/tifo.md", "export/layers/00_CONCEPTS/drama.md", "export/layers/game_mechanics/2.10_audio_commentary_atmosphere.md", "export/layers/broadcast_our_match/25_broadcast_camera_rules.md"]
last_updated: "2026-12-19"
---

> **Суть документа (TL;DR):** Кричалки — это **программируемая атмосфера**: короткие лупы, antiphony (capo→секция), ритуалы матчдея. Без лирики — только паттерны/функции; готовый контент для crowd_reactions, эфирных пауз и [pressure](../00_CONCEPTS/pressure.md)-слоя.

# Слой 27 — Кричалки и ритуалы матчдея: как стадион говорит

> **Статус:** батч F (2026-12-19), добавлено по инициативе владельца; использование — план §14.11 (крауд-аудио, эфир C-серия).
> **Дата:** 19.12.2026. Источники — в конце. **[А]** — аналитика. Лирика не воспроизводится — только структура.

## Главный тезис

Кричалка — **луп с функцией**: коллективная идентичность, поддержка, давление на соперника, реакция на события поля. Механика классическая: **antiphony** (лидер-**capo** спиной к полю → секция отвечает), короткие повторы ([ультрас](../00_CONCEPTS/ultras.md)-лупы rarely >6 нот, под барабан), **моменты ритуала** матчдея (марш к стадиону, гимн, scarf up, минута молчания, постматч-салют). Для игры — это **функция от события** ([pressure](../00_CONCEPTS/pressure.md)/atmosphere state machine), а не «фон».

---

## 1. Типология (по функции, без лирики)

| Тип | Паттерн | Функция |
|---|---|---|
| Call-and-response | один зовёт — секция/трибуна отвечает (антисвия) | единство, «электричество» |
| Хор под capo | лидер с мегафоном задаёт темп/такт | управление секцией |
| Перкуссионный луп | барабан-темп + хлопки-пунктуация | синхронизация тысяч |
| Ситуативные (по событию) | угловой/[прессинг](../00_CONCEPTS/pressing.md)/защита лида / отбор | реакция на поле |
| Идентичные (имя/клуб) | повтор имени клуба с хлопками | идентичность |
| Сопернические «ответы» | песни-ответы трибунам напротив | символическое давление |
| Гимны/anthem | оркестрованный вход, scarf up | ритуал входа |
| Протестные | тишина до минуты X / молчание / сообщение табло | ветвление событий |
| Постматч | аплодисменты до конца/повтор клубной/салют | финал |

## 2. Матчдей-ритуалы (хронология)

1. **Превия/марш к стадиону** — крички начинаются на улице («доползают» в сектор).
2. **Разминка/вход** — anthem-moment, DJ-вход (капо поют поверх DJ — [ультрас](../00_CONCEPTS/ultras.md) не молчат).
3. **Старт матча** — гимн/минута молчания/капо-запуск.
4. **Пиковые минуты** — «самые громкие» = защита: блоки/подкаты → крик; угловой-ритуалы (флаги вверх, тайминг рёва).
5. **Постматч** — салют/повтор клубной.

**Культурные коды:** Италия — родина [ультрас](../00_CONCEPTS/ultras.md)-культуры60-х (curva, capo, tifo); Аргентина — barras20-х, тарелы/torcida Бразилии; Hajduk Torcida (1950) — старейшая организованная группа в Европе; Chile «Chi-Le» и Indonesia-воздушный рог — национальные call-and-response **[А]**.

## 3. Применение в нашей игре

1. **Крауд-аудио state machine (→ backlog `crowd_reactions`,2.10):** события матча (угловой/отбор/гол/пропущенный/финал) → слои: рёв, луп, antiphony, перкуссия — бэкенд-триггеры, фронтенд-аудио-микшер с интенсивностью ([pressure](../00_CONCEPTS/pressure.md)/drama-связка).
2. **Эфир C-серия (broadcast, тикет C):** anthem-moment, минута молчания, scarf-up как «эфирные паузы» хронометража.
3. **Атмосфера [pressure](../00_CONCEPTS/pressure.md):** громкость/тип кричалок = множитель атмосферы домашнего поля (дом/гости, [дерби](../00_CONCEPTS/derby.md) → [derby]-код) **[ДОПУЩЕНИЕ]** — калибровка на стенде.
4. **[Ультрас](../00_CONCEPTS/ultras.md)-контент:** [тифо](../00_CONCEPTS/tifo.md)/флаги/секторные ритуалы — уже в [tifo]/[ultras] хабах; здесь — их **звуковая** часть.
5. **Лицензии:** лирику не использовать — только паттерны/оригинальные лупы команды (гача-контент безопасен) **[А]**.

## Источники (реальные)

- Wikipedia — «Football chant»: типология, call-and-response (Chile/Indonesia), адаптации мелодий, [ультрас](../00_CONCEPTS/ultras.md)-лупы — https://en.wikipedia.org/wiki/Football_chant
- Soccer Streets — «Fan Culture And Matchday Rituals» (2026): capo/барабаны/scarf up/хронология матчдея — https://soccer-streets.com/the-global-game/fan-culture-and-matchday-rituals/
- RTE Brainstorm — «How Munster rugby and French soccer fans strike the right note» (2025): antiphony/capo, лимит нот [ультрас](../00_CONCEPTS/ultras.md), PSG/Marseille/Lens-кейсы — https://www.rte.ie/brainstorm/2025/1210/1547288-how-munster-rugby-and-french-soccer-fans-find-the-right-note/
- Ethnomusicology Review — «On the Terrace: Ritual Performance… Shamrock Rovers»: call-and-response на событиях поля, «You're not singing anymore» — https://ethnomusicologyreview.ucla.edu/journal/volume/18/piece/695
- Outsidewrite — «The Ultrà Movement in Europe» (2026): curva/capo/previa/tifo, barras, Torcida Hajduk — https://outsidewrite.substack.com/p/football-history-the-ultra-movement

## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости:** [fans](../00_CONCEPTS/fans.md), [ultras](../00_CONCEPTS/ultras.md), [tifo](../00_CONCEPTS/tifo.md), [drama](../00_CONCEPTS/drama.md); [2.10 аудио/комментарий](../game_mechanics/2.10_audio_commentary_atmosphere.md) — crowd_reactions backlog; [25 Broadcast](25_broadcast_camera_rules.md) — эфирные позиции.
- **Исходящие связи (где это используется):** план `plan_arch_new_plan.md` §14.11; эфир-серия C (тикет C); [дерби](../00_CONCEPTS/derby.md)-контент; [00_KB_CHANGELOG](../00_KB_CHANGELOG.md#1-формат-строки) — этот модуль используется в «00_KB_CHANGELOG».
