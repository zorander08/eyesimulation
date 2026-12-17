//! `eye-core` — Pure-Rust procedural eye simulation & rendering engine for UNCANNY EYE.
//!
//! Visual model distribution:
//! - Masculine: `second-best-eye` (v2) cubic Bezier Hunter Eye
//! - Feminine: `3d-best-eye` (v3) Anime-Inspired Realism
//! - Entity: shared Gemini Carbon organic specimen

pub mod anatomy;
pub mod animation;
pub mod behavior;
pub mod emotions;
pub mod glyphs;
pub mod math;
pub mod palettes;
pub mod renderer;
pub mod shader;
pub mod skins;
pub mod types;

use crate::anatomy::describe_pupil_shape;
use crate::animation::AnimationEngine;
use crate::behavior::ActivityCode;
use crate::emotions::build_static_pose;
use crate::renderer::EyeRenderer;
use crate::types::{AnatomyId, BehaviorModeId, EmotionId, EyeConfig, EyePose, RenderView};

#[derive(Clone, Copy, Debug)]
pub struct TelemetrySnapshot {
    pub yaw: f32,
    pub pitch: f32,
    pub pupil_mm: f32,
    pub lid: f32,
    pub rage_weight: f32,
    pub love_weight: f32,
    pub heart_weight: f32,
    pub tear_pool: f32,
    pub activity_code: u8,
    pub activity_label: &'static str,
    pub pupil_shape_label: &'static str,
    pub blink_count: u32,
    pub saccade_count: u32,
    pub out_cols: usize,
    pub out_rows: usize,
}

/// High-level self-contained engine owning configuration, deterministic animation, and renderer.
pub struct EyeEngine {
    pub config: EyeConfig,
    pub animation: AnimationEngine,
    pub renderer: EyeRenderer,
    pub preview_emotion: Option<EmotionId>,
    pub last_pose: EyePose,
}

impl EyeEngine {
    pub fn new(seed: u32) -> Self {
        let config = EyeConfig::default();
        let last_pose = build_static_pose(&config, None);
        Self {
            config,
            animation: AnimationEngine::new(seed),
            renderer: EyeRenderer::new(),
            preview_emotion: None,
            last_pose,
        }
    }

    pub fn set_anatomy(&mut self, anatomy: AnatomyId) {
        if self.config.anatomy != anatomy {
            self.config.anatomy = anatomy;
            self.animation.clear_tears();
        }
    }

    pub fn set_emotion(&mut self, emotion: EmotionId, intensity: Option<f32>) {
        self.config.emotion = emotion;
        if let Some(i) = intensity {
            self.config.intensity = math::clamp(i, 0.0, 1.0);
        }
        let (changed, _) = self
            .animation
            .emotions
            .set_emotion(emotion, Some(self.config.intensity));
        if changed {
            let t = self.animation.time;
            let y = self.animation.yaw;
            let p = self.animation.pitch;
            self.animation
                .behavior
                .on_emotion_change(t, emotion, y, p, &mut self.animation.rng);
        }
    }

    pub fn snap_emotion(&mut self, emotion: EmotionId, intensity: f32) {
        self.config.emotion = emotion;
        self.config.intensity = math::clamp(intensity, 0.0, 1.0);
        self.animation
            .emotions
            .snap_to(emotion, self.config.intensity);
        self.animation.skip_boot();
    }

    pub fn set_behavior(&mut self, mode: BehaviorModeId) {
        if self.config.behavior != mode {
            self.config.behavior = mode;
            let t = self.animation.time;
            self.animation.behavior.on_mode_change(t, mode);
        }
    }

    pub fn step(&mut self, dt: f32) -> bool {
        let (pose, decayed) = self.animation.step(dt, &self.config, self.preview_emotion);
        self.last_pose = pose;
        if decayed {
            self.config.emotion = EmotionId::Neutral;
            self.config.intensity = 0.9;
        }
        decayed
    }

    pub fn render(&mut self, cols: usize, rows: usize, view: RenderView) {
        self.renderer
            .shade(cols, rows, view, &self.last_pose, &self.config);
    }

    pub fn render_static(
        &mut self,
        cols: usize,
        rows: usize,
        view: RenderView,
        emotion_override: Option<EmotionId>,
    ) {
        let pose = build_static_pose(&self.config, emotion_override);
        self.last_pose = pose;
        self.renderer.shade(cols, rows, view, &pose, &self.config);
    }

    pub fn telemetry(&self) -> TelemetrySnapshot {
        let p = &self.last_pose;
        let params = &self.config.anatomy_params[self.config.anatomy.index()];
        let act = self.animation.behavior.activity;
        TelemetrySnapshot {
            yaw: p.yaw,
            pitch: p.pitch,
            pupil_mm: 1.5 + p.pupil * 7.2,
            lid: p.lid,
            rage_weight: p.profile.rage_weight,
            love_weight: p.profile.love_weight,
            heart_weight: p.profile.heart_weight,
            tear_pool: p.tear_pool,
            activity_code: act as u8,
            activity_label: act.label_ru(),
            pupil_shape_label: describe_pupil_shape(
                &p.profile,
                self.config.anatomy,
                params.pupil_mode,
                &self.config.pupil_reactions,
            ),
            blink_count: self.animation.blink_count,
            saccade_count: self.animation.behavior.saccade_count,
            out_cols: if self.renderer.last_is_pixel {
                self.renderer.pix_w
            } else {
                self.renderer.cols
            },
            out_rows: if self.renderer.last_is_pixel {
                self.renderer.pix_h
            } else {
                self.renderer.rows
            },
        }
    }

    pub fn notice_pointer(&mut self, nx: f32, ny: f32) {
        let yaw = math::clamp(nx, -1.05, 1.05) * 0.68;
        let pitch = math::clamp(ny, -1.05, 1.05) * 0.44;
        let t = self.animation.time;
        let mode = self.config.behavior;
        self.animation
            .behavior
            .notice_cursor(t, yaw, pitch, mode, &mut self.animation.rng);
    }

    pub fn notice_typing(&mut self, len: usize) {
        let t = self.animation.time;
        self.animation
            .behavior
            .notice_typing(t, len, &mut self.animation.rng);
    }

    pub fn look_at(&mut self, yaw: f32, pitch: f32, duration: f32, pin: bool) {
        let t = self.animation.time;
        let cy = self.animation.yaw;
        let cp = self.animation.pitch;
        self.animation.behavior.look_at(
            t,
            yaw,
            pitch,
            cy,
            cp,
            duration,
            ActivityCode::ManualHold,
            pin,
            &mut self.animation.rng,
        );
    }

    pub fn clear_gaze(&mut self) {
        self.animation.behavior.clear_manual();
    }

    pub fn startle(&mut self, intensity: f32) {
        let i = math::clamp(intensity, 0.1, 1.0);
        self.animation.flinch_stimulus(i, i * 0.8);
        self.animation.emotions.pulse(EmotionId::Shock, i, 0.75);
    }

    pub fn poke(&mut self) {
        self.animation.flinch_stimulus(1.0, 0.9);
        self.animation.blink(1.0, 0.62);
        self.animation.emotions.pulse(EmotionId::Shock, 0.85, 0.55);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::anatomy::pupil_field;
    use crate::emotions::emotion_profile;
    use crate::palettes::{transform_color, IRIS_COUNT};
    use crate::skins::{resolve_skin, SKINS, SKIN_COUNT};
    use crate::types::{
        CellRegion, ColorModeId, PupilReactionConfig, PupilShapeMode, RenderModeId, SkinAdjust,
    };

    #[test]
    fn deterministic_with_fixed_seed() {
        let mut a = EyeEngine::new(42);
        let mut b = EyeEngine::new(42);
        a.set_emotion(EmotionId::Fear, Some(0.85));
        b.set_emotion(EmotionId::Fear, Some(0.85));
        for _ in 0..120 {
            a.step(0.016);
            b.step(0.016);
        }
        let view = RenderView {
            w: 160.0,
            h: 100.0,
            cell_w: 2.0,
            cell_h: 4.0,
            zoom: 1.0,
        };
        a.render(80, 25, view);
        b.render(80, 25, view);
        assert_eq!(a.renderer.rgba, b.renderer.rgba);
        assert!((a.last_pose.yaw - b.last_pose.yaw).abs() < 1e-6);
        assert!((a.last_pose.pupil - b.last_pose.pupil).abs() < 1e-6);
    }

    #[test]
    fn rage_slit_narrows_pupil_on_human_profiles() {
        let reactions = PupilReactionConfig::default();
        let neutral = emotion_profile(EmotionId::Neutral);
        let rage = emotion_profile(EmotionId::Rage);
        for anatomy in [AnatomyId::Masculine, AnatomyId::Feminine, AnatomyId::Entity] {
            // Horizontal sample at (0.14, 0.0): inside neutral circle (r~0.37), outside razor rage slit
            let pn = pupil_field(
                0.14,
                0.0,
                0.0,
                0.37,
                &neutral,
                1.0,
                anatomy,
                PupilShapeMode::Auto,
                &reactions,
            );
            let pr = pupil_field(
                0.14,
                0.0,
                0.0,
                0.34,
                &rage,
                1.0,
                anatomy,
                PupilShapeMode::Auto,
                &reactions,
            );
            assert!(
                pn.pf < 1.0,
                "{anatomy:?} neutral should be inside at un=0.14"
            );
            assert!(
                pr.pf > 1.0,
                "{anatomy:?} rage slit should exclude un=0.14, got {}",
                pr.pf
            );
            // Center (0, 0) and vertical point (0, 0.48) inside rage slit
            let pr_mid = pupil_field(
                0.0,
                0.0,
                0.0,
                0.34,
                &rage,
                1.0,
                anatomy,
                PupilShapeMode::Auto,
                &reactions,
            );
            let pr_vert = pupil_field(
                0.0,
                0.48,
                core::f32::consts::FRAC_PI_2,
                0.34,
                &rage,
                1.0,
                anatomy,
                PupilShapeMode::Auto,
                &reactions,
            );
            assert!(pr_mid.pf < 1.0);
            assert!(
                pr_vert.pf < 1.0,
                "{anatomy:?} rage slit should extend vertically to vn=0.48, got {}",
                pr_vert.pf
            );
            // Must not exceed iris edge (0, 0.92)
            let pr_top = pupil_field(
                0.0,
                -0.92,
                -core::f32::consts::FRAC_PI_2,
                0.34,
                &rage,
                1.0,
                anatomy,
                PupilShapeMode::Auto,
                &reactions,
            );
            assert!(
                pr_top.pf > 1.0,
                "{anatomy:?} rage slit must stay inside iris"
            );
        }
    }

    #[test]
    fn love_dilation_is_strong_and_bounded_with_no_redness() {
        let love = emotion_profile(EmotionId::Love);
        assert_eq!(love.sclera_flush, 0.0);
        assert_eq!(love.vein_flush, 0.0);

        let mut cfg = EyeConfig {
            emotion: EmotionId::Love,
            intensity: 1.0,
            ..Default::default()
        };
        cfg.pupil_reactions.love_dilation_max = 0.90;
        cfg.pupil_reactions.love_dilation_intensity = 1.0;
        let pose = build_static_pose(&cfg, None);
        assert!(
            pose.pupil > 0.85 && pose.pupil <= 0.95,
            "love pupil={}",
            pose.pupil
        );

        let reactions = cfg.pupil_reactions;
        let inside = pupil_field(
            0.80,
            0.0,
            0.0,
            pose.pupil,
            &love,
            1.0,
            AnatomyId::Feminine,
            PupilShapeMode::Auto,
            &reactions,
        );
        let outside = pupil_field(
            0.98,
            0.0,
            0.0,
            pose.pupil,
            &love,
            1.0,
            AnatomyId::Feminine,
            PupilShapeMode::Auto,
            &reactions,
        );
        assert!(inside.pf < 1.0);
        assert!(outside.pf > 1.0);
    }

    #[test]
    fn strongly_in_love_heart_sdf_symmetric_and_oriented() {
        let reactions = PupilReactionConfig::default();
        let prof = emotion_profile(EmotionId::StronglyInLove);
        assert_eq!(prof.sclera_flush, 0.0);
        assert_eq!(prof.vein_flush, 0.0);
        // Center is inside
        let c = pupil_field(
            0.0,
            0.0,
            0.0,
            0.5,
            &prof,
            0.0,
            AnatomyId::Feminine,
            PupilShapeMode::Auto,
            &reactions,
        );
        assert!(c.pf < 1.0 && c.heart_w > 0.99);
        // Exact horizontal symmetry across multiple points
        for (u, v) in [(0.15, -0.2), (0.28, 0.1), (0.08, 0.35), (0.4, -0.1)] {
            let l = pupil_field(
                -u,
                v,
                v.atan2(-u),
                0.5,
                &prof,
                0.0,
                AnatomyId::Feminine,
                PupilShapeMode::Auto,
                &reactions,
            );
            let r = pupil_field(
                u,
                v,
                v.atan2(u),
                0.5,
                &prof,
                0.0,
                AnatomyId::Feminine,
                PupilShapeMode::Auto,
                &reactions,
            );
            assert!(
                (l.pf - r.pf).abs() < 1e-5,
                "asymmetry at ({u},{v}): {} vs {}",
                l.pf,
                r.pf
            );
        }
        // Top lobes (vn < 0) stick up higher than the center cleft (un = 0, same vn)
        let cleft = pupil_field(
            0.0,
            -0.40,
            -1.57,
            0.5,
            &prof,
            0.0,
            AnatomyId::Feminine,
            PupilShapeMode::Auto,
            &reactions,
        );
        let lobe = pupil_field(
            0.21,
            -0.40,
            -1.0,
            0.5,
            &prof,
            0.0,
            AnatomyId::Feminine,
            PupilShapeMode::Auto,
            &reactions,
        );
        assert!(
            lobe.pf < cleft.pf,
            "heart lobes must rise above top cleft: lobe={} cleft={}",
            lobe.pf,
            cleft.pf
        );
        // Disabling heart removes heart weight
        let mut no_heart = reactions;
        no_heart.heart_enabled = false;
        let off = pupil_field(
            0.0,
            0.0,
            0.0,
            0.5,
            &prof,
            0.0,
            AnatomyId::Feminine,
            PupilShapeMode::Auto,
            &no_heart,
        );
        assert_eq!(off.heart_w, 0.0);
    }

    #[test]
    fn skin_adjust_never_tints_sclera() {
        let adj = SkinAdjust {
            hue: 45.0,
            brightness: 0.4,
            saturation: 1.8,
            temperature: 0.9,
        };
        assert_eq!(SKINS.len(), SKIN_COUNT);
        for (i, &raw) in SKINS.iter().enumerate() {
            let graded = resolve_skin(i as u8, &adj, None, false);
            assert_eq!(raw.sclera, graded.sclera);
            assert_eq!(raw.sclera_shadow, graded.sclera_shadow);
            assert_eq!(raw.vein, graded.vein);
        }
        // Porcelain white is bright, deep ebony and stylized obsidian are truly near-black
        assert!(SKINS[0].base[0] > 235.0);
        assert!(SKINS[11].base[0] < 45.0);
        assert!(SKINS[12].base[0] < 32.0);
    }

    #[test]
    fn all_profiles_emotions_and_renderers_produce_output() {
        let mut eng = EyeEngine::new(7);
        let view = RenderView {
            w: 120.0,
            h: 80.0,
            cell_w: 3.0,
            cell_h: 6.0,
            zoom: 1.0,
        };
        for anatomy in [AnatomyId::Entity, AnatomyId::Masculine, AnatomyId::Feminine] {
            eng.set_anatomy(anatomy);
            for em in EmotionId::ALL {
                eng.config.render_mode = RenderModeId::Pixel;
                eng.render_static(40, 14, view, Some(em));
                assert_eq!(eng.renderer.rgba.len(), 40 * 28 * 4);
                assert!(eng.renderer.rgba.iter().any(|&v| v > 15));
            }
        }
        // Verify ASCII Extended renders heart glyph in StronglyInLove
        eng.set_anatomy(AnatomyId::Feminine);
        eng.config.render_mode = RenderModeId::Extended;
        eng.render_static(
            80,
            26,
            RenderView {
                w: 480.0,
                h: 260.0,
                cell_w: 6.0,
                cell_h: 10.0,
                zoom: 1.0,
            },
            Some(EmotionId::StronglyInLove),
        );
        let txt = eng.renderer.to_text();
        assert!(
            txt.contains('♥') || txt.contains('♡') || txt.contains('◆'),
            "expected heart glyph in extended ASCII"
        );
        let ansi = eng.renderer.to_ansi(ColorModeId::TrueColor);
        assert!(ansi.contains("\x1b["));
        let diff = eng.renderer.to_diff_ansi(ColorModeId::TrueColor);
        assert!(!diff.is_empty());
        let diff2 = eng.renderer.to_diff_ansi(ColorModeId::TrueColor);
        assert!(
            diff2.is_empty(),
            "unchanged frame should emit empty diff ANSI"
        );
    }

    #[test]
    fn color_modes_and_irises_valid() {
        assert_eq!(IRIS_COUNT, 22);
        for m in 0..10u8 {
            let mode = ColorModeId::from_u8(m);
            let (c, _) = transform_color(180.0, 120.0, 220.0, mode, CellRegion::Iris, 1, 2, false);
            assert!(c.iter().all(|v| (0.0..=255.0).contains(v)));
        }
    }
}
