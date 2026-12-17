import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { loadEyeWasm, WasmEyeHandle } from '../wasm/bridge';
import { BACKDROP_LIST, resolveBackdropRGB } from '../wasm/catalog';
import type { EyeController } from '../wasm/controller';
import type { EyeConfig, EyeTelemetry } from '../wasm/types';

export interface EyeCanvasHandle {
  canvas: HTMLCanvasElement | null;
}

interface EyeCanvasProps {
  controller: EyeController;
  interactive?: boolean;
  onTelemetry?: (t: EyeTelemetry) => void;
  className?: string;
}

/** Shared helper that paints a rendered Rust WASM frame (Pixel RGB or ASCII) onto a 2D canvas. */
export function blitWasmFrame(
  ctx: CanvasRenderingContext2D,
  handle: WasmEyeHandle,
  w: number,
  h: number,
  cellW: number,
  cellH: number,
  cfg: EyeConfig,
  scratch: {
    offCanvas: HTMLCanvasElement;
    offCtx: CanvasRenderingContext2D;
    offImg: ImageData | null;
    bgCanvas: HTMLCanvasElement;
    bgCtx: CanvasRenderingContext2D;
    bgImg: ImageData | null;
  },
) {
  const vbg = resolveBackdropRGB(cfg.colorMode, cfg.backdrop);
  const halo = BACKDROP_LIST.find((b) => b.id === cfg.backdrop)?.halo ?? null;
  ctx.fillStyle = `rgb(${vbg[0]},${vbg[1]},${vbg[2]})`;
  ctx.fillRect(0, 0, w, h);

  const meta = handle.getFrameMeta();

  if (halo && !handle.lastIsPixel) {
    const rad = Math.max(w, h) * 0.56;
    const grad = ctx.createRadialGradient(meta.cx, meta.cy, rad * 0.04, meta.cx, meta.cy, rad);
    grad.addColorStop(0, `rgba(${halo[0]},${halo[1]},${halo[2]},0.9)`);
    grad.addColorStop(0.55, `rgba(${halo[0]},${halo[1]},${halo[2]},0.2)`);
    grad.addColorStop(1, `rgba(${vbg[0]},${vbg[1]},${vbg[2]},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  if (handle.lastIsPixel) {
    const pw = handle.pixW;
    const ph = handle.pixH;
    if (pw === 0 || ph === 0) return;
    if (scratch.offCanvas.width !== pw || scratch.offCanvas.height !== ph || !scratch.offImg) {
      scratch.offCanvas.width = pw;
      scratch.offCanvas.height = ph;
      scratch.offImg = scratch.offCtx.createImageData(pw, ph);
    }
    scratch.offImg.data.set(handle.getRgbaView());
    scratch.offCtx.putImageData(scratch.offImg, 0, 0);

    const dw = pw * meta.stepX;
    const dh = ph * meta.stepY;
    ctx.save();
    ctx.imageSmoothingEnabled = cfg.pixelMode === 'hd' ? cfg.pixelSmoothing : cfg.pixelSmoothing && meta.stepX >= 2.2;
    if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(scratch.offCanvas, meta.ox, meta.oy, dw, dh);

    if (cfg.pixelGrid && meta.stepX >= 3.0) {
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let c = 0; c <= pw; c++) {
        const x = Math.round(meta.ox + c * meta.stepX) + 0.5;
        ctx.moveTo(x, meta.oy);
        ctx.lineTo(x, meta.oy + dh);
      }
      for (let r = 0; r <= ph; r++) {
        const y = Math.round(meta.oy + r * meta.stepY) + 0.5;
        ctx.moveTo(meta.ox, y);
        ctx.lineTo(meta.ox + dw, y);
      }
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // ASCII / Unicode blit
  const cols = handle.cols;
  const rows = handle.rows;
  if (cols === 0 || rows === 0) return;
  const { chars, fg, bg, hasBg } = handle.getAsciiViews();
  const showBg = cfg.renderMode === 'fullcolor-ascii' || cfg.cellFill !== 'void';

  if (showBg) {
    if (scratch.bgCanvas.width !== cols || scratch.bgCanvas.height !== rows || !scratch.bgImg) {
      scratch.bgCanvas.width = cols;
      scratch.bgCanvas.height = rows;
      scratch.bgImg = scratch.bgCtx.createImageData(cols, rows);
    }
    const bd = scratch.bgImg.data;
    const n = cols * rows;
    for (let i = 0; i < n; i++) {
      const o4 = i * 4;
      if (hasBg[i]) {
        const o3 = i * 3;
        bd[o4] = bg[o3];
        bd[o4 + 1] = bg[o3 + 1];
        bd[o4 + 2] = bg[o3 + 2];
        bd[o4 + 3] = 255;
      } else {
        bd[o4 + 3] = 0;
      }
    }
    scratch.bgCtx.putImageData(scratch.bgImg, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(scratch.bgCanvas, meta.ox, meta.oy, cols * cellW, rows * cellH);
    ctx.restore();
  }

  const fontSize = Math.max(6, Math.round(cellH * 0.94));
  ctx.font = `500 ${fontSize}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let lastColor = '';
  for (let r = 0; r < rows; r++) {
    const py = meta.oy + (r + 0.52) * cellH;
    const ro = r * cols;
    for (let c = 0; c < cols; c++) {
      const i = ro + c;
      const cp = chars[i];
      if (cp === 32 || cp === 0) continue;
      const o3 = i * 3;
      const colStr = `rgb(${fg[o3]},${fg[o3 + 1]},${fg[o3 + 2]})`;
      if (colStr !== lastColor) {
        ctx.fillStyle = colStr;
        lastColor = colStr;
      }
      ctx.fillText(cp < 128 ? String.fromCharCode(cp) : String.fromCodePoint(cp), meta.ox + (c + 0.5) * cellW, py);
    }
  }
}

export function createBlitScratch() {
  const offCanvas = document.createElement('canvas');
  const bgCanvas = document.createElement('canvas');
  return {
    offCanvas,
    offCtx: offCanvas.getContext('2d')!,
    offImg: null as ImageData | null,
    bgCanvas,
    bgCtx: bgCanvas.getContext('2d')!,
    bgImg: null as ImageData | null,
  };
}

export const EyeCanvas = forwardRef<EyeCanvasHandle, EyeCanvasProps>(function EyeCanvas(
  { controller, interactive = true, onTelemetry, className = '' },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sizeRef = useRef({ w: 900, h: 600 });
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
    const scratch = createBlitScratch();

    const rect = host.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      sizeRef.current = { w: rect.width, h: rect.height };
    }

    let alive = true;
    let raf = 0;
    let wasmHandle: WasmEyeHandle | null = null;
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

    loadEyeWasm()
      .then((ex) => {
        if (!alive) return;
        wasmHandle = new WasmEyeHandle(ex, controller.getConfig().seed);
        controller.attachWasm(wasmHandle);
        lastRender = performance.now();

        const loop = (now: number) => {
          if (!alive || !wasmHandle) return;
          raf = requestAnimationFrame(loop);
          const elapsed = now - lastRender;
          if (elapsed < 14.0) return;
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
          const nearFocus = Math.min(1, Math.max(0, (zoomSmoothRef.current - 1) * 1.4));

          if (controller.consumeDirty() || nearFocus > 0.001) {
            wasmHandle.syncConfig(cfg, nearFocus);
          }

          const decayed = wasmHandle.step(dt);
          if (decayed) controller.onAutoReturn();

          const modeKey = `${cfg.renderMode}:${cfg.pixelMode}`;
          if (modeKey !== lastModeKey) {
            lastModeKey = modeKey;
            autoQuality = 1;
            accMs = 0;
            accFrames = 0;
          }

          const isPixel = cfg.renderMode === 'pixel';
          const base = isPixel ? Math.min(6.0, Math.max(2.6, w / 215)) : Math.min(7.6, Math.max(3.8, w / 165));
          const cellW = Math.max(isPixel ? 2.2 : 3.6, (base / Math.max(0.55, cfg.density)) * autoQuality);
          const cellH = isPixel ? cellW * 2.0 : cellW * 1.66;
          const cols = Math.max(24, Math.floor(w / cellW));
          const rows = Math.max(12, Math.floor(h / cellH));

          wasmHandle.render(cols, rows, w, h, cellW, cellH, zoomSmoothRef.current);
          blitWasmFrame(ctx, wasmHandle, w, h, cellW, cellH, cfg, scratch);

          const frameMs = performance.now() - tStart;
          fps += ((dt > 0 ? 1 / dt : 60) - fps) * 0.1;
          accMs += frameMs;
          accFrames++;

          if (accFrames >= 45) {
            const avg = accMs / accFrames;
            if (avg > 24 && autoQuality < 1.5) autoQuality *= 1.08;
            else if (avg < 9 && autoQuality > 1.0) autoQuality = Math.max(1.0, autoQuality / 1.07);
            accMs = 0;
            accFrames = 0;
          }

          if (now - lastStatAt > 180) {
            lastStatAt = now;
            telemetryCbRef.current?.(controller.updateTelemetry(Math.min(60, Math.round(fps)), frameMs));
          }
        };
        raf = requestAnimationFrame(loop);
      })
      .catch((err) => {
        controller.log(`Ошибка загрузки WASM: ${String(err)}`, 'error');
      });

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controller.attachWasm(null);
      wasmHandle?.dispose();
    };
  }, [controller]);

  useEffect(() => {
    if (!interactive) return;
    const onMove = (e: PointerEvent) => {
      const rect = hostRef.current?.getBoundingClientRect();
      if (!rect || rect.width < 10 || rect.height < 10) return;
      const nx = (e.clientX - (rect.left + rect.width * 0.5)) / (rect.width * 0.5);
      const ny = (e.clientY - (rect.top + rect.height * 0.5)) / (rect.height * 0.5);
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
        if (!interactive) return;
        const rect = hostRef.current!.getBoundingClientRect();
        const nx = (e.clientX - (rect.left + rect.width * 0.5)) / (rect.width * 0.5);
        const ny = (e.clientY - (rect.top + rect.height * 0.5)) / (rect.height * 0.5);
        if (Math.hypot(nx * 1.4, ny) < 0.22) {
          controller.poke();
        } else {
          controller.setTarget(nx, ny, { duration: 2.2 });
          controller.dilate(0.18);
        }
      }}
      onWheel={(e) => {
        if (!interactive) return;
        const cur = controller.getConfig().zoom;
        controller.setConfig({ zoom: cur - e.deltaY * 0.0009 }, true);
      }}
      onDoubleClick={() => {
        if (!interactive) return;
        controller.setConfig({ zoom: 1.0 }, true);
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_120px_rgba(0,0,0,0.48)]" />
    </div>
  );
});
