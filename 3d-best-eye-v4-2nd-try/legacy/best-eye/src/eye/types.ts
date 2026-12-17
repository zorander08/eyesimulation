export type RGB = readonly [number, number, number];
export type MutableRGB = [number, number, number];

/** Three independent anatomical eye models with distinct geometry & shaders. */
export type AnatomyId = 'entity' | 'masculine' | 'feminine';

/** 11 distinct emotional states shared across all three anatomical models. */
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

/** Unified rendering mode spanning symbolic ASCII engines and standalone Pixel RGB. */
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

/** Backwards-compatible alias. */
export type GlyphStyleId = RenderModeId;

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

/** How each terminal cell background is filled behind ASCII glyphs. */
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
  | 'obsidian-silver';

export type OrganismId =
  | 'abyssal'
  | 'chitin'
  | 'opal'
  | 'lichen'
  | 'obsidian'
  | 'sanguine';

export type SkinId =
  | 'porcelain'
  | 'ivory'
  | 'warm-sand'
  | 'olive'
  | 'bronze'
  | 'espresso'
  | 'moonlight';

export type LashColorId = 'obsidian' | 'espresso' | 'ash' | 'indigo' | 'auburn' | 'frost';

export type PupilShapeMode =
  | 'auto'
  | 'round'
  | 'ovoid'
  | 'slit'
  | 'w-bar'
  | 'diamond'
  | 'expressive';

/** Independent tunable geometry & micro-anatomy profile for each AnatomyId. */
export interface AnatomyParams {
  /** Horizontal aperture width multiplier (0.8..1.2) */
  eyeWidth: number;
  /** Vertical aperture openness multiplier (0.7..1.3) */
  eyeOpenness: number;
  /** Extra outer-corner elevation offset (-0.16..0.22; positive = upward tilt) */
  canthalTilt: number;
  /** Upper lid arch fullness (0.6..1.4) */
  upperArch: number;
  /** Lower lid curvature fullness (0.45..1.45) */
  lowerCurve: number;
  /** Upper eyelid crease height multiplier (0.4..1.6) */
  creaseHeight: number;
  /** Upper lid hooding / orbital overhang (0..1.25) */
  hooding: number;
  /** Iris radius multiplier (0.72..1.26) */
  irisSize: number;
  /** Subtle vertical-to-horizontal iris elongation (0.92..1.14) */
  irisOval: number;
  /** Limbal ring thickness/strength (0.2..1.8) */
  limbalStrength: number;
  /** Internal iris caustic & lower-crescent glow multiplier (0..1.8) */
  irisGlow: number;
  /** Pupil shape behavior */
  pupilShape: PupilShapeMode;
  /** Scleral capillary visibility multiplier (0..1.6) */
  veinAmount: number;
  /** Eyelash length multiplier (human) (0..1.6) */
  lashLength: number;
  /** Eyelash density multiplier (human) (0..1.5) */
  lashDensity: number;
  /** Eyelash upward curl multiplier (human) (0.3..1.6) */
  lashCurl: number;
  /** Lower eyelash visibility/length (human) (0..1.5) */
  lowerLashes: number;
  /** Upper lashline thickness (human) (0.3..1.6) */
  lashLine: number;
  /** Outer-corner tapered lashline wing (human) (0..1.5) */
  wingLength: number;
  /** Entity filament/cilia length multiplier (0.3..1.6) */
  filamentLength: number;
  /** Entity radial mantle pleat depth (0.2..1.6) */
  mantlePleats: number;
}

export interface AnatomyMeta {
  id: AnatomyId;
  label: string;
  en: string;
  tagline: string;
  desc: string;
  traits: string[];
  defaultIris: IrisId;
  defaultOrganism: OrganismId;
  defaultSkin: SkinId;
  defaultLashColor: LashColorId;
  defaultSpores: boolean;
}

export interface EmotionProfile {
  /** Vertical palpebral/aperture opening multiplier (0..1.35) */
  apertureOpen: number;
  /** Horizontal stretch multiplier (0.85..1.18) */
  apertureWide: number;
  /** Asymmetric tilt/recoil of the lid (-1..1; <0 drops outer corner or tilts, see anatomy) */
  apertureSkew: number;
  /** Poignant inner-lid lift / outer-lid droop for sadness (-1..1; >0 sad, <0 fierce) */
  browSlant: number;
  /** Lower lid elevation (0..0.9) */
  lowerLift: number;
  /** Tightness and depth of dermal folds / lid tension (0..1.3) */
  hoodTension: number;

  /** Base pupil radius as a fraction of iris radius (0.14..0.72) */
  pupilSize: number;
  /** Human-specific pupil radius override when set (e.g. tight pinpoint in rage/hunt) */
  humanPupilSize: number;
  /** Entity pupil width / height ratio (<1 vertical slit, 1 round, >1 horizontal bar) */
  pupilAspect: number;
  /** Entity cephalopod W-shaped wave (0..1) */
  pupilWave: number;
  /** Entity pointed tips of slit pupil (0 smooth oval, 1 razor slit/diamond) */
  pupilPinch: number;
  /** Entity radial lobes count */
  pupilLobes: number;
  /** Entity radial lobe amplitude (0..0.25) */
  pupilLobeAmp: number;
  /** Entity diagonal slant of pupil in radians */
  pupilSkew: number;
  /** Subtle organic jitter along the pupillary ruff (0..1) */
  pupilRuffJitter: number;

  /** Helical twist applied to radial iris stroma fibres (-0.8..0.8) */
  irisTwist: number;
  /** Peristaltic contraction wave amplitude in iris stroma (0..1) */
  irisPulseAmp: number;
  /** Peristaltic wave speed (rad/s) */
  irisPulseFreq: number;
  /** Internal refracted caustic luminance in lower iris (0..1.8) */
  irisCaustic: number;

  /** Emotion-driven chromatic accent color (iris/mantle/glow) */
  flushColor: RGB;
  /** Strength of chromatic accent in iris/mantle (0..1) */
  flushAmp: number;
  /** How strongly flushColor tints the sclera (0 = pristine white, 1 = full flush like rage) */
  scleraFlush: number;
  /** Soft warm luminous highlight accent (used in love/affection, 0..1) */
  warmGlow: number;
  /** Faint internal tapetum lucidum retro-reflection color inside pupil (entity) */
  tapetumColor: RGB;
  /** Tapetum retro-reflection intensity (0..1) */
  tapetumAmp: number;

  /** Scleral capillary engorgement (0..1.2) */
  veinFlush: number;
  /** Corneal wetness & pooled meniscus intensity (0..1.45) */
  moisture: number;
  /** Tear accumulation & shedding drive (0..1.2, active in sadness) */
  tearRate: number;

  /** Fine high-frequency micro-tremor (0..1) */
  tremor: number;
  /** Saccade spring stiffness multiplier (0.25..2.5) */
  saccadeSpeed: number;
  /** Interval [min, max] in seconds between spontaneous blinks */
  blinkInterval: [number, number];
  /** Blink duration multiplier */
  blinkSlow: number;
  /** Frequency of seeking new fixation targets */
  restlessness: number;
  /** Natural vertical gaze bias (- up, + down) */
  gazeBiasY: number;
  /** Natural subtle horizontal gaze bias */
  gazeBiasX: number;
  /** Erratic fixational darting (0..1) */
  gazeJitter: number;
  /** Outer sensory cilia/filament flare (entity) (0..1.3) */
  ciliaFlare: number;
  /** Brief startled freeze duration upon entering emotion (seconds) */
  freezeOnEnter: number;
  /** Transition speed in (seconds, smaller = snappier) */
  enterTau: number;
  /** Transition speed out (seconds, larger = gentler recovery) */
  exitTau: number;
}

export interface EmotionMeta {
  id: EmotionId;
  label: string;
  en: string;
  cue: string;
  accent: string;
  profile: EmotionProfile;
}

export interface IrisPalette {
  id: IrisId;
  label: string;
  en: string;
  group: 'organic' | 'idealized';
  swatch: string;
  swatchAlt: string;
  deep: RGB;
  base: RGB;
  light: RGB;
  centre: RGB;
  fleck: RGB;
  limbus: RGB;
  crypt: RGB;
  /** Rich deeper/cooler hue-shifted tone for the upper shadowed iris dome */
  upperTint: RGB;
  /** Luminous translucent tone for the lower refracted crescent */
  lowerGlow: RGB;
}

export interface OrganismPalette {
  id: OrganismId;
  label: string;
  en: string;
  swatch: string;
  deep: RGB;
  shadow: RGB;
  base: RGB;
  light: RGB;
  ridge: RGB;
  sulcus: RGB;
  cilia: RGB;
  chroma: RGB;
  sclera: RGB;
  scleraShadow: RGB;
  vein: RGB;
}

export interface SkinPalette {
  id: SkinId;
  label: string;
  en: string;
  swatch: string;
  deep: RGB;
  shadow: RGB;
  base: RGB;
  light: RGB;
  highlight: RGB;
  crease: RGB;
  blush: RGB;
  waterline: RGB;
  caruncle: RGB;
  sclera: RGB;
  scleraShadow: RGB;
  vein: RGB;
}

export interface LashColorMeta {
  id: LashColorId;
  label: string;
  swatch: string;
  core: RGB;
  sheen: RGB;
}

export interface BackdropMeta {
  id: BackdropId;
  label: string;
  swatch: string;
  rgb: RGB | null; // null = follow colorMode voidBg
  halo?: RGB;
}

export interface TearDrop {
  id: number;
  /** Normalized aperture x anchor (0.18..0.78) where the drop formed */
  anchorT: number;
  /** Horizontal world offset */
  x: number;
  /** Vertical distance traveled downward below the lower lid at anchorT */
  dropY: number;
  /** Vertical velocity (world units/sec) */
  vy: number;
  /** Base radius in world units */
  radius: number;
  /** 0 = clinging & swelling, 1 = detached & sliding */
  detached: boolean;
  /** Cling progress 0..1 */
  cling: number;
  /** Slight horizontal drift seed */
  phase: number;
  /** Opacity / fade-out 0..1 */
  alpha: number;
  /** Trail starting y (world) */
  originY: number;
  /** Trail starting x (world) */
  originX: number;
  /** Remaining trail visibility after drop passes */
  trailAlpha: number;
}

export interface EyeConfig {
  anatomy: AnatomyId;
  /** Independent geometry & micro-anatomy settings per profile */
  anatomyParams: Record<AnatomyId, AnatomyParams>;
  /** Automatically apply signature iris/tissue look when switching anatomy */
  syncAnatomyLook: boolean;

  emotion: EmotionId;
  /** 0..1 scaling between neutral and target emotion */
  intensity: number;
  /** If true, intense emotions gradually settle back toward neutral */
  autoReturn: boolean;

  behavior: BehaviorModeId;
  renderMode: RenderModeId;
  /** Custom user glyph set (used when renderMode === 'custom') */
  customGlyphs: string;
  /** Auto-sort custom glyphs by measured visual ink density */
  customGlyphsAutoSort: boolean;
  /** Invert custom glyph ramp order */
  customGlyphsInvert: boolean;
  /** Preserve directional contour glyphs inside custom mode */
  customGlyphsContours: boolean;

  /** Standalone Pixel RGB options */
  pixelMode: PixelSubMode;
  pixelSmoothing: boolean;
  pixelGrid: boolean;

  colorMode: ColorModeId;
  cellFill: CellFillMode;
  backdrop: BackdropId;

  iris: IrisId;
  organism: OrganismId;
  skin: SkinId;
  lashColor: LashColorId;

  /** Appearance grading */
  brightness: number; // 0.55..1.5
  contrast: number; // 0.6..1.6
  saturation: number; // 0..1.8
  reflections: number; // 0..1.8
  detail: number; // 0.25..1.5
  /** Ambient illumination 0..1 (also drives pupillary light reflex) */
  light: number;
  /** Manual pupil size multiplier (0.45..1.85, 1 = automatic) */
  pupilScale: number;

  /** Animation & behavior */
  speed: number; // 0.2..2.5
  blinkRate: number; // 0..3.0
  organicity: number; // 0..1.4
  smoothness: number; // 0.3..2.2

  /** Ambient/entity extras */
  showFilaments: boolean;
  showSpores: boolean;

  /** Camera & resolution */
  zoom: number; // 0.65..1.9
  /** Intuitive density: higher = finer/more symbols or pixels (0.6..1.5, 1.0 = default) */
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
  /** Partial config snapshot applied cleanly when selected */
  patch: Partial<Omit<EyeConfig, 'anatomyParams'>> & {
    params?: Partial<AnatomyParams>;
  };
}

export interface EyePose {
  time: number;
  yaw: number;
  pitch: number;
  velYaw: number;
  velPitch: number;
  /** 1 = fully open aperture, 0 = eyelids sealed shut */
  lid: number;
  /** Effective blended emotion profile */
  profile: EmotionProfile;
  /** Effective pupil radius fraction after light reflex, hippus & user scale */
  pupil: number;
  /** Current corneal tear-film freshness (0.35..1.5) */
  moisture: number;
  /** Pooled tear volume along the lower lid (0..1) */
  tearPool: number;
  /** Active clinging & falling teardrops */
  tears: readonly TearDrop[];
  /** Effective exposure multiplier */
  exposure: number;
  /** Startle/poke flinch (0..1) */
  flinch: number;
  /** Slow organic respiratory oscillation (-1..1) */
  breath: number;
  /** Accumulated peristaltic iris phase */
  pulsePhase: number;
  /** Subtle high-frequency tremble offsets */
  tremorX: number;
  tremorY: number;
  /** Active effective emotion intensity (0..1) */
  intensity: number;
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

export interface RenderView {
  w: number;
  h: number;
  cellW: number;
  cellH: number;
  zoom: number;
}

export const enum CellRegion {
  Void = 0,
  Spore = 1,
  Filament = 2,
  Mantle = 3,
  MantleRidge = 4,
  Sulcus = 5,
  Lid = 6,
  LidMargin = 7,
  Cilia = 8,
  Sclera = 9,
  Vein = 10,
  Limbus = 11,
  Iris = 12,
  Collarette = 13,
  Crypt = 14,
  Fleck = 15,
  Pupil = 16,
  PupilRim = 17,
  Catchlight = 18,
  Meniscus = 19,
  Lash = 20,
  Caruncle = 21,
  Waterline = 22,
  Tear = 23,
}

export type EyeLogKind = 'input' | 'eye' | 'sys' | 'error' | 'api';

export type EyeEvent =
  | { type: 'blink'; depth: number }
  | { type: 'saccade'; yaw: number; pitch: number }
  | { type: 'tear' }
  | { type: 'emotionChange'; emotion: EmotionId; intensity: number }
  | { type: 'anatomyChange'; anatomy: AnatomyId }
  | { type: 'renderModeChange'; renderMode: RenderModeId }
  | { type: 'poke' }
  | { type: 'startle'; intensity: number }
  | { type: 'configChange'; config: EyeConfig }
  | { type: 'log'; kind: EyeLogKind; text: string };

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
  kind: EyeLogKind;
  action?:
    | 'api'
    | 'clear'
    | 'fullscreen'
    | 'snapshot'
    | 'ansi'
    | 'ansi256'
    | 'text'
    | 'copy'
    | 'tab';
  tab?: InspectorTab;
}
