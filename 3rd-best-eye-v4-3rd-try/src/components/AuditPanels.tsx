import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FolderGit2,
  Gauge,
  GitBranch,
  GitCommitHorizontal,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  BUG_MATRIX,
  COMPONENT_MATRIX,
  computeWeightedScore,
  CRITERIA_LABELS,
  DEFAULT_WEIGHTS,
  GIT_COMMITS,
  PROJECTS,
  README_DISCREPANCIES,
  REPO_META,
  RISKS_AND_CONFLICTS,
  RUST_WORKSPACE_TREE,
  UNIQUE_IRIS_29,
  type CriteriaScores,
  type LiveEngineId,
} from '../data/auditData';
import {
  runBrowserBenchmark,
  type BrowserBenchRow,
} from '../engines/unifiedAdapter';
import { EyeSlider } from './EyeSlider';

const RUST_PROJECTS = PROJECTS.filter((p) => p.kind === 'rust-wasm');
const LEGACY_PROJECTS = PROJECTS.filter((p) => p.kind !== 'rust-wasm');

function fmtKB(bytes: number | null | undefined): string {
  if (!bytes) return '—';
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function SectionHeader({
  eyebrow,
  title,
  subtitle,
  right,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
      <div className="max-w-3xl">
        <div className="text-[10.5px] font-medium uppercase tracking-[0.2em] text-[#d8b87c]/90">
          {eyebrow}
        </div>
        <h1 className="mt-1 text-2xl sm:text-[26px] font-semibold tracking-tight text-[#ece8e1]">
          {title}
        </h1>
        <p className="mt-1.5 text-[13px] text-white/55 leading-relaxed">{subtitle}</p>
      </div>
      {right}
    </div>
  );
}

/* ============================================================================
 * A. REPOSITORY INVENTORY & BUG MATRIX
 * ========================================================================== */
export function InventoryPanel({ onLaunchEngine }: { onLaunchEngine: (id: LiveEngineId) => void }) {
  return (
    <div className="panel-in mx-auto max-w-6xl px-5 sm:px-8 py-6 pb-16 space-y-6">
      <SectionHeader
        eyebrow="Раздел A · Аудит репозитория"
        title="Инвентаризация, Git-история и матрица багов"
        subtitle="Проверка выполнена напрямую через git clone --mirror, SHA-256 хеширование папок legacy/, diff против коммита cfa1788, реальный запуск tsc --noEmit и vite build."
        right={
          <div className="flex flex-wrap gap-2 font-mono-raw text-[11px]">
            <span className="rounded-full border border-white/10 bg-[#0d1016] px-3 py-1 text-white/75">
              HEAD: <span className="text-[#d8b87c]">{REPO_META.headCommit}</span>
            </span>
            <span className="rounded-full border border-white/10 bg-[#0d1016] px-3 py-1 text-white/75">
              1 ветка · 0 тегов · 0 сабмодулей
            </span>
          </div>
        }
      />

      {/* Summary KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { k: 'Уникальных проектов', v: '11', s: '7 Rust/WASM + 3 legacy TS + 1 root' },
          { k: 'Сборка Rust/WASM', v: '6 / 7', s: '3d-v4 падает (нет src/wasm/pkg/)' },
          { k: 'Копий legacy/', v: '5 × 4', s: 'Байт-идентичны cfa1788 (SHA-256)' },
          { k: 'WebGL / WASM SIMD', v: '0 / 7', s: 'Все 7 — скалярный CPU f32 шейдинг' },
        ].map((card) => (
          <div key={card.k} className="rounded-2xl border border-white/[0.08] bg-[#0c0f14] p-4">
            <div className="text-[10.5px] uppercase tracking-wider text-white/45">{card.k}</div>
            <div className="mt-1.5 text-2xl font-semibold text-[#ece8e1] font-mono-raw tabular-nums">
              {card.v}
            </div>
            <div className="mt-1 text-[11px] text-white/45 leading-snug">{card.s}</div>
          </div>
        ))}
      </div>

      {/* Discrepancies vs README */}
      <div className="rounded-2xl border border-[#d8b87c]/25 bg-[#d8b87c]/[0.05] p-4 space-y-2">
        <div className="flex items-center gap-2 text-[12px] font-medium text-[#f0d8a8]">
          <AlertTriangle className="h-4 w-4 text-[#d8b87c]" />
          Расхождения между README.md и фактическими файлами
        </div>
        <ul className="space-y-1.5 text-[12px] text-[#ece8e1]/75 list-disc pl-5 leading-relaxed">
          {README_DISCREPANCIES.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>

      {/* Full Inventory Table */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0f14] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between">
          <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#ece8e1]">
            <FolderGit2 className="h-4 w-4 text-[#d8b87c]" />
            Все 11 независимых проектов (7 Rust/WASM + 4 исходника)
          </div>
          <span className="text-[11px] text-white/40">Дубликаты legacy/ исключены из счёта</span>
        </div>
        <div className="overflow-x-auto ui-scroll">
          <table className="w-full text-left text-[11.5px] border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] bg-[#080a0e] text-[10px] uppercase tracking-wider text-white/45">
                <th className="py-2.5 px-3.5">Папка / проект</th>
                <th className="py-2.5 px-2.5">Сборка</th>
                <th className="py-2.5 px-2.5">Стек / ABI</th>
                <th className="py-2.5 px-2.5 text-right">RS / TS</th>
                <th className="py-2.5 px-2.5 text-right">WASM raw</th>
                <th className="py-2.5 px-2.5 text-right">dist HTML</th>
                <th className="py-2.5 px-2.5 text-center">Тесты</th>
                <th className="py-2.5 px-2.5 text-center">Эм / Рад / Кож</th>
                <th className="py-2.5 px-3 text-right">Живой тест</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {PROJECTS.map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.02] transition">
                  <td className="py-2.5 px-3.5">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: p.accent }} />
                      <div>
                        <div className="font-medium text-[#ece8e1]">{p.shortName}</div>
                        <div className="font-mono-raw text-[10px] text-white/40">{p.folder}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-2.5">
                    {p.buildStatus === 'ok' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 border border-emerald-400/25 px-2 py-0.5 text-[10px] text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> OK
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-400/30 px-2 py-0.5 text-[10px] text-rose-300" title={p.buildError}>
                        <XCircle className="h-3 w-3" /> FAIL
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-2.5 text-white/65 max-w-[210px]">
                    <div className="truncate" title={p.stack}>{p.wasmAbi ?? p.generation}</div>
                    <div className="text-[10px] text-white/38 truncate">{p.cargoDeps ?? p.stack}</div>
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-raw text-[10.5px] text-white/65 tabular-nums whitespace-nowrap">
                    {p.rsLines ? `${p.rsLines.toLocaleString()}L` : '—'} / {p.tsLines.toLocaleString()}L
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-raw text-[10.5px] text-white/75 tabular-nums whitespace-nowrap">
                    {fmtKB(p.wasmRawBytes)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-raw text-[10.5px] text-white/75 tabular-nums whitespace-nowrap">
                    {p.distRawBytes ? (
                      <span>
                        {fmtKB(p.distRawBytes)}{' '}
                        <span className="text-white/38">({fmtKB(p.distGzipBytes)} gz)</span>
                      </span>
                    ) : (
                      <span className="text-rose-300">нет</span>
                    )}
                  </td>
                  <td className="py-2.5 px-2.5 text-center font-mono-raw text-[11px] text-white/75">
                    {p.rustTests ?? '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-center font-mono-raw text-[10.5px] text-white/70 whitespace-nowrap">
                    {p.counts.emotions}{p.counts.hasHeart ? '♥' : ''} / {p.counts.irises} / {p.counts.skins}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {p.liveId ? (
                      <button
                        onClick={() => onLaunchEngine(p.liveId!)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#d8b87c]/35 bg-[#d8b87c]/10 px-2.5 py-1 text-[10.5px] text-[#f0d8a8] hover:bg-[#d8b87c]/20 transition"
                      >
                        <Play className="h-2.5 w-2.5" /> Открыть
                      </button>
                    ) : (
                      <span className="text-[10px] text-white/30">
                        {p.id === 'v3_4' ? 'PNG в Сравнении' : 'legacy'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bug Matrix */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0f14] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.07]">
          <div className="text-[12.5px] font-medium text-[#ece8e1]">
            Матрица реальных дефектов и ограничений (проверено по коду и сборке)
          </div>
        </div>
        <div className="overflow-x-auto ui-scroll">
          <table className="w-full text-left text-[11px] border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] bg-[#080a0e] text-[10px] uppercase tracking-wider text-white/45">
                <th className="py-2 px-3.5 min-w-[240px]">Дефект / ограничение</th>
                {(['v4_4', 'v1_4', 'v2_4', 'v5_4', 'v180', 'v3_4', 'v1_3'] as const).map((id) => (
                  <th key={id} className="py-2 px-2 text-center whitespace-nowrap">
                    {PROJECTS.find((p) => p.id === id)?.shortName.replace(' (2nd try)', '').replace(' (1st try)', '')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {BUG_MATRIX.map((row) => (
                <tr key={row.id} className="hover:bg-white/[0.015]">
                  <td className="py-2.5 px-3.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                          row.severity === 'critical'
                            ? 'bg-rose-500'
                            : row.severity === 'high'
                            ? 'bg-amber-400'
                            : row.severity === 'medium'
                            ? 'bg-sky-400'
                            : 'bg-white/35'
                        }`}
                      />
                      <span className="font-medium text-[#ece8e1]/90">{row.title}</span>
                    </div>
                    <div className="mt-0.5 pl-3.5 text-[10px] text-white/42">{row.detail}</div>
                  </td>
                  {(['v4_4', 'v1_4', 'v2_4', 'v5_4', 'v180', 'v3_4', 'v1_3'] as const).map((id) => {
                    const cell = row.status[id];
                    return (
                      <td key={id} className="py-2 px-1.5 text-center">
                        <span
                          className={`inline-block rounded-md px-1.5 py-0.5 font-mono-raw text-[9.5px] whitespace-nowrap border ${
                            cell.ok
                              ? 'bg-emerald-500/10 border-emerald-400/20 text-emerald-300/90'
                              : 'bg-rose-500/12 border-rose-400/25 text-rose-200'
                          }`}
                        >
                          {cell.ok ? '✓ ' : '✗ '}
                          {cell.note}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Git History */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0f14] p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#ece8e1]">
            <GitCommitHorizontal className="h-4 w-4 text-[#d8b87c]" />
            История коммитов (main · 8 основных узлов)
          </div>
          <a
            href={REPO_META.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[11px] text-[#d8b87c] hover:underline"
          >
            GitHub <ExternalLink className="h-3 w-3" />
          </a>
        </div>
        <div className="space-y-1.5">
          {GIT_COMMITS.map((c, idx) => (
            <div
              key={c.hash}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.05] bg-[#080a0e] px-3 py-2 text-[11.5px]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={`font-mono-raw text-[10.5px] px-1.5 py-0.5 rounded ${idx === 0 ? 'bg-[#d8b87c]/20 text-[#f0d8a8]' : 'bg-white/[0.05] text-white/55'}`}>
                  {c.hash}
                </span>
                <span className="text-[#ece8e1]/85 truncate">{c.message}</span>
              </div>
              <span className="text-[10.5px] text-white/40">{c.role}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * B. WEIGHTED RANKING
 * ========================================================================== */
export function RankingPanel({ onLaunchEngine }: { onLaunchEngine: (id: LiveEngineId) => void }) {
  const [weights, setWeights] = useState<CriteriaScores>(DEFAULT_WEIGHTS);
  const [expanded, setExpanded] = useState<string | null>('v4_4');

  const rankedRust = useMemo(() => {
    return [...RUST_PROJECTS]
      .map((p) => ({ p, total: computeWeightedScore(p.scores, weights) }))
      .sort((a, b) => b.total - a.total);
  }, [weights]);

  const rankedLegacy = useMemo(() => {
    return [...LEGACY_PROJECTS]
      .map((p) => ({ p, total: computeWeightedScore(p.scores, weights) }))
      .sort((a, b) => b.total - a.total);
  }, [weights]);

  const weightSum = Object.values(weights).reduce((a, b) => a + b, 0);

  return (
    <div className="panel-in mx-auto max-w-6xl px-5 sm:px-8 py-6 pb-16 space-y-6">
      <SectionHeader
        eyebrow="Раздел B · Независимый рейтинг"
        title="Оценка по 7 критериям (30 / 20 / 15 / 15 / 10 / 5 / 5%)"
        subtitle="Вы можете сдвигать веса ниже, чтобы проверить чувствительность рейтинга (например, если поднять «Скорость» до 40%, 180-frames поднимется к вершине). Итоговый балл — из 100."
        right={
          <button
            onClick={() => setWeights(DEFAULT_WEIGHTS)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0d1016] px-3 py-1.5 text-[11px] text-white/75 hover:text-white transition"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Стандартные веса
          </button>
        }
      />

      {/* Interactive weight sliders */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0f14] p-4 space-y-3">
        <div className="flex items-center justify-between text-[11.5px]">
          <span className="font-medium text-[#ece8e1]">Веса критериев (автонормализация)</span>
          <span className="font-mono-raw text-[10.5px] text-white/45">Сумма: {weightSum}</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {(Object.keys(DEFAULT_WEIGHTS) as (keyof CriteriaScores)[]).map((k) => (
            <EyeSlider
              key={k}
              label={CRITERIA_LABELS[k].short}
              value={weights[k]}
              min={0}
              max={50}
              step={5}
              defaultValue={DEFAULT_WEIGHTS[k]}
              display={`${weightSum > 0 ? Math.round((weights[k] / weightSum) * 100) : 0}%`}
              onChange={(v) => setWeights((prev) => ({ ...prev, [k]: v }))}
            />
          ))}
        </div>
      </div>

      {/* Main Ranking Table (7 Rust/WASM attempts) */}
      <div className="space-y-2.5">
        {rankedRust.map(({ p, total }, idx) => {
          const isOpen = expanded === p.id;
          return (
            <div
              key={p.id}
              className={`rounded-2xl border transition overflow-hidden ${
                idx === 0
                  ? 'border-[#d8b87c]/45 bg-[#0e1117]'
                  : 'border-white/[0.08] bg-[#0c0f14]'
              }`}
            >
              <div
                onClick={() => setExpanded(isOpen ? null : p.id)}
                className="flex flex-wrap items-center gap-4 px-4 py-3.5 cursor-pointer hover:bg-white/[0.02]"
              >
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-mono-raw text-sm font-semibold ${idx === 0 ? 'bg-[#d8b87c] text-[#090a0d]' : 'bg-white/[0.06] text-white/75'}`}>
                  #{idx + 1}
                </div>
                <div className="min-w-[200px] flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[14px] text-[#ece8e1]">{p.shortName}</span>
                    {idx === 0 && (
                      <span className="rounded-full bg-[#d8b87c]/18 border border-[#d8b87c]/40 px-2 py-0.5 text-[9.5px] font-medium text-[#f0d8a8]">
                        Лучшая база
                      </span>
                    )}
                    {p.buildStatus === 'fail' && (
                      <span className="rounded-full bg-rose-500/15 border border-rose-400/30 px-2 py-0.5 text-[9.5px] text-rose-300">
                        Сборка FAIL
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-white/48 mt-0.5">{p.verdict}</div>
                </div>

                {/* Mini criterion bars */}
                <div className="hidden xl:grid grid-cols-7 gap-2 text-center">
                  {(Object.keys(DEFAULT_WEIGHTS) as (keyof CriteriaScores)[]).map((k) => (
                    <div key={k} className="w-12">
                      <div className="font-mono-raw text-[11px] text-[#ece8e1]/80 tabular-nums">
                        {p.scores[k].toFixed(1)}
                      </div>
                      <div className="mt-1 h-1 rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${p.scores[k] * 10}%`, backgroundColor: p.accent }}
                        />
                      </div>
                      <div className="mt-0.5 text-[8.5px] text-white/35">{CRITERIA_LABELS[k].short}</div>
                    </div>
                  ))}
                </div>

                <div className="text-right min-w-[76px]">
                  <div className="font-mono-raw text-xl font-semibold text-[#ece8e1] tabular-nums">
                    {total.toFixed(1)}
                  </div>
                  <div className="text-[9.5px] text-white/40">из 100</div>
                </div>
              </div>

              {isOpen && (
                <div className="border-t border-white/[0.07] bg-[#080a0e] px-5 py-4 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[12px]">
                    <div className="space-y-1.5">
                      <div className="text-[10.5px] uppercase tracking-wider text-emerald-300/85 font-medium">
                        Сильные стороны (что забираем)
                      </div>
                      <ul className="space-y-1 text-white/75 list-disc pl-4 leading-relaxed">
                        {p.strengths.map((s) => <li key={s}>{s}</li>)}
                      </ul>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[10.5px] uppercase tracking-wider text-rose-300/85 font-medium">
                        Слабые стороны (за что снижен балл)
                      </div>
                      <ul className="space-y-1 text-white/65 list-disc pl-4 leading-relaxed">
                        {p.weaknesses.map((w) => <li key={w}>{w}</li>)}
                      </ul>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-[11px] text-white/50">
                    <span>
                      Анатомия: Masc <b className="text-white/80">{p.anatomySources.masculine}</b> · Fem{' '}
                      <b className="text-white/80">{p.anatomySources.feminine}</b> · rAF: <b className="text-white/80">{p.rafCap}</b>
                    </span>
                    {p.liveId && (
                      <button
                        onClick={() => onLaunchEngine(p.liveId!)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#d8b87c] px-3 py-1 text-[11px] font-medium text-[#090a0d] hover:bg-[#e4c88f] transition"
                      >
                        <Play className="h-3 w-3" /> Запустить на сцене
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Legacy baseline strip */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#0a0c10] p-4 space-y-2.5">
        <div className="text-[11px] uppercase tracking-wider text-white/45 font-medium">
          Базовые исходники (TS / Python · для справки и первоисточников)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {rankedLegacy.map(({ p, total }) => (
            <div key={p.id} className="rounded-xl border border-white/[0.06] bg-[#0d1016] p-3">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-[#ece8e1]">{p.shortName}</span>
                <span className="font-mono-raw text-[12px] text-[#d8b87c]">{total.toFixed(1)}</span>
              </div>
              <div className="mt-1 text-[10.5px] text-white/48 leading-snug">{p.verdict}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * C & D. INTERACTIVE COMPONENT SELECTION MATRIX & VISUAL PRESERVATION
 * ========================================================================== */
export function MatrixPanel({
  selections,
  onSelect,
  onReset,
}: {
  selections: Record<string, string>;
  onSelect: (compId: string, value: string) => void;
  onReset: () => void;
}) {
  const [copied, setCopied] = useState<'md' | 'json' | null>(null);

  const buildMarkdown = () => {
    const lines = [
      '# UNCANNY EYE — Согласованная матрица сборки (unified-rust/)',
      '',
      `Базовый коммит аудита: \`${REPO_META.headCommit}\``,
      '',
      '| Компонент | Выбранный источник | Что переиспользуем |',
      '|---|---|---|',
      ...COMPONENT_MATRIX.map(
        (c) => `| ${c.component} | ${selections[c.id] ?? c.recommended} | ${c.reuse} |`,
      ),
    ];
    return lines.join('\n');
  };

  const copyText = async (kind: 'md' | 'json') => {
    const txt =
      kind === 'md'
        ? buildMarkdown()
        : JSON.stringify(
            {
              baseCommit: REPO_META.headCommit,
              targetDir: 'unified-rust/',
              selections: Object.fromEntries(
                COMPONENT_MATRIX.map((c) => [c.id, selections[c.id] ?? c.recommended]),
              ),
            },
            null,
            2,
          );
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      // fallback download
      downloadJson(txt, kind === 'md' ? 'uncanny-eye-blueprint.md' : 'uncanny-eye-blueprint.json');
    }
  };

  const downloadJson = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="panel-in mx-auto max-w-6xl px-5 sm:px-8 py-6 pb-16 space-y-6">
      <SectionHeader
        eyebrow="Разделы C & D · Конструктор сборки"
        title="Матрица выбора компонентов и план сохранения визуала"
        subtitle="Ни один проект не берётся целиком — каждая из 17 подсистем собрана из сильнейшего проверенного донора. Выбор Masculine / Feminine / Entity сразу меняет живой WASM-движок в режиме «Превью сборки» на вкладке Обзор!"
        right={
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => copyText('md')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0d1016] px-3 py-1.5 text-[11px] text-white/80 hover:border-[#d8b87c]/40 hover:text-white transition"
            >
              {copied === 'md' ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
              Копировать MD
            </button>
            <button
              onClick={() => copyText('json')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#d8b87c] px-3 py-1.5 text-[11px] font-medium text-[#090a0d] hover:bg-[#e5ca92] transition"
            >
              {copied === 'json' ? <Check className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
              Экспорт JSON
            </button>
            <button
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#0d1016] px-2.5 py-1.5 text-[11px] text-white/60 hover:text-white"
              title="Вернуть рекомендации аудита"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      />

      {/* Interactive Matrix Table */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0f14] overflow-hidden">
        <div className="overflow-x-auto ui-scroll">
          <table className="w-full text-left text-[11.5px] border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] bg-[#080a0e] text-[10px] uppercase tracking-wider text-white/45">
                <th className="py-2.5 px-3.5 w-[210px]">Компонент</th>
                <th className="py-2.5 px-3 w-[290px]">Выбранный источник (можно изменить)</th>
                <th className="py-2.5 px-3">Почему лучший (факты)</th>
                <th className="py-2.5 px-3 w-[240px]">Что переиспользуем</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {COMPONENT_MATRIX.map((c) => {
                const cur = selections[c.id] ?? c.recommended;
                const isCustom = cur !== c.recommended;
                return (
                  <tr key={c.id} className="hover:bg-white/[0.018] align-top">
                    <td className="py-3 px-3.5">
                      <div className="font-medium text-[#ece8e1]">{c.component}</div>
                      <span className="mt-1 inline-block rounded bg-white/[0.05] px-1.5 py-0.5 text-[9.5px] uppercase text-white/45">
                        {c.category}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={cur}
                        onChange={(e) => onSelect(c.id, e.target.value)}
                        className={`w-full rounded-lg border px-2.5 py-1.5 text-[11px] outline-none ${
                          isCustom
                            ? 'border-sky-400/50 bg-sky-950/30 text-sky-100'
                            : 'border-[#d8b87c]/30 bg-[#07090d] text-[#f0d8a8]'
                        }`}
                      >
                        {c.options.map((opt) => (
                          <option key={opt.label} value={opt.label} className="bg-[#0a0c10] text-[#ece8e1]">
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <div className="mt-1 text-[10px] text-white/42">
                        {c.options.find((o) => o.label === cur)?.note}
                      </div>
                      {c.combineWith && (
                        <div className="mt-1 text-[9.5px] text-emerald-300/80">
                          + Объединить: {c.combineWith}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-white/70 leading-relaxed text-[11px]">{c.why}</td>
                    <td className="py-3 px-3 font-mono-raw text-[10px] text-white/55 leading-relaxed">{c.reuse}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 29 Iris Union Discovery */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0f14] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#ece8e1]">
            <Sparkles className="h-4 w-4 text-[#d8b87c]" />
            Находка: 29 уникальных радужек (ни одна из 7 версий не сохранила все!)
          </div>
          <span className="text-[11px] text-rose-300">storm-hazel потеряна во всех 7 WASM</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
          <div className="rounded-xl border border-white/[0.06] bg-[#080a0e] p-3">
            <div className="text-[10px] uppercase tracking-wider text-emerald-300/80 mb-1.5">
              24 радужки (уже есть в 2nd-v4)
            </div>
            <div className="flex flex-wrap gap-1 font-mono-raw text-[10px] text-white/65">
              {UNIQUE_IRIS_29.in2ndV4.map((id) => (
                <span key={id} className="rounded bg-white/[0.04] px-1.5 py-0.5">{id}</span>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-amber-400/20 bg-amber-950/15 p-3">
            <div className="text-[10px] uppercase tracking-wider text-amber-300 mb-1.5">
              +5 недостающих (восстанавливаем до 29)
            </div>
            <div className="space-y-1">
              {UNIQUE_IRIS_29.missingFrom2ndV4.map((m) => (
                <div key={m.id} className="flex items-center justify-between font-mono-raw text-[10px]">
                  <span className="text-amber-200">{m.id}</span>
                  <span className="text-white/50">{m.source}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Section D: Visual Preservation Plan */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0f14] p-5 space-y-2.5">
        <div className="text-[10.5px] uppercase tracking-[0.18em] text-[#d8b87c]">
          Раздел D · План сохранения визуальной идентичности
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[12px] text-white/70 leading-relaxed pt-1">
          <div className="rounded-xl border border-white/[0.06] bg-[#080a0e] p-3.5">
            <div className="font-medium text-[#ece8e1] mb-1">1. Геометрия 1:1 (без редизайна)</div>
            Переносим точные кривые Безье Masculine (v2), betaArch/shapedArch и 11×5 пучков ресниц Feminine (v3), 256-точечную LUT мантии Entity (v1). Автоматический regression-тест сверяет MAE ≤ 1.0/255 против оригинальных PNG.
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-[#080a0e] p-3.5">
            <div className="font-medium text-[#ece8e1] mb-1">2. Только точечные фиксы дефектов</div>
            Сохраняем внешний вид оригиналов, исправляя лишь подтверждённые баги: 1px стык радужки Masculine (из 1st-v4), тёмный ореол 1/a^0.92 (из 180-frames), шум Байера на пустом фоне и строгую изоляцию склеры от цвета кожи.
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-[#080a0e] p-3.5">
            <div className="font-medium text-[#ece8e1] mb-1">3. Оригинальный UI best-eye</div>
            Оставляем без изменений CSS-токены (#060709 / #ece8e1 / #d8b87c), правый инспектор 404px, рейку 62px, 7 вкладок, .eye-slider и 0 внешних URL. Даже этот интерфейс аудита построен на оригинальном index.css.
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * E & F. RUST ARCHITECTURE & 180 FPS BENCHMARKS
 * ========================================================================== */
export function RustBenchPanel() {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState('');
  const [browserRows, setBrowserRows] = useState<BrowserBenchRow[] | null>(null);

  const handleRun = async () => {
    if (running) return;
    setRunning(true);
    setBrowserRows(null);
    try {
      const rows = await runBrowserBenchmark(
        ['v4_4', 'v1_4', 'v2_4', 'v5_4', 'v180', 'v1_3'],
        setProgress,
      );
      setBrowserRows(rows);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="panel-in mx-auto max-w-6xl px-5 sm:px-8 py-6 pb-16 space-y-6">
      <SectionHeader
        eyebrow="Разделы E & F · Инженерия Rust и цель 180 FPS"
        title="Архитектура unified-rust/ и честные бенчмарки"
        subtitle={`Все 7 предсобранных .wasm-бинарников замерены на одной машине: ${REPO_META.env.cpu}, ${REPO_META.env.ram}, ${REPO_META.env.node}. Цель 180 FPS = бюджет 5.56 мс/кадр.`}
        right={
          <button
            onClick={handleRun}
            disabled={running}
            className="inline-flex items-center gap-2 rounded-xl bg-[#d8b87c] px-4 py-2 text-[12px] font-medium text-[#090a0d] hover:bg-[#e5ca92] disabled:opacity-60 transition"
          >
            <Gauge className="h-4 w-4" />
            {running ? progress || 'Замер…' : 'Замерить в этом браузере'}
          </button>
        }
      />

      {/* Live Browser Benchmark Results (if executed by user) */}
      {browserRows && (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/15 overflow-hidden">
          <div className="px-4 py-3 border-b border-emerald-400/20 flex items-center justify-between text-[12px]">
            <span className="font-medium text-emerald-200">
              Живые результаты на вашем устройстве (текущий браузер · среднее по 18 кадрам после прогрева)
            </span>
            <span className="font-mono-raw text-[10.5px] text-emerald-300/75">цель 180 FPS ≤ 5.56 мс</span>
          </div>
          <div className="overflow-x-auto ui-scroll">
            <table className="w-full text-left text-[11.5px] font-mono-raw">
              <thead>
                <tr className="border-b border-white/[0.07] bg-black/30 text-[10px] text-white/50">
                  <th className="py-2 px-3.5">Движок</th>
                  <th className="py-2 px-2.5 text-right">Init</th>
                  <th className="py-2 px-2.5 text-right">Masc ~320×200</th>
                  <th className="py-2 px-2.5 text-right">Fem ~320×200</th>
                  <th className="py-2 px-2.5 text-right">Ent ~320×200</th>
                  <th className="py-2 px-2.5 text-right">Masc ~200×120</th>
                  <th className="py-2 px-3.5 text-right">ASCII 140×45 (shade / total)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] tabular-nums">
                {browserRows.map((r) => {
                  const name = PROJECTS.find((p) => p.liveId === r.engineId)?.shortName ?? r.engineId;
                  const cell = (ms: number) => (
                    <span className={ms <= 5.56 ? 'text-emerald-300 font-semibold' : ms <= 16.6 ? 'text-[#f0d8a8]' : 'text-rose-200'}>
                      {ms.toFixed(1)} мс ({Math.round(1000 / Math.max(0.1, ms))})
                    </span>
                  );
                  return (
                    <tr key={r.engineId}>
                      <td className="py-2 px-3.5 font-sans font-medium text-[#ece8e1]">{name}</td>
                      <td className="py-2 px-2.5 text-right text-white/65">{r.initMs.toFixed(1)} мс</td>
                      <td className="py-2 px-2.5 text-right">{cell(r.masc320Ms)}</td>
                      <td className="py-2 px-2.5 text-right">{cell(r.fem320Ms)}</td>
                      <td className="py-2 px-2.5 text-right">{cell(r.ent320Ms)}</td>
                      <td className="py-2 px-2.5 text-right">{cell(r.masc200Ms)}</td>
                      <td className="py-2 px-3.5 text-right">
                        {r.ascii140Ms.toFixed(1)} / {r.asciiTotalMs.toFixed(1)} мс{' '}
                        <span className="text-[9.5px] text-white/45">({r.asciiPath})</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Verified Sandbox Node v20 Benchmark Table */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0f14] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#ece8e1]">
            <Cpu className="h-4 w-4 text-[#d8b87c]" />
            Стандартизированный замер (Node.js v20.20.2 · строго открытый глаз · Processing FPS)
          </div>
          <span className="text-[10.5px] text-white/45">Зелёным: ≤ 5.56 мс (≥ 180 FPS)</span>
        </div>
        <div className="overflow-x-auto ui-scroll">
          <table className="w-full text-left text-[11px] font-mono-raw border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] bg-[#080a0e] text-[9.5px] uppercase text-white/45">
                <th className="py-2.5 px-3 font-sans">Версия</th>
                <th className="py-2.5 px-2 text-right">WASM / Init</th>
                <th className="py-2.5 px-2 text-right">Masc 320×200</th>
                <th className="py-2.5 px-2 text-right">Fem 320×200</th>
                <th className="py-2.5 px-2 text-right">Ent 320×200</th>
                <th className="py-2.5 px-2 text-right">Masc 200×120</th>
                <th className="py-2.5 px-2 text-right">ASCII 140×45</th>
                <th className="py-2.5 px-3 text-right">Память</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] tabular-nums">
              {RUST_PROJECTS.map((p) => {
                const b = p.benches!;
                const renderVal = (m: typeof b.masc320) => (
                  <div>
                    <div className={m.meanMs <= 5.56 ? 'text-emerald-300 font-semibold' : 'text-[#ece8e1]/90'}>
                      {m.meanMs.toFixed(2)} мс <span className="text-white/45">({m.fps.toFixed(0)})</span>
                    </div>
                    <div className="text-[9px] text-white/38">
                      p95 {m.p95Ms.toFixed(1)} · {m.usPerKpx.toFixed(0)}µs/kpx
                    </div>
                  </div>
                );
                return (
                  <tr key={p.id} className="hover:bg-white/[0.015]">
                    <td className="py-2.5 px-3 font-sans">
                      <div className="font-medium text-[#ece8e1]">{p.shortName}</div>
                      <div className="text-[9.5px] text-white/40">{p.asciiPath}</div>
                    </td>
                    <td className="py-2.5 px-2 text-right text-white/70">
                      <div>{fmtKB(p.wasmRawBytes)}</div>
                      <div className="text-[9.5px] text-white/40">{p.initMs?.toFixed(1)} мс</div>
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      {renderVal(b.masc320)}
                      {b.masc320.w !== 320 && <div className="text-[8.5px] text-amber-300">clamp 260px!</div>}
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      {renderVal(b.fem320)}
                      {b.fem320.note && <div className="text-[8.5px] text-amber-300/80">v2 шейдер</div>}
                    </td>
                    <td className="py-2.5 px-2 text-right">{renderVal(b.ent320)}</td>
                    <td className="py-2.5 px-2 text-right">{renderVal(b.masc200)}</td>
                    <td className="py-2.5 px-2 text-right">
                      {renderVal(b.ascii140)}
                      {b.asciiComposite && (
                        <div className="text-[8.5px] text-emerald-300">+1.21мс atlas = 3.14мс</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right text-white/65">{p.wasmMemMB?.toFixed(2)} MB</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-2.5 border-t border-white/[0.06] bg-[#080a0e] text-[10.5px] text-white/48">
          Чистый шаг симуляции <code className="text-white/75">step()</code> (без рендера): 1st-v4 <b>1.16 µs</b>, 4th-v4 <b>1.27 µs</b>, 180-frames <b>1.32 µs</b>, 1st-v3 <b>1.35 µs</b> (~750 000+ Hz — симуляция никогда не является узким местом).
        </div>
      </div>

      {/* 3-Tier 180 FPS Plan */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[
          {
            tier: 'Уровень 1 · Уже готово',
            target: '180–318 FPS в ASCII и ≤200×120',
            color: 'border-emerald-400/30 text-emerald-300',
            items: [
              'Убрать кап elapsed < 14.0/14.5 мс → dt ≥ 3.8 мс (до 260 Гц rAF)',
              'Убрать Math.min(60, fps) в телеметрии; разделять Processing FPS / Sim Hz / Display rAF',
              'Перенести Rust GlyphAtlas → RGBA композитинг (3.14 мс вместо 15–25 мс fillText)',
              'Чистое обнуление выделений памяти в цикле кадра (zero-copy линейная память)',
            ],
          },
          {
            tier: 'Уровень 2 · Оптимизация CPU WASM',
            target: '~2–3× ускорение (без GPU)',
            color: 'border-[#d8b87c]/35 text-[#f0d8a8]',
            items: [
              'Снять 68–89 вызовов .powf() и 18–28 .exp() на пиксель через fast_pow/LUT (проверив MAE ≤ 0.5)',
              'Сборка wasm32 с target-feature=+simd128 (f32x4 по 4 горизонтальным пикселям)',
              'Ранний bounding-box отсев пустого фона вокруг века/мантии до вызова fbm2/atan2',
              'Адаптивное autoQuality, целящееся в 5.0 мс (только при падении ниже цели)',
            ],
          },
          {
            tier: 'Уровень 3 · WebGL2 GLSL бэкенд',
            target: '180–1000+ FPS в Pixel HD (1080p!)',
            color: 'border-sky-400/30 text-sky-300',
            items: [
              'Rust/WASM считает всю физику, кривые Безье, позу, эмоции и LUT за ~1.3 µs/кадр',
              'WebGL2 фрагментный шейдер (masculine/feminine/entity.frag) 1:1 портирует формулы Rust',
              'На любом современном GPU 320×200–1280×720 занимает ~0.3–1.2 мс (800+ FPS)',
              'CPU Rust/WASM остаётся точным fallback (если WebGL2 отключён) и эталоном для тестов MAE',
            ],
          },
        ].map((t) => (
          <div key={t.tier} className={`rounded-2xl border bg-[#0c0f14] p-4 space-y-2.5 ${t.color.split(' ')[0]}`}>
            <div className={`text-[10.5px] uppercase tracking-wider font-medium ${t.color.split(' ')[1]}`}>
              {t.tier}
            </div>
            <div className="text-[14px] font-semibold text-[#ece8e1]">{t.target}</div>
            <ul className="space-y-1.5 text-[11.5px] text-white/68 list-disc pl-4 leading-relaxed">
              {t.items.map((it) => <li key={it}>{it}</li>)}
            </ul>
          </div>
        ))}
      </div>

      {/* Rust Workspace Blueprint */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c0f14] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
          <div className="text-[12.5px] font-medium text-[#ece8e1]">
            Предлагаемая структура Cargo Workspace: <code className="text-[#d8b87c]">unified-rust/</code>
          </div>
          <span className="text-[10.5px] text-white/45">0 внешних крейтов в core/wasm · ~230 KB raw WASM</span>
        </div>
        <pre className="ui-scroll overflow-x-auto p-4 font-mono-raw text-[11px] leading-relaxed text-[#ece8e1]/80 bg-[#07090d]">
          {RUST_WORKSPACE_TREE}
        </pre>
      </div>
    </div>
  );
}

/* ============================================================================
 * G. RISKS, CONFLICTS & STAGE-2 GITHUB PLAN
 * ========================================================================== */
export function RisksPanel() {
  return (
    <div className="panel-in mx-auto max-w-5xl px-5 sm:px-8 py-6 pb-16 space-y-6">
      <SectionHeader
        eyebrow="Раздел G · Риски и безопасная интеграция"
        title="Несовместимости, ограничения среды и план Этапа 2"
        subtitle="Все ограничения указаны честно без допущений. Оригинальные 7 папок и корень остаются полностью нетронутыми."
      />

      <div className="space-y-3">
        {RISKS_AND_CONFLICTS.map((r) => (
          <div
            key={r.title}
            className={`rounded-2xl border p-4 space-y-1.5 ${
              r.level === 'critical'
                ? 'border-rose-500/35 bg-rose-950/15'
                : r.level === 'high'
                ? 'border-amber-400/30 bg-amber-950/10'
                : 'border-white/[0.08] bg-[#0c0f14]'
            }`}
          >
            <div className="flex items-center gap-2">
              <ShieldAlert
                className={`h-4 w-4 shrink-0 ${
                  r.level === 'critical'
                    ? 'text-rose-400'
                    : r.level === 'high'
                    ? 'text-amber-300'
                    : 'text-[#d8b87c]'
                }`}
              />
              <h3 className="text-[13.5px] font-semibold text-[#ece8e1]">{r.title}</h3>
            </div>
            <p className="text-[12px] text-white/70 leading-relaxed whitespace-pre-line pl-6">
              {r.text}
            </p>
          </div>
        ))}
      </div>

      {/* Stage 2 GitHub workflow */}
      <div className="rounded-2xl border border-[#d8b87c]/30 bg-[#0c0f14] p-5 space-y-3">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[#f0d8a8]">
          <GitBranch className="h-4 w-4 text-[#d8b87c]" />
          План Этапа 2 (после согласования матрицы выбора компонентов)
        </div>
        <ol className="space-y-2 text-[12px] text-white/75 list-decimal pl-5 leading-relaxed">
          <li>Создать изолированную ветку <code className="text-[#d8b87c]">feat/unified-rust</code> от актуального <code className="text-white/90">main ({REPO_META.headCommit})</code>. Ни одну из существующих 7 папок и корневой <code className="text-white/90">src/</code> не удалять и не перезаписывать.</li>
          <li>Собрать <code className="text-[#d8b87c]">unified-rust/</code> (0-dep <code className="text-white/90">eye-core</code> + <code className="text-white/90">eye-wasm</code> C-ABI + <code className="text-white/90">eye-cli</code>), перенести выбранные компоненты с 29 радужками, 15 скинами, 12 (+3) эмоциями, 7 формами зрачка, Rust GlyphAtlas и всеми 6 багфиксами.</li>
          <li>Прогнать <code className="text-white/90">cargo fmt --check</code>, <code className="text-white/90">cargo clippy -D warnings</code>, <code className="text-white/90">cargo test --workspace</code> (15+ тестов + регрессия MAE ≤ 1.0/255 против оригинальных PNG) и собрать <code className="text-white/90">dist/index.html</code> (цель ~700 KB raw, 0 внешних URL).</li>
          <li>Добавить GPU WebGL2 GLSL-ускорение (с toggle CPU/WebGL2 и проверкой MAE ≤ 1.5/255) + WASM <code className="text-white/90">simd128</code> для честных 180 FPS (≤ 5.56 мс) и снять скриншоты сравнения «оригинал vs unified-rust».</li>
          <li>Закоммитить в <code className="text-[#d8b87c]">feat/unified-rust</code> и открыть Pull Request в <code className="text-white/90">main</code> (без автомерджа) — при наличии окружения с правами push в GitHub.</li>
        </ol>
      </div>
    </div>
  );
}
