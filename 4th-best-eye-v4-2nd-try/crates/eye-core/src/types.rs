//! Core domain types shared across simulation, WASM bridge, and CLI.

pub type Rgb = [f32; 3];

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

    pub fn from_str_id(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "entity" | "org" | "organism" | "1" => Some(Self::Entity),
            "masculine" | "masc" | "male" | "hunter" | "2" => Some(Self::Masculine),
            "feminine" | "fem" | "female" | "anime" | "3" => Some(Self::Feminine),
            _ => None,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Entity => "entity",
            Self::Masculine => "masculine",
            Self::Feminine => "feminine",
        }
    }

    pub fn index(self) -> usize {
        self as usize
    }

    pub fn is_human(self) -> bool {
        !matches!(self, Self::Entity)
    }
}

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
    pub const COUNT: usize = 12;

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

    pub fn from_u8(v: u8) -> Self {
        match v {
            0 => Self::Neutral,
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

    pub fn from_str_id(s: &str) -> Option<Self> {
        match s
            .trim()
            .to_ascii_lowercase()
            .replace([' ', '_'], "-")
            .as_str()
        {
            "neutral" | "calm" => Some(Self::Neutral),
            "shock" | "surprise" => Some(Self::Shock),
            "love" | "affection" => Some(Self::Love),
            "strongly-in-love" | "strong-love" | "in-love" | "adore" | "heart" | "heart-eyes" => {
                Some(Self::StronglyInLove)
            }
            "rage" | "anger" | "angry" | "fury" => Some(Self::Rage),
            "fear" | "afraid" | "scared" => Some(Self::Fear),
            "focus" | "focused" => Some(Self::Focus),
            "disgust" | "repulsion" => Some(Self::Disgust),
            "sadness" | "sad" | "cry" => Some(Self::Sadness),
            "sleepy" | "tired" | "drowsy" => Some(Self::Sleepy),
            "hunt" | "predator" | "stalk" => Some(Self::Hunt),
            "dream" | "sleep" | "rem" => Some(Self::Dream),
            _ => None,
        }
    }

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
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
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
            0 => Self::Follow,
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
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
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
            0 => Self::Ascii,
            1 => Self::Dense,
            2 => Self::Punctuation,
            3 => Self::Extended,
            4 => Self::Alphanumeric,
            5 => Self::Etching,
            6 => Self::Custom,
            7 => Self::FullColorAscii,
            8 => Self::Pixel,
            _ => Self::Pixel,
        }
    }

    pub fn from_str_id(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "ascii" | "classic" => Some(Self::Ascii),
            "dense" => Some(Self::Dense),
            "punctuation" | "punct" => Some(Self::Punctuation),
            "extended" | "unicode" | "symbolic" => Some(Self::Extended),
            "alphanumeric" | "alpha" => Some(Self::Alphanumeric),
            "etching" | "hatch" => Some(Self::Etching),
            "custom" => Some(Self::Custom),
            "fullcolor-ascii" | "fullcolor" | "ansi" => Some(Self::FullColorAscii),
            "pixel" | "rgb" | "halfblock" => Some(Self::Pixel),
            _ => None,
        }
    }

    pub fn is_pixel(self) -> bool {
        matches!(self, Self::Pixel)
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum PixelSubMode {
    HalfBlock = 0,
    Hd = 1,
}

impl PixelSubMode {
    pub fn from_u8(v: u8) -> Self {
        if v == 1 {
            Self::Hd
        } else {
            Self::HalfBlock
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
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
            0 => Self::TrueColor,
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

    pub fn from_str_id(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "truecolor" | "24bit" | "rgb" => Some(Self::TrueColor),
            "ansi256" | "256" => Some(Self::Ansi256),
            "ansi16" | "16" => Some(Self::Ansi16),
            "mono" | "monochrome" => Some(Self::Mono),
            "amber" => Some(Self::Amber),
            "cold-organic" | "cold" => Some(Self::ColdOrganic),
            "biolum" | "bioluminescent" => Some(Self::Biolum),
            "thermal" => Some(Self::Thermal),
            "sanguine" => Some(Self::Sanguine),
            "mycelium" => Some(Self::Mycelium),
            _ => None,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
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

    pub fn from_str_id(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "void" => Some(Self::Void),
            "veil" => Some(Self::Veil),
            "solid" => Some(Self::Solid),
            _ => None,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum PupilShapeMode {
    Auto = 0,
    Round = 1,
    Slit = 2,
    WBar = 3,
    Diamond = 4,
    Heart = 5,
}

impl PupilShapeMode {
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Round,
            2 => Self::Slit,
            3 => Self::WBar,
            4 => Self::Diamond,
            5 => Self::Heart,
            _ => Self::Auto,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum CellRegion {
    Void = 0,
    Spore = 1,
    Filament = 2,
    Cilia = 3,
    Mantle = 4,
    MantleRidge = 5,
    Sulcus = 6,
    Lid = 7,
    LidMargin = 8,
    Skin = 9,
    SkinCrease = 10,
    Brow = 11,
    LashLine = 12,
    Lash = 13,
    Waterline = 14,
    Caruncle = 15,
    Sclera = 16,
    Vein = 17,
    Limbus = 18,
    Iris = 19,
    Collarette = 20,
    Crypt = 21,
    Fleck = 22,
    PupilRim = 23,
    Pupil = 24,
    HeartPupil = 25,
    Meniscus = 26,
    Catchlight = 27,
    Tear = 28,
    TearTrail = 29,
}

impl CellRegion {
    pub fn from_u8(v: u8) -> Self {
        if v <= Self::TearTrail as u8 {
            // Safe because CellRegion is repr(u8) contiguous 0..=29.
            unsafe { core::mem::transmute::<u8, CellRegion>(v) }
        } else {
            Self::Void
        }
    }
}

/// Unified per-profile geometry parameters covering Entity, Masculine (v2), and Feminine (v3).
#[derive(Clone, Copy, Debug)]
pub struct AnatomyParams {
    pub eye_width: f32,
    pub eye_height: f32,
    pub canthal_tilt: f32,
    pub hood_depth: f32,
    pub crease_height: f32,
    pub iris_size: f32,
    pub iris_oval: f32,
    pub iris_glow: f32,
    pub limbus_strength: f32,
    pub lash_length: f32,
    pub lash_density: f32,
    pub lash_curl: f32,
    pub eyeliner_weight: f32,
    pub brow_visible: bool,
    pub brow_strength: f32,
    pub brow_arch: f32,
    pub brow_thickness: f32,
    pub capillaries: f32,
    pub pupil_mode: PupilShapeMode,
}

impl AnatomyParams {
    pub const fn entity_default() -> Self {
        Self {
            eye_width: 1.0,
            eye_height: 1.0,
            canthal_tilt: 0.0,
            hood_depth: 1.0,
            crease_height: 1.0,
            iris_size: 1.0,
            iris_oval: 1.0,
            iris_glow: 1.0,
            limbus_strength: 1.0,
            lash_length: 1.0,
            lash_density: 1.0,
            lash_curl: 0.0,
            eyeliner_weight: 0.0,
            brow_visible: false,
            brow_strength: 0.0,
            brow_arch: 0.0,
            brow_thickness: 1.0,
            capillaries: 1.0,
            pupil_mode: PupilShapeMode::Auto,
        }
    }

    /// Exact defaults from second-best-eye (v2) Masculine Hunter Eye.
    pub const fn masculine_default() -> Self {
        Self {
            eye_width: 1.0,
            eye_height: 1.0,
            canthal_tilt: 0.08,
            hood_depth: 1.05,
            crease_height: 0.86,
            iris_size: 0.96,
            iris_oval: 1.01,
            iris_glow: 1.05,
            limbus_strength: 1.0,
            lash_length: 0.72,
            lash_density: 0.90,
            lash_curl: 0.40,
            eyeliner_weight: 1.0,
            brow_visible: true,
            brow_strength: 0.92,
            brow_arch: -0.06,
            brow_thickness: 1.08,
            capillaries: 0.65,
            pupil_mode: PupilShapeMode::Auto,
        }
    }

    /// Exact defaults from 3d-best-eye (v3) Feminine Anime-Inspired Realism.
    pub const fn feminine_default() -> Self {
        Self {
            eye_width: 1.0,
            eye_height: 1.0,
            canthal_tilt: 0.13,
            hood_depth: 0.14,
            crease_height: 1.15,
            iris_size: 1.0,
            iris_oval: 1.04,
            iris_glow: 1.08,
            limbus_strength: 1.08,
            lash_length: 1.24,
            lash_density: 1.24,
            lash_curl: 1.18,
            eyeliner_weight: 1.20,
            brow_visible: true,
            brow_strength: 0.42,
            brow_arch: 0.15,
            brow_thickness: 0.78,
            capillaries: 0.30,
            pupil_mode: PupilShapeMode::Auto,
        }
    }

    pub const fn defaults() -> [Self; 3] {
        [
            Self::entity_default(),
            Self::masculine_default(),
            Self::feminine_default(),
        ]
    }
}

/// Real-time skin tone grading applied strictly to periocular skin & lids (never sclera/iris/pupil).
#[derive(Clone, Copy, Debug)]
pub struct SkinAdjust {
    /// Hue shift in degrees (-60..=60).
    pub hue: f32,
    /// Brightness multiplier (0.25..=1.75).
    pub brightness: f32,
    /// Saturation multiplier (0.0..=1.9).
    pub saturation: f32,
    /// Temperature shift (-1.0 cool .. +1.0 warm).
    pub temperature: f32,
}

impl Default for SkinAdjust {
    fn default() -> Self {
        Self {
            hue: 0.0,
            brightness: 1.0,
            saturation: 1.0,
            temperature: 0.0,
        }
    }
}

/// Emotional pupil morphing & Strongly in Love heart pupil settings.
#[derive(Clone, Copy, Debug)]
pub struct PupilReactionConfig {
    /// Strength of vertical feline slit constriction during Rage (0..=1).
    pub rage_slit_strength: f32,
    /// Maximum pupil dilation radius fraction during Love / Affection (0.55..=0.95).
    pub love_dilation_max: f32,
    /// Intensity multiplier for Love / Affection dilation (0..=1).
    pub love_dilation_intensity: f32,
    /// Enable geometric heart-shaped pupil during Strongly in Love.
    pub heart_enabled: bool,
    /// Base heart pupil size relative to iris radius (0.20..=0.82).
    pub heart_size: f32,
    /// Heart pupil RGB color (0..=255).
    pub heart_color: Rgb,
    /// Heart fill luminance/color intensity (0.1..=1.5).
    pub heart_intensity: f32,
    /// Soft glowing aura strength around/inside heart (0.0..=1.8).
    pub heart_glow: f32,
    /// Heart pulse frequency in Hz (0.0..=5.0).
    pub heart_pulse_speed: f32,
    /// Heart pulse scale/glow amplitude (0.0..=0.45).
    pub heart_pulse_amount: f32,
}

impl Default for PupilReactionConfig {
    fn default() -> Self {
        Self {
            rage_slit_strength: 1.0,
            love_dilation_max: 0.88,
            love_dilation_intensity: 1.0,
            heart_enabled: true,
            heart_size: 0.50,
            heart_color: [255.0, 77.0, 145.0],
            heart_intensity: 1.0,
            heart_glow: 0.95,
            heart_pulse_speed: 1.45,
            heart_pulse_amount: 0.14,
        }
    }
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
    pub pixel_mode: PixelSubMode,
    pub pixel_smoothing: bool,
    pub pixel_dither: bool,
    pub color_mode: ColorModeId,
    pub cell_fill: CellFillMode,
    pub backdrop_id: u8,

    pub iris_id: u8,
    pub organism_id: u8,
    pub skin_id: u8,
    pub lash_color_id: u8,
    pub skin_adjust: SkinAdjust,
    pub pupil_reactions: PupilReactionConfig,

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

    pub custom_glyphs_auto_sort: bool,
    pub custom_glyphs_invert: bool,
    pub custom_glyphs_contours: bool,
}

impl Default for EyeConfig {
    fn default() -> Self {
        Self {
            anatomy: AnatomyId::Feminine,
            anatomy_params: AnatomyParams::defaults(),
            emotion: EmotionId::Neutral,
            intensity: 0.9,
            auto_return: false,
            behavior: BehaviorModeId::Follow,

            render_mode: RenderModeId::Pixel,
            pixel_mode: PixelSubMode::HalfBlock,
            pixel_smoothing: true,
            pixel_dither: false,
            color_mode: ColorModeId::TrueColor,
            cell_fill: CellFillMode::Veil,
            backdrop_id: 0,

            iris_id: 0,       // cerulean-aria
            organism_id: 0,   // abyssal
            skin_id: 2,       // ivory-rose
            lash_color_id: 0, // obsidian
            skin_adjust: SkinAdjust::default(),
            pupil_reactions: PupilReactionConfig::default(),

            brightness: 1.0,
            contrast: 1.0,
            saturation: 1.0,
            reflections: 1.05,
            detail: 1.0,
            light: 0.60,
            pupil_scale: 1.0,

            speed: 1.0,
            blink_rate: 1.0,
            organicity: 0.75,
            smoothness: 1.0,

            show_filaments: true,
            show_spores: false,
            zoom: 1.0,

            custom_glyphs_auto_sort: true,
            custom_glyphs_invert: false,
            custom_glyphs_contours: true,
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct EmotionProfile {
    pub aperture_open: f32,
    pub aperture_wide: f32,
    pub aperture_skew: f32,
    pub brow_lift: f32,
    pub brow_inner_tilt: f32,
    pub inner_lift: f32,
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

    /// Smoothly blended 0..1 emotional weights for dedicated geometric pupil reactions.
    pub rage_weight: f32,
    pub love_weight: f32,
    pub heart_weight: f32,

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
    pub x_offset: f32,
    pub y_offset: f32,
    pub vy: f32,
    pub radius: f32,
    pub swell: f32,
    pub detached: bool,
    pub phase: f32,
    pub alpha: f32,
}

pub const MAX_TEARS: usize = 3;

#[derive(Clone, Copy, Debug)]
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
    pub tear_count: usize,
    pub tears: [TearDrop; MAX_TEARS],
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
