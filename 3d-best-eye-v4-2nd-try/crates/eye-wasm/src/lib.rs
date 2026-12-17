//! WebAssembly bindings exposing `eye-core` to the browser with direct
//! linear-memory buffer pointers (zero per-pixel JS allocation).

use wasm_bindgen::prelude::*;

use eye_core::types::{AnatomyId, EmotionId, EyeConfig};
use eye_core::EyeEngine;

#[wasm_bindgen]
pub struct WasmEyeEngine {
    inner: EyeEngine,
}

#[wasm_bindgen]
impl WasmEyeEngine {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32, initial_json: Option<String>) -> Self {
        let initial = initial_json
            .as_deref()
            .and_then(|s| serde_json::from_str::<EyeConfig>(s).ok());
        Self {
            inner: EyeEngine::new(seed, initial),
        }
    }

    pub fn step(&mut self, dt: f32) {
        self.inner.step(dt);
    }

    pub fn render(&mut self, view_w: f32, view_h: f32, cols: usize, rows: usize) {
        self.inner.render(view_w, view_h, cols, rows);
    }

    pub fn set_paused(&mut self, paused: bool) {
        self.inner.paused = paused;
    }

    pub fn snap_emotion(&mut self) {
        self.inner.snap_emotion();
    }

    pub fn get_config_json(&self) -> String {
        serde_json::to_string(&self.inner.config).unwrap_or_else(|_| "{}".to_string())
    }

    pub fn patch_config_json(&mut self, patch_json: &str) -> Result<String, JsValue> {
        self.inner
            .patch_config_json(patch_json)
            .map_err(|e| JsValue::from_str(&e))
    }

    pub fn set_preview_json(&mut self, patch_json: Option<String>) -> Result<(), JsValue> {
        self.inner
            .set_preview_json(patch_json.as_deref())
            .map_err(|e| JsValue::from_str(&e))
    }

    pub fn set_anatomy(&mut self, anatomy: &str, apply_look: Option<bool>) -> bool {
        if let Some(a) = AnatomyId::parse(anatomy) {
            self.inner.set_anatomy(a, apply_look);
            true
        } else {
            false
        }
    }

    pub fn reset_anatomy(&mut self, anatomy: &str) -> bool {
        if let Some(a) = AnatomyId::parse(anatomy) {
            self.inner.reset_anatomy(a);
            true
        } else {
            false
        }
    }

    pub fn toggle_pixel_mode(&mut self, to_pixel: Option<bool>) {
        self.inner.toggle_pixel_mode(to_pixel);
    }

    pub fn set_pointer(&mut self, yaw: f32, pitch: f32, active: bool) {
        let t = self.inner.animation.time;
        self.inner
            .animation
            .behavior
            .set_pointer(t, yaw, pitch, active);
    }

    pub fn set_manual_gaze(&mut self, yaw: f32, pitch: f32) {
        self.inner.animation.behavior.set_manual(yaw, pitch);
    }

    pub fn look_at(&mut self, yaw: f32, pitch: f32, duration: f32, label: Option<String>) {
        let t = self.inner.animation.time;
        self.inner
            .animation
            .behavior
            .look_at(t, yaw, pitch, duration, label.as_deref());
    }

    pub fn clear_gaze(&mut self) {
        self.inner.animation.behavior.clear_override();
    }

    pub fn blink(&mut self, depth: f32) {
        let slow = self.inner.animation.emotions.current.blink_slow;
        self.inner.animation.trigger_blink(depth, slow);
    }

    pub fn double_blink(&mut self) {
        let slow = self.inner.animation.emotions.current.blink_slow;
        self.inner.animation.trigger_double_blink(slow);
    }

    pub fn startle(&mut self, intensity: f32) {
        self.inner.animation.trigger_startle(intensity);
    }

    pub fn poke(&mut self) {
        self.inner.animation.trigger_poke();
    }

    pub fn trigger_tear(&mut self) {
        let a = self.inner.config.anatomy;
        self.inner.animation.spawn_tear(a);
    }

    pub fn pulse_emotion(&mut self, emotion: &str, strength: f32, decay_tau: f32) -> bool {
        if let Some(e) = EmotionId::parse(emotion) {
            self.inner.animation.emotions.pulse(e, strength, decay_tau);
            true
        } else {
            false
        }
    }

    pub fn get_telemetry_json(&self) -> String {
        serde_json::to_string(&self.inner.telemetry()).unwrap_or_else(|_| "{}".to_string())
    }

    pub fn execute_command_json(&mut self, cmd: &str) -> String {
        let out = self.inner.execute_command(cmd);
        serde_json::to_string(&out)
            .unwrap_or_else(|_| r#"{"ok":false,"message":"error"}"#.to_string())
    }

    pub fn render_thumbnail(
        &mut self,
        w: usize,
        h: usize,
        anatomy: &str,
        emotion: Option<String>,
    ) -> Vec<u8> {
        let a = AnatomyId::parse(anatomy).unwrap_or(AnatomyId::Entity);
        let e = emotion.as_deref().and_then(EmotionId::parse);
        self.inner.render_thumbnail(w, h, a, e)
    }

    pub fn to_text(&self) -> String {
        self.inner.renderer.to_text()
    }

    pub fn to_ansi(&self) -> String {
        self.inner.renderer.to_ansi(self.inner.config.color_mode)
    }

    // ---- Zero-copy buffer pointers & dimensions ----

    pub fn is_pixel_mode(&self) -> bool {
        self.inner.renderer.last_render_mode.is_pixel()
    }

    pub fn cols(&self) -> usize {
        self.inner.renderer.cols
    }

    pub fn rows(&self) -> usize {
        self.inner.renderer.rows
    }

    pub fn pix_w(&self) -> usize {
        self.inner.renderer.pix_w
    }

    pub fn pix_h(&self) -> usize {
        self.inner.renderer.pix_h
    }

    pub fn rgba_ptr(&self) -> *const u8 {
        self.inner.renderer.rgba.as_ptr()
    }

    pub fn rgba_len(&self) -> usize {
        self.inner.renderer.rgba.len()
    }

    pub fn glyphs_ptr(&self) -> *const u32 {
        self.inner.renderer.cell_glyphs.as_ptr()
    }

    pub fn glyphs_len(&self) -> usize {
        self.inner.renderer.cell_glyphs.len()
    }

    pub fn fg_ptr(&self) -> *const u8 {
        self.inner.renderer.cell_fg.as_ptr()
    }

    pub fn bg_ptr(&self) -> *const u8 {
        self.inner.renderer.cell_bg.as_ptr()
    }

    pub fn void_bg_rgb(&self) -> u32 {
        let [r, g, b] = self.inner.renderer.last_void_bg;
        ((r as u32) << 16) | ((g as u32) << 8) | (b as u32)
    }
}
