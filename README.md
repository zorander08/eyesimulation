# UNCANNY EYE — коллекция попыток объединения

Процедурный интерактивный глаз (UNCANNY EYE, проект Gemini 4 Carbon из Arena AI)
в нескольких вариантах объединения. Большинство папок — самостоятельные проекты
с Cargo-воркспейсом и React/TypeScript UI; есть и варианты на Next.js.

| Папка | Кратко |
|---|---|
| `1st-best-eye-v3-1st-try/` | Rust/WASM, три анатомии (Masculine, Feminine, Entity), 7-вкладочный dashboard в стиле `best-eye`, 12 эмоций, зрачок-сердце, Rust CLI. `dist/index.html` ~703 KB. |
| `180-frames-best-eye/` | Та самая плавная версия на 180 кадров: Rust/WASM, эстетика `second-best-eye`, 15 радужек, 7 оттенков кожи, 16 пресетов, Agent API v4.0, список исправленных багов. `dist/index.html` ~661 KB. |
| `1st-best-eye-v4-2nd-try/` | Rust/WASM Edition: объединены все три варианта, 22 радужки, 14 оттенков кожи, 9 режимов рендеринга, 12 эмоций, бенчмарки 320×200. `dist/index.html` ~839 KB. |
| `2nd-best-eye-v4-2nd-try/` | Unified Studio: 24 радужки, 15 оттенков кожи, 12 пресетов, гибридная консоль, подробные бенчмарки WASM/Native. `dist/index.html` ~710 KB. |
| `3d-best-eye-v4-2nd-try/` | Unified Rust/WASM на `wasm-bindgen`, CLI на `crossterm` с `--stdin-json`, живые замеры в headless Chromium. `dist/index.html` ~1075 KB. |
| `4th-best-eye-v4-2nd-try/` | Unified Rust/WASM, 22 радужки, 14 оттенков кожи, 9 режимов рендеринга, 12 эмоций, API v4.0. `dist/index.html` ~790 KB. |
| `5th-best-eye-v4-2nd-try/` | Rust/WASM на `wasm-bindgen`, 22 радужки, 13 оттенков кожи, метрики визуального сходства (99.77% / 99.39%), 9 тестов ядра. `dist/index.html` ~1121 KB. |
| `1st-best-eye-v4-3rd-try/` | Новая версия React/Vite UI + `unified-rust` (core/wasm/cli) с README и 25 исходными файлами: AuditModal, CliDrawer, glyphAtlas, storage, wasmBridge, WebGL-блиттер. Аудит-скриншоты `_audit_tmp` не залиты. |
| `2nd-best-eye-v4-3rd-try/` | Финальный продукт **UNCANNY EYE v4.2**: Rust/WASM ядро + Vite/TypeScript UI, сборка в один HTML, 26 радужек, 15 тонов кожи, 6 организмов, 16 пресетов. Кроссплатформенная сборка WASM с SHA-256 проверкой, `public/wasm` ассет, бенчмарки в `benchmarks/results.json`, Rust- и Node-тесты. В `deliverables/` — готовые git-патчи. |
| `3rd-best-eye-v4-3rd-try/` | Полный проект: Rust-воркспейс `rust/` + Vite/React UI, vitest-тесты (controller, golden, UI, WASM ABI), `benchmarks/wasm.json`, `artifacts/` со скриншотами и e2e-скриптами. |
| `unified-rust/` (корень) | Единая Rust-сборка из восьми реализаций (zero-dep core, C-ABI WASM): 15 эмоций, 8 форм зрачка, 27 радужек, 15 тонов кожи, 6 организмов, 20 тестов. Подробности и бенчмарки — в `unified-rust/README.md`. |

Сборки `target/`, `node_modules` и временные `_audit_tmp` в репозиторий не
попали. `AUDIT.md` в корне — аудит 11 кодовых баз с рейтингом и матрицей
выбора компонентов.

## Задание для облачного агента

Задача «сравнить попытки, собрать лучший продукт и довести Rust-версию»
описана в [`CLOUD_AGENT_TASK.md`](CLOUD_AGENT_TASK.md).

Итоги сравнения трёх финальных попыток (v4 3rd-try) и готовый промпт для
финального слияния в один продукт:

- [`COMPARISON.md`](COMPARISON.md) — оценки, сильные и слабые стороны,
  вердикт и разбор мифа про «180 кадров»;
- [`FINAL_MERGE_PROMPT.md`](FINAL_MERGE_PROMPT.md) — подробный и короткий
  промпт: собрать одну самую новую версию глаза без старых движков и legacy.

## Быстрый запуск любой попытки

```powershell
cd 2nd-best-eye-v4-3rd-try
npm ci
npm run dev          # разработка
npm run build        # единый файл dist/index.html
```

Rust-часть:

```powershell
cd 2nd-best-eye-v4-3rd-try/unified-rust
cargo test --workspace
```

Кроссплатформенная пересборка WASM — `node scripts/build-wasm.mjs`, проверка
хэша — `node scripts/verify-wasm.mjs` (Windows/macOS/Linux).

## Источники

- https://github.com/zorander08/eyesimulation
- https://github.com/zorander08/eyesimulation-best-eye
- https://github.com/zorander08/eyesimulation-2nd-best-eye
