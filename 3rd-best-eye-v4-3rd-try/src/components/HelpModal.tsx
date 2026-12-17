import { Eye, Info, Keyboard, Terminal } from 'lucide-react';
import { WASM_BYTES_LEN, WASM_VERSION } from '@/eye';
import { Modal } from './Modal';

const SHORTCUTS: Array<[string, string]> = [
  ['1 / 2 / 3', 'Профиль: Entity / Masculine / Feminine'],
  ['← → ↑ ↓', 'Направить взгляд (когда фокус не в поле ввода)'],
  ['Пробел', 'Моргнуть'],
  ['P', 'Переключить ASCII ⇄ Pixel'],
  ['H или Z', 'Zen-режим: только глаз'],
  ['/', 'Открыть или скрыть консоль команд'],
  ['?', 'Открыть эту справку'],
  ['Esc', 'Закрыть окно, выйти из Zen или снять hover-превью'],
];

const COMMANDS: Array<[string, string]> = [
  ['anatomy feminine', 'Сменить анатомию'],
  ['emotion strongly-in-love', 'Эмоция и её интенсивность'],
  ['style pixel', 'Режим рендера: ascii, dense, extended, … pixel'],
  ['color ansi256', 'Цветовая система'],
  ['pixel hd', 'Half-block или HD-пиксели'],
  ['iris cerulean-aria', 'Радужка'],
  ['skin porcelain-white', 'Тон кожи'],
  ['pupil heart', 'Форма зрачка'],
  ['heart size 0.64', 'Размер сердечного зрачка'],
  ['behavior follow', 'Поведение взгляда'],
  ['look left', 'Взгляд: left/right/up/down/center или yaw pitch'],
  ['hello', 'Дружелюбное приветствие'],
  ['snapshot', 'Сохранить PNG'],
  ['ansi', 'Скачать ANSI-кадр'],
  ['text', 'Скачать текстовый кадр'],
  ['api', 'Документация API и экспорт'],
];

const POINTER: Array<[string, string]> = [
  ['Движение мыши / пальца', 'Взгляд следует за курсором'],
  ['Клик по глазу', 'Взгляд в точку; клик ближе к центру — «тыкание»'],
  ['Двойной клик', 'Сбросить зум к 1.00×'],
  ['Колесо мыши', 'Зум 0.55×…2.00×'],
  ['GazePad', 'Мышью, пальцем или стрелками; Home — в центр'],
];

export function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="Справка"
      subtitle={`UNCANNY EYE ${WASM_VERSION} · Rust/WASM ${(WASM_BYTES_LEN / 1024).toFixed(1)} KiB · офлайн`}
      icon={<Keyboard className="h-4 w-4" />}
      onClose={onClose}
      size="xl"
    >
      <div className="space-y-5">
        <div className="flex items-start gap-2.5 rounded-xl border border-[#d8b87c]/20 bg-[#d8b87c]/[0.06] p-3.5 text-[11.5px] leading-relaxed text-white/65">
          <Eye className="mt-0.5 h-4 w-4 shrink-0 text-[#d8b87c]" />
          <p>
            Это один процедурный глаз: геометрия, анимация, эмоции, палитры, ASCII-глифы и пиксельный рендер считаются
            в Rust-ядре, скомпилированном в WebAssembly. Интерфейс — тонкая React-обвязка; отдельных «старых движков»
            или переключателей legacy здесь нет.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <section aria-labelledby="help-shortcuts">
            <h3 id="help-shortcuts" className="mb-2 text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/40">
              Горячие клавиши
            </h3>
            <div className="space-y-1.5">
              {SHORTCUTS.map(([keys, description]) => (
                <div
                  key={keys}
                  className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.025] px-3 py-1.5 text-[11.5px]"
                >
                  <span className="text-white/65">{description}</span>
                  <kbd className="shrink-0 rounded border border-white/15 bg-black/50 px-1.5 py-0.5 font-mono-raw text-[10px] text-[#f0d5a0]">
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="help-pointer">
            <h3 id="help-pointer" className="mb-2 text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/40">
              Указатель и сенсорный ввод
            </h3>
            <div className="space-y-1.5">
              {POINTER.map(([gesture, description]) => (
                <div
                  key={gesture}
                  className="flex items-start justify-between gap-3 rounded-lg bg-white/[0.025] px-3 py-1.5 text-[11.5px]"
                >
                  <span className="text-white/65">{description}</span>
                  <span className="shrink-0 text-right font-mono-raw text-[10px] text-[#e6c992]">{gesture}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-white/40">
              На телефоне потяните за площадку взгляда или просто проведите пальцем по глазу. Панель инспектора
              открывается кнопкой «Настройки».
            </p>
          </section>
        </div>

        <section aria-labelledby="help-commands">
          <h3 id="help-commands" className="mb-2 flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/40">
            <Terminal className="h-3.5 w-3.5" /> Консоль команд ( / )
          </h3>
          <div className="grid gap-x-5 gap-y-1.5 sm:grid-cols-2">
            {COMMANDS.map(([command, description]) => (
              <div key={command} className="flex items-baseline justify-between gap-3 text-[11.5px]">
                <code className="shrink-0 font-mono-raw text-[10.5px] text-[#e6c992]">{command}</code>
                <span className="text-right text-white/50">{description}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-white/40">
            Подсказки по автодополнению — Tab, история — ↑ и ↓. Команды чувствительны к регистру параметров: значения
            пишите строчными латинскими буквами.
          </p>
        </section>

        <section aria-labelledby="help-about" className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
          <h3 id="help-about" className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-medium text-[#ece8e1]">
            <Info className="h-3.5 w-3.5 text-[#d8b87c]" /> О версии и честных цифрах
          </h3>
          <ul className="space-y-1 text-[11px] leading-relaxed text-white/50">
            <li>· Версия продукта {WASM_VERSION}: одно Rust-ядро, один WASM-модуль, один офлайн-файл dist/index.html.</li>
            <li>· Цикл рендера не имеет искусственного капа 60/69 FPS: каждый rAF-кадр попадает в рендер.</li>
            <li>
              · «180 Гц» — это цель и режим адаптивного масштаба, а не гарантия. Фактическая плавность зависит от
              дисплея, размера кадра и стиля; нажмите «Замеры», чтобы измерить её на своей машине.
            </li>
            <li>· Профиль «Entity», «Masculine» и «Feminine» — части одного ядра, а не разные движки.</li>
          </ul>
        </section>
      </div>
    </Modal>
  );
}
