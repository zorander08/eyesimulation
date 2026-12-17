'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import {
  computeWeightedScore,
  type AuditVersion,
  type AuditWeights,
  type ComponentMatrixRow,
} from '@/lib/auditTypes';

interface AuditViewProps {
  versions: AuditVersion[];
  matrix: ComponentMatrixRow[];
  weights: AuditWeights;
  onWeightsChange: (w: AuditWeights) => void;
  onMatrixRowChange: (row: ComponentMatrixRow) => void;
  onNotify: (msg: string) => void;
}

const DEFAULT_WEIGHTS: Omit<AuditWeights, 'id' | 'blueprintNote'> = {
  visual: 30,
  performance: 20,
  anatomy: 15,
  animation: 15,
  features: 10,
  ux: 5,
  architecture: 5,
};

const WEIGHT_META: Array<{ key: keyof typeof DEFAULT_WEIGHTS; label: string }> = [
  { key: 'visual', label: 'Визуальное качество' },
  { key: 'performance', label: 'Производительность' },
  { key: 'anatomy', label: 'Анатомия и рендер' },
  { key: 'animation', label: 'Анимация и поведение' },
  { key: 'features', label: 'Функциональность' },
  { key: 'ux', label: 'UI/UX и удобство' },
  { key: 'architecture', label: 'Архитектура' },
];

export function AuditView({
  versions,
  matrix,
  weights,
  onWeightsChange,
  onMatrixRowChange,
  onNotify,
}: AuditViewProps) {
  const [draftWeights, setDraftWeights] = useState<AuditWeights>(weights);
  const [savingWeights, setSavingWeights] = useState(false);
  const [tierFilter, setTierFilter] = useState<'all' | 'head' | 'legacy' | 'unified'>('all');
  const [expandedId, setExpandedId] = useState<string | null>('1st-best-eye-v4-2nd-try');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [sourceDraft, setSourceDraft] = useState('');
  const [savingRowId, setSavingRowId] = useState<string | null>(null);

  const weightSum =
    draftWeights.visual +
    draftWeights.performance +
    draftWeights.anatomy +
    draftWeights.animation +
    draftWeights.features +
    draftWeights.ux +
    draftWeights.architecture;

  const ranked = useMemo(() => {
    return versions
      .filter((v) => (tierFilter === 'all' ? true : v.tier === tierFilter))
      .map((v) => ({ ...v, total: computeWeightedScore(v, draftWeights) }))
      .sort((a, b) => b.total - a.total);
  }, [versions, draftWeights, tierFilter]);

  const headCount = versions.filter((v) => v.tier === 'head').length;
  const approvedCount = matrix.filter((m) => m.status === 'approved').length;

  const saveWeights = async (target: AuditWeights) => {
    setSavingWeights(true);
    try {
      const res = await fetch('/api/audit/weights', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(target),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      onWeightsChange(data.weights);
      setDraftWeights(data.weights);
      onNotify('Веса критериев сохранены в PostgreSQL');
    } catch {
      onNotify('Ошибка сохранения весов');
    } finally {
      setSavingWeights(false);
    }
  };

  const patchMatrix = async (
    id: string,
    patch: Partial<Pick<ComponentMatrixRow, 'bestSource' | 'status' | 'userNote'>>,
  ) => {
    setSavingRowId(id);
    try {
      const res = await fetch(`/api/audit/matrix/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      onMatrixRowChange(data.row);
      onNotify('Матрица компонентов обновлена');
      setEditingNoteId(null);
    } catch {
      onNotify('Не удалось сохранить строку матрицы');
    } finally {
      setSavingRowId(null);
    }
  };

  return (
    <div className="ui-scroll h-full w-full overflow-y-auto px-4 pb-16 pt-20 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div>
            <p className="font-mono-raw text-[10.5px] uppercase tracking-[0.22em] text-[#d8b87c]">
              REPOSITORY AUDIT · HEAD e33ceef · BASELINE cfa1788
            </p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#f4efe6]">
              Глубокий аудит <span className="text-[#d8b87c]">zorander08/eyesimulation</span>
            </h1>
            <p className="mt-1 max-w-2xl text-[13px] text-white/55">
              Независимая ревизия через Git (ветки, теги, история, вложенные манифесты), реальная
              компиляция всех 7 Rust-воркспейсов (66/66 тестов), визуальный осмотр PNG и единый
              нативный бенчмарк.
            </p>
          </div>
          <a
            href="/api/export/blueprint"
            className="flex items-center gap-2 rounded-lg border border-[#d8b87c]/35 bg-[#d8b87c]/12 px-3.5 py-2 text-[12px] font-medium text-[#f2dfb7] transition hover:bg-[#d8b87c]/20"
          >
            <Download className="h-3.5 w-3.5" />
            Экспорт JSON-чертежа
          </a>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/[0.08] bg-[#0b0d12]/90 p-3.5">
            <div className="font-mono-raw text-[10px] uppercase tracking-wider text-white/45">
              Найдено на HEAD
            </div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-[#f4efe6]">
              {headCount} <span className="text-xs font-normal text-[#d8b87c]">(+1 вне README)</span>
            </div>
            <div className="mt-0.5 text-[11px] text-white/45">7 Rust/WASM + 1 корневой TS/Python</div>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#0b0d12]/90 p-3.5">
            <div className="font-mono-raw text-[10px] uppercase tracking-wider text-white/45">
              Legacy-копии (diff)
            </div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-[#f4efe6]">
              3 × 3 <span className="text-xs font-normal text-white/50">идентичны</span>
            </div>
            <div className="mt-0.5 text-[11px] text-white/45">best / second / 3d из cfa1788</div>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#0b0d12]/90 p-3.5">
            <div className="font-mono-raw text-[10px] uppercase tracking-wider text-white/45">
              Rust-тесты исходников
            </div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-emerald-300">
              66 / 66
            </div>
            <div className="mt-0.5 text-[11px] text-white/45">Плюс 11/11 в unified-rust v4.1</div>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#0b0d12]/90 p-3.5">
            <div className="font-mono-raw text-[10px] uppercase tracking-wider text-white/45">
              Согласовано в матрице
            </div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-[#d8b87c]">
              {approvedCount} / {matrix.length}
            </div>
            <div className="mt-0.5 text-[11px] text-white/45">Сохраняется в PostgreSQL</div>
          </div>
        </div>

        {/* Critical Discrepancies Alert */}
        <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div className="space-y-1.5 text-[12.5px] leading-relaxed text-white/80">
              <div className="font-semibold text-amber-200">
                4 критических открытия, которых нет в README.md:
              </div>
              <ul className="list-disc space-y-1 pl-4 text-white/70">
                <li>
                  <strong className="text-white/90">8 проектов, а не 7:</strong> в корне репозитория
                  лежит самостоятельное TS/React/Python-приложение (7 693 строки, включая{' '}
                  <code className="font-mono-raw text-[11px] text-[#e8cf9a]">src/assets/eye.py</code>
                  ), не упомянутое в таблице README.md. Ветки: только <code className="font-mono-raw text-[11px]">main</code>, тегов и субмодулей нет.
                </li>
                <li>
                  <strong className="text-white/90">Сломанная веб-сборка 3d-best-eye-v4-2nd-try:</strong>{' '}
                  в <code className="font-mono-raw text-[11px]">.gitignore</code> указано{' '}
                  <code className="font-mono-raw text-[11px]">pkg/</code>, поэтому{' '}
                  <code className="font-mono-raw text-[11px]">src/wasm/pkg/eye_wasm.js</code> не
                  закоммичен в Git — проект не собирается через <code className="font-mono-raw text-[11px]">npm run build</code> без{' '}
                  <code className="font-mono-raw text-[11px]">wasm-pack</code>.
                </li>
                <li>
                  <strong className="text-white/90">Секрет «180 FPS» в 180-frames-best-eye:</strong>{' '}
                  при открытом веке (<code className="font-mono-raw text-[11px]">lid=1.00</code>) её
                  пиксельный шейдер <em>не быстрее</em> 1st-v4 (Entity 258 vs 230 ns/px)! Плавность
                  180 Гц достигалась тем, что <strong>только она</strong> убрала искусственный лимит{' '}
                  <code className="font-mono-raw text-[11px]">if (elapsed &lt; 14.5) return</code>{' '}
                  (присутствует в 1st/2nd/4th/5th-v4!) и заменила тысячи{' '}
                  <code className="font-mono-raw text-[11px]">ctx.fillText()</code> на Rust{' '}
                  <code className="font-mono-raw text-[11px]">GlyphAtlas + composite_ascii()</code>.
                </li>
                <li>
                  <strong className="text-white/90">Тройное дублирование legacy/:</strong>{' '}
                  <code className="font-mono-raw text-[11px]">diff -rq</code> подтвердил, что папки{' '}
                  <code className="font-mono-raw text-[11px]">legacy/&#123;best,second-best,3d-best&#125;-eye</code>{' '}
                  внутри 3d-v4, 4th-v4 и 5th-v4 — побайтово идентичные копии коммита{' '}
                  <code className="font-mono-raw text-[11px]">cfa1788</code> (отличаются только MD-файлами).
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Adjustable Weights Panel */}
        <section className="rounded-xl border border-white/[0.08] bg-[#0b0d12]/90 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[14px] font-semibold text-[#f4efe6]">
                Веса критериев оценки (сумма: <span className="font-mono-raw text-[#d8b87c]">{weightSum}%</span>)
              </h2>
              <p className="text-[11.5px] text-white/45">
                По умолчанию 30 / 20 / 15 / 15 / 10 / 5 / 5. Изменения мгновенно пересчитывают рейтинг ниже и сохраняются в PostgreSQL.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const reset = { ...draftWeights, ...DEFAULT_WEIGHTS };
                  setDraftWeights(reset);
                  saveWeights(reset);
                }}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11.5px] text-white/65 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Сброс
              </button>
              <button
                type="button"
                disabled={savingWeights || weightSum <= 0}
                onClick={() => saveWeights(draftWeights)}
                className="flex items-center gap-1.5 rounded-lg bg-[#d8b87c] px-3 py-1.5 text-[11.5px] font-medium text-[#141009] transition hover:bg-[#e5c994] disabled:opacity-50"
              >
                <Save className="h-3 w-3" />
                {savingWeights ? 'Сохранение…' : 'Сохранить веса'}
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 lg:grid-cols-7">
            {WEIGHT_META.map(({ key, label }) => {
              const val = draftWeights[key];
              return (
                <div key={key} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="truncate text-white/65" title={label}>
                      {label}
                    </span>
                    <span className="font-mono-raw tabular-nums text-[#e6c992]">{val}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    step={5}
                    value={val}
                    style={{ '--pct': `${(val / 60) * 100}%` } as React.CSSProperties}
                    onChange={(e) =>
                      setDraftWeights((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                    }
                    className="eye-slider"
                  />
                </div>
              );
            })}
          </div>
        </section>

        {/* Ranked Inventory */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[16px] font-semibold text-[#f4efe6]">
              A &amp; B. Инвентаризация и рейтинг всех версий ({ranked.length})
            </h2>
            <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#0b0d12] p-0.5 text-[11px]">
              {(
                [
                  ['all', 'Все (12)'],
                  ['unified', 'Unified (1)'],
                  ['head', 'HEAD (8)'],
                  ['legacy', 'Legacy (3)'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTierFilter(k)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 transition ${
                    tierFilter === k
                      ? 'bg-[#d8b87c] font-medium text-[#141009]'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {ranked.map((v, idx) => {
              const isOpen = expandedId === v.id;
              const isUnified = v.tier === 'unified';
              return (
                <div
                  key={v.id}
                  className={`rounded-xl border transition ${
                    isUnified
                      ? 'border-[#d8b87c]/45 bg-[#d8b87c]/[0.05]'
                      : 'border-white/[0.08] bg-[#0b0d12]/88 hover:border-white/15'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : v.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono-raw text-[12px] font-semibold ${
                          idx === 0
                            ? 'bg-[#d8b87c] text-[#141009]'
                            : idx === 1
                              ? 'bg-white/15 text-[#f4efe6]'
                              : 'bg-white/[0.06] text-white/55'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[13.5px] text-[#f4efe6]">
                            {v.title}
                          </span>
                          <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono-raw text-[10px] text-white/60">
                            {v.directory}
                          </code>
                          {!v.mentionedInReadme && v.tier === 'head' && (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-raw text-[9.5px] text-amber-200">
                              НЕТ В README
                            </span>
                          )}
                          {v.buildStatus === 'broken_web' && (
                            <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono-raw text-[9.5px] text-rose-200">
                              НЕТ pkg/ (СЛОМАН WEB)
                            </span>
                          )}
                          {isUnified && (
                            <span className="rounded bg-[#d8b87c]/20 px-1.5 py-0.5 font-mono-raw text-[9.5px] text-[#f0d6a3]">
                              АКТИВНЫЙ ДВИЖОК
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono-raw text-[10.5px] text-white/45">
                          <span>{v.wasmKb ? `WASM ${v.wasmKb.toFixed(1)} KB` : 'без WASM'}</span>
                          <span>·</span>
                          <span>Rust {v.rustLoc.toLocaleString('ru-RU')} LOC</span>
                          <span>·</span>
                          <span>
                            Тесты {v.testsPassed}/{v.testsTotal}
                          </span>
                          <span>·</span>
                          <span>
                            unsafe core={v.unsafeCore}
                          </span>
                          <span>·</span>
                          <span className="truncate">{v.fpsCap}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <div className="text-right">
                        <div className="font-mono-raw text-lg font-semibold tabular-nums text-[#d8b87c]">
                          {v.total.toFixed(2)}
                        </div>
                        <div className="text-[9.5px] uppercase tracking-wider text-white/40">
                          из 10
                        </div>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 text-white/45" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-white/45" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-white/[0.06] px-4 py-4 text-[12.5px]">
                      <p className="leading-relaxed text-white/75">{v.summary}</p>
                      <div className="mt-3 grid grid-cols-2 gap-2 font-mono-raw text-[10.5px] sm:grid-cols-4 lg:grid-cols-7">
                        {[
                          ['Визуал', v.scoreVisual],
                          ['Скорость', v.scorePerformance],
                          ['Анатомия', v.scoreAnatomy],
                          ['Анимация', v.scoreAnimation],
                          ['Фичи', v.scoreFeatures],
                          ['UI/UX', v.scoreUx],
                          ['Архит.', v.scoreArchitecture],
                        ].map(([lbl, sc]) => (
                          <div key={String(lbl)} className="rounded-lg bg-white/[0.04] px-2.5 py-1.5">
                            <div className="text-white/45">{lbl}</div>
                            <div className="mt-0.5 text-[13px] font-semibold text-[#f4efe6]">
                              {Number(sc).toFixed(1)}
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2 font-mono-raw text-[10px] text-white/60">
                        <span className="rounded border border-white/10 px-2 py-0.5">Стек: {v.stack}</span>
                        <span className="rounded border border-white/10 px-2 py-0.5">
                          ASCII: {v.asciiBackend}
                        </span>
                        <span className="rounded border border-white/10 px-2 py-0.5">
                          {v.emotionsCount} эмоций · {v.irisesCount} радужек · {v.skinsCount} кож · {v.presetsCount} пресетов
                        </span>
                        <span className="rounded border border-white/10 px-2 py-0.5">
                          Сердце: {v.hasHeartPupil ? 'да' : 'нет'} · e.code: {v.hasRussianHotkeys ? 'да' : 'нет'} · exit_tau fix: {v.hasExitTauFix ? 'да' : 'нет'}
                        </span>
                      </div>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-lg border border-emerald-400/15 bg-emerald-500/[0.04] p-3">
                          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                            Сильные стороны
                          </div>
                          <ul className="list-disc space-y-1 pl-4 text-[12px] text-white/75">
                            {v.strengths.map((s) => (
                              <li key={s}>{s}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="rounded-lg border border-rose-400/15 bg-rose-500/[0.04] p-3">
                          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-rose-300">
                            Слабые стороны / баги
                          </div>
                          <ul className="list-disc space-y-1 pl-4 text-[12px] text-white/75">
                            {v.weaknesses.map((w) => (
                              <li key={w}>{w}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Component Selection Matrix */}
        <section className="space-y-3">
          <div>
            <h2 className="text-[16px] font-semibold text-[#f4efe6]">
              C. Матрица отбора компонентов (15 подсистем)
            </h2>
            <p className="text-[12px] text-white/50">
              Каждая строка редактируется: вы можете сменить источник, перевести статус в «На обсуждение» или оставить комментарий — изменения сохраняются в PostgreSQL.
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#0b0d12]/90">
            <table className="w-full min-w-[920px] border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-white/[0.08] font-mono-raw text-[10px] uppercase tracking-wider text-white/45">
                  <th className="px-4 py-3">Компонент</th>
                  <th className="px-4 py-3">Лучший источник</th>
                  <th className="px-4 py-3">Почему выбран / что переиспользовано</th>
                  <th className="px-4 py-3">Доказательство</th>
                  <th className="px-4 py-3">Статус</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {matrix.map((row) => {
                  const isEditing = editingNoteId === row.id;
                  return (
                    <tr key={row.id} className="align-top transition hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#f4efe6]">{row.componentName}</div>
                        <div className="font-mono-raw text-[10px] text-white/40">{row.componentEn}</div>
                      </td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <input
                            type="text"
                            value={sourceDraft}
                            onChange={(e) => setSourceDraft(e.target.value)}
                            className="w-full rounded border border-[#d8b87c]/40 bg-black/50 px-2 py-1 text-[11.5px] text-white outline-none"
                          />
                        ) : (
                          <div className="font-mono-raw text-[11px] font-medium text-[#e6c992]">
                            {row.bestSource}
                          </div>
                        )}
                        <div className="mt-0.5 text-[10.5px] text-white/45">
                          Доп.: {row.secondarySources}
                        </div>
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <p className="text-white/78">{row.rationale}</p>
                        <code className="mt-1 inline-block rounded bg-white/[0.05] px-1.5 py-0.5 font-mono-raw text-[10px] text-white/55">
                          {row.reusedArtifacts}
                        </code>
                        {row.userNote && !isEditing && (
                          <div className="mt-1.5 rounded border border-[#d8b87c]/25 bg-[#d8b87c]/[0.06] px-2 py-1 text-[11px] text-[#f2dfb7]">
                            Заметка: {row.userNote}
                          </div>
                        )}
                        {isEditing && (
                          <div className="mt-2 space-y-1.5">
                            <textarea
                              rows={2}
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              placeholder="Комментарий к замене или обсуждению…"
                              className="w-full rounded border border-white/15 bg-black/50 px-2 py-1 text-[11.5px] text-white outline-none"
                            />
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                disabled={savingRowId === row.id}
                                onClick={() =>
                                  patchMatrix(row.id, {
                                    bestSource: sourceDraft.trim() || row.bestSource,
                                    userNote: noteDraft,
                                  })
                                }
                                className="rounded bg-[#d8b87c] px-2 py-1 text-[10.5px] font-medium text-[#141009]"
                              >
                                Сохранить
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingNoteId(null)}
                                className="rounded border border-white/15 px-2 py-1 text-[10.5px] text-white/60"
                              >
                                Отмена
                              </button>
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="max-w-[210px] px-4 py-3 text-[11px] text-white/55">
                        {row.evidence}
                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoteId(row.id);
                              setNoteDraft(row.userNote);
                              setSourceDraft(row.bestSource);
                            }}
                            className="mt-1.5 block text-[10.5px] text-[#d8b87c]/80 hover:text-[#f0d6a3] hover:underline"
                          >
                            Редактировать / заметка
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Статус ${row.componentName}`}
                          value={row.status}
                          disabled={savingRowId === row.id}
                          onChange={(e) => patchMatrix(row.id, { status: e.target.value })}
                          className={`rounded-lg border px-2 py-1 font-mono-raw text-[10.5px] outline-none ${
                            row.status === 'approved'
                              ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                              : row.status === 'needs_review'
                                ? 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                                : 'border-white/15 bg-white/[0.05] text-white/75'
                          }`}
                        >
                          <option value="approved" className="bg-[#0c0e12]">
                            Утверждено
                          </option>
                          <option value="proposed" className="bg-[#0c0e12]">
                            Предложено
                          </option>
                          <option value="needs_review" className="bg-[#0c0e12]">
                            Обсудить
                          </option>
                        </select>
                        <div className="mt-1 flex items-center gap-1 text-[10px] text-white/35">
                          {row.status === 'approved' ? (
                            <CheckCircle2 className="h-3 w-3 text-emerald-400/70" />
                          ) : row.status === 'needs_review' ? (
                            <Clock className="h-3 w-3 text-amber-400/70" />
                          ) : (
                            <ShieldCheck className="h-3 w-3 text-white/40" />
                          )}
                          <span>{row.status === 'approved' ? 'в сборке v4.1' : 'на проверке'}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
