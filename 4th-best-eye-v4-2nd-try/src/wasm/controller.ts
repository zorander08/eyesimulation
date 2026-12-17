import { getWasmByteLength, type WasmEyeHandle } from './bridge';
import {
  ACTIVITY_LABELS,
  ANATOMIES,
  ANATOMY_INDEX,
  BACKDROP_INDEX,
  BACKDROP_LIST,
  BEHAVIOR_INDEX,
  BUILTIN_PRESETS,
  cloneAnatomyParams,
  COLOR_INDEX,
  COLOR_MODES,
  DEFAULT_ANATOMY_PARAMS,
  DEFAULT_CONFIG,
  DEFAULT_PUPIL_REACTIONS,
  DEFAULT_SKIN_ADJUST,
  EMOTION_INDEX,
  EMOTIONS,
  FILL_INDEX,
  IRIS_INDEX,
  IRIS_LIST,
  LASH_INDEX,
  ORGANISM_INDEX,
  PUPIL_INDEX,
  RENDER_INDEX,
  RENDER_MODES,
  SKIN_INDEX,
  SKIN_LIST,
} from './catalog';
import type {
  AnatomyId,
  AnatomyParams,
  BackdropId,
  BehaviorModeId,
  CellFillMode,
  ColorModeId,
  CustomSkinPreset,
  EmotionId,
  EyeConfig,
  EyeLogKind,
  EyePreset,
  EyeTelemetry,
  InspectorTab,
  IrisId,
  LashColorId,
  OrganismId,
  PixelSubMode,
  PupilReactionConfig,
  PupilShapeMode,
  RenderModeId,
  SkinAdjust,
  SkinId,
} from './types';

const STORAGE_CONFIG_KEY = 'uncanny-eye:config:v4';
const STORAGE_PRESETS_KEY = 'uncanny-eye:presets:v4';
const STORAGE_SKINS_KEY = 'uncanny-eye:skins:v4';

const clamp = (v: number, a: number, b: number) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : a);

export type EyeEvent =
  | { type: 'configChange'; config: EyeConfig }
  | { type: 'log'; kind: EyeLogKind; text: string }
  | { type: 'presetsChange'; presets: EyePreset[] }
  | { type: 'customSkinsChange'; skins: CustomSkinPreset[] };

export type EyeListener = (ev: EyeEvent) => void;

export interface CommandResult {
  ok: boolean;
  message: string;
  action?: 'api' | 'fullscreen' | 'snapshot' | 'ansi' | 'ansi256' | 'text' | 'copy' | 'tab' | 'clear';
  tab?: InspectorTab;
}

interface ProfileLook {
  iris: IrisId;
  organism: OrganismId;
  skin: SkinId;
  lashColor: LashColorId;
  showSpores: boolean;
}

export function sanitizeConfig(raw: Partial<EyeConfig> | null | undefined): EyeConfig {
  const c = raw ?? {};
  const params = cloneAnatomyParams();
  if (c.anatomyParams) {
    for (const id of ['entity', 'masculine', 'feminine'] as AnatomyId[]) {
      const src = c.anatomyParams[id];
      if (!src) continue;
      const d = DEFAULT_ANATOMY_PARAMS[id];
      params[id] = {
        eyeWidth: clamp(src.eyeWidth ?? d.eyeWidth, 0.78, 1.24),
        eyeHeight: clamp(src.eyeHeight ?? d.eyeHeight, 0.65, 1.35),
        canthalTilt: clamp(src.canthalTilt ?? d.canthalTilt, -0.18, 0.28),
        hoodDepth: clamp(src.hoodDepth ?? d.hoodDepth, 0, 1.45),
        creaseHeight: clamp(src.creaseHeight ?? d.creaseHeight, 0.4, 1.65),
        irisSize: clamp(src.irisSize ?? d.irisSize, 0.72, 1.28),
        irisOval: clamp(src.irisOval ?? d.irisOval, 0.9, 1.16),
        irisGlow: clamp(src.irisGlow ?? d.irisGlow, 0, 1.8),
        limbusStrength: clamp(src.limbusStrength ?? d.limbusStrength, 0.2, 1.6),
        lashLength: clamp(src.lashLength ?? d.lashLength, 0, 1.8),
        lashDensity: clamp(src.lashDensity ?? d.lashDensity, 0, 1.6),
        lashCurl: clamp(src.lashCurl ?? d.lashCurl, 0, 1.6),
        eyelinerWeight: clamp(src.eyelinerWeight ?? d.eyelinerWeight, 0.15, 1.6),
        browVisible: typeof src.browVisible === 'boolean' ? src.browVisible : d.browVisible,
        browStrength: clamp(src.browStrength ?? d.browStrength, 0, 1.4),
        browArch: clamp(src.browArch ?? d.browArch, -0.35, 0.45),
        browThickness: clamp(src.browThickness ?? d.browThickness, 0.35, 1.65),
        capillaries: clamp(src.capillaries ?? d.capillaries, 0, 1.6),
        pupilMode: src.pupilMode && src.pupilMode in PUPIL_INDEX ? src.pupilMode : d.pupilMode,
      };
    }
  }
  const sa = c.skinAdjust ?? DEFAULT_SKIN_ADJUST;
  const pr = c.pupilReactions ?? DEFAULT_PUPIL_REACTIONS;
  return {
    anatomy: c.anatomy && c.anatomy in ANATOMY_INDEX ? c.anatomy : DEFAULT_CONFIG.anatomy,
    anatomyParams: params,
    syncAnatomyLook: typeof c.syncAnatomyLook === 'boolean' ? c.syncAnatomyLook : true,
    emotion: c.emotion && c.emotion in EMOTION_INDEX ? c.emotion : DEFAULT_CONFIG.emotion,
    intensity: clamp(c.intensity ?? DEFAULT_CONFIG.intensity, 0, 1),
    autoReturn: Boolean(c.autoReturn),
    behavior: c.behavior && c.behavior in BEHAVIOR_INDEX ? c.behavior : DEFAULT_CONFIG.behavior,
    renderMode: c.renderMode && c.renderMode in RENDER_INDEX ? c.renderMode : DEFAULT_CONFIG.renderMode,
    customGlyphs: typeof c.customGlyphs === 'string' && c.customGlyphs.length > 0 ? c.customGlyphs.slice(0, 128) : DEFAULT_CONFIG.customGlyphs,
    customGlyphsAutoSort: typeof c.customGlyphsAutoSort === 'boolean' ? c.customGlyphsAutoSort : true,
    customGlyphsInvert: Boolean(c.customGlyphsInvert),
    customGlyphsContours: typeof c.customGlyphsContours === 'boolean' ? c.customGlyphsContours : true,
    pixelMode: c.pixelMode === 'hd' ? 'hd' : 'halfblock',
    pixelSmoothing: typeof c.pixelSmoothing === 'boolean' ? c.pixelSmoothing : true,
    pixelDither: Boolean(c.pixelDither),
    pixelGrid: Boolean(c.pixelGrid),
    colorMode: c.colorMode && c.colorMode in COLOR_INDEX ? c.colorMode : DEFAULT_CONFIG.colorMode,
    cellFill: c.cellFill && c.cellFill in FILL_INDEX ? c.cellFill : DEFAULT_CONFIG.cellFill,
    backdrop: c.backdrop && c.backdrop in BACKDROP_INDEX ? c.backdrop : DEFAULT_CONFIG.backdrop,
    iris: c.iris && c.iris in IRIS_INDEX ? c.iris : DEFAULT_CONFIG.iris,
    organism: c.organism && c.organism in ORGANISM_INDEX ? c.organism : DEFAULT_CONFIG.organism,
    skin: c.skin && c.skin in SKIN_INDEX ? c.skin : DEFAULT_CONFIG.skin,
    lashColor: c.lashColor && c.lashColor in LASH_INDEX ? c.lashColor : DEFAULT_CONFIG.lashColor,
    skinAdjust: {
      hue: clamp(sa.hue ?? 0, -60, 60),
      brightness: clamp(sa.brightness ?? 1, 0.25, 1.75),
      saturation: clamp(sa.saturation ?? 1, 0, 1.9),
      temperature: clamp(sa.temperature ?? 0, -1, 1),
    },
    pupilReactions: {
      rageSlitStrength: clamp(pr.rageSlitStrength ?? 1, 0, 1),
      loveDilationMax: clamp(pr.loveDilationMax ?? 0.88, 0.55, 0.95),
      loveDilationIntensity: clamp(pr.loveDilationIntensity ?? 1, 0, 1),
      heartEnabled: typeof pr.heartEnabled === 'boolean' ? pr.heartEnabled : true,
      heartSize: clamp(pr.heartSize ?? 0.5, 0.2, 0.82),
      heartColor: typeof pr.heartColor === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(pr.heartColor) ? pr.heartColor : '#ff4d91',
      heartIntensity: clamp(pr.heartIntensity ?? 1, 0.1, 1.5),
      heartGlow: clamp(pr.heartGlow ?? 0.95, 0, 1.8),
      heartPulseSpeed: clamp(pr.heartPulseSpeed ?? 1.45, 0, 5),
      heartPulseAmount: clamp(pr.heartPulseAmount ?? 0.14, 0, 0.45),
    },
    brightness: clamp(c.brightness ?? 1, 0.5, 1.6),
    contrast: clamp(c.contrast ?? 1, 0.6, 1.6),
    saturation: clamp(c.saturation ?? 1, 0, 1.8),
    reflections: clamp(c.reflections ?? 1.05, 0, 2),
    detail: clamp(c.detail ?? 1, 0.25, 1.8),
    light: clamp(c.light ?? 0.6, 0, 1),
    pupilScale: clamp(c.pupilScale ?? 1, 0.45, 1.8),
    speed: clamp(c.speed ?? 1, 0.15, 3),
    blinkRate: clamp(c.blinkRate ?? 1, 0, 2.8),
    organicity: clamp(c.organicity ?? 0.75, 0, 1.4),
    smoothness: clamp(c.smoothness ?? 1, 0.3, 2.2),
    showFilaments: typeof c.showFilaments === 'boolean' ? c.showFilaments : true,
    showSpores: Boolean(c.showSpores),
    zoom: clamp(c.zoom ?? 1, 0.55, 2.2),
    density: clamp(c.density ?? 1.12, 0.55, 1.65),
    seed: Number.isInteger(c.seed) ? (c.seed as number) >>> 0 : 1977,
  };
}

export function loadSavedConfig(): Partial<EyeConfig> | null {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    return raw ? (JSON.parse(raw) as Partial<EyeConfig>) : null;
  } catch {
    return null;
  }
}

export function saveConfig(cfg: EyeConfig) {
  try {
    localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore quota/private mode errors
  }
}

function loadUserPresets(): EyePreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_PRESETS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveUserPresets(list: EyePreset[]) {
  try {
    localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function loadCustomSkins(): CustomSkinPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_SKINS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCustomSkins(list: CustomSkinPreset[]) {
  try {
    localStorage.setItem(STORAGE_SKINS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function cloneConfig(cfg: EyeConfig): EyeConfig {
  return {
    ...cfg,
    anatomyParams: cloneAnatomyParams(cfg.anatomyParams),
    skinAdjust: { ...cfg.skinAdjust },
    pupilReactions: { ...cfg.pupilReactions },
  };
}

export class EyeController {
  private config: EyeConfig;
  private previewOverride: Partial<EyeConfig> | null = null;
  private previewEmotion: EmotionId | null = null;
  private listeners = new Set<EyeListener>();
  private handle: WasmEyeHandle | null = null;
  private configDirty = true;
  private paused = false;
  private lastAsciiMode: RenderModeId = 'ascii';
  private userPresets: EyePreset[] = [];
  private customSkins: CustomSkinPreset[] = [];
  private telemetry: EyeTelemetry;

  private lookMemory: Record<AnatomyId, ProfileLook> = {
    feminine: { iris: 'cerulean-aria', organism: 'opal', skin: 'ivory-rose', lashColor: 'obsidian', showSpores: false },
    masculine: { iris: 'steel', organism: 'abyssal', skin: 'porcelain', lashColor: 'obsidian', showSpores: false },
    entity: { iris: 'ochre', organism: 'abyssal', skin: 'porcelain', lashColor: 'obsidian', showSpores: true },
  };

  constructor(initial?: Partial<EyeConfig>) {
    this.config = sanitizeConfig(initial ?? DEFAULT_CONFIG);
    if (this.config.renderMode !== 'pixel') this.lastAsciiMode = this.config.renderMode;
    this.rememberLook(this.config);
    this.userPresets = loadUserPresets();
    this.customSkins = loadCustomSkins();
    this.telemetry = {
      anatomy: this.config.anatomy,
      emotion: this.config.emotion,
      intensity: this.config.intensity,
      renderMode: this.config.renderMode,
      behavior: this.config.behavior,
      activity: 'инициализация Rust/WASM…',
      yaw: 0,
      pitch: 0,
      pupilMm: 4.2,
      pupilShape: 'круглый',
      lid: 0,
      rageWeight: 0,
      loveWeight: 0,
      heartWeight: 0,
      tearPool: 0,
      blinkCount: 0,
      saccadeCount: 0,
      fps: 0,
      frameMs: 0,
      cols: 0,
      rows: 0,
      wasmBytes: getWasmByteLength(),
    };
  }

  attachWasm(handle: WasmEyeHandle | null) {
    this.handle = handle;
    if (handle) {
      handle.syncConfig(this.getEffectiveConfig(), 0);
      handle.setPaused(this.paused);
      handle.setPreviewEmotion(this.previewEmotion);
      this.configDirty = false;
      this.log(`Rust/WASM ядро запущено (${(getWasmByteLength() / 1024).toFixed(1)} KB, seed=${this.config.seed})`, 'info');
    }
  }

  getWasm(): WasmEyeHandle | null {
    return this.handle;
  }

  consumeDirty(): boolean {
    if (!this.configDirty) return false;
    this.configDirty = false;
    return true;
  }

  subscribe(fn: EyeListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(ev: EyeEvent) {
    for (const fn of this.listeners) fn(ev);
  }

  log(text: string, kind: EyeLogKind = 'info') {
    this.emit({ type: 'log', kind, text });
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

  getConfig(): EyeConfig {
    return cloneConfig(this.config);
  }

  getEffectiveConfig(): EyeConfig {
    if (!this.previewOverride) return this.config;
    return { ...this.config, ...this.previewOverride };
  }

  getTelemetry(): EyeTelemetry {
    return { ...this.telemetry };
  }

  getUserPresets(): EyePreset[] {
    return [...this.userPresets];
  }

  getCustomSkins(): CustomSkinPreset[] {
    return [...this.customSkins];
  }

  listPresets(): EyePreset[] {
    return [...BUILTIN_PRESETS, ...this.userPresets];
  }

  isPaused(): boolean {
    return this.paused;
  }

  setPaused(p: boolean) {
    this.paused = Boolean(p);
    this.handle?.setPaused(this.paused);
  }

  setPreview(override: Partial<EyeConfig> | null, emotion?: EmotionId | null) {
    this.previewOverride = override;
    this.previewEmotion = emotion ?? override?.emotion ?? null;
    this.handle?.setPreviewEmotion(this.previewEmotion);
    this.configDirty = true;
  }

  setConfig(partial: Partial<EyeConfig>, silent = false) {
    const next = sanitizeConfig({
      ...this.config,
      ...partial,
      anatomyParams: partial.anatomyParams ?? this.config.anatomyParams,
      skinAdjust: partial.skinAdjust ? { ...this.config.skinAdjust, ...partial.skinAdjust } : this.config.skinAdjust,
      pupilReactions: partial.pupilReactions ? { ...this.config.pupilReactions, ...partial.pupilReactions } : this.config.pupilReactions,
    });
    if (next.renderMode !== 'pixel') this.lastAsciiMode = next.renderMode;
    this.config = next;
    this.rememberLook(next);
    this.configDirty = true;
    this.emit({ type: 'configChange', config: this.getConfig() });
    if (!silent) {
      this.handle?.syncConfig(this.getEffectiveConfig(), 0);
      this.configDirty = false;
    }
  }

  setAnatomy(anatomy: AnatomyId, opts?: { applyLook?: boolean; silent?: boolean }) {
    if (!(anatomy in ANATOMY_INDEX)) throw new Error(`Invalid anatomy: ${String(anatomy)}`);
    this.rememberLook(this.config);
    const applyLook = opts?.applyLook ?? this.config.syncAnatomyLook;
    const look = this.lookMemory[anatomy];
    const meta = ANATOMIES[anatomy];
    this.setConfig(
      applyLook
        ? {
            anatomy,
            iris: look.iris ?? meta.defaultIris,
            organism: look.organism ?? meta.defaultOrganism,
            skin: look.skin ?? meta.defaultSkin,
            lashColor: look.lashColor,
            showSpores: look.showSpores,
          }
        : { anatomy },
      opts?.silent,
    );
    if (!opts?.silent) this.log(`профиль: ${meta.label} (${meta.source})`, 'eye');
  }

  setAnatomyParams(partial: Partial<AnatomyParams>, anatomy: AnatomyId = this.config.anatomy) {
    const params = cloneAnatomyParams(this.config.anatomyParams);
    params[anatomy] = { ...params[anatomy], ...partial };
    this.setConfig({ anatomyParams: params }, true);
  }

  resetAnatomy(anatomy: AnatomyId = this.config.anatomy) {
    const params = cloneAnatomyParams(this.config.anatomyParams);
    params[anatomy] = { ...DEFAULT_ANATOMY_PARAMS[anatomy] };
    this.setConfig({ anatomyParams: params }, false);
  }

  setEmotion(emotion: EmotionId, opts?: { intensity?: number; silent?: boolean }) {
    if (!(emotion in EMOTION_INDEX)) throw new Error(`Invalid emotion: ${String(emotion)}`);
    const intensity = opts?.intensity !== undefined ? clamp(opts.intensity, 0, 1) : this.config.intensity;
    this.setConfig({ emotion, intensity }, true);
    this.handle?.setEmotion(emotion, intensity);
    if (!opts?.silent) this.log(`эмоция: ${EMOTIONS[emotion].label} (${Math.round(intensity * 100)}%)`, 'eye');
  }

  setIntensity(intensity: number) {
    this.setConfig({ intensity: clamp(intensity, 0, 1) }, true);
  }

  pulseEmotion(emotion: EmotionId, strength = 0.85, decaySec = 0.9) {
    if (emotion in EMOTION_INDEX) {
      this.handle?.pulseEmotion(emotion, clamp(strength, 0, 1), clamp(decaySec, 0.15, 5));
    }
  }

  setBehavior(mode: BehaviorModeId) {
    if (!(mode in BEHAVIOR_INDEX)) throw new Error(`Invalid behavior: ${String(mode)}`);
    this.setConfig({ behavior: mode }, false);
  }

  setRenderMode(mode: RenderModeId) {
    if (!(mode in RENDER_INDEX)) throw new Error(`Invalid renderMode: ${String(mode)}`);
    this.setConfig({ renderMode: mode }, false);
  }

  togglePixelMode(force?: boolean) {
    const toPixel = force ?? this.config.renderMode !== 'pixel';
    this.setRenderMode(toPixel ? 'pixel' : this.lastAsciiMode);
  }

  setCustomGlyphs(glyphs: string, opts?: { autoSort?: boolean; invert?: boolean; contours?: boolean; activate?: boolean }) {
    this.setConfig(
      {
        customGlyphs: glyphs,
        customGlyphsAutoSort: opts?.autoSort ?? this.config.customGlyphsAutoSort,
        customGlyphsInvert: opts?.invert ?? this.config.customGlyphsInvert,
        customGlyphsContours: opts?.contours ?? this.config.customGlyphsContours,
        renderMode: opts?.activate ? 'custom' : this.config.renderMode,
      },
      true,
    );
  }

  setPixelOptions(opts: { mode?: PixelSubMode; smoothing?: boolean; dither?: boolean; grid?: boolean }) {
    this.setConfig(
      {
        pixelMode: opts.mode ?? this.config.pixelMode,
        pixelSmoothing: opts.smoothing ?? this.config.pixelSmoothing,
        pixelDither: opts.dither ?? this.config.pixelDither,
        pixelGrid: opts.grid ?? this.config.pixelGrid,
      },
      true,
    );
  }

  setCellFill(cellFill: CellFillMode) {
    if (cellFill in FILL_INDEX) this.setConfig({ cellFill }, true);
  }
  setColorMode(colorMode: ColorModeId) {
    if (colorMode in COLOR_INDEX) this.setConfig({ colorMode }, true);
  }
  setBackdrop(backdrop: BackdropId) {
    if (backdrop in BACKDROP_INDEX) this.setConfig({ backdrop }, true);
  }
  setIris(iris: IrisId) {
    if (iris in IRIS_INDEX) this.setConfig({ iris }, true);
  }
  setOrganism(organism: OrganismId) {
    if (organism in ORGANISM_INDEX) this.setConfig({ organism }, true);
  }
  setSkin(skin: SkinId) {
    if (skin in SKIN_INDEX) this.setConfig({ skin }, true);
  }
  setLashColor(lashColor: LashColorId) {
    if (lashColor in LASH_INDEX) this.setConfig({ lashColor }, true);
  }
  setSkinAdjust(partial: Partial<SkinAdjust>) {
    this.setConfig({ skinAdjust: { ...this.config.skinAdjust, ...partial } }, true);
  }
  resetSkinAdjust() {
    this.setConfig({ skinAdjust: { ...DEFAULT_SKIN_ADJUST } }, true);
  }
  setPupilReactions(partial: Partial<PupilReactionConfig>) {
    this.setConfig({ pupilReactions: { ...this.config.pupilReactions, ...partial } }, true);
  }
  setPupilMode(mode: PupilShapeMode) {
    if (mode in PUPIL_INDEX) this.setAnatomyParams({ pupilMode: mode });
  }
  setSeed(seed: number) {
    const s = Math.floor(Math.abs(seed)) >>> 0;
    this.setConfig({ seed: s }, true);
    this.handle?.reseed(s);
    this.log(`PRNG seed: ${s}`, 'info');
  }

  // Custom saved skin tones
  saveCustomSkin(name: string): CustomSkinPreset {
    const base = SKIN_LIST.find((s) => s.id === this.config.skin) ?? SKIN_LIST[2];
    const preset: CustomSkinPreset = {
      id: `skin-${Date.now().toString(36)}`,
      name: name.trim() || `${base.label} (свой)`,
      baseSkin: this.config.skin,
      adjust: { ...this.config.skinAdjust },
      swatch: base.swatch,
    };
    this.customSkins = [preset, ...this.customSkins].slice(0, 16);
    saveCustomSkins(this.customSkins);
    this.emit({ type: 'customSkinsChange', skins: this.getCustomSkins() });
    return preset;
  }

  applyCustomSkin(id: string): boolean {
    const hit = this.customSkins.find((s) => s.id === id);
    if (!hit) return false;
    this.setConfig({ skin: hit.baseSkin, skinAdjust: { ...hit.adjust } }, false);
    return true;
  }

  deleteCustomSkin(id: string): CustomSkinPreset[] {
    this.customSkins = this.customSkins.filter((s) => s.id !== id);
    saveCustomSkins(this.customSkins);
    this.emit({ type: 'customSkinsChange', skins: this.getCustomSkins() });
    return this.getCustomSkins();
  }

  // Full eye presets
  applyPreset(id: string): boolean {
    const preset = this.listPresets().find((p) => p.id === id);
    if (!preset) return false;
    const { params, ...rest } = preset.patch;
    const nextParams = cloneAnatomyParams(this.config.anatomyParams);
    if (params) {
      nextParams[preset.anatomy] = { ...nextParams[preset.anatomy], ...params };
    }
    this.setConfig({ ...rest, anatomy: preset.anatomy, anatomyParams: nextParams, skinAdjust: { ...DEFAULT_SKIN_ADJUST } }, false);
    if (rest.emotion) this.handle?.setEmotion(rest.emotion, rest.intensity ?? this.config.intensity);
    this.log(`пресет: ${preset.name}`, 'eye');
    return true;
  }

  savePreset(name: string): EyePreset {
    const cfg = this.config;
    const irisMeta = IRIS_LIST.find((i) => i.id === cfg.iris);
    const skinMeta = SKIN_LIST.find((s) => s.id === cfg.skin);
    const preset: EyePreset = {
      id: `user-${Date.now().toString(36)}`,
      name: name.trim() || `${ANATOMIES[cfg.anatomy].label} · ${irisMeta?.label ?? cfg.iris}`,
      subtitle: `${ANATOMIES[cfg.anatomy].label} · ${EMOTIONS[cfg.emotion].label}`,
      anatomy: cfg.anatomy,
      swatch: [irisMeta?.swatch ?? '#d8b87c', cfg.anatomy === 'entity' ? '#878b91' : skinMeta?.swatch ?? '#ecc8c0'],
      patch: {
        ...cloneConfig(cfg),
        params: { ...cfg.anatomyParams[cfg.anatomy] },
      },
    };
    this.userPresets = [preset, ...this.userPresets].slice(0, 24);
    saveUserPresets(this.userPresets);
    this.emit({ type: 'presetsChange', presets: this.getUserPresets() });
    return preset;
  }

  deletePreset(id: string): EyePreset[] {
    this.userPresets = this.userPresets.filter((p) => p.id !== id);
    saveUserPresets(this.userPresets);
    this.emit({ type: 'presetsChange', presets: this.getUserPresets() });
    return this.getUserPresets();
  }

  importPreset(json: string): EyePreset | null {
    try {
      const parsed = JSON.parse(json) as Partial<EyePreset & EyeConfig>;
      if (parsed.patch && parsed.anatomy && parsed.anatomy in ANATOMY_INDEX) {
        const created: EyePreset = {
          id: `user-${Date.now().toString(36)}`,
          name: String(parsed.name || 'Импорт').slice(0, 48),
          subtitle: String(parsed.subtitle || ANATOMIES[parsed.anatomy].label).slice(0, 48),
          anatomy: parsed.anatomy,
          swatch: Array.isArray(parsed.swatch) && parsed.swatch.length === 2 ? [String(parsed.swatch[0]), String(parsed.swatch[1])] : ['#d8b87c', '#4688e6'],
          patch: parsed.patch,
        };
        this.userPresets = [created, ...this.userPresets].slice(0, 24);
        saveUserPresets(this.userPresets);
        this.emit({ type: 'presetsChange', presets: this.getUserPresets() });
        return created;
      }
      // Also allow importing raw EyeConfig JSON directly
      if (parsed.anatomy && parsed.anatomy in ANATOMY_INDEX) {
        const clean = sanitizeConfig(parsed as Partial<EyeConfig>);
        this.setConfig(clean, false);
        return this.savePreset(`Импорт · ${ANATOMIES[clean.anatomy].label}`);
      }
      return null;
    } catch {
      return null;
    }
  }

  reset() {
    const fresh = sanitizeConfig(DEFAULT_CONFIG);
    this.config = fresh;
    this.previewOverride = null;
    this.previewEmotion = null;
    this.configDirty = true;
    this.handle?.syncConfig(fresh, 0);
    this.handle?.setPreviewEmotion(null);
    this.emit({ type: 'configChange', config: this.getConfig() });
    this.log('все настройки сброшены', 'info');
  }

  // Motor & reflex actions forwarded straight to Rust
  blink(opts?: number | { depth?: number; slow?: number; double?: boolean }) {
    if (typeof opts === 'number') {
      this.handle?.blink(1, clamp(opts, 0.2, 3));
    } else if (opts?.double) {
      this.handle?.doubleBlink();
    } else {
      this.handle?.blink(clamp(opts?.depth ?? 1, 0.25, 1), clamp(opts?.slow ?? 1, 0.2, 3));
    }
  }
  startle(intensity = 1) {
    this.handle?.startle(clamp(intensity, 0.1, 1));
  }
  poke() {
    this.handle?.poke();
  }
  dilate(amount = 0.22) {
    this.handle?.dilate(clamp(amount, 0, 1));
  }
  triggerTear() {
    this.handle?.triggerTear();
  }
  reboot() {
    this.handle?.reboot();
  }
  noticePointer(nx: number, ny: number) {
    this.handle?.noticePointer(nx, ny);
  }
  noticeTyping(len: number) {
    this.handle?.noticeTyping(len);
  }
  lookAt(yaw: number, pitch: number, opts?: { duration?: number; pin?: boolean }) {
    this.handle?.lookAt(clamp(yaw, -0.72, 0.72), clamp(pitch, -0.46, 0.46), opts?.duration ?? 2.4, Boolean(opts?.pin));
  }
  setTarget(nx: number, ny: number, opts?: { duration?: number; pin?: boolean }) {
    this.lookAt(clamp(nx, -1, 1) * 0.68, clamp(ny, -1, 1) * 0.44, opts);
  }
  clearGaze() {
    this.handle?.clearGaze();
  }

  onAutoReturn() {
    this.config.emotion = 'neutral';
    this.config.intensity = 0.92;
    this.emit({ type: 'configChange', config: this.getConfig() });
  }

  updateTelemetry(fps: number, frameMs: number): EyeTelemetry {
    const h = this.handle;
    if (h) {
      const r = h.readTelemetry();
      this.telemetry = {
        anatomy: this.config.anatomy,
        emotion: this.config.emotion,
        intensity: this.config.intensity,
        renderMode: this.config.renderMode,
        behavior: this.config.behavior,
        activity: this.paused ? 'на паузе' : (ACTIVITY_LABELS[r.activityCode] ?? 'наблюдает'),
        yaw: r.yaw,
        pitch: r.pitch,
        pupilMm: r.pupilMm,
        pupilShape: r.pupilShape || 'круглый',
        lid: r.lid,
        rageWeight: r.rageWeight,
        loveWeight: r.loveWeight,
        heartWeight: r.heartWeight,
        tearPool: r.tearPool,
        blinkCount: r.blinkCount,
        saccadeCount: r.saccadeCount,
        fps,
        frameMs,
        cols: r.outCols,
        rows: r.outRows,
        wasmBytes: getWasmByteLength(),
      };
    }
    return this.getTelemetry();
  }

  exportANSI(mode?: ColorModeId): string {
    return this.handle?.exportANSI(mode ?? this.config.colorMode) ?? '';
  }
  exportDiffANSI(mode?: ColorModeId): string {
    return this.handle?.exportDiffANSI(mode ?? this.config.colorMode) ?? '';
  }
  exportText(): string {
    return this.handle?.exportText() ?? '';
  }

  executeCommand(raw: string): CommandResult {
    const trimmed = raw.trim();
    if (!trimmed) return { ok: true, message: '' };
    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = (parts[1] ?? '').toLowerCase();
    const arg2 = parts[2] ?? '';

    const ok = (message: string, extra?: Partial<CommandResult>): CommandResult => ({ ok: true, message, ...extra });
    const err = (message: string): CommandResult => ({ ok: false, message });

    if (cmd === 'help' || cmd === '?') {
      return ok(
        'Команды: anatomy <feminine|masculine|entity>, emotion <id> [0..1], intensity <0..1>, render <mode>, color <mode>, skin <id>, iris <id>, pupil <mode>, heart <on|off|color|size|glow>, look <x> <y>, blink, tear, startle, pause, resume, seed <n>, status, snapshot, ansi, text, copy, api, reset, clear',
      );
    }
    if (cmd === 'clear') return ok('', { action: 'clear' });
    if (cmd === 'status') {
      const t = this.telemetry;
      return ok(
        `${this.config.anatomy} · ${this.config.emotion} (${Math.round(this.config.intensity * 100)}%) · ${this.config.renderMode} · зрачок ${t.pupilMm.toFixed(1)}mm (${t.pupilShape}) · ${t.fps} FPS (${t.frameMs.toFixed(1)}ms) · ${t.cols}×${t.rows}`,
      );
    }
    if (cmd === 'anatomy' || cmd === 'profile' || cmd === 'model') {
      const map: Record<string, AnatomyId> = { f: 'feminine', fem: 'feminine', feminine: 'feminine', m: 'masculine', masc: 'masculine', masculine: 'masculine', e: 'entity', ent: 'entity', entity: 'entity' };
      const target = map[arg];
      if (!target) return err(`Неизвестный профиль: ${arg}`);
      this.setAnatomy(target, { silent: true });
      return ok(`Профиль: ${ANATOMIES[target].label} (${ANATOMIES[target].source})`);
    }
    if (cmd === 'emotion' || cmd === 'em' || cmd === 'mood') {
      const alias: Record<string, EmotionId> = { heart: 'strongly-in-love', adore: 'strongly-in-love', 'in-love': 'strongly-in-love', 'strong-love': 'strongly-in-love', sad: 'sadness', angry: 'rage' };
      const em = (alias[arg] ?? arg) as EmotionId;
      if (!(em in EMOTION_INDEX)) return err(`Неизвестная эмоция: ${arg}`);
      const inten = arg2 ? Number.parseFloat(arg2) : undefined;
      this.setEmotion(em, { intensity: Number.isFinite(inten) ? inten : undefined, silent: true });
      return ok(`Эмоция: ${EMOTIONS[em].label}`);
    }
    if (cmd === 'intensity') {
      const v = Number.parseFloat(arg);
      if (!Number.isFinite(v)) return err('Укажите число 0..1');
      this.setIntensity(v > 1 ? v / 100 : v);
      return ok(`Интенсивность: ${Math.round(this.config.intensity * 100)}%`);
    }
    if (cmd === 'render' || cmd === 'style') {
      if (!(arg in RENDER_INDEX)) return err(`Неизвестный режим: ${arg}`);
      this.setRenderMode(arg as RenderModeId);
      return ok(`Рендер: ${RENDER_MODES[arg as RenderModeId].label}`);
    }
    if (cmd === 'color' || cmd === 'palette') {
      if (!(arg in COLOR_INDEX)) return err(`Неизвестная палитра: ${arg}`);
      this.setColorMode(arg as ColorModeId);
      return ok(`Цвет: ${COLOR_MODES[arg as ColorModeId].label}`);
    }
    if (cmd === 'skin') {
      if (!(arg in SKIN_INDEX)) return err(`Неизвестный оттенок кожи: ${arg}`);
      this.setSkin(arg as SkinId);
      return ok(`Кожа: ${SKIN_LIST[SKIN_INDEX[arg as SkinId]].label}`);
    }
    if (cmd === 'iris') {
      if (!(arg in IRIS_INDEX)) return err(`Неизвестная радужка: ${arg}`);
      this.setIris(arg as IrisId);
      return ok(`Радужка: ${IRIS_LIST[IRIS_INDEX[arg as IrisId]].label}`);
    }
    if (cmd === 'pupil') {
      if (!(arg in PUPIL_INDEX)) return err('Доступно: auto, round, slit, w-bar, diamond, heart');
      this.setPupilMode(arg as PupilShapeMode);
      return ok(`Форма зрачка: ${arg}`);
    }
    if (cmd === 'heart') {
      if (arg === 'on') { this.setPupilReactions({ heartEnabled: true }); return ok('Сердцевидный зрачок включён'); }
      if (arg === 'off') { this.setPupilReactions({ heartEnabled: false }); return ok('Сердцевидный зрачок выключен'); }
      if (arg === 'color' && /^#[0-9a-fA-F]{3,6}$/.test(arg2)) { this.setPupilReactions({ heartColor: arg2 }); return ok(`Цвет сердца: ${arg2}`); }
      if (arg === 'size') { const v = Number.parseFloat(arg2); if (Number.isFinite(v)) { this.setPupilReactions({ heartSize: v }); return ok(`Размер сердца: ${v}`); } }
      if (arg === 'glow') { const v = Number.parseFloat(arg2); if (Number.isFinite(v)) { this.setPupilReactions({ heartGlow: v }); return ok(`Свечение сердца: ${v}`); } }
      return err('Использование: heart <on|off|color #hex|size n|glow n>');
    }
    if (cmd === 'look') {
      const x = Number.parseFloat(arg);
      const y = Number.parseFloat(arg2);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return err('Использование: look <x -1..1> <y -1..1>');
      this.setTarget(x, y, { duration: 3 });
      return ok(`Взгляд: (${x.toFixed(2)}, ${y.toFixed(2)})`);
    }
    if (cmd === 'center') { this.setTarget(0, 0, { duration: 2 }); return ok('Взгляд по центру'); }
    if (cmd === 'blink') { this.blink(); return ok('Моргнул'); }
    if (cmd === 'double-blink') { this.blink({ double: true }); return ok('Двойное моргание'); }
    if (cmd === 'startle') { this.startle(1); return ok('Вздрогнул'); }
    if (cmd === 'poke') { this.poke(); return ok('Рефлекс закрытия'); }
    if (cmd === 'tear') { this.triggerTear(); return ok('Слеза выпущена'); }
    if (cmd === 'pause') { this.setPaused(true); return ok('Пауза'); }
    if (cmd === 'resume') { this.setPaused(false); return ok('Возобновлено'); }
    if (cmd === 'reboot') { this.reboot(); return ok('Перезапуск пробуждения'); }
    if (cmd === 'reset') { this.reset(); return ok('Настройки сброшены'); }
    if (cmd === 'seed') { const s = Number.parseInt(arg, 10); if (Number.isFinite(s)) { this.setSeed(s); return ok(`Seed = ${s}`); } return err('Укажите целое число'); }
    if (cmd === 'snapshot' || cmd === 'png') return ok('Сохранение PNG…', { action: 'snapshot' });
    if (cmd === 'ansi') return ok('Экспорт ANSI 24-bit…', { action: 'ansi' });
    if (cmd === 'ansi256') return ok('Экспорт ANSI-256…', { action: 'ansi256' });
    if (cmd === 'text' || cmd === 'txt') return ok('Экспорт текста…', { action: 'text' });
    if (cmd === 'copy') return ok('Копирование ANSI…', { action: 'copy' });
    if (cmd === 'api') return ok('Открыто окно API', { action: 'api' });
    if (cmd === 'fullscreen') return ok('Полноэкранный режим', { action: 'fullscreen' });
    return err(`Неизвестная команда: ${cmd} (введите help)`);
  }

  /** Attaches `window.__UNCANNY_EYE__` v4.0 (backwards-compatible with v3.0) + `postMessage` bridge. */
  attachAgentBridge(): () => void {
    const api = {
      version: '4.0',
      engine: 'rust-wasm',
      wasmBytes: getWasmByteLength(),
      // Anatomy & presets
      setAnatomy: (anatomy: AnatomyId, opts?: { applyLook?: boolean }) => this.setAnatomy(anatomy, { ...opts, silent: true }),
      setAnatomyParams: (partial: Partial<AnatomyParams>, anatomy?: AnatomyId) => this.setAnatomyParams(partial, anatomy),
      resetAnatomy: (anatomy?: AnatomyId) => this.resetAnatomy(anatomy),
      applyPreset: (id: string) => this.applyPreset(id),
      savePreset: (name: string) => this.savePreset(name),
      deletePreset: (id: string) => this.deletePreset(id),
      listPresets: () => this.listPresets(),
      // Emotions & pupil reactions
      setEmotion: (emotion: EmotionId, intensity?: number) => this.setEmotion(emotion, { intensity, silent: true }),
      setIntensity: (intensity: number) => this.setIntensity(intensity),
      pulseEmotion: (emotion: EmotionId, strength?: number, decaySec?: number) => this.pulseEmotion(emotion, strength, decaySec),
      setPupilReactions: (partial: Partial<PupilReactionConfig>) => this.setPupilReactions(partial),
      setHeartConfig: (partial: Partial<PupilReactionConfig>) => this.setPupilReactions(partial),
      setPupilMode: (mode: PupilShapeMode) => this.setPupilMode(mode),
      triggerTear: () => this.triggerTear(),
      // Gaze & behavior
      setBehavior: (mode: BehaviorModeId) => this.setBehavior(mode),
      lookAt: (yaw: number, pitch: number, duration?: number, pin?: boolean) => this.lookAt(yaw, pitch, { duration, pin }),
      setTarget: (nx: number, ny: number, pin?: boolean) => this.setTarget(nx, ny, { pin }),
      clearGaze: () => this.clearGaze(),
      // Rendering
      setRenderMode: (mode: RenderModeId) => this.setRenderMode(mode),
      setStyle: (mode: RenderModeId) => this.setRenderMode(mode),
      togglePixelMode: (force?: boolean) => this.togglePixelMode(force),
      setCustomGlyphs: (glyphs: string, opts?: { autoSort?: boolean; invert?: boolean; contours?: boolean; activate?: boolean }) =>
        this.setCustomGlyphs(glyphs, opts),
      setPixelOptions: (opts: { mode?: PixelSubMode; smoothing?: boolean; dither?: boolean; grid?: boolean }) =>
        this.setPixelOptions(opts),
      setCellFill: (fill: CellFillMode) => this.setCellFill(fill),
      // Palette & skin
      setColorMode: (mode: ColorModeId) => this.setColorMode(mode),
      setBackdrop: (backdrop: BackdropId) => this.setBackdrop(backdrop),
      setIris: (iris: IrisId) => this.setIris(iris),
      setOrganism: (organism: OrganismId) => this.setOrganism(organism),
      setSkin: (skin: SkinId) => this.setSkin(skin),
      setSkinAdjust: (partial: Partial<SkinAdjust>) => this.setSkinAdjust(partial),
      saveCustomSkin: (name: string) => this.saveCustomSkin(name),
      applyCustomSkin: (id: string) => this.applyCustomSkin(id),
      deleteCustomSkin: (id: string) => this.deleteCustomSkin(id),
      setLashColor: (color: LashColorId) => this.setLashColor(color),
      // Animation
      setPaused: (paused: boolean) => this.setPaused(paused),
      setSeed: (seed: number) => this.setSeed(seed),
      blink: (opts?: number | { depth?: number; slow?: number; double?: boolean }) => this.blink(opts),
      startle: (intensity?: number) => this.startle(intensity),
      poke: () => this.poke(),
      reboot: () => this.reboot(),
      // State & export
      setConfig: (partial: Partial<EyeConfig>) => this.setConfig(partial, false),
      getConfig: () => this.getConfig(),
      getTelemetry: () => this.getTelemetry(),
      getState: () => ({ config: this.getConfig(), telemetry: this.getTelemetry() }),
      exportANSI: (mode?: ColorModeId) => this.exportANSI(mode),
      exportDiffANSI: (mode?: ColorModeId) => this.exportDiffANSI(mode),
      exportText: () => this.exportText(),
      command: (text: string) => this.executeCommand(text),
      subscribe: (fn: EyeListener) => this.subscribe(fn),
      reset: () => this.reset(),
      // Catalogs
      anatomies: Object.keys(ANATOMY_INDEX) as AnatomyId[],
      emotions: Object.keys(EMOTION_INDEX) as EmotionId[],
      renderModes: Object.keys(RENDER_INDEX) as RenderModeId[],
      colorModes: Object.keys(COLOR_INDEX) as ColorModeId[],
      backdrops: BACKDROP_LIST.map((b) => b.id),
      irises: IRIS_LIST.map((i) => i.id),
      organisms: Object.keys(ORGANISM_INDEX) as OrganismId[],
      skins: SKIN_LIST.map((s) => s.id),
    };

    (window as unknown as Record<string, unknown>).__UNCANNY_EYE__ = api;

    const onMessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || typeof data !== 'object' || data.source !== 'uncanny-eye-agent') return;
      const method = data.method as keyof typeof api;
      const args = Array.isArray(data.args) ? data.args : [];
      const fn = api[method];
      if (typeof fn === 'function') {
        try {
          const result = (fn as (...a: unknown[]) => unknown)(...args);
          if (data.id && ev.source && 'postMessage' in ev.source) {
            (ev.source as Window).postMessage({ source: 'uncanny-eye', id: data.id, ok: true, result }, '*');
          }
          this.log(`[api] ${String(method)}(${args.map((a: unknown) => JSON.stringify(a)).join(', ')})`, 'api');
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          if (data.id && ev.source && 'postMessage' in ev.source) {
            (ev.source as Window).postMessage({ source: 'uncanny-eye', id: data.id, ok: false, error: message }, '*');
          }
          this.log(`[api error] ${String(method)}: ${message}`, 'error');
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      delete (window as unknown as Record<string, unknown>).__UNCANNY_EYE__;
    };
  }
}
