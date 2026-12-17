import { Check, Copy, Download, X } from 'lucide-react';
import { useState } from 'react';
import type { ExportKind } from '../eye/types';

const SNIPPET = `const eye = window.__UNCANNY_EYE__;

// 1. Переключение анатомии ('entity' | 'masculine' | 'feminine')
eye.setAnatomy('feminine'); // 3d-best-eye Anime-Inspired Realism
eye.setAnatomy('masculine'); // second-best-eye Hunter Eye

// 2. Эмоции и интенсивность (12 состояний)
eye.setEmotion('rage', 1.0);              // узкая вертикальная щель на всех 3 моделях
eye.setEmotion('love', 1.0);              // сильное расширение зрачка
eye.setEmotion('strongly-in-love', 1.0);  // геометрический зрачок-сердечко ♥

// 3. Настройки зрачка и сердца
eye.setPupil({ rageSlitEnabled: true, rageSlitStrength: 1.0, loveDilation: 0.88 });
eye.setHeart({ enabled: true, size: 0.58, color: '#ff4f9a', glow: 0.95, pulseSpeed: 1.8, pulseAmp: 0.12 });

// 4. Оттенки кожи и тонкая цветокоррекция (не затрагивает склеру/радужку!)
eye.setSkin('porcelain-white'); // или 'deep-obsidian', 'stylized-black', ...
eye.setSkinGrade({ hue: 0, brightness: 1.0, saturation: 1.0, temp: -0.15 });

// 5. Взгляд, действия и рендеринг
eye.lookAt(0.45, -0.15, { duration: 2.5 });
eye.blink();
eye.setRenderMode('pixel'); // 'ascii' | 'dense' | 'extended' | 'fullcolor-ascii' | 'pixel' ...
eye.setColorMode('truecolor');
console.log(eye.getTelemetry());

// 6. Удалённое управление через postMessage
window.postMessage({ source: 'uncanny-eye-agent', id: 1, method: 'setEmotion', args: ['strongly-in-love', 1] }, '*');`;

export function ApiModal({
  onExport,
  onClose,
}: {
  onExport: (kind: ExportKind) => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copySnippet = () => {
    navigator.clipboard?.writeText(SNIPPET).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="modal-in flex max-h-[86dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0b0d12] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div>
            <div className="font-mono-raw text-[10px] uppercase tracking-[0.18em] text-[#d8b87c]">
              API v4.0 · RUST / WASM
            </div>
            <h2 className="text-[15px] font-semibold text-[#f2eee7]">
              Управление для AI-агента и экспорт
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-white/45 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="ui-scroll space-y-4 overflow-y-auto p-5">
          <div>
            <div className="mb-2 text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">
              Экспорт текущего кадра и конфигурации
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {([
                ['png', 'PNG снимок'],
                ['ansi', 'ANSI 24-bit'],
                ['text', 'TXT текст'],
                ['json', 'JSON конфиг'],
                ['copy', 'Копия ANSI'],
              ] as [ExportKind, string][]).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => onExport(kind)}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-2 text-[11.5px] text-[#e6e2da] transition-colors hover:border-[#d8b87c]/45 hover:bg-[#d8b87c]/10 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5 text-[#d8b87c]" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-black/55">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-3.5 py-2">
              <span className="font-mono-raw text-[10.5px] text-white/50">window.__UNCANNY_EYE__</span>
              <button
                type="button"
                onClick={copySnippet}
                className="flex items-center gap-1 rounded-md border border-white/[0.08] px-2 py-0.5 text-[10.5px] text-white/65 hover:text-white"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                <span>{copied ? 'Скопировано' : 'Копировать'}</span>
              </button>
            </div>
            <pre className="ui-scroll overflow-x-auto p-3.5 font-mono-raw text-[11px] leading-relaxed text-[#dfd9cf]">
              {SNIPPET}
            </pre>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-4 py-3 text-[11.5px] text-white/60">
            <span className="font-medium text-[#e6c992]">Терминальный Rust CLI:</span>{' '}
            <code className="font-mono-raw text-white/80">
              cargo run --release -p eye-cli -- --anatomy feminine --emotion strongly-in-love --style pixel
            </code>{' '}
            (поддерживает <code className="font-mono-raw">--once</code> и <code className="font-mono-raw">--stdin-json</code>).
          </div>
        </div>
      </div>
    </div>
  );
}
