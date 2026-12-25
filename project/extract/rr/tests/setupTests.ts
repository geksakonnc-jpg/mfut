// tests/setupTests.ts — Vitest setup: полифиллы Luau-глобалей (тело — client/luauPolyfill.ts,
// общий с браузерным entry Студии M10-шаг2). Парность с shared/luau.ts и types/luau-globals.d.ts.
import { installLuauPolyfills } from "../client/luauPolyfill";

installLuauPolyfills();
