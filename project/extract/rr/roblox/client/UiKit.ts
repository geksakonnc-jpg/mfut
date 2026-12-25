// roblox/client/UiKit.ts — строительные блоки Roblox UI по токенам assets/design_system.json (H10.3).
// Только слой 4: цвета/шрифты/размеры берутся из UiTokens (без хардкод-литералов в экранах).

import { buttonState, paletteHex, radius, space, typography, UI_TOKENS, type TypographyToken } from "../shared/UiTokens";

/** Единственная точка маппинга токенов шрифтов на Roblox Enum.Font. */
export const UI_FONT_BOLD = Enum.Font.GothamBold;
export const UI_FONT_MEDIUM = Enum.Font.GothamMedium;

/** Hex-токен design_system → Color3. */
export function hexColor(hex: string): Color3 {
  return Color3.fromHex(hex);
}

/** Цвет палитры по имени токена. */
export function paletteColor(name: string): Color3 {
  return hexColor(paletteHex(name));
}

/** Цвет команды (0/1) из palette.team с fallback на текст. */
export function teamColor(teamId: number, alt: boolean): Color3 {
  const team = UI_TOKENS.palette.team as unknown as Record<string, string>;
  if (alt) {
    const altColors = UI_TOKENS.a11yTokens.colorBlindness.alternativeTeamColors as unknown as Record<string, string>;
    const a = altColors[tostring(teamId)];
    if (a !== undefined) return hexColor(a);
  }
  const v = team[tostring(teamId)];
  return hexColor(v !== undefined ? v : UI_TOKENS.palette.text);
}

export function typographySize(scale: string): number {
  const t: TypographyToken = typography(scale);
  return t.sizePx;
}

export function fontForScale(scale: string): Enum.Font {
  const t = typography(scale);
  return t.weight >= 700 ? UI_FONT_BOLD : UI_FONT_MEDIUM;
}

export interface LabelOptions {
  readonly name: string;
  readonly text: string;
  readonly pos: UDim2;
  readonly size: UDim2;
  readonly scale: string;
  readonly colorHex?: string;
  readonly alignment?: Enum.TextXAlignment;
  readonly transparency?: number;
}

/** Текстовый лейбл по токенам типографики/палитры. */
export function makeLabel(parent: Instance, opts: LabelOptions): TextLabel {
  const lbl = new Instance("TextLabel");
  lbl.Name = opts.name;
  lbl.Size = opts.size;
  lbl.Position = opts.pos;
  lbl.AnchorPoint = new Vector2(0.5, 0.5);
  lbl.BackgroundTransparency = 1;
  lbl.BorderSizePixel = 0;
  lbl.Font = fontForScale(opts.scale);
  lbl.TextSize = typographySize(opts.scale);
  lbl.TextColor3 = hexColor(opts.colorHex !== undefined ? opts.colorHex : UI_TOKENS.palette.text);
  lbl.TextTransparency = opts.transparency !== undefined ? opts.transparency : 0;
  lbl.TextStrokeTransparency = 1;
  lbl.TextWrapped = true;
  lbl.TextXAlignment = opts.alignment !== undefined ? opts.alignment : Enum.TextXAlignment.Center;
  lbl.TextYAlignment = Enum.TextYAlignment.Center;
  lbl.Text = opts.text;
  lbl.Parent = parent;
  return lbl;
}

export interface PanelOptions {
  readonly name: string;
  readonly pos: UDim2;
  readonly size: UDim2;
  readonly bgHex?: string;
  readonly transparency?: number;
  readonly radiusName?: string;
  readonly borderHex?: string;
  readonly borderThickness?: number;
  readonly anchor?: Vector2;
}

/** Панель по токенам палитры/радиусов. */
export function makePanel(parent: Instance, opts: PanelOptions): Frame {
  const f = new Instance("Frame");
  f.Name = opts.name;
  f.Size = opts.size;
  f.Position = opts.pos;
  if (opts.anchor !== undefined) f.AnchorPoint = opts.anchor;
  f.BackgroundColor3 = hexColor(opts.bgHex !== undefined ? opts.bgHex : UI_TOKENS.palette.surface);
  f.BackgroundTransparency = opts.transparency !== undefined ? opts.transparency : 0;
  f.BorderSizePixel = 0;
  const corner = new Instance("UICorner");
  corner.CornerRadius = new UDim(0, radius(opts.radiusName !== undefined ? opts.radiusName : "md"));
  corner.Parent = f;
  if (opts.borderHex !== undefined) {
    const stroke = new Instance("UIStroke");
    stroke.Color = hexColor(opts.borderHex);
    stroke.Thickness = opts.borderThickness !== undefined ? opts.borderThickness : UI_TOKENS.spacing.borderWidth;
    stroke.Parent = f;
  }
  f.Parent = parent;
  return f;
}

export type UiButtonVariant = "primary" | "secondary" | "danger" | "ghost";

export interface ButtonOptions {
  readonly name: string;
  readonly text: string;
  readonly pos: UDim2;
  readonly size: UDim2;
  readonly variant?: UiButtonVariant;
  readonly anchor?: Vector2;
  readonly scale?: string;
}

/** Кнопка: состояния и цвета из button.states / palette.*, радиус из spacing.radius. */
export function makeButton(parent: Instance, opts: ButtonOptions): TextButton {
  const btn = new Instance("TextButton");
  btn.Name = opts.name;
  btn.Size = opts.size;
  btn.Position = opts.pos;
  if (opts.anchor !== undefined) btn.AnchorPoint = opts.anchor;
  btn.AutoButtonColor = false;
  btn.BorderSizePixel = 0;
  btn.TextWrapped = true;
  btn.TextScaled = false;
  btn.Font = fontForScale(opts.scale !== undefined ? opts.scale : "md");
  btn.TextSize = typographySize(opts.scale !== undefined ? opts.scale : "md");
  btn.Text = opts.text;
  styleButton(btn, opts.variant !== undefined ? opts.variant : "secondary", "default");
  const corner = new Instance("UICorner");
  corner.CornerRadius = new UDim(0, radius("md"));
  corner.Parent = btn;
  btn.Parent = parent;
  return btn;
}

/** Перекрасить кнопку по состоянию (default/hover/active/disabled/focus) и варианту. */
export function styleButton(btn: TextButton, variant: UiButtonVariant, stateName: string): void {
  const st = buttonState(stateName);
  if (variant === "primary") {
    btn.BackgroundColor3 = paletteColor("accent");
    btn.TextColor3 = paletteColor("bg");
  } else if (variant === "danger") {
    btn.BackgroundColor3 = paletteColor("danger");
    btn.TextColor3 = paletteColor("bg");
  } else if (variant === "ghost") {
    btn.BackgroundColor3 = paletteColor("surface");
    btn.TextColor3 = paletteColor("textMuted");
  } else {
    btn.BackgroundColor3 = hexColor(st.bg);
    btn.TextColor3 = hexColor(st.fg);
  }
  if (stateName === "disabled") {
    btn.TextTransparency = 1 - st.opacity;
  } else {
    btn.TextTransparency = 0;
  }
}

export function setLabelText(lbl: TextLabel, text: string): void {
  lbl.Text = text;
}

export function setButtonText(btn: TextButton, text: string): void {
  btn.Text = text;
}

/** Затемняющая подложка оверлея (полный экран) по palette.bg. */
export function makeOverlay(parent: Instance, name: string, transparency: number): Frame {
  const f = new Instance("Frame");
  f.Name = name;
  f.Size = UDim2.fromScale(1, 1);
  f.Position = UDim2.fromScale(0, 0);
  f.BackgroundColor3 = paletteColor("bg");
  f.BackgroundTransparency = transparency;
  f.BorderSizePixel = 0;
  f.Active = true;
  f.Visible = false;
  f.ZIndex = 5;
  f.Parent = parent;
  return f;
}

/** Прозрачный полноэкранный контейнер с UIScale (масштаб UI из a11yTokens.uiScale). */
export function makeUiRoot(gui: ScreenGui): { readonly root: Frame; readonly scale: UIScale } {
  const root = new Instance("Frame");
  root.Name = "UiRoot";
  root.Size = UDim2.fromScale(1, 1);
  root.Position = UDim2.fromScale(0, 0);
  root.BackgroundTransparency = 1;
  root.BorderSizePixel = 0;
  root.Parent = gui;
  const scale = new Instance("UIScale");
  scale.Scale = UI_TOKENS.a11yTokens.uiScale.default;
  scale.Parent = root;
  return { root, scale };
}

/** Шаг отступа из spacing.scale (для layout-ов). */
export function gap(step: number): number {
  return space(step);
}
