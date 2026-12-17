'use client';
import { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, Terminal, X } from 'lucide-react';
import { CLI_COMPLETIONS, type LogEntry } from '@/eye';

interface CliDrawerProps {
  logs: LogEntry[];
  onRun: (cmd: string) => void;
  onTyping: (len: number) => void;
  onClose: () => void;
}

const QUICK_CMDS = [
  'anatomy masculine',
  'anatomy feminine',
  'emotion rage',
  'emotion love',
  'emotion strongly-in-love',
  'skin porcelain-white',
  'skin stylized-black',
  'render extended',
  'pixel hd',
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
    historyIdxRef.current = -1;
    onRun(t);
    setCommand('');
  };

  return (
    <div className="panel-in absolute inset-x-3 bottom-3 z-20 overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0a0c10]/94 shadow-2xl backdrop-blur-xl sm:inset-x-5 sm:bottom-5">
      <div className="flex items-center justify-between border-b border-white/[0.07] px-3.5 py-2">
        <div className="flex items-center gap-2 font-mono-raw text-[10.5px] text-white/55">
          <Terminal className="h-3.5 w-3.5 text-[#d8b87c]" />
          <span>RUST CLI CONSOLE · Tab — автодополнение · ↑↓ — история</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white"
          aria-label="Скрыть консоль"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div
        ref={logRef}
        className="ui-scroll max-h-[124px] overflow-y-auto px-3.5 py-2 font-mono-raw text-[11px] leading-[18px]"
      >
        {logs.map((l) => (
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
                      ? 'text-[#e07a6e]'
                      : 'text-white/45'
            }
          >
            {l.kind === 'input' && <span className="text-[#d8b87c]">$ </span>}
            {l.text}
          </div>
        ))}
      </div>

      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-white/[0.05] px-3.5 py-1.5">
        {QUICK_CMDS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => submit(q)}
            className="shrink-0 rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 font-mono-raw text-[10px] text-white/55 transition-colors hover:border-[#d8b87c]/45 hover:text-[#f0d5a0]"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        className="flex h-10 items-center gap-2 border-t border-white/[0.07] bg-[#060709] px-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          submit(command);
        }}
      >
        <span className="font-mono-raw text-[11.5px] text-[#d8b87c]">$</span>
        <input
          ref={inputRef}
          value={command}
          onChange={(e) => {
            setCommand(e.target.value);
            onTyping(e.target.value.length);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Tab') {
              e.preventDefault();
              const low = command.toLowerCase();
              const hit = CLI_COMPLETIONS.find((c) => c.startsWith(low) && c !== low);
              if (hit) setCommand(hit);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              historyIdxRef.current = Math.min(historyRef.current.length - 1, historyIdxRef.current + 1);
              if (historyRef.current[historyIdxRef.current]) setCommand(historyRef.current[historyIdxRef.current]);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              historyIdxRef.current = Math.max(-1, historyIdxRef.current - 1);
              setCommand(historyIdxRef.current === -1 ? '' : historyRef.current[historyIdxRef.current] ?? '');
            }
          }}
          placeholder="anatomy masculine · emotion strongly-in-love · heart size 0.65 · look left…"
          className="min-w-0 flex-1 bg-transparent font-mono-raw text-[11.5px] text-[#ece8e1] placeholder-white/30 outline-none"
        />
        <button
          type="submit"
          aria-label="Выполнить"
          className="rounded-md bg-[#d8b87c]/16 p-1.5 text-[#f0d5a0] transition-colors hover:bg-[#d8b87c] hover:text-[#141009]"
        >
          <CornerDownLeft className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
