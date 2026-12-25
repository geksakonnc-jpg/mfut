import rawDesign from "../../assets/design_system.json";
import type { ReactElement } from "react";
import type {
  HudSnapshot,
  MatchEventType,
  MatchSnapshot,
  Phase,
  SetPieceSubstate,
} from "../../shared/contracts";
import { formatClock } from "../../presentation/HudBridge";

export type TypeScaleKey = "xs" | "sm" | "md" | "lg" | "xl" | "display";
export type FontFamilyKey = "sans" | "mono";
export type SpaceStep = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type RadiusKey = "sm" | "md" | "lg" | "pill";
export type ShadowKey = "sm" | "md" | "lg";
export type ButtonStateKey = "default" | "hover" | "active" | "disabled" | "focus";
export type ButtonSizeKey = "sm" | "md" | "lg";
export type AnimTokenKey =
  | "lean"
  | "brake_slide"
  | "shield"
  | "kick_windup"
  | "kick_follow"
  | "stumble"
  | "knockdown"
  | "gk_dive_low"
  | "gk_dive_high"
  | "gk_catch"
  | "gk_parry"
  | "gk_punch";

export interface TypeStyle {
  readonly sizePx: number;
  readonly weight: number;
  readonly lineHeightPx: number;
}

export interface ButtonStyle {
  readonly bg: string;
  readonly fg: string;
  readonly border: string;
  readonly opacity: number;
}

export interface ButtonSizeStyle {
  readonly heightPx: number;
  readonly paddingXPx: number;
  readonly font: TypeScaleKey;
}

export interface Palette {
  readonly bg: string;
  readonly surface: string;
  readonly surfaceAlt: string;
  readonly border: string;
  readonly text: string;
  readonly textMuted: string;
  readonly accent: string;
  readonly accentStrong: string;
  readonly danger: string;
  readonly warning: string;
  readonly success: string;
  readonly team: { readonly 0: string; readonly 1: string };
  readonly overcharge: string;
}

export interface StaminaRingTokens {
  readonly diameterPx: number;
  readonly thicknessPx: number;
  readonly colorOk: string;
  readonly colorLow: string;
  readonly lowThreshold: number;
}

export interface ChargeBarTokens {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly safeCapZoneColor: string;
  readonly overchargeColor: string;
  readonly markerWidthPx: number;
  readonly trackColor: string;
  readonly fillColor: string;
}

export interface PassTargetMarkerTokens {
  readonly sizePx: number;
  readonly color: string;
  readonly hiddenWhenPro: boolean;
}

export interface EventBannerTokens {
  readonly heightPx: number;
  readonly durationMs: number;
  readonly font: TypeScaleKey;
  readonly bg: string;
  readonly fg: string;
}

export interface TacticIndicatorTokens {
  readonly sizePx: number;
  readonly bg: string;
  readonly fg: string;
}

export interface SetPiecePanelTokens {
  readonly paddingPx: number;
  readonly bg: string;
  readonly fg: string;
  readonly substates: readonly string[];
}

export interface ScoreboardTokens {
  readonly heightPx: number;
  readonly clockFont: FontFamilyKey;
  readonly bg: string;
  readonly fg: string;
  readonly teamSlotWidthPx: number;
  readonly paddingPx: number;
}

export interface HudTokens {
  readonly staminaRing: StaminaRingTokens;
  readonly chargeBar: ChargeBarTokens;
  readonly passTargetMarker: PassTargetMarkerTokens;
  readonly eventBanner: EventBannerTokens;
  readonly tacticIndicator: TacticIndicatorTokens;
  readonly setPiecePanel: SetPiecePanelTokens;
  readonly scoreboard: ScoreboardTokens;
}

export interface HitstopTokens {
  readonly minMs: number;
  readonly maxMs: number;
  readonly timeScale: number;
  readonly catchUpAllowed: boolean;
}

export interface SlowMoTokens {
  readonly timeScale: number;
  readonly minMs: number;
  readonly maxMs: number;
  readonly triggers: readonly string[];
}

export interface TraumaTokens {
  readonly k: number;
  readonly decayPerSec: number;
  readonly amplitude: string;
  readonly clamp: readonly [number, number];
}

export interface TrailTokens {
  readonly speedThresholdMps: number;
}

export interface SoundTokens {
  readonly whooshSpeedThresholdMps: number;
  readonly crowdFormula: string;
}

export interface FovKickTokens {
  readonly maxDeg: number;
  readonly formula: string;
}

export interface SquashTokens {
  readonly min: number;
  readonly max: number;
  readonly decayMs: number;
}

export interface PresentationFx {
  readonly hitstop: HitstopTokens;
  readonly slowMo: SlowMoTokens;
  readonly trauma: TraumaTokens;
  readonly trail: TrailTokens;
  readonly sound: SoundTokens;
  readonly fovKick: FovKickTokens;
  readonly squash: SquashTokens;
}

export interface AudioBusDucking {
  readonly trigger: string;
  readonly amount: number;
  readonly attackMs: number;
  readonly releaseMs: number;
}

export interface AudioBus {
  readonly gain: number;
  readonly ducking?: AudioBusDucking;
}

export interface StatusStates {
  readonly ok: string;
  readonly low: string;
  readonly overcharge: string;
  readonly danger: string;
}

export interface DesignSystem {
  readonly version: string;
  readonly schema: string;
  readonly palette: Palette;
  readonly typography: {
    readonly fontFamily: Record<FontFamilyKey, string>;
    readonly scale: Record<TypeScaleKey, TypeStyle>;
  };
  readonly spacing: {
    readonly scale: Record<SpaceStep, number>;
    readonly radius: Record<RadiusKey, number>;
    readonly shadow: Record<ShadowKey, string>;
    readonly borderWidth: number;
  };
  readonly button: {
    readonly states: Record<ButtonStateKey, ButtonStyle>;
    readonly sizes: Record<ButtonSizeKey, ButtonSizeStyle>;
  };
  readonly hudTokens: HudTokens;
  readonly presentation: { readonly fx: PresentationFx };
  readonly animationTokens: Record<AnimTokenKey, number>;
  readonly audioBuses: {
    readonly master: AudioBus;
    readonly sfx: AudioBus;
    readonly crowd: AudioBus;
    readonly music: AudioBus;
    readonly whistle: AudioBus;
  };
  readonly states: StatusStates;
}

export const designSystem: DesignSystem = rawDesign as unknown as DesignSystem;

export type HudSnapshotView = Pick<MatchSnapshot, "phase" | "half" | "score" | "clock">;

export interface HudViewModel {
  readonly scoreboard: {
    readonly home: number;
    readonly away: number;
    readonly homeColor: string;
    readonly awayColor: string;
    readonly clockText: string;
    readonly halfLabel: string;
    readonly phaseLabel: string;
    readonly heightPx: number;
    readonly paddingPx: number;
    readonly bg: string;
    readonly fg: string;
    readonly mutedFg: string;
    readonly clockFontFamily: string;
    readonly clockFontSizePx: number;
    readonly clockWeight: number;
    readonly teamSlotWidthPx: number;
    readonly borderColor: string;
    readonly borderWidth: number;
    readonly scoreFontSizePx: number;
    readonly scoreWeight: number;
    readonly radiusPx: number;
    readonly shadow: string;
  };
  readonly stamina: {
    readonly visible: boolean;
    readonly ratio: number;
    readonly percent: number;
    readonly color: string;
    readonly trackColor: string;
    readonly diameterPx: number;
    readonly thicknessPx: number;
    readonly labelColor: string;
    readonly labelFontSizePx: number;
    readonly labelWeight: number;
  };
  readonly charge: {
    readonly ratio: number;
    readonly safeCap: number;
    readonly overcharged: boolean;
    readonly widthPx: number;
    readonly heightPx: number;
    readonly trackColor: string;
    readonly fillColor: string;
    readonly fillPercent: number;
    readonly safeCapPercent: number;
    readonly overchargeColor: string;
    readonly markerWidthPx: number;
    readonly safeCapZoneColor: string;
    readonly labelColor: string;
    readonly labelFontSizePx: number;
    readonly labelWeight: number;
    readonly label: string;
  };
  readonly passTarget: {
    readonly visible: boolean;
    readonly playerId: number | null;
    readonly kind: HudSnapshot["passTarget"]["kind"];
    readonly label: string;
    readonly sizePx: number;
    readonly color: string;
    readonly bg: string;
    readonly borderWidth: number;
    readonly fontFamily: string;
    readonly fontSizePx: number;
    readonly radiusPx: number;
  };
  readonly tactic: {
    readonly id: string;
    readonly label: string;
    readonly sizePx: number;
    readonly bg: string;
    readonly fg: string;
    readonly borderColor: string;
    readonly borderWidth: number;
    readonly radiusPx: number;
    readonly fontSizePx: number;
    readonly fontWeight: number;
  };
  readonly setPiece: {
    readonly visible: boolean;
    readonly title: string;
    readonly substate: SetPieceSubstate | null;
    readonly substates: readonly string[];
    readonly paddingPx: number;
    readonly bg: string;
    readonly fg: string;
    readonly accent: string;
    readonly mutedFg: string;
    readonly borderColor: string;
    readonly borderWidth: number;
    readonly radiusPx: number;
    readonly pillRadiusPx: number;
    readonly chipPaddingYPx: number;
    readonly chipPaddingXPx: number;
    readonly titleFontSizePx: number;
    readonly titleWeight: number;
    readonly chipFontSizePx: number;
    readonly chipFontWeight: number;
  };
  readonly banner: {
    readonly visible: boolean;
    readonly text: string;
    readonly type: MatchEventType;
    readonly tick: number;
    readonly heightPx: number;
    readonly durationMs: number;
    readonly bg: string;
    readonly fg: string;
    readonly fontSizePx: number;
    readonly fontWeight: number;
    readonly radiusPx: number;
    readonly borderWidth: number;
  };
}

export interface MatchHUDProps {
  /** Живой HUD из presentation/HudBridge.buildHudFromSnapshot (единственный источник для HUD). */
  readonly hud: HudSnapshot;
  /** Необязательный снимок (только для подписи фазы; score/clock берутся из hud). */
  readonly snapshot?: HudSnapshotView;
  readonly design?: DesignSystem;
  /** Контролируемый игрок: его стамина показывается в кольце (иначе первый в stamina). */
  readonly activePlayerId?: number;
  /** Фаза матча для подписи в табло (по умолчанию "in_play"); берётся из snapshot.phase, если задан. */
  readonly phase?: Phase;
}

type Style = Record<string, string | number>;

const px = (value: number): string => `${value}px`;
const pct = (value: number): string => `${value}%`;

function pad2(value: number): string {
  return value < 10 ? `0${String(value)}` : String(value);
}

function clamp01(value: number): number {
  if (value < 0) {
    return 0;
  }
  if (value > 1) {
    return 1;
  }
  return value;
}

function firstStaminaKey(stamina: Record<number, number>): number | null {
  const keys = Object.keys(stamina);
  const first = keys[0];
  if (first === undefined) {
    return null;
  }
  return Number(first);
}

function phaseLabel(phase: Phase): string {
  switch (phase) {
    case "kickoff":
      return "Розыгрыш";
    case "in_play":
      return "В игре";
    case "dead":
      return "Мяч вне игры";
    case "set_piece":
      return "Стандарт";
    case "half_time":
      return "Перерыв";
    case "full_time":
      return "Матч окончен";
    default:
      return "Состояние";
  }
}

function halfLabel(half: MatchSnapshot["half"]): string {
  return half === 1 ? "1-я половина" : "2-я половина";
}

function bannerColors(type: MatchEventType, design: DesignSystem): { bg: string; fg: string } {
  switch (type) {
    case "goal":
      return { bg: design.palette.accent, fg: design.palette.bg };
    case "penalty":
    case "foul":
    case "offside":
      return { bg: design.palette.warning, fg: design.palette.bg };
    case "half_time":
    case "full_time":
      return { bg: design.palette.surfaceAlt, fg: design.palette.text };
    case "post_hit":
    case "gk_save":
      return { bg: design.palette.surface, fg: design.palette.warning };
    default:
      return { bg: design.hudTokens.eventBanner.bg, fg: design.hudTokens.eventBanner.fg };
  }
}

function passTargetText(kind: HudSnapshot["passTarget"]["kind"], playerId: number | null): string {
  const kindText =
    kind === "ground"
      ? "низом"
      : kind === "through"
        ? "на ход"
        : kind === "cross"
          ? "навес"
          : "пас";
  return playerId == null ? kindText : `${kindText} · #${String(playerId)}`;
}

export function buildHudViewModel(
  hud: HudSnapshot,
  snapshot?: HudSnapshotView,
  design: DesignSystem = designSystem,
  activePlayerId?: number,
): HudViewModel {
  const palette = design.palette;
  const tokens = design.hudTokens;
  const scale = design.typography.scale;
  const radius = design.spacing.radius;

  // Часы — чистое время in_play из HudSnapshot.clock (F13), без интерполяции и без своих 60.
  const clockText = formatClock(hud.clock);
  const phase: Phase = snapshot === undefined ? "in_play" : snapshot.phase;

  const staminaKey = activePlayerId === undefined ? firstStaminaKey(hud.stamina) : activePlayerId;
  const staminaValue = staminaKey === null ? undefined : hud.stamina[staminaKey];
  const staminaRatio = staminaValue === undefined ? 0 : clamp01(staminaValue);
  const staminaTokens = tokens.staminaRing;
  const staminaColor =
    staminaRatio < staminaTokens.lowThreshold ? staminaTokens.colorLow : staminaTokens.colorOk;

  const chargeRatio = clamp01(hud.charge.ratio);
  const safeCap = clamp01(hud.charge.safeCap);
  const chargeTokens = tokens.chargeBar;
  // F4: isOvercharged строго = ratio > safeCap; флаг приходит из HudBridge, не пересчитываем.
  const overcharged = hud.charge.isOvercharged === true;

  const passTokens = tokens.passTargetMarker;
  const isProPreset = hud.passTarget.playerId == null;
  const passTargetVisible =
    hud.passTarget.kind !== "none" && !(isProPreset && passTokens.hiddenWhenPro);

  const bannerTokens = tokens.eventBanner;
  const bannerScale = scale[bannerTokens.font];
  const banner = hud.eventBanner;
  const bannerTone = banner == null ? { bg: bannerTokens.bg, fg: bannerTokens.fg } : bannerColors(banner.type, design);

  const scoreboardTokens = tokens.scoreboard;
  const clockScale = scale.xl;
  const scoreScale = scale.lg;

  const setPieceTokens = tokens.setPiecePanel;
  const setPieceVisible = hud.setPieceSubstate != null || phase === "set_piece";

  return {
    scoreboard: {
      home: hud.score[0],
      away: hud.score[1],
      homeColor: palette.team[0],
      awayColor: palette.team[1],
      clockText,
      halfLabel: halfLabel(hud.half),
      phaseLabel: phaseLabel(phase),
      heightPx: scoreboardTokens.heightPx,
      paddingPx: scoreboardTokens.paddingPx,
      bg: scoreboardTokens.bg,
      fg: scoreboardTokens.fg,
      mutedFg: palette.textMuted,
      clockFontFamily: design.typography.fontFamily[scoreboardTokens.clockFont],
      clockFontSizePx: clockScale.sizePx,
      clockWeight: clockScale.weight,
      teamSlotWidthPx: scoreboardTokens.teamSlotWidthPx,
      borderColor: palette.border,
      borderWidth: design.spacing.borderWidth,
      scoreFontSizePx: scoreScale.sizePx,
      scoreWeight: scoreScale.weight,
      radiusPx: radius.md,
      shadow: design.spacing.shadow.sm,
    },
    stamina: {
      visible: staminaValue !== undefined,
      ratio: staminaRatio,
      percent: Math.round(staminaRatio * 100),
      color: staminaColor,
      trackColor: palette.surfaceAlt,
      diameterPx: staminaTokens.diameterPx,
      thicknessPx: staminaTokens.thicknessPx,
      labelColor: palette.textMuted,
      labelFontSizePx: scale.xs.sizePx,
      labelWeight: scale.xs.weight,
    },
    charge: {
      ratio: chargeRatio,
      safeCap,
      overcharged,
      widthPx: chargeTokens.widthPx,
      heightPx: chargeTokens.heightPx,
      trackColor: chargeTokens.trackColor,
      fillColor: chargeTokens.fillColor,
      fillPercent: clamp01(chargeRatio) * 100,
      safeCapPercent: safeCap * 100,
      overchargeColor: chargeTokens.overchargeColor,
      markerWidthPx: chargeTokens.markerWidthPx,
      safeCapZoneColor: chargeTokens.safeCapZoneColor,
      labelColor: palette.textMuted,
      labelFontSizePx: scale.xs.sizePx,
      labelWeight: scale.xs.weight,
      label: overcharged
        ? `Пережатие ${String(Math.round(chargeRatio * 100))}%`
        : `Заряд ${String(Math.round(chargeRatio * 100))}% / ${String(Math.round(safeCap * 100))}%`,
    },
    passTarget: {
      visible: passTargetVisible,
      playerId: hud.passTarget.playerId,
      kind: hud.passTarget.kind,
      label: passTargetText(hud.passTarget.kind, hud.passTarget.playerId),
      sizePx: passTokens.sizePx,
      color: passTokens.color,
      bg: palette.surface,
      borderWidth: design.spacing.borderWidth,
      fontFamily: design.typography.fontFamily.sans,
      fontSizePx: scale.xs.sizePx,
      radiusPx: radius.pill,
    },
    tactic: {
      id: hud.tactic,
      label: hud.tactic,
      sizePx: tokens.tacticIndicator.sizePx,
      bg: tokens.tacticIndicator.bg,
      fg: tokens.tacticIndicator.fg,
      borderColor: palette.border,
      borderWidth: design.spacing.borderWidth,
      radiusPx: radius.md,
      fontSizePx: scale.xs.sizePx,
      fontWeight: scale.xs.weight,
    },
    setPiece: {
      visible: setPieceVisible,
      title: "Стандарт",
      substate: hud.setPieceSubstate,
      substates: setPieceTokens.substates,
      paddingPx: setPieceTokens.paddingPx,
      bg: setPieceTokens.bg,
      fg: setPieceTokens.fg,
      accent: palette.accent,
      mutedFg: palette.textMuted,
      borderColor: palette.border,
      borderWidth: design.spacing.borderWidth,
      radiusPx: radius.md,
      pillRadiusPx: radius.pill,
      chipPaddingYPx: design.spacing.scale[1],
      chipPaddingXPx: design.spacing.scale[2],
      titleFontSizePx: scale.sm.sizePx,
      titleWeight: scale.sm.weight,
      chipFontSizePx: scale.xs.sizePx,
      chipFontWeight: scale.xs.weight,
    },
    banner: {
      visible: banner != null,
      text: banner == null ? "" : banner.text,
      type: banner == null ? "kickoff" : banner.type,
      tick: banner == null ? 0 : banner.tick,
      heightPx: bannerTokens.heightPx,
      durationMs: bannerTokens.durationMs,
      bg: bannerTone.bg,
      fg: bannerTone.fg,
      fontSizePx: bannerScale.sizePx,
      fontWeight: bannerScale.weight,
      radiusPx: radius.md,
      borderWidth: design.spacing.borderWidth,
    },
  };
}

function scoreboardStyle(vm: HudViewModel, design: DesignSystem): Style {
  const sb = vm.scoreboard;
  return {
    display: "grid",
    gridTemplateColumns: "1fr auto 1fr",
    alignItems: "center",
    height: px(sb.heightPx),
    padding: `0 ${px(sb.paddingPx)}`,
    background: sb.bg,
    color: sb.fg,
    border: `${px(sb.borderWidth)} solid ${sb.borderColor}`,
    borderRadius: px(sb.radiusPx),
    boxShadow: sb.shadow,
    fontFamily: design.typography.fontFamily.sans,
  };
}

function hudRowStyle(design: DesignSystem): Style {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: px(design.spacing.scale[2]),
  };
}

function staminaStyle(vm: HudViewModel): Style {
  const st = vm.stamina;
  return {
    position: "relative",
    width: px(st.diameterPx),
    height: px(st.diameterPx),
    borderRadius: "50%",
    background: `conic-gradient(${st.color} ${pct(st.percent)}, ${st.trackColor} 0)`,
  };
}

function staminaHoleStyle(vm: HudViewModel, design: DesignSystem): Style {
  const st = vm.stamina;
  return {
    position: "absolute",
    inset: px(st.thicknessPx),
    borderRadius: "50%",
    background: design.palette.surface,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: st.labelColor,
    fontSize: px(st.labelFontSizePx),
    fontWeight: st.labelWeight,
  };
}

function chargeTrackStyle(vm: HudViewModel, design: DesignSystem): Style {
  const ch = vm.charge;
  return {
    position: "relative",
    width: px(ch.widthPx),
    height: px(ch.heightPx),
    background: ch.trackColor,
    borderRadius: px(design.spacing.radius.pill),
    overflow: "hidden",
    border: `${px(design.spacing.borderWidth)} solid ${design.palette.border}`,
  };
}

function chargeFillStyle(vm: HudViewModel): Style {
  const ch = vm.charge;
  return {
    width: pct(ch.fillPercent),
    height: "100%",
    background: ch.overcharged ? ch.overchargeColor : ch.fillColor,
  };
}

function chargeMarkerStyle(vm: HudViewModel): Style {
  const ch = vm.charge;
  return {
    position: "absolute",
    left: pct(ch.safeCapPercent),
    top: 0,
    bottom: 0,
    width: px(ch.markerWidthPx),
    background: ch.safeCapZoneColor,
  };
}

function passMarkerStyle(vm: HudViewModel): Style {
  const pt = vm.passTarget;
  return {
    minWidth: px(pt.sizePx),
    height: px(pt.sizePx),
    padding: `0 ${px(vm.setPiece.chipPaddingXPx)}`,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: pt.bg,
    color: pt.color,
    border: `${px(pt.borderWidth)} solid ${pt.color}`,
    borderRadius: px(pt.radiusPx),
    fontFamily: pt.fontFamily,
    fontSize: px(pt.fontSizePx),
    whiteSpace: "nowrap",
  };
}

function tacticStyle(vm: HudViewModel): Style {
  const tc = vm.tactic;
  return {
    width: px(tc.sizePx),
    height: px(tc.sizePx),
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    background: tc.bg,
    color: tc.fg,
    border: `${px(tc.borderWidth)} solid ${tc.borderColor}`,
    borderRadius: px(tc.radiusPx),
    fontSize: px(tc.fontSizePx),
    fontWeight: tc.fontWeight,
  };
}

function setPieceStyle(vm: HudViewModel): Style {
  const sp = vm.setPiece;
  return {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: px(vm.setPiece.chipPaddingYPx),
    padding: px(sp.paddingPx),
    background: sp.bg,
    color: sp.fg,
    border: `${px(sp.borderWidth)} solid ${sp.borderColor}`,
    borderRadius: px(sp.radiusPx),
    fontSize: px(sp.titleFontSizePx),
    fontWeight: sp.titleWeight,
  };
}

function chipStyle(vm: HudViewModel, active: boolean): Style {
  const sp = vm.setPiece;
  return {
    padding: `${px(sp.chipPaddingYPx)} ${px(sp.chipPaddingXPx)}`,
    borderRadius: px(sp.pillRadiusPx),
    background: active ? sp.accent : vm.tactic.bg,
    color: active ? vm.scoreboard.bg : sp.mutedFg,
    fontSize: px(sp.chipFontSizePx),
    fontWeight: sp.chipFontWeight,
  };
}

function bannerStyle(vm: HudViewModel): Style {
  const bn = vm.banner;
  return {
    height: px(bn.heightPx),
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: bn.bg,
    color: bn.fg,
    borderRadius: px(bn.radiusPx),
    fontSize: px(bn.fontSizePx),
    fontWeight: bn.fontWeight,
  };
}

export function MatchHUD(props: MatchHUDProps): ReactElement {
  const design = props.design === undefined ? designSystem : props.design;
  const snapshotView: HudSnapshotView | undefined =
    props.snapshot === undefined && props.phase === undefined
      ? undefined
      : {
          phase: props.phase ?? props.snapshot?.phase ?? "in_play",
          half: props.snapshot?.half ?? props.hud.half,
          score: props.hud.score,
          clock: props.hud.clock,
        };
  const vm = buildHudViewModel(props.hud, snapshotView, design, props.activePlayerId);
  const sb = vm.scoreboard;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: px(design.spacing.scale[2]),
        padding: px(design.spacing.scale[2]),
        background: design.palette.bg,
        color: design.palette.text,
        fontFamily: design.typography.fontFamily.sans,
      }}
    >
      <div style={scoreboardStyle(vm, design)}>
        <span
          style={{
            justifySelf: "start",
            minWidth: px(sb.teamSlotWidthPx),
            color: sb.homeColor,
            fontSize: px(sb.scoreFontSizePx),
            fontWeight: sb.scoreWeight,
          }}
        >
          {String(sb.home)}
        </span>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <span
            style={{
              fontFamily: sb.clockFontFamily,
              fontSize: px(sb.clockFontSizePx),
              fontWeight: sb.clockWeight,
            }}
          >
            {sb.clockText}
          </span>
          <span style={{ color: sb.mutedFg, fontSize: px(vm.stamina.labelFontSizePx) }}>
            {`${sb.halfLabel} · ${sb.phaseLabel}`}
          </span>
        </div>
        <span
          style={{
            justifySelf: "end",
            minWidth: px(sb.teamSlotWidthPx),
            textAlign: "right",
            color: sb.awayColor,
            fontSize: px(sb.scoreFontSizePx),
            fontWeight: sb.scoreWeight,
          }}
        >
          {String(sb.away)}
        </span>
      </div>

      <div style={hudRowStyle(design)}>
        {vm.stamina.visible ? (
          <div style={staminaStyle(vm)}>
            <div style={staminaHoleStyle(vm, design)}>{String(vm.stamina.percent)}</div>
          </div>
        ) : null}

        <div style={{ display: "flex", flexDirection: "column", gap: px(design.spacing.scale[1]) }}>
          <div style={chargeTrackStyle(vm, design)}>
            <div style={chargeFillStyle(vm)} />
            <div style={chargeMarkerStyle(vm)} />
          </div>
          <span
            style={{
              color: vm.charge.labelColor,
              fontSize: px(vm.charge.labelFontSizePx),
              fontWeight: vm.charge.labelWeight,
            }}
          >
            {vm.charge.label}
          </span>
        </div>

        {vm.passTarget.visible ? <div style={passMarkerStyle(vm)}>{vm.passTarget.label}</div> : null}

        <div style={tacticStyle(vm)}>{vm.tactic.label}</div>
      </div>

      {vm.setPiece.visible ? (
        <div style={setPieceStyle(vm)}>
          <span>{vm.setPiece.title}</span>
          {vm.setPiece.substates.map((substate: string) => (
            <span key={substate} style={chipStyle(vm, substate === vm.setPiece.substate)}>
              {substate}
            </span>
          ))}
        </div>
      ) : null}

      {vm.banner.visible ? <div style={bannerStyle(vm)}>{vm.banner.text}</div> : null}
    </div>
  );
}

export function idleHudSnapshot(): HudSnapshot {
  return {
    score: [0, 0],
    clock: { elapsedTicks: 0, inPlayTicks: 0, halfTimeTicks: 0 },
    half: 1,
    stamina: {},
    charge: { ratio: 0, safeCap: 0.85, isOvercharged: false },
    passTarget: { playerId: null, kind: "none" },
    tactic: "balanced",
    setPieceSubstate: null,
    eventBanner: null,
    restart: null,
  };
}

export type { HudSnapshot };
export { formatClock };
