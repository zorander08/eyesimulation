//! Zero-dependency C-ABI WebAssembly interface for `uncanny-eye-core`.
//!
//! Designed for fast, offline single-file bundling with zero `fetch()` calls and
//! zero per-frame allocations across the JS/WASM boundary.

#![allow(clippy::missing_safety_doc, clippy::not_unsafe_ptr_arg_deref)]

use std::alloc::{alloc, dealloc, Layout};
use std::slice;

use uncanny_eye_core::config::{AnatomyParams, EyeConfig, HeartPupilConfig, SkinAdjust};
use uncanny_eye_core::{
    AnatomyId, BehaviorModeId, CellFillMode, ColorModeId, EmotionId, EyeEngine, PixelSubMode,
    PupilShapeMode, RenderModeId, RenderView,
};

fn alloc_layout(len: usize) -> Option<Layout> {
    // Keep every allocation 8-byte aligned and sized as a multiple of 8.
    // The same rounded size is used for deallocation, so alloc/dealloc always match.
    let size = len.checked_add(7)? & !7usize;
    if size == 0 {
        return None;
    }
    Layout::from_size_align(size, 8).ok()
}

#[no_mangle]
pub extern "C" fn wasm_alloc(len: usize) -> *mut u8 {
    let Some(layout) = alloc_layout(len) else {
        return std::ptr::null_mut();
    };
    unsafe { alloc(layout) }
}

#[no_mangle]
pub extern "C" fn wasm_dealloc(ptr: *mut u8, len: usize) {
    if ptr.is_null() {
        return;
    }
    let Some(layout) = alloc_layout(len) else {
        return;
    };
    unsafe { dealloc(ptr, layout) }
}

/// Flat telemetry buffer exposed as `[f32; 16]`.
pub const TELEMETRY_LEN: usize = 16;

pub struct WasmHandle {
    engine: EyeEngine,
    telemetry: [f32; TELEMETRY_LEN],
    ansi_buf: String,
    text_buf: String,
    cmd_buf: String,
    cmd_action: String,
    atlas_cp_buf: Vec<u32>,
}

#[no_mangle]
pub extern "C" fn engine_new(seed: u32) -> *mut WasmHandle {
    let cfg = EyeConfig {
        seed,
        ..EyeConfig::default()
    };
    let handle = Box::new(WasmHandle {
        engine: EyeEngine::new(cfg),
        telemetry: [0.0; TELEMETRY_LEN],
        ansi_buf: String::new(),
        text_buf: String::new(),
        cmd_buf: String::new(),
        cmd_action: String::new(),
        atlas_cp_buf: Vec::new(),
    });
    Box::into_raw(handle)
}

#[no_mangle]
pub extern "C" fn engine_free(ptr: *mut WasmHandle) {
    if !ptr.is_null() {
        unsafe {
            drop(Box::from_raw(ptr));
        }
    }
}

/// Applies the full scalar configuration packed as `f32` array of length `64`.
/// Using a single flat typed-array transfer avoids dozens of WASM boundary calls per change.
#[no_mangle]
pub extern "C" fn engine_apply_config(ptr: *mut WasmHandle, data: *const f32, len: usize) {
    // The packed config is exactly 64 f32 slots; reject short buffers outright.
    if ptr.is_null() || data.is_null() || len < 64 {
        return;
    }
    let h = unsafe { &mut *ptr };
    let f = unsafe { slice::from_raw_parts(data, len) };
    let c = &mut h.engine.config;

    c.anatomy = AnatomyId::from_u8(f[0] as u8);
    let em = EmotionId::from_u8(f[1] as u8);
    let inten = f[2];
    c.emotion = em;
    c.intensity = inten;
    h.engine.animation.emotions.set_emotion(em, Some(inten));

    c.auto_return = f[3] > 0.5;
    let beh = BehaviorModeId::from_u8(f[4] as u8);
    if beh != c.behavior {
        c.behavior = beh;
        h.engine
            .animation
            .behavior
            .on_mode_change(h.engine.animation.time, beh);
    }
    c.autonomous = f[5] > 0.5;
    c.render_mode = RenderModeId::from_u8(f[6] as u8);
    c.custom_auto_sort = f[7] > 0.5;
    c.custom_invert = f[8] > 0.5;
    c.custom_contours = f[9] > 0.5;
    c.pixel_mode = PixelSubMode::from_u8(f[10] as u8);
    c.pixel_smoothing = f[11] > 0.5;
    c.pixel_grid = f[12] > 0.5;
    c.color_mode = ColorModeId::from_u8(f[13] as u8);
    c.cell_fill = CellFillMode::from_u8(f[14] as u8);
    c.backdrop = f[15].max(0.0) as usize;
    c.iris = f[16].max(0.0) as usize;
    c.organism = f[17].max(0.0) as usize;
    c.skin = f[18].max(0.0) as usize;
    c.skin_adjust = SkinAdjust {
        hue: f[19],
        brightness: f[20],
        saturation: f[21],
        temperature: f[22],
    };
    c.lash_color = f[23].max(0.0) as usize;
    c.use_custom_lash_color = f[24] > 0.5;

    c.brightness = f[25];
    c.contrast = f[26];
    c.saturation = f[27];
    c.reflections = f[28];
    c.detail = f[29];
    c.light = f[30];
    c.pupil_scale = f[31];
    c.rage_slit_strength = f[32];
    c.love_dilation_max = f[33];
    c.love_dilation_strength = f[34];

    c.heart = HeartPupilConfig {
        enabled: f[35] > 0.5,
        size: f[36],
        color: [
            f[37].clamp(0.0, 255.0) as u8,
            f[38].clamp(0.0, 255.0) as u8,
            f[39].clamp(0.0, 255.0) as u8,
        ],
        intensity: f[40],
        glow: f[41],
        pulse_speed: f[42],
        pulse_amount: f[43],
    };

    c.speed = f[44];
    c.blink_rate = f[45];
    c.organicity = f[46];
    c.smoothness = f[47];
    c.show_filaments = f[48] > 0.5;
    c.show_spores = f[49] > 0.5;
    c.zoom = f[50];
    c.density = f[51];
    c.sync_anatomy_look = f[52] > 0.5;
    let new_seed = f[53].max(0.0) as u32;
    let seed_changed = new_seed != c.seed;
    c.seed = new_seed;
    c.profile_iris[c.anatomy as usize] = c.iris;
    if c.anatomy.is_human() {
        c.profile_skin[c.anatomy as usize] = c.skin;
    }
    c.sanitize();
    h.engine.paused = f[54] > 0.5;
    h.engine.animation.near_focus = f[55];
    if seed_changed {
        h.engine.reseed(new_seed);
    }
}

/// Applies per-profile `AnatomyParams` packed as `[f32; 21]`.
#[no_mangle]
pub extern "C" fn engine_apply_anatomy_params(
    ptr: *mut WasmHandle,
    anatomy: u8,
    data: *const f32,
    len: usize,
) {
    if ptr.is_null() || data.is_null() || len < 21 {
        return;
    }
    let h = unsafe { &mut *ptr };
    let f = unsafe { slice::from_raw_parts(data, len) };
    let idx = AnatomyId::from_u8(anatomy) as usize;
    let mut p = AnatomyParams {
        eye_width: f[0],
        eye_height: f[1],
        canthal_tilt: f[2],
        hood_depth: f[3],
        crease_height: f[4],
        iris_size: f[5],
        iris_oval: f[6],
        iris_glow: f[7],
        limbus_strength: f[8],
        lash_length: f[9],
        lash_density: f[10],
        lash_curl: f[11],
        eyeliner_weight: f[12],
        brow_visible: f[13] > 0.5,
        brow_strength: f[14],
        brow_arch: f[15],
        brow_thickness: f[16],
        capillaries: f[17],
        filament_length: f[18],
        mantle_pleats: f[19],
        pupil_shape: PupilShapeMode::from_u8(f[20] as u8),
    };
    p.sanitize();
    h.engine.config.params[idx] = p;
}

#[no_mangle]
pub extern "C" fn engine_set_custom_glyphs(ptr: *mut WasmHandle, utf8: *const u8, len: usize) {
    if ptr.is_null() || utf8.is_null() {
        return;
    }
    let h = unsafe { &mut *ptr };
    let bytes = unsafe { slice::from_raw_parts(utf8, len) };
    if let Ok(s) = std::str::from_utf8(bytes) {
        h.engine.config.custom_glyphs = s.to_string();
    }
}

#[no_mangle]
pub extern "C" fn engine_set_emotion(ptr: *mut WasmHandle, emotion: u8, intensity: f32) {
    if ptr.is_null() {
        return;
    }
    let h = unsafe { &mut *ptr };
    let inten = if intensity >= 0.0 {
        Some(intensity)
    } else {
        None
    };
    h.engine.set_emotion(EmotionId::from_u8(emotion), inten);
}

#[no_mangle]
pub extern "C" fn engine_pulse_emotion(
    ptr: *mut WasmHandle,
    emotion: u8,
    strength: f32,
    decay: f32,
) {
    if ptr.is_null() {
        return;
    }
    let h = unsafe { &mut *ptr };
    h.engine
        .pulse_emotion(EmotionId::from_u8(emotion), strength, decay);
}

#[no_mangle]
pub extern "C" fn engine_notice_pointer(ptr: *mut WasmHandle, nx: f32, ny: f32) {
    if ptr.is_null() {
        return;
    }
    unsafe { (*ptr).engine.notice_pointer(nx, ny) };
}

#[no_mangle]
pub extern "C" fn engine_notice_typing(ptr: *mut WasmHandle, len: usize) {
    if ptr.is_null() {
        return;
    }
    unsafe { (*ptr).engine.notice_typing(len) };
}

#[no_mangle]
pub extern "C" fn engine_look_at(
    ptr: *mut WasmHandle,
    yaw: f32,
    pitch: f32,
    duration: f32,
    pin: u8,
) {
    if ptr.is_null() {
        return;
    }
    unsafe { (*ptr).engine.look_at(yaw, pitch, duration, pin != 0) };
}

#[no_mangle]
pub extern "C" fn engine_clear_gaze(ptr: *mut WasmHandle) {
    if ptr.is_null() {
        return;
    }
    unsafe { (*ptr).engine.clear_gaze() };
}

#[no_mangle]
pub extern "C" fn engine_blink(ptr: *mut WasmHandle, depth: f32, slow: f32, double: u8) {
    if ptr.is_null() {
        return;
    }
    unsafe { (*ptr).engine.blink(depth, slow, double != 0) };
}

#[no_mangle]
pub extern "C" fn engine_dilate(ptr: *mut WasmHandle, amount: f32) {
    if ptr.is_null() {
        return;
    }
    unsafe { (*ptr).engine.animation.dilate(amount) };
}

#[no_mangle]
pub extern "C" fn engine_startle(ptr: *mut WasmHandle, intensity: f32) {
    if ptr.is_null() {
        return;
    }
    unsafe { (*ptr).engine.startle(intensity) };
}

#[no_mangle]
pub extern "C" fn engine_poke(ptr: *mut WasmHandle) {
    if ptr.is_null() {
        return;
    }
    unsafe { (*ptr).engine.poke() };
}

#[no_mangle]
pub extern "C" fn engine_trigger_tear(ptr: *mut WasmHandle) {
    if ptr.is_null() {
        return;
    }
    unsafe { (*ptr).engine.trigger_tear() };
}

#[no_mangle]
pub extern "C" fn engine_reboot(ptr: *mut WasmHandle) {
    if ptr.is_null() {
        return;
    }
    unsafe { (*ptr).engine.reboot() };
}

#[no_mangle]
pub extern "C" fn engine_skip_boot(ptr: *mut WasmHandle) {
    if ptr.is_null() {
        return;
    }
    unsafe { (*ptr).engine.animation.skip_boot() };
}

#[no_mangle]
pub extern "C" fn engine_step(ptr: *mut WasmHandle, dt: f32) {
    if ptr.is_null() {
        return;
    }
    let h = unsafe { &mut *ptr };
    h.engine.step(dt);
    let p = &h.engine.last_pose;
    h.telemetry[0] = p.yaw;
    h.telemetry[1] = p.pitch;
    h.telemetry[2] = p.lid;
    h.telemetry[3] = p.pupil;
    h.telemetry[4] = p.time;
    h.telemetry[5] = h.engine.animation.blink_count as f32;
    h.telemetry[6] = h.engine.animation.behavior.saccade_count as f32;
    h.telemetry[7] = p.tear_pool;
    h.telemetry[8] = p.tears.len() as f32;
    h.telemetry[9] = h.engine.config.emotion as u8 as f32;
    h.telemetry[10] = p.intensity;
    h.telemetry[11] = p.profile.slit_weight;
    h.telemetry[12] = p.profile.heart_weight;
    h.telemetry[13] = p.profile.love_weight;
    h.telemetry[14] = h.engine.renderer.cx;
    h.telemetry[15] = h.engine.renderer.cy;
}

#[no_mangle]
pub extern "C" fn engine_shade(
    ptr: *mut WasmHandle,
    cols: usize,
    rows: usize,
    w: f32,
    h_px: f32,
    cell_w: f32,
    cell_h: f32,
    zoom: f32,
) {
    if ptr.is_null() {
        return;
    }
    let h = unsafe { &mut *ptr };
    h.engine.shade(
        cols,
        rows,
        RenderView {
            w,
            h: h_px,
            cell_w,
            cell_h,
            zoom,
        },
    );
    h.telemetry[14] = h.engine.renderer.cx;
    h.telemetry[15] = h.engine.renderer.cy;
}

#[no_mangle]
pub extern "C" fn engine_render_static(
    ptr: *mut WasmHandle,
    cols: usize,
    rows: usize,
    w: f32,
    h_px: f32,
    cell_w: f32,
    cell_h: f32,
    zoom: f32,
    time: f32,
) {
    if ptr.is_null() {
        return;
    }
    let h = unsafe { &mut *ptr };
    h.engine.render_static_frame(
        cols,
        rows,
        RenderView {
            w,
            h: h_px,
            cell_w,
            cell_h,
            zoom,
        },
        time,
    );
}

#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn engine_render_preview(
    ptr: *mut WasmHandle,
    anatomy: u8,
    emotion: u8,
    iris: usize,
    organism: usize,
    skin: usize,
    color_mode: u8,
    pupil_shape: u8,
    w: usize,
    h_px: usize,
    zoom: f32,
) {
    if ptr.is_null() {
        return;
    }
    let h = unsafe { &mut *ptr };
    let mut cfg = EyeConfig {
        anatomy: AnatomyId::from_u8(anatomy),
        params: h.engine.config.params,
        ..EyeConfig::default()
    };
    if pupil_shape <= 6 {
        cfg.params[cfg.anatomy as usize].pupil_shape = PupilShapeMode::from_u8(pupil_shape);
    }
    cfg.emotion = EmotionId::from_u8(emotion);
    cfg.intensity = 0.95;
    cfg.iris = iris;
    cfg.organism = organism;
    cfg.skin = skin;
    cfg.color_mode = ColorModeId::from_u8(color_mode);
    cfg.backdrop = 6; // studio-halo
    cfg.show_spores = false;
    cfg.heart = h.engine.config.heart;
    cfg.love_dilation_max = h.engine.config.love_dilation_max;
    cfg.rage_slit_strength = h.engine.config.rage_slit_strength;
    h.engine.render_static_preview(&cfg, w, h_px, zoom);
}

#[no_mangle]
pub extern "C" fn engine_exec_command(ptr: *mut WasmHandle, utf8: *const u8, len: usize) -> u8 {
    if ptr.is_null() || utf8.is_null() {
        return 0;
    }
    let h = unsafe { &mut *ptr };
    let bytes = unsafe { slice::from_raw_parts(utf8, len) };
    let Ok(s) = std::str::from_utf8(bytes) else {
        return 0;
    };
    let res = h.engine.execute_command(s);
    h.cmd_buf = res.message;
    h.cmd_action = res.action.unwrap_or("").to_string();
    u8::from(res.ok)
}

#[no_mangle]
pub extern "C" fn engine_export_ansi(ptr: *mut WasmHandle, color_mode: u8) -> usize {
    if ptr.is_null() {
        return 0;
    }
    let h = unsafe { &mut *ptr };
    h.ansi_buf = h
        .engine
        .export_ansi(ColorModeId::from_u8(color_mode))
        .to_string();
    h.ansi_buf.len()
}

#[no_mangle]
pub extern "C" fn engine_export_text(ptr: *mut WasmHandle) -> usize {
    if ptr.is_null() {
        return 0;
    }
    let h = unsafe { &mut *ptr };
    h.text_buf = h.engine.export_text().to_string();
    h.text_buf.len()
}

// Buffer & layout getters
#[no_mangle]
pub extern "C" fn engine_pix_w(ptr: *const WasmHandle) -> usize {
    unsafe { (*ptr).engine.renderer.pix_w }
}
#[no_mangle]
pub extern "C" fn engine_pix_h(ptr: *const WasmHandle) -> usize {
    unsafe { (*ptr).engine.renderer.pix_h }
}
#[no_mangle]
pub extern "C" fn engine_pix_rgba_ptr(ptr: *const WasmHandle) -> *const u8 {
    if ptr.is_null() {
        return core::ptr::null();
    }
    unsafe { (*ptr).engine.renderer.pix_rgba.as_ptr() }
}
#[no_mangle]
pub extern "C" fn engine_pix_ox(ptr: *const WasmHandle) -> f32 {
    unsafe { (*ptr).engine.renderer.pix_ox }
}
#[no_mangle]
pub extern "C" fn engine_pix_oy(ptr: *const WasmHandle) -> f32 {
    unsafe { (*ptr).engine.renderer.pix_oy }
}
#[no_mangle]
pub extern "C" fn engine_pix_step_x(ptr: *const WasmHandle) -> f32 {
    unsafe { (*ptr).engine.renderer.pix_step_x }
}
#[no_mangle]
pub extern "C" fn engine_pix_step_y(ptr: *const WasmHandle) -> f32 {
    unsafe { (*ptr).engine.renderer.pix_step_y }
}

#[no_mangle]
pub extern "C" fn engine_cols(ptr: *const WasmHandle) -> usize {
    unsafe { (*ptr).engine.renderer.cols }
}
#[no_mangle]
pub extern "C" fn engine_rows(ptr: *const WasmHandle) -> usize {
    unsafe { (*ptr).engine.renderer.rows }
}
#[no_mangle]
pub extern "C" fn engine_ox(ptr: *const WasmHandle) -> f32 {
    unsafe { (*ptr).engine.renderer.ox }
}
#[no_mangle]
pub extern "C" fn engine_oy(ptr: *const WasmHandle) -> f32 {
    unsafe { (*ptr).engine.renderer.oy }
}
#[no_mangle]
pub extern "C" fn engine_chars_ptr(ptr: *const WasmHandle) -> *const u32 {
    if ptr.is_null() {
        return core::ptr::null();
    }
    unsafe { (*ptr).engine.renderer.chars.as_ptr() }
}
#[no_mangle]
pub extern "C" fn engine_fg_ptr(ptr: *const WasmHandle) -> *const u8 {
    if ptr.is_null() {
        return core::ptr::null();
    }
    unsafe { (*ptr).engine.renderer.fg.as_ptr() }
}
#[no_mangle]
pub extern "C" fn engine_bg_rgba_ptr(ptr: *const WasmHandle) -> *const u8 {
    if ptr.is_null() {
        return core::ptr::null();
    }
    unsafe { (*ptr).engine.renderer.bg_rgba.as_ptr() }
}
#[no_mangle]
pub extern "C" fn engine_has_bg_ptr(ptr: *const WasmHandle) -> *const u8 {
    if ptr.is_null() {
        return core::ptr::null();
    }
    unsafe { (*ptr).engine.renderer.has_bg.as_ptr() }
}

#[no_mangle]
pub extern "C" fn engine_preview_w(ptr: *const WasmHandle) -> usize {
    unsafe { (*ptr).engine.preview_renderer.pix_w }
}
#[no_mangle]
pub extern "C" fn engine_preview_h(ptr: *const WasmHandle) -> usize {
    unsafe { (*ptr).engine.preview_renderer.pix_h }
}
#[no_mangle]
pub extern "C" fn engine_preview_rgba_ptr(ptr: *const WasmHandle) -> *const u8 {
    if ptr.is_null() {
        return core::ptr::null();
    }
    unsafe { (*ptr).engine.preview_renderer.pix_rgba.as_ptr() }
}

#[no_mangle]
pub extern "C" fn engine_telemetry_ptr(ptr: *const WasmHandle) -> *const f32 {
    if ptr.is_null() {
        return core::ptr::null();
    }
    unsafe { (*ptr).telemetry.as_ptr() }
}
#[no_mangle]
pub extern "C" fn engine_activity_ptr(ptr: *const WasmHandle) -> *const u8 {
    if ptr.is_null() {
        return core::ptr::null();
    }
    unsafe { (*ptr).engine.animation.behavior.activity.as_ptr() }
}
#[no_mangle]
pub extern "C" fn engine_activity_len(ptr: *const WasmHandle) -> usize {
    let h = unsafe { &*ptr };
    h.engine.animation.behavior.activity.len()
}
#[no_mangle]
pub extern "C" fn engine_ansi_ptr(ptr: *const WasmHandle) -> *const u8 {
    if ptr.is_null() {
        return core::ptr::null();
    }
    let h = unsafe { &*ptr };
    h.ansi_buf.as_ptr()
}
#[no_mangle]
pub extern "C" fn engine_text_ptr(ptr: *const WasmHandle) -> *const u8 {
    if ptr.is_null() {
        return core::ptr::null();
    }
    let h = unsafe { &*ptr };
    h.text_buf.as_ptr()
}
#[no_mangle]
pub extern "C" fn engine_cmd_msg_ptr(ptr: *const WasmHandle) -> *const u8 {
    if ptr.is_null() {
        return core::ptr::null();
    }
    let h = unsafe { &*ptr };
    h.cmd_buf.as_ptr()
}
#[no_mangle]
pub extern "C" fn engine_cmd_msg_len(ptr: *const WasmHandle) -> usize {
    let h = unsafe { &*ptr };
    h.cmd_buf.len()
}
#[no_mangle]
pub extern "C" fn engine_cmd_action_ptr(ptr: *const WasmHandle) -> *const u8 {
    if ptr.is_null() {
        return core::ptr::null();
    }
    let h = unsafe { &*ptr };
    h.cmd_action.as_ptr()
}
#[no_mangle]
pub extern "C" fn engine_cmd_action_len(ptr: *const WasmHandle) -> usize {
    let h = unsafe { &*ptr };
    h.cmd_action.len()
}

#[no_mangle]
pub extern "C" fn engine_atlas_cp_ptr(ptr: *mut WasmHandle, count: usize) -> *mut u32 {
    if ptr.is_null() {
        return core::ptr::null_mut();
    }
    let h = unsafe { &mut *ptr };
    h.atlas_cp_buf.resize(count, 0);
    h.atlas_cp_buf.as_mut_ptr()
}

#[no_mangle]
pub extern "C" fn engine_atlas_alloc_alpha(
    ptr: *mut WasmHandle,
    cell_w: usize,
    cell_h: usize,
    count: usize,
) -> *mut u8 {
    if ptr.is_null() {
        return core::ptr::null_mut();
    }
    let h = unsafe { &mut *ptr };
    h.atlas_cp_buf.truncate(count);
    h.engine
        .renderer
        .atlas
        .set_metadata(cell_w, cell_h, &h.atlas_cp_buf);
    h.engine.renderer.atlas.alpha.as_mut_ptr()
}

#[no_mangle]
pub extern "C" fn engine_composite_ascii(ptr: *mut WasmHandle, show_bg: u8) -> usize {
    if ptr.is_null() {
        return usize::MAX;
    }
    let h = unsafe { &mut *ptr };
    h.engine.renderer.composite_ascii(show_bg != 0)
}

#[no_mangle]
pub extern "C" fn engine_ascii_rgba_ptr(ptr: *const WasmHandle) -> *const u8 {
    if ptr.is_null() {
        return core::ptr::null();
    }
    unsafe { (*ptr).engine.renderer.ascii_rgba.as_ptr() }
}

#[no_mangle]
pub extern "C" fn engine_ascii_rgba_w(ptr: *const WasmHandle) -> usize {
    unsafe { (*ptr).engine.renderer.ascii_rgba_w }
}

#[no_mangle]
pub extern "C" fn engine_ascii_rgba_h(ptr: *const WasmHandle) -> usize {
    unsafe { (*ptr).engine.renderer.ascii_rgba_h }
}

#[no_mangle]
pub extern "C" fn engine_set_quality_scale(ptr: *mut WasmHandle, scale: f32) {
    if ptr.is_null() {
        return;
    }
    let h = unsafe { &mut *ptr };
    h.engine.renderer.quality_scale = if scale.is_finite() {
        scale.clamp(0.35, 1.0)
    } else {
        1.0
    };
}

#[no_mangle]
pub extern "C" fn engine_set_preview_emotion(ptr: *mut WasmHandle, emotion: u8, intensity: f32) {
    if ptr.is_null() {
        return;
    }
    let h = unsafe { &mut *ptr };
    let em = EmotionId::from_u8(emotion);
    let inten = if intensity >= 0.0 && intensity.is_finite() {
        Some(intensity.clamp(0.0, 1.0))
    } else {
        None
    };
    h.engine.animation.emotions.set_preview(em, inten);
}

#[no_mangle]
pub extern "C" fn engine_clear_preview_emotion(ptr: *mut WasmHandle) {
    if ptr.is_null() {
        return;
    }
    let h = unsafe { &mut *ptr };
    h.engine.animation.emotions.clear_preview();
}

#[cfg(test)]
mod abi_tests {
    use super::*;
    use std::collections::BTreeSet;
    use std::slice;

    fn exec(p: *mut WasmHandle, cmd: &str) -> bool {
        let bytes = cmd.as_bytes();
        engine_exec_command(p, bytes.as_ptr(), bytes.len()) != 0
    }

    #[test]
    fn config_buffer_is_bounded_and_roundtrips() {
        let p = engine_new(1977);
        assert!(!p.is_null());
        let mut cfg = [0f32; 64];
        cfg[0] = 2.0; // AnatomyId::Feminine
        cfg[1] = 4.0; // EmotionId::Rage
        cfg[2] = 0.8; // intensity
        cfg[53] = 4242.0; // seed
        cfg[54] = 0.0; // paused

        // A short buffer (63 slots) must be rejected without touching the engine.
        engine_apply_config(p, cfg.as_ptr(), 63);
        assert_eq!(unsafe { (&*p).engine.config.seed }, 1977);

        engine_apply_config(p, cfg.as_ptr(), 64);
        {
            let h = unsafe { &*p };
            assert_eq!(h.engine.config.seed, 4242);
            assert_eq!(h.engine.config.anatomy, AnatomyId::Feminine);
            assert_eq!(h.engine.config.emotion, EmotionId::Rage);
            assert!((h.engine.config.intensity - 0.8).abs() < 1e-6);
        }

        // Null buffers/handles are ignored, not dereferenced.
        engine_apply_config(std::ptr::null_mut(), cfg.as_ptr(), 64);
        engine_apply_config(p, std::ptr::null(), 64);
        assert_eq!(unsafe { (&*p).engine.config.seed }, 4242);
        engine_free(p);
    }

    #[test]
    fn ascii_frame_exports_and_glyph_atlas_composite_work() {
        let p = engine_new(1977);
        assert!(exec(p, "anatomy feminine"));
        assert!(exec(p, "emotion rage"));
        assert!(exec(p, "style extended"));
        engine_step(p, 0.016);
        engine_shade(p, 48, 18, 48.0 * 6.0, 18.0 * 13.0, 6.0, 13.0, 1.0);

        let cols = engine_cols(p);
        let rows = engine_rows(p);
        assert!(cols > 8 && rows > 4, "unexpected grid {cols}x{rows}");
        let chars_ptr = engine_chars_ptr(p);
        assert!(!chars_ptr.is_null());
        let chars = unsafe { slice::from_raw_parts(chars_ptr, cols * rows) }.to_vec();
        let used: BTreeSet<u32> = chars
            .iter()
            .copied()
            .filter(|&c| c != 0 && c != 32)
            .collect();
        assert!(!used.is_empty(), "ASCII grid must contain visible glyphs");

        let ansi_len = engine_export_ansi(p, 0);
        assert!(ansi_len > 0);
        let ansi = unsafe { slice::from_raw_parts(engine_ansi_ptr(p), ansi_len) };
        assert!(
            ansi.contains(&0x1b),
            "ANSI export must contain escape sequences"
        );
        let text_len = engine_export_text(p);
        assert!(text_len > 0);
        let text = unsafe { slice::from_raw_parts(engine_text_ptr(p), text_len) };
        assert!(text.windows(2).any(|w| w == [b'\n', b' '] || w[0] == b'\n'));

        let cps: Vec<u32> = used.into_iter().collect();
        let cp_ptr = engine_atlas_cp_ptr(p, cps.len());
        assert!(!cp_ptr.is_null());
        unsafe { slice::from_raw_parts_mut(cp_ptr, cps.len()) }.copy_from_slice(&cps);
        let (gw, gh) = (5usize, 10usize);
        let alpha_ptr = engine_atlas_alloc_alpha(p, gw, gh, cps.len());
        assert!(!alpha_ptr.is_null());
        unsafe { slice::from_raw_parts_mut(alpha_ptr, cps.len() * gw * gh) }.fill(200);

        let misses = engine_composite_ascii(p, 1);
        assert_eq!(
            misses, 0,
            "every rendered codepoint must be present in the atlas"
        );
        let w = engine_ascii_rgba_w(p);
        let h = engine_ascii_rgba_h(p);
        assert_eq!((w, h), (cols * gw, rows * gh));
        let rgba_ptr = engine_ascii_rgba_ptr(p);
        assert!(!rgba_ptr.is_null());
        let rgba = unsafe { slice::from_raw_parts(rgba_ptr, w * h * 4) };
        assert!(rgba
            .chunks_exact(4)
            .any(|px| px[0] > 0 || px[1] > 0 || px[2] > 0));
        engine_free(p);
    }

    #[test]
    fn pixel_frame_and_null_guards_are_safe() {
        let p = engine_new(7);
        assert!(exec(p, "style pixel"));
        assert!(exec(p, "anatomy entity"));
        assert!(exec(p, "emotion strongly-in-love"));
        engine_step(p, 0.016);
        engine_shade(p, 80, 30, 320.0, 240.0, 4.0, 8.0, 1.0);
        let pw = engine_pix_w(p);
        let ph = engine_pix_h(p);
        assert!(pw > 0 && ph > 0, "pixel frame expected, got {pw}x{ph}");
        let ptr = engine_pix_rgba_ptr(p);
        assert!(!ptr.is_null());
        let rgba = unsafe { slice::from_raw_parts(ptr, pw * ph * 4) };
        assert!(rgba.len() == pw * ph * 4);
        assert!(
            rgba.iter().any(|&b| b > 10),
            "pixel frame must not be empty"
        );

        // Invalid UTF-8 is rejected by the command ABI.
        let invalid = [0xffu8, 0xfe];
        assert_eq!(engine_exec_command(p, invalid.as_ptr(), invalid.len()), 0);
        engine_free(p);

        // Every exported entry-point that dereferences its handle is guarded.
        engine_free(std::ptr::null_mut());
        engine_step(std::ptr::null_mut(), 0.016);
        engine_shade(std::ptr::null_mut(), 8, 8, 64.0, 64.0, 8.0, 8.0, 1.0);
        engine_apply_config(std::ptr::null_mut(), std::ptr::null(), 64);
        assert_eq!(
            engine_exec_command(std::ptr::null_mut(), std::ptr::null(), 0),
            0
        );
        assert_eq!(engine_composite_ascii(std::ptr::null_mut(), 1), usize::MAX);
        assert_eq!(engine_export_ansi(std::ptr::null_mut(), 0), 0);
        assert!(engine_telemetry_ptr(std::ptr::null()).is_null());
        assert!(engine_chars_ptr(std::ptr::null()).is_null());
        assert!(engine_pix_rgba_ptr(std::ptr::null()).is_null());
        assert!(engine_ascii_rgba_ptr(std::ptr::null()).is_null());
        assert!(engine_cmd_msg_ptr(std::ptr::null()).is_null());
    }
}
