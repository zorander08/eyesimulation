import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Terminal, X } from 'lucide-react';
import { CLI_COMPLETIONS } from '../eye/catalog';
import type { LogEntry } from '../eye/types';

interface CliDrawerProps {
  logs: LogEntry[];
  onRun: (cmd: string) => void;
  onTyping: (len: number) => void;
  onClose: () => void;
}

const QUICK_CMDS = [
  'anatomy feminine',
  'anatomy masculine',
  'emotion strongly-in-love',
  'emotion rage',
  'emotion love',
  'render pixel',
  'render ascii',
  'skin porcelain-white',
  'skin stylized-noir',
  'tear',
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
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [logs]);

  const suggestion = useMemo(() => {
    const low = command.trim().toLowerCase();
    if (!low) return null;
    return CLI_COMPLETIONS.find((c) => c.startsWith(low) && c !== low) ?? null;
  }, [command]);

  const submit = (raw: string) => {
    const t = raw.trim();
    if (!t) return;
    historyRef.current.unshift(t);
    if (historyRef.current.length > 40) historyRef.current.pop();
    historyIdxRef.current = -1;
    onRun(t);
    setCommand('');
  };

  return (
    <div className="panel-in absolute inset-x-3 bottom-14 z-20 mx-auto max-w-2xl overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0a0c11]/95 shadow-2xl backdrop-blur-xl sm:inset-x-5">
      <div className="flex items-center justify-between border-b border-white/[0.07] px-3.5 py-2">
        <div className="flex items-center gap-2 font-mono-raw text-[10.5px] text-white/55">
          <Terminal className="h-3.5 w-3.5 text-[#d8b87c]" />
          <span>CONSOLE · help · Tab — дополнить · ↑↓ — история</span>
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

      {/* Quick command chips */}
      <div className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-white/[0.05] px-3 py-1.5">
        {QUICK_CMDS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => submit(q)}
            className="shrink-0 rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 font-mono-raw text-[10px] text-white/55 transition-colors hover:border-[#d8b87c]/40 hover:text-[#f0d5a0]"
          >
            {q}
          </button>
        ))}
      </div>

      {logs.length > 0 && (
        <div
          ref={logRef}
          className="ui-scroll max-h-32 overflow-y-auto px-3.5 py-2 font-mono-raw text-[11px] leading-[18px]"
        >
          {logs.map((l) => (
            <div
              key={l.id}
              className={
                l.kind === 'input'
                  ? 'text-[#ece8e1]'
                  : l.kind === 'eye'
                    ? 'text-[#e2c790]'
                    : l.kind === 'api'
                      ? 'text-[#7ec6b8]'
                      : l.kind === 'error'
                        ? 'text-[#e07d70]'
                        : 'text-white/45'
              }
            >
              {l.kind === 'input' && <span className="text-[#d8b87c]">$ </span>}
              {l.text}
            </div>
          ))}
        </div>
      )}

      <form
        className="flex h-10 items-center gap-2 border-t border-white/[0.07] bg-[#07090d] px-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          submit(command);
        }}
      >
        <span className="font-mono-raw text-[12px] text-[#d8b87c]">$</span>
        <div className="relative min-w-0 flex-1">
          {suggestion && (
            <span className="pointer-events-none absolute inset-0 truncate font-mono-raw text-[12px] text-white/22">
              {suggestion}
            </span>
          )}
          <input
            ref={inputRef}
            value={command}
            onChange={(e) => {
              setCommand(e.target.value);
              onTyping(e.target.value.length);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Tab' && suggestion) {
                e.preventDefault();
                setCommand(suggestion);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                const h = historyRef.current;
                if (h.length) {
                  historyIdxRef.current = Math.min(h.length - 1, historyIdxRef.current + 1);
                  setCommand(h[historyIdxRef.current]);
                }
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                historyIdxRef.current -= 1;
                if (historyIdxRef.current < 0) {
                  historyIdxRef.current = -1;
                  setCommand('');
                } else {
                  setCommand(historyRef.current[historyIdxRef.current]);
                }
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
            placeholder="emotion strongly-in-love, render pixel, skin deep-obsidian…"
            className="font-mono-raw relative w-full bg-transparent text-[12px] text-[#f2eee7] placeholder:text-white/28 outline-none"
          />
        </div>
        <button
          type="submit"
          aria-label="Выполнить"
          className="rounded-md bg-white/[0.06] p-1 text-white/55 transition-colors hover:bg-[#d8b87c] hover:text-[#141009]"
        >
          <CornerDownLeft className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
