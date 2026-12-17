use uncanny_eye_core::anatomy::pupil_field_ex;
use uncanny_eye_core::config::HeartPupilConfig;
use uncanny_eye_core::emotions::{emotion_profile, EmotionEngine};
use uncanny_eye_core::math::{
    fast_atan2, fast_cos, fast_exp, fast_pow, fast_sin, fast_sin_cos, sstep,
};
use uncanny_eye_core::palettes::{
    find_iris, find_skin, resolve_backdrop_rgb_custom, BACKDROPS, CUSTOM_BACKDROP_INDEX, IRISES,
    SKINS,
};
use uncanny_eye_core::{
    AnatomyId, ColorModeId, EmotionId, EyeConfig, EyeEngine, PixelSubMode, PupilShapeMode,
    RenderModeId, RenderView,
};

#[test]
fn fast_math_matches_std_within_tight_bounds() {
    let mut max_sin = 0.0f32;
    let mut max_cos = 0.0f32;
    for i in -4000..=4000 {
        let x = i as f32 * 0.037;
        let (fs, fc) = fast_sin_cos(x);
        max_sin = max_sin.max((fast_sin(x) - x.sin()).abs());
        max_cos = max_cos.max((fast_cos(x) - x.cos()).abs());
        assert!((fs - x.sin()).abs() < 2e-5, "sin_cos sin mismatch at {x}");
        assert!((fc - x.cos()).abs() < 2e-5, "sin_cos cos mismatch at {x}");
    }
    assert!(max_sin < 2e-5, "max_sin={max_sin}");
    assert!(max_cos < 2e-5, "max_cos={max_cos}");

    for i in -120..=20 {
        let x = i as f32 * 0.1;
        let rel = (fast_exp(x) - x.exp()).abs() / x.exp().max(1e-12);
        assert!(rel < 2e-4, "exp rel err {rel} at {x}");
    }
    for i in 1..=100 {
        let x = i as f32 * 0.02;
        for p in [0.22f32, 0.68, 1.12, 1.65, 2.8] {
            let rel = (fast_pow(x, p) - x.powf(p)).abs() / x.powf(p).max(1e-6);
            assert!(rel < 5e-4, "pow rel err {rel} at {x}^{p}");
        }
    }
    assert_eq!(fast_pow(0.0, 1.5), 0.0);
    assert_eq!(fast_pow(-1.0, 1.5), 0.0);

    for iy in -20..=20 {
        for ix in -20..=20 {
            let y = iy as f32 * 0.13;
            let x = ix as f32 * 0.13;
            let err = (fast_atan2(y, x) - y.atan2(x)).abs();
            assert!(err < 2e-4, "atan2 err {err} at ({x}, {y})");
        }
    }
}

#[test]
fn sstep_degenerate_edges_never_produce_nan() {
    assert_eq!(sstep(0.5, 0.5, 0.4), 0.0);
    assert_eq!(sstep(0.5, 0.5, 0.5), 1.0);
    assert_eq!(sstep(0.5, 0.5, 0.9), 1.0);
    assert!(!sstep(1.0, 1.0, 1.0).is_nan());
}

#[test]
fn departing_exit_tau_is_preserved_when_returning_to_neutral() {
    let mut em = EmotionEngine::new();
    let sad_exit = emotion_profile(EmotionId::Sadness).exit_tau;
    let neu_exit = emotion_profile(EmotionId::Neutral).exit_tau;
    assert!((sad_exit - neu_exit).abs() > 0.1);

    em.set_emotion(EmotionId::Sadness, Some(1.0));
    em.snap_to_target();
    em.set_emotion(EmotionId::Neutral, Some(0.9));
    // Step multiple frames — departing_exit_tau must NOT collapse to neutral's exit_tau on frame 1!
    for _ in 0..10 {
        em.update(0.016, false, 0.7, 1.0);
    }
    assert!(
        (em.departing_exit_tau() - sad_exit).abs() < 1e-5,
        "expected {sad_exit}, got {}",
        em.departing_exit_tau()
    );
}

#[test]
fn hover_preview_does_not_freeze_or_reset_hold_timer() {
    let mut em = EmotionEngine::new();
    em.set_emotion(EmotionId::Love, Some(0.9));
    em.update(2.5, true, 0.7, 1.0);
    let before = em.hold_timer();
    assert!(before > 2.0);

    // Hovering Shock in preview mode must not freeze the eye or reset hold_timer.
    em.set_emotion_ex(EmotionId::Shock, Some(1.0), true);
    assert_eq!(em.freeze_remaining, 0.0);
    em.update(0.05, true, 0.7, 1.0);
    assert!((em.hold_timer() - before).abs() < 1e-5);
    assert_eq!(em.target, EmotionId::Love);

    em.set_preview(None);
    assert!(em.preview.is_none());
}

#[test]
fn merged_palettes_and_custom_backdrop_are_present() {
    assert_eq!(IRISES.len(), 27);
    assert_eq!(SKINS.len(), 16);
    assert_eq!(BACKDROPS.len(), 8);
    for id in [
        "celestial-jade",
        "shadow-amber",
        "ash-violet",
        "crimson-ember",
        "silver-wolf",
        "cerulean-aria",
        "steel",
        "ochre",
    ] {
        assert!(find_iris(id).is_some(), "missing iris {id}");
    }
    for id in ["porcelain-white", "deep-ebony", "near-black", "stylized-black"] {
        assert!(find_skin(id).is_some(), "missing skin {id}");
    }
    let custom = resolve_backdrop_rgb_custom(
        ColorModeId::TrueColor,
        CUSTOM_BACKDROP_INDEX,
        [24, 42, 68],
    );
    assert_eq!(custom, [24.0, 42.0, 68.0]);
}

#[test]
fn all_eight_pupil_modes_and_lenticular_slit_are_finite_and_distinct() {
    let rage = emotion_profile(EmotionId::Rage);
    let heart = HeartPupilConfig::default();
    for mode in [
        PupilShapeMode::Auto,
        PupilShapeMode::Round,
        PupilShapeMode::Ovoid,
        PupilShapeMode::Slit,
        PupilShapeMode::WBar,
        PupilShapeMode::Diamond,
        PupilShapeMode::Heart,
        PupilShapeMode::Expressive,
    ] {
        let p = pupil_field_ex(
            0.12,
            0.05,
            0.4,
            0.32,
            &rage,
            1.0,
            AnatomyId::Feminine,
            mode,
            1.0,
            true,
            &heart,
        );
        assert!(p.pf.is_finite() && p.pf >= 0.0);
    }
    // Lenticular slit should be narrower horizontally than vertically
    let horiz = pupil_field_ex(0.25, 0.0, 0.0, 0.30, &rage, 0.0, AnatomyId::Masculine, PupilShapeMode::Auto, 1.0, true, &heart);
    let vert = pupil_field_ex(0.0, 0.25, 1.57, 0.30, &rage, 0.0, AnatomyId::Masculine, PupilShapeMode::Auto, 1.0, true, &heart);
    assert!(horiz.pf > 1.0 && vert.pf < 1.0, "horiz={} vert={}", horiz.pf, vert.pf);
    // Expressive should be gentler than full Slit
    let expr = pupil_field_ex(0.20, 0.0, 0.0, 0.30, &rage, 0.0, AnatomyId::Feminine, PupilShapeMode::Expressive, 1.0, true, &heart);
    let slit = pupil_field_ex(0.20, 0.0, 0.0, 0.30, &rage, 0.0, AnatomyId::Feminine, PupilShapeMode::Slit, 1.0, true, &heart);
    assert!(expr.pf < slit.pf);
}

#[test]
fn pixel_dither_never_pollutes_empty_void_background() {
    let mut cfg = EyeConfig::default();
    cfg.anatomy = AnatomyId::Masculine;
    cfg.render_mode = RenderModeId::Pixel;
    cfg.pixel_mode = PixelSubMode::HalfBlock;
    cfg.pixel_dither = true;
    cfg.backdrop = CUSTOM_BACKDROP_INDEX;
    cfg.custom_bg = [10, 20, 30];
    let mut eng = EyeEngine::new(cfg);
    eng.render_static_frame(
        80,
        24,
        RenderView { w: 480.0, h: 288.0, cell_w: 6.0, cell_h: 12.0, zoom: 0.75 },
        0.0,
    );
    // Top-left corner 4x4 block is strictly void and must match exact custom_bg without Bayer jitter
    for r in 0..4 {
        for c in 0..4 {
            let p = (r * eng.renderer.pix_w + c) * 4;
            assert_eq!(
                &eng.renderer.pix_rgba[p..p + 3],
                &[10, 20, 30],
                "void pixel ({c},{r}) polluted by dither"
            );
        }
    }
}

#[test]
fn heart_dark_rim_modifies_strongly_in_love_without_affecting_neutral() {
    let view = RenderView { w: 320.0, h: 180.0, cell_w: 4.0, cell_h: 8.0, zoom: 1.0 };
    let mut cfg = EyeConfig::default();
    cfg.emotion = EmotionId::StronglyInLove;
    cfg.intensity = 1.0;
    cfg.heart.dark_rim = 0.0;
    let mut e1 = EyeEngine::new(cfg.clone());
    e1.render_static_frame(80, 22, view, 0.5);

    cfg.heart.dark_rim = 1.0;
    let mut e2 = EyeEngine::new(cfg);
    e2.render_static_frame(80, 22, view, 0.5);
    assert_ne!(e1.renderer.pix_rgba, e2.renderer.pix_rgba);
}

#[test]
fn lazy_pixel_ansi_and_diff_ansi_match_and_export_cleanly() {
    let mut cfg = EyeConfig::default();
    cfg.render_mode = RenderModeId::Pixel;
    cfg.pixel_mode = PixelSubMode::HalfBlock;
    let mut eng = EyeEngine::new(cfg);
    let view = RenderView { w: 240.0, h: 144.0, cell_w: 6.0, cell_h: 12.0, zoom: 1.0 };
    eng.render_static_frame(40, 12, view, 0.0);
    let ansi_lazy = eng.renderer.to_ansi(ColorModeId::TrueColor);
    let text_lazy = eng.renderer.to_text();
    assert!(ansi_lazy.contains('▀'));
    assert_eq!(text_lazy.lines().count(), 12);

    eng.renderer.sync_pixel_cells();
    let ansi_synced = eng.renderer.to_ansi(ColorModeId::TrueColor);
    assert_eq!(ansi_lazy, ansi_synced);

    let first_diff = eng.renderer.to_diff_ansi(ColorModeId::TrueColor);
    assert!(first_diff.starts_with("\x1b[H"));
    let second_diff = eng.renderer.to_diff_ansi(ColorModeId::TrueColor);
    assert!(second_diff.is_empty(), "identical frame should emit empty diff");
}

#[test]
fn glyph_atlas_compositor_renders_ascii_and_unicode_heart() {
    let mut cfg = EyeConfig::default();
    cfg.render_mode = RenderModeId::Ascii;
    cfg.emotion = EmotionId::StronglyInLove;
    cfg.intensity = 1.0;
    let mut eng = EyeEngine::new(cfg);
    let view = RenderView { w: 360.0, h: 216.0, cell_w: 6.0, cell_h: 12.0, zoom: 1.0 };
    eng.render_static_frame(60, 18, view, 0.5);

    let mut cps: Vec<u32> = (32u32..127).collect();
    for ch in "·≈◦○◌◎◇◈░▒▓◆●△▽♥█♡┃│━─✦∿¤".chars() {
        cps.push(ch as u32);
    }
    eng.renderer.atlas.set_metadata(6, 10, &cps);
    eng.renderer.atlas.alpha.fill(180);
    let misses = eng.renderer.composite_ascii(&eng.config);
    assert_eq!(misses, 0, "expected zero atlas misses, got {misses}");
    assert_eq!(eng.renderer.atlas_w, 60 * 6);
    assert_eq!(eng.renderer.atlas_h, 18 * 10);
    assert_eq!(eng.renderer.atlas_rgba.len(), 60 * 6 * 18 * 10);
}

#[test]
fn pixel_hd_scale_reduces_internal_resolution_cleanly() {
    let view = RenderView { w: 960.0, h: 540.0, cell_w: 6.0, cell_h: 12.0, zoom: 1.0 };
    let mut cfg = EyeConfig::default();
    cfg.render_mode = RenderModeId::Pixel;
    cfg.pixel_mode = PixelSubMode::Hd;
    cfg.pixel_hd_scale = 1.0;
    let mut eng = EyeEngine::new(cfg);
    eng.render_static_frame(160, 45, view, 0.0);
    let full_w = eng.renderer.pix_w;

    eng.config.pixel_hd_scale = 0.6;
    eng.render_static_frame(160, 45, view, 0.0);
    assert!(eng.renderer.pix_w < full_w);
}

#[test]
fn deterministic_render_across_all_three_anatomies_with_fixed_seed() {
    let view = RenderView { w: 320.0, h: 180.0, cell_w: 4.0, cell_h: 8.0, zoom: 1.0 };
    for anat in [AnatomyId::Entity, AnatomyId::Masculine, AnatomyId::Feminine] {
        let mut c = EyeConfig::default();
        c.anatomy = anat;
        c.seed = 4242;
        let mut a = EyeEngine::new(c.clone());
        let mut b = EyeEngine::new(c);
        for _ in 0..12 {
            a.step(0.016);
            b.step(0.016);
        }
        a.shade(80, 22, view);
        b.shade(80, 22, view);
        assert_eq!(a.renderer.pix_rgba, b.renderer.pix_rgba, "non-deterministic for {anat:?}");
    }
}
