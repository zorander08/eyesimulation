import type { RGB } from './types';

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const smoother = (t: number) => {
  t = clamp(t, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const gauss = (x: number, s: number) =>
  x > 3.1 * s || x < -3.1 * s ? 0 : Math.exp(-(x * x) / (s * s));
export const h2 = (a: number, b: number) => Math.sqrt(a * a + b * b);
export const expApproach = (cur: number, target: number, dt: number, tau: number) =>
  cur + (target - cur) * (1 - Math.exp(-dt / Math.max(0.008, tau)));

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** Approximate zero-mean gaussian in -1..1 */
export const randGauss = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1;

export function hash2(x: number, y: number): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function vnoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  return lerp(
    lerp(hash2(ix, iy), hash2(ix + 1, iy), sx),
    lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), sx),
    sy,
  );
}

export function fbm2(x: number, y: number): number {
  return vnoise(x, y) * 0.65 + vnoise(x * 2.13 + 13.7, y * 2.13 + 7.1) * 0.35;
}

export function fbm3(x: number, y: number): number {
  return (
    vnoise(x, y) * 0.56 +
    vnoise(x * 2.07 + 13.7, y * 2.07 + 7.1) * 0.29 +
    vnoise(x * 4.21 + 29.3, y * 4.21 + 19.4) * 0.15
  );
}

export function mulberry(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967295;
  };
}

/** 4x4 Bayer ordered dithering threshold in 0..1 */
const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
].map((v) => (v + 0.5) / 16);

export const bayer4 = (x: number, y: number) => BAYER4[((y & 3) << 2) | (x & 3)];

export function hexToRgb(hex: string, fallback: RGB = [6, 7, 9]): RGB {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) ? fallback : [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) ? fallback : [r, g, b];
  }
  return fallback;
}

/** Distance from point (px, py) to cubic/quadratic segment approximation (p0->p1) */
export function distSqToSegment(px: number, py: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-8) return (px - x0) * (px - x0) + (py - y0) * (py - y0);
  const t = clamp(((px - x0) * dx + (py - y0) * dy) / l2, 0, 1);
  const qx = x0 + t * dx;
  const qy = y0 + t * dy;
  return (px - qx) * (px - qx) + (py - qy) * (py - qy);
}
