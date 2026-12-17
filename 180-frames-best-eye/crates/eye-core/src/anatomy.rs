use std::sync::OnceLock;

use crate::math::{clamp, gauss, h2, lerp, sstep, Rng, PI, TAU};
use crate::types::{AnatomyId, AnatomyParams, EmotionProfile, EyePose, PupilShapeId};

pub const BASE_INNER_X: f32 = -1.12;
pub const BASE_OUTER_X: f32 = 1.16;
pub const BASE_INNER_Y: f32 = 0.038;
pub const BASE_OUTER_Y: f32 = -0.022;

pub const IRIS_R_ENTITY: f32 = 0.62;
pub const IRIS_R_MASC: f32 = 0.46;
pub const IRIS_R_FEM: f32 = 0.54;
pub const IRIS_D: f32 = 0.88;

fn beta_norm(a: f32, b: f32) -> f32 {
    let t = a / (a + b);
    t.powf(a) * (1.0 - t).powf(b)
}

#[derive(Clone, Copy, Debug)]
pub struct ApertureSlice {
    pub t: f32,
    pub in_range: bool,
    pub upper: f32,
    pub lower: f32,
    pub upper_crease: f32,
    pub lower_crease: f32,
    pub su: f32,
    pub sl: f32,
    pub midline: f32,
    pub left_x: f32,
    pub right_x: f32,
    pub upper_slope: f32,
    pub lower_slope: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct CubicPt {
    pub x: f32,
    pub y: f32,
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

#[inline(always)]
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

#[derive(Clone, Copy, Debug)]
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
    pub min_y: f32,
    pub max_y: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct HumanRig {
    pub is_masc: bool,
    pub left_x: f32,
    pub right_x: f32,
    pub inner_y: f32,
    pub outer_y: f32,
    pub u: [CubicPt; 4],
    pub l: [CubicPt; 4],
    pub crease_offset: f32,
    pub hood_depth: f32,
    pub aegyo_offset: f32,
    pub iris_r: f32,
    pub iris_oval: f32,
    pub iris_y_offset: f32,
    pub brow: BrowCurve,
}

/// Preserves second-best-eye's exact frame-level cubic-Bezier eyelid & eyebrow rig
/// for Masculine (Idealized Hunter Eye) and Feminine (Idealized Anime-Inspired Eye).
pub fn build_human_rig(anatomy: AnatomyId, params: &AnatomyParams, pose: &EyePose) -> HumanRig {
    let is_masc = anatomy == AnatomyId::Masculine;
    let p = &pose.profile;
    let breath = 1.0 + pose.breath * 0.008;
    let w = params.eye_width * lerp(0.92, 1.08, clamp((p.aperture_wide - 0.85) / 0.35, 0.0, 1.0)) * breath;
    let h = params.eye_height * breath;
    let open = clamp(p.aperture_open, 0.0, 1.38);
    let tilt = params.canthal_tilt;

    let lid_follow_up = if pose.pitch > 0.0 { pose.pitch * 0.42 } else { pose.pitch * 0.24 };
    let lid_follow_low = if pose.pitch > 0.0 { pose.pitch * 0.14 } else { pose.pitch * 0.08 };
    let skew = p.aperture_skew;
    let lower_lift = p.lower_lift * if is_masc { 0.22 } else { 0.26 };

    let left_x = if is_masc { -1.16 } else { -1.13 } * w;
    let right_x = if is_masc { 1.22 } else { 1.18 } * w;

    let base_inner_y = if is_masc { 0.085 } else { 0.095 };
    let base_outer_y = if is_masc { -0.07 } else { -0.025 };
    let inner_y = base_inner_y + tilt * 0.12 - skew * 0.03;
    let outer_y = base_outer_y - tilt * 0.22 + skew * 0.04;

    let up_open_scale =
        h * lerp(0.42, 1.0, clamp(open, 0.0, 1.0)) + (open - 1.0).max(0.0) * h * 0.58 + pose.flinch * 0.05;
    let low_open_scale = h * (0.82 + 0.18 * clamp(open, 0.2, 1.3));

    let (u1, u2, l1, l2) = if is_masc {
        let u_peak_l = -0.49 * up_open_scale + lid_follow_up * 0.85 + skew * 0.14;
        let u_peak_r = -0.45 * up_open_scale + lid_follow_up * 0.95 - skew * 0.16;
        let u1 = CubicPt { x: lerp(left_x, right_x, 0.16), y: (inner_y - 0.06).min(u_peak_l) };
        let u2 = CubicPt { x: lerp(left_x, right_x, 0.78), y: (outer_y - 0.05).min(u_peak_r) };
        let l_peak_l = (inner_y + 0.04).max(0.36 * low_open_scale - lower_lift * 0.78 + lid_follow_low);
        let l_peak_r = (outer_y + 0.06).max(0.42 * low_open_scale - lower_lift * 1.05 + lid_follow_low);
        let l1 = CubicPt { x: lerp(left_x, right_x, 0.28), y: l_peak_l };
        let l2 = CubicPt { x: lerp(left_x, right_x, 0.76), y: l_peak_r };
        (u1, u2, l1, l2)
    } else {
        let u_peak_l = -0.82 * up_open_scale + lid_follow_up * 0.92 + skew * 0.22;
        let u_peak_r = -0.78 * up_open_scale + lid_follow_up * 0.95 - skew * 0.14;
        let u1 = CubicPt { x: lerp(left_x, right_x, 0.20), y: (inner_y - 0.08).min(u_peak_l) };
        let u2 = CubicPt { x: lerp(left_x, right_x, 0.72), y: (outer_y - 0.08).min(u_peak_r) };
        let l_peak_l = (inner_y + 0.06).max(0.50 * low_open_scale - lower_lift * 0.88 + lid_follow_low);
        let l_peak_r = (outer_y + 0.08).max(0.52 * low_open_scale - lower_lift * 1.12 + lid_follow_low);
        let l1 = CubicPt { x: lerp(left_x, right_x, 0.26), y: l_peak_l };
        let l2 = CubicPt { x: lerp(left_x, right_x, 0.74), y: l_peak_r };
        (u1, u2, l1, l2)
    };

    let seam_y1 = lerp(inner_y, l1.y, if is_masc { 0.52 } else { 0.46 }) + 0.04;
    let seam_y2 = lerp(outer_y, l2.y, if is_masc { 0.56 } else { 0.48 }) + 0.03;
    let c0 = CubicPt { x: left_x, y: inner_y + 0.01 };
    let c1 = CubicPt { x: lerp(left_x, right_x, 0.28), y: seam_y1 };
    let c2 = CubicPt { x: lerp(left_x, right_x, 0.72), y: seam_y2 };
    let c3 = CubicPt { x: right_x, y: outer_y + 0.01 };

    let lid_u = clamp(pose.lid * 1.02, 0.0, 1.0).powf(0.92);
    let lid_l = clamp(pose.lid, 0.0, 1.0).powf(0.68);
    let cu = [
        CubicPt { x: left_x, y: lerp(c0.y, inner_y, lid_u) },
        CubicPt { x: lerp(c1.x, u1.x, lid_u), y: lerp(c1.y, u1.y, lid_u) },
        CubicPt { x: lerp(c2.x, u2.x, lid_u), y: lerp(c2.y, u2.y, lid_u) },
        CubicPt { x: right_x, y: lerp(c3.y, outer_y, lid_u) },
    ];
    let cl = [
        CubicPt { x: left_x, y: lerp(c0.y + 0.004, inner_y, lid_l) },
        CubicPt { x: lerp(c1.x, l1.x, lid_l), y: lerp(c1.y + 0.004, l1.y, lid_l) },
        CubicPt { x: lerp(c2.x, l2.x, lid_l), y: lerp(c2.y + 0.004, l2.y, lid_l) },
        CubicPt { x: right_x, y: lerp(c3.y + 0.004, outer_y, lid_l) },
    ];

    let crease_offset = if is_masc { 0.115 } else { 0.195 } * params.crease_height * (0.48 + 0.52 * lid_u);
    let aegyo_offset = if is_masc { 0.11 } else { 0.155 };

    let b_lift = p.brow_lift * 0.18 + if pose.pitch < 0.0 { pose.pitch * 0.08 } else { 0.0 };
    let b_inner = p.brow_inner_tilt * 0.22;
    let arch = params.brow_arch;

    let (bx0, by0, bx1, by1, bx2, by2, bx3, by3, base_thick) = if is_masc {
        (
            left_x * 1.10,
            -0.52 - b_lift - b_inner + arch * 0.04,
            lerp(left_x, right_x, 0.28),
            -0.61 - b_lift - b_inner * 0.36 - arch * 0.20,
            lerp(left_x, right_x, 0.78),
            -0.71 - b_lift + b_inner * 0.14 - arch * 0.30,
            right_x * 1.22,
            -0.53 - b_lift + b_inner * 0.18 + arch * 0.06,
            0.098 * params.brow_thickness,
        )
    } else {
        (
            left_x * 1.06,
            -0.79 - b_lift - b_inner + arch * 0.04,
            lerp(left_x, right_x, 0.26),
            -0.98 - b_lift - b_inner * 0.38 - arch * 0.24,
            lerp(left_x, right_x, 0.70),
            -1.04 - b_lift + b_inner * 0.18 - arch * 0.30,
            right_x * 1.20,
            -0.78 - b_lift + b_inner * 0.22 + arch * 0.08,
            0.056 * params.brow_thickness,
        )
    };

    let min_y = by0.min(by1).min(by2).min(by3) - base_thick - 0.12;
    let max_y = by0.max(by1).max(by2).max(by3) + base_thick + 0.08;

    HumanRig {
        is_masc,
        left_x,
        right_x,
        inner_y,
        outer_y,
        u: cu,
        l: cl,
        crease_offset,
        hood_depth: params.hood_depth,
        aegyo_offset,
        iris_r: if is_masc { IRIS_R_MASC } else { IRIS_R_FEM } * params.iris_size,
        iris_oval: params.iris_oval,
        iris_y_offset: if is_masc { -0.105 } else { -0.09 },
        brow: BrowCurve {
            x0: bx0,
            y0: by0,
            x1: bx1,
            y1: by1,
            x2: bx2,
            y2: by2,
            x3: bx3,
            y3: by3,
            base_thick,
            min_y,
            max_y,
        },
    }
}

pub fn human_aperture_at(x: f32, rig: &HumanRig, pose: &EyePose) -> ApertureSlice {
    let span = (rig.right_x - rig.left_x).max(0.2);
    let t = (x - rig.left_x) / span;
    let tc = clamp(t, 0.0, 1.0);
    let in_range = t > 0.0 && t < 1.0;

    let xc = clamp(x, rig.left_x, rig.right_x);
    let su = solve_cubic_s_for_x(xc, rig.u[0].x, rig.u[1].x, rig.u[2].x, rig.u[3].x);
    let sl = solve_cubic_s_for_x(xc, rig.l[0].x, rig.l[1].x, rig.l[2].x, rig.l[3].x);

    let upper = eval_cubic(rig.u[0].y, rig.u[1].y, rig.u[2].y, rig.u[3].y, su);
    let lower = eval_cubic(rig.l[0].y, rig.l[1].y, rig.l[2].y, rig.l[3].y, sl);

    let dux = eval_cubic_deriv(rig.u[0].x, rig.u[1].x, rig.u[2].x, rig.u[3].x, su);
    let duy = eval_cubic_deriv(rig.u[0].y, rig.u[1].y, rig.u[2].y, rig.u[3].y, su);
    let dlx = eval_cubic_deriv(rig.l[0].x, rig.l[1].x, rig.l[2].x, rig.l[3].x, sl);
    let dly = eval_cubic_deriv(rig.l[0].y, rig.l[1].y, rig.l[2].y, rig.l[3].y, sl);

    let upper_slope = clamp(duy / dux.max(0.05), -4.5, 4.5);
    let lower_slope = clamp(dly / dlx.max(0.05), -4.5, 4.5);

    let crease_taper = if rig.is_masc {
        (PI * clamp(tc * 0.96 + 0.02, 0.0, 1.0)).sin().max(0.0).powf(0.58)
    } else {
        (PI * clamp(tc * 0.94 + 0.03, 0.0, 1.0)).sin().max(0.0).powf(0.52)
    };
    let crease_flat = (1.0 - pose.lid) * 0.04 * crease_taper;
    let upper_crease = upper - rig.crease_offset * crease_taper + crease_flat;

    let lower_taper = (PI * tc).sin().max(0.0);
    let lower_crease = lower + rig.aegyo_offset * lower_taper.powf(0.72);

    let midline = lerp(rig.inner_y, rig.outer_y, tc);
    let shape = if in_range { (PI * tc).sin().max(0.0) } else { 0.0 };

    ApertureSlice {
        t,
        in_range,
        upper,
        lower,
        upper_crease,
        lower_crease,
        su: shape,
        sl: shape,
        midline,
        left_x: rig.left_x,
        right_x: rig.right_x,
        upper_slope,
        lower_slope,
    }
}

#[inline(always)]
pub fn brow_coverage_at(x: f32, y: f32, rig: &HumanRig) -> (f32, f32, f32, f32) {
    let b = &rig.brow;
    if y < b.min_y || y > b.max_y || x < b.x0 - 0.10 || x > b.x3 + 0.10 {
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

    let head = sstep(0.0, if rig.is_masc { 0.09 } else { 0.14 }, s);
    let tail = 1.0 - sstep(if rig.is_masc { 0.56 } else { 0.50 }, 1.0, s);
    let arch_boost = if rig.is_masc { 0.06 * gauss(s - 0.72, 0.18) } else { 0.0 };
    let head_base = if rig.is_masc { 0.58 } else { 0.28 };
    let half_thick = b.base_thick
        * (head_base + (1.0 - head_base) * head)
        * (0.12 + 0.88 * tail.powf(if rig.is_masc { 0.88 } else { 0.95 }))
        + arch_boost;

    let end_fade = if s <= 0.001 || s >= 0.999 {
        1.0 - sstep(0.0, 0.06, along.abs())
    } else {
        1.0
    };
    if end_fade <= 0.01 {
        return (0.0, tx, ty, s);
    }

    let signed_perp = ry * tx - rx * ty;
    let edge_soft = if signed_perp > 0.0 { half_thick * 0.42 } else { half_thick * 0.62 };
    let cov = (1.0 - sstep(half_thick - edge_soft, half_thick + 0.015, perp)) * end_fade * (0.52 + 0.48 * head);
    (cov, tx, ty, s)
}

pub fn entity_aperture_at(x: f32, pose: &EyePose, params: &AnatomyParams) -> ApertureSlice {
    let tables = static_tables();
    let nu = tables.nu;
    let nl = tables.nl;
    let nc = tables.nc;

    let p = &pose.profile;
    let breath = 1.0 + pose.breath * 0.015;
    let left_x = BASE_INNER_X * p.aperture_wide * params.eye_width * breath;
    let right_x = BASE_OUTER_X * p.aperture_wide * params.eye_width * breath;
    let span = (right_x - left_x).max(0.2);
    let t = (x - left_x) / span;
    let tc = clamp(t, 0.0, 1.0);
    let in_range = t > 0.0 && t < 1.0;

    let su = if in_range { (tc.powf(0.96) * (1.0 - tc).powf(1.14)) / nu } else { 0.0 };
    let sl = if in_range { (tc.powf(1.08) * (1.0 - tc).powf(0.98)) / nl } else { 0.0 };
    let sc = if in_range { (tc.powf(0.94) * (1.0 - tc)) / nc } else { 0.0 };

    let skew = p.aperture_skew;
    let tilt = params.canthal_tilt;
    let midline = lerp(
        BASE_INNER_Y + skew * 0.08 + tilt * 0.14,
        BASE_OUTER_Y - skew * 0.08 - tilt * 0.18,
        tc,
    ) - 0.018 * (PI * tc).sin()
        + skew * 0.06 * (PI * 2.0 * tc).sin() * sc;

    let lid_follow = if pose.pitch > 0.0 { pose.pitch * 0.44 } else { pose.pitch * 0.22 };
    let open = p.aperture_open.max(0.0) * params.eye_height;
    let upper_amp = (0.61 * open * breath - lid_follow + pose.flinch * 0.06).max(0.08);
    let lower_amp = (0.54 * (0.76 + 0.24 * open) * breath - p.lower_lift * 0.22 + pose.pitch * 0.14).max(0.08);

    let asym_u = 1.0 + skew * (tc - 0.5) * 0.58;
    let asym_l = 1.0 - skew * (tc - 0.5) * 0.42;

    let upper_open = midline - upper_amp * su * asym_u - pose.yaw * 0.03 * (tc - 0.5) * su;
    let lower_open = midline + lower_amp * sl * asym_l + pose.yaw * 0.02 * (tc - 0.5) * sl;

    let closed = midline + 0.05 * (PI * tc).sin().max(0.0).powf(0.85);
    let lid_u = clamp(pose.lid * 1.06 - 0.04 * su, 0.0, 1.0);
    let lid_l = clamp(pose.lid, 0.0, 1.0);
    let upper = lerp(closed, upper_open, lid_u.powf(0.92));
    let lower = lerp(closed + 0.005, lower_open, lid_l.powf(0.72));

    let ch = params.crease_height;
    let upper_crease =
        midline - (0.78 + 0.06 * open) * ch * sc * breath + pose.pitch * 0.09 * sc - (1.0 - pose.lid) * 0.025;
    let lower_crease =
        midline + (0.71 + 0.05 * open) * ch * sc * breath - p.lower_lift * 0.08 * sc + (1.0 - pose.lid) * 0.018;

    // Guard tc away from 0/1 to avoid negative-exponent Infinity in derivatives.
    let (upper_slope, lower_slope) = if in_range {
        let ts = clamp(tc, 1e-4, 1.0 - 1e-4);
        let dsu = (0.96 * ts.powf(-0.04) * (1.0 - ts).powf(1.14) - 1.14 * ts.powf(0.96) * (1.0 - ts).powf(0.14))
            / (nu * span);
        let dsl = (1.08 * ts.powf(0.08) * (1.0 - ts).powf(0.98) - 0.98 * ts.powf(1.08) * (1.0 - ts).powf(-0.02))
            / (nl * span);
        (clamp(-upper_amp * lid_u * dsu, -4.0, 4.0), clamp(lower_amp * lid_l * dsl, -4.0, 4.0))
    } else {
        (0.0, 0.0)
    };

    ApertureSlice {
        t,
        in_range,
        upper,
        lower,
        upper_crease,
        lower_crease,
        su,
        sl,
        midline,
        left_x,
        right_x,
        upper_slope,
        lower_slope,
    }
}

pub fn mantle_outer_radius(theta: f32, pose: &EyePose, params: &AnatomyParams) -> f32 {
    let c = theta.cos();
    let s = theta.sin();
    let p = &pose.profile;
    let breath = 1.0 + pose.breath * 0.018;
    let rx = 1.46 * (0.9 + 0.1 * p.aperture_wide) * params.eye_width * breath;
    let ry = 0.99
        * (0.94 + 0.06 * clamp(p.aperture_open, 0.5, 1.2))
        * (0.88 + 0.12 * params.eye_height)
        * breath;
    let base = (rx * ry) / (ry * ry * c * c + rx * rx * s * s).sqrt().max(1e-4);
    let lateral = c.abs().powf(4.2) * 0.28 * if c > 0.0 { 1.06 } else { 0.96 };
    let tension = clamp(p.hood_tension * params.hood_depth, 0.0, 1.4);
    let skew = p.aperture_skew;
    let lobes = 0.032 * (theta * 3.0 + 0.55).sin()
        + 0.022 * (theta * 2.0 - 0.25 + skew * 0.7).cos()
        + (0.014 + tension * 0.012) * (theta * 5.0 - 1.1 + pose.time * 0.35).sin()
        + (0.008 + tension * 0.01) * (theta * 12.0 + 0.5 - pose.time * 0.22).sin();
    base + lateral + lobes
}

#[derive(Clone, Copy, Debug)]
pub struct PupilSample {
    /// Normalized radial field: `< 1` inside pupil, `1` on exact margin, `> 1` outside.
    pub pf: f32,
    /// Approximate Euclidean signed distance in iris-normalized coordinates (`< 0` inside).
    pub sd: f32,
    /// Outward unit normal of the pupil contour.
    pub nx: f32,
    pub ny: f32,
    /// 0..1 intensity of vertical feline slit morph (used for rim glow & predator tapetum).
    pub slit_t: f32,
}

/// Evaluates the morphing pupil field for Entity, Masculine, and Feminine.
///
/// For Masculine & Feminine in `Auto` mode:
/// - Calm emotions (`neutral`, `love`, `shock`, `fear`, `sadness`, `sleepy`, `dream`) stay
///   crisp, luminous, and anatomically circular.
/// - Predatory / angry emotions (`rage`, `hunt`, and partially `disgust`/`focus`) smoothly
///   morph into a razor-clean, lenticular parabolic feline slit (`|u/rx|^p + (v/ry)^2 = 1`)
///   with smooth convex sides, tapered needle tips, and uniform Euclidean signed distance
///   for crisp sub-pixel anti-aliasing.
#[inline]
pub fn pupil_field(
    un: f32,
    vn: f32,
    theta: f32,
    base_size: f32,
    profile: &EmotionProfile,
    time: f32,
    anatomy: AnatomyId,
    shape_override: PupilShapeId,
) -> PupilSample {
    let is_human = anatomy.is_human();

    // Fast path: human lenticular feline slit morph vs round/override
    if is_human && !matches!(shape_override, PupilShapeId::Diamond | PupilShapeId::WBar) {
        let mut slit_t = 0.0_f32;
        let mut target_rx = base_size;
        let mut target_ry = base_size;

        match shape_override {
            PupilShapeId::Round => {
                // Strictly circular human pupil
            }
            PupilShapeId::Auto => {
                // Smoothly engage feline slit as emotion narrows pupil_aspect (rage=0.20, hunt=0.15, disgust=0.58)
                let aspect_drive = sstep(0.86, 0.18, profile.pupil_aspect);
                let pinch_drive = sstep(0.28, 0.92, profile.pupil_pinch);
                slit_t = clamp(aspect_drive * 0.72 + pinch_drive * 0.28 * aspect_drive.sqrt(), 0.0, 1.0);
                // Smoothly scale slightly bolder/more readable width in rage, razor-sleek in hunt
                let size_scale = clamp(base_size / 0.30, 0.55, 1.65);
                let is_masc = anatomy == AnatomyId::Masculine;
                // Slightly sleeker in hunt (aspect 0.15) than rage (aspect 0.20), with rich readable velvet waist
                let extra_razor = sstep(0.24, 0.15, profile.pupil_aspect);
                let base_rx = lerp(if is_masc { 0.098 } else { 0.094 }, if is_masc { 0.078 } else { 0.076 }, extra_razor);
                let slit_rx = clamp(base_rx * size_scale, 0.056, 0.16);
                let slit_ry = clamp((if is_masc { 0.72 } else { 0.75 }) * (0.84 + 0.16 * size_scale), 0.50, 0.81);
                target_rx = lerp(base_size, slit_rx, slit_t.powf(0.82));
                target_ry = lerp(base_size, slit_ry, slit_t.powf(0.74));
            }
            PupilShapeId::Expressive => {
                // Gentler vertical ovoid tightening only during intense rage/hunt
                let drive = sstep(0.68, 0.18, profile.pupil_aspect);
                slit_t = drive * 0.42;
                target_rx = lerp(base_size, clamp(base_size * 0.52, 0.085, 0.32), drive);
                target_ry = lerp(base_size, clamp(base_size * 1.38 + 0.08, 0.36, 0.72), drive);
            }
            PupilShapeId::Ovoid => {
                slit_t = 0.28;
                target_rx = clamp(base_size * 0.78, 0.065, 0.62);
                target_ry = clamp(base_size * 1.18, 0.12, 0.78);
            }
            PupilShapeId::Slit => {
                // Always-on feline slit (still breathes/dilates smoothly with emotion & light!)
                slit_t = 1.0;
                let size_scale = clamp(base_size / 0.36, 0.55, 1.85);
                target_rx = clamp(0.092 * size_scale, 0.052, 0.19);
                target_ry = clamp(0.74 * (0.84 + 0.16 * size_scale), 0.50, 0.82);
            }
            PupilShapeId::Diamond | PupilShapeId::WBar => unreachable!(),
        }

        // Smooth generalized vesica-piscis / lenticular equation:
        // F(u, v) = (|u| / rx)^exp_u + (|v| / ry)^2.0
        // At slit_t=0 -> exact circle; at slit_t=1 -> smooth parabolic cat-eye lens with crisp needle tips.
        let rx = target_rx.max(0.032);
        let ry = target_ry.max(0.045);
        let exp_u = lerp(2.0, 1.06, slit_t);
        let au = un.abs() / rx;
        let av = vn.abs() / ry;

        if slit_t < 0.002 {
            let f = au * au + av * av;
            let pf = f.sqrt();
            let gx = un / (rx * rx);
            let gy = vn / (ry * ry);
            let gl = h2(gx, gy).max(1e-5);
            let sd = (pf - 1.0) * rx;
            return PupilSample { pf, sd, nx: gx / gl, ny: gy / gl, slit_t: 0.0 };
        }

        // Slight inward pinch polish near the very tip for ultra-refined anime-feline silhouette
        let pow_u = if au > 1e-6 { au.powf(exp_u) } else { 0.0 };
        let f = pow_u + av * av;
        let pf = f.sqrt();

        // Analytical gradient of F for uniform Euclidean signed distance & exact contour normal.
        // Guard near u=0 with a small smooth floor so the distance right on the vertical axis
        // doesn't collapse artificially when au -> 0.
        let au_g = au.max(0.04);
        let su = if un >= 0.0 { 1.0 } else { -1.0 };
        let sv = if vn >= 0.0 { 1.0 } else { -1.0 };
        let df_du = (exp_u * au_g.powf(exp_u - 1.0) / rx) * su;
        let df_dv = (2.0 * av / ry) * sv;
        let grad_len = h2(df_du, df_dv).max(1e-4);
        let sd = (f - 1.0) / grad_len;

        return PupilSample {
            pf,
            sd,
            nx: df_du / grad_len,
            ny: df_dv / grad_len,
            slit_t,
        };
    }

    // General morphing pupil field (Entity, or human explicitly using Diamond / W-bar)
    let mut aspect = profile.pupil_aspect;
    let mut wave = profile.pupil_wave;
    let mut pinch = profile.pupil_pinch;
    let mut lobes = profile.pupil_lobes;
    let mut lobe_amp = profile.pupil_lobe_amp;
    let mut skew = profile.pupil_skew;
    let mut ruff_jitter = profile.pupil_ruff_jitter;

    match shape_override {
        PupilShapeId::Round => {
            aspect = 1.0;
            wave = 0.0;
            pinch = 0.0;
            lobes = 0.0;
            lobe_amp = 0.0;
            skew = 0.0;
            ruff_jitter = ruff_jitter.min(0.16);
        }
        PupilShapeId::Ovoid => {
            aspect = lerp(0.76, aspect, 0.35);
            wave = 0.0;
            pinch = 0.14;
            lobe_amp = 0.0;
            skew = 0.0;
        }
        PupilShapeId::Expressive => {
            aspect = if aspect < 0.45 { lerp(0.86, 0.24, (0.45 - aspect) / 0.3) } else { aspect.min(1.0) };
            wave = 0.0;
            pinch = lerp(0.08, 0.86, sstep(0.7, 0.2, aspect));
            lobe_amp = 0.0;
            skew = 0.0;
        }
        PupilShapeId::Slit => {
            aspect = 0.19;
            wave = 0.0;
            pinch = 0.94;
            lobes = 0.0;
            lobe_amp = 0.0;
            skew = 0.0;
        }
        PupilShapeId::Diamond => {
            aspect = 0.88;
            wave = 0.0;
            pinch = 0.82;
            lobes = if is_human { 0.0 } else { 4.0 };
            lobe_amp = if is_human { 0.0 } else { 0.05 };
            skew = 0.0;
            if is_human {
                ruff_jitter = 0.02;
            }
        }
        PupilShapeId::WBar => {
            aspect = 2.25;
            wave = 0.92;
            pinch = 0.22;
            lobes = 0.0;
            lobe_amp = 0.0;
            skew = 0.0;
            if is_human {
                ruff_jitter = 0.04;
            }
        }
        PupilShapeId::Auto => {}
    }

    let (u, v, cs, sn) = if skew.abs() > 0.002 {
        let cs = skew.cos();
        let sn = skew.sin();
        (un * cs + vn * sn, -un * sn + vn * cs, cs, sn)
    } else {
        (un, vn, 1.0, 0.0)
    };

    let k = clamp(aspect, 0.12, 2.8);
    let mut rx = clamp(base_size * k.powf(0.68), 0.04, 0.80);
    let mut ry = clamp(base_size / k.powf(0.56), 0.055, 0.82);

    let slit_t = if k < 0.45 && pinch > 0.35 {
        clamp(((0.45 - k) / 0.28) * pinch, 0.0, 1.0)
    } else {
        0.0
    };

    if k < 0.35 && pinch > 0.4 {
        let slit_boost = (0.35 - k) / 0.23;
        ry = clamp(ry + slit_boost * 0.22, 0.22, 0.86);
        rx = clamp(rx * (1.0 - slit_boost * 0.24), 0.036, 0.52);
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
    let rxs = rx.max(0.025);
    let rys = ry_local.max(0.025);
    let au = u.abs() / rxs;
    let av = vw.abs() / rys;
    let mut d = if (exp - 2.0).abs() < 1e-4 {
        (au * au + av * av).sqrt()
    } else {
        (au.powf(exp) + av.powf(exp)).powf(1.0 / exp)
    };

    let mut scale_mod = 1.0_f32;
    if lobe_amp > 0.002 && lobes > 0.0 {
        let mod_v = (theta * lobes + (time * 0.7).sin() * 0.22).cos();
        scale_mod *= 1.0 + lobe_amp * mod_v;
    }
    if ruff_jitter > 0.01 {
        let ruff = ((theta * 19.0 + time * 0.8).sin() * 0.55 + (theta * 37.0 - time * 3.1).sin() * 0.45)
            * 0.025
            * ruff_jitter;
        scale_mod *= 1.0 + ruff;
    }
    d /= scale_mod.max(0.2);

    // Approximate outward normal & signed distance
    let gu = if au > 1e-5 { au.powf(exp - 1.0) * u.signum() / rxs } else { 0.0 };
    let gv = if av > 1e-5 { av.powf(exp - 1.0) * vw.signum() / rys } else { 0.0 };
    let gl = h2(gu, gv).max(1e-5);
    let lnx = gu / gl;
    let lny = gv / gl;
    let nx = lnx * cs - lny * sn;
    let ny = lnx * sn + lny * cs;
    let eff_r = (rxs * rys) / h2(rys * lnx, rxs * lny).max(1e-4);
    let sd = (d - 1.0) * eff_r * scale_mod;

    PupilSample { pf: d, sd, nx, ny, slit_t }
}

// ---------------------------------------------------------------------------
// Pre-baked deterministic static anatomical tables & 128x128 iris LUT
// ---------------------------------------------------------------------------

pub const IRIS_LUT_SIZE: usize = 128;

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

#[derive(Clone, Copy, Debug)]
pub struct LashSeed {
    pub t: f32,
    pub upper: bool,
    pub len: f32,
    pub angle: f32,
    pub curl: f32,
    pub thick: f32,
    pub cluster: f32,
}

pub struct StaticTables {
    pub nu: f32,
    pub nl: f32,
    pub nc: f32,
    pub iris_crypt_lut: Vec<f32>,
    pub iris_fleck_lut: Vec<f32>,
    pub veins: Vec<VeinBranch>,
    pub cilia: Vec<CiliumSeed>,
    pub filaments: Vec<FilamentSeed>,
    pub papillae: Vec<PapillaSeed>,
    pub spores: Vec<SporeSeed>,
    pub lashes_masc: Vec<LashSeed>,
    pub lashes_fem: Vec<LashSeed>,
}

static TABLES: OnceLock<StaticTables> = OnceLock::new();

pub fn static_tables() -> &'static StaticTables {
    TABLES.get_or_init(build_static_tables)
}

#[inline(always)]
pub fn sample_iris_lut(tables: &StaticTables, tx: f32, ty: f32) -> (f32, f32) {
    let fx = ((tx + 1.1) / 2.2) * (IRIS_LUT_SIZE - 1) as f32;
    let fy = ((ty + 1.1) / 2.2) * (IRIS_LUT_SIZE - 1) as f32;
    let ix = fx.round() as i32;
    let iy = fy.round() as i32;
    if ix < 0 || iy < 0 || ix >= IRIS_LUT_SIZE as i32 || iy >= IRIS_LUT_SIZE as i32 {
        return (0.0, 0.0);
    }
    let idx = iy as usize * IRIS_LUT_SIZE + ix as usize;
    (tables.iris_crypt_lut[idx], tables.iris_fleck_lut[idx])
}

fn grow_vein(vr: &mut Rng, veins: &mut Vec<VeinBranch>, mut x: f32, mut y: f32, mut a: f32, w: f32, depth: u32) {
    let mut pts = vec![[x, y]];
    let steps = (7.0 + vr.next_f32() * 11.0).round() as usize;
    for _ in 0..steps {
        a += (vr.next_f32() - 0.5) * 0.78;
        x += a.cos() * 0.044;
        y += a.sin() * 0.044;
        let dist = h2(x, y);
        if !(0.60..=1.18).contains(&dist) {
            break;
        }
        pts.push([x, y]);
        if depth < 3 && vr.next_f32() < 0.26 {
            let sign = if vr.next_f32() < 0.5 { -1.0 } else { 1.0 };
            let branch_a = a + sign * (0.42 + vr.next_f32() * 0.72);
            grow_vein(vr, veins, x, y, branch_a, w * 0.64, depth + 1);
        }
    }
    if pts.len() > 2 {
        veins.push(VeinBranch { pts, w });
    }
}

fn build_static_tables() -> StaticTables {
    let mut rnd = Rng::new(1977);
    let mut crypts = Vec::with_capacity(46);
    for _ in 0..46 {
        let a = rnd.next_f32() * TAU;
        let rad = 0.28 + 0.66 * rnd.next_f32().powf(0.78);
        let r = 0.036 + rnd.next_f32() * 0.088;
        let s = 0.4 + rnd.next_f32() * 0.55;
        crypts.push((a.cos() * rad, a.sin() * rad, r, s, a.cos(), a.sin()));
    }
    let mut flecks = Vec::with_capacity(84);
    for _ in 0..84 {
        let a = rnd.next_f32() * TAU;
        let rad = 0.18 + 0.78 * rnd.next_f32();
        let r = 0.018 + rnd.next_f32() * 0.044;
        let s = 0.35 + rnd.next_f32() * 0.65;
        let bright = rnd.next_f32() > 0.22;
        flecks.push((a.cos() * rad, a.sin() * rad, r, s, bright));
    }

    let mut iris_crypt_lut = vec![0.0_f32; IRIS_LUT_SIZE * IRIS_LUT_SIZE];
    let mut iris_fleck_lut = vec![0.0_f32; IRIS_LUT_SIZE * IRIS_LUT_SIZE];
    for py in 0..IRIS_LUT_SIZE {
        let ty = (py as f32 / (IRIS_LUT_SIZE - 1) as f32) * 2.2 - 1.1;
        for px in 0..IRIS_LUT_SIZE {
            let tx = (px as f32 / (IRIS_LUT_SIZE - 1) as f32) * 2.2 - 1.1;
            if tx * tx + ty * ty > 1.25 {
                continue;
            }
            let mut c_a = 0.0_f32;
            let mut f_a = 0.0_f32;
            for &(fx, fy, fr, fs, ca, sa) in &crypts {
                let dx = tx - fx;
                let dy = ty - fy;
                if dx.abs() > 0.24 || dy.abs() > 0.24 {
                    continue;
                }
                let dist = h2((dx * ca + dy * sa) / (fr * 1.9), (-dx * sa + dy * ca) / fr);
                if dist < 1.0 {
                    c_a = c_a.max((1.0 - dist) * fs);
                }
            }
            for &(fx, fy, fr, fs, bright) in &flecks {
                let dx = tx - fx;
                let dy = ty - fy;
                if dx.abs() > 0.11 || dy.abs() > 0.11 {
                    continue;
                }
                let dist = h2(dx, dy) / fr;
                if dist < 1.0 {
                    if bright {
                        f_a = f_a.max((1.0 - dist) * fs);
                    } else {
                        c_a = c_a.max((1.0 - dist) * fs * 0.8);
                    }
                }
            }
            let idx = py * IRIS_LUT_SIZE + px;
            iris_crypt_lut[idx] = c_a;
            iris_fleck_lut[idx] = f_a;
        }
    }

    let mut vr = Rng::new(4411);
    let mut veins = Vec::new();
    let roots = [
        (-1.12, 0.06, 0.06, 0.75),
        (-1.06, -0.26, -0.24, 0.52),
        (-1.04, 0.34, 0.42, 0.48),
        (1.14, -0.04, PI - 0.08, 0.78),
        (1.08, 0.3, PI + 0.36, 0.54),
        (1.08, -0.3, PI - 0.4, 0.48),
    ];
    for (rx, ry, ra, rw) in roots {
        grow_vein(&mut vr, &mut veins, rx, ry, ra, rw, 0);
    }

    let mut cr = Rng::new(3109);
    let mut cilia = Vec::with_capacity(116);
    for i in 0..116 {
        let theta = (i as f32 / 116.0) * TAU + (cr.next_f32() - 0.5) * 0.04;
        let is_outer = i % 2 == 0;
        let s = (theta * 6.0 + 0.8).sin();
        let cluster = 0.55 + 0.45 * s * s;
        let len = (if is_outer { 0.065 + cr.next_f32() * 0.14 } else { 0.035 + cr.next_f32() * 0.065 }) * cluster;
        let bend = (cr.next_f32() - 0.5) * 0.65;
        let weight = if is_outer { 0.52 } else { 0.36 } + cr.next_f32() * 0.34;
        cilia.push(CiliumSeed { theta, len, bend, weight });
    }

    let mut fr = Rng::new(7717);
    let anchor_angles: [f32; 16] = [
        -2.98, -2.72, -2.35, -1.88, -1.25, -0.78, -0.34, -0.08,
        0.16, 0.44, 0.86, 1.38, 1.82, 2.28, 2.68, 2.94,
    ];
    let mut filaments = Vec::with_capacity(anchor_angles.len());
    for a in anchor_angles {
        let lateral_bias = 0.72 + 0.65 * a.cos().abs();
        filaments.push(FilamentSeed {
            theta: a + (fr.next_f32() - 0.5) * 0.08,
            len: (0.22 + fr.next_f32() * 0.36) * lateral_bias,
            phase: fr.next_f32() * TAU,
            freq: 0.48 + fr.next_f32() * 0.72,
            curve: (fr.next_f32() - 0.5) * 1.15,
            weight: 0.42 + fr.next_f32() * 0.38,
        });
    }

    let mut pr = Rng::new(5521);
    let mut papillae = Vec::with_capacity(34);
    for _ in 0..34 {
        papillae.push(PapillaSeed {
            theta: pr.next_f32() * TAU,
            u: 0.68 + pr.next_f32() * 0.24,
            r: 0.022 + pr.next_f32() * 0.038,
            bright: 0.45 + pr.next_f32() * 0.55,
        });
    }

    let mut sr = Rng::new(9001);
    let mut spores = Vec::with_capacity(58);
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

    let mut mr = Rng::new(6113);
    let mut lashes_masc = Vec::new();
    for ct in [0.22_f32, 0.32, 0.42, 0.52, 0.60, 0.68, 0.75, 0.81, 0.87, 0.92, 0.96, 0.99] {
        let outer = 0.68 + 0.92 * sstep(0.50, 0.96, ct);
        lashes_masc.push(LashSeed {
            t: ct,
            upper: true,
            len: (0.065 + 0.065 * outer) * (0.9 + mr.next_f32() * 0.2),
            angle: lerp(-0.35, 1.24, ct.powf(1.15)),
            curl: 0.18,
            thick: 0.85 + 0.25 * sstep(0.55, 0.95, ct),
            cluster: 0.92,
        });
    }
    for ct in [0.46_f32, 0.58, 0.70, 0.80, 0.88] {
        lashes_masc.push(LashSeed {
            t: ct,
            upper: false,
            len: 0.036 + mr.next_f32() * 0.024,
            angle: lerp(0.0, 0.72, ct),
            curl: 0.1,
            thick: 0.48,
            cluster: 0.52,
        });
    }

    let mut fmr = Rng::new(8209);
    let mut lashes_fem = Vec::new();
    let fem_upper = [
        (0.24_f32, 0.11_f32, 0.72_f32),
        (0.34, 0.15, 0.86),
        (0.44, 0.18, 0.96),
        (0.54, 0.21, 1.05),
        (0.63, 0.25, 1.16),
        (0.72, 0.29, 1.26),
        (0.80, 0.33, 1.32),
        (0.87, 0.35, 1.28),
        (0.93, 0.34, 1.18),
        (0.98, 0.28, 1.02),
    ];
    for (ct, len, thick) in fem_upper {
        let base_angle = lerp(-0.56, 1.22, ((ct - 0.18) / 0.82).powf(0.92));
        lashes_fem.push(LashSeed {
            t: ct,
            upper: true,
            len,
            angle: base_angle,
            curl: lerp(0.18, 0.52, ct),
            thick,
            cluster: 1.0,
        });
        if ct >= 0.48 {
            lashes_fem.push(LashSeed {
                t: clamp(ct - 0.04, 0.2, 0.98),
                upper: true,
                len: len * (0.58 + fmr.next_f32() * 0.14),
                angle: base_angle - 0.14,
                curl: 0.28,
                thick: thick * 0.58,
                cluster: 0.78,
            });
        }
    }
    let fem_lower = [
        (0.36_f32, 0.065_f32, 0.56_f32),
        (0.48, 0.080, 0.64),
        (0.59, 0.095, 0.72),
        (0.70, 0.105, 0.76),
        (0.79, 0.105, 0.74),
        (0.87, 0.095, 0.68),
        (0.93, 0.075, 0.58),
    ];
    for (ct, len, thick) in fem_lower {
        lashes_fem.push(LashSeed {
            t: ct,
            upper: false,
            len,
            angle: lerp(-0.18, 0.96, (ct - 0.30) / 0.66),
            curl: 0.24,
            thick,
            cluster: 0.76,
        });
    }

    StaticTables {
        nu: beta_norm(0.96, 1.14),
        nl: beta_norm(1.08, 0.98),
        nc: beta_norm(0.94, 1.0),
        iris_crypt_lut,
        iris_fleck_lut,
        veins,
        cilia,
        filaments,
        papillae,
        spores,
        lashes_masc,
        lashes_fem,
    }
}
