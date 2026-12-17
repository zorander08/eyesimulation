import type { LiveEngineId } from '../data/auditData';

export type SharedAnatomy = 'entity' | 'masculine' | 'feminine';
export type SharedEmotion =
  | 'neutral'
  | 'shock'
  | 'love'
  | 'strongly-in-love'
  | 'rage'
  | 'fear'
  | 'focus'
  | 'disgust'
  | 'sadness'
  | 'sleepy'
  | 'hunt'
  | 'dream';
export type SharedRenderMode =
  | 'pixel-halfblock'
  | 'pixel-hd'
  | 'ascii'
  | 'dense'
  | 'extended'
  | 'etching'
  | 'fullcolor-ascii';
export type SharedColorMode =
  | 'truecolor'
  | 'ansi256'
  | 'mono'
  | 'amber'
  | 'cold-organic'
  | 'biolum'
  | 'thermal'
  | 'sanguine'
  | 'mycelium';
export type SharedPupilShape = 'auto' | 'round' | 'ovoid' | 'slit' | 'w-bar' | 'diamond' | 'heart';
export type SharedBehavior = 'follow' | 'auto' | 'stare' | 'reading' | 'scan' | 'manual';

export interface SharedEyeState {
  anatomy: SharedAnatomy;
  emotion: SharedEmotion;
  intensity: number;
  renderMode: SharedRenderMode;
  colorMode: SharedColorMode;
  behavior: SharedBehavior;
  iris: string;
  skin: string;
  skinHue: number;         // -30..30
  skinBrightness: number;  // -0.35..0.35
  skinSaturation: number;  // 0..1.8
  skinTemperature: number; // -0.5..0.5
  pupilShape: SharedPupilShape;
  heartSize: number;       // 0.35..0.85
  heartColor: string;      // #rrggbb
  heartGlow: number;       // 0..2.0
  rageSlit: number;        // 0..1.4
  loveDilation: number;    // 0.55..0.94
  zoom: number;            // 0.7..1.45
  density: number;         // 0.65..1.5
  pixelAA: boolean;
  pixelDither: boolean;
  pixelGrid: boolean;
  paused: boolean;
  syncLook: boolean;
  /** Removes the 14.5ms ~60 FPS cap found in 4 of the 7 attempts (like 180-frames). */
  uncapFps: boolean;
}

export const PROFILE_DEFAULT_IRIS: Record<SharedAnatomy, string> = {
  entity: 'ochre',
  masculine: 'steel',
  feminine: 'cerulean-aria',
};

export const DEFAULT_SHARED_STATE: SharedEyeState = {
  anatomy: 'feminine',
  emotion: 'neutral',
  intensity: 0.95,
  renderMode: 'pixel-halfblock',
  colorMode: 'truecolor',
  behavior: 'follow',
  iris: 'cerulean-aria',
  skin: 'porcelain',
  skinHue: 0,
  skinBrightness: 0,
  skinSaturation: 1,
  skinTemperature: 0,
  pupilShape: 'auto',
  heartSize: 0.56,
  heartColor: '#ff3b86',
  heartGlow: 1.15,
  rageSlit: 1.0,
  loveDilation: 0.88,
  zoom: 1.0,
  density: 1.0,
  pixelAA: true,
  pixelDither: true,
  pixelGrid: false,
  paused: false,
  syncLook: true,
  uncapFps: true,
};

export const SHARED_EMOTIONS: { id: SharedEmotion; ru: string; en: string; dot: string; desc: string }[] = [
  { id: 'neutral', ru: 'Нейтрально', en: 'Neutral', dot: '#a89f91', desc: 'Спокойное живое присутствие и естественное дыхание' },
  { id: 'shock', ru: 'Шок', en: 'Shock', dot: '#7ec8f2', desc: 'Резко раскрытые веки и точечный зрачок' },
  { id: 'love', ru: 'Привязанность', en: 'Love', dot: '#f094b4', desc: 'Усиленное расширение зрачка до 94% без красноты склеры' },
  { id: 'strongly-in-love', ru: 'Влюблённость ♥', en: 'Strongly in Love', dot: '#ff3b86', desc: '12-я эмоция: аналитический 2D SDF зрачок-сердце' },
  { id: 'rage', ru: 'Ярость', en: 'Rage', dot: '#e5534b', desc: 'Вертикальная кошачья щель и напряжённое веко' },
  { id: 'fear', ru: 'Страх', en: 'Fear', dot: '#8aa2d8', desc: 'Тремор взгляда и приподнятое верхнее веко' },
  { id: 'focus', ru: 'Концентрация', en: 'Focus', dot: '#d8b87c', desc: 'Собранный прищур и стабильная фиксация' },
  { id: 'disgust', ru: 'Отвращение', en: 'Disgust', dot: '#8eb367', desc: 'Асимметричный прищур и лёгкое отторжение' },
  { id: 'sadness', ru: 'Грусть', en: 'Sadness', dot: '#6e98c4', desc: 'Опущенные уголки век и влажный слёзный мениск' },
  { id: 'sleepy', ru: 'Сонливость', en: 'Sleepy', dot: '#9a8fc2', desc: 'Тяжёлые веки и замедленные моргания' },
  { id: 'hunt', ru: 'Охота', en: 'Hunt', dot: '#e8a848', desc: 'Хищный фокус и резкая вертикальная щель' },
  { id: 'dream', ru: 'Сон · REM', en: 'Dream', dot: '#7c6ec4', desc: 'Прикрытые веки и быстрые движения глаз' },
];

export const SHARED_IRISES: { id: string; ru: string; swatch: string; ring: string; note?: string }[] = [
  { id: 'cerulean-aria', ru: 'Лазурная ария', swatch: '#3da9fc', ring: '#0f2f6e', note: 'v3 fem' },
  { id: 'steel', ru: 'Сталь', swatch: '#5f92ba', ring: '#1a2f44', note: 'v2 masc' },
  { id: 'ochre', ru: 'Охра', swatch: '#9ca454', ring: '#343618', note: 'v1 ent' },
  { id: 'sapphire', ru: 'Сапфир', swatch: '#2e7cf6', ring: '#102454' },
  { id: 'amethyst-rose', ru: 'Аметист', swatch: '#a86ee8', ring: '#361a57' },
  { id: 'wisteria-dusk', ru: 'Глициния', swatch: '#8b7be0', ring: '#2b2259' },
  { id: 'crimson-nocturne', ru: 'Алый ноктюрн', swatch: '#d9384a', ring: '#420c14' },
  { id: 'crimson', ru: 'Багрянец', swatch: '#c92a2a', ring: '#3d0808' },
  { id: 'amber', ru: 'Янтарь', swatch: '#e59934', ring: '#4c2c06' },
  { id: 'honey-topaz', ru: 'Медовый топаз', swatch: '#d49a42', ring: '#452b0a' },
  { id: 'emerald', ru: 'Изумруд', swatch: '#2fb878', ring: '#0b3d24' },
  { id: 'verdant-mist', ru: 'Зелёный туман', swatch: '#65b891', ring: '#1b402f' },
  { id: 'rose-quartz', ru: 'Розовый кварц', swatch: '#e57ea8', ring: '#4d1a30' },
  { id: 'sakura-amber', ru: 'Сакура-янтарь', swatch: '#e0897b', ring: '#471e19' },
  { id: 'opal-silver', ru: 'Опал-серебро', swatch: '#b9c6d4', ring: '#343c47' },
  { id: 'obsidian-jade', ru: 'Обсидиан-нефрит', swatch: '#3d8f82', ring: '#102926' },
  { id: 'violet', ru: 'Фиалка', swatch: '#8d5fd3', ring: '#2a164a' },
  { id: 'cephalopod', ru: 'Головоногий', swatch: '#c29c48', ring: '#3c2b0e' },
  { id: 'glaucous', ru: 'Сизый', swatch: '#7ca3a8', ring: '#22363a' },
  { id: 'albino', ru: 'Альбинос', swatch: '#e06c88', ring: '#54202c' },
];

export const SHARED_SKINS: { id: string; ru: string; swatch: string }[] = [
  { id: 'porcelain-white', ru: 'Фарфор (белый)', swatch: '#f3ece8' },
  { id: 'porcelain', ru: 'Фарфор', swatch: '#e5cfc5' },
  { id: 'ivory-rose', ru: 'Слоновая роза', swatch: '#e2c3b8' },
  { id: 'cool-alabaster', ru: 'Алебастр', swatch: '#d6c8c6' },
  { id: 'ivory', ru: 'Слоновая кость', swatch: '#d7b5a1' },
  { id: 'warm-peach', ru: 'Тёплый персик', swatch: '#d8ab90' },
  { id: 'warm-sand', ru: 'Песок', swatch: '#c29577' },
  { id: 'olive', ru: 'Оливка', swatch: '#a68263' },
  { id: 'bronze', ru: 'Бронза', swatch: '#8b5e42' },
  { id: 'espresso', ru: 'Эспрессо', swatch: '#593928' },
  { id: 'deep-black', ru: 'Почти чёрный', swatch: '#281d19' },
  { id: 'stylized-black', ru: 'Стил. чёрный', swatch: '#14151a' },
  { id: 'moonlight', ru: 'Лунный свет', swatch: '#c8cdd8' },
];

export const SHARED_RENDER_MODES: { id: SharedRenderMode; ru: string; group: 'pixel' | 'ascii' | 'fullcolor' }[] = [
  { id: 'pixel-halfblock', ru: 'Pixel Half-Block ▀▄', group: 'pixel' },
  { id: 'pixel-hd', ru: 'Pixel HD Smooth', group: 'pixel' },
  { id: 'ascii', ru: 'Classic ASCII', group: 'ascii' },
  { id: 'dense', ru: 'Dense ASCII', group: 'ascii' },
  { id: 'extended', ru: 'Extended (♥/♡)', group: 'ascii' },
  { id: 'etching', ru: 'Etching / Hatch', group: 'ascii' },
  { id: 'fullcolor-ascii', ru: 'Full Color ASCII', group: 'fullcolor' },
];

export const SHARED_COLOR_MODES: { id: SharedColorMode; ru: string }[] = [
  { id: 'truecolor', ru: 'TrueColor 24-bit' },
  { id: 'ansi256', ru: 'ANSI 256' },
  { id: 'mono', ru: 'Монохром' },
  { id: 'amber', ru: 'Янтарь CRT' },
  { id: 'cold-organic', ru: 'Cold Organic' },
  { id: 'biolum', ru: 'Биолюм' },
  { id: 'thermal', ru: 'Тепловизор' },
  { id: 'sanguine', ru: 'Сангвина' },
  { id: 'mycelium', ru: 'Мицелий' },
];

export const SHARED_PUPIL_SHAPES: { id: SharedPupilShape; ru: string }[] = [
  { id: 'auto', ru: 'Авто' },
  { id: 'round', ru: 'Круглый' },
  { id: 'ovoid', ru: 'Овоид' },
  { id: 'slit', ru: 'Щель' },
  { id: 'diamond', ru: 'Ромб' },
  { id: 'w-bar', ru: 'W-бар' },
  { id: 'heart', ru: 'Сердце ♥' },
];

export interface FrameTiming {
  wasmMs: number;
  drawMs: number;
  totalMs: number;
  pixW: number;
  pixH: number;
  cols: number;
  rows: number;
  asciiPath: 'pixel' | 'rust-atlas' | 'fillText';
  fallbackNote?: string;
}

export interface LiveEyeInstance {
  readonly engineId: LiveEngineId;
  sync(state: SharedEyeState): void;
  stepAndDraw(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dpr: number,
    dt: number,
    state: SharedEyeState,
    fontGen: number,
  ): FrameTiming;
  noticePointer(nx: number, ny: number): void;
  blink(double?: boolean): void;
  triggerTear(): void;
  startle(): void;
  poke(): void;
  dispose(): void;
}

function mapIris(id: string, allowed: readonly string[], fallback: string): string {
  if (allowed.includes(id)) return id;
  const aliases: Record<string, string[]> = {
    'cerulean-aria': ['sapphire', 'steel'],
    'honey-topaz': ['honey', 'amber'],
    'wisteria-dusk': ['amethyst-rose', 'violet'],
    'crimson-nocturne': ['crimson-ember', 'crimson'],
    'verdant-mist': ['celestial-jade', 'emerald'],
    'sakura-amber': ['rose-quartz', 'amber'],
    'opal-silver': ['obsidian-silver', 'silver-wolf', 'glaucous'],
    'obsidian-jade': ['emerald', 'celestial-jade'],
    'amethyst-rose': ['violet', 'wisteria-dusk'],
    'rose-quartz': ['sakura-amber', 'albino', 'violet'],
  };
  for (const cand of aliases[id] ?? []) {
    if (allowed.includes(cand)) return cand;
  }
  return allowed.includes(fallback) ? fallback : allowed[0];
}

function mapSkin(id: string, allowed: readonly string[]): string {
  if (allowed.includes(id)) return id;
  const aliases: Record<string, string[]> = {
    'porcelain-white': ['porcelain', 'very-fair'],
    'ivory-rose': ['ivory', 'porcelain'],
    'cool-alabaster': ['moonlight', 'porcelain', 'ivory'],
    'warm-peach': ['warm-sand', 'warm', 'ivory'],
    'warm-sand': ['warm', 'medium', 'ivory'],
    'deep-black': ['deep-ebony', 'deep-obsidian', 'very-dark', 'espresso', 'umber'],
    'stylized-black': ['stylized-obsidian', 'stylized-noir', 'deep-black', 'deep-obsidian', 'espresso', 'umber'],
    'espresso': ['dark', 'umber', 'bronze'],
  };
  for (const cand of aliases[id] ?? []) {
    if (allowed.includes(cand)) return cand;
  }
  return allowed[0];
}

function parseRenderMode(m: SharedRenderMode): { mode: string; pixelMode: 'halfblock' | 'hd'; isPixel: boolean } {
  if (m === 'pixel-halfblock') return { mode: 'pixel', pixelMode: 'halfblock', isPixel: true };
  if (m === 'pixel-hd') return { mode: 'pixel', pixelMode: 'hd', isPixel: true };
  return { mode: m, pixelMode: 'halfblock', isPixel: false };
}

class OffscreenBlitter {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  img: ImageData | null = null;
  constructor() {
    this.canvas = document.createElement('canvas');
    const c = this.canvas.getContext('2d');
    if (!c) throw new Error('2D context unavailable');
    this.ctx = c;
  }
  blit(
    target: CanvasRenderingContext2D,
    rgba: Uint8ClampedArray,
    pw: number,
    ph: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    smooth: boolean,
  ) {
    if (pw <= 0 || ph <= 0 || rgba.length < pw * ph * 4) return;
    if (this.canvas.width !== pw || this.canvas.height !== ph || !this.img) {
      this.canvas.width = pw;
      this.canvas.height = ph;
      this.img = this.ctx.createImageData(pw, ph);
    }
    this.img.data.set(rgba.subarray(0, pw * ph * 4));
    this.ctx.putImageData(this.img, 0, 0);
    target.imageSmoothingEnabled = smooth;
    if (smooth) target.imageSmoothingQuality = 'high';
    target.drawImage(this.canvas, dx, dy, dw, dh);
  }
}

function drawGridOverlay(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  cols: number,
  rows: number,
  cellW: number,
  cellH: number,
  dw: number,
  dh: number,
) {
  if (cellW < 3.5) return;
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (let r = 0; r <= rows; r++) {
    const y = Math.round(oy + r * cellH) + 0.5;
    ctx.moveTo(ox, y);
    ctx.lineTo(ox + dw, y);
  }
  for (let c = 0; c <= cols; c++) {
    const x = Math.round(ox + c * cellW) + 0.5;
    ctx.moveTo(x, oy);
    ctx.lineTo(x, oy + dh);
  }
  ctx.stroke();
}

function drawAsciiRgbBytes(
  ctx: CanvasRenderingContext2D,
  bgBlit: OffscreenBlitter,
  chars: Uint32Array,
  fg: Uint8Array,
  bg: Uint8Array,
  hasBg: Uint8Array | null,
  cols: number,
  rows: number,
  ox: number,
  oy: number,
  cellW: number,
  cellH: number,
  bgIsRgba: boolean,
) {
  if (cols <= 0 || rows <= 0) return;
  if (bgIsRgba) {
    bgBlit.blit(ctx, new Uint8ClampedArray(bg.buffer, bg.byteOffset, cols * rows * 4), cols, rows, ox, oy, cols * cellW, rows * cellH, false);
  } else if (hasBg) {
    // Quick packed cell background pass
    const n = cols * rows;
    if (bgBlit.canvas.width !== cols || bgBlit.canvas.height !== rows || !bgBlit.img) {
      bgBlit.canvas.width = cols;
      bgBlit.canvas.height = rows;
      bgBlit.img = bgBlit.ctx.createImageData(cols, rows);
    }
    const d = bgBlit.img.data;
    let any = false;
    for (let i = 0; i < n; i++) {
      if (hasBg[i]) {
        any = true;
        d[i * 4] = bg[i * 3];
        d[i * 4 + 1] = bg[i * 3 + 1];
        d[i * 4 + 2] = bg[i * 3 + 2];
        d[i * 4 + 3] = 255;
      } else {
        d[i * 4 + 3] = 0;
      }
    }
    if (any) {
      bgBlit.ctx.putImageData(bgBlit.img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bgBlit.canvas, ox, oy, cols * cellW, rows * cellH);
    }
  }

  const fontSize = Math.max(5.5, Math.round(cellH * 0.94));
  ctx.font = `500 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let lastKey = -1;
  for (let r = 0; r < rows; r++) {
    const py = oy + (r + 0.5) * cellH;
    const rowOff = r * cols;
    for (let c = 0; c < cols; c++) {
      const i = rowOff + c;
      const cp = chars[i];
      if (cp <= 32) continue;
      const cr = fg[i * 3];
      const cg = fg[i * 3 + 1];
      const cb = fg[i * 3 + 2];
      const key = (cr << 16) | (cg << 8) | cb;
      if (key !== lastKey) {
        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        lastKey = key;
      }
      ctx.fillText(cp < 128 ? String.fromCharCode(cp) : String.fromCodePoint(cp), ox + (c + 0.5) * cellW, py);
    }
  }
}

function computeGrid(w: number, h: number, isPixel: boolean, density: number, maxCols = 320, maxRows = 160) {
  const base = isPixel
    ? Math.min(5.2, Math.max(2.6, w / 205))
    : Math.min(7.6, Math.max(4.4, w / 155));
  const cellW = Math.max(isPixel ? 2.4 : 4.2, base / Math.max(0.55, density));
  const cellH = isPixel ? cellW * 2.0 : cellW * 1.66;
  const cols = Math.max(24, Math.min(maxCols, Math.floor(w / cellW)));
  const rows = Math.max(12, Math.min(maxRows, Math.floor(h / cellH)));
  return { cols, rows, cellW, cellH };
}

export async function createLiveEye(engineId: LiveEngineId, seed = 2026): Promise<LiveEyeInstance> {
  if (engineId === 'v4_4') {
    const [bridgeMod, catMod] = await Promise.all([
      import('./v4_4/wasm/bridge'),
      import('./v4_4/wasm/catalog'),
    ]);
    const ex = await bridgeMod.loadEyeWasm();
    const handle = new bridgeMod.WasmEyeHandle(ex, seed);
    const blitter = new OffscreenBlitter();
    const irisIds = catMod.IRIS_LIST.map((x: { id: string }) => x.id);
    const skinIds = catMod.SKIN_LIST.map((x: { id: string }) => x.id);
    let lastEmo = '';

    const sync = (st: SharedEyeState) => {
      const rm = parseRenderMode(st.renderMode);
      const cfg = structuredClone(catMod.DEFAULT_CONFIG);
      cfg.anatomy = st.anatomy;
      cfg.emotion = st.emotion;
      cfg.intensity = st.intensity;
      cfg.autoReturn = false;
      cfg.behavior = st.behavior;
      cfg.renderMode = rm.mode as typeof cfg.renderMode;
      cfg.pixelMode = rm.pixelMode;
      cfg.pixelSmoothing = st.pixelAA;
      cfg.pixelDither = st.pixelDither;
      cfg.pixelGrid = st.pixelGrid;
      cfg.colorMode = st.colorMode as typeof cfg.colorMode;
      cfg.iris = mapIris(st.iris, irisIds, PROFILE_DEFAULT_IRIS[st.anatomy]) as typeof cfg.iris;
      cfg.skin = mapSkin(st.skin, skinIds) as typeof cfg.skin;
      cfg.skinAdjust = { hue: st.skinHue, brightness: st.skinBrightness, saturation: st.skinSaturation, temperature: st.skinTemperature };
      cfg.pupilReactions = {
        ...cfg.pupilReactions,
        rageSlitStrength: st.rageSlit,
        loveDilationMax: st.loveDilation,
        heartEnabled: true,
        heartSize: st.heartSize,
        heartColor: st.heartColor,
        heartGlow: st.heartGlow,
      };
      const ps = st.pupilShape === 'ovoid' ? 'round' : st.pupilShape;
      cfg.anatomyParams[st.anatomy].pupilMode = ps as typeof cfg.anatomyParams.entity.pupilMode;
      cfg.zoom = st.zoom;
      cfg.density = st.density;
      handle.syncConfig(cfg, Math.max(0, (st.zoom - 1) * 1.4));
      if (lastEmo !== st.emotion) {
        lastEmo = st.emotion;
        handle.setEmotion(st.emotion, st.intensity);
      }
    };

    // Fast-forward boot so eye opens smoothly right away
    for (let i = 0; i < 40; i++) handle.step(0.05);

    return {
      engineId,
      sync,
      stepAndDraw(ctx, w, h, _dpr, dt, st) {
        const rm = parseRenderMode(st.renderMode);
        const { cols, rows, cellW, cellH } = computeGrid(w, h, rm.isPixel, st.density);
        const t0 = performance.now();
        if (!st.paused) handle.step(dt);
        handle.render(cols, rows, w, h, cellW, cellH, st.zoom);
        const t1 = performance.now();
        ctx.fillStyle = '#060709';
        ctx.fillRect(0, 0, w, h);
        const meta = handle.getFrameMeta();
        if (handle.lastIsPixel) {
          const pw = handle.pixW;
          const ph = handle.pixH;
          const dw = pw * meta.stepX;
          const dh = ph * meta.stepY;
          blitter.blit(ctx, handle.getRgbaView(), pw, ph, meta.ox, meta.oy, dw, dh, rm.pixelMode === 'hd' && st.pixelAA);
          if (st.pixelGrid && rm.pixelMode === 'halfblock') drawGridOverlay(ctx, meta.ox, meta.oy, cols, rows, cellW, cellH, dw, dh);
          const t2 = performance.now();
          return { wasmMs: t1 - t0, drawMs: t2 - t1, totalMs: t2 - t0, pixW: pw, pixH: ph, cols, rows, asciiPath: 'pixel' };
        }
        const av = handle.getAsciiViews();
        drawAsciiRgbBytes(ctx, blitter, av.chars, av.fg, av.bg, av.hasBg, handle.cols, handle.rows, meta.ox, meta.oy, cellW, cellH, false);
        const t2 = performance.now();
        return { wasmMs: t1 - t0, drawMs: t2 - t1, totalMs: t2 - t0, pixW: handle.cols, pixH: handle.rows, cols: handle.cols, rows: handle.rows, asciiPath: 'fillText' };
      },
      noticePointer: (nx, ny) => handle.noticePointer(nx, ny),
      blink: (dbl) => (dbl ? handle.doubleBlink() : handle.blink(1, 1)),
      triggerTear: () => handle.triggerTear(),
      startle: () => handle.startle(0.95),
      poke: () => handle.poke(),
      dispose: () => handle.dispose(),
    };
  }

  if (engineId === 'v180') {
    const [bridgeMod, cfgMod, rendMod] = await Promise.all([
      import('./v180/eye/wasmBridge'),
      import('./v180/eye/config'),
      import('./v180/eye/renderer'),
    ]);
    await bridgeMod.initEyeWasm();
    const renderer = new rendMod.EyeRenderer();
    const handle = renderer.handle;
    let curCfg = structuredClone(cfgMod.DEFAULT_CONFIG);
    let lastEmo = '';

    const sync = (st: SharedEyeState) => {
      const rm = parseRenderMode(st.renderMode);
      const emo = st.emotion === 'strongly-in-love' ? 'love' : st.emotion;
      curCfg = structuredClone(cfgMod.DEFAULT_CONFIG);
      curCfg.anatomy = st.anatomy;
      curCfg.emotion = emo;
      curCfg.intensity = st.intensity;
      curCfg.autoReturn = false;
      curCfg.behavior = st.behavior;
      curCfg.autonomous = st.behavior !== 'manual';
      curCfg.renderStyle = rm.mode as typeof curCfg.renderStyle;
      curCfg.pixelMode = rm.pixelMode;
      curCfg.pixelAA = st.pixelAA;
      curCfg.pixelDither = st.pixelDither;
      curCfg.pixelGrid = st.pixelGrid;
      curCfg.colorMode = st.colorMode as typeof curCfg.colorMode;
      curCfg.iris = mapIris(st.iris, cfgMod.IRIS_IDS, PROFILE_DEFAULT_IRIS[st.anatomy]) as typeof curCfg.iris;
      curCfg.skinTone = mapSkin(st.skin, cfgMod.SKIN_IDS) as typeof curCfg.skinTone;
      const ps = st.pupilShape === 'heart' || st.pupilShape === 'ovoid' ? 'auto' : st.pupilShape;
      curCfg.anatomyParams[st.anatomy].pupilShape = ps as typeof curCfg.anatomyParams.entity.pupilShape;
      curCfg.zoom = st.zoom;
      curCfg.density = 1 / Math.max(0.55, st.density);
      if (lastEmo !== emo) {
        lastEmo = emo;
        const idx = cfgMod.EMOTION_IDS.indexOf(emo);
        if (idx >= 0) handle.ex.eye_set_emotion(handle.ptr, idx, st.intensity, 0);
      }
    };

    for (let i = 0; i < 40; i++) handle.ex.eye_step(handle.ptr, 0.05);

    return {
      engineId,
      sync,
      stepAndDraw(ctx, w, h, dpr, dt, st, fontGen) {
        const rm = parseRenderMode(st.renderMode);
        const { cols, rows, cellW, cellH } = computeGrid(w, h, rm.isPixel, st.density);
        const view = { w, h, cellW, cellH, zoom: st.zoom };
        renderer.fontGen = fontGen;
        const t0 = performance.now();
        if (!st.paused) handle.ex.eye_step(handle.ptr, dt);
        renderer.shade(cols, rows, view, curCfg);
        const t1 = performance.now();
        renderer.draw(ctx, view, curCfg, Math.min(1.5, dpr));
        const t2 = performance.now();
        const note = st.emotion === 'strongly-in-love' ? 'love (нет ♥)' : st.anatomy === 'feminine' ? 'v2 Fem' : undefined;
        return {
          wasmMs: t1 - t0,
          drawMs: t2 - t1,
          totalMs: t2 - t0,
          pixW: renderer.rgbaW || renderer.cols,
          pixH: renderer.rgbaH || renderer.rows,
          cols: renderer.cols,
          rows: renderer.rows,
          asciiPath: rm.isPixel ? 'pixel' : 'rust-atlas',
          fallbackNote: note,
        };
      },
      noticePointer: (nx, ny) => handle.ex.eye_notice_pointer(handle.ptr, nx * 0.65, ny * 0.45),
      blink: (dbl) => (dbl ? handle.ex.eye_double_blink(handle.ptr) : handle.ex.eye_blink(handle.ptr, 1, 1)),
      triggerTear: () => handle.ex.eye_trigger_tear(handle.ptr),
      startle: () => handle.ex.eye_startle(handle.ptr, 0.95),
      poke: () => handle.ex.eye_poke(handle.ptr),
      dispose: () => renderer.dispose(),
    };
  }

  if (engineId === 'v2_4') {
    const [engMod, catMod] = await Promise.all([
      import('./v2_4/eye/wasmEngine'),
      import('./v2_4/eye/catalog'),
    ]);
    const ex = await engMod.loadWasmExports();
    const handle = new engMod.WasmEyeHandle(ex, seed);
    const blitter = new OffscreenBlitter();
    const irisIds = catMod.IRIS_LIST.map((x: { id: string }) => x.id);
    const skinIds = catMod.SKIN_LIST.map((x: { id: string }) => x.id);

    const sync = (st: SharedEyeState) => {
      const rm = parseRenderMode(st.renderMode);
      const cfg = structuredClone(catMod.DEFAULT_CONFIG);
      cfg.anatomy = st.anatomy;
      cfg.emotion = st.emotion;
      cfg.intensity = st.intensity;
      cfg.autoReturn = false;
      cfg.behavior = st.behavior;
      cfg.renderMode = rm.mode as typeof cfg.renderMode;
      cfg.pixelMode = rm.pixelMode;
      cfg.pixelAA = st.pixelAA;
      cfg.pixelDither = st.pixelDither;
      cfg.pixelGrid = st.pixelGrid;
      cfg.colorMode = st.colorMode as typeof cfg.colorMode;
      cfg.iris = mapIris(st.iris, irisIds, PROFILE_DEFAULT_IRIS[st.anatomy]);
      cfg.skin = mapSkin(st.skin, skinIds);
      cfg.skinAdjust = {
        ...cfg.skinAdjust,
        hueShift: st.skinHue,
        brightness: 1 + st.skinBrightness,
        saturation: st.skinSaturation,
        temperature: st.skinTemperature,
      };
      cfg.heartPupil = { ...cfg.heartPupil, enabled: true, size: st.heartSize, color: st.heartColor, glowIntensity: st.heartGlow };
      cfg.rageSlit = { ...cfg.rageSlit, humanEnabled: true, intensity: st.rageSlit };
      cfg.loveDilation = { ...cfg.loveDilation, maxSize: st.loveDilation };
      const ps = st.pupilShape === 'ovoid' ? 'round' : st.pupilShape;
      cfg.anatomyParams[st.anatomy].pupilShape = ps as typeof cfg.anatomyParams.entity.pupilShape;
      cfg.zoom = st.zoom;
      cfg.density = st.density;
      handle.syncConfig(cfg, false);
    };

    handle.forceOpen();

    return {
      engineId,
      sync,
      stepAndDraw(ctx, w, h, _dpr, dt, st) {
        const rm = parseRenderMode(st.renderMode);
        const { cols, rows, cellW, cellH } = computeGrid(w, h, rm.isPixel, st.density);
        const ox = (w - cols * cellW) * 0.5;
        const oy = (h - rows * cellH) * 0.5;
        const t0 = performance.now();
        handle.stepAndRender(st.paused ? 0 : dt, cols, rows, w, h, cellW, cellH, st.zoom);
        const t1 = performance.now();
        ctx.fillStyle = '#060709';
        ctx.fillRect(0, 0, w, h);
        const tel = handle.telemetryView();
        const pw = tel[10] | 0;
        const ph = tel[11] | 0;
        if (rm.isPixel && pw > 0 && ph > 0) {
          blitter.blit(ctx, handle.rgbaView(), pw, ph, ox, oy, cols * cellW, rows * cellH, st.pixelAA && rm.pixelMode === 'hd');
          if (st.pixelGrid && rm.pixelMode === 'halfblock') drawGridOverlay(ctx, ox, oy, cols, rows, cellW, cellH, cols * cellW, rows * cellH);
          const t2 = performance.now();
          return { wasmMs: t1 - t0, drawMs: t2 - t1, totalMs: t2 - t0, pixW: pw, pixH: ph, cols, rows, asciiPath: 'pixel' };
        }
        const n = cols * rows;
        drawAsciiRgbBytes(ctx, blitter, handle.charsView(n), handle.fgView(n), handle.bgView(n), handle.hasBgView(n), cols, rows, ox, oy, cellW, cellH, false);
        const t2 = performance.now();
        return { wasmMs: t1 - t0, drawMs: t2 - t1, totalMs: t2 - t0, pixW: cols, pixH: rows, cols, rows, asciiPath: 'fillText' };
      },
      noticePointer: (nx, ny) => handle.noticeCursor(nx * 0.65, ny * 0.45),
      blink: (dbl) => handle.blink(1, 1, !!dbl),
      triggerTear: () => handle.triggerTear(),
      startle: () => handle.flinch(0.95, 0.9),
      poke: () => handle.flinch(1.0, 1.0),
      dispose: () => handle.destroy(),
    };
  }

  if (engineId === 'v1_4') {
    const [bridgeMod, catMod] = await Promise.all([
      import('./v1_4/eye/wasmBridge'),
      import('./v1_4/eye/catalog'),
    ]);
    const ctrl = await bridgeMod.EyeController.create({ ...structuredClone(catMod.DEFAULT_CONFIG), seed });
    ctrl.skipBoot();
    const blitter = new OffscreenBlitter();
    const irisIds = catMod.IRIS_LIST.map((x: { id: string }) => x.id);
    const skinIds = catMod.SKIN_LIST.map((x: { id: string }) => x.id);

    const sync = (st: SharedEyeState) => {
      const rm = parseRenderMode(st.renderMode);
      ctrl.setConfig(
        {
          anatomy: st.anatomy,
          emotion: st.emotion,
          intensity: st.intensity,
          autoReturn: false,
          behavior: st.behavior,
          autonomous: st.behavior !== 'manual',
          renderMode: rm.mode as typeof catMod.DEFAULT_CONFIG.renderMode,
          pixelMode: rm.pixelMode,
          pixelSmoothing: st.pixelAA,
          pixelGrid: st.pixelGrid,
          colorMode: st.colorMode as typeof catMod.DEFAULT_CONFIG.colorMode,
          iris: mapIris(st.iris, irisIds, PROFILE_DEFAULT_IRIS[st.anatomy]),
          skin: mapSkin(st.skin, skinIds),
          skinAdjust: { hue: st.skinHue, brightness: st.skinBrightness, saturation: st.skinSaturation, temperature: st.skinTemperature },
          rageSlitStrength: st.rageSlit,
          loveDilationMax: st.loveDilation,
          zoom: st.zoom,
          density: st.density,
        },
        true,
      );
      ctrl.setHeartPupil({ enabled: true, size: st.heartSize, color: st.heartColor, glow: st.heartGlow });
      ctrl.setAnatomyParams({ pupilShape: st.pupilShape }, st.anatomy);
    };

    return {
      engineId,
      sync,
      stepAndDraw(ctx, w, h, _dpr, dt, st) {
        const rm = parseRenderMode(st.renderMode);
        const { cols, rows, cellW, cellH } = computeGrid(w, h, rm.isPixel, st.density);
        const t0 = performance.now();
        ctrl.stepAndShade(cols, rows, w, h, cellW, cellH, st.zoom, st.paused ? 0 : dt);
        const t1 = performance.now();
        ctx.fillStyle = '#060709';
        ctx.fillRect(0, 0, w, h);
        if (rm.isPixel) {
          const fr = ctrl.readPixelFrame();
          const dw = fr.pw * fr.stepX;
          const dh = fr.ph * fr.stepY;
          blitter.blit(ctx, fr.rgba, fr.pw, fr.ph, fr.ox, fr.oy, dw, dh, rm.pixelMode === 'hd' && st.pixelAA);
          if (st.pixelGrid && rm.pixelMode === 'halfblock') drawGridOverlay(ctx, fr.ox, fr.oy, cols, rows, cellW, cellH, dw, dh);
          const t2 = performance.now();
          return { wasmMs: t1 - t0, drawMs: t2 - t1, totalMs: t2 - t0, pixW: fr.pw, pixH: fr.ph, cols, rows, asciiPath: 'pixel' };
        }
        const af = ctrl.readAsciiFrame();
        drawAsciiRgbBytes(ctx, blitter, af.chars, af.fg, new Uint8Array(af.bgRgba.buffer, af.bgRgba.byteOffset, af.bgRgba.byteLength), null, af.cols, af.rows, af.ox, af.oy, cellW, cellH, true);
        const t2 = performance.now();
        return { wasmMs: t1 - t0, drawMs: t2 - t1, totalMs: t2 - t0, pixW: af.cols, pixH: af.rows, cols: af.cols, rows: af.rows, asciiPath: 'fillText' };
      },
      noticePointer: (nx, ny) => ctrl.noticePointer(nx, ny),
      blink: (dbl) => ctrl.blink({ depth: 1, slow: 1, double: !!dbl }),
      triggerTear: () => ctrl.triggerTear(),
      startle: () => ctrl.startle(0.95),
      poke: () => ctrl.poke(),
      dispose: () => ctrl.dispose(),
    };
  }

  if (engineId === 'v5_4') {
    const [bridgeMod, catMod] = await Promise.all([
      import('./v5_4/wasm/bridge'),
      import('./v5_4/eye/catalog'),
    ]);
    await bridgeMod.ensureWasmReady();
    const bridge = new bridgeMod.EyeBridge();
    const eng = bridge.engine;
    const blitter = new OffscreenBlitter();
    const irisIds = catMod.IRIS_LIST.map((x: { id: string }) => x.id);
    const skinIds = catMod.SKIN_LIST.map((x: { id: string }) => x.id);
    let lastEmo = '';

    const sync = (st: SharedEyeState) => {
      const rm = parseRenderMode(st.renderMode);
      const cfg = JSON.parse(eng.get_config_json());
      cfg.anatomy = st.anatomy;
      cfg.emotion = st.emotion;
      cfg.intensity = st.intensity;
      cfg.autoReturn = false;
      cfg.behavior = st.behavior;
      cfg.renderMode = rm.mode;
      cfg.pixelMode = rm.pixelMode;
      cfg.pixelSmoothing = st.pixelAA;
      cfg.pixelDither = st.pixelDither;
      cfg.pixelGrid = st.pixelGrid;
      cfg.colorMode = st.colorMode;
      cfg.iris = mapIris(st.iris, irisIds, PROFILE_DEFAULT_IRIS[st.anatomy]);
      cfg.skin = mapSkin(st.skin, skinIds);
      if (cfg.skinAdjust) {
        cfg.skinAdjust.hue = st.skinHue;
        cfg.skinAdjust.brightness = st.skinBrightness;
        cfg.skinAdjust.saturation = st.skinSaturation;
        cfg.skinAdjust.temperature = st.skinTemperature;
      }
      if (cfg.pupil) {
        cfg.pupil.rageSlitStrength = st.rageSlit;
        cfg.pupil.lovePupilMax = st.loveDilation;
      }
      if (cfg.heartPupil) {
        cfg.heartPupil.enabled = true;
        cfg.heartPupil.size = st.heartSize;
        cfg.heartPupil.color = st.heartColor;
        cfg.heartPupil.glow = st.heartGlow;
      }
      if (cfg.anatomyParams?.[st.anatomy]) {
        cfg.anatomyParams[st.anatomy].pupilShape = st.pupilShape;
      }
      cfg.zoom = st.zoom;
      cfg.density = st.density;
      eng.set_config_json(JSON.stringify(cfg));
      if (lastEmo !== st.emotion) {
        lastEmo = st.emotion;
        eng.set_emotion(st.emotion, st.intensity);
      }
    };

    eng.snap_steady();

    return {
      engineId,
      sync,
      stepAndDraw(ctx, w, h, _dpr, dt, st) {
        const rm = parseRenderMode(st.renderMode);
        const { cols, rows, cellW, cellH } = computeGrid(w, h, rm.isPixel, st.density);
        const t0 = performance.now();
        eng.step_and_render(st.paused ? 0 : dt, cols, rows, w, h, cellW, cellH, st.zoom);
        const t1 = performance.now();
        const memBuf = bridgeMod.getWasmMemory().buffer;
        ctx.fillStyle = '#060709';
        ctx.fillRect(0, 0, w, h);
        if (eng.last_is_pixel()) {
          const pw = eng.pix_w();
          const ph = eng.pix_h();
          const src = new Uint8ClampedArray(memBuf, eng.pixel_rgba_ptr(), eng.pixel_rgba_len());
          const pox = eng.pix_ox();
          const poy = eng.pix_oy();
          const dw = pw * eng.pix_step_x();
          const dh = ph * eng.pix_step_y();
          blitter.blit(ctx, src, pw, ph, pox, poy, dw, dh, rm.pixelMode === 'hd' && st.pixelAA);
          if (st.pixelGrid && rm.pixelMode === 'halfblock') drawGridOverlay(ctx, pox, poy, cols, rows, cellW, cellH, dw, dh);
          const t2 = performance.now();
          return { wasmMs: t1 - t0, drawMs: t2 - t1, totalMs: t2 - t0, pixW: pw, pixH: ph, cols, rows, asciiPath: 'pixel' };
        }
        const ac = eng.cols();
        const ar = eng.rows();
        const n = ac * ar;
        const chars = new Uint32Array(memBuf, eng.ascii_chars_ptr(), n);
        const fg = new Uint8Array(memBuf, eng.ascii_fg_rgb_ptr(), n * 3);
        const bg = new Uint8Array(memBuf, eng.ascii_bg_rgba_ptr(), n * 4);
        drawAsciiRgbBytes(ctx, blitter, chars, fg, bg, null, ac, ar, eng.ox(), eng.oy(), cellW, cellH, true);
        const t2 = performance.now();
        return { wasmMs: t1 - t0, drawMs: t2 - t1, totalMs: t2 - t0, pixW: ac, pixH: ar, cols: ac, rows: ar, asciiPath: 'fillText' };
      },
      noticePointer: (nx, ny) => eng.notice_pointer(nx, ny),
      blink: (dbl) => eng.blink(1, 1, !!dbl),
      triggerTear: () => eng.trigger_tear(),
      startle: () => eng.startle(0.95),
      poke: () => eng.poke(),
      dispose: () => eng.free(),
    };
  }

  // v1_3 (1st-best-eye-v3-1st-try)
  const [bridgeMod, catMod] = await Promise.all([
    import('./v1_3/eye/wasmBridge'),
    import('./v1_3/eye/catalog'),
  ]);
  const ex = await bridgeMod.initWasm();
  const handle = new bridgeMod.WasmEyeHandle(ex, seed);
  const blitter = new OffscreenBlitter();
  const irisIds = catMod.IRIS_LIST.map((x: { id: string }) => x.id);
  const skinIds = catMod.SKINS.map((x: { id: string }) => x.id);

  const sync = (st: SharedEyeState) => {
    const rm = parseRenderMode(st.renderMode);
    const cfg = structuredClone(catMod.DEFAULT_CONFIG);
    cfg.anatomy = st.anatomy;
    cfg.emotion = st.emotion;
    cfg.intensity = st.intensity;
    cfg.autoReturn = false;
    cfg.behavior = st.behavior;
    cfg.renderMode = rm.mode as typeof cfg.renderMode;
    cfg.pixelMode = rm.pixelMode;
    cfg.pixelSmoothing = st.pixelAA;
    cfg.pixelDither = st.pixelDither;
    cfg.pixelGrid = st.pixelGrid;
    cfg.colorMode = st.colorMode as typeof cfg.colorMode;
    cfg.iris = mapIris(st.iris, irisIds, PROFILE_DEFAULT_IRIS[st.anatomy]) as typeof cfg.iris;
    cfg.skin = {
      ...cfg.skin,
      preset: mapSkin(st.skin, skinIds) as typeof cfg.skin.preset,
      brightness: st.skinBrightness,
      saturation: st.skinSaturation,
      warmth: st.skinTemperature * 2,
    };
    cfg.heart = { ...cfg.heart, enabled: true, size: st.heartSize, colorHex: st.heartColor, glow: st.heartGlow };
    cfg.pupilEmotions = { ...cfg.pupilEmotions, loveMaxDilation: st.loveDilation, rageSlitEnabled: st.rageSlit > 0.1 };
    cfg.anatomyParams[st.anatomy].pupilShape = st.pupilShape;
    cfg.zoom = st.zoom;
    cfg.density = st.density;
    handle.syncConfig(cfg);
  };

  for (let i = 0; i < 40; i++) handle.step(0.05);

  return {
    engineId: 'v1_3',
    sync,
    stepAndDraw(ctx, w, h, _dpr, dt, st) {
      const rm = parseRenderMode(st.renderMode);
      const { cols, rows, cellW, cellH } = computeGrid(w, h, rm.isPixel, st.density);
      const t0 = performance.now();
      if (!st.paused) handle.step(dt);
      ctx.fillStyle = '#060709';
      ctx.fillRect(0, 0, w, h);
      if (rm.isPixel) {
        const pw = Math.min(480, rm.pixelMode === 'hd' ? Math.round(cols * 1.45) : cols);
        const ph = Math.min(300, rm.pixelMode === 'hd' ? Math.round(rows * 2.5) : rows * 2);
        const rgba = handle.renderPixel(pw, ph, w, h, st.zoom);
        const t1 = performance.now();
        const aspect = w / Math.max(1, h);
        const dw = w;
        const dh = w / aspect;
        blitter.blit(ctx, rgba, pw, ph, 0, 0, dw, dh, rm.pixelMode === 'hd' && st.pixelAA);
        const t2 = performance.now();
        const note = st.anatomy === 'masculine' ? 'v1 Masc' : st.anatomy === 'feminine' ? 'v2 Fem' : undefined;
        return { wasmMs: t1 - t0, drawMs: t2 - t1, totalMs: t2 - t0, pixW: pw, pixH: ph, cols, rows, asciiPath: 'pixel', fallbackNote: note };
      }
      const av = handle.renderAscii(cols, rows, w, h, cellW, cellH, st.zoom);
      const t1 = performance.now();
      bridgeMod.drawAsciiGrid(ctx, w, h, cols, rows, cellW, cellH, av);
      const t2 = performance.now();
      return { wasmMs: t1 - t0, drawMs: t2 - t1, totalMs: t2 - t0, pixW: cols, pixH: rows, cols, rows, asciiPath: 'fillText' };
    },
    noticePointer: (nx, ny) => handle.noticeCursor(nx * 0.65, ny * 0.45),
    blink: () => handle.blink(1, 1),
    triggerTear: () => handle.triggerTear(),
    startle: () => handle.startle(0.95),
    poke: () => handle.poke(),
    dispose: () => handle.dispose(),
  };
}

export interface BrowserBenchRow {
  engineId: LiveEngineId;
  initMs: number;
  masc320Ms: number;
  fem320Ms: number;
  ent320Ms: number;
  masc200Ms: number;
  ascii140Ms: number;
  asciiTotalMs: number;
  asciiPath: 'rust-atlas' | 'fillText';
}

export async function runBrowserBenchmark(
  engineIds: LiveEngineId[],
  onProgress: (msg: string) => void,
): Promise<BrowserBenchRow[]> {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const out: BrowserBenchRow[] = [];
  const runCase = (inst: LiveEyeInstance, st: SharedEyeState, w: number, h: number, iters = 18) => {
    inst.sync(st);
    for (let i = 0; i < 4; i++) inst.stepAndDraw(ctx, w, h, 1, 0, st, 0);
    let sumWasm = 0;
    let sumTotal = 0;
    let path: 'pixel' | 'rust-atlas' | 'fillText' = 'pixel';
    for (let i = 0; i < iters; i++) {
      const r = inst.stepAndDraw(ctx, w, h, 1, 0, st, 0);
      sumWasm += r.wasmMs;
      sumTotal += r.totalMs;
      path = r.asciiPath;
    }
    return { wasmMs: sumWasm / iters, totalMs: sumTotal / iters, path };
  };

  for (const id of engineIds) {
    onProgress(`Замер ${id}...`);
    await new Promise((r) => setTimeout(r, 20));
    const t0 = performance.now();
    const inst = await createLiveEye(id, 2026);
    const initMs = performance.now() - t0;
    const base: SharedEyeState = { ...DEFAULT_SHARED_STATE, behavior: 'manual', paused: true, density: 1.48 };
    const masc = runCase(inst, { ...base, anatomy: 'masculine', iris: 'steel' }, 960, 600);
    const fem = runCase(inst, { ...base, anatomy: 'feminine', iris: 'cerulean-aria' }, 960, 600);
    const ent = runCase(inst, { ...base, anatomy: 'entity', iris: 'ochre' }, 960, 600);
    const masc200 = runCase(inst, { ...base, anatomy: 'masculine', iris: 'steel', density: 0.98 }, 800, 480);
    const asc = runCase(inst, { ...base, anatomy: 'feminine', iris: 'cerulean-aria', renderMode: 'ascii', density: 1.0 }, 980, 540);
    inst.dispose();
    out.push({
      engineId: id,
      initMs,
      masc320Ms: masc.wasmMs,
      fem320Ms: fem.wasmMs,
      ent320Ms: ent.wasmMs,
      masc200Ms: masc200.wasmMs,
      ascii140Ms: asc.wasmMs,
      asciiTotalMs: asc.totalMs,
      asciiPath: asc.path === 'rust-atlas' ? 'rust-atlas' : 'fillText',
    });
  }
  onProgress('Готово');
  return out;
}
