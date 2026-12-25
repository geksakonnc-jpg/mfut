# Тикет: `tools/lintCore.mjs` — AST-детект (не реализовывать в R0)

## Цель
Перевести `tools/lintCore.mjs` с regex на AST-детект (TypeScript AST / `ts.createSourceFile`) запрещённых конструкций ядра.

## Детект (AST-узлы)
- `Math.*` (PropertyAccess на `Math`, включая `Math.PI`)
- `.sort(` (CallExpression на `.sort`)
- `Object.keys` / `Object.entries` / `Object.values`
- литерал `null` (`NullKeyword`)
- `>>>` (`GreaterThanGreaterThanGreaterThanToken`)
- RegExp-литералы (`RegularExpressionLiteral`)
- `for..in` (`ForInStatement`)
- `get`/`set` (`GetAccessor` / `SetAccessor`)
- `typeof` (`TypeOfExpression`) — после подтверждения статуса в rbxtsc

## Scope
`core/**`, `stats/**`, `presentation/**`, `shared/**`. `tests/**` — ВНЕ детекта (фикстуры контрактов легально содержат `null`), либо явный allowlist фикстур.

## Allowlist
`field.length`, `goal.length` (геометрия конфига) + прочие легальные исключения по факту кода.

## Интеграция
- Отдельный npm-скрипт (например `lint:core:ast`).
- Первый прогон — только сбор находок (не блокировать CI до чистки).
- Включение в CI Gate — после чистки/allowlist.
