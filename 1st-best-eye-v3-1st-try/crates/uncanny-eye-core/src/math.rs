//! Fast deterministic math, value noise, Bayer dithering, and seeded PRNG helpers.

pub const PI: f32 = core::f32::consts::PI;
pub const TAU: f32 = core::f32::consts::TAU;

#[inline(always)]
pub fn clamp(v: f32, lo: f32, hi: f32) -> f32 {
    if v < lo {
        lo
    } else if v > hi {
        hi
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
    let denom = b - a;
    if denom.abs() < 1e-7 {
        return if x >= b { 1.0 } else { 0.0 };
    }
    let t = clamp((x - a) / denom, 0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

#[inline(always)]
pub fn smoother(t: f32) -> f32 {
    let c = clamp(t, 0.0, 1.0);
    c * c * c * (c * (c * 6.0 - 15.0) + 10.0)
}

#[inline(always)]
pub fn gauss(x: f32, s: f32) -> f32 {
    if s <= 1e-6 {
        return 0.0;
    }
    if x > 3.2 * s || x < -3.2 * s {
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
    if dt <= 0.0 {
        return cur;
    }
    let k = 1.0 - (-dt / tau.max(0.008)).exp();
    cur + (target - cur) * k
}

#[inline(always)]
pub fn hash2(x: i32, y: i32) -> f32 {
    let mut n = x
        .wrapping_mul(374_761_393)
        .wrapping_add(y.wrapping_mul(668_265_263)) as u32;
    n = (n ^ (n >> 13)).wrapping_mul(1_274_126_177);
    (n ^ (n >> 16)) as f32 * (1.0 / 4_294_967_295.0)
}

#[inline]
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

#[inline]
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

/// Mulberry32 generator matching the deterministic micro-anatomy seeds of the original repo.
#[derive(Clone, Debug)]
pub struct Mulberry32 {
    state: u32,
}

impl Mulberry32 {
    pub fn new(seed: u32) -> Self {
        Self { state: seed }
    }

    #[inline]
    pub fn next_f32(&mut self) -> f32 {
        self.state = self.state.wrapping_add(0x6d2b_79f5);
        let mut t = (self.state ^ (self.state >> 15)).wrapping_mul(1 | self.state);
        t = (t.wrapping_add((t ^ (t >> 7)).wrapping_mul(61 | t))) ^ t;
        (t ^ (t >> 14)) as f32 * (1.0 / 4_294_967_295.0)
    }
}

/// Fast deterministic XorShift64* PRNG for runtime behavior & animation.
#[derive(Clone, Debug)]
pub struct Rng {
    state: u64,
}

impl Rng {
    pub fn new(seed: u64) -> Self {
        let s = if seed == 0 {
            0x9e37_79b9_7f4a_7c15
        } else {
            seed
        };
        Self { state: s }
    }

    #[inline]
    pub fn next_u64(&mut self) -> u64 {
        let mut x = self.state;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.state = x;
        x.wrapping_mul(0x2545_f491_4f6c_dd1d)
    }

    #[inline]
    pub fn next_f32(&mut self) -> f32 {
        ((self.next_u64() >> 40) as f32) * (1.0 / 16_777_216.0)
    }

    #[inline]
    pub fn range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + self.next_f32() * (hi - lo)
    }

    /// Approximate zero-mean Gaussian in `[-1, 1]`.
    #[inline]
    pub fn gauss_approx(&mut self) -> f32 {
        (self.next_f32() + self.next_f32() + self.next_f32()) / 1.5 - 1.0
    }

    #[inline]
    pub fn chance(&mut self, p: f32) -> bool {
        self.next_f32() < p
    }
}

/// RGB triple in `0.0..=255.0` floating-point space.
pub type Rgb = [f32; 3];

#[inline(always)]
pub fn mix_rgb(dst: &mut Rgb, src: Rgb, t: f32) {
    if t <= 0.001 {
        return;
    }
    let k = if t >= 1.0 { 1.0 } else { t };
    dst[0] += (src[0] - dst[0]) * k;
    dst[1] += (src[1] - dst[1]) * k;
    dst[2] += (src[2] - dst[2]) * k;
}

#[inline(always)]
pub fn lerp_rgb(a: Rgb, b: Rgb, t: f32) -> Rgb {
    let k = clamp(t, 0.0, 1.0);
    [
        a[0] + (b[0] - a[0]) * k,
        a[1] + (b[1] - a[1]) * k,
        a[2] + (b[2] - a[2]) * k,
    ]
}

#[inline(always)]
pub fn luma_01(c: Rgb) -> f32 {
    clamp(
        (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) * (1.0 / 255.0),
        0.0,
        1.0,
    )
}

#[inline(always)]
pub fn to_u8(v: f32) -> u8 {
    clamp(v, 0.0, 255.0).round() as u8
}

/// Converts `0..255` RGB to `(h in 0..1, s in 0..1, l in 0..1)`.
pub fn rgb_to_hsl(c: Rgb) -> (f32, f32, f32) {
    let r = clamp(c[0] / 255.0, 0.0, 1.0);
    let g = clamp(c[1] / 255.0, 0.0, 1.0);
    let b = clamp(c[2] / 255.0, 0.0, 1.0);
    let max = r.max(g).max(b);
    let min = r.min(g).min(b);
    let l = 0.5 * (max + min);
    let d = max - min;
    if d < 1e-5 {
        return (0.0, 0.0, l);
    }
    let s = if l > 0.5 {
        d / (2.0 - max - min)
    } else {
        d / (max + min)
    };
    let mut h = if (max - r).abs() < 1e-6 {
        (g - b) / d + if g < b { 6.0 } else { 0.0 }
    } else if (max - g).abs() < 1e-6 {
        (b - r) / d + 2.0
    } else {
        (r - g) / d + 4.0
    };
    h /= 6.0;
    (h.rem_euclid(1.0), clamp(s, 0.0, 1.0), clamp(l, 0.0, 1.0))
}

fn hue_to_rgb(p: f32, q: f32, mut t: f32) -> f32 {
    if t < 0.0 {
        t += 1.0;
    }
    if t > 1.0 {
        t -= 1.0;
    }
    if t < 1.0 / 6.0 {
        return p + (q - p) * 6.0 * t;
    }
    if t < 0.5 {
        return q;
    }
    if t < 2.0 / 3.0 {
        return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
    }
    p
}

/// Converts `(h in 0..1, s in 0..1, l in 0..1)` to `0..255` RGB.
pub fn hsl_to_rgb(h: f32, s: f32, l: f32) -> Rgb {
    let sc = clamp(s, 0.0, 1.0);
    let lc = clamp(l, 0.0, 1.0);
    if sc < 1e-5 {
        let v = lc * 255.0;
        return [v, v, v];
    }
    let q = if lc < 0.5 {
        lc * (1.0 + sc)
    } else {
        lc + sc - lc * sc
    };
    let p = 2.0 * lc - q;
    let hr = h.rem_euclid(1.0);
    [
        hue_to_rgb(p, q, hr + 1.0 / 3.0) * 255.0,
        hue_to_rgb(p, q, hr) * 255.0,
        hue_to_rgb(p, q, hr - 1.0 / 3.0) * 255.0,
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hsl_roundtrip() {
        for sample in [
            [245.0, 240.0, 238.0],
            [22.0, 20.0, 28.0],
            [186.0, 138.0, 106.0],
        ] {
            let (h, s, l) = rgb_to_hsl(sample);
            let back = hsl_to_rgb(h, s, l);
            for i in 0..3 {
                assert!((sample[i] - back[i]).abs() < 0.5);
            }
        }
    }

    #[test]
    fn rng_is_deterministic() {
        let mut a = Rng::new(42);
        let mut b = Rng::new(42);
        for _ in 0..64 {
            assert_eq!(a.next_u64(), b.next_u64());
        }
    }
}
