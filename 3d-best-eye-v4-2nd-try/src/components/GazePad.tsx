import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

export function GazePad({
  yaw,
  pitch,
  onChange,
}: {
  yaw: number;
  pitch: number;
  onChange: (yaw: number, pitch: number) => void;
}) {
  const padRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const emit = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, ((clientX - r.left) / r.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((clientY - r.top) / r.height) * 2 - 1));
    onChange(nx * 0.72, ny * 0.44);
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    emit(e.clientX, e.clientY);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragging.current) emit(e.clientX, e.clientY);
  };
  const onUp = () => {
    dragging.current = false;
  };

  const px = 50 + (yaw / 0.72) * 44;
  const py = 50 + (pitch / 0.44) * 44;

  return (
    <div
      ref={padRef}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onDoubleClick={() => onChange(0, 0)}
      title="Перетащите для ручного взгляда · двойной клик — центр"
      className="relative h-28 w-full cursor-crosshair overflow-hidden rounded-xl border border-white/[0.08] bg-black/50"
    >
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/[0.07]" />
      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-white/[0.07]" />
      <div className="pointer-events-none absolute inset-4 rounded-full border border-dashed border-white/[0.07]" />
      <div
        className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#141009] bg-[#d8b87c] shadow-[0_0_12px_rgba(216,184,124,0.65)]"
        style={{ left: `${px}%`, top: `${py}%` }}
      />
      <span className="pointer-events-none absolute bottom-1.5 right-2 font-mono-raw text-[9.5px] text-white/35">
        {yaw.toFixed(2)}, {pitch.toFixed(2)}
      </span>
    </div>
  );
}
