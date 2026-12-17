import { clamp, expApproach, lerp } from './math';
import type {
  AnatomyId,
  EmotionId,
  EmotionMeta,
  EmotionProfile,
  EyeConfig,
  EyePose,
  MutableRGB,
  PupilShapeMode,
} from './types';

export const EMOTIONS: Record<EmotionId, EmotionMeta> = {
  neutral: {
    id: 'neutral',
    label: 'Нейтрально',
    en: 'Neutral',
    cue: 'Спокойное живое присутствие и естественное дыхание',
    accent: '#c4b8a3',
    profile: {
      apertureOpen: 1.0,
      apertureWide: 1.0,
      apertureSkew: 0.0,
      browSlant: 0.0,
      lowerLift: 0.04,
      hoodTension: 0.22,
      pupilSize: 0.38,
      humanPupilSize: 0.37,
      pupilAspect: 0.94,
      pupilWave: 0.05,
      pupilPinch: 0.06,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.12,
      irisTwist: 0.06,
      irisPulseAmp: 0.05,
      irisPulseFreq: 1.1,
      irisCaustic: 0.72,
      flushColor: [148, 138, 128],
      flushAmp: 0.0,
      scleraFlush: 0.0,
      warmGlow: 0.0,
      tapetumColor: [92, 132, 118],
      tapetumAmp: 0.26,
      veinFlush: 0.14,
      moisture: 0.82,
      tearRate: 0.0,
      tremor: 0.015,
      saccadeSpeed: 1.0,
      blinkInterval: [2.8, 7.0],
      blinkSlow: 1.0,
      restlessness: 0.9,
      gazeBiasY: 0.0,
      gazeBiasX: 0.0,
      gazeJitter: 0.05,
      ciliaFlare: 0.25,
      freezeOnEnter: 0,
      enterTau: 0.5,
      exitTau: 0.5,
    },
  },
  shock: {
    id: 'shock',
    label: 'Шок',
    en: 'Shock',
    cue: 'Резкое раскрытие век, широкий зрачок и короткое замирание',
    accent: '#e6eef7',
    profile: {
      apertureOpen: 1.32,
      apertureWide: 1.07,
      apertureSkew: 0.0,
      browSlant: 0.12,
      lowerLift: -0.08,
      hoodTension: 1.12,
      pupilSize: 0.67,
      humanPupilSize: 0.64,
      pupilAspect: 1.0,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.28,
      irisTwist: -0.24,
      irisPulseAmp: 0.36,
      irisPulseFreq: 8.2,
      irisCaustic: 1.08,
      flushColor: [215, 228, 248],
      flushAmp: 0.28,
      scleraFlush: 0.12,
      warmGlow: 0.0,
      tapetumColor: [185, 212, 232],
      tapetumAmp: 0.52,
      veinFlush: 0.38,
      moisture: 0.98,
      tearRate: 0.0,
      tremor: 0.44,
      saccadeSpeed: 2.3,
      blinkInterval: [7.5, 16.0],
      blinkSlow: 0.58,
      restlessness: 0.25,
      gazeBiasY: -0.02,
      gazeBiasX: 0.0,
      gazeJitter: 0.12,
      ciliaFlare: 1.25,
      freezeOnEnter: 0.8,
      enterTau: 0.08,
      exitTau: 0.62,
    },
  },
  love: {
    id: 'love',
    label: 'Привязанность',
    en: 'Affection',
    cue: 'Большой мягкий зрачок, чистая склера, тёплые блики и плавный взгляд',
    accent: '#f0b88a',
    profile: {
      apertureOpen: 0.98,
      apertureWide: 1.03,
      apertureSkew: 0.0,
      browSlant: 0.14,
      lowerLift: 0.3, // gentle warm smiling lift of the lower lid
      hoodTension: 0.06,
      pupilSize: 0.6,
      humanPupilSize: 0.59,
      pupilAspect: 1.02,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.03,
      irisTwist: 0.03,
      irisPulseAmp: 0.1,
      irisPulseFreq: 0.8,
      irisCaustic: 1.52,
      // Warm champagne-gold light accent — never inflamed red!
      flushColor: [255, 214, 168],
      flushAmp: 0.22,
      scleraFlush: 0.0,
      warmGlow: 0.95,
      tapetumColor: [244, 198, 148],
      tapetumAmp: 0.42,
      veinFlush: 0.03, // crystal-clear, healthy, luminous sclera
      moisture: 1.18,
      tearRate: 0.0,
      tremor: 0.0,
      saccadeSpeed: 0.44,
      blinkInterval: [3.2, 7.6],
      blinkSlow: 1.9,
      restlessness: 0.34,
      gazeBiasY: -0.01,
      gazeBiasX: 0.0,
      gazeJitter: 0.015,
      ciliaFlare: 0.08,
      freezeOnEnter: 0,
      enterTau: 0.68,
      exitTau: 0.88,
    },
  },
  rage: {
    id: 'rage',
    label: 'Ярость',
    en: 'Rage',
    cue: 'Узкий зрачок, выраженные капилляры, багровый оттенок и дрожь',
    accent: '#e05344',
    profile: {
      apertureOpen: 0.84,
      apertureWide: 1.1,
      apertureSkew: -0.14,
      browSlant: -0.62,
      lowerLift: 0.44,
      hoodTension: 1.3,
      pupilSize: 0.33,
      humanPupilSize: 0.16, // razor-tight piercing constricted human pupil
      pupilAspect: 0.19, // razor vertical slit on Entity
      pupilWave: 0.0,
      pupilPinch: 0.92,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0.03,
      pupilRuffJitter: 0.48,
      irisTwist: 0.46,
      irisPulseAmp: 0.52,
      irisPulseFreq: 10.5,
      irisCaustic: 1.18,
      flushColor: [228, 52, 40],
      flushAmp: 0.56,
      scleraFlush: 0.88,
      warmGlow: 0.0,
      tapetumColor: [236, 92, 48],
      tapetumAmp: 0.65,
      veinFlush: 1.18,
      moisture: 0.68,
      tearRate: 0.0,
      tremor: 0.82,
      saccadeSpeed: 2.25,
      blinkInterval: [5.5, 13.0],
      blinkSlow: 0.55,
      restlessness: 0.48,
      gazeBiasY: -0.04,
      gazeBiasX: 0.0,
      gazeJitter: 0.24,
      ciliaFlare: 1.2,
      freezeOnEnter: 0.14,
      enterTau: 0.14,
      exitTau: 0.72,
    },
  },
  fear: {
    id: 'fear',
    label: 'Страх',
    en: 'Fear',
    cue: 'Широко открытый глаз, чёткий расширенный зрачок, быстрый взгляд и лёгкая дрожь',
    accent: '#8cb8d4',
    profile: {
      apertureOpen: 1.26,
      apertureWide: 0.98,
      apertureSkew: 0.0,
      browSlant: 0.36, // tense lifted inner upper lid
      lowerLift: -0.06, // exposed tense sclera
      hoodTension: 0.86,
      pupilSize: 0.64,
      humanPupilSize: 0.63,
      // Clean, naturally dilated round pupil — zero wobbly blotch distortion
      pupilAspect: 0.99,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0.0,
      pupilSkew: 0.0,
      pupilRuffJitter: 0.04,
      irisTwist: -0.08,
      irisPulseAmp: 0.18,
      irisPulseFreq: 6.4,
      irisCaustic: 0.58,
      flushColor: [132, 178, 214],
      flushAmp: 0.18,
      scleraFlush: 0.08,
      warmGlow: 0.0,
      tapetumColor: [124, 178, 212],
      tapetumAmp: 0.3,
      veinFlush: 0.28,
      moisture: 0.96,
      tearRate: 0.0,
      tremor: 0.28, // delicate, realistic nervous tremor
      saccadeSpeed: 2.2,
      blinkInterval: [1.5, 4.0],
      blinkSlow: 0.72,
      restlessness: 3.3, // rapid darting glances
      gazeBiasY: -0.03,
      gazeBiasX: 0.0,
      gazeJitter: 0.34,
      ciliaFlare: 0.92,
      freezeOnEnter: 0.16,
      enterTau: 0.16,
      exitTau: 0.78,
    },
  },
  focus: {
    id: 'focus',
    label: 'Концентрация',
    en: 'Focus',
    cue: 'Собранный узкий зрачок, спокойная неподвижность и редкое моргание',
    accent: '#d8c592',
    profile: {
      apertureOpen: 0.88,
      apertureWide: 1.05,
      apertureSkew: 0.0,
      browSlant: -0.18,
      lowerLift: 0.24,
      hoodTension: 0.64,
      pupilSize: 0.22,
      humanPupilSize: 0.23,
      pupilAspect: 0.92,
      pupilWave: 0.0,
      pupilPinch: 0.32,
      pupilLobes: 4,
      pupilLobeAmp: 0.03,
      pupilSkew: 0,
      pupilRuffJitter: 0.03,
      irisTwist: 0.0,
      irisPulseAmp: 0.03,
      irisPulseFreq: 1.8,
      irisCaustic: 0.84,
      flushColor: [212, 198, 152],
      flushAmp: 0.1,
      scleraFlush: 0.0,
      warmGlow: 0.0,
      tapetumColor: [152, 172, 182],
      tapetumAmp: 0.34,
      veinFlush: 0.12,
      moisture: 0.76,
      tearRate: 0.0,
      tremor: 0.0,
      saccadeSpeed: 1.65,
      blinkInterval: [6.0, 14.0],
      blinkSlow: 0.8,
      restlessness: 0.2,
      gazeBiasY: 0.0,
      gazeBiasX: 0.0,
      gazeJitter: 0.0,
      ciliaFlare: 0.42,
      freezeOnEnter: 0.08,
      enterTau: 0.26,
      exitTau: 0.5,
    },
  },
  disgust: {
    id: 'disgust',
    label: 'Отвращение',
    en: 'Disgust',
    cue: 'Асимметричный прищур, приподнятое нижнее веко и отвод взгляда',
    accent: '#9eb368',
    profile: {
      apertureOpen: 0.68,
      apertureWide: 1.06,
      apertureSkew: 0.66,
      browSlant: -0.28,
      lowerLift: 0.62,
      hoodTension: 0.9,
      pupilSize: 0.28,
      humanPupilSize: 0.27,
      pupilAspect: 0.56,
      pupilWave: 0.44,
      pupilPinch: 0.42,
      pupilLobes: 3,
      pupilLobeAmp: 0.09,
      pupilSkew: 0.38,
      pupilRuffJitter: 0.42,
      irisTwist: -0.48,
      irisPulseAmp: 0.22,
      irisPulseFreq: 3.0,
      irisCaustic: 0.46,
      flushColor: [148, 178, 76],
      flushAmp: 0.28,
      scleraFlush: 0.16,
      warmGlow: 0.0,
      tapetumColor: [142, 168, 78],
      tapetumAmp: 0.24,
      veinFlush: 0.32,
      moisture: 0.72,
      tearRate: 0.0,
      tremor: 0.14,
      saccadeSpeed: 0.88,
      blinkInterval: [2.2, 5.4],
      blinkSlow: 1.22,
      restlessness: 0.7,
      gazeBiasY: 0.08,
      gazeBiasX: -0.14,
      gazeJitter: 0.1,
      ciliaFlare: 0.74,
      freezeOnEnter: 0,
      enterTau: 0.28,
      exitTau: 0.62,
    },
  },
  sadness: {
    id: 'sadness',
    label: 'Грусть',
    en: 'Sadness',
    cue: 'Опущенный тихий взгляд, слеза на нижнем веке и плавно стекающая капля',
    accent: '#7ea2cc',
    profile: {
      apertureOpen: 0.8,
      apertureWide: 0.96,
      apertureSkew: -0.16,
      browSlant: 0.78, // poignant inner lift & drooping outer corner
      lowerLift: 0.16,
      hoodTension: 0.1,
      pupilSize: 0.47,
      humanPupilSize: 0.46,
      pupilAspect: 0.94,
      pupilWave: 0.04,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.05,
      irisTwist: -0.06,
      irisPulseAmp: 0.04,
      irisPulseFreq: 0.48,
      irisCaustic: 0.92, // glistening watery luminance
      flushColor: [120, 158, 208],
      flushAmp: 0.22,
      scleraFlush: 0.06,
      warmGlow: 0.0,
      tapetumColor: [108, 148, 198],
      tapetumAmp: 0.24,
      veinFlush: 0.24, // soft delicate moistness, not bloodshot
      moisture: 1.44,
      tearRate: 1.0,
      tremor: 0.015, // calm, quiet melancholy
      saccadeSpeed: 0.3,
      blinkInterval: [3.2, 7.6],
      blinkSlow: 2.3,
      restlessness: 0.22,
      gazeBiasY: 0.25, // distinctly downcast gaze
      gazeBiasX: -0.09,
      gazeJitter: 0.02,
      ciliaFlare: 0.04,
      freezeOnEnter: 0,
      enterTau: 0.85,
      exitTau: 0.95,
    },
  },
  sleepy: {
    id: 'sleepy',
    label: 'Сонливость',
    en: 'Sleepy',
    cue: 'Тяжёлые полуприкрытые веки, долгие моргания и вязкий взгляд',
    accent: '#9c92ad',
    profile: {
      apertureOpen: 0.48,
      apertureWide: 0.99,
      apertureSkew: -0.06,
      browSlant: 0.16,
      lowerLift: 0.24,
      hoodTension: 0.05,
      pupilSize: 0.44,
      humanPupilSize: 0.43,
      pupilAspect: 1.0,
      pupilWave: 0.02,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.06,
      irisTwist: -0.04,
      irisPulseAmp: 0.03,
      irisPulseFreq: 0.42,
      irisCaustic: 0.42,
      flushColor: [132, 122, 152],
      flushAmp: 0.16,
      scleraFlush: 0.05,
      warmGlow: 0.0,
      tapetumColor: [108, 102, 132],
      tapetumAmp: 0.18,
      veinFlush: 0.3,
      moisture: 0.94,
      tearRate: 0.0,
      tremor: 0.01,
      saccadeSpeed: 0.32,
      blinkInterval: [1.6, 4.2],
      blinkSlow: 2.75,
      restlessness: 0.28,
      gazeBiasY: 0.14,
      gazeBiasX: 0.0,
      gazeJitter: 0.05,
      ciliaFlare: 0.02,
      freezeOnEnter: 0,
      enterTau: 1.05,
      exitTau: 0.72,
    },
  },
  hunt: {
    id: 'hunt',
    label: 'Охота',
    en: 'Hunt',
    cue: 'Хищный захват цели, пронзительный зрачок и почти полное отсутствие моргания',
    accent: '#dfb94e',
    profile: {
      apertureOpen: 0.96,
      apertureWide: 1.09,
      apertureSkew: 0.0,
      browSlant: -0.44,
      lowerLift: 0.26,
      hoodTension: 1.06,
      pupilSize: 0.36,
      humanPupilSize: 0.2, // sharp, locked-on piercing pupil
      pupilAspect: 0.15, // ultra-thin vertical dagger on Entity
      pupilWave: 0.0,
      pupilPinch: 1.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.14,
      irisTwist: 0.2,
      irisPulseAmp: 0.16,
      irisPulseFreq: 4.4,
      irisCaustic: 1.32,
      flushColor: [228, 188, 68],
      flushAmp: 0.26,
      scleraFlush: 0.04,
      warmGlow: 0.0,
      tapetumColor: [188, 236, 112],
      tapetumAmp: 0.85,
      veinFlush: 0.24,
      moisture: 0.84,
      tearRate: 0.0,
      tremor: 0.06,
      saccadeSpeed: 2.5,
      blinkInterval: [11.0, 24.0],
      blinkSlow: 0.45,
      restlessness: 0.34,
      gazeBiasY: -0.02,
      gazeBiasX: 0.0,
      gazeJitter: 0.0,
      ciliaFlare: 1.1,
      freezeOnEnter: 0.15,
      enterTau: 0.16,
      exitTau: 0.68,
    },
  },
  dream: {
    id: 'dream',
    label: 'Сон · REM',
    en: 'Dream',
    cue: 'Сомкнутые веки и тихие быстрые движения глаза во время сновидений',
    accent: '#848bb0',
    profile: {
      apertureOpen: 0.0,
      apertureWide: 0.97,
      apertureSkew: 0.0,
      browSlant: 0.0,
      lowerLift: 0.16,
      hoodTension: 0.06,
      pupilSize: 0.48,
      humanPupilSize: 0.46,
      pupilAspect: 1.0,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.06,
      irisTwist: 0.0,
      irisPulseAmp: 0.08,
      irisPulseFreq: 0.6,
      irisCaustic: 0.4,
      flushColor: [118, 126, 178],
      flushAmp: 0.16,
      scleraFlush: 0.0,
      warmGlow: 0.0,
      tapetumColor: [118, 132, 188],
      tapetumAmp: 0.28,
      veinFlush: 0.1,
      moisture: 0.95,
      tearRate: 0.0,
      tremor: 0.015,
      saccadeSpeed: 1.6,
      blinkInterval: [12, 18],
      blinkSlow: 3.0,
      restlessness: 1.0,
      gazeBiasY: -0.14,
      gazeBiasX: 0.0,
      gazeJitter: 0.02,
      ciliaFlare: 0.05,
      freezeOnEnter: 0,
      enterTau: 0.85,
      exitTau: 0.42,
    },
  },
};

export const EMOTION_LIST = Object.values(EMOTIONS);

export function isValidEmotion(id: unknown): id is EmotionId {
  return typeof id === 'string' && id in EMOTIONS;
}

export function cloneProfile(p: EmotionProfile): EmotionProfile {
  return {
    ...p,
    flushColor: [p.flushColor[0], p.flushColor[1], p.flushColor[2]],
    tapetumColor: [p.tapetumColor[0], p.tapetumColor[1], p.tapetumColor[2]],
    blinkInterval: [p.blinkInterval[0], p.blinkInterval[1]],
  };
}

function blendRGB(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
  out: MutableRGB,
) {
  out[0] = lerp(a[0], b[0], t);
  out[1] = lerp(a[1], b[1], t);
  out[2] = lerp(a[2], b[2], t);
}

/** Builds a crisp deterministic pose for static thumbnail previews. */
export function buildStaticPose(config: EyeConfig, emotionOverride?: EmotionId): EyePose {
  const em = emotionOverride ?? config.emotion;
  const profile = cloneProfile(EMOTIONS[em].profile);
  const isHuman = config.anatomy !== 'entity';
  const basePupil = isHuman ? profile.humanPupilSize : profile.pupilSize;
  const isDream = em === 'dream';
  const isSad = em === 'sadness';
  const isDisgust = em === 'disgust';
  const isFear = em === 'fear';

  const tears = isSad
    ? [
        {
          id: 1,
          anchorT: isHuman ? 0.28 : 0.46,
          x: isHuman ? -0.54 : -0.08,
          dropY: 0.22,
          vy: 0.22,
          radius: 0.082,
          detached: true,
          cling: 1,
          phase: 0.6,
          alpha: 1,
          originX: isHuman ? -0.54 : -0.08,
          originY: isHuman ? 0.34 : 0.48,
          trailAlpha: 0.92,
        },
      ]
    : [];

  return {
    time: 1.4,
    yaw: isDisgust ? -0.26 : isFear ? 0.22 : isSad ? -0.08 : 0.0,
    pitch: isSad ? 0.16 : em === 'sleepy' ? 0.08 : -0.01,
    velYaw: 0,
    velPitch: 0,
    lid: isDream ? 0 : 1,
    profile,
    pupil: clamp(basePupil * config.pupilScale, 0.13, 0.74),
    moisture: profile.moisture,
    tearPool: isSad ? 0.88 : 0,
    tears,
    exposure: 0.76 + config.light * 0.4,
    flinch: 0,
    breath: 0,
    pulsePhase: 0.4,
    tremorX: 0,
    tremorY: 0,
    intensity: 1,
  };
}

/**
 * Manages smooth, asymmetric emotional transitions, intensity scaling,
 * transient stimulus pulses, brief shock freezes, and optional auto-return.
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
    const safeId = isValidEmotion(id) ? id : 'neutral';
    const changed = safeId !== this.target;
    this.target = safeId;
    if (intensity !== undefined) this.intensity = clamp(intensity, 0, 1);
    this.holdTimer = 0;
    const freeze = changed ? EMOTIONS[safeId].profile.freezeOnEnter * this.intensity : 0;
    if (freeze > 0) this.freezeRemaining = Math.max(this.freezeRemaining, freeze);
    return { changed, freeze };
  }

  setIntensity(v: number) {
    this.intensity = clamp(v, 0, 1);
    this.holdTimer = 0;
  }

  pulse(id: EmotionId, strength = 0.85, decayTau = 0.9) {
    if (!isValidEmotion(id)) return;
    this.pulseEmotion = id;
    this.pulseStrength = clamp(strength, 0, 1);
    this.pulseDecayTau = Math.max(0.15, decayTau);
    const freeze = EMOTIONS[id].profile.freezeOnEnter * this.pulseStrength;
    if (freeze > 0) this.freezeRemaining = Math.max(this.freezeRemaining, freeze);
  }

  update(
    dt: number,
    autoReturn: boolean,
    organicity: number,
    smoothness = 1.0,
    previewEmotion?: EmotionId | null,
  ): { decayedToNeutral: boolean } {
    let decayedToNeutral = false;
    if (this.freezeRemaining > 0) this.freezeRemaining = Math.max(0, this.freezeRemaining - dt);

    if (this.pulseStrength > 0.004) {
      this.pulseStrength = expApproach(this.pulseStrength, 0, dt, this.pulseDecayTau);
    } else {
      this.pulseStrength = 0;
      this.pulseEmotion = null;
    }

    const activeTarget = previewEmotion && isValidEmotion(previewEmotion) ? previewEmotion : this.target;

    if (!previewEmotion && autoReturn && this.target !== 'neutral' && this.target !== 'dream') {
      this.holdTimer += dt;
      if (this.holdTimer > 18) {
        this.intensity = expApproach(this.intensity, 0, dt, 10 + (1 - clamp(organicity, 0, 1)) * 8);
        if (this.intensity < 0.03) {
          this.target = 'neutral';
          this.intensity = 0.9;
          this.holdTimer = 0;
          decayedToNeutral = true;
        }
      }
    }

    const base = EMOTIONS.neutral.profile;
    const meta = EMOTIONS[activeTarget].profile;
    const w = activeTarget === 'neutral' ? 0 : this.intensity;
    const d = this.desired;

    const mix = (k: keyof EmotionProfile) => lerp(base[k] as number, meta[k] as number, w);
    d.apertureOpen = mix('apertureOpen');
    d.apertureWide = mix('apertureWide');
    d.apertureSkew = mix('apertureSkew');
    d.browSlant = mix('browSlant');
    d.lowerLift = mix('lowerLift');
    d.hoodTension = mix('hoodTension');
    d.pupilSize = mix('pupilSize');
    d.humanPupilSize = mix('humanPupilSize');
    d.pupilAspect = mix('pupilAspect');
    d.pupilWave = mix('pupilWave');
    d.pupilPinch = mix('pupilPinch');
    d.pupilLobeAmp = mix('pupilLobeAmp');
    d.pupilLobes = w > 0.08 && meta.pupilLobeAmp > 0 ? meta.pupilLobes : base.pupilLobes;
    d.pupilSkew = mix('pupilSkew');
    d.pupilRuffJitter = mix('pupilRuffJitter');
    d.irisTwist = mix('irisTwist');
    d.irisPulseAmp = mix('irisPulseAmp');
    d.irisPulseFreq = mix('irisPulseFreq');
    d.irisCaustic = mix('irisCaustic');
    d.flushAmp = mix('flushAmp');
    d.scleraFlush = mix('scleraFlush');
    d.warmGlow = mix('warmGlow');
    d.tapetumAmp = mix('tapetumAmp');
    d.veinFlush = mix('veinFlush');
    d.moisture = mix('moisture');
    d.tearRate = mix('tearRate');
    d.tremor = mix('tremor');
    d.saccadeSpeed = mix('saccadeSpeed');
    d.blinkSlow = mix('blinkSlow');
    d.restlessness = mix('restlessness');
    d.gazeBiasY = mix('gazeBiasY');
    d.gazeBiasX = mix('gazeBiasX');
    d.gazeJitter = mix('gazeJitter');
    d.ciliaFlare = mix('ciliaFlare');
    d.blinkInterval = [
      lerp(base.blinkInterval[0], meta.blinkInterval[0], w),
      lerp(base.blinkInterval[1], meta.blinkInterval[1], w),
    ];
    blendRGB(base.flushColor, meta.flushColor, w > 0.01 ? 1 : 0, d.flushColor as MutableRGB);
    blendRGB(base.tapetumColor, meta.tapetumColor, w, d.tapetumColor as MutableRGB);

    if (this.pulseEmotion && this.pulseStrength > 0.005) {
      const pp = EMOTIONS[this.pulseEmotion].profile;
      const pw = this.pulseStrength;
      d.apertureOpen = lerp(d.apertureOpen, pp.apertureOpen, pw);
      d.browSlant = lerp(d.browSlant, pp.browSlant, pw);
      d.hoodTension = lerp(d.hoodTension, pp.hoodTension, pw);
      d.pupilSize = lerp(d.pupilSize, pp.pupilSize, pw);
      d.humanPupilSize = lerp(d.humanPupilSize, pp.humanPupilSize, pw);
      d.pupilAspect = lerp(d.pupilAspect, pp.pupilAspect, pw);
      d.pupilPinch = lerp(d.pupilPinch, pp.pupilPinch, pw);
      d.pupilRuffJitter = lerp(d.pupilRuffJitter, pp.pupilRuffJitter, pw);
      d.tremor = Math.max(d.tremor, pp.tremor * pw);
      d.ciliaFlare = lerp(d.ciliaFlare, pp.ciliaFlare, pw);
      d.veinFlush = lerp(d.veinFlush, pp.veinFlush, pw * 0.7);
      d.scleraFlush = Math.max(d.scleraFlush, pp.scleraFlush * pw * 0.75);
      d.flushAmp = Math.max(d.flushAmp, pp.flushAmp * pw);
      blendRGB(d.flushColor, pp.flushColor, pw, d.flushColor as MutableRGB);
    }

    const sm = clamp(smoothness, 0.25, 2.5);
    const baseTau =
      this.pulseStrength > 0.25
        ? 0.09
        : previewEmotion
          ? Math.min(meta.enterTau, 0.24)
          : activeTarget === 'neutral'
            ? this.current.exitTau
            : meta.enterTau;
    const tau = baseTau * sm;
    const c = this.current;
    const fast = tau * 0.78;
    const slow = tau * 1.55;

    c.apertureOpen = expApproach(c.apertureOpen, d.apertureOpen, dt, fast);
    c.apertureWide = expApproach(c.apertureWide, d.apertureWide, dt, fast);
    c.apertureSkew = expApproach(c.apertureSkew, d.apertureSkew, dt, tau);
    c.browSlant = expApproach(c.browSlant, d.browSlant, dt, tau);
    c.lowerLift = expApproach(c.lowerLift, d.lowerLift, dt, fast);
    c.hoodTension = expApproach(c.hoodTension, d.hoodTension, dt, tau);
    c.pupilSize = expApproach(c.pupilSize, d.pupilSize, dt, fast);
    c.humanPupilSize = expApproach(c.humanPupilSize, d.humanPupilSize, dt, fast);
    c.pupilAspect = expApproach(c.pupilAspect, d.pupilAspect, dt, tau * 0.9);
    c.pupilWave = expApproach(c.pupilWave, d.pupilWave, dt, tau);
    c.pupilPinch = expApproach(c.pupilPinch, d.pupilPinch, dt, tau);
    c.pupilLobeAmp = expApproach(c.pupilLobeAmp, d.pupilLobeAmp, dt, tau);
    if (d.pupilLobeAmp > 0.01 && (c.pupilLobeAmp < 0.015 || d.pupilLobes === c.pupilLobes)) {
      c.pupilLobes = d.pupilLobes;
    }
    c.pupilSkew = expApproach(c.pupilSkew, d.pupilSkew, dt, tau);
    c.pupilRuffJitter = expApproach(c.pupilRuffJitter, d.pupilRuffJitter, dt, fast);
    c.irisTwist = expApproach(c.irisTwist, d.irisTwist, dt, tau * 1.15);
    c.irisPulseAmp = expApproach(c.irisPulseAmp, d.irisPulseAmp, dt, tau);
    c.irisPulseFreq = expApproach(c.irisPulseFreq, d.irisPulseFreq, dt, tau);
    c.irisCaustic = expApproach(c.irisCaustic, d.irisCaustic, dt, slow);
    c.flushAmp = expApproach(c.flushAmp, d.flushAmp, dt, slow);
    c.scleraFlush = expApproach(c.scleraFlush, d.scleraFlush, dt, slow);
    c.warmGlow = expApproach(c.warmGlow, d.warmGlow, dt, slow);
    c.tapetumAmp = expApproach(c.tapetumAmp, d.tapetumAmp, dt, slow);
    c.veinFlush = expApproach(c.veinFlush, d.veinFlush, dt, slow * 1.3);
    c.moisture = expApproach(c.moisture, d.moisture, dt, slow * 1.35);
    c.tearRate = expApproach(c.tearRate, d.tearRate, dt, tau * 0.9);
    c.tremor = expApproach(c.tremor, d.tremor, dt, fast);
    c.saccadeSpeed = expApproach(c.saccadeSpeed, d.saccadeSpeed, dt, tau);
    c.blinkSlow = expApproach(c.blinkSlow, d.blinkSlow, dt, tau);
    c.restlessness = expApproach(c.restlessness, d.restlessness, dt, slow);
    c.gazeBiasY = expApproach(c.gazeBiasY, d.gazeBiasY, dt, slow);
    c.gazeBiasX = expApproach(c.gazeBiasX, d.gazeBiasX, dt, slow);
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

export function describePupilShape(
  p: EmotionProfile,
  anatomy: AnatomyId = 'entity',
  shapeMode: PupilShapeMode = 'auto',
): string {
  if (shapeMode === 'w-bar') return 'W-щель';
  if (shapeMode === 'slit') return 'верт. щель';
  if (shapeMode === 'diamond') return 'ромб';
  if (shapeMode === 'ovoid') return 'овоид';
  if (shapeMode === 'round') return 'круглый';
  if (anatomy !== 'entity') {
    if (shapeMode === 'expressive' && p.pupilAspect < 0.42) return 'суженный овал';
    return 'круглый';
  }
  if (p.pupilWave > 0.42 && p.pupilAspect > 1.2) return 'W-щель';
  if (p.pupilAspect < 0.42) return p.pupilPinch > 0.65 ? 'верт. кинжал' : 'верт. щель';
  if (Math.abs(p.pupilSkew) > 0.2) return 'косой клин';
  if (p.pupilPinch > 0.25) return 'ромб';
  return p.pupilAspect < 0.96 ? 'овоид' : 'круглый';
}
