import { apertureAt } from './anatomy';
import { BehaviorEngine } from './behavior';
import { EmotionEngine } from './emotions';
import { clamp, expApproach, lerp, rand, randGauss, smoother } from './math';
import type { EmotionId, EyeConfig, EyePose, TearDrop } from './types';

type BlinkPhase = 'idle' | 'closing' | 'hold' | 'opening';

export interface StepCallbacks {
  onBlink?: (depth: number) => void;
  onSaccade?: (yaw: number, pitch: number) => void;
  onTear?: () => void;
  onEmotionDecay?: () => void;
  onBootComplete?: () => void;
}

/**
 * Combines EmotionEngine and BehaviorEngine with spring-driven ballistic
 * saccades, fixational microsaccades, natural eyelid blink envelopes,
 * pupillary light reflex, breathing, and physical tear pooling / falling drops.
 */
export class AnimationEngine {
  readonly emotions = new EmotionEngine();
  readonly behavior = new BehaviorEngine();

  time = 0;
  blinkCount = 0;
  nearFocus = 0;
  paused = false;

  yaw = 0.03;
  pitch = 0.08;
  velYaw = 0;
  velPitch = 0;
  pupil = 0.4;
  lid = 0;

  private pupilGoal = 0.38;
  private moisture = 0.88;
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

  // Tear simulation (sadness)
  tearPool = 0;
  private tears: TearDrop[] = [];
  private nextTearId = 1;
  private tearCooldown = 0.8;
  private blinkJustClosed = false;

  // Fixational micro-movements
  private driftX = 0;
  private driftY = 0;
  private microX = 0;
  private microY = 0;
  private nextMicro = 0.45;

  // Boot awakening (fast, graceful opening)
  private bootStart = 0;
  private booted = false;
  private lastPose: EyePose | null = null;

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
    const s = slow * p.blinkSlow * rand(0.86, 1.18);
    this.blinkPhase = 'closing';
    this.blinkT = 0;
    this.blinkDepth = clamp(depth, 0.25, 1);
    this.blinkClosing = rand(0.06, 0.1) * Math.sqrt(s);
    this.blinkHold =
      rand(0.014, 0.06) * s +
      (this.emotions.target === 'sleepy' && Math.random() < 0.34 ? rand(0.24, 0.9) : 0);
    this.blinkOpening = rand(0.14, 0.25) * s;
    this.blinkCount++;
    cb?.(this.blinkDepth);
  }

  doubleBlink(cb?: (d: number) => void) {
    this.blink(1, 0.85, cb);
    this.queuedBlinks = Math.max(this.queuedBlinks, 1);
    this.queuedSlow = 0.85;
  }

  /** Clears active falling teardrops (e.g. when switching anatomical models). */
  clearTears() {
    this.tears = [];
  }

  /** Immediately swells the tear pool and releases a glistening teardrop. */
  triggerTear(config: EyeConfig, cb?: () => void) {
    this.tearPool = Math.max(this.tearPool, 0.9);
    this.moisture = Math.max(this.moisture, 1.38);
    this.spawnTear(config, true);
    cb?.();
  }

  private spawnTear(config: EyeConfig, immediate = false) {
    if (this.tears.length >= 3) return;
    const isHuman = config.anatomy !== 'entity';
    // Natural tear overflow: inner-lower curve (near lacrimal lake) or gentle outer-lower curve
    const anchorT = isHuman
      ? Math.random() < 0.68
        ? rand(0.21, 0.34)
        : rand(0.56, 0.72)
      : rand(0.36, 0.62);

    const params = config.anatomyParams[config.anatomy];
    const probePose: EyePose = this.lastPose ?? {
      time: this.time,
      yaw: this.yaw,
      pitch: this.pitch,
      velYaw: 0,
      velPitch: 0,
      lid: Math.max(0.4, this.lid),
      profile: this.emotions.current,
      pupil: this.pupil,
      moisture: this.moisture,
      tearPool: this.tearPool,
      tears: [],
      exposure: 1,
      flinch: 0,
      breath: 0,
      pulsePhase: 0,
      tremorX: 0,
      tremorY: 0,
      intensity: this.emotions.intensity,
    };
    const midAp = apertureAt(0, probePose, config.anatomy, params);
    const ox = lerp(midAp.leftX, midAp.rightX, anchorT);
    const ap = apertureAt(ox, probePose, config.anatomy, params);
    const oy = ap.lower + 0.015;

    this.tears.push({
      id: this.nextTearId++,
      anchorT,
      x: ox,
      dropY: immediate ? 0.04 : 0.0,
      vy: immediate ? 0.08 : 0.0,
      radius: rand(0.056, 0.076),
      detached: immediate,
      cling: immediate ? 1 : 0,
      phase: rand(0, Math.PI * 2),
      alpha: 1,
      originX: ox,
      originY: oy,
      trailAlpha: 0.92,
    });
  }

  private updateTears(dt: number, config: EyeConfig, tearRate: number, pose: EyePose, onTear?: () => void) {
    // Accumulate glistening tear pool along the lower lid when sad
    if (tearRate > 0.04) {
      const targetPool = clamp(0.45 + tearRate * 0.58, 0, 1);
      this.tearPool = expApproach(this.tearPool, targetPool, dt, 1.55);
      this.tearCooldown -= dt * (0.55 + tearRate * 0.65);

      const hasClinging = this.tears.some((d) => !d.detached);
      if (this.tearPool > 0.62 && this.tearCooldown <= 0 && !hasClinging && this.tears.length < 2) {
        this.spawnTear(config, false);
        this.tearCooldown = rand(2.8, 4.8);
      }
    } else {
      this.tearPool = expApproach(this.tearPool, 0, dt, 1.6);
      this.tearCooldown = Math.min(this.tearCooldown, 1.0);
    }

    const params = config.anatomyParams[config.anatomy];
    const midAp = this.tears.length > 0 ? apertureAt(0, pose, config.anatomy, params) : null;

    for (let i = this.tears.length - 1; i >= 0; i--) {
      const d = this.tears[i];
      if (midAp) {
        const ax = lerp(midAp.leftX, midAp.rightX, d.anchorT);
        const ap = apertureAt(ax, pose, config.anatomy, params);
        d.originX = ax;
        if (!d.detached) {
          d.originY = ap.lower + 0.015;
          d.x = ax;
        }
      }

      if (!d.detached) {
        // Swell gently on the lower lid under surface tension, then detach (or release on a blink!)
        d.cling += dt * (0.52 + tearRate * 0.36);
        d.dropY = 0.048 * smoother(d.cling);
        if (d.cling >= 1 || (this.blinkJustClosed && d.cling > 0.32)) {
          d.detached = true;
          d.cling = 1;
          d.vy = 0.09;
          this.tearPool = Math.max(0.42 * tearRate, this.tearPool - 0.28);
          onTear?.();
        }
      } else {
        // Natural capillary slip: slight organic hesitation then graceful gravity glide
        const friction = 0.72 + 0.28 * Math.sin(this.time * 4.2 + d.phase + d.dropY * 9.0);
        const accel = (0.52 + d.dropY * 0.45) * friction;
        d.vy = clamp(d.vy + accel * dt, 0.08, 0.92);
        d.dropY += d.vy * dt;
        // Subtle contour drift curving gently outward/inward along the lower orbital surface
        const sideSign = d.anchorT < 0.45 ? -1 : 1;
        d.x =
          d.originX +
          sideSign * 0.065 * Math.sin(clamp(d.dropY * 1.4, 0, Math.PI * 0.65)) +
          Math.sin(d.dropY * 6.5 + d.phase) * 0.016;

        // Fade smoothly as the drop exits below the framed eye
        if (d.dropY > 0.78) {
          d.alpha = clamp(1 - (d.dropY - 0.78) / 0.48, 0, 1);
          d.trailAlpha = expApproach(d.trailAlpha, 0, dt, 1.4);
        }
        if (d.dropY > 1.32 && d.trailAlpha < 0.06) {
          this.tears.splice(i, 1);
        }
      }
    }
    this.blinkJustClosed = false;
  }

  flinchStimulus(amount = 1, arousalBoost = 0.8) {
    this.flinch = clamp(Math.max(this.flinch, amount), 0, 1);
    this.arousal = clamp(this.arousal + arousalBoost, 0, 1);
  }

  dilate(amount = 0.5) {
    this.arousal = clamp(this.arousal + amount, 0, 1);
  }

  step(dtRaw: number, config: EyeConfig, cb?: StepCallbacks, previewEmotion?: EmotionId | null): EyePose {
    if (this.paused && this.lastPose) {
      return this.lastPose;
    }

    const dt = clamp(dtRaw, 0.001, 0.05) * clamp(config.speed, 0.15, 3.0);
    this.time += dt;
    const t = this.time;

    const { decayedToNeutral } = this.emotions.update(
      dt,
      config.autoReturn,
      config.organicity,
      config.smoothness,
      previewEmotion,
    );
    if (decayedToNeutral) cb?.onEmotionDecay?.();
    const profile = this.emotions.current;

    const activeEmotion = previewEmotion ?? this.emotions.target;
    const isDream = activeEmotion === 'dream';
    const sm = clamp(config.smoothness, 0.3, 2.2);
    this.sleep = expApproach(this.sleep, isDream ? 1 : 0, dt, (isDream ? 0.68 : 0.34) * sm);
    this.flinch = expApproach(this.flinch, 0, dt, 0.3);
    this.arousal = expApproach(this.arousal, 0, dt, 2.8);
    this.moisture = expApproach(this.moisture, profile.moisture * 0.86, dt, 2.8);

    this.pulsePhase += dt * profile.irisPulseFreq;
    const breathRate =
      isDream ? 0.4 : activeEmotion === 'sadness' ? 0.42 : lerp(0.55, 1.25, clamp(profile.hoodTension, 0, 1));
    this.breathPhase += dt * breathRate;

    const isFrozen = this.emotions.freezeRemaining > 0;
    const decision = this.behavior.update(
      t,
      dt,
      this.yaw,
      this.pitch,
      config.behavior,
      activeEmotion,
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
      if (decision.triggerBlink.depth >= 0.95 && Math.random() < 0.12 * clamp(config.organicity, 0, 1)) {
        this.queuedBlinks = 1;
        this.queuedSlow = 0.88;
      }
    }

    // Spring-driven ballistic saccades (scaled softly by smoothness)
    const baseStiff = config.behavior === 'reading' || isDream ? 860 : 480;
    const k = (baseStiff * clamp(profile.saccadeSpeed, 0.22, 2.8)) / Math.pow(sm, 0.65);
    const damping = 2 * Math.sqrt(k) * (profile.saccadeSpeed > 1.7 ? 0.86 : clamp(0.92 * Math.pow(sm, 0.15), 0.82, 1.15));
    const substeps = Math.max(1, Math.ceil(dt / 0.004));
    const h = dt / substeps;
    for (let i = 0; i < substeps; i++) {
      this.velYaw += (k * (decision.targetYaw - this.yaw) - damping * this.velYaw) * h;
      this.velPitch += (k * (decision.targetPitch - this.pitch) - damping * this.velPitch) * h;
      this.yaw += this.velYaw * h;
      this.pitch += this.velPitch * h;
    }

    // Fixational drift & microsaccades
    const org = clamp(config.organicity, 0, 1.4);
    const jit = 0.01 * org + profile.gazeJitter * 0.026 * (0.4 + 0.6 * org);
    this.driftX = expApproach(this.driftX, randGauss() * jit, dt, 0.55);
    this.driftY = expApproach(this.driftY, randGauss() * jit * 0.76, dt, 0.55);
    if (t >= this.nextMicro) {
      this.microX = randGauss() * jit * 1.1;
      this.microY = randGauss() * jit * 0.82;
      this.nextMicro = t + rand(0.24, 1.55) / (0.6 + profile.gazeJitter * 2.1);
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
          if (this.blinkDepth > 0.75) this.blinkJustClosed = true;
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

    // Delayed asymmetric pupillary light reflex + subtle hippus
    const isHuman = config.anatomy !== 'entity';
    const basePupil = isHuman ? profile.humanPupilSize : profile.pupilSize;
    const hippus =
      (Math.sin(t * 1.85 + Math.sin(t * 0.47) * 2.1) * (0.007 + profile.tremor * 0.012) +
        Math.sin(t * 0.33) * 0.006) *
      (0.35 + 0.65 * org);
    const lightShift = lerp(0.095, -0.085, Math.pow(clamp(config.light, 0, 1), 0.8));
    const rawPupil =
      (basePupil + lightShift + this.arousal * 0.06 + this.flinch * 0.04 - this.nearFocus * 0.03 + hippus) *
      clamp(config.pupilScale, 0.4, 2.0);
    this.pupilGoal = expApproach(this.pupilGoal, rawPupil, dt, 0.09);
    const pupilTau = (this.pupilGoal < this.pupil ? 0.19 : 0.54) * Math.pow(sm, 0.5);
    this.pupil = expApproach(this.pupil, clamp(this.pupilGoal, 0.12, 0.74), dt, pupilTau);

    // Boot awakening
    const boot = smoother((t - this.bootStart - 0.06) / 0.72);
    if (!this.booted && boot >= 1) {
      this.booted = true;
      this.behavior.lookAt(t, 0, -0.01, this.yaw, this.pitch, 1.8, 'смотрит на вас');
      cb?.onBootComplete?.();
    }
    const remFlutter = this.sleep * (this.behavior.isInRemBurst(t) ? Math.abs(Math.sin(t * 14)) * 0.03 : 0);
    const flinchClose = this.flinch > 0.72 ? (this.flinch - 0.72) * 1.1 : 0;
    this.lid = clamp(this.blinkLid * (1 - this.sleep) * boot - flinchClose + remFlutter, 0, 1);

    // High-frequency tremor (strong in rage, crisp & subtle in fear, brief in shock)
    const trem = profile.tremor * 0.01 * (0.45 + 0.55 * org);
    const tremorX = trem > 0.0002 ? (Math.sin(t * 47.3) * 0.6 + Math.sin(t * 79.1) * 0.4) * trem : 0;
    const tremorY = trem > 0.0002 ? (Math.cos(t * 53.7) * 0.6 + Math.sin(t * 89.3) * 0.4) * trem : 0;

    // Subtle upward Bell's roll under a closing eyelid
    const bell = (1 - this.lid) * 0.08 * (1 - this.sleep);
    const breath = Math.sin(this.breathPhase + Math.sin(this.breathPhase * 0.17) * 1.3);

    const pose: EyePose = {
      time: t,
      yaw: this.yaw + this.driftX + this.microX + tremorX * 1.35,
      pitch: this.pitch + this.driftY + this.microY + tremorY * 1.35 - bell,
      velYaw: this.velYaw,
      velPitch: this.velPitch,
      lid: this.lid,
      profile,
      pupil: this.pupil,
      moisture: clamp(this.moisture, 0.35, 1.5),
      tearPool: this.tearPool,
      tears: this.tears,
      exposure: 0.76 + config.light * 0.4,
      flinch: this.flinch,
      breath,
      pulsePhase: this.pulsePhase,
      tremorX,
      tremorY,
      intensity: this.emotions.intensity,
    };

    this.updateTears(dt, config, profile.tearRate, pose, cb?.onTear);
    pose.tearPool = this.tearPool;
    this.lastPose = pose;
    return pose;
  }
}
