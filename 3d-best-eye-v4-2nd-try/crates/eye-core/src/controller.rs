//! Stateful engine facade uniting config, animation, renderer, look memory,
//! and interactive/CLI command parsing.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::anatomy::describe_pupil_shape;
use crate::animation::AnimationEngine;
use crate::emotions::build_static_pose;
use crate::renderer::EyeRenderer;
use crate::types::{
    AnatomyId, AnatomyParams, BehaviorModeId, CellFillMode, ColorModeId, EmotionId, EyeConfig,
    EyePose, EyeTelemetry, PupilShapeMode, RenderModeId,
};

#[derive(Clone, Debug)]
struct LookMemory {
    iris: String,
    skin: String,
    organism: String,
    show_spores: bool,
}

impl LookMemory {
    fn default_for(id: AnatomyId) -> Self {
        match id {
            AnatomyId::Entity => Self {
                iris: "ochre".into(),
                skin: "porcelain".into(),
                organism: "abyssal".into(),
                show_spores: true,
            },
            AnatomyId::Masculine => Self {
                // Directly from second-best-eye
                iris: "steel".into(),
                skin: "porcelain".into(),
                organism: "abyssal".into(),
                show_spores: false,
            },
            AnatomyId::Feminine => Self {
                // Directly from 3d-best-eye
                iris: "cerulean-aria".into(),
                skin: "ivory-rose".into(),
                organism: "opal".into(),
                show_spores: false,
            },
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandOutcome {
    pub ok: bool,
    pub message: String,
    pub action: Option<String>,
}

fn merge_json(dst: &mut Value, patch: Value) {
    match (dst, patch) {
        (Value::Object(d), Value::Object(p)) => {
            for (k, v) in p {
                merge_json(d.entry(k).or_insert(Value::Null), v);
            }
        }
        (d, p) => *d = p,
    }
}

pub struct EyeEngine {
    pub config: EyeConfig,
    pub preview: Option<EyeConfig>,
    pub animation: AnimationEngine,
    pub renderer: EyeRenderer,
    pub last_pose: EyePose,
    pub paused: bool,
    last_ascii_mode: RenderModeId,
    look_entity: LookMemory,
    look_masc: LookMemory,
    look_fem: LookMemory,
}

impl EyeEngine {
    pub fn new(seed: u32, initial: Option<EyeConfig>) -> Self {
        let mut config = initial.unwrap_or_default();
        config.sanitize();
        let mut animation = AnimationEngine::new(seed);
        animation
            .emotions
            .set_emotion(config.emotion, config.intensity);
        animation.emotions.snap_to_target();
        animation.behavior.on_mode_change(0.0, config.behavior);
        let last_pose = build_static_pose(&config, None);
        let last_ascii_mode = if config.render_mode.is_pixel() {
            RenderModeId::Ascii
        } else {
            config.render_mode
        };
        let mut engine = Self {
            look_entity: LookMemory::default_for(AnatomyId::Entity),
            look_masc: LookMemory::default_for(AnatomyId::Masculine),
            look_fem: LookMemory::default_for(AnatomyId::Feminine),
            config,
            preview: None,
            animation,
            renderer: EyeRenderer::new(),
            last_pose,
            paused: false,
            last_ascii_mode,
        };
        engine.remember_look();
        engine
    }

    pub fn effective_config(&self) -> &EyeConfig {
        self.preview.as_ref().unwrap_or(&self.config)
    }

    fn remember_look(&mut self) {
        let mem = match self.config.anatomy {
            AnatomyId::Entity => &mut self.look_entity,
            AnatomyId::Masculine => &mut self.look_masc,
            AnatomyId::Feminine => &mut self.look_fem,
        };
        mem.iris.clone_from(&self.config.iris);
        mem.skin.clone_from(&self.config.skin);
        mem.organism.clone_from(&self.config.organism);
        mem.show_spores = self.config.show_spores;
    }

    pub fn apply_config(&mut self, mut next: EyeConfig) {
        next.sanitize();
        let prev_emotion = self.config.emotion;
        let prev_intensity = self.config.intensity;
        let prev_behavior = self.config.behavior;
        if !next.render_mode.is_pixel() {
            self.last_ascii_mode = next.render_mode;
        }
        self.config = next;
        self.remember_look();

        if self.config.emotion != prev_emotion
            || (self.config.intensity - prev_intensity).abs() > 1e-4
        {
            self.animation
                .emotions
                .set_emotion(self.config.emotion, self.config.intensity);
        }
        if self.config.behavior != prev_behavior {
            self.animation
                .behavior
                .on_mode_change(self.animation.time, self.config.behavior);
        }
    }

    pub fn patch_config_json(&mut self, patch_json: &str) -> Result<String, String> {
        let patch: Value =
            serde_json::from_str(patch_json).map_err(|e| format!("Invalid JSON patch: {e}"))?;
        let mut current = serde_json::to_value(&self.config).map_err(|e| e.to_string())?;
        merge_json(&mut current, patch);
        let next: EyeConfig =
            serde_json::from_value(current).map_err(|e| format!("Invalid config field: {e}"))?;
        self.apply_config(next);
        serde_json::to_string(&self.config).map_err(|e| e.to_string())
    }

    pub fn set_preview_json(&mut self, patch_json: Option<&str>) -> Result<(), String> {
        let Some(raw) = patch_json else {
            self.preview = None;
            self.animation
                .emotions
                .set_emotion(self.config.emotion, self.config.intensity);
            return Ok(());
        };
        let patch: Value = serde_json::from_str(raw).map_err(|e| e.to_string())?;
        let mut current = serde_json::to_value(&self.config).map_err(|e| e.to_string())?;
        merge_json(&mut current, patch);
        let mut next: EyeConfig = serde_json::from_value(current).map_err(|e| e.to_string())?;
        next.sanitize();
        self.animation
            .emotions
            .set_emotion(next.emotion, next.intensity);
        self.preview = Some(next);
        Ok(())
    }

    pub fn set_anatomy(&mut self, anatomy: AnatomyId, apply_look: Option<bool>) {
        let should_sync = apply_look.unwrap_or(self.config.sync_anatomy_look);
        self.remember_look();
        let mut next = self.config.clone();
        next.anatomy = anatomy;
        if should_sync {
            let mem = match anatomy {
                AnatomyId::Entity => &self.look_entity,
                AnatomyId::Masculine => &self.look_masc,
                AnatomyId::Feminine => &self.look_fem,
            };
            next.iris.clone_from(&mem.iris);
            next.skin.clone_from(&mem.skin);
            next.organism.clone_from(&mem.organism);
            next.show_spores = mem.show_spores;
        }
        self.apply_config(next);
    }

    pub fn reset_anatomy(&mut self, anatomy: AnatomyId) {
        let mut next = self.config.clone();
        *next.anatomy_params.get_mut(anatomy) = AnatomyParams::for_anatomy(anatomy);
        let def = LookMemory::default_for(anatomy);
        match anatomy {
            AnatomyId::Entity => self.look_entity = def.clone(),
            AnatomyId::Masculine => self.look_masc = def.clone(),
            AnatomyId::Feminine => self.look_fem = def.clone(),
        }
        if next.anatomy == anatomy {
            next.iris = def.iris;
            next.skin = def.skin;
            next.organism = def.organism;
            next.show_spores = def.show_spores;
            next.skin_hue = 0.0;
            next.skin_brightness = 1.0;
            next.skin_saturation = 1.0;
            next.skin_temp = 0.0;
        }
        self.apply_config(next);
    }

    pub fn toggle_pixel_mode(&mut self, to_pixel: Option<bool>) {
        let want = to_pixel.unwrap_or(!self.config.render_mode.is_pixel());
        let mut next = self.config.clone();
        next.render_mode = if want {
            RenderModeId::Pixel
        } else {
            self.last_ascii_mode
        };
        self.apply_config(next);
    }

    pub fn snap_emotion(&mut self) {
        self.animation.emotions.snap_to_target();
        self.animation.vel_yaw = 0.0;
        self.animation.vel_pitch = 0.0;
        let cfg = self.effective_config().clone();
        let pose = build_static_pose(&cfg, None);
        if cfg.emotion != EmotionId::Dream {
            self.animation.lid = 1.0;
        }
        self.animation.yaw = pose.yaw;
        self.animation.pitch = pose.pitch;
        self.animation.behavior.target_yaw = pose.yaw;
        self.animation.behavior.target_pitch = pose.pitch;
        self.animation.tear_pool = pose.tear_pool;
        self.animation.tears.clone_from(&pose.tears);
        self.animation.pupil_cur = pose.pupil;
        self.last_pose = pose;
    }

    pub fn step(&mut self, dt: f32) {
        if self.paused {
            return;
        }
        let cfg = self.effective_config().clone();
        self.last_pose = self.animation.step(dt, &cfg);
        if self.preview.is_none() && self.animation.emotions.take_auto_returned() {
            self.config.emotion = EmotionId::Neutral;
            self.config.intensity = 0.0;
        }
    }

    pub fn render(&mut self, view_w: f32, view_h: f32, cols: usize, rows: usize) {
        let cfg = self.effective_config().clone();
        self.renderer
            .render_frame(view_w, view_h, cols, rows, &self.last_pose, &cfg);
    }

    /// Renders a clean static RGBA thumbnail buffer for a given anatomy & emotion.
    pub fn render_thumbnail(
        &mut self,
        w: usize,
        h: usize,
        anatomy: AnatomyId,
        emotion: Option<EmotionId>,
    ) -> Vec<u8> {
        let mut cfg = self.config.clone();
        cfg.anatomy = anatomy;
        let mem = LookMemory::default_for(anatomy);
        if cfg.anatomy != self.config.anatomy {
            cfg.iris = mem.iris;
            cfg.skin = mem.skin;
            cfg.organism = mem.organism;
            cfg.show_spores = mem.show_spores;
            cfg.skin_hue = 0.0;
            cfg.skin_brightness = 1.0;
            cfg.skin_saturation = 1.0;
            cfg.skin_temp = 0.0;
        }
        cfg.render_mode = RenderModeId::Pixel;
        cfg.zoom = match anatomy {
            AnatomyId::Entity => 1.18,
            AnatomyId::Masculine => 1.24,
            AnatomyId::Feminine => 1.24,
        };
        let pose = build_static_pose(&cfg, emotion);
        let mut tmp = EyeRenderer::new();
        tmp.tables = self.renderer.tables.clone();
        tmp.render_pixel_grid(w.clamp(24, 240), h.clamp(16, 180), &pose, &cfg);
        tmp.rgba
    }

    pub fn telemetry(&self) -> EyeTelemetry {
        let cfg = self.effective_config();
        let params = cfg.anatomy_params.get(cfg.anatomy);
        EyeTelemetry {
            anatomy: cfg.anatomy,
            emotion: cfg.emotion,
            intensity: self.last_pose.intensity,
            render_mode: cfg.render_mode,
            behavior: cfg.behavior,
            activity: self.animation.behavior.activity.clone(),
            yaw: self.last_pose.yaw,
            pitch: self.last_pose.pitch,
            pupil_mm: 1.5 + self.last_pose.pupil * 7.2,
            pupil_shape: describe_pupil_shape(
                &self.last_pose.profile,
                cfg.anatomy,
                params.pupil_shape,
                cfg,
            )
            .to_string(),
            lid: self.last_pose.lid,
            tear_pool: self.last_pose.tear_pool,
            active_tears: self.last_pose.tears.len(),
            blink_count: self.animation.blink_count,
            saccade_count: self.animation.behavior.saccade_count,
            cols: self.renderer.cols,
            rows: self.renderer.rows,
            pix_w: self.renderer.pix_w,
            pix_h: self.renderer.pix_h,
        }
    }

    pub fn execute_command(&mut self, raw: &str) -> CommandOutcome {
        let trimmed = raw.trim().trim_start_matches('/');
        if trimmed.is_empty() {
            return CommandOutcome {
                ok: false,
                message: "Пустая команда".into(),
                action: None,
            };
        }
        let parts: Vec<&str> = trimmed.split_whitespace().collect();
        let cmd = parts[0].to_ascii_lowercase();
        let arg1 = parts.get(1).copied().unwrap_or("");
        let arg2 = parts.get(2).copied().unwrap_or("");

        match cmd.as_str() {
            "help" | "?" => CommandOutcome {
                ok: true,
                message: "Команды: anatomy <entity|masculine|feminine>, emotion <name> [0..1], mode <ascii|dense|pixel|...>, color <mode>, skin <id>, iris <id>, pupil <auto|round|slit|w-bar|diamond|heart>, heart <on|off>, look <yaw> <pitch>, behavior <mode>, blink, tear, startle, poke, reset, api, snapshot, ansi, text".into(),
                action: None,
            },
            "anatomy" | "model" | "profile" => match AnatomyId::parse(arg1) {
                Some(a) => {
                    self.set_anatomy(a, None);
                    CommandOutcome { ok: true, message: format!("Профиль: {}", a.as_str()), action: None }
                }
                None => CommandOutcome { ok: false, message: "Укажите entity, masculine или feminine".into(), action: None },
            },
            "emotion" | "em" | "mood" => match EmotionId::parse(arg1) {
                Some(e) => {
                    let mut next = self.config.clone();
                    next.emotion = e;
                    if let Ok(v) = arg2.parse::<f32>() {
                        next.intensity = if v > 1.0 { v / 100.0 } else { v };
                    }
                    self.apply_config(next);
                    CommandOutcome { ok: true, message: format!("Эмоция: {} ({:.0}%)", e.as_str(), self.config.intensity * 100.0), action: None }
                }
                None => CommandOutcome { ok: false, message: format!("Неизвестная эмоция: {arg1}"), action: None },
            },
            "mode" | "style" | "render" => match RenderModeId::parse(arg1) {
                Some(m) => {
                    let mut next = self.config.clone();
                    next.render_mode = m;
                    self.apply_config(next);
                    CommandOutcome { ok: true, message: format!("Режим рендеринга: {m:?}"), action: None }
                }
                None => CommandOutcome { ok: false, message: format!("Неизвестный режим: {arg1}"), action: None },
            },
            "color" | "palette" => match ColorModeId::parse(arg1) {
                Some(c) => {
                    let mut next = self.config.clone();
                    next.color_mode = c;
                    self.apply_config(next);
                    CommandOutcome { ok: true, message: format!("Цветовой режим: {c:?}"), action: None }
                }
                None => CommandOutcome { ok: false, message: format!("Неизвестная палитра: {arg1}"), action: None },
            },
            "fill" => match CellFillMode::parse(arg1) {
                Some(f) => {
                    let mut next = self.config.clone();
                    next.cell_fill = f;
                    self.apply_config(next);
                    CommandOutcome { ok: true, message: format!("Заливка ячеек: {f:?}"), action: None }
                }
                None => CommandOutcome { ok: false, message: "Укажите void, veil или solid".into(), action: None },
            },
            "skin" => {
                let mut next = self.config.clone();
                next.skin = arg1.to_string();
                self.apply_config(next);
                CommandOutcome { ok: true, message: format!("Оттенок кожи: {arg1}"), action: None }
            }
            "iris" => {
                let mut next = self.config.clone();
                next.iris = arg1.to_string();
                self.apply_config(next);
                CommandOutcome { ok: true, message: format!("Радужка: {arg1}"), action: None }
            }
            "organism" | "org" => {
                let mut next = self.config.clone();
                next.organism = arg1.to_string();
                self.apply_config(next);
                CommandOutcome { ok: true, message: format!("Мантия: {arg1}"), action: None }
            }
            "pupil" => match PupilShapeMode::parse(arg1) {
                Some(s) => {
                    let mut next = self.config.clone();
                    next.anatomy_params.get_mut(next.anatomy).pupil_shape = s;
                    self.apply_config(next);
                    CommandOutcome { ok: true, message: format!("Форма зрачка: {s:?}"), action: None }
                }
                None => CommandOutcome { ok: false, message: "Укажите auto, round, slit, w-bar, diamond или heart".into(), action: None },
            },
            "heart" => {
                let mut next = self.config.clone();
                match arg1.to_ascii_lowercase().as_str() {
                    "on" | "1" | "true" => {
                        next.heart_enabled = true;
                        next.emotion = EmotionId::StronglyInLove;
                        next.intensity = 1.0;
                    }
                    "off" | "0" | "false" => {
                        next.heart_enabled = false;
                        if next.anatomy_params.get(next.anatomy).pupil_shape == PupilShapeMode::Heart {
                            next.anatomy_params.get_mut(next.anatomy).pupil_shape = PupilShapeMode::Auto;
                        }
                    }
                    _ => {
                        next.heart_enabled = !next.heart_enabled;
                    }
                }
                let state = next.heart_enabled;
                self.apply_config(next);
                CommandOutcome { ok: true, message: format!("Сердцевидный зрачок: {}", if state { "вкл" } else { "выкл" }), action: None }
            }
            "behavior" | "gaze" => match BehaviorModeId::parse(arg1) {
                Some(b) => {
                    let mut next = self.config.clone();
                    next.behavior = b;
                    self.apply_config(next);
                    CommandOutcome { ok: true, message: format!("Поведение: {b:?}"), action: None }
                }
                None => CommandOutcome { ok: false, message: "Укажите follow, auto, stare, reading, scan или manual".into(), action: None },
            },
            "look" => {
                if let (Ok(y), Ok(p)) = (arg1.parse::<f32>(), arg2.parse::<f32>()) {
                    self.animation.behavior.look_at(self.animation.time, y, p, 3.0, Some("команда look"));
                    CommandOutcome { ok: true, message: format!("Взгляд: ({y:.2}, {p:.2})"), action: None }
                } else {
                    CommandOutcome { ok: false, message: "Использование: look <yaw> <pitch>".into(), action: None }
                }
            }
            "blink" => {
                let slow = self.animation.emotions.current.blink_slow;
                self.animation.trigger_blink(1.0, slow);
                CommandOutcome { ok: true, message: "Моргание".into(), action: None }
            }
            "doubleblink" => {
                let slow = self.animation.emotions.current.blink_slow;
                self.animation.trigger_double_blink(slow);
                CommandOutcome { ok: true, message: "Двойное моргание".into(), action: None }
            }
            "tear" => {
                let a = self.config.anatomy;
                self.animation.spawn_tear(a);
                CommandOutcome { ok: true, message: "Сброшена слеза".into(), action: None }
            }
            "startle" => {
                self.animation.trigger_startle(1.0);
                CommandOutcome { ok: true, message: "Испуг".into(), action: None }
            }
            "poke" => {
                self.animation.trigger_poke();
                CommandOutcome { ok: true, message: "Реакция на касание".into(), action: None }
            }
            "reset" => {
                let def = EyeConfig::default();
                self.apply_config(def);
                CommandOutcome { ok: true, message: "Настройки сброшены".into(), action: None }
            }
            "api" => CommandOutcome { ok: true, message: "Открываю API".into(), action: Some("api".into()) },
            "snapshot" | "png" => CommandOutcome { ok: true, message: "Сохраняю PNG".into(), action: Some("snapshot".into()) },
            "ansi" => CommandOutcome { ok: true, message: "Экспорт ANSI".into(), action: Some("ansi".into()) },
            "text" | "txt" => CommandOutcome { ok: true, message: "Экспорт TXT".into(), action: Some("text".into()) },
            "copy" => CommandOutcome { ok: true, message: "Копирую ANSI".into(), action: Some("copy".into()) },
            _ => {
                // Shorthand: direct emotion or anatomy name
                if let Some(e) = EmotionId::parse(&cmd) {
                    let mut next = self.config.clone();
                    next.emotion = e;
                    self.apply_config(next);
                    return CommandOutcome { ok: true, message: format!("Эмоция: {}", e.as_str()), action: None };
                }
                if let Some(a) = AnatomyId::parse(&cmd) {
                    self.set_anatomy(a, None);
                    return CommandOutcome { ok: true, message: format!("Профиль: {}", a.as_str()), action: None };
                }
                CommandOutcome { ok: false, message: format!("Неизвестная команда: {cmd} (введите help)"), action: None }
            }
        }
    }
}
