import { useRef, type PointerEvent } from 'react';

export function GazePad({
  yaw,
  pitch,
  onChange,
  onRelease,
}: {
  yaw: number;
  pitch: number;
  onChange: (yaw: number, pitch: number, pin: boolean) => void;
  onRelease?: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const emitFrom = (e: PointerEvent<HTMLDivElement>, pin: boolean) => {
    const r = boxRef.current!.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    onChange(nx * 0.72, ny * 0.46, pin);
  };

  const leftPct = 50 + (yaw / 0.72) * 44;
  const topPct = 50 + (pitch / 0.46) * 44;

  return (
    <div
      ref={boxRef}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        emitFrom(e, true);
      }}
      onPointerMove={(e) => {
        if (dragging.current) emitFrom(e, true);
      }}
      onPointerUp={(e) => {
        if (dragging.current) {
          dragging.current = false;
          e.currentTarget.releasePointerCapture(e.pointerId);
          onRelease?.();
        }
      }}
      className="relative h-28 w-full cursor-crosshair overflow-hidden rounded-xl border border-white/[0.08] bg-black/45"
    >
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/[0.06]" />
      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-white/[0.06]" />
      <div
        className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#0c0e12] bg-[#d8b87c] shadow-[0_0_12px_rgba(216,184,124,0.8)]"
        style={{ left: `${leftPct}%`, top: `${topPct}%` }}
      />
      <div className="pointer-events-none absolute bottom-1.5 right-2 font-mono-raw text-[9.5px] text-white/35">
        {yaw.toFixed(2)}, {pitch.toFixed(2)}
      </div>
    </div>
  );
}
