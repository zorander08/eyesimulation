// Zero-dependency WebGL2 GPU blitter for UNCANNY EYE.
// - Pixel RGB mode: uploads only `pixW * pixH * 4` bytes directly from WASM memory (zero putImageData).
// - ASCII mode: uploads only tiny `cols * rows` cell textures (~64 KB) + cached monospace `glyphAtlas`
//   and composites crisp HiDPI glyphs + veil/solid bg + studio-halo on the GPU in < 0.2 ms.
// Falls back cleanly to Rust/WASM `composite_ascii` + Canvas2D when WebGL2 is unavailable.

import type { RasterizedAtlas } from './glyphAtlas';

const VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = vec2(p.x, 1.0 - p.y); // top-left origin in screen space
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FS_PIXEL = `#version 300 es
precision mediump float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uViewPx;
uniform vec4 uRect; // ox, oy, dw, dh in CSS px
uniform vec2 uTexSize;
uniform vec3 uVoidBg;
uniform float uGrid;
void main() {
  vec2 px = vUv * uViewPx;
  vec2 local = (px - uRect.xy) / max(uRect.zw, vec2(1.0));
  if (local.x < 0.0 || local.x >= 1.0 || local.y < 0.0 || local.y >= 1.0) {
    fragColor = vec4(uVoidBg, 1.0);
    return;
  }
  vec3 col = texture(uTex, local).rgb;
  if (uGrid > 0.5) {
    vec2 cellPx = uRect.zw / max(uTexSize, vec2(1.0));
    vec2 f = fract(local * uTexSize) * cellPx;
    if (f.x < 0.65 || f.y < 0.65) {
      col *= 0.80;
    }
  }
  fragColor = vec4(col, 1.0);
}`;

const FS_ASCII = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uAtlas;   // R8 packed glyph sheet (sheetCols*gw x sheetRows*gh)
uniform sampler2D uFgSlot;  // RGBA8: rgb = fg, a = glyph slot (0..255)
uniform sampler2D uBg;      // RGBA8: rgb = bg, a = 255 if has_bg else 0
uniform vec2 uViewPx;
uniform vec4 uRect;         // ox, oy, cols*cellW, rows*cellH in CSS px
uniform vec2 uGridSize;     // cols, rows
uniform vec2 uSheetGrid;    // sheetCols, sheetRows
uniform vec2 uCellPx;       // atlas glyph cellW, cellH in texels
uniform vec3 uVoidBg;
uniform vec3 uHaloBg;
uniform float uHasHalo;
uniform vec2 uCenter;
uniform float uHaloRadius;
uniform float uShowBg;

void main() {
  vec2 px = vUv * uViewPx;
  vec3 baseBg = uVoidBg;
  if (uHasHalo > 0.5) {
    float d = length(px - uCenter) / max(uHaloRadius, 1.0);
    float k = 1.0 - smoothstep(0.02, 1.0, d);
    baseBg = mix(uVoidBg, uHaloBg, k * k * 0.85);
  }
  vec2 local = (px - uRect.xy) / max(uRect.zw, vec2(1.0));
  if (local.x < 0.0 || local.x >= 1.0 || local.y < 0.0 || local.y >= 1.0) {
    fragColor = vec4(baseBg, 1.0);
    return;
  }
  vec2 gpos = local * uGridSize;
  ivec2 cell = clamp(ivec2(floor(gpos)), ivec2(0), ivec2(uGridSize) - ivec2(1));
  vec2 sub = fract(gpos);

  vec3 bg = baseBg;
  if (uShowBg > 0.5) {
    vec4 b = texelFetch(uBg, cell, 0);
    bg = mix(baseBg, b.rgb, b.a);
  }
  vec4 fgSlot = texelFetch(uFgSlot, cell, 0);
  float slot = floor(fgSlot.a * 255.0 + 0.5);
  if (slot < 0.5) {
    fragColor = vec4(bg, 1.0);
    return;
  }
  float sc = mod(slot, uSheetGrid.x);
  float sr = floor(slot / uSheetGrid.x);
  vec2 pad = 0.5 / max(uCellPx, vec2(2.0));
  vec2 atlasUv = (vec2(sc, sr) + clamp(sub, pad, 1.0 - pad)) / uSheetGrid;
  float a = texture(uAtlas, atlasUv).r;
  fragColor = vec4(mix(bg, fgSlot.rgb, a), 1.0);
}`;

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function link(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const p = gl.createProgram();
  if (!p) return null;
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    gl.deleteProgram(p);
    return null;
  }
  return p;
}

export class WebGL2Blitter {
  private gl: WebGL2RenderingContext;
  private vao: WebGLVertexArrayObject;
  private pixProg: WebGLProgram;
  private ascProg: WebGLProgram;
  private pixTex: WebGLTexture;
  private atlasTex: WebGLTexture;
  private fgSlotTex: WebGLTexture;
  private bgTex: WebGLTexture;
  private pixW = 0;
  private pixH = 0;
  private ascW = 0;
  private ascH = 0;
  private atlasKey = '';
  private fgScratch = new Uint8Array(0);
  private pixLoc: Record<string, WebGLUniformLocation | null>;
  private ascLoc: Record<string, WebGLUniformLocation | null>;

  private constructor(
    gl: WebGL2RenderingContext,
    vao: WebGLVertexArrayObject,
    pixProg: WebGLProgram,
    ascProg: WebGLProgram,
  ) {
    this.gl = gl;
    this.vao = vao;
    this.pixProg = pixProg;
    this.ascProg = ascProg;
    this.pixTex = this.makeTex(gl.NEAREST);
    this.atlasTex = this.makeTex(gl.LINEAR);
    this.fgSlotTex = this.makeTex(gl.NEAREST);
    this.bgTex = this.makeTex(gl.NEAREST);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

    this.pixLoc = {
      uTex: gl.getUniformLocation(pixProg, 'uTex'),
      uViewPx: gl.getUniformLocation(pixProg, 'uViewPx'),
      uRect: gl.getUniformLocation(pixProg, 'uRect'),
      uTexSize: gl.getUniformLocation(pixProg, 'uTexSize'),
      uVoidBg: gl.getUniformLocation(pixProg, 'uVoidBg'),
      uGrid: gl.getUniformLocation(pixProg, 'uGrid'),
    };
    this.ascLoc = {
      uAtlas: gl.getUniformLocation(ascProg, 'uAtlas'),
      uFgSlot: gl.getUniformLocation(ascProg, 'uFgSlot'),
      uBg: gl.getUniformLocation(ascProg, 'uBg'),
      uViewPx: gl.getUniformLocation(ascProg, 'uViewPx'),
      uRect: gl.getUniformLocation(ascProg, 'uRect'),
      uGridSize: gl.getUniformLocation(ascProg, 'uGridSize'),
      uSheetGrid: gl.getUniformLocation(ascProg, 'uSheetGrid'),
      uCellPx: gl.getUniformLocation(ascProg, 'uCellPx'),
      uVoidBg: gl.getUniformLocation(ascProg, 'uVoidBg'),
      uHaloBg: gl.getUniformLocation(ascProg, 'uHaloBg'),
      uHasHalo: gl.getUniformLocation(ascProg, 'uHasHalo'),
      uCenter: gl.getUniformLocation(ascProg, 'uCenter'),
      uHaloRadius: gl.getUniformLocation(ascProg, 'uHaloRadius'),
      uShowBg: gl.getUniformLocation(ascProg, 'uShowBg'),
    };
  }

  static create(canvas: HTMLCanvasElement): WebGL2Blitter | null {
    try {
      const gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true, // allows instant PNG export via canvas.toDataURL()
        powerPreference: 'high-performance',
      });
      if (!gl) return null;
      const vao = gl.createVertexArray();
      const pixProg = link(gl, VS, FS_PIXEL);
      const ascProg = link(gl, VS, FS_ASCII);
      if (!vao || !pixProg || !ascProg) return null;
      return new WebGL2Blitter(gl, vao, pixProg, ascProg);
    } catch {
      return null;
    }
  }

  private makeTex(filter: number): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  isLost(): boolean {
    return this.gl.isContextLost();
  }

  drawPixel(
    cw: number,
    ch: number,
    viewW: number,
    viewH: number,
    ox: number,
    oy: number,
    dw: number,
    dh: number,
    pw: number,
    ph: number,
    rgba: Uint8ClampedArray,
    smooth: boolean,
    showGrid: boolean,
    voidBg: [number, number, number],
  ) {
    const gl = this.gl;
    gl.viewport(0, 0, cw, ch);
    gl.useProgram(this.pixProg);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.pixTex);
    const filter = smooth ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    const u8 = new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength);
    if (this.pixW !== pw || this.pixH !== ph) {
      this.pixW = pw;
      this.pixH = ph;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, pw, ph, 0, gl.RGBA, gl.UNSIGNED_BYTE, u8);
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, pw, ph, gl.RGBA, gl.UNSIGNED_BYTE, u8);
    }

    gl.uniform1i(this.pixLoc.uTex, 0);
    gl.uniform2f(this.pixLoc.uViewPx, viewW, viewH);
    gl.uniform4f(this.pixLoc.uRect, ox, oy, dw, dh);
    gl.uniform2f(this.pixLoc.uTexSize, pw, ph);
    gl.uniform3f(this.pixLoc.uVoidBg, voidBg[0] / 255, voidBg[1] / 255, voidBg[2] / 255);
    gl.uniform1f(this.pixLoc.uGrid, showGrid ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Returns false if atlas has >255 glyphs so caller can fall back to Rust CPU atlas. */
  drawAscii(
    cw: number,
    ch: number,
    viewW: number,
    viewH: number,
    ox: number,
    oy: number,
    dw: number,
    dh: number,
    cols: number,
    rows: number,
    chars: Uint32Array,
    fg: Uint8Array,
    bgRgba: Uint8ClampedArray,
    showBg: boolean,
    atlas: RasterizedAtlas,
    voidBg: [number, number, number],
    haloBg: [number, number, number] | undefined,
    cx: number,
    cy: number,
  ): boolean {
    if (atlas.codepoints.length > 255) return false;
    const gl = this.gl;
    const n = cols * rows;
    if (this.fgScratch.length < n * 4) {
      this.fgScratch = new Uint8Array(n * 4);
    }
    const dst = this.fgScratch;
    const aLut = atlas.asciiSlot;
    const eMap = atlas.extraSlot;
    for (let i = 0; i < n; i++) {
      const cp = chars[i];
      const o3 = i * 3;
      const o4 = i << 2;
      if (cp === 32) {
        dst[o4 + 3] = 0;
      } else {
        const slot = cp < 128 ? aLut[cp] : (eMap.get(cp) ?? 0);
        dst[o4] = fg[o3];
        dst[o4 + 1] = fg[o3 + 1];
        dst[o4 + 2] = fg[o3 + 2];
        dst[o4 + 3] = slot;
      }
    }

    gl.viewport(0, 0, cw, ch);
    gl.useProgram(this.ascProg);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    if (this.atlasKey !== atlas.key) {
      this.atlasKey = atlas.key;
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.R8,
        atlas.sheetCols * atlas.cellW,
        atlas.sheetRows * atlas.cellH,
        0,
        gl.RED,
        gl.UNSIGNED_BYTE,
        atlas.sheetAlpha,
      );
    }

    const resize = this.ascW !== cols || this.ascH !== rows;
    if (resize) {
      this.ascW = cols;
      this.ascH = rows;
    }

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.fgSlotTex);
    const fgView = dst.subarray(0, n * 4);
    if (resize) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, fgView);
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, fgView);
    }

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
    if (showBg || resize) {
      const bgU8 = new Uint8Array(bgRgba.buffer, bgRgba.byteOffset, n * 4);
      if (resize) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, bgU8);
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, bgU8);
      }
    }

    gl.uniform1i(this.ascLoc.uAtlas, 0);
    gl.uniform1i(this.ascLoc.uFgSlot, 1);
    gl.uniform1i(this.ascLoc.uBg, 2);
    gl.uniform2f(this.ascLoc.uViewPx, viewW, viewH);
    gl.uniform4f(this.ascLoc.uRect, ox, oy, dw, dh);
    gl.uniform2f(this.ascLoc.uGridSize, cols, rows);
    gl.uniform2f(this.ascLoc.uSheetGrid, atlas.sheetCols, atlas.sheetRows);
    gl.uniform2f(this.ascLoc.uCellPx, atlas.cellW, atlas.cellH);
    gl.uniform3f(this.ascLoc.uVoidBg, voidBg[0] / 255, voidBg[1] / 255, voidBg[2] / 255);
    if (haloBg) {
      gl.uniform3f(this.ascLoc.uHaloBg, haloBg[0] / 255, haloBg[1] / 255, haloBg[2] / 255);
      gl.uniform1f(this.ascLoc.uHasHalo, 1);
    } else {
      gl.uniform1f(this.ascLoc.uHasHalo, 0);
    }
    gl.uniform2f(this.ascLoc.uCenter, cx, cy);
    gl.uniform1f(this.ascLoc.uHaloRadius, Math.max(viewW, viewH) * 0.56);
    gl.uniform1f(this.ascLoc.uShowBg, showBg ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  dispose() {
    const gl = this.gl;
    gl.deleteTexture(this.pixTex);
    gl.deleteTexture(this.atlasTex);
    gl.deleteTexture(this.fgSlotTex);
    gl.deleteTexture(this.bgTex);
    gl.deleteProgram(this.pixProg);
    gl.deleteProgram(this.ascProg);
    gl.deleteVertexArray(this.vao);
  }
}
