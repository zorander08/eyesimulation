import { memo, useEffect, useState } from 'react';
import { loadEyeWasm, WasmEyeHandle } from '../wasm/bridge';
import type { EyeConfig } from '../wasm/types';
import { blitWasmFrame, createBlitScratch } from './EyeCanvas';

interface EyeThumbnailProps {
  config: EyeConfig;
  cacheKey: string;
  width?: number;
  height?: number;
  zoom?: number;
  className?: string;
  alt?: string;
}

let sharedHandle: WasmEyeHandle | null = null;
let sharedCanvas: HTMLCanvasElement | null = null;
let sharedScratch: ReturnType<typeof createBlitScratch> | null = null;
const thumbCache = new Map<string, string>();
const pendingQueue: Array<() => void> = [];
let queueScheduled = false;

function pumpQueue() {
  queueScheduled = false;
  const start = performance.now();
  while (pendingQueue.length > 0 && performance.now() - start < 18) {
    pendingQueue.shift()?.();
  }
  if (pendingQueue.length > 0) {
    queueScheduled = true;
    window.setTimeout(pumpQueue, 8);
  }
}

function enqueue(job: () => void) {
  pendingQueue.push(job);
  if (!queueScheduled) {
    queueScheduled = true;
    window.setTimeout(pumpQueue, 0);
  }
}

export const EyeThumbnail = memo(function EyeThumbnail({
  config,
  cacheKey,
  width = 160,
  height = 88,
  zoom = 1.15,
  className = '',
  alt = '',
}: EyeThumbnailProps) {
  const [src, setSrc] = useState<string | null>(() => thumbCache.get(cacheKey) ?? null);

  useEffect(() => {
    const cached = thumbCache.get(cacheKey);
    if (cached) {
      setSrc(cached);
      return;
    }
    let cancelled = false;
    loadEyeWasm().then((ex) => {
      if (cancelled) return;
      enqueue(() => {
        if (cancelled) return;
        const again = thumbCache.get(cacheKey);
        if (again) {
          setSrc(again);
          return;
        }
        if (!sharedHandle) sharedHandle = new WasmEyeHandle(ex, 1977);
        if (!sharedCanvas) sharedCanvas = document.createElement('canvas');
        if (!sharedScratch) sharedScratch = createBlitScratch();
        sharedCanvas.width = width;
        sharedCanvas.height = height;
        const ctx = sharedCanvas.getContext('2d', { alpha: false });
        if (!ctx) return;

        const isPixel = config.renderMode === 'pixel';
        const cw = isPixel ? 1.8 : 3.8;
        const ch = isPixel ? cw * 2.0 : cw * 1.62;
        const cols = Math.max(16, Math.floor(width / cw));
        const rows = Math.max(8, Math.floor(height / ch));
        sharedHandle.syncConfig(config, 0);
        sharedHandle.renderStatic(cols, rows, width, height, cw, ch, zoom, config.emotion);
        blitWasmFrame(ctx, sharedHandle, width, height, cw, ch, config, sharedScratch);
        const url = sharedCanvas.toDataURL('image/png');
        if (thumbCache.size > 96) thumbCache.clear();
        thumbCache.set(cacheKey, url);
        if (!cancelled) setSrc(url);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [cacheKey, config, height, width, zoom]);

  if (!src) {
    return <div className={`bg-[#090b10] ${className}`} aria-hidden="true" />;
  }
  return <img src={src} alt={alt} draggable={false} className={`block object-cover ${className}`} />;
});
