# UNCANNY EYE 4.0 — Unified Rust/WASM Edition

Единый процедурный интерактивный глаз, объединяющий три самостоятельные реализации из репозитория [`zorander08/eyesimulation`](https://github.com/zorander08/eyesimulation) (`best-eye/`, `second-best-eye/`, `3d-best-eye/`) и раннюю терминальную версию (`src/assets/eye.py`), с переносом всей логики симуляции, геометрии, эмоций и рендеринга на **Rust** (WebAssembly для браузера + нативный CLI для терминала).

## Распределение визуальных моделей (источники)

| Компонент | Источник | Что перенесено |
|---|---|---|
| **Masculine** (мужской глаз) | `second-best-eye/` (v2) | Точный кубический Безье-риг (`build_masculine_rig`), `brow_coverage_at`, `IRIS_R_MASC = 0.46`, `iris_y_offset = -0.105`, пронзительная волокнистая радужка, наклонный изогнутый оконный блик 10:15 + нижний блик 4:30, короткие сужающиеся ресницы, скульптурная бровь. Дополнительно устранён артефакт стыка нижнего края радужки с ватерлинией и смягчена виньетка. |
| **Feminine** (женский глаз) | `3d-best-eye/` (v3) | Точная геометрия `feminine_curves` (`beta_arch` + `shaped_arch`), `IRIS_R_FEM = 0.50`, `iris_oval = 1.04`, 11×5 верхних и 8×2 нижних перьевых пучков ресниц, трёхзонная драгоценная радужка с нижней каустикой, лепестками, микроискрами и средним кольцом, многослойные роговичные блики, каллиграфическая верхняя стрелка, мягкая двойная складка, aegyo-sal и слёзы. |
| **Entity** (организм) | `best-eye/` + `second-best-eye/` | Самостоятельная нечеловеческая сущность: скульптурная мышечная мантия с 30/15 радиальными складками, 256-точечный LUT контура, 34 сенсорные папиллы, 116 ресничек, 16 дрейфующих био-нитей с инерцией взгляда, 58 спор, 128×128 LUT крипт/вкраплений, кольца сокращения, тапетум, без третьего века, 6 собственных органических палитр. |
| **Визуальный стиль Dashboard** | `best-eye/` (v1) | Обсидиановый фон `#060709`, полупрозрачная панель `#0a0c10/94`, акцент шампань-золото `#d8b87c`, закреплённая справа вертикальная панель иконок (`62px`), верхний HUD-бейдж с пульсирующим индикатором, быстрый переключатель `ASCII / PIXEL`, мобильная шторка. |
| **Функциональность Dashboard** | Лучшее из всех трёх | `GazePad` и ленивые кэшируемые превью `EyeThumbnail` (v1), `PixelSubMode` (`Half-Block ▀▄` + `HD Smooth` с адаптивным AA, v1), интерактивная консоль `CliDrawer` с историей, Tab-дополнением и слежением за набором (v3), независимая память `profileIris`/`profileSkin` (v3), 7 логических вкладок. |
| **Система оттенков кожи** | `best-eye/` + `3d-best-eye/` + расширение | 14 пресетов (включая **фарфорово-белый**, **глубокий почти чёрный** и **стилизованный оникс-чёрный**), регулировка **Hue / Brightness / Saturation / Temperature** в реальном времени и сохранение собственных оттенков в `localStorage`. Модификации затрагивают **только кожу и веки** — склера, радужка и зрачок не окрашиваются. |
| **Терминальный CLI** | `src/assets/eye.py` → Rust | Переписан на Rust (`uncanny-eye-cli`) без внешних зависимостей поверх `uncanny-eye-core`: `--once`, diff-ANSI анимация, `--stdin-cmd`, выбор анатомии, эмоции, стиля, цвета, палитр и `--seed`. |

## Новые и улучшенные возможности

1. **Узкий вертикальный зрачок при Rage** — плавно сужается в тонкую кошачью щель за счёт реальной геометрии суперэллипса на **всех трёх** профилях (`Entity`, `Masculine`, `Feminine`). Регулируется интенсивностью эмоции и ползунком `Сужение щели при Rage`.
2. **Усиленное расширение зрачка при Love / Affection** — расширение до `94%` радиуса радужки (`loveDilationMax`, `loveDilationStrength`), строго ограниченное внутри радужки, с чистой склерой без воспалённой красноты и мягкими бликами.
3. **Новая эмоция `Strongly in Love` (Сильная влюблённость)** — настоящий симметричный 2D SDF сердцевидного зрачка (`sd_heart`, Inigo Quilez) непосредственно внутри радужки с плавным морфингом из круглого зрачка, пульсацией, свечением и мягким ореолом. Доступны все 7 настроек (`вкл/выкл`, `размер`, `цвет`, `интенсивность`, `свечение`, `скорость пульсации`, `выраженность пульсации`). Работает в **Pixel RGB** и **ASCII** (`♥` / `♡` / `@` / `#`).
4. **9 режимов рендеринга × 10 цветовых систем** — `Classic ASCII`, `Dense ASCII`, `Punctuation`, `Extended Symbols`, `Alphanumeric`, `Etching / Hatching`, `Custom Glyphs`, `Full Color ASCII`, `Pixel RGB` (`Half-Block ▀▄` и `HD Smooth`), заливки `void / veil / solid`, 7 фонов (включая `studio-halo`).
5. **Детерминированность** — единый PRNG Mulberry32 (`seed`, по умолчанию `1977`) в Rust гарантирует воспроизводимость саккад, морганий и рендера.

## Архитектура Cargo Workspace

```text
Cargo.toml
├── crates/
│   ├── uncanny-eye-core/     # Чистая Rust-библиотека (0 внешних крейтов, 0 unsafe)
│   │   ├── src/
│   │   │   ├── math.rs       # Математика, шум, Bayer 4×4, Rng, RGB↔HSL, sd_heart
│   │   │   ├── types.rs      # Перечисления, EmotionProfile, EyePose, RenderView
│   │   │   ├── config.rs     # EyeConfig, AnatomyParams, SkinAdjust, HeartPupilConfig
│   │   │   ├── palettes.rs   # 22 радужки, 6 организмов, 14 кож, 10 цветовых систем
│   │   │   ├── emotions.rs   # 12 эмоций и асимметричный EmotionEngine
│   │   │   ├── anatomy.rs    # Риги Masculine/Feminine/Entity, pupil_field, 128×128 LUT
│   │   │   ├── behavior.rs   # 6 режимов поведения, саккады, моргания, REM
│   │   │   ├── animation.rs  # Пружины взгляда, веки, рефлекс зрачка, физика слёз
│   │   │   ├── glyphs.rs     # 9 режимов глифов, custom-компилятор, сердце в ASCII
│   │   │   ├── renderer.rs   # Zero-alloc буферы, шейдеры 3 моделей, Text/ANSI/Diff
│   │   │   ├── presets.rs    # 12 встроенных пресетов
│   │   │   └── engine.rs     # EyeEngine + парсер CLI-команд
│   │   └── tests/engine_tests.rs
│   ├── uncanny-eye-wasm/     # C-ABI cdylib -> wasm32-unknown-unknown (0 крейтов)
│   └── uncanny-eye-cli/      # Нативный терминальный бинарник (0 крейтов)
├── scripts/build-wasm.sh     # Сборка release WASM и упаковка в src/wasm/
├── src/                      # Тонкая React 19 + Tailwind 4 UI-оболочка (без логики симуляции)
│   ├── wasm/uncanny_eye_wasm_bytes.ts
│   ├── eye/                  # Каталог метаданных, storage, wasmBridge (EyeController + API)
│   └── components/           # EyeCanvas, EyeThumbnail, Inspector, CliDrawer, ApiModal, GazePad
├── legacy/                   # Сохранённые исходники best-eye, second-best-eye, 3d-best-eye, root-src
└── docs/refs/                # Контрольные PNG до/после (оригиналы и Rust WASM)
```

### Почему выбран Rust → WASM (C-ABI, inline base64) + тонкая React-оболочка

- **Нулевые внешние зависимости в Rust** — сборка `uncanny-eye-core`, `uncanny-eye-wasm` и `uncanny-eye-cli` полностью автономна, детерминирована и занимает ~3 секунды.
- **Один офлайн-файл `dist/index.html`** — `vite-plugin-singlefile` встраивает base64-модуль WASM (без `fetch()`), благодаря чему приложение работает без интернета и по `file://`.
- **Минимальный JS-слой** — TypeScript отвечает только за отображение UI, `localStorage` и вывод готовых буферов `Uint8ClampedArray` / `Uint32Array` в Canvas2D; вся математика, анатомия, эмоции и шейдинг исполняются в Rust/WASM.

## Сборка, запуск и тестирование

### Требования
- Rust (`rustup target add wasm32-unknown-unknown`, компоненты `rustfmt`, `clippy`)
- Node.js 20+ и npm

### Сборка Rust, WASM и браузерного бандла
```bash
# 1. Проверка форматирования, линтера и тестов Rust
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace

# 2. Сборка WASM и генерация src/wasm/uncanny_eye_wasm_bytes.ts
./scripts/build-wasm.sh

# 3. Установка JS-зависимостей и сборка одного файла dist/index.html
npm install
npx tsc --noEmit
npm run build
```

### Запуск в режиме разработки и CLI
```bash
# Веб-версия (Vite dev server)
npm run dev

# Нативный Rust CLI
cargo build --release -p uncanny-eye-cli
./target/release/uncanny-eye --help
./target/release/uncanny-eye --anatomy feminine --emotion strongly-in-love --style pixel --once
./target/release/uncanny-eye --anatomy masculine --emotion rage --style ascii --color amber
```

## API для внешних AI-агентов (`window.__UNCANNY_EYE__` v4.0)

Обратно совместимо с API v3.0 из `best-eye/` + поддерживает `window.postMessage({ source: 'uncanny-eye-agent', id, method, args })`:

```js
const eye = window.__UNCANNY_EYE__;
eye.setAnatomy('masculine'); // 'entity' | 'masculine' | 'feminine'
eye.setEmotion('strongly-in-love', 1.0);
eye.setHeartPupil({ enabled: true, size: 0.6, color: '#ff4c94', intensity: 1.0, glow: 1.2, pulseSpeed: 1.3, pulseAmount: 0.7 });
eye.setRageSlit(1.1);
eye.setLoveDilation({ max: 0.9, strength: 1.2 });
eye.setSkin('stylized-black');
eye.setSkinAdjust({ hue: 0, brightness: 0.05, saturation: 0, temperature: -0.2 });
eye.setRenderMode('extended');
eye.setPixelOptions({ mode: 'hd', smoothing: true, grid: false });
eye.lookAt(0.3, -0.1, 2.0);
eye.blink({ double: true });
eye.setSeed(1977);
eye.getTelemetry();
eye.exportANSI('truecolor');
eye.exportText();
```

## Результаты измерений производительности

Фактические замеры (Node.js V8, 5 прогревочных кадров + среднее по 20 кадрам, разрешение **320×200 = 64 000 пикселей**, Pixel Half-Block TrueColor):

| Профиль | Оригинальный TS/JS (мс/кадр) | Rust → WASM (мс/кадр) | Ускорение |
|---|---:|---:|---:|
| **Masculine** (`second-best-eye` vs Rust) | 34.69 ms (29 FPS) | **19.05 ms (53 FPS)** | **1.82×** |
| **Feminine** (`3d-best-eye` vs Rust) | 66.74 ms (15 FPS) | **26.23 ms (38 FPS)** | **2.54×** |
| **Entity** (`best-eye` vs Rust) | 128.90 ms (8 FPS) | **26.95 ms (37 FPS)** | **4.78×** |

### Размеры собранных артефактов
- `target/wasm32-unknown-unknown/release/uncanny_eye_wasm.wasm`: **323 224 B (315.6 KB)**
- `dist/index.html` (единый офлайн-файл со встроенным WASM, React 19, Tailwind 4, иконками): **838.61 kB** (**291.07 kB gzip**)
- `target/release/uncanny-eye` (нативный Rust CLI): **693 KB**

## Контрольные изображения

В папке `docs/refs/` сохранены фактические рендеры до и после переноса:
- Оригиналы: `orig_second_masculine.png`, `orig_3d_feminine.png`, `orig_best_entity.png`
- Rust WASM: `rust_masc_neutral.png`, `rust_fem_neutral.png`, `rust_ent_neutral.png`, а также `sheet_emotions_8.png` (Masculine/Feminine × Neutral/Rage/Love/Strongly in Love) и `sheet_entity_skins_6.png` (Entity Neutral/Rage, `porcelain-white`, `stylized-black`, `deep-obsidian`, `sadness`).
