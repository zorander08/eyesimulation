//! All 12 emotional states (including `StronglyInLove`, Rage cat-slit, and Love dilation)
//! plus the asymmetric smooth-blending `EmotionEngine`.

use crate::math::{clamp, exp_approach, lerp};
use crate::types::{EmotionId, EmotionProfile, PupilShapeMode};

pub fn emotion_profile(id: EmotionId) -> EmotionProfile {
    match id {
        EmotionId::Neutral => EmotionProfile {
            aperture_open: 1.0,
            aperture_wide: 1.0,
            aperture_skew: 0.0,
            lower_lift: 0.06,
            hood_tension: 0.24,
            brow_lift: 0.0,
            brow_inner_tilt: 0.0,
            inner_lift: 0.0,
            pupil_size: 0.38,
            pupil_aspect: 0.94,
            pupil_wave: 0.04,
            pupil_pinch: 0.06,
            pupil_lobes: 0.0,
            pupil_lobe_amp: 0.0,
            pupil_skew: 0.0,
            pupil_ruff_jitter: 0.12,
            rage_slit: 0.0,
            love_dilate: 0.0,
            heart_blend: 0.0,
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
            blink_min: 2.8,
            blink_max: 7.2,
            blink_slow: 1.0,
            restlessness: 0.95,
            gaze_bias_y: 0.0,
            gaze_jitter: 0.06,
            cilia_flare: 0.25,
            freeze_on_enter: 0.0,
            enter_tau: 0.55,
            exit_tau: 0.55,
        },
        EmotionId::Shock => EmotionProfile {
            aperture_open: 1.32,
            aperture_wide: 1.08,
            aperture_skew: 0.0,
            lower_lift: 0.0,
            hood_tension: 1.15,
            brow_lift: 0.92,
            brow_inner_tilt: 0.25,
            inner_lift: 0.2,
            pupil_size: 0.67,
            pupil_aspect: 1.0,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_lobes: 0.0,
            pupil_lobe_amp: 0.0,
            pupil_skew: 0.0,
            pupil_ruff_jitter: 0.36,
            rage_slit: 0.0,
            love_dilate: 0.0,
            heart_blend: 0.0,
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
            blink_min: 7.5,
            blink_max: 16.0,
            blink_slow: 0.58,
            restlessness: 0.25,
            gaze_bias_y: -0.02,
            gaze_jitter: 0.14,
            cilia_flare: 1.25,
            freeze_on_enter: 0.85,
            enter_tau: 0.075,
            exit_tau: 0.65,
        },
        EmotionId::Love => EmotionProfile {
            aperture_open: 0.95,
            aperture_wide: 1.04,
            aperture_skew: -0.03,
            lower_lift: 0.38,
            hood_tension: 0.05,
            brow_lift: 0.18,
            brow_inner_tilt: 0.24,
            inner_lift: 0.16,
            pupil_size: 0.78, // boosted dramatically toward `config.love_pupil_max` via `love_dilate`
            pupil_aspect: 1.0,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_lobes: 0.0,
            pupil_lobe_amp: 0.0,
            pupil_skew: 0.0,
            pupil_ruff_jitter: 0.02,
            rage_slit: 0.0,
            love_dilate: 1.0,
            heart_blend: 0.0,
            iris_twist: 0.03,
            iris_pulse_amp: 0.12,
            iris_pulse_freq: 0.75,
            iris_caustic: 1.65,
            flush_color: [252.0, 214.0, 184.0], // warm golden-peach glow (zero inflammation!)
            flush_amp: 0.22,
            sclera_flush: 0.0, // strictly pristine white sclera
            tapetum_color: [248.0, 206.0, 168.0],
            tapetum_amp: 0.34,
            sparkle: 1.05,
            vein_flush: 0.0, // completely suppress redness/capillaries
            moisture: 1.24,
            tear_amount: 0.0,
            tremor: 0.004,
            saccade_speed: 0.38,
            blink_min: 3.4,
            blink_max: 7.8,
            blink_slow: 2.0,
            restlessness: 0.3,
            gaze_bias_y: 0.0,
            gaze_jitter: 0.012,
            cilia_flare: 0.06,
            freeze_on_enter: 0.0,
            enter_tau: 0.65,
            exit_tau: 0.92,
        },
        EmotionId::StronglyInLove => EmotionProfile {
            aperture_open: 1.06,
            aperture_wide: 1.05,
            aperture_skew: -0.02,
            lower_lift: 0.26,
            hood_tension: 0.04,
            brow_lift: 0.28,
            brow_inner_tilt: 0.32,
            inner_lift: 0.22,
            pupil_size: 0.56,
            pupil_aspect: 1.0,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_lobes: 0.0,
            pupil_lobe_amp: 0.0,
            pupil_skew: 0.0,
            pupil_ruff_jitter: 0.0,
            rage_slit: 0.0,
            love_dilate: 0.25,
            heart_blend: 1.0, // true symmetric geometric heart pupil!
            iris_twist: 0.04,
            iris_pulse_amp: 0.18,
            iris_pulse_freq: 1.35,
            iris_caustic: 1.72,
            flush_color: [255.0, 168.0, 206.0], // luminous soft romantic rose-pink glow
            flush_amp: 0.26,
            sclera_flush: 0.0, // pure luminous sclera, zero irritation
            tapetum_color: [255.0, 130.0, 182.0],
            tapetum_amp: 0.52,
            sparkle: 1.35, // radiant dreamy anime starlight sparkles
            vein_flush: 0.0,
            moisture: 1.32,
            tear_amount: 0.0,
            tremor: 0.008,
            saccade_speed: 0.44,
            blink_min: 3.6,
            blink_max: 8.4,
            blink_slow: 1.85,
            restlessness: 0.24,
            gaze_bias_y: -0.01,
            gaze_jitter: 0.015,
            cilia_flare: 0.14,
            freeze_on_enter: 0.0,
            enter_tau: 0.42,
            exit_tau: 0.85,
        },
        EmotionId::Rage => EmotionProfile {
            aperture_open: 0.84,
            aperture_wide: 1.12,
            aperture_skew: -0.18,
            lower_lift: 0.44,
            hood_tension: 1.3,
            brow_lift: -0.68,
            brow_inner_tilt: -0.95,
            inner_lift: -0.78,
            pupil_size: 0.28,
            pupil_aspect: 0.18,
            pupil_wave: 0.0,
            pupil_pinch: 0.96,
            pupil_lobes: 0.0,
            pupil_lobe_amp: 0.0,
            pupil_skew: 0.02,
            pupil_ruff_jitter: 0.35,
            rage_slit: 1.0, // full vertical cat-slit geometry for Entity, Masculine & Feminine!
            love_dilate: 0.0,
            heart_blend: 0.0,
            iris_twist: 0.46,
            iris_pulse_amp: 0.55,
            iris_pulse_freq: 10.5,
            iris_caustic: 1.15,
            flush_color: [228.0, 56.0, 42.0],
            flush_amp: 0.54,
            sclera_flush: 0.38,
            tapetum_color: [236.0, 92.0, 48.0],
            tapetum_amp: 0.62,
            sparkle: 0.0,
            vein_flush: 1.16,
            moisture: 0.66,
            tear_amount: 0.0,
            tremor: 0.78,
            saccade_speed: 2.25,
            blink_min: 5.5,
            blink_max: 13.0,
            blink_slow: 0.55,
            restlessness: 0.45,
            gaze_bias_y: -0.05,
            gaze_jitter: 0.22,
            cilia_flare: 1.2,
            freeze_on_enter: 0.14,
            enter_tau: 0.14,
            exit_tau: 0.75,
        },
        EmotionId::Fear => EmotionProfile {
            aperture_open: 1.34,
            aperture_wide: 0.98,
            aperture_skew: 0.06,
            lower_lift: 0.0,
            hood_tension: 0.76,
            brow_lift: 0.56,
            brow_inner_tilt: 0.78,
            inner_lift: 0.56,
            pupil_size: 0.55, // crisp dilated round pupil (no shapeless blotch)
            pupil_aspect: 1.0,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_lobes: 0.0,
            pupil_lobe_amp: 0.0,
            pupil_skew: 0.0,
            pupil_ruff_jitter: 0.08,
            rage_slit: 0.0,
            love_dilate: 0.0,
            heart_blend: 0.0,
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
            blink_min: 1.4,
            blink_max: 3.8,
            blink_slow: 0.72,
            restlessness: 2.85,
            gaze_bias_y: -0.01,
            gaze_jitter: 0.84,
            cilia_flare: 0.92,
            freeze_on_enter: 0.16,
            enter_tau: 0.16,
            exit_tau: 0.82,
        },
        EmotionId::Focus => EmotionProfile {
            aperture_open: 0.88,
            aperture_wide: 1.06,
            aperture_skew: 0.0,
            lower_lift: 0.24,
            hood_tension: 0.68,
            brow_lift: -0.26,
            brow_inner_tilt: -0.32,
            inner_lift: -0.24,
            pupil_size: 0.24,
            pupil_aspect: 0.92,
            pupil_wave: 0.0,
            pupil_pinch: 0.34,
            pupil_lobes: 4.0,
            pupil_lobe_amp: 0.04,
            pupil_skew: 0.0,
            pupil_ruff_jitter: 0.04,
            rage_slit: 0.0,
            love_dilate: 0.0,
            heart_blend: 0.0,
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
            blink_min: 6.0,
            blink_max: 14.0,
            blink_slow: 0.8,
            restlessness: 0.22,
            gaze_bias_y: 0.0,
            gaze_jitter: 0.0,
            cilia_flare: 0.42,
            freeze_on_enter: 0.08,
            enter_tau: 0.26,
            exit_tau: 0.5,
        },
        EmotionId::Disgust => EmotionProfile {
            aperture_open: 0.66,
            aperture_wide: 1.08,
            aperture_skew: 0.62,
            lower_lift: 0.58,
            hood_tension: 0.92,
            brow_lift: -0.45,
            brow_inner_tilt: -0.58,
            inner_lift: -0.42,
            pupil_size: 0.28,
            pupil_aspect: 0.58,
            pupil_wave: 0.46,
            pupil_pinch: 0.42,
            pupil_lobes: 3.0,
            pupil_lobe_amp: 0.1,
            pupil_skew: 0.36,
            pupil_ruff_jitter: 0.52,
            rage_slit: 0.0,
            love_dilate: 0.0,
            heart_blend: 0.0,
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
            blink_min: 2.2,
            blink_max: 5.4,
            blink_slow: 1.25,
            restlessness: 0.72,
            gaze_bias_y: 0.1,
            gaze_jitter: 0.14,
            cilia_flare: 0.72,
            freeze_on_enter: 0.0,
            enter_tau: 0.28,
            exit_tau: 0.65,
        },
        EmotionId::Sadness => EmotionProfile {
            aperture_open: 0.76,
            aperture_wide: 0.95,
            aperture_skew: -0.34,
            lower_lift: 0.14,
            hood_tension: 0.12,
            brow_lift: -0.02,
            brow_inner_tilt: 0.92,
            inner_lift: 0.88,
            pupil_size: 0.48,
            pupil_aspect: 0.94,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_lobes: 0.0,
            pupil_lobe_amp: 0.0,
            pupil_skew: 0.0,
            pupil_ruff_jitter: 0.08,
            rage_slit: 0.0,
            love_dilate: 0.0,
            heart_blend: 0.0,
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
            blink_min: 3.2,
            blink_max: 7.8,
            blink_slow: 2.25,
            restlessness: 0.22,
            gaze_bias_y: 0.28,
            gaze_jitter: 0.02,
            cilia_flare: 0.04,
            freeze_on_enter: 0.0,
            enter_tau: 0.95,
            exit_tau: 1.05,
        },
        EmotionId::Sleepy => EmotionProfile {
            aperture_open: 0.48,
            aperture_wide: 1.0,
            aperture_skew: -0.08,
            lower_lift: 0.24,
            hood_tension: 0.05,
            brow_lift: -0.14,
            brow_inner_tilt: 0.1,
            inner_lift: 0.06,
            pupil_size: 0.44,
            pupil_aspect: 1.04,
            pupil_wave: 0.04,
            pupil_pinch: 0.0,
            pupil_lobes: 0.0,
            pupil_lobe_amp: 0.0,
            pupil_skew: 0.0,
            pupil_ruff_jitter: 0.06,
            rage_slit: 0.0,
            love_dilate: 0.0,
            heart_blend: 0.0,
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
            blink_min: 1.5,
            blink_max: 4.0,
            blink_slow: 2.75,
            restlessness: 0.28,
            gaze_bias_y: 0.14,
            gaze_jitter: 0.07,
            cilia_flare: 0.02,
            freeze_on_enter: 0.0,
            enter_tau: 1.1,
            exit_tau: 0.75,
        },
        EmotionId::Hunt => EmotionProfile {
            aperture_open: 1.1,
            aperture_wide: 1.1,
            aperture_skew: 0.0,
            lower_lift: 0.16,
            hood_tension: 1.08,
            brow_lift: -0.44,
            brow_inner_tilt: -0.62,
            inner_lift: -0.48,
            pupil_size: 0.32,
            pupil_aspect: 0.15,
            pupil_wave: 0.0,
            pupil_pinch: 1.0,
            pupil_lobes: 0.0,
            pupil_lobe_amp: 0.0,
            pupil_skew: 0.0,
            pupil_ruff_jitter: 0.16,
            rage_slit: 0.65,
            love_dilate: 0.0,
            heart_blend: 0.0,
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
            blink_min: 10.0,
            blink_max: 22.0,
            blink_slow: 0.52,
            restlessness: 0.32,
            gaze_bias_y: -0.04,
            gaze_jitter: 0.02,
            cilia_flare: 1.1,
            freeze_on_enter: 0.15,
            enter_tau: 0.16,
            exit_tau: 0.7,
        },
        EmotionId::Dream => EmotionProfile {
            aperture_open: 0.0,
            aperture_wide: 0.96,
            aperture_skew: 0.0,
            lower_lift: 0.2,
            hood_tension: 0.08,
            brow_lift: -0.1,
            brow_inner_tilt: 0.04,
            inner_lift: 0.0,
            pupil_size: 0.5,
            pupil_aspect: 1.0,
            pupil_wave: 0.0,
            pupil_pinch: 0.0,
            pupil_lobes: 0.0,
            pupil_lobe_amp: 0.0,
            pupil_skew: 0.0,
            pupil_ruff_jitter: 0.08,
            rage_slit: 0.0,
            love_dilate: 0.0,
            heart_blend: 0.0,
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
            blink_min: 12.0,
            blink_max: 18.0,
            blink_slow: 3.0,
            restlessness: 1.0,
            gaze_bias_y: -0.14,
            gaze_jitter: 0.02,
            cilia_flare: 0.05,
            freeze_on_enter: 0.0,
            enter_tau: 0.85,
            exit_tau: 0.42,
        },
    }
}

fn lerp_profile(a: &EmotionProfile, b: &EmotionProfile, w: f32) -> EmotionProfile {
    EmotionProfile {
        aperture_open: lerp(a.aperture_open, b.aperture_open, w),
        aperture_wide: lerp(a.aperture_wide, b.aperture_wide, w),
        aperture_skew: lerp(a.aperture_skew, b.aperture_skew, w),
        lower_lift: lerp(a.lower_lift, b.lower_lift, w),
        hood_tension: lerp(a.hood_tension, b.hood_tension, w),
        brow_lift: lerp(a.brow_lift, b.brow_lift, w),
        brow_inner_tilt: lerp(a.brow_inner_tilt, b.brow_inner_tilt, w),
        inner_lift: lerp(a.inner_lift, b.inner_lift, w),
        pupil_size: lerp(a.pupil_size, b.pupil_size, w),
        pupil_aspect: lerp(a.pupil_aspect, b.pupil_aspect, w),
        pupil_wave: lerp(a.pupil_wave, b.pupil_wave, w),
        pupil_pinch: lerp(a.pupil_pinch, b.pupil_pinch, w),
        pupil_lobes: if w > 0.08 && b.pupil_lobe_amp > 0.0 {
            b.pupil_lobes
        } else {
            a.pupil_lobes
        },
        pupil_lobe_amp: lerp(a.pupil_lobe_amp, b.pupil_lobe_amp, w),
        pupil_skew: lerp(a.pupil_skew, b.pupil_skew, w),
        pupil_ruff_jitter: lerp(a.pupil_ruff_jitter, b.pupil_ruff_jitter, w),
        rage_slit: lerp(a.rage_slit, b.rage_slit, w),
        love_dilate: lerp(a.love_dilate, b.love_dilate, w),
        heart_blend: lerp(a.heart_blend, b.heart_blend, w),
        iris_twist: lerp(a.iris_twist, b.iris_twist, w),
        iris_pulse_amp: lerp(a.iris_pulse_amp, b.iris_pulse_amp, w),
        iris_pulse_freq: lerp(a.iris_pulse_freq, b.iris_pulse_freq, w),
        iris_caustic: lerp(a.iris_caustic, b.iris_caustic, w),
        flush_color: if w > 0.01 {
            b.flush_color
        } else {
            a.flush_color
        },
        flush_amp: lerp(a.flush_amp, b.flush_amp, w),
        sclera_flush: lerp(a.sclera_flush, b.sclera_flush, w),
        tapetum_color: [
            lerp(a.tapetum_color[0], b.tapetum_color[0], w),
            lerp(a.tapetum_color[1], b.tapetum_color[1], w),
            lerp(a.tapetum_color[2], b.tapetum_color[2], w),
        ],
        tapetum_amp: lerp(a.tapetum_amp, b.tapetum_amp, w),
        sparkle: lerp(a.sparkle, b.sparkle, w),
        vein_flush: lerp(a.vein_flush, b.vein_flush, w),
        moisture: lerp(a.moisture, b.moisture, w),
        tear_amount: lerp(a.tear_amount, b.tear_amount, w),
        tremor: lerp(a.tremor, b.tremor, w),
        saccade_speed: lerp(a.saccade_speed, b.saccade_speed, w),
        blink_min: lerp(a.blink_min, b.blink_min, w),
        blink_max: lerp(a.blink_max, b.blink_max, w),
        blink_slow: lerp(a.blink_slow, b.blink_slow, w),
        restlessness: lerp(a.restlessness, b.restlessness, w),
        gaze_bias_y: lerp(a.gaze_bias_y, b.gaze_bias_y, w),
        gaze_jitter: lerp(a.gaze_jitter, b.gaze_jitter, w),
        cilia_flare: lerp(a.cilia_flare, b.cilia_flare, w),
        freeze_on_enter: b.freeze_on_enter,
        enter_tau: b.enter_tau,
        exit_tau: b.exit_tau,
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
    pub fn set_emotion(&mut self, id: EmotionId, intensity: Option<f32>) -> (bool, f32) {
        let changed = self.target != id;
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
        self.hold_timer = 0.0;
        let base = emotion_profile(EmotionId::Neutral);
        let meta = emotion_profile(id);
        let w = if id == EmotionId::Neutral {
            0.0
        } else {
            self.intensity
        };
        self.current = lerp_profile(&base, &meta, w);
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
        if auto_return && self.target != EmotionId::Neutral && self.target != EmotionId::Dream {
            self.hold_timer += dt;
            if self.hold_timer > 18.0 {
                self.intensity =
                    exp_approach(self.intensity, 0.0, dt, 10.0 + (1.0 - organicity) * 8.0);
                if self.intensity < 0.03 {
                    self.target = EmotionId::Neutral;
                    self.intensity = 0.9;
                    self.hold_timer = 0.0;
                    decayed = true;
                }
            }
        }

        let base = emotion_profile(EmotionId::Neutral);
        let meta = emotion_profile(self.target);
        let w = if self.target == EmotionId::Neutral {
            0.0
        } else {
            self.intensity
        };
        let mut d = lerp_profile(&base, &meta, w);

        if let (Some(pe), pw) = (self.pulse_emotion, self.pulse_strength) {
            if pw > 0.005 {
                let pp = emotion_profile(pe);
                d.aperture_open = lerp(d.aperture_open, pp.aperture_open, pw);
                d.hood_tension = lerp(d.hood_tension, pp.hood_tension, pw);
                d.brow_lift = lerp(d.brow_lift, pp.brow_lift, pw);
                d.brow_inner_tilt = lerp(d.brow_inner_tilt, pp.brow_inner_tilt, pw);
                d.pupil_size = lerp(d.pupil_size, pp.pupil_size, pw);
                d.pupil_aspect = lerp(d.pupil_aspect, pp.pupil_aspect, pw);
                d.pupil_pinch = lerp(d.pupil_pinch, pp.pupil_pinch, pw);
                d.rage_slit = lerp(d.rage_slit, pp.rage_slit, pw);
                d.tremor = d.tremor.max(pp.tremor * pw);
                d.cilia_flare = lerp(d.cilia_flare, pp.cilia_flare, pw);
                d.vein_flush = lerp(d.vein_flush, pp.vein_flush, pw * 0.7);
                d.sclera_flush = lerp(d.sclera_flush, pp.sclera_flush, pw * 0.7);
                d.flush_amp = d.flush_amp.max(pp.flush_amp * pw);
                for k in 0..3 {
                    d.flush_color[k] = lerp(d.flush_color[k], pp.flush_color[k], pw);
                }
            }
        }

        let sm = clamp(smoothness, 0.25, 2.5);
        let base_tau = if self.pulse_strength > 0.25 {
            0.09
        } else if self.target == EmotionId::Neutral {
            self.current.exit_tau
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
        c.inner_lift = exp_approach(c.inner_lift, d.inner_lift, dt, fast);
        c.pupil_size = exp_approach(c.pupil_size, d.pupil_size, dt, fast);
        c.pupil_aspect = exp_approach(c.pupil_aspect, d.pupil_aspect, dt, tau * 0.9);
        c.pupil_wave = exp_approach(c.pupil_wave, d.pupil_wave, dt, tau * 1.1);
        c.pupil_pinch = exp_approach(c.pupil_pinch, d.pupil_pinch, dt, tau);
        c.pupil_lobe_amp = exp_approach(c.pupil_lobe_amp, d.pupil_lobe_amp, dt, tau * 1.2);
        if d.pupil_lobe_amp > 0.01
            && (c.pupil_lobe_amp < 0.015 || (d.pupil_lobes - c.pupil_lobes).abs() < 0.1)
        {
            c.pupil_lobes = d.pupil_lobes;
        }
        c.pupil_skew = exp_approach(c.pupil_skew, d.pupil_skew, dt, tau);
        c.pupil_ruff_jitter = exp_approach(c.pupil_ruff_jitter, d.pupil_ruff_jitter, dt, fast);
        c.rage_slit = exp_approach(c.rage_slit, d.rage_slit, dt, tau * 0.85);
        c.love_dilate = exp_approach(c.love_dilate, d.love_dilate, dt, tau * 0.95);
        c.heart_blend = exp_approach(c.heart_blend, d.heart_blend, dt, tau * 0.85);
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
        c.blink_min = d.blink_min;
        c.blink_max = d.blink_max;
        c.blink_slow = exp_approach(c.blink_slow, d.blink_slow, dt, tau);
        c.restlessness = exp_approach(c.restlessness, d.restlessness, dt, slow);
        c.gaze_bias_y = exp_approach(c.gaze_bias_y, d.gaze_bias_y, dt, slow);
        c.gaze_jitter = exp_approach(c.gaze_jitter, d.gaze_jitter, dt, tau);
        c.cilia_flare = exp_approach(c.cilia_flare, d.cilia_flare, dt, fast);
        c.exit_tau = meta.exit_tau;
        for k in 0..3 {
            c.flush_color[k] = exp_approach(c.flush_color[k], d.flush_color[k], dt, slow);
            c.tapetum_color[k] = exp_approach(c.tapetum_color[k], d.tapetum_color[k], dt, slow);
        }
        decayed
    }
}

pub fn describe_pupil_shape(
    p: &EmotionProfile,
    is_human: bool,
    override_mode: PupilShapeMode,
    heart_enabled: bool,
    rage_slit_enabled: bool,
) -> &'static str {
    if override_mode == PupilShapeMode::Heart || (heart_enabled && p.heart_blend > 0.38) {
        return "сердце";
    }
    match override_mode {
        PupilShapeMode::Round => return "круглый",
        PupilShapeMode::Ovoid => return "овал",
        PupilShapeMode::Slit => return "щель",
        PupilShapeMode::Diamond => return "ромб",
        PupilShapeMode::WBar => return "W-волна",
        PupilShapeMode::Heart => return "сердце",
        PupilShapeMode::Auto => {}
    }
    if rage_slit_enabled && p.rage_slit > 0.4 {
        return "кошачья щель";
    }
    if is_human {
        if p.love_dilate > 0.35 || p.pupil_size > 0.6 {
            "расширенный"
        } else if p.pupil_size < 0.28 {
            "собранный"
        } else {
            "круглый"
        }
    } else if p.pupil_wave > 0.35 && p.pupil_aspect > 1.35 {
        "W-волна"
    } else if p.pupil_aspect < 0.38 && p.pupil_pinch > 0.5 {
        "щель"
    } else if p.pupil_pinch > 0.28 && p.pupil_lobes >= 3.5 {
        "ромб"
    } else if p.pupil_skew.abs() > 0.2 {
        "косой"
    } else if p.pupil_size > 0.54 {
        "расширенный"
    } else if p.pupil_size < 0.28 {
        "точечный"
    } else {
        "овал"
    }
}
