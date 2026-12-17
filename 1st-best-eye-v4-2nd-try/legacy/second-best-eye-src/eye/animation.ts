import { buildHumanRig, entityApertureAt, humanApertureAt } from './anatomy';
import { BehaviorEngine } from './behavior';
import { EmotionEngine } from './emotions';
import { clamp, expApproach, lerp, rand, randGauss, smoother } from './math';
import type { EmotionId, EyeConfig, EyePose, TearDrop } from './types';

type BlinkPhase = 'idle' | 'closing' | 'hold' | 'opening';

export interface StepCallbacks {
  onBlink?: (depth: number) => void;
  onSaccade?: (yaw: number, pitch: number) => void;
  onEmotionDecay?: () => void;
  onBootComplete?: () => void;
}

/**
 * Combines EmotionEngine and BehaviorEngine with spring-driven ballistic
 * saccades, fixational microsaccades, blink envelopes, pupillary light reflex,
 * breathing, and sadness tear-drop accumulation/flow physics.
 */
export class AnimationEngine {
  readonly emotions = new EmotionEngine();
  readonly behavior = new BehaviorEngine();

  time = 0;
  blinkCount = 0;
  nearFocus = 0;

  yaw = 0.04;
  pitch = 0.1;
  velYaw = 0;
  velPitch = 0;
  pupil = 0.4;
  lid = 0;

  private pupilGoal = 0.38;
  private moisture = 0.86;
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

  // Tear accumulation & falling droplets (sadness)
  tearPool = 0;
  private tearDrops: TearDrop[] = [];
  private tearCooldown = 0.8;
  private tearJustBlinked = false;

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

  flinchStimulus(amount = 1, arousalBoost = 0.8) {
    this.flinch = clamp(Math.max(this.flinch, amount), 0, 1);
    this.arousal = clamp(this.arousal + arousalBoost, 0, 1);
  }

  dilate(amount = 0.5) {
    this.arousal = clamp(this.arousal + amount, 0, 1);
  }

  /** Spawns a single teardrop along the lower eyelid margin if space allows. */
  private spawnTear(config: EyeConfig, poseStub: EyePose) {
    if (this.tearDrops.length >= 2) return;
    // Mostly brim over near the medial-inner trough (0.28..0.38), occasionally lateral-center (0.58..0.68)
    const anchorT = Math.random() < 0.72 ? rand(0.26, 0.40) : rand(0.56, 0.68);
    const params = config.anatomyParams[config.anatomy];
    let spawnX = 0;
    let spawnY = 0.35;
    if (config.anatomy === 'entity') {
      const mid = entityApertureAt(0, poseStub, params);
      spawnX = lerp(mid.leftX, mid.rightX, anchorT);
      spawnY = entityApertureAt(spawnX, poseStub, params).lower + 0.01;
    } else {
      const rig = buildHumanRig(config.anatomy, params, poseStub);
      spawnX = lerp(rig.leftX, rig.rightX, anchorT);
      spawnY = humanApertureAt(spawnX, rig, poseStub).lower + 0.01;
    }
    this.tearDrops.push({
      x: spawnX,
      y: spawnY,
      vx: (anchorT < 0.5 ? -0.025 : 0.025) + rand(-0.015, 0.015),
      vy: 0.035,
      radius: rand(0.042, 0.056),
      stretch: 1.0,
      alpha: 0.96,
      age: 0,
      anchorT,
      trail: [{ x: spawnX, y: spawnY, a: 0.55 }],
    });
    this.tearPool = Math.max(0.22, this.tearPool - 0.52);
    this.tearCooldown = rand(3.2, 6.2);
  }

  private updateTears(dt: number, tearAmount: number, config: EyeConfig, poseStub: EyePose) {
    if (this.tearCooldown > 0) this.tearCooldown = Math.max(0, this.tearCooldown - dt);

    if (tearAmount > 0.12 && this.lid > 0.2) {
      // Steadily brim tears along the lower waterline
      const fillRate = 0.22 * tearAmount * (0.7 + config.organicity * 0.45);
      this.tearPool = clamp(this.tearPool + fillRate * dt, 0, 1.05);
      const blinkNudge = this.tearJustBlinked && this.tearPool > 0.62;
      if ((this.tearPool >= 0.94 || blinkNudge) && this.tearCooldown <= 0) {
        this.spawnTear(config, poseStub);
      }
    } else {
      this.tearPool = expApproach(this.tearPool, 0, dt, 1.8);
    }
    this.tearJustBlinked = false;

    for (let i = this.tearDrops.length - 1; i >= 0; i--) {
      const d = this.tearDrops[i];
      d.age += dt;
      // Gentle surface-tension cling for the first 0.55s, then smooth natural roll down
      const gravity = d.age < 0.55 ? 0.09 : 0.34;
      d.vy = Math.min(0.88, d.vy + gravity * dt);
      d.vx += Math.sin(d.age * 5.2 + d.anchorT * 11) * 0.035 * dt;
      d.vx *= Math.exp(-dt * 1.4);
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.stretch = clamp(1.0 + d.vy * 1.35, 1.0, 1.85);

      // Leave faint glistening trail
      const last = d.trail[d.trail.length - 1];
      if (!last || Math.hypot(d.x - last.x, d.y - last.y) > 0.028) {
        d.trail.push({ x: d.x, y: d.y - d.radius * 0.35, a: 0.55 * d.alpha });
        if (d.trail.length > 26) d.trail.shift();
      }
      for (let k = d.trail.length - 1; k >= 0; k--) {
        d.trail[k].a -= dt * 0.18;
        if (d.trail[k].a <= 0.02) d.trail.splice(k, 1);
      }

      if (d.y > 0.88) {
        d.alpha -= dt * 1.35;
      }
      if (d.alpha <= 0.02 || d.y > 1.55) {
        this.tearDrops.splice(i, 1);
      }
    }
  }

  step(dtRaw: number, config: EyeConfig, cb?: StepCallbacks): EyePose {
    const dt = clamp(dtRaw, 0.001, 0.05) * clamp(config.speed, 0.15, 3.0);
    this.time += dt;
    const t = this.time;

    const { decayedToNeutral } = this.emotions.update(
      dt,
      config.autoReturn,
      config.organicity,
      config.transitionSmoothness,
    );
    if (decayedToNeutral) cb?.onEmotionDecay?.();
    const profile = this.emotions.current;

    const isDream = this.emotions.target === 'dream';
    this.sleep = expApproach(this.sleep, isDream ? 1 : 0, dt, isDream ? 0.72 : 0.36);
    this.flinch = expApproach(this.flinch, 0, dt, 0.3);
    this.arousal = expApproach(this.arousal, 0, dt, 2.8);
    this.moisture = expApproach(this.moisture, profile.moisture * 0.82, dt, 3.4);

    this.pulsePhase += dt * profile.irisPulseFreq;
    this.breathPhase += dt * (isDream ? 0.42 : lerp(0.55, 1.25, clamp(profile.hoodTension, 0, 1)));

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
    const org = config.autonomous ? config.organicity : config.organicity * 0.25;
    const jit = 0.01 * org + profile.gazeJitter * 0.03;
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
          this.moisture = Math.max(this.moisture, profile.moisture * 1.14);
          this.tearJustBlinked = true;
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

    // Delayed asymmetric pupillary light reflex + hippus oscillation
    const hippus =
      Math.sin(t * 1.85 + Math.sin(t * 0.47) * 2.1) * (0.007 + profile.tremor * 0.015) +
      Math.sin(t * 0.33) * 0.006;
    const lightShift = lerp(0.10, -0.09, Math.pow(clamp(config.light, 0, 1), 0.8));
    const rawPupil =
      (profile.pupilSize + lightShift + this.arousal * 0.065 + this.flinch * 0.045 - this.nearFocus * 0.04 + hippus) *
      clamp(config.pupilScale, 0.4, 2.0);
    this.pupilGoal = expApproach(this.pupilGoal, rawPupil, dt, 0.1);
    const pupilTau = this.pupilGoal < this.pupil ? 0.2 : 0.62;
    this.pupil = expApproach(this.pupil, clamp(this.pupilGoal, 0.14, 0.72), dt, pupilTau);

    // Boot awakening
    const boot = smoother((t - this.bootStart - 0.16) / 0.88);
    if (!this.booted && boot >= 1) {
      this.booted = true;
      this.behavior.lookAt(t, 0, -0.01, this.yaw, this.pitch, 1.8, 'смотрит на вас');
      cb?.onBootComplete?.();
    }
    const remFlutter = this.sleep * (this.behavior.isInRemBurst(t) ? Math.abs(Math.sin(t * 14)) * 0.032 : 0);
    const flinchClose = this.flinch > 0.72 ? (this.flinch - 0.72) * 1.1 : 0;
    this.lid = clamp(this.blinkLid * (1 - this.sleep) * boot - flinchClose + remFlutter, 0, 1);

    // High-frequency tremor
    const trem = profile.tremor * 0.01;
    const tremorX = trem > 0.0002 ? (Math.sin(t * 47.3) * 0.6 + Math.sin(t * 79.1) * 0.4) * trem : 0;
    const tremorY = trem > 0.0002 ? (Math.cos(t * 53.7) * 0.6 + Math.sin(t * 89.3) * 0.4) * trem : 0;

    // Slight upward Bell's roll under a closing lid
    const bell = (1 - this.lid) * 0.08 * (1 - this.sleep);
    const breath = Math.sin(this.breathPhase + Math.sin(this.breathPhase * 0.17) * 1.3);

    const pose: EyePose = {
      time: t,
      yaw: this.yaw + this.driftX + this.microX + tremorX * 1.4,
      pitch: this.pitch + this.driftY + this.microY + tremorY * 1.4 - bell,
      velYaw: this.velYaw,
      velPitch: this.velPitch,
      lid: this.lid,
      profile,
      pupil: this.pupil,
      moisture: clamp(this.moisture, 0.35, 1.5),
      tears: { pool: this.tearPool, drops: this.tearDrops },
      exposure: 0.76 + config.light * 0.40,
      flinch: this.flinch,
      breath,
      pulsePhase: this.pulsePhase,
      tremorX,
      tremorY,
      intensity: this.emotions.intensity,
    };

    this.updateTears(dt, profile.tearAmount, config, pose);
    pose.tears.pool = this.tearPool;
    return pose;
  }
}

/** Deterministic static pose builder for preview thumbnails & automated visual checks. */
export function createSnapshotPose(emotion: EmotionId, intensity = 0.92, yaw = 0, pitch?: number): EyePose {
  const ee = new EmotionEngine();
  ee.snapTo(emotion, intensity);
  const p = ee.current;
  const isDream = emotion === 'dream';
  const isSad = emotion === 'sadness';
  return {
    time: 4.2,
    yaw,
    pitch: pitch !== undefined ? pitch : p.gazeBiasY * 0.85,
    velYaw: 0,
    velPitch: 0,
    lid: isDream ? 0.0 : 1.0,
    profile: p,
    pupil: clamp(p.pupilSize, 0.16, 0.70),
    moisture: clamp(p.moisture, 0.4, 1.45),
    tears: isSad
      ? {
          pool: 0.92,
          drops: [
            {
              x: -0.44,
              y: 0.56,
              vx: -0.01,
              vy: 0.22,
              radius: 0.052,
              stretch: 1.32,
              alpha: 0.96,
              age: 0.8,
              anchorT: 0.31,
              trail: [
                { x: -0.42, y: 0.36, a: 0.3 },
                { x: -0.43, y: 0.44, a: 0.42 },
                { x: -0.435, y: 0.50, a: 0.52 },
              ],
            },
          ],
        }
      : { pool: 0, drops: [] },
    exposure: 0.98,
    flinch: 0,
    breath: 0.15,
    pulsePhase: 2.1,
    tremorX: 0,
    tremorY: 0,
    intensity,
  };
}
