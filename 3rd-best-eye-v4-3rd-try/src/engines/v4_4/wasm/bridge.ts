import {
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
  PUPIL_INDEX,
  RENDER_INDEX,
  SKIN_INDEX,
} from './catalog';
import { EYE_WASM_BASE64, EYE_WASM_BYTE_LENGTH } from './eyeWasmBytes';
import type { AnatomyId, ColorModeId, EmotionId, EyeConfig } from './types';

interface RawWasmExports {
  memory: WebAssembly.Memory;
  wasm_alloc(len: number): number;
  wasm_dealloc(ptr: number, len: number): void;
  engine_new(seed: number): number;
  engine_free(ptr: number): void;
  engine_set_core_u8(
    ptr: number,
    anatomy: number,
    emotion: number,
    behavior: number,
    render_mode: number,
    pixel_mode: number,
    pixel_smoothing: number,
    pixel_dither: number,
    color_mode: number,
    cell_fill: number,
    backdrop_id: number,
    iris_id: number,
    organism_id: number,
    skin_id: number,
    lash_color_id: number,
    auto_return: number,
    show_filaments: number,
    show_spores: number,
    custom_auto_sort: number,
    custom_invert: number,
    custom_contours: number,
  ): void;
  engine_set_core_f32(
    ptr: number,
    intensity: number,
    brightness: number,
    contrast: number,
    saturation: number,
    reflections: number,
    detail: number,
    light: number,
    pupil_scale: number,
    speed: number,
    blink_rate: number,
    organicity: number,
    smoothness: number,
    zoom: number,
    near_focus: number,
  ): void;
  engine_set_skin_adjust(ptr: number, hue: number, brightness: number, saturation: number, temperature: number): void;
  engine_set_pupil_reactions(
    ptr: number,
    rage_slit_strength: number,
    love_dilation_max: number,
    love_dilation_intensity: number,
    heart_enabled: number,
    heart_size: number,
    hr: number,
    hg: number,
    hb: number,
    heart_intensity: number,
    heart_glow: number,
    heart_pulse_speed: number,
    heart_pulse_amount: number,
  ): void;
  engine_set_anatomy_params(
    ptr: number,
    anatomy_u8: number,
    eye_width: number,
    eye_height: number,
    canthal_tilt: number,
    hood_depth: number,
    crease_height: number,
    iris_size: number,
    iris_oval: number,
    iris_glow: number,
    limbus_strength: number,
    lash_length: number,
    lash_density: number,
    lash_curl: number,
    eyeliner_weight: number,
    brow_visible: number,
    brow_strength: number,
    brow_arch: number,
    brow_thickness: number,
    capillaries: number,
    pupil_mode: number,
  ): void;
  engine_set_custom_glyphs(ptr: number, utf8_ptr: number, utf8_len: number, auto_sort: number, invert: number): void;
  engine_set_emotion(ptr: number, emotion: number, intensity: number): void;
  engine_snap_emotion(ptr: number, emotion: number, intensity: number): void;
  engine_set_preview_emotion(ptr: number, emotion_or_neg1: number): void;
  engine_pulse_emotion(ptr: number, emotion: number, strength: number, decay: number): void;
  engine_set_paused(ptr: number, paused: number): void;
  engine_reseed(ptr: number, seed: number): void;
  engine_reboot(ptr: number): void;
  engine_blink(ptr: number, depth: number, slow: number): void;
  engine_double_blink(ptr: number): void;
  engine_startle(ptr: number, intensity: number): void;
  engine_poke(ptr: number): void;
  engine_dilate(ptr: number, amount: number): void;
  engine_trigger_tear(ptr: number): void;
  engine_notice_pointer(ptr: number, nx: number, ny: number): void;
  engine_notice_typing(ptr: number, len: number): void;
  engine_look_at(ptr: number, yaw: number, pitch: number, duration: number, pin: number): void;
  engine_clear_gaze(ptr: number): void;
  engine_step(ptr: number, dt: number): number;
  engine_render(ptr: number, cols: number, rows: number, w: number, h: number, cell_w: number, cell_h: number, zoom: number): void;
  engine_render_static(
    ptr: number,
    cols: number,
    rows: number,
    w: number,
    h: number,
    cell_w: number,
    cell_h: number,
    zoom: number,
    emotion_or_neg1: number,
  ): void;
  engine_rgba_ptr(ptr: number): number;
  engine_rgba_len(ptr: number): number;
  engine_pix_w(ptr: number): number;
  engine_pix_h(ptr: number): number;
  engine_cols(ptr: number): number;
  engine_rows(ptr: number): number;
  engine_last_is_pixel(ptr: number): number;
  engine_chars_ptr(ptr: number): number;
  engine_fg_ptr(ptr: number): number;
  engine_bg_ptr(ptr: number): number;
  engine_has_bg_ptr(ptr: number): number;
  engine_frame_meta_ptr(ptr: number): number;
  engine_tel_f32_ptr(ptr: number): number;
  engine_tel_u32_ptr(ptr: number): number;
  engine_export_text(ptr: number): number;
  engine_export_ansi(ptr: number, color_mode: number): number;
  engine_export_diff_ansi(ptr: number, color_mode: number): number;
  engine_pupil_shape_label(ptr: number): number;
  engine_export_ptr(ptr: number): number;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

let wasmPromise: Promise<RawWasmExports> | null = null;
let cachedExports: RawWasmExports | null = null;

function decodeBase64(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function loadEyeWasm(): Promise<RawWasmExports> {
  if (cachedExports) return Promise.resolve(cachedExports);
  if (!wasmPromise) {
    wasmPromise = (async () => {
      const bytes = decodeBase64(EYE_WASM_BASE64);
      const result = await WebAssembly.instantiate(bytes, {});
      cachedExports = result.instance.exports as unknown as RawWasmExports;
      return cachedExports;
    })();
  }
  return wasmPromise;
}

export function getWasmByteLength(): number {
  return EYE_WASM_BYTE_LENGTH;
}

export interface RawTelemetry {
  yaw: number;
  pitch: number;
  pupilMm: number;
  lid: number;
  rageWeight: number;
  loveWeight: number;
  heartWeight: number;
  tearPool: number;
  activityCode: number;
  blinkCount: number;
  saccadeCount: number;
  outCols: number;
  outRows: number;
  pupilShape: string;
}

/** Thin handle owning a Rust `WasmEngine` instance inside WASM linear memory. */
export class WasmEyeHandle {
  private ptr: number;
  private lastGlyphKey = '';

  constructor(
    private readonly ex: RawWasmExports,
    seed: number,
  ) {
    this.ptr = ex.engine_new(seed >>> 0);
  }

  dispose() {
    if (this.ptr !== 0) {
      this.ex.engine_free(this.ptr);
      this.ptr = 0;
    }
  }

  syncConfig(cfg: EyeConfig, nearFocus = 0) {
    const ex = this.ex;
    const p = this.ptr;
    ex.engine_set_core_u8(
      p,
      ANATOMY_INDEX[cfg.anatomy],
      EMOTION_INDEX[cfg.emotion],
      BEHAVIOR_INDEX[cfg.behavior],
      RENDER_INDEX[cfg.renderMode],
      cfg.pixelMode === 'hd' ? 1 : 0,
      cfg.pixelSmoothing ? 1 : 0,
      cfg.pixelDither ? 1 : 0,
      COLOR_INDEX[cfg.colorMode],
      FILL_INDEX[cfg.cellFill],
      BACKDROP_INDEX[cfg.backdrop],
      IRIS_INDEX[cfg.iris],
      ORGANISM_INDEX[cfg.organism],
      SKIN_INDEX[cfg.skin],
      LASH_INDEX[cfg.lashColor],
      cfg.autoReturn ? 1 : 0,
      cfg.showFilaments ? 1 : 0,
      cfg.showSpores ? 1 : 0,
      cfg.customGlyphsAutoSort ? 1 : 0,
      cfg.customGlyphsInvert ? 1 : 0,
      cfg.customGlyphsContours ? 1 : 0,
    );
    ex.engine_set_core_f32(
      p,
      cfg.intensity,
      cfg.brightness,
      cfg.contrast,
      cfg.saturation,
      cfg.reflections,
      cfg.detail,
      cfg.light,
      cfg.pupilScale,
      cfg.speed,
      cfg.blinkRate,
      cfg.organicity,
      cfg.smoothness,
      cfg.zoom,
      nearFocus,
    );
    ex.engine_set_skin_adjust(p, cfg.skinAdjust.hue, cfg.skinAdjust.brightness, cfg.skinAdjust.saturation, cfg.skinAdjust.temperature);
    const pr = cfg.pupilReactions;
    const [hr, hg, hb] = hexToRgb(pr.heartColor);
    ex.engine_set_pupil_reactions(
      p,
      pr.rageSlitStrength,
      pr.loveDilationMax,
      pr.loveDilationIntensity,
      pr.heartEnabled ? 1 : 0,
      pr.heartSize,
      hr,
      hg,
      hb,
      pr.heartIntensity,
      pr.heartGlow,
      pr.heartPulseSpeed,
      pr.heartPulseAmount,
    );
    for (const aid of ['entity', 'masculine', 'feminine'] as AnatomyId[]) {
      const ap = cfg.anatomyParams[aid];
      ex.engine_set_anatomy_params(
        p,
        ANATOMY_INDEX[aid],
        ap.eyeWidth,
        ap.eyeHeight,
        ap.canthalTilt,
        ap.hoodDepth,
        ap.creaseHeight,
        ap.irisSize,
        ap.irisOval,
        ap.irisGlow,
        ap.limbusStrength,
        ap.lashLength,
        ap.lashDensity,
        ap.lashCurl,
        ap.eyelinerWeight,
        ap.browVisible ? 1 : 0,
        ap.browStrength,
        ap.browArch,
        ap.browThickness,
        ap.capillaries,
        PUPIL_INDEX[ap.pupilMode],
      );
    }
    const gKey = `${cfg.customGlyphsAutoSort ? 1 : 0}|${cfg.customGlyphsInvert ? 1 : 0}|${cfg.customGlyphs}`;
    if (gKey !== this.lastGlyphKey) {
      this.lastGlyphKey = gKey;
      const encoded = textEncoder.encode(cfg.customGlyphs);
      const bufPtr = ex.wasm_alloc(encoded.length);
      if (bufPtr !== 0) {
        new Uint8Array(ex.memory.buffer, bufPtr, encoded.length).set(encoded);
        ex.engine_set_custom_glyphs(
          p,
          bufPtr,
          encoded.length,
          cfg.customGlyphsAutoSort ? 1 : 0,
          cfg.customGlyphsInvert ? 1 : 0,
        );
        ex.wasm_dealloc(bufPtr, encoded.length);
      }
    }
  }

  setEmotion(emotion: EmotionId, intensity = -1) {
    this.ex.engine_set_emotion(this.ptr, EMOTION_INDEX[emotion], intensity);
  }
  snapEmotion(emotion: EmotionId, intensity: number) {
    this.ex.engine_snap_emotion(this.ptr, EMOTION_INDEX[emotion], intensity);
  }
  setPreviewEmotion(emotion: EmotionId | null) {
    this.ex.engine_set_preview_emotion(this.ptr, emotion ? EMOTION_INDEX[emotion] : -1);
  }
  pulseEmotion(emotion: EmotionId, strength: number, decay: number) {
    this.ex.engine_pulse_emotion(this.ptr, EMOTION_INDEX[emotion], strength, decay);
  }
  setPaused(paused: boolean) {
    this.ex.engine_set_paused(this.ptr, paused ? 1 : 0);
  }
  reseed(seed: number) {
    this.ex.engine_reseed(this.ptr, seed >>> 0);
  }
  reboot() {
    this.ex.engine_reboot(this.ptr);
  }
  blink(depth = 1, slow = 1) {
    this.ex.engine_blink(this.ptr, depth, slow);
  }
  doubleBlink() {
    this.ex.engine_double_blink(this.ptr);
  }
  startle(intensity = 1) {
    this.ex.engine_startle(this.ptr, intensity);
  }
  poke() {
    this.ex.engine_poke(this.ptr);
  }
  dilate(amount = 0.25) {
    this.ex.engine_dilate(this.ptr, amount);
  }
  triggerTear() {
    this.ex.engine_trigger_tear(this.ptr);
  }
  noticePointer(nx: number, ny: number) {
    this.ex.engine_notice_pointer(this.ptr, nx, ny);
  }
  noticeTyping(len: number) {
    this.ex.engine_notice_typing(this.ptr, len);
  }
  lookAt(yaw: number, pitch: number, duration = 2.4, pin = false) {
    this.ex.engine_look_at(this.ptr, yaw, pitch, duration, pin ? 1 : 0);
  }
  clearGaze() {
    this.ex.engine_clear_gaze(this.ptr);
  }

  step(dt: number): boolean {
    return this.ex.engine_step(this.ptr, dt) !== 0;
  }

  render(cols: number, rows: number, w: number, h: number, cellW: number, cellH: number, zoom: number) {
    this.ex.engine_render(this.ptr, cols, rows, w, h, cellW, cellH, zoom);
  }

  renderStatic(
    cols: number,
    rows: number,
    w: number,
    h: number,
    cellW: number,
    cellH: number,
    zoom: number,
    emotion: EmotionId | null = null,
  ) {
    this.ex.engine_render_static(this.ptr, cols, rows, w, h, cellW, cellH, zoom, emotion ? EMOTION_INDEX[emotion] : -1);
  }

  get lastIsPixel(): boolean {
    return this.ex.engine_last_is_pixel(this.ptr) !== 0;
  }
  get pixW(): number {
    return this.ex.engine_pix_w(this.ptr);
  }
  get pixH(): number {
    return this.ex.engine_pix_h(this.ptr);
  }
  get cols(): number {
    return this.ex.engine_cols(this.ptr);
  }
  get rows(): number {
    return this.ex.engine_rows(this.ptr);
  }

  getRgbaView(): Uint8ClampedArray {
    const ptr = this.ex.engine_rgba_ptr(this.ptr);
    const len = this.ex.engine_rgba_len(this.ptr);
    return new Uint8ClampedArray(this.ex.memory.buffer, ptr, len);
  }

  getAsciiViews() {
    const n = this.cols * this.rows;
    const buf = this.ex.memory.buffer;
    return {
      chars: new Uint32Array(buf, this.ex.engine_chars_ptr(this.ptr), n),
      fg: new Uint8Array(buf, this.ex.engine_fg_ptr(this.ptr), n * 3),
      bg: new Uint8Array(buf, this.ex.engine_bg_ptr(this.ptr), n * 3),
      hasBg: new Uint8Array(buf, this.ex.engine_has_bg_ptr(this.ptr), n),
    };
  }

  getFrameMeta() {
    const f = new Float32Array(this.ex.memory.buffer, this.ex.engine_frame_meta_ptr(this.ptr), 7);
    return { scale: f[0], cx: f[1], cy: f[2], ox: f[3], oy: f[4], stepX: f[5], stepY: f[6] };
  }

  readTelemetry(): RawTelemetry {
    const f = new Float32Array(this.ex.memory.buffer, this.ex.engine_tel_f32_ptr(this.ptr), 8);
    const u = new Uint32Array(this.ex.memory.buffer, this.ex.engine_tel_u32_ptr(this.ptr), 5);
    const len = this.ex.engine_pupil_shape_label(this.ptr);
    const ptr = this.ex.engine_export_ptr(this.ptr);
    const pupilShape = textDecoder.decode(new Uint8Array(this.ex.memory.buffer, ptr, len));
    return {
      yaw: f[0],
      pitch: f[1],
      pupilMm: f[2],
      lid: f[3],
      rageWeight: f[4],
      loveWeight: f[5],
      heartWeight: f[6],
      tearPool: f[7],
      activityCode: u[0],
      blinkCount: u[1],
      saccadeCount: u[2],
      outCols: u[3],
      outRows: u[4],
      pupilShape,
    };
  }

  private readExport(len: number): string {
    if (len <= 0) return '';
    const ptr = this.ex.engine_export_ptr(this.ptr);
    return textDecoder.decode(new Uint8Array(this.ex.memory.buffer, ptr, len));
  }

  exportText(): string {
    return this.readExport(this.ex.engine_export_text(this.ptr));
  }
  exportANSI(mode: ColorModeId): string {
    return this.readExport(this.ex.engine_export_ansi(this.ptr, COLOR_INDEX[mode]));
  }
  exportDiffANSI(mode: ColorModeId): string {
    return this.readExport(this.ex.engine_export_diff_ansi(this.ptr, COLOR_INDEX[mode]));
  }
}
