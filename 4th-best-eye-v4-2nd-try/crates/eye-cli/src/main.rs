//! Native Rust terminal runner for UNCANNY EYE (replaces legacy `src/assets/eye.py`).
//! Zero external dependencies — supports TrueColor/ANSI-256/ANSI-16 ASCII & half-block Pixel RGB,
//! `--once` single-frame export, `--frames N`, and `--stdin-json` line-delimited AI-agent commands.

use std::env;
use std::io::{self, BufRead, Write};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use eye_core::palettes::iris_index_by_str;
use eye_core::skins::skin_index_by_str;
use eye_core::types::{AnatomyId, CellFillMode, ColorModeId, EmotionId, RenderModeId, RenderView};
use eye_core::EyeEngine;

fn print_help() {
    println!(
        "UNCANNY EYE 4.0 — Rust Terminal CLI\n\
         \n\
         USAGE:\n\
           eye-cli [OPTIONS]\n\
         \n\
         OPTIONS:\n\
           --anatomy <entity|masculine|feminine>   Anatomical model (default: feminine)\n\
           --emotion <name>                        neutral, shock, love, strongly-in-love, rage,\n\
                                                   fear, focus, disgust, sadness, sleepy, hunt, dream\n\
           --intensity <0..1>                      Emotion intensity (default: 0.9)\n\
           --style <mode>                          ascii, dense, punctuation, extended, alphanumeric,\n\
                                                   etching, custom, fullcolor-ascii, pixel (default: ascii)\n\
           --color <mode>                          truecolor, ansi256, ansi16, mono, amber, cold,\n\
                                                   biolum, thermal, sanguine, mycelium (default: truecolor)\n\
           --fill <void|veil|solid>                ASCII cell background fill (default: veil)\n\
           --iris <name>                           Iris palette id (e.g. cerulean-aria, steel, ochre)\n\
           --skin <name>                           Skin tone id (e.g. porcelain-white, ivory-rose, deep-ebony)\n\
           --cols <N>                              Terminal columns (default: 96)\n\
           --rows <N>                              Terminal rows (default: 32)\n\
           --fps <N>                               Target FPS in live mode (default: 24)\n\
           --seed <N>                              Deterministic PRNG seed (default: 1977)\n\
           --once                                  Print a single static frame and exit\n\
           --text                                  Output plain text without ANSI codes\n\
           --frames <N>                            Render N animated frames and exit\n\
           --stdin-json                            Read JSON commands from stdin (e.g. {{\"emotion\":\"rage\"}})\n\
           -h, --help                              Show this help"
    );
}

fn extract_json_str(line: &str, key: &str) -> Option<String> {
    let pat = format!("\"{key}\"");
    let start = line.find(&pat)? + pat.len();
    let rest = line[start..].trim_start();
    let rest = rest.strip_prefix(':')?.trim_start();
    let rest = rest.strip_prefix('"')?;
    let end = rest.find('"')?;
    Some(rest[..end].to_string())
}

fn extract_json_f32(line: &str, key: &str) -> Option<f32> {
    let pat = format!("\"{key}\"");
    let start = line.find(&pat)? + pat.len();
    let rest = line[start..].trim_start();
    let rest = rest.strip_prefix(':')?.trim_start();
    let end = rest
        .find(|c: char| !c.is_ascii_digit() && c != '.' && c != '-' && c != '+')
        .unwrap_or(rest.len());
    rest[..end].parse::<f32>().ok()
}

fn apply_json_line(eng: &mut EyeEngine, line: &str) {
    if let Some(a) = extract_json_str(line, "anatomy").and_then(|s| AnatomyId::from_str_id(&s)) {
        eng.set_anatomy(a);
    }
    if let Some(e) = extract_json_str(line, "emotion").and_then(|s| EmotionId::from_str_id(&s)) {
        let inten = extract_json_f32(line, "intensity");
        eng.set_emotion(e, inten);
    } else if let Some(inten) = extract_json_f32(line, "intensity") {
        eng.config.intensity = inten.clamp(0.0, 1.0);
        eng.animation.emotions.intensity = eng.config.intensity;
    }
    if let Some(st) = extract_json_str(line, "style").and_then(|s| RenderModeId::from_str_id(&s)) {
        eng.config.render_mode = st;
    }
    if let Some(cm) = extract_json_str(line, "color").and_then(|s| ColorModeId::from_str_id(&s)) {
        eng.config.color_mode = cm;
    }
    if let Some(fl) = extract_json_str(line, "fill").and_then(|s| CellFillMode::from_str_id(&s)) {
        eng.config.cell_fill = fl;
    }
    if let Some(ir) = extract_json_str(line, "iris").and_then(|s| iris_index_by_str(&s)) {
        eng.config.iris_id = ir;
    }
    if let Some(sk) = extract_json_str(line, "skin").and_then(|s| skin_index_by_str(&s)) {
        eng.config.skin_id = sk;
    }
    if let (Some(y), Some(p)) = (
        extract_json_f32(line, "yaw"),
        extract_json_f32(line, "pitch"),
    ) {
        eng.look_at(y, p, 3.0, false);
    }
    if line.contains("\"blink\"") {
        eng.animation.blink(1.0, 1.0);
    }
    if line.contains("\"tear\"") {
        let h = eng.config.anatomy.is_human();
        eng.animation.trigger_tear(h);
    }
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let mut anatomy = AnatomyId::Feminine;
    let mut emotion = EmotionId::Neutral;
    let mut intensity = 0.9f32;
    let mut style = RenderModeId::Ascii;
    let mut color = ColorModeId::TrueColor;
    let mut fill = CellFillMode::Veil;
    let mut iris_opt: Option<u8> = None;
    let mut skin_opt: Option<u8> = None;
    let mut cols: usize = 96;
    let mut rows: usize = 32;
    let mut fps: u32 = 24;
    let mut seed: u32 = 1977;
    let mut once = false;
    let mut plain_text = false;
    let mut max_frames: Option<u64> = None;
    let mut stdin_json = false;

    let mut i = 0;
    while i < args.len() {
        let next = |idx: &mut usize| -> String {
            *idx += 1;
            args.get(*idx).cloned().unwrap_or_default()
        };
        match args[i].as_str() {
            "-h" | "--help" => {
                print_help();
                return;
            }
            "--anatomy" => {
                let v = next(&mut i);
                if let Some(a) = AnatomyId::from_str_id(&v) {
                    anatomy = a;
                } else {
                    eprintln!("Unknown anatomy: {v}");
                    std::process::exit(2);
                }
            }
            "--emotion" => {
                let v = next(&mut i);
                if let Some(e) = EmotionId::from_str_id(&v) {
                    emotion = e;
                } else {
                    eprintln!("Unknown emotion: {v}");
                    std::process::exit(2);
                }
            }
            "--intensity" => intensity = next(&mut i).parse::<f32>().unwrap_or(0.9).clamp(0.0, 1.0),
            "--style" => {
                let v = next(&mut i);
                if let Some(s) = RenderModeId::from_str_id(&v) {
                    style = s;
                } else {
                    eprintln!("Unknown style: {v}");
                    std::process::exit(2);
                }
            }
            "--color" => {
                let v = next(&mut i);
                if let Some(c) = ColorModeId::from_str_id(&v) {
                    color = c;
                } else {
                    eprintln!("Unknown color mode: {v}");
                    std::process::exit(2);
                }
            }
            "--fill" => {
                let v = next(&mut i);
                if let Some(f) = CellFillMode::from_str_id(&v) {
                    fill = f;
                }
            }
            "--iris" => iris_opt = iris_index_by_str(&next(&mut i)),
            "--skin" => skin_opt = skin_index_by_str(&next(&mut i)),
            "--cols" => cols = next(&mut i).parse().unwrap_or(96).clamp(24, 320),
            "--rows" => rows = next(&mut i).parse().unwrap_or(32).clamp(12, 160),
            "--fps" => fps = next(&mut i).parse().unwrap_or(24).clamp(1, 60),
            "--seed" => seed = next(&mut i).parse().unwrap_or(1977),
            "--once" => once = true,
            "--text" => plain_text = true,
            "--frames" => max_frames = next(&mut i).parse().ok(),
            "--stdin-json" => stdin_json = true,
            other => {
                eprintln!("Unknown argument: {other} (use --help)");
                std::process::exit(2);
            }
        }
        i += 1;
    }

    let mut eng = EyeEngine::new(seed);
    eng.set_anatomy(anatomy);
    eng.config.iris_id = iris_opt.unwrap_or(match anatomy {
        AnatomyId::Feminine => 0,  // cerulean-aria
        AnatomyId::Masculine => 1, // steel
        AnatomyId::Entity => 2,    // ochre
    });
    eng.config.skin_id = skin_opt.unwrap_or(match anatomy {
        AnatomyId::Feminine => 2,  // ivory-rose
        AnatomyId::Masculine => 1, // porcelain
        AnatomyId::Entity => 1,
    });
    eng.config.show_spores = anatomy == AnatomyId::Entity;
    eng.config.render_mode = style;
    eng.config.color_mode = color;
    eng.config.cell_fill = fill;
    eng.snap_emotion(emotion, intensity);

    let cell_w = 6.0f32;
    let cell_h = if style.is_pixel() { 12.0 } else { 10.8 };
    let view = RenderView {
        w: cols as f32 * cell_w,
        h: rows as f32 * cell_h,
        cell_w,
        cell_h,
        zoom: 1.0,
    };

    if once {
        eng.render_static(cols, rows, view, Some(emotion));
        let out = if plain_text {
            eng.renderer.to_text()
        } else {
            eng.renderer.to_ansi(color)
        };
        println!("{out}");
        return;
    }

    let shared = Arc::new(Mutex::new(eng));
    if stdin_json {
        let s = Arc::clone(&shared);
        thread::spawn(move || {
            let stdin = io::stdin();
            for line in stdin.lock().lines().map_while(Result::ok) {
                if let Ok(mut g) = s.lock() {
                    apply_json_line(&mut g, &line);
                }
            }
        });
    }

    let stdout = io::stdout();
    let mut handle = stdout.lock();
    let _ = write!(handle, "\x1b[?1049h\x1b[?25l\x1b[2J");
    let frame_dur = Duration::from_secs_f64(1.0 / fps as f64);
    let mut last = Instant::now();
    let mut rendered: u64 = 0;

    loop {
        let now = Instant::now();
        let dt = now.duration_since(last).as_secs_f32().clamp(0.001, 0.1);
        last = now;

        let diff = {
            let mut g = shared.lock().expect("engine lock");
            g.step(dt);
            g.render(cols, rows, view);
            if plain_text {
                format!("\x1b[H{}", g.renderer.to_text())
            } else {
                let cm = g.config.color_mode;
                g.renderer.to_diff_ansi(cm)
            }
        };
        if !diff.is_empty() && (write!(handle, "{diff}").is_err() || handle.flush().is_err()) {
            break;
        }
        rendered += 1;
        if let Some(lim) = max_frames {
            if rendered >= lim {
                break;
            }
        }
        let spent = now.elapsed();
        if spent < frame_dur {
            thread::sleep(frame_dur - spent);
        }
    }
    let _ = write!(handle, "\x1b[0m\x1b[?25h\x1b[?1049l");
    let _ = handle.flush();
}
