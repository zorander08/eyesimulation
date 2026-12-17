//! Unified pupil geometry SDF supporting:
//! - Crisp circular / ovoid pupils
//! - Continuous vertical cat-slit morph during `Rage` (for Entity, Masculine, AND Feminine!)
//! - Entity cephalopod W-bar, diamond, and lobed pupils
//! - Exact symmetric analytical heart SDF (Inigo Quilez) for `Strongly in Love`
//!   with smooth morphing, heartbeat pulsation, uniform AA gradient, and outward normal.

use crate::math::{clamp, h2, lerp, smoother};
use crate::types::{
    AnatomyId, EmotionProfile, HeartPupilSettings, PupilEmotionSettings, PupilShapeMode,
};

/// Result of evaluating the pupil SDF at normalized iris-plane coordinates `(un, vn)`.
#[derive(Clone, Copy, Debug)]
pub struct PupilEval {
    /// Normalized field: `< 1.0` inside pupil, `= 1.0` on exact rim, `> 1.0` in iris stroma.
    pub field: f32,
    /// Effective weight `0..1` of the heart-shaped pupil morph at this pose.
    pub heart_weight: f32,
    /// Signed distance of the heart shape in normalized iris units (`< 0` inside, `> 0` outside).
    /// Useful for smooth uniform glow halo around the heart pupil.
    pub heart_sd: f32,
    /// Outward unit normal at the pupil rim (computed from the heart SDF when morphed, else radial).
    pub norm_x: f32,
    pub norm_y: f32,
}

#[inline(always)]
fn dot2(x: f32, y: f32) -> f32 {
    x * x + y * y
}

/// Exact symmetric analytical heart SDF (y pointing UP).
/// Boundary sits at `0.0`; interior `< 0.0` (deepest `-0.3535` at upper lobe centers).
/// Horizontal span `[-0.604, 0.604]`, vertical span `[0.0, 1.104]`, bottom tip `(0, 0)`, cleft `(0, 1)`.
#[inline]
pub fn heart_sdf_unit(x_in: f32, y: f32) -> f32 {
    let x = x_in.abs();
    if y + x > 1.0 {
        dot2(x - 0.25, y - 0.75).sqrt() - core::f32::consts::FRAC_1_SQRT_2 * 0.5
    } else {
        let d1 = dot2(x, y - 1.0);
        let m = 0.5 * (x + y).max(0.0);
        let d2 = dot2(x - m, y - m);
        d1.min(d2).sqrt()
            * if x < y {
                -1.0
            } else if x > y {
                1.0
            } else {
                0.0
            }
    }
}

/// Evaluates the heart SDF mapped into iris-plane space `(un, vn)` (where `+vn` points down).
/// Returns `(normalized_field, iris_space_sd)`.
#[inline]
fn eval_heart(un: f32, vn: f32, radius: f32) -> (f32, f32) {
    let r = clamp(radius, 0.16, 0.78);
    // Slightly plump anime heart ratio so lobes feel balanced and readable inside the iris.
    let sx = 0.62 / r;
    let sy = 0.58 / r;
    let px = un * sx;
    // Shift vertically so the visual centroid of the heart sits squarely on the pupil axis.
    let py = -vn * sy + 0.535;
    let sd = heart_sdf_unit(px, py);
    let field = 1.0 + sd * (1.0 / 0.355);
    let iris_sd = sd * r * (1.0 / 0.60);
    (field, iris_sd)
}

#[allow(clippy::too_many_arguments)]
#[inline]
pub fn evaluate_pupil(
    un: f32,
    vn: f32,
    theta: f32,
    base_size: f32,
    profile: &EmotionProfile,
    time: f32,
    heart_pulse: f32,
    anatomy: AnatomyId,
    shape_mode: PupilShapeMode,
    heart_cfg: &HeartPupilSettings,
    emotion_cfg: &PupilEmotionSettings,
) -> PupilEval {
    let mut aspect = profile.pupil_aspect;
    let mut wave = profile.pupil_wave;
    let mut pinch = profile.pupil_pinch;
    let mut lobes = profile.pupil_lobes;
    let mut lobe_amp = profile.pupil_lobe_amp;
    let mut skew = profile.pupil_skew;
    let mut ruff_jitter = profile.pupil_ruff_jitter;
    let mut size = base_size;

    let is_human = anatomy.is_human();

    // Heart morph weight driven by `StronglyInLove` emotion OR explicit `PupilShapeMode::Heart` override.
    let raw_heart = if shape_mode == PupilShapeMode::Heart {
        1.0
    } else if heart_cfg.enabled {
        clamp(
            profile.heart_morph * clamp(heart_cfg.intensity, 0.0, 1.5),
            0.0,
            1.0,
        )
    } else {
        0.0
    };
    let heart_weight = smoother(raw_heart);

    if is_human {
        match shape_mode {
            PupilShapeMode::Auto | PupilShapeMode::Heart => {
                // Calm states are crisp circular; `Rage` continuously narrows into a razor vertical slit!
                if emotion_cfg.rage_slit_enabled && profile.rage_slit > 0.004 {
                    let rs = smoother(clamp(profile.rage_slit, 0.0, 1.0));
                    let target_aspect = match anatomy {
                        AnatomyId::Masculine => 0.145,
                        AnatomyId::Feminine => 0.165,
                        AnatomyId::Entity => 0.16,
                    };
                    aspect = lerp(1.0, target_aspect, rs);
                    pinch = lerp(0.0, 0.94, rs);
                    // Keep vertical slit length gracefully dramatic (~0.80 of iris radius) while narrowing width sharply.
                    size = lerp(base_size, clamp(base_size * 1.18 + 0.09, 0.24, 0.36), rs);
                    wave = 0.0;
                    lobes = 0.0;
                    lobe_amp = 0.0;
                    skew = 0.0;
                    ruff_jitter = lerp(0.02, 0.10, rs);
                } else {
                    aspect = 1.0;
                    wave = 0.0;
                    pinch = 0.0;
                    lobes = 0.0;
                    lobe_amp = 0.0;
                    skew = 0.0;
                    ruff_jitter = (ruff_jitter * 0.10).min(0.04);
                }
            }
            PupilShapeMode::Round => {
                aspect = 1.0;
                wave = 0.0;
                pinch = 0.0;
                lobes = 0.0;
                lobe_amp = 0.0;
                skew = 0.0;
                ruff_jitter = (ruff_jitter * 0.10).min(0.03);
            }
            PupilShapeMode::Ovoid => {
                aspect = 0.80;
                pinch = 0.08;
                wave = 0.0;
                lobes = 0.0;
                lobe_amp = 0.0;
                skew = 0.0;
                ruff_jitter = 0.03;
            }
            PupilShapeMode::Slit => {
                aspect = 0.17;
                pinch = 0.92;
                size = clamp(base_size.max(0.28), 0.22, 0.38);
                wave = 0.0;
                lobes = 0.0;
                lobe_amp = 0.0;
                skew = 0.0;
                ruff_jitter = 0.04;
            }
            PupilShapeMode::Diamond => {
                aspect = 0.84;
                pinch = 0.68;
                wave = 0.0;
                lobes = 0.0;
                lobe_amp = 0.0;
                skew = 0.0;
                ruff_jitter = 0.02;
            }
            PupilShapeMode::WBar => {
                aspect = 2.15;
                wave = 0.85;
                pinch = 0.20;
                lobes = 0.0;
                lobe_amp = 0.0;
                skew = 0.0;
                ruff_jitter = 0.04;
            }
        }
    } else if !matches!(shape_mode, PupilShapeMode::Auto | PupilShapeMode::Heart) {
        match shape_mode {
            PupilShapeMode::Round => {
                aspect = 1.0;
                wave = 0.0;
                pinch = 0.0;
                lobe_amp = 0.0;
                skew = 0.0;
            }
            PupilShapeMode::Ovoid => {
                aspect = lerp(0.76, aspect, 0.35);
                wave = 0.0;
                pinch = 0.14;
                lobe_amp = 0.0;
            }
            PupilShapeMode::Slit => {
                aspect = aspect.min(0.20);
                pinch = pinch.max(0.92);
                wave = 0.0;
                lobe_amp = 0.0;
            }
            PupilShapeMode::WBar => {
                aspect = lerp(2.25, 1.45, clamp((size - 0.42) * 2.2, 0.0, 1.0));
                wave = lerp(0.92, 0.38, clamp((size - 0.48) * 2.4, 0.0, 1.0));
                pinch = 0.22;
                lobe_amp = 0.0;
                skew *= 0.4;
            }
            PupilShapeMode::Diamond => {
                aspect = 0.82;
                pinch = 0.72;
                wave = 0.0;
                lobe_amp = 0.0;
            }
            PupilShapeMode::Auto | PupilShapeMode::Heart => {}
        }
    }

    // Compute base (non-heart) pupil field.
    let base_field = if (aspect - 1.0).abs() < 1e-4
        && wave < 1e-4
        && pinch < 1e-4
        && lobe_amp < 1e-4
        && skew.abs() < 1e-4
    {
        // Fast circular path — allows up to 0.93 for dramatic `Love / Affection` dilation!
        let r = clamp(size, 0.11, 0.93);
        let mut d = h2(un, vn) / r;
        if ruff_jitter > 0.005 {
            d /= 1.0 + (theta * 24.0 + time * 0.6).sin() * 0.008 * ruff_jitter;
        }
        d
    } else {
        let (u, v) = if skew.abs() > 0.002 {
            let cs = skew.cos();
            let sn = skew.sin();
            (un * cs + vn * sn, -un * sn + vn * cs)
        } else {
            (un, vn)
        };

        let k = clamp(aspect, 0.12, 2.8);
        let mut rx = clamp(size * k.powf(0.68), 0.032, 0.84);
        let mut ry = clamp(size / k.powf(0.56), 0.055, 0.86);

        if k < 0.35 && pinch > 0.4 {
            let slit_boost = (0.35 - k) / 0.23;
            ry = clamp(ry + slit_boost * 0.20, 0.24, 0.86);
            rx = clamp(rx * (1.0 - slit_boost * 0.24), 0.028, 0.50);
        }

        let mut vw = v;
        let mut ry_local = ry;
        if wave > 0.004 {
            let wave_offset = (u * 8.4).cos() * (-u * u * 0.55).exp();
            vw += wave * 0.14 * wave_offset;
            ry_local *= 1.0 - wave * 0.30 * (0.45 + 0.55 * (-u * u * 4.5).exp());
        }

        let pc = clamp(pinch, 0.0, 1.0);
        let exp = lerp(2.0, 1.15, pc);
        let au = u.abs() / rx.max(0.024);
        let av = vw.abs() / ry_local.max(0.024);
        let mut d = if (exp - 2.0).abs() < 0.01 {
            h2(au, av)
        } else {
            (au.powf(exp) + av.powf(exp)).powf(1.0 / exp)
        };

        if lobe_amp > 0.002 && lobes > 0.0 {
            let mod_v = (theta * lobes + (time * 0.7).sin() * 0.22).cos();
            d /= 1.0 + lobe_amp * mod_v;
        }
        if ruff_jitter > 0.01 {
            let ruff = ((theta * 19.0 + time * 0.8).sin() * 0.55
                + (theta * 37.0 - time * 3.1).sin() * 0.45)
                * 0.020
                * ruff_jitter;
            d /= 1.0 + ruff;
        }
        d
    };

    if heart_weight <= 0.002 {
        return PupilEval {
            field: base_field,
            heart_weight: 0.0,
            heart_sd: 1.0,
            norm_x: -theta.cos(),
            norm_y: -theta.sin(),
        };
    }

    // Scale heart size gently per anatomy profile so it sits harmoniously inside the iris.
    let profile_scale = match anatomy {
        AnatomyId::Entity => 1.02,
        AnatomyId::Masculine => 0.90,
        AnatomyId::Feminine => 1.04,
    };
    let pulse_mul = 1.0 + heart_pulse * clamp(heart_cfg.pulse_amount, 0.0, 0.22);
    let heart_r = clamp(heart_cfg.size * profile_scale * pulse_mul, 0.18, 0.78);
    let (heart_field, heart_sd) = eval_heart(un, vn, heart_r);

    // Compute accurate outward normal from the heart SDF only near the rim (for crisp ASCII contour glyphs).
    let (nx, ny) = if (heart_field - 1.0).abs() < 0.28 {
        let eps = 0.012;
        let gx = eval_heart(un + eps, vn, heart_r).1 - eval_heart(un - eps, vn, heart_r).1;
        let gy = eval_heart(un, vn + eps, heart_r).1 - eval_heart(un, vn - eps, heart_r).1;
        let gl = h2(gx, gy).max(1e-4);
        (gx / gl, gy / gl)
    } else {
        (theta.cos(), theta.sin())
    };

    let field = lerp(base_field, heart_field, heart_weight);
    PupilEval {
        field,
        heart_weight,
        heart_sd,
        norm_x: lerp(-theta.cos(), nx, heart_weight),
        norm_y: lerp(-theta.sin(), ny, heart_weight),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::emotions::emotion_profile;
    use crate::types::EmotionId;

    #[test]
    fn heart_sdf_is_symmetric_and_centered() {
        let center = heart_sdf_unit(0.0, 0.52);
        assert!(
            center < -0.25,
            "center should be deeply inside heart: {center}"
        );
        let left = heart_sdf_unit(-0.30, 0.72);
        let right = heart_sdf_unit(0.30, 0.72);
        assert!((left - right).abs() < 1e-6);
        assert!(left < 0.0);
        // Outside far corner
        assert!(heart_sdf_unit(0.85, 0.85) > 0.1);
        // Bottom tip lies on boundary
        assert!(heart_sdf_unit(0.0, 0.0).abs() < 1e-5);
    }

    #[test]
    fn human_rage_continuously_narrows_to_vertical_slit() {
        let mut p = emotion_profile(EmotionId::Rage);
        p.rage_slit = 1.0;
        let heart = HeartPupilSettings::default();
        let em = PupilEmotionSettings::default();
        for anat in [AnatomyId::Masculine, AnatomyId::Feminine] {
            // Find horizontal half-width along vn = 0
            let mut hx = 0.0f32;
            for i in 1..200 {
                let u = i as f32 * 0.004;
                let ev = evaluate_pupil(
                    u,
                    0.0,
                    0.0,
                    0.28,
                    &p,
                    0.0,
                    0.0,
                    anat,
                    PupilShapeMode::Auto,
                    &heart,
                    &em,
                );
                if ev.field <= 1.0 {
                    hx = u;
                }
            }
            // Find vertical half-height along un = 0
            let mut hy = 0.0f32;
            for i in 1..240 {
                let v = i as f32 * 0.004;
                let ev = evaluate_pupil(
                    0.0,
                    v,
                    1.57,
                    0.28,
                    &p,
                    0.0,
                    0.0,
                    anat,
                    PupilShapeMode::Auto,
                    &heart,
                    &em,
                );
                if ev.field <= 1.0 {
                    hy = v;
                }
            }
            assert!(
                hy > hx * 4.5,
                "{anat:?} rage slit should be tall & narrow: hx={hx}, hy={hy}"
            );
            assert!(
                hy < 0.92,
                "{anat:?} rage slit must stay cleanly inside iris: hy={hy}"
            );
        }
    }

    #[test]
    fn calm_human_pupil_stays_round() {
        let p = emotion_profile(EmotionId::Neutral);
        let heart = HeartPupilSettings::default();
        let em = PupilEmotionSettings::default();
        for anat in [AnatomyId::Masculine, AnatomyId::Feminine] {
            let r_x = evaluate_pupil(
                0.37,
                0.0,
                0.0,
                0.37,
                &p,
                0.0,
                0.0,
                anat,
                PupilShapeMode::Auto,
                &heart,
                &em,
            );
            let r_y = evaluate_pupil(
                0.0,
                0.37,
                1.57,
                0.37,
                &p,
                0.0,
                0.0,
                anat,
                PupilShapeMode::Auto,
                &heart,
                &em,
            );
            assert!((r_x.field - 1.0).abs() < 0.01);
            assert!((r_y.field - 1.0).abs() < 0.01);
        }
    }
}
