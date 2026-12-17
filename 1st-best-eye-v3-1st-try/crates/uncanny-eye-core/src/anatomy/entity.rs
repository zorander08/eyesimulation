//! Entity — autonomous non-human organic ocular organism (from `best-eye/`).

use crate::anatomy::ApertureSlice;
use crate::math::{clamp, lerp, PI};
use crate::types::{AnatomyParams, EyePose};

const INNER_X: f32 = -1.12;
const OUTER_X: f32 = 1.16;
const INNER_Y: f32 = 0.038;
const OUTER_Y: f32 = -0.022;

fn beta_norm(a: f32, b: f32) -> f32 {
    let t = a / (a + b);
    t.powf(a) * (1.0 - t).powf(b)
}

#[inline]
pub fn aperture_at(x: f32, pose: &EyePose, params: &AnatomyParams) -> ApertureSlice {
    let nu = beta_norm(0.96, 1.14);
    let nl = beta_norm(1.08, 0.98);
    let nc = beta_norm(0.94, 1.0);

    let p = &pose.profile;
    let breath = 1.0 + pose.breath * 0.015;
    let w_mul = p.aperture_wide * params.eye_width * breath;
    let left_x = INNER_X * w_mul;
    let right_x = OUTER_X * w_mul;
    let span = (right_x - left_x).max(0.2);
    let t = (x - left_x) / span;
    let tc = clamp(t, 0.0, 1.0);
    let in_range = t > 0.0 && t < 1.0;

    let su = if in_range {
        (tc.powf(0.96) * (1.0 - tc).powf(1.14)) / nu
    } else {
        0.0
    };
    let sl = if in_range {
        (tc.powf(1.08) * (1.0 - tc).powf(0.98)) / nl
    } else {
        0.0
    };
    let sc = if in_range {
        (tc.powf(0.94) * (1.0 - tc)) / nc
    } else {
        0.0
    };

    let skew = p.aperture_skew;
    let tilt = params.canthal_tilt;
    let inner_y = INNER_Y + skew * 0.08 + tilt * 0.5;
    let outer_y = OUTER_Y - skew * 0.08 - tilt * 0.5;

    let org_wave = if in_range {
        0.008 * (tc * PI * 3.0 + pose.time * 0.9).sin() * sc
    } else {
        0.0
    };
    let midline = lerp(inner_y, outer_y, tc) - 0.018 * (PI * tc).sin()
        + skew * 0.06 * (PI * 2.0 * tc).sin() * sc
        + org_wave;

    let lid_follow = if pose.pitch > 0.0 {
        pose.pitch * 0.44
    } else {
        pose.pitch * 0.22
    };
    let open = (p.aperture_open * params.eye_openness).max(0.0);
    let upper_amp =
        (0.61 * open * params.upper_arch * breath - lid_follow + pose.flinch * 0.06).max(0.06);
    let lower_amp = (0.54 * (0.76 + 0.24 * open) * params.lower_curve * breath
        - p.lower_lift * 0.22
        + pose.pitch * 0.14)
        .max(0.06);

    let slant = p.brow_slant;
    let asym_u = clamp(
        1.0 + skew * (tc - 0.5) * 0.58 - slant * (tc - 0.45) * 0.42,
        0.45,
        1.45,
    );
    let asym_l = clamp(1.0 - skew * (tc - 0.5) * 0.42, 0.5, 1.4);

    let upper_open = midline - upper_amp * su * asym_u - pose.yaw * 0.03 * (tc - 0.5) * su;
    let lower_open = midline + lower_amp * sl * asym_l + pose.yaw * 0.02 * (tc - 0.5) * sl;

    let closed = midline + 0.05 * (PI * tc).sin().max(0.0).powf(0.85);
    let lid_u = clamp(pose.lid * 1.06 - 0.04 * su, 0.0, 1.0);
    let lid_l = clamp(pose.lid, 0.0, 1.0);
    let upper = lerp(closed, upper_open, lid_u.powf(0.92));
    let lower = lerp(closed + 0.005, lower_open, lid_l.powf(0.72));

    let c_scale = params.crease_height;
    let upper_crease = midline - (0.78 + 0.06 * open) * c_scale * sc * breath
        + pose.pitch * 0.09 * sc
        - (1.0 - pose.lid) * 0.025;
    let lower_crease = midline + (0.71 + 0.05 * open) * sc * breath - p.lower_lift * 0.08 * sc
        + (1.0 - pose.lid) * 0.018;

    let dsu = if in_range {
        (0.96 * tc.max(0.002).powf(-0.04) * (1.0 - tc).powf(1.14)
            - 1.14 * tc.powf(0.96) * (1.0 - tc).max(0.002).powf(0.14))
            / (nu * span)
    } else {
        0.0
    };
    let dsl = if in_range {
        (1.08 * tc.powf(0.08) * (1.0 - tc).powf(0.98)
            - 0.98 * tc.powf(1.08) * (1.0 - tc).max(0.002).powf(-0.02))
            / (nl * span)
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
        brow_fold: upper_crease - 0.14,
        crease_mask: if in_range {
            clamp(su * 1.5, 0.0, 1.0)
        } else {
            0.0
        },
        su,
        sl,
        midline,
        left_x,
        right_x,
        inner_y,
        outer_y,
        upper_slope: clamp(-upper_amp * lid_u * dsu, -4.0, 4.0),
        lower_slope: clamp(lower_amp * lid_l * dsl, -4.0, 4.0),
        lash_line_w: 0.0,
    }
}

#[inline]
pub fn mantle_outer_radius(theta: f32, pose: &EyePose, params: &AnatomyParams) -> f32 {
    let c = theta.cos();
    let s = theta.sin();
    let p = &pose.profile;
    let breath = 1.0 + pose.breath * 0.018;
    let rx = 1.46 * (0.9 + 0.1 * p.aperture_wide) * (0.86 + 0.14 * params.eye_width) * breath;
    let ry = 0.99
        * (0.94 + 0.06 * clamp(p.aperture_open, 0.5, 1.2))
        * (0.88 + 0.12 * params.eye_openness)
        * breath;
    let base = (rx * ry) / (ry * ry * c * c + rx * rx * s * s).sqrt().max(1e-4);
    let lateral = c.abs().powf(4.2) * 0.28 * if c > 0.0 { 1.06 } else { 0.96 };
    let tension = clamp(p.hood_tension, 0.0, 1.3);
    let skew = p.aperture_skew;
    let lobes = 0.032 * (theta * 3.0 + 0.55).sin()
        + 0.022 * (theta * 2.0 - 0.25 + skew * 0.7).cos()
        + (0.014 + tension * 0.012) * (theta * 5.0 - 1.1 + pose.time * 0.35).sin()
        + (0.008 + tension * 0.01) * (theta * 12.0 + 0.5 - pose.time * 0.22).sin();
    base + lateral + lobes
}
