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
| `1st-best-eye-v4-3rd-try/` | React/Vite UI + `unified-rust` (Cargo-воркспейс core/wasm/cli). Аудит-скриншоты в `_audit_tmp` в репозиторий не залиты. |
| `2nd-best-eye-v4-3rd-try/` | Next.js 16 + PostgreSQL/Drizzle dashboard (аудит, бенчмарки, пресеты, скины, экспорт blueprint) + `unified-rust` v4.1 с целью 180 Hz. README и замеры улучшений — в `unified-rust/README.md`. |
| `3rd-best-eye-v4-3rd-try/` | React/Vite UI вокруг движка `src/engines/v180` (180-кадровая анимация), аудит-панели, визуальные референсы, unified adapter. Без Rust. |

В папках v4 также лежат `legacy/` (исходные TS-проекты) и `docs/` со
скриншотами/референсами, где они есть. Сборки `target/` в репозиторий не
попали.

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
cd 5th-best-eye-v4-2nd-try
npm install
npm run dev          # разработка
npm run build        # единый файл dist/index.html
```

Rust-часть (если нужно пересобрать WASM):

```powershell
rustup target add wasm32-unknown-unknown
./scripts/build-wasm.sh
cargo test --workspace
```

## Источники

- https://github.com/zorander08/eyesimulation
- https://github.com/zorander08/eyesimulation-best-eye
- https://github.com/zorander08/eyesimulation-2nd-best-eye
