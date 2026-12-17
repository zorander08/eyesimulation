import { useState } from 'react';
import { Camera, Check, Code2, Copy, Download, FileCode, FileText, Terminal, X } from 'lucide-react';
import type { EyeController } from '../wasm/controller';
import type { ExportKind } from '../wasm/types';

interface ApiModalProps {
  controller: EyeController;
  onExport: (kind: ExportKind) => void;
  onClose: () => void;
}

const API_SNIPPET = `const eye = window.__UNCANNY_EYE__; // v4.0 · rust-wasm

// Профили: 'feminine' (v3) | 'masculine' (v2) | 'entity'
eye.setAnatomy('masculine');

// Эмоции (12 шт.) и интенсивность
eye.setEmotion('rage', 1.0);              // узкий вертикальный зрачок
eye.setEmotion('love', 1.0);              // сильное расширение зрачка
eye.setEmotion('strongly-in-love', 1.0);  // зрачок-сердце

// Настройки зрачка и сердца
eye.setPupilReactions({
  rageSlitStrength: 1.0,
  loveDilationMax: 0.92,
  heartEnabled: true,
  heartSize: 0.52,
  heartColor: '#ff4d91',
  heartGlow: 1.15,
  heartPulseSpeed: 1.6,
  heartPulseAmount: 0.16,
});

// Кожа (14 пресетов + HSV/температура, не окрашивает склеру/радужку)
eye.setSkin('deep-ebony');
eye.setSkinAdjust({ hue: 0, brightness: 1.0, saturation: 1.0, temperature: -0.1 });

// Взгляд, моргание, детерминированный seed, рендер
eye.setTarget(0.35, -0.15, false);
eye.blink({ double: true });
eye.setRenderMode('extended'); // pixel | ascii | dense | extended | fullcolor-ascii | ...
eye.setSeed(1977);
const ansi = eye.exportANSI('truecolor');

// Управление из внешнего iframe / AI-агента:
window.postMessage({
  source: 'uncanny-eye-agent',
  id: 'req-1',
  method: 'setEmotion',
  args: ['strongly-in-love', 1.0],
}, '*');`;

export function ApiModal({ controller, onExport, onClose }: ApiModalProps) {
  const [copied, setCopied] = useState(false);
  const tel = controller.getTelemetry();

  const copySnippet = () => {
    navigator.clipboard
      ?.writeText(API_SNIPPET)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => undefined);
  };

  const exports: { kind: ExportKind; label: string; desc: string; icon: typeof Camera }[] = [
    { kind: 'png', label: 'Снимок PNG', desc: 'Текущий кадр с холста', icon: Camera },
    { kind: 'ansi', label: 'ANSI 24-bit (.ans)', desc: 'TrueColor для терминала', icon: Terminal },
    { kind: 'ansi256', label: 'ANSI-256 (.ans)', desc: 'xterm-256 с дизерингом', icon: FileCode },
    { kind: 'text', label: 'Текст (.txt)', desc: 'Чистые символы без кодов', icon: FileText },
    { kind: 'copy', label: 'Копировать ANSI', desc: 'В буфер обмена', icon: Copy },
    { kind: 'json', label: 'Конфиг (.json)', desc: 'Полное состояние EyeConfig', icon: Download },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="modal-in flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0b0d12]/96 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Code2 className="h-4 w-4 text-[#d8b87c]" />
            <div>
              <h2 className="text-[14px] font-semibold text-[#f2eee7]">Экспорт и API для AI-агента</h2>
              <p className="font-mono-raw text-[10px] text-white/42">
                window.__UNCANNY_EYE__ · v4.0 · rust-wasm ({(tel.wasmBytes / 1024).toFixed(1)} KB)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="rounded-lg p-1.5 text-white/45 transition-colors hover:bg-white/[0.07] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="ui-scroll space-y-5 overflow-y-auto p-5">
          <div className="space-y-2.5">
            <div className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">
              Экспорт текущего кадра
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {exports.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => onExport(item.kind)}
                    className="flex flex-col items-start gap-1 rounded-xl border border-white/[0.075] bg-white/[0.025] p-3 text-left transition-all hover:border-[#d8b87c]/50 hover:bg-[#d8b87c]/[0.06]"
                  >
                    <Icon className="h-4 w-4 text-[#d8b87c]" />
                    <span className="mt-1 text-[12px] font-medium text-[#ece8e1]">{item.label}</span>
                    <span className="text-[10.5px] text-white/42">{item.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">
                Программный интерфейс (JS / postMessage)
              </span>
              <button
                type="button"
                onClick={copySnippet}
                className="flex items-center gap-1 rounded-md border border-white/[0.09] bg-white/[0.04] px-2 py-1 text-[10.5px] text-white/70 transition-colors hover:border-[#d8b87c]/50 hover:text-white"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Скопировано' : 'Копировать'}
              </button>
            </div>
            <pre className="ui-scroll overflow-x-auto rounded-xl border border-white/[0.07] bg-[#06080b] p-3.5 font-mono-raw text-[11px] leading-[17px] text-[#dcd6c8]">
              {API_SNIPPET}
            </pre>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5 font-mono-raw text-[10.5px] text-white/55">
            <div className="mb-1 text-[#d8b87c]">Rust Terminal CLI (crates/eye-cli):</div>
            <div>cargo run --release -p eye-cli -- --anatomy feminine --emotion strongly-in-love --style extended</div>
            <div className="mt-0.5 text-white/38">Поддерживает --once, --text, --color, --skin, --iris, --stdin-json</div>
          </div>
        </div>
      </div>
    </div>
  );
}
