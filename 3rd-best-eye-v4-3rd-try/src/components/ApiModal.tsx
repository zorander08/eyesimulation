import { Camera, Code2, Copy, Download, FileCode, FileText } from 'lucide-react';
import { WASM_BYTES_LEN, WASM_SHA256, WASM_VERSION, type ExportKind } from '@/eye';
import { Modal } from './Modal';

interface ApiModalProps {
  onExport: (kind: ExportKind) => void;
  onClose: () => void;
}

const API_SNIPPET = `const eye = window.__UNCANNY_EYE__; // facade над Rust/WASM
// eye.version === "${WASM_VERSION}", 63 WASM-функции, памяти ~${(WASM_BYTES_LEN / 1024).toFixed(0)} KiB

// Анатомия и взгляд
eye.setAnatomy('feminine');          // entity | masculine | feminine
eye.lookAt(0.35, -0.1, 2.5);         // yaw, pitch, duration (s)
eye.setTarget(0.2, -0.15, true);     // нормализованная цель, pin
eye.setBehavior('follow');           // follow | auto | stare | reading | scan | manual
eye.blink({ double: true });

// Эмоции и зрачок
eye.setEmotion('rage', 1.0);
eye.setRageSlit(1.15);
eye.setEmotion('love', 1.0);
eye.setLoveDilation({ max: 0.9, strength: 1.2 });
eye.setEmotion('strongly-in-love', 1.0);
eye.setHeartPupil({ enabled: true, size: 0.6, color: '#ff4c94', glow: 1.2 });

// Кожа и радужка
eye.setSkin('stylized-black');
eye.setSkinAdjust({ hue: 0, brightness: 0.05, saturation: 0, temperature: -0.2 });
eye.setIris('cerulean-aria');

// Рендер и цвет
eye.setRenderMode('extended');       // ascii | dense | punctuation | extended | ... | pixel
eye.setPixelOptions({ mode: 'hd', smoothing: true, grid: false });
eye.setColorMode('biolum');          // 10 цветовых систем
eye.setCustomGlyphs(' .:-=+*#%@', { autoSort: true, activate: true });

// Пресеты и состояние (localStorage, без сервера)
eye.savePreset('Мой взгляд');
eye.listPresets();
const state = eye.getState();
const ansi = eye.exportANSI('truecolor');
eye.command('emotion focus 0.8');    // та же консоль, что и в UI

// iframe / другой агент: postMessage
iframe.contentWindow.postMessage({
  source: 'uncanny-eye-agent', id: 'req-1',
  method: 'setEmotion', args: ['strongly-in-love', 1.0],
}, '*');
// ответ: { source: 'uncanny-eye', id: 'req-1', result } или { ..., error }`;

const EXPORTS: Array<{ kind: ExportKind; label: string; icon: typeof Camera }> = [
  { kind: 'png', label: 'Снимок PNG', icon: Camera },
  { kind: 'json', label: 'Конфиг JSON', icon: FileCode },
  { kind: 'ansi', label: 'ANSI 24-bit', icon: Download },
  { kind: 'ansi256', label: 'ANSI 256', icon: Download },
  { kind: 'text', label: 'Текст .txt', icon: FileText },
  { kind: 'copy', label: 'Копировать ANSI', icon: Copy },
];

export function ApiModal({ onExport, onClose }: ApiModalProps) {
  return (
    <Modal
      title="API агента и экспорт"
      subtitle={`window.__UNCANNY_EYE__ · v${WASM_VERSION} · Rust/WASM ${(WASM_BYTES_LEN / 1024).toFixed(1)} KiB · офлайн`}
      icon={<Code2 className="h-4 w-4" />}
      onClose={onClose}
      size="xl"
    >
      <div className="space-y-5">
        <section aria-labelledby="api-export-heading" className="space-y-2">
          <h3 id="api-export-heading" className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/40">
            Экспорт текущего кадра и конфигурации
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {EXPORTS.map(({ kind, label, icon: Icon }, index) => (
              <button
                key={kind}
                type="button"
                data-autofocus={index === 0 ? true : undefined}
                onClick={() => onExport(kind)}
                className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-[11.5px] text-[#e6e2da] transition-colors hover:border-[#d8b87c]/50 hover:bg-[#d8b87c]/12 hover:text-[#f5dfb2]"
              >
                <Icon className="h-3.5 w-3.5 text-[#d8b87c]" />
                {label}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-white/40">
            JSON содержит полный EyeConfig и импортируется обратно в «Кастомизация → Импорт». ANSI-экспорт использует
            последний отрисованный кадр; если глаз на паузе, сначала возобновите анимацию.
          </p>
        </section>

        <section aria-labelledby="api-js-heading" className="space-y-2">
          <h3 id="api-js-heading" className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/40">
            JavaScript API и postMessage
          </h3>
          <pre className="ui-scroll max-h-[48dvh] overflow-auto rounded-xl border border-white/[0.08] bg-[#060709] p-3.5 font-mono-raw text-[11px] leading-relaxed text-[#dfd9cd]">
            {API_SNIPPET}
          </pre>
          <p className="text-[11px] leading-relaxed text-white/40">
            Фасад создаётся после загрузки WASM. Все методы синхронные и работают поверх того же экземпляра движка,
            что и интерфейс. Полный список: анатомия, эмоции, кожа, радужки, рендер, пресеты, взгляд, экспорт,
            <code className="mx-1 font-mono-raw text-[10.5px] text-[#e6c992]">getState()</code>, подписка и консольные команды.
          </p>
        </section>

        <dl className="grid grid-cols-1 gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5 text-[11px] sm:grid-cols-3">
          <div>
            <dt className="text-white/40">Ядро</dt>
            <dd className="mt-0.5 font-mono-raw text-[10.5px] text-[#e6c992]">uncanny-eye-core {WASM_VERSION}</dd>
          </div>
          <div>
            <dt className="text-white/40">WASM-модуль</dt>
            <dd className="mt-0.5 font-mono-raw text-[10.5px] text-[#e6c992]">{WASM_BYTES_LEN.toLocaleString('ru-RU')} байт</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-white/40">SHA-256 встроенного блоба</dt>
            <dd className="mt-0.5 break-all font-mono-raw text-[10.5px] text-[#e6c992]">{WASM_SHA256}</dd>
          </div>
        </dl>
      </div>
    </Modal>
  );
}
