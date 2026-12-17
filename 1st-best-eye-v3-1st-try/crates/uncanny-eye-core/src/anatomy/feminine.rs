//! Feminine — Idealized Anime-Inspired Eye anchored directly to `second-best-eye/`
//! (cubic Bézier eyelid rig, lush rounded-almond crown, velvety tapered lash wedges,
//! sleek outer eyeliner wing, and optional slender arched brow).

use crate::anatomy::{ApertureSlice, FemLashSeed};
use crate::math::{clamp, h2, lerp, sstep, Mulberry32, PI};
use crate::types::{AnatomyParams, EyePose};

#[derive(Clone, Copy, Debug)]
pub struct Pt {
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
}

#[derive(Clone, Copy, Debug)]
pub struct FeminineRig {
    pub left_x: f32,
    pub right_x: f32,
    pub inner_y: f32,
    pub outer_y: f32,
    pub u0: Pt,
    pub u1: Pt,
    pub u2: Pt,
    pub u3: Pt,
    pub l0: Pt,
    pub l1: Pt,
    pub l2: Pt,
    pub l3: Pt,
    pub crease_offset: f32,
    pub hood_depth: f32,
    pub aegyo_offset: f32,
    pub brow: BrowCurve,
}

impl FeminineRig {
    pub fn build(params: &AnatomyParams, pose: &EyePose) -> Self {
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
        // Combine aperture_skew and brow_slant so sadness lifts inner/drops outer, rage slants fierce!
        let skew = p.aperture_skew - p.brow_slant * 0.28;
        let lower_lift = p.lower_lift * 0.26;

        let left_x = -1.13 * w;
        let right_x = 1.18 * w;

        let inner_y = 0.095 + tilt * 0.12 - skew * 0.03;
        let outer_y = -0.025 - tilt * 0.22 + skew * 0.04;

        let up_open_scale = h * lerp(0.42, 1.0, clamp(open, 0.0, 1.0))
            + (open - 1.0).max(0.0) * h * 0.58
            + pose.flinch * 0.05;
        let low_open_scale = h * (0.82 + 0.18 * clamp(open, 0.2, 1.3));
        let arch_mul = 0.82 + 0.18 * params.upper_arch;
        let low_mul = 0.80 + 0.20 * params.lower_curve;

        // Lush, tall, graceful rounded-almond crown (`second-best-eye/` signature silhouette)
        let u_peak_l = -0.82 * up_open_scale * arch_mul + lid_follow_up * 0.92 + skew * 0.22;
        let u_peak_r = -0.78 * up_open_scale * arch_mul + lid_follow_up * 0.95 - skew * 0.14;
        let u1 = Pt {
            x: lerp(left_x, right_x, 0.20),
            y: (inner_y - 0.08).min(u_peak_l),
        };
        let u2 = Pt {
            x: lerp(left_x, right_x, 0.72),
            y: (outer_y - 0.08).min(u_peak_r),
        };

        // Soft, expressive gently flattened-bottom lower bowl rising gracefully at outer corner
        let l_peak_l = (inner_y + 0.06)
            .max(0.50 * low_open_scale * low_mul - lower_lift * 0.88 + lid_follow_low);
        let l_peak_r = (outer_y + 0.08)
            .max(0.52 * low_open_scale * low_mul - lower_lift * 1.12 + lid_follow_low);
        let l1 = Pt {
            x: lerp(left_x, right_x, 0.26),
            y: l_peak_l,
        };
        let l2 = Pt {
            x: lerp(left_x, right_x, 0.74),
            y: l_peak_r,
        };

        // Serene closed-lid seam near the lower third
        let seam_y1 = lerp(inner_y, l1.y, 0.46) + 0.04;
        let seam_y2 = lerp(outer_y, l2.y, 0.48) + 0.03;
        let c0 = Pt {
            x: left_x,
            y: inner_y + 0.01,
        };
        let c1 = Pt {
            x: lerp(left_x, right_x, 0.28),
            y: seam_y1,
        };
        let c2 = Pt {
            x: lerp(left_x, right_x, 0.72),
            y: seam_y2,
        };
        let c3 = Pt {
            x: right_x,
            y: outer_y + 0.01,
        };

        let lid_u = clamp(pose.lid * 1.02, 0.0, 1.0).powf(0.92);
        let lid_l = clamp(pose.lid, 0.0, 1.0).powf(0.68);

        let cu0 = Pt {
            x: left_x,
            y: lerp(c0.y, inner_y, lid_u),
        };
        let cu1 = Pt {
            x: lerp(c1.x, u1.x, lid_u),
            y: lerp(c1.y, u1.y, lid_u),
        };
        let cu2 = Pt {
            x: lerp(c2.x, u2.x, lid_u),
            y: lerp(c2.y, u2.y, lid_u),
        };
        let cu3 = Pt {
            x: right_x,
            y: lerp(c3.y, outer_y, lid_u),
        };

        let cl0 = Pt {
            x: left_x,
            y: lerp(c0.y + 0.004, inner_y, lid_l),
        };
        let cl1 = Pt {
            x: lerp(c1.x, l1.x, lid_l),
            y: lerp(c1.y + 0.004, l1.y, lid_l),
        };
        let cl2 = Pt {
            x: lerp(c2.x, l2.x, lid_l),
            y: lerp(c2.y + 0.004, l2.y, lid_l),
        };
        let cl3 = Pt {
            x: right_x,
            y: lerp(c3.y + 0.004, outer_y, lid_l),
        };

        let crease_offset = 0.195 * params.crease_height * (0.48 + 0.52 * lid_u);
        let b_lift = clamp((p.aperture_open - 1.0) * 1.4, -0.6, 1.0) * 0.16
            + if pose.pitch < 0.0 {
                pose.pitch * 0.08
            } else {
                0.0
            };
        let b_inner = p.brow_slant * 0.22;
        let arch = params.brow_arch;

        let brow = BrowCurve {
            x0: left_x * 1.06,
            y0: -0.79 - b_lift - b_inner + arch * 0.04,
            x1: lerp(left_x, right_x, 0.26),
            y1: -0.98 - b_lift - b_inner * 0.38 - arch * 0.24,
            x2: lerp(left_x, right_x, 0.70),
            y2: -1.04 - b_lift + b_inner * 0.18 - arch * 0.30,
            x3: right_x * 1.20,
            y3: -0.78 - b_lift + b_inner * 0.22 + arch * 0.08,
            base_thick: 0.056 * params.brow_thickness,
        };

        Self {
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
            aegyo_offset: 0.155,
            brow,
        }
    }

    /// Evaluates the slender arched optional feminine brow spline coverage at `(x, y)`.
    #[inline]
    pub fn brow_coverage(&self, x: f32, y: f32) -> (f32, f32, f32, f32) {
        let b = &self.brow;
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
        let len = h2(dx, dy).max(1e-4);
        let tx = dx / len;
        let ty = dy / len;

        let rx = x - bx;
        let ry = y - by;
        let perp = (-ry * tx + rx * ty).abs();
        let along = rx * tx + ry * ty;

        let head = sstep(0.0, 0.14, s);
        let tail = 1.0 - sstep(0.50, 1.0, s);
        let half_thick = b.base_thick * (0.28 + 0.72 * head) * (0.12 + 0.88 * tail.powf(0.95));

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
}

#[inline]
pub fn aperture_at(x: f32, rig: &FeminineRig, pose: &EyePose) -> ApertureSlice {
    let left_x = rig.left_x;
    let right_x = rig.right_x;
    let span = (right_x - left_x).max(0.2);
    let t = (x - left_x) / span;
    let tc = clamp(t, 0.0, 1.0);
    let in_range = t > 0.0 && t < 1.0;

    let su = solve_cubic_s_for_x(
        clamp(x, left_x, right_x),
        rig.u0.x,
        rig.u1.x,
        rig.u2.x,
        rig.u3.x,
    );
    let sl = solve_cubic_s_for_x(
        clamp(x, left_x, right_x),
        rig.l0.x,
        rig.l1.x,
        rig.l2.x,
        rig.l3.x,
    );

    let upper = eval_cubic(rig.u0.y, rig.u1.y, rig.u2.y, rig.u3.y, su);
    let lower = eval_cubic(rig.l0.y, rig.l1.y, rig.l2.y, rig.l3.y, sl);

    let dux = eval_cubic_deriv(rig.u0.x, rig.u1.x, rig.u2.x, rig.u3.x, su);
    let duy = eval_cubic_deriv(rig.u0.y, rig.u1.y, rig.u2.y, rig.u3.y, su);
    let dlx = eval_cubic_deriv(rig.l0.x, rig.l1.x, rig.l2.x, rig.l3.x, sl);
    let dly = eval_cubic_deriv(rig.l0.y, rig.l1.y, rig.l2.y, rig.l3.y, sl);

    let upper_slope = clamp(duy / dux.max(0.05), -4.5, 4.5);
    let lower_slope = clamp(dly / dlx.max(0.05), -4.5, 4.5);

    let crease_taper = (PI * clamp(tc * 0.94 + 0.03, 0.0, 1.0))
        .sin()
        .max(0.0)
        .powf(0.52);
    let crease_flat = (1.0 - pose.lid) * 0.04 * crease_taper;
    let upper_crease = upper - rig.crease_offset * crease_taper + crease_flat;

    let lower_taper = (PI * tc).sin().max(0.0);
    let lower_crease = lower + rig.aegyo_offset * lower_taper.powf(0.72);
    let midline = lerp(rig.inner_y, rig.outer_y, tc);
    let shape = if in_range { lower_taper } else { 0.0 };

    ApertureSlice {
        t,
        in_range,
        upper,
        lower,
        upper_crease,
        lower_crease,
        brow_fold: upper_crease - 0.24,
        crease_mask: if in_range {
            shape.powf(0.68) * (0.28 + 0.72 * pose.lid)
        } else {
            0.0
        },
        su: shape,
        sl: shape,
        midline,
        left_x,
        right_x,
        inner_y: rig.inner_y,
        outer_y: rig.outer_y,
        upper_slope,
        lower_slope,
        lash_line_w: 0.0,
    }
}

/// Velvety tapered anime-realistic sweeping wedges from `second-best-eye/`.
pub fn build_lashes() -> Vec<FemLashSeed> {
    let mut fmr = Mulberry32::new(8209);
    let mut out = Vec::with_capacity(28);

    let upper_specs: [(f32, f32, f32); 10] = [
        (0.24, 0.11, 0.72),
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

    for (ct, len, thick) in upper_specs {
        let base_angle = lerp(-0.56, 1.22, ((ct - 0.18) / 0.82).powf(0.92));
        out.push(FemLashSeed {
            t: ct,
            upper: true,
            len,
            angle: base_angle,
            curl: lerp(0.18, 0.52, ct),
            thick,
            cluster: 1.0,
        });
        if ct >= 0.48 {
            out.push(FemLashSeed {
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

    let lower_specs: [(f32, f32, f32); 7] = [
        (0.36, 0.065, 0.56),
        (0.48, 0.080, 0.64),
        (0.59, 0.095, 0.72),
        (0.70, 0.105, 0.76),
        (0.79, 0.105, 0.74),
        (0.87, 0.095, 0.68),
        (0.93, 0.075, 0.58),
    ];
    for (ct, len, thick) in lower_specs {
        out.push(FemLashSeed {
            t: ct,
            upper: false,
            len,
            angle: lerp(-0.18, 0.96, (ct - 0.30) / 0.66),
            curl: 0.24,
            thick,
            cluster: 0.76,
        });
    }

    out
}
