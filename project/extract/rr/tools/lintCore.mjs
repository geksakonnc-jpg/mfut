// tools/lintCore.mjs — CI-линтер ядра МУТАНГОЛ (Node, Windows-safe, TypeScript AST).
//
// Режимы:
//   node tools/lintCore.mjs            — legacy regex-режим: core/** + stats/**,
//                                         exit 1 при любой находке (используется npm run lint:core).
//   node tools/lintCore.mjs --ast      — AST + regex сводный режим: core/**, stats/**, presentation/**, shared/**,
//                                         findings-only (печатает находки, exit 0 — до чистки/allowlist).
//                                         В CI Gate включается после чистки; npm-скрипт `lint:core:ast`
//                                         добавляет Техлид (package.json заморожен в H6).
//
// AST-детекторы (TypeScript compiler API, ts.createSourceFile):
//   Math.*, .sort(, Object.keys/entries/values, null (NullKeyword), >>> (unsigned shift token),
//   RegExp-литералы, for..in, get/set accessors, runtime typeof (TypeQueryNode исключён;
//   статус typeof в rbxtsc не подтверждён — TBD, см. CROSS_PLATFORM_RULES §1), .length.
// Regex-детекторы (по коду с вырезанными комментариями/строками — без ложных срабатываний):
//   BigInt, Set, Map, RegExp, Date.now(), Math.random(), performance.now(), "loose",
//   engine imports (через AST), DOM-глобалы.
//
// Allowlist (легальные исключения, задокументированы в docs/CROSS_PLATFORM_RULES.md):
//   field.length / goal.length; >>> в core/math/rng.ts и core/sim/MatchSim.ts;
//   null в shared/contracts.ts (типы контрактов) и type-level null в shared/luau.ts (LUA_NIL/isNil);
//   .sort() в shared/luau.ts (реализация sortBy).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
const AST_MODE = process.argv.includes("--ast");
const LEGACY_DIRS = ["core", "stats"];
const AST_DIRS = ["core", "stats", "presentation", "shared"];
const SCAN_DIRS = AST_MODE ? AST_DIRS : LEGACY_DIRS;
const EXT = new Set([".ts", ".tsx", ".mts", ".cts", ".js", ".mjs"]);

// Regex-детекторы по идентификаторам (запускаются по masked-коду: без комментариев и строк).
const FORBIDDEN_PATTERNS = [
  { name: "BigInt", re: /\bBigInt\b|\b\d+n\b/g, msg: "BigInt запрещён в core/ (RNG — только u32)" },
  { name: "Set", re: /\bnew\s+Set\b|\bSet\s*</g, msg: "Set запрещён в core/ (детерминизм/сериализация)" },
  { name: "Map", re: /\bnew\s+Map\b|\bMap\s*</g, msg: "Map запрещён в core/ (детерминизм/сериализация)" },
  { name: "RegExp", re: /\bRegExp\b|\bnew\s+RegExp\b/g, msg: "RegExp запрещён в core/" },
  { name: "Date.now", re: /\bDate\.now\s*\(/g, msg: "Date.now() запрещён в core/ (время — только tick)" },
  { name: "Math.random", re: /\bMath\.random\s*\(/g, msg: "Math.random() запрещён в core/ (RNG — PCG32/Mulberry32)" },
  { name: "performance.now", re: /\bperformance\.now\s*\(/g, msg: "performance.now() запрещён в core/" },
];
const LOOSE_MSG = 'литерал "loose" запрещён — канон BallSnap.state = "free"';
const ENGINE_MODULE_RE = /^(three|babylonjs|@babylonjs\/[^"']+|react|react-dom|roact|@rbxts\/[^"']+|vite)$/;
const ENGINE_GLOBAL_RE = /\b(document|window|navigator|HTMLElement|HTMLCanvasElement|requestAnimationFrame|cancelAnimationFrame|localStorage|sessionStorage|fetch|WebSocket)\b/g;

const ALLOW_UNSIGNED_SHIFT_FILES = new Set(["core/math/rng.ts", "core/sim/MatchSim.ts"]);
const ALLOW_SORT_FILES = new Set(["shared/luau.ts"]);

function walk(dir, out) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    const full = join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      if (name === "node_modules" || name === ".git" || name === "dist") continue;
      walk(full, out);
    } else if (EXT.has(name.slice(name.lastIndexOf(".")))) {
      out.push(full);
    }
  }
}

// Вырезает комментарии и строковые/шаблонные литералы, сохраняя длину и переводы строк.
// Возвращает masked-код (для regex без ложных срабатываний) и найденные строковые литералы "loose".
function maskSource(src) {
  const chars = src.split("");
  const n = chars.length;
  const loose = [];
  const blank = (from, to) => {
    for (let k = from; k < to; k++) {
      if (chars[k] !== "\n" && chars[k] !== "\r") chars[k] = " ";
    }
  };
  let i = 0;
  let line = 1;
  while (i < n) {
    const c = src[i];
    const next = i + 1 < n ? src[i + 1] : "";
    if (c === "\n") {
      line++;
      i++;
      continue;
    }
    if (c === "/" && next === "/") {
      let j = i + 2;
      while (j < n && src[j] !== "\n" && src[j] !== "\r") j++;
      blank(i, j);
      i = j;
      continue;
    }
    if (c === "/" && next === "*") {
      let j = i + 2;
      while (j < n && !(src[j] === "*" && src[j + 1] === "/")) {
        if (src[j] === "\n") line++;
        j++;
      }
      if (j < n) j += 2;
      blank(i, j);
      i = j;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      const quote = c;
      let j = i + 1;
      while (j < n) {
        const ch = src[j];
        if (ch === "\\") {
          j += 2;
          continue;
        }
        if (ch === quote) break;
        if (ch === "\n") {
          if (quote !== "`") break;
          line++;
        }
        j++;
      }
      if (quote !== "`" && src.slice(i + 1, j) === "loose") {
        loose.push({ line });
      }
      if (j < n && src[j] === quote) j++;
      blank(i, j);
      i = j;
      continue;
    }
    i++;
  }
  return { code: chars.join(""), loose };
}

function stripComments(src) {
  // Убираем блочные и строчные комментарии (для legacy-совместимости вывода).
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:])\/\/.*$/gm, (m, p1) => p1 + " ".repeat(m.length - p1.length));
}

function stripStrings(src) {
  // Строки заменяем на пробелы (кроме кавычек) — для поиска RegExp-литералов.
  return src.replace(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g, (m) => m[0] + " ".repeat(Math.max(0, m.length - 2)) + m[0]);
}

function scriptKindFor(file) {
  if (file.endsWith(".tsx")) return ts.ScriptKind.TSX;
  if (file.endsWith(".js") || file.endsWith(".mjs")) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function lineOf(sf, pos) {
  return sf.getLineAndCharacterOfPosition(pos).line + 1;
}

function lineOfMasked(text, index) {
  return text.slice(0, index).split(/\r?\n/).length;
}

function visitTree(node, visitor) {
  visitor(node);
  ts.forEachChild(node, (child) => visitTree(child, visitor));
}

// AST-детекторы. onFinding(rel, line, kind, msg); onAllowed(kind, rel, detail) для легальных исключений.
function collectAstFindings(rel, sf, onFinding, onAllowed) {
  const report = (node, kind, msg) => {
    const line = lineOf(sf, node.getStart(sf));
    onFinding(rel, line, kind, msg);
  };
  visitTree(sf, (node) => {
    const kind = node.kind;

    if (kind === ts.SyntaxKind.NullKeyword) {
      const parent = node.parent;
      const isContracts = rel === "shared/contracts.ts";
      const isLuauTypeNull =
        rel === "shared/luau.ts" && parent !== undefined && parent.kind === ts.SyntaxKind.LiteralType;
      if (isContracts || isLuauTypeNull) {
        onAllowed("null", rel, isContracts ? "type-level contract null (CROSS_PLATFORM_RULES §1/§7)" : "type-level null LUA_NIL/isNil");
        return;
      }
      report(node, "null", "литерал null запрещён в rbxtsc — используй undefined/LUA_NIL");
      return;
    }

    if (kind === ts.SyntaxKind.GreaterThanGreaterThanGreaterThanToken) {
      if (ALLOW_UNSIGNED_SHIFT_FILES.has(rel)) {
        onAllowed("unsigned-shift", rel, ">>> PCG32/FNV ToUint32 (CROSS_PLATFORM_RULES §1)");
        return;
      }
      report(node, "unsigned-shift", ">>> запрещён — bit32.rshift или хелпер");
      return;
    }

    if (kind === ts.SyntaxKind.RegularExpressionLiteral) {
      report(node, "RegExp-literal", "RegExp-литерал запрещён — strReplaceLiteral/строковые хелперы");
      return;
    }

    if (kind === ts.SyntaxKind.ForInStatement) {
      report(node, "for-in", "for..in не поддерживается rbxtsc — objectKeys/pairs");
      return;
    }

    if (kind === ts.SyntaxKind.GetAccessor || kind === ts.SyntaxKind.SetAccessor) {
      report(node, "get/set", "get/set аксессоры не поддерживаются rbxtsc — поля с синхронизацией");
      return;
    }

    if (kind === ts.SyntaxKind.TypeOfExpression) {
      report(node, "typeof", "runtime typeof: статус rbxtsc TBD (CROSS_PLATFORM_RULES §1) — рекомендуется type(v)/typeIs");
      return;
    }

    if (ts.isPropertyAccessExpression(node)) {
      const expr = node.expression;
      const name = node.name.text;
      if (expr.kind === ts.SyntaxKind.Identifier && expr.text === "Math") {
        report(node, "Math", `Math.${name} запрещён — используй math.*`);
        return;
      }
      if (name === "length") {
        const objText = expr.getText(sf);
        if (objText === "field" || objText === "goal") {
          onAllowed(".length", rel, `${objText}.length (геометрия конфига)`);
          return;
        }
        report(node, ".length", ".length запрещён — используй .size()");
        return;
      }
      if (expr.kind === ts.SyntaxKind.Identifier && expr.text === "Object" && (name === "keys" || name === "entries" || name === "values")) {
        report(node, "Object-static", `Object.${name} запрещён — objectKeys/pairs`);
        return;
      }
    }

    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "sort") {
      if (ALLOW_SORT_FILES.has(rel)) {
        onAllowed(".sort", rel, "реализация sortBy (CROSS_PLATFORM_RULES §1)");
        return;
      }
      report(node, ".sort", ".sort() запрещён — используй sortBy (tie-breaker обязателен)");
      return;
    }

    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const spec = node.moduleSpecifier;
      if (spec && ts.isStringLiteral(spec) && ENGINE_MODULE_RE.test(spec.text)) {
        report(node, "engine-import", `импорт движка/UI запрещён: ${spec.text}`);
      }
    }
  });
}

// Legacy regex-проверки (BigInt/Set/Map/RegExp/Date.now/Math.random/performance.now/loose/dom-global).
function collectLegacyFindings(rel, raw, onFinding) {
  const mask = maskSource(raw);
  const masked = mask.code;

  for (const pat of FORBIDDEN_PATTERNS) {
    pat.re.lastIndex = 0;
    let m;
    while ((m = pat.re.exec(masked)) !== null) {
      const line = lineOfMasked(masked, m.index);
      onFinding(rel, line, pat.name, pat.msg);
      if (m[0].length === 0) pat.re.lastIndex++;
    }
  }

  // "loose" — только строковые литералы (maskSource уже отсекает комментарии).
  for (const loose of mask.loose) {
    onFinding(rel, loose.line, "loose-literal", LOOSE_MSG);
  }

  // RegExp-литералы (regex-режим; в AST-режиме дополнительно есть RegularExpressionLiteral).
  const noStrings = stripStrings(stripComments(raw));
  const reLit = /(^|[=(,:;!&|?+\-*%~^]\s*|\breturn\s+|\btypeof\s+)\/(?![/*])(?:\\.|[^/\\\n])+\/[gimsuy]*/g;
  let rm;
  while ((rm = reLit.exec(noStrings)) !== null) {
    const line = lineOfMasked(noStrings, rm.index);
    onFinding(rel, line, "RegExp-literal", rm[0].trim().slice(0, 60));
  }

  // DOM-глобалы — по masked-коду (без комментариев/строк), свойства obj.document разрешены.
  ENGINE_GLOBAL_RE.lastIndex = 0;
  let gm;
  while ((gm = ENGINE_GLOBAL_RE.exec(masked)) !== null) {
    const before = masked.slice(Math.max(0, gm.index - 1), gm.index);
    if (before === ".") continue;
    const line = lineOfMasked(masked, gm.index);
    onFinding(rel, line, "dom-global", gm[1]);
  }
}

const files = [];
for (const d of SCAN_DIRS) walk(join(ROOT, d), files);
files.sort();

if (files.length === 0) {
  console.error("lintCore: нет файлов для проверки (core/, stats/ пусты) — это ошибка конфигурации.");
  process.exit(1);
}

if (!AST_MODE) {
  // Legacy-режим: core/** + stats/**, exit 1 при любой находке.
  let errors = 0;
  for (const file of files) {
    const rel = relative(ROOT, file).split(sep).join("/");
    const raw = readFileSync(file, "utf8");
    collectLegacyFindings(rel, raw, (fRel, line, kind, msg) => {
      console.error(`${fRel}:${line}  [${kind}] ${msg}`);
      errors++;
    });
  }
  if (errors > 0) {
    console.error(`lintCore: FAIL — ${errors} нарушений в ${files.length} файлах.`);
    process.exit(1);
  }
  console.log(`lintCore: OK — ${files.length} файлов, 0 нарушений.`);
  process.exit(0);
}

// AST-режим: findings-only, exit 0 (не блокирует CI до чистки/allowlist).
const findings = [];
const allowed = [];
const onFinding = (rel, line, kind, msg) => findings.push({ rel, line, kind, msg });
const onAllowed = (kind, rel, detail) => allowed.push({ rel, kind, detail });

for (const file of files) {
  const rel = relative(ROOT, file).split(sep).join("/");
  const raw = readFileSync(file, "utf8");
  const sf = ts.createSourceFile(rel, raw, ts.ScriptTarget.Latest, true, scriptKindFor(file));
  collectAstFindings(rel, sf, onFinding, onAllowed);
  collectLegacyFindings(rel, raw, onFinding);
}

for (const f of findings) {
  console.log(`${f.rel}:${f.line}  [${f.kind}] ${f.msg}`);
}

const byKind = {};
for (const f of findings) byKind[f.kind] = (byKind[f.kind] ?? 0) + 1;
const allowedByKind = {};
for (const a of allowed) allowedByKind[a.kind] = (allowedByKind[a.kind] ?? 0) + 1;
const fmt = (obj) =>
  Object.keys(obj)
    .sort()
    .map((k) => `${k}=${obj[k]}`)
    .join(", ") || "none";

console.log(
  `lintCore --ast: findings-only (exit 0) — ${findings.length} находок в ${files.length} файлах; ` +
    `allowlisted: ${allowed.length}.`
);
console.log(`  findings by kind: ${fmt(byKind)}`);
console.log(`  allowlisted by kind: ${fmt(allowedByKind)}`);
process.exit(0);
