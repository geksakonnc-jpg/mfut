// shared/luau.ts — кросс-совместимый слой Luau (rbxts) / Node (Vitest).
// В Luau/rbxts нет JS-глобалей (Array.isArray, Object.keys, Math.*, String.prototype.slice и т.п.),
// поэтому core/stats/presentation используют эти обёртки и нативные Luau-глобалы (math, string, bit32).

/** Ключи собственного перечисления (замена Object.keys) через pairs (for..in не поддерживается rbxts). */
export function objectKeys<T extends object>(obj: T): Array<keyof T> {
  const out: Array<keyof T> = [];
  for (const [k] of pairs(obj)) {
    out.push(k as keyof T);
  }
  return out;
}

/**
 * Замена Array.isArray.
 * В Node массивы опознаются по числовому length; в Luau массив — таблица с числовыми ключами.
 * Пустая таблица в Luau неотличима от пустого объекта и здесь даёт false (во всех текущих
 * вызовах это безопасно: пустой массив обрабатывается так же, как отсутствие элементов).
 */
export function isArray(v: unknown): v is Array<unknown> {
  if (type(v) !== "table") return false;
  const rec = v as Record<string, unknown>;
  // Node.js Array: числовое свойство length.
  if (type(rec["length"]) === "number") return true;
  // Luau: у массивов числовые ключи (1..n), у объектов — строковые.
  for (const [rawKey] of pairs(rec)) {
    const key: unknown = rawKey;
    if (type(key) === "number") return true;
  }
  return false;
}

/** Таблица-объект (не массив): замена `typeof v === "object" && v !== null`. */
export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeIs(v, "table") && !isArray(v);
}

/** Тип-совместимый nil для полей `contracts.ts` с `T | null` (в рантайме undefined → nil в Luau). */
export const LUA_NIL = undefined as unknown as null;

/** Проверка nil для полей контрактов (в Node-фикстурах null, в рантайме LUA_NIL/undefined); rbxts не поддерживает `==`. */
export function isNil(v: unknown): v is null | undefined {
  return type(v) === "nil";
}

/** Копия/срез массива без JS Array.prototype.slice (не входит в compiler-types). */
export function arraySlice<T>(src: ReadonlyArray<T>, start: number = 0, endIdx?: number): Array<T> {
  const len = src.size();
  let a = start < 0 ? len + start : start;
  if (a < 0) a = 0;
  if (a > len) a = len;
  let b = endIdx === undefined ? len : endIdx < 0 ? len + endIdx : endIdx;
  if (b < 0) b = 0;
  if (b > len) b = len;
  const out: Array<T> = [];
  for (let i = a; i < b; i++) out[out.size()] = src[i] as T;
  return out;
}

/** JS String.prototype.slice (0-based, отрицательные индексы) поверх string.sub. */
export function strSlice(s: string, start0: number, end0?: number): string {
  const len = s.size();
  let start = start0 < 0 ? len + start0 : start0;
  if (start < 0) start = 0;
  if (start > len) start = len;
  let endIdx = end0 === undefined ? len : end0 < 0 ? len + end0 : end0;
  if (endIdx < 0) endIdx = 0;
  if (endIdx > len) endIdx = len;
  if (endIdx <= start) return "";
  return string.sub(s, start + 1, endIdx);
}

/** JS String.prototype.charCodeAt (0-based); вне диапазона возвращает 0. */
export function strCharCodeAt(s: string, index0: number): number {
  if (index0 < 0 || index0 >= s.size()) return 0;
  const [b] = string.byte(s, index0 + 1);
  return b;
}

/** JS String.prototype.indexOf (0-based, -1 если не найдено); без string.find — sub-цикл. */
export function strIndexOf(s: string, search: string, fromIndex0: number = 0): number {
  const len = s.size();
  const slen = search.size();
  let from = fromIndex0;
  if (from < 0) from = 0;
  if (from > len) from = len;
  if (slen === 0) return from;
  const last = len - slen;
  for (let i = from; i <= last; i++) {
    if (string.sub(s, i + 1, i + slen) === search) return i;
  }
  return -1;
}

/** JS String.prototype.startsWith; только string.sub, без string.find. */
export function strStartsWith(s: string, prefix: string): boolean {
  return prefix.size() <= s.size() && string.sub(s, 1, prefix.size()) === prefix;
}

/** JS String.prototype.endsWith поверх string.sub. */
export function strEndsWith(s: string, suffix: string): boolean {
  const len = s.size();
  const slen = suffix.size();
  if (slen > len) return false;
  if (slen === 0) return true;
  return string.sub(s, len - slen + 1, len) === suffix;
}

/** JS String.prototype.replace(search, replacement) для литеральной первой подстроки, без RegExp. */
export function strReplaceLiteral(s: string, search: string, replacement: string): string {
  const slen = search.size();
  if (slen === 0) return replacement + s;
  const idx = strIndexOf(s, search, 0);
  if (idx < 0) return s;
  return string.sub(s, 1, idx) + replacement + string.sub(s, idx + slen + 1);
}

// Одноразовая проба рантайма: в Luau Array.sort принимает boolean-компаратор, в Node (JS) — числовой.
// [2,1].sort((a,b) => a < b) в Node возвращает [2,1] (true=1 > 0), в Luau — [1,2].
const luauSortUsesBoolean: boolean = (() => {
  const probe: Array<number> = [2, 1];
  probe.sort((a, b) => a < b);
  return probe[0] === 1;
})();

/** Кросс-платформенная сортировка по числовому компаратору (см. luauSortUsesBoolean). */
export function sortBy<T>(arr: Array<T>, cmp: (a: T, b: T) => number): void {
  const target = arr as unknown as Array<{}>;
  if (luauSortUsesBoolean) {
    target.sort((a, b) => cmp(a as T, b as T) < 0);
  } else {
    target.sort(cmp as unknown as (a: {}, b: {}) => boolean);
  }
}

/** Точный эквивалент Math.imul (ToInt32) на bit32 + арифметике; без >>> и без потери точности. */
export function imul32(a: number, b: number): number {
  const aLow = bit32.band(a, 0xffff);
  const aHigh = bit32.band(bit32.rshift(a, 16), 0xffff);
  const bLow = bit32.band(b, 0xffff);
  const bHigh = bit32.band(bit32.rshift(b, 16), 0xffff);
  const low = aLow * bLow;
  const cross = aHigh * bLow + aLow * bHigh;
  const mid = bit32.lshift(bit32.band(cross, 0xffff), 16);
  const u = bit32.band(low + mid, 0xffffffff);
  return u >= 0x80000000 ? u - 0x100000000 : u;
}

/** Евклидова норма двух компонент через math.sqrt (без Math.hypot). */
export function hypot(x: number, y: number): number {
  return math.sqrt(x * x + y * y);
}

/** Шестнадцатеричная строка беззнакового 32-битного значения (Luau string.format("%x", n)). */
export function intToHex(n: number): string {
  return string.format("%x", n);
}
