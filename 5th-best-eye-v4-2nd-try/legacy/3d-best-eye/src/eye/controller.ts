import { AnimationEngine } from './animation';
import {
  DEFAULT_CONFIG,
  IRISES,
  loadSavedConfig,
  ORGANISMS,
  saveConfigToStorage,
} from './config';
import { describePupilShape, EMOTIONS } from './emotions';
import { GLYPH_STYLES } from './glyphs';
import { clamp } from './math';
import { COLOR_MODES } from './palettes';
import {
  ANATOMY_PRESETS,
  ANATOMY_PROFILES,
  cloneAnatomyParams,
  DEFAULT_ANATOMY_PARAMS,
  SKINS,
} from './profiles';
import type {
  AnatomyParams,
  AnatomyProfileId,
  BehaviorModeId,
  BgModeId,
  CellFillMode,
  ColorModeId,
  CommandResult,
  EmotionId,
  EyeConfig,
  EyeEvent,
  EyeLogKind,
  EyePose,
  EyeTelemetry,
  GlyphStyleId,
  IrisId,
  OrganismId,
  RenderMode,
  SkinId,
} from './types';

export type EyeListener = (event: EyeEvent) => void;

const EMOTION_RESPONSES: Record<EmotionId, string> = {
  neutral: 'Дыхание выровнялось. Взгляд снова спокойный.',
  shock: 'Зрачок мгновенно раскрылся, веки широко распахнулись — короткое замирание.',
  love: 'Зрачок мягко расширился, склера осталась чистой, внизу радужки вспыхнуло тёплое сияние.',
  rage: 'Зрачок сжался, проявились капилляры и багровый прилив, появилась мелкая дрожь.',
  fear: 'Естественно расширенный зрачок, открытый глаз и быстрое тревожное сканирование.',
  focus: 'Зрачок собранно сузился. Спокойная неподвижность без лишних движений.',
  disgust: 'Асимметричный прищур и лёгкое отведение взгляда в сторону.',
  sadness: 'Уголки опустились, взгляд ушёл вниз, у нижнего века собирается слеза.',
  sleepy: 'Веки тяжелеют, моргания становятся долгими и медленными.',
  hunt: 'Острый собранный взгляд. Моргание почти остановлено, цель захвачена.',
  dream: 'Веки сомкнулись. Под ними периодически проходит REM-фаза сновидений.',
};

export const CLI_COMPLETIONS = [
  'anatomy entity', 'anatomy masculine', 'anatomy feminine',
  'render ascii', 'render pixel',
  'emotion neutral', 'emotion shock', 'emotion love', 'emotion rage', 'emotion fear',
  'emotion focus', 'emotion disgust', 'emotion sadness', 'emotion sleepy',
  'emotion hunt', 'emotion dream',
  'intensity 80', 'auto-return on', 'auto-return off',
  'style ascii', 'style dense', 'style punctuation', 'style extended',
  'style alphanumeric', 'style etching', 'style custom',
  'color truecolor', 'color 256', 'color 16', 'color mono', 'color amber',
  'color cold', 'color biolum', 'color thermal', 'color sanguine', 'color mycelium',
  'fill void', 'fill veil', 'fill solid',
  'iris cerulean-aria', 'iris wisteria-dusk', 'iris steel-ice', 'iris shadow-amber',
  'iris ochre', 'iris cephalopod', 'iris crimson', 'iris emerald',
  'mode follow', 'mode auto', 'mode stare', 'mode reading', 'mode scan', 'mode manual',
  'look left', 'look right', 'look up', 'look down', 'look center',
  'blink', 'blink slow', 'double blink',
  'pupil 1.2', 'light 25', 'light 85', 'dark', 'bright',
  'speed 1.0', 'organicity 80', 'smoothness 1.0',
  'boo', 'poke', 'sleep', 'wake',
  'filaments', 'spores', 'api', 'help', 'status', 'reset',
  'snapshot', 'ansi', 'ansi256', 'text', 'copy', 'clear',
  'привет', 'кто ты', 'моргни', 'читай', 'скан', 'спи', 'проснись',
];

function clampAnatomyParams(base: AnatomyParams, patch?: Partial<AnatomyParams>): AnatomyParams {
  if (!patch) return { ...base };
  return {
    eyeWidth: clamp(patch.eyeWidth ?? base.eyeWidth, 0.72, 1.3),
    eyeHeight: clamp(patch.eyeHeight ?? base.eyeHeight, 0.68, 1.38),
    canthalTilt: clamp(patch.canthalTilt ?? base.canthalTilt, -0.35, 0.35),
    hoodDepth: clamp(patch.hoodDepth ?? base.hoodDepth, 0, 1),
    creaseHeight: clamp(patch.creaseHeight ?? base.creaseHeight, 0.45, 1.6),
    browStrength: clamp(patch.browStrength ?? base.browStrength, 0, 1),
    irisSize: clamp(patch.irisSize ?? base.irisSize, 0.76, 1.25),
    irisGlow: clamp(patch.irisGlow ?? base.irisGlow, 0, 1.75),
    limbusStrength: clamp(patch.limbusStrength ?? base.limbusStrength, 0.25, 1.5),
    lashDensity: clamp(patch.lashDensity ?? base.lashDensity, 0, 1.6),
    lashLength: clamp(patch.lashLength ?? base.lashLength, 0.2, 1.75),
    lashCurl: clamp(patch.lashCurl ?? base.lashCurl, 0, 1.6),
    eyelinerWeight: clamp(patch.eyelinerWeight ?? base.eyelinerWeight, 0.15, 1.6),
    pupilMode: patch.pupilMode ?? base.pupilMode,
    capillaries: clamp(patch.capillaries ?? base.capillaries, 0, 1.6),
  };
}

function mergeInitialConfig(initial?: Partial<EyeConfig>, persist = true): EyeConfig {
  const saved = persist && typeof localStorage !== 'undefined' ? loadSavedConfig() : null;
  const src: Partial<EyeConfig> = { ...(saved ?? {}), ...(initial ?? {}) };

  const anatomy: AnatomyProfileId =
    src.anatomy && src.anatomy in ANATOMY_PROFILES ? src.anatomy : DEFAULT_CONFIG.anatomy;
  const emotion: EmotionId =
    src.emotion && src.emotion in EMOTIONS ? src.emotion : DEFAULT_CONFIG.emotion;
  const glyphStyle: GlyphStyleId =
    src.glyphStyle && src.glyphStyle in GLYPH_STYLES ? src.glyphStyle : DEFAULT_CONFIG.glyphStyle;
  const colorMode: ColorModeId =
    src.colorMode && src.colorMode in COLOR_MODES ? src.colorMode : DEFAULT_CONFIG.colorMode;
  const iris: IrisId = src.iris && src.iris in IRISES ? src.iris : DEFAULT_CONFIG.profileIris[anatomy];
  const organism: OrganismId =
    src.organism && src.organism in ORGANISMS ? src.organism : DEFAULT_CONFIG.organism;
  const skin: SkinId =
    src.skin && src.skin in SKINS
      ? src.skin
      : anatomy === 'masculine'
        ? DEFAULT_CONFIG.profileSkin.masculine
        : DEFAULT_CONFIG.profileSkin.feminine;

  const baseParams = cloneAnatomyParams();
  if (src.anatomyParams) {
    baseParams.entity = clampAnatomyParams(baseParams.entity, src.anatomyParams.entity);
    baseParams.masculine = clampAnatomyParams(baseParams.masculine, src.anatomyParams.masculine);
    baseParams.feminine = clampAnatomyParams(baseParams.feminine, src.anatomyParams.feminine);
  }

  return {
    ...DEFAULT_CONFIG,
    ...src,
    anatomy,
    anatomyParams: baseParams,
    profileIris: {
      entity: src.profileIris?.entity && src.profileIris.entity in IRISES ? src.profileIris.entity : DEFAULT_CONFIG.profileIris.entity,
      masculine: src.profileIris?.masculine && src.profileIris.masculine in IRISES ? src.profileIris.masculine : DEFAULT_CONFIG.profileIris.masculine,
      feminine: src.profileIris?.feminine && src.profileIris.feminine in IRISES ? src.profileIris.feminine : DEFAULT_CONFIG.profileIris.feminine,
    },
    profileSkin: {
      masculine: src.profileSkin?.masculine && src.profileSkin.masculine in SKINS ? src.profileSkin.masculine : DEFAULT_CONFIG.profileSkin.masculine,
      feminine: src.profileSkin?.feminine && src.profileSkin.feminine in SKINS ? src.profileSkin.feminine : DEFAULT_CONFIG.profileSkin.feminine,
    },
    emotion,
    glyphStyle,
    colorMode,
    renderMode: src.renderMode === 'ascii' || src.renderMode === 'pixel' ? src.renderMode : DEFAULT_CONFIG.renderMode,
    iris,
    organism,
    skin,
    intensity: clamp(src.intensity ?? DEFAULT_CONFIG.intensity, 0, 1),
    light: clamp(src.light ?? DEFAULT_CONFIG.light, 0, 1),
    saturation: clamp(src.saturation ?? DEFAULT_CONFIG.saturation, 0, 1.9),
    contrast: clamp(src.contrast ?? DEFAULT_CONFIG.contrast, 0.55, 1.65),
    brightness: clamp(src.brightness ?? DEFAULT_CONFIG.brightness, 0.45, 1.6),
    reflections: clamp(src.reflections ?? DEFAULT_CONFIG.reflections, 0, 1.85),
    detail: clamp(src.detail ?? DEFAULT_CONFIG.detail, 0.25, 1.6),
    pupilScale: clamp(src.pupilScale ?? DEFAULT_CONFIG.pupilScale, 0.4, 2.0),
    speed: clamp(src.speed ?? DEFAULT_CONFIG.speed, 0.15, 3.0),
    blinkRate: clamp(src.blinkRate ?? DEFAULT_CONFIG.blinkRate, 0.08, 3.5),
    organicity: clamp(src.organicity ?? DEFAULT_CONFIG.organicity, 0, 1),
    smoothness: clamp(src.smoothness ?? DEFAULT_CONFIG.smoothness, 0.35, 2.4),
    zoom: clamp(src.zoom ?? DEFAULT_CONFIG.zoom, 0.65, 1.95),
    density: clamp(src.density ?? DEFAULT_CONFIG.density, 0.62, 1.6),
    autonomous: src.autonomous ?? true,
  };
}

/**
 * Framework-agnostic controller & public AI-agent API (v3.0) for Uncanny Eye.
 *
 * External agents can drive it directly, through `window.__UNCANNY_EYE__`,
 * or via `postMessage` payloads `{ source: 'uncanny-eye-agent', method, args }`.
 */
export class EyeController {
  readonly animation = new AnimationEngine();
  private config: EyeConfig;
  private persist: boolean;
  private previewOverride: Partial<EyeConfig> | null = null;
  private listeners = new Set<EyeListener>();
  private lastTelemetry: EyeTelemetry;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(initial?: Partial<EyeConfig>, opts?: { persist?: boolean }) {
    this.persist = opts?.persist ?? true;
    this.config = mergeInitialConfig(initial, this.persist);
    this.animation.emotions.setEmotion(this.config.emotion, this.config.intensity);
    this.animation.behavior.onModeChange(0, this.config.behavior);
    this.lastTelemetry = {
      anatomy: this.config.anatomy,
      renderMode: this.config.renderMode,
      emotion: this.config.emotion,
      intensity: this.config.intensity,
      behavior: this.config.behavior,
      activity: 'пробуждается',
      yaw: 0,
      pitch: 0,
      pupilMm: 4.5,
      pupilShape: 'округлая',
      lid: 0,
      tearPool: 0,
      activeTears: 0,
      blinkCount: 0,
      saccadeCount: 0,
      fps: 60,
      frameMs: 0,
      cols: 0,
      rows: 0,
    };
  }

  subscribe(listener: EyeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: EyeEvent) {
    for (const l of this.listeners) l(event);
  }

  log(text: string, kind: EyeLogKind = 'eye') {
    this.emit({ type: 'log', kind, text });
  }

  private cloneConfig(c: EyeConfig): EyeConfig {
    return {
      ...c,
      anatomyParams: {
        entity: { ...c.anatomyParams.entity },
        masculine: { ...c.anatomyParams.masculine },
        feminine: { ...c.anatomyParams.feminine },
      },
      profileIris: { ...c.profileIris },
      profileSkin: { ...c.profileSkin },
    };
  }

  getConfig(): EyeConfig {
    return this.cloneConfig(this.config);
  }

  getEffectiveConfig(): EyeConfig {
    if (!this.previewOverride) return this.config;
    return {
      ...this.config,
      ...this.previewOverride,
      anatomyParams: this.previewOverride.anatomyParams ?? this.config.anatomyParams,
    };
  }

  setPreview(partial: Partial<EyeConfig> | null) {
    this.previewOverride = partial;
  }

  private scheduleSave() {
    if (!this.persist || typeof localStorage === 'undefined') return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => saveConfigToStorage(this.config), 280);
  }

  setConfig(partial: Partial<EyeConfig>, silent = false) {
    const prev = this.config;
    const nextAnatomy = partial.anatomy && partial.anatomy in ANATOMY_PROFILES ? partial.anatomy : prev.anatomy;
    const nextEmotion = partial.emotion && partial.emotion in EMOTIONS ? partial.emotion : prev.emotion;
    const nextGlyph = partial.glyphStyle && partial.glyphStyle in GLYPH_STYLES ? partial.glyphStyle : prev.glyphStyle;
    const nextColor = partial.colorMode && partial.colorMode in COLOR_MODES ? partial.colorMode : prev.colorMode;

    const nextParams = {
      entity: partial.anatomyParams?.entity ? clampAnatomyParams(prev.anatomyParams.entity, partial.anatomyParams.entity) : prev.anatomyParams.entity,
      masculine: partial.anatomyParams?.masculine ? clampAnatomyParams(prev.anatomyParams.masculine, partial.anatomyParams.masculine) : prev.anatomyParams.masculine,
      feminine: partial.anatomyParams?.feminine ? clampAnatomyParams(prev.anatomyParams.feminine, partial.anatomyParams.feminine) : prev.anatomyParams.feminine,
    };

    const nextProfileIris = { ...prev.profileIris, ...(partial.profileIris ?? {}) };
    const nextProfileSkin = { ...prev.profileSkin, ...(partial.profileSkin ?? {}) };

    let nextIris = partial.iris && partial.iris in IRISES ? partial.iris : prev.iris;
    let nextSkin = partial.skin && partial.skin in SKINS ? partial.skin : prev.skin;
    const nextOrg = partial.organism && partial.organism in ORGANISMS ? partial.organism : prev.organism;

    // When switching anatomy profile without explicitly overriding iris/skin, restore that profile's remembered palette
    if (nextAnatomy !== prev.anatomy) {
      if (!partial.iris) nextIris = nextProfileIris[nextAnatomy];
      if (!partial.skin && nextAnatomy !== 'entity') nextSkin = nextProfileSkin[nextAnatomy];
    } else {
      if (partial.iris && partial.iris in IRISES) nextProfileIris[nextAnatomy] = partial.iris;
      if (partial.skin && partial.skin in SKINS && nextAnatomy !== 'entity') nextProfileSkin[nextAnatomy] = partial.skin;
    }

    const next: EyeConfig = {
      ...prev,
      ...partial,
      anatomy: nextAnatomy,
      anatomyParams: nextParams,
      profileIris: nextProfileIris,
      profileSkin: nextProfileSkin,
      emotion: nextEmotion,
      glyphStyle: nextGlyph,
      colorMode: nextColor,
      iris: nextIris,
      skin: nextSkin,
      organism: nextOrg,
      intensity: clamp(partial.intensity ?? prev.intensity, 0, 1),
      light: clamp(partial.light ?? prev.light, 0, 1),
      saturation: clamp(partial.saturation ?? prev.saturation, 0, 1.9),
      contrast: clamp(partial.contrast ?? prev.contrast, 0.55, 1.65),
      brightness: clamp(partial.brightness ?? prev.brightness, 0.45, 1.6),
      reflections: clamp(partial.reflections ?? prev.reflections, 0, 1.85),
      detail: clamp(partial.detail ?? prev.detail, 0.25, 1.6),
      pupilScale: clamp(partial.pupilScale ?? prev.pupilScale, 0.4, 2.0),
      speed: clamp(partial.speed ?? prev.speed, 0.15, 3.0),
      blinkRate: clamp(partial.blinkRate ?? prev.blinkRate, 0.08, 3.5),
      organicity: clamp(partial.organicity ?? prev.organicity, 0, 1),
      smoothness: clamp(partial.smoothness ?? prev.smoothness, 0.35, 2.4),
      zoom: clamp(partial.zoom ?? prev.zoom, 0.65, 1.95),
      density: clamp(partial.density ?? prev.density, 0.62, 1.6),
    };
    this.config = next;

    if (nextAnatomy !== prev.anatomy) {
      this.emit({ type: 'anatomyChange', anatomy: nextAnatomy });
    }

    if (nextEmotion !== prev.emotion) {
      const wasDream = prev.emotion === 'dream';
      this.animation.emotions.setEmotion(next.emotion, next.intensity);
      this.animation.behavior.onEmotionChange(this.animation.time, next.emotion, this.animation.yaw, this.animation.pitch);
      if (wasDream && next.emotion !== 'dream') {
        this.animation.behavior.scheduleBlinkSoon(this.animation.time, 0.55);
      }
      this.emit({ type: 'emotionChange', emotion: next.emotion, intensity: next.intensity });
    } else if (partial.intensity !== undefined) {
      this.animation.emotions.setIntensity(next.intensity);
    }

    if (partial.behavior !== undefined && partial.behavior !== prev.behavior) {
      this.animation.behavior.onModeChange(this.animation.time, next.behavior);
    }

    if (partial.light !== undefined && next.light - prev.light > 0.36) {
      this.animation.flinchStimulus(0.55, 0.2);
      this.blink({ depth: 1, slow: 0.78 });
      if (!silent) this.log('Резкая вспышка света — зрачок сужается, веки прищуриваются.');
    }

    this.scheduleSave();
    this.emit({ type: 'configChange', config: this.getConfig() });
  }

  // --------------------------------------------------- High-level AI/User API

  setAnatomy(anatomy: AnatomyProfileId, opts?: { silent?: boolean }) {
    if (!(anatomy in ANATOMY_PROFILES)) return;
    this.setConfig({ anatomy }, opts?.silent);
    this.blink({ depth: 0.85, slow: 0.78 });
    if (!opts?.silent) this.log(`Анатомический профиль: ${ANATOMY_PROFILES[anatomy].name} (${ANATOMY_PROFILES[anatomy].ru}).`, 'sys');
  }

  setAnatomyParams(patch: Partial<AnatomyParams>, profile?: AnatomyProfileId) {
    const target = profile ?? this.config.anatomy;
    const updated = clampAnatomyParams(this.config.anatomyParams[target], patch);
    this.setConfig(
      {
        anatomyParams: {
          ...this.config.anatomyParams,
          [target]: updated,
        },
      },
      true,
    );
  }

  resetAnatomyParams(profile?: AnatomyProfileId) {
    const target = profile ?? this.config.anatomy;
    this.setConfig(
      {
        anatomyParams: {
          ...this.config.anatomyParams,
          [target]: { ...DEFAULT_ANATOMY_PARAMS[target] },
        },
      },
      true,
    );
    this.log(`Геометрия профиля ${ANATOMY_PROFILES[target].name} сброшена.`, 'sys');
  }

  applyAnatomyPreset(presetId: string) {
    const preset = ANATOMY_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const nextParams = clampAnatomyParams(DEFAULT_ANATOMY_PARAMS[preset.anatomy], preset.params);
    this.setConfig({
      anatomy: preset.anatomy,
      iris: preset.iris,
      organism: preset.organism ?? this.config.organism,
      skin: preset.skin ?? this.config.skin,
      profileIris: { ...this.config.profileIris, [preset.anatomy]: preset.iris },
      profileSkin:
        preset.skin && preset.anatomy !== 'entity'
          ? { ...this.config.profileSkin, [preset.anatomy]: preset.skin }
          : this.config.profileSkin,
      anatomyParams: {
        ...this.config.anatomyParams,
        [preset.anatomy]: nextParams,
      },
    });
    this.blink({ depth: 0.88, slow: 0.82 });
    this.log(`Применён пресет «${preset.label}».`, 'sys');
  }

  setEmotion(emotion: EmotionId, opts?: { intensity?: number; silent?: boolean }) {
    if (!(emotion in EMOTIONS)) return;
    const intensity = opts?.intensity ?? this.config.intensity;
    this.setConfig({ emotion, intensity }, opts?.silent);
    if (!opts?.silent) this.log(EMOTION_RESPONSES[emotion]);
  }

  pulseEmotion(emotion: EmotionId, strength = 0.85, decaySec = 0.9) {
    if (!(emotion in EMOTIONS)) return;
    this.animation.emotions.pulse(emotion, strength, decaySec);
  }

  setIntensity(intensity: number) {
    this.setConfig({ intensity }, true);
  }

  setBehavior(behavior: BehaviorModeId) {
    this.setConfig({ behavior }, true);
  }

  setRenderMode(renderMode: RenderMode) {
    if (renderMode !== 'ascii' && renderMode !== 'pixel') return;
    this.setConfig({ renderMode }, true);
  }

  setStyle(glyphStyle: GlyphStyleId) {
    if (!(glyphStyle in GLYPH_STYLES)) return;
    this.setConfig({ renderMode: 'ascii', glyphStyle }, true);
  }

  setCustomGlyphs(customGlyphs: string, sortByDensity?: boolean) {
    this.setConfig(
      {
        customGlyphs,
        ...(sortByDensity !== undefined ? { customSortByDensity: sortByDensity } : {}),
      },
      true,
    );
  }

  setColorMode(colorMode: ColorModeId) {
    if (!(colorMode in COLOR_MODES)) return;
    this.setConfig({ colorMode }, true);
  }

  setCellFill(cellFill: CellFillMode) {
    this.setConfig({ cellFill }, true);
  }

  setBgMode(bgMode: BgModeId) {
    this.setConfig({ bgMode }, true);
  }

  setIris(iris: IrisId) {
    if (!(iris in IRISES)) return;
    this.setConfig({ iris }, true);
    this.animation.dilate(0.14);
  }

  setOrganism(organism: OrganismId) {
    if (!(organism in ORGANISMS)) return;
    this.setConfig({ organism }, true);
  }

  setSkin(skin: SkinId) {
    if (!(skin in SKINS)) return;
    this.setConfig({ skin }, true);
  }

  setAppearance(
    patch: Partial<Pick<EyeConfig, 'colorMode' | 'cellFill' | 'bgMode' | 'saturation' | 'contrast' | 'brightness' | 'density' | 'reflections' | 'detail' | 'light'>>,
  ) {
    this.setConfig(patch, true);
  }

  setAnimation(
    patch: Partial<Pick<EyeConfig, 'speed' | 'blinkRate' | 'organicity' | 'smoothness' | 'autonomous' | 'behavior' | 'autoReturn'>>,
  ) {
    this.setConfig(patch, true);
  }

  lookAt(yaw: number, pitch: number, opts?: { duration?: number; label?: string; pin?: boolean }) {
    this.animation.behavior.lookAt(
      this.animation.time,
      yaw,
      pitch,
      this.animation.yaw,
      this.animation.pitch,
      opts?.duration ?? 2.4,
      opts?.label ?? 'смотрит в заданную точку',
      opts?.pin ?? this.config.behavior === 'manual',
    );
  }

  setTarget(nx: number, ny: number, opts?: { duration?: number; pin?: boolean }) {
    this.lookAt(clamp(nx, -1, 1) * 0.66, clamp(ny, -1, 1) * 0.42, opts);
  }

  clearGaze() {
    this.animation.behavior.clearManual();
    if (this.config.behavior === 'manual') this.setConfig({ behavior: 'follow' }, true);
  }

  noticePointer(nx: number, ny: number) {
    this.animation.behavior.noticeCursor(
      this.animation.time,
      clamp(nx, -1.1, 1.1) * 0.62,
      clamp(ny, -1.1, 1.1) * 0.4,
      this.config.behavior,
    );
  }

  noticeTyping(charCount: number) {
    this.animation.behavior.noticeTyping(this.animation.time, charCount);
  }

  blink(opts?: { depth?: number; slow?: number; double?: boolean }) {
    const onBlink = (depth: number) => this.emit({ type: 'blink', depth });
    if (opts?.double) this.animation.doubleBlink(onBlink);
    else this.animation.blink(opts?.depth ?? 1, opts?.slow ?? 1, onBlink);
  }

  startle(intensity = 0.95) {
    this.animation.flinchStimulus(intensity, 0.9);
    this.animation.emotions.pulse('shock', intensity, 1.25);
    this.blink({ depth: 1, slow: 0.62 });
    this.lookAt(this.animation.yaw * 0.4, -0.04, { duration: 1.6, label: 'вздрогнул и замер' });
    this.emit({ type: 'startle', intensity });
  }

  poke() {
    this.animation.flinchStimulus(1.0, 0.65);
    this.animation.emotions.pulse('rage', 0.55, 1.35);
    this.blink({ double: true });
    this.lookAt((Math.random() < 0.5 ? -1 : 1) * 0.4, 0.12, {
      duration: 1.5,
      label: 'отдёрнулся от прикосновения',
    });
    this.emit({ type: 'poke' });
  }

  reboot() {
    this.animation.reboot();
  }

  reset() {
    this.setConfig(
      {
        ...DEFAULT_CONFIG,
        anatomyParams: cloneAnatomyParams(),
        profileIris: { ...DEFAULT_CONFIG.profileIris },
        profileSkin: { ...DEFAULT_CONFIG.profileSkin },
      },
      true,
    );
    this.clearGaze();
    this.log('Все параметры возвращены к исходным значениям.', 'sys');
  }

  step(dt: number): EyePose {
    const cfg = this.getEffectiveConfig();
    return this.animation.step(dt, cfg, {
      onBlink: (depth) => this.emit({ type: 'blink', depth }),
      onTear: () => this.emit({ type: 'tear' }),
      onSaccade: (yaw, pitch) => this.emit({ type: 'saccade', yaw, pitch }),
      onEmotionDecay: () => {
        if (this.config.emotion !== 'neutral') {
          this.config = { ...this.config, emotion: 'neutral', intensity: 0.9 };
          this.emit({ type: 'emotionChange', emotion: 'neutral', intensity: 0.9 });
          this.emit({ type: 'configChange', config: this.getConfig() });
          this.log('Эмоция утихла — возврат к нейтральному состоянию.', 'sys');
        }
      },
      onBootComplete: () => {
        this.log('Фокус установлен. Готов к наблюдению и управлению.');
      },
    });
  }

  recordFrameStats(pose: EyePose, fps: number, frameMs: number, cols: number, rows: number) {
    const params = this.config.anatomyParams[this.config.anatomy];
    this.lastTelemetry = {
      anatomy: this.config.anatomy,
      renderMode: this.config.renderMode,
      emotion: this.animation.emotions.target,
      intensity: this.animation.emotions.intensity,
      behavior: this.config.behavior,
      activity: this.animation.behavior.activity,
      yaw: pose.yaw,
      pitch: pose.pitch,
      pupilMm: pose.pupil * 12,
      pupilShape: describePupilShape(pose.profile, this.config.anatomy, params.pupilMode),
      lid: pose.lid,
      tearPool: pose.tearPool,
      activeTears: pose.tears.length,
      blinkCount: this.animation.blinkCount,
      saccadeCount: this.animation.behavior.saccadeCount,
      fps,
      frameMs,
      cols,
      rows,
    };
  }

  getTelemetry(): EyeTelemetry {
    return { ...this.lastTelemetry };
  }

  getState() {
    return { config: this.getConfig(), telemetry: this.getTelemetry() };
  }

  // ------------------------------------------------ CLI / Natural Command API

  executeCommand(raw: string): CommandResult {
    const input = raw.trim();
    if (!input) return { ok: true, message: '', kind: 'sys' };
    const s = input.toLowerCase().replace(/[.!?]+$/, '');
    const tokens = s.split(/\s+/);
    const has = (...words: string[]) => words.some((w) => s === w || s.startsWith(w + ' ') || s.includes(' ' + w));
    const num = () => {
      const m = s.match(/-?\d+(?:[.,]\d+)?/);
      return m ? Number(m[0].replace(',', '.')) : null;
    };

    if (has('help', 'помощь', 'man', '?')) return { ok: true, message: 'Открываю справочник команд.', kind: 'sys', action: 'help' };
    if (has('api', 'agent', 'агент', 'sdk')) return { ok: true, message: 'Открываю документацию API v3.0.', kind: 'sys', action: 'api' };
    if (has('clear', 'cls', 'очистить')) return { ok: true, message: '', kind: 'sys', action: 'clear' };
    if (has('reset', 'сброс')) { this.reset(); return { ok: true, message: 'Сброшено.', kind: 'sys' }; }
    if (has('fullscreen', 'полный')) return { ok: true, message: 'Полноэкранный режим.', kind: 'sys', action: 'fullscreen' };
    if (has('ansi256')) return { ok: true, message: 'Сохраняю 256-цветный кадр .ans.', kind: 'sys', action: 'ansi256' };
    if (has('ansi')) return { ok: true, message: 'Сохраняю truecolor-кадр .ans.', kind: 'sys', action: 'ansi' };
    if (has('snapshot', 'photo', 'фото', 'снимок', 'png')) {
      this.animation.behavior.scheduleBlinkSoon(this.animation.time, 0.25);
      return { ok: true, message: 'Снимок сделан.', kind: 'eye', action: 'snapshot' };
    }
    if (has('text', 'txt', 'текст')) return { ok: true, message: 'Экспортирую текст (.txt).', kind: 'sys', action: 'text' };
    if (has('copy', 'копировать')) return { ok: true, message: 'Копирую ANSI-кадр в буфер обмена.', kind: 'sys', action: 'copy' };

    if (has('status', 'статус', 'info')) {
      const t = this.lastTelemetry;
      const c = this.config;
      const modeStr = c.renderMode === 'pixel' ? 'PIXEL RGB' : c.glyphStyle;
      return {
        ok: true,
        kind: 'sys',
        message: `${c.anatomy.toUpperCase()} · ${EMOTIONS[t.emotion].label} (${Math.round(t.intensity * 100)}%) · зрачок ${t.pupilMm.toFixed(1)} мм (${t.pupilShape}) · ${modeStr} × ${c.colorMode} · ${t.cols}×${t.rows} · морганий ${t.blinkCount}`,
      };
    }

    // Anatomy switch
    const anatomyMap: Record<string, AnatomyProfileId> = {
      entity: 'entity', organism: 'entity', alien: 'entity', сущность: 'entity', организм: 'entity',
      masculine: 'masculine', male: 'masculine', hunter: 'masculine', мужской: 'masculine',
      feminine: 'feminine', female: 'feminine', anime: 'feminine', женский: 'feminine',
    };
    const ak = tokens.find((tok) => anatomyMap[tok]);
    if (ak && (has('anatomy', 'model', 'profile', 'анатомия', 'модель', 'профиль') || tokens.length <= 2)) {
      const id = anatomyMap[ak];
      this.setAnatomy(id, { silent: true });
      return { ok: true, message: `Профиль анатомии: ${ANATOMY_PROFILES[id].name} (${ANATOMY_PROFILES[id].subtitle}).`, kind: 'sys' };
    }

    // Render engine
    if (has('render', 'engine', 'рендер', 'движок') || s === 'pixel' || s === 'ascii') {
      if (has('pixel', 'rgb', 'halfblock', 'пиксель')) {
        this.setRenderMode('pixel');
        return { ok: true, message: 'Режим рендеринга: Full-Color Pixel RGB (полублоки ▀/▄).', kind: 'sys' };
      }
      if (has('ascii', 'text', 'символы')) {
        this.setRenderMode('ascii');
        return { ok: true, message: `Режим рендеринга: ASCII (${GLYPH_STYLES[this.config.glyphStyle].label}).`, kind: 'sys' };
      }
    }

    // Emotions (11 active emotions only)
    const emotionMap: Record<string, EmotionId> = {
      neutral: 'neutral', calm: 'neutral', нейтрально: 'neutral', спокойно: 'neutral',
      shock: 'shock', шок: 'shock', удивление: 'shock',
      love: 'love', affection: 'love', привязанность: 'love', любовь: 'love', тепло: 'love', нежность: 'love',
      rage: 'rage', angry: 'rage', fury: 'rage', ярость: 'rage', бешенство: 'rage', гнев: 'rage',
      fear: 'fear', scared: 'fear', страх: 'fear', испуг: 'fear',
      focus: 'focus', концентрация: 'focus', фокус: 'focus', внимание: 'focus',
      disgust: 'disgust', отвращение: 'disgust',
      sadness: 'sadness', sad: 'sadness', грусть: 'sadness', печаль: 'sadness',
      sleepy: 'sleepy', tired: 'sleepy', сонливость: 'sleepy', усталость: 'sleepy',
      hunt: 'hunt', predator: 'hunt', охота: 'hunt', хищник: 'hunt',
      dream: 'dream', sleep: 'dream', rem: 'dream', спи: 'dream', сон: 'dream', засни: 'dream',
    };
    const eKey = tokens.find((tok) => emotionMap[tok]);
    if (eKey && (has('emotion', 'mood', 'эмоция', 'настроение') || tokens.length <= 2)) {
      const em = emotionMap[eKey];
      const n = num();
      const intensity = n !== null ? (n > 1 ? n / 100 : n) : undefined;
      this.setEmotion(em, { intensity, silent: true });
      return { ok: true, message: EMOTION_RESPONSES[em], kind: 'eye' };
    }
    if (has('wake', 'проснись', 'вставай')) {
      this.setEmotion('sleepy', { intensity: 0.7, silent: true });
      setTimeout(() => {
        if (this.config.emotion === 'sleepy') this.setEmotion('neutral', { silent: true });
      }, 2200);
      return { ok: true, message: 'Веки медленно приоткрываются.', kind: 'eye' };
    }

    // Glyph styles
    const styleMap: Record<string, GlyphStyleId> = {
      ascii: 'ascii', classic: 'ascii',
      dense: 'dense', плотный: 'dense',
      punctuation: 'punctuation', punct: 'punctuation', symbolic: 'punctuation', пунктуация: 'punctuation',
      extended: 'extended', ext: 'extended', расширенный: 'extended',
      alphanumeric: 'alphanumeric', alpha: 'alphanumeric', буквы: 'alphanumeric',
      etching: 'etching', hatch: 'etching', гравюра: 'etching', офорт: 'etching',
      custom: 'custom', свой: 'custom',
    };
    if (has('style', 'glyph', 'glyphs', 'стиль', 'шрифт')) {
      const sk = tokens.find((tok) => styleMap[tok]);
      if (sk) {
        const id = styleMap[sk];
        this.setStyle(id);
        return { ok: true, message: `Набор символов: ${GLYPH_STYLES[id].label}.`, kind: 'sys' };
      }
    }

    // Color modes
    const colorMap: Record<string, ColorModeId> = {
      truecolor: 'truecolor', '24bit': 'truecolor',
      '256': 'ansi256', ansi256: 'ansi256',
      '16': 'ansi16', ansi16: 'ansi16',
      mono: 'mono', monochrome: 'mono', моно: 'mono', монохром: 'mono',
      amber: 'amber', янтарь: 'amber',
      cold: 'cold-organic', 'cold-organic': 'cold-organic', холодный: 'cold-organic',
      biolum: 'biolum', neon: 'biolum', био: 'biolum',
      thermal: 'thermal', ir: 'thermal', термо: 'thermal',
      sanguine: 'sanguine', ink: 'sanguine', сангвина: 'sanguine',
      mycelium: 'mycelium', spore: 'mycelium', мицелий: 'mycelium',
    };
    if (has('color', 'colour', 'palette', 'цвет', 'палитра')) {
      const ck = tokens.find((tok) => colorMap[tok]);
      if (ck && !(has('iris', 'радужка') && ck === 'amber')) {
        const id = colorMap[ck];
        this.setColorMode(id);
        return { ok: true, message: `Цветовая палитра: ${COLOR_MODES[id].label}.`, kind: 'sys' };
      }
    }

    // Cell fill
    const fillMap: Record<string, CellFillMode> = {
      void: 'void', pure: 'void', none: 'void', пустота: 'void',
      veil: 'veil', soft: 'veil', вуаль: 'veil',
      solid: 'solid', rich: 'solid', full: 'solid', плотный: 'solid',
    };
    if (has('fill', 'bg', 'фон', 'заливка')) {
      const fk = tokens.find((tok) => fillMap[tok]);
      if (fk) {
        this.setCellFill(fillMap[fk]);
        return { ok: true, message: `Заполнение клетки: ${fillMap[fk]}.`, kind: 'sys' };
      }
    }

    // Iris pigments (exact or short)
    if (has('iris', 'радужка')) {
      const hit = Object.values(IRISES).find((ir) => tokens.some((tok) => ir.id === tok || ir.id.startsWith(tok) && tok.length >= 3));
      if (hit) {
        this.setIris(hit.id);
        return { ok: true, message: `Пигмент радужки: ${hit.label}.`, kind: 'eye' };
      }
    }

    // Behavior modes
    const modeMap: Record<string, BehaviorModeId> = {
      follow: 'follow', cursor: 'follow', следи: 'follow', курсор: 'follow',
      auto: 'auto', autonomous: 'auto', сам: 'auto', автономно: 'auto',
      stare: 'stare', пристально: 'stare',
      reading: 'reading', read: 'reading', читай: 'reading', чтение: 'reading',
      scan: 'scan', скан: 'scan', сканируй: 'scan',
      manual: 'manual', ручной: 'manual',
    };
    const mk = tokens.find((tok) => modeMap[tok]);
    if (mk && (has('mode', 'behavior', 'поведение') || tokens.length <= 2)) {
      this.setBehavior(modeMap[mk]);
      return { ok: true, message: `Режим поведения: ${modeMap[mk]}.`, kind: 'sys' };
    }

    // Actions
    if (has('double', 'дважды')) { this.blink({ double: true }); return { ok: true, message: 'Двойное моргание.', kind: 'eye' }; }
    if (has('blink', 'моргни')) {
      const slow = has('slow', 'медленно');
      this.blink({ depth: 1, slow: slow ? 2.6 : 1 });
      return { ok: true, message: slow ? 'Медленное мягкое моргание.' : 'Моргнул.', kind: 'eye' };
    }
    if (has('boo', 'бу', 'startle', 'напугай')) { this.startle(1); return { ok: true, message: 'Вздрогнул! Короткое замирание.', kind: 'eye' }; }
    if (has('poke', 'ткни', 'тронь')) { this.poke(); return { ok: true, message: 'Отдёрнулся и дважды моргнул.', kind: 'eye' }; }
    if (has('dark', 'темно', 'ночь')) { this.setConfig({ light: 0.1 }); return { ok: true, message: 'Свет приглушён. Зрачок расширяется.', kind: 'eye' }; }
    if (has('bright', 'ярко', 'светло')) { this.setConfig({ light: 0.94 }); return { ok: true, message: 'Яркий свет — рефлекс сжал зрачок.', kind: 'eye' }; }
    if (has('filaments', 'нити')) {
      this.setConfig({ showFilaments: !this.config.showFilaments });
      return { ok: true, message: `Био-нити Entity: ${this.config.showFilaments ? 'вкл' : 'выкл'}.`, kind: 'sys' };
    }
    if (has('spores', 'споры')) {
      this.setConfig({ showSpores: !this.config.showSpores });
      return { ok: true, message: `Споры: ${this.config.showSpores ? 'вкл' : 'выкл'}.`, kind: 'sys' };
    }
    if (has('auto-return', 'автовозврат')) {
      const val = has('on', 'вкл') ? true : has('off', 'выкл') ? false : !this.config.autoReturn;
      this.setConfig({ autoReturn: val });
      return { ok: true, message: `Авто-возврат к покою: ${val ? 'вкл' : 'выкл'}.`, kind: 'sys' };
    }

    const n = num();
    if (n !== null) {
      if (has('intensity', 'сила', 'интенсивность')) {
        this.setConfig({ intensity: n > 1 ? n / 100 : n });
        return { ok: true, message: `Интенсивность эмоций: ${Math.round(this.config.intensity * 100)}%.`, kind: 'sys' };
      }
      if (has('light', 'свет')) {
        this.setConfig({ light: n > 1 ? n / 100 : n });
        return { ok: true, message: `Освещённость: ${Math.round(this.config.light * 100)}%.`, kind: 'sys' };
      }
      if (has('pupil', 'зрачок')) {
        this.setConfig({ pupilScale: n > 3 ? n / 100 : n });
        return { ok: true, message: `Масштаб зрачка: ${this.config.pupilScale.toFixed(2)}×.`, kind: 'sys' };
      }
      if (has('speed', 'скорость')) {
        this.setConfig({ speed: n });
        return { ok: true, message: `Скорость анимации: ${this.config.speed.toFixed(2)}×.`, kind: 'sys' };
      }
      if (has('smoothness', 'плавность')) {
        this.setConfig({ smoothness: n });
        return { ok: true, message: `Плавность переходов: ${this.config.smoothness.toFixed(2)}×.`, kind: 'sys' };
      }
      if (has('organicity', 'органичность')) {
        this.setConfig({ organicity: n > 1 ? n / 100 : n });
        return { ok: true, message: `Микродвижения: ${Math.round(this.config.organicity * 100)}%.`, kind: 'sys' };
      }
    }

    if (has('zoom in', 'ближе')) { this.setConfig({ zoom: this.config.zoom + 0.22 }); return { ok: true, message: 'Приближено.', kind: 'sys' }; }
    if (has('zoom out', 'дальше')) { this.setConfig({ zoom: this.config.zoom - 0.22 }); return { ok: true, message: 'Отдалено.', kind: 'sys' }; }

    if (has('look', 'смотри', 'посмотри', 'взгляд')) {
      const nums = s.match(/-?\d+(?:[.,]\d+)?/g);
      if (nums && nums.length >= 2) {
        const y = Number(nums[0].replace(',', '.'));
        const p = Number(nums[1].replace(',', '.'));
        this.setTarget(y, p, { duration: 3.2 });
        return { ok: true, message: `Взгляд направлен в (${y.toFixed(2)}, ${p.toFixed(2)}).`, kind: 'eye' };
      }
      const dirs: [string[], number, number, string][] = [
        [['left', 'влево'], -0.62, 0.0, 'смотрит влево'],
        [['right', 'вправо'], 0.62, 0.0, 'смотрит вправо'],
        [['up', 'вверх'], 0.0, -0.36, 'смотрит вверх'],
        [['down', 'вниз'], 0.0, 0.38, 'смотрит вниз'],
        [['center', 'centre', 'me', 'меня', 'центр'], 0.0, 0.0, 'смотрит прямо на вас'],
      ];
      const hit = dirs.find(([ws]) => ws.some((w) => s.includes(w)));
      if (hit) {
        this.lookAt(hit[1], hit[2], { duration: 2.8, label: hit[3] });
        return { ok: true, message: `${hit[3]}.`, kind: 'eye' };
      }
    }

    // Conversational triggers
    if (has('hello', 'hi', 'привет', 'здравствуй')) {
      this.lookAt(0, 0, { duration: 2.6, label: 'внимательно вас изучает' });
      this.pulseEmotion('focus', 0.45, 1.8);
      this.animation.dilate(0.18);
      return { ok: true, message: '— Он не отвечает словами, но взгляд сфокусировался прямо на вас.', kind: 'eye' };
    }
    if (has('who', 'кто', 'name', 'имя', 'what are you')) {
      this.lookAt(0, -0.02, { duration: 3, label: 'прислушивается' });
      this.blink({ slow: 1.6 });
      return { ok: true, message: '— Uncanny Eye v3.0 · процедурная визуальная оболочка из символов и света.', kind: 'eye' };
    }
    if (has('good', 'beautiful', 'красивый', 'красивая', 'люблю', 'нравишься')) {
      this.setEmotion('love', { intensity: 0.82, silent: true });
      this.blink({ depth: 1, slow: 2.3 });
      return { ok: true, message: 'Зрачок мягко раскрылся, по радужке прошёл тёплый отблеск.', kind: 'eye' };
    }
    if (has('bye', 'пока', 'exit', 'quit')) {
      this.setEmotion('dream', { silent: true });
      return { ok: true, message: 'Веки сомкнулись.', kind: 'eye' };
    }

    this.lookAt(-0.14, 0.38, { duration: 1.4, label: 'перечитывает команду' });
    this.animation.behavior.scheduleBlinkSoon(this.animation.time, 0.32);
    return { ok: false, message: `Неизвестная команда «${input}». Введите help для списка.`, kind: 'error' };
  }

  /** Attach global bridge so an external AI agent or parent iframe can drive the eye. */
  attachAgentBridge(): () => void {
    const api = {
      version: '3.0',
      setAnatomy: (profile: AnatomyProfileId) => this.setAnatomy(profile, { silent: true }),
      setAnatomyParams: (patch: Partial<AnatomyParams>, profile?: AnatomyProfileId) => this.setAnatomyParams(patch, profile),
      applyPreset: (presetId: string) => this.applyAnatomyPreset(presetId),
      setRenderMode: (mode: RenderMode) => this.setRenderMode(mode),
      setStyle: (style: GlyphStyleId) => this.setStyle(style),
      setCustomGlyphs: (chars: string, sortByDensity?: boolean) => this.setCustomGlyphs(chars, sortByDensity),
      setColorMode: (mode: ColorModeId) => this.setColorMode(mode),
      setCellFill: (fill: CellFillMode) => this.setCellFill(fill),
      setBgMode: (bg: BgModeId) => this.setBgMode(bg),
      setIris: (iris: IrisId) => this.setIris(iris),
      setSkin: (skin: SkinId) => this.setSkin(skin),
      setOrganism: (organism: OrganismId) => this.setOrganism(organism),
      setAppearance: (patch: Parameters<EyeController['setAppearance']>[0]) => this.setAppearance(patch),
      setAnimation: (patch: Parameters<EyeController['setAnimation']>[0]) => this.setAnimation(patch),
      setEmotion: (emotion: EmotionId, intensity?: number) => this.setEmotion(emotion, { intensity, silent: true }),
      pulseEmotion: (emotion: EmotionId, strength?: number, decaySec?: number) => this.pulseEmotion(emotion, strength, decaySec),
      setIntensity: (intensity: number) => this.setIntensity(intensity),
      setBehavior: (mode: BehaviorModeId) => this.setBehavior(mode),
      lookAt: (yaw: number, pitch: number, duration?: number) => this.lookAt(yaw, pitch, { duration }),
      setTarget: (nx: number, ny: number, pin?: boolean) => this.setTarget(nx, ny, { pin }),
      clearGaze: () => this.clearGaze(),
      blink: (slow?: number) => this.blink({ slow }),
      doubleBlink: () => this.blink({ double: true }),
      startle: (intensity?: number) => this.startle(intensity),
      poke: () => this.poke(),
      setConfig: (partial: Partial<EyeConfig>) => this.setConfig(partial, true),
      getConfig: () => this.getConfig(),
      getTelemetry: () => this.getTelemetry(),
      getState: () => this.getState(),
      command: (text: string) => this.executeCommand(text),
      subscribe: (fn: EyeListener) => this.subscribe(fn),
      reset: () => this.reset(),
      anatomyProfiles: Object.keys(ANATOMY_PROFILES) as AnatomyProfileId[],
      renderModes: ['ascii', 'pixel'] as RenderMode[],
      emotions: Object.keys(EMOTIONS) as EmotionId[],
      glyphStyles: Object.keys(GLYPH_STYLES) as GlyphStyleId[],
      colorModes: Object.keys(COLOR_MODES) as ColorModeId[],
    };
    (window as unknown as Record<string, unknown>).__UNCANNY_EYE__ = api;

    const onMessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || typeof data !== 'object' || data.source !== 'uncanny-eye-agent') return;
      const method = data.method as keyof typeof api;
      const args = Array.isArray(data.args) ? data.args : [];
      const fn = api[method];
      if (typeof fn === 'function') {
        const result = (fn as (...a: unknown[]) => unknown)(...args);
        if (data.id && ev.source && 'postMessage' in ev.source) {
          (ev.source as Window).postMessage({ source: 'uncanny-eye', id: data.id, result }, '*');
        }
        this.log(`[api] ${String(method)}(${args.map((a: unknown) => JSON.stringify(a)).join(', ')})`, 'api');
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      delete (window as unknown as Record<string, unknown>).__UNCANNY_EYE__;
    };
  }
}
