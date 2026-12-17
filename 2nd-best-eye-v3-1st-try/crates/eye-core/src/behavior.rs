use crate::math::{clamp, exp_approach, h2, Rng};
use crate::types::{BehaviorModeId, EmotionId, EmotionProfile};

#[derive(Clone, Copy, Debug)]
pub struct BehaviorDecision {
    pub target_yaw: f32,
    pub target_pitch: f32,
    pub trigger_blink: Option<(f32, f32)>,
    pub did_saccade: bool,
}

#[derive(Clone, Debug)]
pub struct BehaviorEngine {
    /// Numeric activity ID translated to readable Russian/English labels in the UI.
    pub activity_id: u32,
    pub activity_arg: u32,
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

    typing_until: f32,
    typing_x: f32,

    next_fixation: f32,
    next_blink: f32,
    pending_blink_at: f32,

    read_line: u32,
    read_pos: u32,
    read_steps: u32,
    read_next: f32,

    scan_dir: f32,
    scan_x: f32,
    scan_y: f32,
    scan_next: f32,

    rem_burst_until: f32,
    rem_next_burst: f32,
    rem_next_move: f32,
}

// Activity IDs (mapped in TypeScript & CLI)
pub const ACT_AWAKENING: u32 = 0;
pub const ACT_LOOKING_AT_YOU: u32 = 1;
pub const ACT_POINTED: u32 = 2;
pub const ACT_READING_LINES: u32 = 3;
pub const ACT_SCANNING: u32 = 4;
pub const ACT_STARE_LOCK: u32 = 5;
pub const ACT_AUTONOMOUS: u32 = 6;
pub const ACT_MANUAL_HOLD: u32 = 7;
pub const ACT_FOLLOW_CURSOR: u32 = 8;
pub const ACT_CALM_OBSERVE: u32 = 9;
pub const ACT_FALLING_ASLEEP: u32 = 10;
pub const ACT_FROZEN_SHOCK: u32 = 11;
pub const ACT_HUNT_LOCK: u32 = 12;
pub const ACT_RAGE_GLARE: u32 = 13;
pub const ACT_DISGUST_AVERT: u32 = 14;
pub const ACT_LOVE_HOLD: u32 = 15;
pub const ACT_SAD_DOWNCAST: u32 = 16;
pub const ACT_FEAR_DART: u32 = 17;
pub const ACT_FOCUS_DEEP: u32 = 18;
pub const ACT_SLEEPY_DOZE: u32 = 19;
pub const ACT_STUDYING_YOU: u32 = 20;
pub const ACT_CHECK_CURSOR: u32 = 21;
pub const ACT_CAUGHT_MOTION: u32 = 22;
pub const ACT_PEER_SPACE: u32 = 23;
pub const ACT_READ_LINE_N: u32 = 24;
pub const ACT_SCAN_RIGHT: u32 = 25;
pub const ACT_SCAN_LEFT: u32 = 26;
pub const ACT_REM_DREAM: u32 = 27;
pub const ACT_DEEP_SLEEP: u32 = 28;
pub const ACT_READ_TYPING: u32 = 29;
pub const ACT_AWAIT_CMD: u32 = 30;
pub const ACT_FOLLOW_LOVE: u32 = 31;
pub const ACT_FOLLOW_SAD: u32 = 32;

impl Default for BehaviorEngine {
    fn default() -> Self {
        Self {
            activity_id: ACT_AWAKENING,
            activity_arg: 0,
            saccade_count: 0,
            target_yaw: 0.04,
            target_pitch: 0.08,
            cursor_yaw: 0.0,
            cursor_pitch: 0.0,
            cursor_moved_at: -20.0,
            cursor_seen: false,
            manual_yaw: 0.0,
            manual_pitch: 0.0,
            manual_until: 0.0,
            manual_pinned: false,
            typing_until: 0.0,
            typing_x: -0.22,
            next_fixation: 1.1,
            next_blink: 2.4,
            pending_blink_at: -1.0,
            read_line: 0,
            read_pos: 0,
            read_steps: 7,
            read_next: 0.0,
            scan_dir: 1.0,
            scan_x: -0.55,
            scan_y: 0.0,
            scan_next: 0.0,
            rem_burst_until: 0.0,
            rem_next_burst: 2.8,
            rem_next_move: 0.0,
        }
    }
}

impl BehaviorEngine {
    pub fn notice_cursor(&mut self, time: f32, yaw: f32, pitch: f32, mode: BehaviorModeId, rng: &mut Rng) {
        let moved = h2(yaw - self.cursor_yaw, pitch - self.cursor_pitch);
        self.cursor_yaw = clamp(yaw, -0.72, 0.72);
        self.cursor_pitch = clamp(pitch, -0.48, 0.48);
        self.cursor_seen = true;
        if moved > 0.012 {
            self.cursor_moved_at = time;
        }
        if moved > 0.58 && mode == BehaviorModeId::Follow && rng.next_f32() < 0.42 {
            self.pending_blink_at = time + rng.range(0.08, 0.22);
        }
    }

    pub fn notice_typing(&mut self, time: f32, char_count: u32, rng: &mut Rng) {
        self.typing_until = time + 1.25;
        self.typing_x = clamp(-0.36 + char_count as f32 * 0.013, -0.36, 0.34);
        if rng.next_f32() < 0.04 {
            self.pending_blink_at = time + rng.range(0.06, 0.28);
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
        activity_id: u32,
        pin: bool,
        rng: &mut Rng,
    ) {
        self.manual_yaw = clamp(yaw, -0.72, 0.72);
        self.manual_pitch = clamp(pitch, -0.48, 0.48);
        self.manual_pinned = pin;
        self.manual_until = if pin { f32::INFINITY } else { time + duration };
        self.activity_id = activity_id;
        self.saccade_count = self.saccade_count.wrapping_add(1);
        if h2(self.manual_yaw - cur_yaw, self.manual_pitch - cur_pitch) > 0.44 && rng.next_f32() < 0.52 {
            self.pending_blink_at = time + rng.range(0.1, 0.28);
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
                self.read_line = 0;
                self.read_pos = 0;
                self.read_steps = 7;
                self.read_next = time + 0.2;
                self.activity_id = ACT_READING_LINES;
            }
            BehaviorModeId::Scan => {
                self.scan_dir = 1.0;
                self.scan_x = -0.58;
                self.scan_y = -0.06;
                self.scan_next = time + 0.15;
                self.activity_id = ACT_SCANNING;
            }
            BehaviorModeId::Stare => self.activity_id = ACT_STARE_LOCK,
            BehaviorModeId::Auto => self.activity_id = ACT_AUTONOMOUS,
            BehaviorModeId::Manual => {
                self.manual_pinned = true;
                self.activity_id = ACT_MANUAL_HOLD;
            }
            BehaviorModeId::Follow => {
                self.activity_id = if self.cursor_seen { ACT_FOLLOW_CURSOR } else { ACT_CALM_OBSERVE };
            }
        }
    }

    pub fn on_emotion_change(&mut self, time: f32, emotion: EmotionId, cur_yaw: f32, cur_pitch: f32, rng: &mut Rng) {
        match emotion {
            EmotionId::Dream => {
                self.rem_next_burst = time + rng.range(2.2, 4.8);
                self.activity_id = ACT_FALLING_ASLEEP;
            }
            EmotionId::Shock => {
                let ty = if self.cursor_seen { self.cursor_yaw } else { cur_yaw };
                let tp = if self.cursor_seen { self.cursor_pitch } else { cur_pitch };
                self.look_at(time, ty, tp, cur_yaw, cur_pitch, 1.5, ACT_FROZEN_SHOCK, false, rng);
            }
            EmotionId::Rage | EmotionId::Hunt => {
                let ty = if self.cursor_seen { self.cursor_yaw * 0.7 } else { 0.0 };
                let act = if emotion == EmotionId::Hunt { ACT_HUNT_LOCK } else { ACT_RAGE_GLARE };
                self.look_at(time, ty, -0.02, cur_yaw, cur_pitch, 2.2, act, false, rng);
            }
            EmotionId::Disgust => {
                let away = if self.cursor_yaw >= 0.0 { -1.0 } else { 1.0 } * rng.range(0.32, 0.56);
                self.look_at(time, away, -0.08, cur_yaw, cur_pitch, 1.6, ACT_DISGUST_AVERT, false, rng);
            }
            EmotionId::Love => {
                let ty = if self.cursor_seen { self.cursor_yaw * 0.3 } else { 0.0 };
                self.look_at(time, ty, 0.0, cur_yaw, cur_pitch, 2.8, ACT_LOVE_HOLD, false, rng);
            }
            EmotionId::Sadness => {
                let ty = rng.range(-0.22, -0.04);
                let tp = rng.range(0.24, 0.36);
                self.look_at(time, ty, tp, cur_yaw, cur_pitch, 3.8, ACT_SAD_DOWNCAST, false, rng);
            }
            EmotionId::Fear => {
                self.next_fixation = time + 0.14;
                self.activity_id = ACT_FEAR_DART;
            }
            EmotionId::Focus => {
                self.look_at(time, 0.0, 0.0, cur_yaw, cur_pitch, 2.4, ACT_FOCUS_DEEP, false, rng);
            }
            EmotionId::Sleepy => self.activity_id = ACT_SLEEPY_DOZE,
            EmotionId::Neutral => {}
        }
        self.next_blink = self.next_blink.min(time + rng.range(1.4, 4.8));
    }

    fn schedule_next_blink(&mut self, time: f32, profile: &EmotionProfile, blink_rate: f32, organicity: f32, rng: &mut Rng) {
        if blink_rate <= 0.02 {
            self.next_blink = time + 999.0;
            return;
        }
        let [a, b] = profile.blink_interval;
        let rate = blink_rate.max(0.05);
        let skew = 1.15 + organicity * 0.8;
        let span = (a + (b - a) * rng.next_f32().powf(skew)) / rate;
        self.next_blink = time + clamp(span, 0.45, 42.0);
    }

    #[allow(clippy::too_many_arguments)]
    fn pick_autonomous_fixation(
        &mut self,
        time: f32,
        cur_yaw: f32,
        cur_pitch: f32,
        emotion: EmotionId,
        profile: &EmotionProfile,
        organicity: f32,
        rng: &mut Rng,
    ) {
        self.saccade_count = self.saccade_count.wrapping_add(1);
        let roll = rng.next_f32();
        let bias_y = profile.gaze_bias_y;

        if emotion == EmotionId::Fear {
            let side = if rng.next_f32() < 0.5 { -1.0 } else { 1.0 };
            self.target_yaw = side * rng.range(0.30, 0.68);
            self.target_pitch = rng.gauss() * 0.26 + bias_y;
            self.activity_id = ACT_FEAR_DART;
        } else if emotion == EmotionId::Sleepy && roll < 0.65 {
            self.target_yaw = rng.gauss() * 0.18;
            self.target_pitch = rng.range(0.10, 0.34) + bias_y;
            self.activity_id = ACT_SLEEPY_DOZE;
        } else if emotion == EmotionId::Sadness && roll < 0.78 {
            self.target_yaw = rng.gauss() * 0.20 - 0.06;
            self.target_pitch = rng.range(0.20, 0.38);
            self.activity_id = ACT_SAD_DOWNCAST;
        } else if emotion == EmotionId::Love && roll < 0.68 {
            self.target_yaw = rng.gauss() * 0.07;
            self.target_pitch = rng.gauss() * 0.05;
            self.activity_id = ACT_LOVE_HOLD;
        } else if roll < 0.34 {
            self.target_yaw = rng.gauss() * (0.06 + organicity * 0.05);
            self.target_pitch = rng.gauss() * (0.04 + organicity * 0.04) + bias_y * 0.5;
            self.activity_id = ACT_STUDYING_YOU;
        } else if roll < 0.50 && self.cursor_seen {
            self.target_yaw = self.cursor_yaw;
            self.target_pitch = self.cursor_pitch;
            self.activity_id = ACT_CHECK_CURSOR;
        } else if roll < 0.74 {
            let side = if rng.next_f32() < 0.5 { -1.0 } else { 1.0 };
            self.target_yaw = side * rng.range(0.38, 0.68);
            self.target_pitch = rng.gauss() * 0.22 + bias_y;
            self.activity_id = ACT_CAUGHT_MOTION;
        } else {
            self.target_yaw = rng.gauss() * 0.5;
            self.target_pitch = rng.gauss() * 0.28 + bias_y;
            self.activity_id = ACT_PEER_SPACE;
        }

        self.target_yaw = clamp(self.target_yaw, -0.72, 0.72);
        self.target_pitch = clamp(self.target_pitch, -0.48, 0.48);

        let long_pause = rng.next_f32() < 0.16 + (1.0 - organicity) * 0.08;
        let base_delay = if long_pause { rng.range(2.5, 5.4) } else { rng.range(0.45, 2.3) };
        let restlessness = (profile.restlessness * (0.45 + organicity * 0.8)).max(0.16);
        self.next_fixation = time + base_delay / restlessness;

        if h2(self.target_yaw - cur_yaw, self.target_pitch - cur_pitch) > 0.46 && rng.next_f32() < 0.34 * organicity {
            self.pending_blink_at = time + rng.range(0.08, 0.24);
        }
    }

    fn update_reading(&mut self, time: f32, rng: &mut Rng) -> bool {
        if time < self.read_next {
            return false;
        }
        self.saccade_count = self.saccade_count.wrapping_add(1);
        self.read_pos += 1;
        if rng.next_f32() < 0.11 && self.read_pos > 2 {
            self.read_pos -= 2;
        }
        if self.read_pos >= self.read_steps {
            self.read_pos = 0;
            self.read_line = (self.read_line + 1) % 6;
            self.read_steps = rng.range(6.0, 10.0).round() as u32;
            if rng.next_f32() < 0.66 {
                self.pending_blink_at = time + 0.04;
            }
            self.read_next = time + rng.range(0.28, 0.52);
        } else {
            let pause = if rng.next_f32() < 0.16 { rng.range(0.28, 0.72) } else { 0.0 };
            self.read_next = time + rng.range(0.15, 0.38) + pause;
        }
        self.target_yaw =
            -0.54 + (self.read_pos as f32 / (self.read_steps.saturating_sub(1).max(1)) as f32) * 1.06 + rng.gauss() * 0.02;
        self.target_pitch = -0.02 + self.read_line as f32 * 0.068;
        self.activity_id = ACT_READ_LINE_N;
        self.activity_arg = self.read_line + 1;
        true
    }

    fn update_scan(&mut self, time: f32, rng: &mut Rng) -> bool {
        if time < self.scan_next {
            return false;
        }
        self.saccade_count = self.saccade_count.wrapping_add(1);
        self.scan_x += self.scan_dir * rng.range(0.22, 0.34);
        if self.scan_x > 0.66 {
            self.scan_x = 0.66;
            self.scan_dir = -1.0;
            self.scan_y = rng.range(-0.22, 0.24);
            self.scan_next = time + rng.range(0.35, 0.65);
        } else if self.scan_x < -0.66 {
            self.scan_x = -0.66;
            self.scan_dir = 1.0;
            self.scan_y = rng.range(-0.22, 0.24);
            self.scan_next = time + rng.range(0.35, 0.65);
        } else {
            self.scan_next = time + rng.range(0.24, 0.48);
        }
        self.target_yaw = self.scan_x;
        self.target_pitch = self.scan_y;
        self.activity_id = if self.scan_dir > 0.0 { ACT_SCAN_RIGHT } else { ACT_SCAN_LEFT };
        true
    }

    fn update_dream(&mut self, time: f32, dt: f32, rng: &mut Rng) -> bool {
        let mut did_saccade = false;
        if time > self.rem_next_burst {
            self.rem_burst_until = time + rng.range(1.4, 3.6);
            self.rem_next_burst = self.rem_burst_until + rng.range(2.2, 6.2);
            self.rem_next_move = time;
            self.activity_id = ACT_REM_DREAM;
        }
        if time < self.rem_burst_until {
            if time >= self.rem_next_move {
                self.target_yaw = rng.gauss() * 0.62;
                self.target_pitch = rng.gauss() * 0.34;
                self.rem_next_move = time + rng.range(0.12, 0.44);
                self.saccade_count = self.saccade_count.wrapping_add(1);
                did_saccade = true;
            }
            return did_saccade;
        }
        self.target_yaw = exp_approach(self.target_yaw, 0.04, dt, 2.2);
        self.target_pitch = exp_approach(self.target_pitch, -0.18, dt, 2.2);
        if self.activity_id == ACT_REM_DREAM {
            self.activity_id = ACT_DEEP_SLEEP;
        }
        false
    }

    #[inline(always)]
    pub fn is_in_rem_burst(&self, time: f32) -> bool {
        time < self.rem_burst_until
    }

    #[allow(clippy::too_many_arguments)]
    pub fn update(
        &mut self,
        time: f32,
        dt: f32,
        cur_yaw: f32,
        cur_pitch: f32,
        mode: BehaviorModeId,
        autonomous: bool,
        emotion: EmotionId,
        profile: &EmotionProfile,
        blink_rate: f32,
        organicity: f32,
        is_frozen: bool,
        blink_idle: bool,
        sleep_factor: f32,
        rng: &mut Rng,
    ) -> BehaviorDecision {
        let mut did_saccade = false;
        let eff_org = if autonomous { organicity } else { organicity * 0.2 };

        if !is_frozen {
            if emotion == EmotionId::Dream || sleep_factor > 0.75 {
                did_saccade = self.update_dream(time, dt, rng);
            } else if self.manual_pinned || time < self.manual_until || mode == BehaviorModeId::Manual {
                self.target_yaw = self.manual_yaw;
                self.target_pitch = self.manual_pitch;
            } else if time < self.typing_until {
                self.target_yaw = self.typing_x;
                self.target_pitch = 0.42;
                self.activity_id = ACT_READ_TYPING;
            } else if mode == BehaviorModeId::Reading {
                did_saccade = self.update_reading(time, rng);
            } else if mode == BehaviorModeId::Scan {
                did_saccade = self.update_scan(time, rng);
            } else if mode == BehaviorModeId::Stare {
                if time >= self.next_fixation {
                    self.target_yaw = rng.gauss() * (0.04 + eff_org * 0.04);
                    self.target_pitch = rng.gauss() * (0.03 + eff_org * 0.03) + profile.gaze_bias_y * 0.55;
                    self.next_fixation = time + rng.range(0.7, 2.8);
                    self.activity_id = if emotion == EmotionId::Hunt { ACT_HUNT_LOCK } else { ACT_LOOKING_AT_YOU };
                }
            } else if mode == BehaviorModeId::Follow
                && self.cursor_seen
                && (time - self.cursor_moved_at < (2.8 + (1.0 - eff_org) * 6.0) || !autonomous)
            {
                self.target_yaw = self.cursor_yaw;
                self.target_pitch = clamp(self.cursor_pitch + profile.gaze_bias_y * 0.45, -0.48, 0.48);
                self.activity_id = match emotion {
                    EmotionId::Love => ACT_FOLLOW_LOVE,
                    EmotionId::Sadness => ACT_FOLLOW_SAD,
                    _ => ACT_FOLLOW_CURSOR,
                };
                self.next_fixation = time + rng.range(0.4, 1.3);
            } else if autonomous && time >= self.next_fixation {
                self.pick_autonomous_fixation(time, cur_yaw, cur_pitch, emotion, profile, organicity, rng);
                did_saccade = true;
            } else if !autonomous {
                self.target_yaw = exp_approach(self.target_yaw, 0.0, dt, 1.2);
                self.target_pitch = exp_approach(self.target_pitch, profile.gaze_bias_y * 0.65, dt, 1.2);
                self.activity_id = ACT_AWAIT_CMD;
            }
        }

        let mut trigger_blink = None;
        if self.pending_blink_at > 0.0 && time >= self.pending_blink_at {
            self.pending_blink_at = -1.0;
            if sleep_factor < 0.5 && !is_frozen && blink_rate > 0.02 {
                trigger_blink = Some((1.0, 0.92));
            }
        } else if blink_idle && sleep_factor < 0.5 && !is_frozen && blink_rate > 0.02 && time >= self.next_blink {
            let partial = rng.next_f32() < 0.16 * eff_org;
            let depth = if partial { rng.range(0.55, 0.84) } else { 1.0 };
            let slow = rng.range(0.84, 1.24);
            trigger_blink = Some((depth, slow));
            self.schedule_next_blink(time, profile, blink_rate, organicity, rng);
        }

        BehaviorDecision {
            target_yaw: self.target_yaw,
            target_pitch: self.target_pitch,
            trigger_blink,
            did_saccade,
        }
    }
}
