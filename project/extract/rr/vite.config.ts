// vite.config.ts — M10-шаг2: dev-сервер Студии. host 0.0.0.0 — для live-превью в песочнице;
// приложение открывается по прокси-URL платформы (не localhost).
import { defineConfig } from "vite";

export default defineConfig({
  server: {
    host: "0.0.0.0",
    port: 5173,
    // Песочница-превью ходит по sandbox-хосту (5173-*.e2b.app) — разрешаем любой Host.
    allowedHosts: true,
  },
});
