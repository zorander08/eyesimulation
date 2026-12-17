import { clamp, gauss, h2, lerp, mulberry, sstep } from './math';
import type { AnatomyId, AnatomyParams, EmotionProfile, EyePose } from './types';

export const ENTITY_INNER_X = -1.12;
export const ENTITY_OUTER_X = 1.16;
export const ENTITY_INNER_Y = 0.038;
export const ENTITY_OUTER_Y = -0.022;

export const IRIS_D = 0.88;

export function getBaseIrisRadius(anatomy: AnatomyId, params: AnatomyParams): number {
  const base = anatomy === 'entity' ? 0.62 : anatomy === 'masculine' ? 0.5 : 0.575;
  return base * clamp(params.irisSize, 0.72, 1.28);
}

export function getIrisCenterYOffset(anatomy: AnatomyId): number {
  if (anatomy === 'masculine') return -0.042;
  if (anatomy === 'feminine') return -0.028;
  return 0;
}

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
  /** Upper orbital/brow-fold crest y (used on human eyes) */
  browFold: number;
  /** Crease visibility weight 0..1 */
  creaseMask: number;
  su: number;
  sl: number;
  midline: number;
  leftX: number;
  rightX: number;
  innerY: number;
  outerY: number;
  upperSlope: number;
  lowerSlope: number;
  /** Upper lashline thickness in world units (human) */
  lashLineW: number;
}

// ---------------------------------------------------------------------------
// 1. ENTITY — Unknown non-human biological organism
// ---------------------------------------------------------------------------

function apertureAtEntity(x: number, pose: EyePose, params: AnatomyParams): ApertureSlice {
  const p = pose.profile;
  const breath = 1 + pose.breath * 0.015;
  const wMul = p.apertureWide * params.eyeWidth * breath;
  const leftX = ENTITY_INNER_X * wMul;
  const rightX = ENTITY_OUTER_X * wMul;
  const span = Math.max(0.2, rightX - leftX);
  const t = (x - leftX) / span;
  const tc = clamp(t, 0, 1);
  const inRange = t > 0 && t < 1;

  const su = inRange ? (Math.pow(tc, 0.96) * Math.pow(1 - tc, 1.14)) / NU : 0;
  const sl = inRange ? (Math.pow(tc, 1.08) * Math.pow(1 - tc, 0.98)) / NL : 0;
  const sc = inRange ? (Math.pow(tc, 0.94) * Math.pow(1 - tc, 1.0)) / NC : 0;

  const skew = p.apertureSkew;
  const tilt = params.canthalTilt;
  const innerY = ENTITY_INNER_Y + skew * 0.08 + tilt * 0.5;
  const outerY = ENTITY_OUTER_Y - skew * 0.08 - tilt * 0.5;

  // Subtle living organic undulation on the non-human valve
  const orgWave = inRange ? 0.008 * Math.sin(tc * Math.PI * 3 + pose.time * 0.9) * sc : 0;
  const midline =
    lerp(innerY, outerY, tc) -
    0.018 * Math.sin(Math.PI * tc) +
    skew * 0.06 * Math.sin(Math.PI * 2 * tc) * sc +
    orgWave;

  const lidFollow = pose.pitch > 0 ? pose.pitch * 0.44 : pose.pitch * 0.22;
  const open = Math.max(0.0, p.apertureOpen * params.eyeOpenness);
  const upperAmp = Math.max(0.06, (0.61 * open * params.upperArch * breath) - lidFollow + pose.flinch * 0.06);
  const lowerAmp = Math.max(
    0.06,
    0.54 * (0.76 + 0.24 * open) * params.lowerCurve * breath - p.lowerLift * 0.22 + pose.pitch * 0.14,
  );

  // Asymmetric recoil (disgust) + subtle sorrow/fierce slant
  const slant = p.browSlant;
  const asymU = clamp(1 + skew * (tc - 0.5) * 0.58 - slant * (tc - 0.45) * 0.42, 0.45, 1.45);
  const asymL = clamp(1 - skew * (tc - 0.5) * 0.42, 0.5, 1.4);

  const upperOpen = midline - upperAmp * su * asymU - pose.yaw * 0.03 * (tc - 0.5) * su;
  const lowerOpen = midline + lowerAmp * sl * asymL + pose.yaw * 0.02 * (tc - 0.5) * sl;

  const closed = midline + 0.05 * Math.pow(Math.max(0, Math.sin(Math.PI * tc)), 0.85);
  const lidU = clamp(pose.lid * 1.06 - 0.04 * su, 0, 1);
  const lidL = clamp(pose.lid, 0, 1);
  const upper = lerp(closed, upperOpen, Math.pow(lidU, 0.92));
  const lower = lerp(closed + 0.005, lowerOpen, Math.pow(lidL, 0.72));

  const cScale = params.creaseHeight;
  const upperCrease =
    midline - (0.78 + 0.06 * open) * cScale * sc * breath + pose.pitch * 0.09 * sc - (1 - pose.lid) * 0.025;
  const lowerCrease =
    midline + (0.71 + 0.05 * open) * sc * breath - p.lowerLift * 0.08 * sc + (1 - pose.lid) * 0.018;

  const dsu = inRange
    ? (0.96 * Math.pow(Math.max(0.002, tc), -0.04) * Math.pow(1 - tc, 1.14) -
        1.14 * Math.pow(tc, 0.96) * Math.pow(Math.max(0.002, 1 - tc), 0.14)) /
      (NU * span)
    : 0;
  const dsl = inRange
    ? (1.08 * Math.pow(tc, 0.08) * Math.pow(1 - tc, 0.98) -
        0.98 * Math.pow(tc, 1.08) * Math.pow(Math.max(0.002, 1 - tc), -0.02)) /
      (NL * span)
    : 0;

  return {
    t,
    inRange,
    upper,
    lower,
    upperCrease,
    lowerCrease,
    browFold: upperCrease - 0.14,
    creaseMask: inRange ? clamp(su * 1.5, 0, 1) : 0,
    su,
    sl,
    midline,
    leftX,
    rightX,
    innerY,
    outerY,
    upperSlope: clamp(-upperAmp * lidU * dsu, -4, 4),
    lowerSlope: clamp(lowerAmp * lidL * dsl, -4, 4),
    lashLineW: 0,
  };
}

// ---------------------------------------------------------------------------
// 2. MASCULINE — Idealized Hunter Eye (sleek, elongated, taut, hooded)
// ---------------------------------------------------------------------------

function evalMascShape(tc: number, arch: number): { su: number; sl: number; beak: number } {
  if (tc <= 0 || tc >= 1) return { su: 0, sl: 0, beak: 0 };
  // Smoothly continuous downward-angled medial lacrimal beak (zero step at tc=0!)
  const beak =
    0.044 *
    sstep(0, 0.045, tc) *
    Math.exp(-Math.pow((tc - 0.06) / 0.075, 2)) *
    (1 - sstep(0.13, 0.26, tc));

  // Architectural, firm, sleek flat-arched Hunter upper lid:
  // rises cleanly from the pointed inner corner, holds a confident taut plateau across 0.24..0.72,
  // then angles sharply down into the elevated pointed outer canthus.
  const s = Math.sin(Math.PI * Math.pow(tc, 0.86));
  const flatExp = lerp(0.5, 0.78, clamp((arch - 0.6) / 0.8, 0, 1));
  const rawU = Math.pow(Math.max(0, s), flatExp);
  const plateau = 1 - 0.14 * Math.exp(-Math.pow((tc - 0.49) / 0.22, 2)) * clamp(1.3 - arch * 0.45, 0.2, 1.15);
  const innerTaperU = Math.pow(sstep(0, 0.15, tc), 0.76);
  const outerTaperU = Math.pow(sstep(1, 0.8, tc), 0.82);
  const su = clamp(rawU * plateau * (0.2 + 0.8 * innerTaperU) * (0.22 + 0.78 * outerTaperU) * 1.12, 0, 1.04);

  // Taut, nearly straight upward-sweeping Hunter lower lid
  const slBase = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(tc, 1.04))), 0.62);
  const slFlat = 1 - 0.16 * Math.exp(-Math.pow((tc - 0.52) / 0.26, 2));
  const innerTaperL = Math.pow(sstep(0, 0.19, tc), 0.85);
  const outerTaperL = Math.pow(sstep(1, 0.82, tc), 0.76);
  const sl = clamp(slBase * slFlat * (0.16 + 0.84 * innerTaperL) * (0.24 + 0.76 * outerTaperL) * 1.12, 0, 1.02);

  return { su, sl, beak };
}

function evalMascY(
  tc: number,
  pose: EyePose,
  params: AnatomyParams,
  innerY: number,
  outerY: number,
): { upper: number; lower: number; midline: number; su: number; sl: number; upperOpen: number } {
  const p = pose.profile;
  const { su, sl, beak } = evalMascShape(tc, params.upperArch);

  const skew = p.apertureSkew;
  const slant = p.browSlant; // >0 sad (inner up, outer droop), <0 fierce (inner down, outer taut)
  const midline =
    lerp(innerY, outerY, tc) +
    beak +
    skew * 0.045 * Math.sin(Math.PI * 2 * tc) * su +
    slant * 0.055 * (tc - 0.42) * Math.sin(Math.PI * tc);

  const open = Math.max(0, p.apertureOpen * params.eyeOpenness);
  const lidFollow = pose.pitch > 0 ? pose.pitch * 0.36 : pose.pitch * 0.2;
  const breath = 1 + pose.breath * 0.008;

  // Sleek, commanding, balanced Hunter Eye (~3.85:1 width:height — magnetic, never overly squinted!)
  const upperAmp = Math.max(
    0.04,
    0.375 * open * (0.86 + 0.16 * params.upperArch) * breath - lidFollow + pose.flinch * 0.05,
  );
  const lowerAmp = Math.max(
    0.04,
    0.325 * (0.72 + 0.28 * open) * (0.58 + 0.54 * params.lowerCurve) * breath -
      p.lowerLift * 0.15 +
      pose.pitch * 0.1,
  );

  // Subtle expressive emotional asymmetry
  const asymU = clamp(
    1 + skew * (tc - 0.5) * 0.48 - slant * (tc - 0.42) * 0.52,
    0.42,
    1.42,
  );
  const asymL = clamp(
    1 - skew * (tc - 0.5) * 0.36 - (slant < 0 ? slant * 0.12 : 0),
    0.48,
    1.35,
  );

  const upperOpen = midline - upperAmp * su * asymU - pose.yaw * 0.022 * (tc - 0.5) * su;
  const lowerOpen = midline + lowerAmp * sl * asymL + pose.yaw * 0.015 * (tc - 0.5) * sl;

  // Human eyes close mostly by the upper lid descending to meet the gently-raised lower lid!
  const closed = lerp(midline, lowerOpen, 0.56) + 0.015 * Math.sin(Math.PI * tc);
  const lidU = clamp(pose.lid * 1.03 - 0.02 * su, 0, 1);
  const lidL = clamp(pose.lid, 0, 1);
  const upper = lerp(closed, upperOpen, Math.pow(lidU, 0.88));
  const lower = lerp(closed + 0.004, lowerOpen, Math.pow(lidL, 0.62));

  return { upper, lower, midline, su, sl, upperOpen };
}

function apertureAtMasculine(x: number, pose: EyePose, params: AnatomyParams): ApertureSlice {
  const p = pose.profile;
  const wMul = (0.94 + 0.06 * p.apertureWide) * params.eyeWidth;
  const leftX = -1.35 * wMul;
  const rightX = 1.38 * wMul;
  const span = Math.max(0.25, rightX - leftX);
  const t = (x - leftX) / span;
  const tc = clamp(t, 0, 1);
  const inRange = t > 0 && t < 1;

  const tilt = params.canthalTilt;
  const innerY = 0.045 + tilt * 0.72 - p.browSlant * 0.018;
  const outerY = -0.026 - tilt * 0.96 + p.browSlant * 0.055;

  const cur = evalMascY(tc, pose, params, innerY, outerY);

  // Finite-difference tangent slopes
  let upperSlope = (outerY - innerY) / span;
  let lowerSlope = upperSlope;
  if (inRange) {
    const eps = 0.008;
    const a = evalMascY(clamp(tc - eps, 0.0005, 0.9995), pose, params, innerY, outerY);
    const b = evalMascY(clamp(tc + eps, 0.0005, 0.9995), pose, params, innerY, outerY);
    const dx = Math.max(0.001, (clamp(tc + eps, 0.0005, 0.9995) - clamp(tc - eps, 0.0005, 0.9995)) * span);
    upperSlope = clamp((b.upper - a.upper) / dx, -4, 4);
    lowerSlope = clamp((b.lower - a.lower) / dx, -4, 4);
  }

  // Low, tight, naturally hooded supratarsal crease (narrower laterally under the brow overhang!)
  const tExt = clamp((t + 0.04) / 1.09, 0, 1);
  const creaseEnv = Math.sin(Math.PI * Math.pow(tExt, 0.92));
  const hood = clamp(params.hooding, 0, 1.25);
  const baseGap = lerp(0.145, 0.068, clamp(hood / 1.1, 0, 1)) * params.creaseHeight;
  // Slightly more visible medially, tightly tucked along the outer-middle (signature hunter hood!)
  const latTuck = lerp(1.18, 0.58, sstep(0.28, 0.88, tc) * clamp(hood, 0, 1));
  const openRef = inRange ? cur.upperOpen : lerp(innerY, outerY, tc);
  const creaseLift = (1 - pose.lid) * 0.045 + clamp(p.apertureOpen - 1, -0.2, 0.35) * -0.04;
  const upperCrease =
    lerp(openRef, cur.upper, 0.14) -
    (baseGap * latTuck * (0.35 + 0.65 * creaseEnv) + 0.025) -
    creaseLift +
    p.browSlant * 0.06 * (tc - 0.5) +
    pose.pitch * 0.05;

  // Low, sculpted, straight-angled Hunter orbital hood/brow-ridge shadow (no face/forehead!)
  const browFold =
    lerp(-0.34, -0.46, tc) -
    lerp(0.18, 0.06, clamp(hood, 0, 1)) -
    0.06 * Math.sin(Math.PI * tc) +
    (p.browSlant < 0 ? -p.browSlant * 0.09 * (1 - tc * 0.65) : p.browSlant * 0.06 * (tc - 0.35)) +
    p.hoodTension * 0.035 * (1 - tc * 0.5);

  // Lean, crisp, subtle lower-lid fold line
  const lowerCrease = cur.lower + (0.12 + 0.07 * Math.sin(Math.PI * tc)) * (1 - p.lowerLift * 0.25);

  // Firm, bold, sleek masculine upper lashline (dense natural root framing the hunter gaze)
  const lashLineW =
    inRange
      ? (0.014 + 0.048 * Math.pow(Math.sin(Math.PI * Math.pow(tc, 0.76)), 0.62) * (0.68 + 0.42 * tc)) *
        params.lashLine *
        (0.72 + 0.28 * pose.lid)
      : 0;

  const creaseMask =
    t > -0.02 && t < 1.04
      ? sstep(-0.02, 0.14, t) * (1 - sstep(0.82, 1.04, t)) * (0.28 + 0.72 * pose.lid)
      : 0;

  return {
    t,
    inRange,
    upper: cur.upper,
    lower: cur.lower,
    upperCrease,
    lowerCrease,
    browFold,
    creaseMask,
    su: cur.su,
    sl: cur.sl,
    midline: cur.midline,
    leftX,
    rightX,
    innerY,
    outerY,
    upperSlope,
    lowerSlope,
    lashLineW,
  };
}

// ---------------------------------------------------------------------------
// 3. FEMININE — Idealized Anime-Inspired Eye (graceful, luminous, expressive)
// ---------------------------------------------------------------------------

function evalFemShape(tc: number, arch: number): { su: number; sl: number; beak: number; flick: number } {
  if (tc <= 0 || tc >= 1) return { su: 0, sl: 0, beak: 0, flick: 0 };
  // Delicate, smoothly continuous medial tear-duct dip (zero step at tc=0)
  const beak =
    0.036 *
    sstep(0, 0.045, tc) *
    Math.exp(-Math.pow((tc - 0.055) / 0.068, 2)) *
    (1 - sstep(0.12, 0.24, tc));
  // Subtle graceful upward S-curve lift toward the outer corner (smoothly vanishes at 1)
  const flick = -0.026 * Math.pow(sstep(0.74, 0.96, tc), 1.4) * (1 - sstep(0.97, 1.0, tc) * 0.2);

  // Lyrical, high-arched, sweeping asymmetrical almond-petal upper lid (peaks around t ≈ 0.47)
  const warpedU = Math.pow(tc, 0.92);
  const archExp = lerp(0.96, 0.72, clamp((arch - 0.6) / 0.8, 0, 1));
  const rawU = Math.pow(Math.max(0, Math.sin(Math.PI * warpedU)), archExp);
  // Soft concave-to-convex elegance at inner corner, graceful sweeping taper to outer corner
  const innerTaperU = Math.pow(sstep(0, 0.14, tc), 0.85);
  const outerTaperU = Math.pow(sstep(1, 0.86, tc), 0.88);
  // Subtle extra fullness across the central-outer dome for expressive premium-anime beauty
  const crown = 1 + 0.07 * Math.exp(-Math.pow((tc - 0.49) / 0.22, 2));
  const su = clamp(rawU * crown * (0.22 + 0.78 * innerTaperU) * (0.24 + 0.76 * outerTaperU), 0, 1.12);

  // Soft, luminous, smoothly cupped lower lid peaking slightly laterally (t ≈ 0.56)
  const warpedL = Math.pow(tc, 1.12);
  const rawL = Math.pow(Math.max(0, Math.sin(Math.PI * warpedL)), 0.84);
  const innerTaperL = Math.pow(sstep(0, 0.18, tc), 0.9);
  const outerTaperL = Math.pow(sstep(1, 0.88, tc), 0.82);
  const sl = clamp(rawL * (0.18 + 0.82 * innerTaperL) * (0.28 + 0.72 * outerTaperL) * 1.04, 0, 1.08);

  return { su, sl, beak, flick };
}

function evalFemY(
  tc: number,
  pose: EyePose,
  params: AnatomyParams,
  innerY: number,
  outerY: number,
): { upper: number; lower: number; midline: number; su: number; sl: number; upperOpen: number } {
  const p = pose.profile;
  const { su, sl, beak, flick } = evalFemShape(tc, params.upperArch);

  const skew = p.apertureSkew;
  const slant = p.browSlant;
  const midline =
    lerp(innerY, outerY, tc) +
    beak +
    flick +
    skew * 0.05 * Math.sin(Math.PI * 2 * tc) * su +
    slant * 0.07 * (tc - 0.4) * Math.sin(Math.PI * tc);

  const open = Math.max(0, p.apertureOpen * params.eyeOpenness);
  const lidFollow = pose.pitch > 0 ? pose.pitch * 0.42 : pose.pitch * 0.22;
  const breath = 1 + pose.breath * 0.01;

  // Harmonious, luminous ~2.4:1 almond-petal (distinctly taller & softer than Masculine, never cartoonish!)
  const upperAmp = Math.max(
    0.05,
    0.55 * open * (0.78 + 0.22 * params.upperArch) * breath - lidFollow + pose.flinch * 0.055,
  );
  const lowerAmp = Math.max(
    0.05,
    0.46 * (0.74 + 0.26 * open) * (0.62 + 0.38 * params.lowerCurve) * breath -
      p.lowerLift * 0.22 +
      pose.pitch * 0.12,
  );

  // Expressive emotional curve (poignant sad droop at outer corner, gentle smile-lift in love)
  const asymU = clamp(
    1 + skew * (tc - 0.5) * 0.48 - slant * (tc - 0.42) * 0.56,
    0.42,
    1.45,
  );
  const asymL = clamp(1 - skew * (tc - 0.5) * 0.36, 0.48, 1.38);

  const upperOpen = midline - upperAmp * su * asymU - pose.yaw * 0.026 * (tc - 0.5) * su;
  const lowerOpen = midline + lowerAmp * sl * asymL + pose.yaw * 0.018 * (tc - 0.5) * sl;

  // Serene curved closed-lid crescent (like a sleeping anime portrait)
  const closed = lerp(midline, lowerOpen, 0.62) + 0.028 * Math.sin(Math.PI * tc);
  const lidU = clamp(pose.lid * 1.03 - 0.02 * su, 0, 1);
  const lidL = clamp(pose.lid, 0, 1);
  const upper = lerp(closed, upperOpen, Math.pow(lidU, 0.86));
  const lower = lerp(closed + 0.004, lowerOpen, Math.pow(lidL, 0.6));

  return { upper, lower, midline, su, sl, upperOpen };
}

function apertureAtFeminine(x: number, pose: EyePose, params: AnatomyParams): ApertureSlice {
  const p = pose.profile;
  const wMul = (0.94 + 0.06 * p.apertureWide) * params.eyeWidth;
  const leftX = -1.21 * wMul;
  const rightX = 1.27 * wMul;
  const span = Math.max(0.25, rightX - leftX);
  const t = (x - leftX) / span;
  const tc = clamp(t, 0, 1);
  const inRange = t > 0 && t < 1;

  const tilt = params.canthalTilt;
  const innerY = 0.042 + tilt * 0.62 - p.browSlant * 0.022;
  const outerY = -0.028 - tilt * 0.96 + p.browSlant * 0.072;

  const cur = evalFemY(tc, pose, params, innerY, outerY);

  let upperSlope = (outerY - innerY) / span;
  let lowerSlope = upperSlope;
  if (inRange) {
    const eps = 0.008;
    const a = evalFemY(clamp(tc - eps, 0.0005, 0.9995), pose, params, innerY, outerY);
    const b = evalFemY(clamp(tc + eps, 0.0005, 0.9995), pose, params, innerY, outerY);
    const dx = Math.max(0.001, (clamp(tc + eps, 0.0005, 0.9995) - clamp(tc - eps, 0.0005, 0.9995)) * span);
    upperSlope = clamp((b.upper - a.upper) / dx, -4, 4);
    lowerSlope = clamp((b.lower - a.lower) / dx, -4, 4);
  }

  // Open, graceful, luminous double-eyelid crease (distinctly higher & airier than Masculine!)
  const tExt = clamp((t + 0.03) / 1.1, 0, 1);
  const creaseEnv = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(tExt, 0.88))), 0.72);
  const hood = clamp(params.hooding, 0, 1.25);
  const baseGap = lerp(0.245, 0.11, clamp(hood / 1.15, 0, 1)) * params.creaseHeight;
  // Graceful tapered-parallel arc: delicate near inner corner, generously arched across center-outer
  const parallel = 0.56 + 0.58 * sstep(0.0, 0.42, tc) * (1 - 0.18 * sstep(0.75, 1.0, tc));
  const openRef = inRange ? cur.upperOpen : lerp(innerY, outerY, tc) - (t >= 1 ? 0.03 : 0);
  const upperCrease =
    lerp(openRef, cur.upper, 0.18) -
    (baseGap * parallel * (0.42 + 0.58 * creaseEnv) + 0.028) -
    (1 - pose.lid) * 0.05 +
    p.browSlant * 0.075 * (tc - 0.48) +
    pose.pitch * 0.055;

  // Soft, high, airy orbital transition (no heavy brow overhang!)
  const browFold = upperCrease - 0.34 - 0.06 * Math.sin(Math.PI * tc);

  // Delicate, youthful lower-lid cushion (subtle aegyo-sal contour)
  const lowerCrease =
    cur.lower + (0.145 + 0.085 * Math.sin(Math.PI * Math.pow(tc, 1.05))) * (1 - p.lowerLift * 0.18);

  // Calligraphic, velvety upper lashline: whisper-thin at inner corner, lush & sculpted across outer arch,
  // smoothly tapering into the outer wing!
  const lashLineW =
    inRange
      ? (0.01 + 0.068 * Math.pow(sstep(0.02, 0.54, tc), 0.82) * (1 - 0.42 * Math.pow(sstep(0.86, 1.0, tc), 1.3))) *
        params.lashLine *
        (0.68 + 0.32 * pose.lid)
      : 0;

  const creaseMask =
    t > 0.02 && t < 1.04
      ? sstep(0.02, 0.16, t) * (1 - sstep(0.8, 1.04, t)) * (0.2 + 0.8 * pose.lid)
      : 0;

  return {
    t,
    inRange,
    upper: cur.upper,
    lower: cur.lower,
    upperCrease,
    lowerCrease,
    browFold,
    creaseMask,
    su: cur.su,
    sl: cur.sl,
    midline: cur.midline,
    leftX,
    rightX,
    innerY,
    outerY,
    upperSlope,
    lowerSlope,
    lashLineW,
  };
}

/** Unified dispatcher returning the active anatomy's exact aperture profile at world x. */
export function apertureAt(
  x: number,
  pose: EyePose,
  anatomy: AnatomyId,
  params: AnatomyParams,
): ApertureSlice {
  if (anatomy === 'masculine') return apertureAtMasculine(x, pose, params);
  if (anatomy === 'feminine') return apertureAtFeminine(x, pose, params);
  return apertureAtEntity(x, pose, params);
}

/**
 * Polar outer radius of Entity's self-contained floating muscular mantle.
 */
export function mantleOuterRadius(theta: number, pose: EyePose, params: AnatomyParams): number {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const p = pose.profile;
  const breath = 1 + pose.breath * 0.018;
  const rx = 1.46 * (0.9 + 0.1 * p.apertureWide) * (0.86 + 0.14 * params.eyeWidth) * breath;
  const ry =
    0.99 *
    (0.94 + 0.06 * Math.min(1.2, Math.max(0.5, p.apertureOpen))) *
    (0.88 + 0.12 * params.eyeOpenness) *
    breath;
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
 * Soft, painterly, eye-only periorbital vignette envelope for Masculine & Feminine.
 * Strictly frames ONLY the eyelids, crease, subtle orbital fold, and lash halo —
 * never a full face, nose, or cheek — dissolving gracefully into the backdrop.
 * Returns 0..1 visibility alpha.
 */
export function humanPeriorbitalAlpha(
  x: number,
  y: number,
  anatomy: 'masculine' | 'feminine',
  params: AnatomyParams,
  ap: ApertureSlice,
): number {
  const wMul = params.eyeWidth;
  const oMul = 0.85 + 0.15 * params.eyeOpenness;
  const isMasc = anatomy === 'masculine';

  // Slightly tilted elongated almond-halo following the eye's natural canthal axis
  const tiltAng = -Math.atan2(ap.innerY - ap.outerY, Math.max(0.5, ap.rightX - ap.leftX)) * 0.75;
  const ct = Math.cos(tiltAng);
  const st = Math.sin(tiltAng);
  const cx = x - 0.02;
  const cy = y + (isMasc ? 0.05 : 0.07);
  const rx = cx * ct + cy * st;
  const ry = -cx * st + cy * ct;

  // Generous, softly feathered periorbital study envelope (gives crease & sweeping lashes room to breathe,
  // strictly eye-only — never a face, nose, or cheek!)
  const halfW = (isMasc ? 1.88 : 1.84) * wMul;
  const halfUp = (isMasc ? 0.96 : 1.16) * oMul;
  const halfDown = (isMasc ? 0.76 : 0.86) * oMul;
  const hy = ry < 0 ? halfUp : halfDown;

  const nx = (rx - (isMasc ? 0.0 : 0.06)) / halfW;
  const ny = ry / (hy * (1 - 0.14 * clamp(nx * nx, 0, 1)));
  const d = Math.sqrt(nx * nx + ny * ny);

  // Very broad, velvety studio-vignette falloff (no abrupt oval cutout!)
  const fade = 1 - sstep(isMasc ? 0.42 : 0.44, 1.02, d);
  return fade * fade * (3 - 2 * fade);
}

/**
 * Normalized pupil field at iris-plane coordinates (un, vn).
 * Returns <= 1 inside the pupil, 1 on the exact margin, > 1 outside.
 *
 * - Entity supports full non-human morphing (ovoid, slit, cephalopod W-bar, diamond, skewed).
 * - Masculine & Feminine stay crisp and anatomically round by default (with optional
 *   'expressive' or 'slit' customization if the user chooses).
 */
export function pupilField(
  un: number,
  vn: number,
  theta: number,
  baseSize: number,
  profile: EmotionProfile,
  time: number,
  anatomy: AnatomyId,
  shapeMode: AnatomyParams['pupilShape'],
): number {
  let aspect = profile.pupilAspect;
  let wave = profile.pupilWave;
  let pinch = profile.pupilPinch;
  let lobes = profile.pupilLobes;
  let lobeAmp = profile.pupilLobeAmp;
  let skew = profile.pupilSkew;
  let ruffJitter = profile.pupilRuffJitter;

  if (anatomy !== 'entity') {
    // Human models: crisp, anatomically convincing pupil
    if (shapeMode === 'round' || shapeMode === 'auto') {
      aspect = 1.0;
      wave = 0;
      pinch = 0;
      lobes = 0;
      lobeAmp = 0;
      skew = 0;
      ruffJitter = Math.min(ruffJitter * 0.12, 0.04);
    } else if (shapeMode === 'expressive') {
      // Subtle anime-like vertical tightening only during intense rage/hunt
      aspect = profile.pupilAspect < 0.45 ? lerp(1.0, 0.72, (0.45 - profile.pupilAspect) / 0.3) : 1.0;
      wave = 0;
      pinch = profile.pupilAspect < 0.45 ? 0.18 : 0;
      lobes = 0;
      lobeAmp = 0;
      skew = 0;
      ruffJitter = 0.03;
    } else if (shapeMode === 'slit') {
      aspect = 0.24;
      pinch = 0.88;
      wave = 0;
      lobes = 0;
      lobeAmp = 0;
      skew = 0;
      ruffJitter = 0.04;
    } else if (shapeMode === 'diamond') {
      aspect = 0.84;
      pinch = 0.62;
      wave = 0;
      lobes = 0;
      lobeAmp = 0;
      skew = 0;
      ruffJitter = 0.02;
    } else if (shapeMode === 'ovoid') {
      aspect = 0.82;
      pinch = 0.06;
      wave = 0;
      lobes = 0;
      lobeAmp = 0;
      skew = 0;
      ruffJitter = 0.03;
    } else if (shapeMode === 'w-bar') {
      aspect = 2.15;
      wave = 0.85;
      pinch = 0.2;
      lobes = 0;
      lobeAmp = 0;
      skew = 0;
      ruffJitter = 0.04;
    }
  } else if (shapeMode !== 'auto') {
    // Explicit non-human pupil archetype override for Entity (still breathes with emotion size!)
    if (shapeMode === 'round') {
      aspect = 1.0;
      wave = 0;
      pinch = 0;
      lobeAmp = 0;
      skew = 0;
    } else if (shapeMode === 'ovoid') {
      aspect = lerp(0.76, aspect, 0.35);
      wave = 0;
      pinch = 0.14;
      lobeAmp = 0;
    } else if (shapeMode === 'slit') {
      aspect = Math.min(aspect, 0.22);
      pinch = Math.max(pinch, 0.92);
      wave = 0;
      lobeAmp = 0;
    } else if (shapeMode === 'w-bar') {
      aspect = lerp(2.25, 1.45, clamp((baseSize - 0.42) * 2.2, 0, 1));
      wave = lerp(0.92, 0.38, clamp((baseSize - 0.48) * 2.4, 0, 1));
      pinch = 0.22;
      lobeAmp = 0;
      skew = skew * 0.4;
    } else if (shapeMode === 'diamond') {
      aspect = 0.82;
      pinch = 0.72;
      wave = 0;
      lobeAmp = 0;
    }
  }

  // Fast path for crisp circular human pupils
  if (aspect === 1.0 && wave === 0 && pinch === 0 && lobeAmp === 0 && skew === 0) {
    const r = clamp(baseSize, 0.11, 0.78);
    let d = Math.sqrt(un * un + vn * vn) / r;
    if (ruffJitter > 0.005) {
      d /= 1 + Math.sin(theta * 24 + time * 0.6) * 0.008 * ruffJitter;
    }
    return d;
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
    const waveOffset = Math.cos(u * 8.4) * Math.exp(-u * u * 0.55);
    vw += wave * 0.14 * waveOffset;
    ryLocal *= 1 - wave * 0.3 * (0.45 + 0.55 * Math.exp(-u * u * 4.5));
  }

  const pc = clamp(pinch, 0, 1);
  const exp = lerp(2.0, 1.12, pc);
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
      0.024 *
      ruffJitter;
    d /= 1 + ruff;
  }

  return d;
}

// ---------------------------------------------------------------------------
// Deterministic seeded micro-anatomy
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
  /** Normalized position along the eyelid (0 = inner, 1 = outer) */
  t: number;
  /** Length in world units */
  len: number;
  /** Base launch angle in radians (0 = right, -PI/2 = straight up, +PI/2 = straight down) */
  angle: number;
  /** Angular curvature over the lash length (radians) */
  curl: number;
  /** Root half-thickness in world units */
  thick: number;
  /** Opacity / prominence 0..1 */
  weight: number;
  /** Priority for density scaling (0 = always kept hero, 1 = dropped first) */
  priority: number;
  /** True for lower eyelid lashes */
  lower: boolean;
}

export const CRYPTS: IrisFeature[] = [];
export const FLECKS: IrisFeature[] = [];
export const JEWEL_SPARKS: IrisFeature[] = [];
export const VEINS: VeinBranch[] = [];
export const CILIA: CiliumSeed[] = [];
export const FILAMENTS: FilamentSeed[] = [];
export const PAPILLAE: PapillaSeed[] = [];
export const SPORES: SporeSeed[] = [];
export const MASCULINE_LASHES: LashSeed[] = [];
export const FEMININE_LASHES: LashSeed[] = [];

{
  // Iris crypts & iridophore flecks (preserved seed 1977)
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

  // Tasteful suspended jewel-like micro-sparks for Feminine (and subtle on Masculine) iris
  const jr = mulberry(2026);
  for (let i = 0; i < 26; i++) {
    // Concentrate delicately in the lower-mid and side translucent zones
    const a = i < 18 ? lerp(0.08, Math.PI - 0.08, jr()) : jr() * Math.PI * 2;
    const rad = 0.44 + jr() * 0.42;
    JEWEL_SPARKS.push({
      x: Math.cos(a) * rad,
      y: Math.sin(a) * rad,
      r: 0.016 + jr() * 0.034,
      s: 0.45 + jr() * 0.55,
      ca: Math.cos(a),
      sa: Math.sin(a),
      bright: true,
    });
  }

  // Branching scleral capillaries projected on the 3D eyeball
  const vr = mulberry(4411);
  const grow = (x: number, y: number, ang: number, w: number, depth: number) => {
    const pts: [number, number][] = [[x, y]];
    const steps = Math.round(7 + vr() * 11);
    let a = ang;
    for (let i = 0; i < steps; i++) {
      a += (vr() - 0.5) * 0.76;
      x += Math.cos(a) * 0.044;
      y += Math.sin(a) * 0.044;
      const dist = h2(x, y);
      if (dist < 0.58 || dist > 1.24) break;
      pts.push([x, y]);
      if (depth < 3 && vr() < 0.26) {
        grow(x, y, a + (vr() < 0.5 ? -1 : 1) * (0.42 + vr() * 0.72), w * 0.62, depth + 1);
      }
    }
    if (pts.length > 2) VEINS.push({ pts, w });
  };
  const roots: [number, number, number, number][] = [
    [-1.14, 0.06, 0.06, 0.75],
    [-1.08, -0.24, -0.2, 0.5],
    [-1.06, 0.32, 0.38, 0.46],
    [1.16, -0.04, Math.PI - 0.08, 0.78],
    [1.1, 0.28, Math.PI + 0.34, 0.52],
    [1.1, -0.28, Math.PI - 0.36, 0.46],
  ];
  for (const [rx, ry, ra, rw] of roots) grow(rx, ry, ra, rw, 0);

  // Entity radial cilia/barbules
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

  // ---- MASCULINE EYELASHES: dense, sleek, laterally-swept, natural tapered clusters (no comb teeth!) ----
  const mr = mulberry(6103);
  const mUpperCount = 68;
  for (let i = 0; i < mUpperCount; i++) {
    const u = i / (mUpperCount - 1);
    const t = lerp(0.14, 0.99, u) + (mr() - 0.5) * 0.014;
    // Compact & crisp across center (tucked naturally under the hunter hood), sleekly swept at outer third
    const env =
      Math.pow(sstep(0.1, 0.38, t), 0.9) *
      (0.56 + 0.64 * sstep(0.42, 0.92, t)) *
      (1 - 0.25 * sstep(0.95, 1.0, t));
    const isTuft = i % 5 === 0;
    // Strong sleek lateral sweep (low-profile angle, NOT vertical spikes!)
    const baseAngle =
      u < 0.22
        ? lerp(-2.22, -1.62, u / 0.22)
        : lerp(-1.62, -0.2, Math.pow((u - 0.22) / 0.78, 0.72));
    const curl = u < 0.22 ? 0.28 : lerp(-0.18, -0.44, (u - 0.22) / 0.78);
    MASCULINE_LASHES.push({
      t: clamp(t, 0.13, 0.995),
      len: (isTuft ? 0.165 : 0.105) * env * (0.78 + mr() * 0.38),
      angle: baseAngle + (mr() - 0.5) * 0.22,
      curl: curl + (mr() - 0.5) * 0.14,
      thick: (isTuft ? 0.013 : 0.009) * (0.72 + 0.35 * env),
      weight: isTuft ? 0.86 : 0.55 + mr() * 0.25,
      priority: isTuft ? mr() * 0.3 : 0.2 + mr() * 0.8,
      lower: false,
    });
  }
  // Whisper-soft, ultra-fine, diagonally-swept masculine lower lashes (outer half only, never stitch-like!)
  const mLowerCount = 16;
  for (let i = 0; i < mLowerCount; i++) {
    const u = i / (mLowerCount - 1);
    const t = lerp(0.38, 0.92, u) + (mr() - 0.5) * 0.024;
    const env = Math.sin(Math.PI * Math.pow(u, 0.8)) * (0.55 + 0.45 * u);
    MASCULINE_LASHES.push({
      t: clamp(t, 0.34, 0.94),
      len: (0.068 + mr() * 0.048) * (0.4 + 0.72 * env),
      angle: lerp(1.28, 0.46, u) + (mr() - 0.5) * 0.22,
      curl: lerp(-0.14, -0.34, u),
      thick: 0.0055,
      weight: 0.24 + mr() * 0.18,
      priority: 0.15 + mr() * 0.85,
      lower: true,
    });
  }

  // ---- FEMININE EYELASHES: silky, long, gracefully curved & swept anime-realism wisps ----
  const lr = mulberry(8821);
  const clusterCount = 14;
  for (let c = 0; c < clusterCount; c++) {
    const cu = c / (clusterCount - 1);
    const ct = lerp(0.14, 0.985, cu);
    // Dainty clean inner corner, luminous lifted center, lush soaring outer-third fan!
    const env =
      Math.pow(sstep(0.1, 0.38, ct), 0.92) *
      (0.58 + 0.68 * sstep(0.34, 0.88, ct)) *
      (1 - 0.14 * sstep(0.94, 1.0, ct));
    // Launch smoothly swept outward and curl gracefully upward (true silky J-curve, zero stiff needles!)
    const heroAngle =
      cu < 0.22
        ? lerp(-2.35, -1.78, cu / 0.22)
        : lerp(-1.42, -0.14, Math.pow((cu - 0.22) / 0.78, 0.78));
    const heroCurl =
      cu < 0.22
        ? lerp(0.55, 0.34, cu / 0.22)
        : lerp(-0.42, -0.82, Math.pow((cu - 0.22) / 0.78, 0.85));
    const heroLen = (0.31 + (c % 2 === 0 ? 0.075 : 0.015)) * env * (0.9 + lr() * 0.18);

    // Hero silky curved tapered lash
    FEMININE_LASHES.push({
      t: clamp(ct, 0.13, 0.992),
      len: heroLen,
      angle: heroAngle,
      curl: heroCurl,
      thick: (0.014 + 0.0075 * sstep(0.28, 0.9, ct)) * (c % 2 === 0 ? 1.12 : 0.9),
      weight: 0.96,
      priority: 0.05 + (c % 2) * 0.14,
      lower: false,
    });

    // Two slender companion wisps gently embracing the hero curve
    for (const side of [-1, 1]) {
      const dt = side * (0.013 + lr() * 0.009);
      const wt = clamp(ct + dt, 0.13, 0.995);
      FEMININE_LASHES.push({
        t: wt,
        len: heroLen * (0.68 + lr() * 0.2),
        angle: heroAngle - side * 0.11 + (lr() - 0.5) * 0.06,
        curl: heroCurl * (0.92 + lr() * 0.18),
        thick: 0.0095 + 0.0035 * env,
        weight: 0.78 + lr() * 0.16,
        priority: 0.24 + lr() * 0.36,
        lower: false,
      });
    }

    // Fine airy criss-cross filler lashes adding silky fullness near the lashline
    for (let f = 0; f < 2; f++) {
      const ft = clamp(ct + (f === 0 ? -0.028 : 0.028) + (lr() - 0.5) * 0.012, 0.14, 0.99);
      const fu = clamp((ft - 0.14) / 0.85, 0, 1);
      const fAng =
        fu < 0.22
          ? lerp(-2.3, -1.72, fu / 0.22)
          : lerp(-1.38, -0.18, Math.pow((fu - 0.22) / 0.78, 0.78));
      FEMININE_LASHES.push({
        t: ft,
        len: heroLen * (0.46 + lr() * 0.22),
        angle: fAng + (lr() - 0.5) * 0.22,
        curl: heroCurl * 0.88 + (lr() - 0.5) * 0.14,
        thick: 0.0075,
        weight: 0.56 + lr() * 0.22,
        priority: 0.5 + lr() * 0.5,
        lower: false,
      });
    }
  }

  // Ultra-delicate, slender, gracefully sweeping feminine lower lashes (no blunt stitch ticks!)
  const fLowerClusters = 11;
  for (let c = 0; c < fLowerClusters; c++) {
    const u = c / (fLowerClusters - 1);
    const t = lerp(0.28, 0.92, u);
    const env = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.78)), 0.72) * (0.52 + 0.62 * sstep(0.2, 0.85, u));
    const ang = u < 0.25 ? lerp(2.05, 1.62, u / 0.25) : lerp(1.42, 0.52, (u - 0.25) / 0.75);
    const curl = u < 0.25 ? 0.42 : lerp(-0.18, -0.52, (u - 0.25) / 0.75);
    const len = (0.14 + (c % 2 === 0 ? 0.045 : 0.0)) * (0.38 + 0.76 * env);
    FEMININE_LASHES.push({
      t,
      len,
      angle: ang,
      curl,
      thick: 0.0068,
      weight: 0.58 + (c % 2 === 0 ? 0.14 : 0),
      priority: 0.1 + (c % 2) * 0.2,
      lower: true,
    });
    if (c > 0 && c < fLowerClusters - 1) {
      FEMININE_LASHES.push({
        t: clamp(t + (lr() > 0.5 ? 0.02 : -0.02), 0.26, 0.94),
        len: len * (0.56 + lr() * 0.22),
        angle: ang + (lr() - 0.5) * 0.2,
        curl: curl * 0.92,
        thick: 0.005,
        weight: 0.36 + lr() * 0.16,
        priority: 0.45 + lr() * 0.5,
        lower: true,
      });
    }
  }
}

export function gaussFalloff(x: number, s: number): number {
  return gauss(x, s);
}
