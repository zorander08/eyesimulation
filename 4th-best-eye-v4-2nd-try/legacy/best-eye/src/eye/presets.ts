import {
  ANATOMIES,
  BACKDROPS,
  cloneAnatomyParams,
  DEFAULT_ANATOMY_PARAMS,
  DEFAULT_CONFIG,
  IRISES,
  LASH_COLORS,
  ORGANISMS,
  SKINS,
} from './config';
import { isValidEmotion } from './emotions';
import { RENDER_MODES } from './glyphs';
import { clamp } from './math';
import { COLOR_MODES } from './palettes';
import type { AnatomyId, AnatomyParams, EyeConfig, EyePreset } from './types';

const CONFIG_KEY = 'uncanny-eye:config:v3';
const PRESETS_KEY = 'uncanny-eye:presets:v3';

function sanitizeParams(anatomy: AnatomyId, raw: unknown): AnatomyParams {
  const base = { ...DEFAULT_ANATOMY_PARAMS[anatomy] };
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<AnatomyParams>;
  const num = (v: unknown, def: number, lo: number, hi: number) =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def;

  const validShapes = new Set(['auto', 'round', 'ovoid', 'slit', 'w-bar', 'diamond', 'expressive']);
  return {
    eyeWidth: num(r.eyeWidth, base.eyeWidth, 0.78, 1.24),
    eyeOpenness: num(r.eyeOpenness, base.eyeOpenness, 0.65, 1.35),
    canthalTilt: num(r.canthalTilt, base.canthalTilt, -0.18, 0.24),
    upperArch: num(r.upperArch, base.upperArch, 0.6, 1.4),
    lowerCurve: num(r.lowerCurve, base.lowerCurve, 0.45, 1.45),
    creaseHeight: num(r.creaseHeight, base.creaseHeight, 0.4, 1.6),
    hooding: num(r.hooding, base.hooding, 0, 1.25),
    irisSize: num(r.irisSize, base.irisSize, 0.72, 1.28),
    irisOval: num(r.irisOval, base.irisOval, 0.9, 1.16),
    limbalStrength: num(r.limbalStrength, base.limbalStrength, 0.2, 1.8),
    irisGlow: num(r.irisGlow, base.irisGlow, 0, 1.85),
    pupilShape: typeof r.pupilShape === 'string' && validShapes.has(r.pupilShape) ? r.pupilShape : base.pupilShape,
    veinAmount: num(r.veinAmount, base.veinAmount, 0, 1.6),
    lashLength: num(r.lashLength, base.lashLength, 0, 1.7),
    lashDensity: num(r.lashDensity, base.lashDensity, 0, 1.5),
    lashCurl: num(r.lashCurl, base.lashCurl, 0.25, 1.7),
    lowerLashes: num(r.lowerLashes, base.lowerLashes, 0, 1.6),
    lashLine: num(r.lashLine, base.lashLine, 0.2, 1.6),
    wingLength: num(r.wingLength, base.wingLength, 0, 1.6),
    filamentLength: num(r.filamentLength, base.filamentLength, 0.25, 1.65),
    mantlePleats: num(r.mantlePleats, base.mantlePleats, 0.15, 1.7),
  };
}

export function sanitizeConfig(raw: unknown): EyeConfig {
  const d = DEFAULT_CONFIG;
  if (!raw || typeof raw !== 'object') {
    return { ...d, anatomyParams: cloneAnatomyParams() };
  }
  const r = raw as Partial<EyeConfig>;
  const num = (v: unknown, def: number, lo: number, hi: number) =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def;
  const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);

  const validBehaviors = new Set(['follow', 'auto', 'stare', 'reading', 'scan', 'manual']);
  const validFills = new Set(['void', 'veil', 'solid']);
  const validPix = new Set(['halfblock', 'hd']);

  const rawParams = (r.anatomyParams ?? {}) as Partial<Record<AnatomyId, unknown>>;

  return {
    anatomy: r.anatomy && r.anatomy in ANATOMIES ? r.anatomy : d.anatomy,
    anatomyParams: {
      entity: sanitizeParams('entity', rawParams.entity),
      masculine: sanitizeParams('masculine', rawParams.masculine),
      feminine: sanitizeParams('feminine', rawParams.feminine),
    },
    syncAnatomyLook: bool(r.syncAnatomyLook, d.syncAnatomyLook),
    emotion: isValidEmotion(r.emotion) ? r.emotion : d.emotion,
    intensity: num(r.intensity, d.intensity, 0, 1),
    autoReturn: bool(r.autoReturn, d.autoReturn),
    behavior: r.behavior && validBehaviors.has(r.behavior) ? r.behavior : d.behavior,
    renderMode: r.renderMode && r.renderMode in RENDER_MODES ? r.renderMode : d.renderMode,
    customGlyphs: typeof r.customGlyphs === 'string' && r.customGlyphs.length <= 160 ? r.customGlyphs : d.customGlyphs,
    customGlyphsAutoSort: bool(r.customGlyphsAutoSort, d.customGlyphsAutoSort),
    customGlyphsInvert: bool(r.customGlyphsInvert, d.customGlyphsInvert),
    customGlyphsContours: bool(r.customGlyphsContours, d.customGlyphsContours),
    pixelMode: r.pixelMode && validPix.has(r.pixelMode) ? r.pixelMode : d.pixelMode,
    pixelSmoothing: bool(r.pixelSmoothing, d.pixelSmoothing),
    pixelGrid: bool(r.pixelGrid, d.pixelGrid),
    colorMode: r.colorMode && r.colorMode in COLOR_MODES ? r.colorMode : d.colorMode,
    cellFill: r.cellFill && validFills.has(r.cellFill) ? r.cellFill : d.cellFill,
    backdrop: r.backdrop && r.backdrop in BACKDROPS ? r.backdrop : d.backdrop,
    iris: r.iris && r.iris in IRISES ? r.iris : d.iris,
    organism: r.organism && r.organism in ORGANISMS ? r.organism : d.organism,
    skin: r.skin && r.skin in SKINS ? r.skin : d.skin,
    lashColor: r.lashColor && r.lashColor in LASH_COLORS ? r.lashColor : d.lashColor,
    brightness: num(r.brightness, d.brightness, 0.55, 1.5),
    contrast: num(r.contrast, d.contrast, 0.6, 1.6),
    saturation: num(r.saturation, d.saturation, 0, 1.8),
    reflections: num(r.reflections, d.reflections, 0, 1.8),
    detail: num(r.detail, d.detail, 0.25, 1.5),
    light: num(r.light, d.light, 0, 1),
    pupilScale: num(r.pupilScale, d.pupilScale, 0.4, 2.0),
    speed: num(r.speed, d.speed, 0.2, 2.5),
    blinkRate: num(r.blinkRate, d.blinkRate, 0, 3.0),
    organicity: num(r.organicity, d.organicity, 0, 1.4),
    smoothness: num(r.smoothness, d.smoothness, 0.3, 2.2),
    showFilaments: bool(r.showFilaments, d.showFilaments),
    showSpores: bool(r.showSpores, d.showSpores),
    zoom: num(r.zoom, d.zoom, 0.65, 1.9),
    density: num(r.density, d.density, 0.6, 1.5),
  };
}

export function loadSavedConfig(): EyeConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    return sanitizeConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveConfig(config: EyeConfig): void {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function clearSavedConfig(): void {
  try {
    localStorage.removeItem(CONFIG_KEY);
  } catch {
    // ignore
  }
}

export function loadUserPresets(): EyePreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is EyePreset =>
        Boolean(p) &&
        typeof p.id === 'string' &&
        typeof p.name === 'string' &&
        p.anatomy in ANATOMIES &&
        typeof p.patch === 'object',
    );
  } catch {
    return [];
  }
}

export function saveUserPresets(presets: EyePreset[]): void {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets.slice(0, 40)));
  } catch {
    // ignore
  }
}

export function createPresetFromConfig(name: string, config: EyeConfig): EyePreset {
  const irisMeta = IRISES[config.iris];
  const bodySwatch =
    config.anatomy === 'entity' ? ORGANISMS[config.organism].swatch : SKINS[config.skin].swatch;
  const { anatomyParams, ...rest } = config;
  return {
    id: `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim().slice(0, 40) || 'Мой пресет',
    subtitle: `${ANATOMIES[config.anatomy].label} · ${RENDER_MODES[config.renderMode].label}`,
    anatomy: config.anatomy,
    builtIn: false,
    createdAt: Date.now(),
    swatch: [bodySwatch, irisMeta.swatch],
    patch: {
      ...rest,
      params: { ...anatomyParams[config.anatomy] },
    },
  };
}
