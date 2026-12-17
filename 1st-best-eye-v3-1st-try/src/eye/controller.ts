import {
  ANATOMIES,
  cloneAnatomyParams,
  DEFAULT_ANATOMY_PARAMS,
  DEFAULT_CONFIG,
  EMOTIONS,
  SKINS,
} from './catalog';
import {
  clearSavedConfig,
  createPresetFromConfig,
  loadCustomSkinPresets,
  loadUserPresets,
  sanitizeConfig,
  saveCustomSkinPresets,
  saveUserPresets,
} from './storage';
import type {
  AnatomyId,
  AnatomyParams,
  BackdropId,
  BehaviorModeId,
  CellFillMode,
  ColorModeId,
  CommandResult,
  CustomSkinPreset,
  EmotionId,
  EyeConfig,
  EyePreset,
  EyeTelemetry,
  HeartPupilSettings,
  IrisId,
  LashColorId,
  OrganismId,
  PreviewPatch,
  PupilEmotionSettings,
  RenderModeId,
  SkinId,
  SkinSettings,
} from './types';
import { resolveSkinPreviewHex, type WasmEyeHandle } from './wasmBridge';

type Listener = (cfg: EyeConfig) => void;

export interface ExportHooks {
  toANSI: (mode?: ColorModeId) => string;
  toText: () => string;
}

export class EyeController {
  private config: EyeConfig;
  private preview: PreviewPatch | null = null;
  private listeners = new Set<Listener>();
  private userPresets: EyePreset[];
  private skinPresets: CustomSkinPreset[];
  private lastAsciiMode: RenderModeId = 'ascii';
  private wasm: WasmEyeHandle | null = null;
  private exportHooks: ExportHooks | null = null;
  private lastTelemetry: EyeTelemetry;

  constructor(initial?: Partial<EyeConfig>) {
    this.config = initial ? sanitizeConfig(initial) : sanitizeConfig(DEFAULT_CONFIG);
    if (this.config.renderMode !== 'pixel') this.lastAsciiMode = this.config.renderMode;
    this.userPresets = loadUserPresets();
    this.skinPresets = loadCustomSkinPresets();
    this.lastTelemetry = {
      anatomy: this.config.anatomy,
      emotion: this.config.emotion,
      intensity: this.config.intensity,
      activity: 'инициализация Rust/WASM…',
      yaw: 0,
      pitch: 0,
      pupilMm: 3.6,
      pupilShape: 'круглый',
      lid: 1,
      tearPool: 0,
      blinkCount: 0,
      saccadeCount: 0,
      heartMorph: 0,
      rageSlit: 0,
      fps: 60,
      frameMs: 0,
      cols: 0,
      rows: 0,
    };
  }

  attachWasm(handle: WasmEyeHandle | null) {
    this.wasm = handle;
    if (handle) {
      handle.syncConfig(this.getEffectiveConfig());
      handle.setPreviewEmotion(this.preview?.emotion ?? null);
    }
  }

  setExportHooks(hooks: ExportHooks | null) {
    this.exportHooks = hooks;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    this.wasm?.syncConfig(this.getEffectiveConfig());
    for (const fn of this.listeners) fn(this.config);
  }

  getConfig(): EyeConfig {
    return this.config;
  }

  getEffectiveConfig(): EyeConfig {
    if (!this.preview) return this.config;
    return {
      ...this.config,
      ...(this.preview.renderMode ? { renderMode: this.preview.renderMode } : {}),
      ...(this.preview.colorMode ? { colorMode: this.preview.colorMode } : {}),
      ...(this.preview.skin ? { skin: this.preview.skin } : {}),
    };
  }

  getLastAsciiMode(): RenderModeId {
    return this.lastAsciiMode;
  }

  setPreview(patch: PreviewPatch | null) {
    this.preview = patch;
    if (this.wasm) {
      this.wasm.setPreviewEmotion(patch?.emotion ?? null);
      this.wasm.syncConfig(this.getEffectiveConfig());
    }
  }

  setConfig(partial: Partial<EyeConfig>) {
    this.config = sanitizeConfig({ ...this.config, ...partial });
    if (this.config.renderMode !== 'pixel') this.lastAsciiMode = this.config.renderMode;
    this.emit();
  }

  setAnatomy(anatomy: AnatomyId, opts?: { applyLook?: boolean }) {
    const applyLook = opts?.applyLook ?? this.config.syncAnatomyLook;
    const prev = this.config.anatomy;
    const meta = ANATOMIES[anatomy];
    const patch: Partial<EyeConfig> = { anatomy };
    if (applyLook) {
      patch.iris = meta.defaultIris;
      patch.organism = meta.defaultOrganism;
      patch.lashColor = meta.defaultLashColor;
      patch.showSpores = meta.defaultSpores;
      // Preserve user's customized/extreme skin tone when switching Masculine <-> Feminine!
      const keepSkin =
        prev !== 'entity' &&
        anatomy !== 'entity' &&
        (this.config.skin.preset === 'custom' ||
          this.config.skin.preset === 'porcelain-white' ||
          this.config.skin.preset === 'deep-black' ||
          Math.abs(this.config.skin.brightness) > 0.01 ||
          Math.abs(this.config.skin.saturation - 1) > 0.01 ||
          Math.abs(this.config.skin.warmth) > 0.01);
      if (!keepSkin) {
        patch.skin = {
          preset: meta.defaultSkin,
          customHex: SKINS.find((s) => s.id === meta.defaultSkin)?.swatch ?? '#dfc0ac',
          brightness: 0,
          saturation: 1,
          warmth: 0,
        };
      }
    }
    this.setConfig(patch);
  }

  setAnatomyParams(partial: Partial<AnatomyParams>, anatomy: AnatomyId = this.config.anatomy) {
    const nextParams = cloneAnatomyParams(this.config.anatomyParams);
    nextParams[anatomy] = { ...nextParams[anatomy], ...partial };
    this.setConfig({ anatomyParams: nextParams });
  }

  resetAnatomy(anatomy: AnatomyId = this.config.anatomy) {
    const nextParams = cloneAnatomyParams(this.config.anatomyParams);
    nextParams[anatomy] = { ...DEFAULT_ANATOMY_PARAMS[anatomy] };
    this.setConfig({ anatomyParams: nextParams });
  }

  setEmotion(emotion: EmotionId, intensity?: number) {
    this.setConfig({ emotion, ...(intensity !== undefined ? { intensity } : {}) });
  }

  setIntensity(intensity: number) {
    this.setConfig({ intensity });
  }

  setBehavior(behavior: BehaviorModeId) {
    this.setConfig({ behavior });
  }

  setRenderMode(renderMode: RenderModeId) {
    this.setConfig({ renderMode });
  }

  togglePixelMode(forcePixel?: boolean) {
    const isPix = this.config.renderMode === 'pixel';
    const wantPix = forcePixel ?? !isPix;
    this.setRenderMode(wantPix ? 'pixel' : this.lastAsciiMode === 'pixel' ? 'ascii' : this.lastAsciiMode);
  }

  setCustomGlyphs(raw: string, opts?: { activate?: boolean }) {
    this.setConfig({
      customGlyphs: raw,
      ...(opts?.activate ? { renderMode: 'custom' } : {}),
    });
  }

  setColorMode(colorMode: ColorModeId) {
    this.setConfig({ colorMode });
  }

  setCellFill(cellFill: CellFillMode) {
    this.setConfig({ cellFill });
  }

  setBackdrop(backdrop: BackdropId) {
    this.setConfig({ backdrop });
  }

  setIris(iris: IrisId) {
    this.setConfig({ iris });
  }

  setOrganism(organism: OrganismId) {
    this.setConfig({ organism });
  }

  setSkinPreset(preset: SkinId) {
    const found = SKINS.find((s) => s.id === preset);
    this.setConfig({
      skin: {
        ...this.config.skin,
        preset,
        ...(found ? { customHex: found.swatch } : {}),
      },
    });
  }

  setSkin(partial: Partial<SkinSettings>) {
    this.setConfig({
      skin: { ...this.config.skin, ...partial },
    });
  }

  setLashColor(lashColor: LashColorId) {
    this.setConfig({ lashColor });
  }

  setHeart(partial: Partial<HeartPupilSettings>) {
    this.setConfig({
      heart: { ...this.config.heart, ...partial },
    });
  }

  setPupilEmotions(partial: Partial<PupilEmotionSettings>) {
    this.setConfig({
      pupilEmotions: { ...this.config.pupilEmotions, ...partial },
    });
  }

  // Direct runtime triggers
  noticeCursor(yaw: number, pitch: number) {
    this.wasm?.noticeCursor(yaw, pitch);
  }
  lookAt(yaw: number, pitch: number, opts?: { duration?: number; pin?: boolean }) {
    this.wasm?.lookAt(yaw, pitch, opts?.duration ?? 2.4, opts?.pin ?? false);
  }
  clearGaze() {
    this.wasm?.clearGaze();
  }
  blink(depth = 1, slow = 1) {
    this.wasm?.blink(depth, slow);
  }
  startle(strength = 0.9) {
    this.wasm?.startle(strength);
  }
  poke() {
    this.wasm?.poke();
  }
  triggerTear() {
    this.wasm?.triggerTear();
  }
  setPaused(paused: boolean) {
    this.wasm?.setPaused(paused);
  }
  reboot() {
    this.wasm?.reboot();
  }

  updateTelemetry(t: EyeTelemetry) {
    this.lastTelemetry = t;
  }
  getTelemetry(): EyeTelemetry {
    return this.lastTelemetry;
  }
  onAutoDecayToNeutral() {
    if (this.config.emotion !== 'neutral') {
      this.config = { ...this.config, emotion: 'neutral', intensity: 0.9 };
      for (const fn of this.listeners) fn(this.config);
    }
  }

  // Presets
  getUserPresets(): EyePreset[] {
    return this.userPresets;
  }
  savePreset(name: string): EyePreset {
    const p = createPresetFromConfig(name, this.config);
    this.userPresets = [p, ...this.userPresets];
    saveUserPresets(this.userPresets);
    return p;
  }
  deletePreset(id: string): EyePreset[] {
    this.userPresets = this.userPresets.filter((p) => p.id !== id);
    saveUserPresets(this.userPresets);
    return this.userPresets;
  }
  applyPreset(preset: EyePreset) {
    const { params, skin, ...rest } = preset.patch;
    const nextParams = cloneAnatomyParams(this.config.anatomyParams);
    if (params) nextParams[preset.anatomy] = { ...nextParams[preset.anatomy], ...params };
    this.setConfig({
      ...rest,
      anatomy: preset.anatomy,
      anatomyParams: nextParams,
      ...(skin ? { skin: { ...this.config.skin, ...skin } } : {}),
    });
  }
  importPreset(json: string): EyePreset | null {
    try {
      const raw = JSON.parse(json) as Partial<EyePreset>;
      if (!raw || typeof raw.name !== 'string' || !raw.anatomy || !(raw.anatomy in ANATOMIES)) {
        return null;
      }
      const created: EyePreset = {
        id: `user-${Date.now().toString(36)}`,
        name: raw.name.slice(0, 40),
        subtitle: raw.subtitle ?? 'Импортированный пресет',
        anatomy: raw.anatomy,
        builtIn: false,
        createdAt: Date.now(),
        swatch: Array.isArray(raw.swatch) && raw.swatch.length === 2 ? [String(raw.swatch[0]), String(raw.swatch[1])] : ['#d8b87c', '#5f87a6'],
        patch: raw.patch ?? {},
      };
      this.userPresets = [created, ...this.userPresets];
      saveUserPresets(this.userPresets);
      return created;
    } catch {
      return null;
    }
  }

  // Custom Skin Presets
  getCustomSkinPresets(): CustomSkinPreset[] {
    return this.skinPresets;
  }
  saveCustomSkinPreset(name: string): CustomSkinPreset[] {
    const swatch = resolveSkinPreviewHex(this.config.skin);
    const created: CustomSkinPreset = {
      id: `skin-${Date.now().toString(36)}`,
      name: name.trim().slice(0, 26) || 'Мой оттенок',
      swatch,
      settings: { ...this.config.skin },
    };
    this.skinPresets = [created, ...this.skinPresets].slice(0, 24);
    saveCustomSkinPresets(this.skinPresets);
    return this.skinPresets;
  }
  deleteCustomSkinPreset(id: string): CustomSkinPreset[] {
    this.skinPresets = this.skinPresets.filter((p) => p.id !== id);
    saveCustomSkinPresets(this.skinPresets);
    return this.skinPresets;
  }

  reset() {
    clearSavedConfig();
    this.config = sanitizeConfig(DEFAULT_CONFIG);
    this.emit();
    this.reboot();
  }

  executeCommand(raw: string): CommandResult {
    const trimmed = raw.trim().replace(/^\/+/, '');
    if (!trimmed) return { ok: false, message: 'Пустая команда' };
    const [cmd, ...rest] = trimmed.split(/\s+/);
    const c = cmd.toLowerCase();
    const arg = rest.join(' ').toLowerCase();

    if (c === 'help') {
      return {
        ok: true,
        message: 'Команды: entity | masc | fem | <эмоция> | heart | skin <preset> | pixel | ascii | blink | tear | startle | look <x> <y> | api | snapshot | ansi | reset',
      };
    }
    if (c === 'entity' || c === '1') {
      this.setAnatomy('entity');
      return { ok: true, message: 'Профиль: Entity' };
    }
    if (c === 'masc' || c === 'masculine' || c === '2') {
      this.setAnatomy('masculine');
      return { ok: true, message: 'Профиль: Masculine (v1)' };
    }
    if (c === 'fem' || c === 'feminine' || c === '3') {
      this.setAnatomy('feminine');
      return { ok: true, message: 'Профиль: Feminine (v2)' };
    }
    if (c === 'heart' || c === 'strongly-in-love' || c === 'inlove' || c === 'влюблённость') {
      const inten = rest[0] ? parseFloat(rest[0]) : undefined;
      this.setEmotion('strongly-in-love', Number.isFinite(inten) ? inten : undefined);
      return { ok: true, message: 'Эмоция: Сильная влюблённость (сердечко)' };
    }
    if (c in EMOTIONS) {
      const inten = rest[0] ? parseFloat(rest[0]) : undefined;
      this.setEmotion(c as EmotionId, Number.isFinite(inten) ? inten : undefined);
      return { ok: true, message: `Эмоция: ${EMOTIONS[c as EmotionId].label}` };
    }
    if (c === 'emotion' && arg) {
      const em = (arg.split(' ')[0] === 'inlove' ? 'strongly-in-love' : arg.split(' ')[0]) as EmotionId;
      if (em in EMOTIONS) {
        this.setEmotion(em);
        return { ok: true, message: `Эмоция: ${EMOTIONS[em].label}` };
      }
    }
    if (c === 'skin' && arg) {
      const aliases: Record<string, SkinId> = {
        white: 'porcelain-white',
        porcelain: 'porcelain-white',
        black: 'deep-black',
        obsidian: 'deep-black',
        ivory: 'fair',
        sand: 'medium',
        bronze: 'dark',
        espresso: 'very-dark',
      };
      const id = aliases[arg] ?? (SKINS.find((s) => s.id === arg)?.id as SkinId | undefined);
      if (id) {
        this.setSkinPreset(id);
        return { ok: true, message: `Кожа: ${SKINS.find((s) => s.id === id)?.label ?? id}` };
      }
    }
    if (c === 'pixel') {
      this.setRenderMode('pixel');
      return { ok: true, message: 'Режим: Pixel RGB' };
    }
    if (c === 'ascii') {
      this.setRenderMode('ascii');
      return { ok: true, message: 'Режим: Classic ASCII' };
    }
    if (c === 'dense' || c === 'extended' || c === 'etching' || c === 'punctuation' || c === 'alphanumeric' || c === 'fullcolor-ascii') {
      this.setRenderMode(c as RenderModeId);
      return { ok: true, message: `Режим: ${c}` };
    }
    if (c === 'blink') {
      this.blink();
      return { ok: true, message: 'Моргание' };
    }
    if (c === 'tear') {
      this.triggerTear();
      return { ok: true, message: 'Слеза' };
    }
    if (c === 'startle') {
      this.startle(0.95);
      return { ok: true, message: 'Импульс испуга' };
    }
    if (c === 'look' && rest.length >= 2) {
      const y = parseFloat(rest[0]);
      const p = parseFloat(rest[1]);
      if (Number.isFinite(y) && Number.isFinite(p)) {
        this.lookAt(y, p, { duration: 2.8 });
        return { ok: true, message: `Взгляд → (${y.toFixed(2)}, ${p.toFixed(2)})` };
      }
    }
    if (c === 'api') return { ok: true, message: 'Открыто окно API', action: 'api' };
    if (c === 'snapshot' || c === 'png') return { ok: true, message: 'Сохранение PNG', action: 'snapshot' };
    if (c === 'ansi') return { ok: true, message: 'Экспорт ANSI', action: 'ansi' };
    if (c === 'copy') return { ok: true, message: 'Копирование ANSI', action: 'copy' };
    if (c === 'fullscreen') return { ok: true, message: 'Полный экран', action: 'fullscreen' };
    if (c === 'reset') {
      this.reset();
      return { ok: true, message: 'Настройки сброшены' };
    }
    return { ok: false, message: `Неизвестная команда: ${c}. Введите help` };
  }

  attachAgentBridge(): () => void {
    const api = {
      version: '4.0.0-rust-wasm',
      getConfig: () => this.getConfig(),
      getTelemetry: () => this.getTelemetry(),
      setConfig: (patch: Partial<EyeConfig>) => this.setConfig(patch),
      setAnatomy: (id: AnatomyId, opts?: { applyLook?: boolean }) => this.setAnatomy(id, opts),
      setEmotion: (id: EmotionId, intensity?: number) => this.setEmotion(id, intensity),
      setSkin: (patch: Partial<SkinSettings>) => this.setSkin(patch),
      setHeart: (patch: Partial<HeartPupilSettings>) => this.setHeart(patch),
      setPupilEmotions: (patch: Partial<PupilEmotionSettings>) => this.setPupilEmotions(patch),
      setRenderMode: (mode: RenderModeId) => this.setRenderMode(mode),
      setBehavior: (mode: BehaviorModeId) => this.setBehavior(mode),
      lookAt: (yaw: number, pitch: number, duration?: number, pin?: boolean) =>
        this.lookAt(yaw, pitch, { duration, pin }),
      blink: (depth?: number, slow?: number) => this.blink(depth, slow),
      startle: (strength?: number) => this.startle(strength),
      triggerTear: () => this.triggerTear(),
      command: (raw: string) => this.executeCommand(raw),
      toANSI: (mode?: ColorModeId) => this.exportHooks?.toANSI(mode) ?? '',
      toText: () => this.exportHooks?.toText() ?? '',
    };
    (window as unknown as { uncannyEye?: typeof api }).uncannyEye = api;
    return () => {
      delete (window as unknown as { uncannyEye?: typeof api }).uncannyEye;
    };
  }
}
