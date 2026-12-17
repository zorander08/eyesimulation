import { clamp, gauss, h2, lerp, mulberry, sstep } from './math';
import type { AnatomyParams, AnatomyProfileId, EmotionProfile, EyePose, PupilShapeMode } from './types';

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

/** Smooth normalized arch peaking at 1 near `peak`, with controllable shoulder fullness. */
function shapedArch(t: number, peak: number, powL: number, powR: number): number {
  if (t <= 0 || t >= 1) return 0;
  if (t < peak) {
    const u = t / peak;
    return 1 - Math.pow(1 - u, powL);
  }
  const u = (1 - t) / (1 - peak);
  return 1 - Math.pow(1 - u, powR);
}

/** Smooth beta-like arch for organic eyelid curvature (zero tangent singularity inside (0,1)). */
function betaArch(t: number, a: number, b: number): number {
  if (t <= 0 || t >= 1) return 0;
  const p = a / (a + b);
  const norm = Math.pow(p, a) * Math.pow(1 - p, b);
  return (Math.pow(t, a) * Math.pow(1 - t, b)) / norm;
}

export interface ApertureSlice {
  t: number;
  inRange: boolean;
  upper: number;
  lower: number;
  upperCrease: number;
  lowerCrease: number;
  /** Subtle brow ridge centerline (human profiles only) */
  browY: number;
  /** Subtle brow thickness envelope 0..1 */
  browEnv: number;
  /** Optional extended crease envelope beyond strict [0,1] */
  creaseEnv: number;
  su: number;
  sl: number;
  midline: number;
  leftX: number;
  rightX: number;
  upperSlope: number;
  lowerSlope: number;
}

export interface ProfileMetrics {
  irisR: number;
  irisAspectY: number;
  irisD: number;
  irisOffsetY: number;
  corneaR: number;
  corneaD: number;
  frameW: number;
  frameH: number;
}

export function getProfileMetrics(anatomy: AnatomyProfileId, params: AnatomyParams): ProfileMetrics {
  if (anatomy === 'masculine') {
    const ir = 0.43 * params.irisSize;
    return {
      irisR: ir,
      irisAspectY: 1.0,
      irisD: 0.96,
      irisOffsetY: -0.024,
      corneaR: ir * 1.06,
      corneaD: 0.56,
      frameW: 3.85,
      frameH: 2.25,
    };
  }
  if (anatomy === 'feminine') {
    const ir = 0.5 * params.irisSize;
    return {
      irisR: ir,
      irisAspectY: 1.04,
      irisD: 0.94,
      irisOffsetY: -0.032,
      corneaR: ir * 1.08,
      corneaD: 0.54,
      frameW: 3.72,
      frameH: 2.38,
    };
  }
  const ir = IRIS_R * params.irisSize;
  return {
    irisR: ir,
    irisAspectY: 1.0,
    irisD: IRIS_D,
    irisOffsetY: 0.0,
    corneaR: ir * 1.03,
    corneaD: 0.46,
    frameW: 4.25,
    frameH: 2.68,
  };
}

/**
 * Computes the vertical profile of the ocular aperture at horizontal coordinate `x`
 * using completely distinct anatomical geometry for Entity, Masculine, and Feminine.
 */
export function apertureAt(
  x: number,
  pose: EyePose,
  anatomy: AnatomyProfileId,
  params: AnatomyParams,
): ApertureSlice {
  if (anatomy === 'entity') return entityApertureAt(x, pose, params);
  if (anatomy === 'masculine') return masculineApertureAt(x, pose, params);
  return feminineApertureAt(x, pose, params);
}

/** 1.1 ENTITY — Unknown Organism: thick sculpted muscular hoods & oblique non-human valve. */
function entityApertureAt(x: number, pose: EyePose, params: AnatomyParams): ApertureSlice {
  const p = pose.profile;
  const breath = 1 + pose.breath * 0.015;
  const leftX = BASE_INNER_X * p.apertureWide * params.eyeWidth * breath;
  const rightX = BASE_OUTER_X * p.apertureWide * params.eyeWidth * breath;
  const span = Math.max(0.2, rightX - leftX);
  const t = (x - leftX) / span;
  const tc = clamp(t, 0, 1);
  const inRange = t > 0 && t < 1;

  const su = inRange ? (Math.pow(tc, 0.96) * Math.pow(1 - tc, 1.14)) / NU : 0;
  const sl = inRange ? (Math.pow(tc, 1.08) * Math.pow(1 - tc, 0.98)) / NL : 0;
  const sc = inRange ? (Math.pow(tc, 0.94) * Math.pow(1 - tc, 1.0)) / NC : 0;

  const skew = p.apertureSkew;
  const tilt = params.canthalTilt * 0.25;
  const midline =
    lerp(BASE_INNER_Y + skew * 0.08 + tilt * 0.4, BASE_OUTER_Y - skew * 0.08 - tilt, tc) -
    0.018 * Math.sin(Math.PI * tc) +
    skew * 0.06 * Math.sin(Math.PI * 2 * tc) * sc;

  const lidFollow = pose.pitch > 0 ? pose.pitch * 0.44 : pose.pitch * 0.22;
  const open = Math.max(0.0, p.apertureOpen) * params.eyeHeight;
  const upperAmp = Math.max(0.08, 0.61 * open * breath - lidFollow + pose.flinch * 0.06);
  const lowerAmp = Math.max(0.08, 0.54 * (0.76 + 0.24 * open) * breath - p.lowerLift * 0.22 + pose.pitch * 0.14);

  const asymU = 1 + skew * (tc - 0.5) * 0.58;
  const asymL = 1 - skew * (tc - 0.5) * 0.42;

  const upperOpen = midline - upperAmp * su * asymU - pose.yaw * 0.03 * (tc - 0.5) * su;
  const lowerOpen = midline + lowerAmp * sl * asymL + pose.yaw * 0.02 * (tc - 0.5) * sl;

  const closed = midline + 0.05 * Math.pow(Math.max(0, Math.sin(Math.PI * tc)), 0.85);
  const lidU = clamp(pose.lid * 1.06 - 0.04 * su, 0, 1);
  const lidL = clamp(pose.lid, 0, 1);
  const upper = lerp(closed, upperOpen, Math.pow(lidU, 0.92));
  const lower = lerp(closed + 0.005, lowerOpen, Math.pow(lidL, 0.72));

  const upperCrease = midline - (0.78 + 0.06 * open) * sc * breath + pose.pitch * 0.09 * sc - (1 - pose.lid) * 0.025;
  const lowerCrease = midline + (0.71 + 0.05 * open) * sc * breath - p.lowerLift * 0.08 * sc + (1 - pose.lid) * 0.018;

  const dsu = inRange
    ? (0.96 * Math.pow(tc, -0.04) * Math.pow(1 - tc, 1.14) - 1.14 * Math.pow(tc, 0.96) * Math.pow(1 - tc, 0.14)) / (NU * span)
    : 0;
  const dsl = inRange
    ? (1.08 * Math.pow(tc, 0.08) * Math.pow(1 - tc, 0.98) - 0.98 * Math.pow(tc, 1.08) * Math.pow(1 - tc, -0.02)) / (NL * span)
    : 0;
  const upperSlope = clamp(-upperAmp * lidU * dsu, -4, 4);
  const lowerSlope = clamp(lowerAmp * lidL * dsl, -4, 4);

  return {
    t,
    inRange,
    upper,
    lower,
    upperCrease,
    lowerCrease,
    browY: -2,
    browEnv: 0,
    creaseEnv: sc,
    su,
    sl,
    midline,
    leftX,
    rightX,
    upperSlope,
    lowerSlope,
  };
}

/**
 * 1.2 MASCULINE — Idealized Hunter Eye (anime-inspired realism).
 * Wide, sleek, architectural almond with positive canthal tilt, crisp sharp
 * downward-medial tear-duct hook, straighter taut upper lid line gently
 * resting over the upper iris, tight firm lower lid, and low hooded supratarsal fold.
 */
function masculineCurves(
  t: number,
  pose: EyePose,
  params: AnatomyParams,
): { upper: number; lower: number; su: number; sl: number; midline: number } {
  const p = pose.profile;
  const tc = clamp(t, 0, 1);
  const inRange = t > 0 && t < 1;

  // Sharp positive canthal tilt + crisp slight downward medial epicanthic beak
  const tilt = params.canthalTilt;
  const innerY = 0.095 + tilt * 0.14;
  const outerY = -0.042 - tilt * 0.34;
  const medialBeak = gauss(tc - 0.03, 0.055) * 0.045;
  const midline = lerp(innerY, outerY, tc) + medialBeak - 0.012 * Math.sin(Math.PI * tc);

  // Upper lid: crisp steep rise from medial corner, flattened taut hunter plateau across center, sharp lateral taper
  let su = 0;
  if (inRange) {
    const core = betaArch(tc, 0.72, 1.05);
    const plat = Math.pow(shapedArch(tc, 0.44, 2.35, 1.75), 0.82);
    // Keep it slightly straight/architectural across t = 0.32..0.68
    su = lerp(core, plat, 0.62);
    // Subtle crisp medial-to-center straightness (reduces dome height slightly in dead center)
    su *= 1 - 0.07 * gauss(tc - 0.56, 0.24);
  }

  // Lower lid: taut, firm, relatively flat across center-to-lateral (zero sag)
  let sl = 0;
  if (inRange) {
    const core = betaArch(tc, 0.88, 0.94);
    const flat = Math.pow(shapedArch(tc, 0.46, 2.1, 1.9), 0.72);
    sl = lerp(core, flat, 0.55);
  }

  const openRaw = clamp(p.apertureOpen, 0, 1.38);
  const open = (openRaw > 1 ? 1 + (openRaw - 1) * 0.92 : openRaw) * params.eyeHeight;
  const lidFollow = pose.pitch > 0 ? pose.pitch * 0.34 : pose.pitch * 0.18;
  const hoodDrop = (params.hoodDepth - 0.78) * 0.075;

  // Compact vertical hunter height (~0.375 upper + ~0.245 lower = 0.62 vs span 2.56 -> ~4.1:1 ratio)
  const upperAmp = Math.max(0.06, 0.385 * open - hoodDrop - lidFollow + pose.flinch * 0.04);
  const lowerAmp = Math.max(0.065, 0.25 * (0.78 + 0.22 * open) * (0.82 + 0.18 * params.eyeHeight) - p.lowerLift * 0.1 + pose.pitch * 0.1);

  // Emotional inner-upward (sadness) / inner-downward (rage/hunt) slant & subtle asymmetry
  const skew = p.apertureSkew * 0.55;
  const sadSlant = p.innerLift * (0.28 * gauss(tc - 0.28, 0.22) - 0.18 * gauss(tc - 0.78, 0.22));
  const asymU = 1 + skew * (tc - 0.5) * 0.42 + sadSlant;
  const asymL = 1 - skew * (tc - 0.5) * 0.28;

  const upperOpen = midline - upperAmp * su * asymU - pose.yaw * 0.018 * (tc - 0.5) * su;
  const lowerOpen = midline + lowerAmp * sl * asymL + pose.yaw * 0.012 * (tc - 0.5) * sl;

  // Realistic human blink seam: upper lid travels ~82% down to meet lower lid (gently curved downward)
  const closedSeam = lowerOpen - (lowerOpen - upperOpen) * 0.16;
  const lid = clamp(pose.lid, 0, 1);
  const lidU = Math.pow(lid, 0.88);
  const lidL = Math.pow(lid, 0.62);
  const upper = lerp(closedSeam, upperOpen, lidU);
  const lower = lerp(closedSeam + 0.003, lowerOpen, lidL);

  return { upper, lower, su, sl, midline };
}

function masculineApertureAt(x: number, pose: EyePose, params: AnatomyParams): ApertureSlice {
  const p = pose.profile;
  const breath = 1 + pose.breath * 0.006;
  const leftX = -1.26 * (0.94 + 0.06 * p.apertureWide) * params.eyeWidth * breath;
  const rightX = 1.3 * (0.94 + 0.06 * p.apertureWide) * params.eyeWidth * breath;
  const span = Math.max(0.25, rightX - leftX);
  const t = (x - leftX) / span;
  const tc = clamp(t, 0, 1);
  const inRange = t > 0 && t < 1;

  const cur = masculineCurves(t, pose, params);
  const eps = 0.004;
  const c0 = masculineCurves(clamp(t - eps, 0.0005, 0.9995), pose, params);
  const c1 = masculineCurves(clamp(t + eps, 0.0005, 0.9995), pose, params);
  const upperSlope = clamp((c1.upper - c0.upper) / (2 * eps * span), -4, 4);
  const lowerSlope = clamp((c1.lower - c0.lower) / (2 * eps * span), -4, 4);

  // Low-set hooded supratarsal fold (smooth, architectural, drapes closer laterally)
  const creaseT = (t - 0.06) / 1.04;
  const creaseEnv = creaseT > 0 && creaseT < 1 ? Math.pow(Math.sin(Math.PI * creaseT), 1.15) : 0;
  const hoodFactor = clamp(params.hoodDepth, 0, 1);
  const baseGap = lerp(0.165, 0.088, hoodFactor) * params.creaseHeight;
  const latHood = 1 - hoodFactor * 0.38 * sstep(0.46, 0.94, tc);
  const medTaper = 0.62 + 0.38 * sstep(0.0, 0.3, tc);
  const gap = baseGap * latHood * medTaper * (0.48 + 0.52 * pose.lid);
  const creaseArch = cur.midline - (0.39 * params.eyeHeight) * betaArch(clamp(creaseT, 0, 1), 0.84, 0.96) - gap;
  const upperCrease = lerp(creaseArch, cur.upper - gap, 0.62) - p.innerLift * 0.05 * gauss(tc - 0.28, 0.25);

  // Subtle taut lower-lid contour
  const lowerCrease = cur.lower + (0.125 + 0.045 * p.lowerLift) * cur.sl;

  // Sleek, low-set, organically sculpted masculine eyebrow (gently arched, soft medial & tapered lateral tail)
  const browT = (t + 0.1) / 1.24;
  const btC = clamp(browT, 0, 1);
  const browEnv = browT > 0 && browT < 1 ? sstep(0.0, 0.26, browT) * (1 - sstep(0.68, 1.0, browT)) : 0;
  const browArch = shapedArch(btC, 0.68, 1.55, 2.1) * 0.145;
  const browBaseY = -0.58 - (params.eyeHeight - 1) * 0.18 + (1 - hoodFactor) * 0.055;
  const browSlant = -p.innerLift * 0.15 * gauss(browT - 0.16, 0.24) - params.canthalTilt * 0.16 * (browT - 0.3);
  const browY = browBaseY - browArch - browSlant + pose.pitch * 0.05;

  return {
    t,
    inRange,
    upper: cur.upper,
    lower: cur.lower,
    upperCrease,
    lowerCrease,
    browY,
    browEnv,
    creaseEnv,
    su: cur.su,
    sl: cur.sl,
    midline: cur.midline,
    leftX,
    rightX,
    upperSlope,
    lowerSlope,
  };
}

/**
 * 1.3 FEMININE — Idealized Anime-Inspired Eye (premium realism × anime design).
 * Graceful, open, luminous lifted almond: soaring rounded upper dome peaking
 * gently at t~0.44 with delicate upturned lateral wing, soft fuller lower curve
 * peaking around t~0.56, clear elegant double-eyelid fold, and larger jewel iris.
 */
function feminineCurves(
  t: number,
  pose: EyePose,
  params: AnatomyParams,
): { upper: number; lower: number; su: number; sl: number; midline: number } {
  const p = pose.profile;
  const tc = clamp(t, 0, 1);
  const inRange = t > 0 && t < 1;

  // Delicate inner tear duct slightly lower, graceful gently lifted outer wing
  const tilt = params.canthalTilt;
  const innerY = 0.115 + tilt * 0.1;
  const outerY = -0.025 - tilt * 0.34;
  const wingFlick = -gauss(tc - 0.98, 0.085) * 0.028 * clamp(0.6 + tilt * 2, 0.2, 1.4);
  const medialDip = gauss(tc - 0.025, 0.05) * 0.032;
  const midline = lerp(innerY, outerY, Math.pow(tc, 0.92)) + medialDip + wingFlick;

  // Upper lid: soaring, silky, gracefully rounded dome peaking near t = 0.45 (no flat beam!)
  let su = 0;
  if (inRange) {
    const dome = betaArch(tc, 0.88, 1.06);
    const full = Math.pow(shapedArch(tc, 0.45, 1.95, 1.55), 0.92);
    su = lerp(dome, full, 0.46);
    // Subtle graceful fullness across the central-medial arch so it looks exquisitely luminous
    su *= 1 + 0.055 * gauss(tc - 0.44, 0.22);
  }

  // Lower lid: soft, rounded, gently fuller and shifted subtly outward (peak ~ 0.56)
  let sl = 0;
  if (inRange) {
    const soft = betaArch(tc, 1.18, 0.86);
    const round = Math.pow(shapedArch(tc, 0.56, 1.7, 2.05), 0.94);
    sl = lerp(soft, round, 0.48);
  }

  const openRaw = clamp(p.apertureOpen, 0, 1.38);
  const open = (openRaw > 1 ? 1 + (openRaw - 1) * 0.78 : openRaw) * params.eyeHeight;
  const lidFollow = pose.pitch > 0 ? pose.pitch * 0.38 : pose.pitch * 0.2;
  const hoodDrop = (params.hoodDepth - 0.14) * 0.085;

  // Open graceful almond height (~0.555 upper + ~0.345 lower = 0.90 vs span 2.38 -> ~2.64:1 ratio!)
  const upperAmp = Math.max(0.08, 0.56 * open - hoodDrop - lidFollow + pose.flinch * 0.045);
  const lowerAmp = Math.max(0.085, 0.345 * (0.76 + 0.24 * open) * (0.8 + 0.2 * params.eyeHeight) - p.lowerLift * 0.13 + pose.pitch * 0.12);

  const skew = p.apertureSkew * 0.5;
  const sadSlant = p.innerLift * (0.3 * gauss(tc - 0.28, 0.22) - 0.2 * gauss(tc - 0.78, 0.22));
  const asymU = 1 + skew * (tc - 0.5) * 0.38 + sadSlant;
  const asymL = 1 - skew * (tc - 0.5) * 0.28;

  const upperOpen = midline - upperAmp * su * asymU - pose.yaw * 0.02 * (tc - 0.5) * su;
  const lowerOpen = midline + lowerAmp * sl * asymL + pose.yaw * 0.014 * (tc - 0.5) * sl;

  // Serene curved human blink seam (upper lid travels ~80% downward with a graceful downward sweep)
  const closedSeam = lowerOpen - (lowerOpen - upperOpen) * 0.2;
  const lid = clamp(pose.lid, 0, 1);
  const lidU = Math.pow(lid, 0.9);
  const lidL = Math.pow(lid, 0.65);
  const upper = lerp(closedSeam, upperOpen, lidU);
  const lower = lerp(closedSeam + 0.003, lowerOpen, lidL);

  return { upper, lower, su, sl, midline };
}

function feminineApertureAt(x: number, pose: EyePose, params: AnatomyParams): ApertureSlice {
  const p = pose.profile;
  const breath = 1 + pose.breath * 0.007;
  const leftX = -1.16 * (0.94 + 0.06 * p.apertureWide) * params.eyeWidth * breath;
  const rightX = 1.22 * (0.94 + 0.06 * p.apertureWide) * params.eyeWidth * breath;
  const span = Math.max(0.25, rightX - leftX);
  const t = (x - leftX) / span;
  const tc = clamp(t, 0, 1);
  const inRange = t > 0 && t < 1;

  const cur = feminineCurves(t, pose, params);
  const eps = 0.004;
  const c0 = feminineCurves(clamp(t - eps, 0.0005, 0.9995), pose, params);
  const c1 = feminineCurves(clamp(t + eps, 0.0005, 0.9995), pose, params);
  const upperSlope = clamp((c1.upper - c0.upper) / (2 * eps * span), -4, 4);
  const lowerSlope = clamp((c1.lower - c0.lower) / (2 * eps * span), -4, 4);

  // Graceful, airy, refined double-eyelid fold (tapers softly at both ends like fine anime-realist art)
  const creaseT = (t - 0.07) / 0.98;
  const creaseEnv = creaseT > 0 && creaseT < 1 ? Math.pow(Math.sin(Math.PI * creaseT), 1.35) : 0;
  const hoodFactor = clamp(params.hoodDepth, 0, 1);
  const baseGap = lerp(0.185, 0.085, hoodFactor) * params.creaseHeight;
  const medTaper = 0.52 + 0.48 * sstep(0.0, 0.36, tc);
  const latGrace = 1 - 0.14 * sstep(0.74, 1.0, tc);
  const gap = baseGap * medTaper * latGrace * (0.42 + 0.58 * pose.lid);
  const creaseArc = cur.midline - (0.56 * params.eyeHeight) * betaArch(clamp(creaseT, 0, 1), 0.92, 1.0) - gap * 0.9;
  const upperCrease = lerp(creaseArc, cur.upper - gap, 0.68) - p.innerLift * 0.06 * gauss(tc - 0.28, 0.25);

  // Delicate soft aegyo-sal / pretarsal lower lid cushion shadow
  const lowerCrease = cur.lower + (0.155 + 0.045 * p.lowerLift) * Math.pow(cur.sl, 0.88);

  // High, delicate, gracefully arched feminine brow (soft & refined, never heavy)
  const browT = (t + 0.08) / 1.24;
  const browEnv = browT > 0 && browT < 1 ? sstep(0.0, 0.22, browT) * (1 - sstep(0.68, 1.0, browT)) : 0;
  const browArch = shapedArch(clamp(browT, 0, 1), 0.64, 1.85, 2.0) * 0.155;
  const browBaseY = -0.82 - (params.eyeHeight - 1) * 0.22;
  const browSlant = -p.innerLift * 0.13 * gauss(browT - 0.18, 0.26) - params.canthalTilt * 0.18 * (browT - 0.32);
  const browY = browBaseY - browArch - browSlant + pose.pitch * 0.045;

  return {
    t,
    inRange,
    upper: cur.upper,
    lower: cur.lower,
    upperCrease,
    lowerCrease,
    browY,
    browEnv,
    creaseEnv,
    su: cur.su,
    sl: cur.sl,
    midline: cur.midline,
    leftX,
    rightX,
    upperSlope,
    lowerSlope,
  };
}

/**
 * Polar outer radius of Entity's self-contained floating organism mantle.
 */
export function mantleOuterRadius(theta: number, pose: EyePose, params: AnatomyParams): number {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const p = pose.profile;
  const breath = 1 + pose.breath * 0.018;
  const rx = 1.46 * (0.9 + 0.1 * p.apertureWide) * (0.86 + 0.14 * params.eyeWidth) * breath;
  const ry = 0.99 * (0.94 + 0.06 * Math.min(1.2, Math.max(0.5, p.apertureOpen))) * (0.86 + 0.14 * params.eyeHeight) * breath;
  const base = (rx * ry) / Math.sqrt(ry * ry * c * c + rx * rx * s * s);
  const lateral = Math.pow(Math.abs(c), 4.2) * 0.28 * (c > 0 ? 1.06 : 0.96);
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
 * Normalized morphing pupil field at iris-plane coordinates (un, vn).
 * Returns <= 1 inside the pupil, 1 on exact margin, > 1 outside.
 * Respects `anatomy` (human models stay crisp & anatomically circular in 'auto')
 * and optional user `pupilMode` override.
 */
export function pupilField(
  un: number,
  vn: number,
  theta: number,
  baseSize: number,
  profile: EmotionProfile,
  time: number,
  anatomy: AnatomyProfileId,
  pupilMode: PupilShapeMode,
): number {
  // Fast crisp circular pupil for human models in 'auto' or explicit 'round' mode
  if (pupilMode === 'round' || (pupilMode === 'auto' && anatomy !== 'entity')) {
    const r = clamp(baseSize, 0.14, 0.72);
    return Math.sqrt(un * un + vn * vn) / r;
  }

  // Override shape parameters if user selected an explicit custom pupil shape
  let aspect = profile.pupilAspect;
  let wave = profile.pupilWave;
  let pinch = profile.pupilPinch;
  let lobes = profile.pupilLobes;
  let lobeAmp = profile.pupilLobeAmp;
  let skew = profile.pupilSkew;
  let ruffJitter = anatomy === 'entity' ? profile.pupilRuffJitter : 0.02;

  if (pupilMode === 'slit') {
    aspect = 0.18;
    wave = 0;
    pinch = 0.94;
    lobes = 0;
    lobeAmp = 0;
    skew = 0;
  } else if (pupilMode === 'w-bar') {
    aspect = 2.25;
    wave = 0.92;
    pinch = 0.22;
    lobes = 0;
    lobeAmp = 0;
    skew = 0;
  } else if (pupilMode === 'diamond') {
    aspect = 0.92;
    wave = 0;
    pinch = 0.9;
    lobes = 4;
    lobeAmp = 0.03;
    skew = 0;
  }

  let u = un;
  let v = vn;
  if (Math.abs(skew) > 0.002) {
    const cs = Math.cos(skew);
    const sn = Math.sin(skew);
    u = un * cs + vn * sn;
    v = -un * sn + vn * cs;
  }

  const k = clamp(aspect, 0.12, 2.8);
  let rx = clamp(baseSize * Math.pow(k, 0.68), 0.04, 0.82);
  let ry = clamp(baseSize / Math.pow(k, 0.56), 0.055, 0.86);

  if (k < 0.35 && pinch > 0.4) {
    const slitBoost = (0.35 - k) / 0.23;
    ry = clamp(ry + slitBoost * 0.22, 0.22, 0.88);
    rx = clamp(rx * (1 - slitBoost * 0.24), 0.034, 0.52);
  }

  let vw = v;
  let ryLocal = ry;
  if (wave > 0.004) {
    const w = wave;
    const waveOffset = Math.cos(u * 8.4) * Math.exp(-u * u * 0.55);
    vw += w * 0.145 * waveOffset;
    ryLocal *= 1 - w * 0.3 * (0.45 + 0.55 * Math.exp(-u * u * 4.5));
  }

  const pClamped = clamp(pinch, 0, 1);
  const exp = lerp(2.0, 1.12, pClamped);
  const au = Math.abs(u) / Math.max(0.025, rx);
  const av = Math.abs(vw) / Math.max(0.025, ryLocal);
  let d = exp === 2.0 ? Math.sqrt(au * au + av * av) : Math.pow(Math.pow(au, exp) + Math.pow(av, exp), 1 / exp);

  if (lobeAmp > 0.002 && lobes > 0) {
    const mod = Math.cos(theta * lobes + Math.sin(time * 0.7) * 0.22);
    d /= 1 + lobeAmp * mod;
  }

  if (ruffJitter > 0.01) {
    const ruff =
      (Math.sin(theta * 19 + time * 0.8) * 0.55 + Math.sin(theta * 37 - time * 3.1) * 0.45) *
      0.028 *
      ruffJitter;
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
  ring: number;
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
  u: number;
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

export interface LashSeed {
  /** Anchor coordinate along lid margin (0..1) */
  t: number;
  upper: boolean;
  /** Base length in world units */
  len: number;
  /** Outward fan angle relative to vertical (- = left/medial, + = right/lateral) */
  fan: number;
  /** Upward (upper) or downward (lower) curl bend */
  curl: number;
  /** Base thickness in world units */
  width: number;
  /** Visual prominence / opacity weight */
  weight: number;
  /** Priority (0 = primary anchor lash, 1 = interstitial wispy lash) */
  tier: number;
}

export const CRYPTS: IrisFeature[] = [];
export const FLECKS: IrisFeature[] = [];
export const VEINS: VeinBranch[] = [];
export const CILIA: CiliumSeed[] = [];
export const FILAMENTS: FilamentSeed[] = [];
export const PAPILLAE: PapillaSeed[] = [];
export const SPORES: SporeSeed[] = [];
export const MASCULINE_LASHES: LashSeed[] = [];
export const FEMININE_LASHES: LashSeed[] = [];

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
      if (dist < 0.6 || dist > 1.24) break;
      pts.push([x, y]);
      if (depth < 3 && vr() < 0.26) {
        grow(x, y, a + (vr() < 0.5 ? -1 : 1) * (0.42 + vr() * 0.72), w * 0.64, depth + 1);
      }
    }
    if (pts.length > 2) VEINS.push({ pts, w });
  };
  const roots: [number, number, number, number][] = [
    [-1.16, 0.06, 0.06, 0.75],
    [-1.1, -0.24, -0.22, 0.5],
    [-1.08, 0.32, 0.4, 0.46],
    [1.18, -0.04, Math.PI - 0.08, 0.78],
    [1.12, 0.28, Math.PI + 0.34, 0.52],
    [1.12, -0.28, Math.PI - 0.38, 0.46],
  ];
  for (const [rx, ry, ra, rw] of roots) grow(rx, ry, ra, rw, 0);

  // Entity radial sensory cilia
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

  // Entity trailing bio-filaments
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

  // Entity sensory papillae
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

  // Ambient drifting spores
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

  // Masculine natural hunter eyelashes: crisp, sleek, straighter-outward angular tufts
  const mr = mulberry(6047);
  const mUpperN = 36;
  for (let i = 0; i < mUpperN; i++) {
    const u = i / (mUpperN - 1);
    const t = 0.16 + u * 0.83;
    const isAccent = i % 4 === 0;
    const lenEnv = sstep(0.1, 0.38, t) * (0.68 + 0.82 * Math.pow(sstep(0.42, 0.94, t), 1.05)) * (1 - 0.18 * sstep(0.96, 1.0, t));
    MASCULINE_LASHES.push({
      t: clamp(t + (mr() - 0.5) * 0.014, 0.12, 0.992),
      upper: true,
      len: (isAccent ? 0.145 + mr() * 0.035 : 0.1 + mr() * 0.038) * lenEnv,
      fan: lerp(-0.38, 1.24, Math.pow(u, 0.88)) + (mr() - 0.5) * 0.1,
      curl: 0.14 + 0.12 * u + mr() * 0.08,
      width: isAccent ? 0.021 : 0.012,
      weight: isAccent ? 0.92 : 0.62 + mr() * 0.18,
      tier: isAccent ? 0 : 1,
    });
  }
  // Very subtle crisp masculine lower lashes near outer third only
  const mLowerN = 9;
  for (let i = 0; i < mLowerN; i++) {
    const u = i / (mLowerN - 1);
    const t = 0.54 + u * 0.42;
    MASCULINE_LASHES.push({
      t: clamp(t + (mr() - 0.5) * 0.018, 0.5, 0.97),
      upper: false,
      len: (0.048 + mr() * 0.022) * Math.sin(u * Math.PI * 0.85 + 0.2),
      fan: lerp(0.12, 0.88, u) + (mr() - 0.5) * 0.14,
      curl: 0.1 + mr() * 0.08,
      width: 0.0075,
      weight: 0.34 + mr() * 0.18,
      tier: i % 2,
    });
  }

  // Feminine refined anime-realist eyelashes: lush sculpted tapered sweeping feathered clusters
  // Inner lashes delicate & silky; outer two-thirds sweep gracefully longer into an alluring winged fan!
  const fmr = mulberry(8293);
  const clusterTs = [0.16, 0.24, 0.33, 0.42, 0.51, 0.6, 0.69, 0.78, 0.86, 0.93, 0.985];
  for (let cl = 0; cl < clusterTs.length; cl++) {
    const cu = cl / (clusterTs.length - 1);
    const ct = clusterTs[cl];
    // Dramatic graceful winged ramp: short/soft medially, sweeping silkily outward on outer half
    const env = sstep(0.08, 0.28, ct) * (0.48 + 0.96 * Math.pow(sstep(0.26, 0.95, ct), 1.12));
    const baseFan = lerp(-0.56, 1.28, Math.pow(cu, 0.86));
    // Sculpted 5-strand feathered tuft converging softly to a razor-fine tip (velvety thick base, fine tip!)
    for (let sub = -2; sub <= 2; sub++) {
      const dist = Math.abs(sub);
      const isCore = dist === 0;
      const st = clamp(ct + sub * (0.012 + 0.005 * cu) + (fmr() - 0.5) * 0.004, 0.08, 0.996);
      // Slight convergence toward tip
      const conv = -sub * (0.065 + 0.02 * cu);
      FEMININE_LASHES.push({
        t: st,
        upper: true,
        len: (isCore ? 0.22 + fmr() * 0.028 : dist === 1 ? 0.18 + fmr() * 0.024 : 0.13 + fmr() * 0.022) * env,
        fan: baseFan + conv + (fmr() - 0.5) * 0.04,
        curl: (0.44 + 0.24 * cu) + (fmr() - 0.5) * 0.06,
        width: isCore ? 0.024 + 0.009 * cu : dist === 1 ? 0.016 + 0.005 * cu : 0.01,
        weight: isCore ? 0.98 : dist === 1 ? 0.84 : 0.58,
        tier: dist <= 1 ? 0 : 1,
      });
    }
  }
  // Delicate silky wispy lower lashes (clustered softly on outer 60%, sweeping gently outward-downward!)
  const fLowerTs = [0.36, 0.46, 0.55, 0.64, 0.73, 0.81, 0.88, 0.94];
  for (let i = 0; i < fLowerTs.length; i++) {
    const u = i / (fLowerTs.length - 1);
    const ct = fLowerTs[i];
    const env = (0.45 + 0.65 * sstep(0.35, 0.85, ct)) * (1 - 0.18 * sstep(0.92, 0.98, ct));
    for (let sub = 0; sub <= 1; sub++) {
      FEMININE_LASHES.push({
        t: clamp(ct + sub * 0.024 + (fmr() - 0.5) * 0.008, 0.3, 0.97),
        upper: false,
        len: (sub === 0 ? 0.095 + fmr() * 0.02 : 0.062 + fmr() * 0.018) * env,
        fan: lerp(-0.14, 0.96, u) + (fmr() - 0.5) * 0.08,
        curl: 0.28 + 0.2 * u,
        width: sub === 0 ? 0.011 : 0.007,
        weight: sub === 0 ? 0.56 : 0.34,
        tier: sub,
      });
    }
  }
}

export function gaussFalloff(x: number, s: number): number {
  return gauss(x, s);
}
