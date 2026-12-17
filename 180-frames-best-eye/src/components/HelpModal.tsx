import { HelpCircle, X } from 'lucide-react';

export function HelpModal({ onClose }: { onClose: () => void }) {
  const shortcuts = [
    ['Space', 'Моргнуть'],
    ['P', 'Переключить ASCII ↔ Pixel RGB (работает и в RU)'],
    ['1 / 2 / 3', 'Сущность / Мужской / Женский'],
    ['Стрелки', 'Быстрый перевод взгляда'],
    ['` или /', 'Открыть командную строку'],
    ['H', 'Скрыть / показать панель управления'],
    ['Z', 'Чистый экран (Zen-режим)'],
    ['F', 'Полноэкранный режим'],
    ['R', 'Сбросить масштаб и взгляд в центр'],
    ['Колесо мыши', 'Приблизить / отдалить (2× клик — сброс)'],
    ['Клик по сцене', 'Направить взгляд (по центру — реакция)'],
  ];

  const commands = [
    ['anatomy feminine', 'Переключить на женскую модель (или entity / masculine)'],
    ['rage 95 / hunt', 'Ярость / охота — зрачок сужается в кошачью щель у всех моделей'],
    ['style pixel', 'Полноцветный Pixel RGB (▀▄ / HD) или любой из 8 ASCII-стилей'],
    ['sadness 95 / tear', 'Включить грусть со слезами или пустить одну каплю слезы'],
    ['color biolum', 'Выбрать цветовую палитру (10 режимов)'],
    ['iris sapphire', 'Изменить цвет радужки (15 палитр)'],
    ['skin moonlight', 'Тон кожи век (7 оттенков) · lash frost — цвет ресниц'],
    ['look left / center', 'Направить взгляд вручную'],
    ['ansi / text / json / png', 'Экспорт .ans, .txt, .json конфигурации или PNG-снимка'],
    ['reset', 'Сбросить все параметры к исходным'],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="panel-in flex max-h-[84vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#0b0d13] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-[14px] font-semibold text-zinc-100">Управление и команды</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="studio-scroll space-y-5 overflow-y-auto px-5 py-4 text-[12px]">
          <div className="space-y-2">
            <h3 className="text-[10.5px] font-semibold tracking-[0.11em] text-zinc-400 uppercase">Горячие клавиши</h3>
            <div className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.075] bg-white/[0.015]">
              {shortcuts.map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between gap-3 px-3 py-2">
                  <kbd className="rounded-md border border-white/12 bg-black/50 px-2 py-0.5 font-mono text-[10.5px] text-zinc-200">
                    {k}
                  </kbd>
                  <span className="text-right text-zinc-400">{desc}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-[10.5px] font-semibold tracking-[0.11em] text-zinc-400 uppercase">Команды консоли</h3>
            <div className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.075] bg-white/[0.015]">
              {commands.map(([cmd, desc]) => (
                <div key={cmd} className="flex flex-col gap-0.5 px-3 py-2">
                  <code className="font-mono text-[11px] text-[var(--accent)]">{cmd}</code>
                  <span className="text-[11px] text-zinc-400">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
