# CROSS_PLATFORM_RULES — кросс-платформенный TS (Node/Vitest + Roblox/Luau)

Факты R0 (β), коммит `93055ee`. Сверено grep по фактическому коду (`core/**`, `stats/**`, `presentation/**`, `shared/**`, `tests/setupTests.ts`, `types/luau-globals.d.ts`).

## 1. Blacklist (запрещено в ядре)

- `Math.*` → `math.*`; `Math.PI` → `math.pi`; `Infinity` → `math.huge`; `Math.imul` → `imul32`; `Math.hypot` → `hypot`.
  - Факт: `Math.*` в `core/**`, `stats/**`, `presentation/**`, `shared/**` — 0 совпадений.
- `.length` → **факт R0: `.size()`** (Luau-метод; в Node добавлен на `Array.prototype`/`String.prototype` в `tests/setupTests.ts`, объявлен в `types/luau-globals.d.ts` и `@rbxts/compiler-types`). `.length` в `core/stats/presentation` — 1 совпадение: `core/config/ConfigLoader.ts:346` `field.length = format.field[0];` — **исключение** `field.length`/`goal.length` (геометрия конфига) не трогать. В `shared/luau.ts` `isArray` проверяет `rec["length"]` как признак Node-массива.
- `Array.isArray` → `isArray`; `Object.keys` → `objectKeys`; `Object.entries`/`.values` — запрещены.
- `Number()` → `tonumber`; `String()`/`.toString()` → `tostring`; `.toString(16)` → `intToHex`; `Number.isFinite` → **факт: `math.isfinite`** (`core/**`, `presentation/**`; 0 `Number.isFinite` в scope); `Number.isNaN` → **факт: `math.isnan`** (в scope 0 совпадений; `Number.isNaN` остался только в `meta/**` — вне scope ядра); `Error`/`RangeError` → `error()`; `String.fromCharCode` → `string.char`.
- Строки: `.slice` → `strSlice`, `.charCodeAt` → `strCharCodeAt`, `.startsWith` → `strStartsWith` (только `string.sub`, не `find`), `.endsWith` → `strEndsWith`, `.indexOf` → `strIndexOf`, `.replace` → `strReplaceLiteral`, `.split` → **факт: `string.split(s, sep)`** (`core/config/configAccess.ts:52`, `core/input/ActionResolver.ts:212`; в Node-полифиле `string.split` = `s.split(sep)`); `.toUpperCase()` → `.upper()`; `.toLowerCase()` → `.lower()`.
- `.sort()` напрямую запрещён → `sortBy` (boolean-компаратор ломает Node; `sortBy` — обёртка, определяет рантайм пробой `luauSortUsesBoolean`; tie-breaker обязателен при равных ключах).
- `>>>` (беззнаковый сдвиг) запрещён — `bit32.rshift` или хелпер. **Факт-расхождение R0 (живой оператор, не комментарий):** `>>>` присутствует в `core/math/rng.ts` (PCG32, `>>> 0` = ToUint32) и `core/sim/MatchSim.ts:512-515` (FNV-хэш). Пункт — **превентивный** (rbxtsc проходит, семантика не покрыта golden в Luau).
- RegExp-литералы `/.../` запрещены — `strReplaceLiteral` / строковые хелперы.
- `null` запрещён в `rbxtsc` — `undefined`; контрактные `T | null` — `LUA_NIL` / `isNil` на границе. Факт: в `core/**`/`presentation/**`/`shared/**` литералов `null` в рантайм-коде нет (только комментарии и типы `contracts.ts`).
- **`globalThis.*` запрещён (нет в Luau); `pairs` — только bare-глобал + declare + Node-полифил.** Факт: `globalThis` в scope — 0; `pairs` используется в `shared/luau.ts` (`objectKeys`, `isArray`).
- `for..in` — не поддерживается (`error TS roblox-ts: for-in loop statements are not supported!`) → `objectKeys` через `pairs`.
- `get`/`set` — не поддерживаются (`error TS roblox-ts: Getters and Setters are not supported!`) → поля с синхронизацией.
- reserved-идентификаторы (`self`, `next`, `type`, `error`, `prev`, `table`) — локальные переименования (`nextS`, `cdTable`, `errorModel`, `commandType`, `evType`).
- `string.find` — возвращает таблицу/LuaTuple → boolean-проверка всегда истинна; позиции — только после сверки сигнатуры (деструктуризация) либо `sub`-циклом; предпочтительно — без `find`.
- `typeof` — в финальных прогонах rbxtsc ошибка не встречалась; код переведён на `type(v)`/`typeIs` (рекомендуется; после подтверждения — в blacklist). Факт: runtime `typeof` в scope — 0 (`ReturnType<typeof surfaceOf>` в `core/physics/stepBall.ts:163` — только TS type query).

## 2. Хелперы (`shared/luau.ts`)

Фактический состав (157 строк): `objectKeys` (через `pairs`), `isArray`, `isPlainObject`, `LUA_NIL`, `isNil` (`type(v) === "nil"`), `arraySlice`, `strSlice`, `strCharCodeAt`, `strIndexOf` (sub-цикл, без `find`), `strStartsWith`, `strEndsWith`, `strReplaceLiteral`, `sortBy` (рантайм-проба boolean/number), `imul32` (точный 32-битный на `bit32`, PCG32), `hypot` (`math.sqrt(x*x+y*y)`), `intToHex` (`string.format("%x", n)`).
Расхождений с заявленным списком нет; `isPlainObject` — дополнительно присутствует.

## 3. Парность (Node-полифилы + TypeScript-декларации + семантика)

- Каждый член Luau-API — в `tests/setupTests.ts` **и** `types/luau-globals.d.ts`: `math` (pi/PI/E/huge/abs/acos/asin/atan/atan2/ceil/clamp/cos/deg/exp/floor/isfinite/isinf/isnan/lerp/log/max/min/pow/rad/round/sign/sin/sqrt/tan/hypot), `bit32` (band/bor/bxor/lshift/rshift/arshift), `string` (sub/upper/lower/find/split/format/byte/char), `table.find`, `tostring`, `tonumber`, `error`, `assert`, `type`, `typeIs`, `pairs`; прототипы `Array.size`, `String.size/sub/upper/lower`.
- Семантика полифила = Luau: `math.round` — half away from zero; `hypot` — `sqrt`; `format %x` — uint32 (`>>> 0`); `math.pi`; `type(null) === "nil"` (обязательно для фикстур контрактов с `null`).
- `pairs` — test-setup (инфраструктура, не assertion).
- `typeIs` — в `@rbxts/compiler-types/types/callMacros.d.ts:24` (ground truth для Luau; `lua.d.ts` его не содержит).

## 4. Правила rbxtsc

- `tsconfig.roblox.json` — канон (`noLib: true`, `typeRoots: ["node_modules/@rbxts"]`, `types: ["types"]`; факт: `lib: ["ES2020"]` в файле присутствует, но при `noLib: true` не подключается).
- `rootDir: "."` + `outDir: "out"` → «Cannot copy directory to itself» — проверки через temp `outDir` вне корня.
- `genRobloxConfig.mjs` не эмитит `null` (только `undefined`).
- `declare const Math` — нельзя (эмиттер даёт невалидный `Math:floor()`).

## 5. Гейты CI

`lint:core` 0 / `typecheck` 0 / `vitest` — все тесты зелёные (счёт не уменьшать; 144 сейчас) / `rbxtsc` 0 / `git status` чист.

## 6. `lintCore.mjs` (отдельный тикет)

Сейчас (`tools/lintCore.mjs`) — regex по `core/` и `stats/`. Цель: AST-детект (не regex): `Math.`, `.sort(`, `Object.keys`, `null`, `Math.PI`, `>>>`, RegExp, `for..in`, `get`/`set`, `typeof` (после подтверждения). Allowlist для `field.length`/`goal.length`. **Детект — scope ядра (как у `lint:core`: `core/`, `stats/`, `presentation/`, `shared/`); `tests/**` — ВНЕ детекта (фикстуры контрактов легально содержат `null`), либо явный allowlist фикстур.**

## 7. `null` → `undefined` (поправка Техлида)

- `tests/**` — только literal-замены `null↔undefined` в assertions **и** аргументах вызовов; `tests/setupTests.ts` — инфраструктура (`pairs`, `type`, `typeIs` и т.п.).
- Фикстуры контрактных полей — `null`, если поле `contracts`-типизировано и не попадает в `| undefined`-параметр.
