import { useEffect, useRef, useState } from 'react';
import { PROJECTS, type LiveEngineId } from '../data/auditData';
import {
  createLiveEye,
  type LiveEyeInstance,
  type SharedEyeState,
} from '../engines/unifiedAdapter';

export type EyeCommand =
  | { type: 'blink'; double?: boolean; seq: number }
  | { type: 'tear'; seq: number }
  | { type: 'startle'; seq: number }
  | { type: 'poke'; seq: number }
  | { type: 'pointer'; nx: number; ny: number; seq: number };

export interface LiveTelemetry {
  engineId: LiveEngineId;
  procFps: number;
  rafFps: number;
  wasmMs: number;
  drawMs: number;
  totalMs: number;
  p95Ms: number;
  pixW: number;
  pixH: number;
  cols: number;
  rows: number;
  asciiPath: 'pixel' | 'rust-atlas' | 'fillText';
  fallbackNote?: string;
}

interface LiveEyeViewportProps {
  engineId: LiveEngineId;
  state: SharedEyeState;
  command: EyeCommand | null;
  compact?: boolean;
  showBadge?: boolean;
  badgeLabel?: string;
  badgeSub?: string;
  onPointerGlobal?: (nx: number, ny: number) => void;
  onClickPoke?: () => void;
  onDoubleBlink?: () => void;
  onTelemetry?: (t: LiveTelemetry) => void;
  className?: string;
}

export function LiveEyeViewport({
  engineId,
  state,
  command,
  compact = false,
  showBadge = false,
  badgeLabel,
  badgeSub,
  onPointerGlobal,
  onClickPoke,
  onDoubleBlink,
  onTelemetry,
  className = '',
}: LiveEyeViewportProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const instRef = useRef<LiveEyeInstance | null>(null);
  const stateRef = useRef<SharedEyeState>(state);
  const onTelRef = useRef(onTelemetry);
  const sizeRef = useRef({ w: 640, h: 380 });
  const fontGenRef = useRef(0);

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errMsg, setErrMsg] = useState('');
  const [tel, setTel] = useState<LiveTelemetry | null>(null);

  stateRef.current = state;
  onTelRef.current = onTelemetry;

  // Sync config whenever state changes
  useEffect(() => {
    if (instRef.current) {
      try {
        instRef.current.sync(state);
      } catch {
        // ignore transient sync errors while disposing
      }
    }
  }, [state]);

  // Execute synchronized commands
  useEffect(() => {
    const inst = instRef.current;
    if (!inst || !command) return;
    if (command.type === 'blink') inst.blink(command.double);
    else if (command.type === 'tear') inst.triggerTear();
    else if (command.type === 'startle') inst.startle();
    else if (command.type === 'poke') inst.poke();
    else if (command.type === 'pointer') inst.noticePointer(command.nx, command.ny);
  }, [command]);

  // Mount WASM instance & animation loop
  useEffect(() => {
    let alive = true;
    let raf = 0;
    setStatus('loading');
    setErrMsg('');

    const wrap = wrapRef.current;
    if (wrap) {
      const r = wrap.getBoundingClientRect();
      if (r.width > 16 && r.height > 16) sizeRef.current = { w: r.width, h: r.height };
    }
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        if (e.contentRect.width > 16 && e.contentRect.height > 16) {
          sizeRef.current = { w: e.contentRect.width, h: e.contentRect.height };
        }
      }
    });
    if (wrap) ro.observe(wrap);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        fontGenRef.current += 1;
      });
    }

    createLiveEye(engineId, 2026)
      .then((inst) => {
        if (!alive) {
          inst.dispose();
          return;
        }
        instRef.current = inst;
        inst.sync(stateRef.current);
        setStatus('ready');

        let lastRender = performance.now();
        let lastPush = 0;
        let rafFpsSmooth = 60;
        const samples: number[] = [];
        let accWasm = 0;
        let accDraw = 0;
        let accCount = 0;

        const loop = (now: number) => {
          if (!alive) return;
          raf = requestAnimationFrame(loop);

          const st = stateRef.current;
          const elapsed = now - lastRender;
          // Either uncapped ~260Hz (180-frames) or original 14.5ms cap (1st/2nd/4th/5th-v4)
          const minMs = st.uncapFps ? 3.8 : 14.5;
          if (elapsed < minMs) return;
          const dt = Math.min(0.05, Math.max(0.0005, elapsed / 1000));
          lastRender = now;

          const canvas = canvasRef.current;
          if (!canvas) return;
          const ctx = canvas.getContext('2d', { alpha: false });
          if (!ctx) return;

          const { w, h } = sizeRef.current;
          const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
          const cw = Math.max(1, Math.round(w * dpr));
          const ch = Math.max(1, Math.round(h * dpr));
          if (canvas.width !== cw || canvas.height !== ch) {
            canvas.width = cw;
            canvas.height = ch;
          }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

          const frame = inst.stepAndDraw(ctx, w, h, dpr, dt, st, fontGenRef.current);

          rafFpsSmooth += (1 / dt - rafFpsSmooth) * 0.1;
          samples.push(frame.totalMs);
          if (samples.length > 60) samples.shift();
          accWasm += frame.wasmMs;
          accDraw += frame.drawMs;
          accCount += 1;

          if (now - lastPush > 220 && accCount > 0) {
            lastPush = now;
            const sorted = [...samples].sort((a, b) => a - b);
            const avgTotal = sorted.reduce((a, b) => a + b, 0) / sorted.length;
            const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
            const nextTel: LiveTelemetry = {
              engineId,
              procFps: avgTotal > 0.01 ? 1000 / avgTotal : 999,
              rafFps: rafFpsSmooth,
              wasmMs: accWasm / accCount,
              drawMs: accDraw / accCount,
              totalMs: avgTotal,
              p95Ms: p95,
              pixW: frame.pixW,
              pixH: frame.pixH,
              cols: frame.cols,
              rows: frame.rows,
              asciiPath: frame.asciiPath,
              fallbackNote: frame.fallbackNote,
            };
            accWasm = 0;
            accDraw = 0;
            accCount = 0;
            setTel(nextTel);
            onTelRef.current?.(nextTel);
          }
        };
        raf = requestAnimationFrame(loop);
      })
      .catch((err) => {
        if (!alive) return;
        setStatus('error');
        setErrMsg(err instanceof Error ? err.message : String(err));
      });

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (instRef.current) {
        instRef.current.dispose();
        instRef.current = null;
      }
    };
  }, [engineId]);

  const meta = PROJECTS.find((p) => p.liveId === engineId);
  const title = badgeLabel ?? meta?.shortName ?? engineId;

  return (
    <div
      ref={wrapRef}
      className={`relative w-full h-full overflow-hidden bg-[#060709] select-none ${className}`}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
        const ny = ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1;
        if (onPointerGlobal) onPointerGlobal(nx, ny);
        else instRef.current?.noticePointer(nx, ny);
      }}
      onClick={() => {
        if (onClickPoke) onClickPoke();
        else instRef.current?.poke();
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (onDoubleBlink) onDoubleBlink();
        else instRef.current?.blink(true);
      }}
    >
      <canvas ref={canvasRef} className="block w-full h-full cursor-pointer" />

      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#060709]/85">
          <div className="flex items-center gap-2.5 rounded-full border border-white/10 bg-[#0b0d12] px-3.5 py-1.5 text-[11px] text-[#ece8e1]/75">
            <span className="h-2 w-2 rounded-full bg-[#d8b87c] pulse-live" />
            Загрузка Rust/WASM · {title}…
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 flex items-center justify-center p-4 bg-[#060709]/92">
          <div className="max-w-sm rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-200">
            <div className="font-medium mb-1">Ошибка WASM ({title})</div>
            <div className="font-mono-raw text-[10.5px] opacity-80 break-all">{errMsg}</div>
          </div>
        </div>
      )}

      {showBadge && (
        <>
          <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#090b0f]/82 backdrop-blur-md px-2.5 py-1">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: meta?.accent ?? '#d8b87c' }}
            />
            <span className={`${compact ? 'text-[10px]' : 'text-[11px]'} font-medium text-[#ece8e1]/90`}>
              {title}
            </span>
            {badgeSub && (
              <span className="text-[10px] text-[#d8b87c]/85 border-l border-white/10 pl-2">
                {badgeSub}
              </span>
            )}
            {tel?.fallbackNote && (
              <span className="rounded bg-amber-500/15 border border-amber-400/25 px-1.5 py-0.2 text-[9px] text-amber-200">
                {tel.fallbackNote}
              </span>
            )}
          </div>

          {tel && (
            <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono-raw text-[10px] text-[#ece8e1]/60 tabular-nums">
              <div className="flex items-center gap-2 rounded-md bg-[#090b0f]/78 px-2 py-0.5 border border-white/[0.06]">
                <span className={tel.totalMs <= 5.56 ? 'text-emerald-300' : tel.totalMs <= 16.6 ? 'text-[#d8b87c]' : 'text-rose-300'}>
                  {tel.totalMs.toFixed(1)} мс
                </span>
                <span className="text-white/25">·</span>
                <span>p95 {tel.p95Ms.toFixed(1)}</span>
                <span className="text-white/25">·</span>
                <span>~{Math.round(tel.procFps)} proc</span>
                <span className="text-white/25">·</span>
                <span>{Math.round(tel.rafFps)} rAF</span>
              </div>
              {!compact && (
                <div className="rounded-md bg-[#090b0f]/78 px-2 py-0.5 border border-white/[0.06]">
                  {tel.pixW}×{tel.pixH} · {tel.asciiPath === 'rust-atlas' ? 'Rust Atlas' : tel.asciiPath === 'fillText' ? 'fillText' : 'Pixel'}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
