import {
  ANATOMIES,
  ANATOMY_INDEX,
  BACKDROP_INDEX,
  BACKDROPS,
  BEHAVIOR_INDEX,
  BUILTIN_PRESETS,
  COLOR_INDEX,
  COLOR_MODES,
  DEFAULT_ANATOMY_PARAMS,
  DEFAULT_CONFIG,
  DEFAULT_HEART_CONFIG,
  DEFAULT_SKIN_ADJUST,
  EMOTION_INDEX,
  EMOTIONS,
  FILL_INDEX,
  IRISES,
  LASH_COLORS,
  ORGANISMS,
  PUPIL_INDEX,
  RENDER_INDEX,
  RENDER_MODES,
  SKINS,
} from './catalog';
import { WASM_BASE64, WASM_BYTES_LEN, WASM_SHA256, WASM_VERSION } from './wasmBytes';
import {
  cloneAnatomyParams,
  loadCustomSkins,
  loadUserPresets,
  sanitizeConfig,
  saveConfig,
  saveCustomSkins,
  saveUserPresets,
} from './storage';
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
  EyePreset,
  EyeTelemetry,
  HeartPupilConfig,
  LogEntry,
  LogKind,
  PixelSubMode,
  RenderModeId,
  SkinAdjust,
} from './types';

interface WasmExports {
  memory: WebAssembly.Memory;
  wasm_alloc(len: number): number;
  wasm_dealloc(ptr: number, len: number): void;
  engine_new(seed: number): number;
  engine_free(ptr: number): void;
  engine_apply_config(ptr: number, data: number, len: number): void;
  engine_apply_anatomy_params(ptr: number, anatomy: number, data: number, len: number): void;
  engine_set_custom_glyphs(ptr: number, utf8: number, len: number): void;
  engine_set_emotion(ptr: number, emotion: number, intensity: number): void;
  engine_pulse_emotion(ptr: number, emotion: number, strength: number, decay: number): void;
  engine_notice_pointer(ptr: number, nx: number, ny: number): void;
  engine_notice_typing(ptr: number, len: number): void;
  engine_look_at(ptr: number, yaw: number, pitch: number, duration: number, pin: number): void;
  engine_clear_gaze(ptr: number): void;
  engine_blink(ptr: number, depth: number, slow: number, dbl: number): void;
  engine_dilate(ptr: number, amount: number): void;
  engine_startle(ptr: number, intensity: number): void;
  engine_poke(ptr: number): void;
  engine_trigger_tear(ptr: number): void;
  engine_reboot(ptr: number): void;
  engine_skip_boot(ptr: number): void;
  engine_step(ptr: number, dt: number): void;
  engine_shade(ptr: number, cols: number, rows: number, w: number, h: number, cw: number, ch: number, zoom: number): void;
  engine_render_preview(ptr: number, anat: number, em: number, iris: number, org: number, skin: number, cm: number, ps: number, w: number, h: number, zoom: number): void;
  engine_exec_command(ptr: number, utf8: number, len: number): number;
  engine_export_ansi(ptr: number, cm: number): number;
  engine_export_text(ptr: number): number;
  engine_pix_w(ptr: number): number;
  engine_pix_h(ptr: number): number;
  engine_pix_rgba_ptr(ptr: number): number;
  engine_pix_ox(ptr: number): number;
  engine_pix_oy(ptr: number): number;
  engine_pix_step_x(ptr: number): number;
  engine_pix_step_y(ptr: number): number;
  engine_cols(ptr: number): number;
  engine_rows(ptr: number): number;
  engine_ox(ptr: number): number;
  engine_oy(ptr: number): number;
  engine_chars_ptr(ptr: number): number;
  engine_fg_ptr(ptr: number): number;
  engine_bg_rgba_ptr(ptr: number): number;
  engine_has_bg_ptr(ptr: number): number;
  engine_preview_w(ptr: number): number;
  engine_preview_h(ptr: number): number;
  engine_preview_rgba_ptr(ptr: number): number;
  engine_telemetry_ptr(ptr: number): number;
  engine_activity_ptr(ptr: number): number;
  engine_activity_len(ptr: number): number;
  engine_ansi_ptr(ptr: number): number;
  engine_text_ptr(ptr: number): number;
  engine_cmd_msg_ptr(ptr: number): number;
  engine_cmd_msg_len(ptr: number): number;
  engine_cmd_action_ptr(ptr: number): number;
  engine_cmd_action_len(ptr: number): number;
  engine_atlas_cp_ptr(ptr: number, count: number): number;
  engine_atlas_alloc_alpha(ptr: number, cellW: number, cellH: number, count: number): number;
  engine_composite_ascii(ptr: number, showBg: number): number;
  engine_ascii_rgba_ptr(ptr: number): number;
  engine_ascii_rgba_w(ptr: number): number;
  engine_ascii_rgba_h(ptr: number): number;
  engine_set_quality_scale(ptr: number, scale: number): void;
  engine_set_preview_emotion(ptr: number, emotion: number, intensity: number): void;
  engine_clear_preview_emotion(ptr: number): void;
  engine_render_static(ptr: number, cols: number, rows: number, w: number, h: number, cw: number, ch: number, zoom: number, time: number): void;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');



function hexToRgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return [255, 76, 148];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function decodeBase64Bytes(base64: string): Uint8Array {
  if (typeof atob !== 'function') {
    throw new Error('atob() недоступен: браузер не поддерживает встроенный WASM-загрузчик');
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

let cachedModulePromise: Promise<WebAssembly.Module> | null = null;

/**
 * Compiles the ONLY wasm asset of the product: the base64 blob generated into
 * `src/eye/wasmBytes.ts` by `npm run wasm:build`. There is no `/wasm/*.wasm` fetch and
 * no separate asset to go missing in the single-file dist.
 */
function loadWasmModule(): Promise<WebAssembly.Module> {
  if (!cachedModulePromise) {
    cachedModulePromise = (async () => {
      if (typeof WebAssembly === 'undefined') {
        throw new Error('WebAssembly не поддерживается этим браузером');
      }
      const bytes = decodeBase64Bytes(WASM_BASE64);
      if (bytes.byteLength !== WASM_BYTES_LEN) {
        throw new Error(`Повреждён встроенный WASM: ${bytes.byteLength} байт вместо ${WASM_BYTES_LEN}`);
      }
      return WebAssembly.compile(bytes as unknown as BufferSource);
    })();
    cachedModulePromise.catch(() => {
      // Allow a later retry instead of caching a rejected promise forever.
      cachedModulePromise = null;
    });
  }
  return cachedModulePromise;
}

export type EyeListener = (ev: { type: 'config'; config: EyeConfig } | { type: 'log'; logs: LogEntry[] }) => void;

export interface CommandOutcome {
  ok: boolean;
  message: string;
  action: string;
}

/**
 * Thin JS/TS bridge around the real `uncanny-eye-wasm` Rust engine.
 * Contains zero simulation, geometry, or shading logic.
 */
export class EyeController {
  private w: WasmExports;
  private ptr: number;
  private cfgScratch: number;
  private paramScratch: number;
  private strScratch = 0;
  private strScratchCap = 0;
  private config: EyeConfig;
  private preview: Partial<EyeConfig> | null = null;
  private lastRenderModeBeforePixel: RenderModeId = 'ascii';
  private paused = false;
  private nearFocus = 0;
  private lastGlyphs = '';
  private lastAtlasKey = '';
  private dirty = true;
  private listeners = new Set<EyeListener>();
  private logs: LogEntry[] = [];
  private logSeq = 1;
  private userPresets: EyePreset[];
  private customSkins: CustomSkinPreset[];
  private saveTimer: number | null = null;
  private telemetry: EyeTelemetry = {
    fps: 60,
    frameMs: 0,
    cols: 0,
    rows: 0,
    yaw: 0,
    pitch: 0,
    lid: 0,
    pupil: 0.4,
    time: 0,
    blinkCount: 0,
    saccadeCount: 0,
    tearCount: 0,
    slitWeight: 0,
    heartWeight: 0,
    loveWeight: 0,
    activity: 'инициализация Rust/WASM',
  };

  private constructor(exports: WasmExports, initial?: EyeConfig) {
    this.w = exports;
    this.config = initial ? sanitizeConfig(initial) : sanitizeConfig(DEFAULT_CONFIG);
    if (this.config.renderMode !== 'pixel') this.lastRenderModeBeforePixel = this.config.renderMode;
    this.userPresets = loadUserPresets();
    this.customSkins = loadCustomSkins();
    this.ptr = this.w.engine_new(this.config.seed);
    this.cfgScratch = this.w.wasm_alloc(64 * 4);
    this.paramScratch = this.w.wasm_alloc(24 * 4);
    if (this.ptr === 0 || this.cfgScratch === 0 || this.paramScratch === 0) {
      throw new Error('Не удалось выделить память для состояния Rust/WASM');
    }
    this.pushConfigToWasm(true);
    this.log(
      `Rust/WASM ядро uncanny-eye-core v${WASM_VERSION} готово (${(WASM_BYTES_LEN / 1024).toFixed(1)} KiB · sha256 ${WASM_SHA256.slice(0, 12)}…). Введите help для списка команд.`,
      'system',
    );
  }

  static async create(initial?: EyeConfig): Promise<EyeController> {
    const mod = await loadWasmModule();
    const inst = await WebAssembly.instantiate(mod);
    return new EyeController(inst.exports as unknown as WasmExports, initial);
  }

  dispose() {
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (this.ptr === 0) return;
    if (this.strScratch !== 0) {
      this.w.wasm_dealloc(this.strScratch, this.strScratchCap);
      this.strScratch = 0;
      this.strScratchCap = 0;
    }
    this.w.wasm_dealloc(this.cfgScratch, 64 * 4);
    this.w.wasm_dealloc(this.paramScratch, 24 * 4);
    this.w.engine_free(this.ptr);
    this.ptr = 0;
  }

  subscribe(fn: EyeListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emitConfig() {
    this.dirty = true;
    for (const fn of this.listeners) fn({ type: 'config', config: this.config });
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => saveConfig(this.config), 220);
  }

  log(text: string, kind: LogKind = 'system') {
    if (!text) return;
    this.logs = [...this.logs.slice(-79), { id: this.logSeq++, kind, text }];
    for (const fn of this.listeners) fn({ type: 'log', logs: this.logs });
  }

  getLogs(): LogEntry[] {
    return this.logs;
  }

  getConfig(): EyeConfig {
    return this.config;
  }

  getEffectiveConfig(): EyeConfig {
    return this.preview ? { ...this.config, ...this.preview } : this.config;
  }

  setPreview(partial: Partial<EyeConfig> | null) {
    this.preview = partial;
    this.dirty = true;
  }

  getTelemetry(): EyeTelemetry {
    // The 180 ms canvas callback is not the only consumer: API clients, tests and exporters can
    // ask at any time. Re-read the compact [f32; 16] telemetry block from WASM so yaw/pupil/slit/
    // heart weights are never stale, while keeping the measured frame timings intact.
    if (this.ptr === 0) return this.telemetry;
    return this.refreshTelemetry(this.telemetry.fps, this.telemetry.frameMs, this.telemetry.cols, this.telemetry.rows, {
      renderFps: this.telemetry.renderFps,
      p95Ms: this.telemetry.p95Ms,
      qualityScale: this.telemetry.qualityScale,
      usedAtlas: this.telemetry.usedAtlas,
    });
  }

  isPaused(): boolean {
    return this.paused;
  }

  setPaused(p: boolean) {
    this.paused = p;
    this.dirty = true;
  }

  setNearFocus(v: number) {
    this.nearFocus = v;
  }

  setConfig(partial: Partial<EyeConfig>, markDirty = true) {
    const next = sanitizeConfig({ ...this.config, ...partial });
    if (partial.renderMode && partial.renderMode !== 'pixel') {
      this.lastRenderModeBeforePixel = partial.renderMode;
    }
    this.config = next;
    if (markDirty) this.emitConfig();
  }

  setAnatomy(anatomy: AnatomyId, opts?: { applyLook?: boolean }) {
    const applyLook = opts?.applyLook ?? this.config.syncAnatomyLook;
    const patch: Partial<EyeConfig> = { anatomy };
    if (applyLook) {
      patch.iris = this.config.profileIris[anatomy] ?? ANATOMIES[anatomy].defaultIris;
      if (anatomy !== 'entity') {
        patch.skin = this.config.profileSkin[anatomy] ?? ANATOMIES[anatomy].defaultSkin;
      }
      patch.showSpores = anatomy === 'entity';
    }
    this.setConfig(patch);
  }

  setAnatomyParams(partial: Partial<AnatomyParams>, anatomy?: AnatomyId) {
    const id = anatomy ?? this.config.anatomy;
    const nextParams = cloneAnatomyParams(this.config.anatomyParams);
    nextParams[id] = { ...nextParams[id], ...partial };
    this.setConfig({ anatomyParams: nextParams });
  }

  resetAnatomy(anatomy?: AnatomyId) {
    const id = anatomy ?? this.config.anatomy;
    const nextParams = cloneAnatomyParams(this.config.anatomyParams);
    nextParams[id] = { ...DEFAULT_ANATOMY_PARAMS[id] };
    this.setConfig({ anatomyParams: nextParams });
  }

  setEmotion(emotion: EmotionId, opts?: { intensity?: number }) {
    const intensity = opts?.intensity ?? this.config.intensity;
    this.setConfig({ emotion, intensity });
    this.w.engine_set_emotion(this.ptr, EMOTION_INDEX[emotion], intensity);
  }

  setIntensity(intensity: number) {
    this.setConfig({ intensity });
  }

  pulseEmotion(emotion: EmotionId, strength = 0.85, decaySec = 0.9) {
    this.w.engine_pulse_emotion(this.ptr, EMOTION_INDEX[emotion], strength, decaySec);
  }

  setBehavior(behavior: BehaviorModeId) {
    this.setConfig({ behavior });
  }

  setRenderMode(renderMode: RenderModeId) {
    this.setConfig({ renderMode });
  }

  togglePixelMode(force?: boolean) {
    const wantPixel = force !== undefined ? force : this.config.renderMode !== 'pixel';
    this.setConfig({ renderMode: wantPixel ? 'pixel' : this.lastRenderModeBeforePixel });
  }

  setCustomGlyphs(glyphs: string, opts?: { autoSort?: boolean; invert?: boolean; contours?: boolean; activate?: boolean }) {
    this.setConfig({
      customGlyphs: glyphs,
      customAutoSort: opts?.autoSort ?? this.config.customAutoSort,
      customInvert: opts?.invert ?? this.config.customInvert,
      customContours: opts?.contours ?? this.config.customContours,
      renderMode: opts?.activate ? 'custom' : this.config.renderMode,
    });
  }

  setPixelOptions(opts: { mode?: PixelSubMode; smoothing?: boolean; grid?: boolean }) {
    this.setConfig({
      pixelMode: opts.mode ?? this.config.pixelMode,
      pixelSmoothing: opts.smoothing ?? this.config.pixelSmoothing,
      pixelGrid: opts.grid ?? this.config.pixelGrid,
    });
  }

  setCellFill(cellFill: CellFillMode) {
    this.setConfig({ cellFill });
  }

  setColorMode(colorMode: ColorModeId) {
    this.setConfig({ colorMode });
  }

  setBackdrop(backdrop: BackdropId) {
    this.setConfig({ backdrop });
  }

  setIris(iris: string) {
    if (!(iris in IRISES)) return;
    this.setConfig({
      iris,
      profileIris: { ...this.config.profileIris, [this.config.anatomy]: iris },
    });
  }

  setOrganism(organism: string) {
    if (!(organism in ORGANISMS)) return;
    this.setConfig({ organism });
  }

  setSkin(skin: string) {
    if (!(skin in SKINS)) return;
    this.setConfig({
      skin,
      profileSkin: { ...this.config.profileSkin, [this.config.anatomy]: skin },
    });
  }

  setSkinAdjust(partial: Partial<SkinAdjust>) {
    this.setConfig({ skinAdjust: { ...this.config.skinAdjust, ...partial } });
  }

  resetSkinAdjust() {
    this.setConfig({ skinAdjust: { ...DEFAULT_SKIN_ADJUST } });
  }

  setHeartPupil(partial: Partial<HeartPupilConfig>) {
    this.setConfig({ heart: { ...this.config.heart, ...partial } });
  }

  resetHeartPupil() {
    this.setConfig({ heart: { ...DEFAULT_HEART_CONFIG } });
  }

  // Presets
  getUserPresets(): EyePreset[] {
    return this.userPresets;
  }

  listPresets(): EyePreset[] {
    return [...BUILTIN_PRESETS, ...this.userPresets];
  }

  applyPreset(id: string): boolean {
    const pr = this.listPresets().find((p) => p.id === id);
    if (!pr) return false;
    if (pr.patch) {
      const { params, ...rest } = pr.patch;
      this.setConfig({ ...rest, anatomy: pr.anatomy });
      if (params) this.setAnatomyParams(params, pr.anatomy);
      return true;
    }
    const nextParams = cloneAnatomyParams(this.config.anatomyParams);
    nextParams[pr.anatomy] = {
      ...DEFAULT_ANATOMY_PARAMS[pr.anatomy],
      pupilShape: pr.pupilShape ?? 'auto',
    };
    this.setConfig({
      anatomy: pr.anatomy,
      anatomyParams: nextParams,
      emotion: pr.emotion ?? 'neutral',
      iris: pr.iris ?? this.config.iris,
      organism: pr.organism ?? this.config.organism,
      skin: pr.skin ?? this.config.skin,
      skinAdjust: { ...DEFAULT_SKIN_ADJUST },
      colorMode: pr.colorMode ?? this.config.colorMode,
      renderMode: pr.renderMode ?? this.config.renderMode,
      showSpores: pr.anatomy === 'entity',
    });
    if (pr.emotion) this.w.engine_set_emotion(this.ptr, EMOTION_INDEX[pr.emotion], this.config.intensity);
    return true;
  }

  savePreset(name: string): EyePreset {
    const c = this.config;
    const { anatomyParams, ...rest } = c;
    const bodySwatch = c.anatomy === 'entity' ? ORGANISMS[c.organism].swatch : SKINS[c.skin].swatch;
    const created: EyePreset = {
      id: `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim().slice(0, 40) || 'Мой пресет',
      subtitle: `${ANATOMIES[c.anatomy].label} · ${RENDER_MODES[c.renderMode].label}`,
      anatomy: c.anatomy,
      builtIn: false,
      swatch: [bodySwatch, IRISES[c.iris].swatch],
      patch: { ...rest, params: { ...anatomyParams[c.anatomy] } },
    };
    this.userPresets = [created, ...this.userPresets].slice(0, 40);
    saveUserPresets(this.userPresets);
    return created;
  }

  deletePreset(id: string): EyePreset[] {
    this.userPresets = this.userPresets.filter((p) => p.id !== id);
    saveUserPresets(this.userPresets);
    return this.userPresets;
  }

  importPreset(jsonText: string): EyePreset | null {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object') return null;
      if (parsed.patch && parsed.anatomy in ANATOMIES) {
        const created: EyePreset = {
          id: `imp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          name: String(parsed.name || 'Импорт').slice(0, 40),
          subtitle: String(parsed.subtitle || ANATOMIES[parsed.anatomy as AnatomyId].label),
          anatomy: parsed.anatomy,
          builtIn: false,
          swatch: Array.isArray(parsed.swatch) && parsed.swatch.length === 2 ? parsed.swatch : ['#888', '#d8b87c'],
          patch: parsed.patch,
        };
        this.userPresets = [created, ...this.userPresets].slice(0, 40);
        saveUserPresets(this.userPresets);
        return created;
      }
      // Also support importing a raw exported EyeConfig JSON directly
      const sanitized = sanitizeConfig(parsed);
      this.config = sanitized;
      this.emitConfig();
      return this.savePreset('Импорт конфигурации');
    } catch {
      return null;
    }
  }

  // Custom skin presets
  getCustomSkins(): CustomSkinPreset[] {
    return this.customSkins;
  }

  saveCustomSkin(name: string): CustomSkinPreset[] {
    const base = SKINS[this.config.skin] ?? SKINS['ivory-rose'];
    const item: CustomSkinPreset = {
      id: `skin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim().slice(0, 28) || base.label,
      baseSkin: this.config.skin,
      adjust: { ...this.config.skinAdjust },
      swatch: base.swatch,
    };
    this.customSkins = [item, ...this.customSkins].slice(0, 24);
    saveCustomSkins(this.customSkins);
    return this.customSkins;
  }

  applyCustomSkin(preset: CustomSkinPreset) {
    this.setConfig({
      skin: preset.baseSkin in SKINS ? preset.baseSkin : this.config.skin,
      skinAdjust: { ...preset.adjust },
    });
  }

  deleteCustomSkin(id: string): CustomSkinPreset[] {
    this.customSkins = this.customSkins.filter((s) => s.id !== id);
    saveCustomSkins(this.customSkins);
    return this.customSkins;
  }

  // Real-time actions forwarded directly to Rust WASM
  noticePointer(nx: number, ny: number) {
    this.w.engine_notice_pointer(this.ptr, nx, ny);
  }
  noticeTyping(len: number) {
    this.w.engine_notice_typing(this.ptr, len);
  }
  lookAt(yaw: number, pitch: number, opts?: { duration?: number; pin?: boolean }) {
    this.w.engine_look_at(this.ptr, yaw, pitch, opts?.duration ?? 2.4, opts?.pin ? 1 : 0);
  }
  setTarget(nx: number, ny: number, opts?: { duration?: number; pin?: boolean }) {
    this.lookAt(nx * 0.68, ny * 0.44, opts);
  }
  clearGaze() {
    this.w.engine_clear_gaze(this.ptr);
  }
  blink(opts?: { depth?: number; slow?: number; double?: boolean }) {
    this.w.engine_blink(this.ptr, opts?.depth ?? 1.0, opts?.slow ?? 1.0, opts?.double ? 1 : 0);
  }
  dilate(amount = 0.25) {
    this.w.engine_dilate(this.ptr, amount);
  }
  startle(intensity = 0.9) {
    this.w.engine_startle(this.ptr, intensity);
  }
  poke() {
    this.w.engine_poke(this.ptr);
  }
  triggerTear() {
    this.w.engine_trigger_tear(this.ptr);
  }
  reboot() {
    this.w.engine_reboot(this.ptr);
  }
  skipBoot() {
    this.w.engine_skip_boot(this.ptr);
  }
  reset() {
    this.config = sanitizeConfig(DEFAULT_CONFIG);
    this.paused = false;
    this.preview = null;
    this.emitConfig();
    this.pushConfigToWasm(true);
    this.w.engine_skip_boot(this.ptr);
  }

  /**
   * Growable UTF-8 scratch buffer. The previous implementation allocated a fixed 1024-byte
   * buffer while accepting 900-character commands: Cyrillic (2 bytes/char) or CJK/emoji
   * (3–4 bytes/char) overran it. We now size the buffer from the actual encoded byte length
   * and grow it with wasm_alloc/wasm_dealloc, so the buffer can never overflow.
   */
  private ensureStrScratch(byteLength: number): number {
    if (this.strScratch !== 0 && byteLength <= this.strScratchCap) return this.strScratch;
    let capacity = Math.max(1024, this.strScratchCap);
    while (capacity < byteLength) capacity *= 2;
    const next = this.w.wasm_alloc(capacity);
    if (next === 0) throw new Error('WASM: не удалось выделить строковый буфер');
    if (this.strScratch !== 0) this.w.wasm_dealloc(this.strScratch, this.strScratchCap);
    this.strScratch = next;
    this.strScratchCap = capacity;
    return next;
  }

  /** UTF-8-encodes at most `maxChars` Unicode code units safely into the growable scratch. */
  private writeStrScratch(text: string, maxChars: number): { ptr: number; len: number } {
    let clipped = text.length > maxChars ? text.slice(0, maxChars) : text;
    if (clipped.length > 0) {
      const last = clipped.charCodeAt(clipped.length - 1);
      if (last >= 0xd800 && last <= 0xdbff) clipped = clipped.slice(0, -1); // never split a surrogate pair
    }
    const bytes = encoder.encode(clipped);
    const ptr = this.ensureStrScratch(bytes.byteLength);
    if (bytes.byteLength > 0) new Uint8Array(this.w.memory.buffer, ptr, bytes.byteLength).set(bytes);
    return { ptr, len: bytes.byteLength };
  }

  private pushConfigToWasm(force = false) {
    if (!this.dirty && !force) return;
    this.dirty = false;
    const c = this.getEffectiveConfig();
    const f = new Float32Array(this.w.memory.buffer, this.cfgScratch, 64);
    const [hr, hg, hb] = hexToRgb(c.heart.color);
    f[0] = ANATOMY_INDEX[c.anatomy];
    f[1] = EMOTION_INDEX[c.emotion];
    f[2] = c.intensity;
    f[3] = c.autoReturn ? 1 : 0;
    f[4] = BEHAVIOR_INDEX[c.behavior];
    f[5] = c.autonomous ? 1 : 0;
    f[6] = RENDER_INDEX[c.renderMode];
    f[7] = c.customAutoSort ? 1 : 0;
    f[8] = c.customInvert ? 1 : 0;
    f[9] = c.customContours ? 1 : 0;
    f[10] = c.pixelMode === 'hd' ? 1 : 0;
    f[11] = c.pixelSmoothing ? 1 : 0;
    f[12] = c.pixelGrid ? 1 : 0;
    f[13] = COLOR_INDEX[c.colorMode];
    f[14] = FILL_INDEX[c.cellFill];
    f[15] = BACKDROP_INDEX[c.backdrop];
    f[16] = IRISES[c.iris]?.index ?? 0;
    f[17] = ORGANISMS[c.organism]?.index ?? 0;
    f[18] = SKINS[c.skin]?.index ?? 0;
    f[19] = c.skinAdjust.hue;
    f[20] = c.skinAdjust.brightness;
    f[21] = c.skinAdjust.saturation;
    f[22] = c.skinAdjust.temperature;
    f[23] = LASH_COLORS[c.lashColor]?.index ?? 0;
    f[24] = c.useCustomLashColor ? 1 : 0;
    f[25] = c.brightness;
    f[26] = c.contrast;
    f[27] = c.saturation;
    f[28] = c.reflections;
    f[29] = c.detail;
    f[30] = c.light;
    f[31] = c.pupilScale;
    f[32] = c.rageSlitStrength;
    f[33] = c.loveDilationMax;
    f[34] = c.loveDilationStrength;
    f[35] = c.heart.enabled ? 1 : 0;
    f[36] = c.heart.size;
    f[37] = hr;
    f[38] = hg;
    f[39] = hb;
    f[40] = c.heart.intensity;
    f[41] = c.heart.glow;
    f[42] = c.heart.pulseSpeed;
    f[43] = c.heart.pulseAmount;
    f[44] = c.speed;
    f[45] = c.blinkRate;
    f[46] = c.organicity;
    f[47] = c.smoothness;
    f[48] = c.showFilaments ? 1 : 0;
    f[49] = c.showSpores ? 1 : 0;
    f[50] = c.zoom;
    f[51] = c.density;
    f[52] = c.syncAnatomyLook ? 1 : 0;
    f[53] = c.seed;
    f[54] = this.paused ? 1 : 0;
    f[55] = this.nearFocus;
    this.w.engine_apply_config(this.ptr, this.cfgScratch, 64);

    for (const id of ['entity', 'masculine', 'feminine'] as AnatomyId[]) {
      const p = c.anatomyParams[id];
      const pf = new Float32Array(this.w.memory.buffer, this.paramScratch, 24);
      pf[0] = p.eyeWidth;
      pf[1] = p.eyeHeight;
      pf[2] = p.canthalTilt;
      pf[3] = p.hoodDepth;
      pf[4] = p.creaseHeight;
      pf[5] = p.irisSize;
      pf[6] = p.irisOval;
      pf[7] = p.irisGlow;
      pf[8] = p.limbusStrength;
      pf[9] = p.lashLength;
      pf[10] = p.lashDensity;
      pf[11] = p.lashCurl;
      pf[12] = p.eyelinerWeight;
      pf[13] = p.browVisible ? 1 : 0;
      pf[14] = p.browStrength;
      pf[15] = p.browArch;
      pf[16] = p.browThickness;
      pf[17] = p.capillaries;
      pf[18] = p.filamentLength;
      pf[19] = p.mantlePleats;
      pf[20] = PUPIL_INDEX[p.pupilShape];
      this.w.engine_apply_anatomy_params(this.ptr, ANATOMY_INDEX[id], this.paramScratch, 21);
    }

    if (c.customGlyphs !== this.lastGlyphs || force) {
      this.lastGlyphs = c.customGlyphs;
      const payload = this.writeStrScratch(c.customGlyphs, 200);
      this.w.engine_set_custom_glyphs(this.ptr, payload.ptr, payload.len);
    }
  }

  stepAndShade(cols: number, rows: number, wPx: number, hPx: number, cellW: number, cellH: number, zoom: number, dt: number) {
    this.pushConfigToWasm();
    this.w.engine_step(this.ptr, dt);
    this.w.engine_shade(this.ptr, cols, rows, wPx, hPx, cellW, cellH, zoom);
  }

  readPixelFrame() {
    const pw = this.w.engine_pix_w(this.ptr);
    const ph = this.w.engine_pix_h(this.ptr);
    const ptr = this.w.engine_pix_rgba_ptr(this.ptr);
    return {
      pw,
      ph,
      ox: this.w.engine_pix_ox(this.ptr),
      oy: this.w.engine_pix_oy(this.ptr),
      stepX: this.w.engine_pix_step_x(this.ptr),
      stepY: this.w.engine_pix_step_y(this.ptr),
      rgba: new Uint8ClampedArray(this.w.memory.buffer, ptr, pw * ph * 4),
    };
  }

  readAsciiFrame() {
    const cols = this.w.engine_cols(this.ptr);
    const rows = this.w.engine_rows(this.ptr);
    const n = cols * rows;
    return {
      cols,
      rows,
      ox: this.w.engine_ox(this.ptr),
      oy: this.w.engine_oy(this.ptr),
      chars: new Uint32Array(this.w.memory.buffer, this.w.engine_chars_ptr(this.ptr), n),
      fg: new Uint8Array(this.w.memory.buffer, this.w.engine_fg_ptr(this.ptr), n * 3),
      bgRgba: new Uint8ClampedArray(this.w.memory.buffer, this.w.engine_bg_rgba_ptr(this.ptr), n * 4),
    };
  }

  uploadGlyphAtlas(atlas: { cellW: number; cellH: number; codepoints: Uint32Array; alpha: Uint8Array; key: string }) {
    if (this.lastAtlasKey === atlas.key) return;
    const count = atlas.codepoints.length;
    const cpPtr = this.w.engine_atlas_cp_ptr(this.ptr, count);
    new Uint32Array(this.w.memory.buffer, cpPtr, count).set(atlas.codepoints);
    const aPtr = this.w.engine_atlas_alloc_alpha(this.ptr, atlas.cellW, atlas.cellH, count);
    new Uint8Array(this.w.memory.buffer, aPtr, atlas.alpha.length).set(atlas.alpha);
    this.lastAtlasKey = atlas.key;
  }

  compositeAscii(showBg: boolean): { misses: number; w: number; h: number; rgba: Uint8ClampedArray } {
    const misses = this.w.engine_composite_ascii(this.ptr, showBg ? 1 : 0);
    const w = this.w.engine_ascii_rgba_w(this.ptr);
    const h = this.w.engine_ascii_rgba_h(this.ptr);
    const ptr = this.w.engine_ascii_rgba_ptr(this.ptr);
    return { misses, w, h, rgba: new Uint8ClampedArray(this.w.memory.buffer, ptr, w * h * 4) };
  }

  setQualityScale(scale: number) {
    this.w.engine_set_quality_scale(this.ptr, scale);
  }

  setPreviewEmotion(emotion: EmotionId | null, intensity?: number) {
    if (!emotion) {
      this.w.engine_clear_preview_emotion(this.ptr);
      return;
    }
    this.w.engine_set_preview_emotion(this.ptr, EMOTION_INDEX[emotion], intensity ?? -1);
  }

  getWasmMemoryMb(): number {
    return this.w.memory.buffer.byteLength / (1024 * 1024);
  }

  runLiveBenchmark(displayHz: number): Array<{
    scenario: string;
    resolution: string;
    avgMs: number;
    p50Ms: number;
    p95Ms: number;
    rendererFps: number;
    displayFps: number;
    nsPerPx: number;
    memoryMb: number;
  }> {
    const saved = structuredClone(this.config);
    const cases: Array<{ name: string; anat: AnatomyId; mode: RenderModeId; cols: number; rows: number; cw: number; ch: number; iris: string; skin: string; emo: EmotionId }> = [
      { name: 'masc_ascii_160x52', anat: 'masculine', mode: 'ascii', cols: 160, rows: 52, cw: 6, ch: 12, iris: 'steel', skin: 'porcelain', emo: 'neutral' },
      { name: 'fem_ascii_160x52', anat: 'feminine', mode: 'ascii', cols: 160, rows: 52, cw: 6, ch: 12, iris: 'cerulean-aria', skin: 'ivory-rose', emo: 'neutral' },
      { name: 'entity_ascii_160x52', anat: 'entity', mode: 'ascii', cols: 160, rows: 52, cw: 6, ch: 12, iris: 'ochre', skin: 'porcelain', emo: 'neutral' },
      { name: 'masc_pixel_200x112', anat: 'masculine', mode: 'pixel', cols: 200, rows: 56, cw: 6, ch: 12, iris: 'steel', skin: 'porcelain', emo: 'neutral' },
      { name: 'fem_heart_pixel_200x112', anat: 'feminine', mode: 'pixel', cols: 200, rows: 56, cw: 6, ch: 12, iris: 'cerulean-aria', skin: 'ivory-rose', emo: 'strongly-in-love' },
      { name: 'entity_pixel_200x112', anat: 'entity', mode: 'pixel', cols: 200, rows: 56, cw: 6, ch: 12, iris: 'ochre', skin: 'porcelain', emo: 'neutral' },
      { name: 'masc_pixel_320x180', anat: 'masculine', mode: 'pixel', cols: 320, rows: 90, cw: 4, ch: 8, iris: 'steel', skin: 'porcelain', emo: 'neutral' },
      { name: 'fem_pixel_320x180', anat: 'feminine', mode: 'pixel', cols: 320, rows: 90, cw: 4, ch: 8, iris: 'cerulean-aria', skin: 'ivory-rose', emo: 'neutral' },
      { name: 'entity_pixel_320x180', anat: 'entity', mode: 'pixel', cols: 320, rows: 90, cw: 4, ch: 8, iris: 'ochre', skin: 'porcelain', emo: 'neutral' },
    ];
    const out = [];
    for (const c of cases) {
      this.config = { ...saved, anatomy: c.anat, renderMode: c.mode, pixelMode: 'halfblock', iris: c.iris, skin: c.skin, emotion: c.emo, intensity: 1.0 };
      this.w.engine_set_quality_scale(this.ptr, 1.0);
      this.pushConfigToWasm(true);
      for (let i = 0; i < 4; i++) {
        this.w.engine_render_static(this.ptr, c.cols, c.rows, c.cols * c.cw, c.rows * c.ch, c.cw, c.ch, 1.0, 0.5);
      }
      const times: number[] = [];
      for (let i = 0; i < 20; i++) {
        const t0 = performance.now();
        this.w.engine_render_static(this.ptr, c.cols, c.rows, c.cols * c.cw, c.rows * c.ch, c.cw, c.ch, 1.0, 0.5 + i * 0.005);
        times.push(performance.now() - t0);
      }
      times.sort((a, b) => a - b);
      const avgMs = times.reduce((a, b) => a + b, 0) / times.length;
      const p50Ms = times[Math.floor(times.length * 0.5)];
      const p95Ms = times[Math.min(times.length - 1, Math.floor(times.length * 0.95))];
      const rw = c.mode === 'pixel' ? this.w.engine_pix_w(this.ptr) : this.w.engine_cols(this.ptr);
      const rh = c.mode === 'pixel' ? this.w.engine_pix_h(this.ptr) : this.w.engine_rows(this.ptr);
      out.push({
        scenario: c.name,
        resolution: `${rw}×${rh}`,
        avgMs,
        p50Ms,
        p95Ms,
        rendererFps: 1000 / Math.max(0.05, avgMs),
        displayFps: displayHz,
        nsPerPx: (avgMs * 1_000_000) / Math.max(1, rw * rh),
        memoryMb: this.getWasmMemoryMb(),
      });
    }
    this.config = saved;
    this.pushConfigToWasm(true);
    return out;
  }

  readCenter(): [number, number] {
    const t = new Float32Array(this.w.memory.buffer, this.w.engine_telemetry_ptr(this.ptr), 16);
    return [t[14], t[15]];
  }

  renderPreviewRGBA(opts: {
    anatomy: AnatomyId;
    emotion?: EmotionId;
    iris?: string;
    organism?: string;
    skin?: string;
    colorMode?: ColorModeId;
    pupilShape?: EyeConfig['anatomyParams']['entity']['pupilShape'];
    width: number;
    height: number;
    zoom?: number;
  }): { w: number; h: number; rgba: Uint8ClampedArray<ArrayBuffer> } {
    this.pushConfigToWasm();
    const meta = ANATOMIES[opts.anatomy];
    this.w.engine_render_preview(
      this.ptr,
      ANATOMY_INDEX[opts.anatomy],
      EMOTION_INDEX[opts.emotion ?? 'neutral'],
      IRISES[opts.iris ?? meta.defaultIris]?.index ?? 0,
      ORGANISMS[opts.organism ?? meta.defaultOrganism]?.index ?? 0,
      SKINS[opts.skin ?? meta.defaultSkin]?.index ?? 0,
      COLOR_INDEX[opts.colorMode ?? 'truecolor'],
      opts.pupilShape ? PUPIL_INDEX[opts.pupilShape] : 255,
      opts.width,
      opts.height,
      opts.zoom ?? 1.08,
    );
    const pw = this.w.engine_preview_w(this.ptr);
    const ph = this.w.engine_preview_h(this.ptr);
    const ptr = this.w.engine_preview_rgba_ptr(this.ptr);
    const view = new Uint8ClampedArray(this.w.memory.buffer, ptr, pw * ph * 4);
    const copy = new Uint8ClampedArray(new ArrayBuffer(view.length));
    copy.set(view);
    return { w: pw, h: ph, rgba: copy };
  }

  refreshTelemetry(fps: number, frameMs: number, cols: number, rows: number, extra?: { renderFps?: number; p95Ms?: number; qualityScale?: number; usedAtlas?: boolean }): EyeTelemetry {
    const t = new Float32Array(this.w.memory.buffer, this.w.engine_telemetry_ptr(this.ptr), 16);
    const ap = this.w.engine_activity_ptr(this.ptr);
    const al = this.w.engine_activity_len(this.ptr);
    const activity = decoder.decode(new Uint8Array(this.w.memory.buffer, ap, al));
    const rustEmotionIdx = Math.round(t[9]);
    if (this.config.autoReturn && rustEmotionIdx === 0 && this.config.emotion !== 'neutral') {
      this.config = { ...this.config, emotion: 'neutral', intensity: 0.9 };
      for (const fn of this.listeners) fn({ type: 'config', config: this.config });
    }
    this.telemetry = {
      fps,
      renderFps: extra?.renderFps,
      p95Ms: extra?.p95Ms,
      qualityScale: extra?.qualityScale,
      usedAtlas: extra?.usedAtlas,
      frameMs,
      cols,
      rows,
      yaw: t[0],
      pitch: t[1],
      lid: t[2],
      pupil: t[3],
      time: t[4],
      blinkCount: Math.round(t[5]),
      saccadeCount: Math.round(t[6]),
      tearCount: Math.round(t[8]),
      slitWeight: t[11],
      heartWeight: t[12],
      loveWeight: t[13],
      activity,
    };
    return this.telemetry;
  }

  exportANSI(mode?: ColorModeId): string {
    const len = this.w.engine_export_ansi(this.ptr, COLOR_INDEX[mode ?? this.config.colorMode]);
    const ptr = this.w.engine_ansi_ptr(this.ptr);
    return decoder.decode(new Uint8Array(this.w.memory.buffer, ptr, len));
  }

  exportText(): string {
    const len = this.w.engine_export_text(this.ptr);
    const ptr = this.w.engine_text_ptr(this.ptr);
    return decoder.decode(new Uint8Array(this.w.memory.buffer, ptr, len));
  }

  executeCommand(raw: string): CommandOutcome {
    const trimmed = raw.trim();
    if (!trimmed) return { ok: true, message: '', action: '' };
    this.log(trimmed, 'input');

    // Sync config mutations parsed in TS-friendly commands first so React state stays authoritative
    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = parts.slice(1).join(' ').toLowerCase();
    if ((cmd === 'anatomy' || cmd === 'model') && (arg === 'entity' || arg === 'masculine' || arg === 'feminine')) {
      this.setAnatomy(arg);
    } else if ((cmd === 'emotion' || cmd === 'mood') && parts[1]) {
      const em = parts[1].toLowerCase() as EmotionId;
      if (em in EMOTIONS) {
        const iv = parts[2] ? parseFloat(parts[2]) : undefined;
        this.setEmotion(em, Number.isFinite(iv) ? { intensity: iv! > 1 ? iv! / 100 : iv } : undefined);
      }
    } else if (cmd === 'intensity' && parts[1]) {
      const iv = parseFloat(parts[1]);
      if (Number.isFinite(iv)) this.setIntensity(iv > 1 ? iv / 100 : iv);
    } else if (cmd === 'behavior' && arg in BEHAVIOR_INDEX) {
      this.setBehavior(arg as BehaviorModeId);
    } else if ((cmd === 'render' || cmd === 'style') && arg in RENDER_MODES) {
      this.setRenderMode(arg as RenderModeId);
    } else if (cmd === 'pixel') {
      this.setConfig({ renderMode: 'pixel', pixelMode: arg === 'hd' ? 'hd' : arg === 'halfblock' ? 'halfblock' : this.config.pixelMode });
    } else if ((cmd === 'color' || cmd === 'palette') && arg in COLOR_MODES) {
      this.setColorMode(arg as ColorModeId);
    } else if (cmd === 'fill' && (arg === 'void' || arg === 'veil' || arg === 'solid')) {
      this.setCellFill(arg);
    } else if (cmd === 'iris' && arg in IRISES) {
      this.setIris(arg);
    } else if (cmd === 'skin' && arg in SKINS) {
      this.setSkin(arg);
    } else if (cmd === 'skin-reset') {
      this.resetSkinAdjust();
    } else if (cmd === 'organism' && arg in ORGANISMS) {
      this.setOrganism(arg);
    } else if (cmd === 'pupil' && arg in PUPIL_INDEX) {
      this.setAnatomyParams({ pupilShape: arg as EyeConfig['anatomyParams']['entity']['pupilShape'] });
    } else if (cmd === 'heart') {
      if (parts[1] === 'on') this.setHeartPupil({ enabled: true });
      else if (parts[1] === 'off') this.setHeartPupil({ enabled: false });
      else if (parts[1] === 'size' && parts[2]) this.setHeartPupil({ size: parseFloat(parts[2]) });
      else if (parts[1] === 'glow' && parts[2]) this.setHeartPupil({ glow: parseFloat(parts[2]) });
    } else if (cmd === 'preset' && arg) {
      this.applyPreset(arg);
    } else if (cmd === 'seed' && parts[1] && Number.isFinite(parseInt(parts[1], 10))) {
      this.setConfig({ seed: parseInt(parts[1], 10) });
    } else if (cmd === 'reset') {
      this.reset();
    } else if (cmd === 'pause') {
      this.setPaused(true);
    } else if (cmd === 'resume' || cmd === 'play') {
      this.setPaused(false);
    } else if (trimmed.toLowerCase() in ANATOMIES) {
      this.setAnatomy(trimmed.toLowerCase() as AnatomyId);
    } else if (trimmed.toLowerCase() in EMOTIONS) {
      this.setEmotion(trimmed.toLowerCase() as EmotionId);
    }

    this.pushConfigToWasm();
    const payload = this.writeStrScratch(trimmed, 900);
    const ok = this.w.engine_exec_command(this.ptr, payload.ptr, payload.len) !== 0;
    const msg = decoder.decode(
      new Uint8Array(this.w.memory.buffer, this.w.engine_cmd_msg_ptr(this.ptr), this.w.engine_cmd_msg_len(this.ptr)),
    );
    const action = decoder.decode(
      new Uint8Array(this.w.memory.buffer, this.w.engine_cmd_action_ptr(this.ptr), this.w.engine_cmd_action_len(this.ptr)),
    );
    this.log(msg, ok ? 'eye' : 'error');
    return { ok, message: msg, action };
  }

  /** Attaches the full-agent `window.__UNCANNY_EYE__` facade and iframe `postMessage` responder. */
  attachAgentBridge(): () => void {
    const api = {
      version: WASM_VERSION,
      engine: 'uncanny-eye-core (Rust -> wasm32-unknown-unknown)',
      wasm: { bytes: WASM_BYTES_LEN, sha256: WASM_SHA256, target: 'wasm32-unknown-unknown' },
      setAnatomy: (anatomy: AnatomyId, opts?: { applyLook?: boolean }) => this.setAnatomy(anatomy, opts),
      setAnatomyParams: (partial: Partial<AnatomyParams>, anatomy?: AnatomyId) => this.setAnatomyParams(partial, anatomy),
      resetAnatomy: (anatomy?: AnatomyId) => this.resetAnatomy(anatomy),
      applyPreset: (id: string) => this.applyPreset(id),
      savePreset: (name: string) => this.savePreset(name),
      deletePreset: (id: string) => this.deletePreset(id),
      listPresets: () => this.listPresets(),
      setEmotion: (emotion: EmotionId, intensity?: number) => this.setEmotion(emotion, { intensity }),
      setIntensity: (intensity: number) => this.setIntensity(intensity),
      pulseEmotion: (emotion: EmotionId, strength?: number, decaySec?: number) => this.pulseEmotion(emotion, strength, decaySec),
      setRageSlit: (strength: number) => this.setConfig({ rageSlitStrength: strength }),
      setLoveDilation: (opts: { max?: number; strength?: number }) =>
        this.setConfig({
          loveDilationMax: opts.max ?? this.config.loveDilationMax,
          loveDilationStrength: opts.strength ?? this.config.loveDilationStrength,
        }),
      setHeartPupil: (partial: Partial<HeartPupilConfig>) => this.setHeartPupil(partial),
      triggerTear: () => this.triggerTear(),
      setBehavior: (mode: BehaviorModeId) => this.setBehavior(mode),
      lookAt: (yaw: number, pitch: number, duration?: number, pin?: boolean) => this.lookAt(yaw, pitch, { duration, pin }),
      setTarget: (nx: number, ny: number, pin?: boolean) => this.setTarget(nx, ny, { pin }),
      clearGaze: () => this.clearGaze(),
      setRenderMode: (mode: RenderModeId) => this.setRenderMode(mode),
      setStyle: (mode: RenderModeId) => this.setRenderMode(mode),
      togglePixelMode: (force?: boolean) => this.togglePixelMode(force),
      setCustomGlyphs: (glyphs: string, opts?: { autoSort?: boolean; invert?: boolean; contours?: boolean; activate?: boolean }) =>
        this.setCustomGlyphs(glyphs, opts),
      setPixelOptions: (opts: { mode?: PixelSubMode; smoothing?: boolean; grid?: boolean }) => this.setPixelOptions(opts),
      setCellFill: (fill: CellFillMode) => this.setCellFill(fill),
      setColorMode: (mode: ColorModeId) => this.setColorMode(mode),
      setBackdrop: (backdrop: BackdropId) => this.setBackdrop(backdrop),
      setIris: (iris: string) => this.setIris(iris),
      setOrganism: (organism: string) => this.setOrganism(organism),
      setSkin: (skin: string) => this.setSkin(skin),
      setSkinAdjust: (partial: Partial<SkinAdjust>) => this.setSkinAdjust(partial),
      setSeed: (seed: number) => this.setConfig({ seed }),
      setPaused: (paused: boolean) => this.setPaused(paused),
      blink: (opts?: number | { depth?: number; slow?: number; double?: boolean }) =>
        this.blink(typeof opts === 'number' ? { slow: opts } : opts),
      startle: (intensity?: number) => this.startle(intensity),
      poke: () => this.poke(),
      reboot: () => this.reboot(),
      setConfig: (partial: Partial<EyeConfig>) => this.setConfig(partial),
      getConfig: () => structuredClone(this.getConfig()),
      getTelemetry: () => structuredClone(this.getTelemetry()),
      getState: () => ({ config: structuredClone(this.getConfig()), telemetry: structuredClone(this.getTelemetry()) }),
      saveCustomSkin: (name: string) => this.saveCustomSkin(name),
      listCustomSkins: () => this.getCustomSkins(),
      deleteCustomSkin: (id: string) => this.deleteCustomSkin(id),
      applyCustomSkin: (preset: CustomSkinPreset) => this.applyCustomSkin(preset),
      setLashColor: (color: string) => {
        if (color in LASH_COLORS) this.setConfig({ lashColor: color });
      },
      subscribe: (fn: EyeListener) => this.subscribe(fn),
      getLogs: () => [...this.getLogs()],
      exportANSI: (mode?: ColorModeId) => this.exportANSI(mode),
      exportText: () => this.exportText(),
      command: (text: string) => this.executeCommand(text),
      reset: () => this.reset(),
      anatomies: Object.keys(ANATOMIES),
      emotions: Object.keys(EMOTIONS),
      renderModes: Object.keys(RENDER_MODES),
      colorModes: Object.keys(COLOR_MODES),
      backdrops: Object.keys(BACKDROPS),
      irises: Object.keys(IRISES),
      organisms: Object.keys(ORGANISMS),
      skins: Object.keys(SKINS),
    };

    (window as unknown as Record<string, unknown>).__UNCANNY_EYE__ = api;

    const onMessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || typeof data !== 'object' || data.source !== 'uncanny-eye-agent') return;
      const method = data.method as keyof typeof api;
      const args = Array.isArray(data.args) ? data.args : [];
      const fn = api[method];
      if (typeof fn !== 'function') return;
      try {
        const result = (fn as (...a: unknown[]) => unknown)(...args);
        if (data.id && ev.source && 'postMessage' in ev.source) {
          (ev.source as Window).postMessage({ source: 'uncanny-eye', id: data.id, result }, '*');
        }
        this.log(`[api] ${String(method)}(${args.map((a: unknown) => JSON.stringify(a)).join(', ')})`, 'api');
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.log(`[api] ${String(method)}: ${message}`, 'error');
        if (data.id && ev.source && 'postMessage' in ev.source) {
          (ev.source as Window).postMessage({ source: 'uncanny-eye', id: data.id, error: message }, '*');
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
