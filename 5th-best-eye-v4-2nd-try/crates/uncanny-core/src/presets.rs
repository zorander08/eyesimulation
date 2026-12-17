//! Curated built-in presets spanning all 3 anatomical models (merged from v1, v2, and v3).

use crate::types::{
    AnatomyId, ColorModeId, EyeConfig, IrisId, LashColorId, OrganismId, PupilShapeMode, SkinId,
};

pub fn apply_builtin_preset(id: &str, cfg: &mut EyeConfig) -> bool {
    match id {
        // ---- ENTITY ----
        "entity-abyssal" => {
            cfg.anatomy = AnatomyId::Entity;
            cfg.iris = IrisId::Ochre;
            cfg.organism = OrganismId::Abyssal;
            cfg.color_mode = ColorModeId::Truecolor;
            cfg.show_filaments = true;
            cfg.show_spores = true;
            cfg.anatomy_params.entity.pupil_shape = PupilShapeMode::Auto;
        }
        "entity-cephalopod" => {
            cfg.anatomy = AnatomyId::Entity;
            cfg.iris = IrisId::Cephalopod;
            cfg.organism = OrganismId::Obsidian;
            cfg.color_mode = ColorModeId::Truecolor;
            cfg.show_filaments = true;
            cfg.show_spores = true;
            cfg.anatomy_params.entity.pupil_shape = PupilShapeMode::WBar;
            cfg.anatomy_params.entity.eye_width = 1.06;
            cfg.anatomy_params.entity.iris_glow = 1.2;
        }
        "entity-biolum" => {
            cfg.anatomy = AnatomyId::Entity;
            cfg.iris = IrisId::Cephalopod;
            cfg.organism = OrganismId::Abyssal;
            cfg.color_mode = ColorModeId::Biolum;
            cfg.show_filaments = true;
            cfg.show_spores = true;
            cfg.anatomy_params.entity.pupil_shape = PupilShapeMode::Slit;
            cfg.anatomy_params.entity.filament_length = 1.25;
        }
        "entity-specimen" => {
            cfg.anatomy = AnatomyId::Entity;
            cfg.iris = IrisId::Crimson;
            cfg.organism = OrganismId::Opal;
            cfg.color_mode = ColorModeId::Truecolor;
            cfg.show_filaments = true;
            cfg.show_spores = false;
            cfg.anatomy_params.entity.pupil_shape = PupilShapeMode::Diamond;
            cfg.anatomy_params.entity.mantle_pleats = 1.2;
        }
        // ---- MASCULINE (v2 Hunter Eye signature!) ----
        "masc-steel" => {
            cfg.anatomy = AnatomyId::Masculine;
            cfg.iris = IrisId::Steel;
            cfg.skin = SkinId::Porcelain;
            cfg.lash_color = LashColorId::Obsidian;
            cfg.color_mode = ColorModeId::Truecolor;
            cfg.show_spores = false;
            cfg.anatomy_params.masculine = crate::types::AnatomyParams::masculine_default();
        }
        "masc-amber" => {
            cfg.anatomy = AnatomyId::Masculine;
            cfg.iris = IrisId::Amber;
            cfg.skin = SkinId::WarmSand;
            cfg.lash_color = LashColorId::Espresso;
            cfg.color_mode = ColorModeId::Truecolor;
            cfg.show_spores = false;
            cfg.anatomy_params.masculine = crate::types::AnatomyParams::masculine_default();
            cfg.anatomy_params.masculine.canthal_tilt = 0.12;
            cfg.anatomy_params.masculine.hood_depth = 1.12;
            cfg.anatomy_params.masculine.iris_glow = 1.25;
        }
        "masc-frost" => {
            cfg.anatomy = AnatomyId::Masculine;
            cfg.iris = IrisId::Sapphire;
            cfg.skin = SkinId::PorcelainWhite;
            cfg.lash_color = LashColorId::Frost;
            cfg.color_mode = ColorModeId::Truecolor;
            cfg.show_spores = false;
            cfg.anatomy_params.masculine = crate::types::AnatomyParams::masculine_default();
            cfg.anatomy_params.masculine.eye_height = 1.04;
            cfg.anatomy_params.masculine.lash_length = 0.96;
            cfg.anatomy_params.masculine.iris_glow = 1.4;
        }
        "masc-noir" => {
            cfg.anatomy = AnatomyId::Masculine;
            cfg.iris = IrisId::CrimsonEmber;
            cfg.skin = SkinId::StylizedNoir;
            cfg.lash_color = LashColorId::Obsidian;
            cfg.color_mode = ColorModeId::Truecolor;
            cfg.show_spores = false;
            cfg.anatomy_params.masculine = crate::types::AnatomyParams::masculine_default();
            cfg.anatomy_params.masculine.canthal_tilt = 0.13;
            cfg.anatomy_params.masculine.iris_glow = 1.3;
        }
        // ---- FEMININE (v3 Anime-Inspired Realism signature!) ----
        "fem-cerulean" => {
            cfg.anatomy = AnatomyId::Feminine;
            cfg.iris = IrisId::CeruleanAria;
            cfg.skin = SkinId::IvoryRose;
            cfg.lash_color = LashColorId::Obsidian;
            cfg.color_mode = ColorModeId::Truecolor;
            cfg.show_spores = false;
            cfg.anatomy_params.feminine = crate::types::AnatomyParams::feminine_default();
        }
        "fem-wisteria" => {
            cfg.anatomy = AnatomyId::Feminine;
            cfg.iris = IrisId::WisteriaDusk;
            cfg.skin = SkinId::PorcelainWhite;
            cfg.lash_color = LashColorId::Indigo;
            cfg.color_mode = ColorModeId::Truecolor;
            cfg.show_spores = false;
            cfg.anatomy_params.feminine = crate::types::AnatomyParams::feminine_default();
            cfg.anatomy_params.feminine.iris_glow = 1.32;
            cfg.anatomy_params.feminine.lash_length = 1.32;
        }
        "fem-verdant" => {
            cfg.anatomy = AnatomyId::Feminine;
            cfg.iris = IrisId::VerdantMist;
            cfg.skin = SkinId::Ivory;
            cfg.lash_color = LashColorId::Espresso;
            cfg.color_mode = ColorModeId::Truecolor;
            cfg.show_spores = false;
            cfg.anatomy_params.feminine = crate::types::AnatomyParams::feminine_default();
        }
        "fem-sakura" => {
            cfg.anatomy = AnatomyId::Feminine;
            cfg.iris = IrisId::SakuraAmber;
            cfg.skin = SkinId::Porcelain;
            cfg.lash_color = LashColorId::Auburn;
            cfg.color_mode = ColorModeId::Truecolor;
            cfg.show_spores = false;
            cfg.anatomy_params.feminine = crate::types::AnatomyParams::feminine_default();
            cfg.anatomy_params.feminine.iris_glow = 1.28;
        }
        "fem-obsidian-gold" => {
            cfg.anatomy = AnatomyId::Feminine;
            cfg.iris = IrisId::Honey;
            cfg.skin = SkinId::DeepObsidian;
            cfg.lash_color = LashColorId::Obsidian;
            cfg.color_mode = ColorModeId::Truecolor;
            cfg.show_spores = false;
            cfg.anatomy_params.feminine = crate::types::AnatomyParams::feminine_default();
            cfg.anatomy_params.feminine.iris_glow = 1.35;
        }
        _ => return false,
    }
    cfg.sanitize();
    true
}
