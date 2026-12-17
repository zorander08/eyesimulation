//! Standalone Rust terminal CLI for UNCANNY EYE (replaces legacy `src/assets/eye.py`).
//!
//! Zero external dependencies; renders ASCII/Unicode or ANSI TrueColor half-block (`▀`)
//! frames with `--once`, live diff-ANSI animation, or `--stdin-json` agent control.

use std::env;
use std::io::{self, BufRead, Write};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use uncanny_eye_core::palettes::{find_iris, find_organism, find_skin, IRISES, ORGANISMS, SKINS};
use uncanny_eye_core::{
    AnatomyId, CellFillMode, ColorModeId, EmotionId, EyeConfig, EyeEngine, RenderModeId, RenderView,
};

fn print_help() {
    println!(
        "UNCANNY EYE 4.0 — Rust Terminal Renderer\n\n\
        USAGE:\n  uncanny-eye [OPTIONS]\n\n\
        OPTIONS:\n  \
        --anatomy <entity|masculine|feminine>   Anatomical profile (default: feminine)\n  \
        --emotion <name>                        Emotion (default: neutral; incl. strongly-in-love)\n  \
        --intensity <0..1>                      Emotion intensity (default: 0.9)\n  \
        --style <mode>                          ascii|dense|punctuation|extended|alphanumeric|etching|custom|fullcolor-ascii|pixel\n  \
        --color <mode>                          truecolor|ansi256|ansi16|mono|amber|cold-organic|biolum|thermal|sanguine|mycelium\n  \
        --fill <void|veil|solid>                Cell background fill (default: veil)\n  \
        --iris <id>                             Iris palette id\n  \
        --skin <id>                             Skin palette id\n  \
        --organism <id>                         Entity organism palette id\n  \
        --cols <n>                              Terminal columns (default: 100)\n  \
        --rows <n>                              Terminal rows (default: 34)\n  \
        --fps <n>                               Target framerate 1..240 (default: 24)\n  \
        --seed <n>                              Deterministic RNG seed (default: 1977)\n  \
        --hd                                    Use Pixel HD sub-mode (when --style pixel)\n  \
        --text                                  Print plain UTF-8 text instead of ANSI (with --once)\n  \
        --once                                  Render a single frame and exit\n  \
        --bench <n>                             Benchmark N frames (avg/p50/p95/FPS vs 180 FPS)\n  \
        --dump-ppm <file>                       Render a single Pixel RGB frame to binary PPM (P6)\n  \
        --stdin-cmd / --stdin-json              Read commands or NDJSON objects from stdin\n  \
        --list                                  List available palettes, emotions, and styles\n  \
        -h, --help                              Show this help\n"
    );
}

fn print_list() {
    println!("Anatomies: entity, masculine, feminine");
    print!("Emotions: ");
    for (i, e) in EmotionId::ALL.iter().enumerate() {
        print!("{}{}", if i > 0 { ", " } else { "" }, e.as_str());
    }
    println!();
    print!("Styles: ");
    for (i, r) in RenderModeId::ALL.iter().enumerate() {
        print!("{}{}", if i > 0 { ", " } else { "" }, r.as_str());
    }
    println!();
    print!("Colors: ");
    for (i, c) in ColorModeId::ALL.iter().enumerate() {
        print!("{}{}", if i > 0 { ", " } else { "" }, c.as_str());
    }
    println!();
    print!("Irises: ");
    for (i, p) in IRISES.iter().enumerate() {
        print!("{}{}", if i > 0 { ", " } else { "" }, p.id);
    }
    println!();
    print!("Skins: ");
    for (i, p) in SKINS.iter().enumerate() {
        print!("{}{}", if i > 0 { ", " } else { "" }, p.id);
    }
    println!();
    print!("Organisms: ");
    for (i, p) in ORGANISMS.iter().enumerate() {
        print!("{}{}", if i > 0 { ", " } else { "" }, p.id);
    }
    println!();
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let mut cfg = EyeConfig::default();
    let mut cols: usize = env::var("COLUMNS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(100);
    let mut rows: usize = env::var("LINES")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(34);
    let mut fps: f32 = 24.0;
    let mut once = false;
    let mut stdin_cmd = false;
    let mut custom_iris = false;
    let mut custom_skin = false;
    let mut plain_text = false;
    let mut bench_iters: usize = 0;
    let mut dump_ppm: Option<String> = None;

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
            "--list" => {
                print_list();
                return;
            }
            "--anatomy" => {
                if let Some(a) = AnatomyId::from_str_name(&next(&mut i)) {
                    cfg.anatomy = a;
                }
            }
            "--emotion" => {
                if let Some(e) = EmotionId::from_str_name(&next(&mut i)) {
                    cfg.emotion = e;
                }
            }
            "--intensity" => {
                if let Ok(v) = next(&mut i).parse::<f32>() {
                    cfg.intensity = v;
                }
            }
            "--style" | "--render" => {
                if let Some(r) = RenderModeId::from_str_name(&next(&mut i)) {
                    cfg.render_mode = r;
                }
            }
            "--color" => {
                if let Some(c) = ColorModeId::from_str_name(&next(&mut i)) {
                    cfg.color_mode = c;
                }
            }
            "--fill" => {
                if let Some(f) = CellFillMode::from_str_name(&next(&mut i)) {
                    cfg.cell_fill = f;
                }
            }
            "--iris" => {
                if let Some(idx) = find_iris(&next(&mut i)) {
                    cfg.iris = idx;
                    custom_iris = true;
                }
            }
            "--skin" => {
                if let Some(idx) = find_skin(&next(&mut i)) {
                    cfg.skin = idx;
                    custom_skin = true;
                }
            }
            "--organism" => {
                if let Some(idx) = find_organism(&next(&mut i)) {
                    cfg.organism = idx;
                }
            }
            "--cols" => {
                if let Ok(v) = next(&mut i).parse::<usize>() {
                    cols = v.clamp(20, 400);
                }
            }
            "--rows" => {
                if let Ok(v) = next(&mut i).parse::<usize>() {
                    rows = v.clamp(8, 200);
                }
            }
            "--fps" => {
                if let Ok(v) = next(&mut i).parse::<f32>() {
                    fps = v.clamp(1.0, 240.0);
                }
            }
            "--seed" => {
                if let Ok(v) = next(&mut i).parse::<u32>() {
                    cfg.seed = v;
                }
            }
            "--hd" => cfg.pixel_mode = uncanny_eye_core::PixelSubMode::Hd,
            "--text" => plain_text = true,
            "--once" => once = true,
            "--bench" | "--benchmark" => {
                if let Ok(v) = next(&mut i).parse::<usize>() {
                    bench_iters = v.clamp(1, 10_000);
                }
            }
            "--dump-ppm" => {
                let p = next(&mut i);
                if !p.is_empty() {
                    dump_ppm = Some(p);
                }
            }
            "--stdin-cmd" | "--stdin-json" => stdin_cmd = true,
            other => {
                eprintln!("Unknown argument: {other}");
            }
        }
        i += 1;
    }

    if !custom_iris {
        cfg.iris = cfg.profile_iris[cfg.anatomy as usize];
    }
    if !custom_skin && cfg.anatomy.is_human() {
        cfg.skin = cfg.profile_skin[cfg.anatomy as usize];
    }
    cfg.sanitize();

    let cell_w = 4.0f32;
    let cell_h = if cfg.render_mode.is_pixel() { 8.0 } else { 7.2 };
    let view = RenderView {
        w: cols as f32 * cell_w,
        h: rows as f32 * cell_h,
        cell_w,
        cell_h,
        zoom: 1.0,
    };

    if let Some(path) = dump_ppm {
        cfg.render_mode = RenderModeId::Pixel;
        let mut engine = EyeEngine::new(cfg);
        engine.render_static_frame(cols, rows, view, 0.25);
        let pw = engine.renderer.pix_w;
        let ph = engine.renderer.pix_h;
        let mut buf = format!("P6\n{pw} {ph}\n255\n").into_bytes();
        buf.reserve(pw * ph * 3);
        for px in engine.renderer.pix_rgba.chunks_exact(4) {
            buf.extend_from_slice(&px[..3]);
        }
        if let Err(e) = std::fs::write(&path, &buf) {
            eprintln!("Failed to write PPM {path}: {e}");
            std::process::exit(1);
        }
        println!("Wrote {path} ({pw}x{ph}, {} bytes)", buf.len());
        return;
    }

    if bench_iters > 0 {
        let mut engine = EyeEngine::new(cfg);
        for _ in 0..40 {
            engine.step(0.033);
        }
        for _ in 0..10 {
            engine.step(0.0055);
            engine.shade(cols, rows, view);
        }
        let mut times = Vec::with_capacity(bench_iters);
        for _ in 0..bench_iters {
            let t0 = Instant::now();
            engine.step(0.0055);
            engine.shade(cols, rows, view);
            times.push(t0.elapsed().as_secs_f64() * 1000.0);
        }
        times.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
        let avg = times.iter().sum::<f64>() / times.len() as f64;
        let p50 = times[times.len() / 2];
        let p95 = times[(times.len() * 95) / 100];
        let over180 = times.iter().filter(|&&t| t > 5.556).count();
        let grid = if engine.renderer.last_is_pixel {
            format!("{}x{}", engine.renderer.pix_w, engine.renderer.pix_h)
        } else {
            format!("{cols}x{rows}")
        };
        println!(
            "bench [{grid}] n={bench_iters} avg={avg:.2}ms p50={p50:.2}ms p95={p95:.2}ms fps={:.1} >5.56ms={over180}/{bench_iters}",
            1000.0 / avg
        );
        return;
    }

    if once {
        let mut engine = EyeEngine::new(cfg);
        let cm = engine.config.color_mode;
        engine.render_static_frame(cols, rows, view, 0.25);
        if plain_text {
            println!("{}", engine.export_text());
        } else {
            println!("{}", engine.export_ansi(cm));
        }
        return;
    }

    let engine = Arc::new(Mutex::new(EyeEngine::new(cfg)));
    if stdin_cmd {
        let eng_bg = Arc::clone(&engine);
        thread::spawn(move || {
            let stdin = io::stdin();
            for line in stdin.lock().lines().map_while(Result::ok) {
                if let Ok(mut e) = eng_bg.lock() {
                    let res = e.execute_command(&line);
                    if !res.ok {
                        eprintln!("[cmd] {}", res.message);
                    }
                }
            }
        });
    }

    let mut stdout = io::stdout().lock();
    let _ = write!(stdout, "\x1b[?25l\x1b[2J");
    let _ = stdout.flush();

    let frame_dur = Duration::from_secs_f32(1.0 / fps);
    let mut last = Instant::now();
    loop {
        let now = Instant::now();
        let dt = now.duration_since(last).as_secs_f32().min(0.05);
        last = now;
        let diff = {
            let mut e = engine.lock().unwrap();
            e.step(dt);
            e.shade(cols, rows, view);
            let cm = e.config.color_mode;
            e.renderer.to_diff_ansi(cm)
        };
        if write!(stdout, "{diff}").is_err() || stdout.flush().is_err() {
            break;
        }
        let spent = now.elapsed();
        if spent < frame_dur {
            thread::sleep(frame_dur - spent);
        }
    }
    let _ = writeln!(stdout, "\x1b[0m\x1b[?25h");
}
