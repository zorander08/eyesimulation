# UNCANNY EYE — объединённый репозиторий

Два варианта процедурного интерактивного глаза (проект Gemini 4 Carbon из Arena AI):

| Папка | Проект |
|---|---|
| `best-eye/` | **UNCANNY EYE — Best eye** (`eyesimulation-best-eye`): React 19 + TypeScript + Vite 7 + Tailwind 4, ASCII / ANSI / Pixel-рендеринг, единый HTML-файл. |
| `second-best-eye/` | **UNCANNY EYE — 2nd best eye** (`eyesimulation-2nd-best-eye`): тот же стек, ASCII / Dense / Color / Pixel-рендеринг, свой набор контролов и инспектора. |
| корень (`src/`, `index.html`, …) | Ранняя версия **Interactive Terminal Eye**: React-глаз + standalone ASCII/ANSI-глаз `src/assets/eye.py`. |

## Задание для облачного агента

Задача «объединить два варианта глаза в лучший продукт и переписать на Rust»
описана в [`CLOUD_AGENT_TASK.md`](CLOUD_AGENT_TASK.md).

## Быстрый запуск вариантов

```powershell
cd best-eye
npm install
npm run dev          # сборка одного файла: npm run build -> dist/index.html

cd ../second-best-eye
npm install
npm run dev
```

## Источники

- https://github.com/zorander08/eyesimulation-best-eye
- https://github.com/zorander08/eyesimulation-2nd-best-eye
- https://github.com/zorander08/eyesimulation
