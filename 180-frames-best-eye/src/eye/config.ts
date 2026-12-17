import type {
  AnatomyId,
  AnatomyMeta,
  AnatomyParams,
  BackgroundModeId,
  BehaviorModeId,
  CellFillMode,
  ColorModeId,
  ColorModeMeta,
  CuratedPreset,
  EmotionId,
  EmotionMeta,
  EyeConfig,
  IrisId,
  IrisPaletteMeta,
  LashColorId,
  LashColorMeta,
  OrganismId,
  OrganismPaletteMeta,
  PixelSubMode,
  PupilShapeId,
  RenderStyleId,
  RenderStyleMeta,
  RGB,
  SkinPaletteMeta,
  SkinToneId,
} from './types';

// Exact index tables matching crates/eye-core/src/types.rs & palettes.rs
export const ANATOMY_IDS: readonly AnatomyId[] = ['entity', 'masculine', 'feminine'];
export const PUPIL_SHAPE_IDS: readonly PupilShapeId[] = ['auto', 'round', 'expressive', 'ovoid', 'slit', 'diamond', 'w-bar'];
export const EMOTION_IDS: readonly EmotionId[] = [
  'neutral', 'shock', 'love', 'rage', 'fear', 'focus', 'disgust', 'sadness', 'sleepy', 'hunt', 'dream',
];
export const BEHAVIOR_IDS: readonly BehaviorModeId[] = ['follow', 'auto', 'stare', 'reading', 'scan', 'manual'];
export const RENDER_STYLE_IDS: readonly RenderStyleId[] = [
  'ascii', 'dense', 'punctuation', 'extended', 'alphanumeric', 'etching', 'custom', 'fullcolor-ascii', 'pixel',
];
export const PIXEL_MODE_IDS: readonly PixelSubMode[] = ['halfblock', 'hd'];
export const COLOR_MODE_IDS: readonly ColorModeId[] = [
  'truecolor', 'ansi256', 'ansi16', 'mono', 'amber', 'cold-organic', 'biolum', 'thermal', 'sanguine', 'mycelium',
];
export const CELL_FILL_IDS: readonly CellFillMode[] = ['void', 'veil', 'solid'];
export const BACKGROUND_IDS: readonly BackgroundModeId[] = [
  'theme', 'void', 'obsidian', 'slate', 'midnight', 'warm', 'studio-halo', 'custom',
];
export const IRIS_IDS: readonly IrisId[] = [
  'sapphire', 'steel', 'honey', 'rose-quartz', 'ochre', 'cephalopod', 'glaucous', 'amber',
  'crimson', 'violet', 'emerald', 'albino', 'amethyst-rose', 'celestial-jade', 'obsidian-silver',
];
export const ORGANISM_IDS: readonly OrganismId[] = ['abyssal', 'chitin', 'opal', 'lichen', 'obsidian', 'sanguine'];
export const SKIN_IDS: readonly SkinToneId[] = ['porcelain', 'ivory', 'warm', 'olive', 'bronze', 'umber', 'moonlight'];
export const LASH_COLOR_IDS: readonly LashColorId[] = ['auto', 'obsidian', 'espresso', 'ash', 'indigo', 'auburn', 'frost'];

export const ANATOMIES: Record<AnatomyId, AnatomyMeta> = {
  entity: {
    id: 'entity',
    code: '01 · ENTITY',
    label: 'Сущность',
    en: 'Unknown Organism',
    tagline: 'неизвестный биологический организм',
    desc: 'Автономная мышечная мантия с кожными складками, сенсорными ресничками, плавающими нитями и трансформирующимся зрачком.',
    accent: '#d4ad6a',
    accentSoft: 'rgba(212, 173, 106, 0.14)',
    accentBorder: 'rgba(212, 173, 106, 0.44)',
    isHuman: false,
    defaultIris: 'ochre',
    defaultSkin: 'porcelain',
    defaultOrganism: 'abyssal',
    defaultLashColor: 'auto',
    defaults: {
      eyeWidth: 1.0,
      eyeHeight: 1.0,
      canthalTilt: 0.0,
      hoodDepth: 1.0,
      creaseHeight: 1.0,
      irisSize: 1.0,
      irisOval: 1.0,
      lashLength: 1.0,
      lashDensity: 1.0,
      browVisible: false,
      browArch: 0.0,
      browThickness: 1.0,
      pupilShape: 'auto',
      irisGlow: 1.0,
      limbalStrength: 1.0,
      veinAmount: 1.0,
      lashLine: 1.0,
      lowerLashes: 0.0,
      wingLength: 0.0,
      filamentLength: 1.0,
      mantlePleats: 1.0,
    },
  },
  masculine: {
    id: 'masculine',
    code: '02 · MASCULINE',
    label: 'Мужской',
    en: 'Idealized Hunter Eye',
    tagline: 'hunter eye · кошачья щель при ярости',
    desc: 'Вытянутая миндалевидная форма, уверенный положительный наклон внешнего уголка, нависающее веко и зрачок, плавно сужающийся в кошачью щель при ярости и охоте.',
    accent: '#7cb5e2',
    accentSoft: 'rgba(124, 181, 226, 0.14)',
    accentBorder: 'rgba(124, 181, 226, 0.44)',
    isHuman: true,
    defaultIris: 'steel',
    defaultSkin: 'porcelain',
    defaultOrganism: 'abyssal',
    defaultLashColor: 'auto',
    defaults: {
      eyeWidth: 1.0,
      eyeHeight: 1.0,
      canthalTilt: 0.08,
      hoodDepth: 1.05,
      creaseHeight: 0.86,
      irisSize: 0.96,
      irisOval: 1.01,
      lashLength: 0.72,
      lashDensity: 0.9,
      browVisible: true,
      browArch: -0.06,
      browThickness: 1.08,
      pupilShape: 'auto',
      irisGlow: 1.05,
      limbalStrength: 1.05,
      veinAmount: 1.0,
      lashLine: 1.0,
      lowerLashes: 0.85,
      wingLength: 1.0,
      filamentLength: 0.0,
      mantlePleats: 0.0,
    },
  },
  feminine: {
    id: 'feminine',
    code: '03 · FEMININE',
    label: 'Женский',
    en: 'Idealized Anime-Inspired',
    tagline: 'сияющая радужка · кошачья щель при ярости',
    desc: 'Гармоничный плавный миндаль, приподнятый уголок, бархатные изогнутые ресницы, многослойная радужка и изящный хищный зрачок при ярости и охоте.',
    accent: '#c89be8',
    accentSoft: 'rgba(200, 155, 232, 0.14)',
    accentBorder: 'rgba(200, 155, 232, 0.44)',
    isHuman: true,
    defaultIris: 'sapphire',
    defaultSkin: 'porcelain',
    defaultOrganism: 'opal',
    defaultLashColor: 'auto',
    defaults: {
      eyeWidth: 1.0,
      eyeHeight: 1.0,
      canthalTilt: 0.04,
      hoodDepth: 0.62,
      creaseHeight: 1.12,
      irisSize: 1.04,
      irisOval: 1.08,
      lashLength: 1.15,
      lashDensity: 1.12,
      browVisible: true,
      browArch: 0.28,
      browThickness: 0.78,
      pupilShape: 'auto',
      irisGlow: 1.25,
      limbalStrength: 1.0,
      veinAmount: 1.0,
      lashLine: 1.0,
      lowerLashes: 1.0,
      wingLength: 1.0,
      filamentLength: 0.0,
      mantlePleats: 0.0,
    },
  },
};

export const ANATOMY_LIST = Object.values(ANATOMIES);

export function cloneAnatomyDefaults(): Record<AnatomyId, AnatomyParams> {
  return {
    entity: { ...ANATOMIES.entity.defaults },
    masculine: { ...ANATOMIES.masculine.defaults },
    feminine: { ...ANATOMIES.feminine.defaults },
  };
}

export const EMOTIONS: Record<EmotionId, EmotionMeta> = {
  neutral: { id: 'neutral', label: 'Нейтрально', en: 'neutral', cue: 'спокойное присутствие · естественный ритм', accent: '#b7aa94' },
  shock: { id: 'shock', label: 'Шок', en: 'shock', cue: 'резкое расширение · замирание · белёсый всплеск', accent: '#e6eef5' },
  love: { id: 'love', label: 'Нежность', en: 'affection', cue: 'широкий зрачок · тёплые блики · чистая склера', accent: '#f0b89e' },
  rage: { id: 'rage', label: 'Ярость', en: 'rage', cue: 'кошачья щель зрачка · капилляры · дрожь и прилив', accent: '#d95342' },
  fear: { id: 'fear', label: 'Страх', en: 'fear', cue: 'расширенный ровный зрачок · метание взгляда · дрожь', accent: '#8cb3c9' },
  focus: { id: 'focus', label: 'Фокус', en: 'focus', cue: 'собранный зрачок · стальная неподвижность', accent: '#d4c392' },
  disgust: { id: 'disgust', label: 'Отвращение', en: 'disgust', cue: 'асимметричный прищур · узкий миндалевидный зрачок', accent: '#98ad63' },
  sadness: { id: 'sadness', label: 'Грусть', en: 'sadness', cue: 'накопление и падение слезы · опущенный тихий взгляд', accent: '#7698c4' },
  sleepy: { id: 'sleepy', label: 'Сонливость', en: 'sleepy', cue: 'тяжёлое верхнее веко · долгие вязкие моргания', accent: '#91889c' },
  hunt: { id: 'hunt', label: 'Охота', en: 'hunt', cue: 'бритвенная кошачья щель · без моргания · захват цели', accent: '#d9b54a' },
  dream: { id: 'dream', label: 'Сон · REM', en: 'dream', cue: 'сомкнутые веки · под кожей движутся сновидения', accent: '#7d82a3' },
};

export const EMOTION_LIST = Object.values(EMOTIONS);

export const RENDER_STYLES: Record<RenderStyleId, RenderStyleMeta> = {
  ascii: {
    id: 'ascii',
    label: 'Классический ASCII',
    shortLabel: 'ASCII',
    en: 'Classic ASCII',
    pureAscii: true,
    isPixel: false,
    desc: 'Структурные контуры, волокна и чистая светотень',
    sample: '.:-=+*#%@/|\\()',
  },
  dense: {
    id: 'dense',
    label: 'Плотный ASCII',
    shortLabel: 'Dense',
    en: 'Dense ASCII',
    pureAscii: true,
    isPixel: false,
    desc: '70-ступенчатая шкала плотности для плавных градиентов',
    sample: ".:il!><~+rjxnuvX0O#MW&8%B@$",
  },
  punctuation: {
    id: 'punctuation',
    label: 'Пунктуация',
    shortLabel: 'Punct',
    en: 'Punctuation',
    pureAscii: true,
    isPixel: false,
    desc: 'Только знаки препинания и символы без букв и цифр',
    sample: '.,:;~-_!/?|<>=+*&%$#@',
  },
  extended: {
    id: 'extended',
    label: 'Расширенные символы',
    shortLabel: 'Extended',
    en: 'Extended Symbols',
    pureAscii: false,
    isPixel: false,
    desc: 'Органические волны, кристаллы и точные Unicode-глифы',
    sample: '·.:~≈∿/\\|-+*◇◈○●¤✦',
  },
  alphanumeric: {
    id: 'alphanumeric',
    label: 'Буквы и цифры',
    shortLabel: 'AlphaNum',
    en: 'Alphanumeric',
    pureAscii: true,
    isPixel: false,
    desc: 'Выразительный поток латинских букв и цифр по яркости',
    sample: ' .:il1vrxnuvzoaeO0XMWB8',
  },
  etching: {
    id: 'etching',
    label: 'Гравюра / штриховка',
    shortLabel: 'Etching',
    en: 'Etching / Hatching',
    pureAscii: true,
    isPixel: false,
    desc: 'Перекрёстная штриховка как на анатомическом офорте',
    sample: ".,':;-_/\\|=+xX#%",
  },
  custom: {
    id: 'custom',
    label: 'Свой набор глифов',
    shortLabel: 'Custom',
    en: 'Custom Glyphs',
    pureAscii: false,
    isPixel: false,
    desc: 'Ваши символы с автосортировкой по плотности штриха',
    sample: '@#$%&*+=-/\\|~^<>',
  },
  'fullcolor-ascii': {
    id: 'fullcolor-ascii',
    label: 'Цветной ASCII',
    shortLabel: 'Color ASCII',
    en: 'Full Color ASCII',
    pureAscii: true,
    isPixel: false,
    desc: 'Насыщенный 24-bit ANSI фон + фактурные символы',
    sample: '.:;~=+*ox#%&@$',
    badge: '24-BIT',
  },
  pixel: {
    id: 'pixel',
    label: 'Pixel RGB',
    shortLabel: 'Pixel RGB',
    en: 'Half-Block ▀▄ & HD RGB',
    pureAscii: false,
    isPixel: true,
    desc: 'Полноцветный движок: ANSI-полублоки ▀▄ (2×Y) и гладкий HD-режим в Rust WASM',
    sample: '▀▄█░▒▓',
    badge: '▀▄ / HD',
  },
};

export const RENDER_STYLE_LIST = Object.values(RENDER_STYLES);

export const COLOR_MODES: Record<ColorModeId, ColorModeMeta> = {
  truecolor: { id: 'truecolor', label: 'Truecolor 24-bit', en: 'true color', desc: 'полная живая палитра и цветовые акценты эмоций', voidBg: [6, 7, 10], stops: ['#12151b', '#6d707a', '#9c8b4e', '#ce7c34', '#f4ede0'] },
  ansi256: { id: 'ansi256', label: '256 цветов', en: 'xterm-256', desc: 'куб 6×6×6 + 24 оттенка серого с дизерингом', voidBg: [0, 0, 0], stops: ['#080808', '#5f5f5f', '#87875f', '#d7875f', '#eeeeee'] },
  ansi16: { id: 'ansi16', label: '16 цветов', en: 'ansi-16', desc: 'классический 16-цветный терминал с сеткой Байера', voidBg: [0, 0, 0], stops: ['#000000', '#555555', '#aa5500', '#ffff55', '#ffffff'] },
  mono: { id: 'mono', label: 'Монохром', en: 'monochrome', desc: 'костяной белый и серебряный фосфор на чёрном', voidBg: [5, 5, 6], stops: ['#0b0c0e', '#3c4045', '#878b90', '#cfd2d4', '#f7f7f5'] },
  amber: { id: 'amber', label: 'Янтарь P3', en: 'amber CRT', desc: 'тёплый люминофор старого научного терминала', voidBg: [8, 5, 3], stops: ['#1a0e04', '#6b3b0e', '#c97818', '#ffb642', '#fff0be'] },
  'cold-organic': { id: 'cold-organic', label: 'Холодная органика', en: 'cold organic', desc: 'глубоководный сланец, сизый оттенок и ледяной блеск', voidBg: [5, 8, 11], stops: ['#0c151d', '#2b4a59', '#618f96', '#b8d8d6', '#eef9f8'] },
  biolum: { id: 'biolum', label: 'Биолюминесценция', en: 'bioluminescent', desc: 'ночной индиго с циановым свечением радужки', voidBg: [4, 5, 12], stops: ['#0c0e29', '#2b1e66', '#1687a7', '#5fffe0', '#e6fff9'] },
  thermal: { id: 'thermal', label: 'Термограмма', en: 'thermal IR', desc: 'инфракрасная сигнатура живого тепла', voidBg: [4, 2, 10], stops: ['#140836', '#69126e', '#cc2b52', '#ff9a2e', '#fff7cc'] },
  sanguine: { id: 'sanguine', label: 'Сангвина', en: 'sanguine ink', desc: 'анатомический офорт: кость, ржавчина и бордо', voidBg: [9, 5, 6], stops: ['#1c0b0e', '#5c1a22', '#a83c38', '#d99a7e', '#f5e4d4'] },
  mycelium: { id: 'mycelium', label: 'Мицелий', en: 'mycelium spore', desc: 'слоновая кость, мох, лишайник и серный блеск', voidBg: [6, 8, 5], stops: ['#12180e', '#3c4d2d', '#829448', '#d6d47a', '#f7f5d2'] },
};

export const COLOR_MODE_LIST = Object.values(COLOR_MODES);

export const IRISES: Record<IrisId, IrisPaletteMeta> = {
  sapphire: { id: 'sapphire', label: 'Сапфир', en: 'dawn sapphire', group: 'idealized', swatch: '#4678e6', deep: [18, 34, 96], glow: [118, 246, 255] },
  steel: { id: 'steel', label: 'Сталь', en: 'ice steel', group: 'idealized', swatch: '#6ca6d4', deep: [22, 44, 78], glow: [158, 232, 255] },
  honey: { id: 'honey', label: 'Мёд', en: 'honey amber', group: 'idealized', swatch: '#cc8236', deep: [62, 28, 12], glow: [255, 226, 128] },
  'rose-quartz': { id: 'rose-quartz', label: 'Кварц', en: 'rose quartz', group: 'idealized', swatch: '#d16b92', deep: [76, 24, 58], glow: [255, 212, 196] },
  'amethyst-rose': { id: 'amethyst-rose', label: 'Роз. аметист', en: 'rose amethyst', group: 'idealized', swatch: '#9b5de5', deep: [44, 18, 76], glow: [255, 192, 226] },
  'celestial-jade': { id: 'celestial-jade', label: 'Нефрит', en: 'celestial jade', group: 'idealized', swatch: '#2c9c82', deep: [14, 48, 48], glow: [166, 252, 204] },
  'obsidian-silver': { id: 'obsidian-silver', label: 'Серебро', en: 'obsidian silver', group: 'idealized', swatch: '#6b707c', deep: [22, 24, 32], glow: [204, 218, 240] },
  ochre: { id: 'ochre', label: 'Охра', en: 'mineral ochre', group: 'organic', swatch: '#9c8b4e', deep: [34, 42, 36], glow: [232, 214, 134] },
  cephalopod: { id: 'cephalopod', label: 'Каракатица', en: 'cephalopod', group: 'organic', swatch: '#6b9a95', deep: [22, 46, 52], glow: [148, 238, 218] },
  glaucous: { id: 'glaucous', label: 'Лёд', en: 'glaucous', group: 'organic', swatch: '#84a2b8', deep: [28, 44, 66], glow: [196, 236, 250] },
  amber: { id: 'amber', label: 'Янтарь', en: 'predator amber', group: 'organic', swatch: '#d98f2b', deep: [68, 36, 14], glow: [255, 228, 122] },
  crimson: { id: 'crimson', label: 'Рубин', en: 'venous crimson', group: 'organic', swatch: '#a6383a', deep: [48, 14, 18], glow: [255, 168, 126] },
  violet: { id: 'violet', label: 'Аметист', en: 'abyssal violet', group: 'organic', swatch: '#8264a8', deep: [38, 20, 76], glow: [242, 184, 246] },
  emerald: { id: 'emerald', label: 'Малахит', en: 'sulfur jade', group: 'organic', swatch: '#529c72', deep: [16, 48, 38], glow: [176, 248, 188] },
  albino: { id: 'albino', label: 'Жемчуг', en: 'pearl albino', group: 'organic', swatch: '#d9c0c2', deep: [96, 66, 76], glow: [252, 218, 224] },
};

export const IRIS_LIST = Object.values(IRISES);

export const ORGANISMS: Record<OrganismId, OrganismPaletteMeta> = {
  abyssal: { id: 'abyssal', label: 'Абиссаль', en: 'abyssal slate', swatch: '#878b91' },
  chitin: { id: 'chitin', label: 'Хитин', en: 'obsidian chitin', swatch: '#7d6b56' },
  opal: { id: 'opal', label: 'Опал', en: 'translucent opal', swatch: '#b8b2bc' },
  lichen: { id: 'lichen', label: 'Лишайник', en: 'benthic lichen', swatch: '#737d64' },
  obsidian: { id: 'obsidian', label: 'Обсидиан', en: 'volcanic ash', swatch: '#4a4e54' },
  sanguine: { id: 'sanguine', label: 'Препарат', en: 'specimen wax', swatch: '#9c7874' },
};

export const ORGANISM_LIST = Object.values(ORGANISMS);

export const SKIN_TONES: Record<SkinToneId, SkinPaletteMeta> = {
  porcelain: { id: 'porcelain', label: 'Фарфор', en: 'porcelain', swatch: '#edd7cc' },
  ivory: { id: 'ivory', label: 'Слон. кость', en: 'ivory', swatch: '#e4c2a8' },
  warm: { id: 'warm', label: 'Персик', en: 'warm peach', swatch: '#d6a984' },
  olive: { id: 'olive', label: 'Оливковый', en: 'olive', swatch: '#be9772' },
  bronze: { id: 'bronze', label: 'Бронза', en: 'bronze', swatch: '#966544' },
  umber: { id: 'umber', label: 'Умбра', en: 'deep umber', swatch: '#63402c' },
  moonlight: { id: 'moonlight', label: 'Алебастр', en: 'moonlight', swatch: '#c8cddc' },
};

export const SKIN_TONE_LIST = Object.values(SKIN_TONES);

export const LASH_COLORS: Record<LashColorId, LashColorMeta> = {
  auto: { id: 'auto', label: 'Авто', swatch: 'linear-gradient(135deg,#1d1921,#3c3034)' },
  obsidian: { id: 'obsidian', label: 'Обсидиан', swatch: '#14151c' },
  espresso: { id: 'espresso', label: 'Кофе', swatch: '#2b1b16' },
  ash: { id: 'ash', label: 'Пепел', swatch: '#484c58' },
  indigo: { id: 'indigo', label: 'Индиго', swatch: '#202654' },
  auburn: { id: 'auburn', label: 'Каштан', swatch: '#582820' },
  frost: { id: 'frost', label: 'Серебро', swatch: '#d2dae8' },
};

export const LASH_COLOR_LIST = Object.values(LASH_COLORS);

export const BACKGROUNDS: { id: BackgroundModeId; label: string; rgb: RGB | null; halo?: RGB; swatch: string }[] = [
  { id: 'theme', label: 'По палитре', rgb: null, swatch: 'linear-gradient(135deg,#07090d,#151926)' },
  { id: 'void', label: 'Чёрный', rgb: [4, 4, 6], swatch: '#040406' },
  { id: 'obsidian', label: 'Обсидиан', rgb: [11, 13, 18], swatch: '#0b0d12' },
  { id: 'slate', label: 'Графит', rgb: [18, 22, 30], swatch: '#12161e' },
  { id: 'midnight', label: 'Полночь', rgb: [9, 13, 28], swatch: '#090d1c' },
  { id: 'warm', label: 'Тёплая тьма', rgb: [16, 11, 10], swatch: '#100b0a' },
  { id: 'studio-halo', label: 'Ореол', rgb: [8, 10, 14], halo: [44, 50, 68], swatch: 'radial-gradient(circle,#363f56,#080a0e)' },
  { id: 'custom', label: 'Свой', rgb: null, swatch: 'conic-gradient(#d4ad6a,#7cb5e2,#c89be8,#d4ad6a)' },
];

export const BEHAVIOR_MODES: { id: BehaviorModeId; label: string; en: string; desc: string }[] = [
  { id: 'follow', label: 'Курсор', en: 'follow', desc: 'следит за курсором, пока тот движется' },
  { id: 'auto', label: 'Автономно', en: 'auto', desc: 'свободно осматривается и живёт само' },
  { id: 'stare', label: 'В глаза', en: 'stare', desc: 'удерживает пристальный прямой взгляд' },
  { id: 'reading', label: 'Чтение', en: 'reading', desc: 'пробегает невидимые строки слева направо' },
  { id: 'scan', label: 'Скан', en: 'scan', desc: 'методично сканирует горизонт' },
  { id: 'manual', label: 'Ручной', en: 'manual', desc: 'удерживает заданную точку взгляда' },
];

export const CELL_FILLS: { id: CellFillMode; label: string; desc: string }[] = [
  { id: 'void', label: 'Чистый', desc: 'только символы на пустом фоне' },
  { id: 'veil', label: 'Вуаль', desc: 'тонкий фон для объёма, символы впереди' },
  { id: 'solid', label: 'Плотный', desc: 'насыщенный двухцветный ANSI (фон + глиф)' },
];

export const PUPIL_SHAPES: { id: PupilShapeId; label: string; hint: string }[] = [
  { id: 'auto', label: 'Авто', hint: 'Круглый в покое, кошачья щель при ярости/охоте' },
  { id: 'expressive', label: 'Мягкий', hint: 'Плавный вертикальный овал при ярости' },
  { id: 'round', label: 'Круг', hint: 'Всегда строго круглый' },
  { id: 'slit', label: 'Щель', hint: 'Постоянная кошачья щель' },
  { id: 'diamond', label: 'Ромб', hint: 'Заострённый кристальный зрачок' },
  { id: 'w-bar', label: 'W', hint: 'W-волна каракатицы' },
];

export const CUSTOM_GLYPH_PRESETS: { label: string; ramp: string }[] = [
  { label: 'Классика', ramp: ' .,:;-~=+*ox#%&@$' },
  { label: 'Знаки', ramp: ' .^~-+*=<>/\\|&%$#@' },
  { label: 'Геометрия', ramp: ' ·:-=+◇◈◆△▽○●' },
  { label: 'Геном ACGT', ramp: ' .,:;acgt-+*ACGT#@' },
  { label: 'HEX 0–F', ramp: ' .:-0123456789ABCDEF#@' },
  { label: 'Блоки', ramp: ' ·░▒▓█' },
  { label: 'Точки', ramp: ' ·.:•oO●' },
  { label: 'Бинарный', ramp: ' ·01' },
];

export const CURATED_PRESETS: CuratedPreset[] = [
  // Entity
  { id: 'ent-abyssal', anatomy: 'entity', label: 'Абиссаль', subtitle: 'охра · сланец', iris: 'ochre', organism: 'abyssal', colorMode: 'truecolor', swatches: ['#9c8b4e', '#6f7480'] },
  { id: 'ent-cephalopod', anatomy: 'entity', label: 'Каракатица', subtitle: 'W-зрачок · опал', iris: 'cephalopod', organism: 'opal', colorMode: 'truecolor', params: { pupilShape: 'w-bar' }, swatches: ['#6b9a95', '#b8b2bc'] },
  { id: 'ent-predator', anatomy: 'entity', label: 'Хищник', subtitle: 'янтарная щель · хитин', iris: 'amber', organism: 'chitin', colorMode: 'truecolor', params: { pupilShape: 'slit' }, swatches: ['#d98f2b', '#6d5b47'] },
  { id: 'ent-biolum', anatomy: 'entity', label: 'Биолюминесцент', subtitle: 'индиго · циан', iris: 'cephalopod', organism: 'abyssal', colorMode: 'biolum', params: { pupilShape: 'slit', filamentLength: 1.25 }, swatches: ['#2b1e66', '#5fffe0'] },
  { id: 'ent-specimen', anatomy: 'entity', label: 'Препарат', subtitle: 'рубин · воск', iris: 'crimson', organism: 'sanguine', colorMode: 'truecolor', params: { pupilShape: 'diamond' }, swatches: ['#a6383a', '#9c7874'] },

  // Masculine
  { id: 'masc-steel', anatomy: 'masculine', label: 'Северная сталь', subtitle: 'ледяной голубой · фарфор', iris: 'steel', skinTone: 'porcelain', lashColor: 'auto', colorMode: 'truecolor', swatches: ['#5b9bd5', '#a8e4ff'] },
  { id: 'masc-wolf', anatomy: 'masculine', label: 'Янтарный волк', subtitle: 'золото · кошачья щель', iris: 'amber', skinTone: 'ivory', lashColor: 'espresso', colorMode: 'truecolor', emotion: 'hunt', intensity: 0.92, swatches: ['#d98f2b', '#ffe08a'] },
  { id: 'masc-frost', anatomy: 'masculine', label: 'Шестой лёд', subtitle: 'алебастр · сапфир · иней', iris: 'sapphire', skinTone: 'moonlight', lashColor: 'frost', colorMode: 'truecolor', params: { irisGlow: 1.4, lashLength: 1.05 }, swatches: ['#c8cddc', '#4678e6'] },
  { id: 'masc-jade', anatomy: 'masculine', label: 'Изумрудный клинок', subtitle: 'нефрит · оливковый', iris: 'celestial-jade', skinTone: 'olive', lashColor: 'obsidian', colorMode: 'truecolor', swatches: ['#2c9c82', '#a6fccc'] },
  { id: 'masc-crimson', anatomy: 'masculine', label: 'Ночная ярость', subtitle: 'рубин · алебастр', iris: 'crimson', skinTone: 'moonlight', lashColor: 'obsidian', colorMode: 'truecolor', emotion: 'rage', intensity: 0.96, swatches: ['#a6383a', '#ff9d8c'] },

  // Feminine
  { id: 'fem-sapphire', anatomy: 'feminine', label: 'Сапфир · Рассвет', subtitle: 'индиго и аквамарин', iris: 'sapphire', skinTone: 'porcelain', lashColor: 'auto', colorMode: 'truecolor', swatches: ['#3d6fe0', '#7af2ff'] },
  { id: 'fem-amethyst', anatomy: 'feminine', label: 'Аметист · Сумерки', subtitle: 'фиолет и розовый блик', iris: 'amethyst-rose', skinTone: 'porcelain', lashColor: 'indigo', colorMode: 'truecolor', params: { irisGlow: 1.38, wingLength: 1.15 }, swatches: ['#9b5de5', '#ffc6e8'] },
  { id: 'fem-cat-amber', anatomy: 'feminine', label: 'Золотая рысь', subtitle: 'янтарь · хищная щель', iris: 'amber', skinTone: 'ivory', lashColor: 'espresso', colorMode: 'truecolor', emotion: 'hunt', intensity: 0.95, swatches: ['#d98f2b', '#ffe394'] },
  { id: 'fem-rose', anatomy: 'feminine', label: 'Розовый кварц', subtitle: 'малиновый шёлк и персик', iris: 'rose-quartz', skinTone: 'porcelain', lashColor: 'auto', colorMode: 'truecolor', swatches: ['#c95b84', '#ffd0c4'] },
  { id: 'fem-jade', anatomy: 'feminine', label: 'Изумрудная роса', subtitle: 'нефрит · слон. кость', iris: 'celestial-jade', skinTone: 'ivory', lashColor: 'espresso', colorMode: 'truecolor', swatches: ['#2c9c82', '#b8ffd6'] },
  { id: 'fem-crimson', anatomy: 'feminine', label: 'Алый бархат', subtitle: 'рубин · алебастр', iris: 'crimson', skinTone: 'moonlight', lashColor: 'obsidian', colorMode: 'truecolor', emotion: 'rage', intensity: 0.94, params: { wingLength: 1.25 }, swatches: ['#a6383a', '#ffc8be'] },
];

export const DEFAULT_CONFIG: EyeConfig = {
  anatomy: 'entity',
  anatomyParams: cloneAnatomyDefaults(),

  emotion: 'neutral',
  intensity: 0.9,
  autoReturn: false,

  behavior: 'follow',
  autonomous: true,

  renderStyle: 'ascii',
  customGlyphs: ' .,:;-~=+*<>&%$#@',
  customGlyphAutoSort: false,
  customGlyphInvert: false,
  customGlyphContours: true,

  pixelMode: 'halfblock',
  pixelAA: true,
  pixelDither: true,
  pixelGrid: false,

  colorMode: 'truecolor',
  cellFill: 'veil',
  backgroundMode: 'theme',
  customBg: '#08090e',

  iris: 'ochre',
  organism: 'abyssal',
  skinTone: 'porcelain',
  lashColor: 'auto',

  light: 0.56,
  brightness: 1.0,
  contrast: 1.0,
  saturation: 1.0,
  reflections: 1.0,
  detail: 1.0,

  pupilScale: 1.0,
  speed: 1.0,
  blinkRate: 1.0,
  organicity: 0.78,
  transitionSmoothness: 1.0,

  showFilaments: true,
  showSpores: true,

  zoom: 1.0,
  density: 1.0,
};

export function hexToRgb(hex: string, fallback: RGB = [6, 7, 10]): RGB {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? fallback : [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? fallback : [r, g, b];
  }
  return fallback;
}

export function resolveVoidBg(config: Pick<EyeConfig, 'colorMode' | 'backgroundMode' | 'customBg'>): RGB {
  if (config.backgroundMode === 'theme') return COLOR_MODES[config.colorMode].voidBg;
  if (config.backgroundMode === 'custom') return hexToRgb(config.customBg, COLOR_MODES[config.colorMode].voidBg);
  const found = BACKGROUNDS.find((b) => b.id === config.backgroundMode);
  return found?.rgb ?? COLOR_MODES[config.colorMode].voidBg;
}

export function resolveBackdropHalo(config: Pick<EyeConfig, 'backgroundMode'>): RGB | null {
  if (config.backgroundMode !== 'studio-halo') return null;
  return [44, 50, 68];
}

export function describePupilShape(
  aspect: number,
  pinch: number,
  wave: number,
  lobes: number,
  skew: number,
  size: number,
  isHuman: boolean,
  override: PupilShapeId = 'auto',
): string {
  if (override === 'round') return size > 0.54 ? 'расширенный' : 'круглый';
  if (override === 'slit') return isHuman ? 'кошачья щель' : 'щель';
  if (override === 'diamond') return 'ромб';
  if (override === 'w-bar') return 'W-волна';
  if (override === 'ovoid') return 'овал';
  if (isHuman) {
    if (override === 'expressive') {
      if (aspect < 0.42) return 'узкий овал';
    } else if (aspect < 0.42) {
      return 'кошачья щель';
    } else if (aspect < 0.72) {
      return 'узкий миндаль';
    }
    if (size > 0.54) return 'расширенный';
    if (size < 0.28) return 'собранный';
    return 'круглый';
  }
  if (wave > 0.35 && aspect > 1.35) return 'W-волна';
  if (aspect < 0.38 && pinch > 0.5) return 'щель';
  if (pinch > 0.28 && Math.round(lobes) === 4) return 'ромб';
  if (Math.abs(skew) > 0.2) return 'косой';
  if (size > 0.54) return 'расширенный';
  if (size < 0.28) return 'точечный';
  return 'овал';
}

export function formatActivity(id: number, arg: number): string {
  switch (id) {
    case 0: return 'пробуждается';
    case 1: return 'смотрит на вас';
    case 2: return 'смотрит в заданную точку';
    case 3: return 'читает невидимые строки';
    case 4: return 'сканирует пространство';
    case 5: return 'не сводит с вас взгляда';
    case 6: return 'существует самостоятельно';
    case 7: return 'удерживает направление';
    case 8: return 'следит за курсором';
    case 9: return 'спокойно наблюдает';
    case 10: return 'погружается в сон';
    case 11: return 'замер в шоке';
    case 12: return 'взял цель на прицел';
    case 13: return 'сверлит напряжённым взглядом';
    case 14: return 'отворачивается с отвращением';
    case 15: return 'мягко удерживает взгляд';
    case 16: return 'тихо опустил взгляд';
    case 17: return 'тревожно озирается';
    case 18: return 'предельно сосредоточен';
    case 19: return 'тяжело дремлет';
    case 20: return 'изучает вас';
    case 21: return 'проверяет неподвижный курсор';
    case 22: return 'уловил движение в стороне';
    case 23: return 'вглядывается в пространство';
    case 24: return `читает · строка ${arg || 1}`;
    case 25: return 'сканирует →';
    case 26: return 'сканирует ←';
    case 27: return 'REM-фаза · сновидение';
    case 28: return 'глубокий сон';
    case 29: return 'читает ваш ввод';
    case 30: return 'ожидает команды';
    case 31: return 'нежно провожает курсор';
    case 32: return 'тихо следит за курсором';
    default: return 'наблюдает';
  }
}
