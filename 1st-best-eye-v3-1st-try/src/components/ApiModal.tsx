import { Code2, Copy, Download, FileCode2, FileText, Image as ImageIcon, X } from 'lucide-react';

export type ExportKind = 'png' | 'ansi' | 'ansi256' | 'text' | 'json' | 'copy';

export function ApiModal({
  onExport,
  onClose,
}: {
  onExport: (kind: ExportKind) => void;
  onClose: () => void;
}) {
  const snippet = `// window.uncannyEye — Rust/WASM bridge v4.0
uncannyEye.setAnatomy('feminine'); // 'entity' | 'masculine' | 'feminine'
uncannyEye.setEmotion('strongly-in-love', 1.0); // heart pupil!
uncannyEye.setEmotion('rage', 0.95); // continuous vertical slit
uncannyEye.setEmotion('love', 1.0); // dramatic pupil dilation
uncannyEye.setSkin({ preset: 'porcelain-white' }); // or 'deep-black' / 'custom'
uncannyEye.setHeart({ colorHex: '#ff609e', size: 0.50, glow: 1.0 });
uncannyEye.setRenderMode('extended'); // or 'pixel', 'ascii', 'fullcolor-ascii'
uncannyEye.lookAt(0.35, -0.1, 2.0);
console.log(uncannyEye.getTelemetry());`;

  const cliSnippet = `# Native Rust CLI (заменяет src/assets/eye.py)
cargo run --release -p uncanny-eye-cli -- \\
  --anatomy feminine --emotion strongly-in-love \\
  --style extended --skin porcelain-white --once
# Бенчмарк Rust-ядра:
cargo run --release -p uncanny-eye-cli -- --bench`;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="modal-in max-h-[86dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/[0.12] bg-[#0b0e14]/96 p-5 shadow-2xl ui-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="font-mono-raw text-[10px] tracking-[0.18em] text-[#d8b87c]">
              RUST/WASM ENGINE · API v4.0
            </div>
            <h2 className="mt-0.5 text-[16px] font-semibold text-[#f3efe8]">Экспорт и API управления</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-white/45 hover:bg-white/10 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(
            [
              ['png', 'Снимок PNG', ImageIcon],
              ['ansi', 'ANSI 24-bit', FileCode2],
              ['ansi256', 'ANSI-256', Download],
              ['text', 'Текст (.txt)', FileText],
              ['copy', 'Копировать ANSI', Copy],
              ['json', 'Конфиг JSON', Code2],
            ] as const
          ).map(([kind, label, Icon]) => (
            <button
              key={kind}
              type="button"
              onClick={() => onExport(kind)}
              className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[12px] text-[#e8e4dc] transition-colors hover:border-[#d8b87c]/55 hover:bg-[#d8b87c]/10 hover:text-white"
            >
              <Icon className="h-3.5 w-3.5 text-[#d8b87c]" />
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 space-y-2">
          <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-white/45">
            JavaScript / AI-Agent Bridge
          </div>
          <pre className="font-mono-raw overflow-x-auto rounded-xl border border-white/[0.07] bg-black/50 p-3 text-[11px] leading-relaxed text-[#e5dcc9]">
            {snippet}
          </pre>
        </div>

        <div className="mt-4 space-y-2">
          <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-white/45">
            Rust CLI &amp; Benchmark
          </div>
          <pre className="font-mono-raw overflow-x-auto rounded-xl border border-white/[0.07] bg-black/50 p-3 text-[11px] leading-relaxed text-[#bcd8e6]">
            {cliSnippet}
          </pre>
        </div>
      </div>
    </div>
  );
}
