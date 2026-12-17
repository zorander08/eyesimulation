import { useState } from 'react';
import { Camera, Check, ClipboardCopy, Code2, Copy, Download, FileJson, FileText, Play, X } from 'lucide-react';
import type { EyeController } from '../eye/controller';

export type ExportKind = 'png' | 'ansi' | 'ansi256' | 'text' | 'copy' | 'json';

interface ApiModalProps {
  controller: EyeController;
  onExport: (kind: ExportKind) => void;
  onClose: () => void;
}

const SNIPPET = `// 1. Встраивание компонента (React / TypeScript)
import { EyeController } from './eye';
import { EyeCanvas } from './components/EyeCanvas';

const eye = new EyeController({
  anatomy: 'feminine',        // 'entity' | 'masculine' | 'feminine'
  renderMode: 'pixel',        // 'ascii' | 'dense' | 'punctuation' | 'extended' | ... | 'pixel'
  emotion: 'neutral',
});

// 2. Управление через window.__UNCANNY_EYE__ (v3.0)
const api = window.__UNCANNY_EYE__;
api.setAnatomy('masculine', { applyLook: true });
api.setEmotion('love', 0.85);          // 11 эмоций + интенсивность 0..1
api.setTarget(0.45, -0.15, true);      // нормализованный взгляд [-1..1]
api.setRenderMode('fullcolor-ascii');  // или 'pixel' (ANSI ▀/▄ TrueColor)
api.setPixelOptions({ mode: 'halfblock', smoothing: true });
api.setCustomGlyphs('@#$%&*+=-/\\\\|~^<>', { autoSort: true, activate: true });
api.setColorMode('truecolor');         // 10 палитр + setBackdrop / setIris / setSkin
api.setAnimation({ speed: 1.0, blinkRate: 1.0, smoothness: 1.1 });
api.pulseEmotion('shock', 0.9, 1.1);
api.triggerTear();
api.blink({ slow: 1.8 });
const ansi = api.exportANSI('truecolor');

// 3. Через postMessage (из родительского окна / iframe AI-агента)
frame.contentWindow.postMessage({
  source: 'uncanny-eye-agent',
  id: 'req-1',
  method: 'setEmotion',
  args: ['focus', 0.9],
}, '*');`;

export function ApiModal({ controller, onExport, onClose }: ApiModalProps) {
  const [copied, setCopied] = useState(false);

  const runDemo = () => {
    onClose();
    controller.setEmotion('focus', { intensity: 0.9, silent: true });
    controller.setTarget(-0.45, -0.08, { duration: 1.5 });
    setTimeout(() => {
      controller.setEmotion('shock', { intensity: 0.95, silent: true });
      controller.setTarget(0, 0, { duration: 1.3 });
    }, 1500);
    setTimeout(() => {
      controller.setEmotion('fear', { intensity: 0.85, silent: true });
    }, 3000);
    setTimeout(() => {
      controller.setEmotion('love', { intensity: 0.9, silent: true });
      controller.setTarget(0, 0, { duration: 2.2 });
      controller.blink({ slow: 2.0 });
    }, 5000);
    setTimeout(() => {
      controller.setEmotion('neutral', { intensity: 0.9, silent: true });
    }, 7600);
  };

  const copySnippet = () => {
    navigator.clipboard?.writeText(SNIPPET).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }).catch(() => undefined);
  };

  const exportBtn =
    'flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-2 text-[11.5px] text-[#dcd8d0] transition-colors hover:border-[#d8b87c]/60 hover:bg-white/[0.06] hover:text-white';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="modal-in ui-scroll max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#0c0e13] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.07] bg-[#0c0e13]/95 px-5 py-3.5 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#d8b87c]/15 text-[#d8b87c]">
              <Code2 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-[14px] font-semibold text-[#f3efe8]">API для AI-агента и экспорт</h3>
              <p className="font-mono-raw text-[10px] text-white/40">UNCANNY EYE · Controller v3.0</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white/50 hover:bg-white/[0.07] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5 text-[12px] leading-relaxed text-white/65">
          <p>
            <span className="font-medium text-[#f0ece4]">EyeController</span> и{' '}
            <span className="font-medium text-[#f0ece4]">EyeCanvas</span> полностью отделены от панели
            управления. Внешний AI-агент может управлять анатомией, эмоциями, интенсивностью, взглядом,
            рендерингом, палитрой и анимацией напрямую, через глобальный мост или{' '}
            <code className="font-mono-raw text-[#e6c992]">postMessage</code>.
          </p>

          <div className="grid gap-2 sm:grid-cols-2">
            {[
              ['Эмоции (11)', 'setEmotion, setIntensity, pulseEmotion, triggerTear'],
              ['Взгляд и поведение', 'setTarget, lookAt, clearGaze, setBehavior'],
              ['Анатомия (3 модели)', 'setAnatomy, setAnatomyParams, resetAnatomy, applyPreset'],
              ['Рендеринг (9 режимов)', 'setRenderMode, togglePixelMode, setCustomGlyphs, setPixelOptions'],
              ['Цвет и оптика', 'setColorMode, setBackdrop, setIris, setSkin, setAppearance'],
              ['Анимация и события', 'setAnimation, blink, startle, setPaused, subscribe'],
            ].map(([title, methods]) => (
              <div key={title} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <div className="text-[11.5px] font-medium text-[#ece8e1]">{title}</div>
                <div className="mt-0.5 font-mono-raw text-[10px] text-[#d8b87c]/85">{methods}</div>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">
                Пример подключения
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={copySnippet}
                  className="flex items-center gap-1 rounded-lg border border-white/[0.09] px-2.5 py-1 text-[11px] text-white/70 hover:border-white/25 hover:text-white"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Скопировано' : 'Копировать'}
                </button>
                <button
                  type="button"
                  onClick={runDemo}
                  className="flex items-center gap-1.5 rounded-lg bg-[#d8b87c] px-2.5 py-1 text-[11px] font-semibold text-[#141009] hover:bg-[#e6c992]"
                >
                  <Play className="h-3 w-3" /> Демо-сценарий
                </button>
              </div>
            </div>
            <pre className="font-mono-raw ui-scroll overflow-x-auto rounded-xl border border-white/[0.07] bg-[#060709] p-3.5 text-[10.5px] leading-relaxed text-[#cfd4dc]">
              {SNIPPET}
            </pre>
          </div>

          <div className="space-y-2.5 border-t border-white/[0.07] pt-4">
            <div className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">
              Экспорт текущего кадра
            </div>
            <p className="text-[11px] text-white/45">
              В режиме <span className="text-white/75">Pixel RGB</span> экспорт ANSI формирует настоящие
              терминальные полублоки <span className="font-mono-raw text-[#e6c992]">▀ / ▄ / █</span> с
              раздельными цветами foreground и background (24-bit TrueColor или xterm-256).
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => onExport('png')} className={exportBtn}>
                <Camera className="h-3.5 w-3.5 text-[#d8b87c]" /> PNG
              </button>
              <button type="button" onClick={() => onExport('ansi')} className={exportBtn}>
                <Download className="h-3.5 w-3.5" /> .ans (24-bit)
              </button>
              <button type="button" onClick={() => onExport('ansi256')} className={exportBtn}>
                <Download className="h-3.5 w-3.5" /> .ans (256)
              </button>
              <button type="button" onClick={() => onExport('text')} className={exportBtn}>
                <FileText className="h-3.5 w-3.5" /> .txt
              </button>
              <button type="button" onClick={() => onExport('copy')} className={exportBtn}>
                <ClipboardCopy className="h-3.5 w-3.5" /> ANSI в буфер
              </button>
              <button type="button" onClick={() => onExport('json')} className={exportBtn}>
                <FileJson className="h-3.5 w-3.5" /> Конфиг JSON
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-white/[0.06] pt-3 font-mono-raw text-[10px] text-white/38">
            <span><kbd className="text-white/65">Space</kbd> моргнуть</span>
            <span><kbd className="text-white/65">←↑→↓</kbd> взгляд</span>
            <span><kbd className="text-white/65">1 / 2 / 3</kbd> модель</span>
            <span><kbd className="text-white/65">P</kbd> ASCII / Pixel</span>
            <span><kbd className="text-white/65">/</kbd> команда</span>
            <span><kbd className="text-white/65">H</kbd> скрыть UI</span>
          </div>
        </div>
      </div>
    </div>
  );
}
