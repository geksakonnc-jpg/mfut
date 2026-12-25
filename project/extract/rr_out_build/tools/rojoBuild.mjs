// tools/rojoBuild.mjs — кроссплатформенный запуск rojo для build:roblox.
// Windows: tools/rojo.exe (как раньше, включая исторический путь E:\rr\...);
// Linux/macOS: tools/rojo (linux-x86_64, v7.8.1). Бинарники в .gitignore.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const toolsDir = dirname(fileURLToPath(import.meta.url));
const bin = process.platform === "win32" ? join(toolsDir, "rojo.exe") : join(toolsDir, "rojo");
if (!existsSync(bin)) {
  console.error(`rojoBuild: binary not found: ${bin}`);
  process.exit(1);
}
const res = spawnSync(bin, process.argv.slice(2), { stdio: "inherit" });
process.exit(res.status === null ? 1 : res.status);
