import { Camera, Code2, Copy, Download, FileCode, FileText, X } from 'lucide-react';
import { WASM_BYTE_LENGTH } from '../wasm/uncanny_eye_wasm_bytes';
import type { ExportKind } from '../eye';

interface ApiModalProps {
  onExport: (kind: ExportKind) => void;
  onClose: () => void;
}

const SNIPPET = `const eye = window.__UNCANNY_EYE__; // v4.0-rust-wasm

// Анатомические профили
eye.setAnatomy('masculine'); // v2 second-best-eye
eye.setAnatomy('feminine');  // v3 3d-best-eye
eye.setAnatomy('entity');    // v1 best-eye

// Эмоции (12 шт.) и новые механики зрачка
eye.setEmotion('rage', 1.0);
eye.setRageSlit(1.15);

eye.setEmotion('love', 1.0);
eye.setLoveDilation({ max: 0.90, strength: 1.2 });

eye.setEmotion('strongly-in-love', 1.0);
eye.setHeartPupil({
  enabled: true, size: 0.60, color: '#ff4c94',
  glow: 1.2, pulseSpeed: 1.4, pulseAmount: 0.8
});

// Кожа (только веки/кожа — не окрашивает склеру)
eye.setSkin('stylized-black');
eye.setSkinAdjust({ hue: 0, brightness: 0.05, saturation: 0, temperature: -0.2 });

// Рендеринг, взгляд, детерминированный seed
eye.setRenderMode('extended'); // или 'pixel', 'ascii', 'dense', 'etching'...
eye.setPixelOptions({ mode: 'hd', smoothing: true });
eye.lookAt(0.35, -0.1, 2.5);
eye.blink({ double: true });
eye.setSeed(1977);
console.log(eye.exportANSI('truecolor'));`;

const IFRAME_SNIPPET = `iframe.contentWindow.postMessage({
  source: 'uncanny-eye-agent',
  id: 'req-1',
  method: 'setEmotion',
  args: ['strongly-in-love', 1.0]
}, '*');`;

export function ApiModal({ onExport, onClose }: ApiModalProps) {
  const btn =
    'flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11.5px] text-[#e6e2da] transition-colors hover:border-[#d8b87c]/50 hover:bg-[#d8b87c]/12 hover:text-[#f5dfb2]';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="modal-in flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0b0d12] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#d8b87c]/14 text-[#d8b87c]">
              <Code2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[14px] font-semibold text-[#f2eee7]">API для AI-агента и экспорт</h2>
              <p className="font-mono-raw text-[10px] text-white/45">
                window.__UNCANNY_EYE__ · v4.0-rust-wasm · WASM {(WASM_BYTE_LENGTH / 1024).toFixed(1)} KB
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white"
            aria-label="Закрыть"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="ui-scroll space-y-5 overflow-y-auto p-5">
          <div className="space-y-2">
            <div className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">
              Экспорт текущего кадра и конфигурации
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <button type="button" onClick={() => onExport('png')} className={btn}>
                <Camera className="h-3.5 w-3.5 text-[#d8b87c]" /> Снимок PNG
              </button>
              <button type="button" onClick={() => onExport('json')} className={btn}>
                <FileCode className="h-3.5 w-3.5 text-[#d8b87c]" /> Конфиг JSON
              </button>
              <button type="button" onClick={() => onExport('ansi')} className={btn}>
                <Download className="h-3.5 w-3.5 text-[#d8b87c]" /> ANSI 24-bit
              </button>
              <button type="button" onClick={() => onExport('ansi256')} className={btn}>
                <Download className="h-3.5 w-3.5 text-[#d8b87c]" /> ANSI 256
              </button>
              <button type="button" onClick={() => onExport('text')} className={btn}>
                <FileText className="h-3.5 w-3.5 text-[#d8b87c]" /> Текст (.txt)
              </button>
              <button type="button" onClick={() => onExport('copy')} className={btn}>
                <Copy className="h-3.5 w-3.5 text-[#d8b87c]" /> Копировать ANSI
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">
              JavaScript API (совместим с v3.0)
            </div>
            <pre className="ui-scroll overflow-x-auto rounded-xl border border-white/[0.08] bg-[#060709] p-3.5 font-mono-raw text-[11px] leading-relaxed text-[#dfd9cd]">
              {SNIPPET}
            </pre>
          </div>

          <div className="space-y-2">
            <div className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">
              Управление из iframe (postMessage)
            </div>
            <pre className="ui-scroll overflow-x-auto rounded-xl border border-white/[0.08] bg-[#060709] p-3.5 font-mono-raw text-[11px] leading-relaxed text-[#b9c4d4]">
              {IFRAME_SNIPPET}
            </pre>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-[11px] text-white/60 sm:grid-cols-3">
            <div><span className="font-mono-raw text-[#e6c992]">1 / 2 / 3</span> — профиль</div>
            <div><span className="font-mono-raw text-[#e6c992]">Space</span> — моргнуть</div>
            <div><span className="font-mono-raw text-[#e6c992]">P</span> — ASCII / Pixel</div>
            <div><span className="font-mono-raw text-[#e6c992]">/</span> — консоль CLI</div>
            <div><span className="font-mono-raw text-[#e6c992]">H</span> — чистый экран</div>
            <div><span className="font-mono-raw text-[#e6c992]">← → ↑ ↓</span> — взгляд</div>
          </div>
        </div>
      </div>
    </div>
  );
}
