import { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, Terminal, X } from 'lucide-react';
import { CLI_COMPLETIONS } from '../wasm/catalog';
import type { LogEntry } from '../wasm/types';

interface CliDrawerProps {
  logs: LogEntry[];
  onRun: (cmd: string) => void;
  onTyping: (len: number) => void;
  onClose: () => void;
}

const QUICK_CMDS = [
  'emotion strongly-in-love',
  'emotion rage',
  'emotion love',
  'anatomy masculine',
  'anatomy feminine',
  'skin deep-ebony',
  'render extended',
  'status',
];

export function CliDrawer({ logs, onRun, onTyping, onClose }: CliDrawerProps) {
  const [command, setCommand] = useState('');
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const historyRef = useRef<string[]>([]);
  const historyIdxRef = useRef(-1);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logs]);

  const submit = (raw: string) => {
    const t = raw.trim();
    if (!t) return;
    historyRef.current.unshift(t);
    if (historyRef.current.length > 50) historyRef.current.pop();
    historyIdxRef.current = -1;
    onRun(t);
    setCommand('');
  };

  const hint = command.trim()
    ? CLI_COMPLETIONS.find((c) => c.startsWith(command.toLowerCase()) && c !== command.toLowerCase())
    : undefined;

  return (
    <div className="panel-in absolute inset-x-3 bottom-14 z-20 mx-auto max-w-2xl overflow-hidden rounded-2xl border border-white/[0.11] bg-[#0a0c10]/94 shadow-2xl backdrop-blur-xl sm:inset-x-5">
      <div className="flex items-center justify-between border-b border-white/[0.07] px-3.5 py-2">
        <div className="flex items-center gap-2 font-mono-raw text-[10.5px] text-white/55">
          <Terminal className="h-3.5 w-3.5 text-[#d8b87c]" />
          <span>CONSOLE · RUST/WASM · Tab — автодополнение · ↑↓ — история</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Скрыть консоль"
          className="rounded-lg p-1 text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div ref={logRef} className="ui-scroll max-h-[132px] overflow-y-auto px-3.5 py-2 font-mono-raw text-[11px] leading-[18px]">
        {logs.length === 0 ? (
          <div className="text-white/32">Введите help для списка команд или выберите быструю команду ниже.</div>
        ) : (
          logs.map((l) => (
            <div
              key={l.id}
              className={
                l.kind === 'input'
                  ? 'text-[#f2eee7]'
                  : l.kind === 'eye'
                    ? 'text-[#e6c992]'
                    : l.kind === 'api'
                      ? 'text-[#7ec6b8]'
                      : l.kind === 'error'
                        ? 'text-[#e58c7e]'
                        : 'text-white/48'
              }
            >
              {l.kind === 'input' && <span className="text-[#d8b87c]">$ </span>}
              {l.text}
            </div>
          ))
        )}
      </div>

      <div className="no-scrollbar flex items-center gap-1 overflow-x-auto border-t border-white/[0.05] px-3 py-1.5">
        {QUICK_CMDS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => submit(q)}
            className="shrink-0 rounded-md border border-white/[0.06] bg-white/[0.025] px-2 py-0.5 font-mono-raw text-[10px] text-white/50 transition-colors hover:border-[#d8b87c]/40 hover:text-[#f0d5a0]"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        className="flex h-10 items-center gap-2 border-t border-white/[0.07] bg-[#07090d] px-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          submit(command);
        }}
      >
        <span className="font-mono-raw text-[11.5px] text-[#d8b87c]">$</span>
        <div className="relative min-w-0 flex-1">
          <input
            ref={inputRef}
            value={command}
            onChange={(e) => {
              setCommand(e.target.value);
              onTyping(e.target.value.length);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Tab' && hint) {
                e.preventDefault();
                setCommand(hint);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (historyRef.current.length > 0) {
                  historyIdxRef.current = Math.min(historyRef.current.length - 1, historyIdxRef.current + 1);
                  setCommand(historyRef.current[historyIdxRef.current]);
                }
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                historyIdxRef.current = Math.max(-1, historyIdxRef.current - 1);
                setCommand(historyIdxRef.current >= 0 ? historyRef.current[historyIdxRef.current] : '');
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
            placeholder="emotion strongly-in-love | heart color #ff2e63 | skin porcelain-white"
            className="font-mono-raw w-full bg-transparent text-[11.5px] text-[#f2eee7] placeholder:text-white/28 outline-none"
          />
          {hint && (
            <span className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 font-mono-raw text-[10px] text-white/30">
              Tab → {hint}
            </span>
          )}
        </div>
        <button
          type="submit"
          aria-label="Выполнить"
          className="rounded-md bg-white/[0.06] p-1 text-white/60 transition-colors hover:bg-[#d8b87c] hover:text-[#141009]"
        >
          <CornerDownLeft className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
