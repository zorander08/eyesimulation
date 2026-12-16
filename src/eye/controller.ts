import { AnimationEngine } from './animation';
import { DEFAULT_CONFIG, IRISES, ORGANISMS } from './config';
import { describePupilShape, EMOTIONS } from './emotions';
import { GLYPH_STYLES } from './glyphs';
import { clamp } from './math';
import { COLOR_MODES } from './palettes';
import type {
  BehaviorModeId,
  CellFillMode,
  ColorModeId,
  CommandResult,
  EmotionId,
  EyeConfig,
  EyeEvent,
  EyeLogKind,
  EyePose,
  EyeTelemetry,
  GlyphStyleId,
  IrisId,
  OrganismId,
} from './types';

export type EyeListener = (event: EyeEvent) => void;

const EMOTION_RESPONSES: Record<EmotionId, string> = {
  neutral: 'дыхание выровнялось. организм снова наблюдает спокойно.',
  shock: 'зрачок мгновенно раскрылся, реснички встали дыбом — короткое замирание.',
  love: 'зрачок стал мягким и широким, внизу радужки вспыхнуло тёплое свечение.',
  rage: 'зрачок сжался в бритвенную щель. багровый прилив прошёл по мантии.',
  fear: 'широкий дрожащий зрачок. взгляд мечется, мигательная плёнка наготове.',
  curiosity: 'радужка мягко перестроила фокус — ему интересно, что вы делаете.',
  focus: 'зрачок стянулся в точку. ни одного лишнего движения.',
  disgust: 'асимметричный перекос и лёгкое отторжение. плёнка прикрыла край.',
  sadness: 'верхний край опустился, вдоль кромки собралась влажная полоса.',
  sleepy: 'створки тяжелеют, моргания становятся долгими и вязкими.',
  suspicion: 'зрачок вытянулся в горизонтальную W-щель каракатицы и сканирует.',
  awe: 'глубокая шестилепестковая бездна. взгляд уплыл вверх в тишину.',
  hunt: 'вертикальный кинжал. моргание почти остановлено, цель захвачена.',
  dream: 'створки сомкнулись. подождите — под мембраной начнутся REM-сны.',
};

export const CLI_COMPLETIONS = [
  'emotion neutral', 'emotion shock', 'emotion love', 'emotion rage', 'emotion fear',
  'emotion curiosity', 'emotion focus', 'emotion disgust', 'emotion sadness', 'emotion sleepy',
  'emotion suspicion', 'emotion awe', 'emotion hunt', 'emotion dream',
  'intensity 80', 'auto-return on', 'auto-return off',
  'style ascii', 'style dense', 'style symbolic', 'style geometric',
  'style hybrid', 'style etching', 'style genome', 'style signal',
  'color truecolor', 'color 256', 'color 16', 'color mono', 'color amber',
  'color cold', 'color biolum', 'color thermal', 'color sanguine', 'color mycelium',
  'fill void', 'fill veil', 'fill solid',
  'iris ochre', 'iris cephalopod', 'iris glaucous', 'iris amber',
  'iris crimson', 'iris violet', 'iris emerald', 'iris albino',
  'body abyssal', 'body chitin', 'body opal', 'body lichen', 'body obsidian', 'body sanguine',
  'mode follow', 'mode auto', 'mode stare', 'mode reading', 'mode scan', 'mode manual',
  'look left', 'look right', 'look up', 'look down', 'look center',
  'blink', 'blink slow', 'double blink', 'membrane', 'nictitate',
  'pupil 1.2', 'light 20', 'light 85', 'dark', 'bright',
  'speed 1.0', 'organicity 80', 'boo', 'poke', 'sleep', 'wake',
  'filaments', 'spores', 'studio', 'api', 'help', 'status', 'reset',
  'snapshot', 'ansi', 'ansi256', 'text', 'copy', 'python', 'clear',
  'привет', 'кто ты', 'моргни', 'читай', 'скан', 'спи', 'проснись',
];

/**
 * Framework-agnostic controller & public AI-agent API for the Uncanny Eye.
 *
 * External agents can instantiate/bind to this controller directly, drive
 * it through `window.__UNCANNY_EYE__`, or send structured `postMessage`
 * payloads `{ source: 'uncanny-eye-agent', method, args }`.
 */
export class EyeController {
  readonly animation = new AnimationEngine();
  private config: EyeConfig;
  private previewOverride: Partial<EyeConfig> | null = null;
  private listeners = new Set<EyeListener>();
  private lastTelemetry: EyeTelemetry;

  constructor(initial?: Partial<EyeConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...initial };
    this.animation.emotions.setEmotion(this.config.emotion, this.config.intensity);
    this.animation.behavior.onModeChange(0, this.config.behavior);
    this.lastTelemetry = {
      emotion: this.config.emotion,
      intensity: this.config.intensity,
      behavior: this.config.behavior,
      activity: 'пробуждается',
      yaw: 0,
      pitch: 0,
      pupilMm: 4.5,
      pupilShape: 'овоид',
      lid: 0,
      membrane: 0,
      blinkCount: 0,
      nictitateCount: 0,
      saccadeCount: 0,
      fps: 60,
      frameMs: 0,
      cols: 0,
      rows: 0,
    };
  }

  subscribe(listener: EyeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: EyeEvent) {
    for (const l of this.listeners) l(event);
  }

  log(text: string, kind: EyeLogKind = 'eye') {
    this.emit({ type: 'log', kind, text });
  }

  getConfig(): EyeConfig {
    return { ...this.config };
  }

  /** Effective config including any transient hover-preview inside the Visual Studio. */
  getEffectiveConfig(): EyeConfig {
    return this.previewOverride ? { ...this.config, ...this.previewOverride } : this.config;
  }

  setPreview(partial: Partial<EyeConfig> | null) {
    this.previewOverride = partial;
  }

  setConfig(partial: Partial<EyeConfig>, silent = false) {
    const prev = this.config;
    const next: EyeConfig = {
      ...prev,
      ...partial,
      intensity: clamp(partial.intensity ?? prev.intensity, 0, 1),
      light: clamp(partial.light ?? prev.light, 0, 1),
      pupilScale: clamp(partial.pupilScale ?? prev.pupilScale, 0.4, 2.0),
      speed: clamp(partial.speed ?? prev.speed, 0.15, 3.0),
      blinkRate: clamp(partial.blinkRate ?? prev.blinkRate, 0.08, 3.5),
      organicity: clamp(partial.organicity ?? prev.organicity, 0, 1),
      zoom: clamp(partial.zoom ?? prev.zoom, 0.65, 1.9),
      density: clamp(partial.density ?? prev.density, 0.78, 1.55),
    };
    this.config = next;

    if (partial.emotion !== undefined && partial.emotion !== prev.emotion) {
      const wasDream = prev.emotion === 'dream';
      this.animation.emotions.setEmotion(next.emotion, next.intensity);
      this.animation.behavior.onEmotionChange(this.animation.time, next.emotion, this.animation.yaw, this.animation.pitch);
      if (wasDream && next.emotion !== 'dream') {
        this.animation.behavior.scheduleBlinkSoon(this.animation.time, 0.65);
        this.animation.nictitate(0.75, 0.85, -1);
      }
      this.emit({ type: 'emotionChange', emotion: next.emotion, intensity: next.intensity });
    } else if (partial.intensity !== undefined) {
      this.animation.emotions.setIntensity(next.intensity);
    }

    if (partial.behavior !== undefined && partial.behavior !== prev.behavior) {
      this.animation.behavior.onModeChange(this.animation.time, next.behavior);
    }

    if (partial.light !== undefined && next.light - prev.light > 0.36) {
      this.animation.flinchStimulus(0.55, 0.2);
      this.blink({ depth: 1, slow: 0.78 });
      if (!silent) this.log('резкая вспышка света — зрачок сужается, створки щурятся.');
    }

    this.emit({ type: 'configChange', config: this.getConfig() });
  }

  // --------------------------------------------------- High-level AI/User API

  setEmotion(emotion: EmotionId, opts?: { intensity?: number; silent?: boolean }) {
    const intensity = opts?.intensity ?? this.config.intensity;
    this.setConfig({ emotion, intensity }, opts?.silent);
    if (!opts?.silent) this.log(EMOTION_RESPONSES[emotion]);
  }

  pulseEmotion(emotion: EmotionId, strength = 0.85, decaySec = 0.9) {
    this.animation.emotions.pulse(emotion, strength, decaySec);
  }

  setIntensity(intensity: number) {
    this.setConfig({ intensity });
  }

  setBehavior(behavior: BehaviorModeId) {
    this.setConfig({ behavior });
  }

  setStyle(glyphStyle: GlyphStyleId) {
    this.setConfig({ glyphStyle });
  }

  setColorMode(colorMode: ColorModeId) {
    this.setConfig({ colorMode });
  }

  setCellFill(cellFill: CellFillMode) {
    this.setConfig({ cellFill });
  }

  setIris(iris: IrisId) {
    this.setConfig({ iris });
    this.blink({ depth: 0.92, slow: 0.85 });
    this.animation.dilate(0.2);
  }

  setOrganism(organism: OrganismId) {
    this.setConfig({ organism });
    this.nictitate(0.68);
  }

  /** Direct the gaze in radians (yaw: -0.72..0.72, pitch: -0.48..0.48). */
  lookAt(yaw: number, pitch: number, opts?: { duration?: number; label?: string; pin?: boolean }) {
    this.animation.behavior.lookAt(
      this.animation.time,
      yaw,
      pitch,
      this.animation.yaw,
      this.animation.pitch,
      opts?.duration ?? 2.4,
      opts?.label ?? 'смотрит в заданную точку',
      opts?.pin ?? this.config.behavior === 'manual',
    );
  }

  /** Normalized agent-friendly target in [-1..1] screen coordinates. */
  setTarget(nx: number, ny: number, opts?: { duration?: number; pin?: boolean }) {
    this.lookAt(clamp(nx, -1, 1) * 0.68, clamp(ny, -1, 1) * 0.44, opts);
  }

  clearGaze() {
    this.animation.behavior.clearManual();
    if (this.config.behavior === 'manual') this.setConfig({ behavior: 'follow' });
  }

  noticePointer(nx: number, ny: number) {
    this.animation.behavior.noticeCursor(
      this.animation.time,
      clamp(nx, -1.1, 1.1) * 0.64,
      clamp(ny, -1.1, 1.1) * 0.42,
      this.config.behavior,
    );
  }

  noticeTyping(charCount: number) {
    this.animation.behavior.noticeTyping(this.animation.time, charCount);
  }

  blink(opts?: { depth?: number; slow?: number; double?: boolean }) {
    const onBlink = (depth: number) => this.emit({ type: 'blink', depth });
    if (opts?.double) this.animation.doubleBlink(onBlink);
    else this.animation.blink(opts?.depth ?? 1, opts?.slow ?? 1, onBlink);
  }

  nictitate(strength = 0.92, dir: -1 | 1 = -1) {
    this.animation.nictitate(strength, 1.0, dir, (s) => this.emit({ type: 'nictitate', strength: s }));
  }

  startle(intensity = 0.95) {
    this.animation.flinchStimulus(intensity, 0.95);
    this.animation.emotions.pulse('shock', intensity, 1.25);
    this.blink({ depth: 1, slow: 0.62 });
    this.lookAt(this.animation.yaw * 0.4, -0.04, { duration: 1.6, label: 'вздрогнуло и замерло' });
    this.emit({ type: 'startle', intensity });
  }

  poke() {
    this.animation.flinchStimulus(1.0, 0.65);
    this.animation.emotions.pulse('rage', 0.55, 1.4);
    this.blink({ double: true });
    this.nictitate(0.96, Math.random() < 0.5 ? -1 : 1);
    this.lookAt((Math.random() < 0.5 ? -1 : 1) * 0.42, 0.14, {
      duration: 1.5,
      label: 'отдёрнулось от прикосновения',
    });
    this.emit({ type: 'poke' });
  }

  reboot() {
    this.animation.reboot();
  }

  reset() {
    this.setConfig({ ...DEFAULT_CONFIG });
    this.clearGaze();
    this.log('параметры возвращены к исходному состоянию.', 'sys');
  }

  /** Advance simulation by dt seconds (called by the render host). */
  step(dt: number): EyePose {
    const cfg = this.getEffectiveConfig();
    return this.animation.step(dt, cfg, {
      onBlink: (depth) => this.emit({ type: 'blink', depth }),
      onNictitate: (strength) => this.emit({ type: 'nictitate', strength }),
      onSaccade: (yaw, pitch) => this.emit({ type: 'saccade', yaw, pitch }),
      onEmotionDecay: () => {
        if (this.config.emotion !== 'neutral') {
          this.config = { ...this.config, emotion: 'neutral', intensity: 0.9 };
          this.emit({ type: 'emotionChange', emotion: 'neutral', intensity: 0.9 });
          this.emit({ type: 'configChange', config: this.getConfig() });
          this.log('эмоция утихла — организм вернулся в нейтральное равновесие.', 'sys');
        }
      },
      onBootComplete: () => {
        this.log('организм сфокусировался на вас. введите help или нажмите на эмоции.');
      },
    });
  }

  recordFrameStats(pose: EyePose, fps: number, frameMs: number, cols: number, rows: number) {
    this.lastTelemetry = {
      emotion: this.animation.emotions.target,
      intensity: this.animation.emotions.intensity,
      behavior: this.config.behavior,
      activity: this.animation.behavior.activity,
      yaw: pose.yaw,
      pitch: pose.pitch,
      pupilMm: pose.pupil * 12,
      pupilShape: describePupilShape(pose.profile),
      lid: pose.lid,
      membrane: pose.membrane,
      blinkCount: this.animation.blinkCount,
      nictitateCount: this.animation.nictitateCount,
      saccadeCount: this.animation.behavior.saccadeCount,
      fps,
      frameMs,
      cols,
      rows,
    };
  }

  getTelemetry(): EyeTelemetry {
    return { ...this.lastTelemetry };
  }

  getState() {
    return { config: this.getConfig(), telemetry: this.getTelemetry() };
  }

  // ------------------------------------------------ CLI / Natural Command API

  executeCommand(raw: string): CommandResult {
    const input = raw.trim();
    if (!input) return { ok: true, message: '', kind: 'sys' };
    const s = input.toLowerCase().replace(/[.!?]+$/, '');
    const tokens = s.split(/\s+/);
    const has = (...words: string[]) => words.some((w) => s === w || s.startsWith(w + ' ') || s.includes(' ' + w));
    const num = () => {
      const m = s.match(/-?\d+(?:[.,]\d+)?/);
      return m ? Number(m[0].replace(',', '.')) : null;
    };

    if (has('help', 'помощь', 'man', '?')) return { ok: true, message: 'открываю справочник команд.', kind: 'sys', action: 'help' };
    if (has('studio', 'студия', 'presets', 'режимы')) return { ok: true, message: 'открываю студию режимов и палитр.', kind: 'sys', action: 'studio' };
    if (has('api', 'agent', 'агент', 'sdk')) return { ok: true, message: 'открываю документацию API и экспорт eye.py.', kind: 'sys', action: 'api' };
    if (has('clear', 'cls', 'очистить')) return { ok: true, message: '', kind: 'sys', action: 'clear' };
    if (has('reset', 'сброс')) { this.reset(); return { ok: true, message: 'сброшено.', kind: 'sys' }; }
    if (has('fullscreen', 'полный')) return { ok: true, message: 'полноэкранный режим.', kind: 'sys', action: 'fullscreen' };
    if (has('python', 'eye.py', 'скачать')) return { ok: true, message: 'сохраняю автономный eye.py.', kind: 'sys', action: 'python' };
    if (has('ansi256')) return { ok: true, message: 'сохраняю 256-цветный кадр .ans.', kind: 'sys', action: 'ansi256' };
    if (has('ansi')) return { ok: true, message: 'сохраняю true-colour кадр .ans.', kind: 'sys', action: 'ansi' };
    if (has('snapshot', 'photo', 'фото', 'снимок', 'png')) {
      this.animation.behavior.scheduleBlinkSoon(this.animation.time, 0.25);
      return { ok: true, message: 'снимок сделан. организм моргнул от вспышки.', kind: 'eye', action: 'snapshot' };
    }
    if (has('text', 'txt', 'текст')) return { ok: true, message: 'экспортирую чистый ASCII (.txt).', kind: 'sys', action: 'text' };
    if (has('copy', 'копировать')) return { ok: true, message: 'копирую ANSI-кадр в буфер обмена.', kind: 'sys', action: 'copy' };

    if (has('status', 'статус', 'info')) {
      const t = this.lastTelemetry;
      const c = this.config;
      return {
        ok: true,
        kind: 'sys',
        message: `pid 1977 · ${EMOTIONS[t.emotion].label} (${Math.round(t.intensity * 100)}%) · зрачок ${t.pupilMm.toFixed(1)} мм (${t.pupilShape}) · ${c.glyphStyle}×${c.colorMode} · ${t.cols}×${t.rows} · морганий ${t.blinkCount} · плёнка ${t.nictitateCount}`,
      };
    }

    // Emotions
    const emotionMap: Record<string, EmotionId> = {
      neutral: 'neutral', calm: 'neutral', нейтрально: 'neutral', спокойно: 'neutral',
      shock: 'shock', шок: 'shock', удивление: 'shock',
      love: 'love', affection: 'love', привязанность: 'love', любовь: 'love', тепло: 'love', нежность: 'love',
      rage: 'rage', angry: 'rage', fury: 'rage', бешенство: 'rage', гнев: 'rage', ярость: 'rage', злись: 'rage',
      fear: 'fear', scared: 'fear', страх: 'fear', испуг: 'fear', бойся: 'fear',
      curiosity: 'curiosity', curious: 'curiosity', любопытство: 'curiosity', интерес: 'curiosity',
      focus: 'focus', концентрация: 'focus', фокус: 'focus', внимание: 'focus',
      disgust: 'disgust', отвращение: 'disgust', фу: 'disgust',
      sadness: 'sadness', sad: 'sadness', грусть: 'sadness', печаль: 'sadness',
      sleepy: 'sleepy', tired: 'sleepy', сонливость: 'sleepy', усталость: 'sleepy',
      suspicion: 'suspicion', suspicious: 'suspicion', подозрение: 'suspicion', прищур: 'suspicion',
      awe: 'awe', wonder: 'awe', trance: 'awe', благоговение: 'awe', транс: 'awe',
      hunt: 'hunt', predator: 'hunt', охота: 'hunt', хищник: 'hunt',
      dream: 'dream', sleep: 'dream', rem: 'dream', спи: 'dream', сон: 'dream', засни: 'dream',
    };
    const eKey = tokens.find((tok) => emotionMap[tok]);
    if (eKey && (has('emotion', 'mood', 'эмоция', 'настроение') || tokens.length <= 2)) {
      const em = emotionMap[eKey];
      const n = num();
      const intensity = n !== null ? (n > 1 ? n / 100 : n) : undefined;
      this.setEmotion(em, { intensity, silent: true });
      return { ok: true, message: EMOTION_RESPONSES[em], kind: 'eye' };
    }
    if (has('wake', 'проснись', 'вставай')) {
      this.setEmotion('sleepy', { intensity: 0.7, silent: true });
      setTimeout(() => { if (this.config.emotion === 'sleepy') this.setEmotion('neutral', { silent: true }); }, 2400);
      return { ok: true, message: 'створки неохотно приоткрываются, плёнка сходит с роговицы.', kind: 'eye' };
    }

    // Glyph styles
    const styleMap: Record<string, GlyphStyleId> = {
      ascii: 'ascii', classic: 'ascii',
      dense: 'dense', плотный: 'dense',
      symbolic: 'symbolic', symbols: 'symbolic', спецсимволы: 'symbolic', символы: 'symbolic',
      geometric: 'geometric', geom: 'geometric', геометрия: 'geometric',
      hybrid: 'hybrid', mixed: 'hybrid', смешанный: 'hybrid',
      etching: 'etching', hatch: 'etching', гравюра: 'etching', офорт: 'etching',
      genome: 'genome', bio: 'genome', dna: 'genome', геном: 'genome',
      signal: 'signal', hex: 'signal', сигнал: 'signal',
    };
    if (has('style', 'glyph', 'glyphs', 'стиль', 'шрифт')) {
      const sk = tokens.find((tok) => styleMap[tok]);
      if (sk) {
        const id = styleMap[sk];
        this.setStyle(id);
        return { ok: true, message: `набор символов: ${GLYPH_STYLES[id].label}.`, kind: 'sys' };
      }
    }

    // Color modes
    const colorMap: Record<string, ColorModeId> = {
      truecolor: 'truecolor', rgb: 'truecolor', '24bit': 'truecolor',
      '256': 'ansi256', ansi256: 'ansi256',
      '16': 'ansi16', ansi16: 'ansi16', vga: 'ansi16',
      mono: 'mono', monochrome: 'mono', моно: 'mono', монохром: 'mono',
      amber: 'amber', янтарь: 'amber',
      cold: 'cold-organic', 'cold-organic': 'cold-organic', холодный: 'cold-organic',
      biolum: 'biolum', neon: 'biolum', био: 'biolum',
      thermal: 'thermal', ir: 'thermal', термо: 'thermal',
      sanguine: 'sanguine', ink: 'sanguine', сангвина: 'sanguine',
      mycelium: 'mycelium', spore: 'mycelium', мицелий: 'mycelium',
    };
    if (has('color', 'colour', 'palette', 'render', 'цвет', 'палитра')) {
      const ck = tokens.find((tok) => colorMap[tok]);
      if (ck && !(has('iris', 'радужка') && ck === 'amber')) {
        const id = colorMap[ck];
        this.setColorMode(id);
        return { ok: true, message: `цветовая система: ${COLOR_MODES[id].label}.`, kind: 'sys' };
      }
    }

    // Cell fill
    const fillMap: Record<string, CellFillMode> = {
      void: 'void', pure: 'void', none: 'void', пустота: 'void',
      veil: 'veil', soft: 'veil', вуаль: 'veil',
      solid: 'solid', rich: 'solid', full: 'solid', плотный: 'solid',
    };
    if (has('fill', 'bg', 'фон', 'заливка')) {
      const fk = tokens.find((tok) => fillMap[tok]);
      if (fk) {
        this.setCellFill(fillMap[fk]);
        return { ok: true, message: `фон клетки: ${fillMap[fk]}.`, kind: 'sys' };
      }
    }

    // Iris pigments
    const irisMap: Record<string, IrisId> = {
      ochre: 'ochre', hazel: 'ochre', охра: 'ochre',
      cephalopod: 'cephalopod', squid: 'cephalopod', teal: 'cephalopod', каракатица: 'cephalopod',
      glaucous: 'glaucous', blue: 'glaucous', ice: 'glaucous', голубой: 'glaucous', лёд: 'glaucous',
      amber: 'amber', gold: 'amber', янтарь: 'amber',
      crimson: 'crimson', red: 'crimson', рубин: 'crimson', красный: 'crimson',
      violet: 'violet', purple: 'violet', фиолетовый: 'violet',
      emerald: 'emerald', green: 'emerald', jade: 'emerald', зелёный: 'emerald',
      albino: 'albino', pearl: 'albino', white: 'albino', альбинос: 'albino',
    };
    if (has('iris', 'радужка')) {
      const ik = tokens.find((tok) => irisMap[tok]);
      if (ik) {
        this.setIris(irisMap[ik]);
        return { ok: true, message: `пигмент радужки: ${IRISES[irisMap[ik]].label}.`, kind: 'eye' };
      }
    }

    // Organism mantle pigments
    const bodyMap: Record<string, OrganismId> = {
      abyssal: 'abyssal', абиссаль: 'abyssal',
      chitin: 'chitin', хитин: 'chitin',
      opal: 'opal', опал: 'opal',
      lichen: 'lichen', лишайник: 'lichen',
      obsidian: 'obsidian', обсидиан: 'obsidian',
      sanguine: 'sanguine', препарат: 'sanguine',
    };
    if (has('body', 'mantle', 'organism', 'skin', 'мантия', 'тело', 'ткань')) {
      const bk = tokens.find((tok) => bodyMap[tok]);
      if (bk) {
        this.setOrganism(bodyMap[bk]);
        return { ok: true, message: `оболочка организма: ${ORGANISMS[bodyMap[bk]].label}.`, kind: 'eye' };
      }
    }

    // Behavior modes
    const modeMap: Record<string, BehaviorModeId> = {
      follow: 'follow', cursor: 'follow', следи: 'follow', курсор: 'follow',
      auto: 'auto', autonomous: 'auto', сам: 'auto', автономно: 'auto',
      stare: 'stare', пристально: 'stare',
      reading: 'reading', read: 'reading', читай: 'reading', чтение: 'reading',
      scan: 'scan', скан: 'scan', сканируй: 'scan',
      manual: 'manual', ручной: 'manual',
    };
    const mk = tokens.find((tok) => modeMap[tok]);
    if (mk && (has('mode', 'behavior', 'поведение') || tokens.length <= 2)) {
      this.setBehavior(modeMap[mk]);
      return { ok: true, message: `режим поведения: ${modeMap[mk]}.`, kind: 'sys' };
    }

    // Actions
    if (has('double', 'дважды')) { this.blink({ double: true }); return { ok: true, message: 'двойное моргание.', kind: 'eye' }; }
    if (has('blink', 'моргни')) {
      const slow = has('slow', 'медленно');
      this.blink({ depth: 1, slow: slow ? 2.8 : 1 });
      return { ok: true, message: slow ? 'медленное, доверчивое моргание.' : 'моргнуло. плёнка влаги обновилась.', kind: 'eye' };
    }
    if (has('membrane', 'nictitate', 'плёнка', 'пленка')) {
      this.nictitate(0.95);
      return { ok: true, message: 'полупрозрачное третье веко скользнуло по роговице.', kind: 'eye' };
    }
    if (has('boo', 'бу', 'startle', 'напугай')) { this.startle(1); return { ok: true, message: 'вздрогнуло! зрачок раскрылся, организм замер.', kind: 'eye' }; }
    if (has('poke', 'ткни', 'тронь')) { this.poke(); return { ok: true, message: 'отдёрнулось и дважды моргнуло. это живой орган, не кнопка.', kind: 'eye' }; }
    if (has('dark', 'темно', 'ночь')) { this.setConfig({ light: 0.08 }); return { ok: true, message: 'свет погас. зрачок раскрывается в темноту.', kind: 'eye' }; }
    if (has('bright', 'ярко', 'светло')) { this.setConfig({ light: 0.96 }); return { ok: true, message: 'яркий свет — рефлекс сжал зрачок.', kind: 'eye' }; }
    if (has('filaments', 'нити', 'реснички')) {
      this.setConfig({ showFilaments: !this.config.showFilaments });
      return { ok: true, message: `внешние нити и реснички: ${this.config.showFilaments ? 'вкл' : 'выкл'}.`, kind: 'sys' };
    }
    if (has('spores', 'споры')) {
      this.setConfig({ showSpores: !this.config.showSpores });
      return { ok: true, message: `споры в пустоте: ${this.config.showSpores ? 'вкл' : 'выкл'}.`, kind: 'sys' };
    }
    if (has('auto-return', 'автовозврат')) {
      const val = has('on', 'вкл') ? true : has('off', 'выкл') ? false : !this.config.autoReturn;
      this.setConfig({ autoReturn: val });
      return { ok: true, message: `авто-возврат к покою: ${val ? 'вкл' : 'выкл'}.`, kind: 'sys' };
    }

    // Numeric sliders
    const n = num();
    if (n !== null) {
      if (has('intensity', 'сила', 'интенсивность')) {
        const v = n > 1 ? n / 100 : n;
        this.setConfig({ intensity: v });
        return { ok: true, message: `интенсивность эмоций: ${Math.round(this.config.intensity * 100)}%.`, kind: 'sys' };
      }
      if (has('light', 'свет')) {
        const v = n > 1 ? n / 100 : n;
        this.setConfig({ light: v });
        return { ok: true, message: `освещённость: ${Math.round(this.config.light * 100)}%.`, kind: 'sys' };
      }
      if (has('pupil', 'зрачок')) {
        const v = n > 3 ? n / 100 : n;
        this.setConfig({ pupilScale: v });
        return { ok: true, message: `масштаб зрачка: ${this.config.pupilScale.toFixed(2)}×.`, kind: 'sys' };
      }
      if (has('speed', 'скорость')) {
        this.setConfig({ speed: n });
        return { ok: true, message: `скорость анимации: ${this.config.speed.toFixed(2)}×.`, kind: 'sys' };
      }
      if (has('blinkrate', 'частота')) {
        this.setConfig({ blinkRate: n });
        return { ok: true, message: `частота моргания: ${this.config.blinkRate.toFixed(2)}×.`, kind: 'sys' };
      }
      if (has('organicity', 'органичность')) {
        const v = n > 1 ? n / 100 : n;
        this.setConfig({ organicity: v });
        return { ok: true, message: `органичность поведения: ${Math.round(this.config.organicity * 100)}%.`, kind: 'sys' };
      }
    }

    // Zoom
    if (has('zoom in', 'ближе')) { this.setConfig({ zoom: this.config.zoom + 0.25 }); return { ok: true, message: 'ближе. видны отдельные ASCII-волокна и крипты.', kind: 'eye' }; }
    if (has('zoom out', 'дальше')) { this.setConfig({ zoom: this.config.zoom - 0.25 }); return { ok: true, message: 'дальше.', kind: 'sys' }; }

    // Look directions
    if (has('look', 'смотри', 'посмотри', 'взгляд')) {
      const nums = s.match(/-?\d+(?:[.,]\d+)?/g);
      if (nums && nums.length >= 2) {
        const y = Number(nums[0].replace(',', '.'));
        const p = Number(nums[1].replace(',', '.'));
        this.setTarget(y, p, { duration: 3.2 });
        return { ok: true, message: `взгляд направлен в (${y.toFixed(2)}, ${p.toFixed(2)}).`, kind: 'eye' };
      }
      const dirs: [string[], number, number, string][] = [
        [['left', 'влево'], -0.66, 0.0, 'смотрит влево'],
        [['right', 'вправо'], 0.66, 0.0, 'смотрит вправо'],
        [['up', 'вверх'], 0.0, -0.4, 'смотрит вверх'],
        [['down', 'вниз'], 0.0, 0.44, 'смотрит вниз'],
        [['center', 'centre', 'me', 'меня', 'центр'], 0.0, 0.0, 'смотрит прямо на вас'],
      ];
      const hit = dirs.find(([ws]) => ws.some((w) => s.includes(w)));
      if (hit) {
        this.lookAt(hit[1], hit[2], { duration: 2.8, label: hit[3] });
        return { ok: true, message: `${hit[3]}.`, kind: 'eye' };
      }
    }

    // Conversational easter eggs
    if (has('hello', 'hi', 'привет', 'здравствуй')) {
      this.lookAt(0, 0, { duration: 2.6, label: 'внимательно вас изучает' });
      this.pulseEmotion('curiosity', 0.65, 2.2);
      return { ok: true, message: '— оно не отвечает словами. но зрачок стал чуть шире, а взгляд не уходит.', kind: 'eye' };
    }
    if (has('who', 'кто', 'name', 'имя', 'what are you')) {
      this.lookAt(0, -0.02, { duration: 3, label: 'прислушивается' });
      this.nictitate(0.55);
      return { ok: true, message: '— автономный образец 1977. никаких лиц, никаких картинок — только символы и свет.', kind: 'eye' };
    }
    if (has('good', 'beautiful', 'красивый', 'люблю', 'нравишься', 'хороший')) {
      this.setEmotion('love', { intensity: 0.78, silent: true });
      this.blink({ depth: 1, slow: 2.4 });
      return { ok: true, message: 'зрачок раскрылся мягко и глубоко. по радужке прошла тёплая волна.', kind: 'eye' };
    }
    if (has('bye', 'пока', 'exit', 'quit')) {
      this.setEmotion('dream', { silent: true });
      return { ok: true, message: 'створки закрылись. организм затих в терминале.', kind: 'eye' };
    }

    this.lookAt(-0.14, 0.42, { duration: 1.5, label: 'перечитывает незнакомую команду' });
    this.animation.behavior.scheduleBlinkSoon(this.animation.time, 0.35);
    return { ok: false, message: `неизвестная команда «${input}». введите help для списка.`, kind: 'error' };
  }

  /** Attach global bridge so an external AI agent or parent iframe can drive the organism. */
  attachAgentBridge(): () => void {
    const api = {
      version: '2.0',
      setEmotion: (emotion: EmotionId, intensity?: number) => this.setEmotion(emotion, { intensity, silent: true }),
      pulseEmotion: (emotion: EmotionId, strength?: number, decaySec?: number) => this.pulseEmotion(emotion, strength, decaySec),
      setBehavior: (mode: BehaviorModeId) => this.setBehavior(mode),
      lookAt: (yaw: number, pitch: number, duration?: number) => this.lookAt(yaw, pitch, { duration }),
      setTarget: (nx: number, ny: number, pin?: boolean) => this.setTarget(nx, ny, { pin }),
      clearGaze: () => this.clearGaze(),
      blink: (slow?: number) => this.blink({ slow }),
      nictitate: (strength?: number) => this.nictitate(strength),
      startle: (intensity?: number) => this.startle(intensity),
      poke: () => this.poke(),
      setConfig: (partial: Partial<EyeConfig>) => this.setConfig(partial, true),
      getConfig: () => this.getConfig(),
      getTelemetry: () => this.getTelemetry(),
      getState: () => this.getState(),
      command: (text: string) => this.executeCommand(text),
      subscribe: (fn: EyeListener) => this.subscribe(fn),
      reset: () => this.reset(),
      emotions: Object.keys(EMOTIONS) as EmotionId[],
      glyphStyles: Object.keys(GLYPH_STYLES) as GlyphStyleId[],
      colorModes: Object.keys(COLOR_MODES) as ColorModeId[],
    };
    (window as unknown as Record<string, unknown>).__UNCANNY_EYE__ = api;

    const onMessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || typeof data !== 'object' || data.source !== 'uncanny-eye-agent') return;
      const method = data.method as keyof typeof api;
      const args = Array.isArray(data.args) ? data.args : [];
      const fn = api[method];
      if (typeof fn === 'function') {
        const result = (fn as (...a: unknown[]) => unknown)(...args);
        if (data.id && ev.source && 'postMessage' in ev.source) {
          (ev.source as Window).postMessage({ source: 'uncanny-eye', id: data.id, result }, '*');
        }
        this.log(`[api] ${String(method)}(${args.map((a: unknown) => JSON.stringify(a)).join(', ')})`, 'api');
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      delete (window as unknown as Record<string, unknown>).__UNCANNY_EYE__;
    };
  }
}
