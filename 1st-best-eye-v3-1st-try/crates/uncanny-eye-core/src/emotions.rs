//! 12 emotional states (including the new `StronglyInLove`) and asymmetric-tau transition engine.

use crate::math::{clamp, exp_approach, lerp, lerp_rgb};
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
        rage_slit: 0.0,
        love_dilate: 0.0,
        heart_morph: 0.0,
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
        // Enhanced Love / Affection: dramatic configurable dilation filling almost the entire iris!
        EmotionId::Love => EmotionProfile {
            aperture_open: 1.0,
            aperture_wide: 1.03,
            brow_slant: 0.16,
            lower_lift: 0.28,
            hood_tension: 0.05,
            pupil_size: 0.84,
            human_pupil_size: 0.86,
            pupil_aspect: 1.0,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_ruff_jitter: 0.02,
            love_dilate: 1.0,
            iris_twist: 0.02,
            iris_pulse_amp: 0.10,
            iris_pulse_freq: 0.85,
            iris_caustic: 1.72,
            flush_color: [255.0, 214.0, 174.0],
            flush_amp: 0.26,
            sclera_flush: 0.0,
            warm_glow: 1.0,
            sparkle: 0.92,
            tapetum_color: [244.0, 198.0, 152.0],
            tapetum_amp: 0.36,
            vein_flush: 0.02,
            moisture: 1.28,
            tremor: 0.0,
            saccade_speed: 0.42,
            blink_min: 3.4,
            blink_max: 7.8,
            blink_slow: 2.0,
            restlessness: 0.28,
            gaze_bias_y: -0.01,
            gaze_jitter: 0.01,
            cilia_flare: 0.08,
            enter_tau: 0.62,
            exit_tau: 0.86,
            ..neutral
        },
        // New standalone emotion: Strongly in Love — symmetric pulsing heart-shaped pupil!
        EmotionId::StronglyInLove => EmotionProfile {
            aperture_open: 1.08,
            aperture_wide: 1.04,
            brow_slant: 0.20,
            lower_lift: 0.22,
            hood_tension: 0.04,
            pupil_size: 0.56,
            human_pupil_size: 0.54,
            pupil_aspect: 1.0,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_ruff_jitter: 0.01,
            heart_morph: 1.0,
            iris_twist: 0.04,
            iris_pulse_amp: 0.14,
            iris_pulse_freq: 1.6,
            iris_caustic: 1.68,
            flush_color: [255.0, 164.0, 206.0],
            flush_amp: 0.32,
            sclera_flush: 0.0,
            warm_glow: 0.88,
            sparkle: 1.28,
            tapetum_color: [255.0, 128.0, 182.0],
            tapetum_amp: 0.58,
            vein_flush: 0.02,
            moisture: 1.34,
            tremor: 0.0,
            saccade_speed: 0.38,
            blink_min: 3.6,
            blink_max: 8.4,
            blink_slow: 2.15,
            restlessness: 0.22,
            gaze_bias_y: -0.015,
            gaze_jitter: 0.008,
            cilia_flare: 0.14,
            enter_tau: 0.48,
            exit_tau: 0.78,
            ..neutral
        },
        // Rage: continuous vertical cat-slit constriction on Entity, Masculine, AND Feminine!
        EmotionId::Rage => EmotionProfile {
            aperture_open: 0.84,
            aperture_wide: 1.10,
            aperture_skew: -0.14,
            brow_slant: -0.66,
            lower_lift: 0.44,
            hood_tension: 1.30,
            pupil_size: 0.32,
            human_pupil_size: 0.28,
            pupil_aspect: 0.17,
            pupil_wave: 0.0,
            pupil_pinch: 0.94,
            pupil_skew: 0.03,
            pupil_ruff_jitter: 0.42,
            rage_slit: 1.0,
            iris_twist: 0.46,
            iris_pulse_amp: 0.52,
            iris_pulse_freq: 10.5,
            iris_caustic: 1.22,
            flush_color: [228.0, 52.0, 40.0],
            flush_amp: 0.56,
            sclera_flush: 0.82,
            tapetum_color: [236.0, 92.0, 48.0],
            tapetum_amp: 0.65,
            vein_flush: 1.16,
            moisture: 0.68,
            tremor: 0.76,
            saccade_speed: 2.25,
            blink_min: 5.5,
            blink_max: 13.0,
            blink_slow: 0.55,
            restlessness: 0.48,
            gaze_bias_y: -0.04,
            gaze_jitter: 0.22,
            cilia_flare: 1.20,
            freeze_on_enter: 0.14,
            enter_tau: 0.16,
            exit_tau: 0.68,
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
            pupil_aspect: 0.99,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_ruff_jitter: 0.04,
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
            restlessness: 0.20,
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
            restlessness: 0.70,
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
            sparkle: 0.35,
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
            human_pupil_size: 0.20,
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
    pub fn set_emotion(&mut self, id: EmotionId, intensity: Option<f32>) -> bool {
        let changed = id != self.target;
        self.target = id;
        if let Some(v) = intensity {
            self.intensity = clamp(v, 0.0, 1.0);
        }
        self.hold_timer = 0.0;
        if changed {
            let freeze = emotion_profile(id).freeze_on_enter * self.intensity;
            if freeze > 0.0 {
                self.freeze_remaining = self.freeze_remaining.max(freeze);
            }
        }
        changed
    }

    pub fn snap_to_target(&mut self) {
        let base = emotion_profile(EmotionId::Neutral);
        let meta = emotion_profile(self.target);
        let w = if self.target == EmotionId::Neutral {
            0.0
        } else {
            self.intensity
        };
        self.current = blend_profiles(&base, &meta, w);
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

        let active_target = preview.unwrap_or(self.target);
        if preview.is_none()
            && auto_return
            && self.target != EmotionId::Neutral
            && self.target != EmotionId::Dream
        {
            self.hold_timer += dt;
            if self.hold_timer > 18.0 {
                let tau = 10.0 + (1.0 - clamp(organicity, 0.0, 1.0)) * 8.0;
                self.intensity = exp_approach(self.intensity, 0.0, dt, tau);
                if self.intensity < 0.03 {
                    self.target = EmotionId::Neutral;
                    self.intensity = 0.9;
                    self.hold_timer = 0.0;
                    decayed = true;
                }
            }
        }

        let base = emotion_profile(EmotionId::Neutral);
        let meta = emotion_profile(active_target);
        let w = if active_target == EmotionId::Neutral {
            0.0
        } else {
            self.intensity
        };
        let mut d = blend_profiles(&base, &meta, w);

        if let Some(pid) = self.pulse_emotion {
            if self.pulse_strength > 0.005 {
                let pp = emotion_profile(pid);
                let pw = self.pulse_strength;
                d.aperture_open = lerp(d.aperture_open, pp.aperture_open, pw);
                d.brow_slant = lerp(d.brow_slant, pp.brow_slant, pw);
                d.hood_tension = lerp(d.hood_tension, pp.hood_tension, pw);
                d.pupil_size = lerp(d.pupil_size, pp.pupil_size, pw);
                d.human_pupil_size = lerp(d.human_pupil_size, pp.human_pupil_size, pw);
                d.pupil_aspect = lerp(d.pupil_aspect, pp.pupil_aspect, pw);
                d.pupil_pinch = lerp(d.pupil_pinch, pp.pupil_pinch, pw);
                d.rage_slit = lerp(d.rage_slit, pp.rage_slit, pw);
                d.tremor = d.tremor.max(pp.tremor * pw);
                d.cilia_flare = lerp(d.cilia_flare, pp.cilia_flare, pw);
                d.vein_flush = lerp(d.vein_flush, pp.vein_flush, pw * 0.7);
                d.sclera_flush = d.sclera_flush.max(pp.sclera_flush * pw * 0.75);
                d.flush_amp = d.flush_amp.max(pp.flush_amp * pw);
                d.flush_color = lerp_rgb(d.flush_color, pp.flush_color, pw);
            }
        }

        let sm = clamp(smoothness, 0.25, 2.5);
        let base_tau = if self.pulse_strength > 0.25 {
            0.09
        } else if preview.is_some() {
            meta.enter_tau.min(0.24)
        } else if active_target == EmotionId::Neutral {
            self.current.exit_tau
        } else {
            meta.enter_tau
        };
        let tau = base_tau * sm;
        let fast = tau * 0.78;
        let slow = tau * 1.45;
        let c = &mut self.current;

        c.aperture_open = exp_approach(c.aperture_open, d.aperture_open, dt, fast);
        c.aperture_wide = exp_approach(c.aperture_wide, d.aperture_wide, dt, tau);
        c.aperture_skew = exp_approach(c.aperture_skew, d.aperture_skew, dt, tau);
        c.brow_slant = exp_approach(c.brow_slant, d.brow_slant, dt, fast);
        c.lower_lift = exp_approach(c.lower_lift, d.lower_lift, dt, tau);
        c.hood_tension = exp_approach(c.hood_tension, d.hood_tension, dt, tau);

        c.pupil_size = exp_approach(c.pupil_size, d.pupil_size, dt, fast);
        c.human_pupil_size = exp_approach(c.human_pupil_size, d.human_pupil_size, dt, fast);
        c.pupil_aspect = exp_approach(c.pupil_aspect, d.pupil_aspect, dt, fast);
        c.pupil_wave = exp_approach(c.pupil_wave, d.pupil_wave, dt, tau);
        c.pupil_pinch = exp_approach(c.pupil_pinch, d.pupil_pinch, dt, fast);
        c.pupil_lobes = d.pupil_lobes;
        c.pupil_lobe_amp = exp_approach(c.pupil_lobe_amp, d.pupil_lobe_amp, dt, tau);
        c.pupil_skew = exp_approach(c.pupil_skew, d.pupil_skew, dt, tau);
        c.pupil_ruff_jitter = exp_approach(c.pupil_ruff_jitter, d.pupil_ruff_jitter, dt, tau);

        c.rage_slit = exp_approach(c.rage_slit, d.rage_slit, dt, fast);
        c.love_dilate = exp_approach(c.love_dilate, d.love_dilate, dt, tau);
        c.heart_morph = exp_approach(c.heart_morph, d.heart_morph, dt, tau);

        c.iris_twist = exp_approach(c.iris_twist, d.iris_twist, dt, tau);
        c.iris_pulse_amp = exp_approach(c.iris_pulse_amp, d.iris_pulse_amp, dt, tau);
        c.iris_pulse_freq = exp_approach(c.iris_pulse_freq, d.iris_pulse_freq, dt, tau);
        c.iris_caustic = exp_approach(c.iris_caustic, d.iris_caustic, dt, slow);

        c.flush_amp = exp_approach(c.flush_amp, d.flush_amp, dt, slow);
        c.sclera_flush = exp_approach(c.sclera_flush, d.sclera_flush, dt, slow);
        c.warm_glow = exp_approach(c.warm_glow, d.warm_glow, dt, slow);
        c.sparkle = exp_approach(c.sparkle, d.sparkle, dt, tau);
        c.tapetum_amp = exp_approach(c.tapetum_amp, d.tapetum_amp, dt, slow);
        c.vein_flush = exp_approach(c.vein_flush, d.vein_flush, dt, slow);
        c.moisture = exp_approach(c.moisture, d.moisture, dt, slow);
        c.tear_rate = exp_approach(c.tear_rate, d.tear_rate, dt, slow);

        c.tremor = exp_approach(c.tremor, d.tremor, dt, fast);
        c.saccade_speed = exp_approach(c.saccade_speed, d.saccade_speed, dt, tau);
        c.blink_min = exp_approach(c.blink_min, d.blink_min, dt, slow);
        c.blink_max = exp_approach(c.blink_max, d.blink_max, dt, slow);
        c.blink_slow = exp_approach(c.blink_slow, d.blink_slow, dt, tau);
        c.restlessness = exp_approach(c.restlessness, d.restlessness, dt, tau);
        c.gaze_bias_y = exp_approach(c.gaze_bias_y, d.gaze_bias_y, dt, tau);
        c.gaze_bias_x = exp_approach(c.gaze_bias_x, d.gaze_bias_x, dt, tau);
        c.gaze_jitter = exp_approach(c.gaze_jitter, d.gaze_jitter, dt, fast);
        c.cilia_flare = exp_approach(c.cilia_flare, d.cilia_flare, dt, fast);
        c.flush_color = [
            exp_approach(c.flush_color[0], d.flush_color[0], dt, slow),
            exp_approach(c.flush_color[1], d.flush_color[1], dt, slow),
            exp_approach(c.flush_color[2], d.flush_color[2], dt, slow),
        ];
        c.tapetum_color = [
            exp_approach(c.tapetum_color[0], d.tapetum_color[0], dt, slow),
            exp_approach(c.tapetum_color[1], d.tapetum_color[1], dt, slow),
            exp_approach(c.tapetum_color[2], d.tapetum_color[2], dt, slow),
        ];
        if active_target != EmotionId::Neutral {
            c.exit_tau = meta.exit_tau;
        }
        decayed
    }
}

pub fn blend_profiles(base: &EmotionProfile, meta: &EmotionProfile, w: f32) -> EmotionProfile {
    let t = clamp(w, 0.0, 1.0);
    EmotionProfile {
        aperture_open: lerp(base.aperture_open, meta.aperture_open, t),
        aperture_wide: lerp(base.aperture_wide, meta.aperture_wide, t),
        aperture_skew: lerp(base.aperture_skew, meta.aperture_skew, t),
        brow_slant: lerp(base.brow_slant, meta.brow_slant, t),
        lower_lift: lerp(base.lower_lift, meta.lower_lift, t),
        hood_tension: lerp(base.hood_tension, meta.hood_tension, t),
        pupil_size: lerp(base.pupil_size, meta.pupil_size, t),
        human_pupil_size: lerp(base.human_pupil_size, meta.human_pupil_size, t),
        pupil_aspect: lerp(base.pupil_aspect, meta.pupil_aspect, t),
        pupil_wave: lerp(base.pupil_wave, meta.pupil_wave, t),
        pupil_pinch: lerp(base.pupil_pinch, meta.pupil_pinch, t),
        pupil_lobes: if t > 0.08 && meta.pupil_lobe_amp > 0.0 {
            meta.pupil_lobes
        } else {
            base.pupil_lobes
        },
        pupil_lobe_amp: lerp(base.pupil_lobe_amp, meta.pupil_lobe_amp, t),
        pupil_skew: lerp(base.pupil_skew, meta.pupil_skew, t),
        pupil_ruff_jitter: lerp(base.pupil_ruff_jitter, meta.pupil_ruff_jitter, t),
        rage_slit: lerp(base.rage_slit, meta.rage_slit, t),
        love_dilate: lerp(base.love_dilate, meta.love_dilate, t),
        heart_morph: lerp(base.heart_morph, meta.heart_morph, t),
        iris_twist: lerp(base.iris_twist, meta.iris_twist, t),
        iris_pulse_amp: lerp(base.iris_pulse_amp, meta.iris_pulse_amp, t),
        iris_pulse_freq: lerp(base.iris_pulse_freq, meta.iris_pulse_freq, t),
        iris_caustic: lerp(base.iris_caustic, meta.iris_caustic, t),
        flush_color: if t > 0.01 {
            meta.flush_color
        } else {
            base.flush_color
        },
        flush_amp: lerp(base.flush_amp, meta.flush_amp, t),
        sclera_flush: lerp(base.sclera_flush, meta.sclera_flush, t),
        warm_glow: lerp(base.warm_glow, meta.warm_glow, t),
        sparkle: lerp(base.sparkle, meta.sparkle, t),
        tapetum_color: lerp_rgb(base.tapetum_color, meta.tapetum_color, t),
        tapetum_amp: lerp(base.tapetum_amp, meta.tapetum_amp, t),
        vein_flush: lerp(base.vein_flush, meta.vein_flush, t),
        moisture: lerp(base.moisture, meta.moisture, t),
        tear_rate: lerp(base.tear_rate, meta.tear_rate, t),
        tremor: lerp(base.tremor, meta.tremor, t),
        saccade_speed: lerp(base.saccade_speed, meta.saccade_speed, t),
        blink_min: lerp(base.blink_min, meta.blink_min, t),
        blink_max: lerp(base.blink_max, meta.blink_max, t),
        blink_slow: lerp(base.blink_slow, meta.blink_slow, t),
        restlessness: lerp(base.restlessness, meta.restlessness, t),
        gaze_bias_y: lerp(base.gaze_bias_y, meta.gaze_bias_y, t),
        gaze_bias_x: lerp(base.gaze_bias_x, meta.gaze_bias_x, t),
        gaze_jitter: lerp(base.gaze_jitter, meta.gaze_jitter, t),
        cilia_flare: lerp(base.cilia_flare, meta.cilia_flare, t),
        freeze_on_enter: meta.freeze_on_enter,
        enter_tau: meta.enter_tau,
        exit_tau: meta.exit_tau,
    }
}
