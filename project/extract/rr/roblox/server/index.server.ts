// roblox/server/index.server.ts — серверная точка входа Roblox Arcade MVP.
// configBundle → parseConfigBundle → validateConfig → один cfg для MatchSim и ActionResolver.
// Ошибка валидации конфига → лог и остановка (сервер не создаёт матч/Remotes).

import { parseConfigBundle, validateConfig } from "../../core/config/ConfigLoader";
import { ROBLOX_CONFIG_BUNDLE } from "../shared/configBundle";
import { getServerRemotes } from "../shared/Remotes";
import { ArcadeMatch } from "./ArcadeMatch";

function bootstrap(): void {
  const parsed = parseConfigBundle(ROBLOX_CONFIG_BUNDLE);
  const errors = validateConfig(parsed.cfg);
  if (errors.size() > 0) {
    warn("[Mutangol] config validation failed (" + tostring(errors.size()) + " error(s)); server stopped");
    for (let i = 0; i < errors.size(); i++) {
      const e = errors[i];
      warn("[" + e.file + "] " + e.path + ": " + e.message);
    }
    return;
  }

  const remotes = getServerRemotes();
  const match = new ArcadeMatch(parsed.cfg, remotes);
  // Подписка на входящий поток `input`; playerId назначает ArcadeMatch по слоту.
  remotes.input.OnServerEvent.Connect((player, ...args) => {
    match.handleInput(player, args[0]);
  });
  remotes.resync.OnServerEvent.Connect((player) => {
    match.handleResync(player);
  });
  // Управление: выбор режима/формата (A/C, 3v3/5v5) и рематч.
  remotes.control.OnServerEvent.Connect((player, ...args) => {
    match.handleControl(player, args[0]);
  });
  match.start();
}

bootstrap();
