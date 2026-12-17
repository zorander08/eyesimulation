export type RGB = readonly [number, number, number];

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

export type IrisId =
  | 'cerulean-aria'
  | 'steel'
  | 'ochre'
  | 'wisteria-dusk'
  | 'verdant-mist'
  | 'sakura-amber'
  | 'honey-topaz'
  | 'opal-silver'
  | 'crimson-nocturne'
  | 'sapphire'
  | 'amethyst-rose'
  | 'rose-quartz'
  | 'shadow-amber'
  | 'obsidian-jade'
  | 'silver-wolf'
  | 'cephalopod'
  | 'glaucous'
  | 'amber'
  | 'crimson'
  | 'violet'
  | 'emerald'
  | 'albino';

export type OrganismId = 'abyssal' | 'chitin' | 'opal' | 'lichen' | 'obsidian' | 'sanguine';

export type SkinId =
  | 'porcelain-white'
  | 'porcelain'
  | 'ivory-rose'
  | 'ivory'
  | 'cool-alabaster'
  | 'warm-peach'
  | 'warm-sand'
  | 'olive'
  | 'golden-honey'
  | 'bronze'
  | 'espresso'
  | 'deep-ebony'
  | 'stylized-obsidian'
  | 'moonlight';

export type LashColorId = 'obsidian' | 'espresso' | 'ash' | 'indigo' | 'auburn' | 'frost';

export type PupilShapeMode = 'auto' | 'round' | 'slit' | 'w-bar' | 'diamond' | 'heart';

export type InspectorTab =
  | 'overview'
  | 'anatomy'
  | 'rendering'
  | 'emotions'
  | 'appearance'
  | 'animation'
  | 'customization';

export interface AnatomyParams {
  eyeWidth: number;
  eyeHeight: number;
  canthalTilt: number;
  hoodDepth: number;
  creaseHeight: number;
  irisSize: number;
  irisOval: number;
  irisGlow: number;
  limbusStrength: number;
  lashLength: number;
  lashDensity: number;
  lashCurl: number;
  eyelinerWeight: number;
  browVisible: boolean;
  browStrength: number;
  browArch: number;
  browThickness: number;
  capillaries: number;
  pupilMode: PupilShapeMode;
}

export interface SkinAdjust {
  hue: number;
  brightness: number;
  saturation: number;
  temperature: number;
}

export interface CustomSkinPreset {
  id: string;
  name: string;
  baseSkin: SkinId;
  adjust: SkinAdjust;
  swatch: string;
}

export interface PupilReactionConfig {
  rageSlitStrength: number;
  loveDilationMax: number;
  loveDilationIntensity: number;
  heartEnabled: boolean;
  heartSize: number;
  heartColor: string;
  heartIntensity: number;
  heartGlow: number;
  heartPulseSpeed: number;
  heartPulseAmount: number;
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
  pixelDither: boolean;
  pixelGrid: boolean;

  colorMode: ColorModeId;
  cellFill: CellFillMode;
  backdrop: BackdropId;

  iris: IrisId;
  organism: OrganismId;
  skin: SkinId;
  lashColor: LashColorId;
  skinAdjust: SkinAdjust;
  pupilReactions: PupilReactionConfig;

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
  seed: number;
}

export interface EyePreset {
  id: string;
  name: string;
  subtitle: string;
  anatomy: AnatomyId;
  builtIn?: boolean;
  swatch: [string, string];
  patch: Partial<EyeConfig> & { params?: Partial<AnatomyParams> };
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
  rageWeight: number;
  loveWeight: number;
  heartWeight: number;
  tearPool: number;
  blinkCount: number;
  saccadeCount: number;
  fps: number;
  frameMs: number;
  cols: number;
  rows: number;
  wasmBytes: number;
}

export type EyeLogKind = 'input' | 'eye' | 'api' | 'error' | 'info';

export interface LogEntry {
  id: number;
  kind: EyeLogKind;
  text: string;
}

export type ExportKind = 'png' | 'ansi' | 'ansi256' | 'text' | 'json' | 'copy';
