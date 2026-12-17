import { useEffect, useRef } from 'react';
import type { EyeConfig } from '../eye/types';
import { renderThumbnailRGBA } from '../wasm/bridge';

interface EyeThumbnailProps {
  config: EyeConfig;
  width?: number;
  height?: number;
  className?: string;
}

const thumbCache = new Map<string, string>();

export function EyeThumbnail({ config, width = 128, height = 72, className = '' }: EyeThumbnailProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const key = `${config.anatomy}|${config.iris}|${config.organism}|${config.skin}|${config.emotion}|${config.lashColor}|${config.colorMode}|${config.backdrop}|${width}x${height}`;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cached = thumbCache.get(key);
    if (cached) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      img.src = cached;
      return;
    }

    const res = renderThumbnailRGBA(config, width, height);
    if (!res) return;
    canvas.width = res.w;
    canvas.height = res.h;
    const imgData = ctx.createImageData(res.w, res.h);
    imgData.data.set(res.rgba);
    ctx.putImageData(imgData, 0, 0);
    try {
      if (thumbCache.size > 48) thumbCache.clear();
      thumbCache.set(key, canvas.toDataURL('image/png'));
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={`block bg-[#080a0e] object-cover ${className}`}
    />
  );
}
