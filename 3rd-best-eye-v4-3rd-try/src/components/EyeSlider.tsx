import type { CSSProperties } from 'react';

interface EyeSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  display?: string;
  accent?: string;
  onChange: (value: number) => void;
}

export function EyeSlider({
  label,
  value,
  min,
  max,
  step = 0.01,
  defaultValue,
  display,
  accent,
  onChange,
}: EyeSliderProps) {
  const pct = Math.max(0, Math.min(100, ((value - min) / Math.max(1e-6, max - min)) * 100));
  const style = {
    '--pct': `${pct}%`,
    ...(accent ? { '--slider-accent': accent } : {}),
  } as CSSProperties;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-[#ece8e1]/72 select-none">{label}</span>
        <span className="font-mono-raw text-[10.5px] text-[#ece8e1]/58 tabular-nums">
          {display ?? value.toFixed(step >= 1 ? 0 : 2)}
        </span>
      </div>
      <input
        type="range"
        className="eye-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        style={style}
        title={defaultValue !== undefined ? 'Двойной клик — сброс' : undefined}
        onDoubleClick={() => {
          if (defaultValue !== undefined) onChange(defaultValue);
        }}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
}
