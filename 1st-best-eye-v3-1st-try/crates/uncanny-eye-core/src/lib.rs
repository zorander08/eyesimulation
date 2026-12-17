//! UNCANNY EYE — unified modular Rust simulation & rendering core.

pub mod anatomy;
pub mod animation;
pub mod behavior;
pub mod config;
pub mod emotions;
pub mod glyphs;
pub mod math;
pub mod palettes;
pub mod renderer;
pub mod skin;
pub mod types;

use crate::animation::{build_static_pose, AnimationEngine};
use crate::config::sanitize_config;
use crate::math::{clamp, luma_01};
use crate::renderer::EyeRenderer;
use crate::skin::resolve_skin_palette;
use crate::types::{
    ActivityCode, AnatomyId, BehaviorModeId, ColorModeId, EmotionId, EyeConfig, EyePose,
    RenderView, SkinSettings, Telemetry,
};

/// High-level facade owning configuration, animation, emotion, behavior, and renderer buffers.
pub struct UncannyEyeEngine {
    pub config: EyeConfig,
    pub animation: AnimationEngine,
    pub renderer: EyeRenderer,
    pub last_pose: EyePose,
    pub preview_emotion: Option<EmotionId>,
}

impl UncannyEyeEngine {
    pub fn new(seed: u64) -> Self {
        let config = EyeConfig::default();
        let animation = AnimationEngine::new(seed);
        let last_pose = build_static_pose(&config, None);
        Self {
            config,
            animation,
            renderer: EyeRenderer::new(),
            last_pose,
            preview_emotion: None,
        }
    }

    pub fn set_seed(&mut self, seed: u64) {
        self.animation.rng = crate::math::Rng::new(seed);
    }

    pub fn apply_config(&mut self, mut next: EyeConfig) {
        sanitize_config(&mut next);
        let anatomy_changed = next.anatomy != self.config.anatomy;
        let emotion_changed = next.emotion != self.config.emotion;
        let behavior_changed = next.behavior != self.config.behavior;
        self.config = next;

        if anatomy_changed {
            self.animation.clear_tears();
        }
        if behavior_changed {
            self.animation
                .behavior
                .on_mode_change(self.animation.time, self.config.behavior);
        }
        self.animation
            .emotions
            .set_emotion(self.config.emotion, Some(self.config.intensity));
        if emotion_changed {
            self.animation.behavior.on_emotion_change(
                self.animation.time,
                self.config.emotion,
                self.animation.yaw,
                self.animation.pitch,
                &mut self.animation.rng,
            );
        }
    }

    pub fn set_anatomy(&mut self, anatomy: AnatomyId) {
        if self.config.anatomy != anatomy {
            self.config.anatomy = anatomy;
            self.animation.clear_tears();
        }
    }

    pub fn set_emotion(&mut self, emotion: EmotionId, intensity: Option<f32>, instant: bool) {
        self.config.emotion = emotion;
        if let Some(v) = intensity {
            self.config.intensity = clamp(v, 0.0, 1.0);
        }
        let changed = self
            .animation
            .emotions
            .set_emotion(emotion, Some(self.config.intensity));
        if instant {
            self.animation.emotions.snap_to_target();
        }
        if changed {
            self.animation.behavior.on_emotion_change(
                self.animation.time,
                emotion,
                self.animation.yaw,
                self.animation.pitch,
                &mut self.animation.rng,
            );
        }
    }

    pub fn set_behavior(&mut self, mode: BehaviorModeId) {
        self.config.behavior = mode;
        self.animation
            .behavior
            .on_mode_change(self.animation.time, mode);
    }

    pub fn set_preview_emotion(&mut self, emotion: Option<EmotionId>) {
        self.preview_emotion = emotion;
    }

    pub fn notice_cursor(&mut self, yaw: f32, pitch: f32) {
        self.animation.behavior.notice_cursor(
            self.animation.time,
            yaw,
            pitch,
            self.config.behavior,
            &mut self.animation.rng,
        );
    }

    pub fn look_at(&mut self, yaw: f32, pitch: f32, duration: f32, pin: bool) {
        self.animation.behavior.look_at(
            self.animation.time,
            yaw,
            pitch,
            self.animation.yaw,
            self.animation.pitch,
            duration,
            if pin {
                ActivityCode::ManualHold
            } else {
                ActivityCode::LookingAtPoint
            },
            pin,
            &mut self.animation.rng,
        );
    }

    pub fn clear_gaze(&mut self) {
        self.animation.behavior.clear_manual();
    }

    pub fn blink(&mut self, depth: f32, slow: f32) {
        self.animation.blink(depth, slow);
    }

    pub fn startle(&mut self, strength: f32) {
        self.animation.startle(strength);
    }

    pub fn poke(&mut self) {
        self.animation.poke();
    }

    pub fn trigger_tear(&mut self) {
        self.animation.trigger_tear(&self.config);
    }

    pub fn set_paused(&mut self, paused: bool) {
        self.animation.paused = paused;
    }

    pub fn reboot(&mut self) {
        self.animation.reboot();
    }

    pub fn set_custom_glyphs(&mut self, raw: &str, auto_sort: bool, invert: bool) {
        self.config.custom_glyphs_invert = invert;
        self.renderer.set_custom_glyphs(raw, auto_sort, invert);
    }

    pub fn step(&mut self, dt: f32) -> bool {
        let (pose, decayed) = self.animation.step(dt, &self.config, self.preview_emotion);
        if decayed {
            self.config.emotion = EmotionId::Neutral;
            self.config.intensity = 0.9;
        }
        self.last_pose = pose;
        decayed
    }

    pub fn render_ascii(&mut self, cols: usize, rows: usize, view: RenderView) {
        self.renderer
            .render_ascii(cols, rows, view, &self.last_pose, &self.config);
    }

    pub fn render_pixel(&mut self, pw: usize, ph: usize, view: RenderView) {
        self.renderer
            .render_pixel(pw, ph, view, &self.last_pose, &self.config);
    }

    /// Renders a deterministic static frame (ideal for thumbnails & CLI `--once`).
    pub fn render_static_pixel(
        &mut self,
        pw: usize,
        ph: usize,
        zoom: f32,
        emotion_override: Option<EmotionId>,
    ) {
        let pose = build_static_pose(&self.config, emotion_override);
        let view = RenderView {
            width: pw as f32,
            height: ph as f32,
            cell_w: 1.0,
            cell_h: 1.0,
            zoom,
        };
        self.renderer
            .render_pixel(pw, ph, view, &pose, &self.config);
        self.last_pose = pose;
    }

    pub fn render_static_ascii(
        &mut self,
        cols: usize,
        rows: usize,
        cell_w: f32,
        cell_h: f32,
        zoom: f32,
        emotion_override: Option<EmotionId>,
    ) {
        let pose = build_static_pose(&self.config, emotion_override);
        let view = RenderView {
            width: cols as f32 * cell_w,
            height: rows as f32 * cell_h,
            cell_w,
            cell_h,
            zoom,
        };
        self.renderer
            .render_ascii(cols, rows, view, &pose, &self.config);
        self.last_pose = pose;
    }

    pub fn export_ansi(&self, mode: ColorModeId) -> String {
        self.renderer.export_ansi(mode)
    }

    pub fn export_text(&self) -> String {
        self.renderer.export_text()
    }

    pub fn telemetry(&self) -> Telemetry {
        let (cols, rows) = if self.renderer.last_is_pixel {
            (self.renderer.pix_w as u32, self.renderer.pix_h as u32)
        } else {
            (self.renderer.cols as u32, self.renderer.rows as u32)
        };
        Telemetry {
            anatomy: self.config.anatomy as u8,
            emotion: self.animation.emotions.target as u8,
            intensity: self.animation.emotions.intensity,
            activity: self.animation.behavior.activity as u8,
            reading_line: self.animation.behavior.reading_line + 1,
            yaw: self.last_pose.yaw,
            pitch: self.last_pose.pitch,
            pupil_mm: clamp(self.last_pose.pupil * 9.6, 1.2, 8.9),
            pupil_shape_kind: self.animation.classify_pupil_shape(&self.config) as u8,
            lid: self.last_pose.lid,
            tear_pool: self.last_pose.tear_pool,
            blink_count: self.animation.blink_count,
            saccade_count: self.animation.behavior.saccade_count,
            heart_morph: self.last_pose.profile.heart_morph,
            rage_slit: self.last_pose.profile.rage_slit,
            cols,
            rows,
        }
    }

    /// Utility helper returning resolved swatch RGB for a given `SkinSettings`.
    pub fn preview_skin_base(settings: &SkinSettings) -> ([f32; 3], f32) {
        let s = resolve_skin_palette(settings);
        (s.base, luma_01(s.base))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::{RenderModeId, SkinId};

    #[test]
    fn deterministic_simulation_with_same_seed() {
        let mut a = UncannyEyeEngine::new(12345);
        let mut b = UncannyEyeEngine::new(12345);
        a.set_emotion(EmotionId::Rage, Some(0.95), false);
        b.set_emotion(EmotionId::Rage, Some(0.95), false);
        for _ in 0..90 {
            a.step(1.0 / 60.0);
            b.step(1.0 / 60.0);
        }
        assert_eq!(a.last_pose.yaw, b.last_pose.yaw);
        assert_eq!(a.last_pose.pitch, b.last_pose.pitch);
        assert_eq!(a.last_pose.pupil, b.last_pose.pupil);
        assert_eq!(a.last_pose.profile.rage_slit, b.last_pose.profile.rage_slit);
        assert!(a.last_pose.profile.rage_slit > 0.85);
    }

    #[test]
    fn love_dilation_is_dramatic_and_bounded() {
        let mut eng = UncannyEyeEngine::new(7);
        eng.set_anatomy(AnatomyId::Feminine);
        eng.set_emotion(EmotionId::Love, Some(1.0), true);
        eng.render_static_pixel(64, 40, 1.0, None);
        assert!(
            eng.last_pose.pupil >= 0.80,
            "love pupil should fill most of iris: {}",
            eng.last_pose.pupil
        );
        assert!(
            eng.last_pose.pupil <= 0.925,
            "love pupil must never overflow iris: {}",
            eng.last_pose.pupil
        );
    }

    #[test]
    fn all_key_combinations_render_cleanly_in_pixel_and_ascii() {
        let mut eng = UncannyEyeEngine::new(99);
        for anatomy in [AnatomyId::Entity, AnatomyId::Masculine, AnatomyId::Feminine] {
            for emotion in [
                EmotionId::Neutral,
                EmotionId::Rage,
                EmotionId::Love,
                EmotionId::StronglyInLove,
                EmotionId::Sadness,
                EmotionId::Dream,
            ] {
                eng.set_anatomy(anatomy);
                eng.set_emotion(emotion, Some(1.0), true);
                eng.config.skin.preset = SkinId::DeepBlack;
                eng.render_static_pixel(80, 50, 1.0, None);
                assert_eq!(eng.renderer.rgba.len(), 80 * 50 * 4);
                eng.config.skin.preset = SkinId::PorcelainWhite;
                eng.config.render_mode = RenderModeId::Ascii;
                eng.render_static_ascii(64, 24, 8.0, 16.0, 1.0, None);
                let txt = eng.export_text();
                assert!(!txt.trim().is_empty());
            }
        }
    }

    #[test]
    fn strongly_in_love_emits_heart_ascii_and_transitions_smoothly() {
        let mut eng = UncannyEyeEngine::new(11);
        eng.set_anatomy(AnatomyId::Masculine);
        eng.set_emotion(EmotionId::StronglyInLove, Some(1.0), false);
        let mut prev = 0.0f32;
        for _ in 0..45 {
            eng.step(1.0 / 60.0);
            assert!(eng.last_pose.profile.heart_morph >= prev - 1e-6);
            prev = eng.last_pose.profile.heart_morph;
        }
        assert!(prev > 0.65);
        eng.set_emotion(EmotionId::StronglyInLove, Some(1.0), true);
        eng.config.render_mode = RenderModeId::Extended;
        eng.render_static_ascii(96, 36, 7.0, 14.0, 1.15, None);
        let txt = eng.export_text();
        assert!(
            txt.contains('♥') || txt.contains('♡') || txt.contains('◆'),
            "expected heart glyph in extended ASCII"
        );
    }

    #[test]
    fn rage_slit_returns_smoothly_to_round() {
        let mut eng = UncannyEyeEngine::new(5);
        eng.set_anatomy(AnatomyId::Feminine);
        eng.set_emotion(EmotionId::Rage, Some(1.0), true);
        eng.step(0.016);
        assert!(eng.last_pose.profile.rage_slit > 0.9);
        eng.set_emotion(EmotionId::Neutral, Some(0.9), false);
        for _ in 0..180 {
            eng.step(1.0 / 60.0);
        }
        assert!(eng.last_pose.profile.rage_slit < 0.05);
    }
}
