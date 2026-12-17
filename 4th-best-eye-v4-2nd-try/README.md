# UNCANNY EYE 4.0 — Unified Rust/WASM Procedural Eye

Единый продукт, объединяющий три реализации из [`zorander08/eyesimulation`](https://github.com/zorander08/eyesimulation) (базовый коммит `main` → `cfa1788`) с полным переносом ядра симуляции, геометрии, эмоций, палитр и рендеринга на **Rust** (компилируется в **WebAssembly** для браузера и в нативный **CLI** для терминала).

---

## Распределение визуальных моделей и решений

| Компонент | Источник | Что сохранено |
|---|---|---|
| **Masculine** (мужской глаз) | `second-best-eye/` (v2) | Кубический Bezier-риг (`build_masculine_rig`), положительный кантальный наклон, низкое нависание века, скульптурная бровь (`masc_brow_coverage_at`), волокнистая hunter-радужка, наклонный оконный блик и ресницы `masc_lashes`. |
| **Feminine** (женский глаз) | `3d-best-eye/` (v3) | *Anime-Inspired Realism*: кривые `beta_arch` / `shaped_arch`, 5-прядевые пучки изогнутых ресниц (`fem_lashes`), каллиграфическая подводка со стрелкой, воздушная двойная складка, 9-ступенчатый 3D-шейдер драгоценной радужки, 4 блика + ободковая дуга, нижняя водная линия, мягкая бровь и `apply_tears`. |
| **Entity** (сущность) | Общее ядро Gemini Carbon | Плавающая радиально-складчатая мантия (256-точечный LUT), папиллы, реснички, дрейфующие био-нити, споры, фестончатая воротничковая зона радужки (128×128 LUT крипт/вкраплений), двойной оконный блик с переплётом. |
| **Визуальный стиль Dashboard** | `best-eye/` (v1) | Палитра `#060709` / `#0a0c10` / `#d8b87c` / `#ece8e1`, правая 404 px панель с вертикальной иконочной рейкой (62 px), заполняемые `--pct` слайдеры, верхняя HUD-капсула с пульсирующим индикатором, нижний readout, переключатель `ASCII / PIXEL`, мобильный bottom-sheet. |
| **Функциональность Dashboard** | Лучшее из v1 + v2 + v3 | 7 вкладок, `GazePad`, живые миниатюры `EyeThumbnail` (рендерятся через Rust/WASM), hover-предпросмотр (v1); `browVisible`/`browArch`/`browThickness`, сглаживание краёв AA и дизеринг Байера (v2); интерактивная консоль `CliDrawer` с логом/историей/`Tab`, память образа на профиль, группировка радужек (v3). |
| **Система выбора кожи** | `best-eye/` + `3d-best-eye/` + расширение | 14 пресетов от **Фарфорово-белого** до **Глубокого почти чёрного** (`deep-ebony`) и **Стилизованного чёрного** (`stylized-obsidian`), тонкая настройка **Hue / Brightness / Saturation / Temperature** (применяется строго к коже и векам, никогда не окрашивает склеру/радужку/зрачок) + сохранение собственных оттенков в `localStorage`. |
| **Терминальный CLI** | `src/assets/eye.py` → Rust | Портирован в `crates/eye-cli` (без внешних зависимостей): ANSI TrueColor/256/16, half-block `▀/▄`, `--once`, `--text`, `--frames`, `--stdin-json`. |

---

## Ключевые новые и улучшенные возможности

1. **Узкий вертикальный зрачок при `Rage` для всех профилей** (включая `Masculine` и `Feminine`): плавное изменение реальной геометрии `pupil_field` пропорционально интенсивности эмоции и настраиваемому `rageSlitStrength` (без наложенных полосок).
2. **Усиленное расширение зрачка при `Love / Affection`**: настраиваемые `loveDilationMax` (55–95%, по умолчанию 88%) и `loveDilationIntensity` — зрачок заполняет почти всю радужку, не выходя за лимб (`rn < 1.0`), без красноты склеры, с глубоким нижним полумесяцем и тёплыми бликами.
3. **Новая 12-я эмоция `Strongly in Love` (Сильная влюблённость)**: настоящий геометрический зрачок-сердце на базе точной 2D SDF (`sd_heart`, плавный морфинг из круга) с мягкой пульсацией и ореолом. Работает во всех 3 профилях и во всех рендерерах (Pixel RGB + ASCII `♥`/`♡`/`#`/`*`/`@`). Настройки: вкл/выкл, размер, цвет, интенсивность, свечение, скорость и выраженность пульсации.
4. **9 режимов рендеринга из единой Rust-сцены**: `pixel` (полублоки `▀/▄` и `hd`), `ascii`, `dense`, `punctuation`, `extended`, `alphanumeric`, `etching`, `custom` (с автосортировкой, инверсией и контурами), `fullcolor-ascii`. 10 цветовых систем, 3 режима заливки (`void`/`veil`/`solid`), 7 фонов (включая встроенный в пиксельный шейдер `studio-halo`).
5. **100% офлайн-сборка**: `npm run build` собирает единый `dist/index.html` с встроенным бинарником `eye_wasm.wasm` и без внешних HTTP-запросов (без Google Fonts).

---

## Архитектура Cargo Workspace

```text
Cargo.toml                  # Workspace root (opt-level=3, lto=fat, panic=abort, strip=true)
crates/
  eye-core/                 # Чистый Rust (0 внешних зависимостей)
    src/
      math.rs               # clamp, lerp, sstep, gauss, vnoise, fbm2, bayer4, sd_heart, Mulberry32 Rng, HSV
      types.rs              # Единые перечисления и структуры состояния/конфигурации
      skins.rs              # 14 палитр кожи + HSV/temperature grading (только кожа/веки)
      palettes.rs           # 22 радужки, 6 организмов, 6 цветов ресниц, 7 фонов, 10 цветовых режимов, ANSI
      anatomy.rs            # Masculine v2 Bezier, Feminine v3 beta/shapedArch, Entity mantle, 128x128 LUT, pupil_field
      emotions.rs           # 12 эмоций, EmotionEngine, плавные асимметричные переходы, build_static_pose
      behavior.rs           # Детерминированный BehaviorEngine (6 режимов + REM + реакции на эмоции)
      animation.rs          # Пружинные саккады, моргание, зрачковый рефлекс, Love-дилатация, физика слёз
      glyphs.rs             # 8 символьных режимов, custom-компилятор, контуры, глифы сердца
      shader.rs             # shade_masculine (v2), shade_feminine (v3), shade_entity, heart pupil, apply_tears
      renderer.rs           # EyeRenderer (Pixel RGBA + ASCII буферы, edge-AA, Bayer, to_text/to_ansi/to_diff_ansi)
      lib.rs                # Фасад EyeEngine + unit/integration/regression тесты
  eye-wasm/                 # cdylib -> wasm32-unknown-unknown (прямой zero-copy extern "C" linear-memory ABI)
  eye-cli/                  # Нативный терминальный раннер (замена legacy/root-src/assets/eye.py)
scripts/
  build-wasm.sh             # Сборка WASM и генерация inline base64 src/wasm/eyeWasmBytes.ts
src/
  wasm/                     # Тонкий TS-слой: eyeWasmBytes.ts, bridge.ts, catalog.ts, controller.ts, types.ts
  components/               # React UI в стиле best-eye: EyeCanvas, EyeThumbnail, Inspector, GazePad, CliDrawer, ApiModal, ui
legacy/                     # Архив оригинальных best-eye/, second-best-eye/, 3d-best-eye/ и root-src/ (incl. eye.py)
```

### Почему выбран прямой `extern "C"` WASM ABI + тонкий React/Canvas2D слой
- **Ноль внешних Rust-зависимостей** и мгновенная пересборка (~3.8 с для `wasm32-unknown-unknown` release), без необходимости в `wasm-bindgen-cli` / proc-macro графе.
- **Zero-copy чтение буферов**: `EyeCanvas` напрямую читает `Uint8ClampedArray` (RGBA) и `Uint32Array`/`Uint8Array` (ASCII глифы и цвета) из `memory.buffer` без сериализации на каждый кадр.
- **Совместимость с `vite-plugin-singlefile`**: `scripts/build-wasm.sh` инлайнит `.wasm` в `src/wasm/eyeWasmBytes.ts`, а React + Tailwind 4 + `lucide-react` в точности сохраняют визуальную оболочку `best-eye/` без дублирования логики симуляции в JS.

---

## Установка, сборка и запуск

### Браузерная версия
```bash
npm install
npm run dev          # локальный сервер разработки
npm run build        # сборка одного офлайн-файла dist/index.html
```

### Пересборка Rust/WASM (после правок в `crates/`)
```bash
rustup target add wasm32-unknown-unknown
./scripts/build-wasm.sh
npm run build
```

### Терминальный Rust CLI
```bash
cargo run --release -p eye-cli -- --help
cargo run --release -p eye-cli -- --anatomy feminine --emotion strongly-in-love --style extended --cols 80 --rows 26 --once
cargo run --release -p eye-cli -- --anatomy masculine --emotion rage --style pixel --color truecolor
```

Управление через `stdin` (JSON-строки):
```bash
printf '{"anatomy":"masculine","emotion":"rage","intensity":1.0}\n{"blink":true}\n' | ./target/release/eye-cli --stdin-json
```

### Тестирование и проверки
```bash
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
npx tsc --noEmit
npm run build
```

---

## API (`window.__UNCANNY_EYE__` v4.0)

Обратно совместим с v3.0 + новые методы:
- `setAnatomy('feminine' | 'masculine' | 'entity', { applyLook? })`, `setAnatomyParams(partial, anatomy?)`, `resetAnatomy(anatomy?)`
- `setEmotion(id, intensity?)`, `setIntensity(0..1)`, `pulseEmotion(id, strength?, decaySec?)`, `triggerTear()`
- `setPupilMode('auto' | 'round' | 'slit' | 'w-bar' | 'diamond' | 'heart')`
- `setPupilReactions({ rageSlitStrength, loveDilationMax, loveDilationIntensity, heartEnabled, heartSize, heartColor, heartIntensity, heartGlow, heartPulseSpeed, heartPulseAmount })` (алиас `setHeartConfig`)
- `setSkin(id)`, `setSkinAdjust({ hue, brightness, saturation, temperature })`, `saveCustomSkin(name)`, `applyCustomSkin(id)`, `deleteCustomSkin(id)`
- `setIris(id)`, `setOrganism(id)`, `setLashColor(id)`, `setColorMode(id)`, `setBackdrop(id)`
- `setRenderMode(id)`, `togglePixelMode(force?)`, `setPixelOptions({ mode, smoothing, dither, grid })`, `setCellFill(id)`, `setCustomGlyphs(str, opts?)`
- `setBehavior(id)`, `lookAt(yaw, pitch, duration?, pin?)`, `setTarget(nx, ny, pin?)`, `clearGaze()`
- `blink(opts?)`, `startle(intensity?)`, `poke()`, `reboot()`, `setPaused(bool)`, `setSeed(u32)`
- `savePreset(name)`, `applyPreset(id)`, `deletePreset(id)`, `listPresets()`
- `getConfig()`, `setConfig(partial)`, `getTelemetry()`, `getState()`, `exportANSI(mode?)`, `exportDiffANSI(mode?)`, `exportText()`, `command(str)`, `subscribe(fn)`, `reset()`
- `postMessage`: `{ source: 'uncanny-eye-agent', id, method, args }` → ответ `{ source: 'uncanny-eye', id, ok, result | error }`.

---

## Измеренные показатели производительности

Прогретый бенчмарк в Node v22 (200×130 пикселей, `Pixel RGB`, `Neutral`, сглаживание включено) на этой машине (2 vCPU, 1.9 GiB RAM):

| Сцена (200×130 px) | Оригинал TypeScript | Новый Rust / WASM | Ускорение |
|---|---:|---:|---:|
| Masculine (v2) | 13.78 ms/кадр (72.6 FPS) | **6.70 ms/кадр (149.3 FPS)** | **2.06×** |
| Feminine (v3) | 26.06 ms/кадр (38.4 FPS) | **11.63 ms/кадр (86.0 FPS)** | **2.24×** |
| Entity | 22.25 ms/кадр (44.9 FPS) | **11.19 ms/кадр (89.4 FPS)** | **1.99×** |
| Feminine Extended ASCII Heart (120×40) | — | **2.06 ms/кадр (486.5 FPS)** | — |

### Размеры артефактов
- `target/wasm32-unknown-unknown/release/eye_wasm.wasm`: **283,786 байт (~277 KB)**
- `target/release/eye-cli`: **~676 KB**
- `dist/index.html` (единый офлайн-файл с встроенным WASM, JS и CSS): **790.30 KB** (**257.07 KB gzip**)
