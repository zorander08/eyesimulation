import { Check, Code2, Copy, Play, X } from 'lucide-react';
import { useState } from 'react';
import type { EyeController } from '../eye';

interface ApiDocsModalProps {
  controller: EyeController;
  onClose: () => void;
}

const SNIPPETS: { label: string; code: string; run: (c: EyeController) => void }[] = [
  {
    label: 'Feminine · Pixel RGB',
    code: `eye.setAnatomy('feminine'); eye.setRenderMode('pixel');`,
    run: (c) => {
      c.setAnatomy('feminine');
      c.setRenderStyle('pixel');
    },
  },
  {
    label: 'Masculine · Hunter ASCII',
    code: `eye.setAnatomy('masculine'); eye.setRenderMode('ascii');`,
    run: (c) => {
      c.setAnatomy('masculine');
      c.setRenderStyle('ascii');
    },
  },
  {
    label: 'Эмоция: грусть + слёзы',
    code: `eye.setEmotion('sadness', 0.95);`,
    run: (c) => c.setEmotion('sadness', { intensity: 0.95 }),
  },
  {
    label: 'Эмоция: нежность (90%)',
    code: `eye.setEmotion('love', 0.9);`,
    run: (c) => c.setEmotion('love', { intensity: 0.9 }),
  },
  {
    label: 'Взгляд влево-вверх',
    code: `eye.setTarget(-0.7, -0.45);`,
    run: (c) => c.setTarget(-0.7, -0.45, { duration: 2.5 }),
  },
  {
    label: 'Вздрогнуть (импульс)',
    code: `eye.startle(0.95);`,
    run: (c) => c.startle(0.95),
  },
];

const AGENT_EXAMPLE = `// 1. Прямое управление из консоли или внешнего скрипта
const eye = window.__UNCANNY_EYE__;

eye.setAnatomy('feminine');          // 'entity' | 'masculine' | 'feminine'
eye.setRenderMode('pixel');          // 'ascii' | 'dense' | 'punctuation' | ... | 'pixel'
eye.setColorMode('truecolor');       // 10 палитр (truecolor, mono, amber, biolum, ...)
eye.setEmotion('love', 0.88);        // 11 эмоций, интенсивность 0..1
eye.setTarget(0.25, -0.15);          // взгляд (nx, ny) в [-1..1]
eye.setAnimation({ speed: 1.1, blinkRate: 0.9, autonomous: true });
eye.setAnatomyParams({ irisGlow: 1.35, eyeHeight: 1.06 });

// Подписка на события (blink, saccade, emotionChange, anatomyChange, poke)
const unsub = eye.subscribe((ev) => console.log(ev));

// 2. Управление через iframe postMessage
iframe.contentWindow.postMessage({
  source: 'uncanny-eye-agent',
  id: 'req-1',
  method: 'setEmotion',
  args: ['focus', 0.85],
}, '*');`;

export function ApiDocsModal({ controller, onClose }: ApiDocsModalProps) {
  const [copied, setCopied] = useState(false);

  const copyCode = () => {
    navigator.clipboard?.writeText(AGENT_EXAMPLE).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="panel-in flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#0b0d13] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Code2 className="h-4 w-4 text-[var(--accent)]" />
            <div>
              <h2 className="text-[14px] font-semibold text-zinc-100">Agent API · v3.0</h2>
              <p className="font-mono text-[10.5px] text-zinc-400">window.__UNCANNY_EYE__ · postMessage · EyeController</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="studio-scroll space-y-5 overflow-y-auto px-5 py-4 text-[12px] text-zinc-300">
          <p className="leading-relaxed text-zinc-400">
            Компонент полностью готов к подключению внешнего AI-агента. Все параметры анатомии, эмоций, взгляда,
            рендеринга, палитр и анимации доступны через глобальный мост{' '}
            <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-zinc-200">
              window.__UNCANNY_EYE__
            </code>{' '}
            или протокол <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-zinc-200">postMessage</code>.
          </p>

          <div className="space-y-2">
            <div className="text-[10.5px] font-semibold tracking-[0.11em] text-zinc-400 uppercase">
              Интерактивная проверка
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {SNIPPETS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => s.run(controller)}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-left transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[11.5px] font-medium text-zinc-200">{s.label}</div>
                    <div className="truncate font-mono text-[9.5px] text-zinc-500">{s.code}</div>
                  </div>
                  <Play className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold tracking-[0.11em] text-zinc-400 uppercase">
                Пример интеграции
              </span>
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[10.5px] text-zinc-300 transition hover:text-zinc-100"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Скопировано' : 'Копировать'}
              </button>
            </div>
            <pre className="studio-scroll overflow-x-auto rounded-xl border border-white/[0.08] bg-black/55 p-3.5 font-mono text-[11px] leading-relaxed text-zinc-200">
              {AGENT_EXAMPLE}
            </pre>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.018] p-3">
              <div className="mb-1.5 text-[11px] font-semibold text-zinc-200">Эмоции (11)</div>
              <div className="font-mono text-[10.5px] leading-relaxed text-zinc-400">
                neutral · shock · love · rage · fear · focus · disgust · sadness · sleepy · hunt · dream
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.018] p-3">
              <div className="mb-1.5 text-[11px] font-semibold text-zinc-200">Режимы рендеринга (9)</div>
              <div className="font-mono text-[10.5px] leading-relaxed text-zinc-400">
                ascii · dense · punctuation · extended · alphanumeric · etching · custom · fullcolor-ascii · pixel
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
