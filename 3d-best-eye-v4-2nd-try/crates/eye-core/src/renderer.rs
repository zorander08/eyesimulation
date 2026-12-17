//! Unified procedural rasterizer & shader producing both:
//! - TrueColor RGBA8 pixel buffers (HD smooth & ANSI half-block ▀/▄)
//! - Packed ASCII cell buffers (glyph UTF-32 + FG RGBA + BG RGBA) + ANSI/text export
//!
//! Uses a single shared geometry, pupil SDF, emotion, and pose pipeline for all modes.

use std::f32::consts::PI;
use std::fmt::Write as _;

use crate::anatomy::{
    build_masc_rig, entity_aperture_at, eval_cubic, fem_aperture_at, mantle_outer_radius,
    masc_aperture_at, masc_brow_coverage, pupil_field, AnatomyTables, ApertureSlice, MascRig,
    PupilSample, IRIS_D_ENTITY, IRIS_R_ENTITY,
};
use crate::glyphs::{pick_glyph, CompiledCustomRamp};
use crate::math::{
    apply_color_grade, clamp, fbm2, gauss, h2, hash2, hex_to_rgb, lerp, lerp_rgb, luma, mix_rgb,
    scale_rgb, sstep, vnoise, Rgb, TAU,
};
use crate::palettes::{
    find_iris, find_lash_color, find_organism, find_skin, resolve_backdrop, transform_color,
    IrisPalette, OrganismPalette, SkinPalette,
};
use crate::types::{
    AnatomyId, AnatomyParams, CellFillMode, CellRegion, ColorModeId, EyeConfig, EyePose,
    PixelSubMode, RenderModeId,
};

const MANTLE_LUT_N: usize = 256;

// Key light (upper-left-front), Blinn half-vector, and cool rim light (lower-right-back)
const LIGHT: Rgb = [-0.457_495_72, -0.530_695, 0.713_693_3];
const HALF: Rgb = [-0.246_492_04, -0.285_930_77, 0.926_001_4];
const RIM: Rgb = [0.724_568_84, 0.633_997_74, 0.271_713_32];

const C_WHITE: Rgb = [255.0, 253.0, 249.0];
const C_WARM_WHITE: Rgb = [255.0, 244.0, 228.0];
const C_ROSE_WHITE: Rgb = [255.0, 232.0, 244.0];
const C_COOL_WHITE: Rgb = [226.0, 242.0, 255.0];
const C_FILL: Rgb = [178.0, 212.0, 238.0];
const C_PUPIL: Rgb = [6.0, 6.0, 9.0];
const C_RUFF: Rgb = [34.0, 26.0, 28.0];
const C_TEAR_SHADOW: Rgb = [18.0, 22.0, 32.0];

#[derive(Clone, Copy, Default)]
struct SampleOut {
    c: Rgb,
    reg: CellRegion,
    lum: f32,
    edge_mag: f32,
    dir_x: f32,
    dir_y: f32,
    norm_x: f32,
    norm_y: f32,
    contrast: f32,
    bg_factor: f32,
    fg_boost: f32,
    is_body: bool,
    alpha: f32,
}

#[derive(Clone, Copy)]
struct TearAnchor {
    ax: f32,
    ay: f32,
    cx: f32,
    cy: f32,
    rx: f32,
    ry: f32,
    alpha: f32,
    swell: f32,
}

struct FrameCtx<'a> {
    anatomy: AnatomyId,
    params: &'a AnatomyParams,
    masc_rig: MascRig,
    iris: IrisPalette,
    org: OrganismPalette,
    skin: SkinPalette,
    lash_core: Rgb,
    heart_rgb: Rgb,
    void_bg: Rgb,
    halo_bg: Option<Rgb>,
    f: [f32; 3],
    r_ax: [f32; 3],
    d_ax: [f32; 3],
    iris_r: f32,
    iris_d: f32,
    iris_y_off: f32,
    iris_oval: f32,
    cornea_r: f32,
    cornea_d: f32,
    is_pixel: bool,
    aa: f32,
    edge_band: f32,
    cell_world_y: f32,
}

#[inline]
fn gaze_basis(yaw: f32, pitch: f32) -> ([f32; 3], [f32; 3], [f32; 3]) {
    let cy = yaw.cos();
    let sy = yaw.sin();
    let cp = pitch.cos();
    let sp = pitch.sin();
    let f = [sy * cp, sp, cy * cp];
    let r = [cy, 0.0, -sy];
    let d = [-sy * sp, cp, -cy * sp];
    (f, r, d)
}

pub struct EyeRenderer {
    pub tables: AnatomyTables,
    pub cols: usize,
    pub rows: usize,
    pub pix_w: usize,
    pub pix_h: usize,
    pub last_render_mode: RenderModeId,
    pub last_pixel_mode: PixelSubMode,
    pub last_void_bg: [u8; 3],

    // Output RGBA buffer (used directly by Pixel HD & Halfblock; for ASCII stores BG layer)
    pub rgba: Vec<u8>,
    // Output ASCII buffers (length = cols * rows)
    pub cell_glyphs: Vec<u32>,
    pub cell_fg: Vec<u8>, // cols * rows * 4 (RGBA)
    pub cell_bg: Vec<u8>, // cols * rows * 4 (RGBA)

    // Reusable internal raster overlay buffers (avoid per-frame allocation)
    ov_w: usize,
    ov_h: usize,
    strand_cov: Vec<f32>,
    strand_dx: Vec<f32>,
    strand_dy: Vec<f32>,
    strand_kind: Vec<u8>, // 1=cilia, 2=filament, 3=upper lash, 4=lower lash
    vein_cov: Vec<f32>,
    vein_dx: Vec<f32>,
    vein_dy: Vec<f32>,
    spore_cov: Vec<f32>,
    cell_hash: Vec<f32>,
    mantle_lut: [f32; MANTLE_LUT_N],
    papilla_xy: Vec<[f32; 2]>,
    col_x: Vec<f32>,
    col_ap: Vec<ApertureSlice>,
    tear_anchors: Vec<TearAnchor>,
    custom_ramp: CompiledCustomRamp,
    prev_ansi_lines: Vec<String>,

    // Frame transform
    scale: f32,
    cx: f32,
    cy: f32,
    step_x: f32,
    step_y: f32,
}

impl Default for EyeRenderer {
    fn default() -> Self {
        Self::new()
    }
}

impl EyeRenderer {
    pub fn new() -> Self {
        let tables = AnatomyTables::new();
        let pap_len = tables.papillae.len();
        Self {
            tables,
            cols: 0,
            rows: 0,
            pix_w: 0,
            pix_h: 0,
            last_render_mode: RenderModeId::Ascii,
            last_pixel_mode: PixelSubMode::Hd,
            last_void_bg: [6, 7, 9],
            rgba: Vec::new(),
            cell_glyphs: Vec::new(),
            cell_fg: Vec::new(),
            cell_bg: Vec::new(),
            ov_w: 0,
            ov_h: 0,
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
            papilla_xy: vec![[0.0, 0.0]; pap_len],
            col_x: Vec::new(),
            col_ap: Vec::new(),
            tear_anchors: Vec::new(),
            custom_ramp: CompiledCustomRamp::compile(
                "@ # $ % & * + = - / \\ | ~ ^ < >",
                true,
                false,
            ),
            prev_ansi_lines: Vec::new(),
            scale: 120.0,
            cx: 0.0,
            cy: 0.0,
            step_x: 1.0,
            step_y: 1.0,
        }
    }

    fn ensure_overlay(&mut self, w: usize, h: usize) {
        if self.ov_w == w && self.ov_h == h {
            return;
        }
        self.ov_w = w;
        self.ov_h = h;
        let n = w * h;
        self.strand_cov.resize(n, 0.0);
        self.strand_dx.resize(n, 0.0);
        self.strand_dy.resize(n, 0.0);
        self.strand_kind.resize(n, 0);
        self.vein_cov.resize(n, 0.0);
        self.vein_dx.resize(n, 0.0);
        self.vein_dy.resize(n, 0.0);
        self.spore_cov.resize(n, 0.0);
        self.col_x.resize(w, 0.0);
        self.col_ap.resize(w, ApertureSlice::default());
    }

    fn ensure_ascii(&mut self, cols: usize, rows: usize) {
        if self.cols == cols && self.rows == rows && self.cell_glyphs.len() == cols * rows {
            return;
        }
        self.cols = cols;
        self.rows = rows;
        let n = cols * rows;
        self.cell_glyphs.resize(n, ' ' as u32);
        self.cell_fg.resize(n * 4, 0);
        self.cell_bg.resize(n * 4, 0);
        self.cell_hash.resize(n, 0.0);
        for r in 0..rows {
            for c in 0..cols {
                self.cell_hash[r * cols + c] = hash2(c as i32 * 13 + 7, r as i32 * 29 + 3);
            }
        }
        self.prev_ansi_lines.clear();
    }

    fn ensure_rgba(&mut self, pw: usize, ph: usize) {
        self.pix_w = pw;
        self.pix_h = ph;
        let n = pw * ph * 4;
        if self.rgba.len() != n {
            self.rgba.resize(n, 255);
        }
    }

    #[inline(always)]
    fn sample_mantle_r(&self, theta: f32) -> f32 {
        let mut u = theta / TAU;
        u -= u.floor();
        let f = u * MANTLE_LUT_N as f32;
        let i0 = (f as usize) & (MANTLE_LUT_N - 1);
        let i1 = (i0 + 1) & (MANTLE_LUT_N - 1);
        lerp(self.mantle_lut[i0], self.mantle_lut[i1], f - f.floor())
    }

    #[inline]
    fn backdrop_at(x: f32, y: f32, void_bg: Rgb, halo: Option<Rgb>) -> Rgb {
        if let Some(h) = halo {
            let g = gauss(h2(x * 0.56, y * 0.72), 1.0);
            lerp_rgb(void_bg, h, g * 0.75)
        } else {
            void_bg
        }
    }

    fn stamp_thin(&mut self, x: f32, y: f32, a: f32, dx: f32, dy: f32, kind: u8) {
        let c = ((self.cx + x * self.scale) / self.step_x - 0.5).round() as i32;
        let r = ((self.cy + y * self.scale) / self.step_y - 0.5).round() as i32;
        if c < 0 || r < 0 || c >= self.ov_w as i32 || r >= self.ov_h as i32 {
            return;
        }
        let idx = r as usize * self.ov_w + c as usize;
        if a > self.strand_cov[idx] {
            self.strand_cov[idx] = a;
            self.strand_dx[idx] = dx * 30.0;
            self.strand_dy[idx] = dy * 30.0;
            self.strand_kind[idx] = kind;
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn stamp_strand_aa(
        &mut self,
        x: f32,
        y: f32,
        hw_world: f32,
        a: f32,
        dx: f32,
        dy: f32,
        kind: u8,
    ) {
        let fc = (self.cx + x * self.scale) / self.step_x - 0.5;
        let fr = (self.cy + y * self.scale) / self.step_y - 0.5;
        let rad_x = (hw_world * self.scale / self.step_x).max(0.35);
        let rad_y = (hw_world * self.scale / self.step_y).max(0.35);
        let span_x = (rad_x + 0.9).ceil().min(4.0) as i32;
        let span_y = (rad_y + 0.9).ceil().min(4.0) as i32;
        let c_min = (fc.floor() as i32 - span_x).max(0);
        let c_max = (fc.ceil() as i32 + span_x).min(self.ov_w as i32 - 1);
        let r_min = (fr.floor() as i32 - span_y).max(0);
        let r_max = (fr.ceil() as i32 + span_y).min(self.ov_h as i32 - 1);
        for r in r_min..=r_max {
            let dy_n = (r as f32 - fr) / rad_y;
            for c in c_min..=c_max {
                let dx_n = (c as f32 - fc) / rad_x;
                let d = (dx_n * dx_n + dy_n * dy_n).sqrt();
                if d > 1.75 {
                    continue;
                }
                let w = 1.0 - sstep(0.45, 1.55, d);
                let val = a * w;
                if val <= 0.03 {
                    continue;
                }
                let idx = r as usize * self.ov_w + c as usize;
                if val > self.strand_cov[idx] {
                    self.strand_cov[idx] = val;
                    self.strand_dx[idx] = dx * 30.0;
                    self.strand_dy[idx] = dy * 30.0;
                    self.strand_kind[idx] = kind;
                }
            }
        }
    }

    fn rasterise(&mut self, pose: &EyePose, config: &EyeConfig, fc: &FrameCtx<'_>) {
        self.strand_cov.fill(0.0);
        self.strand_kind.fill(0);
        self.vein_cov.fill(0.0);
        self.spore_cov.fill(0.0);

        let w = self.ov_w;
        let h = self.ov_h;
        let is_love = (pose.profile.love_weight + pose.profile.heart_weight) > 0.3
            && pose.profile.vein_flush < 0.08;

        // 1. Branching scleral capillaries projected onto 3D eyeball
        let vein_strength = if is_love {
            0.0
        } else {
            match fc.anatomy {
                AnatomyId::Entity => (0.18 + pose.profile.vein_flush * 0.9) * fc.params.vein_amount,
                AnatomyId::Masculine => {
                    (0.06 + pose.profile.vein_flush * 0.72)
                        * clamp(fc.params.vein_amount * config.detail, 0.0, 1.6)
                }
                AnatomyId::Feminine => {
                    let rage_boost = (pose.profile.vein_flush - 0.65).max(0.0) * 1.35;
                    let cap = (fc.params.vein_amount * 0.62).max(if fc.params.vein_amount > 0.05 {
                        rage_boost
                    } else {
                        0.0
                    });
                    (0.08 + pose.profile.vein_flush * 0.95) * cap
                }
            }
        };

        if pose.lid > 0.04 && vein_strength > 0.04 {
            let v_len = self.tables.veins.len();
            let steps = if fc.is_pixel { 9 } else { 6 };
            for vi in 0..v_len {
                let vw = self.tables.veins[vi].w;
                let pts_len = self.tables.veins[vi].pts.len();
                let mut prev = [0.0f32; 2];
                for pi in 0..pts_len {
                    let [lx, ly] = self.tables.veins[vi].pts[pi];
                    let z = (1.22 * 1.22 - lx * lx - ly * ly).max(0.02).sqrt();
                    let wx = fc.r_ax[0] * lx + fc.d_ax[0] * ly + fc.f[0] * z;
                    let wy = fc.r_ax[1] * lx
                        + fc.d_ax[1] * ly
                        + fc.f[1] * z
                        + if fc.anatomy == AnatomyId::Masculine {
                            fc.iris_y_off
                        } else {
                            0.0
                        };
                    if pi > 0 {
                        let dx = wx - prev[0];
                        let dy = wy - prev[1];
                        for s in 0..=steps {
                            let u = s as f32 / steps as f32;
                            let x = lerp(prev[0], wx, u);
                            let y = lerp(prev[1], wy, u);
                            let c = ((self.cx + x * self.scale) / self.step_x - 0.5).round() as i32;
                            let r = ((self.cy + y * self.scale) / self.step_y - 0.5).round() as i32;
                            if c >= 0 && r >= 0 && (c as usize) < w && (r as usize) < h {
                                let idx = r as usize * w + c as usize;
                                self.vein_cov[idx] += vw * vein_strength * 0.38;
                                self.vein_dx[idx] = dx * 20.0;
                                self.vein_dy[idx] = dy * 20.0;
                            }
                        }
                    }
                    prev = [wx, wy];
                }
            }
        }

        let t = pose.time;
        match fc.anatomy {
            AnatomyId::Entity => {
                for (i, slot) in self.mantle_lut.iter_mut().enumerate() {
                    *slot = mantle_outer_radius(
                        (i as f32 / MANTLE_LUT_N as f32) * TAU,
                        pose,
                        fc.params,
                    );
                }
                for i in 0..self.tables.papillae.len() {
                    let pa = self.tables.papillae[i];
                    let mr = self.sample_mantle_r(pa.theta) * pa.u;
                    self.papilla_xy[i] = [pa.theta.cos() * mr, pa.theta.sin() * mr];
                }
                if config.show_filaments && fc.params.filament_length > 0.05 {
                    let flare = clamp(pose.profile.cilia_flare, 0.0, 1.35);
                    let inert_x = clamp(-pose.vel_yaw * 0.04, -0.14, 0.14);
                    let inert_y = clamp(-pose.vel_pitch * 0.04, -0.12, 0.12);
                    let cilia_len = self.tables.cilia.len();
                    for i in 0..cilia_len {
                        let ci = self.tables.cilia[i];
                        let mr = self.sample_mantle_r(ci.theta);
                        let ca = ci.theta.cos();
                        let sa = ci.theta.sin();
                        let rx = ca * mr * 0.97;
                        let ry = sa * mr * 0.97;
                        let len = ci.len * fc.params.filament_length * (0.72 + flare * 0.68);
                        if len < 0.01 {
                            continue;
                        }
                        let sway = (t * (1.2 + flare * 1.4) + ci.theta * 7.0).sin() * 0.14;
                        let dir_a = ci.theta + ci.bend * (1.0 - flare * 0.45) + sway;
                        let ux = dir_a.cos();
                        let uy = dir_a.sin();
                        let steps = if fc.is_pixel { 14 } else { 10 };
                        let mut px = rx;
                        let mut py = ry;
                        for s in 1..=steps {
                            let u = s as f32 / steps as f32;
                            let bend = u * u * ci.bend * 0.045;
                            let x = rx + ux * len * u - sa * bend + inert_x * u * 0.28;
                            let y = ry + uy * len * u + ca * bend + inert_y * u * 0.28;
                            let a = ci.weight * (1.0 - u * 0.78);
                            if fc.is_pixel {
                                self.stamp_strand_aa(
                                    x,
                                    y,
                                    0.0075 * (1.0 - u * 0.7),
                                    a,
                                    x - px,
                                    y - py,
                                    1,
                                );
                            } else {
                                self.stamp_thin(x, y, a, x - px, y - py, 1);
                            }
                            px = x;
                            py = y;
                        }
                    }
                    let fil_len = self.tables.filaments.len();
                    for i in 0..fil_len {
                        let fi = self.tables.filaments[i];
                        let mr = self.sample_mantle_r(fi.theta) * 0.98;
                        let ca = fi.theta.cos();
                        let sa = fi.theta.sin();
                        let rx = ca * mr;
                        let ry = sa * mr;
                        let len = fi.len
                            * fc.params.filament_length
                            * (0.85 + flare * 0.4 + pose.breath * 0.05);
                        let steps = if fc.is_pixel { 34 } else { 24 };
                        let mut px = rx;
                        let mut py = ry;
                        for s in 1..=steps {
                            let u = s as f32 / steps as f32;
                            let wave =
                                (t * fi.freq + fi.phase - u * 3.6).sin() * (0.04 + u * 0.085);
                            let arc = fi.curve * u * u * 0.26;
                            let perp = wave + arc;
                            let x = rx + ca * len * u - sa * perp + inert_x * u * u * 1.05;
                            let y = ry + sa * len * u + ca * perp + inert_y * u * u * 1.05;
                            let a = fi.weight * (1.0 - u * 0.88).powf(1.05);
                            if fc.is_pixel {
                                self.stamp_strand_aa(
                                    x,
                                    y,
                                    0.008 * (1.0 - u * 0.72),
                                    a,
                                    x - px,
                                    y - py,
                                    2,
                                );
                            } else {
                                self.stamp_thin(x, y, a, x - px, y - py, 2);
                            }
                            px = x;
                            py = y;
                        }
                    }
                }
            }
            AnatomyId::Masculine => {
                // Exact Masculine lashes from `second-best-eye`
                let dens = clamp(fc.params.lash_density, 0.0, 1.5);
                let len_mul = fc.params.lash_length;
                if dens > 0.02 && len_mul > 0.02 {
                    let rig = &fc.masc_rig;
                    let open_factor = sstep(0.08, 0.56, pose.lid);
                    let steps = if fc.is_pixel { 26 } else { 14 };
                    let world_thick_base = 0.0145 * (0.75 + 0.25 * dens);
                    let n = self.tables.masc_lashes.len();
                    for i in 0..n {
                        let la = self.tables.masc_lashes[i];
                        if dens < 0.92 && ((i * 7) % 10) as f32 / 10.0 > dens {
                            continue;
                        }
                        let (rx, ry) = if la.upper {
                            (
                                eval_cubic(rig.u0.x, rig.u1.x, rig.u2.x, rig.u3.x, la.t),
                                eval_cubic(rig.u0.y, rig.u1.y, rig.u2.y, rig.u3.y, la.t) - 0.016,
                            )
                        } else {
                            (
                                eval_cubic(rig.l0.x, rig.l1.x, rig.l2.x, rig.l3.x, la.t),
                                eval_cubic(rig.l0.y, rig.l1.y, rig.l2.y, rig.l3.y, la.t) + 0.014,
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
                                lerp(0.28, 1.0, open_factor)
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
                            let alpha_taper = (1.0 - u * 0.88).powf(0.72);
                            let alpha = clamp(
                                la.cluster * alpha_taper * if la.upper { 1.0 } else { 0.72 },
                                0.0,
                                1.0,
                            );
                            let hw = world_thick_base
                                * la.thick
                                * width_taper
                                * if la.upper { 1.0 } else { 0.62 };
                            self.stamp_strand_aa(
                                x,
                                y,
                                hw,
                                alpha,
                                x - px,
                                y - py,
                                if la.upper { 3 } else { 4 },
                            );
                            px = x;
                            py = y;
                        }
                    }
                }
            }
            AnatomyId::Feminine => {
                // Exact Feminine 5-strand feathered tuft lashes from `3d-best-eye`
                let density = clamp(fc.params.lash_density, 0.0, 1.6);
                let len_scale = clamp(fc.params.lash_length, 0.0, 1.8);
                let curl_scale = clamp(fc.params.lash_curl, 0.0, 1.6);
                let lid = clamp(pose.lid, 0.0, 1.0);
                if density > 0.05 && len_scale > 0.1 {
                    let ref_ap = fem_aperture_at(0.0, pose, fc.params);
                    let span = ref_ap.right_x - ref_ap.left_x;
                    let thick_boost = lerp(0.75, 1.18, clamp(density / 1.3, 0.0, 1.0))
                        * (0.75 + 0.25 * fc.params.eyeliner_weight);
                    let n = self.tables.fem_lashes.len();
                    for i in 0..n {
                        let la = self.tables.fem_lashes[i];
                        if density < 0.75 && la.tier == 1 && i % 2 == 1 {
                            continue;
                        }
                        if density < 0.4 && la.tier == 1 {
                            continue;
                        }
                        let rx = ref_ap.left_x + la.t * span;
                        let ap = fem_aperture_at(rx, pose, fc.params);
                        if !ap.in_range {
                            continue;
                        }
                        let ry = if la.upper {
                            ap.upper - 0.008
                        } else {
                            ap.lower + 0.024
                        };
                        let (base_angle, curl_dir, mut len) = if la.upper {
                            let open_a = -PI * 0.5 + la.fan;
                            let closed_a = PI * 0.5 - la.fan * 0.58;
                            (
                                lerp(closed_a, open_a, sstep(0.08, 0.85, lid)),
                                lerp(-0.55, 1.0, sstep(0.12, 0.88, lid)),
                                la.len * len_scale,
                            )
                        } else {
                            (PI * 0.5 - la.fan, -1.0, la.len * len_scale)
                        };
                        if la.upper {
                            len *= lerp(0.84, 1.0, (lid * 2.0 - 1.0).abs() * 0.45 + 0.55);
                        } else {
                            len *= 0.45 + 0.55 * lid;
                        }
                        let steps = if fc.is_pixel {
                            (len * 88.0).round().max(12.0) as usize
                        } else {
                            (len * 42.0).round().max(7.0) as usize
                        };
                        let mut px = rx;
                        let mut py = ry;
                        for s in 1..=steps {
                            let u = s as f32 / steps as f32;
                            let ang = base_angle
                                + la.curl
                                    * curl_scale
                                    * curl_dir
                                    * u
                                    * u
                                    * if la.fan >= 0.0 { 0.85 } else { -0.85 };
                            let lift_y = if la.upper && curl_dir > 0.0 {
                                -(u * PI * 0.85).sin() * la.curl * curl_scale * 0.022
                            } else {
                                0.0
                            };
                            let x = px + ang.cos() * (len / steps as f32);
                            let y =
                                py + ang.sin() * (len / steps as f32) + lift_y / steps as f32 * 2.2;
                            let taper = (1.0 - u).powf(1.28);
                            let hw = la.width * thick_boost * (0.14 + 0.86 * taper);
                            let a = la.weight
                                * (0.18 + 0.82 * (1.0 - u).powf(0.92))
                                * clamp(density, 0.5, 1.15);
                            self.stamp_strand_aa(
                                x,
                                y,
                                hw,
                                a,
                                x - px,
                                y - py,
                                if la.upper { 3 } else { 4 },
                            );
                            px = x;
                            py = y;
                        }
                    }
                }
            }
        }

        // Drifting ambient spores (Entity)
        if config.show_spores && fc.anatomy == AnatomyId::Entity {
            for sp in &self.tables.spores {
                let sx = sp.x + (t * 0.28 + sp.phase).sin() * 0.24 + sp.vx * (t * 0.13).sin();
                let sy = sp.y + (t * 0.23 + sp.phase * 1.3).cos() * 0.18 + sp.vy * (t * 0.11).cos();
                let c = ((self.cx + sx * self.scale) / self.step_x).floor() as i32;
                let r = ((self.cy + sy * self.scale) / self.step_y).floor() as i32;
                if c >= 0 && r >= 0 && (c as usize) < w && (r as usize) < h {
                    let twinkle = 0.45 + 0.55 * (t * 1.1 + sp.phase * 2.1).sin();
                    let idx = r as usize * w + c as usize;
                    self.spore_cov[idx] = self.spore_cov[idx].max(sp.size * twinkle);
                }
            }
        }

        // Tear anchors for sadness droplets
        self.tear_anchors.clear();
        if !pose.tears.is_empty() {
            let ref_ap = match fc.anatomy {
                AnatomyId::Entity => entity_aperture_at(0.0, pose, fc.params),
                AnatomyId::Masculine => masc_aperture_at(0.0, &fc.masc_rig, pose),
                AnatomyId::Feminine => fem_aperture_at(0.0, pose, fc.params),
            };
            let span = ref_ap.right_x - ref_ap.left_x;
            for td in &pose.tears {
                let ax = ref_ap.left_x + td.anchor_t * span;
                let ap = match fc.anatomy {
                    AnatomyId::Entity => entity_aperture_at(ax, pose, fc.params),
                    AnatomyId::Masculine => masc_aperture_at(ax, &fc.masc_rig, pose),
                    AnatomyId::Feminine => fem_aperture_at(ax, pose, fc.params),
                };
                let ay = ap.lower + 0.008;
                let r_scale = 0.55 + 0.45 * sstep(0.0, 1.0, td.swell);
                self.tear_anchors.push(TearAnchor {
                    ax,
                    ay,
                    cx: ax + td.x,
                    cy: ay + td.y_offset,
                    rx: td.radius * r_scale * 0.88,
                    ry: td.radius * r_scale * 1.34,
                    alpha: td.alpha * clamp(0.45 + 0.55 * td.swell, 0.0, 1.0),
                    swell: td.swell,
                });
            }
        }
    }

    fn apply_tears(
        &self,
        x: f32,
        y: f32,
        out: &mut SampleOut,
        reflections: f32,
        is_pixel: bool,
        aa: f32,
    ) {
        for td in &self.tear_anchors {
            let dx = x - td.cx;
            let dy = y - td.cy;
            if y >= td.ay - 0.01 && y < td.cy - td.ry * 0.35 && td.swell > 0.85 {
                let u_trail = clamp((y - td.ay) / (td.cy - td.ay).max(0.04), 0.0, 1.0);
                let tx = lerp(td.ax, td.cx, u_trail);
                let t_dist = (x - tx).abs();
                let t_w = td.rx * (0.28 + 0.25 * u_trail);
                if t_dist < t_w * 1.8 {
                    let tv = (1.0 - sstep(0.15, 1.0, t_dist / t_w))
                        * u_trail
                        * td.alpha
                        * 0.34
                        * reflections;
                    if tv > 0.03 {
                        out.c = [
                            lerp(out.c[0], 214.0, tv * 0.55),
                            lerp(out.c[1], 232.0, tv * 0.55),
                            lerp(out.c[2], 250.0, tv * 0.6),
                        ];
                        out.is_body = true;
                        out.lum = clamp(out.lum.max(tv * 0.9), 0.0, 1.0);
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
                mix_rgb(&mut out.c, C_TEAR_SHADOW, sh_a);
            }
            let vn = dy / td.ry;
            let pinch = if vn < 0.0 {
                clamp(1.0 + vn * 0.62, 0.12, 1.0)
            } else {
                1.0 + vn * 0.12
            };
            let un = dx / (td.rx * pinch);
            let d = h2(un, vn);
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
                out.c[0] * 0.88 + 42.0 + rim * 26.0,
                out.c[1] * 0.92 + 54.0 + rim * 34.0,
                out.c[2] * 0.98 + 72.0 + rim * 44.0,
            ];
            out.c = [
                lerp(out.c[0], glass[0], a * 0.62),
                lerp(out.c[1], glass[1], a * 0.64),
                lerp(out.c[2], glass[2], a * 0.68),
            ];
            mix_rgb(
                &mut out.c,
                [
                    C_TEAR_SHADOW[0] + 24.0,
                    C_TEAR_SHADOW[1] + 32.0,
                    C_TEAR_SHADOW[2] + 44.0,
                ],
                rim * a * 0.28,
            );
            let sp1 = gauss(h2((un + 0.34) / 0.34, (vn + 0.18) / 0.28), 1.0) * 1.15 * reflections;
            let sp2 = gauss(h2((un - 0.18) / 0.56, (vn - 0.52) / 0.28), 1.0) * 0.78 * reflections;
            let glint = clamp((sp1 + sp2) * a, 0.0, 0.98);
            mix_rgb(&mut out.c, C_WHITE, glint);
            out.is_body = true;
            if a > 0.28 {
                out.reg = CellRegion::Tear;
                out.lum = clamp(0.42 + glint * 0.65, 0.0, 1.0);
                out.bg_factor = 0.28;
                out.fg_boost = 1.25;
            }
        }
    }

    /// Blends the vibrant anime heart-shaped pupil styling on top of a pupil base color
    /// whenever `ps.heart_mix > 0`. Also applies radiant soft outer bloom on the iris.
    #[inline]
    fn style_heart_pupil(
        base_pupil: Rgb,
        ps: PupilSample,
        vn: f32,
        lid_sh: f32,
        heart_rgb: Rgb,
        config: &EyeConfig,
    ) -> Rgb {
        if ps.heart_mix <= 0.002 {
            return base_pupil;
        }
        let hm = ps.heart_mix;
        let hi = clamp(config.heart_intensity, 0.0, 1.5);
        let hg = clamp(config.heart_glow, 0.0, 1.5);
        // Deep jewel-pink gradient inside the heart: brighter near lower curve & inner rim
        let core_depth = clamp((-ps.heart_sd) * 2.1, 0.0, 1.0);
        let inner_rim = sstep(0.55, 0.99, ps.pf);
        let lower_sheen = sstep(-0.25, 0.65, vn) * (1.0 - core_depth * 0.35);
        let dark_heart = [
            heart_rgb[0] * 0.26,
            heart_rgb[1] * 0.14,
            heart_rgb[2] * 0.24,
        ];
        let bright_heart = [
            (heart_rgb[0] + 68.0).min(255.0),
            (heart_rgb[1] + 58.0).min(255.0),
            (heart_rgb[2] + 68.0).min(255.0),
        ];
        let mut hc = lerp_rgb(
            dark_heart,
            heart_rgb,
            clamp(
                0.45 + (1.0 - core_depth) * 0.45 + lower_sheen * 0.28,
                0.0,
                1.0,
            ),
        );
        mix_rgb(
            &mut hc,
            bright_heart,
            clamp(
                inner_rim * (0.45 + 0.35 * hg) + lower_sheen * 0.22 * hg,
                0.0,
                0.92,
            ),
        );
        scale_rgb(&mut hc, clamp(0.58 + 0.48 * lid_sh + 0.22 * hg, 0.45, 1.35));
        let k = clamp(hm * clamp(0.18 + hi * 0.82, 0.0, 1.0), 0.0, 1.0);
        lerp_rgb(base_pupil, hc, k)
    }

    #[inline]
    fn apply_heart_iris_glow(
        iris_c: &mut Rgb,
        ps: PupilSample,
        heart_rgb: Rgb,
        config: &EyeConfig,
    ) {
        if ps.heart_mix <= 0.002 || ps.heart_sd <= -0.02 {
            return;
        }
        let hg = clamp(config.heart_glow, 0.0, 1.5);
        if hg <= 0.01 {
            return;
        }
        let halo = gauss(ps.heart_sd.max(0.0), 0.28) * ps.heart_mix * hg;
        let rim = gauss(ps.heart_sd.max(0.0), 0.055) * ps.heart_mix * (0.55 + 0.5 * hg);
        iris_c[0] = (iris_c[0] + heart_rgb[0] * halo * 0.62 + 255.0 * rim * 0.32).min(255.0);
        iris_c[1] = (iris_c[1] + heart_rgb[1] * halo * 0.48 + 215.0 * rim * 0.28).min(255.0);
        iris_c[2] = (iris_c[2] + heart_rgb[2] * halo * 0.58 + 240.0 * rim * 0.32).min(255.0);
    }

    /// 1. MASCULINE SHADER — ported directly from `second-best-eye/src/eye/renderer.ts`.
    #[allow(clippy::too_many_arguments)]
    fn sample_masculine(
        &self,
        x: f32,
        y: f32,
        s_idx: usize,
        ap: ApertureSlice,
        pose: &EyePose,
        config: &EyeConfig,
        fc: &FrameCtx<'_>,
    ) -> SampleOut {
        let mut out = SampleOut::default();
        let prof = &pose.profile;
        let rig = &fc.masc_rig;
        let iris = &fc.iris;
        let skin = &fc.skin;
        let refl = config.reflections;
        let detail = config.detail;
        let is_love = (prof.love_weight + prof.heart_weight) > 0.3 && prof.vein_flush < 0.08;

        let in_eye = ap.in_range && pose.lid > 0.025 && y > ap.upper && y < ap.lower;
        if in_eye {
            out.is_body = true;
            out.alpha = 1.0;
            let d_up = y - ap.upper;
            let d_low = ap.lower - y;
            let d_edge = d_up.min(d_low);

            let nx = clamp(x / 1.18, -0.98, 0.98);
            let ny = clamp((y - fc.iris_y_off) / 1.02, -0.98, 0.98);
            let nz = (1.0 - nx * nx * 0.68 - ny * ny * 0.58).max(0.08).sqrt();
            let diff = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]).max(0.0);

            let mut sh = 0.78 + 0.16 * diff;
            let cast_shadow =
                (1.0 - sstep(0.04, 0.175, d_up)) * 0.54 + 0.26 * (-d_up / 0.055).exp();
            sh -= cast_shadow;
            sh -= 0.14 * (-d_low / 0.085).exp();
            sh -= 0.18 * sstep(0.68, 1.18, x.abs());

            let mut c = skin.sclera;
            scale_rgb(&mut c, clamp(sh, 0.36, 0.99));
            mix_rgb(
                &mut c,
                skin.sclera_shadow,
                clamp(cast_shadow * 0.78 + (0.94 - sh) * 0.32, 0.0, 0.68),
            );

            let corner_t = (1.0 - sstep(0.0, 0.16, ap.t)).max(sstep(0.86, 1.0, ap.t));
            let red_factor = 0.14 + if is_love { 0.0 } else { prof.vein_flush * 0.36 };
            mix_rgb(
                &mut c,
                skin.caruncle,
                clamp(corner_t * red_factor, 0.0, 0.44),
            );
            if prof.sclera_flush > 0.01 {
                mix_rgb(
                    &mut c,
                    prof.flush_color,
                    prof.sclera_flush * (0.18 + corner_t * 0.28),
                );
            }
            if d_low < 0.036 {
                mix_rgb(&mut c, skin.waterline, (1.0 - d_low / 0.036) * 0.34);
            }
            out.reg = CellRegion::Sclera;
            out.bg_factor = 0.34;
            out.fg_boost = 1.04;

            // Delicate inner medial tear duct (caruncle)
            if ap.t < 0.115 {
                let cx_car = rig.left_x + (rig.right_x - rig.left_x) * 0.024;
                let cy_car = rig.inner_y + 0.006;
                let cd = h2((x - cx_car) / 0.145, (y - cy_car) / 0.072);
                if cd < 1.15 {
                    let car = 1.0 - sstep(0.12, 1.12, cd);
                    mix_rgb(&mut c, skin.caruncle, car * 0.56);
                    mix_rgb(&mut c, skin.shadow, car * 0.22);
                    let dot =
                        gauss(h2(x - (cx_car + 0.018), y - (cy_car - 0.004)), 0.018) * refl * 0.48;
                    mix_rgb(&mut c, C_WHITE, clamp(dot, 0.0, 0.72));
                    if car > 0.48 {
                        out.reg = CellRegion::Caruncle;
                    }
                }
            }

            if d_edge < fc.edge_band * 0.9 {
                out.edge_mag = 1.0 - d_edge / (fc.edge_band * 0.9);
                let slope = if d_up < d_low {
                    ap.upper_slope
                } else {
                    ap.lower_slope
                };
                let nl = h2(slope, 1.0);
                out.norm_x = if d_up < d_low { slope } else { -slope } / nl;
                out.norm_y = if d_up < d_low { -1.0 } else { 1.0 } / nl;
            }

            let vcov = self.vein_cov[s_idx];
            let vein_thresh = if prof.vein_flush > 0.5 { 0.18 } else { 0.34 };
            if vcov > vein_thresh && out.reg != CellRegion::Caruncle && !is_love {
                let va = clamp(
                    (vcov - (vein_thresh - 0.06)) * (0.18 + prof.vein_flush * 0.72),
                    0.0,
                    0.92,
                );
                mix_rgb(&mut c, skin.vein, va * 0.46);
                if prof.sclera_flush > 0.05 {
                    mix_rgb(&mut c, prof.flush_color, prof.sclera_flush * va * 0.24);
                }
                if va > 0.30 {
                    out.reg = CellRegion::Vein;
                    out.dir_x = self.vein_dx[s_idx];
                    out.dir_y = self.vein_dy[s_idx];
                    out.contrast = va;
                    out.fg_boost = 1.12;
                }
            }

            // 3D recessed Masculine hunter iris + pupil (with Rage slit & Heart SDF!)
            let y_eye = y - fc.iris_y_off;
            let fz = fc.f[2].max(0.24);
            let z = (fc.iris_d - fc.f[0] * x - fc.f[1] * y_eye) / fz;
            let px = x - fc.f[0] * fc.iris_d;
            let py = y_eye - fc.f[1] * fc.iris_d;
            let pz = z - fc.f[2] * fc.iris_d;
            let ia = px * fc.r_ax[0] + py * fc.r_ax[1] + pz * fc.r_ax[2];
            let ib = (px * fc.d_ax[0] + py * fc.d_ax[1] + pz * fc.d_ax[2]) / fc.iris_oval;
            let rr = h2(ia, ib);
            let rn = rr / fc.iris_r;

            if (0.98..1.16).contains(&rn) {
                scale_rgb(&mut c, 1.0 - 0.22 * gauss(rn - 1.03, 0.055));
            }

            if rn < 1.045 {
                let s_c = c;
                let i_theta = ib.atan2(ia);
                let un = ia / fc.iris_r;
                let vn = ib / fc.iris_r;
                let ps = pupil_field(
                    un,
                    vn,
                    i_theta,
                    pose.pupil,
                    pose,
                    AnatomyId::Masculine,
                    fc.params.pupil_shape,
                    config,
                );
                let glow_mul =
                    fc.params.iris_glow * clamp(0.65 + prof.iris_caustic * 0.45, 0.45, 1.55);
                let upper_shade = 1.0 - sstep(0.06, 0.24, d_up);
                let lid_sh = clamp(
                    1.0 - upper_shade * 0.56 - 0.14 * (-d_low / 0.06).exp(),
                    0.32,
                    1.0,
                );
                let pupil_aa = if fc.is_pixel {
                    let slit_pad = if prof.rage_slit > 0.25 { 2.4 } else { 1.0 };
                    clamp(fc.aa * 4.8 * slit_pad, 0.018, 0.16)
                } else {
                    0.01
                };
                let iris_mix = sstep(1.0 - pupil_aa, 1.0 + pupil_aa, ps.pf);

                // Deep velvet masculine pupil
                let mut pc = [
                    iris.pupil_tint[0] * 0.16,
                    iris.pupil_tint[1] * 0.16,
                    iris.pupil_tint[2] * 0.18,
                ];
                let edge_ring = sstep(0.68, 0.98, ps.pf);
                mix_rgb(&mut pc, iris.pupil_tint, edge_ring * 0.46 * lid_sh);
                let inner_glow =
                    gauss(h2(un - 0.05, vn - 0.14), 0.34) * prof.tapetum_amp * 0.38 * lid_sh;
                mix_rgb(&mut pc, iris.base, clamp(inner_glow, 0.0, 0.42));
                pc = Self::style_heart_pupil(pc, ps, vn, lid_sh, fc.heart_rgb, config);

                // Piercing hunter iris stroma
                let mut ic = pc;
                let ca = if rr > 1e-5 { ia / rr } else { 1.0 };
                let sa = if rr > 1e-5 { ib / rr } else { 0.0 };
                let mut lim = 0.0;
                let mut crypt_a = 0.0;
                let mut fleck_a = 0.0;
                let mut col_bump = 0.0;
                let mut fibre = 0.0;
                let mut pulse = 0.0;

                if iris_mix > 0.002 {
                    let d_in = (ps.pf - 1.0).max(0.0);
                    let d_out = (1.0 - rn).max(0.001);
                    let tr = clamp(d_in / (d_in + d_out * 0.88), 0.0, 1.0);
                    let rt = lerp(0.28, 1.0, tr);
                    (crypt_a, fleck_a) = self.tables.sample_iris_lut(ca * rt, sa * rt);

                    let wob = 0.028 * (i_theta * 7.0 + tr * 4.5).sin()
                        + 0.015 * (i_theta * 15.0 - tr * 6.2).sin();
                    let th = i_theta + wob * (1.0 - tr * 0.4);
                    let f1 = (th * 82.0 + 2.2 * (i_theta * 11.0 + tr * 7.2).sin()).sin();
                    let f2 = (th * 38.0 - 1.8 * (i_theta * 7.0 - tr * 5.4).sin()).sin();
                    let f3 = (th * 12.0 + 1.4 * (i_theta * 4.0 + 0.8).sin()).sin();
                    fibre = (f1 * 0.42 + f2 * 0.36 + f3 * 0.22) * clamp(detail, 0.35, 1.5);
                    pulse = if prof.iris_pulse_amp > 0.015 {
                        (pose.pulse_phase - tr * 13.0).sin() * prof.iris_pulse_amp * 0.45
                    } else {
                        0.0
                    };

                    let v_top = sstep(0.14, -0.76, vn);
                    let v_bot = sstep(-0.12, 0.78, vn);
                    ic = iris.centre;
                    mix_rgb(&mut ic, iris.base, sstep(0.08, 0.52, tr));
                    mix_rgb(
                        &mut ic,
                        iris.deep,
                        v_top * 0.72 + sstep(0.68, 0.98, tr) * 0.52,
                    );
                    if fibre + pulse > 0.0 {
                        mix_rgb(
                            &mut ic,
                            iris.light,
                            clamp((fibre + pulse) * (0.42 + 0.36 * tr), 0.0, 0.82),
                        );
                    } else {
                        mix_rgb(
                            &mut ic,
                            iris.deep,
                            clamp(-(fibre + pulse) * 0.68, 0.0, 0.80),
                        );
                    }
                    let col_r = 0.34 + 0.036 * (i_theta * 18.0).sin();
                    col_bump = gauss(tr - col_r, 0.036);
                    mix_rgb(&mut ic, iris.light, col_bump * 0.56);
                    mix_rgb(&mut ic, iris.deep, gauss(tr, 0.06) * 0.62);
                    mix_rgb(&mut ic, iris.crypt, crypt_a * 0.58 * detail);
                    mix_rgb(&mut ic, iris.fleck, fleck_a * 0.62 * detail);

                    let caustic_dir = clamp(ca * 0.46 + sa * 0.88, 0.0, 1.0);
                    let caustic = caustic_dir * caustic_dir * gauss(tr - 0.52, 0.32) * glow_mul;
                    mix_rgb(&mut ic, iris.caustic, clamp(caustic * 0.72, 0.0, 0.88));
                    mix_rgb(
                        &mut ic,
                        iris.fleck,
                        clamp(caustic * 0.34 * v_bot, 0.0, 0.52),
                    );

                    mix_rgb(
                        &mut ic,
                        prof.flush_color,
                        prof.flush_amp * (0.24 + 0.22 * fibre.max(0.0) + 0.24 * pulse.max(0.0)),
                    );
                    // Extra warm-glow rim when dilated in love
                    if prof.love_weight > 0.1 && ps.heart_mix < 0.2 {
                        let rim_glow =
                            gauss(rn - 0.86, 0.08) * prof.love_weight * (0.4 + 0.6 * v_bot);
                        mix_rgb(&mut ic, iris.caustic, clamp(rim_glow * 0.65, 0.0, 0.8));
                    }
                    lim = sstep(0.80, 0.985, rn + 0.012 * (i_theta * 16.0).sin());
                    mix_rgb(
                        &mut ic,
                        iris.limbus,
                        clamp(lim * 0.95 * fc.params.limbal_strength, 0.0, 0.98),
                    );
                    scale_rgb(
                        &mut ic,
                        lid_sh * (0.96 + 0.14 * clamp(-(ca + sa) * 0.45, -1.0, 1.0)),
                    );
                    Self::apply_heart_iris_glow(&mut ic, ps, fc.heart_rgb, config);
                }

                c = lerp_rgb(pc, ic, iris_mix);
                if ps.pf < 1.0 {
                    if ps.heart_mix > 0.45 {
                        out.reg = if ps.pf > 0.86 {
                            CellRegion::HeartRim
                        } else {
                            CellRegion::HeartPupil
                        };
                        if ps.pf > 0.86 {
                            out.edge_mag = out.edge_mag.max(0.85);
                            out.norm_x = -ca;
                            out.norm_y = -sa;
                        }
                        out.bg_factor = 0.52;
                        out.fg_boost = 1.3;
                    } else if ps.pf > 0.88 {
                        let rk = (ps.pf - 0.88) / 0.12;
                        mix_rgb(&mut c, iris.centre, rk * 0.42 * lid_sh);
                        out.reg = CellRegion::PupilRim;
                        out.edge_mag = out.edge_mag.max(rk * 0.72);
                        out.norm_x = -ca;
                        out.norm_y = -sa;
                        out.bg_factor = 0.0;
                    } else {
                        out.reg = CellRegion::Pupil;
                        out.bg_factor = 0.0;
                    }
                } else {
                    out.contrast = fibre.abs() * 0.68 + pulse.max(0.0) * 0.25;
                    out.dir_x = fc.r_ax[0] * ia + fc.d_ax[0] * ib;
                    out.dir_y = fc.r_ax[1] * ia + fc.d_ax[1] * ib;
                    out.fg_boost = 1.26;
                    if lim > 0.54 {
                        out.reg = CellRegion::Limbus;
                        if rn > 0.93 && rn < 1.01 {
                            out.edge_mag = out.edge_mag.max(lim);
                        }
                        out.norm_x = ca;
                        out.norm_y = sa;
                        out.bg_factor = 0.28;
                    } else if crypt_a > 0.48 {
                        out.reg = CellRegion::Crypt;
                        out.bg_factor = 0.20;
                    } else if fleck_a > 0.5 {
                        out.reg = CellRegion::Fleck;
                        out.bg_factor = 0.36;
                    } else if col_bump > 0.64 {
                        out.reg = CellRegion::Collarette;
                        out.bg_factor = 0.38;
                    } else {
                        out.reg = CellRegion::Iris;
                        out.bg_factor = 0.40;
                    }
                }

                if rn > 0.985 {
                    let edge = 1.0 - sstep(0.985, 1.045, rn);
                    c = lerp_rgb(s_c, c, edge);
                    if edge < 0.42 {
                        out.reg = CellRegion::Limbus;
                    }
                }

                // Exact Masculine catchlights from `second-best-eye` (composited ON TOP of pupil/heart!)
                let moist = clamp((0.82 + pose.moisture * 0.26) * refl, 0.0, 2.2);
                let spark = prof.sparkle;
                let hi_col = if ps.heart_mix > 0.35 {
                    C_ROSE_WHITE
                } else if spark > 0.25 {
                    C_WARM_WHITE
                } else {
                    C_WHITE
                };
                let du = un + 0.41;
                let dv = vn + 0.26;
                let rx = du * 0.80 + dv * 0.60;
                let ry = -du * 0.60 + dv * 0.80 + rx * rx * 0.45;
                let sq =
                    ((rx.abs() / 0.155).powf(2.8) + (ry.abs() / 0.105).powf(2.8)).powf(1.0 / 2.8);
                let main_win = (1.0 - sstep(0.58, 1.08, sq)) * 1.08;
                let main_halo = (-sq * sq * 0.32).exp() * 0.16;
                let hd2 = h2(un - 0.38, vn - 0.30) / 0.068;
                let sec_pin = (1.0 - sstep(0.42, 1.02, hd2)) * (0.86 + spark * 0.35);
                let upper_sheen = (-((vn + 0.48 - un * un * 0.22) / 0.085).powi(2)).exp()
                    * (1.0 - sstep(0.10, 0.48, un.abs()))
                    * 0.14;
                let love_dot = if spark > 0.3 {
                    (1.0 - sstep(0.35, 1.0, h2(un - 0.44, vn + 0.22) / 0.056)) * spark * 0.62
                } else {
                    0.0
                };
                let hi = (main_win + main_halo + sec_pin + upper_sheen + love_dot) * moist;
                if hi > 0.01 {
                    mix_rgb(&mut c, hi_col, clamp(hi, 0.0, 0.99));
                    if hi > 0.42 {
                        out.reg = CellRegion::Catchlight;
                        out.bg_factor = 0.28;
                        out.fg_boost = 1.22;
                    }
                }
            }

            // Wet lower tear meniscus & pooling
            let pool = pose.tear_pool;
            let pool_band = 0.045 + pool * 0.068;
            if out.reg != CellRegion::Catchlight && d_low < pool_band {
                let mut tear = gauss(d_low - 0.012, 0.011)
                    * (0.22 + 0.78 * gauss(x + 0.04, 0.76))
                    * pose.moisture
                    * refl;
                if pool > 0.05 {
                    let swell =
                        (gauss(ap.t - 0.34, 0.18) * 1.15 + gauss(ap.t - 0.62, 0.16) * 0.68) * pool;
                    let shimmer = 0.78 + 0.22 * (pose.time * 3.8 + x * 18.0).sin();
                    let pool_fill =
                        (1.0 - sstep(0.0, 0.025 + swell * 0.055, d_low)) * swell * shimmer;
                    tear = tear.max(pool_fill * 1.35);
                    let crest =
                        gauss(d_low - (0.018 + swell * 0.042), 0.01) * swell * shimmer * 1.4;
                    tear = tear.max(crest);
                    mix_rgb(&mut c, C_FILL, clamp(pool_fill * 0.38, 0.0, 0.45));
                }
                if tear > 0.36 {
                    mix_rgb(&mut c, C_WHITE, clamp((tear - 0.28) * 0.88, 0.0, 0.88));
                    out.reg = CellRegion::Meniscus;
                    out.bg_factor = 0.24;
                }
            }

            // Crisp dark inner edge along upper lash line
            if d_up < 0.022 && out.reg != CellRegion::Catchlight {
                mix_rgb(&mut c, fc.lash_core, (1.0 - d_up / 0.022) * 0.65);
            }
            out.c = c;
            out.lum = luma(c);
        } else {
            // Masculine orbital skin, lids, crisp liner & brow (from `second-best-eye`, softened outer vignette)
            let show_brow = fc.params.brow_visible;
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
            let skin_alpha = (1.0 - sstep(0.38, 1.0, e_dist)).powf(1.28);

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
                let mut crease_line = 0.0;
                let mut hood_shadow = 0.0;
                let mut blush_amt = 0.0;
                let span_env = if ap.in_range {
                    (PI * clamp(ap.t, 0.0, 1.0)).sin().max(0.0).powf(0.68)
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
                            sh += span_env * pose.lid * (0.14 * (PI * p).sin() - 0.16 * p * p);
                        } else {
                            let above = -d_crease;
                            hood_shadow = gauss(above - 0.04, 0.14)
                                * span_env
                                * rig.hood_depth
                                * 0.34
                                * lid_open;
                            sh -= hood_shadow;
                            sh += gauss(above - 0.22, 0.18) * span_env * 0.14 * lid_open;
                        }
                    }
                    if d_low > 0.0 {
                        let cushion_center = ((ap.lower_crease - ap.lower) * 0.45).max(0.05);
                        sh += gauss(d_low - cushion_center, 0.065) * span_env * 0.07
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
                            (x - fc.f[0] * 0.44) / 0.56,
                            (y - (ap.upper - 0.22) - fc.f[1] * 0.24) / 0.34,
                        ),
                        1.0,
                    );
                    let closed_shade = gauss(y - (ap.upper - 0.02), 0.12) * span_env * 0.08;
                    sh += (1.0 - pose.lid / 0.45) * (bulge * 0.16 - closed_shade);
                }

                let dx_out = x - rig.right_x;
                if dx_out > -0.06 && dx_out < 0.30 {
                    let wt = sstep(-0.06, 0.04, dx_out) * (1.0 - sstep(0.06, 0.30, dx_out));
                    let tail_shade =
                        gauss(y - (rig.outer_y - dx_out.max(0.0) * 0.12), 0.07) * wt * 0.14;
                    blush_amt = blush_amt.max(tail_shade);
                    sh -= tail_shade * 0.45;
                }

                let grain = (vnoise(x * 9.0 + 11.3, y * 9.0 + 5.7) - 0.5) * 0.028 * detail;
                sh = clamp(sh + grain, 0.22, 1.16);

                let mut c = if sh < 0.45 {
                    lerp_rgb(skin.deep, skin.shadow, sh / 0.45)
                } else if sh < 0.78 {
                    lerp_rgb(skin.shadow, skin.base, (sh - 0.45) / 0.33)
                } else {
                    let mut tmp =
                        lerp_rgb(skin.base, skin.light, clamp((sh - 0.78) / 0.28, 0.0, 1.0));
                    if sh > 1.0 {
                        mix_rgb(&mut tmp, skin.highlight, clamp((sh - 1.0) * 3.0, 0.0, 0.65));
                    }
                    tmp
                };

                mix_rgb(&mut c, skin.blush, clamp(blush_amt, 0.0, 0.42));
                mix_rgb(&mut c, skin.crease, clamp(crease_line * 0.78, 0.0, 0.85));
                mix_rgb(&mut c, skin.shadow, clamp(hood_shadow * 0.65, 0.0, 0.55));
                if prof.sparkle > 0.2 && prof.tear_rate < 0.1 {
                    let b_col = if prof.heart_weight > 0.3 {
                        lerp_rgb(skin.blush, fc.heart_rgb, 0.28)
                    } else {
                        skin.blush
                    };
                    mix_rgb(
                        &mut c,
                        b_col,
                        prof.sparkle
                            * 0.16
                            * (1.0 - sstep(0.1, 0.7, h2(x * 0.6, (y - 0.22) * 1.1))),
                    );
                }

                // Upper & subtle lower lash line
                let mut liner_cov = 0.0f32;
                let mut liner_dy = 0.0f32;
                if ap.in_range {
                    let u_t = clamp(ap.t, 0.0, 1.0);
                    let lid_thin = lerp(0.66, 1.0, pose.lid);
                    let u_thick = lerp(0.026, 0.056, sstep(0.02, 0.38, u_t))
                        * (1.0 - 0.22 * sstep(0.84, 1.0, u_t))
                        * lid_thin
                        * fc.params.eyeliner_weight;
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
                    if (-0.008..0.045).contains(&d_low) && u_t > 0.24 {
                        let l_env = sstep(0.24, 0.78, u_t) * (1.0 - 0.28 * sstep(0.92, 1.0, u_t));
                        let lc = (1.0 - sstep(0.008, 0.032, (d_low - 0.012).abs()))
                            * l_env
                            * 0.42
                            * fc.params.eyeliner_weight;
                        if lc > liner_cov {
                            liner_cov = lc;
                            liner_dy = ap.lower_slope;
                        }
                    }
                    if liner_cov > 0.04 {
                        mix_rgb(&mut c, fc.lash_core, clamp(liner_cov * 0.94, 0.0, 0.96));
                    }
                }

                // Sculpted Masculine eyebrow
                let mut brow_cov = 0.0f32;
                let mut brow_dx = 1.0f32;
                let mut brow_dy = 0.0f32;
                if show_brow {
                    let (bc, bdx, bdy, bt) = masc_brow_coverage(x, y, rig);
                    if bc > 0.03 {
                        let diag = x * 0.88 + y * 0.48;
                        let hair = 0.86 + 0.14 * vnoise(diag * 34.0 + bt * 4.0, y * 14.0);
                        let head_feather = lerp(0.58, 1.0, sstep(0.02, 0.24, bt));
                        brow_cov = clamp(
                            bc * hair * head_feather * 0.92 * fc.params.brow_strength,
                            0.0,
                            0.95,
                        );
                        brow_dx = bdx;
                        brow_dy = bdy;
                        mix_rgb(&mut c, skin.brow, brow_cov);
                    }
                }

                let scov = if matches!(self.strand_kind[s_idx], 3 | 4) {
                    self.strand_cov[s_idx]
                } else {
                    0.0
                };
                if scov > 0.08 {
                    mix_rgb(&mut c, fc.lash_core, clamp(scov * 0.92, 0.0, 0.96));
                }

                let bg = Self::backdrop_at(x, y, fc.void_bg, fc.halo_bg);
                c = lerp_rgb(bg, c, skin_alpha);
                out.c = c;
                out.lum = luma(c);
                if liner_cov > 0.36 || scov > 0.34 {
                    out.reg = CellRegion::Lash;
                    out.dir_x = if scov > 0.34 {
                        self.strand_dx[s_idx]
                    } else {
                        1.0
                    };
                    out.dir_y = if scov > 0.34 {
                        self.strand_dy[s_idx]
                    } else {
                        liner_dy
                    };
                    out.contrast = liner_cov.max(scov);
                    out.bg_factor = 0.42 * skin_alpha;
                    out.fg_boost = 1.1;
                } else if brow_cov > 0.30 {
                    out.reg = CellRegion::Brow;
                    out.dir_x = brow_dx;
                    out.dir_y = brow_dy;
                    out.contrast = brow_cov;
                    out.bg_factor = 0.38 * skin_alpha;
                    out.fg_boost = 1.05;
                } else if crease_line > 0.46 {
                    out.reg = CellRegion::Sulcus;
                    out.dir_x = 1.0;
                    out.dir_y = ap.upper_slope;
                    out.bg_factor = 0.28 * skin_alpha;
                } else {
                    out.reg = CellRegion::Skin;
                    out.bg_factor = 0.28 * skin_alpha;
                    out.fg_boost = 1.04;
                }
            } else {
                out.c = Self::backdrop_at(x, y, fc.void_bg, fc.halo_bg);
            }
        }

        if !self.tear_anchors.is_empty() {
            self.apply_tears(x, y, &mut out, refl, fc.is_pixel, fc.aa);
        }
        out
    }

    /// 2. FEMININE SHADER — ported directly from `3d-best-eye/src/eye/renderer.ts` (Anime-Inspired Realism).
    #[allow(clippy::too_many_arguments)]
    fn sample_feminine(
        &self,
        x: f32,
        y: f32,
        s_idx: usize,
        ap: ApertureSlice,
        pose: &EyePose,
        config: &EyeConfig,
        fc: &FrameCtx<'_>,
    ) -> SampleOut {
        let bg = Self::backdrop_at(x, y, fc.void_bg, fc.halo_bg);
        let mut out = SampleOut {
            c: bg,
            fg_boost: 1.0,
            ..Default::default()
        };
        let prof = &pose.profile;
        let iris = &fc.iris;
        let skin = &fc.skin;
        let refl = config.reflections;
        let detail = config.detail;
        let is_love = (prof.love_weight + prof.heart_weight) > 0.3 && prof.vein_flush < 0.08;

        let vx = (x - 0.04) / 2.05;
        let vy = (y + 0.18) / 1.26;
        let v_rad = h2(vx, vy);
        let raw_fade = 1.0
            - sstep(
                if fc.is_pixel { 0.34 } else { 0.24 },
                if fc.is_pixel { 1.0 } else { 0.88 },
                v_rad,
            );
        let frame_alpha = raw_fade.powf(if fc.is_pixel { 1.22 } else { 1.35 });

        if frame_alpha <= 0.008 && self.strand_cov[s_idx] <= 0.02 && self.tear_anchors.is_empty() {
            return out;
        }

        let in_eye = ap.in_range && pose.lid > 0.025 && y > ap.upper && y < ap.lower;

        if frame_alpha > 0.008 {
            out.is_body = true;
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
                out.c = [
                    skin.sclera[0] * s_cl,
                    skin.sclera[1] * s_cl,
                    skin.sclera[2] * s_cl,
                ];
                mix_rgb(
                    &mut out.c,
                    skin.sclera_shadow,
                    clamp((0.92 - s_cl) * 0.62, 0.0, 0.65),
                );

                let vein_amt = if is_love {
                    0.01
                } else {
                    prof.vein_flush * fc.params.vein_amount
                };
                let med_corner = 1.0 - sstep(0.04, 0.22, ap.t);
                let lat_corner = sstep(0.84, 1.0, ap.t);
                let corner = (med_corner * 0.85).max(lat_corner * 0.6);
                mix_rgb(&mut out.c, skin.blush, corner * 0.18);
                mix_rgb(
                    &mut out.c,
                    skin.vein,
                    clamp(corner * vein_amt * 0.42 + vein_amt * 0.08, 0.0, 0.44),
                );
                if !is_love && prof.flush_amp > 0.02 && prof.vein_flush > 0.35 {
                    mix_rgb(
                        &mut out.c,
                        prof.flush_color,
                        prof.flush_amp * (0.06 + corner * 0.18),
                    );
                }
                out.reg = CellRegion::Sclera;
                out.bg_factor = 0.28;
                out.fg_boost = 1.04;

                let vcov = self.vein_cov[s_idx];
                let rage_cap = (prof.vein_flush - 0.65).max(0.0) * 1.45;
                let eff_cap = fc.params.vein_amount.max(if fc.params.vein_amount > 0.05 {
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
                    mix_rgb(&mut out.c, skin.vein, va * 0.58);
                    if rage_cap > 0.1 {
                        mix_rgb(&mut out.c, prof.flush_color, va * 0.28);
                    }
                    if va > 0.28 {
                        out.reg = CellRegion::Vein;
                        out.dir_x = self.vein_dx[s_idx];
                        out.dir_y = self.vein_dy[s_idx];
                        out.contrast = va;
                    }
                }

                // Delicate medial caruncle
                let car_t = ap.t / 0.115;
                if car_t < 1.05 {
                    let car_mask = (1.0 - sstep(0.45, 1.0, car_t))
                        * gauss((y - ap.midline - 0.008) / 0.095, 1.0);
                    let car_a = if fc.is_pixel {
                        clamp(car_mask * 1.45, 0.0, 1.0)
                    } else if car_mask > 0.32 {
                        1.0
                    } else {
                        0.0
                    };
                    if car_a > 0.02 {
                        let c_shade = 0.72 - 0.119 * (-d_up / 0.12).exp();
                        let mul = clamp(0.76 + c_shade * 0.28, 0.45, 1.08);
                        out.c = lerp_rgb(
                            out.c,
                            [
                                skin.caruncle[0] * mul,
                                skin.caruncle[1] * mul,
                                skin.caruncle[2] * mul,
                            ],
                            car_a * 0.92,
                        );
                        let c_glint = gauss(
                            h2((car_t - 0.36) / 0.22, (y - ap.midline - 0.01) / 0.022),
                            1.0,
                        ) * refl
                            * 0.82;
                        mix_rgb(&mut out.c, C_WHITE, clamp(c_glint * car_a, 0.0, 0.85));
                        if car_a > 0.48 {
                            out.reg = CellRegion::Caruncle;
                        }
                    }
                }

                // Recessed 3D Feminine jewel iris + pupil (verbatim `3d-best-eye` + Rage slit + Heart SDF!)
                let fz = fc.f[2].max(0.26);
                let y_rel = y - fc.iris_y_off;
                let z = (fc.iris_d - fc.f[0] * x - fc.f[1] * y_rel) / fz;
                let px = x - fc.f[0] * fc.iris_d;
                let py = y_rel - fc.f[1] * fc.iris_d;
                let pz = z - fc.f[2] * fc.iris_d;
                let ia = px * fc.r_ax[0] + py * fc.r_ax[1] + pz * fc.r_ax[2];
                let ib = (px * fc.d_ax[0] + py * fc.d_ax[1] + pz * fc.d_ax[2]) / fc.iris_oval;
                let rr = h2(ia, ib);
                let rn = rr / fc.iris_r;
                let un = ia / fc.iris_r;
                let vn = ib / fc.iris_r;
                let i_theta = ib.atan2(ia);

                if (0.96..1.16).contains(&rn) {
                    scale_rgb(&mut out.c, 1.0 - 0.2 * gauss(rn - 1.03, 0.06));
                }

                let mut active_heart_mix = 0.0f32;
                if rn < 1.045 {
                    let s_c = out.c;
                    let eff_pupil = (pose.pupil * 1.04).min(0.945);
                    let ps = pupil_field(
                        un,
                        vn,
                        i_theta,
                        eff_pupil,
                        pose,
                        AnatomyId::Feminine,
                        fc.params.pupil_shape,
                        config,
                    );
                    active_heart_mix = ps.heart_mix;

                    let lid_sh = clamp(
                        1.0 - 0.56 * (-d_up.max(0.0) / 0.145).exp()
                            - 0.1 * (-d_low.max(0.0) / 0.06).exp(),
                        0.24,
                        1.0,
                    );
                    let glow = clamp(fc.params.iris_glow, 0.0, 1.8);
                    let lim_str = clamp(fc.params.limbal_strength, 0.2, 1.5);
                    let pupil_aa = if fc.is_pixel {
                        let slit_pad = if prof.rage_slit > 0.25 { 2.4 } else { 1.0 };
                        clamp(fc.aa * 4.8 * slit_pad, 0.018, 0.16)
                    } else {
                        0.01
                    };
                    let iris_mix = sstep(1.0 - pupil_aa, 1.0 + pupil_aa, ps.pf);

                    // Glassy jewel depth inside feminine pupil
                    let mut pc = [
                        iris.limbus[0] * 0.36,
                        iris.limbus[1] * 0.36,
                        iris.limbus[2] * 0.42,
                    ];
                    let inner_pool =
                        sstep(-0.08, 0.72, vn) * (1.0 - sstep(0.68, 1.0, ps.pf)) * 0.44 * glow;
                    pc = lerp_rgb(
                        pc,
                        [
                            iris.deep[0] * 1.05 + 14.0,
                            iris.deep[1] * 1.05 + 18.0,
                            iris.deep[2] * 1.18 + 28.0,
                        ],
                        inner_pool,
                    );
                    let low_cres = gauss(ps.pf - 0.68, 0.22) * sstep(0.15, 0.85, vn) * 0.28 * glow;
                    pc[0] += iris.base[0] * low_cres;
                    pc[1] += iris.base[1] * low_cres;
                    pc[2] += iris.base[2] * low_cres;
                    pc = Self::style_heart_pupil(pc, ps, vn, lid_sh, fc.heart_rgb, config);

                    let mut ic = pc;
                    let ca = if rr > 1e-5 { ia / rr } else { 1.0 };
                    let sa = if rr > 1e-5 { ib / rr } else { 0.0 };
                    let mut fibre = 0.0;
                    let mut col_bump = 0.0;
                    let mut lim = 0.0;
                    let mut fleck_a = 0.0;

                    if iris_mix > 0.002 {
                        let d_in = (ps.pf - 1.0).max(0.0);
                        let d_out = (1.0 - rn).max(0.001);
                        let tr = clamp(d_in / (d_in + d_out * 0.88), 0.0, 1.0);
                        let twist = prof.iris_twist * 0.3;
                        let wob = 0.028 * (i_theta * 6.0 + tr * 4.5).sin()
                            + 0.015 * (i_theta * 13.0 - tr * 6.5).sin();
                        let th = i_theta + twist * (1.0 - tr * 0.7) + wob * (1.0 - tr * 0.45);

                        let v_grad = clamp((vn + 0.85) / 1.7, 0.0, 1.0);
                        ic = iris.deep;
                        mix_rgb(&mut ic, iris.base, sstep(0.18, 0.56, v_grad));
                        mix_rgb(&mut ic, iris.light, sstep(0.52, 0.88, v_grad) * 0.68);
                        mix_rgb(
                            &mut ic,
                            iris.deep,
                            sstep(0.62, 0.96, rn) * (0.55 - 0.18 * v_grad),
                        );

                        let f1 = (th * 68.0 + 1.8 * (i_theta * 11.0 + tr * 6.0).sin()).sin();
                        let f2 = (th * 34.0 - 1.5 * (i_theta * 7.0 - tr * 4.8).sin()).sin();
                        let petal = (i_theta * 14.0 + 0.9 * (i_theta * 5.0 + 0.6).sin()).sin();
                        fibre = (f1 * 0.34 + f2 * 0.38 + petal * 0.28) * (0.7 + 0.38 * detail);
                        if fibre > 0.0 {
                            mix_rgb(
                                &mut ic,
                                iris.light,
                                clamp(fibre * (0.34 + 0.36 * v_grad + 0.16 * tr), 0.0, 0.78),
                            );
                        } else {
                            mix_rgb(
                                &mut ic,
                                iris.deep,
                                clamp(-fibre * (0.48 - 0.14 * v_grad), 0.0, 0.68),
                            );
                        }

                        let col_r =
                            0.28 + 0.036 * (i_theta * 18.0 + 1.2 * (i_theta * 6.0).sin()).sin();
                        col_bump = gauss(tr - col_r, 0.055);
                        mix_rgb(
                            &mut ic,
                            iris.centre,
                            col_bump * 0.52 * (0.65 + 0.5 * v_grad) * glow,
                        );
                        mix_rgb(&mut ic, iris.limbus, gauss(tr, 0.055) * 0.42);
                        let mid_ring = gauss(rn - 0.68, 0.06) * (0.35 + 0.65 * v_grad);
                        mix_rgb(&mut ic, iris.light, mid_ring * 0.24 * glow);

                        let caustic_angle = clamp(sa * 0.88 + ca * 0.22, 0.0, 1.0);
                        let caustic_arc = caustic_angle.powf(1.65)
                            * gauss(rn - 0.58, 0.22)
                            * sstep(0.06, 0.42, tr);
                        let caustic_str = caustic_arc * prof.iris_caustic * glow * 0.68;
                        if caustic_str > 0.01 {
                            let ck = clamp(caustic_str * 0.72, 0.0, 0.76);
                            ic = lerp_rgb(ic, iris.caustic, ck);
                            if is_love {
                                ic[0] = (ic[0] + 24.0 * caustic_str).min(255.0);
                                ic[1] = (ic[1] + 14.0 * caustic_str).min(255.0);
                                ic[2] = (ic[2] + 12.0 * caustic_str).min(255.0);
                            }
                        }
                        let lower_rim_glow =
                            gauss(rn - 0.76, 0.034) * sa.max(0.0).powf(2.1) * glow * 0.28;
                        ic = lerp_rgb(ic, iris.fleck, clamp(lower_rim_glow, 0.0, 0.48));

                        let sp_raw = ((i_theta * 23.0 + tr * 17.0).sin()
                            * (i_theta * 37.0 - tr * 13.0).sin())
                        .max(0.0);
                        fleck_a = sp_raw.powi(8)
                            * sstep(0.1, 0.75, vn)
                            * (1.0 - sstep(0.72, 0.92, rn))
                            * detail;
                        if fleck_a > 0.05 {
                            mix_rgb(&mut ic, iris.fleck, clamp(fleck_a * 0.72 * glow, 0.0, 0.78));
                        }

                        let sky_band = gauss(vn + 0.42 + un * un * 0.22, 0.14)
                            * (1.0 - sstep(0.65, 0.9, rn))
                            * 0.18;
                        mix_rgb(&mut ic, iris.light, sky_band);

                        if prof.iris_pulse_amp > 0.01 {
                            let pulse =
                                (pose.pulse_phase - tr * 12.0).sin() * prof.iris_pulse_amp * 0.3;
                            if pulse > 0.0 {
                                mix_rgb(&mut ic, iris.fleck, pulse);
                            }
                        }

                        lim = sstep(0.79, 0.985, rn + 0.01 * (i_theta * 18.0).sin());
                        mix_rgb(&mut ic, iris.limbus, clamp(lim * 0.92 * lim_str, 0.0, 0.96));
                        if !is_love && prof.flush_amp > 0.02 {
                            mix_rgb(&mut ic, prof.flush_color, prof.flush_amp * 0.16);
                        }
                        if prof.love_weight > 0.1 && ps.heart_mix < 0.2 {
                            let rim_glow =
                                gauss(rn - 0.85, 0.08) * prof.love_weight * (0.4 + 0.6 * v_grad);
                            mix_rgb(&mut ic, iris.caustic, clamp(rim_glow * 0.72, 0.0, 0.85));
                        }

                        let upper_velvet = 1.0 - 0.38 * sstep(0.08, -0.78, vn);
                        let bowl = (0.94 + 0.14 * v_grad) * upper_velvet;
                        scale_rgb(
                            &mut ic,
                            clamp(bowl * lid_sh + caustic_arc * 0.14 * glow, 0.2, 1.12),
                        );
                        Self::apply_heart_iris_glow(&mut ic, ps, fc.heart_rgb, config);
                    }

                    out.c = lerp_rgb(pc, ic, iris_mix);
                    if ps.pf < 1.0 {
                        if ps.heart_mix > 0.45 {
                            out.reg = if ps.pf > 0.86 {
                                CellRegion::HeartRim
                            } else {
                                CellRegion::HeartPupil
                            };
                            if ps.pf > 0.86 {
                                out.edge_mag = out.edge_mag.max(0.88);
                                out.norm_x = -ca;
                                out.norm_y = -sa;
                            }
                            out.bg_factor = 0.56;
                            out.fg_boost = 1.3;
                        } else if ps.pf > 0.86 {
                            out.reg = CellRegion::PupilRim;
                            out.edge_mag = out.edge_mag.max((ps.pf - 0.86) / 0.14 * 0.72);
                            out.norm_x = -ca;
                            out.norm_y = -sa;
                            out.bg_factor = 0.06;
                        } else {
                            out.reg = CellRegion::Pupil;
                            out.bg_factor = 0.02;
                        }
                    } else {
                        out.contrast = fibre.abs() * 0.55;
                        out.dir_x = fc.r_ax[0] * ia + fc.d_ax[0] * ib;
                        out.dir_y = fc.r_ax[1] * ia + fc.d_ax[1] * ib;
                        out.fg_boost = 1.24;
                        if lim > 0.55 {
                            out.reg = CellRegion::Limbus;
                            if rn > 0.93 && rn < 1.01 {
                                out.edge_mag = out.edge_mag.max(lim);
                            }
                            out.norm_x = ca;
                            out.norm_y = sa;
                            out.bg_factor = 0.30;
                        } else if fleck_a > 0.4 {
                            out.reg = CellRegion::Fleck;
                            out.bg_factor = 0.38;
                        } else if col_bump > 0.62 {
                            out.reg = CellRegion::Collarette;
                            out.bg_factor = 0.40;
                        } else {
                            out.reg = CellRegion::Iris;
                            out.bg_factor = 0.42;
                        }
                    }

                    if rn > 0.985 {
                        let edge = 1.0 - sstep(0.985, 1.045, rn);
                        out.c = lerp_rgb(s_c, out.c, edge);
                    }
                }

                // Multi-layered anime-realist corneal catchlights (verbatim `3d-best-eye`)
                if refl > 0.04 {
                    let ccx = fc.f[0] * fc.cornea_d;
                    let ccy = fc.iris_y_off + fc.f[1] * fc.cornea_d;
                    let rc = fc.cornea_r;
                    let cdx = x - ccx;
                    let cdy = y - ccy;
                    let cd = h2(cdx, cdy);
                    if cd < rc * 1.12 {
                        let cun = cdx / rc;
                        let cvn = cdy / rc;
                        let dome_mask = 1.0 - sstep(0.84, 1.06, cd / rc);
                        let moist = (0.86 + pose.moisture * 0.24) * refl * dome_mask;

                        let k1x = cun + 0.32;
                        let k1y = cvn + 0.24;
                        let rot = -0.48f32;
                        let rx1 = k1x * rot.cos() - k1y * rot.sin();
                        let ry1 = k1x * rot.sin() + k1y * rot.cos();
                        let k1d = h2(rx1 / 0.14, ry1 / 0.088);
                        let primary = (1.0 - sstep(0.58, 1.04, k1d)) * 1.24;
                        let primary_halo = gauss(k1d, 1.42) * 0.22;
                        let companion = (1.0
                            - sstep(0.42, 1.02, h2((cun + 0.13) / 0.046, (cvn + 0.39) / 0.04)))
                            * 0.96;
                        let secondary = (1.0
                            - sstep(0.42, 1.02, h2((cun - 0.33) / 0.064, (cvn - 0.23) / 0.052)))
                            * 1.12;
                        let micro = (1.0
                            - sstep(0.4, 1.0, h2((cun + 0.56) / 0.042, (cvn - 0.06) / 0.036)))
                            * 0.52;
                        let r_ang = cvn.atan2(cun);
                        let rim_arc =
                            gauss(cd / rc - 0.74, 0.038) * gauss(r_ang - 0.88, 0.38) * 0.34;
                        let extra_love = if prof.sparkle > 0.2 {
                            (1.0 - sstep(0.35, 1.0, h2((cun - 0.42) / 0.05, (cvn + 0.18) / 0.046)))
                                * prof.sparkle
                                * 0.78
                        } else {
                            0.0
                        };
                        let hi_tint = if active_heart_mix > 0.35 {
                            C_ROSE_WHITE
                        } else if secondary > 0.35 || rim_arc > 0.16 {
                            C_COOL_WHITE
                        } else if prof.warm_glow > 0.3 {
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
                            + extra_love)
                            * moist;
                        if hi > 0.03 {
                            mix_rgb(&mut out.c, hi_tint, clamp(hi, 0.0, 0.98));
                            if hi > 0.34 {
                                out.reg = CellRegion::Catchlight;
                                out.bg_factor = 0.16;
                                out.fg_boost = 1.24;
                            }
                        }
                    }
                }

                // Soft translucent wet lower tear meniscus & pooling
                let pool = pose.tear_pool;
                let pool_focus = gauss(ap.t - 0.33, 0.24);
                let edge_fade = sstep(0.08, 0.24, ap.t) * (1.0 - sstep(0.76, 0.95, ap.t));
                let men_thick = 0.026 + pool * (0.032 + 0.052 * pool_focus);
                if out.reg != CellRegion::Catchlight && d_low < men_thick && edge_fade > 0.02 {
                    let body_film = (1.0 - sstep(0.0, men_thick, d_low))
                        * edge_fade
                        * pool
                        * (0.16 + 0.24 * pool_focus);
                    if body_film > 0.01 {
                        out.c = [
                            lerp(out.c[0], 210.0, body_film * 0.55),
                            lerp(out.c[1], 232.0, body_film * 0.6),
                            lerp(out.c[2], 250.0, body_film * 0.68),
                        ];
                    }
                    let crest_y = men_thick * if pool > 0.2 { 0.55 } else { 0.38 };
                    let crest = gauss(d_low - crest_y, 0.011 + pool * 0.008)
                        * edge_fade
                        * (0.25 + 0.75 * pool_focus)
                        * (pose.moisture * 0.26 + pool * 0.44)
                        * refl;
                    if crest > 0.08 {
                        mix_rgb(&mut out.c, C_COOL_WHITE, clamp(crest * 0.65, 0.0, 0.52));
                    }
                    if pool > 0.22 {
                        let spk =
                            (gauss(h2((ap.t - 0.32) / 0.055, (d_low - crest_y) / 0.018), 1.0)
                                * 0.78
                                + gauss(
                                    h2((ap.t - 0.44) / 0.042, (d_low - crest_y * 0.85) / 0.014),
                                    1.0,
                                ) * 0.62
                                + gauss(
                                    h2((ap.t - 0.22) / 0.036, (d_low - crest_y * 0.9) / 0.013),
                                    1.0,
                                ) * 0.56)
                                * pool
                                * (0.78 + 0.22 * (pose.time * 2.2 + ap.t * 9.0).sin())
                                * refl;
                        if spk > 0.14 {
                            mix_rgb(&mut out.c, C_WHITE, clamp(spk * 0.82, 0.0, 0.86));
                            out.reg = CellRegion::Meniscus;
                            out.bg_factor = 0.2;
                        }
                    }
                }

                if d_low < 0.022 && ap.t > 0.12 && ap.t < 0.92 {
                    let wl_a = (1.0 - sstep(0.0, 0.022, d_low)) * (PI * ap.t).sin() * 0.68;
                    mix_rgb(&mut out.c, skin.waterline, wl_a);
                    if wl_a > 0.38 && out.reg == CellRegion::Sclera {
                        out.reg = CellRegion::Waterline;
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
                    out.norm_x = if d_up < d_low { slope } else { -slope } / nl;
                    out.norm_y = if d_up < d_low { -1.0 } else { 1.0 } / nl;
                }
                out.lum = luma(out.c);
            } else {
                // Smooth sculpted Feminine periorbital skin, airy double-lid crease, aegyo-sal & delicate brow
                let d_up = ap.upper - y;
                let d_low = y - ap.lower;
                let mut sh = 0.62 - vx * 0.1 - vy * 0.12 - v_rad * v_rad * 0.28;
                sh -= 0.12 * gauss(h2(vx * 1.05, (vy + 0.02) * 1.25), 0.68);
                let mut crease_amt = 0.0f32;
                let mut blush_amt = 0.0f32;
                let in_fade = sstep(0.0, 0.12, ap.t) * (1.0 - sstep(0.88, 1.0, ap.t));
                let ext_fade = sstep(-0.04, 0.14, ap.t) * (1.0 - sstep(0.86, 1.1, ap.t));
                let tc = clamp(ap.t, 0.0, 1.0);

                if in_fade > 0.002 {
                    if y <= ap.upper && y >= ap.upper_crease {
                        let p = clamp(
                            (y - ap.upper_crease) / (ap.upper - ap.upper_crease).max(0.02),
                            0.0,
                            1.0,
                        );
                        let bulge = gauss(
                            h2(
                                (x - fc.f[0] * 0.42) / 0.52,
                                (p - 0.56 - fc.f[1] * 0.24) / 0.56,
                            ),
                            1.0,
                        );
                        sh += (0.2 * (PI * p).sin() + 0.14 * bulge - 0.08 * p * p) * in_fade;
                        blush_amt += 0.2 * (1.0 - p * 0.6) * sstep(0.18, 0.88, tc) * in_fade;
                    } else if y >= ap.lower && y <= ap.lower_crease {
                        let p = clamp(
                            (y - ap.lower) / (ap.lower_crease - ap.lower).max(0.02),
                            0.0,
                            1.0,
                        );
                        sh += 0.14 * (PI * p).sin() * (PI * tc).sin() * in_fade;
                        blush_amt += 0.18 * (PI * p).sin() * sstep(0.28, 0.92, tc) * in_fade;
                    }
                }
                if y < ap.upper_crease && ap.crease_env > 0.005 {
                    let d_above = ap.upper_crease - y;
                    let env = ap.crease_env * ext_fade;
                    sh += 0.1 * gauss(d_above - 0.12, 0.16) * env;
                    blush_amt += 0.28
                        * gauss(d_above - 0.04, 0.095)
                        * (0.35 + 0.65 * sstep(0.3, 0.96, tc))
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
                sh += 0.14 * gauss(h2((vx + 0.1) / 0.58, (vy + 0.32) / 0.36), 1.0);
                sh += (fbm2(x * 5.2 + 11.4, y * 5.2 + 6.8) - 0.5) * 0.018 * detail;
                sh = clamp(sh, 0.04, 1.12);

                out.c = if sh < 0.38 {
                    lerp_rgb(skin.deep, skin.shadow, sh / 0.38)
                } else if sh < 0.78 {
                    lerp_rgb(skin.shadow, skin.base, (sh - 0.38) / 0.4)
                } else {
                    lerp_rgb(skin.base, skin.light, clamp((sh - 0.78) / 0.35, 0.0, 1.0))
                };
                let b_col = if prof.heart_weight > 0.3 {
                    lerp_rgb(skin.blush, fc.heart_rgb, 0.26)
                } else {
                    skin.blush
                };
                mix_rgb(
                    &mut out.c,
                    b_col,
                    clamp(
                        blush_amt + if is_love { 0.14 * outer_sh } else { 0.0 },
                        0.0,
                        0.52,
                    ),
                );
                mix_rgb(&mut out.c, skin.crease, clamp(crease_amt * 0.68, 0.0, 0.85));
                out.reg = if crease_amt > 0.44 {
                    CellRegion::Sulcus
                } else {
                    CellRegion::Skin
                };
                out.bg_factor = 0.26 * frame_alpha;

                // Soft refined feminine eyebrow
                if fc.params.brow_visible && fc.params.brow_strength > 0.02 && ap.brow_env > 0.01 {
                    let d_br = y - ap.brow_y;
                    let bt = clamp(ap.t, 0.0, 1.18);
                    let head_taper = 0.68 + 0.32 * sstep(-0.08, 0.24, ap.t);
                    let tail_taper = 1.0 - 0.68 * sstep(0.56, 1.12, bt);
                    let b_thick = 0.038 * head_taper * tail_taper * fc.params.brow_thickness;
                    let abs_b = if d_br > 0.0 {
                        d_br / (b_thick * 0.85).max(0.008)
                    } else {
                        -d_br / (b_thick * 1.28).max(0.008)
                    };
                    let slope_k = lerp(2.6, 5.4, sstep(0.0, 0.55, bt));
                    let hair_noise =
                        fbm2(x * 16.5 + y * slope_k * 4.2 + 3.1, y * 14.0 - x * 2.4 + 7.7);
                    let b_core = 1.0 - sstep(0.32, 1.28 + (hair_noise - 0.5) * 0.35, abs_b);
                    let b_shape = b_core * ap.brow_env * fc.params.brow_strength;
                    if b_shape > 0.012 {
                        let b_a = clamp(
                            b_shape
                                * (0.58 + 0.42 * sstep(-0.04, 0.34, ap.t))
                                * (0.8 + 0.28 * hair_noise)
                                * 0.42,
                            0.0,
                            0.82,
                        );
                        let b_col = lerp_rgb(skin.crease, fc.lash_core, 0.42);
                        mix_rgb(&mut out.c, b_col, b_a);
                        if b_a > 0.32 {
                            out.reg = CellRegion::Brow;
                            out.dir_x = 0.94;
                            out.dir_y = lerp(-0.32, 0.14, sstep(0.0, 0.6, bt));
                        }
                    }
                }

                // Pale lower waterline & outer-half lower-lid liner
                if ap.in_range
                    && (0.0..0.024).contains(&d_low)
                    && ap.t > 0.08
                    && ap.t < 0.94
                    && pose.lid > 0.2
                {
                    let wl = (1.0 - sstep(0.0, 0.024, d_low)) * (PI * ap.t).sin() * 0.72 * pose.lid;
                    mix_rgb(&mut out.c, skin.waterline, wl);
                }
                if ap.in_range && (0.01..0.055).contains(&d_low) && pose.lid > 0.15 {
                    let l_env = sstep(0.32, 0.96, ap.t) * (1.0 - sstep(0.95, 1.0, ap.t));
                    let l_line = gauss(d_low - 0.022, 0.011)
                        * l_env
                        * 0.58
                        * fc.params.eyeliner_weight
                        * pose.lid;
                    mix_rgb(&mut out.c, fc.lash_core, clamp(l_line, 0.0, 0.78));
                    if l_line > 0.36 {
                        out.reg = CellRegion::Lash;
                        out.dir_x = 1.0;
                        out.dir_y = ap.lower_slope;
                    }
                }
                if ap.in_range && pose.lid <= 0.15 && d_up.abs() < 0.036 {
                    let seam = gauss(d_up, 0.016)
                        * (1.0 - pose.lid / 0.15)
                        * (PI * ap.t).sin().max(0.0).powf(0.38);
                    mix_rgb(&mut out.c, fc.lash_core, clamp(seam * 0.92, 0.0, 0.96));
                    if seam > 0.4 {
                        out.reg = CellRegion::Lash;
                        out.dir_x = 1.0;
                        out.dir_y = ap.upper_slope;
                    }
                }
                out.c = lerp_rgb(bg, out.c, frame_alpha);
                out.lum = luma(out.c);
            }

            // Bold analytic calligraphic upper tightline & upturned outer wing (`3d-best-eye`)
            let ew = clamp(fc.params.eyeliner_weight, 0.15, 1.6);
            let wing_max = 1.11;
            if ew > 0.16 && ap.t > 0.005 && ap.t < wing_max {
                let (line_y, line_slope, thick) = if ap.in_range {
                    let med_in = sstep(0.0, 0.2, ap.t);
                    let peak_arch = 0.52
                        + 0.68 * sstep(0.18, 0.8, ap.t) * (1.0 - 0.08 * sstep(0.92, 1.0, ap.t));
                    (ap.upper, ap.upper_slope, 0.05 * ew * med_in * peak_arch)
                } else {
                    let wu = (ap.t - 1.0) / (wing_max - 1.0);
                    let flick = -0.068 * wu * wu.powf(0.22);
                    (ap.upper + flick, -0.34, 0.052 * ew * (1.0 - wu).powf(1.42))
                };
                let d_line = (y - (line_y - thick * 0.26)).abs();
                let corr_thick = thick * (1.0 + line_slope * line_slope * 0.35).sqrt();
                let soft = if fc.is_pixel {
                    (fc.aa * 1.4).max(corr_thick * 0.28)
                } else {
                    corr_thick * 0.45
                };
                let liner_a = 1.0 - sstep(corr_thick * 0.46, corr_thick * 0.46 + soft, d_line);
                if liner_a > 0.01 {
                    let a = liner_a * frame_alpha * 0.96;
                    out.c = lerp_rgb(out.c, fc.lash_core, a);
                    if y < line_y - corr_thick * 0.2 && liner_a > 0.55 && liner_a < 0.92 {
                        out.c[0] += 18.0 * frame_alpha;
                        out.c[1] += 16.0 * frame_alpha;
                        out.c[2] += 24.0 * frame_alpha;
                    }
                    if a > 0.42 {
                        out.reg = CellRegion::Lash;
                        out.edge_mag = out.edge_mag.max(a);
                        out.dir_x = 1.0;
                        out.dir_y = line_slope;
                        out.lum = luma(out.c);
                        out.bg_factor = 0.08;
                    }
                }
            }

            // Crisp tiny medial inner-corner crease hook
            if ap.t > -0.035 && ap.t < 0.04 {
                let d_hook = h2((ap.t + 0.004) / 0.028, (y - ap.midline - 0.012) / 0.012);
                let h_a = (1.0 - sstep(0.35, 1.0, d_hook)) * 0.48 * frame_alpha;
                if h_a > 0.02 {
                    out.c = lerp_rgb(out.c, fc.lash_core, h_a);
                }
            }
        }

        // Composite curved anti-aliased eyelashes
        let lcov = self.strand_cov[s_idx];
        let kind = self.strand_kind[s_idx];
        if lcov > 0.04 && (kind == 3 || kind == 4) {
            let a = clamp(lcov, 0.0, 1.0) * clamp(frame_alpha * 1.45, 0.0, 1.0);
            let lash_col = if kind == 4 {
                lerp_rgb(fc.lash_core, skin.crease, 0.36)
            } else {
                fc.lash_core
            };
            out.c = lerp_rgb(out.c, lash_col, a * 0.94);
            out.is_body = true;
            if a > 0.28 && out.reg != CellRegion::Catchlight {
                out.reg = CellRegion::Lash;
                out.dir_x = self.strand_dx[s_idx];
                out.dir_y = self.strand_dy[s_idx];
                out.lum = luma(out.c);
                out.bg_factor = 0.08;
            }
        }

        if !self.tear_anchors.is_empty() {
            self.apply_tears(x, y, &mut out, refl, fc.is_pixel, fc.aa);
        }
        out
    }

    /// 3. ENTITY SHADER — floating non-human organism (`best-eye` / `3d-best-eye`).
    #[allow(clippy::too_many_arguments)]
    fn sample_entity(
        &self,
        x: f32,
        y: f32,
        s_idx: usize,
        ap: ApertureSlice,
        pose: &EyePose,
        config: &EyeConfig,
        fc: &FrameCtx<'_>,
    ) -> SampleOut {
        let bg = Self::backdrop_at(x, y, fc.void_bg, fc.halo_bg);
        let mut out = SampleOut {
            c: bg,
            fg_boost: 1.0,
            ..Default::default()
        };
        let prof = &pose.profile;
        let org = &fc.org;
        let iris = &fc.iris;
        let refl = config.reflections;
        let detail = config.detail;
        let is_love = (prof.love_weight + prof.heart_weight) > 0.3 && prof.vein_flush < 0.08;

        let rad = h2(x, y);
        let theta = y.atan2(x);
        let outer_r = if rad < 2.45 {
            self.sample_mantle_r(theta)
        } else {
            1.0
        };
        let u_body = rad / outer_r;
        let in_eye = ap.in_range && pose.lid > 0.03 && y > ap.upper && y < ap.lower;

        if u_body > 1.015 && !in_eye {
            let scov = self.strand_cov[s_idx];
            if scov > 0.06 {
                let is_cilium = self.strand_kind[s_idx] == 1;
                let a = clamp(scov, 0.0, 1.0);
                let fade = clamp(1.0 - (u_body - 1.0) * 1.15, 0.22, 1.0);
                let mut c = org.cilia;
                mix_rgb(&mut c, org.ridge, 0.26);
                mix_rgb(
                    &mut c,
                    prof.flush_color,
                    prof.flush_amp * if is_cilium { 0.42 } else { 0.3 },
                );
                scale_rgb(
                    &mut c,
                    (0.48 + 0.78 * a) * fade * if is_cilium { 1.02 } else { 0.92 },
                );
                if fc.is_pixel {
                    c = lerp_rgb(bg, c, clamp(a * fade * 1.1, 0.0, 1.0));
                }
                out.c = c;
                out.reg = if is_cilium {
                    CellRegion::Cilia
                } else {
                    CellRegion::Filament
                };
                out.lum = clamp(a * fade * if is_cilium { 0.78 } else { 0.62 }, 0.12, 0.92);
                out.dir_x = self.strand_dx[s_idx];
                out.dir_y = self.strand_dy[s_idx];
                out.fg_boost = 1.05;
                return out;
            }
            let sp = self.spore_cov[s_idx];
            if sp > 0.16 {
                let sv = (0.42 + sp * 0.58) * 0.72;
                let mut c = lerp_rgb(org.cilia, prof.flush_color, prof.flush_amp * 0.35 + 0.12);
                scale_rgb(&mut c, sv);
                out.c = c;
                out.reg = CellRegion::Spore;
                out.lum = sp * 0.62;
            }
            return out;
        }

        if in_eye {
            out.is_body = true;
            let d_up = y - ap.upper;
            let d_low = ap.lower - y;
            let d_edge = d_up.min(d_low);

            let nx = clamp(x / 1.18, -0.98, 0.98);
            let ny = clamp((y - 0.01) / 1.02, -0.98, 0.98);
            let nz = (1.0 - nx * nx * 0.72 - ny * ny * 0.62).max(0.06).sqrt();
            let diff = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]).max(0.0);

            let mut sh = 0.56 + 0.38 * diff;
            sh -= 0.58 * (-d_up / 0.18).exp();
            sh -= 0.28 * (-d_low / 0.11).exp();
            sh -= 0.36 * sstep(0.58, 1.16, x.abs());
            sh += 0.06 * gauss(y - 0.18, 0.28);

            let mut c = org.sclera;
            scale_rgb(&mut c, clamp(sh, 0.14, 0.94));
            mix_rgb(
                &mut c,
                org.sclera_shadow,
                clamp((0.85 - sh) * 0.68, 0.0, 0.72),
            );
            let vein_amt = if is_love {
                0.01
            } else {
                prof.vein_flush * fc.params.vein_amount
            };
            let corner_t = sstep(0.58, 1.12, x.abs()) * (0.32 + vein_amt * 0.35);
            mix_rgb(&mut c, org.sulcus, clamp(corner_t * 0.56, 0.0, 0.62));
            mix_rgb(
                &mut c,
                org.vein,
                clamp(
                    corner_t * 0.32 * if is_love { 0.1 } else { 1.0 } + vein_amt * 0.18,
                    0.0,
                    0.52,
                ),
            );
            if !is_love {
                mix_rgb(
                    &mut c,
                    prof.flush_color,
                    prof.flush_amp * (0.08 + corner_t * 0.2),
                );
            }

            out.reg = CellRegion::Sclera;
            out.bg_factor = 0.24;
            out.fg_boost = 1.08;
            if d_edge < fc.edge_band * 0.9 {
                out.edge_mag = 1.0 - d_edge / (fc.edge_band * 0.9);
                let slope = if d_up < d_low {
                    ap.upper_slope
                } else {
                    ap.lower_slope
                };
                let nl = h2(slope, 1.0);
                out.norm_x = if d_up < d_low { slope } else { -slope } / nl;
                out.norm_y = if d_up < d_low { -1.0 } else { 1.0 } / nl;
            }

            let vcov = self.vein_cov[s_idx];
            if vcov > 0.18 && !is_love {
                let va = clamp(
                    (vcov - 0.12) * (0.28 + prof.vein_flush * 0.72) * fc.params.vein_amount,
                    0.0,
                    0.95,
                );
                mix_rgb(&mut c, org.vein, va * 0.58);
                mix_rgb(&mut c, prof.flush_color, prof.flush_amp * va * 0.24);
                if va > 0.28 {
                    out.reg = CellRegion::Vein;
                    out.dir_x = self.vein_dx[s_idx];
                    out.dir_y = self.vein_dy[s_idx];
                    out.contrast = va;
                    out.fg_boost = 1.14;
                }
            }

            // Recessed 3D biological iris + morphing non-human pupil (with Heart SDF too!)
            let fz = fc.f[2].max(0.24);
            let z = (fc.iris_d - fc.f[0] * x - fc.f[1] * y) / fz;
            let px = x - fc.f[0] * fc.iris_d;
            let py = y - fc.f[1] * fc.iris_d;
            let pz = z - fc.f[2] * fc.iris_d;
            let ia = px * fc.r_ax[0] + py * fc.r_ax[1] + pz * fc.r_ax[2];
            let ib = px * fc.d_ax[0] + py * fc.d_ax[1] + pz * fc.d_ax[2];
            let rr = h2(ia, ib);
            let rn = rr / fc.iris_r;
            if (0.98..1.18).contains(&rn) {
                scale_rgb(&mut c, 1.0 - 0.34 * gauss(rn - 1.04, 0.065));
            }

            if rn < 1.045 {
                let s_c = c;
                let i_theta = ib.atan2(ia);
                let un = ia / fc.iris_r;
                let vn = ib / fc.iris_r;
                let ps = pupil_field(
                    un,
                    vn,
                    i_theta,
                    pose.pupil,
                    pose,
                    AnatomyId::Entity,
                    fc.params.pupil_shape,
                    config,
                );
                let lid_sh = clamp(
                    1.0 - 0.56 * (-d_up / 0.18).exp() - 0.16 * (-d_low / 0.08).exp(),
                    0.22,
                    1.0,
                );
                let pupil_aa = if fc.is_pixel {
                    clamp(fc.aa * 4.0, 0.015, 0.08)
                } else {
                    0.005
                };
                let iris_mix = sstep(1.0 - pupil_aa, 1.0 + pupil_aa, ps.pf);

                let mut pc = C_PUPIL;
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
                    &mut pc,
                    prof.tapetum_color,
                    clamp((tap + tap_rim) * 0.62, 0.0, 0.72),
                );
                pc = Self::style_heart_pupil(pc, ps, vn, lid_sh, fc.heart_rgb, config);

                if iris_mix < 0.002 {
                    c = pc;
                    if ps.heart_mix > 0.45 {
                        out.reg = if ps.pf > 0.86 {
                            CellRegion::HeartRim
                        } else {
                            CellRegion::HeartPupil
                        };
                        out.bg_factor = 0.48;
                    } else if ps.pf > 0.86 {
                        let rk = (ps.pf - 0.86) / 0.14;
                        mix_rgb(&mut c, C_RUFF, rk * 0.55);
                        mix_rgb(&mut c, iris.centre, rk * 0.22 * lid_sh);
                        out.reg = CellRegion::PupilRim;
                        out.edge_mag = out.edge_mag.max(rk * 0.78);
                        out.norm_x = -i_theta.cos();
                        out.norm_y = -i_theta.sin();
                    } else {
                        out.reg = CellRegion::Pupil;
                    }
                    out.fg_boost = 1.15;
                } else {
                    let d_in = (ps.pf - 1.0).max(0.0);
                    let d_out = (1.0 - rn).max(0.001);
                    let tr = clamp(d_in / (d_in + d_out * 0.85), 0.0, 1.0);
                    let ca = if rr > 1e-5 { ia / rr } else { 1.0 };
                    let sa = if rr > 1e-5 { ib / rr } else { 0.0 };
                    let rt = lerp(0.28, 1.0, tr);
                    let (crypt_a, fleck_a) = self.tables.sample_iris_lut(ca * rt, sa * rt);

                    let twist = prof.iris_twist * (1.0 - tr * 0.65);
                    let wob = 0.055 * (i_theta * 5.0 + tr * 5.2 + twist * 2.0).sin()
                        + 0.032 * (i_theta * 11.0 - tr * 7.8).sin()
                        + 0.016 * (i_theta * 21.0 + tr * 11.0).sin();
                    let th = i_theta + twist + wob * (1.0 - tr * 0.4);

                    let mut ic = iris.centre;
                    mix_rgb(&mut ic, iris.base, sstep(0.08, 0.56, tr));
                    mix_rgb(&mut ic, iris.deep, sstep(0.68, 1.0, tr) * 0.58);

                    let f1 = (th * 64.0 + 3.2 * (i_theta * 9.0 + tr * 8.5).sin()).sin();
                    let f2 = (th * 30.0 - 2.6 * (i_theta * 7.0 - tr * 6.4).sin()
                        + 1.4 * (tr * 22.0).sin())
                    .sin();
                    let f3 = (th * 13.0 + 2.9 * (i_theta * 5.0 + 1.2).sin() - tr * 5.2).sin();
                    let fibre = (f1 * 0.36 + f2 * 0.4 + f3 * 0.24) * (0.68 + 0.42 * detail);
                    let pulse = if prof.iris_pulse_amp > 0.01 {
                        (pose.pulse_phase - tr * 14.0 + (i_theta * 4.0).sin() * 0.9).sin()
                            * prof.iris_pulse_amp
                    } else {
                        0.0
                    };
                    if fibre + pulse * 0.45 > 0.0 {
                        mix_rgb(
                            &mut ic,
                            iris.light,
                            clamp((fibre + pulse * 0.45) * (0.48 + 0.42 * tr), 0.0, 0.92),
                        );
                    } else {
                        mix_rgb(
                            &mut ic,
                            iris.deep,
                            clamp(-(fibre + pulse * 0.45) * 0.72, 0.0, 0.85),
                        );
                    }
                    let spoke = (i_theta * 8.0 + 2.0 * (i_theta * 3.0 + 0.9).sin() + twist).sin();
                    if spoke > 0.42 {
                        mix_rgb(&mut ic, iris.light, (spoke - 0.42) * 0.62 * tr);
                    }

                    let col_r = 0.38
                        + 0.048 * (i_theta * 19.0 + 1.7 * (i_theta * 6.0).sin()).sin()
                        + 0.02 * (i_theta * 43.0).sin();
                    let d_col = tr - col_r;
                    let col_bump = gauss(d_col, 0.042);
                    let lit_side = 0.58 + 0.42 * clamp(-(ca + sa) * 0.72, -1.0, 1.0);
                    mix_rgb(&mut ic, iris.light, col_bump * 0.52 * lit_side);
                    mix_rgb(&mut ic, iris.deep, gauss(d_col - 0.072, 0.046) * 0.56);
                    if tr < col_r {
                        mix_rgb(&mut ic, iris.centre, 0.38 * (1.0 - tr / col_r.max(0.06)));
                    }
                    mix_rgb(&mut ic, iris.deep, gauss(tr, 0.065) * 0.68);
                    mix_rgb(&mut ic, iris.crypt, crypt_a * 0.92 * detail);
                    mix_rgb(&mut ic, iris.fleck, fleck_a * 0.9 * detail);
                    mix_rgb(
                        &mut ic,
                        prof.flush_color,
                        prof.flush_amp * (0.28 + 0.24 * fibre.max(0.0) + 0.22 * pulse.max(0.0)),
                    );

                    let caustic = clamp(ca * 0.65 + sa * 0.76, 0.0, 1.0).powf(2.2)
                        * gauss(tr - 0.54, 0.34)
                        * prof.iris_caustic
                        * fc.params.iris_glow
                        * 0.56;
                    if caustic > 0.01 {
                        ic[0] += (iris.caustic[0] * 0.76 + prof.flush_color[0] * 0.24) * caustic;
                        ic[1] += (iris.caustic[1] * 0.76 + prof.flush_color[1] * 0.24) * caustic;
                        ic[2] += (iris.caustic[2] * 0.76 + prof.flush_color[2] * 0.24) * caustic;
                    }
                    let lim = sstep(0.84, 0.995, rn + 0.018 * (i_theta * 15.0 + 2.0).sin());
                    mix_rgb(
                        &mut ic,
                        iris.limbus,
                        clamp(lim * 0.92 * fc.params.limbal_strength, 0.0, 0.98),
                    );
                    scale_rgb(
                        &mut ic,
                        (0.98 + 0.2 * clamp(-(ca + sa) * 0.65, -1.0, 1.0)) * lid_sh,
                    );
                    Self::apply_heart_iris_glow(&mut ic, ps, fc.heart_rgb, config);

                    c = lerp_rgb(pc, ic, iris_mix);
                    let rad_a = ia * twist.cos() - ib * twist.sin();
                    let rad_b = ia * twist.sin() + ib * twist.cos();
                    out.dir_x = fc.r_ax[0] * rad_a + fc.d_ax[0] * rad_b;
                    out.dir_y = fc.r_ax[1] * rad_a + fc.d_ax[1] * rad_b;
                    out.contrast = fibre.abs() * 0.68 + pulse.max(0.0) * 0.32;
                    out.fg_boost = 1.28;
                    if lim > 0.58 {
                        out.reg = CellRegion::Limbus;
                        if rn > 0.935 && rn < 1.01 {
                            out.edge_mag = out.edge_mag.max(lim);
                        }
                        out.norm_x = ca;
                        out.norm_y = sa;
                        out.bg_factor = 0.22;
                    } else if crypt_a > 0.46 {
                        out.reg = CellRegion::Crypt;
                        out.bg_factor = 0.14;
                    } else if fleck_a > 0.48 {
                        out.reg = CellRegion::Fleck;
                        out.bg_factor = 0.28;
                    } else if col_bump > 0.66 {
                        out.reg = CellRegion::Collarette;
                        out.bg_factor = 0.32;
                    } else {
                        out.reg = CellRegion::Iris;
                        out.bg_factor = 0.34;
                    }
                }
                if rn > 0.985 {
                    let edge = 1.0 - sstep(0.985, 1.045, rn);
                    c = lerp_rgb(s_c, c, edge);
                    if edge < 0.42 {
                        out.reg = CellRegion::Limbus;
                    }
                }
            }

            // Corneal catchlights
            if refl > 0.04 {
                let ccx = fc.f[0] * fc.cornea_d;
                let ccy = fc.f[1] * fc.cornea_d;
                let rc = fc.cornea_r;
                let cdx = x - ccx;
                let cdy = y - ccy;
                let cd = h2(cdx, cdy);
                if cd < rc {
                    let cz = (rc * rc - cd * cd).sqrt();
                    let w = 1.0 - sstep(0.76, 0.98, cd / rc);
                    let nx = cdx / rc;
                    let ny = cdy / rc;
                    let nz = cz / rc;
                    let moist = (0.78 + pose.moisture * 0.3) * refl;
                    let spec_dot = (nx * HALF[0] + ny * HALF[1] + nz * HALF[2]).max(0.0);
                    let core = spec_dot.powf(280.0) * 1.45 * w;
                    let halo = spec_dot.powf(36.0) * 0.14 * w;
                    let rxr = 2.0 * nz * nx;
                    let ryr = 2.0 * nz * ny;
                    let wx = 1.0 - sstep(0.08, 0.145, (rxr + 0.54).abs());
                    let wy = 1.0 - sstep(0.13, 0.21, (ryr + 0.46).abs());
                    let mullion = if (rxr + 0.54).abs() < 0.015 || (ryr + 0.46).abs() < 0.013 {
                        0.35
                    } else {
                        1.0
                    };
                    let win = wx * wy * mullion * 0.62 * w;
                    let pin = (nx * 0.56 + ny * 0.52 + nz * 0.64).max(0.0).powf(210.0) * 0.9 * w;
                    if pin > 0.08 {
                        mix_rgb(&mut c, C_FILL, clamp(pin * 0.72 * refl, 0.0, 0.68));
                    }
                    let hi = (core + halo + win + pin * 0.72) * moist;
                    if hi > 0.05 {
                        mix_rgb(&mut c, C_WHITE, clamp(hi, 0.0, 0.98));
                        if hi > 0.32 {
                            out.reg = CellRegion::Catchlight;
                            out.bg_factor = 0.14;
                            out.fg_boost = 1.18;
                        }
                    }
                }
            }

            let pool = pose.tear_pool;
            let men_band = 0.045 + pool * 0.04;
            if out.reg != CellRegion::Catchlight && d_low < men_band {
                let tear = gauss(d_low - men_band * 0.3, men_band * 0.25)
                    * (0.2 + 0.8 * gauss(x + 0.04, 0.72))
                    * (pose.moisture + pool * 0.9)
                    * refl;
                if tear > 0.38 {
                    mix_rgb(&mut c, C_WHITE, clamp((tear - 0.32) * 0.85, 0.0, 0.76));
                    out.reg = CellRegion::Meniscus;
                    out.bg_factor = 0.18;
                }
            }
            out.c = c;
            out.lum = luma(c);
        } else {
            // Floating muscular mantle & radial pleats
            let edge_alpha = 1.0 - sstep(0.93, 1.025, u_body);
            if edge_alpha <= 0.01 {
                return out;
            }
            out.is_body = true;
            let ca = theta.cos();
            let sa = theta.sin();
            let is_upper_hood = ap.in_range && y <= ap.upper && y >= ap.upper_crease;
            let is_lower_hood = ap.in_range && y >= ap.lower && y <= ap.lower_crease;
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
                * (0.65 + 0.35 * detail)
                * fc.params.mantle_pleats;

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
            let spec_dot = (nx * HALF[0] + ny * HALF[1] + nz * HALF[2]).max(0.0);
            let spec = spec_dot.powi(12) * (0.24 + pose.moisture * 0.14);

            let mut sh = 0.26
                + 0.62 * key
                + rim * 0.56
                + (pleat * 0.65 + pleat2 * 0.35) * pleat_amp * 0.72
                + outer_crest * 0.16
                - mid_sulcus * 0.2
                - inner_crest * 0.09
                - crease_groove * 0.3;

            let mut hood_mask = 0.0f32;
            if is_upper_hood {
                let p = clamp(
                    (y - ap.upper_crease) / (ap.upper - ap.upper_crease).max(0.03),
                    0.0,
                    1.0,
                );
                hood_mask = clamp(ap.su * 1.9, 0.0, 1.0);
                let bulge = gauss(
                    h2(
                        (x - fc.f[0] * 0.46) / 0.62,
                        (p - 0.52 - fc.f[1] * 0.3) / 0.62,
                    ),
                    1.0,
                );
                sh += hood_mask * (-0.08 + 0.18 * (PI * p).sin() - 0.2 * p * p * p + 0.14 * bulge);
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

            let mut c = if sh < 0.42 {
                lerp_rgb(org.deep, org.shadow, sh / 0.42)
            } else if sh < 0.78 {
                lerp_rgb(org.shadow, org.base, (sh - 0.42) / 0.36)
            } else {
                lerp_rgb(org.base, org.light, clamp((sh - 0.78) / 0.36, 0.0, 1.0))
            };
            let chroma_wave = fbm2(x * 3.1 - pose.time * 0.12, y * 3.1 + pose.time * 0.08);
            if chroma_wave > 0.48 {
                let cm = (chroma_wave - 0.48) * 1.65;
                mix_rgb(&mut c, org.chroma, clamp(cm * 0.48, 0.0, 0.55));
                mix_rgb(
                    &mut c,
                    prof.flush_color,
                    clamp(cm * prof.flush_amp * 0.62, 0.0, 0.68),
                );
            }
            mix_rgb(
                &mut c,
                prof.flush_color,
                prof.flush_amp * (0.14 + outer_crest * 0.18 + hood_mask * 0.12),
            );
            mix_rgb(
                &mut c,
                org.sulcus,
                clamp(
                    mid_sulcus * 0.48 + crease_groove * 0.62 + cleft * 0.72,
                    0.0,
                    0.85,
                ),
            );

            // 34 luminous sensory papillae
            let mut pap_hit = 0.0f32;
            if u_body > 0.6 && u_body < 0.96 {
                for (k, pa) in self.tables.papillae.iter().enumerate() {
                    let [px, py] = self.papilla_xy[k];
                    let dx = x - px;
                    let dy = y - py;
                    if dx.abs() > 0.08 || dy.abs() > 0.08 {
                        continue;
                    }
                    let d = h2(dx, dy) / pa.r;
                    if d < 1.0 {
                        let pv = (1.0 - d * d) * pa.bright;
                        pap_hit = pap_hit.max(pv);
                        mix_rgb(&mut c, org.ridge, clamp(pv * 0.68, 0.0, 0.82));
                    }
                }
            }
            mix_rgb(&mut c, org.ridge, clamp(spec * 0.52, 0.0, 0.65));

            // Wet aperture lip margin
            let mut is_margin = false;
            if ap.in_range {
                let d_up = (ap.upper - y).abs();
                let d_low = (y - ap.lower).abs();
                let on_up = d_up < d_low;
                let d = d_up.min(d_low);
                if d < 0.06 {
                    let lip =
                        (1.0 - d / 0.06) * clamp(if on_up { ap.su } else { ap.sl } * 2.0, 0.0, 1.0);
                    mix_rgb(&mut c, org.sulcus, lip * 0.62);
                    mix_rgb(&mut c, org.ridge, gauss(d - 0.018, 0.012) * lip * 0.45);
                    if d < fc.edge_band * 0.95 {
                        is_margin = true;
                        out.edge_mag = out.edge_mag.max(1.0 - d / (fc.edge_band * 0.95));
                        let slope = if on_up {
                            ap.upper_slope
                        } else {
                            ap.lower_slope
                        };
                        let sl_len = h2(slope, 1.0);
                        out.norm_x = if on_up { slope } else { -slope } / sl_len;
                        out.norm_y = if on_up { -1.0 } else { 1.0 } / sl_len;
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
            if fc.is_pixel {
                c = lerp_rgb(bg, c, edge_alpha);
            } else {
                scale_rgb(&mut c, 0.55 + 0.45 * edge_alpha);
            }

            out.c = c;
            out.lum = luma(c);
            out.contrast = pleat.abs() * pleat_mask * 0.85;
            out.dir_x = ca;
            out.dir_y = sa;
            out.bg_factor = 0.2 * edge_alpha;
            out.fg_boost = 1.12;
            out.reg = if is_margin {
                CellRegion::LidMargin
            } else if pap_hit > 0.68 || spec > 0.42 {
                out.lum = clamp(out.lum + 0.08, 0.0, 0.9);
                CellRegion::MantleRidge
            } else if crease_groove > 0.42 || cleft > 0.52 || mid_sulcus > 0.72 {
                out.dir_x = -sa;
                out.dir_y = ca;
                CellRegion::Sulcus
            } else if hood_mask > 0.2 {
                out.dir_x = -sa;
                out.dir_y = ca;
                CellRegion::Lid
            } else {
                CellRegion::Mantle
            };

            let scov = self.strand_cov[s_idx];
            if scov > 0.2 && u_body > 0.72 {
                let k = clamp((scov - 0.2) * 1.1, 0.0, 1.0);
                out.c = lerp_rgb(out.c, org.cilia, k * 0.78);
                if scov > 0.36 {
                    out.reg = CellRegion::Cilia;
                    out.dir_x = self.strand_dx[s_idx];
                    out.dir_y = self.strand_dy[s_idx];
                    out.lum = clamp(out.lum + 0.2 * k, 0.25, 0.96);
                }
            }
        }

        if !self.tear_anchors.is_empty() {
            self.apply_tears(x, y, &mut out, refl, fc.is_pixel, fc.aa);
        }
        out
    }

    fn build_context<'a>(
        pose: &EyePose,
        config: &'a EyeConfig,
        is_pixel: bool,
        scale: f32,
        step_x: f32,
        step_y: f32,
    ) -> FrameCtx<'a> {
        let params = config.anatomy_params.get(config.anatomy);
        let masc_rig = build_masc_rig(params, pose);
        let iris = find_iris(&config.iris);
        let org = find_organism(&config.organism);
        let skin = find_skin(&config.skin).graded(
            config.skin_hue,
            config.skin_brightness,
            config.skin_saturation,
            config.skin_temp,
        );
        let lash_meta = find_lash_color(&config.lash_color);
        let lash_core = if config.lash_color == "obsidian" {
            skin.lash
        } else {
            lash_meta.core
        };
        let (void_bg, halo_bg) = resolve_backdrop(config.color_mode, config.backdrop);
        let (f, r_ax, d_ax) = gaze_basis(pose.yaw, pose.pitch);

        let (iris_r, iris_d, iris_y_off, iris_oval, cornea_r, cornea_d) = match config.anatomy {
            AnatomyId::Entity => {
                let ir = IRIS_R_ENTITY * params.iris_size;
                (ir, IRIS_D_ENTITY, 0.0, 1.0, ir * 1.03, 0.46)
            }
            AnatomyId::Masculine => (
                masc_rig.iris_r,
                IRIS_D_ENTITY,
                masc_rig.iris_y_offset,
                masc_rig.iris_oval,
                masc_rig.iris_r * 1.06,
                0.52,
            ),
            AnatomyId::Feminine => {
                let ir = 0.5 * params.iris_size;
                (ir, 0.94, -0.032, params.iris_oval, ir * 1.08, 0.54)
            }
        };

        let cell_world_x = step_x / scale.max(1.0);
        let cell_world_y = step_y / scale.max(1.0);
        let aa = cell_world_x.max(cell_world_y);
        let edge_band = (aa * 1.15).max(0.022);

        FrameCtx {
            anatomy: config.anatomy,
            params,
            masc_rig,
            iris,
            org,
            skin,
            lash_core,
            heart_rgb: hex_to_rgb(&config.heart_color),
            void_bg,
            halo_bg,
            f,
            r_ax,
            d_ax,
            iris_r,
            iris_d,
            iris_y_off,
            iris_oval,
            cornea_r,
            cornea_d,
            is_pixel,
            aa,
            edge_band,
            cell_world_y,
        }
    }

    /// Computes frame scale fitting the eye comfortably inside `(view_w, view_h)`.
    fn compute_framing(anatomy: AnatomyId, view_w: f32, view_h: f32, zoom: f32) -> (f32, f32, f32) {
        let (fw, fh, cy_off) = match anatomy {
            AnatomyId::Entity => (4.25, 2.68, 0.0),
            AnatomyId::Masculine => (3.95, 2.28, 0.14),
            AnatomyId::Feminine => (3.72, 2.38, 0.08),
        };
        let scale = (view_w / fw).min(view_h / fh) * clamp(zoom, 0.65, 1.9);
        (scale.max(8.0), view_w * 0.5, view_h * 0.5 + cy_off * scale)
    }

    /// Renders a full frame into either `self.rgba` (Pixel mode) or `self.cell_*` (ASCII mode).
    pub fn render_frame(
        &mut self,
        view_w: f32,
        view_h: f32,
        cols: usize,
        rows: usize,
        pose: &EyePose,
        config: &EyeConfig,
    ) {
        let is_pixel = config.render_mode.is_pixel();
        self.last_render_mode = config.render_mode;
        self.last_pixel_mode = config.pixel_mode;

        if config.render_mode == RenderModeId::Custom
            && (self.custom_ramp.raw != config.custom_glyphs
                || self.custom_ramp.auto_sort != config.custom_glyphs_auto_sort
                || self.custom_ramp.invert != config.custom_glyphs_invert)
        {
            self.custom_ramp = CompiledCustomRamp::compile(
                &config.custom_glyphs,
                config.custom_glyphs_auto_sort,
                config.custom_glyphs_invert,
            );
        }

        let (void_bg, _) = resolve_backdrop(config.color_mode, config.backdrop);
        self.last_void_bg = [void_bg[0] as u8, void_bg[1] as u8, void_bg[2] as u8];

        if is_pixel {
            let (pw, ph) = match config.pixel_mode {
                PixelSubMode::Halfblock => {
                    let c = cols.clamp(40, 260);
                    let r = rows.clamp(20, 140);
                    self.cols = c;
                    self.rows = r;
                    (c, r * 2)
                }
                PixelSubMode::Hd => {
                    let aspect = (view_w / view_h.max(1.0)).clamp(0.4, 3.0);
                    let base = (360.0 * clamp(config.density, 0.55, 1.5)).round() as usize;
                    let (pw, ph) = if aspect >= 1.0 {
                        (
                            base.clamp(120, 560),
                            ((base as f32 / aspect).round() as usize).clamp(80, 420),
                        )
                    } else {
                        (
                            ((base as f32 * aspect).round() as usize).clamp(80, 420),
                            base.clamp(120, 560),
                        )
                    };
                    self.cols = pw;
                    self.rows = ph;
                    (pw, ph)
                }
            };
            self.render_pixel_grid(pw, ph, pose, config);
        } else {
            let c = cols.clamp(24, 240);
            let r = rows.clamp(12, 120);
            self.render_ascii_grid(view_w, view_h, c, r, pose, config);
        }
    }

    /// Direct Pixel RGBA8 render (also used for live thumbnail previews).
    pub fn render_pixel_grid(&mut self, pw: usize, ph: usize, pose: &EyePose, config: &EyeConfig) {
        self.ensure_rgba(pw, ph);
        self.ensure_overlay(pw, ph);
        let (scale, cx, cy) =
            Self::compute_framing(config.anatomy, pw as f32, ph as f32, config.zoom);
        self.scale = scale;
        self.cx = cx;
        self.cy = cy;
        self.step_x = 1.0;
        self.step_y = 1.0;

        let fc = Self::build_context(pose, config, true, scale, 1.0, 1.0);
        self.rasterise(pose, config, &fc);

        for c in 0..pw {
            let wx = (c as f32 + 0.5 - cx) / scale;
            self.col_x[c] = wx;
            self.col_ap[c] = match fc.anatomy {
                AnatomyId::Entity => entity_aperture_at(wx, pose, fc.params),
                AnatomyId::Masculine => masc_aperture_at(wx, &fc.masc_rig, pose),
                AnatomyId::Feminine => fem_aperture_at(wx, pose, fc.params),
            };
        }

        let br = config.brightness * lerp(0.84, 1.08, config.light);
        let ct = config.contrast;
        let sat = config.saturation;
        let cmode = config.color_mode;

        for r in 0..ph {
            let wy = (r as f32 + 0.5 - cy) / scale;
            let row_off = r * pw;
            for c in 0..pw {
                let wx = self.col_x[c];
                let ap = self.col_ap[c];
                let idx = row_off + c;
                let mut s = match fc.anatomy {
                    AnatomyId::Entity => self.sample_entity(wx, wy, idx, ap, pose, config, &fc),
                    AnatomyId::Masculine => {
                        self.sample_masculine(wx, wy, idx, ap, pose, config, &fc)
                    }
                    AnatomyId::Feminine => self.sample_feminine(wx, wy, idx, ap, pose, config, &fc),
                };
                if s.reg != CellRegion::Void {
                    apply_color_grade(&mut s.c, br, ct, sat);
                }
                let (mapped, _) = transform_color(s.c, cmode, s.reg, c, r, false);
                let o = idx * 4;
                self.rgba[o] = mapped[0] as u8;
                self.rgba[o + 1] = mapped[1] as u8;
                self.rgba[o + 2] = mapped[2] as u8;
                self.rgba[o + 3] = 255;
            }
        }
    }

    fn render_ascii_grid(
        &mut self,
        view_w: f32,
        view_h: f32,
        cols: usize,
        rows: usize,
        pose: &EyePose,
        config: &EyeConfig,
    ) {
        self.ensure_ascii(cols, rows);
        self.ensure_overlay(cols, rows);
        let cell_w = view_w / cols as f32;
        let cell_h = view_h / rows as f32;
        let (scale, cx, cy) = Self::compute_framing(config.anatomy, view_w, view_h, config.zoom);
        self.scale = scale;
        self.cx = cx;
        self.cy = cy;
        self.step_x = cell_w;
        self.step_y = cell_h;

        let fc = Self::build_context(pose, config, false, scale, cell_w, cell_h);
        self.rasterise(pose, config, &fc);

        for c in 0..cols {
            let wx = ((c as f32 + 0.5) * cell_w - cx) / scale;
            self.col_x[c] = wx;
            self.col_ap[c] = match fc.anatomy {
                AnatomyId::Entity => entity_aperture_at(wx, pose, fc.params),
                AnatomyId::Masculine => masc_aperture_at(wx, &fc.masc_rig, pose),
                AnatomyId::Feminine => fem_aperture_at(wx, pose, fc.params),
            };
        }

        let br = config.brightness * lerp(0.84, 1.08, config.light);
        let ct = config.contrast;
        let sat = config.saturation;
        let cmode = config.color_mode;
        let style = config.render_mode;
        let fill = if style == RenderModeId::FullcolorAscii {
            CellFillMode::Solid
        } else {
            config.cell_fill
        };

        for r in 0..rows {
            let wy = ((r as f32 + 0.5) * cell_h - cy) / scale;
            let row_off = r * cols;
            for c in 0..cols {
                let wx = self.col_x[c];
                let ap = self.col_ap[c];
                let idx = row_off + c;
                let mut s = match fc.anatomy {
                    AnatomyId::Entity => self.sample_entity(wx, wy, idx, ap, pose, config, &fc),
                    AnatomyId::Masculine => {
                        self.sample_masculine(wx, wy, idx, ap, pose, config, &fc)
                    }
                    AnatomyId::Feminine => self.sample_feminine(wx, wy, idx, ap, pose, config, &fc),
                };

                let bg_base = Self::backdrop_at(wx, wy, fc.void_bg, fc.halo_bg);
                if s.reg != CellRegion::Void {
                    apply_color_grade(&mut s.c, br, ct, sat);
                }

                let ch = pick_glyph(
                    style,
                    s.reg,
                    s.lum,
                    s.edge_mag,
                    s.dir_x,
                    s.dir_y,
                    s.norm_x,
                    s.norm_y,
                    c,
                    r,
                    self.cell_hash[idx],
                    s.contrast,
                    &self.custom_ramp,
                    config.custom_glyphs_contours,
                );
                self.cell_glyphs[idx] = ch as u32;

                let mut fg_raw = s.c;
                if matches!(s.reg, CellRegion::Lash | CellRegion::Brow)
                    && fill == CellFillMode::Void
                {
                    // Keep dark lashes faintly readable against void in pure ASCII mode
                    fg_raw = [
                        fg_raw[0].max(62.0),
                        fg_raw[1].max(62.0),
                        fg_raw[2].max(72.0),
                    ];
                } else {
                    scale_rgb(&mut fg_raw, s.fg_boost);
                }
                if style == RenderModeId::FullcolorAscii {
                    scale_rgb(&mut fg_raw, 1.18);
                }
                let (fg, _) = transform_color(fg_raw, cmode, s.reg, c, r, false);

                let bg_raw = match fill {
                    CellFillMode::Void => bg_base,
                    CellFillMode::Veil => {
                        let k = if s.is_body {
                            clamp(s.bg_factor * 0.95, 0.0, 0.56)
                        } else {
                            0.0
                        };
                        lerp_rgb(bg_base, s.c, k)
                    }
                    CellFillMode::Solid => {
                        if s.is_body {
                            if style == RenderModeId::FullcolorAscii {
                                lerp_rgb(bg_base, s.c, 0.74)
                            } else {
                                lerp_rgb(bg_base, s.c, 0.58)
                            }
                        } else {
                            bg_base
                        }
                    }
                };
                let (bg_m, _) = transform_color(bg_raw, cmode, s.reg, c, r, true);

                let o = idx * 4;
                self.cell_fg[o] = fg[0] as u8;
                self.cell_fg[o + 1] = fg[1] as u8;
                self.cell_fg[o + 2] = fg[2] as u8;
                self.cell_fg[o + 3] = 255;
                self.cell_bg[o] = bg_m[0] as u8;
                self.cell_bg[o + 1] = bg_m[1] as u8;
                self.cell_bg[o + 2] = bg_m[2] as u8;
                self.cell_bg[o + 3] = 255;
            }
        }
    }

    pub fn to_text(&self) -> String {
        if self.last_render_mode.is_pixel() {
            let mut out = String::with_capacity((self.pix_w + 1) * (self.pix_h / 2 + 1));
            let ramp: &[u8] = b" .:-=+*#%@";
            let mut r = 0;
            while r + 1 < self.pix_h {
                for c in 0..self.pix_w {
                    let o1 = (r * self.pix_w + c) * 4;
                    let o2 = ((r + 1) * self.pix_w + c) * 4;
                    let l1 = 0.299 * self.rgba[o1] as f32
                        + 0.587 * self.rgba[o1 + 1] as f32
                        + 0.114 * self.rgba[o1 + 2] as f32;
                    let l2 = 0.299 * self.rgba[o2] as f32
                        + 0.587 * self.rgba[o2 + 1] as f32
                        + 0.114 * self.rgba[o2 + 2] as f32;
                    let idx = (clamp((l1 + l2) / 510.0, 0.0, 0.999) * ramp.len() as f32) as usize;
                    out.push(ramp[idx] as char);
                }
                out.push('\n');
                r += 2;
            }
            return out;
        }
        let mut out = String::with_capacity((self.cols + 1) * self.rows);
        for r in 0..self.rows {
            for c in 0..self.cols {
                let code = self.cell_glyphs[r * self.cols + c];
                out.push(char::from_u32(code).unwrap_or(' '));
            }
            out.push('\n');
        }
        out
    }

    pub fn to_ansi(&self, mode: ColorModeId) -> String {
        let mut out = String::new();
        if self.last_render_mode.is_pixel() {
            // Half-block ▀ 24-bit ANSI output (top pixel = fg, bottom pixel = bg)
            let mut r = 0;
            while r + 1 < self.pix_h {
                let mut prev_fg = [255u8, 0, 255];
                let mut prev_bg = [255u8, 0, 255];
                let mut first = true;
                for c in 0..self.pix_w {
                    let o1 = (r * self.pix_w + c) * 4;
                    let o2 = ((r + 1) * self.pix_w + c) * 4;
                    let fg = [self.rgba[o1], self.rgba[o1 + 1], self.rgba[o1 + 2]];
                    let bg = [self.rgba[o2], self.rgba[o2 + 1], self.rgba[o2 + 2]];
                    if first || fg != prev_fg {
                        let _ = write!(out, "\x1b[38;2;{};{};{}m", fg[0], fg[1], fg[2]);
                        prev_fg = fg;
                    }
                    if first || bg != prev_bg {
                        let _ = write!(out, "\x1b[48;2;{};{};{}m", bg[0], bg[1], bg[2]);
                        prev_bg = bg;
                    }
                    first = false;
                    out.push('▀');
                }
                out.push_str("\x1b[0m\n");
                r += 2;
            }
            return out;
        }

        let _ = mode; // ASCII buffers are already mapped to active ColorModeId
        for r in 0..self.rows {
            let mut prev_fg = [255u8, 0, 255];
            let mut prev_bg = [255u8, 0, 255];
            let mut first = true;
            for c in 0..self.cols {
                let idx = r * self.cols + c;
                let o = idx * 4;
                let fg = [self.cell_fg[o], self.cell_fg[o + 1], self.cell_fg[o + 2]];
                let bg = [self.cell_bg[o], self.cell_bg[o + 1], self.cell_bg[o + 2]];
                if first || fg != prev_fg {
                    let _ = write!(out, "\x1b[38;2;{};{};{}m", fg[0], fg[1], fg[2]);
                    prev_fg = fg;
                }
                if first || bg != prev_bg {
                    let _ = write!(out, "\x1b[48;2;{};{};{}m", bg[0], bg[1], bg[2]);
                    prev_bg = bg;
                }
                first = false;
                out.push(char::from_u32(self.cell_glyphs[idx]).unwrap_or(' '));
            }
            out.push_str("\x1b[0m\n");
        }
        out
    }

    pub fn to_diff_ansi(&mut self, mode: ColorModeId) -> String {
        let full = self.to_ansi(mode);
        let lines: Vec<String> = full.lines().map(ToString::to_string).collect();
        if self.prev_ansi_lines.len() != lines.len() {
            self.prev_ansi_lines = lines;
            return format!("\x1b[H{}", full);
        }
        let mut diff = String::new();
        for (i, line) in lines.iter().enumerate() {
            if self.prev_ansi_lines[i] != *line {
                let _ = write!(diff, "\x1b[{};1H{}", i + 1, line);
                self.prev_ansi_lines[i].clone_from(line);
            }
        }
        diff
    }
}
