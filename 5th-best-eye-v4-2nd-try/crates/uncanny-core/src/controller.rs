//! High-level stateful `EyeController` unifying simulation, per-profile memory,
//! command parsing (CLI & browser command bar), JSON configuration, and telemetry.

use crate::animation::AnimationEngine;
use crate::emotions::describe_pupil_shape;
use crate::math::clamp;
use crate::presets::apply_builtin_preset;
use crate::types::{
    AnatomyId, AnatomyParams, BehaviorModeId, CellFillMode, ColorModeId, CommandResult, EmotionId,
    EyeConfig, EyePose, EyeTelemetry, IrisId, LashColorId, OrganismId, PixelSubMode,
    PupilShapeMode, RenderModeId, SkinId,
};

pub struct EyeController {
    pub config: EyeConfig,
    pub animation: AnimationEngine,
    pub last_ascii_mode: RenderModeId,
    pub fps: f32,
    pub frame_ms: f32,
    pub cols: usize,
    pub rows: usize,
    preview_emotion: Option<EmotionId>,
    preview_iris: Option<IrisId>,
    preview_skin: Option<SkinId>,
    preview_color_mode: Option<ColorModeId>,
    preview_render_mode: Option<RenderModeId>,
}

impl Default for EyeController {
    fn default() -> Self {
        Self::new(EyeConfig::default(), 1977)
    }
}

impl EyeController {
    pub fn new(mut config: EyeConfig, seed: u32) -> Self {
        config.sanitize();
        let mut animation = AnimationEngine::with_seed(seed);
        animation
            .emotions
            .set_emotion(config.emotion, Some(config.intensity));
        Self {
            last_ascii_mode: if config.render_mode == RenderModeId::Pixel {
                RenderModeId::Ascii
            } else {
                config.render_mode
            },
            config,
            animation,
            fps: 60.0,
            frame_ms: 0.0,
            cols: 0,
            rows: 0,
            preview_emotion: None,
            preview_iris: None,
            preview_skin: None,
            preview_color_mode: None,
            preview_render_mode: None,
        }
    }

    pub fn set_anatomy(&mut self, anatomy: AnatomyId, apply_look: Option<bool>) {
        let should_sync = apply_look.unwrap_or(self.config.sync_anatomy_look);
        // Save current profile iris/skin memory (from `3d-best-eye`)
        match self.config.anatomy {
            AnatomyId::Entity => self.config.profile_iris.entity = self.config.iris,
            AnatomyId::Masculine => {
                self.config.profile_iris.masculine = self.config.iris;
                self.config.profile_skin.masculine = self.config.skin;
            }
            AnatomyId::Feminine => {
                self.config.profile_iris.feminine = self.config.iris;
                self.config.profile_skin.feminine = self.config.skin;
            }
        }
        self.config.anatomy = anatomy;
        self.animation.clear_tears();
        if should_sync {
            match anatomy {
                AnatomyId::Entity => {
                    self.config.iris = self.config.profile_iris.entity;
                    self.config.show_spores = true;
                }
                AnatomyId::Masculine => {
                    self.config.iris = self.config.profile_iris.masculine;
                    self.config.skin = self.config.profile_skin.masculine;
                    self.config.show_spores = false;
                }
                AnatomyId::Feminine => {
                    self.config.iris = self.config.profile_iris.feminine;
                    self.config.skin = self.config.profile_skin.feminine;
                    self.config.show_spores = false;
                }
            }
        }
    }

    pub fn reset_anatomy(&mut self, anatomy: AnatomyId) {
        *self.config.anatomy_params.get_mut(anatomy) = AnatomyParams::for_anatomy(anatomy);
    }

    pub fn set_emotion(&mut self, emotion: EmotionId, intensity: Option<f32>) {
        self.config.emotion = emotion;
        if let Some(v) = intensity {
            self.config.intensity = clamp(v, 0.0, 1.0);
        }
        self.animation
            .emotions
            .set_emotion(emotion, Some(self.config.intensity));
        if emotion == EmotionId::Sadness {
            self.animation.tear_pool = self.animation.tear_pool.max(0.42);
        }
    }

    pub fn set_intensity(&mut self, v: f32) {
        self.config.intensity = clamp(v, 0.0, 1.0);
        self.animation.emotions.intensity = self.config.intensity;
    }

    pub fn set_render_mode(&mut self, mode: RenderModeId) {
        if mode != RenderModeId::Pixel {
            self.last_ascii_mode = mode;
        }
        self.config.render_mode = mode;
    }

    pub fn toggle_pixel_mode(&mut self, force: Option<bool>) {
        let go_pixel = force.unwrap_or(self.config.render_mode != RenderModeId::Pixel);
        self.config.render_mode = if go_pixel {
            RenderModeId::Pixel
        } else {
            self.last_ascii_mode
        };
    }

    pub fn set_config_json(&mut self, json: &str) -> Result<(), String> {
        let mut parsed: EyeConfig = serde_json::from_str(json).map_err(|e| e.to_string())?;
        parsed.sanitize();
        let prev_emo = self.config.emotion;
        let prev_int = self.config.intensity;
        if parsed.render_mode != RenderModeId::Pixel {
            self.last_ascii_mode = parsed.render_mode;
        }
        self.config = parsed;
        if self.config.emotion != prev_emo || (self.config.intensity - prev_int).abs() > 1e-4 {
            self.animation
                .emotions
                .set_emotion(self.config.emotion, Some(self.config.intensity));
        }
        Ok(())
    }

    pub fn set_preview(
        &mut self,
        emotion: Option<EmotionId>,
        iris: Option<IrisId>,
        skin: Option<SkinId>,
        color_mode: Option<ColorModeId>,
        render_mode: Option<RenderModeId>,
    ) {
        self.preview_emotion = emotion;
        self.preview_iris = iris;
        self.preview_skin = skin;
        self.preview_color_mode = color_mode;
        self.preview_render_mode = render_mode;
        let target = self.preview_emotion.unwrap_or(self.config.emotion);
        self.animation
            .emotions
            .set_emotion(target, Some(self.config.intensity));
    }

    pub fn clear_preview(&mut self) {
        self.set_preview(None, None, None, None, None);
    }

    pub fn effective_config(&self) -> EyeConfig {
        let mut c = self.config.clone();
        if let Some(e) = self.preview_emotion {
            c.emotion = e;
        }
        if let Some(i) = self.preview_iris {
            c.iris = i;
        }
        if let Some(s) = self.preview_skin {
            c.skin = s;
        }
        if let Some(cm) = self.preview_color_mode {
            c.color_mode = cm;
        }
        if let Some(rm) = self.preview_render_mode {
            c.render_mode = rm;
        }
        c
    }

    pub fn reset(&mut self) {
        self.config = EyeConfig::default();
        self.clear_preview();
        self.animation
            .emotions
            .set_emotion(self.config.emotion, Some(self.config.intensity));
        self.animation.behavior.clear_override();
        self.animation.clear_tears();
    }

    pub fn step(&mut self, dt: f32) -> EyePose {
        let eff = self.effective_config();
        let (pose, decayed) = self.animation.step(dt, &eff);
        if decayed && self.preview_emotion.is_none() {
            self.config.emotion = EmotionId::Neutral;
            self.config.intensity = 0.9;
        }
        pose
    }

    pub fn telemetry(&self) -> EyeTelemetry {
        let p = &self.animation.emotions.current;
        let params = self.config.active_params();
        EyeTelemetry {
            anatomy: self.config.anatomy,
            emotion: self.config.emotion,
            intensity: self.config.intensity,
            render_mode: self.config.render_mode,
            behavior: self.config.behavior,
            activity: self.animation.behavior.activity.clone(),
            yaw: self.animation.yaw,
            pitch: self.animation.pitch,
            pupil_mm: 1.5 + self.animation.pupil * 7.2,
            pupil_shape: describe_pupil_shape(
                p,
                self.config.anatomy.is_human(),
                params.pupil_shape,
                self.config.heart_enabled,
                self.config.rage_slit_enabled,
            )
            .to_string(),
            lid: self.animation.lid,
            tear_pool: self.animation.tear_pool,
            blink_count: self.animation.blink_count,
            saccade_count: self.animation.behavior.saccade_count,
            fps: self.fps,
            frame_ms: self.frame_ms,
            cols: self.cols,
            rows: self.rows,
        }
    }

    pub fn execute_command(&mut self, raw: &str) -> CommandResult {
        let trimmed = raw.trim();
        let mut parts = trimmed.split_whitespace();
        let Some(cmd_raw) = parts.next() else {
            return CommandResult {
                ok: false,
                message: "Пустая команда".into(),
                action: None,
            };
        };
        let cmd = cmd_raw.to_ascii_lowercase();
        let rest: Vec<&str> = parts.collect();
        let arg = rest.first().copied().unwrap_or("");
        let ok = |msg: String, action: Option<&str>| CommandResult {
            ok: true,
            message: msg,
            action: action.map(str::to_string),
        };
        let err = |msg: String| CommandResult {
            ok: false,
            message: msg,
            action: None,
        };

        match cmd.as_str() {
            "help" | "?" => ok(
                "Команды: anatomy <entity|masculine|feminine>, emotion <id> [0-100], render <ascii|dense|extended|etching|fullcolor|pixel|...>, pixel <halfblock|hd>, color <mode>, fill <void|veil|solid>, iris <id>, skin <id>, lash <id>, pupil <shape>, behavior <mode>, look <yaw> <pitch>, blink, double blink, tear, poke, boo, preset <id>, zoom <v>, reset, status, snapshot, ansi, text, api".into(),
                None,
            ),
            "anatomy" | "model" | "profile" => {
                if let Some(a) = AnatomyId::from_name(arg) {
                    self.set_anatomy(a, None);
                    ok(format!("Профиль: {}", a.as_str()), None)
                } else {
                    err("Укажите: entity, masculine или feminine".into())
                }
            }
            "emotion" | "emo" | "mood" => {
                let joined = rest.iter().take_while(|t| t.parse::<f32>().is_err()).copied().collect::<Vec<_>>().join("-");
                if let Some(e) = EmotionId::from_name(&joined).or_else(|| EmotionId::from_name(arg)) {
                    let int = rest.last().and_then(|t| t.parse::<f32>().ok()).map(|v| if v > 1.0 { v / 100.0 } else { v });
                    self.set_emotion(e, int);
                    ok(format!("Эмоция: {} ({}%)", e.as_str(), (self.config.intensity * 100.0).round()), None)
                } else {
                    err("Неизвестная эмоция. Пример: neutral, love, strongly-in-love, rage, sadness, shock".into())
                }
            }
            "intensity" => {
                if let Ok(v) = arg.parse::<f32>() {
                    self.set_intensity(if v > 1.0 { v / 100.0 } else { v });
                    ok(format!("Интенсивность: {}%", (self.config.intensity * 100.0).round()), None)
                } else {
                    err("Укажите число 0..100".into())
                }
            }
            "render" | "style" | "mode" => {
                if let Some(m) = RenderModeId::from_name(arg) {
                    self.set_render_mode(m);
                    ok(format!("Рендерер: {}", m.as_str()), None)
                } else {
                    err("Укажите: ascii, dense, punctuation, extended, alphanumeric, etching, custom, fullcolor-ascii, pixel".into())
                }
            }
            "pixel" => match arg.to_ascii_lowercase().as_str() {
                "hd" => {
                    self.set_render_mode(RenderModeId::Pixel);
                    self.config.pixel_mode = PixelSubMode::Hd;
                    ok("Pixel RGB: HD".into(), None)
                }
                "halfblock" | "half" | "" => {
                    self.set_render_mode(RenderModeId::Pixel);
                    self.config.pixel_mode = PixelSubMode::Halfblock;
                    ok("Pixel RGB: Half-block ▀/▄".into(), None)
                }
                _ => err("Укажите: halfblock или hd".into()),
            },
            "color" | "palette" => {
                if let Some(m) = ColorModeId::from_name(arg) {
                    self.config.color_mode = m;
                    ok(format!("Палитра: {}", m.as_str()), None)
                } else {
                    err("Неизвестная палитра".into())
                }
            }
            "fill" => {
                if let Some(f) = CellFillMode::from_name(arg) {
                    self.config.cell_fill = f;
                    ok(format!("Подложка: {arg}"), None)
                } else {
                    err("Укажите: void, veil или solid".into())
                }
            }
            "iris" => {
                if let Some(i) = IrisId::from_name(arg) {
                    self.config.iris = i;
                    ok(format!("Радужка: {}", i.as_str()), None)
                } else {
                    err("Неизвестная радужка".into())
                }
            }
            "organism" | "org" => {
                if let Some(o) = OrganismId::from_name(arg) {
                    self.config.organism = o;
                    ok(format!("Организм: {}", o.as_str()), None)
                } else {
                    err("Укажите: abyssal, chitin, opal, lichen, obsidian, sanguine".into())
                }
            }
            "skin" => {
                if let Some(s) = SkinId::from_name(arg) {
                    self.config.skin = s;
                    ok(format!("Кожа: {}", s.as_str()), None)
                } else {
                    err("Неизвестный оттенок кожи (пример: porcelain-white, porcelain, ivory-rose, bronze, espresso, deep-obsidian, stylized-noir)".into())
                }
            }
            "lash" | "lashes" => {
                if let Some(l) = LashColorId::from_name(arg) {
                    self.config.lash_color = l;
                    ok(format!("Цвет ресниц: {arg}"), None)
                } else {
                    err("Укажите: obsidian, espresso, ash, indigo, auburn, frost".into())
                }
            }
            "pupil" => {
                if let Some(p) = PupilShapeMode::from_name(arg) {
                    self.config.active_params_mut().pupil_shape = p;
                    ok(format!("Форма зрачка: {}", p.as_str()), None)
                } else {
                    err("Укажите: auto, round, ovoid, slit, w-bar, diamond, heart".into())
                }
            }
            "behavior" => {
                if let Some(b) = BehaviorModeId::from_name(arg) {
                    self.config.behavior = b;
                    if b != BehaviorModeId::Manual {
                        self.animation.behavior.clear_override();
                    }
                    ok(format!("Поведение: {}", b.as_str()), None)
                } else {
                    err("Укажите: follow, auto, stare, reading, scan, manual".into())
                }
            }
            "look" => {
                let y = rest.first().and_then(|s| s.parse::<f32>().ok()).unwrap_or(0.0);
                let p = rest.get(1).and_then(|s| s.parse::<f32>().ok()).unwrap_or(0.0);
                self.animation.behavior.set_look_at(y, p, 3.0, false, Some("смотрит по команде"));
                ok(format!("Взгляд: {y:.2}, {p:.2}"), None)
            }
            "blink" => {
                let slow = if arg == "slow" { 1.9 } else { 1.0 };
                self.animation.blink(1.0, slow);
                ok("Моргание".into(), None)
            }
            "double" if arg == "blink" => {
                self.animation.double_blink();
                ok("Двойное моргание".into(), None)
            }
            "tear" | "cry" => {
                self.animation.trigger_tear(&self.config);
                ok("Слеза".into(), None)
            }
            "poke" => {
                self.animation.poke();
                ok("Реакция: моргнул от касания".into(), None)
            }
            "boo" | "startle" => {
                self.animation.startle(0.95);
                ok("Испуг".into(), None)
            }
            "sleep" => {
                self.set_emotion(EmotionId::Dream, Some(1.0));
                ok("Режим сна (REM)".into(), None)
            }
            "wake" => {
                self.set_emotion(EmotionId::Neutral, Some(0.9));
                ok("Пробуждение".into(), None)
            }
            "preset" => {
                if apply_builtin_preset(arg, &mut self.config) {
                    self.animation.clear_tears();
                    ok(format!("Пресет: {arg}"), None)
                } else {
                    err("Неизвестный пресет".into())
                }
            }
            "zoom" => {
                if let Ok(z) = arg.parse::<f32>() {
                    self.config.zoom = clamp(z, 0.6, 1.95);
                    ok(format!("Масштаб: {:.2}×", self.config.zoom), None)
                } else {
                    err("Укажите масштаб (0.6..1.95)".into())
                }
            }
            "reset" => {
                self.reset();
                ok("Настройки сброшены".into(), None)
            }
            "status" => ok(
                format!(
                    "{} · {} ({}%) · {} · {} · {} · {:.1}ms",
                    self.config.anatomy.as_str(),
                    self.config.emotion.as_str(),
                    (self.config.intensity * 100.0).round(),
                    self.config.render_mode.as_str(),
                    self.config.iris.as_str(),
                    self.config.skin.as_str(),
                    self.frame_ms
                ),
                None,
            ),
            "snapshot" | "png" => ok("Сохранение PNG…".into(), Some("snapshot")),
            "ansi" => ok("Экспорт ANSI…".into(), Some("ansi")),
            "ansi256" => ok("Экспорт ANSI-256…".into(), Some("ansi256")),
            "text" | "txt" => ok("Экспорт текста…".into(), Some("text")),
            "copy" => ok("Копирование ANSI…".into(), Some("copy")),
            "api" => ok("Открыта документация API".into(), Some("api")),
            "fullscreen" => ok("Полноэкранный режим".into(), Some("fullscreen")),
            "clear" => ok("".into(), Some("clear")),
            _ => {
                if let Some(e) = EmotionId::from_name(trimmed) {
                    self.set_emotion(e, None);
                    ok(format!("Эмоция: {}", e.as_str()), None)
                } else if let Some(a) = AnatomyId::from_name(trimmed) {
                    self.set_anatomy(a, None);
                    ok(format!("Профиль: {}", a.as_str()), None)
                } else {
                    err(format!("Неизвестная команда «{trimmed}». Введите help."))
                }
            }
        }
    }
}
