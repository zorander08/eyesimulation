//! Overlay rasterizer for 3D scleral veins, Entity cilia/filaments,
//! Masculine fine tapered lashes (`best-eye/`), Feminine velvety lash wedges (`second-best-eye/`),
//! and ambient drifting spores.

use crate::anatomy::entity::mantle_outer_radius;
use crate::anatomy::feminine::{eval_cubic, FeminineRig};
use crate::anatomy::{aperture_at, MicroAnatomy};
use crate::math::{clamp, lerp, sstep, PI, TAU};
use crate::types::{AnatomyId, AnatomyParams, EyeConfig, EyePose};

pub const MANTLE_LUT_N: usize = 256;

pub struct OverlayBuffers {
    pub w: usize,
    pub h: usize,
    pub vein_cov: Vec<f32>,
    pub vein_dx: Vec<f32>,
    pub vein_dy: Vec<f32>,
    pub strand_cov: Vec<f32>,
    pub strand_dx: Vec<f32>,
    pub strand_dy: Vec<f32>,
    /// `0 = none, 1 = entity cilium, 2 = entity filament, 3 = human lash`
    pub strand_kind: Vec<u8>,
    pub strand_tip: Vec<f32>,
    pub spore_cov: Vec<f32>,
    pub mantle_lut: [f32; MANTLE_LUT_N],
    pub papilla_x: Vec<f32>,
    pub papilla_y: Vec<f32>,
}

impl Default for OverlayBuffers {
    fn default() -> Self {
        Self {
            w: 0,
            h: 0,
            vein_cov: Vec::new(),
            vein_dx: Vec::new(),
            vein_dy: Vec::new(),
            strand_cov: Vec::new(),
            strand_dx: Vec::new(),
            strand_dy: Vec::new(),
            strand_kind: Vec::new(),
            strand_tip: Vec::new(),
            spore_cov: Vec::new(),
            mantle_lut: [0.0; MANTLE_LUT_N],
            papilla_x: Vec::new(),
            papilla_y: Vec::new(),
        }
    }
}

#[inline(always)]
fn sample_mantle_lut(lut: &[f32; MANTLE_LUT_N], theta: f32) -> f32 {
    let u = (theta.rem_euclid(TAU) / TAU) * MANTLE_LUT_N as f32;
    let i0 = (u as usize) & (MANTLE_LUT_N - 1);
    let i1 = (i0 + 1) & (MANTLE_LUT_N - 1);
    lerp(lut[i0], lut[i1], u - u.floor())
}

impl OverlayBuffers {
    pub fn ensure(&mut self, w: usize, h: usize) {
        let n = w * h;
        if self.w != w || self.h != h || self.vein_cov.len() != n {
            self.w = w;
            self.h = h;
            self.vein_cov.resize(n, 0.0);
            self.vein_dx.resize(n, 0.0);
            self.vein_dy.resize(n, 0.0);
            self.strand_cov.resize(n, 0.0);
            self.strand_dx.resize(n, 0.0);
            self.strand_dy.resize(n, 0.0);
            self.strand_kind.resize(n, 0);
            self.strand_tip.resize(n, 0.0);
            self.spore_cov.resize(n, 0.0);
        } else {
            self.vein_cov.fill(0.0);
            self.vein_dx.fill(0.0);
            self.vein_dy.fill(0.0);
            self.strand_cov.fill(0.0);
            self.strand_dx.fill(0.0);
            self.strand_dy.fill(0.0);
            self.strand_kind.fill(0);
            self.strand_tip.fill(0.0);
            self.spore_cov.fill(0.0);
        }
    }

    #[inline(always)]
    pub fn sample_mantle_r(&self, theta: f32) -> f32 {
        sample_mantle_lut(&self.mantle_lut, theta)
    }
}

#[allow(clippy::too_many_arguments)]
pub fn rasterise(
    ov: &mut OverlayBuffers,
    micro: &MicroAnatomy,
    pose: &EyePose,
    config: &EyeConfig,
    params: &AnatomyParams,
    fem_rig: Option<&FeminineRig>,
    f: [f32; 3],
    r_ax: [f32; 3],
    d_ax: [f32; 3],
    iris_off_y: f32,
    is_pixel: bool,
    detail: f32,
    gw: usize,
    gh: usize,
    cx: f32,
    cy: f32,
    scale: f32,
    ox: f32,
    oy: f32,
    step_x: f32,
    step_y: f32,
) {
    ov.ensure(gw, gh);
    let anatomy = config.anatomy;
    let is_entity = anatomy == AnatomyId::Entity;
    let is_fem = anatomy == AnatomyId::Feminine;
    let inv_sx = 1.0 / step_x.max(1e-4);
    let inv_sy = 1.0 / step_y.max(1e-4);

    if is_entity {
        for (i, slot) in ov.mantle_lut.iter_mut().enumerate() {
            let th = (i as f32 / MANTLE_LUT_N as f32) * TAU;
            *slot = mantle_outer_radius(th, pose, params);
        }
        if ov.papilla_x.len() != micro.papillae.len() {
            ov.papilla_x.resize(micro.papillae.len(), 0.0);
            ov.papilla_y.resize(micro.papillae.len(), 0.0);
        }
        for (i, pa) in micro.papillae.iter().enumerate() {
            let mr = ov.sample_mantle_r(pa.theta) * pa.u;
            ov.papilla_x[i] = pa.theta.cos() * mr;
            ov.papilla_y[i] = pa.theta.sin() * mr;
        }
    }

    // 1. 3D branching scleral capillaries rotated with eyeball
    let vein_mul = params.vein_amount * (0.35 + 0.65 * detail);
    let vein_base = if is_entity {
        0.20
    } else if is_fem {
        0.07
    } else {
        0.15
    };
    let vein_strength =
        vein_base * vein_mul + pose.profile.vein_flush * (0.48 + 0.36 * vein_mul.max(0.4));
    if pose.lid > 0.04 && vein_strength > 0.02 {
        for v in &micro.veins {
            let mut prev_x = 0.0f32;
            let mut prev_y = 0.0f32;
            let mut has_prev = false;
            for &[lx, ly] in &v.pts {
                let z = (1.24 * 1.24 - lx * lx - ly * ly).max(0.02).sqrt();
                let wx = r_ax[0] * lx + d_ax[0] * ly + f[0] * z;
                let wy = r_ax[1] * lx + d_ax[1] * ly + f[1] * z + iris_off_y;
                if has_prev {
                    let dx = wx - prev_x;
                    let dy = wy - prev_y;
                    let steps = if is_pixel { 9usize } else { 6usize };
                    for s in 0..=steps {
                        let t = s as f32 / steps as f32;
                        let x = lerp(prev_x, wx, t);
                        let y = lerp(prev_y, wy, t);
                        let fc = (cx + x * scale - ox) * inv_sx - 0.5;
                        let fr = (cy + y * scale - oy) * inv_sy - 0.5;
                        if is_pixel {
                            let c0 = fc.floor() as isize;
                            let r0 = fr.floor() as isize;
                            let fx = fc - c0 as f32;
                            let fy = fr - r0 as f32;
                            let val = v.w * vein_strength * 0.34;
                            for ry in 0..=1isize {
                                let rr = r0 + ry;
                                if rr < 0 || rr >= gh as isize {
                                    continue;
                                }
                                let wy2 = if ry == 0 { 1.0 - fy } else { fy };
                                for rx in 0..=1isize {
                                    let cc = c0 + rx;
                                    if cc < 0 || cc >= gw as isize {
                                        continue;
                                    }
                                    let w = val * wy2 * if rx == 0 { 1.0 - fx } else { fx };
                                    if w > 0.004 {
                                        let idx = rr as usize * gw + cc as usize;
                                        ov.vein_cov[idx] = (ov.vein_cov[idx] + w).min(1.4);
                                    }
                                }
                            }
                        } else {
                            let c = fc.round() as isize;
                            let r = fr.round() as isize;
                            if c >= 0 && r >= 0 && c < gw as isize && r < gh as isize {
                                let idx = r as usize * gw + c as usize;
                                ov.vein_cov[idx] += v.w * vein_strength * 0.38;
                                ov.vein_dx[idx] += dx * 20.0;
                                ov.vein_dy[idx] += dy * 20.0;
                            }
                        }
                    }
                }
                prev_x = wx;
                prev_y = wy;
                has_prev = true;
            }
        }
    }

    let mut stamp_soft =
        |x: f32, y: f32, radius_world: f32, a: f32, dx: f32, dy: f32, kind: u8, tip: f32| {
            let fc = (cx + x * scale - ox) * inv_sx - 0.5;
            let fr = (cy + y * scale - oy) * inv_sy - 0.5;
            if !is_pixel {
                let c = fc.round() as isize;
                let r = fr.round() as isize;
                if c >= 0 && r >= 0 && c < gw as isize && r < gh as isize {
                    let idx = r as usize * gw + c as usize;
                    if a > ov.strand_cov[idx] {
                        ov.strand_cov[idx] = a;
                        ov.strand_dx[idx] = dx * 30.0;
                        ov.strand_dy[idx] = dy * 30.0;
                        ov.strand_kind[idx] = kind;
                        ov.strand_tip[idx] = tip;
                    }
                }
                return;
            }
            let raw_rad_px = radius_world * scale * inv_sx;
            let thin_atten = if raw_rad_px < 0.42 {
                clamp(raw_rad_px / 0.42, 0.28, 1.0)
            } else {
                1.0
            };
            let rad_px = raw_rad_px.max(0.34);
            let reach = rad_px + 0.85;
            let aspect = step_y / step_x.max(1e-4);
            let reach_y = reach / aspect.max(0.25);
            let c_min = (fc - reach).floor().max(0.0) as usize;
            let c_max = ((fc + reach).ceil().max(0.0) as usize).min(gw.saturating_sub(1));
            let r_min = (fr - reach_y).floor().max(0.0) as usize;
            let r_max = ((fr + reach_y).ceil().max(0.0) as usize).min(gh.saturating_sub(1));
            for r in r_min..=r_max {
                let py = (r as f32 - fr) * aspect;
                let row_off = r * gw;
                for c in c_min..=c_max {
                    let px = c as f32 - fc;
                    let dist = (px * px + py * py).sqrt();
                    if dist >= reach {
                        continue;
                    }
                    let cov = clamp(
                        1.0 - sstep((rad_px - 0.5).max(0.0), rad_px + 0.58, dist),
                        0.0,
                        1.0,
                    ) * a
                        * thin_atten;
                    let idx = row_off + c;
                    if cov > ov.strand_cov[idx] {
                        ov.strand_cov[idx] = cov;
                        ov.strand_dx[idx] = dx * 30.0;
                        ov.strand_dy[idx] = dy * 30.0;
                        ov.strand_kind[idx] = kind;
                        ov.strand_tip[idx] = tip;
                    }
                }
            }
        };

    let t = pose.time;

    if is_entity && config.show_filaments {
        let flare = clamp(pose.profile.cilia_flare, 0.0, 1.35);
        let f_len = clamp(params.filament_length, 0.25, 1.65);
        let inert_x = clamp(-pose.vel_yaw * 0.04, -0.14, 0.14);
        let inert_y = clamp(-pose.vel_pitch * 0.04, -0.12, 0.12);

        for ci in &micro.cilia {
            let mr = sample_mantle_lut(&ov.mantle_lut, ci.theta);
            let ca = ci.theta.cos();
            let sa = ci.theta.sin();
            let rx = ca * mr * 0.97;
            let ry = sa * mr * 0.97;
            let len = ci.len * (0.72 + flare * 0.68) * f_len;
            let sway = (t * (1.2 + flare * 1.4) + ci.theta * 7.0).sin() * 0.14;
            let dir_a = ci.theta + ci.bend * (1.0 - flare * 0.45) + sway;
            let ux = dir_a.cos();
            let uy = dir_a.sin();
            let steps = if is_pixel { 14usize } else { 10usize };
            let mut px = rx;
            let mut py = ry;
            for s in 1..=steps {
                let u = s as f32 / steps as f32;
                let bend = u * u * ci.bend * 0.045;
                let x = rx + ux * len * u - sa * bend + inert_x * u * 0.28;
                let y = ry + uy * len * u + ca * bend + inert_y * u * 0.28;
                let a = ci.weight * (1.0 - u * 0.78);
                stamp_soft(x, y, 0.008 * (1.0 - u * 0.6), a, x - px, y - py, 1, u);
                px = x;
                py = y;
            }
        }

        for fi in &micro.filaments {
            let mr = sample_mantle_lut(&ov.mantle_lut, fi.theta) * 0.98;
            let ca = fi.theta.cos();
            let sa = fi.theta.sin();
            let rx = ca * mr;
            let ry = sa * mr;
            let len = fi.len * (0.85 + flare * 0.4 + pose.breath * 0.05) * f_len;
            let steps = if is_pixel { 36usize } else { 24usize };
            let mut px = rx;
            let mut py = ry;
            for s in 1..=steps {
                let u = s as f32 / steps as f32;
                let wave = (t * fi.freq + fi.phase - u * 3.6).sin() * (0.04 + u * 0.085);
                let arc = fi.curve * u * u * 0.26;
                let perp = wave + arc;
                let x = rx + ca * len * u - sa * perp + inert_x * u * u * 1.05;
                let y = ry + sa * len * u + ca * perp + inert_y * u * u * 1.05;
                let a = fi.weight * (1.0 - u * 0.88).powf(1.05);
                stamp_soft(x, y, 0.01 * (1.0 - u * 0.65), a, x - px, y - py, 2, u);
                px = x;
                py = y;
            }
        }
    } else if anatomy == AnatomyId::Masculine {
        // Masculine (`best-eye/`): subtle tapered outer wing + 68 fine laterally-swept lashes
        let len_mul = clamp(params.lash_length, 0.0, 1.7);
        let dens_mul = clamp(params.lash_density, 0.0, 1.5) * (0.55 + 0.45 * detail);
        let curl_mul = clamp(params.lash_curl, 0.25, 1.7);
        let low_mul = clamp(params.lower_lashes, 0.0, 1.6);
        let lid = clamp(pose.lid, 0.0, 1.0);
        let ref_ap = aperture_at(0.0, pose, anatomy, params, None);
        let span = ref_ap.right_x - ref_ap.left_x;

        let wing = clamp(params.wing_length, 0.0, 1.6) * 0.45;
        if wing > 0.04 && params.lash_line > 0.05 {
            let start_x = ref_ap.left_x + span * 0.84;
            let start_ap = aperture_at(start_x, pose, anatomy, params, None);
            let end_ap = aperture_at(ref_ap.right_x - 0.008, pose, anatomy, params, None);
            let w_len = 0.12 * wing;
            let lift_y = lerp(0.015, -0.04, lid.powf(0.78)) * wing;
            let p0x = start_x;
            let p0y = start_ap.upper - start_ap.lash_line_w * 0.42;
            let p1x = ref_ap.right_x + w_len * 0.18;
            let p1y = end_ap.upper - end_ap.lash_line_w * 0.32;
            let p2x = ref_ap.right_x + w_len;
            let p2y = end_ap.upper + lift_y;
            let w_steps = if is_pixel { 32usize } else { 18usize };
            let root_thick = 0.017 * clamp(params.lash_line, 0.3, 1.5);
            let mut px = p0x;
            let mut py = p0y;
            for s in 1..=w_steps {
                let u = s as f32 / w_steps as f32;
                let iu = 1.0 - u;
                let x = iu * iu * p0x + 2.0 * iu * u * p1x + u * u * p2x;
                let y = iu * iu * p0y + 2.0 * iu * u * p1y + u * u * p2y;
                let th = root_thick * (1.0 - u).powf(1.25);
                let a = clamp((1.0 - u.powf(2.1)) * 0.96, 0.0, 1.0);
                stamp_soft(x, y, th, a, x - px, y - py, 3, u * 0.85);
                px = x;
                py = y;
            }
        }

        if len_mul > 0.02 && dens_mul > 0.02 {
            let dens_thresh = clamp(dens_mul / 1.15, 0.0, 1.2);
            let extra_scale = if dens_mul > 1.05 {
                1.0 + (dens_mul - 1.05) * 0.35
            } else {
                1.0
            };
            let alert_lift = clamp((pose.profile.aperture_open - 1.0) * 0.25, -0.08, 0.12);
            for ls in &micro.masc_lashes {
                if ls.priority > dens_thresh {
                    continue;
                }
                if ls.lower && low_mul <= 0.02 {
                    continue;
                }
                let rx = ref_ap.left_x + span * ls.t;
                let ap = aperture_at(rx, pose, anatomy, params, None);
                let ry = if ls.lower {
                    ap.lower + 0.028
                } else {
                    ap.upper - ap.lash_line_w * 0.28
                };
                let mut len = ls.len * len_mul * if ls.lower { low_mul } else { 1.0 };
                if !ls.lower {
                    let mid_dip = 1.0 - 0.32 * (PI * lid).sin();
                    len *= mid_dip * (0.86 + 0.14 * lid);
                } else {
                    len *= 0.65 + 0.35 * lid;
                }
                if len < 0.015 {
                    continue;
                }
                let mut ang = ls.angle;
                let mut curl = ls.curl * curl_mul;
                if !ls.lower {
                    let closed_ang = lerp(2.02, 0.42, ls.t.powf(0.85));
                    let closed_curl = if ls.t < 0.4 {
                        0.18
                    } else {
                        lerp(0.05, -0.32, (ls.t - 0.4) / 0.6)
                    };
                    let open_k = lid.powf(0.72);
                    ang = lerp(closed_ang.sin(), ang.sin() - alert_lift, open_k).atan2(lerp(
                        closed_ang.cos(),
                        ang.cos(),
                        open_k,
                    ));
                    curl = lerp(closed_curl, curl, open_k);
                }
                let steps = if is_pixel {
                    ((len * scale * inv_sx * 1.45).ceil() as usize).max(12)
                } else {
                    ((len * 42.0).ceil() as usize).max(8)
                };
                let ds = len / steps as f32;
                let mut x = rx;
                let mut y = ry;
                let root_th = ls.thick * extra_scale * if is_pixel { 1.0 } else { 1.15 };
                for s in 1..=steps {
                    let u = s as f32 / steps as f32;
                    let cur_ang = ang + curl * u.powf(1.28);
                    let dx = cur_ang.cos() * ds;
                    let dy = cur_ang.sin() * ds;
                    x += dx;
                    y += dy;
                    let th = root_th * (1.0 - u).powf(1.12);
                    let a = ls.weight * (1.0 - u.powf(1.95) * 0.92);
                    stamp_soft(x, y, th, a, dx, dy, 3, u);
                }
            }
        }
    } else if let Some(rig) = fem_rig {
        // Feminine (`second-best-eye/`): velvety tapered anime-realistic sweeping lash wedges!
        let len_mul = clamp(params.lash_length, 0.0, 1.7);
        let dens = clamp(params.lash_density, 0.0, 1.5);
        let low_mul = clamp(params.lower_lashes, 0.0, 1.6);
        let open_factor = sstep(0.08, 0.56, pose.lid);
        let steps = if is_pixel { 34usize } else { 18usize };
        let world_thick_base = 0.027 * (0.75 + 0.25 * dens);
        for (i, la) in micro.fem_lashes.iter().enumerate() {
            if dens < 0.92 && ((i * 7) % 10) as f32 * 0.1 > dens {
                continue;
            }
            if !la.upper && low_mul <= 0.02 {
                continue;
            }
            let s0 = la.t;
            let (rx, ry) = if la.upper {
                (
                    eval_cubic(rig.u0.x, rig.u1.x, rig.u2.x, rig.u3.x, s0),
                    eval_cubic(rig.u0.y, rig.u1.y, rig.u2.y, rig.u3.y, s0) - 0.016,
                )
            } else {
                (
                    eval_cubic(rig.l0.x, rig.l1.x, rig.l2.x, rig.l3.x, s0),
                    eval_cubic(rig.l0.y, rig.l1.y, rig.l2.y, rig.l3.y, s0) + 0.014,
                )
            };
            let base_dir = if la.upper {
                -PI * 0.5 + la.angle
            } else {
                PI * 0.5 - la.angle * 0.68
            };
            let closed_dir = if la.upper {
                PI * 0.5 - la.angle * 0.76
            } else {
                base_dir
            };
            let ang = lerp(closed_dir, base_dir, open_factor);
            let len = la.len
                * len_mul
                * if la.upper {
                    lerp(0.76, 1.0, open_factor)
                } else {
                    lerp(0.28, 1.0, open_factor) * low_mul
                };
            if len < 0.01 {
                continue;
            }
            let ux = ang.cos();
            let uy = ang.sin();
            let sweep_x = if la.upper {
                lerp(-0.18, 0.58, la.t)
            } else {
                lerp(-0.08, 0.42, la.t)
            };
            let sweep_y = if la.upper {
                lerp(-0.28, -0.68, open_factor)
                    * (1.0 + la.curl * 0.5 * clamp(params.lash_curl, 0.4, 1.6))
            } else {
                -0.22
            };
            let mut px = rx;
            let mut py = ry;
            for s in 1..=steps {
                let u = s as f32 / steps as f32;
                let curve = u * u * len * 0.62;
                let x = rx + ux * len * u + sweep_x * curve;
                let y = ry + uy * len * u + sweep_y * curve;
                let width_taper = (1.0 - u).powf(1.38);
                let alpha_taper = (1.0 - u * 0.88).powf(0.72);
                let alpha = clamp(
                    la.cluster * alpha_taper * if la.upper { 1.0 } else { 0.72 },
                    0.0,
                    1.0,
                );
                let rad_world =
                    world_thick_base * la.thick * width_taper * if la.upper { 1.0 } else { 0.62 };
                stamp_soft(x, y, rad_world, alpha, x - px, y - py, 3, u);
                px = x;
                py = y;
            }
        }
    }

    // 3. Ambient drifting spores
    if config.show_spores {
        let count = if is_entity {
            micro.spores.len()
        } else {
            28.min(micro.spores.len())
        };
        for sp in &micro.spores[..count] {
            let sx = sp.x + (t * 0.28 + sp.phase).sin() * 0.24 + sp.vx * (t * 0.13).sin();
            let sy = sp.y + (t * 0.23 + sp.phase * 1.3).cos() * 0.18 + sp.vy * (t * 0.11).cos();
            let c = ((cx + sx * scale - ox) * inv_sx).floor() as isize;
            let r = ((cy + sy * scale - oy) * inv_sy).floor() as isize;
            if c >= 0 && r >= 0 && c < gw as isize && r < gh as isize {
                let twinkle = 0.45 + 0.55 * (t * 1.1 + sp.phase * 2.1).sin();
                let sc = if is_entity { 1.0 } else { 0.58 };
                let idx = r as usize * gw + c as usize;
                ov.spore_cov[idx] = ov.spore_cov[idx].max(sp.size * twinkle * sc);
            }
        }
    }
}
