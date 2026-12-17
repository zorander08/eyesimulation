import { clamp, expApproach, lerp } from './math';
import type { AnatomyProfileId, EmotionId, EmotionMeta, EmotionProfile, MutableRGB, PupilShapeMode } from './types';

export const EMOTIONS: Record<EmotionId, EmotionMeta> = {
  neutral: {
    id: 'neutral',
    label: 'Нейтрально',
    en: 'Neutral',
    cue: 'Спокойное присутствие · мягкое дыхание и живые микросаккады',
    accent: '#b7aa94',
    profile: {
      apertureOpen: 1.0,
      apertureWide: 1.0,
      apertureSkew: 0.0,
      lowerLift: 0.05,
      innerLift: 0.0,
      hoodTension: 0.25,
      pupilSize: 0.39,
      pupilAspect: 0.94,
      pupilWave: 0.06,
      pupilPinch: 0.08,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.14,
      irisTwist: 0.06,
      irisPulseAmp: 0.05,
      irisPulseFreq: 1.1,
      irisCaustic: 0.78,
      flushColor: [152, 144, 138],
      flushAmp: 0.0,
      tapetumColor: [92, 132, 118],
      tapetumAmp: 0.26,
      veinFlush: 0.12,
      moisture: 0.82,
      tearRate: 0.0,
      tremor: 0.02,
      saccadeSpeed: 1.0,
      blinkInterval: [3.0, 7.2],
      blinkSlow: 1.0,
      restlessness: 0.9,
      gazeBiasY: 0.0,
      gazeJitter: 0.05,
      ciliaFlare: 0.25,
      freezeOnEnter: 0,
      enterTau: 0.52,
      exitTau: 0.55,
    },
  },
  shock: {
    id: 'shock',
    label: 'Шок',
    en: 'Shock',
    cue: 'Резкое расширение зрачка · широко раскрытые веки · короткое замирание',
    accent: '#e6eef5',
    profile: {
      apertureOpen: 1.32,
      apertureWide: 1.07,
      apertureSkew: 0.0,
      lowerLift: 0.0,
      innerLift: 0.12,
      hoodTension: 1.12,
      pupilSize: 0.68,
      pupilAspect: 1.0,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.42,
      irisTwist: -0.24,
      irisPulseAmp: 0.36,
      irisPulseFreq: 8.2,
      irisCaustic: 1.05,
      flushColor: [218, 232, 248],
      flushAmp: 0.22,
      tapetumColor: [185, 212, 232],
      tapetumAmp: 0.52,
      veinFlush: 0.42,
      moisture: 0.98,
      tearRate: 0.0,
      tremor: 0.44,
      saccadeSpeed: 2.3,
      blinkInterval: [7.5, 16.0],
      blinkSlow: 0.58,
      restlessness: 0.25,
      gazeBiasY: -0.02,
      gazeJitter: 0.12,
      ciliaFlare: 1.25,
      freezeOnEnter: 0.85,
      enterTau: 0.075,
      exitTau: 0.65,
    },
  },
  love: {
    id: 'love',
    label: 'Привязанность',
    en: 'Affection',
    cue: 'Большой мягкий зрачок · чистая склера · тёплые блики и плавный взгляд',
    accent: '#f0b89e',
    profile: {
      apertureOpen: 0.96,
      apertureWide: 1.03,
      apertureSkew: 0.0,
      lowerLift: 0.22,
      innerLift: 0.06,
      hoodTension: 0.06,
      pupilSize: 0.62,
      pupilAspect: 1.0,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.01,
      irisTwist: 0.03,
      irisPulseAmp: 0.1,
      irisPulseFreq: 0.8,
      irisCaustic: 1.56,
      // Warm champagne-peach golden glow — zero inflamed sclera redness!
      flushColor: [248, 214, 184],
      flushAmp: 0.14,
      tapetumColor: [236, 178, 146],
      tapetumAmp: 0.48,
      veinFlush: 0.02,
      moisture: 1.18,
      tearRate: 0.0,
      tremor: 0.0,
      saccadeSpeed: 0.46,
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
    en: 'Rage',
    cue: 'Узкий зрачок · дрожь · выраженные капилляры · багровый прилив',
    accent: '#d95342',
    profile: {
      apertureOpen: 0.84,
      apertureWide: 1.12,
      apertureSkew: -0.18,
      lowerLift: 0.44,
      innerLift: -0.45,
      hoodTension: 1.3,
      pupilSize: 0.24,
      pupilAspect: 0.2,
      pupilWave: 0.0,
      pupilPinch: 0.92,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0.04,
      pupilRuffJitter: 0.5,
      irisTwist: 0.46,
      irisPulseAmp: 0.52,
      irisPulseFreq: 10.5,
      irisCaustic: 1.15,
      flushColor: [228, 56, 42],
      flushAmp: 0.56,
      tapetumColor: [236, 92, 48],
      tapetumAmp: 0.65,
      veinFlush: 1.18,
      moisture: 0.66,
      tearRate: 0.0,
      tremor: 0.84,
      saccadeSpeed: 2.25,
      blinkInterval: [5.5, 13.0],
      blinkSlow: 0.55,
      restlessness: 0.45,
      gazeBiasY: -0.05,
      gazeJitter: 0.24,
      ciliaFlare: 1.2,
      freezeOnEnter: 0.14,
      enterTau: 0.14,
      exitTau: 0.75,
    },
  },
  fear: {
    id: 'fear',
    label: 'Страх',
    en: 'Fear',
    cue: 'Естественно расширенный зрачок · открытый глаз · быстрые взгляды и дрожь',
    accent: '#8cb3c9',
    profile: {
      apertureOpen: 1.24,
      apertureWide: 0.98,
      apertureSkew: 0.06,
      lowerLift: 0.06,
      innerLift: 0.28,
      hoodTension: 0.88,
      // Clean naturally dilated round pupil — NO shapeless blobs or jagged lobes
      pupilSize: 0.64,
      pupilAspect: 1.0,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.04,
      irisTwist: -0.14,
      irisPulseAmp: 0.26,
      irisPulseFreq: 9.2,
      irisCaustic: 0.54,
      flushColor: [148, 186, 214],
      flushAmp: 0.16,
      tapetumColor: [128, 182, 216],
      tapetumAmp: 0.36,
      veinFlush: 0.34,
      moisture: 0.94,
      tearRate: 0.0,
      tremor: 0.46,
      saccadeSpeed: 2.25,
      blinkInterval: [1.2, 3.2],
      blinkSlow: 0.7,
      restlessness: 2.95,
      gazeBiasY: -0.02,
      gazeJitter: 0.74,
      ciliaFlare: 0.95,
      freezeOnEnter: 0.16,
      enterTau: 0.16,
      exitTau: 0.82,
    },
  },
  focus: {
    id: 'focus',
    label: 'Концентрация',
    en: 'Focus',
    cue: 'Собранный узкий зрачок · стальная неподвижность и редкое моргание',
    accent: '#d4c392',
    profile: {
      apertureOpen: 0.88,
      apertureWide: 1.05,
      apertureSkew: 0.0,
      lowerLift: 0.24,
      innerLift: -0.08,
      hoodTension: 0.66,
      pupilSize: 0.22,
      pupilAspect: 0.94,
      pupilWave: 0.0,
      pupilPinch: 0.3,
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
      tapetumColor: [152, 172, 182],
      tapetumAmp: 0.34,
      veinFlush: 0.1,
      moisture: 0.76,
      tearRate: 0.0,
      tremor: 0.0,
      saccadeSpeed: 1.65,
      blinkInterval: [6.0, 14.0],
      blinkSlow: 0.8,
      restlessness: 0.2,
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
    en: 'Disgust',
    cue: 'Асимметричный прищур · приподнятое нижнее веко · отведение взгляда',
    accent: '#98ad63',
    profile: {
      apertureOpen: 0.68,
      apertureWide: 1.07,
      apertureSkew: 0.68,
      lowerLift: 0.62,
      innerLift: -0.22,
      hoodTension: 0.92,
      pupilSize: 0.28,
      pupilAspect: 0.56,
      pupilWave: 0.46,
      pupilPinch: 0.42,
      pupilLobes: 3,
      pupilLobeAmp: 0.1,
      pupilSkew: 0.38,
      pupilRuffJitter: 0.44,
      irisTwist: -0.48,
      irisPulseAmp: 0.24,
      irisPulseFreq: 3.1,
      irisCaustic: 0.42,
      flushColor: [148, 178, 76],
      flushAmp: 0.28,
      tapetumColor: [142, 168, 78],
      tapetumAmp: 0.24,
      veinFlush: 0.4,
      moisture: 0.68,
      tearRate: 0.0,
      tremor: 0.16,
      saccadeSpeed: 0.88,
      blinkInterval: [2.2, 5.4],
      blinkSlow: 1.25,
      restlessness: 0.75,
      gazeBiasY: 0.08,
      gazeJitter: 0.12,
      ciliaFlare: 0.78,
      freezeOnEnter: 0,
      enterTau: 0.28,
      exitTau: 0.65,
    },
  },
  sadness: {
    id: 'sadness',
    label: 'Грусть',
    en: 'Sadness',
    cue: 'Накопление слезы и живая капля · опущенный взгляд · тихое движение',
    accent: '#7ea2cc',
    profile: {
      apertureOpen: 0.78,
      apertureWide: 0.95,
      apertureSkew: -0.22,
      lowerLift: 0.14,
      // Sympathetic sad upward inner-lid slant, gently drooping outer corner
      innerLift: 0.88,
      hoodTension: 0.12,
      pupilSize: 0.46,
      pupilAspect: 0.96,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.04,
      irisTwist: -0.08,
      irisPulseAmp: 0.04,
      irisPulseFreq: 0.5,
      irisCaustic: 0.86,
      flushColor: [118, 148, 192],
      flushAmp: 0.22,
      tapetumColor: [108, 142, 188],
      tapetumAmp: 0.26,
      veinFlush: 0.26,
      moisture: 1.4,
      tearRate: 1.0,
      tremor: 0.02,
      saccadeSpeed: 0.34,
      blinkInterval: [3.2, 7.6],
      blinkSlow: 2.25,
      restlessness: 0.26,
      gazeBiasY: 0.26,
      gazeJitter: 0.025,
      ciliaFlare: 0.04,
      freezeOnEnter: 0,
      enterTau: 0.95,
      exitTau: 1.05,
    },
  },
  sleepy: {
    id: 'sleepy',
    label: 'Сонливость',
    en: 'Sleepy',
    cue: 'Тяжёлые веки · долгие медленные моргания · вязкий взгляд',
    accent: '#91889c',
    profile: {
      apertureOpen: 0.48,
      apertureWide: 1.0,
      apertureSkew: -0.06,
      lowerLift: 0.24,
      innerLift: 0.05,
      hoodTension: 0.05,
      pupilSize: 0.44,
      pupilAspect: 1.02,
      pupilWave: 0.04,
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
      flushAmp: 0.16,
      tapetumColor: [108, 102, 132],
      tapetumAmp: 0.18,
      veinFlush: 0.36,
      moisture: 0.95,
      tearRate: 0.0,
      tremor: 0.01,
      saccadeSpeed: 0.32,
      blinkInterval: [1.5, 4.0],
      blinkSlow: 2.75,
      restlessness: 0.28,
      gazeBiasY: 0.14,
      gazeJitter: 0.06,
      ciliaFlare: 0.02,
      freezeOnEnter: 0,
      enterTau: 1.1,
      exitTau: 0.75,
    },
  },
  hunt: {
    id: 'hunt',
    label: 'Охота',
    en: 'Hunt',
    cue: 'Острый захват цели · редкое моргание · мгновенный бросок взгляда',
    accent: '#d9b54a',
    profile: {
      apertureOpen: 1.12,
      apertureWide: 1.1,
      apertureSkew: 0.0,
      lowerLift: 0.18,
      innerLift: -0.34,
      hoodTension: 1.08,
      pupilSize: 0.28,
      pupilAspect: 0.15,
      pupilWave: 0.0,
      pupilPinch: 1.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.14,
      irisTwist: 0.2,
      irisPulseAmp: 0.16,
      irisPulseFreq: 4.5,
      irisCaustic: 1.28,
      flushColor: [224, 184, 64],
      flushAmp: 0.22,
      tapetumColor: [188, 236, 112],
      tapetumAmp: 0.8,
      veinFlush: 0.28,
      moisture: 0.84,
      tearRate: 0.0,
      tremor: 0.06,
      saccadeSpeed: 2.5,
      blinkInterval: [11.0, 24.0],
      blinkSlow: 0.45,
      restlessness: 0.36,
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
    label: 'Сон · REM',
    en: 'Dream',
    cue: 'Сомкнутые веки · под ними мягко движется роговица в фазе REM',
    accent: '#7d82a3',
    profile: {
      apertureOpen: 0.0,
      apertureWide: 0.96,
      apertureSkew: 0.0,
      lowerLift: 0.2,
      innerLift: 0.0,
      hoodTension: 0.08,
      pupilSize: 0.5,
      pupilAspect: 1.0,
      pupilWave: 0.0,
      pupilPinch: 0.0,
      pupilLobes: 0,
      pupilLobeAmp: 0,
      pupilSkew: 0,
      pupilRuffJitter: 0.05,
      irisTwist: 0.0,
      irisPulseAmp: 0.08,
      irisPulseFreq: 0.6,
      irisCaustic: 0.4,
      flushColor: [118, 126, 178],
      flushAmp: 0.16,
      tapetumColor: [118, 132, 188],
      tapetumAmp: 0.25,
      veinFlush: 0.08,
      moisture: 0.95,
      tearRate: 0.0,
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

export function cloneProfile(p: EmotionProfile): EmotionProfile {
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

  pulse(id: EmotionId, strength = 0.85, decayTau = 0.9) {
    this.pulseEmotion = id;
    this.pulseStrength = clamp(strength, 0, 1);
    this.pulseDecayTau = Math.max(0.15, decayTau);
    const freeze = EMOTIONS[id].profile.freezeOnEnter * this.pulseStrength;
    if (freeze > 0) this.freezeRemaining = Math.max(this.freezeRemaining, freeze);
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
    const d = this.desired;

    const mixField = (k: keyof EmotionProfile) => lerp(base[k] as number, meta[k] as number, w);
    d.apertureOpen = mixField('apertureOpen');
    d.apertureWide = mixField('apertureWide');
    d.apertureSkew = mixField('apertureSkew');
    d.lowerLift = mixField('lowerLift');
    d.innerLift = mixField('innerLift');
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
    d.tearRate = mixField('tearRate');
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

    const sm = clamp(smoothness, 0.35, 2.5);
    const tau = (this.pulseStrength > 0.25 ? 0.09 : this.target === 'neutral' ? this.current.exitTau : meta.enterTau) * sm;
    const c = this.current;
    const fast = tau * 0.78;
    const slow = tau * 1.65;
    c.apertureOpen = expApproach(c.apertureOpen, d.apertureOpen, dt, fast);
    c.apertureWide = expApproach(c.apertureWide, d.apertureWide, dt, fast);
    c.apertureSkew = expApproach(c.apertureSkew, d.apertureSkew, dt, tau);
    c.lowerLift = expApproach(c.lowerLift, d.lowerLift, dt, fast);
    c.innerLift = expApproach(c.innerLift, d.innerLift, dt, tau);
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
    c.moisture = expApproach(c.moisture, d.moisture, dt, slow * 1.5);
    c.tearRate = expApproach(c.tearRate, d.tearRate, dt, slow * 1.1);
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

export function describePupilShape(
  p: EmotionProfile,
  anatomy: AnatomyProfileId = 'entity',
  pupilMode: PupilShapeMode = 'auto',
): string {
  if (pupilMode === 'round') return 'округлая';
  if (pupilMode === 'slit') return 'верт. щель';
  if (pupilMode === 'w-bar') return 'W-щель';
  if (pupilMode === 'diamond') return 'ромб';
  if (anatomy !== 'entity') return 'округлая';
  if (p.pupilWave > 0.42 && p.pupilAspect > 1.2) return 'W-щель';
  if (p.pupilAspect < 0.42) return p.pupilPinch > 0.65 ? 'верт. кинжал' : 'верт. щель';
  if (p.pupilAspect > 1.28) return 'гориз. овал';
  if (Math.abs(p.pupilSkew) > 0.2) return 'косой клин';
  if (p.pupilLobeAmp > 0.05 && p.pupilLobes >= 5) return `${p.pupilLobes}-лепестк.`;
  if (p.pupilPinch > 0.25) return 'ромб';
  return p.pupilAspect < 0.96 ? 'овоид' : 'округлая';
}
