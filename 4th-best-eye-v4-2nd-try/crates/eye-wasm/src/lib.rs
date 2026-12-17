//! Zero-overhead WebAssembly linear-memory ABI wrapping `eye-core`.
//!
//! Exports deterministic `extern "C"` functions so the browser renders directly
//! from shared WASM RGBA / ASCII cell buffers with zero per-frame JS allocations
//! and compiles cleanly to a compact single-file offline `.wasm` binary.

#![allow(clippy::missing_safety_doc, clippy::too_many_arguments)]

use core::alloc::Layout;
use core::slice;
use eye_core::types::{
    AnatomyId, AnatomyParams, BehaviorModeId, CellFillMode, ColorModeId, EmotionId, PixelSubMode,
    PupilShapeMode, RenderModeId, RenderView,
};
use eye_core::EyeEngine;

pub struct WasmEngine {
    engine: EyeEngine,
    frame_meta: [f32; 7],
    tel_f32: [f32; 8],
    tel_u32: [u32; 5],
    export_buf: Vec<u8>,
}

impl WasmEngine {
    fn sync_meta(&mut self) {
        let r = &self.engine.renderer;
        self.frame_meta = [r.scale, r.cx, r.cy, r.ox, r.oy, r.step_x, r.step_y];
        let t = self.engine.telemetry();
        self.tel_f32 = [
            t.yaw,
            t.pitch,
            t.pupil_mm,
            t.lid,
            t.rage_weight,
            t.love_weight,
            t.heart_weight,
            t.tear_pool,
        ];
        self.tel_u32 = [
            t.activity_code as u32,
            t.blink_count,
            t.saccade_count,
            t.out_cols as u32,
            t.out_rows as u32,
        ];
    }
}

#[no_mangle]
pub unsafe extern "C" fn wasm_alloc(len: usize) -> *mut u8 {
    let layout = match Layout::from_size_align(len.max(1), 8) {
        Ok(l) => l,
        Err(_) => return core::ptr::null_mut(),
    };
    unsafe { std::alloc::alloc(layout) }
}

#[no_mangle]
pub unsafe extern "C" fn wasm_dealloc(ptr: *mut u8, len: usize) {
    if ptr.is_null() {
        return;
    }
    if let Ok(layout) = Layout::from_size_align(len.max(1), 8) {
        unsafe { std::alloc::dealloc(ptr, layout) };
    }
}

#[no_mangle]
pub extern "C" fn engine_new(seed: u32) -> *mut WasmEngine {
    let mut we = Box::new(WasmEngine {
        engine: EyeEngine::new(seed),
        frame_meta: [0.0; 7],
        tel_f32: [0.0; 8],
        tel_u32: [0; 5],
        export_buf: Vec::new(),
    });
    we.sync_meta();
    Box::into_raw(we)
}

#[no_mangle]
pub unsafe extern "C" fn engine_free(ptr: *mut WasmEngine) {
    if !ptr.is_null() {
        drop(unsafe { Box::from_raw(ptr) });
    }
}

#[no_mangle]
pub unsafe extern "C" fn engine_set_core_u8(
    ptr: *mut WasmEngine,
    anatomy: u8,
    emotion: u8,
    behavior: u8,
    render_mode: u8,
    pixel_mode: u8,
    pixel_smoothing: u8,
    pixel_dither: u8,
    color_mode: u8,
    cell_fill: u8,
    backdrop_id: u8,
    iris_id: u8,
    organism_id: u8,
    skin_id: u8,
    lash_color_id: u8,
    auto_return: u8,
    show_filaments: u8,
    show_spores: u8,
    custom_auto_sort: u8,
    custom_invert: u8,
    custom_contours: u8,
) {
    let we = unsafe { &mut *ptr };
    let e = &mut we.engine;
    e.set_anatomy(AnatomyId::from_u8(anatomy));
    let em = EmotionId::from_u8(emotion);
    if e.config.emotion != em {
        e.set_emotion(em, None);
    }
    e.set_behavior(BehaviorModeId::from_u8(behavior));
    let c = &mut e.config;
    c.render_mode = RenderModeId::from_u8(render_mode);
    c.pixel_mode = PixelSubMode::from_u8(pixel_mode);
    c.pixel_smoothing = pixel_smoothing != 0;
    c.pixel_dither = pixel_dither != 0;
    c.color_mode = ColorModeId::from_u8(color_mode);
    c.cell_fill = CellFillMode::from_u8(cell_fill);
    c.backdrop_id = backdrop_id;
    c.iris_id = iris_id;
    c.organism_id = organism_id;
    c.skin_id = skin_id;
    c.lash_color_id = lash_color_id;
    c.auto_return = auto_return != 0;
    c.show_filaments = show_filaments != 0;
    c.show_spores = show_spores != 0;
    c.custom_glyphs_auto_sort = custom_auto_sort != 0;
    c.custom_glyphs_invert = custom_invert != 0;
    c.custom_glyphs_contours = custom_contours != 0;
}

#[no_mangle]
pub unsafe extern "C" fn engine_set_core_f32(
    ptr: *mut WasmEngine,
    intensity: f32,
    brightness: f32,
    contrast: f32,
    saturation: f32,
    reflections: f32,
    detail: f32,
    light: f32,
    pupil_scale: f32,
    speed: f32,
    blink_rate: f32,
    organicity: f32,
    smoothness: f32,
    zoom: f32,
    near_focus: f32,
) {
    let we = unsafe { &mut *ptr };
    let e = &mut we.engine;
    e.config.intensity = intensity;
    e.animation.emotions.intensity = intensity.clamp(0.0, 1.0);
    e.config.brightness = brightness;
    e.config.contrast = contrast;
    e.config.saturation = saturation;
    e.config.reflections = reflections;
    e.config.detail = detail;
    e.config.light = light;
    e.config.pupil_scale = pupil_scale;
    e.config.speed = speed;
    e.config.blink_rate = blink_rate;
    e.config.organicity = organicity;
    e.config.smoothness = smoothness;
    e.config.zoom = zoom;
    e.animation.near_focus = near_focus;
}

#[no_mangle]
pub unsafe extern "C" fn engine_set_skin_adjust(
    ptr: *mut WasmEngine,
    hue: f32,
    brightness: f32,
    saturation: f32,
    temperature: f32,
) {
    let we = unsafe { &mut *ptr };
    let a = &mut we.engine.config.skin_adjust;
    a.hue = hue;
    a.brightness = brightness;
    a.saturation = saturation;
    a.temperature = temperature;
}

#[no_mangle]
pub unsafe extern "C" fn engine_set_pupil_reactions(
    ptr: *mut WasmEngine,
    rage_slit_strength: f32,
    love_dilation_max: f32,
    love_dilation_intensity: f32,
    heart_enabled: u8,
    heart_size: f32,
    hr: f32,
    hg: f32,
    hb: f32,
    heart_intensity: f32,
    heart_glow: f32,
    heart_pulse_speed: f32,
    heart_pulse_amount: f32,
) {
    let we = unsafe { &mut *ptr };
    let r = &mut we.engine.config.pupil_reactions;
    r.rage_slit_strength = rage_slit_strength;
    r.love_dilation_max = love_dilation_max;
    r.love_dilation_intensity = love_dilation_intensity;
    r.heart_enabled = heart_enabled != 0;
    r.heart_size = heart_size;
    r.heart_color = [hr, hg, hb];
    r.heart_intensity = heart_intensity;
    r.heart_glow = heart_glow;
    r.heart_pulse_speed = heart_pulse_speed;
    r.heart_pulse_amount = heart_pulse_amount;
}

#[no_mangle]
pub unsafe extern "C" fn engine_set_anatomy_params(
    ptr: *mut WasmEngine,
    anatomy_u8: u8,
    eye_width: f32,
    eye_height: f32,
    canthal_tilt: f32,
    hood_depth: f32,
    crease_height: f32,
    iris_size: f32,
    iris_oval: f32,
    iris_glow: f32,
    limbus_strength: f32,
    lash_length: f32,
    lash_density: f32,
    lash_curl: f32,
    eyeliner_weight: f32,
    brow_visible: u8,
    brow_strength: f32,
    brow_arch: f32,
    brow_thickness: f32,
    capillaries: f32,
    pupil_mode: u8,
) {
    let we = unsafe { &mut *ptr };
    let idx = AnatomyId::from_u8(anatomy_u8).index();
    we.engine.config.anatomy_params[idx] = AnatomyParams {
        eye_width,
        eye_height,
        canthal_tilt,
        hood_depth,
        crease_height,
        iris_size,
        iris_oval,
        iris_glow,
        limbus_strength,
        lash_length,
        lash_density,
        lash_curl,
        eyeliner_weight,
        brow_visible: brow_visible != 0,
        brow_strength,
        brow_arch,
        brow_thickness,
        capillaries,
        pupil_mode: PupilShapeMode::from_u8(pupil_mode),
    };
}

#[no_mangle]
pub unsafe extern "C" fn engine_set_custom_glyphs(
    ptr: *mut WasmEngine,
    utf8_ptr: *const u8,
    utf8_len: usize,
    auto_sort: u8,
    invert: u8,
) {
    let we = unsafe { &mut *ptr };
    if utf8_ptr.is_null() {
        return;
    }
    let bytes = unsafe { slice::from_raw_parts(utf8_ptr, utf8_len) };
    if let Ok(s) = core::str::from_utf8(bytes) {
        we.engine
            .renderer
            .set_custom_glyphs(s, auto_sort != 0, invert != 0);
    }
}

#[no_mangle]
pub unsafe extern "C" fn engine_set_emotion(ptr: *mut WasmEngine, emotion: u8, intensity: f32) {
    let we = unsafe { &mut *ptr };
    let opt = if intensity >= 0.0 {
        Some(intensity)
    } else {
        None
    };
    we.engine.set_emotion(EmotionId::from_u8(emotion), opt);
}

#[no_mangle]
pub unsafe extern "C" fn engine_snap_emotion(ptr: *mut WasmEngine, emotion: u8, intensity: f32) {
    let we = unsafe { &mut *ptr };
    we.engine
        .snap_emotion(EmotionId::from_u8(emotion), intensity);
}

#[no_mangle]
pub unsafe extern "C" fn engine_set_preview_emotion(ptr: *mut WasmEngine, emotion_or_neg1: i32) {
    let we = unsafe { &mut *ptr };
    we.engine.preview_emotion = if emotion_or_neg1 < 0 {
        None
    } else {
        Some(EmotionId::from_u8(emotion_or_neg1 as u8))
    };
}

#[no_mangle]
pub unsafe extern "C" fn engine_pulse_emotion(
    ptr: *mut WasmEngine,
    emotion: u8,
    strength: f32,
    decay: f32,
) {
    let we = unsafe { &mut *ptr };
    we.engine
        .animation
        .emotions
        .pulse(EmotionId::from_u8(emotion), strength, decay);
}

#[no_mangle]
pub unsafe extern "C" fn engine_set_paused(ptr: *mut WasmEngine, paused: u8) {
    let we = unsafe { &mut *ptr };
    we.engine.animation.paused = paused != 0;
}

#[no_mangle]
pub unsafe extern "C" fn engine_reseed(ptr: *mut WasmEngine, seed: u32) {
    let we = unsafe { &mut *ptr };
    we.engine.animation.reseed(seed);
}

#[no_mangle]
pub unsafe extern "C" fn engine_reboot(ptr: *mut WasmEngine) {
    let we = unsafe { &mut *ptr };
    we.engine.animation.reboot();
}

#[no_mangle]
pub unsafe extern "C" fn engine_blink(ptr: *mut WasmEngine, depth: f32, slow: f32) {
    let we = unsafe { &mut *ptr };
    we.engine.animation.blink(depth, slow);
}

#[no_mangle]
pub unsafe extern "C" fn engine_double_blink(ptr: *mut WasmEngine) {
    let we = unsafe { &mut *ptr };
    we.engine.animation.double_blink();
}

#[no_mangle]
pub unsafe extern "C" fn engine_startle(ptr: *mut WasmEngine, intensity: f32) {
    let we = unsafe { &mut *ptr };
    we.engine.startle(intensity);
}

#[no_mangle]
pub unsafe extern "C" fn engine_poke(ptr: *mut WasmEngine) {
    let we = unsafe { &mut *ptr };
    we.engine.poke();
}

#[no_mangle]
pub unsafe extern "C" fn engine_dilate(ptr: *mut WasmEngine, amount: f32) {
    let we = unsafe { &mut *ptr };
    we.engine.animation.dilate(amount);
}

#[no_mangle]
pub unsafe extern "C" fn engine_trigger_tear(ptr: *mut WasmEngine) {
    let we = unsafe { &mut *ptr };
    let is_human = we.engine.config.anatomy.is_human();
    we.engine.animation.trigger_tear(is_human);
}

#[no_mangle]
pub unsafe extern "C" fn engine_notice_pointer(ptr: *mut WasmEngine, nx: f32, ny: f32) {
    let we = unsafe { &mut *ptr };
    we.engine.notice_pointer(nx, ny);
}

#[no_mangle]
pub unsafe extern "C" fn engine_notice_typing(ptr: *mut WasmEngine, len: usize) {
    let we = unsafe { &mut *ptr };
    we.engine.notice_typing(len);
}

#[no_mangle]
pub unsafe extern "C" fn engine_look_at(
    ptr: *mut WasmEngine,
    yaw: f32,
    pitch: f32,
    duration: f32,
    pin: u8,
) {
    let we = unsafe { &mut *ptr };
    we.engine.look_at(yaw, pitch, duration, pin != 0);
}

#[no_mangle]
pub unsafe extern "C" fn engine_clear_gaze(ptr: *mut WasmEngine) {
    let we = unsafe { &mut *ptr };
    we.engine.clear_gaze();
}

#[no_mangle]
pub unsafe extern "C" fn engine_step(ptr: *mut WasmEngine, dt: f32) -> u32 {
    let we = unsafe { &mut *ptr };
    u32::from(we.engine.step(dt))
}

#[no_mangle]
pub unsafe extern "C" fn engine_render(
    ptr: *mut WasmEngine,
    cols: usize,
    rows: usize,
    w: f32,
    h: f32,
    cell_w: f32,
    cell_h: f32,
    zoom: f32,
) {
    let we = unsafe { &mut *ptr };
    let view = RenderView {
        w,
        h,
        cell_w,
        cell_h,
        zoom,
    };
    we.engine.render(cols, rows, view);
    we.sync_meta();
}

#[no_mangle]
pub unsafe extern "C" fn engine_render_static(
    ptr: *mut WasmEngine,
    cols: usize,
    rows: usize,
    w: f32,
    h: f32,
    cell_w: f32,
    cell_h: f32,
    zoom: f32,
    emotion_or_neg1: i32,
) {
    let we = unsafe { &mut *ptr };
    let view = RenderView {
        w,
        h,
        cell_w,
        cell_h,
        zoom,
    };
    let em = if emotion_or_neg1 < 0 {
        None
    } else {
        Some(EmotionId::from_u8(emotion_or_neg1 as u8))
    };
    we.engine.render_static(cols, rows, view, em);
    we.sync_meta();
}

#[no_mangle]
pub unsafe extern "C" fn engine_rgba_ptr(ptr: *const WasmEngine) -> *const u8 {
    unsafe { &*ptr }.engine.renderer.rgba.as_ptr()
}
#[no_mangle]
pub unsafe extern "C" fn engine_rgba_len(ptr: *const WasmEngine) -> usize {
    unsafe { &*ptr }.engine.renderer.rgba.len()
}
#[no_mangle]
pub unsafe extern "C" fn engine_pix_w(ptr: *const WasmEngine) -> usize {
    unsafe { &*ptr }.engine.renderer.pix_w
}
#[no_mangle]
pub unsafe extern "C" fn engine_pix_h(ptr: *const WasmEngine) -> usize {
    unsafe { &*ptr }.engine.renderer.pix_h
}
#[no_mangle]
pub unsafe extern "C" fn engine_cols(ptr: *const WasmEngine) -> usize {
    unsafe { &*ptr }.engine.renderer.cols
}
#[no_mangle]
pub unsafe extern "C" fn engine_rows(ptr: *const WasmEngine) -> usize {
    unsafe { &*ptr }.engine.renderer.rows
}
#[no_mangle]
pub unsafe extern "C" fn engine_last_is_pixel(ptr: *const WasmEngine) -> u32 {
    u32::from(unsafe { &*ptr }.engine.renderer.last_is_pixel)
}
#[no_mangle]
pub unsafe extern "C" fn engine_chars_ptr(ptr: *const WasmEngine) -> *const u32 {
    unsafe { &*ptr }.engine.renderer.chars.as_ptr()
}
#[no_mangle]
pub unsafe extern "C" fn engine_fg_ptr(ptr: *const WasmEngine) -> *const u8 {
    unsafe { &*ptr }.engine.renderer.fg.as_ptr()
}
#[no_mangle]
pub unsafe extern "C" fn engine_bg_ptr(ptr: *const WasmEngine) -> *const u8 {
    unsafe { &*ptr }.engine.renderer.bg.as_ptr()
}
#[no_mangle]
pub unsafe extern "C" fn engine_has_bg_ptr(ptr: *const WasmEngine) -> *const u8 {
    unsafe { &*ptr }.engine.renderer.has_bg.as_ptr()
}
#[no_mangle]
pub unsafe extern "C" fn engine_frame_meta_ptr(ptr: *const WasmEngine) -> *const f32 {
    unsafe { &*ptr }.frame_meta.as_ptr()
}
#[no_mangle]
pub unsafe extern "C" fn engine_tel_f32_ptr(ptr: *const WasmEngine) -> *const f32 {
    unsafe { &*ptr }.tel_f32.as_ptr()
}
#[no_mangle]
pub unsafe extern "C" fn engine_tel_u32_ptr(ptr: *const WasmEngine) -> *const u32 {
    unsafe { &*ptr }.tel_u32.as_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn engine_export_text(ptr: *mut WasmEngine) -> usize {
    let we = unsafe { &mut *ptr };
    we.export_buf = we.engine.renderer.to_text().into_bytes();
    we.export_buf.len()
}

#[no_mangle]
pub unsafe extern "C" fn engine_export_ansi(ptr: *mut WasmEngine, color_mode: u8) -> usize {
    let we = unsafe { &mut *ptr };
    we.export_buf = we
        .engine
        .renderer
        .to_ansi(ColorModeId::from_u8(color_mode))
        .into_bytes();
    we.export_buf.len()
}

#[no_mangle]
pub unsafe extern "C" fn engine_export_diff_ansi(ptr: *mut WasmEngine, color_mode: u8) -> usize {
    let we = unsafe { &mut *ptr };
    we.export_buf = we
        .engine
        .renderer
        .to_diff_ansi(ColorModeId::from_u8(color_mode))
        .into_bytes();
    we.export_buf.len()
}

#[no_mangle]
pub unsafe extern "C" fn engine_pupil_shape_label(ptr: *mut WasmEngine) -> usize {
    let we = unsafe { &mut *ptr };
    let label = we.engine.telemetry().pupil_shape_label;
    we.export_buf = label.as_bytes().to_vec();
    we.export_buf.len()
}

#[no_mangle]
pub unsafe extern "C" fn engine_export_ptr(ptr: *const WasmEngine) -> *const u8 {
    unsafe { &*ptr }.export_buf.as_ptr()
}
