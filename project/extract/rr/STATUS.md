# STATUS — живой реестр статуса (вход сессии: читать ЭТОТ файл + шапку HANDOFF «СЕЙЧАС»)

Правила (согласовано с владельцем 24.12): обновлять строку **при каждом коммите**;
долгие матч-прогоны/батчи — **только в финале** рабочего цикла (в промежутках ≤20 матчей);
обратная запись в КБ-слои `export/layers` — **пачкой в конце сессии**.
Статусы: ✅ закрыто · ⏳ в работе · 🗣 ждёт решения/человека · ❌ баг/тікет.

| Область | Ст | Якорь | Следующий шаг |
|---|---|---|---|
| CI (typecheck·lint·rbxtsc·vitest) | ✅ | 352/352 (56 файлов) | поддерживать на каждом коммите |
| T-COACH1 (школы/окна/DNA/пресеты×15/морфинг/опека) | ✅ | `0ce033e` | — (QA-перегон → строка QA) |
| M09-R1 (инвентарь, мячи, смена сторон #15/16, RULES.md R3.7) | ✅ | `11b3393` | заделы: net-depth→Roblox; #8-Этап2→тикет; guardrail «ассет↔config»→R1 |
| M10 Студия (StudioApp) | ⏳ | `bacbfcf` шаг2 | шаг3 (по плану): Живой Полигон-интеграция (MatchSim в Studio), A/B пресетов, Hot-Reload; React 19 в devDeps, dev-сервер `npx vite` (5173, allowedHosts) |
| M12 мутации + MEMES | ⏳ | `64b40c8` MEM-03 | **MEM-04 (modes.json frequencyProfile + ranked-тест) → MEM-05 (токены C10 fx/audio)** — санкционировано всё; B1-6 ранкед; event_started — нет канона (уточнить) |
| Демо Arcade (SPEC_DEMO + PROMPT v3) | ⏳ | отчёт `docs/plan/DEMO_BUILD_REPORT.md` | Фазы −1/0/1/2 ✅ (батчи: mirror **win0 3v3=71.2/5v5=36.5 ❌ → тикет `BALANCE-3V3-5V5`**, styles n=30, difficulty n=30, 2.3 skip-guard); **Фаза 3 = человек (Studio-чек-лист §5)**; CI 332/332, коммит `fb28e8e` |
| QA-перегон 200×2 (lone9, ротации-ман, 1v1; B-16) | ⏳ | — | отдельная задача после демо/по запросу |
| Studio smoke H4b + H10.5a (звук-assetid) + запуск плейса | 🗣 | `tools/run2players.ps1` | человек/Windows |
| Roblox H10 V1–V3-контент, H11 GC, H12 master→main | ⏳ | HANDOFF §Roblox | по V-серии |
| Сим-онлайн P2P vs dedicated | 🗣 | — | гейт до Волны 6 |
| Контракт-санкции MEMES/H8 | ✅ | ask 24.12 | modes.json/токены разрешены |

_Хроника деталей: `HANDOFF.md` (читать шапку «СЕЙЧАС»), журналы: `plan_kb_backlog.md`,
`export/RULES_AUDIT_PLAN.md`, git log._
