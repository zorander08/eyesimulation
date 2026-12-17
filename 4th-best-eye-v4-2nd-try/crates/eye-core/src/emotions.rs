//! 12 emotional states (including upgraded Love, Rage slit weight, and new Strongly in Love)
//! with smooth asymmetric transitions, intensity scaling, transient pulses, and static previews.

use crate::math::{clamp, exp_approach, lerp};
use crate::types::{EmotionId, EmotionProfile, EyeConfig, EyePose, TearDrop, MAX_TEARS};

pub fn emotion_profile(id: EmotionId) -> EmotionProfile {
    let neutral = EmotionProfile {
        aperture_open: 1.0,
        aperture_wide: 1.0,
        aperture_skew: 0.0,
        brow_lift: 0.0,
        brow_inner_tilt: 0.0,
        inner_lift: 0.0,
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
        rage_weight: 0.0,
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
        blink_min: 2.8,
        blink_max: 7.0,
        blink_slow: 1.0,
        restlessness: 0.9,
        gaze_bias_y: 0.0,
        gaze_bias_x: 0.0,
        gaze_jitter: 0.05,
        cilia_flare: 0.25,
        freeze_on_enter: 0.0,
        enter_tau: 0.5,
        exit_tau: 0.5,
    };

    match id {
        EmotionId::Neutral => neutral,
        EmotionId::Shock => EmotionProfile {
            aperture_open: 1.32,
            aperture_wide: 1.07,
            brow_lift: 0.92,
            brow_inner_tilt: 0.25,
            inner_lift: 0.12,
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
            sparkle: 0.15,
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
        EmotionId::Love => EmotionProfile {
            aperture_open: 1.0,
            aperture_wide: 1.04,
            brow_lift: 0.14,
            brow_inner_tilt: 0.22,
            inner_lift: 0.06,
            lower_lift: 0.30,
            hood_tension: 0.06,
            pupil_size: 0.78, // further boosted dynamically by love_dilation_max & love_weight!
            human_pupil_size: 0.78,
            pupil_aspect: 1.0,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_ruff_jitter: 0.02,
            love_weight: 1.0,
            iris_twist: 0.02,
            iris_pulse_amp: 0.08,
            iris_pulse_freq: 0.85,
            iris_caustic: 1.62,
            flush_color: [255.0, 214.0, 168.0], // warm champagne-gold — never inflamed red!
            flush_amp: 0.20,
            sclera_flush: 0.0,
            warm_glow: 0.96,
            sparkle: 0.95,
            tapetum_color: [244.0, 198.0, 148.0],
            tapetum_amp: 0.45,
            vein_flush: 0.0, // crystal-clear sclera
            moisture: 1.24,
            tremor: 0.0,
            saccade_speed: 0.42,
            blink_min: 3.2,
            blink_max: 7.6,
            blink_slow: 1.9,
            restlessness: 0.32,
            gaze_bias_y: -0.01,
            gaze_jitter: 0.012,
            cilia_flare: 0.08,
            enter_tau: 0.62,
            exit_tau: 0.88,
            ..neutral
        },
        EmotionId::StronglyInLove => EmotionProfile {
            aperture_open: 1.12,
            aperture_wide: 1.05,
            brow_lift: 0.24,
            brow_inner_tilt: 0.28,
            inner_lift: 0.10,
            lower_lift: 0.24,
            hood_tension: 0.04,
            pupil_size: 0.56,
            human_pupil_size: 0.54,
            pupil_aspect: 1.0,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_ruff_jitter: 0.0,
            love_weight: 0.25,
            heart_weight: 1.0,
            iris_twist: 0.0,
            iris_pulse_amp: 0.16,
            iris_pulse_freq: 1.55,
            iris_caustic: 1.65,
            flush_color: [255.0, 148.0, 196.0], // soft luminous rose aura in iris/skin blush only
            flush_amp: 0.26,
            sclera_flush: 0.0, // pristine clean sclera!
            warm_glow: 1.0,
            sparkle: 1.18,
            tapetum_color: [255.0, 128.0, 178.0],
            tapetum_amp: 0.55,
            vein_flush: 0.0,
            moisture: 1.32,
            tremor: 0.0,
            saccade_speed: 0.38,
            blink_min: 3.4,
            blink_max: 8.2,
            blink_slow: 2.05,
            restlessness: 0.24,
            gaze_bias_y: -0.01,
            gaze_jitter: 0.01,
            cilia_flare: 0.14,
            enter_tau: 0.42,
            exit_tau: 0.78,
            ..neutral
        },
        EmotionId::Rage => EmotionProfile {
            aperture_open: 0.84,
            aperture_wide: 1.10,
            aperture_skew: -0.14,
            brow_lift: -0.68,
            brow_inner_tilt: -0.95,
            inner_lift: -0.45,
            lower_lift: 0.44,
            hood_tension: 1.30,
            pupil_size: 0.33,
            human_pupil_size: 0.34, // vertical slit elongates cleanly inside iris
            pupil_aspect: 0.18,
            pupil_wave: 0.0,
            pupil_pinch: 0.94,
            pupil_skew: 0.03,
            pupil_ruff_jitter: 0.44,
            rage_weight: 1.0,
            iris_twist: 0.46,
            iris_pulse_amp: 0.52,
            iris_pulse_freq: 10.5,
            iris_caustic: 1.18,
            flush_color: [228.0, 52.0, 40.0],
            flush_amp: 0.56,
            sclera_flush: 0.82,
            tapetum_color: [236.0, 92.0, 48.0],
            tapetum_amp: 0.65,
            vein_flush: 1.16,
            moisture: 0.68,
            tremor: 0.82,
            saccade_speed: 2.25,
            blink_min: 5.5,
            blink_max: 13.0,
            blink_slow: 0.55,
            restlessness: 0.48,
            gaze_bias_y: -0.04,
            gaze_jitter: 0.24,
            cilia_flare: 1.20,
            freeze_on_enter: 0.14,
            enter_tau: 0.16,
            exit_tau: 0.72,
            ..neutral
        },
        EmotionId::Fear => EmotionProfile {
            aperture_open: 1.26,
            aperture_wide: 0.98,
            brow_lift: 0.56,
            brow_inner_tilt: 0.78,
            inner_lift: 0.28,
            lower_lift: -0.06,
            hood_tension: 0.86,
            pupil_size: 0.64,
            human_pupil_size: 0.63,
            pupil_aspect: 1.0,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_ruff_jitter: 0.03, // crisp clean round pupil!
            iris_twist: -0.08,
            iris_pulse_amp: 0.18,
            iris_pulse_freq: 6.4,
            iris_caustic: 0.58,
            flush_color: [132.0, 178.0, 214.0],
            flush_amp: 0.18,
            sclera_flush: 0.08,
            sparkle: 0.08,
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
            brow_lift: -0.26,
            brow_inner_tilt: -0.32,
            inner_lift: -0.08,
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
            sparkle: 0.05,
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
            exit_tau: 0.5,
            ..neutral
        },
        EmotionId::Disgust => EmotionProfile {
            aperture_open: 0.68,
            aperture_wide: 1.06,
            aperture_skew: 0.66,
            brow_lift: -0.45,
            brow_inner_tilt: -0.58,
            inner_lift: -0.22,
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
            gaze_bias_y: 0.08,
            gaze_bias_x: -0.14,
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
            brow_lift: -0.02,
            brow_inner_tilt: 0.92,
            inner_lift: 0.88,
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
            sparkle: 0.38,
            tapetum_color: [108.0, 148.0, 198.0],
            tapetum_amp: 0.24,
            vein_flush: 0.24,
            moisture: 1.44,
            tear_rate: 1.0,
            tremor: 0.015,
            saccade_speed: 0.30,
            blink_min: 3.2,
            blink_max: 7.6,
            blink_slow: 2.3,
            restlessness: 0.22,
            gaze_bias_y: 0.25,
            gaze_bias_x: -0.09,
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
            brow_lift: -0.18,
            brow_inner_tilt: 0.08,
            inner_lift: 0.05,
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
            brow_lift: -0.44,
            brow_inner_tilt: -0.62,
            inner_lift: -0.34,
            lower_lift: 0.26,
            hood_tension: 1.06,
            pupil_size: 0.36,
            human_pupil_size: 0.22,
            pupil_aspect: 0.15,
            pupil_wave: 0.0,
            pupil_pinch: 1.0,
            pupil_ruff_jitter: 0.14,
            rage_weight: 0.35, // subtle focused slit narrowing during hunt
            iris_twist: 0.20,
            iris_pulse_amp: 0.16,
            iris_pulse_freq: 4.4,
            iris_caustic: 1.32,
            flush_color: [228.0, 188.0, 68.0],
            flush_amp: 0.26,
            sclera_flush: 0.04,
            sparkle: 0.18,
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
            brow_lift: -0.10,
            brow_inner_tilt: 0.04,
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
            tremor: 0.015,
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

pub struct EmotionEngine {
    pub target: EmotionId,
    pub intensity: f32,
    pub current: EmotionProfile,
    pub freeze_remaining: f32,
    pulse_emotion: Option<EmotionId>,
    pulse_strength: f32,
    pulse_decay_tau: f32,
    hold_timer: f32,
}

impl Default for EmotionEngine {
    fn default() -> Self {
        Self {
            target: EmotionId::Neutral,
            intensity: 0.9,
            current: emotion_profile(EmotionId::Neutral),
            freeze_remaining: 0.0,
            pulse_emotion: None,
            pulse_strength: 0.0,
            pulse_decay_tau: 0.8,
            hold_timer: 0.0,
        }
    }
}

impl EmotionEngine {
    pub fn set_emotion(&mut self, id: EmotionId, intensity: Option<f32>) -> (bool, f32) {
        let changed = id != self.target;
        self.target = id;
        if let Some(v) = intensity {
            self.intensity = clamp(v, 0.0, 1.0);
        }
        self.hold_timer = 0.0;
        let freeze = if changed {
            emotion_profile(id).freeze_on_enter * self.intensity
        } else {
            0.0
        };
        if freeze > 0.0 {
            self.freeze_remaining = self.freeze_remaining.max(freeze);
        }
        (changed, freeze)
    }

    pub fn snap_to(&mut self, id: EmotionId, intensity: f32) {
        self.target = id;
        self.intensity = clamp(intensity, 0.0, 1.0);
        self.current = blend_profiles(
            &emotion_profile(EmotionId::Neutral),
            &emotion_profile(id),
            if id == EmotionId::Neutral {
                0.0
            } else {
                self.intensity
            },
        );
        self.hold_timer = 0.0;
    }

    pub fn pulse(&mut self, id: EmotionId, strength: f32, decay_tau: f32) {
        self.pulse_emotion = Some(id);
        self.pulse_strength = clamp(strength, 0.0, 1.0);
        self.pulse_decay_tau = decay_tau.max(0.15);
        let freeze = emotion_profile(id).freeze_on_enter * self.pulse_strength;
        if freeze > 0.0 {
            self.freeze_remaining = self.freeze_remaining.max(freeze);
        }
    }

    pub fn update(
        &mut self,
        dt: f32,
        auto_return: bool,
        organicity: f32,
        smoothness: f32,
        preview: Option<EmotionId>,
    ) -> bool {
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

        let active = preview.unwrap_or(self.target);
        if preview.is_none()
            && auto_return
            && self.target != EmotionId::Neutral
            && self.target != EmotionId::Dream
        {
            self.hold_timer += dt;
            if self.hold_timer > 18.0 {
                self.intensity = exp_approach(
                    self.intensity,
                    0.0,
                    dt,
                    10.0 + (1.0 - clamp(organicity, 0.0, 1.0)) * 8.0,
                );
                if self.intensity < 0.03 {
                    self.target = EmotionId::Neutral;
                    self.intensity = 0.9;
                    self.hold_timer = 0.0;
                    decayed = true;
                }
            }
        }

        let base = emotion_profile(EmotionId::Neutral);
        let meta = emotion_profile(active);
        let w = if active == EmotionId::Neutral {
            0.0
        } else {
            self.intensity
        };
        let mut d = blend_profiles(&base, &meta, w);

        if let Some(pe) = self.pulse_emotion {
            if self.pulse_strength > 0.005 {
                let pp = emotion_profile(pe);
                let pw = self.pulse_strength;
                d.aperture_open = lerp(d.aperture_open, pp.aperture_open, pw);
                d.brow_lift = lerp(d.brow_lift, pp.brow_lift, pw);
                d.brow_inner_tilt = lerp(d.brow_inner_tilt, pp.brow_inner_tilt, pw);
                d.inner_lift = lerp(d.inner_lift, pp.inner_lift, pw);
                d.hood_tension = lerp(d.hood_tension, pp.hood_tension, pw);
                d.pupil_size = lerp(d.pupil_size, pp.pupil_size, pw);
                d.human_pupil_size = lerp(d.human_pupil_size, pp.human_pupil_size, pw);
                d.pupil_aspect = lerp(d.pupil_aspect, pp.pupil_aspect, pw);
                d.pupil_pinch = lerp(d.pupil_pinch, pp.pupil_pinch, pw);
                d.rage_weight = d.rage_weight.max(pp.rage_weight * pw);
                d.love_weight = d.love_weight.max(pp.love_weight * pw);
                d.heart_weight = d.heart_weight.max(pp.heart_weight * pw);
                d.tremor = d.tremor.max(pp.tremor * pw);
                d.cilia_flare = d.cilia_flare.max(pp.cilia_flare * pw);
            }
        }

        let sm = clamp(smoothness, 0.3, 2.2);
        let fast = (if active == EmotionId::Neutral {
            meta.exit_tau
        } else {
            meta.enter_tau
        }) * sm;
        let slow = fast * 1.45;
        let c = &mut self.current;

        c.aperture_open = exp_approach(c.aperture_open, d.aperture_open, dt, fast);
        c.aperture_wide = exp_approach(c.aperture_wide, d.aperture_wide, dt, fast);
        c.aperture_skew = exp_approach(c.aperture_skew, d.aperture_skew, dt, fast);
        c.brow_lift = exp_approach(c.brow_lift, d.brow_lift, dt, fast);
        c.brow_inner_tilt = exp_approach(c.brow_inner_tilt, d.brow_inner_tilt, dt, fast);
        c.inner_lift = exp_approach(c.inner_lift, d.inner_lift, dt, fast);
        c.lower_lift = exp_approach(c.lower_lift, d.lower_lift, dt, fast);
        c.hood_tension = exp_approach(c.hood_tension, d.hood_tension, dt, fast);

        c.pupil_size = exp_approach(c.pupil_size, d.pupil_size, dt, fast);
        c.human_pupil_size = exp_approach(c.human_pupil_size, d.human_pupil_size, dt, fast);
        c.pupil_aspect = exp_approach(c.pupil_aspect, d.pupil_aspect, dt, fast);
        c.pupil_wave = exp_approach(c.pupil_wave, d.pupil_wave, dt, fast);
        c.pupil_pinch = exp_approach(c.pupil_pinch, d.pupil_pinch, dt, fast);
        c.pupil_lobes = d.pupil_lobes;
        c.pupil_lobe_amp = exp_approach(c.pupil_lobe_amp, d.pupil_lobe_amp, dt, fast);
        c.pupil_skew = exp_approach(c.pupil_skew, d.pupil_skew, dt, fast);
        c.pupil_ruff_jitter = exp_approach(c.pupil_ruff_jitter, d.pupil_ruff_jitter, dt, fast);

        c.rage_weight = exp_approach(c.rage_weight, d.rage_weight, dt, fast * 0.9);
        c.love_weight = exp_approach(c.love_weight, d.love_weight, dt, fast * 1.1);
        c.heart_weight = exp_approach(c.heart_weight, d.heart_weight, dt, fast * 0.95);

        c.iris_twist = exp_approach(c.iris_twist, d.iris_twist, dt, slow);
        c.iris_pulse_amp = exp_approach(c.iris_pulse_amp, d.iris_pulse_amp, dt, fast);
        c.iris_pulse_freq = exp_approach(c.iris_pulse_freq, d.iris_pulse_freq, dt, fast);
        c.iris_caustic = exp_approach(c.iris_caustic, d.iris_caustic, dt, slow);

        for ch in 0..3 {
            c.flush_color[ch] = exp_approach(c.flush_color[ch], d.flush_color[ch], dt, slow);
            c.tapetum_color[ch] = exp_approach(c.tapetum_color[ch], d.tapetum_color[ch], dt, slow);
        }
        c.flush_amp = exp_approach(c.flush_amp, d.flush_amp, dt, slow);
        c.sclera_flush = exp_approach(c.sclera_flush, d.sclera_flush, dt, slow);
        c.warm_glow = exp_approach(c.warm_glow, d.warm_glow, dt, slow);
        c.sparkle = exp_approach(c.sparkle, d.sparkle, dt, slow);
        c.tapetum_amp = exp_approach(c.tapetum_amp, d.tapetum_amp, dt, slow);

        c.vein_flush = exp_approach(c.vein_flush, d.vein_flush, dt, slow * 1.15);
        c.moisture = exp_approach(c.moisture, d.moisture, dt, slow * 1.3);
        c.tear_rate = exp_approach(c.tear_rate, d.tear_rate, dt, slow * 1.4);

        c.tremor = exp_approach(c.tremor, d.tremor, dt, fast);
        c.saccade_speed = exp_approach(c.saccade_speed, d.saccade_speed, dt, fast);
        c.blink_min = exp_approach(c.blink_min, d.blink_min, dt, fast);
        c.blink_max = exp_approach(c.blink_max, d.blink_max, dt, fast);
        c.blink_slow = exp_approach(c.blink_slow, d.blink_slow, dt, fast);
        c.restlessness = exp_approach(c.restlessness, d.restlessness, dt, fast);
        c.gaze_bias_y = exp_approach(c.gaze_bias_y, d.gaze_bias_y, dt, slow);
        c.gaze_bias_x = exp_approach(c.gaze_bias_x, d.gaze_bias_x, dt, slow);
        c.gaze_jitter = exp_approach(c.gaze_jitter, d.gaze_jitter, dt, fast);
        c.cilia_flare = exp_approach(c.cilia_flare, d.cilia_flare, dt, fast);
        decayed
    }
}

pub fn blend_profiles(a: &EmotionProfile, b: &EmotionProfile, w: f32) -> EmotionProfile {
    let t = clamp(w, 0.0, 1.0);
    EmotionProfile {
        aperture_open: lerp(a.aperture_open, b.aperture_open, t),
        aperture_wide: lerp(a.aperture_wide, b.aperture_wide, t),
        aperture_skew: lerp(a.aperture_skew, b.aperture_skew, t),
        brow_lift: lerp(a.brow_lift, b.brow_lift, t),
        brow_inner_tilt: lerp(a.brow_inner_tilt, b.brow_inner_tilt, t),
        inner_lift: lerp(a.inner_lift, b.inner_lift, t),
        lower_lift: lerp(a.lower_lift, b.lower_lift, t),
        hood_tension: lerp(a.hood_tension, b.hood_tension, t),
        pupil_size: lerp(a.pupil_size, b.pupil_size, t),
        human_pupil_size: lerp(a.human_pupil_size, b.human_pupil_size, t),
        pupil_aspect: lerp(a.pupil_aspect, b.pupil_aspect, t),
        pupil_wave: lerp(a.pupil_wave, b.pupil_wave, t),
        pupil_pinch: lerp(a.pupil_pinch, b.pupil_pinch, t),
        pupil_lobes: if t > 0.08 && b.pupil_lobe_amp > 0.0 {
            b.pupil_lobes
        } else {
            a.pupil_lobes
        },
        pupil_lobe_amp: lerp(a.pupil_lobe_amp, b.pupil_lobe_amp, t),
        pupil_skew: lerp(a.pupil_skew, b.pupil_skew, t),
        pupil_ruff_jitter: lerp(a.pupil_ruff_jitter, b.pupil_ruff_jitter, t),
        rage_weight: lerp(a.rage_weight, b.rage_weight, t),
        love_weight: lerp(a.love_weight, b.love_weight, t),
        heart_weight: lerp(a.heart_weight, b.heart_weight, t),
        iris_twist: lerp(a.iris_twist, b.iris_twist, t),
        iris_pulse_amp: lerp(a.iris_pulse_amp, b.iris_pulse_amp, t),
        iris_pulse_freq: lerp(a.iris_pulse_freq, b.iris_pulse_freq, t),
        iris_caustic: lerp(a.iris_caustic, b.iris_caustic, t),
        flush_color: if t > 0.01 {
            b.flush_color
        } else {
            a.flush_color
        },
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
        gaze_bias_y: lerp(a.gaze_bias_y, b.gaze_bias_y, t),
        gaze_bias_x: lerp(a.gaze_bias_x, b.gaze_bias_x, t),
        gaze_jitter: lerp(a.gaze_jitter, b.gaze_jitter, t),
        cilia_flare: lerp(a.cilia_flare, b.cilia_flare, t),
        freeze_on_enter: b.freeze_on_enter,
        enter_tau: b.enter_tau,
        exit_tau: b.exit_tau,
    }
}

pub fn empty_tear() -> TearDrop {
    TearDrop {
        anchor_t: 0.3,
        x_offset: 0.0,
        y_offset: 0.0,
        vy: 0.0,
        radius: 0.06,
        swell: 0.0,
        detached: false,
        phase: 0.0,
        alpha: 0.0,
    }
}

/// Deterministic static pose used for crisp live thumbnail previews & regression tests.
pub fn build_static_pose(config: &EyeConfig, emotion_override: Option<EmotionId>) -> EyePose {
    let em = emotion_override.unwrap_or(config.emotion);
    let w = if em == EmotionId::Neutral {
        0.0
    } else {
        clamp(config.intensity, 0.0, 1.0)
    };
    let profile = blend_profiles(
        &emotion_profile(EmotionId::Neutral),
        &emotion_profile(em),
        w,
    );
    let is_human = config.anatomy.is_human();
    let mut base_pupil = if is_human {
        profile.human_pupil_size
    } else {
        profile.pupil_size
    };

    // Apply Love dilation smoothly
    let lw = profile.love_weight * clamp(config.pupil_reactions.love_dilation_intensity, 0.0, 1.0);
    if lw > 0.005 {
        let max_r = clamp(config.pupil_reactions.love_dilation_max, 0.55, 0.95);
        base_pupil = lerp(base_pupil, max_r, lw);
    }

    let is_dream = em == EmotionId::Dream;
    let is_sad = em == EmotionId::Sadness;
    let mut tears = [empty_tear(); MAX_TEARS];
    let mut tear_count = 0;
    if is_sad {
        tears[0] = TearDrop {
            anchor_t: if is_human { 0.30 } else { 0.46 },
            x_offset: -0.02,
            y_offset: 0.24,
            vy: 0.22,
            radius: 0.068,
            swell: 1.0,
            detached: true,
            phase: 0.6,
            alpha: 1.0,
        };
        tear_count = 1;
    }

    EyePose {
        time: 1.4,
        yaw: match em {
            EmotionId::Disgust => -0.26,
            EmotionId::Fear => 0.22,
            EmotionId::Sadness => -0.06,
            _ => 0.0,
        },
        pitch: match em {
            EmotionId::Sadness => 0.14,
            EmotionId::Sleepy => 0.08,
            _ => -0.01,
        },
        vel_yaw: 0.0,
        vel_pitch: 0.0,
        lid: if is_dream { 0.0 } else { 1.0 },
        profile,
        pupil: clamp(base_pupil * config.pupil_scale, 0.12, 0.95),
        moisture: profile.moisture,
        tear_pool: if is_sad { 0.90 } else { 0.0 },
        tear_count,
        tears,
        exposure: 0.76 + config.light * 0.40,
        flinch: 0.0,
        breath: 0.0,
        pulse_phase: 0.4,
        tremor_x: 0.0,
        tremor_y: 0.0,
        intensity: config.intensity,
    }
}
