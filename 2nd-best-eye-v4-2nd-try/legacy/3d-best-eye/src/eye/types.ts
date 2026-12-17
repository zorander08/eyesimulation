export type RGB = readonly [number, number, number];
export type MutableRGB = [number, number, number];

export type AnatomyProfileId = 'entity' | 'masculine' | 'feminine';

export type RenderMode = 'ascii' | 'pixel';

export type PupilShapeMode = 'auto' | 'round' | 'slit' | 'w-bar' | 'diamond';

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

export type GlyphStyleId =
  | 'ascii'
  | 'dense'
  | 'punctuation'
  | 'extended'
  | 'alphanumeric'
  | 'etching'
  | 'custom';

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

export type BgModeId = 'auto' | 'obsidian' | 'pure' | 'carbon' | 'midnight' | 'plum' | 'warm';

export type IrisCategory = 'entity' | 'masculine' | 'feminine';

export type IrisId =
  // Entity (preserved)
  | 'ochre'
  | 'cephalopod'
  | 'glaucous'
  | 'amber'
  | 'crimson'
  | 'violet'
  | 'emerald'
  | 'albino'
  // Masculine hunter
  | 'steel-ice'
  | 'shadow-amber'
  | 'obsidian-jade'
  | 'ash-violet'
  | 'crimson-ember'
  | 'storm-hazel'
  | 'silver-wolf'
  // Feminine anime-inspired jewel
  | 'cerulean-aria'
  | 'wisteria-dusk'
  | 'verdant-mist'
  | 'sakura-amber'
  | 'honey-topaz'
  | 'opal-silver'
  | 'crimson-nocturne';

export type OrganismId =
  | 'abyssal'
  | 'chitin'
  | 'opal'
  | 'lichen'
  | 'obsidian'
  | 'sanguine';

export type SkinId =
  | 'porcelain'
  | 'ivory-rose'
  | 'warm-peach'
  | 'cool-alabaster'
  | 'olive-dusk'
  | 'golden-honey'
  | 'warm-bronze'
  | 'moonlight';

export interface AnatomyParams {
  eyeWidth: number;
  eyeHeight: number;
  /** Positive tilts outer corner upward (-0.35..0.35) */
  canthalTilt: number;
  /** Upper lid hood overhang (0..1) */
  hoodDepth: number;
  /** Supratarsal crease height multiplier (0.5..1.5) */
  creaseHeight: number;
  /** Subtle periorbital brow ridge shadow depth (0..1) */
  browStrength: number;
  /** Iris radius multiplier (0.78..1.22) */
  irisSize: number;
  /** Lower caustic & inner luminous gradient intensity (0..1.6) */
  irisGlow: number;
  /** Outer limbal ring definition (0.3..1.4) */
  limbusStrength: number;
  /** Lash fullness / density multiplier (0..1.5) */
  lashDensity: number;
  /** Lash length multiplier (0.3..1.6) */
  lashLength: number;
  /** Upward lash curl (0..1.5) */
  lashCurl: number;
  /** Upper lash line thickness & outer wing (0.2..1.5) */
  eyelinerWeight: number;
  /** Pupil shape override */
  pupilMode: PupilShapeMode;
  /** Scleral capillary visibility multiplier (0..1.5) */
  capillaries: number;
}

export interface AnatomyPreset {
  id: string;
  label: string;
  en: string;
  anatomy: AnatomyProfileId;
  iris: IrisId;
  organism?: OrganismId;
  skin?: SkinId;
  params: Partial<AnatomyParams>;
  swatch: [string, string, string];
}

export interface EmotionProfile {
  /** Vertical palpebral/aperture opening multiplier (0..1.35) */
  apertureOpen: number;
  /** Horizontal stretch multiplier (0.85..1.18) */
  apertureWide: number;
  /** Asymmetric tilt/recoil (-1..1) */
  apertureSkew: number;
  /** Lower eyelid elevation (0..0.9) */
  lowerLift: number;
  /** Inner-upward/outer-downward sad brow-lid slant (-0.5..1.0) */
  innerLift: number;
  /** Tightness and depth of radial dermal pleats / orbital tension (0..1.3) */
  hoodTension: number;

  /** Base pupil radius as a fraction of iris radius (0.14..0.72) */
  pupilSize: number;
  /** Pupil width / height ratio (<1 vertical slit, 1 round, >1 horizontal bar) */
  pupilAspect: number;
  /** Cephalopod W-shaped dorsal/ventral operculum wave (0..1) */
  pupilWave: number;
  /** Pointed tips of slit pupil (0 smooth oval, 1 razor slit/diamond) */
  pupilPinch: number;
  /** Number of subtle radial lobes around the pupil rim (entity only) */
  pupilLobes: number;
  /** Amplitude of subtle radial lobes (0..0.35, entity only) */
  pupilLobeAmp: number;
  /** Diagonal slant of pupil in radians (entity only) */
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

  /** Emotion-driven chromatic flush color */
  flushColor: RGB;
  /** Strength of chromatic flush (0..1) */
  flushAmp: number;
  /** Faint internal tapetum lucidum retro-reflection color inside pupil */
  tapetumColor: RGB;
  /** Tapetum retro-reflection intensity (0..1) */
  tapetumAmp: number;

  /** Scleral/conjunctival capillary engorgement (0..1.2) */
  veinFlush: number;
  /** Corneal wetness & pooled meniscus intensity (0..1.4) */
  moisture: number;
  /** Tear accumulation rate for sadness (0..1.2) */
  tearRate: number;

  /** Fine high-frequency micro-tremor (0..1) */
  tremor: number;
  /** Saccade spring stiffness multiplier (0.35..2.5) */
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
  category: IrisCategory;
  label: string;
  en: string;
  swatch: string;
  deep: RGB;
  base: RGB;
  light: RGB;
  centre: RGB;
  /** Secondary luminous hue used for lower-iris refracted caustic & anime gradient */
  caustic: RGB;
  fleck: RGB;
  limbus: RGB;
  crypt: RGB;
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
  /** Deep shadow merging into void / orbital recess */
  deep: RGB;
  /** Soft crease / eyelid fold tone */
  crease: RGB;
  /** Mid-shadow skin tone */
  shadow: RGB;
  /** Primary smooth skin tone */
  base: RGB;
  /** Luminous lit brow-bone / pretarsal lid highlight */
  light: RGB;
  /** Delicate rose/peach blush near crease & inner corner */
  blush: RGB;
  /** Inner corner caruncle / tear duct tone */
  caruncle: RGB;
  /** Moist lower waterline tone */
  waterline: RGB;
  /** Deep eyelash & tightline ink tone */
  lash: RGB;
  /** Soft scleral ivory-white */
  sclera: RGB;
  /** Sculpted scleral orbital shadow */
  scleraShadow: RGB;
  /** Subtle capillary tint */
  vein: RGB;
}

export interface TearDrop {
  /** Normalized x along lower lid margin (0.15..0.82) at spawn */
  t: number;
  /** World x offset relative to anchor */
  x: number;
  /** Vertical drop distance below lower lid margin (0 = clinging at waterline) */
  yOffset: number;
  /** Downward velocity (world units / sec) */
  vy: number;
  /** Droplet radius in world units */
  radius: number;
  /** Surface-tension swell phase before detaching (0..1) */
  swell: number;
  /** Opacity / evaporation fade (0..1) */
  alpha: number;
  /** Gentle horizontal sway seed */
  seed: number;
}

export interface EyeConfig {
  anatomy: AnatomyProfileId;
  anatomyParams: Record<AnatomyProfileId, AnatomyParams>;
  /** Remembered pigment per anatomical model */
  profileIris: Record<AnatomyProfileId, IrisId>;
  profileSkin: Record<'masculine' | 'feminine', SkinId>;

  emotion: EmotionId;
  /** 0..1 scaling between neutral and target emotion */
  intensity: number;
  /** If true, intense emotions gradually settle back toward neutral */
  autoReturn: boolean;
  behavior: BehaviorModeId;
  /** Independent toggle to pause/resume autonomous gaze/blinks when desired */
  autonomous: boolean;

  renderMode: RenderMode;
  glyphStyle: GlyphStyleId;
  customGlyphs: string;
  customSortByDensity: boolean;
  pixelSmoothing: boolean;
  pixelGrid: boolean;

  colorMode: ColorModeId;
  cellFill: CellFillMode;
  bgMode: BgModeId;

  iris: IrisId;
  organism: OrganismId;
  skin: SkinId;

  /** Ambient illumination 0..1 */
  light: number;
  /** Appearance tone multipliers */
  saturation: number;
  contrast: number;
  brightness: number;
  reflections: number;
  detail: number;

  /** Manual pupil size multiplier (0.45..1.85, 1 = automatic) */
  pupilScale: number;
  /** Global animation speed multiplier (0.2..2.5) */
  speed: number;
  /** Blink frequency multiplier (0.1..3.0) */
  blinkRate: number;
  /** Organic unpredictability & micro-movement intensity (0..1) */
  organicity: number;
  /** Emotion & gaze transition smoothness (0.4..2.2, 1 = default) */
  smoothness: number;

  /** Entity-specific ambient floating outer filaments/cilia */
  showFilaments: boolean;
  /** Subtle drifting ambient spores in the void */
  showSpores: boolean;
  /** Zoom level (0.65..1.9) */
  zoom: number;
  /** Cell density scale (0.65 = finer, 1.0 = default, 1.55 = coarser/chunkier) */
  density: number;
}

export interface UserPreset {
  id: string;
  name: string;
  createdAt: number;
  anatomy: AnatomyProfileId;
  renderMode: RenderMode;
  iris: IrisId;
  skin: SkinId;
  organism: OrganismId;
  config: Partial<EyeConfig>;
}

export interface EyePose {
  time: number;
  yaw: number;
  pitch: number;
  /** Gaze velocity for inertial drift of outer cilia/filaments */
  velYaw: number;
  velPitch: number;
  /** 1 = fully open aperture, 0 = eyelids sealed shut */
  lid: number;
  /** Effective blended emotion profile */
  profile: EmotionProfile;
  /** Effective pupil radius fraction after light reflex, hippus & user scale */
  pupil: number;
  /** Current corneal tear-film freshness (0.35..1.45) */
  moisture: number;
  /** Accumulated glistening tear pool along lower lid (0..1, sadness) */
  tearPool: number;
  /** Active beaded / falling teardrops */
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
  anatomy: AnatomyProfileId;
  renderMode: RenderMode;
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
  activeTears: number;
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
  SkinCrease = 21,
  Lash = 22,
  LashLine = 23,
  Caruncle = 24,
  Waterline = 25,
  Brow = 26,
  Tear = 27,
  TearTrail = 28,
}

export type EyeLogKind = 'input' | 'eye' | 'sys' | 'error' | 'api';

export type EyeEvent =
  | { type: 'blink'; depth: number }
  | { type: 'tear' }
  | { type: 'saccade'; yaw: number; pitch: number }
  | { type: 'emotionChange'; emotion: EmotionId; intensity: number }
  | { type: 'anatomyChange'; anatomy: AnatomyProfileId }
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
    | 'snapshot'
    | 'ansi'
    | 'ansi256'
    | 'text'
    | 'copy';
}
