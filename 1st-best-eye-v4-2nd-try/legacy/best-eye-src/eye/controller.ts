import { AnimationEngine } from './animation';
import {
  ANATOMIES,
  BACKDROPS,
  BUILTIN_PRESETS,
  cloneAnatomyParams,
  DEFAULT_ANATOMY_PARAMS,
  DEFAULT_CONFIG,
  IRISES,
  LASH_COLORS,
  ORGANISMS,
  SKINS,
} from './config';
import { describePupilShape, EMOTIONS, isValidEmotion } from './emotions';
import { RENDER_MODES } from './glyphs';
import { clamp } from './math';
import { COLOR_MODES } from './palettes';
import { createPresetFromConfig, loadUserPresets, sanitizeConfig, saveUserPresets } from './presets';
import type {
  AnatomyId,
  AnatomyParams,
  BackdropId,
  BehaviorModeId,
  CellFillMode,
  ColorModeId,
  CommandResult,
  EmotionId,
  EyeConfig,
  EyeEvent,
  EyeLogKind,
  EyePose,
  EyePreset,
  EyeTelemetry,
  IrisId,
  LashColorId,
  OrganismId,
  PixelSubMode,
  RenderModeId,
  SkinId,
} from './types';

export type EyeListener = (event: EyeEvent) => void;

interface ProfileLookMemory {
  iris: IrisId;
  organism: OrganismId;
  skin: SkinId;
  lashColor: LashColorId;
  showSpores: boolean;
}

const EMOTION_RESPONSES: Record<EmotionId, string> = {
  neutral: 'Дыхание выровнялось. Взгляд снова спокойный и ясный.',
  shock: 'Веки резко распахнулись, зрачок расширился — короткое замирание.',
  love: 'Зрачок стал мягким и глубоким, в радужке зажглись тёплые блики.',
  rage: 'Зрачок резко сузился, проступили капилляры и напряжённая дрожь.',
  fear: 'Глаз широко открыт, зрачок естественно расширен, взгляд тревожно мечется.',
  focus: 'Зрачок собран в чёткую точку. Ни одного лишнего движения.',
  disgust: 'Асимметричный прищур и холодный отвод взгляда.',
  sadness: 'Взгляд тихо опустился, на нижнем веке собирается слеза.',
  sleepy: 'Веки тяжелеют, моргания становятся долгими и плавными.',
  hunt: 'Цель захвачена. Моргание почти остановлено, взгляд предельно острый.',
  dream: 'Веки мягко сомкнулись. Впереди — тихие REM-сновидения.',
};

export const CLI_COMPLETIONS = [
  'anatomy entity', 'anatomy masculine', 'anatomy feminine',
  'emotion neutral', 'emotion shock', 'emotion love', 'emotion rage', 'emotion fear',
  'emotion focus', 'emotion disgust', 'emotion sadness', 'emotion sleepy',
  'emotion hunt', 'emotion dream',
  'intensity 85', 'tear', 'blink', 'blink slow', 'double blink', 'boo', 'poke', 'sleep', 'wake',
  'render ascii', 'render dense', 'render punctuation', 'render extended',
  'render alphanumeric', 'render etching', 'render custom', 'render fullcolor', 'render pixel',
  'pixel halfblock', 'pixel hd',
  'color truecolor', 'color 256', 'color 16', 'color mono', 'color amber',
  'color cold', 'color biolum', 'color thermal', 'color sanguine', 'color mycelium',
  'fill void', 'fill veil', 'fill solid',
  'iris sapphire', 'iris steel', 'iris amethyst-rose', 'iris celestial-jade', 'iris honey',
  'iris ochre', 'iris cephalopod', 'iris amber', 'iris crimson', 'iris emerald',
  'mode follow', 'mode auto', 'mode stare', 'mode reading', 'mode scan', 'mode manual',
  'look left', 'look right', 'look up', 'look down', 'look center',
  'light 25', 'light 85', 'speed 1.0', 'density 1.2',
  'status', 'api', 'reset', 'snapshot', 'ansi', 'ansi256', 'text', 'copy', 'clear',
];

export interface AgentExportHooks {
  toANSI: (mode?: ColorModeId) => string;
  toText: () => string;
}

/**
 * Framework-agnostic controller & public AI-agent API (v3.0) for UNCANNY EYE.
 *
 * Can be embedded directly in React/TS, driven via `window.__UNCANNY_EYE__`,
 * or controlled remotely via `postMessage` (`{ source: 'uncanny-eye-agent', method, args }`).
 */
export class EyeController {
  readonly animation = new AnimationEngine();
  private config: EyeConfig;
  private previewOverride: Partial<EyeConfig> | null = null;
  private previewEmotion: EmotionId | null = null;
  private listeners = new Set<EyeListener>();
  private lastTelemetry: EyeTelemetry;
  private lastAsciiMode: RenderModeId = 'ascii';
  private userPresets: EyePreset[] = [];
  private exportHooks: AgentExportHooks | null = null;

  private lookMemory: Record<AnatomyId, ProfileLookMemory> = {
    entity: {
      iris: ANATOMIES.entity.defaultIris,
      organism: ANATOMIES.entity.defaultOrganism,
      skin: ANATOMIES.entity.defaultSkin,
      lashColor: ANATOMIES.entity.defaultLashColor,
      showSpores: ANATOMIES.entity.defaultSpores,
    },
    masculine: {
      iris: ANATOMIES.masculine.defaultIris,
      organism: ANATOMIES.masculine.defaultOrganism,
      skin: ANATOMIES.masculine.defaultSkin,
      lashColor: ANATOMIES.masculine.defaultLashColor,
      showSpores: ANATOMIES.masculine.defaultSpores,
    },
    feminine: {
      iris: ANATOMIES.feminine.defaultIris,
      organism: ANATOMIES.feminine.defaultOrganism,
      skin: ANATOMIES.feminine.defaultSkin,
      lashColor: ANATOMIES.feminine.defaultLashColor,
      showSpores: ANATOMIES.feminine.defaultSpores,
    },
  };

  constructor(initial?: Partial<EyeConfig>) {
    this.config = sanitizeConfig(initial ?? DEFAULT_CONFIG);
    if (this.config.renderMode !== 'pixel') {
      this.lastAsciiMode = this.config.renderMode;
    }
    this.rememberLook(this.config);
    this.userPresets = loadUserPresets();
    this.animation.emotions.setEmotion(this.config.emotion, this.config.intensity);
    this.animation.behavior.onModeChange(0, this.config.behavior);
    this.lastTelemetry = {
      anatomy: this.config.anatomy,
      emotion: this.config.emotion,
      intensity: this.config.intensity,
      renderMode: this.config.renderMode,
      behavior: this.config.behavior,
      activity: 'пробуждается',
      yaw: 0,
      pitch: 0,
      pupilMm: 4.5,
      pupilShape: describePupilShape(
        this.animation.emotions.current,
        this.config.anatomy,
        this.config.anatomyParams[this.config.anatomy].pupilShape,
      ),
      lid: 0,
      tearPool: 0,
      blinkCount: 0,
      saccadeCount: 0,
      fps: 60,
      frameMs: 0,
      cols: 0,
      rows: 0,
    };
  }

  private rememberLook(cfg: EyeConfig) {
    this.lookMemory[cfg.anatomy] = {
      iris: cfg.iris,
      organism: cfg.organism,
      skin: cfg.skin,
      lashColor: cfg.lashColor,
      showSpores: cfg.showSpores,
    };
  }

  setExportHooks(hooks: AgentExportHooks | null) {
    this.exportHooks = hooks;
  }

  subscribe(listener: EyeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: EyeEvent) {
    for (const l of this.listeners) l(event);
  }

  log(text: string, kind: EyeLogKind = 'eye') {
    this.emit({ type: 'log', kind, text });
  }

  getConfig(): EyeConfig {
    return {
      ...this.config,
      anatomyParams: cloneAnatomyParams(this.config.anatomyParams),
    };
  }

  getEffectiveConfig(): EyeConfig {
    if (!this.previewOverride) return this.config;
    return {
      ...this.config,
      ...this.previewOverride,
      anatomyParams: this.previewOverride.anatomyParams ?? this.config.anatomyParams,
    };
  }

  setPreview(partial: Partial<EyeConfig> | null) {
    this.previewOverride = partial;
    this.previewEmotion = partial?.emotion && isValidEmotion(partial.emotion) ? partial.emotion : null;
  }

  setConfig(partial: Partial<EyeConfig>, silent = false) {
    const prev = this.config;
    const mergedParams = partial.anatomyParams
      ? {
          entity: { ...prev.anatomyParams.entity, ...partial.anatomyParams.entity },
          masculine: { ...prev.anatomyParams.masculine, ...partial.anatomyParams.masculine },
          feminine: { ...prev.anatomyParams.feminine, ...partial.anatomyParams.feminine },
        }
      : prev.anatomyParams;

    const next = sanitizeConfig({
      ...prev,
      ...partial,
      anatomyParams: mergedParams,
    });
    this.config = next;

    if (next.renderMode !== 'pixel') {
      this.lastAsciiMode = next.renderMode;
    }
    this.rememberLook(next);

    if (next.anatomy !== prev.anatomy) {
      this.animation.clearTears();
      this.emit({ type: 'anatomyChange', anatomy: next.anatomy });
    }
    if (next.renderMode !== prev.renderMode) {
      this.emit({ type: 'renderModeChange', renderMode: next.renderMode });
    }

    if (partial.emotion !== undefined && next.emotion !== prev.emotion) {
      const wasDream = prev.emotion === 'dream';
      this.animation.emotions.setEmotion(next.emotion, next.intensity);
      this.animation.behavior.onEmotionChange(
        this.animation.time,
        next.emotion,
        this.animation.yaw,
        this.animation.pitch,
      );
      if (wasDream && next.emotion !== 'dream') {
        this.animation.behavior.scheduleBlinkSoon(this.animation.time, 0.55);
      }
      this.emit({ type: 'emotionChange', emotion: next.emotion, intensity: next.intensity });
    } else if (partial.intensity !== undefined) {
      this.animation.emotions.setIntensity(next.intensity);
    }

    if (partial.behavior !== undefined && next.behavior !== prev.behavior) {
      this.animation.behavior.onModeChange(this.animation.time, next.behavior);
    }

    if (partial.light !== undefined && next.light - prev.light > 0.36) {
      this.animation.flinchStimulus(0.5, 0.18);
      this.blink({ depth: 1, slow: 0.78 });
      if (!silent) this.log('Резкая вспышка света — зрачок сужается.');
    }

    this.emit({ type: 'configChange', config: this.getConfig() });
  }

  // --------------------------------------------------- High-level AI / UI API

  setAnatomy(anatomy: AnatomyId, opts?: { applyLook?: boolean; silent?: boolean }) {
    if (!(anatomy in ANATOMIES)) return;
    const applyLook = opts?.applyLook ?? this.config.syncAnatomyLook;
    this.rememberLook(this.config);
    const patch: Partial<EyeConfig> = { anatomy };
    if (applyLook) {
      const mem = this.lookMemory[anatomy];
      patch.iris = mem.iris;
      patch.organism = mem.organism;
      patch.skin = mem.skin;
      patch.lashColor = mem.lashColor;
      patch.showSpores = mem.showSpores;
    }
    this.setConfig(patch, opts?.silent);
    if (!opts?.silent) {
      this.log(`Анатомический профиль: ${ANATOMIES[anatomy].label} (${ANATOMIES[anatomy].en}).`, 'sys');
    }
  }

  setAnatomyParams(partial: Partial<AnatomyParams>, anatomy: AnatomyId = this.config.anatomy) {
    if (!(anatomy in ANATOMIES)) return;
    const nextParams = cloneAnatomyParams(this.config.anatomyParams);
    nextParams[anatomy] = { ...nextParams[anatomy], ...partial };
    this.setConfig({ anatomyParams: nextParams }, true);
  }

  resetAnatomy(anatomy: AnatomyId = this.config.anatomy) {
    const nextParams = cloneAnatomyParams(this.config.anatomyParams);
    nextParams[anatomy] = { ...DEFAULT_ANATOMY_PARAMS[anatomy] };
    const meta = ANATOMIES[anatomy];
    this.lookMemory[anatomy] = {
      iris: meta.defaultIris,
      organism: meta.defaultOrganism,
      skin: meta.defaultSkin,
      lashColor: meta.defaultLashColor,
      showSpores: meta.defaultSpores,
    };
    this.setConfig({
      anatomyParams: nextParams,
      ...(this.config.anatomy === anatomy
        ? {
            iris: meta.defaultIris,
            organism: meta.defaultOrganism,
            skin: meta.defaultSkin,
            lashColor: meta.defaultLashColor,
            showSpores: meta.defaultSpores,
          }
        : {}),
    });
    this.log(`Профиль ${meta.label} сброшен к исходной анатомии.`, 'sys');
  }

  setEmotion(emotion: EmotionId, opts?: number | { intensity?: number; silent?: boolean }) {
    if (!isValidEmotion(emotion)) return;
    const intensity = typeof opts === 'number' ? opts : opts?.intensity ?? this.config.intensity;
    const silent = typeof opts === 'object' ? opts?.silent : false;
    this.setConfig({ emotion, intensity }, silent);
    if (!silent) this.log(EMOTION_RESPONSES[emotion]);
  }

  pulseEmotion(emotion: EmotionId, strength = 0.85, decaySec = 0.9) {
    this.animation.emotions.pulse(emotion, strength, decaySec);
  }

  setIntensity(intensity: number) {
    this.setConfig({ intensity }, true);
  }

  setBehavior(behavior: BehaviorModeId) {
    this.setConfig({ behavior });
  }

  setRenderMode(renderMode: RenderModeId) {
    if (!(renderMode in RENDER_MODES)) return;
    this.setConfig({ renderMode });
  }

  /** Toggle cleanly between the last ASCII style and standalone Pixel RGB. */
  togglePixelMode(force?: boolean) {
    const wantPixel = force ?? this.config.renderMode !== 'pixel';
    this.setRenderMode(wantPixel ? 'pixel' : this.lastAsciiMode || 'ascii');
  }

  getLastAsciiMode(): RenderModeId {
    return this.lastAsciiMode;
  }

  /** Backwards-compatible alias for setRenderMode. */
  setStyle(style: RenderModeId) {
    this.setRenderMode(style);
  }

  setCustomGlyphs(
    glyphs: string,
    opts?: { autoSort?: boolean; invert?: boolean; contours?: boolean; activate?: boolean },
  ) {
    this.setConfig({
      customGlyphs: glyphs,
      ...(opts?.autoSort !== undefined ? { customGlyphsAutoSort: opts.autoSort } : {}),
      ...(opts?.invert !== undefined ? { customGlyphsInvert: opts.invert } : {}),
      ...(opts?.contours !== undefined ? { customGlyphsContours: opts.contours } : {}),
      ...(opts?.activate ? { renderMode: 'custom' } : {}),
    });
  }

  setPixelOptions(opts: { mode?: PixelSubMode; smoothing?: boolean; grid?: boolean }) {
    this.setConfig({
      ...(opts.mode !== undefined ? { pixelMode: opts.mode } : {}),
      ...(opts.smoothing !== undefined ? { pixelSmoothing: opts.smoothing } : {}),
      ...(opts.grid !== undefined ? { pixelGrid: opts.grid } : {}),
    });
  }

  setColorMode(colorMode: ColorModeId) {
    if (!(colorMode in COLOR_MODES)) return;
    this.setConfig({ colorMode });
  }

  setBackdrop(backdrop: BackdropId) {
    if (!(backdrop in BACKDROPS)) return;
    this.setConfig({ backdrop });
  }

  setCellFill(cellFill: CellFillMode) {
    this.setConfig({ cellFill });
  }

  setIris(iris: IrisId) {
    if (!(iris in IRISES)) return;
    this.setConfig({ iris });
    this.animation.dilate(0.16);
  }

  setOrganism(organism: OrganismId) {
    if (!(organism in ORGANISMS)) return;
    this.setConfig({ organism });
  }

  setSkin(skin: SkinId) {
    if (!(skin in SKINS)) return;
    this.setConfig({ skin });
  }

  setLashColor(lashColor: LashColorId) {
    if (!(lashColor in LASH_COLORS)) return;
    this.setConfig({ lashColor });
  }

  setAppearance(
    opts: Partial<
      Pick<EyeConfig, 'brightness' | 'contrast' | 'saturation' | 'reflections' | 'detail' | 'light' | 'density' | 'colorMode' | 'backdrop' | 'cellFill'>
    >,
  ) {
    this.setConfig(opts, true);
  }

  setAnimation(
    opts: Partial<Pick<EyeConfig, 'speed' | 'blinkRate' | 'organicity' | 'smoothness' | 'autoReturn' | 'behavior'>>,
  ) {
    this.setConfig(opts, true);
  }

  setPaused(paused: boolean) {
    this.animation.paused = Boolean(paused);
  }

  /** Direct the gaze in radians (yaw: -0.72..0.72, pitch: -0.46..0.46). */
  lookAt(yaw: number, pitch: number, opts?: { duration?: number; label?: string; pin?: boolean }) {
    this.animation.behavior.lookAt(
      this.animation.time,
      yaw,
      pitch,
      this.animation.yaw,
      this.animation.pitch,
      opts?.duration ?? 2.4,
      opts?.label ?? 'смотрит в заданную точку',
      opts?.pin ?? this.config.behavior === 'manual',
    );
  }

  /** Normalized agent-friendly target in [-1..1] screen coordinates. */
  setTarget(nx: number, ny: number, opts?: { duration?: number; pin?: boolean }) {
    this.lookAt(clamp(nx, -1, 1) * 0.66, clamp(ny, -1, 1) * 0.42, opts);
  }

  clearGaze() {
    this.animation.behavior.clearManual();
    if (this.config.behavior === 'manual') this.setConfig({ behavior: 'follow' });
  }

  noticePointer(nx: number, ny: number) {
    this.animation.behavior.noticeCursor(
      this.animation.time,
      clamp(nx, -1.1, 1.1) * 0.62,
      clamp(ny, -1.1, 1.1) * 0.4,
      this.config.behavior,
    );
  }

  noticeTyping(charCount: number) {
    this.animation.behavior.noticeTyping(this.animation.time, charCount);
  }

  blink(opts?: { depth?: number; slow?: number; double?: boolean }) {
    const onBlink = (depth: number) => this.emit({ type: 'blink', depth });
    if (opts?.double) this.animation.doubleBlink(onBlink);
    else this.animation.blink(opts?.depth ?? 1, opts?.slow ?? 1, onBlink);
  }

  triggerTear() {
    this.animation.triggerTear(this.getEffectiveConfig(), () => this.emit({ type: 'tear' }));
  }

  startle(intensity = 0.95) {
    this.animation.flinchStimulus(intensity, 0.95);
    this.animation.emotions.pulse('shock', intensity, 1.25);
    this.blink({ depth: 1, slow: 0.62 });
    this.lookAt(this.animation.yaw * 0.4, -0.04, { duration: 1.6, label: 'вздрогнул' });
    this.emit({ type: 'startle', intensity });
  }

  poke() {
    this.animation.flinchStimulus(1.0, 0.6);
    this.animation.emotions.pulse('shock', 0.48, 0.95);
    this.blink({ double: true });
    this.lookAt((Math.random() < 0.5 ? -1 : 1) * 0.36, 0.1, {
      duration: 1.4,
      label: 'отдёрнулся от касания',
    });
    this.emit({ type: 'poke' });
  }

  reboot() {
    this.animation.reboot();
  }

  // --------------------------------------------------------------- Presets

  getUserPresets(): EyePreset[] {
    return [...this.userPresets];
  }

  listPresets(): EyePreset[] {
    return [...BUILTIN_PRESETS, ...this.userPresets];
  }

  applyPreset(presetOrId: string | EyePreset): boolean {
    const preset =
      typeof presetOrId === 'string'
        ? this.listPresets().find((p) => p.id === presetOrId)
        : presetOrId;
    if (!preset) return false;
    const { params, ...rest } = preset.patch;
    const targetAnatomy = rest.anatomy ?? preset.anatomy;
    const nextParams = cloneAnatomyParams(this.config.anatomyParams);
    if (params) {
      nextParams[targetAnatomy] = { ...DEFAULT_ANATOMY_PARAMS[targetAnatomy], ...params };
    }
    this.setConfig({ ...rest, anatomy: targetAnatomy, anatomyParams: nextParams });
    this.log(`Применён пресет «${preset.name}».`, 'sys');
    return true;
  }

  savePreset(name: string): EyePreset {
    const preset = createPresetFromConfig(name, this.config);
    this.userPresets = [preset, ...this.userPresets];
    saveUserPresets(this.userPresets);
    this.log(`Пресет «${preset.name}» сохранён.`, 'sys');
    return preset;
  }

  deletePreset(id: string): EyePreset[] {
    this.userPresets = this.userPresets.filter((p) => p.id !== id);
    saveUserPresets(this.userPresets);
    return this.getUserPresets();
  }

  importPreset(rawJson: string): EyePreset | null {
    try {
      const parsed = JSON.parse(rawJson);
      if (!parsed || typeof parsed !== 'object') return null;
      const anatomy: AnatomyId = parsed.anatomy && parsed.anatomy in ANATOMIES ? parsed.anatomy : this.config.anatomy;
      const patch = parsed.patch && typeof parsed.patch === 'object' ? parsed.patch : parsed;
      const preset: EyePreset = {
        id: `user-${Date.now().toString(36)}`,
        name: typeof parsed.name === 'string' ? parsed.name.slice(0, 40) : 'Импортированный',
        subtitle: `${ANATOMIES[anatomy].label} · импорт`,
        anatomy,
        builtIn: false,
        createdAt: Date.now(),
        swatch: Array.isArray(parsed.swatch) && parsed.swatch.length === 2 ? parsed.swatch : ['#878b91', '#d8b87c'],
        patch,
      };
      this.userPresets = [preset, ...this.userPresets];
      saveUserPresets(this.userPresets);
      this.applyPreset(preset);
      return preset;
    } catch {
      return null;
    }
  }

  reset() {
    this.lookMemory = {
      entity: {
        iris: ANATOMIES.entity.defaultIris,
        organism: ANATOMIES.entity.defaultOrganism,
        skin: ANATOMIES.entity.defaultSkin,
        lashColor: ANATOMIES.entity.defaultLashColor,
        showSpores: ANATOMIES.entity.defaultSpores,
      },
      masculine: {
        iris: ANATOMIES.masculine.defaultIris,
        organism: ANATOMIES.masculine.defaultOrganism,
        skin: ANATOMIES.masculine.defaultSkin,
        lashColor: ANATOMIES.masculine.defaultLashColor,
        showSpores: ANATOMIES.masculine.defaultSpores,
      },
      feminine: {
        iris: ANATOMIES.feminine.defaultIris,
        organism: ANATOMIES.feminine.defaultOrganism,
        skin: ANATOMIES.feminine.defaultSkin,
        lashColor: ANATOMIES.feminine.defaultLashColor,
        showSpores: ANATOMIES.feminine.defaultSpores,
      },
    };
    this.setPreview(null);
    this.setConfig({ ...DEFAULT_CONFIG, anatomyParams: cloneAnatomyParams() });
    this.clearGaze();
    this.log('Все настройки сброшены к исходным.', 'sys');
  }

  // ------------------------------------------------------------- Simulation

  step(dt: number): EyePose {
    const cfg = this.getEffectiveConfig();
    return this.animation.step(
      dt,
      cfg,
      {
        onBlink: (depth) => this.emit({ type: 'blink', depth }),
        onSaccade: (yaw, pitch) => this.emit({ type: 'saccade', yaw, pitch }),
        onTear: () => this.emit({ type: 'tear' }),
        onEmotionDecay: () => {
          if (this.config.emotion !== 'neutral') {
            this.config = { ...this.config, emotion: 'neutral', intensity: 0.9 };
            this.emit({ type: 'emotionChange', emotion: 'neutral', intensity: 0.9 });
            this.emit({ type: 'configChange', config: this.getConfig() });
            this.log('Эмоция утихла — возврат к нейтральному состоянию.', 'sys');
          }
        },
      },
      this.previewEmotion,
    );
  }

  recordFrameStats(pose: EyePose, fps: number, frameMs: number, cols: number, rows: number) {
    const cfg = this.getEffectiveConfig();
    this.lastTelemetry = {
      anatomy: cfg.anatomy,
      emotion: this.previewEmotion ?? this.animation.emotions.target,
      intensity: this.animation.emotions.intensity,
      renderMode: cfg.renderMode,
      behavior: cfg.behavior,
      activity: this.animation.behavior.activity,
      yaw: pose.yaw,
      pitch: pose.pitch,
      pupilMm: clamp(pose.pupil * 11.8, 1.5, 8.6),
      pupilShape: describePupilShape(pose.profile, cfg.anatomy, cfg.anatomyParams[cfg.anatomy].pupilShape),
      lid: pose.lid,
      tearPool: pose.tearPool,
      blinkCount: this.animation.blinkCount,
      saccadeCount: this.animation.behavior.saccadeCount,
      fps,
      frameMs,
      cols,
      rows,
    };
  }

  getTelemetry(): EyeTelemetry {
    return { ...this.lastTelemetry };
  }

  getState() {
    return {
      config: this.getConfig(),
      telemetry: this.getTelemetry(),
      paused: this.animation.paused,
    };
  }

  // ------------------------------------------------ CLI / Command Palette API

  executeCommand(raw: string): CommandResult {
    const input = raw.trim();
    if (!input) return { ok: true, message: '', kind: 'sys' };
    const s = input.toLowerCase().replace(/[.!?]+$/, '');
    const tokens = s.split(/\s+/);
    const has = (...words: string[]) => words.some((w) => s === w || s.startsWith(w + ' ') || s.includes(' ' + w));
    const num = () => {
      const m = s.match(/-?\d+(?:[.,]\d+)?/);
      return m ? Number(m[0].replace(',', '.')) : null;
    };

    if (has('api', 'agent', 'агент', 'sdk')) return { ok: true, message: 'Открываю API и экспорт.', kind: 'sys', action: 'api' };
    if (has('clear', 'cls', 'очистить')) return { ok: true, message: '', kind: 'sys', action: 'clear' };
    if (has('reset', 'сброс')) { this.reset(); return { ok: true, message: 'Настройки сброшены.', kind: 'sys' }; }
    if (has('fullscreen', 'полный')) return { ok: true, message: 'Полноэкранный режим.', kind: 'sys', action: 'fullscreen' };
    if (has('ansi256')) return { ok: true, message: 'Экспорт ANSI-256 (.ans).', kind: 'sys', action: 'ansi256' };
    if (has('ansi')) return { ok: true, message: 'Экспорт ANSI TrueColor (.ans).', kind: 'sys', action: 'ansi' };
    if (has('snapshot', 'photo', 'фото', 'снимок', 'png')) {
      this.animation.behavior.scheduleBlinkSoon(this.animation.time, 0.25);
      return { ok: true, message: 'Снимок PNG сохранён.', kind: 'eye', action: 'snapshot' };
    }
    if (has('text', 'txt', 'текст')) return { ok: true, message: 'Экспорт текста (.txt).', kind: 'sys', action: 'text' };
    if (has('copy', 'копировать')) return { ok: true, message: 'ANSI-кадр скопирован.', kind: 'sys', action: 'copy' };

    if (has('status', 'статус', 'info')) {
      const t = this.lastTelemetry;
      return {
        ok: true,
        kind: 'sys',
        message: `${ANATOMIES[t.anatomy].label} · ${EMOTIONS[t.emotion].label} (${Math.round(t.intensity * 100)}%) · ${RENDER_MODES[t.renderMode].label} · зрачок ${t.pupilMm.toFixed(1)} мм (${t.pupilShape}) · ${t.cols}×${t.rows} · ${t.fps} fps`,
      };
    }

    // Anatomy
    const anatMap: Record<string, AnatomyId> = {
      entity: 'entity', organism: 'entity', сущность: 'entity', организм: 'entity',
      masculine: 'masculine', male: 'masculine', hunter: 'masculine', мужской: 'masculine',
      feminine: 'feminine', female: 'feminine', anime: 'feminine', женский: 'feminine',
    };
    const ak = tokens.find((tok) => anatMap[tok]);
    if (ak && (has('anatomy', 'model', 'profile', 'анатомия', 'модель') || tokens.length === 1)) {
      const id = anatMap[ak];
      this.setAnatomy(id, { silent: true });
      return { ok: true, message: `Анатомия: ${ANATOMIES[id].label} — ${ANATOMIES[id].tagline}.`, kind: 'sys' };
    }

    // Emotions (11 valid)
    const emotionMap: Record<string, EmotionId> = {
      neutral: 'neutral', calm: 'neutral', нейтрально: 'neutral', спокойно: 'neutral',
      shock: 'shock', шок: 'shock', удивление: 'shock',
      love: 'love', affection: 'love', привязанность: 'love', любовь: 'love', нежность: 'love',
      rage: 'rage', angry: 'rage', fury: 'rage', ярость: 'rage', бешенство: 'rage', гнев: 'rage',
      fear: 'fear', scared: 'fear', страх: 'fear', испуг: 'fear',
      focus: 'focus', концентрация: 'focus', фокус: 'focus',
      disgust: 'disgust', отвращение: 'disgust',
      sadness: 'sadness', sad: 'sadness', грусть: 'sadness', печаль: 'sadness',
      sleepy: 'sleepy', tired: 'sleepy', сонливость: 'sleepy',
      hunt: 'hunt', predator: 'hunt', охота: 'hunt', хищник: 'hunt',
      dream: 'dream', sleep: 'dream', rem: 'dream', спи: 'dream', сон: 'dream',
    };
    const ek = tokens.find((tok) => emotionMap[tok]);
    if (ek && (has('emotion', 'mood', 'эмоция') || tokens.length <= 2)) {
      const em = emotionMap[ek];
      const n = num();
      const intensity = n !== null ? (n > 1 ? n / 100 : n) : undefined;
      this.setEmotion(em, { intensity, silent: true });
      return { ok: true, message: EMOTION_RESPONSES[em], kind: 'eye' };
    }

    if (has('wake', 'проснись')) {
      this.setEmotion('neutral', { silent: true });
      this.blink({ slow: 1.5 });
      return { ok: true, message: 'Веки плавно открываются.', kind: 'eye' };
    }

    if (has('tear', 'cry', 'слеза', 'капля')) {
      this.triggerTear();
      return { ok: true, message: 'По нижнему веку скатилась капля слезы.', kind: 'eye' };
    }

    // Pixel submode
    if (tokens[0] === 'pixel' && (tokens[1] === 'hd' || tokens[1] === 'halfblock')) {
      this.setConfig({ renderMode: 'pixel', pixelMode: tokens[1] });
      return { ok: true, message: `Pixel RGB: ${tokens[1] === 'hd' ? 'HD высокая плотность' : 'ANSI полублоки ▀/▄'}.`, kind: 'sys' };
    }

    // Render modes
    const renderMap: Record<string, RenderModeId> = {
      ascii: 'ascii', classic: 'ascii',
      dense: 'dense', плотный: 'dense',
      punctuation: 'punctuation', punct: 'punctuation', пунктуация: 'punctuation',
      extended: 'extended', unicode: 'extended', символы: 'extended',
      alphanumeric: 'alphanumeric', alpha: 'alphanumeric', буквы: 'alphanumeric',
      etching: 'etching', hatch: 'etching', гравюра: 'etching',
      custom: 'custom', свой: 'custom',
      fullcolor: 'fullcolor-ascii', 'fullcolor-ascii': 'fullcolor-ascii',
      pixel: 'pixel', rgb: 'pixel', пиксель: 'pixel',
    };
    if (has('render', 'style', 'glyph', 'стиль', 'рендер') || (tokens.length === 1 && renderMap[tokens[0]])) {
      const rk = tokens.find((tok) => renderMap[tok]);
      if (rk) {
        const id = renderMap[rk];
        this.setRenderMode(id);
        return { ok: true, message: `Рендеринг: ${RENDER_MODES[id].label}.`, kind: 'sys' };
      }
    }

    // Color modes
    const colorMap: Record<string, ColorModeId> = {
      truecolor: 'truecolor', '24bit': 'truecolor',
      '256': 'ansi256', ansi256: 'ansi256',
      '16': 'ansi16', ansi16: 'ansi16',
      mono: 'mono', monochrome: 'mono', монохром: 'mono',
      amber: 'amber', янтарь: 'amber',
      cold: 'cold-organic', 'cold-organic': 'cold-organic',
      biolum: 'biolum', био: 'biolum',
      thermal: 'thermal', термо: 'thermal',
      sanguine: 'sanguine', сангвина: 'sanguine',
      mycelium: 'mycelium', мицелий: 'mycelium',
    };
    if (has('color', 'palette', 'цвет', 'палитра')) {
      const ck = tokens.find((tok) => colorMap[tok]);
      if (ck) {
        this.setColorMode(colorMap[ck]);
        return { ok: true, message: `Палитра: ${COLOR_MODES[colorMap[ck]].label}.`, kind: 'sys' };
      }
    }

    if (has('fill', 'заливка')) {
      const fk = tokens.find((t) => t === 'void' || t === 'veil' || t === 'solid') as CellFillMode | undefined;
      if (fk) {
        this.setCellFill(fk);
        return { ok: true, message: `Подложка клетки: ${fk}.`, kind: 'sys' };
      }
    }

    if (has('iris', 'радужка')) {
      const ik = tokens.find((t) => t in IRISES) as IrisId | undefined;
      if (ik) {
        this.setIris(ik);
        return { ok: true, message: `Радужка: ${IRISES[ik].label}.`, kind: 'eye' };
      }
    }

    const modeMap: Record<string, BehaviorModeId> = {
      follow: 'follow', курсор: 'follow',
      auto: 'auto', автономно: 'auto',
      stare: 'stare', пристально: 'stare',
      reading: 'reading', read: 'reading', читай: 'reading',
      scan: 'scan', скан: 'scan',
      manual: 'manual', ручной: 'manual',
    };
    const mk = tokens.find((t) => modeMap[t]);
    if (mk && (has('mode', 'behavior', 'поведение') || tokens.length === 1)) {
      this.setBehavior(modeMap[mk]);
      return { ok: true, message: `Поведение: ${modeMap[mk]}.`, kind: 'sys' };
    }

    if (has('double', 'дважды')) {
      this.blink({ double: true });
      return { ok: true, message: 'Двойное моргание.', kind: 'eye' };
    }
    if (has('blink', 'моргни')) {
      const slow = has('slow', 'медленно');
      this.blink({ slow: slow ? 2.4 : 1 });
      return { ok: true, message: slow ? 'Медленное моргание.' : 'Моргнул.', kind: 'eye' };
    }
    if (has('boo', 'startle', 'бу', 'испугай')) {
      this.startle(0.95);
      return { ok: true, message: 'Резкий испуг — зрачок вспыхнул и замер.', kind: 'eye' };
    }
    if (has('poke', 'ткни')) {
      this.poke();
      return { ok: true, message: 'Моргнул и отвёл взгляд от касания.', kind: 'eye' };
    }

    if (has('intensity', 'интенсивность')) {
      const n = num();
      if (n !== null) {
        const v = n > 1 ? n / 100 : n;
        this.setIntensity(v);
        return { ok: true, message: `Интенсивность: ${Math.round(clamp(v, 0, 1) * 100)}%.`, kind: 'sys' };
      }
    }
    if (has('light', 'свет')) {
      const n = num();
      if (n !== null) {
        const v = n > 1 ? n / 100 : n;
        this.setConfig({ light: v });
        return { ok: true, message: `Освещение: ${Math.round(clamp(v, 0, 1) * 100)}%.`, kind: 'sys' };
      }
    }
    if (has('speed', 'скорость')) {
      const n = num();
      if (n !== null) {
        this.setConfig({ speed: n });
        return { ok: true, message: `Скорость: ${clamp(n, 0.2, 2.5).toFixed(2)}×.`, kind: 'sys' };
      }
    }
    if (has('density', 'плотность')) {
      const n = num();
      if (n !== null) {
        this.setConfig({ density: n });
        return { ok: true, message: `Плотность: ${clamp(n, 0.6, 1.5).toFixed(2)}×.`, kind: 'sys' };
      }
    }

    if (has('look', 'смотри')) {
      const dirs: [string[], number, number, string][] = [
        [['left', 'влево'], -0.62, 0, 'смотрит влево'],
        [['right', 'вправо'], 0.62, 0, 'смотрит вправо'],
        [['up', 'вверх'], 0, -0.38, 'смотрит вверх'],
        [['down', 'вниз'], 0, 0.38, 'смотрит вниз'],
        [['center', 'centre', 'центр', 'меня'], 0, 0, 'смотрит прямо'],
      ];
      const hit = dirs.find(([ws]) => ws.some((w) => s.includes(w)));
      if (hit) {
        this.lookAt(hit[1], hit[2], { duration: 2.6, label: hit[3] });
        return { ok: true, message: `${hit[3]}.`, kind: 'eye' };
      }
    }

    if (has('hello', 'hi', 'привет')) {
      this.lookAt(0, 0, { duration: 2.6, label: 'внимательно смотрит на вас' });
      this.pulseEmotion('love', 0.45, 2.0);
      return { ok: true, message: 'Взгляд мягко встретился с вашим, зрачок чуть расширился.', kind: 'eye' };
    }

    return { ok: false, message: `Неизвестная команда «${input}».`, kind: 'error' };
  }

  /** Attach global bridge so an external AI agent or parent iframe can drive the eye. */
  attachAgentBridge(): () => void {
    const api = {
      version: '3.0',
      // Anatomy & presets
      setAnatomy: (anatomy: AnatomyId, opts?: { applyLook?: boolean }) =>
        this.setAnatomy(anatomy, { ...opts, silent: true }),
      setAnatomyParams: (partial: Partial<AnatomyParams>, anatomy?: AnatomyId) =>
        this.setAnatomyParams(partial, anatomy),
      resetAnatomy: (anatomy?: AnatomyId) => this.resetAnatomy(anatomy),
      applyPreset: (id: string) => this.applyPreset(id),
      savePreset: (name: string) => this.savePreset(name),
      deletePreset: (id: string) => this.deletePreset(id),
      listPresets: () => this.listPresets(),
      // Emotions & intensity
      setEmotion: (emotion: EmotionId, intensity?: number) =>
        this.setEmotion(emotion, { intensity, silent: true }),
      setIntensity: (intensity: number) => this.setIntensity(intensity),
      pulseEmotion: (emotion: EmotionId, strength?: number, decaySec?: number) =>
        this.pulseEmotion(emotion, strength, decaySec),
      triggerTear: () => this.triggerTear(),
      // Gaze & behavior
      setBehavior: (mode: BehaviorModeId) => this.setBehavior(mode),
      lookAt: (yaw: number, pitch: number, duration?: number, pin?: boolean) =>
        this.lookAt(yaw, pitch, { duration, pin }),
      setTarget: (nx: number, ny: number, pin?: boolean) => this.setTarget(nx, ny, { pin }),
      clearGaze: () => this.clearGaze(),
      // Rendering
      setRenderMode: (mode: RenderModeId) => this.setRenderMode(mode),
      setStyle: (mode: RenderModeId) => this.setRenderMode(mode),
      togglePixelMode: (force?: boolean) => this.togglePixelMode(force),
      setCustomGlyphs: (glyphs: string, opts?: { autoSort?: boolean; invert?: boolean; contours?: boolean; activate?: boolean }) =>
        this.setCustomGlyphs(glyphs, opts),
      setPixelOptions: (opts: { mode?: PixelSubMode; smoothing?: boolean; grid?: boolean }) =>
        this.setPixelOptions(opts),
      setCellFill: (fill: CellFillMode) => this.setCellFill(fill),
      // Palette & appearance
      setColorMode: (mode: ColorModeId) => this.setColorMode(mode),
      setBackdrop: (backdrop: BackdropId) => this.setBackdrop(backdrop),
      setIris: (iris: IrisId) => this.setIris(iris),
      setOrganism: (organism: OrganismId) => this.setOrganism(organism),
      setSkin: (skin: SkinId) => this.setSkin(skin),
      setLashColor: (color: LashColorId) => this.setLashColor(color),
      setAppearance: (opts: Parameters<EyeController['setAppearance']>[0]) => this.setAppearance(opts),
      // Animation
      setAnimation: (opts: Parameters<EyeController['setAnimation']>[0]) => this.setAnimation(opts),
      setPaused: (paused: boolean) => this.setPaused(paused),
      blink: (opts?: number | { depth?: number; slow?: number; double?: boolean }) =>
        this.blink(typeof opts === 'number' ? { slow: opts } : opts),
      startle: (intensity?: number) => this.startle(intensity),
      poke: () => this.poke(),
      reboot: () => this.reboot(),
      // State & export
      setConfig: (partial: Partial<EyeConfig>) => this.setConfig(partial, true),
      getConfig: () => this.getConfig(),
      getTelemetry: () => this.getTelemetry(),
      getState: () => this.getState(),
      exportANSI: (mode?: ColorModeId) => this.exportHooks?.toANSI(mode ?? this.config.colorMode) ?? '',
      exportText: () => this.exportHooks?.toText() ?? '',
      command: (text: string) => this.executeCommand(text),
      subscribe: (fn: EyeListener) => this.subscribe(fn),
      reset: () => this.reset(),
      // Metadata catalogs
      anatomies: Object.keys(ANATOMIES) as AnatomyId[],
      emotions: Object.keys(EMOTIONS) as EmotionId[],
      renderModes: Object.keys(RENDER_MODES) as RenderModeId[],
      colorModes: Object.keys(COLOR_MODES) as ColorModeId[],
      backdrops: Object.keys(BACKDROPS) as BackdropId[],
      irises: Object.keys(IRISES) as IrisId[],
      organisms: Object.keys(ORGANISMS) as OrganismId[],
      skins: Object.keys(SKINS) as SkinId[],
    };

    (window as unknown as Record<string, unknown>).__UNCANNY_EYE__ = api;

    const onMessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || typeof data !== 'object' || data.source !== 'uncanny-eye-agent') return;
      const method = data.method as keyof typeof api;
      const args = Array.isArray(data.args) ? data.args : [];
      const fn = api[method];
      if (typeof fn === 'function') {
        const result = (fn as (...a: unknown[]) => unknown)(...args);
        if (data.id && ev.source && 'postMessage' in ev.source) {
          (ev.source as Window).postMessage({ source: 'uncanny-eye', id: data.id, result }, '*');
        }
        this.log(`[api] ${String(method)}(${args.map((a: unknown) => JSON.stringify(a)).join(', ')})`, 'api');
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      delete (window as unknown as Record<string, unknown>).__UNCANNY_EYE__;
    };
  }
}
