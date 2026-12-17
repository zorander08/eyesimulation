//! Unified ASCII & Pixel RGB renderer with zero per-frame heap allocations,
//! ANSI TrueColor/256/16 half-block & symbolic export, and adaptive edge-aware AA.

pub mod raster;
pub mod shade;

use std::fmt::Write as _;

use crate::anatomy::{
    aperture_at, base_iris_radius, iris_center_y_offset, ApertureSlice, FeminineRig, MicroAnatomy,
};
use crate::glyphs::{pick_glyph, CompiledCustomRamp};
use crate::math::{bayer4, clamp, hash2, lerp, lerp_rgb, to_u8, Rgb};
use crate::palettes::{
    apply_color_grade, iris_palette, lash_palette, organism_palette, pack_rgba_u32,
    quantize_ansi16, quantize_ansi256, resolve_backdrop, transform_color,
};
use crate::renderer::raster::{rasterise, OverlayBuffers};
use crate::renderer::shade::{backdrop_at, sample_point, ShadeContext};
use crate::skin::resolve_skin_palette;
use crate::types::{
    AnatomyId, CellFillMode, CellRegion, ColorModeId, EyeConfig, EyePose, LashColorId,
    PixelSubMode, RenderModeId, RenderView,
};

pub struct EyeRenderer {
    overlay: OverlayBuffers,
    col_x: Vec<f32>,
    col_ap: Vec<ApertureSlice>,

    // ASCII cell buffers
    pub cols: usize,
    pub rows: usize,
    pub chars: Vec<u32>, // Unicode scalar value
    pub fg_rgba: Vec<u32>,
    pub bg_rgba: Vec<u32>,
    pub has_bg: Vec<u8>,
    pub cell_hash: Vec<f32>,

    // Pixel RGBA framebuffer (shared directly with HTMLCanvas ImageData via WASM memory)
    pub pix_w: usize,
    pub pix_h: usize,
    pub rgba: Vec<u8>,

    pub last_void_bg: Rgb,
    pub last_is_pixel: bool,
    pub custom_ramp: CompiledCustomRamp,
    scale: f32,
    cx: f32,
    cy: f32,
    ox: f32,
    oy: f32,
}

impl Default for EyeRenderer {
    fn default() -> Self {
        Self::new()
    }
}

fn dummy_slice() -> ApertureSlice {
    ApertureSlice {
        t: 0.0,
        in_range: false,
        upper: 0.0,
        lower: 0.0,
        upper_crease: 0.0,
        lower_crease: 0.0,
        brow_fold: 0.0,
        crease_mask: 0.0,
        su: 0.0,
        sl: 0.0,
        midline: 0.0,
        left_x: -1.0,
        right_x: 1.0,
        inner_y: 0.0,
        outer_y: 0.0,
        upper_slope: 0.0,
        lower_slope: 0.0,
        lash_line_w: 0.0,
    }
}

impl EyeRenderer {
    pub fn new() -> Self {
        Self {
            overlay: OverlayBuffers::default(),
            col_x: Vec::new(),
            col_ap: Vec::new(),
            cols: 0,
            rows: 0,
            chars: Vec::new(),
            fg_rgba: Vec::new(),
            bg_rgba: Vec::new(),
            has_bg: Vec::new(),
            cell_hash: Vec::new(),
            pix_w: 0,
            pix_h: 0,
            rgba: Vec::new(),
            last_void_bg: [6.0, 7.0, 9.0],
            last_is_pixel: false,
            custom_ramp: CompiledCustomRamp::default(),
            scale: 200.0,
            cx: 0.0,
            cy: 0.0,
            ox: 0.0,
            oy: 0.0,
        }
    }

    pub fn set_custom_glyphs(&mut self, raw: &str, auto_sort: bool, invert: bool) {
        self.custom_ramp = CompiledCustomRamp::compile(raw, auto_sort, invert);
    }

    fn ensure_ascii(&mut self, cols: usize, rows: usize) {
        let n = cols * rows;
        if self.cols != cols || self.rows != rows || self.chars.len() != n {
            self.cols = cols;
            self.rows = rows;
            self.chars.resize(n, ' ' as u32);
            self.fg_rgba.resize(n, 0);
            self.bg_rgba.resize(n, 0);
            self.has_bg.resize(n, 0);
            self.cell_hash.resize(n, 0.0);
            for r in 0..rows {
                for c in 0..cols {
                    self.cell_hash[r * cols + c] = hash2(c as i32 * 3 + 17, r as i32 * 5 + 31);
                }
            }
        }
        if self.col_x.len() != cols {
            self.col_x.resize(cols, 0.0);
            self.col_ap.resize(cols, dummy_slice());
        }
    }

    fn ensure_pixel(&mut self, pw: usize, ph: usize) {
        let bytes = pw * ph * 4;
        if self.pix_w != pw || self.pix_h != ph || self.rgba.len() != bytes {
            self.pix_w = pw;
            self.pix_h = ph;
            self.rgba.resize(bytes, 0);
        }
        if self.col_x.len() != pw {
            self.col_x.resize(pw, 0.0);
            self.col_ap.resize(pw, dummy_slice());
        }
    }

    fn build_context<'a>(
        &mut self,
        view: RenderView,
        pose: &'a EyePose,
        config: &'a EyeConfig,
        is_pixel: bool,
        cell_wx: f32,
        cell_wy: f32,
    ) -> ShadeContext<'a> {
        let anatomy = config.anatomy;
        let params = config.active_params();
        let yaw = pose.yaw;
        let pitch = pose.pitch;
        let f = [
            yaw.sin() * pitch.cos(),
            pitch.sin(),
            yaw.cos() * pitch.cos(),
        ];
        let r_ax = [yaw.cos(), 0.0, -yaw.sin()];
        let d_ax = [
            f[1] * r_ax[2] - f[2] * r_ax[1],
            f[2] * r_ax[0] - f[0] * r_ax[2],
            f[0] * r_ax[1] - f[1] * r_ax[0],
        ];
        let (void_bg, halo_bg) =
            resolve_backdrop(config.color_mode, config.backdrop, config.custom_bg);
        self.last_void_bg = void_bg;

        let (frame_w, frame_h) = match anatomy {
            AnatomyId::Entity => (4.2, 2.65),
            AnatomyId::Masculine => (4.02, 2.52),
            AnatomyId::Feminine => (3.88, if params.brow_visible { 2.75 } else { 2.52 }),
        };
        self.scale = (view.width / frame_w).min(view.height / frame_h) * view.zoom;
        let float_amp = if anatomy == AnatomyId::Entity {
            1.0
        } else {
            0.45
        };
        self.cx = view.width * 0.5
            + pose.tremor_x * self.scale * 0.45
            + (pose.time * 0.37).sin() * 2.2 * float_amp;
        self.cy = view.height * 0.5
            + pose.tremor_y * self.scale * 0.45
            + pose.breath * 3.6 * float_amp
            + if anatomy == AnatomyId::Feminine && params.brow_visible {
                self.scale * 0.14
            } else {
                0.0
            };

        let fem_rig = if anatomy == AnatomyId::Feminine {
            Some(FeminineRig::build(params, pose))
        } else {
            None
        };

        ShadeContext {
            pose,
            config,
            params,
            fem_rig,
            iris: iris_palette(config.iris),
            org: organism_palette(config.organism),
            skin: resolve_skin_palette(&config.skin),
            lash: lash_palette(config.lash_color),
            void_bg,
            halo_bg,
            f,
            r_ax,
            d_ax,
            iris_r: base_iris_radius(anatomy, params),
            iris_oval: if anatomy == AnatomyId::Entity {
                1.0
            } else {
                clamp(params.iris_oval, 0.90, 1.16)
            },
            iris_off_y: iris_center_y_offset(anatomy),
            edge_band: (cell_wx.max(cell_wy) * 1.15).max(0.022),
            reflections: clamp(config.reflections, 0.0, 1.8),
            detail: clamp(config.detail, 0.2, 1.5),
            is_pixel,
            has_tears: pose.tears.iter().any(|t| t.is_some()),
        }
    }

    pub fn render_ascii(
        &mut self,
        cols: usize,
        rows: usize,
        view: RenderView,
        pose: &EyePose,
        config: &EyeConfig,
    ) {
        if cols == 0 || rows == 0 {
            return;
        }
        self.last_is_pixel = false;
        self.ensure_ascii(cols, rows);
        self.ox = (view.width - cols as f32 * view.cell_w) * 0.5;
        self.oy = (view.height - rows as f32 * view.cell_h) * 0.5;

        let approx_scale = ((view.width / 3.9).min(view.height / 2.4) * view.zoom).max(1.0);
        let mut sc = self.build_context(
            view,
            pose,
            config,
            false,
            view.cell_w / approx_scale,
            view.cell_h / approx_scale,
        );
        let inv_scale = 1.0 / self.scale.max(1.0);
        sc.edge_band = ((view.cell_w * inv_scale).max(view.cell_h * inv_scale) * 1.15).max(0.03);

        let micro = MicroAnatomy::global();
        rasterise(
            &mut self.overlay,
            micro,
            pose,
            config,
            sc.params,
            sc.fem_rig.as_ref(),
            sc.f,
            sc.r_ax,
            sc.d_ax,
            sc.iris_off_y,
            false,
            sc.detail,
            cols,
            rows,
            self.cx,
            self.cy,
            self.scale,
            self.ox,
            self.oy,
            view.cell_w,
            view.cell_h,
        );

        for c in 0..cols {
            let x = (self.ox + (c as f32 + 0.5) * view.cell_w - self.cx) * inv_scale;
            self.col_x[c] = x;
            self.col_ap[c] = aperture_at(x, pose, config.anatomy, sc.params, sc.fem_rig.as_ref());
        }

        let mode = config.render_mode;
        let is_full_color = mode == RenderModeId::FullColorAscii;
        let fill_mode = if is_full_color {
            CellFillMode::Solid
        } else {
            config.cell_fill
        };
        let color_mode = config.color_mode;
        let needs_grade = (config.brightness - 1.0).abs() > 0.002
            || (config.contrast - 1.0).abs() > 0.002
            || (config.saturation - 1.0).abs() > 0.002;
        let is_frost_lash = config.lash_color == LashColorId::Frost;

        for row in 0..rows {
            let y = (self.oy + (row as f32 + 0.5) * view.cell_h - self.cy) * inv_scale;
            let row_off = row * cols;
            for c in 0..cols {
                let i = row_off + c;
                let x = self.col_x[c];
                let s = sample_point(x, y, &self.col_ap[c], Some(i), &self.overlay, micro, &sc);
                let reg = unsafe { core::mem::transmute::<u8, CellRegion>(s.reg) };

                if reg == CellRegion::Void || s.alpha < 0.015 {
                    self.chars[i] = ' ' as u32;
                    self.has_bg[i] = 0;
                    continue;
                }

                let mut rgb = s.rgb;
                let mut lum = s.lum;
                if needs_grade {
                    rgb = apply_color_grade(
                        rgb,
                        config.brightness,
                        config.contrast,
                        config.saturation,
                    );
                    lum = clamp(
                        ((lum - 0.45) * config.contrast + 0.45) * config.brightness,
                        0.0,
                        1.0,
                    );
                }

                let glyph = pick_glyph(
                    mode,
                    reg,
                    lum,
                    s.edge_mag,
                    s.dir_x,
                    s.dir_y,
                    s.norm_x,
                    s.norm_y,
                    c,
                    row,
                    self.cell_hash[i],
                    s.contrast,
                    &self.custom_ramp,
                    config.custom_glyphs_contours,
                );
                self.chars[i] = glyph as u32;

                let is_dark_lash = !is_frost_lash
                    && (matches!(reg, CellRegion::Lash | CellRegion::Brow)
                        || (config.anatomy != AnatomyId::Entity && reg == CellRegion::LidMargin));
                let bg_base = backdrop_at(x, y, sc.void_bg, sc.halo_bg);
                let mut br_src = rgb;
                let fg_raw: Rgb;
                let bg_mix: f32;

                if is_full_color {
                    match reg {
                        CellRegion::Pupil => {
                            bg_mix = 0.92;
                            fg_raw = [
                                rgb[0] * 1.35 + 6.0,
                                rgb[1] * 1.35 + 6.0,
                                rgb[2] * 1.35 + 8.0,
                            ];
                        }
                        CellRegion::HeartPupil | CellRegion::HeartRim => {
                            bg_mix = 0.90;
                            fg_raw = [
                                rgb[0] * 1.28 + 26.0,
                                rgb[1] * 1.24 + 20.0,
                                rgb[2] * 1.26 + 24.0,
                            ];
                        }
                        _ if is_dark_lash => {
                            let ua = s.under_alpha;
                            if ua > 0.08 && reg == CellRegion::Lash {
                                br_src = lerp_rgb(
                                    s.under_rgb,
                                    sc.lash.core,
                                    clamp(s.contrast * 0.42, 0.0, 0.55),
                                );
                                bg_mix = clamp(ua * 0.82, 0.0, 0.90);
                                let tip_sheen = clamp((1.0 - ua * 1.6) * 0.65, 0.0, 0.65);
                                fg_raw = lerp_rgb(
                                    [
                                        sc.lash.core[0] * 0.85,
                                        sc.lash.core[1] * 0.85,
                                        sc.lash.core[2] * 0.85,
                                    ],
                                    sc.lash.sheen,
                                    tip_sheen,
                                );
                            } else if ua > 0.08 {
                                bg_mix = clamp(ua * 0.88, 0.0, 0.94);
                                fg_raw =
                                    lerp_rgb(rgb, sc.lash.sheen, 0.22 + sc.skin.darkness * 0.25);
                            } else {
                                bg_mix = 0.0;
                                let vis = clamp(s.contrast * 0.95, 0.25, 0.95);
                                fg_raw = lerp_rgb(
                                    bg_base,
                                    [
                                        sc.lash.sheen[0] * 0.92,
                                        sc.lash.sheen[1] * 0.92,
                                        sc.lash.sheen[2] * 0.92,
                                    ],
                                    vis,
                                );
                            }
                        }
                        CellRegion::Catchlight | CellRegion::Tear | CellRegion::Meniscus => {
                            bg_mix = clamp(s.alpha * 0.76, 0.0, 0.92);
                            fg_raw = [
                                (rgb[0] * 1.18 + 20.0).min(255.0),
                                (rgb[1] * 1.18 + 20.0).min(255.0),
                                (rgb[2] * 1.18 + 20.0).min(255.0),
                            ];
                        }
                        CellRegion::Iris | CellRegion::Collarette | CellRegion::Fleck => {
                            bg_mix = clamp(s.alpha * 0.80, 0.0, 0.92);
                            fg_raw = [
                                rgb[0] * 1.24 + 10.0,
                                rgb[1] * 1.24 + 10.0,
                                rgb[2] * 1.24 + 10.0,
                            ];
                        }
                        CellRegion::Sclera | CellRegion::Lid | CellRegion::Mantle => {
                            bg_mix = clamp(s.alpha * 0.84, 0.0, 0.92);
                            let fade = clamp(s.alpha, 0.0, 1.0).powf(0.92);
                            fg_raw = lerp_rgb(
                                bg_base,
                                [rgb[0] * 0.9 + 6.0, rgb[1] * 0.9 + 6.0, rgb[2] * 0.9 + 6.0],
                                fade,
                            );
                        }
                        CellRegion::Filament | CellRegion::Cilia | CellRegion::Spore => {
                            bg_mix = 0.0;
                            fg_raw = [
                                rgb[0] * 1.25 + 10.0,
                                rgb[1] * 1.25 + 10.0,
                                rgb[2] * 1.25 + 10.0,
                            ];
                        }
                        _ => {
                            bg_mix = clamp(s.alpha * 0.78, 0.0, 0.90);
                            let fade = clamp(s.alpha, 0.0, 1.0).powf(0.90);
                            fg_raw = lerp_rgb(
                                bg_base,
                                [rgb[0] * 1.1 + 6.0, rgb[1] * 1.1 + 6.0, rgb[2] * 1.1 + 6.0],
                                fade,
                            );
                        }
                    }
                } else {
                    let fg_scale = match fill_mode {
                        CellFillMode::Void => s.fg_boost * 1.22,
                        CellFillMode::Veil => s.fg_boost * 1.16,
                        CellFillMode::Solid => {
                            if matches!(
                                reg,
                                CellRegion::Sclera | CellRegion::Mantle | CellRegion::Lid
                            ) {
                                0.80
                            } else {
                                1.28
                            }
                        }
                    };
                    let fg_add = match fill_mode {
                        CellFillMode::Void => 12.0,
                        CellFillMode::Veil => 8.0,
                        CellFillMode::Solid => 6.0,
                    };
                    let mut bm = match fill_mode {
                        CellFillMode::Void => 0.0,
                        CellFillMode::Veil => s.bg_factor,
                        CellFillMode::Solid => clamp(s.bg_factor * 2.55, 0.0, 0.90),
                    };

                    if is_dark_lash {
                        let ua = s.under_alpha;
                        if fill_mode == CellFillMode::Void || ua < 0.14 {
                            bm = 0.0;
                            let vis = clamp(s.contrast * 0.95, 0.25, 1.0);
                            let boost = if ua > 0.25 { 0.36 } else { 0.78 };
                            let lc = lerp_rgb(rgb, sc.lash.sheen, boost);
                            fg_raw =
                                lerp_rgb(bg_base, [lc[0] * 1.08, lc[1] * 1.08, lc[2] * 1.08], vis);
                        } else if reg == CellRegion::Lash {
                            br_src = lerp_rgb(s.under_rgb, sc.lash.core, s.contrast * 0.35);
                            bm = if fill_mode == CellFillMode::Solid {
                                clamp(ua * 0.74, 0.0, 0.86)
                            } else {
                                clamp(ua * 0.24, 0.0, 0.28)
                            };
                            let shn = if fill_mode == CellFillMode::Veil {
                                lerp(0.62, 0.26, ua)
                            } else {
                                lerp(0.45, 0.08, ua)
                            };
                            fg_raw = lerp_rgb(
                                sc.lash.core,
                                sc.lash.sheen,
                                shn + sc.skin.darkness * 0.25,
                            );
                        } else {
                            bm = if fill_mode == CellFillMode::Solid {
                                clamp(ua * 0.78, 0.0, 0.88)
                            } else {
                                clamp(ua * 0.14, 0.0, 0.20)
                            };
                            fg_raw = lerp_rgb(rgb, sc.lash.sheen, 0.42 + sc.skin.darkness * 0.24);
                        }
                    } else if matches!(reg, CellRegion::HeartPupil | CellRegion::HeartRim) {
                        bm = if fill_mode == CellFillMode::Void {
                            0.0
                        } else {
                            clamp(bm * 1.35 + 0.12, 0.0, 0.88)
                        };
                        fg_raw = [
                            rgb[0] * fg_scale + fg_add + 16.0,
                            rgb[1] * fg_scale + fg_add + 10.0,
                            rgb[2] * fg_scale + fg_add + 14.0,
                        ];
                    } else {
                        let fade = if config.anatomy.is_human()
                            && matches!(reg, CellRegion::Lid | CellRegion::Sulcus)
                        {
                            clamp(s.alpha, 0.0, 1.0).powf(0.88)
                        } else {
                            1.0
                        };
                        let raw = [
                            rgb[0] * fg_scale + fg_add,
                            rgb[1] * fg_scale + fg_add,
                            rgb[2] * fg_scale + fg_add,
                        ];
                        fg_raw = lerp_rgb(bg_base, raw, fade);
                    }
                    bg_mix = bm;
                }

                let (tfg, _) = transform_color(fg_raw, color_mode, reg, c, row, false);
                self.fg_rgba[i] = pack_rgba_u32(tfg[0], tfg[1], tfg[2], 255);

                if bg_mix > 0.015 {
                    let blended = lerp_rgb(bg_base, br_src, clamp(bg_mix, 0.0, 0.96));
                    let (tbg, _) = transform_color(blended, color_mode, reg, c, row, true);
                    self.bg_rgba[i] = pack_rgba_u32(tbg[0], tbg[1], tbg[2], 255);
                    self.has_bg[i] = 1;
                } else {
                    self.has_bg[i] = 0;
                }
            }
        }
    }

    pub fn render_pixel(
        &mut self,
        pw: usize,
        ph: usize,
        view: RenderView,
        pose: &EyePose,
        config: &EyeConfig,
    ) {
        if pw == 0 || ph == 0 {
            return;
        }
        self.last_is_pixel = true;
        self.ensure_pixel(pw, ph);
        let step_x = view.width / pw as f32;
        let step_y = view.height / ph as f32;
        self.ox = 0.0;
        self.oy = 0.0;

        let approx_scale = ((view.width / 3.9).min(view.height / 2.4) * view.zoom).max(1.0);
        let mut sc = self.build_context(
            view,
            pose,
            config,
            true,
            step_x / approx_scale,
            step_y / approx_scale,
        );
        let inv_scale = 1.0 / self.scale.max(1.0);
        let dx_w = step_x * inv_scale;
        let dy_w = step_y * inv_scale;
        sc.edge_band = (dx_w.max(dy_w) * 1.45).max(0.012);

        let micro = MicroAnatomy::global();
        rasterise(
            &mut self.overlay,
            micro,
            pose,
            config,
            sc.params,
            sc.fem_rig.as_ref(),
            sc.f,
            sc.r_ax,
            sc.d_ax,
            sc.iris_off_y,
            true,
            sc.detail,
            pw,
            ph,
            self.cx,
            self.cy,
            self.scale,
            0.0,
            0.0,
            step_x,
            step_y,
        );

        for c in 0..pw {
            let x = ((c as f32 + 0.5) * step_x - self.cx) * inv_scale;
            self.col_x[c] = x;
            self.col_ap[c] = aperture_at(x, pose, config.anatomy, sc.params, sc.fem_rig.as_ref());
        }

        let do_aa = config.pixel_smoothing;
        let _ = config.pixel_mode == PixelSubMode::Hd;
        let do_dither = config.pixel_dither;
        let color_mode = config.color_mode;
        let needs_grade = (config.brightness - 1.0).abs() > 0.002
            || (config.contrast - 1.0).abs() > 0.002
            || (config.saturation - 1.0).abs() > 0.002;
        let off_x = dx_w * 0.25;
        let off_y = dy_w * 0.25;

        let bound_y = if sc.has_tears {
            2.4
        } else if config.anatomy == AnatomyId::Entity {
            1.85
        } else {
            1.65
        };
        let bound_x = if config.anatomy == AnatomyId::Entity {
            2.55
        } else {
            2.45
        };
        let has_spores = config.show_spores;

        for row in 0..ph {
            let y = ((row as f32 + 0.5) * step_y - self.cy) * inv_scale;
            let row_off = row * pw;
            let row_in_y = y.abs() < bound_y;
            for c in 0..pw {
                let i = row_off + c;
                let x = self.col_x[c];
                let bg = backdrop_at(x, y, sc.void_bg, sc.halo_bg);

                if (!row_in_y || x.abs() > bound_x)
                    && self.overlay.strand_cov[i] <= 0.01
                    && (!has_spores || self.overlay.spore_cov[i] <= 0.01)
                {
                    let mut rgb = bg;
                    if needs_grade {
                        rgb = apply_color_grade(
                            rgb,
                            config.brightness,
                            config.contrast,
                            config.saturation,
                        );
                    }
                    if color_mode != ColorModeId::TrueColor {
                        rgb = transform_color(rgb, color_mode, CellRegion::Void, c, row, false).0;
                    }
                    let p = i * 4;
                    self.rgba[p] = to_u8(rgb[0]);
                    self.rgba[p + 1] = to_u8(rgb[1]);
                    self.rgba[p + 2] = to_u8(rgb[2]);
                    self.rgba[p + 3] = 255;
                    continue;
                }

                let base_ap = self.col_ap[c];
                let s0 = sample_point(x, y, &base_ap, Some(i), &self.overlay, micro, &sc);
                let reg = unsafe { core::mem::transmute::<u8, CellRegion>(s0.reg) };

                let mut rgb = if s0.alpha <= 0.002 {
                    bg
                } else {
                    lerp_rgb(bg, s0.rgb, clamp(s0.alpha, 0.0, 1.0))
                };

                // Fast adaptive 3-tap RGSS supersampling using linear slope offset (no extra Newton-Raphson!)
                if do_aa && s0.needs_aa {
                    let mut acc = rgb;
                    let inv_span = 1.0 / (base_ap.right_x - base_ap.left_x).max(0.2);
                    for (ox, oy) in [(-off_x, -off_y), (off_x, off_y)] {
                        let mut ap_s = base_ap;
                        ap_s.upper += base_ap.upper_slope * ox;
                        ap_s.lower += base_ap.lower_slope * ox;
                        ap_s.t += ox * inv_span;
                        ap_s.in_range = ap_s.t > 0.0 && ap_s.t < 1.0;
                        let ss =
                            sample_point(x + ox, y + oy, &ap_s, Some(i), &self.overlay, micro, &sc);
                        let sr = if ss.alpha <= 0.002 {
                            bg
                        } else {
                            lerp_rgb(bg, ss.rgb, clamp(ss.alpha, 0.0, 1.0))
                        };
                        acc[0] += sr[0];
                        acc[1] += sr[1];
                        acc[2] += sr[2];
                    }
                    rgb = [
                        acc[0] * (1.0 / 3.0),
                        acc[1] * (1.0 / 3.0),
                        acc[2] * (1.0 / 3.0),
                    ];
                }

                if needs_grade {
                    rgb = apply_color_grade(
                        rgb,
                        config.brightness,
                        config.contrast,
                        config.saturation,
                    );
                }
                if color_mode != ColorModeId::TrueColor {
                    rgb = transform_color(rgb, color_mode, reg, c, row, false).0;
                }
                if do_dither && color_mode == ColorModeId::TrueColor {
                    let d = (bayer4(c, row) - 0.5) * 2.2;
                    rgb[0] += d;
                    rgb[1] += d;
                    rgb[2] += d;
                }

                let p = i * 4;
                self.rgba[p] = to_u8(rgb[0]);
                self.rgba[p + 1] = to_u8(rgb[1]);
                self.rgba[p + 2] = to_u8(rgb[2]);
                self.rgba[p + 3] = 255;
            }
        }
    }

    pub fn export_text(&self) -> String {
        if self.last_is_pixel {
            let mut out = String::with_capacity((self.pix_w + 1) * (self.pix_h / 2 + 1));
            for y in (0..self.pix_h).step_by(2) {
                for x in 0..self.pix_w {
                    let p0 = (y * self.pix_w + x) * 4;
                    let p1 = ((y + 1).min(self.pix_h - 1) * self.pix_w + x) * 4;
                    let l0 = 0.299 * self.rgba[p0] as f32
                        + 0.587 * self.rgba[p0 + 1] as f32
                        + 0.114 * self.rgba[p0 + 2] as f32;
                    let l1 = 0.299 * self.rgba[p1] as f32
                        + 0.587 * self.rgba[p1 + 1] as f32
                        + 0.114 * self.rgba[p1 + 2] as f32;
                    let ch = match (l0 > 48.0, l1 > 48.0) {
                        (true, true) => '█',
                        (true, false) => '▀',
                        (false, true) => '▄',
                        (false, false) => ' ',
                    };
                    out.push(ch);
                }
                out.push('\n');
            }
            return out;
        }
        let mut out = String::with_capacity((self.cols + 1) * self.rows);
        for r in 0..self.rows {
            for c in 0..self.cols {
                let cp = self.chars[r * self.cols + c];
                out.push(char::from_u32(cp).unwrap_or(' '));
            }
            out.push('\n');
        }
        out
    }

    pub fn export_ansi(&self, mode: ColorModeId) -> String {
        let mut out = String::new();
        let use_256 = mode == ColorModeId::Ansi256;
        let use_16 = mode == ColorModeId::Ansi16;

        let write_fg = |buf: &mut String, r: u8, g: u8, b: u8| {
            if use_256 {
                let (idx, _) = quantize_ansi256(r as f32, g as f32, b as f32);
                let _ = write!(buf, "\x1b[38;5;{idx}m");
            } else if use_16 {
                let (idx, _) = quantize_ansi16(r as f32, g as f32, b as f32);
                let code = if idx < 8 { 30 + idx } else { 82 + idx };
                let _ = write!(buf, "\x1b[{code}m");
            } else {
                let _ = write!(buf, "\x1b[38;2;{r};{g};{b}m");
            }
        };
        let write_bg = |buf: &mut String, r: u8, g: u8, b: u8| {
            if use_256 {
                let (idx, _) = quantize_ansi256(r as f32, g as f32, b as f32);
                let _ = write!(buf, "\x1b[48;5;{idx}m");
            } else if use_16 {
                let (idx, _) = quantize_ansi16(r as f32, g as f32, b as f32);
                let code = if idx < 8 { 40 + idx } else { 92 + idx };
                let _ = write!(buf, "\x1b[{code}m");
            } else {
                let _ = write!(buf, "\x1b[48;2;{r};{g};{b}m");
            }
        };

        if self.last_is_pixel {
            for y in (0..self.pix_h).step_by(2) {
                let mut prev_fg = u32::MAX;
                let mut prev_bg = u32::MAX;
                for x in 0..self.pix_w {
                    let p0 = (y * self.pix_w + x) * 4;
                    let p1 = ((y + 1).min(self.pix_h - 1) * self.pix_w + x) * 4;
                    let fg = (self.rgba[p0] as u32)
                        | ((self.rgba[p0 + 1] as u32) << 8)
                        | ((self.rgba[p0 + 2] as u32) << 16);
                    let bg = (self.rgba[p1] as u32)
                        | ((self.rgba[p1 + 1] as u32) << 8)
                        | ((self.rgba[p1 + 2] as u32) << 16);
                    if fg != prev_fg {
                        write_fg(
                            &mut out,
                            self.rgba[p0],
                            self.rgba[p0 + 1],
                            self.rgba[p0 + 2],
                        );
                        prev_fg = fg;
                    }
                    if bg != prev_bg {
                        write_bg(
                            &mut out,
                            self.rgba[p1],
                            self.rgba[p1 + 1],
                            self.rgba[p1 + 2],
                        );
                        prev_bg = bg;
                    }
                    out.push('▀');
                }
                out.push_str("\x1b[0m\n");
            }
            return out;
        }

        for r in 0..self.rows {
            let mut prev_fg = u32::MAX;
            let mut prev_bg = u32::MAX;
            for c in 0..self.cols {
                let i = r * self.cols + c;
                let ch = char::from_u32(self.chars[i]).unwrap_or(' ');
                let hb = self.has_bg[i] != 0;
                if ch == ' ' && !hb {
                    if prev_bg != u32::MAX {
                        out.push_str("\x1b[49m");
                        prev_bg = u32::MAX;
                    }
                    out.push(' ');
                    continue;
                }
                if hb {
                    let bg = self.bg_rgba[i];
                    if bg != prev_bg {
                        write_bg(
                            &mut out,
                            (bg & 0xff) as u8,
                            ((bg >> 8) & 0xff) as u8,
                            ((bg >> 16) & 0xff) as u8,
                        );
                        prev_bg = bg;
                    }
                } else if prev_bg != u32::MAX {
                    out.push_str("\x1b[49m");
                    prev_bg = u32::MAX;
                }
                if ch != ' ' {
                    let fg = self.fg_rgba[i];
                    if fg != prev_fg {
                        write_fg(
                            &mut out,
                            (fg & 0xff) as u8,
                            ((fg >> 8) & 0xff) as u8,
                            ((fg >> 16) & 0xff) as u8,
                        );
                        prev_fg = fg;
                    }
                }
                out.push(ch);
            }
            out.push_str("\x1b[0m\n");
        }
        out
    }
}
