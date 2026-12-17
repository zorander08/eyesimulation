'use client';

import { useMemo, useState } from 'react';
import { Gauge, Play, Zap } from 'lucide-react';
import type { EyeController } from '@/eye';
import type { BenchmarkRow } from '@/lib/auditTypes';

interface BenchmarksViewProps {
  controller: EyeController | null;
  displayHz: number;
  benchmarks: BenchmarkRow[];
  onBenchmarksAdded: (rows: BenchmarkRow[]) => void;
  onNotify: (msg: string) => void;
}

const BUDGET_180_MS = 5.56;

const ENGINE_LABELS: Record<string, string> = {
  'unified-rust-v41': 'Unified v4.1 (Rust)',
  '1st-best-eye-v4-2nd-try': '1st-v4 (база)',
  '2nd-best-eye-v4-2nd-try': '2nd-v4',
  '3d-best-eye-v4-2nd-try': '3d-v4',
  '4th-best-eye-v4-2nd-try': '4th-v4',
  '5th-best-eye-v4-2nd-try': '5th-v4',
  '180-frames-best-eye': '180-frames (v3)',
  '1st-best-eye-v3-1st-try': '1st-v3',
};

const SCENARIO_LABELS: Record<string, string> = {
  entity_pixel_320: 'Entity · Pixel 320×180',
  masc_pixel_320: 'Masculine · Pixel 320×180',
  fem_pixel_320: 'Feminine · Pixel 320×180',
  entity_pixel_200: 'Entity · Pixel 200×112',
  masc_pixel_200: 'Masculine · Pixel 200×112',
  fem_pixel_200: 'Feminine · Pixel 200×112',
  entity_ascii: 'Entity · ASCII 160×52',
  masc_ascii: 'Masculine · ASCII 160×52',
  fem_ascii: 'Feminine · ASCII 160×52',
};

export function BenchmarksView({
  controller,
  displayHz,
  benchmarks,
  onBenchmarksAdded,
  onNotify,
}: BenchmarksViewProps) {
  const [runtime, setRuntime] = useState<'native_rust' | 'node_wasm' | 'browser_wasm'>('node_wasm');
  const [scenario, setScenario] = useState<string>('masc_pixel_320');
  const [running, setRunning] = useState(false);

  const chartRows = useMemo(() => {
    return benchmarks
      .filter((b) => b.runtime === 'native_rust' && b.scenario === scenario)
      .sort((a, b) => a.avgMs - b.avgMs);
  }, [benchmarks, scenario]);

  const maxMs = Math.max(BUDGET_180_MS * 1.4, ...chartRows.map((r) => r.avgMs), 1);

  const wasmPairs = useMemo(() => {
    const u = benchmarks.filter((b) => b.runtime === 'node_wasm' && b.engineId === 'unified-rust-v41');
    const o = benchmarks.filter((b) => b.runtime === 'node_wasm' && b.engineId === '1st-best-eye-v4-2nd-try');
    return u.map((ur) => {
      const or = o.find((x) => x.scenario === ur.scenario);
      return {
        scenario: ur.scenario,
        resolution: ur.resolution,
        orig: or ?? null,
        unif: ur,
        speedup: or ? or.avgMs / ur.avgMs : null,
      };
    });
  }, [benchmarks]);

  const browserRuns = useMemo(
    () => benchmarks.filter((b) => b.runtime === 'browser_wasm').slice(0, 27),
    [benchmarks],
  );

  const runLive = async () => {
    if (!controller || running) return;
    setRunning(true);
    // Let spinner paint
    await new Promise((r) => setTimeout(r, 40));
    try {
      const results = controller.runLiveBenchmark(displayHz || 60);
      const res = await fetch('/api/benchmarks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runs: results.map((r) => ({
            engineId: 'unified-rust-v41',
            runtime: 'browser_wasm',
            scenario: r.scenario,
            resolution: r.resolution,
            avgMs: Number(r.avgMs.toFixed(3)),
            p50Ms: Number(r.p50Ms.toFixed(3)),
            p95Ms: Number(r.p95Ms.toFixed(3)),
            rendererFps: Number(r.rendererFps.toFixed(1)),
            displayFps: Math.round(displayHz || 60),
            nsPerPx: Number(r.nsPerPx.toFixed(1)),
            memoryMb: Number(r.memoryMb.toFixed(2)),
            note: 'Живой замер в браузере пользователя',
          })),
        }),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      onBenchmarksAdded(data.inserted);
      setRuntime('browser_wasm');
      onNotify(`Сохранено ${data.inserted.length} живых замеров в PostgreSQL`);
    } catch {
      onNotify('Ошибка запуска/сохранения бенчмарка');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="ui-scroll h-full w-full overflow-y-auto px-4 pb-16 pt-20 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <p className="font-mono-raw text-[10.5px] uppercase tracking-[0.22em] text-[#d8b87c]">
              MEASURED BENCHMARKS · TARGET 180 FPS = 5.56 MS/FRAME
            </p>
            <h1 className="mt-1.5 text-2xl font-semibold text-[#f4efe6]">
              Производительность и цель <span className="text-[#d8b87c]">180 FPS</span>
            </h1>
            <p className="mt-1 max-w-2xl text-[13px] text-white/55">
              Честное разделение: <strong>FPS рендерера</strong> (время вычисления кадра Rust/WASM),{' '}
              <strong>p95 мс</strong> (стабильность) и <strong>видимая частота rAF</strong>{' '}
              (зависит от вашего монитора и браузера — сейчас ~{Math.round(displayHz || 60)} Гц).
            </p>
          </div>
          <button
            type="button"
            disabled={!controller || running}
            onClick={runLive}
            className="flex items-center gap-2 rounded-lg bg-[#d8b87c] px-4 py-2 text-[12px] font-semibold text-[#141009] shadow-lg transition hover:bg-[#e7ca94] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {running ? 'Выполняю 9 сценариев…' : 'Запустить живой WASM-бенчмарк'}
          </button>
        </div>

        {/* Highlight cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.05] p-3.5">
            <div className="font-mono-raw text-[10px] uppercase text-emerald-200/80">
              Ускорение WASM (Masc)
            </div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-emerald-300">1.71×</div>
            <div className="text-[11px] text-white/55">200×112: 3.83 мс (261 FPS)</div>
          </div>
          <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.05] p-3.5">
            <div className="font-mono-raw text-[10px] uppercase text-emerald-200/80">
              ASCII GlyphAtlas (960×624)
            </div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-emerald-300">1.18 мс</div>
            <div className="text-[11px] text-white/55">845 FPS WASM (вм. 12–20 мс)</div>
          </div>
          <div className="rounded-xl border border-[#d8b87c]/30 bg-[#d8b87c]/[0.05] p-3.5">
            <div className="font-mono-raw text-[10px] uppercase text-[#e6c992]">
              Сходство vs 1st-v4
            </div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-[#f2dfb7]">99.99%</div>
            <div className="text-[11px] text-white/55">PSNR 54.17–66.84 дБ</div>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#0b0d12]/90 p-3.5">
            <div className="font-mono-raw text-[10px] uppercase text-white/45">
              Бюджет 180 FPS
            </div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-[#f4efe6]">5.56 мс</div>
            <div className="text-[11px] text-white/55">WASM 366.7 KB · init 1.5 мс</div>
          </div>
        </div>

        {/* Runtime tabs */}
        <div className="flex items-center gap-2">
          {(
            [
              ['node_wasm', 'WASM: 1st-v4 vs Unified v4.1'],
              ['native_rust', 'Native Rust: все 7 + Unified'],
              ['browser_wasm', `Браузерные замеры (${browserRuns.length})`],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setRuntime(k)}
              className={`rounded-lg border px-3 py-1.5 text-[12px] transition ${
                runtime === k
                  ? 'border-[#d8b87c] bg-[#d8b87c] font-medium text-[#141009]'
                  : 'border-white/10 bg-[#0b0d12] text-white/65 hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {runtime === 'node_wasm' && (
          <section className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#0b0d12]/90">
            <table className="w-full min-w-[760px] border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-white/[0.08] font-mono-raw text-[10px] uppercase tracking-wider text-white/45">
                  <th className="px-4 py-3">Сценарий</th>
                  <th className="px-4 py-3">Сетка</th>
                  <th className="px-4 py-3">1st-v4 WASM</th>
                  <th className="px-4 py-3">Unified v4.1 WASM</th>
                  <th className="px-4 py-3">p95 (v4.1)</th>
                  <th className="px-4 py-3">Ускорение</th>
                  <th className="px-4 py-3">≤ 5.56 мс?</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] font-mono-raw">
                {wasmPairs.map((p) => {
                  const under = p.unif.avgMs <= BUDGET_180_MS;
                  return (
                    <tr key={p.scenario} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-2.5 font-sans text-[#f4efe6]">{p.scenario}</td>
                      <td className="px-4 py-2.5 text-white/60">{p.resolution}</td>
                      <td className="px-4 py-2.5 text-white/55">
                        {p.orig
                          ? `${p.orig.avgMs.toFixed(2)} мс (${p.orig.rendererFps.toFixed(0)} FPS)`
                          : '— (нет в 1st-v4)'}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-[#e6c992]">
                        {p.unif.avgMs.toFixed(2)} мс ({p.unif.rendererFps.toFixed(1)} FPS)
                      </td>
                      <td className="px-4 py-2.5 text-white/60">
                        {p.unif.p95Ms ? `${p.unif.p95Ms.toFixed(2)} мс` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-emerald-300">
                        {p.speedup ? `${p.speedup.toFixed(2)}×` : 'новое'}
                      </td>
                      <td className="px-4 py-2.5">
                        {under ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">
                            <Zap className="h-3 w-3" /> ДА
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-white/[0.06] px-2 py-0.5 text-[10px] text-white/55">
                            <Gauge className="h-3 w-3" /> Auto 180Hz
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="border-t border-white/[0.06] px-4 py-3 text-[11.5px] text-white/50">
              Среда: Linux x86_64 (4 vCPU, 3.8 GiB RAM), Node.js v22.23.4 (V8), Rust 1.100.1. В
              режиме ASCII 160×52 суммарно с <code className="font-mono-raw">composite_ascii</code>{' '}
              (1.18 мс): Masculine = 3.10 мс (322 FPS), Feminine = 3.82 мс (262 FPS), Entity = 4.21
              мс (238 FPS) — все три укладываются в бюджет 180 FPS!
            </div>
          </section>
        )}

        {runtime === 'native_rust' && (
          <section className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0b0d12]/90 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[13px] font-semibold text-[#f4efe6]">
                Сравнение всех 7 Rust-ядер + Unified v4.1 (открытое веко <code className="font-mono-raw">lid=1.00</code>, release)
              </div>
              <select
                aria-label="Сценарий бенчмарка"
                value={scenario}
                onChange={(e) => setScenario(e.target.value)}
                className="rounded-lg border border-white/12 bg-black/60 px-3 py-1.5 text-[12px] text-[#f4efe6] outline-none"
              >
                {Object.entries(SCENARIO_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k} className="bg-[#0c0e12]">
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative space-y-2.5 pt-2">
              {chartRows.map((r) => {
                const pct = Math.min(100, (r.avgMs / maxMs) * 100);
                const isUnif = r.engineId === 'unified-rust-v41';
                return (
                  <div key={r.id} className="grid grid-cols-[150px_1fr_175px] items-center gap-3 text-[11.5px]">
                    <div className={`truncate font-medium ${isUnif ? 'text-[#f0d6a3]' : 'text-white/75'}`}>
                      {ENGINE_LABELS[r.engineId] ?? r.engineId}
                    </div>
                    <div className="relative h-6 overflow-hidden rounded-md bg-white/[0.05]">
                      <div
                        className="absolute bottom-0 top-0 z-10 w-px bg-emerald-400/70"
                        style={{ left: `${(BUDGET_180_MS / maxMs) * 100}%` }}
                        title="5.56 мс = 180 FPS"
                      />
                      <div
                        className={`h-full rounded-md transition-all ${
                          isUnif
                            ? 'bg-gradient-to-r from-[#b8924f] to-[#e6c992]'
                            : 'bg-white/20'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="text-right font-mono-raw text-[11px] tabular-nums text-white/75">
                      <span className={isUnif ? 'font-semibold text-[#f0d6a3]' : ''}>
                        {r.avgMs.toFixed(2)} мс
                      </span>{' '}
                      <span className="text-white/45">
                        ({r.rendererFps.toFixed(0)} FPS{r.nsPerPx ? ` · ${r.nsPerPx.toFixed(0)} ns` : ''})
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-white/45">
              Зелёная вертикальная линия — 5.56 мс (порог 180 FPS). Примечание: <code className="font-mono-raw">3d-v4</code> принудительно обрезает ширину до 260×180 (46 800 px против 57 600 px у остальных), поэтому ориентируйтесь на колонку <code className="font-mono-raw">ns/px</code>.
            </p>
          </section>
        )}

        {runtime === 'browser_wasm' && (
          <section className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#0b0d12]/90">
            {browserRuns.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-white/55">
                Пока нет сохранённых браузерных замеров. Нажмите{' '}
                <strong className="text-[#d8b87c]">«Запустить живой WASM-бенчмарк»</strong> выше,
                чтобы измерить реальную скорость на вашем устройстве и сохранить её в PostgreSQL.
              </div>
            ) : (
              <table className="w-full min-w-[740px] border-collapse text-left font-mono-raw text-[11.5px]">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[10px] uppercase tracking-wider text-white/45">
                    <th className="px-4 py-3">Сценарий</th>
                    <th className="px-4 py-3">Сетка</th>
                    <th className="px-4 py-3">Avg мс</th>
                    <th className="px-4 py-3">p95 мс</th>
                    <th className="px-4 py-3">Render FPS</th>
                    <th className="px-4 py-3">Display Hz</th>
                    <th className="px-4 py-3">RAM MB</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {browserRuns.map((r) => (
                    <tr key={r.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-2.5 font-sans text-[#f4efe6]">{r.scenario}</td>
                      <td className="px-4 py-2.5 text-white/60">{r.resolution}</td>
                      <td className="px-4 py-2.5 text-[#e6c992]">{r.avgMs.toFixed(2)}</td>
                      <td className="px-4 py-2.5 text-white/60">{r.p95Ms?.toFixed(2) ?? '—'}</td>
                      <td className="px-4 py-2.5 font-semibold text-emerald-300">
                        {r.rendererFps.toFixed(1)}
                      </td>
                      <td className="px-4 py-2.5 text-white/50">{r.displayFps ?? '—'} Гц</td>
                      <td className="px-4 py-2.5 text-white/50">{r.memoryMb?.toFixed(2) ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
