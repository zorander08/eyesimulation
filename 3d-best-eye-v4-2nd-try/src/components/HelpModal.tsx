import { X } from 'lucide-react';

const KEYS: [string, string][] = [
  ['1 / 2 / 3', 'Переключить профиль: Entity / Masculine / Feminine'],
  ['Space', 'Моргнуть'],
  ['P', 'Переключить ASCII ↔ Pixel RGB'],
  ['Стрелки', 'Быстрый взгляд влево / вправо / вверх / вниз'],
  ['Клик в центр', 'Реакция на касание (испуг / прищур)'],
  ['Колесо мыши', 'Приближение / отдаление'],
  ['/', 'Открыть консоль CLI'],
  ['H', 'Режим чистого экрана (Zen)'],
  ['?', 'Показать справку по клавишам'],
  ['Esc', 'Закрыть окно / выйти из Zen'],
];

export function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="modal-in w-full max-w-md overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0b0d12] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <h2 className="text-[14.5px] font-semibold text-[#f2eee7]">Горячие клавиши</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-white/45 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="divide-y divide-white/[0.06] px-5 py-2">
          {KEYS.map(([k, desc]) => (
            <div key={k} className="flex items-center justify-between gap-3 py-2 text-[12px]">
              <span className="text-white/65">{desc}</span>
              <kbd className="shrink-0 rounded-md border border-white/[0.12] bg-white/[0.05] px-2 py-0.5 font-mono-raw text-[10.5px] text-[#e6c992]">
                {k}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
