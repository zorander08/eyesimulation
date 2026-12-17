//! Autonomous gaze behavior (follow, auto, stare, reading, scan, manual),
//! micro-saccades, pointer tracking, and temporary look-at overrides.

use crate::math::{clamp, Rng};
use crate::types::{BehaviorModeId, EmotionId, EmotionProfile};

#[derive(Clone, Debug)]
pub struct BehaviorEngine {
    pub rng: Rng,
    pub target_yaw: f32,
    pub target_pitch: f32,
    pub activity: String,
    pointer_yaw: f32,
    pointer_pitch: f32,
    pointer_active: bool,
    last_pointer_time: f32,
    manual_yaw: f32,
    manual_pitch: f32,
    override_until: f32,
    override_yaw: f32,
    override_pitch: f32,
    override_label: String,
    next_fixation: f32,
    next_micro: f32,
    micro_yaw: f32,
    micro_pitch: f32,
    read_col: f32,
    read_row: f32,
    pub saccade_count: u32,
}

impl BehaviorEngine {
    pub fn new(seed: u32) -> Self {
        Self {
            rng: Rng::new(seed),
            target_yaw: 0.0,
            target_pitch: 0.0,
            activity: "смотрит на вас".to_string(),
            pointer_yaw: 0.0,
            pointer_pitch: 0.0,
            pointer_active: false,
            last_pointer_time: -10.0,
            manual_yaw: 0.0,
            manual_pitch: 0.0,
            override_until: -1.0,
            override_yaw: 0.0,
            override_pitch: 0.0,
            override_label: String::new(),
            next_fixation: 1.8,
            next_micro: 0.6,
            micro_yaw: 0.0,
            micro_pitch: 0.0,
            read_col: -0.45,
            read_row: -0.18,
            saccade_count: 0,
        }
    }

    pub fn set_pointer(&mut self, time: f32, yaw: f32, pitch: f32, active: bool) {
        self.pointer_yaw = clamp(yaw, -0.78, 0.78);
        self.pointer_pitch = clamp(pitch, -0.48, 0.48);
        self.pointer_active = active;
        if active {
            self.last_pointer_time = time;
        }
    }

    pub fn set_manual(&mut self, yaw: f32, pitch: f32) {
        self.manual_yaw = clamp(yaw, -0.78, 0.78);
        self.manual_pitch = clamp(pitch, -0.48, 0.48);
        self.saccade_count += 1;
    }

    pub fn look_at(&mut self, time: f32, yaw: f32, pitch: f32, duration: f32, label: Option<&str>) {
        self.override_yaw = clamp(yaw, -0.78, 0.78);
        self.override_pitch = clamp(pitch, -0.48, 0.48);
        self.override_until = time + duration.max(0.1);
        self.override_label = label.unwrap_or("фиксирует точку").to_string();
        self.saccade_count += 1;
    }

    pub fn clear_override(&mut self) {
        self.override_until = -1.0;
    }

    pub fn on_mode_change(&mut self, time: f32, mode: BehaviorModeId) {
        self.next_fixation = time + 0.15;
        if mode == BehaviorModeId::Reading {
            self.read_col = -0.48;
            self.read_row = -0.18;
        }
    }

    pub fn step(
        &mut self,
        time: f32,
        mode: BehaviorModeId,
        emotion: EmotionId,
        profile: &EmotionProfile,
        organicity: f32,
    ) {
        // Fixational micro-saccades for living presence
        if time >= self.next_micro {
            let amp = (0.016 + profile.gaze_jitter * 0.045) * organicity;
            self.micro_yaw = self.rng.range(-amp, amp);
            self.micro_pitch = self.rng.range(-amp * 0.7, amp * 0.7);
            self.next_micro =
                time + self.rng.range(0.45, 1.55) / (0.6 + profile.restlessness * 0.5);
        }

        if emotion == EmotionId::Dream {
            if time >= self.next_fixation {
                self.target_yaw = self.rng.range(-0.52, 0.52);
                self.target_pitch = self.rng.range(-0.26, 0.12);
                self.next_fixation = time + self.rng.range(0.35, 1.6);
                self.saccade_count += 1;
            }
            self.activity = "сон · фаза REM".to_string();
            return;
        }

        if time < self.override_until {
            self.target_yaw = self.override_yaw + self.micro_yaw * 0.4;
            self.target_pitch = self.override_pitch + self.micro_pitch * 0.4;
            self.activity = self.override_label.clone();
            return;
        }

        let ptr_fresh = self.pointer_active && (time - self.last_pointer_time) < 4.5;

        match mode {
            BehaviorModeId::Manual => {
                self.target_yaw = self.manual_yaw + self.micro_yaw * 0.35;
                self.target_pitch = self.manual_pitch + self.micro_pitch * 0.35;
                self.activity = "ручное наведение".to_string();
            }
            BehaviorModeId::Stare => {
                self.target_yaw = profile.gaze_bias_x + self.micro_yaw * 0.45;
                self.target_pitch = profile.gaze_bias_y + self.micro_pitch * 0.45;
                self.activity = "смотрит прямо на вас".to_string();
            }
            BehaviorModeId::Scan => {
                let sweep = (time * 0.72).sin();
                self.target_yaw = sweep * 0.58;
                self.target_pitch = (time * 0.31).cos() * 0.12 + profile.gaze_bias_y;
                self.activity = "сканирует горизонт".to_string();
            }
            BehaviorModeId::Reading => {
                if time >= self.next_fixation {
                    self.read_col += self.rng.range(0.14, 0.24);
                    if self.read_col > 0.48 {
                        self.read_col = -0.48;
                        self.read_row += 0.12;
                        if self.read_row > 0.24 {
                            self.read_row = -0.18;
                        }
                    }
                    self.target_yaw = self.read_col;
                    self.target_pitch = self.read_row + self.rng.range(-0.02, 0.02);
                    self.next_fixation = time + self.rng.range(0.22, 0.46);
                    self.saccade_count += 1;
                }
                self.activity = "читает строки".to_string();
            }
            BehaviorModeId::Follow if ptr_fresh => {
                self.target_yaw = self.pointer_yaw + self.micro_yaw * 0.55;
                self.target_pitch = self.pointer_pitch + self.micro_pitch * 0.55;
                self.activity = "следит за курсором".to_string();
            }
            BehaviorModeId::Auto | BehaviorModeId::Follow => {
                if time >= self.next_fixation {
                    let spread_x = clamp(0.46 + profile.gaze_jitter * 0.3, 0.2, 0.72);
                    let spread_y = clamp(0.24 + profile.gaze_jitter * 0.2, 0.1, 0.4);
                    let return_center = self.rng.next_f32() < 0.42;
                    if return_center {
                        self.target_yaw = profile.gaze_bias_x + self.rng.range(-0.1, 0.1);
                        self.target_pitch = profile.gaze_bias_y + self.rng.range(-0.06, 0.06);
                    } else {
                        self.target_yaw = clamp(
                            profile.gaze_bias_x + self.rng.range(-spread_x, spread_x),
                            -0.74,
                            0.74,
                        );
                        self.target_pitch = clamp(
                            profile.gaze_bias_y + self.rng.range(-spread_y, spread_y),
                            -0.42,
                            0.42,
                        );
                    }
                    let rest = profile.restlessness.max(0.18);
                    self.next_fixation = time + self.rng.range(0.9, 3.2) / rest;
                    self.saccade_count += 1;
                }
                self.target_yaw = clamp(self.target_yaw + self.micro_yaw * 0.06, -0.76, 0.76);
                self.target_pitch = clamp(self.target_pitch + self.micro_pitch * 0.06, -0.44, 0.44);
                self.activity = match emotion {
                    EmotionId::Love => "мягко смотрит".to_string(),
                    EmotionId::StronglyInLove => "влюблённо сияет".to_string(),
                    EmotionId::Rage => "пылает яростью".to_string(),
                    EmotionId::Sadness => "тихо грустит".to_string(),
                    EmotionId::Hunt => "выслеживает цель".to_string(),
                    EmotionId::Fear => "тревожно озирается".to_string(),
                    EmotionId::Sleepy => "борется со сном".to_string(),
                    _ => "живое наблюдение".to_string(),
                };
            }
        }
    }
}
