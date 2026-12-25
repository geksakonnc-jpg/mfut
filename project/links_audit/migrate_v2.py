#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Миграция v2 (Audit, Normalize & Lock): last_updated + канонический domain
+ depends_on из подвала + демота лишних H1 + двусторонние ссылки
(содержательные файлы; индексные — exempt) + авто-реестр в Путеводителе
+ полная валидация ссылок/якорей. Non-destructive, идемпотентно."""
import os, re, sys

HOME = os.path.realpath(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LAST_UPDATED = '2026-12-22'
INDEX = {
    'export/layers/README.md',
    'export/layers/00_ARCHITECT_GUIDE.md',
    'export/layers/00_GLOSSARY_AND_CONCEPT_MAP.md',
    'export/layers/00_KB_STANDARDS_AND_RULES.md',
}
P = 'export/layers/'
KB = P + '00_KB_STANDARDS_AND_RULES.md'
GUIDE = P + '00_ARCHITECT_GUIDE.md'
GLOSS = P + '00_GLOSSARY_AND_CONCEPT_MAP.md'

# ---------- slug / headings ----------
def slugify(text):
    t = text.strip().lower()
    t = re.sub(r'[`*_~\[\]]', '', t)
    t = re.sub(r'[^\w\- ]', '', t, flags=re.UNICODE)
    t = t.replace(' ', '-')
    t = re.sub(r'-{2,}', '-', t).strip('-')
    return t

_HEAD_RE = re.compile(r'^(#{1,6})[ \t]*(.*)$')

def headings(path):
    out, seen, inblock = [], {}, False
    try:
        with open(path, encoding='utf-8') as f:
            for line in f:
                if line.startswith('```'):
                    inblock = not inblock
                    continue
                if inblock:
                    continue
                m = _HEAD_RE.match(line.rstrip('\n'))
                if m:
                    lvl = len(m.group(1)); txt = m.group(2).strip()
                    if not txt:
                        continue
                    base = slugify(txt)
                    n = seen.get(base, 0); seen[base] = n + 1
                    s = base if n == 0 else f'{base}-{n}'
                    out.append((lvl, txt, s))
    except FileNotFoundError:
        pass
    return out

def find_anchor(target_abs, kw=''):
    hs = headings(target_abs)
    if not hs:
        return None
    if kw:
        k = kw.lower()
        for lvl, txt, s in hs:
            if k in txt.lower():
                return s
    for lvl, txt, s in hs:
        if lvl == 2:
            return s
    return hs[0][2]

def make_link(src_abs, label, target_abs, kw=''):
    anchor = find_anchor(target_abs, kw)
    rel = os.path.relpath(target_abs, os.path.dirname(src_abs)).replace(os.sep, '/')
    return f'[{label}]({rel}#{anchor})' if anchor else f'[{label}]({rel})'

# ---------- scope ----------
scope = []
for root, dirs, files in os.walk(os.path.join(HOME, 'export', 'layers')):
    for f in files:
        if f.endswith('.md'):
            scope.append(os.path.relpath(os.path.join(root, f), HOME))
for ext in ('export/RULES_AUDIT_PLAN.md', 'MUTANGOL_FOOTBALL_MEMES_FINAL.md', 'SPEC_DEMO_ARCADE.md'):
    if os.path.isfile(os.path.join(HOME, ext)):
        scope.append(ext)
scope = sorted(set(scope))

# ---------- domain (canonical) ----------
DOMAIN_FOLDER = [
    ('export/layers/football_culture/dark_side/', 'dark_side_lore'),
    ('export/layers/football_culture/locker_room/', 'rpg_stats'),
    ('export/layers/football_culture/business/', 'management_economy'),
    ('export/layers/football_culture/alt_formats_culture/', 'history_philosophy'),
    ('export/layers/gamedev_industry_and_competitors/', 'gamedev_competitors'),
    ('export/layers/game_mechanics/', 'rules'),
    ('export/layers/football_math_analysis/', 'math_metrics'),
    ('export/layers/philosophy_analyses/', 'history_philosophy'),
    ('export/layers/foundations/', 'history_philosophy'),
    ('export/layers/power_economy/', 'management_economy'),
    ('export/layers/people/', 'rpg_stats'),
    ('export/layers/society_media/', 'ui_audio_world'),
    ('export/layers/world_map/', 'history_philosophy'),
    ('export/layers/future/', 'history_philosophy'),
    ('export/layers/broadcast_our_match/', 'ui_audio_world'),
    ('export/layers/engine_data/', 'management_economy'),
    ('export/layers/game_analytics/', 'math_metrics'),
    ('export/layers/specs/career/', 'management_economy'),
    ('export/layers/specs/ai/', 'management_economy'),
    ('export/layers/specs/experience/', 'ui_audio_world'),
    ('export/layers/specs/ui/', 'ui_audio_world'),
    ('export/layers/specs/content/', 'rules'),
    ('export/layers/specs/', 'physics_engine'),
    ('export/layers/', 'rules'),
]
DOMAIN_EXACT = {
    'export/RULES_AUDIT_PLAN.md': 'rules',
    'MUTANGOL_FOOTBALL_MEMES_FINAL.md': 'chaos_mode',
    'SPEC_DEMO_ARCADE.md': 'ui_audio_world',
    P + 'foundations/01_club_structure_and_ecosystem.md': 'management_economy',
    P + 'people/09_footballer_class_and_media_figures.md': 'management_economy',
    P + 'people/19_coaches_typology.md': 'tactics',
    P + 'game_mechanics/2.1_match_simulation.md': 'physics_engine',
    P + 'game_mechanics/2.2_formats_integrator.md': 'rules',
    P + 'game_mechanics/2.3_players_attributes_roles.md': 'rpg_stats',
    P + 'game_mechanics/2.4_tactics_schemes_staff.md': 'tactics',
    P + 'game_mechanics/2.5_club_management_economy_atmosphere.md': 'management_economy',
    P + 'game_mechanics/2.6_world_structure_leagues.md': 'rules',
    P + 'game_mechanics/2.7_game_modes.md': 'rules',
    P + 'game_mechanics/2.8_ux_ui_controls.md': 'ui_audio_world',
    P + 'game_mechanics/2.9_worldgen_schedules_bg_sim.md': 'ui_audio_world',
    P + 'game_mechanics/2.10_audio_commentary_atmosphere.md': 'ui_audio_world',
    P + 'game_mechanics/2.11_match_simulation_modes.md': 'physics_engine',
    P + 'game_mechanics/2.12_match_time_compression.md': 'rules',
    P + 'game_mechanics/2.13_fluid_formations_inmatch_dynamics.md': 'tactics',
    P + 'game_mechanics/2.14_chemistry_partnerships_soft_integration.md': 'rpg_stats',
    P + 'game_mechanics/2.15_balance_constants_tables.md': 'math_metrics',
    P + 'game_mechanics/2.16_netcode_multiplayer_sim_loops.md': 'physics_engine',
    P + 'game_mechanics/2.17_procedural_regens_events_liveops.md': 'ui_audio_world',
}

def canon_domain(rel):
    if rel in DOMAIN_EXACT:
        return DOMAIN_EXACT[rel]
    best, val = '', 'rules'
    for pref, d in DOMAIN_FOLDER:
        if rel.startswith(pref) and len(pref) > len(best):
            best, val = pref, d
    return val

def doc_id(rel):
    x = rel[:-3] if rel.endswith('.md') else rel
    if x.startswith('export/'):
        x = x[len('export/'):]
    return x.replace('/', '.')

# ---------- stats ----------
st = dict(yaml=0, tl=0, last=0, domain=0, deps=0, h1=0, backlink=0, footer=0, registry=0)

def read(rel):
    with open(os.path.join(HOME, rel), encoding='utf-8') as f:
        return f.read()

def write(rel, content):
    with open(os.path.join(HOME, rel), 'w', encoding='utf-8') as f:
        f.write(content)

# ---------- PHASE1: YAML/TL/footer для всех ----------
KB_TL = ('Конституция базы: единые правила оформления (YAML/TL;DR/подвалы), '
         'SSOT, словари метрик и профилей, антигаллюцинации, чек-лист синхронизации '
         'и готовая промпт-вставка. Норматив для всех существующих и будущих файлов.')

for rel in scope:
    c = read(rel)
    is_kb = (rel == KB)
    if not c.startswith('---\n'):
        # добавить YAML + TL
        summ = None; tl = None
        if is_kb:
            summ = ('Конституция базы знаний: стандарты оформления, архитектура папок/SSOT, '
                    '11 домен, словари, антигаллюцинации, чек-лист и промпт-вставка.')
            tl = KB_TL
        else:
            hs = headings(os.path.join(HOME, rel))
            h1 = hs[0][1] if hs else rel
            summ = re.sub(r'\s+', ' ', h1)[:160]
            tl = f'Ключевой слой базы: {re.sub(r"[*_]", "", h1)[:140]}. Читать по TL;DR → якорям → подвалу связей.'
        fin_line = '- **Входные зависимости (на чём базируется этот модуль):** корневой/справочный слой (входных файлов нет).\n'
        fout_line = '- **Исходящие связи (где этот модуль используется):** [Путеводитель](00_ARCHITECT_GUIDE.md#6-полный-реестр-файлов-базы-авто-генерация-100-покрытие) — реестр и навигация; [Глоссарий](00_GLOSSARY_AND_CONCEPT_MAP.md) — термины.\n'
        if not is_kb:
            # общий случай (не ожидается): минимальный подвал
            fout_line = '- **Исходящие связи (где этот модуль используется):** [Путеводитель](00_ARCHITECT_GUIDE.md#6-полный-реестр-файлов-базы-авто-генерация-100-покрытие) — навигация.\n'
        yaml_block = (
            '---\n'
            f'doc_id: "{doc_id(rel)}"\n'
            f'domain: "{canon_domain(rel)}"\n'
            'target_product: "both"\n'
            f'summary: "{summ.replace(chr(34), chr(39))}"\n'
            'depends_on: []\n'
            f'last_updated: "{LAST_UPDATED}"\n'
            '---\n'
        )
        tl_block = f'\n> **Суть документа (TL;DR):** {tl}\n'
        footer = ('\n---\n\n## Куда смотреть дальше (Связанные разделы)\n\n'
                  + fin_line + fout_line)
        c = yaml_block + tl_block + '\n' + c.lstrip('\n')
        if 'Куда смотреть дальше (Связанные разделы)' not in c:
            if not c.endswith('\n'):
                c += '\n'
            c += footer
            st['footer'] += 1
        st['yaml'] += 1; st['tl'] += 1
        write(rel, c)

# ---------- PHASE2: last_updated / domain / depends_on ----------
FIN_LINK_RE = re.compile(r'\(([^)#\s]+\.md)(?:#[^)\s]*)?\)')

for rel in scope:
    c = read(rel)
    if not c.startswith('---\n'):
        continue
    end = c.index('\n---\n', 4)
    fm, rest = c[:end], c[end:]
    changed = False
    # last_updated
    if 'last_updated:' not in fm:
        fm = fm + f'\nlast_updated: "{LAST_UPDATED}"'
        st['last'] += 1; changed = True
    # domain
    nd = canon_domain(rel)
    m = re.search(r'^domain: "(.*)"$', fm, flags=re.M)
    if m and m.group(1) != nd:
        fm = fm[:m.start()] + f'domain: "{nd}"' + fm[m.end():]
        st['domain'] += 1; changed = True
    # depends_on = цели «Входных зависимостей» подвала
    fin_targets = []
    for line in rest.split('\n'):
        if line.startswith('- **Входные зависимости'):
            for t in FIN_LINK_RE.findall(line):
                tgt = os.path.normpath(os.path.join(os.path.dirname(os.path.join(HOME, rel)), t))
                hr = os.path.relpath(tgt, HOME)
                if hr != rel and hr.endswith('.md') and os.path.isfile(tgt) and hr not in fin_targets:
                    fin_targets.append(hr)
            break
    dep_line = 'depends_on: [' + ', '.join(f'"{t}"' for t in fin_targets) + ']'
    m = re.search(r'^depends_on: \[.*\]$', fm, flags=re.M)
    if m and m.group(0) != dep_line:
        fm = fm[:m.start()] + dep_line + fm[m.end():]
        st['deps'] += 1; changed = True
    if changed:
        write(rel, fm + rest)

# ---------- PHASE3: демота лишних H1 ----------
for rel in scope:
    c = read(rel)
    lines = c.split('\n')
    inblock, seen_h1, out, demoted = False, 0, [], 0
    for ln in lines:
        if ln.startswith('```'):
            inblock = not inblock; out.append(ln); continue
        if not inblock and re.match(r'^# [^#]', ln):
            seen_h1 += 1
            if seen_h1 > 1:
                out.append('#' + ln)  # '# ...' -> '## ...'
                demoted += 1
                continue
        out.append(ln)
    if demoted:
        write(rel, '\n'.join(out))
        st['h1'] += demoted

# ---------- PHASE3b: строгость ATX — пробел после решёток ----------
for rel in scope:
    c = read(rel)
    lines = c.split('\n')
    inblock, out, fixed = False, [], 0
    for ln in lines:
        if ln.startswith('```'):
            inblock = not inblock; out.append(ln); continue
        if not inblock and re.match(r'^#{1,6}(?=[^\s#])', ln):
            ln = re.sub(r'^(#{1,6})', r'\1 ', ln, count=1)
            fixed += 1
        out.append(ln)
    if fixed:
        write(rel, '\n'.join(out))
        st['h1'] += 0  # не считаем как H1-демоту; отдельный счётчик ниже
        st.setdefault('atx', 0)
        st['atx'] = st.get('atx', 0) + fixed

# ---------- PHASE4: двусторонние ссылки (контент↔контент) ----------
def md_links(content, src_rel):
    """[(target_home_rel)] — разрешённые локальные .md-ссылки (не http, не индекс-цели)."""
    res = []
    src_abs = os.path.join(HOME, src_rel)
    for m in re.finditer(r'\[([^\]]*)\]\(([^)\s]+)\)', content):
        t = m.group(2)
        if t.startswith(('http://', 'https://', 'mailto:', 'MISSING:')):
            continue
        fp = t.split('#', 1)[0]
        if not fp:
            continue
        tgt = os.path.normpath(os.path.join(os.path.dirname(src_abs), fp))
        hr = os.path.relpath(tgt, HOME)
        if hr.endswith('.md') and os.path.isfile(tgt):
            res.append(hr)
    return res

content_files = [r for r in scope if r not in INDEX]
edges = []
for src in content_files:
    for hr in md_links(read(src), src):
        if hr in INDEX or hr == src:
            continue
        edges.append((src, hr))
edges = sorted(set(edges))

link_cache = {}
def links_of(rel):
    if rel not in link_cache:
        link_cache[rel] = set(md_links(read(rel), rel))
    return link_cache[rel]

for (x, y) in edges:
    if x in links_of(y):
        continue
    # y <- ответная ссылка на x в подвале y («Исходящие связи»)
    yc = read(y)
    y_abs = os.path.join(HOME, y)
    x_abs = os.path.join(HOME, x)
    lab = os.path.basename(x)[:-3]
    lk = make_link(y_abs, lab, x_abs)
    lines = yc.split('\n')
    done = False
    for i, ln in enumerate(lines):
        if ln.startswith('- **Исходящие связи'):
            if ln.rstrip().endswith('.'):
                body = ln.rstrip()[:-1]
                lines[i] = body + f'; {lk} — этот модуль используется в «{lab}».'
            else:
                lines[i] = ln.rstrip() + f'; {lk} — этот модуль используется в «{lab}».'
            done = True
            break
    if done:
        write(y, '\n'.join(lines))
        link_cache.pop(y, None)
        st['backlink'] += 1

# ---------- PHASE5: авто-реестр в Путеводителе ----------
reg_marker = 'Полный реестр файлов базы'  # текстовый маркер: устойчив к пробелу после ## (PHASE3b)
gc = read(GUIDE)
rows = []
for rel in scope:
    c = read(rel)
    dom, summ = '?', '?'
    if c.startswith('---\n'):
        e = c.index('\n---\n', 4)
        fm = c[:e]
        m = re.search(r'^domain: "(.*)"$', fm, flags=re.M)
        if m: dom = m.group(1)
        m = re.search(r'^summary: "(.*)"$', fm, flags=re.M)
        if m: summ = m.group(1)
    rows.append(f'| `{rel}` | {dom} | {summ[:90].replace("|", "/")} |')
section = ('## 6. Полный реестр файлов базы (авто-генерация; обновлять при добавлении файлов — чек-лист конституции §6)\n\n'
           '| Файл | domain | summary |\n|---|---|---|\n' + '\n'.join(rows) + '\n')
marker = '\n## Куда смотреть дальше (Связанные разделы)'
idx = gc.rfind(marker)
assert idx > 0, 'footer marker not found in guide'
mreg = re.search(r'\n##\s*6\. Полный реестр файлов базы[^\n]*\n', gc[:idx])
if mreg:
    new_gc = gc[:mreg.start() + 1] + section + gc[idx:]
else:
    new_gc = gc[:idx] + '\n' + section + gc[idx:]
if new_gc != gc:
    write(GUIDE, new_gc)
    st['registry'] = 1

# ---------- PHASE6: валидация (с пропуском code-fence) ----------
LINK_RE = re.compile(r'\[([^\]]*)\]\(([^)\s]+)\)')

def strip_fences(content):
    out, inblock = [], False
    for line in content.split('\n'):
        if line.startswith('```'):
            inblock = not inblock
            continue
        if not inblock:
            out.append(line)
    # инлайн-`code` — не ссылки (учебные примеры вида `[Текст](...)`)
    return re.sub(r'`[^`\n]*`', '', '\n'.join(out))

broken, total = [], 0
for rel in scope:
    c = strip_fences(read(rel))
    for m in LINK_RE.finditer(c):
        target = m.group(2)
        if target.startswith(('http://', 'https://', 'mailto:')):
            continue
        total += 1
        if target.startswith('MISSING:'):
            broken.append((rel, target, 'declared missing')); continue
        fp, anchor = (target.split('#', 1) + [None])[:2] if '#' in target else (target, None)
        if not fp:
            tgt_abs = os.path.join(HOME, rel)
        else:
            tgt_abs = os.path.normpath(os.path.join(os.path.dirname(os.path.join(HOME, rel)), fp))
        if not (os.path.isfile(tgt_abs) or os.path.isdir(tgt_abs)):
            broken.append((rel, target, 'no such file')); continue
        if anchor and os.path.isfile(tgt_abs):
            slugs = [s for (_, _, s) in headings(tgt_abs)]
            if anchor not in slugs:
                broken.append((rel, target, 'anchor not found'))

print('=== MIGRATE V2 STATS ===')
print(f"scope={len(scope)} yaml_added={st['yaml']} tl_added={st['tl']} footer_added={st['footer']}")
print(f"last_updated_added={st['last']} domain_rewritten={st['domain']} deps_rewritten={st['deps']}")
print(f"h1_demoted={st['h1']} atx_spaced={st.get('atx',0)} backlinks_added={st['backlink']} registry_added={st['registry']}")
print(f"links_total={total} broken={len(broken)}")
for b in broken[:60]:
    print(f"BROKEN | {b[0]} -> {b[1]} ({b[2]})")
if len(broken) > 60:
    print(f'... and {len(broken)-60} more')
sys.exit(0)
