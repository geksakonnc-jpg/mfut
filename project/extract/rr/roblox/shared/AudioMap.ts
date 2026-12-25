// roblox/shared/AudioMap.ts — карта звуков Roblox (config/roblox_audio_map.json) и аудио-шины.
// Источник asset id: config/roblox_audio_map.json (H10.5a), попадает в рантайм через
// ROBLOX_CONFIG_BUNDLE (tools/genRobloxConfig.mjs копирует все config/*.json, кроме schema_meta.json).
// Не путать с config/audio_map.json (общая карта событий/криков/slow-mo, не Roblox).
// Кросс-платформенный модуль (Node/Vitest + roblox-ts), без Roblox-сервисов.

import { ROBLOX_CONFIG_BUNDLE } from "./configBundle";
import { isPlainObject, objectKeys, strStartsWith } from "../../shared/luau";

/** Имя файла карты в configBundle. */
export const ROBLOX_AUDIO_MAP_FILE = "roblox_audio_map.json";

export interface RobloxAudioEntry {
  readonly rbxassetid: string;
  readonly status: string;
}

export interface RobloxAudioMap {
  readonly version: string;
  readonly schema: string;
  readonly sounds: Record<string, RobloxAudioEntry>;
}

function readString(rec: Record<string, unknown>, key: string): string {
  const v = rec[key];
  return typeIs(v, "string") ? v : "";
}

/** Разбор сырого JSON карты в устойчивую структуру (отсутствие полей — пустые значения, без ошибок). */
export function parseRobloxAudioMap(raw: unknown): RobloxAudioMap {
  const sounds: Record<string, RobloxAudioEntry> = {};
  if (!isPlainObject(raw)) return { version: "", schema: "", sounds };
  const version = readString(raw, "version");
  const schema = readString(raw, "schema");
  const rawSounds = raw["sounds"];
  if (isPlainObject(rawSounds)) {
    const keys = objectKeys(rawSounds);
    for (let i = 0; i < keys.size(); i++) {
      const key = keys[i];
      const entry = rawSounds[key];
      if (!isPlainObject(entry)) continue;
      sounds[key] = {
        rbxassetid: readString(entry, "rbxassetid"),
        status: readString(entry, "status"),
      };
    }
  }
  return { version, schema, sounds };
}

/** Валидный ли это rbxassetid (не пустой и не rbxassetid://0). */
export function isPlayableAssetId(assetId: string): boolean {
  return (
    strStartsWith(assetId, "rbxassetid://") && assetId !== "rbxassetid://" && assetId !== "rbxassetid://0"
  );
}

/** Играбельная запись: status === "found" и валидный rbxassetid. Placeholder/0 — тихий пропуск. */
export function isPlayableAudioEntry(entry: RobloxAudioEntry | undefined): entry is RobloxAudioEntry {
  return entry !== undefined && entry.status === "found" && isPlayableAssetId(entry.rbxassetid);
}

/** Карта из configBundle (если файла нет в бандле — пустая карта, тихий fallback). */
export const ROBLOX_AUDIO_MAP: RobloxAudioMap = parseRobloxAudioMap(ROBLOX_CONFIG_BUNDLE[ROBLOX_AUDIO_MAP_FILE]);

/** rbxassetid по ключу или undefined (нет ключа / placeholder / rbxassetid://0). */
export function robloxAssetIdFor(key: string, map: RobloxAudioMap = ROBLOX_AUDIO_MAP): string | undefined {
  const entry = map.sounds[key];
  if (!isPlayableAudioEntry(entry)) return undefined;
  return entry.rbxassetid;
}

// ───────────────────── Аудио-шины и громкости ─────────────────────
// TBD(H10-T3): отдельные volume-токены в assets/design_system.json не заведены;
// значения ниже синхронизированы с секцией audioBuses (H10-T1) и вынесены в одну таблицу.
// Когда шины появятся в configBundle — заменить ROBLOX_AUDIO_BUSES на чтение из бандла.

export type RobloxAudioBus = "sfx" | "crowd" | "music" | "whistle";

export interface RobloxAudioBuses {
  readonly master: number;
  readonly sfx: number;
  readonly crowd: number;
  readonly music: number;
  readonly whistle: number;
}

export const ROBLOX_AUDIO_BUSES: RobloxAudioBuses = {
  master: 0.9,
  sfx: 0.85,
  crowd: 0.7,
  music: 0.6,
  whistle: 0.8,
};

/** Шина по ключу звука: свистки → whistle, трибуны/эмбиент → crowd, музыка → music, остальное → sfx. */
export function audioBusForKey(key: string): RobloxAudioBus {
  if (strStartsWith(key, "whistle_") || key === "referee_whistle") return "whistle";
  if (strStartsWith(key, "crowd_") || strStartsWith(key, "ambience_")) return "crowd";
  if (strStartsWith(key, "music_")) return "music";
  return "sfx";
}

/** Итоговая громкость Sound = master * gain шины, clamp [0, 1]. */
export function audioVolumeForKey(key: string, buses: RobloxAudioBuses = ROBLOX_AUDIO_BUSES): number {
  const bus = audioBusForKey(key);
  const gain = buses[bus];
  const v = buses.master * gain;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// ───────────────────── События матча → ключи звуков ─────────────────────

export interface RobloxEventSound {
  readonly keys: ReadonlyArray<string>;
  /** Минимальная скорость для ball_kick (из config/audio_map.json events.ball_kick.min_speed). */
  readonly minSpeed?: number;
}

function readBallKickMinSpeed(): number | undefined {
  const raw = ROBLOX_CONFIG_BUNDLE["audio_map.json"];
  if (!isPlainObject(raw)) return undefined;
  const events = raw["events"];
  if (!isPlainObject(events)) return undefined;
  const ballKick = events["ball_kick"];
  if (!isPlainObject(ballKick)) return undefined;
  const minSpeed = ballKick["min_speed"];
  return typeIs(minSpeed, "number") ? minSpeed : undefined;
}

export const ROBLOX_BALL_KICK_MIN_SPEED: number | undefined = readBallKickMinSpeed();

/** Соответствие типов MatchEvent ключам config/roblox_audio_map.json. */
export const ROBLOX_EVENT_SOUNDS: Record<string, RobloxEventSound> = {
  kickoff: { keys: ["whistle_start"] },
  goal: { keys: ["crowd_roar"] },
  out_touch: { keys: ["whistle_out"] },
  out_goal_left: { keys: ["whistle_out"] },
  out_goal_right: { keys: ["whistle_out"] },
  foul: { keys: ["whistle_foul"] },
  penalty: { keys: ["whistle_penalty"] },
  half_time: { keys: ["whistle_halftime"] },
  full_time: { keys: ["whistle_fulltime"] },
  ball_kick: { keys: ["kick"], minSpeed: ROBLOX_BALL_KICK_MIN_SPEED },
  shot: { keys: ["crowd_anticipation"] },
  post_hit: { keys: ["post_ding"] },
  gk_save: { keys: ["gk_save"] },
  tackle_hit: { keys: ["body_thud"] },
};
