import { useState } from 'react';
import { Check, Code2, Copy, Download, Play, X } from 'lucide-react';
import type { ExportKind } from '../eye/types';
import type { EyeBridge } from '../wasm/bridge';

interface ApiModalProps {
  bridge: EyeBridge;
  onExport: (kind: ExportKind) => void;
  onClose: () => void;
}

const SNIPPET = `const eye = window.__UNCANNY_EYE__; // v4.0 (Rust / WASM)

// Анатомия и оттенки кожи
eye.setAnatomy('feminine'); // 'entity' | 'masculine' | 'feminine'
eye.setSkinTone({ skin: 'porcelain-white', temperature: -0.1, brightness: 1.02 });
eye.setIris('cerulean-aria');

// Эмоции, щелевой зрачок Rage, расширение Love и сердце Strongly in Love
eye.setEmotion('rage', 0.95);
eye.setPupilOptions({ rageSlitEnabled: true, rageSlitStrength: 1.15 });
eye.setEmotion('love', 1.0);
eye.setPupilOptions({ lovePupilMax: 0.88, lovePupilIntensity: 1.0 });
eye.setEmotion('strongly-in-love', 1.0);
eye.setHeartOptions({ enabled: true, color: '#ff5692', glow: 1.1, pulseSpeed: 1.4 });

// Взгляд, рендеринг, реакции и экспорт
eye.lookAt(0.28, -0.12, 2.5);
eye.blink({ double: true });
eye.setRenderMode('pixel'); // 'ascii' | 'dense' | 'extended' | 'etching' | 'fullcolor-ascii' | 'pixel' ...
eye.setPixelOptions({ mode: 'hd', smoothing: true });
const ansiFrame = eye.exportANSI('truecolor');
const { config, telemetry } = eye.getState();

// Межфреймовый postMessage (для внешних AI-агентов)
window.postMessage({ source: 'uncanny-eye-agent', id: '1', method: 'command', args: ['emotion shock'] }, '*');`;

const METHODS = [
  ['setAnatomy(id, opts?)', 'entity | masculine | feminine'],
  ['setAnatomyParams(patch, id?)', 'независимая геометрия профиля'],
  ['setEmotion(id, intensity?)', '12 эмоций, вкл. strongly-in-love'],
  ['setPupilOptions(opts)', 'shape, scale, rageSlit*, lovePupil*'],
  ['setHeartOptions(opts)', 'enabled, size, color, intensity, glow, pulse*'],
  ['setSkinTone(opts)', 'skin, hue, brightness, saturation, temperature'],
  ['setRenderMode(mode)', '9 движков ASCII / Pixel RGB'],
  ['setPixelOptions(opts)', 'mode: halfblock|hd, smoothing, dither, grid'],
  ['setColorMode(mode)', '10 палитр (truecolor, ansi256, biolum…)'],
  ['setBackdrop(id, hex?)', '7 фонов + custom hex'],
  ['lookAt(yaw, pitch, dur?, pin?)', 'направление взгляда (рад)'],
  ['blink / startle / poke / tear', 'рефлексы и эмоции'],
  ['applyPreset / savePreset / listPresets', 'встроенные и пользовательские пресеты'],
  ['command(text)', 'единый парсер CLI-команд Rust'],
  ['getState() / getTelemetry()', 'срез состояния и FPS/ms'],
  ['exportANSI(mode?) / exportText()', 'экспорт кадра из Rust-буфера'],
];

export function ApiModal({ bridge, onExport, onClose }: ApiModalProps) {
  const [copied, setCopied] = useState(false);

  const copySnippet = () => {
    navigator.clipboard?.writeText(SNIPPET).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="modal-in flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0b0d12]/98 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#d8b87c]/35 bg-[#d8b87c]/12 text-[#d8b87c]">
              <Code2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[14.5px] font-semibold text-[#f2eee7]">API & Экспорт · v4.0</h2>
              <p className="font-mono-raw text-[10.5px] text-white/45">
                window.__UNCANNY_EYE__ · Rust / WebAssembly
              </p>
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

        <div className="ui-scroll flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Quick exports */}
          <div className="space-y-2">
            <div className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">
              Экспорт текущего кадра и конфигурации
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(
                [
                  ['png', 'Снимок PNG'],
                  ['ansi', 'ANSI 24-bit (.ans)'],
                  ['ansi256', 'ANSI-256 (.ans)'],
                  ['text', 'Текст (.txt)'],
                  ['copy', 'Копировать ANSI'],
                  ['json', 'Конфиг (.json)'],
                ] as [ExportKind, string][]
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => onExport(kind)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11.5px] text-[#e5e0d8] transition-colors hover:border-[#d8b87c]/45 hover:bg-[#d8b87c]/10 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5 text-[#d8b87c]" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Interactive quick demo triggers */}
          <div className="space-y-2">
            <div className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">
              Быстрый тест живого API
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Feminine ♥', fn: () => { bridge.setAnatomy('feminine', true); bridge.setEmotion('strongly-in-love', 1); } },
                { label: 'Masculine Rage', fn: () => { bridge.setAnatomy('masculine', true); bridge.setEmotion('rage', 1); } },
                { label: 'Entity Neutral', fn: () => { bridge.setAnatomy('entity', true); bridge.setEmotion('neutral', 0.9); } },
                { label: 'Love 90%', fn: () => bridge.setEmotion('love', 1) },
                { label: 'Слеза', fn: () => { bridge.setEmotion('sadness', 1); bridge.engine.trigger_tear(); } },
                { label: 'Двойное моргание', fn: () => bridge.engine.blink(1, 0.85, true) },
                { label: 'Вспугнуть', fn: () => bridge.engine.startle(0.95) },
              ].map((b) => (
                <button
                  key={b.label}
                  type="button"
                  onClick={b.fn}
                  className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-black/35 px-2.5 py-1.5 text-[11px] text-white/75 transition-colors hover:border-[#d8b87c]/50 hover:text-[#f4d9a3]"
                >
                  <Play className="h-2.5 w-2.5 text-[#d8b87c]" />
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          {/* Code snippet */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">
                Пример интеграции
              </span>
              <button
                type="button"
                onClick={copySnippet}
                className="flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-[10.5px] text-white/65 hover:text-white"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Скопировано' : 'Копировать'}
              </button>
            </div>
            <pre className="ui-scroll overflow-x-auto rounded-xl border border-white/[0.07] bg-[#06070a] p-3.5 font-mono-raw text-[11px] leading-[17px] text-[#dcd6ca]">
              {SNIPPET}
            </pre>
          </div>

          {/* Method reference */}
          <div className="space-y-2">
            <div className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">
              Методы API
            </div>
            <div className="divide-y divide-white/[0.05] overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.02]">
              {METHODS.map(([sig, desc]) => (
                <div key={sig} className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <code className="font-mono-raw text-[11px] text-[#e8c98e]">{sig}</code>
                  <span className="text-[11px] text-white/50">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
