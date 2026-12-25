"""Генерирует машиночитаемые сводки плана приложения (M10/M11, экраны, стек, этапы).

Запуск: python _gen_app_plan.py   (рядом с mutangol_app_plan.md и config/)
Выход: mutangol_app_plan.json, mutangol_core_spec.json
"""
import io
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = HERE

RUNTIME = {
    "platform": "roblox_ts",
    "language": "typescript_strict",
    "rng": "pcg32_u32",
    "robots": ["roblox-ts", "rojo", "vitest", "vite_studio"],
    "core_no_bigint": True,
    "core_no_engine_physics": True,
    "server_authoritative": True,
}

BUILDS = {
    "roblox": {"tool": "roblox-ts + Rojo", "target": "Luau (Roblox Studio)", "ball": "Part Anchored=true, CanCollide=false"},
    "steam_pc": {"variant_a": "Web-клиент (Babylon.js/Three.js/PlayCanvas) + Electron/Tauri",
                 "variant_b": "Unity/C# или Godot (порт TS-ядра ~1500 строк)"},
    "mobile": {"variant_a": "Capacitor (iOS/Android)", "variant_b": "порт движка"},
}

STACKS = {
    "core": "TypeScript strict, 0 сторонних зависимостей; пакеты core/{math,geometry,physics,sim,input,replay,config}",
    "stats": "stats/ (StatResolver, PresetMixer, V2 Hook Processor)",
    "roblox": "roblox/ — Rojo-адаптер: Heartbeat + accumulator, InputBegan/Ended -> InputFrame, Part-мяч",
    "studio": "studio/ — Vite + TypeScript + HTML5 Canvas (5 модулей + Живой Полигон)",
    "client": "client/ — экраны, HUD, Look-Ahead Camera Rig, Interpolator",
    "tools": "tools/genConfig.ts — перенос _gen_config.py",
    "tests": "Vitest; tests/golden/*.json (TS-reference)",
}

MODULES_APP = [
    {"id": "M10", "phase": 4, "name": "studio/", "depends_on": ["M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08", "M09"],
     "contract": "5 модулей поверх config/*.json + schema_meta.json; ядро M01-M09 как библиотека для Полигона",
     "dod": ["Студия не сохраняет значения вне range/enum и конфликтующие раскладки",
             "Изменение grass_wet.mu или curve в UI мгновенно перестраивает траекторию без перезапуска"],
     "modules": ["Тюнер физики и пресетов", "Конструктор игроков и команд", "Редактор стадионов и погоды",
                 "Редактор раскладок и комбо", "Редактор правил и режимов v2", "Живой Полигон (A/B, Hot-Reload)"]},
    {"id": "M11", "phase": 4, "name": "meta/ + client/", "depends_on": ["M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08", "M09"],
     "contract": "Экраны (Меню/Лобби/HUD/Кинотеатр), Look-Ahead Camera Rig, интерполятор, Карьера/Менеджер, feature_flags v2, Hot-Reload F5",
     "dod": ["Лунный час (gravity x0.35): навесы адаптируют угол/скорость",
             "Сумо-футбол: фолы/нокдауны отключены, выталкивание за круг -> штраф 5 с",
             "Рейтинг lock_control_preset=pro переводит всех на Pro",
             "Луна-свиток <=1 раз за матч и не позднее 30 с до конца"],
     "modules": ["Главное меню", "Предматчевое лобби", "Игровой HUD", "Кинотеатр повторов", "Карьера/Менеджер",
                 "Look-Ahead Camera Rig (60/25/15%)", "Hot-Reload по F5"]},
]

STAGES = [
    {"n": 0, "name": "Фундамент и метаданные", "modules": ["M01", "M02"],
     "dod": ["0 конфликтов в Controls.json", "unit-тесты математики и RNG 100%"]},
    {"n": 1, "name": "Физика мяча и поля", "modules": ["M03"],
     "dod": ["Golden 28 м/с 10°: R 27.334, H 1.205, T 0.991", "100k тиков фаззинга без туннелирования/NaN"]},
    {"n": 2, "name": "Локомоция и Stat Engine", "modules": ["M04", "M05"],
     "dod": ["Спринт 0-30 м ~4.6 с", "Ощутимая разница инерции и магнита Rookie vs Pro"]},
    {"n": 3, "name": "Ввод, BallFSM и атака", "modules": ["M05", "M06"],
     "dod": ["Прототип «Арена 1v0/2v0»: пасы на ход с упреждением, кручёные удары в девятку, приём на ход"]},
    {"n": 4, "name": "Дриблинг, финты и борьба", "modules": ["M05", "M07"],
     "dod": ["Защитник выбивает мяч в окне между касаниями", "Силовой игрок укрывает мяч корпусом"]},
    {"n": 5, "name": "Защита, подкаты и судейство", "modules": ["M07"],
     "dod": ["Подкат в мяч продолжает игру", "Подкат сзади в ноги ставит стандарт и отводит соперников за R_safe"]},
    {"n": 6, "name": "Вратарь и ИИ 3v3", "modules": ["M08", "M09"],
     "dod": ["100 авто-матчей Bot 3v3 vs Bot 3v3 без сбоев", "адекватный % сейвов и командная игра"]},
    {"n": 7, "name": "Студия Конфигураторов (v1)", "modules": ["M10"],
     "dod": ["Любой параметр физики/стата/поля настраивается через UI и тестируется на полигоне без правки кода"]},
    {"n": 8, "name": "Матчевый цикл, Менеджер и v2", "modules": ["M09", "M11"],
     "dod": ["Полноценное приложение с карьерой, реплеями, сетевым заделом и режимами v2 поверх единого ядра"]},
]

CI = [
    {"level": 1, "name": "Unit & Math", "what": "векторы, геометрия, PCG32, lint-изоляция core/ + запрещённые конструкции",
     "require": "100% unit-тестов"},
    {"level": 2, "name": "Config & Controls", "what": "cfgHash (manifest.json), schema_meta-покрытие, _check_dup.check_dups для 6 комбинаций",
     "require": "0 конфликтов, manifest_ok True"},
    {"level": 3, "name": "Physics Golden", "what": "golden 28 м/с 10°, знак Магнуса, Stick/Slip, 100k фаззинга",
     "require": "0 NaN/туннелей, все допуски"},
    {"level": 4, "name": "Simulation & AI", "what": "100 авто-матчей Bot vs Bot, побитовый реплей, скорость MatchSim.step",
     "require": "p99 <= 0.3 мс/тик, хэши совпадают"},
]

SCREENS = {
    "main_menu": ["Быстрый матч (3v3 / 11v11, PvE / локальный PvP)", "Карьера / Менеджер",
                  "Режимы МУТАНГОЛ (Арена с бортами, Лунный час, Сумо-футбол)", "Тренировка и Полигон (с дебаг-векторами)",
                  "Кинотеатр повторов", "Запуск Студии Конфигураторов"],
    "lobby": ["команды", "схемы и роли", "раскладка (Standard / Alternative)",
              "пресет управления (Rookie / Standard / Pro; lock_control_preset)", "стадион", "покрытие", "погода", "темп матча"],
    "hud": ["кольцо выносливости и шкала заряда (зона пережатия) у ног активного игрока",
            "маркер адресата паса (Target Lock)", "индикатор активной тактики D-pad",
            "табло счёта/чистого времени и активного события v2"],
}

LAYERS = [
    {"n": 5, "name": "Tuning & Modding Studio (M10)", "in_core": False},
    {"n": 4, "name": "Presentation & Platform Adapters", "in_core": False},
    {"n": 3, "name": "Application, Meta-Game & Netcode", "in_core": False},
    {"n": 2, "name": "Stat & Modifier Engine (M04)", "in_core": True},
    {"n": 1, "name": "Deterministic Core (M01-M03, M05-M09)", "in_core": True},
]


def build_app_plan():
    return {
        "version": "0.1",
        "source": "mutangol_app_plan.md",
        "core_plan": "mutangol_mvp_controls_plan.md",
        "language": "TypeScript strict",
        "route": ["roblox", "steam_pc", "mobile"],
        "runtime": RUNTIME,
        "builds": BUILDS,
        "stacks": STACKS,
        "layers": LAYERS,
        "modules_app": MODULES_APP,
        "stages": STAGES,
        "ci": CI,
        "screens": SCREENS,
        "roblox_rules": [
            "Никаких BigInt и u64; RNG PCG32 (u32 через Math.imul, Luau bit32)",
            "Без Set/Map со сложными ключами и RegExp в core/; массивы + Record<string,T>",
            "Физика движка Roblox для мяча не используется: Part Anchored=true, CanCollide=false, CFrame из Interpolator",
            "MatchSim.step на сервере; клиенты шлют только InputFrame (битмаска + стик); StateHistory 120 тиков",
        ],
        "first_step": "TS-проект (package.json, tsconfig strict, Vitest, roblox-ts/Rojo) + M01 + M02 + M03 + golden 28 м/с 10°",
    }


def build_core_spec(cfg):
    ph = cfg["physics"]["ball"]
    return {
        "version": "0.1",
        "source": "mutangol_mvp_controls_plan.md §3.8, §8.5г; config/*.json",
        "language": "TypeScript strict",
        "rng": {"algorithm": "pcg32_u32", "alt": ["mulberry32", "xoroshiro128"], "golden": "tests/golden/rng_pcg32.json"},
        "forbidden_in_core": ["BigInt", "Set/Map со сложными ключами", "RegExp", "Date.now()", "Math.random()", "целые > 2^53"],
        "units": {"time": "tick u32, 60 Hz", "length": "m", "mass": "kg", "axes": "X — длина, Y — вверх, Z — ширина"},
        "integration": {"order": "symplectic_euler_kick_first", "substeps": 2},
        "ball": {"R": ph.get("R"), "mass": ph.get("m"), "I": "(2/3)mR^2"},
        "golden": {
            "kick_28_10deg": {"R": 27.334, "H": 1.205, "T": 0.991, "tick": 59, "tol": {"R": 0.05, "H": 0.01, "T_ticks": 1}},
            "cor_5_0.55": {"v1": 2.75, "H2": 0.385, "T2": 0.561},
            "magnus_sign": "v=(+1,0,0), omega=(0,+1,0) -> a по -Z",
            "slide_to_roll": "v -> 5/7*v0",
        },
        "cfg_hash": "sha256(prev + canonical_json), manifest.json",
        "modules_core": ["M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08", "M09"],
        "platform_limits": {"no_bigint": True, "no_engine_physics": True, "server_authoritative": True},
    }


def main():
    cfg = {n[:-5]: json.load(io.open(os.path.join(HERE, "config", n), encoding="utf-8"))
           for n in ("physics.json", "gameplay.json", "match.json", "feature_flags.json")}
    app = build_app_plan()
    core = build_core_spec(cfg)
    for name, obj in (("mutangol_app_plan.json", app), ("mutangol_core_spec.json", core)):
        with open(os.path.join(OUT, name), "w", encoding="utf-8", newline="\n") as f:
            json.dump(obj, f, ensure_ascii=False, indent=2)
            f.write("\n")
    print("app_plan modules", len(app["modules_app"]), "stages", len(app["stages"]), "ci", len(app["ci"]))
    print("core_spec golden", core["golden"]["kick_28_10deg"]["R"], "R", core["ball"]["R"])


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
