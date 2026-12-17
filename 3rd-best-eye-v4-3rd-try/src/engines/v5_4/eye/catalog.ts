import type {
  AnatomyId,
  BackdropId,
  BehaviorModeId,
  CellFillMode,
  ColorModeId,
  EmotionId,
  IrisId,
  LashColorId,
  OrganismId,
  PupilShapeMode,
  RenderModeId,
  SkinId,
} from './types';

export interface AnatomyMeta {
  id: AnatomyId;
  label: string;
  en: string;
  source: string;
  desc: string;
  traits: string[];
  defaultIris: IrisId;
  defaultOrganism: OrganismId;
  defaultSkin: SkinId;
}

export const ANATOMIES: Record<AnatomyId, AnatomyMeta> = {
  entity: {
    id: 'entity',
    label: 'Entity',
    en: 'Unknown Organism',
    source: 'Gemini 4',
    desc: 'Самостоятельная нечеловеческая сущность: скульптурная мышечная мантия, радиальные складки, био-нити, трансформируемый зрачок и тапетум.',
    traits: ['Органическая мантия', 'Морфинг зрачка', 'Био-нити и реснички'],
    defaultIris: 'ochre',
    defaultOrganism: 'abyssal',
    defaultSkin: 'porcelain',
  },
  masculine: {
    id: 'masculine',
    label: 'Masculine',
    en: 'Hunter Eye',
    source: 'v2 model',
    desc: 'Оригинальная мужская анатомия из second-best-eye/: вытянутый миндалевидный контур на кубических Безье, уверенная прямая бровь, нависающее веко и пронзительный взгляд.',
    traits: ['Безье-риг v2', 'Скульптурная бровь', 'Кристальная радужка'],
    defaultIris: 'steel',
    defaultOrganism: 'abyssal',
    defaultSkin: 'porcelain',
  },
  feminine: {
    id: 'feminine',
    label: 'Feminine',
    en: 'Anime-Inspired',
    source: 'v3 model',
    desc: 'Оригинальная женская анатомия из 3d-best-eye/: плавная открытая арка века, воздушная двойная складка, многослойная сияющая радужка и пучковые ресницы со стрелкой.',
    traits: ['Арка века v3', 'Сияющая радужка', 'Пучковые ресницы'],
    defaultIris: 'cerulean-aria',
    defaultOrganism: 'opal',
    defaultSkin: 'ivory-rose',
  },
};

export const ANATOMY_LIST = [ANATOMIES.entity, ANATOMIES.masculine, ANATOMIES.feminine];

export interface EmotionMeta {
  id: EmotionId;
  label: string;
  en: string;
  cue: string;
  accent: string;
  badge?: string;
}

export const EMOTIONS: Record<EmotionId, EmotionMeta> = {
  neutral: { id: 'neutral', label: 'Нейтрально', en: 'neutral', cue: 'Спокойное присутствие · естественный ритм', accent: '#b7aa94' },
  shock: { id: 'shock', label: 'Шок', en: 'shock', cue: 'Резкое раскрытие · замирание · белёсый всплеск', accent: '#e6eef5' },
  love: { id: 'love', label: 'Нежность', en: 'affection', cue: 'Сильное расширение зрачка · чистая склера · тёплые блики', accent: '#f0b89e' },
  'strongly-in-love': {
    id: 'strongly-in-love',
    label: 'Влюблённость',
    en: 'strongly in love',
    cue: 'Пульсирующий сердцевидный зрачок · сияние · мягкий румянец',
    accent: '#ff6ba3',
    badge: '♥',
  },
  rage: { id: 'rage', label: 'Ярость', en: 'rage', cue: 'Узкая кошачья щель · капилляры · багровый прилив и дрожь', accent: '#d95342' },
  fear: { id: 'fear', label: 'Страх', en: 'fear', cue: 'Расширенный ровный зрачок · метание взгляда · дрожь', accent: '#8cb3c9' },
  focus: { id: 'focus', label: 'Фокус', en: 'focus', cue: 'Собранный зрачок · стальная неподвижность', accent: '#d4c392' },
  disgust: { id: 'disgust', label: 'Отвращение', en: 'disgust', cue: 'Асимметричный прищур · отвод взгляда', accent: '#98ad63' },
  sadness: { id: 'sadness', label: 'Грусть', en: 'sadness', cue: 'Накопление и падение слезы · опущенный взгляд', accent: '#7698c4' },
  sleepy: { id: 'sleepy', label: 'Сонливость', en: 'sleepy', cue: 'Тяжёлое веко · медленное моргание', accent: '#9e96b8' },
  hunt: { id: 'hunt', label: 'Охота', en: 'hunt', cue: 'Хищная фиксация · сужение зрачка · без моргания', accent: '#d9b54a' },
  dream: { id: 'dream', label: 'Сон · REM', en: 'dream', cue: 'Сомкнутые веки · движения сновидений под кожей', accent: '#7d82a3' },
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
  ascii: { id: 'ascii', label: 'Classic ASCII', en: 'classic ASCII', engine: 'ascii', desc: 'Структурные контуры и радиальные волокна', sample: '.:-=+*#%@/|\\()' },
  dense: { id: 'dense', label: 'Dense ASCII', en: 'dense ASCII', engine: 'ascii', desc: 'Плотная 68-ступенчатая шкала светотени', sample: ".'`:;il!~+*#%MW@$" },
  punctuation: { id: 'punctuation', label: 'Punctuation', en: 'punctuation only', engine: 'ascii', desc: 'Только знаки препинания и символы', sample: ".'`\",:;!~-_/|+*%@" },
  extended: { id: 'extended', label: 'Extended Symbols', en: 'extended unicode', engine: 'ascii', desc: 'Волны, грани, сердечки ♥ и Unicode-глифы', sample: '·.:~≈─│◇◈◆♥✦░▒▓' },
  alphanumeric: { id: 'alphanumeric', label: 'Alphanumeric', en: 'alphanumeric', engine: 'ascii', desc: 'Оптическая шкала из букв и цифр', sample: 'i1lrcvxuo0248MWB' },
  etching: { id: 'etching', label: 'Etching / Hatching', en: 'copper etching', engine: 'ascii', desc: 'Направленная и перекрёстная штриховка', sample: ".,':;-_/\\|=+xX#%" },
  custom: { id: 'custom', label: 'Custom Glyphs', en: 'custom glyphs', engine: 'ascii', badge: 'СВОЙ', desc: 'Свой набор символов с автосортировкой', sample: '@#$%&*+=-/\\|~^<>' },
  'fullcolor-ascii': { id: 'fullcolor-ascii', label: 'Full Color ASCII', en: 'full color ASCII', engine: 'ascii', badge: 'RGB', desc: 'Двухслойный ANSI: цветной фон + глифы', sample: '.:;~=+*o#%@ + BG' },
  pixel: { id: 'pixel', label: 'Pixel RGB', en: 'TrueColor RGB', engine: 'pixel', badge: '▀▄', desc: 'Полноцветный движок Half-block ▀/▄ и HD', sample: '▀ ▄ █ TrueColor' },
};

export const RENDER_MODE_LIST: RenderModeMeta[] = Object.values(RENDER_MODES);

export interface ColorModeMeta {
  id: ColorModeId;
  label: string;
  desc: string;
  voidHex: string;
  stops: string[];
}

export const COLOR_MODES: Record<ColorModeId, ColorModeMeta> = {
  truecolor: { id: 'truecolor', label: 'TrueColor 24-bit', desc: 'Полная палитра RGB', voidHex: '#06070a', stops: ['#12151b', '#6d707a', '#5f87a6', '#d8b87c', '#f4ede0'] },
  ansi256: { id: 'ansi256', label: 'ANSI 256', desc: 'Куб 6×6×6 + 24 серых с дизерингом', voidHex: '#000000', stops: ['#080808', '#5f5f5f', '#87875f', '#d7875f', '#eeeeee'] },
  ansi16: { id: 'ansi16', label: 'ANSI 16', desc: '16-цветный терминал с сеткой Байера', voidHex: '#000000', stops: ['#000000', '#555555', '#aa5500', '#ffff55', '#ffffff'] },
  mono: { id: 'mono', label: 'Монохром', desc: 'Серебряный фосфор', voidHex: '#050506', stops: ['#0b0c0e', '#3c4045', '#878b90', '#cfd2d4', '#f7f7f5'] },
  amber: { id: 'amber', label: 'Янтарь P3', desc: 'Тёплый CRT люминофор', voidHex: '#080503', stops: ['#1a0e04', '#6b3b0e', '#c97818', '#ffb642', '#fff0be'] },
  'cold-organic': { id: 'cold-organic', label: 'Холодная органика', desc: 'Глубоководный сланец', voidHex: '#05080b', stops: ['#0c151d', '#2b4a59', '#618f96', '#b8d8d6', '#eef9f8'] },
  biolum: { id: 'biolum', label: 'Биолюминесценция', desc: 'Ночной индиго и циан', voidHex: '#04050c', stops: ['#0c0e29', '#2b1e66', '#1687a7', '#5fffe0', '#e6fff9'] },
  thermal: { id: 'thermal', label: 'Термограмма', desc: 'Инфракрасное тепло', voidHex: '#04020a', stops: ['#140836', '#69126e', '#cc2b52', '#ff9a2e', '#fff7cc'] },
  sanguine: { id: 'sanguine', label: 'Сангвина', desc: 'Анатомическая гравюра', voidHex: '#090506', stops: ['#1c0b0e', '#5c1a22', '#a83c38', '#d99a7e', '#f5e4d4'] },
  mycelium: { id: 'mycelium', label: 'Мицелий', desc: 'Мох, кость и лишайник', voidHex: '#060805', stops: ['#12180e', '#3c4d2d', '#829448', '#d6d47a', '#f7f5d2'] },
};

export const COLOR_MODE_LIST: ColorModeMeta[] = Object.values(COLOR_MODES);

export interface IrisMeta {
  id: IrisId;
  label: string;
  group: 'feminine' | 'masculine' | 'organic';
  swatch: string;
  swatchAlt: string;
}

export const IRIS_LIST: IrisMeta[] = [
  // Feminine / Jewel
  { id: 'cerulean-aria', label: 'Лазурная ария', group: 'feminine', swatch: '#4688e6', swatchAlt: '#8cf0ff' },
  { id: 'sapphire', label: 'Сапфир', group: 'feminine', swatch: '#3a7bd5', swatchAlt: '#9ef3ff' },
  { id: 'wisteria-dusk', label: 'Глициния', group: 'feminine', swatch: '#8a5fd6', swatchAlt: '#f7b2e6' },
  { id: 'amethyst-rose', label: 'Розовый аметист', group: 'feminine', swatch: '#9b5de5', swatchAlt: '#ffc6e8' },
  { id: 'verdant-mist', label: 'Изумрудная дымка', group: 'feminine', swatch: '#38a682', swatchAlt: '#c0ffb2' },
  { id: 'celestial-jade', label: 'Небесный нефрит', group: 'feminine', swatch: '#2c9c82', swatchAlt: '#b8ffd6' },
  { id: 'sakura-amber', label: 'Сакура и янтарь', group: 'feminine', swatch: '#c95276', swatchAlt: '#ffc68a' },
  { id: 'honey', label: 'Тёплый мёд', group: 'feminine', swatch: '#cc8236', swatchAlt: '#ffe9a8' },
  // Masculine / Hunter
  { id: 'steel', label: 'Ледяная сталь', group: 'masculine', swatch: '#6ca6d4', swatchAlt: '#d4eefc' },
  { id: 'steel-ice', label: 'Стальной лёд', group: 'masculine', swatch: '#5f87a6', swatchAlt: '#d2ecff' },
  { id: 'shadow-amber', label: 'Теневой янтарь', group: 'masculine', swatch: '#c47b2a', swatchAlt: '#f7cf78' },
  { id: 'obsidian-jade', label: 'Обсидиановый нефрит', group: 'masculine', swatch: '#357f6e', swatchAlt: '#98dec6' },
  { id: 'crimson-ember', label: 'Багровый уголь', group: 'masculine', swatch: '#a82834', swatchAlt: '#ff8e66' },
  { id: 'obsidian-silver', label: 'Дымчатое серебро', group: 'masculine', swatch: '#6b707c', swatchAlt: '#e4e8f2' },
  // Organic / Entity
  { id: 'ochre', label: 'Минеральная охра', group: 'organic', swatch: '#9c8b4e', swatchAlt: '#f2dc98' },
  { id: 'cephalopod', label: 'Каракатица', group: 'organic', swatch: '#6b9a95', swatchAlt: '#d4f2d8' },
  { id: 'glaucous', label: 'Призрачный лёд', group: 'organic', swatch: '#84a2b8', swatchAlt: '#e0f2ff' },
  { id: 'amber', label: 'Янтарный хищник', group: 'organic', swatch: '#d98f2b', swatchAlt: '#ffe08a' },
  { id: 'crimson', label: 'Бархатный рубин', group: 'organic', swatch: '#b83242', swatchAlt: '#ff9d8c' },
  { id: 'violet', label: 'Абиссальный фиолет', group: 'organic', swatch: '#8264a8', swatchAlt: '#e2d0ff' },
  { id: 'emerald', label: 'Серный малахит', group: 'organic', swatch: '#529c72', swatchAlt: '#d4f8b4' },
  { id: 'albino', label: 'Жемчуг · альбинос', group: 'organic', swatch: '#d9c0c2', swatchAlt: '#fff4f2' },
];

export const IRISES: Record<IrisId, IrisMeta> = Object.fromEntries(IRIS_LIST.map((i) => [i.id, i])) as Record<IrisId, IrisMeta>;

export interface OrganismMeta {
  id: OrganismId;
  label: string;
  swatch: string;
}

export const ORGANISM_LIST: OrganismMeta[] = [
  { id: 'abyssal', label: 'Абиссаль', swatch: '#878b91' },
  { id: 'chitin', label: 'Хитин', swatch: '#7d6b56' },
  { id: 'opal', label: 'Опал · хрящ', swatch: '#b8b2bc' },
  { id: 'lichen', label: 'Лишайник', swatch: '#737d64' },
  { id: 'obsidian', label: 'Обсидиан', swatch: '#4a4e54' },
  { id: 'sanguine', label: 'Препарат', swatch: '#9c7874' },
];

export const ORGANISMS: Record<OrganismId, OrganismMeta> = Object.fromEntries(ORGANISM_LIST.map((o) => [o.id, o])) as Record<OrganismId, OrganismMeta>;

export interface SkinMeta {
  id: SkinId;
  label: string;
  short: string;
  swatch: string;
}

export const SKIN_LIST: SkinMeta[] = [
  { id: 'porcelain-white', label: 'Фарфорово-белый', short: 'Белый', swatch: '#f4ecea' },
  { id: 'porcelain', label: 'Фарфор', short: 'Фарфор', swatch: '#ecd4c8' },
  { id: 'ivory-rose', label: 'Слоновая кость · роза', short: 'Роза', swatch: '#ecc8c0' },
  { id: 'ivory', label: 'Очень светлый · кость', short: 'Кость', swatch: '#dfc0ac' },
  { id: 'cool-alabaster', label: 'Холодный алебастр', short: 'Алебастр', swatch: '#d6cbc6' },
  { id: 'warm-peach', label: 'Светлый персик', short: 'Персик', swatch: '#e0b89e' },
  { id: 'warm-sand', label: 'Средний · песок', short: 'Песок', swatch: '#cfa482' },
  { id: 'olive', label: 'Оливковый', short: 'Оливка', swatch: '#b89474' },
  { id: 'bronze', label: 'Тёмный · бронза', short: 'Бронза', swatch: '#926448' },
  { id: 'espresso', label: 'Очень тёмный · эспрессо', short: 'Эспрессо', swatch: '#543628' },
  { id: 'deep-obsidian', label: 'Глубокий почти чёрный', short: 'Обсидиан', swatch: '#241b1f' },
  { id: 'stylized-noir', label: 'Стилизованный чёрный', short: 'Нуар', swatch: '#14161e' },
  { id: 'moonlight', label: 'Лунный алебастр', short: 'Луна', swatch: '#c8cddc' },
];

export const SKINS: Record<SkinId, SkinMeta> = Object.fromEntries(SKIN_LIST.map((s) => [s.id, s])) as Record<SkinId, SkinMeta>;

export const LASH_COLOR_LIST: { id: LashColorId; label: string; swatch: string }[] = [
  { id: 'obsidian', label: 'Обсидиан', swatch: '#14151c' },
  { id: 'espresso', label: 'Кофе', swatch: '#2b1b16' },
  { id: 'ash', label: 'Пепел', swatch: '#3d404a' },
  { id: 'indigo', label: 'Индиго', swatch: '#1c2040' },
  { id: 'auburn', label: 'Каштан', swatch: '#4a221c' },
  { id: 'frost', label: 'Серебро', swatch: '#bfc8d8' },
];

export const BACKDROP_LIST: { id: BackdropId; label: string; swatch: string; hex: string | null }[] = [
  { id: 'auto', label: 'Авто', swatch: '#060709', hex: null },
  { id: 'obsidian', label: 'Тьма', swatch: '#030304', hex: '#030304' },
  { id: 'carbon', label: 'Графит', swatch: '#111319', hex: '#111319' },
  { id: 'midnight', label: 'Индиго', swatch: '#080d18', hex: '#080d18' },
  { id: 'espresso', label: 'Уголь', swatch: '#130f0d', hex: '#130f0d' },
  { id: 'slate', label: 'Сланец', swatch: '#181e26', hex: '#181e26' },
  { id: 'studio-halo', label: 'Ореол', swatch: 'radial-gradient(circle,#343c50,#080a0e)', hex: '#080a0e' },
  { id: 'custom', label: 'Свой', swatch: 'conic-gradient(#d8b87c,#6ca6d4,#c89be8,#d8b87c)', hex: null },
];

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

export const PUPIL_SHAPES: { value: PupilShapeMode; label: string }[] = [
  { value: 'auto', label: 'Авто' },
  { value: 'round', label: 'Круг' },
  { value: 'ovoid', label: 'Овал' },
  { value: 'slit', label: 'Щель' },
  { value: 'w-bar', label: 'W-волна' },
  { value: 'diamond', label: 'Ромб' },
  { value: 'heart', label: 'Сердце ♥' },
];

export const CUSTOM_GLYPH_PRESETS: { label: string; glyphs: string }[] = [
  { label: 'Символы', glyphs: '@ # $ % & * + = - / \\ | ~ ^ < >' },
  { label: 'Точки', glyphs: '.,:;!~-=+*#%@' },
  { label: 'Блоки', glyphs: '·░▒▓█' },
  { label: 'Геометрия', glyphs: '·:-=+◇◈◆△▽○●' },
  { label: 'Геном', glyphs: '.:acgtACGT#*@' },
  { label: 'HEX', glyphs: '.:0123456789ABCDEF' },
  { label: 'Бинарный', glyphs: '·01' },
];

export const HEART_COLOR_SWATCHES = [
  { label: 'Роза', hex: '#ff5692' },
  { label: 'Алый', hex: '#ff2e55' },
  { label: 'Сакура', hex: '#ff9ec4' },
  { label: 'Золото', hex: '#ffc966' },
  { label: 'Аметист', hex: '#c86bff' },
  { label: 'Обсидиан', hex: '#1c0a18' },
];

export interface BuiltinPresetMeta {
  id: string;
  name: string;
  subtitle: string;
  anatomy: AnatomyId;
  swatch: [string, string];
}

export const BUILTIN_PRESETS: BuiltinPresetMeta[] = [
  { id: 'entity-abyssal', name: 'Образец 1977', subtitle: 'Абиссаль · охра', anatomy: 'entity', swatch: ['#878b91', '#9c8b4e'] },
  { id: 'entity-cephalopod', name: 'Каракатица', subtitle: 'W-зрачок · бирюза', anatomy: 'entity', swatch: ['#2b4a59', '#6b9a95'] },
  { id: 'entity-biolum', name: 'Биолюминесцент', subtitle: 'Индиго · циан', anatomy: 'entity', swatch: ['#2b1e66', '#5fffe0'] },
  { id: 'entity-specimen', name: 'Опаловый реликт', subtitle: 'Опал · рубин', anatomy: 'entity', swatch: ['#b8b2bc', '#b83242'] },

  { id: 'masc-steel', name: 'Северная сталь', subtitle: 'v2 эталон · фарфор', anatomy: 'masculine', swatch: ['#ecd4c8', '#6ca6d4'] },
  { id: 'masc-amber', name: 'Янтарный волк', subtitle: 'Песок · янтарь', anatomy: 'masculine', swatch: ['#cfa482', '#d98f2b'] },
  { id: 'masc-frost', name: 'Белый лёд', subtitle: 'Белый фарфор · сапфир', anatomy: 'masculine', swatch: ['#f4ecea', '#3a7bd5'] },
  { id: 'masc-noir', name: 'Ночной нуар', subtitle: 'Чёрная кожа · уголь', anatomy: 'masculine', swatch: ['#14161e', '#a82834'] },

  { id: 'fem-cerulean', name: 'Лазурная ария', subtitle: 'v3 эталон · роза', anatomy: 'feminine', swatch: ['#ecc8c0', '#4688e6'] },
  { id: 'fem-wisteria', name: 'Глициния', subtitle: 'Белый фарфор · фиолет', anatomy: 'feminine', swatch: ['#f4ecea', '#8a5fd6'] },
  { id: 'fem-verdant', name: 'Изумрудная дымка', subtitle: 'Кость · изумруд', anatomy: 'feminine', swatch: ['#dfc0ac', '#38a682'] },
  { id: 'fem-sakura', name: 'Сакура и янтарь', subtitle: 'Фарфор · розовое золото', anatomy: 'feminine', swatch: ['#ecd4c8', '#c95276'] },
  { id: 'fem-obsidian-gold', name: 'Обсидиан и золото', subtitle: 'Почти чёрная · мёд', anatomy: 'feminine', swatch: ['#241b1f', '#cc8236'] },
];

export const CLI_COMPLETIONS = [
  'anatomy entity', 'anatomy masculine', 'anatomy feminine',
  'emotion neutral', 'emotion shock', 'emotion love', 'emotion strongly-in-love',
  'emotion rage', 'emotion fear', 'emotion focus', 'emotion disgust',
  'emotion sadness', 'emotion sleepy', 'emotion hunt', 'emotion dream',
  'intensity 100', 'intensity 60', 'tear', 'blink', 'blink slow', 'double blink',
  'boo', 'poke', 'sleep', 'wake',
  'render ascii', 'render dense', 'render punctuation', 'render extended',
  'render alphanumeric', 'render etching', 'render custom', 'render fullcolor-ascii', 'render pixel',
  'pixel halfblock', 'pixel hd',
  'fill void', 'fill veil', 'fill solid',
  'color truecolor', 'color ansi256', 'color ansi16', 'color mono', 'color amber',
  'color cold-organic', 'color biolum', 'color thermal', 'color sanguine', 'color mycelium',
  'skin porcelain-white', 'skin porcelain', 'skin ivory-rose', 'skin warm-sand',
  'skin bronze', 'skin espresso', 'skin deep-obsidian', 'skin stylized-noir',
  'iris cerulean-aria', 'iris steel', 'iris ochre', 'iris wisteria-dusk', 'iris crimson-ember',
  'pupil auto', 'pupil round', 'pupil slit', 'pupil w-bar', 'pupil diamond', 'pupil heart',
  'behavior follow', 'behavior auto', 'behavior stare', 'behavior reading', 'behavior scan', 'behavior manual',
  'look 0 0', 'look -0.4 0', 'look 0.4 0',
  'preset fem-cerulean', 'preset masc-steel', 'preset masc-noir', 'preset entity-abyssal',
  'status', 'snapshot', 'ansi', 'ansi256', 'text', 'copy', 'api', 'reset', 'help', 'clear',
];

export function resolveBackdropHex(colorMode: ColorModeId, backdrop: BackdropId, customBg: string): string {
  if (backdrop === 'custom') return customBg || '#08090e';
  const found = BACKDROP_LIST.find((b) => b.id === backdrop);
  if (found?.hex) return found.hex;
  return COLOR_MODES[colorMode].voidHex;
}
