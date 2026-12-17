import {
  ANATOMY_IDS,
  BACKGROUND_IDS,
  BEHAVIOR_IDS,
  CELL_FILL_IDS,
  COLOR_MODE_IDS,
  EMOTION_IDS,
  hexToRgb,
  IRIS_IDS,
  LASH_COLOR_IDS,
  ORGANISM_IDS,
  PIXEL_MODE_IDS,
  PUPIL_SHAPE_IDS,
  RENDER_STYLE_IDS,
  SKIN_IDS,
} from './config';
import type { EyeConfig } from './types';
import { EYE_WASM_BASE64, EYE_WASM_BYTES_LEN } from './wasmBytes';

export interface WasmExports {
  memory: WebAssembly.Memory;
  eye_create(seed: number): number;
  eye_destroy(ptr: number): void;
  eye_config_ptr(ptr: number): number;
  eye_telemetry_ptr(ptr: number): number;
  eye_apply_config(ptr: number): void;
  eye_custom_glyphs_ptr(ptr: number, len: number): number;
  eye_commit_custom_glyphs(ptr: number, len: number): void;
  eye_set_emotion(ptr: number, id: number, intensity: number, isPreview: number): number;
  eye_clear_preview(ptr: number): void;
  eye_set_intensity(ptr: number, intensity: number): void;
  eye_pulse_emotion(ptr: number, id: number, strength: number, decayTau: number): void;
  eye_blink(ptr: number, depth: number, slow: number): number;
  eye_double_blink(ptr: number): number;
  eye_trigger_tear(ptr: number): void;
  eye_startle(ptr: number, intensity: number): void;
  eye_poke(ptr: number): void;
  eye_dilate(ptr: number, amount: number): void;
  eye_reboot(ptr: number): void;
  eye_set_near_focus(ptr: number, v: number): void;
  eye_notice_pointer(ptr: number, yaw: number, pitch: number): void;
  eye_notice_typing(ptr: number, charCount: number): void;
  eye_look_at(ptr: number, yaw: number, pitch: number, duration: number, pin: number): void;
  eye_clear_gaze(ptr: number): void;
  eye_step(ptr: number, dt: number): void;
  eye_shade(ptr: number, cols: number, rows: number, w: number, h: number, cellW: number, cellH: number, zoom: number): void;
  eye_shade_snapshot(
    ptr: number,
    emotionId: number,
    intensity: number,
    yaw: number,
    cols: number,
    rows: number,
    w: number,
    h: number,
    cellW: number,
    cellH: number,
    zoom: number,
  ): void;
  eye_atlas_cp_ptr(ptr: number, count: number): number;
  eye_atlas_alloc_alpha(ptr: number, cellW: number, cellH: number, count: number): number;
  eye_composite_ascii(ptr: number): number;
  eye_rgba_ptr(ptr: number): number;
  eye_rgba_w(ptr: number): number;
  eye_rgba_h(ptr: number): number;
  eye_ox(ptr: number): number;
  eye_oy(ptr: number): number;
  eye_step_x(ptr: number): number;
  eye_step_y(ptr: number): number;
  eye_glyphs_ptr(ptr: number): number;
  eye_fg_ptr(ptr: number): number;
  eye_bg_ptr(ptr: number): number;
  eye_has_bg_ptr(ptr: number): number;
  eye_export_text(ptr: number): number;
  eye_export_ansi(ptr: number, colorMode: number): number;
  eye_export_diff_ansi(ptr: number): number;
  eye_export_ptr(ptr: number): number;
}

export const EV_BLINK = 1 << 0;
export const EV_SACCADE = 1 << 1;
export const EV_EMOTION_DECAY = 1 << 2;
export const EV_BOOT_COMPLETE = 1 << 3;
export const EV_TEAR = 1 << 4;

const decoder = new TextDecoder('utf-8');
let wasmExports: WasmExports | null = null;
let initPromise: Promise<WasmExports> | null = null;

function decodeBase64(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  return Uint8Array.from(Buffer.from(b64, 'base64'));
}

/** Asynchronously compiles & instantiates the single shared Rust WASM module once at startup. */
export function initEyeWasm(): Promise<WasmExports> {
  if (wasmExports) return Promise.resolve(wasmExports);
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const bytes = decodeBase64(EYE_WASM_BASE64);
    const { instance } = await WebAssembly.instantiate(bytes.buffer as ArrayBuffer, {});
    wasmExports = instance.exports as unknown as WasmExports;
    return wasmExports;
  })();
  return initPromise;
}

export function getEyeWasm(): WasmExports {
  if (!wasmExports) {
    throw new Error('Eye WASM module not initialized. Await initEyeWasm() before creating engines.');
  }
  return wasmExports;
}

export function getWasmInfo() {
  return {
    backend: 'rust-wasm' as const,
    version: '4.0.0',
    wasmBytes: EYE_WASM_BYTES_LEN,
    ready: wasmExports !== null,
  };
}

function idxOf<T>(arr: readonly T[], v: T): number {
  const i = arr.indexOf(v);
  return i >= 0 ? i : 0;
}

/** Safe handle around a heap-allocated `WasmEye` inside Rust linear memory. */
export class WasmEyeHandle {
  readonly ex: WasmExports;
  ptr: number;
  private lastRampRef: Uint32Array | null = null;
  private lastAtlasKey = '';
  private cachedBuf: ArrayBufferLike | null = null;
  private viewU8 = new Uint8Array(0);
  private viewU32 = new Uint32Array(0);
  private viewF32 = new Float32Array(0);
  private cfgOff = 0;
  private telOff = 0;

  constructor(seed: number = (Date.now() ^ 0x5bf03635) >>> 0) {
    this.ex = getEyeWasm();
    this.ptr = this.ex.eye_create(seed >>> 0);
    this.cfgOff = this.ex.eye_config_ptr(this.ptr) >>> 2;
    this.telOff = this.ex.eye_telemetry_ptr(this.ptr) >>> 2;
    this.refreshViews();
  }

  private refreshViews() {
    const buf = this.ex.memory.buffer;
    if (buf !== this.cachedBuf) {
      this.cachedBuf = buf;
      this.viewU8 = new Uint8Array(buf);
      this.viewU32 = new Uint32Array(buf);
      this.viewF32 = new Float32Array(buf);
    }
  }

  u8(): Uint8Array {
    this.refreshViews();
    return this.viewU8;
  }

  u32(): Uint32Array {
    this.refreshViews();
    return this.viewU32;
  }

  telemetry(): Float32Array {
    this.refreshViews();
    return this.viewF32.subarray(this.telOff, this.telOff + 24);
  }

  syncConfig(config: EyeConfig, customRamp: Uint32Array) {
    this.refreshViews();
    const f = this.viewF32;
    const b = this.cfgOff;
    const bgRgb = hexToRgb(config.customBg, [8, 9, 14]);
    const ap = config.anatomyParams[config.anatomy];

    f[b + 0] = idxOf(ANATOMY_IDS, config.anatomy);
    f[b + 1] = idxOf(EMOTION_IDS, config.emotion);
    f[b + 2] = config.intensity;
    f[b + 3] = config.autoReturn ? 1 : 0;
    f[b + 4] = idxOf(BEHAVIOR_IDS, config.behavior);
    f[b + 5] = config.autonomous ? 1 : 0;
    f[b + 6] = idxOf(RENDER_STYLE_IDS, config.renderStyle);
    f[b + 7] = config.customGlyphInvert ? 1 : 0;
    f[b + 8] = config.customGlyphContours ? 1 : 0;
    f[b + 9] = idxOf(PIXEL_MODE_IDS, config.pixelMode);
    f[b + 10] = config.pixelAA ? 1 : 0;
    f[b + 11] = config.pixelDither ? 1 : 0;
    f[b + 12] = config.pixelGrid ? 1 : 0;
    f[b + 13] = idxOf(COLOR_MODE_IDS, config.colorMode);
    f[b + 14] = idxOf(CELL_FILL_IDS, config.cellFill);
    f[b + 15] = idxOf(BACKGROUND_IDS, config.backgroundMode);
    f[b + 16] = bgRgb[0];
    f[b + 17] = bgRgb[1];
    f[b + 18] = bgRgb[2];
    f[b + 19] = idxOf(IRIS_IDS, config.iris);
    f[b + 20] = idxOf(ORGANISM_IDS, config.organism);
    f[b + 21] = idxOf(SKIN_IDS, config.skinTone);
    f[b + 22] = idxOf(LASH_COLOR_IDS, config.lashColor);
    f[b + 23] = config.light;
    f[b + 24] = config.brightness;
    f[b + 25] = config.contrast;
    f[b + 26] = config.saturation;
    f[b + 27] = config.reflections;
    f[b + 28] = config.detail;
    f[b + 29] = config.pupilScale;
    f[b + 30] = config.speed;
    f[b + 31] = config.blinkRate;
    f[b + 32] = config.organicity;
    f[b + 33] = config.transitionSmoothness;
    f[b + 34] = config.showFilaments ? 1 : 0;
    f[b + 35] = config.showSpores ? 1 : 0;
    f[b + 36] = config.zoom;
    f[b + 37] = config.density;

    f[b + 40] = ap.eyeWidth;
    f[b + 41] = ap.eyeHeight;
    f[b + 42] = ap.canthalTilt;
    f[b + 43] = ap.hoodDepth;
    f[b + 44] = ap.creaseHeight;
    f[b + 45] = ap.irisSize;
    f[b + 46] = ap.irisOval;
    f[b + 47] = ap.lashLength;
    f[b + 48] = ap.lashDensity;
    f[b + 49] = ap.browVisible ? 1 : 0;
    f[b + 50] = ap.browArch;
    f[b + 51] = ap.browThickness;
    f[b + 52] = idxOf(PUPIL_SHAPE_IDS, ap.pupilShape);
    f[b + 53] = ap.irisGlow;
    f[b + 54] = ap.limbalStrength;
    f[b + 55] = ap.veinAmount;
    f[b + 56] = ap.lashLine;
    f[b + 57] = ap.lowerLashes;
    f[b + 58] = ap.wingLength;
    f[b + 59] = ap.filamentLength;
    f[b + 60] = ap.mantlePleats;

    this.ex.eye_apply_config(this.ptr);

    if (customRamp !== this.lastRampRef) {
      this.lastRampRef = customRamp;
      const cpPtr = this.ex.eye_custom_glyphs_ptr(this.ptr, customRamp.length) >>> 2;
      this.u32().set(customRamp, cpPtr);
      this.ex.eye_commit_custom_glyphs(this.ptr, customRamp.length);
    }
  }

  uploadAtlasIfNeeded(key: string, cellW: number, cellH: number, codepoints: Uint32Array, alpha: Uint8Array) {
    if (key === this.lastAtlasKey) return;
    this.lastAtlasKey = key;
    const cpPtr = this.ex.eye_atlas_cp_ptr(this.ptr, codepoints.length) >>> 2;
    this.u32().set(codepoints, cpPtr);
    const aPtr = this.ex.eye_atlas_alloc_alpha(this.ptr, cellW, cellH, codepoints.length);
    this.u8().set(alpha, aPtr);
  }

  readExportString(len: number): string {
    if (len <= 0) return '';
    const p = this.ex.eye_export_ptr(this.ptr);
    return decoder.decode(this.u8().subarray(p, p + len));
  }

  dispose() {
    if (this.ptr !== 0) {
      this.ex.eye_destroy(this.ptr);
      this.ptr = 0;
    }
  }
}
