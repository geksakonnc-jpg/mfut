// client/ui/TutorialOverlay.tsx — слой 4: обучающий оверлей (шаги из presentation/TutorialSteps.ts), пропуск.
// Только токены assets/design_system.json; не меняет тик/физику ядра.
import type { ReactElement } from "react";
import type { MatchEvent, MatchSnapshot } from "../../shared/contracts";
import { designSystem, type DesignSystem } from "./MatchHUD";
import { activeTutorialSteps, type TutorialState } from "../../presentation/TutorialController";

export interface TutorialOverlayProps {
  readonly snapshot: MatchSnapshot;
  readonly events: readonly MatchEvent[];
  readonly state: TutorialState;
  readonly onSkip?: () => void;
  readonly onCompleteStep?: (stepId: string) => void;
  readonly design?: DesignSystem;
}

type Style = Record<string, string | number>;
const px = (v: number): string => `${v}px`;

/** Шаги туториала для рендера (до 10 активных, кроме просмотренных/пропущенных). */
export function tutorialOverlaySteps(props: TutorialOverlayProps) {
  return activeTutorialSteps(props.state, props.snapshot, props.events);
}

export function TutorialOverlay(props: TutorialOverlayProps): ReactElement | null {
  const design = props.design === undefined ? designSystem : props.design;
  const steps = tutorialOverlaySteps(props);
  if (steps.length === 0) return null;
  const scale = design.typography.scale;
  const sp = design.spacing.scale;
  const btn = design.button.states.default;

  const overlayStyle: Style = {
    display: "flex",
    flexDirection: "column",
    gap: px(sp[2]),
    padding: px(sp[2]),
    background: design.palette.surface,
    color: design.palette.text,
    border: `${px(design.spacing.borderWidth)} solid ${design.palette.border}`,
    borderRadius: px(design.spacing.radius.lg),
    boxShadow: design.spacing.shadow.lg,
    fontFamily: design.typography.fontFamily.sans,
  };

  const cardStyle: Style = {
    display: "flex",
    flexDirection: "column",
    gap: px(sp[1]),
    padding: px(sp[2]),
    background: design.palette.surfaceAlt,
    borderRadius: px(design.spacing.radius.md),
    border: `${px(design.spacing.borderWidth)} solid ${design.palette.border}`,
  };

  const buttonStyle: Style = {
    alignSelf: "flex-start",
    height: px(design.button.sizes.sm.heightPx),
    padding: `0 ${px(design.button.sizes.sm.paddingXPx)}`,
    background: btn.bg,
    color: btn.fg,
    border: `${px(design.spacing.borderWidth)} solid ${btn.border}`,
    borderRadius: px(design.spacing.radius.md),
    fontSize: px(scale.sm.sizePx),
    fontWeight: scale.sm.weight,
    opacity: btn.opacity,
    cursor: "pointer",
  };

  return (
    <div style={overlayStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: px(sp[2]) }}>
        <span style={{ fontSize: px(scale.md.sizePx), fontWeight: scale.md.weight }}>Обучение</span>
        <button type="button" style={buttonStyle} onClick={props.onSkip}>
          Пропустить
        </button>
      </div>
      {steps.map((step) => (
        <div key={step.id} style={cardStyle}>
          <span style={{ fontSize: px(scale.md.sizePx), fontWeight: scale.md.weight, lineHeight: px(scale.md.lineHeightPx) }}>
            {step.title}
          </span>
          <span style={{ color: design.palette.textMuted, fontSize: px(scale.sm.sizePx), lineHeight: px(scale.sm.lineHeightPx) }}>
            {step.text}
          </span>
          <button
            type="button"
            style={buttonStyle}
            onClick={props.onCompleteStep === undefined ? undefined : () => props.onCompleteStep?.(step.id)}
          >
            Понятно
          </button>
        </div>
      ))}
    </div>
  );
}
