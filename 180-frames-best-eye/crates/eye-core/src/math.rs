pub const PI: f32 = core::f32::consts::PI;
pub const TAU: f32 = core::f32::consts::TAU;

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

/// Smooth Hermite interpolation in `[a, b]`. Safe when `a == b`.
#[inline(always)]
pub fn sstep(a: f32, b: f32, x: f32) -> f32 {
    let span = b - a;
    if span.abs() < 1e-6 {
        return if x >= b { 1.0 } else { 0.0 };
    }
    let t = clamp((x - a) / span, 0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

#[inline(always)]
pub fn smoother(t: f32) -> f32 {
    let t = clamp(t, 0.0, 1.0);
    t * t * t * (t * (t * 6.0 - 15.0) + 10.0)
}

#[inline(always)]
pub fn gauss(x: f32, s: f32) -> f32 {
    let s = s.max(1e-5);
    if x > 3.1 * s || x < -3.1 * s {
        0.0
    } else {
        let u = x / s;
        (-u * u).exp()
    }
}

#[inline(always)]
pub fn h2(a: f32, b: f32) -> f32 {
    (a * a + b * b).sqrt()
}

#[inline(always)]
pub fn exp_approach(cur: f32, target: f32, dt: f32, tau: f32) -> f32 {
    let k = 1.0 - (-dt / tau.max(0.008)).exp();
    cur + (target - cur) * k
}

#[inline(always)]
pub fn hash2(x: i32, y: i32) -> f32 {
    let mut n = (x as u32)
        .wrapping_mul(374_761_393)
        .wrapping_add((y as u32).wrapping_mul(668_265_263));
    n = (n ^ (n >> 13)).wrapping_mul(1_274_126_177);
    (n ^ (n >> 16)) as f32 / 4_294_967_295.0
}

#[inline(always)]
pub fn vnoise(x: f32, y: f32) -> f32 {
    let fx0 = x.floor();
    let fy0 = y.floor();
    let ix = fx0 as i32;
    let iy = fy0 as i32;
    let fx = x - fx0;
    let fy = y - fy0;
    let sx = fx * fx * (3.0 - 2.0 * fx);
    let sy = fy * fy * (3.0 - 2.0 * fy);
    lerp(
        lerp(hash2(ix, iy), hash2(ix + 1, iy), sx),
        lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), sx),
        sy,
    )
}

#[inline(always)]
pub fn fbm2(x: f32, y: f32) -> f32 {
    vnoise(x, y) * 0.65 + vnoise(x * 2.13 + 13.7, y * 2.13 + 7.1) * 0.35
}

/// 4x4 Bayer ordered dithering threshold in `(0, 1)`.
const BAYER4: [f32; 16] = [
    0.5 / 16.0,  8.5 / 16.0,  2.5 / 16.0,  10.5 / 16.0,
    12.5 / 16.0, 4.5 / 16.0,  14.5 / 16.0, 6.5 / 16.0,
    3.5 / 16.0,  11.5 / 16.0, 1.5 / 16.0,  9.5 / 16.0,
    15.5 / 16.0, 7.5 / 16.0,  13.5 / 16.0, 5.5 / 16.0,
];

#[inline(always)]
pub fn bayer4(x: usize, y: usize) -> f32 {
    BAYER4[((y & 3) << 2) | (x & 3)]
}

/// Deterministic fast Mulberry32 PRNG (matches the original JS mulberry32 bit-for-bit).
#[derive(Clone, Debug)]
pub struct Rng {
    state: u32,
}

impl Rng {
    pub fn new(seed: u32) -> Self {
        Self { state: seed }
    }

    #[inline(always)]
    pub fn next_f32(&mut self) -> f32 {
        self.state = self.state.wrapping_add(0x6d2b_79f5);
        let mut t = (self.state ^ (self.state >> 15)).wrapping_mul(1 | self.state);
        t = (t.wrapping_add((t ^ (t >> 7)).wrapping_mul(61 | t))) ^ t;
        (t ^ (t >> 14)) as f32 / 4_294_967_295.0
    }

    #[inline(always)]
    pub fn range(&mut self, a: f32, b: f32) -> f32 {
        a + self.next_f32() * (b - a)
    }

    /// Approximate zero-mean Gaussian in `[-1, 1]`.
    #[inline(always)]
    pub fn gauss(&mut self) -> f32 {
        (self.next_f32() + self.next_f32() + self.next_f32()) / 1.5 - 1.0
    }
}

#[inline(always)]
pub fn clamp_u8(v: f32) -> u8 {
    if v <= 0.0 {
        0
    } else if v >= 255.0 {
        255
    } else {
        (v + 0.5) as u8
    }
}
