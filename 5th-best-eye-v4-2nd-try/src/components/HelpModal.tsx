import { HelpCircle, X } from 'lucide-react';

interface HelpModalProps {
  onClose: () => void;
}

const SHORTCUTS = [
  ['1 / 2 / 3', 'Переключить профиль: Entity / Masculine / Feminine'],
  ['Space', 'Моргнуть'],
  ['Стрелки ← → ↑ ↓', 'Посмотреть в выбранном направлении'],
  ['P', 'Быстрое переключение ASCII ↔ Pixel RGB'],
  ['H', 'Чистый экран (Zen-режим)'],
  ['/', 'Открыть встроенную CLI-консоль'],
  ['Esc', 'Закрыть консоль / модальное окно / выйти из Zen'],
  ['Клик по глазу', 'Коснуться (моргание и реакция испуга)'],
  ['Клик по полю', 'Перевести взгляд в точку + лёгкое расширение зрачка'],
  ['Колесо мыши', 'Приближение / отдаление (двойной клик — сброс)'],
  ['Двойной клик по ползунку', 'Сброс параметра к значению по умолчанию'],
];

export function HelpModal({ onClose }: HelpModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="modal-in w-full max-w-lg overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0b0d12]/98 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#d8b87c]/35 bg-[#d8b87c]/12 text-[#d8b87c]">
              <HelpCircle className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[14.5px] font-semibold text-[#f2eee7]">Справка и горячие клавиши</h2>
              <p className="text-[11px] text-white/45">UNCANNY EYE v4.0 · Rust / WebAssembly</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="rounded-lg p-1.5 text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="ui-scroll max-h-[75dvh] space-y-4 overflow-y-auto px-5 py-4">
          <div className="divide-y divide-white/[0.05] overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.02]">
            {SHORTCUTS.map(([key, desc]) => (
              <div key={key} className="flex items-center justify-between gap-3 px-3 py-2 text-[11.5px]">
                <span className="text-white/65">{desc}</span>
                <kbd className="font-mono-raw shrink-0 rounded-md border border-white/[0.12] bg-black/50 px-2 py-0.5 text-[10px] text-[#e8c98e]">
                  {key}
                </kbd>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-[11.5px] leading-relaxed text-white/55">
            Вся симуляция, анатомия (<span className="text-[#ece8e1]">Masculine</span> из <code className="font-mono-raw text-[10.5px]">second-best-eye/</code>,{' '}
            <span className="text-[#ece8e1]">Feminine</span> из <code className="font-mono-raw text-[10.5px]">3d-best-eye/</code>,{' '}
            <span className="text-[#ece8e1]">Entity</span> Gemini 4), 12 эмоций, палитры и рендерер работают внутри скомпилированного Rust → WebAssembly модуля <code className="font-mono-raw text-[10.5px]">uncanny-core</code>.
          </div>
        </div>
      </div>
    </div>
  );
}
