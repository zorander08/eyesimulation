use eye_core::animation::create_snapshot_pose;
use eye_core::behavior::ACT_POINTED;
use eye_core::types::{
    AnatomyId, AnatomyParams, BackgroundModeId, BehaviorModeId, CellFillMode, ColorModeId,
    EmotionId, PixelSubMode, PupilShapeId, RenderStyleId, RenderView,
};
use eye_core::EyeEngine;

pub const CONFIG_LEN: usize = 64;
pub const TELEMETRY_LEN: usize = 24;

pub struct WasmEye {
    engine: EyeEngine,
    config_buf: [f32; CONFIG_LEN],
    telemetry_buf: [f32; TELEMETRY_LEN],
    custom_buf: Vec<u32>,
    atlas_cp_buf: Vec<u32>,
    export_buf: Vec<u8>,
}

impl WasmEye {
    fn sync_telemetry(&mut self) {
        let e = &self.engine;
        let p = &e.last_pose;
        let ev = e.animation.last_events;
        let t = &mut self.telemetry_buf;
        t[0] = p.yaw;
        t[1] = p.pitch;
        t[2] = p.pupil;
        t[3] = p.lid;
        t[4] = p.tears.pool;
        t[5] = p.intensity;
        t[6] = p.time;
        t[7] = e.animation.blink_count as f32;
        t[8] = e.animation.behavior.saccade_count as f32;
        t[9] = e.animation.behavior.activity_id as f32;
        t[10] = e.animation.behavior.activity_arg as f32;
        t[11] = e.animation.emotions.target as u32 as f32;
        t[12] = ev.flags as f32;
        t[13] = ev.blink_depth;
        t[14] = ev.saccade_yaw;
        t[15] = ev.saccade_pitch;
        t[16] = p.profile.pupil_aspect;
        t[17] = p.profile.pupil_pinch;
        t[18] = p.profile.pupil_wave;
        t[19] = p.profile.pupil_lobes;
        t[20] = p.profile.pupil_skew;
        t[21] = p.profile.pupil_size;
        t[22] = e.renderer.cols as f32;
        t[23] = e.renderer.rows as f32;
    }

    fn apply_config_buf(&mut self) {
        let b = &self.config_buf;
        let c = &mut self.engine.config;
        let prev_behavior = c.behavior;
        c.anatomy = AnatomyId::from_u32(b[0] as u32);
        c.emotion = EmotionId::from_u32(b[1] as u32);
        c.intensity = b[2];
        c.auto_return = b[3] > 0.5;
        c.behavior = BehaviorModeId::from_u32(b[4] as u32);
        c.autonomous = b[5] > 0.5;
        c.render_style = RenderStyleId::from_u32(b[6] as u32);
        c.custom_glyph_invert = b[7] > 0.5;
        c.custom_glyph_contours = b[8] > 0.5;
        c.pixel_mode = PixelSubMode::from_u32(b[9] as u32);
        c.pixel_aa = b[10] > 0.5;
        c.pixel_dither = b[11] > 0.5;
        c.pixel_grid = b[12] > 0.5;
        c.color_mode = ColorModeId::from_u32(b[13] as u32);
        c.cell_fill = CellFillMode::from_u32(b[14] as u32);
        c.background_mode = BackgroundModeId::from_u32(b[15] as u32);
        c.custom_bg = [b[16] as u8, b[17] as u8, b[18] as u8];
        c.iris_id = b[19] as usize;
        c.organism_id = b[20] as usize;
        c.skin_id = b[21] as usize;
        c.lash_color_id = b[22] as usize;
        c.light = b[23];
        c.brightness = b[24];
        c.contrast = b[25];
        c.saturation = b[26];
        c.reflections = b[27];
        c.detail = b[28];
        c.pupil_scale = b[29];
        c.speed = b[30];
        c.blink_rate = b[31];
        c.organicity = b[32];
        c.transition_smoothness = b[33];
        c.show_filaments = b[34] > 0.5;
        c.show_spores = b[35] > 0.5;
        c.zoom = b[36];
        c.density = b[37];

        let ap = AnatomyParams {
            eye_width: b[40],
            eye_height: b[41],
            canthal_tilt: b[42],
            hood_depth: b[43],
            crease_height: b[44],
            iris_size: b[45],
            iris_oval: b[46],
            lash_length: b[47],
            lash_density: b[48],
            brow_visible: b[49] > 0.5,
            brow_arch: b[50],
            brow_thickness: b[51],
            pupil_shape: PupilShapeId::from_u32(b[52] as u32),
            iris_glow: b[53],
            limbal_strength: b[54],
            vein_amount: b[55],
            lash_line: b[56],
            lower_lashes: b[57],
            wing_length: b[58],
            filament_length: b[59],
            mantle_pleats: b[60],
        };
        c.anatomy_params[c.anatomy as usize] = ap;

        if c.behavior != prev_behavior {
            let t = self.engine.animation.time;
            self.engine.animation.behavior.on_mode_change(t, c.behavior);
        }
    }
}

#[no_mangle]
pub extern "C" fn eye_create(seed: u32) -> *mut WasmEye {
    let mut w = Box::new(WasmEye {
        engine: EyeEngine::new(seed),
        config_buf: [0.0; CONFIG_LEN],
        telemetry_buf: [0.0; TELEMETRY_LEN],
        custom_buf: Vec::new(),
        atlas_cp_buf: Vec::new(),
        export_buf: Vec::new(),
    });
    w.sync_telemetry();
    Box::into_raw(w)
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
pub unsafe extern "C" fn eye_telemetry_ptr(ptr: *const WasmEye) -> *const f32 {
    (*ptr).telemetry_buf.as_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_apply_config(ptr: *mut WasmEye) {
    (*ptr).apply_config_buf();
}

#[no_mangle]
pub unsafe extern "C" fn eye_custom_glyphs_ptr(ptr: *mut WasmEye, len: u32) -> *mut u32 {
    let w = &mut *ptr;
    w.custom_buf.resize(len as usize, ' ' as u32);
    w.custom_buf.as_mut_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_commit_custom_glyphs(ptr: *mut WasmEye, len: u32) {
    let w = &mut *ptr;
    w.custom_buf.truncate(len as usize);
    w.engine.renderer.custom_ramp.clear();
    w.engine.renderer.custom_ramp.extend_from_slice(&w.custom_buf);
}

#[no_mangle]
pub unsafe extern "C" fn eye_set_emotion(ptr: *mut WasmEye, id: u32, intensity: f32, is_preview: u32) -> u32 {
    let w = &mut *ptr;
    let emo = EmotionId::from_u32(id);
    let preview = is_preview != 0;
    let int_opt = if intensity.is_finite() && intensity >= 0.0 { Some(intensity) } else { None };
    let (changed, _) = w.engine.animation.emotions.set_emotion(emo, int_opt, preview);
    if changed && !preview {
        let a = &mut w.engine.animation;
        a.behavior.on_emotion_change(a.time, emo, a.yaw, a.pitch, &mut a.rng);
    }
    if changed { 1 } else { 0 }
}

#[no_mangle]
pub unsafe extern "C" fn eye_clear_preview(ptr: *mut WasmEye) {
    (*ptr).engine.animation.emotions.clear_preview();
}

#[no_mangle]
pub unsafe extern "C" fn eye_set_intensity(ptr: *mut WasmEye, intensity: f32) {
    (*ptr).engine.animation.emotions.set_intensity(intensity);
}

#[no_mangle]
pub unsafe extern "C" fn eye_pulse_emotion(ptr: *mut WasmEye, id: u32, strength: f32, decay_tau: f32) {
    (*ptr).engine.animation.emotions.pulse(EmotionId::from_u32(id), strength, decay_tau);
}

#[no_mangle]
pub unsafe extern "C" fn eye_blink(ptr: *mut WasmEye, depth: f32, slow: f32) -> f32 {
    (*ptr).engine.animation.blink(depth, slow).unwrap_or(-1.0)
}

#[no_mangle]
pub unsafe extern "C" fn eye_double_blink(ptr: *mut WasmEye) -> f32 {
    (*ptr).engine.animation.double_blink().unwrap_or(-1.0)
}

#[no_mangle]
pub unsafe extern "C" fn eye_trigger_tear(ptr: *mut WasmEye) {
    (*ptr).engine.animation.trigger_tear();
}

#[no_mangle]
pub unsafe extern "C" fn eye_startle(ptr: *mut WasmEye, intensity: f32) {
    let a = &mut (*ptr).engine.animation;
    a.flinch_stimulus(intensity, 0.9);
    a.emotions.pulse(EmotionId::Shock, intensity.clamp(0.25, 1.0), 0.78);
}

#[no_mangle]
pub unsafe extern "C" fn eye_poke(ptr: *mut WasmEye) {
    let a = &mut (*ptr).engine.animation;
    a.flinch_stimulus(1.0, 0.85);
    a.blink(1.0, 0.72);
    a.emotions.pulse(EmotionId::Rage, 0.68, 1.15);
}

#[no_mangle]
pub unsafe extern "C" fn eye_dilate(ptr: *mut WasmEye, amount: f32) {
    (*ptr).engine.animation.dilate(amount);
}

#[no_mangle]
pub unsafe extern "C" fn eye_reboot(ptr: *mut WasmEye) {
    (*ptr).engine.animation.reboot();
}

#[no_mangle]
pub unsafe extern "C" fn eye_set_near_focus(ptr: *mut WasmEye, v: f32) {
    (*ptr).engine.animation.near_focus = v;
}

#[no_mangle]
pub unsafe extern "C" fn eye_notice_pointer(ptr: *mut WasmEye, yaw: f32, pitch: f32) {
    let e = &mut (*ptr).engine;
    let mode = e.config.behavior;
    let a = &mut e.animation;
    a.behavior.notice_cursor(a.time, yaw, pitch, mode, &mut a.rng);
}

#[no_mangle]
pub unsafe extern "C" fn eye_notice_typing(ptr: *mut WasmEye, char_count: u32) {
    let a = &mut (*ptr).engine.animation;
    a.behavior.notice_typing(a.time, char_count, &mut a.rng);
}

#[no_mangle]
pub unsafe extern "C" fn eye_look_at(ptr: *mut WasmEye, yaw: f32, pitch: f32, duration: f32, pin: u32) {
    let a = &mut (*ptr).engine.animation;
    a.behavior.look_at(a.time, yaw, pitch, a.yaw, a.pitch, duration, ACT_POINTED, pin != 0, &mut a.rng);
}

#[no_mangle]
pub unsafe extern "C" fn eye_clear_gaze(ptr: *mut WasmEye) {
    (*ptr).engine.animation.behavior.clear_manual();
}

#[no_mangle]
pub unsafe extern "C" fn eye_step(ptr: *mut WasmEye, dt: f32) {
    let w = &mut *ptr;
    w.engine.step(dt);
    w.sync_telemetry();
}

#[no_mangle]
pub unsafe extern "C" fn eye_shade(
    ptr: *mut WasmEye,
    cols: u32,
    rows: u32,
    w: f32,
    h: f32,
    cell_w: f32,
    cell_h: f32,
    zoom: f32,
) {
    let we = &mut *ptr;
    let view = RenderView { w, h, cell_w, cell_h, zoom };
    we.engine.shade(cols as usize, rows as usize, view);
    we.sync_telemetry();
}

#[no_mangle]
pub unsafe extern "C" fn eye_shade_snapshot(
    ptr: *mut WasmEye,
    emotion_id: u32,
    intensity: f32,
    yaw: f32,
    cols: u32,
    rows: u32,
    w: f32,
    h: f32,
    cell_w: f32,
    cell_h: f32,
    zoom: f32,
) {
    let we = &mut *ptr;
    let emo = EmotionId::from_u32(emotion_id);
    let pose = create_snapshot_pose(emo, intensity, yaw, None);
    let view = RenderView { w, h, cell_w, cell_h, zoom };
    we.engine.renderer.shade(cols as usize, rows as usize, view, &pose, &we.engine.config);
    we.telemetry_buf[22] = we.engine.renderer.cols as f32;
    we.telemetry_buf[23] = we.engine.renderer.rows as f32;
}

// Glyph atlas upload & software RGBA compositing
#[no_mangle]
pub unsafe extern "C" fn eye_atlas_cp_ptr(ptr: *mut WasmEye, count: u32) -> *mut u32 {
    let w = &mut *ptr;
    w.atlas_cp_buf.resize(count as usize, 0);
    w.atlas_cp_buf.as_mut_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_atlas_alloc_alpha(ptr: *mut WasmEye, cell_w: u32, cell_h: u32, count: u32) -> *mut u8 {
    let w = &mut *ptr;
    w.atlas_cp_buf.truncate(count as usize);
    w.engine.renderer.atlas.set_metadata(cell_w as usize, cell_h as usize, &w.atlas_cp_buf);
    w.engine.renderer.atlas.alpha.as_mut_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_composite_ascii(ptr: *mut WasmEye) -> u32 {
    let e = &mut (*ptr).engine;
    e.renderer.composite_ascii(&e.config) as u32
}

#[no_mangle]
pub unsafe extern "C" fn eye_rgba_ptr(ptr: *const WasmEye) -> *const u8 {
    (*ptr).engine.renderer.rgba.as_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_rgba_w(ptr: *const WasmEye) -> u32 {
    (*ptr).engine.renderer.rgba_w as u32
}

#[no_mangle]
pub unsafe extern "C" fn eye_rgba_h(ptr: *const WasmEye) -> u32 {
    (*ptr).engine.renderer.rgba_h as u32
}

#[no_mangle]
pub unsafe extern "C" fn eye_ox(ptr: *const WasmEye) -> f32 {
    (*ptr).engine.renderer.ox
}

#[no_mangle]
pub unsafe extern "C" fn eye_oy(ptr: *const WasmEye) -> f32 {
    (*ptr).engine.renderer.oy
}

#[no_mangle]
pub unsafe extern "C" fn eye_step_x(ptr: *const WasmEye) -> f32 {
    (*ptr).engine.renderer.step_x
}

#[no_mangle]
pub unsafe extern "C" fn eye_step_y(ptr: *const WasmEye) -> f32 {
    (*ptr).engine.renderer.step_y
}

#[no_mangle]
pub unsafe extern "C" fn eye_glyphs_ptr(ptr: *const WasmEye) -> *const u32 {
    (*ptr).engine.renderer.glyphs.as_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_fg_ptr(ptr: *const WasmEye) -> *const u8 {
    (*ptr).engine.renderer.fg.as_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_bg_ptr(ptr: *const WasmEye) -> *const u8 {
    (*ptr).engine.renderer.bg.as_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_has_bg_ptr(ptr: *const WasmEye) -> *const u8 {
    (*ptr).engine.renderer.has_bg.as_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn eye_export_text(ptr: *mut WasmEye) -> u32 {
    let w = &mut *ptr;
    w.export_buf = w.engine.renderer.to_text().into_bytes();
    w.export_buf.len() as u32
}

#[no_mangle]
pub unsafe extern "C" fn eye_export_ansi(ptr: *mut WasmEye, color_mode: u32) -> u32 {
    let w = &mut *ptr;
    w.export_buf = w.engine.renderer.to_ansi(ColorModeId::from_u32(color_mode)).into_bytes();
    w.export_buf.len() as u32
}

#[no_mangle]
pub unsafe extern "C" fn eye_export_diff_ansi(ptr: *mut WasmEye) -> u32 {
    let w = &mut *ptr;
    w.export_buf = w.engine.renderer.to_diff_ansi().into_bytes();
    w.export_buf.len() as u32
}

#[no_mangle]
pub unsafe extern "C" fn eye_export_ptr(ptr: *const WasmEye) -> *const u8 {
    (*ptr).export_buf.as_ptr()
}
