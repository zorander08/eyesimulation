export type RGB = readonly [number, number, number];
export type MutableRGB = [number, number, number];

export type EmotionId =
  | 'neutral'
  | 'shock'
  | 'love'
  | 'rage'
  | 'fear'
  | 'curiosity'
  | 'focus'
  | 'disgust'
  | 'sadness'
  | 'sleepy'
  | 'suspicion'
  | 'awe'
  | 'hunt'
  | 'dream';

export type BehaviorModeId = 'follow' | 'auto' | 'stare' | 'reading' | 'scan' | 'manual';

export type GlyphStyleId =
  | 'ascii'
  | 'dense'
  | 'symbolic'
  | 'geometric'
  | 'hybrid'
  | 'etching'
  | 'genome'
  | 'signal';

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

export type IrisId =
  | 'ochre'
  | 'cephalopod'
  | 'glaucous'
  | 'amber'
  | 'crimson'
  | 'violet'
  | 'emerald'
  | 'albino';

export type OrganismId =
  | 'abyssal'
  | 'chitin'
  | 'opal'
  | 'lichen'
  | 'obsidian'
  | 'sanguine';

export interface EmotionProfile {
  /** Vertical palpebral/aperture opening multiplier (0..1.35) */
  apertureOpen: number;
  /** Horizontal stretch multiplier (0.85..1.18) */
  apertureWide: number;
  /** Asymmetric tilt/recoil of the muscular hood (-1..1) */
  apertureSkew: number;
  /** Lower muscular hood elevation (0..0.9) */
  lowerLift: number;
  /** Tightness and depth of radial dermal pleats (0..1.3) */
  hoodTension: number;

  /** Base pupil radius as a fraction of iris radius (0.14..0.72) */
  pupilSize: number;
  /** Pupil width / height ratio (<1 vertical slit, 1 round, >1 horizontal bar) */
  pupilAspect: number;
  /** Cephalopod W-shaped dorsal/ventral operculum wave (0..1) */
  pupilWave: number;
  /** Pointed tips of slit pupil (0 smooth oval, 1 razor slit/diamond) */
  pupilPinch: number;
  /** Number of subtle radial lobes around the pupil rim */
  pupilLobes: number;
  /** Amplitude of subtle radial lobes (0..0.35) */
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
  /** Internal refracted caustic luminance in lower-right iris (0..1.8) */
  irisCaustic: number;

  /** Emotion-driven chromatic flush color (blended into veins, chromatophores, iris) */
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
  /** Resting lateral peek of the translucent nictitating membrane (0..0.48) */
  membraneRest: number;
  /** Rate multiplier for spontaneous translucent membrane sweeps */
  membraneRate: number;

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
  label: string;
  en: string;
  swatch: string;
  deep: RGB;
  base: RGB;
  light: RGB;
  centre: RGB;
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
  membrane: RGB;
}

export interface EyeConfig {
  emotion: EmotionId;
  /** 0..1 scaling between neutral and target emotion */
  intensity: number;
  /** If true, intense emotions gradually settle back toward neutral */
  autoReturn: boolean;
  behavior: BehaviorModeId;
  glyphStyle: GlyphStyleId;
  colorMode: ColorModeId;
  cellFill: CellFillMode;
  iris: IrisId;
  organism: OrganismId;
  /** Ambient illumination 0..1 */
  light: number;
  /** Manual pupil size multiplier (0.45..1.85, 1 = automatic) */
  pupilScale: number;
  /** Global animation speed multiplier (0.2..2.5) */
  speed: number;
  /** Blink frequency multiplier (0.1..3.0) */
  blinkRate: number;
  /** Organic unpredictability & micro-life (0..1) */
  organicity: number;
  /** Whether the subtle floating outer filaments/cilia are shown */
  showFilaments: boolean;
  /** Whether subtle drifting ambient spores appear in the void */
  showSpores: boolean;
  /** Whether the translucent third eyelid (nictitating membrane) sweeps */
  showMembrane: boolean;
  /** Zoom level (0.65..1.9) */
  zoom: number;
  /** Cell density scale (0.85 = finer, 1.0 = default, 1.4 = coarser/chunkier ASCII) */
  density: number;
}

export interface EyePose {
  time: number;
  yaw: number;
  pitch: number;
  /** Gaze velocity for inertial drift of outer cilia/filaments */
  velYaw: number;
  velPitch: number;
  /** 1 = fully open aperture, 0 = muscular hoods sealed shut */
  lid: number;
  /** 0..1 translucent nictitating membrane sweep across the globe */
  membrane: number;
  /** Direction of membrane sweep: -1 from medial-left, 1 from lateral-right */
  membraneDir: number;
  /** Effective blended emotion profile */
  profile: EmotionProfile;
  /** Effective pupil radius fraction after light reflex, hippus & user scale */
  pupil: number;
  /** Current corneal tear-film freshness (0.35..1.35) */
  moisture: number;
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
  emotion: EmotionId;
  intensity: number;
  behavior: BehaviorModeId;
  activity: string;
  yaw: number;
  pitch: number;
  pupilMm: number;
  pupilShape: string;
  lid: number;
  membrane: number;
  blinkCount: number;
  nictitateCount: number;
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
  Membrane = 18,
  Catchlight = 19,
  Meniscus = 20,
}

export type EyeLogKind = 'input' | 'eye' | 'sys' | 'error' | 'api';

export type EyeEvent =
  | { type: 'blink'; depth: number }
  | { type: 'nictitate'; strength: number }
  | { type: 'saccade'; yaw: number; pitch: number }
  | { type: 'emotionChange'; emotion: EmotionId; intensity: number }
  | { type: 'poke' }
  | { type: 'startle'; intensity: number }
  | { type: 'configChange'; config: EyeConfig }
  | { type: 'log'; kind: EyeLogKind; text: string };

export interface CommandResult {
  ok: boolean;
  message: string;
  kind: EyeLogKind;
  action?: 'help' | 'studio' | 'api' | 'clear' | 'fullscreen' | 'snapshot' | 'ansi' | 'ansi256' | 'text' | 'copy' | 'python' | 'sleep-power';
}
