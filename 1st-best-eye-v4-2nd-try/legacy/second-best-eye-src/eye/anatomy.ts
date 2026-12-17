import { clamp, gauss, h2, lerp, mulberry, sstep } from './math';
import type { AnatomyId, AnatomyParams, EmotionProfile, EyePose } from './types';

export const BASE_INNER_X = -1.12;
export const BASE_OUTER_X = 1.16;
export const BASE_INNER_Y = 0.038;
export const BASE_OUTER_Y = -0.022;

export const IRIS_R_ENTITY = 0.62;
export const IRIS_R_MASC = 0.46;
export const IRIS_R_FEM = 0.54;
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

export interface CubicPt {
  x: number;
  y: number;
}

export function evalCubic(p0: number, p1: number, p2: number, p3: number, s: number): number {
  const u = 1 - s;
  return u * u * u * p0 + 3 * u * u * s * p1 + 3 * u * s * s * p2 + s * s * s * p3;
}

export function evalCubicDeriv(p0: number, p1: number, p2: number, p3: number, s: number): number {
  const u = 1 - s;
  return 3 * u * u * (p1 - p0) + 6 * u * s * (p2 - p1) + 3 * s * s * (p3 - p2);
}

/**
 * Invert monotonic-ish cubic Bezier x(s) -> s using 5 Newton-Raphson iterations.
 * Fast and exact for smooth horizontal eyelid/brow curves.
 */
function solveCubicSForX(x: number, x0: number, x1: number, x2: number, x3: number): number {
  let s = clamp((x - x0) / Math.max(0.001, x3 - x0), 0, 1);
  for (let i = 0; i < 5; i++) {
    const err = evalCubic(x0, x1, x2, x3, s) - x;
    const dx = evalCubicDeriv(x0, x1, x2, x3, s);
    if (Math.abs(dx) < 1e-4) break;
    s = clamp(s - err / dx, 0, 1);
  }
  return s;
}

export interface BrowCurve {
  x0: number; y0: number;
  x1: number; y1: number;
  x2: number; y2: number;
  x3: number; y3: number;
  baseThick: number;
  peakPos: number;
}

export interface HumanRig {
  anatomy: 'masculine' | 'feminine';
  leftX: number;
  rightX: number;
  innerY: number;
  outerY: number;
  u0: CubicPt; u1: CubicPt; u2: CubicPt; u3: CubicPt;
  l0: CubicPt; l1: CubicPt; l2: CubicPt; l3: CubicPt;
  c0: CubicPt; c1: CubicPt; c2: CubicPt; c3: CubicPt; // closed seam
  creaseOffset: number;
  hoodDepth: number;
  aegyoOffset: number;
  irisR: number;
  irisOval: number;
  irisYOffset: number;
  brow: BrowCurve;
}

/**
 * Builds the exact frame-level Bezier eyelid & eyebrow rig for Masculine (Hunter Eye)
 * or Feminine (Idealized Anime-Inspired Eye), driven by independent AnatomyParams + EyePose.
 */
export function buildHumanRig(
  anatomy: 'masculine' | 'feminine',
  params: AnatomyParams,
  pose: EyePose,
): HumanRig {
  const isMasc = anatomy === 'masculine';
  const p = pose.profile;
  const breath = 1 + pose.breath * 0.008;
  const w = params.eyeWidth * lerp(0.92, 1.08, clamp((p.apertureWide - 0.85) / 0.35, 0, 1)) * breath;
  const h = params.eyeHeight * breath;
  const open = clamp(p.apertureOpen, 0.0, 1.38);
  const tilt = params.canthalTilt; // positive lifts outer corner

  // Natural lid-follow when looking up/down (upper lid rides down noticeably on downward gaze)
  const lidFollowUp = pose.pitch > 0 ? pose.pitch * 0.42 : pose.pitch * 0.24;
  const lidFollowLow = pose.pitch > 0 ? pose.pitch * 0.14 : pose.pitch * 0.08;
  const skew = p.apertureSkew; // negative in sadness (lifts inner, drops outer)
  const lowerLift = p.lowerLift * (isMasc ? 0.22 : 0.26);

  const leftX = (isMasc ? -1.16 : -1.13) * w;
  const rightX = (isMasc ? 1.22 : 1.18) * w;

  // Inner medial canthus slightly lower than outer lateral canthus
  const baseInnerY = isMasc ? 0.085 : 0.095;
  const baseOuterY = isMasc ? -0.07 : -0.025;
  const innerY = baseInnerY + tilt * 0.12 - skew * 0.03;
  const outerY = baseOuterY - tilt * 0.22 + skew * 0.04;

  // Vertical opening amplitude modifiers
  const upOpenScale = h * lerp(0.42, 1.0, clamp(open, 0, 1)) + Math.max(0, open - 1) * h * 0.58 + pose.flinch * 0.05;
  const lowOpenScale = h * (0.82 + 0.18 * clamp(open, 0.2, 1.3));

  let u1: CubicPt;
  let u2: CubicPt;
  let l1: CubicPt;
  let l2: CubicPt;

  if (isMasc) {
    // MASCULINE — IDEALIZED HUNTER EYE
    // Sharp decisive rise from medial tear duct to medial-central apex, then sleek,
    // straight-confident horizontal plane calmly veiling top ~24% of the iris into a crisp elevated outer corner.
    const uPeakL = -0.49 * upOpenScale + lidFollowUp * 0.85 + skew * 0.14;
    const uPeakR = -0.45 * upOpenScale + lidFollowUp * 0.95 - skew * 0.16;
    u1 = { x: lerp(leftX, rightX, 0.16), y: Math.min(innerY - 0.06, uPeakL) };
    u2 = { x: lerp(leftX, rightX, 0.78), y: Math.min(outerY - 0.05, uPeakR) };

    // Taut, flat-disciplined lower lid with subtle clean lateral sweep upward
    const lPeakL = Math.max(innerY + 0.04, 0.36 * lowOpenScale - lowerLift * 0.78 + lidFollowLow);
    const lPeakR = Math.max(outerY + 0.06, 0.42 * lowOpenScale - lowerLift * 1.05 + lidFollowLow);
    l1 = { x: lerp(leftX, rightX, 0.28), y: lPeakL };
    l2 = { x: lerp(leftX, rightX, 0.76), y: lPeakR };
  } else {
    // FEMININE — IDEALIZED ANIME-INSPIRED EYE
    // Lush, tall, graceful rounded-almond crown peaking around t≈0.44, flowing smoothly
    // down and outward into a softly upturned, winged outer corner (never a football oval!).
    const uPeakL = -0.82 * upOpenScale + lidFollowUp * 0.92 + skew * 0.22;
    const uPeakR = -0.78 * upOpenScale + lidFollowUp * 0.95 - skew * 0.14;
    u1 = { x: lerp(leftX, rightX, 0.20), y: Math.min(innerY - 0.08, uPeakL) };
    u2 = { x: lerp(leftX, rightX, 0.72), y: Math.min(outerY - 0.08, uPeakR) };

    // Soft, expressive gently flattened-bottom lower bowl rising gracefully at outer corner
    const lPeakL = Math.max(innerY + 0.06, 0.50 * lowOpenScale - lowerLift * 0.88 + lidFollowLow);
    const lPeakR = Math.max(outerY + 0.08, 0.52 * lowOpenScale - lowerLift * 1.12 + lidFollowLow);
    l1 = { x: lerp(leftX, rightX, 0.26), y: lPeakL };
    l2 = { x: lerp(leftX, rightX, 0.74), y: lPeakR };
  }

  // Natural closed-lid seam sits near the lower third (upper lid drops ~84%, lower lifts ~16%)
  const seamY1 = lerp(innerY, l1.y, isMasc ? 0.52 : 0.46) + 0.04;
  const seamY2 = lerp(outerY, l2.y, isMasc ? 0.56 : 0.48) + 0.03;
  const c0: CubicPt = { x: leftX, y: innerY + 0.01 };
  const c1: CubicPt = { x: lerp(leftX, rightX, 0.28), y: seamY1 };
  const c2: CubicPt = { x: lerp(leftX, rightX, 0.72), y: seamY2 };
  const c3: CubicPt = { x: rightX, y: outerY + 0.01 };

  // Blink / closure interpolation
  const lidU = Math.pow(clamp(pose.lid * 1.02, 0, 1), 0.92);
  const lidL = Math.pow(clamp(pose.lid, 0, 1), 0.68);
  const cu0: CubicPt = { x: leftX, y: lerp(c0.y, innerY, lidU) };
  const cu1: CubicPt = { x: lerp(c1.x, u1.x, lidU), y: lerp(c1.y, u1.y, lidU) };
  const cu2: CubicPt = { x: lerp(c2.x, u2.x, lidU), y: lerp(c2.y, u2.y, lidU) };
  const cu3: CubicPt = { x: rightX, y: lerp(c3.y, outerY, lidU) };

  const cl0: CubicPt = { x: leftX, y: lerp(c0.y + 0.004, innerY, lidL) };
  const cl1: CubicPt = { x: lerp(c1.x, l1.x, lidL), y: lerp(c1.y + 0.004, l1.y, lidL) };
  const cl2: CubicPt = { x: lerp(c2.x, l2.x, lidL), y: lerp(c2.y + 0.004, l2.y, lidL) };
  const cl3: CubicPt = { x: rightX, y: lerp(c3.y + 0.004, outerY, lidL) };

  // Double-eyelid crease offset (low & parallel for masculine hunter eye, higher & airy for feminine)
  const creaseOffset = (isMasc ? 0.115 : 0.195) * params.creaseHeight * (0.48 + 0.52 * lidU);
  const aegyoOffset = isMasc ? 0.11 : 0.155;

  // Eyebrow spline with emotional lift & inner furrow/sorrow tilt
  const bLift = p.browLift * 0.18 + (pose.pitch < 0 ? pose.pitch * 0.08 : 0);
  const bInner = p.browInnerTilt * 0.22; // + lifts inner (sad/fear), - drops inner (rage/hunt)
  const arch = params.browArch;

  const brow: BrowCurve = isMasc
    ? {
        // Low-set, sleek, sculpted straight-angled masculine brow
        x0: leftX * 1.10,
        y0: -0.52 - bLift - bInner + arch * 0.04,
        x1: lerp(leftX, rightX, 0.28),
        y1: -0.61 - bLift - bInner * 0.36 - arch * 0.20,
        x2: lerp(leftX, rightX, 0.78),
        y2: -0.71 - bLift + bInner * 0.14 - arch * 0.30,
        x3: rightX * 1.22,
        y3: -0.53 - bLift + bInner * 0.18 + arch * 0.06,
        baseThick: 0.098 * params.browThickness,
        peakPos: 0.72,
      }
    : {
        // Elegantly poised, slender, gracefully arched & finely tapered feminine brow
        x0: leftX * 1.06,
        y0: -0.79 - bLift - bInner + arch * 0.04,
        x1: lerp(leftX, rightX, 0.26),
        y1: -0.98 - bLift - bInner * 0.38 - arch * 0.24,
        x2: lerp(leftX, rightX, 0.70),
        y2: -1.04 - bLift + bInner * 0.18 - arch * 0.30,
        x3: rightX * 1.20,
        y3: -0.78 - bLift + bInner * 0.22 + arch * 0.08,
        baseThick: 0.056 * params.browThickness,
        peakPos: 0.66,
      };

  return {
    anatomy,
    leftX,
    rightX,
    innerY,
    outerY,
    u0: cu0, u1: cu1, u2: cu2, u3: cu3,
    l0: cl0, l1: cl1, l2: cl2, l3: cl3,
    c0, c1, c2, c3,
    creaseOffset,
    hoodDepth: params.hoodDepth,
    aegyoOffset,
    irisR: (isMasc ? IRIS_R_MASC : IRIS_R_FEM) * params.irisSize,
    irisOval: params.irisOval,
    irisYOffset: isMasc ? -0.105 : -0.09,
    brow,
  };
}

/**
 * Evaluates the exact vertical slice of a human eyelid rig at world coordinate x.
 */
export function humanApertureAt(x: number, rig: HumanRig, pose: EyePose): ApertureSlice {
  const { leftX, rightX } = rig;
  const span = Math.max(0.2, rightX - leftX);
  const t = (x - leftX) / span;
  const tc = clamp(t, 0, 1);
  const inRange = t > 0 && t < 1;

  const su = solveCubicSForX(clamp(x, leftX, rightX), rig.u0.x, rig.u1.x, rig.u2.x, rig.u3.x);
  const sl = solveCubicSForX(clamp(x, leftX, rightX), rig.l0.x, rig.l1.x, rig.l2.x, rig.l3.x);

  const upper = evalCubic(rig.u0.y, rig.u1.y, rig.u2.y, rig.u3.y, su);
  const lower = evalCubic(rig.l0.y, rig.l1.y, rig.l2.y, rig.l3.y, sl);

  const dux = evalCubicDeriv(rig.u0.x, rig.u1.x, rig.u2.x, rig.u3.x, su);
  const duy = evalCubicDeriv(rig.u0.y, rig.u1.y, rig.u2.y, rig.u3.y, su);
  const dlx = evalCubicDeriv(rig.l0.x, rig.l1.x, rig.l2.x, rig.l3.x, sl);
  const dly = evalCubicDeriv(rig.l0.y, rig.l1.y, rig.l2.y, rig.l3.y, sl);

  const upperSlope = clamp(duy / Math.max(0.05, dux), -4.5, 4.5);
  const lowerSlope = clamp(dly / Math.max(0.05, dlx), -4.5, 4.5);

  // Tapered double-lid crease: hugs tighter near medial corner, graceful parallel band across center,
  // fades neatly out past the lateral corner.
  const isMasc = rig.anatomy === 'masculine';
  const creaseTaper = isMasc
    ? Math.pow(Math.sin(Math.PI * clamp(tc * 0.96 + 0.02, 0, 1)), 0.58)
    : Math.pow(Math.sin(Math.PI * clamp(tc * 0.94 + 0.03, 0, 1)), 0.52);
  // Subtle lateral hood drift when closed
  const creaseFlat = (1 - pose.lid) * 0.04 * creaseTaper;
  const upperCrease = upper - rig.creaseOffset * creaseTaper + creaseFlat;

  // Lower subtle aegyo-sal / tarsal fullness crease
  const lowerTaper = Math.sin(Math.PI * tc);
  const lowerCrease = lower + rig.aegyoOffset * Math.pow(Math.max(0, lowerTaper), 0.72);

  const midline = lerp(rig.innerY, rig.outerY, tc);
  const shapeU = inRange ? Math.sin(Math.PI * tc) : 0;
  const shapeL = shapeU;

  return {
    t,
    inRange,
    upper,
    lower,
    upperCrease,
    lowerCrease,
    su: shapeU,
    sl: shapeL,
    midline,
    leftX,
    rightX,
    upperSlope,
    lowerSlope,
  };
}

/** Evaluates eyebrow spline coverage at (x, y) with tight AABB early-out. */
export function browCoverageAt(x: number, y: number, rig: HumanRig): { cov: number; dirX: number; dirY: number; t: number } {
  const b = rig.brow;
  const minY = Math.min(b.y0, b.y1, b.y2, b.y3) - b.baseThick - 0.12;
  const maxY = Math.max(b.y0, b.y1, b.y2, b.y3) + b.baseThick + 0.08;
  if (y < minY || y > maxY || x < b.x0 - 0.10 || x > b.x3 + 0.10) return { cov: 0, dirX: 1, dirY: 0, t: 0 };
  const s = solveCubicSForX(clamp(x, b.x0, b.x3), b.x0, b.x1, b.x2, b.x3);
  const bx = evalCubic(b.x0, b.x1, b.x2, b.x3, s);
  const by = evalCubic(b.y0, b.y1, b.y2, b.y3, s);
  const dx = evalCubicDeriv(b.x0, b.x1, b.x2, b.x3, s);
  const dy = evalCubicDeriv(b.y0, b.y1, b.y2, b.y3, s);
  const len = Math.hypot(dx, dy) || 1;
  const tx = dx / len;
  const ty = dy / len;

  const rx = x - bx;
  const ry = y - by;
  const perp = Math.abs(-ry * tx + rx * ty);
  const along = rx * tx + ry * ty;

  // Sculpted thickness taper: crisp soft-feathered head, strong body, slender tail
  const isMasc = rig.anatomy === 'masculine';
  const head = sstep(0.0, isMasc ? 0.09 : 0.14, s);
  const tail = 1 - sstep(isMasc ? 0.56 : 0.50, 1.0, s);
  const archBoost = isMasc ? 0.06 * gauss(s - 0.72, 0.18) : 0.0;
  const headBase = isMasc ? 0.58 : 0.28;
  const halfThick = b.baseThick * (headBase + (1 - headBase) * head) * (0.12 + 0.88 * Math.pow(tail, isMasc ? 0.88 : 0.95)) + archBoost;

  const endFade = s <= 0.001 || s >= 0.999 ? 1 - sstep(0.0, 0.06, Math.abs(along)) : 1;
  if (endFade <= 0.01) return { cov: 0, dirX: tx, dirY: ty, t: s };

  // Soft crisp bottom edge, slightly softer feathered top edge (classic anime/realistic brow!)
  const signedPerp = ry * tx - rx * ty; // >0 below center
  const edgeSoft = signedPerp > 0 ? halfThick * 0.42 : halfThick * 0.62;
  const cov = (1 - sstep(halfThick - edgeSoft, halfThick + 0.015, perp)) * endFade * (0.52 + 0.48 * head);
  return { cov, dirX: tx, dirY: ty, t: s };
}

/**
 * Computes the vertical profile of the ENTITY organism's muscular ocular aperture
 * at horizontal coordinate x. Preserved from Gemini Carbon and enhanced with AnatomyParams.
 */
export function entityApertureAt(x: number, pose: EyePose, params: AnatomyParams): ApertureSlice {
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
  const tilt = params.canthalTilt;
  const midline =
    lerp(BASE_INNER_Y + skew * 0.08 + tilt * 0.14, BASE_OUTER_Y - skew * 0.08 - tilt * 0.18, tc) -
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

  const ch = params.creaseHeight;
  const upperCrease = midline - (0.78 + 0.06 * open) * ch * sc * breath + pose.pitch * 0.09 * sc - (1 - pose.lid) * 0.025;
  const lowerCrease = midline + (0.71 + 0.05 * open) * ch * sc * breath - p.lowerLift * 0.08 * sc + (1 - pose.lid) * 0.018;

  const dsu = inRange
    ? (0.96 * Math.pow(tc, -0.04) * Math.pow(1 - tc, 1.14) - 1.14 * Math.pow(tc, 0.96) * Math.pow(1 - tc, 0.14)) / (NU * span)
    : 0;
  const dsl = inRange
    ? (1.08 * Math.pow(tc, 0.08) * Math.pow(1 - tc, 0.98) - 0.98 * Math.pow(tc, 1.08) * Math.pow(1 - tc, -0.02)) / (NL * span)
    : 0;
  const upperSlope = clamp(-upperAmp * lidU * dsu, -4, 4);
  const lowerSlope = clamp(lowerAmp * lidL * dsl, -4, 4);

  return { t, inRange, upper, lower, upperCrease, lowerCrease, su, sl, midline, leftX, rightX, upperSlope, lowerSlope };
}

/**
 * Polar outer radius of the self-contained floating ENTITY organism mantle at angle theta.
 */
export function mantleOuterRadius(theta: number, pose: EyePose, params: AnatomyParams): number {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const p = pose.profile;
  const breath = 1 + pose.breath * 0.018;
  const rx = 1.46 * (0.9 + 0.1 * p.apertureWide) * params.eyeWidth * breath;
  const ry = 0.99 * (0.94 + 0.06 * Math.min(1.2, Math.max(0.5, p.apertureOpen))) * (0.88 + 0.12 * params.eyeHeight) * breath;
  const base = (rx * ry) / Math.sqrt(ry * ry * c * c + rx * rx * s * s);
  const lateral = Math.pow(Math.abs(c), 4.2) * 0.28 * (c > 0 ? 1.06 : 0.96);
  const tension = clamp(p.hoodTension * params.hoodDepth, 0, 1.4);
  const skew = p.apertureSkew;
  const lobes =
    0.032 * Math.sin(theta * 3 + 0.55) +
    0.022 * Math.cos(theta * 2 - 0.25 + skew * 0.7) +
    (0.014 + tension * 0.012) * Math.sin(theta * 5 - 1.1 + pose.time * 0.35) +
    (0.008 + tension * 0.01) * Math.sin(theta * 12 + 0.5 - pose.time * 0.22);
  return base + lateral + lobes;
}

/**
 * Normalized morphing pupil field at iris-plane coordinates (un, vn) normalized by iris radii.
 * Returns <= 1 inside the pupil, 1 on the exact margin, > 1 outside.
 *
 * In 'auto' mode:
 *  - Entity smoothly morphs between oval, razor slit, W-bar, diamond, and skewed shapes.
 *  - Human models stay crisp, anatomically convincing & circular (zero ugly blobs!),
 *    while still reacting naturally in size (constriction in rage/focus, dilation in love/fear/shock).
 */
export function pupilField(
  un: number,
  vn: number,
  theta: number,
  baseSize: number,
  profile: EmotionProfile,
  time: number,
  anatomy: AnatomyId,
  pupilShapeOverride: AnatomyParams['pupilShape'],
): number {
  const isHuman = anatomy !== 'entity';

  let aspect = profile.pupilAspect;
  let wave = profile.pupilWave;
  let pinch = profile.pupilPinch;
  let lobes = profile.pupilLobes;
  let lobeAmp = profile.pupilLobeAmp;
  let skew = profile.pupilSkew;
  let ruffJitter = profile.pupilRuffJitter;

  if (pupilShapeOverride === 'round' || (pupilShapeOverride === 'auto' && isHuman)) {
    aspect = 1.0;
    wave = 0.0;
    pinch = 0.0;
    lobes = 0;
    lobeAmp = 0.0;
    skew = 0.0;
    ruffJitter = isHuman ? Math.min(0.08, ruffJitter * 0.25) : Math.min(0.16, ruffJitter);
  } else if (pupilShapeOverride === 'slit') {
    aspect = 0.19;
    wave = 0.0;
    pinch = 0.94;
    lobes = 0;
    lobeAmp = 0.0;
    skew = 0.0;
  } else if (pupilShapeOverride === 'diamond') {
    aspect = 0.88;
    wave = 0.0;
    pinch = 0.82;
    lobes = 4;
    lobeAmp = 0.05;
    skew = 0.0;
  } else if (pupilShapeOverride === 'w-bar') {
    aspect = 2.25;
    wave = 0.92;
    pinch = 0.22;
    lobes = 0;
    lobeAmp = 0.0;
    skew = 0.0;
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
  let rx = clamp(baseSize * Math.pow(k, 0.68), 0.04, 0.80);
  let ry = clamp(baseSize / Math.pow(k, 0.56), 0.055, 0.82);

  if (k < 0.35 && pinch > 0.4) {
    const slitBoost = (0.35 - k) / 0.23;
    ry = clamp(ry + slitBoost * 0.22, 0.22, 0.86);
    rx = clamp(rx * (1 - slitBoost * 0.24), 0.034, 0.52);
  }

  let vw = v;
  let ryLocal = ry;
  if (wave > 0.004) {
    const waveOffset = Math.cos(u * 8.4) * Math.exp(-u * u * 0.55);
    vw += wave * 0.145 * waveOffset;
    ryLocal *= 1 - wave * 0.3 * (0.45 + 0.55 * Math.exp(-u * u * 4.5));
  }

  const pClamp = clamp(pinch, 0, 1);
  const exp = lerp(2.0, 1.12, pClamp);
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
      0.025 *
      ruffJitter;
    d /= 1 + ruff;
  }

  return d;
}

// ---------------------------------------------------------------------------
// Pre-baked 128x128 iris micro-detail LUT (crypt & fleck density) for O(1) lookup
// ---------------------------------------------------------------------------
export const IRIS_LUT_SIZE = 128;
export const IRIS_CRYPT_LUT = new Float32Array(IRIS_LUT_SIZE * IRIS_LUT_SIZE);
export const IRIS_FLECK_LUT = new Float32Array(IRIS_LUT_SIZE * IRIS_LUT_SIZE);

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
  t: number;       // 0..1 along eyelid curve
  upper: boolean;
  len: number;
  angle: number;   // radians outward from straight up (-PI/2) or down (+PI/2)
  curl: number;    // upward/outward quadratic curve
  thick: number;   // root thickness weight
  cluster: number; // 0..1 core strength
}

export const VEINS: VeinBranch[] = [];
export const CILIA: CiliumSeed[] = [];
export const FILAMENTS: FilamentSeed[] = [];
export const PAPILLAE: PapillaSeed[] = [];
export const SPORES: SporeSeed[] = [];
export const LASHES_MASC: LashSeed[] = [];
export const LASHES_FEM: LashSeed[] = [];

{
  // Bake crypts & flecks into fast 128x128 LUT mapped over [-1.1, 1.1]
  const rnd = mulberry(1977);
  const crypts: { x: number; y: number; r: number; s: number; ca: number; sa: number }[] = [];
  const flecks: { x: number; y: number; r: number; s: number; bright: boolean }[] = [];
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2;
    const rad = 0.28 + 0.66 * Math.pow(rnd(), 0.78);
    crypts.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad, r: 0.036 + rnd() * 0.088, s: 0.4 + rnd() * 0.55, ca: Math.cos(a), sa: Math.sin(a) });
  }
  for (let i = 0; i < 84; i++) {
    const a = rnd() * Math.PI * 2;
    const rad = 0.18 + 0.78 * rnd();
    flecks.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad, r: 0.018 + rnd() * 0.044, s: 0.35 + rnd() * 0.65, bright: rnd() > 0.22 });
  }

  for (let py = 0; py < IRIS_LUT_SIZE; py++) {
    const ty = (py / (IRIS_LUT_SIZE - 1)) * 2.2 - 1.1;
    for (let px = 0; px < IRIS_LUT_SIZE; px++) {
      const tx = (px / (IRIS_LUT_SIZE - 1)) * 2.2 - 1.1;
      if (tx * tx + ty * ty > 1.25) continue;
      let cA = 0;
      let fA = 0;
      for (let k = 0; k < crypts.length; k++) {
        const fe = crypts[k];
        const dx = tx - fe.x;
        const dy = ty - fe.y;
        if (dx > 0.24 || dx < -0.24 || dy > 0.24 || dy < -0.24) continue;
        const dist = h2((dx * fe.ca + dy * fe.sa) / (fe.r * 1.9), (-dx * fe.sa + dy * fe.ca) / fe.r);
        if (dist < 1) cA = Math.max(cA, (1 - dist) * fe.s);
      }
      for (let k = 0; k < flecks.length; k++) {
        const fe = flecks[k];
        const dx = tx - fe.x;
        const dy = ty - fe.y;
        if (dx > 0.11 || dx < -0.11 || dy > 0.11 || dy < -0.11) continue;
        const dist = h2(dx, dy) / fe.r;
        if (dist < 1) {
          if (fe.bright) fA = Math.max(fA, (1 - dist) * fe.s);
          else cA = Math.max(cA, (1 - dist) * fe.s * 0.8);
        }
      }
      const idx = py * IRIS_LUT_SIZE + px;
      IRIS_CRYPT_LUT[idx] = cA;
      IRIS_FLECK_LUT[idx] = fA;
    }
  }

  // Branching scleral/choroidal capillaries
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
      if (dist < 0.60 || dist > 1.18) break;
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

  // Entity radial cilia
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
    PAPILLAE.push({
      theta: pr() * Math.PI * 2,
      u: 0.68 + pr() * 0.24,
      r: 0.022 + pr() * 0.038,
      bright: 0.45 + pr() * 0.55,
    });
  }

  // Floating ambient spores/dust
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

  // MASCULINE LASHES: short, crisp, natural, outward-swept (clean hunter definition, subtle outer flick)
  const mr = mulberry(6113);
  const mascUpperT = [0.22, 0.32, 0.42, 0.52, 0.60, 0.68, 0.75, 0.81, 0.87, 0.92, 0.96, 0.99];
  for (const ct of mascUpperT) {
    const outer = 0.68 + 0.92 * sstep(0.50, 0.96, ct);
    LASHES_MASC.push({
      t: ct,
      upper: true,
      len: (0.065 + 0.065 * outer) * (0.9 + mr() * 0.2),
      angle: lerp(-0.35, 1.24, Math.pow(ct, 1.15)),
      curl: 0.18,
      thick: 0.85 + 0.25 * sstep(0.55, 0.95, ct),
      cluster: 0.92,
    });
  }
  const mascLowerT = [0.46, 0.58, 0.70, 0.80, 0.88];
  for (const ct of mascLowerT) {
    LASHES_MASC.push({
      t: ct,
      upper: false,
      len: 0.036 + mr() * 0.024,
      angle: lerp(0.0, 0.72, ct),
      curl: 0.1,
      thick: 0.48,
      cluster: 0.52,
    });
  }

  // FEMININE LASHES: sculpted velvety anime-realistic tapered sweeping wedges (thick anchor -> razor tip!)
  // Strongly flared outward & curving gracefully upward along the outer half.
  const fmr = mulberry(8209);
  const femUpperSpecs: [number, number, number][] = [
    // [t along lid, length, base-thickness]
    [0.24, 0.11, 0.72],
    [0.34, 0.15, 0.86],
    [0.44, 0.18, 0.96],
    [0.54, 0.21, 1.05],
    [0.63, 0.25, 1.16],
    [0.72, 0.29, 1.26],
    [0.80, 0.33, 1.32],
    [0.87, 0.35, 1.28],
    [0.93, 0.34, 1.18],
    [0.98, 0.28, 1.02],
  ];
  for (const [ct, len, thick] of femUpperSpecs) {
    // Graceful progressive fan: slightly inward-up at 0.24, straight-up-out at 0.44, lush sweeping right at 0.72-0.98
    const baseAngle = lerp(-0.56, 1.22, Math.pow((ct - 0.18) / 0.82, 0.92));
    LASHES_FEM.push({
      t: ct,
      upper: true,
      len,
      angle: baseAngle,
      curl: lerp(0.18, 0.52, ct),
      thick,
      cluster: 1.0,
    });
    // Fine secondary feathered accent wisp tucked slightly behind outer clusters
    if (ct >= 0.48) {
      LASHES_FEM.push({
        t: clamp(ct - 0.04, 0.2, 0.98),
        upper: true,
        len: len * (0.58 + fmr() * 0.14),
        angle: baseAngle - 0.14,
        curl: 0.28,
        thick: thick * 0.58,
        cluster: 0.78,
      });
    }
  }
  // Delicate sweeping feminine lower lashes (mostly outer two-thirds, feathered downward-outward)
  const femLowerSpecs: [number, number, number][] = [
    [0.36, 0.065, 0.56],
    [0.48, 0.080, 0.64],
    [0.59, 0.095, 0.72],
    [0.70, 0.105, 0.76],
    [0.79, 0.105, 0.74],
    [0.87, 0.095, 0.68],
    [0.93, 0.075, 0.58],
  ];
  for (const [ct, len, thick] of femLowerSpecs) {
    LASHES_FEM.push({
      t: ct,
      upper: false,
      len,
      angle: lerp(-0.18, 0.96, (ct - 0.30) / 0.66),
      curl: 0.24,
      thick,
      cluster: 0.76,
    });
  }
}

export function sampleIrisLut(tx: number, ty: number): [number, number] {
  const fx = ((tx + 1.1) / 2.2) * (IRIS_LUT_SIZE - 1);
  const fy = ((ty + 1.1) / 2.2) * (IRIS_LUT_SIZE - 1);
  const ix = Math.round(fx);
  const iy = Math.round(fy);
  if (ix < 0 || iy < 0 || ix >= IRIS_LUT_SIZE || iy >= IRIS_LUT_SIZE) return [0, 0];
  const idx = iy * IRIS_LUT_SIZE + ix;
  return [IRIS_CRYPT_LUT[idx], IRIS_FLECK_LUT[idx]];
}

export function gaussFalloff(x: number, s: number): number {
  return gauss(x, s);
}
