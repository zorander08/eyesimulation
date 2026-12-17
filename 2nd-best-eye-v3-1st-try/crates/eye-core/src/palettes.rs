use crate::math::{bayer4, clamp, lerp};
use crate::types::{BackgroundModeId, CellRegion, ColorModeId, EyeConfig, Rgb, RgbU8};

#[derive(Clone, Copy, Debug)]
pub struct IrisPalette {
    pub deep: Rgb,
    pub base: Rgb,
    pub light: Rgb,
    pub centre: Rgb,
    pub glow: Rgb,
    pub fleck: Rgb,
    pub limbus: Rgb,
    pub crypt: Rgb,
    pub pupil_tint: Rgb,
}

#[derive(Clone, Copy, Debug)]
pub struct OrganismPalette {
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
    pub deep: Rgb,
    pub shadow: Rgb,
    pub base: Rgb,
    pub light: Rgb,
    pub highlight: Rgb,
    pub blush: Rgb,
    pub crease: Rgb,
    pub caruncle: Rgb,
    pub waterline: Rgb,
    pub lash: Rgb,
    pub brow: Rgb,
    pub sclera: Rgb,
    pub sclera_shadow: Rgb,
    pub vein: Rgb,
}

/// 15 iris palettes: all 12 from second-best-eye + 3 unique idealized palettes from best-eye.
/// Indices MUST match `IRIS_IDS` in TypeScript.
pub const IRISES: [IrisPalette; 15] = [
    // 0: sapphire
    IrisPalette {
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
    // 1: steel
    IrisPalette {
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
    // 2: honey
    IrisPalette {
        deep: [62.0, 28.0, 12.0],
        base: [168.0, 96.0, 34.0],
        light: [242.0, 186.0, 84.0],
        centre: [214.0, 132.0, 44.0],
        glow: [255.0, 226.0, 128.0],
        fleck: [255.0, 244.0, 196.0],
        limbus: [32.0, 14.0, 8.0],
        crypt: [46.0, 20.0, 10.0],
        pupil_tint: [68.0, 28.0, 12.0],
    },
    // 3: rose-quartz
    IrisPalette {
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
    // 4: ochre
    IrisPalette {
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
    // 5: cephalopod
    IrisPalette {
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
    // 6: glaucous
    IrisPalette {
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
    // 7: amber
    IrisPalette {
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
    // 8: crimson
    IrisPalette {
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
    // 9: violet
    IrisPalette {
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
    // 10: emerald
    IrisPalette {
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
    // 11: albino
    IrisPalette {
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
    // 12: amethyst-rose (from best-eye)
    IrisPalette {
        deep: [44.0, 18.0, 76.0],
        base: [138.0, 74.0, 194.0],
        light: [232.0, 168.0, 248.0],
        centre: [238.0, 142.0, 188.0],
        glow: [255.0, 192.0, 226.0],
        fleck: [255.0, 234.0, 250.0],
        limbus: [22.0, 10.0, 42.0],
        crypt: [30.0, 14.0, 56.0],
        pupil_tint: [52.0, 18.0, 92.0],
    },
    // 13: celestial-jade (from best-eye)
    IrisPalette {
        deep: [14.0, 48.0, 48.0],
        base: [38.0, 148.0, 122.0],
        light: [142.0, 240.0, 194.0],
        centre: [212.0, 206.0, 118.0],
        glow: [166.0, 252.0, 204.0],
        fleck: [236.0, 255.0, 232.0],
        limbus: [8.0, 26.0, 28.0],
        crypt: [12.0, 36.0, 36.0],
        pupil_tint: [12.0, 48.0, 54.0],
    },
    // 14: obsidian-silver (from best-eye)
    IrisPalette {
        deep: [22.0, 24.0, 32.0],
        base: [88.0, 94.0, 108.0],
        light: [194.0, 202.0, 218.0],
        centre: [148.0, 140.0, 132.0],
        glow: [204.0, 218.0, 240.0],
        fleck: [244.0, 247.0, 255.0],
        limbus: [10.0, 11.0, 16.0],
        crypt: [15.0, 17.0, 24.0],
        pupil_tint: [22.0, 26.0, 40.0],
    },
];

pub const ORGANISMS: [OrganismPalette; 6] = [
    // 0: abyssal
    OrganismPalette {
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
    // 1: chitin
    OrganismPalette {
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
    // 2: opal
    OrganismPalette {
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
    // 3: lichen
    OrganismPalette {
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
    // 4: obsidian
    OrganismPalette {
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
    // 5: sanguine
    OrganismPalette {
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

/// 7 skin palettes: 6 from second-best-eye + `moonlight` from best-eye.
pub const SKINS: [SkinPalette; 7] = [
    // 0: porcelain
    SkinPalette {
        deep: [78.0, 52.0, 56.0],
        shadow: [152.0, 114.0, 114.0],
        base: [214.0, 184.0, 174.0],
        light: [240.0, 220.0, 210.0],
        highlight: [252.0, 240.0, 234.0],
        blush: [212.0, 128.0, 134.0],
        crease: [96.0, 58.0, 62.0],
        caruncle: [196.0, 108.0, 116.0],
        waterline: [218.0, 154.0, 158.0],
        lash: [22.0, 18.0, 24.0],
        brow: [42.0, 34.0, 40.0],
        sclera: [244.0, 244.0, 248.0],
        sclera_shadow: [152.0, 158.0, 186.0],
        vein: [188.0, 96.0, 108.0],
    },
    // 1: ivory
    SkinPalette {
        deep: [76.0, 48.0, 42.0],
        shadow: [148.0, 106.0, 92.0],
        base: [208.0, 168.0, 146.0],
        light: [236.0, 206.0, 186.0],
        highlight: [250.0, 232.0, 216.0],
        blush: [204.0, 118.0, 112.0],
        crease: [94.0, 54.0, 48.0],
        caruncle: [188.0, 98.0, 102.0],
        waterline: [212.0, 146.0, 142.0],
        lash: [20.0, 15.0, 16.0],
        brow: [48.0, 34.0, 30.0],
        sclera: [242.0, 240.0, 242.0],
        sclera_shadow: [148.0, 150.0, 174.0],
        vein: [182.0, 88.0, 96.0],
    },
    // 2: warm
    SkinPalette {
        deep: [68.0, 40.0, 32.0],
        shadow: [134.0, 88.0, 68.0],
        base: [194.0, 144.0, 112.0],
        light: [224.0, 182.0, 150.0],
        highlight: [242.0, 212.0, 184.0],
        blush: [192.0, 104.0, 92.0],
        crease: [82.0, 46.0, 36.0],
        caruncle: [178.0, 88.0, 88.0],
        waterline: [202.0, 134.0, 126.0],
        lash: [18.0, 13.0, 12.0],
        brow: [44.0, 30.0, 24.0],
        sclera: [240.0, 238.0, 236.0],
        sclera_shadow: [142.0, 142.0, 162.0],
        vein: [178.0, 84.0, 88.0],
    },
    // 3: olive
    SkinPalette {
        deep: [56.0, 38.0, 28.0],
        shadow: [112.0, 82.0, 60.0],
        base: [168.0, 132.0, 98.0],
        light: [202.0, 168.0, 132.0],
        highlight: [228.0, 198.0, 164.0],
        blush: [164.0, 98.0, 82.0],
        crease: [68.0, 46.0, 34.0],
        caruncle: [166.0, 86.0, 84.0],
        waterline: [186.0, 126.0, 116.0],
        lash: [16.0, 13.0, 12.0],
        brow: [36.0, 28.0, 22.0],
        sclera: [238.0, 236.0, 232.0],
        sclera_shadow: [134.0, 136.0, 152.0],
        vein: [172.0, 82.0, 82.0],
    },
    // 4: bronze
    SkinPalette {
        deep: [42.0, 24.0, 18.0],
        shadow: [88.0, 54.0, 38.0],
        base: [138.0, 92.0, 66.0],
        light: [174.0, 124.0, 92.0],
        highlight: [206.0, 158.0, 124.0],
        blush: [136.0, 72.0, 62.0],
        crease: [48.0, 28.0, 20.0],
        caruncle: [146.0, 74.0, 74.0],
        waterline: [166.0, 108.0, 102.0],
        lash: [12.0, 10.0, 10.0],
        brow: [28.0, 20.0, 16.0],
        sclera: [234.0, 230.0, 226.0],
        sclera_shadow: [126.0, 124.0, 138.0],
        vein: [164.0, 78.0, 78.0],
    },
    // 5: umber
    SkinPalette {
        deep: [24.0, 14.0, 12.0],
        shadow: [56.0, 34.0, 26.0],
        base: [94.0, 60.0, 44.0],
        light: [128.0, 88.0, 66.0],
        highlight: [162.0, 118.0, 92.0],
        blush: [104.0, 54.0, 48.0],
        crease: [28.0, 16.0, 12.0],
        caruncle: [128.0, 66.0, 68.0],
        waterline: [146.0, 92.0, 88.0],
        lash: [10.0, 8.0, 9.0],
        brow: [22.0, 16.0, 14.0],
        sclera: [228.0, 224.0, 220.0],
        sclera_shadow: [116.0, 114.0, 128.0],
        vein: [158.0, 74.0, 74.0],
    },
    // 6: moonlight (from best-eye)
    SkinPalette {
        deep: [38.0, 42.0, 58.0],
        shadow: [104.0, 112.0, 134.0],
        base: [172.0, 178.0, 196.0],
        light: [218.0, 222.0, 234.0],
        highlight: [244.0, 246.0, 254.0],
        blush: [164.0, 132.0, 162.0],
        crease: [64.0, 68.0, 90.0],
        caruncle: [170.0, 112.0, 132.0],
        waterline: [196.0, 160.0, 178.0],
        lash: [18.0, 20.0, 32.0],
        brow: [42.0, 46.0, 66.0],
        sclera: [242.0, 245.0, 250.0],
        sclera_shadow: [128.0, 142.0, 174.0],
        vein: [164.0, 96.0, 118.0],
    },
];

/// Optional lash & brow tint overrides merged from best-eye (index 0 = auto from skin).
/// Returns `(lash_rgb, brow_rgb)`.
pub fn resolve_lash_brow(lash_color_id: usize, skin: &SkinPalette) -> (Rgb, Rgb) {
    match lash_color_id {
        1 => ([14.0, 14.0, 20.0], [32.0, 32.0, 42.0]),       // obsidian
        2 => ([34.0, 20.0, 16.0], [58.0, 38.0, 30.0]),       // espresso
        3 => ([48.0, 50.0, 58.0], [76.0, 80.0, 92.0]),       // ash
        4 => ([20.0, 22.0, 52.0], [42.0, 46.0, 88.0]),       // indigo
        5 => ([62.0, 26.0, 20.0], [92.0, 44.0, 34.0]),       // auburn
        6 => ([214.0, 222.0, 236.0], [186.0, 196.0, 214.0]), // frost
        _ => (skin.lash, skin.brow),
    }
}

pub fn color_mode_void_bg(mode: ColorModeId) -> RgbU8 {
    match mode {
        ColorModeId::Truecolor => [6, 7, 10],
        ColorModeId::Ansi256 => [0, 0, 0],
        ColorModeId::Ansi16 => [0, 0, 0],
        ColorModeId::Mono => [5, 5, 6],
        ColorModeId::Amber => [8, 5, 3],
        ColorModeId::ColdOrganic => [5, 8, 11],
        ColorModeId::Biolum => [4, 5, 12],
        ColorModeId::Thermal => [4, 2, 10],
        ColorModeId::Sanguine => [9, 5, 6],
        ColorModeId::Mycelium => [6, 8, 5],
    }
}

pub fn resolve_void_bg(config: &EyeConfig) -> (RgbU8, Option<RgbU8>) {
    match config.background_mode {
        BackgroundModeId::Theme => (color_mode_void_bg(config.color_mode), None),
        BackgroundModeId::Void => ([4, 4, 6], None),
        BackgroundModeId::Obsidian => ([11, 13, 18], None),
        BackgroundModeId::Slate => ([18, 22, 30], None),
        BackgroundModeId::Midnight => ([9, 13, 28], None),
        BackgroundModeId::Warm => ([16, 11, 10], None),
        BackgroundModeId::StudioHalo => ([8, 10, 14], Some([44, 50, 68])),
        BackgroundModeId::Custom => (config.custom_bg, None),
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
    let i = (x as usize).min(ramp.len() - 2);
    let f = x - i as f32;
    let a = ramp[i];
    let b = ramp[i + 1];
    [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)]
}

#[inline(always)]
fn nearest_cube(v: f32) -> usize {
    if v < 48.0 {
        0
    } else if v < 115.0 {
        1
    } else {
        (((v - 35.0) / 40.0) as usize).min(5)
    }
}

pub fn quantize256(r: f32, g: f32, b: f32) -> (Rgb, i32) {
    let ri = nearest_cube(r);
    let gi = nearest_cube(g);
    let bi = nearest_cube(b);
    let cr = CUBE_LEVELS[ri];
    let cg = CUBE_LEVELS[gi];
    let cb = CUBE_LEVELS[bi];
    let c_dist = (r - cr) * (r - cr) + (g - cg) * (g - cg) + (b - cb) * (b - cb);

    let avg = (r + g + b) / 3.0;
    let gray_idx = if avg < 4.0 {
        0
    } else if avg > 243.0 {
        23
    } else {
        clamp(((avg - 8.0) / 10.0).round(), 0.0, 23.0) as i32
    };
    let gv = 8.0 + gray_idx as f32 * 10.0;
    let g_dist = (r - gv) * (r - gv) + (g - gv) * (g - gv) + (b - gv) * (b - gv);

    if g_dist < c_dist {
        ([gv, gv, gv], 232 + gray_idx)
    } else {
        ([cr, cg, cb], 16 + 36 * ri as i32 + 6 * gi as i32 + bi as i32)
    }
}

pub fn quantize16(r: f32, g: f32, b: f32) -> (Rgb, i32) {
    let mut best = 0usize;
    let mut best_d = 1e9_f32;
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
    (ANSI16_RGB[best], best as i32)
}

#[inline(always)]
pub fn apply_tone_adjust(
    r: f32,
    g: f32,
    b: f32,
    brightness: f32,
    contrast: f32,
    saturation: f32,
) -> Rgb {
    let mut rr = r * brightness;
    let mut gg = g * brightness;
    let mut bb = b * brightness;

    if (contrast - 1.0).abs() > 0.005 {
        rr = (rr - 120.0) * contrast + 120.0;
        gg = (gg - 120.0) * contrast + 120.0;
        bb = (bb - 120.0) * contrast + 120.0;
    }

    if (saturation - 1.0).abs() > 0.005 {
        let gray = 0.299 * rr + 0.587 * gg + 0.114 * bb;
        rr = gray + (rr - gray) * saturation;
        gg = gray + (gg - gray) * saturation;
        bb = gray + (bb - gray) * saturation;
    }

    [clamp(rr, 0.0, 255.0), clamp(gg, 0.0, 255.0), clamp(bb, 0.0, 255.0)]
}

#[inline(always)]
pub fn transform_color(
    r: f32,
    g: f32,
    b: f32,
    mode: ColorModeId,
    region: CellRegion,
    col: usize,
    row: usize,
    is_bg: bool,
) -> (Rgb, i32) {
    if mode == ColorModeId::Truecolor {
        return ([clamp(r, 0.0, 255.0), clamp(g, 0.0, 255.0), clamp(b, 0.0, 255.0)], -1);
    }
    let lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255.0, 0.0, 1.0);
    match mode {
        ColorModeId::Truecolor => unreachable!(),
        ColorModeId::Ansi256 => {
            let d = (bayer4(col, row) - 0.5) * 18.0;
            quantize256(clamp(r + d, 0.0, 255.0), clamp(g + d, 0.0, 255.0), clamp(b + d, 0.0, 255.0))
        }
        ColorModeId::Ansi16 => {
            if is_bg {
                quantize16(clamp(r * 0.65, 0.0, 255.0), clamp(g * 0.65, 0.0, 255.0), clamp(b * 0.65, 0.0, 255.0))
            } else {
                let d = (bayer4(col, row) - 0.5) * 48.0;
                quantize16(
                    clamp(r * 1.08 + d, 0.0, 255.0),
                    clamp(g * 1.08 + d, 0.0, 255.0),
                    clamp(b * 1.08 + d, 0.0, 255.0),
                )
            }
        }
        ColorModeId::Mono => {
            let s = if is_bg { lum * 0.86 } else { lum.powf(0.92) };
            ([242.0 * s, 240.0 * s, 234.0 * s], -1)
        }
        ColorModeId::Amber => {
            let s = lum.powf(0.94);
            ([255.0 * (s * 1.08).min(1.0), 178.0 * s.powf(1.08), 64.0 * s.powf(1.55)], -1)
        }
        ColorModeId::ColdOrganic => {
            let is_iris = matches!(
                region,
                CellRegion::Iris
                    | CellRegion::Collarette
                    | CellRegion::Crypt
                    | CellRegion::Fleck
                    | CellRegion::Pupil
                    | CellRegion::Tear
            );
            let mut out = sample_gradient(if is_iris { &COLD_IRIS } else { &COLD_RAMP }, lum.powf(0.94));
            if matches!(region, CellRegion::Vein | CellRegion::Caruncle) {
                out[0] = lerp(out[0], 122.0, 0.45);
                out[1] = lerp(out[1], 74.0, 0.35);
                out[2] = lerp(out[2], 148.0, 0.55);
            }
            if is_bg {
                out[0] *= 0.88;
                out[1] *= 0.88;
                out[2] *= 0.90;
            }
            (out, -1)
        }
        ColorModeId::Biolum => {
            let out = if matches!(
                region,
                CellRegion::Iris | CellRegion::Collarette | CellRegion::Crypt | CellRegion::Fleck | CellRegion::Tear
            ) {
                sample_gradient(&BIO_IRIS, clamp(lum * 1.18, 0.0, 1.0).powf(0.85))
            } else if matches!(region, CellRegion::Vein | CellRegion::Filament | CellRegion::Cilia | CellRegion::Lash) {
                sample_gradient(&BIO_VEIN, clamp(lum * 1.12, 0.0, 1.0))
            } else if !is_bg && matches!(region, CellRegion::Catchlight | CellRegion::Meniscus) {
                [200.0 + lum * 55.0, 248.0, 246.0]
            } else {
                sample_gradient(&BIO_BODY, if is_bg { lum * 0.72 } else { lum }.powf(0.98))
            };
            (out, -1)
        }
        ColorModeId::Thermal => {
            let heat = match region {
                CellRegion::Iris | CellRegion::Collarette | CellRegion::Fleck => clamp(lum * 1.18 + 0.14, 0.0, 1.0),
                CellRegion::Vein | CellRegion::LidMargin | CellRegion::Caruncle => clamp(lum * 0.9 + 0.22, 0.0, 1.0),
                CellRegion::Pupil | CellRegion::Lash | CellRegion::Brow => 0.08 + lum * 0.42,
                CellRegion::Catchlight | CellRegion::Tear => if is_bg { lum * 0.65 } else { 1.0 },
                CellRegion::Mantle | CellRegion::Filament | CellRegion::Skin => lum * 0.74,
                _ => lum * 0.86,
            };
            (sample_gradient(&THERMAL_RAMP, heat), -1)
        }
        ColorModeId::Sanguine => (sample_gradient(&SANGUINE_RAMP, lum.powf(0.95)), -1),
        ColorModeId::Mycelium => {
            let mut out = sample_gradient(&MYCELIUM_RAMP, lum.powf(0.94));
            if matches!(region, CellRegion::Iris | CellRegion::Fleck) {
                out[0] = (out[0] * 1.06 + 8.0).min(255.0);
                out[1] = (out[1] * 1.08 + 6.0).min(255.0);
                out[2] *= 0.82;
            }
            (out, -1)
        }
    }
}

pub fn iris_index_from_str(s: &str) -> Option<usize> {
    const NAMES: [&str; 15] = [
        "sapphire",
        "steel",
        "honey",
        "rose-quartz",
        "ochre",
        "cephalopod",
        "glaucous",
        "amber",
        "crimson",
        "violet",
        "emerald",
        "albino",
        "amethyst-rose",
        "celestial-jade",
        "obsidian-silver",
    ];
    NAMES.iter().position(|&n| n == s)
}

pub fn organism_index_from_str(s: &str) -> Option<usize> {
    const NAMES: [&str; 6] = ["abyssal", "chitin", "opal", "lichen", "obsidian", "sanguine"];
    NAMES.iter().position(|&n| n == s)
}

pub fn skin_index_from_str(s: &str) -> Option<usize> {
    match s {
        "porcelain" => Some(0),
        "ivory" => Some(1),
        "warm" | "warm-sand" => Some(2),
        "olive" => Some(3),
        "bronze" => Some(4),
        "umber" | "espresso" => Some(5),
        "moonlight" => Some(6),
        _ => None,
    }
}
