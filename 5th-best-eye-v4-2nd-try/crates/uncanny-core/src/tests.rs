//! Unit, integration, and regression tests for `uncanny-core`.

use crate::anatomy::{evaluate_pupil, heart_pupil_field};
use crate::emotions::emotion_profile;
use crate::palettes::{base_skin_palette, resolve_skin_palette};
use crate::presets::apply_builtin_preset;
use crate::types::{
    AnatomyId, ColorModeId, EmotionId, EyeConfig, LashColorId, PixelSubMode, PupilShapeMode,
    RenderModeId, RenderView, SkinId,
};
use crate::{EyeController, EyeRenderer};

fn lum(c: [u8; 3]) -> f32 {
    0.299 * c[0] as f32 + 0.587 * c[1] as f32 + 0.114 * c[2] as f32
}

#[test]
fn deterministic_with_fixed_seed() {
    let mut a = EyeController::new(EyeConfig::default(), 4242);
    let mut b = EyeController::new(EyeConfig::default(), 4242);
    for _ in 0..180 {
        a.step(1.0 / 60.0);
        b.step(1.0 / 60.0);
    }
    assert!((a.animation.yaw - b.animation.yaw).abs() < 1e-6);
    assert!((a.animation.pitch - b.animation.pitch).abs() < 1e-6);
    assert!((a.animation.pupil - b.animation.pupil).abs() < 1e-6);
    assert_eq!(a.animation.blink_count, b.animation.blink_count);
    assert_eq!(
        a.animation.behavior.saccade_count,
        b.animation.behavior.saccade_count
    );
}

#[test]
fn all_profiles_and_switching_preserve_memory() {
    let mut ctrl = EyeController::new(EyeConfig::default(), 1977);
    ctrl.set_anatomy(AnatomyId::Masculine, Some(true));
    assert_eq!(ctrl.config.iris, crate::IrisId::Steel);
    ctrl.config.skin = SkinId::DeepObsidian;

    ctrl.set_anatomy(AnatomyId::Feminine, Some(true));
    assert_eq!(ctrl.config.iris, crate::IrisId::CeruleanAria);
    assert_eq!(ctrl.config.skin, SkinId::IvoryRose);

    ctrl.set_anatomy(AnatomyId::Entity, Some(true));
    assert_eq!(ctrl.config.iris, crate::IrisId::Ochre);

    // Switching back to Masculine restores customized DeepObsidian skin memory
    ctrl.set_anatomy(AnatomyId::Masculine, Some(true));
    assert_eq!(ctrl.config.skin, SkinId::DeepObsidian);
}

#[test]
fn rage_slit_narrows_horizontally_on_all_profiles() {
    let cfg = EyeConfig::default();
    let neutral = emotion_profile(EmotionId::Neutral);
    let rage = emotion_profile(EmotionId::Rage);

    for anatomy in AnatomyId::ALL {
        // Horizontal boundary stays strictly narrower than vertical boundary in Rage
        let mut h_neutral = 0.0f32;
        let mut h_rage = 0.0f32;
        let mut v_rage = 0.0f32;
        for step in 1..400 {
            let x = step as f32 / 400.0;
            if h_neutral == 0.0
                && evaluate_pupil(
                    x,
                    0.0,
                    0.0,
                    0.36,
                    &neutral,
                    0.0,
                    anatomy,
                    PupilShapeMode::Auto,
                    &cfg,
                )
                .field
                    >= 1.0
            {
                h_neutral = x;
            }
            if h_rage == 0.0
                && evaluate_pupil(
                    x,
                    0.0,
                    0.0,
                    0.28,
                    &rage,
                    0.0,
                    anatomy,
                    PupilShapeMode::Auto,
                    &cfg,
                )
                .field
                    >= 1.0
            {
                h_rage = x;
            }
            if v_rage == 0.0
                && evaluate_pupil(
                    0.0,
                    x,
                    1.57,
                    0.28,
                    &rage,
                    0.0,
                    anatomy,
                    PupilShapeMode::Auto,
                    &cfg,
                )
                .field
                    >= 1.0
            {
                v_rage = x;
            }
        }
        assert!(
            h_rage < h_neutral * 0.45,
            "Expected narrow rage slit for {anatomy:?}: h_rage={h_rage}, h_neutral={h_neutral}"
        );
        assert!(
            v_rage > h_rage * 3.5,
            "Expected vertical feline slit for {anatomy:?}: h={h_rage}, v={v_rage}"
        );
    }
}

#[test]
fn love_dramatically_dilates_without_overflow_or_redness() {
    let cfg = EyeConfig {
        emotion: EmotionId::Love,
        intensity: 1.0,
        love_pupil_max: 0.88,
        ..Default::default()
    };
    let mut ctrl = EyeController::new(cfg.clone(), 123);
    ctrl.animation.snap_steady(&cfg);

    assert!(
        ctrl.animation.pupil > 0.82,
        "Expected strong Love pupil dilation, got {}",
        ctrl.animation.pupil
    );
    assert!(
        ctrl.animation.pupil <= 0.92,
        "Pupil must stay strictly inside iris limbus, got {}",
        ctrl.animation.pupil
    );

    let love_prof = emotion_profile(EmotionId::Love);
    assert_eq!(
        love_prof.sclera_flush, 0.0,
        "Love sclera must stay clean and uninflamed"
    );
    assert_eq!(love_prof.vein_flush, 0.0, "Love must suppress red veins");
}

#[test]
fn heart_pupil_is_symmetric_and_bounded_inside_iris() {
    // Symmetry: field(-u, v) == field(u, v)
    for &u in &[0.05f32, 0.14, 0.28, 0.42] {
        for &v in &[-0.35f32, -0.15, 0.0, 0.18, 0.36] {
            let l = heart_pupil_field(-u, v, 0.5);
            let r = heart_pupil_field(u, v, 0.5);
            assert!(
                (l - r).abs() < 1e-6,
                "Heart must be symmetric at ({u}, {v}): {l} vs {r}"
            );
        }
    }
    // Center is inside, upper lobes are inside, deep top cleft dips inward, outer rim is strictly outside
    assert!(heart_pupil_field(0.0, 0.0, 0.5) < 1.0);
    assert!(heart_pupil_field(0.22, -0.18, 0.5) < 1.0);
    assert!(
        heart_pupil_field(0.0, -0.45, 0.5) > 1.0,
        "Top cleft should indent above center"
    );
    assert!(
        heart_pupil_field(0.0, 0.36, 0.5) < 1.0,
        "Lower body above apex is inside heart"
    );
    assert!(
        heart_pupil_field(0.0, 0.52, 0.5) > 1.0,
        "Bottom apex stays strictly inside radius"
    );
    assert!(heart_pupil_field(0.65, 0.0, 0.5) > 1.0);
}

#[test]
fn skin_system_extreme_tones_and_sclera_isolation() {
    let white = base_skin_palette(SkinId::PorcelainWhite);
    let noir = base_skin_palette(SkinId::StylizedNoir);
    let obsidian = base_skin_palette(SkinId::DeepObsidian);
    let bronze = base_skin_palette(SkinId::Bronze);

    assert!(
        lum(white.base) > 225.0,
        "Porcelain-white must be genuinely luminous porcelain"
    );
    assert!(
        lum(noir.base) < 30.0,
        "Stylized noir must be truly dark black/charcoal"
    );
    assert!(
        lum(obsidian.base) < 40.0,
        "Deep obsidian must be near-black, not brown"
    );
    assert!(lum(obsidian.base) < lum(bronze.base) * 0.45);

    // Extreme HSL shift must NEVER stain sclera
    let orig = base_skin_palette(SkinId::Ivory);
    let shifted = resolve_skin_palette(SkinId::Ivory, 140.0, 1.4, 1.6, 0.9, LashColorId::Indigo);
    assert_eq!(orig.sclera, shifted.sclera);
    assert_eq!(orig.sclera_shadow, shifted.sclera_shadow);
    assert_eq!(orig.vein, shifted.vein);
    assert_ne!(orig.base, shifted.base);
}

#[test]
fn renderers_produce_distinct_valid_outputs_for_all_emotions_and_profiles() {
    let mut renderer = EyeRenderer::new();
    let view = RenderView {
        w: 320.0,
        h: 180.0,
        cell_w: 4.0,
        cell_h: 8.0,
        zoom: 1.0,
    };

    for anatomy in AnatomyId::ALL {
        for emotion in [
            EmotionId::Neutral,
            EmotionId::Rage,
            EmotionId::Love,
            EmotionId::StronglyInLove,
            EmotionId::Sadness,
        ] {
            let mut cfg = EyeConfig {
                anatomy,
                emotion,
                render_mode: RenderModeId::Pixel,
                pixel_mode: PixelSubMode::Halfblock,
                ..Default::default()
            };
            let mut ctrl = EyeController::new(cfg.clone(), 99);
            ctrl.animation.snap_steady(&cfg);
            let pose = ctrl.animation.snapshot_pose();
            renderer.shade(80, 22, view, &pose, &cfg);
            assert_eq!(renderer.pixel_rgba.len(), 80 * 44 * 4);
            let ansi_pix = renderer.to_ansi(ColorModeId::Truecolor);
            assert!(ansi_pix.contains('▀'));

            // Classic ASCII & Extended ASCII produce valid text and differ from each other
            cfg.render_mode = RenderModeId::Ascii;
            renderer.shade(80, 22, view, &pose, &cfg);
            let txt_ascii = renderer.to_text();
            cfg.render_mode = RenderModeId::Extended;
            renderer.shade(80, 22, view, &pose, &cfg);
            let txt_ext = renderer.to_text();
            assert_ne!(
                txt_ascii, txt_ext,
                "ASCII and Extended renderers must visually differ"
            );
            if emotion == EmotionId::StronglyInLove {
                assert!(
                    txt_ext.contains('♥') || txt_ext.contains('♡'),
                    "StronglyInLove in Extended ASCII should render readable heart glyph for {anatomy:?}"
                );
            }
        }
    }
}

#[test]
fn config_json_roundtrip_presets_and_cli_commands() {
    let mut cfg = EyeConfig::default();
    assert!(apply_builtin_preset("masc-noir", &mut cfg));
    assert_eq!(cfg.anatomy, AnatomyId::Masculine);
    assert_eq!(cfg.skin, SkinId::StylizedNoir);

    let json = serde_json::to_string(&cfg).expect("serialize");
    let mut ctrl = EyeController::default();
    ctrl.set_config_json(&json).expect("deserialize");
    assert_eq!(ctrl.config.anatomy, AnatomyId::Masculine);
    assert_eq!(ctrl.config.skin, SkinId::StylizedNoir);

    assert!(ctrl.execute_command("emotion strongly-in-love 95").ok);
    assert_eq!(ctrl.config.emotion, EmotionId::StronglyInLove);
    assert!((ctrl.config.intensity - 0.95).abs() < 1e-4);
    assert!(ctrl.execute_command("render etching").ok);
    assert_eq!(ctrl.config.render_mode, RenderModeId::Etching);
    assert!(ctrl.execute_command("skin porcelain-white").ok);
    assert_eq!(ctrl.config.skin, SkinId::PorcelainWhite);
    assert!(!ctrl.execute_command("unknown-xyz").ok);
}

#[test]
fn smooth_emotion_transition_converges() {
    let mut ctrl = EyeController::default();
    ctrl.set_emotion(EmotionId::StronglyInLove, Some(1.0));
    let start = ctrl.animation.emotions.current.heart_blend;
    assert!(start < 0.01);
    for _ in 0..180 {
        ctrl.step(1.0 / 60.0);
    }
    let end = ctrl.animation.emotions.current.heart_blend;
    assert!(
        end > 0.95,
        "Expected heart_blend to smoothly converge near 1.0, got {end}"
    );
}
