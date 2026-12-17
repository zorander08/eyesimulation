//! Thin WebAssembly bindings exposing `uncanny-core` with zero-copy buffer pointers.

use uncanny_core::{
    AnatomyId, BehaviorModeId, ColorModeId, EmotionId, EyeConfig, EyeController, EyeRenderer,
    IrisId, PixelSubMode, RenderModeId, RenderView, SkinId,
};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct WasmEyeEngine {
    controller: EyeController,
    renderer: EyeRenderer,
    last_ansi: String,
    last_text: String,
}

#[wasm_bindgen]
impl WasmEyeEngine {
    #[wasm_bindgen(constructor)]
    pub fn new(initial_config_json: Option<String>, seed: Option<u32>) -> Self {
        let mut cfg = EyeConfig::default();
        if let Some(j) = initial_config_json {
            if let Ok(parsed) = serde_json::from_str::<EyeConfig>(&j) {
                cfg = parsed;
            }
        }
        Self {
            controller: EyeController::new(cfg, seed.unwrap_or(1977)),
            renderer: EyeRenderer::new(),
            last_ansi: String::new(),
            last_text: String::new(),
        }
    }

    pub fn get_default_config_json() -> String {
        serde_json::to_string(&EyeConfig::default()).unwrap_or_else(|_| "{}".into())
    }

    pub fn get_config_json(&self) -> String {
        serde_json::to_string(&self.controller.config).unwrap_or_else(|_| "{}".into())
    }

    pub fn set_config_json(&mut self, json: &str) -> bool {
        self.controller.set_config_json(json).is_ok()
    }

    pub fn get_telemetry_json(&self) -> String {
        serde_json::to_string(&self.controller.telemetry()).unwrap_or_else(|_| "{}".into())
    }

    pub fn set_anatomy(&mut self, name: &str, sync_look: Option<bool>) -> bool {
        if let Some(a) = AnatomyId::from_name(name) {
            self.controller.set_anatomy(a, sync_look);
            true
        } else {
            false
        }
    }

    pub fn reset_anatomy(&mut self, name: &str) {
        if let Some(a) = AnatomyId::from_name(name) {
            self.controller.reset_anatomy(a);
        }
    }

    pub fn set_emotion(&mut self, name: &str, intensity: Option<f32>) -> bool {
        if let Some(e) = EmotionId::from_name(name) {
            self.controller.set_emotion(e, intensity);
            true
        } else {
            false
        }
    }

    pub fn pulse_emotion(&mut self, name: &str, strength: f32, decay_sec: f32) {
        if let Some(e) = EmotionId::from_name(name) {
            self.controller
                .animation
                .emotions
                .pulse(e, strength, decay_sec);
        }
    }

    pub fn set_preview_json(
        &mut self,
        emotion: Option<String>,
        iris: Option<String>,
        skin: Option<String>,
        color_mode: Option<String>,
        render_mode: Option<String>,
    ) {
        self.controller.set_preview(
            emotion.as_deref().and_then(EmotionId::from_name),
            iris.as_deref().and_then(IrisId::from_name),
            skin.as_deref().and_then(SkinId::from_name),
            color_mode.as_deref().and_then(ColorModeId::from_name),
            render_mode.as_deref().and_then(RenderModeId::from_name),
        );
    }

    pub fn clear_preview(&mut self) {
        self.controller.clear_preview();
    }

    pub fn set_render_mode(&mut self, name: &str) -> bool {
        if let Some(m) = RenderModeId::from_name(name) {
            self.controller.set_render_mode(m);
            true
        } else {
            false
        }
    }

    pub fn toggle_pixel_mode(&mut self, force: Option<bool>) {
        self.controller.toggle_pixel_mode(force);
    }

    pub fn set_behavior(&mut self, name: &str) -> bool {
        if let Some(b) = BehaviorModeId::from_name(name) {
            self.controller.config.behavior = b;
            if b != BehaviorModeId::Manual {
                self.controller.animation.behavior.clear_override();
            }
            true
        } else {
            false
        }
    }

    pub fn notice_pointer(&mut self, nx: f32, ny: f32) {
        self.controller.animation.behavior.notice_pointer(nx, ny);
    }

    pub fn notice_typing(&mut self, len: usize) {
        self.controller.animation.behavior.notice_typing(len);
    }

    pub fn look_at(&mut self, yaw: f32, pitch: f32, duration: f32, pin: bool) {
        self.controller
            .animation
            .behavior
            .set_look_at(yaw, pitch, duration, pin, None);
    }

    pub fn set_target(&mut self, nx: f32, ny: f32, duration: f32, pin: bool) {
        self.controller
            .animation
            .behavior
            .set_look_at(nx * 0.62, ny * 0.38, duration, pin, None);
    }

    pub fn clear_gaze(&mut self) {
        self.controller.animation.behavior.clear_override();
    }

    pub fn blink(&mut self, depth: f32, slow: f32, double: bool) {
        if double {
            self.controller.animation.double_blink();
        } else {
            self.controller.animation.blink(depth, slow);
        }
    }

    pub fn startle(&mut self, intensity: f32) {
        self.controller.animation.startle(intensity);
    }

    pub fn poke(&mut self) {
        self.controller.animation.poke();
    }

    pub fn dilate(&mut self, amount: f32) {
        self.controller.animation.dilate(amount);
    }

    pub fn trigger_tear(&mut self) {
        self.controller
            .animation
            .trigger_tear(&self.controller.config);
    }

    pub fn set_paused(&mut self, paused: bool) {
        self.controller.animation.paused = paused;
    }

    pub fn set_near_focus(&mut self, v: f32) {
        self.controller.animation.near_focus = v;
    }

    pub fn reboot(&mut self) {
        self.controller.animation.reboot();
    }

    pub fn reset(&mut self) {
        self.controller.reset();
    }

    pub fn apply_preset(&mut self, id: &str) -> bool {
        let ok = uncanny_core::presets::apply_builtin_preset(id, &mut self.controller.config);
        if ok {
            self.controller.animation.clear_tears();
        }
        ok
    }

    pub fn execute_command_json(&mut self, cmd: &str) -> String {
        let res = self.controller.execute_command(cmd);
        serde_json::to_string(&res).unwrap_or_else(|_| r#"{"ok":false,"message":"error"}"#.into())
    }

    pub fn snap_steady(&mut self) {
        self.controller
            .animation
            .snap_steady(&self.controller.config);
    }

    pub fn record_stats(&mut self, fps: f32, frame_ms: f32) {
        self.controller.fps = fps;
        self.controller.frame_ms = frame_ms;
        self.controller.cols = if self.renderer.last_is_pixel {
            self.renderer.pix_w
        } else {
            self.renderer.cols
        };
        self.controller.rows = if self.renderer.last_is_pixel {
            self.renderer.pix_h
        } else {
            self.renderer.rows
        };
    }

    /// Single-call simulation step + shading pass (minimizes JS/WASM boundary overhead).
    #[allow(clippy::too_many_arguments)]
    pub fn step_and_render(
        &mut self,
        dt: f32,
        cols: usize,
        rows: usize,
        w: f32,
        h: f32,
        cell_w: f32,
        cell_h: f32,
        zoom: f32,
    ) {
        let pose = self.controller.step(dt);
        let eff = self.controller.effective_config();
        let view = RenderView {
            w,
            h,
            cell_w,
            cell_h,
            zoom,
        };
        self.renderer.shade(cols, rows, view, &pose, &eff);
    }

    /// Renders a static steady-state thumbnail for a supplied JSON config (without disturbing live animation).
    pub fn render_thumbnail(
        &mut self,
        config_json: &str,
        w: usize,
        h: usize,
        is_pixel: bool,
    ) -> bool {
        let Ok(mut cfg) = serde_json::from_str::<EyeConfig>(config_json) else {
            return false;
        };
        cfg.sanitize();
        if is_pixel {
            cfg.render_mode = RenderModeId::Pixel;
            cfg.pixel_mode = PixelSubMode::Halfblock;
            cfg.pixel_smoothing = true;
            cfg.pixel_dither = false;
        }
        let mut anim = uncanny_core::animation::AnimationEngine::with_seed(1977);
        anim.snap_steady(&cfg);
        let pose = anim.snapshot_pose();
        let rows = (h / 2).max(8);
        let view = RenderView {
            w: w as f32,
            h: h as f32,
            cell_w: 1.0,
            cell_h: 2.0,
            zoom: 1.0,
        };
        self.renderer.shade(w.max(24), rows, view, &pose, &cfg);
        true
    }

    pub fn last_is_pixel(&self) -> bool {
        self.renderer.last_is_pixel
    }
    pub fn cols(&self) -> usize {
        self.renderer.cols
    }
    pub fn rows(&self) -> usize {
        self.renderer.rows
    }
    pub fn pix_w(&self) -> usize {
        self.renderer.pix_w
    }
    pub fn pix_h(&self) -> usize {
        self.renderer.pix_h
    }
    pub fn ox(&self) -> f32 {
        self.renderer.ox
    }
    pub fn oy(&self) -> f32 {
        self.renderer.oy
    }
    pub fn pix_ox(&self) -> f32 {
        self.renderer.pix_ox
    }
    pub fn pix_oy(&self) -> f32 {
        self.renderer.pix_oy
    }
    pub fn pix_step_x(&self) -> f32 {
        self.renderer.pix_step_x
    }
    pub fn pix_step_y(&self) -> f32 {
        self.renderer.pix_step_y
    }

    // Zero-copy linear memory pointers
    pub fn pixel_rgba_ptr(&self) -> *const u8 {
        self.renderer.pixel_rgba.as_ptr()
    }
    pub fn pixel_rgba_len(&self) -> usize {
        self.renderer.pixel_rgba.len()
    }
    pub fn ascii_bg_rgba_ptr(&self) -> *const u8 {
        self.renderer.ascii_bg_rgba.as_ptr()
    }
    pub fn ascii_bg_rgba_len(&self) -> usize {
        self.renderer.ascii_bg_rgba.len()
    }
    pub fn ascii_fg_rgb_ptr(&self) -> *const u8 {
        self.renderer.ascii_fg_rgb.as_ptr()
    }
    pub fn ascii_fg_rgb_len(&self) -> usize {
        self.renderer.ascii_fg_rgb.len()
    }
    pub fn ascii_chars_ptr(&self) -> *const u32 {
        self.renderer.ascii_chars.as_ptr()
    }
    pub fn ascii_chars_len(&self) -> usize {
        self.renderer.ascii_chars.len()
    }

    pub fn export_ansi(&mut self, mode: Option<String>) -> String {
        let m = mode
            .as_deref()
            .and_then(ColorModeId::from_name)
            .unwrap_or(self.controller.config.color_mode);
        self.last_ansi = self.renderer.to_ansi(m);
        self.last_ansi.clone()
    }

    pub fn export_text(&mut self) -> String {
        self.last_text = self.renderer.to_text();
        self.last_text.clone()
    }
}
