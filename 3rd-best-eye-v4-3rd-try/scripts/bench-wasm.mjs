#!/usr/bin/env node
// Real, reproducible WASM benchmarks for UNCANNY EYE.
//
// Renders deterministic static frames through the embedded Rust/WASM ABI in Node (V8) and reports
// avg / p50 / p95 per frame, theoretical renderer FPS = 1000 / avg, ns per pixel and WASM memory.
// Optionally compares against a baseline WASM with the same 63-function ABI and computes PSNR
// between the last rendered pixel frames of each scenario.
//
// Usage:
//   npm run bench:wasm
//   node scripts/bench-wasm.mjs --frames 150 --out benchmarks/wasm.json
//   node scripts/bench-wasm.mjs --baseline path/to/previous/uncanny_eye_wasm.wasm
//
// The baseline is never bundled or shipped: it is an optional local comparison artifact.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

// ------------------------------------------------------------------ CLI
const args = process.argv.slice(2);
function arg(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
}
const FRAMES = Number(arg('--frames', process.env.BENCH_FRAMES || 150));
const OUT = arg('--out', process.env.BENCH_OUT || '');
const BASELINE = arg('--baseline', process.env.BENCH_BASELINE || '');
if (!Number.isInteger(FRAMES) || FRAMES < 5) {
  console.error('bench: --frames must be an integer >= 5');
  process.exit(2);
}

// ------------------------------------------------------------------ embedded module
function readEmbedded() {
  const generatedPath = join(root, 'src', 'eye', 'wasmBytes.ts');
  const text = readFileSync(generatedPath, 'utf8');
  const base64 = /export const WASM_BASE64 =\s*\n?\s*"([A-Za-z0-9+/=]+)";/.exec(text)?.[1];
  const version = /export const WASM_VERSION = "([^"]+)";/.exec(text)?.[1];
  const sha256 = /export const WASM_SHA256 = "([0-9a-f]{64})";/.exec(text)?.[1];
  if (!base64) throw new Error('src/eye/wasmBytes.ts is missing WASM_BASE64 — run `npm run wasm:build`');
  const bytes = Buffer.from(base64, 'base64');
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== sha256) throw new Error('embedded WASM SHA-256 mismatch — run `npm run wasm:build`');
  return { bytes, version, sha256, label: `embedded uncanny-eye-wasm v${version}` };
}

const ENGINE = readEmbedded();
let BASELINE_MODULE = null;
if (BASELINE) {
  const path = resolve(BASELINE);
  if (!existsSync(path)) {
    console.error(`bench: baseline wasm not found at ${path}`);
    process.exit(2);
  }
  const bytes = readFileSync(path);
  BASELINE_MODULE = {
    bytes,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    label: `baseline ${path}`,
  };
  try {
    BASELINE_MODULE.module = await WebAssembly.compile(bytes);
  } catch (error) {
    console.error(`bench: baseline is not a valid WebAssembly module: ${error}`);
    process.exit(2);
  }
}
// ------------------------------------------------------------------ scenarios
// `cols × rows` are cell-grid dimensions; the pixel buffer size is reported as measured.
const SCENARIOS = [
  {
    name: 'entity_ascii_160x52',
    cols: 160, rows: 52, cellW: 6, cellH: 12,
    commands: ['anatomy entity', 'emotion neutral', 'style extended', 'color truecolor', 'fill veil'],
  },
  {
    name: 'masculine_ascii_160x52',
    cols: 160, rows: 52, cellW: 6, cellH: 12,
    commands: ['anatomy masculine', 'emotion neutral', 'style ascii', 'color truecolor', 'fill veil'],
  },
  {
    name: 'feminine_ascii_160x52',
    cols: 160, rows: 52, cellW: 6, cellH: 12,
    commands: ['anatomy feminine', 'emotion neutral', 'style dense', 'color truecolor', 'fill veil'],
  },
  {
    name: 'feminine_ascii_200x65_heart',
    cols: 200, rows: 65, cellW: 6, cellH: 12,
    commands: ['anatomy feminine', 'emotion strongly-in-love 1.0', 'style extended', 'color truecolor', 'heart on', 'heart size 0.62'],
  },
  {
    name: 'masculine_pixel_640x360',
    cols: 160, rows: 45, cellW: 4, cellH: 8,
    commands: ['anatomy masculine', 'emotion neutral', 'style pixel', 'pixel halfblock', 'color truecolor'],
  },
  {
    name: 'feminine_pixel_640x360_rage',
    cols: 160, rows: 45, cellW: 4, cellH: 8,
    commands: ['anatomy feminine', 'emotion rage 1.0', 'style pixel', 'pixel halfblock', 'color truecolor', 'pupil slit'],
  },
  {
    name: 'feminine_pixel_640x360_heart',
    cols: 160, rows: 45, cellW: 4, cellH: 8,
    commands: ['anatomy feminine', 'emotion strongly-in-love 1.0', 'style pixel', 'pixel halfblock', 'color truecolor', 'heart on', 'heart size 0.62'],
  },
  {
    name: 'entity_pixel_640x360_hunt',
    cols: 160, rows: 45, cellW: 4, cellH: 8,
    commands: ['anatomy entity', 'emotion hunt 1.0', 'style pixel', 'pixel halfblock', 'color truecolor', 'pupil slit'],
  },
  {
    name: 'feminine_pixel_960x520',
    cols: 240, rows: 65, cellW: 4, cellH: 8,
    commands: ['anatomy feminine', 'emotion neutral', 'style pixel', 'pixel halfblock', 'color truecolor'],
  },
  {
    name: 'entity_pixel_640x360_hd',
    cols: 160, rows: 45, cellW: 4, cellH: 8,
    commands: ['anatomy entity', 'emotion neutral', 'style pixel', 'pixel hd', 'color truecolor'],
  },
];

// ------------------------------------------------------------------ harness
const encoder = new TextEncoder();

async function instantiate(bytes) {
  const module = await WebAssembly.compile(bytes);
  const instance = await WebAssembly.instantiate(module);
  return instance.exports;
}

function renderScene(exports, scenario, frames) {
  const mem = () => exports.memory.buffer;
  const ptr = exports.engine_new(1977);
  if (!ptr) throw new Error('engine_new returned 0');
  const SCRATCH = 4096;
  const scratch = exports.wasm_alloc(SCRATCH);
  if (!scratch) throw new Error('wasm_alloc returned 0');

  try {
    for (const command of scenario.commands) {
      const bytes = encoder.encode(command);
      new Uint8Array(mem(), scratch, bytes.byteLength).set(bytes);
      const ok = exports.engine_exec_command(ptr, scratch, bytes.byteLength);
      if (!ok) throw new Error(`command rejected: ${command}`);
    }
    const view = { w: scenario.cols * scenario.cellW, h: scenario.rows * scenario.cellH, zoom: 1 };
    const render = (time) =>
      exports.engine_render_static(ptr, scenario.cols, scenario.rows, view.w, view.h, scenario.cellW, scenario.cellH, view.zoom, time);

    // Warm-up (JIT, lazy buffers)
    for (let i = 0; i < 10; i += 1) render(0.25 + i * 0.0055);

    const samples = new Float64Array(frames);
    const frameTimes = [];
    for (let i = 0; i < frames; i += 1) {
      const t0 = performance.now();
      render(0.25 + i * 0.0055);
      const ms = performance.now() - t0;
      samples[i] = ms;
      frameTimes.push(ms);
    }

    let w;
    let h;
    let pixels = null;
    // After the first render a fresh engine has either a pixel frame or an ASCII glyph grid.
    const isPixel = exports.engine_pix_w(ptr) > 0 && exports.engine_pix_h(ptr) > 0;
    if (isPixel) {
      w = exports.engine_pix_w(ptr);
      h = exports.engine_pix_h(ptr);
      const p = exports.engine_pix_rgba_ptr(ptr);
      pixels = new Uint8Array(mem(), p, w * h * 4).slice();
    } else {
      const cols = exports.engine_cols(ptr);
      const rows = exports.engine_rows(ptr);
      w = cols;
      h = rows;
      const cp = exports.engine_chars_ptr(ptr);
      const fp = exports.engine_fg_ptr(ptr);
      const chars = new Uint8Array(mem(), cp, cols * rows * 4).slice();
      const fg = new Uint8Array(mem(), fp, cols * rows * 3).slice();
      pixels = { chars, fg };
    }
    const sorted = Float64Array.from(samples).sort();
    const avg = samples.reduce((a, b) => a + b, 0) / frames;
    const pick = (q) => sorted[Math.min(frames - 1, Math.max(0, Math.round((frames - 1) * q)))];
    const stat = {
      avgMs: +avg.toFixed(3),
      p50Ms: +pick(0.5).toFixed(3),
      p95Ms: +pick(0.95).toFixed(3),
      minMs: +sorted[0].toFixed(3),
      maxMs: +sorted[frames - 1].toFixed(3),
      rendererFps: +(1000 / avg).toFixed(1),
      nsPerPixel: isPixel && w * h > 0 ? +((avg * 1e6) / (w * h)).toFixed(2) : null,
      wasmMemoryMb: +(mem().byteLength / (1024 * 1024)).toFixed(2),
    };
    return { w, h, mode: isPixel ? 'pixel' : 'ascii', pixels, stat };
  } finally {
    exports.wasm_dealloc(scratch, SCRATCH);
    exports.engine_free(ptr);
  }
}

/** PSNR over the visible channels of two comparable frames (RGBA pixel frames only). */
function psnr(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array)) return null;
  if (a.byteLength !== b.byteLength) return null;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < a.byteLength; i += 4) {
    for (let c = 0; c < 3; c += 1) {
      const d = a[i + c] - b[i + c];
      sum += d * d;
      n += 1;
    }
  }
  const mse = sum / Math.max(1, n);
  if (mse === 0) return 'inf';
  return +(10 * Math.log10((255 * 255) / mse)).toFixed(2);
}

// ------------------------------------------------------------------ run
const embedded = await instantiate(ENGINE.bytes);
const baseline = BASELINE_MODULE ? await instantiate(BASELINE_MODULE.bytes) : null;

console.log(`UNCANNY EYE WASM benchmark · engine v${ENGINE.version} · ${FRAMES} frames/scenario · Node ${process.version}`);
if (BASELINE_MODULE) console.log(`Baseline: ${BASELINE_MODULE.label} (sha256 ${BASELINE_MODULE.sha256.slice(0, 12)}…)`);

const scenarios = [];
for (const scenario of SCENARIOS) {
  const after = renderScene(embedded, scenario, FRAMES);
  // Measure the baseline with the same warm-up + frame count for an apples-to-apples comparison.
  const before = baseline ? renderScene(baseline, scenario, FRAMES) : null;
  const isPixel = after.mode === 'pixel';
  const comparable = before && before.mode === after.mode && before.w === after.w && before.h === after.h;
  const psnrDb = comparable ? psnr(after.pixels, before.pixels) : null;
  const row = {
    name: scenario.name,
    grid: `${scenario.cols}×${scenario.rows}`,
    mode: after.mode,
    measuredW: after.w,
    measuredH: after.h,
    commands: scenario.commands,
    after: after.stat,
    before: before ? before.stat : null,
    psnrDb,
  };
  scenarios.push(row);
  const b = before ? ` before avg=${before.stat.avgMs} ms p95=${before.stat.p95Ms} ms fps=${before.stat.rendererFps}` : '';
  const p = psnrDb === null ? '' : ` PSNR=${psnrDb} dB`;
  console.log(
    `${scenario.name.padEnd(30)} ${String(after.stat.avgMs).padStart(7)} ms avg  p50=${String(after.stat.p50Ms).padStart(6)}  p95=${String(after.stat.p95Ms).padStart(6)}  ${String(after.stat.rendererFps).padStart(6)} FPS  ${after.w}×${after.h}${b}${p}`,
  );
}

const result = {
  generatedAt: new Date().toISOString(),
  node: process.version,
  engine: { version: ENGINE.version, sha256: ENGINE.sha256, bytes: ENGINE.bytes.byteLength },
  baseline: BASELINE_MODULE
    ? { label: BASELINE_MODULE.label, sha256: BASELINE_MODULE.sha256, bytes: BASELINE_MODULE.bytes.byteLength }
    : null,
  method: {
    framesPerScenario: FRAMES,
    warmupFrames: 10,
    timing: 'performance.now() around engine_render_static(); one static frame per sample; no Canvas2D blit',
    timeStep: 'simulation time advances 5.5 ms per measured frame',
    psnr: 'PSNR (dB) over RGB channels of the last rendered pixel frame vs the optional baseline; "inf" means identical frames',
  },
  scenarios,
};

if (OUT) {
  const outPath = resolve(OUT);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  console.log(`\nJSON written to ${outPath}`);
}
