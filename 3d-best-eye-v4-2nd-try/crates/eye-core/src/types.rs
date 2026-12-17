//! Core domain types, enums, configuration, and pose snapshots.

use serde::{Deserialize, Serialize};

use crate::math::{clamp, Rgb};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum AnatomyId {
    #[default]
    Entity,
    Masculine,
    Feminine,
}

impl AnatomyId {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Entity => "entity",
            Self::Masculine => "masculine",
            Self::Feminine => "feminine",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "entity" | "org" | "organism" | "1" => Some(Self::Entity),
            "masculine" | "masc" | "male" | "hunter" | "2" => Some(Self::Masculine),
            "feminine" | "fem" | "female" | "anime" | "3" => Some(Self::Feminine),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum EmotionId {
    #[default]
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

    pub fn parse(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().replace('_', "-").as_str() {
            "neutral" | "calm" | "idle" => Some(Self::Neutral),
            "shock" | "surprise" | "surprised" => Some(Self::Shock),
            "love" | "affection" | "tender" => Some(Self::Love),
            "strongly-in-love" | "heart" | "hearts" | "inlove" | "adoration" | "infatuated" => {
                Some(Self::StronglyInLove)
            }
            "rage" | "anger" | "angry" | "fury" => Some(Self::Rage),
            "fear" | "scared" | "afraid" | "terror" => Some(Self::Fear),
            "focus" | "focused" | "concentrate" => Some(Self::Focus),
            "disgust" | "recoil" => Some(Self::Disgust),
            "sadness" | "sad" | "cry" | "crying" => Some(Self::Sadness),
            "sleepy" | "tired" | "drowsy" => Some(Self::Sleepy),
            "hunt" | "predator" | "stalk" => Some(Self::Hunt),
            "dream" | "sleep" | "rem" => Some(Self::Dream),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum BehaviorModeId {
    #[default]
    Follow,
    Auto,
    Stare,
    Reading,
    Scan,
    Manual,
}

impl BehaviorModeId {
    pub fn parse(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "follow" | "cursor" => Some(Self::Follow),
            "auto" | "autonomous" => Some(Self::Auto),
            "stare" | "lock" | "direct" => Some(Self::Stare),
            "reading" | "read" => Some(Self::Reading),
            "scan" | "sweep" => Some(Self::Scan),
            "manual" | "fixed" => Some(Self::Manual),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum RenderModeId {
    #[default]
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
    pub fn is_pixel(self) -> bool {
        matches!(self, Self::Pixel)
    }

    pub fn parse(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().replace('_', "-").as_str() {
            "ascii" | "classic" => Some(Self::Ascii),
            "dense" => Some(Self::Dense),
            "punctuation" | "punct" => Some(Self::Punctuation),
            "extended" | "unicode" | "symbolic" => Some(Self::Extended),
            "alphanumeric" | "alpha" | "alnum" => Some(Self::Alphanumeric),
            "etching" | "hatch" | "hatching" => Some(Self::Etching),
            "custom" => Some(Self::Custom),
            "fullcolor-ascii" | "fullcolor" | "color" | "color-ascii" => Some(Self::FullcolorAscii),
            "pixel" | "pixels" | "rgb" | "halfblock" | "hd" => Some(Self::Pixel),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum PixelSubMode {
    Halfblock,
    #[default]
    Hd,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum ColorModeId {
    #[default]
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
    pub fn parse(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().replace('_', "-").as_str() {
            "truecolor" | "24bit" | "rgb" => Some(Self::Truecolor),
            "ansi256" | "256" => Some(Self::Ansi256),
            "ansi16" | "16" => Some(Self::Ansi16),
            "mono" | "monochrome" => Some(Self::Mono),
            "amber" | "crt" => Some(Self::Amber),
            "cold-organic" | "cold" => Some(Self::ColdOrganic),
            "biolum" | "bioluminescent" => Some(Self::Biolum),
            "thermal" | "ir" => Some(Self::Thermal),
            "sanguine" => Some(Self::Sanguine),
            "mycelium" => Some(Self::Mycelium),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum CellFillMode {
    Void,
    #[default]
    Veil,
    Solid,
}

impl CellFillMode {
    pub fn parse(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "void" | "none" | "clear" => Some(Self::Void),
            "veil" | "soft" => Some(Self::Veil),
            "solid" | "full" => Some(Self::Solid),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum BackdropId {
    #[default]
    Auto,
    Obsidian,
    Carbon,
    Midnight,
    Espresso,
    Slate,
    StudioHalo,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum PupilShapeMode {
    #[default]
    Auto,
    Round,
    Slit,
    WBar,
    Diamond,
    Heart,
}

impl PupilShapeMode {
    pub fn parse(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().replace('_', "-").as_str() {
            "auto" => Some(Self::Auto),
            "round" | "circle" => Some(Self::Round),
            "slit" | "cat" | "vertical" => Some(Self::Slit),
            "w-bar" | "w" | "bar" => Some(Self::WBar),
            "diamond" => Some(Self::Diamond),
            "heart" => Some(Self::Heart),
            _ => None,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum CellRegion {
    #[default]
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
    Skin = 24,
    Brow = 25,
    HeartPupil = 26,
    HeartRim = 27,
}

/// Independent tunable geometry & micro-anatomy profile per AnatomyId.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AnatomyParams {
    pub eye_width: f32,
    pub eye_openness: f32,
    pub canthal_tilt: f32,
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
        Self::for_anatomy(AnatomyId::Entity)
    }
}

impl AnatomyParams {
    /// Exact tuned defaults matching the designated source projects:
    /// - Entity: best-eye / 3d-best-eye
    /// - Masculine: second-best-eye (Idealized Hunter Eye)
    /// - Feminine: 3d-best-eye (Anime-Inspired Realism)
    pub fn for_anatomy(id: AnatomyId) -> Self {
        match id {
            AnatomyId::Entity => Self {
                eye_width: 1.0,
                eye_openness: 1.0,
                canthal_tilt: 0.0,
                crease_height: 1.0,
                hooding: 0.5,
                iris_size: 1.0,
                iris_oval: 1.0,
                limbal_strength: 1.0,
                iris_glow: 1.0,
                pupil_shape: PupilShapeMode::Auto,
                vein_amount: 1.0,
                lash_length: 1.0,
                lash_density: 1.0,
                lash_curl: 0.0,
                eyeliner_weight: 0.0,
                brow_visible: false,
                brow_strength: 0.0,
                brow_arch: 0.0,
                brow_thickness: 0.0,
                filament_length: 1.0,
                mantle_pleats: 1.0,
            },
            AnatomyId::Masculine => Self {
                // Directly from second-best-eye/src/eye/config.ts ANATOMIES.masculine.defaults
                eye_width: 1.0,
                eye_openness: 1.0,
                canthal_tilt: 0.08,
                crease_height: 0.86,
                hooding: 1.05,
                iris_size: 0.96,
                iris_oval: 1.01,
                limbal_strength: 1.0,
                iris_glow: 1.05,
                pupil_shape: PupilShapeMode::Auto,
                vein_amount: 0.65,
                lash_length: 0.72,
                lash_density: 0.9,
                lash_curl: 0.36,
                eyeliner_weight: 1.0,
                brow_visible: true,
                brow_strength: 1.0,
                brow_arch: -0.06,
                brow_thickness: 1.08,
                filament_length: 0.0,
                mantle_pleats: 0.0,
            },
            AnatomyId::Feminine => Self {
                // Directly from 3d-best-eye/src/eye/profiles.ts DEFAULT_ANATOMY_PARAMS.feminine
                eye_width: 1.0,
                eye_openness: 1.0,
                canthal_tilt: 0.13,
                crease_height: 1.15,
                hooding: 0.14,
                iris_size: 1.0,
                iris_oval: 1.04,
                limbal_strength: 1.08,
                iris_glow: 1.08,
                pupil_shape: PupilShapeMode::Auto,
                vein_amount: 0.3,
                lash_length: 1.24,
                lash_density: 1.24,
                lash_curl: 1.18,
                eyeliner_weight: 1.2,
                brow_visible: true,
                brow_strength: 0.42,
                brow_arch: 0.0,
                brow_thickness: 1.0,
                filament_length: 0.0,
                mantle_pleats: 0.0,
            },
        }
    }

    pub fn sanitize(&mut self) {
        self.eye_width = clamp(self.eye_width, 0.75, 1.3);
        self.eye_openness = clamp(self.eye_openness, 0.6, 1.4);
        self.canthal_tilt = clamp(self.canthal_tilt, -0.2, 0.28);
        self.crease_height = clamp(self.crease_height, 0.4, 1.6);
        self.hooding = clamp(self.hooding, 0.0, 1.4);
        self.iris_size = clamp(self.iris_size, 0.7, 1.3);
        self.iris_oval = clamp(self.iris_oval, 0.9, 1.2);
        self.limbal_strength = clamp(self.limbal_strength, 0.2, 1.8);
        self.iris_glow = clamp(self.iris_glow, 0.0, 1.85);
        self.vein_amount = clamp(self.vein_amount, 0.0, 1.6);
        self.lash_length = clamp(self.lash_length, 0.0, 1.8);
        self.lash_density = clamp(self.lash_density, 0.0, 1.6);
        self.lash_curl = clamp(self.lash_curl, 0.0, 1.7);
        self.eyeliner_weight = clamp(self.eyeliner_weight, 0.0, 1.6);
        self.brow_strength = clamp(self.brow_strength, 0.0, 1.4);
        self.brow_arch = clamp(self.brow_arch, -0.4, 0.6);
        self.brow_thickness = clamp(self.brow_thickness, 0.4, 1.6);
        self.filament_length = clamp(self.filament_length, 0.2, 1.7);
        self.mantle_pleats = clamp(self.mantle_pleats, 0.15, 1.7);
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AnatomyParamSet {
    pub entity: AnatomyParams,
    pub masculine: AnatomyParams,
    pub feminine: AnatomyParams,
}

impl Default for AnatomyParamSet {
    fn default() -> Self {
        Self {
            entity: AnatomyParams::for_anatomy(AnatomyId::Entity),
            masculine: AnatomyParams::for_anatomy(AnatomyId::Masculine),
            feminine: AnatomyParams::for_anatomy(AnatomyId::Feminine),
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

    pub fn sanitize(&mut self) {
        self.entity.sanitize();
        self.masculine.sanitize();
        self.feminine.sanitize();
    }
}

/// Complete serializable eye configuration shared by Rust core, WASM, UI, and CLI.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct EyeConfig {
    pub anatomy: AnatomyId,
    pub anatomy_params: AnatomyParamSet,
    pub sync_anatomy_look: bool,

    pub emotion: EmotionId,
    pub intensity: f32,
    pub auto_return: bool,

    pub behavior: BehaviorModeId,
    pub render_mode: RenderModeId,
    pub custom_glyphs: String,
    pub custom_glyphs_auto_sort: bool,
    pub custom_glyphs_invert: bool,
    pub custom_glyphs_contours: bool,

    pub pixel_mode: PixelSubMode,
    pub pixel_smoothing: bool,
    pub pixel_grid: bool,

    pub color_mode: ColorModeId,
    pub cell_fill: CellFillMode,
    pub backdrop: BackdropId,

    pub iris: String,
    pub organism: String,
    pub skin: String,
    pub lash_color: String,

    // Per-skin live tuning (only affects human skin channels, never sclera/iris/pupil)
    pub skin_hue: f32,        // -180..180 deg
    pub skin_brightness: f32, // 0.35..1.65
    pub skin_saturation: f32, // 0.0..1.8
    pub skin_temp: f32,       // -1.0..1.0

    // Pupil emotional mechanics
    pub rage_slit_enabled: bool,
    pub rage_slit_strength: f32, // 0.0..1.25
    pub love_dilation: f32,      // 0.50..0.94 (fraction of iris radius)
    pub love_intensity: f32,     // 0.0..1.5

    // Strongly-in-love / Heart-shaped pupil settings
    pub heart_enabled: bool,
    pub heart_size: f32,        // 0.25..0.82
    pub heart_color: String,    // hex e.g. "#ff4f9a"
    pub heart_intensity: f32,   // 0.0..1.5
    pub heart_glow: f32,        // 0.0..1.5
    pub heart_pulse_speed: f32, // 0.2..5.0 Hz
    pub heart_pulse_amp: f32,   // 0.0..0.35

    // Global appearance grading
    pub brightness: f32,
    pub contrast: f32,
    pub saturation: f32,
    pub reflections: f32,
    pub detail: f32,
    pub light: f32,
    pub pupil_scale: f32,

    // Animation & behavior
    pub speed: f32,
    pub blink_rate: f32,
    pub organicity: f32,
    pub smoothness: f32,

    // Entity ambient extras
    pub show_filaments: bool,
    pub show_spores: bool,

    // Camera & density
    pub zoom: f32,
    pub density: f32,
}

impl Default for EyeConfig {
    fn default() -> Self {
        Self {
            anatomy: AnatomyId::Entity,
            anatomy_params: AnatomyParamSet::default(),
            sync_anatomy_look: true,
            emotion: EmotionId::Neutral,
            intensity: 0.9,
            auto_return: false,
            behavior: BehaviorModeId::Follow,
            render_mode: RenderModeId::Ascii,
            custom_glyphs: "@ # $ % & * + = - / \\ | ~ ^ < >".to_string(),
            custom_glyphs_auto_sort: true,
            custom_glyphs_invert: false,
            custom_glyphs_contours: true,
            pixel_mode: PixelSubMode::Hd,
            pixel_smoothing: true,
            pixel_grid: false,
            color_mode: ColorModeId::Truecolor,
            cell_fill: CellFillMode::Veil,
            backdrop: BackdropId::Auto,
            iris: "ochre".to_string(),
            organism: "abyssal".to_string(),
            skin: "porcelain".to_string(),
            lash_color: "obsidian".to_string(),
            skin_hue: 0.0,
            skin_brightness: 1.0,
            skin_saturation: 1.0,
            skin_temp: 0.0,
            rage_slit_enabled: true,
            rage_slit_strength: 1.0,
            love_dilation: 0.84,
            love_intensity: 1.0,
            heart_enabled: true,
            heart_size: 0.56,
            heart_color: "#ff4f9a".to_string(),
            heart_intensity: 1.0,
            heart_glow: 0.88,
            heart_pulse_speed: 1.6,
            heart_pulse_amp: 0.1,
            brightness: 1.0,
            contrast: 1.0,
            saturation: 1.0,
            reflections: 1.0,
            detail: 1.0,
            light: 0.58,
            pupil_scale: 1.0,
            speed: 1.0,
            blink_rate: 1.0,
            organicity: 0.78,
            smoothness: 1.0,
            show_filaments: true,
            show_spores: true,
            zoom: 1.0,
            density: 1.08,
        }
    }
}

impl EyeConfig {
    pub fn sanitize(&mut self) {
        self.anatomy_params.sanitize();
        self.intensity = clamp(self.intensity, 0.0, 1.0);
        if self.custom_glyphs.chars().count() > 160 {
            self.custom_glyphs = self.custom_glyphs.chars().take(160).collect();
        }
        self.skin_hue = clamp(self.skin_hue, -180.0, 180.0);
        self.skin_brightness = clamp(self.skin_brightness, 0.3, 1.7);
        self.skin_saturation = clamp(self.skin_saturation, 0.0, 1.8);
        self.skin_temp = clamp(self.skin_temp, -1.0, 1.0);
        self.rage_slit_strength = clamp(self.rage_slit_strength, 0.0, 1.25);
        self.love_dilation = clamp(self.love_dilation, 0.5, 0.94);
        self.love_intensity = clamp(self.love_intensity, 0.0, 1.5);
        self.heart_size = clamp(self.heart_size, 0.25, 0.82);
        self.heart_intensity = clamp(self.heart_intensity, 0.0, 1.5);
        self.heart_glow = clamp(self.heart_glow, 0.0, 1.5);
        self.heart_pulse_speed = clamp(self.heart_pulse_speed, 0.2, 5.0);
        self.heart_pulse_amp = clamp(self.heart_pulse_amp, 0.0, 0.35);
        self.brightness = clamp(self.brightness, 0.55, 1.55);
        self.contrast = clamp(self.contrast, 0.6, 1.6);
        self.saturation = clamp(self.saturation, 0.0, 1.8);
        self.reflections = clamp(self.reflections, 0.0, 1.8);
        self.detail = clamp(self.detail, 0.25, 1.5);
        self.light = clamp(self.light, 0.0, 1.0);
        self.pupil_scale = clamp(self.pupil_scale, 0.4, 2.0);
        self.speed = clamp(self.speed, 0.2, 2.5);
        self.blink_rate = clamp(self.blink_rate, 0.0, 3.0);
        self.organicity = clamp(self.organicity, 0.0, 1.4);
        self.smoothness = clamp(self.smoothness, 0.3, 2.2);
        self.zoom = clamp(self.zoom, 0.65, 1.9);
        self.density = clamp(self.density, 0.55, 1.6);
    }
}

#[derive(Clone, Debug)]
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
    pub rage_slit: f32,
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
    pub blink_interval: [f32; 2],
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

#[derive(Clone, Debug)]
pub struct TearDrop {
    pub anchor_t: f32,
    pub x: f32,
    pub y_offset: f32,
    pub vy: f32,
    pub radius: f32,
    pub swell: f32,
    pub detached: bool,
    pub phase: f32,
    pub alpha: f32,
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
    pub active_tears: usize,
    pub blink_count: u32,
    pub saccade_count: u32,
    pub cols: usize,
    pub rows: usize,
    pub pix_w: usize,
    pub pix_h: usize,
}
