use crate::math::{bayer4, clamp};
use crate::types::{CellRegion, RenderStyleId};

const RAMP_CLASSIC: &[u8] = b" .,:;-~=+*ox#%&@$";
const RAMP_DENSE: &[u8] = b" .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
const RAMP_DENSE_SMOOTH: &[u8] = b" .'`\",:;!i~+_-^c*vnuxrjzoae=s#%&MWB8@$";
const RAMP_PUNCT: &[u8] = b" .'`^\",:;~-_!+*=^$%&@#";
const RAMP_ALNUM: &[u8] = b" .:il1tfrxnuvczeoas0O23569XHQMWB8";
const RAMP_SCLERA_ASCII: &[u8] = b" .',:;~-=+*o";
const RAMP_SCLERA_DENSE: &[u8] = b" .',:;~-_i!+=*cvo";
const RAMP_SKIN_ASCII: &[u8] = b" .',:;~-=+x";
const RAMP_SKIN_DENSE: &[u8] = b" .',:;~-_i!+c=vo";
const RAMP_BROW_ALNUM: &[u8] = b" .,:ilrxnvwM";
const RAMP_CARUNCLE: &[u8] = b" .,:;~+*o";
const RAMP_SCLERA_ALNUM: &[u8] = b" .,:il1rvczeo";
const RAMP_SKIN_ALNUM: &[u8] = b" .,:il1rxnvoa";
const RAMP_SKIN_PUNCT: &[u8] = b" .,:;~-_!+*";

const RAMP_EXTENDED: &[u32] = &[
    ' ' as u32, '·' as u32, '.' as u32, ',' as u32, ':' as u32, ';' as u32, '~' as u32,
    '-' as u32, '≈' as u32, '=' as u32, '+' as u32, '*' as u32, 'o' as u32, '◇' as u32,
    '◈' as u32, '#' as u32, '%' as u32, '$' as u32, '&' as u32, '@' as u32,
];
const RAMP_SCLERA_EXT: &[u32] = &[
    ' ' as u32, '·' as u32, '.' as u32, ',' as u32, ':' as u32, ';' as u32, '~' as u32,
    '-' as u32, '=' as u32, '+' as u32, '*' as u32, 'o' as u32,
];
const RAMP_SKIN_EXT: &[u32] = &[
    ' ' as u32, '·' as u32, '.' as u32, ',' as u32, ':' as u32, ';' as u32, '~' as u32,
    '-' as u32, '≈' as u32, '=' as u32, '+' as u32, 'o' as u32,
];

#[inline(always)]
fn pick_dither_ascii(ramp: &[u8], t: f32, col: usize, row: usize) -> u32 {
    let n = ramp.len();
    let d = (bayer4(col, row) - 0.5) * (0.92 / n as f32);
    ramp[(clamp(t + d, 0.0, 0.9999) * n as f32) as usize] as u32
}

#[inline(always)]
fn pick_dither_u32(ramp: &[u32], t: f32, col: usize, row: usize) -> u32 {
    let n = ramp.len();
    if n == 0 {
        return b' ' as u32;
    }
    if n == 1 {
        return ramp[0];
    }
    let d = (bayer4(col, row) - 0.5) * (0.90 / n as f32);
    ramp[(clamp(t + d, 0.0, 0.9999) * n as f32) as usize]
}

#[inline(always)]
fn dir_ascii(dx: f32, dy: f32, lum: f32, symbolic_only: bool) -> u32 {
    let ax = dx.abs();
    let ay = dy.abs();
    let ch = if ay > ax * 2.35 {
        if lum > 0.78 {
            if symbolic_only { '#' } else { 'H' }
        } else if lum > 0.56 {
            if symbolic_only { '!' } else { 'I' }
        } else if lum > 0.24 {
            '|'
        } else {
            ':'
        }
    } else if ax > ay * 2.35 {
        if lum > 0.78 {
            '='
        } else if lum > 0.52 {
            '~'
        } else if lum > 0.22 {
            '-'
        } else {
            '.'
        }
    } else if dx * dy > 0.0 {
        if lum > 0.8 {
            if symbolic_only { '%' } else { 'X' }
        } else {
            '\\'
        }
    } else if lum > 0.8 {
        if symbolic_only { '%' } else { 'X' }
    } else {
        '/'
    };
    ch as u32
}

#[inline(always)]
fn contour_glyph(tx: f32, ty: f32, nx: f32, ny: f32, lum: f32, style: RenderStyleId) -> u32 {
    let ax = tx.abs();
    let ay = ty.abs();
    let ch = match style {
        RenderStyleId::Alphanumeric => {
            if ay > ax * 2.2 {
                if lum > 0.55 { 'I' } else { 'l' }
            } else if ax > ay * 2.2 {
                if lum > 0.55 { 'z' } else { 'r' }
            } else if tx * ty > 0.0 {
                'v'
            } else {
                'x'
            }
        }
        RenderStyleId::Extended => {
            if ay > ax * 2.2 {
                if nx < 0.0 { '⟨' } else { '⟩' }
            } else if ax > ay * 2.2 {
                if ny < 0.0 { '─' } else { '_' }
            } else if tx * ty > 0.0 {
                '\\'
            } else {
                '/'
            }
        }
        _ => {
            if ay > ax * 2.15 {
                if nx < -0.35 {
                    if lum > 0.62 { '{' } else if lum > 0.34 { '(' } else { '<' }
                } else if nx > 0.35 {
                    if lum > 0.62 { '}' } else if lum > 0.34 { ')' } else { '>' }
                } else {
                    '|'
                }
            } else if ax > ay * 2.4 {
                if ny < -0.35 {
                    if lum > 0.66 { '=' } else if lum > 0.36 { '^' } else { '-' }
                } else if ny > 0.35 {
                    if lum > 0.66 { '=' } else { '_' }
                } else {
                    '-'
                }
            } else if tx * ty > 0.0 {
                '\\'
            } else {
                '/'
            }
        }
    };
    ch as u32
}

#[allow(clippy::too_many_arguments)]
#[inline]
pub fn pick_glyph(
    style: RenderStyleId,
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
    custom_ramp: &[u32],
    custom_contours: bool,
) -> u32 {
    if region == CellRegion::Void {
        return ' ' as u32;
    }
    let l = clamp(lum, 0.0, 1.0);

    if style == RenderStyleId::Custom {
        let ramp = if custom_ramp.is_empty() {
            &[' ' as u32, '.' as u32, ':' as u32, '-' as u32, '=' as u32, '+' as u32, '*' as u32, '#' as u32, '@' as u32][..]
        } else {
            custom_ramp
        };
        if region == CellRegion::Pupil && l < 0.08 {
            return ' ' as u32;
        }
        if region == CellRegion::Spore {
            let idx = if l > 0.55 { (ramp.len() / 4).max(1) } else { 1 }.min(ramp.len() - 1);
            return ramp[idx];
        }
        if custom_contours {
            if matches!(region, CellRegion::Lash | CellRegion::Filament | CellRegion::Cilia) {
                return dir_ascii(dir_x, dir_y, l.max(0.35), true);
            }
            if edge_mag > 0.78 && ramp.len() > 3 {
                return contour_glyph(-norm_y, norm_x, norm_x, norm_y, l, RenderStyleId::Ascii);
            }
        }
        return pick_dither_u32(ramp, l, col, row);
    }

    let eff = if style == RenderStyleId::FullcolorAscii { RenderStyleId::Dense } else { style };

    match region {
        CellRegion::Void => ' ' as u32,
        CellRegion::Spore => match eff {
            RenderStyleId::Extended => (if l > 0.55 { '✦' } else { '·' }) as u32,
            RenderStyleId::Alphanumeric => (if l > 0.6 { 'o' } else { '.' }) as u32,
            _ => (if l > 0.68 { '+' } else if l > 0.38 { '*' } else if hash > 0.5 { '.' } else { '\'' }) as u32,
        },
        CellRegion::Catchlight => match eff {
            RenderStyleId::Extended => (if l > 0.84 { '✦' } else if l > 0.62 { '◈' } else if l > 0.4 { '¤' } else { '*' }) as u32,
            RenderStyleId::Etching => (if l > 0.78 { '#' } else if l > 0.52 { '%' } else if l > 0.3 { 'X' } else { '+' }) as u32,
            RenderStyleId::Alphanumeric => (if l > 0.8 { 'W' } else if l > 0.6 { 'M' } else if l > 0.4 { 'O' } else { 'o' }) as u32,
            _ => (if l > 0.84 { '@' } else if l > 0.68 { '#' } else if l > 0.52 { '%' } else if l > 0.38 { '$' } else { '*' }) as u32,
        },
        CellRegion::Tear => match eff {
            RenderStyleId::Extended => (if l > 0.72 { '✦' } else if l > 0.42 { '◈' } else if l > 0.22 { '·' } else { '\'' }) as u32,
            _ => (if l > 0.76 { '@' } else if l > 0.52 { 'o' } else if l > 0.30 { ':' } else { '\'' }) as u32,
        },
        CellRegion::Meniscus => match eff {
            RenderStyleId::Extended => (if l > 0.65 { '◇' } else { '≈' }) as u32,
            RenderStyleId::Alphanumeric => (if l > 0.65 { 's' } else { 'i' }) as u32,
            _ => (if l > 0.78 { '*' } else if l > 0.54 { '+' } else if l > 0.32 { '=' } else { '~' }) as u32,
        },
        CellRegion::Lash => {
            let ax = dir_x.abs();
            let ay = dir_y.abs();
            let ch = match eff {
                RenderStyleId::Alphanumeric => {
                    if ax > ay * 1.8 { 'z' } else if ay > ax * 1.8 { 'I' } else if dir_x * dir_y > 0.0 { 'y' } else { 'v' }
                }
                RenderStyleId::Extended => {
                    if ax > ay * 2.1 { if contrast > 0.65 { '━' } else { '─' } }
                    else if ay > ax * 2.1 { '│' }
                    else if dir_x * dir_y > 0.0 { '╲' } else { '╱' }
                }
                _ => {
                    if ax > ay * 2.2 { if contrast > 0.68 { '=' } else if contrast > 0.38 { '_' } else { '-' } }
                    else if ay > ax * 2.2 { if contrast > 0.55 { '|' } else { '!' } }
                    else if dir_x * dir_y > 0.0 { '\\' } else { '/' }
                }
            };
            ch as u32
        }
        CellRegion::Brow => match eff {
            RenderStyleId::Alphanumeric => pick_dither_ascii(RAMP_BROW_ALNUM, clamp(contrast, 0.0, 1.0), col, row),
            RenderStyleId::Etching => (if ((col + row) & 1) == 0 { '/' } else if contrast > 0.55 { 'x' } else { '-' }) as u32,
            _ => {
                if contrast > 0.72 {
                    if eff == RenderStyleId::Extended { '▓' as u32 } else { '=' as u32 }
                } else if contrast > 0.45 {
                    dir_ascii(dir_x, dir_y, 0.45, true)
                } else if hash > 0.5 {
                    '-' as u32
                } else {
                    '~' as u32
                }
            }
        },
        CellRegion::Pupil => {
            if l < 0.065 {
                return ' ' as u32;
            }
            match eff {
                RenderStyleId::Extended => (if l > 0.22 { '○' } else if l > 0.12 { '·' } else { ' ' }) as u32,
                RenderStyleId::Alphanumeric => (if l > 0.2 { 'o' } else { '.' }) as u32,
                _ => (if l > 0.28 { ':' } else if l > 0.14 { '.' } else if hash > 0.55 { '`' } else { ' ' }) as u32,
            }
        }
        CellRegion::PupilRim => {
            if edge_mag > 0.3 {
                contour_glyph(-norm_y, norm_x, norm_x, norm_y, l + 0.15, eff)
            } else if eff == RenderStyleId::Extended {
                '◈' as u32
            } else if l > 0.4 {
                '!' as u32
            } else {
                ':' as u32
            }
        }
        CellRegion::Filament | CellRegion::Cilia => {
            if l < 0.14 {
                return if hash > 0.5 { '.' } else { '\'' } as u32;
            }
            let ax = dir_x.abs();
            let ay = dir_y.abs();
            let ch = if eff == RenderStyleId::Alphanumeric {
                if ay > ax * 2.0 { 'l' } else if ax > ay * 2.0 { 'r' } else { 'v' }
            } else if l < 0.28 {
                if ax > ay * 1.5 { '~' } else if hash > 0.5 { '\'' } else { ',' }
            } else if ay > ax * 2.2 {
                if l > 0.64 { '!' } else { '|' }
            } else if ax > ay * 2.2 {
                if l > 0.62 { '~' } else { '-' }
            } else if dir_x * dir_y > 0.0 {
                '\\'
            } else {
                '/'
            };
            ch as u32
        }
        CellRegion::Vein => {
            if eff == RenderStyleId::Extended {
                return if contrast > 0.55 { '∿' } else { '~' } as u32;
            }
            let ax = dir_x.abs();
            let ay = dir_y.abs();
            let ch = if contrast < 0.36 {
                if ax > ay { '-' } else if hash > 0.5 { ',' } else { ';' }
            } else if ax > ay * 1.55 {
                '~'
            } else if ay > ax * 2.2 {
                ':'
            } else if dir_x * dir_y > 0.0 {
                '\\'
            } else {
                '/'
            };
            ch as u32
        }
        CellRegion::Caruncle => {
            if eff == RenderStyleId::Extended {
                (if l > 0.55 { '○' } else { '·' }) as u32
            } else {
                pick_dither_ascii(RAMP_CARUNCLE, l, col, row)
            }
        }
        CellRegion::Crypt => {
            if eff == RenderStyleId::Extended {
                return if l < 0.16 { '·' } else { 'o' } as u32;
            }
            (if l < 0.14 {
                ' '
            } else if l < 0.28 {
                '.'
            } else if eff == RenderStyleId::Punctuation {
                ':'
            } else if hash > 0.5 {
                'o'
            } else {
                ':'
            }) as u32
        }
        CellRegion::Fleck => match eff {
            RenderStyleId::Extended => (if l > 0.72 { '✦' } else if l > 0.52 { '¤' } else { '*' }) as u32,
            RenderStyleId::Alphanumeric => (if l > 0.7 { 'X' } else { 'a' }) as u32,
            _ => (if l > 0.72 { '*' } else { '+' }) as u32,
        },
        _ => {
            if edge_mag > 0.72 {
                return if eff == RenderStyleId::Etching {
                    dir_ascii(-norm_y, norm_x, l + 0.12, true)
                } else {
                    contour_glyph(-norm_y, norm_x, norm_x, norm_y, l, eff)
                };
            }
            match region {
                CellRegion::Collarette => match eff {
                    RenderStyleId::Extended => (if l > 0.62 { '¤' } else { '◇' }) as u32,
                    RenderStyleId::Etching => (if l > 0.55 { '#' } else { 'x' }) as u32,
                    RenderStyleId::Alphanumeric => (if l > 0.62 { 'O' } else { 'e' }) as u32,
                    _ => (if l > 0.78 { '#' } else if l > 0.56 { '*' } else if l > 0.36 { '+' } else { '=' }) as u32,
                },
                CellRegion::Iris => match eff {
                    RenderStyleId::Etching => {
                        if l > 0.74 { '#' as u32 }
                        else if l > 0.56 { 'X' as u32 }
                        else if l > 0.38 { dir_ascii(dir_x, dir_y, l, true) }
                        else if l > 0.18 { ':' as u32 }
                        else { '.' as u32 }
                    }
                    RenderStyleId::Alphanumeric => {
                        pick_dither_ascii(RAMP_ALNUM, clamp(l * 0.92 + contrast * 0.12, 0.0, 1.0), col, row)
                    }
                    RenderStyleId::Extended => {
                        if l > 0.84 { '¤' as u32 }
                        else if l > 0.66 { (if contrast > 0.24 { '◇' } else { '*' }) as u32 }
                        else if l > 0.26 { dir_ascii(dir_x, dir_y, l, true) }
                        else { '·' as u32 }
                    }
                    RenderStyleId::Punctuation => {
                        if l > 0.84 { '@' as u32 }
                        else if l > 0.7 { (if contrast > 0.25 { '$' } else { '%' }) as u32 }
                        else if l > 0.54 { (if contrast > 0.2 { '*' } else { '+' }) as u32 }
                        else if l > 0.24 { dir_ascii(dir_x, dir_y, l, true) }
                        else if l > 0.12 { ':' as u32 }
                        else { '.' as u32 }
                    }
                    RenderStyleId::Dense => {
                        if contrast > 0.36 && l > 0.24 && l < 0.76 {
                            dir_ascii(dir_x, dir_y, l, false)
                        } else {
                            pick_dither_ascii(RAMP_DENSE, l * 0.9 + 0.08, col, row)
                        }
                    }
                    _ => {
                        if l > 0.88 { '#' as u32 }
                        else if l > 0.74 { (if contrast > 0.18 { '*' } else { '%' }) as u32 }
                        else if l > 0.56 { if contrast > 0.3 { '+' as u32 } else { dir_ascii(dir_x, dir_y, l, true) } }
                        else if l > 0.22 { dir_ascii(dir_x, dir_y, l, true) }
                        else if l > 0.12 { ';' as u32 }
                        else { '.' as u32 }
                    }
                },
                CellRegion::Limbus => {
                    if edge_mag > 0.42 {
                        contour_glyph(-norm_y, norm_x, norm_x, norm_y, l, eff)
                    } else if l > 0.34 {
                        '=' as u32
                    } else {
                        ':' as u32
                    }
                }
                CellRegion::Sclera => {
                    let sl = clamp(l * 0.9, 0.0, 0.92);
                    match eff {
                        RenderStyleId::Etching => (if sl > 0.72 { 'x' } else if sl > 0.48 { if ((col + row) & 1) == 0 { '/' } else { '-' } } else if sl > 0.26 { ':' } else { '.' }) as u32,
                        RenderStyleId::Alphanumeric => pick_dither_ascii(RAMP_SCLERA_ALNUM, sl, col, row),
                        RenderStyleId::Dense => pick_dither_ascii(RAMP_SCLERA_DENSE, sl, col, row),
                        RenderStyleId::Extended => pick_dither_u32(RAMP_SCLERA_EXT, sl, col, row),
                        _ => pick_dither_ascii(RAMP_SCLERA_ASCII, sl, col, row),
                    }
                }
                CellRegion::Skin => {
                    let sk = clamp(l * 0.88, 0.0, 0.92);
                    match eff {
                        RenderStyleId::Etching => (if sk > 0.7 { if ((col.wrapping_sub(row)) & 1) == 0 { '/' } else { '\\' } } else if sk > 0.42 { '-' } else if sk > 0.18 { ':' } else { '.' }) as u32,
                        RenderStyleId::Alphanumeric => pick_dither_ascii(RAMP_SKIN_ALNUM, sk, col, row),
                        RenderStyleId::Dense => pick_dither_ascii(RAMP_SKIN_DENSE, sk, col, row),
                        RenderStyleId::Extended => pick_dither_u32(RAMP_SKIN_EXT, sk, col, row),
                        RenderStyleId::Punctuation => pick_dither_ascii(RAMP_SKIN_PUNCT, sk, col, row),
                        _ => pick_dither_ascii(RAMP_SKIN_ASCII, sk, col, row),
                    }
                }
                CellRegion::MantleRidge => match eff {
                    RenderStyleId::Extended => (if l > 0.72 { '◈' } else if l > 0.44 { '◇' } else { '+' }) as u32,
                    RenderStyleId::Punctuation => (if l > 0.8 { '#' } else if l > 0.58 { '%' } else if l > 0.38 { '*' } else { '+' }) as u32,
                    RenderStyleId::Etching => (if l > 0.68 { '#' } else if l > 0.44 { 'X' } else { '=' }) as u32,
                    RenderStyleId::Alphanumeric => (if l > 0.75 { 'W' } else if l > 0.5 { 'O' } else { 'a' }) as u32,
                    _ => (if l > 0.84 { '#' } else if l > 0.64 { '*' } else if l > 0.44 { '+' } else { '=' }) as u32,
                },
                CellRegion::Sulcus => (if l < 0.1 { ' ' } else if l < 0.22 { '.' } else if l < 0.38 { ':' } else { ';' }) as u32,
                CellRegion::LidMargin => {
                    if edge_mag > 0.42 {
                        contour_glyph(-norm_y, norm_x, norm_x, norm_y, l + 0.15, eff)
                    } else if l > 0.56 {
                        '=' as u32
                    } else if l > 0.3 {
                        '~' as u32
                    } else {
                        ':' as u32
                    }
                }
                _ => match eff {
                    RenderStyleId::Etching => {
                        let ld = clamp(l + (bayer4(col, row) - 0.5) * 0.1, 0.0, 1.0);
                        (if ld > 0.8 { '#' }
                        else if ld > 0.64 { 'X' }
                        else if ld > 0.48 { 'x' }
                        else if ld > 0.34 { if ((col.wrapping_sub(row)) & 1) == 0 { '/' } else { '\\' } }
                        else if ld > 0.2 { '-' }
                        else if ld > 0.1 { ':' }
                        else { '.' }) as u32
                    }
                    RenderStyleId::Alphanumeric => pick_dither_ascii(RAMP_ALNUM, l * 0.84, col, row),
                    RenderStyleId::Extended => pick_dither_u32(RAMP_EXTENDED, l * 0.84, col, row),
                    RenderStyleId::Punctuation => pick_dither_ascii(RAMP_PUNCT, l * 0.82, col, row),
                    RenderStyleId::Dense => pick_dither_ascii(RAMP_DENSE_SMOOTH, l * 0.84, col, row),
                    _ => pick_dither_ascii(RAMP_CLASSIC, l * 0.84, col, row),
                },
            }
        }
    }
}
