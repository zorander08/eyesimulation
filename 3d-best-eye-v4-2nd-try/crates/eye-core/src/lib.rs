//! `eye-core` — unified Rust simulation & rendering kernel for UNCANNY EYE v4.0.

pub mod anatomy;
pub mod animation;
pub mod behavior;
pub mod controller;
pub mod emotions;
pub mod glyphs;
pub mod math;
pub mod palettes;
pub mod renderer;
pub mod types;

pub use controller::EyeEngine;
pub use types::{
    AnatomyId, AnatomyParams, BackdropId, BehaviorModeId, CellFillMode, CellRegion, ColorModeId,
    EmotionId, EyeConfig, EyePose, EyeTelemetry, PixelSubMode, PupilShapeMode, RenderModeId,
};

#[cfg(test)]
mod tests {
    use super::*;
    use crate::anatomy::{pupil_field, sd_heart};
    use crate::emotions::{build_static_pose, effective_pupil_radius, emotion_profile};
    use crate::math::luma;
    use crate::palettes::{find_skin, SKINS};

    #[test]
    fn determinism_at_fixed_seed() {
        let mut a = EyeEngine::new(42, None);
        let mut b = EyeEngine::new(42, None);
        a.set_anatomy(AnatomyId::Feminine, Some(true));
        b.set_anatomy(AnatomyId::Feminine, Some(true));
        for _ in 0..40 {
            a.step(0.016);
            b.step(0.016);
        }
        assert_eq!(a.last_pose.yaw, b.last_pose.yaw);
        assert_eq!(a.last_pose.pitch, b.last_pose.pitch);
        assert_eq!(a.last_pose.lid, b.last_pose.lid);
        assert_eq!(a.last_pose.pupil, b.last_pose.pupil);
        a.render(320.0, 200.0, 64, 32);
        b.render(320.0, 200.0, 64, 32);
        assert_eq!(a.renderer.cell_glyphs, b.renderer.cell_glyphs);
    }

    #[test]
    fn anatomy_switch_preserves_designated_defaults() {
        let mut eng = EyeEngine::new(1, None);
        assert_eq!(eng.config.anatomy, AnatomyId::Entity);
        assert_eq!(eng.config.iris, "ochre");

        eng.set_anatomy(AnatomyId::Masculine, Some(true));
        assert_eq!(eng.config.iris, "steel");
        assert!(eng.config.anatomy_params.masculine.brow_visible);
        assert!((eng.config.anatomy_params.masculine.hooding - 1.05).abs() < 1e-4);

        eng.set_anatomy(AnatomyId::Feminine, Some(true));
        assert_eq!(eng.config.iris, "cerulean-aria");
        assert_eq!(eng.config.skin, "ivory-rose");
        assert!((eng.config.anatomy_params.feminine.canthal_tilt - 0.13).abs() < 1e-4);
    }

    #[test]
    fn rage_produces_narrow_vertical_slit_on_all_profiles() {
        for anatomy in [AnatomyId::Entity, AnatomyId::Masculine, AnatomyId::Feminine] {
            let mut cfg = EyeConfig {
                anatomy,
                emotion: EmotionId::Rage,
                intensity: 1.0,
                ..EyeConfig::default()
            };
            let pose_rage = build_static_pose(&cfg, Some(EmotionId::Rage));
            let center = pupil_field(
                0.0,
                0.0,
                0.0,
                pose_rage.pupil,
                &pose_rage,
                anatomy,
                PupilShapeMode::Auto,
                &cfg,
            );
            let horiz = pupil_field(
                0.28,
                0.0,
                0.0,
                pose_rage.pupil,
                &pose_rage,
                anatomy,
                PupilShapeMode::Auto,
                &cfg,
            );
            let vert = pupil_field(
                0.0,
                0.28,
                std::f32::consts::FRAC_PI_2,
                pose_rage.pupil,
                &pose_rage,
                anatomy,
                PupilShapeMode::Auto,
                &cfg,
            );
            assert!(center.pf < 0.2, "{anatomy:?} center should be inside slit");
            assert!(
                horiz.pf > 1.8,
                "{anatomy:?} horizontal offset should be far outside narrow slit, got {}",
                horiz.pf
            );
            assert!(
                vert.pf < 0.9,
                "{anatomy:?} vertical offset should be inside elongated slit, got {}",
                vert.pf
            );

            // In neutral, human pupil is symmetric round
            if anatomy != AnatomyId::Entity {
                cfg.emotion = EmotionId::Neutral;
                let pose_n = build_static_pose(&cfg, Some(EmotionId::Neutral));
                let h_n = pupil_field(
                    0.25,
                    0.0,
                    0.0,
                    pose_n.pupil,
                    &pose_n,
                    anatomy,
                    PupilShapeMode::Auto,
                    &cfg,
                );
                let v_n = pupil_field(
                    0.0,
                    0.25,
                    std::f32::consts::FRAC_PI_2,
                    pose_n.pupil,
                    &pose_n,
                    anatomy,
                    PupilShapeMode::Auto,
                    &cfg,
                );
                assert!(
                    (h_n.pf - v_n.pf).abs() < 0.05,
                    "{anatomy:?} neutral should be round"
                );
            }
        }
    }

    #[test]
    fn love_dilation_is_dramatic_and_stays_inside_iris() {
        let mut cfg = EyeConfig {
            anatomy: AnatomyId::Feminine,
            emotion: EmotionId::Love,
            intensity: 1.0,
            love_dilation: 0.92,
            love_intensity: 1.2,
            pupil_scale: 1.8,
            ..EyeConfig::default()
        };
        let prof = emotion_profile(EmotionId::Love);
        assert_eq!(prof.sclera_flush, 0.0, "Love must not redden sclera");
        assert!(
            prof.vein_flush <= 0.05,
            "Love must keep sclera clear of veins"
        );
        let r_max = effective_pupil_radius(&prof, cfg.anatomy, &cfg, 0.0, 0.0);
        assert!(
            r_max <= 0.945,
            "Pupil must never overflow iris limbus: {r_max}"
        );

        cfg.pupil_scale = 1.0;
        let r_love = effective_pupil_radius(&prof, cfg.anatomy, &cfg, 0.0, 0.0);
        let r_neutral = effective_pupil_radius(
            &emotion_profile(EmotionId::Neutral),
            cfg.anatomy,
            &cfg,
            0.0,
            0.0,
        );
        assert!(
            r_love > r_neutral * 2.0,
            "Love dilation should be dramatic: love={r_love}, neutral={r_neutral}"
        );
    }

    #[test]
    fn heart_sdf_is_symmetric_and_centered() {
        assert!(sd_heart(0.0, 0.56) < -0.2);
        for &x in &[0.05, 0.15, 0.3, 0.5, 0.8] {
            for &y in &[-0.2, 0.2, 0.6, 0.95, 1.15] {
                assert!((sd_heart(x, y) - sd_heart(-x, y)).abs() < 1e-6);
            }
        }
        let cfg = EyeConfig {
            anatomy: AnatomyId::Feminine,
            emotion: EmotionId::StronglyInLove,
            intensity: 1.0,
            heart_enabled: true,
            ..EyeConfig::default()
        };
        let pose = build_static_pose(&cfg, Some(EmotionId::StronglyInLove));
        let ps = pupil_field(
            0.0,
            0.0,
            0.0,
            pose.pupil,
            &pose,
            AnatomyId::Feminine,
            PupilShapeMode::Auto,
            &cfg,
        );
        assert!(ps.heart_mix > 0.99);
        assert!(ps.pf < 0.5);
    }

    #[test]
    fn skin_system_covers_extremes_and_isolates_sclera() {
        assert!(SKINS.len() >= 14);
        let pw = find_skin("porcelain-white");
        let obs = find_skin("deep-obsidian");
        let sb = find_skin("stylized-black");
        assert!(
            luma(pw.base) > 0.9,
            "Porcelain-white must be genuinely porcelain"
        );
        assert!(
            luma(obs.base) < 0.16,
            "Deep obsidian must be genuinely near-black"
        );
        assert!(
            luma(sb.base) < 0.11,
            "Stylized black must be genuinely dark"
        );
        assert!(
            luma(sb.highlight) > luma(sb.base) + 0.15,
            "Stylized black must retain highlight volume"
        );

        // Grading must never tint sclera or veins
        let orig = find_skin("porcelain");
        let graded = orig.graded(120.0, 0.5, 1.5, -0.8);
        assert_eq!(orig.sclera, graded.sclera);
        assert_eq!(orig.sclera_shadow, graded.sclera_shadow);
        assert_eq!(orig.vein, graded.vein);
        assert_ne!(orig.base, graded.base);
    }

    #[test]
    fn all_render_modes_and_emotions_render_cleanly() {
        let mut eng = EyeEngine::new(99, None);
        let modes = [
            RenderModeId::Ascii,
            RenderModeId::Dense,
            RenderModeId::Punctuation,
            RenderModeId::Extended,
            RenderModeId::Alphanumeric,
            RenderModeId::Etching,
            RenderModeId::Custom,
            RenderModeId::FullcolorAscii,
            RenderModeId::Pixel,
        ];
        for m in modes {
            let mut cfg = eng.config.clone();
            cfg.render_mode = m;
            cfg.anatomy = AnatomyId::Feminine;
            cfg.emotion = EmotionId::StronglyInLove;
            eng.apply_config(cfg);
            eng.snap_emotion();
            eng.render(320.0, 200.0, 48, 24);
            let txt = eng.renderer.to_text();
            assert!(!txt.is_empty());
            let ansi = eng.renderer.to_ansi(ColorModeId::Truecolor);
            assert!(ansi.contains("\x1b["));
        }
        // Check all 12 emotions exist and transition cleanly
        assert_eq!(EmotionId::ALL.len(), 12);
        for e in EmotionId::ALL {
            let mut cfg = eng.config.clone();
            cfg.emotion = e;
            eng.apply_config(cfg);
            eng.step(0.1);
            assert!(eng.last_pose.pupil.is_finite());
            assert!(eng.last_pose.lid.is_finite());
        }
    }

    #[test]
    fn config_patch_and_commands_validate_safely() {
        let mut eng = EyeEngine::new(7, None);
        let res = eng.patch_config_json(r#"{"intensity": 9.9, "loveDilation": 5.0, "zoom": 0.01}"#);
        assert!(res.is_ok());
        assert_eq!(eng.config.intensity, 1.0);
        assert_eq!(eng.config.love_dilation, 0.94);
        assert_eq!(eng.config.zoom, 0.65);

        assert!(eng.patch_config_json("{not json").is_err());
        let out = eng.execute_command("emotion strongly-in-love 1.0");
        assert!(out.ok);
        assert_eq!(eng.config.emotion, EmotionId::StronglyInLove);
        assert!(!eng.execute_command("nonexistent-xyz").ok);
    }

    #[test]
    fn spring_remains_stable_during_rage_frame_hitches() {
        let mut eng = EyeEngine::new(123, None);
        eng.set_anatomy(AnatomyId::Masculine, Some(true));
        eng.patch_config_json(
            r#"{"behavior":"stare","emotion":"rage","intensity":1.0,"speed":2.0}"#,
        )
        .unwrap();
        eng.snap_emotion();
        eng.animation.behavior.look_at(0.0, 0.4, -0.2, 0.5, None);
        for _ in 0..30 {
            eng.step(0.06); // worst-case frame hitch
            assert!(eng.last_pose.yaw.is_finite() && eng.last_pose.yaw.abs() <= 0.85);
            assert!(eng.last_pose.pitch.is_finite() && eng.last_pose.pitch.abs() <= 0.55);
        }
        // After override expires, stare returns smoothly near center without oscillation blowup
        for _ in 0..40 {
            eng.step(0.05);
        }
        assert!(
            eng.last_pose.yaw.abs() < 0.2,
            "yaw drifted: {}",
            eng.last_pose.yaw
        );
        assert!(
            eng.last_pose.pitch.abs() < 0.2,
            "pitch drifted: {}",
            eng.last_pose.pitch
        );
    }
}
