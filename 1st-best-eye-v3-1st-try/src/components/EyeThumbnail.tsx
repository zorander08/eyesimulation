import { useEffect, useState } from 'react';
import {
  drawAsciiGrid,
  getThumbnailHandle,
  initWasm,
  type EmotionId,
  type EyeConfig,
} from '../eye';

const thumbCache = new Map<string, string>();
const MAX_CACHE = 180;

let offCanvas: HTMLCanvasElement | null = null;
function getOffCanvas(w: number, h: number): HTMLCanvasElement {
  if (!offCanvas) offCanvas = document.createElement('canvas');
  if (offCanvas.width !== w || offCanvas.height !== h) {
    offCanvas.width = w;
    offCanvas.height = h;
  }
  return offCanvas;
}

export function EyeThumbnail({
  config,
  emotion,
  cacheKey,
  width = 184,
  height = 96,
  cellW = 4.2,
  zoom = 1.24,
  className = '',
  alt = '',
}: {
  config: EyeConfig;
  emotion?: EmotionId;
  cacheKey: string;
  width?: number;
  height?: number;
  cellW?: number;
  zoom?: number;
  className?: string;
  alt?: string;
}) {
  const [src, setSrc] = useState<string | null>(() => thumbCache.get(cacheKey) ?? null);

  useEffect(() => {
    const cached = thumbCache.get(cacheKey);
    if (cached) {
      setSrc(cached);
      return;
    }
    let cancelled = false;
    initWasm().then((exports) => {
      if (cancelled) return;
      const hit = thumbCache.get(cacheKey);
      if (hit) {
        setSrc(hit);
        return;
      }
      const handle = getThumbnailHandle(exports);
      handle.syncConfig({
        ...config,
        pixelSmoothing: false, // crisp & instant thumbnails
        pixelDither: false,
      });
      const canvas = getOffCanvas(width, height);
      const ctx = canvas.getContext('2d', { alpha: false })!;
      if (config.renderMode === 'pixel') {
        const rgba = handle.renderStaticPixel(width, height, zoom, emotion);
        const img = ctx.createImageData(width, height);
        img.data.set(rgba);
        ctx.putImageData(img, 0, 0);
      } else {
        const cw = Math.max(3.2, cellW);
        const ch = cw * 1.9;
        const cols = Math.max(16, Math.floor(width / cw));
        const rows = Math.max(8, Math.floor(height / ch));
        const grid = handle.renderStaticAscii(cols, rows, cw, ch, zoom, emotion);
        drawAsciiGrid(ctx, width, height, cols, rows, cw, ch, grid);
      }
      const url = canvas.toDataURL('image/png');
      if (thumbCache.size >= MAX_CACHE) {
        const firstKey = thumbCache.keys().next().value;
        if (firstKey !== undefined) thumbCache.delete(firstKey);
      }
      thumbCache.set(cacheKey, url);
      setSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [cacheKey, cellW, config, emotion, height, width, zoom]);

  return src ? (
    <img src={src} alt={alt} draggable={false} className={`block bg-[#060709] object-cover ${className}`} />
  ) : (
    <div className={`bg-[#090b10] ${className}`} />
  );
}
