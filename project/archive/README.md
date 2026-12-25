# archive/ — архив перенесённого (2026-12-22)

Ничего не удалено — только перемещено по решению о реорганизации файлов.

- `archive/uploads/` — прежнее содержимое `uploads/`: дубли канона (сверены с `extract/rr/docs/plan/`), устаревшие копии (HANDOFF, TACTICS, ROBLOX_ARCADE_MVP, README), служебные/неясные файлы (`README-2/3`, `image-1.png`, `page.html`, `_check_dup.py`, `_gen_config.py` — глобальная копия, запрещённая AGENTS.md), `rr.7z` (исходный архив репозитория).
- `archive/root/` — `PROMPT_*.md` (канон PROMPT_DEMO_BUILD в проекте; остальные неактуальны), `kb_search.py` (отвергнутый инструмент), `DEMO_BUILD_REPORT.md` (идентичный дубль `export/DEMO_BUILD_REPORT.md`).
- `archive/export/` — прежние эстафеты `ARCHITECT_HANDOFF_v4.md`, `ARCHITECT_T1_DECISION.md`, `MERGE-README.md`, `changes.diff`, `patches/` — не ссылались активными документами.

Полезное из `uploads/` перенесено **в проект** `extract/rr/docs/plan/`: `mutangol_core_spec.json`, `mutangol_app_plan.json`, `_gen_app_plan.py`, `colleague_review.md`; из корня — `MUTANGOL_FOOTBALL_MEMES_FINAL.md`, `SPEC_DEMO_ARCADE.md` (свежее).
Ссылки в базе знаний и рабочих доках поправлены; см. `export/layers/00_KB_CHANGELOG.md`.


## 24.12 — чистка по требованию владельца

- Удалены: дубли канона из `uploads/` (сверены с `extract/rr/docs/plan/` при реорганизации 22.12), служебный мусор (`README-2/3`, `image-1.png`, `page.html`, `_check_dup.py`, `_gen_config.py`), `export/changes.diff` + `export/patches/`, `phase2_out_prerules/`, `r39_logs/`, `root/kb_search.py`.
- `uploads/rr.7z` (17 МБ) — ожидает переноса на Google Drive в папку `Arena-exports` (коннектор google_drive выключен владельцем).
- Оставлено: `root/` (активные `PROMPT_NODES_FIX.md`, `DEMO_BUILD_REPORT.md` + исторические PROMPT_*), `tools/t1bDiag.*` (диагностика открытого T1b), эстафеты `ARCHITECT_HANDOFF_v4.md`, `ARCHITECT_T1_DECISION.md`, `MERGE-README.md` (перемещены из `export/` в корень архива).
