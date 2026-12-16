import { BehaviorEngine } from './behavior';
import { EmotionEngine } from './emotions';
import { clamp, expApproach, lerp, rand, randGauss, smoother } from './math';
import type { EyeConfig, EyePose } from './types';

type BlinkPhase = 'idle' | 'closing' | 'hold' | 'opening';
type MembranePhase = 'idle' | 'in' | 'out';

export interface StepCallbacks {
  onBlink?: (depth: number) => void;
  onNictitate?: (strength: number) => void;
  onSaccade?: (yaw: number, pitch: number) => void;
  onEmotionDecay?: () => void;
  onBootComplete?: () => void;
}

/**
 * Combines EmotionEngine and BehaviorEngine with spring-driven ballistic
 * saccades, fixational microsaccades, blink envelopes, translucent
 * nictitating-membrane sweeps, pupillary light reflex, and breathing.
 */
export class AnimationEngine {
  readonly emotions = new EmotionEngine();
  readonly behavior = new BehaviorEngine();

  time = 0;
  blinkCount = 0;
  nictitateCount = 0;
  nearFocus = 0;

  yaw = 0.06;
  pitch = 0.14;
  velYaw = 0;
  velPitch = 0;
  pupil = 0.44;
  lid = 0;
  membrane = 0;

  private pupilGoal = 0.38;
  private moisture = 0.9;
  private flinch = 0;
  private arousal = 0;
  private sleep = 0;
  private pulsePhase = 0;
  private breathPhase = 0;

  // Blink envelope
  private blinkPhase: BlinkPhase = 'idle';
  private blinkT = 0;
  private blinkClosing = 0.09;
  private blinkHold = 0.04;
  private blinkOpening = 0.22;
  private blinkDepth = 1;
  private blinkLid = 1;
  private queuedBlinks = 0;
  private queuedSlow = 1;

  // Nictitating membrane (third eyelid) envelope
  private memPhase: MembranePhase = 'idle';
  private memT = 0;
  private memStrength = 0.9;
  private memSpeed = 1;
  private memDir = -1;
  private memSweep = 0;

  // Fixational micro-movements
  private driftX = 0;
  private driftY = 0;
  private microX = 0;
  private microY = 0;
  private nextMicro = 0.45;

  // Boot awakening
  private bootStart = 0;
  private booted = false;

  reboot() {
    this.bootStart = this.time;
    this.booted = false;
    this.sleep = 0;
    this.behavior.activity = 'пробуждается';
    this.nictitate(0.82, 0.72, -1);
  }

  blink(depth = 1, slow = 1, cb?: (d: number) => void) {
    if (this.blinkPhase !== 'idle') {
      this.queuedBlinks = Math.min(2, this.queuedBlinks + 1);
      this.queuedSlow = slow;
      return;
    }
    const p = this.emotions.current;
    const s = slow * p.blinkSlow * rand(0.84, 1.2);
    this.blinkPhase = 'closing';
    this.blinkT = 0;
    this.blinkDepth = clamp(depth, 0.25, 1);
    this.blinkClosing = rand(0.062, 0.105) * Math.sqrt(s);
    this.blinkHold =
      rand(0.014, 0.065) * s +
      (this.emotions.target === 'sleepy' && Math.random() < 0.34 ? rand(0.24, 0.95) : 0);
    this.blinkOpening = rand(0.14, 0.26) * s;
    this.blinkCount++;
    cb?.(this.blinkDepth);
  }

  doubleBlink(cb?: (d: number) => void) {
    this.blink(1, 0.85, cb);
    this.queuedBlinks = Math.max(this.queuedBlinks, 1);
    this.queuedSlow = 0.85;
  }

  nictitate(strength = 0.92, speed = 1.0, dir = -1, cb?: (s: number) => void) {
    if (this.memPhase !== 'idle') return;
    this.memPhase = 'in';
    this.memT = 0;
    this.memStrength = clamp(strength, 0.25, 1.0);
    this.memSpeed = clamp(speed, 0.35, 2.2);
    this.memDir = dir >= 0 ? 1 : -1;
    this.nictitateCount++;
    cb?.(this.memStrength);
  }

  flinchStimulus(amount = 1, arousalBoost = 0.8) {
    this.flinch = clamp(Math.max(this.flinch, amount), 0, 1);
    this.arousal = clamp(this.arousal + arousalBoost, 0, 1);
  }

  dilate(amount = 0.5) {
    this.arousal = clamp(this.arousal + amount, 0, 1);
  }

  step(dtRaw: number, config: EyeConfig, cb?: StepCallbacks): EyePose {
    const dt = clamp(dtRaw, 0.001, 0.05) * clamp(config.speed, 0.15, 3.0);
    this.time += dt;
    const t = this.time;

    const { decayedToNeutral } = this.emotions.update(dt, config.autoReturn, config.organicity);
    if (decayedToNeutral) cb?.onEmotionDecay?.();
    const profile = this.emotions.current;

    const isDream = this.emotions.target === 'dream';
    this.sleep = expApproach(this.sleep, isDream ? 1 : 0, dt, isDream ? 0.72 : 0.36);
    this.flinch = expApproach(this.flinch, 0, dt, 0.3);
    this.arousal = expApproach(this.arousal, 0, dt, 2.8);
    this.moisture = expApproach(this.moisture, profile.moisture * 0.78, dt, 3.8);

    this.pulsePhase += dt * profile.irisPulseFreq;
    this.breathPhase += dt * (isDream ? 0.42 : lerp(0.55, 1.25, clamp(profile.hoodTension, 0, 1)));

    const isFrozen = this.emotions.freezeRemaining > 0;
    const decision = this.behavior.update(
      t,
      dt,
      this.yaw,
      this.pitch,
      config.behavior,
      this.emotions.target,
      profile,
      config.blinkRate,
      config.organicity,
      isFrozen,
      this.blinkPhase === 'idle',
      this.sleep,
    );

    if (decision.didSaccade) cb?.onSaccade?.(decision.targetYaw, decision.targetPitch);
    if (decision.triggerBlink) {
      this.blink(decision.triggerBlink.depth, decision.triggerBlink.slow, cb?.onBlink);
      if (decision.triggerBlink.depth >= 0.95 && Math.random() < 0.13 * config.organicity) {
        this.queuedBlinks = 1;
        this.queuedSlow = 0.88;
      }
      // Occasionally trail a translucent nictitating sweep right out of a blink
      if (config.showMembrane && Math.random() < 0.24 * config.organicity) {
        this.nictitate(rand(0.45, 0.85), rand(0.9, 1.4), -1, cb?.onNictitate);
      }
    }
    if (decision.triggerMembrane && config.showMembrane) {
      this.nictitate(
        decision.triggerMembrane.strength,
        decision.triggerMembrane.speed,
        decision.triggerMembrane.dir,
        cb?.onNictitate,
      );
    }

    // Stiff, slightly underdamped ballistic saccade spring
    const baseStiff = config.behavior === 'reading' || isDream ? 860 : 480;
    const k = baseStiff * clamp(profile.saccadeSpeed, 0.25, 2.8);
    const damping = 2 * Math.sqrt(k) * (profile.saccadeSpeed > 1.7 ? 0.84 : 0.93);
    const substeps = Math.max(1, Math.ceil(dt / 0.004));
    const h = dt / substeps;
    for (let i = 0; i < substeps; i++) {
      this.velYaw += (k * (decision.targetYaw - this.yaw) - damping * this.velYaw) * h;
      this.velPitch += (k * (decision.targetPitch - this.pitch) - damping * this.velPitch) * h;
      this.yaw += this.velYaw * h;
      this.pitch += this.velPitch * h;
    }

    // Fixational drift & microsaccades
    const org = config.organicity;
    const jit = 0.011 * org + profile.gazeJitter * 0.032;
    this.driftX = expApproach(this.driftX, randGauss() * jit, dt, 0.55);
    this.driftY = expApproach(this.driftY, randGauss() * jit * 0.78, dt, 0.55);
    if (t >= this.nextMicro) {
      this.microX = randGauss() * jit * 1.15;
      this.microY = randGauss() * jit * 0.85;
      this.nextMicro = t + rand(0.22, 1.55) / (0.6 + profile.gazeJitter * 2.2);
    }
    this.microX = expApproach(this.microX, 0, dt, 0.42);
    this.microY = expApproach(this.microY, 0, dt, 0.42);

    // Blink envelope update
    if (this.blinkPhase !== 'idle') {
      this.blinkT += dt;
      if (this.blinkPhase === 'closing') {
        const p = clamp(this.blinkT / this.blinkClosing, 0, 1);
        this.blinkLid = 1 - this.blinkDepth * smoother(Math.pow(p, 0.78));
        if (p >= 1) {
          this.blinkPhase = 'hold';
          this.blinkT = 0;
          this.moisture = Math.max(this.moisture, profile.moisture * 1.12);
        }
      } else if (this.blinkPhase === 'hold') {
        if (this.blinkT >= this.blinkHold) {
          this.blinkPhase = 'opening';
          this.blinkT = 0;
        }
      } else {
        const p = clamp(this.blinkT / this.blinkOpening, 0, 1);
        this.blinkLid = 1 - this.blinkDepth + this.blinkDepth * smoother(p);
        if (p >= 1) {
          this.blinkPhase = 'idle';
          this.blinkLid = 1;
          if (this.queuedBlinks > 0) {
            this.queuedBlinks--;
            this.blink(1, this.queuedSlow, cb?.onBlink);
          }
        }
      }
    }

    // Translucent nictitating membrane sweep
    if (this.memPhase !== 'idle') {
      this.memT += dt * this.memSpeed;
      if (this.memPhase === 'in') {
        const p = clamp(this.memT / 0.14, 0, 1);
        this.memSweep = this.memStrength * smoother(Math.pow(p, 0.72));
        if (p >= 1) {
          this.memPhase = 'out';
          this.memT = 0;
          this.moisture = Math.max(this.moisture, profile.moisture * 1.05);
        }
      } else {
        const p = clamp(this.memT / 0.34, 0, 1);
        this.memSweep = this.memStrength * (1 - smoother(p));
        if (p >= 1) {
          this.memPhase = 'idle';
          this.memSweep = 0;
        }
      }
    }
    this.membrane = config.showMembrane ? clamp(Math.max(profile.membraneRest, this.memSweep), 0, 1) : 0;

    // Delayed asymmetric pupillary light reflex + hippus oscillation
    const hippus =
      Math.sin(t * 1.85 + Math.sin(t * 0.47) * 2.1) * (0.008 + profile.tremor * 0.018) +
      Math.sin(t * 0.33) * 0.007;
    const lightShift = lerp(0.11, -0.1, Math.pow(clamp(config.light, 0, 1), 0.8));
    const rawPupil =
      (profile.pupilSize + lightShift + this.arousal * 0.065 + this.flinch * 0.045 - this.nearFocus * 0.04 + hippus) *
      clamp(config.pupilScale, 0.4, 2.0);
    this.pupilGoal = expApproach(this.pupilGoal, rawPupil, dt, 0.1);
    // Constriction is biologically faster than dilation
    const pupilTau = this.pupilGoal < this.pupil ? 0.2 : 0.62;
    this.pupil = expApproach(this.pupil, clamp(this.pupilGoal, 0.13, 0.74), dt, pupilTau);

    // Boot awakening
    const boot = smoother((t - this.bootStart - 0.18) / 0.95);
    if (!this.booted && boot >= 1) {
      this.booted = true;
      this.behavior.lookAt(t, 0, -0.02, this.yaw, this.pitch, 1.8, 'заметило вас');
      cb?.onBootComplete?.();
    }
    const remFlutter = this.sleep * (this.behavior.isInRemBurst(t) ? Math.abs(Math.sin(t * 14)) * 0.035 : 0);
    const flinchClose = this.flinch > 0.72 ? (this.flinch - 0.72) * 1.1 : 0;
    this.lid = clamp(this.blinkLid * (1 - this.sleep) * boot - flinchClose + remFlutter, 0, 1);

    // High-frequency tremor (for rage, fear, shock)
    const trem = profile.tremor * 0.011;
    const tremorX = trem > 0.0002 ? (Math.sin(t * 47.3) * 0.6 + Math.sin(t * 79.1) * 0.4) * trem : 0;
    const tremorY = trem > 0.0002 ? (Math.cos(t * 53.7) * 0.6 + Math.sin(t * 89.3) * 0.4) * trem : 0;

    // Slight upward Bell's roll under a closing hood
    const bell = (1 - this.lid) * 0.09 * (1 - this.sleep);
    const breath = Math.sin(this.breathPhase + Math.sin(this.breathPhase * 0.17) * 1.3);

    return {
      time: t,
      yaw: this.yaw + this.driftX + this.microX + tremorX * 1.4,
      pitch: this.pitch + this.driftY + this.microY + tremorY * 1.4 - bell,
      velYaw: this.velYaw,
      velPitch: this.velPitch,
      lid: this.lid,
      membrane: this.membrane,
      membraneDir: this.memDir,
      profile,
      pupil: this.pupil,
      moisture: clamp(this.moisture, 0.35, 1.45),
      exposure: 0.74 + config.light * 0.42,
      flinch: this.flinch,
      breath,
      pulsePhase: this.pulsePhase,
      tremorX,
      tremorY,
      intensity: this.emotions.intensity,
    };
  }
}
