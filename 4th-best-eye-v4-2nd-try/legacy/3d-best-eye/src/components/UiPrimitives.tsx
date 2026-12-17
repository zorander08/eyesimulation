import { ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display?: string;
  onChange: (value: number) => void;
}

export function StudioSlider({ label, value, min, max, step = 0.01, display, onChange }: SliderProps) {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return (
    <label className="block space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[11.5px]">
        <span className="text-[#a8afbc]">{label}</span>
        <span className="font-mono-plain text-[11px] text-[#e6e1d8]">{display ?? value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        className="studio-range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{
          background: `linear-gradient(90deg, #d4af6a 0%, #d4af6a ${pct}%, #20252f ${pct}%, #20252f 100%)`,
        }}
      />
    </label>
  );
}

interface ToggleProps {
  label: string;
  desc?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function StudioToggle({ label, desc, checked, onChange }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#1a1f28] bg-[#0f1218] px-3 py-2.5 text-left transition-colors hover:border-[#2a3140]"
    >
      <div className="min-w-0">
        <div className="text-[12px] font-medium text-[#e5e0d8]">{label}</div>
        {desc && <div className="mt-0.5 text-[10.5px] leading-snug text-[#767e8c]">{desc}</div>}
      </div>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-[#d4af6a]' : 'bg-[#222733]'
        }`}
      >
        <span
          className={`h-3.5 w-3.5 rounded-full bg-[#0a0c10] shadow transition-transform ${
            checked ? 'translate-x-[19px]' : 'translate-x-[3px]'
          }`}
        />
      </span>
    </button>
  );
}

export function SectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-3.5">
      <h2 className="text-[14px] font-semibold tracking-tight text-[#f0ece4]">{title}</h2>
      {subtitle && <p className="mt-0.5 text-[11px] leading-relaxed text-[#7c8492]">{subtitle}</p>}
    </div>
  );
}

export function GroupLabel({ children }: { children: ReactNode }) {
  return (
    <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6d7584]">
      {children}
    </div>
  );
}

export function Accordion({
  title,
  defaultOpen = false,
  badge,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  badge?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="overflow-hidden rounded-xl border border-[#1b2029] bg-[#0e1117]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-[#131720]"
      >
        <div className="flex items-center gap-2">
          <span className="text-[12px] font-medium text-[#e6e2da]">{title}</span>
          {badge && (
            <span className="rounded-md bg-[#191e27] px-1.5 py-0.5 font-mono-plain text-[9.5px] text-[#8d95a3]">
              {badge}
            </span>
          )}
        </div>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[#7c8492] transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && <div className="space-y-3 border-t border-[#181c25] px-3.5 py-3">{children}</div>}
    </div>
  );
}
