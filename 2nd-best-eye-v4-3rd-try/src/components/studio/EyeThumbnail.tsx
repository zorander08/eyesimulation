'use client';
import { memo, useEffect, useState } from 'react';
import type { AnatomyId, ColorModeId, EmotionId, EyeController, PupilShapeMode } from '@/eye';

interface EyeThumbnailProps {
  controller: EyeController;
  anatomy: AnatomyId;
  emotion?: EmotionId;
  iris?: string;
  organism?: string;
  skin?: string;
  colorMode?: ColorModeId;
  pupilShape?: PupilShapeMode;
  width?: number;
  height?: number;
  zoom?: number;
  className?: string;
  alt?: string;
}

const thumbCache = new Map<string, string>();
let sharedCanvas: HTMLCanvasElement | null = null;
const pendingQueue: Array<() => void> = [];
let scheduled = false;

function pumpQueue() {
  scheduled = false;
  const start = performance.now();
  while (pendingQueue.length > 0 && performance.now() - start < 20) {
    pendingQueue.shift()?.();
  }
  if (pendingQueue.length > 0) {
    scheduled = true;
    setTimeout(pumpQueue, 6);
  }
}

function enqueue(job: () => void) {
  pendingQueue.push(job);
  if (!scheduled) {
    scheduled = true;
    setTimeout(pumpQueue, 0);
  }
}

/**
 * Lazily-queued & cached preview thumbnail rendered directly by the Rust/WASM engine.
 */
export const EyeThumbnail = memo(function EyeThumbnail({
  controller,
  anatomy,
  emotion = 'neutral',
  iris,
  organism,
  skin,
  colorMode = 'truecolor',
  pupilShape,
  width = 148,
  height = 80,
  zoom = 1.06,
  className = '',
  alt = '',
}: EyeThumbnailProps) {
  const key = `${anatomy}|${emotion}|${iris ?? ''}|${organism ?? ''}|${skin ?? ''}|${colorMode}|${pupilShape ?? ''}|${width}x${height}|${zoom}`;
  const [src, setSrc] = useState<string | null>(() => thumbCache.get(key) ?? null);

  useEffect(() => {
    const hit = thumbCache.get(key);
    if (hit) {
      setSrc(hit);
      return;
    }
    let cancelled = false;
    enqueue(() => {
      if (cancelled) return;
      const { w, h, rgba } = controller.renderPreviewRGBA({
        anatomy,
        emotion,
        iris,
        organism,
        skin,
        colorMode,
        pupilShape,
        width,
        height,
        zoom,
      });
      if (!sharedCanvas) sharedCanvas = document.createElement('canvas');
      sharedCanvas.width = w;
      sharedCanvas.height = h;
      const ctx = sharedCanvas.getContext('2d', { alpha: false });
      if (!ctx) return;
      ctx.putImageData(new ImageData(rgba, w, h), 0, 0);
      const url = sharedCanvas.toDataURL('image/png');
      if (thumbCache.size > 140) {
        const first = thumbCache.keys().next().value;
        if (first) thumbCache.delete(first);
      }
      thumbCache.set(key, url);
      if (!cancelled) setSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [anatomy, colorMode, controller, emotion, height, iris, key, organism, pupilShape, skin, width, zoom]);

  return (
    <div className={`relative overflow-hidden bg-[#060709] ${className}`}>
      {src ? (
        <img src={src} alt={alt} draggable={false} className="block h-full w-full object-cover" />
      ) : (
        <div className="h-full w-full animate-pulse bg-white/[0.03]" />
      )}
    </div>
  );
});
