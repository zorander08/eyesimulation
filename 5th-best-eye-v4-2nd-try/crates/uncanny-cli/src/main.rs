//! Native Rust terminal CLI for UNCANNY EYE v4 (replaces legacy `src/assets/eye.py`).
//!
//! Examples:
//!   uncanny-cli --anatomy feminine --emotion strongly-in-love --style pixel --once
//!   uncanny-cli --anatomy masculine --emotion rage --style ascii --color truecolor
//!   uncanny-cli --stdin-json < commands.jsonl
//!   uncanny-cli --benchmark
//!   uncanny-cli --anatomy feminine --emotion neutral --dump-ppm out.ppm --cols 320 --rows 90

use std::io::{self, BufRead, Write};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

use uncanny_core::{
    AnatomyId, CellFillMode, ColorModeId, EmotionId, EyeConfig, EyeController, EyeRenderer, IrisId,
    PixelSubMode, RenderModeId, RenderView, SkinId,
};

fn print_help() {
    println!(
        "UNCANNY EYE v4.0 — Native Rust Terminal CLI\n\n\
         USAGE:\n  uncanny-cli [OPTIONS]\n\n\
         OPTIONS:\n  \
           --anatomy <entity|masculine|feminine>   Anatomical model (default: feminine)\n  \
           --emotion <name>                        neutral, shock, love, strongly-in-love, rage, fear, focus, disgust, sadness, sleepy, hunt, dream\n  \
           --intensity <0..100>                    Emotion intensity (default: 90)\n  \
           --style <name>                          ascii, dense, punctuation, extended, alphanumeric, etching, custom, fullcolor-ascii, pixel\n  \
           --color <name>                          truecolor, ansi256, ansi16, mono, amber, cold-organic, biolum, thermal, sanguine, mycelium\n  \
           --fill <void|veil|solid>                ASCII cell background fill\n  \
           --iris <name>                           Iris palette\n  \
           --skin <name>                           Skin tone (porcelain-white .. stylized-noir)\n  \
           --cols <N>                              Terminal columns (default: 100)\n  \
           --rows <N>                              Terminal rows (default: 30)\n  \
           --fps <N>                               Target FPS in live mode (default: 30)\n  \
           --seed <N>                              Deterministic RNG seed (default: 1977)\n  \
           --once                                  Print a single steady frame and exit\n  \
           --stdin-json                            Read JSONL commands from stdin to drive the eye\n  \
           --dump-ppm <path>                       Render Pixel RGB frame to binary PPM (cols x rows*2) and exit\n  \
           --benchmark                             Run native CPU rendering benchmarks and exit\n  \
           --help                                  Show this help"
    );
}

type BenchCase = (
    &'static str,
    AnatomyId,
    RenderModeId,
    PixelSubMode,
    usize,
    usize,
    f32,
    f32,
);

fn run_benchmark() {
    let mut renderer = EyeRenderer::new();
    let cases: &[BenchCase] = &[
        (
            "Rust native masculine pixel 320x180",
            AnatomyId::Masculine,
            RenderModeId::Pixel,
            PixelSubMode::Halfblock,
            320,
            90,
            960.0,
            540.0,
        ),
        (
            "Rust native feminine  pixel 320x180",
            AnatomyId::Feminine,
            RenderModeId::Pixel,
            PixelSubMode::Halfblock,
            320,
            90,
            960.0,
            540.0,
        ),
        (
            "Rust native entity    ascii 160x45 ",
            AnatomyId::Entity,
            RenderModeId::Ascii,
            PixelSubMode::Halfblock,
            160,
            45,
            960.0,
            540.0,
        ),
        (
            "Rust native entity    pixel HD     ",
            AnatomyId::Entity,
            RenderModeId::Pixel,
            PixelSubMode::Hd,
            160,
            45,
            960.0,
            540.0,
        ),
        (
            "Rust native feminine  heart 320x180",
            AnatomyId::Feminine,
            RenderModeId::Pixel,
            PixelSubMode::Halfblock,
            320,
            90,
            960.0,
            540.0,
        ),
    ];
    for (idx, &(label, anatomy, mode, psub, cols, rows, w, h)) in cases.iter().enumerate() {
        let mut cfg = EyeConfig {
            anatomy,
            render_mode: mode,
            pixel_mode: psub,
            ..Default::default()
        };
        if idx == 4 {
            cfg.emotion = EmotionId::StronglyInLove;
        }
        let mut ctrl = EyeController::new(cfg.clone(), 1977);
        ctrl.set_anatomy(anatomy, Some(true));
        if idx == 4 {
            ctrl.set_emotion(EmotionId::StronglyInLove, Some(1.0));
        }
        ctrl.animation.snap_steady(&ctrl.config);
        let pose = ctrl.animation.snapshot_pose();
        let eff = ctrl.config.clone();
        let view = RenderView {
            w,
            h,
            cell_w: w / cols as f32,
            cell_h: h / rows as f32,
            zoom: 1.0,
        };
        for _ in 0..5 {
            renderer.shade(cols, rows, view, &pose, &eff);
        }
        let iters = 60usize;
        let t0 = Instant::now();
        for _ in 0..iters {
            renderer.shade(cols, rows, view, &pose, &eff);
        }
        let ms = t0.elapsed().as_secs_f64() * 1000.0 / iters as f64;
        let dims = if renderer.last_is_pixel {
            format!("{}x{}", renderer.pix_w, renderer.pix_h)
        } else {
            format!("{}x{}", renderer.cols, renderer.rows)
        };
        println!(
            "{label} [{dims}]: {ms:.2} ms/frame ({:.1} FPS)",
            1000.0 / ms
        );
    }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut anatomy = AnatomyId::Feminine;
    let mut emotion = EmotionId::Neutral;
    let mut intensity = 0.9f32;
    let mut style = RenderModeId::Ascii;
    let mut color = ColorModeId::Truecolor;
    let mut fill = CellFillMode::Veil;
    let mut iris_opt: Option<IrisId> = None;
    let mut skin_opt: Option<SkinId> = None;
    let mut cols: usize = 100;
    let mut rows: usize = 30;
    let mut fps: u64 = 30;
    let mut seed: u32 = 1977;
    let mut once = false;
    let mut stdin_json = false;
    let mut dump_ppm: Option<String> = None;

    let mut i = 0;
    while i < args.len() {
        let a = args[i].as_str();
        let next = |idx: &mut usize| -> String {
            *idx += 1;
            args.get(*idx).cloned().unwrap_or_default()
        };
        match a {
            "-h" | "--help" => {
                print_help();
                return;
            }
            "--benchmark" => {
                run_benchmark();
                return;
            }
            "--anatomy" => {
                if let Some(v) = AnatomyId::from_name(&next(&mut i)) {
                    anatomy = v;
                }
            }
            "--emotion" => {
                if let Some(v) = EmotionId::from_name(&next(&mut i)) {
                    emotion = v;
                }
            }
            "--intensity" => {
                if let Ok(v) = next(&mut i).parse::<f32>() {
                    intensity = if v > 1.0 { v / 100.0 } else { v };
                }
            }
            "--style" | "--render" => {
                if let Some(v) = RenderModeId::from_name(&next(&mut i)) {
                    style = v;
                }
            }
            "--color" => {
                if let Some(v) = ColorModeId::from_name(&next(&mut i)) {
                    color = v;
                }
            }
            "--fill" => {
                if let Some(v) = CellFillMode::from_name(&next(&mut i)) {
                    fill = v;
                }
            }
            "--iris" => iris_opt = IrisId::from_name(&next(&mut i)),
            "--skin" => skin_opt = SkinId::from_name(&next(&mut i)),
            "--cols" => {
                if let Ok(v) = next(&mut i).parse() {
                    cols = v;
                }
            }
            "--rows" => {
                if let Ok(v) = next(&mut i).parse() {
                    rows = v;
                }
            }
            "--fps" => {
                if let Ok(v) = next(&mut i).parse::<u64>() {
                    fps = v.clamp(1, 120);
                }
            }
            "--seed" => {
                if let Ok(v) = next(&mut i).parse() {
                    seed = v;
                }
            }
            "--once" => once = true,
            "--stdin-json" => stdin_json = true,
            "--dump-ppm" => dump_ppm = Some(next(&mut i)),
            _ => {}
        }
        i += 1;
    }

    let cfg = EyeConfig {
        render_mode: if dump_ppm.is_some() {
            RenderModeId::Pixel
        } else {
            style
        },
        pixel_mode: PixelSubMode::Halfblock,
        color_mode: color,
        cell_fill: fill,
        ..Default::default()
    };
    let mut ctrl = EyeController::new(cfg, seed);
    ctrl.set_anatomy(anatomy, Some(true));
    if let Some(ir) = iris_opt {
        ctrl.config.iris = ir;
    }
    if let Some(sk) = skin_opt {
        ctrl.config.skin = sk;
    }
    ctrl.set_emotion(emotion, Some(intensity));

    let mut renderer = EyeRenderer::new();
    let is_pix = ctrl.config.render_mode == RenderModeId::Pixel;
    let cell_w = 3.0f32;
    let cell_h = if is_pix { 6.0 } else { 5.0 };
    let view = RenderView {
        w: cols as f32 * cell_w,
        h: rows as f32 * cell_h,
        cell_w,
        cell_h,
        zoom: 1.0,
    };

    if let Some(path) = dump_ppm {
        ctrl.animation.snap_steady(&ctrl.config);
        let pose = ctrl.animation.snapshot_pose();
        renderer.shade(cols, rows, view, &pose, &ctrl.config);
        if let Err(e) = std::fs::write(&path, renderer.to_ppm()) {
            eprintln!("Failed to write {path}: {e}");
            std::process::exit(1);
        }
        return;
    }

    if once {
        ctrl.animation.snap_steady(&ctrl.config);
        let pose = ctrl.animation.snapshot_pose();
        renderer.shade(cols, rows, view, &pose, &ctrl.config);
        print!("{}", renderer.to_ansi(ctrl.config.color_mode));
        let _ = io::stdout().flush();
        return;
    }

    let (tx, rx) = mpsc::channel::<String>();
    if stdin_json {
        thread::spawn(move || {
            let stdin = io::stdin();
            for line in stdin.lock().lines().map_while(Result::ok) {
                if !line.trim().is_empty() && tx.send(line).is_err() {
                    break;
                }
            }
        });
    }

    let mut stdout = io::stdout().lock();
    let _ = write!(stdout, "\x1b[?25l\x1b[2J");
    let frame_dur = Duration::from_micros(1_000_000 / fps);
    let mut last = Instant::now();
    loop {
        while let Ok(line) = rx.try_recv() {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&line) {
                if let Some(cmd) = val.get("command").and_then(|v| v.as_str()) {
                    let _ = ctrl.execute_command(cmd);
                } else {
                    if let Some(a) = val
                        .get("anatomy")
                        .and_then(|v| v.as_str())
                        .and_then(AnatomyId::from_name)
                    {
                        ctrl.set_anatomy(a, None);
                    }
                    if let Some(e) = val
                        .get("emotion")
                        .and_then(|v| v.as_str())
                        .and_then(EmotionId::from_name)
                    {
                        let int = val
                            .get("intensity")
                            .and_then(|v| v.as_f64())
                            .map(|x| x as f32);
                        ctrl.set_emotion(e, int);
                    }
                    if val.get("blink").and_then(|v| v.as_bool()).unwrap_or(false) {
                        ctrl.animation.blink(1.0, 1.0);
                    }
                    if val.get("tear").and_then(|v| v.as_bool()).unwrap_or(false) {
                        ctrl.animation.trigger_tear(&ctrl.config);
                    }
                    if let (Some(y), Some(p)) = (
                        val.get("yaw").and_then(|v| v.as_f64()),
                        val.get("pitch").and_then(|v| v.as_f64()),
                    ) {
                        ctrl.animation
                            .behavior
                            .set_look_at(y as f32, p as f32, 3.0, false, None);
                    }
                }
            }
        }
        let now = Instant::now();
        let dt = (now - last).as_secs_f32().min(0.1);
        last = now;
        let pose = ctrl.step(dt);
        renderer.shade(cols, rows, view, &pose, &ctrl.config);
        let ansi = renderer.to_ansi(ctrl.config.color_mode);
        if write!(stdout, "\x1b[H{ansi}").is_err() || stdout.flush().is_err() {
            break;
        }
        let elapsed = now.elapsed();
        if elapsed < frame_dur {
            thread::sleep(frame_dur - elapsed);
        }
    }
    let _ = write!(stdout, "\x1b[?25h\x1b[0m");
}
