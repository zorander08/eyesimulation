import { memo, useEffect, useState } from 'react';
import { buildStaticPose } from '../eye/emotions';
import { EyeRenderer } from '../eye/renderer';
import type { EyeConfig } from '../eye/types';

interface EyeThumbnailProps {
  config: EyeConfig;
  cacheKey: string;
  width?: number;
  height?: number;
  /** Optional cell width override (smaller = finer thumbnail) */
  cellW?: number;
  zoom?: number;
  className?: string;
  alt?: string;
}

let sharedRenderer: EyeRenderer | null = null;
let sharedCanvas: HTMLCanvasElement | null = null;
const thumbCache = new Map<string, string>();
const pendingQueue: Array<() => void> = [];
let queueScheduled = false;

function pumpQueue() {
  queueScheduled = false;
  const start = performance.now();
  while (pendingQueue.length > 0 && performance.now() - start < 22) {
    const job = pendingQueue.shift();
    job?.();
  }
  if (pendingQueue.length > 0) {
    queueScheduled = true;
    setTimeout(pumpQueue, 4);
  }
}

function enqueue(job: () => void) {
  pendingQueue.push(job);
  if (!queueScheduled) {
    queueScheduled = true;
    setTimeout(pumpQueue, 0);
  }
}

function renderThumbDataUrl(
  config: EyeConfig,
  width: number,
  height: number,
  cellWOverride?: number,
  zoom = 1.18,
): string {
  if (!sharedRenderer) sharedRenderer = new EyeRenderer();
  if (!sharedCanvas) sharedCanvas = document.createElement('canvas');
  sharedCanvas.width = width;
  sharedCanvas.height = height;
  const ctx = sharedCanvas.getContext('2d', { alpha: false });
  if (!ctx) return '';

  const isPixel = config.renderMode === 'pixel';
  const cw = cellWOverride ?? (isPixel ? 2.2 : 3.8);
  const ch = isPixel ? cw * 2.0 : cw * 1.62;
  const cols = Math.max(16, Math.floor(width / cw));
  const rows = Math.max(8, Math.floor(height / ch));
  const pose = buildStaticPose(config);
  const view = { w: width, h: height, cellW: cw, cellH: ch, zoom };

  sharedRenderer.shade(cols, rows, view, pose, config);
  sharedRenderer.draw(ctx, view, config);
  return sharedCanvas.toDataURL('image/png');
}

/**
 * Real engine-rendered, lazily-queued & cached preview thumbnail.
 * Displays the authentic geometry, emotion, and rendering style without freezing the live loop.
 */
export const EyeThumbnail = memo(function EyeThumbnail({
  config,
  cacheKey,
  width = 220,
  height = 108,
  cellW,
  zoom = 1.18,
  className = '',
  alt = '',
}: EyeThumbnailProps) {
  const fullKey = `${cacheKey}|${width}x${height}|${cellW ?? 'a'}|${zoom}`;
  const [src, setSrc] = useState<string | null>(() => thumbCache.get(fullKey) ?? null);

  useEffect(() => {
    const cached = thumbCache.get(fullKey);
    if (cached) {
      setSrc(cached);
      return;
    }
    setSrc(null);
    let cancelled = false;
    enqueue(() => {
      if (cancelled) return;
      const url = renderThumbDataUrl(config, width, height, cellW, zoom);
      if (thumbCache.size > 160) {
        const first = thumbCache.keys().next().value;
        if (first) thumbCache.delete(first);
      }
      thumbCache.set(fullKey, url);
      if (!cancelled) setSrc(url);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullKey]);

  return (
    <div className={`relative overflow-hidden bg-[#060709] ${className}`}>
      {src ? (
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="block h-full w-full object-cover transition-opacity duration-200"
        />
      ) : (
        <div className="h-full w-full animate-pulse bg-white/[0.03]" />
      )}
    </div>
  );
});
