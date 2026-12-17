//! Deterministic AnimationEngine: spring ballistic saccades, fixational micro-movements,
//! natural blink envelopes, pupillary light reflex + hippus, strong Love dilation,
//! Rage slit / StronglyInLove heart weights, and physical teardrop pooling & falling drops.

use crate::behavior::{ActivityCode, BehaviorEngine};
use crate::emotions::{empty_tear, EmotionEngine};
use crate::math::{clamp, exp_approach, lerp, smoother, Rng, PI_F, TAU_F};
use crate::types::{EmotionId, EyeConfig, EyePose, TearDrop, MAX_TEARS};

#[derive(Clone, Copy, PartialEq, Eq)]
enum BlinkPhase {
    Idle,
    Closing,
    Hold,
    Opening,
}

pub struct AnimationEngine {
    pub emotions: EmotionEngine,
    pub behavior: BehaviorEngine,
    pub rng: Rng,

    pub time: f32,
    pub blink_count: u32,
    pub near_focus: f32,
    pub paused: bool,

    pub yaw: f32,
    pub pitch: f32,
    pub vel_yaw: f32,
    pub vel_pitch: f32,
    pub pupil: f32,
    pub lid: f32,

    pupil_goal: f32,
    moisture: f32,
    flinch: f32,
    arousal: f32,
    sleep: f32,
    pulse_phase: f32,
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
    tears: [TearDrop; MAX_TEARS],
    tear_count: usize,
    tear_cooldown: f32,
    blink_just_closed: bool,

    drift_x: f32,
    drift_y: f32,
    micro_x: f32,
    micro_y: f32,
    next_micro: f32,

    boot_start: f32,
    booted: bool,
    last_pose: Option<EyePose>,
}

impl AnimationEngine {
    pub fn new(seed: u32) -> Self {
        Self {
            emotions: EmotionEngine::default(),
            behavior: BehaviorEngine::default(),
            rng: Rng::new(seed),
            time: 0.0,
            blink_count: 0,
            near_focus: 0.0,
            paused: false,
            yaw: 0.02,
            pitch: 0.04,
            vel_yaw: 0.0,
            vel_pitch: 0.0,
            pupil: 0.40,
            lid: 0.0,
            pupil_goal: 0.38,
            moisture: 0.88,
            flinch: 0.0,
            arousal: 0.0,
            sleep: 0.0,
            pulse_phase: 0.0,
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
            tears: [empty_tear(); MAX_TEARS],
            tear_count: 0,
            tear_cooldown: 0.8,
            blink_just_closed: false,
            drift_x: 0.0,
            drift_y: 0.0,
            micro_x: 0.0,
            micro_y: 0.0,
            next_micro: 0.45,
            boot_start: 0.0,
            booted: false,
            last_pose: None,
        }
    }

    pub fn reseed(&mut self, seed: u32) {
        self.rng = Rng::new(seed);
    }

    pub fn reboot(&mut self) {
        self.boot_start = self.time;
        self.booted = false;
        self.sleep = 0.0;
        self.behavior.activity = ActivityCode::Awakening;
    }

    pub fn skip_boot(&mut self) {
        self.booted = true;
        self.lid = 1.0;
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
        let extra = if self.emotions.target == EmotionId::Sleepy && self.rng.next_f32() < 0.34 {
            self.rng.range(0.24, 0.90)
        } else {
            0.0
        };
        self.blink_hold = self.rng.range(0.014, 0.06) * s + extra;
        self.blink_opening = self.rng.range(0.14, 0.25) * s;
        self.blink_count = self.blink_count.wrapping_add(1);
    }

    pub fn double_blink(&mut self) {
        self.blink(1.0, 0.85);
        self.queued_blinks = self.queued_blinks.max(1);
        self.queued_slow = 0.85;
    }

    pub fn clear_tears(&mut self) {
        self.tear_count = 0;
    }

    pub fn trigger_tear(&mut self, is_human: bool) {
        self.tear_pool = self.tear_pool.max(0.92);
        self.moisture = self.moisture.max(1.38);
        self.spawn_tear(is_human, true);
    }

    pub fn flinch_stimulus(&mut self, amount: f32, arousal_boost: f32) {
        self.flinch = clamp(self.flinch.max(amount), 0.0, 1.0);
        self.arousal = clamp(self.arousal + arousal_boost, 0.0, 1.0);
    }

    pub fn dilate(&mut self, amount: f32) {
        self.arousal = clamp(self.arousal + amount, 0.0, 1.0);
    }

    fn spawn_tear(&mut self, is_human: bool, immediate: bool) {
        if self.tear_count >= MAX_TEARS {
            return;
        }
        let anchor_t = if is_human {
            if self.rng.next_f32() < 0.68 {
                self.rng.range(0.22, 0.35)
            } else {
                self.rng.range(0.56, 0.72)
            }
        } else {
            self.rng.range(0.36, 0.62)
        };
        self.tears[self.tear_count] = TearDrop {
            anchor_t,
            x_offset: 0.0,
            y_offset: if immediate { 0.04 } else { 0.0 },
            vy: if immediate { 0.09 } else { 0.0 },
            radius: self.rng.range(0.056, 0.076),
            swell: if immediate { 1.0 } else { 0.0 },
            detached: immediate,
            phase: self.rng.range(0.0, TAU_F),
            alpha: 1.0,
        };
        self.tear_count += 1;
    }

    fn update_tears(&mut self, dt: f32, is_human: bool, tear_rate: f32) {
        if tear_rate > 0.04 {
            let target_pool = clamp(0.45 + tear_rate * 0.58, 0.0, 1.0);
            self.tear_pool = exp_approach(self.tear_pool, target_pool, dt, 1.55);
            self.tear_cooldown -= dt * (0.55 + tear_rate * 0.65);
            let has_clinging = (0..self.tear_count).any(|i| !self.tears[i].detached);
            if self.tear_pool > 0.62
                && self.tear_cooldown <= 0.0
                && !has_clinging
                && self.tear_count < 2
            {
                self.spawn_tear(is_human, false);
                self.tear_cooldown = self.rng.range(2.8, 4.8);
            }
        } else {
            self.tear_pool = exp_approach(self.tear_pool, 0.0, dt, 1.6);
            self.tear_cooldown = self.tear_cooldown.min(1.0);
        }

        let mut i = 0;
        while i < self.tear_count {
            let mut remove = false;
            {
                let d = &mut self.tears[i];
                if !d.detached {
                    d.swell += dt * (0.52 + tear_rate * 0.36);
                    d.y_offset = 0.048 * smoother(d.swell);
                    if d.swell >= 1.0 || (self.blink_just_closed && d.swell > 0.32) {
                        d.detached = true;
                        d.swell = 1.0;
                        d.vy = 0.09;
                        self.tear_pool -= 0.26;
                        if self.tear_pool < 0.42 * tear_rate {
                            self.tear_pool = 0.42 * tear_rate;
                        }
                    }
                } else {
                    let friction =
                        0.72 + 0.28 * (self.time * 4.2 + d.phase + d.y_offset * 9.0).sin();
                    let accel = (0.52 + d.y_offset * 0.45) * friction;
                    d.vy = clamp(d.vy + accel * dt, 0.08, 0.92);
                    d.y_offset += d.vy * dt;
                    let side = if d.anchor_t < 0.45 { -1.0 } else { 1.0 };
                    d.x_offset = side * 0.065 * clamp(d.y_offset * 1.4, 0.0, PI_F * 0.65).sin()
                        + (d.y_offset * 6.5 + d.phase).sin() * 0.016;
                    if d.y_offset > 0.76 {
                        d.alpha = clamp(1.0 - (d.y_offset - 0.76) / 0.48, 0.0, 1.0);
                    }
                    if d.y_offset > 1.30 && d.alpha < 0.04 {
                        remove = true;
                    }
                }
            }
            if remove {
                for j in i..self.tear_count - 1 {
                    self.tears[j] = self.tears[j + 1];
                }
                self.tear_count -= 1;
            } else {
                i += 1;
            }
        }
        self.blink_just_closed = false;
    }

    pub fn step(
        &mut self,
        dt_raw: f32,
        config: &EyeConfig,
        preview_emotion: Option<EmotionId>,
    ) -> (EyePose, bool) {
        if self.paused {
            if let Some(p) = self.last_pose {
                return (p, false);
            }
        }

        let dt = clamp(dt_raw, 0.001, 0.05) * clamp(config.speed, 0.15, 3.0);
        self.time += dt;
        let t = self.time;

        let decayed = self.emotions.update(
            dt,
            config.auto_return,
            config.organicity,
            config.smoothness,
            preview_emotion,
        );
        let profile = self.emotions.current;

        let active_emotion = preview_emotion.unwrap_or(self.emotions.target);
        let is_dream = active_emotion == EmotionId::Dream;
        let sm = clamp(config.smoothness, 0.3, 2.2);
        self.sleep = exp_approach(
            self.sleep,
            if is_dream { 1.0 } else { 0.0 },
            dt,
            (if is_dream { 0.68 } else { 0.34 }) * sm,
        );
        self.flinch = exp_approach(self.flinch, 0.0, dt, 0.30);
        self.arousal = exp_approach(self.arousal, 0.0, dt, 2.8);
        self.moisture = exp_approach(self.moisture, profile.moisture * 0.88, dt, 2.6);

        self.pulse_phase += dt * profile.iris_pulse_freq;
        let breath_rate = if is_dream {
            0.40
        } else if active_emotion == EmotionId::Sadness {
            0.42
        } else {
            lerp(0.55, 1.25, clamp(profile.hood_tension, 0.0, 1.0))
        };
        self.breath_phase += dt * breath_rate;

        let is_frozen = self.emotions.freeze_remaining > 0.0;
        let decision = self.behavior.update(
            t,
            self.yaw,
            self.pitch,
            config.behavior,
            active_emotion,
            &profile,
            config.blink_rate,
            config.organicity,
            is_frozen,
            self.blink_phase == BlinkPhase::Idle,
            self.sleep,
            &mut self.rng,
        );

        if let Some((depth, slow)) = decision.trigger_blink {
            self.blink(depth, slow);
            if depth >= 0.95 && self.rng.next_f32() < 0.12 * clamp(config.organicity, 0.0, 1.0) {
                self.queued_blinks = 1;
                self.queued_slow = 0.88;
            }
        }

        // Spring-driven ballistic saccades
        let base_stiff = if config.behavior == crate::types::BehaviorModeId::Reading || is_dream {
            860.0
        } else {
            480.0
        };
        let k = (base_stiff * clamp(profile.saccade_speed, 0.22, 2.8)) / sm.powf(0.65);
        let damping = 2.0
            * k.sqrt()
            * if profile.saccade_speed > 1.7 {
                0.86
            } else {
                clamp(0.92 * sm.powf(0.15), 0.82, 1.15)
            };
        let substeps = ((dt / 0.004).ceil() as usize).max(1);
        let h = dt / substeps as f32;
        for _ in 0..substeps {
            self.vel_yaw += (k * (decision.target_yaw - self.yaw) - damping * self.vel_yaw) * h;
            self.vel_pitch +=
                (k * (decision.target_pitch - self.pitch) - damping * self.vel_pitch) * h;
            self.yaw += self.vel_yaw * h;
            self.pitch += self.vel_pitch * h;
        }

        // Fixational drift & microsaccades
        let org = clamp(config.organicity, 0.0, 1.4);
        let jit = 0.01 * org + profile.gaze_jitter * 0.026 * (0.4 + 0.6 * org);
        let gx = self.rng.gauss_approx() * jit;
        let gy = self.rng.gauss_approx() * jit * 0.76;
        self.drift_x = exp_approach(self.drift_x, gx, dt, 0.55);
        self.drift_y = exp_approach(self.drift_y, gy, dt, 0.55);
        if t >= self.next_micro {
            self.micro_x = self.rng.gauss_approx() * jit * 1.1;
            self.micro_y = self.rng.gauss_approx() * jit * 0.82;
            self.next_micro = t + self.rng.range(0.24, 1.55) / (0.6 + profile.gaze_jitter * 2.1);
        }
        self.micro_x = exp_approach(self.micro_x, 0.0, dt, 0.42);
        self.micro_y = exp_approach(self.micro_y, 0.0, dt, 0.42);

        // Blink envelope
        match self.blink_phase {
            BlinkPhase::Idle => {}
            BlinkPhase::Closing => {
                self.blink_t += dt;
                let p = clamp(self.blink_t / self.blink_closing, 0.0, 1.0);
                self.blink_lid = 1.0 - self.blink_depth * smoother(p.powf(0.78));
                if p >= 1.0 {
                    self.blink_phase = BlinkPhase::Hold;
                    self.blink_t = 0.0;
                    self.moisture = self.moisture.max(profile.moisture * 1.12);
                    if self.blink_depth > 0.75 {
                        self.blink_just_closed = true;
                    }
                }
            }
            BlinkPhase::Hold => {
                self.blink_t += dt;
                if self.blink_t >= self.blink_hold {
                    self.blink_phase = BlinkPhase::Opening;
                    self.blink_t = 0.0;
                }
            }
            BlinkPhase::Opening => {
                self.blink_t += dt;
                let p = clamp(self.blink_t / self.blink_opening, 0.0, 1.0);
                self.blink_lid = 1.0 - self.blink_depth + self.blink_depth * smoother(p);
                if p >= 1.0 {
                    self.blink_phase = BlinkPhase::Idle;
                    self.blink_lid = 1.0;
                    if self.queued_blinks > 0 {
                        self.queued_blinks -= 1;
                        let qs = self.queued_slow;
                        self.blink(1.0, qs);
                    }
                }
            }
        }

        // Delayed asymmetric pupillary light reflex + hippus + strong Love dilation!
        let is_human = config.anatomy.is_human();
        let mut base_pupil = if is_human {
            profile.human_pupil_size
        } else {
            profile.pupil_size
        };
        let love_w = clamp(
            profile.love_weight * config.pupil_reactions.love_dilation_intensity,
            0.0,
            1.0,
        );
        if love_w > 0.005 {
            let max_r = clamp(config.pupil_reactions.love_dilation_max, 0.55, 0.95);
            base_pupil = lerp(base_pupil, max_r, love_w);
        }

        let hippus = ((t * 1.85 + (t * 0.47).sin() * 2.1).sin() * (0.007 + profile.tremor * 0.012)
            + (t * 0.33).sin() * 0.006)
            * (0.35 + 0.65 * org);
        let light_shift =
            lerp(0.085, -0.075, clamp(config.light, 0.0, 1.0).powf(0.8)) * (1.0 - love_w * 0.65);
        let raw_pupil = (base_pupil + light_shift + self.arousal * 0.06 + self.flinch * 0.04
            - self.near_focus * 0.03
            + hippus)
            * clamp(config.pupil_scale, 0.4, 2.0);
        self.pupil_goal = exp_approach(self.pupil_goal, raw_pupil, dt, 0.09);
        let pupil_tau = (if self.pupil_goal < self.pupil {
            0.19
        } else {
            0.46
        }) * sm.powf(0.5);
        self.pupil = exp_approach(
            self.pupil,
            clamp(self.pupil_goal, 0.12, 0.95),
            dt,
            pupil_tau,
        );

        // Boot awakening
        let boot = if self.booted {
            1.0
        } else {
            let b = smoother((t - self.boot_start - 0.04) / 0.65);
            if b >= 1.0 {
                self.booted = true;
                self.behavior.look_at(
                    t,
                    0.0,
                    -0.01,
                    self.yaw,
                    self.pitch,
                    1.6,
                    ActivityCode::Staring,
                    false,
                    &mut self.rng,
                );
            }
            b
        };
        let rem_flutter = self.sleep
            * if self.behavior.is_in_rem_burst(t) {
                (t * 14.0).sin().abs() * 0.03
            } else {
                0.0
            };
        let flinch_close = if self.flinch > 0.72 {
            (self.flinch - 0.72) * 1.1
        } else {
            0.0
        };
        self.lid = clamp(
            self.blink_lid * (1.0 - self.sleep) * boot - flinch_close + rem_flutter,
            0.0,
            1.0,
        );

        let trem = profile.tremor * 0.01 * (0.45 + 0.55 * org);
        let (tremor_x, tremor_y) = if trem > 0.0002 {
            (
                ((t * 47.3).sin() * 0.6 + (t * 79.1).sin() * 0.4) * trem,
                ((t * 53.7).cos() * 0.6 + (t * 89.3).sin() * 0.4) * trem,
            )
        } else {
            (0.0, 0.0)
        };

        let bell = (1.0 - self.lid) * 0.08 * (1.0 - self.sleep);
        let breath = (self.breath_phase + (self.breath_phase * 0.17).sin() * 1.3).sin();

        self.update_tears(dt, is_human, profile.tear_rate);

        let pose = EyePose {
            time: t,
            yaw: self.yaw + self.drift_x + self.micro_x + tremor_x * 1.35,
            pitch: self.pitch + self.drift_y + self.micro_y + tremor_y * 1.35 - bell,
            vel_yaw: self.vel_yaw,
            vel_pitch: self.vel_pitch,
            lid: self.lid,
            profile,
            pupil: self.pupil,
            moisture: clamp(self.moisture, 0.35, 1.5),
            tear_pool: self.tear_pool,
            tear_count: self.tear_count,
            tears: self.tears,
            exposure: 0.76 + config.light * 0.40,
            flinch: self.flinch,
            breath,
            pulse_phase: self.pulse_phase,
            tremor_x,
            tremor_y,
            intensity: self.emotions.intensity,
        };
        self.last_pose = Some(pose);
        (pose, decayed)
    }
}
