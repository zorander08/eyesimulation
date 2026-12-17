//! 12 emotional profiles (11 unified from v1/v2/v3 + new `StronglyInLove`)
//! and smooth exponential transition blending with pulse/decay support.

use crate::math::{clamp, exp_approach, lerp};
use crate::types::{EmotionId, EmotionProfile};

pub fn emotion_profile(id: EmotionId) -> EmotionProfile {
    let neutral = EmotionProfile {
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
        blink_min: 2.8,
        blink_max: 7.0,
        blink_slow: 1.0,
        restlessness: 0.9,
        gaze_bias_x: 0.0,
        gaze_bias_y: 0.0,
        gaze_jitter: 0.05,
        cilia_flare: 0.25,
        freeze_on_enter: 0.0,
        enter_tau: 0.5,
        exit_tau: 0.5,
        rage_slit: 0.0,
        love_dilation: 0.0,
        heart_weight: 0.0,
    };

    match id {
        EmotionId::Neutral => neutral,
        EmotionId::Shock => EmotionProfile {
            aperture_open: 1.32,
            aperture_wide: 1.07,
            brow_slant: 0.12,
            lower_lift: -0.08,
            hood_tension: 1.12,
            pupil_size: 0.67,
            human_pupil_size: 0.64,
            pupil_aspect: 1.0,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_ruff_jitter: 0.28,
            iris_twist: -0.24,
            iris_pulse_amp: 0.36,
            iris_pulse_freq: 8.2,
            iris_caustic: 1.08,
            flush_color: [215.0, 228.0, 248.0],
            flush_amp: 0.28,
            sclera_flush: 0.12,
            tapetum_color: [185.0, 212.0, 232.0],
            tapetum_amp: 0.52,
            vein_flush: 0.38,
            moisture: 0.98,
            tremor: 0.44,
            saccade_speed: 2.3,
            blink_min: 7.5,
            blink_max: 16.0,
            blink_slow: 0.58,
            restlessness: 0.25,
            gaze_bias_y: -0.02,
            gaze_jitter: 0.12,
            cilia_flare: 1.25,
            freeze_on_enter: 0.8,
            enter_tau: 0.08,
            exit_tau: 0.62,
            ..neutral
        },
        // Enhanced Love / Affection: expressive massive pupil dilation (scaled by LoveDilationConfig),
        // zero scleral redness/inflammation, warm champagne-gold luminous shimmer, gentle gaze.
        EmotionId::Love => EmotionProfile {
            aperture_open: 1.0,
            aperture_wide: 1.03,
            brow_slant: 0.14,
            lower_lift: 0.28,
            hood_tension: 0.06,
            pupil_size: 0.72,
            human_pupil_size: 0.76,
            pupil_aspect: 1.02,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_ruff_jitter: 0.02,
            iris_twist: 0.03,
            iris_pulse_amp: 0.10,
            iris_pulse_freq: 0.85,
            iris_caustic: 1.56,
            flush_color: [255.0, 216.0, 174.0],
            flush_amp: 0.18,
            sclera_flush: 0.0, // strictly clean, never inflamed red!
            warm_glow: 0.95,
            sparkle: 0.88,
            tapetum_color: [248.0, 206.0, 162.0],
            tapetum_amp: 0.46,
            vein_flush: 0.02, // crystal-clear sclera
            moisture: 1.24,
            tremor: 0.0,
            saccade_speed: 0.44,
            blink_min: 3.2,
            blink_max: 7.6,
            blink_slow: 1.85,
            restlessness: 0.34,
            gaze_bias_y: -0.01,
            gaze_jitter: 0.012,
            cilia_flare: 0.08,
            enter_tau: 0.62,
            exit_tau: 0.85,
            love_dilation: 1.0,
            ..neutral
        },
        // NEW: Strongly in Love — distinct identity with true geometric heart pupil,
        // starry anime sparkles, radiant soft blush, luminous dew, and rhythmic heartbeat pulse.
        EmotionId::StronglyInLove => EmotionProfile {
            aperture_open: 1.08,
            aperture_wide: 1.05,
            brow_slant: 0.22,
            lower_lift: 0.22,
            hood_tension: 0.05,
            pupil_size: 0.56,
            human_pupil_size: 0.56,
            pupil_aspect: 1.0,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_ruff_jitter: 0.0,
            iris_twist: 0.02,
            iris_pulse_amp: 0.18,
            iris_pulse_freq: 1.6,
            iris_caustic: 1.72,
            flush_color: [255.0, 162.0, 204.0],
            flush_amp: 0.26,
            sclera_flush: 0.0, // pure sparkling sclera
            warm_glow: 1.15,
            sparkle: 1.35,
            tapetum_color: [255.0, 138.0, 192.0],
            tapetum_amp: 0.58,
            vein_flush: 0.01,
            moisture: 1.36,
            tremor: 0.01,
            saccade_speed: 0.38,
            blink_min: 3.6,
            blink_max: 8.4,
            blink_slow: 2.05,
            restlessness: 0.24,
            gaze_bias_y: -0.02,
            gaze_jitter: 0.01,
            cilia_flare: 0.14,
            enter_tau: 0.42,
            exit_tau: 0.72,
            love_dilation: 0.35,
            heart_weight: 1.0,
            ..neutral
        },
        // Rage: razor vertical cat-slit on ALL three profiles (via `rage_slit = 1.0`)!
        EmotionId::Rage => EmotionProfile {
            aperture_open: 0.84,
            aperture_wide: 1.10,
            aperture_skew: -0.14,
            brow_slant: -0.62,
            lower_lift: 0.44,
            hood_tension: 1.30,
            pupil_size: 0.34,
            human_pupil_size: 0.30,
            pupil_aspect: 0.17,
            pupil_wave: 0.0,
            pupil_pinch: 0.94,
            pupil_skew: 0.02,
            pupil_ruff_jitter: 0.48,
            iris_twist: 0.46,
            iris_pulse_amp: 0.52,
            iris_pulse_freq: 10.5,
            iris_caustic: 1.18,
            flush_color: [228.0, 52.0, 40.0],
            flush_amp: 0.52,
            sclera_flush: 0.72,
            tapetum_color: [236.0, 92.0, 48.0],
            tapetum_amp: 0.65,
            vein_flush: 1.12,
            moisture: 0.68,
            tremor: 0.78,
            saccade_speed: 2.25,
            blink_min: 5.5,
            blink_max: 13.0,
            blink_slow: 0.55,
            restlessness: 0.48,
            gaze_bias_y: -0.04,
            gaze_jitter: 0.24,
            cilia_flare: 1.20,
            freeze_on_enter: 0.14,
            enter_tau: 0.14,
            exit_tau: 0.72,
            rage_slit: 1.0,
            ..neutral
        },
        EmotionId::Fear => EmotionProfile {
            aperture_open: 1.26,
            aperture_wide: 0.98,
            brow_slant: 0.36,
            lower_lift: -0.06,
            hood_tension: 0.86,
            pupil_size: 0.64,
            human_pupil_size: 0.63,
            pupil_aspect: 1.0,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_ruff_jitter: 0.03,
            iris_twist: -0.08,
            iris_pulse_amp: 0.18,
            iris_pulse_freq: 6.4,
            iris_caustic: 0.58,
            flush_color: [132.0, 178.0, 214.0],
            flush_amp: 0.18,
            sclera_flush: 0.08,
            tapetum_color: [124.0, 178.0, 212.0],
            tapetum_amp: 0.30,
            vein_flush: 0.28,
            moisture: 0.96,
            tremor: 0.28,
            saccade_speed: 2.2,
            blink_min: 1.5,
            blink_max: 4.0,
            blink_slow: 0.72,
            restlessness: 3.3,
            gaze_bias_y: -0.03,
            gaze_jitter: 0.34,
            cilia_flare: 0.92,
            freeze_on_enter: 0.16,
            enter_tau: 0.16,
            exit_tau: 0.78,
            ..neutral
        },
        EmotionId::Focus => EmotionProfile {
            aperture_open: 0.88,
            aperture_wide: 1.05,
            brow_slant: -0.18,
            lower_lift: 0.24,
            hood_tension: 0.64,
            pupil_size: 0.22,
            human_pupil_size: 0.23,
            pupil_aspect: 0.92,
            pupil_wave: 0.0,
            pupil_pinch: 0.32,
            pupil_lobes: 4.0,
            pupil_lobe_amp: 0.03,
            pupil_ruff_jitter: 0.03,
            iris_twist: 0.0,
            iris_pulse_amp: 0.03,
            iris_pulse_freq: 1.8,
            iris_caustic: 0.84,
            flush_color: [212.0, 198.0, 152.0],
            flush_amp: 0.10,
            tapetum_color: [152.0, 172.0, 182.0],
            tapetum_amp: 0.34,
            vein_flush: 0.12,
            moisture: 0.76,
            tremor: 0.0,
            saccade_speed: 1.65,
            blink_min: 6.0,
            blink_max: 14.0,
            blink_slow: 0.8,
            restlessness: 0.2,
            gaze_jitter: 0.0,
            cilia_flare: 0.42,
            freeze_on_enter: 0.08,
            enter_tau: 0.26,
            exit_tau: 0.50,
            ..neutral
        },
        EmotionId::Disgust => EmotionProfile {
            aperture_open: 0.68,
            aperture_wide: 1.06,
            aperture_skew: 0.66,
            brow_slant: -0.28,
            lower_lift: 0.62,
            hood_tension: 0.90,
            pupil_size: 0.28,
            human_pupil_size: 0.27,
            pupil_aspect: 0.56,
            pupil_wave: 0.44,
            pupil_pinch: 0.42,
            pupil_lobes: 3.0,
            pupil_lobe_amp: 0.09,
            pupil_skew: 0.38,
            pupil_ruff_jitter: 0.42,
            iris_twist: -0.48,
            iris_pulse_amp: 0.22,
            iris_pulse_freq: 3.0,
            iris_caustic: 0.46,
            flush_color: [148.0, 178.0, 76.0],
            flush_amp: 0.28,
            sclera_flush: 0.16,
            tapetum_color: [142.0, 168.0, 78.0],
            tapetum_amp: 0.24,
            vein_flush: 0.32,
            moisture: 0.72,
            tremor: 0.14,
            saccade_speed: 0.88,
            blink_min: 2.2,
            blink_max: 5.4,
            blink_slow: 1.22,
            restlessness: 0.7,
            gaze_bias_x: -0.14,
            gaze_bias_y: 0.08,
            gaze_jitter: 0.10,
            cilia_flare: 0.74,
            enter_tau: 0.28,
            exit_tau: 0.62,
            ..neutral
        },
        EmotionId::Sadness => EmotionProfile {
            aperture_open: 0.80,
            aperture_wide: 0.96,
            aperture_skew: -0.16,
            brow_slant: 0.78,
            lower_lift: 0.16,
            hood_tension: 0.10,
            pupil_size: 0.47,
            human_pupil_size: 0.46,
            pupil_aspect: 0.94,
            pupil_wave: 0.04,
            pupil_pinch: 0.0,
            pupil_ruff_jitter: 0.05,
            iris_twist: -0.06,
            iris_pulse_amp: 0.04,
            iris_pulse_freq: 0.48,
            iris_caustic: 0.92,
            flush_color: [120.0, 158.0, 208.0],
            flush_amp: 0.22,
            sclera_flush: 0.06,
            tapetum_color: [108.0, 148.0, 198.0],
            tapetum_amp: 0.24,
            vein_flush: 0.22,
            moisture: 1.44,
            tear_rate: 1.0,
            tremor: 0.015,
            saccade_speed: 0.30,
            blink_min: 3.2,
            blink_max: 7.6,
            blink_slow: 2.3,
            restlessness: 0.22,
            gaze_bias_x: -0.09,
            gaze_bias_y: 0.25,
            gaze_jitter: 0.02,
            cilia_flare: 0.04,
            enter_tau: 0.85,
            exit_tau: 0.95,
            ..neutral
        },
        EmotionId::Sleepy => EmotionProfile {
            aperture_open: 0.48,
            aperture_wide: 0.99,
            aperture_skew: -0.06,
            brow_slant: 0.16,
            lower_lift: 0.24,
            hood_tension: 0.05,
            pupil_size: 0.44,
            human_pupil_size: 0.43,
            pupil_aspect: 1.0,
            pupil_wave: 0.02,
            pupil_pinch: 0.0,
            pupil_ruff_jitter: 0.06,
            iris_twist: -0.04,
            iris_pulse_amp: 0.03,
            iris_pulse_freq: 0.42,
            iris_caustic: 0.42,
            flush_color: [132.0, 122.0, 152.0],
            flush_amp: 0.16,
            sclera_flush: 0.05,
            tapetum_color: [108.0, 102.0, 132.0],
            tapetum_amp: 0.18,
            vein_flush: 0.30,
            moisture: 0.94,
            tremor: 0.01,
            saccade_speed: 0.32,
            blink_min: 1.6,
            blink_max: 4.2,
            blink_slow: 2.75,
            restlessness: 0.28,
            gaze_bias_y: 0.14,
            cilia_flare: 0.02,
            enter_tau: 1.05,
            exit_tau: 0.72,
            ..neutral
        },
        EmotionId::Hunt => EmotionProfile {
            aperture_open: 0.96,
            aperture_wide: 1.09,
            brow_slant: -0.44,
            lower_lift: 0.26,
            hood_tension: 1.06,
            pupil_size: 0.36,
            human_pupil_size: 0.24,
            pupil_aspect: 0.15,
            pupil_wave: 0.0,
            pupil_pinch: 1.0,
            pupil_ruff_jitter: 0.14,
            iris_twist: 0.20,
            iris_pulse_amp: 0.16,
            iris_pulse_freq: 4.4,
            iris_caustic: 1.32,
            flush_color: [228.0, 188.0, 68.0],
            flush_amp: 0.26,
            sclera_flush: 0.04,
            tapetum_color: [188.0, 236.0, 112.0],
            tapetum_amp: 0.85,
            vein_flush: 0.24,
            moisture: 0.84,
            tremor: 0.06,
            saccade_speed: 2.5,
            blink_min: 11.0,
            blink_max: 24.0,
            blink_slow: 0.45,
            restlessness: 0.34,
            gaze_bias_y: -0.02,
            gaze_jitter: 0.0,
            cilia_flare: 1.10,
            freeze_on_enter: 0.15,
            enter_tau: 0.16,
            exit_tau: 0.68,
            ..neutral
        },
        EmotionId::Dream => EmotionProfile {
            aperture_open: 0.0,
            aperture_wide: 0.97,
            lower_lift: 0.16,
            hood_tension: 0.06,
            pupil_size: 0.48,
            human_pupil_size: 0.46,
            pupil_aspect: 1.0,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_ruff_jitter: 0.06,
            iris_twist: 0.0,
            iris_pulse_amp: 0.08,
            iris_pulse_freq: 0.6,
            iris_caustic: 0.40,
            flush_color: [118.0, 126.0, 178.0],
            flush_amp: 0.16,
            tapetum_color: [118.0, 132.0, 188.0],
            tapetum_amp: 0.28,
            vein_flush: 0.10,
            moisture: 0.95,
            saccade_speed: 1.6,
            blink_min: 12.0,
            blink_max: 18.0,
            blink_slow: 3.0,
            restlessness: 1.0,
            gaze_bias_y: -0.14,
            gaze_jitter: 0.02,
            cilia_flare: 0.05,
            enter_tau: 0.85,
            exit_tau: 0.42,
            ..neutral
        },
    }
}

fn lerp_profile(a: &EmotionProfile, b: &EmotionProfile, t: f32) -> EmotionProfile {
    let t = clamp(t, 0.0, 1.0);
    EmotionProfile {
        aperture_open: lerp(a.aperture_open, b.aperture_open, t),
        aperture_wide: lerp(a.aperture_wide, b.aperture_wide, t),
        aperture_skew: lerp(a.aperture_skew, b.aperture_skew, t),
        brow_slant: lerp(a.brow_slant, b.brow_slant, t),
        lower_lift: lerp(a.lower_lift, b.lower_lift, t),
        hood_tension: lerp(a.hood_tension, b.hood_tension, t),
        pupil_size: lerp(a.pupil_size, b.pupil_size, t),
        human_pupil_size: lerp(a.human_pupil_size, b.human_pupil_size, t),
        pupil_aspect: lerp(a.pupil_aspect, b.pupil_aspect, t),
        pupil_wave: lerp(a.pupil_wave, b.pupil_wave, t),
        pupil_pinch: lerp(a.pupil_pinch, b.pupil_pinch, t),
        pupil_lobes: lerp(a.pupil_lobes, b.pupil_lobes, t),
        pupil_lobe_amp: lerp(a.pupil_lobe_amp, b.pupil_lobe_amp, t),
        pupil_skew: lerp(a.pupil_skew, b.pupil_skew, t),
        pupil_ruff_jitter: lerp(a.pupil_ruff_jitter, b.pupil_ruff_jitter, t),
        iris_twist: lerp(a.iris_twist, b.iris_twist, t),
        iris_pulse_amp: lerp(a.iris_pulse_amp, b.iris_pulse_amp, t),
        iris_pulse_freq: lerp(a.iris_pulse_freq, b.iris_pulse_freq, t),
        iris_caustic: lerp(a.iris_caustic, b.iris_caustic, t),
        flush_color: [
            lerp(a.flush_color[0], b.flush_color[0], t),
            lerp(a.flush_color[1], b.flush_color[1], t),
            lerp(a.flush_color[2], b.flush_color[2], t),
        ],
        flush_amp: lerp(a.flush_amp, b.flush_amp, t),
        sclera_flush: lerp(a.sclera_flush, b.sclera_flush, t),
        warm_glow: lerp(a.warm_glow, b.warm_glow, t),
        sparkle: lerp(a.sparkle, b.sparkle, t),
        tapetum_color: [
            lerp(a.tapetum_color[0], b.tapetum_color[0], t),
            lerp(a.tapetum_color[1], b.tapetum_color[1], t),
            lerp(a.tapetum_color[2], b.tapetum_color[2], t),
        ],
        tapetum_amp: lerp(a.tapetum_amp, b.tapetum_amp, t),
        vein_flush: lerp(a.vein_flush, b.vein_flush, t),
        moisture: lerp(a.moisture, b.moisture, t),
        tear_rate: lerp(a.tear_rate, b.tear_rate, t),
        tremor: lerp(a.tremor, b.tremor, t),
        saccade_speed: lerp(a.saccade_speed, b.saccade_speed, t),
        blink_min: lerp(a.blink_min, b.blink_min, t),
        blink_max: lerp(a.blink_max, b.blink_max, t),
        blink_slow: lerp(a.blink_slow, b.blink_slow, t),
        restlessness: lerp(a.restlessness, b.restlessness, t),
        gaze_bias_x: lerp(a.gaze_bias_x, b.gaze_bias_x, t),
        gaze_bias_y: lerp(a.gaze_bias_y, b.gaze_bias_y, t),
        gaze_jitter: lerp(a.gaze_jitter, b.gaze_jitter, t),
        cilia_flare: lerp(a.cilia_flare, b.cilia_flare, t),
        freeze_on_enter: b.freeze_on_enter,
        enter_tau: b.enter_tau,
        exit_tau: b.exit_tau,
        rage_slit: lerp(a.rage_slit, b.rage_slit, t),
        love_dilation: lerp(a.love_dilation, b.love_dilation, t),
        heart_weight: lerp(a.heart_weight, b.heart_weight, t),
    }
}

pub struct EmotionEngine {
    pub target: EmotionId,
    pub intensity: f32,
    pub current: EmotionProfile,
    pub freeze_remaining: f32,
    /// Preserved from `180-frames-best-eye`: retains the departing emotion's `exit_tau`
    /// while returning to `Neutral`, so slow fades (e.g., Sadness / Love) aren't cut short.
    departing_exit_tau: f32,
    pulse_emotion: Option<EmotionId>,
    pulse_strength: f32,
    pulse_decay_tau: f32,
    hold_elapsed: f32,
}

impl Default for EmotionEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl EmotionEngine {
    pub fn new() -> Self {
        let neutral = emotion_profile(EmotionId::Neutral);
        Self {
            target: EmotionId::Neutral,
            intensity: 0.9,
            departing_exit_tau: neutral.exit_tau,
            current: neutral,
            freeze_remaining: 0.0,
            pulse_emotion: None,
            pulse_strength: 0.0,
            pulse_decay_tau: 1.5,
            hold_elapsed: 0.0,
        }
    }

    pub fn set(&mut self, emotion: EmotionId, intensity: Option<f32>) {
        self.set_with_preview(emotion, intensity, false);
    }

    /// Sets the target emotion; when `is_preview` is true (e.g., hovering an emotion button),
    /// skips `freeze_on_enter` and keeps the auto-return timer intact (fix from `180-frames-best-eye`).
    pub fn set_with_preview(&mut self, emotion: EmotionId, intensity: Option<f32>, is_preview: bool) {
        if let Some(i) = intensity {
            self.intensity = clamp(i, 0.0, 1.0);
        }
        if emotion != self.target {
            if self.target != EmotionId::Neutral {
                self.departing_exit_tau = emotion_profile(self.target).exit_tau;
            }
            self.target = emotion;
            if !is_preview {
                self.hold_elapsed = 0.0;
                let p = emotion_profile(emotion);
                if p.freeze_on_enter > 0.0 && self.intensity > 0.35 {
                    self.freeze_remaining = p.freeze_on_enter * self.intensity;
                }
            }
        }
    }

    pub fn set_immediate(&mut self, emotion: EmotionId, intensity: f32) {
        self.target = emotion;
        self.intensity = clamp(intensity, 0.0, 1.0);
        self.pulse_emotion = None;
        self.pulse_strength = 0.0;
        let neutral = emotion_profile(EmotionId::Neutral);
        let goal = emotion_profile(emotion);
        self.departing_exit_tau = goal.exit_tau;
        self.current = lerp_profile(&neutral, &goal, self.intensity);
    }

    pub fn pulse(&mut self, emotion: EmotionId, strength: f32, decay_sec: f32) {
        self.pulse_emotion = Some(emotion);
        self.pulse_strength = clamp(strength, 0.0, 1.0);
        self.pulse_decay_tau = decay_sec.max(0.2);
    }

    pub fn update(&mut self, dt: f32, auto_return: bool, smoothness: f32) -> bool {
        let mut decayed = false;
        if self.freeze_remaining > 0.0 {
            self.freeze_remaining = (self.freeze_remaining - dt).max(0.0);
        }

        if auto_return && self.target != EmotionId::Neutral && self.target != EmotionId::Dream {
            self.hold_elapsed += dt;
            if self.hold_elapsed > 14.0 {
                self.departing_exit_tau = emotion_profile(self.target).exit_tau;
                self.target = EmotionId::Neutral;
                self.hold_elapsed = 0.0;
                decayed = true;
            }
        }

        let neutral = emotion_profile(EmotionId::Neutral);
        let base_goal = emotion_profile(self.target);
        let mut goal = lerp_profile(&neutral, &base_goal, self.intensity);

        if let Some(pe) = self.pulse_emotion {
            let pp = emotion_profile(pe);
            goal = lerp_profile(&goal, &pp, self.pulse_strength);
            self.pulse_strength = exp_approach(self.pulse_strength, 0.0, dt, self.pulse_decay_tau);
            if self.pulse_strength < 0.015 {
                self.pulse_emotion = None;
                self.pulse_strength = 0.0;
            }
        }

        let sm = clamp(smoothness, 0.3, 2.2);
        let tau = (if self.target == EmotionId::Neutral {
            self.departing_exit_tau
        } else {
            base_goal.enter_tau
        }) * sm;

        let alpha = 1.0 - (-dt / tau.max(0.04)).exp();
        self.current = lerp_profile(&self.current, &goal, alpha);
        decayed
    }
}
