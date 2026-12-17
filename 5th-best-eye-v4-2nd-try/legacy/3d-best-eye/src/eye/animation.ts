import { BehaviorEngine } from './behavior';
import { EmotionEngine } from './emotions';
import { clamp, expApproach, lerp, rand, randGauss, smoother } from './math';
import type { EyeConfig, EyePose, TearDrop } from './types';

type BlinkPhase = 'idle' | 'closing' | 'hold' | 'opening';

export interface StepCallbacks {
  onBlink?: (depth: number) => void;
  onTear?: () => void;
  onSaccade?: (yaw: number, pitch: number) => void;
  onEmotionDecay?: () => void;
  onBootComplete?: () => void;
}

/**
 * Combines EmotionEngine and BehaviorEngine with spring-driven ballistic
 * saccades, fixational microsaccades, natural blink envelopes, pupillary
 * light reflex, breathing, and tear accumulation / falling physics.
 */
export class AnimationEngine {
  readonly emotions = new EmotionEngine();
  readonly behavior = new BehaviorEngine();

  time = 0;
  blinkCount = 0;
  nearFocus = 0;

  yaw = 0.04;
  pitch = 0.08;
  velYaw = 0;
  velPitch = 0;
  pupil = 0.42;
  lid = 0;
  tearPool = 0;
  tears: TearDrop[] = [];

  private pupilGoal = 0.39;
  private moisture = 0.88;
  private flinch = 0;
  private arousal = 0;
  private sleep = 0;
  private pulsePhase = 0;
  private breathPhase = 0;
  private tearCooldown = 0;

  // Blink envelope
  private blinkPhase: BlinkPhase = 'idle';
  private blinkT = 0;
  private blinkClosing = 0.085;
  private blinkHold = 0.035;
  private blinkOpening = 0.21;
  private blinkDepth = 1;
  private blinkLid = 1;
  private queuedBlinks = 0;
  private queuedSlow = 1;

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
    this.blinkClosing = rand(0.06, 0.1) * Math.sqrt(s);
    this.blinkHold =
      rand(0.014, 0.06) * s +
      (this.emotions.target === 'sleepy' && Math.random() < 0.34 ? rand(0.24, 0.92) : 0);
    this.blinkOpening = rand(0.14, 0.26) * s;
    this.blinkCount++;
    cb?.(this.blinkDepth);
  }

  doubleBlink(cb?: (d: number) => void) {
    this.blink(1, 0.85, cb);
    this.queuedBlinks = Math.max(this.queuedBlinks, 1);
    this.queuedSlow = 0.85;
  }

  flinchStimulus(amount = 1, arousalBoost = 0.75) {
    this.flinch = clamp(Math.max(this.flinch, amount), 0, 1);
    this.arousal = clamp(this.arousal + arousalBoost, 0, 1);
  }

  dilate(amount = 0.5) {
    this.arousal = clamp(this.arousal + amount, 0, 1);
  }

  private spawnTear(cb?: () => void) {
    if (this.tears.length >= 4) return;
    // Beads naturally near inner-medial to mid-lower eyelid margin
    const t = rand(0.22, 0.44);
    this.tears.push({
      t,
      x: 0,
      yOffset: 0.008,
      vy: 0,
      radius: rand(0.036, 0.052),
      swell: 0,
      alpha: 0.96,
      seed: rand(0, Math.PI * 2),
    });
    this.tearPool = Math.max(0.24, this.tearPool - rand(0.42, 0.58));
    this.tearCooldown = rand(2.2, 4.6);
    cb?.();
  }

  private updateTears(dt: number, tearRate: number, didBlinkPeak: boolean, cb?: () => void) {
    if (this.tearCooldown > 0) this.tearCooldown = Math.max(0, this.tearCooldown - dt);

    if (tearRate > 0.08) {
      // Accumulate glistening tear pool along lower lid waterline
      this.tearPool = clamp(this.tearPool + dt * 0.22 * tearRate, 0, 1.0);
      if (this.tearCooldown <= 0) {
        if (this.tearPool >= 0.9 || (didBlinkPeak && this.tearPool >= 0.48)) {
          this.spawnTear(cb);
        }
      }
    } else {
      // Gently drain when returning from sadness
      this.tearPool = expApproach(this.tearPool, 0, dt, 2.8);
    }

    // Advance active teardrops: brief surface-tension swelling, then organic gravity slide
    for (let i = this.tears.length - 1; i >= 0; i--) {
      const td = this.tears[i];
      if (td.swell < 1.0) {
        td.swell = Math.min(1.0, td.swell + dt * 1.15);
        td.yOffset = td.swell * 0.032;
      } else {
        // Gentle viscous gravity with subtle terminal velocity
        td.vy = Math.min(0.42, td.vy + dt * 0.34);
        td.yOffset += td.vy * dt;
        // Organic tiny skin-contour lateral drift (slightly inward/outward)
        td.x += Math.sin(this.time * 1.9 + td.seed + td.yOffset * 7.5) * 0.018 * dt;
        // Softly fade as it leaves the illuminated lower orbital zone into darkness
        if (td.yOffset > 0.34) {
          td.alpha = Math.max(0, 1 - (td.yOffset - 0.34) / 0.36);
        }
      }
      if (td.alpha <= 0.01 || td.yOffset > 0.78) {
        this.tears.splice(i, 1);
      }
    }
  }

  step(dtRaw: number, config: EyeConfig, cb?: StepCallbacks): EyePose {
    const dt = clamp(dtRaw, 0.001, 0.05) * clamp(config.speed, 0.15, 3.0);
    this.time += dt;
    const t = this.time;

    const { decayedToNeutral } = this.emotions.update(dt, config.autoReturn, config.organicity, config.smoothness);
    if (decayedToNeutral) cb?.onEmotionDecay?.();
    const profile = this.emotions.current;

    const isDream = this.emotions.target === 'dream';
    this.sleep = expApproach(this.sleep, isDream ? 1 : 0, dt, isDream ? 0.72 : 0.36);
    this.flinch = expApproach(this.flinch, 0, dt, 0.3);
    this.arousal = expApproach(this.arousal, 0, dt, 2.8);
    this.moisture = expApproach(this.moisture, profile.moisture * 0.8, dt, 3.6);

    this.pulsePhase += dt * profile.irisPulseFreq;
    this.breathPhase += dt * (isDream ? 0.42 : lerp(0.55, 1.22, clamp(profile.hoodTension, 0, 1)));

    const isFrozen = this.emotions.freezeRemaining > 0;
    const decision = this.behavior.update(
      t,
      dt,
      this.yaw,
      this.pitch,
      config.behavior,
      config.autonomous,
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
      if (decision.triggerBlink.depth >= 0.95 && Math.random() < 0.12 * config.organicity) {
        this.queuedBlinks = 1;
        this.queuedSlow = 0.88;
      }
    }

    // Stiff, slightly underdamped ballistic saccade spring (scaled by smoothness)
    const smInv = 1 / clamp(config.smoothness, 0.45, 2.2);
    const baseStiff = (config.behavior === 'reading' || isDream ? 840 : 480) * smInv;
    const k = baseStiff * clamp(profile.saccadeSpeed, 0.25, 2.8);
    const damping = 2 * Math.sqrt(k) * (profile.saccadeSpeed > 1.7 ? 0.86 : 0.94);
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
    const jit = 0.01 * org + profile.gazeJitter * 0.03;
    this.driftX = expApproach(this.driftX, randGauss() * jit, dt, 0.55);
    this.driftY = expApproach(this.driftY, randGauss() * jit * 0.78, dt, 0.55);
    if (t >= this.nextMicro) {
      this.microX = randGauss() * jit * 1.1;
      this.microY = randGauss() * jit * 0.82;
      this.nextMicro = t + rand(0.24, 1.55) / (0.6 + profile.gazeJitter * 2.1);
    }
    this.microX = expApproach(this.microX, 0, dt, 0.42);
    this.microY = expApproach(this.microY, 0, dt, 0.42);

    // Blink envelope update
    let didBlinkPeak = false;
    if (this.blinkPhase !== 'idle') {
      this.blinkT += dt;
      if (this.blinkPhase === 'closing') {
        const p = clamp(this.blinkT / this.blinkClosing, 0, 1);
        this.blinkLid = 1 - this.blinkDepth * smoother(Math.pow(p, 0.78));
        if (p >= 1) {
          this.blinkPhase = 'hold';
          this.blinkT = 0;
          didBlinkPeak = true;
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

    // Tear accumulation & falling droplet physics (sadness)
    this.updateTears(dt, profile.tearRate, didBlinkPeak, cb?.onTear);

    // Delayed asymmetric pupillary light reflex + hippus oscillation
    const hippus =
      Math.sin(t * 1.85 + Math.sin(t * 0.47) * 2.1) * (0.007 + profile.tremor * 0.016) +
      Math.sin(t * 0.33) * 0.006;
    const lightShift = lerp(0.11, -0.09, Math.pow(clamp(config.light, 0, 1), 0.8));
    const rawPupil =
      (profile.pupilSize + lightShift + this.arousal * 0.06 + this.flinch * 0.04 - this.nearFocus * 0.035 + hippus) *
      clamp(config.pupilScale, 0.4, 2.0);
    this.pupilGoal = expApproach(this.pupilGoal, rawPupil, dt, 0.1);
    const pupilTau = this.pupilGoal < this.pupil ? 0.2 : 0.62;
    this.pupil = expApproach(this.pupil, clamp(this.pupilGoal, 0.14, 0.72), dt, pupilTau);

    // Boot awakening
    const boot = smoother((t - this.bootStart - 0.12) / 0.82);
    if (!this.booted && boot >= 1) {
      this.booted = true;
      this.behavior.lookAt(t, 0, -0.01, this.yaw, this.pitch, 1.6, 'сфокусировался на вас');
      cb?.onBootComplete?.();
    }
    const remFlutter = this.sleep * (this.behavior.isInRemBurst(t) ? Math.abs(Math.sin(t * 14)) * 0.035 : 0);
    const flinchClose = this.flinch > 0.72 ? (this.flinch - 0.72) * 1.1 : 0;
    this.lid = clamp(this.blinkLid * (1 - this.sleep) * boot - flinchClose + remFlutter, 0, 1);

    // High-frequency tremor
    const trem = profile.tremor * 0.01;
    const tremorX = trem > 0.0002 ? (Math.sin(t * 47.3) * 0.6 + Math.sin(t * 79.1) * 0.4) * trem : 0;
    const tremorY = trem > 0.0002 ? (Math.cos(t * 53.7) * 0.6 + Math.sin(t * 89.3) * 0.4) * trem : 0;

    // Slight upward Bell's roll under a closing lid
    const bell = (1 - this.lid) * 0.08 * (1 - this.sleep);
    const breath = Math.sin(this.breathPhase + Math.sin(this.breathPhase * 0.17) * 1.3);

    return {
      time: t,
      yaw: this.yaw + this.driftX + this.microX + tremorX * 1.4,
      pitch: this.pitch + this.driftY + this.microY + tremorY * 1.4 - bell,
      velYaw: this.velYaw,
      velPitch: this.velPitch,
      lid: this.lid,
      profile,
      pupil: this.pupil,
      moisture: clamp(this.moisture, 0.35, 1.45),
      tearPool: this.tearPool,
      tears: this.tears,
      exposure: (0.76 + config.light * 0.38) * clamp(config.brightness, 0.45, 1.65),
      flinch: this.flinch,
      breath,
      pulsePhase: this.pulsePhase,
      tremorX,
      tremorY,
      intensity: this.emotions.intensity,
    };
  }
}
