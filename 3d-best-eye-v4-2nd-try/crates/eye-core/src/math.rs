//! Fast deterministic math, value noise, Bayer dithering, and color helpers.

use std::f32::consts::PI;

pub const TAU: f32 = PI * 2.0;
pub type Rgb = [f32; 3];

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
pub fn gauss(x: f32, s: f32) -> f32 {
    if s <= 1e-6 || x.abs() > 3.2 * s {
        0.0
    } else {
        let u = x / s;
        (-u * u).exp()
    }
}

#[inline(always)]
pub fn h2(x: f32, y: f32) -> f32 {
    (x * x + y * y).sqrt()
}

#[inline(always)]
pub fn exp_approach(current: f32, target: f32, tau: f32, dt: f32) -> f32 {
    if tau <= 1e-5 {
        target
    } else {
        current + (target - current) * (1.0 - (-dt / tau).exp())
    }
}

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
pub fn scale_rgb(dst: &mut Rgb, s: f32) {
    dst[0] *= s;
    dst[1] *= s;
    dst[2] *= s;
}

#[inline(always)]
pub fn luma(c: Rgb) -> f32 {
    clamp(
        (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255.0,
        0.0,
        1.0,
    )
}

#[inline(always)]
pub fn lerp_rgb(a: Rgb, b: Rgb, t: f32) -> Rgb {
    [
        lerp(a[0], b[0], t),
        lerp(a[1], b[1], t),
        lerp(a[2], b[2], t),
    ]
}

#[inline(always)]
pub fn hash2(ix: i32, iy: i32) -> f32 {
    let mut n = ix
        .wrapping_mul(374_761_393)
        .wrapping_add(iy.wrapping_mul(668_265_263)) as u32;
    n = (n ^ (n >> 13)).wrapping_mul(1_274_126_177);
    n ^= n >> 16;
    (n as f32) * (1.0 / 4_294_967_295.0)
}

#[inline(always)]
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

#[inline(always)]
pub fn fbm2(x: f32, y: f32) -> f32 {
    let mut sum = 0.0;
    let mut amp = 0.55;
    let mut fx = x;
    let mut fy = y;
    for _ in 0..3 {
        sum += vnoise(fx, fy) * amp;
        fx = fx * 2.03 + 13.7;
        fy = fy * 2.07 - 9.2;
        amp *= 0.45;
    }
    sum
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
pub fn bayer4(col: usize, row: usize) -> f32 {
    BAYER4[((row & 3) << 2) | (col & 3)]
}

/// Deterministic Mulberry32 PRNG matching the original JS seed generator.
#[derive(Clone, Debug)]
pub struct Rng {
    state: u32,
}

impl Rng {
    pub fn new(seed: u32) -> Self {
        Self { state: seed }
    }

    #[inline]
    pub fn next_f32(&mut self) -> f32 {
        self.state = self.state.wrapping_add(0x6D2B_79F5);
        let mut t = self.state;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        ((t ^ (t >> 14)) as f32) * (1.0 / 4_294_967_296.0)
    }

    #[inline]
    pub fn range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + (hi - lo) * self.next_f32()
    }
}

/// Smooth Hue/Saturation/Brightness/Temperature grading in RGB [0..255].
/// Used exclusively on skin channels so sclera/iris/pupil are never tinted.
pub fn grade_skin_rgb(
    c: Rgb,
    hue_deg: f32,
    brightness: f32,
    saturation: f32,
    temperature: f32,
) -> Rgb {
    let mut r = c[0] / 255.0;
    let mut g = c[1] / 255.0;
    let mut b = c[2] / 255.0;

    // Hue shift using Rodrigues rotation around (1,1,1)/sqrt(3)
    if hue_deg.abs() > 0.1 {
        let rad = hue_deg * PI / 180.0;
        let cos_a = rad.cos();
        let sin_a = rad.sin();
        let k = (1.0 - cos_a) / 3.0;
        let s = sin_a * 0.577_350_26;
        let nr = r * (cos_a + k) + g * (k - s) + b * (k + s);
        let ng = r * (k + s) + g * (cos_a + k) + b * (k - s);
        let nb = r * (k - s) + g * (k + s) + b * (cos_a + k);
        r = nr;
        g = ng;
        b = nb;
    }

    // Saturation
    if (saturation - 1.0).abs() > 0.001 {
        let l = 0.299 * r + 0.587 * g + 0.114 * b;
        r = l + (r - l) * saturation;
        g = l + (g - l) * saturation;
        b = l + (b - l) * saturation;
    }

    // Temperature (-1 cool blue -> +1 warm amber-peach)
    if temperature.abs() > 0.001 {
        r += temperature * 0.14;
        g += temperature * 0.03;
        b -= temperature * 0.14;
    }

    // Brightness (lift-aware gamma for dark skins so stylized black can stay crisp)
    if (brightness - 1.0).abs() > 0.001 {
        if brightness < 1.0 {
            let p = 1.0 + (1.0 - brightness) * 1.1;
            r = clamp(r, 0.0, 1.0).powf(p) * brightness;
            g = clamp(g, 0.0, 1.0).powf(p) * brightness;
            b = clamp(b, 0.0, 1.0).powf(p) * brightness;
        } else {
            let lift = (brightness - 1.0) * 0.35;
            r = r * brightness + lift * (1.0 - r);
            g = g * brightness + lift * (1.0 - g);
            b = b * brightness + lift * (1.0 - b);
        }
    }

    [
        clamp(r * 255.0, 0.0, 255.0),
        clamp(g * 255.0, 0.0, 255.0),
        clamp(b * 255.0, 0.0, 255.0),
    ]
}

/// Apply global brightness / contrast / saturation grading in 0..255 space.
#[inline(always)]
pub fn apply_color_grade(c: &mut Rgb, brightness: f32, contrast: f32, saturation: f32) {
    let mut r = c[0];
    let mut g = c[1];
    let mut b = c[2];
    if (saturation - 1.0).abs() > 0.002 {
        let l = 0.299 * r + 0.587 * g + 0.114 * b;
        r = l + (r - l) * saturation;
        g = l + (g - l) * saturation;
        b = l + (b - l) * saturation;
    }
    if (contrast - 1.0).abs() > 0.002 {
        r = (r - 120.0) * contrast + 120.0;
        g = (g - 120.0) * contrast + 120.0;
        b = (b - 120.0) * contrast + 120.0;
    }
    if (brightness - 1.0).abs() > 0.002 {
        r *= brightness;
        g *= brightness;
        b *= brightness;
    }
    c[0] = clamp(r, 0.0, 255.0);
    c[1] = clamp(g, 0.0, 255.0);
    c[2] = clamp(b, 0.0, 255.0);
}

#[inline(always)]
pub fn hex_to_rgb(hex: &str) -> Rgb {
    let h = hex.trim().trim_start_matches('#');
    if h.len() == 6 {
        let r = u8::from_str_radix(&h[0..2], 16).unwrap_or(255) as f32;
        let g = u8::from_str_radix(&h[2..4], 16).unwrap_or(79) as f32;
        let b = u8::from_str_radix(&h[4..6], 16).unwrap_or(154) as f32;
        [r, g, b]
    } else {
        [255.0, 79.0, 154.0]
    }
}
