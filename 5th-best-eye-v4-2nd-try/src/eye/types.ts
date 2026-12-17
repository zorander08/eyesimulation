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
  | 'studio-halo'
  | 'custom';

export type PupilShapeMode = 'auto' | 'round' | 'ovoid' | 'slit' | 'w-bar' | 'diamond' | 'heart';

export type IrisId =
  | 'ochre'
  | 'cephalopod'
  | 'glaucous'
  | 'amber'
  | 'crimson'
  | 'violet'
  | 'emerald'
  | 'albino'
  | 'steel'
  | 'steel-ice'
  | 'shadow-amber'
  | 'obsidian-jade'
  | 'crimson-ember'
  | 'obsidian-silver'
  | 'cerulean-aria'
  | 'sapphire'
  | 'amethyst-rose'
  | 'wisteria-dusk'
  | 'verdant-mist'
  | 'celestial-jade'
  | 'sakura-amber'
  | 'honey';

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
  | 'bronze'
  | 'espresso'
  | 'deep-obsidian'
  | 'stylized-noir'
  | 'moonlight';

export type LashColorId = 'obsidian' | 'espresso' | 'ash' | 'indigo' | 'auburn' | 'frost';

export interface AnatomyParams {
  eyeWidth: number;
  eyeHeight: number;
  canthalTilt: number;
  hoodDepth: number;
  creaseHeight: number;
  irisSize: number;
  irisOval: number;
  limbusStrength: number;
  irisGlow: number;
  pupilShape: PupilShapeMode;
  capillaries: number;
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
  profileIris: Record<AnatomyId, IrisId>;
  profileSkin: { masculine: SkinId; feminine: SkinId };

  emotion: EmotionId;
  intensity: number;
  autoReturn: boolean;

  rageSlitEnabled: boolean;
  rageSlitStrength: number;
  lovePupilMax: number;
  lovePupilIntensity: number;
  heartEnabled: boolean;
  heartSize: number;
  heartColor: string;
  heartIntensity: number;
  heartGlow: number;
  heartPulseSpeed: number;
  heartPulseAmp: number;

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
  customBg: string;

  iris: IrisId;
  organism: OrganismId;
  skin: SkinId;
  skinHue: number;
  skinBrightness: number;
  skinSaturation: number;
  skinTemperature: number;
  lashColor: LashColorId;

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
  blinkCount: number;
  saccadeCount: number;
  fps: number;
  frameMs: number;
  cols: number;
  rows: number;
}

export interface UserPreset {
  id: string;
  name: string;
  subtitle: string;
  anatomy: AnatomyId;
  swatch: [string, string];
  config: EyeConfig;
  createdAt: number;
}

export interface CustomSkinPreset {
  id: string;
  name: string;
  skin: SkinId;
  skinHue: number;
  skinBrightness: number;
  skinSaturation: number;
  skinTemperature: number;
  swatch: string;
}

export interface PreviewPatch {
  emotion?: EmotionId | null;
  iris?: IrisId | null;
  skin?: SkinId | null;
  colorMode?: ColorModeId | null;
  renderMode?: RenderModeId | null;
}

export type InspectorTab =
  | 'overview'
  | 'anatomy'
  | 'rendering'
  | 'emotions'
  | 'appearance'
  | 'animation'
  | 'customization';

export type LogKind = 'input' | 'eye' | 'sys' | 'error' | 'api';

export interface LogEntry {
  id: number;
  kind: LogKind;
  text: string;
}

export type ExportKind = 'png' | 'ansi' | 'ansi256' | 'text' | 'copy' | 'json';
