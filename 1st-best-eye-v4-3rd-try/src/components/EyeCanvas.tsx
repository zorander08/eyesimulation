import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { BACKDROPS, resolveBackdropRGB, type EyeController, type EyeTelemetry } from '../eye';
import { clearGlyphAtlasCache, compileCustomRamp, getGlyphAtlas } from '../eye/glyphAtlas';
import { WebGL2Blitter } from '../eye/webglBlitter';

export interface EyeCanvasHandle {
  readonly canvas: HTMLCanvasElement | null;
}

interface EyeCanvasProps {
  controller: EyeController;
  onTelemetry?: (t: EyeTelemetry) => void;
  className?: string;
}

const RING_LEN = 120;
const BUDGET_180_MS = 1000 / 180; // 5.556 ms

/**
 * High-refresh (60 / 120 / 144 / 180 / 240+ Hz) display host for the Rust/WASM engine.
 * - Uncapped rAF timing & accurate delta-time accumulation (from `180-frames-best-eye`).
 * - Primary path: WebGL2 GPU blitter (RGBA pixel texture + R8 monospace glyph atlas, zero `fillText`).
 * - Fallback / selectable path: Rust/WASM `composite_ascii` + single Canvas2D `putImageData`.
 * - Separately reports display-paced rAF FPS, renderer processing FPS (1000/avgMs), and p95 frame time.
 */
export const EyeCanvas = forwardRef<EyeCanvasHandle, EyeCanvasProps>(function EyeCanvas(
  { controller, onTelemetry, className = '' },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const c2dCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeBackendRef = useRef<'webgl2' | 'atlas-2d'>('atlas-2d');
  const sizeRef = useRef({ w: 960, h: 600 });
  const zoomSmoothRef = useRef(controller.getConfig().zoom);
  const onTelemetryRef = useRef(onTelemetry);
  onTelemetryRef.current = onTelemetry;

  useImperativeHandle(
    ref,
    () => ({
      get canvas() {
        return activeBackendRef.current === 'webgl2' ? glCanvasRef.current : c2dCanvasRef.current;
      },
    }),
    [],
  );

  useEffect(() => {
    const host = hostRef.current;
    const glCanvas = glCanvasRef.current;
    const c2dCanvas = c2dCanvasRef.current;
    if (!host || !glCanvas || !c2dCanvas) return;

    const blitter = WebGL2Blitter.create(glCanvas);
    const ctx = c2dCanvas.getContext('2d', { alpha: false });
    const offCanvas = document.createElement('canvas');
    const offCtx = offCanvas.getContext('2d');
    let offImg: ImageData | null = null;

    const ensureOff = (w: number, h: number): ImageData | null => {
      if (!offCtx || w <= 0 || h <= 0) return null;
      if (offCanvas.width !== w || offCanvas.height !== h || !offImg) {
        offCanvas.width = w;
        offCanvas.height = h;
        offImg = offCtx.createImageData(w, h);
      }
      return offImg;
    };

    const setVisibleBackend = (b: 'webgl2' | 'atlas-2d') => {
      if (activeBackendRef.current !== b) {
        activeBackendRef.current = b;
      }
      const glVis = b === 'webgl2' ? 'block' : 'none';
      const c2dVis = b === 'atlas-2d' ? 'block' : 'none';
      if (glCanvas.style.display !== glVis) glCanvas.style.display = glVis;
      if (c2dCanvas.style.display !== c2dVis) c2dCanvas.style.display = c2dVis;
    };
    setVisibleBackend(blitter ? 'webgl2' : 'atlas-2d');

    const updateSize = () => {
      const r = host.getBoundingClientRect();
      if (r.width >= 10 && r.height >= 10) {
        sizeRef.current = { w: Math.round(r.width), h: Math.round(r.height) };
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(host);

    // Refresh pre-rasterized glyph atlas once webfonts settle (from `180-frames-best-eye`)
    let fontGen = 0;
    let alive = true;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!alive) return;
        clearGlyphAtlasCache();
        fontGen += 1;
      });
    }

    let raf = 0;
    let lastRender = performance.now();
    let lastStatAt = lastRender;
    let rafFrames = 0;
    let rafAccumSec = 0;
    let displayFps = 60;
    let autoQuality = 1.0;
    let hdScale = 1.0;
    let lastModeKey = '';

    const ringTotal = new Float32Array(RING_LEN);
    const ringWasm = new Float32Array(RING_LEN);
    const ringBlit = new Float32Array(RING_LEN);
    const sortBuf = new Float32Array(RING_LEN);
    let ringIdx = 0;
    let ringCount = 0;
    let adaptTimer = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const cfg = controller.getEffectiveConfig();

      // Optional FPS cap (0 = uncapped, up to ~360 Hz for 180/240 Hz monitors without losing dt!)
      const elapsedMs = now - lastRender;
      const minIntervalMs = cfg.fpsCap > 0 ? 1000 / cfg.fpsCap - 0.35 : 2.6;
      if (elapsedMs < minIntervalMs) return;

      const rawDt = elapsedMs * 0.001;
      lastRender = now;
      const dt = Math.min(0.05, Math.max(0.0005, rawDt));

      const { w, h } = sizeRef.current;
      if (w < 16 || h < 16) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const cw = Math.max(1, Math.round(w * dpr));
      const ch = Math.max(1, Math.round(h * dpr));

      zoomSmoothRef.current += (cfg.zoom - zoomSmoothRef.current) * (1 - Math.exp(-dt / 0.14));
      controller.setNearFocus(Math.min(1, Math.max(0, (zoomSmoothRef.current - 1) * 1.4)));

      const modeKey = `${cfg.renderMode}:${cfg.pixelMode}:${cfg.adaptiveQuality ? 1 : 0}`;
      if (modeKey !== lastModeKey) {
        lastModeKey = modeKey;
        autoQuality = 1.0;
        hdScale = 1.0;
        controller.setHdScale(1.0);
        ringIdx = 0;
        ringCount = 0;
      }

      const isPixel = cfg.renderMode === 'pixel';
      const isHd = isPixel && cfg.pixelMode === 'hd';
      const qMul = cfg.adaptiveQuality && !isHd ? autoQuality : 1.0;
      const base = isPixel ? Math.min(6.0, Math.max(2.6, w / 210)) : Math.min(7.4, Math.max(3.6, w / 184));
      const cellW = Math.max(isPixel ? 2.2 : 3.4, (base / Math.max(0.55, cfg.density)) * qMul);
      const cellH = isPixel ? cellW * 2.0 : cellW * 1.66;
      const cols = Math.max(24, Math.floor(w / cellW));
      const rows = Math.max(12, Math.floor(h / cellH));

      const t0 = performance.now();
      controller.stepAndShade(cols, rows, w, h, cellW, cellH, zoomSmoothRef.current, dt);
      const t1 = performance.now();

      const vbg = resolveBackdropRGB(cfg.colorMode, cfg.backdrop, cfg.customBg);
      const halo = BACKDROPS[cfg.backdrop]?.halo;
      const wantGl = cfg.blitBackend !== 'atlas-2d' && blitter !== null && !blitter.isLost();

      let repCols = cols;
      let repRows = rows;
      let usedBackend: 'webgl2' | 'atlas-2d' = 'atlas-2d';

      if (isPixel) {
        const frame = controller.readPixelFrame();
        repCols = frame.pw;
        repRows = frame.ph;
        const dw = frame.pw * frame.stepX;
        const dh = frame.ph * frame.stepY;
        const smooth = isHd ? cfg.pixelSmoothing : false;
        const showGrid = cfg.pixelGrid && !isHd && frame.stepX >= 3.0;

        if (wantGl && blitter) {
          if (glCanvas.width !== cw || glCanvas.height !== ch) {
            glCanvas.width = cw;
            glCanvas.height = ch;
          }
          blitter.drawPixel(cw, ch, w, h, frame.ox, frame.oy, dw, dh, frame.pw, frame.ph, frame.rgba, smooth, showGrid, vbg);
          usedBackend = 'webgl2';
        } else if (ctx && offCtx) {
          if (c2dCanvas.width !== cw || c2dCanvas.height !== ch) {
            c2dCanvas.width = cw;
            c2dCanvas.height = ch;
          }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = `rgb(${vbg[0]},${vbg[1]},${vbg[2]})`;
          ctx.fillRect(0, 0, w, h);
          const img = ensureOff(frame.pw, frame.ph);
          if (img) {
            img.data.set(frame.rgba);
            offCtx.putImageData(img, 0, 0);
            ctx.imageSmoothingEnabled = smooth;
            if (smooth) ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(offCanvas, frame.ox, frame.oy, dw, dh);
          }
          if (showGrid) {
            ctx.strokeStyle = 'rgba(0,0,0,0.20)';
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            for (let c = 1; c < frame.pw; c++) {
              const gx = frame.ox + c * frame.stepX;
              ctx.moveTo(gx, frame.oy);
              ctx.lineTo(gx, frame.oy + dh);
            }
            for (let r = 1; r < frame.ph; r++) {
              const gy = frame.oy + r * frame.stepY;
              ctx.moveTo(frame.ox, gy);
              ctx.lineTo(frame.ox + dw, gy);
            }
            ctx.stroke();
          }
          usedBackend = 'atlas-2d';
        }
      } else {
        const frame = controller.readAsciiFrame();
        repCols = frame.cols;
        repRows = frame.rows;
        const dw = frame.cols * cellW;
        const dh = frame.rows * cellH;
        const showBg = cfg.renderMode === 'fullcolor-ascii' || cfg.cellFill !== 'void';
        const extraRamp =
          cfg.renderMode === 'custom'
            ? compileCustomRamp(cfg.customGlyphs, cfg.customAutoSort, cfg.customInvert)
            : undefined;
        const atlas = getGlyphAtlas(cellW * dpr, cellH * dpr, extraRamp, fontGen);
        const [cx, cy] = controller.readCenter();

        let drewGl = false;
        if (wantGl && blitter && atlas) {
          if (glCanvas.width !== cw || glCanvas.height !== ch) {
            glCanvas.width = cw;
            glCanvas.height = ch;
          }
          drewGl = blitter.drawAscii(
            cw,
            ch,
            w,
            h,
            frame.ox,
            frame.oy,
            dw,
            dh,
            frame.cols,
            frame.rows,
            frame.chars,
            frame.fg,
            frame.bgRgba,
            showBg,
            atlas,
            vbg,
            halo,
            cx,
            cy,
          );
          if (drewGl) usedBackend = 'webgl2';
        }

        if (!drewGl && ctx && offCtx && atlas) {
          if (c2dCanvas.width !== cw || c2dCanvas.height !== ch) {
            c2dCanvas.width = cw;
            c2dCanvas.height = ch;
          }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = `rgb(${vbg[0]},${vbg[1]},${vbg[2]})`;
          ctx.fillRect(0, 0, w, h);
          if (halo) {
            const rad = Math.max(w, h) * 0.56;
            const grad = ctx.createRadialGradient(cx, cy, rad * 0.04, cx, cy, rad);
            grad.addColorStop(0, `rgba(${halo[0]},${halo[1]},${halo[2]},0.9)`);
            grad.addColorStop(0.55, `rgba(${halo[0]},${halo[1]},${halo[2]},0.22)`);
            grad.addColorStop(1, `rgba(${vbg[0]},${vbg[1]},${vbg[2]},0)`);
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);
          }
          const comp = controller.compositeAsciiAtlas(atlas);
          const img = ensureOff(comp.w, comp.h);
          if (img) {
            img.data.set(comp.rgba);
            offCtx.putImageData(img, 0, 0);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(offCanvas, frame.ox, frame.oy, dw, dh);
          }
          usedBackend = 'atlas-2d';
        }
      }

      setVisibleBackend(usedBackend);
      const t2 = performance.now();

      const wasmMs = t1 - t0;
      const blitMs = t2 - t1;
      const totalMs = t2 - t0;
      ringTotal[ringIdx] = totalMs;
      ringWasm[ringIdx] = wasmMs;
      ringBlit[ringIdx] = blitMs;
      ringIdx = (ringIdx + 1) % RING_LEN;
      if (ringCount < RING_LEN) ringCount += 1;

      rafFrames += 1;
      rafAccumSec += rawDt;
      adaptTimer += dt;

      // Optional adaptive quality targeting 180 FPS (5.56 ms) — ONLY when explicitly enabled
      if (cfg.adaptiveQuality && adaptTimer >= 0.45 && ringCount >= 16) {
        adaptTimer = 0;
        let s = 0;
        for (let i = 0; i < ringCount; i++) s += ringTotal[i];
        const avg = s / ringCount;
        if (isHd) {
          if (avg > 5.2 && hdScale > 0.48) hdScale = Math.max(0.45, +(hdScale * 0.9).toFixed(2));
          else if (avg < 3.6 && hdScale < 1.0) hdScale = Math.min(1.0, +(hdScale * 1.06).toFixed(2));
          controller.setHdScale(hdScale);
        } else {
          if (avg > 5.2 && autoQuality < 1.65) autoQuality = Math.min(1.65, +(autoQuality * 1.08).toFixed(2));
          else if (avg < 3.4 && autoQuality > 1.0) autoQuality = Math.max(1.0, +(autoQuality * 0.94).toFixed(2));
        }
      }

      // Push throttled telemetry (~5 Hz) so React never pollutes the 180 FPS render loop
      if (now - lastStatAt >= 200 && ringCount > 0) {
        lastStatAt = now;
        if (rafAccumSec > 0) {
          displayFps = Math.round(rafFrames / rafAccumSec);
          rafFrames = 0;
          rafAccumSec = 0;
        }
        let sumT = 0;
        let sumW = 0;
        let sumB = 0;
        let over = 0;
        for (let i = 0; i < ringCount; i++) {
          const v = ringTotal[i];
          sumT += v;
          sumW += ringWasm[i];
          sumB += ringBlit[i];
          if (v > BUDGET_180_MS) over += 1;
          sortBuf[i] = v;
        }
        const slice = sortBuf.subarray(0, ringCount);
        slice.sort();
        const p95 = slice[Math.min(ringCount - 1, Math.floor(ringCount * 0.95))];
        const tel = controller.refreshTelemetry(displayFps, sumT / ringCount, repCols, repRows, {
          wasmMs: sumW / ringCount,
          blitMs: sumB / ringCount,
          p95Ms: p95,
          over180Pct: Math.round((over / ringCount) * 100),
          backend: usedBackend,
        });
        onTelemetryRef.current?.(tel);
      }
    };

    raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      blitter?.dispose();
    };
  }, [controller]);

  // Pointer tracking + non-passive wheel zoom (fix from `180-frames-best-eye`)
  useEffect(() => {
    const host = hostRef.current;
    const onMove = (e: PointerEvent) => {
      const rect = host?.getBoundingClientRect();
      if (!rect || rect.width < 10 || rect.height < 10) return;
      const nx = (e.clientX - (rect.left + rect.width * 0.5)) / (rect.width * 0.5);
      const ny = (e.clientY - (rect.top + rect.height * 0.5)) / (rect.height * 0.5);
      controller.noticePointer(Math.max(-1.05, Math.min(1.05, nx)), Math.max(-1.05, Math.min(1.05, ny)));
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cur = controller.getConfig().zoom;
      controller.setConfig({ zoom: cur - e.deltaY * 0.0009 });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    host?.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.removeEventListener('pointermove', onMove);
      host?.removeEventListener('wheel', onWheel);
    };
  }, [controller]);

  const eff = controller.getEffectiveConfig();
  const vbg = resolveBackdropRGB(eff.colorMode, eff.backdrop, eff.customBg);

  return (
    <div
      ref={hostRef}
      style={{ backgroundColor: `rgb(${vbg[0]},${vbg[1]},${vbg[2]})` }}
      className={`relative select-none overflow-hidden cursor-crosshair ${className}`}
      onClick={(e) => {
        // Ignore the second click of a double-click zoom reset so it doesn't poke (180-frames fix)
        if (e.detail >= 2) return;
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
      onDoubleClick={() => controller.setConfig({ zoom: 1.0 })}
    >
      <canvas ref={glCanvasRef} className="block h-full w-full" />
      <canvas ref={c2dCanvasRef} className="block h-full w-full" style={{ display: 'none' }} />
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_120px_rgba(0,0,0,0.48)]" />
    </div>
  );
});
