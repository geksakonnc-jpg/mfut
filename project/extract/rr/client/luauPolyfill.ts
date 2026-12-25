// client/luauPolyfill.ts — M10-шаг2: полифилл Luau-глобалей для браузерного entry Студии.
// Источник тела — tests/setupTests.ts (перенесено сюда, чтобы и vitest, и client/studioEntry.tsx
// делили ОДИН полифилл: math/string/bit32/table, globals, Array/String.prototype.size/sub/...).
// В Roblox/rbxtsc НЕ попадает: client/ вне include tsconfig.roblox.json.
export function installLuauPolyfills(): void {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const g: any = globalThis;

    function luaType(v: unknown): string {
      if (v === undefined || v === null) return "nil";
      const t = typeof v;
      if (t === "boolean" || t === "number" || t === "string" || t === "function") return t;
      return "table";
    }

    function luaSub(src: string, i: number, j?: number): string {
      const len = src.length;
      let a = i;
      let b = j === undefined ? len : j;
      if (a < 0) a = len + a + 1;
      if (b < 0) b = len + b + 1;
      if (a < 1) a = 1;
      if (b > len) b = len;
      if (a > b) return "";
      return src.slice(a - 1, b);
    }

    function luaFind(src: string, pattern: string, init?: number, plain?: boolean): Array<number | string> {
      const len = src.length;
      let start = init === undefined ? 0 : init;
      if (start < 0) start = len + start;
      if (start < 0) start = 0;
      if (start > len) return [];
      if (plain === false) {
        // В core/stats/presentation шаблоны Lua не используются; для полноты — литеральный поиск.
      }
      const idx = src.indexOf(pattern, start);
      if (idx < 0) return [];
      return [idx + 1, idx + pattern.length];
    }

    function luaByte(src: string, i?: number, j?: number): Array<number> {
      const len = src.length;
      let a = i === undefined ? 1 : i;
      let b = j === undefined ? a : j;
      if (a < 0) a = len + a + 1;
      if (b < 0) b = len + b + 1;
      if (a < 1) a = 1;
      if (b > len) b = len;
      const out: Array<number> = [];
      for (let k = a; k <= b; k++) out.push(src.charCodeAt(k - 1));
      return out;
    }

    function luaFormat(fmt: string, ...args: Array<number | string>): string {
      let ai = 0;
      return fmt.replace(/%(%|[-+0 #]*\d*(?:\.\d+)?[xdsf])/g, (_m, spec: string) => {
        if (spec === "%") return "%";
        const arg = args[ai++];
        const last = spec[spec.length - 1];
        if (last === "x") return (Number(arg) >>> 0).toString(16);
        if (last === "d") return String(Math.trunc(Number(arg)));
        if (last === "s") return String(arg);
        if (last === "f") {
          const m = /\.(\d+)f/.exec(spec);
          return Number(arg).toFixed(m ? Number(m[1]) : 6);
        }
        return String(arg);
      });
    }

    // --- math ---
    g.math = {
      pi: Math.PI,
      PI: Math.PI,
      E: Math.E,
      huge: Infinity,
      abs: Math.abs,
      acos: Math.acos,
      asin: Math.asin,
      atan: Math.atan,
      atan2: Math.atan2,
      ceil: Math.ceil,
      clamp: (x: number, min: number, max: number) => Math.min(max, Math.max(min, x)),
      cos: Math.cos,
      deg: (n: number) => (n * 180) / Math.PI,
      exp: Math.exp,
      floor: Math.floor,
      isfinite: Number.isFinite,
      isinf: (x: number) => !Number.isFinite(x) && !Number.isNaN(x),
      isnan: Number.isNaN,
      lerp: (a: number, b: number, t: number) => a + (b - a) * t,
      log: (n: number, base?: number) => (base === undefined ? Math.log(n) : Math.log(n) / Math.log(base)),
      max: Math.max,
      min: Math.min,
      pow: Math.pow,
      rad: (n: number) => (n * Math.PI) / 180,
      // Luau math.round: половина от нуля (не JS Math.round).
      round: (x: number) => (x >= 0 ? Math.floor(x + 0.5) : Math.ceil(x - 0.5)),
      sign: Math.sign,
      sin: Math.sin,
      sqrt: Math.sqrt,
      tan: Math.tan,
      hypot: (x: number, y: number) => Math.sqrt(x * x + y * y),
    };

    // --- bit32 ---
    const u32 = (x: number): number => x >>> 0;
    g.bit32 = {
      band: (...n: Array<number>) => {
        let r = u32(n[0] ?? 0);
        for (let i = 1; i < n.length; i++) r = (r & u32(n[i])) >>> 0;
        return r;
      },
      bor: (...n: Array<number>) => {
        let r = 0;
        for (let i = 0; i < n.length; i++) r = (r | u32(n[i])) >>> 0;
        return r;
      },
      bxor: (...n: Array<number>) => {
        let r = 0;
        for (let i = 0; i < n.length; i++) r = (r ^ u32(n[i])) >>> 0;
        return r;
      },
      lshift: (x: number, disp: number) => (u32(x) << (disp & 31)) >>> 0,
      rshift: (x: number, disp: number) => u32(x) >>> (disp & 31),
      arshift: (x: number, disp: number) => (u32(x) | 0) >> (disp & 31),
    };

    // --- string ---
    g.string = {
      sub: luaSub,
      upper: (s: string) => s.toUpperCase(),
      lower: (s: string) => s.toLowerCase(),
      find: luaFind,
      split: (s: string, sep: string) => s.split(sep),
      format: luaFormat,
      byte: luaByte,
      char: (...c: Array<number>) => String.fromCharCode(...c),
    };

    // --- table ---
    g.table = {
      find: <T>(list: ReadonlyArray<T>, value: T, init?: number): number | undefined => {
        let start = init === undefined ? 1 : init;
        if (start < 0) start = list.length + start + 1;
        if (start < 1) start = 1;
        const idx = list.indexOf(value, start - 1);
        return idx >= 0 ? idx + 1 : undefined;
      },
    };

    // --- глобалы ---
    g.tostring = String;
    g.tonumber = (v: unknown, base?: number): number | undefined => {
      if (base !== undefined) {
        const n = parseInt(String(v), base);
        return Number.isNaN(n) ? undefined : n;
      }
      const n = Number(v);
      return Number.isNaN(n) ? undefined : n;
    };
    g.error = (message?: unknown, _level?: number): never => {
      throw new Error(String(message ?? "error"));
    };
    g.assert = (condition: unknown, message?: string): void => {
      if (!condition) throw new Error(message ?? "assertion failed");
    };
    g.type = luaType;
    g.typeIs = (v: unknown, typeName: string): boolean => luaType(v) === typeName;
    g.pairs = (v: object): Array<[string, unknown]> => Object.entries(v);

    // --- Luau-расширения прототипов ---
    Object.defineProperty(Array.prototype, "size", {
      value: function size(this: Array<unknown>): number {
        return this.length;
      },
      configurable: true,
      writable: true,
      enumerable: false,
    });
    Object.defineProperty(String.prototype, "size", {
      value: function size(this: string): number {
        return this.length;
      },
      configurable: true,
      writable: true,
      enumerable: false,
    });
    Object.defineProperty(String.prototype, "sub", {
      value: function sub(this: string, i: number, j?: number): string {
        return luaSub(this, i, j);
      },
      configurable: true,
      writable: true,
      enumerable: false,
    });
    Object.defineProperty(String.prototype, "upper", {
      value: function upper(this: string): string {
        return this.toUpperCase();
      },
      configurable: true,
      writable: true,
      enumerable: false,
    });
    Object.defineProperty(String.prototype, "lower", {
      value: function lower(this: string): string {
        return this.toLowerCase();
      },
      configurable: true,
      writable: true,
      enumerable: false,
    });

    /* eslint-enable @typescript-eslint/no-explicit-any */
}
