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
  | 'studio-halo'
  | 'custom';

export type IrisId =
  | 'ochre'
  | 'cephalopod'
  | 'glaucous'
  | 'amber'
  | 'crimson'
  | 'violet'
  | 'emerald'
  | 'albino'
  | 'sapphire'
  | 'steel'
  | 'amethyst-rose'
  | 'honey'
  | 'celestial-jade'
  | 'obsidian-silver'
  | 'rose-quartz';

export type OrganismId = 'abyssal' | 'chitin' | 'opal' | 'lichen' | 'obsidian' | 'sanguine';

export type SkinId =
  | 'porcelain-white'
  | 'very-fair'
  | 'fair'
  | 'medium'
  | 'olive'
  | 'dark'
  | 'very-dark'
  | 'deep-black'
  | 'moonlight'
  | 'custom';

export type LashColorId = 'obsidian' | 'espresso' | 'ash' | 'indigo' | 'auburn' | 'frost';

export type PupilShapeMode = 'auto' | 'round' | 'ovoid' | 'slit' | 'w-bar' | 'diamond' | 'heart';

export interface AnatomyParams {
  eyeWidth: number;
  eyeOpenness: number;
  canthalTilt: number;
  upperArch: number;
  lowerCurve: number;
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
  lowerLashes: number;
  lashLine: number;
  wingLength: number;
  filamentLength: number;
  mantlePleats: number;
  browVisible: boolean;
  browArch: number;
  browThickness: number;
}

export interface SkinSettings {
  preset: SkinId;
  customHex: string;
  brightness: number; // -0.5..0.5
  saturation: number; // 0..1.8
  warmth: number; // -1..1
}

export interface CustomSkinPreset {
  id: string;
  name: string;
  swatch: string;
  settings: SkinSettings;
}

export interface HeartPupilSettings {
  enabled: boolean;
  size: number; // 0.22..0.74
  intensity: number; // 0..1.5
  colorHex: string;
  glow: number; // 0..1.8
  pulseSpeed: number; // 0..3.5
  pulseAmount: number; // 0..0.22
}

export interface PupilEmotionSettings {
  loveMaxDilation: number; // 0.60..0.92
  loveIntensity: number; // 0..1.5
  rageSlitEnabled: boolean;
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
  customBgHex: string;

  iris: IrisId;
  organism: OrganismId;
  skin: SkinSettings;
  lashColor: LashColorId;

  heart: HeartPupilSettings;
  pupilEmotions: PupilEmotionSettings;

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

export interface EyePreset {
  id: string;
  name: string;
  subtitle?: string;
  anatomy: AnatomyId;
  builtIn?: boolean;
  createdAt?: number;
  swatch: [string, string];
  patch: Partial<Omit<EyeConfig, 'anatomyParams' | 'skin'>> & {
    skin?: Partial<SkinSettings>;
    params?: Partial<AnatomyParams>;
  };
}

export interface EyeTelemetry {
  anatomy: AnatomyId;
  emotion: EmotionId;
  intensity: number;
  activity: string;
  yaw: number;
  pitch: number;
  pupilMm: number;
  pupilShape: string;
  lid: number;
  tearPool: number;
  blinkCount: number;
  saccadeCount: number;
  heartMorph: number;
  rageSlit: number;
  fps: number;
  frameMs: number;
  cols: number;
  rows: number;
}

export type InspectorTab =
  | 'overview'
  | 'anatomy'
  | 'rendering'
  | 'emotions'
  | 'appearance'
  | 'animation'
  | 'customization';

export interface CommandResult {
  ok: boolean;
  message: string;
  action?:
    | 'api'
    | 'fullscreen'
    | 'snapshot'
    | 'ansi'
    | 'ansi256'
    | 'text'
    | 'copy'
    | 'tab';
  tab?: InspectorTab;
}

export interface PreviewPatch {
  emotion?: EmotionId;
  renderMode?: RenderModeId;
  colorMode?: ColorModeId;
  skin?: SkinSettings;
}
