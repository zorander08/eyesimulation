pub mod anatomy;
pub mod animation;
pub mod behavior;
pub mod emotions;
pub mod glyphs;
pub mod math;
pub mod palettes;
pub mod renderer;
pub mod types;

use animation::AnimationEngine;
use renderer::EyeRenderer;
use types::{EyeConfig, EyePose, RenderView};

/// High-level facade bundling simulation (`AnimationEngine`) and rendering (`EyeRenderer`).
pub struct EyeEngine {
    pub config: EyeConfig,
    pub animation: AnimationEngine,
    pub renderer: EyeRenderer,
    pub last_pose: EyePose,
}

impl EyeEngine {
    pub fn new(seed: u32) -> Self {
        let config = EyeConfig::default();
        let mut animation = AnimationEngine::new(seed);
        let last_pose = animation.step(0.016, &config);
        Self {
            config,
            animation,
            renderer: EyeRenderer::default(),
            last_pose,
        }
    }

    pub fn step(&mut self, dt: f32) -> &EyePose {
        self.last_pose = self.animation.step(dt, &self.config);
        &self.last_pose
    }

    pub fn shade(&mut self, cols: usize, rows: usize, view: RenderView) {
        self.renderer.shade(cols, rows, view, &self.last_pose, &self.config);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::anatomy::{build_human_rig, entity_aperture_at, human_aperture_at, pupil_field};
    use crate::animation::create_snapshot_pose;
    use crate::emotions::{EmotionEngine, EMOTION_PROFILES};
    use crate::math::{clamp, sstep};
    use crate::types::{
        AnatomyId, AnatomyParams, CellRegion, ColorModeId, EmotionId, PixelSubMode, PupilShapeId,
        RenderStyleId,
    };

    #[test]
    fn sstep_handles_degenerate_bounds_without_nan() {
        assert_eq!(sstep(1.0, 1.0, 0.5), 0.0);
        assert_eq!(sstep(1.0, 1.0, 1.0), 1.0);
        assert!(sstep(0.0, 1.0, 0.5).is_finite());
        assert_eq!(clamp(5.0, 0.0, 2.0), 2.0);
        assert_eq!(clamp(-1.0, 0.0, 2.0), 0.0);
    }

    #[test]
    fn deterministic_simulation_with_fixed_seed() {
        let mut a = EyeEngine::new(123456);
        let mut b = EyeEngine::new(123456);
        let mut cfg = EyeConfig::default();
        cfg.anatomy = AnatomyId::Feminine;
        cfg.emotion = EmotionId::Rage;
        a.config = cfg;
        b.config = cfg;
        a.animation.emotions.set_emotion(EmotionId::Rage, Some(0.95), false);
        b.animation.emotions.set_emotion(EmotionId::Rage, Some(0.95), false);

        for _ in 0..240 {
            let pa = a.step(0.016).clone();
            let pb = b.step(0.016).clone();
            assert_eq!(pa.yaw.to_bits(), pb.yaw.to_bits());
            assert_eq!(pa.pitch.to_bits(), pb.pitch.to_bits());
            assert_eq!(pa.pupil.to_bits(), pb.pupil.to_bits());
            assert_eq!(pa.lid.to_bits(), pb.lid.to_bits());
        }
        assert_eq!(a.animation.blink_count, b.animation.blink_count);
    }

    #[test]
    fn human_pupils_morph_into_feline_slit_in_rage_and_hunt() {
        let neutral = &EMOTION_PROFILES[EmotionId::Neutral as usize];
        let rage = &EMOTION_PROFILES[EmotionId::Rage as usize];
        let hunt = &EMOTION_PROFILES[EmotionId::Hunt as usize];
        let love = &EMOTION_PROFILES[EmotionId::Love as usize];

        for anatomy in [AnatomyId::Masculine, AnatomyId::Feminine] {
            // Neutral & Love remain circular (slit_t == 0)
            let p_neu_x = pupil_field(0.25, 0.0, 0.0, 0.35, neutral, 1.0, anatomy, PupilShapeId::Auto);
            let p_neu_y = pupil_field(0.0, 0.25, 1.57, 0.35, neutral, 1.0, anatomy, PupilShapeId::Auto);
            assert!(p_neu_x.slit_t < 0.01, "neutral should be round");
            assert!((p_neu_x.pf - p_neu_y.pf).abs() < 1e-4, "neutral should be isotropic circle");
            assert!(p_neu_x.pf < 1.0);

            let p_love = pupil_field(0.25, 0.0, 0.0, 0.60, love, 1.0, anatomy, PupilShapeId::Auto);
            assert!(p_love.slit_t < 0.01, "love should remain round");

            // Rage & Hunt narrow horizontally into a tall vertical feline slit!
            for prof in [rage, hunt] {
                let side = pupil_field(0.22, 0.0, 0.0, 0.28, prof, 1.0, anatomy, PupilShapeId::Auto);
                let top = pupil_field(0.0, 0.55, 1.57, 0.28, prof, 1.0, anatomy, PupilShapeId::Auto);
                let center = pupil_field(0.0, 0.0, 0.0, 0.28, prof, 1.0, anatomy, PupilShapeId::Auto);
                assert!(side.slit_t > 0.9, "{anatomy:?} should have strong feline slit in rage/hunt");
                assert!(center.pf < 0.1, "center must be inside slit");
                assert!(side.pf > 1.0, "x=0.22 must be OUTSIDE narrow vertical slit (got pf={})", side.pf);
                assert!(top.pf < 1.0, "y=0.55 must be INSIDE tall vertical slit (got pf={})", top.pf);
                assert!(side.sd.is_finite() && top.sd.is_finite());
            }

            // Explicit Round override forces circular pupil even during rage
            let r_side = pupil_field(0.22, 0.0, 0.0, 0.28, rage, 1.0, anatomy, PupilShapeId::Round);
            let r_top = pupil_field(0.0, 0.55, 1.57, 0.28, rage, 1.0, anatomy, PupilShapeId::Round);
            assert_eq!(r_side.slit_t, 0.0);
            assert!(r_side.pf < 1.0);
            assert!(r_top.pf > 1.0);
        }
    }

    #[test]
    fn emotion_exit_tau_and_hover_preview_bugs_fixed() {
        let mut ee = EmotionEngine::default();
        ee.snap_to(EmotionId::Sadness, 1.0);
        assert!((ee.departing_exit_tau() - 1.05).abs() < 1e-4);

        // Switching to neutral must retain sadness's slower 1.05s exit_tau (not 0.55s!)
        ee.set_emotion(EmotionId::Neutral, None, false);
        for _ in 0..10 {
            ee.update(0.016, false, 0.8, 1.0);
        }
        assert!((ee.departing_exit_tau() - 1.05).abs() < 1e-4);

        // Hover preview of Shock must NOT trigger freeze_remaining!
        ee.set_emotion(EmotionId::Shock, Some(0.95), true);
        assert_eq!(ee.freeze_remaining, 0.0);
        assert_eq!(ee.effective_target().0, EmotionId::Shock);
        assert_eq!(ee.target, EmotionId::Neutral);

        ee.clear_preview();
        assert_eq!(ee.effective_target().0, EmotionId::Neutral);
    }

    #[test]
    fn apertures_stay_finite_and_ordered_at_corners() {
        for anatomy in [AnatomyId::Entity, AnatomyId::Masculine, AnatomyId::Feminine] {
            let params = AnatomyParams::defaults_for(anatomy);
            let pose = create_snapshot_pose(EmotionId::Neutral, 0.9, 0.0, None);
            let rig = if anatomy.is_human() { Some(build_human_rig(anatomy, &params, &pose)) } else { None };
            for i in 0..200 {
                let x = -1.6 + (i as f32 / 199.0) * 3.2;
                let ap = match &rig {
                    Some(rg) => human_aperture_at(x, rg, &pose),
                    None => entity_aperture_at(x, &pose, &params),
                };
                assert!(ap.upper.is_finite() && ap.lower.is_finite());
                assert!(ap.upper_slope.is_finite() && ap.lower_slope.is_finite());
                if ap.in_range {
                    assert!(ap.upper <= ap.lower + 0.02);
                }
            }
        }
    }

    #[test]
    fn pixel_dither_does_not_corrupt_void_cells() {
        let mut eng = EyeEngine::new(42);
        eng.config.render_style = RenderStyleId::Pixel;
        eng.config.pixel_mode = PixelSubMode::Halfblock;
        eng.config.pixel_dither = true;
        eng.config.show_spores = false;
        eng.last_pose = create_snapshot_pose(EmotionId::Neutral, 0.9, 0.0, None);
        let view = RenderView { w: 480.0, h: 280.0, cell_w: 6.0, cell_h: 11.2, zoom: 1.0 };
        eng.shade(80, 25, view);
        // Top-left corner must be clean void space, never dither-corrupted into ▀
        assert_eq!(eng.renderer.region[0], CellRegion::Void as u8);
        assert_eq!(eng.renderer.glyphs[0], ' ' as u32);
        assert_eq!(eng.renderer.has_bg[0], 0);
    }

    #[test]
    fn sadness_accumulates_and_spawns_tears() {
        let mut eng = EyeEngine::new(77);
        eng.animation.skip_boot();
        eng.config.anatomy = AnatomyId::Feminine;
        eng.config.emotion = EmotionId::Sadness;
        eng.animation.emotions.snap_to(EmotionId::Sadness, 1.0);
        for _ in 0..400 {
            eng.step(0.025);
        }
        assert!(eng.animation.tear_pool > 0.2);
        eng.animation.trigger_tear();
        eng.step(0.016);
        assert!(eng.animation.tear_drop_count() >= 1);
    }

    #[test]
    fn all_render_styles_and_color_modes_render_cleanly() {
        let mut eng = EyeEngine::new(9);
        eng.last_pose = create_snapshot_pose(EmotionId::Rage, 0.95, 0.0, None);
        let view = RenderView { w: 320.0, h: 180.0, cell_w: 6.0, cell_h: 10.0, zoom: 1.0 };
        for s in 0..9 {
            eng.config.render_style = RenderStyleId::from_u32(s);
            for c in 0..10 {
                eng.config.color_mode = ColorModeId::from_u32(c);
                eng.shade(48, 16, view);
                assert!(!eng.renderer.glyphs.is_empty());
            }
        }
        let txt = eng.renderer.to_text();
        assert_eq!(txt.lines().count(), 16);
        let ansi = eng.renderer.to_ansi(ColorModeId::Truecolor);
        assert!(ansi.contains("\x1b["));
    }

    #[test]
    fn ascii_atlas_compositor_outputs_valid_rgba() {
        let mut eng = EyeEngine::new(5);
        eng.config.render_style = RenderStyleId::Ascii;
        eng.last_pose = create_snapshot_pose(EmotionId::Neutral, 0.9, 0.0, None);
        let view = RenderView { w: 320.0, h: 180.0, cell_w: 6.0, cell_h: 10.0, zoom: 1.0 };
        eng.shade(40, 14, view);
        let cps: Vec<u32> = (32u32..127u32).collect();
        eng.renderer.atlas.set_metadata(6, 10, &cps);
        eng.renderer.atlas.alpha.fill(180);
        let misses = eng.renderer.composite_ascii(&eng.config);
        assert_eq!(misses, 0);
        assert_eq!(eng.renderer.rgba.len(), 40 * 14 * 6 * 10 * 4);
    }
}
