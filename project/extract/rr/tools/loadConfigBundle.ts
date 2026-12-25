// tools/loadConfigBundle.ts — Node-адаптер: читает 11 JSON-файлов из config/ (вне core/, node:fs разрешён).
// Используется тестами и будет использован nod-адаптером/сервером. Чистая логика — в core/config/ConfigLoader.ts.
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Имена файлов конфигурации в порядке манифеста (11 включая manifest.json). */
export const CONFIG_FILE_NAMES = [
  "Controls.json",
  "physics.json",
  "surfaces.json",
  "player.json",
  "match.json",
  "weather.json",
  "stadiums.json",
  "feature_flags.json",
  "gameplay.json",
  "ball_registry.json",
  "schema_meta.json",
  "manifest.json",
] as const;

/** Собирает JSON-бандл (имя файла → распарсенный JSON) из каталога config/. */
export function loadConfigBundleFromDisk(configDir: string): Record<string, unknown> {
  const bundle: Record<string, unknown> = {};
  for (const name of CONFIG_FILE_NAMES) {
    const raw = readFileSync(join(configDir, name), "utf8");
    bundle[name] = JSON.parse(raw) as Record<string, unknown>;
  }
  return bundle;
}

/** Путь к каталогу config/ относительно корня проекта (process.cwd()). */
export function defaultConfigDir(): string {
  return join(process.cwd(), "config");
}
