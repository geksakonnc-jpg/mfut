// types/luau-globals.d.ts — декларации Luau-глобалей для Node/tsc (вне include rbxtsc).
// В rbxtsc используются настоящие типы @rbxts/types; здесь — только для typecheck/vitest.

declare const math: {
  readonly pi: number;
  readonly PI: number;
  readonly E: number;
  readonly huge: number;
  abs(n: number): number;
  acos(n: number): number;
  asin(n: number): number;
  atan(n: number): number;
  atan2(y: number, x: number): number;
  ceil(n: number): number;
  clamp(x: number, min: number, max: number): number;
  cos(n: number): number;
  deg(n: number): number;
  exp(n: number): number;
  floor(n: number): number;
  isfinite(x: number): boolean;
  isinf(x: number): boolean;
  isnan(x: number): boolean;
  lerp(a: number, b: number, t: number): number;
  log(n: number, base?: number): number;
  max(...n: Array<number>): number;
  min(...n: Array<number>): number;
  pow(x: number, y: number): number;
  rad(n: number): number;
  round(n: number): number;
  sign(n: number): number;
  sin(n: number): number;
  sqrt(n: number): number;
  tan(n: number): number;
  hypot(x: number, y: number): number;
};

declare const bit32: {
  band(...n: Array<number>): number;
  bor(...n: Array<number>): number;
  bxor(...n: Array<number>): number;
  lshift(x: number, disp: number): number;
  rshift(x: number, disp: number): number;
  arshift(x: number, disp: number): number;
};

declare const string: {
  sub(str: string, i: number, j?: number): string;
  upper(str: string): string;
  lower(str: string): string;
  find(
    str: string,
    pattern: string,
    init?: number,
    plain?: boolean,
  ): Array<number | string> | Array<undefined>;
  split(str: string, sep: string): Array<string>;
  format(str: string, ...args: Array<number | string>): string;
  byte(str: string, i?: number, j?: number): Array<number>;
  char(...codes: Array<number>): string;
};

declare const table: {
  find<T>(list: ReadonlyArray<T>, value: T, init?: number): number | undefined;
};

declare function tostring(value: unknown): string;
declare function tonumber(value: unknown, base?: number): number | undefined;
declare function error(message?: unknown, level?: number): never;
declare function assert(condition: unknown, message?: string): asserts condition;
declare function typeIs(value: unknown, typeName: "number"): value is number;
declare function typeIs(value: unknown, typeName: "string"): value is string;
declare function typeIs(value: unknown, typeName: "boolean"): value is boolean;
declare function typeIs(value: unknown, typeName: "table"): value is Record<string, unknown>;
declare function typeIs(value: unknown, typeName: "function"): value is (...args: Array<unknown>) => unknown;
declare function typeIs(value: unknown, typeName: string): boolean;
declare function type(value: unknown): string;
declare function pairs<T extends object>(object: T): Array<[keyof T, T[keyof T]]>;

interface Array<T> {
  size(): number;
  sort(cmp: (a: T, b: T) => boolean): Array<T>;
}

interface ReadonlyArray<T> {
  size(): number;
}

interface String {
  size(): number;
  sub(i: number, j?: number): string;
  upper(): string;
  lower(): string;
}
