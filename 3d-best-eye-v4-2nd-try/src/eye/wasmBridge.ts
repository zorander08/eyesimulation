import initWasm, { WasmEyeEngine, type InitOutput } from '../wasm/pkg/eye_wasm';
import { EYE_WASM_BASE64 } from '../wasm/wasmBytes';
import { BUILTIN_PRESETS } from './metadata';
import type {
  AnatomyId,
  AnatomyParams,
  BehaviorModeId,
  ColorModeId,
  CommandOutcome,
  CustomSkinPreset,
  EmotionId,
  EyeConfig,
  EyePreset,
  EyeTelemetry,
  PupilShapeMode,
  RenderModeId,
} from './types';

const CONFIG_KEY = 'uncanny-eye:config:v4';
const PRESETS_KEY = 'uncanny-eye:presets:v4';
const SKINS_KEY = 'uncanny-eye:skins:v4';

let wasmInitPromise: Promise<InitOutput> | null = null;
let wasmMemory: WebAssembly.Memory | null = null;

function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function ensureWasmReady(): Promise<InitOutput> {
  if (!wasmInitPromise) {
    wasmInitPromise = initWasm({ module_or_path: decodeBase64(EYE_WASM_BASE64) }).then((out) => {
      wasmMemory = out.memory;
      return out;
    });
  }
  return wasmInitPromise;
}

export function getWasmMemory(): WebAssembly.Memory {
  if (!wasmMemory) throw new Error('WASM memory accessed before initialization');
  return wasmMemory;
}

export type EyeListener = (event: { type: 'configChange'; config: EyeConfig } | { type: 'log'; text: string; ok?: boolean }) => void;

/**
 * Thin JS/TS controller delegating 100% of simulation, geometry, emotion blending,
 * validation, and rendering to the compiled Rust `WasmEyeEngine`.
 */
export class EyeController {
  readonly wasm: WasmEyeEngine;
  private config: EyeConfig;
  private listeners = new Set<EyeListener>();
  private userPresets: EyePreset[] = [];
  private customSkins: CustomSkinPreset[] = [];
  private saveTimer: number | null = null;
  private lastFps = 60;
  private lastFrameMs = 0;

  constructor(seed = 1977) {
    let savedRaw: string | undefined;
    try {
      savedRaw = localStorage.getItem(CONFIG_KEY) ?? undefined;
    } catch {
      savedRaw = undefined;
    }
    this.wasm = new WasmEyeEngine(seed, savedRaw);
    this.config = JSON.parse(this.wasm.get_config_json()) as EyeConfig;
    this.userPresets = this.loadJson<EyePreset[]>(PRESETS_KEY, []);
    this.customSkins = this.loadJson<CustomSkinPreset[]>(SKINS_KEY, []);
  }

  private loadJson<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T) : fallback;
    } catch {
      return fallback;
    }
  }

  private persistConfig() {
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(CONFIG_KEY, JSON.stringify(this.config));
      } catch {
        // Ignore storage quota / private mode
      }
    }, 220);
  }

  subscribe(fn: EyeListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emitConfig() {
    this.config = JSON.parse(this.wasm.get_config_json()) as EyeConfig;
    this.persistConfig();
    for (const fn of this.listeners) fn({ type: 'configChange', config: this.config });
  }

  private emitLog(text: string, ok = true) {
    for (const fn of this.listeners) fn({ type: 'log', text, ok });
  }

  getConfig(): EyeConfig {
    return this.config;
  }

  setConfig(patch: Record<string, unknown>, silent = false): { ok: boolean; error?: string } {
    try {
      // Support legacy aliases from v1/v2/v3 external agents
      const normalized: Record<string, unknown> = { ...patch };
      if ('renderStyle' in normalized && !('renderMode' in normalized)) {
        normalized.renderMode = normalized.renderStyle;
        delete normalized.renderStyle;
      }
      if ('style' in normalized && !('renderMode' in normalized)) {
        normalized.renderMode = normalized.style;
        delete normalized.style;
      }
      this.wasm.patch_config_json(JSON.stringify(normalized));
      this.emitConfig();
      if (!silent && 'emotion' in normalized) {
        this.emitLog(`Эмоция: ${String(normalized.emotion)}`);
      }
      return { ok: true };
    } catch (e) {
      const msg = String(e);
      if (!silent) this.emitLog(msg, false);
      return { ok: false, error: msg };
    }
  }

  setPreview(patch: Record<string, unknown> | null) {
    try {
      this.wasm.set_preview_json(patch ? JSON.stringify(patch) : undefined);
    } catch {
      // Ignore transient invalid hover preview
    }
  }

  setAnatomy(anatomy: AnatomyId, opts?: { applyLook?: boolean; silent?: boolean }): boolean {
    const ok = this.wasm.set_anatomy(anatomy, opts?.applyLook);
    if (ok) {
      this.emitConfig();
      if (!opts?.silent) this.emitLog(`Профиль: ${anatomy}`);
    }
    return ok;
  }

  setAnatomyParams(partial: Partial<AnatomyParams>, anatomy: AnatomyId = this.config.anatomy) {
    return this.setConfig({ anatomyParams: { [anatomy]: partial } }, true);
  }

  resetAnatomy(anatomy: AnatomyId = this.config.anatomy) {
    if (this.wasm.reset_anatomy(anatomy)) {
      this.emitConfig();
      this.emitLog(`Сброс геометрии: ${anatomy}`);
    }
  }

  setEmotion(emotion: EmotionId, opts?: number | { intensity?: number; silent?: boolean }) {
    const intensity = typeof opts === 'number' ? opts : opts?.intensity ?? this.config.intensity;
    return this.setConfig({ emotion, intensity }, typeof opts === 'object' ? !!opts.silent : false);
  }

  setIntensity(intensity: number) {
    return this.setConfig({ intensity }, true);
  }

  pulseEmotion(emotion: EmotionId, strength = 0.9, decayTau = 0.85) {
    return this.wasm.pulse_emotion(emotion, strength, decayTau);
  }

  snapEmotion() {
    this.wasm.snap_emotion();
  }

  setPupil(opts: {
    shape?: PupilShapeMode;
    scale?: number;
    rageSlitEnabled?: boolean;
    rageSlitStrength?: number;
    loveDilation?: number;
    loveIntensity?: number;
  }) {
    const patch: Record<string, unknown> = {};
    if (opts.scale !== undefined) patch.pupilScale = opts.scale;
    if (opts.rageSlitEnabled !== undefined) patch.rageSlitEnabled = opts.rageSlitEnabled;
    if (opts.rageSlitStrength !== undefined) patch.rageSlitStrength = opts.rageSlitStrength;
    if (opts.loveDilation !== undefined) patch.loveDilation = opts.loveDilation;
    if (opts.loveIntensity !== undefined) patch.loveIntensity = opts.loveIntensity;
    if (opts.shape !== undefined) patch.anatomyParams = { [this.config.anatomy]: { pupilShape: opts.shape } };
    return this.setConfig(patch, true);
  }

  setHeart(opts: {
    enabled?: boolean;
    size?: number;
    color?: string;
    intensity?: number;
    glow?: number;
    pulseSpeed?: number;
    pulseAmp?: number;
  }) {
    const patch: Record<string, unknown> = {};
    if (opts.enabled !== undefined) patch.heartEnabled = opts.enabled;
    if (opts.size !== undefined) patch.heartSize = opts.size;
    if (opts.color !== undefined) patch.heartColor = opts.color;
    if (opts.intensity !== undefined) patch.heartIntensity = opts.intensity;
    if (opts.glow !== undefined) patch.heartGlow = opts.glow;
    if (opts.pulseSpeed !== undefined) patch.heartPulseSpeed = opts.pulseSpeed;
    if (opts.pulseAmp !== undefined) patch.heartPulseAmp = opts.pulseAmp;
    return this.setConfig(patch, true);
  }

  setSkin(skin: string) {
    return this.setConfig({ skin, skinHue: 0, skinBrightness: 1, skinSaturation: 1, skinTemp: 0 }, true);
  }

  setSkinGrade(opts: { hue?: number; brightness?: number; saturation?: number; temp?: number }) {
    const patch: Record<string, unknown> = {};
    if (opts.hue !== undefined) patch.skinHue = opts.hue;
    if (opts.brightness !== undefined) patch.skinBrightness = opts.brightness;
    if (opts.saturation !== undefined) patch.skinSaturation = opts.saturation;
    if (opts.temp !== undefined) patch.skinTemp = opts.temp;
    return this.setConfig(patch, true);
  }

  setIris(iris: string) {
    return this.setConfig({ iris }, true);
  }

  setOrganism(organism: string) {
    return this.setConfig({ organism }, true);
  }

  setRenderMode(renderMode: RenderModeId) {
    return this.setConfig({ renderMode }, true);
  }

  setStyle(style: RenderModeId) {
    return this.setRenderMode(style);
  }

  setColorMode(colorMode: ColorModeId) {
    return this.setConfig({ colorMode }, true);
  }

  togglePixelMode(toPixel?: boolean) {
    this.wasm.toggle_pixel_mode(toPixel);
    this.emitConfig();
  }

  setBehavior(behavior: BehaviorModeId) {
    return this.setConfig({ behavior }, true);
  }

  setPaused(paused: boolean) {
    this.wasm.set_paused(paused);
  }

  setPointer(yaw: number, pitch: number, active: boolean) {
    this.wasm.set_pointer(yaw, pitch, active);
  }

  setManualGaze(yaw: number, pitch: number) {
    this.wasm.set_manual_gaze(yaw, pitch);
    if (this.config.behavior !== 'manual') this.setConfig({ behavior: 'manual' }, true);
  }

  lookAt(yaw: number, pitch: number, opts?: { duration?: number; label?: string }) {
    this.wasm.look_at(yaw, pitch, opts?.duration ?? 2.4, opts?.label);
  }

  clearGaze() {
    this.wasm.clear_gaze();
  }

  blink(depth = 1.0) {
    this.wasm.blink(depth);
  }

  doubleBlink() {
    this.wasm.double_blink();
  }

  startle(intensity = 1.0) {
    this.wasm.startle(intensity);
  }

  poke() {
    this.wasm.poke();
  }

  triggerTear() {
    this.wasm.trigger_tear();
  }

  reset() {
    this.executeCommand('reset');
  }

  executeCommand(raw: string): CommandOutcome {
    const out = JSON.parse(this.wasm.execute_command_json(raw)) as CommandOutcome;
    this.emitConfig();
    this.emitLog(out.message, out.ok);
    return out;
  }

  updateTiming(fps: number, frameMs: number) {
    this.lastFps = fps;
    this.lastFrameMs = frameMs;
  }

  getTelemetry(): EyeTelemetry {
    const t = JSON.parse(this.wasm.get_telemetry_json()) as Omit<EyeTelemetry, 'fps' | 'frameMs'>;
    return { ...t, fps: this.lastFps, frameMs: this.lastFrameMs };
  }

  toANSI(): string {
    return this.wasm.to_ansi();
  }

  toText(): string {
    return this.wasm.to_text();
  }

  renderThumbnail(w: number, h: number, anatomy: AnatomyId, emotion?: EmotionId): Uint8Array {
    return this.wasm.render_thumbnail(w, h, anatomy, emotion);
  }

  // ---- Presets ----

  getUserPresets(): EyePreset[] {
    return this.userPresets;
  }

  listPresets(): EyePreset[] {
    return [...BUILTIN_PRESETS, ...this.userPresets];
  }

  applyPreset(presetOrId: EyePreset | string): boolean {
    const p = typeof presetOrId === 'string'
      ? this.listPresets().find((x) => x.id === presetOrId)
      : presetOrId;
    if (!p) return false;
    this.setConfig(p.patch, true);
    this.emitLog(`Пресет: ${p.name}`);
    return true;
  }

  savePreset(name: string): EyePreset[] {
    const clean = name.trim() || `Образ ${this.userPresets.length + 1}`;
    const c = this.config;
    const item: EyePreset = {
      id: `user-${Date.now()}`,
      name: clean,
      subtitle: `${c.anatomy} · ${c.emotion}`,
      anatomy: c.anatomy,
      swatch: [c.heartColor, '#d8b87c'],
      patch: { ...c },
    };
    this.userPresets = [item, ...this.userPresets].slice(0, 24);
    try { localStorage.setItem(PRESETS_KEY, JSON.stringify(this.userPresets)); } catch { /* noop */ }
    return this.userPresets;
  }

  deletePreset(id: string): EyePreset[] {
    this.userPresets = this.userPresets.filter((p) => p.id !== id);
    try { localStorage.setItem(PRESETS_KEY, JSON.stringify(this.userPresets)); } catch { /* noop */ }
    return this.userPresets;
  }

  // ---- Custom Skin Presets ----

  getCustomSkins(): CustomSkinPreset[] {
    return this.customSkins;
  }

  saveCustomSkin(name: string, swatch: string): CustomSkinPreset[] {
    const c = this.config;
    const item: CustomSkinPreset = {
      id: `skin-${Date.now()}`,
      name: name.trim() || `Тон ${this.customSkins.length + 1}`,
      skin: c.skin,
      skinHue: c.skinHue,
      skinBrightness: c.skinBrightness,
      skinSaturation: c.skinSaturation,
      skinTemp: c.skinTemp,
      swatch,
    };
    this.customSkins = [item, ...this.customSkins].slice(0, 16);
    try { localStorage.setItem(SKINS_KEY, JSON.stringify(this.customSkins)); } catch { /* noop */ }
    return this.customSkins;
  }

  deleteCustomSkin(id: string): CustomSkinPreset[] {
    this.customSkins = this.customSkins.filter((s) => s.id !== id);
    try { localStorage.setItem(SKINS_KEY, JSON.stringify(this.customSkins)); } catch { /* noop */ }
    return this.customSkins;
  }

  // ---- Public AI-Agent Bridge (window.__UNCANNY_EYE__ + postMessage) ----

  attachAgentBridge(): () => void {
    const api = {
      version: '4.0.0-rust-wasm',
      getConfig: () => this.getConfig(),
      setConfig: (p: Record<string, unknown>, silent?: boolean) => this.setConfig(p, silent),
      setPreview: (p: Record<string, unknown> | null) => this.setPreview(p),
      setAnatomy: (a: AnatomyId, opts?: { applyLook?: boolean; silent?: boolean }) => this.setAnatomy(a, opts),
      setProfile: (a: AnatomyId, opts?: { applyLook?: boolean; silent?: boolean }) => this.setAnatomy(a, opts),
      setAnatomyParams: (p: Partial<AnatomyParams>, a?: AnatomyId) => this.setAnatomyParams(p, a),
      resetAnatomy: (a?: AnatomyId) => this.resetAnatomy(a),
      setEmotion: (e: EmotionId, opts?: number | { intensity?: number; silent?: boolean }) => this.setEmotion(e, opts),
      setIntensity: (v: number) => this.setIntensity(v),
      pulseEmotion: (e: EmotionId, s?: number, tau?: number) => this.pulseEmotion(e, s, tau),
      snapEmotion: () => this.snapEmotion(),
      setPupil: (o: Parameters<EyeController['setPupil']>[0]) => this.setPupil(o),
      setHeart: (o: Parameters<EyeController['setHeart']>[0]) => this.setHeart(o),
      setSkin: (s: string) => this.setSkin(s),
      setSkinGrade: (o: Parameters<EyeController['setSkinGrade']>[0]) => this.setSkinGrade(o),
      setIris: (i: string) => this.setIris(i),
      setOrganism: (o: string) => this.setOrganism(o),
      setRenderMode: (m: RenderModeId) => this.setRenderMode(m),
      setRenderStyle: (m: RenderModeId) => this.setRenderMode(m),
      setStyle: (m: RenderModeId) => this.setRenderMode(m),
      setColorMode: (c: ColorModeId) => this.setColorMode(c),
      togglePixelMode: (b?: boolean) => this.togglePixelMode(b),
      setBehavior: (b: BehaviorModeId) => this.setBehavior(b),
      lookAt: (y: number, p: number, o?: { duration?: number; label?: string }) => this.lookAt(y, p, o),
      setTarget: (y: number, p: number) => this.setManualGaze(y, p),
      clearGaze: () => this.clearGaze(),
      blink: (d?: number) => this.blink(d),
      doubleBlink: () => this.doubleBlink(),
      startle: (i?: number) => this.startle(i),
      poke: () => this.poke(),
      triggerTear: () => this.triggerTear(),
      setPaused: (p: boolean) => this.setPaused(p),
      listPresets: () => this.listPresets(),
      applyPreset: (p: EyePreset | string) => this.applyPreset(p),
      savePreset: (n: string) => this.savePreset(n),
      deletePreset: (id: string) => this.deletePreset(id),
      executeCommand: (cmd: string) => this.executeCommand(cmd),
      getTelemetry: () => this.getTelemetry(),
      toANSI: () => this.toANSI(),
      toText: () => this.toText(),
      subscribe: (fn: EyeListener) => this.subscribe(fn),
      reset: () => this.reset(),
    };

    const win = window as unknown as Record<string, unknown>;
    win.__UNCANNY_EYE__ = api;

    const onMsg = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || typeof data !== 'object' || data.source !== 'uncanny-eye-agent') return;
      const method = String(data.method ?? '');
      const fn = (api as Record<string, unknown>)[method];
      if (typeof fn !== 'function') {
        ev.source?.postMessage?.({ source: 'uncanny-eye', id: data.id, ok: false, error: `Unknown method: ${method}` }, { targetOrigin: '*' });
        return;
      }
      try {
        const args = Array.isArray(data.args) ? data.args : [];
        const result = (fn as (...a: unknown[]) => unknown)(...args);
        ev.source?.postMessage?.({ source: 'uncanny-eye', id: data.id, ok: true, result }, { targetOrigin: '*' });
      } catch (err) {
        ev.source?.postMessage?.({ source: 'uncanny-eye', id: data.id, ok: false, error: String(err) }, { targetOrigin: '*' });
      }
    };
    window.addEventListener('message', onMsg);
    return () => {
      window.removeEventListener('message', onMsg);
      if (win.__UNCANNY_EYE__ === api) delete win.__UNCANNY_EYE__;
    };
  }
}
