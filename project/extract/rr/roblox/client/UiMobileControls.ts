// roblox/client/UiMobileControls.ts — мобильный ввод-UI Roblox (H10.3): виртуальный стик,
// 3 основные кнопки (пас/удар/отбор) + спринт/смена, безопасные зоны, портрет/ландшафт,
// крупные хит-зоны, визуальное эхо ввода (только клиент, без физики) и индикатор автопереключения.
// Все цвета/размеры/тайминги — из mobileTokens/palette/typography (assets/design_system.json).

import type { ArcadeButton, ArcadeHint } from "./ArcadeInput";
import type { Lang } from "../shared/Locale";
import { t, tFormat } from "../shared/Locale";
import { UI_TOKENS } from "../shared/UiTokens";
import type { RobloxSound } from "./RobloxSound";
import { hexColor, makeLabel, paletteColor, typographySize, UI_FONT_BOLD } from "./UiKit";

export interface MobileControlHooks {
  onStick?: (x: number, z: number) => void;
  onButtonDown?: (button: ArcadeButton) => void;
  onButtonUp?: (button: ArcadeButton) => void;
  onSwipe?: (dx: number, dz: number) => void;
}

interface ControlButton {
  readonly button: ArcadeButton;
  readonly input: TextButton;
  readonly visual: Frame;
  readonly label: TextLabel;
  readonly defaultBg: Color3;
  readonly baseScale: number;
  flashUntil: number;
  pressed: boolean;
}

const SWIPE_MIN_DIST_RATIO = 0.4;
const SWIPE_WINDOW_S = 0.4;
const AUTO_SWITCH_SHOW_S = 1.2;

/** Мобильные контролы + визуальное эхо ввода и индикатор автопереключения. */
export class UiMobileControls {
  private readonly container: Frame;
  private readonly root: Frame;
  private readonly stickHit: Frame;
  private readonly stickVisual: Frame;
  private readonly knob: Frame;
  private readonly buttons: ControlButton[] = [];
  private readonly indicator: TextLabel;
  private readonly hooks: MobileControlHooks;
  private readonly sound: RobloxSound | undefined;
  private readonly mobile: boolean;

  private lang: Lang;
  private hints: readonly ArcadeHint[] = [];
  private reducedEffects = false;
  private echoButton: string | undefined = undefined;
  private echoUntil = 0;
  private stickEchoUntil = 0;
  private indicatorUntil = 0;
  private autoSwitchId: number | undefined = undefined;

  private stickActive = false;
  private originX = 0;
  private originY = 0;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragStartClock = 0;
  private dragMaxDist = 0;
  private lastViewportX = -1;
  private lastViewportY = -1;
  private portrait = false;

  constructor(parent: Instance, hooks: MobileControlHooks, sound: RobloxSound | undefined, lang: Lang, isMobile: boolean) {
    this.hooks = hooks;
    this.sound = sound;
    this.lang = lang;
    this.mobile = isMobile;

    const controls = new Instance("Frame");
    controls.Name = "MobileControls";
    controls.Size = UDim2.fromScale(1, 1);
    controls.Position = UDim2.fromScale(0, 0);
    controls.BackgroundTransparency = 1;
    controls.BorderSizePixel = 0;
    controls.ZIndex = 3;
    controls.Parent = parent;
    this.container = controls;

    const root = new Instance("Frame");
    root.Name = "ControlsLayer";
    root.Size = UDim2.fromScale(1, 1);
    root.BackgroundTransparency = 1;
    root.BorderSizePixel = 0;
    root.Parent = controls;
    this.root = root;

    // ── Стик (динамический центр + крупная хит-зона) ──
    const st = UI_TOKENS.mobileTokens.stick;
    const stickHit = new Instance("Frame");
    stickHit.Name = "StickHitArea";
    stickHit.Size = UDim2.fromOffset(st.hitAreaPx, st.hitAreaPx);
    stickHit.AnchorPoint = new Vector2(0, 1);
    stickHit.Position = new UDim2(0, UI_TOKENS.mobileTokens.safeZones.paddingPx, 1, -UI_TOKENS.mobileTokens.safeZones.paddingPx);
    stickHit.BackgroundColor3 = paletteColor("surface");
    stickHit.BackgroundTransparency = 1 - st.opacity;
    stickHit.BorderSizePixel = 0;
    stickHit.Active = true;
    stickHit.Parent = root;
    const hitCorner = new Instance("UICorner");
    hitCorner.CornerRadius = new UDim(1, 0);
    hitCorner.Parent = stickHit;
    this.stickHit = stickHit;

    const visual = new Instance("Frame");
    visual.Name = "StickBase";
    visual.Size = UDim2.fromOffset(st.diameterPx, st.diameterPx);
    visual.Position = UDim2.fromScale(0.5, 0.5);
    visual.AnchorPoint = new Vector2(0.5, 0.5);
    visual.BackgroundColor3 = paletteColor("surfaceAlt");
    visual.BackgroundTransparency = 1 - st.opacity;
    visual.BorderSizePixel = 0;
    visual.Parent = stickHit;
    const baseCorner = new Instance("UICorner");
    baseCorner.CornerRadius = new UDim(1, 0);
    baseCorner.Parent = visual;
    const baseStroke = new Instance("UIStroke");
    baseStroke.Color = paletteColor("border");
    baseStroke.Thickness = UI_TOKENS.spacing.borderWidth;
    baseStroke.Parent = visual;
    this.stickVisual = visual;

    const knob = new Instance("Frame");
    knob.Name = "Knob";
    knob.Size = UDim2.fromOffset(st.knobDiameterPx, st.knobDiameterPx);
    knob.Position = UDim2.fromScale(0.5, 0.5);
    knob.AnchorPoint = new Vector2(0.5, 0.5);
    knob.BackgroundColor3 = paletteColor("accent");
    knob.BackgroundTransparency = 0.15;
    knob.BorderSizePixel = 0;
    knob.Parent = stickHit;
    const knobCorner = new Instance("UICorner");
    knobCorner.CornerRadius = new UDim(1, 0);
    knobCorner.Parent = knob;
    this.knob = knob;

    stickHit.InputBegan.Connect((input) => {
      if (input.UserInputType !== Enum.UserInputType.Touch && input.UserInputType !== Enum.UserInputType.MouseButton1) return;
      this.stickActive = true;
      this.originX = input.Position.X;
      this.originY = input.Position.Y;
      this.dragStartX = input.Position.X;
      this.dragStartY = input.Position.Y;
      this.dragStartClock = os.clock();
      this.dragMaxDist = 0;
      this.stickEchoUntil = this.nowSec() + st.flashMs / 1000;
      if (!this.reducedEffects) {
        this.stickVisual.BackgroundColor3 = paletteColor("surfaceAlt");
        this.stickVisual.BackgroundTransparency = 1 - math.min(1, st.opacity + 0.15);
        this.knob.BackgroundColor3 = paletteColor("accentStrong");
      }
    });
    stickHit.InputChanged.Connect((input) => {
      if (!this.stickActive) return;
      if (input.UserInputType !== Enum.UserInputType.Touch && input.UserInputType !== Enum.UserInputType.MouseMovement) return;
      const radius = math.max(1, st.diameterPx * 0.5);
      const rawX = (input.Position.X - this.originX) / radius;
      const rawY = (input.Position.Y - this.originY) / radius;
      const len = math.sqrt(rawX * rawX + rawY * rawY);
      let nx = rawX;
      let ny = rawY;
      if (len > 1) {
        nx = rawX / len;
        ny = rawY / len;
      }
      const mag = math.min(1, len);
      let ox = nx;
      let oy = ny;
      if (mag < st.deadZone) {
        ox = 0;
        oy = 0;
      }
      this.knob.Position = UDim2.fromScale(0.5 + nx * 0.32, 0.5 + ny * 0.32);
      const ddx = input.Position.X - this.dragStartX;
      const ddy = input.Position.Y - this.dragStartY;
      const d = math.sqrt(ddx * ddx + ddy * ddy);
      if (d > this.dragMaxDist) this.dragMaxDist = d;
      if (this.hooks.onStick !== undefined) this.hooks.onStick(ox, oy);
    });
    stickHit.InputEnded.Connect((input) => {
      if (input.UserInputType !== Enum.UserInputType.Touch && input.UserInputType !== Enum.UserInputType.MouseButton1) return;
      if (!this.stickActive) return;
      this.stickActive = false;
      this.knob.Position = UDim2.fromScale(0.5, 0.5);
      if (this.hooks.onStick !== undefined) this.hooks.onStick(0, 0);
      const elapsed = os.clock() - this.dragStartClock;
      if (this.dragMaxDist >= st.diameterPx * SWIPE_MIN_DIST_RATIO && elapsed <= SWIPE_WINDOW_S) {
        const dx = input.Position.X - this.dragStartX;
        const dz = input.Position.Y - this.dragStartY;
        if (this.hooks.onSwipe !== undefined) this.hooks.onSwipe(dx, dz);
      }
    });

    // ── Кнопки: 3 основные + 2 вторичные ──
    const bt = UI_TOKENS.mobileTokens.buttons;
    this.addButton("A", "mobile.pass", bt.touchSizePx, "primary");
    this.addButton("B", "mobile.shoot", bt.touchSizePx, "primary");
    this.addButton("X", "mobile.tackle", bt.touchSizePx, "primary");
    this.addButton("Y", "mobile.sprint", bt.sizePx, "secondary");
    this.addButton("Z", "mobile.switch", bt.sizePx, "secondary");

    // ── Индикатор автопереключения игрока ──
    const ind = makeLabel(root, {
      name: "AutoSwitchIndicator",
      text: "",
      pos: new UDim2(0.5, 0, 0, UI_TOKENS.mobileTokens.safeZones.topPx + UI_TOKENS.hudTokens.scoreboard.heightPx),
      size: UDim2.fromOffset(260, 28),
      scale: "sm",
      colorHex: UI_TOKENS.palette.accent,
    });
    ind.Font = UI_FONT_BOLD;
    ind.TextStrokeTransparency = 0.3;
    ind.Visible = false;
    ind.ZIndex = 6;
    this.indicator = ind;

    this.applyLayoutFromCamera();
  }

  private nowSec(): number {
    return os.clock();
  }

  private addButton(button: ArcadeButton, localeKey: string, sizePx: number, kind: string): void {
    const bt = UI_TOKENS.mobileTokens.buttons;
    const hitSize = math.floor(sizePx * bt.hitAreaScale);
    const input = new Instance("TextButton");
    input.Name = "Btn_" + button;
    input.Size = UDim2.fromOffset(hitSize, hitSize);
    input.BackgroundTransparency = 1;
    input.Text = "";
    input.AutoButtonColor = false;
    input.BorderSizePixel = 0;
    input.Parent = this.root;

    const visual = new Instance("Frame");
    visual.Name = "Visual";
    visual.Size = UDim2.fromOffset(sizePx, sizePx);
    visual.Position = UDim2.fromScale(0.5, 0.5);
    visual.AnchorPoint = new Vector2(0.5, 0.5);
    const bg = kind === "primary" ? paletteColor("accent") : paletteColor("surfaceAlt");
    visual.BackgroundColor3 = bg;
    visual.BackgroundTransparency = 1 - bt.opacity;
    visual.BorderSizePixel = 0;
    visual.Parent = input;
    const corner = new Instance("UICorner");
    corner.CornerRadius = new UDim(1, 0);
    corner.Parent = visual;
    const stroke = new Instance("UIStroke");
    stroke.Color = kind === "primary" ? paletteColor("accentStrong") : paletteColor("border");
    stroke.Thickness = UI_TOKENS.spacing.borderWidth;
    stroke.Parent = visual;

    const label = makeLabel(visual, {
      name: "Label",
      text: t(this.lang, localeKey),
      pos: UDim2.fromScale(0.5, 0.5),
      size: UDim2.fromScale(0.9, 0.9),
      scale: "xs",
      colorHex: kind === "primary" ? UI_TOKENS.palette.bg : UI_TOKENS.palette.text,
    });
    label.Font = UI_FONT_BOLD;
    label.TextSize = bt.iconSizePx;
    label.TextScaled = true;

    const rec: ControlButton = {
      button,
      input,
      visual,
      label,
      defaultBg: bg,
      baseScale: 1,
      flashUntil: 0,
      pressed: false,
    };
    this.buttons.push(rec);

    input.InputBegan.Connect((inp) => {
      if (inp.UserInputType !== Enum.UserInputType.Touch && inp.UserInputType !== Enum.UserInputType.MouseButton1) return;
      if (rec.pressed) return;
      rec.pressed = true;
      this.echoButton = button;
      this.echoUntil = this.nowSec() + bt.flashMs / 1000;
      if (this.sound !== undefined) this.sound.play("ui_click");
      if (!this.reducedEffects) {
        rec.visual.BackgroundColor3 = paletteColor("accent");
        rec.visual.BackgroundTransparency = 0.05;
        rec.visual.Size = UDim2.fromOffset(sizePx * bt.pressScale, sizePx * bt.pressScale);
        rec.label.TextColor3 = paletteColor("bg");
      }
      if (this.hooks.onButtonDown !== undefined) this.hooks.onButtonDown(button);
    });
    input.InputEnded.Connect((inp) => {
      if (inp.UserInputType !== Enum.UserInputType.Touch && inp.UserInputType !== Enum.UserInputType.MouseButton1) return;
      if (!rec.pressed) return;
      rec.pressed = false;
      this.echoButton = undefined;
      if (!this.reducedEffects) {
        rec.flashUntil = this.nowSec() + bt.flashMs / 1000;
      } else {
        rec.visual.BackgroundColor3 = rec.defaultBg;
        rec.visual.BackgroundTransparency = 1 - bt.opacity;
        rec.visual.Size = UDim2.fromOffset(sizePx, sizePx);
        rec.label.TextColor3 = kind === "primary" ? paletteColor("bg") : paletteColor("text");
      }
      if (this.hooks.onButtonUp !== undefined) this.hooks.onButtonUp(button);
    });
  }

  private buttonByLetter(letter: ArcadeButton): ControlButton | undefined {
    for (let i = 0; i < this.buttons.size(); i++) {
      if (this.buttons[i].button === letter) return this.buttons[i];
    }
    return undefined;
  }

  private layoutButtons(portrait: boolean): void {
    const bt = UI_TOKENS.mobileTokens.buttons;
    const pad = UI_TOKENS.mobileTokens.safeZones.paddingPx;
    const gapPx = bt.gapPx;
    const primary = bt.touchSizePx;
    const secondary = bt.sizePx;
    const shoot = this.buttonByLetter("B");
    const pass = this.buttonByLetter("A");
    const tackle = this.buttonByLetter("X");
    const sprint = this.buttonByLetter("Y");
    const sw = this.buttonByLetter("Z");

    if (shoot !== undefined) {
      shoot.input.AnchorPoint = new Vector2(1, 1);
      shoot.input.Position = new UDim2(1, -pad, 1, -pad);
    }
    if (pass !== undefined) {
      pass.input.AnchorPoint = new Vector2(1, 1);
      if (portrait) {
        pass.input.Position = new UDim2(1, -pad - primary - gapPx, 1, -pad);
      } else {
        pass.input.Position = new UDim2(1, -pad - primary - gapPx, 1, -pad - primary * 0.55);
      }
    }
    if (tackle !== undefined) {
      tackle.input.AnchorPoint = new Vector2(1, 1);
      if (portrait) {
        tackle.input.Position = new UDim2(1, -pad - primary - gapPx, 1, -pad - primary - gapPx);
      } else {
        tackle.input.Position = new UDim2(1, -pad, 1, -pad - primary - gapPx);
      }
    }
    if (sprint !== undefined) {
      sprint.input.AnchorPoint = new Vector2(1, 1);
      sprint.input.Position = new UDim2(1, -pad - primary - gapPx, 1, -pad - (primary + gapPx) * 2);
    }
    if (sw !== undefined) {
      sw.input.AnchorPoint = new Vector2(1, 1);
      sw.input.Position = new UDim2(1, -pad, 1, -pad - (primary + gapPx) * 2);
    }
    if (secondary < 0) return;
  }

  private applyLayoutFromCamera(): void {
    let vx = 1280;
    let vy = 720;
    const [ok, camera] = pcall(() => game.GetService("Workspace").CurrentCamera);
    if (ok && camera !== undefined) {
      const v = camera.ViewportSize;
      vx = v.X;
      vy = v.Y;
    }
    if (vx === this.lastViewportX && vy === this.lastViewportY) return;
    this.lastViewportX = vx;
    this.lastViewportY = vy;
    const portrait = vy > vx;
    this.portrait = portrait;
    this.layoutButtons(portrait);
  }

  isPortrait(): boolean {
    return this.portrait;
  }

  isMobile(): boolean {
    return this.mobile;
  }

  setVisible(visible: boolean): void {
    this.container.Visible = visible;
    if (!visible) {
      if (this.stickActive && this.hooks.onStick !== undefined) this.hooks.onStick(0, 0);
      this.stickActive = false;
      this.knob.Position = UDim2.fromScale(0.5, 0.5);
    }
  }

  setReducedEffects(reduced: boolean): void {
    this.reducedEffects = reduced;
    if (reduced) {
      const bt = UI_TOKENS.mobileTokens.buttons;
      for (let i = 0; i < this.buttons.size(); i++) {
        const b = this.buttons[i];
        b.visual.BackgroundColor3 = b.defaultBg;
        b.visual.BackgroundTransparency = 1 - bt.opacity;
        b.label.TextColor3 = b.button === "A" || b.button === "B" || b.button === "X" ? paletteColor("bg") : paletteColor("text");
      }
    }
  }

  setLang(lang: Lang): void {
    this.lang = lang;
    this.refreshLabels();
  }

  setHints(hints: readonly ArcadeHint[]): void {
    this.hints = hints;
    this.refreshLabels();
  }

  private hintFor(button: ArcadeButton): string | undefined {
    for (let i = 0; i < this.hints.size(); i++) {
      const h = this.hints[i];
      if (h.button === button) return this.lang === "ru" ? h.ru : h.en;
    }
    return undefined;
  }

  private refreshLabels(): void {
    for (let i = 0; i < this.buttons.size(); i++) {
      const b = this.buttons[i];
      const hint = this.hintFor(b.button);
      if (hint !== undefined) {
        b.label.Text = hint;
      } else if (b.button === "A") b.label.Text = t(this.lang, "mobile.pass");
      else if (b.button === "B") b.label.Text = t(this.lang, "mobile.shoot");
      else if (b.button === "X") b.label.Text = t(this.lang, "mobile.tackle");
      else if (b.button === "Y") b.label.Text = t(this.lang, "mobile.sprint");
      else b.label.Text = t(this.lang, "mobile.switch");
    }
    if (this.autoSwitchId !== undefined) {
      this.indicator.Text = tFormat(this.lang, "echo.autoSwitch", "id", tostring(this.autoSwitchId));
    }
  }

  /** Индикатор автопереключения игрока (клиентский визуал). */
  setAutoSwitch(playerId: number | undefined): void {
    this.autoSwitchId = playerId;
    if (playerId === undefined) {
      this.indicator.Visible = false;
      return;
    }
    this.indicator.Text = tFormat(this.lang, "echo.autoSwitch", "id", tostring(playerId));
    this.indicator.Visible = true;
    this.indicatorUntil = this.nowSec() + AUTO_SWITCH_SHOW_S;
  }

  /** Текущее визуальное эхо (для HUD-контракта B). */
  getEchoButton(): string | undefined {
    return this.echoButton;
  }

  isStickActive(): boolean {
    return this.stickActive;
  }

  /** Тик UI: сброс вспышек эха, скрытие индикатора, пересчёт раскладки при повороте. */
  tick(dt: number): void {
    const now = this.nowSec();
    this.applyLayoutFromCamera();
    const bt = UI_TOKENS.mobileTokens.buttons;
    const st = UI_TOKENS.mobileTokens.stick;
    if (!this.reducedEffects) {
      if (!this.stickActive && this.stickEchoUntil > 0 && now >= this.stickEchoUntil) {
        this.stickEchoUntil = 0;
        this.stickVisual.BackgroundColor3 = paletteColor("surfaceAlt");
        this.stickVisual.BackgroundTransparency = 1 - st.opacity;
        this.knob.BackgroundColor3 = paletteColor("accent");
      }
      for (let i = 0; i < this.buttons.size(); i++) {
        const b = this.buttons[i];
        if (!b.pressed && b.flashUntil > 0 && now >= b.flashUntil) {
          b.flashUntil = 0;
          b.visual.BackgroundColor3 = b.defaultBg;
          b.visual.BackgroundTransparency = 1 - bt.opacity;
          const sz = b.button === "A" || b.button === "B" || b.button === "X" ? bt.touchSizePx : bt.sizePx;
          b.visual.Size = UDim2.fromOffset(sz, sz);
          b.label.TextColor3 = b.button === "A" || b.button === "B" || b.button === "X" ? paletteColor("bg") : paletteColor("text");
        }
      }
    }
    if (this.indicator.Visible && now >= this.indicatorUntil) {
      this.indicator.Visible = false;
    }
    if (dt < 0) return;
  }

  dispose(): void {
    this.container.Destroy();
  }
}
