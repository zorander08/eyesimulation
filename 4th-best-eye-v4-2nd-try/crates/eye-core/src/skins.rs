//! Merged skin tone system (best-eye v1 + 3d-best-eye v3 + extreme porcelain/ebony/obsidian shades).
//! Skin adjustments (hue, brightness, saturation, temperature) NEVER alter sclera, iris, or pupil.

use crate::math::{clamp, hsv_to_rgb, rgb_to_hsv};
use crate::types::{Rgb, SkinAdjust};

#[derive(Clone, Copy, Debug)]
pub struct SkinPalette {
    pub id: &'static str,
    pub deep: Rgb,
    pub shadow: Rgb,
    pub base: Rgb,
    pub light: Rgb,
    pub highlight: Rgb,
    pub crease: Rgb,
    pub blush: Rgb,
    pub waterline: Rgb,
    pub caruncle: Rgb,
    pub lash: Rgb,
    pub brow: Rgb,
    pub sclera: Rgb,
    pub sclera_shadow: Rgb,
    pub vein: Rgb,
}

pub const SKIN_COUNT: usize = 14;

pub const SKINS: [SkinPalette; SKIN_COUNT] = [
    // 0: Porcelain White — true luminous ultra-pale porcelain
    SkinPalette {
        id: "porcelain-white",
        deep: [96.0, 82.0, 86.0],
        shadow: [188.0, 170.0, 168.0],
        base: [242.0, 232.0, 228.0],
        light: [252.0, 246.0, 243.0],
        highlight: [255.0, 253.0, 251.0],
        crease: [148.0, 118.0, 120.0],
        blush: [236.0, 176.0, 178.0],
        waterline: [244.0, 204.0, 204.0],
        caruncle: [204.0, 128.0, 134.0],
        lash: [18.0, 15.0, 20.0],
        brow: [36.0, 30.0, 36.0],
        sclera: [246.0, 246.0, 250.0],
        sclera_shadow: [160.0, 168.0, 196.0],
        vein: [190.0, 102.0, 112.0],
    },
    // 1: Porcelain (v1/v2 classic — Masculine v2 exact default values!)
    SkinPalette {
        id: "porcelain",
        deep: [78.0, 52.0, 56.0],
        shadow: [152.0, 114.0, 114.0],
        base: [214.0, 184.0, 174.0],
        light: [240.0, 220.0, 210.0],
        highlight: [252.0, 240.0, 234.0],
        crease: [96.0, 58.0, 62.0],
        blush: [212.0, 128.0, 134.0],
        waterline: [218.0, 154.0, 158.0],
        caruncle: [196.0, 108.0, 116.0],
        lash: [22.0, 18.0, 24.0],
        brow: [42.0, 34.0, 40.0],
        sclera: [244.0, 244.0, 248.0],
        sclera_shadow: [152.0, 158.0, 186.0],
        vein: [188.0, 96.0, 108.0],
    },
    // 2: Ivory Rose (v3 Feminine exact default values!)
    SkinPalette {
        id: "ivory-rose",
        deep: [22.0, 14.0, 18.0],
        shadow: [172.0, 120.0, 118.0],
        base: [236.0, 194.0, 184.0],
        light: [252.0, 230.0, 224.0],
        highlight: [255.0, 242.0, 238.0],
        crease: [118.0, 72.0, 78.0],
        blush: [232.0, 144.0, 148.0],
        waterline: [240.0, 192.0, 192.0],
        caruncle: [198.0, 108.0, 118.0],
        lash: [22.0, 15.0, 24.0],
        brow: [46.0, 32.0, 38.0],
        sclera: [244.0, 242.0, 244.0],
        sclera_shadow: [154.0, 156.0, 182.0],
        vein: [190.0, 112.0, 124.0],
    },
    // 3: Ivory (v1)
    SkinPalette {
        id: "ivory",
        deep: [54.0, 36.0, 34.0],
        shadow: [128.0, 92.0, 82.0],
        base: [196.0, 156.0, 136.0],
        light: [230.0, 198.0, 178.0],
        highlight: [248.0, 228.0, 212.0],
        crease: [84.0, 52.0, 48.0],
        blush: [186.0, 118.0, 106.0],
        waterline: [208.0, 148.0, 140.0],
        caruncle: [176.0, 98.0, 98.0],
        lash: [20.0, 15.0, 16.0],
        brow: [46.0, 34.0, 30.0],
        sclera: [238.0, 238.0, 240.0],
        sclera_shadow: [132.0, 142.0, 166.0],
        vein: [178.0, 86.0, 92.0],
    },
    // 4: Cool Alabaster (v3)
    SkinPalette {
        id: "cool-alabaster",
        deep: [14.0, 14.0, 20.0],
        shadow: [130.0, 112.0, 114.0],
        base: [206.0, 188.0, 182.0],
        light: [238.0, 226.0, 222.0],
        highlight: [250.0, 242.0, 240.0],
        crease: [78.0, 66.0, 74.0],
        blush: [182.0, 134.0, 138.0],
        waterline: [212.0, 178.0, 178.0],
        caruncle: [164.0, 98.0, 106.0],
        lash: [14.0, 14.0, 18.0],
        brow: [36.0, 32.0, 38.0],
        sclera: [236.0, 238.0, 242.0],
        sclera_shadow: [128.0, 138.0, 160.0],
        vein: [172.0, 98.0, 108.0],
    },
    // 5: Warm Peach (v3)
    SkinPalette {
        id: "warm-peach",
        deep: [20.0, 13.0, 11.0],
        shadow: [164.0, 112.0, 88.0],
        base: [226.0, 176.0, 144.0],
        light: [248.0, 214.0, 188.0],
        highlight: [255.0, 234.0, 214.0],
        crease: [110.0, 68.0, 52.0],
        blush: [224.0, 136.0, 112.0],
        waterline: [234.0, 180.0, 164.0],
        caruncle: [186.0, 102.0, 94.0],
        lash: [22.0, 14.0, 14.0],
        brow: [48.0, 32.0, 26.0],
        sclera: [242.0, 238.0, 232.0],
        sclera_shadow: [152.0, 148.0, 160.0],
        vein: [184.0, 104.0, 98.0],
    },
    // 6: Warm Sand (v1 medium)
    SkinPalette {
        id: "warm-sand",
        deep: [52.0, 32.0, 24.0],
        shadow: [122.0, 82.0, 62.0],
        base: [186.0, 138.0, 106.0],
        light: [222.0, 178.0, 144.0],
        highlight: [244.0, 212.0, 184.0],
        crease: [78.0, 46.0, 36.0],
        blush: [182.0, 108.0, 88.0],
        waterline: [202.0, 136.0, 122.0],
        caruncle: [172.0, 92.0, 88.0],
        lash: [18.0, 13.0, 12.0],
        brow: [42.0, 28.0, 22.0],
        sclera: [238.0, 235.0, 232.0],
        sclera_shadow: [134.0, 134.0, 150.0],
        vein: [176.0, 82.0, 82.0],
    },
    // 7: Olive (v1)
    SkinPalette {
        id: "olive",
        deep: [44.0, 30.0, 22.0],
        shadow: [104.0, 76.0, 58.0],
        base: [164.0, 128.0, 98.0],
        light: [204.0, 168.0, 134.0],
        highlight: [232.0, 204.0, 174.0],
        crease: [68.0, 44.0, 34.0],
        blush: [158.0, 98.0, 82.0],
        waterline: [188.0, 128.0, 116.0],
        caruncle: [162.0, 88.0, 86.0],
        lash: [16.0, 13.0, 12.0],
        brow: [36.0, 28.0, 22.0],
        sclera: [234.0, 234.0, 230.0],
        sclera_shadow: [124.0, 128.0, 142.0],
        vein: [168.0, 80.0, 82.0],
    },
    // 8: Golden Honey (v3)
    SkinPalette {
        id: "golden-honey",
        deep: [18.0, 12.0, 8.0],
        shadow: [142.0, 94.0, 62.0],
        base: [204.0, 148.0, 106.0],
        light: [238.0, 192.0, 150.0],
        highlight: [252.0, 220.0, 184.0],
        crease: [88.0, 54.0, 34.0],
        blush: [198.0, 114.0, 84.0],
        waterline: [210.0, 154.0, 130.0],
        caruncle: [164.0, 86.0, 76.0],
        lash: [16.0, 11.0, 10.0],
        brow: [38.0, 24.0, 18.0],
        sclera: [240.0, 236.0, 228.0],
        sclera_shadow: [136.0, 132.0, 142.0],
        vein: [176.0, 98.0, 86.0],
    },
    // 9: Bronze (v1 dark)
    SkinPalette {
        id: "bronze",
        deep: [34.0, 18.0, 14.0],
        shadow: [82.0, 48.0, 34.0],
        base: [138.0, 90.0, 64.0],
        light: [182.0, 130.0, 96.0],
        highlight: [218.0, 172.0, 138.0],
        crease: [50.0, 26.0, 20.0],
        blush: [148.0, 76.0, 66.0],
        waterline: [176.0, 110.0, 102.0],
        caruncle: [152.0, 78.0, 78.0],
        lash: [12.0, 10.0, 10.0],
        brow: [26.0, 18.0, 15.0],
        sclera: [236.0, 233.0, 230.0],
        sclera_shadow: [128.0, 124.0, 138.0],
        vein: [168.0, 76.0, 78.0],
    },
    // 10: Espresso (v1 very dark)
    SkinPalette {
        id: "espresso",
        deep: [20.0, 12.0, 10.0],
        shadow: [52.0, 32.0, 24.0],
        base: [94.0, 62.0, 46.0],
        light: [138.0, 98.0, 76.0],
        highlight: [182.0, 142.0, 118.0],
        crease: [30.0, 16.0, 14.0],
        blush: [112.0, 56.0, 52.0],
        waterline: [156.0, 94.0, 92.0],
        caruncle: [138.0, 68.0, 72.0],
        lash: [10.0, 8.0, 9.0],
        brow: [20.0, 14.0, 12.0],
        sclera: [236.0, 232.0, 228.0],
        sclera_shadow: [122.0, 118.0, 132.0],
        vein: [160.0, 72.0, 76.0],
    },
    // 11: Deep Ebony — truly rich near-black melanin (not muddy brown!) with crisp cool-neutral rim sheen
    SkinPalette {
        id: "deep-ebony",
        deep: [6.0, 5.0, 6.0],
        shadow: [18.0, 14.0, 14.0],
        base: [38.0, 29.0, 27.0],
        light: [76.0, 60.0, 56.0],
        highlight: [122.0, 102.0, 96.0],
        crease: [9.0, 6.0, 7.0],
        blush: [62.0, 34.0, 36.0],
        waterline: [138.0, 84.0, 86.0],
        caruncle: [132.0, 66.0, 72.0],
        lash: [6.0, 5.0, 7.0],
        brow: [10.0, 8.0, 9.0],
        sclera: [242.0, 240.0, 240.0],
        sclera_shadow: [126.0, 128.0, 148.0],
        vein: [164.0, 76.0, 82.0],
    },
    // 12: Stylized Obsidian — dramatic stylized jet-black skin with cool slate-violet sculptural specular rim
    SkinPalette {
        id: "stylized-obsidian",
        deep: [3.0, 3.0, 5.0],
        shadow: [12.0, 13.0, 19.0],
        base: [26.0, 28.0, 38.0],
        light: [58.0, 62.0, 80.0],
        highlight: [106.0, 114.0, 142.0],
        crease: [4.0, 4.0, 8.0],
        blush: [48.0, 38.0, 64.0],
        waterline: [96.0, 88.0, 114.0],
        caruncle: [112.0, 68.0, 88.0],
        lash: [4.0, 4.0, 6.0],
        brow: [8.0, 8.0, 12.0],
        sclera: [246.0, 248.0, 255.0],
        sclera_shadow: [118.0, 128.0, 166.0],
        vein: [148.0, 84.0, 116.0],
    },
    // 13: Moonlight Alabaster (v1/v3)
    SkinPalette {
        id: "moonlight",
        deep: [32.0, 36.0, 50.0],
        shadow: [94.0, 102.0, 124.0],
        base: [162.0, 168.0, 186.0],
        light: [212.0, 216.0, 228.0],
        highlight: [242.0, 244.0, 252.0],
        crease: [58.0, 62.0, 84.0],
        blush: [158.0, 128.0, 156.0],
        waterline: [192.0, 156.0, 174.0],
        caruncle: [164.0, 108.0, 126.0],
        lash: [16.0, 18.0, 28.0],
        brow: [34.0, 36.0, 50.0],
        sclera: [242.0, 245.0, 250.0],
        sclera_shadow: [126.0, 140.0, 172.0],
        vein: [164.0, 96.0, 118.0],
    },
];

pub fn skin_by_id(idx: u8) -> SkinPalette {
    SKINS.get(idx as usize).copied().unwrap_or(SKINS[2])
}

pub fn skin_index_by_str(name: &str) -> Option<u8> {
    let q = name.trim().to_ascii_lowercase().replace([' ', '_'], "-");
    SKINS.iter().position(|s| s.id == q).map(|i| i as u8)
}

#[inline]
fn grade_skin_channel(c: Rgb, adj: &SkinAdjust) -> Rgb {
    let (h, s, v) = rgb_to_hsv(c[0], c[1], c[2]);
    let nh = h + clamp(adj.hue, -60.0, 60.0);
    let ns = clamp(s * clamp(adj.saturation, 0.0, 1.9), 0.0, 1.0);
    let nv = clamp(v * clamp(adj.brightness, 0.25, 1.75), 0.0, 1.0);
    let mut out = hsv_to_rgb(nh, ns, nv);
    let temp = clamp(adj.temperature, -1.0, 1.0);
    if temp.abs() > 0.002 {
        out[0] = clamp(out[0] + temp * 26.0, 0.0, 255.0);
        out[1] = clamp(out[1] + temp * 4.0, 0.0, 255.0);
        out[2] = clamp(out[2] - temp * 24.0, 0.0, 255.0);
    }
    out
}

/// Applies user skin tuning ONLY to skin/lid/crease/blush/waterline ramp entries.
/// Sclera, sclera_shadow, vein, lash, and brow remain untouched.
pub fn resolve_skin(
    idx: u8,
    adj: &SkinAdjust,
    lash_override: Option<Rgb>,
    custom_lash: bool,
) -> SkinPalette {
    let mut sk = skin_by_id(idx);
    let changed = adj.hue.abs() > 0.05
        || (adj.brightness - 1.0).abs() > 0.005
        || (adj.saturation - 1.0).abs() > 0.005
        || adj.temperature.abs() > 0.005;
    if changed {
        sk.deep = grade_skin_channel(sk.deep, adj);
        sk.shadow = grade_skin_channel(sk.shadow, adj);
        sk.base = grade_skin_channel(sk.base, adj);
        sk.light = grade_skin_channel(sk.light, adj);
        sk.highlight = grade_skin_channel(sk.highlight, adj);
        sk.crease = grade_skin_channel(sk.crease, adj);
        sk.blush = grade_skin_channel(sk.blush, adj);
        // Waterline stays softly tinted pink but shifts gently with brightness/temperature
        sk.waterline = [
            clamp(
                sk.waterline[0] * (0.72 + 0.28 * adj.brightness) + adj.temperature * 10.0,
                0.0,
                255.0,
            ),
            clamp(sk.waterline[1] * (0.72 + 0.28 * adj.brightness), 0.0, 255.0),
            clamp(
                sk.waterline[2] * (0.72 + 0.28 * adj.brightness) - adj.temperature * 8.0,
                0.0,
                255.0,
            ),
        ];
    }
    if custom_lash {
        if let Some(lc) = lash_override {
            sk.lash = lc;
            sk.brow = [
                clamp(lc[0] * 1.15 + 8.0, 0.0, 255.0),
                clamp(lc[1] * 1.15 + 8.0, 0.0, 255.0),
                clamp(lc[2] * 1.15 + 8.0, 0.0, 255.0),
            ];
        }
    }
    sk
}
