use crate::anatomy::{build_human_rig, entity_aperture_at, human_aperture_at};
use crate::behavior::{BehaviorEngine, ACT_AWAKENING, ACT_LOOKING_AT_YOU};
use crate::emotions::EmotionEngine;
use crate::math::{clamp, exp_approach, h2, lerp, smoother, Rng};
use crate::types::{
    AnatomyId, EmotionId, EyeConfig, EyePose, StepEvents, TearDrop, TearState, TearTrailPt,
    EV_BLINK, EV_BOOT_COMPLETE, EV_EMOTION_DECAY, EV_SACCADE, EV_TEAR,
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
    pub near_focus: f32,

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
    queued_blinks: u32,
    queued_slow: f32,

    pub tear_pool: f32,
    tear_drops: Vec<TearDrop>,
    tear_cooldown: f32,
    tear_just_blinked: bool,
    tear_manual_pending: bool,

    drift_x: f32,
    drift_y: f32,
    micro_x: f32,
    micro_y: f32,
    next_micro: f32,

    boot_start: f32,
    booted: bool,
    pub last_events: StepEvents,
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
            yaw: 0.04,
            pitch: 0.1,
            vel_yaw: 0.0,
            vel_pitch: 0.0,
            pupil: 0.4,
            lid: 0.0,
            pupil_goal: 0.38,
            moisture: 0.86,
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
            tear_drops: Vec::new(),
            tear_cooldown: 0.8,
            tear_just_blinked: false,
            tear_manual_pending: false,
            drift_x: 0.0,
            drift_y: 0.0,
            micro_x: 0.0,
            micro_y: 0.0,
            next_micro: 0.45,
            boot_start: 0.0,
            booted: false,
            last_events: StepEvents::default(),
        }
    }

    pub fn reboot(&mut self) {
        self.boot_start = self.time;
        self.booted = false;
        self.sleep = 0.0;
        self.behavior.activity_id = ACT_AWAKENING;
    }

    pub fn skip_boot(&mut self) {
        self.boot_start = self.time - 2.0;
        self.booted = true;
        self.lid = 1.0;
    }

    pub fn blink(&mut self, depth: f32, slow: f32) -> Option<f32> {
        if self.blink_phase != BlinkPhase::Idle {
            self.queued_blinks = (self.queued_blinks + 1).min(2);
            self.queued_slow = slow;
            return None;
        }
        let p = &self.emotions.current;
        let s = slow * p.blink_slow * self.rng.range(0.84, 1.2);
        self.blink_phase = BlinkPhase::Closing;
        self.blink_t = 0.0;
        self.blink_depth = clamp(depth, 0.25, 1.0);
        self.blink_closing = self.rng.range(0.062, 0.105) * s.sqrt();
        let sleepy_extra = if self.emotions.target == EmotionId::Sleepy && self.rng.next_f32() < 0.34 {
            self.rng.range(0.24, 0.95)
        } else {
            0.0
        };
        self.blink_hold = self.rng.range(0.014, 0.065) * s + sleepy_extra;
        self.blink_opening = self.rng.range(0.14, 0.26) * s;
        self.blink_count = self.blink_count.wrapping_add(1);
        Some(self.blink_depth)
    }

    pub fn double_blink(&mut self) -> Option<f32> {
        let d = self.blink(1.0, 0.85);
        self.queued_blinks = self.queued_blinks.max(1);
        self.queued_slow = 0.85;
        d
    }

    pub fn trigger_tear(&mut self) {
        self.tear_pool = self.tear_pool.max(0.88);
        self.tear_manual_pending = true;
        self.moisture = self.moisture.max(1.25);
    }

    pub fn flinch_stimulus(&mut self, amount: f32, arousal_boost: f32) {
        self.flinch = clamp(self.flinch.max(amount), 0.0, 1.0);
        self.arousal = clamp(self.arousal + arousal_boost, 0.0, 1.0);
    }

    pub fn dilate(&mut self, amount: f32) {
        self.arousal = clamp(self.arousal + amount, 0.0, 1.0);
    }

    fn spawn_tear(&mut self, config: &EyeConfig, pose_stub: &EyePose) -> bool {
        if self.tear_drops.len() >= 2 {
            return false;
        }
        let anchor_t = if self.rng.next_f32() < 0.72 {
            self.rng.range(0.26, 0.40)
        } else {
            self.rng.range(0.56, 0.68)
        };
        let params = config.active_params();
        let (spawn_x, spawn_y) = if config.anatomy == AnatomyId::Entity {
            let mid = entity_aperture_at(0.0, pose_stub, params);
            let sx = lerp(mid.left_x, mid.right_x, anchor_t);
            let sy = entity_aperture_at(sx, pose_stub, params).lower + 0.01;
            (sx, sy)
        } else {
            let rig = build_human_rig(config.anatomy, params, pose_stub);
            let sx = lerp(rig.left_x, rig.right_x, anchor_t);
            let sy = human_aperture_at(sx, &rig, pose_stub).lower + 0.01;
            (sx, sy)
        };
        let vx = (if anchor_t < 0.5 { -0.025 } else { 0.025 }) + self.rng.range(-0.015, 0.015);
        let radius = self.rng.range(0.042, 0.056);
        self.tear_drops.push(TearDrop {
            x: spawn_x,
            y: spawn_y,
            vx,
            vy: 0.035,
            radius,
            stretch: 1.0,
            alpha: 0.96,
            age: 0.0,
            anchor_t,
            trail: vec![TearTrailPt { x: spawn_x, y: spawn_y, a: 0.55 }],
        });
        self.tear_pool = (self.tear_pool - 0.52).max(0.22);
        self.tear_cooldown = self.rng.range(3.2, 6.2);
        true
    }

    fn update_tears(&mut self, dt: f32, tear_amount: f32, config: &EyeConfig, pose_stub: &EyePose) -> bool {
        let mut spawned = false;
        if self.tear_cooldown > 0.0 {
            self.tear_cooldown = (self.tear_cooldown - dt).max(0.0);
        }

        if self.tear_manual_pending {
            self.tear_manual_pending = false;
            spawned = self.spawn_tear(config, pose_stub);
        } else if tear_amount > 0.12 && self.lid > 0.2 {
            let fill_rate = 0.22 * tear_amount * (0.7 + config.organicity * 0.45);
            self.tear_pool = clamp(self.tear_pool + fill_rate * dt, 0.0, 1.05);
            let blink_nudge = self.tear_just_blinked && self.tear_pool > 0.62;
            if (self.tear_pool >= 0.94 || blink_nudge) && self.tear_cooldown <= 0.0 {
                spawned = self.spawn_tear(config, pose_stub);
            }
        } else {
            self.tear_pool = exp_approach(self.tear_pool, 0.0, dt, 1.8);
        }
        self.tear_just_blinked = false;

        let mut i = self.tear_drops.len();
        while i > 0 {
            i -= 1;
            let d = &mut self.tear_drops[i];
            d.age += dt;
            let gravity = if d.age < 0.55 { 0.09 } else { 0.34 };
            d.vy = (d.vy + gravity * dt).min(0.88);
            d.vx += (d.age * 5.2 + d.anchor_t * 11.0).sin() * 0.035 * dt;
            d.vx *= (-dt * 1.4).exp();
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            d.stretch = clamp(1.0 + d.vy * 1.35, 1.0, 1.85);

            let push_trail = match d.trail.last() {
                None => true,
                Some(last) => h2(d.x - last.x, d.y - last.y) > 0.028,
            };
            if push_trail {
                d.trail.push(TearTrailPt {
                    x: d.x,
                    y: d.y - d.radius * 0.35,
                    a: 0.55 * d.alpha,
                });
                if d.trail.len() > 26 {
                    d.trail.remove(0);
                }
            }
            for tp in &mut d.trail {
                tp.a -= dt * 0.18;
            }
            d.trail.retain(|tp| tp.a > 0.02);

            if d.y > 0.88 {
                d.alpha -= dt * 1.35;
            }
            if d.alpha <= 0.02 || d.y > 1.55 {
                self.tear_drops.remove(i);
            }
        }
        spawned
    }

    pub fn step(&mut self, dt_raw: f32, config: &EyeConfig) -> EyePose {
        let mut ev = StepEvents::default();
        let dt = clamp(if dt_raw.is_finite() { dt_raw } else { 0.016 }, 0.0005, 0.05) * clamp(config.speed, 0.15, 3.0);
        self.time += dt;
        let t = self.time;

        let decayed = self
            .emotions
            .update(dt, config.auto_return, config.organicity, config.transition_smoothness);
        if decayed {
            ev.flags |= EV_EMOTION_DECAY;
        }
        let profile = self.emotions.current;
        let (eff_emo, eff_int) = self.emotions.effective_target();

        let is_dream = eff_emo == EmotionId::Dream;
        self.sleep = exp_approach(self.sleep, if is_dream { 1.0 } else { 0.0 }, dt, if is_dream { 0.72 } else { 0.36 });
        self.flinch = exp_approach(self.flinch, 0.0, dt, 0.3);
        self.arousal = exp_approach(self.arousal, 0.0, dt, 2.8);
        self.moisture = exp_approach(self.moisture, profile.moisture * 0.82, dt, 3.4);

        self.pulse_phase += dt * profile.iris_pulse_freq;
        self.breath_phase += dt
            * if is_dream {
                0.42
            } else {
                lerp(0.55, 1.25, clamp(profile.hood_tension, 0.0, 1.0))
            };

        let is_frozen = self.emotions.freeze_remaining > 0.0;
        let decision = self.behavior.update(
            t,
            dt,
            self.yaw,
            self.pitch,
            config.behavior,
            config.autonomous,
            eff_emo,
            &profile,
            config.blink_rate,
            config.organicity,
            is_frozen,
            self.blink_phase == BlinkPhase::Idle,
            self.sleep,
            &mut self.rng,
        );

        if decision.did_saccade {
            ev.flags |= EV_SACCADE;
            ev.saccade_yaw = decision.target_yaw;
            ev.saccade_pitch = decision.target_pitch;
        }
        if let Some((depth, slow)) = decision.trigger_blink {
            if let Some(bd) = self.blink(depth, slow) {
                ev.flags |= EV_BLINK;
                ev.blink_depth = bd;
            }
            if depth >= 0.95 && self.rng.next_f32() < 0.12 * config.organicity {
                self.queued_blinks = 1;
                self.queued_slow = 0.88;
            }
        }

        // Substepped ballistic saccade spring
        let base_stiff = if config.behavior == crate::types::BehaviorModeId::Reading || is_dream {
            860.0
        } else {
            480.0
        };
        let k = base_stiff * clamp(profile.saccade_speed, 0.25, 2.8);
        let damping = 2.0 * k.sqrt() * if profile.saccade_speed > 1.7 { 0.84 } else { 0.93 };
        let substeps = ((dt / 0.004).ceil() as usize).max(1);
        let h = dt / substeps as f32;
        for _ in 0..substeps {
            self.vel_yaw += (k * (decision.target_yaw - self.yaw) - damping * self.vel_yaw) * h;
            self.vel_pitch += (k * (decision.target_pitch - self.pitch) - damping * self.vel_pitch) * h;
            self.yaw += self.vel_yaw * h;
            self.pitch += self.vel_pitch * h;
        }

        // Fixational drift & microsaccades
        let org = if config.autonomous { config.organicity } else { config.organicity * 0.25 };
        let jit = 0.01 * org + profile.gaze_jitter * 0.03;
        let dx_tgt = self.rng.gauss() * jit;
        let dy_tgt = self.rng.gauss() * jit * 0.78;
        self.drift_x = exp_approach(self.drift_x, dx_tgt, dt, 0.55);
        self.drift_y = exp_approach(self.drift_y, dy_tgt, dt, 0.55);
        if t >= self.next_micro {
            self.micro_x = self.rng.gauss() * jit * 1.15;
            self.micro_y = self.rng.gauss() * jit * 0.85;
            self.next_micro = t + self.rng.range(0.22, 1.55) / (0.6 + profile.gaze_jitter * 2.2);
        }
        self.micro_x = exp_approach(self.micro_x, 0.0, dt, 0.42);
        self.micro_y = exp_approach(self.micro_y, 0.0, dt, 0.42);

        // Blink envelope
        match self.blink_phase {
            BlinkPhase::Idle => {}
            BlinkPhase::Closing => {
                self.blink_t += dt;
                let p = clamp(self.blink_t / self.blink_closing.max(1e-4), 0.0, 1.0);
                self.blink_lid = 1.0 - self.blink_depth * smoother(p.powf(0.78));
                if p >= 1.0 {
                    self.blink_phase = BlinkPhase::Hold;
                    self.blink_t = 0.0;
                    self.moisture = self.moisture.max(profile.moisture * 1.14);
                    self.tear_just_blinked = true;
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
                let p = clamp(self.blink_t / self.blink_opening.max(1e-4), 0.0, 1.0);
                self.blink_lid = 1.0 - self.blink_depth + self.blink_depth * smoother(p);
                if p >= 1.0 {
                    self.blink_phase = BlinkPhase::Idle;
                    self.blink_lid = 1.0;
                    if self.queued_blinks > 0 {
                        self.queued_blinks -= 1;
                        let qs = self.queued_slow;
                        if let Some(bd) = self.blink(1.0, qs) {
                            ev.flags |= EV_BLINK;
                            ev.blink_depth = bd;
                        }
                    }
                }
            }
        }

        // Delayed asymmetric pupillary light reflex + hippus
        let hippus = (t * 1.85 + (t * 0.47).sin() * 2.1).sin() * (0.007 + profile.tremor * 0.015)
            + (t * 0.33).sin() * 0.006;
        let light_shift = lerp(0.10, -0.09, clamp(config.light, 0.0, 1.0).powf(0.8));
        let raw_pupil = (profile.pupil_size
            + light_shift
            + self.arousal * 0.065
            + self.flinch * 0.045
            - self.near_focus * 0.04
            + hippus)
            * clamp(config.pupil_scale, 0.4, 2.0);
        self.pupil_goal = exp_approach(self.pupil_goal, raw_pupil, dt, 0.1);
        let pupil_tau = if self.pupil_goal < self.pupil { 0.2 } else { 0.62 };
        self.pupil = exp_approach(self.pupil, clamp(self.pupil_goal, 0.14, 0.72), dt, pupil_tau);

        // Boot awakening
        let boot = smoother((t - self.boot_start - 0.16) / 0.88);
        if !self.booted && boot >= 1.0 {
            self.booted = true;
            self.behavior
                .look_at(t, 0.0, -0.01, self.yaw, self.pitch, 1.8, ACT_LOOKING_AT_YOU, false, &mut self.rng);
            ev.flags |= EV_BOOT_COMPLETE;
        }
        let rem_flutter = self.sleep * if self.behavior.is_in_rem_burst(t) { (t * 14.0).sin().abs() * 0.032 } else { 0.0 };
        let flinch_close = if self.flinch > 0.72 { (self.flinch - 0.72) * 1.1 } else { 0.0 };
        self.lid = clamp(self.blink_lid * (1.0 - self.sleep) * boot - flinch_close + rem_flutter, 0.0, 1.0);

        let trem = profile.tremor * 0.01;
        let tremor_x = if trem > 0.0002 { ((t * 47.3).sin() * 0.6 + (t * 79.1).sin() * 0.4) * trem } else { 0.0 };
        let tremor_y = if trem > 0.0002 { ((t * 53.7).cos() * 0.6 + (t * 89.3).sin() * 0.4) * trem } else { 0.0 };

        let bell = (1.0 - self.lid) * 0.08 * (1.0 - self.sleep);
        let breath = (self.breath_phase + (self.breath_phase * 0.17).sin() * 1.3).sin();

        let mut pose = EyePose {
            time: t,
            yaw: self.yaw + self.drift_x + self.micro_x + tremor_x * 1.4,
            pitch: self.pitch + self.drift_y + self.micro_y + tremor_y * 1.4 - bell,
            vel_yaw: self.vel_yaw,
            vel_pitch: self.vel_pitch,
            lid: self.lid,
            profile,
            pupil: self.pupil,
            moisture: clamp(self.moisture, 0.35, 1.5),
            tears: TearState { pool: self.tear_pool, drops: Vec::new() },
            exposure: 0.76 + config.light * 0.40,
            flinch: self.flinch,
            breath,
            pulse_phase: self.pulse_phase,
            tremor_x,
            tremor_y,
            intensity: eff_int,
        };

        if self.update_tears(dt, profile.tear_amount, config, &pose) {
            ev.flags |= EV_TEAR;
        }
        pose.tears.pool = self.tear_pool;
        pose.tears.drops = self.tear_drops.clone();
        self.last_events = ev;
        pose
    }

    pub fn tear_drop_count(&self) -> usize {
        self.tear_drops.len()
    }
}

pub fn create_snapshot_pose(emotion: EmotionId, intensity: f32, yaw: f32, pitch: Option<f32>) -> EyePose {
    let mut ee = EmotionEngine::default();
    ee.snap_to(emotion, intensity);
    let p = ee.current;
    let is_dream = emotion == EmotionId::Dream;
    let is_sad = emotion == EmotionId::Sadness;
    EyePose {
        time: 4.2,
        yaw,
        pitch: pitch.unwrap_or(p.gaze_bias_y * 0.85),
        vel_yaw: 0.0,
        vel_pitch: 0.0,
        lid: if is_dream { 0.0 } else { 1.0 },
        profile: p,
        pupil: clamp(p.pupil_size, 0.16, 0.70),
        moisture: clamp(p.moisture, 0.4, 1.45),
        tears: if is_sad {
            TearState {
                pool: 0.92,
                drops: vec![TearDrop {
                    x: -0.44,
                    y: 0.56,
                    vx: -0.01,
                    vy: 0.22,
                    radius: 0.052,
                    stretch: 1.32,
                    alpha: 0.96,
                    age: 0.8,
                    anchor_t: 0.31,
                    trail: vec![
                        TearTrailPt { x: -0.42, y: 0.36, a: 0.3 },
                        TearTrailPt { x: -0.43, y: 0.44, a: 0.42 },
                        TearTrailPt { x: -0.435, y: 0.50, a: 0.52 },
                    ],
                }],
            }
        } else {
            TearState { pool: 0.0, drops: Vec::new() }
        },
        exposure: 0.98,
        flinch: 0.0,
        breath: 0.15,
        pulse_phase: 2.1,
        tremor_x: 0.0,
        tremor_y: 0.0,
        intensity,
    }
}
