#!/usr/bin/env python3
# tools/cfgHash.py — регенерация config/manifest.json: files[] + cfg_hash (контракт M02).
# Канон (manifest.algorithm): json.dumps(sort_keys=True, ensure_ascii=False, separators=(',',':')).encode('utf-8')
# Цепочка: files[n_0] = sha256("0"*64 + canon(n_0)); files[n_i] = sha256(files[n_{i-1}] + canon(n_i)).
# cfg_hash = sha256(files[last] + canon(manifest-без-cfg_hash)) — финальный шаг.
# Примечание: оригинал значения «manual-p0» невоспроизводим (финальный шаг не задокументирован точно);
# инструмент делает процесс детерминированным и воспроизводимым. Запуск из корня репо:
#   python3 tools/cfgHash.py           — показать (старое → новое)
#   python3 tools/cfgHash.py --write    — записать manifest.json
import hashlib, json, sys, os

MAN = os.path.join("config", "manifest.json")

def canon(obj) -> bytes:
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")

def main() -> int:
    with open(MAN, encoding="utf-8") as f:
        man = json.load(f)
    order = man["order"]
    files = {}
    prev = "0" * 64
    for name in order:
        with open(os.path.join("config", name), encoding="utf-8") as f:
            content = json.load(f)
        prev = hashlib.sha256(prev.encode("utf-8") + canon(content)).hexdigest()
        files[name] = prev
    man_minus = {k: v for k, v in man.items() if k != "cfg_hash"}
    cfg_hash = hashlib.sha256(prev.encode("utf-8") + canon(man_minus)).hexdigest()
    changed = [n for n in order if man["files"].get(n) != files[n]]
    print("files changed:", changed or "none")
    print("cfg_hash:", man["cfg_hash"], "→", cfg_hash, "(same)" if man["cfg_hash"] == cfg_hash else "(NEW)")
    if "--write" in sys.argv:
        man["files"] = files
        man["cfg_hash"] = cfg_hash
        text = json.dumps(man, indent=2, ensure_ascii=False).replace("\n", "\r\n")
        with open(MAN, "w", newline="", encoding="utf-8") as f:
            f.write(text)
        print("manifest.json written")
    return 0

if __name__ == "__main__":
    sys.exit(main())
