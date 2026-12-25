---
doc_id: "layers.football_culture.locker_room.B1_unwritten_rules_code"
domain: "rpg_stats"
target_product: "both"
summary: "Неписаные правила: фэйр-плей-код, «грязный» тактический код, архетипы приёмов, смысл для игры."
concepts: ["arcade", "chaos", "club_archetypes", "injuries", "locker_room", "penalties", "sim", "tifo", "unwritten"]
depends_on: ["export/layers/game_mechanics/2.5_club_management_economy_atmosphere.md", "export/layers/00_CONCEPTS/locker_room.md"]
last_updated: "2026-12-22"
---

> **Суть документа (TL;DR):** Моральный кодекс поля поверх Laws: что карается репутацией, а не свистком.

# Модуль Б.1 — Кодекс поля: неписаные правила (Unwritten Rules)

> **Статус:** Этап3. **DRY:** официальные правила → `foundations/06` +
> `RULES_AUDIT_PLAN.md`; философия фэйр-плея → `philosophy_analyses/`.

## 1. Суть

Поверх Laws of the Game живёт **социальный контракт игроков**: то, что
**не карается свистком, но карается репутацией**. Это — «моральный код»
раздевалки/поля, который определяет, **кто «свой», а кто «чужой»**.

## 2. Каталог неписаных правил

### 2.1 Фэйр-плей (позитивный код)

- **Выбить мяч при [травм](../../00_CONCEPTS/injuries.md)е соперника** (не добивать) и **вернуть** его
  владению (не «разыгрывать» с нечестной позицией);
- **Не праздновать гол в лицо** оппоненту-друзьям/бывшим;
- **Не «сушить» при разгроме** (уважение к сопернику);
- **Помощь сопернику после тяжёлого столкновения** (как жест уважения).

### 2.2 «Грязный» код (тактическая серая зона)

- **Тактический фол в центре** (обрыв контратаки) — «цена одного
  фола»; **не фолить у своей штрафной** (риск [пенальти](../../00_CONCEPTS/penalties.md));
- **Затяжка времени:** удар-имитация, медленный аут, «забытый» мяч —
  **карается только судьёй при видимости**;
- **Провокации и треш-ток:** психологическое давление (не физический
  контакт → не фол);
- **Симуляции («нырки»):** формально карается, но **культура делит**:
  «умная симуляция» vs «позор» — **внутренний суд раздевалки**;
- **Давление на судью толпой:** «окружить арбитра» после спорного —
  **коллективный ритуал** (не индивидуальный фол).

### 2.3 Культура-менюшные приёмы (архетипы)

«Автобус» (парковка у своих ворот), «бей-беги» (контратака), «сушка
игры» (владение без риска), «убийство темпа» (замены/[травм](../../00_CONCEPTS/injuries.md)ы-симуляции
для пауз) — **этически спорные, но в рамках правил**; в менеджере —
тактические пресеты с **штрафом к репутации** (фаны ненавидят «автобус»
против слабых).

## 3. Мультиформатная специфика

| Формат | Свой код |
|---|---|
|11×11 |полный набор выше |
| Футзал | **тактические фолы как ресурс** (5-й → дабл) — «играть на фолах» — норма |
| Пляжный | **шоу-этика:** атаковать красиво, не «убивать» игру; акробатика — респект |
| Уличный | **панна-унизание важнее гола**, респект-жесты, «не бить по ногам» (кодекс двора) |

## 4. Симуляторный смысл

- **Карма-система:** репутация за фэйр-плей/грязь → влияет на судейское
  отношение (мягче/строже), на переговоры, на фан-любовь;
- **ИИ:** соблюдение кода ботами (не сушить при4:0 против слабого) —
  **честная драма без DDA** (см. anti-patterns);
- **[Аркад](../../00_CONCEPTS/arcade.md)а:** код = контекст [мем](../../00_CONCEPTS/chaos.md)ов («уважение-[мем](../../00_CONCEPTS/chaos.md)ы» vs «треш-ток»).

## 5. Стыковки + ссылки

- Официальные правила → `RULES_AUDIT_PLAN`, `foundations/06`; судейство →
  `A2`; философия игры → `philosophy_analyses/`; психология → `B3`;
  [архетип](../../00_CONCEPTS/club_archetypes.md)ы негативной игры → `philosophy_analyses/nietzsche...`.

---

## Куда смотреть дальше (Связанные разделы)

- **Входные зависимости (на чём базируется этот модуль):** [Психология-менеджмента](../../game_mechanics/2.5_club_management_economy_atmosphere.md#23-психология-раздевалка-медиа) — мораль/[раздевалка](../../00_CONCEPTS/locker_room.md) в игре.
- **Исходящие связи (где это используется):** [Мораль-механики](../../game_mechanics/2.5_club_management_economy_atmosphere.md#23-психология-раздевалка-медиа) — система-приёмник; [FM-боли](../../gamedev_industry_and_competitors/4.3_aaa_football_manager.md#3-главные-боли-fm-anti-patterns-в-чистом-виде) — антипаттерны диалогов; [aristotle_virtue_mean_football](../../philosophy_analyses/aristotle_virtue_mean_football.md#кто-аристотель-384322-до-нэ) — этот модуль используется в «aristotle_virtue_mean_football»; [derrida_play_deconstruction_football](../../philosophy_analyses/derrida_play_deconstruction_football.md#кто-жак-дерида-19302004-л-витгенштейн-г-г-гадамер-й-хуизинга) — этот модуль используется в «derrida_play_deconstruction_football»; [existentialism_sartre_camus_football](../../philosophy_analyses/existentialism_sartre_camus_football.md#кто-жан-поль-сартр-190580-и-альбер-камус-191360) — этот модуль используется в «existentialism_sartre_camus_football»; [nietzsche_will_to_power_football](../../philosophy_analyses/nietzsche_will_to_power_football.md#кто-фридрих-ницше-18441900) — этот модуль используется в «nietzsche_will_to_power_football»; [plato_ideal_forms_football](../../philosophy_analyses/plato_ideal_forms_football.md#кто-платон-ок427347-до-нэ) — этот модуль используется в «plato_ideal_forms_football»; [pythagoras_numbers_geometry_football](../../philosophy_analyses/pythagoras_numbers_geometry_football.md#кто-пифагор-ок570495-до-нэ-и-пифагорейцы) — этот модуль используется в «pythagoras_numbers_geometry_football»; [2.14_chemistry_partnerships_soft_integration](../../game_mechanics/2.14_chemistry_partnerships_soft_integration.md#1-что-такое-сыгранность) — этот модуль используется в «2.14_chemistry_partnerships_soft_integration»; [sim](../../00_CONCEPTS/sim.md#1-канон-и-определение) — этот модуль используется в «sim»; [tifo](../../00_CONCEPTS/tifo.md#1-канон-и-определение) — этот модуль используется в «tifo»; [unwritten](../../00_CONCEPTS/unwritten.md#1-канон-и-определение) — этот модуль используется в «unwritten».
