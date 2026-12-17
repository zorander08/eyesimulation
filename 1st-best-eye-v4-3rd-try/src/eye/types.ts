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

export type BehaviorModeId = 'follow' | 'auto' | 'stare' | 'reading' | 'scan' | 'manual';

export type PupilShapeMode =
  | 'auto'
  | 'round'
  | 'expressive'
  | 'ovoid'
  | 'slit'
  | 'w-bar'
  | 'diamond'
  | 'heart';

export type FpsCap = 0 | 60 | 120 | 180;
export type BlitBackend = 'auto' | 'webgl2' | 'atlas-2d';

export type InspectorTab =
  | 'overview'
  | 'anatomy'
  | 'rendering'
  | 'emotions'
  | 'appearance'
  | 'animation'
  | 'customization';

export type ExportKind = 'png' | 'json' | 'ansi' | 'ansi256' | 'text' | 'copy';

export type LogKind = 'system' | 'input' | 'eye' | 'api' | 'error';

export interface LogEntry {
  id: number;
  kind: LogKind;
  text: string;
}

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
  filamentLength: number;
  mantlePleats: number;
  pupilShape: PupilShapeMode;
}

export interface SkinAdjust {
  hue: number;
  brightness: number;
  saturation: number;
  temperature: number;
}

export interface HeartPupilConfig {
  enabled: boolean;
  size: number;
  color: string; // #rrggbb
  intensity: number;
  glow: number;
  pulseSpeed: number;
  pulseAmount: number;
  /** 0 = 1st-v4 luminous rose, 1 = 4th-v4 deep velvet-rimmed heart pupil. */
  darkRim: number;
}

export interface EyeConfig {
  anatomy: AnatomyId;
  anatomyParams: Record<AnatomyId, AnatomyParams>;
  syncAnatomyLook: boolean;
  profileIris: Record<AnatomyId, string>;
  profileSkin: Record<AnatomyId, string>;

  emotion: EmotionId;
  intensity: number;
  autoReturn: boolean;

  behavior: BehaviorModeId;
  autonomous: boolean;

  renderMode: RenderModeId;
  customGlyphs: string;
  customAutoSort: boolean;
  customInvert: boolean;
  customContours: boolean;

  pixelMode: PixelSubMode;
  pixelSmoothing: boolean;
  pixelDither: boolean;
  pixelGrid: boolean;
  adaptiveQuality: boolean;
  fpsCap: FpsCap;
  blitBackend: BlitBackend;

  colorMode: ColorModeId;
  cellFill: CellFillMode;
  backdrop: BackdropId;
  customBg: string;

  iris: string;
  organism: string;
  skin: string;
  skinAdjust: SkinAdjust;
  lashColor: string;
  useCustomLashColor: boolean;

  brightness: number;
  contrast: number;
  saturation: number;
  reflections: number;
  detail: number;
  light: number;
  pupilScale: number;

  rageSlitStrength: number;
  /** true = 180-frames parabolic lenticular feline slit; false = 1st-v4 razor superellipse. */
  felineLenticular: boolean;
  loveDilationMax: number;
  loveDilationStrength: number;
  heart: HeartPupilConfig;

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

export interface EyeTelemetry {
  /** Measured rAF animation update / display-paced FPS. */
  fps: number;
  /** Renderer processing FPS = 1000 / avg total CPU frame work (ms). */
  procFps: number;
  /** Average frame work time (Rust shade + blit), ms. */
  frameMs: number;
  /** Rust/WASM simulation + shading time only, ms. */
  wasmMs: number;
  /** Compositing / GPU or Canvas2D blit time, ms. */
  blitMs: number;
  /** 95th percentile frame work time over last 120 frames, ms. */
  p95Ms: number;
  /** Share of recent frames exceeding the 5.56 ms (180 FPS) budget (0..100). */
  over180Pct: number;
  /** Active display backend. */
  backend: 'webgl2' | 'atlas-2d';
  /** Current internal Pixel HD scale (1.0 when adaptive quality is off). */
  hdScale: number;
  /** Current WASM linear memory in MB. */
  wasmMemMB: number;
  cols: number;
  rows: number;
  yaw: number;
  pitch: number;
  lid: number;
  pupil: number;
  time: number;
  blinkCount: number;
  saccadeCount: number;
  tearCount: number;
  slitWeight: number;
  heartWeight: number;
  loveWeight: number;
  activity: string;
}

export interface CustomSkinPreset {
  id: string;
  name: string;
  baseSkin: string;
  adjust: SkinAdjust;
  swatch: string;
}

export interface EyePreset {
  id: string;
  name: string;
  subtitle: string;
  anatomy: AnatomyId;
  builtIn: boolean;
  swatch: [string, string];
  emotion?: EmotionId;
  iris?: string;
  organism?: string;
  skin?: string;
  colorMode?: ColorModeId;
  renderMode?: RenderModeId;
  pupilShape?: PupilShapeMode;
  patch?: Partial<Omit<EyeConfig, 'anatomyParams'>> & { params?: Partial<AnatomyParams> };
}
