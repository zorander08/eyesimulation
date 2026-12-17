//! Modular anatomy subsystem dispatching Entity, Masculine (`best-eye/`),
//! and Feminine (`second-best-eye/`), plus precomputed LUTs & deterministic micro-anatomy.

pub mod entity;
pub mod feminine;
pub mod masculine;
pub mod pupil;

use std::sync::OnceLock;

use crate::math::{clamp, h2, lerp, sstep, Mulberry32, TAU};
use crate::types::{AnatomyId, AnatomyParams, EyePose};

pub use feminine::FeminineRig;

pub const IRIS_D: f32 = 0.88;
pub const IRIS_LUT_SIZE: usize = 128;

#[inline]
pub fn base_iris_radius(anatomy: AnatomyId, params: &AnatomyParams) -> f32 {
    let base = match anatomy {
        AnatomyId::Entity => 0.62,
        AnatomyId::Masculine => 0.50,
        // `second-best-eye/` jewel iris proportion
        AnatomyId::Feminine => 0.54,
    };
    base * clamp(params.iris_size, 0.72, 1.28)
}

#[inline]
pub fn iris_center_y_offset(anatomy: AnatomyId) -> f32 {
    match anatomy {
        AnatomyId::Entity => 0.0,
        AnatomyId::Masculine => -0.042,
        AnatomyId::Feminine => -0.088,
    }
}

#[derive(Clone, Copy, Debug)]
pub struct ApertureSlice {
    pub t: f32,
    pub in_range: bool,
    pub upper: f32,
    pub lower: f32,
    pub upper_crease: f32,
    pub lower_crease: f32,
    pub brow_fold: f32,
    pub crease_mask: f32,
    pub su: f32,
    pub sl: f32,
    pub midline: f32,
    pub left_x: f32,
    pub right_x: f32,
    pub inner_y: f32,
    pub outer_y: f32,
    pub upper_slope: f32,
    pub lower_slope: f32,
    pub lash_line_w: f32,
}

#[inline]
pub fn aperture_at(
    x: f32,
    pose: &EyePose,
    anatomy: AnatomyId,
    params: &AnatomyParams,
    fem_rig: Option<&FeminineRig>,
) -> ApertureSlice {
    match anatomy {
        AnatomyId::Entity => entity::aperture_at(x, pose, params),
        AnatomyId::Masculine => masculine::aperture_at(x, pose, params),
        AnatomyId::Feminine => {
            if let Some(rig) = fem_rig {
                feminine::aperture_at(x, rig, pose)
            } else {
                let rig = FeminineRig::build(params, pose);
                feminine::aperture_at(x, &rig, pose)
            }
        }
    }
}

#[derive(Clone, Copy)]
struct IrisFeature {
    x: f32,
    y: f32,
    r: f32,
    s: f32,
    ca: f32,
    sa: f32,
    bright: bool,
}

#[derive(Clone)]
pub struct VeinBranch {
    pub pts: Vec<[f32; 2]>,
    pub w: f32,
}

#[derive(Clone, Copy)]
pub struct CiliumSeed {
    pub theta: f32,
    pub len: f32,
    pub bend: f32,
    pub weight: f32,
}

#[derive(Clone, Copy)]
pub struct FilamentSeed {
    pub theta: f32,
    pub len: f32,
    pub phase: f32,
    pub freq: f32,
    pub curve: f32,
    pub weight: f32,
}

#[derive(Clone, Copy)]
pub struct PapillaSeed {
    pub theta: f32,
    pub u: f32,
    pub r: f32,
    pub bright: f32,
}

#[derive(Clone, Copy)]
pub struct SporeSeed {
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub phase: f32,
    pub size: f32,
}

#[derive(Clone, Copy)]
pub struct MascLashSeed {
    pub t: f32,
    pub len: f32,
    pub angle: f32,
    pub curl: f32,
    pub thick: f32,
    pub weight: f32,
    pub priority: f32,
    pub lower: bool,
}

#[derive(Clone, Copy)]
pub struct FemLashSeed {
    pub t: f32,
    pub upper: bool,
    pub len: f32,
    pub angle: f32,
    pub curl: f32,
    pub thick: f32,
    pub cluster: f32,
}

pub struct MicroAnatomy {
    pub crypt_lut: Vec<f32>,
    pub fleck_lut: Vec<f32>,
    pub veins: Vec<VeinBranch>,
    pub cilia: Vec<CiliumSeed>,
    pub filaments: Vec<FilamentSeed>,
    pub papillae: Vec<PapillaSeed>,
    pub spores: Vec<SporeSeed>,
    pub masc_lashes: Vec<MascLashSeed>,
    pub fem_lashes: Vec<FemLashSeed>,
}

impl MicroAnatomy {
    pub fn global() -> &'static Self {
        static INSTANCE: OnceLock<MicroAnatomy> = OnceLock::new();
        INSTANCE.get_or_init(Self::build)
    }

    #[inline(always)]
    pub fn sample_iris_lut(&self, tx: f32, ty: f32) -> (f32, f32) {
        let fx = ((tx + 1.1) * (1.0 / 2.2)) * (IRIS_LUT_SIZE - 1) as f32;
        let fy = ((ty + 1.1) * (1.0 / 2.2)) * (IRIS_LUT_SIZE - 1) as f32;
        if fx < 0.0 || fy < 0.0 {
            return (0.0, 0.0);
        }
        let ix = fx as usize;
        let iy = fy as usize;
        if ix >= IRIS_LUT_SIZE - 1 || iy >= IRIS_LUT_SIZE - 1 {
            return (0.0, 0.0);
        }
        let dx = fx - ix as f32;
        let dy = fy - iy as f32;
        let i00 = iy * IRIS_LUT_SIZE + ix;
        let i10 = i00 + 1;
        let i01 = i00 + IRIS_LUT_SIZE;
        let i11 = i01 + 1;
        let c = lerp(
            lerp(self.crypt_lut[i00], self.crypt_lut[i10], dx),
            lerp(self.crypt_lut[i01], self.crypt_lut[i11], dx),
            dy,
        );
        let f = lerp(
            lerp(self.fleck_lut[i00], self.fleck_lut[i10], dx),
            lerp(self.fleck_lut[i01], self.fleck_lut[i11], dx),
            dy,
        );
        (c, f)
    }

    fn build() -> Self {
        // 1. Precomputed 128x128 bilinear iris crypt & fleck LUT (eliminates 124 loop iterations/pixel!)
        let mut rnd = Mulberry32::new(1977);
        let mut crypts = Vec::with_capacity(46);
        for _ in 0..46 {
            let a = rnd.next_f32() * TAU;
            let rad = 0.28 + 0.66 * rnd.next_f32().powf(0.78);
            crypts.push(IrisFeature {
                x: a.cos() * rad,
                y: a.sin() * rad,
                r: 0.036 + rnd.next_f32() * 0.088,
                s: 0.4 + rnd.next_f32() * 0.55,
                ca: a.cos(),
                sa: a.sin(),
                bright: false,
            });
        }
        let mut flecks = Vec::with_capacity(84);
        for _ in 0..84 {
            let a = rnd.next_f32() * TAU;
            let rad = 0.18 + 0.78 * rnd.next_f32();
            flecks.push(IrisFeature {
                x: a.cos() * rad,
                y: a.sin() * rad,
                r: 0.018 + rnd.next_f32() * 0.044,
                s: 0.35 + rnd.next_f32() * 0.65,
                ca: a.cos(),
                sa: a.sin(),
                bright: rnd.next_f32() > 0.22,
            });
        }

        let mut crypt_lut = vec![0.0f32; IRIS_LUT_SIZE * IRIS_LUT_SIZE];
        let mut fleck_lut = vec![0.0f32; IRIS_LUT_SIZE * IRIS_LUT_SIZE];
        for py in 0..IRIS_LUT_SIZE {
            let ty = (py as f32 / (IRIS_LUT_SIZE - 1) as f32) * 2.2 - 1.1;
            for px in 0..IRIS_LUT_SIZE {
                let tx = (px as f32 / (IRIS_LUT_SIZE - 1) as f32) * 2.2 - 1.1;
                if tx * tx + ty * ty > 1.25 {
                    continue;
                }
                let mut ca = 0.0f32;
                let mut fa = 0.0f32;
                for fe in &crypts {
                    let dx = tx - fe.x;
                    let dy = ty - fe.y;
                    if dx.abs() > 0.24 || dy.abs() > 0.24 {
                        continue;
                    }
                    let dist = h2(
                        (dx * fe.ca + dy * fe.sa) / (fe.r * 1.9),
                        (-dx * fe.sa + dy * fe.ca) / fe.r,
                    );
                    if dist < 1.0 {
                        ca = ca.max((1.0 - dist) * fe.s);
                    }
                }
                for fe in &flecks {
                    let dx = tx - fe.x;
                    let dy = ty - fe.y;
                    if dx.abs() > 0.11 || dy.abs() > 0.11 {
                        continue;
                    }
                    let dist = h2(dx, dy) / fe.r;
                    if dist < 1.0 {
                        if fe.bright {
                            fa = fa.max((1.0 - dist) * fe.s);
                        } else {
                            ca = ca.max((1.0 - dist) * fe.s * 0.8);
                        }
                    }
                }
                let idx = py * IRIS_LUT_SIZE + px;
                crypt_lut[idx] = ca;
                fleck_lut[idx] = fa;
            }
        }

        // 2. Branching scleral capillaries (seed 4411)
        let mut vr = Mulberry32::new(4411);
        let mut veins = Vec::new();
        fn grow_vein(
            vr: &mut Mulberry32,
            out: &mut Vec<VeinBranch>,
            mut x: f32,
            mut y: f32,
            mut a: f32,
            w: f32,
            depth: u8,
        ) {
            let mut pts = vec![[x, y]];
            let steps = (7.0 + vr.next_f32() * 11.0).round() as usize;
            for _ in 0..steps {
                a += (vr.next_f32() - 0.5) * 0.76;
                x += a.cos() * 0.044;
                y += a.sin() * 0.044;
                let dist = h2(x, y);
                if !(0.58..=1.24).contains(&dist) {
                    break;
                }
                pts.push([x, y]);
                if depth < 3 && vr.next_f32() < 0.26 {
                    let side = if vr.next_f32() < 0.5 { -1.0 } else { 1.0 };
                    let delta = side * (0.42 + vr.next_f32() * 0.72);
                    grow_vein(vr, out, x, y, a + delta, w * 0.62, depth + 1);
                }
            }
            if pts.len() > 2 {
                out.push(VeinBranch { pts, w });
            }
        }
        let pi = core::f32::consts::PI;
        for (rx, ry, ra, rw) in [
            (-1.14, 0.06, 0.06, 0.75),
            (-1.08, -0.24, -0.20, 0.50),
            (-1.06, 0.32, 0.38, 0.46),
            (1.16, -0.04, pi - 0.08, 0.78),
            (1.10, 0.28, pi + 0.34, 0.52),
            (1.10, -0.28, pi - 0.36, 0.46),
        ] {
            grow_vein(&mut vr, &mut veins, rx, ry, ra, rw, 0);
        }

        // 3. Entity radial cilia (seed 3109)
        let mut cr = Mulberry32::new(3109);
        let mut cilia = Vec::with_capacity(116);
        for i in 0..116 {
            let theta = (i as f32 / 116.0) * TAU + (cr.next_f32() - 0.5) * 0.04;
            let is_outer = i % 2 == 0;
            let s = (theta * 6.0 + 0.8).sin();
            let cluster = 0.55 + 0.45 * s * s;
            let base_len = if is_outer {
                0.065 + cr.next_f32() * 0.14
            } else {
                0.035 + cr.next_f32() * 0.065
            };
            cilia.push(CiliumSeed {
                theta,
                len: base_len * cluster,
                bend: (cr.next_f32() - 0.5) * 0.65,
                weight: (if is_outer { 0.52 } else { 0.36 }) + cr.next_f32() * 0.34,
            });
        }

        // 4. Entity trailing bio-filaments (seed 7717)
        let mut fr = Mulberry32::new(7717);
        let anchor_angles = [
            -2.98f32, -2.72, -2.35, -1.88, -1.25, -0.78, -0.34, -0.08, 0.16, 0.44, 0.86, 1.38,
            1.82, 2.28, 2.68, 2.94,
        ];
        let mut filaments = Vec::with_capacity(anchor_angles.len());
        for a in anchor_angles {
            let lateral = 0.72 + 0.65 * a.cos().abs();
            filaments.push(FilamentSeed {
                theta: a + (fr.next_f32() - 0.5) * 0.08,
                len: (0.22 + fr.next_f32() * 0.36) * lateral,
                phase: fr.next_f32() * TAU,
                freq: 0.48 + fr.next_f32() * 0.72,
                curve: (fr.next_f32() - 0.5) * 1.15,
                weight: 0.42 + fr.next_f32() * 0.38,
            });
        }

        // 5. Entity sensory papillae (seed 5521)
        let mut pr = Mulberry32::new(5521);
        let mut papillae = Vec::with_capacity(34);
        for _ in 0..34 {
            papillae.push(PapillaSeed {
                theta: pr.next_f32() * TAU,
                u: 0.68 + pr.next_f32() * 0.24,
                r: 0.022 + pr.next_f32() * 0.038,
                bright: 0.45 + pr.next_f32() * 0.55,
            });
        }

        // 6. Floating ambient spores (seed 9001)
        let mut sr = Mulberry32::new(9001);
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

        // 7. Masculine lashes from `best-eye/` (dense, sleek, laterally-swept, zero comb teeth!)
        let masc_lashes = masculine::build_lashes();

        // 8. Feminine lashes from `second-best-eye/` (velvety sweeping anime-realistic tapered wedges!)
        let fem_lashes = feminine::build_lashes();

        // Ensure sstep is kept referenced if needed across submodules
        let _ = sstep(0.0, 1.0, 0.5);

        Self {
            crypt_lut,
            fleck_lut,
            veins,
            cilia,
            filaments,
            papillae,
            spores,
            masc_lashes,
            fem_lashes,
        }
    }
}
