//! ASCII / Unicode glyph selection across all 8 symbolic render modes
//! plus custom ramp compiler with optical ink-density sorting.

use crate::math::{bayer4, clamp};
use crate::types::{CellRegion, RenderModeId};

const RAMP_CLASSIC: &[char] = &[
    ' ', '.', ',', ':', ';', '-', '~', '=', '+', '*', 'o', 'x', '#', '%', '&', '@', '$',
];
const RAMP_DENSE: &[u8] = b" .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
const RAMP_PUNCT: &[u8] = b" .'`^\",:;~-_!/?|\\()[]{}<>+*=^&%$#@";
const RAMP_PUNCT_SOFT: &[u8] = b" .'`\",:;~-_!+=*";
const RAMP_EXTENDED: &[char] = &[
    ' ', '·', '.', ',', ':', ';', '~', '-', '≈', '=', '+', '*', 'o', '◦', '○', '◌', '◎', '◇', '◈',
    '░', '▒', '▓', '◆', '●',
];
const RAMP_EXTENDED_SOFT: &[char] = &[
    ' ', '·', '.', ',', ':', ';', '~', '-', '≈', '=', '+', '◦', '○', '◇', '░',
];
const RAMP_ALPHA: &[u8] = b" .i1ljtfrcvxznuosae23570469hkdbpqyZCXUOJLGQKPDRHEANMWB8";
const RAMP_ALPHA_SOFT: &[u8] = b" .i1ltfrcvxzuoae";
const RAMP_SCLERA_ASCII: &[u8] = b" .',:;~-=+*o";
const RAMP_SCLERA_DENSE: &[u8] = b" .',:;~-_i!+=*cvuo";
const RAMP_FULLCOLOR: &[u8] = b" .'`\",:;~-=+*oxs#%@";

#[derive(Clone, Debug)]
pub struct CompiledCustomRamp {
    pub raw: String,
    pub auto_sort: bool,
    pub invert: bool,
    pub ramp: Vec<char>,
    pub glyphs: Vec<char>,
    pub has_slash: bool,
    pub has_backslash: bool,
    pub has_pipe: bool,
    pub has_dash: bool,
}

fn ink_density(ch: char) -> f32 {
    const ORDER: &str =
        " `.'·,^\":;-_~<>!i|l1/\\(){}[]?+r*tfjcxvunzsoae=023456789♡◇○△▽◈◆♥●░▒▓#%$&@MWBQ█";
    if let Some(pos) = ORDER.chars().position(|c| c == ch) {
        pos as f32 / ORDER.chars().count() as f32
    } else {
        0.5
    }
}

impl CompiledCustomRamp {
    pub fn compile(raw: &str, auto_sort: bool, invert: bool) -> Self {
        let mut chars: Vec<char> = Vec::new();
        for ch in raw.chars() {
            if ch.is_whitespace() || ch.is_control() {
                continue;
            }
            if !chars.contains(&ch) {
                chars.push(ch);
            }
        }
        if chars.is_empty() {
            chars.extend(['.', ':', '-', '=', '+', '*', '#', '@']);
        }
        if auto_sort && chars.len() > 1 {
            chars.sort_by(|a, b| ink_density(*a).total_cmp(&ink_density(*b)));
        }
        if invert {
            chars.reverse();
        }
        let has_slash = chars.contains(&'/');
        let has_backslash = chars.contains(&'\\');
        let has_pipe = chars.contains(&'|');
        let has_dash = chars.contains(&'-') || chars.contains(&'~') || chars.contains(&'=');
        let mut ramp = Vec::with_capacity(chars.len() + 1);
        ramp.push(' ');
        ramp.extend_from_slice(&chars);
        Self {
            raw: raw.to_string(),
            auto_sort,
            invert,
            ramp,
            glyphs: chars,
            has_slash,
            has_backslash,
            has_pipe,
            has_dash,
        }
    }
}

#[inline(always)]
fn pick_dither_bytes(ramp: &[u8], t: f32, col: usize, row: usize) -> char {
    let n = ramp.len() as f32;
    let d = (bayer4(col, row) - 0.5) * (0.9 / n);
    let idx = (clamp(t + d, 0.0, 0.9999) * n) as usize;
    ramp[idx] as char
}

#[inline(always)]
fn pick_dither_chars(ramp: &[char], t: f32, col: usize, row: usize) -> char {
    let n = ramp.len() as f32;
    let d = (bayer4(col, row) - 0.5) * (0.9 / n);
    let idx = (clamp(t + d, 0.0, 0.9999) * n) as usize;
    ramp[idx]
}

#[inline]
fn dir_glyph(dx: f32, dy: f32, lum: f32, style: RenderModeId) -> char {
    let ax = dx.abs();
    let ay = dy.abs();
    if style == RenderModeId::Alphanumeric {
        if ay > ax * 2.1 {
            return if lum > 0.72 {
                'H'
            } else if lum > 0.48 {
                'I'
            } else if lum > 0.24 {
                'l'
            } else {
                'i'
            };
        }
        if ax > ay * 2.1 {
            return if lum > 0.7 {
                'z'
            } else if lum > 0.4 {
                'c'
            } else {
                'r'
            };
        }
        return if dx * dy > 0.0 {
            if lum > 0.65 {
                'N'
            } else if lum > 0.35 {
                'v'
            } else {
                'x'
            }
        } else if lum > 0.65 {
            'Z'
        } else if lum > 0.35 {
            'y'
        } else {
            '7'
        };
    }
    let punct = matches!(style, RenderModeId::Punctuation | RenderModeId::Etching);
    if ay > ax * 2.25 {
        if style == RenderModeId::Extended {
            return if lum > 0.7 {
                '┃'
            } else if lum > 0.34 {
                '│'
            } else {
                ':'
            };
        }
        if lum > 0.78 {
            return if punct { '#' } else { 'H' };
        }
        if lum > 0.54 {
            return if punct { '!' } else { 'I' };
        }
        return if lum > 0.22 { '|' } else { ':' };
    }
    if ax > ay * 2.25 {
        if style == RenderModeId::Extended {
            return if lum > 0.72 {
                '━'
            } else if lum > 0.42 {
                '─'
            } else {
                '~'
            };
        }
        if lum > 0.78 {
            return '=';
        }
        if lum > 0.5 {
            return '~';
        }
        return if lum > 0.2 { '-' } else { '.' };
    }
    if lum > 0.82 {
        return if punct { '%' } else { 'X' };
    }
    if dx * dy > 0.0 {
        '\\'
    } else {
        '/'
    }
}

#[inline]
fn contour_glyph(tx: f32, ty: f32, nx: f32, ny: f32, lum: f32, style: RenderModeId) -> char {
    let ax = tx.abs();
    let ay = ty.abs();
    if style == RenderModeId::Alphanumeric {
        if ay > ax * 2.0 {
            return if nx < -0.3 {
                'C'
            } else if nx > 0.3 {
                'D'
            } else {
                'I'
            };
        }
        if ax > ay * 2.2 {
            return if lum > 0.55 { 'm' } else { 'n' };
        }
        return if tx * ty > 0.0 { 'V' } else { 'Y' };
    }
    if style == RenderModeId::Extended {
        if ay > ax * 2.1 {
            return if nx < -0.35 {
                '('
            } else if nx > 0.35 {
                ')'
            } else {
                '│'
            };
        }
        if ax > ay * 2.3 {
            return if lum > 0.58 { '━' } else { '─' };
        }
        return if tx * ty > 0.0 { '\\' } else { '/' };
    }
    if ay > ax * 2.15 {
        if nx < -0.35 {
            return if lum > 0.62 {
                '{'
            } else if lum > 0.32 {
                '('
            } else {
                '<'
            };
        }
        if nx > 0.35 {
            return if lum > 0.62 {
                '}'
            } else if lum > 0.32 {
                ')'
            } else {
                '>'
            };
        }
        return '|';
    }
    if ax > ay * 2.35 {
        if ny < -0.35 {
            return if lum > 0.66 {
                '='
            } else if lum > 0.36 {
                '^'
            } else {
                '-'
            };
        }
        if ny > 0.35 {
            return if lum > 0.66 { '=' } else { '_' };
        }
        return '-';
    }
    if tx * ty > 0.0 {
        '\\'
    } else {
        '/'
    }
}

#[allow(clippy::too_many_arguments)]
pub fn pick_glyph(
    style: RenderModeId,
    region: CellRegion,
    lum: f32,
    edge_mag: f32,
    dir_x: f32,
    dir_y: f32,
    norm_x: f32,
    norm_y: f32,
    col: usize,
    row: usize,
    hash: f32,
    contrast: f32,
    custom: &CompiledCustomRamp,
    custom_contours: bool,
) -> char {
    let l = clamp(lum, 0.0, 1.0);
    if region == CellRegion::Void {
        return ' ';
    }

    if style == RenderModeId::Custom {
        if region == CellRegion::Pupil && l < 0.08 {
            return ' ';
        }
        if region == CellRegion::HeartPupil || region == CellRegion::HeartRim {
            let boosted = clamp(0.68 + l * 0.32, 0.0, 1.0);
            return pick_dither_chars(&custom.ramp, boosted, col, row);
        }
        if region == CellRegion::Spore {
            return custom.glyphs[0];
        }
        if custom_contours
            && (matches!(
                region,
                CellRegion::Lash | CellRegion::Filament | CellRegion::Cilia
            ) || edge_mag > 0.72)
        {
            let (tx, ty) = if matches!(
                region,
                CellRegion::Lash | CellRegion::Filament | CellRegion::Cilia
            ) {
                (dir_x, dir_y)
            } else {
                (-norm_y, norm_x)
            };
            let ax = tx.abs();
            let ay = ty.abs();
            if ay > ax * 2.1 && custom.has_pipe {
                return '|';
            }
            if ax > ay * 2.1 && custom.has_dash {
                return if custom.glyphs.contains(&'-') {
                    '-'
                } else {
                    '~'
                };
            }
            if tx * ty > 0.0 && custom.has_backslash {
                return '\\';
            }
            if tx * ty < 0.0 && custom.has_slash {
                return '/';
            }
        }
        let boosted = match region {
            CellRegion::Catchlight => clamp(0.75 + l * 0.25, 0.0, 1.0),
            CellRegion::Lash | CellRegion::Brow => clamp(0.45 + contrast * 0.52, 0.25, 0.98),
            CellRegion::Sclera => clamp(l * 0.84, 0.08, 0.84),
            _ => clamp(l * 0.94, 0.05, 0.98),
        };
        return pick_dither_chars(&custom.ramp, boosted, col, row);
    }

    // Readable symbolic heart-shaped pupil across every ASCII style
    if region == CellRegion::HeartPupil {
        return match style {
            RenderModeId::Extended => {
                if l > 0.62 {
                    '♥'
                } else if l > 0.3 {
                    '◆'
                } else {
                    '♦'
                }
            }
            RenderModeId::Alphanumeric => {
                if l > 0.6 {
                    'W'
                } else if l > 0.35 {
                    'M'
                } else {
                    'H'
                }
            }
            RenderModeId::Punctuation => {
                if l > 0.6 {
                    '@'
                } else if l > 0.35 {
                    '#'
                } else {
                    '%'
                }
            }
            RenderModeId::Etching => {
                if l > 0.6 {
                    '#'
                } else {
                    'X'
                }
            }
            RenderModeId::FullcolorAscii => {
                if l > 0.62 {
                    '♥'
                } else {
                    '*'
                }
            }
            _ => {
                if l > 0.65 {
                    '@'
                } else if l > 0.38 {
                    '#'
                } else {
                    '*'
                }
            }
        };
    }
    if region == CellRegion::HeartRim {
        if style == RenderModeId::Extended {
            return '♡';
        }
        return contour_glyph(-norm_y, norm_x, norm_x, norm_y, l + 0.25, style);
    }

    if region == CellRegion::Spore {
        return match style {
            RenderModeId::Extended => {
                if l > 0.62 {
                    '✦'
                } else if l > 0.36 {
                    '·'
                } else {
                    '.'
                }
            }
            RenderModeId::Alphanumeric => {
                if l > 0.55 {
                    'o'
                } else {
                    'i'
                }
            }
            _ => {
                if l > 0.68 {
                    '+'
                } else if l > 0.38 {
                    '*'
                } else if hash > 0.5 {
                    '.'
                } else {
                    '\''
                }
            }
        };
    }

    if region == CellRegion::Catchlight {
        return match style {
            RenderModeId::Extended => {
                if l > 0.86 {
                    '✦'
                } else if l > 0.68 {
                    '◆'
                } else if l > 0.48 {
                    '◈'
                } else {
                    '◇'
                }
            }
            RenderModeId::Alphanumeric => {
                if l > 0.84 {
                    'W'
                } else if l > 0.66 {
                    'M'
                } else if l > 0.48 {
                    'O'
                } else {
                    'o'
                }
            }
            RenderModeId::Etching => {
                if l > 0.78 {
                    '#'
                } else if l > 0.52 {
                    '%'
                } else if l > 0.3 {
                    'X'
                } else {
                    '+'
                }
            }
            _ => {
                if l > 0.82 {
                    '@'
                } else if l > 0.66 {
                    '#'
                } else if l > 0.5 {
                    '%'
                } else if l > 0.36 {
                    '$'
                } else {
                    '*'
                }
            }
        };
    }

    if region == CellRegion::Tear {
        if l > 0.84 {
            return match style {
                RenderModeId::Extended => '✦',
                RenderModeId::Alphanumeric => 'O',
                _ => '@',
            };
        }
        if l > 0.64 {
            return match style {
                RenderModeId::Extended => '◈',
                RenderModeId::Punctuation => '*',
                _ => 'O',
            };
        }
        if edge_mag > 0.5 {
            if style == RenderModeId::Alphanumeric {
                return 'o';
            }
            return if norm_x < -0.25 {
                '('
            } else if norm_x > 0.25 {
                ')'
            } else {
                'o'
            };
        }
        return if l > 0.42 {
            if style == RenderModeId::Extended {
                '◦'
            } else if style == RenderModeId::Punctuation {
                ':'
            } else {
                'o'
            }
        } else if l > 0.24 {
            if style == RenderModeId::Alphanumeric {
                'i'
            } else {
                '|'
            }
        } else if hash > 0.5 {
            ':'
        } else {
            '.'
        };
    }

    if region == CellRegion::Meniscus {
        return match style {
            RenderModeId::Extended => {
                if l > 0.72 {
                    '◈'
                } else if l > 0.42 {
                    '≈'
                } else {
                    '─'
                }
            }
            RenderModeId::Alphanumeric => {
                if l > 0.65 {
                    'o'
                } else {
                    'c'
                }
            }
            _ => {
                if l > 0.78 {
                    '*'
                } else if l > 0.54 {
                    '+'
                } else if l > 0.32 {
                    '='
                } else {
                    '~'
                }
            }
        };
    }

    if region == CellRegion::Waterline {
        return match style {
            RenderModeId::Extended => {
                if l > 0.6 {
                    '─'
                } else {
                    '~'
                }
            }
            RenderModeId::Alphanumeric => {
                if l > 0.6 {
                    'e'
                } else {
                    'r'
                }
            }
            _ => {
                if l > 0.68 {
                    '='
                } else if l > 0.42 {
                    '~'
                } else {
                    '-'
                }
            }
        };
    }

    if matches!(region, CellRegion::Lash | CellRegion::Brow) {
        let ax = dir_x.abs();
        let ay = dir_y.abs();
        if style == RenderModeId::Alphanumeric {
            return if ay > ax * 1.9 {
                if contrast > 0.6 {
                    'I'
                } else {
                    'l'
                }
            } else if ax > ay * 2.1 {
                if contrast > 0.6 {
                    'm'
                } else {
                    'r'
                }
            } else if dir_x * dir_y > 0.0 {
                'V'
            } else {
                'Y'
            };
        }
        if style == RenderModeId::Extended {
            if contrast < 0.26 {
                return if hash > 0.5 { '\'' } else { '·' };
            }
            return if ay > ax * 2.0 {
                if contrast > 0.68 {
                    '┃'
                } else {
                    '│'
                }
            } else if ax > ay * 2.2 {
                if contrast > 0.68 {
                    '━'
                } else {
                    '─'
                }
            } else if dir_x * dir_y > 0.0 {
                '\\'
            } else {
                '/'
            };
        }
        if contrast < 0.24 {
            return if ay > ax { '\'' } else { '`' };
        }
        return if ay > ax * 2.0 {
            if contrast > 0.72 {
                '!'
            } else {
                '|'
            }
        } else if ax > ay * 2.2 {
            if contrast > 0.72 {
                '='
            } else {
                '-'
            }
        } else if dir_x * dir_y > 0.0 {
            '\\'
        } else {
            '/'
        };
    }

    if region == CellRegion::Pupil {
        if l < 0.085 {
            return ' ';
        }
        return match style {
            RenderModeId::Extended => {
                if l > 0.24 {
                    '◦'
                } else if l > 0.13 {
                    '·'
                } else {
                    ' '
                }
            }
            RenderModeId::Alphanumeric => {
                if l > 0.24 {
                    'i'
                } else {
                    ' '
                }
            }
            _ => {
                if l > 0.28 {
                    ':'
                } else if l > 0.15 {
                    '.'
                } else if hash > 0.6 {
                    '`'
                } else {
                    ' '
                }
            }
        };
    }

    if region == CellRegion::PupilRim {
        if edge_mag > 0.3 {
            return contour_glyph(-norm_y, norm_x, norm_x, norm_y, l + 0.15, style);
        }
        return match style {
            RenderModeId::Extended => '◌',
            RenderModeId::Alphanumeric => 'c',
            _ => {
                if l > 0.4 {
                    '!'
                } else {
                    ':'
                }
            }
        };
    }

    if matches!(region, CellRegion::Filament | CellRegion::Cilia) {
        if l < 0.16 {
            return if hash > 0.5 { '.' } else { '\'' };
        }
        let ax = dir_x.abs();
        let ay = dir_y.abs();
        if style == RenderModeId::Alphanumeric {
            return dir_glyph(dir_x, dir_y, l, style);
        }
        if l < 0.28 {
            return if ax > ay * 1.5 {
                '~'
            } else if hash > 0.5 {
                '\''
            } else {
                ','
            };
        }
        if ay > ax * 2.2 {
            return if style == RenderModeId::Extended {
                '│'
            } else if l > 0.64 {
                '!'
            } else {
                '|'
            };
        }
        if ax > ay * 2.2 {
            return if style == RenderModeId::Extended {
                '─'
            } else if l > 0.62 {
                '~'
            } else {
                '-'
            };
        }
        return if dir_x * dir_y > 0.0 { '\\' } else { '/' };
    }

    if region == CellRegion::Vein {
        if style == RenderModeId::Extended {
            return if contrast > 0.5 { '∿' } else { '~' };
        }
        if style == RenderModeId::Alphanumeric {
            return if contrast > 0.5 { 's' } else { 'r' };
        }
        let ax = dir_x.abs();
        let ay = dir_y.abs();
        if contrast < 0.36 {
            return if ax > ay {
                '-'
            } else if hash > 0.5 {
                ','
            } else {
                ';'
            };
        }
        if ax > ay * 1.55 {
            return '~';
        }
        if ay > ax * 2.2 {
            return ':';
        }
        return if dir_x * dir_y > 0.0 { '\\' } else { '/' };
    }

    if region == CellRegion::Crypt {
        return match style {
            RenderModeId::Extended => {
                if l > 0.28 {
                    '◦'
                } else {
                    '·'
                }
            }
            RenderModeId::Punctuation => {
                if l > 0.35 {
                    ';'
                } else if l > 0.18 {
                    ':'
                } else {
                    '.'
                }
            }
            RenderModeId::Alphanumeric => {
                if l > 0.35 {
                    'c'
                } else {
                    'i'
                }
            }
            _ => {
                if l > 0.42 {
                    'o'
                } else if l > 0.2 {
                    ':'
                } else {
                    '.'
                }
            }
        };
    }

    if region == CellRegion::Fleck {
        return match style {
            RenderModeId::Extended => {
                if l > 0.72 {
                    '✦'
                } else {
                    '¤'
                }
            }
            RenderModeId::Alphanumeric => {
                if l > 0.7 {
                    'O'
                } else {
                    'o'
                }
            }
            _ => {
                if l > 0.72 {
                    '*'
                } else {
                    '+'
                }
            }
        };
    }

    if edge_mag > 0.72 {
        return if style == RenderModeId::Etching {
            dir_glyph(-norm_y, norm_x, l + 0.14, style)
        } else {
            contour_glyph(-norm_y, norm_x, norm_x, norm_y, l, style)
        };
    }

    if region == CellRegion::Collarette {
        return match style {
            RenderModeId::Extended => {
                if l > 0.62 {
                    '◈'
                } else {
                    '¤'
                }
            }
            RenderModeId::Etching => {
                if l > 0.55 {
                    '#'
                } else {
                    'x'
                }
            }
            RenderModeId::Alphanumeric => {
                if l > 0.65 {
                    'X'
                } else {
                    'k'
                }
            }
            _ => {
                if l > 0.78 {
                    '#'
                } else if l > 0.56 {
                    '*'
                } else if l > 0.36 {
                    '+'
                } else {
                    '='
                }
            }
        };
    }

    if region == CellRegion::Iris {
        return match style {
            RenderModeId::Etching => {
                if l > 0.76 {
                    '#'
                } else if l > 0.58 {
                    'X'
                } else if l > 0.34 {
                    dir_glyph(dir_x, dir_y, l, style)
                } else if l > 0.16 {
                    ':'
                } else {
                    '.'
                }
            }
            RenderModeId::Alphanumeric => {
                if contrast > 0.34 && l > 0.26 && l < 0.72 {
                    dir_glyph(dir_x, dir_y, l, style)
                } else {
                    pick_dither_bytes(RAMP_ALPHA, l * 0.94, col, row)
                }
            }
            RenderModeId::Extended => {
                if l > 0.82 {
                    '◆'
                } else if l > 0.66 {
                    if contrast > 0.28 {
                        '◈'
                    } else {
                        '▒'
                    }
                } else if l > 0.46 {
                    if contrast > 0.3 {
                        '◇'
                    } else {
                        dir_glyph(dir_x, dir_y, l, style)
                    }
                } else if l > 0.22 {
                    dir_glyph(dir_x, dir_y, l, style)
                } else if l > 0.1 {
                    '·'
                } else {
                    '.'
                }
            }
            RenderModeId::Punctuation => {
                if l > 0.84 {
                    '@'
                } else if l > 0.68 {
                    if contrast > 0.24 {
                        '$'
                    } else {
                        '%'
                    }
                } else if l > 0.52 {
                    if contrast > 0.22 {
                        '*'
                    } else {
                        '+'
                    }
                } else if l > 0.22 {
                    dir_glyph(dir_x, dir_y, l, style)
                } else if l > 0.1 {
                    ':'
                } else {
                    '.'
                }
            }
            RenderModeId::Dense => {
                if contrast > 0.36 && l > 0.22 && l < 0.74 {
                    dir_glyph(dir_x, dir_y, l, style)
                } else {
                    pick_dither_bytes(RAMP_DENSE, clamp(l * 0.96, 0.04, 0.96), col, row)
                }
            }
            RenderModeId::FullcolorAscii => {
                if l > 0.86 {
                    '*'
                } else if contrast > 0.26 && l > 0.2 {
                    dir_glyph(dir_x, dir_y, l, RenderModeId::Ascii)
                } else {
                    pick_dither_bytes(RAMP_FULLCOLOR, clamp(l * 0.9, 0.06, 0.92), col, row)
                }
            }
            _ => {
                if l > 0.86 {
                    '#'
                } else if l > 0.72 {
                    if contrast > 0.18 {
                        '*'
                    } else {
                        '%'
                    }
                } else if l > 0.54 {
                    if contrast > 0.28 {
                        '+'
                    } else {
                        dir_glyph(dir_x, dir_y, l, style)
                    }
                } else if l > 0.2 {
                    dir_glyph(dir_x, dir_y, l, style)
                } else if l > 0.1 {
                    ';'
                } else {
                    '.'
                }
            }
        };
    }

    if region == CellRegion::Limbus {
        return if edge_mag > 0.42 {
            contour_glyph(-norm_y, norm_x, norm_x, norm_y, l, style)
        } else if style == RenderModeId::Alphanumeric {
            'o'
        } else if l > 0.34 {
            '='
        } else {
            ':'
        };
    }

    if region == CellRegion::Caruncle {
        return match style {
            RenderModeId::Extended => {
                if l > 0.55 {
                    '◦'
                } else {
                    '·'
                }
            }
            RenderModeId::Alphanumeric => {
                if l > 0.55 {
                    'o'
                } else {
                    'c'
                }
            }
            _ => {
                if l > 0.65 {
                    '*'
                } else if l > 0.4 {
                    'o'
                } else {
                    ':'
                }
            }
        };
    }

    if region == CellRegion::Sclera {
        let sl = clamp(l * 0.9, 0.0, 0.92);
        return match style {
            RenderModeId::Etching => {
                if ((col + row) & 1) == 0 && sl > 0.28 {
                    '/'
                } else if sl > 0.18 {
                    '-'
                } else {
                    '.'
                }
            }
            RenderModeId::Punctuation => pick_dither_bytes(RAMP_PUNCT_SOFT, sl, col, row),
            RenderModeId::Extended => pick_dither_chars(RAMP_EXTENDED_SOFT, sl, col, row),
            RenderModeId::Alphanumeric => pick_dither_bytes(RAMP_ALPHA_SOFT, sl, col, row),
            RenderModeId::Dense => pick_dither_bytes(RAMP_SCLERA_DENSE, sl, col, row),
            RenderModeId::FullcolorAscii => pick_dither_bytes(RAMP_FULLCOLOR, sl * 0.72, col, row),
            _ => pick_dither_bytes(RAMP_SCLERA_ASCII, sl, col, row),
        };
    }

    if region == CellRegion::Skin {
        let sl = clamp(l * 0.88, 0.02, 0.92);
        return match style {
            RenderModeId::Etching => {
                if sl > 0.62 {
                    '+'
                } else if sl > 0.36 {
                    if ((col + row) & 1) == 0 {
                        '/'
                    } else {
                        '-'
                    }
                } else if sl > 0.14 {
                    '-'
                } else {
                    '.'
                }
            }
            RenderModeId::Punctuation => pick_dither_bytes(RAMP_PUNCT_SOFT, sl, col, row),
            RenderModeId::Extended => pick_dither_chars(RAMP_EXTENDED_SOFT, sl, col, row),
            RenderModeId::Alphanumeric => pick_dither_bytes(RAMP_ALPHA_SOFT, sl, col, row),
            RenderModeId::Dense => pick_dither_bytes(RAMP_DENSE, sl * 0.62, col, row),
            RenderModeId::FullcolorAscii => pick_dither_bytes(RAMP_FULLCOLOR, sl * 0.65, col, row),
            _ => pick_dither_bytes(RAMP_SCLERA_ASCII, sl * 0.86, col, row),
        };
    }

    // Mantle, MantleRidge, Sulcus, Lid, LidMargin
    match style {
        RenderModeId::Etching => {
            if l > 0.72 {
                '#'
            } else if l > 0.52 {
                'x'
            } else if l > 0.28 {
                dir_glyph(dir_x, dir_y, l, style)
            } else if l > 0.12 {
                '-'
            } else {
                '.'
            }
        }
        RenderModeId::Punctuation => pick_dither_bytes(RAMP_PUNCT, l * 0.92, col, row),
        RenderModeId::Extended => pick_dither_chars(RAMP_EXTENDED, l * 0.9, col, row),
        RenderModeId::Alphanumeric => pick_dither_bytes(RAMP_ALPHA, l * 0.9, col, row),
        RenderModeId::Dense => pick_dither_bytes(RAMP_DENSE, l * 0.9, col, row),
        RenderModeId::FullcolorAscii => pick_dither_bytes(RAMP_FULLCOLOR, l * 0.85, col, row),
        _ => {
            if contrast > 0.42 && l > 0.25 && l < 0.78 {
                dir_glyph(dir_x, dir_y, l, style)
            } else {
                pick_dither_chars(RAMP_CLASSIC, l * 0.88, col, row)
            }
        }
    }
}
