import { useEffect, useRef, useState } from 'react';
import { Terminal, X } from 'lucide-react';
import { CLI_COMPLETIONS, type EyeLogKind } from '../eye';

export interface LogEntry {
  id: number;
  kind: EyeLogKind;
  text: string;
}

interface CliDrawerProps {
  logs: LogEntry[];
  onRun: (cmd: string) => void;
  onTyping: (len: number) => void;
  onClose: () => void;
}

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

  return (
    <div className="rise absolute inset-x-3 bottom-3 z-20 overflow-hidden rounded-2xl border border-[#222733] bg-[#080a0f]/94 shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-[#181c24] px-3.5 py-2">
        <div className="flex items-center gap-2 font-mono-plain text-[11px] text-[#9ea6b4]">
          <Terminal className="h-3.5 w-3.5 text-[#d4af6a]" />
          <span>console · введите команду или help (Tab — автодополнение)</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-[#78808e] transition-colors hover:bg-[#151922] hover:text-[#ece8e1]"
          aria-label="Скрыть консоль"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div ref={logRef} className="max-h-[126px] overflow-y-auto px-3.5 py-2 font-mono-plain text-[11px] leading-[18px] studio-scroll">
        {logs.map((l) => (
          <div
            key={l.id}
            className={
              l.kind === 'input'
                ? 'text-[#ece8e1]'
                : l.kind === 'eye'
                  ? 'text-[#d4be94]'
                  : l.kind === 'api'
                    ? 'text-[#7ec6b8]'
                    : l.kind === 'error'
                      ? 'text-[#d98477]'
                      : 'text-[#6e7684]'
            }
          >
            {l.kind === 'input' && <span className="text-[#d4af6a]">$ </span>}
            {l.text}
          </div>
        ))}
      </div>

      <form
        className="flex h-10 items-center gap-2 border-t border-[#161a22] bg-[#06080c] px-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          const t = command.trim();
          if (t) {
            historyRef.current.unshift(t);
            historyIdxRef.current = -1;
            onRun(t);
          }
          setCommand('');
        }}
      >
        <span className="font-mono-plain text-[11.5px] text-[#d4af6a]">$</span>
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
          placeholder="anatomy masculine · render ascii · emotion sadness · look left…"
          className="min-w-0 flex-1 bg-transparent font-mono-plain text-[11.5px] text-[#ece8e1] placeholder-[#4c5360] outline-none"
        />
      </form>
    </div>
  );
}
