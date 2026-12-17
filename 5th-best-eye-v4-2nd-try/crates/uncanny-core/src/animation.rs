//! Ballistic saccade springs, microsaccades, natural blink envelopes, pupillary light reflex,
//! dramatic Love dilation, breathing, tremor, and physical tear pooling / falling droplets.

use core::f32::consts::TAU;

use crate::anatomy::aperture_anchor_at;
use crate::behavior::BehaviorEngine;
use crate::emotions::EmotionEngine;
use crate::math::{clamp, exp_approach, lerp, smoother, Rng};
use crate::types::{EmotionId, EyeConfig, EyePose, TearDrop};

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
    pub near_focus: f32,
    pub paused: bool,

    pub yaw: f32,
    pub pitch: f32,
    pub vel_yaw: f32,
    pub vel_pitch: f32,
    pub pupil: f32,
    pub lid: f32,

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
    pub tears: Vec<TearDrop>,
    tear_cooldown: f32,

    drift_x: f32,
    drift_y: f32,
    micro_x: f32,
    micro_y: f32,
    next_micro: f32,

    boot_elapsed: f32,
    booted: bool,
    tremor_x: f32,
    tremor_y: f32,
}

impl Default for AnimationEngine {
    fn default() -> Self {
        Self::with_seed(1977)
    }
}

impl AnimationEngine {
    pub fn with_seed(seed: u32) -> Self {
        Self {
            emotions: EmotionEngine::default(),
            behavior: BehaviorEngine::default(),
            rng: Rng::new(seed),
            time: 0.0,
            blink_count: 0,
            near_focus: 0.0,
            paused: false,
            yaw: 0.02,
            pitch: 0.05,
            vel_yaw: 0.0,
            vel_pitch: 0.0,
            pupil: 0.38,
            lid: 0.0,
            moisture: 0.88,
            flinch: 0.0,
            arousal: 0.0,
            sleep: 0.0,
            pulse_phase: 0.0,
            breath_phase: 0.0,
            blink_phase: BlinkPhase::Idle,
            blink_t: 0.0,
            blink_closing: 0.08,
            blink_hold: 0.03,
            blink_opening: 0.20,
            blink_depth: 1.0,
            blink_lid: 1.0,
            queued_blinks: 0,
            queued_slow: 1.0,
            tear_pool: 0.0,
            tears: Vec::new(),
            tear_cooldown: 0.8,
            drift_x: 0.0,
            drift_y: 0.0,
            micro_x: 0.0,
            micro_y: 0.0,
            next_micro: 0.45,
            boot_elapsed: 0.0,
            booted: false,
            tremor_x: 0.0,
            tremor_y: 0.0,
        }
    }

    /// Snaps the engine immediately to a clean, open, steady snapshot pose (for thumbnails, CLI `--once`, tests).
    pub fn snap_steady(&mut self, config: &EyeConfig) {
        self.emotions.snap_to(config.emotion, config.intensity);
        self.booted = true;
        self.boot_elapsed = 2.0;
        self.lid = if config.emotion == EmotionId::Dream {
            0.0
        } else {
            1.0
        };
        self.blink_phase = BlinkPhase::Idle;
        self.blink_lid = 1.0;
        self.sleep = if config.emotion == EmotionId::Dream {
            1.0
        } else {
            0.0
        };
        self.yaw = 0.0;
        self.pitch = 0.0;
        self.vel_yaw = 0.0;
        self.vel_pitch = 0.0;
        self.tremor_x = 0.0;
        self.tremor_y = 0.0;
        self.flinch = 0.0;
        self.arousal = 0.0;
        self.moisture = self.emotions.current.moisture;
        self.pupil = self.compute_target_pupil(config);
        self.tear_pool = if config.emotion == EmotionId::Sadness {
            0.82
        } else {
            0.0
        };
        self.tears.clear();
        if config.emotion == EmotionId::Sadness {
            self.spawn_tear(config, true);
            if let Some(t) = self.tears.first_mut() {
                t.y_offset = 0.24;
                t.stretch = 1.38;
                t.detached = true;
                t.cling = 1.0;
            }
        }
    }

    pub fn reboot(&mut self) {
        self.boot_elapsed = 0.0;
        self.booted = false;
        self.sleep = 0.0;
        self.behavior.activity = "пробуждается".to_string();
    }

    pub fn dilate(&mut self, amount: f32) {
        self.arousal = clamp(self.arousal + amount, 0.0, 0.45);
    }

    pub fn startle(&mut self, intensity: f32) {
        let s = clamp(intensity, 0.1, 1.0);
        self.flinch = s;
        self.arousal = (self.arousal + s * 0.28).min(0.45);
        self.emotions.pulse(EmotionId::Shock, s * 0.85, 0.85);
    }

    pub fn poke(&mut self) {
        self.blink(1.0, 0.65);
        self.flinch = 1.0;
        self.emotions.pulse(EmotionId::Shock, 0.65, 0.55);
    }

    pub fn blink(&mut self, depth: f32, slow: f32) {
        if self.blink_phase != BlinkPhase::Idle {
            self.queued_blinks = self.queued_blinks.saturating_add(1).min(2);
            self.queued_slow = slow;
            return;
        }
        let p = &self.emotions.current;
        let s = slow * p.blink_slow * self.rng.range(0.86, 1.18);
        self.blink_phase = BlinkPhase::Closing;
        self.blink_t = 0.0;
        self.blink_depth = clamp(depth, 0.25, 1.0);
        self.blink_closing = self.rng.range(0.06, 0.10) * s.sqrt();
        let extra = if self.emotions.target == EmotionId::Sleepy && self.rng.next_f32() < 0.34 {
            self.rng.range(0.24, 0.9)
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
        self.tears.clear();
    }

    pub fn trigger_tear(&mut self, config: &EyeConfig) {
        self.tear_pool = self.tear_pool.max(0.92);
        self.moisture = self.moisture.max(1.38);
        self.spawn_tear(config, true);
    }

    fn spawn_tear(&mut self, config: &EyeConfig, immediate: bool) {
        if self.tears.len() >= 3 {
            return;
        }
        let anchor_t = if config.anatomy.is_human() {
            if self.rng.next_f32() < 0.68 {
                self.rng.range(0.21, 0.34)
            } else {
                self.rng.range(0.56, 0.72)
            }
        } else {
            self.rng.range(0.36, 0.62)
        };
        let pose = self.snapshot_pose();
        let params = config.active_params();
        let mid = aperture_anchor_at(0.0, config.anatomy, &pose, params);
        let ox = lerp(mid.left_x, mid.right_x, anchor_t);
        let ap = aperture_anchor_at(ox, config.anatomy, &pose, params);
        let oy = ap.lower + 0.012;
        self.tears.push(TearDrop {
            anchor_t,
            x: 0.0,
            y_offset: if immediate { 0.03 } else { 0.0 },
            vy: if immediate { 0.08 } else { 0.0 },
            radius: self.rng.range(0.052, 0.072),
            stretch: 1.15,
            detached: immediate,
            cling: if immediate { 1.0 } else { 0.0 },
            phase: self.rng.range(0.0, TAU),
            alpha: 1.0,
            origin_x: ox,
            origin_y: oy,
        });
    }

    fn compute_target_pupil(&self, config: &EyeConfig) -> f32 {
        let p = &self.emotions.current;
        // Pupillary light reflex (dimmer light -> wider pupil)
        let light_mod = lerp(1.22, 0.80, clamp(config.light, 0.0, 1.0));
        let near_mod = 1.0 - self.near_focus * 0.14;
        let hippus = (self.time * 1.45).sin() * 0.012 * config.organicity;
        let base = (p.pupil_size + self.arousal * 0.35 + hippus)
            * light_mod
            * near_mod
            * config.pupil_scale;

        // Dramatic Love / Affection dilation (fills almost the entire iris while staying safely inside!)
        if p.love_dilate > 0.002 && config.love_pupil_intensity > 0.001 {
            let w = clamp(p.love_dilate * config.love_pupil_intensity, 0.0, 1.0);
            let target_max = clamp(
                config.love_pupil_max * (0.94 + 0.06 * config.pupil_scale),
                0.50,
                0.92,
            );
            return clamp(lerp(base, target_max, w), 0.12, 0.92);
        }
        clamp(base, 0.12, 0.88)
    }

    fn update_blink(&mut self, dt: f32) {
        match self.blink_phase {
            BlinkPhase::Idle => {
                self.blink_lid = 1.0;
                if self.queued_blinks > 0 {
                    self.queued_blinks -= 1;
                    let slow = self.queued_slow;
                    self.blink(1.0, slow);
                }
            }
            BlinkPhase::Closing => {
                self.blink_t += dt;
                let u = clamp(self.blink_t / self.blink_closing.max(0.02), 0.0, 1.0);
                self.blink_lid = 1.0 - smoother(u) * self.blink_depth;
                if u >= 1.0 {
                    self.blink_phase = BlinkPhase::Hold;
                    self.blink_t = 0.0;
                    self.moisture = (self.moisture + 0.16 * self.blink_depth).min(1.48);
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
                self.blink_lid = (1.0 - self.blink_depth) + smoother(u) * self.blink_depth;
                if u >= 1.0 {
                    self.blink_phase = BlinkPhase::Idle;
                    self.blink_lid = 1.0;
                }
            }
        }
    }

    fn update_tears(&mut self, dt: f32, config: &EyeConfig, tear_rate: f32) {
        if tear_rate > 0.04 {
            let target_pool = clamp(0.45 + tear_rate * 0.58, 0.0, 1.0);
            self.tear_pool = exp_approach(self.tear_pool, target_pool, dt, 1.55);
            self.tear_cooldown -= dt * (0.55 + tear_rate * 0.65);
            let has_clinging = self.tears.iter().any(|t| !t.detached);
            if self.tear_pool > 0.62
                && self.tear_cooldown <= 0.0
                && !has_clinging
                && self.tears.len() < 2
            {
                self.spawn_tear(config, false);
                self.tear_cooldown = self.rng.range(2.6, 4.6);
            }
        } else {
            self.tear_pool = exp_approach(self.tear_pool, 0.0, dt, 1.6);
            self.tear_cooldown = self.tear_cooldown.min(1.0);
        }

        if self.tears.is_empty() {
            return;
        }
        let pose = self.snapshot_pose();
        let params = config.active_params();
        let mid = aperture_anchor_at(0.0, config.anatomy, &pose, params);
        let mut i = self.tears.len();
        while i > 0 {
            i -= 1;
            let d = &mut self.tears[i];
            let ax = lerp(mid.left_x, mid.right_x, d.anchor_t);
            let ap = aperture_anchor_at(ax, config.anatomy, &pose, params);
            d.origin_x = ax;
            d.origin_y = ap.lower + 0.012;
            if !d.detached {
                d.cling += dt * 0.58;
                d.y_offset = d.cling * 0.025;
                if d.cling >= 1.0 {
                    d.detached = true;
                    d.vy = 0.07;
                }
            } else {
                d.vy = (d.vy + dt * 0.42).min(0.68);
                d.y_offset += d.vy * dt;
                d.x += (self.time * 2.4 + d.phase).sin() * dt * 0.012;
                d.stretch = clamp(1.12 + d.vy * 1.05, 1.1, 1.68);
                if d.y_offset > 0.62 {
                    d.alpha -= dt * 1.4;
                }
            }
            if d.alpha <= 0.01 || d.y_offset > 1.25 {
                self.tears.remove(i);
            }
        }
    }

    pub fn step(&mut self, raw_dt: f32, config: &EyeConfig) -> (EyePose, bool) {
        if self.paused {
            return (self.snapshot_pose(), false);
        }
        let dt = clamp(raw_dt, 0.0, 0.1) * config.speed;
        self.time += dt;

        // Boot opening envelope
        if !self.booted {
            self.boot_elapsed += dt;
            if self.boot_elapsed >= 0.65 {
                self.booted = true;
            }
        }

        let decayed =
            self.emotions
                .update(dt, config.auto_return, config.organicity, config.smoothness);
        let p = self.emotions.current;

        let wants_blink = self.behavior.update(
            dt,
            config.behavior,
            self.emotions.target,
            &p,
            config.blink_rate,
            config.organicity,
            self.emotions.freeze_remaining > 0.0,
            &mut self.rng,
        );
        if wants_blink {
            self.blink(1.0, 1.0);
        }
        self.update_blink(dt);

        // Fixational drift & microsaccades
        let org = config.organicity;
        self.next_micro -= dt;
        if self.next_micro <= 0.0 {
            self.next_micro = self.rng.range(0.35, 1.45);
            self.micro_x = self.rng.gauss_approx() * 0.016 * org;
            self.micro_y = self.rng.gauss_approx() * 0.012 * org;
        }
        self.drift_x = exp_approach(
            self.drift_x,
            (self.time * 0.62).sin() * 0.018 * org,
            dt,
            0.9,
        );
        self.drift_y = exp_approach(
            self.drift_y,
            (self.time * 0.47).cos() * 0.014 * org,
            dt,
            0.9,
        );

        // Critically damped ballistic saccade spring
        let goal_yaw = clamp(
            self.behavior.target_yaw + self.drift_x + self.micro_x,
            -0.68,
            0.68,
        );
        let goal_pitch = clamp(
            self.behavior.target_pitch + self.drift_y + self.micro_y,
            -0.44,
            0.44,
        );
        let omega = 13.5 * clamp(p.saccade_speed, 0.25, 2.5);
        let stiff = omega * omega;
        let damp = 2.0 * 0.88 * omega;
        let sub = if dt > 0.025 { 2 } else { 1 };
        let h = dt / sub as f32;
        for _ in 0..sub {
            let ay = (goal_yaw - self.yaw) * stiff - self.vel_yaw * damp;
            let ap = (goal_pitch - self.pitch) * stiff - self.vel_pitch * damp;
            self.vel_yaw += ay * h;
            self.vel_pitch += ap * h;
            self.yaw += self.vel_yaw * h;
            self.pitch += self.vel_pitch * h;
        }

        // Sleep closure (Dream emotion)
        let sleep_goal = if self.emotions.target == EmotionId::Dream {
            1.0
        } else {
            0.0
        };
        self.sleep = exp_approach(
            self.sleep,
            sleep_goal,
            dt,
            if sleep_goal > 0.5 { 0.55 } else { 0.30 },
        );

        let boot_open = if self.booted {
            1.0
        } else {
            smoother(clamp(self.boot_elapsed / 0.65, 0.0, 1.0))
        };
        self.lid = clamp(self.blink_lid * (1.0 - self.sleep) * boot_open, 0.0, 1.0);

        // Pupil, moisture, flinch, arousal, breath, tremor
        self.arousal = exp_approach(self.arousal, 0.0, dt, 1.6);
        self.flinch = exp_approach(self.flinch, 0.0, dt, 0.22);
        let p_goal = self.compute_target_pupil(config);
        let p_tau = if p_goal < self.pupil { 0.16 } else { 0.28 };
        self.pupil = exp_approach(self.pupil, p_goal, dt, p_tau);
        self.moisture = exp_approach(self.moisture, p.moisture, dt, 1.4);
        self.breath_phase += dt * 1.15;
        self.pulse_phase += dt * p.iris_pulse_freq;

        let t_amp = p.tremor * 0.018 * (0.5 + 0.5 * org);
        self.tremor_x = ((self.time * 43.0).sin() * 0.6 + (self.time * 71.0).cos() * 0.4) * t_amp;
        self.tremor_y = ((self.time * 51.0).cos() * 0.6 + (self.time * 83.0).sin() * 0.4) * t_amp;

        self.update_tears(dt, config, p.tear_amount);

        (self.snapshot_pose(), decayed)
    }

    pub fn snapshot_pose(&self) -> EyePose {
        EyePose {
            time: self.time,
            yaw: self.yaw,
            pitch: self.pitch,
            vel_yaw: self.vel_yaw,
            vel_pitch: self.vel_pitch,
            lid: self.lid,
            profile: self.emotions.current,
            pupil: self.pupil,
            moisture: self.moisture,
            tear_pool: self.tear_pool,
            tears: self.tears.clone(),
            exposure: 1.0,
            flinch: self.flinch,
            breath: self.breath_phase.sin(),
            pulse_phase: self.pulse_phase,
            tremor_x: self.tremor_x,
            tremor_y: self.tremor_y,
            intensity: self.emotions.intensity,
        }
    }
}
