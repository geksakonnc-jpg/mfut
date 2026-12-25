// roblox/client/RobloxUI.ts — UI слой 4 Roblox Arcade MVP (H10.3): воронка запуска, загрузка,
// меню/лобби, настройки-оверлей без паузы, HUD контракта B, цели сессии, JIT-обучение,
// спектатор join-in-progress (≤3 c), resync/reconnect-экран, экран результата, RU/EN, a11y,
// мобильные контролы и визуальное эхо ввода. Только чтение снапшотов/событий: физика/голы/офсайд
// на клиенте НЕ считаются. Тексты — из Locale (localeTokens + дополнения), цвета/размеры — из
// assets/design_system.json через UiTokens (без хардкод-литералов в экранах).

import { buildHudFromSnapshot } from "../../presentation/HudBridge";
import { TICK_HZ, type InterpolatedState } from "../../presentation/types";
import type { BallKickEventData, MatchEvent, MatchSnapshot, TeamId } from "../../shared/contracts";
import {
  checkHudContract,
  hudContractVersion,
  hudMismatchBannerKey,
  type HudA11yState,
  type HudContractB,
  type HudContractCheck,
  type HudInputEchoState,
  type HudSessionGoal,
  type HudSpectatorState,
  type HudTutorialHint,
} from "../../shared/hud";
import { isNil, objectKeys, strCharCodeAt, strSlice, strStartsWith } from "../../shared/luau";
import { ROBLOX_EVENT_SOUNDS } from "../shared/AudioMap";
import { t, tFormat, tFormatMany, type Lang } from "../shared/Locale";
import { UI_TOKENS } from "../shared/UiTokens";
import {
  SessionGoals,
  LoadingState,
  ResyncTracker,
  SpectatorState,
  TutorialState,
  alternativeTeamHex,
  clampUiScale,
  clampVolume,
  colorBlindModes,
  createDefaultSettings,
  createMatchTally,
  decideFunnel,
  defaultVolumeStep,
  detectMobileDevice,
  effectiveCameraShake,
  nextColorBlind,
  nextQuality,
  qualityOptions,
  screenFlashesEnabled,
  setQuality,
  stepUiScale,
  stepVolume,
  tallyEvents,
  teamPatternMarker,
  teamShapeMarker,
  toQuality,
  type FunnelDecision,
  type MatchTally,
  type ResyncReason,
  type UiQuality,
  type UiSettings,
} from "../shared/UiState";
import { paletteHex } from "../shared/UiTokens";
import type { ArcadeButton, ArcadeHint } from "./ArcadeInput";
import { RobloxSound } from "./RobloxSound";
import { UiMobileControls } from "./UiMobileControls";
import {
  hexColor,
  makeButton,
  makeLabel,
  makeOverlay,
  makePanel,
  makeUiRoot,
  paletteColor,
  styleButton,
  teamColor,
  UI_FONT_BOLD,
} from "./UiKit";

export type { Lang };

/** mm:ss из чистого времени in_play (inPlayTicks / TICK_HZ = 60). Не используем formatClock из HudBridge (баг минут). */
export function formatInPlayClock(inPlayTicks: number): string {
  const totalSeconds = math.max(0, math.floor(inPlayTicks / TICK_HZ));
  const minutes = math.floor(totalSeconds / 60);
  const seconds = totalSeconds - minutes * 60;
  const mm = minutes < 10 ? "0" + tostring(minutes) : tostring(minutes);
  const ss = seconds < 10 ? "0" + tostring(seconds) : tostring(seconds);
  return mm + ":" + ss;
}

function detectLang(player: Player): Lang {
  const raw = player.LocaleId;
  return strStartsWith(raw.lower(), "ru") ? "ru" : "en";
}

/**
 * Не показывать нефильтрованный DisplayName: управляющие символы и разметка удаляются,
 * длина ограничена. Если имя игрока когда-либо понадобится в HUD — только через этот фильтр.
 */
export function filterDisplayName(raw: string): string {
  let out = "";
  let count = 0;
  for (let i = 0; i < raw.size() && count < 20; i++) {
    const code = strCharCodeAt(raw, i);
    if (code < 32 || code === 60 || code === 62) continue;
    out += strSlice(raw, i, i + 1);
    count += 1;
  }
  return out;
}

/** Хуки ввода (UI → ArcadeInput) + качество (UI → QualityController); UI не хранит игровое состояние. */
export interface RobloxUIHooks {
  onStick?: (x: number, z: number) => void;
  onButtonDown?: (button: ArcadeButton) => void;
  onButtonUp?: (button: ArcadeButton) => void;
  onSwipe?: (dx: number, dz: number) => void;
  onQualityChange?: (quality: string) => void;
  getQuality?: () => string;
  /** Выбор режима/формата до старта (демо A/C, 3v3/5v5) → сервер (control.selectMode). */
  onSelectMode?: (mode: string, formatId: string) => void;
  /** «Играть снова» → серверный рематч с новым сидом (1.2). */
  onRematch?: () => void;
}

interface PlayerMarker {
  ring: Part;
  outline: Highlight;
  stripe: Part | undefined;
  teamId: number;
}

interface SettingsRow {
  readonly label: TextLabel;
  readonly value: TextButton;
  readonly minus: TextButton | undefined;
  readonly plus: TextButton | undefined;
  readonly labelKey: string;
}

const BUTTON_ROW_ORDER: string[] = [
  "master",
  "music",
  "sfx",
  "mute",
  "quality",
  "uiScale",
  "colorBlind",
  "cameraShake",
  "showHints",
  "language",
  "reducedEffects",
];

const TUTORIAL_ACTIONS: string[] = ["move", "shoot", "pass", "tackle"];
const FLEX_SHOW_S = UI_TOKENS.hudTokens.eventBanner.durationMs / 1000;
const MATCH_TEAM_DEFAULT: TeamId = 0;
const UI_SAFE_TOP = UI_TOKENS.mobileTokens.safeZones.topPx;
const UI_SAFE_PAD = UI_TOKENS.mobileTokens.safeZones.paddingPx;

export class RobloxUI {
  /** Текущий язык UI (переключается в настройках; строки из Locale). */
  lang: Lang;
  private readonly player: Player;
  private readonly hooks: RobloxUIHooks | undefined;
  private readonly gui: ScreenGui;
  private readonly root: Frame;
  private readonly scale: UIScale;
  private readonly sound: RobloxSound;
  private readonly controls: UiMobileControls;
  private readonly isMobile: boolean;

  // ── Сессионное состояние (без DataStore) ──
  private settings: UiSettings;
  private readonly funnel: FunnelDecision;
  private readonly loading: LoadingState;
  private readonly spectator: SpectatorState;
  private readonly resync: ResyncTracker;
  private readonly tutorial: TutorialState;
  private readonly goals: SessionGoals;
  private readonly tally: MatchTally;
  private lastSnapshot: MatchSnapshot | undefined = undefined;
  private lastControlledId: number | undefined = undefined;
  private teamId: TeamId = MATCH_TEAM_DEFAULT;
  private hasPlayedBefore = false;
  private openingSettings = false;
  private lobbyFormatIdx = 0;
  private lobbyModeIdx = 0;
  private observerMode = false;
  private resyncFromLoading = false;
  private flexUntil = 0;
  private tutorialPanelActive = false;
  private resultGoalShown = false;
  private lastMismatch: HudContractCheck | undefined = undefined;
  private runConnection: RBXScriptConnection | undefined = undefined;
  private disposed = false;

  // ── HUD элементы ──
  private readonly scoreboard: Frame;
  private readonly scoreLabel: TextLabel;
  private readonly clockLabel: TextLabel;
  private readonly halfLabel: TextLabel;
  private readonly staminaFill: Frame;
  private readonly staminaRing: Frame;
  private readonly chargeFill: Frame;
  private readonly chargeBarPanel: Frame;
  private readonly chargeCap: Frame;
  private readonly passTargetLabel: TextLabel;
  private readonly tacticLabel: TextLabel;
  private readonly bannerLabel: TextLabel;
  private readonly setPieceLabel: TextLabel;
  private readonly restartLabel: TextLabel;
  private readonly waitingLabel: TextLabel;
  private readonly settingsButton: TextButton;

  // ── Цели сессии / обучение / flex / mismatch ──
  private readonly goalsPanel: Frame;
  private readonly goalsTitle: TextLabel;
  private readonly goalLabels: TextLabel[] = [];
  private readonly goalsNextUnlock: TextLabel;
  private readonly goalsSessionNote: TextLabel;
  private readonly tutorialPanel: Frame;
  private readonly tutorialLabel: TextLabel;
  private readonly tutorialSkipBtn: TextButton;
  private readonly flexLabel: TextLabel;
  private readonly mismatchPanel: Frame;
  private readonly mismatchLabel: TextLabel;

  // ── Loading экран ──
  private readonly loadingOverlay: Frame;
  private readonly loadingTitle: TextLabel;
  private readonly loadingPercent: TextLabel;
  private readonly loadingFill: Frame;
  private readonly loadingTip: TextLabel;
  private readonly loadingTimer: TextLabel;
  private readonly loadingCancelBtn: TextButton;

  // ── Меню ──
  private readonly menuOverlay: Frame;
  private readonly menuTitle: TextLabel;
  private readonly menuSubtitle: TextLabel;
  private readonly menuQuickBtn: TextButton;
  private readonly menuCustomizeBtn: TextButton;
  private readonly menuSettingsBtn: TextButton;
  private readonly menuTutorialBtn: TextButton;
  private readonly menuSocialBtn: TextButton;
  private readonly menuSocialNote: TextLabel;

  // ── Лобби (опционально) ──
  private readonly lobbyOverlay: Frame;
  private readonly lobbyTitle: TextLabel;
  private readonly lobbyFormatLabel: TextLabel;
  private readonly lobbyFormatBtn: TextButton;
  private readonly lobbyModeLabel: TextLabel;
  private readonly lobbyModeBtn: TextButton;
  private readonly lobbyStadiumLabel: TextLabel;
  private readonly lobbyStartBtn: TextButton;
  private readonly lobbyBackBtn: TextButton;

  // ── Настройки (оверлей без паузы) ──
  private readonly settingsOverlay: Frame;
  private readonly settingsTitle: TextLabel;
  private readonly settingsNote: TextLabel;
  private readonly settingsRows: Record<string, SettingsRow> = {};
  private readonly settingsReplayBtn: TextButton;
  private readonly settingsCloseBtn: TextButton;

  // ── Spectator / Resync / Result ──
  private readonly spectatorOverlay: Frame;
  private readonly spectatorTitle: TextLabel;
  private readonly spectatorWait: TextLabel;
  private readonly spectatorCountdown: TextLabel;
  private readonly spectatorJoinBtn: TextButton;

  private readonly resyncOverlay: Frame;
  private readonly resyncTitle: TextLabel;
  private readonly resyncReason: TextLabel;
  private readonly resyncWaiting: TextLabel;
  private readonly resyncRetryBtn: TextButton;
  private readonly resyncBackBtn: TextButton;

  private readonly resultOverlay: Frame;
  private readonly resultTitle: TextLabel;
  private readonly resultOutcome: TextLabel;
  private readonly resultScore: TextLabel;
  private readonly resultMvp: TextLabel;
  private readonly resultStatLines: TextLabel[] = [];
  private readonly resultFirstGoal: TextLabel;
  private readonly resultShotCard: TextLabel;
  private readonly resultXp: TextLabel;
  private readonly resultAgainBtn: TextButton;
  private readonly resultMenuBtn: TextButton;

  // ── Мир (маркеры) ──
  private visualsFolder: Folder | undefined = undefined;
  private ballPart: Part | undefined = undefined;
  private ballHighlight: Highlight | undefined = undefined;
  private readonly markers: Record<string, PlayerMarker> = {};
  private lastHudSeen = false;
  private inMatchHud = false;

  constructor(player: Player, hooks?: RobloxUIHooks) {
    this.player = player;
    this.hooks = hooks;
    this.sound = new RobloxSound();
    this.lang = detectLang(player);

    // Мобильное устройство: TouchEnabled или маленький экран (mobileTokens/QualityController).
    let touchEnabled = false;
    const [okUis, uis] = pcall(() => game.GetService("UserInputService"));
    if (okUis && uis !== undefined) touchEnabled = uis.TouchEnabled;
    let vx = 1280;
    let vy = 720;
    const [okCam, cam] = pcall(() => game.GetService("Workspace").CurrentCamera);
    if (okCam && cam !== undefined) {
      const v = cam.ViewportSize;
      vx = v.X;
      vy = v.Y;
    }
    this.isMobile = detectMobileDevice(touchEnabled, vx, vy);

    this.settings = createDefaultSettings(this.lang, this.isMobile);
    if (hooks !== undefined && hooks.getQuality !== undefined) {
      this.settings.quality = toQuality(hooks.getQuality());
    }
    this.funnel = decideFunnel(this.hasPlayedBefore);
    this.loading = new LoadingState();
    this.spectator = new SpectatorState();
    this.resync = new ResyncTracker();
    this.tutorial = new TutorialState(this.settings.showHints);
    this.goals = new SessionGoals();
    this.tally = createMatchTally();

    // ── ScreenGui + корень с UIScale (a11yTokens.uiScale) ──
    const gui = new Instance("ScreenGui");
    gui.Name = "MutangolArcadeHud";
    gui.ResetOnSpawn = false;
    gui.IgnoreGuiInset = true;
    gui.DisplayOrder = 10;
    const playerGui = player.WaitForChild("PlayerGui") as PlayerGui;
    gui.Parent = playerGui;
    this.gui = gui;
    const uiRoot = makeUiRoot(gui);
    this.root = uiRoot.root;
    this.scale = uiRoot.scale;
    this.scale.Scale = this.settings.uiScale;

    // ── HUD ──
    const sbTokens = UI_TOKENS.hudTokens.scoreboard;
    this.scoreboard = makePanel(this.root, {
      name: "Scoreboard",
      pos: new UDim2(0.5, 0, 0, UI_SAFE_TOP * 0.5 + sbTokens.heightPx * 0.5),
      size: UDim2.fromOffset(220, sbTokens.heightPx),
      bgHex: sbTokens.bg,
      transparency: 0.15,
      radiusName: "md",
      borderHex: UI_TOKENS.palette.border,
      anchor: new Vector2(0.5, 0.5),
    });
    this.scoreLabel = makeLabel(this.scoreboard, {
      name: "Score",
      text: "0 : 0",
      pos: new UDim2(0.5, 0, 0.5, 0),
      size: UDim2.fromOffset(150, sbTokens.heightPx - 4),
      scale: "xl",
      colorHex: sbTokens.fg,
    });
    this.scoreLabel.Font = UI_FONT_BOLD;
    this.scoreLabel.AnchorPoint = new Vector2(0.5, 0.5);

    this.clockLabel = makeLabel(this.root, {
      name: "Clock",
      text: "00:00",
      pos: new UDim2(0.5, 0, 0, UI_SAFE_TOP * 0.5 + sbTokens.heightPx + 12),
      size: UDim2.fromOffset(96, 18),
      scale: "sm",
      colorHex: UI_TOKENS.palette.textMuted,
    });
    this.halfLabel = makeLabel(this.root, {
      name: "Half",
      text: t(this.lang, "half.first"),
      pos: new UDim2(0, UI_SAFE_PAD + 48, 0, UI_SAFE_TOP * 0.5 + 14),
      size: UDim2.fromOffset(110, 20),
      scale: "sm",
      colorHex: UI_TOKENS.palette.textMuted,
    });

    // Стамина: кольцо по hudTokens.staminaRing.
    const stTokens = UI_TOKENS.hudTokens.staminaRing;
    const ring = makePanel(this.root, {
      name: "StaminaRing",
      pos: new UDim2(0, UI_SAFE_PAD, 0, UI_SAFE_TOP * 0.5 + 44),
      size: UDim2.fromOffset(stTokens.diameterPx, stTokens.diameterPx),
      bgHex: stTokens.colorOk,
      transparency: 0.1,
      radiusName: "pill",
    });
    this.staminaRing = ring;
    const ringHole = makePanel(ring, {
      name: "Hole",
      pos: new UDim2(0.5, 0, 0.5, 0),
      size: UDim2.fromOffset(stTokens.diameterPx - stTokens.thicknessPx * 2, stTokens.diameterPx - stTokens.thicknessPx * 2),
      bgHex: UI_TOKENS.palette.surface,
      transparency: 0.05,
      radiusName: "pill",
      anchor: new Vector2(0.5, 0.5),
    });
    const staminaFill = new Instance("Frame");
    staminaFill.Name = "Fill";
    staminaFill.Size = UDim2.fromScale(1, 1);
    staminaFill.Position = UDim2.fromScale(0.5, 1);
    staminaFill.AnchorPoint = new Vector2(0.5, 1);
    staminaFill.BackgroundColor3 = paletteColor("success");
    staminaFill.BackgroundTransparency = 0.25;
    staminaFill.BorderSizePixel = 0;
    staminaFill.Parent = ringHole;
    const sfCorner = new Instance("UICorner");
    sfCorner.CornerRadius = new UDim(1, 0);
    sfCorner.Parent = staminaFill;
    this.staminaFill = staminaFill;

    // Шкала заряда (safeCap / overcharge) по hudTokens.chargeBar.
    const cb = UI_TOKENS.hudTokens.chargeBar;
    const chargeBar = makePanel(this.root, {
      name: "ChargeBar",
      pos: new UDim2(0.5, 0, 1, -UI_SAFE_PAD - cb.heightPx - UI_TOKENS.spacing.scale["6"]),
      size: UDim2.fromOffset(cb.widthPx, cb.heightPx),
      bgHex: cb.trackColor,
      transparency: 0.1,
      radiusName: "sm",
      anchor: new Vector2(0.5, 1),
    });
    const chargeFill = new Instance("Frame");
    chargeFill.Name = "Fill";
    chargeFill.Size = UDim2.fromScale(0, 1);
    chargeFill.BackgroundColor3 = hexColor(cb.fillColor);
    chargeFill.BorderSizePixel = 0;
    chargeFill.Parent = chargeBar;
    const cfCorner = new Instance("UICorner");
    cfCorner.CornerRadius = new UDim(0, UI_TOKENS.spacing.radius.sm);
    cfCorner.Parent = chargeFill;
    this.chargeFill = chargeFill;
    this.chargeBarPanel = chargeBar;
    const chargeCap = new Instance("Frame");
    chargeCap.Name = "SafeCap";
    chargeCap.Size = UDim2.fromOffset(cb.markerWidthPx, cb.heightPx + 2);
    chargeCap.Position = UDim2.fromScale(0.85, 0.5);
    chargeCap.AnchorPoint = new Vector2(0.5, 0.5);
    chargeCap.BackgroundColor3 = hexColor(cb.safeCapZoneColor);
    chargeCap.BorderSizePixel = 0;
    chargeCap.Parent = chargeBar;
    this.chargeCap = chargeCap;

    // Верх-право: тактика, цель паса, кнопка настроек.
    this.tacticLabel = makeLabel(this.root, {
      name: "Tactic",
      text: "",
      pos: new UDim2(1, -(UI_SAFE_PAD + 100), 0, UI_SAFE_TOP * 0.5 + 16),
      size: UDim2.fromOffset(200, 20),
      scale: "sm",
      colorHex: UI_TOKENS.palette.text,
      alignment: Enum.TextXAlignment.Right,
    });
    this.tacticLabel.AnchorPoint = new Vector2(1, 0.5);
    this.passTargetLabel = makeLabel(this.root, {
      name: "PassTarget",
      text: "",
      pos: new UDim2(1, -(UI_SAFE_PAD + 100), 0, UI_SAFE_TOP * 0.5 + 38),
      size: UDim2.fromOffset(200, 20),
      scale: "sm",
      colorHex: UI_TOKENS.hudTokens.passTargetMarker.color,
      alignment: Enum.TextXAlignment.Right,
    });
    this.passTargetLabel.AnchorPoint = new Vector2(1, 0.5);
    this.passTargetLabel.Visible = false;

    this.settingsButton = makeButton(this.root, {
      name: "OpenSettings",
      text: t(this.lang, "settings.menuButton"),
      pos: new UDim2(1, -UI_SAFE_PAD, 0, UI_SAFE_TOP * 0.5 + 62),
      size: UDim2.fromOffset(110, 30),
      variant: "ghost",
      anchor: new Vector2(1, 0),
      scale: "xs",
    });
    this.settingsButton.MouseButton1Click.Connect(() => this.openSettings());

    this.bannerLabel = makeLabel(this.root, {
      name: "Banner",
      text: "",
      pos: UDim2.fromScale(0.5, 0.3),
      size: UDim2.fromOffset(420, UI_TOKENS.hudTokens.eventBanner.heightPx),
      scale: "xl",
      colorHex: UI_TOKENS.hudTokens.eventBanner.fg,
    });
    this.bannerLabel.Font = UI_FONT_BOLD;
    this.bannerLabel.TextStrokeTransparency = 0.2;
    this.bannerLabel.Visible = false;

    this.setPieceLabel = makeLabel(this.root, {
      name: "SetPiece",
      text: "",
      pos: UDim2.fromScale(0.5, 0.37),
      size: UDim2.fromOffset(240, 32),
      scale: "md",
      colorHex: UI_TOKENS.hudTokens.setPiecePanel.fg,
    });
    this.setPieceLabel.Visible = false;
    this.restartLabel = makeLabel(this.root, {
      name: "Restart",
      text: "",
      pos: UDim2.fromScale(0.5, 0.415),
      size: UDim2.fromOffset(300, 28),
      scale: "md",
      colorHex: UI_TOKENS.hudTokens.setPiecePanel.fg,
    });
    this.restartLabel.Visible = false;
    this.waitingLabel = makeLabel(this.root, {
      name: "Waiting",
      text: t(this.lang, "hud.waitingPlayers"),
      pos: UDim2.fromScale(0.5, 0.45),
      size: UDim2.fromOffset(320, 40),
      scale: "lg",
      colorHex: UI_TOKENS.palette.text,
    });

    // ── Цели сессии (сессионно) ──
    this.goalsPanel = makePanel(this.root, {
      name: "SessionGoals",
      pos: new UDim2(0, UI_SAFE_PAD, 0, UI_SAFE_TOP * 0.5 + 44 + stTokens.diameterPx + UI_TOKENS.spacing.scale["2"]),
      size: UDim2.fromOffset(280, 148),
      bgHex: UI_TOKENS.palette.surface,
      transparency: 0.15,
      radiusName: "md",
      borderHex: UI_TOKENS.palette.border,
    });
    this.goalsTitle = makeLabel(this.goalsPanel, {
      name: "Title",
      text: t(this.lang, "lobby.sessionGoalsTitle"),
      pos: new UDim2(0, 12, 0, 16),
      size: UDim2.fromOffset(200, 18),
      scale: "sm",
      colorHex: UI_TOKENS.palette.accent,
      alignment: Enum.TextXAlignment.Left,
    });
    this.goalsTitle.AnchorPoint = new Vector2(0, 0.5);
    for (let i = 0; i < UI_TOKENS.lobbyTokens.sessionGoals.count; i++) {
      const lbl = makeLabel(this.goalsPanel, {
        name: "Goal_" + tostring(i),
        text: "",
        pos: new UDim2(0, 12, 0, 40 + i * 22),
        size: UDim2.fromOffset(256, 18),
        scale: "xs",
        colorHex: UI_TOKENS.palette.text,
        alignment: Enum.TextXAlignment.Left,
      });
      lbl.AnchorPoint = new Vector2(0, 0.5);
      this.goalLabels.push(lbl);
    }
    this.goalsNextUnlock = makeLabel(this.goalsPanel, {
      name: "NextUnlock",
      text: "",
      pos: new UDim2(0, 12, 0, 112),
      size: UDim2.fromOffset(256, 18),
      scale: "xs",
      colorHex: UI_TOKENS.palette.textMuted,
      alignment: Enum.TextXAlignment.Left,
    });
    this.goalsNextUnlock.AnchorPoint = new Vector2(0, 0.5);
    this.goalsSessionNote = makeLabel(this.goalsPanel, {
      name: "SessionOnly",
      text: t(this.lang, "lobby.sessionOnly"),
      pos: new UDim2(0, 12, 0, 132),
      size: UDim2.fromOffset(256, 16),
      scale: "xs",
      colorHex: UI_TOKENS.palette.textMuted,
      alignment: Enum.TextXAlignment.Left,
    });
    this.goalsSessionNote.AnchorPoint = new Vector2(0, 0.5);

    // ── JIT-подсказка обучения + скип ──
    this.tutorialPanel = makePanel(this.root, {
      name: "TutorialHint",
      pos: new UDim2(0.5, 0, 0.78, 0),
      size: UDim2.fromOffset(380, 64),
      bgHex: UI_TOKENS.hudTokens.eventBanner.bg,
      transparency: 0.1,
      radiusName: "lg",
      borderHex: UI_TOKENS.palette.accent,
      anchor: new Vector2(0.5, 0.5),
    });
    this.tutorialPanel.Visible = false;
    this.tutorialLabel = makeLabel(this.tutorialPanel, {
      name: "HintText",
      text: "",
      pos: new UDim2(0, 20, 0.5, 0),
      size: UDim2.fromOffset(260, 48),
      scale: "md",
      colorHex: UI_TOKENS.palette.text,
      alignment: Enum.TextXAlignment.Left,
    });
    this.tutorialLabel.AnchorPoint = new Vector2(0, 0.5);
    this.tutorialSkipBtn = makeButton(this.tutorialPanel, {
      name: "Skip",
      text: t(this.lang, "tutorial.skip"),
      pos: new UDim2(1, -12, 0.5, 0),
      size: UDim2.fromOffset(110, 34),
      variant: "ghost",
      anchor: new Vector2(1, 0.5),
      scale: "xs",
    });
    this.tutorialSkipBtn.MouseButton1Click.Connect(() => {
      this.tutorial.skip();
      this.hideTutorialHint();
    });

    this.flexLabel = makeLabel(this.root, {
      name: "FlexReward",
      text: "",
      pos: UDim2.fromScale(0.5, 0.22),
      size: UDim2.fromOffset(440, 40),
      scale: "xl",
      colorHex: UI_TOKENS.palette.accent,
    });
    this.flexLabel.Font = UI_FONT_BOLD;
    this.flexLabel.TextStrokeTransparency = 0.25;
    this.flexLabel.Visible = false;

    this.mismatchPanel = makePanel(this.root, {
      name: "HudMismatchBanner",
      pos: new UDim2(0.5, 0, 0, UI_SAFE_TOP + 86),
      size: UDim2.fromOffset(480, 36),
      bgHex: UI_TOKENS.palette.warning,
      transparency: 0.05,
      radiusName: "md",
      anchor: new Vector2(0.5, 0),
    });
    this.mismatchPanel.Visible = false;
    this.mismatchLabel = makeLabel(this.mismatchPanel, {
      name: "Text",
      text: "",
      pos: new UDim2(0.5, 0, 0.5, 0),
      size: UDim2.fromOffset(460, 30),
      scale: "sm",
      colorHex: UI_TOKENS.palette.bg,
    });

    // ── Мобильные контролы + эхо ввода ──
    const wrappedHooks = this.makeControlHooks();
    this.controls = new UiMobileControls(this.root, wrappedHooks, this.sound, this.lang, this.isMobile);
    this.controls.setReducedEffects(this.settings.reducedEffects);

    // ── Overlay-экраны ──
    // Loading.
    this.loadingOverlay = makeOverlay(this.root, "LoadingOverlay", 0.02);
    this.loadingOverlay.ZIndex = 7;
    const loadPanel = makePanel(this.loadingOverlay, {
      name: "LoadingPanel",
      pos: UDim2.fromScale(0.5, 0.5),
      size: UDim2.fromOffset(500, 280),
      bgHex: UI_TOKENS.palette.surface,
      radiusName: "lg",
      borderHex: UI_TOKENS.palette.border,
      anchor: new Vector2(0.5, 0.5),
    });
    this.loadingTitle = makeLabel(loadPanel, {
      name: "Title",
      text: t(this.lang, "loading.title"),
      pos: new UDim2(0.5, 0, 0, 44),
      size: UDim2.fromOffset(440, 34),
      scale: "lg",
      colorHex: UI_TOKENS.palette.text,
    });
    this.loadingPercent = makeLabel(loadPanel, {
      name: "Percent",
      text: "",
      pos: new UDim2(0.5, 0, 0, 88),
      size: UDim2.fromOffset(200, 22),
      scale: "md",
      colorHex: UI_TOKENS.palette.accent,
    });
    const loadTrack = makePanel(loadPanel, {
      name: "ProgressTrack",
      pos: new UDim2(0.5, 0, 0, 118),
      size: UDim2.fromOffset(400, 14),
      bgHex: UI_TOKENS.palette.bg,
      radiusName: "pill",
      anchor: new Vector2(0.5, 0.5),
    });
    const loadingFill = new Instance("Frame");
    loadingFill.Name = "Fill";
    loadingFill.Size = UDim2.fromScale(0, 1);
    loadingFill.BackgroundColor3 = paletteColor("accent");
    loadingFill.BorderSizePixel = 0;
    loadingFill.Parent = loadTrack;
    const lfCorner = new Instance("UICorner");
    lfCorner.CornerRadius = new UDim(1, 0);
    lfCorner.Parent = loadingFill;
    this.loadingFill = loadingFill;
    this.loadingTip = makeLabel(loadPanel, {
      name: "Tip",
      text: "",
      pos: new UDim2(0.5, 0, 0, 160),
      size: UDim2.fromOffset(440, 44),
      scale: "sm",
      colorHex: UI_TOKENS.palette.textMuted,
    });
    this.loadingTimer = makeLabel(loadPanel, {
      name: "Timer",
      text: "",
      pos: new UDim2(0.5, 0, 0, 202),
      size: UDim2.fromOffset(300, 20),
      scale: "xs",
      colorHex: UI_TOKENS.palette.textMuted,
    });
    this.loadingCancelBtn = makeButton(loadPanel, {
      name: "Cancel",
      text: t(this.lang, "loading.cancel"),
      pos: new UDim2(0.5, 0, 0, 240),
      size: UDim2.fromOffset(180, UI_TOKENS.lobbyTokens.buttons.touchHeightPx),
      variant: "secondary",
      anchor: new Vector2(0.5, 0.5),
      scale: "md",
    });
    this.loadingCancelBtn.MouseButton1Click.Connect(() => {
      this.loading.cancel();
      this.loadingOverlay.Visible = false;
      this.goMenu();
    });

    // Меню (повторный вход → «Быстрый матч»).
    this.menuOverlay = makeOverlay(this.root, "MenuOverlay", 0.02);
    this.menuOverlay.ZIndex = 6;
    const menuPanel = makePanel(this.menuOverlay, {
      name: "MenuPanel",
      pos: UDim2.fromScale(0.5, 0.5),
      size: UDim2.fromOffset(560, 560),
      bgHex: UI_TOKENS.palette.surface,
      radiusName: "lg",
      borderHex: UI_TOKENS.palette.border,
      anchor: new Vector2(0.5, 0.5),
    });
    this.menuTitle = makeLabel(menuPanel, {
      name: "Title",
      text: t(this.lang, "lobby.title"),
      pos: new UDim2(0.5, 0, 0, 46),
      size: UDim2.fromOffset(480, 42),
      scale: "display",
      colorHex: UI_TOKENS.palette.text,
    });
    this.menuSubtitle = makeLabel(menuPanel, {
      name: "Subtitle",
      text: t(this.lang, "lobby.subtitle"),
      pos: new UDim2(0.5, 0, 0, 88),
      size: UDim2.fromOffset(480, 24),
      scale: "md",
      colorHex: UI_TOKENS.palette.textMuted,
    });
    this.menuQuickBtn = makeButton(menuPanel, {
      name: "QuickMatch",
      text: t(this.lang, UI_TOKENS.lobbyTokens.quickMatch.labelKey),
      pos: new UDim2(0.5, 0, 0, 136),
      size: UDim2.fromOffset(380, UI_TOKENS.lobbyTokens.buttons.touchHeightPx),
      variant: "primary",
      anchor: new Vector2(0.5, 0.5),
      scale: "lg",
    });
    this.menuQuickBtn.MouseButton1Click.Connect(() => this.startQuickMatch());
    this.menuCustomizeBtn = makeButton(menuPanel, {
      name: "Customize",
      text: t(this.lang, UI_TOKENS.lobbyTokens.lobbyOptional.labelKey),
      pos: new UDim2(0.5, 0, 0, 204),
      size: UDim2.fromOffset(380, UI_TOKENS.lobbyTokens.buttons.touchHeightPx),
      variant: "secondary",
      anchor: new Vector2(0.5, 0.5),
      scale: "md",
    });
    this.menuCustomizeBtn.MouseButton1Click.Connect(() => this.openLobby());
    this.menuSettingsBtn = makeButton(menuPanel, {
      name: "Settings",
      text: t(this.lang, "lobby.settings"),
      pos: new UDim2(0.5, 0, 0, 272),
      size: UDim2.fromOffset(380, UI_TOKENS.lobbyTokens.buttons.heightPx),
      variant: "secondary",
      anchor: new Vector2(0.5, 0.5),
      scale: "md",
    });
    this.menuSettingsBtn.MouseButton1Click.Connect(() => this.openSettings());
    this.menuTutorialBtn = makeButton(menuPanel, {
      name: "ReplayTutorial",
      text: t(this.lang, "lobby.tutorial"),
      pos: new UDim2(0.5, 0, 0, 328),
      size: UDim2.fromOffset(380, UI_TOKENS.lobbyTokens.buttons.heightPx),
      variant: "secondary",
      anchor: new Vector2(0.5, 0.5),
      scale: "md",
    });
    this.menuTutorialBtn.MouseButton1Click.Connect(() => this.repeatTutorial());
    this.menuSocialBtn = makeButton(menuPanel, {
      name: "InviteFriends",
      text: t(this.lang, "lobby.social.friends"),
      pos: new UDim2(0.5, 0, 0, 384),
      size: UDim2.fromOffset(380, UI_TOKENS.lobbyTokens.buttons.heightPx),
      variant: "ghost",
      anchor: new Vector2(0.5, 0.5),
      scale: "sm",
    });
    this.menuSocialBtn.MouseButton1Click.Connect(() => this.promptInvite());
    this.menuSocialNote = makeLabel(menuPanel, {
      name: "SocialNote",
      text: t(this.lang, "lobby.social.note"),
      pos: new UDim2(0.5, 0, 0, 428),
      size: UDim2.fromOffset(460, 20),
      scale: "xs",
      colorHex: UI_TOKENS.palette.textMuted,
    });

    // Лобби (опционально по «Настроить»: формат/режим/стадион).
    this.lobbyOverlay = makeOverlay(this.root, "LobbyOverlay", 0.1);
    this.lobbyOverlay.ZIndex = 8;
    const lobbyPanel = makePanel(this.lobbyOverlay, {
      name: "LobbyPanel",
      pos: UDim2.fromScale(0.5, 0.5),
      size: UDim2.fromOffset(460, 360),
      bgHex: UI_TOKENS.palette.surface,
      radiusName: "lg",
      borderHex: UI_TOKENS.palette.border,
      anchor: new Vector2(0.5, 0.5),
    });
    this.lobbyTitle = makeLabel(lobbyPanel, {
      name: "Title",
      text: t(this.lang, "lobby.customizeTitle"),
      pos: new UDim2(0.5, 0, 0, 34),
      size: UDim2.fromOffset(400, 30),
      scale: "lg",
      colorHex: UI_TOKENS.palette.text,
    });
    this.lobbyFormatLabel = makeLabel(lobbyPanel, {
      name: "FormatLabel",
      text: t(this.lang, "lobby.format"),
      pos: new UDim2(0, 30, 0, 90),
      size: UDim2.fromOffset(140, 24),
      scale: "md",
      colorHex: UI_TOKENS.palette.textMuted,
      alignment: Enum.TextXAlignment.Left,
    });
    this.lobbyFormatLabel.AnchorPoint = new Vector2(0, 0.5);
    this.lobbyFormatBtn = makeButton(lobbyPanel, {
      name: "FormatValue",
      text: t(this.lang, "lobby.format.3v3"),
      pos: new UDim2(0, 200, 0, 78),
      size: UDim2.fromOffset(220, 40),
      variant: "secondary",
      scale: "md",
    });
    this.lobbyFormatBtn.MouseButton1Click.Connect(() => this.cycleLobbyFormat());
    this.lobbyModeLabel = makeLabel(lobbyPanel, {
      name: "ModeLabel",
      text: t(this.lang, "lobby.mode"),
      pos: new UDim2(0, 30, 0, 146),
      size: UDim2.fromOffset(140, 24),
      scale: "md",
      colorHex: UI_TOKENS.palette.textMuted,
      alignment: Enum.TextXAlignment.Left,
    });
    this.lobbyModeLabel.AnchorPoint = new Vector2(0, 0.5);
    this.lobbyModeBtn = makeButton(lobbyPanel, {
      name: "ModeValue",
      text: t(this.lang, "lobby.mode.arcade"),
      pos: new UDim2(0, 200, 0, 134),
      size: UDim2.fromOffset(220, 40),
      variant: "secondary",
      scale: "md",
    });
    this.lobbyModeBtn.MouseButton1Click.Connect(() => this.cycleLobbyMode());
    this.lobbyStadiumLabel = makeLabel(lobbyPanel, {
      name: "Stadium",
      text: t(this.lang, "lobby.stadium") + ": " + t(this.lang, "lobby.stadium.default"),
      pos: new UDim2(0, 30, 0, 204),
      size: UDim2.fromOffset(390, 24),
      scale: "sm",
      colorHex: UI_TOKENS.palette.textMuted,
      alignment: Enum.TextXAlignment.Left,
    });
    this.lobbyStadiumLabel.AnchorPoint = new Vector2(0, 0.5);
    this.lobbyStartBtn = makeButton(lobbyPanel, {
      name: "Start",
      text: t(this.lang, "lobby.start"),
      pos: new UDim2(0.5, 0, 0, 268),
      size: UDim2.fromOffset(240, UI_TOKENS.lobbyTokens.buttons.touchHeightPx),
      variant: "primary",
      anchor: new Vector2(0.5, 0.5),
      scale: "md",
    });
    this.lobbyStartBtn.MouseButton1Click.Connect(() => this.startQuickMatch());
    this.lobbyBackBtn = makeButton(lobbyPanel, {
      name: "Back",
      text: t(this.lang, "lobby.cancel"),
      pos: new UDim2(0.5, 0, 0, 324),
      size: UDim2.fromOffset(180, UI_TOKENS.lobbyTokens.buttons.heightPx),
      variant: "ghost",
      anchor: new Vector2(0.5, 0.5),
      scale: "sm",
    });
    this.lobbyBackBtn.MouseButton1Click.Connect(() => {
      this.lobbyOverlay.Visible = false;
    });

    // Настройки (оверлей без паузы матча; blocksSnapshots = false).
    this.settingsOverlay = makeOverlay(this.root, "SettingsOverlay", 0.2);
    this.settingsOverlay.ZIndex = 9;
    const setPanel = makePanel(this.settingsOverlay, {
      name: "SettingsPanel",
      pos: UDim2.fromScale(0.5, 0.5),
      size: UDim2.fromOffset(620, 640),
      bgHex: UI_TOKENS.palette.surface,
      radiusName: "lg",
      borderHex: UI_TOKENS.palette.border,
      anchor: new Vector2(0.5, 0.5),
    });
    this.settingsTitle = makeLabel(setPanel, {
      name: "Title",
      text: t(this.lang, "settings.title"),
      pos: new UDim2(0.5, 0, 0, 28),
      size: UDim2.fromOffset(560, 30),
      scale: "lg",
      colorHex: UI_TOKENS.palette.text,
    });
    this.settingsNote = makeLabel(setPanel, {
      name: "OnlineNote",
      text: t(this.lang, "settings.onlineNote"),
      pos: new UDim2(0.5, 0, 0, 54),
      size: UDim2.fromOffset(560, 18),
      scale: "xs",
      colorHex: UI_TOKENS.palette.textMuted,
    });
    for (let i = 0; i < BUTTON_ROW_ORDER.size(); i++) {
      const key = BUTTON_ROW_ORDER[i];
      this.buildSettingsRow(setPanel, key, 76 + i * 42);
    }
    this.settingsReplayBtn = makeButton(setPanel, {
      name: "ReplayTutorial",
      text: t(this.lang, "settings.replayTutorial"),
      pos: new UDim2(0, 30, 0, 558),
      size: UDim2.fromOffset(240, 44),
      variant: "secondary",
      scale: "sm",
    });
    this.settingsReplayBtn.MouseButton1Click.Connect(() => this.repeatTutorial());
    this.settingsCloseBtn = makeButton(setPanel, {
      name: "Close",
      text: t(this.lang, "settings.back"),
      pos: new UDim2(1, -30, 0, 558),
      size: UDim2.fromOffset(220, 44),
      variant: "primary",
      anchor: new Vector2(1, 0),
      scale: "md",
    });
    this.settingsCloseBtn.MouseButton1Click.Connect(() => this.closeSettings());

    // Spectator (join-in-progress ≤3 с, кнопка «В игру»).
    this.spectatorOverlay = makeOverlay(this.root, "SpectatorOverlay", 0.25);
    this.spectatorOverlay.ZIndex = 6;
    const specPanel = makePanel(this.spectatorOverlay, {
      name: "SpectatorPanel",
      pos: UDim2.fromScale(0.5, 0.5),
      size: UDim2.fromOffset(460, 280),
      bgHex: UI_TOKENS.palette.surface,
      radiusName: "lg",
      borderHex: UI_TOKENS.palette.border,
      anchor: new Vector2(0.5, 0.5),
    });
    this.spectatorTitle = makeLabel(specPanel, {
      name: "Title",
      text: t(this.lang, "spectator.title"),
      pos: new UDim2(0.5, 0, 0, 44),
      size: UDim2.fromOffset(400, 32),
      scale: "lg",
      colorHex: UI_TOKENS.palette.text,
    });
    this.spectatorWait = makeLabel(specPanel, {
      name: "Wait",
      text: t(this.lang, "spectator.waiting"),
      pos: new UDim2(0.5, 0, 0, 96),
      size: UDim2.fromOffset(400, 26),
      scale: "md",
      colorHex: UI_TOKENS.palette.textMuted,
    });
    this.spectatorCountdown = makeLabel(specPanel, {
      name: "Countdown",
      text: "",
      pos: new UDim2(0.5, 0, 0, 134),
      size: UDim2.fromOffset(400, 22),
      scale: "sm",
      colorHex: UI_TOKENS.palette.accent,
    });
    this.spectatorJoinBtn = makeButton(specPanel, {
      name: "JoinNow",
      text: t(this.lang, UI_TOKENS.lobbyTokens.joinInProgress.enterLabelKey),
      pos: new UDim2(0.5, 0, 0, 206),
      size: UDim2.fromOffset(260, UI_TOKENS.lobbyTokens.buttons.touchHeightPx),
      variant: "primary",
      anchor: new Vector2(0.5, 0.5),
      scale: "lg",
    });
    this.spectatorJoinBtn.MouseButton1Click.Connect(() => {
      this.spectator.joinNow();
      this.spectatorOverlay.Visible = false;
      this.controls.setVisible(true);
      this.requestResync();
    });

    // Resync / reconnect (понятная причина + путь назад).
    this.resyncOverlay = makeOverlay(this.root, "ResyncOverlay", 0.12);
    this.resyncOverlay.ZIndex = 8;
    const rsPanel = makePanel(this.resyncOverlay, {
      name: "ResyncPanel",
      pos: UDim2.fromScale(0.5, 0.5),
      size: UDim2.fromOffset(480, 300),
      bgHex: UI_TOKENS.palette.surface,
      radiusName: "lg",
      borderHex: UI_TOKENS.palette.border,
      anchor: new Vector2(0.5, 0.5),
    });
    this.resyncTitle = makeLabel(rsPanel, {
      name: "Title",
      text: t(this.lang, "resync.title"),
      pos: new UDim2(0.5, 0, 0, 44),
      size: UDim2.fromOffset(420, 32),
      scale: "lg",
      colorHex: UI_TOKENS.palette.text,
    });
    this.resyncReason = makeLabel(rsPanel, {
      name: "Reason",
      text: "",
      pos: new UDim2(0.5, 0, 0, 102),
      size: UDim2.fromOffset(420, 48),
      scale: "md",
      colorHex: UI_TOKENS.palette.warning,
    });
    this.resyncWaiting = makeLabel(rsPanel, {
      name: "Waiting",
      text: t(this.lang, "resync.waiting"),
      pos: new UDim2(0.5, 0, 0, 148),
      size: UDim2.fromOffset(420, 20),
      scale: "sm",
      colorHex: UI_TOKENS.palette.textMuted,
    });
    this.resyncRetryBtn = makeButton(rsPanel, {
      name: "Retry",
      text: t(this.lang, "resync.retry"),
      pos: new UDim2(0, 28, 0, 226),
      size: UDim2.fromOffset(190, 48),
      variant: "primary",
      scale: "md",
    });
    this.resyncRetryBtn.MouseButton1Click.Connect(() => this.onResyncRetry());
    this.resyncBackBtn = makeButton(rsPanel, {
      name: "BackToMenu",
      text: t(this.lang, "resync.backToMenu"),
      pos: new UDim2(1, -28, 0, 226),
      size: UDim2.fromOffset(190, 48),
      variant: "secondary",
      anchor: new Vector2(1, 0),
      scale: "md",
    });
    this.resyncBackBtn.MouseButton1Click.Connect(() => {
      this.resync.clear();
      this.resyncOverlay.Visible = false;
      this.loading.stop();
      this.goMenu();
    });

    // Экран результата (счёт, MVP/статистика, «Ещё матч»/«В меню», карточка удара TBD, XP P1).
    this.resultOverlay = makeOverlay(this.root, "ResultOverlay", 0.08);
    this.resultOverlay.ZIndex = 7;
    const resPanel = makePanel(this.resultOverlay, {
      name: "ResultPanel",
      pos: UDim2.fromScale(0.5, 0.5),
      size: UDim2.fromOffset(540, 620),
      bgHex: UI_TOKENS.palette.surface,
      radiusName: "lg",
      borderHex: UI_TOKENS.palette.border,
      anchor: new Vector2(0.5, 0.5),
    });
    this.resultTitle = makeLabel(resPanel, {
      name: "Title",
      text: t(this.lang, "result.title"),
      pos: new UDim2(0.5, 0, 0, 32),
      size: UDim2.fromOffset(480, 26),
      scale: "md",
      colorHex: UI_TOKENS.palette.textMuted,
    });
    this.resultOutcome = makeLabel(resPanel, {
      name: "Outcome",
      text: "",
      pos: new UDim2(0.5, 0, 0, 70),
      size: UDim2.fromOffset(480, 38),
      scale: "xl",
      colorHex: UI_TOKENS.palette.accent,
    });
    this.resultScore = makeLabel(resPanel, {
      name: "Score",
      text: "0 : 0",
      pos: new UDim2(0.5, 0, 0, 120),
      size: UDim2.fromOffset(480, 48),
      scale: "display",
      colorHex: UI_TOKENS.palette.text,
    });
    this.resultMvp = makeLabel(resPanel, {
      name: "Mvp",
      text: "",
      pos: new UDim2(0.5, 0, 0, 166),
      size: UDim2.fromOffset(480, 22),
      scale: "md",
      colorHex: UI_TOKENS.palette.warning,
    });
    for (let i = 0; i < 5; i++) {
      const line = makeLabel(resPanel, {
        name: "Stat_" + tostring(i),
        text: "",
        pos: new UDim2(0.5, 0, 0, 202 + i * 26),
        size: UDim2.fromOffset(460, 22),
        scale: "sm",
        colorHex: UI_TOKENS.palette.text,
      });
      this.resultStatLines.push(line);
    }
    this.resultFirstGoal = makeLabel(resPanel, {
      name: "FirstGoalFlex",
      text: t(this.lang, "result.firstGoalFlex"),
      pos: new UDim2(0.5, 0, 0, 344),
      size: UDim2.fromOffset(480, 26),
      scale: "md",
      colorHex: UI_TOKENS.palette.accent,
    });
    this.resultShotCard = makeLabel(resPanel, {
      name: "ShotCard",
      text: t(this.lang, "result.shotCard"),
      pos: new UDim2(0.5, 0, 0, 382),
      size: UDim2.fromOffset(480, 22),
      scale: "sm",
      colorHex: UI_TOKENS.palette.textMuted,
    });
    this.resultXp = makeLabel(resPanel, {
      name: "XpPlaceholder",
      text: t(this.lang, "result.xp"),
      pos: new UDim2(0.5, 0, 0, 412),
      size: UDim2.fromOffset(480, 22),
      scale: "sm",
      colorHex: UI_TOKENS.palette.textMuted,
    });
    this.resultAgainBtn = makeButton(resPanel, {
      name: "PlayAgain",
      text: t(this.lang, "result.again"),
      pos: new UDim2(0, 28, 0, 540),
      size: UDim2.fromOffset(230, UI_TOKENS.lobbyTokens.buttons.touchHeightPx),
      variant: "primary",
      scale: "md",
    });
    this.resultAgainBtn.MouseButton1Click.Connect(() => this.playAgain());
    this.resultMenuBtn = makeButton(resPanel, {
      name: "ToMenu",
      text: t(this.lang, "result.toMenu"),
      pos: new UDim2(1, -28, 0, 540),
      size: UDim2.fromOffset(230, UI_TOKENS.lobbyTokens.buttons.touchHeightPx),
      variant: "secondary",
      anchor: new Vector2(1, 0),
      scale: "md",
    });
    this.resultMenuBtn.MouseButton1Click.Connect(() => this.goMenu());

    // Звук — применить сессионные настройки.
    this.applySoundSettings();
    this.refreshSettings();
    this.refreshGoals();
    this.refreshTutorialButton();
    this.refreshLoadingView();
    this.refreshMenu();

    // Воронка: первый запуск → сразу матч 3v3 (loading до первого снапшота), повторный → меню.
    this.goalsPanel.Visible = false;
    this.controls.setVisible(false);
    this.hideHudForMenu(true);
    if (this.funnel.directToMatch) {
      this.startLoadingDirect();
    } else {
      this.goMenu();
    }

    const runService = game.GetService("RunService");
    this.runConnection = runService.RenderStepped.Connect((dt) => {
      this.onTick(dt);
    });
  }

  // ───────────────────────────── Вспомогательные UI-функции ─────────────────────────────

  private hintTextForButton(button: ArcadeButton, hints: readonly ArcadeHint[]): string | undefined {
    for (let i = 0; i < hints.size(); i++) {
      const h = hints[i];
      if (h.button === button) return this.lang === "ru" ? h.ru : h.en;
    }
    return undefined;
  }

  private makeControlHooks(): {
    onStick?: (x: number, z: number) => void;
    onButtonDown?: (button: ArcadeButton) => void;
    onButtonUp?: (button: ArcadeButton) => void;
    onSwipe?: (dx: number, dz: number) => void;
  } {
    const ext = this.hooks;
    return {
      onStick: (x: number, z: number) => {
        if (ext !== undefined && ext.onStick !== undefined) ext.onStick(x, z);
        if (x !== 0 || z !== 0) this.onTutorialAction("move");
      },
      onButtonDown: (button: ArcadeButton) => {
        if (ext !== undefined && ext.onButtonDown !== undefined) ext.onButtonDown(button);
        if (button === "A") this.onTutorialAction("pass");
        else if (button === "B") this.onTutorialAction("shoot");
        else if (button === "X") this.onTutorialAction("tackle");
      },
      onButtonUp: (button: ArcadeButton) => {
        if (ext !== undefined && ext.onButtonUp !== undefined) ext.onButtonUp(button);
      },
      onSwipe: (dx: number, dz: number) => {
        if (ext !== undefined && ext.onSwipe !== undefined) ext.onSwipe(dx, dz);
      },
    };
  }

  private onTutorialAction(step: string): void {
    const now = os.clock();
    this.tutorial.notifyAction(step, now);
    if (this.tutorialPanelActive) {
      const hint = this.tutorial.activeHint(now);
      if (hint === undefined) this.hideTutorialHint();
    }
  }

  private settingLabelKey(key: string): string {
    if (key === "master") return "settings.master";
    if (key === "music") return "settings.music";
    if (key === "sfx") return "settings.sfx";
    if (key === "mute") return "settings.mute";
    if (key === "quality") return "settings.quality";
    if (key === "uiScale") return "settings.uiScale";
    if (key === "colorBlind") return "settings.colorBlind";
    if (key === "cameraShake") return "settings.cameraShake";
    if (key === "showHints") return "settings.showHints";
    if (key === "language") return "settings.language";
    return "settings.reducedEffects";
  }

  private buildSettingsRow(panel: Instance, key: string, y: number): void {
    const labelKey = this.settingLabelKey(key);
    const lbl = makeLabel(panel, {
      name: "Lbl_" + key,
      text: t(this.lang, labelKey),
      pos: UDim2.fromOffset(160, y + 16),
      size: UDim2.fromOffset(290, 28),
      scale: "sm",
      colorHex: UI_TOKENS.palette.text,
      alignment: Enum.TextXAlignment.Left,
    });
    const isStep = key === "master" || key === "music" || key === "sfx" || key === "uiScale";
    let minus: TextButton | undefined = undefined;
    let plus: TextButton | undefined = undefined;
    let value: TextButton;
    if (isStep) {
      minus = makeButton(panel, {
        name: "Minus_" + key,
        text: t(this.lang, "common.minus"),
        pos: UDim2.fromOffset(318, y),
        size: UDim2.fromOffset(44, 34),
        variant: "secondary",
        scale: "md",
      });
      value = makeButton(panel, {
        name: "Val_" + key,
        text: "",
        pos: UDim2.fromOffset(366, y),
        size: UDim2.fromOffset(120, 34),
        variant: "ghost",
        scale: "sm",
      });
      plus = makeButton(panel, {
        name: "Plus_" + key,
        text: t(this.lang, "common.plus"),
        pos: UDim2.fromOffset(490, y),
        size: UDim2.fromOffset(44, 34),
        variant: "secondary",
        scale: "md",
      });
      minus.MouseButton1Click.Connect(() => this.adjustSetting(key, -1));
      plus.MouseButton1Click.Connect(() => this.adjustSetting(key, 1));
      value.MouseButton1Click.Connect(() => this.adjustSetting(key, 1));
    } else {
      value = makeButton(panel, {
        name: "Val_" + key,
        text: "",
        pos: UDim2.fromOffset(318, y),
        size: UDim2.fromOffset(240, 34),
        variant: "secondary",
        scale: "sm",
      });
      value.MouseButton1Click.Connect(() => this.toggleSetting(key));
    }
    this.settingsRows[key] = { label: lbl, value, minus, plus, labelKey };
  }

  private refreshSettings(): void {
    const keys = objectKeys(this.settingsRows);
    for (let i = 0; i < keys.size(); i++) {
      const key = keys[i];
      const row = this.settingsRows[key];
      row.label.Text = t(this.lang, row.labelKey);
      row.value.Text = this.settingValueText(key);
      if (row.minus !== undefined) row.minus.Text = t(this.lang, "common.minus");
      if (row.plus !== undefined) row.plus.Text = t(this.lang, "common.plus");
    }
    this.settingsTitle.Text = t(this.lang, "settings.title");
    this.settingsNote.Text = t(this.lang, "settings.onlineNote");
    this.settingsReplayBtn.Text = t(this.lang, "settings.replayTutorial");
    this.settingsCloseBtn.Text = t(this.lang, "settings.back");
  }

  private settingValueText(key: string): string {
    if (key === "master") return tostring(math.floor(this.settings.masterVolume * 100 + 0.5)) + "%";
    if (key === "music") return tostring(math.floor(this.settings.musicVolume * 100 + 0.5)) + "%";
    if (key === "sfx") return tostring(math.floor(this.settings.sfxVolume * 100 + 0.5)) + "%";
    if (key === "uiScale") return tostring(math.floor(this.settings.uiScale * 100 + 0.5)) + "%";
    if (key === "mute") return t(this.lang, this.settings.muted ? "common.on" : "common.off");
    if (key === "quality") return t(this.lang, "settings.quality." + this.settings.quality);
    if (key === "colorBlind") return t(this.lang, "settings.colorBlind." + this.settings.colorBlind);
    if (key === "cameraShake") return t(this.lang, this.settings.cameraShake ? "common.on" : "common.off");
    if (key === "showHints") return t(this.lang, this.settings.showHints ? "common.on" : "common.off");
    if (key === "language") return t(this.lang, "settings.language." + this.settings.lang);
    return t(this.lang, this.settings.reducedEffects ? "common.on" : "common.off");
  }

  private adjustSetting(key: string, dir: number): void {
    const step = defaultVolumeStep();
    if (key === "master") {
      this.settings.masterVolume = clampVolume(stepVolume(this.settings.masterVolume, dir));
      this.applySoundSettings();
    } else if (key === "music") {
      this.settings.musicVolume = clampVolume(stepVolume(this.settings.musicVolume, dir));
      this.applySoundSettings();
    } else if (key === "sfx") {
      this.settings.sfxVolume = clampVolume(stepVolume(this.settings.sfxVolume, dir));
      this.applySoundSettings();
    } else if (key === "uiScale") {
      this.settings.uiScale = stepUiScale(this.settings.uiScale, dir);
      this.scale.Scale = clampUiScale(this.settings.uiScale);
    }
    void step;
    this.refreshSettings();
  }

  private toggleSetting(key: string): void {
    if (key === "mute") {
      this.settings.muted = !this.settings.muted;
      this.applySoundSettings();
    } else if (key === "quality") {
      const q: UiQuality = nextQuality(this.settings.quality);
      setQuality(this.settings, q);
      if (this.hooks !== undefined && this.hooks.onQualityChange !== undefined) this.hooks.onQualityChange(q);
    } else if (key === "colorBlind") {
      this.settings.colorBlind = nextColorBlind(this.settings.colorBlind);
      this.restyleMarkers();
    } else if (key === "cameraShake") {
      this.settings.cameraShake = !this.settings.cameraShake;
    } else if (key === "showHints") {
      this.settings.showHints = !this.settings.showHints;
      this.tutorial.setEnabled(this.settings.showHints);
      if (!this.settings.showHints) this.hideTutorialHint();
    } else if (key === "language") {
      this.settings.lang = this.settings.lang === "ru" ? "en" : "ru";
      this.lang = this.settings.lang;
      this.applyLocale();
    } else if (key === "reducedEffects") {
      this.settings.reducedEffects = !this.settings.reducedEffects;
      this.controls.setReducedEffects(this.settings.reducedEffects);
      if (this.settings.reducedEffects) this.settings.cameraShake = false;
    }
    this.refreshSettings();
  }

  private applySoundSettings(): void {
    this.sound.setVolumes(this.settings.masterVolume, this.settings.musicVolume, this.settings.sfxVolume, this.settings.muted);
  }

  private refreshMenu(): void {
    this.menuTitle.Text = t(this.lang, "lobby.title");
    this.menuSubtitle.Text = t(this.lang, "lobby.subtitle");
    this.menuQuickBtn.Text = t(this.lang, UI_TOKENS.lobbyTokens.quickMatch.labelKey);
    this.menuCustomizeBtn.Text = t(this.lang, UI_TOKENS.lobbyTokens.lobbyOptional.labelKey);
    this.menuSettingsBtn.Text = t(this.lang, "lobby.settings");
    this.menuTutorialBtn.Text = t(this.lang, "lobby.tutorial");
    this.menuSocialBtn.Text = t(this.lang, "lobby.social.friends");
    this.menuSocialNote.Text = t(this.lang, "lobby.social.note");
    this.lobbyTitle.Text = t(this.lang, "lobby.customizeTitle");
    this.lobbyFormatLabel.Text = t(this.lang, "lobby.format");
    this.lobbyModeLabel.Text = t(this.lang, "lobby.mode");
    this.lobbyStadiumLabel.Text = t(this.lang, "lobby.stadium") + ": " + t(this.lang, "lobby.stadium.default");
    this.lobbyStartBtn.Text = t(this.lang, "lobby.start");
    this.lobbyBackBtn.Text = t(this.lang, "lobby.cancel");
    this.refreshLobbyButtons();
    this.settingsButton.Text = t(this.lang, "settings.menuButton");
  }

  private refreshLobbyButtons(): void {
    const formats = UI_TOKENS.lobbyTokens.lobbyOptional.formats;
    const modes = UI_TOKENS.lobbyTokens.lobbyOptional.modes;
    if (this.lobbyFormatIdx >= formats.size()) this.lobbyFormatIdx = 0;
    if (this.lobbyModeIdx >= modes.size()) this.lobbyModeIdx = 0;
    const fmt = formats[this.lobbyFormatIdx];
    const mode = modes[this.lobbyModeIdx];
    this.lobbyFormatBtn.Text = t(this.lang, "lobby.format." + fmt);
    this.lobbyModeBtn.Text = t(this.lang, "lobby.mode." + mode);
  }

  private refreshLoadingView(): void {
    const v = this.loading.view();
    this.loadingTitle.Text = t(this.lang, "loading.title");
    this.loadingPercent.Text = tFormat(this.lang, "loading.progress", "p", tostring(v.percent));
    this.loadingFill.Size = UDim2.fromScale(math.clamp(v.progress, 0, 1), 1);
    this.loadingTip.Text = t(this.lang, "loading.tip") + ": " + t(this.lang, v.tipKey);
    this.loadingTimer.Text = tFormat(this.lang, "loading.timer", "s", tostring(math.ceil(v.remainingS)));
    this.loadingCancelBtn.Text = t(this.lang, "loading.cancel");
  }

  private refreshGoals(): void {
    this.goalsTitle.Text = t(this.lang, "lobby.sessionGoalsTitle");
    const list = this.goals.goals();
    for (let i = 0; i < this.goalLabels.size(); i++) {
      if (i < list.size()) {
        const g = list[i];
        const mark = g.done ? "[x] " : "[ ] ";
        const suffix = g.done ? " " + t(this.lang, "lobby.goalDone") : "";
        this.goalLabels[i].Text = mark + t(this.lang, g.labelKey) + suffix;
        this.goalLabels[i].TextColor3 = g.done ? paletteColor("accent") : hexColor(UI_TOKENS.palette.text);
      } else {
        this.goalLabels[i].Text = "";
      }
    }
    const nextKey = this.goals.nextUnlockKey();
    this.goalsNextUnlock.Text = nextKey !== undefined ? tFormat(this.lang, "lobby.nextUnlock", "item", t(this.lang, nextKey)) : "";
    this.goalsSessionNote.Text = t(this.lang, "lobby.sessionOnly");
  }

  private refreshTutorialButton(): void {
    this.tutorialSkipBtn.Text = t(this.lang, "tutorial.skip");
  }

  private refreshSpectator(): void {
    this.spectatorTitle.Text = t(this.lang, "spectator.title");
    this.spectatorWait.Text = this.spectator.isNoSlot() ? t(this.lang, "spectator.noSlot") : t(this.lang, "spectator.waiting");
    this.spectatorCountdown.Text = this.spectator.isNoSlot()
      ? ""
      : tFormat(this.lang, "spectator.auto", "s", tostring(math.ceil(this.spectator.remainingS())));
    this.spectatorJoinBtn.Text = t(this.lang, UI_TOKENS.lobbyTokens.joinInProgress.enterLabelKey);
    this.spectatorJoinBtn.Visible = this.spectator.canJoin();
  }

  private refreshResync(): void {
    if (!this.resyncOverlay.Visible) return;
    const active = this.resync.active(os.clock());
    this.resyncTitle.Text = t(this.lang, "resync.title");
    if (active === undefined) {
      this.resyncReason.Text = t(this.lang, "resync.reason.timeout");
    } else {
      this.resyncReason.Text = t(this.lang, active.reasonKey);
    }
    this.resyncWaiting.Text = t(this.lang, "resync.waiting");
    this.resyncRetryBtn.Text = t(this.lang, "resync.retry");
    this.resyncBackBtn.Text = t(this.lang, "resync.backToMenu");
  }

  private refreshResult(): void {
    this.resultTitle.Text = t(this.lang, "result.title");
    this.resultFirstGoal.Text = t(this.lang, "result.firstGoalFlex");
    this.resultShotCard.Text = t(this.lang, "result.shotCard");
    this.resultXp.Text = t(this.lang, "result.xp");
    this.resultAgainBtn.Text = t(this.lang, "result.again");
    this.resultMenuBtn.Text = t(this.lang, "result.toMenu");
  }

  private applyLocale(): void {
    this.controls.setLang(this.lang);
    this.refreshMenu();
    this.refreshSettings();
    this.refreshLoadingView();
    this.refreshGoals();
    this.refreshTutorialButton();
    this.refreshSpectator();
    this.refreshResync();
    this.refreshResult();
    this.halfLabel.Text = t(this.lang, this.halfLabel.Text === t("en", "half.second") || this.halfLabel.Text === t("ru", "half.second") ? "half.second" : "half.first");
    this.waitingLabel.Text = t(this.lang, "hud.waitingPlayers");
    if (this.lastMismatch !== undefined && !this.lastMismatch.ok) {
      this.mismatchLabel.Text = tFormatMany(this.lang, hudMismatchBannerKey(), {
        expected: this.lastMismatch.expected,
        actual: this.lastMismatch.actual,
      });
    }
  }

  // ───────────────────────────── Переходы экранов ─────────────────────────────

  private promptInvite(): void {
    const [okSvc, svc] = pcall(() => game.GetService("SocialService"));
    if (!okSvc || svc === undefined) return;
    pcall(() => svc.PromptGameInvite(this.player));
  }

  private hideHudForMenu(hide: boolean): void {
    this.scoreboard.Visible = !hide;
    this.scoreLabel.Visible = !hide;
    this.clockLabel.Visible = !hide;
    this.halfLabel.Visible = !hide;
    this.staminaRing.Visible = !hide;
    this.chargeBarPanel.Visible = !hide;
    this.passTargetLabel.Visible = false;
    this.tacticLabel.Visible = !hide;
    this.bannerLabel.Visible = false;
    this.setPieceLabel.Visible = false;
    this.restartLabel.Visible = false;
    this.waitingLabel.Visible = false;
    this.goalsPanel.Visible = !hide;
  }

  private showMatchHud(): void {
    this.loadingOverlay.Visible = false;
    this.menuOverlay.Visible = false;
    this.lobbyOverlay.Visible = false;
    this.resultOverlay.Visible = false;
    this.spectatorOverlay.Visible = false;
    this.resyncOverlay.Visible = false;
    this.inMatchHud = true;
    this.hideHudForMenu(false);
    this.goalsPanel.Visible = true;
    this.controls.setVisible(true);
  }

  private startLoadingDirect(): void {
    this.loading.start();
    this.loadingOverlay.Visible = true;
    this.menuOverlay.Visible = false;
    this.lobbyOverlay.Visible = false;
    this.resultOverlay.Visible = false;
    this.settingsOverlay.Visible = false;
    this.spectatorOverlay.Visible = false;
    this.resyncOverlay.Visible = false;
    this.inMatchHud = false;
    this.controls.setVisible(false);
    this.hideHudForMenu(true);
    this.goalsPanel.Visible = false;
    this.refreshLoadingView();
  }

  private startQuickMatch(): void {
    // Демо (спеки A/C): токены лобби modes ["arcade","sim"] → серверные "A"/"C".
    const mode = this.lobbyModeIdx === 1 ? "C" : "A";
    const formats = UI_TOKENS.lobbyTokens.lobbyOptional.formats;
    const fmt = formats[this.lobbyFormatIdx];
    // 11v11 заморожен (SPEC §12): на сервере normalizeArcadeFormatId всё равно вернёт 3v3.
    const formatId = fmt === "5v5" ? "5v5" : "3v3";
    this.hooks?.onSelectMode?.(mode, formatId);
    this.lobbyOverlay.Visible = false;
    this.menuOverlay.Visible = false;
    this.settingsOverlay.Visible = false;
    this.resetMatchState();
    this.startLoadingDirect();
  }

  private resetMatchState(): void {
    this.goals.reset();
    this.tally.goals = 0;
    this.tally.shots = 0;
    this.tally.passes = 0;
    this.tally.tackles = 0;
    this.tally.saves = 0;
    this.tally.mvpId = undefined;
    this.tutorial.repeat(os.clock());
    this.tutorial.setEnabled(this.settings.showHints);
    this.refreshGoals();
    this.hideTutorialHint();
    this.resultGoalShown = false;
    this.flexUntil = 0;
    this.flexLabel.Visible = false;
  }

  private goMenu(): void {
    this.hasPlayedBefore = true;
    this.loading.stop();
    this.loadingOverlay.Visible = false;
    this.lobbyOverlay.Visible = false;
    this.resultOverlay.Visible = false;
    this.spectatorOverlay.Visible = false;
    this.resyncOverlay.Visible = false;
    this.inMatchHud = false;
    this.controls.setVisible(false);
    this.hideHudForMenu(true);
    this.goalsPanel.Visible = true;
    this.menuOverlay.Visible = true;
    this.refreshMenu();
    this.refreshGoals();
  }

  private openLobby(): void {
    this.lobbyOverlay.Visible = true;
    this.refreshLobbyButtons();
  }

  private cycleLobbyFormat(): void {
    const formats = UI_TOKENS.lobbyTokens.lobbyOptional.formats;
    // Демо: 11v11 заморожен (SPEC §12) — цикл только по 3v3/5v5.
    for (let guard = 0; guard < formats.size(); guard++) {
      this.lobbyFormatIdx = (this.lobbyFormatIdx + 1) % formats.size();
      const f = formats[this.lobbyFormatIdx];
      if (f === "3v3" || f === "5v5") break;
    }
    this.refreshLobbyButtons();
  }

  private cycleLobbyMode(): void {
    const modes = UI_TOKENS.lobbyTokens.lobbyOptional.modes;
    this.lobbyModeIdx = (this.lobbyModeIdx + 1) % modes.size();
    this.refreshLobbyButtons();
  }

  private openSettings(): void {
    this.openingSettings = true;
    this.settingsOverlay.Visible = true;
    this.refreshSettings();
  }

  private closeSettings(): void {
    this.openingSettings = false;
    this.settingsOverlay.Visible = false;
  }

  private repeatTutorial(): void {
    this.settings.showHints = true;
    this.tutorial.repeat(os.clock());
    this.tutorial.setEnabled(true);
    this.hideTutorialHint();
    this.refreshSettings();
    if (this.menuOverlay.Visible || this.loadingOverlay.Visible) {
      this.startQuickMatch();
    }
  }

  // ───────────────────────────── Loading / Resync ─────────────────────────────

  private showResync(reason: ResyncReason, persistent: boolean, fromLoading: boolean): void {
    this.resync.trigger(reason, os.clock(), persistent);
    this.resyncFromLoading = fromLoading;
    this.resyncOverlay.Visible = true;
    this.refreshResync();
  }

  private onResyncRetry(): void {
    this.resync.clear();
    this.resyncOverlay.Visible = false;
    if (this.resyncFromLoading) {
      this.resyncFromLoading = false;
      this.loading.start();
      this.loadingOverlay.Visible = true;
      this.refreshLoadingView();
    } else {
      this.requestResync();
    }
    if (this.inMatchHud) this.controls.setVisible(true);
  }

  private requestResync(): void {
    pcall(() => {
      const rs = game.GetService("ReplicatedStorage");
      const folder = rs.FindFirstChild("MutangolRemotes");
      if (folder === undefined) return;
      const remote = folder.FindFirstChild("resync");
      if (remote === undefined) return;
      (remote as RemoteEvent).FireServer();
    });
  }

  /** Сброс ресинк-состояния при новом матче/эпохе (1.2): трекер и оверлей погашены. */
  resetResyncTracking(): void {
    this.resync.reset();
    this.resyncFromLoading = false;
    this.resyncOverlay.Visible = false;
  }

  /** Статус наблюдателя (1.11): нет слота → update() покажет spectator-оверлей; контролы сняты. */
  setObserver(isObserver: boolean): void {
    if (isObserver === this.observerMode) return;
    this.observerMode = isObserver;
    if (isObserver) this.controls.setVisible(false);
  }

  // ───────────────────────────── Обучение / Goals / Result ─────────────────────────────

  private showTutorialHint(step: string, nowSec: number): void {
    if (!this.settings.showHints) return;
    const hint = this.tutorial.trigger(step, nowSec);
    if (hint === undefined) return;
    this.tutorialLabel.Text = t(this.lang, hint.labelKey) + "  (" + tFormatMany(this.lang, "tutorial.step", { n: tostring(hint.index), total: tostring(hint.total) }) + ")";
    this.tutorialPanel.Visible = true;
    this.tutorialPanelActive = true;
    this.refreshTutorialButton();
  }

  private hideTutorialHint(): void {
    this.tutorialPanel.Visible = false;
    this.tutorialPanelActive = false;
  }

  private onGoalCompleted(completed: string[]): void {
    if (completed.size() === 0) return;
    const id = completed[0];
    const text = tFormat(this.lang, "lobby.flexReward", "goal", t(this.lang, "lobby.goal." + id));
    this.flexLabel.Text = text;
    this.flexLabel.Visible = true;
    this.flexUntil = os.clock() + FLEX_SHOW_S;
    this.refreshGoals();
  }

  private openResult(snapshot: MatchSnapshot): void {
    if (this.resultOverlay.Visible) return;
    this.inMatchHud = false;
    this.controls.setVisible(false);
    this.spectatorOverlay.Visible = false;
    this.hideTutorialHint();
    this.resultOverlay.Visible = true;
    this.resultTitle.Text = t(this.lang, "result.title");
    this.resultScore.Text = tostring(snapshot.score[0]) + " : " + tostring(snapshot.score[1]);
    const my = this.teamId === 1 ? snapshot.score[1] : snapshot.score[0];
    const opp = this.teamId === 1 ? snapshot.score[0] : snapshot.score[1];
    const outcomeKey = my > opp ? "result.win" : my < opp ? "result.lose" : "result.draw";
    this.resultOutcome.Text = t(this.lang, outcomeKey);
    this.resultOutcome.TextColor3 = my > opp ? paletteColor("accent") : my < opp ? paletteColor("danger") : paletteColor("textMuted");
    if (this.tally.mvpId !== undefined) {
      this.resultMvp.Text = tFormat(this.lang, "result.mvp", "id", tostring(this.tally.mvpId));
    } else {
      this.resultMvp.Text = t(this.lang, "result.noStats");
    }
    const lines: string[] = [
      tFormat(this.lang, "result.goals", "n", tostring(this.tally.goals)),
      tFormat(this.lang, "result.shots", "n", tostring(this.tally.shots)),
      tFormat(this.lang, "result.passes", "n", tostring(this.tally.passes)),
      tFormat(this.lang, "result.tackles", "n", tostring(this.tally.tackles)),
      tFormat(this.lang, "result.saves", "n", tostring(this.tally.saves)),
    ];
    for (let i = 0; i < this.resultStatLines.size(); i++) {
      this.resultStatLines[i].Text = i < lines.size() ? lines[i] : "";
    }
    const totalGoals = snapshot.score[0] + snapshot.score[1];
    this.resultFirstGoal.Visible = totalGoals > 0 || this.goals.completedCount() > 0;
    this.refreshResult();
  }

  private playAgain(): void {
    // Серверный рематч (1.2): новый сид/full придут от сервера; локально гасим результат.
    this.hooks?.onRematch?.();
    this.resultOverlay.Visible = false;
    this.resetMatchState();
    this.requestResync();
    if (this.lastSnapshot === undefined) {
      this.startLoadingDirect();
      return;
    }
    this.showMatchHud();
    this.waitingLabel.Visible = true;
    this.waitingLabel.Text = t(this.lang, "loading.waiting");
  }

  // ───────────────────────────── Обновление из снапшота ─────────────────────────────

  /** Обновить HUD из снимка и батча событий (только чтение; оверлеи не блокируют снапшоты). */
  update(snapshot: MatchSnapshot, events: readonly MatchEvent[]): void {
    const now = os.clock();
    this.lastSnapshot = snapshot;

    // HUD-контракт B: проверка версии + баннер mismatch (contracts.ts v1 не меняется).
    const raw = snapshot as unknown as Record<string, unknown>;
    const chk = checkHudContract(raw, hudContractVersion);
    this.lastMismatch = chk;
    if (!chk.ok) {
      this.mismatchPanel.Visible = true;
      this.mismatchLabel.Text = tFormatMany(this.lang, hudMismatchBannerKey(), {
        expected: chk.expected,
        actual: chk.actual,
      });
    } else {
      this.mismatchPanel.Visible = false;
    }

    // Resync/reconnect: структурные расхождения tick + молчание сервера.
    const rsReason = this.resync.observeTick(snapshot.tick, now);
    if (rsReason !== undefined) {
      this.showResync(rsReason, false, false);
    } else {
      this.resync.noteSnapshot();
      const activeAfter = this.resync.active(now);
      if (activeAfter === undefined) {
        this.resyncOverlay.Visible = false;
      } else if (activeAfter.persistent && activeAfter.reason === "reconnect") {
        this.resync.clear();
        this.resyncOverlay.Visible = false;
      }
      this.refreshResync();
    }

    // Загрузка завершена первым снапшотом (прогресс → 100%).
    if (this.loading.isActive()) {
      this.loading.setProgress(1);
      this.loading.stop();
      this.showMatchHud();
      if (this.tutorial.isEnabled() && !this.tutorial.isComplete()) {
        this.showTutorialHint("move", now);
      }
    }

    // Атрибуты слота/команды (назначает сервер); без слота — короткий спектатор.
    const idAttr = this.player.GetAttribute("MutangolPlayerId");
    const teamAttr = this.player.GetAttribute("MutangolTeamId");
    const hasSlot = typeIs(idAttr, "number");
    const controlled: number | undefined = hasSlot ? (idAttr as number) : undefined;
    const teamId: TeamId = typeIs(teamAttr, "number") && teamAttr === 1 ? 1 : 0;
    this.teamId = teamId;

    if (controlled === undefined) {
      if (!this.spectator.hasJoined() && !this.spectator.isActive()) {
        const noSlot = this.player.GetAttribute("MutangolSpectating") === true;
        this.spectator.begin(noSlot);
        this.spectatorOverlay.Visible = true;
        this.controls.setVisible(false);
        this.refreshSpectator();
      } else if (this.spectator.isActive()) {
        this.refreshSpectator();
      }
      return;
    }

    if (this.spectator.isActive() || this.spectatorOverlay.Visible) {
      this.spectator.end();
      this.spectatorOverlay.Visible = false;
      this.controls.setVisible(true);
    }
    if (this.lastControlledId !== undefined && this.lastControlledId !== controlled) {
      this.controls.setAutoSwitch(controlled);
    }
    this.lastControlledId = controlled;

    // HUD из presentation/HudBridge (никакой физики/правил на клиенте).
    const hud = buildHudFromSnapshot(snapshot, events, {
      teamId,
      controlledPlayerId: controlled,
    });
    this.lastHudSeen = true;
    this.waitingLabel.Visible = snapshot.phase === "kickoff" && snapshot.tick < UI_TOKENS.lobbyTokens.loading.timeoutS * TICK_HZ && false;
    this.inMatchHud = !this.resultOverlay.Visible;

    // Звуки событий матча (config/roblox_audio_map.json; ball_kick — только при speed >= min_speed).
    for (let i = 0; i < events.size(); i++) {
      const ev = events[i];
      const trigger = ROBLOX_EVENT_SOUNDS[ev.type];
      if (trigger === undefined) continue;
      if (ev.type === "ball_kick") {
        const minSpeed = trigger.minSpeed;
        const speed = (ev.data as BallKickEventData).speed;
        if (minSpeed !== undefined && speed < minSpeed) continue;
      }
      for (let j = 0; j < trigger.keys.size(); j++) {
        this.sound.play(trigger.keys[j]);
      }
    }

    // Тексты HUD (RU/EN из Locale).
    this.scoreLabel.Text = tostring(hud.score[0]) + " : " + tostring(hud.score[1]);
    this.clockLabel.Text = formatInPlayClock(hud.clock.inPlayTicks);
    this.halfLabel.Text = hud.half === 1 ? t(this.lang, "half.second") : t(this.lang, "half.first");

    // Стамина контролируемого (или максимум по команде).
    let stamina = 0;
    if (hud.stamina[controlled] !== undefined) {
      stamina = hud.stamina[controlled];
    } else {
      const keys = objectKeys(hud.stamina);
      for (let i = 0; i < keys.size(); i++) {
        const v = hud.stamina[keys[i]];
        if (v > stamina) stamina = v;
      }
    }
    stamina = math.clamp(stamina, 0, 1);
    this.staminaFill.Size = UDim2.fromScale(1, math.max(0.02, stamina));
    const stTokens = UI_TOKENS.hudTokens.staminaRing;
    this.staminaFill.BackgroundColor3 = stamina <= stTokens.lowThreshold ? hexColor(stTokens.colorLow) : hexColor(stTokens.colorOk);
    this.staminaRing.BackgroundColor3 = stamina <= stTokens.lowThreshold ? hexColor(stTokens.colorLow) : hexColor(stTokens.colorOk);

    // Заряд: ratio / safeCap / isOvercharged (строго > safeCap).
    const cb = UI_TOKENS.hudTokens.chargeBar;
    const ratio = math.clamp(hud.charge.ratio, 0, 1);
    this.chargeFill.Size = UDim2.fromScale(ratio, 1);
    this.chargeFill.BackgroundColor3 = hud.charge.isOvercharged ? hexColor(cb.overchargeColor) : hexColor(cb.fillColor);
    this.chargeCap.Position = UDim2.fromScale(math.clamp(hud.charge.safeCap, 0, 1), 0.5);

    // Цель паса: скрыта, если playerId = null (в т.ч. control_preset = pro).
    if (isNil(hud.passTarget.playerId)) {
      this.passTargetLabel.Visible = false;
    } else {
      this.passTargetLabel.Visible = true;
      this.passTargetLabel.Text = tFormat(this.lang, "hud.passTarget", "id", tostring(hud.passTarget.playerId));
    }
    this.tacticLabel.Text = tFormat(this.lang, "hud.tactic", "value", hud.tactic);

    if (isNil(hud.setPieceSubstate)) {
      this.setPieceLabel.Visible = false;
    } else {
      const sub = hud.setPieceSubstate;
      this.setPieceLabel.Visible = true;
      this.setPieceLabel.Text = t(this.lang, "setpiece." + sub);
    }

    // R3.5: индикатор «кто вводит»/retreat (restartKind/Team из снимка).
    if (isNil(hud.restart)) {
      this.restartLabel.Visible = false;
    } else {
      const rs = hud.restart;
      const rsKind = t(this.lang, "restart." + rs.kind);
      if (isNil(rs.team)) {
        this.restartLabel.Text = rsKind;
      } else {
        this.restartLabel.Text = tFormatMany(this.lang, "hud.restart", {
          team: t(this.lang, "hud.team" + tostring(rs.team)),
          kind: rsKind,
        });
      }
      this.restartLabel.Visible = true;
    }

    if (isNil(hud.eventBanner)) {
      this.bannerLabel.Visible = false;
    } else {
      const bannerType = hud.eventBanner.type;
      const key = "banner." + bannerType;
      const localized = t(this.lang, key);
      this.bannerLabel.Visible = true;
      this.bannerLabel.Text = localized !== key ? localized : bannerType;
    }

    // Цели сессии / статистика результата / JIT-обучение (только события сервера).
    const completed = this.goals.recordEvents(events, teamId, controlled);
    if (completed.size() > 0) this.onGoalCompleted(completed);
    tallyEvents(this.tally, events, teamId, controlled);

    for (let i = 0; i < events.size(); i++) {
      const ev = events[i];
      if (ev.type === "shot") this.onTutorialAction("shoot");
      else if (ev.type === "pass") this.onTutorialAction("pass");
      else if (ev.type === "tackle" || ev.type === "tackle_hit") this.onTutorialAction("tackle");
      if (ev.type === "full_time") this.openResult(snapshot);
    }
    if (snapshot.phase === "full_time") {
      this.openResult(snapshot);
      return;
    }

    // JIT-триггеры подсказок по контексту владения (не более одной активной).
    if (this.settings.showHints && !this.tutorial.isSkipped() && snapshot.phase === "in_play") {
      const ownerId = snapshot.ball.ownerId;
      let ownerTeam: number | undefined = undefined;
      if (!isNil(ownerId)) {
        for (let i = 0; i < snapshot.players.size(); i++) {
          const p = snapshot.players[i];
          if (p !== undefined && p.id === ownerId) {
            ownerTeam = p.teamId;
            break;
          }
        }
      }
      if (ownerId === controlled) this.showTutorialHint("shoot", now);
      else if (ownerTeam !== undefined && ownerTeam !== teamId) this.showTutorialHint("tackle", now);
      else if (ownerTeam === teamId && !isNil(ownerId)) this.showTutorialHint("pass", now);
    }
  }

  /** Часы HUD: tick + elapsed с интерполяцией между обновлениями снапшотов. */
  setClockTicks(inPlayTicks: number): void {
    this.clockLabel.Text = formatInPlayClock(inPlayTicks);
  }

  /** Подсказки кнопок из ArcadeInput.ts (RU/EN через Locale). */
  setHints(hints: readonly ArcadeHint[]): void {
    this.controls.setHints(hints);
    this.mobilePassHint = this.hintTextForButton("A", hints);
    this.mobileShootHint = this.hintTextForButton("B", hints);
  }

  private mobilePassHint: string | undefined = undefined;
  private mobileShootHint: string | undefined = undefined;

  /** Публичный HUD-контракт B (для проверок совместимости/баннера mismatch). */
  getHudContractB(): HudContractB {
    const goals: HudSessionGoal[] = [];
    const list = this.goals.goals();
    for (let i = 0; i < list.size(); i++) {
      const g = list[i];
      goals.push({ id: g.id, labelKey: g.labelKey, done: g.done, progress: g.progress, target: g.target });
    }
    const hint = this.tutorial.activeHint(os.clock());
    const tutorialHint: HudTutorialHint | undefined =
      hint !== undefined ? { step: hint.step, labelKey: hint.labelKey, visible: this.tutorialPanelActive } : undefined;
    const spectatorState: HudSpectatorState | undefined = this.spectator.isActive()
      ? { active: true, remainingS: this.spectator.remainingS(), canJoin: this.spectator.canJoin() }
      : undefined;
    const inputEcho: HudInputEchoState = {
      button: this.controls.getEchoButton(),
      stickActive: this.controls.isStickActive(),
      autoSwitchPlayerId: this.lastControlledId,
      reducedEffects: this.settings.reducedEffects,
    };
    const a11y: HudA11yState = {
      uiScale: this.settings.uiScale,
      colorBlindness: this.settings.colorBlind,
      reducedEffects: this.settings.reducedEffects,
      screenFlashesEnabled: screenFlashesEnabled(this.settings),
    };
    return {
      hudContractVersion: hudContractVersion,
      sessionGoals: goals,
      tutorialHint,
      spectator: spectatorState,
      inputEcho,
      a11y,
    };
  }

  /** Тик UI (RenderStepped): загрузка/спектатор/resync/flex/обучение/раскладка контролов. */
  private onTick(dt: number): void {
    if (this.disposed) return;
    const now = os.clock();

    if (this.loading.isActive()) {
      const status = this.loading.tick(dt);
      this.refreshLoadingView();
      if (status === "timeout") {
        this.loadingOverlay.Visible = false;
        this.showResync("timeout", true, true);
      }
    }

    if (this.inMatchHud && this.lastSnapshot !== undefined) {
      // Спектатор: короткий режим ≤ spectatorMaxS, затем автовход/скрытие по кнопке.
      if (this.spectator.isActive()) {
        const expired = this.spectator.tick(dt);
        this.refreshSpectator();
        if (expired) {
          this.spectatorOverlay.Visible = false;
          if (this.spectatorJoinBtn !== undefined) {
            this.controls.setVisible(true);
          }
          this.requestResync();
        }
      }
      // Resync/reconnect: молчание сервера дольше timeoutS → экран причины.
      if (this.resync.active(now) === undefined) {
        this.resync.tick(dt, now);
        const active = this.resync.active(now);
        if (active !== undefined) {
          this.resyncOverlay.Visible = true;
          this.refreshResync();
        }
      } else if (this.resyncOverlay.Visible) {
        this.refreshResync();
        if (this.resync.active(now) === undefined) this.resyncOverlay.Visible = false;
      }
    }

    if (this.flexUntil > 0 && now >= this.flexUntil) {
      this.flexUntil = 0;
      this.flexLabel.Visible = false;
    }
    if (this.tutorialPanelActive) {
      const hint = this.tutorial.activeHint(now);
      if (hint === undefined) {
        this.hideTutorialHint();
      }
    }
    this.controls.tick(dt);
  }

  // ───────────────────────────── Мир: мяч и маркеры игроков ─────────────────────────────

  private ensureVisuals(): Folder {
    if (this.visualsFolder !== undefined) return this.visualsFolder;
    const folder = new Instance("Folder");
    folder.Name = "MutangolArcadeVisuals";
    folder.Parent = game.GetService("Workspace");
    this.visualsFolder = folder;

    const ball = new Instance("Part");
    ball.Name = "MatchBall";
    ball.Shape = Enum.PartType.Ball;
    ball.Size = new Vector3(0.24, 0.24, 0.24);
    ball.Anchored = true;
    ball.CanCollide = false;
    ball.CastShadow = false;
    ball.Material = Enum.Material.SmoothPlastic;
    ball.Color = hexColor(paletteHex("text"));
    ball.Parent = folder;
    const hl = new Instance("Highlight");
    hl.Name = "BallHighlight";
    hl.Adornee = ball;
    hl.FillColor = hexColor(paletteHex("text"));
    hl.FillTransparency = 0.65;
    hl.OutlineColor = hexColor(UI_TOKENS.hudTokens.passTargetMarker.color);
    hl.OutlineTransparency = 0;
    hl.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop;
    hl.Parent = ball;
    this.ballPart = ball;
    this.ballHighlight = hl;
    return folder;
  }

  private markerColor(teamId: number): Color3 {
    if (this.settings.colorBlind === "off") return teamColor(teamId, false);
    const alt = alternativeTeamHex(teamId);
    if (alt !== undefined) return hexColor(alt);
    return teamColor(teamId, true);
  }

  private styleMarker(marker: PlayerMarker): void {
    const color = this.markerColor(marker.teamId);
    const cb = this.settings.colorBlind !== "off";
    const shape = cb ? teamShapeMarker(marker.teamId) : "circle";
    const pattern = cb ? teamPatternMarker(marker.teamId) : "solid";
    marker.ring.Color = color;
    marker.ring.Shape = shape === "square" ? Enum.PartType.Block : Enum.PartType.Cylinder;
    marker.ring.Material = pattern === "striped" ? Enum.Material.ForceField : Enum.Material.Neon;
    marker.outline.OutlineColor = color;
    if (marker.stripe !== undefined) {
      marker.stripe.Color = hexColor(paletteHex("text"));
      marker.stripe.Transparency = pattern === "striped" ? 0.15 : 1;
    }
  }

  private restyleMarkers(): void {
    const keys = objectKeys(this.markers);
    for (let i = 0; i < keys.size(); i++) this.styleMarker(this.markers[keys[i]]);
  }

  private ensureMarker(folder: Folder, id: number, teamId: number): PlayerMarker {
    const key = tostring(id);
    const existing = this.markers[key];
    if (existing !== undefined) return existing;
    const ring = new Instance("Part");
    ring.Name = "Ring_" + key;
    ring.Shape = Enum.PartType.Cylinder;
    ring.Size = new Vector3(0.1, 1.15, 1.15);
    ring.Anchored = true;
    ring.CanCollide = false;
    ring.CastShadow = false;
    ring.Material = Enum.Material.Neon;
    ring.Color = this.markerColor(teamId);
    ring.Transparency = 0.4;
    ring.Parent = folder;
    const outline = new Instance("Highlight");
    outline.Name = "Outline_" + key;
    outline.Adornee = ring;
    outline.FillTransparency = 1;
    outline.OutlineColor = ring.Color;
    outline.OutlineTransparency = 0;
    outline.DepthMode = Enum.HighlightDepthMode.Occluded;
    outline.Parent = ring;
    const stripe = new Instance("Part");
    stripe.Name = "Pattern_" + key;
    stripe.Shape = Enum.PartType.Cylinder;
    stripe.Size = new Vector3(0.11, 0.52, 0.52);
    stripe.Anchored = true;
    stripe.CanCollide = false;
    stripe.CastShadow = false;
    stripe.Material = Enum.Material.Neon;
    stripe.Color = hexColor(paletteHex("text"));
    stripe.Transparency = 1;
    stripe.Parent = folder;
    const marker: PlayerMarker = { ring, outline, stripe, teamId };
    this.markers[key] = marker;
    this.styleMarker(marker);
    return marker;
  }

  /** Позиционирование маркеров мира по интерполированному состоянию (только чтение). */
  applyVisuals(view: InterpolatedState): void {
    const folder = this.ensureVisuals();
    if (this.ballPart !== undefined) {
      this.ballPart.CFrame = new CFrame(view.ball.pos.x, math.max(0.12, view.ball.pos.y), view.ball.pos.z);
    }
    for (let i = 0; i < view.players.size(); i++) {
      const p = view.players[i];
      if (p === undefined) continue;
      const marker = this.ensureMarker(folder, p.id, p.teamId);
      const rotated = CFrame.Angles(0, 0, math.pi / 2);
      const base = new CFrame(p.pos.x, math.max(0.03, p.pos.y + 0.03), p.pos.z).mul(rotated);
      marker.ring.CFrame = base;
      if (marker.stripe !== undefined) marker.stripe.CFrame = base;
    }
  }

  hasHud(): boolean {
    return this.lastHudSeen;
  }

  dispose(): void {
    this.disposed = true;
    if (this.runConnection !== undefined) {
      this.runConnection.Disconnect();
      this.runConnection = undefined;
    }
    this.sound.dispose();
    this.controls.dispose();
    this.gui.Destroy();
    if (this.visualsFolder !== undefined) this.visualsFolder.Destroy();
    this.visualsFolder = undefined;
    this.ballPart = undefined;
    this.ballHighlight = undefined;
    const keys = objectKeys(this.markers);
    for (let i = 0; i < keys.size(); i++) delete this.markers[keys[i]];
  }
}
