// roblox/shared/UiTokens.ts — типизированные срезы токенов assets/design_system.json (H10-T2).
// Единственный источник цветов/шрифтов/таймингов/размеров для Roblox UI (без хардкод-литералов).

import designSystemJson from "../../assets/design_system.json";

export interface TypographyToken {
  sizePx: number;
  weight: number;
  lineHeightPx: number;
}

export interface ButtonStateToken {
  bg: string;
  fg: string;
  border: string;
  opacity: number;
}

export interface ButtonSizeToken {
  heightPx: number;
  paddingXPx: number;
  font: string;
}

export interface UiTokensShape {
  palette: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    border: string;
    text: string;
    textMuted: string;
    accent: string;
    accentStrong: string;
    danger: string;
    warning: string;
    success: string;
    team: Record<string, string>;
    overcharge: string;
  };
  typography: {
    scale: {
      xs: TypographyToken;
      sm: TypographyToken;
      md: TypographyToken;
      lg: TypographyToken;
      xl: TypographyToken;
      display: TypographyToken;
    };
  };
  spacing: {
    scale: Record<string, number>;
    radius: { sm: number; md: number; lg: number; pill: number };
    borderWidth: number;
  };
  button: {
    states: {
      default: ButtonStateToken;
      hover: ButtonStateToken;
      active: ButtonStateToken;
      disabled: ButtonStateToken;
      focus: ButtonStateToken;
    };
    sizes: { sm: ButtonSizeToken; md: ButtonSizeToken; lg: ButtonSizeToken };
  };
  states: { ok: string; low: string; overcharge: string; danger: string };
  audioBuses: {
    master: { gain: number };
    sfx: { gain: number };
    crowd: { gain: number };
    music: { gain: number };
    whistle: { gain: number };
  };
  hudTokens: {
    staminaRing: {
      diameterPx: number;
      thicknessPx: number;
      colorOk: string;
      colorLow: string;
      lowThreshold: number;
    };
    chargeBar: {
      widthPx: number;
      heightPx: number;
      safeCapZoneColor: string;
      overchargeColor: string;
      markerWidthPx: number;
      trackColor: string;
      fillColor: string;
    };
    passTargetMarker: { sizePx: number; color: string; hiddenWhenPro: boolean };
    eventBanner: { heightPx: number; durationMs: number; font: string; bg: string; fg: string };
    tacticIndicator: { sizePx: number; bg: string; fg: string };
    setPiecePanel: { paddingPx: number; bg: string; fg: string; substates: string[] };
    scoreboard: {
      heightPx: number;
      clockFont: string;
      bg: string;
      fg: string;
      teamSlotWidthPx: number;
      paddingPx: number;
    };
  };
  lobbyTokens: {
    firstLaunch: { directToMatch: boolean; format: string; preset: string; mode: string; skipLobby: boolean; maxFirstSessionS: number; easyBotsUntilFirstGoal: boolean };
    quickMatch: { primary: boolean; labelKey: string; defaultMode: string; defaultFormat: string; joinInProgress: boolean; botFill: boolean; returningPlayerSkipsLobby: boolean };
    lobbyOptional: { openedBy: string; labelKey: string; formats: string[]; modes: string[]; stadiumSource: string; defaultStadium: string };
    sessionGoals: { count: number; goals: string[]; immediateReward: boolean; nextUnlockPreview: boolean; persistence: string; dataStoreRequired: boolean };
    joinInProgress: { enabled: boolean; replaceBot: boolean; spectatorMaxS: number; enterButton: boolean; enterLabelKey: string; resyncScreen: boolean };
    loading: { progress: boolean; tip: boolean; cancel: boolean; reconnectReason: boolean; timeoutS: number };
    buttons: { heightPx: number; touchHeightPx: number; gapPx: number; safeAreaPaddingPx: number; primaryBgRef: string; primaryFgRef: string };
    social: { nativeRobloxFriends: boolean; invites: boolean; privateServer: boolean; party: boolean; externalSdkAllowed: boolean };
  };
  settingsTokens: {
    onlineMatch: { overlayWithoutPause: boolean; pauseMatch: boolean; blocksSnapshots: boolean; pauseAllowedIn: string[] };
    audio: {
      defaultVolumes: Record<string, number>;
      volumesFromAudioBuses: boolean;
      step: number;
      min: number;
      max: number;
      toggleMasterMute: boolean;
    };
    quality: { options: string[]; autoDefault: boolean; mobileDefault: string; pcConsoleDefault: string; manualOverride: boolean; source: string };
    camera: { shakeEnabled: boolean; shakeScale: number; fovKickEnabled: boolean; reducedEffects: boolean };
    hints: { showTutorials: boolean; repeatInMenu: boolean; source: string };
    language: { options: string[]; default: string; fallback: string; source: string };
    persistence: { storage: string; dataStoreRequired: boolean };
  };
  tutorialTokens: {
    format: string;
    firstMatch: { maxDurationS: number; steps: string[]; maxHints: number; skipEnabled: boolean; repeatInMenu: boolean; pauseBeforeStart: boolean };
    hint: {
      showDurationS: number;
      cooldownS: number;
      maxConcurrent: number;
      fadeInMs: number;
      fadeOutMs: number;
      safeZoneAware: boolean;
      highlightControl: boolean;
      blockGameplay: boolean;
      bgRef: string;
      fgRef: string;
      accentRef: string;
    };
    triggers: {
      onFirstMove: boolean;
      onFirstPossession: boolean;
      onFirstShot: boolean;
      onFirstPass: boolean;
      onFirstTackle: boolean;
      completeOnAction: boolean;
    };
    skip: { alwaysAvailable: boolean; labelKey: string; holdToSkipS: number };
    persistence: { storage: string; dataStoreRequired: boolean };
  };
  mobileTokens: {
    defaultQuality: string;
    stick: {
      diameterPx: number;
      knobDiameterPx: number;
      hitAreaPx: number;
      deadZone: number;
      opacity: number;
      dynamicOrigin: boolean;
      pressScale: number;
      flashMs: number;
    };
    buttons: {
      count: number;
      primaryActions: string[];
      secondaryActions: string[];
      sizePx: number;
      touchSizePx: number;
      iconSizePx: number;
      gapPx: number;
      hitAreaScale: number;
      opacity: number;
      pressScale: number;
      flashMs: number;
    };
    safeZones: { enabled: boolean; paddingPx: number; topPx: number; avoidNotch: boolean; safeAreaAware: boolean };
    orientations: { portrait: boolean; landscape: boolean; default: string; recomputeOnRotate: boolean; cameraKeepsGoalAndBallVisible: boolean };
    layout: { hudScaleDefault: number; hudScaleMin: number; hudScaleMax: number; compactPortrait: boolean };
    inputEcho: {
      enabled: boolean;
      visualFlash: boolean;
      clientOnly: boolean;
      physicsAllowed: boolean;
      autoSwitchIndicator: boolean;
      indicatorColorRef: string;
    };
    restrictions: Record<string, unknown>;
  };
  a11yTokens: {
    contrast: Record<string, number | string>;
    colorBlindness: {
      modes: string[];
      shapeAndPatternCues: boolean;
      neverColorOnly: boolean;
      teamShapeMarkers: Record<string, string>;
      teamPatternMarkers: Record<string, string>;
      alternativeTeamColors: Record<string, string>;
    };
    uiScale: { min: number; default: number; max: number; step: number; affectsTypography: boolean; affectsHud: boolean; touchTargetsScale: boolean };
    motion: {
      shakeEnabled: boolean;
      shakeScaleMin: number;
      shakeScaleMax: number;
      screenFlashesEnabled: boolean;
      maxFlashHz: number;
      reduceEffects: boolean;
      respectsSettings: boolean;
    };
    reducedEffectsDisables: string[];
  };
  qualityPresets: Record<string, { label: string }>;
}

export const UI_TOKENS: UiTokensShape = designSystemJson as unknown as UiTokensShape;

/** Цвет из палитры по имени (безопасное чтение строкового токена). */
export function paletteHex(name: string): string {
  const pal = UI_TOKENS.palette as unknown as Record<string, unknown>;
  const v = pal[name];
  if (typeIs(v, "string")) return v;
  return UI_TOKENS.palette.text;
}

/** Цвет команды из палитры (0/1). */
export function teamHex(teamId: number): string {
  const t = UI_TOKENS.palette.team as unknown as Record<string, string>;
  const v = t[tostring(teamId)];
  return v !== undefined ? v : UI_TOKENS.palette.text;
}

/** Токен типографики по имени ступени (xs/sm/md/lg/xl/display). */
export function typography(scale: string): TypographyToken {
  const s = UI_TOKENS.typography.scale as unknown as Record<string, TypographyToken>;
  const v = s[scale];
  return v !== undefined ? v : UI_TOKENS.typography.scale.md;
}

/** Токен отступа по ступени spacing.scale. */
export function space(step: number): number {
  const s = UI_TOKENS.spacing.scale as unknown as Record<string, number>;
  const v = s[tostring(step)];
  return v !== undefined ? v : 0;
}

/** Радиус из spacing.radius. */
export function radius(name: string): number {
  const r = UI_TOKENS.spacing.radius as unknown as Record<string, number>;
  const v = r[name];
  return v !== undefined ? v : r["md"];
}

/** Состояние кнопки из button.states. */
export function buttonState(name: string): ButtonStateToken {
  const st = UI_TOKENS.button.states as unknown as Record<string, ButtonStateToken>;
  const v = st[name];
  return v !== undefined ? v : UI_TOKENS.button.states.default;
}

/** Размер кнопки из button.sizes. */
export function buttonSize(name: string): ButtonSizeToken {
  const sz = UI_TOKENS.button.sizes as unknown as Record<string, ButtonSizeToken>;
  const v = sz[name];
  return v !== undefined ? v : UI_TOKENS.button.sizes.md;
}
