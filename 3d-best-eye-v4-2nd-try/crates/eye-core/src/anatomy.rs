//! Distinct anatomical geometry for all three eye profiles:
//! - Masculine: ported verbatim from `second-best-eye/` (cubic Bezier hunter eye + sculpted brow + crisp lashes)
//! - Feminine: ported verbatim from `3d-best-eye/` (anime-inspired realism + double lid + feathered 5-strand lash fans)
//! - Entity: ported from `best-eye/` / `3d-best-eye/` (floating muscular mantle, papillae, cilia, bio-filaments)
//!
//! Also contains the unified real-geometry `pupil_field` supporting smooth round,
//! Rage vertical cat-slit (for ALL 3 profiles), W-bar, diamond, and exact IQ 2D Heart SDF.

use std::f32::consts::{PI, SQRT_2};

use crate::math::{clamp, gauss, h2, lerp, sstep, Rng, TAU};
use crate::types::{AnatomyId, AnatomyParams, EyeConfig, EyePose, PupilShapeMode};

pub const IRIS_R_ENTITY: f32 = 0.62;
pub const IRIS_R_MASC: f32 = 0.46;
pub const IRIS_D_ENTITY: f32 = 0.88;
pub const IRIS_LUT_SIZE: usize = 128;

const BASE_INNER_X: f32 = -1.12;
const BASE_OUTER_X: f32 = 1.16;
const BASE_INNER_Y: f32 = 0.038;
const BASE_OUTER_Y: f32 = -0.022;

#[inline]
fn beta_norm(a: f32, b: f32) -> f32 {
    let t = a / (a + b);
    t.powf(a) * (1.0 - t).powf(b)
}

#[inline]
fn shaped_arch(t: f32, peak: f32, pow_l: f32, pow_r: f32) -> f32 {
    if t <= 0.0 || t >= 1.0 {
        return 0.0;
    }
    if t < peak {
        1.0 - (1.0 - t / peak).powf(pow_l)
    } else {
        1.0 - (1.0 - (1.0 - t) / (1.0 - peak)).powf(pow_r)
    }
}

#[inline]
fn beta_arch(t: f32, a: f32, b: f32) -> f32 {
    if t <= 0.0 || t >= 1.0 {
        return 0.0;
    }
    (t.powf(a) * (1.0 - t).powf(b)) / beta_norm(a, b)
}

#[inline(always)]
pub fn eval_cubic(p0: f32, p1: f32, p2: f32, p3: f32, s: f32) -> f32 {
    let u = 1.0 - s;
    u * u * u * p0 + 3.0 * u * u * s * p1 + 3.0 * u * s * s * p2 + s * s * s * p3
}

#[inline(always)]
pub fn eval_cubic_deriv(p0: f32, p1: f32, p2: f32, p3: f32, s: f32) -> f32 {
    let u = 1.0 - s;
    3.0 * u * u * (p1 - p0) + 6.0 * u * s * (p2 - p1) + 3.0 * s * s * (p3 - p2)
}

#[inline]
fn solve_cubic_s_for_x(x: f32, x0: f32, x1: f32, x2: f32, x3: f32) -> f32 {
    let mut s = clamp((x - x0) / (x3 - x0).max(0.001), 0.0, 1.0);
    for _ in 0..5 {
        let err = eval_cubic(x0, x1, x2, x3, s) - x;
        let dx = eval_cubic_deriv(x0, x1, x2, x3, s);
        if dx.abs() < 1e-4 {
            break;
        }
        s = clamp(s - err / dx, 0.0, 1.0);
    }
    s
}

#[derive(Clone, Copy, Debug, Default)]
pub struct CubicPt {
    pub x: f32,
    pub y: f32,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct BrowCurve {
    pub x0: f32,
    pub y0: f32,
    pub x1: f32,
    pub y1: f32,
    pub x2: f32,
    pub y2: f32,
    pub x3: f32,
    pub y3: f32,
    pub base_thick: f32,
}

/// Exact Masculine cubic Bezier rig ported from `second-best-eye/src/eye/anatomy.ts`.
#[derive(Clone, Copy, Debug, Default)]
pub struct MascRig {
    pub left_x: f32,
    pub right_x: f32,
    pub inner_y: f32,
    pub outer_y: f32,
    pub u0: CubicPt,
    pub u1: CubicPt,
    pub u2: CubicPt,
    pub u3: CubicPt,
    pub l0: CubicPt,
    pub l1: CubicPt,
    pub l2: CubicPt,
    pub l3: CubicPt,
    pub crease_offset: f32,
    pub hood_depth: f32,
    pub aegyo_offset: f32,
    pub iris_r: f32,
    pub iris_oval: f32,
    pub iris_y_offset: f32,
    pub brow: BrowCurve,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct ApertureSlice {
    pub t: f32,
    pub in_range: bool,
    pub upper: f32,
    pub lower: f32,
    pub upper_crease: f32,
    pub lower_crease: f32,
    pub brow_y: f32,
    pub brow_env: f32,
    pub crease_env: f32,
    pub su: f32,
    pub sl: f32,
    pub midline: f32,
    pub left_x: f32,
    pub right_x: f32,
    pub upper_slope: f32,
    pub lower_slope: f32,
}

/// Builds the Masculine Hunter Eye Bezier rig directly from `second-best-eye`.
pub fn build_masc_rig(params: &AnatomyParams, pose: &EyePose) -> MascRig {
    let p = &pose.profile;
    let breath = 1.0 + pose.breath * 0.008;
    let w = params.eye_width
        * lerp(0.92, 1.08, clamp((p.aperture_wide - 0.85) / 0.35, 0.0, 1.0))
        * breath;
    let h = params.eye_openness * breath;
    let open = clamp(p.aperture_open, 0.0, 1.38);
    let tilt = params.canthal_tilt;

    let lid_follow_up = if pose.pitch > 0.0 {
        pose.pitch * 0.42
    } else {
        pose.pitch * 0.24
    };
    let lid_follow_low = if pose.pitch > 0.0 {
        pose.pitch * 0.14
    } else {
        pose.pitch * 0.08
    };
    let skew = p.aperture_skew;
    let lower_lift = p.lower_lift * 0.22;

    let left_x = -1.16 * w;
    let right_x = 1.22 * w;
    let inner_y = 0.085 + tilt * 0.12 - skew * 0.03;
    let outer_y = -0.07 - tilt * 0.22 + skew * 0.04;

    let up_open_scale = h * lerp(0.42, 1.0, clamp(open, 0.0, 1.0))
        + (open - 1.0).max(0.0) * h * 0.58
        + pose.flinch * 0.05;
    let low_open_scale = h * (0.82 + 0.18 * clamp(open, 0.2, 1.3));

    // Sharp decisive rise from medial tear duct, sleek straight-confident plane veiling top ~24% of iris
    let u_peak_l = -0.49 * up_open_scale + lid_follow_up * 0.85 + skew * 0.14;
    let u_peak_r = -0.45 * up_open_scale + lid_follow_up * 0.95 - skew * 0.16;
    let u1 = CubicPt {
        x: lerp(left_x, right_x, 0.16),
        y: (inner_y - 0.06).min(u_peak_l),
    };
    let u2 = CubicPt {
        x: lerp(left_x, right_x, 0.78),
        y: (outer_y - 0.05).min(u_peak_r),
    };

    // Taut, flat-disciplined lower lid with subtle clean lateral sweep upward
    let l_peak_l = (inner_y + 0.04).max(0.36 * low_open_scale - lower_lift * 0.78 + lid_follow_low);
    let l_peak_r = (outer_y + 0.06).max(0.42 * low_open_scale - lower_lift * 1.05 + lid_follow_low);
    let l1 = CubicPt {
        x: lerp(left_x, right_x, 0.28),
        y: l_peak_l,
    };
    let l2 = CubicPt {
        x: lerp(left_x, right_x, 0.76),
        y: l_peak_r,
    };

    let seam_y1 = lerp(inner_y, l1.y, 0.52) + 0.04;
    let seam_y2 = lerp(outer_y, l2.y, 0.56) + 0.03;
    let c0 = CubicPt {
        x: left_x,
        y: inner_y + 0.01,
    };
    let c1 = CubicPt {
        x: lerp(left_x, right_x, 0.28),
        y: seam_y1,
    };
    let c2 = CubicPt {
        x: lerp(left_x, right_x, 0.72),
        y: seam_y2,
    };
    let c3 = CubicPt {
        x: right_x,
        y: outer_y + 0.01,
    };

    let lid_u = clamp(pose.lid * 1.02, 0.0, 1.0).powf(0.92);
    let lid_l = clamp(pose.lid, 0.0, 1.0).powf(0.68);
    let cu0 = CubicPt {
        x: left_x,
        y: lerp(c0.y, inner_y, lid_u),
    };
    let cu1 = CubicPt {
        x: lerp(c1.x, u1.x, lid_u),
        y: lerp(c1.y, u1.y, lid_u),
    };
    let cu2 = CubicPt {
        x: lerp(c2.x, u2.x, lid_u),
        y: lerp(c2.y, u2.y, lid_u),
    };
    let cu3 = CubicPt {
        x: right_x,
        y: lerp(c3.y, outer_y, lid_u),
    };

    let cl0 = CubicPt {
        x: left_x,
        y: lerp(c0.y + 0.004, inner_y, lid_l),
    };
    let cl1 = CubicPt {
        x: lerp(c1.x, l1.x, lid_l),
        y: lerp(c1.y + 0.004, l1.y, lid_l),
    };
    let cl2 = CubicPt {
        x: lerp(c2.x, l2.x, lid_l),
        y: lerp(c2.y + 0.004, l2.y, lid_l),
    };
    let cl3 = CubicPt {
        x: right_x,
        y: lerp(c3.y + 0.004, outer_y, lid_l),
    };

    let crease_offset = 0.115 * params.crease_height * (0.48 + 0.52 * lid_u);
    let aegyo_offset = 0.11;

    // Emotional brow lift & inner furrow/sorrow tilt mapped cleanly from brow_slant
    let b_lift = if pose.pitch < 0.0 {
        pose.pitch * 0.08
    } else {
        0.0
    } + (p.aperture_open - 1.0).max(0.0) * 0.14;
    let b_inner = p.brow_slant * 0.105; // + lifts inner (sad/fear), - drops inner (rage/hunt)
    let arch = params.brow_arch;

    let brow = BrowCurve {
        x0: left_x * 1.10,
        y0: -0.52 - b_lift - b_inner + arch * 0.04,
        x1: lerp(left_x, right_x, 0.28),
        y1: -0.61 - b_lift - b_inner * 0.36 - arch * 0.20,
        x2: lerp(left_x, right_x, 0.78),
        y2: -0.71 - b_lift + b_inner * 0.14 - arch * 0.30,
        x3: right_x * 1.22,
        y3: -0.53 - b_lift + b_inner * 0.18 + arch * 0.06,
        base_thick: 0.098 * params.brow_thickness,
    };

    MascRig {
        left_x,
        right_x,
        inner_y,
        outer_y,
        u0: cu0,
        u1: cu1,
        u2: cu2,
        u3: cu3,
        l0: cl0,
        l1: cl1,
        l2: cl2,
        l3: cl3,
        crease_offset,
        hood_depth: params.hooding,
        aegyo_offset,
        iris_r: IRIS_R_MASC * params.iris_size,
        iris_oval: params.iris_oval,
        iris_y_offset: -0.105,
        brow,
    }
}

pub fn masc_aperture_at(x: f32, rig: &MascRig, pose: &EyePose) -> ApertureSlice {
    let span = (rig.right_x - rig.left_x).max(0.2);
    let t = (x - rig.left_x) / span;
    let tc = clamp(t, 0.0, 1.0);
    let in_range = t > 0.0 && t < 1.0;
    let xc = clamp(x, rig.left_x, rig.right_x);

    let su = solve_cubic_s_for_x(xc, rig.u0.x, rig.u1.x, rig.u2.x, rig.u3.x);
    let sl = solve_cubic_s_for_x(xc, rig.l0.x, rig.l1.x, rig.l2.x, rig.l3.x);

    let upper = eval_cubic(rig.u0.y, rig.u1.y, rig.u2.y, rig.u3.y, su);
    let lower = eval_cubic(rig.l0.y, rig.l1.y, rig.l2.y, rig.l3.y, sl);

    let udx = eval_cubic_deriv(rig.u0.x, rig.u1.x, rig.u2.x, rig.u3.x, su);
    let udy = eval_cubic_deriv(rig.u0.y, rig.u1.y, rig.u2.y, rig.u3.y, su);
    let ldx = eval_cubic_deriv(rig.l0.x, rig.l1.x, rig.l2.x, rig.l3.x, sl);
    let ldy = eval_cubic_deriv(rig.l0.y, rig.l1.y, rig.l2.y, rig.l3.y, sl);
    let upper_slope = clamp(udy / udx.abs().max(0.02), -4.0, 4.0);
    let lower_slope = clamp(ldy / ldx.abs().max(0.02), -4.0, 4.0);

    let crease_taper = (PI * clamp(tc * 0.96 + 0.02, 0.0, 1.0))
        .sin()
        .max(0.0)
        .powf(0.58);
    let crease_flat = (1.0 - pose.lid) * 0.04 * crease_taper;
    let upper_crease = upper - rig.crease_offset * crease_taper + crease_flat;

    let lower_taper = (PI * tc).sin().max(0.0);
    let lower_crease = lower + rig.aegyo_offset * lower_taper.powf(0.72);
    let midline = lerp(rig.inner_y, rig.outer_y, tc);
    let shape = if in_range { (PI * tc).sin() } else { 0.0 };

    ApertureSlice {
        t,
        in_range,
        upper,
        lower,
        upper_crease,
        lower_crease,
        brow_y: -2.0,
        brow_env: 0.0,
        crease_env: crease_taper,
        su: shape,
        sl: shape,
        midline,
        left_x: rig.left_x,
        right_x: rig.right_x,
        upper_slope,
        lower_slope,
    }
}

/// Evaluates sculpted Masculine eyebrow spline coverage (`second-best-eye`).
pub fn masc_brow_coverage(x: f32, y: f32, rig: &MascRig) -> (f32, f32, f32, f32) {
    let b = &rig.brow;
    let min_y = b.y0.min(b.y1).min(b.y2).min(b.y3) - b.base_thick - 0.12;
    let max_y = b.y0.max(b.y1).max(b.y2).max(b.y3) + b.base_thick + 0.08;
    if y < min_y || y > max_y || x < b.x0 - 0.10 || x > b.x3 + 0.10 {
        return (0.0, 1.0, 0.0, 0.0);
    }
    let s = solve_cubic_s_for_x(clamp(x, b.x0, b.x3), b.x0, b.x1, b.x2, b.x3);
    let bx = eval_cubic(b.x0, b.x1, b.x2, b.x3, s);
    let by = eval_cubic(b.y0, b.y1, b.y2, b.y3, s);
    let dx = eval_cubic_deriv(b.x0, b.x1, b.x2, b.x3, s);
    let dy = eval_cubic_deriv(b.y0, b.y1, b.y2, b.y3, s);
    let len = h2(dx, dy).max(1e-5);
    let tx = dx / len;
    let ty = dy / len;

    let rx = x - bx;
    let ry = y - by;
    let perp = (-ry * tx + rx * ty).abs();
    let along = rx * tx + ry * ty;

    let head = sstep(0.0, 0.09, s);
    let tail = 1.0 - sstep(0.56, 1.0, s);
    let arch_boost = 0.06 * gauss(s - 0.72, 0.18);
    let half_thick =
        b.base_thick * (0.58 + 0.42 * head) * (0.12 + 0.88 * tail.powf(0.88)) + arch_boost;

    let end_fade = if s <= 0.001 || s >= 0.999 {
        1.0 - sstep(0.0, 0.06, along.abs())
    } else {
        1.0
    };
    if end_fade <= 0.01 {
        return (0.0, tx, ty, s);
    }
    let signed_perp = ry * tx - rx * ty;
    let edge_soft = if signed_perp > 0.0 {
        half_thick * 0.42
    } else {
        half_thick * 0.62
    };
    let cov = (1.0 - sstep(half_thick - edge_soft, half_thick + 0.015, perp))
        * end_fade
        * (0.52 + 0.48 * head);
    (cov, tx, ty, s)
}

/// Exact Feminine curves ported from `3d-best-eye/src/eye/anatomy.ts`.
fn fem_curves(t: f32, pose: &EyePose, params: &AnatomyParams) -> (f32, f32, f32, f32, f32) {
    let p = &pose.profile;
    let tc = clamp(t, 0.0, 1.0);
    let in_range = t > 0.0 && t < 1.0;

    let tilt = params.canthal_tilt;
    let inner_y = 0.115 + tilt * 0.1;
    let outer_y = -0.025 - tilt * 0.34;
    let wing_flick = -gauss(tc - 0.98, 0.085) * 0.028 * clamp(0.6 + tilt * 2.0, 0.2, 1.4);
    let medial_dip = gauss(tc - 0.025, 0.05) * 0.032;
    let midline = lerp(inner_y, outer_y, tc.powf(0.92)) + medial_dip + wing_flick;

    let mut su = 0.0;
    if in_range {
        let dome = beta_arch(tc, 0.88, 1.06);
        let full = shaped_arch(tc, 0.45, 1.95, 1.55).powf(0.92);
        su = lerp(dome, full, 0.46) * (1.0 + 0.055 * gauss(tc - 0.44, 0.22));
    }

    let mut sl = 0.0;
    if in_range {
        let soft = beta_arch(tc, 1.18, 0.86);
        let round = shaped_arch(tc, 0.56, 1.7, 2.05).powf(0.94);
        sl = lerp(soft, round, 0.48);
    }

    let open_raw = clamp(p.aperture_open, 0.0, 1.38);
    let open = (if open_raw > 1.0 {
        1.0 + (open_raw - 1.0) * 0.78
    } else {
        open_raw
    }) * params.eye_openness;
    let lid_follow = if pose.pitch > 0.0 {
        pose.pitch * 0.38
    } else {
        pose.pitch * 0.2
    };
    let hood_drop = (params.hooding - 0.14) * 0.085;

    let upper_amp = (0.56 * open - hood_drop - lid_follow + pose.flinch * 0.045).max(0.08);
    let lower_amp = (0.345 * (0.76 + 0.24 * open) * (0.8 + 0.2 * params.eye_openness)
        - p.lower_lift * 0.13
        + pose.pitch * 0.12)
        .max(0.085);

    let skew = p.aperture_skew * 0.5;
    let sad_slant = p.brow_slant * (0.3 * gauss(tc - 0.28, 0.22) - 0.2 * gauss(tc - 0.78, 0.22));
    let asym_u = 1.0 + skew * (tc - 0.5) * 0.38 + sad_slant;
    let asym_l = 1.0 - skew * (tc - 0.5) * 0.28;

    let upper_open = midline - upper_amp * su * asym_u - pose.yaw * 0.02 * (tc - 0.5) * su;
    let lower_open = midline + lower_amp * sl * asym_l + pose.yaw * 0.014 * (tc - 0.5) * sl;

    let closed_seam = lower_open - (lower_open - upper_open) * 0.2;
    let lid = clamp(pose.lid, 0.0, 1.0);
    let upper = lerp(closed_seam, upper_open, lid.powf(0.9));
    let lower = lerp(closed_seam + 0.003, lower_open, lid.powf(0.65));
    (upper, lower, su, sl, midline)
}

pub fn fem_aperture_at(x: f32, pose: &EyePose, params: &AnatomyParams) -> ApertureSlice {
    let p = &pose.profile;
    let breath = 1.0 + pose.breath * 0.007;
    let left_x = -1.16 * (0.94 + 0.06 * p.aperture_wide) * params.eye_width * breath;
    let right_x = 1.22 * (0.94 + 0.06 * p.aperture_wide) * params.eye_width * breath;
    let span = (right_x - left_x).max(0.25);
    let t = (x - left_x) / span;
    let tc = clamp(t, 0.0, 1.0);
    let in_range = t > 0.0 && t < 1.0;

    let (upper, lower, su, sl, midline) = fem_curves(t, pose, params);
    let eps = 0.004;
    let (u0, l0, ..) = fem_curves(clamp(t - eps, 0.0005, 0.9995), pose, params);
    let (u1, l1, ..) = fem_curves(clamp(t + eps, 0.0005, 0.9995), pose, params);
    let upper_slope = clamp((u1 - u0) / (2.0 * eps * span), -4.0, 4.0);
    let lower_slope = clamp((l1 - l0) / (2.0 * eps * span), -4.0, 4.0);

    let crease_t = (t - 0.07) / 0.98;
    let crease_env = if crease_t > 0.0 && crease_t < 1.0 {
        (PI * crease_t).sin().powf(1.35)
    } else {
        0.0
    };
    let hood_factor = clamp(params.hooding, 0.0, 1.0);
    let base_gap = lerp(0.185, 0.085, hood_factor) * params.crease_height;
    let med_taper = 0.52 + 0.48 * sstep(0.0, 0.36, tc);
    let lat_grace = 1.0 - 0.14 * sstep(0.74, 1.0, tc);
    let gap = base_gap * med_taper * lat_grace * (0.42 + 0.58 * pose.lid);
    let crease_arc = midline
        - (0.56 * params.eye_openness) * beta_arch(clamp(crease_t, 0.0, 1.0), 0.92, 1.0)
        - gap * 0.9;
    let upper_crease =
        lerp(crease_arc, upper - gap, 0.68) - p.brow_slant * 0.06 * gauss(tc - 0.28, 0.25);

    let lower_crease = lower + (0.155 + 0.045 * p.lower_lift) * sl.powf(0.88);

    let brow_t = (t + 0.08) / 1.24;
    let brow_env = if brow_t > 0.0 && brow_t < 1.0 {
        sstep(0.0, 0.22, brow_t) * (1.0 - sstep(0.68, 1.0, brow_t))
    } else {
        0.0
    };
    let brow_arch =
        shaped_arch(clamp(brow_t, 0.0, 1.0), 0.64, 1.85, 2.0) * (0.155 + params.brow_arch * 0.2);
    let brow_base_y = -0.82 - (params.eye_openness - 1.0) * 0.22;
    let brow_slant = -p.brow_slant * 0.13 * gauss(brow_t - 0.18, 0.26)
        - params.canthal_tilt * 0.18 * (brow_t - 0.32);
    let brow_y = brow_base_y - brow_arch - brow_slant + pose.pitch * 0.045;

    ApertureSlice {
        t,
        in_range,
        upper,
        lower,
        upper_crease,
        lower_crease,
        brow_y,
        brow_env,
        crease_env,
        su,
        sl,
        midline,
        left_x,
        right_x,
        upper_slope,
        lower_slope,
    }
}

/// Entity floating organism aperture slice.
pub fn entity_aperture_at(x: f32, pose: &EyePose, params: &AnatomyParams) -> ApertureSlice {
    let p = &pose.profile;
    let breath = 1.0 + pose.breath * 0.015;
    let left_x = BASE_INNER_X * p.aperture_wide * params.eye_width * breath;
    let right_x = BASE_OUTER_X * p.aperture_wide * params.eye_width * breath;
    let span = (right_x - left_x).max(0.2);
    let t = (x - left_x) / span;
    let tc = clamp(t, 0.0, 1.0);
    let in_range = t > 0.0 && t < 1.0;

    let nu = beta_norm(0.96, 1.14);
    let nl = beta_norm(1.08, 0.98);
    let nc = beta_norm(0.94, 1.0);

    let su = if in_range {
        tc.powf(0.96) * (1.0 - tc).powf(1.14) / nu
    } else {
        0.0
    };
    let sl = if in_range {
        tc.powf(1.08) * (1.0 - tc).powf(0.98) / nl
    } else {
        0.0
    };
    let sc = if in_range {
        tc.powf(0.94) * (1.0 - tc) / nc
    } else {
        0.0
    };

    let skew = p.aperture_skew;
    let tilt = params.canthal_tilt * 0.25;
    let midline = lerp(
        BASE_INNER_Y + skew * 0.08 + tilt * 0.4,
        BASE_OUTER_Y - skew * 0.08 - tilt,
        tc,
    ) - 0.018 * (PI * tc).sin()
        + skew * 0.06 * (TAU * tc).sin() * sc;

    let lid_follow = if pose.pitch > 0.0 {
        pose.pitch * 0.44
    } else {
        pose.pitch * 0.22
    };
    let open = p.aperture_open.max(0.0) * params.eye_openness;
    let upper_amp = (0.61 * open * breath - lid_follow + pose.flinch * 0.06).max(0.08);
    let lower_amp =
        (0.54 * (0.76 + 0.24 * open) * breath - p.lower_lift * 0.22 + pose.pitch * 0.14).max(0.08);

    let asym_u = 1.0 + skew * (tc - 0.5) * 0.58;
    let asym_l = 1.0 - skew * (tc - 0.5) * 0.42;

    let upper_open = midline - upper_amp * su * asym_u - pose.yaw * 0.03 * (tc - 0.5) * su;
    let lower_open = midline + lower_amp * sl * asym_l + pose.yaw * 0.02 * (tc - 0.5) * sl;

    let closed = midline + 0.05 * (PI * tc).sin().max(0.0).powf(0.85);
    let lid_u = clamp(pose.lid * 1.06 - 0.04 * su, 0.0, 1.0);
    let lid_l = clamp(pose.lid, 0.0, 1.0);
    let upper = lerp(closed, upper_open, lid_u.powf(0.92));
    let lower = lerp(closed + 0.005, lower_open, lid_l.powf(0.72));

    let upper_crease = midline - (0.78 + 0.06 * open) * params.crease_height * sc * breath
        + pose.pitch * 0.09 * sc
        - (1.0 - pose.lid) * 0.025;
    let lower_crease = midline + (0.71 + 0.05 * open) * params.crease_height * sc * breath
        - p.lower_lift * 0.08 * sc
        + (1.0 - pose.lid) * 0.018;

    let dsu = if in_range && tc > 0.002 && tc < 0.998 {
        (0.96 * tc.powf(-0.04) * (1.0 - tc).powf(1.14)
            - 1.14 * tc.powf(0.96) * (1.0 - tc).powf(0.14))
            / (nu * span)
    } else {
        0.0
    };
    let dsl = if in_range && tc > 0.002 && tc < 0.998 {
        (1.08 * tc.powf(0.08) * (1.0 - tc).powf(0.98)
            - 0.98 * tc.powf(1.08) * (1.0 - tc).powf(-0.02))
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
        brow_y: -2.0,
        brow_env: 0.0,
        crease_env: sc,
        su,
        sl,
        midline,
        left_x,
        right_x,
        upper_slope: clamp(-upper_amp * lid_u * dsu, -4.0, 4.0),
        lower_slope: clamp(lower_amp * lid_l * dsl, -4.0, 4.0),
    }
}

pub fn mantle_outer_radius(theta: f32, pose: &EyePose, params: &AnatomyParams) -> f32 {
    let c = theta.cos();
    let s = theta.sin();
    let p = &pose.profile;
    let breath = 1.0 + pose.breath * 0.018;
    let rx = 1.46 * (0.9 + 0.1 * p.aperture_wide) * (0.86 + 0.14 * params.eye_width) * breath;
    let ry = 0.99
        * (0.94 + 0.06 * clamp(p.aperture_open, 0.5, 1.2))
        * (0.86 + 0.14 * params.eye_openness)
        * breath;
    let base = (rx * ry) / (ry * ry * c * c + rx * rx * s * s).sqrt();
    let lateral = c.abs().powf(4.2) * 0.28 * if c > 0.0 { 1.06 } else { 0.96 };
    let tension = clamp(p.hood_tension, 0.0, 1.3);
    let skew = p.aperture_skew;
    let lobes = 0.032 * (theta * 3.0 + 0.55).sin()
        + 0.022 * (theta * 2.0 - 0.25 + skew * 0.7).cos()
        + (0.014 + tension * 0.012) * (theta * 5.0 - 1.1 + pose.time * 0.35).sin()
        + (0.008 + tension * 0.01) * (theta * 12.0 + 0.5 - pose.time * 0.22).sin();
    base + lateral + lobes
}

/// Exact Inigo Quilez 2D Heart SDF (y points UP, tip at (0,0), top notch at (0,1)).
#[inline]
pub fn sd_heart(x: f32, y: f32) -> f32 {
    let ax = x.abs();
    if y + ax > 1.0 {
        let dx = ax - 0.25;
        let dy = y - 0.75;
        (dx * dx + dy * dy).sqrt() - SQRT_2 * 0.25
    } else {
        let d1 = ax * ax + (y - 1.0) * (y - 1.0);
        let m = 0.5 * (ax + y).max(0.0);
        let d2 = (ax - m) * (ax - m) + (y - m) * (y - m);
        let d = d1.min(d2).sqrt();
        if ax - y < 0.0 {
            -d
        } else {
            d
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct PupilSample {
    /// Normalized field: <= 1 inside pupil, 1 exact rim, > 1 outside.
    pub pf: f32,
    /// 0..1 active geometric heart blend.
    pub heart_mix: f32,
    /// Signed distance to heart contour (in heart-normalized units, <0 inside) for soft glow.
    pub heart_sd: f32,
}

/// Unified real-geometry pupil field shared across Entity, Masculine, and Feminine,
/// and across every ASCII & Pixel rendering mode.
#[inline]
#[allow(clippy::too_many_arguments)]
pub fn pupil_field(
    un: f32,
    vn: f32,
    theta: f32,
    base_size: f32,
    pose: &EyePose,
    anatomy: AnatomyId,
    shape_override: PupilShapeMode,
    config: &EyeConfig,
) -> PupilSample {
    let prof = &pose.profile;
    let is_human = anatomy != AnatomyId::Entity;

    let mut aspect = prof.pupil_aspect;
    let mut wave = prof.pupil_wave;
    let mut pinch = prof.pupil_pinch;
    let mut lobes = prof.pupil_lobes;
    let mut lobe_amp = prof.pupil_lobe_amp;
    let mut skew = prof.pupil_skew;
    let mut ruff_jitter = prof.pupil_ruff_jitter;

    match shape_override {
        PupilShapeMode::Round => {
            aspect = 1.0;
            wave = 0.0;
            pinch = 0.0;
            lobes = 0.0;
            lobe_amp = 0.0;
            skew = 0.0;
            ruff_jitter = if is_human {
                0.04
            } else {
                ruff_jitter.min(0.14)
            };
        }
        PupilShapeMode::Slit => {
            aspect = 0.14;
            wave = 0.0;
            pinch = 0.94;
            lobes = 0.0;
            lobe_amp = 0.0;
            skew = 0.0;
        }
        PupilShapeMode::Diamond => {
            aspect = 0.88;
            wave = 0.0;
            pinch = 0.88;
            lobes = 4.0;
            lobe_amp = 0.04;
            skew = 0.0;
        }
        PupilShapeMode::WBar => {
            aspect = 2.25;
            wave = 0.92;
            pinch = 0.22;
            lobes = 0.0;
            lobe_amp = 0.0;
            skew = 0.0;
        }
        PupilShapeMode::Auto | PupilShapeMode::Heart => {
            if is_human {
                // Humans stay cleanly round normally, EXCEPT smooth vertical cat-slit on Rage!
                let rs = if config.rage_slit_enabled {
                    clamp(prof.rage_slit * config.rage_slit_strength, 0.0, 1.0)
                } else {
                    0.0
                };
                // Smooth perceptual curve so narrowing is progressive & dramatic at high rage
                let rs_curve = rs * rs * (3.0 - 2.0 * rs);
                let target_aspect = if anatomy == AnatomyId::Masculine {
                    0.15
                } else {
                    0.165
                };
                aspect = lerp(1.0, target_aspect, rs_curve);
                pinch = lerp(0.0, 0.94, rs_curve);
                wave = 0.0;
                lobes = 0.0;
                lobe_amp = 0.0;
                skew = 0.0;
                ruff_jitter = (ruff_jitter * 0.12).min(0.05);
            }
        }
    }

    let (u, v) = if skew.abs() > 0.002 {
        let cs = skew.cos();
        let sn = skew.sin();
        (un * cs + vn * sn, -un * sn + vn * cs)
    } else {
        (un, vn)
    };

    let k = clamp(aspect, 0.11, 2.8);
    let mut rx = clamp(base_size * k.powf(0.68), 0.032, 0.945);
    let mut ry = clamp(base_size / k.powf(0.56), 0.055, 0.945);

    // Tall sleek vertical cat-slit elongation for Rage & Slit mode
    if k < 0.36 && pinch > 0.35 {
        let slit_boost =
            clamp((0.36 - k) / 0.24, 0.0, 1.0) * clamp((pinch - 0.35) / 0.55, 0.0, 1.0);
        let max_ry = match anatomy {
            AnatomyId::Masculine => 0.84,
            AnatomyId::Feminine => 0.86,
            AnatomyId::Entity => 0.88,
        };
        ry = clamp(lerp(ry, max_ry, slit_boost * 0.76), 0.28, max_ry);
        let min_rx = if is_human { 0.044 } else { 0.036 };
        rx = clamp(rx * (1.0 - slit_boost * 0.24), min_rx, 0.45);
    }

    let mut vw = v;
    let mut ry_local = ry;
    if wave > 0.004 {
        let wave_offset = (u * 8.4).cos() * (-u * u * 0.55).exp();
        vw += wave * 0.145 * wave_offset;
        ry_local *= 1.0 - wave * 0.3 * (0.45 + 0.55 * (-u * u * 4.5).exp());
    }

    let p_clamp = clamp(pinch, 0.0, 1.0);
    let exp = lerp(2.0, 1.12, p_clamp);
    let au = u.abs() / rx.max(0.022);
    let av = vw.abs() / ry_local.max(0.022);
    let mut d = if (exp - 2.0).abs() < 0.005 {
        (au * au + av * av).sqrt()
    } else {
        (au.powf(exp) + av.powf(exp)).powf(1.0 / exp)
    };

    if lobe_amp > 0.002 && lobes > 0.0 {
        let mod_v = (theta * lobes + (pose.time * 0.7).sin() * 0.22).cos();
        d /= 1.0 + lobe_amp * mod_v;
    }

    if ruff_jitter > 0.01 {
        let ruff = ((theta * 19.0 + pose.time * 0.8).sin() * 0.55
            + (theta * 37.0 - pose.time * 3.1).sin() * 0.45)
            * 0.024
            * ruff_jitter;
        d /= 1.0 + ruff;
    }

    // Geometric heart-shaped pupil (active in Strongly in Love when enabled, or forced via shape_override)
    let forced_heart = shape_override == PupilShapeMode::Heart;
    let heart_mix = if forced_heart {
        1.0
    } else if config.heart_enabled && shape_override == PupilShapeMode::Auto {
        clamp(prof.heart_weight, 0.0, 1.0)
    } else {
        0.0
    };

    if heart_mix > 0.002 {
        let pulse = 1.0
            + (pose.time * TAU * config.heart_pulse_speed).sin()
                * config.heart_pulse_amp
                * (0.4 + 0.6 * heart_mix);
        let anat_scale = match anatomy {
            AnatomyId::Masculine => 0.94,
            AnatomyId::Feminine => 1.04,
            AnatomyId::Entity => 1.0,
        };
        let hs = clamp(
            config.heart_size * anat_scale * pulse * config.pupil_scale,
            0.2,
            0.88,
        ) * 1.18;
        // Center plump anime heart inside the iris (vn points down, flip to y-up)
        let hx = un / (hs * 1.1);
        let hy = -vn / hs + 0.56;
        let sd = sd_heart(hx, hy);
        // Scale SDF smoothly so pf = 1 on exact contour, < 1 inside, > 1 outside
        let pf_heart = (1.0 + sd * 2.55).max(0.0);
        let hm = heart_mix * heart_mix * (3.0 - 2.0 * heart_mix);
        return PupilSample {
            pf: lerp(d, pf_heart, hm),
            heart_mix: hm,
            heart_sd: sd,
        };
    }

    PupilSample {
        pf: d,
        heart_mix: 0.0,
        heart_sd: 1.0,
    }
}

pub fn describe_pupil_shape(
    profile: &crate::types::EmotionProfile,
    anatomy: AnatomyId,
    shape: PupilShapeMode,
    config: &EyeConfig,
) -> &'static str {
    if shape == PupilShapeMode::Heart
        || (shape == PupilShapeMode::Auto && config.heart_enabled && profile.heart_weight > 0.35)
    {
        return "сердце";
    }
    if shape == PupilShapeMode::Slit {
        return "щелевой";
    }
    if shape == PupilShapeMode::WBar {
        return "W-зрачок";
    }
    if shape == PupilShapeMode::Diamond {
        return "ромб";
    }
    if shape == PupilShapeMode::Round {
        return "круглый";
    }
    if anatomy != AnatomyId::Entity {
        if config.rage_slit_enabled && profile.rage_slit * config.rage_slit_strength > 0.3 {
            return "кошачья щель";
        }
        if profile.love_weight > 0.35 {
            return "расширенный";
        }
        return "круглый";
    }
    if profile.pupil_aspect < 0.38 {
        "верт. щель"
    } else if profile.pupil_wave > 0.35 {
        "W-волна"
    } else if profile.pupil_pinch > 0.55 {
        "ромбовидный"
    } else {
        "овоид"
    }
}

// ---------------------------------------------------------------------------
// Deterministic seeded micro-anatomy tables & 128x128 iris LUT
// ---------------------------------------------------------------------------

#[derive(Clone, Debug)]
pub struct VeinBranch {
    pub pts: Vec<[f32; 2]>,
    pub w: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct CiliumSeed {
    pub theta: f32,
    pub len: f32,
    pub bend: f32,
    pub weight: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct FilamentSeed {
    pub theta: f32,
    pub len: f32,
    pub phase: f32,
    pub freq: f32,
    pub curve: f32,
    pub weight: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct PapillaSeed {
    pub theta: f32,
    pub u: f32,
    pub r: f32,
    pub bright: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct SporeSeed {
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub phase: f32,
    pub size: f32,
}

/// Masculine lash seed (`second-best-eye`).
#[derive(Clone, Copy, Debug)]
pub struct MascLashSeed {
    pub t: f32,
    pub upper: bool,
    pub len: f32,
    pub angle: f32,
    pub thick: f32,
    pub cluster: f32,
}

/// Feminine 5-strand feathered tuft lash seed (`3d-best-eye`).
#[derive(Clone, Copy, Debug)]
pub struct FemLashSeed {
    pub t: f32,
    pub upper: bool,
    pub len: f32,
    pub fan: f32,
    pub curl: f32,
    pub width: f32,
    pub weight: f32,
    pub tier: u8,
}

#[derive(Clone, Debug)]
pub struct AnatomyTables {
    pub crypt_lut: Vec<f32>,
    pub fleck_lut: Vec<f32>,
    pub veins: Vec<VeinBranch>,
    pub cilia: Vec<CiliumSeed>,
    pub filaments: Vec<FilamentSeed>,
    pub papillae: Vec<PapillaSeed>,
    pub spores: Vec<SporeSeed>,
    pub masc_lashes: Vec<MascLashSeed>,
    pub fem_lashes: Vec<FemLashSeed>,
}

impl Default for AnatomyTables {
    fn default() -> Self {
        Self::new()
    }
}

impl AnatomyTables {
    pub fn new() -> Self {
        // 1. Pre-baked 128x128 iris crypt & fleck LUT
        let mut rnd = Rng::new(1977);
        struct Crypt {
            x: f32,
            y: f32,
            r: f32,
            s: f32,
            ca: f32,
            sa: f32,
        }
        struct Fleck {
            x: f32,
            y: f32,
            r: f32,
            s: f32,
            bright: bool,
        }
        let mut crypts = Vec::with_capacity(46);
        let mut flecks = Vec::with_capacity(84);
        for _ in 0..46 {
            let a = rnd.next_f32() * TAU;
            let rad = 0.28 + 0.66 * rnd.next_f32().powf(0.78);
            crypts.push(Crypt {
                x: a.cos() * rad,
                y: a.sin() * rad,
                r: 0.036 + rnd.next_f32() * 0.088,
                s: 0.4 + rnd.next_f32() * 0.55,
                ca: a.cos(),
                sa: a.sin(),
            });
        }
        for _ in 0..84 {
            let a = rnd.next_f32() * TAU;
            let rad = 0.18 + 0.78 * rnd.next_f32();
            flecks.push(Fleck {
                x: a.cos() * rad,
                y: a.sin() * rad,
                r: 0.018 + rnd.next_f32() * 0.044,
                s: 0.35 + rnd.next_f32() * 0.65,
                bright: rnd.next_f32() > 0.22,
            });
        }
        let mut crypt_lut = vec![0.0; IRIS_LUT_SIZE * IRIS_LUT_SIZE];
        let mut fleck_lut = vec![0.0; IRIS_LUT_SIZE * IRIS_LUT_SIZE];
        for py in 0..IRIS_LUT_SIZE {
            let ty = (py as f32 / (IRIS_LUT_SIZE - 1) as f32) * 2.2 - 1.1;
            for px in 0..IRIS_LUT_SIZE {
                let tx = (px as f32 / (IRIS_LUT_SIZE - 1) as f32) * 2.2 - 1.1;
                if tx * tx + ty * ty > 1.25 {
                    continue;
                }
                let mut ca_v = 0.0f32;
                let mut fa_v = 0.0f32;
                for fe in &crypts {
                    let dx = tx - fe.x;
                    let dy = ty - fe.y;
                    if dx.abs() > 0.24 || dy.abs() > 0.24 {
                        continue;
                    }
                    let dist = h2(
                        (dx * fe.ca + dy * fe.sa) / (fe.r * 1.9),
                        (-dx * fe.sa + dy * fe.ca) / fe.r,
                    );
                    if dist < 1.0 {
                        ca_v = ca_v.max((1.0 - dist) * fe.s);
                    }
                }
                for fe in &flecks {
                    let dx = tx - fe.x;
                    let dy = ty - fe.y;
                    if dx.abs() > 0.11 || dy.abs() > 0.11 {
                        continue;
                    }
                    let dist = h2(dx, dy) / fe.r;
                    if dist < 1.0 {
                        if fe.bright {
                            fa_v = fa_v.max((1.0 - dist) * fe.s);
                        } else {
                            ca_v = ca_v.max((1.0 - dist) * fe.s * 0.8);
                        }
                    }
                }
                let idx = py * IRIS_LUT_SIZE + px;
                crypt_lut[idx] = ca_v;
                fleck_lut[idx] = fa_v;
            }
        }

        // 2. Branching scleral capillaries
        let mut veins = Vec::new();
        let mut vr = Rng::new(4411);
        fn grow(
            vr: &mut Rng,
            veins: &mut Vec<VeinBranch>,
            mut x: f32,
            mut y: f32,
            ang: f32,
            w: f32,
            depth: u8,
        ) {
            let mut pts = vec![[x, y]];
            let steps = (7.0 + vr.next_f32() * 11.0).round() as usize;
            let mut a = ang;
            for _ in 0..steps {
                a += (vr.next_f32() - 0.5) * 0.78;
                x += a.cos() * 0.044;
                y += a.sin() * 0.044;
                let dist = h2(x, y);
                if !(0.60..=1.22).contains(&dist) {
                    break;
                }
                pts.push([x, y]);
                if depth < 3 && vr.next_f32() < 0.26 {
                    let sign = if vr.next_f32() < 0.5 { -1.0 } else { 1.0 };
                    let delta = 0.42 + vr.next_f32() * 0.72;
                    grow(vr, veins, x, y, a + sign * delta, w * 0.64, depth + 1);
                }
            }
            if pts.len() > 2 {
                veins.push(VeinBranch { pts, w });
            }
        }
        let roots = [
            (-1.14, 0.06, 0.06, 0.75),
            (-1.08, -0.25, -0.22, 0.5),
            (-1.06, 0.33, 0.4, 0.46),
            (1.16, -0.04, PI - 0.08, 0.78),
            (1.10, 0.29, PI + 0.34, 0.52),
            (1.10, -0.29, PI - 0.38, 0.46),
        ];
        for (rx, ry, ra, rw) in roots {
            grow(&mut vr, &mut veins, rx, ry, ra, rw, 0);
        }

        // 3. Entity cilia
        let mut cilia = Vec::with_capacity(116);
        let mut cr = Rng::new(3109);
        for i in 0..116 {
            let theta = (i as f32 / 116.0) * TAU + (cr.next_f32() - 0.5) * 0.04;
            let is_outer = i % 2 == 0;
            let s6 = (theta * 6.0 + 0.8).sin();
            let cluster = 0.55 + 0.45 * s6 * s6;
            cilia.push(CiliumSeed {
                theta,
                len: (if is_outer {
                    0.065 + cr.next_f32() * 0.14
                } else {
                    0.035 + cr.next_f32() * 0.065
                }) * cluster,
                bend: (cr.next_f32() - 0.5) * 0.65,
                weight: (if is_outer { 0.52 } else { 0.36 }) + cr.next_f32() * 0.34,
            });
        }

        // 4. Entity bio-filaments
        let mut filaments = Vec::with_capacity(16);
        let mut fr = Rng::new(7717);
        let anchor_angles: [f32; 16] = [
            -2.98, -2.72, -2.35, -1.88, -1.25, -0.78, -0.34, -0.08, 0.16, 0.44, 0.86, 1.38, 1.82,
            2.28, 2.68, 2.94,
        ];
        for a in anchor_angles {
            let lateral = 0.72 + 0.65 * a.cos().abs();
            filaments.push(FilamentSeed {
                theta: a + (fr.next_f32() - 0.5) * 0.08,
                len: (0.22 + fr.next_f32() * 0.36) * lateral,
                phase: fr.next_f32() * TAU,
                freq: 0.48 + fr.next_f32() * 0.72,
                curve: (fr.next_f32() - 0.5) * 1.15,
                weight: 0.42 + fr.next_f32() * 0.38,
            });
        }

        // 5. Entity sensory papillae
        let mut papillae = Vec::with_capacity(34);
        let mut pr = Rng::new(5521);
        for _ in 0..34 {
            papillae.push(PapillaSeed {
                theta: pr.next_f32() * TAU,
                u: 0.68 + pr.next_f32() * 0.24,
                r: 0.022 + pr.next_f32() * 0.038,
                bright: 0.45 + pr.next_f32() * 0.55,
            });
        }

        // 6. Floating ambient spores
        let mut spores = Vec::with_capacity(58);
        let mut sr = Rng::new(9001);
        for _ in 0..58 {
            let a = sr.next_f32() * TAU;
            let dist = 1.45 + sr.next_f32() * 1.95;
            spores.push(SporeSeed {
                x: a.cos() * dist * 1.35,
                y: a.sin() * dist * 0.92,
                vx: (sr.next_f32() - 0.5) * 0.05,
                vy: (sr.next_f32() - 0.5) * 0.04,
                phase: sr.next_f32() * TAU,
                size: 0.3 + sr.next_f32() * 0.7,
            });
        }

        // 7. Masculine lashes (verbatim from `second-best-eye`)
        let mut masc_lashes = Vec::new();
        let mut mr = Rng::new(6113);
        let masc_upper_t = [
            0.22, 0.32, 0.42, 0.52, 0.60, 0.68, 0.75, 0.81, 0.87, 0.92, 0.96, 0.99,
        ];
        for ct in masc_upper_t {
            let outer = 0.68 + 0.92 * sstep(0.50, 0.96, ct);
            masc_lashes.push(MascLashSeed {
                t: ct,
                upper: true,
                len: (0.065 + 0.065 * outer) * (0.9 + mr.next_f32() * 0.2),
                angle: lerp(-0.35, 1.24, ct.powf(1.15)),
                thick: 0.85 + 0.25 * sstep(0.55, 0.95, ct),
                cluster: 0.92,
            });
        }
        for ct in [0.46, 0.58, 0.70, 0.80, 0.88] {
            masc_lashes.push(MascLashSeed {
                t: ct,
                upper: false,
                len: 0.036 + mr.next_f32() * 0.024,
                angle: lerp(0.0, 0.72, ct),
                thick: 0.48,
                cluster: 0.52,
            });
        }

        // 8. Feminine 5-strand feathered tuft lashes (verbatim from `3d-best-eye`)
        let mut fem_lashes = Vec::new();
        let mut fmr = Rng::new(8293);
        let cluster_ts = [
            0.16, 0.24, 0.33, 0.42, 0.51, 0.60, 0.69, 0.78, 0.86, 0.93, 0.985,
        ];
        for (cl, &ct) in cluster_ts.iter().enumerate() {
            let cu = cl as f32 / (cluster_ts.len() - 1) as f32;
            let env = sstep(0.08, 0.28, ct) * (0.48 + 0.96 * sstep(0.26, 0.95, ct).powf(1.12));
            let base_fan = lerp(-0.56, 1.28, cu.powf(0.86));
            for sub in -2..=2i32 {
                let dist = sub.abs();
                let is_core = dist == 0;
                let st = clamp(
                    ct + sub as f32 * (0.012 + 0.005 * cu) + (fmr.next_f32() - 0.5) * 0.004,
                    0.08,
                    0.996,
                );
                let conv = -(sub as f32) * (0.065 + 0.02 * cu);
                fem_lashes.push(FemLashSeed {
                    t: st,
                    upper: true,
                    len: (if is_core {
                        0.22 + fmr.next_f32() * 0.028
                    } else if dist == 1 {
                        0.18 + fmr.next_f32() * 0.024
                    } else {
                        0.13 + fmr.next_f32() * 0.022
                    }) * env,
                    fan: base_fan + conv + (fmr.next_f32() - 0.5) * 0.04,
                    curl: (0.44 + 0.24 * cu) + (fmr.next_f32() - 0.5) * 0.06,
                    width: if is_core {
                        0.024 + 0.009 * cu
                    } else if dist == 1 {
                        0.016 + 0.005 * cu
                    } else {
                        0.01
                    },
                    weight: if is_core {
                        0.98
                    } else if dist == 1 {
                        0.84
                    } else {
                        0.58
                    },
                    tier: if dist <= 1 { 0 } else { 1 },
                });
            }
        }
        let f_lower_ts = [0.36, 0.46, 0.55, 0.64, 0.73, 0.81, 0.88, 0.94];
        for (i, &ct) in f_lower_ts.iter().enumerate() {
            let u = i as f32 / (f_lower_ts.len() - 1) as f32;
            let env = (0.45 + 0.65 * sstep(0.35, 0.85, ct)) * (1.0 - 0.18 * sstep(0.92, 0.98, ct));
            for sub in 0..=1u8 {
                fem_lashes.push(FemLashSeed {
                    t: clamp(
                        ct + sub as f32 * 0.024 + (fmr.next_f32() - 0.5) * 0.008,
                        0.3,
                        0.97,
                    ),
                    upper: false,
                    len: (if sub == 0 {
                        0.095 + fmr.next_f32() * 0.02
                    } else {
                        0.062 + fmr.next_f32() * 0.018
                    }) * env,
                    fan: lerp(-0.14, 0.96, u) + (fmr.next_f32() - 0.5) * 0.08,
                    curl: 0.28 + 0.2 * u,
                    width: if sub == 0 { 0.011 } else { 0.007 },
                    weight: if sub == 0 { 0.56 } else { 0.34 },
                    tier: sub,
                });
            }
        }

        Self {
            crypt_lut,
            fleck_lut,
            veins,
            cilia,
            filaments,
            papillae,
            spores,
            masc_lashes,
            fem_lashes,
        }
    }

    #[inline(always)]
    pub fn sample_iris_lut(&self, tx: f32, ty: f32) -> (f32, f32) {
        let fx = ((tx + 1.1) / 2.2) * (IRIS_LUT_SIZE - 1) as f32;
        let fy = ((ty + 1.1) / 2.2) * (IRIS_LUT_SIZE - 1) as f32;
        let ix = fx.round() as i32;
        let iy = fy.round() as i32;
        if ix < 0 || iy < 0 || ix >= IRIS_LUT_SIZE as i32 || iy >= IRIS_LUT_SIZE as i32 {
            return (0.0, 0.0);
        }
        let idx = iy as usize * IRIS_LUT_SIZE + ix as usize;
        (self.crypt_lut[idx], self.fleck_lut[idx])
    }
}
