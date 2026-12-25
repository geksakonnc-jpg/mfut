#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Стандартизация базы знаний: YAML frontmatter + TL;DR + подвал связей + link-check.
Non-destructive: только prepend/append, содержимое не удаляется. Идемпотентно."""
import os, re, sys, json

HOME = os.path.realpath(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# ============================ SLUG / HEADINGS ============================
def slugify(text):
    t = text.strip().lower()
    t = re.sub(r'[`*_~\[\]]', '', t)
    t = re.sub(r'[^\w\- ]', '', t, flags=re.UNICODE)
    t = t.replace(' ', '-')
    t = re.sub(r'-{2,}', '-', t).strip('-')
    return t

_HEAD_RE = re.compile(r'^(#{1,6})[ \t]*(.*)$')

def headings(path):
    """[(level, text, slug)] with GitHub-style dedup; fenced code skipped."""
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

def find_anchor(target_abs, kw):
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

def mlink(src_abs, label, target_rel, kw):
    tgt = os.path.join(HOME, target_rel)
    if not os.path.isfile(tgt):
        return f'[{label}](MISSING:{target_rel})'
    anchor = find_anchor(tgt, kw)
    rel = os.path.relpath(tgt, os.path.dirname(src_abs)).replace(os.sep, '/')
    return f'[{label}]({rel}#{anchor})' if anchor else f'[{label}]({rel})'

# ============================ PATHS / DEFAULTS ============================
P = 'export/layers/'
G  = P + '00_ARCHITECT_GUIDE.md'
GL = P + '00_GLOSSARY_AND_CONCEPT_MAP.md'
RM = P + 'README.md'
R  = 'export/RULES_AUDIT_PLAN.md'
MU = 'MUTANGOL_FOOTBALL_MEMES_FINAL.md'
SP = 'SPEC_DEMO_ARCADE.md'
M21 = P + 'game_mechanics/2.1_match_simulation.md'
M22 = P + 'game_mechanics/2.2_formats_integrator.md'
M23 = P + 'game_mechanics/2.3_players_attributes_roles.md'
M24 = P + 'game_mechanics/2.4_tactics_schemes_staff.md'
M25 = P + 'game_mechanics/2.5_club_management_economy_atmosphere.md'
M26 = P + 'game_mechanics/2.6_world_structure_leagues.md'
M27 = P + 'game_mechanics/2.7_game_modes.md'
M28 = P + 'game_mechanics/2.8_ux_ui_controls.md'
M29 = P + 'game_mechanics/2.9_worldgen_schedules_bg_sim.md'
M210= P + 'game_mechanics/2.10_audio_commentary_atmosphere.md'
F01 = P + 'foundations/01_club_structure_and_ecosystem.md'
F15 = P + 'foundations/15_philosophy_of_football.md'
E16 = P + 'power_economy/16_economy_football_marx_maslow.md'
E03 = P + 'power_economy/03_politics_money_power.md'
W05 = P + 'world_map/05_boom_bust_cases.md'
B1  = P + 'football_culture/locker_room/B1_unwritten_rules_code.md'
A1  = P + 'football_culture/dark_side/A1_match_fixing_betting.md'
GD43= P + 'gamedev_industry_and_competitors/4.3_aaa_football_manager.md'
GD413=P + 'gamedev_industry_and_competitors/4.13_anti_patterns.md'
GD45= P + 'gamedev_industry_and_competitors/4.5_indie_physics_soccer.md'

def L(label, target, kw='', note=''):
    return (label, target, kw, note)

def _same_file(src_abs, target_rel):
    return os.path.normpath(os.path.join(HOME, target_rel)) == os.path.normpath(src_abs)

NAV_IN   = L('Индекс базы', RM, 'индекс', 'где что лежит')
NAV_G    = L('Рубрикатор архитектора', G, 'смотреть', 'задача плана → этот слой')
NAV_GL   = L('Глоссарий понятий', GL, 'глоссарий', 'термин → канон-якорь')

# folder defaults: (domain, product, fin[], fout[])
FOLD = {
 P: ('systems', 'both', [L('Путеводитель', G, 'дерево', 'структура базы')], [NAV_GL]),
 P + 'foundations/': ('history_lore', 'both', [NAV_IN], [NAV_G]),
 P + 'power_economy/': ('management_economy', 'both',
     [L('Структура клуба', F01, 'внутренняя структура', 'клуб-как-сущность')],
     [L('Экономика-механики', M25, 'финансы', 'бюджет/контракты в игре')]),
 P + 'people/': ('rpg_stats', 'both',
     [L('Структура клуба', F01, 'внутренняя структура', 'встраивание ролей')],
     [L('Игроки-механики', M23, 'характеристики', 'атрибуты-модель'),
      L('Штаб-механики', M24, 'персонал', 'штаб/ИИ-модель')]),
 P + 'society_media/': ('media_culture', 'both', [NAV_IN],
     [L('Психология-менеджмента', M25, 'психология', 'давление-механики'),
      L('Культура трибун', P+'football_culture/dark_side/A5_ultras_tribunes_politics.md', 'иерархия', 'фан-механики')]),
 P + 'world_map/': ('history_lore', 'both',
     [L('Политика/деньги', E03, 'политика', 'контекст-владельцы')],
     [L('Архетипы клубов', P+'football_culture/business/V1_club_business_archetypes.md', 'пять архетипов', 'модели выживания'),
      L('Лиги-механики', M26, 'системы турниров', 'пирамиды в игре')]),
 P + 'future/': ('history_lore', 'both',
     [L('Крахи-кейсы', W05, 'падения', 'исторический базис')], [NAV_G]),
 P + 'broadcast_our_match/': ('media_culture', 'both', [NAV_IN],
     [L('Аудио-механика', M210, 'комментарий', 'звуко-слой трансляции'),
      L('Камеры-UX', M28, 'камера', 'взгляд-в-игре')]),
 P + 'philosophy_analyses/': ('philosophy_lore', 'both',
     [L('Философия-ядро', F15, 'философия футбола', 'общий контекст')],
     [L('Кодекс поля', B1, 'неписаных', 'этика → правила-механика'), NAV_G]),
 P + 'football_math_analysis/': ('math_metrics', 'both',
     [L('Правила-канон', R, '', 'о чём считаем'),
      L('Стенд-контроль', P+'football_math_analysis/00_control_stand.md', 'таблица матчей', 'контрольные числа')],
     [L('Симуляция-ядро', M21, 'суть механики', 'формулы → тик-модель'),
      L('ИИ-соперники', M24, 'соперников', 'метрики → решения ИИ')]),
 P + 'game_mechanics/': ('systems', 'both',
     [L('Правила-канон', R, '', 'ruleset-флаги'),
      L('Математика-ядро', P+'football_math_analysis/README.md', 'навигация', 'формулы и стенд')],
     [NAV_G, NAV_GL]),
 P + 'football_culture/dark_side/': ('dark_side_lore', 'full_sim_manager',
     [L('Трансферы-механики', M25, 'трансферы', 'легальный контур'),
      L('Экономика-теории', E16, 'теории', 'эконом-базис')],
     [L('События карьеры', M27, 'режимы', 'теневые риски → квесты/события'),
      L('Крахи-кейсы', W05, 'падения', 'реальные хронологии')]),
 P + 'football_culture/locker_room/': ('culture_lore', 'both',
     [L('Психология-менеджмента', M25, 'психология', 'мораль/раздевалка в игре')],
     [L('Мораль-механики', M25, 'психология', 'система-приёмник'),
      L('FM-боли', GD43, 'боли', 'антипаттерны диалогов')]),
 P + 'football_culture/business/': ('management_economy', 'full_sim_manager',
     [L('Крахи-кейсы', W05, 'таксономия', 'жизненные циклы'),
      L('Экономика-теории', E16, 'синтез', 'теории')],
     [L('Финансы-механики', M25, 'финансы', 'бюджет в игре')]),
 P + 'football_culture/alt_formats_culture/': ('culture_lore', 'both',
     [L('Правила-канон', R, '', 'своды форматов'),
      L('Интегратор', M22, 'матрица параметров', 'ruleset-переменные')],
     [L('Физика-среды', M21, 'среда', 'поверхности форматов')]),
 P + 'gamedev_industry_and_competitors/': ('gamedev_competitors', 'both',
     [L('Симуляция-ядро', M21, 'суть механики', 'наш контракт'),
      L('Режимы', M27, 'режимы', 'наши режимы')],
     [NAV_G, NAV_GL]),
}

# per-file overrides: path -> dict(d,p,s,t,fin,fout,dep_extra)
META = {}
def E(path, d=None, p=None, s='', t='', fin=None, fout=None, dep=None):
    m = META.setdefault(path, dict(d=None, p=None, s='', t='', fin=[], fout=[], dep=[]))
    if d: m['d'] = d
    if p: m['p'] = p
    if s: m['s'] = s
    if t: m['t'] = t
    if fin: m['fin'] = m['fin'] + list(fin)
    if fout: m['fout'] = m['fout'] + list(fout)
    if dep: m['dep'] = m['dep'] + list(dep)

# ---- корень / справочники ----
E(RM, d='systems', s='Индекс слоёв базы: структура папок, аннотации документов, связи между слоями.',
  t='Навигационный индекс всей базы знаний: дерево папок, краткие описания всех документов и карта связей между слоями.',
  fout=[L('Путеводитель', G, 'дерево', 'подробное дерево с аннотациями'), NAV_GL])
E(G, d='systems', s='Путеводитель архитектора: дерево базы, рубрикатор «где что смотреть», матрица2 продуктов, чек-лист входа, инструкция по YAML/TL;DR/якорям.',
  t='Единая точка входа для Системного Архитектора: как читать базу, где что смотреть, как делить на два продукта и как пользоваться стандартом документации.',
  fin=[L('Глоссарий', GL, 'формат записи', 'реестр понятий-приложение')], fout=[])
E(GL, d='systems', s='Глоссарий-карта понятий (блоки A–H): термин → определение → Source of Truth-якорь → cross-ссылки.',
  t='Алфавитно-тематический реестр всех терминов с якорными ссылками на канон-разделы. Вторая точка входа после путеводителя.',
  fin=[L('Путеводитель', G, 'дерево', 'структура для обхода')], fout=[L('Путеводитель §5', G, 'глоссарий', 'инструкция по стандарту')])
# ---- externals ----
E(R, d='rules', s='Канон правил всех форматов: источники-своды, реестр ruleset, инвентарь, метрики-план, архитектура ядра L0–L6.',
  t='Полный свод правил (IFAB/футзал/AMF/UEFS/F3x3/BSWW/уличный/зимний) + реестр ruleset: единственный источник «как играют».',
  fin=[NAV_IN], fout=[L('Интегратор форматов', M22, 'матрица параметров', 'правила → движок-флаги'),
                      L('Физика среды', M21, 'среда', 'поверхности по форматам')])
E(MU, d='chaos_mode', s='Каталог342 мемов + триггерная цепочка, частоты/редкость, анти-спам, импорт в config/memes.json.',
  t='Канон хаос-режима: как мемы вписываются в геймплей (ядро не меняем), откуда берутся триггеры и как импортируются записи.',
  fin=[L('Режимы', M27, 'режимы', 'куда встраиваются')],
  fout=[L('Точки стыковки', M21, 'стыковки', 'мутанты-механики'),
        L('Гейтинг прогрессии', M27, 'гейтинг', 'редкость-экономика')])
E(SP, d='systems', p='arcade_roblox', s='Спека демо-аркады: цель, зафиксированные решения, матрица/протокол теста, пороги решений, лист заморозки.',
  t='Протокол feel-тестирования демо: критерии «норм» и пороги решений до старта полной сборки.',
  fin=[L('Режимы аркады', M27, 'режимы', 'что тестируем')],
  fout=[L('Баланс-чек', M27, 'баланс прогрессии', 'пороги → QA-стенд')])
# ---- foundations ----
E(P+'foundations/01_club_structure_and_ecosystem.md', d='systems',
  s='Структура клуба: типология по5 осям, карта ролей/решений, внешнее окружение, эпистемология оценок.',
  t='Конструкция клуба-сущности: собственники/менеджмент/футбольная часть, кто что решает и как влияет окружение. Базис механик менеджмента.',
  fout=[L('Менеджмент-механики', M25, 'трансферы', 'клуб → игровые системы'),
        L('Лиги-механики', M26, 'системы турниров', 'клуб в мире')])
E(P+'foundations/02_origin_history_gentlemens_clubs.md',
  s='История зарождения клубов (таверны/школы/1863), вертикаль власти, любители vs профессионалы, джентльменское наследие.',
  t='Родословная клубов и что из «джентльменских генов» работает сегодня: культурный фундамент базы.')
E(P+'foundations/06_proto_football_world.md',
  s='Протофутбол народов мира: независимые изобретения, раскол1863–71, прямые потомки и архаики в большом футболе.',
  t='Генеалогия игры: что из народных форм вошло в большой футбол и другие виды спорта — происхождение правил и форматов.')
E(P+'foundations/15_philosophy_of_football.md', d='philosophy_lore',
  s='Философия футбола: Хуизинга и «магический круг», Кройф-геометрия, школы как философии, философские оси.',
  t='Игра против серьёзности: смысловые якоря для «чистой игры», школ и баланса красоты/результата.')
# ---- power_economy ----
E(P+'power_economy/03_politics_money_power.md',
  s='Политика/деньги/власть: спорт-вошинг, коррупция FIFA2015, четыре денежных сдвига, кейс Абрамовича/Chelsea.',
  t='Футбол как инструмент и добыча власти: политические эпизоды и санкционные риски для клубов.')
E(P+'power_economy/16_economy_football_marx_maslow.md',
  s='Экономика: марксистский разбор, пирамида Маслоу (клуб/игрок/болельщик),3 теории (игры/поведенческая/институционализм), синтез.',
  t='Теоретический каркас футбольной экономики: от Маркс/Маслоу до современных теорий — источник смыслов-формул для менеджмента.',
  fout=[L('Трансферы-механики', M25, 'трансферы', 'теории → рынок игроков')])
E(P+'power_economy/17_sponsors.md',
  s='Спонсоры: виды мест, хронология/рекорды, уход беттинга2026/27, отраслевая карта, власть спонсора.',
  t='Кто платит клубам и зачем: спонсорские модели, рекорды и регуляторный уход беттинга.')
E(P+'power_economy/18_sports_corporations.md',
  s='Корпорации над клубами: Adidas–Nike, продавцы данных, агенты-посредники, MCO/PE-фонды, медийные гиганты.',
  t='Верхний слой власти: производители/данные/посредники/конгломераты — влияние на клубы и экономику.')
# ---- people ----
E(P+'people/07_medicine_block.md',
  s='Медицина: хронология до биопаспорта, допинг-бой, кардиология, что медицина изменила в игре.',
  t='Как медицина изменила футбол: регенерация/травмы/контроль — источник моделей усталости и травм.')
E(P+'people/08_coaching_art_development.md',
  s='Эволюция тренерского/менеджерского/скаутского искусства: эпохи тактики, методы, системы поиска.',
  t='История трёх искусств управления игрой — контекст для типов тренеров и систем развития.')
E(P+'people/09_footballer_class_and_media_figures.md',
  s='Класс футболистов: от рабочего к медийной звезде, две «заслуженности» (спорт/деньги), влияние на проект.',
  t='Экономика и статус игрока: зарплатные реальности и медиа-персоны — базис контрактов и зарплатных потолков.')
E(P+'people/19_coaches_typology.md', d='tactics',
  s='Тренеры:6 типов по стилю,3 философских лагеря, география/образование, рынок труда.',
  t='Типология тренеров для ИИ-персонажей и найма: стили, философии, зарплатные реальности.')
E(P+'people/20_scouts_typology.md',
  s='Скауты: структура служб/сетей, методы поиска, критерии отбора, цена ошибок.',
  t='Как находят игроков на самом деле: сети/методы/ошибки — источник механик скаутинга и тумана войны.')
# ---- society / world / future ----
E(P+'society_media/04_fans_emotions_society.md', d='culture_lore',
  s='Фаны: механика чувства, трибунная культура/протесты, трагедии-регуляторы, эмоции против денег.',
  t='За что любят и как регулируется народная сила: эмоции-базис для атмосферы, морали и фан-давления.')
E(P+'society_media/13_media_influence.md',
  s='Медиа-волны (газеты→радио→ТВ→кабель→интернет) и влияние на экономику/менеджмент/игру/фанов.',
  t='Как носители переделывали футбол: хронология волн и четыре мишени влияния — контекст ТВ-прав и хайпа.')
E(P+'world_map/05_boom_bust_cases.md',
  s='Таксономия владельцев и хронологии падений/взлётов: Анжи, Leeds, Rangers, Parma, Leicester, Brighton, RB Leipzig.',
  t='Анатомия взлётов-падений: реальные кейсы и таблицы паттернов для моделирования крахов в менеджере.',
  fin=[L('Договорняки-контекст', A1, 'договорняки', 'теневая сторона кейсов')])
E(P+'world_map/10_countries_federations.md',
  s='Страны/федерации: FIFA и6 конфедераций, великая пятёрка, три типа футбольных государств.',
  t='Политическая география футбола: как устроены лиги и власти по регионам — базис мира-карты.')
E(P+'world_map/11_clubs_boom_bust_by_country.md',
  s='Клубы по странам: Россия-патроны, Англия-пирамиды, Италия-концерны, Германия-институты, Южная Америка.',
  t='Географический срез взлётов-падений: гены крахов по странам для генерации мира.')
E(P+'world_map/12_lower_amateur_alternative_leagues.md',
  s='Низшие/любительские/альтернативные лиги: пирамиды Англии/Германии, Медиалига, «вне пирамиды».',
  t='Подводный футбол: устройство нижних слоёв — для пирамид, любительских режимов и альтернативных лиг.')
E(P+'future/14_future_of_football.md',
  s='Будущее: Суперлига-3 жизни, реформы турниров, санкции,7 трендов,3 сценария2035.',
  t='Тренды и сценарии на10 лет вперёд — влияют на структуры лиг и долгосрочный менеджмент.')
# ---- broadcast ----
E(P+'broadcast_our_match/21_tv_director_match.md',
  s='Режиссёр трансляции: двухтраковая модель канала, план камер C1–C8, хронометраж канона, конфликты [Сценарий].',
  t='Как режиссёр «режет» наш матч: роли каналов и план-камеры — основа кинематографии трансляции.')
E(P+'broadcast_our_match/22_cameramen_match.md',
  s='Операторы: ремесло взгляда, бригада C1–C8+R1–R2, разбор3 эпизодов канона, конфликты профессии [Сценарий].',
  t='Что снимает каждый оператор: позиции-планы и приёмы работы с ключевыми эпизодами.')
E(P+'broadcast_our_match/23_stadium_journalists_match.md',
  s='Журналисты: три зоны=три правды (репортёр/ТВ/блогер), версии одного матча, конфликты [Сценарий].',
  t='Три перспективы одного события — модель многослойности нарратива (для комментария и СМИ-слоя).')
E(P+'broadcast_our_match/24_around_football_relationships.md',
  s='Околофутбольные узлы: игроки/тренеры/судьи/фаны/семьи/медиа —8 связей и матрица рисков [Сценарий].',
  t='Социальная сеть матча: кто с кем связан и как конфликты транслируются в результат.')
E(P+'broadcast_our_match/25_broadcast_camera_rules.md',
  s='Правила трансляций: стандарт позиций FIFA/UEFA/LaLiga (Annex E), геометрия камер, роли, бюджеты-уровни.',
  t='Норматив раскладки камер — канон для реализации трансляции в симуляторе.',
  fout=[L('Камеры-симуляторы', P+'broadcast_our_match/26_cameras_in_football_simulators.md', 'пресеты', 'реализация в играх')])
E(P+'broadcast_our_match/26_cameras_in_football_simulators.md', d='ux_ui',
  s='Камеры в симуляторах: пресеты FC/eFootball/FM, слайдеры, моды «как ТВ», сравнение с реальной трансляцией.',
  t='Как игра «смотрит» на матч: референсы пресетов/слайдеров для нашей камеры.')
# ---- philosophy ----
for fn, summ, tl in [
 ('aristotle_virtue_mean_football.md','Аристотелизм: телос (гол), золотая середина тактики, команда>игрока, форма/материя.','Течением о футболе: цель игры, тактика как этика и приоритет команды над игроком.'),
 ('derrida_play_deconstruction_football.md','Дерида/Витгенштейн/Гадамер: деконструкция бинарностей, правила=языковая игра, игра-событие.','Как правила чтутся и пере-читаются: деконструкция матча и философия игры.'),
 ('existentialism_sartre_camus_football.md','Экзистенциализм: Сартр (другая команда, судья-одиночество), Камус (нравственность поля).','Свобода-выбор в матче: присутствие соперника и одиночество решений.'),
 ('nietzsche_will_to_power_football.md','Ницше: excellence vs правило, «рабская» негативная игра, дионисийское/аполлоновское.','Воля к силе на поле: красота-против-защиты как моральный конфликт стилей.'),
 ('plato_ideal_forms_football.md','Платон: идеальная форма игры и игрока, канон-как-идея, красота vs результат.','Идеал против реальности: к чему стремится клуб, когда строит «правильный футбол».'),
 ('pythagoras_numbers_geometry_football.md','Пифагореизм: число/геометрия/гармония, ритмомахия → статистика и анализ.','Футбол как число и гармония: исторический корень аналитического взгляда.')]:
    E(P+'philosophy_analyses/'+fn, s=summ, t=tl)
# ---- math ----
E(P+'football_math_analysis/README.md',
  s='Индекс матбазы: дерево разделов, антигаллюционационные правила, навигация, стенд-соглашения.',
  t='Вход в формульную базу: правила честности чисел и карта разделов00–07.')
E(P+'football_math_analysis/00_control_stand.md',
  s='Единый числовой стенд А vs Б: таблица5 матчей, агрегаты, производные, соглашения [СТЕНД].',
  t='Контрольные данные для проверки всех формул: канон стенда — не менять.',
  fout=[L('Симуляция-ядро', M21, 'суть механики', 'стенд калибрует тик-модель')])
E(P+'football_math_analysis/01_probability_and_statistics.md',
  s='Вероятности/статистика: Пуассон, Байес, xG, PPDA, EMA — аппарат, формулы, стенд, применение.',
  t='Ядро вероятностной симуляции: как считать вероятности голов, прессинга и оценки сил.')
E(P+'football_math_analysis/02_graph_theory.md',
  s='Графы: эволюция пасов, PageRank, центральность — аппарат, формулы, стенд, применение.',
  t='Сетевой анализ матча: «кто через кого атакует» — метрики для ИИ и скаутинга.')
E(P+'football_math_analysis/03_euclidean_geometry.md',
  s='Евклидова геометрия: кинематика, Pitch Control, Вороной, гомография — формулы и стенд.',
  t='Пространственная математика поля: дистанции/зоны/углы — базис Pitch Control и позиционирования.',
  fout=[L('Физика действий', M21, 'давление', 'Pitch Control → P_success'),
        L('Сетевая физика', M21, 'сетевая физика', 'кинематика → тик-модель')])
E(P+'football_math_analysis/04_non_euclidean/04a_spherical_ball_geometry.md',
  s='Сферическая геометрия мяча S²: вращение, эффект Магнуса, дуги — формулы и стенд.',
  t='Физика-геометрия полёта и вращения мяча: изгиб траектории как математика.')
E(P+'football_math_analysis/04_non_euclidean/04b_hyperbolic_tactics.md',
  s='Гиперболическая геометрия H² как пространство представления тактики — формулы и стенд.',
  t='Нелинейная модель тактического пространства: растущие объёмы вариантов-решений.')
E(P+'football_math_analysis/04_non_euclidean/04c_riemannian_state_space.md',
  s='Риманова геометрия: многообразие состояний команды, метрика-форма — формулы и стенд.',
  t='Математика «формы команды»: состояние как точка многообразия с метрикой-формой.')
E(P+'football_math_analysis/05_mathematical_analysis.md',
  s='Матанализ: xG-поверхность, оптимизация, временные ряды — формулы и стенд.',
  t='Непрерывная математика xG/прогнозов: поверхности вероятностей и ряды-тренды.')
E(P+'football_math_analysis/06_game_theory.md',
  s='Теория игр: пенальти-равновесие, Нэш, аутдрафтинг — формулы и стенд.',
  t='Стратегические равновесия: пенальти и тактические решения как игры с выигрышами.',
  fout=[L('Экономика-теории', E16, 'теория игр', 'связь с эконом-слойм')])
E(P+'football_math_analysis/07_pipeline_and_priorities.md',
  s='Итоговый пайплайн: L1 event → L2 CV → L3 трекинг, формулы-вехи, приоритеты данных.',
  t='Что из чего считать и в каком порядке: дорожная карта аналитики данных.')
# ---- game_mechanics ----
E(M21, d='physics_engine',
  s='Симуляция матча: tick-модель, поверхности/погода, действия+P_success, судейство, форматы, сетевая физика/авторитет сервера.',
  t='Ядро обоих продуктов: как считается матч от тика до события — физика покрытий, шансы действий и сетевой контракт.',
  dep=[R, P+'football_math_analysis/01_probability_and_statistics.md', P+'football_math_analysis/03_euclidean_geometry.md'])
E(M22, d='rules',
  s='Интегратор форматов: master-таблица параметров ruleset, судейские нюансы/фолы (Этап1), аркадный слой.',
  t='Один движок — все форматы: конфиг-переменные правил и расширенная матрица фолов/наказаний.',
  fin=[L('Правила-канон', R, '', 'полные тексты сводов')])
E(M23, d='rpg_stats',
  s='Игроки: каталог атрибутов, позиции/роли, физиология/усталость/травмы, возраст/академия/развитие.',
  t='Контракт персон: из чего складывается игрок и как он устаёт, растёт и травмируется.')
E(M24, d='tactics',
  s='Тактика: конструктор фаз/схем/прессинга, персонал клуба, ИИ-соперники.',
  t='Как принимаются тактические решения (человек и ИИ) и из чего состоит тренерский штаб.')
E(M25, d='management_economy',
  s='Менеджмент: трансферы/скаутинг/контракты, финансы/инфраструктура/FFP, психология/раздевалка/медиа.',
  t='Экономический и социальный контур клуба в игре: деньги, люди и давление для Полного менеджера.')
E(M26, d='systems',
  s='Мир: системы турниров (лиги/конференции/кубки), регламенты и календарь.',
  t='Как устроен футбольный мир вокруг клуба: пирамиды, форматы и расписания.')
E(M27, d='systems',
  s='Режимы: полный список входов (кариера/быстрый матч/онлайн/хаос), общие системы, баланс прогрессии (Этап1).',
  t='Что запускает игрок: режимы-контракты, мета-циклы и кривые прогрессии — точка подключения мутантов/мемов.',
  fin=[L('Каталог мемов', MU, 'сводка', 'триггерная база хаос-режима')])
E(M28, d='ux_ui',
  s='UX/UI и управление: слоистый UI менеджера, HUD аркады, схемы ввода (клавиши/геймпад/тач), Roblox-специфика.',
  t='Интерфейс-контракт двух продуктов: как игрок нажимает и что видит на каждом устройстве.')
E(M29, d='systems',
  s='Генерация мира: календари (circle/constraints/кубки), процедурные клубы, фоновая quick-sim с бюджетами FPS.',
  t='Как рождается расписание и мир, и как сотни фоновых матчей считаются без тормозов (сиды, чанки, fast-forward).')
E(M210, d='audio_atmosphere',
  s='Аудио: крауд-система/кричалки, звуки покрытий, динамический комментарий, мем-вставки хаос-режима.',
  t='Звуковой контракт: атмосфера стадиона, комментарий по событиям и мемные сэмплы — что слышит игрок.')
# ---- football_culture ----
for fn, summ, tl in [
 ('dark_side/A1_match_fixing_betting.md','Договорняки: организация синдикатов, продукты ставок/spot-fixing, детекция (Sportradar/Federbet), санкции.','Механика фиксации матчей — теневые события-риски для карьеры менеджера и лиг.'),
 ('dark_side/A2_corruption_federation_referees.md','Коррупция: откаты за права/выборы, судейская предвзятость, почему работает, игровой смысл.','Как ломаются регуляторы и судейство — настройки реалистика и теневые сюжеты.'),
 ('dark_side/A3_shadow_transfers_agents.md','Теневые трансферы: агентские войны/серые комиссии, фиктивные сделки/обход FFP, шантаж контрактами.','Серая экономика трансферов — риски-механики для рынка игроков в менеджере.'),
 ('dark_side/A4_doping_pharmacology.md','Допинг: эволюция фармакологии, ВАДА/TUE-регуляция, цена форсированного восстановления.','Биологическая тень спорта: стимуляторы/восстановление как события-риски с последствиями.'),
 ('dark_side/A5_ultras_tribunes_politics.md','Околофутбол: иерархия фан-движений, перфомансы/ритуал, тёмная сторона, игровой смысл.','Трибуны как сила: ритуалы, «12-й игрок» и риски — механики атмосферы и фан-давления.'),
 ('locker_room/B1_unwritten_rules_code.md','Неписаные правила: фэйр-плей-код, «грязный» тактический код, архетипы приёмов, смысл для игры.','Моральный кодекс поля поверх Laws: что карается репутацией, а не свистком.'),
 ('locker_room/B2_locker_room_anatomy.md','Анатомия раздевалки: кланы, капитан-иерархия, посвящения, сливы тренера, эффект нового тренера.','Социум команды изнутри: группировки и ритуалы, двигающие мораль и результаты.'),
 ('locker_room/B3_player_coach_psychology.md','Психика: синдромы игроков (2-й сезон/звёздная болезнь/страх пенальти/выгорание), тренеры, формула влияния.','Психологические статусы-модификаторы: как состояние меняет perf на поле.'),
 ('business/V1_club_business_archetypes.md','5 архетипов клубного бизнеса (донор/мешок/50+1/лифт/любительский) с циклами и рисками.','Модели выживания клубов — стартовые условия и сценарии для карьеры менеджера.'),
 ('business/V2_media_hype_info_wars.md','Медиа-войны: инсайды-слухи, пресс-конференции-оружие, мем-троллинг, подпитка хаоса.','Информационное давление как механика: слухи двигают цены, мемы — репутацию и хаос-режим.'),
 ('alt_formats_culture/G1_street_football_culture.md','Улица: панна-кодекс, респект/стиль/музыка, форматы-контейнеры (1×1/3×3/квадрат).','Дух уличного футбола: ценности и ритуалы двора для аркадных режимов.'),
 ('alt_formats_culture/G2_futsal_culture.md','Футзал: бразильская/испанские школы,5-й полевой, тактические фолы-ресурс.','Культура малого поля: стили игры и экономика фолов для футзал-режимов.'),
 ('alt_formats_culture/G3_beach_winter_culture.md','Пляжный (шоу/карнавал) и зимний (суровость/оранжевый мяч) футболы: дух и характер.','Два сезонных формата-настроения: карнавал песка и суровость снега.')]:
    E(P+'football_culture/'+fn, s=summ, t=tl)
# ---- gamedev ----
GD = P + 'gamedev_industry_and_competitors/'
for fn, prod, summ, tl in [
 ('4.1_aaa_ea_sports_fc.md','both','EA Sports FC: HyperMotion/Motion Matching, сетевой код22 игроков, UT-монетизация, ошибки EA.','Эталон массового симулятора: что копировать (анимации/сеть) и не повторять (рескин/DDA).'),
 ('4.2_aaa_efootball.md','both','eFootball: физика мяча-твёрдого тела, Player ID, провал UE-запуска2022 при F2P.','Уроки веса-мяча и кейс сырого F2P-релиза: контент-глубина обязательна на старте.'),
 ('4.3_aaa_football_manager.md','full_sim_manager','FM: вероятностные деревья, БД500к/регены/скаутинг, боли (чит-мета/диалоги/микроменеджмент).','Эталон менеджерской глубины и её боли: что брать и чего избегать в Полном симуляторе.'),
 ('4.4_indie_rematch.md','arcade_roblox','Rematch:5×5 от3-го лица, одно тело=один игрок, без фолов, паркур/комбо.','Онлайн-аркада скилла: управление-одним и чистая физика без судейских правил.'),
 ('4.5_indie_physics_soccer.md','both','PSO/Supraball/Rocket League: контакт-физика без рельсов, сервер-авторитет против читов.','Эталоны честной физики и сетевой архитектуры — обязательные требования к ядру.'),
 ('4.6_indie_arcade_classics.md','arcade_roblox','Sociable/Kopanito/Street/Volta: комбо-финты, суперудары, борт-отражения, juice.','Аркадная «сочность»: набор приёмов game-feel для обеих оболочек.'),
 ('4.7_mobile_match_games.md','both','Mobile-матч: стик+свайпы, короткие сессии, гача; DLS = баланс матч+стройка клуба.','Сенсорное управление и короткие сессии — референсы UX для мобильных веток.'),
 ('4.8_mobile_managers_narrative.md','both','Mobile-менеджеры: Top Eleven/OSM (10-15 мин/день, асинхрон), Score! Hero (нарратив-эпизоды).','Удержание через ежедневные петли и эпизодическую карьеру — паттерны для режимов.'),
 ('4.9_roblox_anime_blue_lock.md','arcade_roblox','Blue Lock-хиты Roblox: Flow/awakening, гача-стили, дриблинг-рывки, вирусность.','Что вирусится в Roblox-футболе: механики удержания для нашей аркады.'),
 ('4.10_roblox_sls_touch.md','arcade_roblox','SLS/Touch: прилипание vs хитбокс, индикаторы силы/подкрутки, подкаты/дайвинги.','Реализация управления мячом в Roblox: UX-уроки для ядра аркады.'),
 ('4.11_roblox_tps_street.md','arcade_roblox','TPS Street: ручной контроль/финты/навесы, кланы/лиги — хардкор-ниша Roblox.','Скилл-хардкор как ниша: ручной контроль и клан-лиги для онлайн-слоя.'),
 ('4.12_roblox_simulators.md','arcade_roblox','Goal Kick/SSL-симуляторы: прокачка удара, питомцы/бусты, дейлики/ребирты/трейды/косметика.','Прогресс-циклы Roblox-симуляторов: что удерживает и где инфляция-риск.'),
 ('4.13_anti_patterns.md','both','Реестр анти-паттернов: рельсы/DDA/инфляция/имба-мета/UI-ад/рассинхрон + чек-лист плана.','Жёсткие запреты и QA-чек-лист: ограничения, которые обязан учесть план архитектора.')]:
    E(GD+fn, p=prod, s=summ, t=tl)
E(GD+'4.9_roblox_anime_blue_lock.md', fout=[L('Сетевая физика', M21, 'сетевая физика', 'вирусность не врёт физике'),
                                             L('Каталог мемов', MU, 'сводка', 'ротация-контент')])
E(GD+'4.10_roblox_sls_touch.md', fout=[L('Сетевая физика', M21, 'сетевая физика', 'авторитет сервера'),
                                        L('Управление', M28, 'схемы ввода', 'UX-контракт')])
E(GD+'4.11_roblox_tps_street.md', fout=[L('Сетевая физика', M21, 'сетевая физика', 'хардкор-контроль vs сеть'),
                                         L('Кодекс улицы', P+'football_culture/alt_formats_culture/G1_street_football_culture.md', 'кодексы', 'культура-контекст')])
E(GD+'4.12_roblox_simulators.md', fout=[L('Баланс прогрессии', M27, 'баланс прогрессии', 'прогресс-контракт'),
                                         L('Каталог мемов', MU, 'сводка', 'косметика-мемы')])
E(GD+'4.13_anti_patterns.md', fout=[L('Матрица продуктов', G, 'матрица разделения', 'где применяются запреты')])
E(GD+'4.5_indie_physics_soccer.md', fout=[L('Сетевая физика', M21, 'сетевая физика', 'сервер-авторитет → ядро')])
E(GD+'4.3_aaa_football_manager.md', fout=[L('Раздевалка-культура', P+'football_culture/locker_room/B2_locker_room_anatomy.md', 'анатомия', 'диалоги-референс'),
                                            L('UI-контракт', M28, 'полный менеджер', 'слоистый UI')])
# chain extras: dark_side → крахи/кариера уже в folder; A-файлы доп. → RULES-контекст не нужен.
for ap in ['dark_side/A1_match_fixing_betting.md','dark_side/A2_corruption_federation_referees.md',
           'dark_side/A3_shadow_transfers_agents.md','dark_side/A4_doping_pharmacology.md',
           'dark_side/A5_ultras_tribunes_politics.md']:
    pass  # folder defaults покрывают цепочку3

# ============================ BUILD ============================
def yq(s):
    return '"' + s.replace('\\', '\\\\').replace('"', '\\"') + '"'

def doc_id(rel):
    x = rel[:-3] if rel.endswith('.md') else rel
    if x.startswith('export/'):
        x = x[len('export/'):]
    return x.replace('/', '.')

def folder_of(rel):
    i = rel.rfind('/')
    return rel[:i+1] if i >= 0 else ''

def build_links(src_abs, items):
    out, seen = [], set()
    for (lab, tgt, kw, note) in items:
        if not tgt or _same_file(src_abs, tgt):
            continue
        key = (lab, tgt)
        if key in seen:
            continue
        seen.add(key)
        s = mlink(src_abs, lab, tgt, kw or '')
        out.append(s + (f' — {note}' if note else ''))
    return out

stats = dict(files=0, yaml=0, tl=0, footer=0, skipped=0)

# discovery: все md в scope
scope = []
for root, dirs, files in os.walk(os.path.join(HOME, 'export', 'layers')):
    for f in files:
        if f.endswith('.md'):
            scope.append(os.path.relpath(os.path.join(root, f), HOME))
for ext in (R, MU, SP):
    if os.path.isfile(os.path.join(HOME, ext)):
        scope.append(ext)
scope = sorted(set(scope))

for rel in scope:
    abs_path = os.path.join(HOME, rel)
    meta = META.get(rel, {})
    dom = meta.get('d')
    prod = meta.get('p')
    summ = meta.get('s', '')
    tl = meta.get('t', '')
    fin = list(meta.get('fin', []))
    fout = list(meta.get('fout', []))
    dep_extra = list(meta.get('dep', []))
    # folder defaults
    fo = folder_of(rel)
    fdef = FOLD.get(fo) or FOLD.get(P)
    if fdef:
        fd_dom, fd_prod, fd_fin, fd_fout = fdef
        if not dom: dom = fd_dom
        if not prod: prod = fd_prod
        fin = fd_fin + fin
        fout = fout + fd_fout
    if not dom: dom = 'systems'
    if not prod: prod = 'both'
    # fallback summary/tl из H1
    hs = headings(abs_path)
    h1 = hs[0][1] if hs else os.path.basename(rel)
    if not summ: summ = h1[:160]
    if not tl: tl = f'Ключевой слой базы: {h1[:140]}. Читать по TL;DR → якорям → подвалу связей.'

    with open(abs_path, encoding='utf-8') as f:
        content = f.read()

    added_yaml = added_tl = added_footer = False
    if not content.startswith('---\n'):
        deps = []
        for (_, t, _, _) in fin:
            if t and t not in deps: deps.append(t)
        for t in dep_extra:
            if t and t not in deps: deps.append(t)
        yaml_lines = ['---',
            f'doc_id: {yq(doc_id(rel))}',
            f'domain: {yq(dom)}',
            f'target_product: {yq(prod)}',
            f'summary: {yq(summ.replace(chr(10), " ").strip())}',
            'depends_on: [' + ', '.join(yq(d) for d in deps) + ']',
            '---']
        tl_block = f'\n\n> **Суть документа (TL;DR):** {tl.strip()}\n'
        content = '\n'.join(yaml_lines) + tl_block + '\n' + content.lstrip('\n')
        added_yaml = added_tl = True
    elif 'Суть документа (TL;DR)' not in content[:600]:
        # вставить TL;DR после закрывающего --- фронтматтера
        m = re.match(r'^---\n.*?\n---\n', content, flags=re.S)
        if m:
            content = m.group(0) + f'\n> **Суть документа (TL;DR):** {tl.strip()}\n' + content[m.end():]
            added_tl = True

    if 'Куда смотреть дальше (Связанные разделы)' not in content:
        src_abs = abs_path
        fin_l = build_links(src_abs, fin)
        fout_l = build_links(src_abs, fout)
        fb = ['\n---\n', '\n## Куда смотреть дальше (Связанные разделы)\n']
        if fin_l:
            fb.append('\n- **Входные зависимости (на чём базируется этот модуль):** ' + '; '.join(fin_l) + '.\n')
        else:
            fb.append('\n- **Входные зависимости:** корневой/справочный слой (входных файлов нет).\n')
        if fout_l:
            fb.append('- **Исходящие связи (где это используется):** ' + '; '.join(fout_l) + '.\n')
        else:
            fb.append('- **Исходящие связи:** точка входа — используйте как источник (см. глоссарий/путеводитель).\n')
        if not content.endswith('\n'):
            content += '\n'
        content += ''.join(fb)
        added_footer = True

    if added_yaml or added_tl or added_footer:
        with open(abs_path, 'w', encoding='utf-8') as f:
            f.write(content)
        stats['files'] += 1
        stats['yaml'] += added_yaml
        stats['tl'] += added_tl
        stats['footer'] += added_footer
    else:
        stats['skipped'] += 1

# ============================ VALIDATE LINKS ============================
LINK_RE = re.compile(r'\[([^\]]*)\]\(([^)\s]+)\)')
broken, total_links, checked_files = [], 0, 0
for rel in scope:
    abs_path = os.path.join(HOME, rel)
    try:
        with open(abs_path, encoding='utf-8') as f:
            text = f.read()
    except FileNotFoundError:
        continue
    checked_files += 1
    for m in LINK_RE.finditer(text):
        target = m.group(2)
        if target.startswith(('http://', 'https://', 'mailto:')):
            continue
        total_links += 1
        if target.startswith('MISSING:'):
            broken.append((rel, target, 'declared missing'))
            continue
        if '#' in target:
            fpath, anchor = target.split('#', 1)
        else:
            fpath, anchor = target, None
        if not fpath:
            tgt_abs = abs_path
        else:
            tgt_abs = os.path.normpath(os.path.join(os.path.dirname(abs_path), fpath))
        if not (os.path.isfile(tgt_abs) or os.path.isdir(tgt_abs)):
            broken.append((rel, target, 'no such file'))
            continue
        if anchor:
            slugs = [s for (_, _, s) in headings(tgt_abs)]
            if anchor not in slugs:
                broken.append((rel, target, 'anchor not found'))

print('=== STANDARDIZE STATS ===')
print(f"files_modified={stats['files']} yaml_added={stats['yaml']} tl_added={stats['tl']} footer_added={stats['footer']} already_ok={stats['skipped']}")
print(f"scope_files={len(scope)} checked_files={checked_files} links_total={total_links} broken={len(broken)}")
for b in broken[:80]:
    print(f"BROKEN | {b[0]} -> {b[1]} ({b[2]})")
if len(broken) > 80:
    print(f'... and {len(broken)-80} more')
sys.exit(0)
