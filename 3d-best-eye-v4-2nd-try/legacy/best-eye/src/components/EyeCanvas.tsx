import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { resolveBackdropRGB } from '../eye/palettes';
import { EyeRenderer } from '../eye/renderer';
import type { EyeController } from '../eye/controller';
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
 * Self-contained embeddable canvas host for UNCANNY EYE.
 * Can be mounted directly inside an external AI-agent shell and driven
 * exclusively through `EyeController`.
 */
export const EyeCanvas = forwardRef<EyeCanvasHandle, EyeCanvasProps>(function EyeCanvas(
  { controller, powered = true, interactive = true, onTelemetry, className = '' },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<EyeRenderer | null>(null);
  if (!rendererRef.current) rendererRef.current = new EyeRenderer();

  const sizeRef = useRef({ w: 960, h: 600 });
  const zoomSmoothRef = useRef(controller.getConfig().zoom);
  const poweredRef = useRef(powered);
  poweredRef.current = powered;
  const telemetryCbRef = useRef(onTelemetry);
  telemetryCbRef.current = onTelemetry;

  useImperativeHandle(ref, () => ({
    renderer: rendererRef.current!,
    get canvas() {
      return canvasRef.current;
    },
  }));

  useEffect(() => {
    const renderer = rendererRef.current!;
    controller.setExportHooks({
      toANSI: (mode) => renderer.toANSI(mode ?? controller.getConfig().colorMode),
      toText: () => renderer.toText(),
    });
    return () => controller.setExportHooks(null);
  }, [controller]);

  useEffect(() => {
    const host = hostRef.current!;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d', { alpha: false })!;
    const rect = host.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      sizeRef.current = { w: rect.width, h: rect.height };
    }

    let raf = 0;
    let lastRender = performance.now();
    let autoQuality = 1;
    let lastModeKey = '';
    let accMs = 0;
    let accFrames = 0;
    let lastStatAt = 0;
    let fps = 60;

    const ro = new ResizeObserver(([entry]) => {
      sizeRef.current = { w: entry.contentRect.width, h: entry.contentRect.height };
      autoQuality = 1;
      accMs = 0;
      accFrames = 0;
    });
    ro.observe(host);
    document.fonts?.load('500 10px "JetBrains Mono"').catch(() => undefined);

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!poweredRef.current) {
        lastRender = now;
        return;
      }
      const elapsed = now - lastRender;
      if (elapsed < 15.0) return;
      const dt = Math.min(0.1, elapsed / 1000);
      lastRender = now;

      const { w, h } = sizeRef.current;
      if (w < 40 || h < 40) return;

      const tStart = performance.now();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const cw = Math.round(w * dpr);
      const ch = Math.round(h * dpr);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cfg = controller.getEffectiveConfig();
      zoomSmoothRef.current +=
        (cfg.zoom - zoomSmoothRef.current) * (1 - Math.exp(-Math.min(0.05, dt) / 0.14));
      controller.animation.nearFocus = Math.min(1, Math.max(0, (zoomSmoothRef.current - 1) * 1.4));

      const pose = controller.step(dt);

      // Reset adaptive scaling when switching render engines or pixel sub-modes
      const modeKey = `${cfg.renderMode}:${cfg.pixelMode}`;
      if (modeKey !== lastModeKey) {
        lastModeKey = modeKey;
        autoQuality = 1;
        accMs = 0;
        accFrames = 0;
      }

      // Higher cfg.density = finer, denser cells/pixels (scales cleanly down to mobile widths)
      const isPixel = cfg.renderMode === 'pixel';
      const base = isPixel
        ? Math.min(6.2, Math.max(2.6, w / 200))
        : Math.min(7.4, Math.max(3.6, w / 184));
      const cellW = Math.max(isPixel ? 2.2 : 3.4, (base / Math.max(0.55, cfg.density)) * autoQuality);
      // In Pixel half-block mode, cellH = 2 * cellW yields crisp 1:1 square ▀/▄ sub-pixels!
      const cellH = isPixel ? cellW * 2.0 : cellW * 1.66;
      const cols = Math.max(24, Math.floor(w / cellW));
      const rows = Math.max(12, Math.floor(h / cellH));
      const view = { w, h, cellW, cellH, zoom: zoomSmoothRef.current };

      const renderer = rendererRef.current!;
      renderer.shade(cols, rows, view, pose, cfg);
      renderer.draw(ctx, view, cfg);

      const frameMs = performance.now() - tStart;
      fps += ((dt > 0 ? 1 / dt : 60) - fps) * 0.1;
      accMs += frameMs;
      accFrames++;

      // Gentle adaptive scaling on slow CPUs while preserving sharp detail on capable machines
      if (accFrames >= 45) {
        const avg = accMs / accFrames;
        if (avg > 28 && autoQuality < 1.45) autoQuality *= 1.09;
        else if (avg < 11 && autoQuality > 1.0) autoQuality = Math.max(1.0, autoQuality / 1.07);
        accMs = 0;
        accFrames = 0;
      }

      if (now - lastStatAt > 180) {
        lastStatAt = now;
        const repCols = isPixel ? renderer.pixW : renderer.cols;
        const repRows = isPixel ? renderer.pixH : renderer.rows;
        controller.recordFrameStats(pose, Math.min(60, Math.round(fps)), frameMs, repCols, repRows);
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
      // Softly clamp tracking when pointer moves inside the side inspector
      controller.noticePointer(Math.max(-1.05, Math.min(1.05, nx)), Math.max(-1.05, Math.min(1.05, ny)));
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [controller, interactive]);

  const eff = controller.getEffectiveConfig();
  const vbg = resolveBackdropRGB(eff.colorMode, eff.backdrop);

  return (
    <div
      ref={hostRef}
      style={{ backgroundColor: `rgb(${vbg[0]},${vbg[1]},${vbg[2]})` }}
      className={`relative select-none overflow-hidden ${interactive ? 'cursor-crosshair' : ''} ${className}`}
      onClick={(e) => {
        if (!interactive || !powered) return;
        const rect = hostRef.current!.getBoundingClientRect();
        const nx = (e.clientX - (rect.left + rect.width * 0.5)) / (rect.width * 0.5);
        const ny = (e.clientY - (rect.top + rect.height * 0.5)) / (rect.height * 0.5);
        if (Math.hypot(nx * 1.4, ny) < 0.22) {
          controller.poke();
        } else {
          controller.setTarget(nx, ny, { duration: 2.2 });
          controller.animation.dilate(0.16);
        }
      }}
      onWheel={(e) => {
        if (!interactive || !powered) return;
        const cur = controller.getConfig().zoom;
        controller.setConfig({ zoom: cur - e.deltaY * 0.0009 }, true);
      }}
      onDoubleClick={() => {
        if (!interactive || !powered) return;
        controller.setConfig({ zoom: 1.0 }, true);
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      {/* Subtle atmospheric edge vignette */}
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_120px_rgba(0,0,0,0.48)]" />
    </div>
  );
});
