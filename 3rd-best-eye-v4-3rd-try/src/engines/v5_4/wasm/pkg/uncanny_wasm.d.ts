/* tslint:disable */
/* eslint-disable */

export class WasmEyeEngine {
    free(): void;
    [Symbol.dispose](): void;
    apply_preset(id: string): boolean;
    ascii_bg_rgba_len(): number;
    ascii_bg_rgba_ptr(): number;
    ascii_chars_len(): number;
    ascii_chars_ptr(): number;
    ascii_fg_rgb_len(): number;
    ascii_fg_rgb_ptr(): number;
    blink(depth: number, slow: number, double: boolean): void;
    clear_gaze(): void;
    clear_preview(): void;
    cols(): number;
    dilate(amount: number): void;
    execute_command_json(cmd: string): string;
    export_ansi(mode?: string | null): string;
    export_text(): string;
    get_config_json(): string;
    static get_default_config_json(): string;
    get_telemetry_json(): string;
    last_is_pixel(): boolean;
    look_at(yaw: number, pitch: number, duration: number, pin: boolean): void;
    constructor(initial_config_json?: string | null, seed?: number | null);
    notice_pointer(nx: number, ny: number): void;
    notice_typing(len: number): void;
    ox(): number;
    oy(): number;
    pix_h(): number;
    pix_ox(): number;
    pix_oy(): number;
    pix_step_x(): number;
    pix_step_y(): number;
    pix_w(): number;
    pixel_rgba_len(): number;
    pixel_rgba_ptr(): number;
    poke(): void;
    pulse_emotion(name: string, strength: number, decay_sec: number): void;
    reboot(): void;
    record_stats(fps: number, frame_ms: number): void;
    /**
     * Renders a static steady-state thumbnail for a supplied JSON config (without disturbing live animation).
     */
    render_thumbnail(config_json: string, w: number, h: number, is_pixel: boolean): boolean;
    reset(): void;
    reset_anatomy(name: string): void;
    rows(): number;
    set_anatomy(name: string, sync_look?: boolean | null): boolean;
    set_behavior(name: string): boolean;
    set_config_json(json: string): boolean;
    set_emotion(name: string, intensity?: number | null): boolean;
    set_near_focus(v: number): void;
    set_paused(paused: boolean): void;
    set_preview_json(emotion?: string | null, iris?: string | null, skin?: string | null, color_mode?: string | null, render_mode?: string | null): void;
    set_render_mode(name: string): boolean;
    set_target(nx: number, ny: number, duration: number, pin: boolean): void;
    snap_steady(): void;
    startle(intensity: number): void;
    /**
     * Single-call simulation step + shading pass (minimizes JS/WASM boundary overhead).
     */
    step_and_render(dt: number, cols: number, rows: number, w: number, h: number, cell_w: number, cell_h: number, zoom: number): void;
    toggle_pixel_mode(force?: boolean | null): void;
    trigger_tear(): void;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_wasmeyeengine_free: (a: number, b: number) => void;
    readonly wasmeyeengine_apply_preset: (a: number, b: number, c: number) => number;
    readonly wasmeyeengine_ascii_bg_rgba_len: (a: number) => number;
    readonly wasmeyeengine_ascii_bg_rgba_ptr: (a: number) => number;
    readonly wasmeyeengine_ascii_chars_len: (a: number) => number;
    readonly wasmeyeengine_ascii_chars_ptr: (a: number) => number;
    readonly wasmeyeengine_ascii_fg_rgb_len: (a: number) => number;
    readonly wasmeyeengine_ascii_fg_rgb_ptr: (a: number) => number;
    readonly wasmeyeengine_blink: (a: number, b: number, c: number, d: number) => void;
    readonly wasmeyeengine_clear_gaze: (a: number) => void;
    readonly wasmeyeengine_clear_preview: (a: number) => void;
    readonly wasmeyeengine_cols: (a: number) => number;
    readonly wasmeyeengine_dilate: (a: number, b: number) => void;
    readonly wasmeyeengine_execute_command_json: (a: number, b: number, c: number, d: number) => void;
    readonly wasmeyeengine_export_ansi: (a: number, b: number, c: number, d: number) => void;
    readonly wasmeyeengine_export_text: (a: number, b: number) => void;
    readonly wasmeyeengine_get_config_json: (a: number, b: number) => void;
    readonly wasmeyeengine_get_default_config_json: (a: number) => void;
    readonly wasmeyeengine_get_telemetry_json: (a: number, b: number) => void;
    readonly wasmeyeengine_last_is_pixel: (a: number) => number;
    readonly wasmeyeengine_look_at: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly wasmeyeengine_new: (a: number, b: number, c: number) => number;
    readonly wasmeyeengine_notice_pointer: (a: number, b: number, c: number) => void;
    readonly wasmeyeengine_notice_typing: (a: number, b: number) => void;
    readonly wasmeyeengine_ox: (a: number) => number;
    readonly wasmeyeengine_oy: (a: number) => number;
    readonly wasmeyeengine_pix_h: (a: number) => number;
    readonly wasmeyeengine_pix_ox: (a: number) => number;
    readonly wasmeyeengine_pix_oy: (a: number) => number;
    readonly wasmeyeengine_pix_step_x: (a: number) => number;
    readonly wasmeyeengine_pix_step_y: (a: number) => number;
    readonly wasmeyeengine_pix_w: (a: number) => number;
    readonly wasmeyeengine_pixel_rgba_len: (a: number) => number;
    readonly wasmeyeengine_pixel_rgba_ptr: (a: number) => number;
    readonly wasmeyeengine_poke: (a: number) => void;
    readonly wasmeyeengine_pulse_emotion: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly wasmeyeengine_reboot: (a: number) => void;
    readonly wasmeyeengine_record_stats: (a: number, b: number, c: number) => void;
    readonly wasmeyeengine_render_thumbnail: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly wasmeyeengine_reset: (a: number) => void;
    readonly wasmeyeengine_reset_anatomy: (a: number, b: number, c: number) => void;
    readonly wasmeyeengine_rows: (a: number) => number;
    readonly wasmeyeengine_set_anatomy: (a: number, b: number, c: number, d: number) => number;
    readonly wasmeyeengine_set_behavior: (a: number, b: number, c: number) => number;
    readonly wasmeyeengine_set_config_json: (a: number, b: number, c: number) => number;
    readonly wasmeyeengine_set_emotion: (a: number, b: number, c: number, d: number) => number;
    readonly wasmeyeengine_set_near_focus: (a: number, b: number) => void;
    readonly wasmeyeengine_set_paused: (a: number, b: number) => void;
    readonly wasmeyeengine_set_preview_json: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => void;
    readonly wasmeyeengine_set_render_mode: (a: number, b: number, c: number) => number;
    readonly wasmeyeengine_set_target: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly wasmeyeengine_snap_steady: (a: number) => void;
    readonly wasmeyeengine_startle: (a: number, b: number) => void;
    readonly wasmeyeengine_step_and_render: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly wasmeyeengine_toggle_pixel_mode: (a: number, b: number) => void;
    readonly wasmeyeengine_trigger_tear: (a: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_export: (a: number, b: number) => number;
    readonly __wbindgen_export2: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_export3: (a: number, b: number, c: number) => void;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
