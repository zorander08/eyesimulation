//! Masculine — Idealized Hunter Eye anchored directly to `best-eye/`
//! (sleek, elongated, taut, moderately hooded almond aperture + 68 fine tapered lashes).

use crate::anatomy::{ApertureSlice, MascLashSeed};
use crate::math::{clamp, lerp, sstep, Mulberry32, PI};
use crate::types::{AnatomyParams, EyePose};

#[inline]
fn eval_shape(tc: f32, arch: f32) -> (f32, f32, f32) {
    if tc <= 0.0 || tc >= 1.0 {
        return (0.0, 0.0, 0.0);
    }
    // Smoothly continuous downward-angled medial lacrimal beak
    let beak = 0.044
        * sstep(0.0, 0.045, tc)
        * (-((tc - 0.06) / 0.075).powi(2)).exp()
        * (1.0 - sstep(0.13, 0.26, tc));

    // Architectural, firm, sleek flat-arched Hunter upper lid
    let s = (PI * tc.powf(0.86)).sin().max(0.0);
    let flat_exp = lerp(0.5, 0.78, clamp((arch - 0.6) / 0.8, 0.0, 1.0));
    let raw_u = s.powf(flat_exp);
    let plateau =
        1.0 - 0.14 * (-((tc - 0.49) / 0.22).powi(2)).exp() * clamp(1.3 - arch * 0.45, 0.2, 1.15);
    let inner_taper_u = sstep(0.0, 0.15, tc).powf(0.76);
    let outer_taper_u = sstep(1.0, 0.80, tc).powf(0.82);
    let su = clamp(
        raw_u * plateau * (0.2 + 0.8 * inner_taper_u) * (0.22 + 0.78 * outer_taper_u) * 1.12,
        0.0,
        1.04,
    );

    // Taut, nearly straight upward-sweeping Hunter lower lid
    let sl_base = (PI * tc.powf(1.04)).sin().max(0.0).powf(0.62);
    let sl_flat = 1.0 - 0.16 * (-((tc - 0.52) / 0.26).powi(2)).exp();
    let inner_taper_l = sstep(0.0, 0.19, tc).powf(0.85);
    let outer_taper_l = sstep(1.0, 0.82, tc).powf(0.76);
    let sl = clamp(
        sl_base * sl_flat * (0.16 + 0.84 * inner_taper_l) * (0.24 + 0.76 * outer_taper_l) * 1.12,
        0.0,
        1.02,
    );

    (su, sl, beak)
}

#[inline]
fn eval_y(
    tc: f32,
    pose: &EyePose,
    params: &AnatomyParams,
    inner_y: f32,
    outer_y: f32,
) -> (f32, f32, f32, f32, f32, f32) {
    let p = &pose.profile;
    let (su, sl, beak) = eval_shape(tc, params.upper_arch);
    let skew = p.aperture_skew;
    let slant = p.brow_slant;
    let midline = lerp(inner_y, outer_y, tc)
        + beak
        + skew * 0.045 * (PI * 2.0 * tc).sin() * su
        + slant * 0.055 * (tc - 0.42) * (PI * tc).sin();

    let open = (p.aperture_open * params.eye_openness).max(0.0);
    let lid_follow = if pose.pitch > 0.0 {
        pose.pitch * 0.36
    } else {
        pose.pitch * 0.20
    };
    let breath = 1.0 + pose.breath * 0.008;

    let upper_amp = (0.375 * open * (0.86 + 0.16 * params.upper_arch) * breath - lid_follow
        + pose.flinch * 0.05)
        .max(0.04);
    let lower_amp = (0.325 * (0.72 + 0.28 * open) * (0.58 + 0.54 * params.lower_curve) * breath
        - p.lower_lift * 0.15
        + pose.pitch * 0.10)
        .max(0.04);

    let asym_u = clamp(
        1.0 + skew * (tc - 0.5) * 0.48 - slant * (tc - 0.42) * 0.52,
        0.42,
        1.42,
    );
    let asym_l = clamp(
        1.0 - skew * (tc - 0.5) * 0.36 - if slant < 0.0 { slant * 0.12 } else { 0.0 },
        0.48,
        1.35,
    );

    let upper_open = midline - upper_amp * su * asym_u - pose.yaw * 0.022 * (tc - 0.5) * su;
    let lower_open = midline + lower_amp * sl * asym_l + pose.yaw * 0.015 * (tc - 0.5) * sl;

    let closed = lerp(midline, lower_open, 0.56) + 0.015 * (PI * tc).sin();
    let lid_u = clamp(pose.lid * 1.03 - 0.02 * su, 0.0, 1.0);
    let lid_l = clamp(pose.lid, 0.0, 1.0);
    let upper = lerp(closed, upper_open, lid_u.powf(0.88));
    let lower = lerp(closed + 0.004, lower_open, lid_l.powf(0.62));

    (upper, lower, midline, su, sl, upper_open)
}

#[inline]
pub fn aperture_at(x: f32, pose: &EyePose, params: &AnatomyParams) -> ApertureSlice {
    let p = &pose.profile;
    let w_mul = (0.94 + 0.06 * p.aperture_wide) * params.eye_width;
    let left_x = -1.35 * w_mul;
    let right_x = 1.38 * w_mul;
    let span = (right_x - left_x).max(0.25);
    let t = (x - left_x) / span;
    let tc = clamp(t, 0.0, 1.0);
    let in_range = t > 0.0 && t < 1.0;

    let tilt = params.canthal_tilt;
    let inner_y = 0.045 + tilt * 0.72 - p.brow_slant * 0.018;
    let outer_y = -0.026 - tilt * 0.96 + p.brow_slant * 0.055;

    let (upper, lower, midline, su, sl, upper_open) = eval_y(tc, pose, params, inner_y, outer_y);

    let (upper_slope, lower_slope) = if in_range {
        let eps = 0.008;
        let ta = clamp(tc - eps, 0.001, 0.999);
        let tb = clamp(tc + eps, 0.001, 0.999);
        let a = eval_y(ta, pose, params, inner_y, outer_y);
        let b = eval_y(tb, pose, params, inner_y, outer_y);
        let dx = ((tb - ta) * span).max(0.002);
        (
            clamp((b.0 - a.0) / dx, -4.0, 4.0),
            clamp((b.1 - a.1) / dx, -4.0, 4.0),
        )
    } else {
        let s = (outer_y - inner_y) / span;
        (s, s)
    };

    let t_ext = clamp((t + 0.02) / 1.06, 0.0, 1.0);
    let crease_env = (PI * t_ext.powf(0.92)).sin().max(0.0);
    let hood = clamp(params.hooding, 0.0, 1.25);
    let base_gap = lerp(0.145, 0.068, clamp(hood / 1.1, 0.0, 1.0)) * params.crease_height;
    let lat_tuck = lerp(1.18, 0.58, sstep(0.28, 0.88, tc) * clamp(hood, 0.0, 1.0));
    let open_ref = if in_range {
        upper_open
    } else {
        lerp(inner_y, outer_y, tc)
    };
    let crease_lift = (1.0 - pose.lid) * 0.045 + clamp(p.aperture_open - 1.0, -0.2, 0.35) * -0.04;
    let upper_crease = lerp(open_ref, upper, 0.14)
        - (base_gap * lat_tuck * (0.35 + 0.65 * crease_env) + 0.025)
        - crease_lift
        + p.brow_slant * 0.06 * (tc - 0.5)
        + pose.pitch * 0.05;

    let brow_fold =
        lerp(-0.34, -0.46, tc) - lerp(0.18, 0.06, clamp(hood, 0.0, 1.0)) - 0.06 * (PI * tc).sin()
            + if p.brow_slant < 0.0 {
                -p.brow_slant * 0.09 * (1.0 - tc * 0.65)
            } else {
                p.brow_slant * 0.06 * (tc - 0.35)
            }
            + p.hood_tension * 0.035 * (1.0 - tc * 0.5);

    let lower_crease = lower + (0.12 + 0.07 * (PI * tc).sin()) * (1.0 - p.lower_lift * 0.25);

    let lash_line_w = if in_range {
        (0.014 + 0.048 * (PI * tc.powf(0.76)).sin().max(0.0).powf(0.62) * (0.68 + 0.42 * tc))
            * params.lash_line
            * (0.72 + 0.28 * pose.lid)
    } else {
        0.0
    };

    let crease_mask = if t > -0.02 && t < 1.04 {
        sstep(-0.02, 0.14, t) * (1.0 - sstep(0.82, 1.04, t)) * (0.28 + 0.72 * pose.lid)
    } else {
        0.0
    };

    ApertureSlice {
        t,
        in_range,
        upper,
        lower,
        upper_crease,
        lower_crease,
        brow_fold,
        crease_mask,
        su,
        sl,
        midline,
        left_x,
        right_x,
        inner_y,
        outer_y,
        upper_slope,
        lower_slope,
        lash_line_w,
    }
}

/// Soft, painterly, eye-only periorbital vignette envelope (strictly eyelids & orbital fold).
#[inline]
pub fn periorbital_alpha(x: f32, y: f32, params: &AnatomyParams, ap: &ApertureSlice) -> f32 {
    let w_mul = params.eye_width;
    let o_mul = 0.85 + 0.15 * params.eye_openness;
    let tilt_ang = -(ap.inner_y - ap.outer_y).atan2((ap.right_x - ap.left_x).max(0.5)) * 0.75;
    let ct = tilt_ang.cos();
    let st = tilt_ang.sin();
    let cx = x - 0.02;
    let cy = y + 0.05;
    let rx = cx * ct + cy * st;
    let ry = -cx * st + cy * ct;

    let half_w = 1.88 * w_mul;
    let hy = if ry < 0.0 { 0.96 * o_mul } else { 0.76 * o_mul };
    let nx = rx / half_w;
    let ny = ry / (hy * (1.0 - 0.14 * clamp(nx * nx, 0.0, 1.0)));
    let d = (nx * nx + ny * ny).sqrt();
    let fade = 1.0 - sstep(0.42, 1.02, d);
    fade * fade * (3.0 - 2.0 * fade)
}

pub fn build_lashes() -> Vec<MascLashSeed> {
    let mut mr = Mulberry32::new(6103);
    let mut out = Vec::with_capacity(84);

    let upper_count = 68usize;
    for i in 0..upper_count {
        let u = i as f32 / (upper_count - 1) as f32;
        let t = lerp(0.14, 0.99, u) + (mr.next_f32() - 0.5) * 0.014;
        let env = sstep(0.10, 0.38, t).powf(0.9)
            * (0.56 + 0.64 * sstep(0.42, 0.92, t))
            * (1.0 - 0.25 * sstep(0.95, 1.0, t));
        let is_tuft = i % 5 == 0;
        let base_angle = if u < 0.22 {
            lerp(-2.22, -1.62, u / 0.22)
        } else {
            lerp(-1.62, -0.20, ((u - 0.22) / 0.78).powf(0.72))
        };
        let curl = if u < 0.22 {
            0.28
        } else {
            lerp(-0.18, -0.44, (u - 0.22) / 0.78)
        };
        let len = (if is_tuft { 0.165 } else { 0.105 }) * env * (0.78 + mr.next_f32() * 0.38);
        let angle = base_angle + (mr.next_f32() - 0.5) * 0.22;
        let curl_v = curl + (mr.next_f32() - 0.5) * 0.14;
        let weight = if is_tuft {
            0.86
        } else {
            0.55 + mr.next_f32() * 0.25
        };
        let priority = if is_tuft {
            mr.next_f32() * 0.3
        } else {
            0.2 + mr.next_f32() * 0.8
        };
        out.push(MascLashSeed {
            t: clamp(t, 0.13, 0.995),
            len,
            angle,
            curl: curl_v,
            thick: (if is_tuft { 0.013 } else { 0.009 }) * (0.72 + 0.35 * env),
            weight,
            priority,
            lower: false,
        });
    }

    let lower_count = 16usize;
    for i in 0..lower_count {
        let u = i as f32 / (lower_count - 1) as f32;
        let t = lerp(0.38, 0.92, u) + (mr.next_f32() - 0.5) * 0.024;
        let env = (PI * u.powf(0.8)).sin().max(0.0) * (0.55 + 0.45 * u);
        let len = (0.068 + mr.next_f32() * 0.048) * (0.4 + 0.72 * env);
        let angle = lerp(1.28, 0.46, u) + (mr.next_f32() - 0.5) * 0.22;
        let weight = 0.24 + mr.next_f32() * 0.18;
        let priority = 0.15 + mr.next_f32() * 0.85;
        out.push(MascLashSeed {
            t: clamp(t, 0.34, 0.94),
            len,
            angle,
            curl: lerp(-0.14, -0.34, u),
            thick: 0.0055,
            weight,
            priority,
            lower: true,
        });
    }

    out
}
