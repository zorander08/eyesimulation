import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { resolveBackdropHex } from '../eye/catalog';
import type { EyeTelemetry } from '../eye/types';
import { getWasmMemory, type EyeBridge } from '../wasm/bridge';

export interface EyeCanvasHandle {
  canvas: HTMLCanvasElement | null;
}

interface EyeCanvasProps {
  bridge: EyeBridge;
  onTelemetry?: (t: EyeTelemetry) => void;
  className?: string;
}

// Fast codepoint -> string cache to avoid per-cell allocations in ASCII draw loop
const cpCache = new Map<number, string>();
function cpToStr(cp: number): string {
  if (cp < 128) return String.fromCharCode(cp);
  let s = cpCache.get(cp);
  if (s === undefined) {
    s = String.fromCodePoint(cp);
    cpCache.set(cp, s);
  }
  return s;
}

export const EyeCanvas = forwardRef<EyeCanvasHandle, EyeCanvasProps>(function EyeCanvas(
  { bridge, onTelemetry, className = '' },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sizeRef = useRef({ w: 960, h: 600 });
  const zoomSmoothRef = useRef(bridge.getConfig().zoom);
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

    const pixCanvas = document.createElement('canvas');
    const pixCtx = pixCanvas.getContext('2d')!;
    let pixImg: ImageData | null = null;

    const bgCanvas = document.createElement('canvas');
    const bgCtx = bgCanvas.getContext('2d')!;
    let bgImg: ImageData | null = null;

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

      const cfg = bridge.getEffectiveConfig();
      zoomSmoothRef.current +=
        (cfg.zoom - zoomSmoothRef.current) * (1 - Math.exp(-Math.min(0.05, dt) / 0.14));
      bridge.engine.set_near_focus(Math.min(1, Math.max(0, (zoomSmoothRef.current - 1) * 1.4)));

      const modeKey = `${cfg.renderMode}:${cfg.pixelMode}`;
      if (modeKey !== lastModeKey) {
        lastModeKey = modeKey;
        autoQuality = 1;
        accMs = 0;
        accFrames = 0;
      }

      const isPixel = cfg.renderMode === 'pixel';
      const base = isPixel
        ? Math.min(5.4, Math.max(2.4, w / 220))
        : Math.min(7.4, Math.max(3.6, w / 184));
      const cellW = Math.max(isPixel ? 2.0 : 3.4, (base / Math.max(0.55, cfg.density)) * autoQuality);
      const cellH = isPixel ? cellW * 2.0 : cellW * 1.66;
      const cols = Math.max(24, Math.floor(w / cellW));
      const rows = Math.max(12, Math.floor(h / cellH));

      // Single Rust/WASM simulation + shading call
      const eng = bridge.engine;
      eng.step_and_render(dt, cols, rows, w, h, cellW, cellH, zoomSmoothRef.current);

      const memBuf = getWasmMemory().buffer;
      const bgHex = resolveBackdropHex(cfg.colorMode, cfg.backdrop, cfg.customBg);
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, w, h);

      if (eng.last_is_pixel()) {
        const pw = eng.pix_w();
        const ph = eng.pix_h();
        if (pixCanvas.width !== pw || pixCanvas.height !== ph) {
          pixCanvas.width = pw;
          pixCanvas.height = ph;
          pixImg = pixCtx.createImageData(pw, ph);
        }
        if (pixImg) {
          const src = new Uint8ClampedArray(memBuf, eng.pixel_rgba_ptr(), eng.pixel_rgba_len());
          pixImg.data.set(src);
          pixCtx.putImageData(pixImg, 0, 0);
          const pox = eng.pix_ox();
          const poy = eng.pix_oy();
          const sx = eng.pix_step_x();
          const sy = eng.pix_step_y();
          const dw = pw * sx;
          const dh = ph * sy;
          ctx.save();
          ctx.imageSmoothingEnabled = cfg.pixelMode === 'hd' && cfg.pixelSmoothing;
          if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(pixCanvas, pox, poy, dw, dh);

          if (cfg.pixelGrid && sx >= 3.0) {
            ctx.strokeStyle = 'rgba(0,0,0,0.22)';
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            for (let c = 0; c <= pw; c++) {
              const x = Math.round(pox + c * sx) + 0.5;
              ctx.moveTo(x, poy);
              ctx.lineTo(x, poy + dh);
            }
            for (let r = 0; r <= ph; r++) {
              const y = Math.round(poy + r * sy) + 0.5;
              ctx.moveTo(pox, y);
              ctx.lineTo(pox + dw, y);
            }
            ctx.stroke();
          }
          ctx.restore();
        }
      } else {
        const ac = eng.cols();
        const ar = eng.rows();
        const ox = eng.ox();
        const oy = eng.oy();
        const showBg = cfg.renderMode === 'fullcolor-ascii' || cfg.cellFill !== 'void';

        if (showBg) {
          if (bgCanvas.width !== ac || bgCanvas.height !== ar) {
            bgCanvas.width = ac;
            bgCanvas.height = ar;
            bgImg = bgCtx.createImageData(ac, ar);
          }
          if (bgImg) {
            const bgSrc = new Uint8ClampedArray(memBuf, eng.ascii_bg_rgba_ptr(), eng.ascii_bg_rgba_len());
            bgImg.data.set(bgSrc);
            bgCtx.putImageData(bgImg, 0, 0);
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(bgCanvas, ox, oy, ac * cellW, ar * cellH);
            ctx.restore();
          }
        }

        const chars = new Uint32Array(memBuf, eng.ascii_chars_ptr(), eng.ascii_chars_len());
        const fg = new Uint8Array(memBuf, eng.ascii_fg_rgb_ptr(), eng.ascii_fg_rgb_len());
        const fontSize = Math.max(6.5, cellH * 0.98);
        ctx.font = `500 ${fontSize.toFixed(1)}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        let lastKey = -1;
        for (let r = 0; r < ar; r++) {
          const cy = oy + (r + 0.54) * cellH;
          const rowOff = r * ac;
          for (let c = 0; c < ac; c++) {
            const i = rowOff + c;
            const cp = chars[i];
            if (cp === 32) continue;
            const o = i * 3;
            const cr = fg[o];
            const cg = fg[o + 1];
            const cb = fg[o + 2];
            const key = (cr << 16) | (cg << 8) | cb;
            if (key !== lastKey) {
              ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
              lastKey = key;
            }
            ctx.fillText(cpToStr(cp), ox + (c + 0.5) * cellW, cy);
          }
        }
      }

      const frameMs = performance.now() - tStart;
      fps += ((dt > 0 ? 1 / dt : 60) - fps) * 0.1;
      accMs += frameMs;
      accFrames++;

      if (accFrames >= 45) {
        const avg = accMs / accFrames;
        if (avg > 28 && autoQuality < 1.45) autoQuality *= 1.09;
        else if (avg < 10 && autoQuality > 1.0) autoQuality = Math.max(1.0, autoQuality / 1.07);
        accMs = 0;
        accFrames = 0;
      }

      if (now - lastStatAt > 180) {
        lastStatAt = now;
        eng.record_stats(Math.min(120, Math.round(fps)), frameMs);
        telemetryCbRef.current?.(bridge.getTelemetry());
      }
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [bridge]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const rect = hostRef.current?.getBoundingClientRect();
      if (!rect || rect.width < 10 || rect.height < 10) return;
      const nx = (e.clientX - (rect.left + rect.width * 0.5)) / (rect.width * 0.5);
      const ny = (e.clientY - (rect.top + rect.height * 0.5)) / (rect.height * 0.5);
      bridge.engine.notice_pointer(Math.max(-1.05, Math.min(1.05, nx)), Math.max(-1.05, Math.min(1.05, ny)));
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [bridge]);

  const eff = bridge.getEffectiveConfig();
  const bgHex = resolveBackdropHex(eff.colorMode, eff.backdrop, eff.customBg);

  return (
    <div
      ref={hostRef}
      style={{ backgroundColor: bgHex }}
      className={`relative cursor-crosshair select-none overflow-hidden ${className}`}
      onClick={(e) => {
        const rect = hostRef.current!.getBoundingClientRect();
        const nx = (e.clientX - (rect.left + rect.width * 0.5)) / (rect.width * 0.5);
        const ny = (e.clientY - (rect.top + rect.height * 0.5)) / (rect.height * 0.5);
        if (Math.hypot(nx * 1.4, ny) < 0.22) {
          bridge.engine.poke();
        } else {
          bridge.engine.set_target(nx, ny, 2.2, false);
          bridge.engine.dilate(0.16);
        }
      }}
      onWheel={(e) => {
        const cur = bridge.getConfig().zoom;
        bridge.setConfig({ zoom: cur - e.deltaY * 0.0009 });
      }}
      onDoubleClick={() => bridge.setConfig({ zoom: 1.0 })}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_120px_rgba(0,0,0,0.48)]" />
    </div>
  );
});
