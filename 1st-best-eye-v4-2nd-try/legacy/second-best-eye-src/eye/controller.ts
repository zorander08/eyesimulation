import { AnimationEngine } from './animation';
import {
  ANATOMIES,
  BEHAVIOR_MODES,
  cloneAnatomyDefaults,
  CURATED_PRESETS,
  DEFAULT_CONFIG,
  IRISES,
  ORGANISMS,
  SKIN_TONES,
} from './config';
import { describePupilShape, EMOTIONS } from './emotions';
import { RENDER_STYLES } from './glyphs';
import { clamp } from './math';
import { COLOR_MODES } from './palettes';
import type {
  AnatomyId,
  AnatomyParams,
  BackgroundModeId,
  BehaviorModeId,
  CellFillMode,
  ColorModeId,
  CommandResult,
  CuratedPreset,
  EmotionId,
  EyeConfig,
  EyeEvent,
  EyeLogKind,
  EyePose,
  EyeTelemetry,
  IrisId,
  OrganismId,
  RenderStyleId,
  SkinToneId,
  UserPreset,
} from './types';

export type EyeListener = (event: EyeEvent) => void;

const CONFIG_STORAGE_KEY = 'uncanny-eye:config:v3';
const PRESETS_STORAGE_KEY = 'uncanny-eye:presets:v3';

export const CLI_COMPLETIONS = [
  'help',
  'anatomy entity',
  'anatomy masculine',
  'anatomy feminine',
  'neutral',
  'shock',
  'love',
  'rage',
  'fear',
  'focus',
  'disgust',
  'sadness',
  'sleepy',
  'hunt',
  'dream',
  'blink',
  'double blink',
  'startle',
  'poke',
  'style ascii',
  'style dense',
  'style punctuation',
  'style extended',
  'style alphanumeric',
  'style etching',
  'style custom',
  'style fullcolor-ascii',
  'style pixel',
  'color truecolor',
  'color ansi256',
  'color ansi16',
  'color mono',
  'color amber',
  'color cold-organic',
  'color biolum',
  'color thermal',
  'color sanguine',
  'color mycelium',
  'fill void',
  'fill veil',
  'fill solid',
  'iris sapphire',
  'iris steel',
  'iris honey',
  'iris rose-quartz',
  'iris ochre',
  'iris emerald',
  'iris violet',
  'iris amber',
  'iris crimson',
  'skin porcelain',
  'skin ivory',
  'skin warm',
  'skin olive',
  'skin bronze',
  'skin umber',
  'mode follow',
  'mode auto',
  'mode stare',
  'mode reading',
  'mode scan',
  'look center',
  'look left',
  'look right',
  'look up',
  'look down',
  'dark',
  'bright',
  'zoom in',
  'zoom out',
  'reset',
  'api',
  'ansi',
  'text',
  'snapshot',
  'copy',
  'fullscreen',
  'clear',
];

function mergeConfig(base: EyeConfig, patch: Partial<EyeConfig>): EyeConfig {
  const mergedParams: Record<AnatomyId, AnatomyParams> = {
    entity: { ...base.anatomyParams.entity, ...(patch.anatomyParams?.entity ?? {}) },
    masculine: { ...base.anatomyParams.masculine, ...(patch.anatomyParams?.masculine ?? {}) },
    feminine: { ...base.anatomyParams.feminine, ...(patch.anatomyParams?.feminine ?? {}) },
  };
  const next: EyeConfig = { ...base, ...patch, anatomyParams: mergedParams };
  if (!ANATOMIES[next.anatomy]) next.anatomy = 'entity';
  if (!EMOTIONS[next.emotion]) next.emotion = 'neutral';
  if (!RENDER_STYLES[next.renderStyle]) next.renderStyle = 'ascii';
  if (!COLOR_MODES[next.colorMode]) next.colorMode = 'truecolor';
  if (!IRISES[next.iris]) next.iris = 'ochre';
  if (!ORGANISMS[next.organism]) next.organism = 'abyssal';
  if (!SKIN_TONES[next.skinTone]) next.skinTone = 'porcelain';

  next.intensity = clamp(next.intensity, 0, 1);
  next.light = clamp(next.light, 0, 1);
  next.brightness = clamp(next.brightness, 0.5, 1.6);
  next.contrast = clamp(next.contrast, 0.5, 1.6);
  next.saturation = clamp(next.saturation, 0, 1.8);
  next.reflections = clamp(next.reflections, 0, 1.8);
  next.detail = clamp(next.detail, 0.3, 1.5);
  next.pupilScale = clamp(next.pupilScale, 0.45, 1.85);
  next.speed = clamp(next.speed, 0.2, 2.5);
  next.blinkRate = clamp(next.blinkRate, 0.0, 3.0);
  next.organicity = clamp(next.organicity, 0, 1);
  next.transitionSmoothness = clamp(next.transitionSmoothness, 0.3, 2.2);
  next.zoom = clamp(next.zoom, 0.65, 1.9);
  next.density = clamp(next.density, 0.68, 1.55);
  return next;
}

function loadSavedConfig(): Partial<EyeConfig> | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Partial<EyeConfig>) : null;
  } catch {
    return null;
  }
}

export function loadUserPresets(): UserPreset[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UserPreset[]) : [];
  } catch {
    return [];
  }
}

export function saveUserPresets(presets: UserPreset[]) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // ignore quota errors
  }
}

/**
 * Unified, AI-agent-ready controller for UNCANNY EYE v3.0.
 * An external agent can import `EyeController` directly, drive it through
 * `window.__UNCANNY_EYE__`, or send structured `postMessage` payloads
 * `{ source: 'uncanny-eye-agent', method, args }`.
 */
export class EyeController {
  readonly animation = new AnimationEngine();

  private config: EyeConfig;
  private preview: Partial<EyeConfig> | null = null;
  private listeners = new Set<EyeListener>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private lastPaletteByAnatomy: Record<AnatomyId, { iris: IrisId; skinTone: SkinToneId; organism: OrganismId }> = {
    entity: { iris: ANATOMIES.entity.defaultIris, skinTone: ANATOMIES.entity.defaultSkin, organism: ANATOMIES.entity.defaultOrganism },
    masculine: { iris: ANATOMIES.masculine.defaultIris, skinTone: ANATOMIES.masculine.defaultSkin, organism: ANATOMIES.masculine.defaultOrganism },
    feminine: { iris: ANATOMIES.feminine.defaultIris, skinTone: ANATOMIES.feminine.defaultSkin, organism: ANATOMIES.feminine.defaultOrganism },
  };
  private telemetry: EyeTelemetry;

  constructor(initial?: Partial<EyeConfig>, persist = true) {
    const base: EyeConfig = { ...DEFAULT_CONFIG, anatomyParams: cloneAnatomyDefaults() };
    const saved = persist ? loadSavedConfig() : null;
    this.config = mergeConfig(base, { ...(saved ?? {}), ...(initial ?? {}) });
    this.persistEnabled = persist;
    this.animation.emotions.setEmotion(this.config.emotion, this.config.intensity);
    this.lastPaletteByAnatomy[this.config.anatomy] = {
      iris: this.config.iris,
      skinTone: this.config.skinTone,
      organism: this.config.organism,
    };
    this.telemetry = {
      anatomy: this.config.anatomy,
      renderStyle: this.config.renderStyle,
      colorMode: this.config.colorMode,
      emotion: this.config.emotion,
      intensity: this.config.intensity,
      behavior: this.config.behavior,
      activity: 'пробуждается',
      yaw: 0,
      pitch: 0,
      pupilMm: 4.2,
      pupilShape: 'овал',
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

  private readonly persistEnabled: boolean;

  private scheduleSave() {
    if (!this.persistEnabled || typeof localStorage === 'undefined') return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(this.config));
      } catch {
        // ignore storage failures
      }
    }, 280);
  }

  private emit(ev: EyeEvent) {
    for (const fn of this.listeners) fn(ev);
  }

  subscribe(listener: EyeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  log(text: string, kind: EyeLogKind = 'eye') {
    this.emit({ type: 'log', kind, text });
  }

  getConfig(): EyeConfig {
    return {
      ...this.config,
      anatomyParams: {
        entity: { ...this.config.anatomyParams.entity },
        masculine: { ...this.config.anatomyParams.masculine },
        feminine: { ...this.config.anatomyParams.feminine },
      },
    };
  }

  getEffectiveConfig(): EyeConfig {
    return this.preview ? mergeConfig(this.config, this.preview) : this.config;
  }

  setPreview(partial: Partial<EyeConfig> | null) {
    this.preview = partial;
    const eff = this.getEffectiveConfig();
    this.animation.emotions.setEmotion(eff.emotion, eff.intensity);
  }

  setConfig(partial: Partial<EyeConfig>, silent = false) {
    const prev = this.config;
    const next = mergeConfig(prev, partial);
    this.config = next;

    // Remember per-anatomy palette choices
    this.lastPaletteByAnatomy[next.anatomy] = {
      iris: next.iris,
      skinTone: next.skinTone,
      organism: next.organism,
    };

    if (next.anatomy !== prev.anatomy) {
      this.emit({ type: 'anatomyChange', anatomy: next.anatomy });
      if (!silent) {
        const meta = ANATOMIES[next.anatomy];
        this.log(`профиль: ${meta.label.toLowerCase()} (${meta.en}).`, 'sys');
      }
    }

    if (next.emotion !== prev.emotion) {
      this.animation.emotions.setEmotion(next.emotion, next.intensity);
      this.animation.behavior.onEmotionChange(this.animation.time, next.emotion, this.animation.yaw, this.animation.pitch);
      this.emit({ type: 'emotionChange', emotion: next.emotion, intensity: next.intensity });
      if (!silent) {
        const meta = EMOTIONS[next.emotion];
        this.log(`эмоция: ${meta.label.toLowerCase()} (${Math.round(next.intensity * 100)}%) — ${meta.cue}.`, 'eye');
      }
    } else if (next.intensity !== prev.intensity) {
      this.animation.emotions.setIntensity(next.intensity);
    }

    if (next.behavior !== prev.behavior) {
      this.animation.behavior.onModeChange(this.animation.time, next.behavior);
    }

    this.scheduleSave();
    this.emit({ type: 'configChange', config: this.getConfig() });
  }

  setAnatomy(anatomy: AnatomyId, opts?: { keepPalette?: boolean; silent?: boolean }) {
    if (!ANATOMIES[anatomy]) return;
    if (anatomy === this.config.anatomy) return;
    const saved = this.lastPaletteByAnatomy[anatomy];
    if (opts?.keepPalette) {
      this.setConfig({ anatomy }, opts?.silent);
    } else {
      this.setConfig(
        {
          anatomy,
          iris: saved.iris,
          skinTone: saved.skinTone,
          organism: saved.organism,
        },
        opts?.silent,
      );
    }
  }

  setAnatomyParams(patch: Partial<AnatomyParams>, anatomy: AnatomyId = this.config.anatomy) {
    if (!ANATOMIES[anatomy]) return;
    this.setConfig(
      {
        anatomyParams: {
          ...this.config.anatomyParams,
          [anatomy]: { ...this.config.anatomyParams[anatomy], ...patch },
        },
      },
      true,
    );
  }

  resetAnatomyParams(anatomy: AnatomyId = this.config.anatomy) {
    if (!ANATOMIES[anatomy]) return;
    this.setConfig(
      {
        anatomyParams: {
          ...this.config.anatomyParams,
          [anatomy]: { ...ANATOMIES[anatomy].defaults },
        },
      },
      true,
    );
    this.log(`геометрия «${ANATOMIES[anatomy].label}» сброшена.`, 'sys');
  }

  applyPreset(preset: CuratedPreset) {
    const baseParams = { ...ANATOMIES[preset.anatomy].defaults, ...(preset.params ?? {}) };
    this.setConfig(
      {
        anatomy: preset.anatomy,
        iris: preset.iris,
        skinTone: preset.skinTone ?? this.config.skinTone,
        organism: preset.organism ?? this.config.organism,
        colorMode: preset.colorMode ?? this.config.colorMode,
        anatomyParams: {
          ...this.config.anatomyParams,
          [preset.anatomy]: baseParams,
        },
      },
      true,
    );
    this.log(`применён пресет «${preset.label}».`, 'sys');
  }

  setEmotion(emotion: EmotionId, opts?: { intensity?: number; silent?: boolean }) {
    if (!EMOTIONS[emotion]) return;
    const intensity = opts?.intensity !== undefined ? clamp(opts.intensity, 0, 1) : this.config.intensity;
    this.setConfig({ emotion, intensity }, opts?.silent);
  }

  pulseEmotion(emotion: EmotionId, strength = 0.85, decaySec = 0.9) {
    if (!EMOTIONS[emotion]) return;
    this.animation.emotions.pulse(emotion, strength, decaySec);
  }

  setIntensity(intensity: number) {
    this.setConfig({ intensity }, true);
  }

  setBehavior(behavior: BehaviorModeId) {
    this.setConfig({ behavior }, true);
  }

  setAutonomous(autonomous: boolean) {
    this.setConfig({ autonomous }, true);
  }

  setRenderStyle(renderStyle: RenderStyleId) {
    if (!RENDER_STYLES[renderStyle]) return;
    this.setConfig({ renderStyle }, true);
  }

  /** Alias for v2 API compatibility */
  setStyle(renderStyle: RenderStyleId) {
    this.setRenderStyle(renderStyle);
  }

  setCustomGlyphs(ramp: string, opts?: { invert?: boolean; contours?: boolean }) {
    this.setConfig(
      {
        renderStyle: 'custom',
        customGlyphs: ramp,
        ...(opts?.invert !== undefined ? { customGlyphInvert: opts.invert } : {}),
        ...(opts?.contours !== undefined ? { customGlyphContours: opts.contours } : {}),
      },
      true,
    );
  }

  setColorMode(colorMode: ColorModeId) {
    if (!COLOR_MODES[colorMode]) return;
    this.setConfig({ colorMode }, true);
  }

  setCellFill(cellFill: CellFillMode) {
    this.setConfig({ cellFill }, true);
  }

  setBackground(backgroundMode: BackgroundModeId, customBg?: string) {
    this.setConfig({ backgroundMode, ...(customBg ? { customBg } : {}) }, true);
  }

  setIris(iris: IrisId) {
    if (!IRISES[iris]) return;
    this.setConfig({ iris }, true);
  }

  setOrganism(organism: OrganismId) {
    if (!ORGANISMS[organism]) return;
    this.setConfig({ organism }, true);
  }

  setSkinTone(skinTone: SkinToneId) {
    if (!SKIN_TONES[skinTone]) return;
    this.setConfig({ skinTone }, true);
  }

  setAppearance(patch: Partial<Pick<EyeConfig, 'light' | 'brightness' | 'contrast' | 'saturation' | 'reflections' | 'detail' | 'density'>>) {
    this.setConfig(patch, true);
  }

  setAnimation(patch: Partial<Pick<EyeConfig, 'speed' | 'blinkRate' | 'organicity' | 'transitionSmoothness' | 'autonomous'>>) {
    this.setConfig(patch, true);
  }

  lookAt(yaw: number, pitch: number, opts?: { duration?: number; label?: string; pin?: boolean }) {
    this.animation.behavior.lookAt(
      this.animation.time,
      yaw,
      pitch,
      this.animation.yaw,
      this.animation.pitch,
      opts?.duration ?? 2.8,
      opts?.label ?? 'смотрит в заданную точку',
      opts?.pin ?? false,
    );
  }

  setTarget(nx: number, ny: number, opts?: { duration?: number; pin?: boolean }) {
    this.lookAt(clamp(nx, -1, 1) * 0.68, clamp(ny, -1, 1) * 0.44, opts);
  }

  clearGaze() {
    this.animation.behavior.clearManual();
    if (this.config.behavior === 'manual') this.setConfig({ behavior: 'follow' }, true);
  }

  noticePointer(nx: number, ny: number) {
    this.animation.behavior.noticeCursor(
      this.animation.time,
      clamp(nx, -1, 1) * 0.68,
      clamp(ny, -1, 1) * 0.44,
      this.config.behavior,
    );
  }

  noticeTyping(charCount: number) {
    this.animation.behavior.noticeTyping(this.animation.time, charCount);
  }

  blink(opts?: { depth?: number; slow?: number }) {
    this.animation.blink(opts?.depth ?? 1, opts?.slow ?? 1, (depth) => this.emit({ type: 'blink', depth }));
  }

  doubleBlink() {
    this.animation.doubleBlink((depth) => this.emit({ type: 'blink', depth }));
  }

  startle(intensity = 0.9) {
    this.animation.flinchStimulus(intensity, 0.9);
    this.pulseEmotion('shock', clamp(intensity, 0.25, 1), 0.78);
    this.emit({ type: 'startle', intensity });
  }

  poke() {
    this.animation.flinchStimulus(1, 0.85);
    this.blink({ depth: 1, slow: 0.72 });
    this.pulseEmotion('rage', 0.58, 1.05);
    this.emit({ type: 'poke' });
  }

  reboot() {
    this.animation.reboot();
  }

  reset() {
    const fresh: EyeConfig = { ...DEFAULT_CONFIG, anatomyParams: cloneAnatomyDefaults() };
    this.lastPaletteByAnatomy = {
      entity: { iris: ANATOMIES.entity.defaultIris, skinTone: ANATOMIES.entity.defaultSkin, organism: ANATOMIES.entity.defaultOrganism },
      masculine: { iris: ANATOMIES.masculine.defaultIris, skinTone: ANATOMIES.masculine.defaultSkin, organism: ANATOMIES.masculine.defaultOrganism },
      feminine: { iris: ANATOMIES.feminine.defaultIris, skinTone: ANATOMIES.feminine.defaultSkin, organism: ANATOMIES.feminine.defaultOrganism },
    };
    this.setConfig(fresh, true);
    this.clearGaze();
    this.log('все настройки сброшены к исходным.', 'sys');
  }

  step(dt: number): EyePose {
    const cfg = this.getEffectiveConfig();
    return this.animation.step(dt, cfg, {
      onBlink: (depth) => this.emit({ type: 'blink', depth }),
      onSaccade: (yaw, pitch) => this.emit({ type: 'saccade', yaw, pitch }),
      onEmotionDecay: () => {
        this.config = { ...this.config, emotion: 'neutral', intensity: 0.9 };
        this.emit({ type: 'configChange', config: this.getConfig() });
        this.log('эмоция постепенно угасла и вернулась к нейтрали.', 'eye');
      },
    });
  }

  recordFrameStats(pose: EyePose, fps: number, frameMs: number, cols: number, rows: number) {
    const cfg = this.getEffectiveConfig();
    const isHuman = cfg.anatomy !== 'entity';
    const override = cfg.anatomyParams[cfg.anatomy].pupilShape;
    this.telemetry = {
      anatomy: cfg.anatomy,
      renderStyle: cfg.renderStyle,
      colorMode: cfg.colorMode,
      emotion: this.animation.emotions.target,
      intensity: pose.intensity,
      behavior: cfg.behavior,
      activity: this.animation.behavior.activity,
      yaw: pose.yaw,
      pitch: pose.pitch,
      pupilMm: 1.8 + pose.pupil * 7.6,
      pupilShape: describePupilShape(pose.profile, isHuman, override),
      lid: pose.lid,
      tearPool: pose.tears.pool,
      blinkCount: this.animation.blinkCount,
      saccadeCount: this.animation.behavior.saccadeCount,
      fps,
      frameMs,
      cols,
      rows,
    };
  }

  getTelemetry(): EyeTelemetry {
    return this.telemetry;
  }

  getState() {
    return { config: this.getConfig(), telemetry: this.getTelemetry() };
  }

  // User presets helpers
  getPresets(): UserPreset[] {
    return loadUserPresets();
  }

  saveCurrentPreset(name: string): UserPreset {
    const clean = name.trim() || `Пресет ${new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
    const preset: UserPreset = {
      id: `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      createdAt: Date.now(),
      anatomy: this.config.anatomy,
      iris: this.config.iris,
      renderStyle: this.config.renderStyle,
      config: this.getConfig(),
    };
    const next = [preset, ...loadUserPresets()].slice(0, 24);
    saveUserPresets(next);
    this.log(`пресет «${clean}» сохранён.`, 'sys');
    return preset;
  }

  loadUserPreset(preset: UserPreset) {
    this.setConfig(preset.config, true);
    this.log(`загружен пресет «${preset.name}».`, 'sys');
  }

  deleteUserPreset(id: string) {
    const next = loadUserPresets().filter((p) => p.id !== id);
    saveUserPresets(next);
  }

  /** Parses terminal CLI commands (Russian + English). */
  executeCommand(raw: string): CommandResult {
    const input = raw.trim();
    if (!input) return { ok: true, message: '', kind: 'sys' };
    const low = input.toLowerCase();
    const parts = low.split(/\s+/);
    const has = (...words: string[]) => words.some((w) => low === w || low.startsWith(w + ' ') || parts.includes(w));
    const numMatch = low.match(/(-?\d+(?:[.,]\d+)?)/);
    const numVal = numMatch ? parseFloat(numMatch[1].replace(',', '.')) : null;

    if (has('help', '?', 'помощь', 'справка')) {
      return {
        ok: true,
        message: 'команды: anatomy (entity|masculine|feminine), нейтрально/шок/любовь/ярость/страх/фокус/отвращение/грусть/сонливость/охота/сон, style (ascii|dense|punctuation|extended|alphanumeric|etching|custom|fullcolor-ascii|pixel), color, fill, iris, skin, blink, startle, look, zoom, ansi, text, snapshot, reset, api.',
        kind: 'sys',
      };
    }
    if (has('api', 'sdk')) return { ok: true, message: 'открыта документация API v3.0.', kind: 'sys', action: 'api' };
    if (has('clear', 'cls', 'очистить')) return { ok: true, message: '', kind: 'sys', action: 'clear' };
    if (has('fullscreen', 'экран', 'fs')) return { ok: true, message: 'переключение полноэкранного режима.', kind: 'sys', action: 'fullscreen' };
    if (has('snapshot', 'png', 'скрин')) return { ok: true, message: 'сохраняю PNG-снимок…', kind: 'sys', action: 'snapshot' };
    if (has('ansi256')) return { ok: true, message: 'экспорт ANSI 256…', kind: 'sys', action: 'ansi256' };
    if (has('ansi', 'export')) return { ok: true, message: 'экспорт ANSI True Color…', kind: 'sys', action: 'ansi' };
    if (has('text', 'txt')) return { ok: true, message: 'экспорт текста…', kind: 'sys', action: 'text' };
    if (has('copy', 'скопировать')) return { ok: true, message: 'копирую ANSI-кадр…', kind: 'sys', action: 'copy' };
    if (has('reset', 'сброс')) {
      this.reset();
      return { ok: true, message: 'настройки сброшены к исходным.', kind: 'sys' };
    }

    // Anatomy switch
    if (has('anatomy', 'model', 'анатомия', 'профиль', 'entity', 'masculine', 'feminine', 'мужской', 'женский', 'сущность')) {
      if (has('masculine', 'masc', 'male', 'hunter', 'мужской')) {
        this.setAnatomy('masculine');
        return { ok: true, message: 'модель: MASCULINE (Idealized Hunter Eye).', kind: 'eye' };
      }
      if (has('feminine', 'fem', 'female', 'anime', 'женский')) {
        this.setAnatomy('feminine');
        return { ok: true, message: 'модель: FEMININE (Idealized Anime-Inspired).', kind: 'eye' };
      }
      if (has('entity', 'organism', 'сущность', 'организм')) {
        this.setAnatomy('entity');
        return { ok: true, message: 'модель: ENTITY (Unknown Organism).', kind: 'eye' };
      }
    }

    // Emotions (11)
    const emoMap: Record<string, EmotionId> = {
      neutral: 'neutral', calm: 'neutral', нейтрально: 'neutral', спокойно: 'neutral',
      shock: 'shock', шок: 'shock',
      love: 'love', affection: 'love', любовь: 'love', нежность: 'love', привязанность: 'love',
      rage: 'rage', anger: 'rage', ярость: 'rage', бешенство: 'rage', злость: 'rage',
      fear: 'fear', afraid: 'fear', страх: 'fear',
      focus: 'focus', фокус: 'focus', концентрация: 'focus',
      disgust: 'disgust', отвращение: 'disgust',
      sadness: 'sadness', sad: 'sadness', грусть: 'sadness', печаль: 'sadness',
      sleepy: 'sleepy', tired: 'sleepy', сонливость: 'sleepy',
      hunt: 'hunt', predator: 'hunt', охота: 'hunt',
      dream: 'dream', sleep: 'dream', rem: 'dream', сон: 'dream', спать: 'dream',
    };
    for (const [k, em] of Object.entries(emoMap)) {
      if (parts.includes(k)) {
        const intensity = numVal !== null ? (numVal > 1 ? numVal / 100 : numVal) : undefined;
        this.setEmotion(em, { intensity, silent: true });
        return { ok: true, message: `эмоция → ${EMOTIONS[em].label.toLowerCase()}.`, kind: 'eye' };
      }
    }

    // Actions
    if (low.includes('double blink') || low.includes('двойное')) {
      this.doubleBlink();
      return { ok: true, message: 'двойное моргание.', kind: 'eye' };
    }
    if (has('blink', 'моргни', 'моргнуть')) {
      this.blink();
      return { ok: true, message: 'моргание.', kind: 'eye' };
    }
    if (has('startle', 'бу', 'испугай', 'вздрогни')) {
      this.startle(0.95);
      return { ok: true, message: 'резкая реакция испуга.', kind: 'eye' };
    }
    if (has('poke', 'ткни')) {
      this.poke();
      return { ok: true, message: 'глаз инстинктивно дёрнулся и моргнул.', kind: 'eye' };
    }

    // Render styles
    const styleAliases: Record<string, RenderStyleId> = {
      ascii: 'ascii', classic: 'ascii',
      dense: 'dense',
      punctuation: 'punctuation', punct: 'punctuation', symbolic: 'punctuation',
      extended: 'extended', unicode: 'extended', geometric: 'extended', hybrid: 'extended',
      alphanumeric: 'alphanumeric', alnum: 'alphanumeric',
      etching: 'etching', hatch: 'etching', hatching: 'etching',
      custom: 'custom',
      'fullcolor-ascii': 'fullcolor-ascii', fullcolor: 'fullcolor-ascii', 'color-ascii': 'fullcolor-ascii',
      pixel: 'pixel', rgb: 'pixel', halfblock: 'pixel',
    };
    if (has('style', 'render', 'стиль', 'рендер') || parts[0] === 'pixel') {
      for (const p of parts) {
        if (styleAliases[p]) {
          this.setRenderStyle(styleAliases[p]);
          return { ok: true, message: `рендеринг → ${RENDER_STYLES[styleAliases[p]].label}.`, kind: 'sys' };
        }
      }
    }

    // Color modes
    if (has('color', 'palette', 'цвет', 'палитра')) {
      for (const p of parts) {
        if (COLOR_MODES[p as ColorModeId]) {
          this.setColorMode(p as ColorModeId);
          return { ok: true, message: `палитра → ${COLOR_MODES[p as ColorModeId].label}.`, kind: 'sys' };
        }
      }
    }

    // Cell fill
    if (has('fill', 'фон')) {
      for (const p of parts) {
        if (p === 'void' || p === 'veil' || p === 'solid') {
          this.setCellFill(p);
          return { ok: true, message: `заполнение ячеек → ${p}.`, kind: 'sys' };
        }
      }
    }

    // Iris
    if (has('iris', 'радужка')) {
      for (const p of parts) {
        if (IRISES[p as IrisId]) {
          this.setIris(p as IrisId);
          return { ok: true, message: `радужка → ${IRISES[p as IrisId].label}.`, kind: 'sys' };
        }
      }
    }

    // Skin / organism
    if (has('skin', 'кожа')) {
      for (const p of parts) {
        if (SKIN_TONES[p as SkinToneId]) {
          this.setSkinTone(p as SkinToneId);
          return { ok: true, message: `тон кожи → ${SKIN_TONES[p as SkinToneId].label}.`, kind: 'sys' };
        }
      }
    }
    if (has('body', 'organism', 'ткань')) {
      for (const p of parts) {
        if (ORGANISMS[p as OrganismId]) {
          this.setOrganism(p as OrganismId);
          return { ok: true, message: `ткань → ${ORGANISMS[p as OrganismId].label}.`, kind: 'sys' };
        }
      }
    }

    // Behavior mode
    if (has('mode', 'behavior', 'режим')) {
      for (const p of parts) {
        if (BEHAVIOR_MODES.some((b) => b.id === p)) {
          this.setBehavior(p as BehaviorModeId);
          return { ok: true, message: `поведение → ${p}.`, kind: 'sys' };
        }
      }
    }

    // Light & zoom
    if (has('dark', 'темно', 'ночь')) {
      this.setConfig({ light: 0.1 }, true);
      return { ok: true, message: 'свет приглушён — зрачок расширяется.', kind: 'eye' };
    }
    if (has('bright', 'ярко', 'светло')) {
      this.setConfig({ light: 0.95 }, true);
      return { ok: true, message: 'яркий свет — рефлекс сжал зрачок.', kind: 'eye' };
    }
    if (low.includes('zoom in') || has('ближе')) {
      this.setConfig({ zoom: this.config.zoom + 0.25 }, true);
      return { ok: true, message: 'приближено.', kind: 'sys' };
    }
    if (low.includes('zoom out') || has('дальше')) {
      this.setConfig({ zoom: this.config.zoom - 0.25 }, true);
      return { ok: true, message: 'отдалено.', kind: 'sys' };
    }

    // Look directions
    if (has('look', 'смотри', 'взгляд')) {
      let y = 0;
      let p = 0;
      if (has('left', 'влево', 'лево')) y = -0.82;
      if (has('right', 'вправо', 'право')) y = 0.82;
      if (has('up', 'вверх', 'верх')) p = -0.78;
      if (has('down', 'вниз', 'низ')) p = 0.78;
      if (has('center', 'центр', 'прямо')) {
        y = 0;
        p = 0;
      }
      this.setTarget(y, p, { duration: 3.2 });
      return { ok: true, message: 'взгляд переведён.', kind: 'eye' };
    }

    return { ok: false, message: `неизвестная команда «${input}». введите help.`, kind: 'error' };
  }

  /** Attach global bridge so an external AI agent or parent iframe can drive the eye. */
  attachAgentBridge(): () => void {
    const api = {
      version: '3.0',
      // Anatomy
      setAnatomy: (anatomy: AnatomyId, keepPalette = false) => this.setAnatomy(anatomy, { keepPalette, silent: true }),
      setAnatomyParams: (patch: Partial<AnatomyParams>, anatomy?: AnatomyId) => this.setAnatomyParams(patch, anatomy),
      resetAnatomyParams: (anatomy?: AnatomyId) => this.resetAnatomyParams(anatomy),
      applyPreset: (presetId: string) => {
        const found = CURATED_PRESETS.find((p) => p.id === presetId);
        if (found) this.applyPreset(found);
      },
      // Emotions
      setEmotion: (emotion: EmotionId, intensity?: number) => this.setEmotion(emotion, { intensity, silent: true }),
      pulseEmotion: (emotion: EmotionId, strength?: number, decaySec?: number) => this.pulseEmotion(emotion, strength, decaySec),
      setIntensity: (intensity: number) => this.setIntensity(intensity),
      // Gaze & Behavior
      setBehavior: (mode: BehaviorModeId) => this.setBehavior(mode),
      setAutonomous: (enabled: boolean) => this.setAutonomous(enabled),
      lookAt: (yaw: number, pitch: number, duration?: number) => this.lookAt(yaw, pitch, { duration }),
      setTarget: (nx: number, ny: number, pin?: boolean) => this.setTarget(nx, ny, { pin }),
      clearGaze: () => this.clearGaze(),
      // Animation & Reflexes
      setAnimation: (patch: Partial<Pick<EyeConfig, 'speed' | 'blinkRate' | 'organicity' | 'transitionSmoothness' | 'autonomous'>>) =>
        this.setAnimation(patch),
      blink: (slow?: number) => this.blink({ slow }),
      doubleBlink: () => this.doubleBlink(),
      startle: (intensity?: number) => this.startle(intensity),
      poke: () => this.poke(),
      // Rendering & Appearance
      setRenderMode: (style: RenderStyleId) => this.setRenderStyle(style),
      setRenderStyle: (style: RenderStyleId) => this.setRenderStyle(style),
      setStyle: (style: RenderStyleId) => this.setRenderStyle(style),
      setCustomGlyphs: (ramp: string, invert?: boolean, contours?: boolean) => this.setCustomGlyphs(ramp, { invert, contours }),
      setColorMode: (mode: ColorModeId) => this.setColorMode(mode),
      setCellFill: (fill: CellFillMode) => this.setCellFill(fill),
      setBackground: (mode: BackgroundModeId, customBg?: string) => this.setBackground(mode, customBg),
      setIris: (iris: IrisId) => this.setIris(iris),
      setOrganism: (org: OrganismId) => this.setOrganism(org),
      setSkinTone: (skin: SkinToneId) => this.setSkinTone(skin),
      setAppearance: (patch: Partial<Pick<EyeConfig, 'light' | 'brightness' | 'contrast' | 'saturation' | 'reflections' | 'detail' | 'density'>>) =>
        this.setAppearance(patch),
      // Config / Telemetry / Events
      setConfig: (partial: Partial<EyeConfig>) => this.setConfig(partial, true),
      getConfig: () => this.getConfig(),
      getTelemetry: () => this.getTelemetry(),
      getState: () => this.getState(),
      command: (text: string) => this.executeCommand(text),
      subscribe: (fn: EyeListener) => this.subscribe(fn),
      reset: () => this.reset(),
      // Dictionaries
      anatomies: Object.keys(ANATOMIES) as AnatomyId[],
      emotions: Object.keys(EMOTIONS) as EmotionId[],
      renderStyles: Object.keys(RENDER_STYLES) as RenderStyleId[],
      colorModes: Object.keys(COLOR_MODES) as ColorModeId[],
      irises: Object.keys(IRISES) as IrisId[],
      skinTones: Object.keys(SKIN_TONES) as SkinToneId[],
      organisms: Object.keys(ORGANISMS) as OrganismId[],
      presets: CURATED_PRESETS.map((p) => p.id),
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
