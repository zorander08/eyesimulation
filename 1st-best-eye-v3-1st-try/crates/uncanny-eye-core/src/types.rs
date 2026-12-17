//! Shared domain types for UNCANNY EYE.

use crate::math::Rgb;

/// Three independent anatomical eye profiles with distinct geometry & shaders.
#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum AnatomyId {
    Entity = 0,
    Masculine = 1,
    Feminine = 2,
}

impl AnatomyId {
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Masculine,
            2 => Self::Feminine,
            _ => Self::Entity,
        }
    }

    pub fn is_human(self) -> bool {
        !matches!(self, Self::Entity)
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Entity => "entity",
            Self::Masculine => "masculine",
            Self::Feminine => "feminine",
        }
    }
}

/// 12 emotional states shared across all three anatomical models.
#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum EmotionId {
    Neutral = 0,
    Shock = 1,
    Love = 2,
    StronglyInLove = 3,
    Rage = 4,
    Fear = 5,
    Focus = 6,
    Disgust = 7,
    Sadness = 8,
    Sleepy = 9,
    Hunt = 10,
    Dream = 11,
}

impl EmotionId {
    pub const ALL: [Self; 12] = [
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

    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Shock,
            2 => Self::Love,
            3 => Self::StronglyInLove,
            4 => Self::Rage,
            5 => Self::Fear,
            6 => Self::Focus,
            7 => Self::Disgust,
            8 => Self::Sadness,
            9 => Self::Sleepy,
            10 => Self::Hunt,
            11 => Self::Dream,
            _ => Self::Neutral,
        }
    }

    pub fn from_name(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "neutral" | "нейтрально" | "calm" => Some(Self::Neutral),
            "shock" | "шок" | "surprised" => Some(Self::Shock),
            "love" | "affection" | "любовь" | "привязанность" => {
                Some(Self::Love)
            }
            "strongly-in-love"
            | "strongly_in_love"
            | "inlove"
            | "infatuated"
            | "влюблённость"
            | "сильная влюблённость"
            | "heart" => Some(Self::StronglyInLove),
            "rage" | "anger" | "angry" | "ярость" | "злость" => Some(Self::Rage),
            "fear" | "страх" | "scared" => Some(Self::Fear),
            "focus" | "концентрация" => Some(Self::Focus),
            "disgust" | "отвращение" => Some(Self::Disgust),
            "sadness" | "sad" | "грусть" => Some(Self::Sadness),
            "sleepy" | "tired" | "сонливость" => Some(Self::Sleepy),
            "hunt" | "охота" => Some(Self::Hunt),
            "dream" | "sleep" | "сон" => Some(Self::Dream),
            _ => None,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BehaviorModeId {
    Follow = 0,
    Auto = 1,
    Stare = 2,
    Reading = 3,
    Scan = 4,
    Manual = 5,
}

impl BehaviorModeId {
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Auto,
            2 => Self::Stare,
            3 => Self::Reading,
            4 => Self::Scan,
            5 => Self::Manual,
            _ => Self::Follow,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RenderModeId {
    Ascii = 0,
    Dense = 1,
    Punctuation = 2,
    Extended = 3,
    Alphanumeric = 4,
    Etching = 5,
    Custom = 6,
    FullColorAscii = 7,
    Pixel = 8,
}

impl RenderModeId {
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Dense,
            2 => Self::Punctuation,
            3 => Self::Extended,
            4 => Self::Alphanumeric,
            5 => Self::Etching,
            6 => Self::Custom,
            7 => Self::FullColorAscii,
            8 => Self::Pixel,
            _ => Self::Ascii,
        }
    }

    pub fn from_name(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "ascii" | "classic" => Some(Self::Ascii),
            "dense" => Some(Self::Dense),
            "punctuation" | "punct" => Some(Self::Punctuation),
            "extended" | "unicode" => Some(Self::Extended),
            "alphanumeric" | "alpha" => Some(Self::Alphanumeric),
            "etching" | "hatch" => Some(Self::Etching),
            "custom" => Some(Self::Custom),
            "fullcolor-ascii" | "fullcolor" | "color" => Some(Self::FullColorAscii),
            "pixel" | "rgb" | "halfblock" => Some(Self::Pixel),
            _ => None,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PixelSubMode {
    Halfblock = 0,
    Hd = 1,
}

impl PixelSubMode {
    pub fn from_u8(v: u8) -> Self {
        if v == 1 {
            Self::Hd
        } else {
            Self::Halfblock
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ColorModeId {
    TrueColor = 0,
    Ansi256 = 1,
    Ansi16 = 2,
    Mono = 3,
    Amber = 4,
    ColdOrganic = 5,
    Biolum = 6,
    Thermal = 7,
    Sanguine = 8,
    Mycelium = 9,
}

impl ColorModeId {
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Ansi256,
            2 => Self::Ansi16,
            3 => Self::Mono,
            4 => Self::Amber,
            5 => Self::ColdOrganic,
            6 => Self::Biolum,
            7 => Self::Thermal,
            8 => Self::Sanguine,
            9 => Self::Mycelium,
            _ => Self::TrueColor,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CellFillMode {
    Void = 0,
    Veil = 1,
    Solid = 2,
}

impl CellFillMode {
    pub fn from_u8(v: u8) -> Self {
        match v {
            0 => Self::Void,
            2 => Self::Solid,
            _ => Self::Veil,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BackdropId {
    Auto = 0,
    Obsidian = 1,
    Carbon = 2,
    Midnight = 3,
    Espresso = 4,
    Slate = 5,
    StudioHalo = 6,
    Custom = 7,
}

impl BackdropId {
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Obsidian,
            2 => Self::Carbon,
            3 => Self::Midnight,
            4 => Self::Espresso,
            5 => Self::Slate,
            6 => Self::StudioHalo,
            7 => Self::Custom,
            _ => Self::Auto,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum IrisId {
    Ochre = 0,
    Cephalopod = 1,
    Glaucous = 2,
    Amber = 3,
    Crimson = 4,
    Violet = 5,
    Emerald = 6,
    Albino = 7,
    Sapphire = 8,
    Steel = 9,
    AmethystRose = 10,
    Honey = 11,
    CelestialJade = 12,
    ObsidianSilver = 13,
    RoseQuartz = 14,
}

impl IrisId {
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Cephalopod,
            2 => Self::Glaucous,
            3 => Self::Amber,
            4 => Self::Crimson,
            5 => Self::Violet,
            6 => Self::Emerald,
            7 => Self::Albino,
            8 => Self::Sapphire,
            9 => Self::Steel,
            10 => Self::AmethystRose,
            11 => Self::Honey,
            12 => Self::CelestialJade,
            13 => Self::ObsidianSilver,
            14 => Self::RoseQuartz,
            _ => Self::Ochre,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OrganismId {
    Abyssal = 0,
    Chitin = 1,
    Opal = 2,
    Lichen = 3,
    Obsidian = 4,
    Sanguine = 5,
}

impl OrganismId {
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Chitin,
            2 => Self::Opal,
            3 => Self::Lichen,
            4 => Self::Obsidian,
            5 => Self::Sanguine,
            _ => Self::Abyssal,
        }
    }
}

/// Built-in skin presets covering pure porcelain white through deep obsidian black.
#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SkinId {
    PorcelainWhite = 0,
    VeryFair = 1,
    Fair = 2,
    Medium = 3,
    Olive = 4,
    Dark = 5,
    VeryDark = 6,
    DeepBlack = 7,
    Moonlight = 8,
    Custom = 9,
}

impl SkinId {
    pub fn from_u8(v: u8) -> Self {
        match v {
            0 => Self::PorcelainWhite,
            1 => Self::VeryFair,
            2 => Self::Fair,
            3 => Self::Medium,
            4 => Self::Olive,
            5 => Self::Dark,
            6 => Self::VeryDark,
            7 => Self::DeepBlack,
            8 => Self::Moonlight,
            9 => Self::Custom,
            _ => Self::Fair,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LashColorId {
    Obsidian = 0,
    Espresso = 1,
    Ash = 2,
    Indigo = 3,
    Auburn = 4,
    Frost = 5,
}

impl LashColorId {
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Espresso,
            2 => Self::Ash,
            3 => Self::Indigo,
            4 => Self::Auburn,
            5 => Self::Frost,
            _ => Self::Obsidian,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PupilShapeMode {
    Auto = 0,
    Round = 1,
    Ovoid = 2,
    Slit = 3,
    WBar = 4,
    Diamond = 5,
    Heart = 6,
}

impl PupilShapeMode {
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Round,
            2 => Self::Ovoid,
            3 => Self::Slit,
            4 => Self::WBar,
            5 => Self::Diamond,
            6 => Self::Heart,
            _ => Self::Auto,
        }
    }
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
    Caruncle = 21,
    Waterline = 22,
    Tear = 23,
    Brow = 24,
    HeartPupil = 25,
    HeartRim = 26,
}

#[derive(Clone, Copy, Debug)]
pub struct AnatomyParams {
    pub eye_width: f32,
    pub eye_openness: f32,
    pub canthal_tilt: f32,
    pub upper_arch: f32,
    pub lower_curve: f32,
    pub crease_height: f32,
    pub hooding: f32,
    pub iris_size: f32,
    pub iris_oval: f32,
    pub limbal_strength: f32,
    pub iris_glow: f32,
    pub pupil_shape: PupilShapeMode,
    pub vein_amount: f32,
    pub lash_length: f32,
    pub lash_density: f32,
    pub lash_curl: f32,
    pub lower_lashes: f32,
    pub lash_line: f32,
    pub wing_length: f32,
    pub filament_length: f32,
    pub mantle_pleats: f32,
    /// Optional subtle sculpted orbital brow (enabled by default on Feminine from second-best-eye).
    pub brow_visible: bool,
    pub brow_arch: f32,
    pub brow_thickness: f32,
}

/// User-controlled skin tone customization (preset or custom RGB + fine-tuning sliders).
#[derive(Clone, Copy, Debug)]
pub struct SkinSettings {
    pub preset: SkinId,
    /// Custom base RGB (0..255) used when `preset == SkinId::Custom`.
    pub custom_rgb: Rgb,
    /// Additive lightness shift (`-0.5..=0.5`, 0 = neutral).
    pub brightness: f32,
    /// Saturation multiplier (`0.0..=1.8`, 1 = neutral).
    pub saturation: f32,
    /// Temperature shift (`-1.0` cool porcelain/slate .. `+1.0` warm golden/peach).
    pub warmth: f32,
}

impl Default for SkinSettings {
    fn default() -> Self {
        Self {
            preset: SkinId::Fair,
            custom_rgb: [224, 192, 172].map(|v| v as f32),
            brightness: 0.0,
            saturation: 1.0,
            warmth: 0.0,
        }
    }
}

/// Settings for the new `Strongly in Love` heart-shaped pupil geometry.
#[derive(Clone, Copy, Debug)]
pub struct HeartPupilSettings {
    /// Master toggle allowing heart-shaped pupil when `StronglyInLove` is active.
    pub enabled: bool,
    /// Heart radius fraction relative to iris (`0.22..=0.72`).
    pub size: f32,
    /// Overall morph / visual intensity (`0.0..=1.5`).
    pub intensity: f32,
    /// Core accent RGB tint (0..255).
    pub color: Rgb,
    /// Soft glowing halo / inner rim radiance (`0.0..=1.8`).
    pub glow: f32,
    /// Heartbeat pulse speed in Hz (`0.0..=3.5`).
    pub pulse_speed: f32,
    /// Heartbeat pulse amplitude (`0.0..=0.22`).
    pub pulse_amount: f32,
}

impl Default for HeartPupilSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            size: 0.48,
            intensity: 1.0,
            color: [255.0, 96.0, 158.0],
            glow: 0.85,
            pulse_speed: 1.25,
            pulse_amount: 0.075,
        }
    }
}

/// Settings for enhanced `Love / Affection` pupil dilation and `Rage` vertical slit.
#[derive(Clone, Copy, Debug)]
pub struct PupilEmotionSettings {
    /// Maximum pupil radius fraction during full-intensity `Love` (`0.60..=0.92`).
    pub love_max_dilation: f32,
    /// Effect intensity multiplier for `Love` dilation & warm sparkle (`0.0..=1.5`).
    pub love_intensity: f32,
    /// Enable continuous vertical cat-slit constriction during `Rage` on human anatomies.
    pub rage_slit_enabled: bool,
}

impl Default for PupilEmotionSettings {
    fn default() -> Self {
        Self {
            love_max_dilation: 0.87,
            love_intensity: 1.0,
            rage_slit_enabled: true,
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct EmotionProfile {
    pub aperture_open: f32,
    pub aperture_wide: f32,
    pub aperture_skew: f32,
    pub brow_slant: f32,
    pub lower_lift: f32,
    pub hood_tension: f32,

    pub pupil_size: f32,
    pub human_pupil_size: f32,
    pub pupil_aspect: f32,
    pub pupil_wave: f32,
    pub pupil_pinch: f32,
    pub pupil_lobes: f32,
    pub pupil_lobe_amp: f32,
    pub pupil_skew: f32,
    pub pupil_ruff_jitter: f32,

    /// Continuous morph weight into vertical slit for human profiles (`0..1`, driven by `Rage`).
    pub rage_slit: f32,
    /// Continuous morph weight into dramatic `Love` dilation (`0..1`).
    pub love_dilate: f32,
    /// Continuous morph weight into geometric heart pupil (`0..1`, driven by `StronglyInLove`).
    pub heart_morph: f32,

    pub iris_twist: f32,
    pub iris_pulse_amp: f32,
    pub iris_pulse_freq: f32,
    pub iris_caustic: f32,

    pub flush_color: Rgb,
    pub flush_amp: f32,
    pub sclera_flush: f32,
    pub warm_glow: f32,
    pub sparkle: f32,
    pub tapetum_color: Rgb,
    pub tapetum_amp: f32,

    pub vein_flush: f32,
    pub moisture: f32,
    pub tear_rate: f32,

    pub tremor: f32,
    pub saccade_speed: f32,
    pub blink_min: f32,
    pub blink_max: f32,
    pub blink_slow: f32,
    pub restlessness: f32,
    pub gaze_bias_y: f32,
    pub gaze_bias_x: f32,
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
    pub drop_y: f32,
    pub vy: f32,
    pub radius: f32,
    pub detached: bool,
    pub cling: f32,
    pub phase: f32,
    pub alpha: f32,
    pub origin_x: f32,
    pub origin_y: f32,
    pub trail_alpha: f32,
}

#[derive(Clone, Debug)]
pub struct EyeConfig {
    pub anatomy: AnatomyId,
    pub anatomy_params: [AnatomyParams; 3],
    pub emotion: EmotionId,
    pub intensity: f32,
    pub auto_return: bool,
    pub behavior: BehaviorModeId,

    pub render_mode: RenderModeId,
    pub custom_glyphs_invert: bool,
    pub custom_glyphs_contours: bool,

    pub pixel_mode: PixelSubMode,
    pub pixel_smoothing: bool,
    pub pixel_dither: bool,
    pub pixel_grid: bool,

    pub color_mode: ColorModeId,
    pub cell_fill: CellFillMode,
    pub backdrop: BackdropId,
    pub custom_bg: Rgb,

    pub iris: IrisId,
    pub organism: OrganismId,
    pub skin: SkinSettings,
    pub lash_color: LashColorId,

    pub heart: HeartPupilSettings,
    pub pupil_emotions: PupilEmotionSettings,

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

impl EyeConfig {
    #[inline]
    pub fn active_params(&self) -> &AnatomyParams {
        &self.anatomy_params[self.anatomy as usize]
    }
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
    pub tears: [Option<TearDrop>; 3],
    pub exposure: f32,
    pub flinch: f32,
    pub breath: f32,
    pub pulse_phase: f32,
    pub heart_pulse: f32,
    pub tremor_x: f32,
    pub tremor_y: f32,
    pub intensity: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct RenderView {
    pub width: f32,
    pub height: f32,
    pub cell_w: f32,
    pub cell_h: f32,
    pub zoom: f32,
}

/// Activity status tag mapped to localized Russian strings in the UI / CLI.
#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ActivityCode {
    Waking = 0,
    FollowingCursor = 1,
    CalmlyObserving = 2,
    Autonomous = 3,
    Staring = 4,
    Reading = 5,
    Scanning = 6,
    ManualHold = 7,
    FrozenShock = 8,
    IntenseRage = 9,
    Hunting = 10,
    LookingAway = 11,
    SoftLove = 12,
    Enamored = 13,
    DowncastSad = 14,
    DartingFear = 15,
    Focused = 16,
    Drowsy = 17,
    Dreaming = 18,
    RemBurst = 19,
    LookingAtPoint = 20,
}

impl ActivityCode {
    pub fn label_ru(self) -> &'static str {
        match self {
            Self::Waking => "пробуждается",
            Self::FollowingCursor => "следит за курсором",
            Self::CalmlyObserving => "спокойно наблюдает",
            Self::Autonomous => "автономное наблюдение",
            Self::Staring => "смотрит прямо на вас",
            Self::Reading => "читает невидимые строки",
            Self::Scanning => "сканирует пространство",
            Self::ManualHold => "удерживает направление",
            Self::FrozenShock => "замер в шоке",
            Self::IntenseRage => "напряжённый взгляд",
            Self::Hunting => "удерживает цель",
            Self::LookingAway => "отводит взгляд",
            Self::SoftLove => "тепло смотрит на вас",
            Self::Enamored => "влюблённо сияет",
            Self::DowncastSad => "тихо опустил взгляд",
            Self::DartingFear => "тревожно озирается",
            Self::Focused => "сфокусирован",
            Self::Drowsy => "тяжело дремлет",
            Self::Dreaming => "погружён в сон",
            Self::RemBurst => "фаза REM-сна",
            Self::LookingAtPoint => "смотрит в заданную точку",
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PupilShapeKind {
    Round = 0,
    Ovoid = 1,
    Slit = 2,
    WBar = 3,
    Diamond = 4,
    Heart = 5,
    Dilated = 6,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Telemetry {
    pub anatomy: u8,
    pub emotion: u8,
    pub intensity: f32,
    pub activity: u8,
    pub reading_line: u8,
    pub yaw: f32,
    pub pitch: f32,
    pub pupil_mm: f32,
    pub pupil_shape_kind: u8,
    pub lid: f32,
    pub tear_pool: f32,
    pub blink_count: u32,
    pub saccade_count: u32,
    pub heart_morph: f32,
    pub rage_slit: f32,
    pub cols: u32,
    pub rows: u32,
}
