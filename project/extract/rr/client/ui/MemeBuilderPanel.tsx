// client/ui/MemeBuilderPanel.tsx — MEM-03 (C12): UI конструктора мемов в Студии.
// Состояние — внутри панели (хуки); логика — studio/memeBuilder (чистая, тестируемая).
// CRUD + фильтры + валидация (MEM-01) + copyrightSafe + «Тест триггера» (включая training).
import { useState } from "react";
import type { ReactElement } from "react";
import {
  addMeme,
  createMemeBuilder,
  filteredMemes,
  findMeme,
  lintCopyrightSafe,
  removeMeme,
  selectMeme,
  setMemeFilter,
  testTrigger,
  updateMeme,
  validateBuilder,
  type MemeBuilderState,
} from "../../studio/memeBuilder";
import { designSystem, type DesignSystem } from "./MatchHUD";
import type { CommentaryMeme, SituationalMeme } from "../../presentation/memesCatalog";

export interface MemeBuilderPanelProps {
  readonly design?: DesignSystem;
}

const EVENT_TYPES = ["goal", "gk_save", "tackle_hit", "foul", "pass", "half_time"];
const TRIGGER_OPTIONS = ["", "goal", "pass", "celebration", "quote", "blunder", "foul", "save", "tackle"];
const ERA_OPTIONS = ["", "70s", "80s", "90s", "00s", "10s", "20s", "world"];
const SCOPE_OPTIONS = ["", "intl", "local"];

const inputCss: Record<string, string | number> = {
  background: "#141a20",
  color: "#e7edf3",
  border: "1px solid #2a3540",
  borderRadius: 6,
  padding: "4px 8px",
  fontFamily: "monospace",
  fontSize: 13,
};

const btnCss = (design: DesignSystem, primary = false): Record<string, string | number> => ({
  background: primary ? design.palette.accent : design.palette.surfaceAlt,
  color: primary ? "#ffffff" : design.palette.text,
  border: `1px solid ${primary ? design.palette.accent : design.palette.border}`,
  borderRadius: design.button.sizes.md.heightPx / 2,
  padding: "6px 14px",
  fontSize: 13,
  cursor: "pointer",
});

function selectCss(design: DesignSystem): Record<string, string> {
  return { ...inputCss, borderColor: design.palette.border };
}

export function MemeBuilderPanel(props: MemeBuilderPanelProps): ReactElement {
  const design = props.design ?? designSystem;
  const [state, setState] = useState<MemeBuilderState>(() => createMemeBuilder());
  const [eventType, setEventType] = useState("goal");
  const [testMode, setTestMode] = useState("arcade");
  const [testFormat, setTestFormat] = useState("3v3");
  const [testResult, setTestResult] = useState<string>("—");

  const rows = filteredMemes(state);
  const selected = state.selectedId !== null ? findMeme(state, state.selectedId) : undefined;
  const errors = validateBuilder(state);
  const lint = lintCopyrightSafe(state);

  const patchSelected = (patch: Partial<SituationalMeme>): void => {
    if (state.selectedId === null) return;
    setState((s) => updateMeme(s, state.selectedId as string, patch));
  };

  const fp = selected?.frequencyProfile ?? { arcade: 0, standard: 0, ranked: 0 };

  return (
    <section
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        padding: 16,
        background: design.palette.surfaceAlt,
        border: `1px solid ${design.palette.accent}`,
        borderRadius: 12,
      }}
    >
      <span style={{ fontSize: 18, fontWeight: 700, color: design.palette.text }}>
        C12 · Конструктор мемов (MEM-03)
      </span>
      <span style={{ fontSize: 12, color: design.palette.textMuted }}>
        {`situational ${state.situational.memes.length} · commentary ${state.commentary.memes.length} · валидация: ${errors.length === 0 ? "OK" : `${errors.length} ошиб.`} · copyright: ${lint.length === 0 ? "OK" : `${lint.length} ошиб.`}`}
      </span>

      {/* Фильтры */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <span style={{ fontSize: 12, color: design.palette.textMuted }}>Фильтр:</span>
        <select
          style={selectCss(design)}
          value={state.filter.scope}
          onChange={(e) => setState((s) => setMemeFilter(s, { scope: e.currentTarget.value }))}
        >
          {SCOPE_OPTIONS.map((o) => (
            <option key={o} value={o}>{o === "" ? "scope: все" : o}</option>
          ))}
        </select>
        <select
          style={selectCss(design)}
          value={state.filter.era}
          onChange={(e) => setState((s) => setMemeFilter(s, { era: e.currentTarget.value }))}
        >
          {ERA_OPTIONS.map((o) => (
            <option key={o} value={o}>{o === "" ? "era: все" : o}</option>
          ))}
        </select>
        <select
          style={selectCss(design)}
          value={state.filter.trigger}
          onChange={(e) => setState((s) => setMemeFilter(s, { trigger: e.currentTarget.value }))}
        >
          {TRIGGER_OPTIONS.map((o) => (
            <option key={o} value={o}>{o === "" ? "trigger: все" : o}</option>
          ))}
        </select>
        <button type="button" style={btnCss(design)} onClick={() => setState((s) => addMeme(s, "situational").state)}>
          + situational
        </button>
        <button type="button" style={btnCss(design)} onClick={() => setState((s) => addMeme(s, "commentary").state)}>
          + commentary
        </button>
      </div>

      {/* Список */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 6 }}>
        {rows.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setState((s) => selectMeme(s, r.id))}
            style={{
              textAlign: "left",
              background: r.id === state.selectedId ? design.palette.accent : design.palette.bg,
              color: design.palette.text,
              border: `1px solid ${design.palette.border}`,
              borderRadius: 8,
              padding: "6px 8px",
              fontSize: 12,
              cursor: "pointer",
              opacity: r.enabled ? 1 : 0.55,
            }}
          >
            <div style={{ fontFamily: "monospace" }}>{r.id}</div>
            <div style={{ color: design.palette.textMuted }}>
              {`${r.kind} · ${r.trigger} · ${r.rarity} · ${r.era}`}
            </div>
          </button>
        ))}
      </div>

      {/* Редактор выбранного */}
      {selected === undefined ? (
        <span style={{ color: design.palette.textMuted, fontSize: 13 }}>Мем не выбран.</span>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: design.palette.text }}>
            {selected.id}
            <span style={{ marginLeft: 8, fontSize: 12, color: design.palette.textMuted }}>
              {"ключ: " + (state.selectedId !== null && "displayKey" in selected ? (selected as SituationalMeme).displayKey : (selected as CommentaryMeme).captionKey)}
            </span>
          </span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <label style={{ fontSize: 12, color: design.palette.textMuted }}>
              enabled
              <input
                type="checkbox"
                checked={selected.enabled}
                onChange={(e) => patchSelected({ enabled: e.currentTarget.checked })}
                style={{ marginLeft: 6, width: 16, height: 16 }}
              />
            </label>
            <select
              style={selectCss(design)}
              value={selected.trigger}
              onChange={(e) => patchSelected({ trigger: e.currentTarget.value })}
            >
              {TRIGGER_OPTIONS.filter((o) => o !== "").map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
            <select
              style={selectCss(design)}
              value={selected.rarity}
              onChange={(e) => patchSelected({ rarity: e.currentTarget.value })}
            >
              {["common", "rare", "epic", "legendary"].map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
            <select
              style={selectCss(design)}
              value={selected.era}
              onChange={(e) => patchSelected({ era: e.currentTarget.value })}
            >
              {ERA_OPTIONS.filter((o) => o !== "").map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
            <select
              style={selectCss(design)}
              value={selected.scope}
              onChange={(e) => patchSelected({ scope: e.currentTarget.value as "intl" | "local" })}
            >
              <option value="intl">intl</option>
              <option value="local">local</option>
            </select>
          </div>
          {/* Частота по режимам (ползунки-числа) */}
          <div style={{ display: "flex", gap: 12, alignItems: "center", fontSize: 12, color: design.palette.textMuted }}>
            <span>frequencyProfile:</span>
            {(["arcade", "standard", "ranked"] as const).map((k) => (
              <label key={k}>
                {k}
                <input
                  type="number"
                  min={0}
                  max={1}
                  step={0.01}
                  value={fp[k]}
                  onChange={(e) =>
                    patchSelected({ frequencyProfile: { ...fp, [k]: Number(e.currentTarget.value) } })
                  }
                  style={{ ...inputCss, width: 74, marginLeft: 4 }}
                />
              </label>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              style={btnCss(design, true)}
              onClick={() => setState((s) => removeMeme(s, s.selectedId as string))}
            >
              Удалить
            </button>
          </div>
        </div>
      )}

      {/* Тест триггера */}
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: design.palette.text }}>Тест триггера (Полигон):</span>
        <select style={selectCss(design)} value={eventType} onChange={(e) => setEventType(e.currentTarget.value)}>
          {EVENT_TYPES.map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
        <select style={selectCss(design)} value={testMode} onChange={(e) => setTestMode(e.currentTarget.value)}>
          {["arcade", "standard", "ranked", "training"].map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
        <select style={selectCss(design)} value={testFormat} onChange={(e) => setTestFormat(e.currentTarget.value)}>
          {["3v3", "5v5", "11v11"].map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
        <button
          type="button"
          style={btnCss(design, true)}
          onClick={() => {
            const shown = testTrigger(state, eventType, {
              mode: testMode as "arcade" | "standard" | "ranked" | "training",
              format: testFormat,
            });
            setTestResult(
              shown === null
                ? "нет кандидатов (фильтры enabled/format/trigger)"
                : `${shown.id} → ${shown.textKey} (${shown.rarity}, ${shown.kind})`,
            );
          }}
        >
          Запустить
        </button>
        <span style={{ fontSize: 13, fontFamily: "monospace", color: design.palette.text }}>{testResult}</span>
      </div>

      {/* Ошибки валидации/линта */}
      {errors.length > 0 || lint.length > 0 ? (
        <div style={{ fontSize: 12, color: "#e05a5a", fontFamily: "monospace", maxHeight: 120, overflowY: "auto" }}>
          {errors.slice(0, 12).map((e, i) => (
            <div key={`v${i}`}>{`validate: ${e}`}</div>
          ))}
          {lint.slice(0, 12).map((e, i) => (
            <div key={`l${i}`}>{`copyright: ${e}`}</div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
