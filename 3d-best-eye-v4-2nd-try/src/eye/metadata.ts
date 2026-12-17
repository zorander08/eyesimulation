import type {
  AnatomyId,
  BackdropId,
  BehaviorModeId,
  CellFillMode,
  ColorModeId,
  EmotionId,
  EyePreset,
  PupilShapeMode,
  RenderModeId,
} from './types';

export interface AnatomyMeta {
  id: AnatomyId;
  label: string;
  short: string;
  source: string;
  en: string;
  desc: string;
  traits: string[];
  accent: string;
}

export const ANATOMIES: Record<AnatomyId, AnatomyMeta> = {
  entity: {
    id: 'entity',
    label: 'Entity',
    short: 'Организм',
    source: 'best-eye / 3d-best-eye',
    en: 'Unknown Organism',
    desc: 'Автономная нечеловеческая сущность: скульптурная мышечная мантия, радиальные складки, сенсорные папиллы, био-нити и морфинг зрачка.',
    traits: ['Радиальная мантия', 'Щелевой / W-зрачок', 'Био-нити и папиллы'],
    accent: '#d8b87c',
  },
  masculine: {
    id: 'masculine',
    label: 'Masculine',
    short: 'Hunter Eye · v2',
    source: 'second-best-eye',
    en: 'Idealized Hunter Eye',
    desc: 'Мужская модель из second-best-eye: точные кубические Безье-веки, уверенный hunter-разрез, низкая скульптурная бровь, плотные короткие ресницы и глубокий взгляд.',
    traits: ['Безье-геометрия v2', 'Нависающее веко', 'Скульптурная бровь'],
    accent: '#7cb5e2',
  },
  feminine: {
    id: 'feminine',
    label: 'Feminine',
    short: 'Anime · Real · v3',
    source: '3d-best-eye',
    en: 'Anime-Inspired Realism',
    desc: 'Женская модель из 3d-best-eye: плавная открытая арка века, выраженная двойная складка, стрелка-крыло, 5-волосковые пучки ресниц и сияющая радужка.',
    traits: ['Арка и складка v3', 'Сияющая радужка', 'Пучковые ресницы'],
    accent: '#8cb8f0',
  },
};

export const ANATOMY_LIST: AnatomyMeta[] = [
  ANATOMIES.entity,
  ANATOMIES.masculine,
  ANATOMIES.feminine,
];

export interface EmotionMeta {
  id: EmotionId;
  label: string;
  en: string;
  cue: string;
  accent: string;
  badge?: string;
}

export const EMOTIONS: Record<EmotionId, EmotionMeta> = {
  neutral: {
    id: 'neutral',
    label: 'Нейтрально',
    en: 'Neutral',
    cue: 'Спокойное живое присутствие и естественное дыхание',
    accent: '#c4b8a3',
  },
  shock: {
    id: 'shock',
    label: 'Шок',
    en: 'Shock',
    cue: 'Резкое раскрытие век, широкий зрачок и короткое замирание',
    accent: '#e6eef7',
  },
  love: {
    id: 'love',
    label: 'Привязанность',
    en: 'Love / Affection',
    cue: 'Сильное расширение зрачка почти на всю радужку, чистая склера и тёплые блики',
    accent: '#f0b88a',
  },
  'strongly-in-love': {
    id: 'strongly-in-love',
    label: 'Сильная влюблённость',
    en: 'Strongly in Love',
    cue: 'Геометрический пульсирующий зрачок-сердечко внутри радужки, мягкое розовое свечение',
    accent: '#ff6ca8',
    badge: '♥',
  },
  rage: {
    id: 'rage',
    label: 'Ярость',
    en: 'Rage',
    cue: 'Узкая вертикальная кошачья щель на всех трёх профилях, капилляры и дрожь',
    accent: '#e05344',
  },
  fear: {
    id: 'fear',
    label: 'Страх',
    en: 'Fear',
    cue: 'Широко открытый глаз, ровный расширенный зрачок и быстрый тревожный взгляд',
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
    cue: 'Опущенный тихий взгляд, влага на нижнем веке и плавно стекающая слеза',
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
    cue: 'Хищный захват цели, пронзительный суженный зрачок и редкое моргание',
    accent: '#dfb94e',
  },
  dream: {
    id: 'dream',
    label: 'Сон · REM',
    en: 'Dream',
    cue: 'Сомкнутые веки и тихие быстрые движения глаза во сне',
    accent: '#848bb0',
  },
};

export const EMOTION_LIST: EmotionMeta[] = Object.values(EMOTIONS);

export interface RenderModeMeta {
  id: RenderModeId;
  label: string;
  en: string;
  engine: 'ascii' | 'pixel';
  badge?: string;
  desc: string;
  sample: string;
}

export const RENDER_MODES: Record<RenderModeId, RenderModeMeta> = {
  ascii: {
    id: 'ascii',
    label: 'Classic ASCII',
    en: 'classic ASCII',
    engine: 'ascii',
    desc: 'Структурные контуры, радиальные волокна и чистая светотень',
    sample: '.:-=+*#%@/|\\()',
  },
  dense: {
    id: 'dense',
    label: 'Dense ASCII',
    en: 'dense ASCII',
    engine: 'ascii',
    desc: 'Плотная 68-ступенчатая шкала для мягких переходов и объёма',
    sample: ".'`:;il!~+*cvox#%MW&@$",
  },
  punctuation: {
    id: 'punctuation',
    label: 'Punctuation',
    en: 'punctuation only',
    engine: 'ascii',
    desc: 'Исключительно знаки препинания без букв и цифр',
    sample: ".'`\",:;!~-_?/|()=+*%$#@",
  },
  extended: {
    id: 'extended',
    label: 'Extended Symbols',
    en: 'extended unicode',
    engine: 'ascii',
    desc: 'Волны, грани, полутона, тонкие Unicode-глифы и ♥/♡',
    sample: '·.:~≈∿─│◇◈◆○●♥✦░▒▓',
  },
  alphanumeric: {
    id: 'alphanumeric',
    label: 'Alphanumeric',
    en: 'alphanumeric',
    engine: 'ascii',
    desc: 'Оптически выверенная шкала из букв и цифр',
    sample: 'i1lrcvxuoae0248ZKMNBW',
  },
  etching: {
    id: 'etching',
    label: 'Etching / Hatching',
    en: 'copper etching',
    engine: 'ascii',
    desc: 'Направленная и перекрёстная штриховка в духе гравюры',
    sample: ".,':;-_/\\|=+xX#%",
  },
  custom: {
    id: 'custom',
    label: 'Custom Glyphs',
    en: 'custom glyphs',
    engine: 'ascii',
    badge: 'СВОЙ',
    desc: 'Ваш набор символов с автосортировкой по плотности штриха',
    sample: '@#$%&*+=-/\\|~^<>',
  },
  'fullcolor-ascii': {
    id: 'fullcolor-ascii',
    label: 'Full Color ASCII',
    en: 'full color ASCII',
    engine: 'ascii',
    badge: 'RGB',
    desc: 'Двухслойный ANSI: насыщенный цвет фона и контрастные глифы',
    sample: '.:;~=+*o#%@ + BG',
  },
  pixel: {
    id: 'pixel',
    label: 'Pixel RGB',
    en: 'TrueColor RGB',
    engine: 'pixel',
    badge: '▀▄',
    desc: 'Полноцветный Rust-движок: HD TrueColor и ANSI-полублоки ▀/▄',
    sample: '▀ ▄ █ TrueColor',
  },
};

export const RENDER_MODE_LIST = Object.values(RENDER_MODES);

export const COLOR_MODES: { id: ColorModeId; label: string; desc: string; stops: string[] }[] = [
  { id: 'truecolor', label: 'TrueColor 24-bit', desc: 'Полная палитра RGB', stops: ['#12151b', '#6d707a', '#5f87a6', '#d8b87c', '#f4ede0'] },
  { id: 'ansi256', label: 'ANSI 256', desc: 'Куб 6×6×6 + 24 серых', stops: ['#080808', '#5f5f5f', '#87875f', '#d7875f', '#eeeeee'] },
  { id: 'ansi16', label: 'ANSI 16', desc: 'Классический терминал', stops: ['#000000', '#555555', '#aa5500', '#ffff55', '#ffffff'] },
  { id: 'mono', label: 'Монохром', desc: 'Костяной и серебряный', stops: ['#0b0c0e', '#3c4045', '#878b90', '#cfd2d4', '#f7f7f5'] },
  { id: 'amber', label: 'Янтарь P3', desc: 'Тёплый CRT-люминофор', stops: ['#1a0e04', '#6b3b0e', '#c97818', '#ffb642', '#fff0be'] },
  { id: 'cold-organic', label: 'Холодная органика', desc: 'Сланец и ледяной блеск', stops: ['#0c151d', '#2b4a59', '#618f96', '#b8d8d6', '#eef9f8'] },
  { id: 'biolum', label: 'Биолюминесценция', desc: 'Индиго и циановый свет', stops: ['#0c0e29', '#2b1e66', '#1687a7', '#5fffe0', '#e6fff9'] },
  { id: 'thermal', label: 'Термограмма', desc: 'Инфракрасная сигнатура', stops: ['#140836', '#69126e', '#cc2b52', '#ff9a2e', '#fff7cc'] },
  { id: 'sanguine', label: 'Сангвина', desc: 'Кость, охра и кармин', stops: ['#1c0b0e', '#5c1a22', '#a83c38', '#d99a7e', '#f5e4d4'] },
  { id: 'mycelium', label: 'Мицелий', desc: 'Мох, лишайник и споры', stops: ['#12180e', '#3c4d2d', '#829448', '#d6d47a', '#f7f5d2'] },
];

export const CELL_FILLS: { id: CellFillMode; label: string; desc: string }[] = [
  { id: 'void', label: 'Чистый', desc: 'Только символы на фоне' },
  { id: 'veil', label: 'Вуаль', desc: 'Мягкая подложка для объёма' },
  { id: 'solid', label: 'Плотный', desc: 'Двухцветный ANSI (фон + глиф)' },
];

export const BACKDROPS: { id: BackdropId; label: string; swatch: string }[] = [
  { id: 'auto', label: 'Авто', swatch: '#060709' },
  { id: 'obsidian', label: 'Тьма', swatch: '#030304' },
  { id: 'carbon', label: 'Графит', swatch: '#111319' },
  { id: 'midnight', label: 'Индиго', swatch: '#080d18' },
  { id: 'espresso', label: 'Уголь', swatch: '#130f0d' },
  { id: 'slate', label: 'Сланец', swatch: '#181e26' },
  { id: 'studio-halo', label: 'Ореол', swatch: '#232836' },
];

export const SKIN_LIST: { id: string; label: string; short: string; swatch: string; group: 'extreme' | 'light' | 'medium' | 'dark' }[] = [
  { id: 'porcelain-white', label: 'Фарфорово-белый', short: 'Белый', swatch: '#f5f0f0', group: 'extreme' },
  { id: 'very-fair', label: 'Очень светлый', short: 'Светлый', swatch: '#f2dcd2', group: 'light' },
  { id: 'porcelain', label: 'Фарфор', short: 'Фарфор', swatch: '#e6c5b8', group: 'light' },
  { id: 'ivory-rose', label: 'Слоновая · роза', short: 'Роза', swatch: '#ecc8c0', group: 'light' },
  { id: 'ivory', label: 'Слоновая кость', short: 'Кость', swatch: '#d9b59d', group: 'light' },
  { id: 'cool-alabaster', label: 'Алебастр', short: 'Алебастр', swatch: '#d2c5c0', group: 'light' },
  { id: 'warm-peach', label: 'Тёплый персик', short: 'Персик', swatch: '#e0b393', group: 'light' },
  { id: 'warm-sand', label: 'Тёплый песок', short: 'Песок', swatch: '#c99874', group: 'medium' },
  { id: 'olive', label: 'Оливковый', short: 'Оливка', swatch: '#b28c6c', group: 'medium' },
  { id: 'golden-honey', label: 'Золотой мёд', short: 'Мёд', swatch: '#cc946a', group: 'medium' },
  { id: 'bronze', label: 'Бронза', short: 'Бронза', swatch: '#8f5d42', group: 'dark' },
  { id: 'espresso', label: 'Эспрессо', short: 'Эспрессо', swatch: '#5b3b2c', group: 'dark' },
  { id: 'deep-obsidian', label: 'Глубокий чёрный', short: 'Обсидиан', swatch: '#231d23', group: 'extreme' },
  { id: 'stylized-black', label: 'Стилизованный чёрный', short: 'Чёрный', swatch: '#121319', group: 'extreme' },
  { id: 'moonlight', label: 'Лунный алебастр', short: 'Лунный', swatch: '#b5bccf', group: 'extreme' },
];

export const IRIS_LIST: { id: string; label: string; group: 'feminine' | 'masculine' | 'organic'; swatch: string; swatchAlt: string }[] = [
  { id: 'cerulean-aria', label: 'Лазурная ария', group: 'feminine', swatch: '#4688e6', swatchAlt: '#76f2ff' },
  { id: 'sapphire', label: 'Сапфир', group: 'feminine', swatch: '#3a7bd5', swatchAlt: '#9ef3ff' },
  { id: 'wisteria-dusk', label: 'Глициния', group: 'feminine', swatch: '#8a5fd6', swatchAlt: '#ffa8e4' },
  { id: 'verdant-mist', label: 'Изумрудная дымка', group: 'feminine', swatch: '#38a682', swatchAlt: '#c0ffb2' },
  { id: 'sakura-amber', label: 'Сакура и янтарь', group: 'feminine', swatch: '#c95276', swatchAlt: '#ffc68a' },
  { id: 'honey-topaz', label: 'Медовый топаз', group: 'feminine', swatch: '#dfa036', swatchAlt: '#fff292' },
  { id: 'opal-silver', label: 'Опаловое серебро', group: 'feminine', swatch: '#b2bed8', swatchAlt: '#b0f2ff' },
  { id: 'crimson-nocturne', label: 'Рубин · ноктюрн', group: 'feminine', swatch: '#bd2b4a', swatchAlt: '#ff9874' },
  { id: 'steel', label: 'Ледяная сталь', group: 'masculine', swatch: '#6ca6d4', swatchAlt: '#9ee8ff' },
  { id: 'shadow-amber', label: 'Теневой янтарь', group: 'masculine', swatch: '#c47b2a', swatchAlt: '#ffda7c' },
  { id: 'obsidian-jade', label: 'Нефрит', group: 'masculine', swatch: '#357f6e', swatchAlt: '#90f4ce' },
  { id: 'storm-hazel', label: 'Грозовой орех', group: 'masculine', swatch: '#847e56', swatchAlt: '#e0ce7c' },
  { id: 'obsidian-silver', label: 'Дымчатое серебро', group: 'masculine', swatch: '#6b707c', swatchAlt: '#ccdcf0' },
  { id: 'crimson-ember', label: 'Багровый уголь', group: 'masculine', swatch: '#a82834', swatchAlt: '#ff9262' },
  { id: 'ochre', label: 'Минеральная охра', group: 'organic', swatch: '#9c8b4e', swatchAlt: '#f2dc98' },
  { id: 'cephalopod', label: 'Каракатица', group: 'organic', swatch: '#6b9a95', swatchAlt: '#d4f2d8' },
  { id: 'glaucous', label: 'Призрачный лёд', group: 'organic', swatch: '#84a2b8', swatchAlt: '#e0f2ff' },
  { id: 'amber', label: 'Янтарный хищник', group: 'organic', swatch: '#d98f2b', swatchAlt: '#ffe08a' },
  { id: 'crimson', label: 'Бархатный рубин', group: 'organic', swatch: '#b83242', swatchAlt: '#ff9d8c' },
  { id: 'violet', label: 'Абиссаль · фиолет', group: 'organic', swatch: '#8264a8', swatchAlt: '#e2d0ff' },
  { id: 'emerald', label: 'Серный малахит', group: 'organic', swatch: '#529c72', swatchAlt: '#d4f8b4' },
  { id: 'albino', label: 'Альбинос · жемчуг', group: 'organic', swatch: '#d9c0c2', swatchAlt: '#ffdce0' },
];

export const ORGANISM_LIST: { id: string; label: string; swatch: string }[] = [
  { id: 'abyssal', label: 'Абиссаль', swatch: '#878b91' },
  { id: 'chitin', label: 'Хитин', swatch: '#7d6b56' },
  { id: 'opal', label: 'Опал · хрящ', swatch: '#b8b2bc' },
  { id: 'lichen', label: 'Лишайник', swatch: '#737d64' },
  { id: 'obsidian', label: 'Обсидиан', swatch: '#4a4e54' },
  { id: 'sanguine', label: 'Препарат', swatch: '#9c7874' },
];

export const LASH_COLOR_LIST: { id: string; label: string; swatch: string }[] = [
  { id: 'obsidian', label: 'Обсидиан', swatch: '#14151c' },
  { id: 'espresso', label: 'Кофе', swatch: '#2b1b16' },
  { id: 'ash', label: 'Пепел', swatch: '#3d404a' },
  { id: 'indigo', label: 'Индиго', swatch: '#1c2040' },
  { id: 'auburn', label: 'Каштан', swatch: '#4a221c' },
  { id: 'frost', label: 'Серебро', swatch: '#bfc8d8' },
];

export const BEHAVIOR_MODES: { id: BehaviorModeId; label: string; desc: string }[] = [
  { id: 'follow', label: 'Курсор', desc: 'Следит за курсором, при паузе живёт сам' },
  { id: 'auto', label: 'Автономно', desc: 'Естественные самостоятельные саккады' },
  { id: 'stare', label: 'В глаза', desc: 'Удерживает пристальный прямой взгляд' },
  { id: 'reading', label: 'Чтение', desc: 'Движется по невидимым строкам' },
  { id: 'scan', label: 'Скан', desc: 'Методично осматривает горизонт' },
  { id: 'manual', label: 'Ручной', desc: 'Фиксирует заданную точку взгляда' },
];

export const PUPIL_SHAPES: { id: PupilShapeMode; label: string }[] = [
  { id: 'auto', label: 'Авто' },
  { id: 'round', label: 'Круг' },
  { id: 'slit', label: 'Щель' },
  { id: 'w-bar', label: 'W-бар' },
  { id: 'diamond', label: 'Ромб' },
  { id: 'heart', label: 'Сердце ♥' },
];

export const CUSTOM_GLYPH_PRESETS: { label: string; glyphs: string }[] = [
  { label: 'Символы', glyphs: '@ # $ % & * + = - / \\ | ~ ^ < >' },
  { label: 'Точки', glyphs: '.,:;!~-=+*#%@' },
  { label: 'Блоки', glyphs: '·░▒▓█' },
  { label: 'Геометрия', glyphs: '·:-=+◇◈◆△▽○●' },
  { label: 'Сердца', glyphs: '·.:-+*♡♥' },
  { label: 'ACGT', glyphs: '.:acgtACGT#*@' },
  { label: 'HEX', glyphs: '.:0123456789ABCDEF' },
  { label: 'Бинарный', glyphs: '·01' },
];

export const BUILTIN_PRESETS: EyePreset[] = [
  {
    id: 'masc-steel',
    name: 'Северная сталь',
    subtitle: 'Masculine v2 · сталь · фарфор',
    anatomy: 'masculine',
    builtIn: true,
    swatch: ['#6ca6d4', '#e6c5b8'],
    patch: { anatomy: 'masculine', iris: 'steel', skin: 'porcelain', emotion: 'neutral', colorMode: 'truecolor', skinHue: 0, skinBrightness: 1, skinSaturation: 1, skinTemp: 0 },
  },
  {
    id: 'masc-obsidian-amber',
    name: 'Оникс и янтарь',
    subtitle: 'Masculine v2 · стилизованный чёрный',
    anatomy: 'masculine',
    builtIn: true,
    swatch: ['#c47b2a', '#121319'],
    patch: { anatomy: 'masculine', iris: 'shadow-amber', skin: 'stylized-black', emotion: 'hunt', colorMode: 'truecolor', skinHue: 0, skinBrightness: 1, skinSaturation: 1, skinTemp: 0 },
  },
  {
    id: 'masc-rage-slit',
    name: 'Гнев охотника',
    subtitle: 'Masculine v2 · вертикальная щель',
    anatomy: 'masculine',
    builtIn: true,
    swatch: ['#a82834', '#d2c5c0'],
    patch: { anatomy: 'masculine', iris: 'crimson-ember', skin: 'cool-alabaster', emotion: 'rage', intensity: 1.0, rageSlitEnabled: true, colorMode: 'truecolor' },
  },
  {
    id: 'fem-cerulean',
    name: 'Лазурная ария',
    subtitle: 'Feminine v3 · сапфир · роза',
    anatomy: 'feminine',
    builtIn: true,
    swatch: ['#4688e6', '#ecc8c0'],
    patch: { anatomy: 'feminine', iris: 'cerulean-aria', skin: 'ivory-rose', emotion: 'neutral', colorMode: 'truecolor', skinHue: 0, skinBrightness: 1, skinSaturation: 1, skinTemp: 0 },
  },
  {
    id: 'fem-heart',
    name: 'Сильная влюблённость',
    subtitle: 'Feminine v3 · зрачок-сердечко ♥',
    anatomy: 'feminine',
    builtIn: true,
    swatch: ['#ff4f9a', '#8a5fd6'],
    patch: { anatomy: 'feminine', iris: 'wisteria-dusk', skin: 'porcelain-white', emotion: 'strongly-in-love', intensity: 1.0, heartEnabled: true, heartColor: '#ff4f9a', colorMode: 'truecolor' },
  },
  {
    id: 'fem-ebony-gold',
    name: 'Обсидиан и топаз',
    subtitle: 'Feminine v3 · глубокий чёрный',
    anatomy: 'feminine',
    builtIn: true,
    swatch: ['#dfa036', '#231d23'],
    patch: { anatomy: 'feminine', iris: 'honey-topaz', skin: 'deep-obsidian', emotion: 'neutral', colorMode: 'truecolor', skinHue: 0, skinBrightness: 1, skinSaturation: 1, skinTemp: 0 },
  },
  {
    id: 'entity-abyssal',
    name: 'Образец 1977',
    subtitle: 'Entity · абиссаль · охра',
    anatomy: 'entity',
    builtIn: true,
    swatch: ['#9c8b4e', '#878b91'],
    patch: { anatomy: 'entity', iris: 'ochre', organism: 'abyssal', emotion: 'neutral', colorMode: 'truecolor', showFilaments: true, showSpores: true },
  },
  {
    id: 'entity-biolum',
    name: 'Биолюминесцент',
    subtitle: 'Entity · индиго · циан',
    anatomy: 'entity',
    builtIn: true,
    swatch: ['#5fffe0', '#2b1e66'],
    patch: { anatomy: 'entity', iris: 'cephalopod', organism: 'abyssal', colorMode: 'biolum', emotion: 'neutral', showFilaments: true, showSpores: true },
  },
];
