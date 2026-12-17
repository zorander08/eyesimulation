export type LiveEngineId = 'v4_4' | 'v1_4' | 'v2_4' | 'v5_4' | 'v180' | 'v1_3';
export type AllProjectId =
  | LiveEngineId
  | 'v3_4'
  | 'legacy_3d'
  | 'legacy_best'
  | 'legacy_second'
  | 'root';

export const REPO_META = {
  url: 'https://github.com/zorander08/eyesimulation',
  headCommit: 'e33ceef',
  headFull: 'e33ceef076048f19a39c77a9f2bc7484864e5241',
  baseLegacyCommit: 'cfa1788',
  branches: ['main (единственная ветка)'],
  tagsCount: 0,
  submodulesCount: 0,
  uniqueProjectsTotal: 11,
  rustAttempts: 7,
  legacyOriginals: 4,
  duplicateLegacyDirs: 17, // 3 full*3 (9) + 1st-v4 4 src + 2nd-v4 4 src + root-src in 3d/4th/5th = let's detail accurately below
  env: {
    cpu: 'Intel(R) Xeon(R) Processor @ 2.60 GHz (2 vCPU, x86_64)',
    ram: '1.9 GiB RAM (0 swap)',
    node: 'Node.js v20.20.2 (V8)',
    toolchainNote: 'rustc / wasm-pack / Chromium не предустановлены в веб-песочнице; все 7 предсобранных .wasm-бинарников из репозитория запущены и замерены напрямую.',
    githubNote: 'Токен авторизации GitHub отсутствует в песочнице; исходный репозиторий склонирован read-only через git clone --mirror.',
  },
};

export interface GitCommitInfo {
  hash: string;
  message: string;
  role: string;
}

export const GIT_COMMITS: GitCommitInfo[] = [
  { hash: 'e33ceef', message: 'Переименовать 2nd-best-eye-v3-1st-try в 180-frames-best-eye (версия на 180 кадров)', role: 'HEAD · main' },
  { hash: '68ba755', message: 'Заменить варианты глаза на 7 попыток Rust/WASM-объединения', role: 'Добавлены все 7 Rust/WASM-папок' },
  { hash: 'cfa1788', message: 'Добавить проект 3d-best-eye (3D Best Eye) и обновить README/задание', role: 'Точная база для legacy/* (0 байт отличий)' },
  { hash: 'fa6b423', message: 'Добавить best-eye и second-best-eye, README и CLOUD_AGENT_TASK.md', role: 'Ранний план объединения' },
  { hash: '0f858b4', message: 'Merge eyesimulation-2nd-best-eye как подпроект (bf4c0e8)', role: 'Источник second-best-eye' },
  { hash: '2ed6090', message: 'Merge eyesimulation-best-eye как подпроект (eefbb64)', role: 'Источник best-eye' },
  { hash: '93f7f20', message: 'Initial commit: Interactive Terminal Eye', role: 'Корневой проект + src/assets/eye.py' },
  { hash: '4ea560e', message: 'Initial commit', role: 'Инициализация репозитория' },
];

export interface CriteriaScores {
  visual: number;       // 30%
  performance: number;  // 20%
  anatomyRender: number;// 15%
  animation: number;    // 15%
  features: number;     // 10%
  uiux: number;         // 5%
  architecture: number; // 5%
}

export const DEFAULT_WEIGHTS: CriteriaScores = {
  visual: 30,
  performance: 20,
  anatomyRender: 15,
  animation: 15,
  features: 10,
  uiux: 5,
  architecture: 5,
};

export const CRITERIA_LABELS: Record<keyof CriteriaScores, { ru: string; short: string }> = {
  visual: { ru: 'Визуальное качество и привлекательность', short: 'Визуал' },
  performance: { ru: 'Производительность и оптимизация', short: 'Скорость' },
  anatomyRender: { ru: 'Качество анатомии и рендеринга', short: 'Анатомия' },
  animation: { ru: 'Анимация и поведение', short: 'Анимация' },
  features: { ru: 'Полнота функциональности', short: 'Функции' },
  uiux: { ru: 'UI/UX и удобство', short: 'UI/UX' },
  architecture: { ru: 'Архитектура и поддерживаемость', short: 'Архит.' },
};

export interface BenchMetric {
  label: string;
  w: number;
  h: number;
  meanMs: number;
  p50Ms: number;
  p95Ms: number;
  fps: number;
  usPerKpx: number;
  note?: string;
}

export interface ProjectAudit {
  id: AllProjectId;
  liveId?: LiveEngineId;
  folder: string;
  shortName: string;
  kind: 'rust-wasm' | 'legacy-ts' | 'root-ts-py';
  generation: string;
  stack: string;
  buildStatus: 'ok' | 'fail';
  buildError?: string;
  tscExit?: number;
  viteExit?: number;
  rsFiles?: number;
  rsLines?: number;
  tsFiles: number;
  tsLines: number;
  wasmRawBytes?: number;
  wasmImports?: number;
  wasmExports?: number;
  wasmAbi?: string;
  cargoDeps?: string;
  distRawBytes: number | null;
  distGzipBytes: number | null;
  rustTests?: number;
  googleFonts: number;
  anatomySources: {
    masculine: string;
    feminine: string;
    entity: string;
  };
  counts: {
    emotions: number;
    hasHeart: boolean;
    irises: number;
    skins: number;
    skinHsv: boolean;
    presets: number;
    renderModes: number;
    colorModes: number;
    pupilShapes: number;
    backdrops: number;
    cliFlags: number;
    postMessage: boolean;
    gazePad: boolean;
    helpModal: boolean;
  };
  rafCap: string;
  asciiPath: string;
  initMs?: number;
  wasmMemMB?: number;
  stepUs?: number;
  benches?: {
    masc320: BenchMetric;
    masc200: BenchMetric;
    fem320: BenchMetric;
    fem200: BenchMetric;
    ent320: BenchMetric;
    ent200: BenchMetric;
    ascii140: BenchMetric;
    asciiComposite?: BenchMetric;
  };
  scores: CriteriaScores;
  strengths: string[];
  weaknesses: string[];
  verdict: string;
  accent: string;
}

export function computeWeightedScore(scores: CriteriaScores, weights: CriteriaScores): number {
  const wSum =
    weights.visual +
    weights.performance +
    weights.anatomyRender +
    weights.animation +
    weights.features +
    weights.uiux +
    weights.architecture;
  if (wSum <= 0) return 0;
  const raw =
    scores.visual * weights.visual +
    scores.performance * weights.performance +
    scores.anatomyRender * weights.anatomyRender +
    scores.animation * weights.animation +
    scores.features * weights.features +
    scores.uiux * weights.uiux +
    scores.architecture * weights.architecture;
  return (raw / wSum) * 10;
}

export const PROJECTS: ProjectAudit[] = [
  {
    id: 'v4_4',
    liveId: 'v4_4',
    folder: '4th-best-eye-v4-2nd-try/',
    shortName: '4th-v4 (2nd try)',
    kind: 'rust-wasm',
    generation: 'v4 · 2-я волна',
    stack: 'Rust (0 deps) → WASM C-ABI + React 19 + Tailwind 4 + CLI',
    buildStatus: 'ok',
    tscExit: 0,
    viteExit: 0,
    rsFiles: 14,
    rsLines: 12295,
    tsFiles: 15,
    tsLines: 5514,
    wasmRawBytes: 283786,
    wasmImports: 0,
    wasmExports: 50,
    wasmAbi: 'extern "C" zero-copy (0 imports)',
    cargoDeps: '0 внешних крейтов',
    distRawBytes: 790010,
    distGzipBytes: 255714,
    rustTests: 7,
    googleFonts: 0,
    anatomySources: {
      masculine: 'second-best-eye (v2 Bezier)',
      feminine: '3d-best-eye (v3 Anime-Real)',
      entity: 'best-eye / Gemini Carbon',
    },
    counts: {
      emotions: 12,
      hasHeart: true,
      irises: 22,
      skins: 14,
      skinHsv: true,
      presets: 12,
      renderModes: 9,
      colorModes: 10,
      pupilShapes: 6,
      backdrops: 7,
      cliFlags: 17,
      postMessage: true,
      gazePad: true,
      helpModal: true,
    },
    rafCap: 'Жёсткий кап elapsed < 14.0 мс (~71 FPS)',
    asciiPath: 'ctx.fillText() по ячейкам',
    initMs: 4.1,
    wasmMemMB: 3.69,
    stepUs: 1.271,
    benches: {
      masc320: { label: 'Masculine 320×200', w: 320, h: 200, meanMs: 14.17, p50Ms: 14.24, p95Ms: 15.92, fps: 70.6, usPerKpx: 221.5 },
      masc200: { label: 'Masculine 200×120', w: 200, h: 120, meanMs: 5.60, p50Ms: 5.63, p95Ms: 6.04, fps: 178.6, usPerKpx: 233.3 },
      fem320: { label: 'Feminine 320×200', w: 320, h: 200, meanMs: 21.89, p50Ms: 21.90, p95Ms: 23.49, fps: 45.7, usPerKpx: 342.0 },
      fem200: { label: 'Feminine 200×120', w: 200, h: 120, meanMs: 9.39, p50Ms: 9.15, p95Ms: 12.95, fps: 106.5, usPerKpx: 391.3 },
      ent320: { label: 'Entity 320×200', w: 320, h: 200, meanMs: 22.27, p50Ms: 22.54, p95Ms: 24.05, fps: 44.9, usPerKpx: 347.9 },
      ent200: { label: 'Entity 200×120', w: 200, h: 120, meanMs: 9.57, p50Ms: 9.24, p95Ms: 12.68, fps: 104.5, usPerKpx: 398.7 },
      ascii140: { label: 'Feminine ASCII 140×45', w: 140, h: 45, meanMs: 2.47, p50Ms: 2.47, p95Ms: 2.69, fps: 404.4, usPerKpx: 392.5 },
    },
    scores: { visual: 9.2, performance: 8.0, anatomyRender: 9.2, animation: 8.4, features: 8.8, uiux: 8.8, architecture: 9.0 },
    strengths: [
      'Лучший 3D-зрачок-сердце: глубокое рубиновое ядро + глянцевый розовый кант (не плоский стикер)',
      'Самый быстрый Masculine (14.17 мс @ 320×200; 5.60 мс = 178.6 FPS @ 200×120) и быстрейший старт WASM (4.1 мс)',
      'Делит #1 по скорости Feminine (v3 Anime-Real) — 21.89 мс @ 320×200',
      'Чистое разделение shader.rs (2676L) + renderer.rs (1368L) + skins.rs (355L), 0 внешних крейтов',
      'Нет бага тёмного ореола 1/a^0.92; есть изолированный preview-эмоции, HelpModal, CliDrawer, GazePad, postMessage',
    ],
    weaknesses: [
      'Жёсткий лимит elapsed < 14.0 мс (~71 FPS) в EyeCanvas.tsx блокирует 120/144/180 Гц мониторы',
      'ASCII рисуется через посимвольный ctx.fillText() вместо GlyphAtlas + putImageData',
      'Нет departing_exit_tau (унаследован сброс exit_tau) и нет e.code для русской раскладки',
      '22 радужки (из 29 уникальных по репозиторию), 6 форм зрачка (нет ovoid), нет --bench в CLI',
    ],
    verdict: 'Сильнейшая база-кандидат по балансу визуала, чистой архитектуры, скорости шейдинга и отсутствию регрессий.',
    accent: '#d8b87c',
  },
  {
    id: 'v1_4',
    liveId: 'v1_4',
    folder: '1st-best-eye-v4-2nd-try/',
    shortName: '1st-v4 (2nd try)',
    kind: 'rust-wasm',
    generation: 'v4 · 2-я волна',
    stack: 'Rust (0 deps) → WASM C-ABI + React 19 + Tailwind 4 + CLI',
    buildStatus: 'ok',
    tscExit: 0,
    viteExit: 0,
    rsFiles: 16,
    rsLines: 12911,
    tsFiles: 16,
    tsLines: 4910,
    wasmRawBytes: 323224,
    wasmImports: 0,
    wasmExports: 55,
    wasmAbi: 'extern "C" zero-copy (0 imports)',
    cargoDeps: '0 внешних крейтов',
    distRawBytes: 836474,
    distGzipBytes: 291927,
    rustTests: 8,
    googleFonts: 0,
    anatomySources: {
      masculine: 'second-best-eye (v2 + фикс стыка)',
      feminine: '3d-best-eye (v3 Anime-Real)',
      entity: 'best-eye / second-best-eye',
    },
    counts: {
      emotions: 12,
      hasHeart: true,
      irises: 22,
      skins: 14,
      skinHsv: true,
      presets: 12,
      renderModes: 9,
      colorModes: 10,
      pupilShapes: 7,
      backdrops: 7,
      cliFlags: 19,
      postMessage: true,
      gazePad: true,
      helpModal: false,
    },
    rafCap: 'Жёсткий кап elapsed < 14.5 мс + Math.min(60, fps)',
    asciiPath: 'ctx.fillText() по ячейкам',
    initMs: 20.4,
    wasmMemMB: 3.75,
    stepUs: 1.159,
    benches: {
      masc320: { label: 'Masculine 320×200 (откр.)', w: 320, h: 200, meanMs: 15.79, p50Ms: 15.73, p95Ms: 16.82, fps: 63.3, usPerKpx: 246.7 },
      masc200: { label: 'Masculine 200×120 (откр.)', w: 200, h: 120, meanMs: 5.95, p50Ms: 5.92, p95Ms: 6.21, fps: 168.2, usPerKpx: 247.9 },
      fem320: { label: 'Feminine 320×200 (откр.)', w: 320, h: 200, meanMs: 22.19, p50Ms: 22.27, p95Ms: 24.50, fps: 45.1, usPerKpx: 346.7 },
      fem200: { label: 'Feminine 200×120 (откр.)', w: 200, h: 120, meanMs: 8.47, p50Ms: 8.44, p95Ms: 9.10, fps: 118.1, usPerKpx: 352.9 },
      ent320: { label: 'Entity 320×200 (откр.)', w: 320, h: 200, meanMs: 21.15, p50Ms: 21.18, p95Ms: 22.19, fps: 47.3, usPerKpx: 330.4, note: 'При моргании было 16.63 мс — перезамерено на открытом глазе' },
      ent200: { label: 'Entity 200×120 (откр.)', w: 200, h: 120, meanMs: 8.54, p50Ms: 8.52, p95Ms: 9.12, fps: 117.0, usPerKpx: 355.8 },
      ascii140: { label: 'Feminine ASCII 140×45', w: 140, h: 45, meanMs: 2.58, p50Ms: 2.58, p95Ms: 2.79, fps: 387.7, usPerKpx: 409.4 },
    },
    scores: { visual: 9.0, performance: 7.9, anatomyRender: 9.2, animation: 7.9, features: 8.6, uiux: 8.4, architecture: 8.6 },
    strengths: [
      'Устранён 1-пиксельный синий артефакт стыка нижнего края радужки с ватерлинией у Masculine + мягкая виньетка',
      'Самый быстрый открытый Entity (21.15 мс @ 320×200) и самый быстрый step() (1.16 µs)',
      'Все 7 форм зрачка (включая ovoid и heart), чёткое сердце с тонкими искрами по ободку',
      '0 внешних крейтов, нет 1/a^0.92, богатый набор референсных PNG в docs/refs/, 19 флагов CLI (--stdin-cmd, --list)',
    ],
    weaknesses: [
      'Лимит elapsed < 14.5 мс + искусственное обрезание индикатора Math.min(60, Math.round(fps))',
      'Монолитный renderer.rs (4108 строк), более долгий init WASM (20.4 мс)',
      'Отсутствует HelpModal; есть баг c.exit_tau = meta.exit_tau (emotions.rs:727); нет --bench в CLI',
      'Нет e.code (горячие клавиши ломаются в русской раскладке); ASCII через ctx.fillText()',
    ],
    verdict: 'Главный донор для Entity-шейдера, фикса виньетки/стыка Masculine и 7-й формы зрачка ovoid.',
    accent: '#7aa7d9',
  },
  {
    id: 'v2_4',
    liveId: 'v2_4',
    folder: '2nd-best-eye-v4-2nd-try/',
    shortName: '2nd-v4 (2nd try)',
    kind: 'rust-wasm',
    generation: 'v4 · 2-я волна',
    stack: 'Rust (0 deps) → WASM C-ABI + React 19 + Tailwind 4 + CLI',
    buildStatus: 'ok',
    tscExit: 0,
    viteExit: 0,
    rsFiles: 12,
    rsLines: 11575,
    tsFiles: 17,
    tsLines: 5502,
    wasmRawBytes: 222319,
    wasmImports: 0,
    wasmExports: 32,
    wasmAbi: 'extern "C" zero-copy (0 imports)',
    cargoDeps: '0 внешних крейтов',
    distRawBytes: 709421,
    distGzipBytes: 233934,
    rustTests: 11,
    googleFonts: 0,
    anatomySources: {
      masculine: 'second-best-eye (v2 Bezier)',
      feminine: '3d-best-eye (v3 Anime-Real)',
      entity: 'best-eye / second-best-eye',
    },
    counts: {
      emotions: 12,
      hasHeart: true,
      irises: 24,
      skins: 15,
      skinHsv: true,
      presets: 12,
      renderModes: 9,
      colorModes: 10,
      pupilShapes: 6,
      backdrops: 8,
      cliFlags: 17,
      postMessage: true,
      gazePad: true,
      helpModal: true,
    },
    rafCap: 'Жёсткий кап elapsed < 14.5 мс (~69 FPS)',
    asciiPath: 'ctx.fillText() по ячейкам',
    initMs: 7.8,
    wasmMemMB: 4.19,
    benches: {
      masc320: { label: 'Masculine 320×200', w: 320, h: 200, meanMs: 21.70, p50Ms: 21.65, p95Ms: 22.97, fps: 46.1, usPerKpx: 339.1 },
      masc200: { label: 'Masculine 200×120', w: 200, h: 120, meanMs: 8.94, p50Ms: 8.46, p95Ms: 11.21, fps: 111.8, usPerKpx: 372.7 },
      fem320: { label: 'Feminine 320×200', w: 320, h: 200, meanMs: 25.04, p50Ms: 24.98, p95Ms: 26.49, fps: 39.9, usPerKpx: 391.3 },
      fem200: { label: 'Feminine 200×120', w: 200, h: 120, meanMs: 10.01, p50Ms: 10.05, p95Ms: 10.59, fps: 99.9, usPerKpx: 416.9 },
      ent320: { label: 'Entity 320×200', w: 320, h: 200, meanMs: 24.20, p50Ms: 24.42, p95Ms: 25.09, fps: 41.3, usPerKpx: 378.1 },
      ent200: { label: 'Entity 200×120', w: 200, h: 120, meanMs: 10.10, p50Ms: 9.91, p95Ms: 11.44, fps: 99.0, usPerKpx: 420.8 },
      ascii140: { label: 'Feminine ASCII 140×45', w: 140, h: 45, meanMs: 2.57, p50Ms: 2.55, p95Ms: 2.85, fps: 389.7, usPerKpx: 407.3 },
    },
    scores: { visual: 8.9, performance: 7.1, anatomyRender: 8.8, animation: 8.2, features: 9.2, uiux: 9.1, architecture: 8.8 },
    strengths: [
      'Самый богатый каталог палитр: 24 радужки, 15 оттенков кожи (+ кастомный hex кожи и ресниц), 8 фонов',
      'Самый компактный WASM среди всех v4 (222 KB raw, 709 KB / 234 KB gz single-file), 11 Rust-тестов',
      'Лучшая гибридная консоль ConsoleDrawer (журнал + история ↑↓ из v3 + fuzzy Tab-чипы из v1)',
      'Очень красивое бархатно-розовое светящееся сердце и самый полный API (150 совпадений + postMessage)',
    ],
    weaknesses: [
      'Самый медленный CPU-шейдинг среди всех 5 версий v4 (Masculine 21.70 мс — в 1.53× медленнее 4th-v4!)',
      'Сохранился баг 1.0 / a.powf(0.92) в renderer.rs:918 (тёмный ореол кожи на цветных фонах)',
      'В CLI отсутствует --stdin-json (признано в собственном README)',
      'Лимит elapsed < 14.5 мс, fillText ASCII, монолитный renderer.rs (3991L), нет e.code',
    ],
    verdict: 'Главный донор для палитр (24 радужки + 15 кож), гибридной консоли ConsoleDrawer, HelpModal и API.',
    accent: '#c98bb9',
  },
  {
    id: 'v5_4',
    liveId: 'v5_4',
    folder: '5th-best-eye-v4-2nd-try/',
    shortName: '5th-v4 (2nd try)',
    kind: 'rust-wasm',
    generation: 'v4 · 2-я волна',
    stack: 'Rust (serde + wasm-bindgen) → WASM + React 19 + Tailwind 4 + CLI',
    buildStatus: 'ok',
    tscExit: 0,
    viteExit: 0,
    rsFiles: 15,
    rsLines: 12292,
    tsFiles: 17,
    tsLines: 4660,
    wasmRawBytes: 533706,
    wasmImports: 2,
    wasmExports: 65,
    wasmAbi: 'wasm-bindgen + serde_json (--no-opt)',
    cargoDeps: 'serde, serde_json, wasm-bindgen',
    distRawBytes: 1120894,
    distGzipBytes: 389708,
    rustTests: 9,
    googleFonts: 0,
    anatomySources: {
      masculine: 'second-best-eye (v2, 99.77%)',
      feminine: '3d-best-eye (v3, 99.39%)',
      entity: 'second-best-eye (99.13%)',
    },
    counts: {
      emotions: 12,
      hasHeart: true,
      irises: 22,
      skins: 13,
      skinHsv: true,
      presets: 13,
      renderModes: 9,
      colorModes: 10,
      pupilShapes: 7,
      backdrops: 8,
      cliFlags: 18,
      postMessage: true,
      gazePad: true,
      helpModal: true,
    },
    rafCap: 'Жёсткий кап elapsed < 14.5 мс (~69 FPS)',
    asciiPath: 'ctx.fillText() по ячейкам',
    initMs: 31.1,
    wasmMemMB: 4.06,
    benches: {
      masc320: { label: 'Masculine 320×200', w: 320, h: 200, meanMs: 14.61, p50Ms: 14.62, p95Ms: 15.13, fps: 68.5, usPerKpx: 228.2 },
      masc200: { label: 'Masculine 200×120', w: 200, h: 120, meanMs: 5.87, p50Ms: 5.89, p95Ms: 6.10, fps: 170.4, usPerKpx: 244.6 },
      fem320: { label: 'Feminine 320×200', w: 320, h: 200, meanMs: 25.09, p50Ms: 24.36, p95Ms: 29.07, fps: 39.9, usPerKpx: 392.1 },
      fem200: { label: 'Feminine 200×120', w: 200, h: 120, meanMs: 9.76, p50Ms: 9.67, p95Ms: 10.88, fps: 102.4, usPerKpx: 406.8 },
      ent320: { label: 'Entity 320×200', w: 320, h: 200, meanMs: 23.19, p50Ms: 23.06, p95Ms: 23.93, fps: 43.1, usPerKpx: 362.4 },
      ent200: { label: 'Entity 200×120', w: 200, h: 120, meanMs: 9.54, p50Ms: 9.53, p95Ms: 10.20, fps: 104.8, usPerKpx: 397.6 },
      ascii140: { label: 'Feminine ASCII 140×45', w: 140, h: 45, meanMs: 2.63, p50Ms: 2.58, p95Ms: 3.08, fps: 380.7, usPerKpx: 416.9 },
    },
    scores: { visual: 9.1, performance: 6.7, anatomyRender: 9.0, animation: 7.9, features: 9.1, uiux: 8.8, architecture: 8.3 },
    strengths: [
      'Эталонная попиксельная точность: 99.77% Masculine (MAE 0.58), 99.39% Feminine (MAE 1.55), 99.13% Entity',
      'Лучший CLI для тестирования и автоматизации: --stdin-json, --benchmark, --dump-ppm',
      '13 встроенных пресетов, 7 форм зрачка (incl. ovoid), 8 фонов, чистый контроллер в Rust (controller.rs)',
      'Быстрый Masculine (14.61 мс @ 320×200), чистый розово-рубиновый зрачок-сердце',
    ],
    weaknesses: [
      'Самый тяжёлый WASM (534 KB raw, 1.12 MB / 390 KB gz HTML) — в 2.67× больше 180-frames из-за wasm-bindgen + serde_json + --no-opt',
      'Самый медленный старт WASM (31.1 мс — в 7.6× дольше 4th-v4) и медленнее всех на Feminine (25.09 мс)',
      'Сохранились баги 1.0 / a.powf(0.92) (renderer.rs:3621) и c.exit_tau = meta.exit_tau (emotions.rs:807)',
      'Лимит elapsed < 14.5 мс, fillText ASCII, нет e.code',
    ],
    verdict: 'Донор для CLI (--dump-ppm/--benchmark), пресетов (13 шт.) и эталонной точности шейдеров; от wasm-bindgen отказываемся.',
    accent: '#e08b72',
  },
  {
    id: 'v180',
    liveId: 'v180',
    folder: '180-frames-best-eye/',
    shortName: '180-frames (v3)',
    kind: 'rust-wasm',
    generation: 'v3 · 1-я волна (ex 2nd-v3)',
    stack: 'Rust (0 deps) → WASM C-ABI + GlyphAtlas + React 19 + CLI',
    buildStatus: 'ok',
    tscExit: 0,
    viteExit: 0,
    rsFiles: 12,
    rsLines: 8473,
    tsFiles: 18,
    tsLines: 6347,
    wasmRawBytes: 199586,
    wasmImports: 0,
    wasmExports: 45,
    wasmAbi: 'extern "C" zero-copy (0 imports)',
    cargoDeps: '0 внешних крейтов',
    distRawBytes: 661095,
    distGzipBytes: 220231,
    rustTests: 9,
    googleFonts: 2,
    anatomySources: {
      masculine: 'second-best-eye (v2 Bezier)',
      feminine: 'second-best-eye (v2, НЕ 3d-best!)',
      entity: 'best-eye / second-best-eye',
    },
    counts: {
      emotions: 11,
      hasHeart: false,
      irises: 15,
      skins: 7,
      skinHsv: false,
      presets: 16,
      renderModes: 9,
      colorModes: 10,
      pupilShapes: 6,
      backdrops: 8,
      cliFlags: 18,
      postMessage: true,
      gazePad: false,
      helpModal: true,
    },
    rafCap: 'Снят! dt < 0.0038 (~260 Гц · 120/144/180/240 Гц)',
    asciiPath: 'Rust GlyphAtlas → RGBA (1× putImageData!)',
    initMs: 4.8,
    wasmMemMB: 4.19,
    stepUs: 1.320,
    benches: {
      masc320: { label: 'Masculine 320×200', w: 320, h: 200, meanMs: 14.91, p50Ms: 15.06, p95Ms: 15.40, fps: 67.1, usPerKpx: 233.0 },
      masc200: { label: 'Masculine 200×120', w: 200, h: 120, meanMs: 6.40, p50Ms: 6.16, p95Ms: 8.70, fps: 156.3, usPerKpx: 266.6 },
      fem320: { label: 'Feminine 320×200 (v2)', w: 320, h: 200, meanMs: 16.64, p50Ms: 16.32, p95Ms: 18.10, fps: 60.1, usPerKpx: 260.1, note: 'Более простой v2-шейдер (без 5-прядевых пучков v3)' },
      fem200: { label: 'Feminine 200×120 (v2)', w: 200, h: 120, meanMs: 6.42, p50Ms: 6.28, p95Ms: 9.11, fps: 155.7, usPerKpx: 267.6 },
      ent320: { label: 'Entity 320×200', w: 320, h: 200, meanMs: 28.91, p50Ms: 28.23, p95Ms: 33.11, fps: 34.6, usPerKpx: 451.8 },
      ent200: { label: 'Entity 200×120', w: 200, h: 120, meanMs: 10.99, p50Ms: 11.03, p95Ms: 11.38, fps: 91.0, usPerKpx: 457.7 },
      ascii140: { label: 'Feminine ASCII 140×45 (shade)', w: 140, h: 45, meanMs: 1.93, p50Ms: 1.89, p95Ms: 2.40, fps: 518.4, usPerKpx: 306.2 },
      asciiComposite: { label: 'ASCII→RGBA композит (980×540)', w: 980, h: 540, meanMs: 1.21, p50Ms: 1.19, p95Ms: 1.34, fps: 827.7, usPerKpx: 2.3 },
    },
    scores: { visual: 7.6, performance: 9.4, anatomyRender: 7.5, animation: 9.3, features: 7.6, uiux: 8.0, architecture: 9.1 },
    strengths: [
      'ЕДИНСТВЕННАЯ версия со снятым 60 FPS-капом (dt < 0.0038 → ~260 Гц) — отсюда плавность на 180 Гц мониторе!',
      'ЕДИНСТВЕННАЯ версия с Rust GlyphAtlas → RGBA композитингом: 1.93 + 1.21 = 3.14 мс (318 FPS!) за 1× putImageData',
      'Самый маленький WASM (199.6 KB raw) и самый лёгкий dist/index.html (661 KB / 220 KB gz)',
      'Лучшая гигиена багфиксов: departing_exit_tau, is_preview, straight-alpha без 1/a^0.92, Bayer после void, e.code (17×) для RU-раскладки',
      '16 курируемых пресетов (максимум!), параболическая кошачья щель без выцветания холодных радужек, CLI --bench + --stdin-json',
    ],
    weaknesses: [
      'Собрана ДО появления 3d-best-eye: Feminine — старая упрощённая v2-модель (не аниме-реализм v3)',
      'Нет 12-й эмоции strongly-in-love и зрачка-сердца',
      'Всего 7 оттенков кожи (нет porcelain-white / deep-black / stylized-black и нет HSV-слайдеров), 15 радужек',
      'Нет GazePad и панели best-eye с иконочной рейкой; остались 2 ссылки на fonts.googleapis.com; Entity медленнее v4 (28.91 мс)',
    ],
    verdict: 'ОБЯЗАТЕЛЬНЫЙ инженерный донор: цикл rAF без капа, Rust GlyphAtlas, все 6 багфиксов, e.code и 16 пресетов.',
    accent: '#6dc99f',
  },
  {
    id: 'v3_4',
    folder: '3d-best-eye-v4-2nd-try/',
    shortName: '3d-v4 (2nd try)',
    kind: 'rust-wasm',
    generation: 'v4 · 2-я волна',
    stack: 'Rust (serde + wasm-bindgen + crossterm) → WASM + React 19',
    buildStatus: 'fail',
    buildError: 'Отсутствует src/wasm/pkg/eye_wasm — падают tsc (exit 2) и vite build (exit 1)!',
    tscExit: 2,
    viteExit: 1,
    rsFiles: 13,
    rsLines: 10781,
    tsFiles: 15,
    tsLines: 3798,
    wasmRawBytes: 516108,
    wasmImports: 3,
    wasmExports: 49,
    wasmAbi: 'wasm-bindgen + serde_json (--no-opt)',
    cargoDeps: 'serde, serde_json, wasm-bindgen, crossterm',
    distRawBytes: null,
    distGzipBytes: null,
    rustTests: 9,
    googleFonts: 0,
    anatomySources: {
      masculine: 'second-best-eye (v2 Bezier)',
      feminine: '3d-best-eye (v3 Anime-Real)',
      entity: 'best-eye / 3d-best-eye',
    },
    counts: {
      emotions: 12,
      hasHeart: true,
      irises: 22,
      skins: 15,
      skinHsv: true,
      presets: 8,
      renderModes: 9,
      colorModes: 10,
      pupilShapes: 6,
      backdrops: 7,
      cliFlags: 17,
      postMessage: true,
      gazePad: true,
      helpModal: true,
    },
    rafCap: 'Без жёсткого капа rAF (но ASCII 24 fps в Chromium)',
    asciiPath: 'ctx.fillText() по ячейкам',
    initMs: 2.9,
    wasmMemMB: 3.00,
    benches: {
      masc320: { label: 'Masculine 260×200 (clamp!)', w: 260, h: 200, meanMs: 11.10, p50Ms: 11.09, p95Ms: 11.83, fps: 90.1, usPerKpx: 213.5, note: 'Жёсткий clamp cols ≤ 260 (52 000 px вместо 64 000)' },
      masc200: { label: 'Masculine 200×120', w: 200, h: 120, meanMs: 6.33, p50Ms: 6.30, p95Ms: 6.64, fps: 157.9, usPerKpx: 263.8 },
      fem320: { label: 'Feminine 260×200 (clamp!)', w: 260, h: 200, meanMs: 17.87, p50Ms: 17.94, p95Ms: 18.71, fps: 56.0, usPerKpx: 343.6 },
      fem200: { label: 'Feminine 200×120', w: 200, h: 120, meanMs: 9.55, p50Ms: 9.60, p95Ms: 10.23, fps: 104.7, usPerKpx: 398.0 },
      ent320: { label: 'Entity 260×200 (clamp!)', w: 260, h: 200, meanMs: 16.72, p50Ms: 16.71, p95Ms: 17.43, fps: 59.8, usPerKpx: 321.6 },
      ent200: { label: 'Entity 200×120', w: 200, h: 120, meanMs: 9.59, p50Ms: 9.61, p95Ms: 10.30, fps: 104.3, usPerKpx: 399.4 },
      ascii140: { label: 'Feminine ASCII 140×45', w: 140, h: 45, meanMs: 2.72, p50Ms: 2.70, p95Ms: 2.86, fps: 367.1, usPerKpx: 431.7 },
    },
    scores: { visual: 8.5, performance: 7.4, anatomyRender: 8.6, animation: 8.6, features: 8.2, uiux: 8.7, architecture: 4.5 },
    strengths: [
      'Лучший документированный 4-шаговый симплектический интегратор пружин саккад (без раскачки в Rage/Hunt)',
      'Отличная удельная скорость (213.5 µs/kpx Masculine, 321.6 µs/kpx Entity) и минимум памяти (3.00 MB)',
      'Единственный CLI с поддержкой crossterm TUI (+ --stdin-json)',
      'Нет жёсткого капа rAF; 15 оттенков кожи; чистый best-eye dashboard с живыми скриншотами Chromium',
    ],
    weaknesses: [
      'КРИТИЧЕСКИЙ ДЕФЕКТ: src/wasm/pkg/eye_wasm не попал в репозиторий — сборка падает без wasm-pack!',
      'Жёстко обрезает cols ≤ 260 и rows ≤ 115, отсутствует адаптивное autoQuality',
      'Пересвеченное неоново-розовое свечение снизу зрачка-сердца; всего 8 пресетов (минимум)',
      'Тяжёлый WASM (516 KB raw) из-за wasm-bindgen + serde_json + --no-opt',
    ],
    verdict: 'Берём симплектический интегратор саккад и опциональный crossterm TUI; как база не годится (битая сборка + тяжёлый ABI).',
    accent: '#9f8fe3',
  },
  {
    id: 'v1_3',
    liveId: 'v1_3',
    folder: '1st-best-eye-v3-1st-try/',
    shortName: '1st-v3 (1st try)',
    kind: 'rust-wasm',
    generation: 'v3 · 1-я волна',
    stack: 'Rust (0 deps) → WASM C-ABI + React 19 + Tailwind 4 + CLI',
    buildStatus: 'ok',
    tscExit: 0,
    viteExit: 0,
    rsFiles: 20,
    rsLines: 11963,
    tsFiles: 17,
    tsLines: 5392,
    wasmRawBytes: 248033,
    wasmImports: 0,
    wasmExports: 35,
    wasmAbi: 'extern "C" zero-copy (0 imports)',
    cargoDeps: '0 внешних крейтов',
    distRawBytes: 700746,
    distGzipBytes: 236972,
    rustTests: 13,
    googleFonts: 2,
    anatomySources: {
      masculine: 'best-eye (v1, БЕЗ брови!)',
      feminine: 'second-best-eye (v2, БЕЗ брови!)',
      entity: 'best-eye (v1)',
    },
    counts: {
      emotions: 12,
      hasHeart: true,
      irises: 15,
      skins: 10,
      skinHsv: true,
      presets: 10,
      renderModes: 9,
      colorModes: 10,
      pupilShapes: 7,
      backdrops: 8,
      cliFlags: 19,
      postMessage: false,
      gazePad: true,
      helpModal: false,
    },
    rafCap: 'rAF без капа, но счётчик ограничен Math.max(16.6, dt)',
    asciiPath: 'ctx.fillText() по ячейкам',
    initMs: 4.2,
    wasmMemMB: 3.63,
    stepUs: 1.348,
    benches: {
      masc320: { label: 'Masculine 320×200 (v1)', w: 320, h: 200, meanMs: 20.67, p50Ms: 20.87, p95Ms: 21.64, fps: 48.4, usPerKpx: 323.0 },
      masc200: { label: 'Masculine 200×120 (v1)', w: 200, h: 120, meanMs: 8.79, p50Ms: 8.68, p95Ms: 10.18, fps: 113.8, usPerKpx: 366.2 },
      fem320: { label: 'Feminine 320×200 (v2)', w: 320, h: 200, meanMs: 20.01, p50Ms: 20.00, p95Ms: 21.64, fps: 50.0, usPerKpx: 312.6 },
      fem200: { label: 'Feminine 200×120 (v2)', w: 200, h: 120, meanMs: 8.18, p50Ms: 8.18, p95Ms: 8.42, fps: 122.2, usPerKpx: 340.9 },
      ent320: { label: 'Entity 320×200', w: 320, h: 200, meanMs: 40.37, p50Ms: 40.45, p95Ms: 41.83, fps: 24.8, usPerKpx: 630.7 },
      ent200: { label: 'Entity 200×120', w: 200, h: 120, meanMs: 15.79, p50Ms: 15.81, p95Ms: 16.26, fps: 63.3, usPerKpx: 657.9 },
      ascii140: { label: 'Feminine ASCII 140×45', w: 140, h: 45, meanMs: 2.40, p50Ms: 2.42, p95Ms: 2.72, fps: 416.3, usPerKpx: 381.3 },
    },
    scores: { visual: 7.1, performance: 6.3, anatomyRender: 7.4, animation: 7.6, features: 8.0, uiux: 8.3, architecture: 9.2 },
    strengths: [
      'Лучшая модульная структура Rust-крейта: anatomy/{mod,entity,masculine,feminine,pupil}.rs + renderer/{mod,raster,shade}.rs',
      'Наибольшее число unit-тестов в Rust — 13 #[test] функций',
      'CLI поддерживает --dump-raw, --bench, --stdin-json, --text (19 флагов)',
      'Компактный WASM (248 KB raw), 0 внешних крейтов, старт 4.2 мс, 7 форм зрачка',
    ],
    weaknesses: [
      'Слабейший Masculine (старый v1 без брови, слишком красная склера в Rage) и старый v2 Feminine',
      'Самый медленный Entity из всех — 40.37 мс @ 320×200 (в 1.91× медленнее 1st-v4!)',
      'Нет postMessage API, нет HelpModal, нет адаптивного autoQuality, остались 2 ссылки Google Fonts',
      'Счётчик FPS ограничен ~60.2, нет 4ms субстеппинга, баг c.exit_tau = meta.exit_tau (emotions.rs:683)',
    ],
    verdict: 'Берём только образцовую раскладку модулей крейта, 13+ тестов и флаг --dump-raw для CLI.',
    accent: '#8c94a3',
  },
  // 4 Legacy TS/Python origins (baseline reference)
  {
    id: 'legacy_3d',
    folder: '*/legacy/3d-best-eye/ (идентичен cfa1788)',
    shortName: '3d-best-eye (TS)',
    kind: 'legacy-ts',
    generation: 'v3 · исходник TS',
    stack: 'TypeScript + React 19 + Tailwind 4',
    buildStatus: 'ok',
    tsFiles: 25,
    tsLines: 11329,
    distRawBytes: 458779,
    distGzipBytes: 144534,
    googleFonts: 0,
    anatomySources: { masculine: 'v3 TS', feminine: 'КАНОН v3 (Anime-Real)', entity: 'v3 TS' },
    counts: { emotions: 11, hasHeart: false, irises: 22, skins: 8, skinHsv: false, presets: 0, renderModes: 9, colorModes: 10, pupilShapes: 5, backdrops: 7, cliFlags: 0, postMessage: true, gazePad: false, helpModal: true },
    rafCap: 'Legacy TS',
    asciiPath: 'ctx.fillText() (TS)',
    scores: { visual: 8.6, performance: 4.0, anatomyRender: 8.4, animation: 7.2, features: 6.8, uiux: 7.8, architecture: 6.2 },
    strengths: ['Первоисточник лучшей женской анатомии Feminine (5-прядевые ресницы, betaArch, каустика)', '22 радужки (включая steel-ice и storm-hazel)', 'CliDrawer и память profileIris/profileSkin'],
    weaknesses: ['Медленный JS/TS CPU-шейдинг (~2–4× медленнее Rust/WASM)', 'Нет сердца (11 эмоций), нет Rust/CLI, всего 8 оттенков кожи'],
    verdict: 'Первоисточник канонической женской анатомии и 2 утерянных радужек.',
    accent: '#63a6c9',
  },
  {
    id: 'legacy_best',
    folder: '*/legacy/best-eye/ (идентичен cfa1788)',
    shortName: 'best-eye (TS)',
    kind: 'legacy-ts',
    generation: 'v1 · исходник TS',
    stack: 'TypeScript + React 19 + Tailwind 4',
    buildStatus: 'ok',
    tsFiles: 24,
    tsLines: 12901,
    distRawBytes: 491557,
    distGzipBytes: 151568,
    googleFonts: 0,
    anatomySources: { masculine: 'v1 TS (без брови)', feminine: 'v1 TS', entity: 'КАНОН v1' },
    counts: { emotions: 11, hasHeart: false, irises: 14, skins: 7, skinHsv: false, presets: 0, renderModes: 9, colorModes: 10, pupilShapes: 7, backdrops: 7, cliFlags: 0, postMessage: true, gazePad: true, helpModal: false },
    rafCap: 'Legacy TS',
    asciiPath: 'ctx.fillText() (TS)',
    scores: { visual: 8.2, performance: 3.5, anatomyRender: 8.0, animation: 7.2, features: 7.2, uiux: 8.6, architecture: 6.4 },
    strengths: ['Первоисточник фирменного UI/Dashboard (#060709 + #d8b87c + правая рейка 62px)', 'Первоисточник Entity, GazePad, Pixel HD и CommandBar', 'Автосортировка пользовательских глифов по оптической плотности'],
    weaknesses: ['Очень медленный Entity в TS (~129–145 мс @ 320×200)', 'Устаревшие человеческие профили v1 без бровей, нет сердца'],
    verdict: 'Первоисточник визуальной идентичности дашборда и модели Entity.',
    accent: '#b89f6d',
  },
  {
    id: 'legacy_second',
    folder: '*/legacy/second-best-eye/ (идентичен cfa1788)',
    shortName: 'second-best-eye (TS)',
    kind: 'legacy-ts',
    generation: 'v2 · исходник TS',
    stack: 'TypeScript + React 19 + Tailwind 4',
    buildStatus: 'ok',
    tsFiles: 22,
    tsLines: 10858,
    distRawBytes: 449208,
    distGzipBytes: 138782,
    googleFonts: 0,
    anatomySources: { masculine: 'КАНОН v2 (Hunter Bezier)', feminine: 'v2 TS', entity: 'v2 TS' },
    counts: { emotions: 11, hasHeart: false, irises: 12, skins: 6, skinHsv: false, presets: 0, renderModes: 9, colorModes: 10, pupilShapes: 5, backdrops: 7, cliFlags: 0, postMessage: true, gazePad: false, helpModal: true },
    rafCap: 'Legacy TS',
    asciiPath: 'ctx.fillText() (TS)',
    scores: { visual: 7.9, performance: 4.5, anatomyRender: 7.7, animation: 7.0, features: 6.4, uiux: 7.4, architecture: 6.2 },
    strengths: ['Первоисточник лучшей мужской анатомии Masculine (Hunter Eye Bezier + скульптурная бровь)', '1-пиксельный стык радужки и резкая виньетка позже исправлены в 1st-v4'],
    weaknesses: ['Медленный TS-рендер, 12 радужек, 6 кож, нет Pixel HD и сердца'],
    verdict: 'Первоисточник канонической мужской анатомии Masculine.',
    accent: '#7c9bb8',
  },
  {
    id: 'root',
    folder: './ (корень: src/ + src/assets/eye.py)',
    shortName: 'Root Terminal Eye',
    kind: 'root-ts-py',
    generation: 'v0 · прототип',
    stack: 'TypeScript + React 19 + Python CLI (eye.py, 880L)',
    buildStatus: 'ok',
    tsFiles: 22,
    tsLines: 7693,
    distRawBytes: 486358,
    distGzipBytes: 142841,
    googleFonts: 0,
    anatomySources: { masculine: 'Нет', feminine: 'Нет', entity: 'Ранний прототип' },
    counts: { emotions: 14, hasHeart: false, irises: 8, skins: 0, skinHsv: false, presets: 0, renderModes: 5, colorModes: 10, pupilShapes: 3, backdrops: 4, cliFlags: 7, postMessage: false, gazePad: false, helpModal: true },
    rafCap: 'Legacy TS',
    asciiPath: 'ctx.fillText() / Python ANSI',
    scores: { visual: 4.5, performance: 4.0, anatomyRender: 4.0, animation: 5.5, features: 4.5, uiux: 4.5, architecture: 5.0 },
    strengths: ['14 эмоций — содержит 3 утерянные позже эмоции: curiosity, suspicion, awe!', 'Оригинальный Python ANSI CLI (src/assets/eye.py) с --stdin-json'],
    weaknesses: ['Только Entity (нет Masculine/Feminine), 8 радужек, нет Pixel RGB, не упомянут в README.md (только в CLOUD_AGENT_TASK.md)'],
    verdict: 'Исторический прототип; полезно восстановить 3 эмоции (curiosity, suspicion, awe) как опцию.',
    accent: '#636874',
  },
];

export interface BugRow {
  id: string;
  title: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  detail: string;
  status: Record<'v4_4' | 'v1_4' | 'v2_4' | 'v5_4' | 'v180' | 'v3_4' | 'v1_3', { ok: boolean; note: string }>;
}

export const BUG_MATRIX: BugRow[] = [
  {
    id: 'missing-pkg',
    title: 'Отсутствует src/wasm/pkg/eye_wasm',
    severity: 'critical',
    detail: 'Каталог с JS-обёрткой wasm-bindgen не попал в коммит — tsc и vite build падают сразу.',
    status: {
      v4_4: { ok: true, note: 'OK' },
      v1_4: { ok: true, note: 'OK' },
      v2_4: { ok: true, note: 'OK' },
      v5_4: { ok: true, note: 'OK (pkg есть)' },
      v180: { ok: true, note: 'OK' },
      v3_4: { ok: false, note: 'tsc=2, vite=1' },
      v1_3: { ok: true, note: 'OK' },
    },
  },
  {
    id: 'fps-cap',
    title: 'Искусственный потолок ~60–71 FPS в rAF',
    severity: 'high',
    detail: 'Проверка elapsed < 14.0/14.5 мс в EyeCanvas.tsx не даёт работать на 120/144/180 Гц мониторах.',
    status: {
      v4_4: { ok: false, note: '< 14.0 мс' },
      v1_4: { ok: false, note: '< 14.5 + min(60)' },
      v2_4: { ok: false, note: '< 14.5 мс' },
      v5_4: { ok: false, note: '< 14.5 мс' },
      v180: { ok: true, note: 'dt < 0.0038 (260Hz)' },
      v3_4: { ok: true, note: 'Без капа rAF' },
      v1_3: { ok: false, note: 'HUD cap ~60.2' },
    },
  },
  {
    id: 'filltext',
    title: 'ASCII через тысячи ctx.fillText() / кадр',
    severity: 'high',
    detail: 'Вместо единого putImageData из GlyphAtlas браузер вызывает fillText до 6000–10000 раз (24 FPS в Chromium).',
    status: {
      v4_4: { ok: false, note: 'fillText' },
      v1_4: { ok: false, note: 'fillText' },
      v2_4: { ok: false, note: 'fillText' },
      v5_4: { ok: false, note: 'fillText' },
      v180: { ok: true, note: 'Rust GlyphAtlas' },
      v3_4: { ok: false, note: 'fillText (24fps)' },
      v1_3: { ok: false, note: 'fillText' },
    },
  },
  {
    id: 'ru-hotkeys',
    title: 'Горячие клавиши не работают в RU-раскладке',
    severity: 'medium',
    detail: 'Используется e.key вместо e.code — нажатие З/Р/Я/И вместо P/H/Z/B игнорируется.',
    status: {
      v4_4: { ok: false, note: 'e.code=0' },
      v1_4: { ok: false, note: 'e.code=0' },
      v2_4: { ok: false, note: 'e.code=0' },
      v5_4: { ok: false, note: 'e.code=0' },
      v180: { ok: true, note: 'e.code=17' },
      v3_4: { ok: false, note: 'e.code=0' },
      v1_3: { ok: false, note: 'e.code=0' },
    },
  },
  {
    id: 'alpha-halo',
    title: 'Тёмный ореол по краю кожи (1.0 / a.powf(0.92))',
    severity: 'medium',
    detail: 'Обратное деление на alpha^0.92 создаёт грязную кайму кожи на светлых/цветных фонах.',
    status: {
      v4_4: { ok: true, note: 'Чисто' },
      v1_4: { ok: true, note: 'Чисто' },
      v2_4: { ok: false, note: 'renderer.rs:918' },
      v5_4: { ok: false, note: 'renderer.rs:3621' },
      v180: { ok: true, note: 'Straight alpha' },
      v3_4: { ok: true, note: 'Чисто' },
      v1_3: { ok: true, note: 'Чисто' },
    },
  },
  {
    id: 'exit-tau',
    title: 'Потеря departing_exit_tau при возврате к neutral',
    severity: 'medium',
    detail: 'На 1-м кадре возврата перезаписывается c.exit_tau = meta.exit_tau (обрывает плавный шлейф грусти/любви).',
    status: {
      v4_4: { ok: false, note: 'Нет departing' },
      v1_4: { ok: false, note: 'emotions.rs:727' },
      v2_4: { ok: false, note: 'Нет departing' },
      v5_4: { ok: false, note: 'emotions.rs:807' },
      v180: { ok: true, note: 'departing_exit_tau' },
      v3_4: { ok: false, note: 'Нет departing' },
      v1_3: { ok: false, note: 'emotions.rs:683' },
    },
  },
  {
    id: 'hover-preview',
    title: 'Изоляция hover-превью эмоции (is_preview)',
    severity: 'low',
    detail: 'Без отдельного preview-таргета наведение на Shock запускает freezeRemaining и сбрасывает автовозврат.',
    status: {
      v4_4: { ok: true, note: 'preview Option' },
      v1_4: { ok: false, note: 'Нет флага' },
      v2_4: { ok: false, note: 'Нет флага' },
      v5_4: { ok: false, note: 'Нет флага' },
      v180: { ok: true, note: 'preview_target' },
      v3_4: { ok: false, note: 'Нет флага' },
      v1_3: { ok: true, note: 'preview Option' },
    },
  },
  {
    id: 'gfonts',
    title: 'Внешние ссылки fonts.googleapis.com',
    severity: 'low',
    detail: 'Нарушает требование 100% офлайн-сборки без сетевых запросов.',
    status: {
      v4_4: { ok: true, note: '0 URL' },
      v1_4: { ok: true, note: '0 URL' },
      v2_4: { ok: true, note: '0 URL' },
      v5_4: { ok: true, note: '0 URL' },
      v180: { ok: false, note: '2 ссылки' },
      v3_4: { ok: true, note: '0 URL' },
      v1_3: { ok: false, note: '2 ссылки' },
    },
  },
  {
    id: 'cols-clamp',
    title: 'Жёсткий лимит сетки cols ≤ 260 (нет autoQuality)',
    severity: 'low',
    detail: 'Срезает ширину буфера на широких экранах; 320×200 превращается в 260×200.',
    status: {
      v4_4: { ok: true, note: 'autoQuality' },
      v1_4: { ok: true, note: 'autoQuality' },
      v2_4: { ok: true, note: 'autoQuality' },
      v5_4: { ok: true, note: 'autoQuality' },
      v180: { ok: true, note: 'autoQuality' },
      v3_4: { ok: false, note: 'clamp 260×115' },
      v1_3: { ok: false, note: 'Нет autoQuality' },
    },
  },
];

export interface ComponentChoice {
  id: string;
  component: string;
  category: 'anatomy' | 'rendering' | 'motion' | 'ui' | 'content' | 'platform';
  recommended: string;
  options: { label: string; engineId?: LiveEngineId; note: string }[];
  why: string;
  reuse: string;
  combineWith?: string;
}

export const COMPONENT_MATRIX: ComponentChoice[] = [
  {
    id: 'masculine',
    component: 'Профиль Masculine (мужской глаз)',
    category: 'anatomy',
    recommended: '1st-v4 + 4th-v4 (на базе second-best-eye v2)',
    options: [
      { label: '1st-v4 + 4th-v4 (на базе second-best-eye v2)', engineId: 'v4_4', note: 'Скорость 4th-v4 (14.17 мс) + фикс стыка радужки 1st-v4' },
      { label: '1st-v4 (мягкая виньетка + фикс стыка)', engineId: 'v1_4', note: 'Устранён 1px синий стык у ватерлинии, 15.79 мс' },
      { label: '5th-v4 (99.77% точность к оригиналу)', engineId: 'v5_4', note: 'MAE 0.581/255, 14.61 мс' },
      { label: '180-frames (v2 Безье, чистая виньетка)', engineId: 'v180', note: '14.91 мс, мягкое затухание' },
    ],
    why: 'Оригинал second-best-eye — лучший Hunter Eye. 1st-v4 убрал 1px синий шов под радужкой и смягчил виньетку, 4th-v4 дал лучшую скорость (14.17 мс @ 320×200), 5th-v4 подтвердил 99.77% сходства.',
    reuse: 'build_masculine_rig, masc_brow_coverage_at, LASHES_MASC, shade_masculine (crates/*/src/anatomy.rs, shader.rs).',
    combineWith: '5th-v4 эталонные константы (для unit-теста MAE < 1.0/255)',
  },
  {
    id: 'feminine',
    component: 'Профиль Feminine (женский глаз)',
    category: 'anatomy',
    recommended: '4th-v4 / 5th-v4 (на базе 3d-best-eye v3)',
    options: [
      { label: '4th-v4 / 5th-v4 (на базе 3d-best-eye v3)', engineId: 'v4_4', note: 'Быстрейший v3 (21.89 мс) + модульный shader.rs' },
      { label: '5th-v4 (99.39% точность к 3d-best)', engineId: 'v5_4', note: 'MAE 1.553/255, 25.09 мс' },
      { label: '2nd-v4 (бархатный градиент v3)', engineId: 'v2_4', note: '25.04 мс, мягкий контраст' },
      { label: '1st-v4 (v3 Anime-Real)', engineId: 'v1_4', note: '22.19 мс (8.47 мс @ 200×120)' },
    ],
    why: '3d-best-eye (Anime-Inspired Realism) на голову выразительнее v2 из 180-frames: 11×5 перьевых пучков ресниц, двойная складка, aegyo-sal, трёхзонная радужка с каустикой и стрелка. 4th-v4 самый быстрый при 320×200 (21.89 мс).',
    reuse: 'feminine_curves (beta_arch, shaped_arch), fem_lashes, shade_feminine, apply_tears.',
    combineWith: 'Опциональная 2-я пресет-геометрия «Classic v2» из 180-frames? (по желанию)',
  },
  {
    id: 'entity',
    component: 'Профиль Entity (сущность)',
    category: 'anatomy',
    recommended: '1st-v4 (на базе best-eye v1)',
    options: [
      { label: '1st-v4 (на базе best-eye v1)', engineId: 'v1_4', note: 'Самый быстрый открытый Entity: 21.15 мс @ 320×200' },
      { label: '4th-v4 (модульный shader.rs)', engineId: 'v4_4', note: '22.27 мс @ 320×200, глубокий контраст в Rage' },
      { label: '5th-v4 (99.13% точность)', engineId: 'v5_4', note: '23.19 мс @ 320×200' },
    ],
    why: 'Все v4 воспроизводят каноническую мышечную мантию с 30 складками, 256-точечной LUT контура, 34 папиллами, 116 ресничками, 16 био-нитями и 128×128 LUT радужки. У 1st-v4 самый быстрый открытый кадр (21.15 мс vs 40.37 мс у 1st-v3).',
    reuse: 'Entity mantle LUT, papillae/cilia/filaments/spores, shade_entity, 6 органических палитр.',
  },
  {
    id: 'heart-pupil',
    component: 'Зрачок-сердце (Strongly in Love)',
    category: 'anatomy',
    recommended: '4th-v4 (объёмное рубиновое 3D-сердце)',
    options: [
      { label: '4th-v4 (объёмное рубиновое 3D-сердце)', engineId: 'v4_4', note: 'Глубокое тёмно-рубиновое ядро + глянцевый ободок' },
      { label: '2nd-v4 (бархатно-розовое со свечением)', engineId: 'v2_4', note: 'Яркое свечение и мягкий тёмный центр' },
      { label: '5th-v4 (чёткое розово-рубиновое)', engineId: 'v5_4', note: 'Контрастный тёмный внутренний кант' },
      { label: '1st-v4 (неон с искрами по краю)', engineId: 'v1_4', note: 'Компактное, с блёстками вокруг SDF' },
    ],
    why: 'По прямому визуальному сравнению контакт-листа у 4th-v4 самое «ювелирное» 3D-сердце без эффекта плоской наклейки и без неонового пересвета (как у 3d-v4).',
    reuse: 'sd_heart (Inigo Quilez), шейдер-градиент 4th-v4, ASCII-маппинг ♥/♡ в Extended.',
    combineWith: 'Опциональный стиль «Soft Glow» из 2nd-v4 + тонкие искры из 1st-v4',
  },
  {
    id: 'pupil-system',
    component: 'Система зрачка (Rage-щель, Love, 7 форм)',
    category: 'anatomy',
    recommended: '180-frames (щель) + 1st-v4/5th-v4 (7 форм)',
    options: [
      { label: '180-frames (щель) + 1st-v4/5th-v4 (7 форм)', note: 'Параболическая линза без выцветания + ovoid + Love до 94%' },
      { label: '4th-v4 (полный pupil_field)', note: '6 форм (без ovoid), все слайдеры реакций' },
    ],
    why: 'У 180-frames самая чистая аналитическая кошачья щель |u/rx|^p + (v/ry)^2 = 1 без выцветания холодных радужек; у 1st-v4/5th-v4/1st-v3 сохранены все 7 форм (включая ovoid и heart) и слайдеры loveDilationMax до 94%.',
    reuse: 'evaluate_pupil / pupil_field, 7 режимов (+ алиас expressive), слайдеры Rage/Love.',
  },
  {
    id: 'iris-shader',
    component: 'Шейдер радужки и LUT',
    category: 'rendering',
    recommended: '4th-v4 (3 раздельных шейдера) + 5th-v4 константы',
    options: [
      { label: '4th-v4 (3 раздельных шейдера) + 5th-v4 константы', note: '128×128 LUT крипт, каустика v3, волокна v2' },
      { label: '1st-v4 (оптимизированный Entity LUT)', note: 'Быстрее на Entity' },
    ],
    why: 'Каждая анатомия сохраняет свой аутентичный шейдер радужки без «усреднения» (волокнистый v2, 3-зонный драгоценный v3, фестончатый v1).',
    reuse: 'shader.rs (4th-v4) + сверка по MAE с 5th-v4 и оригиналами.',
  },
  {
    id: 'ascii-renderer',
    component: 'ASCII-рендерер и цикл кадров rAF',
    category: 'rendering',
    recommended: '180-frames (Rust GlyphAtlas + 260 Гц rAF)',
    options: [
      { label: '180-frames (Rust GlyphAtlas + 260 Гц rAF)', note: '1.93 + 1.21 = 3.14 мс (318 FPS!) за 1× putImageData' },
      { label: '4th-v4 (стандартный fillText)', note: 'Медленнее в 4–6× на плотных ASCII-сетках' },
    ],
    why: '180-frames — ЕДИНСТВЕННАЯ версия без 60 FPS-капа и без тысяч вызовов ctx.fillText(). Композитинг HiDPI alpha-атласа внутри Rust даёт ~318 FPS в ASCII 140×45 на этом Xeon.',
    reuse: 'src/eye/glyphAtlas.ts, eye_composite_ascii из renderer.rs, straight-alpha, Bayer-после-void, dt < 0.0038.',
  },
  {
    id: 'pixel-renderer',
    component: 'Pixel RGB рендерер (Half-Block + HD + 180 FPS)',
    category: 'rendering',
    recommended: '4th-v4 + 1st-v4 (CPU) + новый WebGL2/SIMD-уровень',
    options: [
      { label: '4th-v4 + 1st-v4 (CPU) + новый WebGL2/SIMD-уровень', note: 'Прямой путь к реальным 180 FPS (≤5.56 мс) на HD' },
      { label: 'Только CPU WASM + simd128', note: 'Без GPU-шейдеров; ~180 FPS только при ≤200×120' },
    ],
    why: 'НИ ОДНА из 7 версий не использует WebGL или SIMD, поэтому на 320×200 CPU выдаёт 45–71 FPS. Для честных 180 FPS в Pixel HD нужен GPU GLSL-бэкенд (WebGL2) — точный порт формул Rust — с CPU WASM как fallback и эталоном.',
    reuse: 'Half-Block ▀/▄ + HD Smooth, Edge AA, Bayer 4×4 (после проверки void!), straight alpha.',
  },
  {
    id: 'animation',
    component: 'Анимация и физика взгляда',
    category: 'motion',
    recommended: '3d-v4 (симплектический интегратор) + 180-frames (dt)',
    options: [
      { label: '3d-v4 (симплектический интегратор) + 180-frames (dt)', note: 'Нет раскачки в Rage/Hunt + корректный dt на 120–240 Гц' },
      { label: '4th-v4 (4ms substepping)', note: 'Хорошо работает, но без явной симплектики' },
    ],
    why: '4-шаговый полунеявный интегратор из 3d-v4 исключает раскачку пружины при просадках кадра, а исправление dt из 180-frames устраняет 2× замедление на 120/144 Гц мониторах.',
    reuse: 'animation.rs (3d-v4) + интеграция dt (180-frames) + слёзы и поведение (4th-v4).',
  },
  {
    id: 'emotions',
    component: 'Система эмоций и переходов',
    category: 'motion',
    recommended: '180-frames (ядро) + 12 эмоций v4 + 3 из root (опц.)',
    options: [
      { label: '180-frames (ядро) + 12 эмоций v4 + 3 из root (опц.)', note: '15 эмоций, departing_exit_tau, is_preview' },
      { label: '180-frames (ядро) + 12 эмоций v4 (без 3 старых)', note: 'Строго канонические 12 эмоций v4' },
    ],
    why: 'Только в 180-frames исправлена потеря departing_exit_tau (мягкий выход из грусти/любви) и изолирован preview_target. В корневом src/ найдены 3 утерянные эмоции: curiosity, suspicion, awe.',
    reuse: 'EmotionEngine (180-frames), 12 профилей (4th-v4), 3 профиля (root/src/eye/emotions.ts).',
  },
  {
    id: 'irises',
    component: 'Палитры радужек (29 уникальных!)',
    category: 'content',
    recommended: 'Объединение 2nd-v4 (24) + 5 недостающих = 29',
    options: [
      { label: 'Объединение 2nd-v4 (24) + 5 недостающих = 29', note: 'Нулевые потери относительно всех 3 оригиналов' },
      { label: 'Только 2nd-v4 (24 радужки)', note: 'Без amethyst-rose, celestial-jade, obsidian-silver, steel-ice, storm-hazel' },
    ],
    why: 'Ни одна из 7 попыток не сохранила все 29 уникальных радужек из legacy! Даже 2nd-v4 (24) потеряла 5 штук.',
    reuse: 'palettes.rs (2nd-v4) + 3 из best-eye + 2 из 3d-best-eye.',
  },
  {
    id: 'skins',
    component: 'Оттенки кожи и грейдинг',
    category: 'content',
    recommended: '2nd-v4 (15 пресетов + hex) + skins.rs из 4th-v4',
    options: [
      { label: '2nd-v4 (15 пресетов + hex) + skins.rs из 4th-v4', note: 'От porcelain-white до near-black/stylized-black + HSV/temp' },
      { label: '4th-v4 (14 пресетов)', note: 'Чистая изоляция склеры и радужки' },
    ],
    why: '2nd-v4 покрывает полный диапазон (включая porcelain-white, deep-ebony, near-black, stylized-black и свой hex), а skins.rs 4th-v4 идеально модульно отделён и строго изолирован от склеры/радужки.',
    reuse: 'skins.rs (4th-v4) + пресеты/hex-база (2nd-v4) + сохранение в localStorage.',
  },
  {
    id: 'dashboard',
    component: 'Визуальный стиль Dashboard',
    category: 'ui',
    recommended: 'best-eye v1 (порт 4th-v4 / 2nd-v4, 0 Google Fonts)',
    options: [
      { label: 'best-eye v1 (порт 4th-v4 / 2nd-v4, 0 Google Fonts)', note: '#060709 / #ece8e1 / #d8b87c + правая рейка 62px' },
      { label: 'second-best-eye (порт 180-frames)', note: 'ControlPanel без иконочной рейки' },
    ],
    why: 'Сохраняет оригинальный тёмный дизайн best-eye (404px инспектор, 62px рейка, 7 вкладок, .eye-slider, 0 внешних URL).',
    reuse: 'src/index.css, App.tsx, Inspector.tsx, ui.tsx, EyeThumbnail.tsx.',
  },
  {
    id: 'controls',
    component: 'Контролы, консоль и горячие клавиши',
    category: 'ui',
    recommended: '2nd-v4 ConsoleDrawer + 180-frames e.code + GazePad',
    options: [
      { label: '2nd-v4 ConsoleDrawer + 180-frames e.code + GazePad', note: 'История ↑↓ + Tab-чипы + HelpModal + RU-раскладка' },
      { label: '4th-v4 CliDrawer + GazePad', note: 'Без fuzzy-чипов' },
    ],
    why: 'ConsoleDrawer из 2nd-v4 удачно объединяет журнал/историю v3 и fuzzy Tab-чипы v1. Перевод на e.code из 180-frames чинит горячие клавиши в русской раскладке для всех.',
    reuse: 'ConsoleDrawer.tsx, GazePad.tsx, HelpModal.tsx, ApiModal.tsx, обработчик keydown с e.code.',
  },
  {
    id: 'presets',
    component: 'Пресеты и конфиг',
    category: 'content',
    recommended: '180-frames (16) + 5th-v4 (13) → ~22–24 без дублей',
    options: [
      { label: '180-frames (16) + 5th-v4 (13) → ~22–24 без дублей', note: 'Включая образы strongly-in-love + JSON импорт/экспорт' },
      { label: 'Только 5th-v4 (13)', note: 'Меньше, без волчьих/рысьих образов 180-frames' },
    ],
    why: 'У 180-frames самая богатая кураторская коллекция (16), а у 5th-v4 есть пресеты для 12-й эмоции и v3 Feminine.',
    reuse: 'presets.ts (180-frames) + presets.rs (5th-v4) + санитизация NaN/Infinity.',
  },
  {
    id: 'api',
    component: 'Внешний Agent API',
    category: 'platform',
    recommended: '2nd-v4 + 4th-v4 + 180-frames (API v4.0 + алиасы)',
    options: [
      { label: '2nd-v4 + 4th-v4 + 180-frames (API v4.0 + алиасы)', note: 'window.__UNCANNY_EYE__ + postMessage + v1/v2/v3 алиасы' },
    ],
    why: 'Полная обратная совместимость со всеми 3 оригиналами + postMessage для внешних AI-агентов (у 1st-v3 postMessage отсутствовал).',
    reuse: 'API-контракт controller.ts (2nd-v4/4th-v4) + таблица алиасов (180-frames).',
  },
  {
    id: 'rust-abi',
    component: 'Структура Rust, WASM ABI и CLI',
    category: 'platform',
    recommended: '1st-v3 модули + zero-dep C-ABI + 5th-v4/3d-v4 CLI',
    options: [
      { label: '1st-v3 модули + zero-dep C-ABI + 5th-v4/3d-v4 CLI', note: '~230 KB WASM, 0 deps, 4 мс старт, --bench/--dump-ppm/--stdin-json' },
      { label: 'wasm-bindgen + serde_json (как 5th-v4)', note: '~530 KB WASM, 31 мс старт, нужен wasm-pack' },
    ],
    why: 'Прямой extern "C" ABI (0 крейтов) в 2.4× компактнее и в 7.6× быстрее стартует, чем wasm-bindgen + serde_json (222 KB / 4.1 мс vs 534 KB / 31.1 мс). Разбивка файлов из 1st-v3 убирает 4000-строчные монолиты.',
    reuse: 'anatomy/{mod,entity,masculine,feminine,pupil}.rs, renderer/{mod,raster,shade,atlas}.rs, --dump-ppm/--dump-raw/--benchmark/--stdin-json, опциональный feature tui (crossterm).',
  },
];

export const UNIQUE_IRIS_29 = {
  in2ndV4: [
    'albino', 'amber', 'ash-violet', 'cephalopod', 'cerulean-aria', 'crimson',
    'crimson-ember', 'crimson-nocturne', 'emerald', 'glaucous', 'honey',
    'honey-topaz', 'obsidian-jade', 'ochre', 'opal-silver', 'rose-quartz',
    'sakura-amber', 'sapphire', 'shadow-amber', 'silver-wolf', 'steel',
    'verdant-mist', 'violet', 'wisteria-dusk',
  ],
  missingFrom2ndV4: [
    { id: 'amethyst-rose', source: 'legacy/best-eye (и 1st/4th/5th-v4)' },
    { id: 'celestial-jade', source: 'legacy/best-eye (и 5th-v4, 180-frames)' },
    { id: 'obsidian-silver', source: 'legacy/best-eye (и 1st/5th-v4, 180-frames)' },
    { id: 'steel-ice', source: 'legacy/3d-best-eye (и 5th-v4)' },
    { id: 'storm-hazel', source: 'legacy/3d-best-eye (ПОТЕРЯНА ВО ВСЕХ 7 WASM!)' },
  ],
};

export const RUST_WORKSPACE_TREE = `unified-rust/                          # Изолированная папка, оригиналы не трогаем
├── Cargo.toml                         # workspace (opt-level=3, lto="fat", panic="abort", strip=true)
├── crates/
│   ├── eye-core/                      # 0 внешних крейтов! Чистое детерминированное ядро
│   │   ├── src/
│   │   │   ├── lib.rs                 # Фасад EyeEngine + публичный API
│   │   │   ├── math.rs                # Mulberry32 PRNG, fbm2, Bayer4, sd_heart, fast_pow/exp (опц.)
│   │   │   ├── types.rs               # Единая модель EyeConfig, Pose, Telemetry, CellRegion
│   │   │   ├── palettes.rs            # ВСЕ 29 уникальных радужек, 6 мантий, 7 ресниц, 8 фонов, 10 color modes
│   │   │   ├── skins.rs               # 15 скинов (2nd-v4) + hex + HSV/temp (строгая изоляция склеры)
│   │   │   ├── presets.rs             # ~22–24 курируемых пресета (180-frames 16 + 5th-v4 13)
│   │   │   ├── emotions.rs            # 12 эмоций (+3 из root: curiosity/suspicion/awe), departing_exit_tau, is_preview
│   │   │   ├── behavior.rs            # 6 режимов поведения, саккады, микросаккады, REM
│   │   │   ├── animation.rs           # 4-шаговый симплектический интегратор (3d-v4) + слёзы + моргание
│   │   │   ├── anatomy/               # Модульная схема 1st-v3 (без монолитов!)
│   │   │   │   ├── mod.rs
│   │   │   │   ├── masculine.rs       # second-best-eye v2 Bezier + фикс 1px стыка (1st-v4)
│   │   │   │   ├── feminine.rs        # 3d-best-eye v3 Anime-Real (betaArch + 11×5 ресниц)
│   │   │   │   ├── entity.rs          # best-eye v1 мантия + 256 LUT + 128×128 крипты
│   │   │   │   └── pupil.rs           # 7 форм (incl. ovoid/heart) + парабол. щель 180-frames + Love 94%
│   │   │   ├── glyphs.rs              # 8 ASCII-режимов + custom + ♥/♡ + автосортировка
│   │   │   └── renderer/              # Разделение 4th-v4 + композитор 180-frames
│   │   │       ├── mod.rs             # EyeRenderer, Pixel/ASCII, straight-alpha, Bayer-после-void
│   │   │       ├── shade.rs           # 3 отдельных шейдера + 3D рубиновое сердце (4th-v4)
│   │   │       ├── atlas.rs           # Rust-side HiDPI GlyphAtlas → RGBA (1× putImageData!)
│   │   │       └── export.rs          # TXT / ANSI 24-bit / ANSI-256 / diff-ANSI / PPM
│   │   └── tests/                     # 15+ unit/regression-тестов (1st-v3 + 5th-v4 + MAE ≤ 1.0/255)
│   ├── eye-wasm/                      # cdylib, 0 deps, прямой extern "C" C-ABI (~230 KB raw, 0 imports)
│   │   └── src/lib.rs                 # Плоские f32/u8/u32 буферы в линейной памяти (zero-copy)
│   └── eye-cli/                       # Нативный ANSI CLI (--once, --stdin-json, --bench, --dump-ppm, --dump-raw)
│       └── Cargo.toml                 # опциональный feature = "tui" (crossterm из 3d-v4)
├── shaders/                           # Уровень GPU (для 180 FPS в Pixel HD!)
│   ├── eye_common.glsl                # Точный порт math/pupil/sd_heart/palettes
│   ├── masculine.frag                 # 1:1 порт shade_masculine (GLSL ES 3.00)
│   ├── feminine.frag                  # 1:1 порт shade_feminine (GLSL ES 3.00)
│   └── entity.frag                    # 1:1 порт shade_entity (GLSL ES 3.00)
├── scripts/
│   ├── build-wasm.sh                  # cargo build --target wasm32-unknown-unknown (+ opt-in simd128)
│   └── bench-compare.mjs              # Единый бенчмарк (avg/p50/p95/FPS/µs-per-kpx/MAE)
└── src/                               # Минимальный React 19 + Tailwind 4 UI (стиль best-eye, 0 Google Fonts)
    ├── wasm/                          # wasmBytes.ts + wasmBridge.ts + glyphAtlas.ts + webgl2Renderer.ts
    └── components/                    # EyeCanvas (uncapped rAF), Inspector, ConsoleDrawer, GazePad, HelpModal, ApiModal`;

export const RISKS_AND_CONFLICTS = [
  {
    title: '1. Битая сборка 3d-best-eye-v4-2nd-try',
    level: 'critical' as const,
    text: 'В репозитории отсутствует каталог 3d-best-eye-v4-2nd-try/src/wasm/pkg/ (eye_wasm.js). Обе команды tsc --noEmit (exit 2) и vite build (exit 1) падают. В данном аудите его сырой .wasm (516 KB) всё же удалось запустить напрямую в Node.js через 3 заглушки wasm-bindgen, а отрендеренные PNG включены во вкладку «Сравнение». При сборке unified-rust/ мы не зависим от его pkg/.',
  },
  {
    title: '2. 180 FPS недостижимы на 320×200+ чистым скалярным CPU WASM',
    level: 'high' as const,
    text: 'Бюджет 180 FPS = 5.56 мс/кадр. На данном Xeon 2.60 GHz лучший скалярный WASM (4th-v4) тратит 14.17 мс на Masculine 320×200 (70.6 FPS) и 21.89 мс на Feminine 320×200 (45.7 FPS), но уже достигает 5.60 мс (178.6 FPS) на 200×120 и 3.14 мс (318 FPS) в ASCII 140×45 (с Rust GlyphAtlas). Чтобы достичь 180 FPS и в Pixel HD (400×250+), нужен 3-уровневый пайплайн: (1) снятый rAF-кап + Rust GlyphAtlas (уже 180+ FPS в ASCII и малых сетках), (2) WASM simd128 + fast_pow/fast_exp/LUT для 68–89 вызовов powf(), (3) точный WebGL2 GLSL-порт 3 фрагментных шейдеров (с верификацией MAE ≤ 1.5/255 против Rust CPU-эталона).',
  },
  {
    title: '3. Ограничения текущей веб-песочницы (GitHub и Rust)',
    level: 'high' as const,
    text: 'В песочнице нет токена авторизации GitHub для push/PR в zorander08/eyesimulation и не предустановлены rustc/wasm-pack/Chromium (1.9 GiB RAM). Поэтому на Этапе 1: (а) исходный репозиторий прочитан полностью через git clone --mirror (коммит e33ceef), (б) все 7 предсобранных WASM-модулей реально запущены и визуально сравнены, (в) 6 рабочих WASM-движков встроены прямо в этот интерфейс для живого сравнения на вашем железе. После согласования матрицы на Этапе 2 потребуется среда с rustup (wasm32-unknown-unknown) и правами push (или перенос патча в отдельную ветку feat/unified-rust).',
  },
  {
    title: '4. Несовместимые ABI и дублирование в 5 папках legacy/',
    level: 'medium' as const,
    text: '5 версий используют 0-dep extern "C" C-ABI (200–323 KB), а 2 версии (3d-v4, 5th-v4) — wasm-bindgen + serde_json (516–534 KB). Их нельзя смешивать напрямую: единый unified-rust/ должен стандартизировать плоский zero-copy C-ABI. Также в репозитории 5 копий legacy/ полностью байт-идентичны коммиту cfa1788 — удалять их без вашей команды не будем, но в unified-rust/ дублировать не станем.',
  },
  {
    title: '5. Расхождения между версиями в 29 радужках и 3 эмоциях',
    level: 'medium' as const,
    text: 'Радужка storm-hazel из legacy/3d-best-eye потеряна во ВСЕХ 7 Rust/WASM-попытках! Ещё 4 (amethyst-rose, celestial-jade, obsidian-silver, steel-ice) разбросаны по разным папкам. 3 эмоции из корневого src/ (curiosity, suspicion, awe) были вырезаны во всех 7 попытках. Решение: вернуть все 29 радужек; 3 эмоции вернуть как опциональную группу «Доп. 3 (v0)» (не ломая 12 основных кнопок).',
  },
  {
    title: '6. Скрытые визуальные/поведенческие конфликты',
    level: 'medium' as const,
    text: '• 1st-v4 чинит 1px шов радужки Masculine, но чуть смягчает край виньетки (отличие от 99.77% MAE в 5th-v4) — сохраним мягкую виньетку как улучшение по умолчанию.\n• Стилистика зрачка-сердца различается (глубокий рубин 4th-v4 vs мягкое розовое свечение 2nd-v4 vs искры 1st-v4) — сделаем 4th-v4 базой, а свечение/искры — слайдерами.\n• Схему skin ID нужно унифицировать с алиасами (deep-ebony ≈ deep-obsidian, stylized-black ≈ stylized-obsidian ≈ stylized-noir), чтобы не ломать сохранённые пресеты и API.',
  },
];

export const README_DISCREPANCIES = [
  'В корневом README.md в таблице указаны только 7 папок и НЕ упомянут корневой проект (./src + src/assets/eye.py), хотя в CLOUD_AGENT_TASK.md он указан.',
  'README.md утверждает, что для 3d-best-eye-v4-2nd-try dist/index.html ~1075 KB, но в текущем состоянии коммита e33ceef проект вообще не собирается (отсутствует src/wasm/pkg/eye_wasm).',
  '180-frames-best-eye и 1st-best-eye-v3-1st-try всё ещё содержат по 2 ссылки на fonts.googleapis.com, несмотря на обещание «полностью офлайн».',
  'Бенчмарки в README 7 папок сделаны в разных разрешениях (320×200, 320×180, 200×130, 389×357, 480×270) — напрямую их сравнивать нельзя; в нашем аудите все 7 перемерили на единых сетках 320×200 и 200×120 с метрикой µs/kpx.',
  'Во всех 5 папках v4-2nd-try лежат байт-идентичные копии legacy/ (проверено по SHA-256 и diff -rq против коммита cfa1788) — это дубликаты, а не независимые версии.',
];
