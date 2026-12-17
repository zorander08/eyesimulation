//! Fast math primitives, value noise, Bayer dithering, deterministic RNG, and RGB/HSL helpers.

use core::f32::consts::TAU;

pub type Rgb = [u8; 3];
pub type RgbF = [f32; 3];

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
    let t = clamp(t, 0.0, 1.0);
    t * t * t * (t * (t * 6.0 - 15.0) + 10.0)
}

#[inline(always)]
pub fn gauss(x: f32, s: f32) -> f32 {
    if x > 3.1 * s || x < -3.1 * s {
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
pub fn mix_rgb_in_place(dst: &mut RgbF, src: Rgb, t: f32) {
    if t <= 0.001 {
        return;
    }
    let k = if t >= 1.0 { 1.0 } else { t };
    dst[0] += (src[0] as f32 - dst[0]) * k;
    dst[1] += (src[1] as f32 - dst[1]) * k;
    dst[2] += (src[2] as f32 - dst[2]) * k;
}

#[inline(always)]
pub fn mix_rgbf_in_place(dst: &mut RgbF, src: RgbF, t: f32) {
    if t <= 0.001 {
        return;
    }
    let k = if t >= 1.0 { 1.0 } else { t };
    dst[0] += (src[0] - dst[0]) * k;
    dst[1] += (src[1] - dst[1]) * k;
    dst[2] += (src[2] - dst[2]) * k;
}

#[inline(always)]
pub fn scale_rgb(dst: &mut RgbF, s: f32) {
    dst[0] *= s;
    dst[1] *= s;
    dst[2] *= s;
}

#[inline(always)]
pub fn lum_of(c: RgbF) -> f32 {
    clamp(
        (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255.0,
        0.0,
        1.0,
    )
}

#[inline(always)]
pub fn hash2(x: i32, y: i32) -> f32 {
    let mut n = x
        .wrapping_mul(374_761_393)
        .wrapping_add(y.wrapping_mul(668_265_263)) as u32;
    n = (n ^ (n >> 13)).wrapping_mul(1_274_126_177);
    (n ^ (n >> 16)) as f32 * (1.0 / 4_294_967_295.0)
}

#[inline(always)]
pub fn vnoise(x: f32, y: f32) -> f32 {
    let ix = x.floor();
    let iy = y.floor();
    let fx = x - ix;
    let fy = y - iy;
    let sx = fx * fx * (3.0 - 2.0 * fx);
    let sy = fy * fy * (3.0 - 2.0 * fy);
    let xi = ix as i32;
    let yi = iy as i32;
    let a = lerp(hash2(xi, yi), hash2(xi + 1, yi), sx);
    let b = lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), sx);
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

/// Deterministic Mulberry32 PRNG matching the legacy seeded micro-anatomy generators.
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
        (t ^ (t >> 14)) as f32 * (1.0 / 4_294_967_296.0)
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

/// Parses `#RGB` or `#RRGGBB` into an RGB triplet.
pub fn parse_hex_rgb(hex: &str, fallback: Rgb) -> Rgb {
    let s = hex.trim().trim_start_matches('#');
    if s.len() == 3 {
        let r = u8::from_str_radix(&s[0..1], 16).ok().map(|v| v * 17);
        let g = u8::from_str_radix(&s[1..2], 16).ok().map(|v| v * 17);
        let b = u8::from_str_radix(&s[2..3], 16).ok().map(|v| v * 17);
        if let (Some(r), Some(g), Some(b)) = (r, g, b) {
            return [r, g, b];
        }
    } else if s.len() == 6 {
        let r = u8::from_str_radix(&s[0..2], 16).ok();
        let g = u8::from_str_radix(&s[2..4], 16).ok();
        let b = u8::from_str_radix(&s[4..6], 16).ok();
        if let (Some(r), Some(g), Some(b)) = (r, g, b) {
            return [r, g, b];
        }
    }
    fallback
}

/// Converts normalized RGB `[0..1]` to `(hue [0..1], sat [0..1], light [0..1])`.
fn rgb_to_hsl(r: f32, g: f32, b: f32) -> (f32, f32, f32) {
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
    (h, s, l)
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

fn hsl_to_rgb(h: f32, s: f32, l: f32) -> (f32, f32, f32) {
    if s < 1e-5 {
        return (l, l, l);
    }
    let q = if l < 0.5 {
        l * (1.0 + s)
    } else {
        l + s - l * s
    };
    let p = 2.0 * l - q;
    (
        hue_to_rgb(p, q, h + 1.0 / 3.0),
        hue_to_rgb(p, q, h),
        hue_to_rgb(p, q, h - 1.0 / 3.0),
    )
}

/// Applies hue shift (degrees), brightness multiplier, saturation multiplier,
/// and color temperature (`-1` cool .. `+1` warm) to a single RGB color.
pub fn adjust_skin_rgb(c: Rgb, hue_deg: f32, brightness: f32, saturation: f32, temp: f32) -> Rgb {
    if hue_deg.abs() < 0.05
        && (brightness - 1.0).abs() < 0.002
        && (saturation - 1.0).abs() < 0.002
        && temp.abs() < 0.002
    {
        return c;
    }
    let (h, s, l) = rgb_to_hsl(
        c[0] as f32 / 255.0,
        c[1] as f32 / 255.0,
        c[2] as f32 / 255.0,
    );
    let nh = (h + hue_deg / 360.0).rem_euclid(1.0);
    let ns = clamp(s * saturation, 0.0, 1.0);
    let (mut r, mut g, mut b) = hsl_to_rgb(nh, ns, l);
    // Brightness: preserve deep skin contrast gently below 1 and avoid clipping harshly above 1
    r *= brightness;
    g *= brightness;
    b *= brightness;
    // Temperature: warm adds red/gold and trims blue; cool lifts blue/cyan and trims red
    let t = clamp(temp, -1.0, 1.0);
    r += t * 0.14;
    g += t * 0.03;
    b -= t * 0.16;
    [
        clamp(r * 255.0, 0.0, 255.0).round() as u8,
        clamp(g * 255.0, 0.0, 255.0).round() as u8,
        clamp(b * 255.0, 0.0, 255.0).round() as u8,
    ]
}

pub const TWO_PI: f32 = TAU;
