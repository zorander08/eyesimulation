import {
  apertureAt,
  CILIA,
  CRYPTS,
  FEMININE_LASHES,
  FILAMENTS,
  FLECKS,
  getProfileMetrics,
  mantleOuterRadius,
  MASCULINE_LASHES,
  PAPILLAE,
  pupilField,
  SPORES,
  VEINS,
  type ApertureSlice,
  type ProfileMetrics,
} from './anatomy';
import { IRISES, ORGANISMS } from './config';
import { buildCustomRamp, pickGlyph } from './glyphs';
import { clamp, fbm2, gauss, h2, hash2, lerp, sstep } from './math';
import { ansiCode, applyTone, resolveVoidBg, transformColor } from './palettes';
import { SKINS } from './profiles';
import {
  CellRegion,
  type AnatomyParams,
  type AnatomyProfileId,
  type EyeConfig,
  type EyePose,
  type IrisPalette,
  type MutableRGB,
  type OrganismPalette,
  type RenderView,
  type RGB,
  type SkinPalette,
} from './types';

// Key light (upper-left-front) and subtle cool rim light (lower-right-back)
const LIGHT = (() => {
  const v = [-0.52, -0.58, 0.78];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l] as const;
})();
const HALF = (() => {
  const v = [LIGHT[0], LIGHT[1], LIGHT[2] + 1];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l] as const;
})();
const RIM = (() => {
  const v = [0.64, 0.56, 0.24];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l] as const;
})();

const C_WHITE: RGB = [255, 252, 248];
const C_COOL_WHITE: RGB = [232, 246, 255];
const C_FILL: RGB = [174, 206, 232];
const C_PUPIL: RGB = [6, 6, 8];
const C_RUFF: RGB = [34, 26, 28];
const C_TEAR_SHADOW: RGB = [24, 26, 36];

const MANTLE_LUT_N = 256;
const TAU = Math.PI * 2;

interface SampleOut {
  R: number;
  G: number;
  B: number;
  reg: CellRegion;
  lum: number;
  edgeMag: number;
  dirX: number;
  dirY: number;
  normX: number;
  normY: number;
  contrast: number;
  bgFactor: number;
  fgBoost: number;
  isBody: boolean;
}

interface TearAnchor {
  ax: number;
  ay: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  alpha: number;
  swell: number;
  seed: number;
}

export class EyeRenderer {
  cols = 0;
  rows = 0;
  sampleH = 0;

  chars: string[] = [];
  region = new Uint8Array(0);
  fg = new Uint8ClampedArray(0);
  bg = new Uint8ClampedArray(0);
  hasBg = new Uint8Array(0);

  // Per-sample overlay coverage maps (cols * sampleH; sampleH = rows in ASCII, rows*2 in Pixel RGB)
  private strandCov = new Float32Array(0);
  private strandDX = new Float32Array(0);
  private strandDY = new Float32Array(0);
  private strandKind = new Uint8Array(0); // 1 = cilia, 2 = filament, 3 = upper lash, 4 = lower lash
  private veinCov = new Float32Array(0);
  private veinDX = new Float32Array(0);
  private veinDY = new Float32Array(0);
  private sporeCov = new Float32Array(0);

  // Static per-cell caches
  private cellHash = new Float32Array(0);
  private mantleLut = new Float32Array(MANTLE_LUT_N);
  private papillaX = new Float32Array(PAPILLAE.length);
  private papillaY = new Float32Array(PAPILLAE.length);
  private colX = new Float32Array(0);
  private colAp: ApertureSlice[] = [];
  private tearAnchors: TearAnchor[] = [];

  // Cached custom glyph ramp
  private customRaw = '';
  private customSorted = false;
  private customRamp: string[] = [];

  // Offscreen buffer for ultra-fast Pixel RGB half-block rendering
  private pixCanvas: HTMLCanvasElement | null = null;
  private pixCtx: CanvasRenderingContext2D | null = null;
  private pixImage: ImageData | null = null;
  /** Raw RGBA pixel buffer (cols * sampleH * 4) — accessible for offscreen inspection/export too */
  pixelRGBA = new Uint8ClampedArray(0);

  // Previous ANSI frame for diff-based export
  private prevANSI: string[] | null = null;
  lastRenderMode: 'ascii' | 'pixel' = 'pixel';

  private scale = 280;
  private cx = 0;
  private cy = 0;
  private ox = 0;
  private oy = 0;
  private stepX = 6;
  private stepY = 10;

  private ensure(cols: number, rows: number, isPixel: boolean) {
    const sh = isPixel ? rows * 2 : rows;
    if (cols === this.cols && rows === this.rows && sh === this.sampleH) return;
    this.cols = cols;
    this.rows = rows;
    this.sampleH = sh;
    const nCell = cols * rows;
    const nSamp = cols * sh;
    this.chars = new Array<string>(nCell).fill(' ');
    this.region = new Uint8Array(nCell);
    this.fg = new Uint8ClampedArray(nCell * 3);
    this.bg = new Uint8ClampedArray(nCell * 3);
    this.hasBg = new Uint8Array(nCell);

    this.strandCov = new Float32Array(nSamp);
    this.strandDX = new Float32Array(nSamp);
    this.strandDY = new Float32Array(nSamp);
    this.strandKind = new Uint8Array(nSamp);
    this.veinCov = new Float32Array(nSamp);
    this.veinDX = new Float32Array(nSamp);
    this.veinDY = new Float32Array(nSamp);
    this.sporeCov = new Float32Array(nSamp);
    this.pixelRGBA = new Uint8ClampedArray(nSamp * 4);

    this.colX = new Float32Array(cols);
    this.colAp = new Array<ApertureSlice>(cols);
    this.cellHash = new Float32Array(nCell);
    this.prevANSI = null;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        this.cellHash[r * cols + c] = hash2(c * 3 + 11, r * 7 + 5);
      }
    }
    this.pixImage = null;
  }

  private sampleMantleR(theta: number): number {
    let t = theta / TAU;
    t -= Math.floor(t);
    const f = t * MANTLE_LUT_N;
    const i0 = Math.floor(f) & (MANTLE_LUT_N - 1);
    const i1 = (i0 + 1) & (MANTLE_LUT_N - 1);
    return lerp(this.mantleLut[i0], this.mantleLut[i1], f - Math.floor(f));
  }

  private getCustomRamp(raw: string, sorted: boolean): string[] {
    if (raw !== this.customRaw || sorted !== this.customSorted || this.customRamp.length === 0) {
      this.customRaw = raw;
      this.customSorted = sorted;
      this.customRamp = buildCustomRamp(raw, sorted);
    }
    return this.customRamp;
  }

  /** Smooth anti-aliased Gaussian stamp for lashes/cilia/veins in the sample grid. */
  private stampStrandAA(
    x: number,
    y: number,
    halfW: number,
    a: number,
    dx: number,
    dy: number,
    kind: number,
    isPixel: boolean,
  ) {
    const fc = (this.cx + x * this.scale - this.ox) / this.stepX - 0.5;
    const fr = (this.cy + y * this.scale - this.oy) / this.stepY - 0.5;
    const cols = this.cols;
    const sh = this.sampleH;

    if (!isPixel) {
      const c = Math.round(fc);
      const r = Math.round(fr);
      if (c < 0 || r < 0 || c >= cols || r >= sh) return;
      const idx = r * cols + c;
      if (a > this.strandCov[idx]) {
        this.strandCov[idx] = a;
        this.strandDX[idx] = dx * 30;
        this.strandDY[idx] = dy * 30;
        this.strandKind[idx] = kind;
      }
      return;
    }

    const radPxX = Math.max(0.68, (halfW * this.scale) / this.stepX);
    const radPxY = Math.max(0.68, (halfW * this.scale) / this.stepY);
    const rX = Math.ceil(radPxX + 0.8);
    const rY = Math.ceil(radPxY + 0.8);
    const c0 = Math.max(0, Math.floor(fc) - rX);
    const c1 = Math.min(cols - 1, Math.ceil(fc) + rX);
    const r0 = Math.max(0, Math.floor(fr) - rY);
    const r1 = Math.min(sh - 1, Math.ceil(fr) + rY);
    const invRX = 1 / radPxX;
    const invRY = 1 / radPxY;

    for (let r = r0; r <= r1; r++) {
      const dyP = (r - fr) * invRY;
      const rowOff = r * cols;
      for (let c = c0; c <= c1; c++) {
        const dxP = (c - fc) * invRX;
        const d = Math.sqrt(dxP * dxP + dyP * dyP);
        if (d > 1.55) continue;
        const cov = a * (1 - sstep(0.32, 1.48, d));
        const idx = rowOff + c;
        if (cov > this.strandCov[idx]) {
          this.strandCov[idx] = cov;
          this.strandDX[idx] = dx * 30;
          this.strandDY[idx] = dy * 30;
          this.strandKind[idx] = kind;
        }
      }
    }
  }

  private rasterise(
    pose: EyePose,
    config: EyeConfig,
    anatomy: AnatomyProfileId,
    params: AnatomyParams,
    f: readonly number[],
    rAx: readonly number[],
    dAx: readonly number[],
    isPixel: boolean,
  ) {
    this.strandCov.fill(0);
    this.strandDX.fill(0);
    this.strandDY.fill(0);
    this.strandKind.fill(0);
    this.veinCov.fill(0);
    this.veinDX.fill(0);
    this.veinDY.fill(0);
    this.sporeCov.fill(0);

    const cols = this.cols;
    const sh = this.sampleH;
    const t = pose.time;

    // 1. 3D branching scleral capillaries rotated with eyeball (vivid in rage, whisper-quiet in neutral/love)
    const rageBoost = pose.profile.veinFlush > 0.65 ? (pose.profile.veinFlush - 0.65) * 1.35 : 0;
    const capBase = anatomy === 'entity' ? 1.0 : anatomy === 'masculine' ? 0.78 : 0.62;
    const capMul = Math.max(params.capillaries * capBase, rageBoost * (params.capillaries > 0.05 ? 1 : 0));
    const veinStrength = (0.14 + pose.profile.veinFlush * 0.95) * capMul;
    if (pose.lid > 0.04 && veinStrength > 0.04) {
      for (const v of VEINS) {
        let prevX = 0;
        let prevY = 0;
        let hasPrev = false;
        for (const [lx, ly] of v.pts) {
          const z = Math.sqrt(Math.max(0.02, 1.24 * 1.24 - lx * lx - ly * ly));
          const wx = rAx[0] * lx + dAx[0] * ly + f[0] * z;
          const wy = rAx[1] * lx + dAx[1] * ly + f[1] * z;
          if (hasPrev) {
            const dx = wx - prevX;
            const dy = wy - prevY;
            const steps = isPixel ? 10 : 6;
            for (let s = 0; s <= steps; s++) {
              const u = s / steps;
              const x = lerp(prevX, wx, u);
              const y = lerp(prevY, wy, u);
              const c = Math.round((this.cx + x * this.scale - this.ox) / this.stepX - 0.5);
              const r = Math.round((this.cy + y * this.scale - this.oy) / this.stepY - 0.5);
              if (c >= 0 && r >= 0 && c < cols && r < sh) {
                const idx = r * cols + c;
                this.veinCov[idx] += v.w * veinStrength * 0.36;
                this.veinDX[idx] += dx * 20;
                this.veinDY[idx] += dy * 20;
              }
            }
          }
          prevX = wx;
          prevY = wy;
          hasPrev = true;
        }
      }
    }

    if (anatomy === 'entity') {
      // Build fast angular LUT for outer mantle contour
      for (let i = 0; i < MANTLE_LUT_N; i++) {
        this.mantleLut[i] = mantleOuterRadius((i / MANTLE_LUT_N) * TAU, pose, params);
      }
      for (let i = 0; i < PAPILLAE.length; i++) {
        const pa = PAPILLAE[i];
        const mr = this.sampleMantleR(pa.theta) * pa.u;
        this.papillaX[i] = Math.cos(pa.theta) * mr;
        this.papillaY[i] = Math.sin(pa.theta) * mr;
      }

      if (config.showFilaments) {
        const flare = clamp(pose.profile.ciliaFlare, 0, 1.35);
        const inertX = clamp(-pose.velYaw * 0.04, -0.14, 0.14);
        const inertY = clamp(-pose.velPitch * 0.04, -0.12, 0.12);

        for (const ci of CILIA) {
          const mr = this.sampleMantleR(ci.theta);
          const ca = Math.cos(ci.theta);
          const sa = Math.sin(ci.theta);
          const rx = ca * mr * 0.97;
          const ry = sa * mr * 0.97;
          const L = ci.len * (0.72 + flare * 0.68);
          const sway = Math.sin(t * (1.2 + flare * 1.4) + ci.theta * 7) * 0.14;
          const dirA = ci.theta + ci.bend * (1.0 - flare * 0.45) + sway;
          const ux = Math.cos(dirA);
          const uy = Math.sin(dirA);
          const steps = isPixel ? 16 : 10;
          let px = rx;
          let py = ry;
          for (let s = 1; s <= steps; s++) {
            const u = s / steps;
            const bend = u * u * ci.bend * 0.045;
            const x = rx + ux * L * u - sa * bend + inertX * u * 0.28;
            const y = ry + uy * L * u + ca * bend + inertY * u * 0.28;
            const a = ci.weight * (1 - u * 0.78);
            this.stampStrandAA(x, y, 0.008 * (1 - u * 0.7), a, x - px, y - py, 1, isPixel);
            px = x;
            py = y;
          }
        }

        for (const fi of FILAMENTS) {
          const mr = this.sampleMantleR(fi.theta) * 0.98;
          const ca = Math.cos(fi.theta);
          const sa = Math.sin(fi.theta);
          const rx = ca * mr;
          const ry = sa * mr;
          const L = fi.len * (0.85 + flare * 0.4 + pose.breath * 0.05);
          const steps = isPixel ? 38 : 26;
          let px = rx;
          let py = ry;
          for (let s = 1; s <= steps; s++) {
            const u = s / steps;
            const wave = Math.sin(t * fi.freq + fi.phase - u * 3.6) * (0.04 + u * 0.085);
            const arc = fi.curve * u * u * 0.26;
            const perp = wave + arc;
            const x = rx + ca * L * u - sa * perp + inertX * u * u * 1.05;
            const y = ry + sa * L * u + ca * perp + inertY * u * u * 1.05;
            const a = fi.weight * Math.pow(1 - u * 0.88, 1.05);
            this.stampStrandAA(x, y, 0.0085 * (1 - u * 0.72), a, x - px, y - py, 2, isPixel);
            px = x;
            py = y;
          }
        }
      }
    } else {
      // Human curved eyelashes (Masculine & Feminine)
      const lashes = anatomy === 'feminine' ? FEMININE_LASHES : MASCULINE_LASHES;
      const density = clamp(params.lashDensity, 0, 1.6);
      const lenScale = clamp(params.lashLength, 0.15, 1.8) * (anatomy === 'feminine' ? 1.0 : 1.0);
      const curlScale = clamp(params.lashCurl, 0, 1.6);
      const lid = clamp(pose.lid, 0, 1);
      // Sample leftX/rightX from center slice
      const refAp = apertureAt(0, pose, anatomy, params);
      const span = refAp.rightX - refAp.leftX;

      if (density > 0.05 && lenScale > 0.15) {
        for (let i = 0; i < lashes.length; i++) {
          const la = lashes[i];
          if (density < 0.75 && la.tier === 1 && i % 2 === 1) continue;
          if (density < 0.4 && la.tier === 1) continue;

          const rx = refAp.leftX + la.t * span;
          const ap = apertureAt(rx, pose, anatomy, params);
          if (!ap.inRange) continue;

          // Upper lashes sit right inside the dark tightline; lower lashes anchor just below the pale waterline
          const ry = la.upper ? ap.upper - 0.008 : ap.lower + (anatomy === 'feminine' ? 0.024 : 0.018);

          // As the upper eyelid closes during blink/dream, lashes sweep gracefully downward
          let baseAngle: number;
          let curlDir: number;
          let L = la.len * lenScale;
          if (la.upper) {
            const openAngle = -Math.PI * 0.5 + la.fan;
            const closedAngle = Math.PI * 0.5 - la.fan * 0.58;
            baseAngle = lerp(closedAngle, openAngle, sstep(0.08, 0.85, lid));
            curlDir = lerp(-0.55, 1.0, sstep(0.12, 0.88, lid));
            // Slightly shorter in foreshortening when half-open, gracefully sweeping when open or shut
            L *= lerp(0.84, 1.0, Math.abs(lid * 2 - 1) * 0.45 + 0.55);
          } else {
            baseAngle = Math.PI * 0.5 - la.fan;
            curlDir = -1.0;
            // Tuck slightly under closed upper lashes during full blink
            L *= 0.45 + 0.55 * lid;
          }

          const steps = isPixel ? Math.max(12, Math.round(L * 95)) : Math.max(7, Math.round(L * 45));
          let px = rx;
          let py = ry;
          const thickBoost = lerp(0.75, 1.18, clamp(density / 1.3, 0, 1)) * (0.75 + 0.25 * params.eyelinerWeight);

          for (let s = 1; s <= steps; s++) {
            const u = s / steps;
            // Smooth upward/outward curve (bend accelerates gently toward tip)
            const ang = baseAngle + la.curl * curlScale * curlDir * u * u * (la.fan >= 0 ? 0.85 : -0.85);
            // Lift curvature upward slightly for upper open lashes (realistic J/C curl)
            const liftY = la.upper && curlDir > 0 ? -Math.sin(u * Math.PI * 0.85) * la.curl * curlScale * 0.022 : 0;
            const x = px + Math.cos(ang) * (L / steps);
            const y = py + Math.sin(ang) * (L / steps) + liftY / steps * 2.2;
            const taper = Math.pow(1 - u, 1.28);
            const hw = la.width * thickBoost * (0.14 + 0.86 * taper);
            const a = la.weight * (0.18 + 0.82 * Math.pow(1 - u, 0.92)) * clamp(density, 0.5, 1.15);
            this.stampStrandAA(x, y, hw, a, x - px, y - py, la.upper ? 3 : 4, isPixel);
            px = x;
            py = y;
          }
        }
      }
    }

    // Subtle drifting ambient spores in void
    if (config.showSpores && anatomy === 'entity') {
      for (const sp of SPORES) {
        const sx = sp.x + Math.sin(t * 0.28 + sp.phase) * 0.24 + sp.vx * Math.sin(t * 0.13);
        const sy = sp.y + Math.cos(t * 0.23 + sp.phase * 1.3) * 0.18 + sp.vy * Math.cos(t * 0.11);
        const c = Math.floor((this.cx + sx * this.scale - this.ox) / this.stepX);
        const r = Math.floor((this.cy + sy * this.scale - this.oy) / this.stepY);
        if (c >= 0 && r >= 0 && c < cols && r < sh) {
          const twinkle = 0.45 + 0.55 * Math.sin(t * 1.1 + sp.phase * 2.1);
          this.sporeCov[r * cols + c] = Math.max(this.sporeCov[r * cols + c], sp.size * twinkle);
        }
      }
    }

    // Precompute active tear drop world anchors for this frame
    this.tearAnchors.length = 0;
    if (pose.tears.length > 0) {
      const refAp = apertureAt(0, pose, anatomy, params);
      const span = refAp.rightX - refAp.leftX;
      for (const td of pose.tears) {
        const ax = refAp.leftX + td.t * span;
        const ap = apertureAt(ax, pose, anatomy, params);
        const ay = ap.lower + 0.008;
        const rScale = 0.55 + 0.45 * sstep(0, 1, td.swell);
        this.tearAnchors.push({
          ax,
          ay,
          cx: ax + td.x,
          cy: ay + td.yOffset,
          rx: td.radius * rScale * 0.88,
          ry: td.radius * rScale * 1.34,
          alpha: td.alpha * clamp(0.45 + 0.55 * td.swell, 0, 1),
          swell: td.swell,
          seed: td.seed,
        });
      }
    }
  }

  /** Renders a translucent glistening teardrop + evaporating trail onto `out`. */
  private applyTears(x: number, y: number, out: SampleOut, reflections: number, isPixel: boolean, aa: number) {
    for (let k = 0; k < this.tearAnchors.length; k++) {
      const td = this.tearAnchors[k];
      const dx = x - td.cx;
      const dy = y - td.cy;

      // Faint evaporating trail above droplet back to lower lid margin
      if (y >= td.ay - 0.01 && y < td.cy - td.ry * 0.35 && td.swell > 0.85) {
        const uTrail = clamp((y - td.ay) / Math.max(0.04, td.cy - td.ay), 0, 1);
        const tx = lerp(td.ax, td.cx, uTrail);
        const tDist = Math.abs(x - tx);
        const tW = td.rx * (0.28 + 0.25 * uTrail);
        if (tDist < tW * 1.8) {
          const tv = (1 - sstep(0.15, 1.0, tDist / tW)) * uTrail * td.alpha * 0.34 * reflections;
          if (tv > 0.03) {
            out.R = lerp(out.R, 214, tv * 0.55);
            out.G = lerp(out.G, 232, tv * 0.55);
            out.B = lerp(out.B, 250, tv * 0.6);
            out.isBody = true;
            out.lum = clamp(Math.max(out.lum, tv * 0.9), 0, 1);
            if (!isPixel && tv > 0.14 && out.reg === CellRegion.Skin) {
              out.reg = CellRegion.TearTrail;
            }
          }
        }
      }

      // Bounding check for droplet + subtle underside drop shadow
      if (Math.abs(dx) > td.rx * 1.9 || dy < -td.ry * 1.8 || dy > td.ry * 1.65) continue;

      // Subtle dark refractive drop shadow right below the droplet bulb
      const sd = h2((dx - td.rx * 0.12) / (td.rx * 1.08), (dy - td.ry * 0.22) / (td.ry * 1.02));
      if (sd < 1.25 && sd > 0.6) {
        const shA = (1 - sstep(0.75, 1.22, sd)) * 0.38 * td.alpha;
        out.R = lerp(out.R, C_TEAR_SHADOW[0], shA);
        out.G = lerp(out.G, C_TEAR_SHADOW[1], shA);
        out.B = lerp(out.B, C_TEAR_SHADOW[2], shA);
      }

      // Teardrop silhouette: fuller rounded bottom, gently tapered neck above
      const vn = dy / td.ry; // -1 top, +1 bottom
      const pinch = vn < 0 ? clamp(1 - (-vn) * 0.62, 0.12, 1.0) : 1 + vn * 0.12;
      const un = dx / (td.rx * pinch);
      const d = Math.sqrt(un * un + vn * vn);
      const edge = isPixel ? 1 - sstep(1.0 - aa * 10, 1.0 + aa * 10, d) : d < 1.05 ? 1 : 0;
      if (edge <= 0.01) continue;

      const a = edge * td.alpha;
      // Clear watery refraction tint (slightly brighter & cool-luminous over underlying skin)
      const rim = sstep(0.68, 0.98, d);
      const glassR = out.R * 0.88 + 42 + rim * 26;
      const glassG = out.G * 0.92 + 54 + rim * 34;
      const glassB = out.B * 0.98 + 72 + rim * 44;
      out.R = lerp(out.R, glassR, a * 0.62);
      out.G = lerp(out.G, glassG, a * 0.64);
      out.B = lerp(out.B, glassB, a * 0.68);
      // Slight dark crisp meniscus outline at very outer rim
      out.R = lerp(out.R, C_TEAR_SHADOW[0] + 24, rim * a * 0.28);
      out.G = lerp(out.G, C_TEAR_SHADOW[1] + 32, rim * a * 0.28);
      out.B = lerp(out.B, C_TEAR_SHADOW[2] + 44, rim * a * 0.28);

      // Crisp upper-left pure white specular dot
      const sp1 = gauss(h2((un + 0.34) / 0.34, (vn + 0.18) / 0.28), 1) * 1.15 * reflections;
      // Delicate lower-right bright internal caustics crescent
      const sp2 = gauss(h2((un - 0.18) / 0.56, (vn - 0.52) / 0.28), 1) * 0.78 * reflections;
      const glint = clamp((sp1 + sp2) * a, 0, 0.98);
      out.R = lerp(out.R, C_WHITE[0], glint);
      out.G = lerp(out.G, C_WHITE[1], glint);
      out.B = lerp(out.B, C_WHITE[2], glint);

      out.isBody = true;
      if (a > 0.28) {
        out.reg = CellRegion.Tear;
        out.lum = clamp(0.42 + glint * 0.65, 0, 1);
        out.bgFactor = 0.28;
        out.fgBoost = 1.25;
      }
    }
  }

  /**
   * Shades the 3D recessed human iris (Masculine Hunter vs. Feminine Anime-Inspired Jewel)
   * and writes straight into `out`.
   */
  private shadeHumanIris(
    ia: number,
    ib: number,
    irisR: number,
    irisAspectY: number,
    dUp: number,
    dLow: number,
    pose: EyePose,
    anatomy: 'masculine' | 'feminine',
    params: AnatomyParams,
    iris: IrisPalette,
    detail: number,
    isPixel: boolean,
    aa: number,
    out: SampleOut,
    rAx: readonly number[],
    dAx: readonly number[],
  ) {
    const isFem = anatomy === 'feminine';
    const prof = pose.profile;
    const ibScaled = ib / irisAspectY;
    const rr = h2(ia, ibScaled);
    const rn = rr / irisR;
    const un = ia / irisR;
    const vn = ibScaled / irisR;
    const iTheta = Math.atan2(ibScaled, ia);

    // Soft smooth limbal shadow cast onto sclera
    if (rn >= 0.96 && rn < 1.16) {
      const sh = 1 - (isFem ? 0.2 : 0.28) * gauss(rn - 1.03, 0.06);
      out.R *= sh;
      out.G *= sh;
      out.B *= sh;
    }

    if (rn >= 1.045) return;

    const sR = out.R;
    const sG = out.G;
    const sB = out.B;

    const pupilScaleMod = isFem ? 1.04 : 0.9;
    const pf = pupilField(
      un,
      vn,
      iTheta,
      pose.pupil * pupilScaleMod,
      prof,
      pose.time,
      anatomy,
      params.pupilMode,
    );

    // Rich curved cast shadow from upper eyelid & lashes across top of iris
    const upShadowDepth = isFem ? 0.145 : lerp(0.15, 0.235, params.hoodDepth);
    const upShadowStr = isFem ? 0.56 : 0.66;
    const lidSh = clamp(1 - upShadowStr * Math.exp(-Math.max(0, dUp) / upShadowDepth) - 0.1 * Math.exp(-Math.max(0, dLow) / 0.06), 0.24, 1);

    const glow = clamp(params.irisGlow, 0, 1.8);
    const limStr = clamp(params.limbusStrength, 0.2, 1.5);
    const isLove = prof.flushAmp > 0.04 && prof.veinFlush < 0.08 && prof.flushColor[0] > 235 && prof.flushColor[1] > 195;

    // Smooth transition factor between pupil interior (0) and iris stroma (1)
    const pupilAA = isPixel ? clamp(aa * 4.5, 0.015, 0.09) : 0.01;
    const irisMix = sstep(1.0 - pupilAA, 1.0 + pupilAA, pf);

    // --- Compute pupil color
    let pR = iris.limbus[0] * (isFem ? 0.36 : 0.24);
    let pG = iris.limbus[1] * (isFem ? 0.36 : 0.24);
    let pB = iris.limbus[2] * (isFem ? 0.42 : 0.26);
    if (isFem) {
      // Multi-layered glassy jewel depth inside feminine pupil (subtle luminous lower pool)
      const innerPool = sstep(-0.08, 0.72, vn) * (1 - sstep(0.68, 1.0, pf)) * 0.44 * glow;
      pR = lerp(pR, iris.deep[0] * 1.05 + 14, innerPool);
      pG = lerp(pG, iris.deep[1] * 1.05 + 18, innerPool);
      pB = lerp(pB, iris.deep[2] * 1.18 + 28, innerPool);
      // Faint cool-caustic crescent deep at the bottom of the pupil
      const lowCres = gauss(pf - 0.68, 0.22) * sstep(0.15, 0.85, vn) * 0.28 * glow;
      pR += iris.base[0] * lowCres;
      pG += iris.base[1] * lowCres;
      pB += iris.base[2] * lowCres;
    } else {
      // Deep focused masculine pupil with whisper-soft internal ambient depth
      const innerPool = sstep(0.05, 0.75, vn) * (1 - sstep(0.6, 1.0, pf)) * 0.2 * glow;
      pR = lerp(pR, iris.deep[0], innerPool);
      pG = lerp(pG, iris.deep[1], innerPool);
      pB = lerp(pB, iris.deep[2], innerPool);
    }

    // --- Compute iris stroma color (if outside pupil or on AA border)
    let iR = pR;
    let iG = pG;
    let iB = pB;
    let fibre = 0;
    let colBump = 0;
    let lim = 0;
    let fleckA = 0;
    let cryptA = 0;
    const ca = rr > 1e-5 ? ia / rr : 1;
    const sa = rr > 1e-5 ? ibScaled / rr : 0;
    const twist = prof.irisTwist * (isFem ? 0.3 : 0.45);

    if (irisMix > 0.002) {
      const dIn = Math.max(0, pf - 1.0);
      const dOut = Math.max(0.001, 1.0 - rn);
      const tr = clamp(dIn / (dIn + dOut * 0.88), 0, 1);

      const wob =
        (isFem ? 0.028 : 0.042) * Math.sin(iTheta * 6 + tr * 4.5) +
        (isFem ? 0.015 : 0.024) * Math.sin(iTheta * 13 - tr * 6.5);
      const th = iTheta + twist * (1 - tr * 0.7) + wob * (1 - tr * 0.45);

      const mixI = (src: RGB, t: number) => {
        if (t <= 0.001) return;
        const k = t >= 1 ? 1 : t;
        iR += (src[0] - iR) * k;
        iG += (src[1] - iG) * k;
        iB += (src[2] - iB) * k;
      };

      if (isFem) {
        // ---------- FEMININE SHOWSTOPPING ANIME-REALIST JEWEL IRIS ----------
        // 1. Rich 3-zone vertical gradient (deep saturated velvet crown -> vibrant mid -> glowing caustic bottom)
        const vGrad = clamp((vn + 0.85) / 1.7, 0, 1); // 0 top, 1 bottom
        iR = iris.deep[0];
        iG = iris.deep[1];
        iB = iris.deep[2];
        mixI(iris.base, sstep(0.18, 0.56, vGrad));
        mixI(iris.light, sstep(0.52, 0.88, vGrad) * 0.68);
        // Subtle radial shift toward deeper tone near outer edge & luminous centre near pupil
        mixI(iris.deep, sstep(0.62, 0.96, rn) * (0.55 - 0.18 * vGrad));

        // 2. Silky fine radial striations + delicate luminous petal fan-bursts
        const f1 = Math.sin(th * 68 + 1.8 * Math.sin(iTheta * 11 + tr * 6.0));
        const f2 = Math.sin(th * 34 - 1.5 * Math.sin(iTheta * 7 - tr * 4.8));
        const petal = Math.sin(iTheta * 14 + 0.9 * Math.sin(iTheta * 5 + 0.6));
        fibre = (f1 * 0.34 + f2 * 0.38 + petal * 0.28) * (0.7 + 0.38 * detail);
        if (fibre > 0) {
          mixI(iris.light, clamp(fibre * (0.34 + 0.36 * vGrad + 0.16 * tr), 0, 0.78));
        } else {
          mixI(iris.deep, clamp(-fibre * (0.48 - 0.14 * vGrad), 0, 0.68));
        }

        // 3. Delicate radiant inner starburst / collarette halo ring
        const colR = 0.28 + 0.036 * Math.sin(iTheta * 18 + 1.2 * Math.sin(iTheta * 6));
        colBump = gauss(tr - colR, 0.055);
        mixI(iris.centre, colBump * 0.52 * (0.65 + 0.5 * vGrad) * glow);
        // Inner soft jewel rim kissing the pupil
        mixI(iris.limbus, gauss(tr, 0.055) * 0.42);
        // Subtle glowing secondary mid-ring (classic Violet Evergarden iris layering)
        const midRing = gauss(rn - 0.68, 0.06) * (0.35 + 0.65 * vGrad);
        mixI(iris.light, midRing * 0.24 * glow);

        // 4. Breathtaking glowing translucent lower caustic crescent (rich chroma, never clipped flat white!)
        const causticAngle = clamp(sa * 0.88 + ca * 0.22, 0, 1);
        const causticArc = Math.pow(causticAngle, 1.65) * gauss(rn - 0.58, 0.22) * sstep(0.06, 0.42, tr);
        const causticStr = causticArc * prof.irisCaustic * glow * 0.68;
        if (causticStr > 0.01) {
          const ck = clamp(causticStr * 0.72, 0, 0.76);
          iR = lerp(iR, iris.caustic[0], ck);
          iG = lerp(iG, iris.caustic[1], ck);
          iB = lerp(iB, iris.caustic[2], ck);
          // Warm soft rose-gold bloom in affection/love
          if (isLove) {
            iR = Math.min(255, iR + 24 * causticStr);
            iG = Math.min(255, iG + 14 * causticStr);
            iB = Math.min(255, iB + 10 * causticStr);
          }
        }
        // Delicate translucent jewel inner-rim glint along bottom crescent
        const lowerRimGlow = gauss(rn - 0.76, 0.034) * Math.pow(Math.max(0, sa), 2.1) * glow * 0.28;
        iR = lerp(iR, iris.fleck[0], clamp(lowerRimGlow, 0, 0.48));
        iG = lerp(iG, iris.fleck[1], clamp(lowerRimGlow, 0, 0.48));
        iB = lerp(iB, iris.fleck[2], clamp(lowerRimGlow, 0, 0.48));

        // 5. Tasteful prismatic micro-flecks nestled softly inside the lower crescent
        const spark = Math.pow(Math.max(0, Math.sin(iTheta * 23 + tr * 17) * Math.sin(iTheta * 37 - tr * 13)), 8);
        fleckA = spark * sstep(0.1, 0.75, vn) * (1 - sstep(0.72, 0.92, rn)) * detail;
        if (fleckA > 0.05) {
          mixI(iris.fleck, clamp(fleckA * 0.72 * glow, 0, 0.78));
        }

        // 6. Subtle whisper-soft curved upper-sky reflection band (translucent glass dome)
        const skyBand = gauss(vn + 0.42 + un * un * 0.22, 0.14) * (1 - sstep(0.65, 0.9, rn)) * 0.18;
        mixI(iris.light, skyBand);

        // 7. Peristaltic emotional pulse
        if (prof.irisPulseAmp > 0.01) {
          const pulse = Math.sin(pose.pulsePhase - tr * 12.0) * prof.irisPulseAmp * 0.3;
          if (pulse > 0) mixI(iris.fleck, pulse);
        }

        // 8. Plush velvety dark-tinted outer limbal ring
        lim = sstep(0.79, 0.985, rn + 0.01 * Math.sin(iTheta * 18));
        mixI(iris.limbus, clamp(lim * 0.92 * limStr, 0, 0.96));

        // 9. Gentle emotional chromatic infusion (without muddying pure jewel tones)
        if (!isLove && prof.flushAmp > 0.02) {
          mixI(prof.flushColor, prof.flushAmp * 0.16);
        }

        // Apply rich deep upper-lid shading (keeps lower crescent luminous & richly saturated!)
        const upperVelvet = 1 - 0.38 * sstep(0.08, -0.78, vn);
        const bowl = (0.94 + 0.14 * vGrad) * upperVelvet;
        const sh = clamp(bowl * lidSh + causticArc * 0.14 * glow, 0.2, 1.12);
        iR *= sh;
        iG *= sh;
        iB *= sh;
      } else {
        // ---------- MASCULINE PIERCING SCULPTED HUNTER IRIS ----------
        const vGrad = clamp((vn + 0.85) / 1.7, 0, 1);
        iR = iris.centre[0];
        iG = iris.centre[1];
        iB = iris.centre[2];
        mixI(iris.base, sstep(0.08, 0.46, tr));
        mixI(iris.deep, sstep(0.64, 0.96, rn) * 0.62);
        // Slightly cooler/deeper upper half for sharp focused intensity
        mixI(iris.deep, sstep(0.1, -0.72, vn) * 0.42);

        // Sharp, taut, crystalline radial fibres
        const f1 = Math.sin(th * 64 + 2.4 * Math.sin(iTheta * 9 + tr * 7.5));
        const f2 = Math.sin(th * 30 - 2.0 * Math.sin(iTheta * 7 - tr * 5.6));
        const f3 = Math.sin(th * 12 + 1.8 * Math.sin(iTheta * 4 + 1.1));
        fibre = (f1 * 0.38 + f2 * 0.4 + f3 * 0.22) * (0.72 + 0.4 * detail);
        if (fibre > 0) {
          mixI(iris.light, clamp(fibre * (0.44 + 0.32 * tr + 0.18 * vGrad), 0, 0.86));
        } else {
          mixI(iris.deep, clamp(-fibre * 0.68, 0, 0.82));
        }

        // Crisp scalloped collarette
        const colR = 0.36 + 0.04 * Math.sin(iTheta * 17 + 1.4 * Math.sin(iTheta * 5));
        colBump = gauss(tr - colR, 0.044);
        mixI(iris.light, colBump * 0.42);
        mixI(iris.deep, gauss(tr - colR - 0.065, 0.045) * 0.48);
        if (tr < colR) mixI(iris.centre, 0.34 * (1 - tr / Math.max(0.06, colR)));
        mixI(iris.deep, gauss(tr, 0.06) * 0.64);

        // Subtle contraction furrows & restrained crypts
        const tx = ca * lerp(0.28, 1.0, tr);
        const ty = sa * lerp(0.28, 1.0, tr);
        for (let k = 0; k < 22; k++) {
          const fe = CRYPTS[k];
          const dx = tx - fe.x;
          const dy = ty - fe.y;
          if (dx > 0.2 || dx < -0.2 || dy > 0.2 || dy < -0.2) continue;
          const dist = h2((dx * fe.ca + dy * fe.sa) / (fe.r * 1.8), (-dx * fe.sa + dy * fe.ca) / fe.r);
          if (dist < 1) cryptA = Math.max(cryptA, (1 - dist) * fe.s * 0.55 * detail);
        }
        mixI(iris.crypt, cryptA);

        // Disciplined piercing lower-right refracted caustic crescent
        const causticDir = clamp(ca * 0.56 + sa * 0.82, 0, 1);
        const caustic = Math.pow(causticDir, 2.1) * gauss(tr - 0.52, 0.3) * prof.irisCaustic * glow * 0.52;
        if (caustic > 0.01) {
          iR += iris.caustic[0] * caustic * 0.75;
          iG += iris.caustic[1] * caustic * 0.75;
          iB += iris.caustic[2] * caustic * 0.75;
        }

        // Sharp, bold dark limbal ring (signature hunter contrast!)
        lim = sstep(0.79, 0.975, rn + 0.014 * Math.sin(iTheta * 15 + 1.5));
        mixI(iris.limbus, clamp(lim * 0.96 * limStr, 0, 0.98));

        if (!isLove && prof.flushAmp > 0.02) {
          mixI(prof.flushColor, prof.flushAmp * 0.18);
        } else if (isLove) {
          iR += 18 * caustic;
          iG += 10 * caustic;
          iB += 6 * caustic;
        }

        const bowl = 0.96 + 0.18 * vGrad;
        const sh = clamp(bowl * lidSh + caustic * 0.16, 0.18, 1.24);
        iR *= sh;
        iG *= sh;
        iB *= sh;
      }
    }

    // Blend pupil and iris smoothly across the pupil edge
    let R = lerp(pR, iR, irisMix);
    let G = lerp(pG, iG, irisMix);
    let B = lerp(pB, iB, irisMix);

    // Soft anti-aliased limbal blend into sclera
    const limEdge = 1 - sstep(0.965, 1.045, rn);
    out.R = lerp(sR, R, limEdge);
    out.G = lerp(sG, G, limEdge);
    out.B = lerp(sB, B, limEdge);

    // Metadata for ASCII glyph selection
    const radA = ia * Math.cos(twist) - ib * Math.sin(twist);
    const radB = ia * Math.sin(twist) + ib * Math.cos(twist);
    out.dirX = rAx[0] * radA + dAx[0] * radB;
    out.dirY = rAx[1] * radA + dAx[1] * radB;
    out.contrast = Math.abs(fibre) * 0.7;
    out.lum = clamp((0.299 * out.R + 0.587 * out.G + 0.114 * out.B) / 255, 0, 1);

    if (limEdge < 0.35) {
      out.reg = CellRegion.Limbus;
      out.bgFactor = 0.24;
    } else if (irisMix < 0.35) {
      out.reg = CellRegion.Pupil;
      out.bgFactor = 0.0;
      out.fgBoost = 1.1;
    } else if (lim > 0.58) {
      out.reg = CellRegion.Limbus;
      out.edgeMag = Math.max(out.edgeMag, lim);
      out.normX = ca;
      out.normY = sa;
      out.bgFactor = 0.2;
    } else if (cryptA > 0.42) {
      out.reg = CellRegion.Crypt;
      out.bgFactor = 0.14;
    } else if (fleckA > 0.46) {
      out.reg = CellRegion.Fleck;
      out.lum = clamp(out.lum + 0.22, 0, 1);
      out.bgFactor = 0.28;
    } else if (colBump > 0.64) {
      out.reg = CellRegion.Collarette;
      out.lum = clamp(out.lum + 0.14, 0, 1);
      out.bgFactor = 0.32;
    } else {
      out.reg = CellRegion.Iris;
      out.bgFactor = 0.34;
    }
    out.fgBoost = isFem ? 1.24 : 1.2;
  }

  /**
   * Shades Masculine (Hunter Eye) or Feminine (Anime-Inspired Realism) at world (x, y).
   * Floating sculpted eye & immediate eyelids fading softly into the dark void — NO full face.
   */
  private shadeHumanSample(
    x: number,
    y: number,
    sIdx: number,
    ap: ApertureSlice,
    pose: EyePose,
    anatomy: 'masculine' | 'feminine',
    params: AnatomyParams,
    metrics: ProfileMetrics,
    skin: SkinPalette,
    iris: IrisPalette,
    voidBg: RGB,
    f: readonly number[],
    rAx: readonly number[],
    dAx: readonly number[],
    reflections: number,
    detail: number,
    isPixel: boolean,
    aa: number,
    out: SampleOut,
  ) {
    const isFem = anatomy === 'feminine';
    const prof = pose.profile;
    const isLove = prof.flushAmp > 0.04 && prof.veinFlush < 0.08 && prof.flushColor[0] > 235 && prof.flushColor[1] > 195;

    // Moody sculpted studio vignette framing ONLY the eye & its immediate lids/crease/brow (no bright egg cutout!)
    const vx = (x - 0.04) / (isFem ? 2.05 : 2.15);
    const vy = (y + (isFem ? 0.18 : 0.14)) / (isFem ? 1.26 : 1.08);
    const vRad = Math.sqrt(vx * vx + vy * vy);
    const rawFade = 1 - sstep(isPixel ? 0.34 : 0.24, isPixel ? 1.0 : 0.88, vRad);
    const frameAlpha = Math.pow(rawFade, isPixel ? 1.22 : 1.35);

    out.R = voidBg[0];
    out.G = voidBg[1];
    out.B = voidBg[2];
    out.reg = CellRegion.Void;
    out.lum = 0;
    out.edgeMag = 0;
    out.dirX = 1;
    out.dirY = 0;
    out.normX = 0;
    out.normY = 0;
    out.contrast = 0;
    out.bgFactor = 0;
    out.fgBoost = 1.0;
    out.isBody = false;

    const lcovEarly = this.strandCov[sIdx];
    if (frameAlpha <= 0.008 && lcovEarly <= 0.02 && this.tearAnchors.length === 0) return;

    const mixC = (src: RGB, t: number) => {
      if (t <= 0.001) return;
      const k = t >= 1 ? 1 : t;
      out.R += (src[0] - out.R) * k;
      out.G += (src[1] - out.G) * k;
      out.B += (src[2] - out.B) * k;
    };

    const inEye = ap.inRange && pose.lid > 0.025 && y > ap.upper && y < ap.lower;

    if (frameAlpha > 0.008) {
      out.isBody = true;

      if (inEye) {
        const dUp = y - ap.upper;
        const dLow = ap.lower - y;
        const dEdge = Math.min(dUp, dLow);

        // 1. Smooth 3D sculpted sclera
        const nx = clamp(x / 1.28, -0.96, 0.96);
        const ny = clamp((y - 0.02) / 0.98, -0.96, 0.96);
        const nz = Math.sqrt(Math.max(0.08, 1 - nx * nx * 0.68 - ny * ny * 0.58));
        const diff = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);

        let sh = 0.72 + 0.28 * diff;
        // Curved cast shadow from upper lid & lashes (deeper on hooded masculine eye)
        const upDepth = isFem ? 0.13 : lerp(0.13, 0.21, params.hoodDepth);
        sh -= (isFem ? 0.44 : 0.56) * Math.exp(-dUp / upDepth);
        sh -= 0.12 * Math.exp(-dLow / 0.065);
        sh -= 0.24 * sstep(0.62, 1.24, Math.abs(x));
        sh += 0.04 * gauss(y - 0.14, 0.22);

        out.R = skin.sclera[0];
        out.G = skin.sclera[1];
        out.B = skin.sclera[2];
        const sCl = clamp(sh, 0.26, 1.0);
        out.R *= sCl;
        out.G *= sCl;
        out.B *= sCl;
        mixC(skin.scleraShadow, clamp((0.92 - sCl) * 0.62, 0, 0.65));

        // Subtle healthy pink tint right inside medial & lateral corners (zero inflamed look in love!)
        const veinAmt = isLove ? 0.01 : prof.veinFlush * params.capillaries;
        const medCorner = 1 - sstep(0.04, 0.22, ap.t);
        const latCorner = sstep(0.84, 1.0, ap.t);
        const corner = Math.max(medCorner * 0.85, latCorner * 0.6);
        mixC(skin.blush, corner * 0.18);
        mixC(skin.vein, clamp(corner * veinAmt * 0.42 + veinAmt * 0.08, 0, 0.44));
        if (!isLove && prof.flushAmp > 0.02 && prof.veinFlush > 0.35) {
          // Rage / disgust / intense flush touches sclera softly
          mixC(prof.flushColor, prof.flushAmp * (0.06 + corner * 0.18));
        }

        out.reg = CellRegion.Sclera;
        out.bgFactor = 0.28;
        out.fgBoost = 1.04;

        // Delicate branching scleral capillaries (invisible in love, crisp & pronounced in rage)
        const vcov = this.veinCov[sIdx];
        const rageCap = prof.veinFlush > 0.65 ? (prof.veinFlush - 0.65) * 1.45 : 0;
        const effCap = Math.max(params.capillaries, rageCap * (params.capillaries > 0.05 ? 1 : 0));
        if (vcov > 0.14 && !isLove) {
          const va = clamp((vcov - 0.1) * (0.12 + prof.veinFlush * 0.92) * effCap, 0, 0.92);
          mixC(skin.vein, va * 0.58);
          if (rageCap > 0.1) mixC(prof.flushColor, va * 0.28);
          if (va > 0.28) {
            out.reg = CellRegion.Vein;
            out.dirX = this.veinDX[sIdx];
            out.dirY = this.veinDY[sIdx];
            out.contrast = va;
          }
        }

        // 2. Delicate medial caruncle (inner tear duct pocket)
        const carT = (ap.t - 0.0) / (isFem ? 0.115 : 0.125);
        if (carT < 1.05) {
          const carMask = (1 - sstep(0.45, 1.0, carT)) * gauss((y - ap.midline - 0.008) / (isFem ? 0.095 : 0.078), 1);
          const carA = isPixel ? clamp(carMask * 1.45, 0, 1) : carMask > 0.32 ? 1 : 0;
          if (carA > 0.02) {
            const cShade = 0.72 + 0.34 * Math.exp(-dUp / 0.12) * -0.35;
            const cR = skin.caruncle[0] * clamp(0.76 + cShade * 0.28, 0.45, 1.08);
            const cG = skin.caruncle[1] * clamp(0.76 + cShade * 0.28, 0.45, 1.08);
            const cB = skin.caruncle[2] * clamp(0.76 + cShade * 0.28, 0.45, 1.08);
            out.R = lerp(out.R, cR, carA * 0.92);
            out.G = lerp(out.G, cG, carA * 0.92);
            out.B = lerp(out.B, cB, carA * 0.92);
            // Tiny crisp wet pinpoint on caruncle
            const cGlint = gauss(h2((carT - 0.36) / 0.22, (y - ap.midline - 0.01) / 0.022), 1) * reflections * 0.82;
            mixC(C_WHITE, clamp(cGlint * carA, 0, 0.85));
            if (carA > 0.48) out.reg = CellRegion.Caruncle;
          }
        }

        // 3. Recessed 3D human iris + crisp pupil
        const fz = Math.max(0.26, f[2]);
        const iyOff = metrics.irisOffsetY;
        const yRel = y - iyOff;
        const z = (metrics.irisD - f[0] * x - f[1] * yRel) / fz;
        const px = x - f[0] * metrics.irisD;
        const py = yRel - f[1] * metrics.irisD;
        const pz = z - f[2] * metrics.irisD;
        const ia = px * rAx[0] + py * rAx[1] + pz * rAx[2];
        const ib = px * dAx[0] + py * dAx[1] + pz * dAx[2];

        this.shadeHumanIris(
          ia,
          ib,
          metrics.irisR,
          metrics.irisAspectY,
          dUp,
          dLow,
          pose,
          anatomy,
          params,
          iris,
          detail,
          isPixel,
          aa,
          out,
          rAx,
          dAx,
        );

        // 4. Crisp multi-layered corneal dome catchlights
        if (reflections > 0.04) {
          const ccx = f[0] * metrics.corneaD;
          const ccy = iyOff + f[1] * metrics.corneaD;
          const Rc = metrics.corneaR;
          const cdx = x - ccx;
          const cdy = y - ccy;
          const cd = h2(cdx, cdy);
          if (cd < Rc * 1.12) {
            const un = cdx / Rc;
            const vn = cdy / Rc;
            const domeMask = 1 - sstep(0.84, 1.06, cd / Rc);
            const moist = (0.86 + pose.moisture * 0.24) * reflections * domeMask;

            let hi = 0;
            let hiTint: RGB = C_WHITE;

            if (isFem) {
              // Primary curved luminous anime-realist keylight at ~10:30 (angled oval straddling pupil/iris edge)
              const k1x = un + 0.32;
              const k1y = vn + 0.24;
              const rot = -0.48;
              const rx1 = k1x * Math.cos(rot) - k1y * Math.sin(rot);
              const ry1 = k1x * Math.sin(rot) + k1y * Math.cos(rot);
              const k1d = h2(rx1 / 0.14, ry1 / 0.088);
              const primary = (1 - sstep(0.58, 1.04, k1d)) * 1.24;
              const primaryHalo = gauss(k1d, 1.42) * 0.22;

              // Tiny whisper companion glint beside primary (slightly upper-right of main oval)
              const k3d = h2((un + 0.13) / 0.046, (vn + 0.39) / 0.04);
              const companion = (1 - sstep(0.42, 1.02, k3d)) * 0.96;

              // Crisp secondary accent sparkle at ~4:30 cleanly nestled inside the glowing lower crescent
              const k2d = h2((un - 0.33) / 0.064, (vn - 0.23) / 0.052);
              const secondary = (1 - sstep(0.42, 1.02, k2d)) * 1.12;

              // Delicate tiny translucent glint at ~8:30 rim for extra glassy jewel depth
              const k4d = h2((un + 0.56) / 0.042, (vn - 0.06) / 0.036);
              const micro = (1 - sstep(0.4, 1.0, k4d)) * 0.52;

              // Faint delicate curved lower-right rim reflection arc
              const rAng = Math.atan2(vn, un);
              const rimArc =
                gauss(cd / Rc - 0.74, 0.038) *
                gauss(rAng - 0.88, 0.38) *
                0.34;

              if (secondary > 0.35 || rimArc > 0.16) hiTint = C_COOL_WHITE;
              hi = (primary + primaryHalo + companion + secondary + micro + rimArc) * moist;
            } else {
              // Disciplined, piercing, dramatic Masculine hunter catchlights
              // Primary crisp tilted curved window catchlight at ~10:15
              const k1x = un + 0.36;
              const k1y = vn + 0.22;
              const rot = -0.36;
              const rx1 = k1x * Math.cos(rot) - k1y * Math.sin(rot);
              const ry1 = k1x * Math.sin(rot) + k1y * Math.cos(rot);
              const wx = 1 - sstep(0.085, 0.135, Math.abs(rx1));
              const wy = 1 - sstep(0.055, 0.095, Math.abs(ry1));
              const primary = wx * wy * 1.12;
              const halo = gauss(h2(rx1 / 0.2, ry1 / 0.15), 1) * 0.16;

              // Crisp tiny pinpoint opposite lower-right (~4:30)
              const k2d = h2((un - 0.38) / 0.052, (vn - 0.28) / 0.044);
              const pin = (1 - sstep(0.4, 1.0, k2d)) * 0.96;

              // Subtle cool rim sheen
              const rimSheen = gauss(h2((un - 0.56) / 0.2, (vn + 0.1) / 0.16), 1) * 0.18;
              if (pin > 0.3) hiTint = C_FILL;
              hi = (primary + halo + pin + rimSheen) * moist;
            }

            if (hi > 0.03) {
              mixC(hiTint, clamp(hi, 0, 0.98));
              if (hi > 0.34) {
                out.reg = CellRegion.Catchlight;
                out.lum = clamp(0.42 + hi * 0.65, 0, 1);
                out.bgFactor = 0.16;
                out.fgBoost = 1.24;
              }
            }
          }
        }

        // 5. Soft translucent wet lower tear meniscus (pools gracefully toward inner-mid lid in sadness!)
        const pool = pose.tearPool;
        const poolFocus = gauss(ap.t - 0.33, 0.24);
        const edgeFade = sstep(0.08, 0.24, ap.t) * (1 - sstep(0.76, 0.95, ap.t));
        const menThick = (isFem ? 0.026 : 0.02) + pool * (0.032 + 0.052 * poolFocus);
        if (out.reg !== CellRegion.Catchlight && dLow < menThick && edgeFade > 0.02) {
          // Soft translucent swollen water sheen (never a harsh opaque white wire!)
          const bodyFilm =
            (1 - sstep(0.0, menThick, dLow)) *
            edgeFade *
            pool *
            (0.16 + 0.24 * poolFocus);
          if (bodyFilm > 0.01) {
            out.R = lerp(out.R, 210, bodyFilm * 0.55);
            out.G = lerp(out.G, 232, bodyFilm * 0.6);
            out.B = lerp(out.B, 250, bodyFilm * 0.68);
          }
          // Delicate thin specular meniscus highlight riding the top crest of the pooled liquid
          const crestY = menThick * (pool > 0.2 ? 0.55 : 0.38);
          const crest =
            gauss(dLow - crestY, 0.011 + pool * 0.008) *
            edgeFade *
            (0.25 + 0.75 * poolFocus) *
            (pose.moisture * 0.26 + pool * 0.44) *
            reflections;
          if (crest > 0.08) {
            mixC(C_COOL_WHITE, clamp(crest * 0.65, 0, 0.52));
          }
          // Soft glistening water-surface sparkles localized in the swollen pool
          if (pool > 0.22) {
            const spk1 = gauss(h2((ap.t - 0.32) / 0.055, (dLow - crestY) / 0.018), 1) * 0.78;
            const spk2 = gauss(h2((ap.t - 0.44) / 0.042, (dLow - crestY * 0.85) / 0.014), 1) * 0.62;
            const spk3 = gauss(h2((ap.t - 0.22) / 0.036, (dLow - crestY * 0.9) / 0.013), 1) * 0.56;
            const shimmer = 0.78 + 0.22 * Math.sin(pose.time * 2.2 + ap.t * 9);
            const spk = (spk1 + spk2 + spk3) * pool * shimmer * reflections;
            if (spk > 0.14) {
              mixC(C_WHITE, clamp(spk * 0.82, 0, 0.86));
              out.reg = CellRegion.Meniscus;
              out.lum = clamp(0.45 + spk * 0.55, 0.3, 0.95);
              out.bgFactor = 0.2;
            }
          }
        }

        // Crisp subtle lower waterline strip peeking inside the very bottom edge of the aperture
        const wlThick = isFem ? 0.022 : 0.015;
        if (dLow < wlThick && ap.t > 0.12 && ap.t < 0.92) {
          const wlA = (1 - sstep(0.0, wlThick, dLow)) * Math.sin(Math.PI * ap.t) * (isFem ? 0.68 : 0.42);
          mixC(skin.waterline, wlA);
          if (wlA > 0.38 && out.reg === CellRegion.Sclera) out.reg = CellRegion.Waterline;
        }

        if (dEdge < 0.026) {
          out.edgeMag = Math.max(out.edgeMag, 1 - dEdge / 0.026);
          const slope = dUp < dLow ? ap.upperSlope : ap.lowerSlope;
          const nl = Math.hypot(slope, 1);
          out.normX = (dUp < dLow ? slope : -slope) / nl;
          out.normY = (dUp < dLow ? -1 : 1) / nl;
        }

        out.lum = clamp((0.299 * out.R + 0.587 * out.G + 0.114 * out.B) / 255, 0, 1);
      } else {
        // ------------------- SMOOTH SCULPTED PERIORBITAL SKIN & LIDS -------------------
        const dUp = ap.upper - y; // >0 above upper lid
        const dLow = y - ap.lower; // >0 below lower lid
        const isUpperZone = ap.inRange ? y <= ap.upper : y <= ap.midline;

        // Moody sculpted studio 3D orbital dome shading (darker velvety perimeter, softly lit right around the eye!)
        let sh = 0.62 - vx * 0.1 - vy * 0.12 - vRad * vRad * 0.28;
        // Soft orbital socket recession around the globe
        sh -= 0.12 * gauss(h2(vx * 1.05, (vy + 0.02) * 1.25), 0.68);

        let creaseAmt = 0;
        let blushAmt = 0;

        // Smooth horizontal mask (completely eliminates any vertical seam at t = 0 or t = 1!)
        const inFade = sstep(0.0, 0.12, ap.t) * (1 - sstep(0.88, 1.0, ap.t));
        const extFade = sstep(-0.04, 0.14, ap.t) * (1 - sstep(0.86, 1.1, ap.t));
        const tc = clamp(ap.t, 0, 1);

        if (inFade > 0.002) {
          const isPretarsalUpper = y <= ap.upper && y >= ap.upperCrease;
          const isPretarsalLower = y >= ap.lower && y <= ap.lowerCrease;

          if (isPretarsalUpper) {
            const p = clamp((y - ap.upperCrease) / Math.max(0.02, ap.upper - ap.upperCrease), 0, 1);
            const bulge = gauss(h2((x - f[0] * 0.42) / 0.52, (p - 0.56 - f[1] * 0.24) / 0.56), 1);
            if (isFem) {
              // Silky luminous exposed double-eyelid platform
              sh += (0.2 * Math.sin(Math.PI * p) + 0.14 * bulge - 0.08 * p * p) * inFade;
              blushAmt += 0.2 * (1 - p * 0.6) * sstep(0.18, 0.88, tc) * inFade;
            } else {
              // Recessed tight masculine pretarsal strip tucked under the overhanging hood
              sh += (lerp(0.06, -0.05, params.hoodDepth) + 0.1 * Math.sin(Math.PI * p) + 0.12 * bulge) * inFade;
            }
          } else if (isPretarsalLower) {
            const p = clamp((y - ap.lower) / Math.max(0.02, ap.lowerCrease - ap.lower), 0, 1);
            if (isFem) {
              // Delicate soft luminous aegyo-sal cushion (youthful & radiant!)
              sh += (0.14 * Math.sin(Math.PI * p) * Math.sin(Math.PI * tc)) * inFade;
              blushAmt += 0.18 * Math.sin(Math.PI * p) * sstep(0.28, 0.92, tc) * inFade;
            } else {
              // Taut crisp masculine lower lid support
              sh += (0.07 * Math.sin(Math.PI * p)) * inFade;
            }
          }
        }

        // Upper lid hood overhang / soft orbital eyeshadow above the crease (guarded smoothly by extFade * creaseEnv)
        if (y < ap.upperCrease && ap.creaseEnv > 0.005) {
          const dAbove = ap.upperCrease - y;
          const env = ap.creaseEnv * extFade;
          if (isFem) {
            sh += 0.1 * gauss(dAbove - 0.12, 0.16) * env;
            blushAmt += 0.28 * gauss(dAbove - 0.04, 0.095) * (0.35 + 0.65 * sstep(0.3, 0.96, tc)) * env;
          } else {
            // Sculpted overhanging masculine hood catching directional light just above the fold
            sh += gauss(dAbove - 0.07, 0.075) * (0.16 + 0.16 * params.hoodDepth) * env;
            sh -= gauss(dAbove - 0.01, 0.03) * 0.18 * params.hoodDepth * env;
          }
        }

        // Whisper-soft blurred lower lid contour (NEVER a harsh drawn dark under-eye line!)
        if (ap.sl > 0.02 && inFade > 0.002) {
          const dLC = y - ap.lowerCrease;
          const lc = gauss(dLC, isFem ? 0.052 : 0.046) * Math.pow(ap.sl, 1.35) * inFade * (isFem ? 0.13 : 0.12);
          sh -= lc;
          creaseAmt = Math.max(creaseAmt, lc * 0.72);
          if (isFem) blushAmt += lc * 0.55;
        }

        // Refined upper supratarsal double-eyelid crease line (delicate airy hairline on Feminine, clean fold on Masculine)
        if (ap.creaseEnv > 0.01) {
          const dCr = y - ap.upperCrease;
          const env = ap.creaseEnv * extFade;
          // Crisp delicate core hairline
          const crW = isFem ? 0.011 : lerp(0.014, 0.02, params.hoodDepth);
          const crCore = gauss(dCr, crW) * env * (isFem ? 0.58 : 0.8) * (0.35 + 0.65 * pose.lid);
          // Soft diffused shadow halo nesting around the crease
          const crSoft = gauss(dCr + 0.008, isFem ? 0.036 : 0.042) * env * (isFem ? 0.18 : 0.26) * (0.4 + 0.6 * pose.lid);
          sh -= crCore * (isFem ? 0.26 : 0.36) + crSoft;
          creaseAmt = Math.max(creaseAmt, crCore * (isFem ? 0.72 : 0.92) + crSoft * 0.5);
          if (isFem) {
            sh += gauss(dCr - 0.02, 0.018) * env * 0.07 * pose.lid;
          }
        }

        // Soft inner-corner nasal bridge shadow & romantic lateral corner eyeshadow depth
        const innerSh = gauss(h2((x - ap.leftX + 0.18) / 0.32, (y - ap.midline + 0.02) / 0.28), 1);
        const outerSh = gauss(h2((x - ap.rightX - 0.14) / 0.36, (y - ap.midline + 0.02) / 0.24), 1);
        sh -= innerSh * (isFem ? 0.18 : 0.28) + outerSh * 0.18;
        blushAmt += (innerSh * 0.22 + outerSh * 0.34) * (isFem ? 1.2 : 0.42);

        // Soft upper-left studio highlight hugging the eye arch
        sh += 0.14 * gauss(h2((vx + 0.1) / 0.58, (vy + 0.32) / 0.36), 1);

        // Ultra-subtle silky skin softness
        const grain = (fbm2(x * 5.2 + 11.4, y * 5.2 + 6.8) - 0.5) * (isFem ? 0.018 : 0.034) * detail;
        sh = clamp(sh + grain, 0.04, 1.12);

        // Map shade to smooth skin tone ramp
        if (sh < 0.38) {
          out.R = skin.deep[0];
          out.G = skin.deep[1];
          out.B = skin.deep[2];
          mixC(skin.shadow, sh / 0.38);
        } else if (sh < 0.78) {
          out.R = skin.shadow[0];
          out.G = skin.shadow[1];
          out.B = skin.shadow[2];
          mixC(skin.base, (sh - 0.38) / 0.4);
        } else {
          out.R = skin.base[0];
          out.G = skin.base[1];
          out.B = skin.base[2];
          mixC(skin.light, clamp((sh - 0.78) / 0.35, 0, 1));
        }

        // Apply delicate blush & warm crease tint
        mixC(skin.blush, clamp(blushAmt + (isLove ? 0.12 * outerSh : 0), 0, 0.52));
        mixC(skin.crease, clamp(creaseAmt * (isFem ? 0.68 : 0.78), 0, 0.85));

        // Subtle emotional skin flush (warm soft glow in love, intense shadow/warmth in rage)
        if (prof.flushAmp > 0.02 && !isLove) {
          mixC(prof.flushColor, prof.flushAmp * (0.08 + innerSh * 0.12));
        }

        out.reg = creaseAmt > 0.42 ? CellRegion.SkinCrease : CellRegion.Skin;
        out.dirX = 1;
        out.dirY = isUpperZone ? ap.upperSlope : ap.lowerSlope;
        out.bgFactor = 0.24 * frameAlpha;
        out.fgBoost = 1.06;

        // Soft, organic, sculpted anime-realist eyebrow (silky feathered brush-stroke, zero periodic striping!)
        if (params.browStrength > 0.02 && ap.browEnv > 0.01) {
          const dBr = y - ap.browY;
          const bt = clamp(ap.t, 0, 1.18);
          const headTaper = 0.68 + 0.32 * sstep(-0.08, 0.24, ap.t);
          const tailTaper = isFem ? 1 - 0.68 * sstep(0.56, 1.12, bt) : 1 - 0.64 * sstep(0.62, 1.14, bt);
          const bThick = (isFem ? 0.038 : 0.068) * headTaper * tailTaper;
          // Softly feathered silhouette — slightly firmer lower arch, diffused misty upper arch
          const absB = dBr > 0 ? dBr / Math.max(0.008, bThick * 0.85) : -dBr / Math.max(0.008, bThick * 1.28);
          // Organic fbm edge breakup so it looks painted like soft charcoal/hair, never a ruler ribbon
          const slopeK = lerp(2.6, 5.4, sstep(0.0, 0.55, bt));
          const hairNoise = fbm2(x * 16.5 + y * slopeK * 4.2 + 3.1, y * 14.0 - x * 2.4 + 7.7);
          const bCore = 1 - sstep(0.32, 1.28 + (hairNoise - 0.5) * 0.35, absB);
          const bShape = bCore * ap.browEnv * params.browStrength;
          if (bShape > 0.012) {
            const medSoft = 0.58 + 0.42 * sstep(-0.04, 0.34, ap.t);
            const density = 0.8 + 0.28 * hairNoise;
            const bA = clamp(bShape * medSoft * density * (isFem ? 0.42 : 0.68), 0, 0.82);
            const bCol: RGB = [
              lerp(skin.crease[0], skin.lash[0], isFem ? 0.42 : 0.72),
              lerp(skin.crease[1], skin.lash[1], isFem ? 0.4 : 0.72),
              lerp(skin.crease[2], skin.lash[2], isFem ? 0.38 : 0.72),
            ];
            mixC(bCol, bA);
            if (bA > 0.32) {
              out.reg = CellRegion.Brow;
              out.dirX = 0.94;
              out.dirY = lerp(-0.32, 0.14, sstep(0.0, 0.6, bt));
            }
          }
        }

        // Crisp pale lower waterline hugging the very top edge of the lower lid (just below aperture)
        if (ap.inRange && dLow >= 0 && dLow < 0.024 && ap.t > 0.08 && ap.t < 0.94 && pose.lid > 0.2) {
          const wl = (1 - sstep(0.0, 0.024, dLow)) * Math.sin(Math.PI * ap.t) * (isFem ? 0.72 : 0.42) * pose.lid;
          mixC(skin.waterline, wl);
        }

        // Soft outer-half lower-lid liner shadow (classic crisp definition!)
        if (ap.inRange && dLow >= 0.01 && dLow < 0.055 && pose.lid > 0.15) {
          const lEnv = sstep(isFem ? 0.32 : 0.4, 0.96, ap.t) * (1 - sstep(0.95, 1.0, ap.t));
          const lLine = gauss(dLow - 0.022, 0.011) * lEnv * (isFem ? 0.58 : 0.48) * params.eyelinerWeight * pose.lid;
          mixC(skin.lash, clamp(lLine, 0, 0.78));
          if (lLine > 0.36) {
            out.reg = CellRegion.LashLine;
            out.dirX = 1;
            out.dirY = ap.lowerSlope;
          }
        }

        // Tight dark closed eyelid seam when blinking/dreaming
        if (ap.inRange && pose.lid <= 0.15 && Math.abs(dUp) < 0.036) {
          const seam = gauss(dUp, 0.016) * (1 - pose.lid / 0.15) * Math.pow(Math.sin(Math.PI * ap.t), 0.38);
          mixC(skin.lash, clamp(seam * 0.92, 0, 0.96));
          if (seam > 0.4) {
            out.reg = CellRegion.LashLine;
            out.dirX = 1;
            out.dirY = ap.upperSlope;
          }
        }

        // Soft velvety falloff of the skin vignette right into the dark studio background
        out.R = lerp(voidBg[0], out.R, frameAlpha);
        out.G = lerp(voidBg[1], out.G, frameAlpha);
        out.B = lerp(voidBg[2], out.B, frameAlpha);
        out.lum = clamp((0.299 * out.R + 0.587 * out.G + 0.114 * out.B) / 255, 0, 1);
      }

      // --------------- BOLD ANALYTIC UPPER LASH LINE (TIGHTLINE) & OUTER WING ---------------
      const ew = clamp(params.eyelinerWeight, 0.15, 1.6);
      const wingMax = isFem ? 1.11 : 1.055;
      if (ew > 0.16 && ap.t > 0.005 && ap.t < wingMax) {
        let lineY = ap.upper;
        let lineSlope = ap.upperSlope;
        let thick = 0;

        if (ap.inRange) {
          // Smooth calligraphic taper: delicate fine inner corner -> plush velvety outer arch
          const medIn = sstep(0.0, 0.2, ap.t);
          const peakArch = isFem
            ? 0.52 + 0.68 * sstep(0.18, 0.8, ap.t) * (1 - 0.08 * sstep(0.92, 1.0, ap.t))
            : 0.5 + 0.58 * sstep(0.18, 0.74, ap.t) * (1 - 0.14 * sstep(0.92, 1.0, ap.t));
          thick = (isFem ? 0.05 : 0.038) * ew * medIn * peakArch;
        } else if (ap.t >= 1.0) {
          // Smooth tapered upturned outer wingtip!
          const wu = (ap.t - 1.0) / (wingMax - 1.0);
          const flick = isFem ? -0.068 * wu * Math.pow(wu, 0.22) : -0.028 * wu;
          lineY = ap.upper + flick;
          lineSlope = isFem ? -0.34 : -0.16;
          const baseT = (isFem ? 0.052 : 0.034) * ew;
          thick = baseT * Math.pow(1 - wu, 1.42);
        }

        // Shift tightline centerline slightly upward onto the lid rim
        const dLine = Math.abs(y - (lineY - thick * 0.26));
        const corrThick = thick * Math.sqrt(1 + lineSlope * lineSlope * 0.35);
        const soft = isPixel ? Math.max(aa * 1.4, corrThick * 0.28) : corrThick * 0.45;
        const linerA = 1 - sstep(corrThick * 0.46, corrThick * 0.46 + soft, dLine);
        if (linerA > 0.01) {
          const a = linerA * frameAlpha * 0.96;
          out.R = lerp(out.R, skin.lash[0], a);
          out.G = lerp(out.G, skin.lash[1], a);
          out.B = lerp(out.B, skin.lash[2], a);
          // Tiny delicate silk-sheen highlight along very top crest of feminine lash line
          if (isFem && y < lineY - corrThick * 0.2 && linerA > 0.55 && linerA < 0.92) {
            out.R += 18 * frameAlpha;
            out.G += 16 * frameAlpha;
            out.B += 24 * frameAlpha;
          }
          if (a > 0.42) {
            out.reg = CellRegion.LashLine;
            out.edgeMag = Math.max(out.edgeMag, a);
            out.dirX = 1;
            out.dirY = lineSlope;
            out.lum = clamp((0.299 * out.R + 0.587 * out.G + 0.114 * out.B) / 255, 0, 1);
            out.bgFactor = 0.08;
            out.fgBoost = 1.0;
          }
        }
      }

      // Sharp tiny crisp medial inner-corner crease hook (defines hunter eye & refined anime angle!)
      if (ap.t > -0.035 && ap.t < 0.04) {
        const dHook = h2((ap.t + 0.004) / 0.028, (y - ap.midline - 0.012) / (isFem ? 0.012 : 0.014));
        const hA = (1 - sstep(0.35, 1.0, dHook)) * (isFem ? 0.48 : 0.68) * frameAlpha;
        if (hA > 0.02) {
          out.R = lerp(out.R, skin.lash[0], hA);
          out.G = lerp(out.G, skin.lash[1], hA);
          out.B = lerp(out.B, skin.lash[2], hA);
        }
      }
    }

    // ------------------- COMPOSITE CURVED ANTI-ALIASED EYELASHES -------------------
    const lcov = this.strandCov[sIdx];
    const kind = this.strandKind[sIdx];
    if (lcov > 0.04 && (kind === 3 || kind === 4)) {
      const a = clamp(lcov, 0, 1) * clamp(frameAlpha * 1.45, 0, 1);
      // Lower lashes slightly softer & warmer-espresso than lush upper lashes
      const lashCol: RGB =
        kind === 4
          ? [lerp(skin.lash[0], skin.crease[0], 0.36), lerp(skin.lash[1], skin.crease[1], 0.36), lerp(skin.lash[2], skin.crease[2], 0.36)]
          : skin.lash;
      out.R = lerp(out.R, lashCol[0], a * 0.94);
      out.G = lerp(out.G, lashCol[1], a * 0.94);
      out.B = lerp(out.B, lashCol[2], a * 0.94);
      out.isBody = true;
      if (a > 0.28 && out.reg !== CellRegion.Catchlight) {
        out.reg = CellRegion.Lash;
        out.dirX = this.strandDX[sIdx];
        out.dirY = this.strandDY[sIdx];
        out.lum = clamp((0.299 * out.R + 0.587 * out.G + 0.114 * out.B) / 255, 0, 1);
        out.bgFactor = 0.08;
      }
    }

    // ------------------- COMPOSITE FALLING TEARDROPS (SADNESS) -------------------
    if (this.tearAnchors.length > 0) {
      this.applyTears(x, y, out, reflections, isPixel, aa);
    }
  }

  /**
   * Shades Entity (Unknown Organism) — preserved & enhanced floating biological specimen
   * without third eyelid.
   */
  private shadeEntitySample(
    x: number,
    y: number,
    sIdx: number,
    ap: ApertureSlice,
    pose: EyePose,
    params: AnatomyParams,
    metrics: ProfileMetrics,
    org: OrganismPalette,
    iris: IrisPalette,
    voidBg: RGB,
    f: readonly number[],
    rAx: readonly number[],
    dAx: readonly number[],
    reflections: number,
    detail: number,
    isPixel: boolean,
    aa: number,
    edgeBand: number,
    cellWorldY: number,
    out: SampleOut,
  ) {
    const prof = pose.profile;
    const flush = prof.flushColor;
    const flushAmp = prof.flushAmp;
    const tapetum = prof.tapetumColor;
    const tapetumAmp = prof.tapetumAmp;
    const tension = clamp(prof.hoodTension, 0, 1.3);
    const isLove = flushAmp > 0.04 && prof.veinFlush < 0.08 && flush[0] > 235 && flush[1] > 195;

    const rad = h2(x, y);
    const theta = Math.atan2(y, x);
    const outerR = rad < 2.45 ? this.sampleMantleR(theta) : 1.0;
    const uBody = rad / outerR;

    out.R = voidBg[0];
    out.G = voidBg[1];
    out.B = voidBg[2];
    out.reg = CellRegion.Void;
    out.lum = 0;
    out.edgeMag = 0;
    out.dirX = 1;
    out.dirY = 0;
    out.normX = 0;
    out.normY = 0;
    out.contrast = 0;
    out.bgFactor = 0;
    out.fgBoost = 1.0;
    out.isBody = false;

    let R = 0;
    let G = 0;
    let B = 0;
    const mixC = (src: RGB, t: number) => {
      if (t <= 0.002) return;
      const k = t >= 1 ? 1 : t;
      R += (src[0] - R) * k;
      G += (src[1] - G) * k;
      B += (src[2] - B) * k;
    };
    const scaleC = (s: number) => {
      R *= s;
      G *= s;
      B *= s;
    };

    const inEye = ap.inRange && pose.lid > 0.03 && y > ap.upper && y < ap.lower;

    if (uBody > 1.015 && !inEye) {
      const scov = this.strandCov[sIdx];
      if (scov > 0.06) {
        const isCilium = this.strandKind[sIdx] === 1;
        const a = clamp(scov, 0, 1);
        const fade = clamp(1 - (uBody - 1.0) * 1.15, 0.22, 1);
        R = org.cilia[0];
        G = org.cilia[1];
        B = org.cilia[2];
        mixC(org.ridge, 0.26);
        mixC(flush, flushAmp * (isCilium ? 0.42 : 0.3));
        const vis = (0.48 + 0.78 * a) * fade * (isCilium ? 1.02 : 0.92);
        scaleC(vis);
        if (isPixel) {
          const blend = clamp(a * fade * 1.1, 0, 1);
          R = lerp(voidBg[0], R, blend);
          G = lerp(voidBg[1], G, blend);
          B = lerp(voidBg[2], B, blend);
        }
        out.reg = isCilium ? CellRegion.Cilia : CellRegion.Filament;
        out.lum = clamp(a * fade * (isCilium ? 0.78 : 0.62), 0.12, 0.92);
        out.dirX = this.strandDX[sIdx];
        out.dirY = this.strandDY[sIdx];
        out.fgBoost = 1.05;
        out.R = R;
        out.G = G;
        out.B = B;
        return;
      }
      const sp = this.sporeCov[sIdx];
      if (sp > 0.16) {
        const sv = 0.42 + sp * 0.58;
        out.R = lerp(org.cilia[0], flush[0], flushAmp * 0.35 + 0.12) * sv * 0.72;
        out.G = lerp(org.cilia[1], flush[1], flushAmp * 0.35 + 0.12) * sv * 0.72;
        out.B = lerp(org.cilia[2], flush[2], flushAmp * 0.35 + 0.12) * sv * 0.72;
        out.reg = CellRegion.Spore;
        out.lum = sp * 0.62;
      }
      return;
    }

    if (inEye) {
      out.isBody = true;
      const dUp = y - ap.upper;
      const dLow = ap.lower - y;
      const dEdge = Math.min(dUp, dLow);

      const nx = clamp(x / 1.18, -0.98, 0.98);
      const ny = clamp((y - 0.01) / 1.02, -0.98, 0.98);
      const nz = Math.sqrt(Math.max(0.06, 1 - nx * nx * 0.72 - ny * ny * 0.62));
      const diff = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);

      let sh = 0.56 + 0.38 * diff;
      sh -= 0.58 * Math.exp(-dUp / 0.18);
      sh -= 0.28 * Math.exp(-dLow / 0.11);
      sh -= 0.36 * sstep(0.58, 1.16, Math.abs(x));
      sh += 0.06 * gauss(y - 0.18, 0.28);

      R = org.sclera[0];
      G = org.sclera[1];
      B = org.sclera[2];
      scaleC(clamp(sh, 0.14, 0.94));
      mixC(org.scleraShadow, clamp((0.85 - sh) * 0.68, 0, 0.72));
      const veinAmt = isLove ? 0.01 : prof.veinFlush * params.capillaries;
      const cornerT = sstep(0.58, 1.12, Math.abs(x)) * (0.32 + veinAmt * 0.35);
      mixC(org.sulcus, clamp(cornerT * 0.56, 0, 0.62));
      mixC(org.vein, clamp(cornerT * 0.32 * (isLove ? 0.1 : 1) + veinAmt * 0.18, 0, 0.52));
      if (!isLove) mixC(flush, flushAmp * (0.08 + cornerT * 0.2));

      out.reg = CellRegion.Sclera;
      out.bgFactor = 0.24;
      out.fgBoost = 1.08;

      if (dEdge < edgeBand * 0.9) {
        out.edgeMag = 1 - dEdge / (edgeBand * 0.9);
        const slope = dUp < dLow ? ap.upperSlope : ap.lowerSlope;
        const nl = Math.hypot(slope, 1);
        out.normX = (dUp < dLow ? slope : -slope) / nl;
        out.normY = (dUp < dLow ? -1 : 1) / nl;
      }

      const vcov = this.veinCov[sIdx];
      if (vcov > 0.18 && !isLove) {
        const va = clamp((vcov - 0.12) * (0.28 + prof.veinFlush * 0.72) * params.capillaries, 0, 0.95);
        mixC(org.vein, va * 0.58);
        mixC(flush, flushAmp * va * 0.24);
        if (va > 0.28) {
          out.reg = CellRegion.Vein;
          out.dirX = this.veinDX[sIdx];
          out.dirY = this.veinDY[sIdx];
          out.contrast = va;
          out.fgBoost = 1.14;
        }
      }

      // Recessed 3D iris + morphing non-human pupil
      const fz = Math.max(0.24, f[2]);
      const z = (metrics.irisD - f[0] * x - f[1] * y) / fz;
      const px = x - f[0] * metrics.irisD;
      const py = y - f[1] * metrics.irisD;
      const pz = z - f[2] * metrics.irisD;
      const ia = px * rAx[0] + py * rAx[1] + pz * rAx[2];
      const ib = px * dAx[0] + py * dAx[1] + pz * dAx[2];
      const rr = h2(ia, ib);
      const rn = rr / metrics.irisR;

      if (rn >= 0.98 && rn < 1.18) {
        scaleC(1 - 0.34 * gauss(rn - 1.04, 0.065));
      }

      if (rn < 1.045) {
        const sR = R;
        const sG = G;
        const sB = B;
        const iTheta = Math.atan2(ib, ia);
        const un = ia / metrics.irisR;
        const vn = ib / metrics.irisR;
        const pf = pupilField(un, vn, iTheta, pose.pupil, prof, pose.time, 'entity', params.pupilMode);
        const lidSh = clamp(1 - 0.56 * Math.exp(-dUp / 0.18) - 0.16 * Math.exp(-dLow / 0.08), 0.22, 1);

        const pupilAA = isPixel ? clamp(aa * 4.0, 0.015, 0.08) : 0.005;
        const irisMix = sstep(1.0 - pupilAA, 1.0 + pupilAA, pf);

        // Pupil color with tapetum lucidum
        let pR = C_PUPIL[0];
        let pG = C_PUPIL[1];
        let pB = C_PUPIL[2];
        const tdx = un - (0.06 - pose.yaw * 0.25);
        const tdy = vn - (0.14 - pose.pitch * 0.25);
        const tap = gauss(h2(tdx, tdy), 0.36) * tapetumAmp * lidSh;
        const tapRim = gauss(pf - 0.82, 0.16) * tapetumAmp * 0.42 * lidSh;
        const tapK = clamp((tap + tapRim) * 0.62, 0, 0.72);
        pR = lerp(pR, tapetum[0], tapK);
        pG = lerp(pG, tapetum[1], tapK);
        pB = lerp(pB, tapetum[2], tapK);

        if (irisMix < 0.002) {
          R = pR;
          G = pG;
          B = pB;
          if (pf > 0.86) {
            const rk = (pf - 0.86) / 0.14;
            mixC(C_RUFF, rk * 0.55);
            mixC(iris.centre, rk * 0.22 * lidSh);
            out.reg = CellRegion.PupilRim;
            out.edgeMag = Math.max(out.edgeMag, rk * 0.78);
            out.normX = -Math.cos(iTheta);
            out.normY = -Math.sin(iTheta);
          } else {
            out.reg = CellRegion.Pupil;
          }
          out.bgFactor = 0.0;
          out.fgBoost = 1.15;
        } else {
          const dIn = Math.max(0, pf - 1.0);
          const dOut = Math.max(0.001, 1.0 - rn);
          const tr = clamp(dIn / (dIn + dOut * 0.85), 0, 1);
          const ca = rr > 1e-5 ? ia / rr : 1;
          const sa = rr > 1e-5 ? ib / rr : 0;
          const rt = lerp(0.28, 1.0, tr);
          const tx = ca * rt;
          const ty = sa * rt;

          const twist = prof.irisTwist * (1 - tr * 0.65);
          const wob =
            0.055 * Math.sin(iTheta * 5 + tr * 5.2 + twist * 2) +
            0.032 * Math.sin(iTheta * 11 - tr * 7.8) +
            0.016 * Math.sin(iTheta * 21 + tr * 11.0);
          const th = iTheta + twist + wob * (1 - tr * 0.4);

          R = iris.centre[0];
          G = iris.centre[1];
          B = iris.centre[2];
          mixC(iris.base, sstep(0.08, 0.56, tr));
          mixC(iris.deep, sstep(0.68, 1.0, tr) * 0.58);

          const f1 = Math.sin(th * 64 + 3.2 * Math.sin(iTheta * 9 + tr * 8.5));
          const f2 = Math.sin(th * 30 - 2.6 * Math.sin(iTheta * 7 - tr * 6.4) + 1.4 * Math.sin(tr * 22));
          const f3 = Math.sin(th * 13 + 2.9 * Math.sin(iTheta * 5 + 1.2) - tr * 5.2);
          const fibre = (f1 * 0.36 + f2 * 0.4 + f3 * 0.24) * (0.68 + 0.42 * detail);

          const pulse =
            prof.irisPulseAmp > 0.01
              ? Math.sin(pose.pulsePhase - tr * 14.0 + Math.sin(iTheta * 4) * 0.9) * prof.irisPulseAmp
              : 0;

          if (fibre + pulse * 0.45 > 0) {
            mixC(iris.light, clamp((fibre + pulse * 0.45) * (0.48 + 0.42 * tr), 0, 0.92));
          } else {
            mixC(iris.deep, clamp(-(fibre + pulse * 0.45) * 0.72, 0, 0.85));
          }

          const spoke = Math.sin(iTheta * 8 + 2.0 * Math.sin(iTheta * 3 + 0.9) + twist);
          if (spoke > 0.42) mixC(iris.light, (spoke - 0.42) * 0.62 * tr);

          const colR =
            0.38 + 0.048 * Math.sin(iTheta * 19 + 1.7 * Math.sin(iTheta * 6)) + 0.02 * Math.sin(iTheta * 43);
          const dCol = tr - colR;
          const colBump = gauss(dCol, 0.042);
          const litSide = 0.58 + 0.42 * clamp(-(ca + sa) * 0.72, -1, 1);
          mixC(iris.light, colBump * 0.52 * litSide);
          mixC(iris.deep, gauss(dCol - 0.072, 0.046) * 0.56);
          if (tr < colR) mixC(iris.centre, 0.38 * (1 - tr / Math.max(0.06, colR)));
          mixC(iris.deep, gauss(tr, 0.065) * 0.68);

          let furrow = 0;
          for (const ring of [0.64, 0.77, 0.88]) {
            furrow +=
              gauss(tr - ring - 0.014 * Math.sin(iTheta * 11 + ring * 19), 0.015) *
              (0.32 + 0.68 * Math.max(0, Math.sin(iTheta * 5 + ring * 9)));
          }
          mixC(iris.deep, clamp(furrow, 0, 1) * 0.48);

          let cryptA = 0;
          let fleckA = 0;
          for (let k = 0; k < CRYPTS.length; k++) {
            const fe = CRYPTS[k];
            const dx = tx - fe.x;
            const dy = ty - fe.y;
            if (dx > 0.24 || dx < -0.24 || dy > 0.24 || dy < -0.24) continue;
            const dist = h2((dx * fe.ca + dy * fe.sa) / (fe.r * 1.9), (-dx * fe.sa + dy * fe.ca) / fe.r);
            if (dist < 1) cryptA = Math.max(cryptA, (1 - dist) * fe.s);
          }
          for (let k = 0; k < FLECKS.length; k++) {
            const fe = FLECKS[k];
            const dx = tx - fe.x;
            const dy = ty - fe.y;
            if (dx > 0.11 || dx < -0.11 || dy > 0.11 || dy < -0.11) continue;
            const dist = h2(dx, dy) / fe.r;
            if (dist < 1) {
              if (fe.bright) fleckA = Math.max(fleckA, (1 - dist) * fe.s);
              else cryptA = Math.max(cryptA, (1 - dist) * fe.s * 0.8);
            }
          }
          mixC(iris.crypt, cryptA * 0.92 * detail);
          mixC(iris.fleck, fleckA * 0.9 * detail);

          mixC(flush, flushAmp * (0.28 + 0.24 * Math.max(0, fibre) + 0.22 * Math.max(0, pulse)));

          const causticDir = clamp(ca * 0.65 + sa * 0.76, 0, 1);
          const caustic = Math.pow(causticDir, 2.2) * gauss(tr - 0.54, 0.34) * prof.irisCaustic * params.irisGlow * 0.56;
          if (caustic > 0.01) {
            R += (iris.caustic[0] * 0.76 + flush[0] * 0.24) * caustic;
            G += (iris.caustic[1] * 0.76 + flush[1] * 0.24) * caustic;
            B += (iris.caustic[2] * 0.76 + flush[2] * 0.24) * caustic;
          }

          const lim = sstep(0.84, 0.995, rn + 0.018 * Math.sin(iTheta * 15 + 2.0));
          mixC(iris.limbus, clamp(lim * 0.92 * params.limbusStrength, 0, 0.98));

          const bowl = 0.98 + 0.2 * clamp(-(ca + sa) * 0.65, -1, 1);
          scaleC(bowl * lidSh);

          R = lerp(pR, R, irisMix);
          G = lerp(pG, G, irisMix);
          B = lerp(pB, B, irisMix);

          const radA = ia * Math.cos(twist) - ib * Math.sin(twist);
          const radB = ia * Math.sin(twist) + ib * Math.cos(twist);
          out.dirX = rAx[0] * radA + dAx[0] * radB;
          out.dirY = rAx[1] * radA + dAx[1] * radB;
          out.contrast = Math.abs(fibre) * 0.68 + Math.max(0, pulse) * 0.32;

          if (lim > 0.58) {
            out.reg = CellRegion.Limbus;
            if (rn > 0.935 && rn < 1.01) out.edgeMag = Math.max(out.edgeMag, lim);
            out.normX = ca;
            out.normY = sa;
            out.bgFactor = 0.22;
          } else if (cryptA > 0.46) {
            out.reg = CellRegion.Crypt;
            out.bgFactor = 0.14;
          } else if (fleckA > 0.48) {
            out.reg = CellRegion.Fleck;
            out.bgFactor = 0.28;
          } else if (colBump > 0.66) {
            out.reg = CellRegion.Collarette;
            out.bgFactor = 0.32;
          } else {
            out.reg = CellRegion.Iris;
            out.bgFactor = 0.34;
          }
          out.fgBoost = 1.28;
        }

        if (rn > 0.985) {
          const edge = 1 - sstep(0.985, 1.045, rn);
          R = lerp(sR, R, edge);
          G = lerp(sG, G, edge);
          B = lerp(sB, B, edge);
          if (edge < 0.42) {
            out.reg = CellRegion.Limbus;
            out.bgFactor = 0.24;
          }
        }
      }

      // Corneal catchlights (NO third eyelid!)
      if (reflections > 0.04) {
        const ccx = f[0] * metrics.corneaD;
        const ccy = f[1] * metrics.corneaD;
        const Rc = metrics.corneaR;
        const cdx = x - ccx;
        const cdy = y - ccy;
        const cd = h2(cdx, cdy);
        if (cd < Rc) {
          const cz = Math.sqrt(Rc * Rc - cd * cd);
          const w = 1 - sstep(0.76, 0.98, cd / Rc);
          const Nx = cdx / Rc;
          const Ny = cdy / Rc;
          const Nz = cz / Rc;
          const moist = (0.78 + pose.moisture * 0.3) * reflections;
          const specDot = Math.max(0, Nx * HALF[0] + Ny * HALF[1] + Nz * HALF[2]);
          const core = Math.pow(specDot, 280) * 1.45 * w;
          const halo = Math.pow(specDot, 36) * 0.14 * w;

          const rxr = 2 * Nz * Nx;
          const ryr = 2 * Nz * Ny;
          const wx = 1 - sstep(0.08, 0.145, Math.abs(rxr + 0.54));
          const wy = 1 - sstep(0.13, 0.21, Math.abs(ryr + 0.46));
          const mullion = Math.abs(rxr + 0.54) < 0.015 || Math.abs(ryr + 0.46) < 0.013 ? 0.35 : 1.0;
          const win = wx * wy * mullion * 0.62 * w;

          const pin = Math.pow(Math.max(0, Nx * 0.56 + Ny * 0.52 + Nz * 0.64), 210) * 0.9 * w;
          if (pin > 0.08) mixC(C_FILL, clamp(pin * 0.72 * reflections, 0, 0.68));
          const hi = (core + halo + win + pin * 0.72) * moist;
          if (hi > 0.05) {
            mixC(C_WHITE, clamp(hi, 0, 0.98));
            if (hi > 0.32) {
              out.reg = CellRegion.Catchlight;
              out.bgFactor = 0.14;
              out.fgBoost = 1.18;
            }
          }
        }
      }

      // Wet tear meniscus along lower hood margin (swells in sadness)
      const pool = pose.tearPool;
      const menBand = 0.045 + pool * 0.04;
      if (out.reg !== CellRegion.Catchlight && dLow < menBand) {
        const tear =
          gauss(dLow - menBand * 0.3, menBand * 0.25) *
          (0.2 + 0.8 * gauss(x + 0.04, 0.72)) *
          (pose.moisture + pool * 0.9) *
          reflections;
        if (tear > 0.38) {
          mixC(C_WHITE, clamp((tear - 0.32) * 0.85, 0, 0.76));
          out.reg = CellRegion.Meniscus;
          out.bgFactor = 0.18;
        }
      }

      out.R = R;
      out.G = G;
      out.B = B;
      out.lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);
    } else {
      // Floating muscular mantle & hoods
      const inApX = ap.inRange;
      const isUpperHood = inApX && y <= ap.upper && y >= ap.upperCrease;
      const isLowerHood = inApX && y >= ap.lower && y <= ap.lowerCrease;
      const ca = Math.cos(theta);
      const sa = Math.sin(theta);

      const edgeAlpha = 1 - sstep(0.93, 1.025, uBody);
      if (edgeAlpha <= 0.01) return;
      out.isBody = true;

      const dUp = ap.upper - y;
      const dLow = y - ap.lower;

      const dome = clamp(uBody, 0, 1);
      let nx = ca * dome * 0.88;
      let ny = sa * dome * 0.88;
      let nz = Math.sqrt(Math.max(0.08, 1 - nx * nx - ny * ny));

      const pleatCount = 30;
      const pleatWarp = fbm2(x * 2.6 + 5.1, y * 2.6 + 11.3) * 1.4;
      const pleat = Math.sin(theta * pleatCount + pleatWarp);
      const pleat2 = Math.sin(theta * 15 - pleatWarp * 0.7 + 1.4);
      const pleatMask = sstep(0.42, 0.74, uBody) * (1 - sstep(0.88, 1.0, uBody));
      const pleatAmp = (0.14 + tension * 0.24) * pleatMask * (0.65 + 0.35 * detail);

      const outerCrest = gauss(uBody - 0.84, 0.075);
      const midSulcus = gauss(uBody - 0.71, 0.055);
      const innerCrest = inApX
        ? gauss(y - ap.upperCrease, 0.048) * ap.su + gauss(y - ap.lowerCrease, 0.048) * ap.sl
        : 0;
      const creaseGroove = inApX
        ? gauss(y - ap.upperCrease, 0.022) * clamp(ap.su * 1.5, 0, 1) * (0.45 + 0.55 * pose.lid) +
          gauss(y - ap.lowerCrease, 0.024) * clamp(ap.sl * 1.5, 0, 1) * (0.45 + 0.55 * pose.lid)
        : 0;

      const dPleat = Math.cos(theta * pleatCount + pleatWarp) * pleatAmp * 1.1;
      nx += -sa * dPleat + ca * (outerCrest * 0.28 - midSulcus * 0.26);
      ny += ca * dPleat + sa * (outerCrest * 0.28 - midSulcus * 0.26);
      const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= nl;
      ny /= nl;
      nz /= nl;

      const key = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
      const rim =
        Math.pow(Math.max(0, 1 - nz), 1.8) * (0.38 + 0.62 * Math.max(0, nx * RIM[0] + ny * RIM[1] + nz * RIM[2]));
      const specDotM = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]);
      const s2 = specDotM * specDotM;
      const s4 = s2 * s2;
      const s8 = s4 * s4;
      const spec = s8 * s4 * (0.24 + pose.moisture * 0.14);

      let sh = 0.26 + 0.62 * key + rim * 0.56;
      sh += (pleat * 0.65 + pleat2 * 0.35) * pleatAmp * 0.72;
      sh += outerCrest * 0.16 - midSulcus * 0.2 - innerCrest * 0.09 - creaseGroove * 0.3;

      let hoodMask = 0;
      if (isUpperHood) {
        const p = clamp((y - ap.upperCrease) / Math.max(0.03, ap.upper - ap.upperCrease), 0, 1);
        hoodMask = clamp(ap.su * 1.9, 0, 1);
        const bulge = gauss(h2((x - f[0] * 0.46) / 0.62, (p - 0.52 - f[1] * 0.3) / 0.62), 1);
        sh += hoodMask * (-0.08 + 0.18 * Math.sin(Math.PI * p) - 0.2 * p * p * p + 0.14 * bulge);
        if (pose.lid < 0.35) {
          sh -= (1 - pose.lid / 0.35) * 0.06 * Math.abs(Math.sin(x * 16 + pleatWarp * 0.6)) * p;
        }
      } else if (isLowerHood) {
        const p = clamp((y - ap.lower) / Math.max(0.03, ap.lowerCrease - ap.lower), 0, 1);
        hoodMask = clamp(ap.sl * 1.9, 0, 1);
        sh += hoodMask * (0.14 * Math.sin(Math.PI * clamp(p * 1.12, 0, 1)) - 0.12 * p);
      }

      const cleftL = gauss(h2((x - ap.leftX + 0.1) / 0.24, (y - ap.midline) / 0.065), 1);
      const cleftR = gauss(h2((x - ap.rightX - 0.1) / 0.24, (y - ap.midline) / 0.065), 1);
      const cleft = Math.max(cleftL, cleftR);
      sh -= cleft * 0.42;

      sh *= 0.42 + 0.58 * (1 - sstep(0.84, 1.01, uBody));

      const grain = fbm2(x * 4.2 + 19.3, y * 4.2 + 7.7);
      sh += (grain - 0.5) * 0.14 * detail;

      sh = clamp(sh, 0.0, 1.25);
      if (sh < 0.42) {
        R = org.deep[0];
        G = org.deep[1];
        B = org.deep[2];
        mixC(org.shadow, sh / 0.42);
      } else if (sh < 0.78) {
        R = org.shadow[0];
        G = org.shadow[1];
        B = org.shadow[2];
        mixC(org.base, (sh - 0.42) / 0.36);
      } else {
        R = org.base[0];
        G = org.base[1];
        B = org.base[2];
        mixC(org.light, clamp((sh - 0.78) / 0.36, 0, 1));
      }

      const chromaWave = fbm2(x * 3.1 - pose.time * 0.12, y * 3.1 + pose.time * 0.08);
      if (chromaWave > 0.48) {
        const cm = (chromaWave - 0.48) * 1.65;
        mixC(org.chroma, clamp(cm * 0.48, 0, 0.55));
        mixC(flush, clamp(cm * flushAmp * 0.62, 0, 0.68));
      }
      mixC(flush, flushAmp * (0.14 + outerCrest * 0.18 + hoodMask * 0.12));
      mixC(org.sulcus, clamp(midSulcus * 0.48 + creaseGroove * 0.62 + cleft * 0.72, 0, 0.85));

      let papHit = 0;
      if (uBody > 0.6 && uBody < 0.96) {
        for (let k = 0; k < PAPILLAE.length; k++) {
          const dx = x - this.papillaX[k];
          const dy = y - this.papillaY[k];
          const pr = PAPILLAE[k].r;
          if (dx > pr * 1.4 || dx < -pr * 1.4 || dy > pr * 1.4 || dy < -pr * 1.4) continue;
          const pd = h2(dx, dy) / pr;
          if (pd < 1.2) {
            const mound = 1 - sstep(0.2, 1.15, pd);
            papHit = Math.max(papHit, mound * PAPILLAE[k].bright);
          }
        }
      }
      if (papHit > 0.08) {
        mixC(org.ridge, papHit * (isPixel ? 0.36 : 0.58));
        mixC(flush, papHit * flushAmp * (isPixel ? 0.28 : 0.42));
      }

      if (spec > 0.05) {
        mixC(org.ridge, clamp(spec * (0.65 + outerCrest * 0.6 + hoodMask * 0.45), 0, 0.92));
      }
      if (rim > 0.18) {
        mixC(org.ridge, clamp((rim - 0.18) * 0.55, 0, 0.5));
      }

      let isMargin = false;
      if (inApX) {
        const onUp = dUp >= -0.008 && dUp < edgeBand * 1.45;
        const onLow = dLow >= -0.008 && dLow < edgeBand * 1.45;
        if (onUp || onLow) {
          const d = onUp ? Math.max(0, dUp) : Math.max(0, dLow);
          const lip = gauss(d - 0.008, 0.024) * clamp((onUp ? ap.su : ap.sl) * 2.6, 0.22, 1);
          mixC(org.deep, lip * 0.78);
          const lipShine = gauss(d - 0.038, 0.018) * (onUp ? ap.su : ap.sl);
          mixC(org.ridge, lipShine * 0.45);
          if (d < edgeBand * 0.95) {
            isMargin = true;
            out.edgeMag = Math.max(out.edgeMag, 1 - d / (edgeBand * 0.95));
            const slope = onUp ? ap.upperSlope : ap.lowerSlope;
            const slLen = Math.hypot(slope, 1);
            out.normX = (onUp ? slope : -slope) / slLen;
            out.normY = (onUp ? -1 : 1) / slLen;
          }
        }
      }

      const rimBand = Math.max(0.024, cellWorldY * 0.85);
      const dOutRim = Math.abs(outerR - rad);
      if (dOutRim < rimBand) {
        out.edgeMag = Math.max(out.edgeMag, clamp(1 - dOutRim / rimBand, 0, 1));
        out.normX = ca;
        out.normY = sa;
      }

      if (isPixel) {
        R = lerp(voidBg[0], R, edgeAlpha);
        G = lerp(voidBg[1], G, edgeAlpha);
        B = lerp(voidBg[2], B, edgeAlpha);
      } else {
        scaleC(0.55 + 0.45 * edgeAlpha);
      }

      out.R = R;
      out.G = G;
      out.B = B;
      out.lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);
      out.contrast = Math.abs(pleat) * pleatMask * 0.85;
      out.dirX = ca;
      out.dirY = sa;
      out.bgFactor = 0.2 * edgeAlpha;
      out.fgBoost = 1.12;

      if (isMargin) {
        out.reg = CellRegion.LidMargin;
      } else if (papHit > 0.68 || spec > 0.42) {
        out.reg = CellRegion.MantleRidge;
        out.lum = clamp(out.lum + 0.08, 0, 0.9);
        out.bgFactor = 0.24 * edgeAlpha;
      } else if (creaseGroove > 0.42 || cleft > 0.52 || midSulcus > 0.72) {
        out.reg = CellRegion.Sulcus;
        out.dirX = -sa;
        out.dirY = ca;
        out.bgFactor = 0.14 * edgeAlpha;
      } else if (hoodMask > 0.2) {
        out.reg = CellRegion.Lid;
        out.dirX = -sa;
        out.dirY = ca;
      } else {
        out.reg = CellRegion.Mantle;
      }

      const scov = this.strandCov[sIdx];
      if (scov > 0.2 && uBody > 0.72) {
        const k = clamp((scov - 0.2) * 1.1, 0, 1);
        out.R = lerp(out.R, org.cilia[0], k * 0.78);
        out.G = lerp(out.G, org.cilia[1], k * 0.78);
        out.B = lerp(out.B, org.cilia[2], k * 0.78);
        if (scov > 0.36) {
          out.reg = CellRegion.Cilia;
          out.dirX = this.strandDX[sIdx];
          out.dirY = this.strandDY[sIdx];
          out.lum = clamp(out.lum + 0.2 * k, 0.25, 0.96);
        }
      }
    }

    if (this.tearAnchors.length > 0) {
      this.applyTears(x, y, out, reflections, isPixel, aa);
    }
  }

  /** Computes the entire frame buffer for either ASCII or Full-Color Half-Block Pixel RGB. */
  shade(cols: number, rows: number, view: RenderView, pose: EyePose, config: EyeConfig) {
    const isPixel = config.renderMode === 'pixel';
    this.lastRenderMode = config.renderMode;
    this.ensure(cols, rows, isPixel);
    this.stepX = view.cellW;
    this.stepY = isPixel ? view.cellH * 0.5 : view.cellH;

    const anatomy = config.anatomy;
    const params = config.anatomyParams[anatomy];
    const metrics = getProfileMetrics(anatomy, params);

    this.scale = Math.min(view.w / metrics.frameW, view.h / metrics.frameH) * view.zoom;
    const swayAmt = anatomy === 'entity' ? 1.0 : 0.45;
    this.cx = view.w * 0.5 + pose.tremorX * this.scale * 0.45 + Math.sin(pose.time * 0.37) * 2.2 * swayAmt;
    this.cy =
      view.h * 0.5 +
      (anatomy === 'feminine' ? this.scale * 0.08 : anatomy === 'masculine' ? this.scale * 0.05 : 0) +
      pose.tremorY * this.scale * 0.45 +
      pose.breath * 3.6 * swayAmt;
    this.ox = (view.w - cols * view.cellW) * 0.5;
    this.oy = (view.h - rows * view.cellH) * 0.5;

    const iris = IRISES[config.iris] ?? IRISES.ochre;
    const org = ORGANISMS[config.organism] ?? ORGANISMS.abyssal;
    const skin = SKINS[config.skin] ?? SKINS.porcelain;
    const voidBg = resolveVoidBg(config.colorMode, config.bgMode);
    const { yaw, pitch } = pose;

    const f = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)] as const;
    const rAx = [Math.cos(yaw), 0, -Math.sin(yaw)] as const;
    const dAx = [
      f[1] * rAx[2] - f[2] * rAx[1],
      f[2] * rAx[0] - f[0] * rAx[2],
      f[0] * rAx[1] - f[1] * rAx[0],
    ] as const;

    this.rasterise(pose, config, anatomy, params, f, rAx, dAx, isPixel);

    for (let c = 0; c < cols; c++) {
      const x = (this.ox + (c + 0.5) * view.cellW - this.cx) / this.scale;
      this.colX[c] = x;
      this.colAp[c] = apertureAt(x, pose, anatomy, params);
    }

    const invScale = 1 / this.scale;
    const cellWorldY = this.stepY * invScale;
    const cellWorldX = this.stepX * invScale;
    const aa = isPixel ? (config.pixelSmoothing ? Math.max(cellWorldX, cellWorldY) * 1.05 : 0.001) : 0.004;
    const edgeBand = Math.max(0.028, Math.max(cellWorldX, cellWorldY) * 1.12);
    const fillMode = config.cellFill;
    const glyphStyle = config.glyphStyle;
    const colorMode = config.colorMode;
    const contrast = config.contrast;
    const saturation = config.saturation;
    const reflections = config.reflections;
    const detail = config.detail;
    const customRamp = glyphStyle === 'custom' ? this.getCustomRamp(config.customGlyphs, config.customSortByDensity) : undefined;

    const sTop: SampleOut = {
      R: 0, G: 0, B: 0, reg: CellRegion.Void, lum: 0, edgeMag: 0,
      dirX: 1, dirY: 0, normX: 0, normY: 0, contrast: 0, bgFactor: 0, fgBoost: 1, isBody: false,
    };
    const sBot: SampleOut = { ...sTop };
    const tmpTone: MutableRGB = [0, 0, 0];
    const tmpFg: MutableRGB = [0, 0, 0];
    const tmpBg: MutableRGB = [0, 0, 0];

    const evalSample = (x: number, y: number, sIdx: number, ap: ApertureSlice, out: SampleOut) => {
      if (anatomy === 'entity') {
        this.shadeEntitySample(
          x, y, sIdx, ap, pose, params, metrics, org, iris, voidBg, f, rAx, dAx,
          reflections, detail, isPixel, aa, edgeBand, cellWorldY, out,
        );
      } else {
        this.shadeHumanSample(
          x, y, sIdx, ap, pose, anatomy, params, metrics, skin, iris, voidBg, f, rAx, dAx,
          reflections, detail, isPixel, aa, out,
        );
      }
      if (out.isBody) {
        out.R *= pose.exposure;
        out.G *= pose.exposure;
        out.B *= pose.exposure;
        if (Math.abs(contrast - 1) > 0.005 || Math.abs(saturation - 1) > 0.005) {
          applyTone(out.R, out.G, out.B, contrast, saturation, tmpTone);
          out.R = tmpTone[0];
          out.G = tmpTone[1];
          out.B = tmpTone[2];
        }
        out.lum = clamp((0.299 * out.R + 0.587 * out.G + 0.114 * out.B) / 255, 0, 1);
      }
    };

    if (isPixel) {
      // -------- STANDALONE FULL-COLOR HALF-BLOCK PIXEL RGB ENGINE (▀ / ▄) --------
      const rgba = this.pixelRGBA;
      for (let row = 0; row < rows; row++) {
        const srTop = row * 2;
        const srBot = srTop + 1;
        const yTop = (this.oy + (srTop + 0.5) * this.stepY - this.cy) * invScale;
        const yBot = (this.oy + (srBot + 0.5) * this.stepY - this.cy) * invScale;
        const rowOff = row * cols;
        const sTopOff = srTop * cols;
        const sBotOff = srBot * cols;

        for (let c = 0; c < cols; c++) {
          const i = rowOff + c;
          const x = this.colX[c];
          const ap = this.colAp[c];

          evalSample(x, yTop, sTopOff + c, ap, sTop);
          evalSample(x, yBot, sBotOff + c, ap, sBot);

          if (sTop.reg === CellRegion.Void && sBot.reg === CellRegion.Void && !sTop.isBody && !sBot.isBody) {
            this.chars[i] = ' ';
            this.region[i] = CellRegion.Void;
            this.hasBg[i] = 0;
            const o = i * 3;
            this.fg[o] = voidBg[0];
            this.fg[o + 1] = voidBg[1];
            this.fg[o + 2] = voidBg[2];
            this.bg[o] = voidBg[0];
            this.bg[o + 1] = voidBg[1];
            this.bg[o + 2] = voidBg[2];
            const p0 = (sTopOff + c) * 4;
            const p1 = (sBotOff + c) * 4;
            rgba[p0] = voidBg[0]; rgba[p0 + 1] = voidBg[1]; rgba[p0 + 2] = voidBg[2]; rgba[p0 + 3] = 255;
            rgba[p1] = voidBg[0]; rgba[p1 + 1] = voidBg[1]; rgba[p1 + 2] = voidBg[2]; rgba[p1 + 3] = 255;
            continue;
          }

          if (sTop.reg === CellRegion.Void && !sTop.isBody) {
            tmpFg[0] = voidBg[0]; tmpFg[1] = voidBg[1]; tmpFg[2] = voidBg[2];
          } else {
            transformColor(sTop.R, sTop.G, sTop.B, colorMode, sTop.reg, c, srTop, false, tmpFg);
          }
          if (sBot.reg === CellRegion.Void && !sBot.isBody) {
            tmpBg[0] = voidBg[0]; tmpBg[1] = voidBg[1]; tmpBg[2] = voidBg[2];
          } else {
            transformColor(sBot.R, sBot.G, sBot.B, colorMode, sBot.reg, c, srBot, false, tmpBg);
          }

          const o = i * 3;
          this.fg[o] = tmpFg[0];
          this.fg[o + 1] = tmpFg[1];
          this.fg[o + 2] = tmpFg[2];
          this.bg[o] = tmpBg[0];
          this.bg[o + 1] = tmpBg[1];
          this.bg[o + 2] = tmpBg[2];
          this.hasBg[i] = 1;
          this.chars[i] = '▀';
          this.region[i] = sTop.reg !== CellRegion.Void ? sTop.reg : sBot.reg;

          const p0 = (sTopOff + c) * 4;
          const p1 = (sBotOff + c) * 4;
          rgba[p0] = this.fg[o]; rgba[p0 + 1] = this.fg[o + 1]; rgba[p0 + 2] = this.fg[o + 2]; rgba[p0 + 3] = 255;
          rgba[p1] = this.bg[o]; rgba[p1 + 1] = this.bg[o + 1]; rgba[p1 + 2] = this.bg[o + 2]; rgba[p1 + 3] = 255;
        }
      }
      return;
    }

    // -------- ADVANCED SYMBOLIC / ASCII ENGINE --------
    for (let row = 0; row < rows; row++) {
      const y = (this.oy + (row + 0.5) * this.stepY - this.cy) * invScale;
      const rowOff = row * cols;

      for (let c = 0; c < cols; c++) {
        const i = rowOff + c;
        const x = this.colX[c];
        const ap = this.colAp[c];

        evalSample(x, y, i, ap, sTop);

        const glyph = pickGlyph(
          glyphStyle,
          sTop.reg,
          sTop.lum,
          sTop.edgeMag,
          sTop.dirX,
          sTop.dirY,
          sTop.normX,
          sTop.normY,
          c,
          row,
          this.cellHash[i],
          sTop.contrast,
          customRamp,
        );

        this.chars[i] = glyph;
        this.region[i] = sTop.reg;

        if (sTop.reg === CellRegion.Void || (glyph === ' ' && sTop.bgFactor < 0.01)) {
          this.hasBg[i] = 0;
          continue;
        }

        const isDarkInk = sTop.reg === CellRegion.Lash || sTop.reg === CellRegion.LashLine;
        const isSkin = sTop.reg === CellRegion.Skin || sTop.reg === CellRegion.SkinCrease || sTop.reg === CellRegion.Brow;
        const isLightSurf =
          sTop.reg === CellRegion.Sclera ||
          sTop.reg === CellRegion.Mantle ||
          sTop.reg === CellRegion.Lid ||
          sTop.reg === CellRegion.Skin;

        let fgScale =
          fillMode === 'void'
            ? sTop.fgBoost * (isSkin ? 0.68 : 1.24)
            : fillMode === 'veil'
              ? sTop.fgBoost * (isSkin ? 0.78 : 1.16)
              : isLightSurf
                ? isSkin
                  ? 0.62
                  : 0.78
                : 1.32;
        let fgAdd = fillMode === 'void' ? (isSkin ? 4 : 14) : fillMode === 'veil' ? (isSkin ? 4 : 8) : 6;
        let bgScale = fillMode === 'void' ? 0 : fillMode === 'veil' ? sTop.bgFactor : sTop.bgFactor * 2.85;

        // Keep dark human eyelashes/tightline razor-sharp and distinct against bright sclera & muted skin
        if (isDarkInk) {
          if (fillMode === 'solid') {
            fgScale = 0.55;
            fgAdd = 0;
            bgScale = 0.14;
          } else if (fillMode === 'void') {
            fgScale = glyphStyle === 'etching' || colorMode === 'mono' ? 1.15 : 0.82;
            fgAdd = glyphStyle === 'etching' || colorMode === 'mono' ? 24 : 12;
          } else {
            fgScale = 0.5;
            fgAdd = 5;
            bgScale = 0.02;
          }
        }

        const o = i * 3;
        transformColor(
          sTop.R * fgScale + fgAdd,
          sTop.G * fgScale + fgAdd,
          sTop.B * fgScale + fgAdd,
          colorMode,
          sTop.reg,
          c,
          row,
          false,
          tmpFg,
        );
        this.fg[o] = tmpFg[0];
        this.fg[o + 1] = tmpFg[1];
        this.fg[o + 2] = tmpFg[2];

        if (bgScale > 0.025 && sTop.isBody) {
          const br = lerp(voidBg[0], sTop.R, clamp(bgScale, 0, 0.94));
          const bg = lerp(voidBg[1], sTop.G, clamp(bgScale, 0, 0.94));
          const bb = lerp(voidBg[2], sTop.B, clamp(bgScale, 0, 0.94));
          transformColor(br, bg, bb, colorMode, sTop.reg, c, row, true, tmpBg);
          this.bg[o] = tmpBg[0];
          this.bg[o + 1] = tmpBg[1];
          this.bg[o + 2] = tmpBg[2];
          this.hasBg[i] = 1;
        } else {
          this.hasBg[i] = 0;
        }
      }
    }
  }

  /** Fast Canvas 2D draw for both ASCII and Full-Color Half-Block Pixel RGB. */
  draw(ctx: CanvasRenderingContext2D, view: RenderView, config: EyeConfig) {
    const { cols, rows } = this;
    const vbg = resolveVoidBg(config.colorMode, config.bgMode);
    ctx.fillStyle = `rgb(${vbg[0]},${vbg[1]},${vbg[2]})`;
    ctx.fillRect(0, 0, view.w, view.h);

    if (config.renderMode === 'pixel' && this.sampleH === rows * 2) {
      this.drawPixel(ctx, view, config);
      return;
    }

    if (config.cellFill !== 'void') {
      let lastKey = -1;
      for (let row = 0; row < rows; row++) {
        const y = this.oy + row * view.cellH - 0.35;
        const rowOff = row * cols;
        for (let c = 0; c < cols; c++) {
          const i = rowOff + c;
          if (!this.hasBg[i]) continue;
          const o = i * 3;
          const r = this.bg[o];
          const g = this.bg[o + 1];
          const b = this.bg[o + 2];
          const key = (r << 16) | (g << 8) | b;
          if (key !== lastKey) {
            ctx.fillStyle = `rgb(${r},${g},${b})`;
            lastKey = key;
          }
          ctx.fillRect(this.ox + c * view.cellW - 0.35, y, view.cellW + 0.7, view.cellH + 0.7);
        }
      }
    }

    const fontSize = Math.max(6.5, view.cellH * 0.98);
    ctx.font = `500 ${fontSize.toFixed(1)}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let lastKey = -1;
    for (let row = 0; row < rows; row++) {
      const cy = this.oy + (row + 0.54) * view.cellH;
      const rowOff = row * cols;
      for (let c = 0; c < cols; c++) {
        const i = rowOff + c;
        const ch = this.chars[i];
        if (ch === ' ') continue;
        const o = i * 3;
        const r = this.fg[o];
        const g = this.fg[o + 1];
        const b = this.fg[o + 2];
        const key = (r << 16) | (g << 8) | b;
        if (key !== lastKey) {
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          lastKey = key;
        }
        ctx.fillText(ch, this.ox + (c + 0.5) * view.cellW, cy);
      }
    }
  }

  private drawPixel(ctx: CanvasRenderingContext2D, view: RenderView, config: EyeConfig) {
    const { cols, sampleH, rows } = this;
    const drawW = cols * view.cellW;
    const drawH = rows * view.cellH;

    if (typeof document !== 'undefined') {
      if (!this.pixCanvas) {
        this.pixCanvas = document.createElement('canvas');
        this.pixCtx = this.pixCanvas.getContext('2d');
      }
      if (this.pixCanvas.width !== cols || this.pixCanvas.height !== sampleH) {
        this.pixCanvas.width = cols;
        this.pixCanvas.height = sampleH;
        this.pixImage = this.pixCtx ? this.pixCtx.createImageData(cols, sampleH) : null;
      }
      if (this.pixCtx && this.pixImage) {
        this.pixImage.data.set(this.pixelRGBA);
        this.pixCtx.putImageData(this.pixImage, 0, 0);
        const prevSmooth = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.pixCanvas, this.ox, this.oy, drawW, drawH);
        ctx.imageSmoothingEnabled = prevSmooth;
      }
    } else {
      // Fallback rect draw when DOM canvas is unavailable
      const ph = view.cellH * 0.5;
      for (let sr = 0; sr < sampleH; sr++) {
        const y = this.oy + sr * ph;
        for (let c = 0; c < cols; c++) {
          const p = (sr * cols + c) * 4;
          ctx.fillStyle = `rgb(${this.pixelRGBA[p]},${this.pixelRGBA[p + 1]},${this.pixelRGBA[p + 2]})`;
          ctx.fillRect(this.ox + c * view.cellW, y, view.cellW + 0.4, ph + 0.4);
        }
      }
    }

    // Optional subtle terminal half-block cell grid
    if (config.pixelGrid && view.cellW >= 2.8) {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      const ph = view.cellH * 0.5;
      for (let sr = 0; sr <= sampleH; sr++) {
        ctx.fillRect(this.ox, Math.round(this.oy + sr * ph), drawW, 0.7);
      }
      if (view.cellW >= 3.6) {
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        for (let c = 0; c <= cols; c++) {
          ctx.fillRect(Math.round(this.ox + c * view.cellW), this.oy, 0.65, drawH);
        }
      }
      ctx.restore();
    }
  }

  /** Plain text export without ANSI escape codes (uses ▀ half-blocks in Pixel RGB mode). */
  toText(): string {
    const lines: string[] = [];
    for (let r = 0; r < this.rows; r++) {
      lines.push(this.chars.slice(r * this.cols, (r + 1) * this.cols).join(''));
    }
    return lines.join('\n');
  }

  /** Full ANSI frame (supports truecolor, ansi256, ansi16, and half-block ▀/▄ Pixel RGB). */
  toANSI(mode: EyeConfig['colorMode'] = 'truecolor'): string {
    const lines: string[] = [];
    const tmpF: MutableRGB = [0, 0, 0];
    const tmpB: MutableRGB = [0, 0, 0];
    const isPix = this.lastRenderMode === 'pixel';
    for (let r = 0; r < this.rows; r++) {
      let line = '';
      let lastCode = '';
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c;
        let ch = this.chars[i];
        if (ch === ' ' && !this.hasBg[i]) {
          if (lastCode !== '') {
            line += '\x1b[0m';
            lastCode = '';
          }
          line += ' ';
          continue;
        }
        const o = i * 3;
        const fr = this.fg[o];
        const fg = this.fg[o + 1];
        const fb = this.fg[o + 2];
        const br = this.bg[o];
        const bg = this.bg[o + 1];
        const bb = this.bg[o + 2];

        const fi = transformColor(fr, fg, fb, mode, this.region[i], c, r, false, tmpF);
        let code = '';
        if (this.hasBg[i]) {
          if (isPix && fr === br && fg === bg && fb === bb) {
            code = ansiCode(tmpF, fi, true, mode);
            ch = ' ';
          } else {
            const bi = transformColor(br, bg, bb, mode, this.region[i], c, r, true, tmpB);
            // Alternate ▀ / ▄ cleanly when bottom matches void for sleek ANSI streams
            if (isPix && br <= 10 && bg <= 10 && bb <= 12 && fr > 12) {
              code = '\x1b[49m' + ansiCode(tmpF, fi, false, mode);
              ch = '▀';
            } else if (isPix && fr <= 10 && fg <= 10 && fb <= 12 && br > 12) {
              code = '\x1b[49m' + ansiCode(tmpB, bi, false, mode);
              ch = '▄';
            } else {
              code = ansiCode(tmpB, bi, true, mode) + ansiCode(tmpF, fi, false, mode);
            }
          }
        } else {
          code = '\x1b[49m' + ansiCode(tmpF, fi, false, mode);
        }
        if (code !== lastCode) {
          line += code;
          lastCode = code;
        }
        line += ch;
      }
      lines.push(line + '\x1b[0m');
    }
    return lines.join('\n');
  }

  /** Diff-based ANSI update string emitting only changed cells. */
  toDiffANSI(): string {
    const n = this.cols * this.rows;
    if (!this.prevANSI || this.prevANSI.length !== n) {
      this.prevANSI = new Array<string>(n).fill('');
    }
    const parts: string[] = [];
    let lastCode = '';
    let curR = -1;
    let curC = -1;
    for (let i = 0; i < n; i++) {
      const ch = this.chars[i];
      const o = i * 3;
      const code =
        ch === ' ' && !this.hasBg[i]
          ? '\x1b[0m'
          : (this.hasBg[i] ? `\x1b[48;2;${this.bg[o]};${this.bg[o + 1]};${this.bg[o + 2]}m` : '\x1b[49m') +
            `\x1b[38;2;${this.fg[o]};${this.fg[o + 1]};${this.fg[o + 2]}m`;
      const token = code + ch;
      if (this.prevANSI[i] === token) continue;
      this.prevANSI[i] = token;
      const r = Math.floor(i / this.cols);
      const c = i - r * this.cols;
      if (r !== curR || c !== curC) {
        parts.push(`\x1b[${r + 1};${c + 1}H`);
      }
      if (code !== lastCode) {
        parts.push(code);
        lastCode = code;
      }
      parts.push(ch);
      curR = r;
      curC = c + 1;
    }
    return parts.length ? parts.join('') + '\x1b[0m' : '';
  }
}
