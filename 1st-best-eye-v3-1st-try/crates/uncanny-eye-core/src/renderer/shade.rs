//! Unified 3D eye shader shared identically by both ASCII and Pixel RGB engines.
//! Combines:
//! - Entity organic mantle & iris (`best-eye/`)
//! - Masculine Hunter Eye (`best-eye/`)
//! - Feminine idealized anime-inspired eye (`second-best-eye/`)
//! - Volume-preserving Porcelain White & Deep Black skin tone adaptation
//! - Unified heart-shaped pupil (`StronglyInLove`), continuous vertical rage slit,
//!   and dramatic `Love / Affection` pupil dilation with glowing thin iris ring.

use crate::anatomy::masculine::periorbital_alpha as masc_periorbital_alpha;
use crate::anatomy::pupil::evaluate_pupil;
use crate::anatomy::{ApertureSlice, FeminineRig, MicroAnatomy, IRIS_D};
use crate::math::{
    clamp, fbm2, gauss, h2, lerp, lerp_rgb, luma_01, mix_rgb, sstep, vnoise, Rgb, PI,
};
use crate::palettes::{IrisPalette, LashPalette, OrganismPalette};
use crate::renderer::raster::OverlayBuffers;
use crate::skin::ResolvedSkin;
use crate::types::{AnatomyId, AnatomyParams, CellRegion, EyeConfig, EyePose};

const LIGHT: [f32; 3] = [-0.464_2, -0.580_3, 0.669_6]; // normalized (-0.52, -0.65, 0.75)
const HALF: [f32; 3] = [-0.289_6, -0.362_0, 0.886_0]; // normalized (LIGHT + (0,0,1))
const RIM: [f32; 3] = [0.761_9, 0.304_8, 0.571_4]; // normalized (0.75, 0.30, 0.56)

const C_WHITE: Rgb = [255.0, 253.0, 248.0];
const C_WARM_HI: Rgb = [255.0, 240.0, 214.0];
const C_SKY_VEIL: Rgb = [198.0, 218.0, 252.0];
const C_FILL: Rgb = [178.0, 210.0, 236.0];
const C_TEAR_TINT: Rgb = [208.0, 232.0, 252.0];
const C_PUPIL: Rgb = [5.0, 6.0, 9.0];
const C_RUFF: Rgb = [34.0, 26.0, 28.0];

#[derive(Clone, Copy)]
pub struct ShadeContext<'a> {
    pub pose: &'a EyePose,
    pub config: &'a EyeConfig,
    pub params: &'a AnatomyParams,
    pub fem_rig: Option<FeminineRig>,
    pub iris: IrisPalette,
    pub org: OrganismPalette,
    pub skin: ResolvedSkin,
    pub lash: LashPalette,
    pub void_bg: Rgb,
    pub halo_bg: Option<Rgb>,
    pub f: [f32; 3],
    pub r_ax: [f32; 3],
    pub d_ax: [f32; 3],
    pub iris_r: f32,
    pub iris_oval: f32,
    pub iris_off_y: f32,
    pub edge_band: f32,
    pub reflections: f32,
    pub detail: f32,
    pub is_pixel: bool,
    pub has_tears: bool,
}

#[derive(Clone, Copy, Default)]
pub struct ShadedSample {
    pub rgb: Rgb,
    pub under_rgb: Rgb,
    pub under_alpha: f32,
    pub alpha: f32,
    pub reg: u8,
    pub lum: f32,
    pub edge_mag: f32,
    pub dir_x: f32,
    pub dir_y: f32,
    pub norm_x: f32,
    pub norm_y: f32,
    pub contrast: f32,
    pub bg_factor: f32,
    pub fg_boost: f32,
    pub needs_aa: bool,
}

#[inline]
pub fn backdrop_at(x: f32, y: f32, void_bg: Rgb, halo: Option<Rgb>) -> Rgb {
    if let Some(h) = halo {
        let d = h2(x * 0.48, y * 0.68);
        let k = (-d * d * 0.95).exp();
        lerp_rgb(void_bg, h, k)
    } else {
        void_bg
    }
}

#[inline]
fn fem_periorbital_alpha(x: f32, y: f32, rig: &FeminineRig, show_brow: bool) -> (f32, f32, f32) {
    let brow_top = if show_brow {
        rig.brow
            .y0
            .min(rig.brow.y1)
            .min(rig.brow.y2)
            .min(rig.brow.y3)
            - rig.brow.base_thick
    } else {
        -0.78
    };
    let env_top = brow_top - 0.34;
    let env_bot = 0.92;
    let env_cy = (env_top + env_bot) * 0.5;
    let env_rx = (rig.right_x - rig.left_x) * 0.90;
    let env_ry = (env_bot - env_top) * 0.52;
    let ex = (x - 0.05) / env_rx.max(0.2);
    let ey = (y - env_cy) / env_ry.max(0.2);
    let e_dist = h2(ex, ey);
    (1.0 - sstep(0.46, 1.0, e_dist), ex, ey)
}

pub fn sample_point(
    x: f32,
    y: f32,
    ap: &ApertureSlice,
    ov_idx: Option<usize>,
    ov: &OverlayBuffers,
    micro: &MicroAnatomy,
    sc: &ShadeContext<'_>,
) -> ShadedSample {
    let pose = sc.pose;
    let prof = &pose.profile;
    let anatomy = sc.config.anatomy;
    let params = sc.params;
    let is_entity = anatomy == AnatomyId::Entity;
    let is_masc = anatomy == AnatomyId::Masculine;
    let is_fem = anatomy == AnatomyId::Feminine;
    let refl = sc.reflections;
    let detail = sc.detail;
    let flush = prof.flush_color;
    let flush_amp = prof.flush_amp;
    let warm_glow = prof.warm_glow;
    let skin = sc.skin;
    let iris = sc.iris;
    let org = sc.org;
    let lash = sc.lash;

    let mut rgb: Rgb = [0.0, 0.0, 0.0];
    let mut under_rgb: Rgb = [0.0, 0.0, 0.0];
    let mut under_alpha = 0.0f32;
    let mut alpha = 0.0f32;
    let mut reg = CellRegion::Void;
    let mut lum = 0.0f32;
    let mut edge_mag = 0.0f32;
    let mut dir_x = 0.0f32;
    let mut dir_y = 0.0f32;
    let mut norm_x = 0.0f32;
    let mut norm_y = 0.0f32;
    let mut contrast = 0.0f32;
    let mut bg_factor = 0.0f32;
    let mut fg_boost = 1.0f32;
    let mut is_body = false;
    let mut needs_aa = false;

    let in_eye = ap.in_range
        && pose.lid > 0.015
        && y >= ap.upper
        && y <= ap.lower
        && ap.lower > ap.upper + 0.002;

    let (scov, skind, stip) = if let Some(i) = ov_idx {
        (ov.strand_cov[i], ov.strand_kind[i], ov.strand_tip[i])
    } else {
        (0.0, 0, 0.0)
    };

    if in_eye {
        // =====================================================================
        // 1. EXPOSED OCULAR GLOBE (Sclera, Caruncle, Veins, Iris, Pupil, Cornea)
        // =====================================================================
        is_body = true;
        alpha = 1.0;
        let d_up = y - ap.upper;
        let d_low = ap.lower - y;
        let d_edge = d_up.min(d_low);
        if d_edge < sc.edge_band * 0.65 {
            needs_aa = true;
        }

        let mut ex = x;
        let mut ey = y;
        let pool = pose.tear_pool;
        let pool_h = if pool > 0.02 {
            (0.045 + pool * if is_fem { 0.11 } else { 0.085 })
                * (0.35 + 0.65 * (PI * clamp(ap.t, 0.0, 1.0)).sin())
        } else {
            0.0
        };
        if pool > 0.05 && d_low < pool_h * 1.35 {
            let pk = (1.0 - d_low / (pool_h * 1.35)) * pool;
            ey -= 0.024 * pk * (0.7 + 0.3 * (x * 11.0 + pose.time * 2.6).sin());
            ex += 0.008 * pk * (x * 14.0 - pose.time * 2.1).cos();
        }

        let nx = clamp(ex / if is_entity { 1.18 } else { 1.34 }, -0.98, 0.98);
        let ny = clamp(
            (ey - sc.iris_off_y) / if is_entity { 1.02 } else { 1.06 },
            -0.98,
            0.98,
        );
        let nz = (1.0 - nx * nx * 0.68 - ny * ny * 0.58).max(0.06).sqrt();
        let diff = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]).max(0.0);

        let sclera_col = if is_entity { org.sclera } else { skin.sclera };
        let sclera_sh_col = if is_entity {
            org.sclera_shadow
        } else {
            skin.sclera_shadow
        };
        let vein_col = if is_entity { org.vein } else { skin.vein };

        if is_entity {
            let mut sh = 0.56 + 0.38 * diff;
            sh -= 0.58 * (-d_up / 0.18).exp();
            sh -= 0.28 * (-d_low / 0.11).exp();
            sh -= 0.36 * sstep(0.58, 1.16, x.abs());
            sh += 0.06 * gauss(y - 0.18, 0.28);
            let sc_k = clamp(sh, 0.14, 0.95);
            rgb = [
                sclera_col[0] * sc_k,
                sclera_col[1] * sc_k,
                sclera_col[2] * sc_k,
            ];
            mix_rgb(
                &mut rgb,
                sclera_sh_col,
                clamp((0.85 - sh) * 0.68, 0.0, 0.72),
            );
            let corner_t = sstep(0.62, 1.14, x.abs()) * (0.28 + prof.vein_flush * 0.38);
            mix_rgb(&mut rgb, org.sulcus, clamp(corner_t * 0.55, 0.0, 0.62));
            mix_rgb(
                &mut rgb,
                vein_col,
                clamp(
                    corner_t * 0.26 * clamp(prof.vein_flush * 2.5, 0.2, 1.2)
                        + prof.vein_flush * 0.14 * prof.sclera_flush,
                    0.0,
                    0.55,
                ),
            );
            mix_rgb(
                &mut rgb,
                flush,
                flush_amp * prof.sclera_flush * (0.22 + corner_t * 0.32),
            );
            if warm_glow > 0.02 {
                mix_rgb(&mut rgb, C_WARM_HI, warm_glow * 0.08);
            }
        } else {
            let up_depth = if is_masc { 0.52 } else { 0.44 };
            let up_span = if is_masc { 0.175 } else { 0.205 };
            let lash_fringe = if d_up < 0.22 {
                (0.5 + 0.5 * (x * if is_fem { 36.0 } else { 44.0 } + d_up * 12.0).sin())
                    * (-d_up / if is_fem { 0.11 } else { 0.075 }).exp()
                    * if is_fem { 0.09 } else { 0.08 }
                    * clamp(params.lash_density, 0.0, 1.2)
            } else {
                0.0
            };
            let up_ao = up_depth * (-d_up / up_span).exp() + lash_fringe;
            let low_ao = if is_masc { 0.19 } else { 0.14 } * (-d_low / 0.085).exp();
            let corner_dist = (1.0 - sstep(0.0, 0.24, ap.t)).max(sstep(0.76, 1.0, ap.t));
            let sh = clamp(
                (if is_fem { 0.74 } else { 0.68 }) + 0.28 * diff
                    - up_ao * 0.72
                    - low_ao
                    - corner_dist * 0.22
                    + 0.04 * gauss(y - 0.15, 0.25),
                0.26,
                1.0,
            );
            rgb = sclera_col;
            mix_rgb(
                &mut rgb,
                sclera_sh_col,
                clamp(
                    up_ao * 1.15 + corner_dist * 0.35 + (0.9 - sh) * 0.45,
                    0.0,
                    0.82,
                ),
            );
            let k = clamp(0.45 + sh * 0.57, 0.34, 1.02);
            rgb[0] *= k;
            rgb[1] *= k;
            rgb[2] *= k;

            let outer_warm = sstep(0.84, 1.0, ap.t) * (0.14 + prof.vein_flush * 0.28);
            let inner_warm = (1.0 - sstep(0.06, 0.20, ap.t)) * (0.20 + prof.vein_flush * 0.24);
            mix_rgb(
                &mut rgb,
                skin.caruncle,
                clamp((outer_warm + inner_warm) * 0.55, 0.0, 0.5),
            );
            if prof.sclera_flush > 0.01 {
                mix_rgb(
                    &mut rgb,
                    vein_col,
                    clamp(prof.vein_flush * prof.sclera_flush * 0.26, 0.0, 0.48),
                );
                mix_rgb(
                    &mut rgb,
                    flush,
                    clamp(
                        flush_amp * prof.sclera_flush * (0.28 + corner_dist * 0.32),
                        0.0,
                        0.58,
                    ),
                );
            }
            if warm_glow > 0.02 {
                mix_rgb(&mut rgb, C_WARM_HI, warm_glow * 0.08);
            }
            let s_spec = (nx * HALF[0] + ny * HALF[1] + nz * HALF[2])
                .max(0.0)
                .powi(48)
                * 0.14
                * refl;
            if s_spec > 0.01 {
                mix_rgb(&mut rgb, C_WHITE, s_spec.min(0.22));
            }
        }

        reg = CellRegion::Sclera;
        lum = luma_01(rgb);
        bg_factor = if is_entity { 0.24 } else { 0.30 };
        fg_boost = 1.08;

        if d_edge < sc.edge_band * 0.9 {
            edge_mag = 1.0 - d_edge / (sc.edge_band * 0.9);
            let slope = if d_up < d_low {
                ap.upper_slope
            } else {
                ap.lower_slope
            };
            let nl = h2(slope, 1.0);
            norm_x = if d_up < d_low { slope } else { -slope } / nl;
            norm_y = if d_up < d_low { -1.0 } else { 1.0 } / nl;
        }

        if let Some(i) = ov_idx {
            let vcov = ov.vein_cov[i];
            if vcov > 0.10 {
                let v_thresh = if is_entity {
                    0.12
                } else if is_fem {
                    0.16
                } else {
                    0.10
                };
                let v_gain = if is_entity {
                    0.22 + prof.vein_flush * 0.72
                } else {
                    (if is_fem { 0.10 } else { 0.20 }) * params.vein_amount + prof.vein_flush * 0.68
                };
                let va = clamp((vcov - v_thresh) * v_gain, 0.0, 0.92);
                if va > 0.02 {
                    mix_rgb(&mut rgb, vein_col, va * if is_entity { 0.58 } else { 0.44 });
                    if prof.sclera_flush > 0.05 {
                        mix_rgb(&mut rgb, flush, flush_amp * prof.sclera_flush * va * 0.34);
                    }
                    if va > if is_entity { 0.28 } else { 0.36 } {
                        reg = CellRegion::Vein;
                        dir_x = ov.vein_dx[i];
                        dir_y = ov.vein_dy[i];
                        contrast = va;
                        lum = clamp(lum * 0.72 + 0.14, 0.18, 0.80);
                        fg_boost = 1.12;
                    }
                }
            }
        }

        // ----------------------------------- Recessed 3D Iris & Pupil
        let fz = sc.f[2].max(0.24);
        let gy = ey - sc.iris_off_y;
        let z = (IRIS_D - sc.f[0] * ex - sc.f[1] * gy) / fz;
        let px = ex - sc.f[0] * IRIS_D;
        let py = gy - sc.f[1] * IRIS_D;
        let pz = z - sc.f[2] * IRIS_D;
        let ia = px * sc.r_ax[0] + py * sc.r_ax[1] + pz * sc.r_ax[2];
        let ib = (px * sc.d_ax[0] + py * sc.d_ax[1] + pz * sc.d_ax[2]) / sc.iris_oval;
        let rr = h2(ia, ib);
        let rn = rr / sc.iris_r;

        if (0.97..1.16).contains(&rn) {
            let s_amt = if is_entity {
                0.32
            } else if is_fem {
                0.20
            } else {
                0.24
            };
            let k = 1.0 - s_amt * gauss(rn - 1.03, 0.055);
            rgb[0] *= k;
            rgb[1] *= k;
            rgb[2] *= k;
        }

        if rn < 1.02 {
            let s_rgb = rgb;
            let i_theta = ib.atan2(ia);
            let un = ia / sc.iris_r;
            let vn = ib / sc.iris_r;

            let pe = evaluate_pupil(
                un,
                vn,
                i_theta,
                pose.pupil,
                prof,
                pose.time,
                pose.heart_pulse,
                anatomy,
                params.pupil_shape,
                &sc.config.heart,
                &sc.config.pupil_emotions,
            );
            let pf = pe.field;
            if (pf - 1.0).abs() < 0.11 || (rn - 1.0).abs() < 0.035 {
                needs_aa = true;
            }

            let lid_sh = if is_entity {
                clamp(
                    1.0 - 0.56 * (-d_up / 0.18).exp() - 0.16 * (-d_low / 0.08).exp(),
                    0.22,
                    1.0,
                )
            } else if is_masc {
                clamp(
                    1.0 - 0.62 * (-d_up / 0.19).exp() - 0.10 * (-d_low / 0.065).exp(),
                    0.20,
                    1.0,
                )
            } else {
                let upper_shade = 1.0 - sstep(0.08, 0.28, d_up);
                clamp(
                    1.0 - upper_shade * 0.44 - 0.08 * (-d_low / 0.06).exp(),
                    0.44,
                    1.0,
                )
            };

            let glow_mul = clamp(params.iris_glow, 0.0, 1.85);
            let lim_mul = clamp(params.limbal_strength, 0.2, 1.8);

            if pf < 1.0 {
                // ------------------------------- PUPIL (Round / Slit / W-Bar / Diamond / Heart)
                if pe.heart_weight > 0.02 {
                    // Geometric anime heart pupil: luminous contoured rose/heart-color gem
                    // with deep velvety heart core & bright radiant inner rim!
                    let hc = sc.config.heart.color;
                    let hg = clamp(sc.config.heart.glow, 0.0, 1.8);
                    let pulse_lift = 1.0 + pose.heart_pulse * 0.18;
                    let hw = pe.heart_weight;

                    // Compute dark base pupil beneath for smooth morph from round -> heart
                    let base_p = if is_entity {
                        C_PUPIL
                    } else if is_fem {
                        [
                            iris.pupil_tint[0] * 0.22,
                            iris.pupil_tint[1] * 0.22,
                            iris.pupil_tint[2] * 0.26,
                        ]
                    } else {
                        [
                            lerp(4.0, iris.limbus[0] * 0.4, 0.35),
                            lerp(4.0, iris.limbus[1] * 0.4, 0.35),
                            lerp(7.0, iris.limbus[2] * 0.48, 0.35),
                        ]
                    };

                    // Heart interior shading: velvety jewel-deep center -> glowing saturated body -> bright luminous edge
                    let core_depth = sstep(0.08, 0.88, pf);
                    let deep_hc: Rgb = [hc[0] * 0.30, hc[1] * 0.18, hc[2] * 0.28];
                    let mid_hc: Rgb = [hc[0] * 0.88, hc[1] * 0.82, hc[2] * 0.88];
                    let bright_hc: Rgb = [
                        (hc[0] * 1.15 + 58.0).min(255.0),
                        (hc[1] * 1.08 + 48.0).min(255.0),
                        (hc[2] * 1.12 + 54.0).min(255.0),
                    ];
                    let mut h_rgb =
                        lerp_rgb(deep_hc, mid_hc, clamp(core_depth * 0.92 + 0.18, 0.0, 1.0));
                    // Soft luminous top-left inner sheen inside lobes
                    let lobe_sheen = gauss(h2((un + 0.12) * 2.2, (vn + 0.10) * 2.2), 0.72)
                        * 0.28
                        * (0.5 + 0.5 * hg);
                    mix_rgb(
                        &mut h_rgb,
                        bright_hc,
                        clamp(lobe_sheen * pulse_lift, 0.0, 0.65),
                    );
                    // Radiant inner bevel ring right along the heart contour
                    let rim = sstep(0.72, 0.99, pf);
                    mix_rgb(
                        &mut h_rgb,
                        bright_hc,
                        clamp(rim * (0.55 + 0.35 * hg) * pulse_lift, 0.0, 0.96),
                    );
                    let shade_k = lerp(0.76, 1.05, lid_sh) * pulse_lift;
                    h_rgb[0] = (h_rgb[0] * shade_k).min(255.0);
                    h_rgb[1] = (h_rgb[1] * shade_k).min(255.0);
                    h_rgb[2] = (h_rgb[2] * shade_k).min(255.0);

                    rgb = lerp_rgb(base_p, h_rgb, hw);

                    if hw > 0.32 {
                        if pf > 0.80 {
                            let rk = (pf - 0.80) / 0.20;
                            reg = CellRegion::HeartRim;
                            edge_mag = edge_mag.max(0.55 + rk * 0.45);
                            norm_x = pe.norm_x;
                            norm_y = pe.norm_y;
                            lum = clamp(0.62 + rk * 0.36 * hg.min(1.2), 0.42, 1.0);
                            bg_factor = 0.42;
                            fg_boost = 1.30;
                        } else {
                            reg = CellRegion::HeartPupil;
                            lum = clamp(luma_01(rgb) * 1.15 + 0.18, 0.26, 0.96);
                            bg_factor = 0.48;
                            fg_boost = 1.24;
                        }
                    } else {
                        reg = if pf > 0.88 {
                            CellRegion::PupilRim
                        } else {
                            CellRegion::Pupil
                        };
                        lum = luma_01(rgb);
                        bg_factor = 0.05;
                    }
                } else if is_entity {
                    rgb = C_PUPIL;
                    let tdx = un - (0.06 - pose.yaw * 0.25);
                    let tdy = vn - (0.14 - pose.pitch * 0.25);
                    let tap = gauss(h2(tdx, tdy), 0.36) * prof.tapetum_amp * lid_sh;
                    let tap_rim = gauss(pf - 0.82, 0.16) * prof.tapetum_amp * 0.42 * lid_sh;
                    mix_rgb(
                        &mut rgb,
                        prof.tapetum_color,
                        clamp((tap + tap_rim) * 0.62, 0.0, 0.72),
                    );
                    if pf > 0.86 {
                        let rk = (pf - 0.86) / 0.14;
                        mix_rgb(&mut rgb, C_RUFF, rk * 0.55);
                        mix_rgb(&mut rgb, iris.centre, rk * 0.22 * lid_sh);
                        reg = CellRegion::PupilRim;
                        edge_mag = edge_mag.max(rk * 0.78);
                        norm_x = pe.norm_x;
                        norm_y = pe.norm_y;
                        lum = clamp(0.14 + rk * 0.34 * lid_sh, 0.08, 0.56);
                    } else {
                        reg = CellRegion::Pupil;
                        lum = clamp((tap + tap_rim) * 0.58, 0.0, 0.45);
                    }
                    bg_factor = 0.0;
                    fg_boost = 1.15;
                } else {
                    // Deep layered human / anime-inspired pupil (with gorgeous Love velvet depth!)
                    let pt = iris.pupil_tint;
                    rgb = if is_fem {
                        [pt[0] * 0.20, pt[1] * 0.20, pt[2] * 0.24]
                    } else {
                        [
                            lerp(4.0, iris.limbus[0] * 0.42, 0.35),
                            lerp(4.0, iris.limbus[1] * 0.42, 0.35),
                            lerp(7.0, iris.limbus[2] * 0.48, 0.35),
                        ]
                    };

                    if is_fem {
                        let edge_ring = sstep(0.56, 0.98, pf);
                        mix_rgb(&mut rgb, pt, edge_ring * 0.68 * lid_sh);
                        let inner_glow = gauss(pf - 0.68, 0.24)
                            * clamp(vn + 0.22, 0.0, 1.0)
                            * glow_mul
                            * 0.30
                            * lid_sh;
                        mix_rgb(&mut rgb, iris.base, clamp(inner_glow, 0.0, 0.48));
                        mix_rgb(
                            &mut rgb,
                            iris.lower_glow,
                            clamp(inner_glow * 0.52, 0.0, 0.30),
                        );
                    } else {
                        let lower_in = clamp(vn / pose.pupil.max(0.08), -1.0, 1.0);
                        let subtle_arc =
                            gauss(pf - 0.84, 0.10) * clamp(lower_in, 0.0, 1.0) * 0.24 * lid_sh;
                        mix_rgb(&mut rgb, iris.deep, subtle_arc);
                    }

                    // In dramatic Love dilation, add a soft luminous starry-bottom-rim bounce inside the giant velvet pupil
                    if prof.love_dilate > 0.05 {
                        let lower_in = clamp(vn / pose.pupil.max(0.1), -1.0, 1.0);
                        let rim_arc = gauss(pf - 0.84, 0.14)
                            * clamp(lower_in + 0.18, 0.0, 1.0)
                            * prof.love_dilate
                            * lid_sh;
                        mix_rgb(&mut rgb, iris.base, clamp(rim_arc * 0.46, 0.0, 0.55));
                        mix_rgb(&mut rgb, C_WARM_HI, clamp(rim_arc * 0.22, 0.0, 0.32));
                    }

                    // Soft anti-aliased velvety edge when pf is near 1.0 (and crisp vertical edge in Rage slit!)
                    let rim_start = if prof.rage_slit > 0.35 && !sc.is_pixel {
                        0.62
                    } else {
                        0.86
                    };
                    if pf > rim_start {
                        let rk = (pf - rim_start) / (1.0 - rim_start);
                        mix_rgb(&mut rgb, iris.deep, rk * 0.42 * lid_sh);
                        if is_fem {
                            mix_rgb(&mut rgb, iris.centre, rk * 0.30 * lid_sh);
                        }
                        if prof.rage_slit > 0.25 {
                            mix_rgb(&mut rgb, flush, rk * prof.rage_slit * 0.28 * lid_sh);
                        }
                        reg = CellRegion::PupilRim;
                        edge_mag = edge_mag.max(if prof.rage_slit > 0.35 && !sc.is_pixel {
                            0.92
                        } else {
                            rk * 0.85
                        });
                        norm_x = if prof.rage_slit > 0.4 {
                            if un >= 0.0 {
                                1.0
                            } else {
                                -1.0
                            }
                        } else {
                            pe.norm_x
                        };
                        norm_y = if prof.rage_slit > 0.4 { 0.0 } else { pe.norm_y };
                        lum = clamp(0.12 + rk * 0.30 * lid_sh, 0.06, 0.48);
                    } else {
                        reg = CellRegion::Pupil;
                        lum = clamp(luma_01(rgb), 0.0, 0.34);
                    }
                    bg_factor = if is_fem { 0.10 } else { 0.02 };
                    fg_boost = 1.12;
                }
            } else {
                // ------------------------------- IRIS STROMA (3 tailored shaders!)
                let d_in = pf - 1.0;
                let d_out = (1.0 - rn).max(0.001);
                let tr = clamp(d_in / (d_in + d_out * 0.85), 0.0, 1.0);
                let ca = if rr > 1e-5 { ia / rr } else { 1.0 };
                let sa = if rr > 1e-5 { ib / rr } else { 0.0 };
                let rt = lerp(0.28, 1.0, tr);
                let tx = ca * rt;
                let ty = sa * rt;
                let (crypt_a, fleck_a) = if detail > 0.30 {
                    micro.sample_iris_lut(tx, ty)
                } else {
                    (0.0, 0.0)
                };

                if is_entity {
                    // ---- ENTITY IRIS (`best-eye/` organic-metallic stroma) ----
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
                    let fibre = (f1 * 0.36 + f2 * 0.40 + f3 * 0.24) * (0.45 + 0.55 * detail);
                    let pulse = if prof.iris_pulse_amp > 0.01 {
                        (pose.pulse_phase - tr * 14.0 + (i_theta * 4.0).sin() * 0.9).sin()
                            * prof.iris_pulse_amp
                    } else {
                        0.0
                    };
                    let fv = fibre + pulse * 0.45;
                    if fv > 0.0 {
                        mix_rgb(
                            &mut rgb,
                            iris.light,
                            clamp(fv * (0.48 + 0.42 * tr), 0.0, 0.92),
                        );
                    } else {
                        mix_rgb(&mut rgb, iris.deep, clamp(-fv * 0.72, 0.0, 0.85));
                    }
                    let spoke = (i_theta * 8.0 + 2.0 * (i_theta * 3.0 + 0.9).sin() + twist).sin();
                    if spoke > 0.42 {
                        mix_rgb(&mut rgb, iris.light, (spoke - 0.42) * 0.62 * tr);
                    }
                    let col_r = 0.38
                        + 0.048 * (i_theta * 19.0 + 1.7 * (i_theta * 6.0).sin()).sin()
                        + 0.02 * (i_theta * 43.0).sin();
                    let d_col = tr - col_r;
                    let col_bump = gauss(d_col, 0.042);
                    let lit_side = 0.58 + 0.42 * clamp(-(ca + sa) * 0.72, -1.0, 1.0);
                    mix_rgb(&mut rgb, iris.light, col_bump * 0.52 * lit_side);
                    mix_rgb(&mut rgb, iris.deep, gauss(d_col - 0.072, 0.046) * 0.56);
                    if tr < col_r {
                        mix_rgb(&mut rgb, iris.centre, 0.38 * (1.0 - tr / col_r.max(0.06)));
                    }
                    mix_rgb(&mut rgb, iris.deep, gauss(tr, 0.065) * 0.68);
                    mix_rgb(
                        &mut rgb,
                        iris.crypt,
                        crypt_a * 0.90 * clamp(detail, 0.3, 1.2),
                    );
                    mix_rgb(
                        &mut rgb,
                        iris.fleck,
                        fleck_a * 0.88 * clamp(detail, 0.3, 1.2),
                    );
                    mix_rgb(
                        &mut rgb,
                        flush,
                        flush_amp * (0.26 + 0.22 * fibre.max(0.0) + 0.20 * pulse.max(0.0)),
                    );

                    let c_dir = clamp(ca * 0.62 + sa * 0.78, 0.0, 1.0);
                    let caustic = c_dir.powf(2.1)
                        * gauss(tr - 0.54, 0.34)
                        * prof.iris_caustic
                        * 0.56
                        * glow_mul;
                    if caustic > 0.01 {
                        let g_col = if warm_glow > 0.1 {
                            C_WARM_HI
                        } else {
                            iris.lower_glow
                        };
                        rgb[0] += (g_col[0] * 0.72 + flush[0] * 0.28) * caustic;
                        rgb[1] += (g_col[1] * 0.72 + flush[1] * 0.28) * caustic;
                        rgb[2] += (g_col[2] * 0.72 + flush[2] * 0.28) * caustic;
                    }
                    let lim_start = clamp(1.0 - 0.16 * lim_mul, 0.70, 0.94);
                    let lim = sstep(lim_start, 0.995, rn + 0.016 * (i_theta * 15.0 + 2.0).sin());
                    mix_rgb(&mut rgb, iris.limbus, lim * 0.92);
                    let bowl = (0.98 + 0.20 * clamp(-(ca + sa) * 0.65, -1.0, 1.0)) * lid_sh;
                    rgb[0] *= bowl;
                    rgb[1] *= bowl;
                    rgb[2] *= bowl;

                    let rad_a = ia * twist.cos() - ib * twist.sin();
                    let rad_b = ia * twist.sin() + ib * twist.cos();
                    dir_x = sc.r_ax[0] * rad_a + sc.d_ax[0] * rad_b;
                    dir_y = sc.r_ax[1] * rad_a + sc.d_ax[1] * rad_b;
                    contrast = fibre.abs() * 0.68 + pulse.max(0.0) * 0.32;
                    if lim > 0.58 {
                        reg = CellRegion::Limbus;
                        if rn > 0.935 && rn < 1.01 {
                            edge_mag = edge_mag.max(lim);
                        }
                        norm_x = ca;
                        norm_y = sa;
                        bg_factor = 0.22;
                    } else if crypt_a > 0.46 {
                        reg = CellRegion::Crypt;
                        bg_factor = 0.18;
                    } else if fleck_a > 0.46 {
                        reg = CellRegion::Fleck;
                        bg_factor = 0.34;
                    } else if col_bump > 0.66 {
                        reg = CellRegion::Collarette;
                        bg_factor = 0.32;
                    } else {
                        reg = CellRegion::Iris;
                        bg_factor = 0.34;
                    }
                    fg_boost = 1.28;
                } else if is_masc {
                    // ---- MASCULINE IRIS (`best-eye/` crystalline-fibrous Hunter depth) ----
                    let v_grad = clamp((vn + 0.85) / 1.7, 0.0, 1.0);
                    let twist = prof.iris_twist * 0.22 * (1.0 - tr * 0.7);
                    let wob = 0.022 * (i_theta * 7.0 + tr * 4.5).sin()
                        + 0.014 * (i_theta * 17.0 - tr * 6.5).sin();
                    let th = i_theta + twist + wob;

                    rgb = iris.upper_tint;
                    mix_rgb(&mut rgb, iris.base, sstep(0.16, 0.68, v_grad) * 0.92);
                    mix_rgb(&mut rgb, iris.light, sstep(0.56, 0.98, v_grad) * 0.42);
                    mix_rgb(&mut rgb, iris.centre, (1.0 - sstep(0.04, 0.40, tr)) * 0.62);
                    mix_rgb(&mut rgb, iris.deep, sstep(0.72, 1.0, tr) * 0.52);

                    let f1 = (th * 84.0 + 1.8 * (i_theta * 11.0 + tr * 7.2).sin()).sin();
                    let f2 = (th * 42.0 - 1.6 * (i_theta * 9.0 - tr * 5.0).sin()).sin();
                    let f3 = (th * 19.0 + 1.4 * (i_theta * 5.0 + 0.7).sin()).sin();
                    let fibre = (f1 * 0.38 + f2 * 0.38 + f3 * 0.24) * (0.45 + 0.55 * detail);
                    let pulse = if prof.iris_pulse_amp > 0.02 {
                        (pose.pulse_phase - tr * 12.0).sin() * prof.iris_pulse_amp * 0.4
                    } else {
                        0.0
                    };
                    let fv = fibre + pulse * 0.3;
                    if fv > 0.0 {
                        mix_rgb(
                            &mut rgb,
                            iris.light,
                            clamp(fv * (0.38 + 0.42 * v_grad), 0.0, 0.85),
                        );
                    } else {
                        mix_rgb(&mut rgb, iris.deep, clamp(-fv * 0.68, 0.0, 0.82));
                    }

                    let col_r = 0.34
                        + 0.055 * (i_theta * 16.0 + 1.2 * (i_theta * 5.0).sin()).sin()
                        + 0.024 * (i_theta * 35.0).sin();
                    let d_col = tr - col_r;
                    let col_bump = gauss(d_col, 0.036);
                    mix_rgb(&mut rgb, iris.light, col_bump * (0.32 + 0.38 * v_grad));
                    mix_rgb(&mut rgb, iris.centre, col_bump * 0.28);
                    mix_rgb(&mut rgb, iris.deep, gauss(d_col - 0.062, 0.04) * 0.52);
                    mix_rgb(&mut rgb, iris.limbus, gauss(tr, 0.055) * 0.72);

                    mix_rgb(&mut rgb, iris.crypt, crypt_a * 0.72);
                    mix_rgb(
                        &mut rgb,
                        iris.fleck,
                        fleck_a * 0.70 * (0.45 + 0.55 * v_grad),
                    );
                    mix_rgb(&mut rgb, flush, flush_amp * (0.18 + 0.20 * fv.max(0.0)));

                    let c_dir = clamp(ca * 0.36 + sa * 0.93, 0.0, 1.0);
                    let caustic = c_dir.powf(1.85)
                        * gauss(tr - 0.58, 0.28)
                        * (0.45 + prof.iris_caustic * 0.58)
                        * glow_mul;
                    if caustic > 0.01 {
                        let g_col = lerp_rgb(iris.lower_glow, C_WARM_HI, warm_glow * 0.45);
                        rgb[0] += g_col[0] * caustic * 0.56;
                        rgb[1] += g_col[1] * caustic * 0.56;
                        rgb[2] += g_col[2] * caustic * 0.56;
                    }

                    // Keep thin iris ring luminous & crisp during huge Love dilation!
                    if prof.love_dilate > 0.05 {
                        let ring_boost = prof.love_dilate * (0.38 + 0.42 * v_grad);
                        mix_rgb(
                            &mut rgb,
                            iris.lower_glow,
                            clamp(ring_boost * 0.52, 0.0, 0.62),
                        );
                    }

                    let top_dome = 1.0 - sstep(-0.55, 0.22, vn);
                    mix_rgb(&mut rgb, iris.upper_tint, top_dome * 0.46);
                    // Slim limbal ring slightly during extreme Love dilation so colored ring stays vivid
                    let lim_w = 0.15
                        * lim_mul
                        * (1.0 + 0.20 * top_dome)
                        * lerp(1.0, 0.55, prof.love_dilate);
                    let lim = sstep(clamp(1.0 - lim_w, 0.72, 0.96), 0.992, rn);
                    mix_rgb(&mut rgb, iris.limbus, lim * 0.94);

                    let sk = lid_sh * 1.04;
                    rgb[0] *= sk;
                    rgb[1] *= sk;
                    rgb[2] *= sk;

                    dir_x = sc.r_ax[0] * ia + sc.d_ax[0] * ib;
                    dir_y = sc.r_ax[1] * ia + sc.d_ax[1] * ib;
                    contrast = fibre.abs() * 0.75;
                    if lim > 0.56 {
                        reg = CellRegion::Limbus;
                        if rn > 0.93 {
                            edge_mag = edge_mag.max(lim);
                        }
                        norm_x = ca;
                        norm_y = sa;
                        bg_factor = 0.28;
                    } else if fleck_a > 0.48 {
                        reg = CellRegion::Fleck;
                        bg_factor = 0.34;
                    } else if crypt_a > 0.48 {
                        reg = CellRegion::Crypt;
                        bg_factor = 0.18;
                    } else if col_bump > 0.65 {
                        reg = CellRegion::Collarette;
                        bg_factor = 0.36;
                    } else {
                        reg = CellRegion::Iris;
                        bg_factor = 0.38;
                    }
                    fg_boost = 1.24;
                } else {
                    // ---- FEMININE IRIS (`second-best-eye/` crown-jewel anime-inspired iris!) ----
                    let f_glow = glow_mul * clamp(0.65 + prof.iris_caustic * 0.45, 0.45, 1.55);
                    let wob = 0.028 * (i_theta * 7.0 + tr * 4.5).sin()
                        + 0.015 * (i_theta * 15.0 - tr * 6.2).sin();
                    let th = i_theta + wob * (1.0 - tr * 0.4);

                    let f1 = (th * 68.0 + 2.2 * (i_theta * 11.0 + tr * 7.2).sin()).sin();
                    let f2 = (th * 32.0 - 1.8 * (i_theta * 7.0 - tr * 5.4).sin()).sin();
                    let f3 = (th * 12.0 + 1.4 * (i_theta * 4.0 + 0.8).sin()).sin();
                    let fibre = (f1 * 0.42 + f2 * 0.36 + f3 * 0.22) * clamp(detail, 0.35, 1.5);
                    let pulse = if prof.iris_pulse_amp > 0.015 {
                        (pose.pulse_phase - tr * 13.0).sin() * prof.iris_pulse_amp * 0.45
                    } else {
                        0.0
                    };

                    let v_top = sstep(0.18, -0.78, vn);
                    let v_bot = sstep(-0.18, 0.78, vn);
                    rgb = iris.base;
                    mix_rgb(&mut rgb, iris.deep, v_top * 0.78);
                    mix_rgb(&mut rgb, iris.light, v_bot * 0.56);

                    // Radiant glowing hue-shifted lower crescent
                    let crescent =
                        clamp(sa * 0.88 + 0.22, 0.0, 1.0).powf(1.65) * gauss(tr - 0.52, 0.34);
                    mix_rgb(
                        &mut rgb,
                        iris.lower_glow,
                        clamp(crescent * 0.78 * f_glow, 0.0, 0.92),
                    );

                    // Faceted crystalline light-petals radiating through the jewel
                    let petal = (0.5 + 0.5 * (i_theta * 10.0 + 0.45 + tr * 1.1).cos()).powf(2.4);
                    mix_rgb(
                        &mut rgb,
                        iris.light,
                        petal * 0.26 * (0.4 + 0.6 * v_bot) * detail,
                    );

                    if fibre + pulse > 0.0 {
                        mix_rgb(
                            &mut rgb,
                            iris.light,
                            clamp((fibre + pulse) * (0.28 + 0.34 * v_bot), 0.0, 0.68),
                        );
                    } else {
                        mix_rgb(
                            &mut rgb,
                            iris.deep,
                            clamp(-(fibre + pulse) * (0.42 + 0.18 * v_top), 0.0, 0.65),
                        );
                    }

                    // Luminous scalloped collarette lace
                    let col_r = 0.26 + 0.045 * (i_theta * 16.0 + 1.1 * (i_theta * 5.0).sin()).sin();
                    let col_bump = gauss(tr - col_r, 0.068);
                    mix_rgb(
                        &mut rgb,
                        iris.lower_glow,
                        col_bump * (0.18 + 0.28 * v_bot) * f_glow,
                    );
                    mix_rgb(&mut rgb, iris.light, col_bump * 0.14);
                    mix_rgb(&mut rgb, iris.centre, (1.0 - sstep(0.0, col_r, tr)) * 0.28);

                    // Luminous thin inner hairline right inside lower limbal ring
                    let inner_rim_glow =
                        gauss(rn - 0.83, 0.042) * clamp(sa * 0.92 + 0.15, 0.0, 1.0) * f_glow;
                    mix_rgb(
                        &mut rgb,
                        iris.fleck,
                        clamp(inner_rim_glow * 0.58, 0.0, 0.72),
                    );

                    mix_rgb(&mut rgb, iris.crypt, crypt_a * 0.34 * detail);
                    mix_rgb(
                        &mut rgb,
                        iris.fleck,
                        fleck_a * 0.52 * (0.4 + 0.6 * v_bot) * detail,
                    );

                    // Crisp bright-saturated rim along lower edge of upper-lid shadow
                    let shadow_edge = gauss(d_up - 0.19, 0.045);
                    mix_rgb(
                        &mut rgb,
                        iris.light,
                        shadow_edge * 0.24 * (1.0 - v_top * 0.3),
                    );

                    if prof.love_dilate > 0.05 {
                        mix_rgb(
                            &mut rgb,
                            iris.lower_glow,
                            clamp(prof.love_dilate * (0.42 + 0.36 * v_bot), 0.0, 0.68),
                        );
                    }

                    let lim_w = 0.14 * lim_mul * lerp(1.0, 0.52, prof.love_dilate);
                    let lim = sstep(clamp(1.0 - lim_w, 0.74, 0.96), 0.992, rn);
                    mix_rgb(&mut rgb, iris.limbus, lim * 0.90);
                    mix_rgb(&mut rgb, flush, flush_amp * (0.18 + 0.22 * crescent));

                    let sk = lid_sh * (0.98 + 0.12 * v_bot);
                    rgb[0] *= sk;
                    rgb[1] *= sk;
                    rgb[2] *= sk;

                    dir_x = sc.r_ax[0] * ia + sc.d_ax[0] * ib;
                    dir_y = sc.r_ax[1] * ia + sc.d_ax[1] * ib;
                    contrast = fibre.abs() * 0.52 + petal * 0.32;
                    if lim > 0.58 {
                        reg = CellRegion::Limbus;
                        if rn > 0.935 && rn < 1.01 {
                            edge_mag = edge_mag.max(lim);
                        }
                        norm_x = ca;
                        norm_y = sa;
                        bg_factor = 0.32;
                    } else if fleck_a > 0.52 && v_bot > 0.2 {
                        reg = CellRegion::Fleck;
                        bg_factor = 0.38;
                    } else if col_bump > 0.64 {
                        reg = CellRegion::Collarette;
                        bg_factor = 0.42;
                    } else {
                        reg = CellRegion::Iris;
                        bg_factor = 0.44;
                    }
                    fg_boost = 1.24;
                }

                // Soft glowing outer halo & subtle dark contrast cushion framing the Heart Pupil!
                if pe.heart_weight > 0.02 && pe.heart_sd >= 0.0 {
                    let hg = clamp(sc.config.heart.glow, 0.0, 1.8);
                    let pulse_lift = 1.0 + pose.heart_pulse * 0.22;
                    // Delicate dark velvet drop-shadow cushion + crisp thin edge ring right around the heart
                    let cushion = ((-pe.heart_sd / 0.15).exp() * 0.42
                        + (-pe.heart_sd / 0.028).exp() * 0.36)
                        * pe.heart_weight;
                    let ck = 1.0 - cushion;
                    rgb[0] *= ck;
                    rgb[1] *= ck;
                    rgb[2] *= ck;
                    // Radiant bloom halo using the user's heart color
                    let halo =
                        (-pe.heart_sd / 0.14).exp() * hg * 0.52 * pe.heart_weight * pulse_lift;
                    mix_rgb(&mut rgb, sc.config.heart.color, clamp(halo, 0.0, 0.78));
                }

                // Subtle glowing dark/crimson border around razor vertical Rage slit
                if prof.rage_slit > 0.15 && d_in < 0.22 {
                    let slit_rim = (-d_in / 0.09).exp() * prof.rage_slit;
                    mix_rgb(&mut rgb, iris.limbus, clamp(slit_rim * 0.48, 0.0, 0.58));
                    mix_rgb(&mut rgb, flush, clamp(slit_rim * 0.24, 0.0, 0.32));
                }

                lum = luma_01(rgb);
            }

            // Smooth limbal transition into sclera
            if rn > 0.965 {
                let k = sstep(0.965, 1.018, rn);
                rgb = lerp_rgb(rgb, s_rgb, k);
            }

            // ---- Feminine multi-layered anime-realistic catchlights (from `second-best-eye/`!) ----
            if is_fem && refl > 0.01 {
                let moist = clamp((0.82 + pose.moisture * 0.26) * refl, 0.0, 2.2);
                let spark = prof.sparkle;
                let is_warm = spark > 0.25 && prof.tear_rate < 0.2;
                let hi_col = if is_warm { C_WARM_HI } else { C_WHITE };

                let hx = (un + 0.42) * 0.82 + (vn + 0.34) * 0.57;
                let hy = -(un + 0.42) * 0.57 + (vn + 0.34) * 0.82;
                let hd1 = h2(hx / 0.22, hy / 0.145);
                let main_dot = (1.0 - sstep(0.56, 1.08, hd1)) * 1.12;
                let main_halo = (-hd1 * hd1 * 0.28).exp() * 0.18;

                let hd2 = h2((un - 0.42) / 0.098, (vn - 0.34) / 0.088);
                let sec_dot = (1.0 - sstep(0.50, 1.05, hd2)) * 0.94;
                let sec_halo = (-hd2 * hd2 * 0.45).exp() * 0.14;

                let hd3 = h2((un - 0.50) / 0.062, (vn + 0.20) / 0.062);
                let tri_dot = (1.0 - sstep(0.42, 1.02, hd3)) * (0.68 + spark * 0.42);

                let hd4 = h2((un + 0.20) / 0.052, (vn + 0.52) / 0.052);
                let micro_dot = (1.0 - sstep(0.42, 1.02, hd4)) * (0.56 + spark * 0.45);

                let sky_arc = (-((vn + 0.54 - un * un * 0.24) / 0.095).powi(2)).exp()
                    * (1.0 - sstep(0.14, 0.58, (un - 0.02).abs()))
                    * 0.18;

                let love_dot = if spark > 0.15 {
                    (1.0 - sstep(0.35, 1.0, h2(un + 0.34, vn - 0.42) / 0.068)) * spark * 0.72
                } else {
                    0.0
                };

                let hi = (main_dot
                    + main_halo
                    + sec_dot
                    + sec_halo
                    + tri_dot
                    + micro_dot
                    + sky_arc
                    + love_dot)
                    * moist;
                if hi > 0.005 {
                    mix_rgb(&mut rgb, hi_col, clamp(hi, 0.0, 0.99));
                    if hi > 0.40 {
                        reg = CellRegion::Catchlight;
                        lum = clamp(0.48 + hi * 0.55, 0.0, 1.0);
                        bg_factor = 0.28;
                        fg_boost = 1.22;
                    }
                }
            }
        }

        // ----------------------------------- Human Medial Caruncle (tear duct)
        if !is_entity && ap.t < 0.135 {
            let car_end = if is_masc { 0.112 } else { 0.088 };
            let c_mask = 1.0 - sstep(car_end * 0.55, car_end, ap.t);
            if c_mask > 0.01 {
                let plica = gauss(ap.t - car_end * 0.78, 0.016);
                let cy_mid = (ap.upper + ap.lower) * 0.5;
                let mound = gauss((y - cy_mid) / ((ap.lower - ap.upper) * 0.5).max(0.03), 0.72);
                mix_rgb(
                    &mut rgb,
                    skin.caruncle,
                    clamp(c_mask * (0.68 + 0.26 * mound), 0.0, 0.92),
                );
                mix_rgb(
                    &mut rgb,
                    skin.crease,
                    clamp((1.0 - mound) * c_mask * 0.38 + plica * 0.28, 0.0, 0.6),
                );
                let glint = gauss(
                    h2(
                        (ap.t - car_end * 0.46) / 0.022,
                        (y - (cy_mid - 0.008)) / 0.024,
                    ),
                    1.0,
                ) * clamp(refl, 0.0, 1.5)
                    * (0.65 + 0.35 * pose.moisture);
                if glint > 0.12 {
                    mix_rgb(&mut rgb, C_WHITE, clamp(glint * 0.85, 0.0, 0.92));
                }
                if c_mask > 0.42 {
                    reg = if glint > 0.55 {
                        CellRegion::Catchlight
                    } else {
                        CellRegion::Caruncle
                    };
                    lum = luma_01(rgb);
                    bg_factor = 0.32;
                }
            }
        }

        // ----------------------------------- Protruding Cornea Reflections (Entity & Masculine)
        if !is_fem && refl > 0.01 {
            let ccx = sc.f[0] * 0.46;
            let ccy = sc.f[1] * 0.46 + sc.iris_off_y;
            let rc = if is_entity { 0.64 } else { sc.iris_r * 1.12 };
            let cdx = x - ccx;
            let cdy = y - ccy;
            let cd = h2(cdx, cdy);
            if cd < rc {
                let cz = (rc * rc - cd * cd).sqrt();
                let w = 1.0 - sstep(0.76, 0.98, cd / rc);
                let cnx = cdx / rc;
                let cny = cdy / rc;
                let cnz = cz / rc;
                let moist = (0.78 + pose.moisture * 0.28) * refl;
                let hi_col = lerp_rgb(C_WHITE, C_WARM_HI, warm_glow * 0.55);

                if is_entity {
                    let spec_dot = (cnx * HALF[0] + cny * HALF[1] + cnz * HALF[2]).max(0.0);
                    let core = spec_dot.powf(280.0) * 1.45 * w;
                    let halo = spec_dot.powf(36.0) * 0.14 * w;
                    let rxr = 2.0 * cnz * cnx;
                    let ryr = 2.0 * cnz * cny;
                    let wx = 1.0 - sstep(0.08, 0.145, (rxr + 0.54).abs());
                    let wy = 1.0 - sstep(0.13, 0.21, (ryr + 0.46).abs());
                    let mullion = if (rxr + 0.54).abs() < 0.015 || (ryr + 0.46).abs() < 0.013 {
                        0.35
                    } else {
                        1.0
                    };
                    let win = wx * wy * mullion * 0.62 * w;
                    let pin = (cnx * 0.56 + cny * 0.52 + cnz * 0.64).max(0.0).powf(210.0) * 0.9 * w;
                    if pin > 0.004 {
                        mix_rgb(
                            &mut rgb,
                            if warm_glow > 0.2 { C_WARM_HI } else { C_FILL },
                            clamp(pin * 0.72 * refl, 0.0, 0.72),
                        );
                    }
                    let hi = (core + halo * 0.8 + win + pin * 0.72) * moist;
                    if hi > 0.002 {
                        mix_rgb(&mut rgb, hi_col, clamp(hi, 0.0, 0.98));
                        if hi > 0.32 {
                            reg = CellRegion::Catchlight;
                            lum = clamp(0.38 + hi * 0.7, 0.0, 1.0);
                            bg_factor = 0.22;
                            fg_boost = 1.18;
                            needs_aa = true;
                        }
                    }
                } else {
                    // Masculine (`best-eye/`): sleek curved studio-window + sky-arc + crisp pinpoint
                    let rxr = 2.0 * cnz * cnx;
                    let ryr = 2.0 * cnz * cny;
                    let sky_arc = gauss(ryr + 0.44 + rxr * rxr * 0.14, 0.16)
                        * (1.0 - sstep(0.48, 0.98, rxr.abs()))
                        * 0.11
                        * w
                        * clamp(refl, 0.0, 1.4);
                    if sky_arc > 0.002 {
                        mix_rgb(&mut rgb, C_SKY_VEIL, sky_arc);
                    }
                    let u = (rxr + 0.46) * 0.92 - (ryr + 0.32) * 0.39;
                    let v = (rxr + 0.46) * 0.39 + (ryr + 0.32) * 0.92;
                    let wx = 1.0 - sstep(0.145, 0.205, u.abs());
                    let wy = 1.0 - sstep(0.105, 0.16, v.abs());
                    let mullion = if (u - 0.015).abs() < 0.016 { 0.38 } else { 1.0 };
                    let win = wx * wy * mullion * 0.98 * w;
                    let spec_dot = (cnx * HALF[0] + cny * HALF[1] + cnz * HALF[2]).max(0.0);
                    let halo = spec_dot.powf(48.0) * 0.10 * w;
                    let pin = (1.0 - sstep(0.048, 0.088, h2(rxr - 0.48, ryr - 0.34))) * 0.90 * w;
                    let rim_glint =
                        gauss(h2((rxr - 0.60) / 0.12, (ryr + 0.22) / 0.055), 1.0) * 0.28 * w;
                    // Extra warm pinpoint shimmer when Love dilation is huge!
                    let love_pin = prof.love_dilate
                        * (1.0 - sstep(0.036, 0.072, h2(rxr + 0.38, ryr - 0.36)))
                        * 0.72
                        * w;
                    if pin > 0.004 {
                        mix_rgb(
                            &mut rgb,
                            if warm_glow > 0.2 { C_WARM_HI } else { C_FILL },
                            clamp(pin * 0.42 * refl, 0.0, 0.58),
                        );
                    }
                    let hi = (win + halo + pin * 0.85 + rim_glint + love_pin) * moist;
                    if hi > 0.002 {
                        mix_rgb(&mut rgb, hi_col, clamp(hi, 0.0, 0.99));
                        if hi > 0.30 {
                            reg = CellRegion::Catchlight;
                            lum = clamp(0.42 + hi * 0.68, 0.0, 1.0);
                            bg_factor = 0.28;
                            fg_boost = 1.22;
                            needs_aa = true;
                        }
                    }
                }
            }
        }

        // ----------------------------------- Wet Tear Meniscus & Pooled Tears
        let men_reach = 0.045 + pool_h;
        if d_low < men_reach {
            let env = 0.22 + 0.78 * gauss(x + 0.02, if is_entity { 0.72 } else { 0.88 });
            let base_tear = gauss(d_low - 0.012, if is_fem { 0.013 } else { 0.01 })
                * env
                * pose.moisture
                * (0.55 + 0.45 * refl);
            if pool > 0.03 && d_low < pool_h {
                let ripple = 0.01 * (x * 13.0 + pose.time * 2.4).sin() * pool;
                let top_edge = pool_h + ripple;
                let inside = 1.0 - sstep(top_edge - 0.024, top_edge + 0.008, d_low);
                let rim_line = gauss(d_low - (top_edge - 0.014), 0.012) * pool;
                let shimmer = 0.55 + 0.45 * (x * 7.5 - pose.time * 1.4).sin();
                mix_rgb(
                    &mut rgb,
                    C_TEAR_TINT,
                    clamp(inside * pool * 0.34, 0.0, 0.46),
                );
                mix_rgb(
                    &mut rgb,
                    C_WHITE,
                    clamp(
                        (rim_line * 0.78 * shimmer + gauss(d_low - 0.016, 0.015) * pool * 0.72)
                            * clamp(refl, 0.35, 1.5),
                        0.0,
                        0.94,
                    ),
                );
                if rim_line > 0.35 || (inside > 0.5 && d_low < 0.032) {
                    reg = if rim_line > 0.62 {
                        CellRegion::Tear
                    } else {
                        CellRegion::Meniscus
                    };
                    lum = clamp(0.45 + rim_line * 0.52 + pool * 0.25, 0.30, 0.98);
                    bg_factor = 0.36;
                    needs_aa = true;
                }
            } else if reg != CellRegion::Catchlight && base_tear > if is_fem { 0.34 } else { 0.42 }
            {
                mix_rgb(
                    &mut rgb,
                    C_WHITE,
                    clamp((base_tear - 0.30) * 0.88, 0.0, 0.76),
                );
                reg = CellRegion::Meniscus;
                lum = clamp(base_tear * 0.66, 0.24, 0.88);
                bg_factor = 0.24;
            }
        }

        if !is_entity && d_up < 0.026 {
            let tl = (1.0 - d_up / 0.026) * if is_fem { 0.72 } else { 0.65 };
            mix_rgb(&mut rgb, lash.core, tl * 0.72);
        }
    } else if is_entity {
        // =====================================================================
        // 2A. ENTITY FLOATING MUSCULAR MANTLE + VOID
        // =====================================================================
        let rad = h2(x, y);
        let theta = y.atan2(x);
        let outer_r = if rad < 2.35 {
            ov.sample_mantle_r(theta)
        } else {
            1.0
        };
        let u_body = rad / outer_r.max(0.1);

        if u_body <= 1.025 {
            let edge_alpha = 1.0 - sstep(0.93, 1.025, u_body);
            if edge_alpha > 0.01 {
                is_body = true;
                alpha = edge_alpha;
                let ca = theta.cos();
                let sa = theta.sin();
                let in_ap_x = ap.in_range;
                let is_upper_hood = in_ap_x && y <= ap.upper && y >= ap.upper_crease;
                let is_lower_hood = in_ap_x && y >= ap.lower && y <= ap.lower_crease;
                let tension = clamp(prof.hood_tension, 0.0, 1.3);
                let dome = clamp(u_body, 0.0, 1.0);
                let mut nx = ca * dome * 0.88;
                let mut ny = sa * dome * 0.88;
                let mut nz = (1.0 - nx * nx - ny * ny).max(0.08).sqrt();

                let pleat_warp = fbm2(x * 2.6 + 5.1, y * 2.6 + 11.3) * 1.4;
                let pleat = (theta * 30.0 + pleat_warp).sin();
                let pleat2 = (theta * 15.0 - pleat_warp * 0.7 + 1.4).sin();
                let pleat_mask = sstep(0.42, 0.74, u_body) * (1.0 - sstep(0.88, 1.0, u_body));
                let pleat_amp = (0.14 + tension * 0.24)
                    * pleat_mask
                    * params.mantle_pleats
                    * clamp(detail, 0.4, 1.5);

                let outer_crest = gauss(u_body - 0.84, 0.075);
                let mid_sulcus = gauss(u_body - 0.71, 0.055);
                let inner_crest = if in_ap_x {
                    gauss(y - ap.upper_crease, 0.048) * ap.su
                        + gauss(y - ap.lower_crease, 0.048) * ap.sl
                } else {
                    0.0
                };
                let crease_groove = if in_ap_x {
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
                let nl = (nx * nx + ny * ny + nz * nz).sqrt().max(1e-4);
                nx /= nl;
                ny /= nl;
                nz /= nl;

                let key = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]).max(0.0);
                let rim = (1.0 - nz).max(0.0).powf(1.8)
                    * (0.38 + 0.62 * (nx * RIM[0] + ny * RIM[1] + nz * RIM[2]).max(0.0));
                let spec_dot = (nx * HALF[0] + ny * HALF[1] + nz * HALF[2]).max(0.0);
                let spec = spec_dot.powi(12) * (0.24 + pose.moisture * 0.14) * refl;

                let mut sh = 0.26
                    + 0.62 * key
                    + rim * 0.56
                    + (pleat * 0.65 + pleat2 * 0.35) * pleat_amp * 0.72
                    + outer_crest * 0.16
                    - mid_sulcus * 0.20
                    - inner_crest * 0.09
                    - crease_groove * 0.30;

                let mut hood_mask = 0.0;
                if is_upper_hood {
                    let p = clamp(
                        (y - ap.upper_crease) / (ap.upper - ap.upper_crease).max(0.03),
                        0.0,
                        1.0,
                    );
                    hood_mask = clamp(ap.su * 1.9, 0.0, 1.0);
                    let bulge = gauss(
                        h2(
                            (x - sc.f[0] * 0.46) / 0.62,
                            (p - 0.52 - sc.f[1] * 0.3) / 0.62,
                        ),
                        1.0,
                    );
                    sh += hood_mask
                        * (-0.08 + 0.18 * (PI * p).sin() - 0.20 * p * p * p + 0.14 * bulge);
                } else if is_lower_hood {
                    let p = clamp(
                        (y - ap.lower) / (ap.lower_crease - ap.lower).max(0.03),
                        0.0,
                        1.0,
                    );
                    hood_mask = clamp(ap.sl * 1.9, 0.0, 1.0);
                    sh += hood_mask * (0.14 * (PI * clamp(p * 1.12, 0.0, 1.0)).sin() - 0.12 * p);
                }
                let cleft = gauss(
                    h2((x - ap.left_x + 0.10) / 0.24, (y - ap.midline) / 0.065),
                    1.0,
                )
                .max(gauss(
                    h2((x - ap.right_x - 0.10) / 0.24, (y - ap.midline) / 0.065),
                    1.0,
                ));
                sh -= cleft * 0.42;
                sh *= 0.42 + 0.58 * (1.0 - sstep(0.84, 1.01, u_body));
                sh += (fbm2(x * 4.2 + 19.3, y * 4.2 + 7.7) - 0.5) * 0.14 * detail;
                sh = clamp(sh, 0.0, 1.25);

                rgb = if sh < 0.42 {
                    lerp_rgb(org.deep, org.shadow, sh / 0.42)
                } else if sh < 0.78 {
                    lerp_rgb(org.shadow, org.base, (sh - 0.42) / 0.36)
                } else {
                    lerp_rgb(org.base, org.light, clamp((sh - 0.78) / 0.36, 0.0, 1.0))
                };

                let chroma_wave = fbm2(x * 3.1 - pose.time * 0.12, y * 3.1 + pose.time * 0.08);
                if chroma_wave > 0.48 {
                    let cm = (chroma_wave - 0.48) * 1.65;
                    mix_rgb(&mut rgb, org.chroma, clamp(cm * 0.48, 0.0, 0.55));
                    mix_rgb(&mut rgb, flush, clamp(cm * flush_amp * 0.62, 0.0, 0.68));
                }
                mix_rgb(
                    &mut rgb,
                    flush,
                    flush_amp * (0.14 + outer_crest * 0.18 + hood_mask * 0.12),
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

                if (0.60..0.96).contains(&u_body) {
                    let mut pap_hit = 0.0f32;
                    for (k, pa) in micro.papillae.iter().enumerate() {
                        let dx = x - ov.papilla_x[k];
                        let dy = y - ov.papilla_y[k];
                        if dx.abs() > pa.r * 1.4 || dy.abs() > pa.r * 1.4 {
                            continue;
                        }
                        let pd = h2(dx, dy) / pa.r;
                        if pd < 1.2 {
                            pap_hit = pap_hit.max((1.0 - sstep(0.2, 1.15, pd)) * pa.bright);
                        }
                    }
                    if pap_hit > 0.08 {
                        mix_rgb(&mut rgb, org.ridge, pap_hit * 0.62);
                        mix_rgb(&mut rgb, flush, pap_hit * flush_amp * 0.42);
                    }
                }
                if spec > 0.05 {
                    mix_rgb(&mut rgb, org.ridge, clamp(spec * 0.52, 0.0, 0.55));
                }

                // Muscular valve lip margin
                let d_up = (ap.upper - y).max(0.0);
                let d_low = (y - ap.lower).max(0.0);
                let lip = if in_ap_x {
                    (gauss(d_up - 0.016, 0.022) + gauss(d_low - 0.016, 0.022))
                        * (0.4 + 0.6 * ap.su.max(ap.sl))
                } else {
                    0.0
                };
                if lip > 0.08 {
                    mix_rgb(&mut rgb, org.sulcus, clamp(lip * 0.55, 0.0, 0.68));
                }

                lum = clamp(luma_01(rgb), 0.0, 1.0);
                bg_factor = 0.28 * edge_alpha;
                if lip > 0.46 {
                    reg = CellRegion::LidMargin;
                    edge_mag = edge_mag.max(lip);
                } else if crease_groove > 0.42 || mid_sulcus > 0.58 {
                    reg = CellRegion::Sulcus;
                    dir_x = -sa;
                    dir_y = ca;
                } else if outer_crest > 0.62 || (pleat > 0.65 && pleat_amp > 0.14) {
                    reg = CellRegion::MantleRidge;
                    dir_x = -sa;
                    dir_y = ca;
                    contrast = pleat.abs();
                } else if is_upper_hood || is_lower_hood {
                    reg = CellRegion::Lid;
                    dir_x = 1.0;
                    dir_y = if is_upper_hood {
                        ap.upper_slope
                    } else {
                        ap.lower_slope
                    } * 0.5;
                } else {
                    reg = CellRegion::Mantle;
                    dir_x = -sa;
                    dir_y = ca;
                }
                if u_body > 0.90 {
                    edge_mag = edge_mag.max((u_body - 0.90) / 0.10);
                    norm_x = ca;
                    norm_y = sa;
                    needs_aa = true;
                }
            }
        }
    } else if is_masc {
        // =====================================================================
        // 2B. MASCULINE PERIORBITAL STUDY (`best-eye/`)
        // =====================================================================
        let skin_alpha = masc_periorbital_alpha(x, y, params, ap);
        if skin_alpha > 0.008 {
            is_body = true;
            alpha = skin_alpha;
            let in_ap_x = ap.in_range;
            let tc = clamp(ap.t, 0.0, 1.0);
            let d_up = ap.upper - y;
            let d_low = y - ap.lower;
            let hood = clamp(params.hooding, 0.0, 1.25);

            let nx = clamp(x / 1.85, -0.9, 0.9);
            let ny = clamp((y + 0.04) / 1.25, -0.9, 0.9);
            let nz = (1.0 - nx * nx * 0.55 - ny * ny * 0.55).max(0.15).sqrt();
            let key = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]).max(0.0);

            let mut sh = 0.54 + 0.38 * key;
            // Subtle cool-satin rim specularity on deep-black skin so 3D orbital dome reads sharply!
            let spec_satin = (nx * HALF[0] + ny * HALF[1] + nz * HALF[2])
                .max(0.0)
                .powi(10)
                * skin.darkness
                * 0.42;
            sh += spec_satin;

            let is_mobile =
                ap.t > -0.02 && ap.t < 1.03 && y <= ap.upper + 0.01 && y >= ap.upper_crease;
            if is_mobile {
                let lid_span = (ap.upper - ap.upper_crease).max(0.03);
                let p = clamp((y - ap.upper_crease) / lid_span, 0.0, 1.0);
                let env = sstep(-0.02, 0.14, ap.t) * (1.0 - sstep(0.86, 1.03, ap.t));
                let bulge = gauss(
                    h2(
                        (x - sc.f[0] * 0.42) / 0.64,
                        (p - 0.5 - sc.f[1] * 0.25) / 0.55,
                    ),
                    1.0,
                );
                sh += env
                    * (-0.18 * (1.0 - p) * (0.5 + 0.6 * hood)
                        + 0.10 * (PI * p).sin()
                        + 0.12 * bulge
                        - 0.10 * p * p);
            }

            let d_crease = y - ap.upper_crease;
            let crease_w = 0.024 + 0.01 * hood;
            let crease_line = gauss(d_crease, crease_w) * ap.crease_mask;
            let hood_shadow = if d_crease > 0.0 {
                (-d_crease / (0.055 + 0.035 * hood)).exp() * ap.crease_mask * (0.34 + 0.22 * hood)
            } else {
                0.0
            };
            sh -= crease_line * 0.48 + hood_shadow;

            let fold_env = sstep(-0.22, 0.14, ap.t) * (1.0 - sstep(0.86, 1.22, ap.t));
            let above_crease = sstep(0.02, -0.05, d_crease);
            let cushion =
                gauss(d_crease + 0.075, 0.065) * above_crease * fold_env * (0.12 + 0.08 * hood);
            let medial_hollow = gauss(
                h2(
                    (x - ap.left_x - 0.08) / 0.52,
                    (y - ap.inner_y + 0.24) / 0.30,
                ),
                1.0,
            );
            let brow_shade = sstep(ap.brow_fold + 0.22, ap.brow_fold - 0.08, y)
                * fold_env
                * (0.32 + 0.26 * hood + prof.hood_tension * 0.12);
            sh += cushion - medial_hollow * 0.22 - brow_shade * (1.0 - skin.darkness * 0.35);

            if ap.t > -0.02 && ap.t < 1.02 && d_low > 0.0 {
                let env = sstep(-0.02, 0.16, ap.t) * (1.0 - sstep(0.84, 1.02, ap.t));
                let roll_span = (ap.lower_crease - ap.lower).max(0.06);
                let p = d_low / roll_span;
                sh += (gauss(p - 0.38, 0.22) * (0.09 + 0.12 * skin.darkness)
                    - gauss(p - 1.0, 0.20) * (0.18 + prof.lower_lift * 0.12))
                    * env;
            }

            let corner_shade = gauss(
                h2((x - ap.left_x + 0.04) / 0.18, (y - ap.inner_y) / 0.09),
                1.0,
            ) * 0.22
                + gauss(
                    h2((x - ap.right_x - 0.04) / 0.22, (y - ap.outer_y) / 0.09),
                    1.0,
                ) * 0.22;
            sh -= corner_shade;

            // Softer edge chiaroscuro roll-off for porcelain-white & deep-black extremes so they hold true tone!
            let roll_floor = lerp(0.28, 0.58, skin.paleness.max(skin.darkness * 0.85));
            let edge_falloff = roll_floor + (1.0 - roll_floor) * skin_alpha.powf(0.72);
            sh *= edge_falloff * lerp(0.92, 1.04, skin.paleness.max(skin.darkness * 0.7));
            if pose.lid < 0.35 {
                sh *= lerp(0.86, 1.0, pose.lid / 0.35);
            }
            if detail > 0.4 {
                sh += (fbm2(x * 7.5 + 11.2, y * 7.5 + 4.8) - 0.5) * 0.045 * detail;
            }
            sh = clamp(sh, 0.02, 1.24);

            rgb = if sh < 0.36 {
                lerp_rgb(skin.deep, skin.shadow, sh / 0.36)
            } else if sh < 0.72 {
                lerp_rgb(skin.shadow, skin.base, (sh - 0.36) / 0.36)
            } else if sh < 1.04 {
                lerp_rgb(skin.base, skin.light, (sh - 0.72) / 0.32)
            } else {
                lerp_rgb(
                    skin.light,
                    skin.highlight,
                    clamp((sh - 1.04) / 0.20, 0.0, 1.0),
                )
            };

            // Add delicate satin sheen along the upper orbital cushion on deep-black skin
            if skin.darkness > 0.2 {
                mix_rgb(
                    &mut rgb,
                    skin.highlight,
                    clamp(
                        (cushion * 1.4 + spec_satin * 0.85) * skin.darkness,
                        0.0,
                        0.55,
                    ),
                );
            }
            mix_rgb(
                &mut rgb,
                skin.blush,
                gauss(d_crease, 0.09) * ap.crease_mask * 0.14,
            );
            if crease_line > 0.05 {
                mix_rgb(&mut rgb, skin.crease, clamp(crease_line * 0.85, 0.0, 0.92));
            }
            if y < ap.brow_fold + 0.2 {
                let b_edge = sstep(ap.brow_fold + 0.18, ap.brow_fold - 0.10, y)
                    * fold_env
                    * (0.34 + 0.26 * hood);
                mix_rgb(
                    &mut rgb,
                    skin.deep,
                    clamp(b_edge * (1.0 - skin.paleness * 0.35), 0.0, 0.68),
                );
            }
            if prof.sclera_flush > 0.2 {
                mix_rgb(&mut rgb, flush, flush_amp * prof.sclera_flush * 0.14);
            } else if warm_glow > 0.1 {
                mix_rgb(&mut rgb, C_WARM_HI, warm_glow * 0.06);
            }
            if prof.heart_morph > 0.1 {
                mix_rgb(
                    &mut rgb,
                    skin.blush,
                    clamp(prof.heart_morph * 0.18, 0.0, 0.24),
                );
            }

            reg = CellRegion::Lid;
            dir_x = 1.0;
            dir_y = ap.upper_slope * 0.35;
            bg_factor = 0.28 * skin_alpha;
            fg_boost = 1.06;

            if crease_line > 0.42 {
                reg = CellRegion::Sulcus;
                edge_mag = edge_mag.max(crease_line * 0.85);
                let sl_len = h2(ap.upper_slope, 1.0);
                norm_x = ap.upper_slope / sl_len;
                norm_y = -1.0 / sl_len;
                bg_factor = 0.22 * skin_alpha;
                needs_aa = true;
            }

            if in_ap_x && (-0.004..0.052).contains(&d_low) {
                let wl_w = 0.025;
                let wl_env = sstep(0.03, 0.14, tc) * (1.0 - sstep(0.88, 0.99, tc));
                if d_low < wl_w * 1.15 {
                    let wl = (1.0 - sstep(wl_w * 0.55, wl_w * 1.15, d_low)) * wl_env;
                    mix_rgb(&mut rgb, skin.waterline, wl * 0.68);
                    let shine = gauss(d_low - wl_w * 0.38, wl_w * 0.24)
                        * wl_env
                        * (0.45 + 0.45 * pose.moisture)
                        * clamp(refl, 0.3, 1.4);
                    mix_rgb(&mut rgb, C_WHITE, clamp(shine * 0.42, 0.0, 0.72));
                    if wl > 0.45 {
                        reg = CellRegion::Waterline;
                        edge_mag = edge_mag.max(0.45);
                        needs_aa = true;
                    }
                }
                let ll_center = wl_w + 0.011;
                let ll_env = sstep(0.18, 0.48, tc) * (1.0 - sstep(0.88, 0.98, tc));
                let ll = gauss(d_low - ll_center, 0.01)
                    * ll_env
                    * 0.46
                    * clamp(params.lash_line, 0.2, 1.4);
                if ll > 0.04 {
                    mix_rgb(&mut rgb, lash.core, clamp(ll, 0.0, 0.72));
                }
            }

            under_rgb = rgb;
            under_alpha = skin_alpha;

            if skin.darkness > 0.25
                && in_ap_x
                && d_up > ap.lash_line_w * 0.7
                && d_up < ap.lash_line_w + 0.055
            {
                let rim_s = gauss(d_up - (ap.lash_line_w + 0.016), 0.016)
                    * sstep(0.06, 0.22, tc)
                    * (1.0 - sstep(0.84, 0.99, tc))
                    * skin.darkness;
                mix_rgb(&mut rgb, skin.highlight, clamp(rim_s * 0.52, 0.0, 0.58));
            }
            if in_ap_x && d_up >= -0.008 && d_up < ap.lash_line_w + 0.024 {
                let lw = ap.lash_line_w.max(0.014);
                let env = sstep(0.0, 0.06, tc) * (1.0 - 0.10 * sstep(0.95, 1.0, tc));
                let k = (1.0 - sstep(lw * 0.62, lw + 0.016, d_up.max(0.0))) * env;
                if k > 0.03 {
                    let liner_col = lerp_rgb(lash.core, [3.0, 3.0, 5.0], skin.darkness * 0.65);
                    mix_rgb(&mut rgb, liner_col, clamp(k * 0.97, 0.0, 0.99));
                    if k > 0.42 {
                        reg = CellRegion::LidMargin;
                        edge_mag = edge_mag.max(k * 0.92);
                        let sl_len = h2(ap.upper_slope, 1.0);
                        norm_x = ap.upper_slope / sl_len;
                        norm_y = -1.0 / sl_len;
                        dir_x = 1.0 / sl_len;
                        dir_y = ap.upper_slope / sl_len;
                        contrast = k;
                        needs_aa = true;
                    }
                }
            }
            let raw_lum = luma_01(rgb);
            lum = clamp(
                raw_lum
                    * if sc.is_pixel {
                        1.0
                    } else {
                        0.76 * skin_alpha.powf(0.82)
                    },
                0.0,
                1.0,
            );
        }
    } else if let Some(rig) = sc.fem_rig {
        // =====================================================================
        // 2C. FEMININE PERIORBITAL STUDY (`second-best-eye/`)
        // =====================================================================
        let show_brow = params.brow_visible;
        let (skin_alpha, ex, ey) = fem_periorbital_alpha(x, y, &rig, show_brow);
        if skin_alpha > 0.008 {
            is_body = true;
            alpha = skin_alpha;

            let snx = clamp(ex * 0.62, -0.88, 0.88);
            let sny = clamp(ey * 0.68, -0.88, 0.88);
            let snz = (1.0 - snx * snx - sny * sny).max(0.14).sqrt();
            let key = (snx * LIGHT[0] + sny * LIGHT[1] + snz * LIGHT[2]).max(0.0);
            let spec_satin = (snx * HALF[0] + sny * HALF[1] + snz * HALF[2])
                .max(0.0)
                .powi(10)
                * skin.darkness
                * 0.45;

            let mut sh = 0.62 + 0.36 * key + spec_satin;
            let in_ap_x = ap.in_range;
            let d_up = ap.upper - y;
            let d_low = y - ap.lower;
            let span_env = if in_ap_x {
                (PI * clamp(ap.t, 0.0, 1.0)).sin().max(0.0).powf(0.68)
            } else {
                0.0
            };

            let mut crease_line = 0.0f32;
            let mut hood_shadow = 0.0f32;
            let mut blush_amt = 0.0f32;

            if span_env > 0.004 {
                let d_crease = y - ap.upper_crease;
                let lid_open = 0.28 + 0.72 * pose.lid;
                crease_line = gauss(d_crease, 0.014) * span_env * lid_open;
                if d_up >= 0.0 {
                    let lid_band = (ap.upper - ap.upper_crease).max(0.05);
                    if d_crease >= 0.0 {
                        let p = clamp(d_crease / lid_band, 0.0, 1.0);
                        sh += span_env
                            * pose.lid
                            * ((0.14 + 0.14 * skin.darkness) * (PI * p).sin() - 0.16 * p * p);
                    } else {
                        let above = -d_crease;
                        hood_shadow =
                            gauss(above - 0.04, 0.12) * span_env * rig.hood_depth * 0.16 * lid_open;
                        sh -= hood_shadow;
                        sh += gauss(above - 0.26, 0.18)
                            * span_env
                            * (0.10 + 0.12 * skin.darkness)
                            * lid_open;
                    }
                }
                if d_low > 0.0 {
                    let cc = ((ap.lower_crease - ap.lower) * 0.45).max(0.05);
                    let cushion =
                        gauss(d_low - cc, 0.065) * span_env * (0.14 + 0.10 * skin.darkness);
                    let aegyo_shade = gauss(y - ap.lower_crease, 0.028) * span_env * 0.16;
                    sh += cushion - aegyo_shade;
                }
                if d_up > -0.02 {
                    blush_amt =
                        gauss(d_up - 0.06, 0.11) * sstep(0.22, 0.88, ap.t) * span_env * 0.30;
                }
                if d_low > 0.0 {
                    blush_amt = blush_amt.max(
                        gauss(d_low - 0.035, 0.065)
                            * (0.3 + 0.7 * sstep(0.45, 0.92, ap.t))
                            * span_env
                            * 0.18,
                    );
                }
                sh -= gauss(d_up - 0.012, 0.042) * span_env * (0.12 + 0.08 * pose.lid);
                sh -= gauss(d_low - 0.012, 0.034) * span_env * 0.09;
            }

            if pose.lid < 0.45 && y < ap.lower + 0.04 {
                let bulge = gauss(
                    h2(
                        (x - sc.f[0] * 0.44) / 0.56,
                        (y - (ap.upper - 0.22) - sc.f[1] * 0.24) / 0.34,
                    ),
                    1.0,
                );
                let closed_shade = gauss(y - (ap.upper - 0.02), 0.12) * span_env * 0.08;
                sh += (1.0 - pose.lid / 0.45) * (bulge * 0.16 - closed_shade);
            }

            let dx_out = x - rig.right_x;
            if (-0.06..0.30).contains(&dx_out) {
                let wt = sstep(-0.06, 0.04, dx_out) * (1.0 - sstep(0.06, 0.30, dx_out));
                let dy_out = y - (rig.outer_y - dx_out.max(0.0) * 0.12);
                let tail_shade = gauss(dy_out, 0.07) * wt * 0.24;
                blush_amt = blush_amt.max(tail_shade);
                sh -= tail_shade * 0.45;
            }

            let grain = (vnoise(x * 9.0 + 11.3, y * 9.0 + 5.7) - 0.5) * 0.026 * detail;
            sh = clamp(sh + grain, 0.22, 1.24);

            rgb = if sh < 0.45 {
                lerp_rgb(skin.deep, skin.shadow, sh / 0.45)
            } else if sh < 0.78 {
                lerp_rgb(skin.shadow, skin.base, (sh - 0.45) / 0.33)
            } else if sh < 1.04 {
                lerp_rgb(skin.base, skin.light, (sh - 0.78) / 0.26)
            } else {
                lerp_rgb(
                    skin.light,
                    skin.highlight,
                    clamp((sh - 1.04) / 0.20, 0.0, 0.75),
                )
            };

            if skin.darkness > 0.2 {
                mix_rgb(
                    &mut rgb,
                    skin.highlight,
                    clamp(spec_satin * 0.85 * skin.darkness, 0.0, 0.50),
                );
            }
            mix_rgb(&mut rgb, skin.blush, clamp(blush_amt, 0.0, 0.42));
            mix_rgb(&mut rgb, skin.crease, clamp(crease_line * 0.72, 0.0, 0.86));
            mix_rgb(&mut rgb, skin.shadow, clamp(hood_shadow * 0.65, 0.0, 0.55));
            if prof.sparkle > 0.2 && prof.tear_rate < 0.1 {
                let love_blush =
                    prof.sparkle * 0.18 * (1.0 - sstep(0.1, 0.7, h2(x * 0.6, (y - 0.22) * 1.1)));
                mix_rgb(&mut rgb, skin.blush, clamp(love_blush, 0.0, 0.30));
            }

            // Delicate lower waterline sheen
            if in_ap_x && (-0.002..0.032).contains(&d_low) {
                let wl_env = sstep(0.03, 0.14, ap.t) * (1.0 - sstep(0.88, 0.99, ap.t));
                let wl = (1.0 - sstep(0.012, 0.030, d_low.max(0.0))) * wl_env;
                mix_rgb(&mut rgb, skin.waterline, wl * 0.55);
                let shine =
                    gauss(d_low - 0.010, 0.007) * wl_env * (0.4 + 0.4 * pose.moisture) * refl;
                mix_rgb(&mut rgb, C_WHITE, clamp(shine * 0.42, 0.0, 0.68));
            }

            under_rgb = rgb;
            under_alpha = skin_alpha;

            // Luscious velvety tapered feminine eyeliner + sleek outer wing (`second-best-eye/`)
            let mut liner_cov = 0.0f32;
            let mut liner_dx = 1.0f32;
            let mut liner_dy = 0.0f32;
            let ll_scale = clamp(params.lash_line, 0.3, 1.5);
            if in_ap_x {
                let u_t = clamp(ap.t, 0.0, 1.0);
                let lid_thin = lerp(0.66, 1.0, pose.lid);
                let u_thick = lerp(0.020, 0.072, sstep(0.04, 0.56, u_t))
                    * (0.94 + 0.22 * sstep(0.68, 0.90, u_t))
                    * (1.0 - 0.22 * sstep(0.90, 1.0, u_t))
                    * lid_thin
                    * ll_scale;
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
                let l_thick = 0.022 * ll_scale;
                let l_vis = 0.68 * sstep(0.18, 0.84, u_t);
                if d_low >= -0.008 && d_low < l_thick * 1.65 && l_vis > 0.05 && pose.lid > 0.08 {
                    let lc = (1.0 - sstep(l_thick * 0.32, l_thick * 1.38, d_low.max(0.0))) * l_vis;
                    if lc > liner_cov {
                        liner_cov = lc;
                        liner_dy = ap.lower_slope;
                    }
                }
                if u_t < 0.09 && d_up.abs().min(d_low.abs()) < 0.024 {
                    liner_cov = liner_cov.max(0.68 * (1.0 - u_t / 0.09));
                }
            }

            let wing_mul = clamp(params.wing_length, 0.0, 1.6);
            let dx_w = x - rig.right_x;
            if wing_mul > 0.04 && dx_w >= -0.04 && dx_w < 0.34 * wing_mul {
                let lid_thin = lerp(0.66, 1.0, pose.lid);
                let w_len = 0.30 * wing_mul;
                let wt = clamp((dx_w + 0.04) / (w_len + 0.04), 0.0, 1.0);
                let wing_start_thick = 0.062 * lid_thin * ll_scale;
                let wing_y = rig.u3.y
                    - wing_start_thick * 0.32 * (1.0 - wt)
                    - (wt * 0.065 + wt * wt * 0.105) * lerp(0.15, 1.0, pose.lid.powf(0.8));
                let wing_thick = wing_start_thick * (1.0 - wt).powf(1.25);
                let wy = (y - wing_y).abs();
                if wy < wing_thick * 1.35 {
                    let wc =
                        (1.0 - sstep(wing_thick * 0.28, wing_thick * 1.28, wy)) * (1.0 - wt * 0.18);
                    if wc > liner_cov {
                        liner_cov = wc;
                        liner_dx = 1.0;
                        liner_dy = -0.58;
                    }
                }
            }

            if skin.darkness > 0.25 && in_ap_x && (0.04..0.11).contains(&d_up) {
                let rim_s = gauss(d_up - 0.068, 0.018) * span_env * skin.darkness;
                mix_rgb(&mut rgb, skin.highlight, clamp(rim_s * 0.48, 0.0, 0.55));
            }
            let is_liner = if liner_cov > 0.06 {
                let liner_col = lerp_rgb(lash.core, [3.0, 3.0, 5.0], skin.darkness * 0.65);
                mix_rgb(&mut rgb, liner_col, clamp(liner_cov * 0.97, 0.0, 0.99));
                liner_cov > 0.36
            } else {
                false
            };

            let mut brow_cov = 0.0f32;
            let mut brow_dx = 1.0f32;
            let mut brow_dy = 0.0f32;
            if show_brow {
                let (bc, bdx, bdy, bt) = rig.brow_coverage(x, y);
                if bc > 0.03 {
                    let diag = x * 0.88 + y * 0.48;
                    let fine = vnoise(diag * 34.0 + bt * 4.0, y * 14.0);
                    let hair = 0.86 + 0.14 * fine;
                    let head_feather = lerp(0.58, 1.0, sstep(0.02, 0.24, bt));
                    brow_cov = clamp(bc * hair * head_feather * 0.80, 0.0, 0.95);
                    brow_dx = bdx;
                    brow_dy = bdy;
                    let brow_col = lerp_rgb(skin.brow, lash.core, 0.35);
                    mix_rgb(&mut rgb, brow_col, brow_cov);
                }
            }

            let edge_fade = lerp(
                skin_alpha.powf(0.88),
                1.0,
                skin.paleness * 0.45 + skin.darkness * 0.35,
            );
            rgb[0] *= edge_fade;
            rgb[1] *= edge_fade;
            rgb[2] *= edge_fade;
            lum = clamp(
                luma_01(rgb)
                    * if sc.is_pixel {
                        1.0
                    } else {
                        0.82 * skin_alpha.powf(0.8)
                    },
                0.0,
                1.0,
            );
            if is_liner {
                reg = CellRegion::Lash;
                dir_x = liner_dx;
                dir_y = liner_dy;
                contrast = liner_cov;
                bg_factor = 0.42 * skin_alpha;
                fg_boost = 1.10;
            } else if brow_cov > 0.30 {
                reg = CellRegion::Brow;
                dir_x = brow_dx;
                dir_y = brow_dy;
                contrast = brow_cov;
                bg_factor = 0.38 * skin_alpha;
                fg_boost = 1.05;
            } else if crease_line > 0.44 {
                reg = CellRegion::Sulcus;
                dir_x = 1.0;
                dir_y = ap.upper_slope;
                bg_factor = 0.28 * skin_alpha;
            } else {
                reg = CellRegion::Lid;
                bg_factor = 0.28 * skin_alpha;
                fg_boost = 1.04;
            }
        }
    }

    // =========================================================================
    // 3. VOID FILAMENTS / SPORES
    // =========================================================================
    if !is_body {
        if is_entity && scov > 0.08 && (skind == 1 || skind == 2) {
            let is_cil = skind == 1;
            let a = clamp(scov, 0.0, 1.0);
            let rad = h2(x, y);
            let outer_r = if rad < 2.6 {
                ov.sample_mantle_r(y.atan2(x))
            } else {
                1.0
            };
            let fade = clamp(1.0 - (rad / outer_r - 1.0).max(0.0) * 1.15, 0.22, 1.0);
            rgb = org.cilia;
            mix_rgb(&mut rgb, org.ridge, 0.26);
            mix_rgb(
                &mut rgb,
                flush,
                flush_amp * if is_cil { 0.42 } else { 0.30 },
            );
            let vis = (0.48 + 0.78 * a) * fade * if is_cil { 1.02 } else { 0.92 };
            rgb[0] *= vis;
            rgb[1] *= vis;
            rgb[2] *= vis;
            alpha = clamp(a * fade, 0.0, 1.0);
            reg = if is_cil {
                CellRegion::Cilia
            } else {
                CellRegion::Filament
            };
            lum = clamp(a * fade * if is_cil { 0.78 } else { 0.62 }, 0.12, 0.92);
            if let Some(i) = ov_idx {
                dir_x = ov.strand_dx[i];
                dir_y = ov.strand_dy[i];
            }
            fg_boost = 1.05;
        } else if let Some(i) = ov_idx {
            let sp = ov.spore_cov[i];
            if sp > 0.16 {
                let sv = 0.42 + sp * 0.58;
                let base_c = if is_entity { org.cilia } else { iris.light };
                rgb = lerp_rgb(base_c, flush, flush_amp * 0.35 + 0.10);
                let k = sv * 0.72;
                rgb[0] *= k;
                rgb[1] *= k;
                rgb[2] *= k;
                alpha = clamp(sp * 0.85, 0.0, 1.0);
                reg = CellRegion::Spore;
                lum = sp * 0.62;
            }
        }
    }

    // =========================================================================
    // 4. HUMAN EYELASH OVERLAY (over skin, closed lid, and void tips)
    // =========================================================================
    if !is_entity && skind == 3 && scov > 0.04 {
        let allow_over_eye = !in_eye || pose.lid < 0.45 || y - ap.upper < 0.035;
        if allow_over_eye {
            let a = clamp(scov, 0.0, 1.0);
            if under_alpha == 0.0 && is_body {
                under_rgb = rgb;
                under_alpha = alpha;
            }
            let lash_col = lerp_rgb(
                lash.core,
                lash.sheen,
                clamp(stip * 0.32 + skin.darkness * 0.28, 0.0, 0.62),
            );
            if is_body {
                mix_rgb(&mut rgb, lash_col, clamp(a * 0.94, 0.0, 0.98));
                alpha = alpha.max(a);
            } else {
                rgb = lash_col;
                alpha = clamp(a * 0.92, 0.0, 1.0);
            }
            if a > 0.30 {
                reg = CellRegion::Lash;
                if let Some(i) = ov_idx {
                    dir_x = ov.strand_dx[i];
                    dir_y = ov.strand_dy[i];
                }
                contrast = contrast.max(a);
                lum = clamp(luma_01(rgb), 0.10, 0.95);
            }
        }
    }

    // =========================================================================
    // 5. OPTICAL TEARDROPS & GLISTENING WET TRAILS
    // =========================================================================
    if sc.has_tears {
        for slot in &pose.tears {
            let Some(d) = *slot else { continue };
            let drop_cy = d.origin_y + d.drop_y;
            let r_base = d.radius
                * if d.detached {
                    1.0
                } else {
                    0.45 + 0.55 * d.cling
                };
            if (x - d.origin_x).abs() > 0.28 || y < d.origin_y - 0.06 || y > drop_cy + r_base * 2.1
            {
                continue;
            }
            if d.drop_y > 0.04 && y >= d.origin_y - 0.01 && y <= drop_cy && d.trail_alpha > 0.02 {
                let ty = y - d.origin_y;
                let side_sign = if d.anchor_t < 0.45 { -1.0 } else { 1.0 };
                let trail_x = d.origin_x
                    + side_sign * 0.065 * clamp(ty * 1.4, 0.0, PI * 0.65).sin()
                    + (ty * 6.5 + d.phase).sin() * 0.016;
                let progress = clamp(ty / d.drop_y.max(0.04), 0.0, 1.0);
                let tw = r_base * lerp(0.22, 0.42, progress);
                let dx = x - trail_x;
                if dx.abs() < tw * 1.8 {
                    let surf_vis = clamp(alpha * 0.9 + 0.14 * progress.powf(2.2), 0.0, 1.0);
                    let tk = gauss(dx, tw) * d.trail_alpha * (0.38 + 0.62 * progress) * surf_vis;
                    let edge_shine =
                        gauss(dx + tw * 0.32, tw * 0.28) * d.trail_alpha * 0.68 * surf_vis;
                    mix_rgb(&mut rgb, C_TEAR_TINT, clamp(tk * 0.32, 0.0, 0.42));
                    mix_rgb(
                        &mut rgb,
                        C_WHITE,
                        clamp(edge_shine * (0.5 + 0.5 * clamp(refl, 0.4, 1.4)), 0.0, 0.74),
                    );
                    alpha = alpha.max(clamp(tk * 0.52 + edge_shine * 0.68, 0.0, 0.88));
                    if edge_shine > 0.32 || tk > 0.45 {
                        reg = CellRegion::Tear;
                        lum = clamp(0.26 + edge_shine * 0.62, 0.22, 0.88);
                        is_body = true;
                    }
                }
            }
            let sh_d = h2(
                (x - (d.x + r_base * 0.14)) / (r_base * 0.92),
                (y - (drop_cy + r_base * 0.52)) / (r_base * 0.62),
            );
            if sh_d < 1.25 && alpha > 0.1 && d.alpha > 0.05 {
                let k = 1.0 - 0.36 * (1.0 - sstep(0.2, 1.2, sh_d)) * d.alpha;
                rgb[0] *= k;
                rgb[1] *= k;
                rgb[2] *= k;
            }
            let stretch = if d.detached {
                1.38 + clamp(d.vy * 0.45, 0.0, 0.42)
            } else {
                1.05 + d.cling * 0.35
            };
            let ldy = (y - drop_cy) / (r_base * stretch);
            let taper = if ldy < 0.0 {
                clamp(1.0 + ldy * 0.68, 0.22, 1.0)
            } else {
                1.0 + 0.12 * (clamp(ldy, 0.0, 1.0) * PI).sin()
            };
            let ldx = (x - d.x) / (r_base * 0.86 * taper).max(0.012);
            let td = h2(ldx, ldy);
            if td < 1.08 && d.alpha > 0.02 {
                let mask = (1.0 - sstep(0.76, 1.06, td)) * d.alpha;
                let rim = gauss(td - 0.84, 0.18);
                let caust = gauss(h2(ldx - 0.10, ldy - 0.46), 0.42) * 0.85;
                let spec = (1.0 - sstep(0.14, 0.28, h2(ldx + 0.34, ldy + 0.12))) * 1.1;
                let mut trgb = lerp_rgb(
                    if is_body { rgb } else { sc.void_bg },
                    C_TEAR_TINT,
                    0.48 + rim * 0.28,
                );
                let dark_rim = gauss(td - 0.92, 0.09) * if ldy < 0.2 { 0.32 } else { 0.18 };
                trgb[0] *= 1.0 - dark_rim;
                trgb[1] *= 1.0 - dark_rim * 0.9;
                trgb[2] *= 1.0 - dark_rim * 0.7;
                let hi = clamp((caust * 0.55 + spec) * clamp(refl, 0.45, 1.5), 0.0, 1.0);
                trgb = lerp_rgb(trgb, C_WHITE, hi);
                rgb = lerp_rgb(rgb, trgb, mask);
                alpha = alpha.max(clamp(mask * (0.72 + rim * 0.28 + hi * 0.3), 0.0, 1.0));
                if mask > 0.35 {
                    reg = CellRegion::Tear;
                    edge_mag = edge_mag.max(rim * 0.9);
                    norm_x = ldx;
                    norm_y = ldy;
                    lum = clamp(0.36 + caust * 0.32 + spec * 0.65 + rim * 0.22, 0.22, 1.0);
                    bg_factor = bg_factor.max(0.35 * mask);
                    fg_boost = 1.2;
                    is_body = true;
                    needs_aa = true;
                }
            }
        }
    }

    if is_body {
        // Keep porcelain-white highlights pure & luminous without over-dimming at low ambient light
        let exp = if reg == CellRegion::Lid && (skin.paleness > 0.2 || skin.darkness > 0.2) {
            lerp(
                pose.exposure,
                pose.exposure.max(0.96),
                skin.paleness.max(skin.darkness * 0.85),
            )
        } else {
            pose.exposure
        };
        rgb[0] *= exp;
        rgb[1] *= exp;
        rgb[2] *= exp;
        under_rgb[0] *= exp;
        under_rgb[1] *= exp;
        under_rgb[2] *= exp;
        lum = clamp(lum * exp, 0.0, 1.0);
    }

    ShadedSample {
        rgb,
        under_rgb,
        under_alpha,
        alpha,
        reg: reg as u8,
        lum,
        edge_mag,
        dir_x,
        dir_y,
        norm_x,
        norm_y,
        contrast,
        bg_factor,
        fg_boost,
        needs_aa,
    }
}
