//! Deterministic autonomous gaze & blink behavior engine (6 modes + emotional reactions + REM).

use crate::math::{clamp, h2, Rng};
use crate::types::{BehaviorModeId, EmotionId, EmotionProfile};

#[derive(Clone, Copy, Debug)]
pub struct BehaviorDecision {
    pub target_yaw: f32,
    pub target_pitch: f32,
    pub trigger_blink: Option<(f32, f32)>,
    pub did_saccade: bool,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ActivityCode {
    Awakening = 0,
    FollowingCursor = 1,
    CalmObserve = 2,
    Autonomous = 3,
    Staring = 4,
    Reading = 5,
    Scanning = 6,
    ManualHold = 7,
    Dreaming = 8,
    Shocked = 9,
    Hunting = 10,
    TenseGaze = 11,
    LookingAway = 12,
    WarmGaze = 13,
    Adoring = 14,
    Downcast = 15,
    Anxious = 16,
    Focused = 17,
    Drowsy = 18,
    LookingAround = 19,
    Pondering = 20,
    RemDream = 21,
}

impl ActivityCode {
    pub fn label_ru(self) -> &'static str {
        match self {
            Self::Awakening => "пробуждается",
            Self::FollowingCursor => "следит за курсором",
            Self::CalmObserve => "спокойно наблюдает",
            Self::Autonomous => "автономное наблюдение",
            Self::Staring => "смотрит прямо на вас",
            Self::Reading => "читает невидимые строки",
            Self::Scanning => "сканирует сектор",
            Self::ManualHold => "удерживает направление",
            Self::Dreaming => "погружается в сон",
            Self::Shocked => "замер в шоке",
            Self::Hunting => "удерживает цель",
            Self::TenseGaze => "напряжённый взгляд",
            Self::LookingAway => "отводит взгляд",
            Self::WarmGaze => "тепло смотрит на вас",
            Self::Adoring => "влюблённый взгляд",
            Self::Downcast => "тихо опустил взгляд",
            Self::Anxious => "тревожно озирается",
            Self::Focused => "сфокусирован",
            Self::Drowsy => "тяжело дремлет",
            Self::LookingAround => "осматривается",
            Self::Pondering => "задумался",
            Self::RemDream => "быстрый сон · REM",
        }
    }
}

pub struct BehaviorEngine {
    pub activity: ActivityCode,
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
    next_fear_dart: f32,
    read_line: u8,
    read_pos: u8,
    read_steps: u8,
    read_next: f32,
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
            activity: ActivityCode::Awakening,
            saccade_count: 0,
            target_yaw: 0.04,
            target_pitch: 0.02,
            cursor_yaw: 0.0,
            cursor_pitch: 0.0,
            cursor_moved_at: -20.0,
            cursor_seen: false,
            manual_yaw: 0.0,
            manual_pitch: 0.0,
            manual_until: 0.0,
            manual_pinned: false,
            typing_until: 0.0,
            typing_x: -0.2,
            next_fixation: 1.1,
            next_blink: 2.6,
            pending_blink_at: -1.0,
            next_fear_dart: 0.0,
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
        if moved > 0.58 && mode == BehaviorModeId::Follow && rng.next_f32() < 0.4 {
            self.pending_blink_at = time + rng.range(0.08, 0.22);
        }
    }

    pub fn notice_typing(&mut self, time: f32, char_count: usize, rng: &mut Rng) {
        self.typing_until = time + 1.25;
        self.typing_x = clamp(-0.34 + (char_count as f32) * 0.013, -0.34, 0.32);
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
        activity: ActivityCode,
        pin: bool,
        rng: &mut Rng,
    ) {
        self.manual_yaw = clamp(yaw, -0.72, 0.72);
        self.manual_pitch = clamp(pitch, -0.46, 0.46);
        self.manual_pinned = pin;
        self.manual_until = if pin { f32::INFINITY } else { time + duration };
        self.activity = activity;
        self.saccade_count = self.saccade_count.wrapping_add(1);
        if h2(self.manual_yaw - cur_yaw, self.manual_pitch - cur_pitch) > 0.44
            && rng.next_f32() < 0.5
        {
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
                    ActivityCode::CalmObserve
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
                let y = if self.cursor_seen {
                    self.cursor_yaw * 0.4
                } else {
                    0.0
                };
                let p = if self.cursor_seen {
                    self.cursor_pitch * 0.4
                } else {
                    -0.02
                };
                self.look_at(
                    time,
                    y,
                    p,
                    cur_yaw,
                    cur_pitch,
                    1.4,
                    ActivityCode::Shocked,
                    false,
                    rng,
                );
            }
            EmotionId::Rage | EmotionId::Hunt => {
                let y = if self.cursor_seen {
                    self.cursor_yaw * 0.55
                } else {
                    0.0
                };
                let act = if emotion == EmotionId::Hunt {
                    ActivityCode::Hunting
                } else {
                    ActivityCode::TenseGaze
                };
                self.look_at(time, y, -0.02, cur_yaw, cur_pitch, 2.2, act, false, rng);
            }
            EmotionId::Disgust => {
                let away =
                    (if self.cursor_yaw >= 0.0 { -1.0 } else { 1.0 }) * rng.range(0.32, 0.52);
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
                let y = if self.cursor_seen {
                    self.cursor_yaw * 0.3
                } else {
                    0.0
                };
                self.look_at(
                    time,
                    y,
                    0.0,
                    cur_yaw,
                    cur_pitch,
                    2.6,
                    ActivityCode::WarmGaze,
                    false,
                    rng,
                );
            }
            EmotionId::StronglyInLove => {
                let y = if self.cursor_seen {
                    self.cursor_yaw * 0.2
                } else {
                    0.0
                };
                self.look_at(
                    time,
                    y,
                    -0.01,
                    cur_yaw,
                    cur_pitch,
                    3.0,
                    ActivityCode::Adoring,
                    false,
                    rng,
                );
            }
            EmotionId::Sadness => {
                let y = rng.range(-0.22, -0.06);
                let p = rng.range(0.20, 0.30);
                self.look_at(
                    time,
                    y,
                    p,
                    cur_yaw,
                    cur_pitch,
                    3.6,
                    ActivityCode::Downcast,
                    false,
                    rng,
                );
            }
            EmotionId::Fear => {
                self.manual_until = 0.0;
                self.next_fixation = time + 0.14;
                self.next_fear_dart = time + 0.25;
                self.activity = ActivityCode::Anxious;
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
            _ => {}
        }
        self.next_blink = self.next_blink.min(time + rng.range(1.6, 5.0));
    }

    pub fn is_in_rem_burst(&self, time: f32) -> bool {
        time < self.rem_burst_until
    }

    fn schedule_next_blink(
        &mut self,
        time: f32,
        profile: &EmotionProfile,
        blink_rate: f32,
        organicity: f32,
        rng: &mut Rng,
    ) {
        if blink_rate <= 0.01 {
            self.next_blink = time + 999.0;
            return;
        }
        let a = profile.blink_min;
        let b = profile.blink_max;
        let rate = blink_rate.max(0.08);
        let skew = 1.15 + clamp(organicity, 0.0, 1.0) * 0.8;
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
        let org = clamp(organicity, 0.0, 1.3);
        let bias_y = profile.gaze_bias_y;
        let bias_x = profile.gaze_bias_x;

        if emotion == EmotionId::Fear {
            let side = if self.target_yaw > 0.08 {
                -1.0
            } else if self.target_yaw < -0.08 {
                1.0
            } else if rng.next_f32() < 0.5 {
                -1.0
            } else {
                1.0
            };
            self.target_yaw = side * rng.range(0.22, 0.62);
            self.target_pitch = rng.gauss_approx() * 0.24 + bias_y;
            self.activity = ActivityCode::Anxious;
            self.next_fixation = time + rng.range(0.26, 0.78);
            return;
        }
        if emotion == EmotionId::Sadness {
            if roll < 0.82 {
                self.target_yaw = bias_x + rng.gauss_approx() * 0.2;
                self.target_pitch = rng.range(0.18, 0.34);
            } else {
                self.target_yaw = rng.gauss_approx() * 0.1;
                self.target_pitch = rng.range(0.04, 0.14);
            }
            self.activity = ActivityCode::Downcast;
            self.next_fixation = time + rng.range(2.8, 6.2);
            return;
        }
        if emotion == EmotionId::Sleepy && roll < 0.65 {
            self.target_yaw = rng.gauss_approx() * 0.18;
            self.target_pitch = rng.range(0.08, 0.28) + bias_y * 0.5;
            self.activity = ActivityCode::Drowsy;
        } else if roll < 0.36
            || matches!(emotion, EmotionId::Love | EmotionId::StronglyInLove) && roll < 0.72
        {
            self.target_yaw = rng.gauss_approx() * (0.04 + org * 0.04) + bias_x;
            self.target_pitch = rng.gauss_approx() * (0.03 + org * 0.03) + bias_y * 0.5;
            self.activity = match emotion {
                EmotionId::StronglyInLove => ActivityCode::Adoring,
                EmotionId::Love => ActivityCode::WarmGaze,
                _ => ActivityCode::CalmObserve,
            };
        } else if roll < 0.54 && self.cursor_seen {
            self.target_yaw = self.cursor_yaw * 0.85;
            self.target_pitch = self.cursor_pitch * 0.85;
            self.activity = ActivityCode::FollowingCursor;
        } else if roll < 0.78 {
            let side = if rng.next_f32() < 0.5 { -1.0 } else { 1.0 };
            self.target_yaw = side * rng.range(0.28, 0.58);
            self.target_pitch = rng.gauss_approx() * 0.2 + bias_y;
            self.activity = ActivityCode::LookingAround;
        } else {
            self.target_yaw = rng.gauss_approx() * 0.24;
            self.target_pitch = rng.range(-0.24, 0.26) + bias_y;
            self.activity = ActivityCode::Pondering;
        }

        let base_delay = rng.range(0.9, 2.9);
        let restlessness = (profile.restlessness * (0.45 + org * 0.75)).max(0.18);
        self.next_fixation = time + base_delay / restlessness;
        if h2(self.target_yaw - cur_yaw, self.target_pitch - cur_pitch) > 0.46
            && rng.next_f32() < 0.34 * org
        {
            self.pending_blink_at = time + rng.range(0.08, 0.24);
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn update(
        &mut self,
        time: f32,
        cur_yaw: f32,
        cur_pitch: f32,
        mode: BehaviorModeId,
        emotion: EmotionId,
        profile: &EmotionProfile,
        blink_rate: f32,
        organicity: f32,
        is_frozen: bool,
        can_blink: bool,
        sleep: f32,
        rng: &mut Rng,
    ) -> BehaviorDecision {
        let mut did_saccade = false;
        let mut trigger_blink = None;

        if sleep > 0.55 {
            if time > self.rem_next_burst {
                self.rem_burst_until = time + rng.range(1.2, 2.8);
                self.rem_next_burst = self.rem_burst_until + rng.range(3.5, 8.0);
                self.rem_next_move = time + 0.1;
            }
            if time < self.rem_burst_until {
                self.activity = ActivityCode::RemDream;
                if time >= self.rem_next_move {
                    self.target_yaw = rng.range(-0.48, 0.48);
                    self.target_pitch = rng.range(-0.22, 0.12);
                    self.rem_next_move = time + rng.range(0.16, 0.42);
                    did_saccade = true;
                }
            } else {
                self.activity = ActivityCode::Dreaming;
                self.target_yaw = (time * 0.28).sin() * 0.08;
                self.target_pitch = -0.14 + (time * 0.21).cos() * 0.05;
            }
        } else if !is_frozen {
            if self.manual_pinned || time < self.manual_until {
                self.target_yaw = self.manual_yaw;
                self.target_pitch = self.manual_pitch;
            } else if time < self.typing_until {
                self.target_yaw = self.typing_x;
                self.target_pitch = 0.28;
            } else if mode == BehaviorModeId::Manual {
                self.target_yaw = self.manual_yaw;
                self.target_pitch = self.manual_pitch;
                self.activity = ActivityCode::ManualHold;
            } else if mode == BehaviorModeId::Stare {
                self.target_yaw = 0.0;
                self.target_pitch = profile.gaze_bias_y * 0.35;
                self.activity = ActivityCode::Staring;
            } else if mode == BehaviorModeId::Reading {
                if time >= self.read_next {
                    self.saccade_count = self.saccade_count.wrapping_add(1);
                    self.read_pos = self.read_pos.wrapping_add(1);
                    if rng.next_f32() < 0.11 && self.read_pos > 2 {
                        self.read_pos -= 2;
                    }
                    if self.read_pos >= self.read_steps {
                        self.read_pos = 0;
                        self.read_line = (self.read_line + 1) % 6;
                        self.read_steps = rng.range(6.0, 10.0).round() as u8;
                        if rng.next_f32() < 0.65 {
                            self.pending_blink_at = time + 0.04;
                        }
                        self.read_next = time + rng.range(0.28, 0.52);
                    } else {
                        let extra = if rng.next_f32() < 0.16 {
                            rng.range(0.28, 0.72)
                        } else {
                            0.0
                        };
                        self.read_next = time + rng.range(0.15, 0.38) + extra;
                    }
                    self.target_yaw = -0.52
                        + (self.read_pos as f32
                            / (self.read_steps.saturating_sub(1).max(1)) as f32)
                            * 1.04
                        + rng.gauss_approx() * 0.02;
                    self.target_pitch = -0.02 + (self.read_line as f32) * 0.062;
                    self.activity = ActivityCode::Reading;
                    did_saccade = true;
                }
            } else if mode == BehaviorModeId::Scan {
                if time >= self.scan_next {
                    self.saccade_count = self.saccade_count.wrapping_add(1);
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
                    did_saccade = true;
                }
            } else if mode == BehaviorModeId::Follow
                && self.cursor_seen
                && (time - self.cursor_moved_at) < 4.2
            {
                let weight = match emotion {
                    EmotionId::Love | EmotionId::StronglyInLove => 0.78,
                    EmotionId::Sadness => 0.55,
                    EmotionId::Sleepy => 0.50,
                    _ => 1.0,
                };
                self.target_yaw =
                    self.cursor_yaw * weight + profile.gaze_bias_x * (1.0 - weight * 0.5);
                self.target_pitch =
                    self.cursor_pitch * weight + profile.gaze_bias_y * (1.0 - weight * 0.35);
                self.activity = match emotion {
                    EmotionId::StronglyInLove => ActivityCode::Adoring,
                    EmotionId::Love => ActivityCode::WarmGaze,
                    _ => ActivityCode::FollowingCursor,
                };
                if emotion == EmotionId::Fear && time >= self.next_fear_dart {
                    self.target_yaw =
                        clamp(self.target_yaw + rng.gauss_approx() * 0.14, -0.68, 0.68);
                    self.next_fear_dart = time + rng.range(0.35, 0.9);
                }
            } else if time >= self.next_fixation {
                self.pick_autonomous_fixation(
                    time, cur_yaw, cur_pitch, emotion, profile, organicity, rng,
                );
                did_saccade = true;
            }
        }

        if can_blink && sleep < 0.25 && !is_frozen && blink_rate > 0.01 {
            if self.pending_blink_at > 0.0 && time >= self.pending_blink_at {
                self.pending_blink_at = -1.0;
                trigger_blink = Some((1.0, 0.95));
                self.schedule_next_blink(time, profile, blink_rate, organicity, rng);
            } else if time >= self.next_blink {
                let depth = if rng.next_f32() < 0.12 {
                    rng.range(0.42, 0.72)
                } else {
                    1.0
                };
                trigger_blink = Some((depth, 1.0));
                self.schedule_next_blink(time, profile, blink_rate, organicity, rng);
            }
        }

        BehaviorDecision {
            target_yaw: clamp(self.target_yaw, -0.72, 0.72),
            target_pitch: clamp(self.target_pitch, -0.46, 0.46),
            trigger_blink,
            did_saccade,
        }
    }
}
