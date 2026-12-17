import { ChevronDown, RotateCcw } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  format?: (v: number) => string;
  hint?: string;
  onChange: (v: number) => void;
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 0.01,
  defaultValue,
  format,
  hint,
  onChange,
}: SliderProps) {
  const pct = Math.max(0, Math.min(100, ((value - min) / Math.max(1e-6, max - min)) * 100));
  const isDirty = defaultValue !== undefined && Math.abs(value - defaultValue) > step * 1.2;
  const display = format ? format(value) : `${Math.round(value * 100)}%`;

  return (
    <div className="space-y-1.5" title={hint ?? (defaultValue !== undefined ? 'Двойной клик для сброса' : undefined)}>
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <span className="truncate text-zinc-300">{label}</span>
        <div className="flex items-center gap-1.5">
          {isDirty && defaultValue !== undefined && (
            <button
              type="button"
              onClick={() => onChange(defaultValue)}
              className="text-zinc-500 transition hover:text-zinc-200"
              aria-label={`Сбросить ${label}`}
              title="Сбросить"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          )}
          <span className="font-mono text-[11px] tabular-nums text-zinc-400">{display}</span>
        </div>
      </div>
      <div className="relative flex items-center py-0.5">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          onDoubleClick={() => defaultValue !== undefined && onChange(defaultValue)}
          className="studio-slider"
          style={{
            background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${pct}%, rgba(255,255,255,0.10) ${pct}%, rgba(255,255,255,0.10) 100%)`,
          }}
        />
      </div>
    </div>
  );
}

interface ToggleProps {
  label: string;
  desc?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function Toggle({ label, desc, checked, onChange }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-lg border border-transparent px-1 py-1.5 text-left transition hover:bg-white/[0.025]"
    >
      <div className="min-w-0">
        <div className="text-[12.5px] font-medium text-zinc-200">{label}</div>
        {desc && <div className="truncate text-[11px] text-zinc-500">{desc}</div>}
      </div>
      <span
        className={`relative inline-flex h-[18px] w-[32px] shrink-0 items-center rounded-full border transition-colors ${
          checked
            ? 'border-[var(--accent-border)] bg-[var(--accent)]'
            : 'border-white/15 bg-white/[0.07]'
        }`}
      >
        <span
          className={`inline-block h-[12px] w-[12px] transform rounded-full transition-transform ${
            checked ? 'translate-x-[16px] bg-[#07080b]' : 'translate-x-[2px] bg-zinc-400'
          }`}
        />
      </span>
    </button>
  );
}

export function SectionTitle({
  children,
  action,
  className = '',
}: {
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-center justify-between gap-2 ${className}`}>
      <h3 className="text-[10.5px] font-semibold tracking-[0.11em] text-zinc-400 uppercase">{children}</h3>
      {action}
    </div>
  );
}

export function Accordion({
  title,
  subtitle,
  defaultOpen = false,
  children,
}: {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.075] bg-white/[0.018]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition hover:bg-white/[0.03]"
      >
        <div className="min-w-0">
          <div className="text-[12.5px] font-medium text-zinc-200">{title}</div>
          {subtitle && <div className="truncate text-[10.5px] text-zinc-500">{subtitle}</div>}
        </div>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && <div className="space-y-3 border-t border-white/[0.06] px-3.5 py-3">{children}</div>}
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'sm',
  className = '',
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  size?: 'xs' | 'sm';
  className?: string;
}) {
  return (
    <div
      className={`inline-flex w-full rounded-lg border border-white/[0.08] bg-black/40 p-0.5 ${className}`}
      role="tablist"
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={`flex-1 rounded-md font-medium whitespace-nowrap transition ${
              size === 'xs' ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-[11.5px]'
            } ${
              active
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] shadow-[inset_0_0_0_1px_var(--accent-border)]'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function GazePad({
  yaw,
  pitch,
  onAim,
  onCenter,
}: {
  yaw: number;
  pitch: number;
  onAim: (nx: number, ny: number) => void;
  onCenter: () => void;
}) {
  const padRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updateFromEvent = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 4 || rect.height < 4) return;
    const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1));
    onAim(nx, ny);
  };

  const dotX = 50 + Math.max(-1, Math.min(1, yaw / 0.68)) * 44;
  const dotY = 50 + Math.max(-1, Math.min(1, pitch / 0.44)) * 42;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px] text-zinc-400">
        <span>Направление взгляда</span>
        <button
          type="button"
          onClick={onCenter}
          className="text-[10.5px] text-zinc-500 transition hover:text-[var(--accent)]"
        >
          в центр
        </button>
      </div>
      <div
        ref={padRef}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromEvent(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) updateFromEvent(e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onDoubleClick={onCenter}
        className="relative h-24 w-full cursor-crosshair overflow-hidden rounded-xl border border-white/[0.09] bg-[#07090e]"
        title="Потяните, чтобы направить взгляд · двойной клик — центр"
      >
        {/* Subtle crosshair lines */}
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/[0.06]" />
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-white/[0.06]" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-14 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-white/[0.07]" />
        {/* Gaze reticle dot */}
        <div
          className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--accent)] shadow-[0_0_12px_var(--accent)] ring-2 ring-black/80 transition-[left,top] duration-75"
          style={{ left: `${dotX}%`, top: `${dotY}%` }}
        />
        <span className="pointer-events-none absolute bottom-1.5 right-2 font-mono text-[10px] text-zinc-500">
          {yaw >= 0 ? '+' : ''}{(yaw * 57.3).toFixed(0)}° / {pitch >= 0 ? '+' : ''}{(pitch * 57.3).toFixed(0)}°
        </span>
      </div>
    </div>
  );
}
