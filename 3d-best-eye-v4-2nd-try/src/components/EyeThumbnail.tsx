import { useEffect, useRef } from 'react';
import type { AnatomyId, EmotionId } from '../eye/types';
import type { EyeController } from '../eye/wasmBridge';

export function EyeThumbnail({
  controller,
  anatomy,
  emotion,
  width = 128,
  height = 72,
  refreshKey = '',
  className = '',
}: {
  controller: EyeController;
  anatomy: AnatomyId;
  emotion?: EmotionId;
  width?: number;
  height?: number;
  refreshKey?: string;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const bytes = controller.renderThumbnail(width, height, anatomy, emotion);
    const img = ctx.createImageData(width, height);
    img.data.set(bytes);
    ctx.putImageData(img, 0, 0);
  }, [controller, anatomy, emotion, width, height, refreshKey]);

  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      className={`block h-full w-full object-cover ${className}`}
    />
  );
}
