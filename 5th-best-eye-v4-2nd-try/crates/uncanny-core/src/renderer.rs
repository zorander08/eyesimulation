//! Unified high-performance CPU renderer for UNCANNY EYE v4.
//! - Masculine: exact port of `second-best-eye/` Hunter Eye shader & rig
//! - Feminine: exact port of `3d-best-eye/` Anime-Inspired Realism shader & lashes
//! - Entity: Gemini 4 Carbon floating organic mantle with 128x128 iris LUTs
//! - Shared across Pixel RGB (half-block & HD + edge AA + Bayer dither) and 8 ASCII engines.
//! - Zero heap allocations in steady-state frame rendering; outputs RGBA buffers directly
//!   compatible with WASM zero-copy `ImageData` blitting.

use core::f32::consts::{PI, TAU};
use std::fmt::Write as _;

use crate::anatomy::{
    build_masculine_rig, entity_aperture_at, eval_cubic, evaluate_pupil, feminine_aperture_at,
    mantle_outer_radius, masculine_aperture_at, masculine_brow_coverage_at, AnatomyTables,
    ApertureSlice, MascRig, PupilEval, IRIS_D_ENTITY, IRIS_D_MASC, IRIS_R_ENTITY,
};
use crate::glyphs::{pick_glyph, CompiledCustomRamp};
use crate::math::{
    bayer4, clamp, fbm2, gauss, h2, hash2, lerp, lum_of, mix_rgb_in_place, mix_rgbf_in_place,
    parse_hex_rgb, scale_rgb, sstep, vnoise, Rgb, RgbF,
};
use crate::palettes::{
    apply_color_grade, iris_palette, organism_palette, quantize_ansi16, quantize_ansi256,
    resolve_backdrop_rgb, resolve_skin_palette, transform_color,
};
use crate::types::{
    AnatomyId, AnatomyParams, CellFillMode, CellRegion, ColorModeId, EyeConfig, EyePose,
    IrisPalette, OrganismPalette, PixelSubMode, RenderModeId, RenderView, SkinPalette,
};

const MANTLE_LUT_N: usize = 256;

const LIGHT_MASC: [f32; 3] = [-0.456_738, -0.529_816, 0.712_511]; // norm(-0.50, -0.58, 0.78)
const HALF_MASC: [f32; 3] = [-0.246_492, -0.285_931, 0.925_992]; // norm(LIGHT + Z)
const RIM_MASC: [f32; 3] = [0.724_049, 0.633_543, 0.271_518]; // norm(0.64, 0.56, 0.24)
const LIGHT_FEM: [f32; 3] = [-0.471_668, -0.526_091, 0.707_502]; // norm(-0.52, -0.58, 0.78)

const C_WHITE: Rgb = [255, 253, 249];
const C_COOL_WHITE: Rgb = [232, 246, 255];
const C_WARM_WHITE: Rgb = [255, 246, 232];
const C_FILL: Rgb = [178, 212, 238];
const C_PUPIL: Rgb = [6, 6, 9];
const C_RUFF: Rgb = [34, 26, 28];

#[derive(Clone, Copy)]
struct SampleOut {
    rgb: RgbF,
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

impl Default for SampleOut {
    fn default() -> Self {
        Self {
            rgb: [0.0; 3],
            reg: CellRegion::Void,
            lum: 0.0,
            edge_mag: 0.0,
            dir_x: 1.0,
            dir_y: 0.0,
            norm_x: 0.0,
            norm_y: 0.0,
            contrast: 0.0,
            bg_factor: 0.0,
            fg_boost: 1.0,
            is_body: false,
            alpha: 0.0,
        }
    }
}

#[derive(Clone, Copy)]
struct TearRender {
    ax: f32,
    ay: f32,
    cx: f32,
    cy: f32,
    rx: f32,
    ry: f32,
    alpha: f32,
    detached: bool,
}

struct FrameCtx {
    anatomy: AnatomyId,
    is_pixel: bool,
    params: AnatomyParams,
    rig: Option<MascRig>,
    iris: IrisPalette,
    org: OrganismPalette,
    skin: SkinPalette,
    void_bg: Rgb,
    halo_bg: Option<Rgb>,
    heart_rgb: Rgb,
    f: [f32; 3],
    r_ax: [f32; 3],
    d_ax: [f32; 3],
    step_x: f32,
    step_y: f32,
    cell_world_y: f32,
    aa: f32,
    edge_band: f32,
    refl: f32,
    detail: f32,
    // Feminine metrics
    fem_iris_r: f32,
    fem_iris_aspect_y: f32,
    fem_iris_d: f32,
    fem_iris_off_y: f32,
    fem_cornea_r: f32,
    fem_cornea_d: f32,
    // Masculine metrics
    masc_iris_r: f32,
    masc_iris_oval: f32,
    masc_iris_y_off: f32,
}

pub struct EyeRenderer {
    tables: AnatomyTables,
    custom_ramp: CompiledCustomRamp,

    pub cols: usize,
    pub rows: usize,
    pub pix_w: usize,
    pub pix_h: usize,
    pub last_is_pixel: bool,
    pub ox: f32,
    pub oy: f32,
    pub pix_ox: f32,
    pub pix_oy: f32,
    pub pix_step_x: f32,
    pub pix_step_y: f32,

    cx: f32,
    cy: f32,
    scale: f32,
    inv_scale: f32,
    view_w: f32,
    view_h: f32,

    /// Zero-copy RGBA pixel buffer (`pix_w * pix_h * 4`)
    pub pixel_rgba: Vec<u8>,
    pixel_tmp: Vec<u8>,
    pixel_reg: Vec<u8>,

    /// Zero-copy ASCII background RGBA buffer (`cols * rows * 4`)
    pub ascii_bg_rgba: Vec<u8>,
    /// Zero-copy ASCII foreground RGB buffer (`cols * rows * 3`)
    pub ascii_fg_rgb: Vec<u8>,
    /// Unicode code points (`cols * rows`)
    pub ascii_chars: Vec<u32>,
    ascii_has_bg: Vec<u8>,

    // Overlay rasterization grid (matches active sampling resolution `ov_w * ov_h`)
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
    papilla_x: Vec<f32>,
    papilla_y: Vec<f32>,
    col_x: Vec<f32>,
    col_ap: Vec<ApertureSlice>,
    tears: Vec<TearRender>,
}

impl Default for EyeRenderer {
    fn default() -> Self {
        Self::new()
    }
}

impl EyeRenderer {
    pub fn new() -> Self {
        let tables = AnatomyTables::build();
        let pap_len = tables.papillae.len();
        Self {
            tables,
            custom_ramp: CompiledCustomRamp::compile(
                "@ # $ % & * + = - / \\ | ~ ^ < >",
                true,
                false,
            ),
            cols: 0,
            rows: 0,
            pix_w: 0,
            pix_h: 0,
            last_is_pixel: true,
            ox: 0.0,
            oy: 0.0,
            pix_ox: 0.0,
            pix_oy: 0.0,
            pix_step_x: 1.0,
            pix_step_y: 1.0,
            cx: 0.0,
            cy: 0.0,
            scale: 100.0,
            inv_scale: 0.01,
            view_w: 960.0,
            view_h: 540.0,
            pixel_rgba: Vec::new(),
            pixel_tmp: Vec::new(),
            pixel_reg: Vec::new(),
            ascii_bg_rgba: Vec::new(),
            ascii_fg_rgb: Vec::new(),
            ascii_chars: Vec::new(),
            ascii_has_bg: Vec::new(),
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
            papilla_x: vec![0.0; pap_len],
            papilla_y: vec![0.0; pap_len],
            col_x: Vec::new(),
            col_ap: Vec::new(),
            tears: Vec::with_capacity(4),
        }
    }

    fn ensure_ascii(&mut self, cols: usize, rows: usize) {
        if self.cols == cols && self.rows == rows && self.ascii_chars.len() == cols * rows {
            return;
        }
        self.cols = cols;
        self.rows = rows;
        let n = cols * rows;
        self.ascii_chars.resize(n, b' ' as u32);
        self.ascii_fg_rgb.resize(n * 3, 0);
        self.ascii_bg_rgba.resize(n * 4, 0);
        self.ascii_has_bg.resize(n, 0);
        self.cell_hash.resize(n, 0.0);
        for r in 0..rows {
            for c in 0..cols {
                self.cell_hash[r * cols + c] = hash2(c as i32, r as i32);
            }
        }
    }

    fn ensure_pixel(&mut self, pw: usize, ph: usize) {
        if self.pix_w == pw && self.pix_h == ph && self.pixel_rgba.len() == pw * ph * 4 {
            return;
        }
        self.pix_w = pw;
        self.pix_h = ph;
        let n = pw * ph;
        self.pixel_rgba.resize(n * 4, 255);
        self.pixel_tmp.resize(n * 4, 255);
        self.pixel_reg.resize(n, 0);
    }

    fn ensure_overlay(&mut self, w: usize, h: usize) {
        let n = w * h;
        if self.ov_w != w || self.ov_h != h || self.strand_cov.len() != n {
            self.ov_w = w;
            self.ov_h = h;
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
        self.strand_cov.fill(0.0);
        self.strand_kind.fill(0);
        self.vein_cov.fill(0.0);
        self.vein_dx.fill(0.0);
        self.vein_dy.fill(0.0);
        self.spore_cov.fill(0.0);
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

    #[inline(always)]
    fn backdrop_at(&self, sx: f32, sy: f32, fc: &FrameCtx) -> RgbF {
        if let Some(halo) = fc.halo_bg {
            let rad = self.view_w.max(self.view_h) * 0.56;
            let d = h2(sx - self.cx, sy - self.cy) / rad.max(1.0);
            let k = if d < 0.55 {
                lerp(0.92, 0.22, sstep(0.04, 0.55, d))
            } else {
                lerp(0.22, 0.0, sstep(0.55, 1.0, d))
            };
            [
                lerp(fc.void_bg[0] as f32, halo[0] as f32, k),
                lerp(fc.void_bg[1] as f32, halo[1] as f32, k),
                lerp(fc.void_bg[2] as f32, halo[2] as f32, k),
            ]
        } else {
            [
                fc.void_bg[0] as f32,
                fc.void_bg[1] as f32,
                fc.void_bg[2] as f32,
            ]
        }
    }

    #[allow(clippy::too_many_arguments)]
    #[inline(always)]
    fn stamp_thin(
        &mut self,
        ox: f32,
        oy: f32,
        step_x: f32,
        step_y: f32,
        x: f32,
        y: f32,
        a: f32,
        dx: f32,
        dy: f32,
        kind: u8,
    ) {
        let c = ((self.cx + x * self.scale - ox) / step_x - 0.5).round() as i32;
        let r = ((self.cy + y * self.scale - oy) / step_y - 0.5).round() as i32;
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
    #[inline(always)]
    fn stamp_soft_masc_lash(
        &mut self,
        ox: f32,
        oy: f32,
        step_x: f32,
        step_y: f32,
        x: f32,
        y: f32,
        a: f32,
        dx: f32,
        dy: f32,
        radius_px: f32,
    ) {
        let fcol = (self.cx + x * self.scale - ox) / step_x - 0.5;
        let frow = (self.cy + y * self.scale - oy) / step_y - 0.5;
        let rad = ((radius_px + 0.65).ceil() as i32).min(3);
        let c_min = (fcol.floor() as i32 - rad).max(0);
        let c_max = (fcol.ceil() as i32 + rad).min(self.ov_w as i32 - 1);
        let r_min = (frow.floor() as i32 - rad).max(0);
        let r_max = (frow.ceil() as i32 + rad).min(self.ov_h as i32 - 1);
        let aspect = step_x / step_y.max(1.0);
        for r in r_min..=r_max {
            let dy_px = r as f32 - frow;
            let row_off = r as usize * self.ov_w;
            for c in c_min..=c_max {
                let dx_px = (c as f32 - fcol) * aspect;
                let dist = (dx_px * dx_px + dy_px * dy_px).sqrt();
                let w = 1.0 - sstep((radius_px - 0.55).max(0.05), radius_px + 0.72, dist);
                let val = a * w;
                if val <= 0.04 {
                    continue;
                }
                let idx = row_off + c as usize;
                if val > self.strand_cov[idx] {
                    self.strand_cov[idx] = val;
                    self.strand_dx[idx] = dx * 30.0;
                    self.strand_dy[idx] = dy * 30.0;
                    self.strand_kind[idx] = 3;
                }
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    #[inline(always)]
    fn stamp_strand_aa(
        &mut self,
        ox: f32,
        oy: f32,
        step_x: f32,
        step_y: f32,
        x: f32,
        y: f32,
        half_w: f32,
        a: f32,
        dx: f32,
        dy: f32,
        kind: u8,
        is_pixel: bool,
    ) {
        let fc = (self.cx + x * self.scale - ox) / step_x - 0.5;
        let fr = (self.cy + y * self.scale - oy) / step_y - 0.5;
        if !is_pixel {
            let c = fc.round() as i32;
            let r = fr.round() as i32;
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
            return;
        }
        let rad_px_x = ((half_w * self.scale) / step_x).max(0.68);
        let rad_px_y = ((half_w * self.scale) / step_y).max(0.68);
        let rx = (rad_px_x + 0.8).ceil() as i32;
        let ry = (rad_px_y + 0.8).ceil() as i32;
        let c0 = (fc.floor() as i32 - rx).max(0);
        let c1 = (fc.ceil() as i32 + rx).min(self.ov_w as i32 - 1);
        let r0 = (fr.floor() as i32 - ry).max(0);
        let r1 = (fr.ceil() as i32 + ry).min(self.ov_h as i32 - 1);
        let inv_rx = 1.0 / rad_px_x;
        let inv_ry = 1.0 / rad_px_y;
        for r in r0..=r1 {
            let dy_p = (r as f32 - fr) * inv_ry;
            let row_off = r as usize * self.ov_w;
            for c in c0..=c1 {
                let dx_p = (c as f32 - fc) * inv_rx;
                let d = (dx_p * dx_p + dy_p * dy_p).sqrt();
                if d > 1.55 {
                    continue;
                }
                let cov = a * (1.0 - sstep(0.32, 1.48, d));
                let idx = row_off + c as usize;
                if cov > self.strand_cov[idx] {
                    self.strand_cov[idx] = cov;
                    self.strand_dx[idx] = dx * 30.0;
                    self.strand_dy[idx] = dy * 30.0;
                    self.strand_kind[idx] = kind;
                }
            }
        }
    }

    fn rasterise(&mut self, ox: f32, oy: f32, pose: &EyePose, config: &EyeConfig, fc: &FrameCtx) {
        let step_x = fc.step_x;
        let step_y = fc.step_y;
        let ov_w = self.ov_w;
        let ov_h = self.ov_h;
        let f = fc.f;
        let r_ax = fc.r_ax;
        let d_ax = fc.d_ax;
        let params = &fc.params;

        // 1. 3D branching scleral capillaries (suppressed completely in Love & StronglyInLove)
        let is_romantic = pose.profile.love_dilate > 0.1 || pose.profile.heart_blend > 0.1;
        let vein_base = match fc.anatomy {
            AnatomyId::Entity => 0.22,
            AnatomyId::Masculine => 0.06,
            AnatomyId::Feminine => 0.04,
        };
        let vein_strength = if is_romantic {
            0.0
        } else {
            (vein_base + pose.profile.vein_flush * 0.68) * clamp(fc.detail, 0.3, 1.6)
        };
        if pose.lid > 0.04 && vein_strength > 0.05 {
            let y_off = match fc.anatomy {
                AnatomyId::Masculine => fc.masc_iris_y_off,
                AnatomyId::Feminine => fc.fem_iris_off_y,
                AnatomyId::Entity => 0.0,
            };
            let vein_mul = if fc.anatomy == AnatomyId::Feminine {
                0.36
            } else {
                0.42
            };
            for v in 0..self.tables.veins.len() {
                let vw = self.tables.veins[v].w * vein_strength * vein_mul;
                let plen = self.tables.veins[v].pts.len();
                let mut prev_x = 0.0f32;
                let mut prev_y = 0.0f32;
                for pi in 0..plen {
                    let [lx, ly] = self.tables.veins[v].pts[pi];
                    let z = (1.44 - lx * lx - ly * ly).max(0.02).sqrt();
                    let wx = r_ax[0] * lx + d_ax[0] * ly + f[0] * z;
                    let wy = r_ax[1] * lx + d_ax[1] * ly + f[1] * z + y_off;
                    if pi > 0 {
                        let dx = wx - prev_x;
                        let dy = wy - prev_y;
                        let steps = 6usize;
                        for s in 0..=steps {
                            let t = s as f32 / steps as f32;
                            let x = lerp(prev_x, wx, t);
                            let y = lerp(prev_y, wy, t);
                            let c = ((self.cx + x * self.scale - ox) / step_x - 0.5).round() as i32;
                            let r = ((self.cy + y * self.scale - oy) / step_y - 0.5).round() as i32;
                            if c >= 0 && r >= 0 && c < ov_w as i32 && r < ov_h as i32 {
                                let idx = r as usize * ov_w + c as usize;
                                self.vein_cov[idx] += vw;
                                self.vein_dx[idx] += dx * 20.0;
                                self.vein_dy[idx] += dy * 20.0;
                            }
                        }
                    }
                    prev_x = wx;
                    prev_y = wy;
                }
            }
        }

        let t = pose.time;
        match fc.anatomy {
            AnatomyId::Entity => {
                for (i, slot) in self.mantle_lut.iter_mut().enumerate() {
                    *slot =
                        mantle_outer_radius((i as f32 / MANTLE_LUT_N as f32) * TAU, pose, params);
                }
                for i in 0..self.tables.papillae.len() {
                    let pa = self.tables.papillae[i];
                    let mr = self.sample_mantle_r(pa.theta) * pa.u;
                    self.papilla_x[i] = pa.theta.cos() * mr;
                    self.papilla_y[i] = pa.theta.sin() * mr;
                }
                if config.show_filaments && params.lash_density > 0.05 {
                    let flare = clamp(pose.profile.cilia_flare, 0.0, 1.35);
                    let inert_x = clamp(-pose.vel_yaw * 0.04, -0.14, 0.14);
                    let inert_y = clamp(-pose.vel_pitch * 0.04, -0.12, 0.12);
                    let skip = if params.lash_density < 0.7 { 2 } else { 1 };
                    let cil_len = self.tables.cilia.len();
                    for ci_idx in (0..cil_len).step_by(skip) {
                        let ci = self.tables.cilia[ci_idx];
                        let mr = self.sample_mantle_r(ci.theta);
                        let ca = ci.theta.cos();
                        let sa = ci.theta.sin();
                        let rx = ca * mr * 0.97;
                        let ry = sa * mr * 0.97;
                        let l = ci.len * params.lash_length * (0.72 + flare * 0.68);
                        if l < 0.01 {
                            continue;
                        }
                        let sway = (t * (1.2 + flare * 1.4) + ci.theta * 7.0).sin() * 0.14;
                        let dir_a = ci.theta + ci.bend * (1.0 - flare * 0.45) + sway;
                        let ux = dir_a.cos();
                        let uy = dir_a.sin();
                        let steps = if fc.is_pixel { 16 } else { 10 };
                        let mut px = rx;
                        let mut py = ry;
                        for s in 1..=steps {
                            let u = s as f32 / steps as f32;
                            let bend = u * u * ci.bend * 0.045;
                            let x = rx + ux * l * u - sa * bend + inert_x * u * 0.28;
                            let y = ry + uy * l * u + ca * bend + inert_y * u * 0.28;
                            let a = ci.weight * (1.0 - u * 0.78);
                            self.stamp_strand_aa(
                                ox,
                                oy,
                                step_x,
                                step_y,
                                x,
                                y,
                                0.008 * (1.0 - u * 0.7),
                                a,
                                x - px,
                                y - py,
                                1,
                                fc.is_pixel,
                            );
                            px = x;
                            py = y;
                        }
                    }
                    let fil_len = self.tables.filaments.len();
                    for fi_idx in 0..fil_len {
                        let fi = self.tables.filaments[fi_idx];
                        let mr = self.sample_mantle_r(fi.theta) * 0.98;
                        let ca = fi.theta.cos();
                        let sa = fi.theta.sin();
                        let rx = ca * mr;
                        let ry = sa * mr;
                        let l = fi.len
                            * (0.45 + 0.55 * params.filament_length)
                            * (0.85 + flare * 0.4 + pose.breath * 0.05);
                        let steps = if fc.is_pixel { 36 } else { 24 };
                        let mut px = rx;
                        let mut py = ry;
                        for s in 1..=steps {
                            let u = s as f32 / steps as f32;
                            let wave =
                                (t * fi.freq + fi.phase - u * 3.6).sin() * (0.04 + u * 0.085);
                            let arc = fi.curve * u * u * 0.26;
                            let perp = wave + arc;
                            let x = rx + ca * l * u - sa * perp + inert_x * u * u * 1.05;
                            let y = ry + sa * l * u + ca * perp + inert_y * u * u * 1.05;
                            let a = fi.weight * (1.0 - u * 0.88).powf(1.05);
                            self.stamp_strand_aa(
                                ox,
                                oy,
                                step_x,
                                step_y,
                                x,
                                y,
                                0.0085 * (1.0 - u * 0.72),
                                a,
                                x - px,
                                y - py,
                                2,
                                fc.is_pixel,
                            );
                            px = x;
                            py = y;
                        }
                    }
                }
            }
            AnatomyId::Masculine => {
                // Exact `second-best-eye/` Masculine lash rasterization
                if let Some(rig) = fc.rig {
                    if params.lash_length > 0.02 && params.lash_density > 0.02 {
                        let len_mul = params.lash_length;
                        let dens = clamp(params.lash_density, 0.0, 1.5);
                        let open_factor = sstep(0.08, 0.56, pose.lid);
                        let steps = if fc.is_pixel { 34 } else { 18 };
                        let px_per_world = self.scale / step_y.max(1.0);
                        let world_thick_base = 0.015 * (0.75 + 0.25 * dens);
                        let mlen = self.tables.masc_lashes.len();
                        for i in 0..mlen {
                            if dens < 0.92 && ((i * 7) % 10) as f32 / 10.0 > dens {
                                continue;
                            }
                            let la = self.tables.masc_lashes[i];
                            let (rx, ry) = if la.upper {
                                (
                                    eval_cubic(rig.u0.x, rig.u1.x, rig.u2.x, rig.u3.x, la.t),
                                    eval_cubic(rig.u0.y, rig.u1.y, rig.u2.y, rig.u3.y, la.t)
                                        - 0.016,
                                )
                            } else {
                                (
                                    eval_cubic(rig.l0.x, rig.l1.x, rig.l2.x, rig.l3.x, la.t),
                                    eval_cubic(rig.l0.y, rig.l1.y, rig.l2.y, rig.l3.y, la.t)
                                        + 0.014,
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
                            let l = la.len
                                * len_mul
                                * if la.upper {
                                    lerp(0.76, 1.0, open_factor)
                                } else {
                                    lerp(0.28, 1.0, open_factor)
                                };
                            if l < 0.01 {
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
                                let curve = u * u * l * 0.62;
                                let x = rx + ux * l * u + sweep_x * curve;
                                let y = ry + uy * l * u + sweep_y * curve;
                                let width_taper = (1.0 - u).powf(1.55);
                                let alpha_taper = (1.0 - u * 0.88).powf(0.72);
                                let alpha = clamp(
                                    la.cluster * alpha_taper * if la.upper { 1.0 } else { 0.72 },
                                    0.0,
                                    1.0,
                                );
                                let min_r = if fc.is_pixel { 0.36 } else { 0.48 };
                                let rad_px = (world_thick_base
                                    * la.thick
                                    * width_taper
                                    * px_per_world
                                    * if la.upper { 1.0 } else { 0.62 })
                                .max(min_r);
                                self.stamp_soft_masc_lash(
                                    ox,
                                    oy,
                                    step_x,
                                    step_y,
                                    x,
                                    y,
                                    alpha,
                                    x - px,
                                    y - py,
                                    rad_px,
                                );
                                px = x;
                                py = y;
                            }
                        }
                    }
                }
            }
            AnatomyId::Feminine => {
                // Exact `3d-best-eye/` Feminine feathered cluster lash rasterization
                let density = clamp(params.lash_density, 0.0, 1.6);
                let len_scale = clamp(params.lash_length, 0.0, 1.8);
                let curl_scale = clamp(params.lash_curl, 0.0, 1.6);
                let lid = clamp(pose.lid, 0.0, 1.0);
                if density > 0.05 && len_scale > 0.15 {
                    let ref_ap = feminine_aperture_at(0.0, pose, params);
                    let span = ref_ap.right_x - ref_ap.left_x;
                    let flen = self.tables.fem_lashes.len();
                    let thick_boost = lerp(0.75, 1.18, clamp(density / 1.3, 0.0, 1.0))
                        * (0.75 + 0.25 * params.eyeliner_weight);
                    for i in 0..flen {
                        let la = self.tables.fem_lashes[i];
                        if density < 0.75 && la.tier == 1 && i % 2 == 1 {
                            continue;
                        }
                        if density < 0.4 && la.tier == 1 {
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
                        let mut l = la.len * len_scale;
                        let (base_angle, curl_dir) = if la.upper {
                            let open_a = -PI * 0.5 + la.fan;
                            let closed_a = PI * 0.5 - la.fan * 0.58;
                            l *= lerp(0.84, 1.0, (lid * 2.0 - 1.0).abs() * 0.45 + 0.55);
                            (
                                lerp(closed_a, open_a, sstep(0.08, 0.85, lid)),
                                lerp(-0.55, 1.0, sstep(0.12, 0.88, lid)),
                            )
                        } else {
                            l *= 0.45 + 0.55 * lid;
                            (PI * 0.5 - la.fan, -1.0)
                        };
                        let steps = if fc.is_pixel {
                            ((l * 95.0).round() as usize).max(12)
                        } else {
                            ((l * 45.0).round() as usize).max(7)
                        };
                        let mut px = rx;
                        let mut py = ry;
                        let step_len = l / steps as f32;
                        let fan_sign = if la.fan >= 0.0 { 0.85 } else { -0.85 };
                        for s in 1..=steps {
                            let u = s as f32 / steps as f32;
                            let ang =
                                base_angle + la.curl * curl_scale * curl_dir * u * u * fan_sign;
                            let lift_y = if la.upper && curl_dir > 0.0 {
                                -(u * PI * 0.85).sin() * la.curl * curl_scale * 0.022
                            } else {
                                0.0
                            };
                            let x = px + ang.cos() * step_len;
                            let y = py + ang.sin() * step_len + (lift_y / steps as f32) * 2.2;
                            let taper = (1.0 - u).powf(1.28);
                            let hw = la.width * thick_boost * (0.14 + 0.86 * taper);
                            let a = la.weight
                                * (0.18 + 0.82 * (1.0 - u).powf(0.92))
                                * clamp(density, 0.5, 1.15);
                            let kind = if la.upper { 3 } else { 4 };
                            self.stamp_strand_aa(
                                ox,
                                oy,
                                step_x,
                                step_y,
                                x,
                                y,
                                hw,
                                a,
                                x - px,
                                y - py,
                                kind,
                                fc.is_pixel,
                            );
                            px = x;
                            py = y;
                        }
                    }
                }
            }
        }

        // 4. Ambient drifting spores
        if config.show_spores {
            let count = if fc.anatomy == AnatomyId::Entity {
                self.tables.spores.len()
            } else {
                28.min(self.tables.spores.len())
            };
            for i in 0..count {
                let sp = self.tables.spores[i];
                let sx = sp.x + (t * 0.28 + sp.phase).sin() * 0.24 + sp.vx * (t * 0.13).sin();
                let sy = sp.y + (t * 0.23 + sp.phase * 1.3).cos() * 0.18 + sp.vy * (t * 0.11).cos();
                let c = ((self.cx + sx * self.scale - ox) / step_x).floor() as i32;
                let r = ((self.cy + sy * self.scale - oy) / step_y).floor() as i32;
                if c >= 0 && r >= 0 && c < ov_w as i32 && r < ov_h as i32 {
                    let twinkle = 0.45 + 0.55 * (t * 1.1 + sp.phase * 2.1).sin();
                    let idx = r as usize * ov_w + c as usize;
                    self.spore_cov[idx] = self.spore_cov[idx].max(sp.size * twinkle);
                }
            }
        }

        // 5. Active falling teardrops
        self.tears.clear();
        for td in &pose.tears {
            let r_scale = 0.55 + 0.45 * sstep(0.0, 1.0, td.cling);
            self.tears.push(TearRender {
                ax: td.origin_x,
                ay: td.origin_y,
                cx: td.origin_x + td.x,
                cy: td.origin_y + td.y_offset,
                rx: td.radius * r_scale * 0.88,
                ry: td.radius * r_scale * td.stretch * 1.05,
                alpha: td.alpha * clamp(0.45 + 0.55 * td.cling, 0.0, 1.0),
                detached: td.detached,
            });
        }
        // Keep unused helper reference eliminated cleanly
        let _ = Self::stamp_thin;
    }

    /// Blends the true geometric glowing heart pupil & soft halo onto the computed pupil/iris color.
    #[allow(clippy::too_many_arguments)]
    #[inline(always)]
    fn apply_heart_pupil_shading(
        rgb: &mut RgbF,
        pe: PupilEval,
        lid_sh: f32,
        config: &EyeConfig,
        heart_rgb: Rgb,
        is_pixel: bool,
        aa: f32,
        reg: &mut CellRegion,
        edge_mag: &mut f32,
        lum: &mut f32,
    ) {
        if pe.heart_weight <= 0.002 || pe.heart_field > 1.75 {
            return;
        }
        let hw = pe.heart_weight;
        let hf = pe.heart_field;
        let h_int = clamp(config.heart_intensity, 0.0, 1.5);
        let h_glow = clamp(config.heart_glow, 0.0, 2.0);
        let edge_aa = if is_pixel {
            clamp(aa * 4.5, 0.02, 0.12)
        } else {
            0.06
        };
        let inside = 1.0 - sstep(1.0 - edge_aa, 1.0 + edge_aa, hf);

        let hr = heart_rgb[0] as f32;
        let hg = heart_rgb[1] as f32;
        let hb = heart_rgb[2] as f32;
        // Subtle darker velvet outline right around the heart so the heart shape pops even on bright irises
        if (0.92..1.32).contains(&hf) && h_int > 0.25 {
            let rim_dark = gauss(hf - 1.04, 0.095) * hw * clamp(h_int * 0.55, 0.0, 0.65);
            scale_rgb(rgb, 1.0 - rim_dark * 0.58);
        }

        // Soft glowing aura radiating outward from the heart boundary
        if hf >= 0.9 && h_glow > 0.01 {
            let aura = gauss(hf - 1.0, 0.30) * hw * h_glow * 0.56 * (0.6 + 0.4 * lid_sh);
            rgb[0] = clamp(rgb[0] + hr * aura * 0.72, 0.0, 255.0);
            rgb[1] = clamp(rgb[1] + hg * aura * 0.72, 0.0, 255.0);
            rgb[2] = clamp(rgb[2] + hb * aura * 0.72, 0.0, 255.0);
            if inside < 0.25 && aura > 0.28 && *reg != CellRegion::Catchlight {
                *reg = CellRegion::HeartGlow;
                *lum = clamp((*lum).max(aura * 1.1), 0.0, 1.0);
            }
        }

        // Luminous layered anime heart interior (rich jewel fill + crisp glowing rim + deep glossy center)
        if inside > 0.01 {
            let shade = 0.68 + 0.32 * lid_sh;
            let rim_bright = sstep(0.42, 0.96, hf);
            let core_deep = 1.0 - sstep(0.0, 0.68, hf);
            let mut h_col = [
                hr * (0.58 + 0.42 * rim_bright) * shade,
                hg * (0.52 + 0.48 * rim_bright) * shade,
                hb * (0.56 + 0.44 * rim_bright) * shade,
            ];
            // Soft bright neon-pastel kiss along heart rim when glow > 0
            let glow_rim = rim_bright * h_glow * 0.42;
            h_col[0] = clamp(
                lerp(h_col[0], 255.0, glow_rim) + hr * core_deep * 0.12 * h_glow,
                0.0,
                255.0,
            );
            h_col[1] = clamp(
                lerp(h_col[1], 236.0, glow_rim) + hg * core_deep * 0.12 * h_glow,
                0.0,
                255.0,
            );
            h_col[2] = clamp(
                lerp(h_col[2], 248.0, glow_rim) + hb * core_deep * 0.12 * h_glow,
                0.0,
                255.0,
            );

            let mix_k = clamp(inside * hw * clamp(h_int, 0.0, 1.0), 0.0, 0.99);
            mix_rgbf_in_place(rgb, h_col, mix_k);
            if inside * hw > 0.42 {
                *reg = CellRegion::HeartPupil;
                *edge_mag = (*edge_mag).max(if hf > 0.72 { (hf - 0.72) / 0.28 } else { 0.0 });
                *lum = lum_of(*rgb).max(0.32);
            }
        }
    }

    /// Exact port of `second-best-eye/` Masculine Hunter Eye + Entity shading at world `(x, y)`.
    #[allow(clippy::too_many_arguments)]
    fn shade_masculine_sample(
        &self,
        x: f32,
        y: f32,
        sub_idx: usize,
        ap: &ApertureSlice,
        pose: &EyePose,
        config: &EyeConfig,
        fc: &FrameCtx,
        out: &mut SampleOut,
    ) {
        *out = SampleOut::default();
        let Some(rig) = fc.rig.as_ref() else { return };
        let prof = &pose.profile;
        let params = &fc.params;
        let iris = &fc.iris;
        let skin = &fc.skin;
        let f = fc.f;
        let r_ax = fc.r_ax;
        let d_ax = fc.d_ax;
        let refl = fc.refl;
        let detail = fc.detail;
        let edge_band = fc.edge_band;

        let mut rgb: RgbF = [0.0; 3];
        let mut reg = CellRegion::Void;
        let mut lum = 0.0f32;
        let mut edge_mag = 0.0f32;
        let mut dir_x = 1.0f32;
        let mut dir_y = 0.0f32;
        let mut norm_x = 0.0f32;
        let mut norm_y = 0.0f32;
        let mut contrast = 0.0f32;
        let mut bg_factor = 0.0f32;
        let mut fg_boost = 1.0f32;
        let mut is_body = false;
        let mut alpha = 0.0f32;

        let in_eye = ap.in_range && pose.lid > 0.025 && y > ap.upper && y < ap.lower;

        if in_eye {
            is_body = true;
            alpha = 1.0;
            let d_up = y - ap.upper;
            let d_low = ap.lower - y;
            let d_edge = d_up.min(d_low);

            let nx = clamp(x / 1.18, -0.98, 0.98);
            let ny = clamp((y - fc.masc_iris_y_off) / 1.02, -0.98, 0.98);
            let nz = (1.0 - nx * nx * 0.68 - ny * ny * 0.58).max(0.08).sqrt();
            let diff = (nx * LIGHT_MASC[0] + ny * LIGHT_MASC[1] + nz * LIGHT_MASC[2]).max(0.0);

            let mut sh = 0.78 + 0.16 * diff;
            let cast_shadow =
                (1.0 - sstep(0.04, 0.175, d_up)) * 0.54 + 0.26 * (-d_up / 0.055).exp();
            sh -= cast_shadow;
            sh -= 0.14 * (-d_low / 0.085).exp();
            sh -= 0.18 * sstep(0.68, 1.18, x.abs());

            rgb = [
                skin.sclera[0] as f32,
                skin.sclera[1] as f32,
                skin.sclera[2] as f32,
            ];
            scale_rgb(&mut rgb, clamp(sh, 0.36, 0.99));
            mix_rgb_in_place(
                &mut rgb,
                skin.sclera_shadow,
                clamp(cast_shadow * 0.78 + (0.94 - sh) * 0.32, 0.0, 0.68),
            );

            let corner_inner = 1.0 - sstep(0.0, 0.16, ap.t);
            let corner_outer = sstep(0.86, 1.0, ap.t);
            let corner_t = corner_inner.max(corner_outer);
            let red_factor = 0.14 + prof.vein_flush * 0.36;
            mix_rgb_in_place(
                &mut rgb,
                skin.caruncle,
                clamp(corner_t * red_factor, 0.0, 0.44),
            );
            if prof.sclera_flush > 0.01 {
                mix_rgbf_in_place(
                    &mut rgb,
                    prof.flush_color,
                    prof.sclera_flush * (0.18 + corner_t * 0.28),
                );
            }
            if d_low < 0.036 {
                mix_rgb_in_place(&mut rgb, skin.waterline, (1.0 - d_low / 0.036) * 0.34);
            }

            reg = CellRegion::Sclera;
            bg_factor = 0.34;
            fg_boost = 1.04;

            // Tucked medial caruncle
            if ap.t < 0.115 {
                let cx_car = rig.left_x + (rig.right_x - rig.left_x) * 0.024;
                let cy_car = rig.inner_y + 0.006;
                let cd = h2((x - cx_car) / 0.145, (y - cy_car) / 0.072);
                if cd < 1.15 {
                    let car = 1.0 - sstep(0.12, 1.12, cd);
                    mix_rgb_in_place(&mut rgb, skin.caruncle, car * 0.56);
                    mix_rgb_in_place(&mut rgb, skin.shadow, car * 0.22);
                    let dot =
                        gauss(h2(x - (cx_car + 0.018), y - (cy_car - 0.004)), 0.018) * refl * 0.48;
                    mix_rgb_in_place(&mut rgb, C_WHITE, clamp(dot, 0.0, 0.72));
                    if car > 0.48 {
                        reg = CellRegion::Caruncle;
                    }
                }
            }

            lum = lum_of(rgb);
            if d_edge < edge_band * 0.9 {
                edge_mag = 1.0 - d_edge / (edge_band * 0.9);
                let slope = if d_up < d_low {
                    ap.upper_slope
                } else {
                    ap.lower_slope
                };
                let nl = h2(slope, 1.0);
                norm_x = if d_up < d_low { slope } else { -slope } / nl;
                norm_y = if d_up < d_low { -1.0 } else { 1.0 } / nl;
            }

            let vcov = self.vein_cov[sub_idx];
            let vein_thresh = if prof.vein_flush > 0.5 { 0.18 } else { 0.34 };
            if vcov > vein_thresh && reg != CellRegion::Caruncle && prof.vein_flush > 0.02 {
                let va = clamp(
                    (vcov - (vein_thresh - 0.06))
                        * (0.18 + prof.vein_flush * 0.72)
                        * params.capillaries,
                    0.0,
                    0.92,
                );
                mix_rgb_in_place(&mut rgb, skin.vein, va * 0.46);
                if prof.sclera_flush > 0.05 {
                    mix_rgbf_in_place(&mut rgb, prof.flush_color, prof.sclera_flush * va * 0.24);
                }
                if va > 0.30 {
                    reg = CellRegion::Vein;
                    dir_x = self.vein_dx[sub_idx];
                    dir_y = self.vein_dy[sub_idx];
                    contrast = va;
                    lum = clamp(lum * 0.72 + 0.14, 0.18, 0.78);
                    fg_boost = 1.12;
                }
            }

            // 3D recessed Masculine iris + pupil
            let y_eye = y - fc.masc_iris_y_off;
            let fz = f[2].max(0.24);
            let z = (IRIS_D_MASC - f[0] * x - f[1] * y_eye) / fz;
            let px = x - f[0] * IRIS_D_MASC;
            let py = y_eye - f[1] * IRIS_D_MASC;
            let pz = z - f[2] * IRIS_D_MASC;
            let ia = px * r_ax[0] + py * r_ax[1] + pz * r_ax[2];
            let ib = (px * d_ax[0] + py * d_ax[1] + pz * d_ax[2]) / fc.masc_iris_oval;
            let rr = h2(ia, ib);
            let rn = rr / fc.masc_iris_r;

            if (0.98..1.16).contains(&rn) {
                scale_rgb(&mut rgb, 1.0 - 0.22 * gauss(rn - 1.03, 0.055));
            }

            if rn < 1.045 {
                let s_rgb = rgb;
                let i_theta = ib.atan2(ia);
                let un = ia / fc.masc_iris_r;
                let vn = ib / fc.masc_iris_r;
                let pe = evaluate_pupil(
                    un,
                    vn,
                    i_theta,
                    pose.pupil,
                    prof,
                    pose.time,
                    AnatomyId::Masculine,
                    params.pupil_shape,
                    config,
                );
                let pf = pe.field;

                let glow_mul =
                    params.iris_glow * clamp(0.65 + prof.iris_caustic * 0.45, 0.45, 1.55);
                let upper_shade = 1.0 - sstep(0.06, 0.24, d_up);
                let lid_sh = clamp(
                    1.0 - upper_shade * 0.56 - 0.14 * (-d_low / 0.06).exp(),
                    0.32,
                    1.0,
                );
                let is_romantic = prof.love_dilate > 0.1 || prof.heart_blend > 0.1;

                if pf < 1.0 {
                    let pt = iris.pupil_tint;
                    rgb = [
                        pt[0] as f32 * 0.16,
                        pt[1] as f32 * 0.16,
                        pt[2] as f32 * 0.18,
                    ];
                    let edge_ring = sstep(0.68, 0.98, pf);
                    mix_rgb_in_place(&mut rgb, pt, edge_ring * 0.46 * lid_sh);
                    let inner_glow =
                        gauss(h2(un - 0.05, vn - 0.14), 0.34) * prof.tapetum_amp * 0.38 * lid_sh;
                    mix_rgb_in_place(&mut rgb, iris.base, clamp(inner_glow, 0.0, 0.42));
                    if pf > 0.88 {
                        let rk = (pf - 0.88) / 0.12;
                        mix_rgb_in_place(&mut rgb, iris.centre, rk * 0.42 * lid_sh);
                        reg = CellRegion::PupilRim;
                        edge_mag = edge_mag.max(rk * 0.72);
                        norm_x = -i_theta.cos();
                        norm_y = -i_theta.sin();
                        lum = clamp(0.16 + rk * 0.3 * lid_sh, 0.08, 0.52);
                    } else {
                        reg = CellRegion::Pupil;
                        lum = clamp(lum_of(rgb), 0.0, 0.42);
                    }
                    bg_factor = 0.06;
                    fg_boost = 1.12;
                } else {
                    let d_in = pf - 1.0;
                    let d_out = (1.0 - rn).max(0.001);
                    let tr = clamp(d_in / (d_in + d_out * 0.85), 0.0, 1.0);
                    let ca = if rr > 1e-5 { ia / rr } else { 1.0 };
                    let sa = if rr > 1e-5 { ib / rr } else { 0.0 };
                    let rt = lerp(0.28, 1.0, tr);
                    let (crypt_a, fleck_a) = self.tables.sample_iris_lut(ca * rt, sa * rt);

                    let wob = 0.028 * (i_theta * 7.0 + tr * 4.5).sin()
                        + 0.015 * (i_theta * 15.0 - tr * 6.2).sin();
                    let th = i_theta + wob * (1.0 - tr * 0.4);
                    let f1 = (th * 82.0 + 2.2 * (i_theta * 11.0 + tr * 7.2).sin()).sin();
                    let f2 = (th * 38.0 - 1.8 * (i_theta * 7.0 - tr * 5.4).sin()).sin();
                    let f3 = (th * 12.0 + 1.4 * (i_theta * 4.0 + 0.8).sin()).sin();
                    let fibre = (f1 * 0.42 + f2 * 0.36 + f3 * 0.22) * clamp(detail, 0.35, 1.5);
                    let pulse = if prof.iris_pulse_amp > 0.015 {
                        (pose.pulse_phase - tr * 13.0).sin() * prof.iris_pulse_amp * 0.45
                    } else {
                        0.0
                    };

                    let v_top = sstep(0.14, -0.76, vn);
                    let v_bot = sstep(-0.12, 0.78, vn);
                    rgb = [
                        iris.centre[0] as f32,
                        iris.centre[1] as f32,
                        iris.centre[2] as f32,
                    ];
                    mix_rgb_in_place(&mut rgb, iris.base, sstep(0.08, 0.52, tr));
                    mix_rgb_in_place(
                        &mut rgb,
                        iris.deep,
                        v_top * 0.72 + sstep(0.68, 0.98, tr) * 0.52,
                    );

                    if fibre + pulse > 0.0 {
                        mix_rgb_in_place(
                            &mut rgb,
                            iris.light,
                            clamp((fibre + pulse) * (0.42 + 0.36 * tr), 0.0, 0.82),
                        );
                    } else {
                        mix_rgb_in_place(
                            &mut rgb,
                            iris.deep,
                            clamp(-(fibre + pulse) * 0.68, 0.0, 0.80),
                        );
                    }

                    let col_r = 0.34 + 0.036 * (i_theta * 18.0).sin();
                    let col_bump = gauss(tr - col_r, 0.036);
                    mix_rgb_in_place(&mut rgb, iris.light, col_bump * 0.56);
                    mix_rgb_in_place(&mut rgb, iris.deep, gauss(tr, 0.06) * 0.62);
                    mix_rgb_in_place(&mut rgb, iris.crypt, crypt_a * 0.58 * detail);
                    mix_rgb_in_place(&mut rgb, iris.fleck, fleck_a * 0.62 * detail);

                    let caustic_dir = clamp(ca * 0.46 + sa * 0.88, 0.0, 1.0);
                    let caustic = caustic_dir * caustic_dir * gauss(tr - 0.52, 0.32) * glow_mul;
                    mix_rgb_in_place(&mut rgb, iris.glow, clamp(caustic * 0.72, 0.0, 0.88));
                    mix_rgb_in_place(
                        &mut rgb,
                        iris.fleck,
                        clamp(caustic * 0.34 * v_bot, 0.0, 0.52),
                    );

                    let flush_w = if is_romantic { 0.16 } else { 0.24 };
                    mix_rgbf_in_place(
                        &mut rgb,
                        prof.flush_color,
                        prof.flush_amp * (flush_w + 0.22 * fibre.max(0.0) + 0.24 * pulse.max(0.0)),
                    );

                    let lim = sstep(0.80, 0.985, rn + 0.012 * (i_theta * 16.0).sin());
                    mix_rgb_in_place(
                        &mut rgb,
                        iris.limbus,
                        clamp(lim * 0.95 * params.limbus_strength, 0.0, 0.97),
                    );
                    scale_rgb(
                        &mut rgb,
                        lid_sh * (0.96 + 0.14 * clamp(-(ca + sa) * 0.45, -1.0, 1.0)),
                    );

                    contrast = fibre.abs() * 0.68 + pulse.max(0.0) * 0.25;
                    if lim > 0.54 {
                        reg = CellRegion::Limbus;
                        if rn > 0.93 && rn < 1.01 {
                            edge_mag = edge_mag.max(lim);
                        }
                        norm_x = ca;
                        norm_y = sa;
                        bg_factor = 0.28;
                    } else if crypt_a > 0.48 {
                        reg = CellRegion::Crypt;
                        bg_factor = 0.20;
                    } else if fleck_a > 0.5 {
                        reg = CellRegion::Fleck;
                        bg_factor = 0.36;
                    } else if col_bump > 0.64 {
                        reg = CellRegion::Collarette;
                        bg_factor = 0.38;
                    } else {
                        reg = CellRegion::Iris;
                        bg_factor = 0.40;
                    }
                    fg_boost = 1.26;
                    dir_x = r_ax[0] * ia + d_ax[0] * ib;
                    dir_y = r_ax[1] * ia + d_ax[1] * ib;
                    lum = lum_of(rgb);
                }

                // Heart pupil tint & glow (active in StronglyInLove / manual heart mode)
                Self::apply_heart_pupil_shading(
                    &mut rgb,
                    pe,
                    lid_sh,
                    config,
                    fc.heart_rgb,
                    fc.is_pixel,
                    fc.aa,
                    &mut reg,
                    &mut edge_mag,
                    &mut lum,
                );

                // Exact `second-best-eye/` Masculine catchlights
                let moist = clamp((0.82 + pose.moisture * 0.26) * refl, 0.0, 2.2);
                let spark = prof.sparkle;
                let hi_col = if spark > 0.25 && prof.tear_amount < 0.2 {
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
                let love_spark = if spark > 0.6 {
                    let s1 = 1.0 - sstep(0.35, 1.0, h2(un + 0.20, vn + 0.48) / 0.048);
                    let s2 = 1.0 - sstep(0.35, 1.0, h2(un - 0.46, vn + 0.14) / 0.042);
                    (s1 * 0.65 + s2 * 0.55) * (spark - 0.5)
                } else {
                    0.0
                };
                let hi = (main_win + main_halo + sec_pin + upper_sheen + love_spark) * moist;
                if hi > 0.005 {
                    mix_rgb_in_place(&mut rgb, hi_col, clamp(hi, 0.0, 0.99));
                    if hi > 0.42 {
                        reg = CellRegion::Catchlight;
                        lum = clamp(0.48 + hi * 0.55, 0.0, 1.0);
                        bg_factor = 0.28;
                        fg_boost = 1.2;
                    }
                }

                // Soft AA limbal blend into sclera
                if rn > 0.985 {
                    let edge = 1.0 - sstep(0.985, 1.045, rn);
                    for k in 0..3 {
                        rgb[k] = lerp(s_rgb[k], rgb[k], edge);
                    }
                    if edge < 0.42 {
                        reg = CellRegion::Limbus;
                        bg_factor = 0.24;
                    }
                }
            }

            // Wet tear meniscus & pooling
            let pool = pose.tear_pool;
            let pool_band = 0.045 + pool * 0.068;
            if reg != CellRegion::Catchlight && d_low < pool_band {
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
                    let crest =
                        gauss(d_low - (0.018 + swell * 0.042), 0.01) * swell * shimmer * 1.4;
                    tear = tear.max(pool_fill * 1.35).max(crest);
                    mix_rgb_in_place(&mut rgb, C_FILL, clamp(pool_fill * 0.38, 0.0, 0.45));
                }
                if tear > 0.36 {
                    mix_rgb_in_place(&mut rgb, C_WHITE, clamp((tear - 0.28) * 0.88, 0.0, 0.88));
                    reg = CellRegion::Meniscus;
                    lum = clamp(tear * 0.68, 0.26, 0.94);
                    bg_factor = 0.24;
                }
            }

            if d_up < 0.022 && reg != CellRegion::Catchlight {
                mix_rgb_in_place(&mut rgb, skin.lash, (1.0 - d_up / 0.022) * 0.65);
            }
        } else {
            // Exact `second-best-eye/` Masculine orbital skin, lids, liner, lashes & brow
            let show_brow = params.brow_visible && params.brow_strength > 0.02;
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
            let env_rx = (rig.right_x - rig.left_x) * 0.90;
            let env_ry = (env_bot - env_top) * 0.52;
            let ex = (x - 0.05) / env_rx;
            let ey = (y - env_cy) / env_ry;
            let e_dist = h2(ex, ey);
            let skin_alpha = 1.0 - sstep(0.46, 1.0, e_dist);

            if skin_alpha > 0.008 {
                is_body = true;
                alpha = skin_alpha;

                let snx = clamp(ex * 0.62, -0.88, 0.88);
                let sny = clamp(ey * 0.68, -0.88, 0.88);
                let snz = (1.0 - snx * snx - sny * sny).max(0.14).sqrt();
                let key =
                    (snx * LIGHT_MASC[0] + sny * LIGHT_MASC[1] + snz * LIGHT_MASC[2]).max(0.0);

                let mut sh = 0.60 + 0.38 * key;
                let in_ap_x = ap.in_range;
                let d_up = ap.upper - y;
                let d_low = y - ap.lower;

                let mut crease_line = 0.0f32;
                let mut hood_shadow = 0.0f32;
                let mut blush_amt = 0.0f32;
                let span_env = if in_ap_x {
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
                    rgb = [
                        skin.deep[0] as f32,
                        skin.deep[1] as f32,
                        skin.deep[2] as f32,
                    ];
                    mix_rgb_in_place(&mut rgb, skin.shadow, sh / 0.45);
                } else if sh < 0.78 {
                    rgb = [
                        skin.shadow[0] as f32,
                        skin.shadow[1] as f32,
                        skin.shadow[2] as f32,
                    ];
                    mix_rgb_in_place(&mut rgb, skin.base, (sh - 0.45) / 0.33);
                } else {
                    rgb = [
                        skin.base[0] as f32,
                        skin.base[1] as f32,
                        skin.base[2] as f32,
                    ];
                    mix_rgb_in_place(&mut rgb, skin.light, clamp((sh - 0.78) / 0.28, 0.0, 1.0));
                    if sh > 1.0 {
                        mix_rgb_in_place(
                            &mut rgb,
                            skin.highlight,
                            clamp((sh - 1.0) * 3.0, 0.0, 0.65),
                        );
                    }
                }

                mix_rgb_in_place(&mut rgb, skin.blush, clamp(blush_amt, 0.0, 0.42));
                mix_rgb_in_place(&mut rgb, skin.crease, clamp(crease_line * 0.78, 0.0, 0.85));
                mix_rgb_in_place(&mut rgb, skin.shadow, clamp(hood_shadow * 0.65, 0.0, 0.55));
                if prof.sparkle > 0.2 && prof.tear_amount < 0.1 {
                    let b_w = prof.sparkle
                        * (0.14 + prof.heart_blend * 0.08)
                        * (1.0 - sstep(0.1, 0.7, h2(x * 0.6, (y - 0.22) * 1.1)));
                    mix_rgb_in_place(&mut rgb, skin.blush, clamp(b_w, 0.0, 0.38));
                }

                let mut is_liner = false;
                let mut liner_cov = 0.0f32;
                let mut liner_dx = 1.0f32;
                let mut liner_dy = 0.0f32;
                let ew = clamp(params.eyeliner_weight, 0.0, 1.65);

                if in_ap_x && ew > 0.05 {
                    let u_t = clamp(ap.t, 0.0, 1.0);
                    let lid_thin = lerp(0.66, 1.0, pose.lid);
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
                            liner_dx = 1.0;
                            liner_dy = ap.upper_slope;
                        }
                    }
                    let l_thick = 0.018 * ew;
                    let l_vis = 0.52 * sstep(0.16, 0.78, u_t);
                    if d_low >= -0.008 && d_low < l_thick * 1.65 && l_vis > 0.05 && pose.lid > 0.08
                    {
                        let lc = (1.0 - sstep(l_thick * 0.32, l_thick * 1.38, d_low)) * l_vis;
                        if lc > liner_cov {
                            liner_cov = lc;
                            liner_dx = 1.0;
                            liner_dy = ap.lower_slope;
                        }
                    }
                    if u_t < 0.09 && d_up.abs().min(d_low.abs()) < 0.024 {
                        liner_cov = liner_cov.max(0.68 * (1.0 - u_t / 0.09));
                    }
                }

                let dx_w = x - rig.right_x;
                if ew > 0.05 && (-0.04..0.15).contains(&dx_w) {
                    let lid_thin = lerp(0.66, 1.0, pose.lid);
                    let wt = clamp((dx_w + 0.04) / 0.17, 0.0, 1.0);
                    let wing_start_thick = 0.036 * lid_thin * ew;
                    let wing_y = rig.u3.y - wing_start_thick * 0.32 * (1.0 - wt) - wt * 0.022;
                    let wing_thick = wing_start_thick * (1.0 - wt).powf(1.25);
                    let wy = (y - wing_y).abs();
                    if wy < wing_thick * 1.35 {
                        let wc = (1.0 - sstep(wing_thick * 0.28, wing_thick * 1.28, wy))
                            * (1.0 - wt * 0.18);
                        if wc > liner_cov {
                            liner_cov = wc;
                            liner_dx = 1.0;
                            liner_dy = -0.18;
                        }
                    }
                }

                if liner_cov > 0.06 {
                    mix_rgb_in_place(&mut rgb, skin.lash, clamp(liner_cov * 0.96, 0.0, 0.98));
                    if liner_cov > 0.36 {
                        is_liner = true;
                    }
                }

                let mut brow_cov = 0.0f32;
                let mut brow_dx = 1.0f32;
                let mut brow_dy = 0.0f32;
                if show_brow {
                    let (bc, bdx, bdy, bt) = masculine_brow_coverage_at(x, y, rig);
                    if bc > 0.03 {
                        let diag = x * 0.88 + y * 0.48;
                        let fine = vnoise(diag * 34.0 + bt * 4.0, y * 14.0);
                        let hair = 0.86 + 0.14 * fine;
                        let head_feather = lerp(0.58, 1.0, sstep(0.02, 0.24, bt));
                        brow_cov = clamp(
                            bc * hair * head_feather * clamp(params.brow_strength, 0.0, 1.05),
                            0.0,
                            0.95,
                        );
                        brow_dx = bdx;
                        brow_dy = bdy;
                        mix_rgb_in_place(&mut rgb, skin.brow, brow_cov);
                    }
                }

                let scov = if self.strand_kind[sub_idx] == 3 {
                    self.strand_cov[sub_idx]
                } else {
                    0.0
                };
                if scov > 0.08 {
                    mix_rgb_in_place(&mut rgb, skin.lash, clamp(scov * 0.92, 0.0, 0.96));
                }

                let edge_fade = skin_alpha.powf(0.92);
                scale_rgb(&mut rgb, edge_fade);
                lum = lum_of(rgb);
                if is_liner || scov > 0.34 {
                    reg = CellRegion::Lash;
                    dir_x = if scov > 0.34 {
                        self.strand_dx[sub_idx]
                    } else {
                        liner_dx
                    };
                    dir_y = if scov > 0.34 {
                        self.strand_dy[sub_idx]
                    } else {
                        liner_dy
                    };
                    contrast = liner_cov.max(scov);
                    bg_factor = 0.42 * edge_fade;
                    fg_boost = 1.1;
                } else if brow_cov > 0.30 {
                    reg = CellRegion::Brow;
                    dir_x = brow_dx;
                    dir_y = brow_dy;
                    contrast = brow_cov;
                    bg_factor = 0.38 * edge_fade;
                    fg_boost = 1.05;
                } else if crease_line > 0.46 {
                    reg = CellRegion::Sulcus;
                    dir_x = 1.0;
                    dir_y = ap.upper_slope;
                    bg_factor = 0.28 * edge_fade;
                } else {
                    reg = CellRegion::Skin;
                    bg_factor = 0.28 * edge_fade;
                    fg_boost = 1.04;
                }
            } else {
                let sp = self.spore_cov[sub_idx];
                if sp > 0.16 {
                    let sv = (0.42 + sp * 0.58) * 0.62;
                    rgb = [
                        lerp(iris.light[0] as f32, 210.0, 0.45) * sv,
                        lerp(iris.light[1] as f32, 210.0, 0.45) * sv,
                        lerp(iris.light[2] as f32, 220.0, 0.45) * sv,
                    ];
                    reg = CellRegion::Spore;
                    lum = sp * 0.56;
                    alpha = sp * 0.48;
                }
            }
        }

        if is_body {
            scale_rgb(&mut rgb, pose.exposure);
            lum = clamp(lum * pose.exposure, 0.0, 1.0);
        }
        out.rgb = rgb;
        out.reg = reg;
        out.lum = lum;
        out.edge_mag = edge_mag;
        out.dir_x = dir_x;
        out.dir_y = dir_y;
        out.norm_x = norm_x;
        out.norm_y = norm_y;
        out.contrast = contrast;
        out.bg_factor = bg_factor;
        out.fg_boost = fg_boost;
        out.is_body = is_body;
        out.alpha = alpha;

        if !self.tears.is_empty() && y > -0.1 {
            self.apply_tears(x, y, out, refl);
        }
    }

    /// Exact port of `3d-best-eye/` Feminine Anime-Inspired Realism shader at world `(x, y)`.
    #[allow(clippy::too_many_arguments)]
    fn shade_feminine_sample(
        &self,
        x: f32,
        y: f32,
        s_idx: usize,
        ap: &ApertureSlice,
        pose: &EyePose,
        config: &EyeConfig,
        fc: &FrameCtx,
        out: &mut SampleOut,
    ) {
        let prof = &pose.profile;
        let params = &fc.params;
        let skin = &fc.skin;
        let iris = &fc.iris;
        let refl = fc.refl;
        let detail = fc.detail;
        let is_romantic = prof.love_dilate > 0.1 || prof.heart_blend > 0.1;

        let vx = (x - 0.04) / 2.05;
        let vy = (y + 0.18) / 1.26;
        let v_rad = (vx * vx + vy * vy).sqrt();
        let raw_fade = 1.0
            - sstep(
                if fc.is_pixel { 0.34 } else { 0.24 },
                if fc.is_pixel { 1.0 } else { 0.88 },
                v_rad,
            );
        let frame_alpha = raw_fade.powf(if fc.is_pixel { 1.22 } else { 1.35 });

        *out = SampleOut {
            rgb: [
                fc.void_bg[0] as f32,
                fc.void_bg[1] as f32,
                fc.void_bg[2] as f32,
            ],
            alpha: 1.0,
            ..SampleOut::default()
        };

        let lcov_early = self.strand_cov[s_idx];
        if frame_alpha <= 0.008 && lcov_early <= 0.02 && self.tears.is_empty() {
            out.alpha = 0.0;
            return;
        }

        let in_eye = ap.in_range && pose.lid > 0.025 && y > ap.upper && y < ap.lower;

        if frame_alpha > 0.008 {
            out.is_body = true;
            if in_eye {
                let d_up = y - ap.upper;
                let d_low = ap.lower - y;
                let d_edge = d_up.min(d_low);

                // 1. Sculpted sclera
                let nx = clamp(x / 1.28, -0.96, 0.96);
                let ny = clamp((y - 0.02) / 0.98, -0.96, 0.96);
                let nz = (1.0 - nx * nx * 0.68 - ny * ny * 0.58).max(0.08).sqrt();
                let diff = (nx * LIGHT_FEM[0] + ny * LIGHT_FEM[1] + nz * LIGHT_FEM[2]).max(0.0);

                let mut sh = 0.72 + 0.28 * diff;
                sh -= 0.44 * (-d_up / 0.13).exp();
                sh -= 0.12 * (-d_low / 0.065).exp();
                sh -= 0.24 * sstep(0.62, 1.24, x.abs());
                sh += 0.04 * gauss(y - 0.14, 0.22);

                let s_cl = clamp(sh, 0.26, 1.0);
                out.rgb = [
                    skin.sclera[0] as f32 * s_cl,
                    skin.sclera[1] as f32 * s_cl,
                    skin.sclera[2] as f32 * s_cl,
                ];
                mix_rgb_in_place(
                    &mut out.rgb,
                    skin.sclera_shadow,
                    clamp((0.92 - s_cl) * 0.62, 0.0, 0.65),
                );

                let vein_amt = if is_romantic {
                    0.0
                } else {
                    prof.vein_flush * params.capillaries
                };
                let med_corner = 1.0 - sstep(0.04, 0.22, ap.t);
                let lat_corner = sstep(0.84, 1.0, ap.t);
                let corner = (med_corner * 0.85).max(lat_corner * 0.6);
                mix_rgb_in_place(&mut out.rgb, skin.blush, corner * 0.18);
                mix_rgb_in_place(
                    &mut out.rgb,
                    skin.vein,
                    clamp(corner * vein_amt * 0.42 + vein_amt * 0.08, 0.0, 0.44),
                );
                if !is_romantic && prof.flush_amp > 0.02 && prof.vein_flush > 0.35 {
                    mix_rgbf_in_place(
                        &mut out.rgb,
                        prof.flush_color,
                        prof.flush_amp * (0.06 + corner * 0.18),
                    );
                }

                out.reg = CellRegion::Sclera;
                out.bg_factor = 0.28;
                out.fg_boost = 1.04;

                let vcov = self.vein_cov[s_idx];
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
                if vcov > 0.14 && !is_romantic {
                    let va = clamp(
                        (vcov - 0.1) * (0.12 + prof.vein_flush * 0.92) * eff_cap,
                        0.0,
                        0.92,
                    );
                    mix_rgb_in_place(&mut out.rgb, skin.vein, va * 0.58);
                    if rage_cap > 0.1 {
                        mix_rgbf_in_place(&mut out.rgb, prof.flush_color, va * 0.28);
                    }
                    if va > 0.28 {
                        out.reg = CellRegion::Vein;
                        out.dir_x = self.vein_dx[s_idx];
                        out.dir_y = self.vein_dy[s_idx];
                        out.contrast = va;
                    }
                }

                // 2. Delicate medial caruncle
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
                        let c_shade = 0.72 + 0.34 * (-d_up / 0.12).exp() * -0.35;
                        let cm = clamp(0.76 + c_shade * 0.28, 0.45, 1.08);
                        mix_rgbf_in_place(
                            &mut out.rgb,
                            [
                                skin.caruncle[0] as f32 * cm,
                                skin.caruncle[1] as f32 * cm,
                                skin.caruncle[2] as f32 * cm,
                            ],
                            car_a * 0.92,
                        );
                        let c_glint = gauss(
                            h2((car_t - 0.36) / 0.22, (y - ap.midline - 0.01) / 0.022),
                            1.0,
                        ) * refl
                            * 0.82;
                        mix_rgb_in_place(&mut out.rgb, C_WHITE, clamp(c_glint * car_a, 0.0, 0.85));
                        if car_a > 0.48 {
                            out.reg = CellRegion::Caruncle;
                        }
                    }
                }

                // 3. Recessed 3D Feminine jewel iris + pupil
                let f = fc.f;
                let r_ax = fc.r_ax;
                let d_ax = fc.d_ax;
                let fz = f[2].max(0.26);
                let y_rel = y - fc.fem_iris_off_y;
                let z = (fc.fem_iris_d - f[0] * x - f[1] * y_rel) / fz;
                let px = x - f[0] * fc.fem_iris_d;
                let py = y_rel - f[1] * fc.fem_iris_d;
                let pz = z - f[2] * fc.fem_iris_d;
                let ia = px * r_ax[0] + py * r_ax[1] + pz * r_ax[2];
                let ib = px * d_ax[0] + py * d_ax[1] + pz * d_ax[2];
                let ib_scaled = ib / fc.fem_iris_aspect_y;
                let rr = h2(ia, ib_scaled);
                let rn = rr / fc.fem_iris_r;
                let un = ia / fc.fem_iris_r;
                let vn = ib_scaled / fc.fem_iris_r;
                let i_theta = ib_scaled.atan2(ia);

                if (0.96..1.16).contains(&rn) {
                    scale_rgb(&mut out.rgb, 1.0 - 0.2 * gauss(rn - 1.03, 0.06));
                }

                if rn < 1.045 {
                    let s_rgb = out.rgb;
                    let pe = evaluate_pupil(
                        un,
                        vn,
                        i_theta,
                        (pose.pupil * 1.04).min(0.92),
                        prof,
                        pose.time,
                        AnatomyId::Feminine,
                        params.pupil_shape,
                        config,
                    );
                    let pf = pe.field;
                    let lid_sh = clamp(
                        1.0 - 0.56 * (-d_up.max(0.0) / 0.145).exp()
                            - 0.1 * (-d_low.max(0.0) / 0.06).exp(),
                        0.24,
                        1.0,
                    );
                    let glow = clamp(params.iris_glow, 0.0, 1.85);
                    let lim_str = clamp(params.limbus_strength, 0.2, 1.5);
                    let pupil_aa = if fc.is_pixel {
                        clamp(fc.aa * 4.5, 0.015, 0.09)
                    } else {
                        0.01
                    };
                    let iris_mix = sstep(1.0 - pupil_aa, 1.0 + pupil_aa, pf);

                    let mut p_rgb: RgbF = [
                        iris.limbus[0] as f32 * 0.36,
                        iris.limbus[1] as f32 * 0.36,
                        iris.limbus[2] as f32 * 0.42,
                    ];
                    let inner_pool =
                        sstep(-0.08, 0.72, vn) * (1.0 - sstep(0.68, 1.0, pf)) * 0.44 * glow;
                    mix_rgbf_in_place(
                        &mut p_rgb,
                        [
                            iris.deep[0] as f32 * 1.05 + 14.0,
                            iris.deep[1] as f32 * 1.05 + 18.0,
                            iris.deep[2] as f32 * 1.18 + 28.0,
                        ],
                        inner_pool,
                    );
                    let low_cres = gauss(pf - 0.68, 0.22) * sstep(0.15, 0.85, vn) * 0.28 * glow;
                    p_rgb[0] += iris.base[0] as f32 * low_cres;
                    p_rgb[1] += iris.base[1] as f32 * low_cres;
                    p_rgb[2] += iris.base[2] as f32 * low_cres;

                    let mut i_rgb = p_rgb;
                    let mut fibre = 0.0f32;
                    let mut col_bump = 0.0f32;
                    let mut lim = 0.0f32;
                    let mut fleck_a = 0.0f32;
                    let ca = if rr > 1e-5 { ia / rr } else { 1.0 };
                    let sa = if rr > 1e-5 { ib_scaled / rr } else { 0.0 };
                    let twist = prof.iris_twist * 0.3;

                    if iris_mix > 0.002 {
                        let d_in = (pf - 1.0).max(0.0);
                        let d_out = (1.0 - rn).max(0.001);
                        let tr = clamp(d_in / (d_in + d_out * 0.88), 0.0, 1.0);
                        let wob = 0.028 * (i_theta * 6.0 + tr * 4.5).sin()
                            + 0.015 * (i_theta * 13.0 - tr * 6.5).sin();
                        let th = i_theta + twist * (1.0 - tr * 0.7) + wob * (1.0 - tr * 0.45);

                        let v_grad = clamp((vn + 0.85) / 1.7, 0.0, 1.0);
                        i_rgb = [
                            iris.deep[0] as f32,
                            iris.deep[1] as f32,
                            iris.deep[2] as f32,
                        ];
                        mix_rgb_in_place(&mut i_rgb, iris.base, sstep(0.18, 0.56, v_grad));
                        mix_rgb_in_place(&mut i_rgb, iris.light, sstep(0.52, 0.88, v_grad) * 0.68);
                        mix_rgb_in_place(
                            &mut i_rgb,
                            iris.deep,
                            sstep(0.62, 0.96, rn) * (0.55 - 0.18 * v_grad),
                        );

                        let f1 = (th * 68.0 + 1.8 * (i_theta * 11.0 + tr * 6.0).sin()).sin();
                        let f2 = (th * 34.0 - 1.5 * (i_theta * 7.0 - tr * 4.8).sin()).sin();
                        let petal = (i_theta * 14.0 + 0.9 * (i_theta * 5.0 + 0.6).sin()).sin();
                        fibre = (f1 * 0.34 + f2 * 0.38 + petal * 0.28) * (0.7 + 0.38 * detail);
                        if fibre > 0.0 {
                            mix_rgb_in_place(
                                &mut i_rgb,
                                iris.light,
                                clamp(fibre * (0.34 + 0.36 * v_grad + 0.16 * tr), 0.0, 0.78),
                            );
                        } else {
                            mix_rgb_in_place(
                                &mut i_rgb,
                                iris.deep,
                                clamp(-fibre * (0.48 - 0.14 * v_grad), 0.0, 0.68),
                            );
                        }

                        let col_r =
                            0.28 + 0.036 * (i_theta * 18.0 + 1.2 * (i_theta * 6.0).sin()).sin();
                        col_bump = gauss(tr - col_r, 0.055);
                        mix_rgb_in_place(
                            &mut i_rgb,
                            iris.centre,
                            col_bump * 0.52 * (0.65 + 0.5 * v_grad) * glow,
                        );
                        mix_rgb_in_place(&mut i_rgb, iris.limbus, gauss(tr, 0.055) * 0.42);
                        let mid_ring = gauss(rn - 0.68, 0.06) * (0.35 + 0.65 * v_grad);
                        mix_rgb_in_place(&mut i_rgb, iris.light, mid_ring * 0.24 * glow);

                        let caustic_angle = clamp(sa * 0.88 + ca * 0.22, 0.0, 1.0);
                        let caustic_arc = caustic_angle.powf(1.65)
                            * gauss(rn - 0.58, 0.22)
                            * sstep(0.06, 0.42, tr);
                        let caustic_str = caustic_arc * prof.iris_caustic * glow * 0.68;
                        if caustic_str > 0.01 {
                            mix_rgb_in_place(
                                &mut i_rgb,
                                iris.glow,
                                clamp(caustic_str * 0.72, 0.0, 0.76),
                            );
                            if is_romantic {
                                i_rgb[0] = (i_rgb[0] + 24.0 * caustic_str).min(255.0);
                                i_rgb[1] = (i_rgb[1] + 14.0 * caustic_str).min(255.0);
                                i_rgb[2] = (i_rgb[2] + 10.0 * caustic_str).min(255.0);
                            }
                        }
                        let lower_rim_glow =
                            gauss(rn - 0.76, 0.034) * sa.max(0.0).powf(2.1) * glow * 0.28;
                        mix_rgb_in_place(&mut i_rgb, iris.fleck, clamp(lower_rim_glow, 0.0, 0.48));

                        let sp = ((i_theta * 23.0 + tr * 17.0).sin()
                            * (i_theta * 37.0 - tr * 13.0).sin())
                        .max(0.0)
                        .powi(8);
                        fleck_a =
                            sp * sstep(0.1, 0.75, vn) * (1.0 - sstep(0.72, 0.92, rn)) * detail;
                        if fleck_a > 0.05 {
                            mix_rgb_in_place(
                                &mut i_rgb,
                                iris.fleck,
                                clamp(fleck_a * 0.72 * glow, 0.0, 0.78),
                            );
                        }

                        let sky_band = gauss(vn + 0.42 + un * un * 0.22, 0.14)
                            * (1.0 - sstep(0.65, 0.9, rn))
                            * 0.18;
                        mix_rgb_in_place(&mut i_rgb, iris.light, sky_band);

                        if prof.iris_pulse_amp > 0.01 {
                            let pulse =
                                (pose.pulse_phase - tr * 12.0).sin() * prof.iris_pulse_amp * 0.3;
                            if pulse > 0.0 {
                                mix_rgb_in_place(&mut i_rgb, iris.fleck, pulse);
                            }
                        }

                        lim = sstep(0.79, 0.985, rn + 0.01 * (i_theta * 18.0).sin());
                        mix_rgb_in_place(
                            &mut i_rgb,
                            iris.limbus,
                            clamp(lim * 0.92 * lim_str, 0.0, 0.96),
                        );

                        if !is_romantic && prof.flush_amp > 0.02 {
                            mix_rgbf_in_place(&mut i_rgb, prof.flush_color, prof.flush_amp * 0.16);
                        }

                        let upper_velvet = 1.0 - 0.38 * sstep(0.08, -0.78, vn);
                        let bowl = (0.94 + 0.14 * v_grad) * upper_velvet;
                        let ish = clamp(bowl * lid_sh + caustic_arc * 0.14 * glow, 0.2, 1.12);
                        scale_rgb(&mut i_rgb, ish);
                    }

                    let mut c_rgb = [
                        lerp(p_rgb[0], i_rgb[0], iris_mix),
                        lerp(p_rgb[1], i_rgb[1], iris_mix),
                        lerp(p_rgb[2], i_rgb[2], iris_mix),
                    ];
                    let lim_edge = 1.0 - sstep(0.965, 1.045, rn);
                    for k in 0..3 {
                        out.rgb[k] = lerp(s_rgb[k], c_rgb[k], lim_edge);
                    }
                    let rad_a = ia * twist.cos() - ib * twist.sin();
                    let rad_b = ia * twist.sin() + ib * twist.cos();
                    out.dir_x = r_ax[0] * rad_a + d_ax[0] * rad_b;
                    out.dir_y = r_ax[1] * rad_a + d_ax[1] * rad_b;
                    out.contrast = fibre.abs() * 0.7;
                    out.lum = lum_of(out.rgb);

                    if lim_edge < 0.35 {
                        out.reg = CellRegion::Limbus;
                        out.bg_factor = 0.24;
                    } else if iris_mix < 0.35 {
                        out.reg = CellRegion::Pupil;
                        out.bg_factor = 0.0;
                    } else if lim > 0.58 {
                        out.reg = CellRegion::Limbus;
                        out.edge_mag = out.edge_mag.max(lim);
                        out.norm_x = ca;
                        out.norm_y = sa;
                        out.bg_factor = 0.20;
                    } else if fleck_a > 0.46 {
                        out.reg = CellRegion::Fleck;
                        out.lum = clamp(out.lum + 0.22, 0.0, 1.0);
                        out.bg_factor = 0.28;
                    } else if col_bump > 0.64 {
                        out.reg = CellRegion::Collarette;
                        out.lum = clamp(out.lum + 0.14, 0.0, 1.0);
                        out.bg_factor = 0.32;
                    } else {
                        out.reg = CellRegion::Iris;
                        out.bg_factor = 0.34;
                    }
                    out.fg_boost = 1.24;

                    // Heart pupil shading (StronglyInLove / manual heart mode)
                    Self::apply_heart_pupil_shading(
                        &mut out.rgb,
                        pe,
                        lid_sh,
                        config,
                        fc.heart_rgb,
                        fc.is_pixel,
                        fc.aa,
                        &mut out.reg,
                        &mut out.edge_mag,
                        &mut out.lum,
                    );
                    let _ = &mut c_rgb;
                }

                // 4. Exact `3d-best-eye/` Feminine multi-layered catchlights
                if refl > 0.04 {
                    let ccx = f[0] * fc.fem_cornea_d;
                    let ccy = fc.fem_iris_off_y + f[1] * fc.fem_cornea_d;
                    let rc = fc.fem_cornea_r;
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

                        let k3d = h2((cun + 0.13) / 0.046, (cvn + 0.39) / 0.04);
                        let companion = (1.0 - sstep(0.42, 1.02, k3d)) * 0.96;

                        let k2d = h2((cun - 0.33) / 0.064, (cvn - 0.23) / 0.052);
                        let secondary = (1.0 - sstep(0.42, 1.02, k2d)) * 1.12;

                        let k4d = h2((cun + 0.56) / 0.042, (cvn - 0.06) / 0.036);
                        let micro = (1.0 - sstep(0.4, 1.0, k4d)) * 0.52;

                        let r_ang = cvn.atan2(cun);
                        let rim_arc =
                            gauss(cd / rc - 0.74, 0.038) * gauss(r_ang - 0.88, 0.38) * 0.34;

                        let love_extra = if prof.sparkle > 0.65 {
                            let s1 = 1.0 - sstep(0.32, 1.0, h2(cun - 0.44, cvn + 0.18) / 0.046);
                            let s2 = 1.0 - sstep(0.32, 1.0, h2(cun + 0.22, cvn - 0.42) / 0.042);
                            (s1 * 0.78 + s2 * 0.65) * (prof.sparkle - 0.5)
                        } else {
                            0.0
                        };

                        let hi_tint = if secondary > 0.35 || rim_arc > 0.16 {
                            C_COOL_WHITE
                        } else {
                            C_WHITE
                        };
                        let hi = (primary
                            + primary_halo
                            + companion
                            + secondary
                            + micro
                            + rim_arc
                            + love_extra)
                            * moist;
                        if hi > 0.03 {
                            mix_rgb_in_place(&mut out.rgb, hi_tint, clamp(hi, 0.0, 0.98));
                            if hi > 0.34 {
                                out.reg = CellRegion::Catchlight;
                                out.lum = clamp(0.48 + hi * 0.55, 0.0, 1.0);
                                out.bg_factor = 0.22;
                                out.fg_boost = 1.22;
                            }
                        }
                    }
                }

                // Wet lower tear meniscus
                let pool = pose.tear_pool;
                if out.reg != CellRegion::Catchlight && d_low < 0.042 + pool * 0.06 {
                    let mut tear = gauss(d_low - 0.011, 0.010)
                        * (0.25 + 0.75 * gauss(x, 0.78))
                        * pose.moisture
                        * refl;
                    if pool > 0.05 {
                        let swell = (gauss(ap.t - 0.34, 0.18) * 1.15
                            + gauss(ap.t - 0.62, 0.16) * 0.68)
                            * pool;
                        let shimmer = 0.78 + 0.22 * (pose.time * 3.8 + x * 18.0).sin();
                        tear = tear.max(
                            (1.0 - sstep(0.0, 0.024 + swell * 0.05, d_low)) * swell * shimmer * 1.3,
                        );
                    }
                    if tear > 0.38 {
                        mix_rgb_in_place(
                            &mut out.rgb,
                            C_WHITE,
                            clamp((tear - 0.28) * 0.85, 0.0, 0.86),
                        );
                        out.reg = CellRegion::Meniscus;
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
                out.lum = lum_of(out.rgb);
            } else {
                // Exact `3d-best-eye/` Feminine smooth sculpted periorbital skin & lids
                let d_low = y - ap.lower;
                let is_upper_zone = if ap.in_range {
                    y <= ap.upper
                } else {
                    y <= ap.midline
                };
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

                let grain = (fbm2(x * 5.2 + 11.4, y * 5.2 + 6.8) - 0.5) * 0.018 * detail;
                sh = clamp(sh + grain, 0.04, 1.12);

                if sh < 0.38 {
                    out.rgb = [
                        skin.deep[0] as f32,
                        skin.deep[1] as f32,
                        skin.deep[2] as f32,
                    ];
                    mix_rgb_in_place(&mut out.rgb, skin.shadow, sh / 0.38);
                } else if sh < 0.78 {
                    out.rgb = [
                        skin.shadow[0] as f32,
                        skin.shadow[1] as f32,
                        skin.shadow[2] as f32,
                    ];
                    mix_rgb_in_place(&mut out.rgb, skin.base, (sh - 0.38) / 0.4);
                } else {
                    out.rgb = [
                        skin.base[0] as f32,
                        skin.base[1] as f32,
                        skin.base[2] as f32,
                    ];
                    mix_rgb_in_place(
                        &mut out.rgb,
                        skin.light,
                        clamp((sh - 0.78) / 0.35, 0.0, 1.0),
                    );
                }

                mix_rgb_in_place(
                    &mut out.rgb,
                    skin.blush,
                    clamp(
                        blush_amt
                            + if is_romantic {
                                (0.14 + prof.heart_blend * 0.1) * outer_sh
                            } else {
                                0.0
                            },
                        0.0,
                        0.52,
                    ),
                );
                mix_rgb_in_place(
                    &mut out.rgb,
                    skin.crease,
                    clamp(crease_amt * 0.68, 0.0, 0.85),
                );
                if prof.flush_amp > 0.02 && !is_romantic {
                    mix_rgbf_in_place(
                        &mut out.rgb,
                        prof.flush_color,
                        prof.flush_amp * (0.08 + inner_sh * 0.12),
                    );
                }

                out.reg = if crease_amt > 0.42 {
                    CellRegion::Sulcus
                } else {
                    CellRegion::Skin
                };
                out.dir_x = 1.0;
                out.dir_y = if is_upper_zone {
                    ap.upper_slope
                } else {
                    ap.lower_slope
                };
                out.bg_factor = 0.24 * frame_alpha;
                out.fg_boost = 1.06;

                // Soft feathered Feminine eyebrow (if enabled)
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
                    let hair_noise =
                        fbm2(x * 16.5 + y * slope_k * 4.2 + 3.1, y * 14.0 - x * 2.4 + 7.7);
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
                            lerp(skin.crease[0] as f32, skin.lash[0] as f32, 0.42),
                            lerp(skin.crease[1] as f32, skin.lash[1] as f32, 0.40),
                            lerp(skin.crease[2] as f32, skin.lash[2] as f32, 0.38),
                        ];
                        mix_rgbf_in_place(&mut out.rgb, b_col, b_a);
                        if b_a > 0.32 {
                            out.reg = CellRegion::Brow;
                            out.dir_x = 0.94;
                            out.dir_y = lerp(-0.32, 0.14, sstep(0.0, 0.6, bt));
                        }
                    }
                }

                // Pale lower waterline
                if ap.in_range
                    && (0.0..0.024).contains(&d_low)
                    && ap.t > 0.08
                    && ap.t < 0.94
                    && pose.lid > 0.2
                {
                    let wl = (1.0 - sstep(0.0, 0.024, d_low)) * (PI * ap.t).sin() * 0.72 * pose.lid;
                    mix_rgb_in_place(&mut out.rgb, skin.waterline, wl);
                }

                // Outer-half lower liner
                if ap.in_range && (0.01..0.055).contains(&d_low) && pose.lid > 0.15 {
                    let l_env = sstep(0.32, 0.96, ap.t) * (1.0 - sstep(0.95, 1.0, ap.t));
                    let l_line = gauss(d_low - 0.022, 0.011)
                        * l_env
                        * 0.58
                        * params.eyeliner_weight
                        * pose.lid;
                    mix_rgb_in_place(&mut out.rgb, skin.lash, clamp(l_line, 0.0, 0.78));
                    if l_line > 0.36 {
                        out.reg = CellRegion::LashLine;
                        out.dir_x = 1.0;
                        out.dir_y = ap.lower_slope;
                    }
                }

                // Closed lid seam
                let d_up = ap.upper - y;
                if ap.in_range && pose.lid <= 0.15 && d_up.abs() < 0.032 {
                    let seam = (1.0 - sstep(0.008, 0.030, d_up.abs()))
                        * (1.0 - pose.lid / 0.15)
                        * (PI * ap.t).sin();
                    mix_rgb_in_place(&mut out.rgb, skin.lash, clamp(seam * 0.88, 0.0, 0.92));
                }

                // Soft velvety falloff into background
                for k in 0..3 {
                    out.rgb[k] = lerp(fc.void_bg[k] as f32, out.rgb[k], frame_alpha);
                }
                out.lum = lum_of(out.rgb);
            }

            // Bold analytic upper tightline & upturned outer wing
            let ew = clamp(params.eyeliner_weight, 0.15, 1.6);
            let wing_max = 1.11;
            if ew > 0.16 && ap.t > 0.005 && ap.t < wing_max {
                let mut line_y = ap.upper;
                let mut line_slope = ap.upper_slope;
                let thick = if ap.in_range {
                    let med_in = sstep(0.0, 0.2, ap.t);
                    let peak_arch = 0.52
                        + 0.68 * sstep(0.18, 0.8, ap.t) * (1.0 - 0.08 * sstep(0.92, 1.0, ap.t));
                    0.05 * ew * med_in * peak_arch
                } else {
                    let wu = (ap.t - 1.0) / (wing_max - 1.0);
                    line_y = ap.upper - 0.068 * wu * wu.powf(0.22);
                    line_slope = -0.34;
                    0.052 * ew * (1.0 - wu).powf(1.42)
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
                    mix_rgb_in_place(&mut out.rgb, skin.lash, a);
                    if y < line_y - corr_thick * 0.2 && liner_a > 0.55 && liner_a < 0.92 {
                        out.rgb[0] += 18.0 * frame_alpha;
                        out.rgb[1] += 16.0 * frame_alpha;
                        out.rgb[2] += 24.0 * frame_alpha;
                    }
                    if a > 0.42 {
                        out.reg = CellRegion::LashLine;
                        out.edge_mag = out.edge_mag.max(a);
                        out.dir_x = 1.0;
                        out.dir_y = line_slope;
                        out.lum = lum_of(out.rgb);
                        out.bg_factor = 0.08;
                    }
                }
            }

            // Sharp medial inner-corner crease hook
            if ap.t > -0.035 && ap.t < 0.04 {
                let d_hook = h2((ap.t + 0.004) / 0.028, (y - ap.midline - 0.012) / 0.012);
                let h_a = (1.0 - sstep(0.35, 1.0, d_hook)) * 0.48 * frame_alpha;
                if h_a > 0.02 {
                    mix_rgb_in_place(&mut out.rgb, skin.lash, h_a);
                }
            }
        }

        // Composite AA feathered eyelashes
        let lcov = self.strand_cov[s_idx];
        let kind = self.strand_kind[s_idx];
        if lcov > 0.04 && (kind == 3 || kind == 4) {
            let a = clamp(lcov, 0.0, 1.0) * clamp(frame_alpha * 1.45, 0.0, 1.0);
            let lash_col: Rgb = if kind == 4 {
                [
                    lerp(skin.lash[0] as f32, skin.crease[0] as f32, 0.36) as u8,
                    lerp(skin.lash[1] as f32, skin.crease[1] as f32, 0.36) as u8,
                    lerp(skin.lash[2] as f32, skin.crease[2] as f32, 0.36) as u8,
                ]
            } else {
                skin.lash
            };
            mix_rgb_in_place(&mut out.rgb, lash_col, a * 0.94);
            out.is_body = true;
            out.alpha = 1.0;
            if a > 0.28 && out.reg != CellRegion::Catchlight {
                out.reg = CellRegion::Lash;
                out.dir_x = self.strand_dx[s_idx];
                out.dir_y = self.strand_dy[s_idx];
                out.lum = lum_of(out.rgb);
                out.bg_factor = 0.08;
            }
        }

        if !self.tears.is_empty() && y > -0.1 {
            self.apply_tears(x, y, out, refl);
        }
    }

    /// Entity (Gemini 4 Carbon) floating organic specimen shader with 128x128 iris LUTs.
    #[allow(clippy::too_many_arguments)]
    fn shade_entity_sample(
        &self,
        x: f32,
        y: f32,
        sub_idx: usize,
        ap: &ApertureSlice,
        pose: &EyePose,
        config: &EyeConfig,
        fc: &FrameCtx,
        out: &mut SampleOut,
    ) {
        *out = SampleOut::default();
        let prof = &pose.profile;
        let params = &fc.params;
        let iris = &fc.iris;
        let org = &fc.org;
        let f = fc.f;
        let r_ax = fc.r_ax;
        let d_ax = fc.d_ax;
        let refl = fc.refl;
        let detail = fc.detail;
        let edge_band = fc.edge_band;

        let mut rgb: RgbF = [0.0; 3];
        let mut reg = CellRegion::Void;
        let mut lum = 0.0f32;
        let mut edge_mag = 0.0f32;
        let mut dir_x = 1.0f32;
        let mut dir_y = 0.0f32;
        let mut norm_x = 0.0f32;
        let mut norm_y = 0.0f32;
        let mut contrast = 0.0f32;
        let mut bg_factor = 0.0f32;
        let mut fg_boost = 1.0f32;
        let mut is_body = false;
        let mut alpha = 0.0f32;

        let in_eye = ap.in_range && pose.lid > 0.025 && y > ap.upper && y < ap.lower;

        if in_eye {
            is_body = true;
            alpha = 1.0;
            let d_up = y - ap.upper;
            let d_low = ap.lower - y;
            let d_edge = d_up.min(d_low);

            let nx = clamp(x / 1.18, -0.98, 0.98);
            let ny = clamp(y / 1.02, -0.98, 0.98);
            let nz = (1.0 - nx * nx * 0.68 - ny * ny * 0.58).max(0.08).sqrt();
            let diff = (nx * LIGHT_MASC[0] + ny * LIGHT_MASC[1] + nz * LIGHT_MASC[2]).max(0.0);

            let mut sh = 0.56 + 0.38 * diff;
            sh -= 0.58 * (-d_up / 0.18).exp();
            sh -= 0.28 * (-d_low / 0.11).exp();
            sh -= 0.36 * sstep(0.58, 1.16, x.abs());
            sh += 0.06 * gauss(y - 0.18, 0.28);

            rgb = [
                org.sclera[0] as f32,
                org.sclera[1] as f32,
                org.sclera[2] as f32,
            ];
            scale_rgb(&mut rgb, clamp(sh, 0.14, 0.94));
            mix_rgb_in_place(
                &mut rgb,
                org.sclera_shadow,
                clamp((0.85 - sh) * 0.68, 0.0, 0.72),
            );
            let corner_t = sstep(0.58, 1.12, x.abs()) * (0.36 + prof.vein_flush * 0.35);
            mix_rgb_in_place(&mut rgb, org.sulcus, clamp(corner_t * 0.6, 0.0, 0.65));
            mix_rgb_in_place(
                &mut rgb,
                org.vein,
                clamp(corner_t * 0.35 + prof.vein_flush * 0.18, 0.0, 0.52),
            );
            if prof.sclera_flush > 0.005 {
                mix_rgbf_in_place(
                    &mut rgb,
                    prof.flush_color,
                    prof.sclera_flush * (0.2 + corner_t * 0.3),
                );
            }
            reg = CellRegion::Sclera;
            bg_factor = 0.24;
            fg_boost = 1.08;
            lum = lum_of(rgb);

            if d_edge < edge_band * 0.9 {
                edge_mag = 1.0 - d_edge / (edge_band * 0.9);
                let slope = if d_up < d_low {
                    ap.upper_slope
                } else {
                    ap.lower_slope
                };
                let nl = h2(slope, 1.0);
                norm_x = if d_up < d_low { slope } else { -slope } / nl;
                norm_y = if d_up < d_low { -1.0 } else { 1.0 } / nl;
            }

            let vcov = self.vein_cov[sub_idx];
            if vcov > 0.18 && prof.vein_flush > 0.01 {
                let va = clamp(
                    (vcov - 0.12) * (0.28 + prof.vein_flush * 0.72) * params.capillaries,
                    0.0,
                    0.92,
                );
                mix_rgb_in_place(&mut rgb, org.vein, va * 0.58);
                if prof.sclera_flush > 0.05 {
                    mix_rgbf_in_place(&mut rgb, prof.flush_color, prof.sclera_flush * va * 0.24);
                }
                if va > 0.30 {
                    reg = CellRegion::Vein;
                    dir_x = self.vein_dx[sub_idx];
                    dir_y = self.vein_dy[sub_idx];
                    contrast = va;
                    lum = clamp(lum * 0.72 + 0.14, 0.18, 0.78);
                    fg_boost = 1.12;
                }
            }

            // Biological iris
            let iris_r = IRIS_R_ENTITY * params.iris_size;
            let fz = f[2].max(0.24);
            let z = (IRIS_D_ENTITY - f[0] * x - f[1] * y) / fz;
            let px = x - f[0] * IRIS_D_ENTITY;
            let py = y - f[1] * IRIS_D_ENTITY;
            let pz = z - f[2] * IRIS_D_ENTITY;
            let ia = px * r_ax[0] + py * r_ax[1] + pz * r_ax[2];
            let ib = (px * d_ax[0] + py * d_ax[1] + pz * d_ax[2]) / params.iris_oval;
            let rr = h2(ia, ib);
            let rn = rr / iris_r;

            if (0.98..1.16).contains(&rn) {
                scale_rgb(&mut rgb, 1.0 - 0.34 * gauss(rn - 1.03, 0.055));
            }
            if rn < 1.045 {
                let s_rgb = rgb;
                let i_theta = ib.atan2(ia);
                let un = ia / iris_r;
                let vn = ib / iris_r;
                let pe = evaluate_pupil(
                    un,
                    vn,
                    i_theta,
                    pose.pupil,
                    prof,
                    pose.time,
                    AnatomyId::Entity,
                    params.pupil_shape,
                    config,
                );
                let pf = pe.field;
                let lid_sh = clamp(
                    1.0 - 0.56 * (-d_up / 0.18).exp() - 0.16 * (-d_low / 0.08).exp(),
                    0.22,
                    1.0,
                );

                if pf < 1.0 {
                    rgb = [C_PUPIL[0] as f32, C_PUPIL[1] as f32, C_PUPIL[2] as f32];
                    let tap = gauss(
                        h2(
                            un - (0.06 - pose.yaw * 0.25),
                            vn - (0.14 - pose.pitch * 0.25),
                        ),
                        0.36,
                    ) * prof.tapetum_amp
                        * lid_sh;
                    let tap_rim = gauss(pf - 0.82, 0.16) * prof.tapetum_amp * 0.42 * lid_sh;
                    mix_rgbf_in_place(
                        &mut rgb,
                        prof.tapetum_color,
                        clamp((tap + tap_rim) * 0.62, 0.0, 0.72),
                    );
                    if pf > 0.86 {
                        let rk = (pf - 0.86) / 0.14;
                        mix_rgb_in_place(&mut rgb, C_RUFF, rk * 0.55);
                        mix_rgb_in_place(&mut rgb, iris.centre, rk * 0.22 * lid_sh);
                        reg = CellRegion::PupilRim;
                        edge_mag = edge_mag.max(rk * 0.78);
                        norm_x = -i_theta.cos();
                        norm_y = -i_theta.sin();
                        lum = clamp(0.14 + rk * 0.34 * lid_sh, 0.08, 0.56);
                    } else {
                        reg = CellRegion::Pupil;
                        lum = clamp((tap + tap_rim) * 0.58, 0.0, 0.45);
                    }
                    bg_factor = 0.0;
                    fg_boost = 1.15;
                } else {
                    let d_in = pf - 1.0;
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

                    rgb = [
                        iris.centre[0] as f32,
                        iris.centre[1] as f32,
                        iris.centre[2] as f32,
                    ];
                    mix_rgb_in_place(&mut rgb, iris.base, sstep(0.08, 0.56, tr));
                    mix_rgb_in_place(&mut rgb, iris.deep, sstep(0.68, 1.0, tr) * 0.58);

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
                        mix_rgb_in_place(
                            &mut rgb,
                            iris.light,
                            clamp((fibre + pulse * 0.45) * (0.48 + 0.42 * tr), 0.0, 0.92),
                        );
                    } else {
                        mix_rgb_in_place(
                            &mut rgb,
                            iris.deep,
                            clamp(-(fibre + pulse * 0.45) * 0.72, 0.0, 0.85),
                        );
                    }
                    let spoke = (i_theta * 8.0 + 2.0 * (i_theta * 3.0 + 0.9).sin() + twist).sin();
                    if spoke > 0.42 {
                        mix_rgb_in_place(&mut rgb, iris.light, (spoke - 0.42) * 0.62 * tr);
                    }
                    let col_r = 0.38
                        + 0.048 * (i_theta * 19.0 + 1.7 * (i_theta * 6.0).sin()).sin()
                        + 0.02 * (i_theta * 43.0).sin();
                    let d_col = tr - col_r;
                    let col_bump = gauss(d_col, 0.042);
                    let lit_side = 0.58 + 0.42 * clamp(-(ca + sa) * 0.72, -1.0, 1.0);
                    mix_rgb_in_place(&mut rgb, iris.light, col_bump * 0.52 * lit_side);
                    mix_rgb_in_place(&mut rgb, iris.deep, gauss(d_col - 0.072, 0.046) * 0.56);
                    if tr < col_r {
                        mix_rgb_in_place(
                            &mut rgb,
                            iris.centre,
                            0.38 * (1.0 - tr / col_r.max(0.06)),
                        );
                    }
                    mix_rgb_in_place(&mut rgb, iris.deep, gauss(tr, 0.065) * 0.68);

                    let mut furrow = 0.0f32;
                    for ring in [0.64, 0.77, 0.88] {
                        furrow += gauss(
                            tr - ring - 0.014 * (i_theta * 11.0 + ring * 19.0).sin(),
                            0.015,
                        ) * (0.32 + 0.68 * (i_theta * 5.0 + ring * 9.0).sin().max(0.0));
                    }
                    mix_rgb_in_place(&mut rgb, iris.deep, clamp(furrow, 0.0, 1.0) * 0.48 * detail);
                    mix_rgb_in_place(&mut rgb, iris.crypt, crypt_a * 0.92 * detail);
                    mix_rgb_in_place(&mut rgb, iris.fleck, fleck_a * 0.90 * detail);
                    mix_rgbf_in_place(
                        &mut rgb,
                        prof.flush_color,
                        prof.flush_amp * (0.28 + 0.24 * fibre.max(0.0) + 0.22 * pulse.max(0.0)),
                    );

                    let caustic_dir = clamp(ca * 0.65 + sa * 0.76, 0.0, 1.0);
                    let caustic = caustic_dir.powf(2.2)
                        * gauss(tr - 0.54, 0.34)
                        * prof.iris_caustic
                        * params.iris_glow
                        * 0.56;
                    if caustic > 0.01 {
                        rgb[0] +=
                            (iris.fleck[0] as f32 * 0.72 + prof.flush_color[0] * 0.28) * caustic;
                        rgb[1] +=
                            (iris.fleck[1] as f32 * 0.72 + prof.flush_color[1] * 0.28) * caustic;
                        rgb[2] +=
                            (iris.fleck[2] as f32 * 0.72 + prof.flush_color[2] * 0.28) * caustic;
                    }
                    let lim = sstep(0.84, 0.995, rn + 0.018 * (i_theta * 15.0 + 2.0).sin());
                    mix_rgb_in_place(&mut rgb, iris.limbus, lim * 0.92);
                    scale_rgb(
                        &mut rgb,
                        (0.98 + 0.2 * clamp(-(ca + sa) * 0.65, -1.0, 1.0)) * lid_sh,
                    );

                    let rad_a = ia * twist.cos() - ib * twist.sin();
                    let rad_b = ia * twist.sin() + ib * twist.cos();
                    dir_x = r_ax[0] * rad_a + d_ax[0] * rad_b;
                    dir_y = r_ax[1] * rad_a + d_ax[1] * rad_b;
                    contrast = fibre.abs() * 0.68 + pulse.max(0.0) * 0.32;
                    lum = lum_of(rgb);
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
                        bg_factor = 0.14;
                    } else if fleck_a > 0.48 {
                        reg = CellRegion::Fleck;
                        lum = clamp(lum + 0.24, 0.0, 1.0);
                        bg_factor = 0.28;
                    } else if col_bump > 0.66 {
                        reg = CellRegion::Collarette;
                        lum = clamp(lum + 0.14, 0.0, 1.0);
                        bg_factor = 0.32;
                    } else {
                        reg = CellRegion::Iris;
                        bg_factor = 0.34;
                    }
                    fg_boost = 1.28;
                }

                Self::apply_heart_pupil_shading(
                    &mut rgb,
                    pe,
                    lid_sh,
                    config,
                    fc.heart_rgb,
                    fc.is_pixel,
                    fc.aa,
                    &mut reg,
                    &mut edge_mag,
                    &mut lum,
                );

                if rn > 0.985 {
                    let edge = 1.0 - sstep(0.985, 1.045, rn);
                    for k in 0..3 {
                        rgb[k] = lerp(s_rgb[k], rgb[k], edge);
                    }
                    if edge < 0.42 {
                        reg = CellRegion::Limbus;
                        bg_factor = 0.24;
                    }
                }
            }

            // Iconic Entity corneal window catchlight with mullion
            let ccx = f[0] * 0.46;
            let ccy = f[1] * 0.46;
            let rc = 0.64;
            let cdx = x - ccx;
            let cdy = y - ccy;
            let cd = h2(cdx, cdy);
            if cd < rc {
                let cz = (rc * rc - cd * cd).sqrt();
                let w = 1.0 - sstep(0.76, 0.98, cd / rc);
                let cnx = cdx / rc;
                let cny = cdy / rc;
                let cnz = cz / rc;
                let moist = (0.78 + pose.moisture * 0.3) * refl;
                let spec_dot =
                    (cnx * HALF_MASC[0] + cny * HALF_MASC[1] + cnz * HALF_MASC[2]).max(0.0);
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
                if pin > 0.08 {
                    mix_rgb_in_place(&mut rgb, C_FILL, clamp(pin * 0.72, 0.0, 0.68));
                }
                let hi = (core + halo + win + pin * 0.72) * moist;
                if hi > 0.05 {
                    mix_rgb_in_place(
                        &mut rgb,
                        if prof.sparkle > 0.3 {
                            C_WARM_WHITE
                        } else {
                            C_WHITE
                        },
                        clamp(hi, 0.0, 0.98),
                    );
                    if hi > 0.32 {
                        reg = CellRegion::Catchlight;
                        lum = clamp(0.38 + hi * 0.7, 0.0, 1.0);
                        bg_factor = 0.14;
                        fg_boost = 1.18;
                    }
                }
            }

            if reg != CellRegion::Catchlight && d_low < 0.045 + pose.tear_pool * 0.06 {
                let tear = gauss(d_low - 0.012, 0.011)
                    * (0.22 + 0.78 * gauss(x + 0.04, 0.76))
                    * pose.moisture
                    * refl;
                if tear > 0.36 {
                    mix_rgb_in_place(&mut rgb, C_WHITE, clamp((tear - 0.28) * 0.88, 0.0, 0.88));
                    reg = CellRegion::Meniscus;
                    lum = clamp(tear * 0.68, 0.26, 0.94);
                    bg_factor = 0.24;
                }
            }
        } else {
            // Entity muscular mantle + void
            let rad = h2(x, y);
            let theta = y.atan2(x);
            let outer_r = if rad < 2.35 {
                self.sample_mantle_r(theta)
            } else {
                1.0
            };
            let u_body = rad / outer_r;

            if u_body > 1.015 {
                let scov = self.strand_cov[sub_idx];
                if scov > 0.1 {
                    let is_cil = self.strand_kind[sub_idx] == 1;
                    let a = clamp(scov, 0.0, 1.0);
                    let fade = clamp(1.0 - (u_body - 1.0) * 1.15, 0.22, 1.0);
                    rgb = [
                        org.cilia[0] as f32,
                        org.cilia[1] as f32,
                        org.cilia[2] as f32,
                    ];
                    mix_rgb_in_place(&mut rgb, org.ridge, 0.26);
                    mix_rgbf_in_place(
                        &mut rgb,
                        prof.flush_color,
                        prof.flush_amp * if is_cil { 0.42 } else { 0.3 },
                    );
                    scale_rgb(
                        &mut rgb,
                        (0.48 + 0.78 * a) * fade * if is_cil { 1.02 } else { 0.92 },
                    );
                    reg = if is_cil {
                        CellRegion::Cilia
                    } else {
                        CellRegion::Filament
                    };
                    lum = clamp(a * fade * if is_cil { 0.78 } else { 0.62 }, 0.12, 0.92);
                    dir_x = self.strand_dx[sub_idx];
                    dir_y = self.strand_dy[sub_idx];
                    fg_boost = 1.05;
                    alpha = clamp(a * fade, 0.0, 1.0);
                } else {
                    let sp = self.spore_cov[sub_idx];
                    if sp > 0.16 {
                        let sv = (0.42 + sp * 0.58) * 0.72;
                        let fw = prof.flush_amp * 0.35 + 0.12;
                        rgb = [
                            lerp(org.cilia[0] as f32, prof.flush_color[0], fw) * sv,
                            lerp(org.cilia[1] as f32, prof.flush_color[1], fw) * sv,
                            lerp(org.cilia[2] as f32, prof.flush_color[2], fw) * sv,
                        ];
                        reg = CellRegion::Spore;
                        lum = sp * 0.62;
                        alpha = sp * 0.58;
                    }
                }
            } else {
                let edge_alpha = 1.0 - sstep(0.93, 1.025, u_body);
                if edge_alpha > 0.01 {
                    is_body = true;
                    alpha = edge_alpha;
                    let in_ap_x = ap.in_range;
                    let is_upper_hood = in_ap_x && y <= ap.upper && y >= ap.upper_crease;
                    let is_lower_hood = in_ap_x && y >= ap.lower && y <= ap.lower_crease;
                    let ca = theta.cos();
                    let sa = theta.sin();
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
                    let pleat_amp = (0.14 + tension * 0.24)
                        * pleat_mask
                        * clamp(detail, 0.4, 1.5)
                        * params.mantle_pleats;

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
                    let nl = (nx * nx + ny * ny + nz * nz).sqrt().max(1e-5);
                    nx /= nl;
                    ny /= nl;
                    nz /= nl;

                    let key =
                        (nx * LIGHT_MASC[0] + ny * LIGHT_MASC[1] + nz * LIGHT_MASC[2]).max(0.0);
                    let rim = (1.0 - nz).max(0.0).powf(1.8)
                        * (0.38
                            + 0.62
                                * (nx * RIM_MASC[0] + ny * RIM_MASC[1] + nz * RIM_MASC[2])
                                    .max(0.0));
                    let sd = (nx * HALF_MASC[0] + ny * HALF_MASC[1] + nz * HALF_MASC[2]).max(0.0);
                    let spec = sd.powi(12) * (0.24 + pose.moisture * 0.14) * refl;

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
                            h2((x - f[0] * 0.46) / 0.62, (p - 0.52 - f[1] * 0.3) / 0.62),
                            1.0,
                        );
                        sh += hood_mask
                            * (-0.08 + 0.18 * (PI * p).sin() - 0.2 * p * p * p + 0.14 * bulge);
                    } else if is_lower_hood {
                        let p = clamp(
                            (y - ap.lower) / (ap.lower_crease - ap.lower).max(0.03),
                            0.0,
                            1.0,
                        );
                        hood_mask = clamp(ap.sl * 1.9, 0.0, 1.0);
                        sh +=
                            hood_mask * (0.14 * (PI * clamp(p * 1.12, 0.0, 1.0)).sin() - 0.12 * p);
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
                        rgb = [org.deep[0] as f32, org.deep[1] as f32, org.deep[2] as f32];
                        mix_rgb_in_place(&mut rgb, org.shadow, sh / 0.42);
                    } else if sh < 0.78 {
                        rgb = [
                            org.shadow[0] as f32,
                            org.shadow[1] as f32,
                            org.shadow[2] as f32,
                        ];
                        mix_rgb_in_place(&mut rgb, org.base, (sh - 0.42) / 0.36);
                    } else {
                        rgb = [org.base[0] as f32, org.base[1] as f32, org.base[2] as f32];
                        mix_rgb_in_place(&mut rgb, org.light, clamp((sh - 0.78) / 0.36, 0.0, 1.0));
                    }

                    let chroma_wave = fbm2(x * 3.1 - pose.time * 0.12, y * 3.1 + pose.time * 0.08);
                    if chroma_wave > 0.48 {
                        let cm = (chroma_wave - 0.48) * 1.65;
                        mix_rgb_in_place(&mut rgb, org.chroma, clamp(cm * 0.48, 0.0, 0.55));
                        mix_rgbf_in_place(
                            &mut rgb,
                            prof.flush_color,
                            clamp(cm * prof.flush_amp * 0.62, 0.0, 0.68),
                        );
                    }
                    mix_rgbf_in_place(
                        &mut rgb,
                        prof.flush_color,
                        prof.flush_amp * (0.14 + outer_crest * 0.18 + hood_mask * 0.12),
                    );
                    mix_rgb_in_place(
                        &mut rgb,
                        org.sulcus,
                        clamp(
                            mid_sulcus * 0.48 + crease_groove * 0.62 + cleft * 0.72,
                            0.0,
                            0.85,
                        ),
                    );

                    let mut pap_hit = 0.0f32;
                    if (0.6..0.96).contains(&u_body) {
                        for k in 0..self.tables.papillae.len() {
                            let dx = x - self.papilla_x[k];
                            let dy = y - self.papilla_y[k];
                            let pr = self.tables.papillae[k].r;
                            if dx.abs() > pr * 1.4 || dy.abs() > pr * 1.4 {
                                continue;
                            }
                            let pd = h2(dx, dy) / pr;
                            if pd < 1.2 {
                                pap_hit = pap_hit.max(
                                    (1.0 - sstep(0.2, 1.15, pd)) * self.tables.papillae[k].bright,
                                );
                            }
                        }
                    }
                    if pap_hit > 0.08 {
                        mix_rgb_in_place(&mut rgb, org.ridge, pap_hit * 0.62);
                        mix_rgbf_in_place(
                            &mut rgb,
                            prof.flush_color,
                            pap_hit * prof.flush_amp * 0.42,
                        );
                    }
                    if spec > 0.05 {
                        mix_rgb_in_place(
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
                        mix_rgb_in_place(&mut rgb, org.ridge, clamp((rim - 0.18) * 0.55, 0.0, 0.5));
                    }

                    let mut is_margin = false;
                    if in_ap_x {
                        let on_up = d_up >= -0.008 && d_up < edge_band * 1.45;
                        let on_low = d_low >= -0.008 && d_low < edge_band * 1.45;
                        if on_up || on_low {
                            let d = if on_up { d_up.max(0.0) } else { d_low.max(0.0) };
                            let s_val = if on_up { ap.su } else { ap.sl };
                            mix_rgb_in_place(
                                &mut rgb,
                                org.deep,
                                gauss(d - 0.008, 0.024) * clamp(s_val * 2.6, 0.22, 1.0) * 0.78,
                            );
                            mix_rgb_in_place(
                                &mut rgb,
                                org.ridge,
                                gauss(d - 0.038, 0.018) * s_val * 0.45,
                            );
                            if d < edge_band * 0.95 {
                                is_margin = true;
                                edge_mag = edge_mag.max(1.0 - d / (edge_band * 0.95));
                                let slope = if on_up {
                                    ap.upper_slope
                                } else {
                                    ap.lower_slope
                                };
                                let sl_len = h2(slope, 1.0);
                                norm_x = if on_up { slope } else { -slope } / sl_len;
                                norm_y = if on_up { -1.0 } else { 1.0 } / sl_len;
                            }
                        }
                    }

                    let rim_band = (fc.cell_world_y * 0.85).max(0.024);
                    let d_out_rim = (outer_r - rad).abs();
                    if d_out_rim < rim_band {
                        edge_mag = edge_mag.max(clamp(1.0 - d_out_rim / rim_band, 0.0, 1.0));
                        norm_x = ca;
                        norm_y = sa;
                    }

                    scale_rgb(&mut rgb, 0.55 + 0.45 * edge_alpha);
                    lum = lum_of(rgb);
                    contrast = pleat.abs() * pleat_mask * 0.85;
                    dir_x = ca;
                    dir_y = sa;
                    bg_factor = 0.2 * edge_alpha;
                    fg_boost = 1.12;
                    if is_margin {
                        reg = CellRegion::LidMargin;
                    } else if pap_hit > 0.68 || spec > 0.42 {
                        reg = CellRegion::MantleRidge;
                        lum = clamp(lum + 0.08, 0.0, 0.9);
                        bg_factor = 0.24 * edge_alpha;
                    } else if crease_groove > 0.42 || cleft > 0.52 || mid_sulcus > 0.72 {
                        reg = CellRegion::Sulcus;
                        dir_x = -sa;
                        dir_y = ca;
                        bg_factor = 0.14 * edge_alpha;
                    } else if hood_mask > 0.2 {
                        reg = CellRegion::Lid;
                        dir_x = -sa;
                        dir_y = ca;
                    } else {
                        reg = CellRegion::Mantle;
                    }

                    let scov = self.strand_cov[sub_idx];
                    if scov > 0.24 && u_body > 0.72 {
                        let k = clamp((scov - 0.24) * 1.1, 0.0, 1.0);
                        mix_rgb_in_place(&mut rgb, org.cilia, k * 0.78);
                        mix_rgb_in_place(&mut rgb, org.ridge, k * 0.2);
                        if scov > 0.38 {
                            reg = CellRegion::Cilia;
                            dir_x = self.strand_dx[sub_idx];
                            dir_y = self.strand_dy[sub_idx];
                            lum = clamp(lum + 0.22 * k, 0.25, 0.96);
                        }
                    }
                }
            }
        }

        if is_body {
            scale_rgb(&mut rgb, pose.exposure);
            lum = clamp(lum * pose.exposure, 0.0, 1.0);
        }
        out.rgb = rgb;
        out.reg = reg;
        out.lum = lum;
        out.edge_mag = edge_mag;
        out.dir_x = dir_x;
        out.dir_y = dir_y;
        out.norm_x = norm_x;
        out.norm_y = norm_y;
        out.contrast = contrast;
        out.bg_factor = bg_factor;
        out.fg_boost = fg_boost;
        out.is_body = is_body;
        out.alpha = alpha;

        if !self.tears.is_empty() && y > -0.1 {
            self.apply_tears(x, y, out, refl);
        }
    }

    #[inline(always)]
    fn apply_tears(&self, x: f32, y: f32, out: &mut SampleOut, refl: f32) {
        for td in &self.tears {
            // Subtle wet shimmering trail from lower lid down to the falling drop
            if td.detached && y >= td.ay && y <= td.cy {
                let t = clamp((y - td.ay) / (td.cy - td.ay).max(0.02), 0.0, 1.0);
                let tx = lerp(td.ax, td.cx, t);
                let dx = (x - tx).abs();
                if dx < 0.022 {
                    let ta = (1.0 - sstep(0.004, 0.020, dx)) * t * td.alpha * 0.48 * refl;
                    out.rgb[0] = lerp(out.rgb[0], 224.0, ta);
                    out.rgb[1] = lerp(out.rgb[1], 240.0, ta);
                    out.rgb[2] = lerp(out.rgb[2], 254.0, ta);
                    out.alpha = out.alpha.max(ta * 0.85);
                    if out.reg == CellRegion::Void && ta > 0.1 {
                        out.reg = CellRegion::Tear;
                        out.lum = out.lum.max(ta * 1.2);
                    }
                }
            }
            let dx = x - td.cx;
            let dy = y - td.cy;
            if dx.abs() > td.rx * 1.5 || dy.abs() > td.ry * 1.5 {
                continue;
            }
            let ny = dy / td.ry.max(0.01);
            let taper = clamp(1.0 + ny * 0.42, 0.28, 1.22);
            let dd = h2(dx / (td.rx * taper).max(0.01), ny);
            if dd < 1.12 {
                let body = (1.0 - sstep(0.55, 1.1, dd)) * td.alpha;
                let bot_rim = gauss(dd - 0.94, 0.14) * ny.max(0.0) * td.alpha * 0.26;
                scale_rgb(&mut out.rgb, 1.0 - bot_rim * 0.35);
                out.rgb[0] = lerp(out.rgb[0], 210.0, body * 0.38);
                out.rgb[1] = lerp(out.rgb[1], 234.0, body * 0.44);
                out.rgb[2] = lerp(out.rgb[2], 252.0, body * 0.52);
                let spec = gauss(
                    h2(
                        (dx + td.rx * 0.28) / (td.rx * 0.32),
                        (dy + td.ry * 0.10) / (td.ry * 0.28),
                    ),
                    1.0,
                ) * td.alpha
                    * refl;
                let bounce = gauss(dd - 0.62, 0.24) * (ny + 0.15).max(0.0) * td.alpha * 0.62 * refl;
                mix_rgb_in_place(
                    &mut out.rgb,
                    C_WHITE,
                    clamp(spec * 0.98 + bounce, 0.0, 0.99),
                );
                out.is_body = true;
                out.alpha = out.alpha.max(clamp(body * 0.9 + spec, 0.0, 1.0));
                out.reg = CellRegion::Tear;
                out.lum = clamp(0.32 + body * 0.35 + spec * 0.65 + bounce * 0.3, 0.18, 0.98);
                out.bg_factor = 0.26;
                out.fg_boost = 1.22;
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
        let cols = cols.max(12);
        let rows = rows.max(6);
        let is_pixel = config.render_mode == RenderModeId::Pixel;
        self.last_is_pixel = is_pixel;
        self.view_w = view.w;
        self.view_h = view.h;
        self.ensure_ascii(cols, rows);

        let params = *config.active_params();
        match config.anatomy {
            AnatomyId::Masculine => {
                // Exact `second-best-eye/` framing
                let show_brow = params.brow_visible && params.brow_strength > 0.02;
                self.scale =
                    (view.w / 4.28).min(view.h / if show_brow { 2.72 } else { 2.38 }) * view.zoom;
                self.cx = view.w * 0.5 + pose.tremor_x * self.scale * 0.4;
                self.cy = view.h * if show_brow { 0.54 } else { 0.505 }
                    + pose.tremor_y * self.scale * 0.4
                    + pose.breath * 2.0;
            }
            AnatomyId::Feminine => {
                // Exact `3d-best-eye/` framing
                self.scale = (view.w / 3.72).min(view.h / 2.38) * view.zoom;
                self.cx = view.w * 0.5
                    + pose.tremor_x * self.scale * 0.45
                    + (pose.time * 0.37).sin() * 2.2 * 0.45;
                self.cy = view.h * 0.5
                    + self.scale * 0.08
                    + pose.tremor_y * self.scale * 0.45
                    + pose.breath * 3.6 * 0.45;
            }
            AnatomyId::Entity => {
                self.scale = (view.w / 4.25).min(view.h / 2.68) * view.zoom;
                self.cx = view.w * 0.5
                    + pose.tremor_x * self.scale * 0.45
                    + (pose.time * 0.37).sin() * 2.4;
                self.cy = view.h * 0.5 + pose.tremor_y * self.scale * 0.45 + pose.breath * 4.2;
            }
        }
        self.inv_scale = 1.0 / self.scale.max(1.0);
        self.ox = (view.w - cols as f32 * view.cell_w) * 0.5;
        self.oy = (view.h - rows as f32 * view.cell_h) * 0.5;

        let (pw, ph, ox, oy, step_x, step_y) = if is_pixel {
            if config.pixel_mode == PixelSubMode::Hd {
                let target_w = clamp(view.w * 0.48 * config.density, 180.0, 560.0).round() as usize;
                let target_h = clamp(target_w as f32 * (view.h / view.w.max(1.0)), 100.0, 360.0)
                    .round() as usize;
                let sx = view.w / target_w as f32;
                let sy = view.h / target_h as f32;
                (target_w, target_h, 0.0, 0.0, sx, sy)
            } else {
                (
                    cols,
                    rows * 2,
                    self.ox,
                    self.oy,
                    view.cell_w,
                    view.cell_h * 0.5,
                )
            }
        } else {
            (cols, rows, self.ox, self.oy, view.cell_w, view.cell_h)
        };

        self.pix_ox = ox;
        self.pix_oy = oy;
        self.pix_step_x = step_x;
        self.pix_step_y = step_y;
        if is_pixel {
            self.ensure_pixel(pw, ph);
        }
        self.ensure_overlay(pw, ph);

        let (void_bg, halo_bg) =
            resolve_backdrop_rgb(config.color_mode, config.backdrop, &config.custom_bg);
        let skin = resolve_skin_palette(
            config.skin,
            config.skin_hue,
            config.skin_brightness,
            config.skin_saturation,
            config.skin_temperature,
            config.lash_color,
        );
        let iris = iris_palette(config.iris);
        let org = organism_palette(config.organism);
        let heart_rgb = parse_hex_rgb(&config.heart_color, [255, 86, 146]);

        let f = [
            pose.yaw.sin() * pose.pitch.cos(),
            pose.pitch.sin(),
            pose.yaw.cos() * pose.pitch.cos(),
        ];
        let r_ax = [pose.yaw.cos(), 0.0, -pose.yaw.sin()];
        let d_ax = [
            f[1] * r_ax[2] - f[2] * r_ax[1],
            f[2] * r_ax[0] - f[0] * r_ax[2],
            f[0] * r_ax[1] - f[1] * r_ax[0],
        ];
        let rig = if config.anatomy == AnatomyId::Masculine {
            Some(build_masculine_rig(&params, pose))
        } else {
            None
        };
        let cw_x = step_x * self.inv_scale;
        let cw_y = step_y * self.inv_scale;
        let aa = if is_pixel {
            if config.pixel_smoothing {
                cw_x.max(cw_y) * 1.05
            } else {
                0.001
            }
        } else {
            0.004
        };
        let fem_iris_r = 0.50 * params.iris_size;
        let fc = FrameCtx {
            anatomy: config.anatomy,
            is_pixel,
            params,
            rig,
            iris,
            org,
            skin,
            void_bg,
            halo_bg,
            heart_rgb,
            f,
            r_ax,
            d_ax,
            step_x,
            step_y,
            cell_world_y: cw_y,
            aa,
            edge_band: (cw_x.max(cw_y) * 1.15).max(0.028),
            refl: clamp(config.reflections, 0.0, 2.0),
            detail: clamp(config.detail, 0.25, 1.8),
            fem_iris_r,
            fem_iris_aspect_y: params.iris_oval,
            fem_iris_d: 0.94,
            fem_iris_off_y: -0.032,
            fem_cornea_r: fem_iris_r * 1.08,
            fem_cornea_d: 0.54,
            masc_iris_r: rig.map(|r| r.iris_r).unwrap_or(0.46),
            masc_iris_oval: rig.map(|r| r.iris_oval).unwrap_or(1.01),
            masc_iris_y_off: -0.105,
        };

        self.rasterise(ox, oy, pose, config, &fc);

        for c in 0..pw {
            let x = (ox + (c as f32 + 0.5) * step_x - self.cx) * self.inv_scale;
            self.col_x[c] = x;
            self.col_ap[c] = match config.anatomy {
                AnatomyId::Masculine => masculine_aperture_at(x, fc.rig.as_ref().unwrap(), pose),
                AnatomyId::Feminine => feminine_aperture_at(x, pose, &fc.params),
                AnatomyId::Entity => entity_aperture_at(x, pose, &fc.params),
            };
        }

        let mut out = SampleOut::default();

        if is_pixel {
            for r in 0..ph {
                let sy = oy + (r as f32 + 0.5) * step_y;
                let y = (sy - self.cy) * self.inv_scale;
                let row_off = r * pw;
                for c in 0..pw {
                    let si = row_off + c;
                    let sx = ox + (c as f32 + 0.5) * step_x;
                    let x = self.col_x[c];
                    let ap = self.col_ap[c];
                    match fc.anatomy {
                        AnatomyId::Masculine => {
                            self.shade_masculine_sample(x, y, si, &ap, pose, config, &fc, &mut out)
                        }
                        AnatomyId::Feminine => {
                            self.shade_feminine_sample(x, y, si, &ap, pose, config, &fc, &mut out)
                        }
                        AnatomyId::Entity => {
                            self.shade_entity_sample(x, y, si, &ap, pose, config, &fc, &mut out)
                        }
                    }
                    let o = si * 4;
                    self.pixel_reg[si] = out.reg as u8;
                    let bg = self.backdrop_at(sx, sy, &fc);
                    if out.reg == CellRegion::Void || out.alpha <= 0.005 {
                        self.pixel_rgba[o] = bg[0] as u8;
                        self.pixel_rgba[o + 1] = bg[1] as u8;
                        self.pixel_rgba[o + 2] = bg[2] as u8;
                        self.pixel_rgba[o + 3] = 255;
                        continue;
                    }
                    let a = clamp(out.alpha, 0.0, 1.0);
                    let unpre = if fc.anatomy == AnatomyId::Masculine
                        && out.is_body
                        && out.reg != CellRegion::Tear
                        && a > 0.04
                        && a < 0.99
                    {
                        1.0 / a.powf(0.92)
                    } else {
                        1.0
                    };
                    let graded = apply_color_grade(
                        [out.rgb[0] * unpre, out.rgb[1] * unpre, out.rgb[2] * unpre],
                        config.brightness,
                        config.contrast,
                        config.saturation,
                    );
                    let mapped = transform_color(graded, config.color_mode, out.reg, c, r, false);
                    let fr = lerp(bg[0], mapped[0] as f32, a);
                    let fg = lerp(bg[1], mapped[1] as f32, a);
                    let fb = lerp(bg[2], mapped[2] as f32, a);
                    let d = if config.pixel_dither {
                        (bayer4(c, r) - 0.5) * 3.0
                    } else {
                        0.0
                    };
                    self.pixel_rgba[o] = clamp(fr + d, 0.0, 255.0) as u8;
                    self.pixel_rgba[o + 1] = clamp(fg + d, 0.0, 255.0) as u8;
                    self.pixel_rgba[o + 2] = clamp(fb + d, 0.0, 255.0) as u8;
                    self.pixel_rgba[o + 3] = 255;
                }
            }

            // Fast edge-aware anti-aliasing pass (preserves catchlights & heart crispness)
            if config.pixel_smoothing && pw > 4 && ph > 4 {
                self.pixel_tmp.copy_from_slice(&self.pixel_rgba);
                let stride = pw * 4;
                for r in 1..(ph - 1) {
                    let r_off = r * pw;
                    for c in 1..(pw - 1) {
                        let si = r_off + c;
                        let reg = CellRegion::from_u8(self.pixel_reg[si]);
                        if matches!(
                            reg,
                            CellRegion::Catchlight
                                | CellRegion::Tear
                                | CellRegion::Void
                                | CellRegion::HeartPupil
                        ) {
                            continue;
                        }
                        let o = si * 4;
                        let l = o - 4;
                        let ri = o + 4;
                        let u = o - stride;
                        let d = o + stride;
                        let cr = self.pixel_rgba[o] as i32;
                        let cg = self.pixel_rgba[o + 1] as i32;
                        let cb = self.pixel_rgba[o + 2] as i32;
                        let dl = (cr - self.pixel_rgba[l] as i32).abs()
                            + (cg - self.pixel_rgba[l + 1] as i32).abs()
                            + (cb - self.pixel_rgba[l + 2] as i32).abs();
                        let dr = (cr - self.pixel_rgba[ri] as i32).abs()
                            + (cg - self.pixel_rgba[ri + 1] as i32).abs()
                            + (cb - self.pixel_rgba[ri + 2] as i32).abs();
                        let du = (cr - self.pixel_rgba[u] as i32).abs()
                            + (cg - self.pixel_rgba[u + 1] as i32).abs()
                            + (cb - self.pixel_rgba[u + 2] as i32).abs();
                        let dd = (cr - self.pixel_rgba[d] as i32).abs()
                            + (cg - self.pixel_rgba[d + 1] as i32).abs()
                            + (cb - self.pixel_rgba[d + 2] as i32).abs();
                        let max_d = dl.max(dr).max(du).max(dd);
                        if max_d > 28 && max_d < 520 {
                            let w = clamp((max_d as f32 - 28.0) / 360.0, 0.0, 0.26);
                            let avg_r = (self.pixel_rgba[l] as f32
                                + self.pixel_rgba[ri] as f32
                                + self.pixel_rgba[u] as f32
                                + self.pixel_rgba[d] as f32)
                                * 0.25;
                            let avg_g = (self.pixel_rgba[l + 1] as f32
                                + self.pixel_rgba[ri + 1] as f32
                                + self.pixel_rgba[u + 1] as f32
                                + self.pixel_rgba[d + 1] as f32)
                                * 0.25;
                            let avg_b = (self.pixel_rgba[l + 2] as f32
                                + self.pixel_rgba[ri + 2] as f32
                                + self.pixel_rgba[u + 2] as f32
                                + self.pixel_rgba[d + 2] as f32)
                                * 0.25;
                            self.pixel_tmp[o] = (cr as f32 + (avg_r - cr as f32) * w) as u8;
                            self.pixel_tmp[o + 1] = (cg as f32 + (avg_g - cg as f32) * w) as u8;
                            self.pixel_tmp[o + 2] = (cb as f32 + (avg_b - cb as f32) * w) as u8;
                        }
                    }
                }
                self.pixel_rgba.copy_from_slice(&self.pixel_tmp);
            }
            return;
        }

        // ASCII rendering engine (8 distinct symbolic modes)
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

        let style = config.render_mode;
        let fill_mode = if style == RenderModeId::FullcolorAscii {
            CellFillMode::Solid
        } else {
            config.cell_fill
        };

        for row in 0..rows {
            let sy = oy + (row as f32 + 0.5) * step_y;
            let y = (sy - self.cy) * self.inv_scale;
            let row_off = row * cols;
            for c in 0..cols {
                let i = row_off + c;
                let x = self.col_x[c];
                let ap = self.col_ap[c];
                match fc.anatomy {
                    AnatomyId::Masculine => {
                        self.shade_masculine_sample(x, y, i, &ap, pose, config, &fc, &mut out)
                    }
                    AnatomyId::Feminine => {
                        self.shade_feminine_sample(x, y, i, &ap, pose, config, &fc, &mut out)
                    }
                    AnatomyId::Entity => {
                        self.shade_entity_sample(x, y, i, &ap, pose, config, &fc, &mut out)
                    }
                }
                let reg = out.reg;
                let adj_lum = clamp(
                    out.lum * config.brightness + (config.contrast - 1.0) * (out.lum - 0.5),
                    0.0,
                    1.0,
                );
                let glyph = pick_glyph(
                    style,
                    reg,
                    adj_lum,
                    out.edge_mag,
                    out.dir_x,
                    out.dir_y,
                    out.norm_x,
                    out.norm_y,
                    c,
                    row,
                    self.cell_hash[i],
                    out.contrast,
                    &self.custom_ramp,
                    config.custom_glyphs_contours,
                );
                self.ascii_chars[i] = glyph as u32;
                let bo = i * 4;
                if reg == CellRegion::Void || (glyph == ' ' && out.bg_factor < 0.01) {
                    self.ascii_has_bg[i] = 0;
                    self.ascii_bg_rgba[bo] = fc.void_bg[0];
                    self.ascii_bg_rgba[bo + 1] = fc.void_bg[1];
                    self.ascii_bg_rgba[bo + 2] = fc.void_bg[2];
                    self.ascii_bg_rgba[bo + 3] = 255;
                    continue;
                }
                let graded = apply_color_grade(
                    out.rgb,
                    config.brightness,
                    config.contrast,
                    config.saturation,
                );
                let is_dark_ink = matches!(
                    reg,
                    CellRegion::Lash | CellRegion::LashLine | CellRegion::Brow
                );
                let fg_scale = if is_dark_ink {
                    if fill_mode == CellFillMode::Void {
                        1.1
                    } else {
                        0.9
                    }
                } else {
                    match fill_mode {
                        CellFillMode::Void => out.fg_boost * 1.24,
                        CellFillMode::Veil => out.fg_boost * 1.15,
                        CellFillMode::Solid => {
                            if matches!(
                                reg,
                                CellRegion::Sclera
                                    | CellRegion::Mantle
                                    | CellRegion::Lid
                                    | CellRegion::Skin
                            ) {
                                0.78
                            } else {
                                1.28
                            }
                        }
                    }
                };
                let fg_add = if is_dark_ink {
                    2.0
                } else {
                    match fill_mode {
                        CellFillMode::Void => 12.0,
                        CellFillMode::Veil => 7.0,
                        CellFillMode::Solid => 5.0,
                    }
                };
                let bg_scale = match fill_mode {
                    CellFillMode::Void => 0.0,
                    CellFillMode::Veil => out.bg_factor,
                    CellFillMode::Solid => out.bg_factor * 2.55,
                };
                let fg = transform_color(
                    [
                        graded[0] * fg_scale + fg_add,
                        graded[1] * fg_scale + fg_add,
                        graded[2] * fg_scale + fg_add,
                    ],
                    config.color_mode,
                    reg,
                    c,
                    row,
                    false,
                );
                let fo = i * 3;
                self.ascii_fg_rgb[fo] = fg[0];
                self.ascii_fg_rgb[fo + 1] = fg[1];
                self.ascii_fg_rgb[fo + 2] = fg[2];

                if bg_scale > 0.025 && out.is_body {
                    let k = clamp(bg_scale, 0.0, 0.92);
                    let bg = transform_color(
                        [
                            lerp(fc.void_bg[0] as f32, graded[0], k),
                            lerp(fc.void_bg[1] as f32, graded[1], k),
                            lerp(fc.void_bg[2] as f32, graded[2], k),
                        ],
                        config.color_mode,
                        reg,
                        c,
                        row,
                        true,
                    );
                    self.ascii_bg_rgba[bo] = bg[0];
                    self.ascii_bg_rgba[bo + 1] = bg[1];
                    self.ascii_bg_rgba[bo + 2] = bg[2];
                    self.ascii_bg_rgba[bo + 3] = 255;
                    self.ascii_has_bg[i] = 1;
                } else {
                    self.ascii_bg_rgba[bo] = fc.void_bg[0];
                    self.ascii_bg_rgba[bo + 1] = fc.void_bg[1];
                    self.ascii_bg_rgba[bo + 2] = fc.void_bg[2];
                    self.ascii_bg_rgba[bo + 3] = 255;
                    self.ascii_has_bg[i] = 0;
                }
            }
        }
    }

    /// Plain text export (ASCII glyphs or half-block `▀` in Pixel RGB mode).
    pub fn to_text(&self) -> String {
        if self.last_is_pixel && self.pix_w > 0 && self.pix_h >= 2 {
            let rows = self.pix_h / 2;
            let mut s = String::with_capacity(rows * (self.pix_w + 1));
            for r in 0..rows {
                for c in 0..self.pix_w {
                    let ti = ((r * 2) * self.pix_w + c) * 4;
                    let bi = ((r * 2 + 1) * self.pix_w + c) * 4;
                    let tl = self.pixel_rgba[ti] as u16
                        + self.pixel_rgba[ti + 1] as u16
                        + self.pixel_rgba[ti + 2] as u16;
                    let bl = self.pixel_rgba[bi] as u16
                        + self.pixel_rgba[bi + 1] as u16
                        + self.pixel_rgba[bi + 2] as u16;
                    s.push(if tl < 28 && bl < 28 {
                        ' '
                    } else if tl < 28 {
                        '▄'
                    } else {
                        '▀'
                    });
                }
                s.push('\n');
            }
            return s;
        }
        let mut s = String::with_capacity(self.rows * (self.cols + 1));
        for r in 0..self.rows {
            let off = r * self.cols;
            for c in 0..self.cols {
                s.push(char::from_u32(self.ascii_chars[off + c]).unwrap_or(' '));
            }
            s.push('\n');
        }
        s
    }

    /// Full ANSI terminal frame export (24-bit TrueColor, ANSI-256, or ANSI-16; supports half-block `▀` in Pixel RGB).
    pub fn to_ansi(&self, mode: ColorModeId) -> String {
        let mut out = String::new();
        let write_sgr = |out: &mut String, fg: Rgb, bg: Option<Rgb>| match mode {
            ColorModeId::Ansi256 => {
                let (_, fi) = quantize_ansi256(fg[0] as f32, fg[1] as f32, fg[2] as f32);
                if let Some(b) = bg {
                    let (_, bi) = quantize_ansi256(b[0] as f32, b[1] as f32, b[2] as f32);
                    let _ = write!(out, "\x1b[38;5;{fi};48;5;{bi}m");
                } else {
                    let _ = write!(out, "\x1b[38;5;{fi};49m");
                }
            }
            ColorModeId::Ansi16 => {
                let (_, fi) = quantize_ansi16(fg[0] as f32, fg[1] as f32, fg[2] as f32);
                let fc = if fi < 8 { 30 + fi } else { 82 + fi };
                if let Some(b) = bg {
                    let (_, bi) = quantize_ansi16(b[0] as f32, b[1] as f32, b[2] as f32);
                    let bc = if bi < 8 { 40 + bi } else { 92 + bi };
                    let _ = write!(out, "\x1b[{fc};{bc}m");
                } else {
                    let _ = write!(out, "\x1b[{fc};49m");
                }
            }
            _ => {
                if let Some(b) = bg {
                    let _ = write!(
                        out,
                        "\x1b[38;2;{};{};{};48;2;{};{};{}m",
                        fg[0], fg[1], fg[2], b[0], b[1], b[2]
                    );
                } else {
                    let _ = write!(out, "\x1b[38;2;{};{};{};49m", fg[0], fg[1], fg[2]);
                }
            }
        };

        if self.last_is_pixel && self.pix_w > 0 && self.pix_h >= 2 {
            let rows = self.pix_h / 2;
            out.reserve(rows * self.pix_w * 24);
            for r in 0..rows {
                let mut prev: Option<(Rgb, Rgb)> = None;
                for c in 0..self.pix_w {
                    let ti = ((r * 2) * self.pix_w + c) * 4;
                    let bi = ((r * 2 + 1) * self.pix_w + c) * 4;
                    let fg = [
                        self.pixel_rgba[ti],
                        self.pixel_rgba[ti + 1],
                        self.pixel_rgba[ti + 2],
                    ];
                    let bg = [
                        self.pixel_rgba[bi],
                        self.pixel_rgba[bi + 1],
                        self.pixel_rgba[bi + 2],
                    ];
                    if prev != Some((fg, bg)) {
                        write_sgr(&mut out, fg, Some(bg));
                        prev = Some((fg, bg));
                    }
                    out.push('▀');
                }
                out.push_str("\x1b[0m\n");
            }
            return out;
        }

        out.reserve(self.rows * self.cols * 18);
        for r in 0..self.rows {
            let off = r * self.cols;
            let mut prev: Option<(Rgb, Option<Rgb>)> = None;
            for c in 0..self.cols {
                let i = off + c;
                let ch = char::from_u32(self.ascii_chars[i]).unwrap_or(' ');
                if ch == ' ' && self.ascii_has_bg[i] == 0 {
                    if prev.is_some() {
                        out.push_str("\x1b[0m");
                        prev = None;
                    }
                    out.push(' ');
                    continue;
                }
                let fo = i * 3;
                let bo = i * 4;
                let fg = [
                    self.ascii_fg_rgb[fo],
                    self.ascii_fg_rgb[fo + 1],
                    self.ascii_fg_rgb[fo + 2],
                ];
                let bg = if self.ascii_has_bg[i] != 0 {
                    Some([
                        self.ascii_bg_rgba[bo],
                        self.ascii_bg_rgba[bo + 1],
                        self.ascii_bg_rgba[bo + 2],
                    ])
                } else {
                    None
                };
                if prev != Some((fg, bg)) {
                    write_sgr(&mut out, fg, bg);
                    prev = Some((fg, bg));
                }
                out.push(ch);
            }
            if prev.is_some() {
                out.push_str("\x1b[0m");
            }
            out.push('\n');
        }
        out
    }

    /// Exports the current Pixel RGB buffer as a binary P6 PPM image (useful for CLI snapshots & visual diffing).
    pub fn to_ppm(&self) -> Vec<u8> {
        let header = format!("P6\n{} {}\n255\n", self.pix_w, self.pix_h);
        let mut buf = Vec::with_capacity(header.len() + self.pix_w * self.pix_h * 3);
        buf.extend_from_slice(header.as_bytes());
        #[allow(clippy::chunks_exact_to_as_chunks)]
        for px in self.pixel_rgba.chunks_exact(4) {
            buf.push(px[0]);
            buf.push(px[1]);
            buf.push(px[2]);
        }
        buf
    }
}
