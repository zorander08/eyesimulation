import { clamp, expApproach, lerp } from './math';
import type { EmotionId, EmotionMeta, EmotionProfile, MutableRGB } from './types';

export const EMOTIONS: Record<EmotionId, EmotionMeta> = {
  neutral: {
    id: 'neutral',
    label: 'Нейтрально',
    en: 'neutral',
    cue: 'спокойное присутствие · естественный ритм',
    accent: '#b7aa94',
    profile: {
      apertureOpen: 1.0,
      apertureWide: 1.0,
      apertureSkew: 0.0,
      lowerLift: 0.06,
      hoodTension: 0.24,
      browLift: 0.0,
      browInnerTilt: 0.0,
      pupilSize: 0.38,
      pupilAspect: 0.94,
      pupilWave: 0.04,
      pupilPinch: 0.06,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.12,
      irisTwist: 0.06,
      irisPulseAmp: 0.06,
      irisPulseFreq: 1.1,
      irisCaustic: 0.72,
      flushColor: [158, 152, 146],
      flushAmp: 0.0,
      scleraFlush: 0.0,
      tapetumColor: [92, 132, 118],
      tapetumAmp: 0.26,
      sparkle: 0.0,
      veinFlush: 0.14,
      moisture: 0.82,
      tearAmount: 0.0,
      tremor: 0.015,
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
    label: 'Шок',
    en: 'shock',
    cue: 'резкое расширение · замирание · белёсый всплеск',
    accent: '#e6eef5',
    profile: {
      apertureOpen: 1.32,
      apertureWide: 1.08,
      apertureSkew: 0.0,
      lowerLift: 0.0,
      hoodTension: 1.15,
      browLift: 0.92,
      browInnerTilt: 0.25,
      pupilSize: 0.67,
      pupilAspect: 1.0,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.36,
      irisTwist: -0.24,
      irisPulseAmp: 0.42,
      irisPulseFreq: 8.5,
      irisCaustic: 1.05,
      flushColor: [215, 228, 245],
      flushAmp: 0.34,
      scleraFlush: 0.08,
      tapetumColor: [185, 212, 232],
      tapetumAmp: 0.58,
      sparkle: 0.15,
      veinFlush: 0.42,
      moisture: 0.98,
      tearAmount: 0.0,
      tremor: 0.46,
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
    label: 'Нежность',
    en: 'affection',
    cue: 'широкий зрачок · тёплые блики · чистая склера',
    accent: '#f0b89e',
    profile: {
      apertureOpen: 0.92,
      apertureWide: 1.04,
      apertureSkew: -0.04,
      lowerLift: 0.42,
      hoodTension: 0.06,
      browLift: 0.14,
      browInnerTilt: 0.22,
      pupilSize: 0.63,
      pupilAspect: 1.0,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.04,
      irisTwist: 0.04,
      irisPulseAmp: 0.12,
      irisPulseFreq: 0.75,
      irisCaustic: 1.56,
      flushColor: [252, 208, 174], // warm golden-peach glow (NO harsh inflamed red!)
      flushAmp: 0.26,
      scleraFlush: 0.0,            // keep sclera crisp, clean and luminous
      tapetumColor: [248, 204, 158],
      tapetumAmp: 0.36,
      sparkle: 0.92,               // warm luminous catchlight accent
      veinFlush: 0.03,             // suppress capillaries so eye never looks irritated
      moisture: 1.16,
      tearAmount: 0.0,
      tremor: 0.005,
      saccadeSpeed: 0.42,
      blinkInterval: [3.2, 7.6],
      blinkSlow: 1.9,
      restlessness: 0.36,
      gazeBiasY: 0.0,
      gazeJitter: 0.015,
      ciliaFlare: 0.08,
      freezeOnEnter: 0,
      enterTau: 0.72,
      exitTau: 0.95,
    },
  },
  rage: {
    id: 'rage',
    label: 'Ярость',
    en: 'rage',
    cue: 'узкий зрачок · капилляры · багровый прилив и дрожь',
    accent: '#d95342',
    profile: {
      apertureOpen: 0.84,
      apertureWide: 1.12,
      apertureSkew: -0.18,
      lowerLift: 0.44,
      hoodTension: 1.3,
      browLift: -0.68,
      browInnerTilt: -0.95,
      pupilSize: 0.28,
      pupilAspect: 0.2,
      pupilWave: 0.0,
      pupilPinch: 0.92,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0.04,
      pupilRuffJitter: 0.45,
      irisTwist: 0.46,
      irisPulseAmp: 0.55,
      irisPulseFreq: 10.5,
      irisCaustic: 1.15,
      flushColor: [228, 56, 42],
      flushAmp: 0.56,
      scleraFlush: 0.42,
      tapetumColor: [236, 92, 48],
      tapetumAmp: 0.62,
      sparkle: 0.0,
      veinFlush: 1.18,
      moisture: 0.66,
      tearAmount: 0.0,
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
    label: 'Страх',
    en: 'fear',
    cue: 'расширенный ровный зрачок · метание взгляда · дрожь',
    accent: '#8cb3c9',
    profile: {
      apertureOpen: 1.34,
      apertureWide: 0.98,
      apertureSkew: 0.06,
      lowerLift: 0.0,
      hoodTension: 0.76,
      browLift: 0.56,
      browInnerTilt: 0.78,
      pupilSize: 0.55,       // naturally dilated round pupil — NO shapeless blotch!
      pupilAspect: 0.99,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0.0,
      pupilSkew: 0.0,
      pupilRuffJitter: 0.12, // clean crisp margin
      irisTwist: -0.14,
      irisPulseAmp: 0.24,
      irisPulseFreq: 7.2,
      irisCaustic: 0.56,
      flushColor: [132, 182, 214],
      flushAmp: 0.22,
      scleraFlush: 0.05,
      tapetumColor: [134, 184, 218],
      tapetumAmp: 0.34,
      sparkle: 0.08,
      veinFlush: 0.28,
      moisture: 0.96,
      tearAmount: 0.0,
      tremor: 0.48,          // crisp light tremor
      saccadeSpeed: 2.15,    // rapid darting glances
      blinkInterval: [1.4, 3.8],
      blinkSlow: 0.72,
      restlessness: 2.85,
      gazeBiasY: -0.01,
      gazeJitter: 0.84,
      ciliaFlare: 0.92,
      freezeOnEnter: 0.16,
      enterTau: 0.16,
      exitTau: 0.82,
    },
  },
  focus: {
    id: 'focus',
    label: 'Фокус',
    en: 'focus',
    cue: 'собранный зрачок · стальная неподвижность',
    accent: '#d4c392',
    profile: {
      apertureOpen: 0.88,
      apertureWide: 1.06,
      apertureSkew: 0.0,
      lowerLift: 0.24,
      hoodTension: 0.68,
      browLift: -0.26,
      browInnerTilt: -0.32,
      pupilSize: 0.24,
      pupilAspect: 0.92,
      pupilWave: 0.0,
      pupilPinch: 0.34,
      pupilLobes: 4,
      pupilLobeAmp: 0.04,
      pupilSkew: 0,
      pupilRuffJitter: 0.04,
      irisTwist: 0.0,
      irisPulseAmp: 0.03,
      irisPulseFreq: 1.8,
      irisCaustic: 0.82,
      flushColor: [212, 198, 152],
      flushAmp: 0.14,
      scleraFlush: 0.0,
      tapetumColor: [152, 172, 182],
      tapetumAmp: 0.36,
      sparkle: 0.05,
      veinFlush: 0.1,
      moisture: 0.76,
      tearAmount: 0.0,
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
    label: 'Отвращение',
    en: 'disgust',
    cue: 'асимметричный прищур · отвод взгляда в сторону',
    accent: '#98ad63',
    profile: {
      apertureOpen: 0.66,
      apertureWide: 1.08,
      apertureSkew: 0.62,
      lowerLift: 0.58,
      hoodTension: 0.92,
      browLift: -0.45,
      browInnerTilt: -0.58,
      pupilSize: 0.28,
      pupilAspect: 0.58,
      pupilWave: 0.46,
      pupilPinch: 0.42,
      pupilLobes: 3,
      pupilLobeAmp: 0.1,
      pupilSkew: 0.36,
      pupilRuffJitter: 0.52,
      irisTwist: -0.52,
      irisPulseAmp: 0.26,
      irisPulseFreq: 3.1,
      irisCaustic: 0.42,
      flushColor: [148, 178, 76],
      flushAmp: 0.3,
      scleraFlush: 0.1,
      tapetumColor: [142, 168, 78],
      tapetumAmp: 0.24,
      sparkle: 0.0,
      veinFlush: 0.36,
      moisture: 0.7,
      tearAmount: 0.0,
      tremor: 0.16,
      saccadeSpeed: 0.88,
      blinkInterval: [2.2, 5.4],
      blinkSlow: 1.25,
      restlessness: 0.72,
      gazeBiasY: 0.1,
      gazeJitter: 0.14,
      ciliaFlare: 0.72,
      freezeOnEnter: 0,
      enterTau: 0.28,
      exitTau: 0.65,
    },
  },
  sadness: {
    id: 'sadness',
    label: 'Грусть',
    en: 'sadness',
    cue: 'накопление и падение слезы · опущенный тихий взгляд',
    accent: '#7698c4',
    profile: {
      apertureOpen: 0.76,
      apertureWide: 0.95,
      apertureSkew: -0.34,
      lowerLift: 0.14,
      hoodTension: 0.12,
      browLift: -0.02,
      browInnerTilt: 0.92, // iconic sorrowful upturned inner brow
      pupilSize: 0.48,
      pupilAspect: 0.94,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0.0,
      pupilRuffJitter: 0.08,
      irisTwist: -0.08,
      irisPulseAmp: 0.04,
      irisPulseFreq: 0.45,
      irisCaustic: 0.56,
      flushColor: [116, 152, 202],
      flushAmp: 0.24,
      scleraFlush: 0.04,
      tapetumColor: [112, 148, 198],
      tapetumAmp: 0.24,
      sparkle: 0.38,       // glistening misty tear shimmer
      veinFlush: 0.18,
      moisture: 1.44,      // heavy brimming tear meniscus
      tearAmount: 1.0,     // active tear pooling & falling droplets
      tremor: 0.025,
      saccadeSpeed: 0.28,  // calm, slow, subdued movement
      blinkInterval: [3.2, 7.8],
      blinkSlow: 2.25,
      restlessness: 0.22,
      gazeBiasY: 0.28,     // noticeably downcast sorrowful gaze
      gazeJitter: 0.02,
      ciliaFlare: 0.04,
      freezeOnEnter: 0,
      enterTau: 0.95,
      exitTau: 1.05,
    },
  },
  sleepy: {
    id: 'sleepy',
    label: 'Сонливость',
    en: 'sleepy',
    cue: 'тяжёлое верхнее веко · долгие вязкие моргания',
    accent: '#91889c',
    profile: {
      apertureOpen: 0.46,
      apertureWide: 1.0,
      apertureSkew: -0.06,
      lowerLift: 0.24,
      hoodTension: 0.05,
      browLift: -0.18,
      browInnerTilt: 0.08,
      pupilSize: 0.44,
      pupilAspect: 1.0,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.06,
      irisTwist: -0.04,
      irisPulseAmp: 0.04,
      irisPulseFreq: 0.42,
      irisCaustic: 0.36,
      flushColor: [132, 122, 148],
      flushAmp: 0.2,
      scleraFlush: 0.04,
      tapetumColor: [108, 102, 132],
      tapetumAmp: 0.18,
      sparkle: 0.0,
      veinFlush: 0.32,
      moisture: 0.98,
      tearAmount: 0.0,
      tremor: 0.01,
      saccadeSpeed: 0.32,
      blinkInterval: [1.5, 4.0],
      blinkSlow: 2.75,
      restlessness: 0.28,
      gazeBiasY: 0.14,
      gazeJitter: 0.07,
      ciliaFlare: 0.02,
      freezeOnEnter: 0,
      enterTau: 1.1,
      exitTau: 0.75,
    },
  },
  hunt: {
    id: 'hunt',
    label: 'Охота',
    en: 'hunt',
    cue: 'хищный взгляд · без моргания · мгновенная фиксация',
    accent: '#d9b54a',
    profile: {
      apertureOpen: 1.1,
      apertureWide: 1.1,
      apertureSkew: 0.0,
      lowerLift: 0.16,
      hoodTension: 1.08,
      browLift: -0.44,
      browInnerTilt: -0.62,
      pupilSize: 0.32,
      pupilAspect: 0.15,
      pupilWave: 0.0,
      pupilPinch: 1.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.16,
      irisTwist: 0.22,
      irisPulseAmp: 0.22,
      irisPulseFreq: 4.8,
      irisCaustic: 1.28,
      flushColor: [218, 178, 68],
      flushAmp: 0.28,
      scleraFlush: 0.04,
      tapetumColor: [228, 194, 82],
      tapetumAmp: 0.72,
      sparkle: 0.18,
      veinFlush: 0.3,
      moisture: 0.86,
      tearAmount: 0.0,
      tremor: 0.06,
      saccadeSpeed: 2.45,
      blinkInterval: [10.0, 22.0],
      blinkSlow: 0.52,
      restlessness: 0.32,
      gazeBiasY: -0.04,
      gazeJitter: 0.02,
      ciliaFlare: 1.1,
      freezeOnEnter: 0.15,
      enterTau: 0.16,
      exitTau: 0.7,
    },
  },
  dream: {
    id: 'dream',
    label: 'Сон · REM',
    en: 'dream',
    cue: 'сомкнутые веки · под кожей движутся сновидения',
    accent: '#7d82a3',
    profile: {
      apertureOpen: 0.0,
      apertureWide: 0.96,
      apertureSkew: 0.0,
      lowerLift: 0.2,
      hoodTension: 0.08,
      browLift: -0.1,
      browInnerTilt: 0.04,
      pupilSize: 0.5,
      pupilAspect: 1.0,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.08,
      irisTwist: 0.0,
      irisPulseAmp: 0.1,
      irisPulseFreq: 0.6,
      irisCaustic: 0.4,
      flushColor: [118, 126, 178],
      flushAmp: 0.18,
      scleraFlush: 0.0,
      tapetumColor: [118, 132, 188],
      tapetumAmp: 0.3,
      sparkle: 0.0,
      veinFlush: 0.1,
      moisture: 0.95,
      tearAmount: 0.0,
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
 * transient stimulus pulses, brief shock freezes, and optional decay to neutral.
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
    const safeId: EmotionId = EMOTIONS[id] ? id : 'neutral';
    const changed = safeId !== this.target;
    this.target = safeId;
    if (intensity !== undefined) this.intensity = clamp(intensity, 0, 1);
    this.holdTimer = 0;
    const freeze = changed ? EMOTIONS[safeId].profile.freezeOnEnter * this.intensity : 0;
    if (freeze > 0) this.freezeRemaining = Math.max(this.freezeRemaining, freeze);
    return { changed, freeze };
  }

  /** Immediately snap current blended profile to target (used for thumbnail snapshots). */
  snapTo(id: EmotionId, intensity = 0.92) {
    this.setEmotion(id, intensity);
    const base = EMOTIONS.neutral.profile;
    const meta = EMOTIONS[this.target].profile;
    const w = this.target === 'neutral' ? 0 : this.intensity;
    this.computeDesired(base, meta, w);
    this.current = cloneProfile(this.desired);
  }

  setIntensity(v: number) {
    this.intensity = clamp(v, 0, 1);
    this.holdTimer = 0;
  }

  pulse(id: EmotionId, strength = 0.85, decayTau = 0.9) {
    if (!EMOTIONS[id]) return;
    this.pulseEmotion = id;
    this.pulseStrength = clamp(strength, 0, 1);
    this.pulseDecayTau = Math.max(0.15, decayTau);
    const freeze = EMOTIONS[id].profile.freezeOnEnter * this.pulseStrength;
    if (freeze > 0) this.freezeRemaining = Math.max(this.freezeRemaining, freeze);
  }

  private computeDesired(base: EmotionProfile, meta: EmotionProfile, w: number) {
    const d = this.desired;
    const mixField = (k: keyof EmotionProfile) => lerp(base[k] as number, meta[k] as number, w);
    d.apertureOpen = mixField('apertureOpen');
    d.apertureWide = mixField('apertureWide');
    d.apertureSkew = mixField('apertureSkew');
    d.lowerLift = mixField('lowerLift');
    d.hoodTension = mixField('hoodTension');
    d.browLift = mixField('browLift');
    d.browInnerTilt = mixField('browInnerTilt');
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
    d.scleraFlush = mixField('scleraFlush');
    d.tapetumAmp = mixField('tapetumAmp');
    d.sparkle = mixField('sparkle');
    d.veinFlush = mixField('veinFlush');
    d.moisture = mixField('moisture');
    d.tearAmount = mixField('tearAmount');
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
  }

  update(dt: number, autoReturn: boolean, organicity: number, smoothness = 1.0): { decayedToNeutral: boolean } {
    let decayedToNeutral = false;
    if (this.freezeRemaining > 0) this.freezeRemaining = Math.max(0, this.freezeRemaining - dt);

    if (this.pulseStrength > 0.004) {
      this.pulseStrength = expApproach(this.pulseStrength, 0, dt, this.pulseDecayTau);
    } else {
      this.pulseStrength = 0;
      this.pulseEmotion = null;
    }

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
    this.computeDesired(base, meta, w);
    const d = this.desired;

    if (this.pulseEmotion && this.pulseStrength > 0.005) {
      const pp = EMOTIONS[this.pulseEmotion].profile;
      const pw = this.pulseStrength;
      d.apertureOpen = lerp(d.apertureOpen, pp.apertureOpen, pw);
      d.hoodTension = lerp(d.hoodTension, pp.hoodTension, pw);
      d.browLift = lerp(d.browLift, pp.browLift, pw);
      d.browInnerTilt = lerp(d.browInnerTilt, pp.browInnerTilt, pw);
      d.pupilSize = lerp(d.pupilSize, pp.pupilSize, pw);
      d.pupilAspect = lerp(d.pupilAspect, pp.pupilAspect, pw);
      d.pupilPinch = lerp(d.pupilPinch, pp.pupilPinch, pw);
      d.pupilRuffJitter = lerp(d.pupilRuffJitter, pp.pupilRuffJitter, pw);
      d.tremor = Math.max(d.tremor, pp.tremor * pw);
      d.ciliaFlare = lerp(d.ciliaFlare, pp.ciliaFlare, pw);
      d.veinFlush = lerp(d.veinFlush, pp.veinFlush, pw * 0.7);
      d.scleraFlush = lerp(d.scleraFlush, pp.scleraFlush, pw * 0.7);
      d.flushAmp = Math.max(d.flushAmp, pp.flushAmp * pw);
      blendRGB(d.flushColor, pp.flushColor, pw, d.flushColor as MutableRGB);
    }

    const sm = clamp(smoothness, 0.25, 2.5);
    const baseTau = this.pulseStrength > 0.25 ? 0.09 : this.target === 'neutral' ? this.current.exitTau : meta.enterTau;
    const tau = baseTau * sm;
    const c = this.current;
    const fast = tau * 0.78;
    const slow = tau * 1.6;

    c.apertureOpen = expApproach(c.apertureOpen, d.apertureOpen, dt, fast);
    c.apertureWide = expApproach(c.apertureWide, d.apertureWide, dt, fast);
    c.apertureSkew = expApproach(c.apertureSkew, d.apertureSkew, dt, tau);
    c.lowerLift = expApproach(c.lowerLift, d.lowerLift, dt, fast);
    c.hoodTension = expApproach(c.hoodTension, d.hoodTension, dt, tau);
    c.browLift = expApproach(c.browLift, d.browLift, dt, fast);
    c.browInnerTilt = expApproach(c.browInnerTilt, d.browInnerTilt, dt, fast);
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
    c.scleraFlush = expApproach(c.scleraFlush, d.scleraFlush, dt, slow);
    c.tapetumAmp = expApproach(c.tapetumAmp, d.tapetumAmp, dt, slow);
    c.sparkle = expApproach(c.sparkle, d.sparkle, dt, slow);
    c.veinFlush = expApproach(c.veinFlush, d.veinFlush, dt, slow * 1.35);
    c.moisture = expApproach(c.moisture, d.moisture, dt, slow * 1.5);
    c.tearAmount = expApproach(c.tearAmount, d.tearAmount, dt, slow * 1.8);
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

export function describePupilShape(p: EmotionProfile, isHuman: boolean, override = 'auto'): string {
  if (override === 'round') return 'круглый';
  if (override === 'slit') return 'щель';
  if (override === 'diamond') return 'ромб';
  if (override === 'w-bar') return 'W-волна';
  if (isHuman) {
    if (p.pupilSize > 0.54) return 'расширенный';
    if (p.pupilSize < 0.28) return 'собранный';
    return 'круглый';
  }
  if (p.pupilWave > 0.35 && p.pupilAspect > 1.35) return 'W-волна';
  if (p.pupilAspect < 0.38 && p.pupilPinch > 0.5) return 'щель';
  if (p.pupilPinch > 0.28 && p.pupilLobes === 4) return 'ромб';
  if (Math.abs(p.pupilSkew) > 0.2) return 'косой';
  if (p.pupilSize > 0.54) return 'расширенный';
  if (p.pupilSize < 0.28) return 'точечный';
  return 'овал';
}
