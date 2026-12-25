// replay/ReplaySession.ts — запись входов и воспроизведение матча с нуля (T2).
// Чистый детерминированный TS strict: без движков/DOM/IO/Set/Map/RegExp/времени/случайности.
// Один сид → один матч: боты и RNG детерминированы seed из MatchOptions/MatchState,
// реплей прогоняет ровно те же InputFrame[] по тикам через тот же MatchSim.stepInput.
import type { InputFrame, MatchSnapshot } from "../shared/contracts";
import type { ImmutableConfig } from "../core/config/types";
import {
  MatchSim,
  createMatchState,
  hashMatchState,
  stateFingerprint,
  toMatchSnapshot,
  type MatchOptions,
  type MatchState,
} from "../core/sim/MatchSim";
import {
  StateHistory,
  cloneMatchSnapshot,
  snapshotsBitEqual,
} from "../core/replay/StateHistory";
import { ReplayController, type ReplayOutput } from "../presentation/ReplayController";

/** Версия формата записи реплея. */
export const REPLAY_RECORDING_VERSION = 1 as const;

/** Детерминированная копия MatchOptions (только нужные/заданные поля). */
export interface ReplayMatchOptions extends MatchOptions {
  seed: number;
}

/**
 * Сериализуемая запись матча:
 * seed + копия MatchOptions + входы по тикам (кадр-массив на каждый тик, пустые тики — []).
 */
export interface ReplayRecording {
  version: typeof REPLAY_RECORDING_VERSION;
  /** Эффективный seed матча (используется при создании MatchSim/MatchState). */
  seed: number;
  /** Детерминированная копия MatchOptions с зафиксированным seed. */
  options: ReplayMatchOptions;
  /** Хэш конфигурации (cfg.manifest.cfg_hash) на момент записи. */
  cfgHash: string;
  /** Количество тиков (длина inputTicks). */
  ticks: number;
  /** inputTicks[i] — входы, поданные на i-м тике (0-based); [] для пустого тика. */
  inputTicks: InputFrame[][];
  /** Ожидаемый финальный хэш MatchState (hashMatchState). */
  finalHash: string;
  /** Ожидаемый финальный stateFingerprint(state); опционально для обратной совместимости. */
  finalFingerprint?: string;
  /** Ожидаемый финальный снимок (глубокая копия). */
  finalSnapshot: MatchSnapshot;
}

/** Источник входов при записи: готовый массив по тикам либо провайдер (тик, состояние до тика). */
export type ReplayInputProvider = (tickIndex: number, state: MatchState) => ReadonlyArray<InputFrame>;
export type ReplayInputSource = ReadonlyArray<ReadonlyArray<InputFrame>> | ReplayInputProvider;

export interface ReplayPlaybackResult {
  /** Финальный хэш MatchState, пересчитанного с нуля. */
  finalHash: string;
  /** Финальный stateFingerprint(state), пересчитанного с нуля. */
  finalFingerprint: string;
  /** Финальный снимок пересчитанного матча. */
  finalSnapshot: MatchSnapshot;
  /** Снимок, выданный ReplayController в конце воспроизведения. */
  controllerSnapshot: MatchSnapshot | undefined;
  /** Последний вывод ReplayController.update(). */
  controllerOutput: ReplayOutput;
  /** Довёл ли ReplayController воспроизведение до done. */
  controllerDone: boolean;
  /** История снимков (полная, ёмкость ticks + 1). */
  history: StateHistory;
  historySize: number;
  /** Число вызовов controller.update(). */
  steps: number;
}

export interface ReplayVerification {
  ok: boolean;
  expectedHash: string;
  actualHash: string;
  hashEqual: boolean;
  /** Совпал ли пересчитанный finalFingerprint с записанным (legacy без поля не считается ошибкой). */
  fingerprintEqual: boolean;
  expectedFingerprint: string;
  actualFingerprint: string;
  /** Совпал ли пересчитанный финальный снимок с записанным (snapshotsBitEqual). */
  snapshotEqual: boolean;
  /** Совпал ли снимок из ReplayController с пересчитанным финальным (snapshotsBitEqual). */
  controllerSnapshotEqual: boolean;
  /** Довёл ли ReplayController реплей до done. */
  controllerDone: boolean;
  cfgHashEqual: boolean;
  /** Версия записи совпадает с REPLAY_RECORDING_VERSION. */
  versionEqual: boolean;
  /** recording.ticks — конечное целое >= 0. */
  ticksValid: boolean;
  /** recording.ticks === recording.inputTicks.length. */
  ticksEqualInputTicks: boolean;
  /** recording.options.seed === recording.seed. */
  seedEqual: boolean;
  ticks: number;
  controllerSteps: number;
  historySize: number;
  finalSnapshot: MatchSnapshot;
  controllerSnapshot: MatchSnapshot | undefined;
  playback: ReplayPlaybackResult;
}

function cloneInputFrame(f: InputFrame): InputFrame {
  return {
    tick: f.tick,
    playerId: f.playerId,
    move: { x: f.move.x, z: f.move.z },
    buttons: f.buttons,
    modifiers: f.modifiers,
    dpad: f.dpad,
    seq: f.seq,
  };
}

function cloneInputFrames(frames: ReadonlyArray<InputFrame>): InputFrame[] {
  const out: InputFrame[] = [];
  for (let i = 0; i < frames.size(); i++) {
    const f = frames[i];
    if (f !== undefined) out.push(cloneInputFrame(f));
  }
  return out;
}

function cloneMatchOptions(opts: MatchOptions | undefined, seed: number): ReplayMatchOptions {
  const out: ReplayMatchOptions = { seed };
  if (opts === undefined) return out;
  if (opts.formatId !== undefined) out.formatId = opts.formatId;
  if (opts.halfTimeTicks !== undefined) out.halfTimeTicks = opts.halfTimeTicks;
  if (opts.halfTimeBreakTicks !== undefined) out.halfTimeBreakTicks = opts.halfTimeBreakTicks;
  if (opts.surfaceId !== undefined) out.surfaceId = opts.surfaceId;
  if (opts.controlPreset !== undefined) out.controlPreset = opts.controlPreset;
  if (opts.tempo !== undefined) out.tempo = opts.tempo;
  if (opts.stadium !== undefined) out.stadium = opts.stadium;
  if (opts.weather !== undefined) out.weather = opts.weather;
  if (opts.tactic !== undefined) out.tactic = opts.tactic;
  if (opts.scoringTeamAtKickoff !== undefined) out.scoringTeamAtKickoff = opts.scoringTeamAtKickoff;
  return out;
}

function effectiveOptions(recording: ReplayRecording): ReplayMatchOptions {
  const opts = cloneMatchOptions(recording.options, recording.seed);
  // seed записи — источник истины для «один сид → один матч».
  opts.seed = recording.seed;
  return opts;
}

function isNonNegativeInteger(v: number): boolean {
  return math.isfinite(v) && v >= 0 && math.floor(v) === v;
}

/** Валидация ticks записи: целое >= 0 и строго равно длине inputTicks (без молчаливого усечения). */
function assertValidRecordingTicks(recording: ReplayRecording, fnName: string): void {
  if (!isNonNegativeInteger(recording.ticks)) {
    error(`${fnName}: ticks must be a finite non-negative integer (got ${tostring(recording.ticks)})`);
  }
  if (recording.ticks !== recording.inputTicks.size()) {
    error(
      `${fnName}: ticks (${recording.ticks}) must equal inputTicks.length (${recording.inputTicks.size()})`,
    );
  }
}

/**
 * Запись матча: создаёт MatchSim + createMatchState с seed, прогоняет N тиков через stepInput,
 * сохраняет все входы по тикам (включая пустые тики) и финальный хэш/снимок.
 *
 * Перегрузки:
 *   recordReplay(cfg, opts, inputTicks: ReadonlyArray<ReadonlyArray<InputFrame>>)
 *   recordReplay(cfg, opts, ticks: number, provider: (tickIndex, state) => InputFrame[])
 */
export function recordReplay(
  cfg: ImmutableConfig,
  opts: MatchOptions | undefined,
  inputTicks: ReadonlyArray<ReadonlyArray<InputFrame>>,
): ReplayRecording;
export function recordReplay(
  cfg: ImmutableConfig,
  opts: MatchOptions | undefined,
  ticks: number,
  provider: ReplayInputProvider,
): ReplayRecording;
export function recordReplay(
  cfg: ImmutableConfig,
  opts: MatchOptions | undefined,
  sourceOrTicks: ReadonlyArray<ReadonlyArray<InputFrame>> | number,
  provider?: ReplayInputProvider,
): ReplayRecording {
  const seed = opts?.seed ?? 1;
  const options = cloneMatchOptions(opts, seed);
  const sim = new MatchSim(cfg, options);
  let state = createMatchState(cfg, options);

  const inputTicks: InputFrame[][] = [];
  if (typeIs(sourceOrTicks, "number")) {
    if (!isNonNegativeInteger(sourceOrTicks)) {
      error(`recordReplay: ticks must be a finite non-negative integer (got ${tostring(sourceOrTicks)})`);
    }
    const ticks = sourceOrTicks;
    if (provider === undefined) error("recordReplay: provider required for tick count");
    for (let i = 0; i < ticks; i++) {
      const frames = cloneInputFrames(provider(i, state));
      inputTicks.push(frames);
      state = sim.stepInput(state, frames).state;
    }
  } else {
    const list = sourceOrTicks as ReadonlyArray<ReadonlyArray<InputFrame>>;
    for (let i = 0; i < list.size(); i++) {
      const raw = list[i];
      const frames = raw !== undefined ? cloneInputFrames(raw) : [];
      inputTicks.push(frames);
      // Тот же шаг, что и при воспроизведении: stepInput(state, frames).
      state = sim.stepInput(state, frames).state;
    }
  }

  const finalSnapshot = toMatchSnapshot(state);
  return {
    version: REPLAY_RECORDING_VERSION,
    seed,
    options,
    cfgHash: cfg.manifest.cfg_hash,
    ticks: inputTicks.size(),
    inputTicks,
    finalHash: hashMatchState(state),
    finalFingerprint: stateFingerprint(state),
    finalSnapshot,
  };
}

/**
 * Восстановление полной истории снимков с нуля по записи (без ReplayController).
 * Бросает error при некорректном ticks (дробный/отрицательный/NaN) или ticks !== inputTicks.length.
 */
export function rebuildReplayHistory(
  recording: ReplayRecording,
  cfg: ImmutableConfig,
): { history: StateHistory; state: MatchState; finalSnapshot: MatchSnapshot } {
  assertValidRecordingTicks(recording, "rebuildReplayHistory");
  const opts = effectiveOptions(recording);
  const sim = new MatchSim(cfg, opts);
  let state = createMatchState(cfg, opts);
  const capacity = math.max(1, recording.ticks + 1);
  const history = new StateHistory(capacity);
  history.push(toMatchSnapshot(state));
  for (let i = 0; i < recording.ticks; i++) {
    const raw = recording.inputTicks[i];
    const frames = raw !== undefined ? cloneInputFrames(raw) : [];
    state = sim.stepInput(state, frames).state;
    history.push(toMatchSnapshot(state));
  }
  return { history, state, finalSnapshot: toMatchSnapshot(state) };
}

/**
 * Воспроизведение с нуля: новый MatchSim/MatchState с тем же seed/options,
 * те же входы по тикам через stepInput, полная StateHistory, затем прогон через
 * ReplayController (load → play → update(dt) до done).
 * Бросает error при некорректном ticks (через rebuildReplayHistory); verifyReplay валидирует заранее.
 */
export function playReplay(recording: ReplayRecording, cfg: ImmutableConfig): ReplayPlaybackResult {
  const rebuilt = rebuildReplayHistory(recording, cfg);
  const history = rebuilt.history;
  const finalSnapshot = rebuilt.finalSnapshot;

  const controller = new ReplayController({ history });
  controller.load(history);
  controller.play();

  const dt = 1 / 60;
  const maxSteps = (recording.ticks + 2) * 4 + 64;
  let output = controller.update(dt);
  let steps = 1;
  while (!controller.isDone && steps < maxSteps) {
    output = controller.update(dt);
    steps += 1;
  }

  return {
    finalHash: hashMatchState(rebuilt.state),
    finalFingerprint: stateFingerprint(rebuilt.state),
    finalSnapshot,
    controllerSnapshot: output.snapshot,
    controllerOutput: output,
    controllerDone: controller.isDone,
    history,
    historySize: history.size,
    steps,
  };
}

function emptyPlayback(recording: ReplayRecording): ReplayPlaybackResult {
  const finalSnapshot = cloneMatchSnapshot(recording.finalSnapshot);
  return {
    finalHash: "",
    finalFingerprint: "",
    finalSnapshot,
    controllerSnapshot: undefined,
    controllerOutput: {
      snapshot: undefined,
      view: undefined,
      cursorTick: 0,
      timeScale: 1,
      slowMoActive: false,
      slowMoRemainingMs: 0,
      playing: false,
      done: false,
    },
    controllerDone: false,
    history: new StateHistory(1),
    historySize: 0,
    steps: 0,
  };
}

/**
 * Проверка записи: пересчёт с нуля, сравнение финального хэша (побитово, строковое равенство),
 * fingerprint, финального снимка и снимка из ReplayController через snapshotsBitEqual.
 * При некорректной версии/ticks/seed возвращает ok=false без исключения (playback в этом случае пустой).
 * cfgHash/fingerprint/hash/snapshot несовпадения также дают ok=false.
 */
export function verifyReplay(recording: ReplayRecording, cfg: ImmutableConfig): ReplayVerification {
  const expectedHash = recording.finalHash;
  const cfgHashEqual = recording.cfgHash === cfg.manifest.cfg_hash;
  const versionEqual = recording.version === REPLAY_RECORDING_VERSION;
  const ticksValid = isNonNegativeInteger(recording.ticks);
  const ticksEqualInputTicks = ticksValid && recording.ticks === recording.inputTicks.size();
  const seedEqual = recording.options.seed === recording.seed;

  if (!versionEqual || !ticksValid || !ticksEqualInputTicks) {
    const playback = emptyPlayback(recording);
    return {
      ok: false,
      expectedHash,
      actualHash: playback.finalHash,
      hashEqual: false,
      fingerprintEqual: false,
      expectedFingerprint: recording.finalFingerprint ?? "",
      actualFingerprint: playback.finalFingerprint,
      snapshotEqual: false,
      controllerSnapshotEqual: false,
      controllerDone: false,
      cfgHashEqual,
      versionEqual,
      ticksValid,
      ticksEqualInputTicks,
      seedEqual,
      ticks: recording.ticks,
      controllerSteps: playback.steps,
      historySize: playback.historySize,
      finalSnapshot: playback.finalSnapshot,
      controllerSnapshot: playback.controllerSnapshot,
      playback,
    };
  }

  const playback = playReplay(recording, cfg);
  const actualHash = playback.finalHash;
  const hashEqual = expectedHash === actualHash;
  const expectedFingerprint = recording.finalFingerprint;
  const actualFingerprint = playback.finalFingerprint;
  const fingerprintEqual =
    expectedFingerprint === undefined ? true : expectedFingerprint === actualFingerprint;
  const snapshotEqual = snapshotsBitEqual(playback.finalSnapshot, recording.finalSnapshot);
  const controllerSnapshotEqual =
    playback.controllerSnapshot !== undefined &&
    snapshotsBitEqual(playback.controllerSnapshot, playback.finalSnapshot);
  const ok =
    hashEqual &&
    fingerprintEqual &&
    snapshotEqual &&
    controllerSnapshotEqual &&
    playback.controllerDone &&
    cfgHashEqual &&
    versionEqual &&
    ticksValid &&
    ticksEqualInputTicks &&
    seedEqual;
  return {
    ok,
    expectedHash,
    actualHash,
    hashEqual,
    fingerprintEqual,
    expectedFingerprint: expectedFingerprint ?? "",
    actualFingerprint,
    snapshotEqual,
    controllerSnapshotEqual,
    controllerDone: playback.controllerDone,
    cfgHashEqual,
    versionEqual,
    ticksValid,
    ticksEqualInputTicks,
    seedEqual,
    ticks: recording.ticks,
    controllerSteps: playback.steps,
    historySize: playback.historySize,
    finalSnapshot: playback.finalSnapshot,
    controllerSnapshot: playback.controllerSnapshot,
    playback,
  };
}

/** Глубокая копия записи (для изоляции/сериализации без внешних мутаций). */
export function cloneReplayRecording(rec: ReplayRecording): ReplayRecording {
  const inputTicks: InputFrame[][] = [];
  for (let i = 0; i < rec.inputTicks.size(); i++) {
    const raw = rec.inputTicks[i];
    inputTicks.push(raw !== undefined ? cloneInputFrames(raw) : []);
  }
  const cloned: ReplayRecording = {
    version: rec.version,
    seed: rec.seed,
    options: cloneMatchOptions(rec.options, rec.seed),
    cfgHash: rec.cfgHash,
    ticks: rec.ticks,
    inputTicks,
    finalHash: rec.finalHash,
    finalSnapshot: cloneMatchSnapshot(rec.finalSnapshot),
  };
  if (rec.finalFingerprint !== undefined) cloned.finalFingerprint = rec.finalFingerprint;
  return cloned;
}

export const ReplaySession = {
  REPLAY_RECORDING_VERSION,
  recordReplay,
  rebuildReplayHistory,
  playReplay,
  verifyReplay,
  cloneReplayRecording,
};
