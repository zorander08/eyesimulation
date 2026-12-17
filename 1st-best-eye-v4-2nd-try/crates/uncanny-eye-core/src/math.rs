//! Deterministic math, noise, dithering, color-space transforms, and 2D SDF helpers.

use core::f32::consts::SQRT_2;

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
pub fn sstep(edge0: f32, edge1: f32, x: f32) -> f32 {
    let denom = edge1 - edge0;
    let t = if denom.abs() < 1e-7 {
        if x >= edge1 {
            1.0
        } else {
            0.0
        }
    } else {
        clamp((x - edge0) / denom, 0.0, 1.0)
    };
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
    if x > lim || x < -lim || s <= 1e-6 {
        0.0
    } else {
        let r = x / s;
        (-r * r).exp()
    }
}

#[inline(always)]
pub fn h2(a: f32, b: f32) -> f32 {
    (a * a + b * b).sqrt()
}

#[inline(always)]
pub fn exp_approach(cur: f32, target: f32, dt: f32, tau: f32) -> f32 {
    cur + (target - cur) * (1.0 - (-dt / tau.max(0.008)).exp())
}

#[inline(always)]
pub fn hash2(x: i32, y: i32) -> f32 {
    let mut n = (x as u32)
        .wrapping_mul(374_761_393)
        .wrapping_add((y as u32).wrapping_mul(668_265_263));
    n = (n ^ (n >> 13)).wrapping_mul(1_274_126_177);
    (n ^ (n >> 16)) as f32 * (1.0 / 4_294_967_295.0)
}

#[inline]
pub fn vnoise(x: f32, y: f32) -> f32 {
    let ix = x.floor() as i32;
    let iy = y.floor() as i32;
    let fx = x - ix as f32;
    let fy = y - iy as f32;
    let sx = fx * fx * (3.0 - 2.0 * fx);
    let sy = fy * fy * (3.0 - 2.0 * fy);
    let a = lerp(hash2(ix, iy), hash2(ix + 1, iy), sx);
    let b = lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), sx);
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

/// Deterministic Mulberry32 PRNG matching the original JS procedural seeds.
#[derive(Clone, Debug)]
pub struct Rng {
    state: u32,
}

impl Rng {
    pub fn new(seed: u32) -> Self {
        Self { state: seed }
    }

    #[inline]
    pub fn next_u32(&mut self) -> u32 {
        self.state = self.state.wrapping_add(0x6d2b_79f5);
        let mut t = (self.state ^ (self.state >> 15)).wrapping_mul(1 | self.state);
        t = (t.wrapping_add((t ^ (t >> 7)).wrapping_mul(61 | t))) ^ t;
        t ^ (t >> 14)
    }

    #[inline]
    pub fn next_f32(&mut self) -> f32 {
        self.next_u32() as f32 * (1.0 / 4_294_967_296.0)
    }

    #[inline]
    pub fn range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + self.next_f32() * (hi - lo)
    }

    /// Approximate zero-mean Gaussian in `[-1, 1]`.
    #[inline]
    pub fn gauss(&mut self) -> f32 {
        (self.next_f32() + self.next_f32() + self.next_f32()) / 1.5 - 1.0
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

#[inline(always)]
pub fn luminance(r: f32, g: f32, b: f32) -> f32 {
    clamp(
        (0.299 * r + 0.587 * g + 0.114 * b) * (1.0 / 255.0),
        0.0,
        1.0,
    )
}

#[inline(always)]
pub fn normalize3(v: [f32; 3]) -> [f32; 3] {
    let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
    if l > 1e-6 {
        [v[0] / l, v[1] / l, v[2] / l]
    } else {
        [0.0, 0.0, 1.0]
    }
}

/// Convert RGB in `[0, 1]` to HSL in `([0, 360), [0, 1], [0, 1])`.
pub fn rgb_to_hsl(r: f32, g: f32, b: f32) -> (f32, f32, f32) {
    let max = r.max(g).max(b);
    let min = r.min(g).min(b);
    let l = 0.5 * (max + min);
    let d = max - min;
    if d < 1e-6 {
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
    h *= 60.0;
    (h, s, l)
}

/// Convert HSL in `([0, 360), [0, 1], [0, 1])` to RGB in `[0, 1]`.
pub fn hsl_to_rgb(h: f32, s: f32, l: f32) -> [f32; 3] {
    if s < 1e-6 {
        return [l, l, l];
    }
    let q = if l < 0.5 {
        l * (1.0 + s)
    } else {
        l + s - l * s
    };
    let p = 2.0 * l - q;
    let hk = (h.rem_euclid(360.0)) / 360.0;
    let hue2rgb = |mut t: f32| -> f32 {
        if t < 0.0 {
            t += 1.0;
        }
        if t > 1.0 {
            t -= 1.0;
        }
        if t < 1.0 / 6.0 {
            p + (q - p) * 6.0 * t
        } else if t < 0.5 {
            q
        } else if t < 2.0 / 3.0 {
            p + (q - p) * (2.0 / 3.0 - t) * 6.0
        } else {
            p
        }
    };
    [
        hue2rgb(hk + 1.0 / 3.0),
        hue2rgb(hk),
        hue2rgb(hk - 1.0 / 3.0),
    ]
}

/// Exact Euclidean 2D signed distance to a symmetric classic heart (Inigo Quilez),
/// spanning `x ∈ [-0.55, 0.55]`, `y ∈ [0.0, 1.10]` with `y` pointing upward.
/// Negative inside the heart, `0` on the boundary, positive outside.
#[inline]
pub fn sd_heart(x: f32, y: f32) -> f32 {
    let ax = x.abs();
    if y + ax > 1.0 {
        let dx = ax - 0.25;
        let dy = y - 0.75;
        (dx * dx + dy * dy).sqrt() - SQRT_2 * 0.25
    } else {
        let dx1 = ax;
        let dy1 = y - 1.0;
        let m = 0.5 * (ax + y).max(0.0);
        let dx2 = ax - m;
        let dy2 = y - m;
        let d = (dx1 * dx1 + dy1 * dy1).min(dx2 * dx2 + dy2 * dy2);
        let sign = if ax - y >= 0.0 { 1.0 } else { -1.0 };
        d.sqrt() * sign
    }
}
