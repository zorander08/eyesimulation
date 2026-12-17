//! Default anatomical parameters, engine configuration, and input sanitization.

use crate::math::clamp;
use crate::types::{
    AnatomyId, AnatomyParams, BackdropId, BehaviorModeId, CellFillMode, ColorModeId, EmotionId,
    EyeConfig, HeartPupilSettings, IrisId, LashColorId, OrganismId, PixelSubMode,
    PupilEmotionSettings, PupilShapeMode, RenderModeId, SkinId, SkinSettings,
};

pub fn default_anatomy_params(anatomy: AnatomyId) -> AnatomyParams {
    match anatomy {
        AnatomyId::Entity => AnatomyParams {
            eye_width: 1.0,
            eye_openness: 1.0,
            canthal_tilt: 0.0,
            upper_arch: 1.0,
            lower_curve: 1.0,
            crease_height: 1.0,
            hooding: 0.45,
            iris_size: 1.0,
            iris_oval: 1.0,
            limbal_strength: 1.0,
            iris_glow: 1.0,
            pupil_shape: PupilShapeMode::Auto,
            vein_amount: 1.0,
            lash_length: 0.0,
            lash_density: 0.0,
            lash_curl: 1.0,
            lower_lashes: 0.0,
            lash_line: 1.0,
            wing_length: 0.0,
            filament_length: 1.0,
            mantle_pleats: 1.0,
            brow_visible: false,
            brow_arch: 0.0,
            brow_thickness: 1.0,
        },
        // Masculine defaults anchored to `best-eye/` (Idealized Hunter Eye)
        AnatomyId::Masculine => AnatomyParams {
            eye_width: 1.0,
            eye_openness: 1.0,
            canthal_tilt: 0.08,
            upper_arch: 0.92,
            lower_curve: 0.78,
            crease_height: 0.82,
            hooding: 0.86,
            iris_size: 1.0,
            iris_oval: 1.0,
            limbal_strength: 1.12,
            iris_glow: 1.08,
            // Auto = crisp round when calm, smooth vertical slit in Rage, heart in StronglyInLove!
            pupil_shape: PupilShapeMode::Auto,
            vein_amount: 0.65,
            lash_length: 0.95,
            lash_density: 1.0,
            lash_curl: 0.72,
            lower_lashes: 0.52,
            lash_line: 1.05,
            wing_length: 0.35,
            filament_length: 0.0,
            mantle_pleats: 0.0,
            brow_visible: false,
            brow_arch: -0.06,
            brow_thickness: 1.08,
        },
        // Feminine defaults anchored to `second-best-eye/` (Idealized Anime-Inspired Eye)
        AnatomyId::Feminine => AnatomyParams {
            eye_width: 1.0,
            eye_openness: 1.0,
            canthal_tilt: 0.04,
            upper_arch: 1.04,
            lower_curve: 1.04,
            crease_height: 1.12,
            hooding: 0.62,
            iris_size: 1.04,
            iris_oval: 1.08,
            limbal_strength: 1.15,
            iris_glow: 1.25,
            pupil_shape: PupilShapeMode::Auto,
            vein_amount: 0.26,
            lash_length: 1.15,
            lash_density: 1.12,
            lash_curl: 1.12,
            lower_lashes: 1.0,
            lash_line: 1.08,
            wing_length: 1.0,
            filament_length: 0.0,
            mantle_pleats: 0.0,
            // Strictly eye-only silhouette by default (no face/brow clutter unless enabled)
            brow_visible: false,
            brow_arch: 0.28,
            brow_thickness: 0.78,
        },
    }
}

impl Default for EyeConfig {
    fn default() -> Self {
        Self {
            anatomy: AnatomyId::Masculine,
            anatomy_params: [
                default_anatomy_params(AnatomyId::Entity),
                default_anatomy_params(AnatomyId::Masculine),
                default_anatomy_params(AnatomyId::Feminine),
            ],
            emotion: EmotionId::Neutral,
            intensity: 0.9,
            auto_return: false,
            behavior: BehaviorModeId::Follow,

            render_mode: RenderModeId::Ascii,
            custom_glyphs_invert: false,
            custom_glyphs_contours: true,

            pixel_mode: PixelSubMode::Halfblock,
            pixel_smoothing: true,
            pixel_dither: true,
            pixel_grid: false,

            color_mode: ColorModeId::TrueColor,
            cell_fill: CellFillMode::Veil,
            backdrop: BackdropId::Auto,
            custom_bg: [8.0, 9.0, 14.0],

            iris: IrisId::Steel,
            organism: OrganismId::Abyssal,
            skin: SkinSettings {
                preset: SkinId::Fair,
                ..Default::default()
            },
            lash_color: LashColorId::Obsidian,

            heart: HeartPupilSettings::default(),
            pupil_emotions: PupilEmotionSettings::default(),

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
            show_spores: false,

            zoom: 1.0,
            density: 1.08,
        }
    }
}

fn finite_or(v: f32, def: f32, lo: f32, hi: f32) -> f32 {
    if v.is_finite() {
        clamp(v, lo, hi)
    } else {
        def
    }
}

pub fn sanitize_anatomy_params(p: &mut AnatomyParams, id: AnatomyId) {
    let d = default_anatomy_params(id);
    p.eye_width = finite_or(p.eye_width, d.eye_width, 0.78, 1.24);
    p.eye_openness = finite_or(p.eye_openness, d.eye_openness, 0.65, 1.35);
    p.canthal_tilt = finite_or(p.canthal_tilt, d.canthal_tilt, -0.30, 0.35);
    p.upper_arch = finite_or(p.upper_arch, d.upper_arch, 0.6, 1.4);
    p.lower_curve = finite_or(p.lower_curve, d.lower_curve, 0.45, 1.45);
    p.crease_height = finite_or(p.crease_height, d.crease_height, 0.4, 1.6);
    p.hooding = finite_or(p.hooding, d.hooding, 0.0, 1.4);
    p.iris_size = finite_or(p.iris_size, d.iris_size, 0.72, 1.28);
    p.iris_oval = finite_or(p.iris_oval, d.iris_oval, 0.90, 1.16);
    p.limbal_strength = finite_or(p.limbal_strength, d.limbal_strength, 0.2, 1.8);
    p.iris_glow = finite_or(p.iris_glow, d.iris_glow, 0.0, 1.85);
    p.vein_amount = finite_or(p.vein_amount, d.vein_amount, 0.0, 1.6);
    p.lash_length = finite_or(p.lash_length, d.lash_length, 0.0, 1.7);
    p.lash_density = finite_or(p.lash_density, d.lash_density, 0.0, 1.5);
    p.lash_curl = finite_or(p.lash_curl, d.lash_curl, 0.25, 1.7);
    p.lower_lashes = finite_or(p.lower_lashes, d.lower_lashes, 0.0, 1.6);
    p.lash_line = finite_or(p.lash_line, d.lash_line, 0.2, 1.6);
    p.wing_length = finite_or(p.wing_length, d.wing_length, 0.0, 1.6);
    p.filament_length = finite_or(p.filament_length, d.filament_length, 0.25, 1.65);
    p.mantle_pleats = finite_or(p.mantle_pleats, d.mantle_pleats, 0.15, 1.7);
    p.brow_arch = finite_or(p.brow_arch, d.brow_arch, -0.35, 0.6);
    p.brow_thickness = finite_or(p.brow_thickness, d.brow_thickness, 0.5, 1.6);
}

pub fn sanitize_config(cfg: &mut EyeConfig) {
    sanitize_anatomy_params(&mut cfg.anatomy_params[0], AnatomyId::Entity);
    sanitize_anatomy_params(&mut cfg.anatomy_params[1], AnatomyId::Masculine);
    sanitize_anatomy_params(&mut cfg.anatomy_params[2], AnatomyId::Feminine);

    cfg.intensity = finite_or(cfg.intensity, 0.9, 0.0, 1.0);
    cfg.skin.brightness = finite_or(cfg.skin.brightness, 0.0, -0.5, 0.5);
    cfg.skin.saturation = finite_or(cfg.skin.saturation, 1.0, 0.0, 1.8);
    cfg.skin.warmth = finite_or(cfg.skin.warmth, 0.0, -1.0, 1.0);
    for c in &mut cfg.skin.custom_rgb {
        *c = finite_or(*c, 200.0, 0.0, 255.0);
    }
    for c in &mut cfg.custom_bg {
        *c = finite_or(*c, 8.0, 0.0, 255.0);
    }
    cfg.heart.size = finite_or(cfg.heart.size, 0.48, 0.22, 0.74);
    cfg.heart.intensity = finite_or(cfg.heart.intensity, 1.0, 0.0, 1.5);
    cfg.heart.glow = finite_or(cfg.heart.glow, 0.85, 0.0, 1.8);
    cfg.heart.pulse_speed = finite_or(cfg.heart.pulse_speed, 1.25, 0.0, 3.5);
    cfg.heart.pulse_amount = finite_or(cfg.heart.pulse_amount, 0.075, 0.0, 0.22);
    for c in &mut cfg.heart.color {
        *c = finite_or(*c, 180.0, 0.0, 255.0);
    }
    cfg.pupil_emotions.love_max_dilation =
        finite_or(cfg.pupil_emotions.love_max_dilation, 0.87, 0.60, 0.92);
    cfg.pupil_emotions.love_intensity = finite_or(cfg.pupil_emotions.love_intensity, 1.0, 0.0, 1.5);

    cfg.brightness = finite_or(cfg.brightness, 1.0, 0.55, 1.5);
    cfg.contrast = finite_or(cfg.contrast, 1.0, 0.6, 1.6);
    cfg.saturation = finite_or(cfg.saturation, 1.0, 0.0, 1.8);
    cfg.reflections = finite_or(cfg.reflections, 1.0, 0.0, 1.8);
    cfg.detail = finite_or(cfg.detail, 1.0, 0.25, 1.5);
    cfg.light = finite_or(cfg.light, 0.58, 0.0, 1.0);
    cfg.pupil_scale = finite_or(cfg.pupil_scale, 1.0, 0.4, 2.0);
    cfg.speed = finite_or(cfg.speed, 1.0, 0.2, 2.5);
    cfg.blink_rate = finite_or(cfg.blink_rate, 1.0, 0.0, 3.0);
    cfg.organicity = finite_or(cfg.organicity, 0.78, 0.0, 1.4);
    cfg.smoothness = finite_or(cfg.smoothness, 1.0, 0.3, 2.2);
    cfg.zoom = finite_or(cfg.zoom, 1.0, 0.65, 1.9);
    cfg.density = finite_or(cfg.density, 1.08, 0.6, 1.5);
}
