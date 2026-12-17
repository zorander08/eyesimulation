//! Palettes for irises, organisms, expanded skin system (with live HSL/temperature),
//! lashes, backdrops, and 10 terminal color modes (including ANSI-16/256 quantization).

use crate::math::{adjust_skin_rgb, bayer4, clamp, lerp, parse_hex_rgb, Rgb, RgbF};
use crate::types::{
    BackdropId, CellRegion, ColorModeId, IrisId, IrisPalette, LashColor, LashColorId, OrganismId,
    OrganismPalette, SkinId, SkinPalette,
};

pub fn iris_palette(id: IrisId) -> IrisPalette {
    match id {
        IrisId::Ochre => IrisPalette {
            deep: [34, 42, 36],
            base: [112, 118, 72],
            light: [204, 198, 128],
            centre: [206, 124, 52],
            glow: [232, 214, 134],
            fleck: [246, 224, 152],
            limbus: [18, 22, 24],
            crypt: [22, 26, 24],
            pupil_tint: [34, 38, 28],
        },
        IrisId::Cephalopod => IrisPalette {
            deep: [22, 46, 52],
            base: [84, 142, 134],
            light: [192, 224, 194],
            centre: [212, 156, 78],
            glow: [148, 238, 218],
            fleck: [248, 232, 178],
            limbus: [14, 24, 30],
            crypt: [18, 34, 40],
            pupil_tint: [20, 48, 52],
        },
        IrisId::Glaucous => IrisPalette {
            deep: [28, 44, 66],
            base: [104, 138, 166],
            light: [202, 226, 242],
            centre: [176, 162, 122],
            glow: [196, 236, 250],
            fleck: [238, 246, 255],
            limbus: [16, 24, 38],
            crypt: [20, 32, 50],
            pupil_tint: [26, 40, 62],
        },
        IrisId::Amber => IrisPalette {
            deep: [68, 36, 14],
            base: [196, 122, 38],
            light: [250, 204, 102],
            centre: [142, 66, 22],
            glow: [255, 228, 122],
            fleck: [255, 240, 178],
            limbus: [34, 18, 10],
            crypt: [52, 26, 12],
            pupil_tint: [64, 32, 10],
        },
        IrisId::Crimson => IrisPalette {
            deep: [48, 14, 18],
            base: [154, 46, 48],
            light: [232, 118, 92],
            centre: [238, 168, 86],
            glow: [255, 168, 126],
            fleck: [255, 206, 152],
            limbus: [24, 8, 12],
            crypt: [34, 10, 14],
            pupil_tint: [58, 12, 18],
        },
        IrisId::Violet => IrisPalette {
            deep: [38, 20, 76],
            base: [122, 86, 186],
            light: [208, 176, 248],
            centre: [166, 114, 198],
            glow: [242, 184, 246],
            fleck: [248, 232, 255],
            limbus: [20, 10, 42],
            crypt: [28, 14, 56],
            pupil_tint: [44, 18, 86],
        },
        IrisId::Emerald => IrisPalette {
            deep: [16, 48, 38],
            base: [56, 148, 108],
            light: [164, 234, 168],
            centre: [148, 208, 116],
            glow: [176, 248, 188],
            fleck: [236, 252, 208],
            limbus: [10, 28, 22],
            crypt: [14, 38, 28],
            pupil_tint: [14, 52, 40],
        },
        IrisId::Albino => IrisPalette {
            deep: [96, 66, 76],
            base: [182, 154, 162],
            light: [242, 232, 232],
            centre: [188, 92, 98],
            glow: [252, 218, 224],
            fleck: [255, 248, 246],
            limbus: [62, 46, 56],
            crypt: [88, 56, 68],
            pupil_tint: [112, 48, 62],
        },
        // Exact `second-best-eye/` ice-steel masculine default
        IrisId::Steel => IrisPalette {
            deep: [22, 44, 78],
            base: [78, 134, 186],
            light: [168, 218, 250],
            centre: [112, 174, 216],
            glow: [158, 232, 255],
            fleck: [232, 248, 255],
            limbus: [14, 24, 44],
            crypt: [18, 34, 60],
            pupil_tint: [20, 44, 82],
        },
        IrisId::SteelIce => IrisPalette {
            deep: [22, 38, 62],
            base: [78, 124, 162],
            light: [182, 218, 244],
            centre: [132, 168, 192],
            glow: [168, 232, 255],
            fleck: [236, 248, 255],
            limbus: [14, 22, 36],
            crypt: [18, 30, 48],
            pupil_tint: [20, 34, 58],
        },
        IrisId::ShadowAmber => IrisPalette {
            deep: [54, 28, 12],
            base: [176, 108, 36],
            light: [244, 194, 102],
            centre: [124, 58, 18],
            glow: [255, 218, 124],
            fleck: [255, 242, 194],
            limbus: [26, 14, 8],
            crypt: [42, 22, 10],
            pupil_tint: [52, 24, 10],
        },
        IrisId::ObsidianJade => IrisPalette {
            deep: [14, 40, 36],
            base: [48, 126, 108],
            light: [148, 218, 194],
            centre: [118, 152, 82],
            glow: [144, 244, 206],
            fleck: [224, 252, 240],
            limbus: [10, 22, 20],
            crypt: [12, 30, 28],
            pupil_tint: [12, 38, 34],
        },
        IrisId::CrimsonEmber => IrisPalette {
            deep: [48, 10, 18],
            base: [162, 36, 48],
            light: [240, 112, 92],
            centre: [224, 148, 72],
            glow: [255, 146, 98],
            fleck: [255, 214, 176],
            limbus: [22, 6, 10],
            crypt: [36, 8, 14],
            pupil_tint: [56, 10, 16],
        },
        IrisId::ObsidianSilver => IrisPalette {
            deep: [22, 24, 32],
            base: [88, 94, 108],
            light: [194, 202, 218],
            centre: [148, 140, 132],
            glow: [204, 218, 240],
            fleck: [244, 247, 255],
            limbus: [10, 11, 16],
            crypt: [15, 17, 24],
            pupil_tint: [22, 24, 34],
        },
        // Exact `3d-best-eye/` Feminine signature iris
        IrisId::CeruleanAria => IrisPalette {
            deep: [24, 42, 106],
            base: [64, 128, 224],
            light: [152, 212, 255],
            centre: [174, 226, 246],
            glow: [118, 242, 255],
            fleck: [232, 248, 255],
            limbus: [18, 24, 62],
            crypt: [20, 32, 78],
            pupil_tint: [24, 38, 98],
        },
        IrisId::Sapphire => IrisPalette {
            deep: [18, 34, 96],
            base: [52, 108, 214],
            light: [122, 198, 255],
            centre: [82, 152, 242],
            glow: [118, 246, 255],
            fleck: [214, 248, 255],
            limbus: [12, 22, 58],
            crypt: [16, 28, 76],
            pupil_tint: [22, 42, 118],
        },
        IrisId::AmethystRose => IrisPalette {
            deep: [44, 18, 76],
            base: [138, 74, 194],
            light: [232, 168, 248],
            centre: [238, 142, 188],
            glow: [255, 192, 226],
            fleck: [255, 234, 250],
            limbus: [22, 10, 42],
            crypt: [30, 14, 56],
            pupil_tint: [46, 18, 78],
        },
        IrisId::WisteriaDusk => IrisPalette {
            deep: [44, 24, 96],
            base: [128, 86, 208],
            light: [212, 166, 252],
            centre: [242, 194, 232],
            glow: [255, 168, 228],
            fleck: [250, 232, 255],
            limbus: [24, 14, 54],
            crypt: [34, 18, 72],
            pupil_tint: [40, 20, 90],
        },
        IrisId::VerdantMist => IrisPalette {
            deep: [16, 58, 56],
            base: [48, 158, 128],
            light: [152, 238, 198],
            centre: [214, 242, 168],
            glow: [192, 255, 178],
            fleck: [238, 255, 228],
            limbus: [12, 30, 32],
            crypt: [14, 42, 42],
            pupil_tint: [14, 52, 52],
        },
        IrisId::CelestialJade => IrisPalette {
            deep: [14, 48, 48],
            base: [38, 148, 122],
            light: [142, 240, 194],
            centre: [212, 206, 118],
            glow: [166, 252, 204],
            fleck: [236, 255, 232],
            limbus: [8, 26, 28],
            crypt: [12, 36, 36],
            pupil_tint: [12, 46, 46],
        },
        IrisId::SakuraAmber => IrisPalette {
            deep: [74, 22, 48],
            base: [196, 78, 118],
            light: [252, 164, 188],
            centre: [255, 204, 146],
            glow: [255, 198, 138],
            fleck: [255, 236, 232],
            limbus: [38, 12, 28],
            crypt: [54, 16, 38],
            pupil_tint: [76, 20, 48],
        },
        IrisId::Honey => IrisPalette {
            deep: [62, 28, 12],
            base: [168, 96, 34],
            light: [242, 186, 84],
            centre: [214, 132, 44],
            glow: [255, 226, 128],
            fleck: [255, 244, 196],
            limbus: [32, 14, 8],
            crypt: [46, 20, 10],
            pupil_tint: [68, 28, 12],
        },
    }
}

pub fn organism_palette(id: OrganismId) -> OrganismPalette {
    match id {
        OrganismId::Abyssal => OrganismPalette {
            deep: [18, 21, 27],
            shadow: [52, 56, 68],
            base: [112, 114, 124],
            light: [182, 180, 178],
            ridge: [220, 214, 202],
            sulcus: [44, 34, 46],
            cilia: [148, 142, 136],
            chroma: [96, 78, 112],
            sclera: [212, 210, 202],
            sclera_shadow: [96, 104, 118],
            vein: [146, 72, 86],
        },
        OrganismId::Chitin => OrganismPalette {
            deep: [18, 14, 12],
            shadow: [56, 46, 38],
            base: [114, 94, 74],
            light: [184, 154, 118],
            ridge: [228, 202, 160],
            sulcus: [38, 24, 18],
            cilia: [154, 128, 92],
            chroma: [148, 92, 48],
            sclera: [214, 204, 184],
            sclera_shadow: [104, 94, 82],
            vein: [162, 76, 58],
        },
        OrganismId::Opal => OrganismPalette {
            deep: [28, 26, 36],
            shadow: [78, 74, 92],
            base: [146, 142, 154],
            light: [210, 206, 208],
            ridge: [242, 236, 232],
            sulcus: [86, 58, 78],
            cilia: [188, 178, 190],
            chroma: [144, 108, 146],
            sclera: [226, 224, 222],
            sclera_shadow: [122, 120, 140],
            vein: [166, 86, 114],
        },
        OrganismId::Lichen => OrganismPalette {
            deep: [16, 20, 15],
            shadow: [48, 56, 44],
            base: [104, 114, 90],
            light: [170, 178, 140],
            ridge: [216, 218, 178],
            sulcus: [34, 42, 30],
            cilia: [138, 148, 114],
            chroma: [136, 134, 68],
            sclera: [208, 212, 194],
            sclera_shadow: [94, 106, 92],
            vein: [138, 86, 74],
        },
        OrganismId::Obsidian => OrganismPalette {
            deep: [10, 11, 13],
            shadow: [30, 33, 38],
            base: [68, 74, 82],
            light: [134, 142, 152],
            ridge: [198, 206, 214],
            sulcus: [18, 16, 24],
            cilia: [112, 118, 128],
            chroma: [78, 92, 118],
            sclera: [186, 192, 198],
            sclera_shadow: [68, 76, 88],
            vein: [132, 62, 72],
        },
        OrganismId::Sanguine => OrganismPalette {
            deep: [26, 14, 16],
            shadow: [72, 42, 46],
            base: [138, 96, 92],
            light: [202, 168, 152],
            ridge: [234, 214, 194],
            sulcus: [58, 22, 28],
            cilia: [168, 128, 116],
            chroma: [148, 52, 62],
            sclera: [218, 208, 196],
            sclera_shadow: [118, 92, 96],
            vein: [176, 54, 60],
        },
    }
}

pub fn lash_color(id: LashColorId) -> LashColor {
    match id {
        LashColorId::Obsidian => LashColor {
            core: [18, 15, 21],
            sheen: [108, 116, 138],
        },
        LashColorId::Espresso => LashColor {
            core: [34, 20, 16],
            sheen: [134, 102, 86],
        },
        LashColorId::Ash => LashColor {
            core: [48, 50, 58],
            sheen: [148, 154, 168],
        },
        LashColorId::Indigo => LashColor {
            core: [20, 22, 48],
            sheen: [122, 134, 196],
        },
        LashColorId::Auburn => LashColor {
            core: [58, 24, 20],
            sheen: [164, 104, 92],
        },
        LashColorId::Frost => LashColor {
            core: [176, 186, 204],
            sheen: [242, 246, 255],
        },
    }
}

/// Base skin palette merging `best-eye/` + `3d-best-eye/` + true extreme tones
/// (porcelain-white, deep-obsidian, stylized-noir).
pub fn base_skin_palette(id: SkinId) -> SkinPalette {
    match id {
        // Extreme luminous porcelain-white (cool-neutral delicate shadows, genuinely porcelain!)
        SkinId::PorcelainWhite => SkinPalette {
            deep: [118, 104, 114],
            shadow: [194, 182, 188],
            base: [238, 232, 232],
            light: [250, 247, 247],
            highlight: [255, 254, 254],
            crease: [146, 122, 130],
            blush: [228, 178, 184],
            waterline: [236, 198, 202],
            caruncle: [202, 130, 138],
            lash: [18, 16, 22],
            brow: [42, 38, 46],
            sclera: [248, 249, 252],
            sclera_shadow: [164, 172, 198],
            vein: [186, 108, 120],
        },
        // `best-eye/` + `second-best-eye/` porcelain
        SkinId::Porcelain => SkinPalette {
            deep: [78, 52, 56],
            shadow: [152, 114, 114],
            base: [214, 184, 174],
            light: [240, 220, 210],
            highlight: [252, 240, 234],
            crease: [96, 58, 62],
            blush: [212, 128, 134],
            waterline: [218, 154, 158],
            caruncle: [196, 108, 116],
            lash: [22, 18, 24],
            brow: [42, 34, 40],
            sclera: [244, 244, 248],
            sclera_shadow: [152, 158, 186],
            vein: [188, 96, 108],
        },
        // Exact `3d-best-eye/` ivory-rose (Feminine signature!)
        SkinId::IvoryRose => SkinPalette {
            deep: [22, 14, 18],
            shadow: [172, 120, 118],
            base: [236, 194, 184],
            light: [252, 230, 224],
            highlight: [255, 244, 240],
            crease: [118, 72, 78],
            blush: [232, 144, 148],
            waterline: [240, 192, 192],
            caruncle: [198, 108, 118],
            lash: [22, 15, 24],
            brow: [48, 34, 42],
            sclera: [244, 242, 244],
            sclera_shadow: [154, 156, 182],
            vein: [190, 112, 124],
        },
        // `best-eye/` cool ivory
        SkinId::Ivory => SkinPalette {
            deep: [54, 36, 34],
            shadow: [128, 92, 82],
            base: [196, 156, 136],
            light: [230, 198, 178],
            highlight: [248, 228, 212],
            crease: [84, 52, 48],
            blush: [186, 118, 106],
            waterline: [208, 148, 140],
            caruncle: [176, 98, 98],
            lash: [20, 15, 16],
            brow: [44, 32, 28],
            sclera: [238, 238, 240],
            sclera_shadow: [132, 142, 166],
            vein: [178, 86, 92],
        },
        // `3d-best-eye/` cool alabaster
        SkinId::CoolAlabaster => SkinPalette {
            deep: [34, 32, 40],
            shadow: [130, 112, 114],
            base: [206, 188, 182],
            light: [238, 226, 222],
            highlight: [250, 244, 242],
            crease: [78, 66, 74],
            blush: [182, 134, 138],
            waterline: [212, 178, 178],
            caruncle: [164, 98, 106],
            lash: [14, 14, 18],
            brow: [36, 34, 40],
            sclera: [236, 238, 242],
            sclera_shadow: [128, 138, 160],
            vein: [172, 98, 108],
        },
        // `3d-best-eye/` warm peach
        SkinId::WarmPeach => SkinPalette {
            deep: [52, 32, 26],
            shadow: [164, 112, 88],
            base: [226, 176, 144],
            light: [248, 214, 188],
            highlight: [255, 232, 212],
            crease: [110, 68, 52],
            blush: [224, 136, 112],
            waterline: [234, 180, 164],
            caruncle: [186, 102, 94],
            lash: [22, 14, 14],
            brow: [48, 32, 24],
            sclera: [242, 238, 232],
            sclera_shadow: [152, 148, 160],
            vein: [184, 104, 98],
        },
        // `best-eye/` warm sand
        SkinId::WarmSand => SkinPalette {
            deep: [52, 32, 24],
            shadow: [122, 82, 62],
            base: [186, 138, 106],
            light: [222, 178, 144],
            highlight: [244, 212, 184],
            crease: [78, 46, 36],
            blush: [182, 108, 88],
            waterline: [202, 136, 122],
            caruncle: [172, 92, 88],
            lash: [18, 13, 12],
            brow: [42, 28, 22],
            sclera: [238, 235, 232],
            sclera_shadow: [134, 134, 150],
            vein: [176, 82, 82],
        },
        // `best-eye/` olive
        SkinId::Olive => SkinPalette {
            deep: [44, 30, 22],
            shadow: [104, 76, 58],
            base: [164, 128, 98],
            light: [204, 168, 134],
            highlight: [232, 204, 174],
            crease: [68, 44, 34],
            blush: [158, 98, 82],
            waterline: [188, 128, 116],
            caruncle: [162, 88, 86],
            lash: [16, 13, 12],
            brow: [36, 28, 22],
            sclera: [234, 234, 230],
            sclera_shadow: [124, 128, 142],
            vein: [168, 80, 82],
        },
        // `best-eye/` bronze
        SkinId::Bronze => SkinPalette {
            deep: [34, 18, 14],
            shadow: [82, 48, 34],
            base: [138, 90, 64],
            light: [182, 130, 96],
            highlight: [218, 172, 138],
            crease: [50, 26, 20],
            blush: [148, 76, 66],
            waterline: [176, 110, 102],
            caruncle: [152, 78, 78],
            lash: [12, 10, 10],
            brow: [28, 20, 16],
            sclera: [236, 233, 230],
            sclera_shadow: [128, 124, 138],
            vein: [168, 76, 78],
        },
        // `best-eye/` espresso
        SkinId::Espresso => SkinPalette {
            deep: [18, 10, 9],
            shadow: [44, 26, 20],
            base: [84, 54, 40],
            light: [126, 88, 68],
            highlight: [168, 128, 104],
            crease: [24, 13, 11],
            blush: [104, 50, 46],
            waterline: [148, 88, 86],
            caruncle: [132, 64, 68],
            lash: [9, 7, 8],
            brow: [20, 14, 13],
            sclera: [234, 230, 226],
            sclera_shadow: [120, 116, 130],
            vein: [160, 72, 76],
        },
        // Deep near-black skin (genuinely near-black with subtle cool-plum sheen, NOT brown!)
        SkinId::DeepObsidian => SkinPalette {
            deep: [6, 5, 7],
            shadow: [18, 14, 17],
            base: [34, 26, 30],
            light: [58, 46, 52],
            highlight: [92, 76, 84],
            crease: [4, 3, 5],
            blush: [58, 30, 38],
            waterline: [112, 66, 72],
            caruncle: [108, 52, 60],
            lash: [4, 4, 6],
            brow: [10, 9, 12],
            sclera: [236, 234, 236],
            sclera_shadow: [124, 122, 138],
            vein: [158, 70, 78],
        },
        // Stylized ink-black / noir skin with sculpted crisp slate-silver rim highlights
        SkinId::StylizedNoir => SkinPalette {
            deep: [3, 3, 5],
            shadow: [10, 11, 16],
            base: [20, 22, 29],
            light: [42, 46, 58],
            highlight: [78, 86, 106],
            crease: [2, 2, 3],
            blush: [34, 28, 46],
            waterline: [94, 72, 86],
            caruncle: [92, 54, 70],
            lash: [2, 2, 3],
            brow: [6, 6, 9],
            sclera: [242, 244, 250],
            sclera_shadow: [128, 138, 166],
            vein: [156, 76, 96],
        },
        // `best-eye/` moonlight alabaster
        SkinId::Moonlight => SkinPalette {
            deep: [32, 36, 50],
            shadow: [94, 102, 124],
            base: [162, 168, 186],
            light: [212, 216, 228],
            highlight: [242, 244, 252],
            crease: [58, 62, 84],
            blush: [158, 128, 156],
            waterline: [192, 156, 174],
            caruncle: [164, 108, 126],
            lash: [16, 18, 28],
            brow: [36, 38, 54],
            sclera: [242, 245, 250],
            sclera_shadow: [126, 140, 172],
            vein: [164, 96, 118],
        },
    }
}

/// Resolves skin palette with live Hue/Brightness/Saturation/Temperature grading applied
/// STRICTLY to dermal tissues (lids, skin, crease, blush, waterline, caruncle).
/// Sclera, sclera shadow, and veins remain pristine and un-tinted!
pub fn resolve_skin_palette(
    id: SkinId,
    hue_deg: f32,
    brightness: f32,
    saturation: f32,
    temp: f32,
    lash_id: LashColorId,
) -> SkinPalette {
    let mut s = base_skin_palette(id);
    s.deep = adjust_skin_rgb(s.deep, hue_deg, brightness, saturation, temp);
    s.shadow = adjust_skin_rgb(s.shadow, hue_deg, brightness, saturation, temp);
    s.base = adjust_skin_rgb(s.base, hue_deg, brightness, saturation, temp);
    s.light = adjust_skin_rgb(s.light, hue_deg, brightness, saturation, temp);
    s.highlight = adjust_skin_rgb(s.highlight, hue_deg, brightness, saturation, temp);
    s.crease = adjust_skin_rgb(s.crease, hue_deg, brightness, saturation, temp);
    s.blush = adjust_skin_rgb(
        s.blush,
        hue_deg * 0.5,
        lerp(1.0, brightness, 0.55),
        saturation,
        temp * 0.6,
    );
    s.waterline = adjust_skin_rgb(
        s.waterline,
        hue_deg * 0.35,
        lerp(1.0, brightness, 0.4),
        lerp(1.0, saturation, 0.6),
        temp * 0.4,
    );
    s.caruncle = adjust_skin_rgb(
        s.caruncle,
        hue_deg * 0.25,
        lerp(1.0, brightness, 0.35),
        lerp(1.0, saturation, 0.6),
        temp * 0.3,
    );

    // Apply lash tint cleanly (while keeping default Obsidian crisp & faithful per skin)
    if lash_id != LashColorId::Obsidian {
        let lc = lash_color(lash_id);
        s.lash = lc.core;
        s.brow = [
            clamp(
                lerp(lc.core[0] as f32, lc.sheen[0] as f32, 0.28),
                0.0,
                255.0,
            ) as u8,
            clamp(
                lerp(lc.core[1] as f32, lc.sheen[1] as f32, 0.28),
                0.0,
                255.0,
            ) as u8,
            clamp(
                lerp(lc.core[2] as f32, lc.sheen[2] as f32, 0.28),
                0.0,
                255.0,
            ) as u8,
        ];
    }
    s
}

pub fn color_mode_void_bg(mode: ColorModeId) -> Rgb {
    match mode {
        ColorModeId::Truecolor => [6, 7, 10],
        ColorModeId::Ansi256 | ColorModeId::Ansi16 => [0, 0, 0],
        ColorModeId::Mono => [5, 5, 6],
        ColorModeId::Amber => [8, 5, 3],
        ColorModeId::ColdOrganic => [5, 8, 11],
        ColorModeId::Biolum => [4, 5, 12],
        ColorModeId::Thermal => [4, 2, 10],
        ColorModeId::Sanguine => [9, 5, 6],
        ColorModeId::Mycelium => [6, 8, 5],
    }
}

pub fn resolve_backdrop_rgb(
    mode: ColorModeId,
    backdrop: BackdropId,
    custom_hex: &str,
) -> (Rgb, Option<Rgb>) {
    let base = match backdrop {
        BackdropId::Auto => color_mode_void_bg(mode),
        BackdropId::Obsidian => [3, 3, 4],
        BackdropId::Carbon => [17, 19, 25],
        BackdropId::Midnight => [8, 13, 24],
        BackdropId::Espresso => [19, 15, 13],
        BackdropId::Slate => [24, 30, 38],
        BackdropId::StudioHalo => [8, 10, 14],
        BackdropId::Custom => parse_hex_rgb(custom_hex, color_mode_void_bg(mode)),
    };
    let halo = if backdrop == BackdropId::StudioHalo {
        Some([42, 48, 64])
    } else {
        None
    };
    (base, halo)
}

#[inline(always)]
pub fn apply_color_grade(rgb: RgbF, brightness: f32, contrast: f32, saturation: f32) -> RgbF {
    let mut r = rgb[0];
    let mut g = rgb[1];
    let mut b = rgb[2];
    if (saturation - 1.0).abs() > 0.004 {
        let l = 0.299 * r + 0.587 * g + 0.114 * b;
        r = l + (r - l) * saturation;
        g = l + (g - l) * saturation;
        b = l + (b - l) * saturation;
    }
    if (contrast - 1.0).abs() > 0.004 {
        r = (r - 120.0) * contrast + 120.0;
        g = (g - 120.0) * contrast + 120.0;
        b = (b - 120.0) * contrast + 120.0;
    }
    if (brightness - 1.0).abs() > 0.004 {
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
    [0, 0, 0],
    [170, 0, 0],
    [0, 170, 0],
    [170, 85, 0],
    [0, 0, 170],
    [170, 0, 170],
    [0, 170, 170],
    [170, 170, 170],
    [85, 85, 85],
    [255, 85, 85],
    [85, 255, 85],
    [255, 255, 85],
    [85, 85, 255],
    [255, 85, 255],
    [85, 255, 255],
    [255, 255, 255],
];

const CUBE_LEVELS: [u8; 6] = [0, 95, 135, 175, 215, 255];

const COLD_RAMP: &[Rgb] = &[
    [10, 18, 26],
    [38, 68, 84],
    [92, 138, 146],
    [178, 212, 212],
    [238, 250, 248],
];
const COLD_IRIS: &[Rgb] = &[
    [14, 30, 46],
    [42, 108, 128],
    [118, 204, 198],
    [218, 246, 236],
];
const BIO_BODY: &[Rgb] = &[
    [10, 12, 34],
    [38, 26, 86],
    [76, 52, 136],
    [132, 118, 196],
    [214, 218, 252],
];
const BIO_IRIS: &[Rgb] = &[
    [14, 26, 68],
    [18, 138, 168],
    [92, 255, 224],
    [228, 255, 206],
];
const BIO_VEIN: &[Rgb] = &[[36, 12, 52], [176, 48, 152], [255, 126, 214]];
const THERMAL_RAMP: &[Rgb] = &[
    [12, 6, 38],
    [88, 14, 112],
    [194, 34, 72],
    [255, 126, 28],
    [255, 244, 188],
];
const SANGUINE_RAMP: &[Rgb] = &[
    [22, 10, 12],
    [84, 24, 30],
    [164, 58, 52],
    [218, 152, 122],
    [248, 232, 214],
];
const MYCELIUM_RAMP: &[Rgb] = &[
    [16, 22, 14],
    [58, 74, 44],
    [128, 146, 72],
    [214, 212, 122],
    [248, 246, 214],
];

#[inline(always)]
fn sample_gradient(ramp: &[Rgb], t: f32) -> RgbF {
    let x = clamp(t, 0.0, 1.0) * (ramp.len() - 1) as f32;
    let i = (x as usize).min(ramp.len() - 2);
    let f = x - i as f32;
    let a = ramp[i];
    let b = ramp[i + 1];
    [
        lerp(a[0] as f32, b[0] as f32, f),
        lerp(a[1] as f32, b[1] as f32, f),
        lerp(a[2] as f32, b[2] as f32, f),
    ]
}

#[inline(always)]
pub fn quantize_ansi256(r: f32, g: f32, b: f32) -> (Rgb, u8) {
    let nearest = |v: f32| -> usize {
        if v < 48.0 {
            0
        } else if v < 115.0 {
            1
        } else {
            (((v - 35.0) / 40.0) as usize).min(5)
        }
    };
    let ri = nearest(r);
    let gi = nearest(g);
    let bi = nearest(b);
    let cr = CUBE_LEVELS[ri];
    let cg = CUBE_LEVELS[gi];
    let cb = CUBE_LEVELS[bi];
    let dr = r - cr as f32;
    let dg = g - cg as f32;
    let db = b - cb as f32;
    let c_dist = dr * dr + dg * dg + db * db;

    let avg = (r + g + b) * (1.0 / 3.0);
    let gray_idx = if avg < 4.0 {
        0usize
    } else if avg > 243.0 {
        23usize
    } else {
        clamp(((avg - 8.0) / 10.0).round(), 0.0, 23.0) as usize
    };
    let gv = (8 + gray_idx * 10) as u8;
    let gd_r = r - gv as f32;
    let gd_g = g - gv as f32;
    let gd_b = b - gv as f32;
    let g_dist = gd_r * gd_r + gd_g * gd_g + gd_b * gd_b;

    if g_dist < c_dist {
        ([gv, gv, gv], (232 + gray_idx) as u8)
    } else {
        ([cr, cg, cb], (16 + 36 * ri + 6 * gi + bi) as u8)
    }
}

#[inline(always)]
pub fn quantize_ansi16(r: f32, g: f32, b: f32) -> (Rgb, u8) {
    let mut best = 0usize;
    let mut best_d = f32::MAX;
    for (i, p) in ANSI16_RGB.iter().enumerate() {
        let dr = r - p[0] as f32;
        let dg = g - p[1] as f32;
        let db = b - p[2] as f32;
        let d = dr * dr * 0.30 + dg * dg * 0.59 + db * db * 0.11;
        if d < best_d {
            best_d = d;
            best = i;
        }
    }
    (ANSI16_RGB[best], best as u8)
}

#[inline(always)]
pub fn transform_color(
    rgb: RgbF,
    mode: ColorModeId,
    region: CellRegion,
    col: usize,
    row: usize,
    is_bg: bool,
) -> Rgb {
    let r = rgb[0];
    let g = rgb[1];
    let b = rgb[2];
    let lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255.0, 0.0, 1.0);
    let out: RgbF = match mode {
        ColorModeId::Truecolor => [
            clamp(r, 0.0, 255.0),
            clamp(g, 0.0, 255.0),
            clamp(b, 0.0, 255.0),
        ],
        ColorModeId::Ansi256 => {
            let d = (bayer4(col, row) - 0.5) * 18.0;
            return quantize_ansi256(
                clamp(r + d, 0.0, 255.0),
                clamp(g + d, 0.0, 255.0),
                clamp(b + d, 0.0, 255.0),
            )
            .0;
        }
        ColorModeId::Ansi16 => {
            if is_bg {
                return quantize_ansi16(
                    clamp(r * 0.68, 0.0, 255.0),
                    clamp(g * 0.68, 0.0, 255.0),
                    clamp(b * 0.68, 0.0, 255.0),
                )
                .0;
            }
            let d = (bayer4(col, row) - 0.5) * 46.0;
            return quantize_ansi16(
                clamp(r * 1.08 + d, 0.0, 255.0),
                clamp(g * 1.08 + d, 0.0, 255.0),
                clamp(b * 1.08 + d, 0.0, 255.0),
            )
            .0;
        }
        ColorModeId::Mono => {
            let s = if is_bg { lum * 0.88 } else { lum.powf(0.92) };
            [244.0 * s, 242.0 * s, 236.0 * s]
        }
        ColorModeId::Amber => {
            let s = lum.powf(0.94);
            [
                255.0 * (s * 1.08).min(1.0),
                178.0 * s.powf(1.08),
                64.0 * s.powf(1.55),
            ]
        }
        ColorModeId::ColdOrganic => {
            let is_iris = matches!(
                region,
                CellRegion::Iris
                    | CellRegion::Collarette
                    | CellRegion::Fleck
                    | CellRegion::Pupil
                    | CellRegion::HeartPupil
                    | CellRegion::HeartGlow
            );
            let mut c =
                sample_gradient(if is_iris { COLD_IRIS } else { COLD_RAMP }, lum.powf(0.94));
            if matches!(region, CellRegion::Vein | CellRegion::Caruncle) {
                c[0] = lerp(c[0], 122.0, 0.5);
                c[1] = lerp(c[1], 74.0, 0.42);
                c[2] = lerp(c[2], 148.0, 0.6);
            }
            if is_bg {
                c[0] *= 0.88;
                c[1] *= 0.88;
                c[2] *= 0.90;
            }
            c
        }
        ColorModeId::Biolum => match region {
            CellRegion::Iris | CellRegion::Collarette | CellRegion::Fleck => {
                sample_gradient(BIO_IRIS, clamp(lum * 1.18, 0.0, 1.0).powf(0.85))
            }
            CellRegion::HeartPupil | CellRegion::HeartGlow => {
                sample_gradient(BIO_VEIN, clamp(lum * 1.25 + 0.15, 0.0, 1.0))
            }
            CellRegion::Vein | CellRegion::Filament | CellRegion::Cilia => {
                sample_gradient(BIO_VEIN, clamp(lum * 1.15, 0.0, 1.0))
            }
            CellRegion::Catchlight | CellRegion::Meniscus | CellRegion::Tear if !is_bg => {
                [196.0 + lum * 59.0, 248.0, 248.0]
            }
            _ => sample_gradient(BIO_BODY, if is_bg { lum * 0.72 } else { lum }.powf(0.98)),
        },
        ColorModeId::Thermal => {
            let heat = match region {
                CellRegion::Iris
                | CellRegion::Collarette
                | CellRegion::Fleck
                | CellRegion::HeartGlow => clamp(lum * 1.18 + 0.14, 0.0, 1.0),
                CellRegion::HeartPupil => 0.92,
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
                _ => lum * 0.86,
            };
            sample_gradient(THERMAL_RAMP, heat)
        }
        ColorModeId::Sanguine => sample_gradient(
            SANGUINE_RAMP,
            if is_bg { lum * 0.84 } else { lum }.powf(0.94),
        ),
        ColorModeId::Mycelium => sample_gradient(
            MYCELIUM_RAMP,
            if is_bg { lum * 0.86 } else { lum }.powf(0.94),
        ),
    };
    [
        clamp(out[0], 0.0, 255.0) as u8,
        clamp(out[1], 0.0, 255.0) as u8,
        clamp(out[2], 0.0, 255.0) as u8,
    ]
}
