//! Pixel/cell surface shaders preserving exact visual identity of each source project:
//! - `shade_masculine`: second-best-eye (v2) Hunter Eye shader
//! - `shade_feminine`: 3d-best-eye (v3) Anime-Inspired Realism shader
//! - `shade_entity`: Gemini Carbon organic mantle & iris shader
//!
//! Shared: smooth Heart pupil SDF glow shader & translucent teardrop shader.

use crate::anatomy::{
    masc_brow_coverage_at, pupil_field, AnatomyAssets, ApertureSlice, MasculineRig, PupilSample,
    IRIS_D_ENTITY,
};
use crate::math::{clamp, fbm2, gauss, h2, lerp, mix_rgb, sstep, vnoise, PI_F};
use crate::palettes::{IrisPalette, OrganismPalette};
use crate::skins::SkinPalette;
use crate::types::{
    AnatomyId, AnatomyParams, CellRegion, EyeConfig, EyePose, PupilReactionConfig, Rgb,
};

// Normalized key, half, and rim light vectors matching v2 & v3.
const LIGHT: Rgb = [-0.456_726, -0.529_802, 0.712_492];
const HALF: Rgb = [-0.244_888, -0.284_070, 0.927_076];
const RIM: Rgb = [0.724_186, 0.633_663, 0.271_570];

const C_WHITE: Rgb = [255.0, 253.0, 249.0];
const C_COOL_WHITE: Rgb = [232.0, 246.0, 255.0];
const C_WARM_WHITE: Rgb = [255.0, 246.0, 232.0];
const C_FILL: Rgb = [178.0, 212.0, 238.0];
const C_PUPIL: Rgb = [6.0, 6.0, 9.0];
const C_RUFF: Rgb = [34.0, 26.0, 28.0];
const C_TEAR_SHADOW: Rgb = [24.0, 26.0, 36.0];

#[derive(Clone, Copy, Debug)]
pub struct TearAnchor {
    pub ax: f32,
    pub ay: f32,
    pub cx: f32,
    pub cy: f32,
    pub rx: f32,
    pub ry: f32,
    pub alpha: f32,
    pub swell: f32,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct SampleOut {
    pub rgb: Rgb,
    pub region: u8,
    pub lum: f32,
    pub edge_mag: f32,
    pub dir_x: f32,
    pub dir_y: f32,
    pub norm_x: f32,
    pub norm_y: f32,
    pub contrast: f32,
    pub bg_factor: f32,
    pub fg_boost: f32,
    pub is_body: bool,
    pub alpha: f32,
    /// When true, `rgb` is already composited over `void_bg` (used by Feminine v3 skin vignette).
    pub premixed_void: bool,
}

impl SampleOut {
    #[inline(always)]
    pub fn reset(&mut self, void_bg: Rgb) {
        self.rgb = void_bg;
        self.region = CellRegion::Void as u8;
        self.lum = 0.0;
        self.edge_mag = 0.0;
        self.dir_x = 1.0;
        self.dir_y = 0.0;
        self.norm_x = 0.0;
        self.norm_y = 0.0;
        self.contrast = 0.0;
        self.bg_factor = 0.0;
        self.fg_boost = 1.0;
        self.is_body = false;
        self.alpha = 0.0;
        self.premixed_void = false;
    }

    #[inline(always)]
    pub fn set_region(&mut self, r: CellRegion) {
        self.region = r as u8;
    }

    #[inline(always)]
    pub fn region(&self) -> CellRegion {
        CellRegion::from_u8(self.region)
    }
}

pub struct FrameCtx<'a> {
    pub assets: &'a AnatomyAssets,
    pub config: &'a EyeConfig,
    pub pose: &'a EyePose,
    pub params: &'a AnatomyParams,
    pub iris: &'a IrisPalette,
    pub org: &'a OrganismPalette,
    pub skin: SkinPalette,
    pub void_bg: Rgb,
    pub f: Rgb,
    pub r_ax: Rgb,
    pub d_ax: Rgb,
    pub is_pixel: bool,
    pub aa: f32,
    pub edge_band: f32,
    pub cell_world_y: f32,
    pub refl: f32,
    pub detail: f32,
    pub masc_rig: Option<MasculineRig>,
    pub mantle_lut: &'a [f32],
    pub papilla_x: &'a [f32],
    pub papilla_y: &'a [f32],
    pub strand_cov: &'a [f32],
    pub strand_dx: &'a [f32],
    pub strand_dy: &'a [f32],
    pub strand_kind: &'a [u8],
    pub vein_cov: &'a [f32],
    pub vein_dx: &'a [f32],
    pub vein_dy: &'a [f32],
    pub spore_cov: &'a [f32],
    pub tears: &'a [TearAnchor],
}

#[inline(always)]
fn sample_mantle_r(lut: &[f32], theta: f32) -> f32 {
    let n = lut.len();
    let mut t = theta * (1.0 / crate::math::TAU_F);
    t -= t.floor();
    let f = t * n as f32;
    let i0 = (f as usize) & (n - 1);
    let i1 = (i0 + 1) & (n - 1);
    lerp(lut[i0], lut[i1], f - f.floor())
}

#[inline(always)]
fn luma(rgb: Rgb) -> f32 {
    clamp(
        (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) * (1.0 / 255.0),
        0.0,
        1.0,
    )
}

/// Blends the luminous anime-style heart pupil color inside `pf < 1.0`.
#[inline]
fn shade_heart_pupil_fill(
    base_pupil: Rgb,
    un: f32,
    vn: f32,
    ps: &PupilSample,
    reactions: &PupilReactionConfig,
    lid_sh: f32,
) -> Rgb {
    let hc = reactions.heart_color;
    let inten = clamp(reactions.heart_intensity, 0.1, 1.5);
    let glow = clamp(reactions.heart_glow, 0.0, 1.8);
    let pulse = ps.heart_pulse;

    // Deep velvet rose-black outline rim along the heart contour so it reads crisply on any iris
    let rim_dark = sstep(0.74, 0.99, ps.pf);
    // Soft glowing bright interior peaking gently in the center & upper lobes
    let core = (1.0 - sstep(0.05, 0.90, ps.pf)) * 0.55 + 0.45;
    let lobe_hi = (gauss(vn + 0.14 * reactions.heart_size * 2.0, 0.22)
        * (gauss(un.abs() - 0.16 * reactions.heart_size * 2.0, 0.16)))
        * 0.42;
    let lower_bloom = sstep(-0.1, 0.6, vn) * (1.0 - sstep(0.55, 0.98, ps.pf)) * 0.28 * glow;

    let mut hr = [
        hc[0] * core * inten * pulse + 38.0 * lobe_hi * glow + hc[0] * lower_bloom * 0.35,
        hc[1] * core * inten * pulse + 34.0 * lobe_hi * glow + hc[1] * lower_bloom * 0.35,
        hc[2] * core * inten * pulse + 42.0 * lobe_hi * glow + hc[2] * lower_bloom * 0.35,
    ];
    // Rich dark-velvet border hugging the exact heart edge
    let edge_col = [hc[0] * 0.16 + 10.0, hc[1] * 0.08 + 6.0, hc[2] * 0.14 + 12.0];
    mix_rgb(&mut hr, edge_col, rim_dark * 0.72);
    // Pastel core sheen
    let center_spark = (1.0 - sstep(0.0, 0.48, ps.pf)) * 0.26 * inten * (0.6 + 0.4 * glow);
    mix_rgb(
        &mut hr,
        [255.0, 232.0, 244.0],
        clamp(center_spark, 0.0, 0.48),
    );
    // Gentle upper-lid shade while preserving radiant self-luminous glow
    let eff_sh = lerp(lid_sh, 1.0, clamp(0.38 + glow * 0.28, 0.0, 0.85));
    hr[0] = clamp(hr[0] * eff_sh, 0.0, 255.0);
    hr[1] = clamp(hr[1] * eff_sh, 0.0, 255.0);
    hr[2] = clamp(hr[2] * eff_sh, 0.0, 255.0);

    [
        lerp(base_pupil[0], hr[0], ps.heart_w),
        lerp(base_pupil[1], hr[1], ps.heart_w),
        lerp(base_pupil[2], hr[2], ps.heart_w),
    ]
}

/// Applies radiant heart aura halo onto iris stroma just outside the heart boundary.
#[inline]
fn apply_heart_iris_halo(rgb: &mut Rgb, ps: &PupilSample, reactions: &PupilReactionConfig) {
    if ps.heart_w <= 0.005 || ps.heart_sd <= 0.0 || reactions.heart_glow <= 0.01 {
        return;
    }
    let glow = clamp(reactions.heart_glow, 0.0, 1.8);
    let halo =
        (-ps.heart_sd / (0.14 + glow * 0.06)).exp() * glow * ps.heart_w * ps.heart_pulse * 0.44;
    if halo > 0.004 {
        mix_rgb(rgb, reactions.heart_color, clamp(halo, 0.0, 0.72));
    }
}

/// Shared translucent glistening teardrop & evaporating trail shader (ported from 3d-best-eye v3).
pub fn apply_tears(x: f32, y: f32, out: &mut SampleOut, fc: &FrameCtx<'_>) {
    let refl = fc.refl;
    let is_pixel = fc.is_pixel;
    let aa = fc.aa;
    for td in fc.tears {
        let dx = x - td.cx;
        let dy = y - td.cy;

        if y >= td.ay - 0.01 && y < td.cy - td.ry * 0.35 && td.swell > 0.85 {
            let u_trail = clamp((y - td.ay) / (td.cy - td.ay).max(0.04), 0.0, 1.0);
            let tx = lerp(td.ax, td.cx, u_trail);
            let t_dist = (x - tx).abs();
            let t_w = td.rx * (0.28 + 0.25 * u_trail);
            if t_dist < t_w * 1.8 {
                let tv = (1.0 - sstep(0.15, 1.0, t_dist / t_w)) * u_trail * td.alpha * 0.34 * refl;
                if tv > 0.03 {
                    out.rgb[0] = lerp(out.rgb[0], 214.0, tv * 0.55);
                    out.rgb[1] = lerp(out.rgb[1], 232.0, tv * 0.55);
                    out.rgb[2] = lerp(out.rgb[2], 250.0, tv * 0.60);
                    out.is_body = true;
                    out.alpha = out.alpha.max(clamp(tv * 1.4, 0.0, 1.0));
                    out.lum = clamp(out.lum.max(tv * 0.9), 0.0, 1.0);
                    if !is_pixel && tv > 0.14 && out.region() == CellRegion::Skin {
                        out.set_region(CellRegion::TearTrail);
                    }
                }
            }
        }

        if dx.abs() > td.rx * 1.9 || dy < -td.ry * 1.8 || dy > td.ry * 1.65 {
            continue;
        }

        let sd = h2(
            (dx - td.rx * 0.12) / (td.rx * 1.08),
            (dy - td.ry * 0.22) / (td.ry * 1.02),
        );
        if sd < 1.25 && sd > 0.6 {
            let sh_a = (1.0 - sstep(0.75, 1.22, sd)) * 0.38 * td.alpha;
            mix_rgb(&mut out.rgb, C_TEAR_SHADOW, sh_a);
        }

        let vn = dy / td.ry;
        let pinch = if vn < 0.0 {
            clamp(1.0 - (-vn) * 0.62, 0.12, 1.0)
        } else {
            1.0 + vn * 0.12
        };
        let un = dx / (td.rx * pinch);
        let d = (un * un + vn * vn).sqrt();
        let edge = if is_pixel {
            1.0 - sstep(1.0 - aa * 10.0, 1.0 + aa * 10.0, d)
        } else if d < 1.05 {
            1.0
        } else {
            0.0
        };
        if edge <= 0.01 {
            continue;
        }
        let a = edge * td.alpha;
        let rim = sstep(0.68, 0.98, d);
        let glass = [
            out.rgb[0] * 0.88 + 42.0 + rim * 26.0,
            out.rgb[1] * 0.92 + 54.0 + rim * 34.0,
            out.rgb[2] * 0.98 + 72.0 + rim * 44.0,
        ];
        out.rgb[0] = lerp(out.rgb[0], glass[0], a * 0.62);
        out.rgb[1] = lerp(out.rgb[1], glass[1], a * 0.64);
        out.rgb[2] = lerp(out.rgb[2], glass[2], a * 0.68);
        mix_rgb(
            &mut out.rgb,
            [
                C_TEAR_SHADOW[0] + 24.0,
                C_TEAR_SHADOW[1] + 32.0,
                C_TEAR_SHADOW[2] + 44.0,
            ],
            rim * a * 0.28,
        );

        let sp1 = gauss(h2((un + 0.34) / 0.34, (vn + 0.18) / 0.28), 1.0) * 1.15 * refl;
        let sp2 = gauss(h2((un - 0.18) / 0.56, (vn - 0.52) / 0.28), 1.0) * 0.78 * refl;
        let glint = clamp((sp1 + sp2) * a, 0.0, 0.98);
        mix_rgb(&mut out.rgb, C_WHITE, glint);

        out.is_body = true;
        out.alpha = out.alpha.max(clamp(a * 0.95, 0.0, 1.0));
        if a > 0.28 {
            out.set_region(CellRegion::Tear);
            out.lum = clamp(0.42 + glint * 0.65, 0.0, 1.0);
            out.bg_factor = 0.28;
            out.fg_boost = 1.25;
        }
    }
}

// ===========================================================================
// 1. MASCULINE — Exact port of `second-best-eye` (v2) Hunter Eye shader
// ===========================================================================

pub fn shade_masculine(
    x: f32,
    y: f32,
    s_idx: usize,
    ap: &ApertureSlice,
    fc: &FrameCtx<'_>,
    out: &mut SampleOut,
) {
    out.reset(fc.void_bg);
    out.premixed_void = true;
    let rig = match fc.masc_rig.as_ref() {
        Some(r) => r,
        None => return,
    };
    let pose = fc.pose;
    let prof = &pose.profile;
    let params = fc.params;
    let iris = fc.iris;
    let skin = &fc.skin;
    let f = fc.f;
    let r_ax = fc.r_ax;
    let d_ax = fc.d_ax;
    let refl = fc.refl;
    let detail = fc.detail;
    let reactions = &fc.config.pupil_reactions;

    let mut rgb: Rgb;
    let in_eye = ap.in_range && pose.lid > 0.025 && y > ap.upper && y < ap.lower;

    if in_eye {
        out.is_body = true;
        out.alpha = 1.0;
        let d_up = y - ap.upper;
        let d_low = ap.lower - y;
        let d_edge = d_up.min(d_low);

        let nx = clamp(x / 1.18, -0.98, 0.98);
        let ny = clamp((y - rig.iris_y_offset) / 1.02, -0.98, 0.98);
        let nz = (1.0 - nx * nx * 0.68 - ny * ny * 0.58).max(0.08).sqrt();
        let diff = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]).max(0.0);

        let mut sh = 0.78 + 0.16 * diff;
        let cast_shadow = (1.0 - sstep(0.04, 0.175, d_up)) * 0.54 + 0.26 * (-d_up / 0.055).exp();
        sh -= cast_shadow;
        sh -= 0.14 * (-d_low / 0.085).exp();
        sh -= 0.18 * sstep(0.68, 1.18, x.abs());

        let scl = clamp(sh, 0.36, 0.99);
        rgb = [
            skin.sclera[0] * scl,
            skin.sclera[1] * scl,
            skin.sclera[2] * scl,
        ];
        mix_rgb(
            &mut rgb,
            skin.sclera_shadow,
            clamp(cast_shadow * 0.78 + (0.94 - scl) * 0.32, 0.0, 0.68),
        );

        let corner_inner = 1.0 - sstep(0.0, 0.16, ap.t);
        let corner_outer = sstep(0.86, 1.0, ap.t);
        let corner_t = corner_inner.max(corner_outer);
        let is_love = (prof.love_weight + prof.heart_weight) > 0.15;
        let red_factor = if is_love {
            0.08
        } else {
            0.14 + prof.vein_flush * 0.36
        };
        mix_rgb(
            &mut rgb,
            skin.caruncle,
            clamp(corner_t * red_factor, 0.0, 0.44),
        );
        if prof.sclera_flush > 0.01 && !is_love {
            mix_rgb(
                &mut rgb,
                prof.flush_color,
                prof.sclera_flush * (0.18 + corner_t * 0.28),
            );
        }
        if d_low < 0.036 {
            mix_rgb(&mut rgb, skin.waterline, (1.0 - d_low / 0.036) * 0.34);
        }

        out.set_region(CellRegion::Sclera);
        out.bg_factor = 0.34;
        out.fg_boost = 1.04;

        // Soft inner medial tear duct (caruncle) — exact v2 Masculine
        if ap.t < 0.115 {
            let cx_car = rig.left_x + (rig.right_x - rig.left_x) * 0.024;
            let cy_car = rig.inner_y + 0.006;
            let cd = h2((x - cx_car) / 0.145, (y - cy_car) / 0.072);
            if cd < 1.15 {
                let car = 1.0 - sstep(0.12, 1.12, cd);
                mix_rgb(&mut rgb, skin.caruncle, car * 0.56);
                mix_rgb(&mut rgb, skin.shadow, car * 0.22);
                let dot =
                    gauss(h2(x - (cx_car + 0.018), y - (cy_car - 0.004)), 0.018) * refl * 0.48;
                mix_rgb(&mut rgb, C_WHITE, clamp(dot, 0.0, 0.72));
                if car > 0.48 {
                    out.set_region(CellRegion::Caruncle);
                }
            }
        }

        out.lum = luma(rgb);
        if d_edge < fc.edge_band * 0.9 {
            out.edge_mag = 1.0 - d_edge / (fc.edge_band * 0.9);
            let slope = if d_up < d_low {
                ap.upper_slope
            } else {
                ap.lower_slope
            };
            let nl = h2(slope, 1.0);
            out.norm_x = (if d_up < d_low { slope } else { -slope }) / nl;
            out.norm_y = (if d_up < d_low { -1.0 } else { 1.0 }) / nl;
        }

        // Branching capillaries
        let vcov = fc.vein_cov[s_idx];
        let vein_thresh = if prof.vein_flush > 0.5 { 0.18 } else { 0.34 };
        if !is_love && vcov > vein_thresh && out.region() != CellRegion::Caruncle {
            let va = clamp(
                (vcov - (vein_thresh - 0.06)) * (0.18 + prof.vein_flush * 0.72),
                0.0,
                0.92,
            );
            mix_rgb(&mut rgb, skin.vein, va * 0.46);
            if prof.sclera_flush > 0.05 {
                mix_rgb(&mut rgb, prof.flush_color, prof.sclera_flush * va * 0.24);
            }
            if va > 0.30 {
                out.set_region(CellRegion::Vein);
                out.dir_x = fc.vein_dx[s_idx];
                out.dir_y = fc.vein_dy[s_idx];
                out.contrast = va;
                out.lum = clamp(out.lum * 0.72 + 0.14, 0.18, 0.78);
                out.fg_boost = 1.12;
            }
        }

        // 3D Recessed Iris + Pupil (exact v2 Masculine hunter eye!)
        let y_eye = y - rig.iris_y_offset;
        let fz = f[2].max(0.24);
        let z = (IRIS_D_ENTITY - f[0] * x - f[1] * y_eye) / fz;
        let px = x - f[0] * IRIS_D_ENTITY;
        let py = y_eye - f[1] * IRIS_D_ENTITY;
        let pz = z - f[2] * IRIS_D_ENTITY;
        let ia = px * r_ax[0] + py * r_ax[1] + pz * r_ax[2];
        let ib = (px * d_ax[0] + py * d_ax[1] + pz * d_ax[2]) / rig.iris_oval;
        let rr = h2(ia, ib);
        let rn = rr / rig.iris_r;

        if (0.98..1.16).contains(&rn) {
            let k = 1.0 - 0.22 * gauss(rn - 1.03, 0.055);
            rgb[0] *= k;
            rgb[1] *= k;
            rgb[2] *= k;
        }

        if rn < 1.045 {
            let s_rgb = rgb;
            let i_theta = ib.atan2(ia);
            let un = ia / rig.iris_r;
            let vn = ib / rig.iris_r;
            let ps = pupil_field(
                un,
                vn,
                i_theta,
                pose.pupil,
                prof,
                pose.time,
                AnatomyId::Masculine,
                params.pupil_mode,
                reactions,
            );

            let glow_mul = params.iris_glow * clamp(0.65 + prof.iris_caustic * 0.45, 0.45, 1.55);
            let upper_shade = 1.0 - sstep(0.06, 0.24, d_up);
            let lid_sh = clamp(
                1.0 - upper_shade * 0.56 - 0.14 * (-d_low / 0.06).exp(),
                0.32,
                1.0,
            );

            let pupil_aa = if fc.is_pixel {
                clamp(fc.aa * 4.2, 0.015, 0.09)
            } else {
                0.01
            };
            let iris_mix = sstep(1.0 - pupil_aa, 1.0 + pupil_aa, ps.pf);

            // Pupil fill
            let pt = iris.pupil_tint;
            let mut p_rgb = [pt[0] * 0.16, pt[1] * 0.16, pt[2] * 0.18];
            let edge_ring = sstep(0.68, 0.98, ps.pf);
            mix_rgb(&mut p_rgb, pt, edge_ring * 0.46 * lid_sh);
            let inner_glow =
                gauss(h2(un - 0.05, vn - 0.14), 0.34) * (prof.tapetum_amp * 0.38) * lid_sh;
            mix_rgb(&mut p_rgb, iris.base, clamp(inner_glow, 0.0, 0.42));
            if prof.love_weight > 0.08 {
                let deep_pool = sstep(-0.02, 0.80, vn) * prof.love_weight * 0.38;
                mix_rgb(&mut p_rgb, iris.deep, clamp(deep_pool, 0.0, 0.45));
                let love_cres =
                    gauss(ps.pf - 0.78, 0.16) * sstep(0.20, 0.90, vn) * prof.love_weight * 0.55;
                mix_rgb(&mut p_rgb, iris.glow, clamp(love_cres, 0.0, 0.56));
            }
            if ps.heart_w > 0.005 {
                p_rgb = shade_heart_pupil_fill(p_rgb, un, vn, &ps, reactions, lid_sh);
            }

            // Iris stroma fill
            let mut i_rgb = p_rgb;
            let mut fibre = 0.0f32;
            let mut lim = 0.0f32;
            let mut crypt_a = 0.0f32;
            let mut fleck_a = 0.0f32;
            let mut col_bump = 0.0f32;
            let ca = if rr > 1e-5 { ia / rr } else { 1.0 };
            let sa = if rr > 1e-5 { ib / rr } else { 0.0 };

            if iris_mix > 0.002 {
                let d_in = (ps.pf - 1.0).max(0.0);
                let d_out = (1.0 - rn).max(0.001);
                let tr = clamp(d_in / (d_in + d_out * 0.85), 0.0, 1.0);
                let rt = lerp(0.28, 1.0, tr);
                let (ca_l, fa_l) = fc.assets.sample_iris_lut(ca * rt, sa * rt);
                crypt_a = ca_l;
                fleck_a = fa_l;

                let wob = 0.028 * (i_theta * 7.0 + tr * 4.5).sin()
                    + 0.015 * (i_theta * 15.0 - tr * 6.2).sin();
                let th = i_theta + wob * (1.0 - tr * 0.4);
                let f1 = (th * 82.0 + 2.2 * (i_theta * 11.0 + tr * 7.2).sin()).sin();
                let f2 = (th * 38.0 - 1.8 * (i_theta * 7.0 - tr * 5.4).sin()).sin();
                let f3 = (th * 12.0 + 1.4 * (i_theta * 4.0 + 0.8).sin()).sin();
                fibre = (f1 * 0.42 + f2 * 0.36 + f3 * 0.22) * clamp(detail, 0.35, 1.5);
                let pulse = if prof.iris_pulse_amp > 0.015 {
                    (pose.pulse_phase - tr * 13.0).sin() * prof.iris_pulse_amp * 0.45
                } else {
                    0.0
                };

                let v_top = sstep(0.14, -0.76, vn);
                let v_bot = sstep(-0.12, 0.78, vn);
                i_rgb = iris.centre;
                mix_rgb(&mut i_rgb, iris.base, sstep(0.08, 0.52, tr));
                mix_rgb(
                    &mut i_rgb,
                    iris.deep,
                    v_top * 0.72 + sstep(0.68, 0.98, tr) * 0.52,
                );

                if fibre + pulse > 0.0 {
                    mix_rgb(
                        &mut i_rgb,
                        iris.light,
                        clamp((fibre + pulse) * (0.42 + 0.36 * tr), 0.0, 0.82),
                    );
                } else {
                    mix_rgb(
                        &mut i_rgb,
                        iris.deep,
                        clamp(-(fibre + pulse) * 0.68, 0.0, 0.80),
                    );
                }

                let col_r = 0.34 + 0.036 * (i_theta * 18.0).sin();
                col_bump = gauss(tr - col_r, 0.036);
                mix_rgb(&mut i_rgb, iris.light, col_bump * 0.56);
                mix_rgb(&mut i_rgb, iris.deep, gauss(tr, 0.06) * 0.62);

                mix_rgb(&mut i_rgb, iris.crypt, crypt_a * 0.58 * detail);
                mix_rgb(&mut i_rgb, iris.fleck, fleck_a * 0.62 * detail);

                let caustic_dir = clamp(ca * 0.46 + sa * 0.88, 0.0, 1.0);
                let caustic = caustic_dir * caustic_dir * gauss(tr - 0.52, 0.32) * glow_mul;
                mix_rgb(&mut i_rgb, iris.glow, clamp(caustic * 0.72, 0.0, 0.88));
                mix_rgb(
                    &mut i_rgb,
                    iris.fleck,
                    clamp(caustic * 0.34 * v_bot, 0.0, 0.52),
                );

                if !is_love || prof.heart_weight > 0.1 {
                    let fa = if prof.heart_weight > 0.1 {
                        prof.flush_amp * 0.55
                    } else {
                        prof.flush_amp
                    };
                    mix_rgb(
                        &mut i_rgb,
                        prof.flush_color,
                        fa * (0.24 + 0.22 * fibre.max(0.0) + 0.24 * pulse.max(0.0)),
                    );
                }
                apply_heart_iris_halo(&mut i_rgb, &ps, reactions);

                lim = sstep(0.80, 0.985, rn + 0.012 * (i_theta * 16.0).sin());
                mix_rgb(
                    &mut i_rgb,
                    iris.limbus,
                    clamp(lim * 0.95 * params.limbus_strength, 0.0, 0.98),
                );

                let bowl = lid_sh * (0.96 + 0.14 * clamp(-(ca + sa) * 0.45, -1.0, 1.0));
                i_rgb[0] *= bowl;
                i_rgb[1] *= bowl;
                i_rgb[2] *= bowl;
            }

            rgb[0] = lerp(p_rgb[0], i_rgb[0], iris_mix);
            rgb[1] = lerp(p_rgb[1], i_rgb[1], iris_mix);
            rgb[2] = lerp(p_rgb[2], i_rgb[2], iris_mix);

            out.dir_x = r_ax[0] * ia + d_ax[0] * ib;
            out.dir_y = r_ax[1] * ia + d_ax[1] * ib;
            out.contrast = fibre.abs() * 0.68;

            if iris_mix < 0.4 {
                if ps.heart_w > 0.35 {
                    out.set_region(CellRegion::HeartPupil);
                    if ps.pf > 0.72 {
                        out.edge_mag = (ps.pf - 0.72) / 0.28;
                        out.norm_x = -ca;
                        out.norm_y = -sa;
                    }
                    out.bg_factor = 0.55;
                } else {
                    out.set_region(if ps.pf > 0.88 {
                        CellRegion::PupilRim
                    } else {
                        CellRegion::Pupil
                    });
                    out.bg_factor = 0.06;
                }
                out.fg_boost = 1.12;
            } else if lim > 0.54 {
                out.set_region(CellRegion::Limbus);
                if rn > 0.93 && rn < 1.01 {
                    out.edge_mag = out.edge_mag.max(lim);
                }
                out.norm_x = ca;
                out.norm_y = sa;
                out.bg_factor = 0.28;
                out.fg_boost = 1.26;
            } else if crypt_a > 0.48 {
                out.set_region(CellRegion::Crypt);
                out.bg_factor = 0.20;
            } else if fleck_a > 0.5 {
                out.set_region(CellRegion::Fleck);
                out.bg_factor = 0.36;
            } else if col_bump > 0.64 {
                out.set_region(CellRegion::Collarette);
                out.bg_factor = 0.38;
            } else {
                out.set_region(CellRegion::Iris);
                out.bg_factor = 0.40;
                out.fg_boost = 1.26;
            }
            out.lum = luma(rgb);

            // Exact v2 Masculine catchlights (tilted curved window + crisp lower pinpoint + upper sheen)
            let moist = clamp((0.82 + pose.moisture * 0.26) * refl, 0.0, 2.2);
            let spark = prof.sparkle;
            let hi_col = if spark > 0.25 && prof.tear_rate < 0.2 {
                C_WARM_WHITE
            } else {
                C_WHITE
            };
            let du = un + 0.41;
            let dv = vn + 0.26;
            let rx = du * 0.80 + dv * 0.60;
            let ry = -du * 0.60 + dv * 0.80 + rx * rx * 0.45;
            let sq = ((rx.abs() / 0.155).powf(2.8) + (ry.abs() / 0.105).powf(2.8)).powf(1.0 / 2.8);
            let main_win = (1.0 - sstep(0.58, 1.08, sq)) * 1.08;
            let main_halo = (-sq * sq * 0.32).exp() * 0.16;
            let hd2 = h2(un - 0.38, vn - 0.30) / 0.068;
            let sec_pin = (1.0 - sstep(0.42, 1.02, hd2)) * (0.86 + spark * 0.35);
            let upper_sheen = (-((vn + 0.48 - un * un * 0.22) / 0.085).powi(2)).exp()
                * (1.0 - sstep(0.10, 0.48, un.abs()))
                * 0.14;
            let love_pin = if spark > 0.35 {
                (1.0 - sstep(0.35, 1.0, h2(un + 0.30, vn - 0.38) / 0.052)) * spark * 0.55
            } else {
                0.0
            };
            let hi = (main_win + main_halo + sec_pin + upper_sheen + love_pin) * moist;
            if hi > 0.005 {
                mix_rgb(&mut rgb, hi_col, clamp(hi, 0.0, 0.99));
                if hi > 0.42 {
                    out.set_region(CellRegion::Catchlight);
                    out.lum = clamp(0.48 + hi * 0.55, 0.0, 1.0);
                    out.bg_factor = 0.28;
                    out.fg_boost = 1.2;
                }
            }

            if rn > 0.985 {
                let edge = 1.0 - sstep(0.985, 1.045, rn);
                rgb[0] = lerp(s_rgb[0], rgb[0], edge);
                rgb[1] = lerp(s_rgb[1], rgb[1], edge);
                rgb[2] = lerp(s_rgb[2], rgb[2], edge);
                if edge < 0.42 {
                    out.set_region(CellRegion::Limbus);
                    out.bg_factor = 0.24;
                }
            }
        }

        // Wet tear meniscus & pooling
        let pool = pose.tear_pool;
        let pool_band = 0.045 + pool * 0.068;
        if out.region() != CellRegion::Catchlight && d_low < pool_band {
            let mut tear = gauss(d_low - 0.012, 0.011)
                * (0.22 + 0.78 * gauss(x + 0.04, 0.76))
                * pose.moisture
                * refl;
            if pool > 0.05 {
                let swell =
                    (gauss(ap.t - 0.34, 0.18) * 1.15 + gauss(ap.t - 0.62, 0.16) * 0.68) * pool;
                let shimmer = 0.78 + 0.22 * (pose.time * 3.8 + x * 18.0).sin();
                let pool_fill = (1.0 - sstep(0.0, 0.025 + swell * 0.055, d_low)) * swell * shimmer;
                tear = tear.max(pool_fill * 1.35);
                let crest = gauss(d_low - (0.018 + swell * 0.042), 0.01) * swell * shimmer * 1.4;
                tear = tear.max(crest);
                mix_rgb(&mut rgb, C_FILL, clamp(pool_fill * 0.38, 0.0, 0.45));
            }
            if tear > 0.36 {
                mix_rgb(&mut rgb, C_WHITE, clamp((tear - 0.28) * 0.88, 0.0, 0.88));
                out.set_region(CellRegion::Meniscus);
                out.lum = clamp(tear * 0.68, 0.26, 0.94);
                out.bg_factor = 0.24;
            }
        }

        if d_up < 0.022 && out.region() != CellRegion::Catchlight {
            mix_rgb(&mut rgb, skin.lash, (1.0 - d_up / 0.022) * 0.65);
        }
        out.rgb = rgb;
    } else {
        // Exact v2 Masculine orbital skin, lids, liner, brow & lashes
        let show_brow = params.brow_visible;
        let brow_top = if show_brow {
            rig.brow
                .y0
                .min(rig.brow.y1)
                .min(rig.brow.y2)
                .min(rig.brow.y3)
                - rig.brow.base_thick
        } else {
            -0.55
        };
        let env_top = brow_top - 0.34;
        let env_bot = 0.78;
        let env_cy = (env_top + env_bot) * 0.5;
        let env_rx = (rig.right_x - rig.left_x) * 0.92;
        let env_ry = (env_bot - env_top) * 0.54;
        let ex = (x - 0.05) / env_rx;
        let ey = (y - env_cy) / env_ry;
        let e_dist = h2(ex, ey);
        let skin_alpha = 1.0 - sstep(0.42, 1.0, e_dist);

        if skin_alpha > 0.008 {
            out.is_body = true;
            out.alpha = skin_alpha;

            let snx = clamp(ex * 0.62, -0.88, 0.88);
            let sny = clamp(ey * 0.68, -0.88, 0.88);
            let snz = (1.0 - snx * snx - sny * sny).max(0.14).sqrt();
            let key = (snx * LIGHT[0] + sny * LIGHT[1] + snz * LIGHT[2]).max(0.0);

            let mut sh = 0.60 + 0.38 * key;
            let d_up = ap.upper - y;
            let d_low = y - ap.lower;
            let mut crease_line = 0.0f32;
            let mut hood_shadow = 0.0f32;
            let mut blush_amt = 0.0f32;

            let span_env = if ap.in_range {
                (PI_F * clamp(ap.t, 0.0, 1.0)).sin().max(0.0).powf(0.68)
            } else {
                0.0
            };
            if span_env > 0.004 {
                let d_crease = y - ap.upper_crease;
                let lid_open = 0.28 + 0.72 * pose.lid;
                crease_line = gauss(d_crease, 0.018) * span_env * lid_open;
                if d_up >= 0.0 {
                    let lid_band = (ap.upper - ap.upper_crease).max(0.05);
                    if d_crease >= 0.0 {
                        let p = clamp(d_crease / lid_band, 0.0, 1.0);
                        sh += span_env * pose.lid * (0.14 * (PI_F * p).sin() - 0.16 * p * p);
                    } else {
                        let above = -d_crease;
                        hood_shadow =
                            gauss(above - 0.04, 0.14) * span_env * rig.hood_depth * 0.34 * lid_open;
                        sh -= hood_shadow;
                        sh += gauss(above - 0.22, 0.18) * span_env * 0.14 * lid_open;
                    }
                }
                if d_low > 0.0 {
                    let cc = ((ap.lower_crease - ap.lower) * 0.45).max(0.05);
                    sh += gauss(d_low - cc, 0.065) * span_env * 0.07
                        - gauss(y - ap.lower_crease, 0.028) * span_env * 0.09;
                }
                if d_up > -0.02 {
                    blush_amt =
                        gauss(d_up - 0.06, 0.11) * sstep(0.22, 0.88, ap.t) * span_env * 0.10;
                }
                if d_low > 0.0 {
                    blush_amt = blush_amt.max(
                        gauss(d_low - 0.035, 0.065)
                            * (0.3 + 0.7 * sstep(0.45, 0.92, ap.t))
                            * span_env
                            * 0.06,
                    );
                }
                sh -= gauss(d_up - 0.012, 0.042) * span_env * (0.12 + 0.08 * pose.lid);
                sh -= gauss(d_low - 0.012, 0.034) * span_env * 0.09;
            }

            if pose.lid < 0.45 && y < ap.lower + 0.04 {
                let bulge = gauss(
                    h2(
                        (x - f[0] * 0.44) / 0.56,
                        (y - (ap.upper - 0.22) - f[1] * 0.24) / 0.34,
                    ),
                    1.0,
                );
                let closed_shade = gauss(y - (ap.upper - 0.02), 0.12) * span_env * 0.08;
                sh += (1.0 - pose.lid / 0.45) * (bulge * 0.16 - closed_shade);
            }

            let dx_out = x - rig.right_x;
            if dx_out > -0.06 && dx_out < 0.30 {
                let wt = sstep(-0.06, 0.04, dx_out) * (1.0 - sstep(0.06, 0.30, dx_out));
                let dy_out = y - (rig.outer_y - dx_out.max(0.0) * 0.12);
                let tail_shade = gauss(dy_out, 0.07) * wt * 0.14;
                blush_amt = blush_amt.max(tail_shade);
                sh -= tail_shade * 0.45;
            }

            let grain = (vnoise(x * 9.0 + 11.3, y * 9.0 + 5.7) - 0.5) * 0.028 * detail;
            sh = clamp(sh + grain, 0.22, 1.16);

            if sh < 0.45 {
                rgb = skin.deep;
                mix_rgb(&mut rgb, skin.shadow, sh / 0.45);
            } else if sh < 0.78 {
                rgb = skin.shadow;
                mix_rgb(&mut rgb, skin.base, (sh - 0.45) / 0.33);
            } else {
                rgb = skin.base;
                mix_rgb(&mut rgb, skin.light, clamp((sh - 0.78) / 0.28, 0.0, 1.0));
                if sh > 1.0 {
                    mix_rgb(&mut rgb, skin.highlight, clamp((sh - 1.0) * 3.0, 0.0, 0.65));
                }
            }

            mix_rgb(&mut rgb, skin.blush, clamp(blush_amt, 0.0, 0.42));
            mix_rgb(&mut rgb, skin.crease, clamp(crease_line * 0.78, 0.0, 0.85));
            mix_rgb(&mut rgb, skin.shadow, clamp(hood_shadow * 0.65, 0.0, 0.55));
            if prof.sparkle > 0.2 && prof.tear_rate < 0.1 {
                mix_rgb(
                    &mut rgb,
                    skin.blush,
                    prof.sparkle * 0.16 * (1.0 - sstep(0.1, 0.7, h2(x * 0.6, (y - 0.22) * 1.1))),
                );
            }

            // Crisp dark eyeliner & lower lash line
            let mut is_liner = false;
            let mut liner_cov = 0.0f32;
            let mut liner_dx = 1.0f32;
            let mut liner_dy = 0.0f32;
            let lid_thin = lerp(0.66, 1.0, pose.lid);
            let ew = clamp(params.eyeliner_weight, 0.15, 1.6);

            if ap.in_range {
                let u_t = ap.t;
                let u_thick = lerp(0.026, 0.056, sstep(0.02, 0.38, u_t))
                    * (1.0 - 0.22 * sstep(0.84, 1.0, u_t))
                    * lid_thin
                    * ew;
                if d_up >= -0.012 && d_up < u_thick * 1.45 {
                    let lc = 1.0
                        - sstep(
                            u_thick * 0.48,
                            u_thick * 1.25,
                            (d_up - u_thick * 0.36).abs(),
                        );
                    if lc > 0.05 {
                        liner_cov = liner_cov.max(lc * (0.88 + 0.12 * sstep(0.12, 0.65, u_t)));
                        liner_dy = ap.upper_slope;
                    }
                }
                let l_thick = 0.018 * ew;
                let l_vis = 0.52 * sstep(0.16, 0.78, u_t);
                if d_low >= -0.008 && d_low < l_thick * 1.65 && l_vis > 0.05 && pose.lid > 0.08 {
                    let lc = (1.0 - sstep(l_thick * 0.32, l_thick * 1.38, d_low)) * l_vis;
                    if lc > liner_cov {
                        liner_cov = lc;
                        liner_dy = ap.lower_slope;
                    }
                }
                if u_t < 0.09 && d_up.abs().min(d_low.abs()) < 0.024 {
                    liner_cov = liner_cov.max(0.68 * (1.0 - u_t / 0.09));
                }
            }

            let dx_w = x - rig.right_x;
            if (-0.04..0.15).contains(&dx_w) {
                let w_len = 0.13;
                let wt = clamp((dx_w + 0.04) / (w_len + 0.04), 0.0, 1.0);
                let wing_start = 0.036 * lid_thin * ew;
                let wing_y = rig.u3.y - wing_start * 0.32 * (1.0 - wt) - wt * 0.022;
                let wing_thick = wing_start * (1.0 - wt).powf(1.25);
                let wy = (y - wing_y).abs();
                if wy < wing_thick * 1.35 {
                    let wc =
                        (1.0 - sstep(wing_thick * 0.28, wing_thick * 1.28, wy)) * (1.0 - wt * 0.18);
                    if wc > liner_cov {
                        liner_cov = wc;
                        liner_dx = 1.0;
                        liner_dy = -0.18;
                    }
                }
            }

            if liner_cov > 0.06 {
                mix_rgb(&mut rgb, skin.lash, clamp(liner_cov * 0.96, 0.0, 0.98));
                if liner_cov > 0.36 {
                    is_liner = true;
                }
            }

            // Sculpted v2 Masculine eyebrow
            let mut brow_cov = 0.0f32;
            let mut brow_dx = 1.0f32;
            let mut brow_dy = 0.0f32;
            if show_brow {
                let (bc, bdx, bdy, bt) = masc_brow_coverage_at(x, y, rig);
                if bc > 0.03 {
                    let diag = x * 0.88 + y * 0.48;
                    let fine = vnoise(diag * 34.0 + bt * 4.0, y * 14.0);
                    let hair = 0.86 + 0.14 * fine;
                    let head_feather = lerp(0.58, 1.0, sstep(0.02, 0.24, bt));
                    brow_cov = clamp(
                        bc * hair * head_feather * clamp(params.brow_strength, 0.0, 1.2),
                        0.0,
                        0.95,
                    );
                    brow_dx = bdx;
                    brow_dy = bdy;
                    mix_rgb(&mut rgb, skin.brow, brow_cov);
                }
            }

            let scov = if fc.strand_kind[s_idx] == 3 {
                fc.strand_cov[s_idx]
            } else {
                0.0
            };
            if scov > 0.08 {
                mix_rgb(&mut rgb, skin.lash, clamp(scov * 0.92, 0.0, 0.96));
            }

            let edge_fade = skin_alpha.powf(0.92);
            out.rgb = [
                lerp(fc.void_bg[0], rgb[0], edge_fade),
                lerp(fc.void_bg[1], rgb[1], edge_fade),
                lerp(fc.void_bg[2], rgb[2], edge_fade),
            ];
            out.lum = luma(out.rgb);
            if is_liner || scov > 0.34 {
                out.set_region(CellRegion::Lash);
                out.dir_x = if scov > 0.34 {
                    fc.strand_dx[s_idx]
                } else {
                    liner_dx
                };
                out.dir_y = if scov > 0.34 {
                    fc.strand_dy[s_idx]
                } else {
                    liner_dy
                };
                out.contrast = liner_cov.max(scov);
                out.bg_factor = 0.42 * edge_fade;
                out.fg_boost = 1.1;
            } else if brow_cov > 0.30 {
                out.set_region(CellRegion::Brow);
                out.dir_x = brow_dx;
                out.dir_y = brow_dy;
                out.contrast = brow_cov;
                out.bg_factor = 0.38 * edge_fade;
                out.fg_boost = 1.05;
            } else if crease_line > 0.46 {
                out.set_region(CellRegion::Sulcus);
                out.dir_x = 1.0;
                out.dir_y = ap.upper_slope;
                out.bg_factor = 0.28 * edge_fade;
            } else {
                out.set_region(CellRegion::Skin);
                out.bg_factor = 0.28 * edge_fade;
                out.fg_boost = 1.04;
            }
        } else {
            let sp = fc.spore_cov[s_idx];
            if sp > 0.16 {
                let sv = (0.42 + sp * 0.58) * 0.62;
                out.rgb = [
                    lerp(
                        fc.void_bg[0],
                        lerp(iris.light[0], 210.0, 0.45) * sv,
                        sp * 0.48,
                    ),
                    lerp(
                        fc.void_bg[1],
                        lerp(iris.light[1], 210.0, 0.45) * sv,
                        sp * 0.48,
                    ),
                    lerp(
                        fc.void_bg[2],
                        lerp(iris.light[2], 220.0, 0.45) * sv,
                        sp * 0.48,
                    ),
                ];
                out.set_region(CellRegion::Spore);
                out.lum = sp * 0.56;
                out.alpha = sp * 0.48;
            }
        }
    }

    if !fc.tears.is_empty() {
        apply_tears(x, y, out, fc);
    }
}

// ===========================================================================
// 2. FEMININE — Exact port of `3d-best-eye` (v3) Anime-Inspired Realism shader
// ===========================================================================

pub fn shade_feminine(
    x: f32,
    y: f32,
    s_idx: usize,
    ap: &ApertureSlice,
    fc: &FrameCtx<'_>,
    out: &mut SampleOut,
) {
    out.reset(fc.void_bg);
    out.premixed_void = true;
    let pose = fc.pose;
    let prof = &pose.profile;
    let params = fc.params;
    let iris = fc.iris;
    let skin = &fc.skin;
    let f = fc.f;
    let r_ax = fc.r_ax;
    let d_ax = fc.d_ax;
    let refl = fc.refl;
    let detail = fc.detail;
    let is_pixel = fc.is_pixel;
    let aa = fc.aa;
    let reactions = &fc.config.pupil_reactions;

    let is_love = (prof.love_weight + prof.heart_weight) > 0.12;
    let vx = (x - 0.04) / 2.05;
    let vy = (y + 0.18) / 1.26;
    let v_rad = h2(vx, vy);
    let raw_fade = 1.0
        - sstep(
            if is_pixel { 0.34 } else { 0.24 },
            if is_pixel { 1.0 } else { 0.88 },
            v_rad,
        );
    let frame_alpha = raw_fade.powf(if is_pixel { 1.22 } else { 1.35 });

    let lcov_early = fc.strand_cov[s_idx];
    if frame_alpha <= 0.008 && lcov_early <= 0.02 && fc.tears.is_empty() {
        return;
    }

    let iris_r = 0.50 * params.iris_size;
    let iris_aspect_y = params.iris_oval.max(0.8);
    let iris_d = 0.94;
    let iris_offset_y = -0.032;
    let cornea_r = iris_r * 1.08;
    let cornea_d = 0.54;

    let in_eye = ap.in_range && pose.lid > 0.025 && y > ap.upper && y < ap.lower;

    if frame_alpha > 0.008 {
        out.is_body = true;
        out.alpha = if in_eye { 1.0 } else { frame_alpha };

        if in_eye {
            let d_up = y - ap.upper;
            let d_low = ap.lower - y;
            let d_edge = d_up.min(d_low);

            let nx = clamp(x / 1.28, -0.96, 0.96);
            let ny = clamp((y - 0.02) / 0.98, -0.96, 0.96);
            let nz = (1.0 - nx * nx * 0.68 - ny * ny * 0.58).max(0.08).sqrt();
            let diff = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]).max(0.0);

            let mut sh = 0.72 + 0.28 * diff;
            sh -= 0.44 * (-d_up / 0.13).exp();
            sh -= 0.12 * (-d_low / 0.065).exp();
            sh -= 0.24 * sstep(0.62, 1.24, x.abs());
            sh += 0.04 * gauss(y - 0.14, 0.22);

            let s_cl = clamp(sh, 0.26, 1.0);
            out.rgb = [
                skin.sclera[0] * s_cl,
                skin.sclera[1] * s_cl,
                skin.sclera[2] * s_cl,
            ];
            mix_rgb(
                &mut out.rgb,
                skin.sclera_shadow,
                clamp((0.92 - s_cl) * 0.62, 0.0, 0.65),
            );

            let vein_amt = if is_love {
                0.0
            } else {
                prof.vein_flush * params.capillaries
            };
            let med_corner = 1.0 - sstep(0.04, 0.22, ap.t);
            let lat_corner = sstep(0.84, 1.0, ap.t);
            let corner = (med_corner * 0.85).max(lat_corner * 0.6);
            mix_rgb(&mut out.rgb, skin.blush, corner * 0.18);
            mix_rgb(
                &mut out.rgb,
                skin.vein,
                clamp(corner * vein_amt * 0.42 + vein_amt * 0.08, 0.0, 0.44),
            );
            if !is_love && prof.flush_amp > 0.02 && prof.vein_flush > 0.35 {
                mix_rgb(
                    &mut out.rgb,
                    prof.flush_color,
                    prof.flush_amp * (0.06 + corner * 0.18),
                );
            }
            out.set_region(CellRegion::Sclera);
            out.bg_factor = 0.28;
            out.fg_boost = 1.04;

            let vcov = fc.vein_cov[s_idx];
            let rage_cap = if prof.vein_flush > 0.65 {
                (prof.vein_flush - 0.65) * 1.45
            } else {
                0.0
            };
            let eff_cap = params.capillaries.max(if params.capillaries > 0.05 {
                rage_cap
            } else {
                0.0
            });
            if vcov > 0.14 && !is_love {
                let va = clamp(
                    (vcov - 0.1) * (0.12 + prof.vein_flush * 0.92) * eff_cap,
                    0.0,
                    0.92,
                );
                mix_rgb(&mut out.rgb, skin.vein, va * 0.58);
                if rage_cap > 0.1 {
                    mix_rgb(&mut out.rgb, prof.flush_color, va * 0.28);
                }
                if va > 0.28 {
                    out.set_region(CellRegion::Vein);
                    out.dir_x = fc.vein_dx[s_idx];
                    out.dir_y = fc.vein_dy[s_idx];
                    out.contrast = va;
                }
            }

            // Delicate medial caruncle (v3 exact)
            let car_t = ap.t / 0.115;
            if car_t < 1.05 {
                let car_mask =
                    (1.0 - sstep(0.45, 1.0, car_t)) * gauss((y - ap.midline - 0.008) / 0.095, 1.0);
                let car_a = if is_pixel {
                    clamp(car_mask * 1.45, 0.0, 1.0)
                } else if car_mask > 0.32 {
                    1.0
                } else {
                    0.0
                };
                if car_a > 0.02 {
                    let c_shade = 0.72 + 0.34 * (-d_up / 0.12).exp() * -0.35;
                    let cs = clamp(0.76 + c_shade * 0.28, 0.45, 1.08);
                    out.rgb[0] = lerp(out.rgb[0], skin.caruncle[0] * cs, car_a * 0.92);
                    out.rgb[1] = lerp(out.rgb[1], skin.caruncle[1] * cs, car_a * 0.92);
                    out.rgb[2] = lerp(out.rgb[2], skin.caruncle[2] * cs, car_a * 0.92);
                    let c_glint = gauss(
                        h2((car_t - 0.36) / 0.22, (y - ap.midline - 0.01) / 0.022),
                        1.0,
                    ) * refl
                        * 0.82;
                    mix_rgb(&mut out.rgb, C_WHITE, clamp(c_glint * car_a, 0.0, 0.85));
                    if car_a > 0.48 {
                        out.set_region(CellRegion::Caruncle);
                    }
                }
            }

            // Recessed 3D Feminine Anime-Realist Jewel Iris (exact v3 9-step shader!)
            let fz = f[2].max(0.26);
            let y_rel = y - iris_offset_y;
            let z = (iris_d - f[0] * x - f[1] * y_rel) / fz;
            let px = x - f[0] * iris_d;
            let py = y_rel - f[1] * iris_d;
            let pz = z - f[2] * iris_d;
            let ia = px * r_ax[0] + py * r_ax[1] + pz * r_ax[2];
            let ib = px * d_ax[0] + py * d_ax[1] + pz * d_ax[2];
            let ib_scaled = ib / iris_aspect_y;
            let rr = h2(ia, ib_scaled);
            let rn = rr / iris_r;

            if (0.96..1.16).contains(&rn) {
                let k = 1.0 - 0.20 * gauss(rn - 1.03, 0.06);
                out.rgb[0] *= k;
                out.rgb[1] *= k;
                out.rgb[2] *= k;
            }

            if rn < 1.045 {
                let s_rgb = out.rgb;
                let un = ia / iris_r;
                let vn = ib_scaled / iris_r;
                let i_theta = ib_scaled.atan2(ia);
                let ps = pupil_field(
                    un,
                    vn,
                    i_theta,
                    clamp(pose.pupil * 1.04, 0.12, 0.95),
                    prof,
                    pose.time,
                    AnatomyId::Feminine,
                    params.pupil_mode,
                    reactions,
                );

                let lid_sh = clamp(
                    1.0 - 0.56 * (-d_up.max(0.0) / 0.145).exp()
                        - 0.10 * (-d_low.max(0.0) / 0.06).exp(),
                    0.24,
                    1.0,
                );
                let glow = clamp(params.iris_glow, 0.0, 1.8);
                let lim_str = clamp(params.limbus_strength, 0.2, 1.5);
                let pupil_aa = if is_pixel {
                    clamp(aa * 4.5, 0.015, 0.09)
                } else {
                    0.01
                };
                let iris_mix = sstep(1.0 - pupil_aa, 1.0 + pupil_aa, ps.pf);

                // Multi-layered glassy jewel depth inside feminine pupil
                let mut p_rgb = [
                    iris.limbus[0] * 0.36,
                    iris.limbus[1] * 0.36,
                    iris.limbus[2] * 0.42,
                ];
                let inner_pool = sstep(-0.08, 0.72, vn)
                    * (1.0 - sstep(0.68, 1.0, ps.pf))
                    * (0.44 + prof.love_weight * 0.24)
                    * glow;
                p_rgb[0] = lerp(
                    p_rgb[0],
                    iris.deep[0] * 1.05 + 14.0,
                    clamp(inner_pool, 0.0, 0.78),
                );
                p_rgb[1] = lerp(
                    p_rgb[1],
                    iris.deep[1] * 1.05 + 18.0,
                    clamp(inner_pool, 0.0, 0.78),
                );
                p_rgb[2] = lerp(
                    p_rgb[2],
                    iris.deep[2] * 1.18 + 28.0,
                    clamp(inner_pool, 0.0, 0.78),
                );
                let low_cres = gauss(ps.pf - 0.68, 0.22)
                    * sstep(0.15, 0.85, vn)
                    * (0.28 + prof.love_weight * 0.30)
                    * glow;
                p_rgb[0] += iris.base[0] * low_cres;
                p_rgb[1] += iris.base[1] * low_cres;
                p_rgb[2] += iris.base[2] * low_cres;
                if ps.heart_w > 0.005 {
                    p_rgb = shade_heart_pupil_fill(p_rgb, un, vn, &ps, reactions, lid_sh);
                }

                let mut i_rgb = p_rgb;
                let mut fibre = 0.0f32;
                let mut col_bump = 0.0f32;
                let mut lim = 0.0f32;
                let mut fleck_a = 0.0f32;
                let ca = if rr > 1e-5 { ia / rr } else { 1.0 };
                let sa = if rr > 1e-5 { ib_scaled / rr } else { 0.0 };
                let twist = prof.iris_twist * 0.30;

                if iris_mix > 0.002 {
                    let d_in = (ps.pf - 1.0).max(0.0);
                    let d_out = (1.0 - rn).max(0.001);
                    let tr = clamp(d_in / (d_in + d_out * 0.88), 0.0, 1.0);
                    let wob = 0.028 * (i_theta * 6.0 + tr * 4.5).sin()
                        + 0.015 * (i_theta * 13.0 - tr * 6.5).sin();
                    let th = i_theta + twist * (1.0 - tr * 0.7) + wob * (1.0 - tr * 0.45);

                    // 1. Rich 3-zone vertical gradient
                    let v_grad = clamp((vn + 0.85) / 1.7, 0.0, 1.0);
                    i_rgb = iris.deep;
                    mix_rgb(&mut i_rgb, iris.base, sstep(0.18, 0.56, v_grad));
                    mix_rgb(&mut i_rgb, iris.light, sstep(0.52, 0.88, v_grad) * 0.68);
                    mix_rgb(
                        &mut i_rgb,
                        iris.deep,
                        sstep(0.62, 0.96, rn) * (0.55 - 0.18 * v_grad),
                    );

                    // 2. Silky radial striations + petal fan-bursts
                    let f1 = (th * 68.0 + 1.8 * (i_theta * 11.0 + tr * 6.0).sin()).sin();
                    let f2 = (th * 34.0 - 1.5 * (i_theta * 7.0 - tr * 4.8).sin()).sin();
                    let petal = (i_theta * 14.0 + 0.9 * (i_theta * 5.0 + 0.6).sin()).sin();
                    fibre = (f1 * 0.34 + f2 * 0.38 + petal * 0.28) * (0.7 + 0.38 * detail);
                    if fibre > 0.0 {
                        mix_rgb(
                            &mut i_rgb,
                            iris.light,
                            clamp(fibre * (0.34 + 0.36 * v_grad + 0.16 * tr), 0.0, 0.78),
                        );
                    } else {
                        mix_rgb(
                            &mut i_rgb,
                            iris.deep,
                            clamp(-fibre * (0.48 - 0.14 * v_grad), 0.0, 0.68),
                        );
                    }

                    // 3. Radiant inner starburst / collarette halo
                    let col_r = 0.28 + 0.036 * (i_theta * 18.0 + 1.2 * (i_theta * 6.0).sin()).sin();
                    col_bump = gauss(tr - col_r, 0.055);
                    mix_rgb(
                        &mut i_rgb,
                        iris.centre,
                        col_bump * 0.52 * (0.65 + 0.5 * v_grad) * glow,
                    );
                    mix_rgb(&mut i_rgb, iris.limbus, gauss(tr, 0.055) * 0.42);
                    let mid_ring = gauss(rn - 0.68, 0.06) * (0.35 + 0.65 * v_grad);
                    mix_rgb(&mut i_rgb, iris.light, mid_ring * 0.24 * glow);

                    // 4. Translucent glowing lower caustic crescent
                    let caustic_angle = clamp(sa * 0.88 + ca * 0.22, 0.0, 1.0);
                    let caustic_arc =
                        caustic_angle.powf(1.65) * gauss(rn - 0.58, 0.22) * sstep(0.06, 0.42, tr);
                    let caustic_str = caustic_arc * prof.iris_caustic * glow * 0.68;
                    if caustic_str > 0.01 {
                        let ck = clamp(caustic_str * 0.72, 0.0, 0.76);
                        mix_rgb(&mut i_rgb, iris.glow, ck);
                        if is_love {
                            i_rgb[0] = (i_rgb[0] + 24.0 * caustic_str).min(255.0);
                            i_rgb[1] = (i_rgb[1] + 14.0 * caustic_str).min(255.0);
                            i_rgb[2] = (i_rgb[2] + 10.0 * caustic_str).min(255.0);
                        }
                    }
                    let lower_rim = gauss(rn - 0.76, 0.034) * sa.max(0.0).powf(2.1) * glow * 0.28;
                    mix_rgb(&mut i_rgb, iris.fleck, clamp(lower_rim, 0.0, 0.48));

                    // 5. Prismatic micro-flecks
                    let spark_raw = ((i_theta * 23.0 + tr * 17.0).sin()
                        * (i_theta * 37.0 - tr * 13.0).sin())
                    .max(0.0);
                    let s2 = spark_raw * spark_raw;
                    let s4 = s2 * s2;
                    fleck_a =
                        (s4 * s4) * sstep(0.1, 0.75, vn) * (1.0 - sstep(0.72, 0.92, rn)) * detail;
                    if fleck_a > 0.05 {
                        mix_rgb(
                            &mut i_rgb,
                            iris.fleck,
                            clamp(fleck_a * 0.72 * glow, 0.0, 0.78),
                        );
                    }

                    // 6. Upper-sky reflection band
                    let sky_band = gauss(vn + 0.42 + un * un * 0.22, 0.14)
                        * (1.0 - sstep(0.65, 0.9, rn))
                        * 0.18;
                    mix_rgb(&mut i_rgb, iris.light, sky_band);

                    // 7. Peristaltic pulse
                    if prof.iris_pulse_amp > 0.01 {
                        let pulse =
                            (pose.pulse_phase - tr * 12.0).sin() * prof.iris_pulse_amp * 0.30;
                        if pulse > 0.0 {
                            mix_rgb(&mut i_rgb, iris.fleck, pulse);
                        }
                    }

                    apply_heart_iris_halo(&mut i_rgb, &ps, reactions);

                    // 8. Plush velvety dark-tinted outer limbal ring
                    lim = sstep(0.79, 0.985, rn + 0.01 * (i_theta * 18.0).sin());
                    mix_rgb(
                        &mut i_rgb,
                        iris.limbus,
                        clamp(lim * 0.92 * lim_str, 0.0, 0.96),
                    );

                    // 9. Gentle emotional tint
                    if !is_love && prof.flush_amp > 0.02 {
                        mix_rgb(&mut i_rgb, prof.flush_color, prof.flush_amp * 0.16);
                    }

                    let upper_velvet = 1.0 - 0.38 * sstep(0.08, -0.78, vn);
                    let bowl = (0.94 + 0.14 * v_grad) * upper_velvet;
                    let sh_i = clamp(bowl * lid_sh + caustic_arc * 0.14 * glow, 0.20, 1.12);
                    i_rgb[0] *= sh_i;
                    i_rgb[1] *= sh_i;
                    i_rgb[2] *= sh_i;
                }

                let r_mix = lerp(p_rgb[0], i_rgb[0], iris_mix);
                let g_mix = lerp(p_rgb[1], i_rgb[1], iris_mix);
                let b_mix = lerp(p_rgb[2], i_rgb[2], iris_mix);
                let lim_edge = 1.0 - sstep(0.965, 1.045, rn);
                out.rgb[0] = lerp(s_rgb[0], r_mix, lim_edge);
                out.rgb[1] = lerp(s_rgb[1], g_mix, lim_edge);
                out.rgb[2] = lerp(s_rgb[2], b_mix, lim_edge);

                let (st, ct) = twist.sin_cos();
                let rad_a = ia * ct - ib * st;
                let rad_b = ia * st + ib * ct;
                out.dir_x = r_ax[0] * rad_a + d_ax[0] * rad_b;
                out.dir_y = r_ax[1] * rad_a + d_ax[1] * rad_b;
                out.contrast = fibre.abs() * 0.70;
                out.lum = luma(out.rgb);

                if lim_edge < 0.35 {
                    out.set_region(CellRegion::Limbus);
                    out.bg_factor = 0.24;
                } else if iris_mix < 0.35 {
                    if ps.heart_w > 0.35 {
                        out.set_region(CellRegion::HeartPupil);
                        if ps.pf > 0.72 {
                            out.edge_mag = (ps.pf - 0.72) / 0.28;
                            out.norm_x = -ca;
                            out.norm_y = -sa;
                        }
                        out.bg_factor = 0.55;
                    } else {
                        out.set_region(CellRegion::Pupil);
                        out.bg_factor = 0.0;
                    }
                    out.fg_boost = 1.1;
                } else if lim > 0.58 {
                    out.set_region(CellRegion::Limbus);
                    out.edge_mag = out.edge_mag.max(lim);
                    out.norm_x = ca;
                    out.norm_y = sa;
                    out.bg_factor = 0.20;
                } else if fleck_a > 0.46 {
                    out.set_region(CellRegion::Fleck);
                    out.lum = clamp(out.lum + 0.22, 0.0, 1.0);
                    out.bg_factor = 0.28;
                } else if col_bump > 0.64 {
                    out.set_region(CellRegion::Collarette);
                    out.lum = clamp(out.lum + 0.14, 0.0, 1.0);
                    out.bg_factor = 0.32;
                } else {
                    out.set_region(CellRegion::Iris);
                    out.bg_factor = 0.34;
                }
                out.fg_boost = 1.24;
            }

            // 4. Exact v3 Feminine corneal dome catchlights
            if refl > 0.04 {
                let ccx = f[0] * cornea_d;
                let ccy = iris_offset_y + f[1] * cornea_d;
                let cdx = x - ccx;
                let cdy = y - ccy;
                let cd = h2(cdx, cdy);
                if cd < cornea_r * 1.12 {
                    let un = cdx / cornea_r;
                    let vn = cdy / cornea_r;
                    let dome_mask = 1.0 - sstep(0.84, 1.06, cd / cornea_r);
                    let moist = (0.86 + pose.moisture * 0.24) * refl * dome_mask;

                    let k1x = un + 0.32;
                    let k1y = vn + 0.24;
                    let (sr, cr) = (-0.48f32).sin_cos();
                    let rx1 = k1x * cr - k1y * sr;
                    let ry1 = k1x * sr + k1y * cr;
                    let k1d = h2(rx1 / 0.14, ry1 / 0.088);
                    let primary = (1.0 - sstep(0.58, 1.04, k1d)) * 1.24;
                    let primary_halo = gauss(k1d, 1.42) * 0.22;

                    let companion = (1.0
                        - sstep(0.42, 1.02, h2((un + 0.13) / 0.046, (vn + 0.39) / 0.04)))
                        * 0.96;
                    let secondary = (1.0
                        - sstep(0.42, 1.02, h2((un - 0.33) / 0.064, (vn - 0.23) / 0.052)))
                        * 1.12;
                    let micro = (1.0
                        - sstep(0.40, 1.0, h2((un + 0.56) / 0.042, (vn - 0.06) / 0.036)))
                        * 0.52;
                    let r_ang = vn.atan2(un);
                    let rim_arc =
                        gauss(cd / cornea_r - 0.74, 0.038) * gauss(r_ang - 0.88, 0.38) * 0.34;
                    let love_spark = if prof.sparkle > 0.3 {
                        (1.0 - sstep(0.35, 1.0, h2((un + 0.34) / 0.048, (vn - 0.38) / 0.044)))
                            * prof.sparkle
                            * 0.62
                    } else {
                        0.0
                    };

                    let hi_tint = if secondary > 0.35 || rim_arc > 0.16 {
                        C_COOL_WHITE
                    } else if prof.sparkle > 0.4 {
                        C_WARM_WHITE
                    } else {
                        C_WHITE
                    };
                    let hi = (primary
                        + primary_halo
                        + companion
                        + secondary
                        + micro
                        + rim_arc
                        + love_spark)
                        * moist;
                    if hi > 0.01 {
                        mix_rgb(&mut out.rgb, hi_tint, clamp(hi, 0.0, 0.99));
                        if hi > 0.38 {
                            out.set_region(CellRegion::Catchlight);
                            out.lum = clamp(0.46 + hi * 0.58, 0.0, 1.0);
                            out.bg_factor = 0.24;
                            out.fg_boost = 1.24;
                        }
                    }
                }
            }

            // 5. Soft translucent wet lower tear meniscus (v3 exact)
            let pool = pose.tear_pool;
            let pool_focus = gauss(ap.t - 0.33, 0.24);
            let edge_fade = sstep(0.08, 0.24, ap.t) * (1.0 - sstep(0.76, 0.95, ap.t));
            let men_thick = 0.026 + pool * (0.032 + 0.052 * pool_focus);
            if out.region() != CellRegion::Catchlight && d_low < men_thick && edge_fade > 0.02 {
                let body_film = (1.0 - sstep(0.0, men_thick, d_low))
                    * edge_fade
                    * pool
                    * (0.16 + 0.24 * pool_focus);
                if body_film > 0.01 {
                    out.rgb[0] = lerp(out.rgb[0], 210.0, body_film * 0.55);
                    out.rgb[1] = lerp(out.rgb[1], 232.0, body_film * 0.60);
                    out.rgb[2] = lerp(out.rgb[2], 250.0, body_film * 0.68);
                }
                let crest_y = men_thick * if pool > 0.2 { 0.55 } else { 0.38 };
                let crest = gauss(d_low - crest_y, 0.011 + pool * 0.008)
                    * edge_fade
                    * (0.25 + 0.75 * pool_focus)
                    * (pose.moisture * 0.26 + pool * 0.44)
                    * refl;
                if crest > 0.08 {
                    mix_rgb(&mut out.rgb, C_COOL_WHITE, clamp(crest * 0.65, 0.0, 0.52));
                }
                if pool > 0.22 {
                    let spk1 =
                        gauss(h2((ap.t - 0.32) / 0.055, (d_low - crest_y) / 0.018), 1.0) * 0.78;
                    let spk2 = gauss(
                        h2((ap.t - 0.44) / 0.042, (d_low - crest_y * 0.85) / 0.014),
                        1.0,
                    ) * 0.62;
                    let spk3 = gauss(
                        h2((ap.t - 0.22) / 0.036, (d_low - crest_y * 0.9) / 0.013),
                        1.0,
                    ) * 0.56;
                    let shimmer = 0.78 + 0.22 * (pose.time * 2.2 + ap.t * 9.0).sin();
                    let spk = (spk1 + spk2 + spk3) * pool * shimmer * refl;
                    if spk > 0.14 {
                        mix_rgb(&mut out.rgb, C_WHITE, clamp(spk * 0.82, 0.0, 0.86));
                        out.set_region(CellRegion::Meniscus);
                        out.lum = clamp(0.45 + spk * 0.55, 0.3, 0.95);
                        out.bg_factor = 0.20;
                    }
                }
            }

            if d_low < 0.022 && ap.t > 0.12 && ap.t < 0.92 {
                let wl_a = (1.0 - sstep(0.0, 0.022, d_low)) * (PI_F * ap.t).sin() * 0.68;
                mix_rgb(&mut out.rgb, skin.waterline, wl_a);
                if wl_a > 0.38 && out.region() == CellRegion::Sclera {
                    out.set_region(CellRegion::Waterline);
                }
            }

            if d_edge < 0.026 {
                out.edge_mag = out.edge_mag.max(1.0 - d_edge / 0.026);
                let slope = if d_up < d_low {
                    ap.upper_slope
                } else {
                    ap.lower_slope
                };
                let nl = h2(slope, 1.0);
                out.norm_x = (if d_up < d_low { slope } else { -slope }) / nl;
                out.norm_y = (if d_up < d_low { -1.0 } else { 1.0 }) / nl;
            }
            out.lum = luma(out.rgb);
        } else {
            // Exact v3 Feminine sculpted periorbital skin, crease, blush, brow & waterline
            let d_up = ap.upper - y;
            let d_low = y - ap.lower;
            let is_upper_zone = if ap.in_range {
                y <= ap.upper
            } else {
                y <= ap.midline
            };

            let mut sh = 0.62 - vx * 0.10 - vy * 0.12 - v_rad * v_rad * 0.28;
            sh -= 0.12 * gauss(h2(vx * 1.05, (vy + 0.02) * 1.25), 0.68);
            let mut crease_amt = 0.0f32;
            let mut blush_amt = 0.0f32;

            let in_fade = sstep(0.0, 0.12, ap.t) * (1.0 - sstep(0.88, 1.0, ap.t));
            let ext_fade = sstep(-0.04, 0.14, ap.t) * (1.0 - sstep(0.86, 1.10, ap.t));
            let tc = clamp(ap.t, 0.0, 1.0);

            if in_fade > 0.002 {
                if y <= ap.upper && y >= ap.upper_crease {
                    let p = clamp(
                        (y - ap.upper_crease) / (ap.upper - ap.upper_crease).max(0.02),
                        0.0,
                        1.0,
                    );
                    let bulge = gauss(
                        h2((x - f[0] * 0.42) / 0.52, (p - 0.56 - f[1] * 0.24) / 0.56),
                        1.0,
                    );
                    sh += (0.20 * (PI_F * p).sin() + 0.14 * bulge - 0.08 * p * p) * in_fade;
                    blush_amt += 0.20 * (1.0 - p * 0.6) * sstep(0.18, 0.88, tc) * in_fade;
                } else if y >= ap.lower && y <= ap.lower_crease {
                    let p = clamp(
                        (y - ap.lower) / (ap.lower_crease - ap.lower).max(0.02),
                        0.0,
                        1.0,
                    );
                    sh += 0.14 * (PI_F * p).sin() * (PI_F * tc).sin() * in_fade;
                    blush_amt += 0.18 * (PI_F * p).sin() * sstep(0.28, 0.92, tc) * in_fade;
                }
            }

            if y < ap.upper_crease && ap.crease_env > 0.005 {
                let d_above = ap.upper_crease - y;
                let env = ap.crease_env * ext_fade;
                sh += 0.10 * gauss(d_above - 0.12, 0.16) * env;
                blush_amt += 0.28
                    * gauss(d_above - 0.04, 0.095)
                    * (0.35 + 0.65 * sstep(0.30, 0.96, tc))
                    * env;
            }

            if ap.sl > 0.02 && in_fade > 0.002 {
                let lc = gauss(y - ap.lower_crease, 0.052) * ap.sl.powf(1.35) * in_fade * 0.13;
                sh -= lc;
                crease_amt = crease_amt.max(lc * 0.72);
                blush_amt += lc * 0.55;
            }

            if ap.crease_env > 0.01 {
                let d_cr = y - ap.upper_crease;
                let env = ap.crease_env * ext_fade;
                let cr_core = gauss(d_cr, 0.011) * env * 0.58 * (0.35 + 0.65 * pose.lid);
                let cr_soft = gauss(d_cr + 0.008, 0.036) * env * 0.18 * (0.4 + 0.6 * pose.lid);
                sh -= cr_core * 0.26 + cr_soft;
                crease_amt = crease_amt.max(cr_core * 0.72 + cr_soft * 0.5);
                sh += gauss(d_cr - 0.02, 0.018) * env * 0.07 * pose.lid;
            }

            let inner_sh = gauss(
                h2(
                    (x - ap.left_x + 0.18) / 0.32,
                    (y - ap.midline + 0.02) / 0.28,
                ),
                1.0,
            );
            let outer_sh = gauss(
                h2(
                    (x - ap.right_x - 0.14) / 0.36,
                    (y - ap.midline + 0.02) / 0.24,
                ),
                1.0,
            );
            sh -= inner_sh * 0.18 + outer_sh * 0.18;
            blush_amt += (inner_sh * 0.22 + outer_sh * 0.34) * 1.2;
            sh += 0.14 * gauss(h2((vx + 0.10) / 0.58, (vy + 0.32) / 0.36), 1.0);

            let grain = (fbm2(x * 5.2 + 11.4, y * 5.2 + 6.8) - 0.5) * 0.018 * detail;
            sh = clamp(sh + grain, 0.04, 1.12);

            let mut rgb = if sh < 0.38 {
                let mut c = skin.deep;
                mix_rgb(&mut c, skin.shadow, sh / 0.38);
                c
            } else if sh < 0.78 {
                let mut c = skin.shadow;
                mix_rgb(&mut c, skin.base, (sh - 0.38) / 0.40);
                c
            } else {
                let mut c = skin.base;
                mix_rgb(&mut c, skin.light, clamp((sh - 0.78) / 0.35, 0.0, 1.0));
                c
            };

            mix_rgb(
                &mut rgb,
                skin.blush,
                clamp(
                    blush_amt + if is_love { 0.14 * outer_sh } else { 0.0 },
                    0.0,
                    0.52,
                ),
            );
            mix_rgb(&mut rgb, skin.crease, clamp(crease_amt * 0.68, 0.0, 0.85));
            if prof.flush_amp > 0.02 && !is_love {
                mix_rgb(
                    &mut rgb,
                    prof.flush_color,
                    prof.flush_amp * (0.08 + inner_sh * 0.12),
                );
            }

            out.set_region(if crease_amt > 0.42 {
                CellRegion::SkinCrease
            } else {
                CellRegion::Skin
            });
            out.dir_x = 1.0;
            out.dir_y = if is_upper_zone {
                ap.upper_slope
            } else {
                ap.lower_slope
            };
            out.bg_factor = 0.24 * frame_alpha;
            out.fg_boost = 1.06;

            // Soft feathered anime-realist brow (v3 exact)
            if params.brow_visible && params.brow_strength > 0.02 && ap.brow_env > 0.01 {
                let d_br = y - ap.brow_y;
                let bt = clamp(ap.t, 0.0, 1.18);
                let head_taper = 0.68 + 0.32 * sstep(-0.08, 0.24, ap.t);
                let tail_taper = 1.0 - 0.68 * sstep(0.56, 1.12, bt);
                let b_thick = 0.038 * head_taper * tail_taper;
                let abs_b = if d_br > 0.0 {
                    d_br / (b_thick * 0.85).max(0.008)
                } else {
                    -d_br / (b_thick * 1.28).max(0.008)
                };
                let slope_k = lerp(2.6, 5.4, sstep(0.0, 0.55, bt));
                let hair_noise = fbm2(x * 16.5 + y * slope_k * 4.2 + 3.1, y * 14.0 - x * 2.4 + 7.7);
                let b_core = 1.0 - sstep(0.32, 1.28 + (hair_noise - 0.5) * 0.35, abs_b);
                let b_shape = b_core * ap.brow_env * params.brow_strength;
                if b_shape > 0.012 {
                    let med_soft = 0.58 + 0.42 * sstep(-0.04, 0.34, ap.t);
                    let b_a = clamp(
                        b_shape * med_soft * (0.8 + 0.28 * hair_noise) * 0.42,
                        0.0,
                        0.82,
                    );
                    let b_col = [
                        lerp(skin.crease[0], skin.lash[0], 0.42),
                        lerp(skin.crease[1], skin.lash[1], 0.40),
                        lerp(skin.crease[2], skin.lash[2], 0.38),
                    ];
                    mix_rgb(&mut rgb, b_col, b_a);
                    if b_a > 0.32 {
                        out.set_region(CellRegion::Brow);
                        out.dir_x = 0.94;
                        out.dir_y = lerp(-0.32, 0.14, sstep(0.0, 0.6, bt));
                    }
                }
            }

            if ap.in_range
                && (0.0..0.024).contains(&d_low)
                && ap.t > 0.08
                && ap.t < 0.94
                && pose.lid > 0.2
            {
                let wl = (1.0 - sstep(0.0, 0.024, d_low)) * (PI_F * ap.t).sin() * 0.72 * pose.lid;
                mix_rgb(&mut rgb, skin.waterline, wl);
            }

            if ap.in_range && (0.01..0.055).contains(&d_low) && pose.lid > 0.15 {
                let l_env = sstep(0.32, 0.96, ap.t) * (1.0 - sstep(0.95, 1.0, ap.t));
                let l_line =
                    gauss(d_low - 0.022, 0.011) * l_env * 0.58 * params.eyeliner_weight * pose.lid;
                mix_rgb(&mut rgb, skin.lash, clamp(l_line, 0.0, 0.78));
                if l_line > 0.36 {
                    out.set_region(CellRegion::LashLine);
                    out.dir_x = 1.0;
                    out.dir_y = ap.lower_slope;
                }
            }

            if ap.in_range && pose.lid <= 0.15 && d_up.abs() < 0.036 {
                let seam = gauss(d_up, 0.016)
                    * (1.0 - pose.lid / 0.15)
                    * (PI_F * ap.t).sin().max(0.0).powf(0.38);
                mix_rgb(&mut rgb, skin.lash, clamp(seam * 0.92, 0.0, 0.96));
                if seam > 0.40 {
                    out.set_region(CellRegion::LashLine);
                    out.dir_x = 1.0;
                    out.dir_y = ap.upper_slope;
                }
            }

            out.rgb = [
                lerp(fc.void_bg[0], rgb[0], frame_alpha),
                lerp(fc.void_bg[1], rgb[1], frame_alpha),
                lerp(fc.void_bg[2], rgb[2], frame_alpha),
            ];
            out.lum = luma(out.rgb);
        }

        // Bold calligraphic analytic upper lash line & upturned wing (v3 exact)
        let ew = clamp(params.eyeliner_weight, 0.15, 1.6);
        let wing_max = 1.11;
        if ew > 0.16 && ap.t > 0.005 && ap.t < wing_max {
            let (line_y, line_slope, thick) = if ap.in_range {
                let med_in = sstep(0.0, 0.2, ap.t);
                let peak_arch =
                    0.52 + 0.68 * sstep(0.18, 0.80, ap.t) * (1.0 - 0.08 * sstep(0.92, 1.0, ap.t));
                (ap.upper, ap.upper_slope, 0.05 * ew * med_in * peak_arch)
            } else {
                let wu = (ap.t - 1.0) / (wing_max - 1.0);
                let flick = -0.068 * wu * wu.powf(0.22);
                (ap.upper + flick, -0.34, 0.052 * ew * (1.0 - wu).powf(1.42))
            };
            let d_line = (y - (line_y - thick * 0.26)).abs();
            let corr_thick = thick * (1.0 + line_slope * line_slope * 0.35).sqrt();
            let soft = if is_pixel {
                (aa * 1.4).max(corr_thick * 0.28)
            } else {
                corr_thick * 0.45
            };
            let liner_a = 1.0 - sstep(corr_thick * 0.46, corr_thick * 0.46 + soft, d_line);
            if liner_a > 0.01 {
                let a = liner_a * frame_alpha * 0.96;
                mix_rgb(&mut out.rgb, skin.lash, a);
                if y < line_y - corr_thick * 0.2 && liner_a > 0.55 && liner_a < 0.92 {
                    out.rgb[0] += 18.0 * frame_alpha;
                    out.rgb[1] += 16.0 * frame_alpha;
                    out.rgb[2] += 24.0 * frame_alpha;
                }
                if a > 0.42 {
                    out.set_region(CellRegion::LashLine);
                    out.edge_mag = out.edge_mag.max(a);
                    out.dir_x = 1.0;
                    out.dir_y = line_slope;
                    out.contrast = a;
                    out.lum = luma(out.rgb);
                    out.bg_factor = 0.08;
                    out.fg_boost = 1.0;
                }
            }
        }

        if ap.t > -0.035 && ap.t < 0.04 {
            let d_hook = h2((ap.t + 0.004) / 0.028, (y - ap.midline - 0.012) / 0.012);
            let h_a = (1.0 - sstep(0.35, 1.0, d_hook)) * 0.48 * frame_alpha;
            if h_a > 0.02 {
                mix_rgb(&mut out.rgb, skin.lash, h_a);
            }
        }
    }

    // Composite curved anti-aliased eyelashes
    let lcov = fc.strand_cov[s_idx];
    let kind = fc.strand_kind[s_idx];
    if lcov > 0.04 && (kind == 3 || kind == 4) {
        let a = clamp(lcov, 0.0, 1.0) * clamp(frame_alpha * 1.45, 0.0, 1.0);
        let lash_col = if kind == 4 {
            [
                lerp(skin.lash[0], skin.crease[0], 0.36),
                lerp(skin.lash[1], skin.crease[1], 0.36),
                lerp(skin.lash[2], skin.crease[2], 0.36),
            ]
        } else {
            skin.lash
        };
        mix_rgb(&mut out.rgb, lash_col, a * 0.94);
        out.is_body = true;
        out.alpha = out.alpha.max(a);
        if a > 0.28 && out.region() != CellRegion::Catchlight {
            out.set_region(CellRegion::Lash);
            out.dir_x = fc.strand_dx[s_idx];
            out.dir_y = fc.strand_dy[s_idx];
            out.contrast = a;
            out.lum = luma(out.rgb);
            out.bg_factor = 0.08;
        }
    }

    if !fc.tears.is_empty() {
        apply_tears(x, y, out, fc);
    }
}

// ===========================================================================
// 3. ENTITY — Preserved Gemini Carbon organic specimen shader
// ===========================================================================

pub fn shade_entity(
    x: f32,
    y: f32,
    s_idx: usize,
    ap: &ApertureSlice,
    fc: &FrameCtx<'_>,
    out: &mut SampleOut,
) {
    out.reset(fc.void_bg);
    out.premixed_void = true;
    let pose = fc.pose;
    let prof = &pose.profile;
    let params = fc.params;
    let iris = fc.iris;
    let org = fc.org;
    let f = fc.f;
    let r_ax = fc.r_ax;
    let d_ax = fc.d_ax;
    let refl = fc.refl;
    let detail = fc.detail;
    let reactions = &fc.config.pupil_reactions;

    let mut rgb: Rgb;
    let in_eye = ap.in_range && pose.lid > 0.025 && y > ap.upper && y < ap.lower;

    if in_eye {
        out.is_body = true;
        out.alpha = 1.0;
        let d_up = y - ap.upper;
        let d_low = ap.lower - y;
        let d_edge = d_up.min(d_low);

        let nx = clamp(x / 1.18, -0.98, 0.98);
        let ny = clamp(y / 1.02, -0.98, 0.98);
        let nz = (1.0 - nx * nx * 0.68 - ny * ny * 0.58).max(0.08).sqrt();
        let diff = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]).max(0.0);

        let mut sh = 0.56 + 0.38 * diff
            - 0.58 * (-d_up / 0.18).exp()
            - 0.28 * (-d_low / 0.11).exp()
            - 0.36 * sstep(0.58, 1.16, x.abs());
        sh += 0.06 * gauss(y - 0.18, 0.28);
        let scl = clamp(sh, 0.14, 0.94);
        rgb = [
            org.sclera[0] * scl,
            org.sclera[1] * scl,
            org.sclera[2] * scl,
        ];
        mix_rgb(
            &mut rgb,
            org.sclera_shadow,
            clamp((0.85 - scl) * 0.68, 0.0, 0.72),
        );
        let corner_t = sstep(0.58, 1.12, x.abs()) * (0.36 + prof.vein_flush * 0.35);
        mix_rgb(&mut rgb, org.sulcus, clamp(corner_t * 0.6, 0.0, 0.65));
        mix_rgb(
            &mut rgb,
            org.vein,
            clamp(corner_t * 0.35 + prof.vein_flush * 0.18, 0.0, 0.52),
        );
        if prof.sclera_flush > 0.005 {
            mix_rgb(
                &mut rgb,
                prof.flush_color,
                prof.sclera_flush * (0.2 + corner_t * 0.3),
            );
        }

        out.set_region(CellRegion::Sclera);
        out.bg_factor = 0.24;
        out.fg_boost = 1.08;
        out.lum = luma(rgb);

        if d_edge < fc.edge_band * 0.9 {
            out.edge_mag = 1.0 - d_edge / (fc.edge_band * 0.9);
            let slope = if d_up < d_low {
                ap.upper_slope
            } else {
                ap.lower_slope
            };
            let nl = h2(slope, 1.0);
            out.norm_x = (if d_up < d_low { slope } else { -slope }) / nl;
            out.norm_y = (if d_up < d_low { -1.0 } else { 1.0 }) / nl;
        }

        let vcov = fc.vein_cov[s_idx];
        if vcov > 0.18 {
            let va = clamp((vcov - 0.12) * (0.28 + prof.vein_flush * 0.72), 0.0, 0.92);
            mix_rgb(&mut rgb, org.vein, va * 0.58);
            if prof.sclera_flush > 0.05 {
                mix_rgb(&mut rgb, prof.flush_color, prof.sclera_flush * va * 0.24);
            }
            if va > 0.30 {
                out.set_region(CellRegion::Vein);
                out.dir_x = fc.vein_dx[s_idx];
                out.dir_y = fc.vein_dy[s_idx];
                out.contrast = va;
                out.lum = clamp(out.lum * 0.72 + 0.14, 0.18, 0.78);
                out.fg_boost = 1.12;
            }
        }

        // Recessed 3D biological iris + pupil
        let iris_r = crate::anatomy::IRIS_R_ENTITY * params.iris_size;
        let fz = f[2].max(0.24);
        let z = (IRIS_D_ENTITY - f[0] * x - f[1] * y) / fz;
        let px = x - f[0] * IRIS_D_ENTITY;
        let py = y - f[1] * IRIS_D_ENTITY;
        let pz = z - f[2] * IRIS_D_ENTITY;
        let ia = px * r_ax[0] + py * r_ax[1] + pz * r_ax[2];
        let ib = (px * d_ax[0] + py * d_ax[1] + pz * d_ax[2]) / params.iris_oval.max(0.8);
        let rr = h2(ia, ib);
        let rn = rr / iris_r;

        if (0.98..1.16).contains(&rn) {
            let k = 1.0 - 0.34 * gauss(rn - 1.03, 0.055);
            rgb[0] *= k;
            rgb[1] *= k;
            rgb[2] *= k;
        }

        if rn < 1.045 {
            let s_rgb = rgb;
            let i_theta = ib.atan2(ia);
            let un = ia / iris_r;
            let vn = ib / iris_r;
            let ps = pupil_field(
                un,
                vn,
                i_theta,
                pose.pupil,
                prof,
                pose.time,
                AnatomyId::Entity,
                params.pupil_mode,
                reactions,
            );
            let lid_sh = clamp(
                1.0 - 0.56 * (-d_up / 0.18).exp() - 0.16 * (-d_low / 0.08).exp(),
                0.22,
                1.0,
            );

            if ps.pf < 1.0 {
                let mut p_rgb = C_PUPIL;
                let tap = gauss(
                    h2(
                        un - (0.06 - pose.yaw * 0.25),
                        vn - (0.14 - pose.pitch * 0.25),
                    ),
                    0.36,
                ) * prof.tapetum_amp
                    * lid_sh;
                let tap_rim = gauss(ps.pf - 0.82, 0.16) * prof.tapetum_amp * 0.42 * lid_sh;
                mix_rgb(
                    &mut p_rgb,
                    prof.tapetum_color,
                    clamp((tap + tap_rim) * 0.62, 0.0, 0.72),
                );
                if ps.heart_w > 0.005 {
                    p_rgb = shade_heart_pupil_fill(p_rgb, un, vn, &ps, reactions, lid_sh);
                    rgb = p_rgb;
                    out.set_region(if ps.heart_w > 0.35 {
                        CellRegion::HeartPupil
                    } else {
                        CellRegion::Pupil
                    });
                    out.bg_factor = 0.5;
                    out.lum = luma(rgb);
                } else if ps.pf > 0.86 {
                    let rk = (ps.pf - 0.86) / 0.14;
                    mix_rgb(&mut p_rgb, C_RUFF, rk * 0.55);
                    mix_rgb(&mut p_rgb, iris.centre, rk * 0.22 * lid_sh);
                    rgb = p_rgb;
                    out.set_region(CellRegion::PupilRim);
                    out.edge_mag = out.edge_mag.max(rk * 0.78);
                    out.norm_x = -i_theta.cos();
                    out.norm_y = -i_theta.sin();
                    out.lum = clamp(0.14 + rk * 0.34 * lid_sh, 0.08, 0.56);
                } else {
                    rgb = p_rgb;
                    out.set_region(CellRegion::Pupil);
                    out.lum = clamp((tap + tap_rim) * 0.58, 0.0, 0.45);
                }
                out.bg_factor = if ps.heart_w > 0.35 { 0.5 } else { 0.0 };
                out.fg_boost = 1.15;
            } else {
                let d_in = ps.pf - 1.0;
                let d_out = (1.0 - rn).max(0.001);
                let tr = clamp(d_in / (d_in + d_out * 0.85), 0.0, 1.0);
                let ca = if rr > 1e-5 { ia / rr } else { 1.0 };
                let sa = if rr > 1e-5 { ib / rr } else { 0.0 };
                let rt = lerp(0.28, 1.0, tr);
                let (crypt_a, fleck_a) = fc.assets.sample_iris_lut(ca * rt, sa * rt);

                let twist = prof.iris_twist * (1.0 - tr * 0.65);
                let wob = 0.055 * (i_theta * 5.0 + tr * 5.2 + twist * 2.0).sin()
                    + 0.032 * (i_theta * 11.0 - tr * 7.8).sin()
                    + 0.016 * (i_theta * 21.0 + tr * 11.0).sin();
                let th = i_theta + twist + wob * (1.0 - tr * 0.4);

                rgb = iris.centre;
                mix_rgb(&mut rgb, iris.base, sstep(0.08, 0.56, tr));
                mix_rgb(&mut rgb, iris.deep, sstep(0.68, 1.0, tr) * 0.58);

                let f1 = (th * 64.0 + 3.2 * (i_theta * 9.0 + tr * 8.5).sin()).sin();
                let f2 = (th * 30.0 - 2.6 * (i_theta * 7.0 - tr * 6.4).sin()
                    + 1.4 * (tr * 22.0).sin())
                .sin();
                let f3 = (th * 13.0 + 2.9 * (i_theta * 5.0 + 1.2).sin() - tr * 5.2).sin();
                let fibre = (f1 * 0.36 + f2 * 0.40 + f3 * 0.24) * clamp(detail, 0.35, 1.5);
                let pulse = if prof.iris_pulse_amp > 0.01 {
                    (pose.pulse_phase - tr * 14.0 + (i_theta * 4.0).sin() * 0.9).sin()
                        * prof.iris_pulse_amp
                } else {
                    0.0
                };

                if fibre + pulse * 0.45 > 0.0 {
                    mix_rgb(
                        &mut rgb,
                        iris.light,
                        clamp((fibre + pulse * 0.45) * (0.48 + 0.42 * tr), 0.0, 0.92),
                    );
                } else {
                    mix_rgb(
                        &mut rgb,
                        iris.deep,
                        clamp(-(fibre + pulse * 0.45) * 0.72, 0.0, 0.85),
                    );
                }
                let spoke = (i_theta * 8.0 + 2.0 * (i_theta * 3.0 + 0.9).sin() + twist).sin();
                if spoke > 0.42 {
                    mix_rgb(&mut rgb, iris.light, (spoke - 0.42) * 0.62 * tr);
                }

                let col_r = 0.38
                    + 0.048 * (i_theta * 19.0 + 1.7 * (i_theta * 6.0).sin()).sin()
                    + 0.02 * (i_theta * 43.0).sin();
                let col_bump = gauss(tr - col_r, 0.042);
                let lit_side = 0.58 + 0.42 * clamp(-(ca + sa) * 0.72, -1.0, 1.0);
                mix_rgb(&mut rgb, iris.light, col_bump * 0.52 * lit_side);
                mix_rgb(&mut rgb, iris.deep, gauss(tr - col_r - 0.068, 0.048) * 0.55);
                if tr < col_r {
                    mix_rgb(&mut rgb, iris.centre, 0.38 * (1.0 - tr / col_r.max(0.05)));
                }
                mix_rgb(&mut rgb, iris.deep, gauss(tr, 0.065) * 0.72);

                let mut furrow = 0.0f32;
                for ring in [0.64f32, 0.77, 0.88] {
                    furrow += gauss(
                        tr - ring - 0.014 * (i_theta * 11.0 + ring * 19.0).sin(),
                        0.015,
                    ) * (0.32 + 0.68 * (i_theta * 5.0 + ring * 9.0).sin().max(0.0));
                }
                mix_rgb(&mut rgb, iris.deep, clamp(furrow, 0.0, 1.0) * 0.48 * detail);
                mix_rgb(&mut rgb, iris.crypt, crypt_a * 0.92 * detail);
                mix_rgb(&mut rgb, iris.fleck, fleck_a * 0.90 * detail);
                mix_rgb(
                    &mut rgb,
                    prof.flush_color,
                    prof.flush_amp * (0.28 + 0.24 * fibre.max(0.0) + 0.22 * pulse.max(0.0)),
                );
                apply_heart_iris_halo(&mut rgb, &ps, reactions);

                let caustic_dir = clamp(ca * 0.65 + sa * 0.76, 0.0, 1.0);
                let caustic = caustic_dir.powf(2.2)
                    * gauss(tr - 0.54, 0.34)
                    * prof.iris_caustic
                    * params.iris_glow
                    * 0.56;
                if caustic > 0.01 {
                    rgb[0] += (iris.fleck[0] * 0.72 + prof.flush_color[0] * 0.28) * caustic;
                    rgb[1] += (iris.fleck[1] * 0.72 + prof.flush_color[1] * 0.28) * caustic;
                    rgb[2] += (iris.fleck[2] * 0.72 + prof.flush_color[2] * 0.28) * caustic;
                }

                let lim = sstep(0.84, 0.995, rn + 0.018 * (i_theta * 15.0 + 2.0).sin());
                mix_rgb(&mut rgb, iris.limbus, lim * 0.92);
                let bowl = (0.98 + 0.2 * clamp(-(ca + sa) * 0.65, -1.0, 1.0)) * lid_sh;
                rgb[0] *= bowl;
                rgb[1] *= bowl;
                rgb[2] *= bowl;

                let (st, ct) = twist.sin_cos();
                let rad_a = ia * ct - ib * st;
                let rad_b = ia * st + ib * ct;
                out.dir_x = r_ax[0] * rad_a + d_ax[0] * rad_b;
                out.dir_y = r_ax[1] * rad_a + d_ax[1] * rad_b;
                out.contrast = fibre.abs() * 0.68 + pulse.max(0.0) * 0.32;
                out.lum = luma(rgb);

                if lim > 0.58 {
                    out.set_region(CellRegion::Limbus);
                    if rn > 0.935 && rn < 1.01 {
                        out.edge_mag = out.edge_mag.max(lim);
                    }
                    out.norm_x = ca;
                    out.norm_y = sa;
                    out.bg_factor = 0.22;
                } else if crypt_a > 0.46 {
                    out.set_region(CellRegion::Crypt);
                    out.bg_factor = 0.14;
                } else if fleck_a > 0.48 {
                    out.set_region(CellRegion::Fleck);
                    out.lum = clamp(out.lum + 0.24, 0.0, 1.0);
                    out.bg_factor = 0.28;
                } else if col_bump > 0.66 {
                    out.set_region(CellRegion::Collarette);
                    out.lum = clamp(out.lum + 0.14, 0.0, 1.0);
                    out.bg_factor = 0.32;
                } else {
                    out.set_region(CellRegion::Iris);
                    out.bg_factor = 0.34;
                }
                out.fg_boost = 1.28;
            }

            if rn > 0.985 {
                let edge = 1.0 - sstep(0.985, 1.045, rn);
                rgb[0] = lerp(s_rgb[0], rgb[0], edge);
                rgb[1] = lerp(s_rgb[1], rgb[1], edge);
                rgb[2] = lerp(s_rgb[2], rgb[2], edge);
                if edge < 0.42 {
                    out.set_region(CellRegion::Limbus);
                    out.bg_factor = 0.24;
                }
            }
        }

        // Entity dual-mullion corneal catchlights
        let ccx = f[0] * 0.46;
        let ccy = f[1] * 0.46;
        let rc = 0.64;
        let cdx = x - ccx;
        let cdy = y - ccy;
        let cd = h2(cdx, cdy);
        if cd < rc {
            let cz = (rc * rc - cd * cd).sqrt();
            let w = 1.0 - sstep(0.76, 0.98, cd / rc);
            let nx_c = cdx / rc;
            let ny_c = cdy / rc;
            let nz_c = cz / rc;
            let moist = (0.78 + pose.moisture * 0.3) * refl;
            let spec_dot = (nx_c * HALF[0] + ny_c * HALF[1] + nz_c * HALF[2]).max(0.0);
            let core = spec_dot.powf(280.0) * 1.45 * w;
            let halo = spec_dot.powf(36.0) * 0.14 * w;
            let rxr = 2.0 * nz_c * nx_c;
            let ryr = 2.0 * nz_c * ny_c;
            let wx = 1.0 - sstep(0.08, 0.145, (rxr + 0.54).abs());
            let wy = 1.0 - sstep(0.13, 0.21, (ryr + 0.46).abs());
            let mullion = if (rxr + 0.54).abs() < 0.015 || (ryr + 0.46).abs() < 0.013 {
                0.35
            } else {
                1.0
            };
            let win = wx * wy * mullion * 0.62 * w;
            let pin = (nx_c * 0.56 + ny_c * 0.52 + nz_c * 0.64)
                .max(0.0)
                .powf(210.0)
                * 0.9
                * w;
            if pin > 0.08 {
                mix_rgb(&mut rgb, C_FILL, clamp(pin * 0.72, 0.0, 0.68));
            }
            let hi = (core + halo + win + pin * 0.72) * moist;
            if hi > 0.05 {
                mix_rgb(
                    &mut rgb,
                    if prof.sparkle > 0.3 {
                        C_WARM_WHITE
                    } else {
                        C_WHITE
                    },
                    clamp(hi, 0.0, 0.98),
                );
                if hi > 0.32 {
                    out.set_region(CellRegion::Catchlight);
                    out.lum = clamp(0.38 + hi * 0.7, 0.0, 1.0);
                    out.bg_factor = 0.14;
                    out.fg_boost = 1.18;
                }
            }
        }

        // Meniscus
        if out.region() != CellRegion::Catchlight && d_low < 0.045 + pose.tear_pool * 0.068 {
            let mut tear = gauss(d_low - 0.012, 0.011)
                * (0.22 + 0.78 * gauss(x + 0.04, 0.76))
                * pose.moisture
                * refl;
            if pose.tear_pool > 0.05 {
                let swell = gauss(ap.t - 0.46, 0.22) * pose.tear_pool;
                tear = tear.max((1.0 - sstep(0.0, 0.03 + swell * 0.05, d_low)) * swell * 1.25);
            }
            if tear > 0.36 {
                mix_rgb(&mut rgb, C_WHITE, clamp((tear - 0.28) * 0.88, 0.0, 0.88));
                out.set_region(CellRegion::Meniscus);
                out.lum = clamp(tear * 0.68, 0.26, 0.94);
                out.bg_factor = 0.24;
            }
        }
        out.rgb = rgb;
    } else {
        // Entity pleated organic mantle + cilia + filaments + spores
        let rad = h2(x, y);
        let theta = y.atan2(x);
        let outer_r = if rad < 2.35 {
            sample_mantle_r(fc.mantle_lut, theta)
        } else {
            1.0
        };
        let u_body = rad / outer_r;

        if u_body > 1.015 {
            let scov = fc.strand_cov[s_idx];
            if scov > 0.10 {
                let is_cilium = fc.strand_kind[s_idx] == 1;
                let a = clamp(scov, 0.0, 1.0);
                let fade = clamp(1.0 - (u_body - 1.0) * 1.15, 0.22, 1.0);
                rgb = org.cilia;
                mix_rgb(&mut rgb, org.ridge, 0.26);
                mix_rgb(
                    &mut rgb,
                    prof.flush_color,
                    prof.flush_amp * if is_cilium { 0.42 } else { 0.30 },
                );
                let vis = (0.48 + 0.78 * a) * fade * if is_cilium { 1.02 } else { 0.92 };
                let alpha = clamp(a * fade, 0.0, 1.0);
                out.rgb = [
                    lerp(fc.void_bg[0], rgb[0] * vis, alpha),
                    lerp(fc.void_bg[1], rgb[1] * vis, alpha),
                    lerp(fc.void_bg[2], rgb[2] * vis, alpha),
                ];
                out.set_region(if is_cilium {
                    CellRegion::Cilia
                } else {
                    CellRegion::Filament
                });
                out.lum = clamp(a * fade * if is_cilium { 0.78 } else { 0.62 }, 0.12, 0.92);
                out.dir_x = fc.strand_dx[s_idx];
                out.dir_y = fc.strand_dy[s_idx];
                out.alpha = alpha;
                out.fg_boost = 1.05;
            } else {
                let sp = fc.spore_cov[s_idx];
                if sp > 0.16 {
                    let sv = (0.42 + sp * 0.58) * 0.72;
                    let a = sp * 0.58;
                    out.rgb = [
                        lerp(
                            fc.void_bg[0],
                            lerp(
                                org.cilia[0],
                                prof.flush_color[0],
                                prof.flush_amp * 0.35 + 0.12,
                            ) * sv,
                            a,
                        ),
                        lerp(
                            fc.void_bg[1],
                            lerp(
                                org.cilia[1],
                                prof.flush_color[1],
                                prof.flush_amp * 0.35 + 0.12,
                            ) * sv,
                            a,
                        ),
                        lerp(
                            fc.void_bg[2],
                            lerp(
                                org.cilia[2],
                                prof.flush_color[2],
                                prof.flush_amp * 0.35 + 0.12,
                            ) * sv,
                            a,
                        ),
                    ];
                    out.set_region(CellRegion::Spore);
                    out.lum = sp * 0.62;
                    out.alpha = a;
                }
            }
        } else {
            let edge_alpha = 1.0 - sstep(0.93, 1.025, u_body);
            if edge_alpha > 0.01 {
                out.is_body = true;
                out.alpha = edge_alpha;
                let (sa, ca) = theta.sin_cos();
                let d_up = ap.upper - y;
                let d_low = y - ap.lower;
                let tension = clamp(prof.hood_tension * params.hood_depth, 0.0, 1.4);
                let dome = clamp(u_body, 0.0, 1.0);
                let mut nx = ca * dome * 0.88;
                let mut ny = sa * dome * 0.88;
                let mut nz = (1.0 - nx * nx - ny * ny).max(0.08).sqrt();

                let pleat_warp = fbm2(x * 2.6 + 5.1, y * 2.6 + 11.3) * 1.4;
                let pleat = (theta * 30.0 + pleat_warp).sin();
                let pleat2 = (theta * 15.0 - pleat_warp * 0.7 + 1.4).sin();
                let pleat_mask = sstep(0.42, 0.74, u_body) * (1.0 - sstep(0.88, 1.0, u_body));
                let pleat_amp = (0.14 + tension * 0.24) * pleat_mask * clamp(detail, 0.4, 1.5);

                let outer_crest = gauss(u_body - 0.84, 0.075);
                let mid_sulcus = gauss(u_body - 0.71, 0.055);
                let inner_crest = if ap.in_range {
                    gauss(y - ap.upper_crease, 0.048) * ap.su
                        + gauss(y - ap.lower_crease, 0.048) * ap.sl
                } else {
                    0.0
                };
                let crease_groove = if ap.in_range {
                    gauss(y - ap.upper_crease, 0.022)
                        * clamp(ap.su * 1.5, 0.0, 1.0)
                        * (0.45 + 0.55 * pose.lid)
                        + gauss(y - ap.lower_crease, 0.024)
                            * clamp(ap.sl * 1.5, 0.0, 1.0)
                            * (0.45 + 0.55 * pose.lid)
                } else {
                    0.0
                };

                let d_pleat = (theta * 30.0 + pleat_warp).cos() * pleat_amp * 1.1;
                nx += -sa * d_pleat + ca * (outer_crest * 0.28 - mid_sulcus * 0.26);
                ny += ca * d_pleat + sa * (outer_crest * 0.28 - mid_sulcus * 0.26);
                let nl = (nx * nx + ny * ny + nz * nz).sqrt().max(1e-5);
                nx /= nl;
                ny /= nl;
                nz /= nl;

                let key = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]).max(0.0);
                let rim = (1.0 - nz).max(0.0).powf(1.8)
                    * (0.38 + 0.62 * (nx * RIM[0] + ny * RIM[1] + nz * RIM[2]).max(0.0));
                let sd = (nx * HALF[0] + ny * HALF[1] + nz * HALF[2]).max(0.0);
                let s2 = sd * sd;
                let s4 = s2 * s2;
                let spec = s4 * s4 * s4 * (0.24 + pose.moisture * 0.14) * refl;

                let mut sh = 0.26
                    + 0.62 * key
                    + rim * 0.56
                    + (pleat * 0.65 + pleat2 * 0.35) * pleat_amp * 0.72
                    + outer_crest * 0.16
                    - mid_sulcus * 0.20
                    - inner_crest * 0.09
                    - crease_groove * 0.30;

                let mut hood_mask = 0.0f32;
                if ap.in_range && y <= ap.upper && y >= ap.upper_crease {
                    let p = clamp(
                        (y - ap.upper_crease) / (ap.upper - ap.upper_crease).max(0.03),
                        0.0,
                        1.0,
                    );
                    hood_mask = clamp(ap.su * 1.9, 0.0, 1.0);
                    let bulge = gauss(
                        h2((x - f[0] * 0.46) / 0.62, (p - 0.52 - f[1] * 0.3) / 0.62),
                        1.0,
                    );
                    sh += hood_mask
                        * (-0.08 + 0.18 * (PI_F * p).sin() - 0.20 * p * p * p + 0.14 * bulge);
                } else if ap.in_range && y >= ap.lower && y <= ap.lower_crease {
                    let p = clamp(
                        (y - ap.lower) / (ap.lower_crease - ap.lower).max(0.03),
                        0.0,
                        1.0,
                    );
                    hood_mask = clamp(ap.sl * 1.9, 0.0, 1.0);
                    sh += hood_mask * (0.14 * (PI_F * clamp(p * 1.12, 0.0, 1.0)).sin() - 0.12 * p);
                }

                let cleft = gauss(
                    h2((x - ap.left_x + 0.1) / 0.24, (y - ap.midline) / 0.065),
                    1.0,
                )
                .max(gauss(
                    h2((x - ap.right_x - 0.1) / 0.24, (y - ap.midline) / 0.065),
                    1.0,
                ));
                sh -= cleft * 0.42;
                sh *= 0.42 + 0.58 * (1.0 - sstep(0.84, 1.01, u_body));
                sh += (fbm2(x * 4.2 + 19.3, y * 4.2 + 7.7) - 0.5) * 0.14 * detail;
                sh = clamp(sh, 0.0, 1.25);

                if sh < 0.42 {
                    rgb = org.deep;
                    mix_rgb(&mut rgb, org.shadow, sh / 0.42);
                } else if sh < 0.78 {
                    rgb = org.shadow;
                    mix_rgb(&mut rgb, org.base, (sh - 0.42) / 0.36);
                } else {
                    rgb = org.base;
                    mix_rgb(&mut rgb, org.light, clamp((sh - 0.78) / 0.36, 0.0, 1.0));
                }

                let chroma_wave = fbm2(x * 3.1 - pose.time * 0.12, y * 3.1 + pose.time * 0.08);
                if chroma_wave > 0.48 {
                    let cm = (chroma_wave - 0.48) * 1.65;
                    mix_rgb(&mut rgb, org.chroma, clamp(cm * 0.48, 0.0, 0.55));
                    mix_rgb(
                        &mut rgb,
                        prof.flush_color,
                        clamp(cm * prof.flush_amp * 0.62, 0.0, 0.68),
                    );
                }
                mix_rgb(
                    &mut rgb,
                    prof.flush_color,
                    prof.flush_amp * (0.14 + outer_crest * 0.18 + hood_mask * 0.12),
                );
                mix_rgb(
                    &mut rgb,
                    org.sulcus,
                    clamp(
                        mid_sulcus * 0.48 + crease_groove * 0.62 + cleft * 0.72,
                        0.0,
                        0.85,
                    ),
                );

                let mut pap_hit = 0.0f32;
                if u_body > 0.6 && u_body < 0.96 {
                    for (k, pa) in fc.assets.papillae.iter().enumerate() {
                        let dx = x - fc.papilla_x[k];
                        let dy = y - fc.papilla_y[k];
                        if dx.abs() > pa.r * 1.4 || dy.abs() > pa.r * 1.4 {
                            continue;
                        }
                        let pd = h2(dx, dy) / pa.r;
                        if pd < 1.2 {
                            pap_hit = pap_hit.max((1.0 - sstep(0.2, 1.15, pd)) * pa.bright);
                        }
                    }
                }
                if pap_hit > 0.08 {
                    mix_rgb(&mut rgb, org.ridge, pap_hit * 0.62);
                    mix_rgb(&mut rgb, prof.flush_color, pap_hit * prof.flush_amp * 0.42);
                }
                if spec > 0.05 {
                    mix_rgb(
                        &mut rgb,
                        org.ridge,
                        clamp(
                            spec * (0.65 + outer_crest * 0.6 + hood_mask * 0.45),
                            0.0,
                            0.92,
                        ),
                    );
                }
                if rim > 0.18 {
                    mix_rgb(&mut rgb, org.ridge, clamp((rim - 0.18) * 0.55, 0.0, 0.5));
                }

                let mut is_margin = false;
                if ap.in_range {
                    let on_up = d_up >= -0.008 && d_up < fc.edge_band * 1.45;
                    let on_low = d_low >= -0.008 && d_low < fc.edge_band * 1.45;
                    if on_up || on_low {
                        let d = if on_up { d_up.max(0.0) } else { d_low.max(0.0) };
                        let env_s = if on_up { ap.su } else { ap.sl };
                        mix_rgb(
                            &mut rgb,
                            org.deep,
                            gauss(d - 0.008, 0.024) * clamp(env_s * 2.6, 0.22, 1.0) * 0.78,
                        );
                        mix_rgb(&mut rgb, org.ridge, gauss(d - 0.038, 0.018) * env_s * 0.45);
                        if d < fc.edge_band * 0.95 {
                            is_margin = true;
                            out.edge_mag = out.edge_mag.max(1.0 - d / (fc.edge_band * 0.95));
                            let slope = if on_up {
                                ap.upper_slope
                            } else {
                                ap.lower_slope
                            };
                            let sl = h2(slope, 1.0);
                            out.norm_x = (if on_up { slope } else { -slope }) / sl;
                            out.norm_y = (if on_up { -1.0 } else { 1.0 }) / sl;
                        }
                    }
                }
                let rim_band = (fc.cell_world_y * 0.85).max(0.024);
                let d_out_rim = (outer_r - rad).abs();
                if d_out_rim < rim_band {
                    out.edge_mag = out
                        .edge_mag
                        .max(clamp(1.0 - d_out_rim / rim_band, 0.0, 1.0));
                    out.norm_x = ca;
                    out.norm_y = sa;
                }

                let ea = 0.55 + 0.45 * edge_alpha;
                out.rgb = [
                    lerp(fc.void_bg[0], rgb[0] * ea, edge_alpha),
                    lerp(fc.void_bg[1], rgb[1] * ea, edge_alpha),
                    lerp(fc.void_bg[2], rgb[2] * ea, edge_alpha),
                ];
                out.lum = luma(out.rgb);
                out.contrast = pleat.abs() * pleat_mask * 0.85;
                out.dir_x = ca;
                out.dir_y = sa;
                out.bg_factor = 0.20 * edge_alpha;
                out.fg_boost = 1.12;

                if is_margin {
                    out.set_region(CellRegion::LidMargin);
                } else if pap_hit > 0.68 || spec > 0.42 {
                    out.set_region(CellRegion::MantleRidge);
                    out.lum = clamp(out.lum + 0.08, 0.0, 0.9);
                    out.bg_factor = 0.24 * edge_alpha;
                } else if crease_groove > 0.42 || cleft > 0.52 || mid_sulcus > 0.72 {
                    out.set_region(CellRegion::Sulcus);
                    out.dir_x = -sa;
                    out.dir_y = ca;
                    out.bg_factor = 0.14 * edge_alpha;
                } else if hood_mask > 0.2 {
                    out.set_region(CellRegion::Lid);
                    out.dir_x = -sa;
                    out.dir_y = ca;
                } else {
                    out.set_region(CellRegion::Mantle);
                }

                let scov = fc.strand_cov[s_idx];
                if scov > 0.24 && u_body > 0.72 {
                    let k = clamp((scov - 0.24) * 1.1, 0.0, 1.0);
                    mix_rgb(&mut out.rgb, org.cilia, k * 0.78);
                    mix_rgb(&mut out.rgb, org.ridge, k * 0.20);
                    if scov > 0.38 {
                        out.set_region(CellRegion::Cilia);
                        out.dir_x = fc.strand_dx[s_idx];
                        out.dir_y = fc.strand_dy[s_idx];
                        out.lum = clamp(out.lum + 0.22 * k, 0.25, 0.96);
                    }
                }
            }
        }
    }

    if !fc.tears.is_empty() {
        apply_tears(x, y, out, fc);
    }
}
