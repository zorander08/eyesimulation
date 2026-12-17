import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { resolveVoidBg } from '../eye/config';
import type { EyeController } from '../eye/controller';
import { clearGlyphAtlasCache } from '../eye/glyphAtlas';
import type { EyeRenderer } from '../eye/renderer';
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
 * Self-contained canvas host powered by the Rust WebAssembly renderer.
 * Fixes the 120Hz/144Hz half-speed delta-time bug and renders full ASCII & Pixel RGB
 * frames via a single `putImageData` blit per frame.
 */
export const EyeCanvas = forwardRef<EyeCanvasHandle, EyeCanvasProps>(function EyeCanvas(
  { controller, powered = true, interactive = true, onTelemetry, className = '' },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sizeRef = useRef({ w: 960, h: 580 });
  const zoomSmoothRef = useRef(controller.getConfig().zoom);
  const poweredRef = useRef(powered);
  poweredRef.current = powered;
  const telemetryCbRef = useRef(onTelemetry);
  telemetryCbRef.current = onTelemetry;

  useImperativeHandle(ref, () => ({
    renderer: controller.renderer,
    get canvas() {
      return canvasRef.current;
    },
  }));

  useEffect(() => {
    const host = hostRef.current!;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d', { alpha: false })!;
    const renderer = controller.renderer;

    const ro = new ResizeObserver(([entry]) => {
      sizeRef.current = { w: entry.contentRect.width, h: entry.contentRect.height };
    });
    ro.observe(host);

    // Refresh the pre-rasterized glyph atlas once JetBrains Mono finishes loading
    let alive = true;
    document.fonts
      ?.load('500 12px "JetBrains Mono"')
      .then(() => {
        if (!alive) return;
        clearGlyphAtlasCache();
        renderer.fontGen += 1;
      })
      .catch(() => undefined);

    let raf = 0;
    let lastRender = performance.now();
    let wasPowered = poweredRef.current;
    let autoQuality = 1;
    let accMs = 0;
    let accFrames = 0;
    let lastStatAt = 0;
    let fps = 60;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!poweredRef.current) {
        wasPowered = false;
        return;
      }
      if (!wasPowered) {
        wasPowered = true;
        lastRender = now;
        return;
      }

      // Support smooth 60/120/144Hz monitors without ever dropping delta time
      const dt = Math.min(0.05, Math.max(0.0005, (now - lastRender) / 1000));
      if (dt < 0.0038) return; // cap at ~260Hz to avoid burning CPU on uncapped timers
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
      zoomSmoothRef.current += (cfg.zoom - zoomSmoothRef.current) * (1 - Math.exp(-dt / 0.16));
      controller.setNearFocus(Math.min(1, Math.max(0, (zoomSmoothRef.current - 1) * 1.4)));

      controller.step(dt);

      const isPixel = cfg.renderStyle === 'pixel';
      const rawCellW = isPixel
        ? Math.min(6.4, Math.max(4.2, w / 196))
        : Math.min(7.8, Math.max(5.5, w / 188));
      const baseCellW = rawCellW * cfg.density * autoQuality;
      const cellH = baseCellW * (isPixel ? 1.88 : 1.64);
      const cols = Math.max(24, Math.floor(w / baseCellW));
      const rows = Math.max(12, Math.floor(h / cellH));
      const view = { w, h, cellW: baseCellW, cellH, zoom: zoomSmoothRef.current };

      renderer.shade(cols, rows, view, cfg);
      renderer.draw(ctx, view, cfg, dpr);

      const frameMs = performance.now() - tStart;
      fps += (1 / dt - fps) * 0.08;
      accMs += frameMs;
      accFrames++;

      if (accFrames >= 45) {
        const avg = accMs / accFrames;
        if (avg > 28 && autoQuality < 1.55) autoQuality *= 1.1;
        else if (avg < 10 && autoQuality > 1.0) autoQuality = Math.max(1.0, autoQuality / 1.08);
        accMs = 0;
        accFrames = 0;
      }

      if (now - lastStatAt > 200) {
        lastStatAt = now;
        controller.recordFrameStats(Math.round(fps), frameMs);
        telemetryCbRef.current?.(controller.getTelemetry());
      }
    };

    raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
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

  // Non-passive wheel listener so zooming never triggers accidental scroll bounce
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !interactive) return;
    const onWheel = (e: WheelEvent) => {
      if (!poweredRef.current) return;
      e.preventDefault();
      const cur = controller.getConfig().zoom;
      controller.setConfig({ zoom: cur - e.deltaY * 0.001 }, true);
    };
    host.addEventListener('wheel', onWheel, { passive: false });
    return () => host.removeEventListener('wheel', onWheel);
  }, [controller, interactive]);

  const vbg = resolveVoidBg(controller.getEffectiveConfig());

  return (
    <div
      ref={hostRef}
      style={{ backgroundColor: `rgb(${vbg[0]},${vbg[1]},${vbg[2]})` }}
      className={`relative overflow-hidden select-none ${interactive ? 'cursor-crosshair' : ''} ${className}`}
      onClick={(e) => {
        if (!interactive || !powered || e.detail > 1) return;
        const rect = hostRef.current!.getBoundingClientRect();
        const nx = (e.clientX - (rect.left + rect.width * 0.5)) / (rect.width * 0.5);
        const ny = (e.clientY - (rect.top + rect.height * 0.5)) / (rect.height * 0.5);
        if (Math.hypot(nx * 1.45, ny) < 0.24) {
          controller.poke();
          controller.log('глаз резко моргнул и отдёрнулся.');
        } else {
          controller.setTarget(nx, ny, { duration: 2.2 });
          controller.dilate(0.18);
        }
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
