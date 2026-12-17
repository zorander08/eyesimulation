//! Iris, organism, lash, backdrop, and 10 color-mode palettes + ANSI-256/ANSI-16 quantization.

use crate::math::{bayer4, clamp, lerp, lerp_rgb, luma_01, to_u8, Rgb};
use crate::types::{BackdropId, CellRegion, ColorModeId, IrisId, LashColorId, OrganismId};

#[derive(Clone, Copy, Debug)]
pub struct IrisPalette {
    pub deep: Rgb,
    pub base: Rgb,
    pub light: Rgb,
    pub centre: Rgb,
    pub fleck: Rgb,
    pub limbus: Rgb,
    pub crypt: Rgb,
    pub upper_tint: Rgb,
    pub lower_glow: Rgb,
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
pub struct LashPalette {
    pub core: Rgb,
    pub sheen: Rgb,
}

pub fn iris_palette(id: IrisId) -> IrisPalette {
    match id {
        IrisId::Sapphire => IrisPalette {
            deep: [18.0, 34.0, 92.0],
            base: [48.0, 108.0, 206.0],
            light: [124.0, 206.0, 254.0],
            centre: [94.0, 128.0, 228.0],
            fleck: [226.0, 250.0, 255.0],
            limbus: [10.0, 18.0, 50.0],
            crypt: [15.0, 26.0, 72.0],
            upper_tint: [20.0, 20.0, 78.0],
            lower_glow: [118.0, 244.0, 255.0],
            pupil_tint: [22.0, 42.0, 118.0],
        },
        IrisId::Steel => IrisPalette {
            deep: [22.0, 36.0, 54.0],
            base: [82.0, 126.0, 158.0],
            light: [178.0, 218.0, 240.0],
            centre: [182.0, 168.0, 134.0],
            fleck: [236.0, 248.0, 255.0],
            limbus: [12.0, 19.0, 30.0],
            crypt: [16.0, 26.0, 40.0],
            upper_tint: [16.0, 26.0, 46.0],
            lower_glow: [168.0, 224.0, 248.0],
            pupil_tint: [20.0, 40.0, 76.0],
        },
        IrisId::AmethystRose => IrisPalette {
            deep: [44.0, 18.0, 76.0],
            base: [138.0, 74.0, 194.0],
            light: [232.0, 168.0, 248.0],
            centre: [238.0, 142.0, 188.0],
            fleck: [255.0, 234.0, 250.0],
            limbus: [22.0, 10.0, 42.0],
            crypt: [30.0, 14.0, 56.0],
            upper_tint: [34.0, 14.0, 68.0],
            lower_glow: [255.0, 192.0, 226.0],
            pupil_tint: [52.0, 20.0, 96.0],
        },
        IrisId::CelestialJade => IrisPalette {
            deep: [14.0, 48.0, 48.0],
            base: [38.0, 148.0, 122.0],
            light: [142.0, 240.0, 194.0],
            centre: [212.0, 206.0, 118.0],
            fleck: [236.0, 255.0, 232.0],
            limbus: [8.0, 26.0, 28.0],
            crypt: [12.0, 36.0, 36.0],
            upper_tint: [12.0, 36.0, 52.0],
            lower_glow: [166.0, 252.0, 204.0],
            pupil_tint: [14.0, 46.0, 48.0],
        },
        IrisId::Honey => IrisPalette {
            deep: [58.0, 26.0, 14.0],
            base: [168.0, 98.0, 38.0],
            light: [248.0, 198.0, 106.0],
            centre: [204.0, 118.0, 46.0],
            fleck: [255.0, 244.0, 196.0],
            limbus: [28.0, 12.0, 8.0],
            crypt: [42.0, 18.0, 10.0],
            upper_tint: [48.0, 18.0, 20.0],
            lower_glow: [255.0, 224.0, 134.0],
            pupil_tint: [68.0, 28.0, 12.0],
        },
        IrisId::ObsidianSilver => IrisPalette {
            deep: [22.0, 24.0, 32.0],
            base: [88.0, 94.0, 108.0],
            light: [194.0, 202.0, 218.0],
            centre: [148.0, 140.0, 132.0],
            fleck: [244.0, 247.0, 255.0],
            limbus: [10.0, 11.0, 16.0],
            crypt: [15.0, 17.0, 24.0],
            upper_tint: [16.0, 18.0, 28.0],
            lower_glow: [204.0, 218.0, 240.0],
            pupil_tint: [22.0, 24.0, 36.0],
        },
        IrisId::RoseQuartz => IrisPalette {
            deep: [76.0, 24.0, 58.0],
            base: [184.0, 78.0, 126.0],
            light: [246.0, 158.0, 192.0],
            centre: [222.0, 112.0, 148.0],
            fleck: [255.0, 238.0, 242.0],
            limbus: [40.0, 12.0, 34.0],
            crypt: [58.0, 18.0, 46.0],
            upper_tint: [62.0, 18.0, 54.0],
            lower_glow: [255.0, 212.0, 196.0],
            pupil_tint: [82.0, 22.0, 62.0],
        },
        IrisId::Ochre => IrisPalette {
            deep: [34.0, 42.0, 36.0],
            base: [116.0, 122.0, 74.0],
            light: [210.0, 204.0, 132.0],
            centre: [212.0, 128.0, 54.0],
            fleck: [248.0, 226.0, 156.0],
            limbus: [18.0, 22.0, 24.0],
            crypt: [22.0, 26.0, 24.0],
            upper_tint: [24.0, 30.0, 28.0],
            lower_glow: [232.0, 214.0, 132.0],
            pupil_tint: [34.0, 38.0, 28.0],
        },
        IrisId::Cephalopod => IrisPalette {
            deep: [22.0, 46.0, 52.0],
            base: [84.0, 142.0, 134.0],
            light: [192.0, 224.0, 194.0],
            centre: [212.0, 156.0, 78.0],
            fleck: [248.0, 232.0, 178.0],
            limbus: [14.0, 24.0, 30.0],
            crypt: [18.0, 34.0, 40.0],
            upper_tint: [16.0, 34.0, 46.0],
            lower_glow: [176.0, 238.0, 210.0],
            pupil_tint: [20.0, 48.0, 52.0],
        },
        IrisId::Glaucous => IrisPalette {
            deep: [28.0, 44.0, 66.0],
            base: [104.0, 138.0, 166.0],
            light: [202.0, 226.0, 242.0],
            centre: [176.0, 162.0, 122.0],
            fleck: [238.0, 246.0, 255.0],
            limbus: [16.0, 24.0, 38.0],
            crypt: [20.0, 32.0, 50.0],
            upper_tint: [22.0, 34.0, 58.0],
            lower_glow: [196.0, 232.0, 250.0],
            pupil_tint: [26.0, 40.0, 62.0],
        },
        IrisId::Amber => IrisPalette {
            deep: [68.0, 36.0, 14.0],
            base: [196.0, 122.0, 38.0],
            light: [250.0, 204.0, 102.0],
            centre: [142.0, 66.0, 22.0],
            fleck: [255.0, 240.0, 178.0],
            limbus: [34.0, 18.0, 10.0],
            crypt: [52.0, 26.0, 12.0],
            upper_tint: [54.0, 22.0, 14.0],
            lower_glow: [255.0, 218.0, 112.0],
            pupil_tint: [64.0, 32.0, 10.0],
        },
        IrisId::Crimson => IrisPalette {
            deep: [52.0, 12.0, 22.0],
            base: [168.0, 42.0, 54.0],
            light: [242.0, 122.0, 104.0],
            centre: [238.0, 164.0, 92.0],
            fleck: [255.0, 214.0, 174.0],
            limbus: [24.0, 8.0, 14.0],
            crypt: [34.0, 10.0, 16.0],
            upper_tint: [42.0, 10.0, 30.0],
            lower_glow: [255.0, 138.0, 124.0],
            pupil_tint: [58.0, 12.0, 18.0],
        },
        IrisId::Violet => IrisPalette {
            deep: [34.0, 22.0, 56.0],
            base: [122.0, 92.0, 168.0],
            light: [210.0, 188.0, 242.0],
            centre: [166.0, 114.0, 174.0],
            fleck: [244.0, 226.0, 255.0],
            limbus: [18.0, 12.0, 32.0],
            crypt: [26.0, 16.0, 44.0],
            upper_tint: [24.0, 16.0, 54.0],
            lower_glow: [212.0, 192.0, 255.0],
            pupil_tint: [36.0, 18.0, 68.0],
        },
        IrisId::Emerald => IrisPalette {
            deep: [18.0, 48.0, 34.0],
            base: [66.0, 148.0, 102.0],
            light: [178.0, 234.0, 156.0],
            centre: [198.0, 214.0, 120.0],
            fleck: [236.0, 252.0, 212.0],
            limbus: [10.0, 28.0, 20.0],
            crypt: [14.0, 38.0, 26.0],
            upper_tint: [14.0, 38.0, 34.0],
            lower_glow: [190.0, 244.0, 158.0],
            pupil_tint: [14.0, 42.0, 30.0],
        },
        IrisId::Albino => IrisPalette {
            deep: [96.0, 66.0, 76.0],
            base: [182.0, 154.0, 162.0],
            light: [242.0, 232.0, 232.0],
            centre: [188.0, 92.0, 98.0],
            fleck: [255.0, 248.0, 246.0],
            limbus: [62.0, 46.0, 56.0],
            crypt: [88.0, 56.0, 68.0],
            upper_tint: [84.0, 58.0, 76.0],
            lower_glow: [252.0, 224.0, 230.0],
            pupil_tint: [112.0, 52.0, 64.0],
        },
    }
}

pub fn organism_palette(id: OrganismId) -> OrganismPalette {
    match id {
        OrganismId::Abyssal => OrganismPalette {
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
        OrganismId::Chitin => OrganismPalette {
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
        OrganismId::Opal => OrganismPalette {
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
        OrganismId::Lichen => OrganismPalette {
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
        OrganismId::Obsidian => OrganismPalette {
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
        OrganismId::Sanguine => OrganismPalette {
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
    }
}

pub fn lash_palette(id: LashColorId) -> LashPalette {
    match id {
        LashColorId::Obsidian => LashPalette {
            core: [14.0, 14.0, 20.0],
            sheen: [112.0, 120.0, 142.0],
        },
        LashColorId::Espresso => LashPalette {
            core: [34.0, 20.0, 16.0],
            sheen: [134.0, 102.0, 86.0],
        },
        LashColorId::Ash => LashPalette {
            core: [48.0, 50.0, 58.0],
            sheen: [148.0, 154.0, 168.0],
        },
        LashColorId::Indigo => LashPalette {
            core: [20.0, 22.0, 48.0],
            sheen: [122.0, 134.0, 196.0],
        },
        LashColorId::Auburn => LashPalette {
            core: [58.0, 24.0, 20.0],
            sheen: [164.0, 104.0, 92.0],
        },
        LashColorId::Frost => LashPalette {
            core: [176.0, 186.0, 204.0],
            sheen: [242.0, 246.0, 255.0],
        },
    }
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

pub fn resolve_backdrop(
    mode: ColorModeId,
    backdrop: BackdropId,
    custom_bg: Rgb,
) -> (Rgb, Option<Rgb>) {
    match backdrop {
        BackdropId::Auto => (color_mode_void_bg(mode), None),
        BackdropId::Obsidian => ([3.0, 3.0, 4.0], None),
        BackdropId::Carbon => ([17.0, 19.0, 25.0], None),
        BackdropId::Midnight => ([8.0, 13.0, 24.0], None),
        BackdropId::Espresso => ([19.0, 15.0, 13.0], None),
        BackdropId::Slate => ([24.0, 30.0, 38.0], None),
        BackdropId::StudioHalo => ([8.0, 10.0, 14.0], Some([42.0, 48.0, 64.0])),
        BackdropId::Custom => (custom_bg, None),
    }
}

#[inline]
pub fn apply_color_grade(rgb: Rgb, brightness: f32, contrast: f32, saturation: f32) -> Rgb {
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
    [
        clamp(r, 0.0, 255.0),
        clamp(g, 0.0, 255.0),
        clamp(b, 0.0, 255.0),
    ]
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

#[inline]
fn sample_gradient(ramp: &[Rgb], t: f32) -> Rgb {
    let x = clamp(t, 0.0, 1.0) * (ramp.len() - 1) as f32;
    let i = (x.floor() as usize).min(ramp.len() - 2);
    lerp_rgb(ramp[i], ramp[i + 1], x - i as f32)
}

#[inline]
pub fn quantize_ansi256(r: f32, g: f32, b: f32) -> (u8, Rgb) {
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
    let gv = 8.0 + gray_idx as f32 * 10.0;
    let g_dist = (r - gv) * (r - gv) + (g - gv) * (g - gv) + (b - gv) * (b - gv);

    if g_dist < c_dist {
        ((232 + gray_idx) as u8, [gv, gv, gv])
    } else {
        ((16 + 36 * ri + 6 * gi + bi) as u8, [cr, cg, cb])
    }
}

#[inline]
pub fn quantize_ansi16(r: f32, g: f32, b: f32) -> (u8, Rgb) {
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
    (best as u8, ANSI16_RGB[best])
}

#[inline]
pub fn transform_color(
    rgb: Rgb,
    mode: ColorModeId,
    region: CellRegion,
    col: usize,
    row: usize,
    is_bg: bool,
) -> (Rgb, i16) {
    let [r, g, b] = rgb;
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
            let (idx, q) = quantize_ansi256(
                clamp(r + d, 0.0, 255.0),
                clamp(g + d, 0.0, 255.0),
                clamp(b + d, 0.0, 255.0),
            );
            (q, idx as i16)
        }
        ColorModeId::Ansi16 => {
            if is_bg {
                let (idx, q) = quantize_ansi16(
                    clamp(r * 0.68, 0.0, 255.0),
                    clamp(g * 0.68, 0.0, 255.0),
                    clamp(b * 0.68, 0.0, 255.0),
                );
                (q, idx as i16)
            } else {
                let d = (bayer4(col, row) - 0.5) * 46.0;
                let (idx, q) = quantize_ansi16(
                    clamp(r * 1.08 + d, 0.0, 255.0),
                    clamp(g * 1.08 + d, 0.0, 255.0),
                    clamp(b * 1.08 + d, 0.0, 255.0),
                );
                (q, idx as i16)
            }
        }
        ColorModeId::Mono => {
            let lum = luma_01(rgb);
            let s = if is_bg { lum * 0.88 } else { lum.powf(0.92) };
            ([244.0 * s, 242.0 * s, 236.0 * s], -1)
        }
        ColorModeId::Amber => {
            let lum = luma_01(rgb);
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
            let lum = luma_01(rgb);
            let is_iris = matches!(
                region,
                CellRegion::Iris
                    | CellRegion::Collarette
                    | CellRegion::Fleck
                    | CellRegion::Pupil
                    | CellRegion::HeartPupil
                    | CellRegion::HeartRim
            );
            let mut out = sample_gradient(
                if is_iris { &COLD_IRIS } else { &COLD_RAMP },
                lum.powf(0.94),
            );
            if matches!(
                region,
                CellRegion::Vein | CellRegion::Caruncle | CellRegion::HeartRim
            ) {
                out = [
                    lerp(out[0], 134.0, 0.5),
                    lerp(out[1], 74.0, 0.42),
                    lerp(out[2], 162.0, 0.6),
                ];
            } else if matches!(region, CellRegion::Lash | CellRegion::Brow) {
                out = [out[0] * 0.45, out[1] * 0.52, out[2] * 0.60];
            }
            if is_bg {
                out = [out[0] * 0.88, out[1] * 0.88, out[2] * 0.90];
            }
            (out, -1)
        }
        ColorModeId::Biolum => {
            let lum = luma_01(rgb);
            let out = if matches!(
                region,
                CellRegion::Iris | CellRegion::Collarette | CellRegion::Fleck
            ) {
                sample_gradient(&BIO_IRIS, clamp(lum * 1.18, 0.0, 1.0).powf(0.85))
            } else if matches!(
                region,
                CellRegion::Vein
                    | CellRegion::Filament
                    | CellRegion::Cilia
                    | CellRegion::HeartPupil
                    | CellRegion::HeartRim
            ) {
                sample_gradient(&BIO_VEIN, clamp(lum * 1.25 + 0.12, 0.0, 1.0))
            } else if !is_bg
                && matches!(
                    region,
                    CellRegion::Catchlight | CellRegion::Meniscus | CellRegion::Tear
                )
            {
                [196.0 + lum * 59.0, 248.0, 248.0]
            } else if matches!(region, CellRegion::Lash | CellRegion::Brow) {
                sample_gradient(&BIO_BODY, clamp(lum * 0.65, 0.0, 0.6))
            } else {
                sample_gradient(&BIO_BODY, (if is_bg { lum * 0.72 } else { lum }).powf(0.98))
            };
            (out, -1)
        }
        ColorModeId::Thermal => {
            let lum = luma_01(rgb);
            let heat = match region {
                CellRegion::Iris | CellRegion::Collarette | CellRegion::Fleck => {
                    clamp(lum * 1.18 + 0.14, 0.0, 1.0)
                }
                CellRegion::Vein
                | CellRegion::LidMargin
                | CellRegion::Caruncle
                | CellRegion::HeartRim => clamp(lum * 0.9 + 0.28, 0.0, 1.0),
                CellRegion::HeartPupil => clamp(0.62 + lum * 0.36, 0.0, 1.0),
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
            (
                sample_gradient(&THERMAL_RAMP, if is_bg { heat * 0.82 } else { heat }),
                -1,
            )
        }
        ColorModeId::Sanguine => {
            let lum = luma_01(rgb);
            let t = if matches!(region, CellRegion::HeartPupil | CellRegion::HeartRim) {
                clamp(lum * 0.85 + 0.30, 0.0, 1.0)
            } else {
                if is_bg {
                    lum * 0.84
                } else {
                    lum.powf(0.94)
                }
            };
            (sample_gradient(&SANGUINE_RAMP, t), -1)
        }
        ColorModeId::Mycelium => {
            let lum = luma_01(rgb);
            let t = if is_bg { lum * 0.84 } else { lum.powf(0.94) };
            (sample_gradient(&MYCELIUM_RAMP, t), -1)
        }
    }
}

#[inline(always)]
pub fn pack_rgba_u32(r: f32, g: f32, b: f32, a: u8) -> u32 {
    (to_u8(r) as u32) | ((to_u8(g) as u32) << 8) | ((to_u8(b) as u32) << 16) | ((a as u32) << 24)
}
