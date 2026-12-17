//! Standalone Rust ANSI terminal renderer for UNCANNY EYE v4.0.
//! Replaces the legacy Python `src/assets/eye.py` using the shared `uncanny-eye-core` crate.
//!
//! Examples:
//!   uncanny-eye-cli --anatomy feminine --emotion strongly-in-love --style pixel --once
//!   uncanny-eye-cli --anatomy masculine --emotion rage --style ascii --color truecolor --once
//!   uncanny-eye-cli --anatomy entity --style extended --color biolum --cols 100 --rows 32

use std::fs::File;
use std::io::{self, BufRead, Write};
use std::thread;
use std::time::{Duration, Instant};

use uncanny_eye_core::palettes::{find_iris_idx, find_skin_idx};
use uncanny_eye_core::types::{
    AnatomyId, BehaviorModeId, CellFillMode, ColorModeId, EmotionId, PixelSubMode, RenderModeId,
    RenderView,
};
use uncanny_eye_core::EyeEngine;

fn print_help() {
    println!(
        "UNCANNY EYE v4.0 — Rust Terminal CLI\n\
         \n\
         USAGE:\n\
           uncanny-eye-cli [OPTIONS]\n\
         \n\
         OPTIONS:\n\
           --anatomy <entity|masculine|feminine>   Anatomical profile (default: entity)\n\
           --emotion <name>                        12 emotions (neutral, shock, love, strongly-in-love,\n\
                                                   rage, fear, focus, disgust, sadness, sleepy, hunt, dream)\n\
           --intensity <0.0..1.0>                  Emotion intensity (default: 0.95)\n\
           --style <mode>                          ascii, dense, punctuation, extended, alphanumeric,\n\
                                                   etching, fullcolor-ascii, pixel (default: ascii)\n\
           --color <mode>                          truecolor, ansi256, ansi16, mono, amber, cold-organic,\n\
                                                   biolum, thermal, sanguine, mycelium (default: truecolor)\n\
           --fill <void|veil|solid>                ASCII cell background fill (default: veil)\n\
           --iris <name>                           Iris palette id (e.g. ochre, steel, cerulean-aria)\n\
           --skin <name>                           Skin preset id (e.g. porcelain-white, near-black)\n\
           --cols <N>                              Terminal columns (default: 100)\n\
           --rows <N>                              Terminal rows (default: 32)\n\
           --seed <N>                              Deterministic PRNG seed (default: 2026)\n\
           --fps <N>                               Target framerate 1..240 (default: 24)\n\
           --plain                                 Emit plain UTF-8 text without ANSI codes\n\
           --once                                  Print a single open frame and exit\n\
           --stdin-json                            Apply JSONL commands from stdin (anatomy, emotion, intensity, blink, style, color, iris, skin)\n\
           --dump-ppm <path>                       Write rendered pixel RGBA buffer as binary P6 PPM and exit\n\
           --bench <frames>                        Benchmark N frames and print avg/p50/p95/max/ns-px/180fps%\n\
           -h, --help                              Show this message"
    );
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut anatomy = AnatomyId::Entity;
    let mut emotion = EmotionId::Neutral;
    let mut intensity = 0.95f32;
    let mut style = RenderModeId::Ascii;
    let mut color = ColorModeId::TrueColor;
    let mut fill = CellFillMode::Veil;
    let mut iris_arg: Option<String> = None;
    let mut skin_arg: Option<String> = None;
    let mut cols: usize = 100;
    let mut rows: usize = 32;
    let mut seed: u32 = 2026;
    let mut fps: u64 = 24;
    let mut plain = false;
    let mut once = false;
    let mut stdin_json = false;
    let mut dump_ppm: Option<String> = None;
    let mut bench: usize = 0;

    let mut i = 0;
    while i < args.len() {
        let a = args[i].as_str();
        let next = |idx: &mut usize| -> Option<String> {
            *idx += 1;
            args.get(*idx).cloned()
        };
        match a {
            "-h" | "--help" => {
                print_help();
                return;
            }
            "--anatomy" => {
                if let Some(v) = next(&mut i) {
                    if let Some(id) = AnatomyId::from_str_name(&v) {
                        anatomy = id;
                    }
                }
            }
            "--emotion" => {
                if let Some(v) = next(&mut i) {
                    if let Some(id) = EmotionId::from_str_name(&v) {
                        emotion = id;
                    }
                }
            }
            "--intensity" => {
                if let Some(v) = next(&mut i) {
                    if let Ok(f) = v.parse::<f32>() {
                        intensity = f.clamp(0.0, 1.0);
                    }
                }
            }
            "--style" | "--render" => {
                if let Some(v) = next(&mut i) {
                    if let Some(id) = RenderModeId::from_str_name(&v) {
                        style = id;
                    }
                }
            }
            "--color" => {
                if let Some(v) = next(&mut i) {
                    if let Some(id) = ColorModeId::from_str_name(&v) {
                        color = id;
                    }
                }
            }
            "--fill" => {
                if let Some(v) = next(&mut i) {
                    fill = match v.to_ascii_lowercase().as_str() {
                        "void" => CellFillMode::Void,
                        "solid" => CellFillMode::Solid,
                        _ => CellFillMode::Veil,
                    };
                }
            }
            "--iris" => iris_arg = next(&mut i),
            "--skin" => skin_arg = next(&mut i),
            "--cols" => {
                if let Some(v) = next(&mut i) {
                    cols = v.parse().unwrap_or(cols).clamp(24, 600);
                }
            }
            "--rows" => {
                if let Some(v) = next(&mut i) {
                    rows = v.parse().unwrap_or(rows).clamp(10, 300);
                }
            }
            "--seed" => {
                if let Some(v) = next(&mut i) {
                    seed = v.parse().unwrap_or(seed);
                }
            }
            "--fps" => {
                if let Some(v) = next(&mut i) {
                    fps = v.parse().unwrap_or(fps).clamp(1, 240);
                }
            }
            "--plain" => plain = true,
            "--once" => once = true,
            "--stdin-json" => stdin_json = true,
            "--dump-ppm" => dump_ppm = next(&mut i),
            "--bench" => {
                if let Some(v) = next(&mut i) {
                    bench = v.parse().unwrap_or(0);
                }
            }
            _ => {}
        }
        i += 1;
    }

    let mut engine = EyeEngine::new(seed);
    engine.set_anatomy(anatomy, true);
    engine.config.render_mode = style;
    engine.config.pixel_mode = PixelSubMode::HalfBlock;
    engine.config.color_mode = color;
    engine.config.cell_fill = fill;
    if let Some(name) = iris_arg {
        if let Some(idx) = find_iris_idx(&name) {
            engine.config.iris_idx = idx;
        }
    }
    if let Some(name) = skin_arg {
        if let Some(idx) = find_skin_idx(&name) {
            engine.config.skin_idx = idx;
        }
    }
    engine.set_emotion_immediate(emotion, intensity);
    engine.set_behavior(if once || bench > 0 {
        BehaviorModeId::Manual
    } else {
        BehaviorModeId::Auto
    });
    engine.animation.force_open();

    let cell_w = 6.0f32;
    let cell_h = if matches!(style, RenderModeId::Pixel) {
        cell_w * 1.92
    } else {
        cell_w * 1.72
    };
    let view = RenderView {
        w: cols as f32 * cell_w,
        h: rows as f32 * cell_h,
        cell_w,
        cell_h,
        zoom: 1.0,
    };

    if let Some(ppm_path) = dump_ppm {
        engine.config.render_mode = RenderModeId::Pixel;
        engine.step_and_render(0.016, cols, rows, view);
        let pw = engine.renderer.pix_w;
        let ph = engine.renderer.pix_h;
        if let Ok(mut f) = File::create(&ppm_path) {
            let _ = write!(f, "P6\n{} {}\n255\n", pw, ph);
            let mut rgb = Vec::with_capacity(pw * ph * 3);
            for px in engine.renderer.rgba.chunks_exact(4) {
                rgb.push(px[0]);
                rgb.push(px[1]);
                rgb.push(px[2]);
            }
            let _ = f.write_all(&rgb);
            println!("wrote {} ({}x{})", ppm_path, pw, ph);
        }
        return;
    }

    if stdin_json {
        let stdin = io::stdin();
        let mut stdout = io::stdout().lock();
        let extract_str = |line: &str, key: &str| -> Option<String> {
            let pat = format!("\"{}\"", key);
            let pos = line.find(&pat)?;
            let rest = &line[pos + pat.len()..];
            let colon = rest.find(':')?;
            let after = rest[colon + 1..].trim_start();
            let q = after.strip_prefix('"')?;
            let end = q.find('"')?;
            Some(q[..end].to_string())
        };
        let extract_num = |line: &str, key: &str| -> Option<f32> {
            let pat = format!("\"{}\"", key);
            let pos = line.find(&pat)?;
            let rest = &line[pos + pat.len()..];
            let colon = rest.find(':')?;
            let after = rest[colon + 1..].trim_start();
            let end = after.find(|c: char| !c.is_ascii_digit() && c != '.' && c != '-').unwrap_or(after.len());
            after[..end].parse::<f32>().ok()
        };
        for line in stdin.lock().lines().map_while(Result::ok) {
            if let Some(a) = extract_str(&line, "anatomy").and_then(|s| AnatomyId::from_str_name(&s)) {
                engine.set_anatomy(a, true);
            }
            if let Some(st) = extract_str(&line, "style").and_then(|s| RenderModeId::from_str_name(&s)) {
                engine.config.render_mode = st;
            }
            if let Some(cm) = extract_str(&line, "color").and_then(|s| ColorModeId::from_str_name(&s)) {
                color = cm;
                engine.config.color_mode = cm;
            }
            if let Some(ir) = extract_str(&line, "iris").and_then(|s| find_iris_idx(&s)) {
                engine.config.iris_idx = ir;
            }
            if let Some(sk) = extract_str(&line, "skin").and_then(|s| find_skin_idx(&s)) {
                engine.config.skin_idx = sk;
            }
            let iv = extract_num(&line, "intensity");
            if let Some(em) = extract_str(&line, "emotion").and_then(|s| EmotionId::from_str_name(&s)) {
                engine.set_emotion_immediate(em, iv.unwrap_or(engine.config.intensity));
            } else if let Some(v) = iv {
                engine.config.intensity = v.clamp(0.0, 1.0);
            }
            if line.contains("\"blink\":true") || line.contains("\"blink\": true") {
                engine.animation.blink(1.0, 1.0);
            }
            engine.step_and_render(0.016, cols, rows, view);
            if once {
                let frame = if plain { engine.export_text() } else { engine.export_ansi(color) };
                let _ = writeln!(stdout, "{}", frame);
                let _ = stdout.flush();
            }
        }
        return;
    }

    if bench > 0 {
        for _ in 0..8 {
            engine.step_and_render(0.001, cols, rows, view);
        }
        let mut samples = Vec::with_capacity(bench);
        for _ in 0..bench {
            let t0 = Instant::now();
            engine.render(cols, rows, view);
            samples.push(t0.elapsed().as_secs_f64() * 1000.0);
        }
        samples.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
        let sum: f64 = samples.iter().sum();
        let avg = sum / samples.len() as f64;
        let p = |q: f64| samples[((q * (samples.len() - 1) as f64) as usize).min(samples.len() - 1)];
        let pixels = (engine.renderer.pix_w * engine.renderer.pix_h).max(1) as f64;
        let hit180 = samples.iter().filter(|&&x| x <= 5.556).count() * 100 / samples.len();
        println!(
            "anatomy={} emotion={} style={:?} grid={}x{} (pix {}x{}) frames={} avg={:.3}ms p50={:.3}ms p95={:.3}ms max={:.3}ms ({:.1} FPS, {:.1} ns/px, <=5.56ms: {}%)",
            anatomy.as_str(),
            emotion.as_str(),
            style,
            cols,
            rows,
            engine.renderer.pix_w,
            engine.renderer.pix_h,
            bench,
            avg,
            p(0.50),
            p(0.95),
            *samples.last().unwrap_or(&avg),
            1000.0 / avg,
            (avg * 1e6) / pixels,
            hit180,
        );
        return;
    }

    let mut stdout = io::stdout().lock();
    if once {
        engine.step_and_render(0.016, cols, rows, view);
        let frame = if plain {
            engine.export_text()
        } else {
            engine.export_ansi(color)
        };
        let _ = writeln!(stdout, "{}", frame);
        return;
    }

    let frame_dur = Duration::from_millis(1000 / fps);
    let _ = write!(stdout, "\x1b[?25l\x1b[2J");
    loop {
        let t0 = Instant::now();
        engine.step_and_render(1.0 / fps as f32, cols, rows, view);
        let frame = if plain {
            engine.export_text()
        } else {
            engine.export_ansi(color)
        };
        if write!(stdout, "\x1b[H{}", frame).is_err() || stdout.flush().is_err() {
            break;
        }
        if let Some(rem) = frame_dur.checked_sub(t0.elapsed()) {
            thread::sleep(rem);
        }
    }
    let _ = writeln!(stdout, "\x1b[?25h\x1b[0m");
}
