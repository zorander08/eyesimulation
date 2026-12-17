import {
  ACTIVITY_LABELS,
  ANATOMY_INDEX,
  BACKDROP_INDEX,
  BEHAVIOR_INDEX,
  COLOR_INDEX,
  EMOTION_INDEX,
  FILL_INDEX,
  hexToRgb,
  IRIS_INDEX,
  LASH_INDEX,
  ORGANISM_INDEX,
  PUPIL_SHAPE_INDEX,
  PUPIL_SHAPE_LABELS,
  RENDER_INDEX,
  rgbU32ToHex,
  SKIN_INDEX,
} from './catalog';
import type {
  AnatomyId,
  AnatomyParams,
  ColorModeId,
  EmotionId,
  EyeConfig,
  EyeTelemetry,
  SkinSettings,
} from './types';
import { WASM_BASE64 } from './wasmBinary';

interface WasmExports {
  memory: WebAssembly.Memory;
  eye_create(seed: number): number;
  eye_destroy(ptr: number): void;
  eye_config_ptr(ptr: number): number;
  eye_apply_config(ptr: number): void;
  eye_string_buf_ptr(ptr: number, byteLen: number): number;
  eye_set_custom_glyphs(ptr: number, byteLen: number, autoSort: number, invert: number): void;
  eye_set_preview_emotion(ptr: number, emotionOrNeg: number): void;
  eye_set_emotion_instant(ptr: number, emotion: number, intensity: number): void;
  eye_notice_cursor(ptr: number, yaw: number, pitch: number): void;
  eye_look_at(ptr: number, yaw: number, pitch: number, duration: number, pin: number): void;
  eye_clear_gaze(ptr: number): void;
  eye_blink(ptr: number, depth: number, slow: number): void;
  eye_startle(ptr: number, strength: number): void;
  eye_poke(ptr: number): void;
  eye_trigger_tear(ptr: number): void;
  eye_set_paused(ptr: number, paused: number): void;
  eye_reboot(ptr: number): void;
  eye_step(ptr: number, dt: number): number;
  eye_render_pixel(ptr: number, pw: number, ph: number, vw: number, vh: number, zoom: number): void;
  eye_render_ascii(
    ptr: number,
    cols: number,
    rows: number,
    vw: number,
    vh: number,
    cellW: number,
    cellH: number,
    zoom: number,
  ): void;
  eye_render_static_pixel(ptr: number, pw: number, ph: number, zoom: number, emOrNeg: number): void;
  eye_render_static_ascii(
    ptr: number,
    cols: number,
    rows: number,
    cellW: number,
    cellH: number,
    zoom: number,
    emOrNeg: number,
  ): void;
  eye_rgba_ptr(ptr: number): number;
  eye_rgba_len(ptr: number): number;
  eye_ascii_chars_ptr(ptr: number): number;
  eye_ascii_fg_ptr(ptr: number): number;
  eye_ascii_bg_ptr(ptr: number): number;
  eye_ascii_has_bg_ptr(ptr: number): number;
  eye_void_bg_rgb(ptr: number): number;
  eye_telemetry_ptr(ptr: number): number;
  eye_export_ansi(ptr: number, colorMode: number): number;
  eye_export_text(ptr: number): number;
  eye_export_ptr(ptr: number): number;
  eye_skin_preview_rgb(
    preset: number,
    r: number,
    g: number,
    b: number,
    brightness: number,
    saturation: number,
    warmth: number,
  ): number;
}

const ANATOMY_BY_IDX: AnatomyId[] = ['entity', 'masculine', 'feminine'];
const EMOTION_BY_IDX: EmotionId[] = [
  'neutral',
  'shock',
  'love',
  'strongly-in-love',
  'rage',
  'fear',
  'focus',
  'disgust',
  'sadness',
  'sleepy',
  'hunt',
  'dream',
];

const encoder = new TextEncoder();
const decoder = new TextDecoder();

let wasmInstancePromise: Promise<WasmExports> | null = null;
let wasmExportsSync: WasmExports | null = null;

function decodeBase64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function initWasm(): Promise<WasmExports> {
  if (wasmExportsSync) return Promise.resolve(wasmExportsSync);
  if (!wasmInstancePromise) {
    wasmInstancePromise = (async () => {
      const bytes = decodeBase64ToBytes(WASM_BASE64);
      const { instance } = await WebAssembly.instantiate(bytes.buffer as ArrayBuffer, {});
      wasmExportsSync = instance.exports as unknown as WasmExports;
      return wasmExportsSync;
    })();
  }
  return wasmInstancePromise;
}

export function getWasmSync(): WasmExports | null {
  return wasmExportsSync;
}

function writeAnatomyParams(buf: Float32Array, off: number, p: AnatomyParams) {
  buf[off] = p.eyeWidth;
  buf[off + 1] = p.eyeOpenness;
  buf[off + 2] = p.canthalTilt;
  buf[off + 3] = p.upperArch;
  buf[off + 4] = p.lowerCurve;
  buf[off + 5] = p.creaseHeight;
  buf[off + 6] = p.hooding;
  buf[off + 7] = p.irisSize;
  buf[off + 8] = p.irisOval;
  buf[off + 9] = p.limbalStrength;
  buf[off + 10] = p.irisGlow;
  buf[off + 11] = PUPIL_SHAPE_INDEX[p.pupilShape] ?? 0;
  buf[off + 12] = p.veinAmount;
  buf[off + 13] = p.lashLength;
  buf[off + 14] = p.lashDensity;
  buf[off + 15] = p.lashCurl;
  buf[off + 16] = p.lowerLashes;
  buf[off + 17] = p.lashLine;
  buf[off + 18] = p.wingLength;
  buf[off + 19] = p.filamentLength;
  buf[off + 20] = p.mantlePleats;
  buf[off + 21] = p.browVisible ? 1 : 0;
  buf[off + 22] = p.browArch;
  buf[off + 23] = p.browThickness;
}

export class WasmEyeHandle {
  private readonly w: WasmExports;
  private ptr: number;
  private lastGlyphSig = '';

  constructor(exports: WasmExports, seed = 2026) {
    this.w = exports;
    this.ptr = exports.eye_create(seed >>> 0);
  }

  dispose() {
    if (this.ptr !== 0) {
      this.w.eye_destroy(this.ptr);
      this.ptr = 0;
    }
  }

  syncConfig(cfg: EyeConfig) {
    if (this.ptr === 0) return;
    const base = this.w.eye_config_ptr(this.ptr);
    const b = new Float32Array(this.w.memory.buffer, base, 132);
    const customBg = hexToRgb(cfg.customBgHex, [8, 9, 14]);
    const skinRgb = hexToRgb(cfg.skin.customHex, [212, 174, 154]);
    const heartRgb = hexToRgb(cfg.heart.colorHex, [255, 96, 158]);

    b[0] = ANATOMY_INDEX[cfg.anatomy];
    b[1] = EMOTION_INDEX[cfg.emotion];
    b[2] = cfg.intensity;
    b[3] = cfg.autoReturn ? 1 : 0;
    b[4] = BEHAVIOR_INDEX[cfg.behavior];
    b[5] = RENDER_INDEX[cfg.renderMode];
    b[6] = cfg.customGlyphsInvert ? 1 : 0;
    b[7] = cfg.customGlyphsContours ? 1 : 0;
    b[8] = cfg.pixelMode === 'hd' ? 1 : 0;
    b[9] = cfg.pixelSmoothing ? 1 : 0;
    b[10] = cfg.pixelDither ? 1 : 0;
    b[11] = cfg.pixelGrid ? 1 : 0;
    b[12] = COLOR_INDEX[cfg.colorMode];
    b[13] = FILL_INDEX[cfg.cellFill];
    b[14] = BACKDROP_INDEX[cfg.backdrop];
    b[15] = customBg[0];
    b[16] = customBg[1];
    b[17] = customBg[2];
    b[18] = IRIS_INDEX[cfg.iris];
    b[19] = ORGANISM_INDEX[cfg.organism];
    b[20] = SKIN_INDEX[cfg.skin.preset];
    b[21] = skinRgb[0];
    b[22] = skinRgb[1];
    b[23] = skinRgb[2];
    b[24] = cfg.skin.brightness;
    b[25] = cfg.skin.saturation;
    b[26] = cfg.skin.warmth;
    b[27] = LASH_INDEX[cfg.lashColor];
    b[28] = cfg.heart.enabled ? 1 : 0;
    b[29] = cfg.heart.size;
    b[30] = cfg.heart.intensity;
    b[31] = heartRgb[0];
    b[32] = heartRgb[1];
    b[33] = heartRgb[2];
    b[34] = cfg.heart.glow;
    b[35] = cfg.heart.pulseSpeed;
    b[36] = cfg.heart.pulseAmount;
    b[37] = cfg.pupilEmotions.loveMaxDilation;
    b[38] = cfg.pupilEmotions.loveIntensity;
    b[39] = cfg.pupilEmotions.rageSlitEnabled ? 1 : 0;
    b[40] = cfg.brightness;
    b[41] = cfg.contrast;
    b[42] = cfg.saturation;
    b[43] = cfg.reflections;
    b[44] = cfg.detail;
    b[45] = cfg.light;
    b[46] = cfg.pupilScale;
    b[47] = cfg.speed;
    b[48] = cfg.blinkRate;
    b[49] = cfg.organicity;
    b[50] = cfg.smoothness;
    b[51] = cfg.showFilaments ? 1 : 0;
    b[52] = cfg.showSpores ? 1 : 0;
    b[53] = cfg.zoom;
    b[54] = cfg.density;

    writeAnatomyParams(b, 60, cfg.anatomyParams.entity);
    writeAnatomyParams(b, 84, cfg.anatomyParams.masculine);
    writeAnatomyParams(b, 108, cfg.anatomyParams.feminine);
    this.w.eye_apply_config(this.ptr);

    const gSig = `${cfg.customGlyphs}|${cfg.customGlyphsAutoSort ? 1 : 0}|${cfg.customGlyphsInvert ? 1 : 0}`;
    if (gSig !== this.lastGlyphSig) {
      this.lastGlyphSig = gSig;
      const bytes = encoder.encode(cfg.customGlyphs);
      const sPtr = this.w.eye_string_buf_ptr(this.ptr, bytes.length);
      new Uint8Array(this.w.memory.buffer, sPtr, bytes.length).set(bytes);
      this.w.eye_set_custom_glyphs(
        this.ptr,
        bytes.length,
        cfg.customGlyphsAutoSort ? 1 : 0,
        cfg.customGlyphsInvert ? 1 : 0,
      );
    }
  }

  setPreviewEmotion(em: EmotionId | null) {
    if (this.ptr) this.w.eye_set_preview_emotion(this.ptr, em ? EMOTION_INDEX[em] : -1);
  }
  noticeCursor(yaw: number, pitch: number) {
    if (this.ptr) this.w.eye_notice_cursor(this.ptr, yaw, pitch);
  }
  lookAt(yaw: number, pitch: number, duration = 2.4, pin = false) {
    if (this.ptr) this.w.eye_look_at(this.ptr, yaw, pitch, duration, pin ? 1 : 0);
  }
  clearGaze() {
    if (this.ptr) this.w.eye_clear_gaze(this.ptr);
  }
  blink(depth = 1, slow = 1) {
    if (this.ptr) this.w.eye_blink(this.ptr, depth, slow);
  }
  startle(strength = 0.9) {
    if (this.ptr) this.w.eye_startle(this.ptr, strength);
  }
  poke() {
    if (this.ptr) this.w.eye_poke(this.ptr);
  }
  triggerTear() {
    if (this.ptr) this.w.eye_trigger_tear(this.ptr);
  }
  setPaused(paused: boolean) {
    if (this.ptr) this.w.eye_set_paused(this.ptr, paused ? 1 : 0);
  }
  reboot() {
    if (this.ptr) this.w.eye_reboot(this.ptr);
  }
  step(dt: number): boolean {
    if (!this.ptr) return false;
    return this.w.eye_step(this.ptr, dt) !== 0;
  }

  renderPixel(pw: number, ph: number, vw: number, vh: number, zoom: number): Uint8ClampedArray {
    this.w.eye_render_pixel(this.ptr, pw, ph, vw, vh, zoom);
    const p = this.w.eye_rgba_ptr(this.ptr);
    const len = this.w.eye_rgba_len(this.ptr);
    return new Uint8ClampedArray(this.w.memory.buffer, p, len);
  }

  renderStaticPixel(pw: number, ph: number, zoom: number, em?: EmotionId): Uint8ClampedArray {
    this.w.eye_render_static_pixel(this.ptr, pw, ph, zoom, em ? EMOTION_INDEX[em] : -1);
    const p = this.w.eye_rgba_ptr(this.ptr);
    const len = this.w.eye_rgba_len(this.ptr);
    return new Uint8ClampedArray(this.w.memory.buffer, p, len);
  }

  renderAscii(cols: number, rows: number, vw: number, vh: number, cellW: number, cellH: number, zoom: number) {
    this.w.eye_render_ascii(this.ptr, cols, rows, vw, vh, cellW, cellH, zoom);
    return this.readAsciiViews(cols * rows);
  }

  renderStaticAscii(cols: number, rows: number, cellW: number, cellH: number, zoom: number, em?: EmotionId) {
    this.w.eye_render_static_ascii(this.ptr, cols, rows, cellW, cellH, zoom, em ? EMOTION_INDEX[em] : -1);
    return this.readAsciiViews(cols * rows);
  }

  private readAsciiViews(n: number) {
    const buf = this.w.memory.buffer;
    return {
      chars: new Uint32Array(buf, this.w.eye_ascii_chars_ptr(this.ptr), n),
      fg: new Uint32Array(buf, this.w.eye_ascii_fg_ptr(this.ptr), n),
      bg: new Uint32Array(buf, this.w.eye_ascii_bg_ptr(this.ptr), n),
      hasBg: new Uint8Array(buf, this.w.eye_ascii_has_bg_ptr(this.ptr), n),
      voidBg: this.w.eye_void_bg_rgb(this.ptr),
    };
  }

  exportAnsi(mode: ColorModeId): string {
    const len = this.w.eye_export_ansi(this.ptr, COLOR_INDEX[mode]);
    const p = this.w.eye_export_ptr(this.ptr);
    return decoder.decode(new Uint8Array(this.w.memory.buffer, p, len));
  }

  exportText(): string {
    const len = this.w.eye_export_text(this.ptr);
    const p = this.w.eye_export_ptr(this.ptr);
    return decoder.decode(new Uint8Array(this.w.memory.buffer, p, len));
  }

  getTelemetry(fps: number, frameMs: number): EyeTelemetry {
    const p = this.w.eye_telemetry_ptr(this.ptr);
    const t = new Float32Array(this.w.memory.buffer, p, 17);
    const actIdx = Math.round(t[3]);
    const readLine = Math.round(t[4]);
    let activity = ACTIVITY_LABELS[actIdx] ?? 'спокойно наблюдает';
    if (actIdx === 5) activity = `читает · строка ${readLine}`;
    return {
      anatomy: ANATOMY_BY_IDX[Math.round(t[0])] ?? 'masculine',
      emotion: EMOTION_BY_IDX[Math.round(t[1])] ?? 'neutral',
      intensity: t[2],
      activity,
      yaw: t[5],
      pitch: t[6],
      pupilMm: t[7],
      pupilShape: PUPIL_SHAPE_LABELS[Math.round(t[8])] ?? 'круглый',
      lid: t[9],
      tearPool: t[10],
      blinkCount: Math.round(t[11]),
      saccadeCount: Math.round(t[12]),
      heartMorph: t[13],
      rageSlit: t[14],
      fps: Math.round(fps),
      frameMs,
      cols: Math.round(t[15]),
      rows: Math.round(t[16]),
    };
  }
}

let sharedThumbHandle: WasmEyeHandle | null = null;
export function getThumbnailHandle(exports: WasmExports): WasmEyeHandle {
  if (!sharedThumbHandle) {
    sharedThumbHandle = new WasmEyeHandle(exports, 777);
  }
  return sharedThumbHandle;
}

export function resolveSkinPreviewHex(skin: SkinSettings): string {
  const w = wasmExportsSync;
  if (!w) return skin.customHex;
  const rgb = hexToRgb(skin.customHex, [212, 174, 154]);
  const packed = w.eye_skin_preview_rgb(
    SKIN_INDEX[skin.preset],
    rgb[0],
    rgb[1],
    rgb[2],
    skin.brightness,
    skin.saturation,
    skin.warmth,
  );
  return rgbU32ToHex(packed);
}

const cssColorCache = new Map<number, string>();
function packedToCss(packed: number): string {
  const key = packed & 0xffffff;
  let hit = cssColorCache.get(key);
  if (!hit) {
    hit = `rgb(${key & 0xff},${(key >> 8) & 0xff},${(key >> 16) & 0xff})`;
    if (cssColorCache.size > 4096) cssColorCache.clear();
    cssColorCache.set(key, hit);
  }
  return hit;
}

const charCache = new Map<number, string>();
function cpToStr(cp: number): string {
  let s = charCache.get(cp);
  if (!s) {
    s = String.fromCodePoint(cp);
    if (charCache.size > 512) charCache.clear();
    charCache.set(cp, s);
  }
  return s;
}

/** Fast color-state-minimized Canvas2D drawer for Rust ASCII buffers. */
export function drawAsciiGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cols: number,
  rows: number,
  cellW: number,
  cellH: number,
  data: {
    chars: Uint32Array;
    fg: Uint32Array;
    bg: Uint32Array;
    hasBg: Uint8Array;
    voidBg: number;
  },
) {
  ctx.fillStyle = packedToCss(data.voidBg);
  ctx.fillRect(0, 0, w, h);

  const ox = (w - cols * cellW) * 0.5;
  const oy = (h - rows * cellH) * 0.5;
  const { chars, fg, bg, hasBg } = data;

  // Pass 1: horizontal run-length batched background cells
  let lastBg = -1;
  for (let r = 0; r < rows; r++) {
    const rowOff = r * cols;
    const py = oy + r * cellH;
    let c = 0;
    while (c < cols) {
      const i = rowOff + c;
      if (!hasBg[i]) {
        c++;
        continue;
      }
      const colVal = bg[i] & 0xffffff;
      let end = c + 1;
      while (end < cols && hasBg[rowOff + end] && (bg[rowOff + end] & 0xffffff) === colVal) {
        end++;
      }
      if (colVal !== lastBg) {
        ctx.fillStyle = packedToCss(colVal);
        lastBg = colVal;
      }
      ctx.fillRect(ox + c * cellW, py, (end - c) * cellW + 0.35, cellH + 0.35);
      c = end;
    }
  }

  // Pass 2: foreground glyphs
  ctx.font = `500 ${Math.max(4, Math.round(cellH * 0.92))}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let lastFg = -1;
  const halfW = cellW * 0.5;
  const halfH = cellH * 0.52;
  for (let r = 0; r < rows; r++) {
    const rowOff = r * cols;
    const py = oy + r * cellH + halfH;
    for (let c = 0; c < cols; c++) {
      const i = rowOff + c;
      const cp = chars[i];
      if (cp === 32 || cp === 0) continue;
      const colVal = fg[i] & 0xffffff;
      if (colVal !== lastFg) {
        ctx.fillStyle = packedToCss(colVal);
        lastFg = colVal;
      }
      ctx.fillText(cpToStr(cp), ox + c * cellW + halfW, py);
    }
  }
}
