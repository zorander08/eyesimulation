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
  PupilShapeMode,
  RenderModeId,
  RGB,
  SkinId,
} from './types';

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
export const BACKDROP_INDEX: Record<BackdropId, number> = {
  auto: 0,
  obsidian: 1,
  carbon: 2,
  midnight: 3,
  espresso: 4,
  slate: 5,
  'studio-halo': 6,
  custom: 7,
};
export const IRIS_INDEX: Record<IrisId, number> = {
  ochre: 0,
  cephalopod: 1,
  glaucous: 2,
  amber: 3,
  crimson: 4,
  violet: 5,
  emerald: 6,
  albino: 7,
  sapphire: 8,
  steel: 9,
  'amethyst-rose': 10,
  honey: 11,
  'celestial-jade': 12,
  'obsidian-silver': 13,
  'rose-quartz': 14,
};
export const ORGANISM_INDEX: Record<OrganismId, number> = {
  abyssal: 0,
  chitin: 1,
  opal: 2,
  lichen: 3,
  obsidian: 4,
  sanguine: 5,
};
export const SKIN_INDEX: Record<SkinId, number> = {
  'porcelain-white': 0,
  'very-fair': 1,
  fair: 2,
  medium: 3,
  olive: 4,
  dark: 5,
  'very-dark': 6,
  'deep-black': 7,
  moonlight: 8,
  custom: 9,
};
export const LASH_INDEX: Record<LashColorId, number> = {
  obsidian: 0,
  espresso: 1,
  ash: 2,
  indigo: 3,
  auburn: 4,
  frost: 5,
};
export const PUPIL_SHAPE_INDEX: Record<PupilShapeMode, number> = {
  auto: 0,
  round: 1,
  ovoid: 2,
  slit: 3,
  'w-bar': 4,
  diamond: 5,
  heart: 6,
};

export const ACTIVITY_LABELS: string[] = [
  'пробуждается',
  'следит за курсором',
  'спокойно наблюдает',
  'автономное наблюдение',
  'смотрит прямо на вас',
  'читает строки',
  'сканирует пространство',
  'удерживает направление',
  'замер в шоке',
  'напряжённый взгляд',
  'удерживает цель',
  'отводит взгляд',
  'тепло смотрит на вас',
  'влюблённо сияет',
  'тихо опустил взгляд',
  'тревожно озирается',
  'сфокусирован',
  'тяжело дремлет',
  'погружён в сон',
  'фаза REM-сна',
  'смотрит в точку',
];

export const PUPIL_SHAPE_LABELS: string[] = [
  'круглый',
  'овоид',
  'вертик. щель',
  'W-форма',
  'ромб',
  'сердце',
  'расширен',
];

export function hexToRgb(hex: string, fallback: RGB = [200, 170, 150]): RGB {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return fallback;
}

export function rgbU32ToHex(packed: number): string {
  const r = (packed & 0xff).toString(16).padStart(2, '0');
  const g = ((packed >> 8) & 0xff).toString(16).padStart(2, '0');
  const b = ((packed >> 16) & 0xff).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

export const DEFAULT_ANATOMY_PARAMS: Record<AnatomyId, AnatomyParams> = {
  entity: {
    eyeWidth: 1.0,
    eyeOpenness: 1.0,
    canthalTilt: 0.0,
    upperArch: 1.0,
    lowerCurve: 1.0,
    creaseHeight: 1.0,
    hooding: 0.45,
    irisSize: 1.0,
    irisOval: 1.0,
    limbalStrength: 1.0,
    irisGlow: 1.0,
    pupilShape: 'auto',
    veinAmount: 1.0,
    lashLength: 0,
    lashDensity: 0,
    lashCurl: 1.0,
    lowerLashes: 0,
    lashLine: 1.0,
    wingLength: 0,
    filamentLength: 1.0,
    mantlePleats: 1.0,
    browVisible: false,
    browArch: 0,
    browThickness: 1.0,
  },
  // Anchored to `best-eye/`
  masculine: {
    eyeWidth: 1.0,
    eyeOpenness: 1.0,
    canthalTilt: 0.08,
    upperArch: 0.92,
    lowerCurve: 0.78,
    creaseHeight: 0.82,
    hooding: 0.86,
    irisSize: 1.0,
    irisOval: 1.0,
    limbalStrength: 1.12,
    irisGlow: 1.08,
    pupilShape: 'auto',
    veinAmount: 0.65,
    lashLength: 0.95,
    lashDensity: 1.0,
    lashCurl: 0.72,
    lowerLashes: 0.52,
    lashLine: 1.05,
    wingLength: 0.35,
    filamentLength: 0,
    mantlePleats: 0,
    browVisible: false,
    browArch: -0.06,
    browThickness: 1.08,
  },
  // Anchored to `second-best-eye/`
  feminine: {
    eyeWidth: 1.0,
    eyeOpenness: 1.0,
    canthalTilt: 0.04,
    upperArch: 1.04,
    lowerCurve: 1.04,
    creaseHeight: 1.12,
    hooding: 0.62,
    irisSize: 1.04,
    irisOval: 1.08,
    limbalStrength: 1.15,
    irisGlow: 1.25,
    pupilShape: 'auto',
    veinAmount: 0.26,
    lashLength: 1.15,
    lashDensity: 1.12,
    lashCurl: 1.12,
    lowerLashes: 1.0,
    lashLine: 1.08,
    wingLength: 1.0,
    filamentLength: 0,
    mantlePleats: 0,
    browVisible: false,
    browArch: 0.28,
    browThickness: 0.78,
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

export const ANATOMIES: Record<
  AnatomyId,
  {
    id: AnatomyId;
    label: string;
    en: string;
    origin: string;
    tagline: string;
    desc: string;
    traits: string[];
    defaultIris: IrisId;
    defaultOrganism: OrganismId;
    defaultSkin: SkinId;
    defaultLashColor: LashColorId;
    defaultSpores: boolean;
  }
> = {
  entity: {
    id: 'entity',
    label: 'Entity',
    en: 'Unknown Organism',
    origin: 'v1 · best-eye',
    tagline: 'Неизвестный биологический организм',
    desc: 'Автономная нечеловеческая сущность: скульптурная мышечная мантия, радиальные складки, био-нити, трансформируемый зрачок и тапетум.',
    traits: ['Органическая мантия', 'Морфинг зрачка', 'Био-нити и реснички'],
    defaultIris: 'ochre',
    defaultOrganism: 'abyssal',
    defaultSkin: 'fair',
    defaultLashColor: 'obsidian',
    defaultSpores: true,
  },
  masculine: {
    id: 'masculine',
    label: 'Masculine',
    en: 'Idealized Hunter Eye',
    origin: 'v1 · best-eye',
    tagline: 'Идеализированный мужской глаз (v1)',
    desc: 'Основан на модели из best-eye/: вытянутый миндалевидный разрез, умеренно нависающее верхнее веко, кристаллическая радужка, глубокий взгляд и тонкая вертикальная щель при злости.',
    traits: ['Hunter-пропорции v1', 'Нависающее веко', 'Щель при ярости'],
    defaultIris: 'steel',
    defaultOrganism: 'abyssal',
    defaultSkin: 'fair',
    defaultLashColor: 'obsidian',
    defaultSpores: false,
  },
  feminine: {
    id: 'feminine',
    label: 'Feminine',
    en: 'Idealized Anime-Inspired',
    origin: 'v2 · second-best-eye',
    tagline: 'Идеализированный женский глаз (v2)',
    desc: 'Самостоятельная модель на основе second-best-eye/: плавная Безье-дуга, бархатная стрелка, изящные сужающиеся ресницы, драгоценная многослойная радужка и опциональная бровь.',
    traits: ['Безье-контур v2', 'Драгоценная радужка', 'Бархатные ресницы'],
    defaultIris: 'sapphire',
    defaultOrganism: 'opal',
    defaultSkin: 'very-fair',
    defaultLashColor: 'obsidian',
    defaultSpores: false,
  },
};
export const ANATOMY_LIST = Object.values(ANATOMIES);

export const EMOTIONS: Record<
  EmotionId,
  { id: EmotionId; label: string; en: string; cue: string; accent: string; badge?: string }
> = {
  neutral: {
    id: 'neutral',
    label: 'Нейтрально',
    en: 'Neutral',
    cue: 'Спокойное живое присутствие, ровный круглый зрачок и естественное дыхание',
    accent: '#c4b8a3',
  },
  love: {
    id: 'love',
    label: 'Привязанность',
    en: 'Love / Affection',
    cue: 'Выразительно расширенный зрачок (почти вся радужка), тёплые блики и мягкий взгляд',
    accent: '#f0b88a',
    badge: '++',
  },
  'strongly-in-love': {
    id: 'strongly-in-love',
    label: 'Влюблённость',
    en: 'Strongly in Love',
    cue: 'Симметричный пульсирующий зрачок-сердечко внутри радужки, сияние и нежный взгляд',
    accent: '#ff609e',
    badge: 'NEW',
  },
  rage: {
    id: 'rage',
    label: 'Ярость',
    en: 'Rage',
    cue: 'Плавное сужение зрачка в тонкую вертикальную щель у всех 3 профилей, прищур и дрожь',
    accent: '#e05344',
    badge: 'SLIT',
  },
  shock: {
    id: 'shock',
    label: 'Шок',
    en: 'Shock',
    cue: 'Резкое раскрытие век, широкий зрачок и короткое замирание',
    accent: '#e6eef7',
  },
  fear: {
    id: 'fear',
    label: 'Страх',
    en: 'Fear',
    cue: 'Широко открытый глаз, чёткий расширенный зрачок и тревожный бегающий взгляд',
    accent: '#8cb8d4',
  },
  focus: {
    id: 'focus',
    label: 'Концентрация',
    en: 'Focus',
    cue: 'Собранный узкий зрачок, спокойная неподвижность и редкое моргание',
    accent: '#d8c592',
  },
  disgust: {
    id: 'disgust',
    label: 'Отвращение',
    en: 'Disgust',
    cue: 'Асимметричный прищур, приподнятое нижнее веко и отвод взгляда',
    accent: '#9eb368',
  },
  sadness: {
    id: 'sadness',
    label: 'Грусть',
    en: 'Sadness',
    cue: 'Опущенный тихий взгляд, скопление влаги и плавно стекающая слеза',
    accent: '#7ea2cc',
  },
  sleepy: {
    id: 'sleepy',
    label: 'Сонливость',
    en: 'Sleepy',
    cue: 'Тяжёлые полуприкрытые веки, долгие моргания и вязкий взгляд',
    accent: '#9c92ad',
  },
  hunt: {
    id: 'hunt',
    label: 'Охота',
    en: 'Hunt',
    cue: 'Хищный захват цели, пронзительный зрачок и редкое моргание',
    accent: '#dfb94e',
  },
  dream: {
    id: 'dream',
    label: 'Сон · REM',
    en: 'Dream',
    cue: 'Сомкнутые веки и тихие быстрые движения глаза во время сновидений',
    accent: '#848bb0',
  },
};
export const EMOTION_LIST = Object.values(EMOTIONS);

export const SKINS: {
  id: Exclude<SkinId, 'custom'>;
  label: string;
  en: string;
  swatch: string;
}[] = [
  { id: 'porcelain-white', label: 'Фарфорово-белый', en: 'porcelain white', swatch: '#f3f1f4' },
  { id: 'very-fair', label: 'Очень светлый', en: 'very fair', swatch: '#f0d8cc' },
  { id: 'fair', label: 'Светлый', en: 'fair ivory', swatch: '#dfc0ac' },
  { id: 'medium', label: 'Средний', en: 'medium sand', swatch: '#cfa482' },
  { id: 'olive', label: 'Оливковый', en: 'olive', swatch: '#b89474' },
  { id: 'dark', label: 'Тёмный', en: 'dark bronze', swatch: '#8a5c40' },
  { id: 'very-dark', label: 'Очень тёмный', en: 'very dark', swatch: '#4f3225' },
  { id: 'deep-black', label: 'Глубокий чёрный', en: 'deep black', swatch: '#17171d' },
  { id: 'moonlight', label: 'Лунный алебастр', en: 'moonlight', swatch: '#c8cddc' },
];

export const IRISES: Record<
  IrisId,
  { id: IrisId; label: string; group: 'idealized' | 'organic'; swatch: string; swatchAlt: string }
> = {
  sapphire: { id: 'sapphire', label: 'Сапфир', group: 'idealized', swatch: '#3a7bd5', swatchAlt: '#9ef3ff' },
  steel: { id: 'steel', label: 'Стальной лёд', group: 'idealized', swatch: '#5f87a6', swatchAlt: '#d4eefc' },
  'amethyst-rose': { id: 'amethyst-rose', label: 'Розовый аметист', group: 'idealized', swatch: '#9b5de5', swatchAlt: '#ffc6e8' },
  'rose-quartz': { id: 'rose-quartz', label: 'Розовый кварц', group: 'idealized', swatch: '#d16b92', swatchAlt: '#ffd4c8' },
  'celestial-jade': { id: 'celestial-jade', label: 'Небесный изумруд', group: 'idealized', swatch: '#2c9c82', swatchAlt: '#b8ffd6' },
  honey: { id: 'honey', label: 'Тёплый мёд', group: 'idealized', swatch: '#c98232', swatchAlt: '#ffe9a8' },
  'obsidian-silver': { id: 'obsidian-silver', label: 'Дымчатое серебро', group: 'idealized', swatch: '#6b707c', swatchAlt: '#e4e8f2' },
  ochre: { id: 'ochre', label: 'Минеральная охра', group: 'organic', swatch: '#9c8b4e', swatchAlt: '#f2dc98' },
  cephalopod: { id: 'cephalopod', label: 'Каракатица', group: 'organic', swatch: '#6b9a95', swatchAlt: '#d4f2d8' },
  glaucous: { id: 'glaucous', label: 'Призрачный лёд', group: 'organic', swatch: '#84a2b8', swatchAlt: '#e0f2ff' },
  amber: { id: 'amber', label: 'Янтарный хищник', group: 'organic', swatch: '#d98f2b', swatchAlt: '#ffe08a' },
  crimson: { id: 'crimson', label: 'Бархатный рубин', group: 'organic', swatch: '#b83242', swatchAlt: '#ff9d8c' },
  violet: { id: 'violet', label: 'Абиссальный фиолет', group: 'organic', swatch: '#8264a8', swatchAlt: '#e2d0ff' },
  emerald: { id: 'emerald', label: 'Серный малахит', group: 'organic', swatch: '#529c72', swatchAlt: '#d4f8b4' },
  albino: { id: 'albino', label: 'Жемчуг · альбинос', group: 'organic', swatch: '#d9c0c2', swatchAlt: '#fff4f2' },
};
export const IRIS_LIST = Object.values(IRISES);

export const ORGANISMS: Record<OrganismId, { id: OrganismId; label: string; swatch: string }> = {
  abyssal: { id: 'abyssal', label: 'Абиссаль', swatch: '#878b91' },
  chitin: { id: 'chitin', label: 'Хитин', swatch: '#7d6b56' },
  opal: { id: 'opal', label: 'Опал', swatch: '#b8b2bc' },
  lichen: { id: 'lichen', label: 'Лишайник', swatch: '#737d64' },
  obsidian: { id: 'obsidian', label: 'Обсидиан', swatch: '#4a4e54' },
  sanguine: { id: 'sanguine', label: 'Препарат', swatch: '#9c7874' },
};
export const ORGANISM_LIST = Object.values(ORGANISMS);

export const LASH_COLORS: { id: LashColorId; label: string; swatch: string }[] = [
  { id: 'obsidian', label: 'Обсидиан', swatch: '#14151c' },
  { id: 'espresso', label: 'Кофе', swatch: '#2b1b16' },
  { id: 'ash', label: 'Пепельный', swatch: '#3d404a' },
  { id: 'indigo', label: 'Индиго', swatch: '#1c2040' },
  { id: 'auburn', label: 'Каштан', swatch: '#4a221c' },
  { id: 'frost', label: 'Серебро', swatch: '#bfc8d8' },
];

export const BACKDROPS: { id: BackdropId; label: string; swatch: string; halo?: boolean }[] = [
  { id: 'auto', label: 'Авто', swatch: '#060709' },
  { id: 'obsidian', label: 'Тьма', swatch: '#030304' },
  { id: 'carbon', label: 'Графит', swatch: '#111319' },
  { id: 'midnight', label: 'Индиго', swatch: '#080d18' },
  { id: 'espresso', label: 'Уголь', swatch: '#130f0d' },
  { id: 'slate', label: 'Сланец', swatch: '#181e26' },
  { id: 'studio-halo', label: 'Ореол', swatch: '#232836', halo: true },
  { id: 'custom', label: 'Свой', swatch: 'conic-gradient(#d8b87c,#7cb5e2,#c89be8,#d8b87c)' },
];

export const COLOR_MODES: { id: ColorModeId; label: string; stops: string[]; voidBg: RGB }[] = [
  { id: 'truecolor', label: 'TrueColor 24-bit', stops: ['#12151b', '#6d707a', '#5f87a6', '#d8b87c', '#f4ede0'], voidBg: [6, 7, 9] },
  { id: 'ansi256', label: 'ANSI 256', stops: ['#080808', '#5f5f5f', '#87875f', '#d7875f', '#eeeeee'], voidBg: [0, 0, 0] },
  { id: 'ansi16', label: 'ANSI 16', stops: ['#000000', '#555555', '#aa5500', '#ffff55', '#ffffff'], voidBg: [0, 0, 0] },
  { id: 'mono', label: 'Монохром', stops: ['#0b0c0e', '#3c4045', '#878b90', '#cfd2d4', '#f7f7f5'], voidBg: [5, 5, 6] },
  { id: 'amber', label: 'Янтарь P3', stops: ['#1a0e04', '#6b3b0e', '#c97818', '#ffb642', '#fff0be'], voidBg: [8, 5, 3] },
  { id: 'cold-organic', label: 'Холодная органика', stops: ['#0c151d', '#2b4a59', '#618f96', '#b8d8d6', '#eef9f8'], voidBg: [5, 8, 11] },
  { id: 'biolum', label: 'Биолюминесценция', stops: ['#0c0e29', '#2b1e66', '#1687a7', '#5fffe0', '#e6fff9'], voidBg: [4, 5, 12] },
  { id: 'thermal', label: 'Термограмма', stops: ['#140836', '#69126e', '#cc2b52', '#ff9a2e', '#fff7cc'], voidBg: [4, 2, 10] },
  { id: 'sanguine', label: 'Сангвина', stops: ['#1c0b0e', '#5c1a22', '#a83c38', '#d99a7e', '#f5e4d4'], voidBg: [9, 5, 6] },
  { id: 'mycelium', label: 'Мицелий', stops: ['#12180e', '#3c4d2d', '#829448', '#d6d47a', '#f7f5d2'], voidBg: [6, 8, 5] },
];

export const RENDER_MODES: Record<
  RenderModeId,
  { id: RenderModeId; label: string; badge?: string; desc: string; sample: string }
> = {
  ascii: { id: 'ascii', label: 'Classic ASCII', desc: 'Структурные контуры и чистая светотень', sample: '.:-=+*#%@/|\\()' },
  dense: { id: 'dense', label: 'Dense ASCII', desc: 'Плотная 68-ступенчатая шкала', sample: ".'`:;il!~+*cvox#%MW@$" },
  punctuation: { id: 'punctuation', label: 'Punctuation', desc: 'Только знаки препинания', sample: ".'\",:;!~-_?/|()=+*%$#@" },
  extended: { id: 'extended', label: 'Extended Symbols', desc: 'Unicode-глифы и ♥ для сердца', sample: '·.:~≈─│◇◈◆♥✦░▒▓' },
  alphanumeric: { id: 'alphanumeric', label: 'Alphanumeric', desc: 'Шкала из букв и цифр', sample: 'i1lrcvxuoae0248ZKMNBW' },
  etching: { id: 'etching', label: 'Etching', desc: 'Перекрёстная штриховка гравюры', sample: ".,':;-_/\\|=+xX#%" },
  custom: { id: 'custom', label: 'Custom Glyphs', badge: 'СВОЙ', desc: 'Ваш набор символов с сортировкой', sample: '@#$%&*+=-/\\|~^<>' },
  'fullcolor-ascii': { id: 'fullcolor-ascii', label: 'Full Color ASCII', badge: 'RGB', desc: 'Богатый цвет фона и рельеф глифов', sample: '.:;~=+*o#%@ + BG' },
  pixel: { id: 'pixel', label: 'Pixel RGB', badge: '▀▄', desc: 'Полноцветный Rust-рендерер 24-bit RGB', sample: '▀ ▄ █ TrueColor' },
};
export const RENDER_MODE_LIST = Object.values(RENDER_MODES);

export const BEHAVIOR_MODES: { id: BehaviorModeId; label: string; desc: string }[] = [
  { id: 'follow', label: 'Курсор', desc: 'Следит за курсором, при паузе живёт сам' },
  { id: 'auto', label: 'Автономно', desc: 'Естественные самостоятельные саккады' },
  { id: 'stare', label: 'В глаза', desc: 'Удерживает пристальный прямой взгляд' },
  { id: 'reading', label: 'Чтение', desc: 'Движется по невидимым строкам' },
  { id: 'scan', label: 'Скан', desc: 'Методично осматривает горизонт' },
  { id: 'manual', label: 'Ручной', desc: 'Фиксирует заданную точку взгляда' },
];

export const CELL_FILLS: { id: CellFillMode; label: string; desc: string }[] = [
  { id: 'void', label: 'Чистый', desc: 'Только символы на фоне' },
  { id: 'veil', label: 'Вуаль', desc: 'Мягкая подложка для объёма' },
  { id: 'solid', label: 'Плотный', desc: 'Двухцветный ANSI (фон + глиф)' },
];

export const CUSTOM_GLYPH_PRESETS: { label: string; glyphs: string }[] = [
  { label: 'Символы', glyphs: '@ # $ % & * + = - / \\ | ~ ^ < >' },
  { label: 'Точки', glyphs: '.,:;!~-=+*#%@' },
  { label: 'Блоки', glyphs: '·░▒▓█' },
  { label: 'Сердца', glyphs: '·.:-+*♡♥◆' },
  { label: 'Геном ACGT', glyphs: '.:acgtACGT#*@' },
  { label: 'HEX', glyphs: '.:0123456789ABCDEF' },
  { label: 'Бинарный', glyphs: '·01' },
];

export const DEFAULT_CONFIG: EyeConfig = {
  anatomy: 'masculine',
  anatomyParams: cloneAnatomyParams(),
  syncAnatomyLook: true,

  emotion: 'neutral',
  intensity: 0.9,
  autoReturn: false,
  behavior: 'follow',

  renderMode: 'pixel',
  customGlyphs: '@ # $ % & * + = - / \\ | ~ ^ < >',
  customGlyphsAutoSort: true,
  customGlyphsInvert: false,
  customGlyphsContours: true,

  pixelMode: 'hd',
  pixelSmoothing: true,
  pixelDither: true,
  pixelGrid: false,

  colorMode: 'truecolor',
  cellFill: 'veil',
  backdrop: 'auto',
  customBgHex: '#08090e',

  iris: 'steel',
  organism: 'abyssal',
  skin: {
    preset: 'fair',
    customHex: '#dfc0ac',
    brightness: 0,
    saturation: 1,
    warmth: 0,
  },
  lashColor: 'obsidian',

  heart: {
    enabled: true,
    size: 0.48,
    intensity: 1.0,
    colorHex: '#ff609e',
    glow: 0.85,
    pulseSpeed: 1.25,
    pulseAmount: 0.075,
  },
  pupilEmotions: {
    loveMaxDilation: 0.87,
    loveIntensity: 1.0,
    rageSlitEnabled: true,
  },

  brightness: 1.0,
  contrast: 1.0,
  saturation: 1.0,
  reflections: 1.0,
  detail: 1.0,
  light: 0.58,
  pupilScale: 1.0,

  speed: 1.0,
  blinkRate: 1.0,
  organicity: 0.78,
  smoothness: 1.0,

  showFilaments: true,
  showSpores: false,

  zoom: 1.0,
  density: 1.08,
};

export const BUILTIN_PRESETS: EyePreset[] = [
  {
    id: 'entity-abyssal',
    name: 'Образец 1977',
    subtitle: 'Абиссаль · охра',
    anatomy: 'entity',
    builtIn: true,
    swatch: ['#878b91', '#9c8b4e'],
    patch: { anatomy: 'entity', iris: 'ochre', organism: 'abyssal', colorMode: 'truecolor', showFilaments: true, showSpores: true },
  },
  {
    id: 'entity-biolum',
    name: 'Биолюминесцент',
    subtitle: 'Индиго · циан · щель',
    anatomy: 'entity',
    builtIn: true,
    swatch: ['#2b1e66', '#5fffe0'],
    patch: { anatomy: 'entity', iris: 'cephalopod', organism: 'abyssal', colorMode: 'biolum', params: { pupilShape: 'slit', filamentLength: 1.25 } },
  },
  {
    id: 'masc-steel',
    name: 'Стальной охотник',
    subtitle: 'Светлая кожа · Hunter v1',
    anatomy: 'masculine',
    builtIn: true,
    swatch: ['#dfc0ac', '#5f87a6'],
    patch: { anatomy: 'masculine', iris: 'steel', skin: { preset: 'fair', brightness: 0, saturation: 1, warmth: 0 }, lashColor: 'obsidian' },
  },
  {
    id: 'masc-porcelain',
    name: 'Фарфоровый лёд',
    subtitle: 'Фарфорово-белый · сапфир',
    anatomy: 'masculine',
    builtIn: true,
    swatch: ['#f3f1f4', '#3a7bd5'],
    patch: { anatomy: 'masculine', iris: 'sapphire', skin: { preset: 'porcelain-white', brightness: 0, saturation: 1, warmth: 0 }, lashColor: 'frost' },
  },
  {
    id: 'masc-obsidian',
    name: 'Ночной обсидиан',
    subtitle: 'Глубокий чёрный · серебро',
    anatomy: 'masculine',
    builtIn: true,
    swatch: ['#17171d', '#6b707c'],
    patch: { anatomy: 'masculine', iris: 'obsidian-silver', skin: { preset: 'deep-black', brightness: 0, saturation: 1, warmth: 0 }, lashColor: 'obsidian' },
  },
  {
    id: 'masc-wolf',
    name: 'Янтарный волк',
    subtitle: 'Средняя кожа · янтарь',
    anatomy: 'masculine',
    builtIn: true,
    swatch: ['#cfa482', '#d98f2b'],
    patch: { anatomy: 'masculine', iris: 'amber', skin: { preset: 'medium', brightness: 0, saturation: 1, warmth: 0 }, lashColor: 'espresso' },
  },
  {
    id: 'fem-sapphire',
    name: 'Звёздный сапфир',
    subtitle: 'Очень светлая · v2',
    anatomy: 'feminine',
    builtIn: true,
    swatch: ['#f0d8cc', '#3a7bd5'],
    patch: { anatomy: 'feminine', iris: 'sapphire', skin: { preset: 'very-fair', brightness: 0, saturation: 1, warmth: 0 }, lashColor: 'obsidian' },
  },
  {
    id: 'fem-porcelain-rose',
    name: 'Фарфоровый кварц',
    subtitle: 'Фарфорово-белый · кварц',
    anatomy: 'feminine',
    builtIn: true,
    swatch: ['#f3f1f4', '#d16b92'],
    patch: { anatomy: 'feminine', iris: 'rose-quartz', skin: { preset: 'porcelain-white', brightness: 0, saturation: 1, warmth: 0 }, lashColor: 'indigo' },
  },
  {
    id: 'fem-obsidian-jade',
    name: 'Обсидиан и нефрит',
    subtitle: 'Глубокий чёрный · изумруд',
    anatomy: 'feminine',
    builtIn: true,
    swatch: ['#17171d', '#2c9c82'],
    patch: { anatomy: 'feminine', iris: 'celestial-jade', skin: { preset: 'deep-black', brightness: 0, saturation: 1, warmth: 0 }, lashColor: 'obsidian' },
  },
  {
    id: 'fem-amethyst',
    name: 'Сумеречный аметист',
    subtitle: 'Фарфор · аметист · бровь',
    anatomy: 'feminine',
    builtIn: true,
    swatch: ['#f0d8cc', '#9b5de5'],
    patch: { anatomy: 'feminine', iris: 'amethyst-rose', skin: { preset: 'very-fair', brightness: 0, saturation: 1, warmth: 0 }, lashColor: 'indigo', params: { browVisible: true } },
  },
];

export function sortCustomGlyphsPreview(raw: string, autoSort: boolean, invert: boolean): string[] {
  const ORDER = " `.'·,^\":;-_~<>!i|l1/\\(){}[]?+r*tfjcxvunzsoae=023456789◇○△▽◈◆●♥░▒▓#%$&@MWBQ█";
  const seen = new Set<string>();
  const chars: string[] = [];
  for (const ch of Array.from(raw)) {
    if (/\s/.test(ch)) continue;
    if (!seen.has(ch)) {
      seen.add(ch);
      chars.push(ch);
    }
  }
  if (chars.length === 0) chars.push('.', ':', '-', '=', '+', '*', '#', '@');
  if (autoSort && chars.length > 1) {
    const score = (c: string) => {
      const i = ORDER.indexOf(c);
      return i >= 0 ? i : ORDER.length * 0.5;
    };
    chars.sort((a, b) => score(a) - score(b));
  }
  if (invert) chars.reverse();
  return chars;
}
