//! All 12 emotions (including `strongly-in-love`, dramatic `love` dilation,
//! and `rage` vertical cat-slit across all 3 anatomical models) plus smooth
//! asymmetric transition engine.

use crate::math::{clamp, exp_approach, lerp, Rgb};
use crate::types::{AnatomyId, EmotionId, EmotionProfile, EyeConfig, EyePose, TearDrop};

fn neutral_profile() -> EmotionProfile {
    EmotionProfile {
        aperture_open: 1.0,
        aperture_wide: 1.0,
        aperture_skew: 0.0,
        brow_slant: 0.0,
        lower_lift: 0.04,
        hood_tension: 0.22,
        pupil_size: 0.38,
        human_pupil_size: 0.37,
        pupil_aspect: 0.94,
        pupil_wave: 0.05,
        pupil_pinch: 0.06,
        pupil_lobes: 0.0,
        pupil_lobe_amp: 0.0,
        pupil_skew: 0.0,
        pupil_ruff_jitter: 0.12,
        rage_slit: 0.0,
        love_weight: 0.0,
        heart_weight: 0.0,
        iris_twist: 0.06,
        iris_pulse_amp: 0.05,
        iris_pulse_freq: 1.1,
        iris_caustic: 0.72,
        flush_color: [148.0, 138.0, 128.0],
        flush_amp: 0.0,
        sclera_flush: 0.0,
        warm_glow: 0.0,
        sparkle: 0.0,
        tapetum_color: [92.0, 132.0, 118.0],
        tapetum_amp: 0.26,
        vein_flush: 0.14,
        moisture: 0.82,
        tear_rate: 0.0,
        tremor: 0.015,
        saccade_speed: 1.0,
        blink_interval: [2.8, 7.0],
        blink_slow: 1.0,
        restlessness: 0.9,
        gaze_bias_y: 0.0,
        gaze_bias_x: 0.0,
        gaze_jitter: 0.05,
        cilia_flare: 0.25,
        freeze_on_enter: 0.0,
        enter_tau: 0.5,
        exit_tau: 0.5,
    }
}

pub fn emotion_profile(id: EmotionId) -> EmotionProfile {
    let mut p = neutral_profile();
    match id {
        EmotionId::Neutral => p,
        EmotionId::Shock => {
            p.aperture_open = 1.32;
            p.aperture_wide = 1.07;
            p.brow_slant = 0.22;
            p.lower_lift = -0.08;
            p.hood_tension = 1.12;
            p.pupil_size = 0.67;
            p.human_pupil_size = 0.64;
            p.pupil_aspect = 1.0;
            p.pupil_wave = 0.0;
            p.pupil_pinch = 0.0;
            p.pupil_ruff_jitter = 0.28;
            p.iris_twist = -0.24;
            p.iris_pulse_amp = 0.36;
            p.iris_pulse_freq = 8.2;
            p.iris_caustic = 1.08;
            p.flush_color = [215.0, 228.0, 248.0];
            p.flush_amp = 0.28;
            p.sclera_flush = 0.12;
            p.tapetum_color = [185.0, 212.0, 232.0];
            p.tapetum_amp = 0.52;
            p.vein_flush = 0.38;
            p.moisture = 0.98;
            p.tremor = 0.44;
            p.saccade_speed = 2.3;
            p.blink_interval = [7.5, 16.0];
            p.blink_slow = 0.58;
            p.restlessness = 0.25;
            p.gaze_bias_y = -0.02;
            p.gaze_jitter = 0.12;
            p.cilia_flare = 1.25;
            p.freeze_on_enter = 0.8;
            p.enter_tau = 0.08;
            p.exit_tau = 0.62;
            p
        }
        EmotionId::Love => {
            p.aperture_open = 1.0;
            p.aperture_wide = 1.03;
            p.brow_slant = 0.14;
            p.lower_lift = 0.28;
            p.hood_tension = 0.06;
            // Base pupil values; actual expansion is boosted dramatically via config.love_dilation!
            p.pupil_size = 0.82;
            p.human_pupil_size = 0.82;
            p.pupil_aspect = 1.0;
            p.pupil_wave = 0.0;
            p.pupil_pinch = 0.0;
            p.pupil_ruff_jitter = 0.02;
            p.love_weight = 1.0;
            p.iris_twist = 0.02;
            p.iris_pulse_amp = 0.12;
            p.iris_pulse_freq = 0.85;
            p.iris_caustic = 1.58;
            // Warm champagne-gold highlight — zero inflamed redness on sclera!
            p.flush_color = [255.0, 214.0, 168.0];
            p.flush_amp = 0.22;
            p.sclera_flush = 0.0;
            p.warm_glow = 0.96;
            p.sparkle = 0.68;
            p.tapetum_color = [244.0, 198.0, 148.0];
            p.tapetum_amp = 0.44;
            p.vein_flush = 0.01;
            p.moisture = 1.22;
            p.tremor = 0.0;
            p.saccade_speed = 0.42;
            p.blink_interval = [3.2, 7.6];
            p.blink_slow = 1.9;
            p.restlessness = 0.3;
            p.gaze_bias_y = -0.01;
            p.gaze_jitter = 0.01;
            p.cilia_flare = 0.08;
            p.enter_tau = 0.62;
            p.exit_tau = 0.85;
            p
        }
        EmotionId::StronglyInLove => {
            p.aperture_open = 1.04;
            p.aperture_wide = 1.04;
            p.brow_slant = 0.2;
            p.lower_lift = 0.32;
            p.hood_tension = 0.05;
            p.pupil_size = 0.56;
            p.human_pupil_size = 0.56;
            p.pupil_aspect = 1.0;
            p.pupil_wave = 0.0;
            p.pupil_pinch = 0.0;
            p.pupil_ruff_jitter = 0.0;
            p.heart_weight = 1.0;
            p.love_weight = 0.25;
            p.iris_twist = 0.0;
            p.iris_pulse_amp = 0.16;
            p.iris_pulse_freq = 1.6;
            p.iris_caustic = 1.68;
            // Dreamy luminous rose-pink glow in iris & catchlights, crisp clean sclera!
            p.flush_color = [255.0, 162.0, 212.0];
            p.flush_amp = 0.32;
            p.sclera_flush = 0.0;
            p.warm_glow = 1.0;
            p.sparkle = 1.0;
            p.tapetum_color = [255.0, 118.0, 182.0];
            p.tapetum_amp = 0.58;
            p.vein_flush = 0.0;
            p.moisture = 1.32;
            p.tremor = 0.0;
            p.saccade_speed = 0.38;
            p.blink_interval = [3.6, 8.2];
            p.blink_slow = 2.0;
            p.restlessness = 0.22;
            p.gaze_bias_y = -0.015;
            p.gaze_jitter = 0.01;
            p.cilia_flare = 0.12;
            p.enter_tau = 0.52;
            p.exit_tau = 0.85;
            p
        }
        EmotionId::Rage => {
            p.aperture_open = 0.84;
            p.aperture_wide = 1.1;
            p.aperture_skew = -0.14;
            p.brow_slant = -0.78;
            p.lower_lift = 0.44;
            p.hood_tension = 1.3;
            p.pupil_size = 0.34;
            p.human_pupil_size = 0.34; // vertical slit geometry stretches ry and pinches rx!
            p.pupil_aspect = 0.15;
            p.pupil_wave = 0.0;
            p.pupil_pinch = 0.94;
            p.pupil_skew = 0.0;
            p.pupil_ruff_jitter = 0.28;
            p.rage_slit = 1.0; // Drives narrow vertical cat-slit on Masculine, Feminine & Entity!
            p.iris_twist = 0.42;
            p.iris_pulse_amp = 0.48;
            p.iris_pulse_freq = 10.2;
            p.iris_caustic = 1.24;
            p.flush_color = [228.0, 52.0, 40.0];
            p.flush_amp = 0.52;
            p.sclera_flush = 0.68;
            p.tapetum_color = [236.0, 92.0, 48.0];
            p.tapetum_amp = 0.65;
            p.vein_flush = 1.18;
            p.moisture = 0.72;
            p.tremor = 0.72;
            p.saccade_speed = 2.25;
            p.blink_interval = [5.5, 13.0];
            p.blink_slow = 0.55;
            p.restlessness = 0.48;
            p.gaze_bias_y = -0.04;
            p.gaze_jitter = 0.2;
            p.cilia_flare = 1.2;
            p.freeze_on_enter = 0.14;
            p.enter_tau = 0.16;
            p.exit_tau = 0.72;
            p
        }
        EmotionId::Fear => {
            p.aperture_open = 1.26;
            p.aperture_wide = 0.98;
            p.brow_slant = 0.42;
            p.lower_lift = -0.06;
            p.hood_tension = 0.86;
            p.pupil_size = 0.64;
            p.human_pupil_size = 0.63;
            p.pupil_aspect = 1.0;
            p.pupil_wave = 0.0;
            p.pupil_pinch = 0.0;
            p.pupil_ruff_jitter = 0.04;
            p.iris_twist = -0.08;
            p.iris_pulse_amp = 0.18;
            p.iris_pulse_freq = 6.4;
            p.iris_caustic = 0.58;
            p.flush_color = [132.0, 178.0, 214.0];
            p.flush_amp = 0.18;
            p.sclera_flush = 0.08;
            p.tapetum_color = [124.0, 178.0, 212.0];
            p.tapetum_amp = 0.3;
            p.vein_flush = 0.28;
            p.moisture = 0.96;
            p.tremor = 0.28;
            p.saccade_speed = 2.2;
            p.blink_interval = [1.5, 4.0];
            p.blink_slow = 0.72;
            p.restlessness = 3.2;
            p.gaze_bias_y = -0.03;
            p.gaze_jitter = 0.34;
            p.cilia_flare = 0.92;
            p.freeze_on_enter = 0.16;
            p.enter_tau = 0.16;
            p.exit_tau = 0.78;
            p
        }
        EmotionId::Focus => {
            p.aperture_open = 0.88;
            p.aperture_wide = 1.05;
            p.brow_slant = -0.22;
            p.lower_lift = 0.24;
            p.hood_tension = 0.64;
            p.pupil_size = 0.22;
            p.human_pupil_size = 0.23;
            p.pupil_aspect = 0.92;
            p.pupil_pinch = 0.32;
            p.pupil_lobes = 4.0;
            p.pupil_lobe_amp = 0.03;
            p.pupil_ruff_jitter = 0.03;
            p.iris_twist = 0.0;
            p.iris_pulse_amp = 0.04;
            p.iris_pulse_freq = 1.4;
            p.iris_caustic = 0.92;
            p.flush_color = [216.0, 198.0, 146.0];
            p.flush_amp = 0.1;
            p.moisture = 0.86;
            p.tremor = 0.0;
            p.saccade_speed = 1.8;
            p.blink_interval = [6.5, 14.0];
            p.blink_slow = 0.7;
            p.restlessness = 0.2;
            p.gaze_jitter = 0.0;
            p.cilia_flare = 0.42;
            p.freeze_on_enter = 0.08;
            p.enter_tau = 0.26;
            p.exit_tau = 0.5;
            p
        }
        EmotionId::Disgust => {
            p.aperture_open = 0.68;
            p.aperture_wide = 1.06;
            p.aperture_skew = 0.66;
            p.brow_slant = -0.32;
            p.lower_lift = 0.62;
            p.hood_tension = 0.9;
            p.pupil_size = 0.28;
            p.human_pupil_size = 0.27;
            p.pupil_aspect = 0.56;
            p.pupil_wave = 0.44;
            p.pupil_pinch = 0.42;
            p.pupil_lobes = 3.0;
            p.pupil_lobe_amp = 0.09;
            p.pupil_skew = 0.38;
            p.pupil_ruff_jitter = 0.42;
            p.iris_twist = -0.48;
            p.iris_pulse_amp = 0.22;
            p.iris_pulse_freq = 3.0;
            p.iris_caustic = 0.46;
            p.flush_color = [148.0, 178.0, 76.0];
            p.flush_amp = 0.28;
            p.sclera_flush = 0.16;
            p.tapetum_color = [142.0, 168.0, 78.0];
            p.tapetum_amp = 0.24;
            p.vein_flush = 0.32;
            p.moisture = 0.72;
            p.tremor = 0.14;
            p.saccade_speed = 0.88;
            p.blink_interval = [2.2, 5.4];
            p.blink_slow = 1.22;
            p.restlessness = 0.7;
            p.gaze_bias_y = 0.08;
            p.gaze_bias_x = -0.14;
            p.gaze_jitter = 0.1;
            p.cilia_flare = 0.74;
            p.enter_tau = 0.28;
            p.exit_tau = 0.62;
            p
        }
        EmotionId::Sadness => {
            p.aperture_open = 0.8;
            p.aperture_wide = 0.96;
            p.aperture_skew = -0.16;
            p.brow_slant = 0.82;
            p.lower_lift = 0.16;
            p.hood_tension = 0.1;
            p.pupil_size = 0.47;
            p.human_pupil_size = 0.46;
            p.pupil_aspect = 0.96;
            p.pupil_wave = 0.0;
            p.pupil_pinch = 0.0;
            p.pupil_ruff_jitter = 0.05;
            p.iris_twist = -0.06;
            p.iris_pulse_amp = 0.04;
            p.iris_pulse_freq = 0.48;
            p.iris_caustic = 0.96;
            p.flush_color = [120.0, 158.0, 208.0];
            p.flush_amp = 0.22;
            p.sclera_flush = 0.06;
            p.tapetum_color = [108.0, 148.0, 198.0];
            p.tapetum_amp = 0.24;
            p.vein_flush = 0.22;
            p.moisture = 1.44;
            p.tear_rate = 1.0;
            p.tremor = 0.015;
            p.saccade_speed = 0.3;
            p.blink_interval = [3.2, 7.6];
            p.blink_slow = 2.3;
            p.restlessness = 0.22;
            p.gaze_bias_y = 0.22;
            p.gaze_bias_x = -0.08;
            p.gaze_jitter = 0.02;
            p.cilia_flare = 0.04;
            p.enter_tau = 0.82;
            p.exit_tau = 0.95;
            p
        }
        EmotionId::Sleepy => {
            p.aperture_open = 0.48;
            p.aperture_wide = 0.99;
            p.aperture_skew = -0.06;
            p.brow_slant = 0.16;
            p.lower_lift = 0.24;
            p.hood_tension = 0.05;
            p.pupil_size = 0.44;
            p.human_pupil_size = 0.43;
            p.pupil_aspect = 1.0;
            p.pupil_ruff_jitter = 0.06;
            p.iris_twist = -0.04;
            p.iris_pulse_amp = 0.03;
            p.iris_pulse_freq = 0.42;
            p.iris_caustic = 0.42;
            p.flush_color = [132.0, 122.0, 152.0];
            p.flush_amp = 0.16;
            p.sclera_flush = 0.05;
            p.tapetum_color = [108.0, 102.0, 132.0];
            p.tapetum_amp = 0.18;
            p.vein_flush = 0.28;
            p.moisture = 0.94;
            p.tremor = 0.01;
            p.saccade_speed = 0.32;
            p.blink_interval = [1.6, 4.2];
            p.blink_slow = 2.75;
            p.restlessness = 0.28;
            p.gaze_bias_y = 0.14;
            p.cilia_flare = 0.02;
            p.enter_tau = 1.05;
            p.exit_tau = 0.72;
            p
        }
        EmotionId::Hunt => {
            p.aperture_open = 0.96;
            p.aperture_wide = 1.09;
            p.brow_slant = -0.44;
            p.lower_lift = 0.26;
            p.hood_tension = 1.06;
            p.pupil_size = 0.36;
            p.human_pupil_size = 0.24;
            p.pupil_aspect = 0.15;
            p.pupil_wave = 0.0;
            p.pupil_pinch = 1.0;
            p.pupil_ruff_jitter = 0.14;
            p.rage_slit = 0.38; // subtle focused vertical narrowing for predatory lock-on
            p.iris_twist = 0.2;
            p.iris_pulse_amp = 0.16;
            p.iris_pulse_freq = 4.4;
            p.iris_caustic = 1.32;
            p.flush_color = [228.0, 188.0, 68.0];
            p.flush_amp = 0.26;
            p.sclera_flush = 0.04;
            p.tapetum_color = [188.0, 236.0, 112.0];
            p.tapetum_amp = 0.85;
            p.vein_flush = 0.24;
            p.moisture = 0.84;
            p.tremor = 0.06;
            p.saccade_speed = 2.5;
            p.blink_interval = [11.0, 24.0];
            p.blink_slow = 0.45;
            p.restlessness = 0.34;
            p.gaze_bias_y = -0.02;
            p.gaze_jitter = 0.0;
            p.cilia_flare = 1.1;
            p.freeze_on_enter = 0.15;
            p.enter_tau = 0.16;
            p.exit_tau = 0.68;
            p
        }
        EmotionId::Dream => {
            p.aperture_open = 0.0;
            p.aperture_wide = 0.97;
            p.lower_lift = 0.16;
            p.hood_tension = 0.06;
            p.pupil_size = 0.48;
            p.human_pupil_size = 0.46;
            p.pupil_aspect = 1.0;
            p.pupil_ruff_jitter = 0.06;
            p.iris_twist = 0.0;
            p.iris_pulse_amp = 0.08;
            p.iris_pulse_freq = 0.6;
            p.iris_caustic = 0.4;
            p.flush_color = [118.0, 126.0, 178.0];
            p.flush_amp = 0.16;
            p.tapetum_color = [118.0, 132.0, 188.0];
            p.tapetum_amp = 0.28;
            p.vein_flush = 0.1;
            p.moisture = 0.95;
            p.tremor = 0.015;
            p.saccade_speed = 1.6;
            p.blink_interval = [12.0, 18.0];
            p.blink_slow = 3.0;
            p.restlessness = 1.0;
            p.gaze_bias_y = -0.14;
            p.cilia_flare = 0.05;
            p.enter_tau = 0.85;
            p.exit_tau = 0.42;
            p
        }
    }
}

fn lerp_rgb(a: Rgb, b: Rgb, t: f32) -> Rgb {
    [
        lerp(a[0], b[0], t),
        lerp(a[1], b[1], t),
        lerp(a[2], b[2], t),
    ]
}

fn approach_rgb(cur: Rgb, dst: Rgb, tau: f32, dt: f32) -> Rgb {
    [
        exp_approach(cur[0], dst[0], tau, dt),
        exp_approach(cur[1], dst[1], tau, dt),
        exp_approach(cur[2], dst[2], tau, dt),
    ]
}

fn blend_profiles(a: &EmotionProfile, b: &EmotionProfile, t: f32) -> EmotionProfile {
    let k = clamp(t, 0.0, 1.0);
    EmotionProfile {
        aperture_open: lerp(a.aperture_open, b.aperture_open, k),
        aperture_wide: lerp(a.aperture_wide, b.aperture_wide, k),
        aperture_skew: lerp(a.aperture_skew, b.aperture_skew, k),
        brow_slant: lerp(a.brow_slant, b.brow_slant, k),
        lower_lift: lerp(a.lower_lift, b.lower_lift, k),
        hood_tension: lerp(a.hood_tension, b.hood_tension, k),
        pupil_size: lerp(a.pupil_size, b.pupil_size, k),
        human_pupil_size: lerp(a.human_pupil_size, b.human_pupil_size, k),
        pupil_aspect: lerp(a.pupil_aspect, b.pupil_aspect, k),
        pupil_wave: lerp(a.pupil_wave, b.pupil_wave, k),
        pupil_pinch: lerp(a.pupil_pinch, b.pupil_pinch, k),
        pupil_lobes: lerp(a.pupil_lobes, b.pupil_lobes, k),
        pupil_lobe_amp: lerp(a.pupil_lobe_amp, b.pupil_lobe_amp, k),
        pupil_skew: lerp(a.pupil_skew, b.pupil_skew, k),
        pupil_ruff_jitter: lerp(a.pupil_ruff_jitter, b.pupil_ruff_jitter, k),
        rage_slit: lerp(a.rage_slit, b.rage_slit, k),
        love_weight: lerp(a.love_weight, b.love_weight, k),
        heart_weight: lerp(a.heart_weight, b.heart_weight, k),
        iris_twist: lerp(a.iris_twist, b.iris_twist, k),
        iris_pulse_amp: lerp(a.iris_pulse_amp, b.iris_pulse_amp, k),
        iris_pulse_freq: lerp(a.iris_pulse_freq, b.iris_pulse_freq, k),
        iris_caustic: lerp(a.iris_caustic, b.iris_caustic, k),
        flush_color: lerp_rgb(a.flush_color, b.flush_color, k),
        flush_amp: lerp(a.flush_amp, b.flush_amp, k),
        sclera_flush: lerp(a.sclera_flush, b.sclera_flush, k),
        warm_glow: lerp(a.warm_glow, b.warm_glow, k),
        sparkle: lerp(a.sparkle, b.sparkle, k),
        tapetum_color: lerp_rgb(a.tapetum_color, b.tapetum_color, k),
        tapetum_amp: lerp(a.tapetum_amp, b.tapetum_amp, k),
        vein_flush: lerp(a.vein_flush, b.vein_flush, k),
        moisture: lerp(a.moisture, b.moisture, k),
        tear_rate: lerp(a.tear_rate, b.tear_rate, k),
        tremor: lerp(a.tremor, b.tremor, k),
        saccade_speed: lerp(a.saccade_speed, b.saccade_speed, k),
        blink_interval: [
            lerp(a.blink_interval[0], b.blink_interval[0], k),
            lerp(a.blink_interval[1], b.blink_interval[1], k),
        ],
        blink_slow: lerp(a.blink_slow, b.blink_slow, k),
        restlessness: lerp(a.restlessness, b.restlessness, k),
        gaze_bias_y: lerp(a.gaze_bias_y, b.gaze_bias_y, k),
        gaze_bias_x: lerp(a.gaze_bias_x, b.gaze_bias_x, k),
        gaze_jitter: lerp(a.gaze_jitter, b.gaze_jitter, k),
        cilia_flare: lerp(a.cilia_flare, b.cilia_flare, k),
        freeze_on_enter: b.freeze_on_enter,
        enter_tau: b.enter_tau,
        exit_tau: b.exit_tau,
    }
}

/// Computes effective pupil radius fraction with dramatic Love dilation & light reflex.
pub fn effective_pupil_radius(
    profile: &EmotionProfile,
    anatomy: AnatomyId,
    config: &EyeConfig,
    light_reflex: f32,
    hippus: f32,
) -> f32 {
    let base = if anatomy == AnatomyId::Entity {
        profile.pupil_size
    } else {
        profile.human_pupil_size
    };
    let mut r = base + light_reflex + hippus;

    // Dramatic configurable Love / Affection pupil dilation (fills almost the entire iris!)
    let lw = clamp(profile.love_weight * config.love_intensity, 0.0, 1.0);
    if lw > 0.005 && profile.heart_weight < 0.5 {
        let target_dilated = clamp(config.love_dilation, 0.5, 0.94);
        // Reduce light reflex fight while deeply affectionate so dilation stays dramatic
        let reduced_reflex = light_reflex * (1.0 - lw * 0.72);
        let normal_r = (if anatomy == AnatomyId::Entity {
            0.38
        } else {
            0.37
        }) + reduced_reflex
            + hippus;
        r = lerp(normal_r, target_dilated, lw).max(r * (1.0 - lw) + target_dilated * lw);
    }

    r *= config.pupil_scale;
    // Clamp strictly inside iris boundary (0.945) so pupil NEVER overflows the limbus!
    clamp(r, 0.13, 0.945)
}

#[derive(Clone, Debug)]
pub struct EmotionEngine {
    pub target: EmotionId,
    pub intensity: f32,
    pub current: EmotionProfile,
    pub freeze_remaining: f32,
    pulse_emotion: Option<EmotionId>,
    pulse_strength: f32,
    pulse_decay_tau: f32,
    hold_timer: f32,
    auto_returned: bool,
}

impl Default for EmotionEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl EmotionEngine {
    pub fn new() -> Self {
        Self {
            target: EmotionId::Neutral,
            intensity: 0.9,
            current: neutral_profile(),
            freeze_remaining: 0.0,
            pulse_emotion: None,
            pulse_strength: 0.0,
            pulse_decay_tau: 0.8,
            hold_timer: 0.0,
            auto_returned: false,
        }
    }

    pub fn set_emotion(&mut self, emotion: EmotionId, intensity: f32) {
        let changed = emotion != self.target;
        self.target = emotion;
        self.intensity = clamp(intensity, 0.0, 1.0);
        self.hold_timer = 0.0;
        self.auto_returned = false;
        if changed {
            let p = emotion_profile(emotion);
            if p.freeze_on_enter > 0.0 {
                self.freeze_remaining =
                    (p.freeze_on_enter * self.intensity).max(self.freeze_remaining);
            }
        }
    }

    pub fn snap_to_target(&mut self) {
        let base = neutral_profile();
        let tgt = emotion_profile(self.target);
        self.current = blend_profiles(&base, &tgt, self.intensity);
        self.freeze_remaining = 0.0;
        self.pulse_emotion = None;
        self.pulse_strength = 0.0;
    }

    pub fn pulse(&mut self, emotion: EmotionId, strength: f32, decay_tau: f32) {
        self.pulse_emotion = Some(emotion);
        self.pulse_strength = clamp(strength, 0.0, 1.0);
        self.pulse_decay_tau = clamp(decay_tau, 0.12, 8.0);
        let p = emotion_profile(emotion);
        if p.freeze_on_enter > 0.0 {
            self.freeze_remaining =
                (p.freeze_on_enter * self.pulse_strength).max(self.freeze_remaining);
        }
    }

    pub fn step(&mut self, dt: f32, smoothness: f32, auto_return: bool) {
        if self.freeze_remaining > 0.0 {
            self.freeze_remaining = (self.freeze_remaining - dt).max(0.0);
        }

        if auto_return && self.target != EmotionId::Neutral && self.target != EmotionId::Dream {
            self.hold_timer += dt;
            if self.hold_timer > 9.0 {
                self.intensity = exp_approach(self.intensity, 0.0, 2.8, dt);
                if self.intensity < 0.02 {
                    self.target = EmotionId::Neutral;
                    self.intensity = 0.0;
                    self.auto_returned = true;
                }
            }
        }

        let base = neutral_profile();
        let tgt = emotion_profile(self.target);
        let mut desired = blend_profiles(&base, &tgt, self.intensity);

        if let Some(pe) = self.pulse_emotion {
            if self.pulse_strength > 0.01 {
                let pp = emotion_profile(pe);
                desired = blend_profiles(&desired, &pp, self.pulse_strength);
                self.pulse_strength =
                    exp_approach(self.pulse_strength, 0.0, self.pulse_decay_tau, dt);
            } else {
                self.pulse_emotion = None;
                self.pulse_strength = 0.0;
            }
        }

        let tau = if self.target == EmotionId::Neutral && self.pulse_strength < 0.05 {
            self.current.exit_tau
        } else {
            tgt.enter_tau
        } * clamp(smoothness, 0.3, 2.2);

        let c = &mut self.current;
        c.aperture_open = exp_approach(c.aperture_open, desired.aperture_open, tau, dt);
        c.aperture_wide = exp_approach(c.aperture_wide, desired.aperture_wide, tau, dt);
        c.aperture_skew = exp_approach(c.aperture_skew, desired.aperture_skew, tau, dt);
        c.brow_slant = exp_approach(c.brow_slant, desired.brow_slant, tau, dt);
        c.lower_lift = exp_approach(c.lower_lift, desired.lower_lift, tau, dt);
        c.hood_tension = exp_approach(c.hood_tension, desired.hood_tension, tau, dt);
        c.pupil_size = exp_approach(c.pupil_size, desired.pupil_size, tau * 0.72, dt);
        c.human_pupil_size =
            exp_approach(c.human_pupil_size, desired.human_pupil_size, tau * 0.72, dt);
        c.pupil_aspect = exp_approach(c.pupil_aspect, desired.pupil_aspect, tau * 0.75, dt);
        c.pupil_wave = exp_approach(c.pupil_wave, desired.pupil_wave, tau * 0.85, dt);
        c.pupil_pinch = exp_approach(c.pupil_pinch, desired.pupil_pinch, tau * 0.8, dt);
        c.pupil_lobes = exp_approach(c.pupil_lobes, desired.pupil_lobes, tau, dt);
        c.pupil_lobe_amp = exp_approach(c.pupil_lobe_amp, desired.pupil_lobe_amp, tau, dt);
        c.pupil_skew = exp_approach(c.pupil_skew, desired.pupil_skew, tau, dt);
        c.pupil_ruff_jitter = exp_approach(c.pupil_ruff_jitter, desired.pupil_ruff_jitter, tau, dt);
        c.rage_slit = exp_approach(c.rage_slit, desired.rage_slit, tau * 0.82, dt);
        c.love_weight = exp_approach(c.love_weight, desired.love_weight, tau * 0.85, dt);
        c.heart_weight = exp_approach(c.heart_weight, desired.heart_weight, tau * 0.85, dt);
        c.iris_twist = exp_approach(c.iris_twist, desired.iris_twist, tau, dt);
        c.iris_pulse_amp = exp_approach(c.iris_pulse_amp, desired.iris_pulse_amp, tau, dt);
        c.iris_pulse_freq = exp_approach(c.iris_pulse_freq, desired.iris_pulse_freq, tau, dt);
        c.iris_caustic = exp_approach(c.iris_caustic, desired.iris_caustic, tau, dt);
        c.flush_color = approach_rgb(c.flush_color, desired.flush_color, tau, dt);
        c.flush_amp = exp_approach(c.flush_amp, desired.flush_amp, tau, dt);
        c.sclera_flush = exp_approach(c.sclera_flush, desired.sclera_flush, tau, dt);
        c.warm_glow = exp_approach(c.warm_glow, desired.warm_glow, tau, dt);
        c.sparkle = exp_approach(c.sparkle, desired.sparkle, tau, dt);
        c.tapetum_color = approach_rgb(c.tapetum_color, desired.tapetum_color, tau, dt);
        c.tapetum_amp = exp_approach(c.tapetum_amp, desired.tapetum_amp, tau, dt);
        c.vein_flush = exp_approach(c.vein_flush, desired.vein_flush, tau * 1.15, dt);
        c.moisture = exp_approach(c.moisture, desired.moisture, tau * 1.1, dt);
        c.tear_rate = exp_approach(c.tear_rate, desired.tear_rate, tau, dt);
        c.tremor = exp_approach(c.tremor, desired.tremor, tau * 0.75, dt);
        c.saccade_speed = exp_approach(c.saccade_speed, desired.saccade_speed, tau, dt);
        c.blink_interval[0] = exp_approach(c.blink_interval[0], desired.blink_interval[0], tau, dt);
        c.blink_interval[1] = exp_approach(c.blink_interval[1], desired.blink_interval[1], tau, dt);
        c.blink_slow = exp_approach(c.blink_slow, desired.blink_slow, tau, dt);
        c.restlessness = exp_approach(c.restlessness, desired.restlessness, tau, dt);
        c.gaze_bias_y = exp_approach(c.gaze_bias_y, desired.gaze_bias_y, tau, dt);
        c.gaze_bias_x = exp_approach(c.gaze_bias_x, desired.gaze_bias_x, tau, dt);
        c.gaze_jitter = exp_approach(c.gaze_jitter, desired.gaze_jitter, tau, dt);
        c.cilia_flare = exp_approach(c.cilia_flare, desired.cilia_flare, tau, dt);
        c.exit_tau = desired.exit_tau;
    }

    pub fn take_auto_returned(&mut self) -> bool {
        let v = self.auto_returned;
        self.auto_returned = false;
        v
    }
}

/// Deterministic static pose for live thumbnail cards, screenshots, and `--once` CLI frames.
pub fn build_static_pose(config: &EyeConfig, emotion_override: Option<EmotionId>) -> EyePose {
    let em = emotion_override.unwrap_or(config.emotion);
    let base = neutral_profile();
    let tgt = emotion_profile(em);
    let profile = blend_profiles(
        &base,
        &tgt,
        if emotion_override.is_some() {
            1.0
        } else {
            config.intensity
        },
    );
    let is_human = config.anatomy != AnatomyId::Entity;
    let is_dream = em == EmotionId::Dream;
    let is_sad = em == EmotionId::Sadness;
    let is_disgust = em == EmotionId::Disgust;
    let is_fear = em == EmotionId::Fear;

    let tears = if is_sad {
        vec![TearDrop {
            anchor_t: if is_human { 0.31 } else { 0.46 },
            x: -0.02,
            y_offset: 0.22,
            vy: 0.2,
            radius: 0.068,
            swell: 1.0,
            detached: true,
            phase: 0.6,
            alpha: 0.96,
        }]
    } else {
        Vec::new()
    };

    let light_reflex = (0.55 - config.light) * 0.14;
    let pupil = effective_pupil_radius(&profile, config.anatomy, config, light_reflex, 0.0);

    EyePose {
        time: 1.4,
        yaw: if is_disgust {
            -0.24
        } else if is_fear {
            0.2
        } else if is_sad {
            -0.06
        } else {
            0.0
        },
        pitch: if is_sad {
            0.16
        } else if em == EmotionId::Sleepy {
            0.08
        } else {
            -0.008
        },
        vel_yaw: 0.0,
        vel_pitch: 0.0,
        lid: if is_dream { 0.0 } else { 1.0 },
        moisture: profile.moisture,
        tear_pool: if is_sad { 0.88 } else { 0.0 },
        tears,
        exposure: 0.78 + config.light * 0.38,
        flinch: 0.0,
        breath: 0.0,
        pulse_phase: 0.4,
        tremor_x: 0.0,
        tremor_y: 0.0,
        intensity: if emotion_override.is_some() {
            1.0
        } else {
            config.intensity
        },
        pupil,
        profile,
    }
}
