import { COLOR_MODE_IDS, EMOTION_IDS, resolveBackdropHalo, resolveVoidBg } from './config';
import { compileCustomRamp, getGlyphAtlas } from './glyphAtlas';
import type { ColorModeId, EmotionId, EyeConfig, RenderView } from './types';
import { WasmEyeHandle } from './wasmBridge';

export class EyeRenderer {
  readonly handle: WasmEyeHandle;
  private readonly ownsHandle: boolean;

  cols = 0;
  rows = 0;
  rgbaW = 0;
  rgbaH = 0;
  lastWasPixel = false;
  fontGen = 0;

  private offCanvas: HTMLCanvasElement | null = null;
  private offCtx: CanvasRenderingContext2D | null = null;
  private offImg: ImageData | null = null;

  constructor(sharedHandle?: WasmEyeHandle) {
    if (sharedHandle) {
      this.handle = sharedHandle;
      this.ownsHandle = false;
    } else {
      this.handle = new WasmEyeHandle(1977);
      this.ownsHandle = true;
    }
  }

  private ensureOffscreen(w: number, h: number): boolean {
    if (typeof document === 'undefined' || w <= 0 || h <= 0) return false;
    if (!this.offCanvas) {
      this.offCanvas = document.createElement('canvas');
      this.offCtx = this.offCanvas.getContext('2d');
    }
    if (!this.offCanvas || !this.offCtx) return false;
    if (this.offCanvas.width !== w || this.offCanvas.height !== h || !this.offImg) {
      this.offCanvas.width = w;
      this.offCanvas.height = h;
      this.offImg = this.offCtx.createImageData(w, h);
    }
    return true;
  }

  private blitWasmRgba(ctx: CanvasRenderingContext2D, dx: number, dy: number, dw: number, dh: number, smooth: boolean) {
    const ex = this.handle.ex;
    const rw = ex.eye_rgba_w(this.handle.ptr);
    const rh = ex.eye_rgba_h(this.handle.ptr);
    this.rgbaW = rw;
    this.rgbaH = rh;
    if (!this.ensureOffscreen(rw, rh) || !this.offCtx || !this.offImg || !this.offCanvas) return;
    const rp = ex.eye_rgba_ptr(this.handle.ptr);
    const bytes = rw * rh * 4;
    this.offImg.data.set(this.handle.u8().subarray(rp, rp + bytes));
    this.offCtx.putImageData(this.offImg, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = smooth;
    if (smooth) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.offCanvas, dx, dy, dw, dh);
    ctx.restore();
  }

  /** Computes the entire cell grid (ASCII) or Pixel RGB buffer from the live Rust pose. */
  shade(cols: number, rows: number, view: RenderView, config: EyeConfig) {
    const ramp = compileCustomRamp(config.customGlyphs, config.customGlyphAutoSort, config.customGlyphInvert);
    this.handle.syncConfig(config, ramp);
    this.lastWasPixel = config.renderStyle === 'pixel';
    this.handle.ex.eye_shade(this.handle.ptr, cols, rows, view.w, view.h, view.cellW, view.cellH, view.zoom);
    const tel = this.handle.telemetry();
    this.cols = tel[22] | 0;
    this.rows = tel[23] | 0;
  }

  /** Computes a deterministic static snapshot frame (used for preview thumbnails). */
  shadeSnapshot(
    emotion: EmotionId,
    intensity: number,
    yaw: number,
    cols: number,
    rows: number,
    view: RenderView,
    config: EyeConfig,
  ) {
    const ramp = compileCustomRamp(config.customGlyphs, config.customGlyphAutoSort, config.customGlyphInvert);
    this.handle.syncConfig(config, ramp);
    this.lastWasPixel = config.renderStyle === 'pixel';
    const emoIdx = Math.max(0, EMOTION_IDS.indexOf(emotion));
    this.handle.ex.eye_shade_snapshot(
      this.handle.ptr,
      emoIdx,
      intensity,
      yaw,
      cols,
      rows,
      view.w,
      view.h,
      view.cellW,
      view.cellH,
      view.zoom,
    );
    const tel = this.handle.telemetry();
    this.cols = tel[22] | 0;
    this.rows = tel[23] | 0;
  }

  /** Single-blit Canvas 2D draw powered by Rust WASM's RGBA framebuffer & glyph-atlas compositor. */
  draw(ctx: CanvasRenderingContext2D, view: RenderView, config: EyeConfig, dpr = 1) {
    const vbg = resolveVoidBg(config);
    const halo = resolveBackdropHalo(config);

    ctx.fillStyle = `rgb(${vbg[0]},${vbg[1]},${vbg[2]})`;
    ctx.fillRect(0, 0, view.w, view.h);

    if (halo) {
      const rad = Math.max(view.w, view.h) * 0.56;
      const grad = ctx.createRadialGradient(view.w * 0.5, view.h * 0.5, rad * 0.04, view.w * 0.5, view.h * 0.5, rad);
      grad.addColorStop(0, `rgba(${halo[0]},${halo[1]},${halo[2]},0.92)`);
      grad.addColorStop(0.55, `rgba(${halo[0]},${halo[1]},${halo[2]},0.22)`);
      grad.addColorStop(1, `rgba(${vbg[0]},${vbg[1]},${vbg[2]},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, view.w, view.h);
    }

    const ex = this.handle.ex;
    const ox = ex.eye_ox(this.handle.ptr);
    const oy = ex.eye_oy(this.handle.ptr);
    const { cols, rows } = this;
    if (cols <= 0 || rows <= 0) return;

    if (this.lastWasPixel) {
      const isHd = config.pixelMode === 'hd';
      const stepX = ex.eye_step_x(this.handle.ptr);
      const stepY = ex.eye_step_y(this.handle.ptr);
      const rw = ex.eye_rgba_w(this.handle.ptr);
      const rh = ex.eye_rgba_h(this.handle.ptr);
      const dw = rw * stepX;
      const dh = rh * stepY;
      this.blitWasmRgba(ctx, ox, oy, dw, dh, isHd && config.pixelAA);

      if (config.pixelGrid && !isHd && view.cellW >= 4) {
        ctx.save();
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        for (let r = 0; r <= rows; r++) {
          const y = Math.round(oy + r * view.cellH) + 0.5;
          ctx.moveTo(ox, y);
          ctx.lineTo(ox + dw, y);
        }
        for (let c = 0; c <= cols; c++) {
          const x = Math.round(ox + c * view.cellW) + 0.5;
          ctx.moveTo(x, oy);
          ctx.lineTo(x, oy + dh);
        }
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    // ASCII mode: composite entire background + tinted anti-aliased glyphs inside Rust WASM!
    const ramp =
      config.renderStyle === 'custom'
        ? compileCustomRamp(config.customGlyphs, config.customGlyphAutoSort, config.customGlyphInvert)
        : undefined;
    const effDpr = Math.min(2, Math.max(1, dpr));
    const atlas = getGlyphAtlas(view.cellW * effDpr, view.cellH * effDpr, ramp, this.fontGen);
    if (atlas) {
      this.handle.uploadAtlasIfNeeded(atlas.key, atlas.cellW, atlas.cellH, atlas.codepoints, atlas.alpha);
      ex.eye_composite_ascii(this.handle.ptr);
      const dw = cols * view.cellW;
      const dh = rows * view.cellH;
      this.blitWasmRgba(ctx, ox, oy, dw, dh, false);
    }
  }

  toText(): string {
    const len = this.handle.ex.eye_export_text(this.handle.ptr);
    return this.handle.readExportString(len);
  }

  toANSI(mode: ColorModeId = 'truecolor'): string {
    const idx = Math.max(0, COLOR_MODE_IDS.indexOf(mode));
    const len = this.handle.ex.eye_export_ansi(this.handle.ptr, idx);
    return this.handle.readExportString(len);
  }

  toDiffANSI(): string {
    const len = this.handle.ex.eye_export_diff_ansi(this.handle.ptr);
    return this.handle.readExportString(len);
  }

  dispose() {
    if (this.ownsHandle) {
      this.handle.dispose();
    }
  }
}
