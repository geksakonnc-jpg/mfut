// client/ui/AimPreview.tsx — M10-шаг2: окно предпросмотра тестового удара (DoD M10:
// «изменение grass_wet.mu … в UI мгновенно перестраивает траекторию без перезапуска»).
// Две панели: вид сверху (поле x×z + траектория) и профиль высот (x×y). Пересчёт — на каждый state.
import { useEffect, useRef } from "react";
import type { ReactElement } from "react";
import { computeShotTrajectory, type AimShotTrajectory } from "../../studio/aimPreview";
import { polygonOptionsFor, type StudioAppState } from "../../studio/StudioApp";
import type { Ctx2D } from "../polygon/PolygonScene";
import { designSystem, type DesignSystem } from "./MatchHUD";

export interface AimPreviewProps {
  readonly state: StudioAppState;
  readonly design?: DesignSystem;
  readonly width?: number;
  readonly height?: number;
}

/** Рисование траектории в структурный ctx (без DOM-специфики — тестируемо стабом). */
export function drawAimPreview(
  ctx: Ctx2D,
  state: StudioAppState,
  design: DesignSystem,
): AimShotTrajectory {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const opts = polygonOptionsFor(state);
  const traj = computeShotTrajectory(state.overrides);

  ctx.fillStyle = design.palette.surfaceAlt;
  ctx.fillRect(0, 0, w, h);

  const pad = 12;
  const topH = Math.floor(h * 0.55);
  // ── Вид сверху: поле (x → вправо, z → вниз) ──
  const fieldW = w - pad * 2;
  const fieldH = topH - pad * 2;
  const sx = fieldW / (opts.fieldHalfX * 2);
  const sz = fieldH / (opts.fieldHalfZ * 2);
  const toTop = (x: number, z: number): [number, number] => [
    pad + (x + opts.fieldHalfX) * sx,
    pad + (z + opts.fieldHalfZ) * sz,
  ];

  ctx.strokeStyle = design.palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  const [fx0, fy0] = toTop(-opts.fieldHalfX, -opts.fieldHalfZ);
  ctx.moveTo(fx0, fy0);
  ctx.lineTo(fx0 + fieldW, fy0);
  ctx.lineTo(fx0 + fieldW, fy0 + fieldH);
  ctx.lineTo(fx0, fy0 + fieldH);
  ctx.closePath();
  ctx.stroke();

  // Траектория сверху (x,z)
  ctx.strokeStyle = design.palette.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  traj.points.forEach((p, i) => {
    const [px, py] = toTop(p.x, p.z);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // ── Профиль высот (x → вправо, y → вверх) ──
  const profTop = topH + pad;
  const profH = h - profTop - pad;
  const maxY = Math.max(traj.peakY, 0.5) * 1.2;
  const toProf = (x: number, y: number): [number, number] => [
    pad + ((x + opts.fieldHalfX) / (opts.fieldHalfX * 2)) * fieldW,
    profTop + profH - (y / maxY) * profH,
  ];
  ctx.strokeStyle = design.palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  const [gx0, gy] = toProf(-opts.fieldHalfX, 0);
  const [gx1] = toProf(opts.fieldHalfX, 0);
  ctx.moveTo(gx0, gy);
  ctx.lineTo(gx1, gy);
  ctx.stroke();

  ctx.strokeStyle = design.states.ok;
  ctx.lineWidth = 2;
  ctx.beginPath();
  traj.points.forEach((p, i) => {
    const [px, py] = toProf(p.x, p.y);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  ctx.fillStyle = design.palette.textMuted;
  ctx.font = "11px monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(
    `aim-preview: ${traj.surfaceId} · дальность ${traj.rangeX.toFixed(1)} м · пик ${traj.peakY.toFixed(2)} м · ${traj.ticks} тиков${traj.landed ? "" : " (не приземлился)"}`,
    pad,
    h - pad - 12,
  );
  return traj;
}

export function AimPreview(props: AimPreviewProps): ReactElement {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const design = props.design ?? designSystem;
  const state = props.state;
  useEffect(() => {
    const canvas = ref.current;
    if (canvas === null) return;
    const ctx = canvas.getContext("2d");
    if (ctx === null) return;
    drawAimPreview(ctx as unknown as Ctx2D, state, design);
  }, [state, design]);
  return (
    <canvas
      ref={ref}
      width={props.width ?? 640}
      height={props.height ?? 260}
      style={{ width: "100%", borderRadius: 8, border: `1px solid ${design.palette.border}` }}
    />
  );
}
