// client/studioEntry.tsx — M10-шаг2: React-entry Студии (Vite dev-сервер, без Roblox).
// Полифилл Luau-глобалей — ДО первых вызовов stepBall (в useEffect рендера).
import { installLuauPolyfills } from "./luauPolyfill";
import { useState, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { StudioUI } from "./ui/StudioUI";
import { AimPreview } from "./ui/AimPreview";
import { MemeBuilderPanel } from "./ui/MemeBuilderPanel";
import {
  applyFieldChange,
  createStudioApp,
  selectFormat,
  selectModule,
  type StudioAppState,
  type StudioValidation,
} from "../studio/StudioApp";

installLuauPolyfills();

function StudioRoot(): ReactElement {
  const [state, setState] = useState<StudioAppState>(() => createStudioApp());
  const [validation, setValidation] = useState<StudioValidation | null>(null);

  return (
    <div>
      <StudioUI
        overrides={state.overrides}
        activeModuleId={state.activeModuleId}
        activeFormatId={state.activeFormatId}
        onChange={(change) => {
          const r = applyFieldChange(state, change);
          setState(r.state);
          setValidation(r.validation);
        }}
        onSelectModule={(moduleId) => {
          setState((s) => selectModule(s, moduleId));
        }}
        onSelectFormat={(formatId) => {
          const r = selectFormat(state, formatId);
          setState(r.state);
          setValidation(r.validation);
        }}
        aimPreview={<AimPreview state={state} />}
        extraPanel={<MemeBuilderPanel />}
      />
      {validation === null || validation.ok ? null : (
        <div
          style={{
            color: "#e05a5a",
            padding: "8px 16px",
            fontFamily: "monospace",
            fontSize: 13,
          }}
        >
          {validation.error}
        </div>
      )}
    </div>
  );
}

const host = document.getElementById("root");
if (host !== null) {
  createRoot(host).render(<StudioRoot />);
}
