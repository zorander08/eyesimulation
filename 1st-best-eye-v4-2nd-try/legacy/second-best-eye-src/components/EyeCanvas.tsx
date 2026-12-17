import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { EyeController } from '../eye/controller';
import { resolveVoidBg } from '../eye/palettes';
import { EyeRenderer } from '../eye/renderer';
import type { EyeTelemetry } from '../eye/types';

export interface EyeCanvasHandle {
  renderer: EyeRenderer;
  canvas: HTMLCanvasElement | null;
}

interface EyeCanvasProps {
  controller: EyeController;
  powered?: boolean;
  interactive?: boolean;
  onTelemetry?: (t: EyeTelemetry) => void;
  className?: string;
}

/**
 * Self-contained embeddable canvas host for UNCANNY EYE v3.0.
 * Can be mounted directly inside an external AI agent shell and driven
 * exclusively through `EyeController`.
 */
export const EyeCanvas = forwardRef<EyeCanvasHandle, EyeCanvasProps>(function EyeCanvas(
  { controller, powered = true, interactive = true, onTelemetry, className = '' },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef(new EyeRenderer());
  const sizeRef = useRef({ w: 960, h: 580 });
  const zoomSmoothRef = useRef(controller.getConfig().zoom);
  const poweredRef = useRef(powered);
  poweredRef.current = powered;
  const telemetryCbRef = useRef(onTelemetry);
  telemetryCbRef.current = onTelemetry;

  useImperativeHandle(ref, () => ({
    renderer: rendererRef.current,
    get canvas() {
      return canvasRef.current;
    },
  }));

  useEffect(() => {
    const host = hostRef.current!;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d', { alpha: false })!;
    const ro = new ResizeObserver(([entry]) => {
      sizeRef.current = { w: entry.contentRect.width, h: entry.contentRect.height };
    });
    ro.observe(host);
    document.fonts?.load('500 10px "JetBrains Mono"').catch(() => undefined);

    let raf = 0;
    let last = performance.now();
    let lastRender = 0;
    let autoQuality = 1;
    let accMs = 0;
    let accFrames = 0;
    let lastStatAt = 0;
    let fps = 60;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!poweredRef.current || now - lastRender < 15.0) {
        last = now;
        return;
      }
      const dt = (now - last) / 1000;
      last = now;
      lastRender = now;

      const { w, h } = sizeRef.current;
      if (w < 40 || h < 40) return;

      const tStart = performance.now();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const cw = Math.round(w * dpr);
      const ch = Math.round(h * dpr);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cfg = controller.getEffectiveConfig();
      zoomSmoothRef.current += (cfg.zoom - zoomSmoothRef.current) * (1 - Math.exp(-Math.min(0.05, dt) / 0.16));
      controller.animation.nearFocus = Math.min(1, Math.max(0, (zoomSmoothRef.current - 1) * 1.4));

      const pose = controller.step(dt);

      const isPixel = cfg.renderStyle === 'pixel';
      // Authentic monospace terminal cell proportions (~1 : 1.64 ASCII; ~1 : 1.88 pixel so half-block ▀ is ~square!)
      const rawCellW = isPixel
        ? Math.min(6.4, Math.max(4.4, w / 192))
        : Math.min(7.8, Math.max(5.5, w / 188));
      const baseCellW = rawCellW * cfg.density * autoQuality;
      const cellH = baseCellW * (isPixel ? 1.88 : 1.64);
      const cols = Math.max(24, Math.floor(w / baseCellW));
      const rows = Math.max(12, Math.floor(h / cellH));
      const view = { w, h, cellW: baseCellW, cellH, zoom: zoomSmoothRef.current };

      const renderer = rendererRef.current;
      renderer.shade(cols, rows, view, pose, cfg);
      renderer.draw(ctx, view, cfg);

      const frameMs = performance.now() - tStart;
      fps += ((dt > 0 ? 1 / dt : 60) - fps) * 0.08;
      accMs += frameMs;
      accFrames++;

      // Adaptive cell scaling keeps motion smooth on all devices
      if (accFrames >= 45) {
        const avg = accMs / accFrames;
        if (avg > 28 && autoQuality < 1.55) autoQuality *= 1.1;
        else if (avg < 12 && autoQuality > 1.0) autoQuality = Math.max(1.0, autoQuality / 1.08);
        accMs = 0;
        accFrames = 0;
      }

      if (now - lastStatAt > 200) {
        lastStatAt = now;
        controller.recordFrameStats(pose, Math.min(60, Math.round(fps)), frameMs, cols, rows);
        telemetryCbRef.current?.(controller.getTelemetry());
      }
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [controller]);

  useEffect(() => {
    if (!interactive) return;
    const onMove = (e: PointerEvent) => {
      const rect = hostRef.current?.getBoundingClientRect();
      if (!rect || rect.width < 10 || rect.height < 10) return;
      const nx = (e.clientX - (rect.left + rect.width * 0.5)) / (rect.width * 0.5);
      const ny = (e.clientY - (rect.top + rect.height * 0.5)) / (rect.height * 0.5);
      controller.noticePointer(nx, ny);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [controller, interactive]);

  const vbg = resolveVoidBg(controller.getEffectiveConfig());

  return (
    <div
      ref={hostRef}
      style={{ backgroundColor: `rgb(${vbg[0]},${vbg[1]},${vbg[2]})` }}
      className={`relative overflow-hidden select-none ${interactive ? 'cursor-crosshair' : ''} ${className}`}
      onClick={(e) => {
        if (!interactive || !powered) return;
        const rect = hostRef.current!.getBoundingClientRect();
        const nx = (e.clientX - (rect.left + rect.width * 0.5)) / (rect.width * 0.5);
        const ny = (e.clientY - (rect.top + rect.height * 0.5)) / (rect.height * 0.5);
        if (Math.hypot(nx * 1.45, ny) < 0.24) {
          controller.poke();
          controller.log('глаз резко моргнул и отдёрнулся.');
        } else {
          controller.setTarget(nx, ny, { duration: 2.2 });
          controller.animation.dilate(0.18);
        }
      }}
      onWheel={(e) => {
        if (!interactive || !powered) return;
        const cur = controller.getConfig().zoom;
        controller.setConfig({ zoom: cur - e.deltaY * 0.001 }, true);
      }}
      onDoubleClick={() => {
        if (!interactive || !powered) return;
        controller.setConfig({ zoom: 1.0 }, true);
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_120px_rgba(0,0,0,0.58)]" />
    </div>
  );
});
