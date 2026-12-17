import { clamp, expApproach, h2, rand, randGauss } from './math';
import type { BehaviorModeId, EmotionId, EmotionProfile } from './types';

export interface BehaviorDecision {
  targetYaw: number;
  targetPitch: number;
  triggerBlink?: { depth: number; slow: number };
  triggerMembrane?: { strength: number; dir: number; speed: number };
  didSaccade: boolean;
}

/**
 * Decides where the organism chooses to look, when it blinks, and when
 * its translucent nictitating membrane flickers sideways across the cornea.
 *
 * Uses skewed random intervals and cross-coupled triggers (e.g., big
 * saccades pulling blinks, return sweeps in reading, boredom after a
 * motionless cursor) so the creature never falls into a predictable loop.
 */
export class BehaviorEngine {
  activity = 'пробуждается';
  saccadeCount = 0;

  private targetYaw = 0.08;
  private targetPitch = 0.06;

  private cursorYaw = 0;
  private cursorPitch = 0;
  private cursorMovedAt = -20;
  private cursorSeen = false;

  private manualYaw = 0;
  private manualPitch = 0;
  private manualUntil = 0;
  private manualPinned = false;

  private typingUntil = 0;
  private typingX = -0.22;

  private nextFixation = 1.1;
  private nextBlink = 2.4;
  private pendingBlinkAt = -1;
  private nextMembrane = 5.2;
  private pendingMembraneAt = -1;

  private reading = { line: 0, pos: 0, steps: 7, next: 0 };
  private scan = { dir: 1, x: -0.55, y: 0.0, next: 0 };
  private rem = { burstUntil: 0, nextBurst: 2.8, nextMove: 0 };

  noticeCursor(time: number, yaw: number, pitch: number, mode: BehaviorModeId) {
    const moved = h2(yaw - this.cursorYaw, pitch - this.cursorPitch);
    this.cursorYaw = clamp(yaw, -0.72, 0.72);
    this.cursorPitch = clamp(pitch, -0.48, 0.48);
    this.cursorSeen = true;
    if (moved > 0.012) this.cursorMovedAt = time;
    if (moved > 0.58 && mode === 'follow' && Math.random() < 0.45) {
      this.pendingBlinkAt = time + rand(0.08, 0.22);
    }
  }

  noticeTyping(time: number, charCount: number) {
    this.typingUntil = time + 1.25;
    this.typingX = clamp(-0.36 + charCount * 0.013, -0.36, 0.34);
    if (Math.random() < 0.04) this.pendingBlinkAt = time + rand(0.06, 0.28);
  }

  lookAt(
    time: number,
    yaw: number,
    pitch: number,
    curYaw: number,
    curPitch: number,
    duration = 2.4,
    label = 'смотрит туда, куда указали',
    pin = false,
  ) {
    this.manualYaw = clamp(yaw, -0.72, 0.72);
    this.manualPitch = clamp(pitch, -0.48, 0.48);
    this.manualPinned = pin;
    this.manualUntil = pin ? Infinity : time + duration;
    this.activity = label;
    this.saccadeCount++;
    if (h2(this.manualYaw - curYaw, this.manualPitch - curPitch) > 0.44 && Math.random() < 0.55) {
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

  scheduleMembraneSoon(time: number, delay = 0.18) {
    this.pendingMembraneAt = time + delay;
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
      this.activity = 'не сводит с вас взгляда';
    } else if (mode === 'auto') {
      this.activity = 'существует само по себе';
    } else if (mode === 'manual') {
      this.manualPinned = true;
      this.activity = 'удерживает направление';
    } else {
      this.activity = this.cursorSeen ? 'следит за курсором' : 'вслушивается в темноту';
    }
  }

  onEmotionChange(time: number, emotion: EmotionId, curYaw: number, curPitch: number) {
    if (emotion === 'dream') {
      this.rem.nextBurst = time + rand(2.2, 4.8);
      this.activity = 'погружается в сон';
    } else if (emotion === 'shock') {
      this.lookAt(time, this.cursorSeen ? this.cursorYaw : curYaw, this.cursorSeen ? this.cursorPitch : curPitch, curYaw, curPitch, 1.5, 'замерло в шоке');
    } else if (emotion === 'rage' || emotion === 'hunt') {
      this.lookAt(time, this.cursorSeen ? this.cursorYaw * 0.7 : 0, -0.02, curYaw, curPitch, 2.2, emotion === 'hunt' ? 'взяло цель на прицел' : 'сверлит напряжённым взглядом');
    } else if (emotion === 'disgust') {
      const away = (this.cursorYaw >= 0 ? -1 : 1) * rand(0.32, 0.56);
      this.lookAt(time, away, -0.08, curYaw, curPitch, 1.6, 'отворачивается с отвращением');
      this.scheduleMembraneSoon(time, 0.22);
    } else if (emotion === 'love') {
      this.lookAt(time, this.cursorSeen ? this.cursorYaw * 0.35 : 0, 0.0, curYaw, curPitch, 2.4, 'мягко удерживает взгляд');
    } else if (emotion === 'awe') {
      this.lookAt(time, randGauss() * 0.12, -0.22, curYaw, curPitch, 3.0, 'смотрит вглубь пустоты');
    } else if (emotion === 'fear') {
      this.nextFixation = time + 0.18;
      this.scheduleMembraneSoon(time, 0.3);
    }
    this.nextBlink = Math.min(this.nextBlink, time + rand(1.4, 4.8));
  }

  private scheduleNextBlink(time: number, profile: EmotionProfile, blinkRate: number, organicity: number) {
    const [a, b] = profile.blinkInterval;
    const rate = Math.max(0.08, blinkRate);
    const skew = 1.15 + organicity * 0.8;
    const span = (a + (b - a) * Math.pow(Math.random(), skew)) / rate;
    this.nextBlink = time + clamp(span, 0.45, 42);
  }

  private scheduleNextMembrane(time: number, profile: EmotionProfile, organicity: number) {
    const rate = Math.max(0.05, profile.membraneRate * (0.4 + organicity * 0.9));
    this.nextMembrane = time + (4.2 + Math.pow(Math.random(), 1.5) * 14) / rate;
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
    const biasY = profile.gazeBiasY;

    if (emotion === 'fear') {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.targetYaw = side * rand(0.28, 0.68);
      this.targetPitch = randGauss() * 0.28 + biasY;
      this.activity = 'тревожно озирается';
    } else if (emotion === 'sleepy' && roll < 0.6) {
      this.targetYaw = randGauss() * 0.2;
      this.targetPitch = rand(0.08, 0.34) + biasY;
      this.activity = 'тяжело дремлет';
    } else if (emotion === 'sadness' && roll < 0.62) {
      this.targetYaw = randGauss() * 0.26;
      this.targetPitch = rand(0.16, 0.38);
      this.activity = 'опустило взгляд';
    } else if (emotion === 'suspicion') {
      const side = this.targetYaw > 0 ? -1 : 1;
      this.targetYaw = side * rand(0.38, 0.68);
      this.targetPitch = randGauss() * 0.1;
      this.activity = 'недоверчиво прощупывает края';
    } else if (emotion === 'awe' && roll < 0.7) {
      this.targetYaw = randGauss() * 0.18;
      this.targetPitch = rand(-0.3, -0.06);
      this.activity = 'заворожённо наблюдает';
    } else if (roll < 0.32) {
      this.targetYaw = randGauss() * (0.06 + organicity * 0.05);
      this.targetPitch = randGauss() * (0.04 + organicity * 0.04) + biasY * 0.5;
      this.activity = emotion === 'love' ? 'тепло смотрит на вас' : 'изучает вас';
    } else if (roll < 0.44) {
      this.targetYaw = randGauss() * 0.3;
      this.targetPitch = rand(0.28, 0.44);
      this.activity = 'разглядывает командную строку';
    } else if (roll < 0.58 && this.cursorSeen) {
      this.targetYaw = this.cursorYaw;
      this.targetPitch = this.cursorPitch;
      this.activity = 'проверяет неподвижный курсор';
    } else if (roll < 0.76) {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.targetYaw = side * rand(0.42, 0.7);
      this.targetPitch = randGauss() * 0.24 + biasY;
      this.activity = 'уловило движение в стороне';
    } else {
      this.targetYaw = randGauss() * 0.54;
      this.targetPitch = randGauss() * 0.32 + biasY;
      this.activity = 'вглядывается в пустоту';
    }

    this.targetYaw = clamp(this.targetYaw, -0.72, 0.72);
    this.targetPitch = clamp(this.targetPitch, -0.48, 0.48);

    const longPause = Math.random() < 0.14 + (1 - organicity) * 0.08;
    const baseDelay = longPause ? rand(2.5, 5.4) : rand(0.42, 2.3);
    const restlessness = Math.max(0.18, profile.restlessness * (0.45 + organicity * 0.8));
    this.nextFixation = time + baseDelay / restlessness;

    if (h2(this.targetYaw - curYaw, this.targetPitch - curPitch) > 0.46 && Math.random() < 0.36 * organicity) {
      this.pendingBlinkAt = time + rand(0.08, 0.24);
    }
  }

  private updateReading(time: number): boolean {
    const r = this.reading;
    if (time < r.next) return false;
    this.saccadeCount++;
    r.pos++;
    if (Math.random() < 0.11 && r.pos > 2) r.pos -= 2; // occasional regression
    if (r.pos >= r.steps) {
      r.pos = 0;
      r.line = (r.line + 1) % 6;
      r.steps = Math.round(rand(6, 10));
      if (Math.random() < 0.68) this.pendingBlinkAt = time + 0.04;
      r.next = time + rand(0.28, 0.52);
    } else {
      r.next = time + rand(0.15, 0.38) + (Math.random() < 0.16 ? rand(0.28, 0.72) : 0);
    }
    this.targetYaw = -0.54 + (r.pos / Math.max(1, r.steps - 1)) * 1.06 + randGauss() * 0.02;
    this.targetPitch = -0.02 + r.line * 0.068;
    this.activity = `читает · строка ${r.line + 1}`;
    return true;
  }

  private updateScan(time: number): boolean {
    const s = this.scan;
    if (time < s.next) return false;
    this.saccadeCount++;
    s.x += s.dir * rand(0.22, 0.34);
    if (s.x > 0.66) {
      s.x = 0.66;
      s.dir = -1;
      s.y = rand(-0.22, 0.24);
      s.next = time + rand(0.35, 0.65);
    } else if (s.x < -0.66) {
      s.x = -0.66;
      s.dir = 1;
      s.y = rand(-0.22, 0.24);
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
      r.nextBurst = r.burstUntil + rand(2.2, 6.2);
      r.nextMove = time;
      this.activity = 'REM-фаза · сновидение под веками';
    }
    if (time < r.burstUntil) {
      if (time >= r.nextMove) {
        this.targetYaw = randGauss() * 0.62;
        this.targetPitch = randGauss() * 0.34;
        r.nextMove = time + rand(0.12, 0.44);
        this.saccadeCount++;
        didSaccade = true;
      }
      return { didSaccade, inRemBurst: true };
    }
    this.targetYaw = expApproach(this.targetYaw, 0.04, dt, 2.2);
    this.targetPitch = expApproach(this.targetPitch, -0.18, dt, 2.2); // Bell's phenomenon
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

    if (!isFrozen) {
      if (emotion === 'dream' || sleepFactor > 0.75) {
        didSaccade = this.updateDream(time, dt).didSaccade;
      } else if (this.manualPinned || time < this.manualUntil || mode === 'manual') {
        this.targetYaw = this.manualYaw;
        this.targetPitch = this.manualPitch;
      } else if (time < this.typingUntil) {
        this.targetYaw = this.typingX;
        this.targetPitch = 0.44;
        this.activity = 'читает ваш ввод';
      } else if (mode === 'reading') {
        didSaccade = this.updateReading(time);
      } else if (mode === 'scan') {
        didSaccade = this.updateScan(time);
      } else if (mode === 'stare') {
        if (time >= this.nextFixation) {
          this.targetYaw = randGauss() * (0.04 + organicity * 0.04);
          this.targetPitch = randGauss() * (0.03 + organicity * 0.03) + profile.gazeBiasY * 0.4;
          this.nextFixation = time + rand(0.7, 2.8);
          this.activity = emotion === 'hunt' ? 'не отрывает взгляда от цели' : 'смотрит прямо на вас';
        }
      } else if (mode === 'follow' && this.cursorSeen && time - this.cursorMovedAt < (2.8 + (1 - organicity) * 6)) {
        this.targetYaw = this.cursorYaw;
        this.targetPitch = this.cursorPitch;
        this.activity = emotion === 'love' ? 'нежно провожает курсор' : 'следит за курсором';
        this.nextFixation = time + rand(0.4, 1.3);
      } else if (time >= this.nextFixation) {
        this.pickAutonomousFixation(time, curYaw, curPitch, emotion, profile, organicity);
        didSaccade = true;
      }
    }

    const decision: BehaviorDecision = {
      targetYaw: this.targetYaw,
      targetPitch: this.targetPitch,
      didSaccade,
    };

    // Blink scheduling
    if (this.pendingBlinkAt > 0 && time >= this.pendingBlinkAt) {
      this.pendingBlinkAt = -1;
      if (sleepFactor < 0.5 && !isFrozen) {
        decision.triggerBlink = { depth: 1, slow: 0.92 };
      }
    } else if (blinkIdle && sleepFactor < 0.5 && !isFrozen && time >= this.nextBlink) {
      const partial = Math.random() < 0.18 * organicity;
      decision.triggerBlink = {
        depth: partial ? rand(0.55, 0.84) : 1.0,
        slow: rand(0.84, 1.24),
      };
      this.scheduleNextBlink(time, profile, blinkRate, organicity);
    }

    // Translucent nictitating membrane sweep
    if (this.pendingMembraneAt > 0 && time >= this.pendingMembraneAt) {
      this.pendingMembraneAt = -1;
      if (sleepFactor < 0.5) {
        decision.triggerMembrane = {
          strength: rand(0.65, 1.0),
          dir: Math.random() < 0.72 ? -1 : 1,
          speed: rand(0.95, 1.45),
        };
      }
    } else if (sleepFactor < 0.45 && !isFrozen && time >= this.nextMembrane) {
      decision.triggerMembrane = {
        strength: Math.random() < 0.4 ? rand(0.38, 0.68) : rand(0.78, 1.0),
        dir: Math.random() < 0.76 ? -1 : 1,
        speed: rand(0.8, 1.4),
      };
      this.scheduleNextMembrane(time, profile, organicity);
    }

    return decision;
  }
}
