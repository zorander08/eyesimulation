import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { getWasmMemory, type EyeController } from '../eye/wasmBridge';
import type { EyeTelemetry } from '../eye/types';

export interface EyeCanvasHandle {
  canvas: HTMLCanvasElement | null;
}

interface EyeCanvasProps {
  controller: EyeController;
  onTelemetry: (t: EyeTelemetry) => void;
  className?: string;
}

export const EyeCanvas = forwardRef<EyeCanvasHandle, EyeCanvasProps>(function EyeCanvas(
  { controller, onTelemetry, className = '' },
  ref,
) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useImperativeHandle(ref, () => ({
    get canvas() {
      return canvasRef.current;
    },
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const offCanvas = document.createElement('canvas');
    const offCtx = offCanvas.getContext('2d', { alpha: false });
    let offImg: ImageData | null = null;

    let cssW = Math.max(300, wrap.clientWidth);
    let cssH = Math.max(200, wrap.clientHeight);
    let dpr = Math.min(2, window.devicePixelRatio || 1);

    const resize = () => {
      cssW = Math.max(240, wrap.clientWidth);
      cssH = Math.max(180, wrap.clientHeight);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    let rafId = 0;
    let lastTime = performance.now();
    let fpsAccum = 0;
    let fpsFrames = 0;
    let lastTelPush = 0;
    let smoothMs = 4;

    const ensureOff = (w: number, h: number) => {
      if (!offCtx) return;
      if (offCanvas.width !== w || offCanvas.height !== h || !offImg) {
        offCanvas.width = w;
        offCanvas.height = h;
        offImg = offCtx.createImageData(w, h);
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const t0 = performance.now();

      const cfg = controller.getConfig();
      const baseCellW = 6.2 / Math.max(0.55, cfg.density);
      const baseCellH = baseCellW * 1.66;
      const cols = Math.max(32, Math.min(220, Math.floor(cssW / baseCellW)));
      const rows = Math.max(16, Math.min(115, Math.floor(cssH / baseCellH)));

      controller.wasm.step(dt);
      controller.wasm.render(cssW, cssH, cols, rows);

      const mem = getWasmMemory().buffer;
      const isPixel = controller.wasm.is_pixel_mode();

      ctx.save();
      ctx.scale(dpr, dpr);

      if (isPixel && offCtx) {
        const pw = controller.wasm.pix_w();
        const ph = controller.wasm.pix_h();
        if (pw > 0 && ph > 0) {
          ensureOff(pw, ph);
          const ptr = controller.wasm.rgba_ptr();
          const len = controller.wasm.rgba_len();
          const view = new Uint8Array(mem, ptr, len);
          offImg!.data.set(view);
          offCtx.putImageData(offImg!, 0, 0);
          ctx.imageSmoothingEnabled = cfg.pixelSmoothing && cfg.pixelMode === 'hd';
          ctx.drawImage(offCanvas, 0, 0, cssW, cssH);

          if (cfg.pixelGrid && pw <= 260) {
            ctx.strokeStyle = 'rgba(0,0,0,0.28)';
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            const sx = cssW / pw;
            const sy = cssH / ph;
            for (let x = sx; x < cssW; x += sx) {
              ctx.moveTo(x, 0);
              ctx.lineTo(x, cssH);
            }
            for (let y = sy; y < cssH; y += sy) {
              ctx.moveTo(0, y);
              ctx.lineTo(cssW, y);
            }
            ctx.stroke();
          }
        }
      } else if (offCtx) {
        const c = controller.wasm.cols();
        const r = controller.wasm.rows();
        if (c > 0 && r > 0) {
          ensureOff(c, r);
          const bgPtr = controller.wasm.bg_ptr();
          const bgView = new Uint8Array(mem, bgPtr, c * r * 4);
          offImg!.data.set(bgView);
          offCtx.putImageData(offImg!, 0, 0);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(offCanvas, 0, 0, cssW, cssH);

          const cellW = cssW / c;
          const cellH = cssH / r;
          const fontPx = Math.max(6, Math.round(cellH * 0.94));
          ctx.font = `500 ${fontPx}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          const glyphs = new Uint32Array(mem, controller.wasm.glyphs_ptr(), c * r);
          const fg = new Uint8Array(mem, controller.wasm.fg_ptr(), c * r * 4);

          let prevKey = -1;
          for (let row = 0; row < r; row++) {
            const py = (row + 0.54) * cellH;
            const rowOff = row * c;
            for (let col = 0; col < c; col++) {
              const idx = rowOff + col;
              const code = glyphs[idx];
              if (code === 32 || code === 0) continue;
              const o = idx * 4;
              const cr = fg[o];
              const cg = fg[o + 1];
              const cb = fg[o + 2];
              // Quantize fillStyle string changes by 2 bits to reduce CSS parser overhead invisibly
              const key = ((cr & 0xfc) << 16) | ((cg & 0xfc) << 8) | (cb & 0xfc);
              if (key !== prevKey) {
                ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
                prevKey = key;
              }
              ctx.fillText(String.fromCodePoint(code), (col + 0.5) * cellW, py);
            }
          }
        }
      }

      ctx.restore();

      const workMs = performance.now() - t0;
      smoothMs = smoothMs * 0.85 + workMs * 0.15;
      fpsAccum += dt;
      fpsFrames += 1;
      if (now - lastTelPush > 240 && fpsAccum > 0) {
        const fps = Math.round(fpsFrames / fpsAccum);
        controller.updateTiming(fps, Math.round(smoothMs * 10) / 10);
        onTelemetry(controller.getTelemetry());
        fpsAccum = 0;
        fpsFrames = 0;
        lastTelPush = now;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      controller.setPointer(nx * 0.72, ny * 0.44, true);
    };
    const onPointerLeave = () => controller.setPointer(0, 0, false);
    const onClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      if (nx * nx + ny * ny < 0.18) controller.poke();
      else controller.blink();
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cur = controller.getConfig().zoom;
      const next = Math.max(0.65, Math.min(1.9, cur - Math.sign(e.deltaY) * 0.06));
      controller.setConfig({ zoom: next }, true);
    };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('click', onClick);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [controller, onTelemetry]);

  return (
    <div ref={wrapRef} className={`relative select-none overflow-hidden ${className}`}>
      <canvas ref={canvasRef} className="block cursor-crosshair" />
    </div>
  );
});
