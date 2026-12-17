import { Camera, ClipboardCopy, Code2, Cpu, Download, FileDown, FileText, Play, X } from 'lucide-react';
import type { EyeController } from '../eye/controller';

interface Props {
  controller: EyeController;
  onExport: (kind: 'python' | 'ansi' | 'ansi256' | 'text' | 'copy' | 'png') => void;
  onClose: () => void;
}

export function ApiDocsModal({ controller, onExport, onClose }: Props) {
  const runDemo = () => {
    onClose();
    controller.log('[demo] запуск сценария внешнего AI-агента…', 'api');
    controller.setEmotion('curiosity', { intensity: 0.9, silent: true });
    controller.setTarget(-0.6, -0.1, { duration: 1.4 });
    setTimeout(() => {
      controller.setEmotion('shock', { intensity: 1.0, silent: true });
      controller.setTarget(0, 0, { duration: 1.2 });
    }, 1500);
    setTimeout(() => {
      controller.setEmotion('suspicion', { intensity: 0.95, silent: true });
      controller.setTarget(0.55, 0.05, { duration: 1.6 });
    }, 3000);
    setTimeout(() => {
      controller.setEmotion('love', { intensity: 0.85, silent: true });
      controller.setTarget(0, 0, { duration: 2.0 });
      controller.blink({ slow: 2.2 });
    }, 4800);
    setTimeout(() => {
      controller.setEmotion('neutral', { intensity: 0.9, silent: true });
      controller.log('[demo] сценарий завершён.', 'api');
    }, 7400);
  };

  const btn =
    'flex items-center gap-1.5 border border-[#2a2f38] bg-[#12151b] px-3 py-1.5 text-[11px] text-[#cfd4dc] transition-colors hover:border-[#d1aa68] hover:text-[#f5f1ea]';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4" onClick={onClose}>
      <div
        className="rise max-h-[88dvh] w-full max-w-2xl overflow-y-auto border border-[#2a2f38] bg-[#0b0c0f] shadow-2xl term-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 flex items-center gap-2 border-b border-[#1d2026] bg-[#101217] px-4 py-3 text-[12px] text-[#e4dfd6]">
          <Code2 className="h-4 w-4 text-[#d1aa68]" />
          архитектура, API для AI-агента и eye.py
          <button className="ml-auto text-[#8a9099] hover:text-[#e4dfd6]" onClick={onClose} aria-label="Закрыть">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-4 py-4 text-[11.5px] leading-relaxed text-[#a0a6af]">
          <p>
            <span className="text-[#e6e1d8]">Uncanny Eye</span> построен как независимый процедурный
            организм без единого изображения. Вся логика разделена на модули, чтобы его можно было
            встроить в любой терминал или интерфейс AI-агента:
          </p>

          <div className="grid gap-1.5 text-[11px] sm:grid-cols-2">
            {[
              ['src/eye/anatomy.ts', '3D-геометрия мантии, асимметричной апертуры, W- и щелевого зрачка, нитей'],
              ['src/eye/emotions.ts', '14 эмоций, интенсивность, импульсы и плавные асимметричные переходы'],
              ['src/eye/behavior.ts', 'нецикличные фиксации, скука, чтение, скан, REM-сон, третье веко'],
              ['src/eye/animation.ts', 'пружинные саккады, микросаккады, рефлекс зрачка, дрожь и дыхание'],
              ['src/eye/glyphs.ts', '8 независимых наборов символов с семантикой контуров и волокон'],
              ['src/eye/palettes.ts', '10 цветовых систем (TrueColor, 256, 16+Байер, биолюм., термо и др.)'],
              ['src/eye/renderer.ts', 'посимвольный рендерер + экспорт ANSI / diff-ANSI / TXT'],
              ['src/eye/controller.ts', 'единый контроллер + мост window.__UNCANNY_EYE__ и postMessage'],
            ].map(([file, desc]) => (
              <div key={file} className="border border-[#1a1e24] bg-[#0f1116] p-2">
                <div className="font-medium text-[#d6b272]">{file}</div>
                <div className="mt-0.5 text-[10px] text-[#838992]">{desc}</div>
              </div>
            ))}
          </div>

          <div className="border-t border-[#1d2026] pt-3">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8a9099]">
                <Cpu className="h-3.5 w-3.5 text-[#d1aa68]" /> управление из внешнего AI-агента
              </div>
              <button
                onClick={runDemo}
                className="flex items-center gap-1.5 border border-[#d1aa68] bg-[#1e1a12] px-2.5 py-1 text-[10.5px] font-medium text-[#f0d399] hover:bg-[#d1aa68] hover:text-[#120e08]"
              >
                <Play className="h-3 w-3" /> запустить демо-сценарий
              </button>
            </div>
            <pre className="overflow-x-auto border border-[#1d2026] bg-[#060709] p-3 text-[10.5px] leading-relaxed text-[#c6ccd4]">{`// 1. Встраивание в React / TypeScript
import { EyeController } from './eye';
import { EyeCanvas } from './components/EyeCanvas';

const eye = new EyeController({ emotion: 'curiosity', glyphStyle: 'ascii' });
eye.setEmotion('suspicion', { intensity: 0.9 });
eye.setTarget(0.5, -0.2);          // нормализованный взгляд [-1..1]
eye.pulseEmotion('shock', 1.0);    // короткий эмоциональный импульс
eye.nictitate(0.9);                // полупрозрачное третье веко

// 2. В браузере / из DevTools / Playwright / Electron
window.__UNCANNY_EYE__.setEmotion('rage', 0.95);
window.__UNCANNY_EYE__.getTelemetry();

// 3. Через postMessage (из родительского окна / iframe)
frame.contentWindow.postMessage({
  source: 'uncanny-eye-agent',
  id: 'req-1',
  method: 'setEmotion',
  args: ['love', 0.85],
}, '*');`}</pre>
          </div>

          <div className="border-t border-[#1d2026] pt-3">
            <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8a9099]">
              настоящий терминал (Python, 0 зависимостей) и экспорт
            </div>
            <p className="mb-2.5 text-[11px]">
              <span className="text-[#e4dfd6]">eye.py</span> воспроизводит тот же нечеловеческий организм
              в Windows Terminal, PowerShell, iTerm2, kitty и Linux. Поддерживает дифференциальную
              перерисовку, мышь SGR 1006, 14 эмоций, стили символов, цветовые режимы и режим
              <code className="mx-1 text-[#d6b272]">--stdin-json</code> для управления агентом по пайпу.
            </p>
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              <button
                onClick={() => onExport('python')}
                className="flex items-center gap-1.5 border border-[#d1aa68] bg-[#d1aa68] px-3 py-1.5 text-[11px] font-semibold text-[#120e08] hover:bg-[#e3be7c]"
              >
                <FileDown className="h-3.5 w-3.5" /> скачать eye.py
              </button>
              <button onClick={() => onExport('ansi')} className={btn}>
                <Download className="h-3.5 w-3.5" /> .ans (24-bit)
              </button>
              <button onClick={() => onExport('ansi256')} className={btn}>
                <Download className="h-3.5 w-3.5" /> .ans (256)
              </button>
              <button onClick={() => onExport('text')} className={btn}>
                <FileText className="h-3.5 w-3.5" /> .txt (ASCII)
              </button>
              <button onClick={() => onExport('copy')} className={btn}>
                <ClipboardCopy className="h-3.5 w-3.5" /> ANSI в буфер
              </button>
              <button onClick={() => onExport('png')} className={btn}>
                <Camera className="h-3.5 w-3.5" /> PNG
              </button>
            </div>
            <pre className="overflow-x-auto border border-[#1d2026] bg-[#060709] p-2.5 text-[10.5px] text-[#8e959f]">{`python eye.py --style ascii --color truecolor --fill veil
python eye.py --style symbolic --color biolum --emotion awe
python eye.py --style etching --color mono --fill void
python eye.py --color 16 --emotion suspicion --once
echo '{"cmd":"emotion","value":"rage","intensity":1}' | python eye.py --stdin-json`}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}
