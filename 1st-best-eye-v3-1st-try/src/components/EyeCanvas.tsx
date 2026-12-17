import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import {
  drawAsciiGrid,
  initWasm,
  WasmEyeHandle,
  type ColorModeId,
  type EyeController,
  type EyeTelemetry,
} from '../eye';

export interface EyeCanvasHandle {
  canvas: HTMLCanvasElement | null;
  toANSI: (mode: ColorModeId) => string;
  toText: () => string;
}

interface EyeCanvasProps {
  controller: EyeController;
  onTelemetry?: (t: EyeTelemetry) => void;
  onReady?: () => void;
  className?: string;
}

export const EyeCanvas = forwardRef<EyeCanvasHandle, EyeCanvasProps>(function EyeCanvas(
  { controller, onTelemetry, onReady, className = '' },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<WasmEyeHandle | null>(null);
  const sizeRef = useRef({ w: 960, h: 600 });
  const zoomSmoothRef = useRef(controller.getConfig().zoom);
  const telemetryCbRef = useRef(onTelemetry);
  telemetryCbRef.current = onTelemetry;
  const readyCbRef = useRef(onReady);
  readyCbRef.current = onReady;

  useImperativeHandle(ref, () => ({
    get canvas() {
      return canvasRef.current;
    },
    toANSI: (mode) => handleRef.current?.exportAnsi(mode) ?? '',
    toText: () => handleRef.current?.exportText() ?? '',
  }));

  useEffect(() => {
    const host = hostRef.current!;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d', { alpha: false })!;
    const off = document.createElement('canvas');
    const offCtx = off.getContext('2d', { alpha: false })!;
    let imgData: ImageData | null = null;

    const rect = host.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      sizeRef.current = { w: rect.width, h: rect.height };
    }

    let disposed = false;
    let raf = 0;
    let lastNow = performance.now();
    let accMs = 0;
    let accFrames = 0;
    let lastStatAt = 0;
    let fps = 60;
    let autoScale = 1.0;

    const ro = new ResizeObserver(([entry]) => {
      sizeRef.current = {
        w: Math.max(64, entry.contentRect.width),
        h: Math.max(64, entry.contentRect.height),
      };
      autoScale = 1.0;
    });
    ro.observe(host);

    const onPointerMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
      const ny = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
      controller.noticeCursor(nx * 0.68, ny * 0.42);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const r = host.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width * 0.5)) / Math.max(1, r.width);
      const dy = (e.clientY - (r.top + r.height * 0.5)) / Math.max(1, r.height);
      if (dx * dx + dy * dy < 0.045) controller.poke();
      else controller.blink();
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cur = controller.getConfig().zoom;
      const next = Math.max(0.65, Math.min(1.9, cur * (e.deltaY < 0 ? 1.06 : 0.94)));
      controller.setConfig({ zoom: Number(next.toFixed(3)) });
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    initWasm().then((exports) => {
      if (disposed) return;
      const handle = new WasmEyeHandle(exports, 2026);
      handleRef.current = handle;
      controller.attachWasm(handle);
      controller.setExportHooks({
        toANSI: (mode) => handle.exportAnsi(mode ?? controller.getConfig().colorMode),
        toText: () => handle.exportText(),
      });
      readyCbRef.current?.();
      lastNow = performance.now();

      const loop = (now: number) => {
        if (disposed) return;
        raf = requestAnimationFrame(loop);

        const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
        lastNow = now;

        const cfg = controller.getEffectiveConfig();
        zoomSmoothRef.current += (cfg.zoom - zoomSmoothRef.current) * (1 - Math.exp(-dt * 12));
        const zoom = zoomSmoothRef.current;

        const { w, h } = sizeRef.current;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cw = Math.max(1, Math.round(w * dpr));
        const ch = Math.max(1, Math.round(h * dpr));
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const t0 = performance.now();
        const decayed = handle.step(dt);
        if (decayed) controller.onAutoDecayToNeutral();

        if (cfg.renderMode === 'pixel') {
          const isHd = cfg.pixelMode === 'hd';
          const baseScale = isHd ? 0.42 : 0.25;
          const resScale = baseScale * cfg.density * autoScale;
          const maxW = isHd ? 540 : 320;
          const pw = Math.max(64, Math.min(maxW, Math.round(w * resScale)));
          const ph = Math.max(40, Math.min(Math.round(maxW * 0.72), Math.round(h * resScale)));
          const rgba = handle.renderPixel(pw, ph, w, h, zoom);
          if (off.width !== pw || off.height !== ph || !imgData) {
            off.width = pw;
            off.height = ph;
            imgData = offCtx.createImageData(pw, ph);
          }
          imgData.data.set(rgba);
          offCtx.putImageData(imgData, 0, 0);
          ctx.imageSmoothingEnabled = isHd && cfg.pixelSmoothing;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(off, 0, 0, w, h);

          if (cfg.pixelGrid) {
            ctx.strokeStyle = 'rgba(0,0,0,0.22)';
            ctx.lineWidth = 0.7;
            const stepX = w / pw;
            const stepY = h / ph;
            if (stepX >= 3 && stepY >= 3) {
              ctx.beginPath();
              for (let x = stepX; x < w; x += stepX) {
                ctx.moveTo(x, 0);
                ctx.lineTo(x, h);
              }
              for (let y = stepY; y < h; y += stepY) {
                ctx.moveTo(0, y);
                ctx.lineTo(w, y);
              }
              ctx.stroke();
            }
          }
        } else {
          const cellW = Math.max(4.6, 7.6 / (cfg.density * Math.sqrt(autoScale)));
          const cellH = cellW * 1.92;
          const cols = Math.max(32, Math.min(240, Math.floor(w / cellW)));
          const rows = Math.max(14, Math.min(110, Math.floor(h / cellH)));
          const grid = handle.renderAscii(cols, rows, w, h, cellW, cellH, zoom);
          drawAsciiGrid(ctx, w, h, cols, rows, cellW, cellH, grid);
        }

        const frameMs = performance.now() - t0;
        accMs += frameMs;
        accFrames++;
        if (now - lastStatAt > 220 && accFrames > 0) {
          const avgMs = accMs / accFrames;
          fps = fps * 0.7 + (1000 / Math.max(16.6, dt * 1000)) * 0.3;
          // Gentle adaptive resolution scaling to stay smooth on lower-power devices
          if (avgMs > 22 && autoScale > 0.62) autoScale = Math.max(0.62, autoScale * 0.92);
          else if (avgMs < 11 && autoScale < 1.0) autoScale = Math.min(1.0, autoScale * 1.04);

          const tel = handle.getTelemetry(fps, avgMs);
          controller.updateTelemetry(tel);
          telemetryCbRef.current?.(tel);
          accMs = 0;
          accFrames = 0;
          lastStatAt = now;
        }
      };

      raf = requestAnimationFrame(loop);
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('wheel', onWheel);
      controller.setExportHooks(null);
      controller.attachWasm(null);
      handleRef.current?.dispose();
      handleRef.current = null;
    };
  }, [controller]);

  return (
    <div ref={hostRef} className={`relative select-none overflow-hidden ${className}`}>
      <canvas ref={canvasRef} className="block h-full w-full cursor-crosshair" />
    </div>
  );
});
