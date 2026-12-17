import { clamp, expApproach, h2, rand, randGauss } from './math';
import type { BehaviorModeId, EmotionId, EmotionProfile } from './types';

export interface BehaviorDecision {
  targetYaw: number;
  targetPitch: number;
  triggerBlink?: { depth: number; slow: number };
  didSaccade: boolean;
}

/**
 * Decides where the eye chooses to look and when it blinks.
 * Uses skewed random intervals and cross-coupled triggers (large saccades
 * pulling natural blinks, reading return sweeps, calm downcast melancholy
 * in sadness, rapid darting glances in fear, gentle lingering in love).
 */
export class BehaviorEngine {
  activity = 'пробуждается';
  saccadeCount = 0;

  private targetYaw = 0.04;
  private targetPitch = 0.02;

  private cursorYaw = 0;
  private cursorPitch = 0;
  private cursorMovedAt = -20;
  private cursorSeen = false;

  private manualYaw = 0;
  private manualPitch = 0;
  private manualUntil = 0;
  private manualPinned = false;

  private typingUntil = 0;
  private typingX = -0.2;

  private nextFixation = 1.1;
  private nextBlink = 2.6;
  private pendingBlinkAt = -1;
  private nextFearDart = 0;

  private reading = { line: 0, pos: 0, steps: 7, next: 0 };
  private scan = { dir: 1, x: -0.55, y: 0.0, next: 0 };
  private rem = { burstUntil: 0, nextBurst: 2.8, nextMove: 0 };

  noticeCursor(time: number, yaw: number, pitch: number, mode: BehaviorModeId) {
    const moved = h2(yaw - this.cursorYaw, pitch - this.cursorPitch);
    this.cursorYaw = clamp(yaw, -0.7, 0.7);
    this.cursorPitch = clamp(pitch, -0.44, 0.44);
    this.cursorSeen = true;
    if (moved > 0.012) this.cursorMovedAt = time;
    if (moved > 0.58 && mode === 'follow' && Math.random() < 0.4) {
      this.pendingBlinkAt = time + rand(0.08, 0.22);
    }
  }

  noticeTyping(time: number, charCount: number) {
    this.typingUntil = time + 1.25;
    this.typingX = clamp(-0.34 + charCount * 0.013, -0.34, 0.32);
    if (Math.random() < 0.04) this.pendingBlinkAt = time + rand(0.06, 0.28);
  }

  lookAt(
    time: number,
    yaw: number,
    pitch: number,
    curYaw: number,
    curPitch: number,
    duration = 2.4,
    label = 'смотрит в заданную точку',
    pin = false,
  ) {
    this.manualYaw = clamp(yaw, -0.72, 0.72);
    this.manualPitch = clamp(pitch, -0.46, 0.46);
    this.manualPinned = pin;
    this.manualUntil = pin ? Infinity : time + duration;
    this.activity = label;
    this.saccadeCount++;
    if (h2(this.manualYaw - curYaw, this.manualPitch - curPitch) > 0.44 && Math.random() < 0.5) {
      this.pendingBlinkAt = time + rand(0.1, 0.28);
    }
  }

  clearManual() {
    this.manualPinned = false;
    this.manualUntil = 0;
  }

  scheduleBlinkSoon(time: number, delay = 0.25) {
    this.pendingBlinkAt = time + delay;
  }

  onModeChange(time: number, mode: BehaviorModeId) {
    this.nextFixation = time;
    if (mode !== 'manual') this.manualPinned = false;
    if (mode === 'reading') {
      this.reading = { line: 0, pos: 0, steps: 7, next: time + 0.2 };
      this.activity = 'читает невидимые строки';
    } else if (mode === 'scan') {
      this.scan = { dir: 1, x: -0.58, y: -0.06, next: time + 0.15 };
      this.activity = 'сканирует пространство';
    } else if (mode === 'stare') {
      this.activity = 'смотрит прямо на вас';
    } else if (mode === 'auto') {
      this.activity = 'автономное наблюдение';
    } else if (mode === 'manual') {
      this.manualPinned = true;
      this.activity = 'удерживает направление';
    } else {
      this.activity = this.cursorSeen ? 'следит за курсором' : 'спокойно наблюдает';
    }
  }

  onEmotionChange(time: number, emotion: EmotionId, curYaw: number, curPitch: number) {
    if (this.manualPinned) return;
    if (emotion === 'dream') {
      this.rem.nextBurst = time + rand(2.2, 4.6);
      this.activity = 'погружается в сон';
    } else if (emotion === 'shock') {
      this.lookAt(
        time,
        this.cursorSeen ? this.cursorYaw * 0.4 : 0,
        this.cursorSeen ? this.cursorPitch * 0.4 : -0.02,
        curYaw,
        curPitch,
        1.4,
        'замер в шоке',
      );
    } else if (emotion === 'rage' || emotion === 'hunt') {
      this.lookAt(
        time,
        this.cursorSeen ? this.cursorYaw * 0.55 : 0,
        -0.02,
        curYaw,
        curPitch,
        2.2,
        emotion === 'hunt' ? 'удерживает цель' : 'напряжённый взгляд',
      );
    } else if (emotion === 'disgust') {
      const away = (this.cursorYaw >= 0 ? -1 : 1) * rand(0.32, 0.52);
      this.lookAt(time, away, 0.06, curYaw, curPitch, 1.8, 'отводит взгляд');
    } else if (emotion === 'love') {
      this.lookAt(
        time,
        this.cursorSeen ? this.cursorYaw * 0.3 : 0,
        0.0,
        curYaw,
        curPitch,
        2.6,
        'мягко удерживает взгляд',
      );
    } else if (emotion === 'sadness') {
      this.lookAt(
        time,
        rand(-0.22, -0.06),
        rand(0.2, 0.3),
        curYaw,
        curPitch,
        3.6,
        'тихо опустил взгляд',
      );
    } else if (emotion === 'fear') {
      this.manualUntil = 0;
      this.nextFixation = time + 0.14;
      this.nextFearDart = time + 0.25;
      this.activity = 'тревожно озирается';
    } else if (emotion === 'focus') {
      this.lookAt(time, 0, 0, curYaw, curPitch, 2.4, 'сфокусирован');
    }
    this.nextBlink = Math.min(this.nextBlink, time + rand(1.6, 5.0));
  }

  private scheduleNextBlink(time: number, profile: EmotionProfile, blinkRate: number, organicity: number) {
    if (blinkRate <= 0.01) {
      this.nextBlink = time + 999;
      return;
    }
    const [a, b] = profile.blinkInterval;
    const rate = Math.max(0.08, blinkRate);
    const skew = 1.15 + clamp(organicity, 0, 1) * 0.8;
    const span = (a + (b - a) * Math.pow(Math.random(), skew)) / rate;
    this.nextBlink = time + clamp(span, 0.45, 42);
  }

  private pickAutonomousFixation(
    time: number,
    curYaw: number,
    curPitch: number,
    emotion: EmotionId,
    profile: EmotionProfile,
    organicity: number,
  ) {
    this.saccadeCount++;
    const roll = Math.random();
    const org = clamp(organicity, 0, 1.3);
    const biasY = profile.gazeBiasY;
    const biasX = profile.gazeBiasX;

    if (emotion === 'fear') {
      // Crisp, rapid, anxious darting glances across the periphery
      const side = this.targetYaw > 0.08 ? -1 : this.targetYaw < -0.08 ? 1 : Math.random() < 0.5 ? -1 : 1;
      this.targetYaw = side * rand(0.22, 0.62);
      this.targetPitch = randGauss() * 0.24 + biasY;
      this.activity = 'тревожно озирается';
      this.nextFixation = time + rand(0.26, 0.78);
      return;
    }

    if (emotion === 'sadness') {
      // Calm, lingering, downcast gaze
      if (roll < 0.82) {
        this.targetYaw = biasX + randGauss() * 0.2;
        this.targetPitch = rand(0.18, 0.34);
        this.activity = 'печально смотрит вниз';
      } else {
        this.targetYaw = randGauss() * 0.1;
        this.targetPitch = rand(0.04, 0.14);
        this.activity = 'тихо поднимает взгляд';
      }
      this.nextFixation = time + rand(2.8, 6.2);
      return;
    }

    if (emotion === 'sleepy' && roll < 0.65) {
      this.targetYaw = randGauss() * 0.18;
      this.targetPitch = rand(0.08, 0.28) + biasY * 0.5;
      this.activity = 'тяжело дремлет';
    } else if (roll < 0.36) {
      this.targetYaw = randGauss() * (0.05 + org * 0.05) + biasX;
      this.targetPitch = randGauss() * (0.04 + org * 0.04) + biasY * 0.5;
      this.activity = emotion === 'love' ? 'тепло смотрит на вас' : 'спокойно наблюдает';
    } else if (roll < 0.54 && this.cursorSeen) {
      this.targetYaw = this.cursorYaw * 0.85;
      this.targetPitch = this.cursorPitch * 0.85;
      this.activity = 'проверяет курсор';
    } else if (roll < 0.78) {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.targetYaw = side * rand(0.28, 0.58);
      this.targetPitch = randGauss() * 0.2 + biasY;
      this.activity = 'осматривается';
    } else {
      this.targetYaw = randGauss() * 0.24;
      this.targetPitch = rand(-0.24, 0.26) + biasY;
      this.activity = 'задумался';
    }

    const baseDelay = rand(0.9, 2.9);
    const restlessness = Math.max(0.18, profile.restlessness * (0.45 + org * 0.75));
    this.nextFixation = time + baseDelay / restlessness;

    if (h2(this.targetYaw - curYaw, this.targetPitch - curPitch) > 0.46 && Math.random() < 0.34 * org) {
      this.pendingBlinkAt = time + rand(0.08, 0.24);
    }
  }

  private updateReading(time: number): boolean {
    const r = this.reading;
    if (time < r.next) return false;
    this.saccadeCount++;
    r.pos++;
    if (Math.random() < 0.11 && r.pos > 2) r.pos -= 2;
    if (r.pos >= r.steps) {
      r.pos = 0;
      r.line = (r.line + 1) % 6;
      r.steps = Math.round(rand(6, 10));
      if (Math.random() < 0.65) this.pendingBlinkAt = time + 0.04;
      r.next = time + rand(0.28, 0.52);
    } else {
      r.next = time + rand(0.15, 0.38) + (Math.random() < 0.16 ? rand(0.28, 0.72) : 0);
    }
    this.targetYaw = -0.52 + (r.pos / Math.max(1, r.steps - 1)) * 1.04 + randGauss() * 0.02;
    this.targetPitch = -0.02 + r.line * 0.062;
    this.activity = `читает · строка ${r.line + 1}`;
    return true;
  }

  private updateScan(time: number): boolean {
    const s = this.scan;
    if (time < s.next) return false;
    this.saccadeCount++;
    s.x += s.dir * rand(0.22, 0.34);
    if (s.x > 0.62) {
      s.x = 0.62;
      s.dir = -1;
      s.y = rand(-0.2, 0.22);
      s.next = time + rand(0.35, 0.65);
    } else if (s.x < -0.62) {
      s.x = -0.62;
      s.dir = 1;
      s.y = rand(-0.2, 0.22);
      s.next = time + rand(0.35, 0.65);
    } else {
      s.next = time + rand(0.18, 0.36);
    }
    this.targetYaw = s.x;
    this.targetPitch = s.y + randGauss() * 0.03;
    this.activity = 'сканирует сектор';
    return true;
  }

  private updateDream(time: number, dt: number): { didSaccade: boolean; inRemBurst: boolean } {
    const r = this.rem;
    let didSaccade = false;
    if (time > r.nextBurst) {
      r.burstUntil = time + rand(1.4, 3.6);
      r.nextBurst = r.burstUntil + rand(2.2, 6.0);
      r.nextMove = time;
      this.activity = 'REM-фаза · сновидение';
    }
    if (time < r.burstUntil) {
      if (time >= r.nextMove) {
        this.targetYaw = randGauss() * 0.56;
        this.targetPitch = randGauss() * 0.28;
        r.nextMove = time + rand(0.14, 0.42);
        this.saccadeCount++;
        didSaccade = true;
      }
      return { didSaccade, inRemBurst: true };
    }
    this.targetYaw = expApproach(this.targetYaw, 0.02, dt, 2.2);
    this.targetPitch = expApproach(this.targetPitch, -0.14, dt, 2.2);
    if (this.activity.startsWith('REM')) this.activity = 'глубокий сон';
    return { didSaccade: false, inRemBurst: false };
  }

  isInRemBurst(time: number): boolean {
    return time < this.rem.burstUntil;
  }

  update(
    time: number,
    dt: number,
    curYaw: number,
    curPitch: number,
    mode: BehaviorModeId,
    emotion: EmotionId,
    profile: EmotionProfile,
    blinkRate: number,
    organicity: number,
    isFrozen: boolean,
    blinkIdle: boolean,
    sleepFactor: number,
  ): BehaviorDecision {
    let didSaccade = false;
    const org = clamp(organicity, 0, 1.3);

    if (!isFrozen) {
      if (emotion === 'dream' || sleepFactor > 0.75) {
        didSaccade = this.updateDream(time, dt).didSaccade;
      } else if (this.manualPinned || time < this.manualUntil || mode === 'manual') {
        this.targetYaw = this.manualYaw;
        this.targetPitch = this.manualPitch;
      } else if (time < this.typingUntil) {
        this.targetYaw = this.typingX;
        this.targetPitch = 0.36;
        this.activity = 'читает ваш ввод';
      } else if (mode === 'reading') {
        didSaccade = this.updateReading(time);
      } else if (mode === 'scan') {
        didSaccade = this.updateScan(time);
      } else if (mode === 'stare') {
        if (time >= this.nextFixation) {
          this.targetYaw = randGauss() * (0.03 + org * 0.03);
          this.targetPitch = randGauss() * (0.025 + org * 0.025) + profile.gazeBiasY * 0.35;
          this.nextFixation = time + rand(0.7, 2.6);
          this.activity = emotion === 'hunt' ? 'не отрывает взгляда от цели' : 'смотрит прямо на вас';
        }
      } else if (
        mode === 'follow' &&
        this.cursorSeen &&
        time - this.cursorMovedAt < (emotion === 'sadness' ? 1.4 : emotion === 'fear' ? 1.1 : 2.8 + (1 - clamp(org, 0, 1)) * 5)
      ) {
        if (emotion === 'fear' && time >= this.nextFearDart) {
          // Even while noticing the cursor, fear flicks nervous glances away and back
          this.targetYaw = clamp(this.cursorYaw + (Math.random() < 0.5 ? -1 : 1) * rand(0.18, 0.42), -0.66, 0.66);
          this.targetPitch = clamp(this.cursorPitch + randGauss() * 0.18, -0.36, 0.36);
          this.nextFearDart = time + rand(0.32, 0.72);
          this.activity = 'пугливо следит';
          didSaccade = true;
        } else if (emotion === 'sadness') {
          this.targetYaw = this.cursorYaw * 0.55 + profile.gazeBiasX * 0.5;
          this.targetPitch = clamp(this.cursorPitch * 0.5 + 0.16, -0.1, 0.38);
          this.activity = 'тихо провожает взглядом';
        } else if (emotion !== 'fear') {
          this.targetYaw = this.cursorYaw;
          this.targetPitch = this.cursorPitch;
          this.activity = emotion === 'love' ? 'нежно провожает курсор' : 'следит за курсором';
        }
        this.nextFixation = time + rand(0.35, 1.1);
      } else if (time >= this.nextFixation) {
        this.pickAutonomousFixation(time, curYaw, curPitch, emotion, profile, org);
        didSaccade = true;
      }
    }

    const decision: BehaviorDecision = {
      targetYaw: this.targetYaw,
      targetPitch: this.targetPitch,
      didSaccade,
    };

    if (blinkRate > 0.01 && this.nextBlink > time + 100) {
      this.scheduleNextBlink(time, profile, blinkRate, org);
    }

    if (this.pendingBlinkAt > 0 && time >= this.pendingBlinkAt) {
      this.pendingBlinkAt = -1;
      if (sleepFactor < 0.5 && !isFrozen && blinkRate > 0.01) {
        decision.triggerBlink = { depth: 1, slow: 0.92 };
      }
    } else if (blinkIdle && sleepFactor < 0.5 && !isFrozen && blinkRate > 0.01 && time >= this.nextBlink) {
      const partial = Math.random() < 0.15 * clamp(org, 0, 1);
      decision.triggerBlink = {
        depth: partial ? rand(0.58, 0.84) : 1.0,
        slow: rand(0.86, 1.22),
      };
      this.scheduleNextBlink(time, profile, blinkRate, org);
    }

    return decision;
  }
}
