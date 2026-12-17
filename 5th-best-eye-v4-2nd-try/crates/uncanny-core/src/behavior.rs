//! Deterministic autonomous & interactive gaze behavior state machine.

use crate::math::{clamp, lerp, Rng};
use crate::types::{BehaviorModeId, EmotionId, EmotionProfile};

#[derive(Clone, Debug)]
pub struct BehaviorEngine {
    pub target_yaw: f32,
    pub target_pitch: f32,
    pub activity: String,
    pub saccade_count: u32,
    pub next_blink: f32,

    pointer_yaw: f32,
    pointer_pitch: f32,
    pointer_age: f32,

    override_yaw: f32,
    override_pitch: f32,
    override_timer: f32,
    override_pinned: bool,

    fix_timer: f32,
    read_x: f32,
    read_row: i32,
    scan_dir: f32,
    typing_age: f32,
    typing_x: f32,
    rem_timer: f32,
}

impl Default for BehaviorEngine {
    fn default() -> Self {
        Self {
            target_yaw: 0.0,
            target_pitch: 0.0,
            activity: "наблюдает".to_string(),
            saccade_count: 0,
            next_blink: 3.4,
            pointer_yaw: 0.0,
            pointer_pitch: 0.0,
            pointer_age: 99.0,
            override_yaw: 0.0,
            override_pitch: 0.0,
            override_timer: 0.0,
            override_pinned: false,
            fix_timer: 1.8,
            read_x: -0.45,
            read_row: 0,
            scan_dir: 1.0,
            typing_age: 99.0,
            typing_x: 0.0,
            rem_timer: 0.5,
        }
    }
}

impl BehaviorEngine {
    pub fn notice_pointer(&mut self, nx: f32, ny: f32) {
        self.pointer_yaw = clamp(nx * 0.62, -0.68, 0.68);
        self.pointer_pitch = clamp(ny * 0.38, -0.44, 0.44);
        self.pointer_age = 0.0;
    }

    pub fn notice_typing(&mut self, len: usize) {
        self.typing_age = 0.0;
        self.typing_x = clamp(-0.36 + (len as f32 % 48.0) * 0.016, -0.45, 0.45);
    }

    pub fn set_look_at(
        &mut self,
        yaw: f32,
        pitch: f32,
        duration: f32,
        pin: bool,
        label: Option<&str>,
    ) {
        self.override_yaw = clamp(yaw, -0.68, 0.68);
        self.override_pitch = clamp(pitch, -0.44, 0.44);
        self.override_pinned = pin;
        self.override_timer = if pin { 9999.0 } else { duration.max(0.2) };
        if let Some(l) = label {
            self.activity = l.to_string();
        }
        self.commit_target(self.override_yaw, self.override_pitch);
    }

    pub fn clear_override(&mut self) {
        self.override_pinned = false;
        self.override_timer = 0.0;
    }

    fn commit_target(&mut self, yaw: f32, pitch: f32) {
        let dy = (yaw - self.target_yaw).abs();
        let dp = (pitch - self.target_pitch).abs();
        if dy + dp > 0.06 {
            self.saccade_count = self.saccade_count.wrapping_add(1);
        }
        self.target_yaw = clamp(yaw, -0.68, 0.68);
        self.target_pitch = clamp(pitch, -0.44, 0.44);
    }

    pub fn schedule_next_blink(
        &mut self,
        profile: &EmotionProfile,
        blink_rate: f32,
        rng: &mut Rng,
    ) {
        if blink_rate <= 0.01 {
            self.next_blink = 9999.0;
            return;
        }
        let lo = profile.blink_min / blink_rate.max(0.05);
        let hi = profile.blink_max / blink_rate.max(0.05);
        self.next_blink = rng.range(lo.min(hi), hi.max(lo + 0.1));
    }

    #[allow(clippy::too_many_arguments)]
    pub fn update(
        &mut self,
        dt: f32,
        mode: BehaviorModeId,
        emotion: EmotionId,
        profile: &EmotionProfile,
        blink_rate: f32,
        organicity: f32,
        frozen: bool,
        rng: &mut Rng,
    ) -> bool {
        self.pointer_age += dt;
        self.typing_age += dt;
        let mut wants_blink = false;

        if blink_rate > 0.01 && emotion != EmotionId::Dream {
            self.next_blink -= dt;
            if self.next_blink <= 0.0 {
                wants_blink = true;
                self.schedule_next_blink(profile, blink_rate, rng);
            }
        }

        if emotion == EmotionId::Dream {
            self.activity = "спит · REM".to_string();
            self.rem_timer -= dt;
            if self.rem_timer <= 0.0 {
                self.rem_timer = rng.range(0.18, 0.95);
                self.commit_target(rng.range(-0.46, 0.46), rng.range(-0.22, 0.12));
            }
            return false;
        }

        if frozen {
            self.activity = "замер".to_string();
            return false;
        }

        if self.override_pinned || self.override_timer > 0.0 {
            if !self.override_pinned {
                self.override_timer -= dt;
            } else {
                self.activity = "ручной фокус".to_string();
            }
            self.target_yaw = self.override_yaw;
            self.target_pitch = self.override_pitch;
            return wants_blink;
        }

        if self.typing_age < 1.1 && mode != BehaviorModeId::Manual {
            self.activity = "читает ввод".to_string();
            self.commit_target(self.typing_x, 0.28);
            return wants_blink;
        }

        match mode {
            BehaviorModeId::Manual => {
                self.activity = "ручной фокус".to_string();
            }
            BehaviorModeId::Stare => {
                self.activity = "смотрит в глаза".to_string();
                let jitter = profile.gaze_jitter * 0.06 * organicity;
                self.fix_timer -= dt;
                if self.fix_timer <= 0.0 {
                    self.fix_timer = rng.range(0.35, 1.4);
                    self.commit_target(
                        rng.gauss_approx() * jitter,
                        profile.gaze_bias_y + rng.gauss_approx() * jitter * 0.7,
                    );
                }
            }
            BehaviorModeId::Reading => {
                self.activity = "читает строки".to_string();
                self.fix_timer -= dt;
                if self.fix_timer <= 0.0 {
                    self.read_x += rng.range(0.14, 0.24);
                    if self.read_x > 0.48 {
                        self.read_x = -0.46;
                        self.read_row = (self.read_row + 1) % 3;
                        self.fix_timer = rng.range(0.35, 0.58);
                    } else {
                        self.fix_timer = rng.range(0.18, 0.36);
                    }
                    let py = -0.10 + self.read_row as f32 * 0.12 + profile.gaze_bias_y * 0.4;
                    self.commit_target(self.read_x, py);
                }
            }
            BehaviorModeId::Scan => {
                self.activity = "сканирует".to_string();
                self.target_yaw += self.scan_dir * dt * 0.38;
                if self.target_yaw > 0.56 {
                    self.target_yaw = 0.56;
                    self.scan_dir = -1.0;
                } else if self.target_yaw < -0.56 {
                    self.target_yaw = -0.56;
                    self.scan_dir = 1.0;
                }
                self.target_pitch = lerp(
                    self.target_pitch,
                    profile.gaze_bias_y,
                    clamp(dt * 2.5, 0.0, 1.0),
                );
            }
            BehaviorModeId::Follow if self.pointer_age < 2.8 => {
                self.activity = "следит за курсором".to_string();
                let bias_y = profile.gaze_bias_y * 0.35;
                self.target_yaw = self.pointer_yaw;
                self.target_pitch = clamp(self.pointer_pitch + bias_y, -0.44, 0.44);
            }
            BehaviorModeId::Follow | BehaviorModeId::Auto => {
                self.activity = match emotion {
                    EmotionId::Love => "любуется".to_string(),
                    EmotionId::StronglyInLove => "влюблённо смотрит".to_string(),
                    EmotionId::Sadness => "отводит взгляд".to_string(),
                    EmotionId::Rage => "испепеляет взглядом".to_string(),
                    EmotionId::Fear => "тревожно озирается".to_string(),
                    EmotionId::Hunt => "выслеживает".to_string(),
                    EmotionId::Sleepy => "дремлет".to_string(),
                    _ => "наблюдает".to_string(),
                };
                self.fix_timer -= dt * profile.restlessness.max(0.2);
                if self.fix_timer <= 0.0 {
                    let spread = 0.14 + 0.42 * organicity + profile.gaze_jitter * 0.32;
                    let ny = if rng.next_f32() < 0.34 {
                        rng.gauss_approx() * 0.08
                    } else {
                        clamp(rng.gauss_approx() * spread, -0.60, 0.60)
                    };
                    let np = clamp(
                        profile.gaze_bias_y
                            + rng.gauss_approx()
                                * (0.09 + 0.16 * organicity + profile.gaze_jitter * 0.18),
                        -0.38,
                        0.38,
                    );
                    self.commit_target(ny, np);
                    let base_hold = rng.range(0.55, 2.8);
                    self.fix_timer = base_hold / (0.65 + profile.gaze_jitter * 1.8);
                }
            }
        }

        wants_blink
    }
}
