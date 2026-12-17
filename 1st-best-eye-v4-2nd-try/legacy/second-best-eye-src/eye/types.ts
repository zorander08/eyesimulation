export type RGB = readonly [number, number, number];
export type MutableRGB = [number, number, number];

export type AnatomyId = 'entity' | 'masculine' | 'feminine';

export type PupilShapeId = 'auto' | 'round' | 'slit' | 'diamond' | 'w-bar';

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

/** Alias kept for external API readability. */
export type GlyphStyleId = RenderStyleId;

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

/** How each terminal cell background is filled behind the ASCII glyph. */
export type CellFillMode = 'void' | 'veil' | 'solid';

export type BackgroundModeId = 'theme' | 'void' | 'obsidian' | 'slate' | 'midnight' | 'warm' | 'custom';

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
  | 'honey'
  | 'rose-quartz';

export type OrganismId =
  | 'abyssal'
  | 'chitin'
  | 'opal'
  | 'lichen'
  | 'obsidian'
  | 'sanguine';

export type SkinToneId =
  | 'porcelain'
  | 'ivory'
  | 'warm'
  | 'olive'
  | 'bronze'
  | 'umber';

/** Independent customizable anatomical geometry per model. */
export interface AnatomyParams {
  eyeWidth: number;      // 0.78..1.24
  eyeHeight: number;     // 0.70..1.35
  canthalTilt: number;   // -0.35..0.45 (positive lifts outer corner)
  hoodDepth: number;     // 0.0..1.4 (upper lid hood overhang / mantle heaviness)
  creaseHeight: number;  // 0.5..1.6 (double-lid fold height / collar spread)
  irisSize: number;      // 0.78..1.22
  irisOval: number;      // 0.92..1.16 (vertical aspect ratio; >1 slightly oval)
  lashLength: number;    // 0.0..1.6 (lashes for human, cilia for entity)
  lashDensity: number;   // 0.0..1.5
  browVisible: boolean;  // human orbital brow visibility
  browArch: number;      // -0.35..0.6 (straight hunter vs graceful arch)
  browThickness: number; // 0.5..1.6
  pupilShape: PupilShapeId;
  irisGlow: number;      // 0.3..1.6 (lower iris caustic / jewel glow)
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
  colorMode?: ColorModeId;
  params?: Partial<AnatomyParams>;
  swatches: [string, string];
}

export interface EmotionProfile {
  /** Vertical palpebral/aperture opening multiplier (0..1.35) */
  apertureOpen: number;
  /** Horizontal stretch multiplier (0.85..1.18) */
  apertureWide: number;
  /** Asymmetric tilt/recoil (-1..1; negative lowers outer / lifts inner, positive vice versa) */
  apertureSkew: number;
  /** Lower lid/hood elevation (0..0.9) */
  lowerLift: number;
  /** Tightness and depth of dermal pleats / orbital tension (0..1.3) */
  hoodTension: number;
  /** Brow lift/furrow for human models (-1 furrow, 0 neutral, +1 raised) */
  browLift: number;
  /** Inner brow sorrow/concern lift (-1 angry down, +1 sad inner tilt up) */
  browInnerTilt: number;

  /** Base pupil radius as a fraction of iris radius (0.14..0.72) */
  pupilSize: number;
  /** Pupil width / height ratio (<1 vertical slit, 1 round, >1 horizontal bar) — used by Entity */
  pupilAspect: number;
  /** Cephalopod W-shaped dorsal/ventral operculum wave (0..1) — used by Entity */
  pupilWave: number;
  /** Pointed tips of slit pupil (0 smooth oval, 1 razor slit/diamond) */
  pupilPinch: number;
  /** Number of subtle radial lobes around the pupil rim (Entity) */
  pupilLobes: number;
  /** Amplitude of subtle radial lobes (0..0.35) (Entity) */
  pupilLobeAmp: number;
  /** Diagonal slant of pupil in radians */
  pupilSkew: number;
  /** Uneven organic jitter along the pupillary ruff (0..1) */
  pupilRuffJitter: number;

  /** Helical twist applied to radial iris stroma fibres (-0.8..0.8) */
  irisTwist: number;
  /** Peristaltic contraction wave amplitude in iris stroma (0..1) */
  irisPulseAmp: number;
  /** Peristaltic wave speed (rad/s) */
  irisPulseFreq: number;
  /** Internal refracted caustic luminance in lower iris (0..1.8) */
  irisCaustic: number;

  /** Emotion-driven chromatic flush color (blended into iris/caustic/mantle) */
  flushColor: RGB;
  /** Strength of chromatic flush (0..1) */
  flushAmp: number;
  /** How much of the emotional flush tints the sclera (0..1; 0 keeps sclera pure & clean!) */
  scleraFlush: number;
  /** Faint internal tapetum lucidum retro-reflection color inside pupil */
  tapetumColor: RGB;
  /** Tapetum retro-reflection intensity (0..1) */
  tapetumAmp: number;
  /** Warm catchlight sparkle boost (e.g. affection/love) */
  sparkle: number;

  /** Scleral/conjunctival capillary engorgement (0..1.2) */
  veinFlush: number;
  /** Corneal wetness & pooled meniscus intensity (0..1.4) */
  moisture: number;
  /** Active tear accumulation & teardrop formation (0..1, sadness) */
  tearAmount: number;

  /** Fine high-frequency micro-tremor (0..1) */
  tremor: number;
  /** Saccade spring stiffness multiplier (0.28..2.5) */
  saccadeSpeed: number;
  /** Interval [min, max] in seconds between spontaneous blinks */
  blinkInterval: [number, number];
  /** Blink duration multiplier */
  blinkSlow: number;
  /** Frequency of seeking new fixation targets */
  restlessness: number;
  /** Natural vertical gaze bias (- up, + down) */
  gazeBiasY: number;
  /** Erratic fixational darting (0..1) */
  gazeJitter: number;
  /** Outer sensory cilia/filament flare & tension (0..1.3) */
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
  swatch: string;
  deep: RGB;
  base: RGB;
  light: RGB;
  centre: RGB;
  glow: RGB;      // hue-shifted luminous lower-crescent color for expressive eyes
  fleck: RGB;
  limbus: RGB;
  crypt: RGB;
  pupilTint: RGB; // subtle deep chromatic tint around pupil edge (anime-realistic depth)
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
  id: SkinToneId;
  label: string;
  en: string;
  swatch: string;
  deep: RGB;
  shadow: RGB;
  base: RGB;
  light: RGB;
  highlight: RGB;
  blush: RGB;       // subtle warm eyelid/outer-corner undertone
  crease: RGB;      // delicate double-lid fold line tone
  caruncle: RGB;    // inner medial tear duct pink
  waterline: RGB;   // moist lower tarsal margin
  lash: RGB;        // deep espresso/charcoal lash & liner color
  brow: RGB;        // slightly softer eyebrow color
  sclera: RGB;
  scleraShadow: RGB;
  vein: RGB;
}

export interface EyeConfig {
  anatomy: AnatomyId;
  anatomyParams: Record<AnatomyId, AnatomyParams>;

  emotion: EmotionId;
  /** 0..1 scaling between neutral and target emotion */
  intensity: number;
  /** If true, intense emotions gradually settle back toward neutral */
  autoReturn: boolean;

  behavior: BehaviorModeId;
  autonomous: boolean;

  renderStyle: RenderStyleId;
  /** User-editable glyph ramp ordered from darkest to brightest */
  customGlyphs: string;
  /** Invert custom glyph ramp */
  customGlyphInvert: boolean;
  /** Preserve directional contours/fibres when using custom glyphs */
  customGlyphContours: boolean;

  /** Pixel RGB mode smoothing (edge-aware anti-aliasing) */
  pixelAA: boolean;
  /** Pixel RGB mode subtle 4x4 Bayer dithering */
  pixelDither: boolean;
  /** Pixel RGB mode subtle terminal half-block cell grid */
  pixelGrid: boolean;

  colorMode: ColorModeId;
  cellFill: CellFillMode;
  backgroundMode: BackgroundModeId;
  customBg: string;

  iris: IrisId;
  organism: OrganismId;
  skinTone: SkinToneId;

  /** Ambient illumination 0..1 */
  light: number;
  /** Visual brightness multiplier 0.5..1.6 */
  brightness: number;
  /** Visual contrast multiplier 0.5..1.6 */
  contrast: number;
  /** Visual color saturation multiplier 0.0..1.8 */
  saturation: number;
  /** Corneal reflections & catchlight intensity 0.0..1.8 */
  reflections: number;
  /** Micro-detail intensity (fibres, capillaries, skin/mantle grain) 0.3..1.5 */
  detail: number;

  /** Manual pupil size multiplier (0.45..1.85, 1 = automatic) */
  pupilScale: number;
  /** Global animation speed multiplier (0.2..2.5) */
  speed: number;
  /** Blink frequency multiplier (0.0..3.0) */
  blinkRate: number;
  /** Organic unpredictability & micro-movements (0..1) */
  organicity: number;
  /** Emotion transition smoothness multiplier (0.3..2.2, higher = smoother/slower) */
  transitionSmoothness: number;

  /** Whether the subtle floating outer filaments/cilia are shown (Entity) */
  showFilaments: boolean;
  /** Whether subtle drifting ambient spores/dust appear in the void */
  showSpores: boolean;

  /** Zoom level (0.65..1.9) */
  zoom: number;
  /** Cell size scale (0.68 = finest/densest, 1.0 = default, 1.55 = coarser) */
  density: number;
}

export interface TearDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  stretch: number;
  alpha: number;
  age: number;
  anchorT: number;
  trail: { x: number; y: number; a: number }[];
}

export interface TearState {
  /** 0..1 tear accumulation swelling along the lower lid waterline */
  pool: number;
  /** Active rolling teardrops */
  drops: TearDrop[];
}

export interface EyePose {
  time: number;
  yaw: number;
  pitch: number;
  /** Gaze velocity for inertial drift of outer cilia/filaments */
  velYaw: number;
  velPitch: number;
  /** 1 = fully open aperture, 0 = lids sealed shut */
  lid: number;
  /** Effective blended emotion profile */
  profile: EmotionProfile;
  /** Effective pupil radius fraction after light reflex, hippus & user scale */
  pupil: number;
  /** Current corneal tear-film freshness (0.35..1.45) */
  moisture: number;
  /** Tear accumulation & animated droplets */
  tears: TearState;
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
  Skin = 20,
  Lash = 21,
  Brow = 22,
  Caruncle = 23,
  Tear = 24,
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
  | { type: 'emotionChange'; emotion: EmotionId; intensity: number }
  | { type: 'anatomyChange'; anatomy: AnatomyId }
  | { type: 'poke' }
  | { type: 'startle'; intensity: number }
  | { type: 'configChange'; config: EyeConfig }
  | { type: 'log'; kind: EyeLogKind; text: string };

export interface CommandResult {
  ok: boolean;
  message: string;
  kind: EyeLogKind;
  action?: 'help' | 'api' | 'clear' | 'fullscreen' | 'snapshot' | 'ansi' | 'ansi256' | 'text' | 'copy' | 'sleep-power';
}
