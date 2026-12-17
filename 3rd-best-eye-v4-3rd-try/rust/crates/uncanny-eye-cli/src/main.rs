//! UNCANNY EYE CLI — terminal renderer for the same Rust engine that powers the browser build.
//!
//! Three deterministic modes (`--once`, `--bench N`, `--dump-raw FILE`) plus a live
//! diff-ANSI animation loop. `--stdin-json` accepts real JSON (JSONL, a JSON array, or
//! whitespace-separated objects), not shell-like command lines.

use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::io::{self, BufRead, Read, Write};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use uncanny_eye_core::palettes::{find_iris, find_organism, find_skin, IRISES, ORGANISMS, SKINS};
use uncanny_eye_core::{
    AnatomyId, BehaviorModeId, CellFillMode, ColorModeId, EmotionId, EyeConfig, EyeEngine,
    RenderModeId, RenderView,
};

const VERSION: &str = env!("CARGO_PKG_VERSION");
const FPS_MIN: f32 = 1.0;
const FPS_MAX: f32 = 1000.0;
const COLS_MIN: usize = 20;
const COLS_MAX: usize = 400;
const ROWS_MIN: usize = 8;
const ROWS_MAX: usize = 200;

const HELP: &str = "\
UNCANNY EYE — offline Rust terminal renderer

USAGE
  uncanny-eye [OPTIONS]

RENDER OPTIONS
  --anatomy <entity|masculine|feminine>   Anatomical profile (default: feminine)
  --emotion <name>                        neutral|shock|love|strongly-in-love|rage|fear|focus|
                                          disgust|sadness|sleepy|hunt|dream (default: neutral)
  --intensity <0..1>                      Emotion intensity (default: 0.9)
  --style <mode>                          ascii|dense|punctuation|extended|alphanumeric|
                                          etching|custom|fullcolor-ascii|pixel (default: ascii)
  --color <mode>                          truecolor|ansi256|ansi16|mono|amber|cold-organic|
                                          biolum|thermal|sanguine|mycelium (default: truecolor)
  --fill <void|veil|solid>                ASCII cell background fill (default: veil)
  --iris <id>                             Iris palette id (see --list)
  --skin <id>                             Skin palette id
  --organism <id>                         Entity organism palette id
  --cols <n>                              Terminal columns, 20..400 (default: 100)
  --rows <n>                              Terminal rows, 8..200 (default: 34)
  --seed <n>                              Deterministic RNG seed (default: 1977)
  --fps <n>                               Live loop target, 1..1000 (default: 24; no 60 FPS cap)

MODES
  --once                                  Apply stdin commands (if any), render one frame, exit
  --bench [N]                             Render N frames (default 60) and print timing percentiles
  --dump-raw <path>                       Write 8-byte LE header (w,h) + RGBA8 pixel buffer
  --stdin-json                            Read JSON commands while animating; with --once apply
                                          all commands first. JSONL and JSON arrays are accepted.
  --stdin-cmd                             Read plain line commands while animating (`emotion rage`)
  --list                                  List palettes, emotions, styles and colors
  -V, --version                           Print version
  -h, --help                              Show this help

STDIN JSON
  Each object is a flat map. Supported keys:
    anatomy, emotion, intensity, style|render, color, fill, iris, skin, organism, seed,
    cols, rows, fps, zoom, density, behavior, paused, blink, double, startle, poke, tear,
    reboot, reset, quit, command (a normal console command string).
  Boolean actions accept true/false; `blink`, `startle` and `intensity` also accept numbers.
  Example: {\"anatomy\":\"feminine\",\"emotion\":\"rage\",\"intensity\":0.95}
           {\"style\":\"pixel\",\"color\":\"truecolor\"}
           {\"command\":\"heart size 0.64\"}

EXAMPLES
  uncanny-eye --anatomy entity --style pixel --once
  uncanny-eye --bench 200 --style pixel --cols 120 --rows 40
  uncanny-eye --dump-raw frame.rgba --style pixel --cols 160 --rows 72
  printf '%s\\n' '{\"emotion\":\"strongly-in-love\"}' | uncanny-eye --stdin-json --once
  uncanny-eye --stdin-json --fps 120 < commands.jsonl
";

#[derive(Clone, Debug)]
struct Cli {
    cfg: EyeConfig,
    cols: usize,
    rows: usize,
    fps: f32,
    once: bool,
    bench: Option<usize>,
    dump_raw: Option<String>,
    stdin_json: bool,
    stdin_cmd: bool,
    custom_iris: bool,
    custom_skin: bool,
}

impl Cli {
    fn new() -> Self {
        let cols = env::var("COLUMNS")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(100)
            .clamp(COLS_MIN, COLS_MAX);
        let rows = env::var("LINES")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(34)
            .clamp(ROWS_MIN, ROWS_MAX);
        Self {
            cfg: EyeConfig::default(),
            cols,
            rows,
            fps: 24.0,
            once: false,
            bench: None,
            dump_raw: None,
            stdin_json: false,
            stdin_cmd: false,
            custom_iris: false,
            custom_skin: false,
        }
    }
}

enum ParseAction {
    Run(Cli),
    Help,
    List,
    Version,
}

fn take_value(args: &[String], i: &mut usize, name: &str) -> Result<String, String> {
    *i += 1;
    args.get(*i)
        .cloned()
        .ok_or_else(|| format!("{name} requires a value"))
}

fn parse_usize(value: &str, name: &str) -> Result<usize, String> {
    value
        .parse::<usize>()
        .map_err(|_| format!("{name}: expected a non-negative integer, got `{value}`"))
}

fn parse_f32(value: &str, name: &str) -> Result<f32, String> {
    let v = value
        .parse::<f32>()
        .map_err(|_| format!("{name}: expected a number, got `{value}`"))?;
    if v.is_finite() {
        Ok(v)
    } else {
        Err(format!("{name}: expected a finite number"))
    }
}

fn parse_args(args: &[String]) -> Result<ParseAction, String> {
    let mut cli = Cli::new();
    let mut i = 0usize;
    while i < args.len() {
        match args[i].as_str() {
            "-h" | "--help" => return Ok(ParseAction::Help),
            "-V" | "--version" => return Ok(ParseAction::Version),
            "--list" => return Ok(ParseAction::List),
            "--anatomy" => {
                let v = take_value(args, &mut i, "--anatomy")?;
                cli.cfg.anatomy = AnatomyId::from_str_name(&v)
                    .ok_or_else(|| format!("--anatomy: unknown profile `{v}`"))?;
            }
            "--emotion" => {
                let v = take_value(args, &mut i, "--emotion")?;
                cli.cfg.emotion = EmotionId::from_str_name(&v)
                    .ok_or_else(|| format!("--emotion: unknown emotion `{v}`"))?;
            }
            "--intensity" => {
                let v = parse_f32(&take_value(args, &mut i, "--intensity")?, "--intensity")?;
                cli.cfg.intensity = v;
            }
            "--style" | "--render" => {
                let v = take_value(args, &mut i, "--style")?;
                cli.cfg.render_mode = RenderModeId::from_str_name(&v)
                    .ok_or_else(|| format!("--style: unknown mode `{v}`"))?;
            }
            "--color" => {
                let v = take_value(args, &mut i, "--color")?;
                cli.cfg.color_mode = ColorModeId::from_str_name(&v)
                    .ok_or_else(|| format!("--color: unknown mode `{v}`"))?;
            }
            "--fill" => {
                let v = take_value(args, &mut i, "--fill")?;
                cli.cfg.cell_fill = CellFillMode::from_str_name(&v)
                    .ok_or_else(|| format!("--fill: unknown fill `{v}`"))?;
            }
            "--iris" => {
                let v = take_value(args, &mut i, "--iris")?;
                cli.cfg.iris =
                    find_iris(&v).ok_or_else(|| format!("--iris: unknown palette `{v}`"))?;
                cli.custom_iris = true;
            }
            "--skin" => {
                let v = take_value(args, &mut i, "--skin")?;
                cli.cfg.skin =
                    find_skin(&v).ok_or_else(|| format!("--skin: unknown palette `{v}`"))?;
                cli.custom_skin = true;
            }
            "--organism" => {
                let v = take_value(args, &mut i, "--organism")?;
                cli.cfg.organism = find_organism(&v)
                    .ok_or_else(|| format!("--organism: unknown palette `{v}`"))?;
            }
            "--cols" => {
                let v = parse_usize(&take_value(args, &mut i, "--cols")?, "--cols")?;
                cli.cols = v.clamp(COLS_MIN, COLS_MAX);
            }
            "--rows" => {
                let v = parse_usize(&take_value(args, &mut i, "--rows")?, "--rows")?;
                cli.rows = v.clamp(ROWS_MIN, ROWS_MAX);
            }
            "--fps" => {
                let v = parse_f32(&take_value(args, &mut i, "--fps")?, "--fps")?;
                cli.fps = v.clamp(FPS_MIN, FPS_MAX);
            }
            "--seed" => {
                let v = parse_usize(&take_value(args, &mut i, "--seed")?, "--seed")?;
                cli.cfg.seed = u32::try_from(v).map_err(|_| "--seed: expected u32".to_string())?;
            }
            "--once" => cli.once = true,
            "--stdin-json" => cli.stdin_json = true,
            "--stdin-cmd" => cli.stdin_cmd = true,
            "--bench" => {
                let mut n = 60usize;
                if let Some(next) = args.get(i + 1) {
                    if let Ok(v) = next.parse::<usize>() {
                        n = v;
                        i += 1;
                    }
                }
                if n == 0 {
                    return Err("--bench: frame count must be at least 1".to_string());
                }
                cli.bench = Some(n);
            }
            "--dump-raw" => {
                cli.dump_raw = Some(take_value(args, &mut i, "--dump-raw")?);
            }
            other => return Err(format!("unknown argument `{other}`")),
        }
        i += 1;
    }

    if cli.stdin_json && cli.stdin_cmd {
        return Err("use either --stdin-json or --stdin-cmd, not both".to_string());
    }
    // `--stdin-json --once` is a documented deterministic combination: stdin is applied
    // first, then exactly one frame is rendered.
    if !cli.custom_iris {
        cli.cfg.iris = cli.cfg.profile_iris[cli.cfg.anatomy as usize];
    }
    if !cli.custom_skin && cli.cfg.anatomy.is_human() {
        cli.cfg.skin = cli.cfg.profile_skin[cli.cfg.anatomy as usize];
    }
    cli.cfg.sanitize();
    cli.fps = cli.fps.clamp(FPS_MIN, FPS_MAX);
    Ok(ParseAction::Run(cli))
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

fn cell_size(render_mode: RenderModeId) -> (f32, f32) {
    let w = 4.0f32;
    let h = if render_mode.is_pixel() { 8.0 } else { 7.2 };
    (w, h)
}

fn view_for(cols: usize, rows: usize, render_mode: RenderModeId) -> RenderView {
    let (cell_w, cell_h) = cell_size(render_mode);
    RenderView {
        w: cols as f32 * cell_w,
        h: rows as f32 * cell_h,
        cell_w,
        cell_h,
        zoom: 1.0,
    }
}

struct Session {
    engine: EyeEngine,
    cols: usize,
    rows: usize,
    fps: f32,
    quit: bool,
}

impl Session {
    fn new(cfg: EyeConfig, cols: usize, rows: usize, fps: f32) -> Self {
        Self {
            engine: EyeEngine::new(cfg),
            cols: cols.clamp(COLS_MIN, COLS_MAX),
            rows: rows.clamp(ROWS_MIN, ROWS_MAX),
            fps: fps.clamp(FPS_MIN, FPS_MAX),
            quit: false,
        }
    }

    fn view(&self) -> RenderView {
        view_for(self.cols, self.rows, self.engine.config.render_mode)
    }

    fn apply_json(&mut self, obj: &JsonObject) -> Vec<String> {
        apply_json(self, obj)
    }
}

// ---------------------------------------------------------------------------------------------
// Minimal dependency-free flat JSON reader (strings, numbers, booleans, null)
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq)]
enum JsonValue {
    Str(String),
    Num(f64),
    Bool(bool),
    Null,
}

type JsonObject = BTreeMap<String, JsonValue>;

fn parse_json_objects(input: &str) -> Vec<Result<JsonObject, String>> {
    let chars: Vec<char> = input.chars().collect();
    let mut out = Vec::new();
    let mut i = 0usize;
    while i < chars.len() {
        let c = chars[i];
        if c.is_whitespace() || c == '[' || c == ']' || c == ',' || c == '\u{feff}' {
            i += 1;
            continue;
        }
        if c != '{' {
            out.push(Err(format!(
                "JSON: expected `{{` at character {i}, found `{c}`"
            )));
            break;
        }
        match parse_object(&chars, &mut i) {
            Ok(obj) => out.push(Ok(obj)),
            Err(err) => {
                out.push(Err(err));
                break;
            }
        }
    }
    out
}

fn skip_ws(chars: &[char], i: &mut usize) {
    while *i < chars.len() && chars[*i].is_whitespace() {
        *i += 1;
    }
}

fn parse_object(chars: &[char], i: &mut usize) -> Result<JsonObject, String> {
    let mut obj = BTreeMap::new();
    if chars.get(*i) != Some(&'{') {
        return Err("JSON: object expected".to_string());
    }
    *i += 1;
    skip_ws(chars, i);
    if chars.get(*i) == Some(&'}') {
        *i += 1;
        return Ok(obj);
    }
    loop {
        skip_ws(chars, i);
        let key = match parse_string(chars, i) {
            Ok(s) => s,
            Err(e) => return Err(format!("{e} (object key)")),
        };
        skip_ws(chars, i);
        if chars.get(*i) != Some(&':') {
            return Err(format!(
                "JSON: expected `:` after key `{key}` at character {}",
                *i
            ));
        }
        *i += 1;
        skip_ws(chars, i);
        let value = parse_value(chars, i)?;
        obj.insert(key, value);
        skip_ws(chars, i);
        match chars.get(*i) {
            Some(',') => {
                *i += 1;
            }
            Some('}') => {
                *i += 1;
                break;
            }
            Some(c) => return Err(format!("JSON: expected `,` or `}}`, found `{c}`")),
            None => return Err("JSON: unterminated object".to_string()),
        }
    }
    Ok(obj)
}

fn parse_value(chars: &[char], i: &mut usize) -> Result<JsonValue, String> {
    let Some(c) = chars.get(*i).copied() else {
        return Err("JSON: unexpected end of input".to_string());
    };
    match c {
        '"' => parse_string(chars, i).map(JsonValue::Str),
        't' => {
            expect_literal(chars, i, "true")?;
            Ok(JsonValue::Bool(true))
        }
        'f' => {
            expect_literal(chars, i, "false")?;
            Ok(JsonValue::Bool(false))
        }
        'n' => {
            expect_literal(chars, i, "null")?;
            Ok(JsonValue::Null)
        }
        '-' | '0'..='9' => parse_number(chars, i).map(JsonValue::Num),
        '{' | '[' => Err(
            "JSON: nested objects/arrays are not supported in command objects; use a flat object"
                .to_string(),
        ),
        other => Err(format!("JSON: unexpected character `{other}`")),
    }
}

fn expect_literal(chars: &[char], i: &mut usize, literal: &str) -> Result<(), String> {
    for expected in literal.chars() {
        if chars.get(*i) != Some(&expected) {
            return Err(format!("JSON: expected `{literal}`"));
        }
        *i += 1;
    }
    Ok(())
}

fn parse_string(chars: &[char], i: &mut usize) -> Result<String, String> {
    if chars.get(*i) != Some(&'"') {
        return Err("JSON: string expected".to_string());
    }
    *i += 1;
    let mut out = String::new();
    loop {
        let Some(c) = chars.get(*i).copied() else {
            return Err("JSON: unterminated string".to_string());
        };
        *i += 1;
        match c {
            '"' => return Ok(out),
            '\\' => {
                let Some(esc) = chars.get(*i).copied() else {
                    return Err("JSON: unterminated escape sequence".to_string());
                };
                *i += 1;
                match esc {
                    '"' => out.push('"'),
                    '\\' => out.push('\\'),
                    '/' => out.push('/'),
                    'b' => out.push('\u{0008}'),
                    'f' => out.push('\u{000c}'),
                    'n' => out.push('\n'),
                    'r' => out.push('\r'),
                    't' => out.push('\t'),
                    'u' => {
                        let hi = parse_hex4(chars, i)?;
                        let code = if (0xd800..=0xdbff).contains(&hi) {
                            if chars.get(*i) != Some(&'\\') || chars.get(*i + 1) != Some(&'u') {
                                return Err(
                                    "JSON: high surrogate must be followed by \\uXXXX".to_string()
                                );
                            }
                            *i += 2;
                            let lo = parse_hex4(chars, i)?;
                            if !(0xdc00..=0xdfff).contains(&lo) {
                                return Err("JSON: invalid low surrogate".to_string());
                            }
                            0x10000 + (((hi - 0xd800) as u32) << 10) + (lo - 0xdc00) as u32
                        } else if (0xdc00..=0xdfff).contains(&hi) {
                            return Err("JSON: unexpected low surrogate".to_string());
                        } else {
                            hi as u32
                        };
                        out.push(
                            char::from_u32(code)
                                .ok_or_else(|| "JSON: invalid code point".to_string())?,
                        );
                    }
                    other => return Err(format!("JSON: invalid escape `\\{other}`")),
                }
            }
            c if c < '\u{20}' => {
                return Err("JSON: unescaped control character in string".to_string())
            }
            other => out.push(other),
        }
    }
}

fn parse_hex4(chars: &[char], i: &mut usize) -> Result<u16, String> {
    let mut value = 0u16;
    for _ in 0..4 {
        let Some(c) = chars.get(*i).copied() else {
            return Err("JSON: truncated \\u escape".to_string());
        };
        let digit = c
            .to_digit(16)
            .ok_or_else(|| "JSON: invalid \\u escape".to_string())?;
        value = (value << 4) | digit as u16;
        *i += 1;
    }
    Ok(value)
}

fn parse_number(chars: &[char], i: &mut usize) -> Result<f64, String> {
    let start = *i;
    while let Some(c) = chars.get(*i) {
        if c.is_ascii_digit() || matches!(c, '-' | '+' | '.' | 'e' | 'E') {
            *i += 1;
        } else {
            break;
        }
    }
    let raw: String = chars[start..*i].iter().collect();
    let value = raw
        .parse::<f64>()
        .map_err(|_| format!("JSON: invalid number `{raw}`"))?;
    if value.is_finite() {
        Ok(value)
    } else {
        Err(format!("JSON: non-finite number `{raw}`"))
    }
}

// ---------------------------------------------------------------------------------------------
// JSON command application
// ---------------------------------------------------------------------------------------------

fn norm_key(key: &str) -> String {
    key.chars()
        .filter(|c| *c != '_' && *c != '-' && *c != ' ')
        .flat_map(|c| c.to_lowercase())
        .collect()
}

fn field<'a>(obj: &'a JsonObject, keys: &[&str]) -> Option<(&'a str, &'a JsonValue)> {
    obj.iter()
        .find(|(k, _)| keys.contains(&norm_key(k).as_str()))
        .map(|(k, v)| (k.as_str(), v))
}

fn as_string(v: &JsonValue, key: &str) -> Result<String, String> {
    match v {
        JsonValue::Str(s) => Ok(s.clone()),
        _ => Err(format!("`{key}` must be a string")),
    }
}

fn as_f32(v: &JsonValue, key: &str) -> Result<f32, String> {
    match v {
        JsonValue::Num(n) => Ok(*n as f32),
        _ => Err(format!("`{key}` must be a number")),
    }
}

fn as_bool(v: &JsonValue, key: &str) -> Result<bool, String> {
    match v {
        JsonValue::Bool(b) => Ok(*b),
        _ => Err(format!("`{key}` must be a boolean")),
    }
}

fn apply_json(session: &mut Session, obj: &JsonObject) -> Vec<String> {
    let mut warnings = Vec::new();
    let mut warn = |msg: String| warnings.push(msg);

    // A free-form console command may be combined with structured fields.
    if let Some((k, v)) = field(obj, &["command", "cmd"]) {
        match as_string(v, k) {
            Ok(cmd) => {
                let res = session.engine.execute_command(&cmd);
                if !res.ok {
                    warn(format!("command failed: {}", res.message));
                }
            }
            Err(e) => warn(e),
        }
    }

    if let Some((k, v)) = field(obj, &["anatomy", "model", "profile"]) {
        match as_string(v, k)
            .ok()
            .and_then(|s| AnatomyId::from_str_name(&s).map(|a| (s, a)))
        {
            Some((_, anatomy)) => {
                session.engine.set_anatomy(anatomy, false);
                session.engine.config.anatomy = anatomy;
            }
            None => warn(format!("`{k}`: unknown anatomy")),
        }
    }

    let mut intensity: Option<f32> = None;
    if let Some((k, v)) = field(obj, &["intensity"]) {
        match as_f32(v, k) {
            Ok(n) => intensity = Some(n.clamp(0.0, 1.0)),
            Err(e) => warn(e),
        }
    }
    let mut emotion = None;
    if let Some((k, v)) = field(obj, &["emotion", "mood"]) {
        match as_string(v, k)
            .ok()
            .and_then(|s| EmotionId::from_str_name(&s).map(|e| (s, e)))
        {
            Some((_, e)) => emotion = Some(e),
            None => warn(format!("`{k}`: unknown emotion")),
        }
    }
    if let Some(e) = emotion {
        session.engine.set_emotion(
            e,
            Some(intensity.unwrap_or(session.engine.config.intensity)),
        );
    } else if let Some(n) = intensity {
        let current = session.engine.config.emotion;
        session.engine.set_emotion(current, Some(n));
    }

    if let Some((k, v)) = field(obj, &["style", "render", "rendermode", "mode"]) {
        match as_string(v, k)
            .ok()
            .and_then(|s| RenderModeId::from_str_name(&s).map(|m| (s, m)))
        {
            Some((_, mode)) => session.engine.config.render_mode = mode,
            None => warn(format!("`{k}`: unknown render style")),
        }
    }
    if let Some((k, v)) = field(obj, &["color", "colormode", "palette"]) {
        let name = as_string(v, k).unwrap_or_default();
        if let Some(mode) = ColorModeId::from_str_name(&name) {
            session.engine.config.color_mode = mode;
        } else if k == "palette" {
            if let Some(idx) = find_iris(&name) {
                session.engine.config.iris = idx;
            } else if let Some(idx) = find_skin(&name) {
                session.engine.config.skin = idx;
            } else {
                warn(format!("`{k}`: unknown color mode or palette `{name}`"));
            }
        } else {
            warn(format!("`{k}`: unknown color mode"));
        }
    }
    if let Some((k, v)) = field(obj, &["fill", "cellfill"]) {
        match as_string(v, k)
            .ok()
            .and_then(|s| CellFillMode::from_str_name(&s).map(|m| (s, m)))
        {
            Some((_, mode)) => session.engine.config.cell_fill = mode,
            None => warn(format!("`{k}`: unknown fill")),
        }
    }
    if let Some((k, v)) = field(obj, &["iris"]) {
        match as_string(v, k) {
            Ok(name) => match find_iris(&name) {
                Some(idx) => session.engine.config.iris = idx,
                None => warn(format!("`{k}`: unknown iris `{name}`")),
            },
            Err(e) => warn(e),
        }
    }
    if let Some((k, v)) = field(obj, &["skin"]) {
        match as_string(v, k) {
            Ok(name) => match find_skin(&name) {
                Some(idx) => session.engine.config.skin = idx,
                None => warn(format!("`{k}`: unknown skin `{name}`")),
            },
            Err(e) => warn(e),
        }
    }
    if let Some((k, v)) = field(obj, &["organism"]) {
        match as_string(v, k) {
            Ok(name) => match find_organism(&name) {
                Some(idx) => session.engine.config.organism = idx,
                None => warn(format!("`{k}`: unknown organism `{name}`")),
            },
            Err(e) => warn(e),
        }
    }
    if let Some((k, v)) = field(obj, &["seed"]) {
        match as_f32(v, k) {
            Ok(n) if n.is_finite() && n >= 0.0 => {
                let seed = n as u32;
                session.engine.reseed(seed);
                session.engine.config.seed = seed;
            }
            Ok(_) => warn(format!("`{k}`: expected a non-negative number")),
            Err(e) => warn(e),
        }
    }
    for (key, target) in [("zoom", 0), ("density", 1)] {
        if let Some((k, v)) = field(obj, &[key]) {
            match as_f32(v, k) {
                Ok(n) if n.is_finite() => {
                    if target == 0 {
                        session.engine.config.zoom = n;
                    } else {
                        session.engine.config.density = n;
                    }
                }
                _ => warn(format!("`{key}` must be a number")),
            }
        }
    }
    if let Some((k, v)) = field(obj, &["behavior"]) {
        match as_string(v, k)
            .ok()
            .and_then(|s| BehaviorModeId::from_str_name(&s).map(|b| (s, b)))
        {
            Some((_, b)) => session.engine.set_behavior(b),
            None => warn(format!("`{k}`: unknown behavior")),
        }
    }
    if let Some((k, v)) = field(obj, &["cols"]) {
        match as_f32(v, k) {
            Ok(n) if n.is_finite() => {
                session.cols = (n.max(0.0) as usize).clamp(COLS_MIN, COLS_MAX)
            }
            _ => warn(format!("`{k}` must be a number")),
        }
    }
    if let Some((k, v)) = field(obj, &["rows"]) {
        match as_f32(v, k) {
            Ok(n) if n.is_finite() => {
                session.rows = (n.max(0.0) as usize).clamp(ROWS_MIN, ROWS_MAX)
            }
            _ => warn(format!("`{k}` must be a number")),
        }
    }
    if let Some((k, v)) = field(obj, &["fps"]) {
        match as_f32(v, k) {
            Ok(n) if n.is_finite() => session.fps = n.clamp(FPS_MIN, FPS_MAX),
            _ => warn(format!("`{k}` must be a number")),
        }
    }
    for (key, action) in [
        ("paused", 0),
        ("blink", 1),
        ("startle", 2),
        ("poke", 3),
        ("tear", 4),
        ("triggertear", 4),
        ("reboot", 5),
        ("reset", 6),
        ("quit", 7),
    ] {
        if let Some((k, v)) = field(obj, &[key]) {
            match (action, v) {
                (0, JsonValue::Bool(b)) => session.engine.paused = *b,
                (1, JsonValue::Bool(b)) => {
                    if *b {
                        session.engine.blink(1.0, 1.0, false);
                    }
                }
                (1, JsonValue::Num(n)) => session.engine.blink(1.0, (*n as f32).max(0.1), false),
                (2, JsonValue::Bool(b)) => {
                    if *b {
                        session.engine.startle(0.9);
                    }
                }
                (2, JsonValue::Num(n)) => session.engine.startle((*n as f32).clamp(0.0, 1.5)),
                (3, JsonValue::Bool(b)) => {
                    if *b {
                        session.engine.poke();
                    }
                }
                (4, JsonValue::Bool(b)) => {
                    if *b {
                        session.engine.trigger_tear();
                    }
                }
                (5, JsonValue::Bool(b)) => {
                    if *b {
                        session.engine.reboot();
                    }
                }
                (6, JsonValue::Bool(b)) => {
                    if *b {
                        session.engine.reset();
                    }
                }
                (7, JsonValue::Bool(b)) => session.quit = *b,
                _ => warn(format!("`{k}`: unsupported value type for this action")),
            }
        }
    }
    if let Some((k, v)) = field(obj, &["double"]) {
        match as_bool(v, k) {
            Ok(true) => session.engine.blink(1.0, 1.0, true),
            Ok(false) => {}
            Err(e) => warn(e),
        }
    }

    for key in obj.keys() {
        if !KNOWN_KEYS.contains(&norm_key(key).as_str()) {
            warn(format!("unknown JSON key `{key}` (ignored)"));
        }
    }
    warnings
}

const KNOWN_KEYS: &[&str] = &[
    "command",
    "cmd",
    "anatomy",
    "model",
    "profile",
    "intensity",
    "emotion",
    "mood",
    "style",
    "render",
    "rendermode",
    "mode",
    "color",
    "colormode",
    "palette",
    "fill",
    "cellfill",
    "iris",
    "skin",
    "organism",
    "seed",
    "zoom",
    "density",
    "behavior",
    "cols",
    "rows",
    "fps",
    "paused",
    "blink",
    "startle",
    "poke",
    "tear",
    "triggertear",
    "reboot",
    "reset",
    "quit",
    "double",
];

fn apply_stdin_json_to_engine(
    engine: &mut EyeEngine,
    cols: &mut usize,
    rows: &mut usize,
    fps: &mut f32,
    input: &str,
) -> Vec<String> {
    let parsed = parse_json_objects(input);
    let mut warnings = Vec::new();
    for item in parsed {
        match item {
            Ok(obj) => {
                let mut session = Session {
                    engine: std::mem::replace(engine, EyeEngine::new(EyeConfig::default())),
                    cols: *cols,
                    rows: *rows,
                    fps: *fps,
                    quit: false,
                };
                warnings.extend(apply_json(&mut session, &obj));
                *engine = session.engine;
                *cols = session.cols;
                *rows = session.rows;
                *fps = session.fps;
            }
            Err(err) => warnings.push(err),
        }
    }
    warnings
}

fn run_dump_raw(cli: &Cli, path: &str) -> Result<(), String> {
    let mut cfg = cli.cfg.clone();
    cfg.render_mode = RenderModeId::Pixel;
    cfg.pixel_mode = uncanny_eye_core::PixelSubMode::HalfBlock;
    let cols = cli.cols;
    let rows = cli.rows;
    let view = view_for(cols, rows, cfg.render_mode);
    let mut engine = EyeEngine::new(cfg);
    engine.render_static_frame(cols, rows, view, 0.25);
    let (w, h) = (engine.renderer.pix_w, engine.renderer.pix_h);
    if w == 0 || h == 0 {
        return Err("renderer produced an empty pixel buffer".to_string());
    }
    let bytes = engine.renderer.pix_rgba.clone();
    let expected = w.saturating_mul(h).saturating_mul(4);
    if bytes.len() != expected {
        return Err(format!(
            "RGBA buffer size mismatch: got {}, expected {expected}",
            bytes.len()
        ));
    }
    let mut out = Vec::with_capacity(8 + bytes.len());
    out.extend_from_slice(&(w as u32).to_le_bytes());
    out.extend_from_slice(&(h as u32).to_le_bytes());
    out.extend_from_slice(&bytes);
    fs::write(path, out).map_err(|e| format!("cannot write `{path}`: {e}"))?;
    eprintln!("RAW RGBA {w}x{h} (8-byte LE header + RGBA8) written to {path}");
    Ok(())
}

fn percentiles(sorted: &[f64], p: f64) -> f64 {
    if sorted.is_empty() {
        return 0.0;
    }
    let idx = (((sorted.len() - 1) as f64) * p).round() as usize;
    sorted[idx.min(sorted.len() - 1)]
}

fn run_bench(cli: &Cli, frames: usize) -> Result<(), String> {
    let cols = cli.cols;
    let rows = cli.rows;
    let view = view_for(cols, rows, cli.cfg.render_mode);
    let mut engine = EyeEngine::new(cli.cfg.clone());
    for w in 0..5 {
        engine.render_static_frame(cols, rows, view, 0.25 + w as f32 * 0.0055);
    }
    let mut samples = Vec::with_capacity(frames);
    for f in 0..frames {
        let start = Instant::now();
        engine.render_static_frame(cols, rows, view, 0.25 + f as f32 * 0.0055);
        samples.push(start.elapsed().as_secs_f64() * 1000.0);
    }
    let (w, h) = if engine.renderer.last_is_pixel {
        (engine.renderer.pix_w, engine.renderer.pix_h)
    } else {
        (engine.renderer.cols, engine.renderer.rows)
    };
    let mut sorted = samples.clone();
    sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let avg = samples.iter().sum::<f64>() / samples.len() as f64;
    let p50 = percentiles(&sorted, 0.50);
    let p95 = percentiles(&sorted, 0.95);
    let min = sorted.first().copied().unwrap_or(0.0);
    let max = sorted.last().copied().unwrap_or(0.0);
    println!(
        "bench n={frames} style={} color={} seed={} cols={cols} rows={rows} width={w} height={h} avg_ms={avg:.3} p50_ms={p50:.3} p95_ms={p95:.3} min_ms={min:.3} max_ms={max:.3} fps={:.1}",
        cli.cfg.render_mode.as_str(),
        cli.cfg.color_mode.as_str(),
        cli.cfg.seed,
        1000.0 / avg.max(1e-9)
    );
    Ok(())
}

fn apply_stdin_commands_live(session: &Arc<Mutex<Session>>, json: bool) {
    let stdin = io::stdin();
    if json {
        for line in stdin.lock().lines().map_while(Result::ok) {
            let line = line.trim().to_string();
            if line.is_empty() {
                continue;
            }
            let parsed = parse_json_objects(&line);
            let mut s = session.lock().unwrap();
            for item in parsed {
                match item {
                    Ok(obj) => {
                        let warnings = s.apply_json(&obj);
                        if s.quit {
                            return;
                        }
                        drop(s);
                        for w in warnings {
                            eprintln!("[stdin-json] {w}");
                        }
                        s = session.lock().unwrap();
                    }
                    Err(err) => eprintln!("[stdin-json] {err}"),
                }
            }
        }
    } else {
        for line in stdin.lock().lines().map_while(Result::ok) {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                continue;
            }
            let mut s = session.lock().unwrap();
            let res = s.engine.execute_command(trimmed);
            if !res.ok {
                eprintln!("[stdin-cmd] {}", res.message);
            }
        }
    }
}

fn run_live(cli: Cli) -> Result<(), String> {
    let cols = cli.cols;
    let rows = cli.rows;
    let fps = cli.fps;
    let session = Arc::new(Mutex::new(Session::new(cli.cfg.clone(), cols, rows, fps)));

    if cli.stdin_json || cli.stdin_cmd {
        let s = Arc::clone(&session);
        let json = cli.stdin_json;
        thread::spawn(move || apply_stdin_commands_live(&s, json));
    }

    let mut stdout = io::stdout().lock();
    stdout
        .write_all(b"\x1b[?25l\x1b[2J")
        .map_err(|e| format!("stdout: {e}"))?;
    let _ = stdout.flush();
    let mut last = Instant::now();
    loop {
        let (diff, quit, target_fps) = {
            let mut s = session.lock().unwrap();
            if s.quit {
                break;
            }
            let now = Instant::now();
            let dt = now.duration_since(last).as_secs_f32().clamp(0.000_5, 0.1);
            last = now;
            let (cols, rows, view) = (s.cols, s.rows, s.view());
            s.engine.step(dt);
            s.engine.shade(cols, rows, view);
            let cm = s.engine.config.color_mode;
            let diff = s.engine.renderer.to_diff_ansi(cm);
            (diff, s.quit, s.fps)
        };
        if diff.is_empty() {
            // Nothing changed on screen; still pace the loop.
        } else if stdout.write_all(diff.as_bytes()).is_err() || stdout.flush().is_err() {
            break;
        }
        let frame_dur = Duration::from_secs_f32(1.0 / target_fps.clamp(FPS_MIN, FPS_MAX));
        let spent = last.elapsed();
        if spent < frame_dur {
            thread::sleep(frame_dur - spent);
        }
        if quit {
            break;
        }
    }
    let _ = stdout.write_all(b"\x1b[0m\x1b[?25h");
    let _ = stdout.flush();
    Ok(())
}

fn run(cli: Cli) -> Result<(), String> {
    if let Some(path) = &cli.dump_raw {
        return run_dump_raw(&cli, path);
    }
    if let Some(frames) = cli.bench {
        return run_bench(&cli, frames);
    }
    if cli.once {
        let mut engine = EyeEngine::new(cli.cfg.clone());
        let mut cols = cli.cols;
        let mut rows = cli.rows;
        let mut fps = cli.fps;
        if cli.stdin_json || cli.stdin_cmd {
            let mut input = String::new();
            io::stdin()
                .read_to_string(&mut input)
                .map_err(|e| format!("stdin: {e}"))?;
            if cli.stdin_json {
                let warnings =
                    apply_stdin_json_to_engine(&mut engine, &mut cols, &mut rows, &mut fps, &input);
                for w in warnings {
                    eprintln!("[stdin-json] {w}");
                }
            } else {
                for line in input.lines() {
                    let trimmed = line.trim();
                    if trimmed.is_empty() {
                        continue;
                    }
                    let res = engine.execute_command(trimmed);
                    if !res.ok {
                        eprintln!("[stdin-cmd] {}", res.message);
                    }
                }
            }
        }
        let view = view_for(cols, rows, engine.config.render_mode);
        engine.render_static_frame(cols, rows, view, 0.25);
        let cm = engine.config.color_mode;
        let ansi = engine.export_ansi(cm);
        print!("{ansi}");
        if !ansi.ends_with('\n') {
            println!();
        }
        return Ok(());
    }
    run_live(cli)
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    match parse_args(&args) {
        Ok(ParseAction::Help) => print!("{HELP}"),
        Ok(ParseAction::Version) => println!("uncanny-eye {VERSION}"),
        Ok(ParseAction::List) => print_list(),
        Ok(ParseAction::Run(cli)) => {
            if let Err(err) = run(cli) {
                eprintln!("uncanny-eye: {err}");
                std::process::exit(2);
            }
        }
        Err(err) => {
            eprintln!("uncanny-eye: {err}");
            eprintln!("Run `uncanny-eye --help` for usage.");
            std::process::exit(2);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cli_with(args: &[&str]) -> Result<Cli, String> {
        let owned: Vec<String> = args.iter().map(|s| s.to_string()).collect();
        match parse_args(&owned)? {
            ParseAction::Run(cli) => Ok(cli),
            _ => Err("not a run action".to_string()),
        }
    }

    #[test]
    fn json_parser_reads_jsonl_arrays_and_cyrillic_escapes() {
        let input = "{\"anatomy\":\"feminine\",\"emotion\":\"strongly-in-love\"}\n\
                     [{\"fps\":180},{\"style\":\"pixel\"}]\n\
                     {\"command\":\"skin porcelain-white\",\"note\":\"\\u0413\\u043b\\u0430\\u0437\"}";
        let parsed = parse_json_objects(input);
        assert_eq!(parsed.len(), 4, "all four objects must be parsed");
        let first = parsed[0].as_ref().unwrap();
        assert_eq!(
            first.get("anatomy"),
            Some(&JsonValue::Str("feminine".to_string()))
        );
        let second = parsed[1].as_ref().unwrap();
        assert_eq!(second.get("fps"), Some(&JsonValue::Num(180.0)));
        let third = parsed[2].as_ref().unwrap();
        assert_eq!(
            third.get("style"),
            Some(&JsonValue::Str("pixel".to_string()))
        );
        let fourth = parsed[3].as_ref().unwrap();
        match fourth.get("note") {
            Some(JsonValue::Str(s)) => assert_eq!(s, "Глаз"),
            other => panic!("expected decoded unicode string, got {other:?}"),
        }
    }

    #[test]
    fn json_parser_rejects_broken_input_instead_of_treating_it_as_commands() {
        assert!(parse_json_objects("emotion rage\n")
            .iter()
            .any(|r| r.is_err()));
        assert!(parse_json_objects("{\"a\":").iter().any(|r| r.is_err()));
        assert!(parse_json_objects("{\"a\":{\"b\":1}}")
            .iter()
            .any(|r| r.is_err()));
        assert!(parse_json_objects("{\"a\":1} trailing")
            .iter()
            .any(|r| r.is_err()));
        assert!(parse_json_objects("").is_empty());
    }

    #[test]
    fn fps_flag_is_not_clamped_to_60() {
        let cli = cli_with(&["--fps", "180"]).unwrap();
        assert_eq!(cli.fps, 180.0);
        let cli = cli_with(&["--fps", "1000"]).unwrap();
        assert_eq!(cli.fps, 1000.0);
        let cli = cli_with(&["--fps", "5000"]).unwrap();
        assert_eq!(cli.fps, FPS_MAX);
        assert!(cli_with(&["--fps", "0"]).unwrap().fps >= FPS_MIN);
        assert!(cli_with(&["--fps", "abc"]).is_err());
    }

    #[test]
    fn unknown_arguments_and_bad_enum_values_are_errors() {
        assert!(cli_with(&["--nope"]).is_err());
        assert!(cli_with(&["--anatomy", "alien"]).is_err());
        assert!(cli_with(&["--style", "watercolor"]).is_err());
        assert!(cli_with(&["--cols"]).is_err());
    }

    #[test]
    fn json_commands_apply_state_and_report_unknown_keys() {
        let cfg = EyeConfig::default();
        let mut session = Session::new(cfg, 100, 34, 24.0);
        let parsed = parse_json_objects(
            r#"{"anatomy":"feminine","emotion":"rage","intensity":0.75,"style":"pixel","color":"ansi256","iris":"steel","cols":128,"rows":48,"fps":240,"zoom":1.2,"density":1.1,"note":"ignored"}"#,
        );
        let warnings = session.apply_json(parsed[0].as_ref().unwrap());
        assert_eq!(session.engine.config.anatomy, AnatomyId::Feminine);
        assert_eq!(session.engine.config.emotion, EmotionId::Rage);
        assert!((session.engine.config.intensity - 0.75).abs() < 1e-6);
        assert_eq!(session.engine.config.render_mode, RenderModeId::Pixel);
        assert_eq!(session.engine.config.color_mode, ColorModeId::Ansi256);
        assert_eq!(session.engine.config.iris, find_iris("steel").unwrap());
        assert_eq!((session.cols, session.rows), (128, 48));
        assert_eq!(session.fps, 240.0);
        assert!((session.engine.config.zoom - 1.2).abs() < 1e-6);
        assert_eq!(
            warnings.len(),
            1,
            "unknown key must be reported: {warnings:?}"
        );
        assert!(warnings[0].contains("note"));
    }

    #[test]
    fn command_string_inside_json_executes_engine_command() {
        let mut session = Session::new(EyeConfig::default(), 100, 34, 24.0);
        let parsed = parse_json_objects(r#"{"command":"skin porcelain-white"}"#);
        let warnings = session.apply_json(parsed[0].as_ref().unwrap());
        assert!(warnings.is_empty(), "{warnings:?}");
        assert_eq!(
            session.engine.config.skin,
            find_skin("porcelain-white").unwrap()
        );
    }

    #[test]
    fn once_json_application_updates_geometry_and_fps() {
        let mut engine = EyeEngine::new(EyeConfig::default());
        let mut cols = 100usize;
        let mut rows = 34usize;
        let mut fps = 24.0f32;
        let warnings = apply_stdin_json_to_engine(
            &mut engine,
            &mut cols,
            &mut rows,
            &mut fps,
            "{\"cols\":140,\"rows\":50,\"fps\":180,\"style\":\"pixel\"}",
        );
        assert!(warnings.is_empty(), "{warnings:?}");
        assert_eq!((cols, rows), (140, 50));
        assert_eq!(fps, 180.0);
        assert_eq!(engine.config.render_mode, RenderModeId::Pixel);
    }
}
