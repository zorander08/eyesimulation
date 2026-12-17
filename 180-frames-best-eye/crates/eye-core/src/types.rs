pub type Rgb = [f32; 3];
pub type RgbU8 = [u8; 3];

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum AnatomyId {
    Entity = 0,
    Masculine = 1,
    Feminine = 2,
}

impl AnatomyId {
    pub fn from_u32(v: u32) -> Self {
        match v {
            1 => Self::Masculine,
            2 => Self::Feminine,
            _ => Self::Entity,
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "entity" | "organism" => Some(Self::Entity),
            "masculine" | "masc" | "male" | "hunter" => Some(Self::Masculine),
            "feminine" | "fem" | "female" | "anime" => Some(Self::Feminine),
            _ => None,
        }
    }

    #[inline(always)]
    pub fn is_human(self) -> bool {
        self != Self::Entity
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum PupilShapeId {
    /// Entity: full organic morphing; Human: crisp round normally, sleek feline slit in rage/hunt!
    Auto = 0,
    /// Strictly round pupil (still reacts in size to emotions & light)
    Round = 1,
    /// Gentle anime-style vertical ovoid tightening during rage/hunt
    Expressive = 2,
    Ovoid = 3,
    Slit = 4,
    Diamond = 5,
    WBar = 6,
}

impl PupilShapeId {
    pub fn from_u32(v: u32) -> Self {
        match v {
            1 => Self::Round,
            2 => Self::Expressive,
            3 => Self::Ovoid,
            4 => Self::Slit,
            5 => Self::Diamond,
            6 => Self::WBar,
            _ => Self::Auto,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum EmotionId {
    Neutral = 0,
    Shock = 1,
    Love = 2,
    Rage = 3,
    Fear = 4,
    Focus = 5,
    Disgust = 6,
    Sadness = 7,
    Sleepy = 8,
    Hunt = 9,
    Dream = 10,
}

impl EmotionId {
    pub const COUNT: usize = 11;

    pub fn from_u32(v: u32) -> Self {
        match v {
            1 => Self::Shock,
            2 => Self::Love,
            3 => Self::Rage,
            4 => Self::Fear,
            5 => Self::Focus,
            6 => Self::Disgust,
            7 => Self::Sadness,
            8 => Self::Sleepy,
            9 => Self::Hunt,
            10 => Self::Dream,
            _ => Self::Neutral,
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "neutral" | "calm" => Some(Self::Neutral),
            "shock" => Some(Self::Shock),
            "love" | "affection" => Some(Self::Love),
            "rage" | "anger" => Some(Self::Rage),
            "fear" | "afraid" => Some(Self::Fear),
            "focus" => Some(Self::Focus),
            "disgust" => Some(Self::Disgust),
            "sadness" | "sad" => Some(Self::Sadness),
            "sleepy" | "tired" => Some(Self::Sleepy),
            "hunt" | "predator" => Some(Self::Hunt),
            "dream" | "sleep" | "rem" => Some(Self::Dream),
            _ => None,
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
    pub fn from_u32(v: u32) -> Self {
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
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum RenderStyleId {
    Ascii = 0,
    Dense = 1,
    Punctuation = 2,
    Extended = 3,
    Alphanumeric = 4,
    Etching = 5,
    Custom = 6,
    FullcolorAscii = 7,
    Pixel = 8,
}

impl RenderStyleId {
    pub fn from_u32(v: u32) -> Self {
        match v {
            1 => Self::Dense,
            2 => Self::Punctuation,
            3 => Self::Extended,
            4 => Self::Alphanumeric,
            5 => Self::Etching,
            6 => Self::Custom,
            7 => Self::FullcolorAscii,
            8 => Self::Pixel,
            _ => Self::Ascii,
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "ascii" | "classic" => Some(Self::Ascii),
            "dense" => Some(Self::Dense),
            "punctuation" | "punct" | "symbolic" => Some(Self::Punctuation),
            "extended" | "unicode" | "geometric" | "hybrid" => Some(Self::Extended),
            "alphanumeric" | "alnum" => Some(Self::Alphanumeric),
            "etching" | "hatch" | "hatching" => Some(Self::Etching),
            "custom" => Some(Self::Custom),
            "fullcolor-ascii" | "fullcolor" | "color-ascii" => Some(Self::FullcolorAscii),
            "pixel" | "rgb" | "halfblock" => Some(Self::Pixel),
            _ => None,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum PixelSubMode {
    Halfblock = 0,
    Hd = 1,
}

impl PixelSubMode {
    pub fn from_u32(v: u32) -> Self {
        match v {
            1 => Self::Hd,
            _ => Self::Halfblock,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum ColorModeId {
    Truecolor = 0,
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
    pub fn from_u32(v: u32) -> Self {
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
            _ => Self::Truecolor,
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "truecolor" | "true" | "24bit" => Some(Self::Truecolor),
            "ansi256" | "256" => Some(Self::Ansi256),
            "ansi16" | "16" => Some(Self::Ansi16),
            "mono" | "monochrome" => Some(Self::Mono),
            "amber" => Some(Self::Amber),
            "cold-organic" | "cold" => Some(Self::ColdOrganic),
            "biolum" | "bioluminescent" => Some(Self::Biolum),
            "thermal" | "ir" => Some(Self::Thermal),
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
    pub fn from_u32(v: u32) -> Self {
        match v {
            0 => Self::Void,
            2 => Self::Solid,
            _ => Self::Veil,
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "void" => Some(Self::Void),
            "veil" => Some(Self::Veil),
            "solid" => Some(Self::Solid),
            _ => None,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum BackgroundModeId {
    Theme = 0,
    Void = 1,
    Obsidian = 2,
    Slate = 3,
    Midnight = 4,
    Warm = 5,
    StudioHalo = 6,
    Custom = 7,
}

impl BackgroundModeId {
    pub fn from_u32(v: u32) -> Self {
        match v {
            1 => Self::Void,
            2 => Self::Obsidian,
            3 => Self::Slate,
            4 => Self::Midnight,
            5 => Self::Warm,
            6 => Self::StudioHalo,
            7 => Self::Custom,
            _ => Self::Theme,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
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
    Skin = 20,
    Lash = 21,
    Brow = 22,
    Caruncle = 23,
    Tear = 24,
}

#[derive(Clone, Copy, Debug)]
pub struct AnatomyParams {
    pub eye_width: f32,
    pub eye_height: f32,
    pub canthal_tilt: f32,
    pub hood_depth: f32,
    pub crease_height: f32,
    pub iris_size: f32,
    pub iris_oval: f32,
    pub lash_length: f32,
    pub lash_density: f32,
    pub brow_visible: bool,
    pub brow_arch: f32,
    pub brow_thickness: f32,
    pub pupil_shape: PupilShapeId,
    pub iris_glow: f32,
    // Merged extras from best-eye
    pub limbal_strength: f32,
    pub vein_amount: f32,
    pub lash_line: f32,
    pub lower_lashes: f32,
    pub wing_length: f32,
    pub filament_length: f32,
    pub mantle_pleats: f32,
}

impl AnatomyParams {
    pub fn defaults_for(anatomy: AnatomyId) -> Self {
        match anatomy {
            AnatomyId::Entity => Self {
                eye_width: 1.0,
                eye_height: 1.0,
                canthal_tilt: 0.0,
                hood_depth: 1.0,
                crease_height: 1.0,
                iris_size: 1.0,
                iris_oval: 1.0,
                lash_length: 1.0,
                lash_density: 1.0,
                brow_visible: false,
                brow_arch: 0.0,
                brow_thickness: 1.0,
                pupil_shape: PupilShapeId::Auto,
                iris_glow: 1.0,
                limbal_strength: 1.0,
                vein_amount: 1.0,
                lash_line: 1.0,
                lower_lashes: 0.0,
                wing_length: 0.0,
                filament_length: 1.0,
                mantle_pleats: 1.0,
            },
            AnatomyId::Masculine => Self {
                eye_width: 1.0,
                eye_height: 1.0,
                canthal_tilt: 0.08,
                hood_depth: 1.05,
                crease_height: 0.86,
                iris_size: 0.96,
                iris_oval: 1.01,
                lash_length: 0.72,
                lash_density: 0.90,
                brow_visible: true,
                brow_arch: -0.06,
                brow_thickness: 1.08,
                pupil_shape: PupilShapeId::Auto,
                iris_glow: 1.05,
                limbal_strength: 1.05,
                vein_amount: 1.0,
                lash_line: 1.0,
                lower_lashes: 0.85,
                wing_length: 1.0,
                filament_length: 0.0,
                mantle_pleats: 0.0,
            },
            AnatomyId::Feminine => Self {
                eye_width: 1.0,
                eye_height: 1.0,
                canthal_tilt: 0.04,
                hood_depth: 0.62,
                crease_height: 1.12,
                iris_size: 1.04,
                iris_oval: 1.08,
                lash_length: 1.15,
                lash_density: 1.12,
                brow_visible: true,
                brow_arch: 0.28,
                brow_thickness: 0.78,
                pupil_shape: PupilShapeId::Auto,
                iris_glow: 1.25,
                limbal_strength: 1.0,
                vein_amount: 1.0,
                lash_line: 1.0,
                lower_lashes: 1.0,
                wing_length: 1.0,
                filament_length: 0.0,
                mantle_pleats: 0.0,
            },
        }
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

    pub pupil_size: f32,
    pub pupil_aspect: f32,
    pub pupil_wave: f32,
    pub pupil_pinch: f32,
    pub pupil_lobes: f32,
    pub pupil_lobe_amp: f32,
    pub pupil_skew: f32,
    pub pupil_ruff_jitter: f32,

    pub iris_twist: f32,
    pub iris_pulse_amp: f32,
    pub iris_pulse_freq: f32,
    pub iris_caustic: f32,

    pub flush_color: Rgb,
    pub flush_amp: f32,
    pub sclera_flush: f32,
    pub tapetum_color: Rgb,
    pub tapetum_amp: f32,
    pub sparkle: f32,

    pub vein_flush: f32,
    pub moisture: f32,
    pub tear_amount: f32,

    pub tremor: f32,
    pub saccade_speed: f32,
    pub blink_interval: [f32; 2],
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
pub struct EyeConfig {
    pub anatomy: AnatomyId,
    pub anatomy_params: [AnatomyParams; 3],
    pub emotion: EmotionId,
    pub intensity: f32,
    pub auto_return: bool,
    pub behavior: BehaviorModeId,
    pub autonomous: bool,

    pub render_style: RenderStyleId,
    pub custom_glyph_invert: bool,
    pub custom_glyph_contours: bool,

    pub pixel_mode: PixelSubMode,
    pub pixel_aa: bool,
    pub pixel_dither: bool,
    pub pixel_grid: bool,

    pub color_mode: ColorModeId,
    pub cell_fill: CellFillMode,
    pub background_mode: BackgroundModeId,
    pub custom_bg: RgbU8,

    pub iris_id: usize,
    pub organism_id: usize,
    pub skin_id: usize,
    /// 0 = auto (from skin palette), 1..=6 = obsidian/espresso/ash/indigo/auburn/frost
    pub lash_color_id: usize,

    pub light: f32,
    pub brightness: f32,
    pub contrast: f32,
    pub saturation: f32,
    pub reflections: f32,
    pub detail: f32,

    pub pupil_scale: f32,
    pub speed: f32,
    pub blink_rate: f32,
    pub organicity: f32,
    pub transition_smoothness: f32,

    pub show_filaments: bool,
    pub show_spores: bool,
    pub zoom: f32,
    pub density: f32,
}

impl Default for EyeConfig {
    fn default() -> Self {
        Self {
            anatomy: AnatomyId::Entity,
            anatomy_params: [
                AnatomyParams::defaults_for(AnatomyId::Entity),
                AnatomyParams::defaults_for(AnatomyId::Masculine),
                AnatomyParams::defaults_for(AnatomyId::Feminine),
            ],
            emotion: EmotionId::Neutral,
            intensity: 0.9,
            auto_return: false,
            behavior: BehaviorModeId::Follow,
            autonomous: true,
            render_style: RenderStyleId::Ascii,
            custom_glyph_invert: false,
            custom_glyph_contours: true,
            pixel_mode: PixelSubMode::Halfblock,
            pixel_aa: true,
            pixel_dither: true,
            pixel_grid: false,
            color_mode: ColorModeId::Truecolor,
            cell_fill: CellFillMode::Veil,
            background_mode: BackgroundModeId::Theme,
            custom_bg: [8, 9, 14],
            iris_id: 4, // ochre
            organism_id: 0, // abyssal
            skin_id: 0, // porcelain
            lash_color_id: 0, // auto
            light: 0.56,
            brightness: 1.0,
            contrast: 1.0,
            saturation: 1.0,
            reflections: 1.0,
            detail: 1.0,
            pupil_scale: 1.0,
            speed: 1.0,
            blink_rate: 1.0,
            organicity: 0.78,
            transition_smoothness: 1.0,
            show_filaments: true,
            show_spores: true,
            zoom: 1.0,
            density: 1.0,
        }
    }
}

impl EyeConfig {
    #[inline(always)]
    pub fn active_params(&self) -> &AnatomyParams {
        &self.anatomy_params[self.anatomy as usize]
    }
}

#[derive(Clone, Copy, Debug)]
pub struct TearTrailPt {
    pub x: f32,
    pub y: f32,
    pub a: f32,
}

#[derive(Clone, Debug)]
pub struct TearDrop {
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub radius: f32,
    pub stretch: f32,
    pub alpha: f32,
    pub age: f32,
    pub anchor_t: f32,
    pub trail: Vec<TearTrailPt>,
}

#[derive(Clone, Debug)]
pub struct TearState {
    pub pool: f32,
    pub drops: Vec<TearDrop>,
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
    pub tears: TearState,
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

/// Bitmask flags returned by `AnimationEngine::step`.
pub const EV_BLINK: u32 = 1 << 0;
pub const EV_SACCADE: u32 = 1 << 1;
pub const EV_EMOTION_DECAY: u32 = 1 << 2;
pub const EV_BOOT_COMPLETE: u32 = 1 << 3;
pub const EV_TEAR: u32 = 1 << 4;

#[derive(Clone, Copy, Debug, Default)]
pub struct StepEvents {
    pub flags: u32,
    pub blink_depth: f32,
    pub saccade_yaw: f32,
    pub saccade_pitch: f32,
}
