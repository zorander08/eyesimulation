# UNCANNY EYE v4.0 — Unified Rust/WASM Edition

Единый продукт, объединивший три самостоятельные реализации процедурного глаза (`best-eye/`, `second-best-eye/`, `3d-best-eye/`) и ранний Python CLI (`src/assets/eye.py`) на базе модульного ядра **Rust** (WebAssembly для браузера + нативный терминальный CLI).

## Распределение визуальных моделей и дизайна

| Компонент | Основной источник | Что сохранено |
|---|---|---|
| **Masculine** (мужской глаз) | `second-best-eye/` | Точные кубические Безье-веки (`MascRig`), вытянутый hunter-разрез, низкая скульптурная бровь (`masc_brow_coverage`), короткие плотные ресницы, пронзительная радужка `steel` и изогнутый оконный блик (смягчён внешний край виньетки). |
| **Feminine** (женский глаз) | `3d-best-eye/` | Anime-Inspired Realism: плавная открытая арка, двойная складка века, мягкий aegyo-sal, каллиграфическая стрелка-крыло, 5-волосковые пучковые ресницы + нижние ресницы, многослойная радужка `cerulean-aria` и 5-слойные блики. |
| **Entity** (организм) | `best-eye/` / `3d-best-eye/` | Самостоятельная мышечная мантия с 256-точечной полярной LUT, радиальные складки, 34 сенсорные папиллы, био-нити, реснички, дрейфующие споры, тапетум и собственная палитра из 6 мантий (без человеческой кожи). |
| **Визуальный стиль Dashboard** | `best-eye/` | Тёмная палитра `#060709`, акценты шампанского золота `#d8b87c`, плавающая верхняя капсула статуса, правая вертикальная панель иконок (7 вкладок), карточки-миниатюры с живым рендером и минималистичный нижний HUD. |
| **Функциональность Dashboard** | Лучшее из всех трёх | 7 вкладок, `GazePad`, кастомные глифы и автосохранение (`best-eye`); верхний переключатель профилей, hover-превью и справка клавиш (`second-best-eye`); быстрые действия, консоль `CliDrawer` с историей и физика слёз (`3d-best-eye`). |
| **Система цвета кожи** | `best-eye/` + `3d-best-eye/` | 15 пресетов от **фарфорово-белого** до **глубокого почти чёрного** и **стилизованного чёрного**, плюс тонкая настройка Hue / Brightness / Saturation / Temperature (строго изолирована от склеры, радужки и зрачка) и сохранение пользовательских оттенков. |

## Новые и улучшенные возможности

1. **Узкий вертикальный зрачок при Rage** на **всех трёх** профилях (`Entity`, `Masculine`, `Feminine`) — настоящая геометрия суперэллипса/щели в `pupil_field()`, плавно сужающаяся в зависимости от интенсивности, с отдельным переключателем и регулятором силы.
2. **Усиленное расширение зрачка в Love / Affection** — до 94% радиуса радужки с безопасным ограничением строго внутри лимба (никогда не выходит за пределы радужки), чистой склерой без покраснения и тёплыми бликами.
3. **Новая 12-я эмоция `Strongly in Love` (Сильная влюблённость)** — настоящий аналитический **геометрический зрачок-сердечко** на базе точной 2D SDF (Inigo Quilez) в 3D-плоскости радужки (вращается со взглядом, перекрывается веками, получает блики сверху, работает во всех режимах — Pixel RGB и ASCII). Полные настройки: вкл/выкл, размер, цвет, интенсивность, свечение, скорость и амплитуда пульсации.
4. **Стабилизация пружинной физики взгляда** — переход с явного метода Эйлера на 4-шаговый полунеявный (симплектический) интегратор устранил раскачку взгляда при просадках кадров в `Rage`/`Hunt`.

## Архитектура Rust Workspace

```text
Cargo.toml                 # Workspace (edition 2021, opt-level = 3, lto = "thin", strip = true)
crates/
  eye-core/                # Чистое ядро без зависимостей от браузера и терминала
    src/math.rs            # Математика, Mulberry32 RNG, value noise/fBM, Bayer 4×4, грейдинг кожи
    src/types.rs           # Все домены, конфигурации (serde camelCase), санитизация, телеметрия
    src/palettes.rs        # 22 радужки, 6 мантий, 15 оттенков кожи, 6 цветов ресниц, 10 цветовых режимов
    src/emotions.rs        # 12 эмоций и асимметричный движок плавных переходов
    src/anatomy.rs         # MascRig (v2), Feminine (v3), Entity, 128×128 iris LUT, pupil_field + Heart SDF
    src/behavior.rs        # 6 режимов поведения (follow, auto, stare, reading, scan, manual), микросаккады
    src/animation.rs       # Симплектическая физика саккад, моргание, влажность, слёзы, гиппус
    src/glyphs.rs          # 8 символьных режимов + компилятор пользовательских наборов символов
    src/renderer.rs        # Единый растеризатор/шейдер (Pixel HD/Halfblock RGBA8 + ASCII + ANSI экспорт)
    src/controller.rs      # EyeEngine, память образа профиля, JSON-патчи, CLI-команды, миниатюры
  eye-wasm/                # Тонкий wasm-bindgen мост с прямыми указателями в линейную память WASM
  eye-cli/                 # Терминальный ASCII/ANSI CLI (crossterm), замена legacy src/assets/eye.py
src/                       # Минимальная UI-оболочка React 19 + Tailwind 4 + wasmBridge.ts
  wasm/                    # Скомпилированный pkg + base64-модуль для офлайн single-file сборки
scripts/build-wasm.sh      # Сборка WASM и встраивание без дублирования бинарника
legacy/                    # Сохранённые исходники best-eye/, second-best-eye/, 3d-best-eye/, root-src/
docs/screenshots/          # Реальные скриншоты «до» и «после»
```

### Почему React/Tailwind поверх Rust/WASM, а не Leptos/Dioxus/Yew?

100% вычислительно тяжёлой логики (геометрия, LUT, SDF, анимация, поведение, растеризация, шейдинг пикселей и глифов, экспорт ANSI, валидация конфигов) выполняется в скомпилированном Rust/WASM с чтением буферов напрямую из линейной памяти (`Uint8Array` / `Uint32Array`). Тонкий слой React 19 + Tailwind 4 отвечает только за отрисовку Dashboard и перенос `ImageData` на `<canvas>`, что позволило сохранить точную визуальную идентичность `best-eye/` без переписывания всей сетки стилей и сохранить сборку в единый офлайн-файл `dist/index.html` через `vite-plugin-singlefile`.

## Установка, сборка и запуск

### Требования
- Rust (`rustup`, target `wasm32-unknown-unknown`) + `wasm-pack`
- Node.js 20+ и `npm`

### Сборка Rust/WASM и браузерного приложения
```bash
npm install
rustup target add wasm32-unknown-unknown
./scripts/build-wasm.sh      # компиляция crates/eye-wasm -> src/wasm/
npm run build                # единый офлайн-файл dist/index.html
npm run dev                  # dev-сервер для разработки
```
После `npm run build` файл `dist/index.html` полностью автономен (WASM встроен внутрь, внешних шрифтов и сетевых запросов нет) и работает без подключения к интернету.

### Запуск терминального Rust CLI
```bash
cargo build --release -p eye-cli

# Интерактивный режим (1/2/3 модель, e эмоция, g стиль, Space моргнуть, стрелки взгляд, q выход)
./target/release/eye-cli --anatomy feminine --emotion strongly-in-love --style pixel

# Один кадр в stdout
./target/release/eye-cli --anatomy masculine --emotion rage --style ascii --cols 80 --rows 24 --once

# Управление потоком NDJSON (для AI-агентов)
echo '{"anatomy":"feminine","emotion":"strongly-in-love"}' | ./target/release/eye-cli --stdin-json
```

### Тестирование
```bash
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
npx tsc --noEmit
```

## API для внешнего AI-агента

Интерфейс доступен через `window.__UNCANNY_EYE__` (v4.0.0-rust-wasm, обратно совместим с v1/v2/v3) и `window.postMessage({ source: 'uncanny-eye-agent', id, method, args })`:

```js
const eye = window.__UNCANNY_EYE__;
eye.setAnatomy('masculine'); // 'entity' | 'masculine' | 'feminine'
eye.setEmotion('strongly-in-love', 1.0);
eye.setPupil({ rageSlitEnabled: true, rageSlitStrength: 1.0, loveDilation: 0.88, shape: 'auto' });
eye.setHeart({ enabled: true, size: 0.56, color: '#ff4f9a', intensity: 1.0, glow: 0.88, pulseSpeed: 1.6, pulseAmp: 0.1 });
eye.setSkin('stylized-black');
eye.setSkinGrade({ hue: 0, brightness: 1.0, saturation: 1.0, temp: 0 });
eye.lookAt(0.4, -0.1, { duration: 2.0 });
eye.blink();
eye.setRenderMode('pixel'); // ascii | dense | punctuation | extended | alphanumeric | etching | custom | fullcolor-ascii | pixel
eye.getTelemetry();
```

## Измерения производительности и размера бандла

Измерено в headless Chromium (1280×800, программный рендеринг, единый `dist/index.html`):

| Реализация / режим | Сетка | Среднее время кадра | FPS |
|---|---|---:|---:|
| `best-eye` (TS) · Entity Pixel HD | 486×340 | 192.66 ms | 5.2 |
| `best-eye` (TS) · Entity Pixel Halfblock | 216×196 | 51.10 ms | 19.0 |
| `3d-best-eye` (TS) · Feminine Pixel Halfblock | 263×116 | 26.67 ms | 37.5 |
| `second-best-eye` (TS) · Masculine Pixel | 192×88 | 13.00 ms | 51.0 |
| **v4.0 Rust/WASM · Entity Pixel HD** | 389×357 | **46.66 ms** (42.4 ms Rust) | **21.4** |
| **v4.0 Rust/WASM · Entity Pixel Halfblock** | 151×166 | **16.67 ms** (8.6 ms Rust) | **60.0** |
| **v4.0 Rust/WASM · Masculine Pixel HD** | 389×357 | **31.11 ms** (27.3 ms Rust) | **32.1** |
| **v4.0 Rust/WASM · Masculine Pixel Halfblock (Rage)** | 151×166 | **7.4 ms** Rust | **56.0** |
| **v4.0 Rust/WASM · Feminine Pixel HD** | 389×357 | **47.78 ms** (43.6 ms Rust) | **20.9** |
| **v4.0 Rust/WASM · Feminine Classic ASCII** | 151×83 | **17.22 ms** (12.6 ms Rust) | **58.1** |

- Потребление JS Heap в Chromium: **9.5 MB**.
- Размер WASM (`eye_wasm_bg.wasm`, `--release`, `strip = true`): **504.0 KB** (raw).
- Размер итогового single-file `dist/index.html`:
  - `best-eye`: 491.56 kB (gzip 152.64 kB)
  - `second-best-eye`: 449.21 kB (gzip 139.73 kB)
  - `3d-best-eye`: 458.78 kB (gzip 145.37 kB)
  - **v4.0 Rust/WASM (все 3 модели + 12 эмоций + встроенный WASM)**: **1,075.11 kB** (gzip **382.38 kB**).
