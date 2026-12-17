//! Zero-dependency, zero-allocation-per-frame WebAssembly bindings for `uncanny-eye-core`.
//! Uses handle pointers and flat typed-array views over linear WASM memory.

#![allow(clippy::missing_safety_doc)]

use core::slice;
use uncanny_eye_core::types::{
    AnatomyId, AnatomyParams, BackdropId, BehaviorModeId, CellFillMode, ColorModeId, EmotionId,
    EyeConfig, HeartPupilSettings, IrisId, LashColorId, OrganismId, PixelSubMode,
    PupilEmotionSettings, PupilShapeMode, RenderModeId, RenderView, SkinId, SkinSettings,
};
use uncanny_eye_core::UncannyEyeEngine;

pub const CONFIG_F32_LEN: usize = 132;
pub const TELEMETRY_F32_LEN: usize = 17;

pub struct WasmEye {
    engine: UncannyEyeEngine,
    config_buf: [f32; CONFIG_F32_LEN],
    telemetry_buf: [f32; TELEMETRY_F32_LEN],
    export_buf: Vec<u8>,
    string_buf: Vec<u8>,
    last_decayed: u32,
}

fn read_anatomy_params(buf: &[f32], off: usize) -> AnatomyParams {
    AnatomyParams {
        eye_width: buf[off],
        eye_openness: buf[off + 1],
        canthal_tilt: buf[off + 2],
        upper_arch: buf[off + 3],
        lower_curve: buf[off + 4],
        crease_height: buf[off + 5],
        hooding: buf[off + 6],
        iris_size: buf[off + 7],
        iris_oval: buf[off + 8],
        limbal_strength: buf[off + 9],
        iris_glow: buf[off + 10],
        pupil_shape: PupilShapeMode::from_u8(buf[off + 11].round().max(0.0) as u8),
        vein_amount: buf[off + 12],
        lash_length: buf[off + 13],
        lash_density: buf[off + 14],
        lash_curl: buf[off + 15],
        lower_lashes: buf[off + 16],
        lash_line: buf[off + 17],
        wing_length: buf[off + 18],
        filament_length: buf[off + 19],
        mantle_pleats: buf[off + 20],
        brow_visible: buf[off + 21] >= 0.5,
        brow_arch: buf[off + 22],
        brow_thickness: buf[off + 23],
    }
}

fn decode_config(b: &[f32; CONFIG_F32_LEN]) -> EyeConfig {
    EyeConfig {
        anatomy: AnatomyId::from_u8(b[0].round().max(0.0) as u8),
        emotion: EmotionId::from_u8(b[1].round().max(0.0) as u8),
        intensity: b[2],
        auto_return: b[3] >= 0.5,
        behavior: BehaviorModeId::from_u8(b[4].round().max(0.0) as u8),
        render_mode: RenderModeId::from_u8(b[5].round().max(0.0) as u8),
        custom_glyphs_invert: b[6] >= 0.5,
        custom_glyphs_contours: b[7] >= 0.5,
        pixel_mode: PixelSubMode::from_u8(b[8].round().max(0.0) as u8),
        pixel_smoothing: b[9] >= 0.5,
        pixel_dither: b[10] >= 0.5,
        pixel_grid: b[11] >= 0.5,
        color_mode: ColorModeId::from_u8(b[12].round().max(0.0) as u8),
        cell_fill: CellFillMode::from_u8(b[13].round().max(0.0) as u8),
        backdrop: BackdropId::from_u8(b[14].round().max(0.0) as u8),
        custom_bg: [b[15], b[16], b[17]],
        iris: IrisId::from_u8(b[18].round().max(0.0) as u8),
        organism: OrganismId::from_u8(b[19].round().max(0.0) as u8),
        skin: SkinSettings {
            preset: SkinId::from_u8(b[20].round().max(0.0) as u8),
            custom_rgb: [b[21], b[22], b[23]],
            brightness: b[24],
            saturation: b[25],
            warmth: b[26],
        },
        lash_color: LashColorId::from_u8(b[27].round().max(0.0) as u8),
        heart: HeartPupilSettings {
            enabled: b[28] >= 0.5,
            size: b[29],
            intensity: b[30],
            color: [b[31], b[32], b[33]],
            glow: b[34],
            pulse_speed: b[35],
            pulse_amount: b[36],
        },
        pupil_emotions: PupilEmotionSettings {
            love_max_dilation: b[37],
            love_intensity: b[38],
            rage_slit_enabled: b[39] >= 0.5,
        },
        brightness: b[40],
        contrast: b[41],
        saturation: b[42],
        reflections: b[43],
        detail: b[44],
        light: b[45],
        pupil_scale: b[46],
        speed: b[47],
        blink_rate: b[48],
        organicity: b[49],
        smoothness: b[50],
        show_filaments: b[51] >= 0.5,
        show_spores: b[52] >= 0.5,
        zoom: b[53],
        density: b[54],
        anatomy_params: [
            read_anatomy_params(b, 60),
            read_anatomy_params(b, 84),
            read_anatomy_params(b, 108),
        ],
    }
}

#[no_mangle]
pub extern "C" fn eye_create(seed: u32) -> *mut WasmEye {
    let boxed = Box::new(WasmEye {
        engine: UncannyEyeEngine::new(seed as u64 + 1),
        config_buf: [0.0; CONFIG_F32_LEN],
        telemetry_buf: [0.0; TELEMETRY_F32_LEN],
        export_buf: Vec::new(),
        string_buf: Vec::with_capacity(256),
        last_decayed: 0,
    });
    Box::into_raw(boxed)
}

#[no_mangle]
pub unsafe extern "C" fn eye_destroy(ptr: *mut WasmEye) {
    if !ptr.is_null() {
        drop(Box::from_raw(ptr));
    }
}

#[no_mangle]
pub unsafe extern "C" fn eye_config_ptr(ptr: *mut WasmEye) -> *mut f32 {
    (*ptr).config_buf.as_mut_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_apply_config(ptr: *mut WasmEye) {
    let inst = &mut *ptr;
    let cfg = decode_config(&inst.config_buf);
    inst.engine.apply_config(cfg);
}

#[no_mangle]
pub unsafe extern "C" fn eye_string_buf_ptr(ptr: *mut WasmEye, byte_len: usize) -> *mut u8 {
    let inst = &mut *ptr;
    let capped = byte_len.min(1024);
    inst.string_buf.resize(capped, 0);
    inst.string_buf.as_mut_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_set_custom_glyphs(
    ptr: *mut WasmEye,
    byte_len: usize,
    auto_sort: u32,
    invert: u32,
) {
    let inst = &mut *ptr;
    let n = byte_len.min(inst.string_buf.len());
    let s = core::str::from_utf8(&inst.string_buf[..n]).unwrap_or("");
    inst.engine
        .set_custom_glyphs(s, auto_sort != 0, invert != 0);
}

#[no_mangle]
pub unsafe extern "C" fn eye_set_preview_emotion(ptr: *mut WasmEye, emotion_or_neg: i32) {
    let inst = &mut *ptr;
    inst.engine.set_preview_emotion(if emotion_or_neg < 0 {
        None
    } else {
        Some(EmotionId::from_u8(emotion_or_neg as u8))
    });
}

#[no_mangle]
pub unsafe extern "C" fn eye_set_emotion_instant(ptr: *mut WasmEye, emotion: u32, intensity: f32) {
    let inst = &mut *ptr;
    inst.engine
        .set_emotion(EmotionId::from_u8(emotion as u8), Some(intensity), true);
}

#[no_mangle]
pub unsafe extern "C" fn eye_notice_cursor(ptr: *mut WasmEye, yaw: f32, pitch: f32) {
    (*ptr).engine.notice_cursor(yaw, pitch);
}

#[no_mangle]
pub unsafe extern "C" fn eye_look_at(
    ptr: *mut WasmEye,
    yaw: f32,
    pitch: f32,
    duration: f32,
    pin: u32,
) {
    (*ptr).engine.look_at(yaw, pitch, duration, pin != 0);
}

#[no_mangle]
pub unsafe extern "C" fn eye_clear_gaze(ptr: *mut WasmEye) {
    (*ptr).engine.clear_gaze();
}

#[no_mangle]
pub unsafe extern "C" fn eye_blink(ptr: *mut WasmEye, depth: f32, slow: f32) {
    (*ptr).engine.blink(depth, slow);
}

#[no_mangle]
pub unsafe extern "C" fn eye_startle(ptr: *mut WasmEye, strength: f32) {
    (*ptr).engine.startle(strength);
}

#[no_mangle]
pub unsafe extern "C" fn eye_poke(ptr: *mut WasmEye) {
    (*ptr).engine.poke();
}

#[no_mangle]
pub unsafe extern "C" fn eye_trigger_tear(ptr: *mut WasmEye) {
    (*ptr).engine.trigger_tear();
}

#[no_mangle]
pub unsafe extern "C" fn eye_set_paused(ptr: *mut WasmEye, paused: u32) {
    (*ptr).engine.set_paused(paused != 0);
}

#[no_mangle]
pub unsafe extern "C" fn eye_reboot(ptr: *mut WasmEye) {
    (*ptr).engine.reboot();
}

#[no_mangle]
pub unsafe extern "C" fn eye_step(ptr: *mut WasmEye, dt: f32) -> u32 {
    let inst = &mut *ptr;
    let decayed = inst.engine.step(dt);
    inst.last_decayed = u32::from(decayed);
    inst.last_decayed
}

#[no_mangle]
pub unsafe extern "C" fn eye_render_pixel(
    ptr: *mut WasmEye,
    pw: u32,
    ph: u32,
    view_w: f32,
    view_h: f32,
    zoom: f32,
) {
    let inst = &mut *ptr;
    let view = RenderView {
        width: view_w.max(1.0),
        height: view_h.max(1.0),
        cell_w: 1.0,
        cell_h: 1.0,
        zoom,
    };
    inst.engine
        .render_pixel(pw.min(1920) as usize, ph.min(1080) as usize, view);
}

#[no_mangle]
pub unsafe extern "C" fn eye_render_ascii(
    ptr: *mut WasmEye,
    cols: u32,
    rows: u32,
    view_w: f32,
    view_h: f32,
    cell_w: f32,
    cell_h: f32,
    zoom: f32,
) {
    let inst = &mut *ptr;
    let view = RenderView {
        width: view_w.max(1.0),
        height: view_h.max(1.0),
        cell_w: cell_w.max(1.0),
        cell_h: cell_h.max(1.0),
        zoom,
    };
    inst.engine
        .render_ascii(cols.min(512) as usize, rows.min(256) as usize, view);
}

#[no_mangle]
pub unsafe extern "C" fn eye_render_static_pixel(
    ptr: *mut WasmEye,
    pw: u32,
    ph: u32,
    zoom: f32,
    emotion_or_neg: i32,
) {
    let inst = &mut *ptr;
    let em = if emotion_or_neg < 0 {
        None
    } else {
        Some(EmotionId::from_u8(emotion_or_neg as u8))
    };
    inst.engine
        .render_static_pixel(pw.min(1024) as usize, ph.min(1024) as usize, zoom, em);
}

#[no_mangle]
pub unsafe extern "C" fn eye_render_static_ascii(
    ptr: *mut WasmEye,
    cols: u32,
    rows: u32,
    cell_w: f32,
    cell_h: f32,
    zoom: f32,
    emotion_or_neg: i32,
) {
    let inst = &mut *ptr;
    let em = if emotion_or_neg < 0 {
        None
    } else {
        Some(EmotionId::from_u8(emotion_or_neg as u8))
    };
    inst.engine.render_static_ascii(
        cols.min(320) as usize,
        rows.min(160) as usize,
        cell_w.max(1.0),
        cell_h.max(1.0),
        zoom,
        em,
    );
}

#[no_mangle]
pub unsafe extern "C" fn eye_rgba_ptr(ptr: *const WasmEye) -> *const u8 {
    (*ptr).engine.renderer.rgba.as_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_rgba_len(ptr: *const WasmEye) -> usize {
    (*ptr).engine.renderer.rgba.len()
}

#[no_mangle]
pub unsafe extern "C" fn eye_ascii_chars_ptr(ptr: *const WasmEye) -> *const u32 {
    (*ptr).engine.renderer.chars.as_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_ascii_fg_ptr(ptr: *const WasmEye) -> *const u32 {
    (*ptr).engine.renderer.fg_rgba.as_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_ascii_bg_ptr(ptr: *const WasmEye) -> *const u32 {
    (*ptr).engine.renderer.bg_rgba.as_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_ascii_has_bg_ptr(ptr: *const WasmEye) -> *const u8 {
    (*ptr).engine.renderer.has_bg.as_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_void_bg_rgb(ptr: *const WasmEye) -> u32 {
    let bg = (*ptr).engine.renderer.last_void_bg;
    let r = bg[0].clamp(0.0, 255.0).round() as u32;
    let g = bg[1].clamp(0.0, 255.0).round() as u32;
    let b = bg[2].clamp(0.0, 255.0).round() as u32;
    r | (g << 8) | (b << 16)
}

#[no_mangle]
pub unsafe extern "C" fn eye_telemetry_ptr(ptr: *mut WasmEye) -> *const f32 {
    let inst = &mut *ptr;
    let t = inst.engine.telemetry();
    inst.telemetry_buf = [
        t.anatomy as f32,
        t.emotion as f32,
        t.intensity,
        t.activity as f32,
        t.reading_line as f32,
        t.yaw,
        t.pitch,
        t.pupil_mm,
        t.pupil_shape_kind as f32,
        t.lid,
        t.tear_pool,
        t.blink_count as f32,
        t.saccade_count as f32,
        t.heart_morph,
        t.rage_slit,
        t.cols as f32,
        t.rows as f32,
    ];
    inst.telemetry_buf.as_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_export_ansi(ptr: *mut WasmEye, color_mode: u32) -> usize {
    let inst = &mut *ptr;
    let s = inst
        .engine
        .export_ansi(ColorModeId::from_u8(color_mode as u8));
    inst.export_buf = s.into_bytes();
    inst.export_buf.len()
}

#[no_mangle]
pub unsafe extern "C" fn eye_export_text(ptr: *mut WasmEye) -> usize {
    let inst = &mut *ptr;
    let s = inst.engine.export_text();
    inst.export_buf = s.into_bytes();
    inst.export_buf.len()
}

#[no_mangle]
pub unsafe extern "C" fn eye_export_ptr(ptr: *const WasmEye) -> *const u8 {
    (*ptr).export_buf.as_ptr()
}

/// Resolves a preview RGB swatch (`0x00BBGGRR`) for the given skin settings.
#[no_mangle]
pub unsafe extern "C" fn eye_skin_preview_rgb(
    preset: u32,
    r: f32,
    g: f32,
    b: f32,
    brightness: f32,
    saturation: f32,
    warmth: f32,
) -> u32 {
    let s = SkinSettings {
        preset: SkinId::from_u8(preset as u8),
        custom_rgb: [r, g, b],
        brightness,
        saturation,
        warmth,
    };
    let (rgb, _) = UncannyEyeEngine::preview_skin_base(&s);
    let _ = slice::from_raw_parts(rgb.as_ptr(), 3);
    (rgb[0].clamp(0.0, 255.0).round() as u32)
        | ((rgb[1].clamp(0.0, 255.0).round() as u32) << 8)
        | ((rgb[2].clamp(0.0, 255.0).round() as u32) << 16)
}
