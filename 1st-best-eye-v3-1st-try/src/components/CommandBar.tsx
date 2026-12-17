import { useEffect, useRef, useState } from 'react';
import { Terminal, X } from 'lucide-react';

export function CommandBar({
  onRun,
  onClose,
}: {
  onRun: (raw: string) => string;
  onClose: () => void;
}) {
  const [val, setVal] = useState('');
  const [out, setOut] = useState<string>('Введите help, masc, fem, heart, rage, skin black, skin white, pixel, ascii…');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const submit = (raw: string) => {
    if (!raw.trim()) return;
    setOut(onRun(raw));
    setVal('');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-start justify-center bg-black/55 px-4 pt-20 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="modal-in w-full max-w-lg overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0c0f15]/96 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-white/[0.08] px-3.5 py-2.5">
          <Terminal className="h-4 w-4 text-[#d8b87c]" />
          <input
            ref={inputRef}
            type="text"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit(val);
              else if (e.key === 'Escape') onClose();
            }}
            placeholder="Команда (например: fem, heart, rage, skin porcelain, pixel)…"
            className="font-mono-raw flex-1 bg-transparent text-[12.5px] text-[#f3efe8] outline-none placeholder:text-white/30"
          />
          <button type="button" onClick={onClose} className="rounded p-1 text-white/45 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="font-mono-raw px-3.5 py-2.5 text-[11px] text-[#e6c992]/85">{out}</div>
        <div className="flex flex-wrap gap-1 border-t border-white/[0.06] bg-black/25 px-3 py-2">
          {['masc', 'fem', 'entity', 'rage', 'love', 'heart', 'skin white', 'skin black', 'pixel', 'ascii'].map(
            (q) => (
              <button
                key={q}
                type="button"
                onClick={() => submit(q)}
                className="font-mono-raw rounded border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] text-white/65 hover:border-[#d8b87c]/50 hover:text-white"
              >
                {q}
              </button>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
