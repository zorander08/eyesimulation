import { useRef, useState } from 'react';

interface GazePadProps {
  onMove: (nx: number, ny: number) => void;
  onCenter?: () => void;
}

export function GazePad({ onMove, onCenter }: GazePadProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const update = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, ((clientX - r.left) / Math.max(1, r.width)) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((clientY - r.top) / Math.max(1, r.height)) * 2 - 1));
    setPos({ x: nx, y: ny });
    onMove(nx, ny);
  };

  return (
    <div
      ref={padRef}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
        update(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (dragging) update(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (dragging) {
          e.currentTarget.releasePointerCapture(e.pointerId);
          setDragging(false);
        }
      }}
      onDoubleClick={() => {
        setPos({ x: 0, y: 0 });
        onMove(0, 0);
        onCenter?.();
      }}
      title="Перетаскивайте для наведения взгляда · Двойной клик — центр"
      className="relative h-24 w-full cursor-crosshair select-none rounded-xl border border-white/[0.08] bg-[#07090d] overflow-hidden"
    >
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/[0.06]" />
      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-white/[0.06]" />
      <div
        className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#d8b87c] bg-[#d8b87c]/30 shadow-[0_0_12px_rgba(216,184,124,0.6)] transition-[left,top] duration-75"
        style={{ left: `${(pos.x * 0.44 + 0.5) * 100}%`, top: `${(pos.y * 0.44 + 0.5) * 100}%` }}
      />
      <div className="pointer-events-none absolute bottom-1.5 right-2 font-mono-raw text-[9.5px] text-white/35 tabular-nums">
        {pos.x.toFixed(2)}, {pos.y.toFixed(2)}
      </div>
      <div className="pointer-events-none absolute top-1.5 left-2 text-[9.5px] uppercase tracking-wider text-white/30">
        GazePad
      </div>
    </div>
  );
}
