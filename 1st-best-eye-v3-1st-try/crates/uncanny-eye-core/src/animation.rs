//! Animation engine: spring-driven saccades, microsaccades, blinks, pupillary light reflex,
//! hippus, dramatic `Love` dilation, heartbeat pulse for `StronglyInLove`, and tear physics.

use crate::anatomy::{aperture_at, FeminineRig};
use crate::behavior::BehaviorEngine;
use crate::emotions::{blend_profiles, emotion_profile, EmotionEngine};
use crate::math::{clamp, exp_approach, lerp, smoother, Rng, TAU};
use crate::types::{
    AnatomyId, EmotionId, EyeConfig, EyePose, PupilShapeKind, PupilShapeMode, TearDrop,
};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum BlinkPhase {
    Idle,
    Closing,
    Hold,
    Opening,
}

#[derive(Clone, Debug)]
pub struct AnimationEngine {
    pub emotions: EmotionEngine,
    pub behavior: BehaviorEngine,
    pub rng: Rng,

    pub time: f32,
    pub blink_count: u32,
    pub paused: bool,

    pub yaw: f32,
    pub pitch: f32,
    pub vel_yaw: f32,
    pub vel_pitch: f32,
    pub pupil: f32,
    pub lid: f32,

    moisture: f32,
    flinch: f32,
    pulse_phase: f32,
    heart_phase: f32,
    breath_phase: f32,

    blink_phase: BlinkPhase,
    blink_t: f32,
    blink_closing: f32,
    blink_hold: f32,
    blink_opening: f32,
    blink_depth: f32,
    blink_lid: f32,
    queued_blinks: u8,
    queued_slow: f32,

    pub tear_pool: f32,
    tears: [Option<TearDrop>; 3],
    tear_cooldown: f32,
    blink_just_closed: bool,

    micro_x: f32,
    micro_y: f32,
    next_micro: f32,

    boot_start: f32,
    booted: bool,
}

impl AnimationEngine {
    pub fn new(seed: u64) -> Self {
        Self {
            emotions: EmotionEngine::default(),
            behavior: BehaviorEngine::default(),
            rng: Rng::new(seed),
            time: 0.0,
            blink_count: 0,
            paused: false,
            yaw: 0.01,
            pitch: 0.03,
            vel_yaw: 0.0,
            vel_pitch: 0.0,
            pupil: 0.37,
            lid: 0.0,
            moisture: 0.88,
            flinch: 0.0,
            pulse_phase: 0.0,
            heart_phase: 0.0,
            breath_phase: 0.0,
            blink_phase: BlinkPhase::Idle,
            blink_t: 0.0,
            blink_closing: 0.09,
            blink_hold: 0.04,
            blink_opening: 0.22,
            blink_depth: 1.0,
            blink_lid: 1.0,
            queued_blinks: 0,
            queued_slow: 1.0,
            tear_pool: 0.0,
            tears: [None, None, None],
            tear_cooldown: 0.8,
            blink_just_closed: false,
            micro_x: 0.0,
            micro_y: 0.0,
            next_micro: 0.45,
            boot_start: 0.0,
            booted: false,
        }
    }

    pub fn reboot(&mut self) {
        self.boot_start = self.time;
        self.booted = false;
        self.lid = 0.0;
    }

    pub fn blink(&mut self, depth: f32, slow: f32) {
        if self.blink_phase != BlinkPhase::Idle {
            self.queued_blinks = (self.queued_blinks + 1).min(2);
            self.queued_slow = slow;
            return;
        }
        let s = slow * self.emotions.current.blink_slow * self.rng.range(0.86, 1.18);
        self.blink_phase = BlinkPhase::Closing;
        self.blink_t = 0.0;
        self.blink_depth = clamp(depth, 0.25, 1.0);
        self.blink_closing = self.rng.range(0.06, 0.10) * s.sqrt();
        let sleepy_extra = if self.emotions.target == EmotionId::Sleepy && self.rng.chance(0.34) {
            self.rng.range(0.24, 0.90)
        } else {
            0.0
        };
        self.blink_hold = self.rng.range(0.014, 0.06) * s + sleepy_extra;
        self.blink_opening = self.rng.range(0.14, 0.25) * s;
        self.blink_count = self.blink_count.saturating_add(1);
    }

    pub fn startle(&mut self, strength: f32) {
        let s = clamp(strength, 0.2, 1.2);
        self.flinch = s;
        self.emotions.pulse(EmotionId::Shock, s.min(1.0), 0.72);
    }

    pub fn poke(&mut self) {
        self.flinch = 1.0;
        self.blink(1.0, 0.65);
        self.emotions.pulse(EmotionId::Rage, 0.65, 1.15);
    }

    pub fn clear_tears(&mut self) {
        self.tears = [None, None, None];
    }

    pub fn trigger_tear(&mut self, config: &EyeConfig) {
        self.tear_pool = self.tear_pool.max(0.92);
        self.moisture = self.moisture.max(1.4);
        self.spawn_tear(config, true);
    }

    fn spawn_tear(&mut self, config: &EyeConfig, immediate: bool) {
        let Some(slot) = self.tears.iter().position(|t| t.is_none()) else {
            return;
        };
        let is_human = config.anatomy.is_human();
        let anchor_t = if is_human {
            if self.rng.chance(0.68) {
                self.rng.range(0.21, 0.34)
            } else {
                self.rng.range(0.56, 0.72)
            }
        } else {
            self.rng.range(0.36, 0.62)
        };
        let probe = self.snapshot_pose(config, 0.0, 0.0, 0.0);
        let params = config.active_params();
        let rig = if config.anatomy == AnatomyId::Feminine {
            Some(FeminineRig::build(params, &probe))
        } else {
            None
        };
        let mid_ap = aperture_at(0.0, &probe, config.anatomy, params, rig.as_ref());
        let ox = lerp(mid_ap.left_x, mid_ap.right_x, anchor_t);
        let ap = aperture_at(ox, &probe, config.anatomy, params, rig.as_ref());
        let oy = ap.lower + 0.015;
        let radius = self.rng.range(0.056, 0.076);
        let phase = self.rng.range(0.0, TAU);
        self.tears[slot] = Some(TearDrop {
            anchor_t,
            x: ox,
            drop_y: if immediate { 0.04 } else { 0.0 },
            vy: if immediate { 0.08 } else { 0.0 },
            radius,
            detached: immediate,
            cling: if immediate { 1.0 } else { 0.0 },
            phase,
            alpha: 1.0,
            origin_x: ox,
            origin_y: oy,
            trail_alpha: 0.92,
        });
    }

    fn update_tears(&mut self, dt: f32, config: &EyeConfig, tear_rate: f32, probe: &EyePose) {
        if tear_rate > 0.04 {
            let target_pool = clamp(0.45 + tear_rate * 0.58, 0.0, 1.0);
            self.tear_pool = exp_approach(self.tear_pool, target_pool, dt, 1.55);
            self.tear_cooldown -= dt * (0.55 + tear_rate * 0.65);
            let active_count = self.tears.iter().filter(|t| t.is_some()).count();
            let has_clinging = self
                .tears
                .iter()
                .any(|t| matches!(t, Some(d) if !d.detached));
            if self.tear_pool > 0.62
                && self.tear_cooldown <= 0.0
                && !has_clinging
                && active_count < 2
            {
                self.spawn_tear(config, false);
                self.tear_cooldown = self.rng.range(2.8, 4.8);
            }
        } else {
            self.tear_pool = exp_approach(self.tear_pool, 0.0, dt, 1.6);
            self.tear_cooldown = self.tear_cooldown.min(1.0);
        }

        let params = config.active_params();
        let any_tear = self.tears.iter().any(|t| t.is_some());
        if !any_tear {
            return;
        }
        let rig = if config.anatomy == AnatomyId::Feminine {
            Some(FeminineRig::build(params, probe))
        } else {
            None
        };
        let mid_ap = aperture_at(0.0, probe, config.anatomy, params, rig.as_ref());

        for slot in &mut self.tears {
            let Some(mut d) = *slot else { continue };
            let ax = lerp(mid_ap.left_x, mid_ap.right_x, d.anchor_t);
            let ap = aperture_at(ax, probe, config.anatomy, params, rig.as_ref());
            d.origin_x = ax;
            if !d.detached {
                d.origin_y = ap.lower + 0.015;
                d.x = ax;
                d.cling += dt * (0.52 + tear_rate * 0.36);
                d.drop_y = 0.048 * smoother(d.cling);
                if d.cling >= 1.0 || (self.blink_just_closed && d.cling > 0.45) {
                    d.detached = true;
                    d.vy = 0.08;
                }
            } else {
                d.vy = (d.vy + dt * 0.56).min(0.95);
                d.drop_y += d.vy * dt;
                let side_sign = if d.anchor_t < 0.45 { -1.0 } else { 1.0 };
                d.x = d.origin_x
                    + side_sign * 0.065 * clamp(d.drop_y * 1.4, 0.0, 2.04).sin()
                    + (d.drop_y * 6.5 + d.phase).sin() * 0.016;
                if d.drop_y > 0.95 {
                    d.alpha -= dt * 1.35;
                    d.trail_alpha -= dt * 0.55;
                }
            }
            if d.alpha <= 0.02 && d.trail_alpha <= 0.02 {
                *slot = None;
            } else {
                *slot = Some(d);
            }
        }
    }

    /// Computes effective pupil radius target, applying light reflex and dramatic `Love` dilation.
    pub fn compute_target_pupil(
        config: &EyeConfig,
        p: &crate::types::EmotionProfile,
        hippus: f32,
    ) -> f32 {
        let base_p = if config.anatomy.is_human() {
            if config.pupil_emotions.rage_slit_enabled {
                p.human_pupil_size
            } else {
                lerp(p.human_pupil_size, 0.17, p.rage_slit)
            }
        } else {
            p.pupil_size
        };
        // Pupillary light reflex (constricts softly in bright light, dilates in dim light).
        let light_k = lerp(1.18, 0.84, clamp(config.light, 0.0, 1.0));
        let mut r = base_p * light_k * config.pupil_scale + hippus;

        // Enhanced `Love / Affection` dilation: smoothly approaches user-configurable max_dilation
        // while keeping a crisp, luminous readable ring of iris (`<= 0.925`).
        if p.love_dilate > 0.004 {
            let lw = clamp(
                p.love_dilate * config.pupil_emotions.love_intensity,
                0.0,
                1.0,
            );
            let max_r = clamp(config.pupil_emotions.love_max_dilation, 0.60, 0.92);
            let dilated = clamp(
                max_r * lerp(0.92, 1.04, 1.0 - config.light) + hippus * 0.4,
                0.62,
                0.925,
            );
            r = lerp(r, dilated.max(r), smoother(lw));
        }

        clamp(r, 0.12, 0.925)
    }

    fn snapshot_pose(&self, config: &EyeConfig, breath: f32, tx: f32, ty: f32) -> EyePose {
        EyePose {
            time: self.time,
            yaw: clamp(self.yaw + self.micro_x, -0.78, 0.78),
            pitch: clamp(self.pitch + self.micro_y, -0.52, 0.52),
            vel_yaw: self.vel_yaw,
            vel_pitch: self.vel_pitch,
            lid: clamp(self.lid, 0.0, 1.0),
            profile: self.emotions.current,
            pupil: self.pupil,
            moisture: self.moisture,
            tear_pool: self.tear_pool,
            tears: self.tears,
            exposure: 0.76 + clamp(config.light, 0.0, 1.0) * 0.40,
            flinch: self.flinch,
            breath,
            pulse_phase: self.pulse_phase,
            heart_pulse: double_beat(self.heart_phase),
            tremor_x: tx,
            tremor_y: ty,
            intensity: self.emotions.intensity,
        }
    }

    pub fn step(
        &mut self,
        raw_dt: f32,
        config: &EyeConfig,
        preview_emotion: Option<EmotionId>,
    ) -> (EyePose, bool) {
        let dt = if self.paused {
            0.0
        } else {
            clamp(raw_dt, 0.0, 0.08) * clamp(config.speed, 0.2, 2.5)
        };
        self.blink_just_closed = false;
        let mut decayed = false;

        if dt > 0.0 {
            self.time += dt;
            decayed = self.emotions.update(
                dt,
                config.auto_return,
                config.organicity,
                config.smoothness,
                preview_emotion,
            );
            let prof = self.emotions.current;

            self.breath_phase += dt * 1.45;
            self.pulse_phase += dt * prof.iris_pulse_freq;
            self.heart_phase =
                (self.heart_phase + dt * clamp(config.heart.pulse_speed, 0.0, 3.5)) % 1.0;

            let frozen = self.emotions.freeze_remaining > 0.0;
            let dec = self.behavior.update(
                self.time,
                dt,
                config.behavior,
                preview_emotion.unwrap_or(self.emotions.target),
                &prof,
                self.yaw,
                self.pitch,
                config.blink_rate,
                config.organicity,
                frozen,
                &mut self.rng,
            );
            if let Some((depth, slow)) = dec.trigger_blink {
                self.blink(depth, slow);
            }

            // Critically-damped ballistic saccade spring
            let omega = 13.5 * clamp(prof.saccade_speed, 0.3, 2.6);
            let zeta = 0.88;
            let ay =
                omega * omega * (dec.target_yaw - self.yaw) - 2.0 * zeta * omega * self.vel_yaw;
            let ap = omega * omega * (dec.target_pitch - self.pitch)
                - 2.0 * zeta * omega * self.vel_pitch;
            self.vel_yaw += ay * dt;
            self.vel_pitch += ap * dt;
            self.yaw += self.vel_yaw * dt;
            self.pitch += self.vel_pitch * dt;

            // Subtle fixational microsaccades
            if self.time >= self.next_micro && config.organicity > 0.05 {
                let amp = (0.008 + prof.gaze_jitter * 0.025) * config.organicity.min(1.0);
                self.micro_x = self.rng.gauss_approx() * amp;
                self.micro_y = self.rng.gauss_approx() * amp * 0.7;
                self.next_micro = self.time + self.rng.range(0.35, 1.45);
            }

            // Update blink envelope
            match self.blink_phase {
                BlinkPhase::Idle => {
                    self.blink_lid = 1.0;
                    if self.queued_blinks > 0 {
                        self.queued_blinks -= 1;
                        let qs = self.queued_slow;
                        self.blink(1.0, qs);
                    }
                }
                BlinkPhase::Closing => {
                    self.blink_t += dt;
                    let u = clamp(self.blink_t / self.blink_closing.max(0.02), 0.0, 1.0);
                    self.blink_lid = 1.0 - self.blink_depth * smoother(u);
                    if u >= 1.0 {
                        self.blink_phase = BlinkPhase::Hold;
                        self.blink_t = 0.0;
                        self.blink_just_closed = true;
                        self.moisture = (self.moisture + 0.16).min(1.45);
                    }
                }
                BlinkPhase::Hold => {
                    self.blink_t += dt;
                    self.blink_lid = 1.0 - self.blink_depth;
                    if self.blink_t >= self.blink_hold {
                        self.blink_phase = BlinkPhase::Opening;
                        self.blink_t = 0.0;
                    }
                }
                BlinkPhase::Opening => {
                    self.blink_t += dt;
                    let u = clamp(self.blink_t / self.blink_opening.max(0.04), 0.0, 1.0);
                    self.blink_lid = (1.0 - self.blink_depth) + self.blink_depth * smoother(u);
                    if u >= 1.0 {
                        self.blink_phase = BlinkPhase::Idle;
                        self.blink_lid = 1.0;
                    }
                }
            }

            let boot_k = if self.booted {
                1.0
            } else {
                let u = clamp((self.time - self.boot_start) / 0.65, 0.0, 1.0);
                if u >= 1.0 {
                    self.booted = true;
                }
                smoother(u)
            };
            let dream_open = if preview_emotion.unwrap_or(self.emotions.target) == EmotionId::Dream
            {
                clamp(prof.aperture_open * 1.4, 0.0, 1.0)
            } else {
                1.0
            };
            self.lid = self.blink_lid * boot_k * dream_open;

            // Pupil size with gentle natural hippus oscillation
            let hippus = ((self.time * 1.85).sin() * 0.6 + (self.time * 3.17).sin() * 0.4)
                * 0.009
                * clamp(config.organicity, 0.0, 1.2);
            let target_p = Self::compute_target_pupil(config, &prof, hippus);
            self.pupil = exp_approach(self.pupil, target_p, dt, 0.16);

            self.moisture = exp_approach(self.moisture, prof.moisture, dt, 2.2);
            self.flinch = exp_approach(self.flinch, 0.0, dt, 0.18);

            let breath = self.breath_phase.sin();
            let probe = self.snapshot_pose(config, breath, 0.0, 0.0);
            self.update_tears(dt, config, prof.tear_rate, &probe);
        }

        let breath = self.breath_phase.sin();
        let trem = self.emotions.current.tremor;
        let (tx, ty) = if trem > 0.01 && !self.paused {
            (
                (self.time * 47.0).sin() * 0.012 * trem,
                (self.time * 53.0 + 1.1).cos() * 0.010 * trem,
            )
        } else {
            (0.0, 0.0)
        };
        (self.snapshot_pose(config, breath, tx, ty), decayed)
    }

    pub fn classify_pupil_shape(&self, config: &EyeConfig) -> PupilShapeKind {
        let p = &self.emotions.current;
        let mode = config.active_params().pupil_shape;
        if mode == PupilShapeMode::Heart
            || (config.heart.enabled && p.heart_morph * config.heart.intensity > 0.42)
        {
            return PupilShapeKind::Heart;
        }
        if config.anatomy.is_human() {
            match mode {
                PupilShapeMode::Slit => return PupilShapeKind::Slit,
                PupilShapeMode::WBar => return PupilShapeKind::WBar,
                PupilShapeMode::Diamond => return PupilShapeKind::Diamond,
                PupilShapeMode::Ovoid => return PupilShapeKind::Ovoid,
                PupilShapeMode::Auto
                    if config.pupil_emotions.rage_slit_enabled && p.rage_slit > 0.35 =>
                {
                    return PupilShapeKind::Slit;
                }
                _ => {}
            }
            if p.love_dilate > 0.35 || self.pupil > 0.62 {
                return PupilShapeKind::Dilated;
            }
            return PupilShapeKind::Round;
        }
        match mode {
            PupilShapeMode::Round => PupilShapeKind::Round,
            PupilShapeMode::Ovoid => PupilShapeKind::Ovoid,
            PupilShapeMode::Slit => PupilShapeKind::Slit,
            PupilShapeMode::WBar => PupilShapeKind::WBar,
            PupilShapeMode::Diamond => PupilShapeKind::Diamond,
            PupilShapeMode::Auto | PupilShapeMode::Heart => {
                if p.pupil_wave > 0.28 {
                    PupilShapeKind::WBar
                } else if p.pupil_aspect < 0.48 {
                    PupilShapeKind::Slit
                } else if p.pupil_pinch > 0.42 {
                    PupilShapeKind::Diamond
                } else if self.pupil > 0.64 {
                    PupilShapeKind::Dilated
                } else {
                    PupilShapeKind::Ovoid
                }
            }
        }
    }
}

/// Soft lub-dub organic heartbeat envelope in `[0, 1]` for the heart-shaped pupil.
#[inline]
fn double_beat(phase: f32) -> f32 {
    let p1 = ((phase - 0.14) / 0.08).powi(2);
    let p2 = ((phase - 0.32) / 0.10).powi(2);
    (-p1).exp() + 0.52 * (-p2).exp()
}

/// Deterministic crisp static pose for thumbnails, CLI `--once`, and regression testing.
pub fn build_static_pose(config: &EyeConfig, emotion_override: Option<EmotionId>) -> EyePose {
    let em = emotion_override.unwrap_or(config.emotion);
    let base = emotion_profile(EmotionId::Neutral);
    let target = emotion_profile(em);
    let w = if emotion_override.is_some() {
        1.0
    } else if em == EmotionId::Neutral {
        0.0
    } else {
        clamp(config.intensity, 0.0, 1.0)
    };
    let profile = blend_profiles(&base, &target, w);
    let is_human = config.anatomy.is_human();
    let is_dream = em == EmotionId::Dream;
    let is_sad = em == EmotionId::Sadness;
    let is_disgust = em == EmotionId::Disgust;
    let is_fear = em == EmotionId::Fear;

    let tears = if is_sad {
        [
            Some(TearDrop {
                anchor_t: if is_human { 0.28 } else { 0.46 },
                x: if is_human { -0.54 } else { -0.08 },
                drop_y: 0.22,
                vy: 0.22,
                radius: 0.082,
                detached: true,
                cling: 1.0,
                phase: 0.6,
                alpha: 1.0,
                origin_x: if is_human { -0.54 } else { -0.08 },
                origin_y: if is_human { 0.34 } else { 0.48 },
                trail_alpha: 0.92,
            }),
            None,
            None,
        ]
    } else {
        [None, None, None]
    };

    EyePose {
        time: 1.4,
        yaw: if is_disgust {
            -0.26
        } else if is_fear {
            0.22
        } else if is_sad {
            -0.08
        } else {
            0.0
        },
        pitch: if is_sad {
            0.16
        } else if em == EmotionId::Sleepy {
            0.08
        } else {
            -0.01
        },
        vel_yaw: 0.0,
        vel_pitch: 0.0,
        lid: if is_dream { 0.0 } else { 1.0 },
        profile,
        pupil: AnimationEngine::compute_target_pupil(config, &profile, 0.0),
        moisture: profile.moisture,
        tear_pool: if is_sad { 0.88 } else { 0.0 },
        tears,
        exposure: 0.76 + clamp(config.light, 0.0, 1.0) * 0.40,
        flinch: 0.0,
        breath: 0.0,
        pulse_phase: 0.4,
        heart_pulse: 0.45,
        tremor_x: 0.0,
        tremor_y: 0.0,
        intensity: w,
    }
}
