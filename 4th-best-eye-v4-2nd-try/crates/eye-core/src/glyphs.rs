//! Symbolic ASCII/Unicode glyph resolution across 8 ASCII/symbolic render modes
//! including custom glyph ramps, directional contour matching, and heart-pupil glyphs.

use crate::math::{bayer4, clamp};
use crate::types::{CellRegion, RenderModeId};

const RAMP_CLASSIC: &[u8] = b" .,:;-~=+*ox#%&@$";
const RAMP_DENSE: &[u8] = b" .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
const RAMP_PUNCT: &[u8] = b" .'`^\",:;~-_!/?|\\()[]{}<>+*=^&%$#@";
const RAMP_PUNCT_SOFT: &[u8] = b" .'`\",:;~-_!+=*";
const RAMP_ALPHA: &[u8] = b" .i1ljtfrcvxznuosae23570469hkdbpqyZCXUOJLGQKPDRHEANMWB8";
const RAMP_ALPHA_SOFT: &[u8] = b" .i1ltfrcvxzuoae";
const RAMP_SCLERA_ASCII: &[u8] = b" .',:;~-=+*o";
const RAMP_SCLERA_DENSE: &[u8] = b" .',:;~-_i!+=*cvuo";
const RAMP_FULLCOLOR: &[u8] = b" .'`\",:;~-=+*oxs#%@";
const RAMP_FC_SCLERA: &[u8] = b" .'`.,:;~-=";

const RAMP_EXTENDED: &[char] = &[
    ' ', '·', '.', ',', ':', ';', '~', '-', '≈', '=', '+', '*', 'o', '◦', '○', '◌', '◎', '◇', '◈',
    '░', '▒', '▓', '◆', '●',
];
const RAMP_EXTENDED_SOFT: &[char] = &[
    ' ', '·', '.', ',', ':', ';', '~', '-', '≈', '=', '+', '◦', '○', '◇', '░',
];

const FALLBACK_INK_ORDER: &str =
    " `.'·,^\":;-_~<>!i|l1/\\(){}[]?+r*tfjcxvunzsoae=023456789◇○△▽◈◆●░▒▓♥#%$&@MWBQ█";

#[derive(Clone, Debug)]
pub struct CompiledCustomRamp {
    pub ramp: Vec<char>,
    pub glyphs: Vec<char>,
    pub has_slash: bool,
    pub has_backslash: bool,
    pub has_pipe: bool,
    pub has_dash: bool,
}

impl Default for CompiledCustomRamp {
    fn default() -> Self {
        Self::compile("@ # $ % & * + = - / \\ | ~ ^ < >", true, false)
    }
}

fn fallback_ink(ch: char) -> f32 {
    FALLBACK_INK_ORDER
        .chars()
        .position(|c| c == ch)
        .map(|i| i as f32 / FALLBACK_INK_ORDER.chars().count() as f32)
        .unwrap_or(0.5)
}

impl CompiledCustomRamp {
    pub fn compile(raw: &str, auto_sort: bool, invert: bool) -> Self {
        let mut chars: Vec<char> = Vec::new();
        for ch in raw.chars() {
            if ch.is_whitespace() {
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
            chars.sort_by(|a, b| {
                fallback_ink(*a)
                    .partial_cmp(&fallback_ink(*b))
                    .unwrap_or(core::cmp::Ordering::Equal)
            });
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
    ramp[(clamp(t + d, 0.0, 0.9999) * n) as usize] as char
}

#[inline(always)]
fn pick_dither_chars(ramp: &[char], t: f32, col: usize, row: usize) -> char {
    let n = ramp.len() as f32;
    let d = (bayer4(col, row) - 0.5) * (0.92 / n);
    ramp[(clamp(t + d, 0.0, 0.9999) * n) as usize]
}

#[inline(always)]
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
        return if lum > 0.78 {
            if punct {
                '#'
            } else {
                'H'
            }
        } else if lum > 0.54 {
            if punct {
                '!'
            } else {
                'I'
            }
        } else if lum > 0.22 {
            '|'
        } else {
            ':'
        };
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
        return if lum > 0.78 {
            '='
        } else if lum > 0.5 {
            '~'
        } else if lum > 0.2 {
            '-'
        } else {
            '.'
        };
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

#[inline(always)]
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
        if region == CellRegion::Spore {
            return custom.glyphs[0];
        }
        if custom_contours
            && (matches!(
                region,
                CellRegion::Lash | CellRegion::LashLine | CellRegion::Filament | CellRegion::Cilia
            ) || edge_mag > 0.72)
        {
            let (tx, ty) = if matches!(
                region,
                CellRegion::Lash | CellRegion::LashLine | CellRegion::Filament | CellRegion::Cilia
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
            CellRegion::Catchlight | CellRegion::HeartPupil => clamp(0.75 + l * 0.25, 0.0, 1.0),
            CellRegion::Lash | CellRegion::LashLine => clamp(0.45 + contrast * 0.52, 0.25, 0.98),
            CellRegion::Sclera => clamp(l * 0.84, 0.08, 0.84),
            _ => clamp(l * 0.94, 0.05, 0.98),
        };
        return pick_dither_chars(&custom.ramp, boosted, col, row);
    }

    match region {
        CellRegion::Spore => match style {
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
        },
        CellRegion::HeartPupil => {
            if style == RenderModeId::Extended {
                return if edge_mag > 0.45 {
                    '♡'
                } else if l > 0.55 {
                    '♥'
                } else {
                    '◆'
                };
            }
            if style == RenderModeId::Alphanumeric {
                return if l > 0.7 {
                    'V'
                } else if l > 0.4 {
                    'v'
                } else {
                    'o'
                };
            }
            if style == RenderModeId::FullColorAscii {
                return if edge_mag > 0.48 {
                    '*'
                } else if l > 0.65 {
                    '♥'
                } else {
                    '#'
                };
            }
            if edge_mag > 0.52 {
                return contour_glyph(-norm_y, norm_x, norm_x, norm_y, l + 0.25, style);
            }
            if l > 0.74 {
                '@'
            } else if l > 0.52 {
                '#'
            } else if l > 0.32 {
                '*'
            } else {
                '+'
            }
        }
        CellRegion::Catchlight => match style {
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
        },
        CellRegion::Tear | CellRegion::TearTrail => {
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
            if l > 0.42 {
                match style {
                    RenderModeId::Extended => '◦',
                    RenderModeId::Punctuation => ':',
                    _ => 'o',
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
            }
        }
        CellRegion::Meniscus => match style {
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
        },
        CellRegion::Waterline => match style {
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
        },
        CellRegion::Lash | CellRegion::LashLine | CellRegion::Brow => {
            let ax = dir_x.abs();
            let ay = dir_y.abs();
            if style == RenderModeId::FullColorAscii && contrast > 0.72 {
                return if ax > ay * 2.2 {
                    '='
                } else if ay > ax * 2.0 {
                    '|'
                } else if dir_x * dir_y > 0.0 {
                    '\\'
                } else {
                    '/'
                };
            }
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
                if contrast < 0.24 {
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
            if contrast < 0.22 {
                return if ay > ax { '\'' } else { '`' };
            }
            if ay > ax * 2.0 {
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
            }
        }
        CellRegion::Pupil => {
            if l < 0.085 {
                return ' ';
            }
            match style {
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
            }
        }
        CellRegion::PupilRim => {
            if edge_mag > 0.3 {
                contour_glyph(-norm_y, norm_x, norm_x, norm_y, l + 0.15, style)
            } else {
                match style {
                    RenderModeId::Extended => '◌',
                    RenderModeId::Alphanumeric => 'c',
                    _ => {
                        if l > 0.4 {
                            '!'
                        } else {
                            ':'
                        }
                    }
                }
            }
        }
        CellRegion::Filament | CellRegion::Cilia => {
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
                if style == RenderModeId::Extended {
                    '│'
                } else if l > 0.64 {
                    '!'
                } else {
                    '|'
                }
            } else if ax > ay * 2.2 {
                if style == RenderModeId::Extended {
                    '─'
                } else if l > 0.62 {
                    '~'
                } else {
                    '-'
                }
            } else if dir_x * dir_y > 0.0 {
                '\\'
            } else {
                '/'
            }
        }
        CellRegion::Vein => match style {
            RenderModeId::Extended => {
                if contrast > 0.5 {
                    '∿'
                } else {
                    '~'
                }
            }
            RenderModeId::Alphanumeric => {
                if contrast > 0.5 {
                    's'
                } else {
                    'r'
                }
            }
            _ => {
                let ax = dir_x.abs();
                let ay = dir_y.abs();
                if contrast < 0.36 {
                    if ax > ay {
                        '-'
                    } else if hash > 0.5 {
                        ','
                    } else {
                        ';'
                    }
                } else if ax > ay * 1.55 {
                    '~'
                } else if ay > ax * 2.2 {
                    ':'
                } else if dir_x * dir_y > 0.0 {
                    '\\'
                } else {
                    '/'
                }
            }
        },
        CellRegion::Crypt => match style {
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
        },
        CellRegion::Fleck => match style {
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
        },
        _ => {
            if edge_mag > 0.72 {
                return if style == RenderModeId::Etching {
                    dir_glyph(-norm_y, norm_x, l + 0.14, style)
                } else {
                    contour_glyph(-norm_y, norm_x, norm_x, norm_y, l, style)
                };
            }
            match region {
                CellRegion::Collarette => match style {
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
                },
                CellRegion::Iris => match style {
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
                    RenderModeId::FullColorAscii => {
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
                },
                CellRegion::Limbus => {
                    if edge_mag > 0.42 {
                        contour_glyph(-norm_y, norm_x, norm_x, norm_y, l, style)
                    } else if style == RenderModeId::Alphanumeric {
                        'o'
                    } else if l > 0.34 {
                        '='
                    } else {
                        ':'
                    }
                }
                CellRegion::Caruncle => match style {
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
                },
                CellRegion::Sclera => {
                    let sl = clamp(l * 0.9, 0.0, 0.92);
                    match style {
                        RenderModeId::Etching => {
                            let ld = clamp(sl + (bayer4(col, row) - 0.5) * 0.08, 0.0, 1.0);
                            if ld > 0.78 {
                                'x'
                            } else if ld > 0.56 {
                                if (col + row) & 1 == 0 {
                                    '/'
                                } else {
                                    '-'
                                }
                            } else if ld > 0.34 {
                                '-'
                            } else if ld > 0.18 {
                                ':'
                            } else {
                                '.'
                            }
                        }
                        RenderModeId::Punctuation => {
                            pick_dither_bytes(RAMP_PUNCT_SOFT, sl, col, row)
                        }
                        RenderModeId::Dense => pick_dither_bytes(RAMP_SCLERA_DENSE, sl, col, row),
                        RenderModeId::Extended => {
                            pick_dither_chars(RAMP_EXTENDED_SOFT, sl, col, row)
                        }
                        RenderModeId::Alphanumeric => {
                            pick_dither_bytes(RAMP_ALPHA_SOFT, sl, col, row)
                        }
                        RenderModeId::FullColorAscii => {
                            pick_dither_bytes(RAMP_FC_SCLERA, sl * 0.85, col, row)
                        }
                        _ => pick_dither_bytes(RAMP_SCLERA_ASCII, sl, col, row),
                    }
                }
                CellRegion::MantleRidge => match style {
                    RenderModeId::Extended => {
                        if l > 0.72 {
                            '◈'
                        } else if l > 0.44 {
                            '◇'
                        } else {
                            '+'
                        }
                    }
                    RenderModeId::Punctuation => {
                        if l > 0.8 {
                            '#'
                        } else if l > 0.58 {
                            '%'
                        } else if l > 0.38 {
                            '*'
                        } else {
                            '+'
                        }
                    }
                    RenderModeId::Etching => {
                        if l > 0.68 {
                            '#'
                        } else if l > 0.44 {
                            'X'
                        } else {
                            '='
                        }
                    }
                    RenderModeId::Alphanumeric => pick_dither_bytes(RAMP_ALPHA, l * 0.9, col, row),
                    _ => {
                        if l > 0.84 {
                            '#'
                        } else if l > 0.64 {
                            '*'
                        } else if l > 0.44 {
                            '+'
                        } else {
                            '='
                        }
                    }
                },
                CellRegion::Sulcus | CellRegion::SkinCrease => {
                    if edge_mag > 0.42 {
                        contour_glyph(-norm_y, norm_x, norm_x, norm_y, l + 0.1, style)
                    } else if style == RenderModeId::Etching {
                        if l > 0.3 {
                            '='
                        } else {
                            '-'
                        }
                    } else if style == RenderModeId::Alphanumeric {
                        if l > 0.32 {
                            'r'
                        } else {
                            'i'
                        }
                    } else if l > 0.42 {
                        '-'
                    } else if l > 0.2 {
                        ':'
                    } else {
                        '.'
                    }
                }
                CellRegion::LidMargin => {
                    if edge_mag > 0.38 {
                        contour_glyph(-norm_y, norm_x, norm_x, norm_y, l + 0.2, style)
                    } else if style == RenderModeId::Extended {
                        '━'
                    } else if l > 0.52 {
                        '='
                    } else if l > 0.25 {
                        '~'
                    } else {
                        '-'
                    }
                }
                _ => match style {
                    RenderModeId::Etching => {
                        let ld = clamp(l + (bayer4(col, row) - 0.5) * 0.1, 0.0, 1.0);
                        if ld > 0.82 {
                            '#'
                        } else if ld > 0.66 {
                            'X'
                        } else if ld > 0.5 {
                            'x'
                        } else if ld > 0.35 {
                            if dir_x * dir_y >= 0.0 {
                                '\\'
                            } else {
                                '/'
                            }
                        } else if ld > 0.2 {
                            if (col + row) & 1 == 0 {
                                '-'
                            } else {
                                '/'
                            }
                        } else if ld > 0.09 {
                            ':'
                        } else if ld > 0.03 {
                            '.'
                        } else {
                            ' '
                        }
                    }
                    RenderModeId::Alphanumeric => pick_dither_bytes(RAMP_ALPHA, l * 0.86, col, row),
                    RenderModeId::Extended => pick_dither_chars(RAMP_EXTENDED, l * 0.82, col, row),
                    RenderModeId::Punctuation => pick_dither_bytes(RAMP_PUNCT, l * 0.82, col, row),
                    RenderModeId::Dense => pick_dither_bytes(RAMP_DENSE, l * 0.86, col, row),
                    RenderModeId::FullColorAscii => {
                        pick_dither_bytes(RAMP_FULLCOLOR, l * 0.8, col, row)
                    }
                    _ => pick_dither_bytes(RAMP_CLASSIC, l * 0.84, col, row),
                },
            }
        }
    }
}
