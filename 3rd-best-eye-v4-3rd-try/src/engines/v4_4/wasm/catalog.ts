import type {
  AnatomyId,
  AnatomyParams,
  BackdropId,
  BehaviorModeId,
  CellFillMode,
  ColorModeId,
  EmotionId,
  EyeConfig,
  EyePreset,
  IrisId,
  LashColorId,
  OrganismId,
  PupilReactionConfig,
  PupilShapeMode,
  RenderModeId,
  RGB,
  SkinAdjust,
  SkinId,
} from './types';

// Exact 1:1 index tables matching crates/eye-core/src/{types,skins,palettes}.rs
export const ANATOMY_INDEX: Record<AnatomyId, number> = { entity: 0, masculine: 1, feminine: 2 };
export const EMOTION_INDEX: Record<EmotionId, number> = {
  neutral: 0,
  shock: 1,
  love: 2,
  'strongly-in-love': 3,
  rage: 4,
  fear: 5,
  focus: 6,
  disgust: 7,
  sadness: 8,
  sleepy: 9,
  hunt: 10,
  dream: 11,
};
export const BEHAVIOR_INDEX: Record<BehaviorModeId, number> = {
  follow: 0,
  auto: 1,
  stare: 2,
  reading: 3,
  scan: 4,
  manual: 5,
};
export const RENDER_INDEX: Record<RenderModeId, number> = {
  ascii: 0,
  dense: 1,
  punctuation: 2,
  extended: 3,
  alphanumeric: 4,
  etching: 5,
  custom: 6,
  'fullcolor-ascii': 7,
  pixel: 8,
};
export const COLOR_INDEX: Record<ColorModeId, number> = {
  truecolor: 0,
  ansi256: 1,
  ansi16: 2,
  mono: 3,
  amber: 4,
  'cold-organic': 5,
  biolum: 6,
  thermal: 7,
  sanguine: 8,
  mycelium: 9,
};
export const FILL_INDEX: Record<CellFillMode, number> = { void: 0, veil: 1, solid: 2 };
export const PUPIL_INDEX: Record<PupilShapeMode, number> = {
  auto: 0,
  round: 1,
  slit: 2,
  'w-bar': 3,
  diamond: 4,
  heart: 5,
};
export const BACKDROP_INDEX: Record<BackdropId, number> = {
  auto: 0,
  obsidian: 1,
  carbon: 2,
  midnight: 3,
  espresso: 4,
  slate: 5,
  'studio-halo': 6,
};
export const ORGANISM_INDEX: Record<OrganismId, number> = {
  abyssal: 0,
  chitin: 1,
  opal: 2,
  lichen: 3,
  obsidian: 4,
  sanguine: 5,
};
export const LASH_INDEX: Record<LashColorId, number> = {
  obsidian: 0,
  espresso: 1,
  ash: 2,
  indigo: 3,
  auburn: 4,
  frost: 5,
};

export const ACTIVITY_LABELS: readonly string[] = [
  'пробуждается',
  'следит за курсором',
  'спокойно наблюдает',
  'автономное наблюдение',
  'смотрит прямо на вас',
  'читает невидимые строки',
  'сканирует сектор',
  'удерживает направление',
  'погружается в сон',
  'замер в шоке',
  'удерживает цель',
  'напряжённый взгляд',
  'отводит взгляд',
  'тепло смотрит на вас',
  'влюблённый взгляд',
  'тихо опустил взгляд',
  'тревожно озирается',
  'сфокусирован',
  'тяжело дремлет',
  'осматривается',
  'задумался',
  'быстрый сон · REM',
];

export const DEFAULT_ANATOMY_PARAMS: Record<AnatomyId, AnatomyParams> = {
  entity: {
    eyeWidth: 1.0,
    eyeHeight: 1.0,
    canthalTilt: 0.0,
    hoodDepth: 1.0,
    creaseHeight: 1.0,
    irisSize: 1.0,
    irisOval: 1.0,
    irisGlow: 1.0,
    limbusStrength: 1.0,
    lashLength: 1.0,
    lashDensity: 1.0,
    lashCurl: 0.0,
    eyelinerWeight: 0.0,
    browVisible: false,
    browStrength: 0.0,
    browArch: 0.0,
    browThickness: 1.0,
    capillaries: 1.0,
    pupilMode: 'auto',
  },
  // Exact defaults from second-best-eye (v2) Masculine
  masculine: {
    eyeWidth: 1.0,
    eyeHeight: 1.0,
    canthalTilt: 0.08,
    hoodDepth: 1.05,
    creaseHeight: 0.86,
    irisSize: 0.96,
    irisOval: 1.01,
    irisGlow: 1.05,
    limbusStrength: 1.0,
    lashLength: 0.72,
    lashDensity: 0.9,
    lashCurl: 0.4,
    eyelinerWeight: 1.0,
    browVisible: true,
    browStrength: 0.92,
    browArch: -0.06,
    browThickness: 1.08,
    capillaries: 0.65,
    pupilMode: 'auto',
  },
  // Exact defaults from 3d-best-eye (v3) Feminine
  feminine: {
    eyeWidth: 1.0,
    eyeHeight: 1.0,
    canthalTilt: 0.13,
    hoodDepth: 0.14,
    creaseHeight: 1.15,
    irisSize: 1.0,
    irisOval: 1.04,
    irisGlow: 1.08,
    limbusStrength: 1.08,
    lashLength: 1.24,
    lashDensity: 1.24,
    lashCurl: 1.18,
    eyelinerWeight: 1.2,
    browVisible: true,
    browStrength: 0.42,
    browArch: 0.15,
    browThickness: 0.78,
    capillaries: 0.3,
    pupilMode: 'auto',
  },
};

export function cloneAnatomyParams(
  src: Record<AnatomyId, AnatomyParams> = DEFAULT_ANATOMY_PARAMS,
): Record<AnatomyId, AnatomyParams> {
  return {
    entity: { ...src.entity },
    masculine: { ...src.masculine },
    feminine: { ...src.feminine },
  };
}

export const DEFAULT_SKIN_ADJUST: SkinAdjust = {
  hue: 0,
  brightness: 1.0,
  saturation: 1.0,
  temperature: 0.0,
};

export const DEFAULT_PUPIL_REACTIONS: PupilReactionConfig = {
  rageSlitStrength: 1.0,
  loveDilationMax: 0.88,
  loveDilationIntensity: 1.0,
  heartEnabled: true,
  heartSize: 0.5,
  heartColor: '#ff4d91',
  heartIntensity: 1.0,
  heartGlow: 0.95,
  heartPulseSpeed: 1.45,
  heartPulseAmount: 0.14,
};

export const DEFAULT_CONFIG: EyeConfig = {
  anatomy: 'feminine',
  anatomyParams: cloneAnatomyParams(),
  syncAnatomyLook: true,

  emotion: 'neutral',
  intensity: 0.92,
  autoReturn: false,
  behavior: 'follow',

  renderMode: 'pixel',
  customGlyphs: '@ # $ % & * + = - / \\ | ~ ^ < >',
  customGlyphsAutoSort: true,
  customGlyphsInvert: false,
  customGlyphsContours: true,

  pixelMode: 'halfblock',
  pixelSmoothing: true,
  pixelDither: false,
  pixelGrid: false,

  colorMode: 'truecolor',
  cellFill: 'veil',
  backdrop: 'auto',

  iris: 'cerulean-aria',
  organism: 'abyssal',
  skin: 'ivory-rose',
  lashColor: 'obsidian',
  skinAdjust: { ...DEFAULT_SKIN_ADJUST },
  pupilReactions: { ...DEFAULT_PUPIL_REACTIONS },

  brightness: 1.0,
  contrast: 1.0,
  saturation: 1.0,
  reflections: 1.05,
  detail: 1.0,
  light: 0.6,
  pupilScale: 1.0,

  speed: 1.0,
  blinkRate: 1.0,
  organicity: 0.75,
  smoothness: 1.0,

  showFilaments: true,
  showSpores: false,
  zoom: 1.0,
  density: 1.12,
  seed: 1977,
};

export interface AnatomyMeta {
  id: AnatomyId;
  label: string;
  en: string;
  source: string;
  desc: string;
  traits: string[];
  accent: string;
  defaultIris: IrisId;
  defaultOrganism: OrganismId;
  defaultSkin: SkinId;
  defaultSpores: boolean;
}

export const ANATOMIES: Record<AnatomyId, AnatomyMeta> = {
  feminine: {
    id: 'feminine',
    label: 'Feminine',
    en: 'Anime-Inspired Realism',
    source: '3d-best-eye · v3',
    desc: 'Плавная открытая арка века, воздушная двойная складка, 5-прядевые пучки изогнутых ресниц, стрелка и многослойная драгоценная радужка с каустикой.',
    traits: ['Арка и стрелка', 'Многослойная радужка', 'Пышные пучки ресниц'],
    accent: '#8cb8f0',
    defaultIris: 'cerulean-aria',
    defaultOrganism: 'opal',
    defaultSkin: 'ivory-rose',
    defaultSpores: false,
  },
  masculine: {
    id: 'masculine',
    label: 'Masculine',
    en: 'Idealized Hunter Eye',
    source: 'second-best-eye · v2',
    desc: 'Кубические кривые Безье: вытянутый миндаль с положительным наклоном, низкое нависающее веко, скульптурная прямая бровь и пронзительная волокнистая радужка.',
    traits: ['Hunter Bezier-риг', 'Скульптурная бровь', 'Кристальный взгляд'],
    accent: '#7cb5e2',
    defaultIris: 'steel',
    defaultOrganism: 'abyssal',
    defaultSkin: 'porcelain',
    defaultSpores: false,
  },
  entity: {
    id: 'entity',
    label: 'Entity',
    en: 'Unknown Organism',
    source: 'Gemini Carbon',
    desc: 'Самостоятельная нечеловеческая биологическая сущность: радиально-складчатая мышечная мантия, папиллы, дрейфующие био-нити, реснички и морфинг зрачка.',
    traits: ['Радиальная мантия', 'Щель / W / Ромб', 'Био-нити и папиллы'],
    accent: '#d8b87c',
    defaultIris: 'ochre',
    defaultOrganism: 'abyssal',
    defaultSkin: 'porcelain',
    defaultSpores: true,
  },
};

export const ANATOMY_LIST: AnatomyMeta[] = [ANATOMIES.feminine, ANATOMIES.masculine, ANATOMIES.entity];

export interface EmotionMeta {
  id: EmotionId;
  label: string;
  en: string;
  cue: string;
  accent: string;
  badge?: string;
}

export const EMOTIONS: Record<EmotionId, EmotionMeta> = {
  neutral: { id: 'neutral', label: 'Нейтрально', en: 'Neutral', cue: 'Спокойное живое присутствие и дыхание', accent: '#c4b8a3' },
  shock: { id: 'shock', label: 'Шок', en: 'Shock', cue: 'Резкое раскрытие век и замирание', accent: '#e6eef7' },
  love: { id: 'love', label: 'Привязанность', en: 'Affection', cue: 'Сильное расширение зрачка без красноты', accent: '#f0b88a', badge: 'DILATE' },
  'strongly-in-love': { id: 'strongly-in-love', label: 'Влюблённость', en: 'Strongly in Love', cue: 'Геометрический зрачок-сердце с пульсацией', accent: '#ff5c97', badge: 'HEART' },
  rage: { id: 'rage', label: 'Ярость', en: 'Rage', cue: 'Узкая кошачья щель зрачка, капилляры и дрожь', accent: '#e05344', badge: 'SLIT' },
  fear: { id: 'fear', label: 'Страх', en: 'Fear', cue: 'Широкий чёткий зрачок и бегающий взгляд', accent: '#8cb8d4' },
  focus: { id: 'focus', label: 'Концентрация', en: 'Focus', cue: 'Собранный узкий зрачок и редкое моргание', accent: '#d8c592' },
  disgust: { id: 'disgust', label: 'Отвращение', en: 'Disgust', cue: 'Асимметричный прищур и отвод взгляда', accent: '#9eb368' },
  sadness: { id: 'sadness', label: 'Грусть', en: 'Sadness', cue: 'Опущенный взгляд, влажный мениск и капли слёз', accent: '#7ea2cc', badge: 'TEARS' },
  sleepy: { id: 'sleepy', label: 'Сонливость', en: 'Sleepy', cue: 'Тяжёлые полуприкрытые веки', accent: '#9c92ad' },
  hunt: { id: 'hunt', label: 'Охота', en: 'Hunt', cue: 'Хищный захват цели и суженный зрачок', accent: '#dfb94e' },
  dream: { id: 'dream', label: 'Сон · REM', en: 'Dream', cue: 'Сомкнутые веки и тихие REM-движения', accent: '#848bb0' },
};

export const EMOTION_LIST: EmotionMeta[] = Object.values(EMOTIONS);

export interface SkinMeta {
  id: SkinId;
  index: number;
  label: string;
  en: string;
  swatch: string;
  group: 'light' | 'medium' | 'dark' | 'stylized';
}

export const SKIN_LIST: SkinMeta[] = [
  { id: 'porcelain-white', index: 0, label: 'Фарфорово-белый', en: 'Porcelain White', swatch: '#f6ece8', group: 'light' },
  { id: 'porcelain', index: 1, label: 'Очень светлый · фарфор', en: 'Porcelain', swatch: '#edd7cc', group: 'light' },
  { id: 'ivory-rose', index: 2, label: 'Слоновая кость · роза', en: 'Ivory Rose', swatch: '#ecc8c0', group: 'light' },
  { id: 'ivory', index: 3, label: 'Слоновая кость', en: 'Ivory', swatch: '#dfc0ac', group: 'light' },
  { id: 'cool-alabaster', index: 4, label: 'Холодный алебастр', en: 'Cool Alabaster', swatch: '#d6cbc6', group: 'light' },
  { id: 'warm-peach', index: 5, label: 'Тёплый персик', en: 'Warm Peach', swatch: '#e0b89e', group: 'medium' },
  { id: 'warm-sand', index: 6, label: 'Средний · песок', en: 'Warm Sand', swatch: '#cfa482', group: 'medium' },
  { id: 'olive', index: 7, label: 'Оливковый', en: 'Olive', swatch: '#b89474', group: 'medium' },
  { id: 'golden-honey', index: 8, label: 'Золотой мёд', en: 'Golden Honey', swatch: '#c99870', group: 'medium' },
  { id: 'bronze', index: 9, label: 'Тёмный · бронза', en: 'Bronze', swatch: '#926448', group: 'dark' },
  { id: 'espresso', index: 10, label: 'Очень тёмный · эспрессо', en: 'Espresso', swatch: '#5e3e2e', group: 'dark' },
  { id: 'deep-ebony', index: 11, label: 'Глубокий почти чёрный', en: 'Deep Ebony', swatch: '#261d1b', group: 'dark' },
  { id: 'stylized-obsidian', index: 12, label: 'Стилизованный чёрный', en: 'Stylized Black', swatch: '#14151c', group: 'stylized' },
  { id: 'moonlight', index: 13, label: 'Лунный алебастр', en: 'Moonlight', swatch: '#c8cddc', group: 'stylized' },
];

export const SKIN_INDEX: Record<SkinId, number> = Object.fromEntries(
  SKIN_LIST.map((s) => [s.id, s.index]),
) as Record<SkinId, number>;

export interface IrisMeta {
  id: IrisId;
  index: number;
  label: string;
  group: 'feminine' | 'masculine' | 'entity';
  swatch: string;
  swatchAlt: string;
}

export const IRIS_LIST: IrisMeta[] = [
  { id: 'cerulean-aria', index: 0, label: 'Лазурная ария', group: 'feminine', swatch: '#4688e6', swatchAlt: '#76f2ff' },
  { id: 'steel', index: 1, label: 'Ледяная сталь', group: 'masculine', swatch: '#6ca6d4', swatchAlt: '#9ee8ff' },
  { id: 'ochre', index: 2, label: 'Минеральная охра', group: 'entity', swatch: '#9c8b4e', swatchAlt: '#e8d686' },
  { id: 'wisteria-dusk', index: 3, label: 'Глициния', group: 'feminine', swatch: '#8a5fd6', swatchAlt: '#ffa8e4' },
  { id: 'verdant-mist', index: 4, label: 'Изумрудная дымка', group: 'feminine', swatch: '#38a682', swatchAlt: '#c0ffb2' },
  { id: 'sakura-amber', index: 5, label: 'Сакура и янтарь', group: 'feminine', swatch: '#c95276', swatchAlt: '#ffc68a' },
  { id: 'honey-topaz', index: 6, label: 'Медовый топаз', group: 'feminine', swatch: '#dfa036', swatchAlt: '#fff292' },
  { id: 'opal-silver', index: 7, label: 'Опаловое серебро', group: 'feminine', swatch: '#b2bed8', swatchAlt: '#b0f2ff' },
  { id: 'crimson-nocturne', index: 8, label: 'Рубиновый ноктюрн', group: 'feminine', swatch: '#bd2b4a', swatchAlt: '#ff9874' },
  { id: 'sapphire', index: 9, label: 'Сапфир · рассвет', group: 'feminine', swatch: '#346cd6', swatchAlt: '#76f6ff' },
  { id: 'amethyst-rose', index: 10, label: 'Розовый аметист', group: 'feminine', swatch: '#8a4ac2', swatchAlt: '#ffc0e2' },
  { id: 'rose-quartz', index: 11, label: 'Розовый кварц', group: 'feminine', swatch: '#d16b92', swatchAlt: '#ffd4c4' },
  { id: 'shadow-amber', index: 12, label: 'Теневой янтарь', group: 'masculine', swatch: '#c47b2a', swatchAlt: '#ffda7c' },
  { id: 'obsidian-jade', index: 13, label: 'Обсидиан · нефрит', group: 'masculine', swatch: '#357f6e', swatchAlt: '#90f4ce' },
  { id: 'silver-wolf', index: 14, label: 'Серебряный волк', group: 'masculine', swatch: '#a8b2be', swatchAlt: '#d8ecfc' },
  { id: 'cephalopod', index: 15, label: 'Каракатица', group: 'entity', swatch: '#6b9a95', swatchAlt: '#94eeda' },
  { id: 'glaucous', index: 16, label: 'Призрачный лёд', group: 'entity', swatch: '#84a2b8', swatchAlt: '#c4ecfa' },
  { id: 'amber', index: 17, label: 'Янтарный хищник', group: 'masculine', swatch: '#d98f2b', swatchAlt: '#ffe47a' },
  { id: 'crimson', index: 18, label: 'Венозный рубин', group: 'masculine', swatch: '#a6383a', swatchAlt: '#ffa87e' },
  { id: 'violet', index: 19, label: 'Абиссальный аметист', group: 'entity', swatch: '#8264a8', swatchAlt: '#f2b8f6' },
  { id: 'emerald', index: 20, label: 'Серный малахит', group: 'entity', swatch: '#529c72', swatchAlt: '#b0f8bc' },
  { id: 'albino', index: 21, label: 'Альбинос · жемчуг', group: 'entity', swatch: '#d9c0c2', swatchAlt: '#fcdce0' },
];

export const IRIS_INDEX: Record<IrisId, number> = Object.fromEntries(
  IRIS_LIST.map((i) => [i.id, i.index]),
) as Record<IrisId, number>;

export const IRISES: Record<IrisId, IrisMeta> = Object.fromEntries(
  IRIS_LIST.map((i) => [i.id, i]),
) as Record<IrisId, IrisMeta>;

export const ORGANISM_LIST: { id: OrganismId; label: string; swatch: string }[] = [
  { id: 'abyssal', label: 'Абиссаль', swatch: '#878b91' },
  { id: 'chitin', label: 'Хитин', swatch: '#7d6b56' },
  { id: 'opal', label: 'Опал · хрящ', swatch: '#b8b2bc' },
  { id: 'lichen', label: 'Лишайник', swatch: '#737d64' },
  { id: 'obsidian', label: 'Обсидиан', swatch: '#4a4e54' },
  { id: 'sanguine', label: 'Препарат', swatch: '#9c7874' },
];

export const LASH_COLOR_LIST: { id: LashColorId; label: string; swatch: string }[] = [
  { id: 'obsidian', label: 'Обсидиан', swatch: '#16141a' },
  { id: 'espresso', label: 'Тёмный кофе', swatch: '#2b1b16' },
  { id: 'ash', label: 'Пепельный', swatch: '#3d404a' },
  { id: 'indigo', label: 'Ночной индиго', swatch: '#1c2040' },
  { id: 'auburn', label: 'Каштан', swatch: '#4a221c' },
  { id: 'frost', label: 'Серебро', swatch: '#bfc8d8' },
];

export const RENDER_MODE_LIST: {
  id: RenderModeId;
  label: string;
  en: string;
  engine: 'ascii' | 'pixel';
  badge?: string;
  desc: string;
  sample: string;
}[] = [
  { id: 'pixel', label: 'Pixel RGB', en: 'ANSI half-block / HD', engine: 'pixel', badge: '▀▄', desc: 'Полноцветный TrueColor 24-bit (полублоки ▀/▄ или HD)', sample: '▀ ▄ █ TrueColor' },
  { id: 'ascii', label: 'Classic ASCII', en: 'classic ASCII', engine: 'ascii', desc: 'Структурные контуры, радиальные волокна и светотень', sample: '.:-=+*#%@/|\\()' },
  { id: 'dense', label: 'Dense ASCII', en: '68-step dense', engine: 'ascii', desc: 'Плотная 68-ступенчатая шкала для мягких переходов', sample: ".'`:;il!~+*cvox#%MW&@$" },
  { id: 'extended', label: 'Extended Symbols', en: 'unicode glyphs', engine: 'ascii', badge: '♥', desc: 'Тонкие Unicode-глифы, кристаллы и символы ♥/♡', sample: '·.:~≈─│◇◈◆♥✦░▒▓' },
  { id: 'fullcolor-ascii', label: 'Full Color ASCII', en: 'dual-layer ANSI', engine: 'ascii', badge: 'RGB', desc: 'Двухслойный ANSI: богатый цвет фона + рельеф глифов', sample: '.:;~=+*o#%@ + BG' },
  { id: 'punctuation', label: 'Punctuation', en: 'symbols only', engine: 'ascii', desc: 'Исключительно знаки препинания без букв и цифр', sample: ".'`\",:;!~-_?/|()=+*%$#@" },
  { id: 'alphanumeric', label: 'Alphanumeric', en: 'letters & digits', engine: 'ascii', desc: 'Оптически выверенная шкала из букв и цифр', sample: 'i1lrcvxuoae0248ZKMNBW' },
  { id: 'etching', label: 'Etching / Hatching', en: 'copper etching', engine: 'ascii', desc: 'Направленная и перекрёстная штриховка гравюры', sample: ".,':;-_/\\|=+xX#%" },
  { id: 'custom', label: 'Custom Glyphs', en: 'user glyph ramp', engine: 'ascii', badge: 'СВОЙ', desc: 'Собственный набор символов с автосортировкой', sample: '@#$%&*+=-/\\|~^<>' },
];

export const RENDER_MODES = Object.fromEntries(RENDER_MODE_LIST.map((r) => [r.id, r])) as Record<
  RenderModeId,
  (typeof RENDER_MODE_LIST)[number]
>;

export const COLOR_MODE_LIST: {
  id: ColorModeId;
  label: string;
  voidBg: RGB;
  stops: string[];
}[] = [
  { id: 'truecolor', label: 'TrueColor 24-bit', voidBg: [6, 7, 9], stops: ['#12151b', '#6d707a', '#5f87a6', '#d8b87c', '#f4ede0'] },
  { id: 'ansi256', label: 'ANSI 256', voidBg: [0, 0, 0], stops: ['#080808', '#5f5f5f', '#87875f', '#d7875f', '#eeeeee'] },
  { id: 'ansi16', label: 'ANSI 16', voidBg: [0, 0, 0], stops: ['#000000', '#555555', '#aa5500', '#ffff55', '#ffffff'] },
  { id: 'mono', label: 'Монохром', voidBg: [5, 5, 6], stops: ['#0b0c0e', '#3c4045', '#878b90', '#cfd2d4', '#f7f7f5'] },
  { id: 'amber', label: 'Янтарь P3', voidBg: [8, 5, 3], stops: ['#1a0e04', '#6b3b0e', '#c97818', '#ffb642', '#fff0be'] },
  { id: 'cold-organic', label: 'Холодная органика', voidBg: [5, 8, 11], stops: ['#0c151d', '#2b4a59', '#618f96', '#b8d8d6', '#eef9f8'] },
  { id: 'biolum', label: 'Биолюминесценция', voidBg: [4, 5, 12], stops: ['#0c0e29', '#2b1e66', '#1687a7', '#5fffe0', '#e6fff9'] },
  { id: 'thermal', label: 'Термограмма', voidBg: [4, 2, 10], stops: ['#140836', '#69126e', '#cc2b52', '#ff9a2e', '#fff7cc'] },
  { id: 'sanguine', label: 'Сангвина', voidBg: [9, 5, 6], stops: ['#1c0b0e', '#5c1a22', '#a83c38', '#d99a7e', '#f5e4d4'] },
  { id: 'mycelium', label: 'Мицелий', voidBg: [6, 8, 5], stops: ['#12180e', '#3c4d2d', '#829448', '#d6d47a', '#f7f5d2'] },
];

export const COLOR_MODES = Object.fromEntries(COLOR_MODE_LIST.map((c) => [c.id, c])) as Record<
  ColorModeId,
  (typeof COLOR_MODE_LIST)[number]
>;

export const BACKDROP_LIST: { id: BackdropId; label: string; swatch: string; rgb: RGB | null; halo?: RGB }[] = [
  { id: 'auto', label: 'Авто', swatch: '#060709', rgb: null },
  { id: 'obsidian', label: 'Тьма', swatch: '#030304', rgb: [3, 3, 4] },
  { id: 'carbon', label: 'Графит', swatch: '#111319', rgb: [17, 19, 25] },
  { id: 'midnight', label: 'Индиго', swatch: '#080d18', rgb: [8, 13, 24] },
  { id: 'espresso', label: 'Уголь', swatch: '#130f0d', rgb: [19, 15, 13] },
  { id: 'slate', label: 'Сланец', swatch: '#181e26', rgb: [24, 30, 38] },
  { id: 'studio-halo', label: 'Ореол', swatch: '#232836', rgb: [8, 10, 14], halo: [42, 48, 64] },
];

export function resolveBackdropRGB(colorMode: ColorModeId, backdrop: BackdropId): RGB {
  const b = BACKDROP_LIST.find((x) => x.id === backdrop);
  if (b && b.rgb) return b.rgb;
  return COLOR_MODES[colorMode].voidBg;
}

export const BEHAVIOR_MODES: { id: BehaviorModeId; label: string; desc: string }[] = [
  { id: 'follow', label: 'Курсор', desc: 'Следит за курсором, при паузе живёт сам' },
  { id: 'auto', label: 'Автономно', desc: 'Естественные самостоятельные саккады' },
  { id: 'stare', label: 'В глаза', desc: 'Удерживает пристальный прямой взгляд' },
  { id: 'reading', label: 'Чтение', desc: 'Движется по невидимым строкам' },
  { id: 'scan', label: 'Скан', desc: 'Методично осматривает горизонт' },
  { id: 'manual', label: 'Ручной', desc: 'Фиксирует заданную точку взгляда' },
];

export const CELL_FILLS: { value: CellFillMode; label: string; hint: string }[] = [
  { value: 'void', label: 'Чистый', hint: 'Только символы на фоне' },
  { value: 'veil', label: 'Вуаль', hint: 'Мягкая подложка для объёма' },
  { value: 'solid', label: 'Плотный', hint: 'Двухцветный ANSI (фон + глиф)' },
];

export const CUSTOM_GLYPH_PRESETS = [
  { label: 'Символы', glyphs: '@ # $ % & * + = - / \\ | ~ ^ < >' },
  { label: 'Классика', glyphs: '.,:;!~-=+*#%@' },
  { label: 'Блоки', glyphs: '·░▒▓█' },
  { label: 'Геометрия', glyphs: '·:-=+◇◈◆△▽○●' },
  { label: 'Сердца', glyphs: '·.:-=+♡♥◆' },
  { label: 'HEX', glyphs: '.:0123456789ABCDEF' },
  { label: 'Бинарный', glyphs: '·01' },
];

export const HEART_COLOR_SWATCHES = ['#ff4d91', '#ff2e63', '#ff7eb3', '#ff5e5b', '#c77dff', '#ffbe0b', '#00e5ff', '#ffffff'];

export const BUILTIN_PRESETS: EyePreset[] = [
  // Feminine (v3)
  {
    id: 'fem-cerulean',
    name: 'Лазурная ария',
    subtitle: 'v3 · сапфир и циан',
    anatomy: 'feminine',
    builtIn: true,
    swatch: ['#4688e6', '#76f2ff'],
    patch: { anatomy: 'feminine', iris: 'cerulean-aria', skin: 'ivory-rose', lashColor: 'obsidian', emotion: 'neutral', backdrop: 'auto' },
  },
  {
    id: 'fem-wisteria-porcelain',
    name: 'Фарфор и глициния',
    subtitle: 'ультра-светлый · фиолет',
    anatomy: 'feminine',
    builtIn: true,
    swatch: ['#8a5fd6', '#f6ece8'],
    patch: { anatomy: 'feminine', iris: 'wisteria-dusk', skin: 'porcelain-white', lashColor: 'obsidian', emotion: 'neutral', backdrop: 'auto' },
  },
  {
    id: 'fem-sakura-heart',
    name: 'Влюблённая сакура',
    subtitle: 'сердце · роза',
    anatomy: 'feminine',
    builtIn: true,
    swatch: ['#ff4d91', '#ffc68a'],
    patch: { anatomy: 'feminine', iris: 'sakura-amber', skin: 'ivory-rose', emotion: 'strongly-in-love', intensity: 1.0 },
  },
  {
    id: 'fem-ebony-gold',
    name: 'Эбен и топаз',
    subtitle: 'глубокий чёрный · ореол',
    anatomy: 'feminine',
    builtIn: true,
    swatch: ['#261d1b', '#dfa036'],
    patch: { anatomy: 'feminine', iris: 'honey-topaz', skin: 'deep-ebony', backdrop: 'studio-halo', emotion: 'neutral' },
  },

  // Masculine (v2)
  {
    id: 'masc-steel',
    name: 'Северная сталь',
    subtitle: 'v2 · ледяной голубой',
    anatomy: 'masculine',
    builtIn: true,
    swatch: ['#6ca6d4', '#edd7cc'],
    patch: { anatomy: 'masculine', iris: 'steel', skin: 'porcelain', lashColor: 'obsidian', emotion: 'neutral', backdrop: 'auto' },
  },
  {
    id: 'masc-obsidian-crimson',
    name: 'Обсидиановый демон',
    subtitle: 'чёрный · рубин · щель',
    anatomy: 'masculine',
    builtIn: true,
    swatch: ['#14151c', '#bd2b4a'],
    patch: { anatomy: 'masculine', iris: 'crimson', skin: 'stylized-obsidian', backdrop: 'studio-halo', emotion: 'rage', intensity: 0.95 },
  },
  {
    id: 'masc-wolf',
    name: 'Янтарный волк',
    subtitle: 'золото · оливковый',
    anatomy: 'masculine',
    builtIn: true,
    swatch: ['#d98f2b', '#b89474'],
    patch: { anatomy: 'masculine', iris: 'amber', skin: 'olive', emotion: 'neutral', backdrop: 'auto' },
  },
  {
    id: 'masc-jade-frost',
    name: 'Ледяной нефрит',
    subtitle: 'фарфор · серебряные ресницы',
    anatomy: 'masculine',
    builtIn: true,
    swatch: ['#357f6e', '#bfc8d8'],
    patch: { anatomy: 'masculine', iris: 'obsidian-jade', skin: 'porcelain-white', lashColor: 'frost', emotion: 'neutral' },
  },

  // Entity
  {
    id: 'ent-abyssal',
    name: 'Образец 1977',
    subtitle: 'абиссаль · охра',
    anatomy: 'entity',
    builtIn: true,
    swatch: ['#878b91', '#9c8b4e'],
    patch: { anatomy: 'entity', iris: 'ochre', organism: 'abyssal', showSpores: true, showFilaments: true, emotion: 'neutral', params: { pupilMode: 'auto' } },
  },
  {
    id: 'ent-cephalopod',
    name: 'Каракатица · W',
    subtitle: 'W-зрачок · бирюза',
    anatomy: 'entity',
    builtIn: true,
    swatch: ['#4a4e54', '#6b9a95'],
    patch: { anatomy: 'entity', iris: 'cephalopod', organism: 'obsidian', showSpores: true, params: { pupilMode: 'w-bar' } },
  },
  {
    id: 'ent-biolum',
    name: 'Биолюминесцент',
    subtitle: 'индиго · циан',
    anatomy: 'entity',
    builtIn: true,
    swatch: ['#2b1e66', '#5fffe0'],
    patch: { anatomy: 'entity', iris: 'glaucous', organism: 'opal', colorMode: 'biolum', showSpores: true },
  },
  {
    id: 'ent-predator',
    name: 'Хитиновый хищник',
    subtitle: 'янтарная щель · хитин',
    anatomy: 'entity',
    builtIn: true,
    swatch: ['#7d6b56', '#d98f2b'],
    patch: { anatomy: 'entity', iris: 'amber', organism: 'chitin', params: { pupilMode: 'slit' } },
  },
];

export const CLI_COMPLETIONS: string[] = [
  'help',
  'status',
  'blink',
  'double-blink',
  'startle',
  'poke',
  'tear',
  'pause',
  'resume',
  'reboot',
  'reset',
  'center',
  'anatomy feminine',
  'anatomy masculine',
  'anatomy entity',
  ...EMOTION_LIST.map((e) => `emotion ${e.id}`),
  'intensity 0.5',
  'intensity 1.0',
  ...RENDER_MODE_LIST.map((r) => `render ${r.id}`),
  ...COLOR_MODE_LIST.map((c) => `color ${c.id}`),
  ...SKIN_LIST.map((s) => `skin ${s.id}`),
  ...IRIS_LIST.map((i) => `iris ${i.id}`),
  'pupil auto',
  'pupil round',
  'pupil slit',
  'pupil w-bar',
  'pupil diamond',
  'pupil heart',
  'heart on',
  'heart off',
  'heart color #ff4d91',
  'heart size 0.55',
  'heart glow 1.2',
  'seed 1977',
  'snapshot',
  'ansi',
  'ansi256',
  'text',
  'copy',
  'api',
  'fullscreen',
];

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n)) return [255, 77, 145];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
