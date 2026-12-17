import { Camera, ClipboardCopy, Code2, Cpu, Download, FileText, Play, X } from 'lucide-react';
import type { EyeController } from '../eye/controller';

interface Props {
  controller: EyeController;
  onExport: (kind: 'ansi' | 'ansi256' | 'text' | 'copy' | 'png') => void;
  onClose: () => void;
}

export function ApiDocsModal({ controller, onExport, onClose }: Props) {
  const runDemo = () => {
    onClose();
    controller.log('[demo] запуск сценария внешнего AI-агента…', 'api');
    controller.setEmotion('focus', { intensity: 0.9, silent: true });
    controller.setTarget(-0.55, -0.08, { duration: 1.4 });
    setTimeout(() => {
      controller.setEmotion('shock', { intensity: 0.95, silent: true });
      controller.setTarget(0, 0, { duration: 1.2 });
    }, 1500);
    setTimeout(() => {
      controller.setEmotion('sadness', { intensity: 0.95, silent: true });
      controller.setTarget(0.08, 0.28, { duration: 2.0 });
    }, 3000);
    setTimeout(() => {
      controller.setEmotion('love', { intensity: 0.9, silent: true });
      controller.setTarget(0, 0, { duration: 2.0 });
      controller.blink({ slow: 2.2 });
    }, 5200);
    setTimeout(() => {
      controller.setEmotion('neutral', { intensity: 0.9, silent: true });
      controller.log('[demo] сценарий завершён.', 'api');
    }, 7600);
  };

  const btn =
    'flex items-center gap-1.5 rounded-xl border border-[#242a36] bg-[#10131a] px-3 py-1.5 text-[11.5px] text-[#cfd4dc] transition-colors hover:border-[#d4af6a] hover:text-[#f5f1ea]';

  return (
    <div className="fade-in fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="rise max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#232834] bg-[#0b0d12] shadow-2xl studio-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 flex items-center gap-2 border-b border-[#191d26] bg-[#0f1218]/95 px-5 py-3.5 text-[13px] font-semibold text-[#ece8e1] backdrop-blur">
          <Code2 className="h-4 w-4 text-[#d4af6a]" />
          Архитектура, API v3.0 для AI-агента и экспорт
          <button
            type="button"
            className="ml-auto rounded-lg p-1 text-[#828a98] hover:bg-[#191d26] hover:text-[#ece8e1]"
            onClick={onClose}
            aria-label="Закрыть"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 px-5 py-4 text-[12px] leading-relaxed text-[#9ea6b4]">
          <p>
            <span className="font-medium text-[#ece8e1]">Uncanny Eye v3.0</span> построен как модульная
            процедурная оболочка без готовых изображений — готова к подключению к внешнему AI-агенту.
            Все 3 анатомические модели работают через единую систему эмоций, анимации и рендеринга.
          </p>

          <div className="grid gap-2 text-[11px] sm:grid-cols-2">
            {[
              ['src/eye/profiles.ts', '3 независимых профиля (Entity, Masculine, Feminine), палитры и пресеты'],
              ['src/eye/anatomy.ts', 'Геометрия век, складок, надбровья, зрачка и изогнутых ресниц'],
              ['src/eye/emotions.ts', '11 эмоций, интенсивность, импульсы и плавность переходов'],
              ['src/eye/animation.ts', 'Пружинные саккады, моргание, дыхание, накопление и падение слёз'],
              ['src/eye/behavior.ts', 'Автономные фиксации, слежение, чтение, сканирование, REM-сон'],
              ['src/eye/glyphs.ts', '7 стилей ASCII/символов, включая пользовательский набор'],
              ['src/eye/renderer.ts', 'Движок ASCII и самостоятельный Pixel RGB (ANSI True Color ▀/▄)'],
              ['src/eye/controller.ts', 'Единый контроллер + мост window.__UNCANNY_EYE__ и postMessage'],
            ].map(([file, desc]) => (
              <div key={file} className="rounded-xl border border-[#181c24] bg-[#0e1117] p-2.5">
                <div className="font-mono-plain text-[11px] font-medium text-[#dbb874]">{file}</div>
                <div className="mt-0.5 text-[10.5px] text-[#7e8694]">{desc}</div>
              </div>
            ))}
          </div>

          <div className="border-t border-[#181c24] pt-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#828a98]">
                <Cpu className="h-3.5 w-3.5 text-[#d4af6a]" /> Управление из AI-агента
              </div>
              <button
                type="button"
                onClick={runDemo}
                className="flex items-center gap-1.5 rounded-xl bg-[#d4af6a] px-3 py-1.5 text-[11px] font-semibold text-[#110d06] hover:bg-[#e5c484]"
              >
                <Play className="h-3 w-3" /> Демо-сценарий
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-[#1a1e27] bg-[#06070a] p-3.5 font-mono-plain text-[10.5px] leading-relaxed text-[#c6ccd4]">{`// 1. Встраивание в React / TypeScript
import { EyeController } from './eye';
import { EyeCanvas } from './components/EyeCanvas';

const eye = new EyeController({ anatomy: 'feminine', renderMode: 'pixel' });
eye.setAnatomy('masculine');               // 'entity' | 'masculine' | 'feminine'
eye.setRenderMode('ascii');                // 'ascii' | 'pixel'
eye.setStyle('etching');                   // ascii | dense | punctuation | extended | ...
eye.setEmotion('love', { intensity: 0.9 });
eye.setTarget(0.45, -0.15);                // взгляд в координатах [-1..1]
eye.setColorMode('biolum');
eye.setAnimation({ speed: 1.1, blinkRate: 0.8, smoothness: 1.2 });

// 2. В браузере / DevTools / Playwright / Electron
window.__UNCANNY_EYE__.setAnatomy('entity');
window.__UNCANNY_EYE__.setEmotion('sadness', 1.0);
window.__UNCANNY_EYE__.getTelemetry();

// 3. Через postMessage (из родительского окна / iframe)
frame.contentWindow.postMessage({
  source: 'uncanny-eye-agent',
  id: 'req-1',
  method: 'setEmotion',
  args: ['focus', 0.85],
}, '*');`}</pre>
          </div>

          <div className="border-t border-[#181c24] pt-4">
            <div className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#828a98]">
              Экспорт текущего кадра
            </div>
            <p className="mb-3 text-[11px] text-[#838b99]">
              В режиме <span className="text-[#ece8e1]">Pixel RGB</span> файлы <code className="font-mono-plain text-[#dbb874]">.ans</code> содержат
              настоящие 24-битные ANSI-последовательности с полублоками <code className="font-mono-plain text-[#dbb874]">▀</code> и <code className="font-mono-plain text-[#dbb874]">▄</code> для отображения прямо в терминале (<code className="font-mono-plain">cat uncanny-eye.ans</code>).
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => onExport('png')} className={btn}>
                <Camera className="h-3.5 w-3.5 text-[#d4af6a]" /> PNG
              </button>
              <button type="button" onClick={() => onExport('ansi')} className={btn}>
                <Download className="h-3.5 w-3.5 text-[#d4af6a]" /> .ans (24-bit)
              </button>
              <button type="button" onClick={() => onExport('ansi256')} className={btn}>
                <Download className="h-3.5 w-3.5 text-[#d4af6a]" /> .ans (256)
              </button>
              <button type="button" onClick={() => onExport('text')} className={btn}>
                <FileText className="h-3.5 w-3.5 text-[#d4af6a]" /> .txt
              </button>
              <button type="button" onClick={() => onExport('copy')} className={btn}>
                <ClipboardCopy className="h-3.5 w-3.5 text-[#d4af6a]" /> ANSI в буфер
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
