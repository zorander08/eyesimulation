//! Unified iris, organism, lash, backdrop, and 10 color-mode / ANSI palettes.

use crate::math::{bayer4, clamp, lerp};
use crate::types::{CellRegion, ColorModeId, Rgb};

#[derive(Clone, Copy, Debug)]
pub struct IrisPalette {
    pub id: &'static str,
    pub deep: Rgb,
    pub base: Rgb,
    pub light: Rgb,
    pub centre: Rgb,
    pub glow: Rgb, // used as lower caustic in both v2 Masc and v3 Fem
    pub fleck: Rgb,
    pub limbus: Rgb,
    pub crypt: Rgb,
    pub pupil_tint: Rgb,
}

pub const IRIS_COUNT: usize = 22;

pub const IRISES: [IrisPalette; IRIS_COUNT] = [
    // 0: cerulean-aria (v3 Feminine exact default!)
    IrisPalette {
        id: "cerulean-aria",
        deep: [24.0, 42.0, 106.0],
        base: [64.0, 128.0, 224.0],
        light: [152.0, 212.0, 255.0],
        centre: [174.0, 226.0, 246.0],
        glow: [118.0, 242.0, 255.0],
        fleck: [232.0, 248.0, 255.0],
        limbus: [18.0, 24.0, 62.0],
        crypt: [20.0, 32.0, 78.0],
        pupil_tint: [22.0, 40.0, 102.0],
    },
    // 1: steel (v2 Masculine exact default!)
    IrisPalette {
        id: "steel",
        deep: [22.0, 44.0, 78.0],
        base: [78.0, 134.0, 186.0],
        light: [168.0, 218.0, 250.0],
        centre: [112.0, 174.0, 216.0],
        glow: [158.0, 232.0, 255.0],
        fleck: [232.0, 248.0, 255.0],
        limbus: [14.0, 24.0, 44.0],
        crypt: [18.0, 34.0, 60.0],
        pupil_tint: [20.0, 44.0, 82.0],
    },
    // 2: ochre (Entity exact default!)
    IrisPalette {
        id: "ochre",
        deep: [34.0, 42.0, 36.0],
        base: [112.0, 118.0, 72.0],
        light: [204.0, 198.0, 128.0],
        centre: [206.0, 124.0, 52.0],
        glow: [232.0, 214.0, 134.0],
        fleck: [246.0, 224.0, 152.0],
        limbus: [18.0, 22.0, 24.0],
        crypt: [22.0, 26.0, 24.0],
        pupil_tint: [34.0, 38.0, 28.0],
    },
    // 3: wisteria-dusk (v3 Fem)
    IrisPalette {
        id: "wisteria-dusk",
        deep: [44.0, 24.0, 96.0],
        base: [128.0, 86.0, 208.0],
        light: [212.0, 166.0, 252.0],
        centre: [242.0, 194.0, 232.0],
        glow: [255.0, 168.0, 228.0],
        fleck: [250.0, 232.0, 255.0],
        limbus: [24.0, 14.0, 54.0],
        crypt: [34.0, 18.0, 72.0],
        pupil_tint: [42.0, 20.0, 90.0],
    },
    // 4: verdant-mist (v3 Fem)
    IrisPalette {
        id: "verdant-mist",
        deep: [16.0, 58.0, 56.0],
        base: [48.0, 158.0, 128.0],
        light: [152.0, 238.0, 198.0],
        centre: [214.0, 242.0, 168.0],
        glow: [192.0, 255.0, 178.0],
        fleck: [238.0, 255.0, 228.0],
        limbus: [12.0, 30.0, 32.0],
        crypt: [14.0, 42.0, 42.0],
        pupil_tint: [14.0, 50.0, 46.0],
    },
    // 5: sakura-amber (v3 Fem)
    IrisPalette {
        id: "sakura-amber",
        deep: [74.0, 22.0, 48.0],
        base: [196.0, 78.0, 118.0],
        light: [252.0, 164.0, 188.0],
        centre: [255.0, 204.0, 146.0],
        glow: [255.0, 198.0, 138.0],
        fleck: [255.0, 236.0, 232.0],
        limbus: [38.0, 12.0, 28.0],
        crypt: [54.0, 16.0, 38.0],
        pupil_tint: [72.0, 18.0, 48.0],
    },
    // 6: honey-topaz (v3 Fem)
    IrisPalette {
        id: "honey-topaz",
        deep: [76.0, 38.0, 14.0],
        base: [214.0, 142.0, 42.0],
        light: [255.0, 218.0, 118.0],
        centre: [255.0, 236.0, 168.0],
        glow: [255.0, 242.0, 146.0],
        fleck: [255.0, 250.0, 216.0],
        limbus: [38.0, 18.0, 8.0],
        crypt: [56.0, 26.0, 10.0],
        pupil_tint: [70.0, 32.0, 12.0],
    },
    // 7: opal-silver (v3 Fem)
    IrisPalette {
        id: "opal-silver",
        deep: [46.0, 54.0, 88.0],
        base: [152.0, 166.0, 208.0],
        light: [228.0, 234.0, 252.0],
        centre: [238.0, 206.0, 244.0],
        glow: [176.0, 242.0, 255.0],
        fleck: [252.0, 250.0, 255.0],
        limbus: [28.0, 32.0, 54.0],
        crypt: [38.0, 42.0, 70.0],
        pupil_tint: [40.0, 46.0, 78.0],
    },
    // 8: crimson-nocturne (v3 Fem)
    IrisPalette {
        id: "crimson-nocturne",
        deep: [62.0, 12.0, 28.0],
        base: [184.0, 38.0, 68.0],
        light: [252.0, 122.0, 142.0],
        centre: [255.0, 182.0, 118.0],
        glow: [255.0, 152.0, 116.0],
        fleck: [255.0, 224.0, 218.0],
        limbus: [30.0, 8.0, 16.0],
        crypt: [46.0, 10.0, 22.0],
        pupil_tint: [58.0, 10.0, 26.0],
    },
    // 9: sapphire (v2)
    IrisPalette {
        id: "sapphire",
        deep: [18.0, 34.0, 96.0],
        base: [52.0, 108.0, 214.0],
        light: [122.0, 198.0, 255.0],
        centre: [82.0, 152.0, 242.0],
        glow: [118.0, 246.0, 255.0],
        fleck: [214.0, 248.0, 255.0],
        limbus: [12.0, 22.0, 58.0],
        crypt: [16.0, 28.0, 76.0],
        pupil_tint: [22.0, 42.0, 118.0],
    },
    // 10: amethyst-rose (v1)
    IrisPalette {
        id: "amethyst-rose",
        deep: [44.0, 18.0, 76.0],
        base: [138.0, 74.0, 194.0],
        light: [232.0, 168.0, 248.0],
        centre: [238.0, 142.0, 188.0],
        glow: [255.0, 192.0, 226.0],
        fleck: [255.0, 234.0, 250.0],
        limbus: [22.0, 10.0, 42.0],
        crypt: [30.0, 14.0, 56.0],
        pupil_tint: [42.0, 16.0, 74.0],
    },
    // 11: rose-quartz (v2)
    IrisPalette {
        id: "rose-quartz",
        deep: [76.0, 24.0, 58.0],
        base: [184.0, 78.0, 126.0],
        light: [246.0, 158.0, 192.0],
        centre: [222.0, 112.0, 148.0],
        glow: [255.0, 212.0, 196.0],
        fleck: [255.0, 238.0, 242.0],
        limbus: [40.0, 12.0, 34.0],
        crypt: [58.0, 18.0, 46.0],
        pupil_tint: [82.0, 22.0, 62.0],
    },
    // 12: shadow-amber (v3 Masc)
    IrisPalette {
        id: "shadow-amber",
        deep: [54.0, 28.0, 12.0],
        base: [176.0, 108.0, 36.0],
        light: [244.0, 194.0, 102.0],
        centre: [124.0, 58.0, 18.0],
        glow: [255.0, 218.0, 124.0],
        fleck: [255.0, 242.0, 194.0],
        limbus: [26.0, 14.0, 8.0],
        crypt: [42.0, 22.0, 10.0],
        pupil_tint: [52.0, 24.0, 10.0],
    },
    // 13: obsidian-jade (v3 Masc)
    IrisPalette {
        id: "obsidian-jade",
        deep: [14.0, 40.0, 36.0],
        base: [48.0, 126.0, 108.0],
        light: [148.0, 218.0, 194.0],
        centre: [118.0, 152.0, 82.0],
        glow: [144.0, 244.0, 206.0],
        fleck: [224.0, 252.0, 240.0],
        limbus: [10.0, 22.0, 20.0],
        crypt: [12.0, 30.0, 28.0],
        pupil_tint: [14.0, 38.0, 34.0],
    },
    // 14: silver-wolf (v3 Masc)
    IrisPalette {
        id: "silver-wolf",
        deep: [36.0, 42.0, 52.0],
        base: [134.0, 146.0, 162.0],
        light: [220.0, 228.0, 238.0],
        centre: [162.0, 170.0, 182.0],
        glow: [216.0, 236.0, 252.0],
        fleck: [248.0, 252.0, 255.0],
        limbus: [18.0, 22.0, 28.0],
        crypt: [28.0, 32.0, 40.0],
        pupil_tint: [30.0, 36.0, 48.0],
    },
    // 15: cephalopod (Entity)
    IrisPalette {
        id: "cephalopod",
        deep: [22.0, 46.0, 52.0],
        base: [84.0, 142.0, 134.0],
        light: [192.0, 224.0, 194.0],
        centre: [212.0, 156.0, 78.0],
        glow: [148.0, 238.0, 218.0],
        fleck: [248.0, 232.0, 178.0],
        limbus: [14.0, 24.0, 30.0],
        crypt: [18.0, 34.0, 40.0],
        pupil_tint: [20.0, 48.0, 52.0],
    },
    // 16: glaucous (Entity)
    IrisPalette {
        id: "glaucous",
        deep: [28.0, 44.0, 66.0],
        base: [104.0, 138.0, 166.0],
        light: [202.0, 226.0, 242.0],
        centre: [176.0, 162.0, 122.0],
        glow: [196.0, 236.0, 250.0],
        fleck: [238.0, 246.0, 255.0],
        limbus: [16.0, 24.0, 38.0],
        crypt: [20.0, 32.0, 50.0],
        pupil_tint: [26.0, 40.0, 62.0],
    },
    // 17: amber (v2/Entity)
    IrisPalette {
        id: "amber",
        deep: [68.0, 36.0, 14.0],
        base: [196.0, 122.0, 38.0],
        light: [250.0, 204.0, 102.0],
        centre: [142.0, 66.0, 22.0],
        glow: [255.0, 228.0, 122.0],
        fleck: [255.0, 240.0, 178.0],
        limbus: [34.0, 18.0, 10.0],
        crypt: [52.0, 26.0, 12.0],
        pupil_tint: [64.0, 32.0, 10.0],
    },
    // 18: crimson (v2/Entity)
    IrisPalette {
        id: "crimson",
        deep: [48.0, 14.0, 18.0],
        base: [154.0, 46.0, 48.0],
        light: [232.0, 118.0, 92.0],
        centre: [238.0, 168.0, 86.0],
        glow: [255.0, 168.0, 126.0],
        fleck: [255.0, 206.0, 152.0],
        limbus: [24.0, 8.0, 12.0],
        crypt: [34.0, 10.0, 14.0],
        pupil_tint: [58.0, 12.0, 18.0],
    },
    // 19: violet (v2/Entity)
    IrisPalette {
        id: "violet",
        deep: [38.0, 20.0, 76.0],
        base: [122.0, 86.0, 186.0],
        light: [208.0, 176.0, 248.0],
        centre: [166.0, 114.0, 198.0],
        glow: [242.0, 184.0, 246.0],
        fleck: [248.0, 232.0, 255.0],
        limbus: [20.0, 10.0, 42.0],
        crypt: [28.0, 14.0, 56.0],
        pupil_tint: [44.0, 18.0, 86.0],
    },
    // 20: emerald (v2/Entity)
    IrisPalette {
        id: "emerald",
        deep: [16.0, 48.0, 38.0],
        base: [56.0, 148.0, 108.0],
        light: [164.0, 234.0, 168.0],
        centre: [148.0, 208.0, 116.0],
        glow: [176.0, 248.0, 188.0],
        fleck: [236.0, 252.0, 208.0],
        limbus: [10.0, 28.0, 22.0],
        crypt: [14.0, 38.0, 28.0],
        pupil_tint: [14.0, 52.0, 40.0],
    },
    // 21: albino (Entity)
    IrisPalette {
        id: "albino",
        deep: [96.0, 66.0, 76.0],
        base: [182.0, 154.0, 162.0],
        light: [242.0, 232.0, 232.0],
        centre: [188.0, 92.0, 98.0],
        glow: [252.0, 218.0, 224.0],
        fleck: [255.0, 248.0, 246.0],
        limbus: [62.0, 46.0, 56.0],
        crypt: [88.0, 56.0, 68.0],
        pupil_tint: [112.0, 48.0, 62.0],
    },
];

pub fn iris_by_id(idx: u8) -> &'static IrisPalette {
    IRISES.get(idx as usize).unwrap_or(&IRISES[0])
}

pub fn iris_index_by_str(name: &str) -> Option<u8> {
    let q = name.trim().to_ascii_lowercase().replace([' ', '_'], "-");
    IRISES.iter().position(|i| i.id == q).map(|i| i as u8)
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

pub const ORGANISMS: [OrganismPalette; 6] = [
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
        sclera: [212.0, 210.0, 202.0],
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
        sclera: [214.0, 204.0, 184.0],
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
        sclera: [226.0, 224.0, 222.0],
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
        sclera: [208.0, 212.0, 194.0],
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
        sclera: [186.0, 192.0, 198.0],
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
        sclera: [218.0, 208.0, 196.0],
        sclera_shadow: [118.0, 92.0, 96.0],
        vein: [176.0, 54.0, 60.0],
    },
];

pub fn organism_by_id(idx: u8) -> &'static OrganismPalette {
    ORGANISMS.get(idx as usize).unwrap_or(&ORGANISMS[0])
}

#[derive(Clone, Copy, Debug)]
pub struct LashColor {
    pub id: &'static str,
    pub core: Rgb,
    pub sheen: Rgb,
}

pub const LASH_COLORS: [LashColor; 6] = [
    LashColor {
        id: "obsidian",
        core: [18.0, 16.0, 22.0],
        sheen: [108.0, 116.0, 138.0],
    },
    LashColor {
        id: "espresso",
        core: [34.0, 20.0, 16.0],
        sheen: [134.0, 102.0, 86.0],
    },
    LashColor {
        id: "ash",
        core: [52.0, 54.0, 62.0],
        sheen: [152.0, 158.0, 172.0],
    },
    LashColor {
        id: "indigo",
        core: [20.0, 22.0, 52.0],
        sheen: [122.0, 134.0, 196.0],
    },
    LashColor {
        id: "auburn",
        core: [64.0, 26.0, 20.0],
        sheen: [168.0, 106.0, 92.0],
    },
    LashColor {
        id: "frost",
        core: [186.0, 196.0, 214.0],
        sheen: [244.0, 248.0, 255.0],
    },
];

pub fn lash_by_id(idx: u8) -> LashColor {
    LASH_COLORS
        .get(idx as usize)
        .copied()
        .unwrap_or(LASH_COLORS[0])
}

pub fn color_mode_void_bg(mode: ColorModeId) -> Rgb {
    match mode {
        ColorModeId::TrueColor => [6.0, 7.0, 9.0],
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

pub fn resolve_backdrop_rgb(mode: ColorModeId, backdrop_id: u8) -> (Rgb, Option<Rgb>) {
    match backdrop_id {
        1 => ([3.0, 3.0, 4.0], None),                       // obsidian
        2 => ([17.0, 19.0, 25.0], None),                    // carbon
        3 => ([8.0, 13.0, 24.0], None),                     // midnight
        4 => ([19.0, 15.0, 13.0], None),                    // espresso
        5 => ([24.0, 30.0, 38.0], None),                    // slate
        6 => ([8.0, 10.0, 14.0], Some([42.0, 48.0, 64.0])), // studio-halo
        _ => (color_mode_void_bg(mode), None),              // auto
    }
}

#[inline(always)]
pub fn apply_color_grade(rgb: &mut Rgb, brightness: f32, contrast: f32, saturation: f32) {
    let mut r = rgb[0];
    let mut g = rgb[1];
    let mut b = rgb[2];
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
    rgb[0] = clamp(r, 0.0, 255.0);
    rgb[1] = clamp(g, 0.0, 255.0);
    rgb[2] = clamp(b, 0.0, 255.0);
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

const COLD_RAMP: [Rgb; 5] = [
    [10.0, 18.0, 26.0],
    [38.0, 68.0, 84.0],
    [92.0, 138.0, 146.0],
    [178.0, 212.0, 212.0],
    [238.0, 250.0, 248.0],
];
const COLD_IRIS: [Rgb; 4] = [
    [14.0, 30.0, 46.0],
    [42.0, 108.0, 128.0],
    [118.0, 204.0, 198.0],
    [218.0, 246.0, 236.0],
];
const BIO_BODY: [Rgb; 5] = [
    [10.0, 12.0, 34.0],
    [38.0, 26.0, 86.0],
    [76.0, 52.0, 136.0],
    [132.0, 118.0, 196.0],
    [214.0, 218.0, 252.0],
];
const BIO_IRIS: [Rgb; 4] = [
    [14.0, 26.0, 68.0],
    [18.0, 138.0, 168.0],
    [92.0, 255.0, 224.0],
    [228.0, 255.0, 206.0],
];
const BIO_VEIN: [Rgb; 3] = [
    [36.0, 12.0, 52.0],
    [176.0, 48.0, 152.0],
    [255.0, 126.0, 214.0],
];
const THERMAL_RAMP: [Rgb; 5] = [
    [12.0, 6.0, 38.0],
    [88.0, 14.0, 112.0],
    [194.0, 34.0, 72.0],
    [255.0, 126.0, 28.0],
    [255.0, 244.0, 188.0],
];
const SANGUINE_RAMP: [Rgb; 5] = [
    [22.0, 10.0, 12.0],
    [84.0, 24.0, 30.0],
    [164.0, 58.0, 52.0],
    [218.0, 152.0, 122.0],
    [248.0, 232.0, 214.0],
];
const MYCELIUM_RAMP: [Rgb; 5] = [
    [16.0, 22.0, 14.0],
    [58.0, 74.0, 44.0],
    [128.0, 146.0, 72.0],
    [214.0, 212.0, 122.0],
    [248.0, 246.0, 214.0],
];

#[inline(always)]
fn sample_gradient(ramp: &[Rgb], t: f32) -> Rgb {
    let x = clamp(t, 0.0, 1.0) * (ramp.len() - 1) as f32;
    let i = (x.floor() as usize).min(ramp.len() - 2);
    let f = x - i as f32;
    let a = ramp[i];
    let b = ramp[i + 1];
    [
        lerp(a[0], b[0], f),
        lerp(a[1], b[1], f),
        lerp(a[2], b[2], f),
    ]
}

#[inline(always)]
pub fn quantize_256(r: f32, g: f32, b: f32) -> (Rgb, u8) {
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

    let avg = (r + g + b) * (1.0 / 3.0);
    let gray_idx = if avg < 4.0 {
        0usize
    } else if avg > 243.0 {
        23usize
    } else {
        clamp(((avg - 8.0) / 10.0).round(), 0.0, 23.0) as usize
    };
    let gv = 8.0 + (gray_idx as f32) * 10.0;
    let g_dist = (r - gv) * (r - gv) + (g - gv) * (g - gv) + (b - gv) * (b - gv);
    if g_dist < c_dist {
        ([gv, gv, gv], (232 + gray_idx) as u8)
    } else {
        ([cr, cg, cb], (16 + 36 * ri + 6 * gi + bi) as u8)
    }
}

#[inline(always)]
pub fn quantize_16(r: f32, g: f32, b: f32) -> (Rgb, u8) {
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

/// Maps raw RGB through the active ColorModeId. Returns `(rgb, ansi_index_or_neg1)`.
#[inline(always)]
#[allow(clippy::too_many_arguments)]
pub fn transform_color(
    r: f32,
    g: f32,
    b: f32,
    mode: ColorModeId,
    region: CellRegion,
    col: usize,
    row: usize,
    is_bg: bool,
) -> (Rgb, i16) {
    match mode {
        ColorModeId::TrueColor => (
            [
                clamp(r, 0.0, 255.0),
                clamp(g, 0.0, 255.0),
                clamp(b, 0.0, 255.0),
            ],
            -1,
        ),
        ColorModeId::Ansi256 => {
            let d = (bayer4(col, row) - 0.5) * 18.0;
            let (c, idx) = quantize_256(
                clamp(r + d, 0.0, 255.0),
                clamp(g + d, 0.0, 255.0),
                clamp(b + d, 0.0, 255.0),
            );
            (c, idx as i16)
        }
        ColorModeId::Ansi16 => {
            if is_bg {
                let (c, idx) = quantize_16(
                    clamp(r * 0.68, 0.0, 255.0),
                    clamp(g * 0.68, 0.0, 255.0),
                    clamp(b * 0.68, 0.0, 255.0),
                );
                (c, idx as i16)
            } else {
                let d = (bayer4(col, row) - 0.5) * 46.0;
                let (c, idx) = quantize_16(
                    clamp(r * 1.08 + d, 0.0, 255.0),
                    clamp(g * 1.08 + d, 0.0, 255.0),
                    clamp(b * 1.08 + d, 0.0, 255.0),
                );
                (c, idx as i16)
            }
        }
        ColorModeId::Mono => {
            let lum = clamp(
                (0.299 * r + 0.587 * g + 0.114 * b) * (1.0 / 255.0),
                0.0,
                1.0,
            );
            let s = if is_bg { lum * 0.88 } else { lum.powf(0.92) };
            ([244.0 * s, 242.0 * s, 236.0 * s], -1)
        }
        ColorModeId::Amber => {
            let lum = clamp(
                (0.299 * r + 0.587 * g + 0.114 * b) * (1.0 / 255.0),
                0.0,
                1.0,
            );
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
            let lum = clamp(
                (0.299 * r + 0.587 * g + 0.114 * b) * (1.0 / 255.0),
                0.0,
                1.0,
            );
            let is_iris = matches!(
                region,
                CellRegion::Iris
                    | CellRegion::Collarette
                    | CellRegion::Fleck
                    | CellRegion::Pupil
                    | CellRegion::HeartPupil
            );
            let mut out = sample_gradient(
                if is_iris { &COLD_IRIS } else { &COLD_RAMP },
                lum.powf(0.94),
            );
            if matches!(
                region,
                CellRegion::Vein | CellRegion::Caruncle | CellRegion::HeartPupil
            ) {
                out[0] = lerp(out[0], 148.0, 0.45);
                out[1] = lerp(out[1], 88.0, 0.35);
                out[2] = lerp(out[2], 168.0, 0.55);
            }
            if matches!(region, CellRegion::Lash | CellRegion::LashLine) {
                out[0] *= 0.45;
                out[1] *= 0.52;
                out[2] *= 0.60;
            }
            if is_bg {
                out[0] *= 0.88;
                out[1] *= 0.88;
                out[2] *= 0.90;
            }
            (out, -1)
        }
        ColorModeId::Biolum => {
            let lum = clamp(
                (0.299 * r + 0.587 * g + 0.114 * b) * (1.0 / 255.0),
                0.0,
                1.0,
            );
            let out = match region {
                CellRegion::Iris | CellRegion::Collarette | CellRegion::Fleck => {
                    sample_gradient(&BIO_IRIS, clamp(lum * 1.18, 0.0, 1.0).powf(0.85))
                }
                CellRegion::HeartPupil
                | CellRegion::Vein
                | CellRegion::Filament
                | CellRegion::Cilia => sample_gradient(&BIO_VEIN, clamp(lum * 1.18, 0.0, 1.0)),
                CellRegion::Catchlight | CellRegion::Meniscus | CellRegion::Tear if !is_bg => {
                    [196.0 + lum * 59.0, 248.0, 248.0]
                }
                CellRegion::Lash | CellRegion::LashLine => {
                    sample_gradient(&BIO_BODY, clamp(lum * 0.65, 0.0, 0.6))
                }
                _ => sample_gradient(&BIO_BODY, (if is_bg { lum * 0.72 } else { lum }).powf(0.98)),
            };
            (out, -1)
        }
        ColorModeId::Thermal => {
            let lum = clamp(
                (0.299 * r + 0.587 * g + 0.114 * b) * (1.0 / 255.0),
                0.0,
                1.0,
            );
            let heat = match region {
                CellRegion::HeartPupil => 0.92,
                CellRegion::Iris | CellRegion::Collarette | CellRegion::Fleck => {
                    clamp(lum * 1.18 + 0.14, 0.0, 1.0)
                }
                CellRegion::Vein | CellRegion::LidMargin | CellRegion::Caruncle => {
                    clamp(lum * 0.9 + 0.22, 0.0, 1.0)
                }
                CellRegion::Pupil | CellRegion::Lash | CellRegion::LashLine => 0.06 + lum * 0.42,
                CellRegion::Catchlight | CellRegion::Tear => {
                    if is_bg {
                        lum * 0.65
                    } else {
                        0.98
                    }
                }
                CellRegion::Mantle | CellRegion::Filament => lum * 0.72,
                _ => lum * 0.86,
            };
            (sample_gradient(&THERMAL_RAMP, heat), -1)
        }
        ColorModeId::Sanguine => {
            let lum = clamp(
                (0.299 * r + 0.587 * g + 0.114 * b) * (1.0 / 255.0),
                0.0,
                1.0,
            );
            (sample_gradient(&SANGUINE_RAMP, lum.powf(0.95)), -1)
        }
        ColorModeId::Mycelium => {
            let lum = clamp(
                (0.299 * r + 0.587 * g + 0.114 * b) * (1.0 / 255.0),
                0.0,
                1.0,
            );
            let mut out = sample_gradient(&MYCELIUM_RAMP, lum.powf(0.94));
            if matches!(
                region,
                CellRegion::Iris | CellRegion::Fleck | CellRegion::HeartPupil
            ) {
                out[0] = (out[0] * 1.06 + 8.0).min(255.0);
                out[1] = (out[1] * 1.08 + 6.0).min(255.0);
                out[2] *= 0.82;
            }
            (out, -1)
        }
    }
}

pub fn write_ansi_code(buf: &mut String, rgb: Rgb, idx: i16, is_bg: bool, mode: ColorModeId) {
    use core::fmt::Write;
    match mode {
        ColorModeId::Ansi16 if idx >= 0 => {
            let i = idx as u8;
            let code = if is_bg {
                if i < 8 {
                    40 + i
                } else {
                    100 + (i - 8)
                }
            } else if i < 8 {
                30 + i
            } else {
                90 + (i - 8)
            };
            let _ = write!(buf, "\x1b[{code}m");
        }
        ColorModeId::Ansi256 if idx >= 0 => {
            let _ = write!(buf, "\x1b[{};5;{}m", if is_bg { 48 } else { 38 }, idx);
        }
        _ => {
            let r = rgb[0].round() as u8;
            let g = rgb[1].round() as u8;
            let b = rgb[2].round() as u8;
            let _ = write!(buf, "\x1b[{};2;{r};{g};{b}m", if is_bg { 48 } else { 38 });
        }
    }
}
