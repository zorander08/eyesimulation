import { Buffer } from 'node:buffer';
import { WASM_BASE64, WASM_BYTES_LEN } from '@/eye/wasmBytes';

/** Raw C-ABI surface of `uncanny-eye-wasm` used by the low-level render tests. */
export interface RawWasm {
  memory: WebAssembly.Memory;
  engine_new(seed: number): number;
  engine_free(ptr: number): void;
  engine_exec_command(ptr: number, utf8: number, len: number): number;
  engine_render_static(
    ptr: number,
    cols: number,
    rows: number,
    w: number,
    h: number,
    cw: number,
    ch: number,
    zoom: number,
    time: number,
  ): void;
  engine_pix_w(ptr: number): number;
  engine_pix_h(ptr: number): number;
  engine_pix_rgba_ptr(ptr: number): number;
  engine_cols(ptr: number): number;
  engine_rows(ptr: number): number;
  engine_chars_ptr(ptr: number): number;
  engine_fg_ptr(ptr: number): number;
  engine_set_quality_scale(ptr: number, scale: number): void;
  engine_apply_config(ptr: number, data: number, len: number): void;
  engine_telemetry_ptr(ptr: number): number;
  wasm_alloc(len: number): number;
  wasm_dealloc(ptr: number, len: number): void;
}

export const WASM_BYTES: Uint8Array = new Uint8Array(Buffer.from(WASM_BASE64, 'base64'));
export const WASM_BYTE_LENGTH = WASM_BYTES_LEN;

let modulePromise: Promise<WebAssembly.Module> | null = null;

export function compiledModule(): Promise<WebAssembly.Module> {
  if (!modulePromise) modulePromise = WebAssembly.compile(WASM_BYTES as unknown as BufferSource);
  return modulePromise;
}

/** Fresh instance with its own linear memory (isolation between test cases). */
export async function freshInstance(): Promise<RawWasm> {
  const mod = await compiledModule();
  const instance = await WebAssembly.instantiate(mod);
  return instance.exports as unknown as RawWasm;
}

export interface Scene {
  name: string;
  seed: number;
  commands: string[];
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  zoom?: number;
  time?: number;
}

export interface RenderedFrame {
  mode: 'pixel' | 'ascii';
  w: number;
  h: number;
  /** RGBA bytes for pixel frames. */
  rgba?: Uint8Array;
  /** Unicode code points + RGB foreground for ASCII frames. */
  chars?: Uint32Array;
  fg?: Uint8Array;
}

/**
 * Renders a deterministic static frame directly through the WASM ABI (no wall-clock, no rAF),
 * which is exactly what golden tests need: same seed + same commands + same time => same bytes.
 */
export async function renderScene(scene: Scene): Promise<RenderedFrame> {
  const wasm = await freshInstance();
  const enc = new TextEncoder();
  const ptr = wasm.engine_new(scene.seed);
  if (ptr === 0) throw new Error('engine_new returned a null handle');

  // Command strings are copied into a temporary region at the end of the scratch layout.
  const scratchBytes = 4096;
  const scratch = wasm.wasm_alloc(scratchBytes);
  if (scratch === 0) throw new Error('wasm_alloc failed');

  try {
    for (const command of scene.commands) {
      const bytes = enc.encode(command);
      if (bytes.byteLength > scratchBytes) throw new Error(`command too long: ${command.length}`);
      new Uint8Array(wasm.memory.buffer, scratch, bytes.byteLength).set(bytes);
      const ok = wasm.engine_exec_command(ptr, scratch, bytes.byteLength);
      if (ok === 0) throw new Error(`command rejected by engine: ${command}`);
    }

    const zoom = scene.zoom ?? 1;
    const time = scene.time ?? 0.25;
    wasm.engine_set_quality_scale(ptr, 1);
    wasm.engine_render_static(
      ptr,
      scene.cols,
      scene.rows,
      scene.cols * scene.cellW,
      scene.rows * scene.cellH,
      scene.cellW,
      scene.cellH,
      zoom,
      time,
    );

    const pw = wasm.engine_pix_w(ptr);
    const ph = wasm.engine_pix_h(ptr);
    if (pw > 0 && ph > 0) {
      const rgbaPtr = wasm.engine_pix_rgba_ptr(ptr);
      const rgba = new Uint8Array(wasm.memory.buffer, rgbaPtr, pw * ph * 4).slice();
      return { mode: 'pixel', w: pw, h: ph, rgba };
    }

    const cols = wasm.engine_cols(ptr);
    const rows = wasm.engine_rows(ptr);
    const charsPtr = wasm.engine_chars_ptr(ptr);
    const fgPtr = wasm.engine_fg_ptr(ptr);
    const chars = new Uint32Array(wasm.memory.buffer, charsPtr, cols * rows).slice();
    const fg = new Uint8Array(wasm.memory.buffer, fgPtr, cols * rows * 3).slice();
    return { mode: 'ascii', w: cols, h: rows, chars, fg };
  } finally {
    wasm.wasm_dealloc(scratch, scratchBytes);
    wasm.engine_free(ptr);
  }
}

/** Bytes that unambiguously represent a rendered frame (used for golden hashes). */
export function frameBytes(frame: RenderedFrame): Uint8Array {
  const prefix = new TextEncoder().encode(`${frame.mode}:${frame.w}x${frame.h}:`);
  const body = frame.rgba ?? frame.chars ?? new Uint8Array();
  const fg = frame.fg ?? new Uint8Array();
  const out = new Uint8Array(prefix.length + body.byteLength + fg.byteLength);
  out.set(prefix, 0);
  out.set(new Uint8Array(body.buffer, body.byteOffset, body.byteLength), prefix.length);
  out.set(fg, prefix.length + body.byteLength);
  return out;
}

/** Fraction of sampled RGB pixels that are not near-black. */
export function nonBlankRatio(frame: RenderedFrame): number {
  if (!frame.rgba) {
    const chars = frame.chars ?? new Uint32Array();
    let visible = 0;
    for (const cp of chars) if (cp !== 0 && cp !== 32) visible += 1;
    return chars.length ? visible / chars.length : 0;
  }
  const data = frame.rgba;
  let bright = 0;
  let samples = 0;
  for (let i = 0; i < data.length; i += 4 * 7) {
    samples += 1;
    if (data[i] + data[i + 1] + data[i + 2] > 30) bright += 1;
  }
  return samples ? bright / samples : 0;
}

/** Peak-signal-to-noise ratio between two RGBA frames of identical dimensions. */
export function psnrRgba(a: Uint8Array, b: Uint8Array): number {
  if (a.byteLength !== b.byteLength) return Number.NaN;
  let sum = 0;
  let channels = 0;
  for (let i = 0; i < a.byteLength; i += 4) {
    for (let c = 0; c < 3; c += 1) {
      const diff = a[i + c] - b[i + c];
      sum += diff * diff;
      channels += 1;
    }
  }
  const mse = sum / Math.max(1, channels);
  if (mse === 0) return Number.POSITIVE_INFINITY;
  return 10 * Math.log10((255 * 255) / mse);
}
