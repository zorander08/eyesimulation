import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { CornerDownLeft, Terminal, Trash2, X } from 'lucide-react';

export interface CliEntry {
  id: number;
  text: string;
  kind: 'in' | 'ok' | 'err';
}

const QUICK_CMDS = [
  'anatomy masculine',
  'anatomy feminine',
  'emotion rage 1',
  'emotion love 1',
  'emotion strongly-in-love 1',
  'skin porcelain-white',
  'skin stylized-black',
  'mode pixel',
  'mode extended',
  'tear',
];

export function CliDrawer({
  logs,
  onRun,
  onClear,
  onClose,
}: {
  logs: CliEntry[];
  onRun: (cmd: string) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const cmd = input.trim();
    if (!cmd) return;
    setHistory((h) => [cmd, ...h.slice(0, 40)]);
    setHistIdx(-1);
    onRun(cmd);
    setInput('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = Math.min(history.length - 1, histIdx + 1);
      if (history[next] !== undefined) {
        setHistIdx(next);
        setInput(history[next]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = histIdx - 1;
      if (next < 0) {
        setHistIdx(-1);
        setInput('');
      } else {
        setHistIdx(next);
        setInput(history[next]);
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div className="panel-in absolute bottom-14 left-4 right-4 z-30 mx-auto max-w-2xl overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0b0d12]/94 shadow-2xl backdrop-blur-xl sm:bottom-16">
      <div className="flex items-center justify-between border-b border-white/[0.07] px-3.5 py-2">
        <div className="flex items-center gap-2 font-mono-raw text-[11px] text-[#e6c992]">
          <Terminal className="h-3.5 w-3.5" />
          <span>CLI · RUST ENGINE CONSOLE</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onClear}
            title="Очистить журнал"
            className="rounded-md p-1 text-white/40 hover:bg-white/[0.06] hover:text-white"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Закрыть (Esc)"
            className="rounded-md p-1 text-white/40 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="ui-scroll max-h-40 space-y-1 overflow-y-auto px-3.5 py-2.5 font-mono-raw text-[11px]">
        {logs.length === 0 ? (
          <div className="text-white/35">Введите <span className="text-white/65">help</span> для списка команд или выберите быструю ниже.</div>
        ) : (
          logs.map((entry) => (
            <div
              key={entry.id}
              className={
                entry.kind === 'in'
                  ? 'text-[#d8b87c]'
                  : entry.kind === 'err'
                    ? 'text-rose-400'
                    : 'text-white/75'
              }
            >
              {entry.kind === 'in' ? `> ${entry.text}` : entry.text}
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      <div className="flex flex-wrap gap-1 border-t border-white/[0.06] px-3 py-1.5">
        {QUICK_CMDS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => onRun(q)}
            className="rounded-md border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5 font-mono-raw text-[9.5px] text-white/55 transition-colors hover:border-[#d8b87c]/40 hover:text-[#f2e2c2]"
          >
            {q}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-white/[0.08] bg-black/40 px-3 py-2">
        <span className="font-mono-raw text-[12px] text-[#d8b87c]">/</span>
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="emotion strongly-in-love 1 · skin stylized-black · look 0.4 -0.1"
          className="min-w-0 flex-1 bg-transparent font-mono-raw text-[12px] text-[#f2eee7] placeholder:text-white/30 focus:outline-none"
        />
        <button
          type="submit"
          className="flex h-7 items-center gap-1 rounded-md bg-[#d8b87c] px-2.5 text-[11px] font-medium text-[#141009] hover:bg-[#e4c78d]"
        >
          <CornerDownLeft className="h-3 w-3" />
          <span>Run</span>
        </button>
      </form>
    </div>
  );
}
