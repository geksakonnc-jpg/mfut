// roblox/client/RobloxSound.ts — загрузка и проигрывание Sound-объектов Roblox по config/roblox_audio_map.json.
// Только презентация: не считает физику/события. Placeholder/отсутствующий ключ/недоступный сервис — тихий no-op.
// Громкость — из ROBLOX_AUDIO_BUSES (audioBuses, см. roblox/shared/AudioMap.ts) + пользовательские
// настройки master/music/sfx/mute (settingsTokens.audio, оверлей настроек H10.3).

import { objectKeys } from "../../shared/luau";
import { audioBusForKey, audioVolumeForKey, ROBLOX_AUDIO_BUSES, robloxAssetIdFor, type RobloxAudioBuses } from "../shared/AudioMap";

const AUDIO_FOLDER_NAME = "MutangolArcadeAudio";

function getSoundService(): SoundService | undefined {
  const [ok, service] = pcall(() => game.GetService("SoundService"));
  if (!ok) return undefined;
  return service;
}

function clamp01(v: number): number {
  if (v < 0) return 0;
  if (v > 1) return 1;
  return v;
}

/** Ленивая загрузка Sound по ключу карты; placeholder и ошибки кэшируются как «нет звука» (без спама). */
export class RobloxSound {
  private folder: Folder | undefined;
  private readonly sounds: Record<string, Sound> = {};
  private readonly soundKeys: Record<string, string> = {};
  private readonly unavailable: Record<string, boolean> = {};
  /** Пользовательские громкости/мьют (сессионные настройки из UI). */
  private masterVolume = ROBLOX_AUDIO_BUSES.master;
  private sfxVolume = ROBLOX_AUDIO_BUSES.sfx;
  private musicVolume = ROBLOX_AUDIO_BUSES.music;
  private masterMuted = false;

  constructor() {
    this.folder = this.createFolder();
  }

  private createFolder(): Folder | undefined {
    const service = getSoundService();
    if (service === undefined) return undefined;
    const [ok, folder] = pcall(() => {
      const f = new Instance("Folder");
      f.Name = AUDIO_FOLDER_NAME;
      f.Parent = service;
      return f;
    });
    if (!ok) return undefined;
    return folder;
  }

  private currentBuses(): RobloxAudioBuses {
    return {
      master: this.masterVolume,
      sfx: this.sfxVolume,
      crowd: ROBLOX_AUDIO_BUSES.crowd,
      music: this.musicVolume,
      whistle: ROBLOX_AUDIO_BUSES.whistle,
    };
  }

  private volumeFor(key: string): number {
    if (this.masterMuted) return 0;
    // Итог = master * gain шины (AudioMap) для пользовательских master/music/sfx.
    return clamp01(audioVolumeForKey(key, this.currentBuses()));
  }

  /** Применить настройки звука из оверлея (master/music/sfx 0..1, мьют). */
  setVolumes(master: number, music: number, sfx: number, muted: boolean): void {
    this.masterVolume = clamp01(master);
    this.musicVolume = clamp01(music);
    this.sfxVolume = clamp01(sfx);
    this.masterMuted = muted;
    const keys = objectKeys(this.sounds);
    for (let i = 0; i < keys.size(); i++) {
      const soundKey = keys[i];
      const sound = this.sounds[soundKey];
      const mapKey = this.soundKeys[soundKey];
      if (sound !== undefined && mapKey !== undefined) {
        const v = this.volumeFor(mapKey);
        pcall(() => {
          sound.Volume = v;
        });
      }
    }
  }

  setMuted(muted: boolean): void {
    this.setVolumes(this.masterVolume, this.musicVolume, this.sfxVolume, muted);
  }

  isMuted(): boolean {
    return this.masterMuted;
  }

  busFor(key: string): string {
    return audioBusForKey(key);
  }

  private ensureSound(key: string): Sound | undefined {
    const cached = this.sounds[key];
    if (cached !== undefined) return cached;
    if (this.unavailable[key] === true) return undefined;

    const folder = this.folder;
    if (folder === undefined) {
      this.unavailable[key] = true;
      return undefined;
    }
    const assetId = robloxAssetIdFor(key);
    if (assetId === undefined) {
      // Нет ключа / status=placeholder / rbxassetid://0 — тихая заглушка.
      this.unavailable[key] = true;
      return undefined;
    }
    const [ok, sound] = pcall(() => {
      const s = new Instance("Sound");
      s.Name = "Sfx_" + key;
      s.SoundId = assetId;
      s.Volume = this.volumeFor(key);
      s.Looped = false;
      s.Parent = folder;
      return s;
    });
    if (!ok) {
      this.unavailable[key] = true;
      return undefined;
    }
    this.sounds[key] = sound;
    this.soundKeys[key] = key;
    return sound;
  }

  /** Проиграть звук по ключу; отсутствие/placeholder/сервиса — тихий no-op. */
  play(key: string): void {
    if (this.masterMuted) return;
    const sound = this.ensureSound(key);
    if (sound === undefined) return;
    const [ok] = pcall(() => {
      sound.Volume = this.volumeFor(key);
      sound.TimePosition = 0;
      sound.Play();
    });
    if (!ok) this.unavailable[key] = true;
  }

  /** Есть ли валидный asset id для ключа (без создания Sound). */
  hasSound(key: string): boolean {
    return this.folder !== undefined && this.unavailable[key] !== true && robloxAssetIdFor(key) !== undefined;
  }

  dispose(): void {
    const folder = this.folder;
    if (folder !== undefined) {
      pcall(() => folder.Destroy());
    }
    const keys = objectKeys(this.sounds);
    for (let i = 0; i < keys.size(); i++) {
      delete this.sounds[keys[i]];
      delete this.soundKeys[keys[i]];
    }
    this.folder = undefined;
  }
}
