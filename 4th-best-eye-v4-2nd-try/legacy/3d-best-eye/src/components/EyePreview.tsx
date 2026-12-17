import { memo, useEffect, useState } from 'react';
import { DEFAULT_CONFIG } from '../eye/config';
import { cloneProfile, EMOTIONS } from '../eye/emotions';
import { cloneAnatomyParams } from '../eye/profiles';
import { EyeRenderer } from '../eye/renderer';
import type {
  AnatomyProfileId,
  CellFillMode,
  ColorModeId,
  EmotionId,
  EyeConfig,
  EyePose,
  GlyphStyleId,
  IrisId,
  OrganismId,
  RenderMode,
  SkinId,
} from '../eye/types';

// Shared lightweight offscreen renderer + bounded image cache for crisp real previews
const sharedRenderer = new EyeRenderer();
let sharedCanvas: HTMLCanvasElement | null = null;
const thumbCache = new Map<string, string>();
const MAX_CACHE = 160;

export interface EyePreviewProps {
  anatomy: AnatomyProfileId;
  emotion?: EmotionId;
  renderMode?: RenderMode;
  glyphStyle?: GlyphStyleId;
  customGlyphs?: string;
  cellFill?: CellFillMode;
  colorMode?: ColorModeId;
  iris?: IrisId;
  skin?: SkinId;
  organism?: OrganismId;
  width?: number;
  height?: number;
  zoom?: number;
  className?: string;
}

function renderThumbDataUrl(opts: Required<Omit<EyePreviewProps, 'className'>>): string {
  const key = [
    opts.anatomy,
    opts.emotion,
    opts.renderMode,
    opts.glyphStyle,
    opts.glyphStyle === 'custom' ? opts.customGlyphs : '',
    opts.cellFill,
    opts.colorMode,
    opts.iris,
    opts.skin,
    opts.organism,
    opts.width,
    opts.height,
    opts.zoom,
  ].join('|');

  const hit = thumbCache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return '';

  if (!sharedCanvas) sharedCanvas = document.createElement('canvas');
  sharedCanvas.width = opts.width;
  sharedCanvas.height = opts.height;
  const ctx = sharedCanvas.getContext('2d', { alpha: false });
  if (!ctx) return '';

  const cfg: EyeConfig = {
    ...DEFAULT_CONFIG,
    anatomy: opts.anatomy,
    anatomyParams: cloneAnatomyParams(),
    emotion: opts.emotion,
    renderMode: opts.renderMode,
    glyphStyle: opts.glyphStyle,
    customGlyphs: opts.customGlyphs,
    cellFill: opts.cellFill,
    colorMode: opts.colorMode,
    iris: opts.iris,
    skin: opts.skin,
    organism: opts.organism,
    zoom: opts.zoom,
    showSpores: false,
  };

  const prof = cloneProfile(EMOTIONS[opts.emotion].profile);
  const isDream = opts.emotion === 'dream';
  const isSad = opts.emotion === 'sadness';
  const pose: EyePose = {
    time: 2.4,
    yaw: opts.emotion === 'fear' ? 0.22 : opts.emotion === 'disgust' ? -0.22 : 0.0,
    pitch: isSad ? 0.22 : opts.emotion === 'sleepy' ? 0.1 : -0.01,
    velYaw: 0,
    velPitch: 0,
    lid: isDream ? 0.0 : 1.0,
    profile: prof,
    pupil: prof.pupilSize,
    moisture: prof.moisture,
    tearPool: isSad ? 0.92 : 0,
    tears: isSad
      ? [{ t: 0.34, x: 0.01, yOffset: 0.22, vy: 0.16, radius: 0.056, swell: 1, alpha: 0.96, seed: 1.2 }]
      : [],
    exposure: 1.02,
    flinch: 0,
    breath: 0,
    pulsePhase: 1.1,
    tremorX: 0,
    tremorY: 0,
    intensity: 1.0,
  };

  let cellW: number;
  let cellH: number;
  if (opts.renderMode === 'pixel') {
    cellW = Math.max(1.5, opts.width / 96);
    cellH = cellW * 2.0;
  } else {
    cellW = Math.max(3.6, opts.width / 38);
    cellH = cellW * 1.62;
  }
  const cols = Math.max(12, Math.floor(opts.width / cellW));
  const rows = Math.max(6, Math.floor(opts.height / cellH));

  sharedRenderer.shade(cols, rows, { w: opts.width, h: opts.height, cellW, cellH, zoom: opts.zoom }, pose, cfg);
  sharedRenderer.draw(ctx, { w: opts.width, h: opts.height, cellW, cellH, zoom: opts.zoom }, cfg);

  const url = sharedCanvas.toDataURL('image/png');
  if (thumbCache.size >= MAX_CACHE) {
    const first = thumbCache.keys().next().value;
    if (first) thumbCache.delete(first);
  }
  thumbCache.set(key, url);
  return url;
}

export const EyePreview = memo(function EyePreview({
  anatomy,
  emotion = 'neutral',
  renderMode = 'pixel',
  glyphStyle = 'ascii',
  customGlyphs = ' .:-=+*#%@',
  cellFill = 'veil',
  colorMode = 'truecolor',
  iris,
  skin,
  organism = 'abyssal',
  width = 160,
  height = 88,
  zoom = 1.12,
  className = '',
}: EyePreviewProps) {
  const resolvedIris = iris ?? DEFAULT_CONFIG.profileIris[anatomy];
  const resolvedSkin = skin ?? (anatomy === 'masculine' ? DEFAULT_CONFIG.profileSkin.masculine : DEFAULT_CONFIG.profileSkin.feminine);

  const [src, setSrc] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      const url = renderThumbDataUrl({
        anatomy,
        emotion,
        renderMode,
        glyphStyle,
        customGlyphs,
        cellFill,
        colorMode,
        iris: resolvedIris,
        skin: resolvedSkin,
        organism,
        width,
        height,
        zoom,
      });
      if (!cancelled) setSrc(url);
    };
    const id = typeof requestIdleCallback !== 'undefined'
      ? requestIdleCallback(run, { timeout: 120 })
      : window.setTimeout(run, 0);
    return () => {
      cancelled = true;
      if (typeof cancelIdleCallback !== 'undefined' && typeof id === 'number') cancelIdleCallback(id);
      else clearTimeout(id as number);
    };
  }, [
    anatomy, emotion, renderMode, glyphStyle, customGlyphs, cellFill, colorMode,
    resolvedIris, resolvedSkin, organism, width, height, zoom,
  ]);

  if (!src) {
    return <div className={`bg-[#060709] ${className}`} aria-hidden="true" />;
  }
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      className={`block object-cover select-none ${className}`}
    />
  );
});
