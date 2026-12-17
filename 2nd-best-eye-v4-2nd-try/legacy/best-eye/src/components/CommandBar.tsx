import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Terminal, X } from 'lucide-react';
import { CLI_COMPLETIONS, type EyeController } from '../eye';

interface CommandBarProps {
  controller: EyeController;
  onRun: (cmd: string) => string;
  onClose: () => void;
}

export function CommandBar({ controller, onRun, onClose }: CommandBarProps) {
  const [value, setValue] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const suggestions = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return ['anatomy feminine', 'anatomy masculine', 'render pixel', 'emotion sadness', 'emotion love', 'tear', 'status'];
    return CLI_COMPLETIONS.filter((c) => c.includes(q)).slice(0, 7);
  }, [value]);

  const submit = (cmd: string) => {
    const trimmed = cmd.trim();
    if (!trimmed) return;
    const msg = onRun(trimmed);
    setFeedback(msg || 'Выполнено');
    setValue('');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/35 p-4 pb-16 backdrop-blur-[2px] sm:items-center sm:pb-4"
      onClick={onClose}
    >
      <div
        className="modal-in w-full max-w-md overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0c0e13]/96 shadow-2xl backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-white/[0.07] px-3.5 py-2.5">
          <Terminal className="h-4 w-4 shrink-0 text-[#d8b87c]" />
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              controller.noticeTyping(e.target.value.length);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit(value);
              else if (e.key === 'Tab' && suggestions[0]) {
                e.preventDefault();
                setValue(suggestions[0]);
              } else if (e.key === 'Escape') onClose();
            }}
            placeholder="Введите команду (например: emotion love, render pixel)…"
            className="font-mono-raw min-w-0 flex-1 bg-transparent text-[12px] text-[#f2eee7] placeholder:text-white/30 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="rounded p-1 text-white/40 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {feedback && (
          <div className="border-b border-white/[0.06] bg-[#d8b87c]/[0.06] px-3.5 py-2 font-mono-raw text-[11px] text-[#e8cfa0]">
            {feedback}
          </div>
        )}

        <div className="max-h-52 overflow-y-auto p-1.5">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => submit(s)}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left font-mono-raw text-[11.5px] text-white/65 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <span>{s}</span>
              <CornerDownLeft className="h-3 w-3 text-white/25" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
