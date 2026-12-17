import { useEffect, useMemo, useState } from 'react';
import { ANATOMIES, cloneAnatomyDefaults, DEFAULT_CONFIG } from '../eye/config';
import { EyeRenderer } from '../eye/renderer';
import type {
  AnatomyId,
  ColorModeId,
  EmotionId,
  EyeConfig,
  IrisId,
  LashColorId,
  OrganismId,
  PupilShapeId,
  RenderStyleId,
  SkinToneId,
} from '../eye/types';

export interface EyeThumbnailProps {
  anatomy: AnatomyId;
  emotion?: EmotionId;
  renderStyle?: RenderStyleId;
  colorMode?: ColorModeId;
  iris?: IrisId;
  skinTone?: SkinToneId;
  organism?: OrganismId;
  lashColor?: LashColorId;
  pupilShape?: PupilShapeId;
  customGlyphs?: string;
  customGlyphAutoSort?: boolean;
  customGlyphInvert?: boolean;
  zoom?: number;
  width?: number;
  height?: number;
  className?: string;
}

const MAX_CACHE = 180;
const thumbCache = new Map<string, string>();
let sharedRenderer: EyeRenderer | null = null;
let sharedCanvas: HTMLCanvasElement | null = null;

type Job = { key: string; run: () => string; listeners: Set<(url: string) => void> };
const queue: Job[] = [];
const pending = new Map<string, Job>();
let rafId = 0;

function pumpQueue() {
  rafId = 0;
  const budgetStart = performance.now();
  while (queue.length > 0 && performance.now() - budgetStart < 9) {
    const job = queue.shift()!;
    pending.delete(job.key);
    let url = thumbCache.get(job.key);
    if (!url) {
      url = job.run();
      if (thumbCache.size >= MAX_CACHE) {
        const firstKey = thumbCache.keys().next().value;
        if (firstKey !== undefined) thumbCache.delete(firstKey);
      }
      thumbCache.set(job.key, url);
    }
    for (const fn of job.listeners) fn(url);
  }
  if (queue.length > 0) {
    rafId = requestAnimationFrame(pumpQueue);
  }
}

function renderThumbDataUrl(
  opts: Required<Pick<EyeThumbnailProps, 'anatomy' | 'emotion' | 'renderStyle' | 'colorMode' | 'zoom' | 'width' | 'height'>> & {
    iris?: IrisId;
    skinTone?: SkinToneId;
    organism?: OrganismId;
    lashColor?: LashColorId;
    pupilShape?: PupilShapeId;
    customGlyphs?: string;
    customGlyphAutoSort?: boolean;
    customGlyphInvert?: boolean;
  },
): string {
  if (typeof document === 'undefined') return '';
  if (!sharedRenderer) sharedRenderer = new EyeRenderer();
  if (!sharedCanvas) sharedCanvas = document.createElement('canvas');

  const isPixel = opts.renderStyle === 'pixel';
  const dpr = isPixel ? 1 : 2;
  const w = opts.width;
  const h = opts.height;
  sharedCanvas.width = w * dpr;
  sharedCanvas.height = h * dpr;
  const ctx = sharedCanvas.getContext('2d', { alpha: false });
  if (!ctx) return '';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const meta = ANATOMIES[opts.anatomy];
  const params = cloneAnatomyDefaults();
  if (opts.pupilShape) params[opts.anatomy].pupilShape = opts.pupilShape;

  const cfg: EyeConfig = {
    ...DEFAULT_CONFIG,
    anatomyParams: params,
    anatomy: opts.anatomy,
    emotion: opts.emotion,
    renderStyle: opts.renderStyle,
    colorMode: opts.colorMode,
    cellFill: opts.renderStyle === 'fullcolor-ascii' ? 'solid' : 'veil',
    iris: opts.iris ?? meta.defaultIris,
    skinTone: opts.skinTone ?? meta.defaultSkin,
    organism: opts.organism ?? meta.defaultOrganism,
    lashColor: opts.lashColor ?? 'auto',
    customGlyphs: opts.customGlyphs ?? DEFAULT_CONFIG.customGlyphs,
    customGlyphAutoSort: opts.customGlyphAutoSort ?? false,
    customGlyphInvert: opts.customGlyphInvert ?? false,
    pixelMode: 'halfblock',
    pixelAA: true,
    pixelDither: false,
    showSpores: false,
    zoom: opts.zoom,
  };

  const cellW = isPixel ? 1.85 : 4.2;
  const cellH = isPixel ? 3.4 : 6.8;
  const cols = Math.max(20, Math.floor(w / cellW));
  const rows = Math.max(10, Math.floor(h / cellH));
  const view = { w, h, cellW, cellH, zoom: opts.zoom };

  sharedRenderer.shadeSnapshot(opts.emotion, 0.96, 0, cols, rows, view, cfg);
  sharedRenderer.draw(ctx, view, cfg, dpr);
  return sharedCanvas.toDataURL('image/png');
}

export function EyeThumbnail({
  anatomy,
  emotion = 'neutral',
  renderStyle = 'pixel',
  colorMode = 'truecolor',
  iris,
  skinTone,
  organism,
  lashColor,
  pupilShape,
  customGlyphs,
  customGlyphAutoSort,
  customGlyphInvert,
  zoom = 1.15,
  width = 180,
  height = 88,
  className = '',
}: EyeThumbnailProps) {
  const key = useMemo(
    () =>
      [
        anatomy,
        emotion,
        renderStyle,
        colorMode,
        iris ?? '',
        skinTone ?? '',
        organism ?? '',
        lashColor ?? '',
        pupilShape ?? 'auto',
        renderStyle === 'custom'
          ? `${customGlyphs ?? ''}:${customGlyphAutoSort ? 1 : 0}:${customGlyphInvert ? 1 : 0}`
          : '',
        zoom.toFixed(2),
        width,
        height,
      ].join('|'),
    [
      anatomy,
      emotion,
      renderStyle,
      colorMode,
      iris,
      skinTone,
      organism,
      lashColor,
      pupilShape,
      customGlyphs,
      customGlyphAutoSort,
      customGlyphInvert,
      zoom,
      width,
      height,
    ],
  );

  const [src, setSrc] = useState<string>(() => thumbCache.get(key) ?? '');

  useEffect(() => {
    const cached = thumbCache.get(key);
    if (cached) {
      setSrc(cached);
      return;
    }
    let alive = true;
    const cb = (url: string) => {
      if (alive) setSrc(url);
    };
    let job = pending.get(key);
    if (!job) {
      job = {
        key,
        run: () =>
          renderThumbDataUrl({
            anatomy,
            emotion,
            renderStyle,
            colorMode,
            iris,
            skinTone,
            organism,
            lashColor,
            pupilShape,
            customGlyphs,
            customGlyphAutoSort,
            customGlyphInvert,
            zoom,
            width,
            height,
          }),
        listeners: new Set([cb]),
      };
      pending.set(key, job);
      queue.push(job);
      if (!rafId) rafId = requestAnimationFrame(pumpQueue);
    } else {
      job.listeners.add(cb);
    }
    return () => {
      alive = false;
      job?.listeners.delete(cb);
    };
  }, [
    key,
    anatomy,
    emotion,
    renderStyle,
    colorMode,
    iris,
    skinTone,
    organism,
    lashColor,
    pupilShape,
    customGlyphs,
    customGlyphAutoSort,
    customGlyphInvert,
    zoom,
    width,
    height,
  ]);

  return (
    <div className={`relative overflow-hidden bg-[#06070a] ${className}`}>
      {src ? (
        <img
          src={src}
          alt=""
          draggable={false}
          className="h-full w-full object-cover"
          style={renderStyle === 'pixel' ? { imageRendering: 'auto' } : undefined}
        />
      ) : (
        <div className="h-full w-full animate-pulse bg-[#0d1017]" />
      )}
    </div>
  );
}
