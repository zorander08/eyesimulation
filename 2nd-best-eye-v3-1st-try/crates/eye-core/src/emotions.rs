use crate::math::{clamp, exp_approach, lerp};
use crate::types::{EmotionId, EmotionProfile, Rgb};

pub const EMOTION_PROFILES: [EmotionProfile; EmotionId::COUNT] = [
    // 0: Neutral
    EmotionProfile {
        aperture_open: 1.0,
        aperture_wide: 1.0,
        aperture_skew: 0.0,
        lower_lift: 0.06,
        hood_tension: 0.24,
        brow_lift: 0.0,
        brow_inner_tilt: 0.0,
        pupil_size: 0.38,
        pupil_aspect: 0.94,
        pupil_wave: 0.04,
        pupil_pinch: 0.06,
        pupil_lobes: 0.0,
        pupil_lobe_amp: 0.0,
        pupil_skew: 0.0,
        pupil_ruff_jitter: 0.12,
        iris_twist: 0.06,
        iris_pulse_amp: 0.06,
        iris_pulse_freq: 1.1,
        iris_caustic: 0.72,
        flush_color: [158.0, 152.0, 146.0],
        flush_amp: 0.0,
        sclera_flush: 0.0,
        tapetum_color: [92.0, 132.0, 118.0],
        tapetum_amp: 0.26,
        sparkle: 0.0,
        vein_flush: 0.14,
        moisture: 0.82,
        tear_amount: 0.0,
        tremor: 0.015,
        saccade_speed: 1.0,
        blink_interval: [2.8, 7.2],
        blink_slow: 1.0,
        restlessness: 0.95,
        gaze_bias_y: 0.0,
        gaze_jitter: 0.06,
        cilia_flare: 0.25,
        freeze_on_enter: 0.0,
        enter_tau: 0.55,
        exit_tau: 0.55,
    },
    // 1: Shock
    EmotionProfile {
        aperture_open: 1.32,
        aperture_wide: 1.08,
        aperture_skew: 0.0,
        lower_lift: 0.0,
        hood_tension: 1.15,
        brow_lift: 0.92,
        brow_inner_tilt: 0.25,
        pupil_size: 0.67,
        pupil_aspect: 1.0,
        pupil_wave: 0.0,
        pupil_pinch: 0.0,
        pupil_lobes: 0.0,
        pupil_lobe_amp: 0.0,
        pupil_skew: 0.0,
        pupil_ruff_jitter: 0.36,
        iris_twist: -0.24,
        iris_pulse_amp: 0.42,
        iris_pulse_freq: 8.5,
        iris_caustic: 1.05,
        flush_color: [215.0, 228.0, 245.0],
        flush_amp: 0.34,
        sclera_flush: 0.08,
        tapetum_color: [185.0, 212.0, 232.0],
        tapetum_amp: 0.58,
        sparkle: 0.15,
        vein_flush: 0.42,
        moisture: 0.98,
        tear_amount: 0.0,
        tremor: 0.46,
        saccade_speed: 2.3,
        blink_interval: [7.5, 16.0],
        blink_slow: 0.58,
        restlessness: 0.25,
        gaze_bias_y: -0.02,
        gaze_jitter: 0.14,
        cilia_flare: 1.25,
        freeze_on_enter: 0.85,
        enter_tau: 0.075,
        exit_tau: 0.65,
    },
    // 2: Love
    EmotionProfile {
        aperture_open: 0.92,
        aperture_wide: 1.04,
        aperture_skew: -0.04,
        lower_lift: 0.42,
        hood_tension: 0.06,
        brow_lift: 0.14,
        brow_inner_tilt: 0.22,
        pupil_size: 0.63,
        pupil_aspect: 1.0,
        pupil_wave: 0.0,
        pupil_pinch: 0.0,
        pupil_lobes: 0.0,
        pupil_lobe_amp: 0.0,
        pupil_skew: 0.0,
        pupil_ruff_jitter: 0.04,
        iris_twist: 0.04,
        iris_pulse_amp: 0.12,
        iris_pulse_freq: 0.75,
        iris_caustic: 1.56,
        flush_color: [252.0, 208.0, 174.0],
        flush_amp: 0.26,
        sclera_flush: 0.0,
        tapetum_color: [248.0, 204.0, 158.0],
        tapetum_amp: 0.36,
        sparkle: 0.92,
        vein_flush: 0.03,
        moisture: 1.16,
        tear_amount: 0.0,
        tremor: 0.005,
        saccade_speed: 0.42,
        blink_interval: [3.2, 7.6],
        blink_slow: 1.9,
        restlessness: 0.36,
        gaze_bias_y: 0.0,
        gaze_jitter: 0.015,
        cilia_flare: 0.08,
        freeze_on_enter: 0.0,
        enter_tau: 0.72,
        exit_tau: 0.95,
    },
    // 3: Rage — razor-narrow vertical slit pupil across all anatomies!
    EmotionProfile {
        aperture_open: 0.84,
        aperture_wide: 1.12,
        aperture_skew: -0.18,
        lower_lift: 0.44,
        hood_tension: 1.3,
        brow_lift: -0.68,
        brow_inner_tilt: -0.95,
        pupil_size: 0.28,
        pupil_aspect: 0.20,
        pupil_wave: 0.0,
        pupil_pinch: 0.92,
        pupil_lobes: 0.0,
        pupil_lobe_amp: 0.0,
        pupil_skew: 0.04,
        pupil_ruff_jitter: 0.45,
        iris_twist: 0.46,
        iris_pulse_amp: 0.55,
        iris_pulse_freq: 10.5,
        iris_caustic: 1.15,
        flush_color: [228.0, 56.0, 42.0],
        flush_amp: 0.56,
        sclera_flush: 0.42,
        tapetum_color: [236.0, 92.0, 48.0],
        tapetum_amp: 0.62,
        sparkle: 0.0,
        vein_flush: 1.18,
        moisture: 0.66,
        tear_amount: 0.0,
        tremor: 0.82,
        saccade_speed: 2.25,
        blink_interval: [5.5, 13.0],
        blink_slow: 0.55,
        restlessness: 0.45,
        gaze_bias_y: -0.05,
        gaze_jitter: 0.22,
        cilia_flare: 1.2,
        freeze_on_enter: 0.14,
        enter_tau: 0.14,
        exit_tau: 0.75,
    },
    // 4: Fear
    EmotionProfile {
        aperture_open: 1.34,
        aperture_wide: 0.98,
        aperture_skew: 0.06,
        lower_lift: 0.0,
        hood_tension: 0.76,
        brow_lift: 0.56,
        brow_inner_tilt: 0.78,
        pupil_size: 0.55,
        pupil_aspect: 0.99,
        pupil_wave: 0.0,
        pupil_pinch: 0.0,
        pupil_lobes: 0.0,
        pupil_lobe_amp: 0.0,
        pupil_skew: 0.0,
        pupil_ruff_jitter: 0.12,
        iris_twist: -0.14,
        iris_pulse_amp: 0.24,
        iris_pulse_freq: 7.2,
        iris_caustic: 0.56,
        flush_color: [132.0, 182.0, 214.0],
        flush_amp: 0.22,
        sclera_flush: 0.05,
        tapetum_color: [134.0, 184.0, 218.0],
        tapetum_amp: 0.34,
        sparkle: 0.08,
        vein_flush: 0.28,
        moisture: 0.96,
        tear_amount: 0.0,
        tremor: 0.48,
        saccade_speed: 2.15,
        blink_interval: [1.4, 3.8],
        blink_slow: 0.72,
        restlessness: 2.85,
        gaze_bias_y: -0.01,
        gaze_jitter: 0.84,
        cilia_flare: 0.92,
        freeze_on_enter: 0.16,
        enter_tau: 0.16,
        exit_tau: 0.82,
    },
    // 5: Focus
    EmotionProfile {
        aperture_open: 0.88,
        aperture_wide: 1.06,
        aperture_skew: 0.0,
        lower_lift: 0.24,
        hood_tension: 0.68,
        brow_lift: -0.26,
        brow_inner_tilt: -0.32,
        pupil_size: 0.24,
        pupil_aspect: 0.92,
        pupil_wave: 0.0,
        pupil_pinch: 0.34,
        pupil_lobes: 4.0,
        pupil_lobe_amp: 0.04,
        pupil_skew: 0.0,
        pupil_ruff_jitter: 0.04,
        iris_twist: 0.0,
        iris_pulse_amp: 0.03,
        iris_pulse_freq: 1.8,
        iris_caustic: 0.82,
        flush_color: [212.0, 198.0, 152.0],
        flush_amp: 0.14,
        sclera_flush: 0.0,
        tapetum_color: [152.0, 172.0, 182.0],
        tapetum_amp: 0.36,
        sparkle: 0.05,
        vein_flush: 0.1,
        moisture: 0.76,
        tear_amount: 0.0,
        tremor: 0.0,
        saccade_speed: 1.65,
        blink_interval: [6.0, 14.0],
        blink_slow: 0.8,
        restlessness: 0.22,
        gaze_bias_y: 0.0,
        gaze_jitter: 0.0,
        cilia_flare: 0.42,
        freeze_on_enter: 0.08,
        enter_tau: 0.26,
        exit_tau: 0.5,
    },
    // 6: Disgust
    EmotionProfile {
        aperture_open: 0.66,
        aperture_wide: 1.08,
        aperture_skew: 0.62,
        lower_lift: 0.58,
        hood_tension: 0.92,
        brow_lift: -0.45,
        brow_inner_tilt: -0.58,
        pupil_size: 0.28,
        pupil_aspect: 0.58,
        pupil_wave: 0.46,
        pupil_pinch: 0.42,
        pupil_lobes: 3.0,
        pupil_lobe_amp: 0.1,
        pupil_skew: 0.36,
        pupil_ruff_jitter: 0.52,
        iris_twist: -0.52,
        iris_pulse_amp: 0.26,
        iris_pulse_freq: 3.1,
        iris_caustic: 0.42,
        flush_color: [148.0, 178.0, 76.0],
        flush_amp: 0.3,
        sclera_flush: 0.1,
        tapetum_color: [142.0, 168.0, 78.0],
        tapetum_amp: 0.24,
        sparkle: 0.0,
        vein_flush: 0.36,
        moisture: 0.7,
        tear_amount: 0.0,
        tremor: 0.16,
        saccade_speed: 0.88,
        blink_interval: [2.2, 5.4],
        blink_slow: 1.25,
        restlessness: 0.72,
        gaze_bias_y: 0.1,
        gaze_jitter: 0.14,
        cilia_flare: 0.72,
        freeze_on_enter: 0.0,
        enter_tau: 0.28,
        exit_tau: 0.65,
    },
    // 7: Sadness
    EmotionProfile {
        aperture_open: 0.76,
        aperture_wide: 0.95,
        aperture_skew: -0.34,
        lower_lift: 0.14,
        hood_tension: 0.12,
        brow_lift: -0.02,
        brow_inner_tilt: 0.92,
        pupil_size: 0.48,
        pupil_aspect: 0.94,
        pupil_wave: 0.0,
        pupil_pinch: 0.0,
        pupil_lobes: 0.0,
        pupil_lobe_amp: 0.0,
        pupil_skew: 0.0,
        pupil_ruff_jitter: 0.08,
        iris_twist: -0.08,
        iris_pulse_amp: 0.04,
        iris_pulse_freq: 0.45,
        iris_caustic: 0.56,
        flush_color: [116.0, 152.0, 202.0],
        flush_amp: 0.24,
        sclera_flush: 0.04,
        tapetum_color: [112.0, 148.0, 198.0],
        tapetum_amp: 0.24,
        sparkle: 0.38,
        vein_flush: 0.18,
        moisture: 1.44,
        tear_amount: 1.0,
        tremor: 0.025,
        saccade_speed: 0.28,
        blink_interval: [3.2, 7.8],
        blink_slow: 2.25,
        restlessness: 0.22,
        gaze_bias_y: 0.28,
        gaze_jitter: 0.02,
        cilia_flare: 0.04,
        freeze_on_enter: 0.0,
        enter_tau: 0.95,
        exit_tau: 1.05,
    },
    // 8: Sleepy
    EmotionProfile {
        aperture_open: 0.46,
        aperture_wide: 1.0,
        aperture_skew: -0.06,
        lower_lift: 0.24,
        hood_tension: 0.05,
        brow_lift: -0.18,
        brow_inner_tilt: 0.08,
        pupil_size: 0.44,
        pupil_aspect: 1.0,
        pupil_wave: 0.0,
        pupil_pinch: 0.0,
        pupil_lobes: 0.0,
        pupil_lobe_amp: 0.0,
        pupil_skew: 0.0,
        pupil_ruff_jitter: 0.06,
        iris_twist: -0.04,
        iris_pulse_amp: 0.04,
        iris_pulse_freq: 0.42,
        iris_caustic: 0.36,
        flush_color: [132.0, 122.0, 148.0],
        flush_amp: 0.2,
        sclera_flush: 0.04,
        tapetum_color: [108.0, 102.0, 132.0],
        tapetum_amp: 0.18,
        sparkle: 0.0,
        vein_flush: 0.32,
        moisture: 0.98,
        tear_amount: 0.0,
        tremor: 0.01,
        saccade_speed: 0.32,
        blink_interval: [1.5, 4.0],
        blink_slow: 2.75,
        restlessness: 0.28,
        gaze_bias_y: 0.14,
        gaze_jitter: 0.07,
        cilia_flare: 0.02,
        freeze_on_enter: 0.0,
        enter_tau: 1.1,
        exit_tau: 0.75,
    },
    // 9: Hunt — razor-sharp predator slit across all anatomies!
    EmotionProfile {
        aperture_open: 1.1,
        aperture_wide: 1.1,
        aperture_skew: 0.0,
        lower_lift: 0.16,
        hood_tension: 1.08,
        brow_lift: -0.44,
        brow_inner_tilt: -0.62,
        pupil_size: 0.32,
        pupil_aspect: 0.15,
        pupil_wave: 0.0,
        pupil_pinch: 1.0,
        pupil_lobes: 0.0,
        pupil_lobe_amp: 0.0,
        pupil_skew: 0.0,
        pupil_ruff_jitter: 0.16,
        iris_twist: 0.22,
        iris_pulse_amp: 0.22,
        iris_pulse_freq: 4.8,
        iris_caustic: 1.28,
        flush_color: [218.0, 178.0, 68.0],
        flush_amp: 0.28,
        sclera_flush: 0.04,
        tapetum_color: [228.0, 194.0, 82.0],
        tapetum_amp: 0.72,
        sparkle: 0.18,
        vein_flush: 0.3,
        moisture: 0.86,
        tear_amount: 0.0,
        tremor: 0.06,
        saccade_speed: 2.45,
        blink_interval: [10.0, 22.0],
        blink_slow: 0.52,
        restlessness: 0.32,
        gaze_bias_y: -0.04,
        gaze_jitter: 0.02,
        cilia_flare: 1.1,
        freeze_on_enter: 0.15,
        enter_tau: 0.16,
        exit_tau: 0.7,
    },
    // 10: Dream (REM)
    EmotionProfile {
        aperture_open: 0.0,
        aperture_wide: 0.96,
        aperture_skew: 0.0,
        lower_lift: 0.2,
        hood_tension: 0.08,
        brow_lift: -0.1,
        brow_inner_tilt: 0.04,
        pupil_size: 0.5,
        pupil_aspect: 1.0,
        pupil_wave: 0.0,
        pupil_pinch: 0.0,
        pupil_lobes: 0.0,
        pupil_lobe_amp: 0.0,
        pupil_skew: 0.0,
        pupil_ruff_jitter: 0.08,
        iris_twist: 0.0,
        iris_pulse_amp: 0.1,
        iris_pulse_freq: 0.6,
        iris_caustic: 0.4,
        flush_color: [118.0, 126.0, 178.0],
        flush_amp: 0.18,
        sclera_flush: 0.0,
        tapetum_color: [118.0, 132.0, 188.0],
        tapetum_amp: 0.3,
        sparkle: 0.0,
        vein_flush: 0.1,
        moisture: 0.95,
        tear_amount: 0.0,
        tremor: 0.02,
        saccade_speed: 1.6,
        blink_interval: [12.0, 18.0],
        blink_slow: 3.0,
        restlessness: 1.0,
        gaze_bias_y: -0.14,
        gaze_jitter: 0.02,
        cilia_flare: 0.05,
        freeze_on_enter: 0.0,
        enter_tau: 0.85,
        exit_tau: 0.42,
    },
];

#[inline(always)]
fn blend_rgb(a: Rgb, b: Rgb, t: f32) -> Rgb {
    [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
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
    departing_exit_tau: f32,
    saved_intensity: f32,
    preview_target: Option<(EmotionId, f32)>,
}

impl Default for EmotionEngine {
    fn default() -> Self {
        let neutral = EMOTION_PROFILES[EmotionId::Neutral as usize];
        Self {
            target: EmotionId::Neutral,
            intensity: 0.9,
            current: neutral,
            freeze_remaining: 0.0,
            pulse_emotion: None,
            pulse_strength: 0.0,
            pulse_decay_tau: 0.8,
            hold_timer: 0.0,
            departing_exit_tau: neutral.exit_tau,
            saved_intensity: 0.9,
            preview_target: None,
        }
    }
}

impl EmotionEngine {
    /// Sets target emotion. When `is_preview` is true, hover preview is applied without
    /// triggering startled freezes or resetting the auto-return hold timer.
    pub fn set_emotion(&mut self, id: EmotionId, intensity: Option<f32>, is_preview: bool) -> (bool, f32) {
        if is_preview {
            let eff_int = intensity.map(|v| clamp(v, 0.0, 1.0)).unwrap_or(self.intensity);
            self.preview_target = Some((id, eff_int));
            return (false, 0.0);
        }
        self.preview_target = None;
        let changed = id != self.target;
        if changed && self.target != EmotionId::Neutral {
            // Remember departing emotion's exit_tau (fixes bug where switching to neutral
            // immediately overwrote exit_tau with neutral's shorter 0.55s).
            self.departing_exit_tau = EMOTION_PROFILES[self.target as usize].exit_tau;
        }
        self.target = id;
        if let Some(v) = intensity {
            let cv = clamp(v, 0.0, 1.0);
            self.intensity = cv;
            self.saved_intensity = cv;
        }
        self.hold_timer = 0.0;
        let freeze = if changed {
            EMOTION_PROFILES[id as usize].freeze_on_enter * self.intensity
        } else {
            0.0
        };
        if freeze > 0.0 {
            self.freeze_remaining = self.freeze_remaining.max(freeze);
        }
        (changed, freeze)
    }

    pub fn clear_preview(&mut self) {
        self.preview_target = None;
    }

    pub fn effective_target(&self) -> (EmotionId, f32) {
        self.preview_target.unwrap_or((self.target, self.intensity))
    }

    pub fn set_intensity(&mut self, v: f32) {
        let cv = clamp(v, 0.0, 1.0);
        self.intensity = cv;
        self.saved_intensity = cv;
        self.hold_timer = 0.0;
    }

    pub fn snap_to(&mut self, id: EmotionId, intensity: f32) {
        let cv = clamp(intensity, 0.0, 1.0);
        self.target = id;
        self.intensity = cv;
        self.saved_intensity = cv;
        self.preview_target = None;
        self.freeze_remaining = 0.0;
        let base = EMOTION_PROFILES[EmotionId::Neutral as usize];
        let meta = EMOTION_PROFILES[id as usize];
        let w = if id == EmotionId::Neutral { 0.0 } else { cv };
        self.current = Self::compute_desired(&base, &meta, w);
        self.departing_exit_tau = meta.exit_tau;
    }

    pub fn pulse(&mut self, id: EmotionId, strength: f32, decay_tau: f32) {
        self.pulse_emotion = Some(id);
        self.pulse_strength = clamp(strength, 0.0, 1.0);
        self.pulse_decay_tau = decay_tau.max(0.15);
        let freeze = EMOTION_PROFILES[id as usize].freeze_on_enter * self.pulse_strength;
        if freeze > 0.0 {
            self.freeze_remaining = self.freeze_remaining.max(freeze);
        }
    }

    pub fn compute_desired(base: &EmotionProfile, meta: &EmotionProfile, w: f32) -> EmotionProfile {
        let flush_t = clamp(w * 2.5, 0.0, 1.0);
        EmotionProfile {
            aperture_open: lerp(base.aperture_open, meta.aperture_open, w),
            aperture_wide: lerp(base.aperture_wide, meta.aperture_wide, w),
            aperture_skew: lerp(base.aperture_skew, meta.aperture_skew, w),
            lower_lift: lerp(base.lower_lift, meta.lower_lift, w),
            hood_tension: lerp(base.hood_tension, meta.hood_tension, w),
            brow_lift: lerp(base.brow_lift, meta.brow_lift, w),
            brow_inner_tilt: lerp(base.brow_inner_tilt, meta.brow_inner_tilt, w),
            pupil_size: lerp(base.pupil_size, meta.pupil_size, w),
            pupil_aspect: lerp(base.pupil_aspect, meta.pupil_aspect, w),
            pupil_wave: lerp(base.pupil_wave, meta.pupil_wave, w),
            pupil_pinch: lerp(base.pupil_pinch, meta.pupil_pinch, w),
            pupil_lobe_amp: lerp(base.pupil_lobe_amp, meta.pupil_lobe_amp, w),
            pupil_lobes: if w > 0.08 && meta.pupil_lobe_amp > 0.0 {
                meta.pupil_lobes
            } else {
                base.pupil_lobes
            },
            pupil_skew: lerp(base.pupil_skew, meta.pupil_skew, w),
            pupil_ruff_jitter: lerp(base.pupil_ruff_jitter, meta.pupil_ruff_jitter, w),
            iris_twist: lerp(base.iris_twist, meta.iris_twist, w),
            iris_pulse_amp: lerp(base.iris_pulse_amp, meta.iris_pulse_amp, w),
            iris_pulse_freq: lerp(base.iris_pulse_freq, meta.iris_pulse_freq, w),
            iris_caustic: lerp(base.iris_caustic, meta.iris_caustic, w),
            flush_amp: lerp(base.flush_amp, meta.flush_amp, w),
            sclera_flush: lerp(base.sclera_flush, meta.sclera_flush, w),
            tapetum_amp: lerp(base.tapetum_amp, meta.tapetum_amp, w),
            sparkle: lerp(base.sparkle, meta.sparkle, w),
            vein_flush: lerp(base.vein_flush, meta.vein_flush, w),
            moisture: lerp(base.moisture, meta.moisture, w),
            tear_amount: lerp(base.tear_amount, meta.tear_amount, w),
            tremor: lerp(base.tremor, meta.tremor, w),
            saccade_speed: lerp(base.saccade_speed, meta.saccade_speed, w),
            blink_slow: lerp(base.blink_slow, meta.blink_slow, w),
            restlessness: lerp(base.restlessness, meta.restlessness, w),
            gaze_bias_y: lerp(base.gaze_bias_y, meta.gaze_bias_y, w),
            gaze_jitter: lerp(base.gaze_jitter, meta.gaze_jitter, w),
            cilia_flare: lerp(base.cilia_flare, meta.cilia_flare, w),
            blink_interval: [
                lerp(base.blink_interval[0], meta.blink_interval[0], w),
                lerp(base.blink_interval[1], meta.blink_interval[1], w),
            ],
            flush_color: blend_rgb(base.flush_color, meta.flush_color, flush_t),
            tapetum_color: blend_rgb(base.tapetum_color, meta.tapetum_color, w),
            freeze_on_enter: meta.freeze_on_enter,
            enter_tau: meta.enter_tau,
            exit_tau: meta.exit_tau,
        }
    }

    pub fn update(&mut self, dt: f32, auto_return: bool, organicity: f32, smoothness: f32) -> bool {
        let mut decayed = false;
        if self.freeze_remaining > 0.0 {
            self.freeze_remaining = (self.freeze_remaining - dt).max(0.0);
        }

        if self.pulse_strength > 0.004 {
            self.pulse_strength = exp_approach(self.pulse_strength, 0.0, dt, self.pulse_decay_tau);
        } else {
            self.pulse_strength = 0.0;
            self.pulse_emotion = None;
        }

        if self.preview_target.is_none()
            && auto_return
            && self.target != EmotionId::Neutral
            && self.target != EmotionId::Dream
        {
            self.hold_timer += dt;
            if self.hold_timer > 18.0 {
                self.intensity = exp_approach(self.intensity, 0.0, dt, 10.0 + (1.0 - organicity) * 8.0);
                if self.intensity < 0.03 {
                    self.departing_exit_tau = EMOTION_PROFILES[self.target as usize].exit_tau;
                    self.target = EmotionId::Neutral;
                    self.intensity = self.saved_intensity.max(0.2);
                    self.hold_timer = 0.0;
                    decayed = true;
                }
            }
        }

        let (eff_id, eff_int) = self.effective_target();
        let base = EMOTION_PROFILES[EmotionId::Neutral as usize];
        let meta = EMOTION_PROFILES[eff_id as usize];
        let w = if eff_id == EmotionId::Neutral { 0.0 } else { eff_int };
        let mut d = Self::compute_desired(&base, &meta, w);

        if let Some(pid) = self.pulse_emotion {
            if self.pulse_strength > 0.005 {
                let pp = &EMOTION_PROFILES[pid as usize];
                let pw = self.pulse_strength;
                d.aperture_open = lerp(d.aperture_open, pp.aperture_open, pw);
                d.hood_tension = lerp(d.hood_tension, pp.hood_tension, pw);
                d.brow_lift = lerp(d.brow_lift, pp.brow_lift, pw);
                d.brow_inner_tilt = lerp(d.brow_inner_tilt, pp.brow_inner_tilt, pw);
                d.pupil_size = lerp(d.pupil_size, pp.pupil_size, pw);
                d.pupil_aspect = lerp(d.pupil_aspect, pp.pupil_aspect, pw);
                d.pupil_pinch = lerp(d.pupil_pinch, pp.pupil_pinch, pw);
                d.pupil_ruff_jitter = lerp(d.pupil_ruff_jitter, pp.pupil_ruff_jitter, pw);
                d.tremor = d.tremor.max(pp.tremor * pw);
                d.cilia_flare = lerp(d.cilia_flare, pp.cilia_flare, pw);
                d.vein_flush = lerp(d.vein_flush, pp.vein_flush, pw * 0.7);
                d.sclera_flush = lerp(d.sclera_flush, pp.sclera_flush, pw * 0.7);
                d.flush_amp = d.flush_amp.max(pp.flush_amp * pw);
                d.flush_color = blend_rgb(d.flush_color, pp.flush_color, pw);
            }
        }

        let sm = clamp(smoothness, 0.25, 2.5);
        let base_tau = if self.pulse_strength > 0.25 {
            0.09
        } else if eff_id == EmotionId::Neutral {
            self.departing_exit_tau
        } else {
            meta.enter_tau
        };
        let tau = base_tau * sm;
        let fast = tau * 0.78;
        let slow = tau * 1.6;
        let c = &mut self.current;

        c.aperture_open = exp_approach(c.aperture_open, d.aperture_open, dt, fast);
        c.aperture_wide = exp_approach(c.aperture_wide, d.aperture_wide, dt, fast);
        c.aperture_skew = exp_approach(c.aperture_skew, d.aperture_skew, dt, tau);
        c.lower_lift = exp_approach(c.lower_lift, d.lower_lift, dt, fast);
        c.hood_tension = exp_approach(c.hood_tension, d.hood_tension, dt, tau);
        c.brow_lift = exp_approach(c.brow_lift, d.brow_lift, dt, fast);
        c.brow_inner_tilt = exp_approach(c.brow_inner_tilt, d.brow_inner_tilt, dt, fast);
        c.pupil_size = exp_approach(c.pupil_size, d.pupil_size, dt, fast);
        c.pupil_aspect = exp_approach(c.pupil_aspect, d.pupil_aspect, dt, tau * 0.88);
        c.pupil_wave = exp_approach(c.pupil_wave, d.pupil_wave, dt, tau * 1.1);
        c.pupil_pinch = exp_approach(c.pupil_pinch, d.pupil_pinch, dt, tau * 0.92);
        c.pupil_lobe_amp = exp_approach(c.pupil_lobe_amp, d.pupil_lobe_amp, dt, tau * 1.2);
        if d.pupil_lobe_amp > 0.01 && (c.pupil_lobe_amp < 0.015 || (d.pupil_lobes - c.pupil_lobes).abs() < 0.01) {
            c.pupil_lobes = d.pupil_lobes;
        }
        c.pupil_skew = exp_approach(c.pupil_skew, d.pupil_skew, dt, tau);
        c.pupil_ruff_jitter = exp_approach(c.pupil_ruff_jitter, d.pupil_ruff_jitter, dt, fast);
        c.iris_twist = exp_approach(c.iris_twist, d.iris_twist, dt, tau * 1.2);
        c.iris_pulse_amp = exp_approach(c.iris_pulse_amp, d.iris_pulse_amp, dt, tau);
        c.iris_pulse_freq = exp_approach(c.iris_pulse_freq, d.iris_pulse_freq, dt, tau);
        c.iris_caustic = exp_approach(c.iris_caustic, d.iris_caustic, dt, slow);
        c.flush_amp = exp_approach(c.flush_amp, d.flush_amp, dt, slow);
        c.sclera_flush = exp_approach(c.sclera_flush, d.sclera_flush, dt, slow);
        c.tapetum_amp = exp_approach(c.tapetum_amp, d.tapetum_amp, dt, slow);
        c.sparkle = exp_approach(c.sparkle, d.sparkle, dt, slow);
        c.vein_flush = exp_approach(c.vein_flush, d.vein_flush, dt, slow * 1.35);
        c.moisture = exp_approach(c.moisture, d.moisture, dt, slow * 1.5);
        c.tear_amount = exp_approach(c.tear_amount, d.tear_amount, dt, slow * 1.8);
        c.tremor = exp_approach(c.tremor, d.tremor, dt, fast);
        c.saccade_speed = exp_approach(c.saccade_speed, d.saccade_speed, dt, tau);
        c.blink_slow = exp_approach(c.blink_slow, d.blink_slow, dt, tau);
        c.restlessness = exp_approach(c.restlessness, d.restlessness, dt, slow);
        c.gaze_bias_y = exp_approach(c.gaze_bias_y, d.gaze_bias_y, dt, slow);
        c.gaze_jitter = exp_approach(c.gaze_jitter, d.gaze_jitter, dt, tau);
        c.cilia_flare = exp_approach(c.cilia_flare, d.cilia_flare, dt, fast);
        c.blink_interval = d.blink_interval;
        if eff_id != EmotionId::Neutral {
            c.exit_tau = meta.exit_tau;
            self.departing_exit_tau = meta.exit_tau;
        }

        for i in 0..3 {
            c.flush_color[i] = exp_approach(c.flush_color[i], d.flush_color[i], dt, slow);
            c.tapetum_color[i] = exp_approach(c.tapetum_color[i], d.tapetum_color[i], dt, slow);
        }

        decayed
    }

    pub fn departing_exit_tau(&self) -> f32 {
        self.departing_exit_tau
    }
}
