//! Unified EyeRenderer: single scene & state -> Pixel RGB (Half-Block ▀/▄ or HD) and
//! 8 symbolic ASCII/Unicode engines, with zero per-frame heap churn after warm-up,
//! edge-aware anti-aliasing, Bayer dithering, and TrueColor/ANSI-256/ANSI-16/text export.

use crate::anatomy::{
    build_masculine_rig, entity_aperture_at, eval_cubic, feminine_aperture_at, mantle_outer_radius,
    masculine_aperture_at, AnatomyAssets, ApertureSlice, MasculineRig,
};
use crate::glyphs::{pick_glyph, CompiledCustomRamp};
use crate::math::{bayer4, clamp, hash2, lerp, sstep, PI_F, TAU_F};
use crate::palettes::{
    apply_color_grade, iris_by_id, lash_by_id, organism_by_id, resolve_backdrop_rgb,
    transform_color, write_ansi_code,
};
use crate::shader::{
    shade_entity, shade_feminine, shade_masculine, FrameCtx, SampleOut, TearAnchor,
};
use crate::skins::resolve_skin;
use crate::types::{
    AnatomyId, CellFillMode, CellRegion, ColorModeId, EyeConfig, EyePose, PixelSubMode,
    RenderModeId, RenderView, Rgb,
};

const MANTLE_LUT_N: usize = 256;

pub struct EyeRenderer {
    pub assets: AnatomyAssets,
    pub cols: usize,
    pub rows: usize,
    pub pix_w: usize,
    pub pix_h: usize,
    pub last_is_pixel: bool,
    pub last_void_bg: Rgb,

    // ASCII cell outputs (size = cols * rows)
    pub chars: Vec<u32>,
    pub region: Vec<u8>,
    pub fg: Vec<u8>,     // RGB triplets (cols * rows * 3)
    pub bg: Vec<u8>,     // RGB triplets (cols * rows * 3)
    pub has_bg: Vec<u8>, // 0 or 1

    // Pixel RGB output (size = pix_w * pix_h * 4 RGBA for zero-copy JS ImageData!)
    pub rgba: Vec<u8>,
    rgba_tmp: Vec<u8>,
    pix_reg: Vec<u8>,

    // Reusable per-sample overlay buffers
    strand_cov: Vec<f32>,
    strand_dx: Vec<f32>,
    strand_dy: Vec<f32>,
    strand_kind: Vec<u8>,
    vein_cov: Vec<f32>,
    vein_dx: Vec<f32>,
    vein_dy: Vec<f32>,
    spore_cov: Vec<f32>,

    cell_hash: Vec<f32>,
    mantle_lut: [f32; MANTLE_LUT_N],
    papilla_x: Vec<f32>,
    papilla_y: Vec<f32>,
    col_x: Vec<f32>,
    col_ap: Vec<ApertureSlice>,
    tears: Vec<TearAnchor>,

    custom_raw: String,
    custom_sort: bool,
    custom_invert: bool,
    custom_ramp: CompiledCustomRamp,

    prev_ansi_lines: Vec<String>,
    pub scale: f32,
    pub cx: f32,
    pub cy: f32,
    pub ox: f32,
    pub oy: f32,
    pub step_x: f32,
    pub step_y: f32,
}

impl Default for EyeRenderer {
    fn default() -> Self {
        Self::new()
    }
}

impl EyeRenderer {
    pub fn new() -> Self {
        let assets = AnatomyAssets::build();
        let pap_len = assets.papillae.len();
        Self {
            assets,
            cols: 0,
            rows: 0,
            pix_w: 0,
            pix_h: 0,
            last_is_pixel: true,
            last_void_bg: [6.0, 7.0, 9.0],
            chars: Vec::new(),
            region: Vec::new(),
            fg: Vec::new(),
            bg: Vec::new(),
            has_bg: Vec::new(),
            rgba: Vec::new(),
            rgba_tmp: Vec::new(),
            pix_reg: Vec::new(),
            strand_cov: Vec::new(),
            strand_dx: Vec::new(),
            strand_dy: Vec::new(),
            strand_kind: Vec::new(),
            vein_cov: Vec::new(),
            vein_dx: Vec::new(),
            vein_dy: Vec::new(),
            spore_cov: Vec::new(),
            cell_hash: Vec::new(),
            mantle_lut: [1.0; MANTLE_LUT_N],
            papilla_x: vec![0.0; pap_len],
            papilla_y: vec![0.0; pap_len],
            col_x: Vec::new(),
            col_ap: Vec::new(),
            tears: Vec::with_capacity(4),
            custom_raw: "@ # $ % & * + = - / \\ | ~ ^ < >".to_string(),
            custom_sort: true,
            custom_invert: false,
            custom_ramp: CompiledCustomRamp::default(),
            prev_ansi_lines: Vec::new(),
            scale: 280.0,
            cx: 0.0,
            cy: 0.0,
            ox: 0.0,
            oy: 0.0,
            step_x: 6.0,
            step_y: 10.0,
        }
    }

    pub fn set_custom_glyphs(&mut self, raw: &str, auto_sort: bool, invert: bool) {
        if self.custom_raw == raw && self.custom_sort == auto_sort && self.custom_invert == invert {
            return;
        }
        self.custom_raw = raw.to_string();
        self.custom_sort = auto_sort;
        self.custom_invert = invert;
        self.custom_ramp = CompiledCustomRamp::compile(raw, auto_sort, invert);
    }

    fn ensure_ascii(&mut self, cols: usize, rows: usize) {
        if self.cols == cols && self.rows == rows && self.chars.len() == cols * rows {
            return;
        }
        self.cols = cols;
        self.rows = rows;
        let n = cols * rows;
        self.chars.resize(n, ' ' as u32);
        self.region.resize(n, 0);
        self.fg.resize(n * 3, 0);
        self.bg.resize(n * 3, 0);
        self.has_bg.resize(n, 0);
        self.cell_hash.resize(n, 0.0);
        for r in 0..rows {
            for c in 0..cols {
                self.cell_hash[r * cols + c] = hash2((c as i32) * 3 + 11, (r as i32) * 7 + 5);
            }
        }
        self.prev_ansi_lines.clear();
    }

    fn ensure_pixel(&mut self, pw: usize, ph: usize) {
        if self.pix_w == pw && self.pix_h == ph && self.rgba.len() == pw * ph * 4 {
            return;
        }
        self.pix_w = pw;
        self.pix_h = ph;
        let n = pw * ph;
        self.rgba.resize(n * 4, 255);
        self.rgba_tmp.resize(n * 4, 255);
        self.pix_reg.resize(n, 0);
    }

    fn ensure_overlay(&mut self, sw: usize, sh: usize) {
        let n = sw * sh;
        if self.strand_cov.len() != n {
            self.strand_cov.resize(n, 0.0);
            self.strand_dx.resize(n, 0.0);
            self.strand_dy.resize(n, 0.0);
            self.strand_kind.resize(n, 0);
            self.vein_cov.resize(n, 0.0);
            self.vein_dx.resize(n, 0.0);
            self.vein_dy.resize(n, 0.0);
            self.spore_cov.resize(n, 0.0);
        }
        self.strand_cov.fill(0.0);
        self.strand_dx.fill(0.0);
        self.strand_dy.fill(0.0);
        self.strand_kind.fill(0);
        self.vein_cov.fill(0.0);
        self.vein_dx.fill(0.0);
        self.vein_dy.fill(0.0);
        self.spore_cov.fill(0.0);

        if self.col_x.len() != sw {
            self.col_x.resize(sw, 0.0);
            self.col_ap.resize(sw, ApertureSlice::default());
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn rasterise(
        &mut self,
        sw: usize,
        sh: usize,
        pose: &EyePose,
        config: &EyeConfig,
        masc_rig: Option<&MasculineRig>,
        f: Rgb,
        r_ax: Rgb,
        d_ax: Rgb,
        is_pixel: bool,
    ) {
        let anatomy = config.anatomy;
        let params = &config.anatomy_params[anatomy.index()];
        let cx = self.cx;
        let cy = self.cy;
        let ox = self.ox;
        let oy = self.oy;
        let scale = self.scale;
        let sx = self.step_x;
        let sy = self.step_y;
        let inv_sx = 1.0 / sx;
        let inv_sy = 1.0 / sy;
        let iris_y_off = masc_rig.map(|r| r.iris_y_offset).unwrap_or(0.0);

        // 1. 3D branching scleral capillaries
        let vein_strength = match anatomy {
            AnatomyId::Entity => {
                (0.22 + pose.profile.vein_flush * 0.72) * clamp(config.detail, 0.3, 1.6)
            }
            AnatomyId::Masculine => {
                (0.06 + pose.profile.vein_flush * 0.62)
                    * clamp(config.detail, 0.3, 1.6)
                    * clamp(params.capillaries, 0.0, 1.6)
            }
            AnatomyId::Feminine => {
                let rage_b = if pose.profile.vein_flush > 0.65 {
                    (pose.profile.vein_flush - 0.65) * 1.35
                } else {
                    0.0
                };
                let cap_m = (params.capillaries * 0.62).max(if params.capillaries > 0.05 {
                    rage_b
                } else {
                    0.0
                });
                (0.14 + pose.profile.vein_flush * 0.95) * cap_m
            }
        };
        let is_love = (pose.profile.love_weight + pose.profile.heart_weight) > 0.15;
        if pose.lid > 0.04 && vein_strength > 0.04 && !(anatomy.is_human() && is_love) {
            let v_steps = if is_pixel { 9 } else { 6 };
            for v in &self.assets.veins {
                let mut prev = [0.0f32; 2];
                let mut has_prev = false;
                for &[lx, ly] in &v.pts {
                    let z = (1.22 * 1.22 - lx * lx - ly * ly).max(0.02).sqrt();
                    let wx = r_ax[0] * lx + d_ax[0] * ly + f[0] * z;
                    let wy = r_ax[1] * lx + d_ax[1] * ly + f[1] * z + iris_y_off;
                    if has_prev {
                        let dx = wx - prev[0];
                        let dy = wy - prev[1];
                        for s in 0..=v_steps {
                            let u = s as f32 / v_steps as f32;
                            let x = lerp(prev[0], wx, u);
                            let y = lerp(prev[1], wy, u);
                            let c = ((cx + x * scale - ox) * inv_sx - 0.5).round() as i32;
                            let r = ((cy + y * scale - oy) * inv_sy - 0.5).round() as i32;
                            if c >= 0 && r >= 0 && (c as usize) < sw && (r as usize) < sh {
                                let idx = (r as usize) * sw + (c as usize);
                                self.vein_cov[idx] += v.w * vein_strength * 0.40;
                                self.vein_dx[idx] += dx * 20.0;
                                self.vein_dy[idx] += dy * 20.0;
                            }
                        }
                    }
                    prev = [wx, wy];
                    has_prev = true;
                }
            }
        }

        let t = pose.time;
        let sample_lut = |lut: &[f32; MANTLE_LUT_N], theta: f32| -> f32 {
            let mut u = theta * (1.0 / TAU_F);
            u -= u.floor();
            let ff = u * MANTLE_LUT_N as f32;
            let i0 = (ff as usize) & (MANTLE_LUT_N - 1);
            let i1 = (i0 + 1) & (MANTLE_LUT_N - 1);
            lerp(lut[i0], lut[i1], ff - ff.floor())
        };

        match anatomy {
            AnatomyId::Entity => {
                for (i, slot) in self.mantle_lut.iter_mut().enumerate() {
                    *slot =
                        mantle_outer_radius((i as f32 / MANTLE_LUT_N as f32) * TAU_F, pose, params);
                }
                for (k, pa) in self.assets.papillae.iter().enumerate() {
                    let mr = sample_lut(&self.mantle_lut, pa.theta) * pa.u;
                    self.papilla_x[k] = pa.theta.cos() * mr;
                    self.papilla_y[k] = pa.theta.sin() * mr;
                }
                if config.show_filaments && params.lash_density > 0.05 {
                    let flare = clamp(pose.profile.cilia_flare, 0.0, 1.35);
                    let inert_x = clamp(-pose.vel_yaw * 0.04, -0.14, 0.14);
                    let inert_y = clamp(-pose.vel_pitch * 0.04, -0.12, 0.12);
                    let skip = if params.lash_density < 0.7 { 2 } else { 1 };
                    for (ci_idx, ci) in self.assets.cilia.iter().enumerate() {
                        if ci_idx % skip != 0 {
                            continue;
                        }
                        let mr = sample_lut(&self.mantle_lut, ci.theta);
                        let (sa, ca) = ci.theta.sin_cos();
                        let rx = ca * mr * 0.97;
                        let ry = sa * mr * 0.97;
                        let len = ci.len * params.lash_length * (0.72 + flare * 0.68);
                        if len < 0.01 {
                            continue;
                        }
                        let sway = (t * (1.2 + flare * 1.4) + ci.theta * 7.0).sin() * 0.14;
                        let dir_a = ci.theta + ci.bend * (1.0 - flare * 0.45) + sway;
                        let (uy, ux) = dir_a.sin_cos();
                        let steps = if is_pixel { 14 } else { 10 };
                        let mut px = rx;
                        let mut py = ry;
                        for s in 1..=steps {
                            let u = s as f32 / steps as f32;
                            let bend = u * u * ci.bend * 0.045;
                            let x = rx + ux * len * u - sa * bend + inert_x * u * 0.28;
                            let y = ry + uy * len * u + ca * bend + inert_y * u * 0.28;
                            let a = ci.weight * (1.0 - u * 0.78);
                            let c = ((cx + x * scale - ox) * inv_sx - 0.5).round() as i32;
                            let r = ((cy + y * scale - oy) * inv_sy - 0.5).round() as i32;
                            if c >= 0 && r >= 0 && (c as usize) < sw && (r as usize) < sh {
                                let idx = (r as usize) * sw + (c as usize);
                                if a > self.strand_cov[idx] {
                                    self.strand_cov[idx] = a;
                                    self.strand_dx[idx] = (x - px) * 30.0;
                                    self.strand_dy[idx] = (y - py) * 30.0;
                                    self.strand_kind[idx] = 1;
                                }
                            }
                            px = x;
                            py = y;
                        }
                    }
                    for fi in &self.assets.filaments {
                        let mr = sample_lut(&self.mantle_lut, fi.theta) * 0.98;
                        let (sa, ca) = fi.theta.sin_cos();
                        let rx = ca * mr;
                        let ry = sa * mr;
                        let len = fi.len
                            * (0.45 + 0.55 * params.lash_length)
                            * (0.85 + flare * 0.4 + pose.breath * 0.05);
                        let steps = if is_pixel { 32 } else { 24 };
                        let mut px = rx;
                        let mut py = ry;
                        for s in 1..=steps {
                            let u = s as f32 / steps as f32;
                            let wave =
                                (t * fi.freq + fi.phase - u * 3.6).sin() * (0.04 + u * 0.085);
                            let perp = wave + fi.curve * u * u * 0.26;
                            let x = rx + ca * len * u - sa * perp + inert_x * u * u * 1.05;
                            let y = ry + sa * len * u + ca * perp + inert_y * u * u * 1.05;
                            let a = fi.weight * (1.0 - u * 0.88).powf(1.05);
                            let c = ((cx + x * scale - ox) * inv_sx - 0.5).round() as i32;
                            let r = ((cy + y * scale - oy) * inv_sy - 0.5).round() as i32;
                            if c >= 0 && r >= 0 && (c as usize) < sw && (r as usize) < sh {
                                let idx = (r as usize) * sw + (c as usize);
                                if a > self.strand_cov[idx] {
                                    self.strand_cov[idx] = a;
                                    self.strand_dx[idx] = (x - px) * 30.0;
                                    self.strand_dy[idx] = (y - py) * 30.0;
                                    self.strand_kind[idx] = 2;
                                }
                            }
                            px = x;
                            py = y;
                        }
                    }
                }
            }
            AnatomyId::Masculine => {
                // Exact v2 Masculine `stampSoftLash` rasterization
                if let Some(rig) = masc_rig {
                    let len_mul = params.lash_length;
                    let dens = clamp(params.lash_density, 0.0, 1.5);
                    if len_mul > 0.02 && dens > 0.02 {
                        let open_factor = sstep(0.08, 0.56, pose.lid);
                        let steps = if is_pixel { 32 } else { 18 };
                        let px_per_world = scale * inv_sy;
                        let world_thick_base = 0.015 * (0.75 + 0.25 * dens);
                        let aspect = sx * inv_sy;
                        for (i, la) in self.assets.masc_lashes.iter().enumerate() {
                            if dens < 0.92 && (((i * 7) % 10) as f32 / 10.0) > dens {
                                continue;
                            }
                            let rx = if la.upper {
                                eval_cubic(rig.u0.x, rig.u1.x, rig.u2.x, rig.u3.x, la.t)
                            } else {
                                eval_cubic(rig.l0.x, rig.l1.x, rig.l2.x, rig.l3.x, la.t)
                            };
                            let ry = if la.upper {
                                eval_cubic(rig.u0.y, rig.u1.y, rig.u2.y, rig.u3.y, la.t) - 0.016
                            } else {
                                eval_cubic(rig.l0.y, rig.l1.y, rig.l2.y, rig.l3.y, la.t) + 0.014
                            };
                            let base_dir = if la.upper {
                                -PI_F * 0.5 + la.angle
                            } else {
                                PI_F * 0.5 - la.angle * 0.68
                            };
                            let closed_dir = if la.upper {
                                PI_F * 0.5 - la.angle * 0.76
                            } else {
                                base_dir
                            };
                            let ang = lerp(closed_dir, base_dir, open_factor);
                            let len = la.len
                                * len_mul
                                * if la.upper {
                                    lerp(0.76, 1.0, open_factor)
                                } else {
                                    lerp(0.28, 1.0, open_factor)
                                };
                            if len < 0.01 {
                                continue;
                            }
                            let (uy, ux) = ang.sin_cos();
                            let sweep_x = if la.upper {
                                lerp(-0.18, 0.58, la.t)
                            } else {
                                lerp(-0.08, 0.42, la.t)
                            };
                            let sweep_y = if la.upper {
                                lerp(-0.28, -0.68, open_factor) * 0.42
                            } else {
                                0.0
                            };
                            let mut px = rx;
                            let mut py = ry;
                            for s in 1..=steps {
                                let u = s as f32 / steps as f32;
                                let curve = u * u * len * 0.62;
                                let x = rx + ux * len * u + sweep_x * curve;
                                let y = ry + uy * len * u + sweep_y * curve;
                                let width_taper = (1.0 - u).powf(1.55);
                                let alpha = clamp(
                                    la.cluster
                                        * (1.0 - u * 0.88).powf(0.72)
                                        * if la.upper { 1.0 } else { 0.72 },
                                    0.0,
                                    1.0,
                                );
                                let rad_px = (if is_pixel { 0.36f32 } else { 0.48 }).max(
                                    world_thick_base
                                        * la.thick
                                        * width_taper
                                        * px_per_world
                                        * if la.upper { 1.0 } else { 0.62 },
                                );
                                let fcol = (cx + x * scale - ox) * inv_sx - 0.5;
                                let frow = (cy + y * scale - oy) * inv_sy - 0.5;
                                let rad = ((rad_px + 0.65).ceil() as i32).min(3);
                                let c_min = (fcol.floor() as i32 - rad).max(0) as usize;
                                let c_max =
                                    ((fcol.ceil() as i32 + rad).min(sw as i32 - 1)).max(0) as usize;
                                let r_min = (frow.floor() as i32 - rad).max(0) as usize;
                                let r_max =
                                    ((frow.ceil() as i32 + rad).min(sh as i32 - 1)).max(0) as usize;
                                for r in r_min..=r_max {
                                    let dyp = r as f32 - frow;
                                    let ro = r * sw;
                                    for c in c_min..=c_max {
                                        let dxp = (c as f32 - fcol) * aspect;
                                        let dist = (dxp * dxp + dyp * dyp).sqrt();
                                        let w = 1.0
                                            - sstep((rad_px - 0.55).max(0.05), rad_px + 0.72, dist);
                                        let val = alpha * w;
                                        if val > 0.04 {
                                            let idx = ro + c;
                                            if val > self.strand_cov[idx] {
                                                self.strand_cov[idx] = val;
                                                self.strand_dx[idx] = (x - px) * 30.0;
                                                self.strand_dy[idx] = (y - py) * 30.0;
                                                self.strand_kind[idx] = 3;
                                            }
                                        }
                                    }
                                }
                                px = x;
                                py = y;
                            }
                        }
                    }
                }
            }
            AnatomyId::Feminine => {
                // Exact v3 Feminine 5-strand feathered lashes with `stampStrandAA`
                let density = clamp(params.lash_density, 0.0, 1.6);
                let len_scale = clamp(params.lash_length, 0.15, 1.8);
                let curl_scale = clamp(params.lash_curl, 0.0, 1.6);
                let lid = clamp(pose.lid, 0.0, 1.0);
                if density > 0.05 && len_scale > 0.15 {
                    let ref_ap = feminine_aperture_at(0.0, pose, params);
                    let span = ref_ap.right_x - ref_ap.left_x;
                    let thick_boost = lerp(0.75, 1.18, clamp(density / 1.3, 0.0, 1.0))
                        * (0.75 + 0.25 * params.eyeliner_weight);
                    for (i, la) in self.assets.fem_lashes.iter().enumerate() {
                        if density < 0.75 && la.tier == 1 && i % 2 == 1 {
                            continue;
                        }
                        if density < 0.40 && la.tier == 1 {
                            continue;
                        }
                        let rx = ref_ap.left_x + la.t * span;
                        let ap = feminine_aperture_at(rx, pose, params);
                        if !ap.in_range {
                            continue;
                        }
                        let ry = if la.upper {
                            ap.upper - 0.008
                        } else {
                            ap.lower + 0.024
                        };
                        let (base_angle, curl_dir, len) = if la.upper {
                            let open_a = -PI_F * 0.5 + la.fan;
                            let closed_a = PI_F * 0.5 - la.fan * 0.58;
                            let ba = lerp(closed_a, open_a, sstep(0.08, 0.85, lid));
                            let cd = lerp(-0.55, 1.0, sstep(0.12, 0.88, lid));
                            let l = la.len
                                * len_scale
                                * lerp(0.84, 1.0, (lid * 2.0 - 1.0).abs() * 0.45 + 0.55);
                            (ba, cd, l)
                        } else {
                            (
                                PI_F * 0.5 - la.fan,
                                -1.0,
                                la.len * len_scale * (0.45 + 0.55 * lid),
                            )
                        };
                        let steps = if is_pixel {
                            ((len * 95.0).round() as usize).max(12)
                        } else {
                            ((len * 45.0).round() as usize).max(7)
                        };
                        let step_len = len / steps as f32;
                        let mut px = rx;
                        let mut py = ry;
                        let fan_sign = if la.fan >= 0.0 { 0.85 } else { -0.85 };
                        let kind = if la.upper { 3u8 } else { 4u8 };
                        for s in 1..=steps {
                            let u = s as f32 / steps as f32;
                            let ang =
                                base_angle + la.curl * curl_scale * curl_dir * u * u * fan_sign;
                            let lift_y = if la.upper && curl_dir > 0.0 {
                                -(u * PI_F * 0.85).sin() * la.curl * curl_scale * 0.022
                                    / steps as f32
                                    * 2.2
                            } else {
                                0.0
                            };
                            let x = px + ang.cos() * step_len;
                            let y = py + ang.sin() * step_len + lift_y;
                            let taper = (1.0 - u).powf(1.28);
                            let hw = la.width * thick_boost * (0.14 + 0.86 * taper);
                            let a = la.weight
                                * (0.18 + 0.82 * (1.0 - u).powf(0.92))
                                * clamp(density, 0.5, 1.15);
                            let fcol = (cx + x * scale - ox) * inv_sx - 0.5;
                            let frow = (cy + y * scale - oy) * inv_sy - 0.5;
                            if !is_pixel {
                                let c = fcol.round() as i32;
                                let r = frow.round() as i32;
                                if c >= 0 && r >= 0 && (c as usize) < sw && (r as usize) < sh {
                                    let idx = (r as usize) * sw + (c as usize);
                                    if a > self.strand_cov[idx] {
                                        self.strand_cov[idx] = a;
                                        self.strand_dx[idx] = (x - px) * 30.0;
                                        self.strand_dy[idx] = (y - py) * 30.0;
                                        self.strand_kind[idx] = kind;
                                    }
                                }
                            } else {
                                let rad_px_x = (hw * scale * inv_sx).max(0.68);
                                let rad_px_y = (hw * scale * inv_sy).max(0.68);
                                let rx_i = (rad_px_x + 0.8).ceil() as i32;
                                let ry_i = (rad_px_y + 0.8).ceil() as i32;
                                let c0 = (fcol.floor() as i32 - rx_i).max(0) as usize;
                                let c1 = ((fcol.ceil() as i32 + rx_i).min(sw as i32 - 1)).max(0)
                                    as usize;
                                let r0 = (frow.floor() as i32 - ry_i).max(0) as usize;
                                let r1 = ((frow.ceil() as i32 + ry_i).min(sh as i32 - 1)).max(0)
                                    as usize;
                                let inv_rx = 1.0 / rad_px_x;
                                let inv_ry = 1.0 / rad_px_y;
                                for r in r0..=r1 {
                                    let dyp = (r as f32 - frow) * inv_ry;
                                    let ro = r * sw;
                                    for c in c0..=c1 {
                                        let dxp = (c as f32 - fcol) * inv_rx;
                                        let d = (dxp * dxp + dyp * dyp).sqrt();
                                        if d > 1.55 {
                                            continue;
                                        }
                                        let cov = a * (1.0 - sstep(0.32, 1.48, d));
                                        let idx = ro + c;
                                        if cov > self.strand_cov[idx] {
                                            self.strand_cov[idx] = cov;
                                            self.strand_dx[idx] = (x - px) * 30.0;
                                            self.strand_dy[idx] = (y - py) * 30.0;
                                            self.strand_kind[idx] = kind;
                                        }
                                    }
                                }
                            }
                            px = x;
                            py = y;
                        }
                    }
                }
            }
        }

        // Ambient drifting spores
        if config.show_spores && (anatomy == AnatomyId::Entity || anatomy == AnatomyId::Masculine) {
            let count = if anatomy == AnatomyId::Entity {
                self.assets.spores.len()
            } else {
                24
            };
            let sc_mul = if anatomy == AnatomyId::Entity {
                1.0
            } else {
                0.52
            };
            for sp in &self.assets.spores[..count] {
                let x = sp.x + (t * 0.28 + sp.phase).sin() * 0.24 + sp.vx * (t * 0.13).sin();
                let y = sp.y + (t * 0.23 + sp.phase * 1.3).cos() * 0.18 + sp.vy * (t * 0.11).cos();
                let c = ((cx + x * scale - ox) * inv_sx).floor() as i32;
                let r = ((cy + y * scale - oy) * inv_sy).floor() as i32;
                if c >= 0 && r >= 0 && (c as usize) < sw && (r as usize) < sh {
                    let twinkle = 0.42 + 0.58 * (t * 1.1 + sp.phase * 2.1).sin();
                    let idx = (r as usize) * sw + (c as usize);
                    self.spore_cov[idx] = self.spore_cov[idx].max(sp.size * twinkle * sc_mul);
                }
            }
        }

        // Precompute teardrop world anchors
        self.tears.clear();
        if pose.tear_count > 0 {
            let ref_ap = match anatomy {
                AnatomyId::Entity => entity_aperture_at(0.0, pose, params),
                AnatomyId::Masculine => masc_rig
                    .map(|r| masculine_aperture_at(0.0, r, pose))
                    .unwrap_or_default(),
                AnatomyId::Feminine => feminine_aperture_at(0.0, pose, params),
            };
            let span = ref_ap.right_x - ref_ap.left_x;
            for i in 0..pose.tear_count {
                let td = &pose.tears[i];
                let ax = ref_ap.left_x + td.anchor_t * span;
                let ap = match anatomy {
                    AnatomyId::Entity => entity_aperture_at(ax, pose, params),
                    AnatomyId::Masculine => masc_rig
                        .map(|r| masculine_aperture_at(ax, r, pose))
                        .unwrap_or_default(),
                    AnatomyId::Feminine => feminine_aperture_at(ax, pose, params),
                };
                let ay = ap.lower + 0.008;
                let r_scale = 0.55 + 0.45 * sstep(0.0, 1.0, td.swell);
                self.tears.push(TearAnchor {
                    ax,
                    ay,
                    cx: ax + td.x_offset,
                    cy: ay + td.y_offset,
                    rx: td.radius * r_scale * 0.88,
                    ry: td.radius * r_scale * 1.34,
                    alpha: td.alpha * clamp(0.45 + 0.55 * td.swell, 0.0, 1.0),
                    swell: td.swell,
                });
            }
        }
    }

    pub fn shade(
        &mut self,
        cols: usize,
        rows: usize,
        view: RenderView,
        pose: &EyePose,
        config: &EyeConfig,
    ) {
        let is_pixel = config.render_mode.is_pixel();
        self.last_is_pixel = is_pixel;

        let (sw, sh, step_x, step_y, ox, oy) = if is_pixel {
            if config.pixel_mode == PixelSubMode::Hd {
                let target_px = clamp(view.cell_w * 0.42, 1.8, 4.6);
                let pw = clamp((view.w / target_px).floor(), 48.0, 520.0) as usize;
                let mut ph = clamp((view.h / target_px).floor(), 28.0, 340.0) as usize;
                if ph & 1 == 1 {
                    ph = ph.saturating_sub(1).max(2);
                }
                self.ensure_pixel(pw, ph);
                self.cols = pw;
                self.rows = ph / 2;
                (pw, ph, view.w / pw as f32, view.h / ph as f32, 0.0, 0.0)
            } else {
                let pw = cols.max(16);
                let ph = (rows * 2).max(16);
                let sx = view.cell_w;
                let sy = view.cell_h * 0.5;
                self.ensure_pixel(pw, ph);
                self.cols = pw;
                self.rows = rows;
                (
                    pw,
                    ph,
                    sx,
                    sy,
                    (view.w - pw as f32 * sx) * 0.5,
                    (view.h - ph as f32 * sy) * 0.5,
                )
            }
        } else {
            let cw = cols.max(16);
            let rh = rows.max(8);
            self.ensure_ascii(cw, rh);
            (
                cw,
                rh,
                view.cell_w,
                view.cell_h,
                (view.w - cw as f32 * view.cell_w) * 0.5,
                (view.h - rh as f32 * view.cell_h) * 0.5,
            )
        };

        self.step_x = step_x;
        self.step_y = step_y;
        self.ox = ox;
        self.oy = oy;

        let anatomy = config.anatomy;
        let params = &config.anatomy_params[anatomy.index()];

        // Exact framing scale & center from each preferred source!
        match anatomy {
            AnatomyId::Masculine => {
                let fh = if params.brow_visible { 2.72 } else { 2.38 };
                self.scale = (view.w / 4.28).min(view.h / fh) * view.zoom;
                self.cx = view.w * 0.5 + pose.tremor_x * self.scale * 0.4;
                self.cy = view.h * (if params.brow_visible { 0.54 } else { 0.505 })
                    + pose.tremor_y * self.scale * 0.4
                    + pose.breath * 2.0;
            }
            AnatomyId::Feminine => {
                self.scale = (view.w / 3.72).min(view.h / 2.38) * view.zoom;
                self.cx = view.w * 0.5
                    + pose.tremor_x * self.scale * 0.45
                    + (pose.time * 0.37).sin() * 1.0;
                self.cy = view.h * 0.5
                    + self.scale * 0.08
                    + pose.tremor_y * self.scale * 0.45
                    + pose.breath * 1.6;
            }
            AnatomyId::Entity => {
                self.scale = (view.w / 4.25).min(view.h / 2.68) * view.zoom;
                self.cx = view.w * 0.5
                    + pose.tremor_x * self.scale * 0.45
                    + (pose.time * 0.37).sin() * 2.4;
                self.cy = view.h * 0.5 + pose.tremor_y * self.scale * 0.45 + pose.breath * 4.2;
            }
        }
        self.scale = self.scale.max(10.0);

        let (void_bg, halo_rgb) = resolve_backdrop_rgb(config.color_mode, config.backdrop_id);
        self.last_void_bg = void_bg;

        let (syaw, cyaw) = pose.yaw.sin_cos();
        let (spitch, cpitch) = pose.pitch.sin_cos();
        let f: Rgb = [syaw * cpitch, spitch, cyaw * cpitch];
        let r_ax: Rgb = [cyaw, 0.0, -syaw];
        let d_ax: Rgb = [
            f[1] * r_ax[2] - f[2] * r_ax[1],
            f[2] * r_ax[0] - f[0] * r_ax[2],
            f[0] * r_ax[1] - f[1] * r_ax[0],
        ];

        let masc_rig = if anatomy == AnatomyId::Masculine {
            Some(build_masculine_rig(params, pose))
        } else {
            None
        };

        self.ensure_overlay(sw, sh);
        self.rasterise(
            sw,
            sh,
            pose,
            config,
            masc_rig.as_ref(),
            f,
            r_ax,
            d_ax,
            is_pixel,
        );

        let inv_scale = 1.0 / self.scale;
        for c in 0..sw {
            let x = (ox + (c as f32 + 0.5) * step_x - self.cx) * inv_scale;
            self.col_x[c] = x;
            self.col_ap[c] = match anatomy {
                AnatomyId::Entity => entity_aperture_at(x, pose, params),
                AnatomyId::Masculine => masculine_aperture_at(x, masc_rig.as_ref().unwrap(), pose),
                AnatomyId::Feminine => feminine_aperture_at(x, pose, params),
            };
        }

        let lash_info = lash_by_id(config.lash_color_id);
        let skin = resolve_skin(
            config.skin_id,
            &config.skin_adjust,
            Some(lash_info.core),
            config.lash_color_id != 0,
        );
        let iris = iris_by_id(config.iris_id);
        let org = organism_by_id(config.organism_id);

        let cell_world_x = step_x * inv_scale;
        let cell_world_y = step_y * inv_scale;
        let aa = if is_pixel {
            if config.pixel_smoothing {
                cell_world_x.max(cell_world_y) * 1.05
            } else {
                0.001
            }
        } else {
            0.004
        };
        let edge_band = (cell_world_x.max(cell_world_y) * 1.15).max(0.028);

        let bright = config.brightness * (0.82 + clamp(config.light, 0.0, 1.0) * 0.30);
        let contr = config.contrast;
        let sat = config.saturation;
        let color_mode = config.color_mode;

        let fc = FrameCtx {
            assets: &self.assets,
            config,
            pose,
            params,
            iris,
            org,
            skin,
            void_bg,
            f,
            r_ax,
            d_ax,
            is_pixel,
            aa,
            edge_band,
            cell_world_y,
            refl: clamp(config.reflections, 0.0, 2.0),
            detail: clamp(config.detail, 0.25, 1.8),
            masc_rig,
            mantle_lut: &self.mantle_lut,
            papilla_x: &self.papilla_x,
            papilla_y: &self.papilla_y,
            strand_cov: &self.strand_cov,
            strand_dx: &self.strand_dx,
            strand_dy: &self.strand_dy,
            strand_kind: &self.strand_kind,
            vein_cov: &self.vein_cov,
            vein_dx: &self.vein_dx,
            vein_dy: &self.vein_dy,
            spore_cov: &self.spore_cov,
            tears: &self.tears,
        };

        let mut out = SampleOut::default();

        if is_pixel {
            let v_r = void_bg[0] as u8;
            let v_g = void_bg[1] as u8;
            let v_b = void_bg[2] as u8;
            for r in 0..sh {
                let y = (oy + (r as f32 + 0.5) * step_y - self.cy) * inv_scale;
                let row_off = r * sw;
                for c in 0..sw {
                    let si = row_off + c;
                    let x = self.col_x[c];
                    let ap = &self.col_ap[c];
                    match anatomy {
                        AnatomyId::Masculine => shade_masculine(x, y, si, ap, &fc, &mut out),
                        AnatomyId::Feminine => shade_feminine(x, y, si, ap, &fc, &mut out),
                        AnatomyId::Entity => shade_entity(x, y, si, ap, &fc, &mut out),
                    }
                    self.pix_reg[si] = out.region;
                    let o = si * 4;
                    let halo_add = if let Some(hcol) = halo_rgb {
                        let d2 = x * x * 0.24 + y * y * 0.42;
                        let ht = (-d2 * 0.85).exp() * (1.0 - clamp(out.alpha * 1.15, 0.0, 1.0));
                        [hcol[0] * ht, hcol[1] * ht, hcol[2] * ht]
                    } else {
                        [0.0, 0.0, 0.0]
                    };
                    if out.region == CellRegion::Void as u8 {
                        if halo_rgb.is_some() {
                            self.rgba[o] = clamp(void_bg[0] + halo_add[0], 0.0, 255.0) as u8;
                            self.rgba[o + 1] = clamp(void_bg[1] + halo_add[1], 0.0, 255.0) as u8;
                            self.rgba[o + 2] = clamp(void_bg[2] + halo_add[2], 0.0, 255.0) as u8;
                        } else {
                            self.rgba[o] = v_r;
                            self.rgba[o + 1] = v_g;
                            self.rgba[o + 2] = v_b;
                        }
                        self.rgba[o + 3] = 255;
                        continue;
                    }
                    let mut graded = out.rgb;
                    apply_color_grade(&mut graded, bright, contr, sat);
                    if halo_rgb.is_some() {
                        graded[0] = clamp(graded[0] + halo_add[0], 0.0, 255.0);
                        graded[1] = clamp(graded[1] + halo_add[1], 0.0, 255.0);
                        graded[2] = clamp(graded[2] + halo_add[2], 0.0, 255.0);
                    }
                    let (mut final_c, _) = transform_color(
                        graded[0],
                        graded[1],
                        graded[2],
                        color_mode,
                        out.region(),
                        c,
                        r,
                        false,
                    );
                    if config.pixel_dither {
                        let d = (bayer4(c, r) - 0.5) * 4.5;
                        final_c[0] = clamp(final_c[0] + d, 0.0, 255.0);
                        final_c[1] = clamp(final_c[1] + d, 0.0, 255.0);
                        final_c[2] = clamp(final_c[2] + d, 0.0, 255.0);
                    }
                    self.rgba[o] = final_c[0] as u8;
                    self.rgba[o + 1] = final_c[1] as u8;
                    self.rgba[o + 2] = final_c[2] as u8;
                    self.rgba[o + 3] = 255;
                }
            }

            // Fast edge-aware AA pass (from v2) preserving crisp catchlights & tears
            if config.pixel_smoothing && sw > 4 && sh > 4 {
                self.rgba_tmp.copy_from_slice(&self.rgba);
                let stride = sw * 4;
                for r in 1..sh - 1 {
                    let ro = r * sw;
                    for c in 1..sw - 1 {
                        let si = ro + c;
                        let reg = self.pix_reg[si];
                        if reg == CellRegion::Catchlight as u8
                            || reg == CellRegion::Tear as u8
                            || reg == CellRegion::Void as u8
                        {
                            continue;
                        }
                        let o = si * 4;
                        let cr = self.rgba[o] as i32;
                        let cg = self.rgba[o + 1] as i32;
                        let cb = self.rgba[o + 2] as i32;
                        let l = o - 4;
                        let ri = o + 4;
                        let u = o - stride;
                        let d = o + stride;
                        let dl = (cr - self.rgba[l] as i32).abs()
                            + (cg - self.rgba[l + 1] as i32).abs()
                            + (cb - self.rgba[l + 2] as i32).abs();
                        let dr = (cr - self.rgba[ri] as i32).abs()
                            + (cg - self.rgba[ri + 1] as i32).abs()
                            + (cb - self.rgba[ri + 2] as i32).abs();
                        let du = (cr - self.rgba[u] as i32).abs()
                            + (cg - self.rgba[u + 1] as i32).abs()
                            + (cb - self.rgba[u + 2] as i32).abs();
                        let dd = (cr - self.rgba[d] as i32).abs()
                            + (cg - self.rgba[d + 1] as i32).abs()
                            + (cb - self.rgba[d + 2] as i32).abs();
                        let max_d = dl.max(dr).max(du).max(dd);
                        if max_d > 30 && max_d < 520 {
                            let w = clamp((max_d as f32 - 30.0) / 380.0, 0.0, 0.26);
                            let ar = (self.rgba[l] as f32
                                + self.rgba[ri] as f32
                                + self.rgba[u] as f32
                                + self.rgba[d] as f32)
                                * 0.25;
                            let ag = (self.rgba[l + 1] as f32
                                + self.rgba[ri + 1] as f32
                                + self.rgba[u + 1] as f32
                                + self.rgba[d + 1] as f32)
                                * 0.25;
                            let ab = (self.rgba[l + 2] as f32
                                + self.rgba[ri + 2] as f32
                                + self.rgba[u + 2] as f32
                                + self.rgba[d + 2] as f32)
                                * 0.25;
                            self.rgba_tmp[o] = (cr as f32 + (ar - cr as f32) * w) as u8;
                            self.rgba_tmp[o + 1] = (cg as f32 + (ag - cg as f32) * w) as u8;
                            self.rgba_tmp[o + 2] = (cb as f32 + (ab - cb as f32) * w) as u8;
                        }
                    }
                }
                core::mem::swap(&mut self.rgba, &mut self.rgba_tmp);
            }
        } else {
            // Symbolic ASCII / Unicode engine (all 8 modes)
            let style = config.render_mode;
            let fill = config.cell_fill;
            let custom_contours = config.custom_glyphs_contours;
            for r in 0..sh {
                let y = (oy + (r as f32 + 0.5) * step_y - self.cy) * inv_scale;
                let row_off = r * sw;
                for c in 0..sw {
                    let i = row_off + c;
                    let x = self.col_x[c];
                    let ap = &self.col_ap[c];
                    match anatomy {
                        AnatomyId::Masculine => shade_masculine(x, y, i, ap, &fc, &mut out),
                        AnatomyId::Feminine => shade_feminine(x, y, i, ap, &fc, &mut out),
                        AnatomyId::Entity => shade_entity(x, y, i, ap, &fc, &mut out),
                    }
                    self.region[i] = out.region;
                    if out.region == CellRegion::Void as u8 {
                        self.chars[i] = ' ' as u32;
                        self.has_bg[i] = 0;
                        continue;
                    }
                    let mut graded = out.rgb;
                    apply_color_grade(&mut graded, bright, contr, sat);
                    let lum = clamp(
                        (0.299 * graded[0] + 0.587 * graded[1] + 0.114 * graded[2]) * (1.0 / 255.0),
                        0.0,
                        1.0,
                    );
                    let reg = out.region();
                    let glyph = pick_glyph(
                        style,
                        reg,
                        lum.max(out.lum * 0.85),
                        out.edge_mag,
                        out.dir_x,
                        out.dir_y,
                        out.norm_x,
                        out.norm_y,
                        c,
                        r,
                        self.cell_hash[i],
                        out.contrast,
                        &self.custom_ramp,
                        custom_contours,
                    );
                    self.chars[i] = glyph as u32;

                    let (fg_rgb, bg_mix) = if style == RenderModeId::FullColorAscii {
                        let bm = match reg {
                            CellRegion::Pupil => 0.92,
                            CellRegion::Filament | CellRegion::Cilia | CellRegion::Spore => 0.0,
                            CellRegion::HeartPupil => 0.78,
                            _ => clamp(out.alpha * 0.82, 0.0, 0.92),
                        };
                        let boost = match reg {
                            CellRegion::Pupil => 1.35,
                            CellRegion::Iris
                            | CellRegion::Collarette
                            | CellRegion::Fleck
                            | CellRegion::HeartPupil => 1.26,
                            CellRegion::Catchlight | CellRegion::Tear | CellRegion::Meniscus => 1.2,
                            CellRegion::Lash | CellRegion::LashLine | CellRegion::Brow => 0.72,
                            _ => 0.96,
                        };
                        (
                            [
                                graded[0] * boost + 8.0,
                                graded[1] * boost + 8.0,
                                graded[2] * boost + 8.0,
                            ],
                            bm,
                        )
                    } else {
                        let is_dark_lash = matches!(
                            reg,
                            CellRegion::Lash | CellRegion::LashLine | CellRegion::Brow
                        );
                        let bm = match fill {
                            CellFillMode::Void => 0.0,
                            CellFillMode::Veil => out.bg_factor,
                            CellFillMode::Solid => clamp(out.bg_factor * 2.5, 0.0, 0.90),
                        };
                        if is_dark_lash {
                            let shn = if fill == CellFillMode::Solid {
                                0.30
                            } else {
                                0.62
                            };
                            (
                                [
                                    lerp(lash_info.core[0], lash_info.sheen[0], shn),
                                    lerp(lash_info.core[1], lash_info.sheen[1], shn),
                                    lerp(lash_info.core[2], lash_info.sheen[2], shn),
                                ],
                                if fill == CellFillMode::Solid {
                                    bm
                                } else {
                                    bm * 0.5
                                },
                            )
                        } else {
                            let fg_s = match fill {
                                CellFillMode::Void => out.fg_boost * 1.24,
                                CellFillMode::Veil => out.fg_boost * 1.18,
                                CellFillMode::Solid => {
                                    if matches!(
                                        reg,
                                        CellRegion::Sclera | CellRegion::Skin | CellRegion::Mantle
                                    ) {
                                        0.82
                                    } else {
                                        1.28
                                    }
                                }
                            };
                            let fg_a = if fill == CellFillMode::Void {
                                12.0
                            } else {
                                8.0
                            };
                            (
                                [
                                    graded[0] * fg_s + fg_a,
                                    graded[1] * fg_s + fg_a,
                                    graded[2] * fg_s + fg_a,
                                ],
                                bm,
                            )
                        }
                    };

                    if glyph == ' ' && bg_mix < 0.02 {
                        self.has_bg[i] = 0;
                        continue;
                    }
                    let o = i * 3;
                    let (tf, _) = transform_color(
                        fg_rgb[0], fg_rgb[1], fg_rgb[2], color_mode, reg, c, r, false,
                    );
                    self.fg[o] = tf[0] as u8;
                    self.fg[o + 1] = tf[1] as u8;
                    self.fg[o + 2] = tf[2] as u8;

                    if bg_mix > 0.02 && out.is_body {
                        let br = lerp(void_bg[0], graded[0], clamp(bg_mix, 0.0, 0.94));
                        let bg = lerp(void_bg[1], graded[1], clamp(bg_mix, 0.0, 0.94));
                        let bb = lerp(void_bg[2], graded[2], clamp(bg_mix, 0.0, 0.94));
                        let (tb, _) = transform_color(br, bg, bb, color_mode, reg, c, r, true);
                        self.bg[o] = tb[0] as u8;
                        self.bg[o + 1] = tb[1] as u8;
                        self.bg[o + 2] = tb[2] as u8;
                        self.has_bg[i] = 1;
                    } else {
                        self.has_bg[i] = 0;
                    }
                }
            }
        }
    }

    pub fn to_text(&self) -> String {
        if self.last_is_pixel {
            let rows = self.pix_h / 2;
            let cols = self.pix_w;
            let mut out = String::with_capacity((cols + 1) * rows);
            let ramp = b" .:-=+*#%@";
            for r in 0..rows {
                for c in 0..cols {
                    let o = (r * 2 * cols + c) * 4;
                    let l = (0.299 * self.rgba[o] as f32
                        + 0.587 * self.rgba[o + 1] as f32
                        + 0.114 * self.rgba[o + 2] as f32)
                        / 255.0;
                    out.push(ramp[(clamp(l, 0.0, 0.999) * ramp.len() as f32) as usize] as char);
                }
                if r + 1 < rows {
                    out.push('\n');
                }
            }
            out
        } else {
            let mut out = String::with_capacity((self.cols + 1) * self.rows);
            for r in 0..self.rows {
                for c in 0..self.cols {
                    out.push(char::from_u32(self.chars[r * self.cols + c]).unwrap_or(' '));
                }
                if r + 1 < self.rows {
                    out.push('\n');
                }
            }
            out
        }
    }

    pub fn to_ansi(&self, mode: ColorModeId) -> String {
        let mut out = String::new();
        if self.last_is_pixel {
            let rows = self.pix_h / 2;
            let cols = self.pix_w;
            for r in 0..rows {
                self.format_ansi_pixel_row(r, cols, mode, &mut out);
                out.push_str("\x1b[0m");
                if r + 1 < rows {
                    out.push('\n');
                }
            }
        } else {
            for r in 0..self.rows {
                self.format_ansi_ascii_row(r, mode, &mut out);
                out.push_str("\x1b[0m");
                if r + 1 < self.rows {
                    out.push('\n');
                }
            }
        }
        out
    }

    pub fn to_diff_ansi(&mut self, mode: ColorModeId) -> String {
        use core::fmt::Write;
        let rows = if self.last_is_pixel {
            self.pix_h / 2
        } else {
            self.rows
        };
        let cols = if self.last_is_pixel {
            self.pix_w
        } else {
            self.cols
        };
        if self.prev_ansi_lines.len() != rows {
            self.prev_ansi_lines = vec![String::new(); rows];
        }
        let mut out = String::new();
        let mut line = String::new();
        for r in 0..rows {
            line.clear();
            if self.last_is_pixel {
                self.format_ansi_pixel_row(r, cols, mode, &mut line);
            } else {
                self.format_ansi_ascii_row(r, mode, &mut line);
            }
            line.push_str("\x1b[0m");
            if self.prev_ansi_lines[r] != line {
                let _ = write!(out, "\x1b[{};1H{}", r + 1, line);
                self.prev_ansi_lines[r].clear();
                self.prev_ansi_lines[r].push_str(&line);
            }
        }
        out
    }

    fn format_ansi_pixel_row(&self, r: usize, cols: usize, mode: ColorModeId, out: &mut String) {
        let mut last_fg: Option<[u8; 3]> = None;
        let mut last_bg: Option<[u8; 3]> = None;
        for c in 0..cols {
            let ti = (r * 2 * cols + c) * 4;
            let bi = ((r * 2 + 1) * cols + c) * 4;
            let (tf, fi) = transform_color(
                self.rgba[ti] as f32,
                self.rgba[ti + 1] as f32,
                self.rgba[ti + 2] as f32,
                mode,
                CellRegion::Iris,
                c,
                r * 2,
                false,
            );
            let (tb, bi_idx) = transform_color(
                self.rgba[bi] as f32,
                self.rgba[bi + 1] as f32,
                self.rgba[bi + 2] as f32,
                mode,
                CellRegion::Iris,
                c,
                r * 2 + 1,
                true,
            );
            let fk = [tf[0] as u8, tf[1] as u8, tf[2] as u8];
            let bk = [tb[0] as u8, tb[1] as u8, tb[2] as u8];
            if last_fg != Some(fk) {
                write_ansi_code(out, tf, fi, false, mode);
                last_fg = Some(fk);
            }
            if last_bg != Some(bk) {
                write_ansi_code(out, tb, bi_idx, true, mode);
                last_bg = Some(bk);
            }
            out.push('▀');
        }
    }

    fn format_ansi_ascii_row(&self, r: usize, mode: ColorModeId, out: &mut String) {
        let mut last_fg: Option<[u8; 3]> = None;
        let mut last_bg: Option<Option<[u8; 3]>> = None;
        for c in 0..self.cols {
            let i = r * self.cols + c;
            let o = i * 3;
            let ch = char::from_u32(self.chars[i]).unwrap_or(' ');
            if ch == ' ' && self.has_bg[i] == 0 {
                if last_bg != Some(None) {
                    out.push_str("\x1b[49m");
                    last_bg = Some(None);
                }
                out.push(' ');
                continue;
            }
            let (tf, fi) = transform_color(
                self.fg[o] as f32,
                self.fg[o + 1] as f32,
                self.fg[o + 2] as f32,
                mode,
                CellRegion::from_u8(self.region[i]),
                c,
                r,
                false,
            );
            let fk = [tf[0] as u8, tf[1] as u8, tf[2] as u8];
            if last_fg != Some(fk) {
                write_ansi_code(out, tf, fi, false, mode);
                last_fg = Some(fk);
            }
            if self.has_bg[i] != 0 {
                let (tb, bi) = transform_color(
                    self.bg[o] as f32,
                    self.bg[o + 1] as f32,
                    self.bg[o + 2] as f32,
                    mode,
                    CellRegion::from_u8(self.region[i]),
                    c,
                    r,
                    true,
                );
                let bk = [tb[0] as u8, tb[1] as u8, tb[2] as u8];
                if last_bg != Some(Some(bk)) {
                    write_ansi_code(out, tb, bi, true, mode);
                    last_bg = Some(Some(bk));
                }
            } else if last_bg != Some(None) {
                out.push_str("\x1b[49m");
                last_bg = Some(None);
            }
            out.push(ch);
        }
    }
}
