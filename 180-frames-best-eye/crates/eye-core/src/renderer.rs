use std::fmt::Write as _;

use crate::anatomy::{
    brow_coverage_at, build_human_rig, entity_aperture_at, eval_cubic, human_aperture_at,
    mantle_outer_radius, pupil_field, sample_iris_lut, static_tables, ApertureSlice, HumanRig,
    StaticTables, IRIS_D, IRIS_R_ENTITY,
};
use crate::glyphs::pick_glyph;
use crate::math::{bayer4, clamp, clamp_u8, fbm2, gauss, h2, hash2, lerp, sstep, vnoise, PI, TAU};
use crate::palettes::{
    apply_tone_adjust, resolve_lash_brow, resolve_void_bg, transform_color, IrisPalette,
    OrganismPalette, SkinPalette, IRISES, ORGANISMS, SKINS,
};
use crate::types::{
    AnatomyId, AnatomyParams, CellFillMode, CellRegion, ColorModeId, EyeConfig, EyePose,
    PixelSubMode, RenderStyleId, RenderView, Rgb, RgbU8,
};

// Pre-normalized lighting vectors
const LIGHT: [f32; 3] = [-0.4573634, -0.5305415, 0.7134869]; // norm([-0.50, -0.58, 0.78])
const HALF: [f32; 3] = [-0.2466702, -0.2861374, 0.9258821];  // norm(LIGHT + [0,0,1])
const RIM: [f32; 3] = [0.7242764, 0.6337418, 0.2716036];     // norm([0.64, 0.56, 0.24])

const C_WHITE: Rgb = [255.0, 253.0, 249.0];
const C_WARM_WHITE: Rgb = [255.0, 246.0, 232.0];
const C_FILL: Rgb = [178.0, 212.0, 238.0];
const C_PUPIL: Rgb = [6.0, 6.0, 9.0];
const C_RUFF: Rgb = [34.0, 26.0, 28.0];

const MANTLE_LUT_N: usize = 256;

#[inline(always)]
fn in_bounds_fast(is_human: bool, x: f32, y: f32, params: &AnatomyParams) -> bool {
    let bx = if is_human { 2.45 * params.eye_width.max(1.0) } else { 2.42 * params.eye_width.max(1.0) };
    let by = if is_human { 1.72 * params.eye_height.max(1.0) } else { 1.55 * params.eye_height.max(1.0) };
    x.abs() <= bx && y.abs() <= by
}

#[inline(always)]
fn mix_c(r: &mut f32, g: &mut f32, b: &mut f32, src: Rgb, t: f32) {
    if t <= 0.001 {
        return;
    }
    let k = if t >= 1.0 { 1.0 } else { t };
    *r += (src[0] - *r) * k;
    *g += (src[1] - *g) * k;
    *b += (src[2] - *b) * k;
}

#[derive(Default, Clone, Copy)]
struct SampleOut {
    r: f32,
    g: f32,
    b: f32,
    region: u8,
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

struct FrameCtx {
    anatomy: AnatomyId,
    is_human: bool,
    is_masc: bool,
    is_fem: bool,
    is_pixel: bool,
    rig: Option<HumanRig>,
    params: AnatomyParams,
    iris: IrisPalette,
    org: OrganismPalette,
    skin: SkinPalette,
    lash_rgb: Rgb,
    brow_rgb: Rgb,
    f: [f32; 3],
    r_ax: [f32; 3],
    d_ax: [f32; 3],
    cell_world_x: f32,
    cell_world_y: f32,
    edge_band: f32,
    refl: f32,
    detail: f32,
    iris_r: f32,
    iris_oval: f32,
    iris_y_off: f32,
}

/// Compact O(1) software glyph alpha atlas uploaded from the browser canvas font rasterizer.
pub struct GlyphAtlas {
    pub cell_w: usize,
    pub cell_h: usize,
    pub count: usize,
    /// Direct lookup for ASCII 0..128 (0xFFFF = missing).
    ascii_lut: [u16; 128],
    /// Sorted/small list of `(codepoint, slot)` for non-ASCII Unicode glyphs.
    extra: Vec<(u32, u16)>,
    /// Flat alpha mask `count * cell_w * cell_h`.
    pub alpha: Vec<u8>,
}

impl Default for GlyphAtlas {
    fn default() -> Self {
        Self {
            cell_w: 0,
            cell_h: 0,
            count: 0,
            ascii_lut: [u16::MAX; 128],
            extra: Vec::new(),
            alpha: Vec::new(),
        }
    }
}

impl GlyphAtlas {
    pub fn set_metadata(&mut self, cell_w: usize, cell_h: usize, codepoints: &[u32]) {
        self.cell_w = cell_w;
        self.cell_h = cell_h;
        self.count = codepoints.len();
        self.ascii_lut = [u16::MAX; 128];
        self.extra.clear();
        for (slot, &cp) in codepoints.iter().enumerate() {
            let s = slot as u16;
            if cp < 128 {
                self.ascii_lut[cp as usize] = s;
            } else {
                self.extra.push((cp, s));
            }
        }
        self.alpha.resize(cell_w * cell_h * self.count, 0);
    }

    #[inline(always)]
    pub fn lookup(&self, cp: u32) -> Option<usize> {
        if cp < 128 {
            let s = self.ascii_lut[cp as usize];
            if s != u16::MAX { Some(s as usize) } else { None }
        } else {
            for &(k, s) in &self.extra {
                if k == cp {
                    return Some(s as usize);
                }
            }
            None
        }
    }
}

pub struct EyeRenderer {
    pub cols: usize,
    pub rows: usize,
    pub pix_w: usize,
    pub pix_h: usize,
    pub last_was_pixel: bool,

    pub glyphs: Vec<u32>,
    pub region: Vec<u8>,
    pub fg: Vec<u8>,
    pub bg: Vec<u8>,
    pub has_bg: Vec<u8>,

    /// Output RGBA framebuffer (`rgba_w * rgba_h * 4`) ready for a single `putImageData` blit!
    pub rgba: Vec<u8>,
    pub rgba_w: usize,
    pub rgba_h: usize,

    pixel_rgb: Vec<u8>,
    pixel_tmp: Vec<u8>,
    pixel_reg: Vec<u8>,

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

    prev_ansi_hash: Vec<u64>,
    pub custom_ramp: Vec<u32>,
    pub atlas: GlyphAtlas,

    pub scale: f32,
    pub cx: f32,
    pub cy: f32,
    pub ox: f32,
    pub oy: f32,
    pub step_x: f32,
    pub step_y: f32,
    pub view: RenderView,
}

impl Default for EyeRenderer {
    fn default() -> Self {
        let pap_len = static_tables().papillae.len();
        Self {
            cols: 0,
            rows: 0,
            pix_w: 0,
            pix_h: 0,
            last_was_pixel: false,
            glyphs: Vec::new(),
            region: Vec::new(),
            fg: Vec::new(),
            bg: Vec::new(),
            has_bg: Vec::new(),
            rgba: Vec::new(),
            rgba_w: 0,
            rgba_h: 0,
            pixel_rgb: Vec::new(),
            pixel_tmp: Vec::new(),
            pixel_reg: Vec::new(),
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
            prev_ansi_hash: Vec::new(),
            custom_ramp: " .,:;-~=+*<>&%$#@".chars().map(|c| c as u32).collect(),
            atlas: GlyphAtlas::default(),
            scale: 280.0,
            cx: 0.0,
            cy: 0.0,
            ox: 0.0,
            oy: 0.0,
            step_x: 6.0,
            step_y: 10.0,
            view: RenderView { w: 0.0, h: 0.0, cell_w: 6.0, cell_h: 10.0, zoom: 1.0 },
        }
    }
}

impl EyeRenderer {
    fn ensure_grid(&mut self, cols: usize, rows: usize) {
        if cols != self.cols || rows != self.rows {
            self.cols = cols;
            self.rows = rows;
            let n = cols * rows;
            self.glyphs.resize(n, ' ' as u32);
            self.region.resize(n, 0);
            self.fg.resize(n * 3, 0);
            self.bg.resize(n * 3, 0);
            self.has_bg.resize(n, 0);
            self.cell_hash.resize(n, 0.0);
            self.prev_ansi_hash.clear();
            for r in 0..rows {
                let ro = r * cols;
                for c in 0..cols {
                    self.cell_hash[ro + c] = hash2(c as i32 * 3 + 11, r as i32 * 7 + 5);
                }
            }
        }
    }

    fn ensure_samples(&mut self, pw: usize, ph: usize, is_pixel: bool) {
        let sn = pw * ph;
        if sn != self.strand_cov.len() {
            self.strand_cov.resize(sn, 0.0);
            self.strand_dx.resize(sn, 0.0);
            self.strand_dy.resize(sn, 0.0);
            self.strand_kind.resize(sn, 0);
            self.vein_cov.resize(sn, 0.0);
            self.vein_dx.resize(sn, 0.0);
            self.vein_dy.resize(sn, 0.0);
            self.spore_cov.resize(sn, 0.0);
        }
        if is_pixel && (pw != self.pix_w || ph != self.pix_h || self.pixel_rgb.len() != sn * 3) {
            self.pix_w = pw;
            self.pix_h = ph;
            self.pixel_rgb.resize(sn * 3, 0);
            self.pixel_tmp.resize(sn * 3, 0);
            self.pixel_reg.resize(sn, 0);
        }
    }

    #[inline(always)]
    fn sample_mantle_r(&self, theta: f32) -> f32 {
        let mut t = theta / TAU;
        t -= t.floor();
        let f = t * MANTLE_LUT_N as f32;
        let i0 = (f as usize) & (MANTLE_LUT_N - 1);
        let i1 = (i0 + 1) & (MANTLE_LUT_N - 1);
        lerp(self.mantle_lut[i0], self.mantle_lut[i1], f - f.floor())
    }

    #[inline(always)]
    fn backdrop_at(
        x: f32,
        y: f32,
        void_bg: RgbU8,
        halo: Option<RgbU8>,
    ) -> Rgb {
        if let Some(h) = halo {
            let d = h2(x * 0.42, y * 0.56);
            let k = (1.0 - sstep(0.08, 1.35, d)).powf(1.45) * 0.92;
            [
                lerp(void_bg[0] as f32, h[0] as f32, k),
                lerp(void_bg[1] as f32, h[1] as f32, k),
                lerp(void_bg[2] as f32, h[2] as f32, k),
            ]
        } else {
            [void_bg[0] as f32, void_bg[1] as f32, void_bg[2] as f32]
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn rasterise(
        &mut self,
        tables: &StaticTables,
        pw: usize,
        ph: usize,
        ox: f32,
        oy: f32,
        step_x: f32,
        step_y: f32,
        pose: &EyePose,
        config: &EyeConfig,
        fc: &FrameCtx,
    ) {
        self.strand_cov.fill(0.0);
        self.strand_kind.fill(0);
        self.vein_cov.fill(0.0);
        self.spore_cov.fill(0.0);

        let inv_sx = 1.0 / step_x.max(1e-4);
        let inv_sy = 1.0 / step_y.max(1e-4);
        let cx = self.cx;
        let cy = self.cy;
        let scale = self.scale;

        // 1. 3D branching scleral capillaries
        let vein_base = if fc.is_human { 0.06 } else { 0.22 };
        let vein_strength = (vein_base + pose.profile.vein_flush * if fc.is_human { 0.62 } else { 0.72 })
            * clamp(fc.detail, 0.3, 1.6)
            * clamp(fc.params.vein_amount, 0.0, 1.8);
        if pose.lid > 0.04 && vein_strength > 0.05 {
            for v in &tables.veins {
                let mut prev_x = 0.0;
                let mut prev_y = 0.0;
                let mut has_prev = false;
                for &[lx, ly] in &v.pts {
                    let z = (1.2 * 1.2 - lx * lx - ly * ly).max(0.02).sqrt();
                    let wx = fc.r_ax[0] * lx + fc.d_ax[0] * ly + fc.f[0] * z;
                    let wy = fc.r_ax[1] * lx + fc.d_ax[1] * ly + fc.f[1] * z + fc.iris_y_off;
                    if has_prev {
                        let dx = wx - prev_x;
                        let dy = wy - prev_y;
                        let steps = 6;
                        for s in 0..=steps {
                            let t = s as f32 / steps as f32;
                            let x = lerp(prev_x, wx, t);
                            let y = lerp(prev_y, wy, t);
                            let c = ((cx + x * scale - ox) * inv_sx - 0.5).round() as i32;
                            let r = ((cy + y * scale - oy) * inv_sy - 0.5).round() as i32;
                            if c >= 0 && r >= 0 && (c as usize) < pw && (r as usize) < ph {
                                let idx = r as usize * pw + c as usize;
                                if self.vein_cov[idx] == 0.0 {
                                    self.vein_dx[idx] = 0.0;
                                    self.vein_dy[idx] = 0.0;
                                }
                                self.vein_cov[idx] += v.w * vein_strength * 0.42;
                                self.vein_dx[idx] += dx * 20.0;
                                self.vein_dy[idx] += dy * 20.0;
                            }
                        }
                    }
                    prev_x = wx;
                    prev_y = wy;
                    has_prev = true;
                }
            }
        }

        let t = pose.time;
        let params = &fc.params;

        if !fc.is_human {
            for i in 0..MANTLE_LUT_N {
                self.mantle_lut[i] = mantle_outer_radius((i as f32 / MANTLE_LUT_N as f32) * TAU, pose, params);
            }
            for (i, pa) in tables.papillae.iter().enumerate() {
                let mr = self.sample_mantle_r(pa.theta) * pa.u;
                self.papilla_x[i] = pa.theta.cos() * mr;
                self.papilla_y[i] = pa.theta.sin() * mr;
            }

            let flare = clamp(pose.profile.cilia_flare, 0.0, 1.35);
            let inert_x = clamp(-pose.vel_yaw * 0.04, -0.14, 0.14);
            let inert_y = clamp(-pose.vel_pitch * 0.04, -0.12, 0.12);
            let fil_mul = clamp(params.filament_length, 0.2, 1.8);

            if config.show_filaments && params.lash_density > 0.05 {
                let step_skip = if params.lash_density < 0.7 { 2 } else { 1 };
                for ci in tables.cilia.iter().step_by(step_skip) {
                    let mr = self.sample_mantle_r(ci.theta);
                    let ca = ci.theta.cos();
                    let sa = ci.theta.sin();
                    let rx = ca * mr * 0.97;
                    let ry = sa * mr * 0.97;
                    let l_len = ci.len * params.lash_length * (0.72 + flare * 0.68);
                    if l_len < 0.01 {
                        continue;
                    }
                    let sway = (t * (1.2 + flare * 1.4) + ci.theta * 7.0).sin() * 0.14;
                    let dir_a = ci.theta + ci.bend * (1.0 - flare * 0.45) + sway;
                    let ux = dir_a.cos();
                    let uy = dir_a.sin();
                    let steps = if fc.is_pixel { 18 } else { 12 };
                    let mut px = rx;
                    let mut py = ry;
                    for s in 1..=steps {
                        let u = s as f32 / steps as f32;
                        let bend = u * u * ci.bend * 0.045;
                        let x = rx + ux * l_len * u - sa * bend + inert_x * u * 0.28;
                        let y = ry + uy * l_len * u + ca * bend + inert_y * u * 0.28;
                        let a = ci.weight * (1.0 - u * 0.78);
                        let c = ((cx + x * scale - ox) * inv_sx - 0.5).round() as i32;
                        let r = ((cy + y * scale - oy) * inv_sy - 0.5).round() as i32;
                        if c >= 0 && r >= 0 && (c as usize) < pw && (r as usize) < ph {
                            let idx = r as usize * pw + c as usize;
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

                for fi in &tables.filaments {
                    let mr = self.sample_mantle_r(fi.theta) * 0.98;
                    let ca = fi.theta.cos();
                    let sa = fi.theta.sin();
                    let rx = ca * mr;
                    let ry = sa * mr;
                    let l_len =
                        fi.len * fil_mul * (0.45 + 0.55 * params.lash_length) * (0.85 + flare * 0.4 + pose.breath * 0.05);
                    if l_len < 0.01 {
                        continue;
                    }
                    let steps = if fc.is_pixel { 38 } else { 28 };
                    let mut px = rx;
                    let mut py = ry;
                    for s in 1..=steps {
                        let u = s as f32 / steps as f32;
                        let wave = (t * fi.freq + fi.phase - u * 3.6).sin() * (0.04 + u * 0.085);
                        let arc = fi.curve * u * u * 0.26;
                        let perp = wave + arc;
                        let x = rx + ca * l_len * u - sa * perp + inert_x * u * u * 1.05;
                        let y = ry + sa * l_len * u + ca * perp + inert_y * u * u * 1.05;
                        let a = fi.weight * (1.0 - u * 0.88).powf(1.05);
                        let c = ((cx + x * scale - ox) * inv_sx - 0.5).round() as i32;
                        let r = ((cy + y * scale - oy) * inv_sy - 0.5).round() as i32;
                        if c >= 0 && r >= 0 && (c as usize) < pw && (r as usize) < ph {
                            let idx = r as usize * pw + c as usize;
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
        } else if let Some(rig) = &fc.rig {
            if params.lash_length > 0.02 && params.lash_density > 0.02 {
                let lashes = if fc.is_fem { &tables.lashes_fem } else { &tables.lashes_masc };
                let len_mul = params.lash_length;
                let low_mul = clamp(params.lower_lashes, 0.0, 1.6);
                let dens = clamp(params.lash_density, 0.0, 1.5);
                let open_factor = sstep(0.08, 0.56, pose.lid);
                let steps = if fc.is_pixel { 36 } else { 18 };
                let px_per_world = scale / step_y.max(1.0);
                let world_thick_base = (if fc.is_fem { 0.022 } else { 0.015 }) * (0.75 + 0.25 * dens);
                let aspect = step_x / step_y.max(1.0);

                for (i, la) in lashes.iter().enumerate() {
                    if !la.upper && low_mul <= 0.02 {
                        continue;
                    }
                    if dens < 0.92 && (((i * 7) % 10) as f32 / 10.0) > dens {
                        continue;
                    }
                    let s0 = la.t;
                    let (rx, ry) = if la.upper {
                        (
                            eval_cubic(rig.u[0].x, rig.u[1].x, rig.u[2].x, rig.u[3].x, s0),
                            eval_cubic(rig.u[0].y, rig.u[1].y, rig.u[2].y, rig.u[3].y, s0) - 0.016,
                        )
                    } else {
                        (
                            eval_cubic(rig.l[0].x, rig.l[1].x, rig.l[2].x, rig.l[3].x, s0),
                            eval_cubic(rig.l[0].y, rig.l[1].y, rig.l[2].y, rig.l[3].y, s0) + 0.014,
                        )
                    };

                    let base_dir = if la.upper {
                        -PI * 0.5 + la.angle
                    } else {
                        PI * 0.5 - la.angle * 0.68
                    };
                    let closed_dir = if la.upper { PI * 0.5 - la.angle * 0.76 } else { base_dir };
                    let ang = lerp(closed_dir, base_dir, open_factor);
                    let l_len = la.len
                        * len_mul
                        * if la.upper {
                            lerp(0.76, 1.0, open_factor)
                        } else {
                            lerp(0.28, 1.0, open_factor) * low_mul
                        };
                    if l_len < 0.01 {
                        continue;
                    }

                    let ux = ang.cos();
                    let uy = ang.sin();
                    let sweep_x = if la.upper { lerp(-0.18, 0.58, la.t) } else { lerp(-0.08, 0.42, la.t) };
                    let sweep_y = if la.upper {
                        lerp(-0.28, -0.68, open_factor) * if fc.is_fem { 1.0 + la.curl * 0.5 } else { 0.42 }
                    } else if fc.is_fem {
                        -0.22
                    } else {
                        0.0
                    };

                    let mut px = rx;
                    let mut py = ry;
                    for s in 1..=steps {
                        let u = s as f32 / steps as f32;
                        let curve = u * u * l_len * 0.62;
                        let x = rx + ux * l_len * u + sweep_x * curve;
                        let y = ry + uy * l_len * u + sweep_y * curve;
                        let width_taper = (1.0 - u).max(0.0).powf(if fc.is_fem { 1.38 } else { 1.55 });
                        let alpha_taper = (1.0 - u * 0.88).powf(0.72);
                        let alpha = clamp(la.cluster * alpha_taper * if la.upper { 1.0 } else { 0.72 }, 0.0, 1.0);
                        let rad_px = (world_thick_base
                            * la.thick
                            * width_taper
                            * px_per_world
                            * if la.upper { 1.0 } else { 0.62 })
                        .max(if fc.is_pixel { 0.36 } else { 0.48 });

                        let fcol = (cx + x * scale - ox) * inv_sx - 0.5;
                        let frow = (cy + y * scale - oy) * inv_sy - 0.5;
                        let rad = ((rad_px + 0.65).ceil() as i32).min(4);
                        let c_min = ((fcol - rad as f32).floor() as i32).max(0);
                        let c_max = ((fcol + rad as f32).ceil() as i32).min(pw as i32 - 1);
                        let r_min = ((frow - rad as f32).floor() as i32).max(0);
                        let r_max = ((frow + rad as f32).ceil() as i32).min(ph as i32 - 1);
                        let dx = (x - px) * 30.0;
                        let dy = (y - py) * 30.0;
                        for r in r_min..=r_max {
                            let dy_px = r as f32 - frow;
                            let ro = r as usize * pw;
                            for c in c_min..=c_max {
                                let dx_px = (c as f32 - fcol) * aspect;
                                let dist = (dx_px * dx_px + dy_px * dy_px).sqrt();
                                let w = 1.0 - sstep((rad_px - 0.55).max(0.05), rad_px + 0.72, dist);
                                let val = alpha * w;
                                if val <= 0.04 {
                                    continue;
                                }
                                let idx = ro + c as usize;
                                if val > self.strand_cov[idx] {
                                    self.strand_cov[idx] = val;
                                    self.strand_dx[idx] = dx;
                                    self.strand_dy[idx] = dy;
                                    self.strand_kind[idx] = 3;
                                }
                            }
                        }
                        px = x;
                        py = y;
                    }
                }
            }
        }

        if config.show_spores {
            let count = if fc.is_human { 28 } else { tables.spores.len() };
            let sp_scale = if fc.is_human { 0.58 } else { 1.0 };
            for sp in tables.spores.iter().take(count) {
                let sx = sp.x + (t * 0.28 + sp.phase).sin() * 0.24 + sp.vx * (t * 0.13).sin();
                let sy = sp.y + (t * 0.23 + sp.phase * 1.3).cos() * 0.18 + sp.vy * (t * 0.11).cos();
                let c = ((cx + sx * scale - ox) * inv_sx).floor() as i32;
                let r = ((cy + sy * scale - oy) * inv_sy).floor() as i32;
                if c >= 0 && r >= 0 && (c as usize) < pw && (r as usize) < ph {
                    let twinkle = 0.42 + 0.58 * (t * 1.1 + sp.phase * 2.1).sin();
                    let idx = r as usize * pw + c as usize;
                    self.spore_cov[idx] = self.spore_cov[idx].max(sp.size * twinkle * sp_scale);
                }
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn sample_point(
        &self,
        tables: &StaticTables,
        x: f32,
        y: f32,
        sub_idx: usize,
        ap: &ApertureSlice,
        pose: &EyePose,
        fc: &FrameCtx,
    ) -> SampleOut {
        let prof = &pose.profile;
        let is_human = fc.is_human;
        let is_masc = fc.is_masc;
        let is_fem = fc.is_fem;
        let params = &fc.params;
        let iris = &fc.iris;
        let org = &fc.org;
        let skin = &fc.skin;
        let flush = prof.flush_color;
        let flush_amp = prof.flush_amp;
        let tapetum = prof.tapetum_color;
        let tapetum_amp = prof.tapetum_amp;
        let refl = fc.refl;
        let detail = fc.detail;

        let mut r = 0.0_f32;
        let mut g = 0.0_f32;
        let mut b = 0.0_f32;
        let mut reg = CellRegion::Void as u8;
        let mut lum = 0.0_f32;
        let mut edge_mag = 0.0_f32;
        let mut dir_x = 1.0_f32;
        let mut dir_y = 0.0_f32;
        let mut norm_x = 0.0_f32;
        let mut norm_y = 0.0_f32;
        let mut contrast = 0.0_f32;
        let mut bg_factor = 0.0_f32;
        let mut fg_boost = 1.0_f32;
        let mut is_body = false;
        let mut alpha = 0.0_f32;

        // Fast void AABB early-out (skips trig/noise on outer void pixels for big HD speedup)
        if !in_bounds_fast(is_human, x, y, &fc.params)
            && self.strand_cov[sub_idx] <= 0.1
            && self.spore_cov[sub_idx] <= 0.16
            && pose.tears.drops.is_empty()
        {
            return SampleOut::default();
        }

        let in_eye = ap.in_range && pose.lid > 0.025 && y > ap.upper && y < ap.lower;

        if in_eye {
            is_body = true;
            alpha = 1.0;
            let d_up = y - ap.upper;
            let d_low = ap.lower - y;
            let d_edge = d_up.min(d_low);

            let nx = clamp(x / 1.18, -0.98, 0.98);
            let ny = clamp((y - fc.iris_y_off) / 1.02, -0.98, 0.98);
            let nz = (1.0 - nx * nx * 0.68 - ny * ny * 0.58).max(0.08).sqrt();
            let diff = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]).max(0.0);

            let sc_base = if is_human { skin.sclera } else { org.sclera };
            let sc_shad = if is_human { skin.sclera_shadow } else { org.sclera_shadow };
            let vein_col = if is_human { skin.vein } else { org.vein };

            if is_human {
                let mut sh = if is_fem { 0.84 } else { 0.78 } + 0.16 * diff;
                let up_shadow_depth = if is_masc { 0.54 } else { 0.44 };
                let cast_shadow = if is_fem {
                    (1.0 - sstep(0.055, 0.165, d_up)) * up_shadow_depth + 0.24 * (-d_up / 0.06).exp()
                } else {
                    (1.0 - sstep(0.04, 0.175, d_up)) * up_shadow_depth + 0.26 * (-d_up / 0.055).exp()
                };
                sh -= cast_shadow;
                sh -= 0.14 * (-d_low / 0.085).exp();
                sh -= 0.18 * sstep(0.68, 1.18, x.abs());

                let cs = clamp(sh, 0.36, 0.99);
                r = sc_base[0] * cs;
                g = sc_base[1] * cs;
                b = sc_base[2] * cs;
                mix_c(&mut r, &mut g, &mut b, sc_shad, clamp(cast_shadow * 0.78 + (0.94 - sh) * 0.32, 0.0, 0.68));

                let corner_inner = 1.0 - sstep(0.0, 0.16, ap.t);
                let corner_outer = sstep(0.86, 1.0, ap.t);
                let corner_t = corner_inner.max(corner_outer);
                let red_factor = 0.14 + prof.vein_flush * 0.36 * clamp(params.vein_amount, 0.0, 1.6);
                mix_c(&mut r, &mut g, &mut b, skin.caruncle, clamp(corner_t * red_factor, 0.0, 0.44));
                if prof.sclera_flush > 0.01 {
                    mix_c(&mut r, &mut g, &mut b, flush, prof.sclera_flush * (0.18 + corner_t * 0.28));
                }
                if d_low < 0.036 {
                    let wl = (1.0 - d_low / 0.036) * if is_fem { 0.42 } else { 0.34 };
                    mix_c(&mut r, &mut g, &mut b, skin.waterline, wl);
                }

                reg = CellRegion::Sclera as u8;
                bg_factor = 0.34;
                fg_boost = 1.04;

                if let Some(rig) = &fc.rig {
                    if ap.t < 0.115 {
                        let cx_car = rig.left_x + (rig.right_x - rig.left_x) * 0.024;
                        let cy_car = rig.inner_y + 0.006;
                        let cd = h2(
                            (x - cx_car) / if is_masc { 0.145 } else { 0.13 },
                            (y - cy_car) / if is_masc { 0.072 } else { 0.078 },
                        );
                        if cd < 1.15 {
                            let car = 1.0 - sstep(0.12, 1.12, cd);
                            mix_c(&mut r, &mut g, &mut b, skin.caruncle, car * if is_fem { 0.62 } else { 0.56 });
                            mix_c(&mut r, &mut g, &mut b, skin.shadow, car * 0.22);
                            let dot = gauss(h2(x - (cx_car + 0.018), y - (cy_car - 0.004)), 0.018)
                                * refl
                                * if is_fem { 0.72 } else { 0.48 };
                            mix_c(&mut r, &mut g, &mut b, C_WHITE, clamp(dot, 0.0, 0.72));
                            if car > 0.48 {
                                reg = CellRegion::Caruncle as u8;
                                bg_factor = 0.34;
                            }
                        }
                    }
                }
            } else {
                let mut sh = 0.56 + 0.38 * diff;
                sh -= 0.58 * (-d_up / 0.18).exp();
                sh -= 0.28 * (-d_low / 0.11).exp();
                sh -= 0.36 * sstep(0.58, 1.16, x.abs());
                sh += 0.06 * gauss(y - 0.18, 0.28);

                let cs = clamp(sh, 0.14, 0.94);
                r = sc_base[0] * cs;
                g = sc_base[1] * cs;
                b = sc_base[2] * cs;
                mix_c(&mut r, &mut g, &mut b, sc_shad, clamp((0.85 - sh) * 0.68, 0.0, 0.72));
                let corner_t = sstep(0.58, 1.12, x.abs()) * (0.36 + prof.vein_flush * 0.35);
                mix_c(&mut r, &mut g, &mut b, org.sulcus, clamp(corner_t * 0.6, 0.0, 0.65));
                mix_c(&mut r, &mut g, &mut b, vein_col, clamp(corner_t * 0.35 + prof.vein_flush * 0.18, 0.0, 0.52));
                if prof.sclera_flush > 0.005 {
                    mix_c(&mut r, &mut g, &mut b, flush, prof.sclera_flush * (0.2 + corner_t * 0.3));
                }
                reg = CellRegion::Sclera as u8;
                bg_factor = 0.24;
                fg_boost = 1.08;
            }

            lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255.0, 0.0, 1.0);

            if d_edge < fc.edge_band * 0.9 {
                edge_mag = 1.0 - d_edge / (fc.edge_band * 0.9);
                let slope = if d_up < d_low { ap.upper_slope } else { ap.lower_slope };
                let nl = h2(slope, 1.0);
                norm_x = (if d_up < d_low { slope } else { -slope }) / nl;
                norm_y = (if d_up < d_low { -1.0 } else { 1.0 }) / nl;
            }

            let vcov = self.vein_cov[sub_idx];
            let vein_thresh = if is_human { if prof.vein_flush > 0.5 { 0.18 } else { 0.34 } } else { 0.18 };
            if vcov > vein_thresh && reg != CellRegion::Caruncle as u8 {
                let va = clamp(
                    (vcov - (vein_thresh - 0.06)) * (if is_human { 0.18 } else { 0.28 } + prof.vein_flush * 0.72),
                    0.0,
                    0.92,
                );
                mix_c(&mut r, &mut g, &mut b, vein_col, va * if is_human { 0.46 } else { 0.58 });
                if prof.sclera_flush > 0.05 {
                    mix_c(&mut r, &mut g, &mut b, flush, prof.sclera_flush * va * 0.24);
                }
                if va > 0.30 {
                    reg = CellRegion::Vein as u8;
                    dir_x = self.vein_dx[sub_idx];
                    dir_y = self.vein_dy[sub_idx];
                    contrast = va;
                    lum = clamp(lum * 0.72 + 0.14, 0.18, 0.78);
                    fg_boost = 1.12;
                }
            }

            // --------------------------------------------------- 3D RECESSED IRIS + PUPIL
            let y_eye = y - fc.iris_y_off;
            let fz = fc.f[2].max(0.24);
            let z = (IRIS_D - fc.f[0] * x - fc.f[1] * y_eye) / fz;
            let px = x - fc.f[0] * IRIS_D;
            let py = y_eye - fc.f[1] * IRIS_D;
            let pz = z - fc.f[2] * IRIS_D;
            let ia = px * fc.r_ax[0] + py * fc.r_ax[1] + pz * fc.r_ax[2];
            let ib_raw = px * fc.d_ax[0] + py * fc.d_ax[1] + pz * fc.d_ax[2];
            let ib = ib_raw / fc.iris_oval;
            let rr = h2(ia, ib);
            let rn = rr / fc.iris_r;

            if (0.98..1.16).contains(&rn) {
                let s = 1.0 - (if is_human { 0.22 } else { 0.34 }) * gauss(rn - 1.03, 0.055);
                r *= s;
                g *= s;
                b *= s;
            }

            if rn < 1.045 {
                let s_r = r;
                let s_g = g;
                let s_b = b;
                let i_theta = ib.atan2(ia);
                let un = ia / fc.iris_r;
                let vn = ib / fc.iris_r;
                let ps = pupil_field(un, vn, i_theta, pose.pupil, prof, pose.time, fc.anatomy, params.pupil_shape);
                let pf = ps.pf;
                let lim_str = clamp(params.limbal_strength, 0.2, 1.8);

                if is_human {
                    let glow_mul = params.iris_glow * clamp(0.65 + prof.iris_caustic * 0.45, 0.45, 1.55);
                    let upper_shade = if is_masc { 1.0 - sstep(0.06, 0.24, d_up) } else { 1.0 - sstep(0.08, 0.28, d_up) };
                    let lid_sh = if is_masc {
                        clamp(1.0 - upper_shade * 0.56 - 0.14 * (-d_low / 0.06).exp(), 0.32, 1.0)
                    } else {
                        clamp(1.0 - upper_shade * 0.44 - 0.08 * (-d_low / 0.06).exp(), 0.44, 1.0)
                    };

                    // Crisp analytical sub-pixel anti-aliasing across the pupil/slit edge
                    // (slightly tighter when slitted so the vertical cat core stays razor-sharp & obsidian-deep!)
                    let px_w_iris = fc.cell_world_x.min(fc.cell_world_y) / fc.iris_r;
                    let aa_mul = if fc.is_pixel { lerp(0.95, 0.62, ps.slit_t) } else { 0.72 };
                    let aa_w = clamp(px_w_iris * aa_mul, 0.006, 0.048);
                    let pupil_cov = if ps.sd <= -aa_w {
                        1.0
                    } else if ps.sd >= aa_w {
                        0.0
                    } else {
                        1.0 - sstep(-aa_w, aa_w, ps.sd)
                    };

                    let mut pr = 0.0_f32;
                    let mut pg = 0.0_f32;
                    let mut pb = 0.0_f32;
                    if pupil_cov > 0.001 {
                        let pt = iris.pupil_tint;
                        // Rich deep obsidian-velvet core when slitted so the cat pupil cuts cleanly into the bright iris
                        let base_k = if is_fem { lerp(0.24, 0.06, ps.slit_t) } else { lerp(0.16, 0.05, ps.slit_t) };
                        pr = 3.0 + pt[0] * base_k;
                        pg = 3.0 + pt[1] * base_k;
                        pb = 5.0 + pt[2] * (base_k + 0.015 * (1.0 - ps.slit_t));

                        let round_keep = 1.0 - ps.slit_t * 0.85;
                        let edge_ring = sstep(if is_fem { 0.52 } else { 0.68 }, 0.98, pf);
                        mix_c(&mut pr, &mut pg, &mut pb, pt, edge_ring * (if is_fem { 0.72 } else { 0.46 }) * round_keep * lid_sh);

                        if is_fem {
                            let inner_glow = gauss(pf - 0.62, 0.26) * clamp(vn + 0.22, 0.0, 1.0) * glow_mul * 0.34 * round_keep * lid_sh;
                            mix_c(&mut pr, &mut pg, &mut pb, iris.base, clamp(inner_glow, 0.0, 0.55));
                            mix_c(&mut pr, &mut pg, &mut pb, iris.glow, clamp(inner_glow * 0.55, 0.0, 0.32));
                        } else {
                            let inner_glow = gauss(h2(un - 0.05, vn - 0.14), 0.34) * tapetum_amp * 0.38 * round_keep * lid_sh;
                            mix_c(&mut pr, &mut pg, &mut pb, iris.base, clamp(inner_glow, 0.0, 0.42));
                        }

                        // Subtle recessed velvet rim strictly inside the outer 12% of the round pupil (kept tight when slitted)
                        if pf > 0.88 && round_keep > 0.1 {
                            let rk = clamp((pf - 0.88) / 0.12, 0.0, 1.0) * round_keep;
                            mix_c(&mut pr, &mut pg, &mut pb, iris.centre, rk * if is_fem { 0.35 } else { 0.42 } * lid_sh);
                        }
                    }

                    let mut ir = 0.0_f32;
                    let mut ig = 0.0_f32;
                    let mut ib_c = 0.0_f32;
                    let mut iris_reg = CellRegion::Iris as u8;
                    let mut iris_bg = 0.40_f32;
                    let mut iris_fg = 1.24_f32;
                    let mut iris_edge = 0.0_f32;
                    let mut iris_nx = 0.0_f32;
                    let mut iris_ny = 0.0_f32;

                    if pupil_cov < 0.999 {
                        // Blend Euclidean distance tr smoothly when slitted so collarette & fibres wrap
                        // gracefully around the feline slit without collapsing near the poles.
                        let d_out = (1.0 - rn).max(0.001);
                        let tr_round = {
                            let d_in = (pf - 1.0).max(0.0);
                            clamp(d_in / (d_in + d_out * 0.85), 0.0, 1.0)
                        };
                        let tr_slit = {
                            let d_in = ps.sd.max(0.0);
                            clamp(d_in / (d_in + d_out * 0.72), 0.0, 1.0)
                        };
                        let tr = lerp(tr_round, tr_slit, ps.slit_t);

                        let (ca, sa) = if rr > 1e-5 { (ia / rr, ib / rr) } else { (1.0, 0.0) };
                        let rt = lerp(0.28, 1.0, tr);
                        let (crypt_a, fleck_a) = sample_iris_lut(tables, ca * rt, sa * rt);

                        let wob = 0.028 * (i_theta * 7.0 + tr * 4.5).sin() + 0.015 * (i_theta * 15.0 - tr * 6.2).sin();
                        let th = i_theta + wob * (1.0 - tr * 0.4);

                        let f1 = (th * if is_fem { 68.0 } else { 82.0 } + 2.2 * (i_theta * 11.0 + tr * 7.2).sin()).sin();
                        let f2 = (th * if is_fem { 32.0 } else { 38.0 } - 1.8 * (i_theta * 7.0 - tr * 5.4).sin()).sin();
                        let f3 = (th * 12.0 + 1.4 * (i_theta * 4.0 + 0.8).sin()).sin();
                        // Slightly heighten radial fibre crispness during feline predator dilation
                        let fibre_boost = 1.0 + ps.slit_t * 0.22;
                        let fibre = (f1 * 0.42 + f2 * 0.36 + f3 * 0.22) * clamp(detail, 0.35, 1.5) * fibre_boost;

                        let pulse = if prof.iris_pulse_amp > 0.015 {
                            (pose.pulse_phase - tr * 13.0).sin() * prof.iris_pulse_amp * 0.45
                        } else {
                            0.0
                        };

                        let lim_lo = clamp(0.84 - (lim_str - 1.0) * 0.08, 0.68, 0.94);

                        if is_fem {
                            let v_top = sstep(0.18, -0.78, vn);
                            let v_bot = sstep(-0.18, 0.78, vn);
                            ir = iris.base[0];
                            ig = iris.base[1];
                            ib_c = iris.base[2];
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.deep, v_top * 0.78);
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.light, v_bot * 0.56);

                            let crescent = clamp(sa * 0.88 + 0.22, 0.0, 1.0).powf(1.65) * gauss(tr - 0.52, 0.34);
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.glow, clamp(crescent * 0.78 * glow_mul, 0.0, 0.92));

                            let petal = (0.5 + 0.5 * (i_theta * 10.0 + 0.45 + tr * 1.1).cos()).powf(2.4);
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.light, petal * 0.26 * (0.4 + 0.6 * v_bot) * detail);

                            if fibre + pulse > 0.0 {
                                mix_c(&mut ir, &mut ig, &mut ib_c, iris.light, clamp((fibre + pulse) * (0.28 + 0.34 * v_bot), 0.0, 0.68));
                            } else {
                                mix_c(&mut ir, &mut ig, &mut ib_c, iris.deep, clamp(-(fibre + pulse) * (0.42 + 0.18 * v_top), 0.0, 0.65));
                            }

                            let col_r = 0.26 + 0.045 * (i_theta * 16.0 + 1.1 * (i_theta * 5.0).sin()).sin();
                            let col_bump = gauss(tr - col_r, 0.068);
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.glow, col_bump * (0.18 + 0.28 * v_bot) * glow_mul);
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.light, col_bump * 0.14);
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.centre, (1.0 - sstep(0.0, col_r, tr)) * 0.28);

                            // Deep velvety recess immediately hugging the feline slit, ringed by a glowing jewel aura!
                            if ps.slit_t > 0.08 {
                                let dark_collar = (1.0 - sstep(0.0, 0.032, ps.sd)) * ps.slit_t;
                                mix_c(&mut ir, &mut ig, &mut ib_c, iris.deep, dark_collar * 0.52);
                                let rim_halo = gauss(ps.sd - 0.072, 0.068) * ps.slit_t;
                                mix_c(&mut ir, &mut ig, &mut ib_c, iris.glow, clamp(rim_halo * 0.42 * glow_mul, 0.0, 0.52));
                                mix_c(&mut ir, &mut ig, &mut ib_c, tapetum, clamp(rim_halo * tapetum_amp * 0.22, 0.0, 0.30));
                            }

                            let inner_rim_glow = gauss(rn - 0.83, 0.042) * clamp(sa * 0.92 + 0.15, 0.0, 1.0) * glow_mul;
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.fleck, clamp(inner_rim_glow * 0.58, 0.0, 0.72));
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.crypt, crypt_a * 0.34 * detail);
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.fleck, fleck_a * 0.52 * (0.4 + 0.6 * v_bot) * detail);

                            let shadow_edge = gauss(d_up - 0.19, 0.042) * 0.38;
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.light, shadow_edge);

                            let lim = sstep(lim_lo, 0.99, rn + 0.01 * (i_theta * 18.0).sin());
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.limbus, clamp(lim * 0.90 * lim_str.min(1.1), 0.0, 0.98));

                            mix_c(&mut ir, &mut ig, &mut ib_c, flush, flush_amp * (0.12 + 0.18 * crescent));
                            let sc = lid_sh * (0.98 + 0.12 * v_bot);
                            ir *= sc;
                            ig *= sc;
                            ib_c *= sc;

                            contrast = fibre.abs() * 0.52 + petal * 0.32;
                            if lim > 0.58 {
                                iris_reg = CellRegion::Limbus as u8;
                                if rn > 0.935 && rn < 1.01 {
                                    iris_edge = lim;
                                }
                                iris_nx = ca;
                                iris_ny = sa;
                                iris_bg = 0.32;
                            } else if fleck_a > 0.52 && v_bot > 0.2 {
                                iris_reg = CellRegion::Fleck as u8;
                                iris_bg = 0.38;
                            } else if col_bump > 0.64 {
                                iris_reg = CellRegion::Collarette as u8;
                                iris_bg = 0.42;
                            } else {
                                iris_reg = CellRegion::Iris as u8;
                                iris_bg = 0.44;
                            }
                            iris_fg = 1.24;
                        } else {
                            let v_top = sstep(0.14, -0.76, vn);
                            let v_bot = sstep(-0.12, 0.78, vn);
                            ir = iris.centre[0];
                            ig = iris.centre[1];
                            ib_c = iris.centre[2];
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.base, sstep(0.08, 0.52, tr));
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.deep, v_top * 0.72 + sstep(0.68, 0.98, tr) * 0.52);

                            if fibre + pulse > 0.0 {
                                mix_c(&mut ir, &mut ig, &mut ib_c, iris.light, clamp((fibre + pulse) * (0.42 + 0.36 * tr), 0.0, 0.82));
                            } else {
                                mix_c(&mut ir, &mut ig, &mut ib_c, iris.deep, clamp(-(fibre + pulse) * 0.68, 0.0, 0.80));
                            }

                            let col_r = 0.34 + 0.036 * (i_theta * 18.0).sin();
                            let col_bump = gauss(tr - col_r, 0.036);
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.light, col_bump * 0.56);
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.deep, gauss(tr, 0.06) * 0.62 * (1.0 - ps.slit_t * 0.45));

                            // Deep velvety recess immediately hugging the feline slit, ringed by a glowing predator aura!
                            if ps.slit_t > 0.08 {
                                let dark_collar = (1.0 - sstep(0.0, 0.034, ps.sd)) * ps.slit_t;
                                mix_c(&mut ir, &mut ig, &mut ib_c, iris.deep, dark_collar * 0.58);
                                let rim_halo = gauss(ps.sd - 0.070, 0.066) * ps.slit_t;
                                mix_c(&mut ir, &mut ig, &mut ib_c, iris.glow, clamp(rim_halo * 0.46 * glow_mul, 0.0, 0.56));
                                mix_c(&mut ir, &mut ig, &mut ib_c, tapetum, clamp(rim_halo * tapetum_amp * 0.28, 0.0, 0.36));
                            }

                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.crypt, crypt_a * 0.58 * detail);
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.fleck, fleck_a * 0.62 * detail);

                            let caustic_dir = clamp(ca * 0.46 + sa * 0.88, 0.0, 1.0);
                            let caustic = caustic_dir * caustic_dir * gauss(tr - 0.52, 0.32) * glow_mul;
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.glow, clamp(caustic * 0.72, 0.0, 0.88));
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.fleck, clamp(caustic * 0.34 * v_bot, 0.0, 0.52));

                            mix_c(&mut ir, &mut ig, &mut ib_c, flush, flush_amp * (0.14 + 0.16 * fibre.max(0.0) + 0.18 * pulse.max(0.0)));

                            let m_lim_lo = clamp(0.80 - (lim_str - 1.0) * 0.08, 0.64, 0.92);
                            let lim = sstep(m_lim_lo, 0.985, rn + 0.012 * (i_theta * 16.0).sin());
                            mix_c(&mut ir, &mut ig, &mut ib_c, iris.limbus, clamp(lim * 0.95 * lim_str.min(1.05), 0.0, 0.98));

                            let sc = lid_sh * (0.96 + 0.14 * clamp(-(ca + sa) * 0.45, -1.0, 1.0));
                            ir *= sc;
                            ig *= sc;
                            ib_c *= sc;

                            contrast = fibre.abs() * 0.68 + pulse.max(0.0) * 0.25;
                            if lim > 0.54 {
                                iris_reg = CellRegion::Limbus as u8;
                                if rn > 0.93 && rn < 1.01 {
                                    iris_edge = lim;
                                }
                                iris_nx = ca;
                                iris_ny = sa;
                                iris_bg = 0.28;
                            } else if crypt_a > 0.48 {
                                iris_reg = CellRegion::Crypt as u8;
                                iris_bg = 0.20;
                            } else if fleck_a > 0.5 {
                                iris_reg = CellRegion::Fleck as u8;
                                iris_bg = 0.36;
                            } else if col_bump > 0.64 {
                                iris_reg = CellRegion::Collarette as u8;
                                iris_bg = 0.38;
                            } else {
                                iris_reg = CellRegion::Iris as u8;
                                iris_bg = 0.40;
                            }
                            iris_fg = 1.26;
                        }
                    }

                    // Composite smoothly between iris & pupil using analytical AA coverage
                    r = lerp(ir, pr, pupil_cov);
                    g = lerp(ig, pg, pupil_cov);
                    b = lerp(ib_c, pb, pupil_cov);

                    if pupil_cov > 0.5 {
                        if pupil_cov < 0.92 || pf > 0.88 {
                            let rk = if ps.slit_t > 0.25 {
                                1.0 - (pupil_cov - 0.5) * 1.4
                            } else {
                                clamp((pf - 0.88) / 0.12, 0.0, 1.0)
                            };
                            reg = CellRegion::PupilRim as u8;
                            edge_mag = edge_mag.max(clamp(rk, 0.32, 0.92));
                            norm_x = -ps.nx;
                            norm_y = -ps.ny;
                            lum = clamp(0.16 + rk * 0.30 * lid_sh, 0.08, 0.52);
                        } else {
                            reg = CellRegion::Pupil as u8;
                            lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255.0, 0.0, 0.42);
                        }
                        bg_factor = if is_fem { lerp(0.18, 0.04, ps.slit_t) } else { 0.06 };
                        fg_boost = 1.12;
                    } else {
                        reg = iris_reg;
                        bg_factor = iris_bg;
                        fg_boost = iris_fg;
                        edge_mag = edge_mag.max(iris_edge);
                        if iris_edge > 0.0 {
                            norm_x = iris_nx;
                            norm_y = iris_ny;
                        }
                        // Highlight very thin ASCII slit edge even when cell center falls slightly outside
                        if !fc.is_pixel && ps.slit_t > 0.35 && pupil_cov > 0.16 {
                            reg = CellRegion::PupilRim as u8;
                            edge_mag = edge_mag.max(0.68);
                            norm_x = -ps.nx;
                            norm_y = -ps.ny;
                        }
                        dir_x = fc.r_ax[0] * ia + fc.d_ax[0] * ib;
                        dir_y = fc.r_ax[1] * ia + fc.d_ax[1] * ib;
                        lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255.0, 0.0, 1.0);
                    }

                    // ---------------- HUMAN MULTI-LAYERED ANIME-REALISTIC CATCHLIGHTS
                    let moist = clamp((0.82 + pose.moisture * 0.26) * refl, 0.0, 2.2);
                    let spark = prof.sparkle;
                    let is_warm = spark > 0.25 && prof.tear_amount < 0.2;
                    let hi_col = if is_warm { C_WARM_WHITE } else { C_WHITE };

                    let hi = if is_fem {
                        let hx = (un + 0.42) * 0.82 + (vn + 0.34) * 0.57;
                        let hy = -(un + 0.42) * 0.57 + (vn + 0.34) * 0.82;
                        let hd1 = h2(hx / 0.22, hy / 0.145);
                        let main_dot = (1.0 - sstep(0.56, 1.08, hd1)) * 1.12;
                        let main_halo = (-hd1 * hd1 * 0.28).exp() * 0.18;

                        let hd2 = h2((un - 0.42) / 0.098, (vn - 0.34) / 0.088);
                        let sec_dot = (1.0 - sstep(0.50, 1.05, hd2)) * 0.94;
                        let sec_halo = (-hd2 * hd2 * 0.45).exp() * 0.14;

                        let hd3 = h2((un - 0.50) / 0.062, (vn + 0.20) / 0.062);
                        let tri_dot = (1.0 - sstep(0.42, 1.02, hd3)) * (0.68 + spark * 0.45);

                        let hd4 = h2((un + 0.20) / 0.052, (vn + 0.52) / 0.052);
                        let micro_dot = (1.0 - sstep(0.42, 1.02, hd4)) * (0.56 + spark * 0.48);

                        let sky_u = (vn + 0.54 - un * un * 0.24) / 0.095;
                        let sky_arc = (-sky_u * sky_u).exp() * (1.0 - sstep(0.14, 0.58, (un - 0.02).abs())) * 0.18;

                        let love_dot = if spark > 0.15 {
                            (1.0 - sstep(0.35, 1.0, h2(un + 0.34, vn - 0.42) / 0.058)) * spark * 0.65
                        } else {
                            0.0
                        };
                        (main_dot + main_halo + sec_dot + sec_halo + tri_dot + micro_dot + sky_arc + love_dot) * moist
                    } else {
                        let du = un + 0.41;
                        let dv = vn + 0.26;
                        let rx = du * 0.80 + dv * 0.60;
                        let ry = -du * 0.60 + dv * 0.80 + rx * rx * 0.45;
                        let sq = ((rx.abs() / 0.155).powf(2.8) + (ry.abs() / 0.105).powf(2.8)).powf(1.0 / 2.8);
                        let main_win = (1.0 - sstep(0.58, 1.08, sq)) * 1.08;
                        let main_halo = (-sq * sq * 0.32).exp() * 0.16;

                        let hd2 = h2(un - 0.38, vn - 0.30) / 0.068;
                        let sec_pin = (1.0 - sstep(0.42, 1.02, hd2)) * (0.86 + spark * 0.35);
                        let sh_u = (vn + 0.48 - un * un * 0.22) / 0.085;
                        let upper_sheen = (-sh_u * sh_u).exp() * (1.0 - sstep(0.10, 0.48, un.abs())) * 0.14;
                        (main_win + main_halo + sec_pin + upper_sheen) * moist
                    };

                    if hi > 0.005 {
                        mix_c(&mut r, &mut g, &mut b, hi_col, clamp(hi, 0.0, 0.99));
                        if hi > 0.42 {
                            reg = CellRegion::Catchlight as u8;
                            lum = clamp(0.48 + hi * 0.55, 0.0, 1.0);
                            bg_factor = 0.28;
                            fg_boost = 1.2;
                        }
                    }
                } else {
                    // =========================================== ENTITY BIOLOGICAL IRIS
                    let lid_sh = clamp(1.0 - 0.56 * (-d_up / 0.18).exp() - 0.16 * (-d_low / 0.08).exp(), 0.22, 1.0);
                    if pf < 1.0 {
                        r = C_PUPIL[0];
                        g = C_PUPIL[1];
                        b = C_PUPIL[2];
                        let tdx = un - (0.06 - pose.yaw * 0.25);
                        let tdy = vn - (0.14 - pose.pitch * 0.25);
                        let tap = gauss(h2(tdx, tdy), 0.36) * tapetum_amp * lid_sh;
                        let tap_rim = gauss(pf - 0.82, 0.16) * tapetum_amp * 0.42 * lid_sh;
                        mix_c(&mut r, &mut g, &mut b, tapetum, clamp((tap + tap_rim) * 0.62, 0.0, 0.72));
                        if pf > 0.86 {
                            let rk = (pf - 0.86) / 0.14;
                            mix_c(&mut r, &mut g, &mut b, C_RUFF, rk * 0.55);
                            mix_c(&mut r, &mut g, &mut b, iris.centre, rk * 0.22 * lid_sh);
                            reg = CellRegion::PupilRim as u8;
                            edge_mag = edge_mag.max(rk * 0.78);
                            norm_x = -ps.nx;
                            norm_y = -ps.ny;
                            lum = clamp(0.14 + rk * 0.34 * lid_sh, 0.08, 0.56);
                        } else {
                            reg = CellRegion::Pupil as u8;
                            lum = clamp((tap + tap_rim) * 0.58, 0.0, 0.45);
                        }
                        bg_factor = 0.0;
                        fg_boost = 1.15;
                    } else {
                        let d_in = pf - 1.0;
                        let d_out = (1.0 - rn).max(0.001);
                        let tr = clamp(d_in / (d_in + d_out * 0.85), 0.0, 1.0);
                        let (ca, sa) = if rr > 1e-5 { (ia / rr, ib / rr) } else { (1.0, 0.0) };
                        let rt = lerp(0.28, 1.0, tr);
                        let (crypt_a, fleck_a) = sample_iris_lut(tables, ca * rt, sa * rt);

                        let twist = prof.iris_twist * (1.0 - tr * 0.65);
                        let wob = 0.055 * (i_theta * 5.0 + tr * 5.2 + twist * 2.0).sin()
                            + 0.032 * (i_theta * 11.0 - tr * 7.8).sin()
                            + 0.016 * (i_theta * 21.0 + tr * 11.0).sin();
                        let th = i_theta + twist + wob * (1.0 - tr * 0.4);

                        r = iris.centre[0];
                        g = iris.centre[1];
                        b = iris.centre[2];
                        mix_c(&mut r, &mut g, &mut b, iris.base, sstep(0.08, 0.56, tr));
                        mix_c(&mut r, &mut g, &mut b, iris.deep, sstep(0.68, 1.0, tr) * 0.58);

                        let f1 = (th * 64.0 + 3.2 * (i_theta * 9.0 + tr * 8.5).sin()).sin();
                        let f2 = (th * 30.0 - 2.6 * (i_theta * 7.0 - tr * 6.4).sin() + 1.4 * (tr * 22.0).sin()).sin();
                        let f3 = (th * 13.0 + 2.9 * (i_theta * 5.0 + 1.2).sin() - tr * 5.2).sin();
                        let fibre = (f1 * 0.36 + f2 * 0.4 + f3 * 0.24) * clamp(detail, 0.35, 1.5);

                        let pulse = if prof.iris_pulse_amp > 0.01 {
                            (pose.pulse_phase - tr * 14.0 + (i_theta * 4.0).sin() * 0.9).sin() * prof.iris_pulse_amp
                        } else {
                            0.0
                        };

                        if fibre + pulse * 0.45 > 0.0 {
                            mix_c(&mut r, &mut g, &mut b, iris.light, clamp((fibre + pulse * 0.45) * (0.48 + 0.42 * tr), 0.0, 0.92));
                        } else {
                            mix_c(&mut r, &mut g, &mut b, iris.deep, clamp(-(fibre + pulse * 0.45) * 0.72, 0.0, 0.85));
                        }

                        let spoke = (i_theta * 8.0 + 2.0 * (i_theta * 3.0 + 0.9).sin() + twist).sin();
                        if spoke > 0.42 {
                            mix_c(&mut r, &mut g, &mut b, iris.light, (spoke - 0.42) * 0.62 * tr);
                        }

                        let col_r = 0.38
                            + 0.048 * (i_theta * 19.0 + 1.7 * (i_theta * 6.0).sin()).sin()
                            + 0.02 * (i_theta * 43.0).sin();
                        let d_col = tr - col_r;
                        let col_bump = gauss(d_col, 0.042);
                        let lit_side = 0.58 + 0.42 * clamp(-(ca + sa) * 0.72, -1.0, 1.0);
                        mix_c(&mut r, &mut g, &mut b, iris.light, col_bump * 0.52 * lit_side);
                        mix_c(&mut r, &mut g, &mut b, iris.deep, gauss(d_col - 0.072, 0.046) * 0.56);
                        if tr < col_r {
                            mix_c(&mut r, &mut g, &mut b, iris.centre, 0.38 * (1.0 - tr / col_r.max(0.06)));
                        }
                        mix_c(&mut r, &mut g, &mut b, iris.deep, gauss(tr, 0.065) * 0.68);

                        let mut furrow = 0.0_f32;
                        for ring in [0.64_f32, 0.77, 0.88] {
                            furrow += gauss(tr - ring - 0.014 * (i_theta * 11.0 + ring * 19.0).sin(), 0.015)
                                * (0.32 + 0.68 * (i_theta * 5.0 + ring * 9.0).sin().max(0.0));
                        }
                        mix_c(&mut r, &mut g, &mut b, iris.deep, clamp(furrow, 0.0, 1.0) * 0.48 * detail);
                        mix_c(&mut r, &mut g, &mut b, iris.crypt, crypt_a * 0.92 * detail);
                        mix_c(&mut r, &mut g, &mut b, iris.fleck, fleck_a * 0.9 * detail);
                        mix_c(&mut r, &mut g, &mut b, flush, flush_amp * (0.28 + 0.24 * fibre.max(0.0) + 0.22 * pulse.max(0.0)));

                        let caustic_dir = clamp(ca * 0.65 + sa * 0.76, 0.0, 1.0);
                        let caustic = caustic_dir.powf(2.2) * gauss(tr - 0.54, 0.34) * prof.iris_caustic * params.iris_glow * 0.56;
                        if caustic > 0.01 {
                            r += (iris.fleck[0] * 0.72 + flush[0] * 0.28) * caustic;
                            g += (iris.fleck[1] * 0.72 + flush[1] * 0.28) * caustic;
                            b += (iris.fleck[2] * 0.72 + flush[2] * 0.28) * caustic;
                        }

                        let e_lim_lo = clamp(0.84 - (lim_str - 1.0) * 0.08, 0.68, 0.94);
                        let lim = sstep(e_lim_lo, 0.995, rn + 0.018 * (i_theta * 15.0 + 2.0).sin());
                        mix_c(&mut r, &mut g, &mut b, iris.limbus, clamp(lim * 0.92 * lim_str.min(1.08), 0.0, 0.98));

                        let bowl = 0.98 + 0.2 * clamp(-(ca + sa) * 0.65, -1.0, 1.0);
                        let sc = bowl * lid_sh;
                        r *= sc;
                        g *= sc;
                        b *= sc;

                        let ct = twist.cos();
                        let st = twist.sin();
                        let rad_a = ia * ct - ib * st;
                        let rad_b = ia * st + ib * ct;
                        dir_x = fc.r_ax[0] * rad_a + fc.d_ax[0] * rad_b;
                        dir_y = fc.r_ax[1] * rad_a + fc.d_ax[1] * rad_b;
                        contrast = fibre.abs() * 0.68 + pulse.max(0.0) * 0.32;
                        lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255.0, 0.0, 1.0);

                        if lim > 0.58 {
                            reg = CellRegion::Limbus as u8;
                            if rn > 0.935 && rn < 1.01 {
                                edge_mag = edge_mag.max(lim);
                            }
                            norm_x = ca;
                            norm_y = sa;
                            bg_factor = 0.22;
                        } else if crypt_a > 0.46 {
                            reg = CellRegion::Crypt as u8;
                            bg_factor = 0.14;
                        } else if fleck_a > 0.48 {
                            reg = CellRegion::Fleck as u8;
                            lum = clamp(lum + 0.24, 0.0, 1.0);
                            bg_factor = 0.28;
                        } else if col_bump > 0.66 {
                            reg = CellRegion::Collarette as u8;
                            lum = clamp(lum + 0.14, 0.0, 1.0);
                            bg_factor = 0.32;
                        } else {
                            reg = CellRegion::Iris as u8;
                            bg_factor = 0.34;
                        }
                        fg_boost = 1.28;
                    }
                }

                if rn > 0.985 {
                    let edge = 1.0 - sstep(0.985, 1.045, rn);
                    r = lerp(s_r, r, edge);
                    g = lerp(s_g, g, edge);
                    b = lerp(s_b, b, edge);
                    if edge < 0.42 {
                        reg = CellRegion::Limbus as u8;
                        bg_factor = 0.24;
                    }
                }
            }

            // ENTITY corneal catchlights
            if !is_human {
                let ccx = fc.f[0] * 0.46;
                let ccy = fc.f[1] * 0.46;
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
                    let spec_dot = (cnx * HALF[0] + cny * HALF[1] + cnz * HALF[2]).max(0.0);
                    let core = spec_dot.powf(280.0) * 1.45 * w;
                    let halo = spec_dot.powf(36.0) * 0.14 * w;

                    let rxr = 2.0 * cnz * cnx;
                    let ryr = 2.0 * cnz * cny;
                    let wx = 1.0 - sstep(0.08, 0.145, (rxr + 0.54).abs());
                    let wy = 1.0 - sstep(0.13, 0.21, (ryr + 0.46).abs());
                    let mullion = if (rxr + 0.54).abs() < 0.015 || (ryr + 0.46).abs() < 0.013 { 0.35 } else { 1.0 };
                    let win = wx * wy * mullion * 0.62 * w;

                    let pin = (cnx * 0.56 + cny * 0.52 + cnz * 0.64).max(0.0).powf(210.0) * 0.9 * w;
                    if pin > 0.08 {
                        mix_c(&mut r, &mut g, &mut b, C_FILL, clamp(pin * 0.72, 0.0, 0.68));
                    }
                    let hi = (core + halo + win + pin * 0.72) * moist;
                    if hi > 0.05 {
                        mix_c(&mut r, &mut g, &mut b, if prof.sparkle > 0.3 { C_WARM_WHITE } else { C_WHITE }, clamp(hi, 0.0, 0.98));
                        if hi > 0.32 {
                            reg = CellRegion::Catchlight as u8;
                            lum = clamp(0.38 + hi * 0.7, 0.0, 1.0);
                            bg_factor = 0.14;
                            fg_boost = 1.18;
                        }
                    }
                }
            }

            // Wet tear meniscus & pooling
            let pool = pose.tears.pool;
            let pool_band = 0.045 + pool * 0.068;
            if reg != CellRegion::Catchlight as u8 && d_low < pool_band {
                let mut tear = gauss(d_low - 0.012, 0.011) * (0.22 + 0.78 * gauss(x + 0.04, 0.76)) * pose.moisture * refl;
                if pool > 0.05 {
                    let swell = (gauss(ap.t - 0.34, 0.18) * 1.15 + gauss(ap.t - 0.62, 0.16) * 0.68) * pool;
                    let shimmer = 0.78 + 0.22 * (pose.time * 3.8 + x * 18.0).sin();
                    let pool_fill = (1.0 - sstep(0.0, 0.025 + swell * 0.055, d_low)) * swell * shimmer;
                    tear = tear.max(pool_fill * 1.35);
                    let crest = gauss(d_low - (0.018 + swell * 0.042), 0.01) * swell * shimmer * 1.4;
                    tear = tear.max(crest);
                    mix_c(&mut r, &mut g, &mut b, C_FILL, clamp(pool_fill * 0.38, 0.0, 0.45));
                }
                if tear > 0.36 {
                    mix_c(&mut r, &mut g, &mut b, C_WHITE, clamp((tear - 0.28) * 0.88, 0.0, 0.88));
                    reg = CellRegion::Meniscus as u8;
                    lum = clamp(tear * 0.68, 0.26, 0.94);
                    bg_factor = 0.24;
                }
            }

            if is_human && d_up < 0.022 && reg != CellRegion::Catchlight as u8 {
                let rim = 1.0 - d_up / 0.022;
                mix_c(&mut r, &mut g, &mut b, fc.lash_rgb, rim * 0.65);
            }
        } else if is_human {
            if let Some(rig) = &fc.rig {
                let show_brow = params.brow_visible;
                let brow_top = if show_brow {
                    rig.brow.y0.min(rig.brow.y1).min(rig.brow.y2).min(rig.brow.y3) - rig.brow.base_thick
                } else if is_masc {
                    -0.55
                } else {
                    -0.76
                };
                let env_top = brow_top - 0.34;
                let env_bot = if is_fem { 0.92 } else { 0.78 };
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
                    let key = (snx * LIGHT[0] + sny * LIGHT[1] + snz * LIGHT[2]).max(0.0);

                    let mut sh = 0.60 + 0.38 * key;
                    let in_ap_x = ap.in_range;
                    let d_up = ap.upper - y;
                    let d_low = y - ap.lower;

                    let mut crease_line = 0.0_f32;
                    let mut hood_shadow = 0.0_f32;
                    let mut blush_amt = 0.0_f32;

                    let span_env = if in_ap_x {
                        (PI * clamp(ap.t, 0.0, 1.0)).sin().max(0.0).powf(0.68)
                    } else {
                        0.0
                    };

                    if span_env > 0.004 {
                        let d_crease = y - ap.upper_crease;
                        let crease_w = if is_masc { 0.018 } else { 0.014 };
                        let lid_open = 0.28 + 0.72 * pose.lid;
                        crease_line = gauss(d_crease, crease_w) * span_env * lid_open;

                        if d_up >= 0.0 {
                            let lid_band = (ap.upper - ap.upper_crease).max(0.05);
                            if d_crease >= 0.0 {
                                let p = clamp(d_crease / lid_band, 0.0, 1.0);
                                sh += span_env * pose.lid * (0.14 * (PI * p).sin() - 0.16 * p * p);
                            } else {
                                let above = -d_crease;
                                hood_shadow = gauss(above - 0.04, if is_masc { 0.14 } else { 0.12 })
                                    * span_env
                                    * rig.hood_depth
                                    * if is_masc { 0.34 } else { 0.16 }
                                    * lid_open;
                                sh -= hood_shadow;
                                sh += gauss(above - if is_masc { 0.22 } else { 0.26 }, 0.18)
                                    * span_env
                                    * if is_masc { 0.14 } else { 0.10 }
                                    * lid_open;
                            }
                        }

                        if d_low > 0.0 {
                            let cushion_c = ((ap.lower_crease - ap.lower) * 0.45).max(0.05);
                            let cushion = gauss(d_low - cushion_c, 0.065) * span_env * if is_fem { 0.14 } else { 0.07 };
                            let aegyo_shade = gauss(y - ap.lower_crease, 0.028) * span_env * if is_fem { 0.16 } else { 0.09 };
                            sh += cushion - aegyo_shade;
                        }

                        if d_up > -0.02 {
                            blush_amt = gauss(d_up - 0.06, 0.11) * sstep(0.22, 0.88, ap.t) * span_env * if is_fem { 0.32 } else { 0.10 };
                        }
                        if d_low > 0.0 {
                            blush_amt = blush_amt.max(
                                gauss(d_low - 0.035, 0.065) * (0.3 + 0.7 * sstep(0.45, 0.92, ap.t)) * span_env * if is_fem { 0.18 } else { 0.06 },
                            );
                        }
                        sh -= gauss(d_up - 0.012, 0.042) * span_env * (0.12 + 0.08 * pose.lid);
                        sh -= gauss(d_low - 0.012, 0.034) * span_env * 0.09;
                    }

                    if pose.lid < 0.45 && y < ap.lower + 0.04 {
                        let bulge = gauss(h2((x - fc.f[0] * 0.44) / 0.56, (y - (ap.upper - 0.22) - fc.f[1] * 0.24) / 0.34), 1.0);
                        let closed_shade = gauss(y - (ap.upper - 0.02), 0.12) * span_env * 0.08;
                        sh += (1.0 - pose.lid / 0.45) * (bulge * 0.16 - closed_shade);
                    }

                    let dx_out = x - rig.right_x;
                    if dx_out > -0.06 && dx_out < 0.30 {
                        let wt = sstep(-0.06, 0.04, dx_out) * (1.0 - sstep(0.06, 0.30, dx_out));
                        let dy_out = y - (rig.outer_y - dx_out.max(0.0) * 0.12);
                        let tail_shade = gauss(dy_out, 0.07) * wt * if is_fem { 0.24 } else { 0.14 };
                        blush_amt = blush_amt.max(tail_shade);
                        sh -= tail_shade * 0.45;
                    }

                    let grain = (vnoise(x * 9.0 + 11.3, y * 9.0 + 5.7) - 0.5) * 0.028 * detail;
                    sh = clamp(sh + grain, 0.22, 1.16);

                    if sh < 0.45 {
                        r = skin.deep[0]; g = skin.deep[1]; b = skin.deep[2];
                        mix_c(&mut r, &mut g, &mut b, skin.shadow, sh / 0.45);
                    } else if sh < 0.78 {
                        r = skin.shadow[0]; g = skin.shadow[1]; b = skin.shadow[2];
                        mix_c(&mut r, &mut g, &mut b, skin.base, (sh - 0.45) / 0.33);
                    } else {
                        r = skin.base[0]; g = skin.base[1]; b = skin.base[2];
                        mix_c(&mut r, &mut g, &mut b, skin.light, clamp((sh - 0.78) / 0.28, 0.0, 1.0));
                        if sh > 1.0 {
                            mix_c(&mut r, &mut g, &mut b, skin.highlight, clamp((sh - 1.0) * 3.0, 0.0, 0.65));
                        }
                    }

                    mix_c(&mut r, &mut g, &mut b, skin.blush, clamp(blush_amt, 0.0, 0.42));
                    mix_c(&mut r, &mut g, &mut b, skin.crease, clamp(crease_line * if is_masc { 0.78 } else { 0.68 }, 0.0, 0.85));
                    mix_c(&mut r, &mut g, &mut b, skin.shadow, clamp(hood_shadow * 0.65, 0.0, 0.55));
                    if prof.sparkle > 0.2 && prof.tear_amount < 0.1 {
                        mix_c(&mut r, &mut g, &mut b, skin.blush, prof.sparkle * 0.16 * (1.0 - sstep(0.1, 0.7, h2(x * 0.6, (y - 0.22) * 1.1))));
                    }

                    let mut is_liner = false;
                    let mut liner_cov = 0.0_f32;
                    let mut liner_dx = 1.0_f32;
                    let mut liner_dy = 0.0_f32;
                    let ll_mul = clamp(params.lash_line, 0.2, 1.7);

                    if in_ap_x {
                        let u_t = clamp(ap.t, 0.0, 1.0);
                        let lid_thin = lerp(0.66, 1.0, pose.lid) * ll_mul;
                        let u_thick = if is_masc {
                            lerp(0.026, 0.056, sstep(0.02, 0.38, u_t)) * (1.0 - 0.22 * sstep(0.84, 1.0, u_t))
                        } else {
                            lerp(0.020, 0.072, sstep(0.04, 0.56, u_t))
                                * (0.94 + 0.22 * sstep(0.68, 0.90, u_t))
                                * (1.0 - 0.22 * sstep(0.90, 1.0, u_t))
                        } * lid_thin;
                        if d_up >= -0.012 && d_up < u_thick * 1.45 {
                            let lc = 1.0 - sstep(u_thick * 0.48, u_thick * 1.25, (d_up - u_thick * 0.36).abs());
                            if lc > 0.05 {
                                liner_cov = liner_cov.max(lc * (0.88 + 0.12 * sstep(0.12, 0.65, u_t)));
                                liner_dx = 1.0;
                                liner_dy = ap.upper_slope;
                            }
                        }
                        let l_thick = (if is_masc { 0.018 } else { 0.022 }) * (0.5 + 0.5 * ll_mul);
                        let l_vis = if is_masc { 0.52 * sstep(0.16, 0.78, u_t) } else { 0.68 * sstep(0.18, 0.84, u_t) };
                        if d_low >= -0.008 && d_low < l_thick * 1.65 && l_vis > 0.05 && pose.lid > 0.08 {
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

                    let wing_mul = clamp(params.wing_length, 0.0, 1.6);
                    let dx_w = x - rig.right_x;
                    if wing_mul > 0.02 && dx_w >= -0.04 && dx_w < (if is_fem { 0.30 } else { 0.15 }) * wing_mul {
                        let lid_thin = lerp(0.66, 1.0, pose.lid) * ll_mul;
                        let w_len = (if is_fem { 0.27 } else { 0.13 }) * wing_mul;
                        let wt = clamp((dx_w + 0.04) / (w_len + 0.04), 0.0, 1.0);
                        let wing_start_thick = (if is_fem { 0.062 } else { 0.036 }) * lid_thin;
                        let wing_y = rig.u[3].y
                            - wing_start_thick * 0.32 * (1.0 - wt)
                            - if is_fem { (wt * 0.065 + wt * wt * 0.105) * wing_mul } else { wt * 0.022 * wing_mul };
                        let wing_thick = wing_start_thick * (1.0 - wt).powf(1.25);
                        let wy = (y - wing_y).abs();
                        if wy < wing_thick * 1.35 {
                            let wc = (1.0 - sstep(wing_thick * 0.28, wing_thick * 1.28, wy)) * (1.0 - wt * 0.18);
                            if wc > liner_cov {
                                liner_cov = wc;
                                liner_dx = 1.0;
                                liner_dy = if is_fem { -0.58 } else { -0.18 };
                            }
                        }
                    }

                    if liner_cov > 0.06 {
                        mix_c(&mut r, &mut g, &mut b, fc.lash_rgb, clamp(liner_cov * 0.96, 0.0, 0.98));
                        if liner_cov > 0.36 {
                            is_liner = true;
                        }
                    }

                    let mut brow_cov = 0.0_f32;
                    let mut brow_dx = 1.0_f32;
                    let mut brow_dy = 0.0_f32;
                    if show_brow {
                        let (bc, bdx, bdy, bt) = brow_coverage_at(x, y, rig);
                        if bc > 0.03 {
                            let diag = x * 0.88 + y * 0.48;
                            let fine = vnoise(diag * 34.0 + bt * 4.0, y * 14.0);
                            let hair = 0.86 + 0.14 * fine;
                            let head_feather = lerp(0.58, 1.0, sstep(0.02, 0.24, bt));
                            brow_cov = clamp(bc * hair * head_feather * if is_masc { 0.92 } else { 0.80 }, 0.0, 0.95);
                            brow_dx = bdx;
                            brow_dy = bdy;
                            mix_c(&mut r, &mut g, &mut b, fc.brow_rgb, brow_cov);
                        }
                    }

                    let scov = if self.strand_kind[sub_idx] == 3 { self.strand_cov[sub_idx] } else { 0.0 };
                    if scov > 0.08 {
                        mix_c(&mut r, &mut g, &mut b, fc.lash_rgb, clamp(scov * 0.92, 0.0, 0.96));
                    }

                    // Keep straight (unpremultiplied) RGB in Pixel RGB mode to avoid dark fringe ringing on light/colored backdrops!
                    let edge_fade = skin_alpha.powf(0.92);
                    if !fc.is_pixel {
                        r *= edge_fade;
                        g *= edge_fade;
                        b *= edge_fade;
                    }

                    lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255.0, 0.0, 1.0);
                    if is_liner || scov > 0.34 {
                        reg = CellRegion::Lash as u8;
                        dir_x = if scov > 0.34 { self.strand_dx[sub_idx] } else { liner_dx };
                        dir_y = if scov > 0.34 { self.strand_dy[sub_idx] } else { liner_dy };
                        contrast = liner_cov.max(scov);
                        bg_factor = 0.42 * edge_fade;
                        fg_boost = 1.1;
                    } else if brow_cov > 0.30 {
                        reg = CellRegion::Brow as u8;
                        dir_x = brow_dx;
                        dir_y = brow_dy;
                        contrast = brow_cov;
                        bg_factor = 0.38 * edge_fade;
                        fg_boost = 1.05;
                    } else if crease_line > 0.46 {
                        reg = CellRegion::Sulcus as u8;
                        dir_x = 1.0;
                        dir_y = ap.upper_slope;
                        bg_factor = 0.28 * edge_fade;
                    } else {
                        reg = CellRegion::Skin as u8;
                        bg_factor = 0.28 * edge_fade;
                        fg_boost = 1.04;
                    }
                } else {
                    let sp = self.spore_cov[sub_idx];
                    if sp > 0.16 {
                        let sv = 0.42 + sp * 0.58;
                        r = lerp(iris.light[0], 210.0, 0.45) * sv * 0.62;
                        g = lerp(iris.light[1], 210.0, 0.45) * sv * 0.62;
                        b = lerp(iris.light[2], 220.0, 0.45) * sv * 0.62;
                        reg = CellRegion::Spore as u8;
                        lum = sp * 0.56;
                        alpha = sp * 0.48;
                    }
                }
            }
        } else {
            // ===================================================== ENTITY MANTLE + VOID
            let rad = h2(x, y);
            let theta = y.atan2(x);
            let outer_r = if rad < 2.35 { self.sample_mantle_r(theta) } else { 1.0 };
            let u_body = rad / outer_r;

            if u_body > 1.015 {
                let scov = self.strand_cov[sub_idx];
                if scov > 0.1 {
                    let is_cilium = self.strand_kind[sub_idx] == 1;
                    let a = clamp(scov, 0.0, 1.0);
                    let fade = clamp(1.0 - (u_body - 1.0) * 1.15, 0.22, 1.0);
                    r = org.cilia[0]; g = org.cilia[1]; b = org.cilia[2];
                    mix_c(&mut r, &mut g, &mut b, org.ridge, 0.26);
                    mix_c(&mut r, &mut g, &mut b, flush, flush_amp * if is_cilium { 0.42 } else { 0.3 });
                    let vis = (0.48 + 0.78 * a) * fade * if is_cilium { 1.02 } else { 0.92 };
                    r *= vis; g *= vis; b *= vis;
                    reg = if is_cilium { CellRegion::Cilia as u8 } else { CellRegion::Filament as u8 };
                    lum = clamp(a * fade * if is_cilium { 0.78 } else { 0.62 }, 0.12, 0.92);
                    dir_x = self.strand_dx[sub_idx];
                    dir_y = self.strand_dy[sub_idx];
                    bg_factor = 0.0;
                    fg_boost = 1.05;
                    alpha = clamp(a * fade, 0.0, 1.0);
                } else {
                    let sp = self.spore_cov[sub_idx];
                    if sp > 0.16 {
                        let sv = 0.42 + sp * 0.58;
                        r = lerp(org.cilia[0], flush[0], flush_amp * 0.35 + 0.12) * sv * 0.72;
                        g = lerp(org.cilia[1], flush[1], flush_amp * 0.35 + 0.12) * sv * 0.72;
                        b = lerp(org.cilia[2], flush[2], flush_amp * 0.35 + 0.12) * sv * 0.72;
                        reg = CellRegion::Spore as u8;
                        lum = sp * 0.62;
                        alpha = sp * 0.58;
                    }
                }
            } else {
                let in_ap_x = ap.in_range;
                let is_upper_hood = in_ap_x && y <= ap.upper && y >= ap.upper_crease;
                let is_lower_hood = in_ap_x && y >= ap.lower && y <= ap.lower_crease;
                let ca = theta.cos();
                let sa = theta.sin();

                let edge_alpha = 1.0 - sstep(0.93, 1.025, u_body);
                if edge_alpha > 0.01 {
                    is_body = true;
                    alpha = edge_alpha;
                    let d_up = ap.upper - y;
                    let d_low = y - ap.lower;
                    let tension = clamp(prof.hood_tension * params.hood_depth, 0.0, 1.4);

                    let dome = clamp(u_body, 0.0, 1.0);
                    let mut nx = ca * dome * 0.88;
                    let mut ny = sa * dome * 0.88;
                    let mut nz = (1.0 - nx * nx - ny * ny).max(0.08).sqrt();

                    let pleat_count = 30.0;
                    let pleat_warp = fbm2(x * 2.6 + 5.1, y * 2.6 + 11.3) * 1.4;
                    let pleat = (theta * pleat_count + pleat_warp).sin();
                    let pleat2 = (theta * 15.0 - pleat_warp * 0.7 + 1.4).sin();
                    let pleat_mask = sstep(0.42, 0.74, u_body) * (1.0 - sstep(0.88, 1.0, u_body));
                    let pleat_amp = (0.14 + tension * 0.24)
                        * pleat_mask
                        * clamp(detail, 0.4, 1.5)
                        * clamp(params.mantle_pleats, 0.15, 1.7);

                    let outer_crest = gauss(u_body - 0.84, 0.075);
                    let mid_sulcus = gauss(u_body - 0.71, 0.055);
                    let inner_crest = if in_ap_x {
                        gauss(y - ap.upper_crease, 0.048) * ap.su + gauss(y - ap.lower_crease, 0.048) * ap.sl
                    } else {
                        0.0
                    };
                    let crease_groove = if in_ap_x {
                        gauss(y - ap.upper_crease, 0.022) * clamp(ap.su * 1.5, 0.0, 1.0) * (0.45 + 0.55 * pose.lid)
                            + gauss(y - ap.lower_crease, 0.024) * clamp(ap.sl * 1.5, 0.0, 1.0) * (0.45 + 0.55 * pose.lid)
                    } else {
                        0.0
                    };

                    let d_pleat = (theta * pleat_count + pleat_warp).cos() * pleat_amp * 1.1;
                    nx += -sa * d_pleat + ca * (outer_crest * 0.28 - mid_sulcus * 0.26);
                    ny += ca * d_pleat + sa * (outer_crest * 0.28 - mid_sulcus * 0.26);
                    let nl = (nx * nx + ny * ny + nz * nz).sqrt().max(1e-5);
                    nx /= nl; ny /= nl; nz /= nl;

                    let key = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]).max(0.0);
                    let rim = (1.0 - nz).max(0.0).powf(1.8) * (0.38 + 0.62 * (nx * RIM[0] + ny * RIM[1] + nz * RIM[2]).max(0.0));
                    let spec_dot_m = (nx * HALF[0] + ny * HALF[1] + nz * HALF[2]).max(0.0);
                    let s2 = spec_dot_m * spec_dot_m;
                    let s4 = s2 * s2;
                    let s8 = s4 * s4;
                    let spec = s8 * s4 * (0.24 + pose.moisture * 0.14) * refl;

                    let mut sh = 0.26 + 0.62 * key + rim * 0.56;
                    sh += (pleat * 0.65 + pleat2 * 0.35) * pleat_amp * 0.72;
                    sh += outer_crest * 0.16 - mid_sulcus * 0.2 - inner_crest * 0.09 - crease_groove * 0.3;

                    let mut hood_mask = 0.0_f32;
                    if is_upper_hood {
                        let p = clamp((y - ap.upper_crease) / (ap.upper - ap.upper_crease).max(0.03), 0.0, 1.0);
                        hood_mask = clamp(ap.su * 1.9, 0.0, 1.0);
                        let bulge = gauss(h2((x - fc.f[0] * 0.46) / 0.62, (p - 0.52 - fc.f[1] * 0.3) / 0.62), 1.0);
                        sh += hood_mask * (-0.08 + 0.18 * (PI * p).sin() - 0.2 * p * p * p + 0.14 * bulge);
                        if pose.lid < 0.35 {
                            sh -= (1.0 - pose.lid / 0.35) * 0.06 * (x * 16.0 + pleat_warp * 0.6).sin().abs() * p;
                        }
                    } else if is_lower_hood {
                        let p = clamp((y - ap.lower) / (ap.lower_crease - ap.lower).max(0.03), 0.0, 1.0);
                        hood_mask = clamp(ap.sl * 1.9, 0.0, 1.0);
                        sh += hood_mask * (0.14 * (PI * clamp(p * 1.12, 0.0, 1.0)).sin() - 0.12 * p);
                    }

                    let cleft_l = gauss(h2((x - ap.left_x + 0.1) / 0.24, (y - ap.midline) / 0.065), 1.0);
                    let cleft_r = gauss(h2((x - ap.right_x - 0.1) / 0.24, (y - ap.midline) / 0.065), 1.0);
                    let cleft = cleft_l.max(cleft_r);
                    sh -= cleft * 0.42;
                    sh *= 0.42 + 0.58 * (1.0 - sstep(0.84, 1.01, u_body));
                    sh += (fbm2(x * 4.2 + 19.3, y * 4.2 + 7.7) - 0.5) * 0.14 * detail;

                    sh = clamp(sh, 0.0, 1.25);
                    if sh < 0.42 {
                        r = org.deep[0]; g = org.deep[1]; b = org.deep[2];
                        mix_c(&mut r, &mut g, &mut b, org.shadow, sh / 0.42);
                    } else if sh < 0.78 {
                        r = org.shadow[0]; g = org.shadow[1]; b = org.shadow[2];
                        mix_c(&mut r, &mut g, &mut b, org.base, (sh - 0.42) / 0.36);
                    } else {
                        r = org.base[0]; g = org.base[1]; b = org.base[2];
                        mix_c(&mut r, &mut g, &mut b, org.light, clamp((sh - 0.78) / 0.36, 0.0, 1.0));
                    }

                    let chroma_wave = fbm2(x * 3.1 - pose.time * 0.12, y * 3.1 + pose.time * 0.08);
                    if chroma_wave > 0.48 {
                        let cm = (chroma_wave - 0.48) * 1.65;
                        mix_c(&mut r, &mut g, &mut b, org.chroma, clamp(cm * 0.48, 0.0, 0.55));
                        mix_c(&mut r, &mut g, &mut b, flush, clamp(cm * flush_amp * 0.62, 0.0, 0.68));
                    }
                    mix_c(&mut r, &mut g, &mut b, flush, flush_amp * (0.14 + outer_crest * 0.18 + hood_mask * 0.12));
                    mix_c(&mut r, &mut g, &mut b, org.sulcus, clamp(mid_sulcus * 0.48 + crease_groove * 0.62 + cleft * 0.72, 0.0, 0.85));

                    let mut pap_hit = 0.0_f32;
                    if u_body > 0.6 && u_body < 0.96 {
                        for (k, pa) in tables.papillae.iter().enumerate() {
                            let dx = x - self.papilla_x[k];
                            let dy = y - self.papilla_y[k];
                            let pr = pa.r;
                            if dx.abs() > pr * 1.4 || dy.abs() > pr * 1.4 {
                                continue;
                            }
                            let pd = h2(dx, dy) / pr;
                            if pd < 1.2 {
                                pap_hit = pap_hit.max((1.0 - sstep(0.2, 1.15, pd)) * pa.bright);
                            }
                        }
                    }
                    if pap_hit > 0.08 {
                        mix_c(&mut r, &mut g, &mut b, org.ridge, pap_hit * 0.62);
                        mix_c(&mut r, &mut g, &mut b, flush, pap_hit * flush_amp * 0.42);
                    }
                    if spec > 0.05 {
                        mix_c(&mut r, &mut g, &mut b, org.ridge, clamp(spec * (0.65 + outer_crest * 0.6 + hood_mask * 0.45), 0.0, 0.92));
                    }
                    if rim > 0.18 {
                        mix_c(&mut r, &mut g, &mut b, org.ridge, clamp((rim - 0.18) * 0.55, 0.0, 0.5));
                    }

                    let mut is_margin = false;
                    if in_ap_x {
                        let on_up = d_up >= -0.008 && d_up < fc.edge_band * 1.45;
                        let on_low = d_low >= -0.008 && d_low < fc.edge_band * 1.45;
                        if on_up || on_low {
                            let d = if on_up { d_up.max(0.0) } else { d_low.max(0.0) };
                            let lip = gauss(d - 0.008, 0.024) * clamp((if on_up { ap.su } else { ap.sl }) * 2.6, 0.22, 1.0);
                            mix_c(&mut r, &mut g, &mut b, org.deep, lip * 0.78);
                            let lip_shine = gauss(d - 0.038, 0.018) * if on_up { ap.su } else { ap.sl };
                            mix_c(&mut r, &mut g, &mut b, org.ridge, lip_shine * 0.45);
                            if d < fc.edge_band * 0.95 {
                                is_margin = true;
                                edge_mag = edge_mag.max(1.0 - d / (fc.edge_band * 0.95));
                                let slope = if on_up { ap.upper_slope } else { ap.lower_slope };
                                let sl_len = h2(slope, 1.0);
                                norm_x = (if on_up { slope } else { -slope }) / sl_len;
                                norm_y = (if on_up { -1.0 } else { 1.0 }) / sl_len;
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

                    if !fc.is_pixel {
                        let ef = 0.55 + 0.45 * edge_alpha;
                        r *= ef; g *= ef; b *= ef;
                    }
                    lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255.0, 0.0, 1.0);
                    contrast = pleat.abs() * pleat_mask * 0.85;
                    dir_x = ca;
                    dir_y = sa;
                    bg_factor = 0.2 * edge_alpha;
                    fg_boost = 1.12;

                    if is_margin {
                        reg = CellRegion::LidMargin as u8;
                    } else if pap_hit > 0.68 || spec > 0.42 {
                        reg = CellRegion::MantleRidge as u8;
                        lum = clamp(lum + 0.08, 0.0, 0.9);
                        bg_factor = 0.24 * edge_alpha;
                    } else if crease_groove > 0.42 || cleft > 0.52 || mid_sulcus > 0.72 {
                        reg = CellRegion::Sulcus as u8;
                        dir_x = -sa;
                        dir_y = ca;
                        bg_factor = 0.14 * edge_alpha;
                    } else if hood_mask > 0.2 {
                        reg = CellRegion::Lid as u8;
                        dir_x = -sa;
                        dir_y = ca;
                    } else {
                        reg = CellRegion::Mantle as u8;
                    }

                    let scov = self.strand_cov[sub_idx];
                    if scov > 0.24 && u_body > 0.72 {
                        let k = clamp((scov - 0.24) * 1.1, 0.0, 1.0);
                        mix_c(&mut r, &mut g, &mut b, org.cilia, k * 0.78);
                        mix_c(&mut r, &mut g, &mut b, org.ridge, k * 0.2);
                        if scov > 0.38 {
                            reg = CellRegion::Cilia as u8;
                            dir_x = self.strand_dx[sub_idx];
                            dir_y = self.strand_dy[sub_idx];
                            lum = clamp(lum + 0.22 * k, 0.25, 0.96);
                        }
                    }
                }
            }
        }

        // Animated falling teardrops (sadness)
        if !pose.tears.drops.is_empty() && y > -0.1 {
            for d in &pose.tears.drops {
                for tp in &d.trail {
                    let tdx = x - tp.x;
                    let tdy = y - tp.y;
                    if tdx.abs() > 0.035 || tdy.abs() > 0.045 {
                        continue;
                    }
                    let td = h2(tdx / 0.022, tdy / 0.042);
                    if td < 1.0 {
                        let ta = (1.0 - td) * tp.a * 0.62 * refl;
                        r = lerp(r, 224.0, ta);
                        g = lerp(g, 240.0, ta);
                        b = lerp(b, 254.0, ta);
                        alpha = alpha.max(ta * 0.9);
                        if reg == CellRegion::Void as u8 && ta > 0.1 {
                            reg = CellRegion::Tear as u8;
                            lum = lum.max(ta * 1.25);
                        }
                    }
                }

                let dx = x - d.x;
                let dy = y - d.y;
                let ry = d.radius * d.stretch;
                if dx.abs() > d.radius * 1.5 || dy.abs() > ry * 1.5 {
                    continue;
                }
                let ny = dy / ry;
                let taper = clamp(1.0 + ny * 0.42, 0.28, 1.22);
                let dd = h2(dx / (d.radius * taper), ny);
                if dd < 1.12 {
                    let body = (1.0 - sstep(0.55, 1.1, dd)) * d.alpha;
                    let bot_rim = gauss(dd - 0.94, 0.14) * clamp(ny, 0.0, 1.0) * d.alpha * 0.26;
                    let sc = 1.0 - bot_rim * 0.35;
                    r *= sc; g *= sc; b *= sc;
                    r = lerp(r, 210.0, body * 0.38);
                    g = lerp(g, 234.0, body * 0.44);
                    b = lerp(b, 252.0, body * 0.52);
                    let spec = gauss(h2((dx + d.radius * 0.28) / (d.radius * 0.32), (dy + ry * 0.10) / (ry * 0.28)), 1.0)
                        * d.alpha
                        * refl;
                    let bounce = gauss(dd - 0.62, 0.24) * clamp(ny + 0.15, 0.0, 1.0) * d.alpha * 0.62 * refl;
                    mix_c(&mut r, &mut g, &mut b, C_WHITE, clamp(spec * 0.98 + bounce, 0.0, 0.99));
                    is_body = true;
                    alpha = alpha.max(clamp(body * 0.9 + spec, 0.0, 1.0));
                    reg = CellRegion::Tear as u8;
                    lum = clamp(0.32 + body * 0.35 + spec * 0.65 + bounce * 0.3, 0.18, 0.98);
                    bg_factor = 0.26;
                    fg_boost = 1.22;
                }
            }
        }

        if is_body {
            r *= pose.exposure;
            g *= pose.exposure;
            b *= pose.exposure;
            lum = clamp(lum * pose.exposure, 0.0, 1.0);
        }

        SampleOut {
            r,
            g,
            b,
            region: reg,
            lum,
            edge_mag,
            dir_x,
            dir_y,
            norm_x,
            norm_y,
            contrast,
            bg_factor,
            fg_boost,
            is_body,
            alpha,
        }
    }

    /// Computes the entire terminal cell grid (ASCII) or Pixel RGB buffer (Halfblock 2×Y / HD).
    pub fn shade(&mut self, cols: usize, rows: usize, view: RenderView, pose: &EyePose, config: &EyeConfig) {
        let tables = static_tables();
        let is_pixel = config.render_style == RenderStyleId::Pixel;
        let is_hd = is_pixel && config.pixel_mode == PixelSubMode::Hd;
        self.last_was_pixel = is_pixel;
        self.view = view;

        let is_human = config.anatomy.is_human();
        let is_masc = config.anatomy == AnatomyId::Masculine;
        let is_fem = config.anatomy == AnatomyId::Feminine;
        let params = *config.active_params();

        if is_human {
            let denom_h = if params.brow_visible { if is_fem { 2.98 } else { 2.72 } } else { 2.38 };
            self.scale = (view.w / 4.28).min(view.h / denom_h) * view.zoom;
            self.cx = view.w * 0.5 + pose.tremor_x * self.scale * 0.4;
            let cy_f = if params.brow_visible { if is_fem { 0.555 } else { 0.54 } } else { 0.505 };
            self.cy = view.h * cy_f + pose.tremor_y * self.scale * 0.4 + pose.breath * 2.0;
        } else {
            self.scale = (view.w / 4.25).min(view.h / 2.68) * view.zoom;
            self.cx = view.w * 0.5 + pose.tremor_x * self.scale * 0.45 + (pose.time * 0.37).sin() * 2.4;
            self.cy = view.h * 0.5 + pose.tremor_y * self.scale * 0.45 + pose.breath * 4.2;
        }
        self.scale = self.scale.max(8.0);

        let (grid_cols, grid_rows, pw, ph, step_x, step_y) = if is_hd {
            let target_px = clamp(view.cell_w * 0.44, 2.0, 5.2);
            let pw = clamp((view.w / target_px).floor(), 48.0, 420.0) as usize;
            let mut ph = clamp((view.h / target_px).floor(), 28.0, 260.0) as usize;
            if ph & 1 == 1 {
                ph -= 1;
            }
            let ph = ph.max(2);
            self.ox = 0.0;
            self.oy = 0.0;
            (pw, ph / 2, pw, ph, view.w / pw as f32, view.h / ph as f32)
        } else {
            let cols = cols.max(8);
            let rows = rows.max(4);
            let sub_y = if is_pixel { 2 } else { 1 };
            self.ox = (view.w - cols as f32 * view.cell_w) * 0.5;
            self.oy = (view.h - rows as f32 * view.cell_h) * 0.5;
            (cols, rows, cols, rows * sub_y, view.cell_w, view.cell_h / sub_y as f32)
        };

        self.step_x = step_x;
        self.step_y = step_y;
        self.ensure_grid(grid_cols, grid_rows);
        self.ensure_samples(pw, ph, is_pixel);

        let iris = IRISES[config.iris_id.min(IRISES.len() - 1)];
        let org = ORGANISMS[config.organism_id.min(ORGANISMS.len() - 1)];
        let skin = SKINS[config.skin_id.min(SKINS.len() - 1)];
        let (lash_rgb, brow_rgb) = resolve_lash_brow(config.lash_color_id, &skin);
        let (void_bg, halo_bg) = resolve_void_bg(config);

        let (sy, cy) = pose.yaw.sin_cos();
        let (sp, cp) = pose.pitch.sin_cos();
        let f = [sy * cp, sp, cy * cp];
        let r_ax = [cy, 0.0, -sy];
        let d_ax = [
            f[1] * r_ax[2] - f[2] * r_ax[1],
            f[2] * r_ax[0] - f[0] * r_ax[2],
            f[0] * r_ax[1] - f[1] * r_ax[0],
        ];

        let rig = if is_human { Some(build_human_rig(config.anatomy, &params, pose)) } else { None };
        let inv_scale = 1.0 / self.scale;
        let cell_world_x = step_x * inv_scale;
        let cell_world_y = step_y * inv_scale;

        let fc = FrameCtx {
            anatomy: config.anatomy,
            is_human,
            is_masc,
            is_fem,
            is_pixel,
            rig,
            params,
            iris,
            org,
            skin,
            lash_rgb,
            brow_rgb,
            f,
            r_ax,
            d_ax,
            cell_world_x,
            cell_world_y,
            edge_band: (cell_world_x.max(cell_world_y) * 1.15).max(if is_hd { 0.016 } else { 0.028 }),
            refl: clamp(config.reflections, 0.0, 2.0),
            detail: clamp(config.detail, 0.25, 1.8),
            iris_r: rig.map(|rg| rg.iris_r).unwrap_or(IRIS_R_ENTITY * params.iris_size),
            iris_oval: rig.map(|rg| rg.iris_oval).unwrap_or(params.iris_oval),
            iris_y_off: rig.map(|rg| rg.iris_y_offset).unwrap_or(0.0),
        };

        self.rasterise(tables, pw, ph, self.ox, self.oy, step_x, step_y, pose, config, &fc);

        // Precompute per-column world x and aperture curves
        self.col_x.clear();
        self.col_ap.clear();
        self.col_x.reserve(pw);
        self.col_ap.reserve(pw);
        for c in 0..pw {
            let x = (self.ox + (c as f32 + 0.5) * step_x - self.cx) * inv_scale;
            self.col_x.push(x);
            let ap = if let Some(rg) = &rig {
                human_aperture_at(x, rg, pose)
            } else {
                entity_aperture_at(x, pose, &params)
            };
            self.col_ap.push(ap);
        }

        let bright = config.brightness;
        let contr = config.contrast;
        let sat = config.saturation;
        let color_mode = config.color_mode;

        if is_pixel {
            for sr in 0..ph {
                let y = (self.oy + (sr as f32 + 0.5) * step_y - self.cy) * inv_scale;
                let row_off = sr * pw;
                for c in 0..pw {
                    let si = row_off + c;
                    let x = self.col_x[c];
                    let ap = self.col_ap[c];
                    let out = self.sample_point(tables, x, y, si, &ap, pose, &fc);
                    let o = si * 3;
                    self.pixel_reg[si] = out.region;
                    let bg_base = Self::backdrop_at(x, y, void_bg, halo_bg);
                    if out.region == CellRegion::Void as u8 || out.alpha <= 0.005 {
                        self.pixel_rgb[o] = clamp_u8(bg_base[0]);
                        self.pixel_rgb[o + 1] = clamp_u8(bg_base[1]);
                        self.pixel_rgb[o + 2] = clamp_u8(bg_base[2]);
                        self.pixel_reg[si] = CellRegion::Void as u8;
                        continue;
                    }
                    let a = clamp(out.alpha, 0.0, 1.0);
                    let adj = apply_tone_adjust(out.r, out.g, out.b, bright, contr, sat);
                    let reg_enum = unsafe { core::mem::transmute::<u8, CellRegion>(out.region.min(24)) };
                    let (fg_c, _) = transform_color(adj[0], adj[1], adj[2], color_mode, reg_enum, c, sr, false);
                    self.pixel_rgb[o] = clamp_u8(lerp(bg_base[0], fg_c[0], a));
                    self.pixel_rgb[o + 1] = clamp_u8(lerp(bg_base[1], fg_c[1], a));
                    self.pixel_rgb[o + 2] = clamp_u8(lerp(bg_base[2], fg_c[2], a));
                }
            }

            if config.pixel_aa && pw > 4 && ph > 4 {
                self.pixel_tmp.copy_from_slice(&self.pixel_rgb);
                let stride = pw * 3;
                for sr in 1..(ph - 1) {
                    let r_off = sr * pw;
                    for c in 1..(pw - 1) {
                        let si = r_off + c;
                        let reg = self.pixel_reg[si];
                        if reg == CellRegion::Catchlight as u8
                            || reg == CellRegion::Tear as u8
                            || reg == CellRegion::Void as u8
                            || reg == CellRegion::Pupil as u8
                            || reg == CellRegion::PupilRim as u8
                        {
                            continue;
                        }
                        let o = si * 3;
                        let l = o - 3;
                        let r = o + 3;
                        let u = o - stride;
                        let d = o + stride;
                        let cr = self.pixel_rgb[o] as i32;
                        let cg = self.pixel_rgb[o + 1] as i32;
                        let cb = self.pixel_rgb[o + 2] as i32;
                        let diff_l = (cr - self.pixel_rgb[l] as i32).abs()
                            + (cg - self.pixel_rgb[l + 1] as i32).abs()
                            + (cb - self.pixel_rgb[l + 2] as i32).abs();
                        let diff_r = (cr - self.pixel_rgb[r] as i32).abs()
                            + (cg - self.pixel_rgb[r + 1] as i32).abs()
                            + (cb - self.pixel_rgb[r + 2] as i32).abs();
                        let diff_u = (cr - self.pixel_rgb[u] as i32).abs()
                            + (cg - self.pixel_rgb[u + 1] as i32).abs()
                            + (cb - self.pixel_rgb[u + 2] as i32).abs();
                        let diff_d = (cr - self.pixel_rgb[d] as i32).abs()
                            + (cg - self.pixel_rgb[d + 1] as i32).abs()
                            + (cb - self.pixel_rgb[d + 2] as i32).abs();
                        let max_diff = diff_l.max(diff_r).max(diff_u).max(diff_d);
                        if max_diff > 28 && max_diff < 520 {
                            let w = clamp((max_diff - 28) as f32 / 360.0, 0.0, 0.28);
                            let avg_r = (self.pixel_rgb[l] as f32 + self.pixel_rgb[r] as f32 + self.pixel_rgb[u] as f32 + self.pixel_rgb[d] as f32) * 0.25;
                            let avg_g = (self.pixel_rgb[l + 1] as f32 + self.pixel_rgb[r + 1] as f32 + self.pixel_rgb[u + 1] as f32 + self.pixel_rgb[d + 1] as f32) * 0.25;
                            let avg_b = (self.pixel_rgb[l + 2] as f32 + self.pixel_rgb[r + 2] as f32 + self.pixel_rgb[u + 2] as f32 + self.pixel_rgb[d + 2] as f32) * 0.25;
                            self.pixel_tmp[o] = clamp_u8(cr as f32 + (avg_r - cr as f32) * w);
                            self.pixel_tmp[o + 1] = clamp_u8(cg as f32 + (avg_g - cg as f32) * w);
                            self.pixel_tmp[o + 2] = clamp_u8(cb as f32 + (avg_b - cb as f32) * w);
                        }
                    }
                }
                self.pixel_rgb.copy_from_slice(&self.pixel_tmp);
            }

            // Write RGBA buffer directly for instant ImageData blit
            let sn = pw * ph;
            self.rgba_w = pw;
            self.rgba_h = ph;
            self.rgba.resize(sn * 4, 255);
            for i in 0..sn {
                let s = i * 3;
                let d = i * 4;
                self.rgba[d] = self.pixel_rgb[s];
                self.rgba[d + 1] = self.pixel_rgb[s + 1];
                self.rgba[d + 2] = self.pixel_rgb[s + 2];
                self.rgba[d + 3] = 255;
            }

            // Pack paired (top, bottom) half-pixels into ANSI half-block glyphs ▀ / ▄
            // Check void BEFORE adding Bayer dithering (fixes void-dither flicker bug!).
            let do_dither = config.pixel_dither && !is_hd;
            for row in 0..grid_rows {
                let top_off = row * 2 * grid_cols;
                let bot_off = (row * 2 + 1) * grid_cols;
                let cell_off = row * grid_cols;
                for c in 0..grid_cols {
                    let ti = (top_off + c) * 3;
                    let bi = (bot_off + c) * 3;
                    let ci = cell_off + c;
                    let co = ci * 3;
                    let top_void = self.pixel_reg[top_off + c] == CellRegion::Void as u8 && halo_bg.is_none();
                    let bot_void = self.pixel_reg[bot_off + c] == CellRegion::Void as u8 && halo_bg.is_none();
                    self.region[ci] = self.pixel_reg[top_off + c];

                    let d = if do_dither { (bayer4(c, row) - 0.5) * 4.5 } else { 0.0 };
                    let tr = if top_void { void_bg[0] } else { clamp_u8(self.pixel_rgb[ti] as f32 + d) };
                    let tg = if top_void { void_bg[1] } else { clamp_u8(self.pixel_rgb[ti + 1] as f32 + d) };
                    let tb = if top_void { void_bg[2] } else { clamp_u8(self.pixel_rgb[ti + 2] as f32 + d) };
                    let br = if bot_void { void_bg[0] } else { clamp_u8(self.pixel_rgb[bi] as f32 - d) };
                    let bgc = if bot_void { void_bg[1] } else { clamp_u8(self.pixel_rgb[bi + 1] as f32 - d) };
                    let bb = if bot_void { void_bg[2] } else { clamp_u8(self.pixel_rgb[bi + 2] as f32 - d) };

                    if top_void && bot_void {
                        self.glyphs[ci] = ' ' as u32;
                        self.has_bg[ci] = 0;
                        self.fg[co] = tr; self.fg[co + 1] = tg; self.fg[co + 2] = tb;
                        self.bg[co] = br; self.bg[co + 1] = bgc; self.bg[co + 2] = bb;
                    } else if top_void {
                        self.glyphs[ci] = '▄' as u32;
                        self.has_bg[ci] = 0;
                        self.fg[co] = br; self.fg[co + 1] = bgc; self.fg[co + 2] = bb;
                        self.bg[co] = tr; self.bg[co + 1] = tg; self.bg[co + 2] = tb;
                    } else if (tr as i32 - br as i32).abs() + (tg as i32 - bgc as i32).abs() + (tb as i32 - bb as i32).abs() <= 4 {
                        self.glyphs[ci] = ' ' as u32;
                        self.has_bg[ci] = 1;
                        self.fg[co] = tr; self.fg[co + 1] = tg; self.fg[co + 2] = tb;
                        self.bg[co] = tr; self.bg[co + 1] = tg; self.bg[co + 2] = tb;
                    } else {
                        self.glyphs[ci] = '▀' as u32;
                        self.has_bg[ci] = 1;
                        self.fg[co] = tr; self.fg[co + 1] = tg; self.fg[co + 2] = tb;
                        self.bg[co] = br; self.bg[co + 1] = bgc; self.bg[co + 2] = bb;
                    }
                }
            }
            return;
        }

        // ================================================= ASCII RENDERING ENGINE
        let style = config.render_style;
        let fill_mode = if style == RenderStyleId::FullcolorAscii { CellFillMode::Solid } else { config.cell_fill };
        let is_light_lash = (fc.lash_rgb[0] + fc.lash_rgb[1] + fc.lash_rgb[2]) > 360.0;

        for row in 0..grid_rows {
            let y = (self.oy + (row as f32 + 0.5) * view.cell_h - self.cy) * inv_scale;
            let row_off = row * grid_cols;
            for c in 0..grid_cols {
                let i = row_off + c;
                let x = self.col_x[c];
                let ap = self.col_ap[c];
                let out = self.sample_point(tables, x, y, i, &ap, pose, &fc);
                let reg_enum = unsafe { core::mem::transmute::<u8, CellRegion>(out.region.min(24)) };
                let ch = self.cell_hash[i];

                let adj_lum = clamp(out.lum * bright + (contr - 1.0) * (out.lum - 0.5), 0.0, 1.0);
                let glyph = pick_glyph(
                    style,
                    reg_enum,
                    adj_lum,
                    out.edge_mag,
                    out.dir_x,
                    out.dir_y,
                    out.norm_x,
                    out.norm_y,
                    c,
                    row,
                    ch,
                    out.contrast,
                    &self.custom_ramp,
                    config.custom_glyph_contours,
                );

                self.glyphs[i] = glyph;
                self.region[i] = out.region;

                if out.region == CellRegion::Void as u8 || (glyph == ' ' as u32 && out.bg_factor < 0.01) {
                    self.has_bg[i] = 0;
                    continue;
                }

                let adj = apply_tone_adjust(out.r, out.g, out.b, bright, contr, sat);
                let (ar, ag, ab) = (adj[0], adj[1], adj[2]);

                let is_dark_ink = matches!(reg_enum, CellRegion::Lash | CellRegion::Brow) && !is_light_lash;
                let fg_scale = if is_dark_ink {
                    if fill_mode == CellFillMode::Void { 1.1 } else { 0.9 }
                } else {
                    match fill_mode {
                        CellFillMode::Void => out.fg_boost * 1.24,
                        CellFillMode::Veil => out.fg_boost * 1.15,
                        CellFillMode::Solid => {
                            if matches!(reg_enum, CellRegion::Sclera | CellRegion::Mantle | CellRegion::Lid | CellRegion::Skin) {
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

                let o = i * 3;
                let (fg_c, _) = transform_color(ar * fg_scale + fg_add, ag * fg_scale + fg_add, ab * fg_scale + fg_add, color_mode, reg_enum, c, row, false);
                self.fg[o] = clamp_u8(fg_c[0]);
                self.fg[o + 1] = clamp_u8(fg_c[1]);
                self.fg[o + 2] = clamp_u8(fg_c[2]);

                if bg_scale > 0.025 && out.is_body {
                    let bg_base = Self::backdrop_at(x, y, void_bg, halo_bg);
                    let k = clamp(bg_scale, 0.0, 0.92);
                    let (bg_c, _) = transform_color(lerp(bg_base[0], ar, k), lerp(bg_base[1], ag, k), lerp(bg_base[2], ab, k), color_mode, reg_enum, c, row, true);
                    self.bg[o] = clamp_u8(bg_c[0]);
                    self.bg[o + 1] = clamp_u8(bg_c[1]);
                    self.bg[o + 2] = clamp_u8(bg_c[2]);
                    self.has_bg[i] = 1;
                } else {
                    self.has_bg[i] = 0;
                }
            }
        }
    }

    /// Ultra-fast software compositor that blits the entire ASCII grid (cell backgrounds +
    /// optional radial studio halo + anti-aliased tinted glyphs from the pre-rasterized atlas)
    /// into `self.rgba` so the browser performs just ONE `putImageData` call per frame!
    /// Returns the number of cells whose glyph was missing from the atlas (0 = complete hit).
    pub fn composite_ascii(&mut self, config: &EyeConfig) -> usize {
        let gw = self.atlas.cell_w;
        let gh = self.atlas.cell_h;
        if gw == 0 || gh == 0 || self.cols == 0 || self.rows == 0 {
            return usize::MAX;
        }
        let cols = self.cols;
        let rows = self.rows;
        let out_w = cols * gw;
        let out_h = rows * gh;
        self.rgba_w = out_w;
        self.rgba_h = out_h;
        self.rgba.resize(out_w * out_h * 4, 255);

        let (void_bg, halo_bg) = resolve_void_bg(config);
        let fill_mode = if config.render_style == RenderStyleId::FullcolorAscii {
            CellFillMode::Solid
        } else {
            config.cell_fill
        };
        let show_bg = fill_mode != CellFillMode::Void;
        let glyph_stride = gw * gh;
        let row_stride_bytes = out_w * 4;
        let inv_scale = 1.0 / self.scale.max(8.0);
        let mut misses = 0usize;

        for r in 0..rows {
            let cell_row_off = r * cols;
            let wy = (self.oy + (r as f32 + 0.5) * self.view.cell_h - self.cy) * inv_scale;
            let py_base = r * gh;
            for c in 0..cols {
                let ci = cell_row_off + c;
                let co = ci * 3;
                let cp = self.glyphs[ci];
                let (br, bgc, bb) = if show_bg && self.has_bg[ci] != 0 {
                    (self.bg[co], self.bg[co + 1], self.bg[co + 2])
                } else if halo_bg.is_some() {
                    let wx = self.col_x[c];
                    let hb = Self::backdrop_at(wx, wy, void_bg, halo_bg);
                    (clamp_u8(hb[0]), clamp_u8(hb[1]), clamp_u8(hb[2]))
                } else {
                    (void_bg[0], void_bg[1], void_bg[2])
                };

                let px_base = c * gw * 4;
                if cp == ' ' as u32 {
                    for gy in 0..gh {
                        let mut dst = (py_base + gy) * row_stride_bytes + px_base;
                        for _ in 0..gw {
                            self.rgba[dst] = br;
                            self.rgba[dst + 1] = bgc;
                            self.rgba[dst + 2] = bb;
                            self.rgba[dst + 3] = 255;
                            dst += 4;
                        }
                    }
                    continue;
                }

                let slot = match self.atlas.lookup(cp) {
                    Some(s) => s,
                    None => {
                        misses += 1;
                        for gy in 0..gh {
                            let mut dst = (py_base + gy) * row_stride_bytes + px_base;
                            for _ in 0..gw {
                                self.rgba[dst] = br;
                                self.rgba[dst + 1] = bgc;
                                self.rgba[dst + 2] = bb;
                                self.rgba[dst + 3] = 255;
                                dst += 4;
                            }
                        }
                        continue;
                    }
                };

                let fr = self.fg[co] as i32;
                let fg_c = self.fg[co + 1] as i32;
                let fb = self.fg[co + 2] as i32;
                let br_i = br as i32;
                let bg_i = bgc as i32;
                let bb_i = bb as i32;
                let dr = fr - br_i;
                let dg = fg_c - bg_i;
                let db = fb - bb_i;
                let mask_base = slot * glyph_stride;

                for gy in 0..gh {
                    let mut dst = (py_base + gy) * row_stride_bytes + px_base;
                    let mut src = mask_base + gy * gw;
                    for _ in 0..gw {
                        let a = self.atlas.alpha[src] as i32;
                        if a == 0 {
                            self.rgba[dst] = br;
                            self.rgba[dst + 1] = bgc;
                            self.rgba[dst + 2] = bb;
                            self.rgba[dst + 3] = 255;
                        } else if a == 255 {
                            self.rgba[dst] = fr as u8;
                            self.rgba[dst + 1] = fg_c as u8;
                            self.rgba[dst + 2] = fb as u8;
                            self.rgba[dst + 3] = 255;
                        } else {
                            self.rgba[dst] = (br_i + ((dr * a) >> 8)) as u8;
                            self.rgba[dst + 1] = (bg_i + ((dg * a) >> 8)) as u8;
                            self.rgba[dst + 2] = (bb_i + ((db * a) >> 8)) as u8;
                            self.rgba[dst + 3] = 255;
                        }
                        dst += 4;
                        src += 1;
                    }
                }
            }
        }
        misses
    }

    pub fn to_text(&self) -> String {
        let mut out = String::with_capacity((self.cols + 1) * self.rows);
        for r in 0..self.rows {
            if r > 0 {
                out.push('\n');
            }
            let ro = r * self.cols;
            for c in 0..self.cols {
                let ch = char::from_u32(self.glyphs[ro + c]).unwrap_or(' ');
                out.push(ch);
            }
        }
        out
    }

    fn write_ansi_code(out: &mut String, rgb: Rgb, idx: i32, is_bg: bool, mode: ColorModeId) {
        if mode == ColorModeId::Ansi16 && idx >= 0 {
            let base = if is_bg {
                if idx < 8 { 40 + idx } else { 100 + (idx - 8) }
            } else if idx < 8 {
                30 + idx
            } else {
                90 + (idx - 8)
            };
            let _ = write!(out, "\x1b[{base}m");
        } else if mode == ColorModeId::Ansi256 && idx >= 0 {
            let _ = write!(out, "\x1b[{};5;{idx}m", if is_bg { 48 } else { 38 });
        } else {
            let _ = write!(
                out,
                "\x1b[{};2;{};{};{}m",
                if is_bg { 48 } else { 38 },
                clamp_u8(rgb[0]),
                clamp_u8(rgb[1]),
                clamp_u8(rgb[2]),
            );
        }
    }

    pub fn to_ansi(&self, mode: ColorModeId) -> String {
        let mut out = String::with_capacity(self.cols * self.rows * 14);
        let mut code = String::with_capacity(48);
        let mut last_code = String::with_capacity(48);
        for r in 0..self.rows {
            if r > 0 {
                out.push('\n');
            }
            last_code.clear();
            let ro = r * self.cols;
            for c in 0..self.cols {
                let i = ro + c;
                let cp = self.glyphs[i];
                if cp == ' ' as u32 && self.has_bg[i] == 0 {
                    if !last_code.is_empty() {
                        out.push_str("\x1b[0m");
                        last_code.clear();
                    }
                    out.push(' ');
                    continue;
                }
                let o = i * 3;
                let reg = unsafe { core::mem::transmute::<u8, CellRegion>(self.region[i].min(24)) };
                let (fc, fi) = transform_color(self.fg[o] as f32, self.fg[o + 1] as f32, self.fg[o + 2] as f32, mode, reg, c, r, false);
                code.clear();
                if self.has_bg[i] != 0 {
                    let (bc, bi) = transform_color(self.bg[o] as f32, self.bg[o + 1] as f32, self.bg[o + 2] as f32, mode, reg, c, r, true);
                    Self::write_ansi_code(&mut code, bc, bi, true, mode);
                } else {
                    code.push_str("\x1b[49m");
                }
                Self::write_ansi_code(&mut code, fc, fi, false, mode);
                if code != last_code {
                    out.push_str(&code);
                    last_code.clear();
                    last_code.push_str(&code);
                }
                out.push(char::from_u32(cp).unwrap_or(' '));
            }
            out.push_str("\x1b[0m");
        }
        out
    }

    pub fn to_diff_ansi(&mut self) -> String {
        let n = self.cols * self.rows;
        if self.prev_ansi_hash.len() != n {
            self.prev_ansi_hash.clear();
            self.prev_ansi_hash.resize(n, u64::MAX);
        }
        let mut out = String::with_capacity(n * 4);
        let mut last_key = u64::MAX;
        let mut cur_r = usize::MAX;
        let mut cur_c = usize::MAX;
        for i in 0..n {
            let cp = self.glyphs[i];
            let o = i * 3;
            let is_empty = cp == ' ' as u32 && self.has_bg[i] == 0;
            let key = if is_empty {
                0u64
            } else {
                let hb = self.has_bg[i] as u64;
                let fr = self.fg[o] as u64;
                let fg = self.fg[o + 1] as u64;
                let fb = self.fg[o + 2] as u64;
                let br = self.bg[o] as u64;
                let bg = self.bg[o + 1] as u64;
                let bb = self.bg[o + 2] as u64;
                1 | (hb << 1) | (fr << 2) | (fg << 10) | (fb << 18) | (br << 26) | (bg << 34) | (bb << 42)
            };
            let cell_sig = key.wrapping_mul(0x9E37_79B9_7F4A_7C15) ^ (cp as u64).wrapping_mul(0xBF58_476D_1CE4_E5B9);
            if self.prev_ansi_hash[i] == cell_sig {
                continue;
            }
            self.prev_ansi_hash[i] = cell_sig;
            let r = i / self.cols;
            let c = i - r * self.cols;
            if r != cur_r || c != cur_c {
                let _ = write!(out, "\x1b[{};{}H", r + 1, c + 1);
            }
            if key != last_key {
                if is_empty {
                    out.push_str("\x1b[0m");
                } else {
                    if self.has_bg[i] != 0 {
                        let _ = write!(out, "\x1b[48;2;{};{};{}m", self.bg[o], self.bg[o + 1], self.bg[o + 2]);
                    } else {
                        out.push_str("\x1b[49m");
                    }
                    let _ = write!(out, "\x1b[38;2;{};{};{}m", self.fg[o], self.fg[o + 1], self.fg[o + 2]);
                }
                last_key = key;
            }
            out.push(char::from_u32(cp).unwrap_or(' '));
            cur_r = r;
            cur_c = c + 1;
        }
        if !out.is_empty() {
            out.push_str("\x1b[0m");
        }
        out
    }

    pub fn reset_diff(&mut self) {
        self.prev_ansi_hash.clear();
    }
}
