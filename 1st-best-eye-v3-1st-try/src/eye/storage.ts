import {
  ANATOMY_INDEX,
  BACKDROP_INDEX,
  BEHAVIOR_INDEX,
  cloneAnatomyParams,
  COLOR_INDEX,
  DEFAULT_ANATOMY_PARAMS,
  DEFAULT_CONFIG,
  EMOTION_INDEX,
  FILL_INDEX,
  IRIS_INDEX,
  IRISES,
  LASH_INDEX,
  ORGANISM_INDEX,
  ORGANISMS,
  PUPIL_SHAPE_INDEX,
  RENDER_INDEX,
  RENDER_MODES,
  SKIN_INDEX,
  SKINS,
  ANATOMIES,
} from './catalog';
import type { AnatomyId, AnatomyParams, CustomSkinPreset, EyeConfig, EyePreset, SkinSettings } from './types';

const CONFIG_KEY = 'uncanny-eye:config:v4';
const PRESETS_KEY = 'uncanny-eye:presets:v4';
const SKIN_PRESETS_KEY = 'uncanny-eye:skin-presets:v4';

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const num = (v: unknown, def: number, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def;
const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
const hex = (v: unknown, def: string) =>
  typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim() : def;

export function sanitizeParams(id: AnatomyId, raw: unknown): AnatomyParams {
  const b = { ...DEFAULT_ANATOMY_PARAMS[id] };
  if (!raw || typeof raw !== 'object') return b;
  const r = raw as Partial<AnatomyParams>;
  return {
    eyeWidth: num(r.eyeWidth, b.eyeWidth, 0.78, 1.24),
    eyeOpenness: num(r.eyeOpenness, b.eyeOpenness, 0.65, 1.35),
    canthalTilt: num(r.canthalTilt, b.canthalTilt, -0.3, 0.35),
    upperArch: num(r.upperArch, b.upperArch, 0.6, 1.4),
    lowerCurve: num(r.lowerCurve, b.lowerCurve, 0.45, 1.45),
    creaseHeight: num(r.creaseHeight, b.creaseHeight, 0.4, 1.6),
    hooding: num(r.hooding, b.hooding, 0, 1.4),
    irisSize: num(r.irisSize, b.irisSize, 0.72, 1.28),
    irisOval: num(r.irisOval, b.irisOval, 0.9, 1.16),
    limbalStrength: num(r.limbalStrength, b.limbalStrength, 0.2, 1.8),
    irisGlow: num(r.irisGlow, b.irisGlow, 0, 1.85),
    pupilShape: r.pupilShape && r.pupilShape in PUPIL_SHAPE_INDEX ? r.pupilShape : b.pupilShape,
    veinAmount: num(r.veinAmount, b.veinAmount, 0, 1.6),
    lashLength: num(r.lashLength, b.lashLength, 0, 1.7),
    lashDensity: num(r.lashDensity, b.lashDensity, 0, 1.5),
    lashCurl: num(r.lashCurl, b.lashCurl, 0.25, 1.7),
    lowerLashes: num(r.lowerLashes, b.lowerLashes, 0, 1.6),
    lashLine: num(r.lashLine, b.lashLine, 0.2, 1.6),
    wingLength: num(r.wingLength, b.wingLength, 0, 1.6),
    filamentLength: num(r.filamentLength, b.filamentLength, 0.25, 1.65),
    mantlePleats: num(r.mantlePleats, b.mantlePleats, 0.15, 1.7),
    browVisible: bool(r.browVisible, b.browVisible),
    browArch: num(r.browArch, b.browArch, -0.35, 0.6),
    browThickness: num(r.browThickness, b.browThickness, 0.5, 1.6),
  };
}

export function sanitizeSkin(raw: unknown): SkinSettings {
  const d = DEFAULT_CONFIG.skin;
  if (!raw || typeof raw !== 'object') return { ...d };
  const r = raw as Partial<SkinSettings>;
  return {
    preset: r.preset && r.preset in SKIN_INDEX ? r.preset : d.preset,
    customHex: hex(r.customHex, d.customHex),
    brightness: num(r.brightness, d.brightness, -0.5, 0.5),
    saturation: num(r.saturation, d.saturation, 0, 1.8),
    warmth: num(r.warmth, d.warmth, -1, 1),
  };
}

export function sanitizeConfig(raw: unknown): EyeConfig {
  const d = DEFAULT_CONFIG;
  if (!raw || typeof raw !== 'object') return { ...d, anatomyParams: cloneAnatomyParams(), skin: { ...d.skin }, heart: { ...d.heart }, pupilEmotions: { ...d.pupilEmotions } };
  const r = raw as Partial<EyeConfig>;
  const rp = (r.anatomyParams ?? {}) as Partial<Record<AnatomyId, unknown>>;
  const rh = (r.heart ?? {}) as Partial<EyeConfig['heart']>;
  const rpe = (r.pupilEmotions ?? {}) as Partial<EyeConfig['pupilEmotions']>;
  return {
    anatomy: r.anatomy && r.anatomy in ANATOMY_INDEX ? r.anatomy : d.anatomy,
    anatomyParams: {
      entity: sanitizeParams('entity', rp.entity),
      masculine: sanitizeParams('masculine', rp.masculine),
      feminine: sanitizeParams('feminine', rp.feminine),
    },
    syncAnatomyLook: bool(r.syncAnatomyLook, d.syncAnatomyLook),
    emotion: r.emotion && r.emotion in EMOTION_INDEX ? r.emotion : d.emotion,
    intensity: num(r.intensity, d.intensity, 0, 1),
    autoReturn: bool(r.autoReturn, d.autoReturn),
    behavior: r.behavior && r.behavior in BEHAVIOR_INDEX ? r.behavior : d.behavior,
    renderMode: r.renderMode && r.renderMode in RENDER_INDEX ? r.renderMode : d.renderMode,
    customGlyphs: typeof r.customGlyphs === 'string' && r.customGlyphs.length <= 160 ? r.customGlyphs : d.customGlyphs,
    customGlyphsAutoSort: bool(r.customGlyphsAutoSort, d.customGlyphsAutoSort),
    customGlyphsInvert: bool(r.customGlyphsInvert, d.customGlyphsInvert),
    customGlyphsContours: bool(r.customGlyphsContours, d.customGlyphsContours),
    pixelMode: r.pixelMode === 'hd' || r.pixelMode === 'halfblock' ? r.pixelMode : d.pixelMode,
    pixelSmoothing: bool(r.pixelSmoothing, d.pixelSmoothing),
    pixelDither: bool(r.pixelDither, d.pixelDither),
    pixelGrid: bool(r.pixelGrid, d.pixelGrid),
    colorMode: r.colorMode && r.colorMode in COLOR_INDEX ? r.colorMode : d.colorMode,
    cellFill: r.cellFill && r.cellFill in FILL_INDEX ? r.cellFill : d.cellFill,
    backdrop: r.backdrop && r.backdrop in BACKDROP_INDEX ? r.backdrop : d.backdrop,
    customBgHex: hex(r.customBgHex, d.customBgHex),
    iris: r.iris && r.iris in IRIS_INDEX ? r.iris : d.iris,
    organism: r.organism && r.organism in ORGANISM_INDEX ? r.organism : d.organism,
    skin: sanitizeSkin(r.skin),
    lashColor: r.lashColor && r.lashColor in LASH_INDEX ? r.lashColor : d.lashColor,
    heart: {
      enabled: bool(rh.enabled, d.heart.enabled),
      size: num(rh.size, d.heart.size, 0.22, 0.74),
      intensity: num(rh.intensity, d.heart.intensity, 0, 1.5),
      colorHex: hex(rh.colorHex, d.heart.colorHex),
      glow: num(rh.glow, d.heart.glow, 0, 1.8),
      pulseSpeed: num(rh.pulseSpeed, d.heart.pulseSpeed, 0, 3.5),
      pulseAmount: num(rh.pulseAmount, d.heart.pulseAmount, 0, 0.22),
    },
    pupilEmotions: {
      loveMaxDilation: num(rpe.loveMaxDilation, d.pupilEmotions.loveMaxDilation, 0.6, 0.92),
      loveIntensity: num(rpe.loveIntensity, d.pupilEmotions.loveIntensity, 0, 1.5),
      rageSlitEnabled: bool(rpe.rageSlitEnabled, d.pupilEmotions.rageSlitEnabled),
    },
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
    return raw ? sanitizeConfig(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveConfig(cfg: EyeConfig) {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function clearSavedConfig() {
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
        p.anatomy in ANATOMY_INDEX &&
        typeof p.patch === 'object',
    );
  } catch {
    return [];
  }
}

export function saveUserPresets(presets: EyePreset[]) {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets.slice(0, 40)));
  } catch {
    // ignore
  }
}

export function createPresetFromConfig(name: string, cfg: EyeConfig): EyePreset {
  const iris = IRISES[cfg.iris];
  const bodySwatch =
    cfg.anatomy === 'entity'
      ? ORGANISMS[cfg.organism].swatch
      : cfg.skin.preset === 'custom'
        ? cfg.skin.customHex
        : (SKINS.find((s) => s.id === cfg.skin.preset)?.swatch ?? '#dfc0ac');
  const { anatomyParams, ...rest } = cfg;
  return {
    id: `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim().slice(0, 40) || 'Мой пресет',
    subtitle: `${ANATOMIES[cfg.anatomy].label} · ${RENDER_MODES[cfg.renderMode].label}`,
    anatomy: cfg.anatomy,
    builtIn: false,
    createdAt: Date.now(),
    swatch: [bodySwatch, iris.swatch],
    patch: { ...rest, params: { ...anatomyParams[cfg.anatomy] } },
  };
}

export function loadCustomSkinPresets(): CustomSkinPreset[] {
  try {
    const raw = localStorage.getItem(SKIN_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.settings === 'object')
      .map((p) => ({
        id: String(p.id),
        name: String(p.name).slice(0, 28),
        swatch: hex(p.swatch, '#dfc0ac'),
        settings: sanitizeSkin(p.settings),
      }));
  } catch {
    return [];
  }
}

export function saveCustomSkinPresets(presets: CustomSkinPreset[]) {
  try {
    localStorage.setItem(SKIN_PRESETS_KEY, JSON.stringify(presets.slice(0, 24)));
  } catch {
    // ignore
  }
}
