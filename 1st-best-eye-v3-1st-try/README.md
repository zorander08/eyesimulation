# UNCANNY EYE 4.0 — Unified Rust/WASM Procedural Eye

Единый продукт, объединяющий лучшие визуальные и технические решения репозитория `zorander08/eyesimulation` (`best-eye/`, `second-best-eye/` и `src/assets/eye.py`) на едином модульном движке **Rust → WebAssembly**.

## Ключевые визуальные ориентиры

| Компонент | Источник | Что перенесено и улучшено |
|---|---|---|
| **Masculine** | `best-eye/` (v1) | Вытянутый миндалевидный Hunter Eye, нависающее веко, кристаллическая радужка, 68 тонких латерально-уложенных ресниц, студийные блики + непрерывное сужение зрачка в вертикальную щель при ярости |
| **Feminine** | `second-best-eye/` (v2) | Самостоятельный кубический Безье-риг, плавная высокая дуга, драгоценная многослойная радужка, 6-слойные аниме-блики, бархатная стрелка, клиновидные сужающиеся ресницы, опциональная бровь |
| **Entity** | `best-eye/` (v1) | Нечеловеческая плавающая мышечная мантия, радиальные складки, био-нити, папиллы, тапетум |
| **Dashboard и UI** | `best-eye/` (v1) | Тёмная 7-вкладочная панель с вертикальной навигацией (`Overview`, `Anatomy`, `Rendering`, `Emotions`, `Appearance`, `Animation`, `Customization`), миниатюры из Rust/WASM, `GazePad`, командная строка `/`, API-модалка |
| **Оттенки кожи** | `best-eye/` (v1) | Расширена до 9 пресетов (включая чистый **фарфорово-белый** и **глубокий чёрный**), произвольный color picker, яркость/насыщенность/теплота, сохранение пользовательских оттенков, мгновенный preview. Не окрашивает склеру/радужку/зрачок |
| **Терминальный CLI** | `src/assets/eye.py` | Переписан на чистый Rust (`crates/uncanny-eye-cli`) с `--once`, `--stdin-json`, `--bench` и `--dump-raw` |

## Новые возможности зрачка и эмоций

- **12 эмоций** (11 исходных + новая самостоятельная **Strongly in Love / Влюблённость**).
- **Узкий вертикальный зрачок при ярости (`Rage`)** — непрерывный геометрический морфинг (не полоска поверх!) для `Entity`, `Masculine` и `Feminine`.
- **Усиленный `Love / Affection`** — выразительное расширение зрачка (до 92% радужки, настраивается) с сохранением тонкого светящегося кольца радужки и мягкими бликами.
- **Сердцевидный зрачок (`Strongly in Love`)** — точное аналитическое симметричное heart-SDF внутри 3D-плоскости радужки с пульсацией, свечением, настройками цвета/размера/интенсивности/скорости и полноценным контурно-символьным отображением в ASCII (включая `♥`/`♡` в `Extended Symbols`).

## Архитектура Rust-воркспейса

```text
Cargo.toml
crates/
  uncanny-eye-core/     # Нулевые внешние зависимости: математика, типы, skin.rs, palettes.rs,
                        # config.rs, anatomy/{entity,masculine,feminine,pupil}.rs,
                        # emotions.rs, behavior.rs, animation.rs, glyphs.rs,
                        # renderer/{mod,raster,shade}.rs (ASCII + Pixel RGB + ANSI export)
  uncanny-eye-wasm/     # cdylib (wasm32-unknown-unknown) с плоским C-ABI и прямым доступом к памяти
  uncanny-eye-cli/      # Нативный ANSI CLI, --stdin-json, --bench, --dump-raw
src/                    # Тонкий React/TypeScript-слой интерфейса поверх inline WASM (wasmBinary.ts)
scripts/
  build-wasm.sh         # Сборка release WASM и генерация src/eye/wasmBinary.ts
  render-previews.mjs   # Генерация контакт-листов PNG через uncanny-eye-cli --dump-raw
```

## Сборка и запуск

```bash
# 1. Проверка и тесты Rust
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace

# 2. Пересборка WebAssembly-ядра (требуется target wasm32-unknown-unknown)
bash scripts/build-wasm.sh

# 3. Установка JS-зависимостей и сборка единого HTML (dist/index.html)
npm install
npm run dev       # разработка
npm run build     # production single-file сборка

# 4. Нативный Rust CLI
cargo run --release -p uncanny-eye-cli -- --anatomy feminine --emotion strongly-in-love --style extended --once
cargo run --release -p uncanny-eye-cli -- --bench
```

## Измеренная производительность (релизная сборка)

| Сценарий | Rust native (`x86_64`) | Rust → WASM (Node/V8) |
|---|---|---|
| `step()` (симуляция 1 кадра) | `0.0001 мс` | — |
| ASCII `140×40` (`Masculine / Rage` / `Fem / Heart`) | `0.919 мс` (`1087.7 FPS`) | `2.58 мс` (`387.3 FPS`) |
| Pixel `384×216` с AA (`Feminine / Heart`) | — | `21.70 мс` (`46.1 FPS`) |
| Pixel `480×270` с AA (`Feminine / Heart`) | `14.566 мс` (`68.7 FPS`) | `36.16 мс` (`27.7 FPS`) |

Размер бинарника `uncanny_eye_wasm.wasm`: **248 033 байт** (~242 КБ).
Итоговый единый `dist/index.html` (со встроенным Rust/WASM): **702.67 КБ** (`238.10 КБ` gzip).
