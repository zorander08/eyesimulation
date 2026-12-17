import { useRef, type KeyboardEvent } from 'react';
import type { EyeController } from '@/eye';

interface GazePadProps {
  controller: EyeController;
  yaw: number;
  pitch: number;
  isManual: boolean;
}

export function GazePad({ controller, yaw, pitch, isManual }: GazePadProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const aimFromEvent = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1));
    if (!isManual) controller.setBehavior('manual');
    controller.setTarget(nx, ny, { pin: true });
  };

  const dotX = Math.max(6, Math.min(94, 50 + (yaw / 0.68) * 44));
  const dotY = Math.max(10, Math.min(90, 50 + (pitch / 0.44) * 42));

  const nudge = (dx: number, dy: number) => {
    const nx = Math.max(-1, Math.min(1, yaw / 0.68 + dx));
    const ny = Math.max(-1, Math.min(1, pitch / 0.44 + dy));
    if (!isManual) controller.setBehavior('manual');
    controller.setTarget(nx, ny, { pin: true });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    const step = 0.16;
    let handled = true;
    switch (e.key) {
      case 'ArrowLeft': nudge(-step, 0); break;
      case 'ArrowRight': nudge(step, 0); break;
      case 'ArrowUp': nudge(0, -step); break;
      case 'ArrowDown': nudge(0, step); break;
      case 'Home':
      case '0':
        if (!isManual) controller.setBehavior('manual');
        controller.setTarget(0, 0, { pin: true });
        break;
      default:
        handled = false;
    }
    if (handled) e.preventDefault();
  };

  return (
    <div
      ref={padRef}
      role="application"
      tabIndex={0}
      aria-label="Площадка взгляда. Стрелки — двигать взгляд, Home или 0 — вернуть в центр. Работает и мышью, и пальцем."
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        aimFromEvent(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) aimFromEvent(e.clientX, e.clientY);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      className="relative h-28 w-full cursor-crosshair touch-none overflow-hidden rounded-xl border border-white/[0.08] bg-[#07090d] outline-none focus-visible:ring-2 focus-visible:ring-[#d8b87c]/75 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0c10]"
    >
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/[0.06]" />
      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-white/[0.06]" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-16 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.06]" />
      <div
        className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#d8b87c] bg-[#d8b87c]/30 shadow-[0_0_12px_rgba(216,184,124,0.45)] transition-[left,top] duration-75"
        style={{ left: `${dotX}%`, top: `${dotY}%` }}
      >
        <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#fff5e0]" />
      </div>
      <span className="pointer-events-none absolute bottom-1.5 left-2.5 font-mono-raw text-[9.5px] text-white/30">
        {yaw.toFixed(2)} / {pitch.toFixed(2)} rad · ← ↑ ↓ →
      </span>
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => controller.setTarget(0, 0, { pin: isManual, duration: 2.0 })}
        className="absolute bottom-1.5 right-2 rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/55 transition-colors hover:bg-white/[0.12] hover:text-white"
      >
        Центр
      </button>
    </div>
  );
}
