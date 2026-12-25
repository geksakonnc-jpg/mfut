// client/ui/MetaHUD.tsx — слой 4: мета-экран (уровень, XP-бар, дивизион, 3 дневных челленджа, последние 5 матчей).
// Только токены assets/design_system.json; без чисел физики ядра. Данные — из meta/Progression + meta/MatchHistory.
import type { ReactElement } from "react";
import { designSystem, type DesignSystem } from "./MatchHUD";
import type { MatchRecord } from "../../meta/MatchHistory";
import {
  dailyChallenges,
  progressFromXp,
  recentMatches,
  type DailyChallenge,
  type PlayerProgress,
} from "../../meta/Progression";

export interface MetaHUDProps {
  readonly xp: number;
  readonly history: readonly MatchRecord[];
  readonly dayIndex?: number;
  readonly challengeProgress?: Record<string, number>;
  readonly design?: DesignSystem;
}

export interface MetaViewModel {
  readonly progress: PlayerProgress;
  readonly xpPercent: number;
  readonly challenges: readonly DailyChallenge[];
  readonly history: readonly MatchRecord[];
}

/** Чистая сборка ViewModel (без DOM) для тестов/рендера. */
export function buildMetaViewModel(
  xp: number,
  history: readonly MatchRecord[],
  dayIndex = 0,
  challengeProgress?: Record<string, number>,
): MetaViewModel {
  const progress = progressFromXp(xp);
  return {
    progress,
    xpPercent: Math.max(0, Math.min(100, progress.progress * 100)),
    challenges: dailyChallenges(dayIndex, challengeProgress),
    history: recentMatches(history, 5),
  };
}

type Style = Record<string, string | number>;
const px = (v: number): string => `${v}px`;
const pct = (v: number): string => `${v}%`;

export function MetaHUD(props: MetaHUDProps): ReactElement {
  const design = props.design === undefined ? designSystem : props.design;
  const vm = buildMetaViewModel(props.xp, props.history, props.dayIndex ?? 0, props.challengeProgress);
  const { progress } = vm;
  const scale = design.typography.scale;
  const sp = design.spacing.scale;

  const panelStyle: Style = {
    display: "flex",
    flexDirection: "column",
    gap: px(sp[2]),
    padding: px(sp[2]),
    background: design.palette.surface,
    color: design.palette.text,
    border: `${px(design.spacing.borderWidth)} solid ${design.palette.border}`,
    borderRadius: px(design.spacing.radius.lg),
    boxShadow: design.spacing.shadow.md,
    fontFamily: design.typography.fontFamily.sans,
  };

  const barTrackStyle: Style = {
    width: pct(100),
    height: px(sp[1]),
    background: design.palette.bg,
    borderRadius: px(design.spacing.radius.pill),
    border: `${px(design.spacing.borderWidth)} solid ${design.palette.border}`,
    overflow: "hidden",
  };

  const barFillStyle: Style = {
    width: pct(vm.xpPercent),
    height: pct(100),
    background: design.palette.accent,
    borderRadius: px(design.spacing.radius.pill),
  };

  const chipStyle: Style = {
    padding: `${px(sp[1])} ${px(sp[2])}`,
    background: design.palette.surfaceAlt,
    color: design.palette.text,
    borderRadius: px(design.spacing.radius.pill),
    fontSize: px(scale.sm.sizePx),
    fontWeight: scale.sm.weight,
    lineHeight: px(scale.sm.lineHeightPx),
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

  return (
    <div style={panelStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: px(sp[1]) }}>
        <span style={{ fontSize: px(scale.lg.sizePx), fontWeight: scale.lg.weight, lineHeight: px(scale.lg.lineHeightPx) }}>
          {`Уровень ${progress.level}`}
        </span>
        <span style={chipStyle}>{progress.division.title}</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: px(sp[1]) }}>
        <div style={barTrackStyle}>
          <div style={barFillStyle} />
        </div>
        <span style={{ color: design.palette.textMuted, fontSize: px(scale.xs.sizePx), fontWeight: scale.xs.weight }}>
          {`XP: ${progress.xpIntoLevel} / ${progress.xpForNextLevel} (всего ${progress.totalXp})`}
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: px(sp[1]) }}>
        <span style={{ fontSize: px(scale.md.sizePx), fontWeight: scale.md.weight, lineHeight: px(scale.md.lineHeightPx) }}>
          Дневные челленджи
        </span>
        <div style={{ display: "flex", flexDirection: "column", gap: px(sp[1]) }}>
          {vm.challenges.map((c: DailyChallenge) => (
            <div key={c.id} style={cardStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: px(sp[1]) }}>
                <span style={{ fontSize: px(scale.sm.sizePx), fontWeight: scale.sm.weight }}>{c.title}</span>
                <span style={{ color: c.completed ? design.palette.success : design.palette.textMuted, fontSize: px(scale.xs.sizePx) }}>
                  {`${c.progress}/${c.target}`}
                </span>
              </div>
              <span style={{ color: design.palette.textMuted, fontSize: px(scale.xs.sizePx) }}>{c.description}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: px(sp[1]) }}>
        <span style={{ fontSize: px(scale.md.sizePx), fontWeight: scale.md.weight, lineHeight: px(scale.md.lineHeightPx) }}>
          Последние матчи
        </span>
        {vm.history.length === 0 ? (
          <span style={{ color: design.palette.textMuted, fontSize: px(scale.sm.sizePx) }}>Пока нет матчей</span>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: px(sp[1]) }}>
            {vm.history.map((r: MatchRecord) => (
              <div key={r.id} style={{ ...cardStyle, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontFamily: design.typography.fontFamily.mono, fontSize: px(scale.sm.sizePx) }}>
                  {`${r.finalScore[0]} : ${r.finalScore[1]}`}
                </span>
                <span style={{ color: design.palette.textMuted, fontSize: px(scale.xs.sizePx) }}>{r.id}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
