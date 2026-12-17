import {
  ANATOMIES,
  BACKGROUND_IDS,
  BEHAVIOR_IDS,
  CELL_FILL_IDS,
  cloneAnatomyDefaults,
  COLOR_MODES,
  DEFAULT_CONFIG,
  EMOTIONS,
  IRISES,
  LASH_COLORS,
  ORGANISMS,
  PUPIL_SHAPE_IDS,
  RENDER_STYLES,
  SKIN_TONES,
} from './config';
import type {
  AnatomyId,
  AnatomyParams,
  BackgroundModeId,
  BehaviorModeId,
  CellFillMode,
  EyeConfig,
  PupilShapeId,
  SkinToneId,
  UserPreset,
} from './types';

export const CONFIG_STORAGE_KEY = 'uncanny-eye:config:v4';
export const PRESETS_STORAGE_KEY = 'uncanny-eye:presets:v4';

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const num = (v: unknown, def: number, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def;
const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);

const VALID_SHAPES = new Set<string>(PUPIL_SHAPE_IDS);
const VALID_BEHAVIORS = new Set<string>(BEHAVIOR_IDS);
const VALID_FILLS = new Set<string>(CELL_FILL_IDS);
const VALID_BGS = new Set<string>(BACKGROUND_IDS);

function mapSkinAlias(raw: unknown): SkinToneId | null {
  if (typeof raw !== 'string') return null;
  if (raw in SKIN_TONES) return raw as SkinToneId;
  if (raw === 'warm-sand') return 'warm';
  if (raw === 'espresso') return 'umber';
  return null;
}

function mapBackdropAlias(raw: unknown): BackgroundModeId | null {
  if (typeof raw !== 'string') return null;
  if (VALID_BGS.has(raw)) return raw as BackgroundModeId;
  if (raw === 'auto') return 'theme';
  if (raw === 'carbon') return 'slate';
  if (raw === 'espresso') return 'warm';
  return null;
}

export function sanitizeAnatomyParams(anatomy: AnatomyId, raw: unknown, base?: AnatomyParams): AnatomyParams {
  const b = { ...(base ?? ANATOMIES[anatomy].defaults) };
  if (!raw || typeof raw !== 'object') return b;
  const r = raw as Record<string, unknown>;
  const rawShape = r.pupilShape;
  const pupilShape: PupilShapeId =
    typeof rawShape === 'string' && VALID_SHAPES.has(rawShape) ? (rawShape as PupilShapeId) : b.pupilShape;

  return {
    eyeWidth: num(r.eyeWidth, b.eyeWidth, 0.78, 1.24),
    eyeHeight: num(r.eyeHeight ?? r.eyeOpenness, b.eyeHeight, 0.68, 1.35),
    canthalTilt: num(r.canthalTilt, b.canthalTilt, -0.35, 0.45),
    hoodDepth: num(r.hoodDepth ?? r.hooding, b.hoodDepth, 0.0, 1.4),
    creaseHeight: num(r.creaseHeight, b.creaseHeight, 0.45, 1.6),
    irisSize: num(r.irisSize, b.irisSize, 0.72, 1.26),
    irisOval: num(r.irisOval, b.irisOval, 0.90, 1.16),
    lashLength: num(r.lashLength, b.lashLength, 0.0, 1.65),
    lashDensity: num(r.lashDensity, b.lashDensity, 0.0, 1.5),
    browVisible: bool(r.browVisible, b.browVisible),
    browArch: num(r.browArch, b.browArch, -0.35, 0.6),
    browThickness: num(r.browThickness, b.browThickness, 0.5, 1.6),
    pupilShape,
    irisGlow: num(r.irisGlow, b.irisGlow, 0.25, 1.75),
    limbalStrength: num(r.limbalStrength, b.limbalStrength, 0.2, 1.8),
    veinAmount: num(r.veinAmount, b.veinAmount, 0.0, 1.6),
    lashLine: num(r.lashLine, b.lashLine, 0.2, 1.6),
    lowerLashes: num(r.lowerLashes, b.lowerLashes, 0.0, 1.6),
    wingLength: num(r.wingLength, b.wingLength, 0.0, 1.6),
    filamentLength: num(r.filamentLength, b.filamentLength, 0.25, 1.65),
    mantlePleats: num(r.mantlePleats, b.mantlePleats, 0.15, 1.7),
  };
}

export function sanitizeConfig(raw: unknown, base?: EyeConfig): EyeConfig {
  const d = base ?? { ...DEFAULT_CONFIG, anatomyParams: cloneAnatomyDefaults() };
  if (!raw || typeof raw !== 'object') {
    return {
      ...d,
      anatomyParams: {
        entity: { ...d.anatomyParams.entity },
        masculine: { ...d.anatomyParams.masculine },
        feminine: { ...d.anatomyParams.feminine },
      },
    };
  }
  const r = raw as Record<string, unknown>;
  const rawParams = (r.anatomyParams ?? {}) as Partial<Record<AnatomyId, unknown>>;
  const renderRaw = r.renderStyle ?? r.renderMode;
  const skinRaw = mapSkinAlias(r.skinTone ?? r.skin);
  const bgRaw = mapBackdropAlias(r.backgroundMode ?? r.backdrop);

  return {
    anatomy: typeof r.anatomy === 'string' && r.anatomy in ANATOMIES ? (r.anatomy as AnatomyId) : d.anatomy,
    anatomyParams: {
      entity: sanitizeAnatomyParams('entity', rawParams.entity, d.anatomyParams.entity),
      masculine: sanitizeAnatomyParams('masculine', rawParams.masculine, d.anatomyParams.masculine),
      feminine: sanitizeAnatomyParams('feminine', rawParams.feminine, d.anatomyParams.feminine),
    },
    emotion: typeof r.emotion === 'string' && r.emotion in EMOTIONS ? (r.emotion as EyeConfig['emotion']) : d.emotion,
    intensity: num(r.intensity, d.intensity, 0, 1),
    autoReturn: bool(r.autoReturn, d.autoReturn),
    behavior: typeof r.behavior === 'string' && VALID_BEHAVIORS.has(r.behavior) ? (r.behavior as BehaviorModeId) : d.behavior,
    autonomous: bool(r.autonomous, d.autonomous),
    renderStyle: typeof renderRaw === 'string' && renderRaw in RENDER_STYLES ? (renderRaw as EyeConfig['renderStyle']) : d.renderStyle,
    customGlyphs:
      typeof r.customGlyphs === 'string' && r.customGlyphs.length <= 160 ? r.customGlyphs : d.customGlyphs,
    customGlyphAutoSort: bool(r.customGlyphAutoSort ?? r.customGlyphsAutoSort, d.customGlyphAutoSort),
    customGlyphInvert: bool(r.customGlyphInvert ?? r.customGlyphsInvert, d.customGlyphInvert),
    customGlyphContours: bool(r.customGlyphContours ?? r.customGlyphsContours, d.customGlyphContours),
    pixelMode: r.pixelMode === 'hd' ? 'hd' : r.pixelMode === 'halfblock' ? 'halfblock' : d.pixelMode,
    pixelAA: bool(r.pixelAA ?? r.pixelSmoothing, d.pixelAA),
    pixelDither: bool(r.pixelDither, d.pixelDither),
    pixelGrid: bool(r.pixelGrid, d.pixelGrid),
    colorMode: typeof r.colorMode === 'string' && r.colorMode in COLOR_MODES ? (r.colorMode as EyeConfig['colorMode']) : d.colorMode,
    cellFill: typeof r.cellFill === 'string' && VALID_FILLS.has(r.cellFill) ? (r.cellFill as CellFillMode) : d.cellFill,
    backgroundMode: bgRaw ?? d.backgroundMode,
    customBg: typeof r.customBg === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(r.customBg.trim()) ? r.customBg.trim() : d.customBg,
    iris: typeof r.iris === 'string' && r.iris in IRISES ? (r.iris as EyeConfig['iris']) : d.iris,
    organism: typeof r.organism === 'string' && r.organism in ORGANISMS ? (r.organism as EyeConfig['organism']) : d.organism,
    skinTone: skinRaw ?? d.skinTone,
    lashColor: typeof r.lashColor === 'string' && r.lashColor in LASH_COLORS ? (r.lashColor as EyeConfig['lashColor']) : d.lashColor,
    light: num(r.light, d.light, 0, 1),
    brightness: num(r.brightness, d.brightness, 0.5, 1.6),
    contrast: num(r.contrast, d.contrast, 0.5, 1.6),
    saturation: num(r.saturation, d.saturation, 0, 1.8),
    reflections: num(r.reflections, d.reflections, 0, 1.8),
    detail: num(r.detail, d.detail, 0.25, 1.5),
    pupilScale: num(r.pupilScale, d.pupilScale, 0.4, 2.0),
    speed: num(r.speed, d.speed, 0.2, 2.5),
    blinkRate: num(r.blinkRate, d.blinkRate, 0, 3.0),
    organicity: num(r.organicity, d.organicity, 0, 1.0),
    transitionSmoothness: num(r.transitionSmoothness ?? r.smoothness, d.transitionSmoothness, 0.3, 2.2),
    showFilaments: bool(r.showFilaments, d.showFilaments),
    showSpores: bool(r.showSpores, d.showSpores),
    zoom: num(r.zoom, d.zoom, 0.65, 1.9),
    density: num(r.density, d.density, 0.68, 1.55),
  };
}

export function loadSavedConfig(): EyeConfig | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveConfig(config: EyeConfig): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export function loadUserPresets(): UserPreset[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: UserPreset[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Record<string, unknown>;
      if (typeof p.id !== 'string' || typeof p.name !== 'string') continue;
      const anatomy: AnatomyId =
        typeof p.anatomy === 'string' && p.anatomy in ANATOMIES ? (p.anatomy as AnatomyId) : 'entity';
      const iris = typeof p.iris === 'string' && p.iris in IRISES ? (p.iris as EyeConfig['iris']) : 'ochre';
      const renderStyle =
        typeof p.renderStyle === 'string' && p.renderStyle in RENDER_STYLES
          ? (p.renderStyle as EyeConfig['renderStyle'])
          : 'ascii';
      valid.push({
        id: p.id,
        name: p.name.slice(0, 40),
        createdAt: typeof p.createdAt === 'number' && Number.isFinite(p.createdAt) ? p.createdAt : Date.now(),
        anatomy,
        iris,
        renderStyle,
        config: p.config && typeof p.config === 'object' ? (p.config as Partial<EyeConfig>) : {},
      });
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveUserPresets(presets: UserPreset[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets.slice(0, 32)));
  } catch {
    // ignore quota errors
  }
}
