//! `eye-cli` — standalone terminal ASCII/ANSI & NDJSON-driven interface for
//! UNCANNY EYE v4.0 (Rust replacement for legacy `src/assets/eye.py`).

use std::env;
use std::io::{self, BufRead, Write};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

use crossterm::event::{self, Event, KeyCode, KeyModifiers};
use crossterm::terminal::{self, EnterAlternateScreen, LeaveAlternateScreen};
use crossterm::{cursor, execute};
use eye_core::types::{
    AnatomyId, CellFillMode, ColorModeId, EmotionId, EyeConfig, PixelSubMode, RenderModeId,
};
use eye_core::EyeEngine;

fn print_usage() {
    println!(
        "UNCANNY EYE v4.0 — Rust Terminal CLI\n\n\
         USAGE:\n  \
           eye-cli [OPTIONS]\n\n\
         OPTIONS:\n  \
           --anatomy <entity|masculine|feminine>\n  \
           --emotion <neutral|shock|love|strongly-in-love|rage|fear|focus|disgust|sadness|sleepy|hunt|dream>\n  \
           --intensity <0.0..1.0>\n  \
           --style <ascii|dense|punctuation|extended|alphanumeric|etching|fullcolor-ascii|pixel>\n  \
           --color <truecolor|ansi256|ansi16|mono|amber|cold-organic|biolum|thermal|sanguine|mycelium>\n  \
           --fill <void|veil|solid>\n  \
           --iris <id>        --skin <id>        --organism <id>\n  \
           --cols <N>         --rows <N>         --fps <N>        --seed <N>\n  \
           --once             Render a single frame to stdout and exit\n  \
           --stdin-json       Read newline-delimited JSON patches from stdin\n  \
           --help             Show this message\n\n\
         KEYS (interactive): 1/2/3 anatomy · e emotion · g style · c color · space blink · arrows look · q quit"
    );
}

fn main() -> io::Result<()> {
    let mut cfg = EyeConfig {
        pixel_mode: PixelSubMode::Halfblock,
        ..EyeConfig::default()
    };
    let mut cols_arg: Option<usize> = None;
    let mut rows_arg: Option<usize> = None;
    let mut fps: f32 = 24.0;
    let mut seed: u32 = 1977;
    let mut once = false;
    let mut stdin_json = false;

    let args: Vec<String> = env::args().skip(1).collect();
    let mut i = 0;
    while i < args.len() {
        let a = args[i].as_str();
        let next = || args.get(i + 1).map(String::as_str).unwrap_or("");
        match a {
            "--help" | "-h" => {
                print_usage();
                return Ok(());
            }
            "--once" => once = true,
            "--stdin-json" => stdin_json = true,
            "--anatomy" => {
                if let Some(v) = AnatomyId::parse(next()) {
                    cfg.anatomy = v;
                }
                i += 1;
            }
            "--emotion" => {
                if let Some(v) = EmotionId::parse(next()) {
                    cfg.emotion = v;
                }
                i += 1;
            }
            "--intensity" => {
                if let Ok(v) = next().parse::<f32>() {
                    cfg.intensity = v;
                }
                i += 1;
            }
            "--style" | "--mode" => {
                if let Some(v) = RenderModeId::parse(next()) {
                    cfg.render_mode = v;
                }
                i += 1;
            }
            "--color" => {
                if let Some(v) = ColorModeId::parse(next()) {
                    cfg.color_mode = v;
                }
                i += 1;
            }
            "--fill" => {
                if let Some(v) = CellFillMode::parse(next()) {
                    cfg.cell_fill = v;
                }
                i += 1;
            }
            "--iris" => {
                cfg.iris = next().to_string();
                i += 1;
            }
            "--skin" => {
                cfg.skin = next().to_string();
                i += 1;
            }
            "--organism" => {
                cfg.organism = next().to_string();
                i += 1;
            }
            "--cols" => {
                cols_arg = next().parse().ok();
                i += 1;
            }
            "--rows" => {
                rows_arg = next().parse().ok();
                i += 1;
            }
            "--fps" => {
                if let Ok(v) = next().parse::<f32>() {
                    fps = v.clamp(2.0, 60.0);
                }
                i += 1;
            }
            "--seed" => {
                if let Ok(v) = next().parse::<u32>() {
                    seed = v;
                }
                i += 1;
            }
            _ => {}
        }
        i += 1;
    }

    let (term_c, term_r) = terminal::size().unwrap_or((100, 34));
    let cols = cols_arg.unwrap_or(term_c as usize).clamp(32, 220);
    let rows = rows_arg
        .unwrap_or((term_r as usize).saturating_sub(1))
        .clamp(14, 100);

    let mut engine = EyeEngine::new(seed, Some(cfg));
    engine.snap_emotion();

    if once {
        let vw = cols as f32;
        let vh = rows as f32 * 2.0; // terminal cells are ~1:2 aspect
        engine.render(vw, vh, cols, rows);
        let mut out = io::stdout().lock();
        out.write_all(engine.renderer.to_ansi(engine.config.color_mode).as_bytes())?;
        return out.flush();
    }

    let rx = if stdin_json {
        let (tx, rx) = mpsc::channel::<String>();
        thread::spawn(move || {
            let stdin = io::stdin();
            for line in stdin.lock().lines().map_while(Result::ok) {
                if tx.send(line).is_err() {
                    break;
                }
            }
        });
        Some(rx)
    } else {
        None
    };

    let mut stdout = io::stdout();
    let interactive = !stdin_json;
    if interactive {
        terminal::enable_raw_mode()?;
    }
    execute!(stdout, EnterAlternateScreen, cursor::Hide)?;

    let frame_dur = Duration::from_secs_f32(1.0 / fps);
    let mut last = Instant::now();
    let mut em_idx = EmotionId::ALL
        .iter()
        .position(|&e| e == engine.config.emotion)
        .unwrap_or(0);
    let styles = [
        RenderModeId::Ascii,
        RenderModeId::Dense,
        RenderModeId::Extended,
        RenderModeId::Etching,
        RenderModeId::FullcolorAscii,
        RenderModeId::Pixel,
    ];
    let mut st_idx = styles
        .iter()
        .position(|&s| s == engine.config.render_mode)
        .unwrap_or(0);

    loop {
        if let Some(ref rx) = rx {
            while let Ok(line) = rx.try_recv() {
                if let Err(err) = engine.patch_config_json(&line) {
                    let _ = engine.execute_command(&line);
                    let _ = err;
                }
            }
        }

        if interactive && event::poll(Duration::from_millis(2))? {
            if let Event::Key(k) = event::read()? {
                if k.code == KeyCode::Char('q')
                    || k.code == KeyCode::Esc
                    || (k.code == KeyCode::Char('c') && k.modifiers.contains(KeyModifiers::CONTROL))
                {
                    break;
                }
                match k.code {
                    KeyCode::Char('1') => engine.set_anatomy(AnatomyId::Entity, Some(true)),
                    KeyCode::Char('2') => engine.set_anatomy(AnatomyId::Masculine, Some(true)),
                    KeyCode::Char('3') => engine.set_anatomy(AnatomyId::Feminine, Some(true)),
                    KeyCode::Char(' ') => {
                        let slow = engine.animation.emotions.current.blink_slow;
                        engine.animation.trigger_blink(1.0, slow);
                    }
                    KeyCode::Char('e') => {
                        em_idx = (em_idx + 1) % EmotionId::ALL.len();
                        let mut next = engine.config.clone();
                        next.emotion = EmotionId::ALL[em_idx];
                        engine.apply_config(next);
                    }
                    KeyCode::Char('g') => {
                        st_idx = (st_idx + 1) % styles.len();
                        let mut next = engine.config.clone();
                        next.render_mode = styles[st_idx];
                        engine.apply_config(next);
                    }
                    KeyCode::Left => engine.animation.behavior.look_at(
                        engine.animation.time,
                        -0.55,
                        0.0,
                        2.0,
                        None,
                    ),
                    KeyCode::Right => engine.animation.behavior.look_at(
                        engine.animation.time,
                        0.55,
                        0.0,
                        2.0,
                        None,
                    ),
                    KeyCode::Up => engine.animation.behavior.look_at(
                        engine.animation.time,
                        0.0,
                        -0.35,
                        2.0,
                        None,
                    ),
                    KeyCode::Down => engine.animation.behavior.look_at(
                        engine.animation.time,
                        0.0,
                        0.35,
                        2.0,
                        None,
                    ),
                    _ => {}
                }
            }
        }

        let now = Instant::now();
        let dt = (now - last).as_secs_f32().clamp(0.001, 0.05);
        last = now;
        engine.step(dt);

        let (tc, tr) = terminal::size().unwrap_or((cols as u16, rows as u16));
        let c = cols_arg.unwrap_or(tc as usize).clamp(32, 220);
        let r = rows_arg
            .unwrap_or((tr as usize).saturating_sub(1))
            .clamp(14, 100);
        engine.render(c as f32, r as f32 * 2.0, c, r);
        let diff = engine.renderer.to_diff_ansi(engine.config.color_mode);
        stdout.write_all(diff.as_bytes())?;
        stdout.flush()?;

        let elapsed = now.elapsed();
        if elapsed < frame_dur {
            thread::sleep(frame_dur - elapsed);
        }
    }

    execute!(stdout, cursor::Show, LeaveAlternateScreen)?;
    if interactive {
        terminal::disable_raw_mode()?;
    }
    Ok(())
}
