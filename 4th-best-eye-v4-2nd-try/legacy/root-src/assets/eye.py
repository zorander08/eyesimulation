#!/usr/bin/env python3
"""
UNCANNY EYE — standalone procedural non-human ocular organism built
strictly from ASCII/terminal characters and ANSI colour. Zero assets,
zero third-party packages.

    python eye.py                                   # truecolor ASCII + veil
    python eye.py --style symbolic --color biolum   # 8 styles x 10 colours
    python eye.py --style etching --color mono --fill void
    python eye.py --emotion suspicion --once        # print 1 frame and exit
    python eye.py --stdin-json                      # drive from an AI agent

Styles:   ascii, dense, symbolic, geometric, hybrid, etching, genome, signal
Colours:  truecolor, 256, 16, mono, amber, cold, biolum, thermal, sanguine, mycelium
Fills:    void (pure ASCII), veil (subtle tinted ground), solid (full ANSI bg)
Emotions: neutral, shock, love, rage, fear, curiosity, focus, disgust,
          sadness, sleepy, suspicion, awe, hunt, dream

Keys:     arrows look · space blink · n third eyelid · e cycle emotion
          g cycle glyph style · c cycle colour · b cycle fill · i iris
          r reading · s sleep/wake · f follow/auto · +/- light · q quit
"""
from __future__ import annotations

import argparse
import json
import math
import os
import random
import re
import sys
import threading
import time

# ---------------------------------------------------------------------------
# Fast math & ordered Bayer dithering
# ---------------------------------------------------------------------------

def clamp(v, a, b):
    return a if v < a else b if v > b else v


def lerp(a, b, t):
    return a + (b - a) * t


def sstep(a, b, x):
    t = clamp((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def gauss(x, s):
    return 0.0 if abs(x) > 3.0 * s else math.exp(-(x * x) / (s * s))


def mix_rgb(c, t_rgb, t):
    if t <= 0.002:
        return c
    k = 1.0 if t >= 1.0 else t
    return [c[0] + (t_rgb[0] - c[0]) * k, c[1] + (t_rgb[1] - c[1]) * k, c[2] + (t_rgb[2] - c[2]) * k]


def hash2(x, y):
    n = (int(x) * 374761393 + int(y) * 668265263) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFFFF) / 4294967295.0


def vnoise(x, y):
    ix, iy = math.floor(x), math.floor(y)
    fx, fy = x - ix, y - iy
    sx, sy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    return lerp(lerp(hash2(ix, iy), hash2(ix + 1, iy), sx),
                lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), sx), sy)


BAYER4 = [((v + 0.5) / 16.0) for v in (0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5)]

# ---------------------------------------------------------------------------
# Palettes (iris, organism mantle, and 10 colour systems)
# ---------------------------------------------------------------------------

IRISES = {
    "ochre": dict(deep=(34, 42, 36), base=(112, 118, 72), light=(204, 198, 128),
                  centre=(206, 124, 52), fleck=(246, 224, 152), limbus=(18, 22, 24)),
    "cephalopod": dict(deep=(22, 46, 52), base=(84, 142, 134), light=(192, 224, 194),
                       centre=(212, 156, 78), fleck=(248, 232, 178), limbus=(14, 24, 30)),
    "glaucous": dict(deep=(28, 44, 66), base=(104, 138, 166), light=(202, 226, 242),
                     centre=(176, 162, 122), fleck=(238, 246, 255), limbus=(16, 24, 38)),
    "amber": dict(deep=(68, 36, 14), base=(196, 122, 38), light=(250, 204, 102),
                  centre=(142, 66, 22), fleck=(255, 240, 178), limbus=(34, 18, 10)),
    "crimson": dict(deep=(48, 14, 18), base=(154, 46, 48), light=(232, 118, 92),
                    centre=(238, 168, 86), fleck=(255, 206, 152), limbus=(24, 8, 12)),
    "violet": dict(deep=(34, 22, 56), base=(122, 92, 168), light=(210, 188, 242),
                   centre=(166, 114, 174), fleck=(244, 226, 255), limbus=(18, 12, 32)),
    "emerald": dict(deep=(18, 48, 34), base=(66, 148, 102), light=(178, 234, 156),
                    centre=(198, 214, 92), fleck=(238, 252, 196), limbus=(12, 28, 20)),
    "albino": dict(deep=(96, 66, 76), base=(182, 154, 162), light=(242, 232, 232),
                   centre=(188, 92, 98), fleck=(255, 248, 246), limbus=(62, 46, 56)),
}

ORG = dict(
    deep=(18, 21, 27), shadow=(52, 56, 68), base=(112, 114, 124), light=(182, 180, 178),
    ridge=(220, 214, 202), sulcus=(44, 34, 46), cilia=(156, 150, 144), chroma=(96, 78, 112),
    sclera=(212, 210, 202), sclera_sh=(96, 104, 118), vein=(146, 72, 86), membrane=(172, 182, 188),
)

COLOR_MODES = ("truecolor", "256", "16", "mono", "amber", "cold", "biolum", "thermal", "sanguine", "mycelium")
GLYPH_STYLES = ("ascii", "dense", "symbolic", "geometric", "hybrid", "etching", "genome", "signal")
FILL_MODES = ("void", "veil", "solid")

# open, wide, skew, lowerLift, tension, pupilSize, aspect, wave, pinch, lobes, lobeAmp, pSkew,
# twist, caustic, flushRGB, flushAmp, tapRGB, tapAmp, veinFlush, memRest, tremor, sacSpd, blinkSlow, biasY
EMOTIONS = {
    "neutral":   (1.00, 1.00,  0.00, 0.06, 0.25, 0.38, 0.94, 0.06, 0.08, 0, 0.00,  0.00,  0.08, 0.65, (148, 138, 128), 0.00, (92, 132, 118),  0.28, 0.18, 0.05, 0.02, 1.00, 1.00,  0.00),
    "shock":     (1.32, 1.08,  0.00, 0.00, 1.15, 0.68, 1.02, 0.00, 0.00, 0, 0.00,  0.00, -0.28, 1.05, (215, 228, 245), 0.34, (185, 212, 232), 0.58, 0.62, 0.00, 0.48, 2.30, 0.58, -0.02),
    "love":      (0.96, 1.04,  0.00, 0.28, 0.08, 0.60, 1.06, 0.04, 0.00, 0, 0.00,  0.00,  0.04, 1.48, (232, 138, 108), 0.38, (216, 136, 98),  0.52, 0.24, 0.02, 0.01, 0.48, 1.85,  0.00),
    "rage":      (0.84, 1.12, -0.18, 0.44, 1.30, 0.34, 0.20, 0.00, 0.92, 0, 0.00,  0.04,  0.48, 1.15, (228, 56, 42),   0.58, (236, 92, 48),   0.65, 1.15, 0.14, 0.82, 2.25, 0.55, -0.05),
    "fear":      (1.18, 0.96,  0.14, 0.12, 0.92, 0.62, 1.26, 0.22, 0.12, 5, 0.07, -0.08, -0.35, 0.42, (112, 168, 206), 0.30, (124, 178, 212), 0.42, 0.52, 0.22, 0.72, 2.10, 0.72, -0.02),
    "curiosity": (1.14, 1.02,  0.06, 0.00, 0.36, 0.46, 0.82, 0.32, 0.14, 0, 0.00,  0.00,  0.26, 1.02, (112, 206, 174), 0.22, (116, 204, 178), 0.46, 0.16, 0.03, 0.04, 1.42, 0.82, -0.02),
    "focus":     (0.88, 1.06,  0.00, 0.24, 0.68, 0.22, 0.92, 0.00, 0.34, 4, 0.04,  0.00,  0.00, 0.78, (212, 198, 152), 0.14, (152, 172, 182), 0.36, 0.14, 0.00, 0.00, 1.65, 0.80,  0.00),
    "disgust":   (0.66, 1.08,  0.72, 0.64, 0.95, 0.28, 0.54, 0.52, 0.45, 3, 0.14,  0.42, -0.58, 0.38, (148, 178, 76),  0.36, (142, 168, 78),  0.26, 0.46, 0.32, 0.18, 0.88, 1.25,  0.10),
    "sadness":   (0.74, 0.94, -0.34, 0.12, 0.12, 0.46, 0.90, 0.08, 0.00, 0, 0.00, -0.05, -0.10, 0.46, (104, 134, 178), 0.32, (96, 128, 172),  0.22, 0.44, 0.12, 0.03, 0.38, 2.10,  0.22),
    "sleepy":    (0.48, 1.00, -0.08, 0.24, 0.05, 0.44, 1.04, 0.04, 0.00, 0, 0.00,  0.00, -0.04, 0.32, (132, 122, 148), 0.22, (108, 102, 132), 0.18, 0.48, 0.18, 0.01, 0.32, 2.75,  0.14),
    "suspicion": (0.68, 1.16, -0.22, 0.48, 0.82, 0.31, 2.38, 0.96, 0.24, 0, 0.00,  0.00,  0.18, 0.62, (204, 162, 78),  0.24, (176, 152, 78),  0.38, 0.28, 0.08, 0.05, 1.35, 0.78,  0.00),
    "awe":       (1.22, 1.04,  0.00, 0.00, 0.32, 0.64, 1.00, 0.00, 0.00, 6, 0.11,  0.00,  0.32, 1.72, (164, 138, 232), 0.42, (158, 198, 246), 0.76, 0.12, 0.00, 0.02, 0.35, 2.20, -0.14),
    "hunt":      (1.16, 1.10,  0.00, 0.14, 1.08, 0.36, 0.15, 0.00, 1.00, 0, 0.00,  0.00,  0.22, 1.25, (224, 184, 64),  0.30, (188, 236, 112), 0.85, 0.34, 0.00, 0.08, 2.50, 0.45, -0.02),
    "dream":     (0.00, 0.96,  0.00, 0.20, 0.08, 0.50, 1.00, 0.00, 0.00, 0, 0.00,  0.00,  0.00, 0.40, (118, 126, 178), 0.20, (118, 132, 188), 0.30, 0.12, 0.00, 0.02, 1.60, 3.00, -0.14),
}

# ---------------------------------------------------------------------------
# Semantic glyph ramps & colour transformers
# ---------------------------------------------------------------------------

RAMPS = {
    "ascii": " .,:;-~=+*ox#%&@$",
    "dense": " .'`\",:;!i~+_-^c*vnuxrjzoae=s#%&MWB8@$",
    "symbolic": " .'`^\",:;~-_!+*=^$%&@#",
    "geometric": " ·.:-=+*oO◇◈◆△▽○●",
    "hybrid": " ·.,:;~-≈=+*o#%$&@",
    "etching": " .',:;~-_/\\|=+xX#",
    "genome": " .,:;acgt~-+*ACGT#%@",
    "signal": " .,:;-0123456789=+*ABCDEF#@",
}
SCLERA_RAMP = " .',:;~-=+*o"


def pick_dither(ramp, t, col, row):
    n = len(ramp)
    d = (BAYER4[((row & 3) << 2) | (col & 3)] - 0.5) * (0.9 / n)
    return ramp[int(clamp(t + d, 0.0, 0.9999) * n)]


def dir_glyph(dx, dy, lum):
    ax, ay = abs(dx), abs(dy)
    if ay > ax * 2.35:
        return "#" if lum > 0.78 else "!" if lum > 0.56 else "|" if lum > 0.22 else ":"
    if ax > ay * 2.35:
        return "=" if lum > 0.78 else "~" if lum > 0.52 else "-" if lum > 0.2 else "."
    return "\\" if dx * dy > 0 else "/"


def contour_glyph(nx, ny, lum, style):
    tx, ty = -ny, nx
    ax, ay = abs(tx), abs(ty)
    if style == "geometric":
        if ay > ax * 2.2:
            return "⟨" if nx < 0 else "⟩"
        return "─" if ax > ay * 2.2 else ("\\" if tx * ty > 0 else "/")
    if ay > ax * 2.15:
        if nx < -0.35:
            return "{" if lum > 0.6 else "(" if lum > 0.34 else "<"
        if nx > 0.35:
            return "}" if lum > 0.6 else ")" if lum > 0.34 else ">"
        return "|"
    if ax > ay * 2.4:
        return "=" if lum > 0.64 else ("^" if ny < -0.35 else "_")
    return "\\" if tx * ty > 0 else "/"


def sample_grad(stops, t):
    x = clamp(t, 0.0, 1.0) * (len(stops) - 1)
    i = min(len(stops) - 2, int(x))
    f = x - i
    a, b = stops[i], stops[i + 1]
    return (int(a[0] + (b[0] - a[0]) * f), int(a[1] + (b[1] - a[1]) * f), int(a[2] + (b[2] - a[2]) * f))


COLD_G = ((10, 18, 26), (38, 68, 84), (92, 138, 146), (178, 212, 212), (238, 250, 248))
BIO_B = ((10, 12, 34), (38, 26, 86), (76, 52, 136), (132, 118, 196), (214, 218, 252))
BIO_I = ((14, 26, 68), (18, 138, 168), (92, 255, 224), (228, 255, 206))
THERM_G = ((12, 6, 38), (88, 14, 112), (194, 34, 72), (255, 126, 28), (255, 244, 188))
SANG_G = ((22, 10, 12), (84, 24, 30), (164, 58, 52), (218, 152, 122), (248, 232, 214))
MYC_G = ((16, 22, 14), (58, 74, 44), (128, 146, 72), (214, 212, 122), (248, 246, 214))
ANSI16 = ((0, 0, 0), (170, 0, 0), (0, 170, 0), (170, 85, 0), (0, 0, 170), (170, 0, 170), (0, 170, 170),
          (170, 170, 170), (85, 85, 85), (255, 85, 85), (85, 255, 85), (255, 255, 85),
          (85, 85, 255), (255, 85, 255), (85, 255, 255), (255, 255, 255))
CUBE = (0, 95, 135, 175, 215, 255)


def map_colour(r, g, b, mode, is_iris, is_spec, is_bg, col, row):
    lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255.0, 0.0, 1.0)
    if mode in ("truecolor", "256", "16"):
        if mode == "16" and not is_bg:
            d = (BAYER4[((row & 3) << 2) | (col & 3)] - 0.5) * 44
            return (int(clamp(r + d, 0, 255)), int(clamp(g + d, 0, 255)), int(clamp(b + d, 0, 255)))
        if mode == "16" and is_bg:
            return (int(clamp(r * 0.6, 0, 255)), int(clamp(g * 0.6, 0, 255)), int(clamp(b * 0.6, 0, 255)))
        return (int(clamp(r, 0, 255)), int(clamp(g, 0, 255)), int(clamp(b, 0, 255)))
    if mode == "mono":
        s = lum * (0.85 if is_bg else 1.0)
        return (int(242 * s), int(240 * s), int(234 * s))
    if mode == "amber":
        return (int(255 * min(1.0, lum * 1.08)), int(178 * lum ** 1.08), int(64 * lum ** 1.55))
    if mode == "cold":
        return sample_grad(COLD_G, lum)
    if mode == "biolum":
        if is_spec and not is_bg:
            return (215, 250, 246)
        return sample_grad(BIO_I if is_iris else BIO_B, lum * (1.15 if is_iris else 1.0))
    if mode == "thermal":
        h = 1.0 if (is_spec and not is_bg) else clamp(lum * (1.15 if is_iris else 0.85) + (0.12 if is_iris else 0.0), 0.0, 1.0)
        return sample_grad(THERM_G, h)
    if mode == "sanguine":
        return sample_grad(SANG_G, lum)
    return sample_grad(MYC_G, lum)


def ansi_seq(rgb, bg, mode):
    r, g, b = rgb
    if mode == "16":
        best = min(range(16), key=lambda k: (r - ANSI16[k][0]) ** 2 * 0.3 + (g - ANSI16[k][1]) ** 2 * 0.59 + (b - ANSI16[k][2]) ** 2 * 0.11)
        code = (40 if bg else 30) + best if best < 8 else (92 if bg else 82) + best
        return f"\x1b[{code}m"
    if mode == "256":
        ni = lambda v: 0 if v < 48 else 1 if v < 115 else min(5, (v - 35) // 40)
        ri, gi, bi = ni(r), ni(g), ni(b)
        idx = 16 + 36 * ri + 6 * gi + bi
        return f"\x1b[{48 if bg else 38};5;{idx}m"
    return f"\x1b[{48 if bg else 38};2;{r};{g};{b}m"


# ---------------------------------------------------------------------------
# Anatomy & renderer
# ---------------------------------------------------------------------------

def _bn(a, b):
    t = a / (a + b)
    return t ** a * (1 - t) ** b


NU, NL, NC = _bn(0.96, 1.14), _bn(1.08, 0.98), _bn(0.94, 1.0)
IRIS_R, IRIS_D = 0.62, 0.88

_r = random.Random(7717)
FILAMENTS = [(a + (_r.random() - 0.5) * 0.06, (0.28 + _r.random() * 0.44) * (0.55 + 0.9 * abs(math.cos(a))),
              _r.random() * math.tau, 0.45 + _r.random() * 0.65, (_r.random() - 0.5) * 1.05, 0.72 + _r.random() * 0.28)
             for a in (-3.02, -2.76, -2.4, -1.8, -1.25, -0.7, -0.35, -0.06, 0.18, 0.46, 0.85, 2.1, 2.58, 2.86)]
_r = random.Random(3109)
CILIA = [(i / 48 * math.tau, (0.08 + _r.random() * 0.14), (_r.random() - 0.5) * 0.5, 0.65 + _r.random() * 0.35)
         for i in range(48)]
_r = random.Random(1977)
CRYPTS = [(math.cos(a) * rad, math.sin(a) * rad, 0.04 + _r.random() * 0.08, 0.45 + _r.random() * 0.5)
          for a, rad in ((_r.random() * math.tau, 0.3 + 0.62 * _r.random()) for _ in range(28))]


def mantle_r(theta, prof, t, breath):
    c, s = math.cos(theta), math.sin(theta)
    rx = 1.46 * (0.9 + 0.1 * prof[1]) * breath
    ry = 0.99 * (0.94 + 0.06 * clamp(prof[0], 0.5, 1.2)) * breath
    base = (rx * ry) / math.sqrt(ry * ry * c * c + rx * rx * s * s)
    lat = abs(c) ** 4.2 * 0.28 * (1.06 if c > 0 else 0.96)
    return base + lat + 0.03 * math.sin(theta * 3 + 0.55) + 0.018 * math.cos(theta * 2 - 0.25 + prof[2] * 0.7) + 0.012 * math.sin(theta * 5 + t * 0.35)


def pupil_field(un, vn, theta, base_sz, prof, t):
    u, v = un, vn
    if abs(prof[11]) > 0.002:
        cs, sn = math.cos(prof[11]), math.sin(prof[11])
        u, v = un * cs + vn * sn, -un * sn + vn * cs
    k = clamp(prof[6], 0.12, 2.8)
    rx = clamp(base_sz * k ** 0.68, 0.04, 0.82)
    ry = clamp(base_sz / k ** 0.56, 0.055, 0.86)
    if k < 0.35 and prof[8] > 0.4:
        sb = (0.35 - k) / 0.23
        ry = clamp(ry + sb * 0.22, 0.22, 0.88)
        rx = clamp(rx * (1 - sb * 0.24), 0.034, 0.52)
    vw, ryl = v, ry
    if prof[7] > 0.004:
        w = prof[7]
        vw += w * 0.145 * math.cos(u * 8.4) * math.exp(-u * u * 0.55)
        ryl *= 1 - w * 0.3 * (0.45 + 0.55 * math.exp(-u * u * 4.5))
    exp = lerp(2.0, 1.12, clamp(prof[8], 0.0, 1.0))
    au, av = abs(u) / max(0.025, rx), abs(vw) / max(0.025, ryl)
    d = math.sqrt(au * au + av * av) if exp == 2.0 else (au ** exp + av ** exp) ** (1.0 / exp)
    if prof[10] > 0.002 and prof[9] > 0:
        d /= 1 + prof[10] * math.cos(theta * prof[9] + math.sin(t * 0.7) * 0.22)
    return d


class Renderer:
    def __init__(self, cols, rows, aspect=2.0):
        self.cols, self.rows, self.aspect = cols, rows, aspect
        self.scale = min(cols / 4.2, rows * aspect / 2.65)
        n = cols * rows
        self.static = []
        for r in range(rows):
            y = (r + 0.5 - rows * 0.5) * aspect / self.scale
            for c in range(cols):
                x = (c + 0.5 - cols * 0.5) / self.scale
                rad = math.hypot(x, y)
                th = math.atan2(y, x)
                self.static.append((x, y, rad, th, math.cos(th), math.sin(th),
                                    vnoise(x * 2.8 + 5.1, y * 2.8 + 11.3),
                                    vnoise(x * 4.0 + 19.3, y * 4.0 + 7.7),
                                    hash2(c * 3 + 11, r * 7 + 5)))
        self.strands = {}

    def shade(self, pose, style, color_mode, fill_mode, iris_name):
        iris = IRISES[iris_name]
        prof = pose["prof"]
        yaw, pitch = pose["yaw"], pose["pitch"]
        breath = 1.0 + pose["breath"] * 0.018
        t = pose["t"]
        f = (math.sin(yaw) * math.cos(pitch), math.sin(pitch), math.cos(yaw) * math.cos(pitch))
        ra = (math.cos(yaw), 0.0, -math.sin(yaw))
        da = (f[1] * ra[2] - f[2] * ra[1], f[2] * ra[0] - f[0] * ra[2], f[0] * ra[1] - f[1] * ra[0])

        # Rasterise outer cilia & trailing drift-filaments into sparse dict
        self.strands.clear()
        flare = clamp(0.2 + prof[4] * 0.75, 0.0, 1.3)
        for th, length, bend, wt in CILIA:
            mr = mantle_r(th, prof, t, breath) * 0.98
            rx, ry = math.cos(th) * mr, math.sin(th) * mr
            L = length * (0.72 + flare * 0.6)
            da_ = th + bend * (1 - flare * 0.4) + math.sin(t * 1.4 + th * 7) * 0.14
            ux, uy = math.cos(da_), math.sin(da_)
            for s in range(1, 8):
                u = s / 7
                x, y = rx + ux * L * u, ry + uy * L * u
                c = round(self.cols * 0.5 + x * self.scale - 0.5)
                r = round(self.rows * 0.5 + y * self.scale / self.aspect - 0.5)
                if 0 <= c < self.cols and 0 <= r < self.rows:
                    idx = r * self.cols + c
                    a = wt * (1 - u * 0.78)
                    if idx not in self.strands or a > self.strands[idx][0]:
                        self.strands[idx] = (a, ux, uy)
        for th, length, ph, freq, crv, wt in FILAMENTS:
            mr = mantle_r(th, prof, t, breath) * 0.99
            ca, sa = math.cos(th), math.sin(th)
            rx, ry = ca * mr, sa * mr
            L = length * (0.85 + flare * 0.38)
            px, py = rx, ry
            for s in range(1, 18):
                u = s / 17
                perp = math.sin(t * freq + ph - u * 3.6) * (0.04 + u * 0.08) + crv * u * u * 0.25
                x, y = rx + ca * L * u - sa * perp, ry + sa * L * u + ca * perp
                c = round(self.cols * 0.5 + x * self.scale - 0.5)
                r = round(self.rows * 0.5 + y * self.scale / self.aspect - 0.5)
                if 0 <= c < self.cols and 0 <= r < self.rows:
                    idx = r * self.cols + c
                    a = wt * (1 - u * 0.88)
                    if idx not in self.strands or a > self.strands[idx][0]:
                        self.strands[idx] = (a, x - px, y - py)
                px, py = x, y

        # Per-column aperture profile
        lx, rx = -1.12 * prof[1] * breath, 1.16 * prof[1] * breath
        span = max(0.2, rx - lx)
        col_ap = []
        lid_follow = pitch * 0.44 if pitch > 0 else pitch * 0.22
        open_ = max(0.0, prof[0])
        u_amp = max(0.08, 0.61 * open_ * breath - lid_follow)
        l_amp = max(0.08, 0.54 * (0.76 + 0.24 * open_) * breath - prof[3] * 0.22 + pitch * 0.14)
        for c in range(self.cols):
            x = (c + 0.5 - self.cols * 0.5) / self.scale
            tc = (x - lx) / span
            if 0 < tc < 1:
                su = tc ** 0.96 * (1 - tc) ** 1.14 / NU
                sl = tc ** 1.08 * (1 - tc) ** 0.98 / NL
                sc = tc ** 0.94 * (1 - tc) / NC
                mid = lerp(0.038 + prof[2] * 0.08, -0.022 - prof[2] * 0.08, tc) - 0.018 * math.sin(math.pi * tc)
                uo = mid - u_amp * su * (1 + prof[2] * (tc - 0.5) * 0.55)
                lo = mid + l_amp * sl * (1 - prof[2] * (tc - 0.5) * 0.4)
                cl = mid + 0.05 * math.sin(math.pi * tc) ** 0.85
                col_ap.append((True, lerp(cl, uo, pose["lid"]), lerp(cl + 0.005, lo, pose["lid"] ** 0.72),
                               mid - 0.8 * sc, mid + 0.72 * sc, su, sl, mid))
            else:
                col_ap.append((False, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0))

        # Angular mantle LUT (128 samples)
        lut = [mantle_r(i / 128 * math.tau, prof, t, breath) for i in range(128)]
        ramp = RAMPS[style]
        light = (-0.47, -0.52, 0.71)
        half = (-0.25, -0.28, 0.92)
        flush, f_amp, tap, tap_amp = prof[14], prof[15], prof[16], prof[17]
        cells = []
        expo = pose["expo"]
        edge_band = max(0.03, self.aspect / self.scale * 1.1)

        for idx, (x, y, rad, th, ca, sa, p_noise, grain, ch) in enumerate(self.static):
            row, col = divmod(idx, self.cols)
            outer = lut[int(((th / math.tau) % 1.0) * 128) & 127] if rad < 2.25 else 1.0
            ub = rad / outer
            in_x, up, lo, uc, lc, su, sl, mid = col_ap[col]
            in_eye = in_x and pose["lid"] > 0.03 and up < y < lo

            if ub > 1.015 and not in_eye:
                st = self.strands.get(idx)
                if st and st[0] > 0.12:
                    a = st[0] * clamp(1 - (ub - 1.0) * 1.1, 0.25, 1.0)
                    rgb = mix_rgb(list(ORG["cilia"]), flush, f_amp * 0.35)
                    fg = map_colour(rgb[0] * (0.45 + 0.75 * a), rgb[1] * (0.45 + 0.75 * a), rgb[2] * (0.45 + 0.75 * a),
                                    color_mode, False, False, False, col, row)
                    cells.append((dir_glyph(st[1], st[2], a * 0.7), fg, None))
                else:
                    cells.append((" ", (0, 0, 0), None))
                continue

            is_iris = False
            is_spec = False
            bg_f = 0.0
            if in_eye:
                du, dl = y - up, lo - y
                nx, ny = clamp(x / 1.18, -0.98, 0.98), clamp(y / 1.02, -0.98, 0.98)
                nz = math.sqrt(max(0.06, 1 - nx * nx * 0.72 - ny * ny * 0.62))
                sh = clamp(0.56 + 0.38 * max(0.0, nx * light[0] + ny * light[1] + nz * light[2])
                           - 0.58 * math.exp(-du / 0.18) - 0.28 * math.exp(-dl / 0.11)
                           - 0.36 * sstep(0.58, 1.16, abs(x)), 0.14, 0.94)
                rgb = [v * sh for v in ORG["sclera"]]
                rgb = mix_rgb(rgb, ORG["sclera_sh"], clamp((0.85 - sh) * 0.68, 0, 0.72))
                rgb = mix_rgb(rgb, ORG["vein"], clamp(sstep(0.62, 1.14, abs(x)) * (0.3 + prof[18] * 0.4), 0, 0.6))
                rgb = mix_rgb(rgb, flush, f_amp * 0.14)
                lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255.0
                glyph = pick_dither(SCLERA_RAMP, lum * 0.9, col, row)
                bg_f = 0.22

                z = (IRIS_D - f[0] * x - f[1] * y) / max(0.24, f[2])
                px, py, pz = x - f[0] * IRIS_D, y - f[1] * IRIS_D, z - f[2] * IRIS_D
                ia = px * ra[0] + py * ra[1] + pz * ra[2]
                ib = px * da[0] + py * da[1] + pz * da[2]
                rr = math.hypot(ia, ib)
                rn = rr / IRIS_R
                if rn < 1.02:
                    is_iris = True
                    it = math.atan2(ib, ia)
                    pf = pupil_field(ia / IRIS_R, ib / IRIS_R, it, pose["pupil"], prof, t)
                    lsh = clamp(1 - 0.56 * math.exp(-du / 0.18) - 0.16 * math.exp(-dl / 0.08), 0.22, 1.0)
                    if pf < 1.0:
                        tap_v = gauss(math.hypot(ia / IRIS_R - 0.06, ib / IRIS_R - 0.14), 0.36) * tap_amp * lsh
                        rgb = mix_rgb([6.0, 6.0, 8.0], tap, tap_v * 0.6)
                        if pf > 0.86:
                            glyph = contour_glyph(-math.cos(it), -math.sin(it), 0.38, style)
                            rgb = mix_rgb(rgb, iris["centre"], 0.28 * lsh)
                        else:
                            glyph = "." if tap_v > 0.22 else " "
                        bg_f = 0.0
                    else:
                        tr = clamp((pf - 1.0) / ((pf - 1.0) + max(0.001, 1.0 - rn) * 0.85), 0.0, 1.0)
                        ica, isa = (ia / rr, ib / rr) if rr > 1e-5 else (1.0, 0.0)
                        th_ = it + prof[12] * (1 - tr * 0.65) + 0.05 * math.sin(it * 5 + tr * 5)
                        rgb = mix_rgb(mix_rgb(list(iris["centre"]), iris["base"], sstep(0.08, 0.56, tr)),
                                      iris["deep"], sstep(0.68, 1.0, tr) * 0.58)
                        fib = math.sin(th_ * 54 + 2.8 * math.sin(it * 8 + tr * 7)) * 0.55 + math.sin(th_ * 22 - tr * 5) * 0.45
                        rgb = mix_rgb(rgb, iris["light"], fib * 0.72) if fib > 0 else mix_rgb(rgb, iris["deep"], -fib * 0.68)
                        col_r = 0.38 + 0.045 * math.sin(it * 19)
                        rgb = mix_rgb(rgb, iris["light"], gauss(tr - col_r, 0.042) * 0.48)
                        for cx_, cy_, cr_, cs_ in CRYPTS:
                            d = math.hypot(ica * tr - cx_, isa * tr - cy_) / cr_
                            if d < 1:
                                rgb = mix_rgb(rgb, iris["deep"], (1 - d) * cs_ * 0.85)
                        rgb = mix_rgb(rgb, flush, f_amp * (0.28 + 0.2 * max(0.0, fib)))
                        caustic = clamp(ica * 0.65 + isa * 0.76, 0.0, 1.0) ** 2.2 * gauss(tr - 0.54, 0.34) * prof[13] * 0.55
                        if caustic > 0.01:
                            rgb = [rgb[k] + (iris["fleck"][k] * 0.72 + flush[k] * 0.28) * caustic for k in range(3)]
                        rgb = mix_rgb(rgb, iris["limbus"], sstep(0.84, 0.995, rn) * 0.92)
                        rgb = [v * (0.98 + 0.18 * clamp(-(ica + isa) * 0.65, -1, 1)) * lsh for v in rgb]
                        lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255.0
                        if 0.935 < rn < 1.01:
                            glyph = contour_glyph(ica, isa, lum, style)
                        elif style == "genome":
                            glyph = "ACGTacgt"[(col * 3 + row * 5) & 3 + (4 if lum < 0.6 else 0)]
                        elif style == "signal":
                            glyph = "0123456789ABCDEF"[int(clamp(lum, 0, 0.99) * 16)]
                        else:
                            glyph = "#" if lum > 0.86 else "*" if lum > 0.7 else dir_glyph(ra[0] * ia + da[0] * ib, ra[1] * ia + da[1] * ib, lum)
                        bg_f = 0.34

                # Translucent nictitating membrane
                if pose["mem"] > 0.02:
                    pos = (x + y * 0.24 + 1.12) / 2.24
                    de = pose["mem"] * 1.16 - 0.08 * math.sin(y * 3.8 + t) - pos
                    if de > -0.04:
                        veil = sstep(-0.04, 0.14, de)
                        rgb = mix_rgb(rgb, ORG["membrane"], veil * 0.58)
                        if veil > 0.35:
                            glyph = "%" if de < 0.04 else "/" if veil > 0.6 else ";"

                # Corneal dome catchlight (strictly inside Rc=0.64)
                cdx, cdy = x - f[0] * 0.46, y - f[1] * 0.46
                cd = math.hypot(cdx, cdy)
                if cd < 0.64:
                    w = 1 - sstep(0.76, 0.98, cd / 0.64)
                    Nx, Ny, Nz = cdx / 0.64, cdy / 0.64, math.sqrt(max(0.0, 0.64 * 0.64 - cd * cd)) / 0.64
                    sd = max(0.0, Nx * half[0] + Ny * half[1] + Nz * half[2])
                    rxr, ryr = 2 * Nz * Nx, 2 * Nz * Ny
                    win = (1 - sstep(0.08, 0.145, abs(rxr + 0.54))) * (1 - sstep(0.13, 0.21, abs(ryr + 0.46))) * 0.62 * w
                    hi = (sd ** 280 * 1.4 + win) * (1 - pose["mem"] * 0.5)
                    if hi > 0.28:
                        rgb = mix_rgb(rgb, (255, 252, 244), clamp(hi, 0, 0.98))
                        glyph = "@" if hi > 0.8 else "#" if hi > 0.6 else "%" if hi > 0.42 else "*"
                        is_spec = True
                        bg_f = 0.14
            else:
                dome = clamp(ub, 0.0, 1.0)
                nx, ny = ca * dome * 0.88, sa * dome * 0.88
                nz = math.sqrt(max(0.08, 1 - nx * nx - ny * ny))
                pleat = math.sin(th * 30 + p_noise * 1.4)
                pmask = sstep(0.42, 0.74, ub) * (1 - sstep(0.88, 1.0, ub))
                key = max(0.0, nx * light[0] + ny * light[1] + nz * light[2])
                rim = max(0.0, 1 - nz) ** 1.8 * 0.58
                sh = 0.26 + 0.62 * key + rim + pleat * pmask * (0.1 + prof[4] * 0.16)
                sh += gauss(ub - 0.84, 0.075) * 0.15 - gauss(ub - 0.71, 0.055) * 0.2
                if in_x and uc <= y <= up:
                    p_ = clamp((y - uc) / max(0.03, up - uc), 0, 1)
                    bulge = gauss(math.hypot((x - f[0] * 0.46) / 0.62, (p_ - 0.52) / 0.62), 1)
                    sh += clamp(su * 1.9, 0, 1) * (-0.08 + 0.18 * math.sin(math.pi * p_) - 0.2 * p_ ** 3 + 0.14 * bulge)
                elif in_x and lo <= y <= lc:
                    p_ = clamp((y - lo) / max(0.03, lc - lo), 0, 1)
                    sh += clamp(sl * 1.9, 0, 1) * (0.14 * math.sin(math.pi * clamp(p_ * 1.12, 0, 1)) - 0.12 * p_)
                sh *= 0.45 + 0.55 * (1 - sstep(0.84, 1.01, ub))
                sh = clamp(sh + (grain - 0.5) * 0.14, 0.0, 1.15)
                if sh < 0.42:
                    rgb = mix_rgb(list(ORG["deep"]), ORG["shadow"], sh / 0.42)
                elif sh < 0.78:
                    rgb = mix_rgb(list(ORG["shadow"]), ORG["base"], (sh - 0.42) / 0.36)
                else:
                    rgb = mix_rgb(list(ORG["base"]), ORG["light"], clamp((sh - 0.78) / 0.36, 0, 1))
                rgb = mix_rgb(rgb, ORG["chroma"], clamp((p_noise - 0.48) * 0.7, 0, 0.45))
                rgb = mix_rgb(rgb, flush, f_amp * (0.16 + max(0.0, p_noise - 0.45) * 0.6))
                if in_x and (0 <= up - y < 0.04 or 0 <= y - lo < 0.04):
                    rgb = mix_rgb(rgb, ORG["deep"], 0.72)
                lum = clamp((0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255.0 * expo, 0.0, 1.0)
                if abs(outer - rad) < edge_band * 0.42:
                    glyph = contour_glyph(ca, sa, lum, style)
                else:
                    glyph = pick_dither(ramp, lum * 0.84, col, row)
                bg_f = 0.2

            fg_s = 1.24 if fill_mode == "void" else 1.16 if fill_mode == "veil" else (1.3 if is_iris else 0.78)
            fg_a = 14 if fill_mode == "void" else 8
            fg = map_colour(rgb[0] * fg_s * expo + fg_a, rgb[1] * fg_s * expo + fg_a, rgb[2] * fg_s * expo + fg_a,
                            color_mode, is_iris, is_spec, False, col, row)
            bg_s = 0.0 if fill_mode == "void" else bg_f if fill_mode == "veil" else bg_f * 2.6
            bg = (map_colour(rgb[0] * bg_s * expo, rgb[1] * bg_s * expo, rgb[2] * bg_s * expo,
                             color_mode, is_iris, is_spec, True, col, row) if bg_s > 0.025 else None)
            cells.append((glyph, fg, bg))
        return cells


# ---------------------------------------------------------------------------
# Autonomous creature state + smooth emotion transitions
# ---------------------------------------------------------------------------

class Creature:
    def __init__(self, emotion="neutral", intensity=0.9):
        self.t = 0.0
        self.emotion = emotion if emotion in EMOTIONS else "neutral"
        self.intensity = intensity
        self.mode = "follow"
        self.light = 0.56
        self.prof = list(EMOTIONS["neutral"])
        self.yaw = self.pitch = self.vy = self.vp = 0.0
        self.ty = self.tp = 0.0
        self.cursor, self.cursor_at = None, -20.0
        self.manual_until, self.manual = 0.0, (0.0, 0.0)
        self.next_fix, self.next_blink, self.next_mem = 1.0, 2.5, 6.0
        self.b_phase, self.b_t, self.b_lid = "idle", 0.0, 1.0
        self.b_dur = (0.09, 0.04, 0.22)
        self.m_phase, self.m_t, self.m_val = "idle", 0.0, 0.0
        self.pupil, self.sleep = 0.38, 0.0

    def blink(self, slow=1.0):
        if self.b_phase != "idle":
            return
        self.b_phase, self.b_t = "closing", 0.0
        s = slow * self.prof[22] * random.uniform(0.84, 1.2)
        self.b_dur = (random.uniform(0.065, 0.1) * math.sqrt(s), random.uniform(0.015, 0.06) * s, random.uniform(0.14, 0.26) * s)

    def nictitate(self):
        if self.m_phase == "idle":
            self.m_phase, self.m_t = "in", 0.0

    def look(self, yaw, pitch, dur=2.4):
        self.manual = (clamp(yaw, -0.7, 0.7), clamp(pitch, -0.45, 0.45))
        self.manual_until = self.t + dur

    def update(self, dt):
        dt = clamp(dt, 0.001, 0.05)
        self.t += dt
        base, tgt = EMOTIONS["neutral"], EMOTIONS.get(self.emotion, EMOTIONS["neutral"])
        w = 0.0 if self.emotion == "neutral" else self.intensity
        alpha = 1 - math.exp(-dt / (0.14 if self.emotion in ("shock", "rage", "hunt") else 0.48))
        for k in range(len(self.prof)):
            if isinstance(base[k], tuple):
                want = tuple(lerp(base[k][j], tgt[k][j], w) for j in range(3))
                self.prof[k] = tuple(self.prof[k][j] + (want[j] - self.prof[k][j]) * alpha for j in range(3))
            elif k == 9:
                self.prof[k] = tgt[k] if w > 0.1 and tgt[10] > 0 else base[k]
            else:
                want = lerp(base[k], tgt[k], w)
                self.prof[k] += (want - self.prof[k]) * alpha
        self.sleep += ((1.0 if self.emotion == "dream" else 0.0) - self.sleep) * (1 - math.exp(-dt / 0.6))
        gr = lambda: (random.random() + random.random() + random.random()) / 1.5 - 1

        if self.emotion == "dream":
            if self.t >= self.next_fix:
                self.ty, self.tp = gr() * 0.58, gr() * 0.3
                self.next_fix = self.t + (random.uniform(0.14, 0.5) if random.random() < 0.6 else random.uniform(2, 5.5))
        elif self.t < self.manual_until:
            self.ty, self.tp = self.manual
        elif self.mode == "reading":
            if self.t >= self.next_fix:
                self.ty = -0.52 + ((int(self.t * 3.5) % 8) / 7.0) * 1.04
                self.tp = -0.02 + ((int(self.t * 0.45) % 5) * 0.07)
                self.next_fix = self.t + random.uniform(0.18, 0.38)
        elif self.mode == "follow" and self.cursor and self.t - self.cursor_at < 3.4:
            self.ty, self.tp = self.cursor
        elif self.t >= self.next_fix:
            self.ty, self.tp = clamp(gr() * 0.55, -0.7, 0.7), clamp(gr() * 0.3 + self.prof[23], -0.45, 0.45)
            self.next_fix = self.t + random.uniform(0.5, 3.2) / (0.6 + self.prof[20] * 2.5)

        k = 460.0 * clamp(self.prof[21], 0.3, 2.6)
        c = 2 * math.sqrt(k) * 0.9
        self.vy += (k * (self.ty - self.yaw) - c * self.vy) * dt
        self.vp += (k * (self.tp - self.pitch) - c * self.vp) * dt
        self.yaw += self.vy * dt
        self.pitch += self.vp * dt

        if self.b_phase == "idle" and self.sleep < 0.5 and self.t >= self.next_blink:
            self.blink()
            self.next_blink = self.t + 2.0 + 6.0 * random.random() ** 1.5
        if self.b_phase != "idle":
            self.b_t += dt
            cl, ho, op = self.b_dur
            if self.b_phase == "closing":
                p = clamp(self.b_t / cl, 0, 1)
                self.b_lid = 1 - sstep(0, 1, p)
                if p >= 1:
                    self.b_phase, self.b_t = "hold", 0.0
            elif self.b_phase == "hold":
                if self.b_t >= ho:
                    self.b_phase, self.b_t = "opening", 0.0
            else:
                p = clamp(self.b_t / op, 0, 1)
                self.b_lid = sstep(0, 1, p)
                if p >= 1:
                    self.b_phase, self.b_lid = "idle", 1.0

        if self.m_phase == "idle" and self.sleep < 0.45 and self.t >= self.next_mem:
            self.nictitate()
            self.next_mem = self.t + random.uniform(5.5, 16.0)
        if self.m_phase != "idle":
            self.m_t += dt
            if self.m_phase == "in":
                p = clamp(self.m_t / 0.15, 0, 1)
                self.m_val = sstep(0, 1, p)
                if p >= 1:
                    self.m_phase, self.m_t = "out", 0.0
            else:
                p = clamp(self.m_t / 0.34, 0, 1)
                self.m_val = 1 - sstep(0, 1, p)
                if p >= 1:
                    self.m_phase, self.m_val = "idle", 0.0

        goal = clamp(self.prof[5] + lerp(0.1, -0.09, self.light ** 0.8), 0.13, 0.74)
        self.pupil += (goal - self.pupil) * (1 - math.exp(-dt / (0.2 if goal < self.pupil else 0.55)))
        lid = clamp(self.b_lid * (1 - self.sleep), 0, 1)
        tr = self.prof[20] * 0.01
        return dict(t=self.t, prof=self.prof, yaw=self.yaw + math.sin(self.t * 53) * tr,
                    pitch=self.pitch + math.cos(self.t * 61) * tr - (1 - lid) * 0.09,
                    lid=lid, mem=max(self.prof[19], self.m_val), pupil=self.pupil,
                    breath=math.sin(self.t * 0.72), expo=0.74 + self.light * 0.42)


# ---------------------------------------------------------------------------
# Diff-based terminal output & CLI entry point
# ---------------------------------------------------------------------------

class Screen:
    def __init__(self):
        self.prev = None

    def draw(self, cells, cols, mode, out):
        parts, last_code, cur = [], "", None
        for idx, cell in enumerate(cells):
            if self.prev is not None and idx < len(self.prev) and self.prev[idx] == cell:
                continue
            r, c = divmod(idx, cols)
            if cur != (r, c):
                parts.append(f"\x1b[{r + 1};{c + 1}H")
            g, fg, bg = cell
            code = ("\x1b[49m" if bg is None else ansi_seq(bg, True, mode)) + ansi_seq(fg, False, mode)
            if code != last_code:
                parts.append(code)
                last_code = code
            parts.append(g)
            cur = (r, c + 1)
        self.prev = cells
        if parts:
            out.write("".join(parts) + "\x1b[0m")
            out.flush()


def enable_windows_vt():
    try:
        import ctypes
        k = ctypes.windll.kernel32
        for hid, flag in ((-11, 0x0004), (-10, 0x0200)):
            h = k.GetStdHandle(hid)
            m = ctypes.c_uint32()
            if k.GetConsoleMode(h, ctypes.byref(m)):
                k.SetConsoleMode(h, m.value | flag)
    except Exception:
        pass


def main():
    ap = argparse.ArgumentParser(description="UNCANNY EYE — standalone ASCII terminal organism")
    ap.add_argument("--style", choices=GLYPH_STYLES, default="ascii")
    ap.add_argument("--color", choices=COLOR_MODES, default="truecolor")
    ap.add_argument("--fill", choices=FILL_MODES, default="veil")
    ap.add_argument("--iris", choices=list(IRISES), default="ochre")
    ap.add_argument("--emotion", choices=list(EMOTIONS), default="neutral")
    ap.add_argument("--intensity", type=float, default=0.9)
    ap.add_argument("--once", action="store_true", help="render a single frame and exit")
    ap.add_argument("--stdin-json", action="store_true", help="read newline-delimited JSON commands from stdin")
    args = ap.parse_args()

    creature = Creature(args.emotion, clamp(args.intensity, 0.0, 1.0))
    si, ci, fi, ii = GLYPH_STYLES.index(args.style), COLOR_MODES.index(args.color), FILL_MODES.index(args.fill), list(IRISES).index(args.iris)
    em_names = list(EMOTIONS)
    ei = em_names.index(creature.emotion)
    iris_names = list(IRISES)
    running = True

    if args.once:
        for _ in range(90):
            pose = creature.update(1 / 30)
        pose.update(yaw=0.0, pitch=0.0, lid=0.0 if args.emotion == "dream" else 1.0)
        sz = os.get_terminal_size() if sys.stdout.isatty() else os.terminal_size((140, 42))
        rend = Renderer(sz.columns, max(10, sz.lines - 1))
        Screen().draw(rend.shade(pose, args.style, args.color, args.fill, args.iris), rend.cols, args.color, sys.stdout)
        print("\x1b[0m")
        return

    if args.stdin_json:
        def reader():
            nonlocal si, ci, fi, ii, ei, running
            for line in sys.stdin:
                try:
                    msg = json.loads(line)
                except Exception:
                    continue
                cmd, val = msg.get("cmd"), msg.get("value")
                if cmd == "emotion" and val in EMOTIONS:
                    creature.emotion, ei = val, em_names.index(val)
                    if "intensity" in msg:
                        creature.intensity = clamp(float(msg["intensity"]), 0.0, 1.0)
                elif cmd == "look":
                    creature.look(float(msg.get("yaw", 0)), float(msg.get("pitch", 0)), float(msg.get("duration", 2.5)))
                elif cmd == "blink":
                    creature.blink(float(msg.get("slow", 1.0)))
                elif cmd == "nictitate":
                    creature.nictitate()
                elif cmd == "style" and val in GLYPH_STYLES:
                    si = GLYPH_STYLES.index(val)
                elif cmd == "color" and val in COLOR_MODES:
                    ci = COLOR_MODES.index(val)
                elif cmd == "fill" and val in FILL_MODES:
                    fi = FILL_MODES.index(val)
                elif cmd == "quit":
                    running = False
        threading.Thread(target=reader, daemon=True).start()

    windows = os.name == "nt"
    if windows:
        enable_windows_vt()
        import msvcrt
    elif not args.stdin_json and sys.stdin.isatty():
        import select, termios, tty
        fd = sys.stdin.fileno()
        old = termios.tcgetattr(fd)
        tty.setraw(fd)
    else:
        old = None

    out = sys.stdout
    out.write("\x1b[?1049h\x1b[?25l\x1b[?1003h\x1b[?1006h\x1b[2J")
    out.flush()
    screen, rend, sz = Screen(), None, None
    last, buf = time.time(), ""
    try:
        while running:
            now = time.time()
            dt, last = now - last, now
            if not args.stdin_json:
                if windows:
                    while msvcrt.kbhit():
                        ch = msvcrt.getwch()
                        buf += {"H": "\x1b[A", "P": "\x1b[B", "K": "\x1b[D", "M": "\x1b[C"}.get(msvcrt.getwch(), "") if ch in ("\x00", "\xe0") else ch
                elif old is not None:
                    while select.select([sys.stdin], [], [], 0)[0]:
                        buf += os.read(fd, 4096).decode("utf-8", "ignore")
                for btn, mx, my in re.findall(r"\x1b\[<(\d+);(\d+);(\d+)[Mm]", buf):
                    if sz:
                        creature.cursor = (clamp((int(mx) / sz.columns - 0.5) * 1.3, -0.7, 0.7),
                                           clamp((int(my) / sz.lines - 0.5) * 0.85, -0.45, 0.45))
                        creature.cursor_at = creature.t
                        if btn == "0":
                            creature.blink()
                buf = re.sub(r"\x1b\[<\d+;\d+;\d+[Mm]", "", buf)
                for seq, act in (("\x1b[A", (0, -0.38)), ("\x1b[B", (0, 0.42)), ("\x1b[D", (-0.64, 0)), ("\x1b[C", (0.64, 0))):
                    if seq in buf:
                        creature.look(*act)
                        buf = buf.replace(seq, "")
                for ch in buf:
                    if ch in "qQ\x03":
                        running = False
                    elif ch == " ":
                        creature.blink()
                    elif ch == "n":
                        creature.nictitate()
                    elif ch == "e":
                        ei = (ei + 1) % len(em_names)
                        creature.emotion = em_names[ei]
                    elif ch == "g":
                        si = (si + 1) % len(GLYPH_STYLES)
                    elif ch == "c":
                        ci = (ci + 1) % len(COLOR_MODES)
                    elif ch == "b":
                        fi = (fi + 1) % len(FILL_MODES)
                    elif ch == "i":
                        ii = (ii + 1) % len(iris_names)
                    elif ch == "s":
                        creature.emotion = "neutral" if creature.emotion == "dream" else "dream"
                    elif ch == "r":
                        creature.mode = "reading" if creature.mode != "reading" else "follow"
                    elif ch == "f":
                        creature.mode = "follow" if creature.mode != "follow" else "auto"
                    elif ch in "+=":
                        creature.light = clamp(creature.light + 0.1, 0, 1)
                    elif ch == "-":
                        creature.light = clamp(creature.light - 0.1, 0, 1)
                buf = ""

            cur_sz = os.get_terminal_size()
            if cur_sz != sz:
                sz = cur_sz
                rend = Renderer(sz.columns, max(10, sz.lines - 1))
                screen.prev = None
                out.write("\x1b[2J")
            pose = creature.update(dt)
            cm = COLOR_MODES[ci]
            cells = rend.shade(pose, GLYPH_STYLES[si], cm, FILL_MODES[fi], iris_names[ii])
            screen.draw(cells, rend.cols, cm, out)
            bar = f" uncanny-eye · {creature.emotion} · {GLYPH_STYLES[si]} x {cm} ({FILL_MODES[fi]}) · [e] emotion [g] style [c] color [b] fill [n] lid [q] quit"
            out.write(f"\x1b[{sz.lines};1H\x1b[0m\x1b[38;2;132;138;146m{bar[:sz.columns]:<{sz.columns}}\x1b[0m")
            out.flush()
            time.sleep(max(0.0, 1 / 24 - (time.time() - now)))
    finally:
        out.write("\x1b[0m\x1b[?1003l\x1b[?1006l\x1b[?25h\x1b[?1049l")
        out.flush()
        if not windows and old is not None:
            termios.tcsetattr(fd, termios.TCSADRAIN, old)
        print("uncanny-eye: valves closed. terminal restored.")


if __name__ == "__main__":
    main()
