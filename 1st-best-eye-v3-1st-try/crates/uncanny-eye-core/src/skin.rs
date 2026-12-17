//! Skin tone system supporting pure porcelain-white through deep obsidian-black,
//! custom RGB selection, brightness/saturation/warmth fine-tuning, and volume-preserving
//! 3D shading ramp generation that strictly affects periorbital skin & lids (never sclera/iris/pupil).

use crate::math::{clamp, hsl_to_rgb, lerp, lerp_rgb, luma_01, rgb_to_hsl, sstep, Rgb};
use crate::types::{SkinId, SkinSettings};

#[derive(Clone, Copy, Debug)]
pub struct ResolvedSkin {
    pub deep: Rgb,
    pub shadow: Rgb,
    pub base: Rgb,
    pub light: Rgb,
    pub highlight: Rgb,
    pub crease: Rgb,
    pub blush: Rgb,
    pub waterline: Rgb,
    pub caruncle: Rgb,
    pub brow: Rgb,
    /// Clean, bright sclera untouched by skin pigment.
    pub sclera: Rgb,
    pub sclera_shadow: Rgb,
    pub vein: Rgb,
    /// `0..1` indicating very dark / deep-black skin (used for subtle satin rim lighting so lids stay readable).
    pub darkness: f32,
    /// `0..1` indicating ultra-pale / porcelain-white skin (keeps cool porcelain shadows crisp, not washed out).
    pub paleness: f32,
}

fn preset_base_rgb(id: SkinId) -> Rgb {
    match id {
        SkinId::PorcelainWhite => [246.0, 244.0, 246.0],
        SkinId::VeryFair => [238.0, 214.0, 202.0],
        SkinId::Fair => [212.0, 174.0, 154.0],
        SkinId::Medium => [186.0, 138.0, 106.0],
        SkinId::Olive => [164.0, 128.0, 98.0],
        SkinId::Dark => [130.0, 84.0, 60.0],
        SkinId::VeryDark => [76.0, 48.0, 36.0],
        SkinId::DeepBlack => [26.0, 26.0, 31.0],
        SkinId::Moonlight => [196.0, 202.0, 218.0],
        SkinId::Custom => [212.0, 174.0, 154.0],
    }
}

/// Applies user brightness, saturation, and warmth adjustments to an RGB color.
fn tune_base_rgb(raw: Rgb, brightness: f32, saturation: f32, warmth: f32) -> Rgb {
    let (h, s, l) = rgb_to_hsl(raw);
    let b = clamp(brightness, -0.5, 0.5);
    let sat = clamp(saturation, 0.0, 1.8);
    let w = clamp(warmth, -1.0, 1.0);

    // Non-linear lift so extremes (0.04 obsidian and 0.98 porcelain) remain smoothly reachable.
    let l2 = if b >= 0.0 {
        lerp(l, 0.985, b * 2.0 * (1.0 - l * 0.25))
    } else {
        lerp(l, 0.04, (-b) * 2.0)
    };
    let s2 = clamp(s * sat, 0.0, 0.95);
    let mut rgb = hsl_to_rgb(h, s2, clamp(l2, 0.035, 0.985));

    // Apply subtle temperature tint without collapsing pure white or pure black.
    let mid_mask = 0.28 + 0.72 * (1.0 - (l2 * 2.0 - 1.0).abs());
    if w > 0.0 {
        let k = w * 0.26 * mid_mask;
        rgb = lerp_rgb(
            rgb,
            [
                clamp(rgb[0] + 58.0, 0.0, 255.0),
                clamp(rgb[1] + 22.0, 0.0, 255.0),
                clamp(rgb[2] - 32.0, 0.0, 255.0),
            ],
            k,
        );
    } else if w < 0.0 {
        let k = (-w) * 0.26 * mid_mask;
        rgb = lerp_rgb(
            rgb,
            [
                clamp(rgb[0] - 28.0, 0.0, 255.0),
                clamp(rgb[1] - 4.0, 0.0, 255.0),
                clamp(rgb[2] + 54.0, 0.0, 255.0),
            ],
            k,
        );
    }
    rgb
}

/// Builds a volume-preserving, artistically harmonized 3D periorbital skin palette.
pub fn resolve_skin_palette(settings: &SkinSettings) -> ResolvedSkin {
    // Check fast path for exact un-modified handcrafted signature presets (`PorcelainWhite` & `DeepBlack`).
    let is_neutral_tune = settings.brightness.abs() < 0.005
        && (settings.saturation - 1.0).abs() < 0.005
        && settings.warmth.abs() < 0.005;

    if is_neutral_tune && settings.preset == SkinId::PorcelainWhite {
        return ResolvedSkin {
            deep: [122.0, 114.0, 124.0],
            shadow: [188.0, 182.0, 190.0],
            base: [238.0, 236.0, 240.0],
            light: [250.0, 249.0, 252.0],
            highlight: [255.0, 255.0, 255.0],
            crease: [132.0, 118.0, 128.0],
            blush: [228.0, 178.0, 188.0],
            waterline: [230.0, 176.0, 182.0],
            caruncle: [198.0, 118.0, 128.0],
            brow: [46.0, 42.0, 50.0],
            sclera: [248.0, 249.0, 253.0],
            sclera_shadow: [164.0, 174.0, 204.0],
            vein: [190.0, 102.0, 116.0],
            darkness: 0.0,
            paleness: 1.0,
        };
    }

    if is_neutral_tune && settings.preset == SkinId::DeepBlack {
        return ResolvedSkin {
            deep: [6.0, 6.0, 9.0],
            shadow: [15.0, 15.0, 20.0],
            base: [28.0, 29.0, 36.0],
            light: [58.0, 61.0, 74.0],
            highlight: [112.0, 118.0, 138.0],
            crease: [3.0, 3.0, 5.0],
            blush: [52.0, 36.0, 48.0],
            waterline: [138.0, 86.0, 94.0],
            caruncle: [126.0, 68.0, 78.0],
            brow: [10.0, 10.0, 13.0],
            sclera: [236.0, 238.0, 242.0],
            sclera_shadow: [128.0, 134.0, 156.0],
            vein: [166.0, 78.0, 88.0],
            darkness: 1.0,
            paleness: 0.0,
        };
    }

    let raw = if settings.preset == SkinId::Custom {
        settings.custom_rgb
    } else {
        preset_base_rgb(settings.preset)
    };
    let tuned = tune_base_rgb(
        raw,
        settings.brightness,
        settings.saturation,
        settings.warmth,
    );
    let (h, s, l) = rgb_to_hsl(tuned);
    let lum = luma_01(tuned);

    let darkness = sstep(0.30, 0.09, lum);
    let paleness = sstep(0.82, 0.96, lum) * (1.0 - sstep(0.18, 0.42, s));
    let is_neutral_hue = s < 0.08;

    // Shadow hue shifts slightly cooler/rose for realistic subsurface scattering (unless neutral monochrome skin).
    let shadow_h = if is_neutral_hue {
        0.68
    } else {
        (h - 0.025).rem_euclid(1.0)
    };
    let shadow_s = if is_neutral_hue {
        clamp(s + 0.04, 0.0, 0.14)
    } else {
        clamp(s * (1.08 + 0.18 * (1.0 - darkness)), 0.0, 0.72)
    };

    // Preserve clear separation between deep, shadow, base, light, and highlight at EVERY luminance level!
    let l_deep = lerp(clamp(l * 0.28, 0.02, 0.42), 0.025, darkness);
    let l_shadow = lerp(
        clamp(l * 0.62, 0.055, 0.72),
        lerp(0.06, 0.72, paleness),
        darkness.max(paleness * 0.65),
    );
    let l_base = clamp(l, 0.05, 0.96);
    let l_light = lerp(
        clamp(l + (1.0 - l) * 0.34, l + 0.07, 0.985),
        clamp(l + 0.13, 0.16, 0.985),
        darkness,
    );
    let l_highlight = lerp(
        clamp(l + (1.0 - l) * 0.66, l_light + 0.05, 1.0),
        clamp(l + 0.30, 0.32, 1.0),
        darkness,
    );

    let hi_h = if is_neutral_hue || darkness > 0.5 {
        0.64
    } else {
        (h + 0.014).rem_euclid(1.0)
    };
    let hi_s = if is_neutral_hue {
        clamp(s * 0.5 + darkness * 0.08, 0.0, 0.16)
    } else {
        clamp(s * lerp(0.68, 0.38, paleness), 0.0, 0.65)
    };

    let deep = hsl_to_rgb(shadow_h, shadow_s * 0.92, l_deep);
    let shadow = hsl_to_rgb(shadow_h, shadow_s, l_shadow);
    let base = hsl_to_rgb(h, s, l_base);
    let light = hsl_to_rgb(hi_h, hi_s * 1.08, l_light);
    let highlight = hsl_to_rgb(hi_h, hi_s * 0.78, l_highlight);

    // Crease sits cleanly darker than shadow with warm/rose-taupe depth.
    let crease_l = if darkness > 0.55 {
        lerp(l_deep * 0.75, 0.012, darkness)
    } else {
        clamp(l_shadow * 0.64, 0.03, 0.54)
    };
    let crease = hsl_to_rgb(shadow_h, clamp(shadow_s * 1.05, 0.0, 0.58), crease_l);

    // Subtle delicate rose-plum blush that harmonizes with skin depth without turning muddy.
    let blush_target: Rgb = lerp_rgb([214.0, 128.0, 134.0], [92.0, 46.0, 56.0], darkness);
    let blush = lerp_rgb(base, blush_target, lerp(0.46, 0.30, paleness));

    // Moist mucous waterline & medial caruncle stay biologically rosy, softly adapted to skin luminance.
    let waterline = lerp_rgb(
        [226.0, 160.0, 160.0],
        [142.0, 86.0, 92.0],
        clamp(darkness * 0.85 + (1.0 - lum) * 0.35, 0.0, 1.0),
    );
    let caruncle = lerp_rgb(
        [192.0, 106.0, 114.0],
        [128.0, 66.0, 74.0],
        clamp(darkness * 0.85 + (1.0 - lum) * 0.35, 0.0, 1.0),
    );

    // Sculpted soft brow tint complementing skin lightness.
    let brow = lerp_rgb([46.0, 36.0, 40.0], [16.0, 15.0, 20.0], darkness);

    // Sclera remains clean, crisp, and luminous white (NEVER tinted by extreme skin colors!).
    let sclera = lerp_rgb([244.0, 243.0, 246.0], [234.0, 236.0, 240.0], darkness * 0.6);
    let sclera_shadow = lerp_rgb(
        [150.0, 158.0, 186.0],
        [126.0, 132.0, 154.0],
        darkness * 0.55,
    );
    let vein = lerp_rgb([186.0, 94.0, 104.0], [164.0, 76.0, 86.0], darkness * 0.55);

    ResolvedSkin {
        deep,
        shadow,
        base,
        light,
        highlight,
        crease,
        blush,
        waterline,
        caruncle,
        brow,
        sclera,
        sclera_shadow,
        vein,
        darkness,
        paleness,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn porcelain_white_is_genuinely_white_not_beige() {
        let s = resolve_skin_palette(&SkinSettings {
            preset: SkinId::PorcelainWhite,
            ..Default::default()
        });
        assert!(luma_01(s.base) > 0.90);
        // Very low warm-beige chroma spread between R and B
        assert!((s.base[0] - s.base[2]).abs() < 8.0);
        assert!(s.paleness > 0.95);
        // Crease & shadow still have readable contrast against base
        assert!(luma_01(s.base) - luma_01(s.shadow) > 0.14);
        assert!(luma_01(s.shadow) - luma_01(s.crease) > 0.14);
    }

    #[test]
    fn deep_black_is_genuinely_black_with_readable_volume() {
        let s = resolve_skin_palette(&SkinSettings {
            preset: SkinId::DeepBlack,
            ..Default::default()
        });
        assert!(luma_01(s.base) < 0.14);
        // Not brownish (R not significantly greater than B)
        assert!(s.base[0] <= s.base[2] + 4.0);
        assert!(s.darkness > 0.95);
        // Highlight & light remain distinctly brighter than base for 3D modeling
        assert!(luma_01(s.highlight) - luma_01(s.base) > 0.25);
        // Sclera stays clean & bright white!
        assert!(luma_01(s.sclera) > 0.88);
    }

    #[test]
    fn custom_green_skin_never_stains_sclera() {
        let s = resolve_skin_palette(&SkinSettings {
            preset: SkinId::Custom,
            custom_rgb: [60.0, 210.0, 90.0],
            ..Default::default()
        });
        assert!((s.sclera[0] - s.sclera[1]).abs() < 6.0);
        assert!(luma_01(s.sclera) > 0.85);
    }
}
