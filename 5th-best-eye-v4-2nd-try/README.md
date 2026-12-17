# UNCANNY EYE v4.0 — Объединённый процедурный глаз (Rust / WebAssembly)

Единый продукт, объединяющий три самостоятельные реализации из репозитория `zorander08/eyesimulation` (`best-eye/`, `second-best-eye/`, `3d-best-eye/`) и терминальный скрипт из корневого `src/assets/eye.py`, с полным переносом ядра симуляции, анатомии, эмоций, поведения, палитр и рендеринга на **Rust**.

## Распределение визуальных моделей и решений

| Компонент | Основной источник | Реализация в v4.0 |
|---|---|---|
| **Мужской глаз (`Masculine`)** | `second-best-eye/` (v2) | Точный перенос кубического Безье-рига век и брови, `LASHES_MASC`, пронзительной радиальной радужки (`steel`), изогнутого блика-окна и орбитального шейдера (сходство с оригиналом **99.77%**, MAE 0.58/255). |
| **Женский глаз (`Feminine`)** | `3d-best-eye/` (v3) | Точный перенос арок `shapedArch`/`betaArch`, открытой двойной складки, 5-прядевых пучковых ресниц `FEMININE_LASHES`, многослойной радужки (`cerulean-aria`), 5-компонентных бликов и каллиграфической подводки со стрелкой (сходство **99.39%**, MAE 1.55/255). |
| **Сущность (`Entity`)** | Gemini 4 Carbon (v1/v2/v3) | Самостоятельная мышечная мантия с 30 радиальными складками, 256-элементной LUT контура, папиллами, 116 ресничками, 16 инерционными био-нитями, спорами, LUT радужки 128×128 и собственными 6 палитрами организма (без человеческой кожи). |
| **Визуальный стиль Dashboard** | `best-eye/` (v1) | Обсидиановый фон `#060709`, тёплый текст `#ece8e1`, акцент `#d8b87c`, полупрозрачные панели, правая иконочная рейка (62 px), фирменные ползунки `.eye-slider`, адаптивная мобильная шторка. |
| **Функциональность Dashboard** | Лучшее из v1 + v2 + v3 | 7 разделов с живыми миниатюрами из Rust/WASM (`v1`), память радужки/кожи на профиль (`v3`), выдвижная CLI-консоль с историей и Tab-дополнением (`v3`), `GazePad` и экспорт/импорт пресетов (`v1`), справка `HelpModal` и произвольный hex-фон (`v2`). |
| **Система цвета кожи** | `best-eye/` + `3d-best-eye/` + расширение | 13 пресетов (от `porcelain-white` до `deep-obsidian` и `stylized-noir`), ползунки Hue / Яркость / Насыщенность / Температура, сохранение пользовательских тонов. Применяется строго к коже и векам — склера, радужка и зрачок не окрашиваются. |
| **Терминальный CLI** | `src/assets/eye.py` | Нативный Rust-бинарник `uncanny-cli` с ANSI 24-bit/256/16/mono, `--once`, `--stdin-json`, `--dump-ppm` и `--benchmark`. |

## Новые и улучшенные возможности

1. **Узкий вертикальный зрачок при `Rage` (все 3 профиля)** — реальная плавная деформация геометрии `evaluate_pupil` в кошачью вертикальную щель для `Masculine`, `Feminine` и `Entity`, управляемая интенсивностью эмоции и настройками (`rageSlitEnabled`, `rageSlitStrength`).
2. **Усиленное расширение зрачка при `Love / Affection`** — зрачок плавно заполняет почти всю радужку (по умолчанию до `83%`, настраивается до `94%`, `lovePupilIntensity` до `150%`), строго оставаясь внутри лимбального кольца. Склера остаётся чистой (нулевая краснота и подавление капилляров).
3. **Новая эмоция `Strongly in Love` (Сильная влюблённость)** — 12-я эмоция с настоящим симметричным геометрическим зрачком-сердцем (точная евклидова SDF Иниго Килеса) прямо внутри радужки, мягкой пульсацией, свечением, звёздными бликами и читаемым символьным представлением в ASCII (`♥`/`♡` в `Extended`, `@`/`#` в классических режимах). Доступны настройки: вкл/выкл, размер, цвет, интенсивность, свечение, скорость и амплитуда пульсации.
4. **9 движков рендеринга** — `Classic ASCII`, `Dense ASCII`, `Punctuation`, `Extended Symbols`, `Alphanumeric`, `Etching / Hatching`, `Custom Glyphs` (автосортировка, инверсия, контуры), `Full Color ASCII` и `Pixel RGB` (`Half-block ▀/▄` и `HD Smooth`, Edge AA, Байер-дизеринг 4×4, сетка пикселей). Все режимы работают от единого состояния и геометрии Rust.

## Архитектура и Cargo workspace

```text
Cargo.toml                       # Единый workspace (release: opt-level=3, lto=thin)
crates/
  uncanny-core/                  # Чистое Rust-ядро (ноль зависимостей от DOM/JS)
    src/
      math.rs                    # Математика, шум, Байер 4×4, детерминированный Mulberry32, HSL/temp
      types.rs                   # Конфигурация EyeConfig, 12 эмоций, 9 рендереров, 13 кож, 22 радужки
      palettes.rs                # Палитры, изоляция склеры, 10 цветовых режимов, ANSI-16/256
      emotions.rs                # Профили 12 эмоций и асимметричный EmotionEngine
      anatomy.rs                 # Безье-риг Masculine v2, арки Feminine v3, Entity + LUT 128×128, evaluate_pupil (slit + heart SDF)
      glyphs.rs                  # 8 ASCII-режимов, компилятор Custom Glyphs, символы сердца
      behavior.rs                # Автономные и интерактивные режимы взгляда
      animation.rs               # Саккады, микросаккады, моргание, рефлекс света, слёзы
      renderer.rs                # Шейдеры v2/v3/Entity, zero-alloc RGBA/ASCII буферы, экспорт ANSI/TXT/PPM
      controller.rs              # Единый контроллер, память профилей, CLI-парсер
      presets.rs                 # 13 встроенных образов
      tests.rs                   # Unit-, integration- и regression-тесты
  uncanny-wasm/                  # Тонкая wasm-bindgen обвязка с zero-copy указателями на буферы
  uncanny-cli/                   # Нативный терминальный CLI
scripts/build-wasm.sh            # Сборка WASM и инлайнинг в src/wasm/wasmBytes.ts
src/                             # Минимальный UI-слой (React 19 + Tailwind 4 + src/wasm/bridge.ts)
legacy/                          # Сохранённые исходники best-eye/, second-best-eye/, 3d-best-eye/, root-src/
```

### Почему Rust → WASM (`wasm-bindgen`) + тонкий React/Tailwind 4 (вместо Leptos/Dioxus/Yew)
- **100% критической логики** (анатомия, геометрия, SDF зрачка, эмоции, поведение, анимация, рендеринг, дизеринг, глифы, палитры, пресеты и парсер команд) исполняется в `uncanny-core` (Rust).
- На кадр выполняется **один** вызов `step_and_render(...)`, а буферы RGBA/ASCII читаются напрямую из линейной памяти WASM без промежуточного копирования в JS-массивы.
- Сохраняется точная визуальная оболочка `best-eye/` (Tailwind 4 + `lucide-react`) и гарантированная сборка в **один автономный файл** `dist/index.html` через `vite-plugin-singlefile` без правки `vite.config.ts` и `package.json`.
- `.wasm` встраивается в base64 (`src/wasm/wasmBytes.ts`) и загружается асинхронно через `WebAssembly.instantiate`, а из `index.html` удалены внешние ссылки на Google Fonts — приложение работает **полностью офлайн**, включая открытие по `file://`.

## Установка, сборка и запуск

### Предварительные требования
- Rust (`rustup`) с таргетом `wasm32-unknown-unknown`
- `wasm-pack`
- Node.js 20+ и npm

### Сборка WASM и браузерной версии
```bash
# 1. Собрать Rust → WASM и обновить встроенный модуль src/wasm/wasmBytes.ts
./scripts/build-wasm.sh

# 2. Установить JS-зависимости
npm install

# 3. Режим разработки
npm run dev

# 4. Сборка одного офлайн-файла dist/index.html
npm run build
```

### Нативный Rust CLI
```bash
cargo build --release -p uncanny-cli

# Один кадр в терминале (TrueColor Pixel RGB или Extended ASCII)
./target/release/uncanny-cli --anatomy feminine --emotion strongly-in-love --style extended --once
./target/release/uncanny-cli --anatomy masculine --emotion rage --style pixel --cols 100 --rows 30 --once

# Интерактивная анимация в реальном времени
./target/release/uncanny-cli --anatomy entity --style ascii --color biolum --fps 30

# Управление от внешнего AI-агента по JSONL stdin
printf '{"anatomy":"feminine","emotion":"strongly-in-love","intensity":1}\n' | ./target/release/uncanny-cli --stdin-json

# Бенчмарк и сохранение кадра в PPM
./target/release/uncanny-cli --benchmark
./target/release/uncanny-cli --anatomy feminine --emotion neutral --dump-ppm eye.ppm --cols 320 --rows 90
```

## Тестирование и проверки

```bash
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
npx tsc --noEmit
npm run build
```

Все 9 автоматических тестов в `uncanny-core` покрывают: детерминированность при фиксированном seed, переключение и память профилей, горизонтальное сужение кошачьей щели при `Rage` на всех 3 профилях, расширение зрачка при `Love` без выхода за радужку и без красноты склеры, симметрию и границы SDF-сердца, крайние оттенки кожи и изоляцию склеры от HSL-сдвига, различимость и валидность рендереров (включая `♥`/`♡` в Extended ASCII), JSON round-trip конфигурации, пресеты, CLI-команды и сходимость переходов эмоций.

## API внешнего управления (`window.__UNCANNY_EYE__` v4.0)

Обратно совместим с v3.0 из `best-eye/` и расширен настройками зрачка, сердца и тона кожи:
- `setAnatomy(id, { applyLook? })`, `setAnatomyParams(patch, id?)`, `resetAnatomy(id?)`
- `setEmotion(id, intensity?)`, `setIntensity(v)`, `pulseEmotion(id, strength?, decaySec?)`, `triggerTear()`
- `setPupilOptions({ shape?, scale?, rageSlitEnabled?, rageSlitStrength?, lovePupilMax?, lovePupilIntensity? })`
- `setHeartOptions({ enabled?, size?, color?, intensity?, glow?, pulseSpeed?, pulseAmp? })`
- `setSkin(id)`, `setSkinTone({ skin?, hue?, brightness?, saturation?, temperature? })`, `setLashColor(id)`, `setIris(id)`, `setOrganism(id)`
- `setRenderMode(mode)`, `setPixelOptions({ mode?, smoothing?, dither?, grid? })`, `setCellFill(fill)`, `setCustomGlyphs(str, opts?)`
- `setColorMode(mode)`, `setBackdrop(id, customBg?)`, `setAppearance(opts)`, `setAnimation(opts)`
- `setBehavior(mode)`, `lookAt(yaw, pitch, duration?, pin?)`, `setTarget(nx, ny, pin?)`, `clearGaze()`
- `blink(opts?)`, `startle(intensity?)`, `poke()`, `reboot()`, `setPaused(bool)`
- `applyPreset(id)`, `savePreset(name)`, `deletePreset(id)`, `listPresets()`
- `setConfig(patch)`, `getConfig()`, `getTelemetry()`, `getState()`, `exportANSI(mode?)`, `exportText()`, `command(text)`, `subscribe(fn)`, `reset()`
- Также поддерживается `window.postMessage({ source: 'uncanny-eye-agent', id, method, args }, '*')` с безопасным перехватом ошибок.

## Результаты измерений (реальные замеры в sandbox)

Окружение: Linux x86_64 (2 vCPU, 1.9 GiB RAM), Node.js v20.20.2 (V8), Rust 1.100.1, `wasm-pack` 0.15.2. Оригинальные TS-рендереры и скомпилированный WASM измерялись в одном и том же процессе V8; нативный Rust — через `uncanny-cli --benchmark` (release).

| Сцена | Оригинал TS (V8) | Rust → WASM (V8) | Rust Native (CLI) | Ускорение WASM | Ускорение Native |
|---|---|---|---|---|---|
| Masculine pixel 320×180 (`v2`) | 20.98 мс (47.7 FPS) | **11.44 мс (87.4 FPS)** | **4.61 мс (217.1 FPS)** | **1.83×** | **4.55×** |
| Feminine pixel 320×180 (`v3`) | 31.48 мс (31.8 FPS) | **18.05 мс (55.4 FPS)** | **8.94 мс (111.8 FPS)** | **1.74×** | **3.52×** |
| Entity ASCII 160×45 (`v1`) | 13.37 мс (74.8 FPS) | **2.83 мс (353.3 FPS)** | **1.56 мс (642.6 FPS)** | **4.72×** | **8.57×** |
| Entity pixel HD | 122.61 мс (8.2 FPS, 444×248) | **38.11 мс (26.2 FPS, 498×280)** | **22.77 мс (43.9 FPS, 498×280)** | **3.22×** (~4.0×/px) | **5.38×** (~6.8×/px) |

### Визуальное сходство с оригиналами (320×180 PNG, Pixel RGB)
- **Masculine Neutral** (`second-best-eye` vs Rust): **99.77%** (MAE = 0.581/255, PSNR = 45.70 dB)
- **Feminine Neutral** (`3d-best-eye` vs Rust): **99.39%** (MAE = 1.553/255, PSNR = 35.54 dB)
- **Entity Neutral** (`second-best-eye` vs Rust): **99.13%** (MAE = 2.208/255, PSNR = 33.51 dB)

### Память и размеры артефактов
- Инициализация WASM из встроенного base64: **29.88 мс**
- Линейная память WASM после прогона бенчмарков (HD + ASCII): **7.56 МБ** (Node RSS: 80.73 МБ)
- `uncanny_wasm_bg.wasm`: **533 KB** (522 KiB)
- `target/release/uncanny-cli`: **761 KiB**
- Итоговый офлайн-файл `dist/index.html` (React + Tailwind + UI + встроенный WASM): **1,120.89 KB** (**389.01 KB gzip**), 0 внешних URL
- Для сравнения: минифицированный JS оригиналов (без WASM и CSS): `best-eye` 468.3 KB, `second-best-eye` 429.5 KB, `3d-best-eye` 457.2 KB

## Исходные версии
Все оригинальные проекты сохранены без удаления в каталоге `legacy/` (`legacy/best-eye/`, `legacy/second-best-eye/`, `legacy/3d-best-eye/`, `legacy/root-src/`).

## Известные ограничения
- В изолированной sandbox-среде отсутствует Chromium/Playwright, поэтому визуальная сверка выполнена по реальным PNG-рендерам из оригинальных TS-движков и скомпилированного Rust-ядра, а интеграционная проверка WASM — в Node.js V8; живые браузерные скриншоты Dashboard можно снять локально после запуска `npm run dev` или открытия `dist/index.html`.
- `wasm-opt` не установлен в sandbox (сборка выполнялась с `--no-opt`); повторная сборка с `wasm-opt -Oz` дополнительно уменьшит размер `.wasm` и `dist/index.html`.
- Отправка ветки `feat/ultimate-rust-merge` на GitHub и создание Pull Request требуют локальной авторизации GitHub, недоступной в sandbox; коммит подготовлен локально на отдельной ветке от `main` (без прямых изменений в `main`).
