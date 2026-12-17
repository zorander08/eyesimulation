import {
  browCoverageAt,
  buildHumanRig,
  CILIA,
  entityApertureAt,
  evalCubic,
  FILAMENTS,
  humanApertureAt,
  IRIS_D,
  IRIS_R_ENTITY,
  LASHES_FEM,
  LASHES_MASC,
  mantleOuterRadius,
  PAPILLAE,
  pupilField,
  sampleIrisLut,
  SPORES,
  VEINS,
  type ApertureSlice,
  type HumanRig,
} from './anatomy';
import { IRISES, ORGANISMS, SKIN_TONES } from './config';
import { pickGlyph, type CustomGlyphOpts } from './glyphs';
import { bayer4, clamp, fbm2, gauss, h2, hash2, lerp, sstep, vnoise } from './math';
import { ansiCode, applyToneAdjust, resolveVoidBg, transformColor } from './palettes';
import {
  CellRegion,
  type AnatomyParams,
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
  const v = [-0.50, -0.58, 0.78];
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

const C_WHITE: RGB = [255, 253, 249];
const C_WARM_WHITE: RGB = [255, 246, 232];
const C_FILL: RGB = [178, 212, 238];
const C_PUPIL: RGB = [6, 6, 9];
const C_RUFF: RGB = [34, 26, 28];

const MANTLE_LUT_N = 256;
const TAU = Math.PI * 2;

interface SampleOut {
  r: number;
  g: number;
  b: number;
  region: CellRegion;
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
  /** Used in pixel mode / solid blending: opacity over background void (0..1) */
  alpha: number;
}

interface FrameCtx {
  isHuman: boolean;
  isMasc: boolean;
  isFem: boolean;
  isPixel: boolean;
  rig: HumanRig | null;
  params: AnatomyParams;
  iris: IrisPalette;
  org: OrganismPalette;
  skin: SkinPalette;
  voidBg: RGB;
  f: readonly [number, number, number];
  rAx: readonly [number, number, number];
  dAx: readonly [number, number, number];
  cellWorldX: number;
  cellWorldY: number;
  edgeBand: number;
  refl: number;
  detail: number;
  irisR: number;
  irisOval: number;
  irisYOff: number;
}

export class EyeRenderer {
  cols = 0;
  rows = 0;
  subY = 1; // 1 for ASCII, 2 for Pixel RGB half-block
  lastWasPixel = false;

  chars: string[] = [];
  region = new Uint8Array(0);
  fg = new Uint8ClampedArray(0);
  bg = new Uint8ClampedArray(0);
  hasBg = new Uint8Array(0);

  /** Full-resolution half-block RGB buffer (cols * rows * 2 * 3) when rendered in pixel mode */
  pixelRgb = new Uint8ClampedArray(0);
  private pixelTmp = new Uint8ClampedArray(0);
  private pixelReg = new Uint8Array(0);

  // Offscreen canvas for blazing-fast Pixel RGB ImageData blit
  private offCanvas: HTMLCanvasElement | null = null;
  private offCtx: CanvasRenderingContext2D | null = null;
  private offImg: ImageData | null = null;

  // Per-subpixel rasterized overlay maps (size = cols * rows * subY)
  private strandCov = new Float32Array(0);
  private strandDX = new Float32Array(0);
  private strandDY = new Float32Array(0);
  private strandKind = new Uint8Array(0); // 1 = cilia, 2 = filament, 3 = human lash
  private veinCov = new Float32Array(0);
  private veinDX = new Float32Array(0);
  private veinDY = new Float32Array(0);
  private sporeCov = new Float32Array(0);

  private cellHash = new Float32Array(0);
  private mantleLut = new Float32Array(MANTLE_LUT_N);
  private papillaX = new Float32Array(PAPILLAE.length);
  private papillaY = new Float32Array(PAPILLAE.length);

  private prevANSI: string[] | null = null;

  private scale = 280;
  private cx = 0;
  private cy = 0;
  private ox = 0;
  private oy = 0;
  private view: RenderView = { w: 0, h: 0, cellW: 6, cellH: 10, zoom: 1 };

  private readonly sampleOut: SampleOut = {
    r: 0, g: 0, b: 0,
    region: CellRegion.Void,
    lum: 0, edgeMag: 0,
    dirX: 1, dirY: 0,
    normX: 0, normY: 0,
    contrast: 0, bgFactor: 0,
    fgBoost: 1, isBody: false, alpha: 0,
  };

  private ensure(cols: number, rows: number, subY: number) {
    const subRows = rows * subY;
    const prevSubRows = this.rows * this.subY;
    if (cols !== this.cols || rows !== this.rows) {
      this.cols = cols;
      this.rows = rows;
      const n = cols * rows;
      this.chars = new Array<string>(n).fill(' ');
      this.region = new Uint8Array(n);
      this.fg = new Uint8ClampedArray(n * 3);
      this.bg = new Uint8ClampedArray(n * 3);
      this.hasBg = new Uint8Array(n);
      this.cellHash = new Float32Array(n);
      this.prevANSI = null;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          this.cellHash[r * cols + c] = hash2(c * 3 + 11, r * 7 + 5);
        }
      }
    }
    if (cols * subRows !== this.strandCov.length || subRows !== prevSubRows || subY !== this.subY) {
      this.subY = subY;
      const sn = cols * subRows;
      this.strandCov = new Float32Array(sn);
      this.strandDX = new Float32Array(sn);
      this.strandDY = new Float32Array(sn);
      this.strandKind = new Uint8Array(sn);
      this.veinCov = new Float32Array(sn);
      this.veinDX = new Float32Array(sn);
      this.veinDY = new Float32Array(sn);
      this.sporeCov = new Float32Array(sn);
      if (subY === 2) {
        this.pixelRgb = new Uint8ClampedArray(sn * 3);
        this.pixelTmp = new Uint8ClampedArray(sn * 3);
        this.pixelReg = new Uint8Array(sn);
      }
      this.offImg = null;
    }
  }

  private sampleMantleR(theta: number): number {
    let t = theta / TAU;
    t -= Math.floor(t);
    const f = t * MANTLE_LUT_N;
    const i0 = Math.floor(f) & (MANTLE_LUT_N - 1);
    const i1 = (i0 + 1) & (MANTLE_LUT_N - 1);
    return lerp(this.mantleLut[i0], this.mantleLut[i1], f - Math.floor(f));
  }

  private rasterise(pose: EyePose, config: EyeConfig, fc: FrameCtx) {
    this.strandCov.fill(0);
    this.strandDX.fill(0);
    this.strandDY.fill(0);
    this.strandKind.fill(0);
    this.veinCov.fill(0);
    this.veinDX.fill(0);
    this.veinDY.fill(0);
    this.sporeCov.fill(0);

    const cols = this.cols;
    const subRows = this.rows * this.subY;
    const subCellH = this.view.cellH / this.subY;
    const cellW = this.view.cellW;
    const { f, rAx, dAx, params } = fc;

    const stampThin = (x: number, y: number, a: number, dx: number, dy: number, kind: number) => {
      const c = Math.round((this.cx + x * this.scale - this.ox) / cellW - 0.5);
      const r = Math.round((this.cy + y * this.scale - this.oy) / subCellH - 0.5);
      if (c < 0 || r < 0 || c >= cols || r >= subRows) return;
      const idx = r * cols + c;
      if (a > this.strandCov[idx]) {
        this.strandCov[idx] = a;
        this.strandDX[idx] = dx * 30;
        this.strandDY[idx] = dy * 30;
        this.strandKind[idx] = kind;
      }
    };

    const stampSoftLash = (x: number, y: number, a: number, dx: number, dy: number, radiusPx: number) => {
      const fcol = (this.cx + x * this.scale - this.ox) / cellW - 0.5;
      const frow = (this.cy + y * this.scale - this.oy) / subCellH - 0.5;
      const rad = Math.min(3, Math.ceil(radiusPx + 0.65));
      const cMin = Math.max(0, Math.floor(fcol - rad));
      const cMax = Math.min(cols - 1, Math.ceil(fcol + rad));
      const rMin = Math.max(0, Math.floor(frow - rad));
      const rMax = Math.min(subRows - 1, Math.ceil(frow + rad));
      const aspect = cellW / Math.max(1, subCellH);
      for (let r = rMin; r <= rMax; r++) {
        const dyPx = r - frow;
        for (let c = cMin; c <= cMax; c++) {
          const dxPx = (c - fcol) * aspect;
          const dist = Math.sqrt(dxPx * dxPx + dyPx * dyPx);
          const w = 1 - sstep(Math.max(0.05, radiusPx - 0.55), radiusPx + 0.72, dist);
          const val = a * w;
          if (val <= 0.04) continue;
          const idx = r * cols + c;
          if (val > this.strandCov[idx]) {
            this.strandCov[idx] = val;
            this.strandDX[idx] = dx * 30;
            this.strandDY[idx] = dy * 30;
            this.strandKind[idx] = 3;
          }
        }
      }
    };

    // 1. 3D branching scleral capillaries (whisper in human neutral, surge in rage, suppressed in love)
    const veinBase = fc.isHuman ? 0.06 : 0.22;
    const veinStrength = (veinBase + pose.profile.veinFlush * (fc.isHuman ? 0.62 : 0.72)) * clamp(fc.detail, 0.3, 1.6);
    if (pose.lid > 0.04 && veinStrength > 0.05) {
      for (const v of VEINS) {
        let prevX = 0;
        let prevY = 0;
        let hasPrev = false;
        for (const [lx, ly] of v.pts) {
          const z = Math.sqrt(Math.max(0.02, 1.2 * 1.2 - lx * lx - ly * ly));
          const wx = rAx[0] * lx + dAx[0] * ly + f[0] * z;
          const wy = rAx[1] * lx + dAx[1] * ly + f[1] * z + fc.irisYOff;
          if (hasPrev) {
            const dx = wx - prevX;
            const dy = wy - prevY;
            const steps = 6;
            for (let s = 0; s <= steps; s++) {
              const t = s / steps;
              const x = lerp(prevX, wx, t);
              const y = lerp(prevY, wy, t);
              const c = Math.round((this.cx + x * this.scale - this.ox) / cellW - 0.5);
              const r = Math.round((this.cy + y * this.scale - this.oy) / subCellH - 0.5);
              if (c >= 0 && r >= 0 && c < cols && r < subRows) {
                const idx = r * cols + c;
                this.veinCov[idx] += v.w * veinStrength * 0.42;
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

    const t = pose.time;

    if (!fc.isHuman) {
      // ENTITY: mantle angular LUT + papillae + radial cilia + trailing filaments
      for (let i = 0; i < MANTLE_LUT_N; i++) {
        this.mantleLut[i] = mantleOuterRadius((i / MANTLE_LUT_N) * TAU, pose, params);
      }
      for (let i = 0; i < PAPILLAE.length; i++) {
        const pa = PAPILLAE[i];
        const mr = this.sampleMantleR(pa.theta) * pa.u;
        this.papillaX[i] = Math.cos(pa.theta) * mr;
        this.papillaY[i] = Math.sin(pa.theta) * mr;
      }

      const flare = clamp(pose.profile.ciliaFlare, 0, 1.35);
      const inertX = clamp(-pose.velYaw * 0.04, -0.14, 0.14);
      const inertY = clamp(-pose.velPitch * 0.04, -0.12, 0.12);

      if (config.showFilaments && params.lashDensity > 0.05) {
        const stepSkip = params.lashDensity < 0.7 ? 2 : 1;
        for (let ciIdx = 0; ciIdx < CILIA.length; ciIdx += stepSkip) {
          const ci = CILIA[ciIdx];
          const mr = this.sampleMantleR(ci.theta);
          const ca = Math.cos(ci.theta);
          const sa = Math.sin(ci.theta);
          const rx = ca * mr * 0.97;
          const ry = sa * mr * 0.97;
          const L = ci.len * params.lashLength * (0.72 + flare * 0.68);
          if (L < 0.01) continue;
          const sway = Math.sin(t * (1.2 + flare * 1.4) + ci.theta * 7) * 0.14;
          const dirA = ci.theta + ci.bend * (1.0 - flare * 0.45) + sway;
          const ux = Math.cos(dirA);
          const uy = Math.sin(dirA);
          const steps = 12;
          let px = rx;
          let py = ry;
          for (let s = 1; s <= steps; s++) {
            const u = s / steps;
            const bend = u * u * ci.bend * 0.045;
            const x = rx + ux * L * u - sa * bend + inertX * u * 0.28;
            const y = ry + uy * L * u + ca * bend + inertY * u * 0.28;
            const a = ci.weight * (1 - u * 0.78);
            stampThin(x, y, a, x - px, y - py, 1);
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
          const L = fi.len * (0.45 + 0.55 * params.lashLength) * (0.85 + flare * 0.4 + pose.breath * 0.05);
          const steps = 28;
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
            stampThin(x, y, a, x - px, y - py, 2);
            px = x;
            py = y;
          }
        }
      }
    } else if (fc.rig && params.lashLength > 0.02 && params.lashDensity > 0.02) {
      // HUMAN: Sculpted curved eyelashes (Masculine natural crisp vs Feminine clustered sweeping fans)
      const rig = fc.rig;
      const lashes = fc.isFem ? LASHES_FEM : LASHES_MASC;
      const lenMul = params.lashLength;
      const dens = clamp(params.lashDensity, 0, 1.5);
      // When eyelids close (lid -> 0), upper lashes smoothly sweep downward-outward
      const openFactor = sstep(0.08, 0.56, pose.lid);
      const steps = this.subY === 2 ? 34 : 18;
      const pxPerWorld = this.scale / Math.max(1, subCellH);
      const worldThickBase = (fc.isFem ? 0.022 : 0.015) * (0.75 + 0.25 * dens);

      for (let i = 0; i < lashes.length; i++) {
        const la = lashes[i];
        if (dens < 0.92 && ((i * 7) % 10) / 10 > dens) continue;
        const s0 = la.t;
        const rx = la.upper
          ? evalCubic(rig.u0.x, rig.u1.x, rig.u2.x, rig.u3.x, s0)
          : evalCubic(rig.l0.x, rig.l1.x, rig.l2.x, rig.l3.x, s0);
        const ry = la.upper
          ? evalCubic(rig.u0.y, rig.u1.y, rig.u2.y, rig.u3.y, s0) - 0.016
          : evalCubic(rig.l0.y, rig.l1.y, rig.l2.y, rig.l3.y, s0) + 0.014;

        // Open: upper lashes fan from slightly inward-up to lush sweeping right-up.
        // Closed: upper lashes sweep softly downward-and-outward with delicate upturned curl!
        const baseDir = la.upper ? -Math.PI * 0.5 + la.angle : Math.PI * 0.5 - la.angle * 0.68;
        const closedDir = la.upper ? Math.PI * 0.5 - la.angle * 0.76 : baseDir;
        const ang = lerp(closedDir, baseDir, openFactor);
        const L = la.len * lenMul * (la.upper ? lerp(0.76, 1.0, openFactor) : lerp(0.28, 1.0, openFactor));
        if (L < 0.01) continue;

        const ux = Math.cos(ang);
        const uy = Math.sin(ang);
        // Sculpted outward-and-upward quadratic sweep
        const sweepX = la.upper ? lerp(-0.18, 0.58, la.t) : lerp(-0.08, 0.42, la.t);
        const sweepY = la.upper
          ? lerp(-0.28, -0.68, openFactor) * (fc.isFem ? 1.0 + la.curl * 0.5 : 0.42)
          : fc.isFem
            ? -0.22
            : 0.0;

        let px = rx;
        let py = ry;
        for (let s = 1; s <= steps; s++) {
          const u = s / steps;
          const curve = u * u * L * 0.62;
          const x = rx + ux * L * u + sweepX * curve;
          const y = ry + uy * L * u + sweepY * curve;
          // Continuous velvety wedge taper (thick seamless root -> razor-fine feathered tip)
          const widthTaper = Math.pow(1 - u, fc.isFem ? 1.38 : 1.55);
          const alphaTaper = Math.pow(1 - u * 0.88, 0.72);
          const alpha = clamp(la.cluster * alphaTaper * (la.upper ? 1.0 : 0.72), 0, 1);
          const radPx = Math.max(this.subY === 2 ? 0.36 : 0.48, worldThickBase * la.thick * widthTaper * pxPerWorld * (la.upper ? 1.0 : 0.62));
          stampSoftLash(x, y, alpha, x - px, y - py, radPx);
          px = x;
          py = y;
        }
      }
    }

    // 4. Subtle drifting ambient spores / floating dust
    if (config.showSpores) {
      const count = fc.isHuman ? 28 : SPORES.length;
      for (let i = 0; i < count; i++) {
        const sp = SPORES[i];
        const sx = sp.x + Math.sin(t * 0.28 + sp.phase) * 0.24 + sp.vx * Math.sin(t * 0.13);
        const sy = sp.y + Math.cos(t * 0.23 + sp.phase * 1.3) * 0.18 + sp.vy * Math.cos(t * 0.11);
        const c = Math.floor((this.cx + sx * this.scale - this.ox) / cellW);
        const r = Math.floor((this.cy + sy * this.scale - this.oy) / subCellH);
        if (c >= 0 && r >= 0 && c < cols && r < subRows) {
          const twinkle = 0.42 + 0.58 * Math.sin(t * 1.1 + sp.phase * 2.1);
          const scale = fc.isHuman ? 0.58 : 1.0;
          this.sporeCov[r * cols + c] = Math.max(this.sporeCov[r * cols + c], sp.size * twinkle * scale);
        }
      }
    }
  }

  /** Evaluates the shared 3D scene at a single world coordinate (x, y) into `out`. */
  private samplePoint(
    x: number,
    y: number,
    subIdx: number,
    ap: ApertureSlice,
    pose: EyePose,
    config: EyeConfig,
    fc: FrameCtx,
    out: SampleOut,
  ) {
    const prof = pose.profile;
    const { isHuman, isMasc, isFem, rig, params, iris, org, skin, f, rAx, dAx, edgeBand, refl, detail } = fc;
    const flush = prof.flushColor;
    const flushAmp = prof.flushAmp;
    const tapetum = prof.tapetumColor;
    const tapetumAmp = prof.tapetumAmp;
    const { yaw, pitch } = pose;

    let R = 0;
    let G = 0;
    let B = 0;
    let reg: CellRegion = CellRegion.Void;
    let lum = 0;
    let edgeMag = 0;
    let dirX = 1;
    let dirY = 0;
    let normX = 0;
    let normY = 0;
    let contrast = 0;
    let bgFactor = 0;
    let fgBoost = 1.0;
    let isBody = false;
    let alpha = 0;

    const mixC = (src: RGB, t: number) => {
      if (t <= 0.001) return;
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

    const inEye = ap.inRange && pose.lid > 0.025 && y > ap.upper && y < ap.lower;

    if (inEye) {
      // ===================================================== EXPOSED OCULAR GLOBE
      isBody = true;
      alpha = 1.0;
      const dUp = y - ap.upper;
      const dLow = ap.lower - y;
      const dEdge = Math.min(dUp, dLow);

      // Sclera sphere normal
      const nx = clamp(x / 1.18, -0.98, 0.98);
      const ny = clamp((y - fc.irisYOff) / 1.02, -0.98, 0.98);
      const nz = Math.sqrt(Math.max(0.08, 1 - nx * nx * 0.68 - ny * ny * 0.58));
      const diff = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);

      const scBase = isHuman ? skin.sclera : org.sclera;
      const scShad = isHuman ? skin.scleraShadow : org.scleraShadow;
      const veinCol = isHuman ? skin.vein : org.vein;

      if (isHuman) {
        // Luminous pearlescent human sclera with crisp anime-realistic cool upper-lid shadow
        let sh = (isFem ? 0.84 : 0.78) + 0.16 * diff;
        const upShadowDepth = isMasc ? 0.54 : 0.44;
        // Crisp curved lash-cast shadow (slightly sharper edge on anime-realistic eyes!)
        const castShadow = isFem
          ? (1 - sstep(0.055, 0.165, dUp)) * upShadowDepth + 0.24 * Math.exp(-dUp / 0.06)
          : (1 - sstep(0.04, 0.175, dUp)) * upShadowDepth + 0.26 * Math.exp(-dUp / 0.055);
        sh -= castShadow;
        sh -= 0.14 * Math.exp(-dLow / 0.085);
        sh -= 0.18 * sstep(0.68, 1.18, Math.abs(x));

        R = scBase[0];
        G = scBase[1];
        B = scBase[2];
        scaleC(clamp(sh, 0.36, 0.99));
        // Clean cool lavender/slate tint inside the upper-lid shadow (never muddy!)
        mixC(scShad, clamp(castShadow * 0.78 + (0.94 - sh) * 0.32, 0, 0.68));

        // Delicate moist rose tint purely tucked into far corners (NO inflamed redness in love!)
        const cornerInner = 1 - sstep(0.0, 0.16, ap.t);
        const cornerOuter = sstep(0.86, 1.0, ap.t);
        const cornerT = Math.max(cornerInner, cornerOuter);
        const redFactor = 0.14 + prof.veinFlush * 0.36;
        mixC(skin.caruncle, clamp(cornerT * redFactor, 0, 0.44));
        // Only apply scleral flush when emotion permits (0 in love!)
        if (prof.scleraFlush > 0.01) {
          mixC(flush, prof.scleraFlush * (0.18 + cornerT * 0.28));
        }
        // Subtle lower inner waterline warmth
        if (dLow < 0.036) {
          const wl = (1 - dLow / 0.036) * (isFem ? 0.42 : 0.34);
          mixC(skin.waterline, wl);
        }

        reg = CellRegion.Sclera;
        bgFactor = 0.34;
        fgBoost = 1.04;

        // Delicate softly tucked inner medial tear duct (caruncle) — seamless rose tint, NO hard bean outline
        if (rig && ap.t < 0.115) {
          const cxCar = rig.leftX + (rig.rightX - rig.leftX) * 0.024;
          const cyCar = rig.innerY + 0.006;
          const cd = h2((x - cxCar) / (isMasc ? 0.145 : 0.13), (y - cyCar) / (isMasc ? 0.072 : 0.078));
          if (cd < 1.15) {
            const car = 1 - sstep(0.12, 1.12, cd);
            mixC(skin.caruncle, car * (isFem ? 0.62 : 0.56));
            mixC(skin.shadow, car * 0.22);
            // Tiny subtle wet pearl pinpoint nestled right inside the medial apex
            const dot = gauss(h2(x - (cxCar + 0.018), y - (cyCar - 0.004)), 0.018) * refl * (isFem ? 0.72 : 0.48);
            mixC(C_WHITE, clamp(dot, 0, 0.72));
            if (car > 0.48) {
              reg = CellRegion.Caruncle;
              bgFactor = 0.34;
            }
          }
        }
      } else {
        // ENTITY sclera (preserved Gemini Carbon shading)
        let sh = 0.56 + 0.38 * diff;
        sh -= 0.58 * Math.exp(-dUp / 0.18);
        sh -= 0.28 * Math.exp(-dLow / 0.11);
        sh -= 0.36 * sstep(0.58, 1.16, Math.abs(x));
        sh += 0.06 * gauss(y - 0.18, 0.28);

        R = scBase[0];
        G = scBase[1];
        B = scBase[2];
        scaleC(clamp(sh, 0.14, 0.94));
        mixC(scShad, clamp((0.85 - sh) * 0.68, 0, 0.72));
        const cornerT = sstep(0.58, 1.12, Math.abs(x)) * (0.36 + prof.veinFlush * 0.35);
        mixC(org.sulcus, clamp(cornerT * 0.6, 0, 0.65));
        mixC(veinCol, clamp(cornerT * 0.35 + prof.veinFlush * 0.18, 0, 0.52));
        if (prof.scleraFlush > 0.005) {
          mixC(flush, prof.scleraFlush * (0.2 + cornerT * 0.3));
        }

        reg = CellRegion.Sclera;
        bgFactor = 0.24;
        fgBoost = 1.08;
      }

      lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);

      if (dEdge < edgeBand * 0.9) {
        edgeMag = 1 - dEdge / (edgeBand * 0.9);
        const slope = dUp < dLow ? ap.upperSlope : ap.lowerSlope;
        const nl = Math.hypot(slope, 1);
        normX = (dUp < dLow ? slope : -slope) / nl;
        normY = (dUp < dLow ? -1 : 1) / nl;
      }

      // Delicate branching 3D capillaries
      const vcov = this.veinCov[subIdx];
      const veinThresh = isHuman ? (prof.veinFlush > 0.5 ? 0.18 : 0.34) : 0.18;
      if (vcov > veinThresh && reg !== CellRegion.Caruncle) {
        const va = clamp((vcov - (veinThresh - 0.06)) * (isHuman ? 0.18 + prof.veinFlush * 0.72 : 0.28 + prof.veinFlush * 0.72), 0, 0.92);
        mixC(veinCol, va * (isHuman ? 0.46 : 0.58));
        if (prof.scleraFlush > 0.05) mixC(flush, prof.scleraFlush * va * 0.24);
        if (va > 0.30) {
          reg = CellRegion.Vein;
          dirX = this.veinDX[subIdx];
          dirY = this.veinDY[subIdx];
          contrast = va;
          lum = clamp(lum * 0.72 + 0.14, 0.18, 0.78);
          fgBoost = 1.12;
        }
      }

      // --------------------------------------------------- 3D RECESSED IRIS + PUPIL
      const yEye = y - fc.irisYOff;
      const fz = Math.max(0.24, f[2]);
      const z = (IRIS_D - f[0] * x - f[1] * yEye) / fz;
      const px = x - f[0] * IRIS_D;
      const py = yEye - f[1] * IRIS_D;
      const pz = z - f[2] * IRIS_D;
      const ia = px * rAx[0] + py * rAx[1] + pz * rAx[2];
      const ibRaw = px * dAx[0] + py * dAx[1] + pz * dAx[2];
      // Vertical slight oval elongation (especially expressive for Feminine anime-realistic iris!)
      const ib = ibRaw / fc.irisOval;
      const rr = h2(ia, ib);
      const rn = rr / fc.irisR;

      // Soft limbal contact shadow cast onto sclera
      if (rn >= 0.98 && rn < 1.16) {
        scaleC(1 - (isHuman ? 0.22 : 0.34) * gauss(rn - 1.03, 0.055));
      }

      if (rn < 1.045) {
        const sR = R;
        const sG = G;
        const sB = B;
        const iTheta = Math.atan2(ib, ia);
        const un = ia / fc.irisR;
        const vn = ib / fc.irisR;
        const pf = pupilField(un, vn, iTheta, pose.pupil, prof, pose.time, config.anatomy, params.pupilShape);

        if (isHuman) {
          // =========================================== HUMAN IRIS (MASCULINE vs FEMININE)
          const glowMul = params.irisGlow * clamp(0.65 + prof.irisCaustic * 0.45, 0.45, 1.55);
          // Crisp anime-realistic curved upper-lid shadow across top of iris
          const upperShade = isMasc
            ? 1 - sstep(0.06, 0.24, dUp)
            : 1 - sstep(0.08, 0.28, dUp);
          const lidSh = isMasc
            ? clamp(1 - upperShade * 0.56 - 0.14 * Math.exp(-dLow / 0.06), 0.32, 1.0)
            : clamp(1 - upperShade * 0.44 - 0.08 * Math.exp(-dLow / 0.06), 0.44, 1.0);

          if (pf < 1.0) {
            // Deep multi-layered velvet human pupil
            const pt = iris.pupilTint;
            R = pt[0] * (isFem ? 0.24 : 0.16);
            G = pt[1] * (isFem ? 0.24 : 0.16);
            B = pt[2] * (isFem ? 0.26 : 0.18);

            // Soft velvety chromatic inner edge glow (especially rich & glassy in Feminine!)
            const edgeRing = sstep(isFem ? 0.52 : 0.68, 0.98, pf);
            mixC(pt, edgeRing * (isFem ? 0.72 : 0.46) * lidSh);

            if (isFem) {
              // Subtle luminous lower-crescent reflection inside deep liquid pupil
              const innerGlow = gauss(pf - 0.62, 0.26) * clamp(vn + 0.22, 0, 1) * glowMul * 0.34 * lidSh;
              mixC(iris.base, clamp(innerGlow, 0, 0.55));
              mixC(iris.glow, clamp(innerGlow * 0.55, 0, 0.32));
            } else {
              // Masculine subtle crisp internal reflection shift
              const innerGlow = gauss(h2(un - 0.05, vn - 0.14), 0.34) * tapetumAmp * 0.38 * lidSh;
              mixC(iris.base, clamp(innerGlow, 0, 0.42));
            }

            if (pf > 0.88) {
              const rk = (pf - 0.88) / 0.12;
              mixC(iris.centre, rk * (isFem ? 0.35 : 0.42) * lidSh);
              reg = CellRegion.PupilRim;
              edgeMag = Math.max(edgeMag, rk * 0.72);
              normX = -Math.cos(iTheta);
              normY = -Math.sin(iTheta);
              lum = clamp(0.16 + rk * 0.3 * lidSh, 0.08, 0.52);
            } else {
              reg = CellRegion.Pupil;
              lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 0.42);
            }
            bgFactor = isFem ? 0.18 : 0.06;
            fgBoost = 1.12;
          } else {
            const dIn = pf - 1.0;
            const dOut = Math.max(0.001, 1.0 - rn);
            const tr = clamp(dIn / (dIn + dOut * 0.85), 0, 1);
            const ca = rr > 1e-5 ? ia / rr : 1;
            const sa = rr > 1e-5 ? ib / rr : 0;
            const rt = lerp(0.28, 1.0, tr);
            const tx = ca * rt;
            const ty = sa * rt;
            const [cryptA, fleckA] = sampleIrisLut(tx, ty);

            const wob = 0.028 * Math.sin(iTheta * 7 + tr * 4.5) + 0.015 * Math.sin(iTheta * 15 - tr * 6.2);
            const th = iTheta + wob * (1 - tr * 0.4);

            // Multi-octave silky radial fibres
            const f1 = Math.sin(th * (isFem ? 68 : 82) + 2.2 * Math.sin(iTheta * 11 + tr * 7.2));
            const f2 = Math.sin(th * (isFem ? 32 : 38) - 1.8 * Math.sin(iTheta * 7 - tr * 5.4));
            const f3 = Math.sin(th * 12 + 1.4 * Math.sin(iTheta * 4 + 0.8));
            const fibre = (f1 * 0.42 + f2 * 0.36 + f3 * 0.22) * clamp(detail, 0.35, 1.5);

            const pulse =
              prof.irisPulseAmp > 0.015
                ? Math.sin(pose.pulsePhase - tr * 13.0) * prof.irisPulseAmp * 0.45
                : 0;

            if (isFem) {
              // --- FEMININE JEWEL-LIKE ANIME-INSPIRED IRIS ---
              // Vertical gradient: twilight deep top -> rich vibrant mid -> luminous light bottom
              const vTop = sstep(0.18, -0.78, vn);
              const vBot = sstep(-0.18, 0.78, vn);
              R = iris.base[0];
              G = iris.base[1];
              B = iris.base[2];
              mixC(iris.deep, vTop * 0.78);
              mixC(iris.light, vBot * 0.56);
              // Radiant glowing hue-shifted lower crescent (signature premium anime eye depth!)
              const crescent = Math.pow(clamp(sa * 0.88 + 0.22, 0, 1), 1.65) * gauss(tr - 0.52, 0.34);
              mixC(iris.glow, clamp(crescent * 0.78 * glowMul, 0, 0.92));

              // Delicate faceted crystalline light-petals radiating through the jewel
              const petal = Math.pow(0.5 + 0.5 * Math.cos(iTheta * 10 + 0.45 + tr * 1.1), 2.4);
              mixC(iris.light, petal * 0.26 * (0.4 + 0.6 * vBot) * detail);

              // Silky radial striations
              if (fibre + pulse > 0) {
                mixC(iris.light, clamp((fibre + pulse) * (0.28 + 0.34 * vBot), 0, 0.68));
              } else {
                mixC(iris.deep, clamp(-(fibre + pulse) * (0.42 + 0.18 * vTop), 0, 0.65));
              }

              // Delicate luminous scalloped collarette lace woven softly around the pupil
              const colR = 0.26 + 0.045 * Math.sin(iTheta * 16 + 1.1 * Math.sin(iTheta * 5));
              const colBump = gauss(tr - colR, 0.068);
              mixC(iris.glow, colBump * (0.18 + 0.28 * vBot) * glowMul);
              mixC(iris.light, colBump * 0.14);
              mixC(iris.centre, (1 - sstep(0.0, colR, tr)) * 0.28);

              // Subtle luminous thin inner hairline right inside the lower limbal ring
              const innerRimGlow = gauss(rn - 0.83, 0.042) * clamp(sa * 0.92 + 0.15, 0, 1) * glowMul;
              mixC(iris.fleck, clamp(innerRimGlow * 0.58, 0, 0.72));

              // Subtle crystalline flecks & faint realistic crypt depth
              mixC(iris.crypt, cryptA * 0.34 * detail);
              mixC(iris.fleck, fleckA * 0.52 * (0.4 + 0.6 * vBot) * detail);

              // Crisp bright-saturated rim along the lower edge of the upper-lid shadow
              const shadowEdge = gauss(dUp - 0.19, 0.042) * 0.38;
              mixC(iris.light, shadowEdge);

              // Rich saturated deep-tinted limbal ring (soft outer feather)
              const lim = sstep(0.84, 0.99, rn + 0.01 * Math.sin(iTheta * 18));
              mixC(iris.limbus, lim * 0.90);

              // Subtle emotional chromatic tint woven cleanly into the jewel
              mixC(flush, flushAmp * (0.18 + 0.22 * crescent));

              scaleC(lidSh * (0.98 + 0.12 * vBot));

              contrast = Math.abs(fibre) * 0.52 + petal * 0.32;
              if (lim > 0.58) {
                reg = CellRegion.Limbus;
                if (rn > 0.935 && rn < 1.01) edgeMag = Math.max(edgeMag, lim);
                normX = ca;
                normY = sa;
                bgFactor = 0.32;
              } else if (fleckA > 0.52 && vBot > 0.2) {
                reg = CellRegion.Fleck;
                bgFactor = 0.38;
              } else if (colBump > 0.64) {
                reg = CellRegion.Collarette;
                bgFactor = 0.42;
              } else {
                reg = CellRegion.Iris;
                bgFactor = 0.44;
              }
              fgBoost = 1.24;
            } else {
              // --- MASCULINE PIERCING HUNTER-EYE IRIS ---
              const vTop = sstep(0.14, -0.76, vn);
              const vBot = sstep(-0.12, 0.78, vn);
              R = iris.centre[0];
              G = iris.centre[1];
              B = iris.centre[2];
              mixC(iris.base, sstep(0.08, 0.52, tr));
              mixC(iris.deep, vTop * 0.72 + sstep(0.68, 0.98, tr) * 0.52);

              // Sharp high-contrast fibrous needles
              if (fibre + pulse > 0) {
                mixC(iris.light, clamp((fibre + pulse) * (0.42 + 0.36 * tr), 0, 0.82));
              } else {
                mixC(iris.deep, clamp(-(fibre + pulse) * 0.68, 0, 0.80));
              }

              // Sharp thin collarette ring around pupil
              const colR = 0.34 + 0.036 * Math.sin(iTheta * 18);
              const colBump = gauss(tr - colR, 0.036);
              mixC(iris.light, colBump * 0.56);
              mixC(iris.deep, gauss(tr, 0.06) * 0.62);

              // Realistic crypt depth & crisp metallic specks
              mixC(iris.crypt, cryptA * 0.58 * detail);
              mixC(iris.fleck, fleckA * 0.62 * detail);

              // Focused piercing glowing lower-right / lower caustic crescent
              const causticDir = clamp(ca * 0.46 + sa * 0.88, 0, 1);
              const caustic = Math.pow(causticDir, 2.0) * gauss(tr - 0.52, 0.32) * glowMul;
              mixC(iris.glow, clamp(caustic * 0.72, 0, 0.88));
              mixC(iris.fleck, clamp(caustic * 0.34 * vBot, 0, 0.52));

              // Emotional tint (intense in rage/hunt, warm in love)
              mixC(flush, flushAmp * (0.24 + 0.22 * Math.max(0, fibre) + 0.24 * Math.max(0, pulse)));

              // Bold crisp dark limbal ring (iconic piercing hunter contrast!)
              const lim = sstep(0.80, 0.985, rn + 0.012 * Math.sin(iTheta * 16));
              mixC(iris.limbus, lim * 0.95);

              scaleC(lidSh * (0.96 + 0.14 * clamp(-(ca + sa) * 0.45, -1, 1)));

              contrast = Math.abs(fibre) * 0.68 + Math.max(0, pulse) * 0.25;
              if (lim > 0.54) {
                reg = CellRegion.Limbus;
                if (rn > 0.93 && rn < 1.01) edgeMag = Math.max(edgeMag, lim);
                normX = ca;
                normY = sa;
                bgFactor = 0.28;
              } else if (cryptA > 0.48) {
                reg = CellRegion.Crypt;
                bgFactor = 0.20;
              } else if (fleckA > 0.5) {
                reg = CellRegion.Fleck;
                bgFactor = 0.36;
              } else if (colBump > 0.64) {
                reg = CellRegion.Collarette;
                bgFactor = 0.38;
              } else {
                reg = CellRegion.Iris;
                bgFactor = 0.40;
              }
              fgBoost = 1.26;
            }

            dirX = rAx[0] * ia + dAx[0] * ib;
            dirY = rAx[1] * ia + dAx[1] * ib;
            lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);
          }

          // ---------------- HUMAN MULTI-LAYERED ANIME-REALISTIC CATCHLIGHTS (on iris/cornea)
          const moist = clamp((0.82 + pose.moisture * 0.26) * refl, 0, 2.2);
          const spark = prof.sparkle;
          const isWarm = spark > 0.25 && prof.tearAmount < 0.2;
          const hiCol = isWarm ? C_WARM_WHITE : C_WHITE;

          // 1. Primary upper-left highlight (tilted luminous teardrop for Fem, tilted curved window for Masc)
          let hi = 0;
          if (isFem) {
            // Softly tilted luminous anime ovoid-teardrop at ~10:30
            const hx = (un + 0.42) * 0.82 + (vn + 0.34) * 0.57;
            const hy = -(un + 0.42) * 0.57 + (vn + 0.34) * 0.82;
            const hd1 = h2(hx / 0.22, hy / 0.145);
            const mainDot = (1 - sstep(0.56, 1.08, hd1)) * 1.12;
            const mainHalo = Math.exp(-hd1 * hd1 * 0.28) * 0.18;

            // 2. Secondary crisp bright jewel pinpoint at lower-right (~4:30)
            const hd2 = h2((un - 0.42) / 0.098, (vn - 0.34) / 0.088);
            const secDot = (1 - sstep(0.50, 1.05, hd2)) * 0.94;
            const secHalo = Math.exp(-hd2 * hd2 * 0.45) * 0.14;

            // 3. Tertiary delicate sparkle dot at upper-right (~2:00)
            const hd3 = h2((un - 0.50) / 0.062, (vn + 0.20) / 0.062);
            const triDot = (1 - sstep(0.42, 1.02, hd3)) * (0.68 + spark * 0.45);

            // 4. Tiny companion micro-sparkle near primary highlight (Shinkai/KyoAni glint)
            const hd4 = h2((un + 0.20) / 0.052, (vn + 0.52) / 0.052);
            const microDot = (1 - sstep(0.42, 1.02, hd4)) * (0.56 + spark * 0.48);

            // 5. Delicate curved sky-reflection glaze across upper shadowed iris
            const skyArc = Math.exp(-Math.pow((vn + 0.54 - un * un * 0.24) / 0.095, 2)) * (1 - sstep(0.14, 0.58, Math.abs(un - 0.02))) * 0.18;

            // 6. Extra warm tiny bottom-left sparkle in affection/love
            const loveDot = spark > 0.15 ? (1 - sstep(0.35, 1.0, h2(un + 0.34, vn - 0.42) / 0.058)) * spark * 0.65 : 0;

            hi = (mainDot + mainHalo + secDot + secHalo + triDot + microDot + skyArc + loveDot) * moist;
          } else {
            // MASCULINE: sleek tilted softly-rounded curved window highlight + crisp lower pinpoint
            const du = un + 0.41;
            const dv = vn + 0.26;
            const rx = du * 0.80 + dv * 0.60;
            const ry = -du * 0.60 + dv * 0.80 + rx * rx * 0.45; // subtle corneal curve!
            const sq = Math.pow(Math.pow(Math.abs(rx) / 0.155, 2.8) + Math.pow(Math.abs(ry) / 0.105, 2.8), 1 / 2.8);
            const mainWin = (1 - sstep(0.58, 1.08, sq)) * 1.08;
            const mainHalo = Math.exp(-sq * sq * 0.32) * 0.16;

            const hd2 = h2(un - 0.38, vn - 0.30) / 0.068;
            const secPin = (1 - sstep(0.42, 1.02, hd2)) * (0.86 + spark * 0.35);
            const upperSheen = Math.exp(-Math.pow((vn + 0.48 - un * un * 0.22) / 0.085, 2)) * (1 - sstep(0.10, 0.48, Math.abs(un))) * 0.14;
            hi = (mainWin + mainHalo + secPin + upperSheen) * moist;
          }

          if (hi > 0.005) {
            mixC(hiCol, clamp(hi, 0, 0.99));
            if (hi > 0.42) {
              reg = CellRegion.Catchlight;
              lum = clamp(0.48 + hi * 0.55, 0, 1);
              bgFactor = 0.28;
              fgBoost = 1.2;
            }
          }
        } else {
          // =========================================== ENTITY BIOLOGICAL IRIS (preserved!)
          const lidSh = clamp(1 - 0.56 * Math.exp(-dUp / 0.18) - 0.16 * Math.exp(-dLow / 0.08), 0.22, 1);
          if (pf < 1.0) {
            R = C_PUPIL[0];
            G = C_PUPIL[1];
            B = C_PUPIL[2];
            const tdx = un - (0.06 - yaw * 0.25);
            const tdy = vn - (0.14 - pitch * 0.25);
            const tap = gauss(h2(tdx, tdy), 0.36) * tapetumAmp * lidSh;
            const tapRim = gauss(pf - 0.82, 0.16) * tapetumAmp * 0.42 * lidSh;
            mixC(tapetum, clamp((tap + tapRim) * 0.62, 0, 0.72));
            if (pf > 0.86) {
              const rk = (pf - 0.86) / 0.14;
              mixC(C_RUFF, rk * 0.55);
              mixC(iris.centre, rk * 0.22 * lidSh);
              reg = CellRegion.PupilRim;
              edgeMag = Math.max(edgeMag, rk * 0.78);
              normX = -Math.cos(iTheta);
              normY = -Math.sin(iTheta);
              lum = clamp(0.14 + rk * 0.34 * lidSh, 0.08, 0.56);
            } else {
              reg = CellRegion.Pupil;
              lum = clamp((tap + tapRim) * 0.58, 0, 0.45);
            }
            bgFactor = 0.0;
            fgBoost = 1.15;
          } else {
            const dIn = pf - 1.0;
            const dOut = Math.max(0.001, 1.0 - rn);
            const tr = clamp(dIn / (dIn + dOut * 0.85), 0, 1);
            const ca = rr > 1e-5 ? ia / rr : 1;
            const sa = rr > 1e-5 ? ib / rr : 0;
            const rt = lerp(0.28, 1.0, tr);
            const [cryptA, fleckA] = sampleIrisLut(ca * rt, sa * rt);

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
            const fibre = (f1 * 0.36 + f2 * 0.4 + f3 * 0.24) * clamp(detail, 0.35, 1.5);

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
              0.38 +
              0.048 * Math.sin(iTheta * 19 + 1.7 * Math.sin(iTheta * 6)) +
              0.02 * Math.sin(iTheta * 43);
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
            mixC(iris.deep, clamp(furrow, 0, 1) * 0.48 * detail);

            mixC(iris.crypt, cryptA * 0.92 * detail);
            mixC(iris.fleck, fleckA * 0.9 * detail);
            mixC(flush, flushAmp * (0.28 + 0.24 * Math.max(0, fibre) + 0.22 * Math.max(0, pulse)));

            const causticDir = clamp(ca * 0.65 + sa * 0.76, 0, 1);
            const caustic = Math.pow(causticDir, 2.2) * gauss(tr - 0.54, 0.34) * prof.irisCaustic * params.irisGlow * 0.56;
            if (caustic > 0.01) {
              R += (iris.fleck[0] * 0.72 + flush[0] * 0.28) * caustic;
              G += (iris.fleck[1] * 0.72 + flush[1] * 0.28) * caustic;
              B += (iris.fleck[2] * 0.72 + flush[2] * 0.28) * caustic;
            }

            const lim = sstep(0.84, 0.995, rn + 0.018 * Math.sin(iTheta * 15 + 2.0));
            mixC(iris.limbus, lim * 0.92);

            const bowl = 0.98 + 0.2 * clamp(-(ca + sa) * 0.65, -1, 1);
            scaleC(bowl * lidSh);

            const radA = ia * Math.cos(twist) - ib * Math.sin(twist);
            const radB = ia * Math.sin(twist) + ib * Math.cos(twist);
            dirX = rAx[0] * radA + dAx[0] * radB;
            dirY = rAx[1] * radA + dAx[1] * radB;
            contrast = Math.abs(fibre) * 0.68 + Math.max(0, pulse) * 0.32;
            lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);

            if (lim > 0.58) {
              reg = CellRegion.Limbus;
              if (rn > 0.935 && rn < 1.01) edgeMag = Math.max(edgeMag, lim);
              normX = ca;
              normY = sa;
              bgFactor = 0.22;
            } else if (cryptA > 0.46) {
              reg = CellRegion.Crypt;
              bgFactor = 0.14;
            } else if (fleckA > 0.48) {
              reg = CellRegion.Fleck;
              lum = clamp(lum + 0.24, 0, 1);
              bgFactor = 0.28;
            } else if (colBump > 0.66) {
              reg = CellRegion.Collarette;
              lum = clamp(lum + 0.14, 0, 1);
              bgFactor = 0.32;
            } else {
              reg = CellRegion.Iris;
              bgFactor = 0.34;
            }
            fgBoost = 1.28;
          }
        }

        // Soft anti-aliased limbal blend into sclera
        if (rn > 0.985) {
          const edge = 1 - sstep(0.985, 1.045, rn);
          R = lerp(sR, R, edge);
          G = lerp(sG, G, edge);
          B = lerp(sB, B, edge);
          if (edge < 0.42) {
            reg = CellRegion.Limbus;
            bgFactor = 0.24;
          }
        }
      }

      // --------------------------------------------------- ENTITY CORNEAL CATCHLIGHTS
      if (!isHuman) {
        const ccx = f[0] * 0.46;
        const ccy = f[1] * 0.46;
        const Rc = 0.64;
        const cdx = x - ccx;
        const cdy = y - ccy;
        const cd = h2(cdx, cdy);
        if (cd < Rc) {
          const cz = Math.sqrt(Rc * Rc - cd * cd);
          const w = 1 - sstep(0.76, 0.98, cd / Rc);
          const Nx = cdx / Rc;
          const Ny = cdy / Rc;
          const Nz = cz / Rc;
          const moist = (0.78 + pose.moisture * 0.3) * refl;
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
          if (pin > 0.08) mixC(C_FILL, clamp(pin * 0.72, 0, 0.68));
          const hi = (core + halo + win + pin * 0.72) * moist;
          if (hi > 0.05) {
            mixC(prof.sparkle > 0.3 ? C_WARM_WHITE : C_WHITE, clamp(hi, 0, 0.98));
            if (hi > 0.32) {
              reg = CellRegion.Catchlight;
              lum = clamp(0.38 + hi * 0.7, 0, 1);
              bgFactor = 0.14;
              fgBoost = 1.18;
            }
          }
        }
      }

      // --------------------------------------------------- WET TEAR MENISCUS & POOLING
      const pool = pose.tears.pool;
      const poolBand = 0.045 + pool * 0.068;
      if (reg !== CellRegion.Catchlight && dLow < poolBand) {
        // Regular hairline wet meniscus
        let tear = gauss(dLow - 0.012, 0.011) * (0.22 + 0.78 * gauss(x + 0.04, 0.76)) * pose.moisture * refl;
        // Swelling shimmering tear pool in sadness (brimming thickest around medial-center t=0.33)
        if (pool > 0.05) {
          const swell = (gauss(ap.t - 0.34, 0.18) * 1.15 + gauss(ap.t - 0.62, 0.16) * 0.68) * pool;
          const shimmer = 0.78 + 0.22 * Math.sin(pose.time * 3.8 + x * 18);
          const poolFill = (1 - sstep(0.0, 0.025 + swell * 0.055, dLow)) * swell * shimmer;
          tear = Math.max(tear, poolFill * 1.35);
          // Crisp glistening top specular line on the brimming meniscus
          const crest = gauss(dLow - (0.018 + swell * 0.042), 0.01) * swell * shimmer * 1.4;
          tear = Math.max(tear, crest);
          mixC(C_FILL, clamp(poolFill * 0.38, 0, 0.45));
        }
        if (tear > 0.36) {
          mixC(C_WHITE, clamp((tear - 0.28) * 0.88, 0, 0.88));
          reg = CellRegion.Meniscus;
          lum = clamp(tear * 0.68, 0.26, 0.94);
          bgFactor = 0.24;
        }
      }

      // Subtle dark crisp inner edge right along upper human lash line so lid overlaps cleanly
      if (isHuman && dUp < 0.022 && reg !== CellRegion.Catchlight) {
        const rim = 1 - dUp / 0.022;
        mixC(skin.lash, rim * 0.65);
      }
    } else if (isHuman && rig) {
      // ===================================================== HUMAN ORBITAL SKIN, LIDS, LASHES & BROW
      const showBrow = params.browVisible;
      // Generous wide painterly vignette embracing strictly the eye, lids, tears & optional brow (NO face/nose!)
      const browTop = showBrow ? Math.min(rig.brow.y0, rig.brow.y1, rig.brow.y2, rig.brow.y3) - rig.brow.baseThick : (isMasc ? -0.55 : -0.76);
      const envTop = browTop - 0.34;
      const envBot = isFem ? 0.92 : 0.78;
      const envCy = (envTop + envBot) * 0.5;
      const envRx = (rig.rightX - rig.leftX) * 0.90;
      const envRy = (envBot - envTop) * 0.52;
      const ex = (x - 0.05) / envRx;
      const ey = (y - envCy) / envRy;
      const eDist = h2(ex, ey);
      const skinAlpha = 1 - sstep(0.46, 1.0, eDist);

      if (skinAlpha > 0.008) {
        isBody = true;
        alpha = skinAlpha;

        // Soft 3D orbital dome shading (smooth luminous upper-left studio key)
        const snx = clamp(ex * 0.62, -0.88, 0.88);
        const sny = clamp(ey * 0.68, -0.88, 0.88);
        const snz = Math.sqrt(Math.max(0.14, 1 - snx * snx - sny * sny));
        const key = Math.max(0, snx * LIGHT[0] + sny * LIGHT[1] + snz * LIGHT[2]);

        let sh = 0.60 + 0.38 * key;
        const inApX = ap.inRange;
        const dUp = ap.upper - y;   // >0 above upper lid
        const dLow = y - ap.lower;  // >0 below lower lid

        let creaseLine = 0;
        let hoodShadow = 0;
        let blushAmt = 0;

        // Smooth continuous horizontal span envelope (no abrupt jumps at leftX/rightX!)
        const spanEnv = inApX ? Math.pow(Math.max(0, Math.sin(Math.PI * clamp(ap.t, 0, 1))), 0.68) : 0;

        if (spanEnv > 0.004) {
          const dCrease = y - ap.upperCrease; // <0 above crease, >0 on pretarsal mobile lid
          const creaseWidth = isMasc ? 0.018 : 0.014;
          const lidOpen = 0.28 + 0.72 * pose.lid;
          creaseLine = gauss(dCrease, creaseWidth) * spanEnv * lidOpen;

          if (dUp >= 0) {
            const lidBand = Math.max(0.05, ap.upper - ap.upperCrease);
            if (dCrease >= 0) {
              // Smooth convex pillow highlight along mobile pretarsal eyelid (softens gently when closed)
              const p = clamp(dCrease / lidBand, 0, 1);
              sh += spanEnv * pose.lid * (0.14 * Math.sin(Math.PI * p) - 0.16 * p * p);
            } else {
              // Seamless Gaussian upper brow-hood overhang shading (NO hard cutoff!)
              const above = -dCrease;
              hoodShadow = gauss(above - 0.04, isMasc ? 0.14 : 0.12) * spanEnv * rig.hoodDepth * (isMasc ? 0.34 : 0.16) * lidOpen;
              sh -= hoodShadow;
              // Soft brow-bone ridge highlight smoothly fading upward
              sh += gauss(above - (isMasc ? 0.22 : 0.26), 0.18) * spanEnv * (isMasc ? 0.14 : 0.10) * lidOpen;
            }
          }

          // Subtle delicate lower-lid cushion (aegyo-sal) + soft shadow arc (pure Gaussian, no cutoff)
          if (dLow > 0) {
            const cushionCenter = Math.max(0.05, (ap.lowerCrease - ap.lower) * 0.45);
            const cushion = gauss(dLow - cushionCenter, 0.065) * spanEnv * (isFem ? 0.14 : 0.07);
            const aegyoShade = gauss(y - ap.lowerCrease, 0.028) * spanEnv * (isFem ? 0.16 : 0.09);
            sh += cushion - aegyoShade;
          }

          // Whisper-soft painterly eyelid blush fading smoothly to 0 at corners via spanEnv
          if (dUp > -0.02) {
            blushAmt = gauss(dUp - 0.06, 0.11) * sstep(0.22, 0.88, ap.t) * spanEnv * (isFem ? 0.32 : 0.10);
          }
          if (dLow > 0) {
            blushAmt = Math.max(blushAmt, gauss(dLow - 0.035, 0.065) * (0.3 + 0.7 * sstep(0.45, 0.92, ap.t)) * spanEnv * (isFem ? 0.18 : 0.06));
          }
          // Subtle inner/outer orbital shadow along lash margin
          sh -= gauss(dUp - 0.012, 0.042) * spanEnv * (0.12 + 0.08 * pose.lid);
          sh -= gauss(dLow - 0.012, 0.034) * spanEnv * 0.09;
        }

        // Smooth closed-lid corneal bulge (shows serene REM movement beneath the closed lid!)
        if (pose.lid < 0.45 && y < ap.lower + 0.04) {
          const bulge = gauss(h2((x - f[0] * 0.44) / 0.56, (y - (ap.upper - 0.22) - f[1] * 0.24) / 0.34), 1);
          const closedShade = gauss(y - (ap.upper - 0.02), 0.12) * spanEnv * 0.08;
          sh += (1 - pose.lid / 0.45) * (bulge * 0.16 - closedShade);
        }

        // Subtle outer-corner lateral taper shadow
        const dxOut = x - rig.rightX;
        if (dxOut > -0.06 && dxOut < 0.30) {
          const wt = sstep(-0.06, 0.04, dxOut) * (1 - sstep(0.06, 0.30, dxOut));
          const dyOut = y - (rig.outerY - Math.max(0, dxOut) * 0.12);
          const tailShade = gauss(dyOut, 0.07) * wt * (isFem ? 0.24 : 0.14);
          blushAmt = Math.max(blushAmt, tailShade);
          sh -= tailShade * 0.45;
        }

        // Fast ultra-fine skin grain
        const grain = (vnoise(x * 9.0 + 11.3, y * 9.0 + 5.7) - 0.5) * 0.028 * detail;
        sh = clamp(sh + grain, 0.22, 1.16);

        // Map to sculpted skin ramp
        if (sh < 0.45) {
          R = skin.deep[0]; G = skin.deep[1]; B = skin.deep[2];
          mixC(skin.shadow, sh / 0.45);
        } else if (sh < 0.78) {
          R = skin.shadow[0]; G = skin.shadow[1]; B = skin.shadow[2];
          mixC(skin.base, (sh - 0.45) / 0.33);
        } else {
          R = skin.base[0]; G = skin.base[1]; B = skin.base[2];
          mixC(skin.light, clamp((sh - 0.78) / 0.28, 0, 1));
          if (sh > 1.0) mixC(skin.highlight, clamp((sh - 1.0) * 3.0, 0, 0.65));
        }

        mixC(skin.blush, clamp(blushAmt, 0, 0.42));
        mixC(skin.crease, clamp(creaseLine * (isMasc ? 0.78 : 0.68), 0, 0.85));
        mixC(skin.shadow, clamp(hoodShadow * 0.65, 0, 0.55));
        // Subtle warm blush in love (soft healthy cheek-lid warmth, NOT on sclera!)
        if (prof.sparkle > 0.2 && prof.tearAmount < 0.1) {
          mixC(skin.blush, prof.sparkle * 0.16 * (1 - sstep(0.1, 0.7, h2(x * 0.6, (y - 0.22) * 1.1))));
        }

        // Crisp dark eyeliner / upper & lower lash-line margin
        let isLiner = false;
        let linerCov = 0;
        let linerDX = 1;
        let linerDY = 0;

        if (inApX) {
          // Upper lash line: bold crisp straight-confident hunter line for Masc;
          // luscious velvety tapered eyeliner thickening across the outer two-thirds for Fem!
          const uT = clamp(ap.t, 0, 1);
          const lidThin = lerp(0.66, 1.0, pose.lid);
          const uThick = (isMasc
            ? lerp(0.026, 0.056, sstep(0.02, 0.38, uT)) * (1 - 0.22 * sstep(0.84, 1.0, uT))
            : lerp(0.020, 0.072, sstep(0.04, 0.56, uT)) * (0.94 + 0.22 * sstep(0.68, 0.90, uT)) * (1 - 0.22 * sstep(0.90, 1.0, uT))) * lidThin;
          if (dUp >= -0.012 && dUp < uThick * 1.45) {
            const lc = 1 - sstep(uThick * 0.48, uThick * 1.25, Math.abs(dUp - uThick * 0.36));
            if (lc > 0.05) {
              linerCov = Math.max(linerCov, lc * (0.88 + 0.12 * sstep(0.12, 0.65, uT)));
              linerDX = 1;
              linerDY = ap.upperSlope;
            }
          }
          // Subtle delicate lower lash line (stronger near outer 2/3, soft feather medially)
          const lThick = isMasc ? 0.018 : 0.022;
          const lVis = isMasc ? 0.52 * sstep(0.16, 0.78, uT) : 0.68 * sstep(0.18, 0.84, uT);
          if (dLow >= -0.008 && dLow < lThick * 1.65 && lVis > 0.05 && pose.lid > 0.08) {
            const lc = (1 - sstep(lThick * 0.32, lThick * 1.38, dLow)) * lVis;
            if (lc > linerCov) {
              linerCov = lc;
              linerDX = 1;
              linerDY = ap.lowerSlope;
            }
          }
          // Crisp delicate inner medial tear-duct contour
          if (uT < 0.09 && Math.min(Math.abs(dUp), Math.abs(dLow)) < 0.024) {
            linerCov = Math.max(linerCov, 0.68 * (1 - uT / 0.09));
          }
        }

        // Sleek outer-corner eyeliner wing extending gracefully past lateral canthus!
        const dxW = x - rig.rightX;
        if (dxW >= -0.04 && dxW < (isFem ? 0.30 : 0.15)) {
          const lidThin = lerp(0.66, 1.0, pose.lid);
          const wLen = isFem ? 0.27 : 0.13;
          const wt = clamp((dxW + 0.04) / (wLen + 0.04), 0, 1);
          const wingStartThick = (isFem ? 0.062 : 0.036) * lidThin;
          const wingY = rig.u3.y - wingStartThick * 0.32 * (1 - wt) - (isFem ? wt * 0.065 + wt * wt * 0.105 : wt * 0.022);
          const wingThick = wingStartThick * Math.pow(1 - wt, 1.25);
          const wy = Math.abs(y - wingY);
          if (wy < wingThick * 1.35) {
            const wc = (1 - sstep(wingThick * 0.28, wingThick * 1.28, wy)) * (1 - wt * 0.18);
            if (wc > linerCov) {
              linerCov = wc;
              linerDX = 1;
              linerDY = isFem ? -0.58 : -0.18;
            }
          }
        }

        if (linerCov > 0.06) {
          mixC(skin.lash, clamp(linerCov * 0.96, 0, 0.98));
          if (linerCov > 0.36) isLiner = true;
        }

        // Velvety anime-realistic eyebrow shading (steep diagonal micro-feathering — NO zebra stripes!)
        let browCov = 0;
        let browDX = 1;
        let browDY = 0;
        if (showBrow) {
          const br = browCoverageAt(x, y, rig);
          if (br.cov > 0.03) {
            // Subtle steep diagonal hair grain + gentle vertical core density gradient
            const diag = x * 0.88 + y * 0.48;
            const fine = vnoise(diag * 34 + br.t * 4, y * 14);
            const hair = 0.86 + 0.14 * fine;
            // Slightly softer & airier right at medial head (t < 0.22), richer across mid-body & tail
            const headFeather = lerp(0.58, 1.0, sstep(0.02, 0.24, br.t));
            browCov = clamp(br.cov * hair * headFeather * (isMasc ? 0.92 : 0.80), 0, 0.95);
            browDX = br.dirX;
            browDY = br.dirY;
            mixC(skin.brow, browCov);
          }
        }

        // Rasterized individual curved eyelashes on top of skin
        const scov = this.strandKind[subIdx] === 3 ? this.strandCov[subIdx] : 0;
        if (scov > 0.08) {
          mixC(skin.lash, clamp(scov * 0.92, 0, 0.96));
        }

        // Smooth edge vignette fade into background void
        const edgeFade = Math.pow(skinAlpha, 0.92);
        scaleC(edgeFade);

        lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);
        if (isLiner || scov > 0.34) {
          reg = CellRegion.Lash;
          dirX = scov > 0.34 ? this.strandDX[subIdx] : linerDX;
          dirY = scov > 0.34 ? this.strandDY[subIdx] : linerDY;
          contrast = Math.max(linerCov, scov);
          bgFactor = 0.42 * edgeFade;
          fgBoost = 1.1;
        } else if (browCov > 0.30) {
          reg = CellRegion.Brow;
          dirX = browDX;
          dirY = browDY;
          contrast = browCov;
          bgFactor = 0.38 * edgeFade;
          fgBoost = 1.05;
        } else if (creaseLine > 0.46) {
          reg = CellRegion.Sulcus;
          dirX = 1;
          dirY = ap.upperSlope;
          bgFactor = 0.28 * edgeFade;
        } else {
          reg = CellRegion.Skin;
          bgFactor = 0.28 * edgeFade;
          fgBoost = 1.04;
        }
      } else {
        // Outside human skin halo — faint lashes (if very long) or ambient dust
        const sp = this.sporeCov[subIdx];
        if (sp > 0.16) {
          const sv = 0.42 + sp * 0.58;
          R = lerp(iris.light[0], 210, 0.45) * sv * 0.62;
          G = lerp(iris.light[1], 210, 0.45) * sv * 0.62;
          B = lerp(iris.light[2], 220, 0.45) * sv * 0.62;
          reg = CellRegion.Spore;
          lum = sp * 0.56;
          alpha = sp * 0.48;
        }
      }
    } else {
      // ===================================================== ENTITY MANTLE + VOID (preserved!)
      const rad = h2(x, y);
      const theta = Math.atan2(y, x);
      const outerR = rad < 2.35 ? this.sampleMantleR(theta) : 1.0;
      const uBody = rad / outerR;

      if (uBody > 1.015) {
        const scov = this.strandCov[subIdx];
        if (scov > 0.1) {
          const isCilium = this.strandKind[subIdx] === 1;
          const a = clamp(scov, 0, 1);
          const fade = clamp(1 - (uBody - 1.0) * 1.15, 0.22, 1);
          R = org.cilia[0];
          G = org.cilia[1];
          B = org.cilia[2];
          mixC(org.ridge, 0.26);
          mixC(flush, flushAmp * (isCilium ? 0.42 : 0.3));
          const vis = (0.48 + 0.78 * a) * fade * (isCilium ? 1.02 : 0.92);
          scaleC(vis);
          reg = isCilium ? CellRegion.Cilia : CellRegion.Filament;
          lum = clamp(a * fade * (isCilium ? 0.78 : 0.62), 0.12, 0.92);
          dirX = this.strandDX[subIdx];
          dirY = this.strandDY[subIdx];
          bgFactor = 0;
          fgBoost = 1.05;
          alpha = clamp(a * fade, 0, 1);
        } else {
          const sp = this.sporeCov[subIdx];
          if (sp > 0.16) {
            const sv = 0.42 + sp * 0.58;
            R = lerp(org.cilia[0], flush[0], flushAmp * 0.35 + 0.12) * sv * 0.72;
            G = lerp(org.cilia[1], flush[1], flushAmp * 0.35 + 0.12) * sv * 0.72;
            B = lerp(org.cilia[2], flush[2], flushAmp * 0.35 + 0.12) * sv * 0.72;
            reg = CellRegion.Spore;
            lum = sp * 0.62;
            alpha = sp * 0.58;
          }
        }
      } else {
        const inApX = ap.inRange;
        const isUpperHood = inApX && y <= ap.upper && y >= ap.upperCrease;
        const isLowerHood = inApX && y >= ap.lower && y <= ap.lowerCrease;
        const ca = Math.cos(theta);
        const sa = Math.sin(theta);

        const edgeAlpha = 1 - sstep(0.93, 1.025, uBody);
        if (edgeAlpha > 0.01) {
          isBody = true;
          alpha = edgeAlpha;
          const dUp = ap.upper - y;
          const dLow = y - ap.lower;
          const tension = clamp(prof.hoodTension * params.hoodDepth, 0, 1.4);

          const dome = clamp(uBody, 0, 1);
          let nx = ca * dome * 0.88;
          let ny = sa * dome * 0.88;
          let nz = Math.sqrt(Math.max(0.08, 1 - nx * nx - ny * ny));

          const pleatCount = 30;
          const pleatWarp = fbm2(x * 2.6 + 5.1, y * 2.6 + 11.3) * 1.4;
          const pleat = Math.sin(theta * pleatCount + pleatWarp);
          const pleat2 = Math.sin(theta * 15 - pleatWarp * 0.7 + 1.4);
          const pleatMask = sstep(0.42, 0.74, uBody) * (1 - sstep(0.88, 1.0, uBody));
          const pleatAmp = (0.14 + tension * 0.24) * pleatMask * clamp(detail, 0.4, 1.5);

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
          nx /= nl; ny /= nl; nz /= nl;

          const key = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
          const rim = Math.pow(Math.max(0, 1 - nz), 1.8) * (0.38 + 0.62 * Math.max(0, nx * RIM[0] + ny * RIM[1] + nz * RIM[2]));
          const specDotM = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]);
          const s2 = specDotM * specDotM;
          const s4 = s2 * s2;
          const s8 = s4 * s4;
          const spec = s8 * s4 * (0.24 + pose.moisture * 0.14) * refl;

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
          sh += (fbm2(x * 4.2 + 19.3, y * 4.2 + 7.7) - 0.5) * 0.14 * detail;

          sh = clamp(sh, 0.0, 1.25);
          if (sh < 0.42) {
            R = org.deep[0]; G = org.deep[1]; B = org.deep[2];
            mixC(org.shadow, sh / 0.42);
          } else if (sh < 0.78) {
            R = org.shadow[0]; G = org.shadow[1]; B = org.shadow[2];
            mixC(org.base, (sh - 0.42) / 0.36);
          } else {
            R = org.base[0]; G = org.base[1]; B = org.base[2];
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
              if (pd < 1.2) papHit = Math.max(papHit, (1 - sstep(0.2, 1.15, pd)) * PAPILLAE[k].bright);
            }
          }
          if (papHit > 0.08) {
            mixC(org.ridge, papHit * 0.62);
            mixC(flush, papHit * flushAmp * 0.42);
            sh += papHit * 0.25;
          }
          if (spec > 0.05) mixC(org.ridge, clamp(spec * (0.65 + outerCrest * 0.6 + hoodMask * 0.45), 0, 0.92));
          if (rim > 0.18) mixC(org.ridge, clamp((rim - 0.18) * 0.55, 0, 0.5));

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
                edgeMag = Math.max(edgeMag, 1 - d / (edgeBand * 0.95));
                const slope = onUp ? ap.upperSlope : ap.lowerSlope;
                const slLen = Math.hypot(slope, 1);
                normX = (onUp ? slope : -slope) / slLen;
                normY = (onUp ? -1 : 1) / slLen;
              }
            }
          }

          const rimBand = Math.max(0.024, fc.cellWorldY * 0.85);
          const dOutRim = Math.abs(outerR - rad);
          if (dOutRim < rimBand) {
            edgeMag = Math.max(edgeMag, clamp(1 - dOutRim / rimBand, 0, 1));
            normX = ca;
            normY = sa;
          }

          scaleC(0.55 + 0.45 * edgeAlpha);
          lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);
          contrast = Math.abs(pleat) * pleatMask * 0.85;
          dirX = ca;
          dirY = sa;
          bgFactor = 0.2 * edgeAlpha;
          fgBoost = 1.12;

          if (isMargin) reg = CellRegion.LidMargin;
          else if (papHit > 0.68 || spec > 0.42) {
            reg = CellRegion.MantleRidge;
            lum = clamp(lum + 0.08, 0, 0.9);
            bgFactor = 0.24 * edgeAlpha;
          } else if (creaseGroove > 0.42 || cleft > 0.52 || midSulcus > 0.72) {
            reg = CellRegion.Sulcus;
            dirX = -sa;
            dirY = ca;
            bgFactor = 0.14 * edgeAlpha;
          } else if (hoodMask > 0.2) {
            reg = CellRegion.Lid;
            dirX = -sa;
            dirY = ca;
          } else {
            reg = CellRegion.Mantle;
          }

          const scov = this.strandCov[subIdx];
          if (scov > 0.24 && uBody > 0.72) {
            const k = clamp((scov - 0.24) * 1.1, 0, 1);
            mixC(org.cilia, k * 0.78);
            mixC(org.ridge, k * 0.2);
            if (scov > 0.38) {
              reg = CellRegion.Cilia;
              dirX = this.strandDX[subIdx];
              dirY = this.strandDY[subIdx];
              lum = clamp(lum + 0.22 * k, 0.25, 0.96);
            }
          }
        }
      }
    }

    // ===================================================== ANIMATED FALLING TEARDROPS (SADNESS)
    const drops = pose.tears.drops;
    if (drops.length > 0 && y > -0.1) {
      for (let dIdx = 0; dIdx < drops.length; dIdx++) {
        const d = drops[dIdx];
        // Faint shimmering wet trail left behind the rolling drop
        for (let k = 0; k < d.trail.length; k++) {
          const tp = d.trail[k];
          const tdx = x - tp.x;
          const tdy = y - tp.y;
          if (tdx > 0.035 || tdx < -0.035 || tdy > 0.045 || tdy < -0.045) continue;
          const td = h2(tdx / 0.022, tdy / 0.042);
          if (td < 1.0) {
            const ta = (1 - td) * tp.a * 0.62 * refl;
            R = lerp(R, 224, ta);
            G = lerp(G, 240, ta);
            B = lerp(B, 254, ta);
            alpha = Math.max(alpha, ta * 0.9);
            if (reg === CellRegion.Void && ta > 0.1) {
              reg = CellRegion.Tear;
              lum = Math.max(lum, ta * 1.25);
            }
          }
        }

        // Translucent stretched teardrop body (tapered top, soft glassy belly)
        const dx = x - d.x;
        const dy = y - d.y;
        const ry = d.radius * d.stretch;
        if (Math.abs(dx) > d.radius * 1.5 || Math.abs(dy) > ry * 1.5) continue;
        const ny = dy / ry; // -1 top tip, +1 bottom belly
        const taper = clamp(1.0 + ny * 0.42, 0.28, 1.22);
        const dd = h2(dx / (d.radius * taper), ny);
        if (dd < 1.12) {
          const body = (1 - sstep(0.55, 1.1, dd)) * d.alpha;
          // Very delicate refractive shadow right beneath the belly (pure glass, NO cartoon dark outline)
          const botRim = gauss(dd - 0.94, 0.14) * clamp(ny, 0, 1) * d.alpha * 0.26;
          scaleC(1 - botRim * 0.35);
          // Translucent crystal-water glint tint
          R = lerp(R, 210, body * 0.38);
          G = lerp(G, 234, body * 0.44);
          B = lerp(B, 252, body * 0.52);
          // Crisp luminous upper-left specular pinpoint
          const spec = gauss(h2((dx + d.radius * 0.28) / (d.radius * 0.32), (dy + ry * 0.10) / (ry * 0.28)), 1.0) * d.alpha * refl;
          // Soft bright inner lower-edge refracted caustic bounce
          const bounce = gauss(dd - 0.62, 0.24) * clamp(ny + 0.15, 0, 1) * d.alpha * 0.62 * refl;
          mixC(C_WHITE, clamp(spec * 0.98 + bounce, 0, 0.99));
          isBody = true;
          alpha = Math.max(alpha, clamp(body * 0.9 + spec, 0, 1));
          reg = CellRegion.Tear;
          lum = clamp(0.32 + body * 0.35 + spec * 0.65 + bounce * 0.3, 0.18, 0.98);
          bgFactor = 0.26;
          fgBoost = 1.22;
        }
      }
    }

    if (isBody) {
      R *= pose.exposure;
      G *= pose.exposure;
      B *= pose.exposure;
      lum = clamp(lum * pose.exposure, 0, 1);
    }

    out.r = R;
    out.g = G;
    out.b = B;
    out.region = reg;
    out.lum = lum;
    out.edgeMag = edgeMag;
    out.dirX = dirX;
    out.dirY = dirY;
    out.normX = normX;
    out.normY = normY;
    out.contrast = contrast;
    out.bgFactor = bgFactor;
    out.fgBoost = fgBoost;
    out.isBody = isBody;
    out.alpha = alpha;
  }

  /** Computes the entire terminal cell grid (either ASCII or 2× vertical Pixel RGB half-blocks). */
  shade(cols: number, rows: number, view: RenderView, pose: EyePose, config: EyeConfig) {
    const isPixel = config.renderStyle === 'pixel';
    const subY = isPixel ? 2 : 1;
    this.ensure(cols, rows, subY);
    this.lastWasPixel = isPixel;
    this.view = view;

    const isHuman = config.anatomy !== 'entity';
    const isMasc = config.anatomy === 'masculine';
    const isFem = config.anatomy === 'feminine';
    const params = config.anatomyParams[config.anatomy];

    if (isHuman) {
      this.scale = Math.min(view.w / 4.28, view.h / (params.browVisible ? (isFem ? 2.98 : 2.72) : 2.38)) * view.zoom;
      this.cx = view.w * 0.5 + pose.tremorX * this.scale * 0.4;
      this.cy = view.h * (params.browVisible ? (isFem ? 0.555 : 0.54) : 0.505) + pose.tremorY * this.scale * 0.4 + pose.breath * 2.0;
    } else {
      this.scale = Math.min(view.w / 4.25, view.h / 2.68) * view.zoom;
      this.cx = view.w * 0.5 + pose.tremorX * this.scale * 0.45 + Math.sin(pose.time * 0.37) * 2.4;
      this.cy = view.h * 0.5 + pose.tremorY * this.scale * 0.45 + pose.breath * 4.2;
    }

    this.ox = (view.w - cols * view.cellW) * 0.5;
    this.oy = (view.h - rows * view.cellH) * 0.5;

    const iris = IRISES[config.iris] ?? IRISES.ochre;
    const org = ORGANISMS[config.organism] ?? ORGANISMS.abyssal;
    const skin = SKIN_TONES[config.skinTone] ?? SKIN_TONES.porcelain;
    const voidBg = resolveVoidBg(config);

    const { yaw, pitch } = pose;
    const f: readonly [number, number, number] = [
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    ];
    const rAx: readonly [number, number, number] = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const dAx: readonly [number, number, number] = [
      f[1] * rAx[2] - f[2] * rAx[1],
      f[2] * rAx[0] - f[0] * rAx[2],
      f[0] * rAx[1] - f[1] * rAx[0],
    ];

    const rig = isHuman ? buildHumanRig(config.anatomy as 'masculine' | 'feminine', params, pose) : null;
    const invScale = 1 / this.scale;
    const subCellH = view.cellH / subY;
    const cellWorldX = view.cellW * invScale;
    const cellWorldY = subCellH * invScale;

    const fc: FrameCtx = {
      isHuman,
      isMasc,
      isFem,
      isPixel,
      rig,
      params,
      iris,
      org,
      skin,
      voidBg,
      f,
      rAx,
      dAx,
      cellWorldX,
      cellWorldY,
      edgeBand: Math.max(0.028, Math.max(cellWorldX, cellWorldY) * 1.15),
      refl: clamp(config.reflections, 0, 2.0),
      detail: clamp(config.detail, 0.25, 1.8),
      irisR: rig ? rig.irisR : IRIS_R_ENTITY * params.irisSize,
      irisOval: rig ? rig.irisOval : params.irisOval,
      irisYOff: rig ? rig.irisYOffset : 0,
    };

    this.rasterise(pose, config, fc);

    // Precompute per-column world x and aperture curves once
    const colX = new Float32Array(cols);
    const colAp: ApertureSlice[] = new Array(cols);
    for (let c = 0; c < cols; c++) {
      const x = (this.ox + (c + 0.5) * view.cellW - this.cx) * invScale;
      colX[c] = x;
      colAp[c] = rig ? humanApertureAt(x, rig, pose) : entityApertureAt(x, pose, params);
    }

    const bright = config.brightness;
    const contr = config.contrast;
    const sat = config.saturation;
    const colorMode = config.colorMode;
    const tmpAdj: MutableRGB = [0, 0, 0];
    const tmpFg: MutableRGB = [0, 0, 0];
    const tmpBg: MutableRGB = [0, 0, 0];
    const out = this.sampleOut;

    if (isPixel) {
      // ================================================= INDEPENDENT PIXEL RGB HALF-BLOCK ENGINE
      const subRows = rows * 2;
      const pRgb = this.pixelRgb;
      const pReg = this.pixelReg;

      for (let sr = 0; sr < subRows; sr++) {
        const y = (this.oy + (sr + 0.5) * subCellH - this.cy) * invScale;
        const rowOff = sr * cols;
        for (let c = 0; c < cols; c++) {
          const si = rowOff + c;
          this.samplePoint(colX[c], y, si, colAp[c], pose, config, fc, out);
          const o = si * 3;
          pReg[si] = out.region;
          if (out.region === CellRegion.Void || out.alpha <= 0.005) {
            pRgb[o] = voidBg[0];
            pRgb[o + 1] = voidBg[1];
            pRgb[o + 2] = voidBg[2];
            continue;
          }
          // Apply tone grading on un-premultiplied-feel color, then composite over void
          const a = clamp(out.alpha, 0, 1);
          const unpre = out.isBody && isHuman && out.region !== CellRegion.Tear && a > 0.04 && a < 0.99 ? 1 / Math.pow(a, 0.92) : 1;
          applyToneAdjust(out.r * unpre, out.g * unpre, out.b * unpre, bright, contr, sat, tmpAdj);
          transformColor(tmpAdj[0], tmpAdj[1], tmpAdj[2], colorMode, out.region, c, sr, false, tmpFg);
          pRgb[o] = lerp(voidBg[0], tmpFg[0], a);
          pRgb[o + 1] = lerp(voidBg[1], tmpFg[1], a);
          pRgb[o + 2] = lerp(voidBg[2], tmpFg[2], a);
        }
      }

      // Fast edge-aware anti-aliasing pass (smooths sharp diagonal edges while keeping catchlights crisp!)
      if (config.pixelAA && cols > 4 && subRows > 4) {
        const dst = this.pixelTmp;
        dst.set(pRgb);
        for (let sr = 1; sr < subRows - 1; sr++) {
          const rOff = sr * cols;
          for (let c = 1; c < cols - 1; c++) {
            const si = rOff + c;
            const reg = pReg[si];
            if (reg === CellRegion.Catchlight || reg === CellRegion.Tear || reg === CellRegion.Void) continue;
            const o = si * 3;
            const l = o - 3;
            const r = o + 3;
            const u = o - cols * 3;
            const d = o + cols * 3;
            // Measure local contrast
            const cr = pRgb[o], cg = pRgb[o + 1], cb = pRgb[o + 2];
            const diffL = Math.abs(cr - pRgb[l]) + Math.abs(cg - pRgb[l + 1]) + Math.abs(cb - pRgb[l + 2]);
            const diffR = Math.abs(cr - pRgb[r]) + Math.abs(cg - pRgb[r + 1]) + Math.abs(cb - pRgb[r + 2]);
            const diffU = Math.abs(cr - pRgb[u]) + Math.abs(cg - pRgb[u + 1]) + Math.abs(cb - pRgb[u + 2]);
            const diffD = Math.abs(cr - pRgb[d]) + Math.abs(cg - pRgb[d + 1]) + Math.abs(cb - pRgb[d + 2]);
            const maxDiff = Math.max(diffL, diffR, diffU, diffD);
            if (maxDiff > 28 && maxDiff < 520) {
              const w = clamp((maxDiff - 28) / 360, 0, 0.28);
              const avgR = (pRgb[l] + pRgb[r] + pRgb[u] + pRgb[d]) * 0.25;
              const avgG = (pRgb[l + 1] + pRgb[r + 1] + pRgb[u + 1] + pRgb[d + 1]) * 0.25;
              const avgB = (pRgb[l + 2] + pRgb[r + 2] + pRgb[u + 2] + pRgb[d + 2]) * 0.25;
              dst[o] = cr + (avgR - cr) * w;
              dst[o + 1] = cg + (avgG - cg) * w;
              dst[o + 2] = cb + (avgB - cb) * w;
            }
          }
        }
        pRgb.set(dst);
      }

      // Pack paired (top, bottom) half-pixels into authentic ANSI half-block glyphs ▀ / ▄
      const doDither = config.pixelDither;
      for (let row = 0; row < rows; row++) {
        const topOff = row * 2 * cols;
        const botOff = (row * 2 + 1) * cols;
        const cellOff = row * cols;
        for (let c = 0; c < cols; c++) {
          const ti = (topOff + c) * 3;
          const bi = (botOff + c) * 3;
          const ci = cellOff + c;
          const co = ci * 3;
          const d = doDither ? (bayer4(c, row) - 0.5) * 4.5 : 0;
          const tr = clamp(pRgb[ti] + d, 0, 255) | 0;
          const tg = clamp(pRgb[ti + 1] + d, 0, 255) | 0;
          const tb = clamp(pRgb[ti + 2] + d, 0, 255) | 0;
          const br = clamp(pRgb[bi] - d, 0, 255) | 0;
          const bgc = clamp(pRgb[bi + 1] - d, 0, 255) | 0;
          const bb = clamp(pRgb[bi + 2] - d, 0, 255) | 0;
          this.region[ci] = pReg[topOff + c];

          const topVoid = pReg[topOff + c] === CellRegion.Void && tr === voidBg[0] && tg === voidBg[1] && tb === voidBg[2];
          const botVoid = pReg[botOff + c] === CellRegion.Void && br === voidBg[0] && bgc === voidBg[1] && bb === voidBg[2];

          if (topVoid && botVoid) {
            this.chars[ci] = ' ';
            this.hasBg[ci] = 0;
            this.fg[co] = tr; this.fg[co + 1] = tg; this.fg[co + 2] = tb;
            this.bg[co] = br; this.bg[co + 1] = bgc; this.bg[co + 2] = bb;
          } else if (topVoid) {
            this.chars[ci] = '▄';
            this.hasBg[ci] = 0;
            this.fg[co] = br; this.fg[co + 1] = bgc; this.fg[co + 2] = bb;
            this.bg[co] = tr; this.bg[co + 1] = tg; this.bg[co + 2] = tb;
          } else if (Math.abs(tr - br) + Math.abs(tg - bgc) + Math.abs(tb - bb) <= 4) {
            this.chars[ci] = ' ';
            this.hasBg[ci] = 1;
            this.fg[co] = tr; this.fg[co + 1] = tg; this.fg[co + 2] = tb;
            this.bg[co] = tr; this.bg[co + 1] = tg; this.bg[co + 2] = tb;
          } else {
            this.chars[ci] = '▀';
            this.hasBg[ci] = 1;
            this.fg[co] = tr; this.fg[co + 1] = tg; this.fg[co + 2] = tb;
            this.bg[co] = br; this.bg[co + 1] = bgc; this.bg[co + 2] = bb;
          }
        }
      }
      return;
    }

    // ================================================= ASCII RENDERING ENGINE
    const style = config.renderStyle;
    const fillMode = style === 'fullcolor-ascii' ? 'solid' : config.cellFill;
    const customOpts: CustomGlyphOpts = {
      ramp: config.customGlyphs,
      invert: config.customGlyphInvert,
      contours: config.customGlyphContours,
    };

    for (let row = 0; row < rows; row++) {
      const y = (this.oy + (row + 0.5) * view.cellH - this.cy) * invScale;
      const rowOff = row * cols;
      for (let c = 0; c < cols; c++) {
        const i = rowOff + c;
        this.samplePoint(colX[c], y, i, colAp[c], pose, config, fc, out);
        const reg = out.region;
        const ch = this.cellHash[i];

        const adjLum = clamp(out.lum * bright + (contr - 1) * (out.lum - 0.5), 0, 1);
        const glyph = pickGlyph(
          style,
          reg,
          adjLum,
          out.edgeMag,
          out.dirX,
          out.dirY,
          out.normX,
          out.normY,
          c,
          row,
          ch,
          out.contrast,
          customOpts,
        );

        this.chars[i] = glyph;
        this.region[i] = reg;

        if (reg === CellRegion.Void || (glyph === ' ' && out.bgFactor < 0.01)) {
          this.hasBg[i] = 0;
          continue;
        }

        applyToneAdjust(out.r, out.g, out.b, bright, contr, sat, tmpAdj);
        const R = tmpAdj[0];
        const G = tmpAdj[1];
        const B = tmpAdj[2];

        const isDarkInk = reg === CellRegion.Lash || reg === CellRegion.Brow;
        const fgScale = isDarkInk
          ? fillMode === 'void'
            ? 1.1
            : 0.9
          : fillMode === 'void'
            ? out.fgBoost * 1.24
            : fillMode === 'veil'
              ? out.fgBoost * 1.15
              : reg === CellRegion.Sclera || reg === CellRegion.Mantle || reg === CellRegion.Lid || reg === CellRegion.Skin
                ? 0.78
                : 1.28;
        const fgAdd = isDarkInk ? 2 : fillMode === 'void' ? 12 : fillMode === 'veil' ? 7 : 5;
        const bgScale = fillMode === 'void' ? 0 : fillMode === 'veil' ? out.bgFactor : out.bgFactor * 2.55;

        const o = i * 3;
        transformColor(R * fgScale + fgAdd, G * fgScale + fgAdd, B * fgScale + fgAdd, colorMode, reg, c, row, false, tmpFg);
        this.fg[o] = tmpFg[0];
        this.fg[o + 1] = tmpFg[1];
        this.fg[o + 2] = tmpFg[2];

        if (bgScale > 0.025 && out.isBody) {
          const br = lerp(voidBg[0], R, clamp(bgScale, 0, 0.92));
          const bgc = lerp(voidBg[1], G, clamp(bgScale, 0, 0.92));
          const bb = lerp(voidBg[2], B, clamp(bgScale, 0, 0.92));
          transformColor(br, bgc, bb, colorMode, reg, c, row, true, tmpBg);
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

  /** Fast Canvas 2D draw: ImageData half-block blit for Pixel RGB, monospace glyph pass for ASCII. */
  draw(ctx: CanvasRenderingContext2D, view: RenderView, config: EyeConfig) {
    const { cols, rows } = this;
    const vbg = resolveVoidBg(config);
    ctx.fillStyle = `rgb(${vbg[0]},${vbg[1]},${vbg[2]})`;
    ctx.fillRect(0, 0, view.w, view.h);

    if (this.lastWasPixel) {
      const subRows = rows * 2;
      if (typeof document !== 'undefined') {
        if (!this.offCanvas) {
          this.offCanvas = document.createElement('canvas');
          this.offCtx = this.offCanvas.getContext('2d');
        }
        if (this.offCanvas && this.offCtx) {
          if (this.offCanvas.width !== cols || this.offCanvas.height !== subRows) {
            this.offCanvas.width = cols;
            this.offCanvas.height = subRows;
            this.offImg = this.offCtx.createImageData(cols, subRows);
          }
          if (this.offImg) {
            const data = this.offImg.data;
            const src = this.pixelRgb;
            const n = cols * subRows;
            for (let i = 0; i < n; i++) {
              const s = i * 3;
              const d = i * 4;
              data[d] = src[s];
              data[d + 1] = src[s + 1];
              data[d + 2] = src[s + 2];
              data[d + 3] = 255;
            }
            this.offCtx.putImageData(this.offImg, 0, 0);
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(this.offCanvas, this.ox, this.oy, cols * view.cellW, rows * view.cellH);
            ctx.restore();
          }
        }
      }

      // Optional subtle ANSI half-block terminal cell grid
      if (config.pixelGrid && view.cellW >= 4) {
        ctx.save();
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        const totalW = cols * view.cellW;
        const totalH = rows * view.cellH;
        for (let r = 0; r <= rows; r++) {
          const y = Math.round(this.oy + r * view.cellH) + 0.5;
          ctx.moveTo(this.ox, y);
          ctx.lineTo(this.ox + totalW, y);
        }
        for (let c = 0; c <= cols; c++) {
          const x = Math.round(this.ox + c * view.cellW) + 0.5;
          ctx.moveTo(x, this.oy);
          ctx.lineTo(x, this.oy + totalH);
        }
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    const fillMode = config.renderStyle === 'fullcolor-ascii' ? 'solid' : config.cellFill;
    if (fillMode !== 'void') {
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

    const fontSize = Math.max(7, view.cellH * 0.98);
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

  /** Plain text without ANSI escape codes (ASCII glyphs or half-block ▀/▄ in Pixel RGB). */
  toText(): string {
    const lines: string[] = [];
    for (let r = 0; r < this.rows; r++) {
      lines.push(this.chars.slice(r * this.cols, (r + 1) * this.cols).join(''));
    }
    return lines.join('\n');
  }

  /** Full ANSI frame (supports truecolor, ansi256, ansi16, and half-block ▀/▄ in Pixel RGB!). */
  toANSI(mode: EyeConfig['colorMode'] = 'truecolor'): string {
    const lines: string[] = [];
    const tmp: MutableRGB = [0, 0, 0];
    for (let r = 0; r < this.rows; r++) {
      let line = '';
      let lastCode = '';
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c;
        const ch = this.chars[i];
        if (ch === ' ' && !this.hasBg[i]) {
          if (lastCode !== '') {
            line += '\x1b[0m';
            lastCode = '';
          }
          line += ' ';
          continue;
        }
        const o = i * 3;
        const fi = transformColor(this.fg[o], this.fg[o + 1], this.fg[o + 2], mode, this.region[i], c, r, false, tmp);
        let code = ansiCode(tmp, fi, false, mode);
        if (this.hasBg[i]) {
          const bi = transformColor(this.bg[o], this.bg[o + 1], this.bg[o + 2], mode, this.region[i], c, r, true, tmp);
          code = ansiCode(tmp, bi, true, mode) + code;
        } else {
          code = '\x1b[49m' + code;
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

  /** Diff-based ANSI update string emitting only changed cells (for live terminal streaming). */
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
      if (r !== curR || c !== curC) parts.push(`\x1b[${r + 1};${c + 1}H`);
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
