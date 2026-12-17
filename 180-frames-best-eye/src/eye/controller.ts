import {
  ANATOMIES,
  BEHAVIOR_MODES,
  cloneAnatomyDefaults,
  COLOR_MODES,
  CURATED_PRESETS,
  DEFAULT_CONFIG,
  describePupilShape,
  EMOTION_IDS,
  EMOTIONS,
  formatActivity,
  IRISES,
  LASH_COLORS,
  ORGANISMS,
  RENDER_STYLES,
  SKIN_TONES,
} from './config';
import { compileCustomRamp } from './glyphAtlas';
import { loadSavedConfig, loadUserPresets, sanitizeConfig, saveConfig, saveUserPresets } from './presets';
import { EyeRenderer } from './renderer';
import type {
  AgentExportHooks,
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
  EyeTelemetry,
  IrisId,
  LashColorId,
  OrganismId,
  PixelSubMode,
  RenderStyleId,
  SkinToneId,
  UserPreset,
} from './types';
import { EV_BLINK, EV_EMOTION_DECAY, EV_SACCADE, EV_TEAR, getWasmInfo, WasmEyeHandle } from './wasmBridge';

export type EyeListener = (event: EyeEvent) => void;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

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
  'tear',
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
  'iris amethyst-rose',
  'iris celestial-jade',
  'iris obsidian-silver',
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
  'skin moonlight',
  'lash auto',
  'lash obsidian',
  'lash espresso',
  'lash indigo',
  'lash frost',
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
  'zen',
  'reset',
  'api',
  'ansi',
  'ansi256',
  'text',
  'json',
  'snapshot',
  'copy',
  'fullscreen',
  'clear',
];

function emoIndex(id: EmotionId): number {
  const i = EMOTION_IDS.indexOf(id);
  return i >= 0 ? i : 0;
}

/**
 * Unified AI-agent-ready controller for UNCANNY EYE v4.0 (Rust + WebAssembly core).
 * Backwards-compatible with both `second-best-eye` and `best-eye` Agent API contracts.
 */
export class EyeController {
  readonly handle: WasmEyeHandle;
  readonly renderer: EyeRenderer;

  private config: EyeConfig;
  private preview: Partial<EyeConfig> | null = null;
  private listeners = new Set<EyeListener>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private lastAsciiStyle: RenderStyleId = 'ascii';
  private paused = false;
  private exportHooks: AgentExportHooks | null = null;
  private readonly persistEnabled: boolean;
  private telemetry: EyeTelemetry;

  private lastPaletteByAnatomy: Record<
    AnatomyId,
    { iris: IrisId; skinTone: SkinToneId; organism: OrganismId; lashColor: LashColorId }
  > = {
    entity: {
      iris: ANATOMIES.entity.defaultIris,
      skinTone: ANATOMIES.entity.defaultSkin,
      organism: ANATOMIES.entity.defaultOrganism,
      lashColor: ANATOMIES.entity.defaultLashColor,
    },
    masculine: {
      iris: ANATOMIES.masculine.defaultIris,
      skinTone: ANATOMIES.masculine.defaultSkin,
      organism: ANATOMIES.masculine.defaultOrganism,
      lashColor: ANATOMIES.masculine.defaultLashColor,
    },
    feminine: {
      iris: ANATOMIES.feminine.defaultIris,
      skinTone: ANATOMIES.feminine.defaultSkin,
      organism: ANATOMIES.feminine.defaultOrganism,
      lashColor: ANATOMIES.feminine.defaultLashColor,
    },
  };

  constructor(initial?: Partial<EyeConfig>, persist = true, seed?: number) {
    this.handle = new WasmEyeHandle(seed);
    this.renderer = new EyeRenderer(this.handle);
    this.persistEnabled = persist;

    const base: EyeConfig = { ...DEFAULT_CONFIG, anatomyParams: cloneAnatomyDefaults() };
    const saved = persist ? loadSavedConfig() : null;
    this.config = sanitizeConfig(initial ?? {}, sanitizeConfig(saved ?? {}, base));
    if (this.config.renderStyle !== 'pixel') {
      this.lastAsciiStyle = this.config.renderStyle;
    }

    this.lastPaletteByAnatomy[this.config.anatomy] = {
      iris: this.config.iris,
      skinTone: this.config.skinTone,
      organism: this.config.organism,
      lashColor: this.config.lashColor,
    };

    this.syncWasmConfig();
    this.handle.ex.eye_set_emotion(this.handle.ptr, emoIndex(this.config.emotion), this.config.intensity, 0);

    this.telemetry = {
      engine: 'rust-wasm',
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
      rgbaW: 0,
      rgbaH: 0,
    };
  }

  private syncWasmConfig() {
    const eff = this.getEffectiveConfig();
    const ramp = compileCustomRamp(eff.customGlyphs, eff.customGlyphAutoSort, eff.customGlyphInvert);
    this.handle.syncConfig(eff, ramp);
  }

  private scheduleSave() {
    if (!this.persistEnabled || typeof localStorage === 'undefined') return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      saveConfig(this.config);
      this.saveTimer = null;
    }, 260);
  }

  flushSave() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.persistEnabled) saveConfig(this.config);
  }

  setExportHooks(hooks: AgentExportHooks | null) {
    this.exportHooks = hooks;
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
    return this.preview ? sanitizeConfig(this.preview, this.config) : this.config;
  }

  /** Freeze-free hover preview (does not trigger shock freeze or reset hold timer). */
  setPreview(partial: Partial<EyeConfig> | null) {
    this.preview = partial;
    this.syncWasmConfig();
    if (partial && (partial.emotion !== undefined || partial.intensity !== undefined)) {
      const eff = this.getEffectiveConfig();
      this.handle.ex.eye_set_emotion(this.handle.ptr, emoIndex(eff.emotion), eff.intensity, 1);
    } else {
      this.handle.ex.eye_clear_preview(this.handle.ptr);
    }
  }

  setConfig(partial: Partial<EyeConfig>, silent = false) {
    const prev = this.config;
    const next = sanitizeConfig(partial, prev);
    this.config = next;

    if (next.renderStyle !== 'pixel') {
      this.lastAsciiStyle = next.renderStyle;
    }

    this.lastPaletteByAnatomy[next.anatomy] = {
      iris: next.iris,
      skinTone: next.skinTone,
      organism: next.organism,
      lashColor: next.lashColor,
    };

    this.syncWasmConfig();

    if (next.anatomy !== prev.anatomy) {
      this.emit({ type: 'anatomyChange', anatomy: next.anatomy });
      if (!silent) {
        const meta = ANATOMIES[next.anatomy];
        this.log(`профиль: ${meta.label.toLowerCase()} (${meta.en}).`, 'sys');
      }
    }

    if (next.renderStyle !== prev.renderStyle) {
      this.emit({ type: 'renderModeChange', renderMode: next.renderStyle });
    }

    if (next.emotion !== prev.emotion) {
      this.handle.ex.eye_set_emotion(this.handle.ptr, emoIndex(next.emotion), next.intensity, 0);
      this.emit({ type: 'emotionChange', emotion: next.emotion, intensity: next.intensity });
      if (!silent) {
        const meta = EMOTIONS[next.emotion];
        this.log(`эмоция: ${meta.label.toLowerCase()} (${Math.round(next.intensity * 100)}%) — ${meta.cue}.`, 'eye');
      }
    } else if (next.intensity !== prev.intensity) {
      this.handle.ex.eye_set_intensity(this.handle.ptr, next.intensity);
    }

    this.scheduleSave();
    this.emit({ type: 'configChange', config: this.getConfig() });
  }

  setAnatomy(anatomy: AnatomyId, opts?: { keepPalette?: boolean; silent?: boolean }) {
    if (!(anatomy in ANATOMIES) || anatomy === this.config.anatomy) return;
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
          lashColor: saved.lashColor,
        },
        opts?.silent,
      );
    }
  }

  setAnatomyParams(patch: Partial<AnatomyParams>, anatomy: AnatomyId = this.config.anatomy) {
    if (!(anatomy in ANATOMIES)) return;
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
    if (!(anatomy in ANATOMIES)) return;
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
        skinTone: preset.skinTone ?? this.lastPaletteByAnatomy[preset.anatomy].skinTone,
        organism: preset.organism ?? this.lastPaletteByAnatomy[preset.anatomy].organism,
        lashColor: preset.lashColor ?? 'auto',
        colorMode: preset.colorMode ?? this.config.colorMode,
        ...(preset.emotion !== undefined ? { emotion: preset.emotion } : {}),
        ...(preset.intensity !== undefined ? { intensity: preset.intensity } : {}),
        anatomyParams: {
          ...this.config.anatomyParams,
          [preset.anatomy]: baseParams,
        },
      },
      true,
    );
    this.log(`применён пресет «${preset.label}».`, 'sys');
  }

  setEmotion(emotion: EmotionId, opts?: number | { intensity?: number; silent?: boolean }) {
    if (!(emotion in EMOTIONS)) return;
    const rawInt = typeof opts === 'number' ? opts : opts?.intensity;
    const silent = typeof opts === 'object' ? opts?.silent : false;
    const intensity = rawInt !== undefined ? clamp(rawInt, 0, 1) : this.config.intensity;
    this.setConfig({ emotion, intensity }, silent);
  }

  pulseEmotion(emotion: EmotionId, strength = 0.85, decaySec = 0.9) {
    if (!(emotion in EMOTIONS)) return;
    this.handle.ex.eye_pulse_emotion(this.handle.ptr, emoIndex(emotion), clamp(strength, 0, 1), Math.max(0.15, decaySec));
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
    if (!(renderStyle in RENDER_STYLES)) return;
    this.setConfig({ renderStyle }, true);
  }

  togglePixelMode(force?: boolean) {
    const wantPixel = force !== undefined ? force : this.config.renderStyle !== 'pixel';
    if (wantPixel) {
      if (this.config.renderStyle !== 'pixel') this.lastAsciiStyle = this.config.renderStyle;
      this.setRenderStyle('pixel');
    } else {
      this.setRenderStyle(this.lastAsciiStyle === 'pixel' ? 'ascii' : this.lastAsciiStyle);
    }
  }

  setCustomGlyphs(ramp: string, opts?: { autoSort?: boolean; invert?: boolean; contours?: boolean }) {
    this.setConfig(
      {
        renderStyle: 'custom',
        customGlyphs: ramp,
        ...(opts?.autoSort !== undefined ? { customGlyphAutoSort: opts.autoSort } : {}),
        ...(opts?.invert !== undefined ? { customGlyphInvert: opts.invert } : {}),
        ...(opts?.contours !== undefined ? { customGlyphContours: opts.contours } : {}),
      },
      true,
    );
  }

  setPixelOptions(opts: { mode?: PixelSubMode; aa?: boolean; dither?: boolean; grid?: boolean }) {
    this.setConfig(
      {
        ...(opts.mode !== undefined ? { pixelMode: opts.mode } : {}),
        ...(opts.aa !== undefined ? { pixelAA: opts.aa } : {}),
        ...(opts.dither !== undefined ? { pixelDither: opts.dither } : {}),
        ...(opts.grid !== undefined ? { pixelGrid: opts.grid } : {}),
      },
      true,
    );
  }

  setColorMode(colorMode: ColorModeId) {
    if (!(colorMode in COLOR_MODES)) return;
    this.setConfig({ colorMode }, true);
  }

  setCellFill(cellFill: CellFillMode) {
    this.setConfig({ cellFill }, true);
  }

  setBackground(backgroundMode: BackgroundModeId, customBg?: string) {
    this.setConfig({ backgroundMode, ...(customBg ? { customBg } : {}) }, true);
  }

  setIris(iris: IrisId) {
    if (!(iris in IRISES)) return;
    this.setConfig({ iris }, true);
  }

  setOrganism(organism: OrganismId) {
    if (!(organism in ORGANISMS)) return;
    this.setConfig({ organism }, true);
  }

  setSkinTone(skinTone: SkinToneId) {
    if (!(skinTone in SKIN_TONES)) return;
    this.setConfig({ skinTone }, true);
  }

  setLashColor(lashColor: LashColorId) {
    if (!(lashColor in LASH_COLORS)) return;
    this.setConfig({ lashColor }, true);
  }

  setAppearance(
    patch: Partial<Pick<EyeConfig, 'light' | 'brightness' | 'contrast' | 'saturation' | 'reflections' | 'detail' | 'density'>>,
  ) {
    this.setConfig(patch, true);
  }

  setAnimation(
    patch: Partial<Pick<EyeConfig, 'speed' | 'blinkRate' | 'organicity' | 'transitionSmoothness' | 'autonomous'>>,
  ) {
    this.setConfig(patch, true);
  }

  setPaused(paused: boolean) {
    this.paused = paused;
  }

  isPaused(): boolean {
    return this.paused;
  }

  setNearFocus(v: number) {
    this.handle.ex.eye_set_near_focus(this.handle.ptr, clamp(v, 0, 1));
  }

  lookAt(yaw: number, pitch: number, opts?: { duration?: number; pin?: boolean }) {
    this.handle.ex.eye_look_at(this.handle.ptr, yaw, pitch, opts?.duration ?? 2.8, opts?.pin ? 1 : 0);
  }

  setTarget(nx: number, ny: number, opts?: { duration?: number; pin?: boolean }) {
    this.lookAt(clamp(nx, -1, 1) * 0.68, clamp(ny, -1, 1) * 0.44, opts);
  }

  clearGaze() {
    this.handle.ex.eye_clear_gaze(this.handle.ptr);
    if (this.config.behavior === 'manual') this.setConfig({ behavior: 'follow' }, true);
  }

  noticePointer(nx: number, ny: number) {
    this.handle.ex.eye_notice_pointer(this.handle.ptr, clamp(nx, -1, 1) * 0.68, clamp(ny, -1, 1) * 0.44);
  }

  noticeTyping(charCount: number) {
    this.handle.ex.eye_notice_typing(this.handle.ptr, Math.max(0, charCount | 0));
  }

  blink(opts?: { depth?: number; slow?: number; double?: boolean }) {
    if (opts?.double) {
      this.doubleBlink();
      return;
    }
    const d = this.handle.ex.eye_blink(this.handle.ptr, opts?.depth ?? 1, opts?.slow ?? 1);
    if (d >= 0) this.emit({ type: 'blink', depth: d });
  }

  doubleBlink() {
    const d = this.handle.ex.eye_double_blink(this.handle.ptr);
    if (d >= 0) this.emit({ type: 'blink', depth: d });
  }

  triggerTear() {
    this.handle.ex.eye_trigger_tear(this.handle.ptr);
    this.emit({ type: 'tear' });
  }

  dilate(amount = 0.5) {
    this.handle.ex.eye_dilate(this.handle.ptr, amount);
  }

  startle(intensity = 0.9) {
    this.handle.ex.eye_startle(this.handle.ptr, clamp(intensity, 0.25, 1));
    this.emit({ type: 'startle', intensity });
  }

  poke() {
    this.handle.ex.eye_poke(this.handle.ptr);
    this.emit({ type: 'poke' });
  }

  reboot() {
    this.handle.ex.eye_reboot(this.handle.ptr);
  }

  reset() {
    const fresh: EyeConfig = { ...DEFAULT_CONFIG, anatomyParams: cloneAnatomyDefaults() };
    this.lastPaletteByAnatomy = {
      entity: { iris: ANATOMIES.entity.defaultIris, skinTone: ANATOMIES.entity.defaultSkin, organism: ANATOMIES.entity.defaultOrganism, lashColor: 'auto' },
      masculine: { iris: ANATOMIES.masculine.defaultIris, skinTone: ANATOMIES.masculine.defaultSkin, organism: ANATOMIES.masculine.defaultOrganism, lashColor: 'auto' },
      feminine: { iris: ANATOMIES.feminine.defaultIris, skinTone: ANATOMIES.feminine.defaultSkin, organism: ANATOMIES.feminine.defaultOrganism, lashColor: 'auto' },
    };
    this.setConfig(fresh, true);
    this.clearGaze();
    this.log('все настройки сброшены к исходным.', 'sys');
  }

  step(dt: number) {
    if (this.paused) return;
    this.handle.ex.eye_step(this.handle.ptr, dt);
    const t = this.handle.telemetry();
    const flags = t[12] | 0;
    if (flags & EV_BLINK) this.emit({ type: 'blink', depth: t[13] });
    if (flags & EV_SACCADE) this.emit({ type: 'saccade', yaw: t[14], pitch: t[15] });
    if (flags & EV_TEAR) this.emit({ type: 'tear' });
    if (flags & EV_EMOTION_DECAY) {
      this.config = { ...this.config, emotion: 'neutral' };
      this.scheduleSave();
      this.emit({ type: 'configChange', config: this.getConfig() });
      this.log('эмоция постепенно угасла и вернулась к нейтрали.', 'eye');
    }
  }

  recordFrameStats(fps: number, frameMs: number) {
    const cfg = this.getEffectiveConfig();
    const t = this.handle.telemetry();
    const isHuman = cfg.anatomy !== 'entity';
    const override = cfg.anatomyParams[cfg.anatomy].pupilShape;
    const emoIdx = clamp(t[11] | 0, 0, EMOTION_IDS.length - 1);
    this.telemetry = {
      engine: 'rust-wasm',
      anatomy: cfg.anatomy,
      renderStyle: cfg.renderStyle,
      colorMode: cfg.colorMode,
      emotion: EMOTION_IDS[emoIdx],
      intensity: t[5],
      behavior: cfg.behavior,
      activity: this.paused ? 'на паузе' : formatActivity(t[9] | 0, t[10] | 0),
      yaw: t[0],
      pitch: t[1],
      pupilMm: 1.8 + t[2] * 7.6,
      pupilShape: describePupilShape(t[16], t[17], t[18], t[19], t[20], t[21], isHuman, override),
      lid: t[3],
      tearPool: t[4],
      blinkCount: t[7] | 0,
      saccadeCount: t[8] | 0,
      fps,
      frameMs,
      cols: this.renderer.cols,
      rows: this.renderer.rows,
      rgbaW: this.renderer.rgbaW,
      rgbaH: this.renderer.rgbaH,
    };
  }

  getTelemetry(): EyeTelemetry {
    return this.telemetry;
  }

  getState() {
    return { config: this.getConfig(), telemetry: this.getTelemetry(), engine: getWasmInfo() };
  }

  // Presets & JSON import/export
  getPresets(): UserPreset[] {
    return loadUserPresets();
  }

  saveCurrentPreset(name: string): UserPreset {
    const clean =
      name.trim().slice(0, 40) ||
      `Пресет ${new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
    const preset: UserPreset = {
      id: `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      createdAt: Date.now(),
      anatomy: this.config.anatomy,
      iris: this.config.iris,
      renderStyle: this.config.renderStyle,
      config: this.getConfig(),
    };
    const next = [preset, ...loadUserPresets()].slice(0, 32);
    saveUserPresets(next);
    this.log(`пресет «${clean}» сохранён.`, 'sys');
    return preset;
  }

  loadUserPreset(preset: UserPreset) {
    this.setConfig(preset.config, true);
    this.log(`загружен пресет «${preset.name}».`, 'sys');
  }

  deleteUserPreset(id: string) {
    saveUserPresets(loadUserPresets().filter((p) => p.id !== id));
  }

  importConfigJson(rawJson: string): boolean {
    try {
      const parsed = JSON.parse(rawJson);
      if (!parsed || typeof parsed !== 'object') return false;
      const sanitized = sanitizeConfig(parsed, this.config);
      this.setConfig(sanitized, true);
      this.log('конфигурация JSON импортирована.', 'sys');
      return true;
    } catch {
      return false;
    }
  }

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
        message:
          'команды: anatomy (entity|masculine|feminine), нейтрально/шок/любовь/ярость/страх/фокус/отвращение/грусть/сонливость/охота/сон, style (ascii|dense|punctuation|extended|alphanumeric|etching|custom|fullcolor-ascii|pixel), color, fill, iris, skin, lash, blink, tear, startle, look, zoom, zen, ansi, text, json, snapshot, reset, api.',
        kind: 'sys',
      };
    }
    if (has('api', 'sdk')) return { ok: true, message: 'открыта документация API v4.0.', kind: 'sys', action: 'api' };
    if (has('clear', 'cls', 'очистить')) return { ok: true, message: '', kind: 'sys', action: 'clear' };
    if (has('fullscreen', 'экран', 'fs')) return { ok: true, message: 'переключение полноэкранного режима.', kind: 'sys', action: 'fullscreen' };
    if (has('zen', 'дзен')) return { ok: true, message: 'переключение чистого экрана.', kind: 'sys', action: 'zen' };
    if (has('snapshot', 'png', 'скрин')) return { ok: true, message: 'сохраняю PNG-снимок…', kind: 'sys', action: 'snapshot' };
    if (has('ansi256')) return { ok: true, message: 'экспорт ANSI 256…', kind: 'sys', action: 'ansi256' };
    if (has('ansi', 'export')) return { ok: true, message: 'экспорт ANSI True Color…', kind: 'sys', action: 'ansi' };
    if (has('text', 'txt')) return { ok: true, message: 'экспорт текста…', kind: 'sys', action: 'text' };
    if (has('json')) return { ok: true, message: 'экспорт конфигурации JSON…', kind: 'sys', action: 'json' };
    if (has('copy', 'скопировать')) return { ok: true, message: 'копирую ANSI-кадр…', kind: 'sys', action: 'copy' };
    if (has('reset', 'сброс')) {
      this.reset();
      return { ok: true, message: 'настройки сброшены к исходным.', kind: 'sys' };
    }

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

    if (low.includes('double blink') || low.includes('двойное')) {
      this.doubleBlink();
      return { ok: true, message: 'двойное моргание.', kind: 'eye' };
    }
    if (has('blink', 'моргни', 'моргнуть')) {
      this.blink();
      return { ok: true, message: 'моргание.', kind: 'eye' };
    }
    if (has('tear', 'слеза', 'cry')) {
      this.triggerTear();
      return { ok: true, message: 'капля слезы скатилась по веку.', kind: 'eye' };
    }
    if (has('startle', 'бу', 'испугай', 'вздрогни')) {
      this.startle(0.95);
      return { ok: true, message: 'резкая реакция испуга.', kind: 'eye' };
    }
    if (has('poke', 'ткни')) {
      this.poke();
      return { ok: true, message: 'глаз инстинктивно дёрнулся и моргнул.', kind: 'eye' };
    }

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

    if (has('color', 'palette', 'цвет', 'палитра')) {
      for (const p of parts) {
        if (p in COLOR_MODES) {
          this.setColorMode(p as ColorModeId);
          return { ok: true, message: `палитра → ${COLOR_MODES[p as ColorModeId].label}.`, kind: 'sys' };
        }
      }
    }

    if (has('fill', 'фон')) {
      for (const p of parts) {
        if (p === 'void' || p === 'veil' || p === 'solid') {
          this.setCellFill(p);
          return { ok: true, message: `заполнение ячеек → ${p}.`, kind: 'sys' };
        }
      }
    }

    if (has('iris', 'радужка')) {
      for (const p of parts) {
        if (p in IRISES) {
          this.setIris(p as IrisId);
          return { ok: true, message: `радужка → ${IRISES[p as IrisId].label}.`, kind: 'sys' };
        }
      }
    }

    if (has('skin', 'кожа')) {
      for (const p of parts) {
        if (p in SKIN_TONES) {
          this.setSkinTone(p as SkinToneId);
          return { ok: true, message: `тон кожи → ${SKIN_TONES[p as SkinToneId].label}.`, kind: 'sys' };
        }
      }
    }

    if (has('lash', 'ресницы')) {
      for (const p of parts) {
        if (p in LASH_COLORS) {
          this.setLashColor(p as LashColorId);
          return { ok: true, message: `цвет ресниц → ${LASH_COLORS[p as LashColorId].label}.`, kind: 'sys' };
        }
      }
    }

    if (has('body', 'organism', 'ткань')) {
      for (const p of parts) {
        if (p in ORGANISMS) {
          this.setOrganism(p as OrganismId);
          return { ok: true, message: `ткань → ${ORGANISMS[p as OrganismId].label}.`, kind: 'sys' };
        }
      }
    }

    if (has('mode', 'behavior', 'режим')) {
      for (const p of parts) {
        if (BEHAVIOR_MODES.some((b) => b.id === p)) {
          this.setBehavior(p as BehaviorModeId);
          return { ok: true, message: `поведение → ${p}.`, kind: 'sys' };
        }
      }
    }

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

  attachAgentBridge(): () => void {
    const api = {
      version: '4.0',
      getEngineInfo: () => getWasmInfo(),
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
      setPaused: (paused: boolean) => this.setPaused(paused),
      blink: (slow?: number) => this.blink({ slow }),
      doubleBlink: () => this.doubleBlink(),
      triggerTear: () => this.triggerTear(),
      startle: (intensity?: number) => this.startle(intensity),
      poke: () => this.poke(),
      // Rendering & Appearance
      setRenderMode: (style: RenderStyleId) => this.setRenderStyle(style),
      setRenderStyle: (style: RenderStyleId) => this.setRenderStyle(style),
      setStyle: (style: RenderStyleId) => this.setRenderStyle(style),
      togglePixelMode: (force?: boolean) => this.togglePixelMode(force),
      setPixelOptions: (opts: { mode?: PixelSubMode; aa?: boolean; dither?: boolean; grid?: boolean }) => this.setPixelOptions(opts),
      setCustomGlyphs: (ramp: string, invert?: boolean, contours?: boolean, autoSort?: boolean) =>
        this.setCustomGlyphs(ramp, { invert, contours, autoSort }),
      setColorMode: (mode: ColorModeId) => this.setColorMode(mode),
      setCellFill: (fill: CellFillMode) => this.setCellFill(fill),
      setBackground: (mode: BackgroundModeId, customBg?: string) => this.setBackground(mode, customBg),
      setBackdrop: (mode: BackgroundModeId) => this.setBackground(mode),
      setIris: (iris: IrisId) => this.setIris(iris),
      setOrganism: (org: OrganismId) => this.setOrganism(org),
      setSkinTone: (skin: SkinToneId) => this.setSkinTone(skin),
      setSkin: (skin: SkinToneId) => this.setSkinTone(skin),
      setLashColor: (lash: LashColorId) => this.setLashColor(lash),
      setAppearance: (patch: Partial<Pick<EyeConfig, 'light' | 'brightness' | 'contrast' | 'saturation' | 'reflections' | 'detail' | 'density'>>) =>
        this.setAppearance(patch),
      // Export hooks
      exportANSI: (mode?: ColorModeId) => this.exportHooks?.exportANSI?.(mode) ?? this.renderer.toANSI(mode ?? this.config.colorMode),
      exportDiffANSI: () => this.exportHooks?.exportDiffANSI?.() ?? this.renderer.toDiffANSI(),
      exportText: () => this.exportHooks?.exportText?.() ?? this.renderer.toText(),
      // Config / Telemetry / Events
      setConfig: (partial: Partial<EyeConfig>) => this.setConfig(partial, true),
      getConfig: () => this.getConfig(),
      importConfig: (json: string) => this.importConfigJson(json),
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
      lashColors: Object.keys(LASH_COLORS) as LashColorId[],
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
    const onUnload = () => this.flushSave();
    window.addEventListener('message', onMessage);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('beforeunload', onUnload);
      this.flushSave();
      delete (window as unknown as Record<string, unknown>).__UNCANNY_EYE__;
    };
  }

  dispose() {
    this.flushSave();
    this.renderer.dispose();
    this.handle.dispose();
  }
}
