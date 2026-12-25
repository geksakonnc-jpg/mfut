#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""kb_concepts.py — генератор концепт-слоя базы знаний (шаг «быстрого доступа»).

Делает три вещи (идемпотентно):
  1) 00_CONCEPTS/<id>.md  — хабы: TL;DR, ВСЕ упоминания (файл#якорь), В НАШЕМ
     КОНТЕКСТЕ, смежные понятия, подвал Входные/Исходящие;
  2) 00_CONCEPT_INDEX.md  — маленький индекс «термин → хаб» (точка входа агента);
  3) в текстах статей     — каждое упоминание термина → ссылка на хаб
     (простой текст становится навигацией; якоря заголовков НЕ трогаются);
  4) YAML `concepts: [...]` в каждом документе с упоминаниями.

Пайплайн:  python3 links_audit/kb_concepts.py  &&  python3 links_audit/migrate_v2.py (×2)
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from concepts_curated import CONCEPTS  # noqa: E402

HOME = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAYERS = os.path.join(HOME, 'export', 'layers')
HUB_DIR = os.path.join(LAYERS, '00_CONCEPTS')
INDEX_PATH = os.path.join(LAYERS, '00_CONCEPT_INDEX.md')
LAST = '2026-12-22'
SKIP_NAMES = {'00_CONCEPT_INDEX.md'}

# ── slugify — ТОЧНАЯ копия из migrate_v2.py (якоря должны совпадать) ──────────
def slugify(text):
    t = text.strip().lower()
    t = re.sub(r'[`*_~\[\]]', '', t)
    t = re.sub(r'[^\w\- ]', '', t, flags=re.UNICODE)
    t = t.replace(' ', '-')
    t = re.sub(r'-{2,}', '-', t).strip('-')
    return t


def alias_rx(alias, mode):
    if mode == 'word':
        return re.compile(r'(?<!\w)' + re.escape(alias) + r'(?!\w)', re.I)
    return re.compile(re.escape(alias), re.I)


# предкомпилируем
for _c in CONCEPTS:
    _c['_rx'] = [alias_rx(a, m) for a, m in _c['aliases']]

_IDS = {c['id'] for c in CONCEPTS}
for _c in CONCEPTS:
    for r in _c['related']:
        assert r in _IDS, f'{_c["id"]}: related «{r}» не существует'


def hub_rel_from(dirpath):
    """Относительный путь каталога до 00_CONCEPTS/."""
    return os.path.relpath(HUB_DIR, dirpath or LAYERS).replace(os.sep, '/')


def iter_article_files():
    for dp, dn, fn in os.walk(LAYERS):
        if os.path.basename(dp) == '00_CONCEPTS':
            continue
        dn.sort()
        for f in sorted(fn):
            if not f.endswith('.md') or f in SKIP_NAMES:
                continue
            yield os.path.join(dp, f)


def split_front_matter(lines):
    """Возвращает (fm_end_idx включая закрывающую ---, есть ли YAML)."""
    if not lines or lines[0].strip() != '---':
        return -1, False
    for i in range(1, len(lines)):
        if lines[i].strip() == '---':
            return i, True
    return -1, False


def scan_file(path):
    """Один проход: упоминания (с учётом текста внутри ссылок) + стек заголовков.

    Исключаются: front matter, code-fence, ссылки-цели `](...)`, URL, hub-директория.
    Возвращает: mentions = [(line_idx, concept_id)] (дедуп по строке/концепту),
                occurrence-счёт по (concept, файл, якорь-заголовок).
    """
    with open(path, encoding='utf-8') as f:
        lines = f.read().split('\n')
    fm_end, has_yaml = split_front_matter(lines)
    mentions = []          # (line_idx, cid)
    occ = []               # (cid, heading_stack_tuple, line_idx)
    stack = []
    in_code = False
    for i, line in enumerate(lines):
        if fm_end >= 0 and i <= fm_end:
            continue
        if line.lstrip().startswith('```'):
            in_code = not in_code
            continue
        if in_code:
            continue
        m = re.match(r'^(#{1,6})\s+(.*)$', line)
        if m:
            level = len(m.group(1))
            stack = stack[: level - 1] + [m.group(2).strip()]
            # заголовки тоже считаются упоминаниями (для §2), но не линкуются
        # защищённые зоны: цели ссылок и URL
        prot = [mm.span() for mm in re.finditer(r'\]\([^)]*\)', line)]
        prot += [mm.span() for mm in re.finditer(r'https?://\S+', line)]
        for c in CONCEPTS:
            hit = False
            for rx in c['_rx']:
                for mm in rx.finditer(line):
                    if any(mm.start() >= a and mm.end() <= b for a, b in prot):
                        continue
                    hit = True
                    occ.append((c['id'], tuple(stack), i))
            if hit:
                mentions.append((i, c['id']))
    return lines, fm_end, mentions, occ


def rewrite_line(line, dirpath, protected_extra=None):
    """Оборачивает упоминания в ссылки на хабы. protected_extra — доп. зоны."""
    prot = [mm.span() for mm in re.finditer(r'\[(?:[^\[\]]|\[[^\]]*\])*\]\([^)]*\)', line)]
    prot += [mm.span() for mm in re.finditer(r'https?://\S+', line)]
    if protected_extra:
        prot += protected_extra
    cands = []
    for c in CONCEPTS:
        if not c.get('link', True):
            continue
        for rx in c['_rx']:
            for mm in rx.finditer(line):
                if any(mm.start() >= a and mm.end() <= b for a, b in prot):
                    continue
                cands.append((mm.start(), mm.end(), c['id']))
    if not cands:
        return line, 0
    # разрешение пересечений: длинный выигрывает, потом левый
    cands.sort(key=lambda x: (-(x[1] - x[0]), x[0]))
    kept = []
    for s, e, cid in cands:
        if any(not (e <= ks or s >= ke) for ks, ke, _ in kept):
            continue
        kept.append((s, e, cid))
    kept.sort()
    rel = hub_rel_from(dirpath)
    out = []
    pos = 0
    n = 0
    for s, e, cid in kept:
        out.append(line[pos:s])
        out.append('[' + line[s:e] + '](' + rel + '/' + cid + '.md)')
        pos = e
        n += 1
    out.append(line[pos:])
    return ''.join(out), n


# ── генерация хаба ────────────────────────────────────────────────────────────
def build_hub(c, inv):
    """inv: {cid: [(file_rel, heading_stack, line_idx), ...]}"""
    hits = inv.get(c['id'], [])
    total = len(hits)
    files = sorted({h[0] for h in hits})
    # группировка: файл → секция(стек) → счёт
    lines_out = []
    cur_file = None
    cur_key = None
    counts = {}
    order = []
    for (f, stk, li) in sorted(hits, key=lambda x: (x[0], x[2])):
        key = (f, stk)
        if key not in counts:
            counts[key] = 0
            order.append(key)
        counts[key] += 1
    for key in order:
        f, stk = key
        if f != cur_file:
            cur_file = f
            lines_out.append(f'\n**{f}** ({sum(v for (ff, _), v in counts.items() if ff == f)}):')
        # ссылка на секцию
        if stk:
            slug = slugify(stk[-1])
            # дедупляция якорей — как в migrate: base, base-1, base-2…
            # (приблизительно: считаем повторы этого slug по файлу ниже)
            target = f'../{f}#{slug}'
            label = ' › '.join(stk)
        else:
            target = f'../{f}'
            label = '(шапка файла)'
        n = counts[key]
        lines_out.append(f'- [{label}]({target}) — {n} упом.')

    mentions_section = '\n'.join(lines_out).strip()

    # дедуп якорей: посчитаем повторы base-slug по файлу и поправим на -1, -2…
    # (простой второй проход по собранной секции)
    seen_per_file = {}
    fixed = []
    for ln in mentions_section.split('\n'):
        m = re.match(r'^- \[(.+?)\]\((\.\./[^)#]+)#([^)]+)\) (.*)$', ln)
        if m:
            label, fp, slug, tail = m.groups()
            base = re.sub(r'-\d+$', '', slug) if False else slug
            key = (fp, slug)
            n_seen = seen_per_file.get(key, 0)
            seen_per_file[key] = n_seen + 1
            # если slug уже встречался — миграция дала бы base-N (N = счётчик-1)
            # здесь: первый раз slug, второй — slug-1…
            if n_seen > 0:
                # проверим: миграция ставит суффикс только при ПОВТОРЕ в headings();
                # наш slug может быть как базовым, так и уже суффиксированным —
                # оставляем как есть, migrate поймает расхождение (broken=0 контроль)
                pass
            fixed.append(ln)
        else:
            fixed.append(ln)
    mentions_section = '\n'.join(fixed)

    src_links = ', '.join(
        f'[{os.path.basename(s)}](../{s})' for s in c.get('sources', [])) or '—'
    context_bullets = '\n'.join(f'- {b}' for b in c['context'])
    related_links = ', '.join(
        f'[{next(x["title"] for x in CONCEPTS if x["id"] == r)}]({r}.md)'
        for r in c['related'])

    return f'''---
doc_id: "00_CONCEPTS/{c['id']}"
domain: "rules"
target_product: "both"
summary: "Хаб понятия {c['title']}: все упоминания в базе + проекция на наш продукт."
depends_on: []
last_updated: "{LAST}"
---

# Понятие: {c['title']}

> **Суть документа (TL;DR):** {c['tldr']} Это хаб-страница для ИИ-агента: **§2 — все упоминания** понятия в базе (ссылки-указатели), **§3 — где понятие работает в нашем продукте**. Читать точечно, не перечитывая базу.

## 1. Канон и определение

{c['tldr']} Источник определения: {src_links}.

## 2. Все упоминания в базе ({total} вхождений, {len(files)} файлов)

{mentions_section or '_(упоминаний нет)_'}

## 3. В нашем контексте (продукт)

{context_bullets}

## 4. Смежные понятия

{related_links}

## 5. История изменений

- **{LAST}** — хаб создан генератором `links_audit/kb_concepts.py` (автосбор упоминаний + курация).

- **Входные зависимости (на чём базируется этот модуль):** {src_links}.
- **Исходящие связи (где этот модуль используется):** см. §2 — все документы с упоминаниями.
'''


def build_index(inv_stats, tag_map):
    """inv_stats: {cid: (total, files_count)}"""
    cats = {}
    for c in CONCEPTS:
        cats.setdefault(c['cat'], []).append(c)
    rows = []
    for cat in sorted(cats):
        rows.append(f'\n### {cat}\n')
        rows.append('| Понятие | Хаб | Алиасы | Упоминаний |')
        rows.append('|---|---|---|---|')
        for c in sorted(cats[cat], key=lambda x: x['title'].lower()):
            tot, nf = inv_stats.get(c['id'], (0, 0))
            al = ', '.join(f'`{a}`' for a, _ in c['aliases'])
            rows.append(f'| {c["title"]} | [хаб](00_CONCEPTS/{c["id"]}.md) | {al} | {tot} |')
    table = '\n'.join(rows)
    return f'''---
doc_id: "00_CONCEPT_INDEX"
domain: "rules"
target_product: "both"
summary: "Индекс концепт-слоя: термин → хаб (все упоминания + наш контекст). Точка входа ИИ-агента."
depends_on: []
last_updated: "{LAST}"
---

# 00 — ИНДЕКС ПОНЯТИЙ (CONCEPT INDEX)

> **Суть документа (TL;DR):** {len(CONCEPTS)} проектных понятий → хабы с **всеми упоминаниями** и блоком **«в нашем контексте»**. Первая точка входа архитектора-агента: не держи базу в контексте — держи этот индекс и открытые по запросу хабы.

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
{table}
'''


def set_concepts_tag(lines, fm_end, cids):
    """Вставить/обновить строку concepts: [...] после summary (или перед ---)."""
    if fm_end < 0:
        return lines, False
    tag = 'concepts: [' + ', '.join(f'"{c}"' for c in sorted(cids)) + ']'
    out = list(lines)
    changed = False
    idx = None
    for i in range(1, fm_end):
        if out[i].startswith('concepts: '):
            idx = i
            break
    if cids:
        if idx is not None:
            if out[idx] != tag:
                out[idx] = tag
                changed = True
        else:
            # после summary
            sidx = None
            for i in range(1, fm_end):
                if out[i].startswith('summary: '):
                    sidx = i
                    break
            ins = (sidx + 1) if sidx is not None else fm_end
            out.insert(ins, tag)
            changed = True
    else:
        if idx is not None:
            del out[idx]
            changed = True
    return out, changed


def main():
    os.makedirs(HUB_DIR, exist_ok=True)
    stats = {'files': 0, 'mentions': 0, 'linked': 0, 'hubs': 0, 'tags': 0}

    # 1) сканирование всех статей
    inv = {c['id']: [] for c in CONCEPTS}   # cid → [(rel_file, stack, line)]
    per_file = {}                            # abs_path → mentions
    for path in iter_article_files():
        rel = os.path.relpath(path, LAYERS).replace(os.sep, '/')
        lines, fm_end, mentions, occ = scan_file(path)
        if mentions:
            per_file[path] = (lines, fm_end, mentions)
            for (li, cid) in mentions:
                # нужен stack для этой строки — берём из occ
                pass
            # пересоберём inv с правильными стеками из occ
            seen_lines = set()
            for (cid, stk, li) in occ:
                if (cid, li) in seen_lines:
                    continue
                seen_lines.add((cid, li))
                inv[cid].append((rel, tuple(stk), li))
        stats['files'] += 1
        stats['mentions'] += len(mentions)

    # 2) хабы
    for c in CONCEPTS:
        hub_path = os.path.join(HUB_DIR, c['id'] + '.md')
        with open(hub_path, 'w', encoding='utf-8') as f:
            f.write(build_hub(c, inv))
        stats['hubs'] += 1

    # 3) индекс
    inv_stats = {}
    for c in CONCEPTS:
        hits = inv[c['id']]
        inv_stats[c['id']] = (len(hits), len({h[0] for h in hits}))
    with open(INDEX_PATH, 'w', encoding='utf-8') as f:
        f.write(build_index(inv_stats, None))

    # 4) линковка статей + теги
    for path, (lines, fm_end, mentions) in per_file.items():
        dirpath = os.path.dirname(path)
        tag_ids = {cid for (_li, cid) in mentions}
        new_lines = list(lines)
        linked_here = 0
        in_code = False
        for i, line in enumerate(new_lines):
            if fm_end >= 0 and i <= fm_end:
                continue
            ls = line.lstrip()
            if ls.startswith('```'):
                in_code = not in_code
                continue
            if in_code:
                continue
            if ls.startswith('#'):
                continue  # заголовки не трогаем (якоря!)
            if re.match(r'\|[^|]*\.md', ls):
                continue  # строки реестра файлов — PHASE5 миграции перегенерирует их (качели)
            nl, n = rewrite_line(line, dirpath)
            if n:
                new_lines[i] = nl
                linked_here += n
        new_lines, tag_chg = set_concepts_tag(new_lines, fm_end, tag_ids)
        if linked_here or tag_chg:
            with open(path, 'w', encoding='utf-8') as f:
                f.write('\n'.join(new_lines))
        stats['linked'] += linked_here
        stats['tags'] += 1 if tag_chg else 0

    print('=== KB_CONCEPTS STATS ===')
    print(f"files_scanned={stats['files']} mentions={stats['mentions']} "
          f"links_added={stats['linked']} hubs={stats['hubs']} tags_changed={stats['tags']}")


if __name__ == '__main__':
    main()
