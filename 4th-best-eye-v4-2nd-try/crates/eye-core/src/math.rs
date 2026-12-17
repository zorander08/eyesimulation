//! Fast deterministic math, value noise, Bayer dithering, and PRNG helpers.

use core::f32::consts::{PI, SQRT_2, TAU};

pub const PI_F: f32 = PI;
pub const TAU_F: f32 = TAU;

#[inline(always)]
pub fn clamp(v: f32, a: f32, b: f32) -> f32 {
    if v < a {
        a
    } else if v > b {
        b
    } else {
        v
    }
}

#[inline(always)]
pub fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

#[inline(always)]
pub fn sstep(a: f32, b: f32, x: f32) -> f32 {
    let t = clamp((x - a) / (b - a), 0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

#[inline(always)]
pub fn smoother(t: f32) -> f32 {
    let c = clamp(t, 0.0, 1.0);
    c * c * c * (c * (c * 6.0 - 15.0) + 10.0)
}

#[inline(always)]
pub fn gauss(x: f32, s: f32) -> f32 {
    let lim = 3.2 * s;
    if x > lim || x < -lim {
        0.0
    } else {
        let q = x / s;
        (-q * q).exp()
    }
}

#[inline(always)]
pub fn h2(a: f32, b: f32) -> f32 {
    (a * a + b * b).sqrt()
}

#[inline(always)]
pub fn exp_approach(cur: f32, target: f32, dt: f32, tau: f32) -> f32 {
    let t = if tau < 0.008 { 0.008 } else { tau };
    cur + (target - cur) * (1.0 - (-dt / t).exp())
}

#[inline(always)]
pub fn hash2(x: i32, y: i32) -> f32 {
    let mut n = x
        .wrapping_mul(374_761_393)
        .wrapping_add(y.wrapping_mul(668_265_263));
    n = (n ^ ((n as u32) >> 13) as i32).wrapping_mul(1_274_126_177);
    let u = (n ^ ((n as u32) >> 16) as i32) as u32;
    (u as f32) * (1.0 / 4_294_967_295.0)
}

#[inline(always)]
pub fn vnoise(x: f32, y: f32) -> f32 {
    let ix = x.floor();
    let iy = y.floor();
    let fx = x - ix;
    let fy = y - iy;
    let sx = fx * fx * (3.0 - 2.0 * fx);
    let sy = fy * fy * (3.0 - 2.0 * fy);
    let ixi = ix as i32;
    let iyi = iy as i32;
    let a = lerp(hash2(ixi, iyi), hash2(ixi + 1, iyi), sx);
    let b = lerp(hash2(ixi, iyi + 1), hash2(ixi + 1, iyi + 1), sx);
    lerp(a, b, sy)
}

#[inline(always)]
pub fn fbm2(x: f32, y: f32) -> f32 {
    vnoise(x, y) * 0.65 + vnoise(x * 2.13 + 13.7, y * 2.13 + 7.1) * 0.35
}

const BAYER4: [f32; 16] = [
    0.5 / 16.0,
    8.5 / 16.0,
    2.5 / 16.0,
    10.5 / 16.0,
    12.5 / 16.0,
    4.5 / 16.0,
    14.5 / 16.0,
    6.5 / 16.0,
    3.5 / 16.0,
    11.5 / 16.0,
    1.5 / 16.0,
    9.5 / 16.0,
    15.5 / 16.0,
    7.5 / 16.0,
    13.5 / 16.0,
    5.5 / 16.0,
];

#[inline(always)]
pub fn bayer4(x: usize, y: usize) -> f32 {
    BAYER4[((y & 3) << 2) | (x & 3)]
}

/// Exact 2D heart signed distance function (Inigo Quilez), Y-up:
/// bottom tip at (0, 0), center cleft at (0, 1), lobe peaks at (±0.25, 1.1035).
#[inline(always)]
pub fn sd_heart(px_in: f32, py: f32) -> f32 {
    let px = px_in.abs();
    if py + px > 1.0 {
        let dx = px - 0.25;
        let dy = py - 0.75;
        (dx * dx + dy * dy).sqrt() - SQRT_2 * 0.25
    } else {
        let dy1 = py - 1.0;
        let d1 = px * px + dy1 * dy1;
        let m = 0.5 * (px + py).max(0.0);
        let dx2 = px - m;
        let dy2 = py - m;
        let d2 = dx2 * dx2 + dy2 * dy2;
        let sgn = if px >= py { 1.0 } else { -1.0 };
        d1.min(d2).sqrt() * sgn
    }
}

#[inline(always)]
pub fn mix_rgb(dst: &mut [f32; 3], src: [f32; 3], t: f32) {
    if t <= 0.001 {
        return;
    }
    let k = if t >= 1.0 { 1.0 } else { t };
    dst[0] += (src[0] - dst[0]) * k;
    dst[1] += (src[1] - dst[1]) * k;
    dst[2] += (src[2] - dst[2]) * k;
}

/// Deterministic Mulberry32 PRNG (matches original JS seeded micro-anatomy).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rng {
    state: u32,
}

impl Rng {
    pub const fn new(seed: u32) -> Self {
        Self { state: seed }
    }

    #[inline(always)]
    pub fn next_f32(&mut self) -> f32 {
        self.state = self.state.wrapping_add(0x6D2B_79F5);
        let a = self.state;
        let mut t = (a ^ (a >> 15)).wrapping_mul(1 | a);
        t = t.wrapping_add((t ^ (t >> 7)).wrapping_mul(61 | t)) ^ t;
        let out = t ^ (t >> 14);
        (out as f32) * (1.0 / 4_294_967_295.0)
    }

    #[inline(always)]
    pub fn range(&mut self, a: f32, b: f32) -> f32 {
        a + self.next_f32() * (b - a)
    }

    #[inline(always)]
    pub fn gauss_approx(&mut self) -> f32 {
        (self.next_f32() + self.next_f32() + self.next_f32()) / 1.5 - 1.0
    }
}

/// RGB <-> HSV helpers used strictly for user skin tone grading (never sclera/iris/pupil).
pub fn rgb_to_hsv(r: f32, g: f32, b: f32) -> (f32, f32, f32) {
    let rf = r / 255.0;
    let gf = g / 255.0;
    let bf = b / 255.0;
    let max = rf.max(gf).max(bf);
    let min = rf.min(gf).min(bf);
    let d = max - min;
    let h = if d < 1e-6 {
        0.0
    } else if (max - rf).abs() < 1e-6 {
        let mut v = (gf - bf) / d;
        if gf < bf {
            v += 6.0;
        }
        v * 60.0
    } else if (max - gf).abs() < 1e-6 {
        ((bf - rf) / d + 2.0) * 60.0
    } else {
        ((rf - gf) / d + 4.0) * 60.0
    };
    let s = if max < 1e-6 { 0.0 } else { d / max };
    (h, s, max)
}

pub fn hsv_to_rgb(h: f32, s: f32, v: f32) -> [f32; 3] {
    let hh = ((h % 360.0) + 360.0) % 360.0;
    let c = v * s;
    let x = c * (1.0 - (((hh / 60.0) % 2.0) - 1.0).abs());
    let m = v - c;
    let (r, g, b) = if hh < 60.0 {
        (c, x, 0.0)
    } else if hh < 120.0 {
        (x, c, 0.0)
    } else if hh < 180.0 {
        (0.0, c, x)
    } else if hh < 240.0 {
        (0.0, x, c)
    } else if hh < 300.0 {
        (x, 0.0, c)
    } else {
        (c, 0.0, x)
    };
    [
        clamp((r + m) * 255.0, 0.0, 255.0),
        clamp((g + m) * 255.0, 0.0, 255.0),
        clamp((b + m) * 255.0, 0.0, 255.0),
    ]
}
