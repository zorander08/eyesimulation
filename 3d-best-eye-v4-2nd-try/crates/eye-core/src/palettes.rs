//! Merged color palettes: irises, organism mantles, 15 extended human skins
//! (with extreme porcelain-white and deep/stylized black), lashes, backdrops,
//! and 10 terminal/artistic color mode transforms.

use crate::math::{bayer4, clamp, grade_skin_rgb, lerp, Rgb};
use crate::types::{BackdropId, CellRegion, ColorModeId};

#[derive(Clone, Copy, Debug)]
pub struct IrisPalette {
    pub id: &'static str,
    pub deep: Rgb,
    pub base: Rgb,
    pub light: Rgb,
    pub centre: Rgb,
    pub caustic: Rgb,
    pub fleck: Rgb,
    pub limbus: Rgb,
    pub crypt: Rgb,
    pub pupil_tint: Rgb,
}

#[derive(Clone, Copy, Debug)]
pub struct OrganismPalette {
    pub id: &'static str,
    pub deep: Rgb,
    pub shadow: Rgb,
    pub base: Rgb,
    pub light: Rgb,
    pub ridge: Rgb,
    pub sulcus: Rgb,
    pub cilia: Rgb,
    pub chroma: Rgb,
    pub sclera: Rgb,
    pub sclera_shadow: Rgb,
    pub vein: Rgb,
}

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

impl SkinPalette {
    /// Returns a graded copy where Hue/Brightness/Saturation/Temperature affect
    /// ONLY the surrounding skin channels — sclera, veins, iris, and pupil remain untouched.
    pub fn graded(self, hue_deg: f32, brightness: f32, saturation: f32, temp: f32) -> Self {
        if hue_deg.abs() < 0.1
            && (brightness - 1.0).abs() < 0.002
            && (saturation - 1.0).abs() < 0.002
            && temp.abs() < 0.002
        {
            return self;
        }
        let g = |c: Rgb| grade_skin_rgb(c, hue_deg, brightness, saturation, temp);
        Self {
            deep: g(self.deep),
            shadow: g(self.shadow),
            base: g(self.base),
            light: g(self.light),
            highlight: g(self.highlight),
            crease: g(self.crease),
            blush: g(self.blush),
            // Keep mucosal waterline/caruncle subtly lifted for very dark skins, never tint sclera!
            waterline: self.waterline,
            caruncle: self.caruncle,
            lash: self.lash,
            brow: self.brow,
            sclera: self.sclera,
            sclera_shadow: self.sclera_shadow,
            vein: self.vein,
            id: self.id,
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct LashColor {
    pub id: &'static str,
    pub core: Rgb,
    pub sheen: Rgb,
}

pub const IRISES: &[IrisPalette] = &[
    // --- Entity organic classics ---
    IrisPalette {
        id: "ochre",
        deep: [34.0, 42.0, 36.0],
        base: [116.0, 122.0, 74.0],
        light: [210.0, 204.0, 132.0],
        centre: [212.0, 128.0, 54.0],
        caustic: [232.0, 214.0, 132.0],
        fleck: [248.0, 226.0, 156.0],
        limbus: [18.0, 22.0, 24.0],
        crypt: [22.0, 26.0, 24.0],
        pupil_tint: [34.0, 38.0, 28.0],
    },
    IrisPalette {
        id: "cephalopod",
        deep: [22.0, 46.0, 52.0],
        base: [84.0, 142.0, 134.0],
        light: [192.0, 224.0, 194.0],
        centre: [212.0, 156.0, 78.0],
        caustic: [176.0, 238.0, 210.0],
        fleck: [248.0, 232.0, 178.0],
        limbus: [14.0, 24.0, 30.0],
        crypt: [18.0, 34.0, 40.0],
        pupil_tint: [20.0, 48.0, 52.0],
    },
    IrisPalette {
        id: "glaucous",
        deep: [28.0, 44.0, 66.0],
        base: [104.0, 138.0, 166.0],
        light: [202.0, 226.0, 242.0],
        centre: [176.0, 162.0, 122.0],
        caustic: [196.0, 232.0, 250.0],
        fleck: [238.0, 246.0, 255.0],
        limbus: [16.0, 24.0, 38.0],
        crypt: [20.0, 32.0, 50.0],
        pupil_tint: [26.0, 40.0, 62.0],
    },
    IrisPalette {
        id: "amber",
        deep: [68.0, 36.0, 14.0],
        base: [196.0, 122.0, 38.0],
        light: [250.0, 204.0, 102.0],
        centre: [142.0, 66.0, 22.0],
        caustic: [255.0, 218.0, 112.0],
        fleck: [255.0, 240.0, 178.0],
        limbus: [34.0, 18.0, 10.0],
        crypt: [52.0, 26.0, 12.0],
        pupil_tint: [64.0, 32.0, 10.0],
    },
    IrisPalette {
        id: "crimson",
        deep: [52.0, 12.0, 22.0],
        base: [168.0, 42.0, 54.0],
        light: [242.0, 122.0, 104.0],
        centre: [238.0, 164.0, 92.0],
        caustic: [255.0, 138.0, 124.0],
        fleck: [255.0, 214.0, 174.0],
        limbus: [24.0, 8.0, 14.0],
        crypt: [34.0, 10.0, 16.0],
        pupil_tint: [58.0, 12.0, 18.0],
    },
    IrisPalette {
        id: "violet",
        deep: [34.0, 22.0, 56.0],
        base: [122.0, 92.0, 168.0],
        light: [210.0, 188.0, 242.0],
        centre: [166.0, 114.0, 174.0],
        caustic: [212.0, 192.0, 255.0],
        fleck: [244.0, 226.0, 255.0],
        limbus: [18.0, 12.0, 32.0],
        crypt: [26.0, 16.0, 44.0],
        pupil_tint: [44.0, 18.0, 86.0],
    },
    IrisPalette {
        id: "emerald",
        deep: [18.0, 48.0, 34.0],
        base: [66.0, 148.0, 102.0],
        light: [178.0, 234.0, 156.0],
        centre: [198.0, 214.0, 92.0],
        caustic: [186.0, 252.0, 176.0],
        fleck: [238.0, 252.0, 196.0],
        limbus: [12.0, 28.0, 20.0],
        crypt: [14.0, 38.0, 26.0],
        pupil_tint: [14.0, 52.0, 40.0],
    },
    IrisPalette {
        id: "albino",
        deep: [96.0, 66.0, 76.0],
        base: [182.0, 154.0, 162.0],
        light: [242.0, 232.0, 232.0],
        centre: [188.0, 92.0, 98.0],
        caustic: [255.0, 218.0, 224.0],
        fleck: [255.0, 248.0, 246.0],
        limbus: [62.0, 46.0, 56.0],
        crypt: [88.0, 56.0, 68.0],
        pupil_tint: [112.0, 48.0, 62.0],
    },
    // --- Masculine signature palettes (default `steel` directly from second-best-eye!) ---
    IrisPalette {
        id: "steel",
        deep: [22.0, 44.0, 78.0],
        base: [78.0, 134.0, 186.0],
        light: [168.0, 218.0, 250.0],
        centre: [112.0, 174.0, 216.0],
        caustic: [158.0, 232.0, 255.0],
        fleck: [232.0, 248.0, 255.0],
        limbus: [14.0, 24.0, 44.0],
        crypt: [18.0, 34.0, 60.0],
        pupil_tint: [20.0, 44.0, 82.0],
    },
    IrisPalette {
        id: "shadow-amber",
        deep: [54.0, 28.0, 12.0],
        base: [176.0, 108.0, 36.0],
        light: [244.0, 194.0, 102.0],
        centre: [124.0, 58.0, 18.0],
        caustic: [255.0, 218.0, 124.0],
        fleck: [255.0, 242.0, 194.0],
        limbus: [26.0, 14.0, 8.0],
        crypt: [42.0, 22.0, 10.0],
        pupil_tint: [52.0, 24.0, 10.0],
    },
    IrisPalette {
        id: "obsidian-jade",
        deep: [14.0, 40.0, 36.0],
        base: [48.0, 126.0, 108.0],
        light: [148.0, 218.0, 194.0],
        centre: [118.0, 152.0, 82.0],
        caustic: [144.0, 244.0, 206.0],
        fleck: [224.0, 252.0, 240.0],
        limbus: [10.0, 22.0, 20.0],
        crypt: [12.0, 30.0, 28.0],
        pupil_tint: [14.0, 38.0, 32.0],
    },
    IrisPalette {
        id: "storm-hazel",
        deep: [32.0, 34.0, 28.0],
        base: [106.0, 108.0, 72.0],
        light: [192.0, 186.0, 134.0],
        centre: [178.0, 112.0, 48.0],
        caustic: [224.0, 206.0, 124.0],
        fleck: [246.0, 236.0, 188.0],
        limbus: [18.0, 18.0, 16.0],
        crypt: [24.0, 24.0, 20.0],
        pupil_tint: [28.0, 30.0, 22.0],
    },
    IrisPalette {
        id: "obsidian-silver",
        deep: [22.0, 24.0, 32.0],
        base: [88.0, 94.0, 108.0],
        light: [194.0, 202.0, 218.0],
        centre: [148.0, 140.0, 132.0],
        caustic: [204.0, 218.0, 240.0],
        fleck: [244.0, 247.0, 255.0],
        limbus: [10.0, 11.0, 16.0],
        crypt: [15.0, 17.0, 24.0],
        pupil_tint: [20.0, 24.0, 34.0],
    },
    IrisPalette {
        id: "crimson-ember",
        deep: [48.0, 10.0, 18.0],
        base: [162.0, 36.0, 48.0],
        light: [240.0, 112.0, 92.0],
        centre: [224.0, 148.0, 72.0],
        caustic: [255.0, 146.0, 98.0],
        fleck: [255.0, 214.0, 176.0],
        limbus: [22.0, 6.0, 10.0],
        crypt: [36.0, 8.0, 14.0],
        pupil_tint: [48.0, 12.0, 18.0],
    },
    // --- Feminine jewel anime-realist palettes (default `cerulean-aria` from 3d-best-eye!) ---
    IrisPalette {
        id: "cerulean-aria",
        deep: [24.0, 42.0, 106.0],
        base: [64.0, 128.0, 224.0],
        light: [152.0, 212.0, 255.0],
        centre: [174.0, 226.0, 246.0],
        caustic: [118.0, 242.0, 255.0],
        fleck: [232.0, 248.0, 255.0],
        limbus: [18.0, 24.0, 62.0],
        crypt: [20.0, 32.0, 78.0],
        pupil_tint: [22.0, 42.0, 118.0],
    },
    IrisPalette {
        id: "sapphire",
        deep: [18.0, 34.0, 96.0],
        base: [52.0, 108.0, 214.0],
        light: [122.0, 198.0, 255.0],
        centre: [108.0, 92.0, 206.0],
        caustic: [118.0, 246.0, 255.0],
        fleck: [214.0, 248.0, 255.0],
        limbus: [12.0, 22.0, 58.0],
        crypt: [16.0, 28.0, 76.0],
        pupil_tint: [22.0, 42.0, 118.0],
    },
    IrisPalette {
        id: "wisteria-dusk",
        deep: [44.0, 24.0, 96.0],
        base: [128.0, 86.0, 208.0],
        light: [212.0, 166.0, 252.0],
        centre: [242.0, 194.0, 232.0],
        caustic: [255.0, 168.0, 228.0],
        fleck: [250.0, 232.0, 255.0],
        limbus: [24.0, 14.0, 54.0],
        crypt: [34.0, 18.0, 72.0],
        pupil_tint: [44.0, 18.0, 86.0],
    },
    IrisPalette {
        id: "verdant-mist",
        deep: [16.0, 58.0, 56.0],
        base: [48.0, 158.0, 128.0],
        light: [152.0, 238.0, 198.0],
        centre: [214.0, 242.0, 168.0],
        caustic: [192.0, 255.0, 178.0],
        fleck: [238.0, 255.0, 228.0],
        limbus: [12.0, 30.0, 32.0],
        crypt: [14.0, 42.0, 42.0],
        pupil_tint: [14.0, 52.0, 44.0],
    },
    IrisPalette {
        id: "sakura-amber",
        deep: [74.0, 22.0, 48.0],
        base: [196.0, 78.0, 118.0],
        light: [252.0, 164.0, 188.0],
        centre: [255.0, 204.0, 146.0],
        caustic: [255.0, 198.0, 138.0],
        fleck: [255.0, 236.0, 232.0],
        limbus: [38.0, 12.0, 28.0],
        crypt: [54.0, 16.0, 38.0],
        pupil_tint: [76.0, 20.0, 54.0],
    },
    IrisPalette {
        id: "honey-topaz",
        deep: [76.0, 38.0, 14.0],
        base: [214.0, 142.0, 42.0],
        light: [255.0, 218.0, 118.0],
        centre: [255.0, 236.0, 168.0],
        caustic: [255.0, 242.0, 146.0],
        fleck: [255.0, 250.0, 216.0],
        limbus: [38.0, 18.0, 8.0],
        crypt: [56.0, 26.0, 10.0],
        pupil_tint: [68.0, 28.0, 12.0],
    },
    IrisPalette {
        id: "opal-silver",
        deep: [46.0, 54.0, 88.0],
        base: [152.0, 166.0, 208.0],
        light: [228.0, 234.0, 252.0],
        centre: [238.0, 206.0, 244.0],
        caustic: [176.0, 242.0, 255.0],
        fleck: [252.0, 250.0, 255.0],
        limbus: [28.0, 32.0, 54.0],
        crypt: [38.0, 42.0, 70.0],
        pupil_tint: [40.0, 46.0, 78.0],
    },
    IrisPalette {
        id: "crimson-nocturne",
        deep: [62.0, 12.0, 28.0],
        base: [184.0, 38.0, 68.0],
        light: [252.0, 122.0, 142.0],
        centre: [255.0, 182.0, 118.0],
        caustic: [255.0, 152.0, 116.0],
        fleck: [255.0, 224.0, 218.0],
        limbus: [30.0, 8.0, 16.0],
        crypt: [46.0, 10.0, 22.0],
        pupil_tint: [58.0, 12.0, 26.0],
    },
];

pub const ORGANISMS: &[OrganismPalette] = &[
    OrganismPalette {
        id: "abyssal",
        deep: [18.0, 21.0, 27.0],
        shadow: [52.0, 56.0, 68.0],
        base: [112.0, 114.0, 124.0],
        light: [182.0, 180.0, 178.0],
        ridge: [220.0, 214.0, 202.0],
        sulcus: [44.0, 34.0, 46.0],
        cilia: [148.0, 142.0, 136.0],
        chroma: [96.0, 78.0, 112.0],
        sclera: [216.0, 214.0, 206.0],
        sclera_shadow: [96.0, 104.0, 118.0],
        vein: [146.0, 72.0, 86.0],
    },
    OrganismPalette {
        id: "chitin",
        deep: [18.0, 14.0, 12.0],
        shadow: [56.0, 46.0, 38.0],
        base: [114.0, 94.0, 74.0],
        light: [184.0, 154.0, 118.0],
        ridge: [228.0, 202.0, 160.0],
        sulcus: [38.0, 24.0, 18.0],
        cilia: [154.0, 128.0, 92.0],
        chroma: [148.0, 92.0, 48.0],
        sclera: [216.0, 206.0, 188.0],
        sclera_shadow: [104.0, 94.0, 82.0],
        vein: [162.0, 76.0, 58.0],
    },
    OrganismPalette {
        id: "opal",
        deep: [28.0, 26.0, 36.0],
        shadow: [78.0, 74.0, 92.0],
        base: [146.0, 142.0, 154.0],
        light: [210.0, 206.0, 208.0],
        ridge: [242.0, 236.0, 232.0],
        sulcus: [86.0, 58.0, 78.0],
        cilia: [188.0, 178.0, 190.0],
        chroma: [144.0, 108.0, 146.0],
        sclera: [228.0, 226.0, 224.0],
        sclera_shadow: [122.0, 120.0, 140.0],
        vein: [166.0, 86.0, 114.0],
    },
    OrganismPalette {
        id: "lichen",
        deep: [16.0, 20.0, 15.0],
        shadow: [48.0, 56.0, 44.0],
        base: [104.0, 114.0, 90.0],
        light: [170.0, 178.0, 140.0],
        ridge: [216.0, 218.0, 178.0],
        sulcus: [34.0, 42.0, 30.0],
        cilia: [138.0, 148.0, 114.0],
        chroma: [136.0, 134.0, 68.0],
        sclera: [210.0, 214.0, 196.0],
        sclera_shadow: [94.0, 106.0, 92.0],
        vein: [138.0, 86.0, 74.0],
    },
    OrganismPalette {
        id: "obsidian",
        deep: [10.0, 11.0, 13.0],
        shadow: [30.0, 33.0, 38.0],
        base: [68.0, 74.0, 82.0],
        light: [134.0, 142.0, 152.0],
        ridge: [198.0, 206.0, 214.0],
        sulcus: [18.0, 16.0, 24.0],
        cilia: [112.0, 118.0, 128.0],
        chroma: [78.0, 92.0, 118.0],
        sclera: [192.0, 198.0, 204.0],
        sclera_shadow: [68.0, 76.0, 88.0],
        vein: [132.0, 62.0, 72.0],
    },
    OrganismPalette {
        id: "sanguine",
        deep: [26.0, 14.0, 16.0],
        shadow: [72.0, 42.0, 46.0],
        base: [138.0, 96.0, 92.0],
        light: [202.0, 168.0, 152.0],
        ridge: [234.0, 214.0, 194.0],
        sulcus: [58.0, 22.0, 28.0],
        cilia: [168.0, 128.0, 116.0],
        chroma: [148.0, 52.0, 62.0],
        sclera: [220.0, 210.0, 200.0],
        sclera_shadow: [118.0, 92.0, 96.0],
        vein: [176.0, 54.0, 60.0],
    },
];

/// 15 skin palettes spanning true porcelain-white through natural tones to
/// deep obsidian almost-black and dramatic stylized black.
pub const SKINS: &[SkinPalette] = &[
    // 1. True Porcelain-White (extreme bright porcelain, luminous cool-pearl shadow)
    SkinPalette {
        id: "porcelain-white",
        deep: [132.0, 124.0, 134.0],
        shadow: [198.0, 188.0, 192.0],
        base: [242.0, 236.0, 236.0],
        light: [252.0, 250.0, 250.0],
        highlight: [255.0, 255.0, 255.0],
        crease: [148.0, 128.0, 138.0],
        blush: [234.0, 192.0, 198.0],
        waterline: [238.0, 196.0, 200.0],
        caruncle: [208.0, 134.0, 146.0],
        lash: [18.0, 18.0, 24.0],
        brow: [54.0, 48.0, 56.0],
        sclera: [248.0, 249.0, 252.0],
        sclera_shadow: [168.0, 178.0, 204.0],
        vein: [186.0, 114.0, 126.0],
    },
    // 2. Very Fair
    SkinPalette {
        id: "very-fair",
        deep: [98.0, 74.0, 78.0],
        shadow: [178.0, 144.0, 142.0],
        base: [236.0, 212.0, 204.0],
        light: [250.0, 236.0, 228.0],
        highlight: [255.0, 249.0, 244.0],
        crease: [134.0, 96.0, 100.0],
        blush: [228.0, 158.0, 160.0],
        waterline: [236.0, 182.0, 184.0],
        caruncle: [202.0, 118.0, 128.0],
        lash: [18.0, 16.0, 22.0],
        brow: [52.0, 40.0, 42.0],
        sclera: [245.0, 245.0, 248.0],
        sclera_shadow: [154.0, 162.0, 188.0],
        vein: [186.0, 104.0, 114.0],
    },
    // 3. Porcelain (classic best-eye / second-best-eye default)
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
        lash: [18.0, 16.0, 22.0],
        brow: [48.0, 38.0, 42.0],
        sclera: [244.0, 243.0, 246.0],
        sclera_shadow: [148.0, 158.0, 186.0],
        vein: [188.0, 96.0, 106.0],
    },
    // 4. Ivory Rose (3d-best-eye signature feminine skin)
    SkinPalette {
        id: "ivory-rose",
        deep: [44.0, 28.0, 34.0],
        shadow: [172.0, 120.0, 118.0],
        base: [236.0, 194.0, 184.0],
        light: [252.0, 230.0, 224.0],
        highlight: [255.0, 244.0, 240.0],
        crease: [118.0, 72.0, 78.0],
        blush: [232.0, 144.0, 148.0],
        waterline: [240.0, 192.0, 192.0],
        caruncle: [198.0, 108.0, 118.0],
        lash: [22.0, 15.0, 24.0],
        brow: [58.0, 40.0, 46.0],
        sclera: [244.0, 242.0, 244.0],
        sclera_shadow: [154.0, 156.0, 182.0],
        vein: [190.0, 112.0, 124.0],
    },
    // 5. Cool Ivory (best-eye)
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
        lash: [16.0, 15.0, 20.0],
        brow: [42.0, 32.0, 30.0],
        sclera: [238.0, 238.0, 240.0],
        sclera_shadow: [132.0, 142.0, 166.0],
        vein: [178.0, 86.0, 92.0],
    },
    // 6. Cool Alabaster (3d-best-eye)
    SkinPalette {
        id: "cool-alabaster",
        deep: [40.0, 36.0, 46.0],
        shadow: [130.0, 112.0, 114.0],
        base: [206.0, 188.0, 182.0],
        light: [238.0, 226.0, 222.0],
        highlight: [250.0, 244.0, 242.0],
        crease: [78.0, 66.0, 74.0],
        blush: [182.0, 134.0, 138.0],
        waterline: [212.0, 178.0, 178.0],
        caruncle: [164.0, 98.0, 106.0],
        lash: [14.0, 14.0, 18.0],
        brow: [40.0, 38.0, 44.0],
        sclera: [236.0, 238.0, 242.0],
        sclera_shadow: [128.0, 138.0, 160.0],
        vein: [172.0, 98.0, 108.0],
    },
    // 7. Warm Peach (3d-best-eye)
    SkinPalette {
        id: "warm-peach",
        deep: [52.0, 34.0, 28.0],
        shadow: [164.0, 112.0, 88.0],
        base: [226.0, 176.0, 144.0],
        light: [248.0, 214.0, 188.0],
        highlight: [255.0, 234.0, 214.0],
        crease: [110.0, 68.0, 52.0],
        blush: [224.0, 136.0, 112.0],
        waterline: [234.0, 180.0, 164.0],
        caruncle: [186.0, 102.0, 94.0],
        lash: [22.0, 14.0, 14.0],
        brow: [48.0, 30.0, 24.0],
        sclera: [242.0, 238.0, 232.0],
        sclera_shadow: [152.0, 148.0, 160.0],
        vein: [184.0, 104.0, 98.0],
    },
    // 8. Warm Sand (best-eye)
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
        lash: [16.0, 12.0, 12.0],
        brow: [38.0, 26.0, 20.0],
        sclera: [238.0, 235.0, 232.0],
        sclera_shadow: [134.0, 134.0, 150.0],
        vein: [176.0, 82.0, 82.0],
    },
    // 9. Olive (best-eye)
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
        lash: [14.0, 12.0, 12.0],
        brow: [34.0, 26.0, 20.0],
        sclera: [234.0, 234.0, 230.0],
        sclera_shadow: [124.0, 128.0, 142.0],
        vein: [168.0, 80.0, 82.0],
    },
    // 10. Golden Honey (3d-best-eye)
    SkinPalette {
        id: "golden-honey",
        deep: [42.0, 24.0, 16.0],
        shadow: [142.0, 94.0, 62.0],
        base: [204.0, 148.0, 106.0],
        light: [238.0, 192.0, 150.0],
        highlight: [252.0, 220.0, 184.0],
        crease: [88.0, 54.0, 34.0],
        blush: [198.0, 114.0, 84.0],
        waterline: [210.0, 154.0, 130.0],
        caruncle: [164.0, 86.0, 76.0],
        lash: [16.0, 11.0, 10.0],
        brow: [36.0, 22.0, 16.0],
        sclera: [240.0, 236.0, 228.0],
        sclera_shadow: [136.0, 132.0, 142.0],
        vein: [176.0, 98.0, 86.0],
    },
    // 11. Bronze (best-eye)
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
        lash: [12.0, 9.0, 10.0],
        brow: [24.0, 16.0, 14.0],
        sclera: [236.0, 233.0, 230.0],
        sclera_shadow: [128.0, 124.0, 138.0],
        vein: [168.0, 76.0, 78.0],
    },
    // 12. Espresso (very dark brown, best-eye)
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
        lash: [8.0, 6.0, 8.0],
        brow: [16.0, 10.0, 10.0],
        sclera: [234.0, 230.0, 226.0],
        sclera_shadow: [120.0, 116.0, 130.0],
        vein: [160.0, 72.0, 76.0],
    },
    // 13. Deep Almost-Black (rich obsidian-ebony, NOT ordinary brown!)
    SkinPalette {
        id: "deep-obsidian",
        deep: [7.0, 6.0, 8.0],
        shadow: [20.0, 17.0, 21.0],
        base: [38.0, 32.0, 38.0],
        light: [68.0, 58.0, 66.0],
        highlight: [114.0, 102.0, 112.0],
        crease: [10.0, 8.0, 12.0],
        blush: [64.0, 34.0, 44.0],
        waterline: [124.0, 76.0, 84.0],
        caruncle: [112.0, 56.0, 66.0],
        lash: [4.0, 4.0, 6.0],
        brow: [8.0, 7.0, 10.0],
        sclera: [238.0, 238.0, 240.0],
        sclera_shadow: [112.0, 118.0, 138.0],
        vein: [156.0, 72.0, 82.0],
    },
    // 14. Stylized Black (matte velvet onyx with crisp cool-graphite rim sculpting)
    SkinPalette {
        id: "stylized-black",
        deep: [3.0, 3.0, 5.0],
        shadow: [11.0, 12.0, 17.0],
        base: [22.0, 25.0, 33.0],
        light: [56.0, 62.0, 78.0],
        highlight: [114.0, 122.0, 146.0],
        crease: [4.0, 4.0, 6.0],
        blush: [34.0, 28.0, 46.0],
        waterline: [96.0, 72.0, 84.0],
        caruncle: [88.0, 54.0, 68.0],
        lash: [2.0, 2.0, 3.0],
        brow: [5.0, 6.0, 8.0],
        sclera: [242.0, 244.0, 248.0],
        sclera_shadow: [108.0, 118.0, 146.0],
        vein: [150.0, 76.0, 92.0],
    },
    // 15. Moonlight Alabaster (best-eye)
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
        lash: [14.0, 16.0, 26.0],
        brow: [36.0, 40.0, 56.0],
        sclera: [242.0, 245.0, 250.0],
        sclera_shadow: [126.0, 140.0, 172.0],
        vein: [164.0, 96.0, 118.0],
    },
];

pub const LASH_COLORS: &[LashColor] = &[
    LashColor {
        id: "obsidian",
        core: [14.0, 14.0, 20.0],
        sheen: [108.0, 116.0, 138.0],
    },
    LashColor {
        id: "espresso",
        core: [34.0, 20.0, 16.0],
        sheen: [134.0, 102.0, 86.0],
    },
    LashColor {
        id: "ash",
        core: [48.0, 50.0, 58.0],
        sheen: [148.0, 154.0, 168.0],
    },
    LashColor {
        id: "indigo",
        core: [20.0, 22.0, 48.0],
        sheen: [122.0, 134.0, 196.0],
    },
    LashColor {
        id: "auburn",
        core: [58.0, 24.0, 20.0],
        sheen: [164.0, 104.0, 92.0],
    },
    LashColor {
        id: "frost",
        core: [176.0, 186.0, 204.0],
        sheen: [242.0, 246.0, 255.0],
    },
];

pub fn find_iris(id: &str) -> IrisPalette {
    // Support legacy alias `steel-ice`, `amethyst-rose`, `honey`, `celestial-jade`, `rose-quartz`
    let mapped = match id {
        "steel-ice" => "steel",
        "amethyst-rose" => "wisteria-dusk",
        "honey" => "honey-topaz",
        "celestial-jade" => "verdant-mist",
        "rose-quartz" => "sakura-amber",
        other => other,
    };
    IRISES
        .iter()
        .copied()
        .find(|p| p.id == mapped)
        .unwrap_or(IRISES[0])
}

pub fn find_organism(id: &str) -> OrganismPalette {
    ORGANISMS
        .iter()
        .copied()
        .find(|p| p.id == id)
        .unwrap_or(ORGANISMS[0])
}

pub fn find_skin(id: &str) -> SkinPalette {
    let mapped = match id {
        "warm" => "warm-peach",
        "olive-dusk" => "olive",
        "warm-bronze" => "bronze",
        "fair" => "very-fair",
        "black" | "ebony" => "stylized-black",
        other => other,
    };
    SKINS
        .iter()
        .copied()
        .find(|p| p.id == mapped)
        .unwrap_or(SKINS[2]) // porcelain
}

pub fn find_lash_color(id: &str) -> LashColor {
    LASH_COLORS
        .iter()
        .copied()
        .find(|p| p.id == id)
        .unwrap_or(LASH_COLORS[0])
}

pub fn color_mode_void_bg(mode: ColorModeId) -> Rgb {
    match mode {
        ColorModeId::Truecolor => [6.0, 7.0, 9.0],
        ColorModeId::Ansi256 | ColorModeId::Ansi16 => [0.0, 0.0, 0.0],
        ColorModeId::Mono => [5.0, 5.0, 6.0],
        ColorModeId::Amber => [8.0, 5.0, 3.0],
        ColorModeId::ColdOrganic => [5.0, 8.0, 11.0],
        ColorModeId::Biolum => [4.0, 5.0, 12.0],
        ColorModeId::Thermal => [4.0, 2.0, 10.0],
        ColorModeId::Sanguine => [9.0, 5.0, 6.0],
        ColorModeId::Mycelium => [6.0, 8.0, 5.0],
    }
}

pub fn resolve_backdrop(color_mode: ColorModeId, backdrop: BackdropId) -> (Rgb, Option<Rgb>) {
    match backdrop {
        BackdropId::Auto => (color_mode_void_bg(color_mode), None),
        BackdropId::Obsidian => ([3.0, 3.0, 4.0], None),
        BackdropId::Carbon => ([17.0, 19.0, 25.0], None),
        BackdropId::Midnight => ([8.0, 13.0, 24.0], None),
        BackdropId::Espresso => ([19.0, 15.0, 13.0], None),
        BackdropId::Slate => ([24.0, 30.0, 38.0], None),
        BackdropId::StudioHalo => ([8.0, 10.0, 14.0], Some([42.0, 48.0, 64.0])),
    }
}

const ANSI16_RGB: [Rgb; 16] = [
    [0.0, 0.0, 0.0],
    [170.0, 0.0, 0.0],
    [0.0, 170.0, 0.0],
    [170.0, 85.0, 0.0],
    [0.0, 0.0, 170.0],
    [170.0, 0.0, 170.0],
    [0.0, 170.0, 170.0],
    [170.0, 170.0, 170.0],
    [85.0, 85.0, 85.0],
    [255.0, 85.0, 85.0],
    [85.0, 255.0, 85.0],
    [255.0, 255.0, 85.0],
    [85.0, 85.0, 255.0],
    [255.0, 85.0, 255.0],
    [85.0, 255.0, 255.0],
    [255.0, 255.0, 255.0],
];
const CUBE_LEVELS: [f32; 6] = [0.0, 95.0, 135.0, 175.0, 215.0, 255.0];

const COLD_RAMP: &[Rgb] = &[
    [10.0, 18.0, 26.0],
    [38.0, 68.0, 84.0],
    [92.0, 138.0, 146.0],
    [178.0, 212.0, 212.0],
    [238.0, 250.0, 248.0],
];
const COLD_IRIS: &[Rgb] = &[
    [14.0, 30.0, 46.0],
    [42.0, 108.0, 128.0],
    [118.0, 204.0, 198.0],
    [218.0, 246.0, 236.0],
];
const BIO_BODY: &[Rgb] = &[
    [10.0, 12.0, 34.0],
    [38.0, 26.0, 86.0],
    [76.0, 52.0, 136.0],
    [132.0, 118.0, 196.0],
    [214.0, 218.0, 252.0],
];
const BIO_IRIS: &[Rgb] = &[
    [14.0, 26.0, 68.0],
    [18.0, 138.0, 168.0],
    [92.0, 255.0, 224.0],
    [228.0, 255.0, 206.0],
];
const BIO_VEIN: &[Rgb] = &[
    [36.0, 12.0, 52.0],
    [176.0, 48.0, 152.0],
    [255.0, 126.0, 214.0],
];
const THERMAL_RAMP: &[Rgb] = &[
    [12.0, 6.0, 38.0],
    [88.0, 14.0, 112.0],
    [194.0, 34.0, 72.0],
    [255.0, 126.0, 28.0],
    [255.0, 244.0, 188.0],
];
const SANGUINE_RAMP: &[Rgb] = &[
    [22.0, 10.0, 12.0],
    [84.0, 24.0, 30.0],
    [164.0, 58.0, 52.0],
    [218.0, 152.0, 122.0],
    [248.0, 232.0, 214.0],
];
const MYCELIUM_RAMP: &[Rgb] = &[
    [16.0, 22.0, 14.0],
    [58.0, 74.0, 44.0],
    [128.0, 146.0, 72.0],
    [214.0, 212.0, 122.0],
    [248.0, 246.0, 214.0],
];

#[inline]
fn sample_gradient(ramp: &[Rgb], t: f32) -> Rgb {
    let x = clamp(t, 0.0, 1.0) * (ramp.len() - 1) as f32;
    let i = (x.floor() as usize).min(ramp.len() - 2);
    let f = x - i as f32;
    [
        lerp(ramp[i][0], ramp[i + 1][0], f),
        lerp(ramp[i][1], ramp[i + 1][1], f),
        lerp(ramp[i][2], ramp[i + 1][2], f),
    ]
}

#[inline]
pub fn quantize_ansi256(r: f32, g: f32, b: f32) -> (Rgb, u8) {
    let nearest = |v: f32| -> usize {
        if v < 48.0 {
            0
        } else if v < 115.0 {
            1
        } else {
            (((v - 35.0) / 40.0).floor() as usize).min(5)
        }
    };
    let ri = nearest(r);
    let gi = nearest(g);
    let bi = nearest(b);
    let cr = CUBE_LEVELS[ri];
    let cg = CUBE_LEVELS[gi];
    let cb = CUBE_LEVELS[bi];
    let c_dist = (r - cr) * (r - cr) + (g - cg) * (g - cg) + (b - cb) * (b - cb);

    let avg = (r + g + b) / 3.0;
    let gray_idx = if avg < 4.0 {
        0usize
    } else if avg > 243.0 {
        23usize
    } else {
        clamp(((avg - 8.0) / 10.0).round(), 0.0, 23.0) as usize
    };
    let gv = 8.0 + gray_idx as f32 * 10.0;
    let g_dist = (r - gv) * (r - gv) + (g - gv) * (g - gv) + (b - gv) * (b - gv);
    if g_dist < c_dist {
        ([gv, gv, gv], (232 + gray_idx) as u8)
    } else {
        ([cr, cg, cb], (16 + 36 * ri + 6 * gi + bi) as u8)
    }
}

#[inline]
pub fn quantize_ansi16(r: f32, g: f32, b: f32) -> (Rgb, u8) {
    let mut best = 0usize;
    let mut best_d = f32::MAX;
    for (i, p) in ANSI16_RGB.iter().enumerate() {
        let dr = r - p[0];
        let dg = g - p[1];
        let db = b - p[2];
        let d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
        if d < best_d {
            best_d = d;
            best = i;
        }
    }
    (ANSI16_RGB[best], best as u8)
}

#[inline]
pub fn transform_color(
    c: Rgb,
    mode: ColorModeId,
    region: CellRegion,
    col: usize,
    row: usize,
    is_bg: bool,
) -> (Rgb, i16) {
    let r = c[0];
    let g = c[1];
    let b = c[2];
    let lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255.0, 0.0, 1.0);
    match mode {
        ColorModeId::Truecolor => (
            [
                clamp(r, 0.0, 255.0),
                clamp(g, 0.0, 255.0),
                clamp(b, 0.0, 255.0),
            ],
            -1,
        ),
        ColorModeId::Ansi256 => {
            let d = (bayer4(col, row) - 0.5) * 18.0;
            let (out, idx) = quantize_ansi256(
                clamp(r + d, 0.0, 255.0),
                clamp(g + d, 0.0, 255.0),
                clamp(b + d, 0.0, 255.0),
            );
            (out, idx as i16)
        }
        ColorModeId::Ansi16 => {
            if is_bg {
                let (out, idx) = quantize_ansi16(
                    clamp(r * 0.68, 0.0, 255.0),
                    clamp(g * 0.68, 0.0, 255.0),
                    clamp(b * 0.68, 0.0, 255.0),
                );
                (out, idx as i16)
            } else {
                let d = (bayer4(col, row) - 0.5) * 46.0;
                let (out, idx) = quantize_ansi16(
                    clamp(r * 1.08 + d, 0.0, 255.0),
                    clamp(g * 1.08 + d, 0.0, 255.0),
                    clamp(b * 1.08 + d, 0.0, 255.0),
                );
                (out, idx as i16)
            }
        }
        ColorModeId::Mono => {
            let s = if is_bg { lum * 0.88 } else { lum.powf(0.92) };
            ([244.0 * s, 242.0 * s, 236.0 * s], -1)
        }
        ColorModeId::Amber => {
            let s = lum.powf(0.94);
            (
                [
                    255.0 * (s * 1.08).min(1.0),
                    178.0 * s.powf(1.08),
                    64.0 * s.powf(1.55),
                ],
                -1,
            )
        }
        ColorModeId::ColdOrganic => {
            let is_iris = matches!(
                region,
                CellRegion::Iris
                    | CellRegion::Collarette
                    | CellRegion::Fleck
                    | CellRegion::Pupil
                    | CellRegion::HeartPupil
            );
            let mut out =
                sample_gradient(if is_iris { COLD_IRIS } else { COLD_RAMP }, lum.powf(0.94));
            if matches!(region, CellRegion::Vein | CellRegion::Caruncle) {
                out = [
                    lerp(out[0], 122.0, 0.5),
                    lerp(out[1], 74.0, 0.42),
                    lerp(out[2], 148.0, 0.6),
                ];
            } else if matches!(region, CellRegion::Lash | CellRegion::Brow) {
                out = [out[0] * 0.45, out[1] * 0.52, out[2] * 0.6];
            }
            if is_bg {
                out = [out[0] * 0.88, out[1] * 0.88, out[2] * 0.9];
            }
            (out, -1)
        }
        ColorModeId::Biolum => {
            let out = if matches!(
                region,
                CellRegion::Iris | CellRegion::Collarette | CellRegion::Fleck
            ) {
                sample_gradient(BIO_IRIS, clamp(lum * 1.18, 0.0, 1.0).powf(0.85))
            } else if matches!(
                region,
                CellRegion::Vein
                    | CellRegion::Filament
                    | CellRegion::Cilia
                    | CellRegion::HeartPupil
                    | CellRegion::HeartRim
            ) {
                sample_gradient(BIO_VEIN, clamp(lum * 1.15, 0.0, 1.0))
            } else if !is_bg
                && matches!(
                    region,
                    CellRegion::Catchlight | CellRegion::Meniscus | CellRegion::Tear
                )
            {
                [196.0 + lum * 59.0, 248.0, 248.0]
            } else if matches!(region, CellRegion::Lash | CellRegion::Brow) {
                sample_gradient(BIO_BODY, clamp(lum * 0.65, 0.0, 0.6))
            } else {
                sample_gradient(BIO_BODY, if is_bg { lum * 0.72 } else { lum }.powf(0.98))
            };
            (out, -1)
        }
        ColorModeId::Thermal => {
            let heat = match region {
                CellRegion::Iris
                | CellRegion::Collarette
                | CellRegion::Fleck
                | CellRegion::HeartPupil => clamp(lum * 1.18 + 0.14, 0.0, 1.0),
                CellRegion::Vein | CellRegion::LidMargin | CellRegion::Caruncle => {
                    clamp(lum * 0.9 + 0.22, 0.0, 1.0)
                }
                CellRegion::Pupil | CellRegion::Lash | CellRegion::Brow => 0.06 + lum * 0.42,
                CellRegion::Catchlight | CellRegion::Tear => {
                    if is_bg {
                        lum * 0.65
                    } else {
                        0.98
                    }
                }
                _ => lum * 0.86,
            };
            (sample_gradient(THERMAL_RAMP, heat), -1)
        }
        ColorModeId::Sanguine => (sample_gradient(SANGUINE_RAMP, lum.powf(0.95)), -1),
        ColorModeId::Mycelium => (sample_gradient(MYCELIUM_RAMP, lum.powf(0.95)), -1),
    }
}
