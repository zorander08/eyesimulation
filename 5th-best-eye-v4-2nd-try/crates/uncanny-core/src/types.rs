//! Core data structures, enums, and configuration for UNCANNY EYE v4.

use serde::{Deserialize, Serialize};

use crate::math::{clamp, Rgb};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum AnatomyId {
    /// Non-human organic specimen (Gemini 4 Carbon mantle)
    Entity,
    /// Idealized Hunter Eye ported from `second-best-eye/`
    Masculine,
    /// Anime-Inspired Realism ported from `3d-best-eye/`
    Feminine,
}

impl AnatomyId {
    pub const ALL: [AnatomyId; 3] = [AnatomyId::Entity, AnatomyId::Masculine, AnatomyId::Feminine];

    pub fn as_str(self) -> &'static str {
        match self {
            AnatomyId::Entity => "entity",
            AnatomyId::Masculine => "masculine",
            AnatomyId::Feminine => "feminine",
        }
    }

    pub fn from_name(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "entity" | "org" | "organism" | "сущность" => Some(Self::Entity),
            "masculine" | "masc" | "male" | "hunter" | "мужской" => Some(Self::Masculine),
            "feminine" | "fem" | "female" | "anime" | "женский" => Some(Self::Feminine),
            _ => None,
        }
    }

    pub fn is_human(self) -> bool {
        !matches!(self, Self::Entity)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum EmotionId {
    Neutral,
    Shock,
    Love,
    StronglyInLove,
    Rage,
    Fear,
    Focus,
    Disgust,
    Sadness,
    Sleepy,
    Hunt,
    Dream,
}

impl EmotionId {
    pub const ALL: [EmotionId; 12] = [
        Self::Neutral,
        Self::Shock,
        Self::Love,
        Self::StronglyInLove,
        Self::Rage,
        Self::Fear,
        Self::Focus,
        Self::Disgust,
        Self::Sadness,
        Self::Sleepy,
        Self::Hunt,
        Self::Dream,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Neutral => "neutral",
            Self::Shock => "shock",
            Self::Love => "love",
            Self::StronglyInLove => "strongly-in-love",
            Self::Rage => "rage",
            Self::Fear => "fear",
            Self::Focus => "focus",
            Self::Disgust => "disgust",
            Self::Sadness => "sadness",
            Self::Sleepy => "sleepy",
            Self::Hunt => "hunt",
            Self::Dream => "dream",
        }
    }

    pub fn from_name(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().replace('_', "-").as_str() {
            "neutral" | "calm" | "нейтрально" => Some(Self::Neutral),
            "shock" | "surprise" | "шок" => Some(Self::Shock),
            "love" | "affection" | "нежность" => Some(Self::Love),
            "strongly-in-love"
            | "stronglyinlove"
            | "infatuated"
            | "heart"
            | "inlove"
            | "влюблённость"
            | "влюбленность" => Some(Self::StronglyInLove),
            "rage" | "anger" | "angry" | "ярость" | "злость" => Some(Self::Rage),
            "fear" | "scared" | "страх" => Some(Self::Fear),
            "focus" | "focused" | "фокус" => Some(Self::Focus),
            "disgust" | "отвращение" => Some(Self::Disgust),
            "sadness" | "sad" | "cry" | "грусть" => Some(Self::Sadness),
            "sleepy" | "tired" | "сонливость" => Some(Self::Sleepy),
            "hunt" | "predator" | "охота" => Some(Self::Hunt),
            "dream" | "sleep" | "rem" | "сон" => Some(Self::Dream),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum BehaviorModeId {
    Follow,
    Auto,
    Stare,
    Reading,
    Scan,
    Manual,
}

impl BehaviorModeId {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Follow => "follow",
            Self::Auto => "auto",
            Self::Stare => "stare",
            Self::Reading => "reading",
            Self::Scan => "scan",
            Self::Manual => "manual",
        }
    }

    pub fn from_name(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "follow" | "cursor" | "курсор" => Some(Self::Follow),
            "auto" | "autonomous" | "авто" => Some(Self::Auto),
            "stare" | "lock" | "взгляд" => Some(Self::Stare),
            "reading" | "read" | "чтение" => Some(Self::Reading),
            "scan" | "скан" => Some(Self::Scan),
            "manual" | "pin" | "ручной" => Some(Self::Manual),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum RenderModeId {
    Ascii,
    Dense,
    Punctuation,
    Extended,
    Alphanumeric,
    Etching,
    Custom,
    FullcolorAscii,
    Pixel,
}

impl RenderModeId {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Ascii => "ascii",
            Self::Dense => "dense",
            Self::Punctuation => "punctuation",
            Self::Extended => "extended",
            Self::Alphanumeric => "alphanumeric",
            Self::Etching => "etching",
            Self::Custom => "custom",
            Self::FullcolorAscii => "fullcolor-ascii",
            Self::Pixel => "pixel",
        }
    }

    pub fn from_name(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().replace('_', "-").as_str() {
            "ascii" | "classic" => Some(Self::Ascii),
            "dense" => Some(Self::Dense),
            "punctuation" | "punct" | "symbolic" => Some(Self::Punctuation),
            "extended" | "unicode" | "geometric" => Some(Self::Extended),
            "alphanumeric" | "alpha" | "alnum" | "genome" => Some(Self::Alphanumeric),
            "etching" | "hatch" | "hatching" => Some(Self::Etching),
            "custom" => Some(Self::Custom),
            "fullcolor-ascii" | "fullcolor" | "color-ascii" | "hybrid" => {
                Some(Self::FullcolorAscii)
            }
            "pixel" | "rgb" | "halfblock" | "hd" => Some(Self::Pixel),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PixelSubMode {
    Halfblock,
    Hd,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ColorModeId {
    Truecolor,
    Ansi256,
    Ansi16,
    Mono,
    Amber,
    ColdOrganic,
    Biolum,
    Thermal,
    Sanguine,
    Mycelium,
}

impl ColorModeId {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Truecolor => "truecolor",
            Self::Ansi256 => "ansi256",
            Self::Ansi16 => "ansi16",
            Self::Mono => "mono",
            Self::Amber => "amber",
            Self::ColdOrganic => "cold-organic",
            Self::Biolum => "biolum",
            Self::Thermal => "thermal",
            Self::Sanguine => "sanguine",
            Self::Mycelium => "mycelium",
        }
    }

    pub fn from_name(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().replace('_', "-").as_str() {
            "truecolor" | "24bit" | "rgb" | "true" => Some(Self::Truecolor),
            "ansi256" | "256" | "xterm256" => Some(Self::Ansi256),
            "ansi16" | "16" => Some(Self::Ansi16),
            "mono" | "monochrome" | "bw" => Some(Self::Mono),
            "amber" | "crt" => Some(Self::Amber),
            "cold-organic" | "cold" => Some(Self::ColdOrganic),
            "biolum" | "bioluminescent" | "bio" => Some(Self::Biolum),
            "thermal" | "ir" | "heat" => Some(Self::Thermal),
            "sanguine" | "blood" => Some(Self::Sanguine),
            "mycelium" | "moss" => Some(Self::Mycelium),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum CellFillMode {
    Void,
    Veil,
    Solid,
}

impl CellFillMode {
    pub fn from_name(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "void" | "none" | "clear" => Some(Self::Void),
            "veil" | "soft" => Some(Self::Veil),
            "solid" | "full" | "ansi" => Some(Self::Solid),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum BackdropId {
    Auto,
    Obsidian,
    Carbon,
    Midnight,
    Espresso,
    Slate,
    StudioHalo,
    Custom,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PupilShapeMode {
    Auto,
    Round,
    Ovoid,
    Slit,
    WBar,
    Diamond,
    Heart,
}

impl PupilShapeMode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Auto => "auto",
            Self::Round => "round",
            Self::Ovoid => "ovoid",
            Self::Slit => "slit",
            Self::WBar => "w-bar",
            Self::Diamond => "diamond",
            Self::Heart => "heart",
        }
    }

    pub fn from_name(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().replace('_', "-").as_str() {
            "auto" => Some(Self::Auto),
            "round" | "circle" => Some(Self::Round),
            "ovoid" | "oval" => Some(Self::Ovoid),
            "slit" | "cat" => Some(Self::Slit),
            "w-bar" | "w" | "wbar" | "cephalopod" => Some(Self::WBar),
            "diamond" | "rhombus" => Some(Self::Diamond),
            "heart" | "love" => Some(Self::Heart),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum IrisId {
    // Organic / Entity
    Ochre,
    Cephalopod,
    Glaucous,
    Amber,
    Crimson,
    Violet,
    Emerald,
    Albino,
    // Masculine Hunter (v2 + v3 + v1)
    Steel,
    SteelIce,
    ShadowAmber,
    ObsidianJade,
    CrimsonEmber,
    ObsidianSilver,
    // Feminine Jewel (v3 + v1 + v2)
    CeruleanAria,
    Sapphire,
    AmethystRose,
    WisteriaDusk,
    VerdantMist,
    CelestialJade,
    SakuraAmber,
    Honey,
}

impl IrisId {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Ochre => "ochre",
            Self::Cephalopod => "cephalopod",
            Self::Glaucous => "glaucous",
            Self::Amber => "amber",
            Self::Crimson => "crimson",
            Self::Violet => "violet",
            Self::Emerald => "emerald",
            Self::Albino => "albino",
            Self::Steel => "steel",
            Self::SteelIce => "steel-ice",
            Self::ShadowAmber => "shadow-amber",
            Self::ObsidianJade => "obsidian-jade",
            Self::CrimsonEmber => "crimson-ember",
            Self::ObsidianSilver => "obsidian-silver",
            Self::CeruleanAria => "cerulean-aria",
            Self::Sapphire => "sapphire",
            Self::AmethystRose => "amethyst-rose",
            Self::WisteriaDusk => "wisteria-dusk",
            Self::VerdantMist => "verdant-mist",
            Self::CelestialJade => "celestial-jade",
            Self::SakuraAmber => "sakura-amber",
            Self::Honey => "honey",
        }
    }

    pub fn from_name(s: &str) -> Option<Self> {
        let k = s.trim().to_ascii_lowercase().replace('_', "-");
        match k.as_str() {
            "ochre" => Some(Self::Ochre),
            "cephalopod" => Some(Self::Cephalopod),
            "glaucous" => Some(Self::Glaucous),
            "amber" => Some(Self::Amber),
            "crimson" => Some(Self::Crimson),
            "violet" => Some(Self::Violet),
            "emerald" => Some(Self::Emerald),
            "albino" => Some(Self::Albino),
            "steel" => Some(Self::Steel),
            "steel-ice" => Some(Self::SteelIce),
            "shadow-amber" => Some(Self::ShadowAmber),
            "obsidian-jade" => Some(Self::ObsidianJade),
            "crimson-ember" => Some(Self::CrimsonEmber),
            "obsidian-silver" | "silver-wolf" => Some(Self::ObsidianSilver),
            "cerulean-aria" | "cerulean" => Some(Self::CeruleanAria),
            "sapphire" => Some(Self::Sapphire),
            "amethyst-rose" => Some(Self::AmethystRose),
            "wisteria-dusk" | "wisteria" => Some(Self::WisteriaDusk),
            "verdant-mist" | "verdant" => Some(Self::VerdantMist),
            "celestial-jade" | "jade" => Some(Self::CelestialJade),
            "sakura-amber" | "rose-quartz" | "sakura" => Some(Self::SakuraAmber),
            "honey" | "honey-topaz" => Some(Self::Honey),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum OrganismId {
    Abyssal,
    Chitin,
    Opal,
    Lichen,
    Obsidian,
    Sanguine,
}

impl OrganismId {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Abyssal => "abyssal",
            Self::Chitin => "chitin",
            Self::Opal => "opal",
            Self::Lichen => "lichen",
            Self::Obsidian => "obsidian",
            Self::Sanguine => "sanguine",
        }
    }

    pub fn from_name(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "abyssal" => Some(Self::Abyssal),
            "chitin" => Some(Self::Chitin),
            "opal" => Some(Self::Opal),
            "lichen" => Some(Self::Lichen),
            "obsidian" => Some(Self::Obsidian),
            "sanguine" => Some(Self::Sanguine),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum SkinId {
    PorcelainWhite,
    Porcelain,
    IvoryRose,
    Ivory,
    CoolAlabaster,
    WarmPeach,
    WarmSand,
    Olive,
    Bronze,
    Espresso,
    DeepObsidian,
    StylizedNoir,
    Moonlight,
}

impl SkinId {
    pub const ALL: [SkinId; 13] = [
        Self::PorcelainWhite,
        Self::Porcelain,
        Self::IvoryRose,
        Self::Ivory,
        Self::CoolAlabaster,
        Self::WarmPeach,
        Self::WarmSand,
        Self::Olive,
        Self::Bronze,
        Self::Espresso,
        Self::DeepObsidian,
        Self::StylizedNoir,
        Self::Moonlight,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::PorcelainWhite => "porcelain-white",
            Self::Porcelain => "porcelain",
            Self::IvoryRose => "ivory-rose",
            Self::Ivory => "ivory",
            Self::CoolAlabaster => "cool-alabaster",
            Self::WarmPeach => "warm-peach",
            Self::WarmSand => "warm-sand",
            Self::Olive => "olive",
            Self::Bronze => "bronze",
            Self::Espresso => "espresso",
            Self::DeepObsidian => "deep-obsidian",
            Self::StylizedNoir => "stylized-noir",
            Self::Moonlight => "moonlight",
        }
    }

    pub fn from_name(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().replace('_', "-").as_str() {
            "porcelain-white" | "white" | "pure-white" | "фарфорово-белый" => {
                Some(Self::PorcelainWhite)
            }
            "porcelain" | "фарфор" => Some(Self::Porcelain),
            "ivory-rose" | "rose" => Some(Self::IvoryRose),
            "ivory" | "very-light" | "кость" => Some(Self::Ivory),
            "cool-alabaster" | "alabaster" => Some(Self::CoolAlabaster),
            "warm-peach" | "peach" | "warm" | "light" => Some(Self::WarmPeach),
            "warm-sand" | "sand" | "medium" => Some(Self::WarmSand),
            "olive" | "olive-dusk" => Some(Self::Olive),
            "bronze" | "warm-bronze" | "dark" | "golden-honey" => Some(Self::Bronze),
            "espresso" | "umber" | "very-dark" => Some(Self::Espresso),
            "deep-obsidian" | "near-black" | "obsidian" => Some(Self::DeepObsidian),
            "stylized-noir" | "noir" | "black" => Some(Self::StylizedNoir),
            "moonlight" | "lunar" => Some(Self::Moonlight),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum LashColorId {
    Obsidian,
    Espresso,
    Ash,
    Indigo,
    Auburn,
    Frost,
}

impl LashColorId {
    pub fn from_name(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "obsidian" | "black" => Some(Self::Obsidian),
            "espresso" | "brown" => Some(Self::Espresso),
            "ash" | "grey" | "gray" => Some(Self::Ash),
            "indigo" | "blue" => Some(Self::Indigo),
            "auburn" | "red" => Some(Self::Auburn),
            "frost" | "silver" | "white" => Some(Self::Frost),
            _ => None,
        }
    }
}

/// Independent tunable geometry & micro-anatomy profile per `AnatomyId`.
/// Unifies `second-best-eye` Masculine parameters, `3d-best-eye` Feminine parameters,
/// and `best-eye` Entity / lash controls.
#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AnatomyParams {
    pub eye_width: f32,
    pub eye_height: f32,
    pub canthal_tilt: f32,
    pub hood_depth: f32,
    pub crease_height: f32,
    pub iris_size: f32,
    pub iris_oval: f32,
    pub limbus_strength: f32,
    pub iris_glow: f32,
    pub pupil_shape: PupilShapeMode,
    pub capillaries: f32,
    pub lash_length: f32,
    pub lash_density: f32,
    pub lash_curl: f32,
    pub eyeliner_weight: f32,
    pub brow_visible: bool,
    pub brow_strength: f32,
    pub brow_arch: f32,
    pub brow_thickness: f32,
    pub filament_length: f32,
    pub mantle_pleats: f32,
}

impl Default for AnatomyParams {
    fn default() -> Self {
        Self::entity_default()
    }
}

impl AnatomyParams {
    pub fn entity_default() -> Self {
        Self {
            eye_width: 1.0,
            eye_height: 1.0,
            canthal_tilt: 0.0,
            hood_depth: 1.0,
            crease_height: 1.0,
            iris_size: 1.0,
            iris_oval: 1.0,
            limbus_strength: 1.0,
            iris_glow: 1.0,
            pupil_shape: PupilShapeMode::Auto,
            capillaries: 1.0,
            lash_length: 1.0,
            lash_density: 1.0,
            lash_curl: 1.0,
            eyeliner_weight: 0.0,
            brow_visible: false,
            brow_strength: 0.0,
            brow_arch: 0.0,
            brow_thickness: 1.0,
            filament_length: 1.0,
            mantle_pleats: 1.0,
        }
    }

    /// Exact `second-best-eye/` Masculine Hunter Eye defaults.
    pub fn masculine_default() -> Self {
        Self {
            eye_width: 1.0,
            eye_height: 1.0,
            canthal_tilt: 0.08,
            hood_depth: 1.05,
            crease_height: 0.86,
            iris_size: 0.96,
            iris_oval: 1.01,
            limbus_strength: 1.0,
            iris_glow: 1.05,
            pupil_shape: PupilShapeMode::Auto,
            capillaries: 0.72,
            lash_length: 0.72,
            lash_density: 0.9,
            lash_curl: 0.36,
            eyeliner_weight: 1.0,
            brow_visible: true,
            brow_strength: 0.92,
            brow_arch: -0.06,
            brow_thickness: 1.08,
            filament_length: 0.0,
            mantle_pleats: 0.0,
        }
    }

    /// Exact `3d-best-eye/` Feminine Anime-Inspired Realism defaults.
    pub fn feminine_default() -> Self {
        Self {
            eye_width: 1.0,
            eye_height: 1.0,
            canthal_tilt: 0.13,
            hood_depth: 0.14,
            crease_height: 1.15,
            iris_size: 1.0,
            iris_oval: 1.04,
            limbus_strength: 1.08,
            iris_glow: 1.08,
            pupil_shape: PupilShapeMode::Auto,
            capillaries: 0.3,
            lash_length: 1.24,
            lash_density: 1.24,
            lash_curl: 1.18,
            eyeliner_weight: 1.2,
            brow_visible: true,
            brow_strength: 0.42,
            brow_arch: 0.2,
            brow_thickness: 0.78,
            filament_length: 0.0,
            mantle_pleats: 0.0,
        }
    }

    pub fn for_anatomy(id: AnatomyId) -> Self {
        match id {
            AnatomyId::Entity => Self::entity_default(),
            AnatomyId::Masculine => Self::masculine_default(),
            AnatomyId::Feminine => Self::feminine_default(),
        }
    }

    pub fn sanitize(&mut self) {
        self.eye_width = clamp(self.eye_width, 0.76, 1.28);
        self.eye_height = clamp(self.eye_height, 0.65, 1.38);
        self.canthal_tilt = clamp(self.canthal_tilt, -0.35, 0.45);
        self.hood_depth = clamp(self.hood_depth, 0.0, 1.45);
        self.crease_height = clamp(self.crease_height, 0.4, 1.65);
        self.iris_size = clamp(self.iris_size, 0.72, 1.28);
        self.iris_oval = clamp(self.iris_oval, 0.9, 1.18);
        self.limbus_strength = clamp(self.limbus_strength, 0.2, 1.8);
        self.iris_glow = clamp(self.iris_glow, 0.0, 1.9);
        self.capillaries = clamp(self.capillaries, 0.0, 1.6);
        self.lash_length = clamp(self.lash_length, 0.0, 1.8);
        self.lash_density = clamp(self.lash_density, 0.0, 1.6);
        self.lash_curl = clamp(self.lash_curl, 0.0, 1.7);
        self.eyeliner_weight = clamp(self.eyeliner_weight, 0.0, 1.65);
        self.brow_strength = clamp(self.brow_strength, 0.0, 1.4);
        self.brow_arch = clamp(self.brow_arch, -0.35, 0.65);
        self.brow_thickness = clamp(self.brow_thickness, 0.45, 1.65);
        self.filament_length = clamp(self.filament_length, 0.2, 1.7);
        self.mantle_pleats = clamp(self.mantle_pleats, 0.15, 1.75);
    }
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AnatomyParamSet {
    pub entity: AnatomyParams,
    pub masculine: AnatomyParams,
    pub feminine: AnatomyParams,
}

impl Default for AnatomyParamSet {
    fn default() -> Self {
        Self {
            entity: AnatomyParams::entity_default(),
            masculine: AnatomyParams::masculine_default(),
            feminine: AnatomyParams::feminine_default(),
        }
    }
}

impl AnatomyParamSet {
    pub fn get(&self, id: AnatomyId) -> &AnatomyParams {
        match id {
            AnatomyId::Entity => &self.entity,
            AnatomyId::Masculine => &self.masculine,
            AnatomyId::Feminine => &self.feminine,
        }
    }

    pub fn get_mut(&mut self, id: AnatomyId) -> &mut AnatomyParams {
        match id {
            AnatomyId::Entity => &mut self.entity,
            AnatomyId::Masculine => &mut self.masculine,
            AnatomyId::Feminine => &mut self.feminine,
        }
    }
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ProfileIrisMemory {
    pub entity: IrisId,
    pub masculine: IrisId,
    pub feminine: IrisId,
}

impl Default for ProfileIrisMemory {
    fn default() -> Self {
        Self {
            entity: IrisId::Ochre,
            masculine: IrisId::Steel,
            feminine: IrisId::CeruleanAria,
        }
    }
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ProfileSkinMemory {
    pub masculine: SkinId,
    pub feminine: SkinId,
}

impl Default for ProfileSkinMemory {
    fn default() -> Self {
        Self {
            masculine: SkinId::Porcelain,
            feminine: SkinId::IvoryRose,
        }
    }
}

/// Complete serializable eye configuration shared between Rust core, WASM, UI, CLI, and external API.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct EyeConfig {
    pub anatomy: AnatomyId,
    pub anatomy_params: AnatomyParamSet,
    pub sync_anatomy_look: bool,
    pub profile_iris: ProfileIrisMemory,
    pub profile_skin: ProfileSkinMemory,

    pub emotion: EmotionId,
    pub intensity: f32,
    pub auto_return: bool,

    // New Rage slit-pupil & Love dilation & Strongly-in-Love heart-pupil controls
    pub rage_slit_enabled: bool,
    pub rage_slit_strength: f32,
    pub love_pupil_max: f32,
    pub love_pupil_intensity: f32,
    pub heart_enabled: bool,
    pub heart_size: f32,
    pub heart_color: String,
    pub heart_intensity: f32,
    pub heart_glow: f32,
    pub heart_pulse_speed: f32,
    pub heart_pulse_amp: f32,

    pub behavior: BehaviorModeId,
    pub render_mode: RenderModeId,
    pub custom_glyphs: String,
    pub custom_glyphs_auto_sort: bool,
    pub custom_glyphs_invert: bool,
    pub custom_glyphs_contours: bool,

    pub pixel_mode: PixelSubMode,
    pub pixel_smoothing: bool,
    pub pixel_dither: bool,
    pub pixel_grid: bool,

    pub color_mode: ColorModeId,
    pub cell_fill: CellFillMode,
    pub backdrop: BackdropId,
    pub custom_bg: String,

    pub iris: IrisId,
    pub organism: OrganismId,
    pub skin: SkinId,
    pub skin_hue: f32,
    pub skin_brightness: f32,
    pub skin_saturation: f32,
    pub skin_temperature: f32,
    pub lash_color: LashColorId,

    pub brightness: f32,
    pub contrast: f32,
    pub saturation: f32,
    pub reflections: f32,
    pub detail: f32,
    pub light: f32,
    pub pupil_scale: f32,

    pub speed: f32,
    pub blink_rate: f32,
    pub organicity: f32,
    pub smoothness: f32,

    pub show_filaments: bool,
    pub show_spores: bool,

    pub zoom: f32,
    pub density: f32,
}

impl Default for EyeConfig {
    fn default() -> Self {
        Self {
            anatomy: AnatomyId::Feminine,
            anatomy_params: AnatomyParamSet::default(),
            sync_anatomy_look: true,
            profile_iris: ProfileIrisMemory::default(),
            profile_skin: ProfileSkinMemory::default(),

            emotion: EmotionId::Neutral,
            intensity: 0.9,
            auto_return: false,

            rage_slit_enabled: true,
            rage_slit_strength: 1.0,
            love_pupil_max: 0.83,
            love_pupil_intensity: 1.0,
            heart_enabled: true,
            heart_size: 0.48,
            heart_color: "#ff5692".to_string(),
            heart_intensity: 0.95,
            heart_glow: 0.85,
            heart_pulse_speed: 1.25,
            heart_pulse_amp: 0.42,

            behavior: BehaviorModeId::Follow,
            render_mode: RenderModeId::Pixel,
            custom_glyphs: "@ # $ % & * + = - / \\ | ~ ^ < >".to_string(),
            custom_glyphs_auto_sort: true,
            custom_glyphs_invert: false,
            custom_glyphs_contours: true,

            pixel_mode: PixelSubMode::Halfblock,
            pixel_smoothing: true,
            pixel_dither: true,
            pixel_grid: false,

            color_mode: ColorModeId::Truecolor,
            cell_fill: CellFillMode::Veil,
            backdrop: BackdropId::Auto,
            custom_bg: "#08090e".to_string(),

            iris: IrisId::CeruleanAria,
            organism: OrganismId::Abyssal,
            skin: SkinId::IvoryRose,
            skin_hue: 0.0,
            skin_brightness: 1.0,
            skin_saturation: 1.0,
            skin_temperature: 0.0,
            lash_color: LashColorId::Obsidian,

            brightness: 1.0,
            contrast: 1.0,
            saturation: 1.0,
            reflections: 1.02,
            detail: 1.0,
            light: 0.58,
            pupil_scale: 1.0,

            speed: 1.0,
            blink_rate: 1.0,
            organicity: 0.76,
            smoothness: 1.0,

            show_filaments: true,
            show_spores: false,

            zoom: 1.0,
            density: 1.08,
        }
    }
}

impl EyeConfig {
    pub fn sanitize(&mut self) {
        self.anatomy_params.entity.sanitize();
        self.anatomy_params.masculine.sanitize();
        self.anatomy_params.feminine.sanitize();
        self.intensity = clamp(self.intensity, 0.0, 1.0);
        self.rage_slit_strength = clamp(self.rage_slit_strength, 0.0, 1.5);
        self.love_pupil_max = clamp(self.love_pupil_max, 0.52, 0.94);
        self.love_pupil_intensity = clamp(self.love_pupil_intensity, 0.0, 1.5);
        self.heart_size = clamp(self.heart_size, 0.2, 0.82);
        self.heart_intensity = clamp(self.heart_intensity, 0.0, 1.5);
        self.heart_glow = clamp(self.heart_glow, 0.0, 2.0);
        self.heart_pulse_speed = clamp(self.heart_pulse_speed, 0.0, 4.0);
        self.heart_pulse_amp = clamp(self.heart_pulse_amp, 0.0, 1.0);
        if self.custom_glyphs.chars().count() > 160 {
            self.custom_glyphs = self.custom_glyphs.chars().take(160).collect();
        }
        self.skin_hue = clamp(self.skin_hue, -180.0, 180.0);
        self.skin_brightness = clamp(self.skin_brightness, 0.2, 1.7);
        self.skin_saturation = clamp(self.skin_saturation, 0.0, 1.8);
        self.skin_temperature = clamp(self.skin_temperature, -1.0, 1.0);
        self.brightness = clamp(self.brightness, 0.55, 1.55);
        self.contrast = clamp(self.contrast, 0.6, 1.65);
        self.saturation = clamp(self.saturation, 0.0, 1.85);
        self.reflections = clamp(self.reflections, 0.0, 1.9);
        self.detail = clamp(self.detail, 0.25, 1.6);
        self.light = clamp(self.light, 0.0, 1.0);
        self.pupil_scale = clamp(self.pupil_scale, 0.4, 2.0);
        self.speed = clamp(self.speed, 0.2, 2.5);
        self.blink_rate = clamp(self.blink_rate, 0.0, 3.0);
        self.organicity = clamp(self.organicity, 0.0, 1.4);
        self.smoothness = clamp(self.smoothness, 0.25, 2.5);
        self.zoom = clamp(self.zoom, 0.6, 1.95);
        self.density = clamp(self.density, 0.55, 1.65);
    }

    pub fn active_params(&self) -> &AnatomyParams {
        self.anatomy_params.get(self.anatomy)
    }

    pub fn active_params_mut(&mut self) -> &mut AnatomyParams {
        self.anatomy_params.get_mut(self.anatomy)
    }
}

#[derive(Clone, Copy, Debug)]
pub struct EmotionProfile {
    pub aperture_open: f32,
    pub aperture_wide: f32,
    pub aperture_skew: f32,
    pub lower_lift: f32,
    pub hood_tension: f32,
    pub brow_lift: f32,
    pub brow_inner_tilt: f32,
    pub inner_lift: f32,

    pub pupil_size: f32,
    pub pupil_aspect: f32,
    pub pupil_wave: f32,
    pub pupil_pinch: f32,
    pub pupil_lobes: f32,
    pub pupil_lobe_amp: f32,
    pub pupil_skew: f32,
    pub pupil_ruff_jitter: f32,

    /// 0..1 driver for vertical feline slit pupil on ALL profiles (incl. Masculine & Feminine)
    pub rage_slit: f32,
    /// 0..1 driver for dramatic Love dilation toward `config.love_pupil_max`
    pub love_dilate: f32,
    /// 0..1 driver for true geometric heart-shaped pupil (`StronglyInLove`)
    pub heart_blend: f32,

    pub iris_twist: f32,
    pub iris_pulse_amp: f32,
    pub iris_pulse_freq: f32,
    pub iris_caustic: f32,

    pub flush_color: [f32; 3],
    pub flush_amp: f32,
    pub sclera_flush: f32,
    pub tapetum_color: [f32; 3],
    pub tapetum_amp: f32,
    pub sparkle: f32,

    pub vein_flush: f32,
    pub moisture: f32,
    pub tear_amount: f32,

    pub tremor: f32,
    pub saccade_speed: f32,
    pub blink_min: f32,
    pub blink_max: f32,
    pub blink_slow: f32,
    pub restlessness: f32,
    pub gaze_bias_y: f32,
    pub gaze_jitter: f32,
    pub cilia_flare: f32,
    pub freeze_on_enter: f32,
    pub enter_tau: f32,
    pub exit_tau: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct TearDrop {
    pub anchor_t: f32,
    pub x: f32,
    pub y_offset: f32,
    pub vy: f32,
    pub radius: f32,
    pub stretch: f32,
    pub detached: bool,
    pub cling: f32,
    pub phase: f32,
    pub alpha: f32,
    pub origin_x: f32,
    pub origin_y: f32,
}

#[derive(Clone, Debug)]
pub struct EyePose {
    pub time: f32,
    pub yaw: f32,
    pub pitch: f32,
    pub vel_yaw: f32,
    pub vel_pitch: f32,
    pub lid: f32,
    pub profile: EmotionProfile,
    pub pupil: f32,
    pub moisture: f32,
    pub tear_pool: f32,
    pub tears: Vec<TearDrop>,
    pub exposure: f32,
    pub flinch: f32,
    pub breath: f32,
    pub pulse_phase: f32,
    pub tremor_x: f32,
    pub tremor_y: f32,
    pub intensity: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct RenderView {
    pub w: f32,
    pub h: f32,
    pub cell_w: f32,
    pub cell_h: f32,
    pub zoom: f32,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CellRegion {
    Void = 0,
    Spore = 1,
    Filament = 2,
    Mantle = 3,
    MantleRidge = 4,
    Sulcus = 5,
    Lid = 6,
    LidMargin = 7,
    Cilia = 8,
    Sclera = 9,
    Vein = 10,
    Limbus = 11,
    Iris = 12,
    Collarette = 13,
    Crypt = 14,
    Fleck = 15,
    Pupil = 16,
    PupilRim = 17,
    Catchlight = 18,
    Meniscus = 19,
    Lash = 20,
    LashLine = 21,
    Brow = 22,
    Skin = 23,
    Caruncle = 24,
    Waterline = 25,
    Tear = 26,
    HeartPupil = 27,
    HeartGlow = 28,
}

impl CellRegion {
    #[inline(always)]
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Spore,
            2 => Self::Filament,
            3 => Self::Mantle,
            4 => Self::MantleRidge,
            5 => Self::Sulcus,
            6 => Self::Lid,
            7 => Self::LidMargin,
            8 => Self::Cilia,
            9 => Self::Sclera,
            10 => Self::Vein,
            11 => Self::Limbus,
            12 => Self::Iris,
            13 => Self::Collarette,
            14 => Self::Crypt,
            15 => Self::Fleck,
            16 => Self::Pupil,
            17 => Self::PupilRim,
            18 => Self::Catchlight,
            19 => Self::Meniscus,
            20 => Self::Lash,
            21 => Self::LashLine,
            22 => Self::Brow,
            23 => Self::Skin,
            24 => Self::Caruncle,
            25 => Self::Waterline,
            26 => Self::Tear,
            27 => Self::HeartPupil,
            28 => Self::HeartGlow,
            _ => Self::Void,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EyeTelemetry {
    pub anatomy: AnatomyId,
    pub emotion: EmotionId,
    pub intensity: f32,
    pub render_mode: RenderModeId,
    pub behavior: BehaviorModeId,
    pub activity: String,
    pub yaw: f32,
    pub pitch: f32,
    pub pupil_mm: f32,
    pub pupil_shape: String,
    pub lid: f32,
    pub tear_pool: f32,
    pub blink_count: u32,
    pub saccade_count: u32,
    pub fps: f32,
    pub frame_ms: f32,
    pub cols: usize,
    pub rows: usize,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandResult {
    pub ok: bool,
    pub message: String,
    pub action: Option<String>,
}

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

#[derive(Clone, Copy, Debug)]
pub struct LashColor {
    pub core: Rgb,
    pub sheen: Rgb,
}
