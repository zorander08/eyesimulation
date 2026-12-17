import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { WASM_BASE64, WASM_BYTES_LEN, WASM_SHA256, WASM_TARGET, WASM_VERSION } from '@/eye/wasmBytes';
import { compiledModule, freshInstance, WASM_BYTES } from './helpers/wasm';

/** Every function the UI bridge calls (see src/eye/wasmBridge.ts `WasmExports`). */
const REQUIRED_ABI = [
  'wasm_alloc', 'wasm_dealloc', 'engine_new', 'engine_free', 'engine_apply_config', 'engine_apply_anatomy_params',
  'engine_set_custom_glyphs', 'engine_set_emotion', 'engine_pulse_emotion', 'engine_notice_pointer',
  'engine_notice_typing', 'engine_look_at', 'engine_clear_gaze', 'engine_blink', 'engine_dilate', 'engine_startle',
  'engine_poke', 'engine_trigger_tear', 'engine_reboot', 'engine_skip_boot', 'engine_step', 'engine_shade',
  'engine_render_static', 'engine_render_preview', 'engine_exec_command', 'engine_export_ansi', 'engine_export_text',
  'engine_pix_w', 'engine_pix_h', 'engine_pix_rgba_ptr', 'engine_pix_ox', 'engine_pix_oy', 'engine_pix_step_x',
  'engine_pix_step_y', 'engine_cols', 'engine_rows', 'engine_ox', 'engine_oy', 'engine_chars_ptr', 'engine_fg_ptr',
  'engine_bg_rgba_ptr', 'engine_has_bg_ptr', 'engine_preview_w', 'engine_preview_h', 'engine_preview_rgba_ptr',
  'engine_telemetry_ptr', 'engine_activity_ptr', 'engine_activity_len', 'engine_ansi_ptr', 'engine_text_ptr',
  'engine_cmd_msg_ptr', 'engine_cmd_msg_len', 'engine_cmd_action_ptr', 'engine_cmd_action_len', 'engine_atlas_cp_ptr',
  'engine_atlas_alloc_alpha', 'engine_composite_ascii', 'engine_ascii_rgba_ptr', 'engine_ascii_rgba_w',
  'engine_ascii_rgba_h', 'engine_set_quality_scale', 'engine_set_preview_emotion', 'engine_clear_preview_emotion',
];

describe('embedded WASM asset', () => {
  it('is self-contained: base64 decodes to the declared length and SHA-256', () => {
    const bytes = Buffer.from(WASM_BASE64, 'base64');
    expect(bytes.byteLength).toBe(WASM_BYTES_LEN);
    expect(bytes.byteLength).toBe(WASM_BYTES.length);
    const sha = createHash('sha256').update(bytes).digest('hex');
    expect(sha).toBe(WASM_SHA256);
    expect(sha).toMatch(/^[0-9a-f]{64}$/);
    // magic "\0asm"
    expect(Array.from(WASM_BYTES.slice(0, 4))).toEqual([0x00, 0x61, 0x73, 0x6d]);
  });

  it('is built for wasm32 and matches the Rust workspace version', async () => {
    expect(WASM_TARGET).toBe('wasm32-unknown-unknown');
    expect(WASM_VERSION).toMatch(/^4\.2\.\d+$/);
    const mod = await compiledModule();
    const imports = WebAssembly.Module.imports(mod);
    expect(imports).toHaveLength(0); // zero imports: runs offline, no wasi/bindgen shims
  });

  it('exports the complete bridge ABI used by the UI plus linear memory', async () => {
    const wasm = await freshInstance();
    for (const name of REQUIRED_ABI) {
      expect(typeof (wasm as unknown as Record<string, unknown>)[name], `missing export ${name}`).toBe('function');
    }
    expect(wasm.memory).toBeInstanceOf(WebAssembly.Memory);
    const mod = await compiledModule();
    const fnCount = WebAssembly.Module.exports(mod).filter((entry) => entry.kind === 'function').length;
    expect(fnCount).toBe(REQUIRED_ABI.length);
  });

  it('allocations are 8-byte aligned and deallocation reuses the same rounded size', async () => {
    const wasm = await freshInstance();
    for (const size of [1, 7, 8, 24, 100, 1024, 4097]) {
      const ptr = wasm.wasm_alloc(size);
      expect(ptr).toBeGreaterThan(0);
      expect(ptr % 8).toBe(0);
      wasm.wasm_dealloc(ptr, size);
    }
    // zero-size allocation is a null pointer and dealloc(null) is a no-op
    expect(wasm.wasm_alloc(0)).toBe(0);
    wasm.wasm_dealloc(0, 0);
    // the engine instance is still healthy after alloc/dealloc churn
    const handle = wasm.engine_new(1);
    expect(handle).toBeGreaterThan(0);
    wasm.engine_free(handle);
  });
});
