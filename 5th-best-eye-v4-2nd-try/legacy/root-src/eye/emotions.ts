import { clamp, expApproach, lerp } from './math';
import type { EmotionId, EmotionMeta, EmotionProfile, MutableRGB } from './types';

export const EMOTIONS: Record<EmotionId, EmotionMeta> = {
  neutral: {
    id: 'neutral',
    label: 'нейтрально',
    en: 'neutral',
    cue: 'спокойное присутствие · слегка вытянутый зрачок',
    accent: '#b7aa94',
    profile: {
      apertureOpen: 1.0,
      apertureWide: 1.0,
      apertureSkew: 0.0,
      lowerLift: 0.06,
      hoodTension: 0.25,
      pupilSize: 0.38,
      pupilAspect: 0.94, // subtle uncanny vertical elongation
      pupilWave: 0.06,
      pupilPinch: 0.08,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.14,
      irisTwist: 0.08,
      irisPulseAmp: 0.06,
      irisPulseFreq: 1.1,
      irisCaustic: 0.65,
      flushColor: [148, 138, 128],
      flushAmp: 0.0,
      tapetumColor: [92, 132, 118],
      tapetumAmp: 0.28,
      veinFlush: 0.18,
      moisture: 0.78,
      membraneRest: 0.05,
      membraneRate: 0.65,
      tremor: 0.02,
      saccadeSpeed: 1.0,
      blinkInterval: [2.8, 7.2],
      blinkSlow: 1.0,
      restlessness: 0.95,
      gazeBiasY: 0.0,
      gazeJitter: 0.06,
      ciliaFlare: 0.25,
      freezeOnEnter: 0,
      enterTau: 0.55,
      exitTau: 0.55,
    },
  },
  shock: {
    id: 'shock',
    label: 'шок',
    en: 'shock',
    cue: 'взрывное расширение зрачка · замирание · белёсый всплеск',
    accent: '#e6eef5',
    profile: {
      apertureOpen: 1.32,
      apertureWide: 1.08,
      apertureSkew: 0.0,
      lowerLift: 0.0,
      hoodTension: 1.15,
      pupilSize: 0.68,
      pupilAspect: 1.02,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.68,
      irisTwist: -0.28,
      irisPulseAmp: 0.42,
      irisPulseFreq: 8.5,
      irisCaustic: 1.05,
      flushColor: [215, 228, 245],
      flushAmp: 0.34,
      tapetumColor: [185, 212, 232],
      tapetumAmp: 0.58,
      veinFlush: 0.62,
      moisture: 0.98,
      membraneRest: 0.0,
      membraneRate: 0.12,
      tremor: 0.48,
      saccadeSpeed: 2.3,
      blinkInterval: [7.5, 16.0],
      blinkSlow: 0.58,
      restlessness: 0.25,
      gazeBiasY: -0.02,
      gazeJitter: 0.14,
      ciliaFlare: 1.25,
      freezeOnEnter: 0.85,
      enterTau: 0.075,
      exitTau: 0.65,
    },
  },
  love: {
    id: 'love',
    label: 'привязанность',
    en: 'affection',
    cue: 'мягкий широкий зрачок · тёплая каустика · нежный взгляд',
    accent: '#e09f84',
    profile: {
      apertureOpen: 0.96,
      apertureWide: 1.04,
      apertureSkew: 0.0,
      lowerLift: 0.28,
      hoodTension: 0.08,
      pupilSize: 0.6,
      pupilAspect: 1.06, // liquid soft round, slightly wide
      pupilWave: 0.04,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.06,
      irisTwist: 0.04,
      irisPulseAmp: 0.14,
      irisPulseFreq: 0.85,
      irisCaustic: 1.48,
      flushColor: [232, 138, 108],
      flushAmp: 0.38,
      tapetumColor: [216, 136, 98],
      tapetumAmp: 0.52,
      veinFlush: 0.24,
      moisture: 1.18,
      membraneRest: 0.02,
      membraneRate: 0.25,
      tremor: 0.01,
      saccadeSpeed: 0.48,
      blinkInterval: [3.2, 7.6],
      blinkSlow: 1.85, // slow affectionate blinking
      restlessness: 0.4,
      gazeBiasY: 0.0,
      gazeJitter: 0.02,
      ciliaFlare: 0.08,
      freezeOnEnter: 0,
      enterTau: 0.72,
      exitTau: 0.95,
    },
  },
  rage: {
    id: 'rage',
    label: 'бешенство',
    en: 'rage',
    cue: 'бритвенная щель · багровый прилив · судорожная дрожь',
    accent: '#d95342',
    profile: {
      apertureOpen: 0.84,
      apertureWide: 1.12,
      apertureSkew: -0.18,
      lowerLift: 0.44,
      hoodTension: 1.3,
      pupilSize: 0.34,
      pupilAspect: 0.2, // razor vertical slit
      pupilWave: 0.0,
      pupilPinch: 0.92,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0.04,
      pupilRuffJitter: 0.55,
      irisTwist: 0.48,
      irisPulseAmp: 0.55,
      irisPulseFreq: 10.5,
      irisCaustic: 1.15,
      flushColor: [228, 56, 42],
      flushAmp: 0.58,
      tapetumColor: [236, 92, 48],
      tapetumAmp: 0.65,
      veinFlush: 1.15,
      moisture: 0.66,
      membraneRest: 0.14,
      membraneRate: 1.3,
      tremor: 0.82,
      saccadeSpeed: 2.25,
      blinkInterval: [5.5, 13.0],
      blinkSlow: 0.55,
      restlessness: 0.45,
      gazeBiasY: -0.05,
      gazeJitter: 0.22,
      ciliaFlare: 1.2,
      freezeOnEnter: 0.14,
      enterTau: 0.14,
      exitTau: 0.75,
    },
  },
  fear: {
    id: 'fear',
    label: 'страх',
    en: 'fear',
    cue: 'широкий дрожащий зрачок · метание взгляда · мигательная плёнка',
    accent: '#8cb3c9',
    profile: {
      apertureOpen: 1.18,
      apertureWide: 0.96,
      apertureSkew: 0.14,
      lowerLift: 0.12,
      hoodTension: 0.92,
      pupilSize: 0.62,
      pupilAspect: 1.26, // prey-like unstable horizontal stretch
      pupilWave: 0.22,
      pupilPinch: 0.12,
      pupilLobes: 5,
      pupilLobeAmp: 0.07,
      pupilSkew: -0.08,
      pupilRuffJitter: 0.85,
      irisTwist: -0.35,
      irisPulseAmp: 0.48,
      irisPulseFreq: 11.5,
      irisCaustic: 0.42,
      flushColor: [112, 168, 206],
      flushAmp: 0.3,
      tapetumColor: [124, 178, 212],
      tapetumAmp: 0.42,
      veinFlush: 0.52,
      moisture: 0.92,
      membraneRest: 0.22,
      membraneRate: 2.8,
      tremor: 0.72,
      saccadeSpeed: 2.1,
      blinkInterval: [1.3, 3.8],
      blinkSlow: 0.72,
      restlessness: 2.9,
      gazeBiasY: -0.02,
      gazeJitter: 0.88,
      ciliaFlare: 0.95,
      freezeOnEnter: 0.18,
      enterTau: 0.16,
      exitTau: 0.85,
    },
  },
  curiosity: {
    id: 'curiosity',
    label: 'любопытство',
    en: 'curiosity',
    cue: 'живая подстройка фокуса · мягкий W-изгиб · поиск деталей',
    accent: '#82c4ad',
    profile: {
      apertureOpen: 1.14,
      apertureWide: 1.02,
      apertureSkew: 0.06,
      lowerLift: 0.0,
      hoodTension: 0.36,
      pupilSize: 0.46,
      pupilAspect: 0.82, // tall keyhole-ish oval
      pupilWave: 0.32, // subtle cephalopod W-dip
      pupilPinch: 0.14,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.22,
      irisTwist: 0.26,
      irisPulseAmp: 0.24,
      irisPulseFreq: 2.3,
      irisCaustic: 1.02,
      flushColor: [112, 206, 174],
      flushAmp: 0.22,
      tapetumColor: [116, 204, 178],
      tapetumAmp: 0.46,
      veinFlush: 0.16,
      moisture: 0.88,
      membraneRest: 0.03,
      membraneRate: 1.15,
      tremor: 0.04,
      saccadeSpeed: 1.42,
      blinkInterval: [3.2, 8.4],
      blinkSlow: 0.82,
      restlessness: 2.2,
      gazeBiasY: -0.02,
      gazeJitter: 0.16,
      ciliaFlare: 0.62,
      freezeOnEnter: 0,
      enterTau: 0.3,
      exitTau: 0.55,
    },
  },
  focus: {
    id: 'focus',
    label: 'концентрация',
    en: 'focus',
    cue: 'точечный собранный зрачок · стальная неподвижность',
    accent: '#d4c392',
    profile: {
      apertureOpen: 0.88,
      apertureWide: 1.06,
      apertureSkew: 0.0,
      lowerLift: 0.24,
      hoodTension: 0.68,
      pupilSize: 0.22, // tight optical pinhole
      pupilAspect: 0.92,
      pupilWave: 0.0,
      pupilPinch: 0.34, // subtle crisp diamond
      pupilLobes: 4,
      pupilLobeAmp: 0.04,
      pupilSkew: 0,
      pupilRuffJitter: 0.04,
      irisTwist: 0.0,
      irisPulseAmp: 0.03,
      irisPulseFreq: 1.8,
      irisCaustic: 0.78,
      flushColor: [212, 198, 152],
      flushAmp: 0.14,
      tapetumColor: [152, 172, 182],
      tapetumAmp: 0.36,
      veinFlush: 0.14,
      moisture: 0.72,
      membraneRest: 0.0,
      membraneRate: 0.15,
      tremor: 0.0,
      saccadeSpeed: 1.65,
      blinkInterval: [6.0, 14.0],
      blinkSlow: 0.8,
      restlessness: 0.22,
      gazeBiasY: 0.0,
      gazeJitter: 0.0,
      ciliaFlare: 0.42,
      freezeOnEnter: 0.08,
      enterTau: 0.26,
      exitTau: 0.5,
    },
  },
  disgust: {
    id: 'disgust',
    label: 'отвращение',
    en: 'disgust',
    cue: 'асимметричный перекос · косая щель · отторжение плёнки',
    accent: '#98ad63',
    profile: {
      apertureOpen: 0.66,
      apertureWide: 1.08,
      apertureSkew: 0.72, // pronounced recoil asymmetry
      lowerLift: 0.64,
      hoodTension: 0.95,
      pupilSize: 0.28,
      pupilAspect: 0.54,
      pupilWave: 0.52,
      pupilPinch: 0.45,
      pupilLobes: 3,
      pupilLobeAmp: 0.14,
      pupilSkew: 0.42, // diagonal warped slit
      pupilRuffJitter: 0.62,
      irisTwist: -0.58,
      irisPulseAmp: 0.28,
      irisPulseFreq: 3.1,
      irisCaustic: 0.38,
      flushColor: [148, 178, 76],
      flushAmp: 0.36,
      tapetumColor: [142, 168, 78],
      tapetumAmp: 0.26,
      veinFlush: 0.46,
      moisture: 0.68,
      membraneRest: 0.32,
      membraneRate: 2.1,
      tremor: 0.18,
      saccadeSpeed: 0.88,
      blinkInterval: [2.2, 5.4],
      blinkSlow: 1.25,
      restlessness: 0.75,
      gazeBiasY: 0.1,
      gazeJitter: 0.15,
      ciliaFlare: 0.78,
      freezeOnEnter: 0,
      enterTau: 0.28,
      exitTau: 0.65,
    },
  },
  sadness: {
    id: 'sadness',
    label: 'грусть',
    en: 'sadness',
    cue: 'тяжёлый верхний край · обильная влага · приглушённый свет',
    accent: '#768ca8',
    profile: {
      apertureOpen: 0.74,
      apertureWide: 0.94,
      apertureSkew: -0.34,
      lowerLift: 0.12,
      hoodTension: 0.12,
      pupilSize: 0.46,
      pupilAspect: 0.9,
      pupilWave: 0.08,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: -0.05,
      pupilRuffJitter: 0.1,
      irisTwist: -0.1,
      irisPulseAmp: 0.05,
      irisPulseFreq: 0.55,
      irisCaustic: 0.46,
      flushColor: [104, 134, 178],
      flushAmp: 0.32,
      tapetumColor: [96, 128, 172],
      tapetumAmp: 0.22,
      veinFlush: 0.44,
      moisture: 1.4, // heavy wet tear meniscus
      membraneRest: 0.12,
      membraneRate: 0.45,
      tremor: 0.03,
      saccadeSpeed: 0.38,
      blinkInterval: [2.6, 6.8],
      blinkSlow: 2.1,
      restlessness: 0.35,
      gazeBiasY: 0.22,
      gazeJitter: 0.04,
      ciliaFlare: 0.04,
      freezeOnEnter: 0,
      enterTau: 0.95,
      exitTau: 1.0,
    },
  },
  sleepy: {
    id: 'sleepy',
    label: 'сонливость',
    en: 'sleepy',
    cue: 'опускающийся капюшон · долгие моргания · вязкий взгляд',
    accent: '#91889c',
    profile: {
      apertureOpen: 0.48,
      apertureWide: 1.0,
      apertureSkew: -0.08,
      lowerLift: 0.24,
      hoodTension: 0.05,
      pupilSize: 0.44,
      pupilAspect: 1.04,
      pupilWave: 0.04,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.08,
      irisTwist: -0.04,
      irisPulseAmp: 0.04,
      irisPulseFreq: 0.42,
      irisCaustic: 0.32,
      flushColor: [132, 122, 148],
      flushAmp: 0.22,
      tapetumColor: [108, 102, 132],
      tapetumAmp: 0.18,
      veinFlush: 0.48,
      moisture: 0.95,
      membraneRest: 0.18,
      membraneRate: 0.35,
      tremor: 0.01,
      saccadeSpeed: 0.32,
      blinkInterval: [1.5, 4.0],
      blinkSlow: 2.75,
      restlessness: 0.3,
      gazeBiasY: 0.14,
      gazeJitter: 0.08,
      ciliaFlare: 0.02,
      freezeOnEnter: 0,
      enterTau: 1.1,
      exitTau: 0.75,
    },
  },
  suspicion: {
    id: 'suspicion',
    label: 'подозрение',
    en: 'suspicion',
    cue: 'горизонтальный W-зрачок каракатицы · прищур · сканирование',
    accent: '#c49d56',
    profile: {
      apertureOpen: 0.68,
      apertureWide: 1.16,
      apertureSkew: -0.22,
      lowerLift: 0.48,
      hoodTension: 0.82,
      pupilSize: 0.31,
      pupilAspect: 2.38, // iconic sleek horizontal cephalopod ribbon
      pupilWave: 0.96, // deep W-wave operculum!
      pupilPinch: 0.24,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0.0,
      pupilRuffJitter: 0.2,
      irisTwist: 0.18,
      irisPulseAmp: 0.12,
      irisPulseFreq: 2.0,
      irisCaustic: 0.62,
      flushColor: [204, 162, 78],
      flushAmp: 0.24,
      tapetumColor: [176, 152, 78],
      tapetumAmp: 0.38,
      veinFlush: 0.28,
      moisture: 0.7,
      membraneRest: 0.08,
      membraneRate: 0.85,
      tremor: 0.05,
      saccadeSpeed: 1.35,
      blinkInterval: [4.5, 10.5],
      blinkSlow: 0.78,
      restlessness: 0.68,
      gazeBiasY: 0.0,
      gazeJitter: 0.04,
      ciliaFlare: 0.55,
      freezeOnEnter: 0,
      enterTau: 0.34,
      exitTau: 0.6,
    },
  },
  awe: {
    id: 'awe',
    label: 'благоговение',
    en: 'awe',
    cue: 'глубокая 6-лепестковая бездна · пульсирующая аура · тишина',
    accent: '#a994db',
    profile: {
      apertureOpen: 1.22,
      apertureWide: 1.04,
      apertureSkew: 0.0,
      lowerLift: 0.0,
      hoodTension: 0.32,
      pupilSize: 0.64,
      pupilAspect: 1.0,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 6, // subtle alien 6-petal dilation
      pupilLobeAmp: 0.11,
      pupilSkew: 0,
      pupilRuffJitter: 0.12,
      irisTwist: 0.32,
      irisPulseAmp: 0.34,
      irisPulseFreq: 1.35,
      irisCaustic: 1.72,
      flushColor: [164, 138, 232],
      flushAmp: 0.42,
      tapetumColor: [158, 198, 246],
      tapetumAmp: 0.76,
      veinFlush: 0.12,
      moisture: 1.15,
      membraneRest: 0.0,
      membraneRate: 0.12,
      tremor: 0.02,
      saccadeSpeed: 0.35,
      blinkInterval: [7.5, 17.0],
      blinkSlow: 2.2,
      restlessness: 0.28,
      gazeBiasY: -0.14,
      gazeJitter: 0.01,
      ciliaFlare: 0.72,
      freezeOnEnter: 0.25,
      enterTau: 0.62,
      exitTau: 1.1,
    },
  },
  hunt: {
    id: 'hunt',
    label: 'охота',
    en: 'hunt',
    cue: 'вертикальный кинжал зрачка · без моргания · мгновенный бросок',
    accent: '#d9b54a',
    profile: {
      apertureOpen: 1.16,
      apertureWide: 1.1,
      apertureSkew: 0.0,
      lowerLift: 0.14,
      hoodTension: 1.08,
      pupilSize: 0.36,
      pupilAspect: 0.15, // ultra-thin slit
      pupilWave: 0.0,
      pupilPinch: 1.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.18,
      irisTwist: 0.22,
      irisPulseAmp: 0.18,
      irisPulseFreq: 4.5,
      irisCaustic: 1.25,
      flushColor: [224, 184, 64],
      flushAmp: 0.3,
      tapetumColor: [188, 236, 112], // eerie nocturnal predator eye-shine
      tapetumAmp: 0.85,
      veinFlush: 0.34,
      moisture: 0.82,
      membraneRest: 0.0,
      membraneRate: 0.08,
      tremor: 0.08,
      saccadeSpeed: 2.5,
      blinkInterval: [11.0, 24.0],
      blinkSlow: 0.45,
      restlessness: 0.38,
      gazeBiasY: -0.02,
      gazeJitter: 0.0,
      ciliaFlare: 1.1,
      freezeOnEnter: 0.15,
      enterTau: 0.16,
      exitTau: 0.7,
    },
  },
  dream: {
    id: 'dream',
    label: 'сон · REM',
    en: 'dream',
    cue: 'сомкнутые створки · под мембраной бегают сновидения',
    accent: '#7d82a3',
    profile: {
      apertureOpen: 0.0,
      apertureWide: 0.96,
      apertureSkew: 0.0,
      lowerLift: 0.2,
      hoodTension: 0.08,
      pupilSize: 0.5,
      pupilAspect: 1.0,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.1,
      irisTwist: 0.0,
      irisPulseAmp: 0.1,
      irisPulseFreq: 0.6,
      irisCaustic: 0.4,
      flushColor: [118, 126, 178],
      flushAmp: 0.2,
      tapetumColor: [118, 132, 188],
      tapetumAmp: 0.3,
      veinFlush: 0.12,
      moisture: 0.95,
      membraneRest: 0.0,
      membraneRate: 0.0,
      tremor: 0.02,
      saccadeSpeed: 1.6,
      blinkInterval: [12, 18],
      blinkSlow: 3.0,
      restlessness: 1.0,
      gazeBiasY: -0.14,
      gazeJitter: 0.02,
      ciliaFlare: 0.05,
      freezeOnEnter: 0,
      enterTau: 0.85,
      exitTau: 0.42,
    },
  },
};

export const EMOTION_LIST = Object.values(EMOTIONS);

function cloneProfile(p: EmotionProfile): EmotionProfile {
  return {
    ...p,
    flushColor: [p.flushColor[0], p.flushColor[1], p.flushColor[2]],
    tapetumColor: [p.tapetumColor[0], p.tapetumColor[1], p.tapetumColor[2]],
    blinkInterval: [p.blinkInterval[0], p.blinkInterval[1]],
  };
}

function blendRGB(a: readonly [number, number, number], b: readonly [number, number, number], t: number, out: MutableRGB) {
  out[0] = lerp(a[0], b[0], t);
  out[1] = lerp(a[1], b[1], t);
  out[2] = lerp(a[2], b[2], t);
}

/**
 * Manages smooth, asymmetric emotional transitions, intensity scaling,
 * transient stimulus pulses (startle/poke/praise), brief shock freezes,
 * and optional gradual decay back to neutral.
 */
export class EmotionEngine {
  target: EmotionId = 'neutral';
  intensity = 0.9;
  current: EmotionProfile = cloneProfile(EMOTIONS.neutral.profile);
  freezeRemaining = 0;

  private pulseEmotion: EmotionId | null = null;
  private pulseStrength = 0;
  private pulseDecayTau = 0.8;
  private holdTimer = 0;
  private desired = cloneProfile(EMOTIONS.neutral.profile);

  setEmotion(id: EmotionId, intensity?: number): { changed: boolean; freeze: number } {
    const changed = id !== this.target;
    this.target = id;
    if (intensity !== undefined) this.intensity = clamp(intensity, 0, 1);
    this.holdTimer = 0;
    const freeze = changed ? EMOTIONS[id].profile.freezeOnEnter * this.intensity : 0;
    if (freeze > 0) this.freezeRemaining = Math.max(this.freezeRemaining, freeze);
    return { changed, freeze };
  }

  setIntensity(v: number) {
    this.intensity = clamp(v, 0, 1);
    this.holdTimer = 0;
  }

  /** Layer a temporary emotion impulse (e.g. brief shock or rage flash) over the baseline. */
  pulse(id: EmotionId, strength = 0.85, decayTau = 0.9) {
    this.pulseEmotion = id;
    this.pulseStrength = clamp(strength, 0, 1);
    this.pulseDecayTau = Math.max(0.15, decayTau);
    const freeze = EMOTIONS[id].profile.freezeOnEnter * this.pulseStrength;
    if (freeze > 0) this.freezeRemaining = Math.max(this.freezeRemaining, freeze);
  }

  update(dt: number, autoReturn: boolean, organicity: number): { decayedToNeutral: boolean } {
    let decayedToNeutral = false;
    if (this.freezeRemaining > 0) this.freezeRemaining = Math.max(0, this.freezeRemaining - dt);

    if (this.pulseStrength > 0.004) {
      this.pulseStrength = expApproach(this.pulseStrength, 0, dt, this.pulseDecayTau);
    } else {
      this.pulseStrength = 0;
      this.pulseEmotion = null;
    }

    // Optional organic settling back toward calm after holding an emotion
    if (autoReturn && this.target !== 'neutral' && this.target !== 'dream') {
      this.holdTimer += dt;
      if (this.holdTimer > 18) {
        this.intensity = expApproach(this.intensity, 0, dt, 10 + (1 - organicity) * 8);
        if (this.intensity < 0.03) {
          this.target = 'neutral';
          this.intensity = 0.9;
          this.holdTimer = 0;
          decayedToNeutral = true;
        }
      }
    }

    const base = EMOTIONS.neutral.profile;
    const meta = EMOTIONS[this.target].profile;
    const w = this.target === 'neutral' ? 0 : this.intensity;
    const d = this.desired;

    const mixField = (k: keyof EmotionProfile) => lerp(base[k] as number, meta[k] as number, w);
    d.apertureOpen = mixField('apertureOpen');
    d.apertureWide = mixField('apertureWide');
    d.apertureSkew = mixField('apertureSkew');
    d.lowerLift = mixField('lowerLift');
    d.hoodTension = mixField('hoodTension');
    d.pupilSize = mixField('pupilSize');
    d.pupilAspect = mixField('pupilAspect');
    d.pupilWave = mixField('pupilWave');
    d.pupilPinch = mixField('pupilPinch');
    d.pupilLobeAmp = mixField('pupilLobeAmp');
    d.pupilLobes = w > 0.08 && meta.pupilLobeAmp > 0 ? meta.pupilLobes : base.pupilLobes;
    d.pupilSkew = mixField('pupilSkew');
    d.pupilRuffJitter = mixField('pupilRuffJitter');
    d.irisTwist = mixField('irisTwist');
    d.irisPulseAmp = mixField('irisPulseAmp');
    d.irisPulseFreq = mixField('irisPulseFreq');
    d.irisCaustic = mixField('irisCaustic');
    d.flushAmp = mixField('flushAmp');
    d.tapetumAmp = mixField('tapetumAmp');
    d.veinFlush = mixField('veinFlush');
    d.moisture = mixField('moisture');
    d.membraneRest = mixField('membraneRest');
    d.membraneRate = mixField('membraneRate');
    d.tremor = mixField('tremor');
    d.saccadeSpeed = mixField('saccadeSpeed');
    d.blinkSlow = mixField('blinkSlow');
    d.restlessness = mixField('restlessness');
    d.gazeBiasY = mixField('gazeBiasY');
    d.gazeJitter = mixField('gazeJitter');
    d.ciliaFlare = mixField('ciliaFlare');
    d.blinkInterval = [
      lerp(base.blinkInterval[0], meta.blinkInterval[0], w),
      lerp(base.blinkInterval[1], meta.blinkInterval[1], w),
    ];
    blendRGB(base.flushColor, meta.flushColor, w > 0.01 ? 1 : 0, d.flushColor as MutableRGB);
    blendRGB(base.tapetumColor, meta.tapetumColor, w, d.tapetumColor as MutableRGB);

    // Blend transient pulse on top (e.g., sudden shock or poke rage)
    if (this.pulseEmotion && this.pulseStrength > 0.005) {
      const pp = EMOTIONS[this.pulseEmotion].profile;
      const pw = this.pulseStrength;
      d.apertureOpen = lerp(d.apertureOpen, pp.apertureOpen, pw);
      d.hoodTension = lerp(d.hoodTension, pp.hoodTension, pw);
      d.pupilSize = lerp(d.pupilSize, pp.pupilSize, pw);
      d.pupilAspect = lerp(d.pupilAspect, pp.pupilAspect, pw);
      d.pupilPinch = lerp(d.pupilPinch, pp.pupilPinch, pw);
      d.pupilRuffJitter = lerp(d.pupilRuffJitter, pp.pupilRuffJitter, pw);
      d.tremor = Math.max(d.tremor, pp.tremor * pw);
      d.ciliaFlare = lerp(d.ciliaFlare, pp.ciliaFlare, pw);
      d.veinFlush = lerp(d.veinFlush, pp.veinFlush, pw * 0.7);
      d.flushAmp = Math.max(d.flushAmp, pp.flushAmp * pw);
      blendRGB(d.flushColor, pp.flushColor, pw, d.flushColor as MutableRGB);
    }

    // Asymmetric smooth approach: fast structural reaction, slower vascular bloom
    const tau = this.pulseStrength > 0.25 ? 0.09 : this.target === 'neutral' ? this.current.exitTau : meta.enterTau;
    const c = this.current;
    const fast = tau * 0.78;
    const slow = tau * 1.65;
    c.apertureOpen = expApproach(c.apertureOpen, d.apertureOpen, dt, fast);
    c.apertureWide = expApproach(c.apertureWide, d.apertureWide, dt, fast);
    c.apertureSkew = expApproach(c.apertureSkew, d.apertureSkew, dt, tau);
    c.lowerLift = expApproach(c.lowerLift, d.lowerLift, dt, fast);
    c.hoodTension = expApproach(c.hoodTension, d.hoodTension, dt, tau);
    c.pupilSize = expApproach(c.pupilSize, d.pupilSize, dt, fast);
    c.pupilAspect = expApproach(c.pupilAspect, d.pupilAspect, dt, tau * 0.9);
    c.pupilWave = expApproach(c.pupilWave, d.pupilWave, dt, tau * 1.1);
    c.pupilPinch = expApproach(c.pupilPinch, d.pupilPinch, dt, tau);
    c.pupilLobeAmp = expApproach(c.pupilLobeAmp, d.pupilLobeAmp, dt, tau * 1.2);
    if (d.pupilLobeAmp > 0.01 && (c.pupilLobeAmp < 0.015 || d.pupilLobes === c.pupilLobes)) {
      c.pupilLobes = d.pupilLobes;
    }
    c.pupilSkew = expApproach(c.pupilSkew, d.pupilSkew, dt, tau);
    c.pupilRuffJitter = expApproach(c.pupilRuffJitter, d.pupilRuffJitter, dt, fast);
    c.irisTwist = expApproach(c.irisTwist, d.irisTwist, dt, tau * 1.2);
    c.irisPulseAmp = expApproach(c.irisPulseAmp, d.irisPulseAmp, dt, tau);
    c.irisPulseFreq = expApproach(c.irisPulseFreq, d.irisPulseFreq, dt, tau);
    c.irisCaustic = expApproach(c.irisCaustic, d.irisCaustic, dt, slow);
    c.flushAmp = expApproach(c.flushAmp, d.flushAmp, dt, slow);
    c.tapetumAmp = expApproach(c.tapetumAmp, d.tapetumAmp, dt, slow);
    c.veinFlush = expApproach(c.veinFlush, d.veinFlush, dt, slow * 1.4);
    c.moisture = expApproach(c.moisture, d.moisture, dt, slow * 1.6);
    c.membraneRest = expApproach(c.membraneRest, d.membraneRest, dt, tau);
    c.membraneRate = expApproach(c.membraneRate, d.membraneRate, dt, slow);
    c.tremor = expApproach(c.tremor, d.tremor, dt, fast);
    c.saccadeSpeed = expApproach(c.saccadeSpeed, d.saccadeSpeed, dt, tau);
    c.blinkSlow = expApproach(c.blinkSlow, d.blinkSlow, dt, tau);
    c.restlessness = expApproach(c.restlessness, d.restlessness, dt, slow);
    c.gazeBiasY = expApproach(c.gazeBiasY, d.gazeBiasY, dt, slow);
    c.gazeJitter = expApproach(c.gazeJitter, d.gazeJitter, dt, tau);
    c.ciliaFlare = expApproach(c.ciliaFlare, d.ciliaFlare, dt, fast);
    c.blinkInterval = d.blinkInterval;
    c.exitTau = meta.exitTau;

    const fc = c.flushColor as MutableRGB;
    fc[0] = expApproach(fc[0], d.flushColor[0], dt, slow);
    fc[1] = expApproach(fc[1], d.flushColor[1], dt, slow);
    fc[2] = expApproach(fc[2], d.flushColor[2], dt, slow);

    const tc = c.tapetumColor as MutableRGB;
    tc[0] = expApproach(tc[0], d.tapetumColor[0], dt, slow);
    tc[1] = expApproach(tc[1], d.tapetumColor[1], dt, slow);
    tc[2] = expApproach(tc[2], d.tapetumColor[2], dt, slow);

    return { decayedToNeutral };
  }
}

export function describePupilShape(p: EmotionProfile): string {
  if (p.pupilWave > 0.42 && p.pupilAspect > 1.2) return 'W-щель';
  if (p.pupilAspect < 0.42) return p.pupilPinch > 0.65 ? 'верт. кинжал' : 'верт. щель';
  if (p.pupilAspect > 1.28) return 'гориз. овал';
  if (Math.abs(p.pupilSkew) > 0.2) return 'косой клин';
  if (p.pupilLobeAmp > 0.05 && p.pupilLobes >= 5) return `${p.pupilLobes}-лепестк.`;
  if (p.pupilPinch > 0.25) return 'ромб';
  if (p.pupilWave > 0.2) return 'мягкий W';
  return p.pupilAspect < 0.96 ? 'овоид' : 'округлая';
}
