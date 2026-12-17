use std::env;
use std::io::{self, BufRead, Write};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

use eye_core::animation::create_snapshot_pose;
use eye_core::palettes::{iris_index_from_str, organism_index_from_str, skin_index_from_str};
use eye_core::types::{
    AnatomyId, CellFillMode, ColorModeId, EmotionId, PixelSubMode, RenderStyleId, RenderView,
};
use eye_core::EyeEngine;

fn print_help() {
    println!(
        "UNCANNY EYE v4.0 — Rust ANSI terminal renderer\n\
         \n\
         USAGE:\n\
           eye-cli [OPTIONS]\n\
         \n\
         OPTIONS:\n\
           --anatomy <entity|masculine|feminine>   Anatomical profile (default: entity)\n\
           --emotion <name>                        Emotion (neutral, shock, love, rage, fear,\n\
                                                   focus, disgust, sadness, sleepy, hunt, dream)\n\
           --intensity <0..100>                    Emotion intensity in percent (default: 92)\n\
           --style <name>                          Render style (ascii, dense, punctuation,\n\
                                                   extended, alphanumeric, etching, fullcolor-ascii, pixel)\n\
           --color <name>                          Color mode (truecolor, ansi256, ansi16, mono,\n\
                                                   amber, cold-organic, biolum, thermal, sanguine, mycelium)\n\
           --fill <void|veil|solid>                ANSI cell background fill (default: veil)\n\
           --iris <name>                           Iris palette (15 options)\n\
           --skin <name>                           Human skin tone (7 options)\n\
           --organism <name>                       Entity mantle tissue (6 options)\n\
           --cols <N>                              Terminal columns (default: 100)\n\
           --rows <N>                              Terminal rows (default: 34)\n\
           --fps <N>                               Target FPS in live mode (default: 30)\n\
           --seed <N>                              Deterministic PRNG seed (default: 1977)\n\
           --once                                  Print a single frame and exit\n\
           --bench <N>                             Run N shaded frames and report ms/FPS\n\
           --stdin-json                            Read newline-delimited JSON commands from stdin\n\
           -h, --help                              Show this help\n"
    );
}

fn extract_json_str<'a>(line: &'a str, key: &str) -> Option<&'a str> {
    let needle = format!("\"{key}\"");
    let pos = line.find(&needle)?;
    let rest = &line[pos + needle.len()..];
    let colon = rest.find(':')?;
    let after = rest[colon + 1..].trim_start();
    if !after.starts_with('"') {
        return None;
    }
    let inner = &after[1..];
    let end = inner.find('"')?;
    Some(&inner[..end])
}

fn apply_json_line(eng: &mut EyeEngine, line: &str) {
    if let Some(a) = extract_json_str(line, "anatomy").and_then(AnatomyId::from_str) {
        eng.config.anatomy = a;
    }
    if let Some(e) = extract_json_str(line, "emotion").and_then(EmotionId::from_str) {
        eng.config.emotion = e;
        eng.animation.emotions.set_emotion(e, None, false);
    }
    if let Some(s) = extract_json_str(line, "style").and_then(RenderStyleId::from_str) {
        eng.config.render_style = s;
    }
    if let Some(c) = extract_json_str(line, "color").and_then(ColorModeId::from_str) {
        eng.config.color_mode = c;
    }
    if let Some(i) = extract_json_str(line, "iris").and_then(iris_index_from_str) {
        eng.config.iris_id = i;
    }
    if line.contains("\"blink\"") {
        eng.animation.blink(1.0, 1.0);
    }
    if line.contains("\"tear\"") {
        eng.animation.trigger_tear();
    }
}

fn main() {
    let args: Vec<String> = env::args().collect();
    let mut seed: u32 = 1977;
    let mut cols: usize = 100;
    let mut rows: usize = 34;
    let mut fps: u64 = 30;
    let mut once = false;
    let mut bench: usize = 0;
    let mut stdin_json = false;
    let mut emotion = EmotionId::Neutral;
    let mut intensity = 0.92_f32;
    let mut eng = EyeEngine::new(seed);

    let mut i = 1;
    while i < args.len() {
        let a = args[i].as_str();
        let next = |idx: &mut usize| -> Option<&str> {
            *idx += 1;
            args.get(*idx).map(|s| s.as_str())
        };
        match a {
            "-h" | "--help" => {
                print_help();
                return;
            }
            "--anatomy" => {
                if let Some(v) = next(&mut i).and_then(AnatomyId::from_str) {
                    eng.config.anatomy = v;
                    if v == AnatomyId::Masculine {
                        eng.config.iris_id = 1;
                    } else if v == AnatomyId::Feminine {
                        eng.config.iris_id = 0;
                    }
                }
            }
            "--emotion" => {
                if let Some(v) = next(&mut i).and_then(EmotionId::from_str) {
                    emotion = v;
                    eng.config.emotion = v;
                }
            }
            "--intensity" => {
                if let Some(v) = next(&mut i).and_then(|s| s.parse::<f32>().ok()) {
                    intensity = if v > 1.0 { v / 100.0 } else { v }.clamp(0.0, 1.0);
                    eng.config.intensity = intensity;
                }
            }
            "--style" => {
                if let Some(v) = next(&mut i).and_then(RenderStyleId::from_str) {
                    eng.config.render_style = v;
                }
            }
            "--hd" => eng.config.pixel_mode = PixelSubMode::Hd,
            "--color" => {
                if let Some(v) = next(&mut i).and_then(ColorModeId::from_str) {
                    eng.config.color_mode = v;
                }
            }
            "--fill" => {
                if let Some(v) = next(&mut i).and_then(CellFillMode::from_str) {
                    eng.config.cell_fill = v;
                }
            }
            "--iris" => {
                if let Some(v) = next(&mut i).and_then(iris_index_from_str) {
                    eng.config.iris_id = v;
                }
            }
            "--skin" => {
                if let Some(v) = next(&mut i).and_then(skin_index_from_str) {
                    eng.config.skin_id = v;
                }
            }
            "--organism" => {
                if let Some(v) = next(&mut i).and_then(organism_index_from_str) {
                    eng.config.organism_id = v;
                }
            }
            "--cols" => {
                if let Some(v) = next(&mut i).and_then(|s| s.parse::<usize>().ok()) {
                    cols = v.clamp(24, 400);
                }
            }
            "--rows" => {
                if let Some(v) = next(&mut i).and_then(|s| s.parse::<usize>().ok()) {
                    rows = v.clamp(12, 200);
                }
            }
            "--fps" => {
                if let Some(v) = next(&mut i).and_then(|s| s.parse::<u64>().ok()) {
                    fps = v.clamp(1, 120);
                }
            }
            "--seed" => {
                if let Some(v) = next(&mut i).and_then(|s| s.parse::<u32>().ok()) {
                    seed = v;
                    let cfg = eng.config;
                    eng = EyeEngine::new(seed);
                    eng.config = cfg;
                }
            }
            "--once" => once = true,
            "--bench" => {
                if let Some(v) = next(&mut i).and_then(|s| s.parse::<usize>().ok()) {
                    bench = v.max(1);
                }
            }
            "--stdin-json" => stdin_json = true,
            _ => {}
        }
        i += 1;
    }

    let is_pixel = eng.config.render_style == RenderStyleId::Pixel;
    let cell_w = 6.0_f32;
    let cell_h = cell_w * if is_pixel { 1.88 } else { 1.64 };
    let view = RenderView {
        w: cols as f32 * cell_w,
        h: rows as f32 * cell_h,
        cell_w,
        cell_h,
        zoom: 1.0,
    };

    if bench > 0 {
        eng.animation.skip_boot();
        eng.animation.emotions.snap_to(emotion, intensity);
        // Warmup
        for _ in 0..5 {
            eng.step(0.016);
            eng.shade(cols, rows, view);
        }
        let start = Instant::now();
        for _ in 0..bench {
            eng.step(0.016);
            eng.shade(cols, rows, view);
        }
        let elapsed = start.elapsed().as_secs_f64() * 1000.0;
        let avg_ms = elapsed / bench as f64;
        println!(
            "Rust native bench: {} frames ({}x{}, {:?}, {:?}) -> {:.3} ms/frame ({:.1} FPS)",
            bench,
            cols,
            rows,
            eng.config.anatomy,
            eng.config.render_style,
            avg_ms,
            1000.0 / avg_ms
        );
        return;
    }

    if once {
        let pose = create_snapshot_pose(emotion, intensity, 0.0, None);
        eng.renderer.shade(cols, rows, view, &pose, &eng.config);
        println!("{}", eng.renderer.to_ansi(eng.config.color_mode));
        return;
    }

    eng.animation.emotions.set_emotion(emotion, Some(intensity), false);

    let rx = if stdin_json {
        let (tx, rx) = mpsc::channel::<String>();
        thread::spawn(move || {
            let stdin = io::stdin();
            for line in stdin.lock().lines().map_while(Result::ok) {
                let _ = tx.send(line);
            }
        });
        Some(rx)
    } else {
        None
    };

    let mut stdout = io::stdout();
    let _ = write!(stdout, "\x1b[?25l\x1b[2J\x1b[H");
    let frame_dur = Duration::from_secs_f64(1.0 / fps as f64);
    let mut last = Instant::now();
    loop {
        if let Some(ref rx) = rx {
            while let Ok(line) = rx.try_recv() {
                if line.contains("\"quit\"") {
                    let _ = write!(stdout, "\x1b[0m\x1b[?25h\n");
                    let _ = stdout.flush();
                    return;
                }
                apply_json_line(&mut eng, &line);
            }
        }
        let now = Instant::now();
        let dt = (now - last).as_secs_f32();
        last = now;
        eng.step(dt);
        eng.shade(cols, rows, view);
        let diff = eng.renderer.to_diff_ansi();
        if write!(stdout, "{diff}").is_err() || stdout.flush().is_err() {
            break;
        }
        let spent = now.elapsed();
        if spent < frame_dur {
            thread::sleep(frame_dur - spent);
        }
    }
    let _ = write!(stdout, "\x1b[0m\x1b[?25h\n");
    let _ = stdout.flush();
}
