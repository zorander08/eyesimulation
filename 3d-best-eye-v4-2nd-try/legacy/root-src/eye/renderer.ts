import {
  apertureAt,
  CILIA,
  CRYPTS,
  FILAMENTS,
  FLECKS,
  IRIS_D,
  IRIS_R,
  mantleOuterRadius,
  PAPILLAE,
  pupilField,
  SPORES,
  VEINS,
  type ApertureSlice,
} from './anatomy';
import { IRISES, ORGANISMS } from './config';
import { pickGlyph } from './glyphs';
import { clamp, fbm2, gauss, h2, hash2, lerp, sstep, vnoise } from './math';
import { ansiCode, COLOR_MODES, transformColor } from './palettes';
import {
  CellRegion,
  type EyeConfig,
  type EyePose,
  type MutableRGB,
  type RenderView,
  type RGB,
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

const C_WHITE: RGB = [255, 252, 244];
const C_FILL: RGB = [174, 202, 224];
const C_PUPIL: RGB = [6, 6, 8];
const C_RUFF: RGB = [34, 26, 28];

const MANTLE_LUT_N = 256;
const TAU = Math.PI * 2;

export class EyeRenderer {
  cols = 0;
  rows = 0;

  chars: string[] = [];
  region = new Uint8Array(0);
  fg = new Uint8ClampedArray(0);
  bg = new Uint8ClampedArray(0);
  hasBg = new Uint8Array(0);

  // Per-cell rasterized overlay coverage maps
  private strandCov = new Float32Array(0);
  private strandDX = new Float32Array(0);
  private strandDY = new Float32Array(0);
  private strandKind = new Uint8Array(0); // 1 = cilia, 2 = filament
  private veinCov = new Float32Array(0);
  private veinDX = new Float32Array(0);
  private veinDY = new Float32Array(0);
  private sporeCov = new Float32Array(0);

  // Static per-cell caches
  private cellHash = new Float32Array(0);
  private mantleLut = new Float32Array(MANTLE_LUT_N);
  private papillaX = new Float32Array(PAPILLAE.length);
  private papillaY = new Float32Array(PAPILLAE.length);

  // Previous ANSI frame for diff-based export
  private prevANSI: string[] | null = null;

  private scale = 280;
  private cx = 0;
  private cy = 0;
  private ox = 0;
  private oy = 0;
  private view: RenderView = { w: 0, h: 0, cellW: 6, cellH: 10, zoom: 1 };

  private ensure(cols: number, rows: number) {
    if (cols === this.cols && rows === this.rows) return;
    this.cols = cols;
    this.rows = rows;
    const n = cols * rows;
    this.chars = new Array<string>(n).fill(' ');
    this.region = new Uint8Array(n);
    this.fg = new Uint8ClampedArray(n * 3);
    this.bg = new Uint8ClampedArray(n * 3);
    this.hasBg = new Uint8Array(n);
    this.strandCov = new Float32Array(n);
    this.strandDX = new Float32Array(n);
    this.strandDY = new Float32Array(n);
    this.strandKind = new Uint8Array(n);
    this.veinCov = new Float32Array(n);
    this.veinDX = new Float32Array(n);
    this.veinDY = new Float32Array(n);
    this.sporeCov = new Float32Array(n);
    this.cellHash = new Float32Array(n);
    this.prevANSI = null;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        this.cellHash[r * cols + c] = hash2(c * 3 + 11, r * 7 + 5);
      }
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



  private rasterise(pose: EyePose, config: EyeConfig, f: readonly number[], rAx: readonly number[], dAx: readonly number[]) {
    this.strandCov.fill(0);
    this.strandDX.fill(0);
    this.strandDY.fill(0);
    this.strandKind.fill(0);
    this.veinCov.fill(0);
    this.veinDX.fill(0);
    this.veinDY.fill(0);
    this.sporeCov.fill(0);

    // Build fast angular LUT for outer mantle contour
    for (let i = 0; i < MANTLE_LUT_N; i++) {
      this.mantleLut[i] = mantleOuterRadius((i / MANTLE_LUT_N) * TAU, pose);
    }

    // Update papillae world positions once per frame
    for (let i = 0; i < PAPILLAE.length; i++) {
      const pa = PAPILLAE[i];
      const mr = this.sampleMantleR(pa.theta) * pa.u;
      this.papillaX[i] = Math.cos(pa.theta) * mr;
      this.papillaY[i] = Math.sin(pa.theta) * mr;
    }

    // 1. 3D branching scleral/choroidal veins rotated with eyeball
    const veinStrength = 0.24 + pose.profile.veinFlush * 0.72;
    if (pose.lid > 0.04) {
      for (const v of VEINS) {
        let prevX = 0;
        let prevY = 0;
        let hasPrev = false;
        for (const [lx, ly] of v.pts) {
          const z = Math.sqrt(Math.max(0.02, 1.2 * 1.2 - lx * lx - ly * ly));
          const wx = rAx[0] * lx + dAx[0] * ly + f[0] * z;
          const wy = rAx[1] * lx + dAx[1] * ly + f[1] * z;
          if (hasPrev) {
            const dx = wx - prevX;
            const dy = wy - prevY;
            const steps = 6;
            for (let s = 0; s <= steps; s++) {
              const t = s / steps;
              const x = lerp(prevX, wx, t);
              const y = lerp(prevY, wy, t);
              const fc = (this.cx + x * this.scale - this.ox) / this.view.cellW - 0.5;
              const fr = (this.cy + y * this.scale - this.oy) / this.view.cellH - 0.5;
              const c = Math.round(fc);
              const r = Math.round(fr);
              if (c >= 0 && r >= 0 && c < this.cols && r < this.rows) {
                const idx = r * this.cols + c;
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

    // 2. Short radial sensory cilia/barbules along the outer mantle rim
    const flare = clamp(pose.profile.ciliaFlare, 0, 1.35);
    const t = pose.time;
    const inertX = clamp(-pose.velYaw * 0.04, -0.14, 0.14);
    const inertY = clamp(-pose.velPitch * 0.04, -0.12, 0.12);

    if (config.showFilaments) {
      const stampThin = (x: number, y: number, a: number, dx: number, dy: number, kind: number) => {
        const c = Math.round((this.cx + x * this.scale - this.ox) / this.view.cellW - 0.5);
        const r = Math.round((this.cy + y * this.scale - this.oy) / this.view.cellH - 0.5);
        if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return;
        const idx = r * this.cols + c;
        if (a > this.strandCov[idx]) {
          this.strandCov[idx] = a;
          this.strandDX[idx] = dx * 30;
          this.strandDY[idx] = dy * 30;
          this.strandKind[idx] = kind;
        }
      };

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
        const steps = 10;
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

      // 3. Sparse delicate single-cell trailing bio-filaments drifting into the void
      for (const fi of FILAMENTS) {
        const mr = this.sampleMantleR(fi.theta) * 0.98;
        const ca = Math.cos(fi.theta);
        const sa = Math.sin(fi.theta);
        const rx = ca * mr;
        const ry = sa * mr;
        const L = fi.len * (0.85 + flare * 0.4 + pose.breath * 0.05);
        const steps = 26;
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

    // 4. Subtle drifting abyssal spores in the surrounding void
    if (config.showSpores) {
      for (const sp of SPORES) {
        const sx = sp.x + Math.sin(t * 0.28 + sp.phase) * 0.24 + sp.vx * Math.sin(t * 0.13);
        const sy = sp.y + Math.cos(t * 0.23 + sp.phase * 1.3) * 0.18 + sp.vy * Math.cos(t * 0.11);
        const c = Math.floor((this.cx + sx * this.scale - this.ox) / this.view.cellW);
        const r = Math.floor((this.cy + sy * this.scale - this.oy) / this.view.cellH);
        if (c >= 0 && r >= 0 && c < this.cols && r < this.rows) {
          const twinkle = 0.45 + 0.55 * Math.sin(t * 1.1 + sp.phase * 2.1);
          this.sporeCov[r * this.cols + c] = Math.max(this.sporeCov[r * this.cols + c], sp.size * twinkle);
        }
      }
    }
  }

  shade(cols: number, rows: number, view: RenderView, pose: EyePose, config: EyeConfig) {
    this.ensure(cols, rows);
    this.view = view;
    // Frame the whole floating organism comfortably with generous breathing room for filaments
    this.scale = Math.min(view.w / 4.25, view.h / 2.68) * view.zoom;
    this.cx = view.w * 0.5 + pose.tremorX * this.scale * 0.45 + Math.sin(pose.time * 0.37) * 2.4;
    this.cy = view.h * 0.5 + pose.tremorY * this.scale * 0.45 + pose.breath * 4.2;
    this.ox = (view.w - cols * view.cellW) * 0.5;
    this.oy = (view.h - rows * view.cellH) * 0.5;

    const iris = IRISES[config.iris];
    const org = ORGANISMS[config.organism];
    const prof = pose.profile;
    const { yaw, pitch } = pose;
    const voidBg = COLOR_MODES[config.colorMode].voidBg;

    // 3D eye basis: forward (gaze), right, down
    const f = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)] as const;
    const rAx = [Math.cos(yaw), 0, -Math.sin(yaw)] as const;
    const dAx = [
      f[1] * rAx[2] - f[2] * rAx[1],
      f[2] * rAx[0] - f[0] * rAx[2],
      f[0] * rAx[1] - f[1] * rAx[0],
    ] as const;

    this.rasterise(pose, config, f, rAx, dAx);

    // Precompute per-column world x and aperture curves
    const colX = new Float32Array(cols);
    const colAp: ApertureSlice[] = new Array(cols);
    for (let c = 0; c < cols; c++) {
      const x = (this.ox + (c + 0.5) * view.cellW - this.cx) / this.scale;
      colX[c] = x;
      colAp[c] = apertureAt(x, pose);
    }

    const flush = prof.flushColor;
    const flushAmp = prof.flushAmp;
    const tapetum = prof.tapetumColor;
    const tapetumAmp = prof.tapetumAmp;
    const tension = clamp(prof.hoodTension, 0, 1.3);
    const fillMode = config.cellFill;
    const glyphStyle = config.glyphStyle;
    const colorMode = config.colorMode;
    const invScale = 1 / this.scale;
    const cellWorldY = view.cellH * invScale;
    const cellWorldX = view.cellW * invScale;
    const edgeBand = Math.max(0.032, Math.max(cellWorldX, cellWorldY) * 1.15);

    const tmpFg: MutableRGB = [0, 0, 0];
    const tmpBg: MutableRGB = [0, 0, 0];

    // Precompute rough cell shading
    for (let row = 0; row < rows; row++) {
      const y = (this.oy + (row + 0.5) * view.cellH - this.cy) * invScale;
      const rowOff = row * cols;

      for (let c = 0; c < cols; c++) {
        const i = rowOff + c;
        const x = colX[c];
        const ap = colAp[c];
        const ch = this.cellHash[i];

        const rad = h2(x, y);
        const theta = Math.atan2(y, x);
        const outerR = rad < 2.25 ? this.sampleMantleR(theta) : 1.0;
        const uBody = rad / outerR; // 0 = center, 1 = outer edge of floating organism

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
          // ----------------------------------------- void + filaments + spores
          const scov = this.strandCov[i];
          if (scov > 0.1) {
            const isCilium = this.strandKind[i] === 1;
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
            dirX = this.strandDX[i];
            dirY = this.strandDY[i];
            bgFactor = 0;
            fgBoost = 1.05;
          } else {
            const sp = this.sporeCov[i];
            if (sp > 0.16) {
              const sv = 0.42 + sp * 0.58;
              R = lerp(org.cilia[0], flush[0], flushAmp * 0.35 + 0.12) * sv * 0.72;
              G = lerp(org.cilia[1], flush[1], flushAmp * 0.35 + 0.12) * sv * 0.72;
              B = lerp(org.cilia[2], flush[2], flushAmp * 0.35 + 0.12) * sv * 0.72;
              reg = CellRegion.Spore;
              lum = sp * 0.62;
            }
          }
        } else if (inEye) {
          // ----------------------------------------- exposed ocular globe
          isBody = true;
          const dUp = y - ap.upper;
          const dLow = ap.lower - y;
          const dEdge = Math.min(dUp, dLow);

          // Sclera sphere normal
          const nx = clamp(x / 1.18, -0.98, 0.98);
          const ny = clamp((y - 0.01) / 1.02, -0.98, 0.98);
          const nz = Math.sqrt(Math.max(0.06, 1 - nx * nx * 0.72 - ny * ny * 0.62));
          const diff = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);

          let sh = 0.56 + 0.38 * diff;
          // Deep recessed orbital AO under upper and lower muscular hoods
          sh -= 0.58 * Math.exp(-dUp / 0.18);
          sh -= 0.28 * Math.exp(-dLow / 0.11);
          sh -= 0.36 * sstep(0.58, 1.16, Math.abs(x));
          sh += 0.06 * gauss(y - 0.18, 0.28); // soft lower-hood bounce

          R = org.sclera[0];
          G = org.sclera[1];
          B = org.sclera[2];
          scaleC(clamp(sh, 0.14, 0.94));
          mixC(org.scleraShadow, clamp((0.85 - sh) * 0.68, 0, 0.72));
          // Subsurface commissure tint near corners
          const cornerT = sstep(0.58, 1.12, Math.abs(x)) * (0.36 + prof.veinFlush * 0.35);
          mixC(org.sulcus, clamp(cornerT * 0.6, 0, 0.65));
          mixC(org.vein, clamp(cornerT * 0.35 + prof.veinFlush * 0.18, 0, 0.52));
          // Subtle emotional sclera flush
          mixC(flush, flushAmp * (0.08 + cornerT * 0.2));

          reg = CellRegion.Sclera;
          lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);
          bgFactor = 0.24;
          fgBoost = 1.08;

          // Subtle aperture contour shadow rim
          if (dEdge < edgeBand * 0.9) {
            edgeMag = 1 - dEdge / (edgeBand * 0.9);
            const slope = dUp < dLow ? ap.upperSlope : ap.lowerSlope;
            const nl = Math.hypot(slope, 1);
            normX = (dUp < dLow ? slope : -slope) / nl;
            normY = (dUp < dLow ? -1 : 1) / nl;
          }

          // Delicate branching 3D choroidal/scleral veins (whisper in neutral, surge in rage)
          const vcov = this.veinCov[i];
          if (vcov > 0.18) {
            const va = clamp((vcov - 0.12) * (0.28 + prof.veinFlush * 0.72), 0, 0.95);
            mixC(org.vein, va * 0.58);
            mixC(flush, flushAmp * va * 0.24);
            if (va > 0.28) {
              reg = CellRegion.Vein;
              dirX = this.veinDX[i];
              dirY = this.veinDY[i];
              contrast = va;
              lum = clamp(lum * 0.68 + 0.16, 0.18, 0.78);
              fgBoost = 1.14;
            }
          }

          // ------------------------------- recessed 3D iris + morphing pupil
          const fz = Math.max(0.24, f[2]);
          const z = (IRIS_D - f[0] * x - f[1] * y) / fz;
          const px = x - f[0] * IRIS_D;
          const py = y - f[1] * IRIS_D;
          const pz = z - f[2] * IRIS_D;
          const ia = px * rAx[0] + py * rAx[1] + pz * rAx[2];
          const ib = px * dAx[0] + py * dAx[1] + pz * dAx[2];
          const rr = h2(ia, ib);
          const rn = rr / IRIS_R;

          // Soft limbal contact shadow cast onto sclera
          if (rn >= 0.98 && rn < 1.18) {
            scaleC(1 - 0.34 * gauss(rn - 1.04, 0.065));
          }

          if (rn < 1.045) {
            const sR = R;
            const sG = G;
            const sB = B;
            const iTheta = Math.atan2(ib, ia);
            const un = ia / IRIS_R;
            const vn = ib / IRIS_R;
            const pf = pupilField(un, vn, iTheta, pose.pupil, prof, pose.time);
            const lidSh = clamp(1 - 0.56 * Math.exp(-dUp / 0.18) - 0.16 * Math.exp(-dLow / 0.08), 0.22, 1);

            if (pf < 1.0) {
              // Deep velvety abyssal pupil
              R = C_PUPIL[0];
              G = C_PUPIL[1];
              B = C_PUPIL[2];
              // Ghostly internal tapetum lucidum retro-reflection (shifts with gaze)
              const tdx = un - (0.06 - yaw * 0.25);
              const tdy = vn - (0.14 - pitch * 0.25);
              const tap = gauss(h2(tdx, tdy), 0.36) * tapetumAmp * lidSh;
              const tapRim = gauss(pf - 0.82, 0.16) * tapetumAmp * 0.42 * lidSh;
              mixC(tapetum, clamp((tap + tapRim) * 0.62, 0, 0.72));
              // Slight serrated pupillary ruff glow right at the margin
              const isRim = pf > 0.86;
              if (isRim) {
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
              bgFactor = 0.0; // keep pupil bottomless!
              fgBoost = 1.15;
            } else {
              // Transfinite tissue coordinate: exact 0 on ANY pupil margin, 1 at limbus
              const dIn = pf - 1.0;
              const dOut = Math.max(0.001, 1.0 - rn);
              const tr = clamp(dIn / (dIn + dOut * 0.85), 0, 1);
              const ca = rr > 1e-5 ? ia / rr : 1;
              const sa = rr > 1e-5 ? ib / rr : 0;
              const rt = lerp(0.28, 1.0, tr);
              const tx = ca * rt;
              const ty = sa * rt;

              // Helical twist + organic angular warp
              const twist = prof.irisTwist * (1 - tr * 0.65);
              const wob =
                0.055 * Math.sin(iTheta * 5 + tr * 5.2 + twist * 2) +
                0.032 * Math.sin(iTheta * 11 - tr * 7.8) +
                0.016 * Math.sin(iTheta * 21 + tr * 11.0);
              const th = iTheta + twist + wob * (1 - tr * 0.4);

              // Base concentric pigmentation zones
              R = iris.centre[0];
              G = iris.centre[1];
              B = iris.centre[2];
              mixC(iris.base, sstep(0.08, 0.56, tr));
              mixC(iris.deep, sstep(0.68, 1.0, tr) * 0.58);

              // Multi-octave radial trabecular fibre bundles
              const f1 = Math.sin(th * 64 + 3.2 * Math.sin(iTheta * 9 + tr * 8.5));
              const f2 = Math.sin(th * 30 - 2.6 * Math.sin(iTheta * 7 - tr * 6.4) + 1.4 * Math.sin(tr * 22));
              const f3 = Math.sin(th * 13 + 2.9 * Math.sin(iTheta * 5 + 1.2) - tr * 5.2);
              const fibre = f1 * 0.36 + f2 * 0.4 + f3 * 0.24;

              // Peristaltic emotional contraction wave radiating through the stroma
              const pulse =
                prof.irisPulseAmp > 0.01
                  ? Math.sin(pose.pulsePhase - tr * 14.0 + Math.sin(iTheta * 4) * 0.9) * prof.irisPulseAmp
                  : 0;

              if (fibre + pulse * 0.45 > 0) {
                mixC(iris.light, clamp((fibre + pulse * 0.45) * (0.48 + 0.42 * tr), 0, 0.92));
              } else {
                mixC(iris.deep, clamp(-(fibre + pulse * 0.45) * 0.72, 0, 0.85));
              }

              // Broad luminous iris spokes (uncanny metallic shimmer)
              const spoke = Math.sin(iTheta * 8 + 2.0 * Math.sin(iTheta * 3 + 0.9) + twist);
              if (spoke > 0.42) mixC(iris.light, (spoke - 0.42) * 0.62 * tr);

              // Scalloped raised collarette ring (lit from top-left)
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
              // Peripupillary shadow ring
              mixC(iris.deep, gauss(tr, 0.065) * 0.68);

              // Concentric contraction furrows
              let furrow = 0;
              for (const ring of [0.64, 0.77, 0.88]) {
                furrow +=
                  gauss(tr - ring - 0.014 * Math.sin(iTheta * 11 + ring * 19), 0.015) *
                  (0.32 + 0.68 * Math.max(0, Math.sin(iTheta * 5 + ring * 9)));
              }
              mixC(iris.deep, clamp(furrow, 0, 1) * 0.48);

              // Deep Fuchs crypts & luminous iridophore flecks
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
              mixC(iris.crypt, cryptA * 0.92);
              mixC(iris.fleck, fleckA * 0.9);

              // Emotional chromatic flush woven into the stroma
              mixC(flush, flushAmp * (0.28 + 0.24 * Math.max(0, fibre) + 0.22 * Math.max(0, pulse)));

              // Real optical refracted caustic crescent on opposite lower-right iris!
              const causticDir = clamp(ca * 0.65 + sa * 0.76, 0, 1);
              const caustic = Math.pow(causticDir, 2.2) * gauss(tr - 0.54, 0.34) * prof.irisCaustic * 0.56;
              if (caustic > 0.01) {
                R += (iris.fleck[0] * 0.72 + flush[0] * 0.28) * caustic;
                G += (iris.fleck[1] * 0.72 + flush[1] * 0.28) * caustic;
                B += (iris.fleck[2] * 0.72 + flush[2] * 0.28) * caustic;
              }

              // Dark limbal ring
              const lim = sstep(0.84, 0.995, rn + 0.018 * Math.sin(iTheta * 15 + 2.0));
              mixC(iris.limbus, lim * 0.92);

              // Apply bowl shading + deep upper hood shadow (with luminous iris boost)
              const bowl = 0.98 + 0.2 * clamp(-(ca + sa) * 0.65, -1, 1);
              scaleC(bowl * lidSh);

              // Projected radial fibre direction (including helical twist)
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

          // ------------------------------- translucent nictitating membrane
          if (pose.membrane > 0.015) {
            // Sweeps diagonally across the aperture from left (-1) or right (+1)
            const dir = pose.membraneDir;
            const sweepCoord = (x * dir + y * 0.28 + 1.08) / 2.16; // ~0..1 across aperture
            // Inverted so dir=-1 enters from left (negative x)
            const pos = dir < 0 ? (x + y * 0.24 + 1.12) / 2.24 : 1 - (x - y * 0.24 + 1.12) / 2.24;
            void sweepCoord;
            const curvedEdge = pose.membrane * 1.16 - 0.08 * Math.sin(y * 3.8 + pose.time * 1.2);
            const distFromEdge = curvedEdge - pos;
            if (distFromEdge > -0.04) {
              const veil = sstep(-0.04, 0.14, distFromEdge);
              const streak = 0.5 + 0.5 * Math.sin((y * 28 - x * dir * 9) + vnoise(x * 5, y * 5) * 3.2);
              const thick = clamp(veil * (0.42 + streak * 0.24 + (1 - pos) * 0.18), 0, 0.78);
              mixC(org.membrane, thick * 0.72);
              // Slightly thickened translucent leading border
              const border = gauss(distFromEdge - 0.02, 0.032) * veil;
              mixC(C_WHITE, border * 0.32);
              if (thick > 0.24 || border > 0.32) {
                reg = CellRegion.Membrane;
                edgeMag = border > 0.32 ? 0.65 : edgeMag;
                dirX = dir * 0.35;
                dirY = 1.0;
                lum = clamp(lum * (1 - thick * 0.3) + thick * 0.58 + border * 0.3, 0.15, 0.96);
                bgFactor = Math.max(bgFactor, 0.28);
              }
            }
          }

          // ------------------------------- protruding cornea + catchlights
          // Strictly confined to the corneal dome so no ghost highlight bleeds onto sclera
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
            const damp = pose.membrane > 0.2 ? 1 - pose.membrane * 0.55 : 1;
            const moist = (0.78 + pose.moisture * 0.3) * damp;
            const specDot = Math.max(0, Nx * HALF[0] + Ny * HALF[1] + Nz * HALF[2]);
            const core = Math.pow(specDot, 280) * 1.45 * w;
            const halo = Math.pow(specDot, 36) * 0.14 * w;

            // Clean curved window reflection
            const rxr = 2 * Nz * Nx;
            const ryr = 2 * Nz * Ny;
            const wx = 1 - sstep(0.08, 0.145, Math.abs(rxr + 0.54));
            const wy = 1 - sstep(0.13, 0.21, Math.abs(ryr + 0.46));
            const mullion = Math.abs(rxr + 0.54) < 0.015 || Math.abs(ryr + 0.46) < 0.013 ? 0.35 : 1.0;
            const win = wx * wy * mullion * 0.62 * w;

            // Tiny crisp secondary pinpoint reflection opposite lower-right
            const pin = Math.pow(Math.max(0, Nx * 0.56 + Ny * 0.52 + Nz * 0.64), 210) * 0.9 * w;
            if (pin > 0.08) mixC(C_FILL, clamp(pin * 0.72, 0, 0.68));
            const hi = (core + halo + win + pin * 0.72) * moist;
            if (hi > 0.05) {
              mixC(C_WHITE, clamp(hi, 0, 0.98));
              if (hi > 0.32) {
                reg = CellRegion.Catchlight;
                lum = clamp(0.38 + hi * 0.7, 0, 1);
                bgFactor = 0.14;
                fgBoost = 1.18;
              }
            }
          }
          // Thin wet tear meniscus pooled along the lower hood margin
          if (reg !== CellRegion.Catchlight && dLow < 0.045) {
            const tear = gauss(dLow - 0.012, 0.01) * (0.2 + 0.8 * gauss(x + 0.04, 0.72)) * pose.moisture;
            if (tear > 0.42) {
              mixC(C_WHITE, clamp((tear - 0.35) * 0.85, 0, 0.68));
              reg = CellRegion.Meniscus;
              lum = clamp(tear * 0.62, 0.22, 0.84);
              bgFactor = 0.18;
            }
          }
        } else {
          // ----------------------------------------- floating muscular mantle & hoods
          const inApX = ap.inRange;
          const isUpperHood = inApX && y <= ap.upper && y >= ap.upperCrease;
          const isLowerHood = inApX && y >= ap.lower && y <= ap.lowerCrease;
          const ca = Math.cos(theta);
          const sa = Math.sin(theta);

          // Subtle organic dissolution at very rim (uBody 0.92..1.03)
          const edgeAlpha = 1 - sstep(0.93, 1.025, uBody);
          if (edgeAlpha <= 0.01) {
            this.chars[i] = ' ';
            this.region[i] = CellRegion.Void;
            this.hasBg[i] = 0;
            continue;
          }
          isBody = true;

          // Distance from closest aperture edge (for smooth dome roll-in)
          const dUp = ap.upper - y;
          const dLow = y - ap.lower;

          // Base 3D dome normal of the sculpted peristomial body
          const dome = clamp(uBody, 0, 1);
          let nx = ca * dome * 0.88;
          let ny = sa * dome * 0.88;
          let nz = Math.sqrt(Math.max(0.08, 1 - nx * nx - ny * ny));

          // Radial muscular pleats converging toward the ocular aperture
          const pleatCount = 30;
          const pleatWarp = fbm2(x * 2.6 + 5.1, y * 2.6 + 11.3) * 1.4;
          const pleat = Math.sin(theta * pleatCount + pleatWarp);
          const pleat2 = Math.sin(theta * 15 - pleatWarp * 0.7 + 1.4);
          const pleatMask = sstep(0.42, 0.74, uBody) * (1 - sstep(0.88, 1.0, uBody));
          const pleatAmp = (0.14 + tension * 0.24) * pleatMask;

          // Two concentric wet anatomical collar crests
          const outerCrest = gauss(uBody - 0.84, 0.075);
          const midSulcus = gauss(uBody - 0.71, 0.055);
          const innerCrest =
            inApX
              ? gauss(y - ap.upperCrease, 0.048) * ap.su + gauss(y - ap.lowerCrease, 0.048) * ap.sl
              : 0;
          const creaseGroove =
            inApX
              ? gauss(y - ap.upperCrease, 0.022) * clamp(ap.su * 1.5, 0, 1) * (0.45 + 0.55 * pose.lid) +
                gauss(y - ap.lowerCrease, 0.024) * clamp(ap.sl * 1.5, 0, 1) * (0.45 + 0.55 * pose.lid)
              : 0;

          // Perturb normal by pleats & concentric ridges for true sculpted shading
          const dPleat = Math.cos(theta * pleatCount + pleatWarp) * pleatAmp * 1.1;
          nx += -sa * dPleat + ca * (outerCrest * 0.28 - midSulcus * 0.26);
          ny += ca * dPleat + sa * (outerCrest * 0.28 - midSulcus * 0.26);
          const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          nx /= nl;
          ny /= nl;
          nz /= nl;

          const key = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
          const rim = Math.pow(Math.max(0, 1 - nz), 1.8) * (0.38 + 0.62 * Math.max(0, nx * RIM[0] + ny * RIM[1] + nz * RIM[2]));
          const specDotM = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]);
          const s2 = specDotM * specDotM;
          const s4 = s2 * s2;
          const s8 = s4 * s4;
          const spec = s8 * s4 * (0.24 + pose.moisture * 0.14);

          let sh = 0.26 + 0.62 * key + rim * 0.56;
          sh += (pleat * 0.65 + pleat2 * 0.35) * pleatAmp * 0.72;
          sh += outerCrest * 0.16 - midSulcus * 0.2 - innerCrest * 0.09 - creaseGroove * 0.3;

          // Sculpted muscular aperture hoods stretched over the eyeball (shows subtle REM bulge!)
          let hoodMask = 0;
          if (isUpperHood) {
            const p = clamp((y - ap.upperCrease) / Math.max(0.03, ap.upper - ap.upperCrease), 0, 1);
            hoodMask = clamp(ap.su * 1.9, 0, 1);
            const bulge = gauss(h2((x - f[0] * 0.46) / 0.62, (p - 0.52 - f[1] * 0.3) / 0.62), 1);
            sh += hoodMask * (-0.08 + 0.18 * Math.sin(Math.PI * p) - 0.2 * p * p * p + 0.14 * bulge);
            // When closed, fine tension ripples converge toward the valve seam
            if (pose.lid < 0.35) {
              sh -= (1 - pose.lid / 0.35) * 0.06 * Math.abs(Math.sin(x * 16 + pleatWarp * 0.6)) * p;
            }
          } else if (isLowerHood) {
            const p = clamp((y - ap.lower) / Math.max(0.03, ap.lowerCrease - ap.lower), 0, 1);
            hoodMask = clamp(ap.sl * 1.9, 0, 1);
            sh += hoodMask * (0.14 * Math.sin(Math.PI * clamp(p * 1.12, 0, 1)) - 0.12 * p);
          }

          // Lateral commissural clefts (tucked dark seams at left & right eye corners)
          const cleftL = gauss(h2((x - ap.leftX + 0.1) / 0.24, (y - ap.midline) / 0.065), 1);
          const cleftR = gauss(h2((x - ap.rightX - 0.1) / 0.24, (y - ap.midline) / 0.065), 1);
          const cleft = Math.max(cleftL, cleftR);
          sh -= cleft * 0.42;

          // Outer edge Fresnel darkening before the rim silhouette
          sh *= 0.42 + 0.58 * (1 - sstep(0.84, 1.01, uBody));

          // Organic skin/dermal grain
          const grain = fbm2(x * 4.2 + 19.3, y * 4.2 + 7.7);
          sh += (grain - 0.5) * 0.14;

          // Map shade to non-human organism mantle ramp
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

          // Subcutaneous chromatophore mottling (flushes vividly with emotion!)
          const chromaWave = fbm2(x * 3.1 - pose.time * 0.12, y * 3.1 + pose.time * 0.08);
          if (chromaWave > 0.48) {
            const cm = (chromaWave - 0.48) * 1.65;
            mixC(org.chroma, clamp(cm * 0.48, 0, 0.55));
            mixC(flush, clamp(cm * flushAmp * 0.62, 0, 0.68));
          }
          // Emotional rim blush
          mixC(flush, flushAmp * (0.14 + outerCrest * 0.18 + hoodMask * 0.12));

          // Dark wet sulcus & commissure tone
          mixC(org.sulcus, clamp(midSulcus * 0.48 + creaseGroove * 0.62 + cleft * 0.72, 0, 0.85));

          // Small raised wet sensory papillae nodules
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
            mixC(org.ridge, papHit * 0.62);
            mixC(flush, papHit * flushAmp * 0.42);
            sh += papHit * 0.25;
          }

          // Glossy wet ridge specular highlight
          if (spec > 0.05) {
            mixC(org.ridge, clamp(spec * (0.65 + outerCrest * 0.6 + hoodMask * 0.45), 0, 0.92));
          }
          // Cool subtle back-rim separation from the obsidian void
          if (rim > 0.18) {
            mixC(org.ridge, clamp((rim - 0.18) * 0.55, 0, 0.5));
          }

          // Thickened dark wet muscular lip margin & closed valve suture
          let isMargin = false;
          if (inApX) {
            const onUp = dUp >= -0.008 && dUp < edgeBand * 1.45;
            const onLow = dLow >= -0.008 && dLow < edgeBand * 1.45;
            if (onUp || onLow) {
              const d = onUp ? Math.max(0, dUp) : Math.max(0, dLow);
              const lip = gauss(d - 0.008, 0.024) * clamp((onUp ? ap.su : ap.sl) * 2.6, 0.22, 1);
              mixC(org.deep, lip * 0.78);
              // Faint glossy ridge just behind the dark lip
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

          // Crisp single-cell outer silhouette contour
          const rimBand = Math.max(0.024, cellWorldY * 0.85);
          const dOutRim = Math.abs(outerR - rad);
          if (dOutRim < rimBand) {
            edgeMag = Math.max(edgeMag, clamp(1 - dOutRim / rimBand, 0, 1));
            normX = ca;
            normY = sa;
          }

          // Apply clean soft edge falloff right at the very fringe
          scaleC(0.55 + 0.45 * edgeAlpha);

          // Classify region & tangent direction (radial pleats vs concentric folds)
          lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);
          contrast = Math.abs(pleat) * pleatMask * 0.85;
          dirX = ca;
          dirY = sa;
          bgFactor = 0.2 * edgeAlpha;
          fgBoost = 1.12;

          if (isMargin) {
            reg = CellRegion.LidMargin;
          } else if (papHit > 0.68 || spec > 0.42) {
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

          // Short cilia anchored on the outer mantle crest (overlay on top of mantle)
          const scov = this.strandCov[i];
          if (scov > 0.24 && uBody > 0.72) {
            const k = clamp((scov - 0.24) * 1.1, 0, 1);
            mixC(org.cilia, k * 0.78);
            mixC(org.ridge, k * 0.2);
            if (scov > 0.38) {
              reg = CellRegion.Cilia;
              dirX = this.strandDX[i];
              dirY = this.strandDY[i];
              lum = clamp(lum + 0.22 * k, 0.25, 0.96);
            }
          }
        }

        // ----------------------------------------- exposure & glyph selection
        if (isBody) {
          R *= pose.exposure;
          G *= pose.exposure;
          B *= pose.exposure;
          lum = clamp(lum * pose.exposure, 0, 1);
        }

        const glyph = pickGlyph(
          glyphStyle,
          reg,
          lum,
          edgeMag,
          dirX,
          dirY,
          normX,
          normY,
          c,
          row,
          ch,
          contrast,
        );

        this.chars[i] = glyph;
        this.region[i] = reg;

        if (reg === CellRegion.Void || (glyph === ' ' && bgFactor < 0.01)) {
          this.hasBg[i] = 0;
          continue;
        }

        // Balance foreground glyph brightness vs. subtle terminal cell fill
        const fgScale =
          fillMode === 'void'
            ? fgBoost * 1.24
            : fillMode === 'veil'
              ? fgBoost * 1.16
              : reg === CellRegion.Sclera || reg === CellRegion.Mantle || reg === CellRegion.Lid
                ? 0.76
                : 1.32;
        const fgAdd = fillMode === 'void' ? 14 : fillMode === 'veil' ? 8 : 6;
        const bgScale = fillMode === 'void' ? 0 : fillMode === 'veil' ? bgFactor : bgFactor * 2.7;

        const o = i * 3;
        transformColor(R * fgScale + fgAdd, G * fgScale + fgAdd, B * fgScale + fgAdd, colorMode, reg, c, row, false, tmpFg);
        this.fg[o] = tmpFg[0];
        this.fg[o + 1] = tmpFg[1];
        this.fg[o + 2] = tmpFg[2];

        if (bgScale > 0.025 && isBody) {
          const br = lerp(voidBg[0], R, clamp(bgScale, 0, 0.92));
          const bg = lerp(voidBg[1], G, clamp(bgScale, 0, 0.92));
          const bb = lerp(voidBg[2], B, clamp(bgScale, 0, 0.92));
          transformColor(br, bg, bb, colorMode, reg, c, row, true, tmpBg);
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

  /** Fast Canvas 2D draw respecting true monospace terminal cell layout. */
  draw(ctx: CanvasRenderingContext2D, view: RenderView, config: EyeConfig) {
    const { cols, rows } = this;
    const vbg = COLOR_MODES[config.colorMode].voidBg;
    ctx.fillStyle = `rgb(${vbg[0]},${vbg[1]},${vbg[2]})`;
    ctx.fillRect(0, 0, view.w, view.h);

    // Subtle cell background pass (skipped completely in pure 'void' ASCII mode)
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

    // Crisp ASCII foreground pass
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

  /** Plain ASCII text without ANSI escape codes. */
  toText(): string {
    const lines: string[] = [];
    for (let r = 0; r < this.rows; r++) {
      lines.push(this.chars.slice(r * this.cols, (r + 1) * this.cols).join(''));
    }
    return lines.join('\n');
  }

  /** Full ANSI frame (supports truecolor, ansi256, and ansi16). */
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
