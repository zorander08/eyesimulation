//! Eye kinematics: spring-damped gaze saccades, blinking, hippus, respiratory drift,
//! corneal tear-film moisture, and sadness teardrop physics.

use crate::behavior::BehaviorEngine;
use crate::emotions::{effective_pupil_radius, EmotionEngine};
use crate::math::{clamp, exp_approach, lerp, Rng};
use crate::types::{AnatomyId, EmotionId, EyeConfig, EyePose, TearDrop};

#[derive(Clone, Debug)]
pub struct AnimationEngine {
    pub time: f32,
    pub yaw: f32,
    pub pitch: f32,
    pub vel_yaw: f32,
    pub vel_pitch: f32,
    pub lid: f32,
    pub emotions: EmotionEngine,
    pub behavior: BehaviorEngine,
    pub tears: Vec<TearDrop>,
    pub tear_pool: f32,
    pub moisture: f32,
    pub flinch: f32,
    pub pulse_phase: f32,
    pub blink_count: u32,
    rng: Rng,
    next_blink: f32,
    blink_t: f32,
    blink_dur: f32,
    blink_active: bool,
    blink_depth: f32,
    queued_blinks: u8,
    next_tear: f32,
    pub pupil_cur: f32,
}

impl AnimationEngine {
    pub fn new(seed: u32) -> Self {
        Self {
            time: 0.0,
            yaw: 0.0,
            pitch: 0.0,
            vel_yaw: 0.0,
            vel_pitch: 0.0,
            lid: 1.0,
            emotions: EmotionEngine::new(),
            behavior: BehaviorEngine::new(seed.wrapping_add(1337)),
            tears: Vec::new(),
            tear_pool: 0.0,
            moisture: 0.85,
            flinch: 0.0,
            pulse_phase: 0.0,
            blink_count: 0,
            rng: Rng::new(seed.wrapping_add(7919)),
            next_blink: 3.4,
            blink_t: 0.0,
            blink_dur: 0.19,
            blink_active: false,
            blink_depth: 1.0,
            queued_blinks: 0,
            next_tear: 1.8,
            pupil_cur: 0.38,
        }
    }

    pub fn trigger_blink(&mut self, depth: f32, slow: f32) {
        self.blink_active = true;
        self.blink_t = 0.0;
        self.blink_depth = clamp(depth, 0.25, 1.0);
        self.blink_dur = clamp(0.18 * slow, 0.1, 0.9);
        self.blink_count += 1;
    }

    pub fn trigger_double_blink(&mut self, slow: f32) {
        self.trigger_blink(1.0, slow * 0.9);
        self.queued_blinks = 1;
    }

    pub fn trigger_startle(&mut self, intensity: f32) {
        let k = clamp(intensity, 0.1, 1.0);
        self.flinch = self.flinch.max(k);
        self.emotions.pulse(EmotionId::Shock, k, 0.95);
    }

    pub fn trigger_poke(&mut self) {
        self.flinch = 1.0;
        self.trigger_blink(1.0, 0.72);
        self.emotions.pulse(EmotionId::Shock, 0.92, 0.75);
    }

    pub fn spawn_tear(&mut self, anatomy: AnatomyId) {
        if self.tears.len() >= 4 {
            return;
        }
        let anchor_t = if anatomy == AnatomyId::Entity {
            self.rng.range(0.32, 0.68)
        } else {
            self.rng.range(0.24, 0.42)
        };
        self.tears.push(TearDrop {
            anchor_t,
            x: 0.0,
            y_offset: 0.0,
            vy: 0.0,
            radius: self.rng.range(0.052, 0.074),
            swell: 0.05,
            detached: false,
            phase: self.rng.range(0.0, std::f32::consts::TAU),
            alpha: 1.0,
        });
    }

    pub fn step(&mut self, raw_dt: f32, config: &EyeConfig) -> EyePose {
        let dt = clamp(raw_dt, 0.0001, 0.06) * config.speed;
        self.time += dt;

        self.emotions
            .step(dt, config.smoothness, config.auto_return);
        let prof = self.emotions.current.clone();

        if self.emotions.freeze_remaining <= 0.0 {
            self.behavior.step(
                self.time,
                config.behavior,
                config.emotion,
                &prof,
                config.organicity,
            );
        }

        // Sub-stepped semi-implicit (symplectic) spring saccade kinematics —
        // unconditionally stable even during frame hitches and high Rage/Hunt stiffness.
        let omega = 13.5 * clamp(prof.saccade_speed, 0.25, 2.6) / config.smoothness.sqrt();
        let zeta = 0.9;
        let substeps = 4u32;
        let h = dt / substeps as f32;
        for _ in 0..substeps {
            let ay = omega * omega * (self.behavior.target_yaw - self.yaw)
                - 2.0 * zeta * omega * self.vel_yaw;
            let ap = omega * omega * (self.behavior.target_pitch - self.pitch)
                - 2.0 * zeta * omega * self.vel_pitch;
            self.vel_yaw = clamp(self.vel_yaw + ay * h, -12.0, 12.0);
            self.vel_pitch = clamp(self.vel_pitch + ap * h, -10.0, 10.0);
            self.yaw = clamp(self.yaw + self.vel_yaw * h, -0.82, 0.82);
            self.pitch = clamp(self.pitch + self.vel_pitch * h, -0.52, 0.52);
        }

        // Spontaneous blinking & Dream closure
        let is_dream = config.emotion == EmotionId::Dream && config.intensity > 0.35;
        if is_dream {
            self.blink_active = false;
            self.lid = exp_approach(self.lid, 0.0, 0.42, dt);
        } else {
            if !self.blink_active && config.blink_rate > 0.02 && self.time >= self.next_blink {
                let slow = prof.blink_slow;
                self.trigger_blink(1.0, slow);
                let lo = prof.blink_interval[0] / config.blink_rate;
                let hi = prof.blink_interval[1] / config.blink_rate;
                self.next_blink = self.time + self.rng.range(lo, hi);
            }
            let target_lid = if self.blink_active {
                self.blink_t += dt;
                let u = clamp(self.blink_t / self.blink_dur, 0.0, 1.0);
                // Fast snap shut (0..0.34), soft serene reopen (0.34..1.0)
                let close = if u < 0.34 {
                    (u / 0.34).powf(1.4)
                } else {
                    1.0 - ((u - 0.34) / 0.66).powf(0.78)
                };
                if u >= 1.0 {
                    self.blink_active = false;
                    self.moisture = (self.moisture + 0.32).min(1.45);
                    if self.queued_blinks > 0 {
                        self.queued_blinks -= 1;
                        self.next_blink = self.time + 0.14;
                    }
                }
                1.0 - close * self.blink_depth
            } else {
                exp_approach(self.lid, 1.0, 0.18, dt)
            };
            self.lid = clamp(target_lid, 0.0, 1.0);
        }

        // Moisture & tear pooling
        self.moisture = exp_approach(self.moisture, prof.moisture, 1.6, dt);
        let target_pool = clamp(prof.tear_rate * 0.92, 0.0, 1.0);
        self.tear_pool = exp_approach(
            self.tear_pool,
            target_pool,
            if target_pool > self.tear_pool {
                1.4
            } else {
                2.8
            },
            dt,
        );

        if prof.tear_rate > 0.25 && self.tear_pool > 0.35 && self.time >= self.next_tear {
            self.spawn_tear(config.anatomy);
            self.next_tear = self.time + self.rng.range(1.9, 4.4) / prof.tear_rate;
        }

        for td in &mut self.tears {
            if !td.detached {
                td.swell = (td.swell + dt * 0.72).min(1.0);
                if td.swell >= 1.0 {
                    td.detached = true;
                    td.vy = 0.06;
                }
            } else {
                td.vy = (td.vy + dt * 0.62).min(0.85);
                td.y_offset += td.vy * dt;
                td.x += (self.time * 2.4 + td.phase).sin() * 0.015 * dt;
                if td.y_offset > 0.55 {
                    td.alpha = (td.alpha - dt * 1.4).max(0.0);
                }
            }
        }
        self.tears
            .retain(|td| td.alpha > 0.02 && td.y_offset < 1.25);

        // Flinch, breath, iris peristalsis, tremor
        self.flinch = exp_approach(self.flinch, 0.0, 0.22, dt);
        let breath = (self.time * 1.05).sin() * 0.72 + (self.time * 0.43).cos() * 0.28;
        self.pulse_phase += dt * prof.iris_pulse_freq;

        let light_reflex = (0.55 - config.light) * 0.14;
        let hippus = ((self.time * 1.7).sin() * 0.008 + (self.time * 0.73).cos() * 0.005)
            * config.organicity;
        let pupil_target =
            effective_pupil_radius(&prof, config.anatomy, config, light_reflex, hippus);
        self.pupil_cur = exp_approach(self.pupil_cur, pupil_target, 0.18 * config.smoothness, dt);

        let tr = prof.tremor * 0.014 * config.organicity;
        let tremor_x = if tr > 0.0002 {
            (self.time * 47.0).sin() * tr + (self.time * 83.0).cos() * tr * 0.5
        } else {
            0.0
        };
        let tremor_y = if tr > 0.0002 {
            (self.time * 53.0).cos() * tr + (self.time * 91.0).sin() * tr * 0.5
        } else {
            0.0
        };

        EyePose {
            time: self.time,
            yaw: self.yaw + tremor_x,
            pitch: self.pitch + tremor_y,
            vel_yaw: self.vel_yaw,
            vel_pitch: self.vel_pitch,
            lid: self.lid,
            pupil: lerp(self.pupil_cur, pupil_target, 0.15),
            moisture: self.moisture,
            tear_pool: self.tear_pool,
            tears: self.tears.clone(),
            exposure: 0.78 + config.light * 0.38,
            flinch: self.flinch,
            breath,
            pulse_phase: self.pulse_phase,
            tremor_x,
            tremor_y,
            intensity: self.emotions.intensity,
            profile: prof,
        }
    }
}
