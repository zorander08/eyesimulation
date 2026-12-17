#!/usr/bin/env node
// Verify the embedded WASM module that the UI actually imports:
//   1. base64 decodes to exactly WASM_BYTES_LEN bytes;
//   2. SHA-256 matches WASM_SHA256;
//   3. every ABI export used by src/eye/wasmBridge.ts is present;
//   4. if rust/target/.../uncanny_eye_wasm.wasm exists, it is no newer/different than the
//      embedded artifact (catches stale wasm when Rust changed without `npm run wasm:build`).
// Usage: npm run wasm:verify        (no Rust toolchain required)

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const generatedPath = join(root, 'src', 'eye', 'wasmBytes.ts');

const REQUIRED_EXPORTS = [
  'wasm_alloc', 'wasm_dealloc',
  'engine_new', 'engine_free', 'engine_apply_config', 'engine_apply_anatomy_params',
  'engine_set_custom_glyphs', 'engine_set_emotion', 'engine_pulse_emotion',
  'engine_notice_pointer', 'engine_notice_typing', 'engine_look_at', 'engine_clear_gaze',
  'engine_blink', 'engine_dilate', 'engine_startle', 'engine_poke', 'engine_trigger_tear',
  'engine_reboot', 'engine_skip_boot', 'engine_step', 'engine_shade', 'engine_render_static',
  'engine_render_preview', 'engine_exec_command', 'engine_export_ansi', 'engine_export_text',
  'engine_pix_w', 'engine_pix_h', 'engine_pix_rgba_ptr', 'engine_pix_ox', 'engine_pix_oy',
  'engine_pix_step_x', 'engine_pix_step_y', 'engine_cols', 'engine_rows', 'engine_ox',
  'engine_oy', 'engine_chars_ptr', 'engine_fg_ptr', 'engine_bg_rgba_ptr', 'engine_has_bg_ptr',
  'engine_preview_w', 'engine_preview_h', 'engine_preview_rgba_ptr', 'engine_telemetry_ptr',
  'engine_activity_ptr', 'engine_activity_len', 'engine_ansi_ptr', 'engine_text_ptr',
  'engine_cmd_msg_ptr', 'engine_cmd_msg_len', 'engine_cmd_action_ptr', 'engine_cmd_action_len',
  'engine_atlas_cp_ptr', 'engine_atlas_alloc_alpha', 'engine_composite_ascii',
  'engine_ascii_rgba_ptr', 'engine_ascii_rgba_w', 'engine_ascii_rgba_h',
  'engine_set_quality_scale', 'engine_set_preview_emotion', 'engine_clear_preview_emotion',
];

function fail(message) {
  console.error(`[wasm:verify] FAIL: ${message}`);
  process.exit(1);
}

if (!existsSync(generatedPath)) fail('src/eye/wasmBytes.ts is missing — run `npm run wasm:build`');
const generated = readFileSync(generatedPath, 'utf8');
const base64 = /export const WASM_BASE64 =\s*\n?\s*"([A-Za-z0-9+/=]+)";/.exec(generated)?.[1];
const expectedLen = Number(/export const WASM_BYTES_LEN = (\d+);/.exec(generated)?.[1]);
const expectedSha = /export const WASM_SHA256 = "([0-9a-f]{64})";/.exec(generated)?.[1];
const version = /export const WASM_VERSION = "([^"]+)";/.exec(generated)?.[1];
const target = /export const WASM_TARGET = "([^"]+)";/.exec(generated)?.[1] || 'wasm32-unknown-unknown';
if (!base64 || !Number.isFinite(expectedLen) || !expectedSha) fail('wasmBytes.ts metadata could not be parsed');

const bytes = Buffer.from(base64, 'base64');
if (bytes.length !== expectedLen) fail(`decoded length ${bytes.length} != WASM_BYTES_LEN ${expectedLen}`);
const actualSha = createHash('sha256').update(bytes).digest('hex');
if (actualSha !== expectedSha) fail(`embedded SHA-256 ${actualSha} != WASM_SHA256 ${expectedSha}`);
if (bytes.length < 8 || bytes[0] !== 0x00 || bytes[1] !== 0x61 || bytes[2] !== 0x73 || bytes[3] !== 0x6d) {
  fail('embedded blob is not a WebAssembly module (missing \\0asm magic)');
}

let mod;
try {
  mod = await WebAssembly.compile(bytes);
} catch (error) {
  fail(`WebAssembly.compile failed: ${error}`);
}
const exports = WebAssembly.Module.exports(mod);
const functions = new Set(exports.filter((e) => e.kind === 'function').map((e) => e.name));
const missing = REQUIRED_EXPORTS.filter((name) => !functions.has(name));
if (missing.length) fail(`missing ABI exports: ${missing.join(', ')}`);
if (!exports.some((e) => e.name === 'memory' && e.kind === 'memory')) fail('missing exported linear memory');

// Check the Rust lockfile/workspace version is in sync when the manifest is present.
const manifest = readFileSync(join(root, 'rust', 'Cargo.toml'), 'utf8');
const manifestVersion = /\[workspace\.package\][\s\S]*?version\s*=\s*"([^"]+)"/.exec(manifest)?.[1];
if (manifestVersion && version && manifestVersion !== version) {
  fail(`WASM_VERSION ${version} != rust/Cargo.toml version ${manifestVersion} (rebuild wasm)`);
}

// Optional staleness check: the compiled artifact must equal the embedded blob.
const cargoTargetDir = process.env.CARGO_TARGET_DIR
  ? resolve(process.cwd(), process.env.CARGO_TARGET_DIR)
  : join(root, 'rust', 'target');
const builtPath = join(cargoTargetDir, target, 'release', 'uncanny_eye_wasm.wasm');
let stale = false;
if (existsSync(builtPath)) {
  const built = readFileSync(builtPath);
  const builtSha = createHash('sha256').update(built).digest('hex');
  if (builtSha !== expectedSha) stale = true;
}

if (stale) {
  fail('rust/target wasm differs from the embedded src/eye/wasmBytes.ts — run `npm run wasm:build`');
}

console.log(`[wasm:verify] OK — v${version}, ${(bytes.length / 1024).toFixed(1)} KiB, sha256 ${actualSha.slice(0, 12)}…`);
console.log(`[wasm:verify] exports: ${functions.size} functions (${REQUIRED_EXPORTS.length} required), memory + all ABI symbols present`);
console.log(`[wasm:verify] source freshness: ${existsSync(builtPath) ? 'embedded blob matches rust/target artifact' : 'no rust/target artifact present; skipped staleness comparison'}`);
