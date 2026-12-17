/* @ts-self-types="./uncanny_wasm.d.ts" */

export class WasmEyeEngine {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WasmEyeEngineFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wasmeyeengine_free(ptr, 0);
    }
    /**
     * @param {string} id
     * @returns {boolean}
     */
    apply_preset(id) {
        const ptr0 = passStringToWasm0(id, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmeyeengine_apply_preset(this.__wbg_ptr, ptr0, len0);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    ascii_bg_rgba_len() {
        const ret = wasm.wasmeyeengine_ascii_bg_rgba_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    ascii_bg_rgba_ptr() {
        const ret = wasm.wasmeyeengine_ascii_bg_rgba_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    ascii_chars_len() {
        const ret = wasm.wasmeyeengine_ascii_chars_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    ascii_chars_ptr() {
        const ret = wasm.wasmeyeengine_ascii_chars_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    ascii_fg_rgb_len() {
        const ret = wasm.wasmeyeengine_ascii_fg_rgb_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    ascii_fg_rgb_ptr() {
        const ret = wasm.wasmeyeengine_ascii_fg_rgb_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} depth
     * @param {number} slow
     * @param {boolean} double
     */
    blink(depth, slow, double) {
        wasm.wasmeyeengine_blink(this.__wbg_ptr, depth, slow, double);
    }
    clear_gaze() {
        wasm.wasmeyeengine_clear_gaze(this.__wbg_ptr);
    }
    clear_preview() {
        wasm.wasmeyeengine_clear_preview(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    cols() {
        const ret = wasm.wasmeyeengine_cols(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} amount
     */
    dilate(amount) {
        wasm.wasmeyeengine_dilate(this.__wbg_ptr, amount);
    }
    /**
     * @param {string} cmd
     * @returns {string}
     */
    execute_command_json(cmd) {
        let deferred2_0;
        let deferred2_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            const ptr0 = passStringToWasm0(cmd, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            const len0 = WASM_VECTOR_LEN;
            wasm.wasmeyeengine_execute_command_json(retptr, this.__wbg_ptr, ptr0, len0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred2_0 = r0;
            deferred2_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export3(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * @param {string | null} [mode]
     * @returns {string}
     */
    export_ansi(mode) {
        let deferred2_0;
        let deferred2_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            var ptr0 = isLikeNone(mode) ? 0 : passStringToWasm0(mode, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            var len0 = WASM_VECTOR_LEN;
            wasm.wasmeyeengine_export_ansi(retptr, this.__wbg_ptr, ptr0, len0);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred2_0 = r0;
            deferred2_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export3(deferred2_0, deferred2_1, 1);
        }
    }
    /**
     * @returns {string}
     */
    export_text() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            wasm.wasmeyeengine_export_text(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export3(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {string}
     */
    get_config_json() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            wasm.wasmeyeengine_get_config_json(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export3(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {string}
     */
    static get_default_config_json() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            wasm.wasmeyeengine_get_default_config_json(retptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export3(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {string}
     */
    get_telemetry_json() {
        let deferred1_0;
        let deferred1_1;
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            wasm.wasmeyeengine_get_telemetry_json(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            deferred1_0 = r0;
            deferred1_1 = r1;
            return getStringFromWasm0(r0, r1);
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
            wasm.__wbindgen_export3(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {boolean}
     */
    last_is_pixel() {
        const ret = wasm.wasmeyeengine_last_is_pixel(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @param {number} yaw
     * @param {number} pitch
     * @param {number} duration
     * @param {boolean} pin
     */
    look_at(yaw, pitch, duration, pin) {
        wasm.wasmeyeengine_look_at(this.__wbg_ptr, yaw, pitch, duration, pin);
    }
    /**
     * @param {string | null} [initial_config_json]
     * @param {number | null} [seed]
     */
    constructor(initial_config_json, seed) {
        const val2 = +(isLikeNone(seed) ? Number.MAX_SAFE_INTEGER : (seed) >>> 0);
        var ptr0 = isLikeNone(initial_config_json) ? 0 : passStringToWasm0(initial_config_json, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        var len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmeyeengine_new(ptr0, len0, val2);
        this.__wbg_ptr = ret;
        WasmEyeEngineFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} nx
     * @param {number} ny
     */
    notice_pointer(nx, ny) {
        wasm.wasmeyeengine_notice_pointer(this.__wbg_ptr, nx, ny);
    }
    /**
     * @param {number} len
     */
    notice_typing(len) {
        wasm.wasmeyeengine_notice_typing(this.__wbg_ptr, len);
    }
    /**
     * @returns {number}
     */
    ox() {
        const ret = wasm.wasmeyeengine_ox(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    oy() {
        const ret = wasm.wasmeyeengine_oy(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    pix_h() {
        const ret = wasm.wasmeyeengine_pix_h(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    pix_ox() {
        const ret = wasm.wasmeyeengine_pix_ox(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    pix_oy() {
        const ret = wasm.wasmeyeengine_pix_oy(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    pix_step_x() {
        const ret = wasm.wasmeyeengine_pix_step_x(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    pix_step_y() {
        const ret = wasm.wasmeyeengine_pix_step_y(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    pix_w() {
        const ret = wasm.wasmeyeengine_pix_w(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    pixel_rgba_len() {
        const ret = wasm.wasmeyeengine_pixel_rgba_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    pixel_rgba_ptr() {
        const ret = wasm.wasmeyeengine_pixel_rgba_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    poke() {
        wasm.wasmeyeengine_poke(this.__wbg_ptr);
    }
    /**
     * @param {string} name
     * @param {number} strength
     * @param {number} decay_sec
     */
    pulse_emotion(name, strength, decay_sec) {
        const val2 = +strength;
        const val3 = +decay_sec;
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        wasm.wasmeyeengine_pulse_emotion(this.__wbg_ptr, ptr0, len0, val2, val3);
    }
    reboot() {
        wasm.wasmeyeengine_reboot(this.__wbg_ptr);
    }
    /**
     * @param {number} fps
     * @param {number} frame_ms
     */
    record_stats(fps, frame_ms) {
        wasm.wasmeyeengine_record_stats(this.__wbg_ptr, fps, frame_ms);
    }
    /**
     * Renders a static steady-state thumbnail for a supplied JSON config (without disturbing live animation).
     * @param {string} config_json
     * @param {number} w
     * @param {number} h
     * @param {boolean} is_pixel
     * @returns {boolean}
     */
    render_thumbnail(config_json, w, h, is_pixel) {
        const val2 = +w;
        const val3 = +h;
        const val4 = +is_pixel;
        const ptr0 = passStringToWasm0(config_json, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmeyeengine_render_thumbnail(this.__wbg_ptr, ptr0, len0, val2, val3, val4);
        return ret !== 0;
    }
    reset() {
        wasm.wasmeyeengine_reset(this.__wbg_ptr);
    }
    /**
     * @param {string} name
     */
    reset_anatomy(name) {
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        wasm.wasmeyeengine_reset_anatomy(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @returns {number}
     */
    rows() {
        const ret = wasm.wasmeyeengine_rows(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {string} name
     * @param {boolean | null} [sync_look]
     * @returns {boolean}
     */
    set_anatomy(name, sync_look) {
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmeyeengine_set_anatomy(this.__wbg_ptr, ptr0, len0, isLikeNone(sync_look) ? 0xFFFFFF : sync_look ? 1 : 0);
        return ret !== 0;
    }
    /**
     * @param {string} name
     * @returns {boolean}
     */
    set_behavior(name) {
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmeyeengine_set_behavior(this.__wbg_ptr, ptr0, len0);
        return ret !== 0;
    }
    /**
     * @param {string} json
     * @returns {boolean}
     */
    set_config_json(json) {
        const ptr0 = passStringToWasm0(json, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmeyeengine_set_config_json(this.__wbg_ptr, ptr0, len0);
        return ret !== 0;
    }
    /**
     * @param {string} name
     * @param {number | null} [intensity]
     * @returns {boolean}
     */
    set_emotion(name, intensity) {
        const val2 = +(isLikeNone(intensity) ? Number.MAX_SAFE_INTEGER : Math.fround(intensity));
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmeyeengine_set_emotion(this.__wbg_ptr, ptr0, len0, val2);
        return ret !== 0;
    }
    /**
     * @param {number} v
     */
    set_near_focus(v) {
        wasm.wasmeyeengine_set_near_focus(this.__wbg_ptr, v);
    }
    /**
     * @param {boolean} paused
     */
    set_paused(paused) {
        wasm.wasmeyeengine_set_paused(this.__wbg_ptr, paused);
    }
    /**
     * @param {string | null} [emotion]
     * @param {string | null} [iris]
     * @param {string | null} [skin]
     * @param {string | null} [color_mode]
     * @param {string | null} [render_mode]
     */
    set_preview_json(emotion, iris, skin, color_mode, render_mode) {
        let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4;
        try {
            ptr0 = isLikeNone(emotion) ? 0 : passStringToWasm0(emotion, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            len0 = WASM_VECTOR_LEN;
            ptr1 = isLikeNone(iris) ? 0 : passStringToWasm0(iris, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            len1 = WASM_VECTOR_LEN;
            ptr2 = isLikeNone(skin) ? 0 : passStringToWasm0(skin, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            len2 = WASM_VECTOR_LEN;
            ptr3 = isLikeNone(color_mode) ? 0 : passStringToWasm0(color_mode, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            len3 = WASM_VECTOR_LEN;
            ptr4 = isLikeNone(render_mode) ? 0 : passStringToWasm0(render_mode, wasm.__wbindgen_export, wasm.__wbindgen_export2);
            len4 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr4) { wasm.__wbindgen_export3(ptr4, len4 * 1, 1); }
            if (ptr3) { wasm.__wbindgen_export3(ptr3, len3 * 1, 1); }
            if (ptr2) { wasm.__wbindgen_export3(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.__wbindgen_export3(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_export3(ptr0, len0 * 1, 1); }
            throw e;
        }
        wasm.wasmeyeengine_set_preview_json(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
    }
    /**
     * @param {string} name
     * @returns {boolean}
     */
    set_render_mode(name) {
        const ptr0 = passStringToWasm0(name, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmeyeengine_set_render_mode(this.__wbg_ptr, ptr0, len0);
        return ret !== 0;
    }
    /**
     * @param {number} nx
     * @param {number} ny
     * @param {number} duration
     * @param {boolean} pin
     */
    set_target(nx, ny, duration, pin) {
        wasm.wasmeyeengine_set_target(this.__wbg_ptr, nx, ny, duration, pin);
    }
    snap_steady() {
        wasm.wasmeyeengine_snap_steady(this.__wbg_ptr);
    }
    /**
     * @param {number} intensity
     */
    startle(intensity) {
        wasm.wasmeyeengine_startle(this.__wbg_ptr, intensity);
    }
    /**
     * Single-call simulation step + shading pass (minimizes JS/WASM boundary overhead).
     * @param {number} dt
     * @param {number} cols
     * @param {number} rows
     * @param {number} w
     * @param {number} h
     * @param {number} cell_w
     * @param {number} cell_h
     * @param {number} zoom
     */
    step_and_render(dt, cols, rows, w, h, cell_w, cell_h, zoom) {
        wasm.wasmeyeengine_step_and_render(this.__wbg_ptr, dt, cols, rows, w, h, cell_w, cell_h, zoom);
    }
    /**
     * @param {boolean | null} [force]
     */
    toggle_pixel_mode(force) {
        wasm.wasmeyeengine_toggle_pixel_mode(this.__wbg_ptr, isLikeNone(force) ? 0xFFFFFF : force ? 1 : 0);
    }
    trigger_tear() {
        wasm.wasmeyeengine_trigger_tear(this.__wbg_ptr);
    }
}
if (Symbol.dispose) WasmEyeEngine.prototype[Symbol.dispose] = WasmEyeEngine.prototype.free;
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_throw_4c88d8bf264fd984: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            table.set(0, undefined);
            table.set(1024, undefined);
            table.set(1025, null);
            table.set(1026, true);
            table.set(1027, false);
        },
    };
    return {
        __proto__: null,
        "./uncanny_wasm_bg.js": import0,
    };
}

const WasmEyeEngineFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wasmeyeengine_free(ptr, 1));

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function isLikeNone(x) {
    return x === undefined || x === null;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
        cachedTextDecoder.decode();
        numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

let __wbg_init_promise;
async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;
    if (__wbg_init_promise === undefined) {
        __wbg_init_promise = __wbg_init_once(module_or_path);
        __wbg_init_promise.catch(() => { __wbg_init_promise = undefined; });
    }
    return __wbg_init_promise;
}

async function __wbg_init_once(module_or_path) {

    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = undefined;
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
