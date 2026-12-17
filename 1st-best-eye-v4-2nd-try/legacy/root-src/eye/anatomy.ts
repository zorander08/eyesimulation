import { clamp, gauss, h2, lerp, mulberry } from './math';
import type { EmotionProfile, EyePose } from './types';

export const BASE_INNER_X = -1.12;
export const BASE_OUTER_X = 1.16;
export const BASE_INNER_Y = 0.038;
export const BASE_OUTER_Y = -0.022;

export const IRIS_R = 0.62;
export const IRIS_D = 0.88;

const betaNorm = (a: number, b: number) => {
  const t = a / (a + b);
  return Math.pow(t, a) * Math.pow(1 - t, b);
};
const NU = betaNorm(0.96, 1.14);
const NL = betaNorm(1.08, 0.98);
const NC = betaNorm(0.94, 1.0);

export interface ApertureSlice {
  t: number;
  inRange: boolean;
  upper: number;
  lower: number;
  upperCrease: number;
  lowerCrease: number;
  su: number;
  sl: number;
  midline: number;
  leftX: number;
  rightX: number;
  upperSlope: number;
  lowerSlope: number;
}

/**
 * Computes the vertical profile of the organism's muscular ocular aperture
 * at horizontal coordinate x. Unlike a human eye, there is no facial skin
 * or brow — instead, thick sculpted muscular hoods encircle a recessed globe
 * and flex asymmetrically with emotion and gaze.
 */
export function apertureAt(x: number, pose: EyePose): ApertureSlice {
  const p = pose.profile;
  const breath = 1 + pose.breath * 0.015;
  const leftX = BASE_INNER_X * p.apertureWide * breath;
  const rightX = BASE_OUTER_X * p.apertureWide * breath;
  const span = Math.max(0.2, rightX - leftX);
  const t = (x - leftX) / span;
  const tc = clamp(t, 0, 1);
  const inRange = t > 0 && t < 1;

  const su = inRange ? (Math.pow(tc, 0.96) * Math.pow(1 - tc, 1.14)) / NU : 0;
  const sl = inRange ? (Math.pow(tc, 1.08) * Math.pow(1 - tc, 0.98)) / NL : 0;
  const sc = inRange ? (Math.pow(tc, 0.94) * Math.pow(1 - tc, 1.0)) / NC : 0;

  // Subtle oblique non-human axis + emotional asymmetric skew
  const skew = p.apertureSkew;
  const midline =
    lerp(BASE_INNER_Y + skew * 0.08, BASE_OUTER_Y - skew * 0.08, tc) -
    0.018 * Math.sin(Math.PI * tc) +
    skew * 0.06 * Math.sin(Math.PI * 2 * tc) * sc;

  // Upper hood rides down with downward gaze, lower hood lifts subtly
  const lidFollow = pose.pitch > 0 ? pose.pitch * 0.44 : pose.pitch * 0.22;
  const open = Math.max(0.0, p.apertureOpen);
  const upperAmp = Math.max(0.08, 0.61 * open * breath - lidFollow + pose.flinch * 0.06);
  const lowerAmp = Math.max(0.08, 0.54 * (0.76 + 0.24 * open) * breath - p.lowerLift * 0.22 + pose.pitch * 0.14);

  // Asymmetric recoil (strong in disgust, subtle in neutral/suspicion)
  const asymU = 1 + skew * (tc - 0.5) * 0.58;
  const asymL = 1 - skew * (tc - 0.5) * 0.42;

  const upperOpen = midline - upperAmp * su * asymU - pose.yaw * 0.03 * (tc - 0.5) * su;
  const lowerOpen = midline + lowerAmp * sl * asymL + pose.yaw * 0.02 * (tc - 0.5) * sl;

  // Sealed muscular suture seam (slightly curved, like a cephalopod/mollusc valve)
  const closed = midline + 0.05 * Math.pow(Math.max(0, Math.sin(Math.PI * tc)), 0.85);
  const lidU = clamp(pose.lid * 1.06 - 0.04 * su, 0, 1);
  const lidL = clamp(pose.lid, 0, 1);
  const upper = lerp(closed, upperOpen, Math.pow(lidU, 0.92));
  const lower = lerp(closed + 0.005, lowerOpen, Math.pow(lidL, 0.72));

  // Inner concentric collar crease surrounding the muscular hood
  const upperCrease = midline - (0.78 + 0.06 * open) * sc * breath + pose.pitch * 0.09 * sc - (1 - pose.lid) * 0.025;
  const lowerCrease = midline + (0.71 + 0.05 * open) * sc * breath - p.lowerLift * 0.08 * sc + (1 - pose.lid) * 0.018;

  // Approximate slopes for contour ASCII glyphs
  const dsu = inRange ? (0.96 * Math.pow(tc, -0.04) * Math.pow(1 - tc, 1.14) - 1.14 * Math.pow(tc, 0.96) * Math.pow(1 - tc, 0.14)) / (NU * span) : 0;
  const dsl = inRange ? (1.08 * Math.pow(tc, 0.08) * Math.pow(1 - tc, 0.98) - 0.98 * Math.pow(tc, 1.08) * Math.pow(1 - tc, -0.02)) / (NL * span) : 0;
  const upperSlope = clamp(-upperAmp * lidU * dsu, -4, 4);
  const lowerSlope = clamp(lowerAmp * lidL * dsl, -4, 4);

  return { t, inRange, upper, lower, upperCrease, lowerCrease, su, sl, midline, leftX, rightX, upperSlope, lowerSlope };
}

/**
 * Polar outer radius of the self-contained floating organism mantle at angle theta.
 * Slightly ovoid, subtly asymmetric, with faint organic lobing and tapered
 * lateral commissures — unmistakably biological, never a human face or sterile circle.
 */
export function mantleOuterRadius(theta: number, pose: EyePose): number {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const p = pose.profile;
  const breath = 1 + pose.breath * 0.018;
  const rx = 1.46 * (0.9 + 0.1 * p.apertureWide) * breath;
  const ry = 0.99 * (0.94 + 0.06 * Math.min(1.2, Math.max(0.5, p.apertureOpen))) * breath;
  // Base slightly-pointed organic spindle-ovoid (less bulky potato, more sleek living organism)
  const base = (rx * ry) / Math.sqrt(ry * ry * c * c + rx * rx * s * s);
  // Sculpted tapered lateral commissure horns (left & right organic cusps)
  const lateral = Math.pow(Math.abs(c), 4.2) * 0.28 * (c > 0 ? 1.06 : 0.96);
  // Subtle organic dorsal/ventral crown & asymmetry
  const tension = clamp(p.hoodTension, 0, 1.3);
  const skew = p.apertureSkew;
  const lobes =
    0.032 * Math.sin(theta * 3 + 0.55) +
    0.022 * Math.cos(theta * 2 - 0.25 + skew * 0.7) +
    (0.014 + tension * 0.012) * Math.sin(theta * 5 - 1.1 + pose.time * 0.35) +
    (0.008 + tension * 0.01) * Math.sin(theta * 12 + 0.5 - pose.time * 0.22);
  return base + lateral + lobes;
}

/**
 * Normalized morphing pupil field at iris-plane coordinates (u, v) normalized by IRIS_R.
 * Returns <= 1 inside the pupil, 1 on the exact margin, > 1 outside.
 * Smoothly blends round, ovoid, vertical slit, horizontal cephalopod W-bar,
 * diamond focus, lobed awe petal, and skewed disgust shapes.
 */
export function pupilField(
  un: number,
  vn: number,
  theta: number,
  baseSize: number,
  profile: EmotionProfile,
  time: number,
): number {
  // Optional diagonal skew (disgust)
  let u = un;
  let v = vn;
  if (Math.abs(profile.pupilSkew) > 0.002) {
    const cs = Math.cos(profile.pupilSkew);
    const sn = Math.sin(profile.pupilSkew);
    u = un * cs + vn * sn;
    v = -un * sn + vn * cs;
  }

  const k = clamp(profile.pupilAspect, 0.12, 2.8);
  let rx = clamp(baseSize * Math.pow(k, 0.68), 0.04, 0.82);
  let ry = clamp(baseSize / Math.pow(k, 0.56), 0.055, 0.86);

  // Keep extreme vertical slits tall and dramatic even when dilated
  if (k < 0.35 && profile.pupilPinch > 0.4) {
    const slitBoost = (0.35 - k) / 0.23;
    ry = clamp(ry + slitBoost * 0.22, 0.22, 0.88);
    rx = clamp(rx * (1 - slitBoost * 0.24), 0.034, 0.52);
  }

  // True horizontal cuttlefish W-wave (center operculum arch UP, twin troughs DOWN, wingtips UP)
  let vw = v;
  let ryLocal = ry;
  if (profile.pupilWave > 0.004) {
    const w = profile.pupilWave;
    const waveOffset = Math.cos(u * 8.4) * Math.exp(-u * u * 0.55);
    vw += w * 0.145 * waveOffset;
    // Slight narrowing when in strong W-bar mode
    ryLocal *= 1 - w * 0.3 * (0.45 + 0.55 * Math.exp(-u * u * 4.5));
  }

  const pinch = clamp(profile.pupilPinch, 0, 1);
  const exp = lerp(2.0, 1.12, pinch);
  const au = Math.abs(u) / Math.max(0.025, rx);
  const av = Math.abs(vw) / Math.max(0.025, ryLocal);
  let d = exp === 2.0 ? Math.sqrt(au * au + av * av) : Math.pow(Math.pow(au, exp) + Math.pow(av, exp), 1 / exp);

  // Subtle alien petal/polygonal lobing (awe, fear, focus, disgust)
  if (profile.pupilLobeAmp > 0.002 && profile.pupilLobes > 0) {
    const mod = Math.cos(theta * profile.pupilLobes + Math.sin(time * 0.7) * 0.22);
    d /= 1 + profile.pupilLobeAmp * mod;
  }

  // Organic pupillary ruff crenulation
  if (profile.pupilRuffJitter > 0.01) {
    const ruff =
      (Math.sin(theta * 19 + time * 0.8) * 0.55 + Math.sin(theta * 37 - time * 3.1) * 0.45) *
      0.03 *
      profile.pupilRuffJitter;
    d /= 1 + ruff;
  }

  return d;
}

// ---------------------------------------------------------------------------
// Deterministic seeded micro-anatomy (persists across emotions & palettes)
// ---------------------------------------------------------------------------

export interface IrisFeature {
  x: number;
  y: number;
  r: number;
  s: number;
  ca: number;
  sa: number;
  bright: boolean;
}

export interface VeinBranch {
  pts: [number, number][];
  w: number;
}

export interface CiliumSeed {
  theta: number;
  ring: number; // 0 = inner collar, 1 = outer peristomial rim
  len: number;
  bend: number;
  weight: number;
}

export interface FilamentSeed {
  theta: number;
  len: number;
  phase: number;
  freq: number;
  curve: number;
  weight: number;
}

export interface PapillaSeed {
  theta: number;
  u: number; // normalized radial position on mantle (0.58..0.90)
  r: number;
  bright: number;
}

export interface SporeSeed {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  size: number;
}

export const CRYPTS: IrisFeature[] = [];
export const FLECKS: IrisFeature[] = [];
export const VEINS: VeinBranch[] = [];
export const CILIA: CiliumSeed[] = [];
export const FILAMENTS: FilamentSeed[] = [];
export const PAPILLAE: PapillaSeed[] = [];
export const SPORES: SporeSeed[] = [];

{
  // Iris crypts & iridophore flecks
  const rnd = mulberry(1977);
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2;
    const rad = 0.28 + 0.66 * Math.pow(rnd(), 0.78);
    CRYPTS.push({
      x: Math.cos(a) * rad,
      y: Math.sin(a) * rad,
      r: 0.036 + rnd() * 0.088,
      s: 0.4 + rnd() * 0.55,
      ca: Math.cos(a),
      sa: Math.sin(a),
      bright: false,
    });
  }
  for (let i = 0; i < 78; i++) {
    const a = rnd() * Math.PI * 2;
    const rad = 0.18 + 0.78 * rnd();
    FLECKS.push({
      x: Math.cos(a) * rad,
      y: Math.sin(a) * rad,
      r: 0.018 + rnd() * 0.044,
      s: 0.35 + rnd() * 0.65,
      ca: Math.cos(a),
      sa: Math.sin(a),
      bright: rnd() > 0.24,
    });
  }

  // Branching choroidal/scleral capillaries projected on the 3D eyeball
  const vr = mulberry(4411);
  const grow = (x: number, y: number, ang: number, w: number, depth: number) => {
    const pts: [number, number][] = [[x, y]];
    const steps = Math.round(7 + vr() * 11);
    let a = ang;
    for (let i = 0; i < steps; i++) {
      a += (vr() - 0.5) * 0.78;
      x += Math.cos(a) * 0.044;
      y += Math.sin(a) * 0.044;
      const dist = h2(x, y);
      if (dist < 0.64 || dist > 1.18) break;
      pts.push([x, y]);
      if (depth < 3 && vr() < 0.26) {
        grow(x, y, a + (vr() < 0.5 ? -1 : 1) * (0.42 + vr() * 0.72), w * 0.64, depth + 1);
      }
    }
    if (pts.length > 2) VEINS.push({ pts, w });
  };
  const roots: [number, number, number, number][] = [
    [-1.12, 0.06, 0.06, 0.75],
    [-1.06, -0.26, -0.24, 0.52],
    [-1.04, 0.34, 0.42, 0.48],
    [1.14, -0.04, Math.PI - 0.08, 0.78],
    [1.08, 0.3, Math.PI + 0.36, 0.54],
    [1.08, -0.3, Math.PI - 0.4, 0.48],
  ];
  for (const [rx, ry, ra, rw] of roots) grow(rx, ry, ra, rw, 0);

  // Short organic radial cilia/barbules around the outer mantle rim (NOT human mascara)
  const cr = mulberry(3109);
  for (let i = 0; i < 116; i++) {
    const theta = (i / 116) * Math.PI * 2 + (cr() - 0.5) * 0.04;
    const isOuter = i % 2 === 0;
    const cluster = 0.55 + 0.45 * Math.sin(theta * 6 + 0.8) * Math.sin(theta * 6 + 0.8);
    CILIA.push({
      theta,
      ring: isOuter ? 1 : 0,
      len: (isOuter ? 0.065 + cr() * 0.14 : 0.035 + cr() * 0.065) * cluster,
      bend: (cr() - 0.5) * 0.65,
      weight: (isOuter ? 0.52 : 0.36) + cr() * 0.34,
    });
  }

  // Sparse delicate trailing bio-filaments drifting outward from the mantle edge
  const fr = mulberry(7717);
  const anchorAngles = [
    -2.98, -2.72, -2.35, -1.88, -1.25, -0.78, -0.34, -0.08,
    0.16, 0.44, 0.86, 1.38, 1.82, 2.28, 2.68, 2.94,
  ];
  for (const a of anchorAngles) {
    const lateralBias = 0.72 + 0.65 * Math.abs(Math.cos(a));
    FILAMENTS.push({
      theta: a + (fr() - 0.5) * 0.08,
      len: (0.22 + fr() * 0.36) * lateralBias,
      phase: fr() * Math.PI * 2,
      freq: 0.48 + fr() * 0.72,
      curve: (fr() - 0.5) * 1.15,
      weight: 0.42 + fr() * 0.38,
    });
  }

  // Small wet sensory papillae / ocelli nodules along the outer dermal collar
  const pr = mulberry(5521);
  for (let i = 0; i < 34; i++) {
    const theta = pr() * Math.PI * 2;
    const u = 0.68 + pr() * 0.24;
    PAPILLAE.push({
      theta,
      u,
      r: 0.022 + pr() * 0.038,
      bright: 0.45 + pr() * 0.55,
    });
  }

  // Faint floating abyssal spores in the void
  const sr = mulberry(9001);
  for (let i = 0; i < 58; i++) {
    const a = sr() * Math.PI * 2;
    const dist = 1.45 + sr() * 1.95;
    SPORES.push({
      x: Math.cos(a) * dist * 1.35,
      y: Math.sin(a) * dist * 0.92,
      vx: (sr() - 0.5) * 0.05,
      vy: (sr() - 0.5) * 0.04,
      phase: sr() * Math.PI * 2,
      size: 0.3 + sr() * 0.7,
    });
  }
}

export function gaussFalloff(x: number, s: number): number {
  return gauss(x, s);
}
