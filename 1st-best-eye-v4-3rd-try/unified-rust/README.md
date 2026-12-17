# UNCANNY EYE — Unified Rust/WASM (`unified-rust/`)

Изолированная объединённая сборка проекта **UNCANNY EYE** на базе глубокого аудита
[`zorander08/eyesimulation`](https://github.com/zorander08/eyesimulation) (`HEAD e33ceef`).
Все исходные проекты в репозитории оставлены без изменений.

## Источники компонентов (без изобретения нового дизайна)

- **Базовое ядро и визуал 3 моделей**: `1st-best-eye-v4-2nd-try/`
  - `Masculine` ← `second-best-eye/` (кубический Безье-риг Hunter Eye, бровь, исправлен стык нижней ватерлинии, мягкая виньетка)
  - `Feminine` ← `3d-best-eye/` (`beta_arch`/`shaped_arch`, 11×5 перьевых пучков ресниц, 3-зонная радужка `cerulean-aria`, стрелка, aegyo-sal)
  - `Entity` ← `best-eye/` (мантия 30/15 складок, 256-LUT, 34 папиллы, 116 ресничек, 16 био-нитей, 58 спор, 128×128 LUT радужки)
- **Плавность 180 FPS и исправления багов**: `180-frames-best-eye/`
  - снят кап `14.5 ms` (60 FPS) в `rAF`, корректный `dt` для 60/120/144/180/240 Гц
  - предрастеризованный `glyphAtlas.ts` + Rust `GlyphAtlas::composite_ascii` (обновлён до упакованных `u32`, **0 `unsafe`**) + основной **WebGL2 GPU-блиттер** (0 вызовов `ctx.fillText`)
  - параболическая кошачья щель `|u/rx|^p + (v/ry)^2` (с тумблером на суперэллипс `1st-v4`) и форма `Expressive` (всего 8 форм зрачка)
  - фикс `departing_exit_tau`, безопасный hover-preview (`is_preview`), проверка фона до дизеринга Байера 4×4, горячие клавиши `e.code` (RU/EN), `wheel { passive: false }`, защита от случайного `poke` при двойном клике, радужка `celestial-jade`, пресеты и алиасы старых конфигов
- **Палитры и справка**: `2nd-best-eye-v4-2nd-try/`
  - +4 радужки (`shadow-amber`, `ash-violet`, `crimson-ember`, `silver-wolf` → итого **27**), +2 оттенка кожи (`deep-ebony`, `near-black` → итого **16**), `custom` фон (итого **8**), `HelpModal.tsx`, единый `engine_step_and_shade`
- **Бархатный контур сердца и API**: `4th-best-eye-v4-2nd-try/` (`heart.dark_rim`, `engine_set_preview_emotion`, `engine_snap_emotion`, `engine_export_diff_ansi`)
- **Быстрый свитчер профилей**: `3d-best-eye-v4-2nd-try/` (на широких экранах)
- **Совместимость API и CLI**: `5th-best-eye-v4-2nd-try/` (`--dump-ppm`, `postMessage` `ok`/`error`) и `1st-best-eye-v3-1st-try/` (алиас `window.uncannyEye`)

## Оптимизации без потери качества (0 `unsafe`, `#![forbid(unsafe_code)]`)

1. Полиномиальная математика `FastFloat` (`fast_sin`, `fast_cos`, `fast_sin_cos`, `fast_exp`, `fast_pow`, `fast_atan2`) вместо программного `libm` в `wasm32-unknown-unknown`.
2. Ранние выходы по `r²` до `sqrt`/`powf`/`atan2` для всех 3 моделей; замена `theta.sin_cos()` на `(y/rad, x/rad)`; отказ от `rem_euclid` в `sample_mantle_r`.
3. Пре-штамп 34 папилл `Entity` в `papilla_cov` вместо цикла `34 × W × H`.
4. Отсечение `fbm2` брови `Feminine` (`abs_b < 1.46`), `lower_crease` `fpow` и подводки по `y`.
5. Ленивое заполнение ANSI half-block буферов в Pixel-режиме (только при экспорте/CLI).
6. Выборочная очистка overlay-буферов в `rasterise()`.

Точность относительно неоптимизированного `1st-v4` (320×180 RGBA): **MAE 0.0002–0.0004 / 255, PSNR 78.63–85.19 dB (99.9998–99.9999%)**.

## Сборка и тесты

```bash
# Тесты Rust-ядра (20 тестов: 8 engine_tests + 12 unified_tests)
cd unified-rust
cargo test --workspace

# Сборка WASM (383.8 KB raw) и обновление src/wasm/uncanny_eye_wasm_bytes.ts
rustup target add wasm32-unknown-unknown
./scripts/build-wasm.sh

# Нативный CLI: бенчмарк, PPM-дамп, одиночный кадр
cargo build --release -p uncanny-eye-cli
./target/release/uncanny-eye --anatomy feminine --style pixel --cols 200 --rows 60 --bench 100
./target/release/uncanny-eye --anatomy feminine --emotion strongly-in-love --cols 160 --rows 45 --dump-ppm out.ppm
./target/release/uncanny-eye --anatomy entity --style ascii --once
```

## Измеренная производительность (Intel Xeon @ 2.60 GHz, 1 поток, Node v20.20.2, rustc 1.100.1)

Бюджет 180 FPS = **5.56 ms**.

| Сценарий | TS оригинал | `180-frames` | `1st-v4` | `unified-rust` WASM (avg / p95) | `unified-rust` Native |
|---|---:|---:|---:|---:|---:|
| ASCII 160×50 · Entity | 7.56 ms | 4.26 ms | 3.24 ms | **2.39 / 2.58 ms (417.8 FPS)** | 2.08 ms (481.2 FPS) |
| ASCII 160×50 · Masculine | 4.41 ms | 2.20 ms | 2.26 ms | **1.57 / 1.94 ms (637.6 FPS)** | 1.28 ms (779.3 FPS) |
| ASCII 160×50 · Feminine | 5.91 ms | 2.22 ms* | 3.27 ms | **1.79 / 2.00 ms (559.7 FPS)** | 1.58 ms (631.1 FPS) |
| Pixel 200×120 · Entity | 19.58 ms | 9.69 ms | 8.32 ms | **5.67 / 6.36 ms (176.5 FPS)**† | 5.16 ms (193.6 FPS) |
| Pixel 200×120 · Masculine | 8.77 ms | 5.14 ms | 5.83 ms | **3.44 / 3.75 ms (290.3 FPS)** | 2.91 ms (343.8 FPS) |
| Pixel 200×120 · Feminine | 17.36 ms | 5.38 ms* | 8.30 ms | **4.61 / 5.17 ms (217.0 FPS)** | 4.03 ms (248.2 FPS) |
| Pixel 320×180 · Entity | 37.29 ms | 21.15 ms | 17.46 ms | **11.68 / 13.25 ms (85.6 FPS)** | 10.32 ms (96.9 FPS) |
| Pixel 320×180 · Masculine | 19.51 ms | 11.40 ms | 12.48 ms | **7.48 / 8.37 ms (133.7 FPS)** | 6.49 ms (154.2 FPS) |
| Pixel 320×180 · Feminine | 37.61 ms | 11.71 ms* | 14.55 ms | **10.01 / 11.26 ms (99.9 FPS)** | 8.45 ms (118.3 FPS) |
| Atlas ASCII→RGBA 1440×800 | — | 3.06 ms | — | **1.31 / 1.42 ms (765.6 FPS)** | — |

\* В `180-frames` используется более простая модель Feminine из `second-best-eye`.
† С `RUSTFLAGS="-C target-feature=+simd128,+bulk-memory,+nontrapping-fptoint,+sign-ext"` — **5.47 ms (182.9 FPS)**.
