//! Native Rust terminal renderer & benchmark utility for UNCANNY EYE.
//! Replaces legacy `src/assets/eye.py` with full support for all 3 anatomies,
//! 12 emotions (incl. `strongly-in-love`), 9 render modes, 10 color modes,
//! extended skin tones, `--once`, `--stdin-json`, `--bench`, and `--dump-raw`.

use std::env;
use std::fs::File;
use std::io::{self, BufRead, Write};
use std::time::{Duration, Instant};

use uncanny_eye_core::types::{
    AnatomyId, CellFillMode, ColorModeId, EmotionId, IrisId, LashColorId, PixelSubMode,
    RenderModeId, RenderView, SkinId,
};
use uncanny_eye_core::UncannyEyeEngine;

fn parse_skin(s: &str) -> SkinId {
    match s.to_ascii_lowercase().as_str() {
        "porcelain-white" | "porcelain" | "white" => SkinId::PorcelainWhite,
        "very-fair" | "veryfair" => SkinId::VeryFair,
        "fair" | "ivory" => SkinId::Fair,
        "medium" | "warm-sand" | "sand" => SkinId::Medium,
        "olive" => SkinId::Olive,
        "dark" | "bronze" => SkinId::Dark,
        "very-dark" | "espresso" => SkinId::VeryDark,
        "deep-black" | "black" | "obsidian" => SkinId::DeepBlack,
        "moonlight" | "alabaster" => SkinId::Moonlight,
        _ => SkinId::Fair,
    }
}

fn parse_color(s: &str) -> ColorModeId {
    match s.to_ascii_lowercase().as_str() {
        "ansi256" | "256" => ColorModeId::Ansi256,
        "ansi16" | "16" => ColorModeId::Ansi16,
        "mono" | "monochrome" => ColorModeId::Mono,
        "amber" => ColorModeId::Amber,
        "cold" | "cold-organic" => ColorModeId::ColdOrganic,
        "biolum" => ColorModeId::Biolum,
        "thermal" => ColorModeId::Thermal,
        "sanguine" => ColorModeId::Sanguine,
        "mycelium" => ColorModeId::Mycelium,
        _ => ColorModeId::TrueColor,
    }
}

fn parse_iris(s: &str) -> IrisId {
    match s.to_ascii_lowercase().as_str() {
        "ochre" => IrisId::Ochre,
        "cephalopod" => IrisId::Cephalopod,
        "glaucous" => IrisId::Glaucous,
        "amber" => IrisId::Amber,
        "crimson" => IrisId::Crimson,
        "violet" => IrisId::Violet,
        "emerald" => IrisId::Emerald,
        "albino" => IrisId::Albino,
        "sapphire" => IrisId::Sapphire,
        "steel" => IrisId::Steel,
        "amethyst-rose" | "amethyst" => IrisId::AmethystRose,
        "honey" => IrisId::Honey,
        "celestial-jade" | "jade" => IrisId::CelestialJade,
        "obsidian-silver" | "silver" => IrisId::ObsidianSilver,
        "rose-quartz" | "rose" => IrisId::RoseQuartz,
        _ => IrisId::Steel,
    }
}

fn extract_json_str<'a>(line: &'a str, key: &str) -> Option<&'a str> {
    let needle = format!("\"{key}\"");
    let pos = line.find(&needle)?;
    let rest = &line[pos + needle.len()..];
    let colon = rest.find(':')?;
    let val = rest[colon + 1..].trim_start();
    if let Some(after) = val.strip_prefix('"') {
        let end = after.find('"')?;
        Some(&after[..end])
    } else {
        None
    }
}

fn extract_json_f32(line: &str, key: &str) -> Option<f32> {
    let needle = format!("\"{key}\"");
    let pos = line.find(&needle)?;
    let rest = &line[pos + needle.len()..];
    let colon = rest.find(':')?;
    let val = rest[colon + 1..].trim_start();
    let end = val
        .find(|c: char| !matches!(c, '0'..='9' | '-' | '+' | '.' | 'e' | 'E'))
        .unwrap_or(val.len());
    val[..end].parse::<f32>().ok()
}

fn print_help() {
    println!(
        "UNCANNY EYE 4.0 — Rust terminal renderer & benchmark utility\n\
         Usage: uncanny-eye-cli [OPTIONS]\n\
         \n\
         Options:\n\
           --anatomy <entity|masculine|feminine>\n\
           --emotion <neutral|shock|love|strongly-in-love|rage|fear|focus|disgust|sadness|sleepy|hunt|dream>\n\
           --intensity <0.0..1.0>\n\
           --style <ascii|dense|punctuation|extended|alphanumeric|etching|fullcolor-ascii|pixel>\n\
           --color <truecolor|ansi256|ansi16|mono|amber|cold-organic|biolum|thermal|sanguine|mycelium>\n\
           --fill <void|veil|solid>\n\
           --skin <porcelain-white|very-fair|fair|medium|olive|dark|very-dark|deep-black|moonlight>\n\
           --iris <steel|sapphire|amethyst-rose|ochre|amber|crimson|emerald|...>\n\
           --lash <obsidian|espresso|ash|indigo|auburn|frost>\n\
           --brow <0|1>\n\
           --width <N>   --height <N>   --zoom <F>\n\
           --once        Print one static ANSI frame and exit\n\
           --text        Print plain text instead of ANSI escapes\n\
           --stdin-json  Read JSON control lines from stdin and output ANSI frames\n\
           --bench       Run rendering & simulation micro-benchmarks\n\
           --dump-raw <path>  Write raw RGBA bytes (with --width x --height) for PNG conversion\n\
           -h, --help    Show this help"
    );
}

fn run_bench() {
    let mut eng = UncannyEyeEngine::new(42);
    eng.set_anatomy(AnatomyId::Feminine);
    eng.set_emotion(EmotionId::StronglyInLove, Some(1.0), true);

    // Warmup
    let view_pix = RenderView {
        width: 480.0,
        height: 270.0,
        cell_w: 1.0,
        cell_h: 1.0,
        zoom: 1.0,
    };
    for _ in 0..5 {
        eng.step(1.0 / 60.0);
        eng.render_pixel(480, 270, view_pix);
    }

    let iters = 60;
    let t0 = Instant::now();
    for _ in 0..iters {
        eng.step(1.0 / 60.0);
        eng.render_pixel(480, 270, view_pix);
    }
    let dt_pix = t0.elapsed().as_secs_f64() * 1000.0 / iters as f64;

    eng.set_anatomy(AnatomyId::Masculine);
    eng.set_emotion(EmotionId::Rage, Some(1.0), true);
    let view_ascii = RenderView {
        width: 1120.0,
        height: 640.0,
        cell_w: 8.0,
        cell_h: 16.0,
        zoom: 1.0,
    };
    let t1 = Instant::now();
    for _ in 0..iters {
        eng.step(1.0 / 60.0);
        eng.render_ascii(140, 40, view_ascii);
    }
    let dt_ascii = t1.elapsed().as_secs_f64() * 1000.0 / iters as f64;

    let t2 = Instant::now();
    for _ in 0..1000 {
        eng.step(1.0 / 60.0);
    }
    let dt_step = t2.elapsed().as_secs_f64() * 1000.0 / 1000.0;

    println!("UNCANNY EYE 4.0 (Rust native release benchmark)");
    println!("  Simulation step():             {dt_step:.4} ms/frame");
    println!(
        "  ASCII 140x40 (Masculine/Rage): {dt_ascii:.3} ms/frame ({:.1} FPS)",
        1000.0 / dt_ascii
    );
    println!(
        "  Pixel 480x270 AA (Fem/Heart):  {dt_pix:.3} ms/frame ({:.1} FPS)",
        1000.0 / dt_pix
    );
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let mut eng = UncannyEyeEngine::new(2026);
    let mut width: usize = 120;
    let mut height: usize = 36;
    let mut zoom: f32 = 1.05;
    let mut once = false;
    let mut plain = false;
    let mut stdin_json = false;
    let mut dump_raw: Option<String> = None;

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
            "--bench" => {
                run_bench();
                return;
            }
            "--anatomy" => {
                let v = next(&mut i).to_ascii_lowercase();
                let id = match v.as_str() {
                    "entity" => AnatomyId::Entity,
                    "feminine" | "fem" => AnatomyId::Feminine,
                    _ => AnatomyId::Masculine,
                };
                eng.set_anatomy(id);
                if id == AnatomyId::Entity {
                    eng.config.iris = IrisId::Ochre;
                } else if id == AnatomyId::Feminine {
                    eng.config.iris = IrisId::Sapphire;
                    eng.config.skin.preset = SkinId::VeryFair;
                }
            }
            "--emotion" => {
                if let Some(em) = EmotionId::from_name(&next(&mut i)) {
                    eng.config.emotion = em;
                }
            }
            "--intensity" => {
                if let Ok(v) = next(&mut i).parse::<f32>() {
                    eng.config.intensity = v.clamp(0.0, 1.0);
                }
            }
            "--style" => {
                if let Some(m) = RenderModeId::from_name(&next(&mut i)) {
                    eng.config.render_mode = m;
                }
            }
            "--color" => eng.config.color_mode = parse_color(&next(&mut i)),
            "--fill" => {
                eng.config.cell_fill = match next(&mut i).to_ascii_lowercase().as_str() {
                    "void" => CellFillMode::Void,
                    "solid" => CellFillMode::Solid,
                    _ => CellFillMode::Veil,
                };
            }
            "--skin" => eng.config.skin.preset = parse_skin(&next(&mut i)),
            "--iris" => eng.config.iris = parse_iris(&next(&mut i)),
            "--lash" => {
                eng.config.lash_color = match next(&mut i).to_ascii_lowercase().as_str() {
                    "espresso" => LashColorId::Espresso,
                    "ash" => LashColorId::Ash,
                    "indigo" => LashColorId::Indigo,
                    "auburn" => LashColorId::Auburn,
                    "frost" => LashColorId::Frost,
                    _ => LashColorId::Obsidian,
                };
            }
            "--brow" => {
                let on = next(&mut i) == "1";
                eng.config.anatomy_params[2].brow_visible = on;
            }
            "--width" => {
                if let Ok(v) = next(&mut i).parse::<usize>() {
                    width = v.clamp(24, 1600);
                }
            }
            "--height" => {
                if let Ok(v) = next(&mut i).parse::<usize>() {
                    height = v.clamp(12, 1200);
                }
            }
            "--zoom" => {
                if let Ok(v) = next(&mut i).parse::<f32>() {
                    zoom = v.clamp(0.5, 2.2);
                }
            }
            "--once" => once = true,
            "--text" => plain = true,
            "--stdin-json" => stdin_json = true,
            "--dump-raw" => dump_raw = Some(next(&mut i)),
            _ => {}
        }
        i += 1;
    }

    if let Some(path) = dump_raw {
        eng.config.pixel_mode = PixelSubMode::Hd;
        eng.config.pixel_smoothing = true;
        eng.config.render_mode = RenderModeId::Pixel;
        eng.render_static_pixel(width, height, zoom, None);
        let mut f = File::create(&path).expect("failed to create raw output file");
        f.write_all(&eng.renderer.rgba)
            .expect("failed to write RGBA bytes");
        return;
    }

    let stdout = io::stdout();
    let mut out = stdout.lock();

    if stdin_json {
        let stdin = io::stdin();
        for line in stdin.lock().lines().map_while(Result::ok) {
            if let Some(em) = extract_json_str(&line, "emotion").and_then(EmotionId::from_name) {
                let inten = extract_json_f32(&line, "intensity");
                eng.set_emotion(em, inten, false);
            }
            if let Some(an) = extract_json_str(&line, "anatomy") {
                match an {
                    "entity" => eng.set_anatomy(AnatomyId::Entity),
                    "masculine" => eng.set_anatomy(AnatomyId::Masculine),
                    "feminine" => eng.set_anatomy(AnatomyId::Feminine),
                    _ => {}
                }
            }
            if let (Some(y), Some(p)) = (
                extract_json_f32(&line, "yaw"),
                extract_json_f32(&line, "pitch"),
            ) {
                eng.look_at(y, p, 2.5, false);
            }
            eng.step(0.05);
            if eng.config.render_mode == RenderModeId::Pixel {
                eng.render_static_pixel(width, height * 2, zoom, None);
            } else {
                let view = RenderView {
                    width: width as f32 * 8.0,
                    height: height as f32 * 16.0,
                    cell_w: 8.0,
                    cell_h: 16.0,
                    zoom,
                };
                eng.render_ascii(width, height, view);
            }
            let frame = if plain {
                eng.export_text()
            } else {
                eng.export_ansi(eng.config.color_mode)
            };
            let _ = write!(out, "\x1b[H{frame}");
            let _ = out.flush();
        }
        return;
    }

    if once {
        if eng.config.render_mode == RenderModeId::Pixel {
            eng.render_static_pixel(width, height * 2, zoom, None);
        } else {
            eng.render_static_ascii(width, height, 8.0, 16.0, zoom, None);
        }
        let frame = if plain {
            eng.export_text()
        } else {
            eng.export_ansi(eng.config.color_mode)
        };
        let _ = out.write_all(frame.as_bytes());
        return;
    }

    // Live terminal loop (24 FPS)
    let _ = write!(out, "\x1b[?25l\x1b[2J");
    eng.set_emotion(eng.config.emotion, Some(eng.config.intensity), false);
    for _ in 0..300 {
        let t0 = Instant::now();
        eng.step(1.0 / 24.0);
        if eng.config.render_mode == RenderModeId::Pixel {
            let view = RenderView {
                width: width as f32,
                height: (height * 2) as f32,
                cell_w: 1.0,
                cell_h: 1.0,
                zoom,
            };
            eng.render_pixel(width, height * 2, view);
        } else {
            let view = RenderView {
                width: width as f32 * 8.0,
                height: height as f32 * 16.0,
                cell_w: 8.0,
                cell_h: 16.0,
                zoom,
            };
            eng.render_ascii(width, height, view);
        }
        let frame = if plain {
            eng.export_text()
        } else {
            eng.export_ansi(eng.config.color_mode)
        };
        let _ = write!(out, "\x1b[H{frame}");
        let _ = out.flush();
        let elapsed = t0.elapsed();
        if elapsed < Duration::from_millis(41) {
            std::thread::sleep(Duration::from_millis(41) - elapsed);
        }
    }
    let _ = write!(out, "\x1b[?25h\x1b[0m");
}
