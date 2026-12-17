//! Deterministic gaze & blink behavior state machine (follow, auto, stare, reading, scan, manual, REM).

use crate::math::{clamp, exp_approach, h2, Rng};
use crate::types::{ActivityCode, BehaviorModeId, EmotionId, EmotionProfile};

#[derive(Clone, Copy, Debug)]
pub struct BehaviorDecision {
    pub target_yaw: f32,
    pub target_pitch: f32,
    pub trigger_blink: Option<(f32, f32)>,
}

#[derive(Clone, Debug)]
pub struct BehaviorEngine {
    pub activity: ActivityCode,
    pub reading_line: u8,
    pub saccade_count: u32,
    target_yaw: f32,
    target_pitch: f32,
    cursor_yaw: f32,
    cursor_pitch: f32,
    cursor_moved_at: f32,
    cursor_seen: bool,
    manual_yaw: f32,
    manual_pitch: f32,
    manual_until: f32,
    manual_pinned: bool,
    next_fixation: f32,
    next_blink: f32,
    pending_blink_at: f32,
    reading_pos: u8,
    reading_steps: u8,
    reading_next: f32,
    scan_dir: f32,
    scan_x: f32,
    scan_y: f32,
    scan_next: f32,
    rem_burst_until: f32,
    rem_next_burst: f32,
    rem_next_move: f32,
}

impl Default for BehaviorEngine {
    fn default() -> Self {
        Self {
            activity: ActivityCode::Waking,
            reading_line: 1,
            saccade_count: 0,
            target_yaw: 0.02,
            target_pitch: 0.01,
            cursor_yaw: 0.0,
            cursor_pitch: 0.0,
            cursor_moved_at: -20.0,
            cursor_seen: false,
            manual_yaw: 0.0,
            manual_pitch: 0.0,
            manual_until: 0.0,
            manual_pinned: false,
            next_fixation: 1.1,
            next_blink: 2.8,
            pending_blink_at: -1.0,
            reading_pos: 0,
            reading_steps: 7,
            reading_next: 0.2,
            scan_dir: 1.0,
            scan_x: -0.55,
            scan_y: 0.0,
            scan_next: 0.15,
            rem_burst_until: 0.0,
            rem_next_burst: 2.8,
            rem_next_move: 0.0,
        }
    }
}

impl BehaviorEngine {
    pub fn notice_cursor(
        &mut self,
        time: f32,
        yaw: f32,
        pitch: f32,
        mode: BehaviorModeId,
        rng: &mut Rng,
    ) {
        let moved = h2(yaw - self.cursor_yaw, pitch - self.cursor_pitch);
        self.cursor_yaw = clamp(yaw, -0.7, 0.7);
        self.cursor_pitch = clamp(pitch, -0.44, 0.44);
        self.cursor_seen = true;
        if moved > 0.012 {
            self.cursor_moved_at = time;
        }
        if moved > 0.58 && mode == BehaviorModeId::Follow && rng.chance(0.4) {
            self.pending_blink_at = time + rng.range(0.08, 0.22);
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn look_at(
        &mut self,
        time: f32,
        yaw: f32,
        pitch: f32,
        cur_yaw: f32,
        cur_pitch: f32,
        duration: f32,
        activity: ActivityCode,
        pin: bool,
        rng: &mut Rng,
    ) {
        self.manual_yaw = clamp(yaw, -0.72, 0.72);
        self.manual_pitch = clamp(pitch, -0.46, 0.46);
        self.manual_pinned = pin;
        self.manual_until = if pin { f32::INFINITY } else { time + duration };
        self.activity = activity;
        self.saccade_count = self.saccade_count.saturating_add(1);
        if h2(self.manual_yaw - cur_yaw, self.manual_pitch - cur_pitch) > 0.44 && rng.chance(0.5) {
            self.pending_blink_at = time + rng.range(0.10, 0.28);
        }
    }

    pub fn clear_manual(&mut self) {
        self.manual_pinned = false;
        self.manual_until = 0.0;
    }

    pub fn on_mode_change(&mut self, time: f32, mode: BehaviorModeId) {
        self.next_fixation = time;
        if mode != BehaviorModeId::Manual {
            self.manual_pinned = false;
        }
        match mode {
            BehaviorModeId::Reading => {
                self.reading_line = 0;
                self.reading_pos = 0;
                self.reading_steps = 7;
                self.reading_next = time + 0.2;
                self.activity = ActivityCode::Reading;
            }
            BehaviorModeId::Scan => {
                self.scan_dir = 1.0;
                self.scan_x = -0.58;
                self.scan_y = -0.06;
                self.scan_next = time + 0.15;
                self.activity = ActivityCode::Scanning;
            }
            BehaviorModeId::Stare => self.activity = ActivityCode::Staring,
            BehaviorModeId::Auto => self.activity = ActivityCode::Autonomous,
            BehaviorModeId::Manual => {
                self.manual_pinned = true;
                self.activity = ActivityCode::ManualHold;
            }
            BehaviorModeId::Follow => {
                self.activity = if self.cursor_seen {
                    ActivityCode::FollowingCursor
                } else {
                    ActivityCode::CalmlyObserving
                };
            }
        }
    }

    pub fn on_emotion_change(
        &mut self,
        time: f32,
        emotion: EmotionId,
        cur_yaw: f32,
        cur_pitch: f32,
        rng: &mut Rng,
    ) {
        if self.manual_pinned {
            return;
        }
        match emotion {
            EmotionId::Dream => {
                self.rem_next_burst = time + rng.range(2.2, 4.6);
                self.activity = ActivityCode::Dreaming;
            }
            EmotionId::Shock => {
                let (ty, tp) = if self.cursor_seen {
                    (self.cursor_yaw * 0.4, self.cursor_pitch * 0.4)
                } else {
                    (0.0, -0.02)
                };
                self.look_at(
                    time,
                    ty,
                    tp,
                    cur_yaw,
                    cur_pitch,
                    1.4,
                    ActivityCode::FrozenShock,
                    false,
                    rng,
                );
            }
            EmotionId::Rage | EmotionId::Hunt => {
                let ty = if self.cursor_seen {
                    self.cursor_yaw * 0.55
                } else {
                    0.0
                };
                let act = if emotion == EmotionId::Hunt {
                    ActivityCode::Hunting
                } else {
                    ActivityCode::IntenseRage
                };
                self.look_at(time, ty, -0.02, cur_yaw, cur_pitch, 2.2, act, false, rng);
            }
            EmotionId::Disgust => {
                let side = if self.cursor_yaw >= 0.0 { -1.0 } else { 1.0 };
                let away = side * rng.range(0.32, 0.52);
                self.look_at(
                    time,
                    away,
                    0.06,
                    cur_yaw,
                    cur_pitch,
                    1.8,
                    ActivityCode::LookingAway,
                    false,
                    rng,
                );
            }
            EmotionId::Love => {
                let ty = if self.cursor_seen {
                    self.cursor_yaw * 0.28
                } else {
                    0.0
                };
                self.look_at(
                    time,
                    ty,
                    0.0,
                    cur_yaw,
                    cur_pitch,
                    2.8,
                    ActivityCode::SoftLove,
                    false,
                    rng,
                );
            }
            EmotionId::StronglyInLove => {
                let ty = if self.cursor_seen {
                    self.cursor_yaw * 0.22
                } else {
                    0.0
                };
                self.look_at(
                    time,
                    ty,
                    -0.015,
                    cur_yaw,
                    cur_pitch,
                    3.2,
                    ActivityCode::Enamored,
                    false,
                    rng,
                );
            }
            EmotionId::Sadness => {
                let ty = rng.range(-0.22, -0.06);
                let tp = rng.range(0.20, 0.30);
                self.look_at(
                    time,
                    ty,
                    tp,
                    cur_yaw,
                    cur_pitch,
                    3.6,
                    ActivityCode::DowncastSad,
                    false,
                    rng,
                );
            }
            EmotionId::Fear => {
                self.manual_until = 0.0;
                self.next_fixation = time + 0.14;
                self.activity = ActivityCode::DartingFear;
            }
            EmotionId::Focus => {
                self.look_at(
                    time,
                    0.0,
                    0.0,
                    cur_yaw,
                    cur_pitch,
                    2.4,
                    ActivityCode::Focused,
                    false,
                    rng,
                );
            }
            EmotionId::Sleepy => self.activity = ActivityCode::Drowsy,
            EmotionId::Neutral => self.activity = ActivityCode::CalmlyObserving,
        }
        self.next_blink = self.next_blink.min(time + rng.range(1.6, 5.0));
    }

    fn schedule_next_blink(
        &mut self,
        time: f32,
        p: &EmotionProfile,
        blink_rate: f32,
        organicity: f32,
        rng: &mut Rng,
    ) {
        if blink_rate <= 0.01 {
            self.next_blink = time + 999.0;
            return;
        }
        let rate = blink_rate.max(0.08);
        let skew = 1.15 + clamp(organicity, 0.0, 1.0) * 0.8;
        let span = (p.blink_min + (p.blink_max - p.blink_min) * rng.next_f32().powf(skew)) / rate;
        self.next_blink = time + clamp(span, 0.45, 42.0);
    }

    #[allow(clippy::too_many_arguments)]
    fn pick_autonomous(
        &mut self,
        time: f32,
        cur_yaw: f32,
        cur_pitch: f32,
        emotion: EmotionId,
        p: &EmotionProfile,
        organicity: f32,
        rng: &mut Rng,
    ) {
        self.saccade_count = self.saccade_count.saturating_add(1);
        let roll = rng.next_f32();
        let org = clamp(organicity, 0.0, 1.3);

        if emotion == EmotionId::Fear {
            let side = if self.target_yaw > 0.08 {
                -1.0
            } else if self.target_yaw < -0.08 {
                1.0
            } else if rng.chance(0.5) {
                -1.0
            } else {
                1.0
            };
            self.target_yaw = side * rng.range(0.22, 0.62);
            self.target_pitch = rng.gauss_approx() * 0.24 + p.gaze_bias_y;
            self.activity = ActivityCode::DartingFear;
            self.next_fixation = time + rng.range(0.26, 0.78);
            return;
        }
        if emotion == EmotionId::Sadness {
            if roll < 0.82 {
                self.target_yaw = p.gaze_bias_x + rng.gauss_approx() * 0.2;
                self.target_pitch = rng.range(0.18, 0.34);
            } else {
                self.target_yaw = rng.gauss_approx() * 0.1;
                self.target_pitch = rng.range(0.04, 0.14);
            }
            self.activity = ActivityCode::DowncastSad;
            self.next_fixation = time + rng.range(2.8, 6.2);
            return;
        }
        if matches!(emotion, EmotionId::Love | EmotionId::StronglyInLove) && roll < 0.78 {
            self.target_yaw = rng.gauss_approx() * 0.055;
            self.target_pitch = rng.gauss_approx() * 0.035 + p.gaze_bias_y;
            self.activity = if emotion == EmotionId::StronglyInLove {
                ActivityCode::Enamored
            } else {
                ActivityCode::SoftLove
            };
            self.next_fixation = time + rng.range(2.6, 5.4);
            return;
        }

        if emotion == EmotionId::Sleepy && roll < 0.65 {
            self.target_yaw = rng.gauss_approx() * 0.18;
            self.target_pitch = rng.range(0.08, 0.28) + p.gaze_bias_y * 0.5;
            self.activity = ActivityCode::Drowsy;
        } else if roll < 0.38 {
            self.target_yaw = rng.gauss_approx() * (0.05 + org * 0.05) + p.gaze_bias_x;
            self.target_pitch = rng.gauss_approx() * (0.04 + org * 0.04) + p.gaze_bias_y * 0.5;
            self.activity = ActivityCode::CalmlyObserving;
        } else if roll < 0.56 && self.cursor_seen {
            self.target_yaw = self.cursor_yaw * 0.85;
            self.target_pitch = self.cursor_pitch * 0.85;
            self.activity = ActivityCode::FollowingCursor;
        } else if roll < 0.80 {
            let side = if rng.chance(0.5) { -1.0 } else { 1.0 };
            self.target_yaw = side * rng.range(0.26, 0.56);
            self.target_pitch = rng.gauss_approx() * 0.18 + p.gaze_bias_y;
            self.activity = ActivityCode::Autonomous;
        } else {
            self.target_yaw = rng.gauss_approx() * 0.22;
            self.target_pitch = rng.range(-0.22, 0.24) + p.gaze_bias_y;
            self.activity = ActivityCode::Autonomous;
        }

        let base_delay = rng.range(1.0, 3.0);
        let restlessness = (p.restlessness * (0.45 + org * 0.75)).max(0.18);
        self.next_fixation = time + base_delay / restlessness;

        if h2(self.target_yaw - cur_yaw, self.target_pitch - cur_pitch) > 0.46
            && rng.chance(0.32 * org)
        {
            self.pending_blink_at = time + rng.range(0.08, 0.24);
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn update(
        &mut self,
        time: f32,
        dt: f32,
        mode: BehaviorModeId,
        emotion: EmotionId,
        profile: &EmotionProfile,
        cur_yaw: f32,
        cur_pitch: f32,
        blink_rate: f32,
        organicity: f32,
        frozen: bool,
        rng: &mut Rng,
    ) -> BehaviorDecision {
        let mut trigger_blink = None;

        if emotion == EmotionId::Dream {
            if time > self.rem_next_burst {
                self.rem_burst_until = time + rng.range(1.6, 4.2);
                self.rem_next_burst = self.rem_burst_until + rng.range(4.0, 10.0);
                self.rem_next_move = time;
            }
            if time < self.rem_burst_until {
                self.activity = ActivityCode::RemBurst;
                if time >= self.rem_next_move {
                    self.target_yaw = rng.range(-0.55, 0.55);
                    self.target_pitch = rng.range(-0.28, 0.12);
                    self.rem_next_move = time + rng.range(0.14, 0.36);
                    self.saccade_count = self.saccade_count.saturating_add(1);
                }
            } else {
                self.activity = ActivityCode::Dreaming;
                self.target_yaw = exp_approach(self.target_yaw, 0.0, dt, 1.8);
                self.target_pitch = exp_approach(self.target_pitch, -0.14, dt, 1.8);
            }
            return BehaviorDecision {
                target_yaw: self.target_yaw,
                target_pitch: self.target_pitch,
                trigger_blink: None,
            };
        }

        if !frozen {
            if self.manual_pinned || time < self.manual_until {
                self.target_yaw = self.manual_yaw;
                self.target_pitch = self.manual_pitch;
            } else {
                match mode {
                    BehaviorModeId::Manual => {
                        self.target_yaw = self.manual_yaw;
                        self.target_pitch = self.manual_pitch;
                        self.activity = ActivityCode::ManualHold;
                    }
                    BehaviorModeId::Stare => {
                        self.target_yaw = profile.gaze_bias_x * 0.4;
                        self.target_pitch = profile.gaze_bias_y * 0.4;
                        self.activity = ActivityCode::Staring;
                    }
                    BehaviorModeId::Reading => {
                        if time >= self.reading_next {
                            self.saccade_count = self.saccade_count.saturating_add(1);
                            self.reading_pos = self.reading_pos.wrapping_add(1);
                            if self.reading_pos > 2 && rng.chance(0.11) {
                                self.reading_pos -= 2;
                            }
                            if self.reading_pos >= self.reading_steps {
                                self.reading_pos = 0;
                                self.reading_line = (self.reading_line + 1) % 6;
                                self.reading_steps = rng.range(6.0, 10.0).round() as u8;
                                if rng.chance(0.65) {
                                    self.pending_blink_at = time + 0.04;
                                }
                                self.reading_next = time + rng.range(0.28, 0.52);
                            } else {
                                let extra = if rng.chance(0.16) {
                                    rng.range(0.28, 0.72)
                                } else {
                                    0.0
                                };
                                self.reading_next = time + rng.range(0.15, 0.38) + extra;
                            }
                            let denom = (self.reading_steps.saturating_sub(1)).max(1) as f32;
                            self.target_yaw = -0.52
                                + (self.reading_pos as f32 / denom) * 1.04
                                + rng.gauss_approx() * 0.02;
                            self.target_pitch = -0.02 + self.reading_line as f32 * 0.062;
                            self.activity = ActivityCode::Reading;
                        }
                    }
                    BehaviorModeId::Scan => {
                        if time >= self.scan_next {
                            self.saccade_count = self.saccade_count.saturating_add(1);
                            self.scan_x += self.scan_dir * rng.range(0.22, 0.34);
                            if self.scan_x > 0.62 {
                                self.scan_x = 0.62;
                                self.scan_dir = -1.0;
                                self.scan_y = rng.range(-0.2, 0.22);
                                self.scan_next = time + rng.range(0.35, 0.65);
                            } else if self.scan_x < -0.62 {
                                self.scan_x = -0.62;
                                self.scan_dir = 1.0;
                                self.scan_y = rng.range(-0.2, 0.22);
                                self.scan_next = time + rng.range(0.35, 0.65);
                            } else {
                                self.scan_next = time + rng.range(0.18, 0.36);
                            }
                            self.target_yaw = self.scan_x;
                            self.target_pitch = self.scan_y + rng.gauss_approx() * 0.03;
                            self.activity = ActivityCode::Scanning;
                        }
                    }
                    BehaviorModeId::Follow => {
                        let cursor_fresh = self.cursor_seen && (time - self.cursor_moved_at) < 3.6;
                        if cursor_fresh {
                            self.target_yaw = self.cursor_yaw;
                            self.target_pitch = self.cursor_pitch;
                            self.activity = ActivityCode::FollowingCursor;
                            self.next_fixation = time + rng.range(1.4, 2.8);
                        } else if time >= self.next_fixation {
                            self.pick_autonomous(
                                time, cur_yaw, cur_pitch, emotion, profile, organicity, rng,
                            );
                        }
                    }
                    BehaviorModeId::Auto => {
                        if time >= self.next_fixation {
                            self.pick_autonomous(
                                time, cur_yaw, cur_pitch, emotion, profile, organicity, rng,
                            );
                        }
                    }
                }
            }
        }

        if blink_rate > 0.01 {
            if self.pending_blink_at > 0.0 && time >= self.pending_blink_at {
                self.pending_blink_at = -1.0;
                trigger_blink = Some((1.0, 1.0));
                self.schedule_next_blink(time, profile, blink_rate, organicity, rng);
            } else if time >= self.next_blink {
                let depth = if rng.chance(0.14) {
                    rng.range(0.55, 0.85)
                } else {
                    1.0
                };
                trigger_blink = Some((depth, 1.0));
                self.schedule_next_blink(time, profile, blink_rate, organicity, rng);
            }
        }

        BehaviorDecision {
            target_yaw: clamp(self.target_yaw, -0.74, 0.74),
            target_pitch: clamp(self.target_pitch, -0.48, 0.48),
            trigger_blink,
        }
    }
}
