import { useEffect, useRef, useState } from 'react';
import { Activity, Play } from 'lucide-react';
import { WASM_BYTES_LEN, WASM_SHA256, WASM_VERSION, type EyeController } from '@/eye';
import { Modal } from './Modal';

interface BenchRow {
  scenario: string;
  resolution: string;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
  rendererFps: number;
  displayFps: number;
  nsPerPx: number;
  memoryMb: number;
}

interface BenchModalProps {
  controller: EyeController;
  displayHz: number;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

function fmt(value: number, digits = 2): string {
  return Number.isFinite(value) ? value.toFixed(digits) : '—';
}

/**
 * Real in-browser benchmark of the Rust/WASM renderer. Every row is measured synchronously
 * in the current tab using performance.now(); nothing is hard-coded. The WASM module is the
 * same embedded blob that draws the eye.
 */
export function BenchModal({ controller, displayHz, onClose, onNotify }: BenchModalProps) {
  const [rows, setRows] = useState<BenchRow[] | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const run = () => {
    if (running) return;
    setRunning(true);
    setError(null);
    // Let the browser paint the "running" state before the synchronous native measurement.
    timerRef.current = window.setTimeout(() => {
      try {
        const result = controller.runLiveBenchmark(displayHz) as BenchRow[];
        if (!aliveRef.current) return;
        setRows(result);
        onNotify?.(`Замер готов: ${result.length} сценариев`);
      } catch (err) {
        if (!aliveRef.current) return;
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (aliveRef.current) setRunning(false);
      }
    }, 60);
  };

  const hz = Number.isFinite(displayHz) && displayHz > 0 ? Math.round(displayHz) : 60;

  return (
    <Modal
      title="Замеры производительности"
      subtitle={`Rust/WASM ${WASM_VERSION} · ${(WASM_BYTES_LEN / 1024).toFixed(1)} KiB · sha256 ${WASM_SHA256.slice(0, 12)}…`}
      icon={<Activity className="h-4 w-4" />}
      onClose={onClose}
      size="xl"
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-xl border border-[#d8b87c]/20 bg-[#d8b87c]/[0.05] p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-[11.5px] leading-relaxed text-white/60">
            <p>
              Замер выполняется прямо в этом браузере и в этом табе: 9 сценариев, по 20 кадров после 4 прогревочных.
              Меряется время Rust-рендера одного статического кадра (без Canvas2D-блица), поэтому это честная
              верхняя оценка пропускной способности ядра, а не обещание частоты вашего монитора.
            </p>
            <p className="mt-1.5">
              Последний измеренный rAF-интервал: <span className="font-mono-raw text-[#e6c992]">{hz} Гц</span>. На
              60-герцовом экране rAF физически не может превысить 60 кадров/с — это ограничение дисплея, а не движка.
            </p>
          </div>
          <button
            type="button"
            onClick={run}
            disabled={running}
            data-autofocus
            className="flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#d8b87c] px-3.5 text-[12px] font-medium text-[#141009] transition-colors hover:bg-[#e6c992] disabled:cursor-wait disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? 'Замеряю…' : rows ? 'Повторить замер' : 'Запустить замер'}
          </button>
        </div>

        {error ? (
          <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-[11.5px] text-red-200" role="alert">
            Не удалось выполнить замер: {error}
          </div>
        ) : null}

        {!rows && !running && !error ? (
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-5 text-center text-[11.5px] text-white/45">
            Нажмите «Запустить замер». Цифры появятся здесь и не сохранены заранее.
          </div>
        ) : null}

        {running ? (
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-5 text-center font-mono-raw text-[11px] text-[#e6c992]" role="status">
            Рендерю сценарии в WASM…
          </div>
        ) : null}

        {rows ? (
          <>
            <div className="ui-scroll overflow-x-auto rounded-xl border border-white/[0.08]">
              <table className="w-full min-w-[760px] border-collapse text-left text-[11px]">
                <caption className="sr-only">Результаты браузерного замера Rust/WASM</caption>
                <thead className="bg-white/[0.035] font-mono-raw text-[9.5px] uppercase tracking-[0.1em] text-white/40">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">Сценарий</th>
                    <th scope="col" className="px-3 py-2 font-medium">Кадр</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">avg, мс</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">p50, мс</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">p95, мс</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">render FPS</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">ns/px</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">WASM, МБ</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.scenario} className="border-t border-white/[0.055] text-white/70">
                      <td className="whitespace-nowrap px-3 py-2 font-mono-raw text-[10.5px] text-[#e6c992]">{row.scenario}</td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono-raw text-[10.5px] text-white/45">{row.resolution}</td>
                      <td className="px-3 py-2 text-right font-mono-raw">{fmt(row.avgMs)}</td>
                      <td className="px-3 py-2 text-right font-mono-raw">{fmt(row.p50Ms)}</td>
                      <td className="px-3 py-2 text-right font-mono-raw">{fmt(row.p95Ms)}</td>
                      <td className="px-3 py-2 text-right font-mono-raw text-[#f0d5a0]">{fmt(row.rendererFps, 1)}</td>
                      <td className="px-3 py-2 text-right font-mono-raw">{fmt(row.nsPerPx, 1)}</td>
                      <td className="px-3 py-2 text-right font-mono-raw">{fmt(row.memoryMb, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] leading-relaxed text-white/40">
              Как читать: <span className="font-mono-raw text-white/60">render FPS = 1000 / avg_ms</span> — теоретический
              потолок ядра при данном размере кадра. p95 показывает «хвост» редких медленных кадров. В реальном
              цикле к этому времени добавляется блит в Canvas2D и rAF-планировщик. Для повторяемых CLI-замеров:
              <code className="ml-1 font-mono-raw text-[10.5px] text-[#e6c992]">npm run rust:build &amp;&amp; rust/target/release/uncanny-eye --bench 120 --style pixel --cols 160 --rows 72</code>.
            </p>
          </>
        ) : null}
      </div>
    </Modal>
  );
}
