# UNCANNY EYE — 3D Best Eye

Проект **Gemini 4 Carbon** из Arena AI: процедурный интерактивный глаз
(UNCANNY EYE), вариант «3D Best Eye» эволюции проекта.

## Стек

- React 19 + TypeScript
- Vite 7 + Tailwind CSS 4
- `vite-plugin-singlefile` — сборка в один HTML-файл

## Структура

- `src/eye/` — ядро симуляции: анатомия, анимация, поведение, контроллер,
  эмоции, глифы, палитры, профили, рендерер, типы.
- `src/components/` — `EyeCanvas`, `EyePreview`, `ControlPanel`, `CliDrawer`,
  `ApiDocsModal`, `HelpModal`, `UiPrimitives`.
- `src/App.tsx`, `src/main.tsx`, `index.html`.

## Запуск

```powershell
npm install
npm run dev
```

## Сборка

```powershell
npm run build
```

Результат: `dist/index.html` (единый файл).
