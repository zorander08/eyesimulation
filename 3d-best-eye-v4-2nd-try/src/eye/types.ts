export type AnatomyId = 'entity' | 'masculine' | 'feminine';

export type EmotionId =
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

export type BehaviorModeId = 'follow' | 'auto' | 'stare' | 'reading' | 'scan' | 'manual';

export type RenderModeId =
  | 'ascii'
  | 'dense'
  | 'punctuation'
  | 'extended'
  | 'alphanumeric'
  | 'etching'
  | 'custom'
  | 'fullcolor-ascii'
  | 'pixel';

export type PixelSubMode = 'halfblock' | 'hd';

export type ColorModeId =
  | 'truecolor'
  | 'ansi256'
  | 'ansi16'
  | 'mono'
  | 'amber'
  | 'cold-organic'
  | 'biolum'
  | 'thermal'
  | 'sanguine'
  | 'mycelium';

export type CellFillMode = 'void' | 'veil' | 'solid';

export type BackdropId =
  | 'auto'
  | 'obsidian'
  | 'carbon'
  | 'midnight'
  | 'espresso'
  | 'slate'
  | 'studio-halo';

export type PupilShapeMode = 'auto' | 'round' | 'slit' | 'w-bar' | 'diamond' | 'heart';

export interface AnatomyParams {
  eyeWidth: number;
  eyeOpenness: number;
  canthalTilt: number;
  creaseHeight: number;
  hooding: number;
  irisSize: number;
  irisOval: number;
  limbalStrength: number;
  irisGlow: number;
  pupilShape: PupilShapeMode;
  veinAmount: number;
  lashLength: number;
  lashDensity: number;
  lashCurl: number;
  eyelinerWeight: number;
  browVisible: boolean;
  browStrength: number;
  browArch: number;
  browThickness: number;
  filamentLength: number;
  mantlePleats: number;
}

export interface EyeConfig {
  anatomy: AnatomyId;
  anatomyParams: Record<AnatomyId, AnatomyParams>;
  syncAnatomyLook: boolean;
  emotion: EmotionId;
  intensity: number;
  autoReturn: boolean;
  behavior: BehaviorModeId;
  renderMode: RenderModeId;
  customGlyphs: string;
  customGlyphsAutoSort: boolean;
  customGlyphsInvert: boolean;
  customGlyphsContours: boolean;
  pixelMode: PixelSubMode;
  pixelSmoothing: boolean;
  pixelGrid: boolean;
  colorMode: ColorModeId;
  cellFill: CellFillMode;
  backdrop: BackdropId;
  iris: string;
  organism: string;
  skin: string;
  lashColor: string;
  skinHue: number;
  skinBrightness: number;
  skinSaturation: number;
  skinTemp: number;
  rageSlitEnabled: boolean;
  rageSlitStrength: number;
  loveDilation: number;
  loveIntensity: number;
  heartEnabled: boolean;
  heartSize: number;
  heartColor: string;
  heartIntensity: number;
  heartGlow: number;
  heartPulseSpeed: number;
  heartPulseAmp: number;
  brightness: number;
  contrast: number;
  saturation: number;
  reflections: number;
  detail: number;
  light: number;
  pupilScale: number;
  speed: number;
  blinkRate: number;
  organicity: number;
  smoothness: number;
  showFilaments: boolean;
  showSpores: boolean;
  zoom: number;
  density: number;
}

export interface EyeTelemetry {
  anatomy: AnatomyId;
  emotion: EmotionId;
  intensity: number;
  renderMode: RenderModeId;
  behavior: BehaviorModeId;
  activity: string;
  yaw: number;
  pitch: number;
  pupilMm: number;
  pupilShape: string;
  lid: number;
  tearPool: number;
  activeTears: number;
  blinkCount: number;
  saccadeCount: number;
  cols: number;
  rows: number;
  pixW: number;
  pixH: number;
  fps: number;
  frameMs: number;
}

export interface EyePreset {
  id: string;
  name: string;
  subtitle?: string;
  anatomy: AnatomyId;
  builtIn?: boolean;
  swatch: [string, string];
  patch: Record<string, unknown>;
}

export interface CustomSkinPreset {
  id: string;
  name: string;
  skin: string;
  skinHue: number;
  skinBrightness: number;
  skinSaturation: number;
  skinTemp: number;
  swatch: string;
}

export type InspectorTab =
  | 'overview'
  | 'anatomy'
  | 'rendering'
  | 'emotions'
  | 'appearance'
  | 'animation'
  | 'customization';

export interface CommandOutcome {
  ok: boolean;
  message: string;
  action?: string | null;
}

export type ExportKind = 'png' | 'ansi' | 'text' | 'json' | 'copy';
