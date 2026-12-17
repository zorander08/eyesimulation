import initWasm, { WasmEyeEngine, type InitOutput } from './pkg/uncanny_wasm';
import { WASM_BASE64 } from './wasmBytes';
import {
  ANATOMY_LIST,
  BACKDROP_LIST,
  COLOR_MODE_LIST,
  EMOTION_LIST,
  IRIS_LIST,
  IRISES,
  ORGANISM_LIST,
  ORGANISMS,
  RENDER_MODE_LIST,
  RENDER_MODES,
  SKIN_LIST,
  SKINS,
  ANATOMIES,
} from '../eye/catalog';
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
  EyeTelemetry,
  IrisId,
  LashColorId,
  LogKind,
  OrganismId,
  PixelSubMode,
  PreviewPatch,
  PupilShapeMode,
  RenderModeId,
  SkinId,
  UserPreset,
} from '../eye/types';

const CONFIG_KEY = 'uncanny-eye:config:v4';
const PRESETS_KEY = 'uncanny-eye:presets:v4';
const SKINS_KEY = 'uncanny-eye:skins:v4';

let initPromise: Promise<InitOutput> | null = null;
let wasmExports: InitOutput | null = null;
let thumbEngine: WasmEyeEngine | null = null;

function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export async function ensureWasmReady(): Promise<InitOutput> {
  if (wasmExports) return wasmExports;
  if (!initPromise) {
    initPromise = (async () => {
      const bytes = decodeBase64(WASM_BASE64);
      const out = await initWasm({ module_or_path: bytes });
      wasmExports = out;
      return out;
    })();
  }
  return initPromise;
}

export function getWasmMemory(): WebAssembly.Memory {
  if (!wasmExports) throw new Error('WASM not initialized');
  return wasmExports.memory;
}

export function renderThumbnailRGBA(config: EyeConfig, w: number, h: number): { rgba: Uint8ClampedArray; w: number; h: number } | null {
  if (!wasmExports) return null;
  if (!thumbEngine) {
    thumbEngine = new WasmEyeEngine(undefined, 1977);
  }
  const ok = thumbEngine.render_thumbnail(JSON.stringify(config), w, h, true);
  if (!ok) return null;
  const pw = thumbEngine.pix_w();
  const ph = thumbEngine.pix_h();
  const ptr = thumbEngine.pixel_rgba_ptr();
  const len = thumbEngine.pixel_rgba_len();
  // Copy slice because `thumbEngine` is reused across thumbnails
  const view = new Uint8ClampedArray(wasmExports.memory.buffer, ptr, len);
  const copy = new Uint8ClampedArray(len);
  copy.set(view);
  return { rgba: copy, w: pw, h: ph };
}

export type BridgeListener = (ev: { type: 'config'; config: EyeConfig } | { type: 'log'; kind: LogKind; text: string }) => void;

export class EyeBridge {
  readonly engine: WasmEyeEngine;
  readonly defaults: EyeConfig;
  private config: EyeConfig;
  private preview: PreviewPatch = {};
  private listeners = new Set<BridgeListener>();
  private userPresets: UserPreset[] = [];
  private customSkins: CustomSkinPreset[] = [];

  constructor() {
    this.defaults = JSON.parse(WasmEyeEngine.get_default_config_json()) as EyeConfig;
    let savedJson: string | undefined;
    try {
      savedJson = localStorage.getItem(CONFIG_KEY) ?? undefined;
    } catch {
      savedJson = undefined;
    }
    this.engine = new WasmEyeEngine(savedJson, 1977);
    this.config = JSON.parse(this.engine.get_config_json()) as EyeConfig;
    this.userPresets = this.loadUserPresets();
    this.customSkins = this.loadCustomSkins();
  }

  private emitConfig() {
    this.config = JSON.parse(this.engine.get_config_json()) as EyeConfig;
    for (const fn of this.listeners) fn({ type: 'config', config: this.config });
  }

  private emitLog(kind: LogKind, text: string) {
    if (!text) return;
    for (const fn of this.listeners) fn({ type: 'log', kind, text });
  }

  subscribe(fn: BridgeListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getConfig(): EyeConfig {
    return this.config;
  }

  getEffectiveConfig(): EyeConfig {
    return {
      ...this.config,
      emotion: this.preview.emotion ?? this.config.emotion,
      iris: this.preview.iris ?? this.config.iris,
      skin: this.preview.skin ?? this.config.skin,
      colorMode: this.preview.colorMode ?? this.config.colorMode,
      renderMode: this.preview.renderMode ?? this.config.renderMode,
    };
  }

  getTelemetry(): EyeTelemetry {
    return JSON.parse(this.engine.get_telemetry_json()) as EyeTelemetry;
  }

  saveToStorage() {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(this.config));
    } catch {
      // ignore storage quota errors
    }
  }

  setConfig(patch: Partial<EyeConfig>) {
    const merged: EyeConfig = {
      ...this.config,
      ...patch,
      anatomyParams: patch.anatomyParams ?? this.config.anatomyParams,
    };
    this.engine.set_config_json(JSON.stringify(merged));
    this.emitConfig();
  }

  setAnatomyParams(partial: Partial<AnatomyParams>, anatomy?: AnatomyId) {
    const target = anatomy ?? this.config.anatomy;
    const next: EyeConfig = {
      ...this.config,
      anatomyParams: {
        ...this.config.anatomyParams,
        [target]: { ...this.config.anatomyParams[target], ...partial },
      },
    };
    this.engine.set_config_json(JSON.stringify(next));
    this.emitConfig();
  }

  setAnatomy(anatomy: AnatomyId, syncLook?: boolean) {
    this.engine.set_anatomy(anatomy, syncLook);
    this.emitConfig();
  }

  resetAnatomy(anatomy?: AnatomyId) {
    this.engine.reset_anatomy(anatomy ?? this.config.anatomy);
    this.emitConfig();
  }

  setEmotion(emotion: EmotionId, intensity?: number) {
    this.engine.set_emotion(emotion, intensity);
    this.emitConfig();
  }

  pulseEmotion(emotion: EmotionId, strength = 0.85, decaySec = 0.9) {
    this.engine.pulse_emotion(emotion, strength, decaySec);
  }

  setPreview(patch: PreviewPatch | null) {
    if (!patch) {
      this.preview = {};
      this.engine.clear_preview();
      return;
    }
    this.preview = patch;
    this.engine.set_preview_json(
      patch.emotion ?? undefined,
      patch.iris ?? undefined,
      patch.skin ?? undefined,
      patch.colorMode ?? undefined,
      patch.renderMode ?? undefined,
    );
  }

  setRenderMode(mode: RenderModeId) {
    this.engine.set_render_mode(mode);
    this.emitConfig();
  }

  togglePixelMode(force?: boolean) {
    this.engine.toggle_pixel_mode(force);
    this.emitConfig();
  }

  setBehavior(mode: BehaviorModeId) {
    this.engine.set_behavior(mode);
    this.emitConfig();
  }

  applyBuiltinPreset(id: string): boolean {
    const ok = this.engine.apply_preset(id);
    if (ok) this.emitConfig();
    return ok;
  }

  reset() {
    this.engine.reset();
    this.emitConfig();
    try {
      localStorage.removeItem(CONFIG_KEY);
    } catch {
      // ignore
    }
  }

  executeCommand(raw: string): { ok: boolean; message: string; action?: string } {
    this.emitLog('input', raw.trim());
    const res = JSON.parse(this.engine.execute_command_json(raw)) as {
      ok: boolean;
      message: string;
      action?: string | null;
    };
    this.emitConfig();
    this.emitLog(res.ok ? 'eye' : 'error', res.message);
    return { ok: res.ok, message: res.message, action: res.action ?? undefined };
  }

  // ---- User Presets ----
  private loadUserPresets(): UserPreset[] {
    try {
      const raw = localStorage.getItem(PRESETS_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter((p) => p && typeof p.id === 'string' && p.config) : [];
    } catch {
      return [];
    }
  }

  private persistUserPresets() {
    try {
      localStorage.setItem(PRESETS_KEY, JSON.stringify(this.userPresets.slice(0, 40)));
    } catch {
      // ignore
    }
  }

  getUserPresets(): UserPreset[] {
    return this.userPresets;
  }

  saveUserPreset(name: string): UserPreset {
    const c = this.config;
    const bodySwatch = c.anatomy === 'entity' ? ORGANISMS[c.organism].swatch : SKINS[c.skin].swatch;
    const irisSwatch = IRISES[c.iris]?.swatch ?? '#6ca6d4';
    const preset: UserPreset = {
      id: `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim().slice(0, 40) || 'Мой пресет',
      subtitle: `${ANATOMIES[c.anatomy].label} · ${RENDER_MODES[c.renderMode].label}`,
      anatomy: c.anatomy,
      swatch: [bodySwatch, irisSwatch],
      config: JSON.parse(JSON.stringify(c)) as EyeConfig,
      createdAt: Date.now(),
    };
    this.userPresets = [preset, ...this.userPresets];
    this.persistUserPresets();
    return preset;
  }

  applyUserPreset(id: string): boolean {
    const found = this.userPresets.find((p) => p.id === id);
    if (!found) return false;
    this.engine.set_config_json(JSON.stringify(found.config));
    this.emitConfig();
    return true;
  }

  deleteUserPreset(id: string): boolean {
    const before = this.userPresets.length;
    this.userPresets = this.userPresets.filter((p) => p.id !== id);
    this.persistUserPresets();
    return this.userPresets.length < before;
  }

  importUserPreset(jsonText: string): UserPreset | null {
    try {
      const parsed = JSON.parse(jsonText);
      const rawCfg = parsed?.config ?? parsed;
      if (!rawCfg || typeof rawCfg !== 'object') return null;
      const merged = { ...this.defaults, ...rawCfg };
      this.engine.set_config_json(JSON.stringify(merged));
      this.emitConfig();
      return this.saveUserPreset(typeof parsed?.name === 'string' ? parsed.name : 'Импортированный');
    } catch {
      return null;
    }
  }

  // ---- Custom Skin Presets ----
  private loadCustomSkins(): CustomSkinPreset[] {
    try {
      const raw = localStorage.getItem(SKINS_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter((s) => s && typeof s.id === 'string' && s.skin) : [];
    } catch {
      return [];
    }
  }

  private persistCustomSkins() {
    try {
      localStorage.setItem(SKINS_KEY, JSON.stringify(this.customSkins.slice(0, 24)));
    } catch {
      // ignore
    }
  }

  getCustomSkins(): CustomSkinPreset[] {
    return this.customSkins;
  }

  saveCustomSkin(name: string): CustomSkinPreset {
    const c = this.config;
    const item: CustomSkinPreset = {
      id: `skin-${Date.now().toString(36)}`,
      name: name.trim().slice(0, 28) || 'Свой тон',
      skin: c.skin,
      skinHue: c.skinHue,
      skinBrightness: c.skinBrightness,
      skinSaturation: c.skinSaturation,
      skinTemperature: c.skinTemperature,
      swatch: SKINS[c.skin].swatch,
    };
    this.customSkins = [item, ...this.customSkins];
    this.persistCustomSkins();
    return item;
  }

  applyCustomSkin(id: string) {
    const found = this.customSkins.find((s) => s.id === id);
    if (!found) return;
    this.setConfig({
      skin: found.skin,
      skinHue: found.skinHue,
      skinBrightness: found.skinBrightness,
      skinSaturation: found.skinSaturation,
      skinTemperature: found.skinTemperature,
    });
  }

  deleteCustomSkin(id: string) {
    this.customSkins = this.customSkins.filter((s) => s.id !== id);
    this.persistCustomSkins();
  }

  // ---- External AI-Agent API (`window.__UNCANNY_EYE__` v4.0) ----
  attachAgentBridge(onPresetsChanged?: () => void): () => void {
    const api = {
      version: '4.0',
      runtime: 'rust-wasm',
      // Anatomy & presets
      setAnatomy: (anatomy: AnatomyId, opts?: { applyLook?: boolean }) => {
        if (!ANATOMY_LIST.some((a) => a.id === anatomy)) throw new RangeError(`Unknown anatomy: ${anatomy}`);
        this.setAnatomy(anatomy, opts?.applyLook);
      },
      setAnatomyParams: (partial: Partial<AnatomyParams>, anatomy?: AnatomyId) =>
        this.setAnatomyParams(partial, anatomy),
      resetAnatomy: (anatomy?: AnatomyId) => this.resetAnatomy(anatomy),
      applyPreset: (id: string) => this.applyBuiltinPreset(id) || this.applyUserPreset(id),
      savePreset: (name: string) => {
        const p = this.saveUserPreset(name);
        onPresetsChanged?.();
        return p;
      },
      deletePreset: (id: string) => {
        const ok = this.deleteUserPreset(id);
        onPresetsChanged?.();
        return ok;
      },
      listPresets: () => this.userPresets,

      // Emotions & pupil controls
      setEmotion: (emotion: EmotionId, intensity?: number) => {
        if (!EMOTION_LIST.some((e) => e.id === emotion)) throw new RangeError(`Unknown emotion: ${emotion}`);
        this.setEmotion(emotion, intensity);
      },
      setIntensity: (intensity: number) => this.setConfig({ intensity }),
      pulseEmotion: (emotion: EmotionId, strength?: number, decaySec?: number) =>
        this.pulseEmotion(emotion, strength, decaySec),
      setPupilOptions: (opts: {
        shape?: PupilShapeMode;
        scale?: number;
        rageSlitEnabled?: boolean;
        rageSlitStrength?: number;
        lovePupilMax?: number;
        lovePupilIntensity?: number;
      }) => {
        if (opts.shape) this.setAnatomyParams({ pupilShape: opts.shape });
        this.setConfig({
          ...(opts.scale !== undefined ? { pupilScale: opts.scale } : {}),
          ...(opts.rageSlitEnabled !== undefined ? { rageSlitEnabled: opts.rageSlitEnabled } : {}),
          ...(opts.rageSlitStrength !== undefined ? { rageSlitStrength: opts.rageSlitStrength } : {}),
          ...(opts.lovePupilMax !== undefined ? { lovePupilMax: opts.lovePupilMax } : {}),
          ...(opts.lovePupilIntensity !== undefined ? { lovePupilIntensity: opts.lovePupilIntensity } : {}),
        });
      },
      setHeartOptions: (opts: {
        enabled?: boolean;
        size?: number;
        color?: string;
        intensity?: number;
        glow?: number;
        pulseSpeed?: number;
        pulseAmp?: number;
      }) =>
        this.setConfig({
          ...(opts.enabled !== undefined ? { heartEnabled: opts.enabled } : {}),
          ...(opts.size !== undefined ? { heartSize: opts.size } : {}),
          ...(opts.color !== undefined ? { heartColor: opts.color } : {}),
          ...(opts.intensity !== undefined ? { heartIntensity: opts.intensity } : {}),
          ...(opts.glow !== undefined ? { heartGlow: opts.glow } : {}),
          ...(opts.pulseSpeed !== undefined ? { heartPulseSpeed: opts.pulseSpeed } : {}),
          ...(opts.pulseAmp !== undefined ? { heartPulseAmp: opts.pulseAmp } : {}),
        }),
      triggerTear: () => this.engine.trigger_tear(),

      // Gaze & behavior
      setBehavior: (mode: BehaviorModeId) => this.setBehavior(mode),
      lookAt: (yaw: number, pitch: number, duration = 2.4, pin = false) =>
        this.engine.look_at(yaw, pitch, duration, pin),
      setTarget: (nx: number, ny: number, pin = false) =>
        this.engine.set_target(nx, ny, 2.4, pin),
      clearGaze: () => this.engine.clear_gaze(),

      // Rendering
      setRenderMode: (mode: RenderModeId) => this.setRenderMode(mode),
      setStyle: (mode: RenderModeId) => this.setRenderMode(mode),
      togglePixelMode: (force?: boolean) => this.togglePixelMode(force),
      setCustomGlyphs: (
        glyphs: string,
        opts?: { autoSort?: boolean; invert?: boolean; contours?: boolean; activate?: boolean },
      ) =>
        this.setConfig({
          customGlyphs: glyphs,
          ...(opts?.autoSort !== undefined ? { customGlyphsAutoSort: opts.autoSort } : {}),
          ...(opts?.invert !== undefined ? { customGlyphsInvert: opts.invert } : {}),
          ...(opts?.contours !== undefined ? { customGlyphsContours: opts.contours } : {}),
          ...(opts?.activate ? { renderMode: 'custom' } : {}),
        }),
      setPixelOptions: (opts: { mode?: PixelSubMode; smoothing?: boolean; dither?: boolean; grid?: boolean }) =>
        this.setConfig({
          ...(opts.mode !== undefined ? { pixelMode: opts.mode } : {}),
          ...(opts.smoothing !== undefined ? { pixelSmoothing: opts.smoothing } : {}),
          ...(opts.dither !== undefined ? { pixelDither: opts.dither } : {}),
          ...(opts.grid !== undefined ? { pixelGrid: opts.grid } : {}),
        }),
      setCellFill: (fill: CellFillMode) => this.setConfig({ cellFill: fill }),

      // Palette & appearance
      setColorMode: (mode: ColorModeId) => this.setConfig({ colorMode: mode }),
      setBackdrop: (backdrop: BackdropId, customBg?: string) =>
        this.setConfig({ backdrop, ...(customBg ? { customBg } : {}) }),
      setIris: (iris: IrisId) => this.setConfig({ iris }),
      setOrganism: (organism: OrganismId) => this.setConfig({ organism }),
      setSkin: (skin: SkinId) => this.setConfig({ skin }),
      setSkinTone: (opts: {
        skin?: SkinId;
        hue?: number;
        brightness?: number;
        saturation?: number;
        temperature?: number;
      }) =>
        this.setConfig({
          ...(opts.skin !== undefined ? { skin: opts.skin } : {}),
          ...(opts.hue !== undefined ? { skinHue: opts.hue } : {}),
          ...(opts.brightness !== undefined ? { skinBrightness: opts.brightness } : {}),
          ...(opts.saturation !== undefined ? { skinSaturation: opts.saturation } : {}),
          ...(opts.temperature !== undefined ? { skinTemperature: opts.temperature } : {}),
        }),
      setLashColor: (lashColor: LashColorId) => this.setConfig({ lashColor }),
      setAppearance: (opts: Partial<Pick<EyeConfig, 'brightness' | 'contrast' | 'saturation' | 'reflections' | 'detail' | 'light' | 'pupilScale'>>) =>
        this.setConfig(opts),
      setAnimation: (opts: Partial<Pick<EyeConfig, 'speed' | 'blinkRate' | 'organicity' | 'smoothness'>>) =>
        this.setConfig(opts),
      setPaused: (paused: boolean) => this.engine.set_paused(paused),

      // Actions
      blink: (opts?: number | { depth?: number; slow?: number; double?: boolean }) => {
        if (typeof opts === 'number') this.engine.blink(1, opts, false);
        else this.engine.blink(opts?.depth ?? 1, opts?.slow ?? 1, opts?.double ?? false);
      },
      startle: (intensity = 0.9) => this.engine.startle(intensity),
      poke: () => this.engine.poke(),
      reboot: () => this.engine.reboot(),

      // State & export
      setConfig: (partial: Partial<EyeConfig>) => this.setConfig(partial),
      getConfig: () => this.getConfig(),
      getTelemetry: () => this.getTelemetry(),
      getState: () => ({ config: this.getConfig(), telemetry: this.getTelemetry() }),
      exportANSI: (mode?: ColorModeId) => this.engine.export_ansi(mode ?? this.config.colorMode),
      exportText: () => this.engine.export_text(),
      command: (text: string) => this.executeCommand(text),
      subscribe: (fn: BridgeListener) => this.subscribe(fn),
      reset: () => this.reset(),

      // Catalogs
      anatomies: ANATOMY_LIST.map((a) => a.id),
      emotions: EMOTION_LIST.map((e) => e.id),
      renderModes: RENDER_MODE_LIST.map((r) => r.id),
      colorModes: COLOR_MODE_LIST.map((c) => c.id),
      backdrops: BACKDROP_LIST.map((b) => b.id),
      irises: IRIS_LIST.map((i) => i.id),
      organisms: ORGANISM_LIST.map((o) => o.id),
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
          this.emitLog('api', `${String(method)}(${args.map((a: unknown) => JSON.stringify(a)).join(', ')})`);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          if (data.id && ev.source && 'postMessage' in ev.source) {
            (ev.source as Window).postMessage({ source: 'uncanny-eye', id: data.id, ok: false, error: msg }, '*');
          }
          this.emitLog('error', `api ${String(method)}: ${msg}`);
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
