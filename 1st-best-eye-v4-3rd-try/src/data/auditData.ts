// 100% verified audit & benchmark data collected directly from
// https://github.com/zorander08/eyesimulation @ HEAD e33ceef076048f19a39c77a9f2bc7484864e5241
// Environment: Intel Xeon @ 2.60 GHz (2 vCPU, single-threaded WASM), 1.9 GiB RAM,
// Node.js v20.20.2 (V8), rustc/cargo 1.100.1, Vite 7.3.7.

export interface RepoProject {
  id: string;
  dir: string;
  category: 'rust-wasm' | 'legacy-root' | 'python-cli' | 'legacy-ts';
  stack: string;
  rustLoc: number;
  tsLoc: number;
  wasmKB: number | null;
  distKB: number | null;
  gzipKB: number | null;
  tests: string;
  buildStatus: 'ok' | 'broken' | 'standalone';
  rafCap: string;
  asciiBlit: string;
  irises: number | string;
  skins: number | string;
  emotions: number;
  presets: number | string;
  notes: string;
}

export const REPO_META = {
  url: 'https://github.com/zorander08/eyesimulation',
  head: 'e33ceef076048f19a39c77a9f2bc7484864e5241',
  headShort: 'e33ceef',
  branches: ['main'],
  tags: 0,
  submodules: 0,
  commits: 10,
  packageJsonCount: 17, // 8 active + 9 inside v4 legacy/
  cargoTomlCount: 28, // 7 workspaces x 4
  duplicateLegacyDirs: 20, // 5 v4 folders x 4 byte-identical copies
  env: 'Intel Xeon @ 2.60 GHz (1 поток WASM) · Node.js v20.20.2 · rustc 1.100.1 · 1.9 GiB RAM',
};

export const INVENTORY: RepoProject[] = [
  {
    id: '1st-v4',
    dir: '1st-best-eye-v4-2nd-try/',
    category: 'rust-wasm',
    stack: 'Rust C-ABI (0 deps, 0 unsafe в core) + React 19 / Vite 7',
    rustLoc: 12911,
    tsLoc: 4910,
    wasmKB: 315.6,
    distKB: 836.47,
    gzipKB: 290.82,
    tests: '8/8 ok',
    buildStatus: 'ok',
    rafCap: '60 FPS (14.5 ms + clamp)',
    asciiBlit: 'ctx.fillText / ячейка',
    irises: 22,
    skins: 14,
    emotions: 12,
    presets: 12,
    notes: 'Лучший визуальный баланс всех 3 моделей (убран артефакт ватерлинии Masculine), profileIris/profileSkin, общий CLI-парсер в Rust, 7 форм зрачка, 7 настроек сердца. Баги: кап 60 FPS, exit_tau, сброс hold_timer, e.key, нет custom-фона.',
  },
  {
    id: '4th-v4',
    dir: '4th-best-eye-v4-2nd-try/',
    category: 'rust-wasm',
    stack: 'Rust C-ABI (0 deps, 1 unsafe в core) + React 19 / Vite 7',
    rustLoc: 12295,
    tsLoc: 5514,
    wasmKB: 277.1,
    distKB: 790.01,
    gzipKB: 257.02,
    tests: '7/7 ok',
    buildStatus: 'ok',
    rafCap: '60 FPS (14.0 ms + clamp)',
    asciiBlit: 'ctx.fillText / ячейка',
    irises: 22,
    skins: 14,
    emotions: 12,
    presets: 12,
    notes: 'Самый быстрый из исходных v4 на 320×180 Masculine (9.40 ms) и Entity (14.05 ms). Выразительный бархатный тёмный контур сердца, set_preview_emotion, snap_emotion, exportDiffANSI. Нет защиты sstep(a,a,x), нет Ovoid, кап 60 FPS.',
  },
  {
    id: '2nd-v4',
    dir: '2nd-best-eye-v4-2nd-try/',
    category: 'rust-wasm',
    stack: 'Rust C-ABI (0 deps, 0 unsafe в core) + React 19 / Vite 7',
    rustLoc: 11575,
    tsLoc: 5502,
    wasmKB: 217.1,
    distKB: 709.42,
    gzipKB: 234.97,
    tests: '11/11 ok',
    buildStatus: 'ok',
    rafCap: '60 FPS (14.5 ms)',
    asciiBlit: 'ctx.fillText / ячейка',
    irises: 24,
    skins: 15,
    emotions: 12,
    presets: 12,
    notes: 'Самый компактный v4 WASM (217.1 KB), богатейшие палитры (+4 радужки, +2 тёмные кожи, 8 фонов), HelpModal, единый eye_step_and_render. Минусы: 1/a^0.92 ореол, нет --stdin-json в CLI, медленнее на Pixel 320×180, кап 60 FPS.',
  },
  {
    id: '180-frames',
    dir: '180-frames-best-eye/',
    category: 'rust-wasm',
    stack: 'Rust C-ABI (0 deps, 3 unsafe в core) + React 19 / Vite 7',
    rustLoc: 8473,
    tsLoc: 6347,
    wasmKB: 194.9,
    distKB: 661.1,
    gzipKB: 221.02,
    tests: '9/9 ok',
    buildStatus: 'ok',
    rafCap: 'До ~260 Hz (3.8 ms)',
    asciiBlit: 'Rust GlyphAtlas + 1× putImageData',
    irises: 15,
    skins: 7,
    emotions: 11,
    presets: 16,
    notes: 'Переименован из 2nd-best-eye-v3-1st-try (e33ceef). Единственный без капа 60 FPS, с Rust-атласом глифов, фиксом departing_exit_tau, is_preview, e.code (RU/EN), параболической кошачьей щелью и 16 пресетами. Но нет Feminine из 3d-best-eye, нет сердца и SkinAdjust.',
  },
  {
    id: '5th-v4',
    dir: '5th-best-eye-v4-2nd-try/',
    category: 'rust-wasm',
    stack: 'Rust wasm-bindgen + serde_json (0 unsafe) + React 19',
    rustLoc: 12292,
    tsLoc: 4660,
    wasmKB: 521.2,
    distKB: 1120.89,
    gzipKB: 389.01,
    tests: '9/9 ok',
    buildStatus: 'ok',
    rafCap: '60 FPS (14.5 ms, хоть UI clamp 120)',
    asciiBlit: 'ctx.fillText / ячейка',
    irises: 22,
    skins: 13,
    emotions: 12,
    presets: 13,
    notes: 'Высокая точность переноса, CLI --dump-ppm и --benchmark, аккуратный postMessage RPC (ok/error). Минусы: самый тяжёлый бандл (1.12 MB, init 43.8 ms) из-за wasm-bindgen+serde_json+thin LTO, урезан behavior.rs (263 LOC), нет защиты sstep(a,a,x).',
  },
  {
    id: '1st-v3',
    dir: '1st-best-eye-v3-1st-try/',
    category: 'rust-wasm',
    stack: 'Rust C-ABI (0 deps, 2 unsafe в core) + React 19 / Vite 7',
    rustLoc: 11963,
    tsLoc: 5392,
    wasmKB: 242.2,
    distKB: 700.75,
    gzipKB: 237.81,
    tests: '13/13 ok',
    buildStatus: 'ok',
    rafCap: 'Нет в rAF, но UI врёт ≤60',
    asciiBlit: 'ctx.fillText / ячейка',
    irises: 15,
    skins: 9,
    emotions: 12,
    presets: 10,
    notes: 'Хорошая модульность (anatomy/*, renderer/*) и 13 тестов. Но слабее визуально: Masculine из best-eye (без брови), Feminine из second-best-eye, нет double_blink/typing/near_focus, нет window.__UNCANNY_EYE__ (использует window.uncannyEye).',
  },
  {
    id: '3d-v4',
    dir: '3d-best-eye-v4-2nd-try/',
    category: 'rust-wasm',
    stack: 'Rust wasm-bindgen + serde + crossterm CLI + React 19',
    rustLoc: 10781,
    tsLoc: 3798,
    wasmKB: 504.0,
    distKB: null,
    gzipKB: null,
    tests: '9/9 ok (Rust)',
    buildStatus: 'broken',
    rafCap: 'Без капа в rAF',
    asciiBlit: 'ctx.fillText / ячейка',
    irises: 22,
    skins: 15,
    emotions: 12,
    presets: 8,
    notes: 'СЛОМАНА веб-сборка из коробки: .gitignore содержит pkg/, из-за чего отсутствует src/wasm/pkg/eye_wasm.js (TS2307). Урезаны animation/behavior (476 LOC, нет REM/микросаккад/typing), скрытый кламп cols≤260. Плюс: удобный верхний переключатель профилей и crossterm CLI.',
  },
  {
    id: 'root',
    dir: './ (корень, src/)',
    category: 'legacy-root',
    stack: 'TypeScript + React 19 + Vite 7 (коммит 93f7f20)',
    rustLoc: 0,
    tsLoc: 6813,
    wasmKB: null,
    distKB: 486.36,
    gzipKB: 143.86,
    tests: 'нет',
    buildStatus: 'ok',
    rafCap: '60 FPS (15 ms, баг 2× dt!)',
    asciiBlit: 'ctx.fillText / ячейка',
    irises: '—',
    skins: '—',
    emotions: 14,
    presets: '—',
    notes: 'Не указан в таблице README.md (только в CLOUD_AGENT_TASK.md). Ранняя версия Interactive Terminal Eye (только Entity, без человеческих профилей).',
  },
  {
    id: 'eye-py',
    dir: 'src/assets/eye.py',
    category: 'python-cli',
    stack: 'Python 3 stdlib (0 зависимостей, 880 LOC, 44 KB)',
    rustLoc: 0,
    tsLoc: 0,
    wasmKB: null,
    distKB: 44,
    gzipKB: null,
    tests: 'нет',
    buildStatus: 'standalone',
    rafCap: 'CLI таймер',
    asciiBlit: 'ANSI stdout',
    irises: '—',
    skins: '—',
    emotions: 14,
    presets: '—',
    notes: 'Содержит 3 доп. эмоции (curiosity, suspicion, awe), стили genome/signal/symbolic/geometric/hybrid, третье веко (клавиша n) и --stdin-json. Источник для Rust CLI.',
  },
  {
    id: 'ts-best',
    dir: 'legacy/best-eye/ (cfa1788)',
    category: 'legacy-ts',
    stack: 'TypeScript + React 19 (оригинал v1, 5 копий в v4/legacy)',
    rustLoc: 0,
    tsLoc: 12920,
    wasmKB: null,
    distKB: 491.56,
    gzipKB: 152.64,
    tests: 'нет',
    buildStatus: 'ok',
    rafCap: '60 FPS',
    asciiBlit: 'ctx.fillText / ячейка',
    irises: 14,
    skins: 7,
    emotions: 11,
    presets: 13,
    notes: 'Эталон Entity, визуального стиля Dashboard (#060709 + #d8b87c, правый rail 62px), GazePad и автосортировки глифов. Все 5 копий в v4/legacy побайтно идентичны cfa1788.',
  },
  {
    id: 'ts-second',
    dir: 'legacy/second-best-eye/ (cfa1788)',
    category: 'legacy-ts',
    stack: 'TypeScript + React 19 (оригинал v2, 5 копий в v4/legacy)',
    rustLoc: 0,
    tsLoc: 10877,
    wasmKB: null,
    distKB: 449.21,
    gzipKB: 139.73,
    tests: 'нет',
    buildStatus: 'ok',
    rafCap: '60 FPS',
    asciiBlit: 'ctx.fillText / ячейка',
    irises: 12,
    skins: 6,
    emotions: 11,
    presets: 12,
    notes: 'Эталон Masculine (кубический Безье-риг Hunter Eye, скульптурная бровь, радужка steel). В оригинале был мелкий тёмный стык на нижней ватерлинии — исправлен в 1st-v4.',
  },
  {
    id: 'ts-3d',
    dir: 'legacy/3d-best-eye/ (cfa1788)',
    category: 'legacy-ts',
    stack: 'TypeScript + React 19 (оригинал v3, 5 копий в v4/legacy)',
    rustLoc: 0,
    tsLoc: 11348,
    wasmKB: null,
    distKB: 458.78,
    gzipKB: 145.37,
    tests: 'нет',
    buildStatus: 'ok',
    rafCap: '60 FPS',
    asciiBlit: 'ctx.fillText / ячейка',
    irises: 22,
    skins: 8,
    emotions: 11,
    presets: 12,
    notes: 'Эталон Feminine (betaArch/shapedArch, 11×5 перьевых пучков ресниц, 3-зонная радужка cerulean-aria, стрелка, aegyo-sal), CliDrawer и памяти профилей.',
  },
];

export type CriterionKey = 'visual' | 'perf' | 'anatomy' | 'anim' | 'features' | 'ux' | 'arch';

export const CRITERIA: { key: CriterionKey; label: string; defaultWeight: number }[] = [
  { key: 'visual', label: 'Визуальное качество', defaultWeight: 30 },
  { key: 'perf', label: 'Производительность', defaultWeight: 20 },
  { key: 'anatomy', label: 'Анатомия и рендер', defaultWeight: 15 },
  { key: 'anim', label: 'Анимация и поведение', defaultWeight: 15 },
  { key: 'features', label: 'Полнота функций', defaultWeight: 10 },
  { key: 'ux', label: 'UI/UX и удобство', defaultWeight: 5 },
  { key: 'arch', label: 'Архитектура и код', defaultWeight: 5 },
];

export interface ScoredProject {
  id: string;
  name: string;
  scores: Record<CriterionKey, number>; // 0..10
  verdict: string;
}

export const SCORED_PROJECTS: ScoredProject[] = [
  {
    id: '1st-v4',
    name: '1st-best-eye-v4-2nd-try',
    scores: { visual: 9.6, perf: 7.4, anatomy: 9.5, anim: 9.0, features: 9.4, ux: 9.2, arch: 9.3 },
    verdict: 'Лучшая база для объединения: эталонный визуал всех 3 моделей, 0 unsafe в core, но урезан капом 60 FPS и fillText.',
  },
  {
    id: '4th-v4',
    name: '4th-best-eye-v4-2nd-try',
    scores: { visual: 9.3, perf: 7.9, anatomy: 9.2, anim: 9.2, features: 9.1, ux: 9.0, arch: 8.6 },
    verdict: 'Сильнейший конкурент: лучший Pixel 320×180 среди v4 (Masc/Entity), бархатное сердце, preview-эмоции; нет защиты sstep и Ovoid.',
  },
  {
    id: '2nd-v4',
    name: '2nd-best-eye-v4-2nd-try',
    scores: { visual: 9.1, perf: 7.1, anatomy: 9.0, anim: 9.0, features: 9.3, ux: 9.3, arch: 9.1 },
    verdict: 'Лучший каталог палитр (24 радужки, 15 кож, 8 фонов), компактный WASM 217 KB и HelpModal; слабее CLI и скорость Pixel.',
  },
  {
    id: '180-frames',
    name: '180-frames-best-eye',
    scores: { visual: 7.9, perf: 9.4, anatomy: 8.1, anim: 9.5, features: 8.2, ux: 8.6, arch: 8.9 },
    verdict: 'Чемпион плавности в браузере и качества фиксов (rAF без капа, Rust-атлас, exit_tau, e.code, кошачья щель), но старая Feminine и нет ♥.',
  },
  {
    id: '5th-v4',
    name: '5th-best-eye-v4-2nd-try',
    scores: { visual: 9.2, perf: 7.3, anatomy: 9.1, anim: 7.6, features: 9.0, ux: 9.1, arch: 8.0 },
    verdict: 'Точный порт и --dump-ppm, но тяжёлый WASM (521 KB, dist 1.12 MB, init 43.8 ms) и урезанный behavior.rs.',
  },
  {
    id: '1st-v3',
    name: '1st-best-eye-v3-1st-try',
    scores: { visual: 7.2, perf: 6.8, anatomy: 7.8, anim: 7.9, features: 7.8, ux: 8.5, arch: 8.8 },
    verdict: 'Чистая модульность и 13 тестов, но слабее обе человеческие модели (нет 3d-fem и v2-masc) и нет __UNCANNY_EYE__.',
  },
  {
    id: '3d-v4',
    name: '3d-best-eye-v4-2nd-try',
    scores: { visual: 8.8, perf: 6.6, anatomy: 8.5, anim: 6.0, features: 8.0, ux: 8.9, arch: 5.8 },
    verdict: 'Не собирается из коробки (потерян src/wasm/pkg/eye_wasm.js), сильно урезана анимация (476 LOC), скрытый кламп 260 px.',
  },
  {
    id: 'ts-3d',
    name: 'legacy/3d-best-eye (TS)',
    scores: { visual: 8.9, perf: 4.5, anatomy: 8.4, anim: 7.8, features: 7.4, ux: 8.2, arch: 7.2 },
    verdict: 'Исходный эталон Feminine и CliDrawer; в 3.3–3.7× медленнее unified-rust WASM.',
  },
  {
    id: 'ts-best',
    name: 'legacy/best-eye (TS)',
    scores: { visual: 8.3, perf: 4.2, anatomy: 8.0, anim: 8.2, features: 7.8, ux: 9.2, arch: 7.5 },
    verdict: 'Исходный эталон Entity и дизайна Dashboard (#060709 / #d8b87c).',
  },
  {
    id: 'ts-second',
    name: 'legacy/second-best-eye (TS)',
    scores: { visual: 8.2, perf: 5.4, anatomy: 8.0, anim: 8.0, features: 7.2, ux: 7.9, arch: 7.2 },
    verdict: 'Исходный эталон Masculine Hunter Eye.',
  },
  {
    id: 'root',
    name: 'root ./src (Terminal Eye)',
    scores: { visual: 5.8, perf: 5.0, anatomy: 5.5, anim: 6.8, features: 5.8, ux: 6.0, arch: 6.2 },
    verdict: 'Ранний прототип (только Entity, баг 2× замедления dt на 120 Гц), содержит eye.py (14 эмоций).',
  },
];

export interface MatrixRow {
  component: string;
  source: string;
  combined?: string;
  why: string;
  reused: string;
}

export const COMPONENT_MATRIX: MatrixRow[] = [
  { component: 'Masculine (мужской глаз)', source: '1st-v4 ← second-best-eye', why: 'Точный Безье-риг Hunter Eye и бровь; убран тёмный стык ватерлинии и смягчена виньетка (PSNR 85.19 dB).', reused: 'build_masculine_rig, brow_coverage_at, shade_masculine_sample' },
  { component: 'Feminine (женский глаз)', source: '1st-v4 ← 3d-best-eye', why: 'Намного выразительнее v2: 11×5 перьевых пучков ресниц, стрелка, aegyo-sal, 3-зонная радужка cerulean-aria.', reused: 'feminine_aperture_at, fem_lashes, shade_feminine_sample' },
  { component: 'Entity (сущность)', source: '1st-v4 ← best-eye', why: 'Мантия 30/15 складок, 256-LUT, 34 папиллы, 116 ресничек, 16 био-нитей, 58 спор, богатая склера в Rage.', reused: 'shade_entity_sample + пре-штамп papilla_cov (0 потерь)' },
  { component: 'Зрачок: кошачья щель', source: '180-frames', combined: '1st-v4', why: 'Параболическая линза |u/rx|^p + (v/ry)^2 даёт бархатную талию и острые кончики; суперэллипс 1st-v4 сохранён тумблером.', reused: 'pupil_field_ex + Expressive (8 форм зрачка)' },
  { component: 'Зрачок: сердце (♥)', source: '1st-v4', combined: '4th-v4', why: 'Симметричный 2D SDF sd_heart с 7 настройками + слайдер бархатного тёмного контура из 4th-v4 (darkRim).', reused: 'sd_heart, blend_heart_pupil, HeartPupilConfig' },
  { component: 'Радужка и LUT', source: '1st-v4 (v1/v2/v3)', why: '128×128 LUT крипт/вкраплений, 3-зонная каустика Feminine, волокнистый Masculine, тапетум Entity.', reused: 'AnatomyAssets::sample_iris_lut, шейдеры радужек' },
  { component: 'Шейдер и математика', source: '1st-v4 + 4th-v4', combined: 'unified FastFloat', why: '0 unsafe (#![forbid(unsafe_code)]), early-out по r², отказ от WASM libm, ленивый ANSI-мирроринг, MAE ≤ 0.0004/255.', reused: 'renderer.rs, math.rs (FastFloat), pre-dither void guard' },
  { component: 'Вывод ASCII / Pixel', source: '180-frames', combined: 'WebGL2 Blitter', why: '0 вызовов fillText: WebGL2 R8-атлас глифов + автофолбэк на Rust composite_ascii (u32, 1.31 ms vs 3.06 ms).', reused: 'glyphAtlas.ts, GlyphAtlas, webglBlitter.ts' },
  { component: 'Цикл кадров (180 FPS)', source: '180-frames', why: 'Снят жёсткий кап 14.5 ms (60 FPS), корректный dt на 120/144/180/240 Гц, раздельные rAF FPS / Core FPS / p95.', reused: 'EyeCanvas.tsx + опциональный лимит и адаптивный HD' },
  { component: 'Анимация и поведение', source: '1st-v4', combined: '180-frames', why: 'Полный движок (1 115 LOC): саккады, микросаккады, REM, слёзы, double_blink, typing, near_focus, hippus, Mulberry32.', reused: 'animation.rs, behavior.rs' },
  { component: 'Эмоции (12 состояний)', source: '1st-v4', combined: '180-frames + 4th-v4', why: 'Добавлен фикс departing_exit_tau, безопасный hover-preview (без freeze на Shock) и защита hold_timer при смене слайдеров.', reused: 'emotions.rs (set_emotion_ex, set_preview, snap)' },
  { component: 'Dashboard и стили', source: '1st-v4 ← best-eye', combined: '3d-v4 + 2nd-v4', why: 'Сохранён оригинальный обсидиан #060709 + золото #d8b87c и rail 62px; добавлены быстрый свитчер 3d-v4 и HelpModal 2nd-v4.', reused: 'App.tsx, Inspector.tsx, ui.tsx, index.css, HelpModal.tsx' },
  { component: 'Контролы и ввод', source: '1st-v4 + 180-frames', why: 'GazePad, EyeThumbnail, CliDrawer (Tab + история), горячие клавиши e.code (RU/EN), wheel passive:false, 2× клик без poke.', reused: 'GazePad.tsx, CliDrawer.tsx, EyeThumbnail.tsx' },
  { component: 'Палитры, кожа и фоны', source: '1st-v4 + 2nd-v4 + 180-frames', why: 'Объединение без дублей: 27 радужек, 16 оттенков кожи (+ SkinAdjust HSL/Temp + свои скины), 6 мантий, 8 фонов (+ custom hex).', reused: 'palettes.rs, catalog.ts, resolve_skin_palette' },
  { component: 'Пресеты и конфиг', source: '1st-v4 + 180-frames', why: '18 встроенных образов + пользовательские в localStorage, память profileIris/profileSkin, алиасы старых ключей, защита NaN.', reused: 'storage.ts, catalog.ts (BUILTIN_PRESETS)' },
  { component: 'API и Rust CLI', source: '1st-v4 + 5th-v4 + 180-frames', combined: '1st-v3 + 4th-v4', why: 'window.__UNCANNY_EYE__ + алиас window.uncannyEye, postMessage RPC (ok/error), exportDiffANSI, CLI --bench, --dump-ppm, --stdin-json.', reused: 'wasmBridge.ts, uncanny-eye-cli/src/main.rs' },
];

export interface BenchEntry {
  project: string;
  highlight?: boolean;
  note?: string;
  asciiEnt: number | null;
  asciiMasc: number | null;
  asciiFem: number | null;
  pix2Ent: number | null;
  pix2Masc: number | null;
  pix2Fem: number | null;
  pix3Ent: number | null;
  pix3Masc: number | null;
  pix3Fem: number | null;
  initMs: number | null;
  memMB: number | null;
}

// All values are average frame time in milliseconds (lower = faster; 180 FPS = 5.56 ms).
export const BENCHMARKS: BenchEntry[] = [
  { project: 'unified-rust (WASM)', highlight: true, note: 'universal wasm32', asciiEnt: 2.39, asciiMasc: 1.57, asciiFem: 1.79, pix2Ent: 5.67, pix2Masc: 3.44, pix2Fem: 4.61, pix3Ent: 11.68, pix3Masc: 7.48, pix3Fem: 10.01, initMs: 12.29, memMB: 8.56 },
  { project: 'unified-rust (Native)', highlight: true, note: 'eye-cli --release', asciiEnt: 2.08, asciiMasc: 1.28, asciiFem: 1.58, pix2Ent: 5.16, pix2Masc: 2.91, pix2Fem: 4.03, pix3Ent: 10.32, pix3Masc: 6.49, pix3Fem: 8.45, initMs: null, memMB: null },
  { project: '180-frames', note: 'Fem = проще (v2)', asciiEnt: 4.26, asciiMasc: 2.20, asciiFem: 2.22, pix2Ent: 9.69, pix2Masc: 5.14, pix2Fem: 5.38, pix3Ent: 21.15, pix3Masc: 11.40, pix3Fem: 11.71, initMs: 19.84, memMB: 8.75 },
  { project: '1st-v4', note: 'база сборки', asciiEnt: 3.24, asciiMasc: 2.26, asciiFem: 3.27, pix2Ent: 8.32, pix2Masc: 5.83, pix2Fem: 8.30, pix3Ent: 17.46, pix3Masc: 12.48, pix3Fem: 14.55, initMs: 19.78, memMB: 4.00 },
  { project: '4th-v4', asciiEnt: 3.83, asciiMasc: 2.01, asciiFem: 2.87, pix2Ent: 8.39, pix2Masc: 4.65, pix2Fem: 8.01, pix3Ent: 14.05, pix3Masc: 9.40, pix3Fem: 16.13, initMs: 23.46, memMB: 4.13 },
  { project: '5th-v4', note: 'wasm-bindgen', asciiEnt: 3.19, asciiMasc: 1.96, asciiFem: 2.84, pix2Ent: 8.30, pix2Masc: 5.13, pix2Fem: 7.85, pix3Ent: 16.60, pix3Masc: 10.87, pix3Fem: 17.12, initMs: 43.84, memMB: 4.31 },
  { project: '2nd-v4', asciiEnt: 3.34, asciiMasc: 2.54, asciiFem: 3.08, pix2Ent: 8.42, pix2Masc: 7.25, pix2Fem: 8.84, pix3Ent: 18.94, pix3Masc: 15.62, pix3Fem: 17.25, initMs: 21.67, memMB: 4.13 },
  { project: '3d-v4*', note: 'shim; 320→260px!', asciiEnt: 3.61, asciiMasc: 2.42, asciiFem: 3.43, pix2Ent: 8.20, pix2Masc: 6.04, pix2Fem: 8.95, pix3Ent: 15.79, pix3Masc: 9.46, pix3Fem: 16.88, initMs: 10.15, memMB: 3.19 },
  { project: '1st-v3', note: 'Masc v1 / Fem v2', asciiEnt: 4.31, asciiMasc: 2.85, asciiFem: 2.96, pix2Ent: 11.58, pix2Masc: 7.07, pix2Fem: 7.11, pix3Ent: 22.28, pix3Masc: 13.91, pix3Fem: 14.46, initMs: 9.57, memMB: 3.63 },
  { project: 'TS оригиналы (v1/v2/v3)', note: 'best / 2nd / 3d', asciiEnt: 7.56, asciiMasc: 4.41, asciiFem: 5.91, pix2Ent: 19.58, pix2Masc: 8.77, pix2Fem: 17.36, pix3Ent: 37.29, pix3Masc: 19.51, pix3Fem: 37.61, initMs: null, memMB: null },
];

export const FIDELITY_ROWS = [
  { scene: 'Masculine · Neutral (320×180)', mae: '0.0002 / 255', psnr: '85.19 dB', sim: '99.9999%', maxD: 1 },
  { scene: 'Masculine · Rage (суперэллипс)', mae: '0.0003 / 255', psnr: '83.97 dB', sim: '99.9999%', maxD: 1 },
  { scene: 'Entity · Neutral (320×180)', mae: '0.0003 / 255', psnr: '82.87 dB', sim: '99.9999%', maxD: 1 },
  { scene: 'Feminine · Heart (luminous)', mae: '0.0004 / 255', psnr: '82.44 dB', sim: '99.9998%', maxD: 1 },
  { scene: 'Feminine · Neutral (320×180)', mae: '0.0004 / 255', psnr: '78.63 dB', sim: '99.9998%', maxD: 7 },
];

export const RISKS_AND_QUESTIONS = [
  {
    title: 'Потолок 180 FPS в Pixel 320×180 и Pixel HD (520×320)',
    severity: 'medium',
    detail: 'В ASCII 160×50 (418–638 FPS) и Pixel 200×120 (177–290 FPS; с +simd128 Entity 183 FPS) цель 180 FPS достигнута даже на 1 ядре Xeon 2.6 GHz. В Pixel 320×180 один поток WASM даёт 86–134 FPS (native 97–154 FPS). Для стабильных 180 FPS на 320×180–520×320 без адаптивного скейла потребуется перенос самого шейдера в WebGL2 GLSL/WGSL или многопоточный WASM (SharedArrayBuffer + COOP/COEP, который не работает с file://).',
  },
  {
    title: 'Размер WASM: 383.8 KB vs 315.6 KB (1st-v4) и 194.9 KB (180-frames)',
    severity: 'low',
    detail: 'Прирост +68 KB к 1st-v4 связан с инлайнингом полиномов FastFloat и добавлением GlyphAtlas/палитр. При этом это всё ещё на 120–137 KB меньше, чем wasm-bindgen сборки 3d-v4 (504 KB) и 5th-v4 (521 KB). При желании можно прогнать wasm-opt -O3.',
  },
  {
    title: 'Несовместимость старого 3d-v4 и дубликаты legacy/',
    severity: 'high',
    detail: 'В 3d-best-eye-v4-2nd-try/.gitignore строка pkg/ исключила src/wasm/pkg/eye_wasm.js — сборка падает с TS2307. В 5 папках v4 лежат 20 побайтно идентичных копий legacy/ (все 7 исходных папок оставлены нетронутыми).',
  },
  {
    title: 'Публикация в GitHub (push / PR)',
    severity: 'high',
    detail: 'В текущей песочнице нет токена/учётных данных GitHub (GH_TOKEN/GITHUB_TOKEN отсутствуют), поэтому клонирование выполнено только на чтение. Локальная ветка feat/unified-rust-audit с изолированной папкой unified-rust/ подготовлена без изменения main; push и открытие PR нужно выполнить из среды с доступом к репозиторию.',
  },
  {
    title: 'Вопросы для согласования перед финальным этапом',
    severity: 'info',
    detail: '1) Оставить по умолчанию кошачью линзу 180-frames или тонкий суперэллипс 1st-v4? (Оба доступны тумблером.) 2) Какой контур сердца ♥ по умолчанию: светящийся 1st-v4 (0%) или бархатный 4th-v4 (95%)? 3) Переносить ли из раннего eye.py 3 эмоции (curiosity, suspicion, awe), стили genome/signal и опциональное третье веко для Entity? 4) Нужен ли полный GPU-порт шейдера (WebGL2/WGSL) ради 180 FPS в Pixel HD 520×320+ и включение +simd128 по умолчанию?',
  },
];
