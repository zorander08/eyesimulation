import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { BACKDROPS, resolveBackdropRGB, type EyeController, type EyeTelemetry } from '../eye';

export interface EyeCanvasHandle {
  canvas: HTMLCanvasElement | null;
}

interface EyeCanvasProps {
  controller: EyeController;
  onTelemetry?: (t: EyeTelemetry) => void;
  className?: string;
}

/**
 * Thin Canvas2D host that blits pixel/ASCII buffers produced by the Rust/WASM engine.
 */
export const EyeCanvas = forwardRef<EyeCanvasHandle, EyeCanvasProps>(function EyeCanvas(
  { controller, onTelemetry, className = '' },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sizeRef = useRef({ w: 960, h: 600 });
  const zoomSmoothRef = useRef(controller.getConfig().zoom);
  const telemetryCbRef = useRef(onTelemetry);
  telemetryCbRef.current = onTelemetry;

  useImperativeHandle(ref, () => ({
    get canvas() {
      return canvasRef.current;
    },
  }));

  useEffect(() => {
    const host = hostRef.current!;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d', { alpha: false })!;
    const rect = host.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      sizeRef.current = { w: rect.width, h: rect.height };
    }

    const offCanvas = document.createElement('canvas');
    const offCtx = offCanvas.getContext('2d')!;
    let offImg: ImageData | null = null;
    let offW = 0;
    let offH = 0;

    const ensureOff = (w: number, h: number) => {
      if (offW !== w || offH !== h || !offImg) {
        offW = w;
        offH = h;
        offCanvas.width = w;
        offCanvas.height = h;
        offImg = offCtx.createImageData(w, h);
      }
      return offImg;
    };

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

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const elapsed = now - lastRender;
      if (elapsed < 14.5) return;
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
      zoomSmoothRef.current += (cfg.zoom - zoomSmoothRef.current) * (1 - Math.exp(-Math.min(0.05, dt) / 0.14));
      controller.setNearFocus(Math.min(1, Math.max(0, (zoomSmoothRef.current - 1) * 1.4)));

      const modeKey = `${cfg.renderMode}:${cfg.pixelMode}`;
      if (modeKey !== lastModeKey) {
        lastModeKey = modeKey;
        autoQuality = 1;
        accMs = 0;
        accFrames = 0;
      }

      const isPixel = cfg.renderMode === 'pixel';
      const base = isPixel ? Math.min(6.0, Math.max(2.6, w / 210)) : Math.min(7.4, Math.max(3.6, w / 184));
      const cellW = Math.max(isPixel ? 2.2 : 3.4, (base / Math.max(0.55, cfg.density)) * autoQuality);
      const cellH = isPixel ? cellW * 2.0 : cellW * 1.66;
      const cols = Math.max(24, Math.floor(w / cellW));
      const rows = Math.max(12, Math.floor(h / cellH));

      // Step simulation & shade inside Rust/WASM
      controller.stepAndShade(cols, rows, w, h, cellW, cellH, zoomSmoothRef.current, dt);

      const vbg = resolveBackdropRGB(cfg.colorMode, cfg.backdrop);
      const halo = BACKDROPS[cfg.backdrop]?.halo;
      ctx.fillStyle = `rgb(${vbg[0]},${vbg[1]},${vbg[2]})`;
      ctx.fillRect(0, 0, w, h);

      if (halo) {
        const [cx, cy] = controller.readCenter();
        const rad = Math.max(w, h) * 0.56;
        const grad = ctx.createRadialGradient(cx, cy, rad * 0.04, cx, cy, rad);
        grad.addColorStop(0, `rgba(${halo[0]},${halo[1]},${halo[2]},0.9)`);
        grad.addColorStop(0.55, `rgba(${halo[0]},${halo[1]},${halo[2]},0.22)`);
        grad.addColorStop(1, `rgba(${vbg[0]},${vbg[1]},${vbg[2]},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      let repCols = cols;
      let repRows = rows;

      if (isPixel) {
        const frame = controller.readPixelFrame();
        repCols = frame.pw;
        repRows = frame.ph;
        const img = ensureOff(frame.pw, frame.ph);
        img.data.set(frame.rgba);
        offCtx.putImageData(img, 0, 0);

        const dw = frame.pw * frame.stepX;
        const dh = frame.ph * frame.stepY;
        ctx.save();
        ctx.imageSmoothingEnabled = cfg.pixelMode === 'hd' && cfg.pixelSmoothing;
        if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(offCanvas, frame.ox, frame.oy, dw, dh);

        if (cfg.pixelGrid && frame.stepX >= 3.0) {
          ctx.strokeStyle = 'rgba(0,0,0,0.22)';
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          for (let c = 0; c <= frame.pw; c++) {
            const x = Math.round(frame.ox + c * frame.stepX) + 0.5;
            ctx.moveTo(x, frame.oy);
            ctx.lineTo(x, frame.oy + dh);
          }
          for (let r = 0; r <= frame.ph; r++) {
            const y = Math.round(frame.oy + r * frame.stepY) + 0.5;
            ctx.moveTo(frame.ox, y);
            ctx.lineTo(frame.ox + dw, y);
          }
          ctx.stroke();
        }
        ctx.restore();
      } else {
        const frame = controller.readAsciiFrame();
        repCols = frame.cols;
        repRows = frame.rows;
        const showBg = cfg.renderMode === 'fullcolor-ascii' || cfg.cellFill !== 'void';
        if (showBg) {
          const img = ensureOff(frame.cols, frame.rows);
          img.data.set(frame.bgRgba);
          offCtx.putImageData(img, 0, 0);
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(offCanvas, frame.ox, frame.oy, frame.cols * cellW, frame.rows * cellH);
          ctx.restore();
        }

        const fontSize = Math.max(5.5, cellH * 0.96);
        ctx.font = `500 ${fontSize.toFixed(1)}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        let lastKey = -1;
        const { chars, fg } = frame;
        for (let r = 0; r < frame.rows; r++) {
          const cy = frame.oy + (r + 0.54) * cellH;
          const rowOff = r * frame.cols;
          for (let c = 0; c < frame.cols; c++) {
            const i = rowOff + c;
            const cp = chars[i];
            if (cp === 32 || cp === 0) continue;
            const o = i * 3;
            const cr = fg[o];
            const cg = fg[o + 1];
            const cb = fg[o + 2];
            const key = (cr << 16) | (cg << 8) | cb;
            if (key !== lastKey) {
              ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
              lastKey = key;
            }
            ctx.fillText(String.fromCodePoint(cp), frame.ox + (c + 0.5) * cellW, cy);
          }
        }
      }

      const frameMs = performance.now() - tStart;
      fps += ((dt > 0 ? 1 / dt : 60) - fps) * 0.1;
      accMs += frameMs;
      accFrames++;

      if (accFrames >= 40) {
        const avg = accMs / accFrames;
        if (avg > 28 && autoQuality < 1.45) autoQuality *= 1.09;
        else if (avg < 12 && autoQuality > 1.0) autoQuality = Math.max(1.0, autoQuality / 1.06);
        accMs = 0;
        accFrames = 0;
      }

      if (now - lastStatAt > 180) {
        lastStatAt = now;
        const tel = controller.refreshTelemetry(Math.min(60, Math.round(fps)), frameMs, repCols, repRows);
        telemetryCbRef.current?.(tel);
      }
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [controller]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const rect = hostRef.current?.getBoundingClientRect();
      if (!rect || rect.width < 10 || rect.height < 10) return;
      const nx = (e.clientX - (rect.left + rect.width * 0.5)) / (rect.width * 0.5);
      const ny = (e.clientY - (rect.top + rect.height * 0.5)) / (rect.height * 0.5);
      controller.noticePointer(Math.max(-1.05, Math.min(1.05, nx)), Math.max(-1.05, Math.min(1.05, ny)));
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [controller]);

  const eff = controller.getEffectiveConfig();
  const vbg = resolveBackdropRGB(eff.colorMode, eff.backdrop);

  return (
    <div
      ref={hostRef}
      style={{ backgroundColor: `rgb(${vbg[0]},${vbg[1]},${vbg[2]})` }}
      className={`relative select-none overflow-hidden cursor-crosshair ${className}`}
      onClick={(e) => {
        const rect = hostRef.current!.getBoundingClientRect();
        const nx = (e.clientX - (rect.left + rect.width * 0.5)) / (rect.width * 0.5);
        const ny = (e.clientY - (rect.top + rect.height * 0.5)) / (rect.height * 0.5);
        if (Math.hypot(nx * 1.4, ny) < 0.22) {
          controller.poke();
        } else {
          controller.setTarget(nx, ny, { duration: 2.2 });
          controller.dilate(0.16);
        }
      }}
      onWheel={(e) => {
        const cur = controller.getConfig().zoom;
        controller.setConfig({ zoom: cur - e.deltaY * 0.0009 });
      }}
      onDoubleClick={() => controller.setConfig({ zoom: 1.0 })}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_120px_rgba(0,0,0,0.48)]" />
    </div>
  );
});
