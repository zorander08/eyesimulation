export type RGB = readonly [number, number, number];
export type MutableRGB = [number, number, number];

export type AnatomyId = 'entity' | 'masculine' | 'feminine';

export type PupilShapeId = 'auto' | 'round' | 'expressive' | 'ovoid' | 'slit' | 'diamond' | 'w-bar';

export type EmotionId =
  | 'neutral'
  | 'shock'
  | 'love'
  | 'rage'
  | 'fear'
  | 'focus'
  | 'disgust'
  | 'sadness'
  | 'sleepy'
  | 'hunt'
  | 'dream';

export type BehaviorModeId = 'follow' | 'auto' | 'stare' | 'reading' | 'scan' | 'manual';

export type RenderStyleId =
  | 'ascii'
  | 'dense'
  | 'punctuation'
  | 'extended'
  | 'alphanumeric'
  | 'etching'
  | 'custom'
  | 'fullcolor-ascii'
  | 'pixel';

export type RenderModeId = RenderStyleId;
export type GlyphStyleId = RenderStyleId;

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

export type BackgroundModeId =
  | 'theme'
  | 'void'
  | 'obsidian'
  | 'slate'
  | 'midnight'
  | 'warm'
  | 'studio-halo'
  | 'custom';

export type IrisId =
  | 'sapphire'
  | 'steel'
  | 'honey'
  | 'rose-quartz'
  | 'ochre'
  | 'cephalopod'
  | 'glaucous'
  | 'amber'
  | 'crimson'
  | 'violet'
  | 'emerald'
  | 'albino'
  | 'amethyst-rose'
  | 'celestial-jade'
  | 'obsidian-silver';

export type OrganismId = 'abyssal' | 'chitin' | 'opal' | 'lichen' | 'obsidian' | 'sanguine';

export type SkinToneId = 'porcelain' | 'ivory' | 'warm' | 'olive' | 'bronze' | 'umber' | 'moonlight';

export type LashColorId = 'auto' | 'obsidian' | 'espresso' | 'ash' | 'indigo' | 'auburn' | 'frost';

export type StudioTabId =
  | 'overview'
  | 'anatomy'
  | 'rendering'
  | 'emotions'
  | 'appearance'
  | 'animation'
  | 'customization';

export type ExportKind = 'png' | 'ansi' | 'ansi256' | 'text' | 'copy' | 'json';

export interface AnatomyParams {
  eyeWidth: number;
  eyeHeight: number;
  canthalTilt: number;
  hoodDepth: number;
  creaseHeight: number;
  irisSize: number;
  irisOval: number;
  lashLength: number;
  lashDensity: number;
  browVisible: boolean;
  browArch: number;
  browThickness: number;
  pupilShape: PupilShapeId;
  irisGlow: number;
  // Merged controls from best-eye
  limbalStrength: number;
  veinAmount: number;
  lashLine: number;
  lowerLashes: number;
  wingLength: number;
  filamentLength: number;
  mantlePleats: number;
}

export interface AnatomyMeta {
  id: AnatomyId;
  code: string;
  label: string;
  en: string;
  tagline: string;
  desc: string;
  accent: string;
  accentSoft: string;
  accentBorder: string;
  isHuman: boolean;
  defaultIris: IrisId;
  defaultSkin: SkinToneId;
  defaultOrganism: OrganismId;
  defaultLashColor: LashColorId;
  defaults: AnatomyParams;
}

export interface CuratedPreset {
  id: string;
  anatomy: AnatomyId;
  label: string;
  subtitle: string;
  iris: IrisId;
  skinTone?: SkinToneId;
  organism?: OrganismId;
  lashColor?: LashColorId;
  colorMode?: ColorModeId;
  emotion?: EmotionId;
  intensity?: number;
  params?: Partial<AnatomyParams>;
  swatches: [string, string];
}

export interface EmotionMeta {
  id: EmotionId;
  label: string;
  en: string;
  cue: string;
  accent: string;
}

export interface IrisPaletteMeta {
  id: IrisId;
  label: string;
  en: string;
  group: 'idealized' | 'organic';
  swatch: string;
  deep: RGB;
  glow: RGB;
}

export interface OrganismPaletteMeta {
  id: OrganismId;
  label: string;
  en: string;
  swatch: string;
}

export interface SkinPaletteMeta {
  id: SkinToneId;
  label: string;
  en: string;
  swatch: string;
}

export interface LashColorMeta {
  id: LashColorId;
  label: string;
  swatch: string;
}

export interface RenderStyleMeta {
  id: RenderStyleId;
  label: string;
  shortLabel: string;
  en: string;
  pureAscii: boolean;
  isPixel: boolean;
  desc: string;
  sample: string;
  badge?: string;
}

export interface ColorModeMeta {
  id: ColorModeId;
  label: string;
  en: string;
  desc: string;
  voidBg: RGB;
  stops: string[];
}

export interface EyeConfig {
  anatomy: AnatomyId;
  anatomyParams: Record<AnatomyId, AnatomyParams>;

  emotion: EmotionId;
  intensity: number;
  autoReturn: boolean;

  behavior: BehaviorModeId;
  autonomous: boolean;

  renderStyle: RenderStyleId;
  customGlyphs: string;
  customGlyphAutoSort: boolean;
  customGlyphInvert: boolean;
  customGlyphContours: boolean;

  pixelMode: PixelSubMode;
  pixelAA: boolean;
  pixelDither: boolean;
  pixelGrid: boolean;

  colorMode: ColorModeId;
  cellFill: CellFillMode;
  backgroundMode: BackgroundModeId;
  customBg: string;

  iris: IrisId;
  organism: OrganismId;
  skinTone: SkinToneId;
  lashColor: LashColorId;

  light: number;
  brightness: number;
  contrast: number;
  saturation: number;
  reflections: number;
  detail: number;

  pupilScale: number;
  speed: number;
  blinkRate: number;
  organicity: number;
  transitionSmoothness: number;

  showFilaments: boolean;
  showSpores: boolean;

  zoom: number;
  density: number;
}

export interface EyeTelemetry {
  engine: 'rust-wasm';
  anatomy: AnatomyId;
  renderStyle: RenderStyleId;
  colorMode: ColorModeId;
  emotion: EmotionId;
  intensity: number;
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
  rgbaW: number;
  rgbaH: number;
}

export interface RenderView {
  w: number;
  h: number;
  cellW: number;
  cellH: number;
  zoom: number;
}

export interface UserPreset {
  id: string;
  name: string;
  createdAt: number;
  config: Partial<EyeConfig>;
  anatomy: AnatomyId;
  iris: IrisId;
  renderStyle: RenderStyleId;
}

export type EyeLogKind = 'input' | 'eye' | 'sys' | 'error' | 'api';

export type EyeEvent =
  | { type: 'blink'; depth: number }
  | { type: 'saccade'; yaw: number; pitch: number }
  | { type: 'tear' }
  | { type: 'emotionChange'; emotion: EmotionId; intensity: number }
  | { type: 'anatomyChange'; anatomy: AnatomyId }
  | { type: 'renderModeChange'; renderMode: RenderStyleId }
  | { type: 'poke' }
  | { type: 'startle'; intensity: number }
  | { type: 'configChange'; config: EyeConfig }
  | { type: 'log'; kind: EyeLogKind; text: string };

export interface CommandResult {
  ok: boolean;
  message: string;
  kind: EyeLogKind;
  action?:
    | 'help'
    | 'api'
    | 'clear'
    | 'fullscreen'
    | 'zen'
    | 'snapshot'
    | 'ansi'
    | 'ansi256'
    | 'text'
    | 'copy'
    | 'json'
    | 'tab';
  tab?: StudioTabId;
}

export interface AgentExportHooks {
  exportANSI?: (mode?: ColorModeId) => string;
  exportDiffANSI?: () => string;
  exportText?: () => string;
  download?: (kind: ExportKind) => void;
}
