import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Eye,
  FileSearch,
  Gauge,
  Layers,
  Play,
  RotateCcw,
  Trophy,
  X,
} from 'lucide-react';
import {
  BENCHMARKS,
  COMPONENT_MATRIX,
  CRITERIA,
  FIDELITY_ROWS,
  INVENTORY,
  REPO_META,
  RISKS_AND_QUESTIONS,
  SCORED_PROJECTS,
  type CriterionKey,
} from '../data/auditData';
import { DEFAULT_HEART_CONFIG, type AnatomyId, type EmotionId, type EyeController, type LiveBenchRow } from '../eye';
import { EyeThumbnail } from './EyeThumbnail';

type AuditTab = 'inventory' | 'ranking' | 'matrix' | 'visual' | 'bench' | 'arch';

const TABS: { id: AuditTab; label: string; icon: typeof FileSearch }[] = [
  { id: 'inventory', label: 'A. Инвентарь (12)', icon: FileSearch },
  { id: 'ranking', label: 'B. Рейтинг', icon: Trophy },
  { id: 'matrix', label: 'C. Матрица (16)', icon: Layers },
  { id: 'visual', label: 'D. Визуал', icon: Eye },
  { id: 'bench', label: 'F. 180 FPS', icon: Gauge },
  { id: 'arch', label: 'E/G. Rust и риски', icon: Cpu },
];

const SHOWCASES: {
  id: string;
  title: string;
  sub: string;
  anatomy: AnatomyId;
  emotion: EmotionId;
  iris: string;
  skin?: string;
  organism?: string;
  apply: (c: EyeController) => void;
}[] = [
  {
    id: 'fem-n',
    title: 'Feminine · Neutral',
    sub: '3d-best-eye → 1st-v4 (PSNR 78.6 dB)',
    anatomy: 'feminine',
    emotion: 'neutral',
    iris: 'cerulean-aria',
    skin: 'ivory-rose',
    apply: (c) => {
      c.setAnatomy('feminine', { applyLook: true });
      c.setConfig({ emotion: 'neutral', intensity: 0.9, renderMode: 'pixel', iris: 'cerulean-aria', skin: 'ivory-rose' });
    },
  },
  {
    id: 'fem-rage-cat',
    title: 'Feminine · Rage (линза)',
    sub: 'Щель 180-frames на модели v3',
    anatomy: 'feminine',
    emotion: 'rage',
    iris: 'cerulean-aria',
    skin: 'ivory-rose',
    apply: (c) => {
      c.setAnatomy('feminine', { applyLook: true });
      c.setConfig({ emotion: 'rage', intensity: 1.0, felineLenticular: true, renderMode: 'pixel', iris: 'cerulean-aria', skin: 'ivory-rose' });
    },
  },
  {
    id: 'fem-heart-lum',
    title: 'Feminine · Heart (1st-v4)',
    sub: 'Светящийся SDF, darkRim = 0%',
    anatomy: 'feminine',
    emotion: 'strongly-in-love',
    iris: 'cerulean-aria',
    skin: 'ivory-rose',
    apply: (c) => {
      c.setAnatomy('feminine', { applyLook: true });
      c.setConfig({ emotion: 'strongly-in-love', intensity: 1.0, renderMode: 'pixel', heart: { ...DEFAULT_HEART_CONFIG, darkRim: 0 } });
    },
  },
  {
    id: 'fem-heart-vel',
    title: 'Feminine · Heart (4th-v4)',
    sub: 'Бархатный контур, darkRim = 95%',
    anatomy: 'feminine',
    emotion: 'strongly-in-love',
    iris: 'sakura-amber',
    skin: 'ivory-rose',
    apply: (c) => {
      c.setAnatomy('feminine', { applyLook: true });
      c.setConfig({ emotion: 'strongly-in-love', intensity: 1.0, renderMode: 'pixel', iris: 'cerulean-aria', heart: { ...DEFAULT_HEART_CONFIG, darkRim: 0.95 } });
    },
  },
  {
    id: 'masc-n',
    title: 'Masculine · Neutral',
    sub: 'second-best-eye (PSNR 85.2 dB)',
    anatomy: 'masculine',
    emotion: 'neutral',
    iris: 'steel',
    skin: 'porcelain',
    apply: (c) => {
      c.setAnatomy('masculine', { applyLook: true });
      c.setConfig({ emotion: 'neutral', intensity: 0.9, renderMode: 'pixel', iris: 'steel', skin: 'porcelain' });
    },
  },
  {
    id: 'masc-rage',
    title: 'Masculine · Rage (линза)',
    sub: 'Hunter Eye + щель 180-frames',
    anatomy: 'masculine',
    emotion: 'rage',
    iris: 'steel',
    skin: 'porcelain',
    apply: (c) => {
      c.setAnatomy('masculine', { applyLook: true });
      c.setConfig({ emotion: 'rage', intensity: 1.0, felineLenticular: true, renderMode: 'pixel', iris: 'steel', skin: 'porcelain' });
    },
  },
  {
    id: 'ent-n',
    title: 'Entity · Classic ASCII',
    sub: 'best-eye + WebGL2/Rust Atlas',
    anatomy: 'entity',
    emotion: 'neutral',
    iris: 'ochre',
    organism: 'abyssal',
    apply: (c) => {
      c.setAnatomy('entity', { applyLook: true });
      c.setConfig({ emotion: 'neutral', intensity: 0.9, renderMode: 'ascii', iris: 'ochre', organism: 'abyssal' });
    },
  },
  {
    id: 'ent-rage',
    title: 'Entity · Rage (Pixel)',
    sub: 'Пре-штамп 34 папилл, 0 потерь',
    anatomy: 'entity',
    emotion: 'rage',
    iris: 'ochre',
    organism: 'abyssal',
    apply: (c) => {
      c.setAnatomy('entity', { applyLook: true });
      c.setConfig({ emotion: 'rage', intensity: 1.0, renderMode: 'pixel', iris: 'ochre', organism: 'abyssal' });
    },
  },
];

function fmtMs(v: number | null) {
  if (v === null) return '—';
  return `${v.toFixed(2)}`;
}

export function AuditModal({
  controller,
  onClose,
  onNotify,
}: {
  controller: EyeController;
  onClose: () => void;
  onNotify: (msg: string) => void;
}) {
  const [tab, setTab] = useState<AuditTab>('inventory');
  const [weights, setWeights] = useState<Record<CriterionKey, number>>(() =>
    Object.fromEntries(CRITERIA.map((c) => [c.key, c.defaultWeight])) as Record<CriterionKey, number>,
  );
  const [benchMetric, setBenchMetric] = useState<'asciiFem' | 'pix2Fem' | 'pix2Ent' | 'pix3Masc' | 'pix3Fem'>('pix2Fem');
  const [liveRows, setLiveRows] = useState<LiveBenchRow[] | null>(null);
  const [running, setRunning] = useState(false);

  const ranked = useMemo(() => {
    const sumW = Object.values(weights).reduce((a, b) => a + b, 0) || 1;
    return SCORED_PROJECTS.map((p) => {
      const total =
        CRITERIA.reduce((acc, c) => acc + p.scores[c.key] * weights[c.key], 0) / sumW;
      return { ...p, total };
    }).sort((a, b) => b.total - a.total);
  }, [weights]);

  const runLive = () => {
    setRunning(true);
    setTimeout(() => {
      try {
        const rows = controller.runLiveBenchmark(28);
        setLiveRows(rows);
        onNotify('Живой бенчмарк WASM завершён');
      } finally {
        setRunning(false);
      }
    }, 30);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-2.5 backdrop-blur-md sm:p-5"
      onClick={onClose}
    >
      <div
        className="modal-in flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0a0c10]/96 text-[#ece8e1] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono-raw text-[10px] uppercase tracking-[0.2em] text-[#d8b87c]">
                DEEP AUDIT &amp; BLUEPRINT
              </span>
              <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono-raw text-[9.5px] text-white/55">
                HEAD {REPO_META.headShort}
              </span>
            </div>
            <h2 className="truncate text-[15px] font-semibold text-[#f3efe8]">
              Аудит zorander08/eyesimulation и план сборки unified-rust/
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть аудит"
            className="rounded-lg p-1.5 text-white/45 transition hover:bg-white/[0.07] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Tab strip */}
        <nav className="flex gap-1 overflow-x-auto border-b border-white/[0.07] bg-[#07080c] px-4 py-2 sm:px-6">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-medium transition ${
                  active
                    ? 'bg-[#d8b87c] text-[#141009]'
                    : 'text-white/55 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </nav>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {tab === 'inventory' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  ['Реализаций всего', '12', '7 Rust + 1 root + eye.py + 3 TS'],
                  ['Git-состояние', `${REPO_META.commits} коммитов`, '1 ветка main · 0 тегов · 0 субмодулей'],
                  ['Манифесты', '17 pkg / 28 Cargo', '8 активных + 9 в legacy/'],
                  ['Дубликаты legacy/', '20 папок', '5×4 побайтно идентичных копий'],
                ].map(([k, v, s]) => (
                  <div key={k} className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                    <div className="font-mono-raw text-[9.5px] uppercase tracking-wider text-white/40">{k}</div>
                    <div className="mt-1 font-mono-raw text-[17px] font-semibold text-[#f0d5a0]">{v}</div>
                    <div className="mt-0.5 text-[10.5px] text-white/45">{s}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#d8b87c]/25 bg-[#d8b87c]/[0.05] p-3 text-[11.5px] leading-relaxed text-white/75">
                <strong className="text-[#f0d5a0]">Расхождения с README.md:</strong>{' '}
                1) Корневой проект <code className="font-mono-raw text-white/90">./src</code> (Interactive Terminal Eye) и{' '}
                <code className="font-mono-raw text-white/90">src/assets/eye.py</code> не включены в таблицу README (есть только в CLOUD_AGENT_TASK.md).{' '}
                2) <code className="font-mono-raw text-red-300">3d-best-eye-v4-2nd-try/</code> не собирается командой{' '}
                <code className="font-mono-raw">npm run build</code> — <code className="font-mono-raw">.gitignore</code> содержит{' '}
                <code className="font-mono-raw">pkg/</code>, из-за чего в репозитории нет <code className="font-mono-raw">src/wasm/pkg/eye_wasm.js</code>.{' '}
                3) Исходные 3 TS-проекта (<code className="font-mono-raw">best-eye</code>, <code className="font-mono-raw">second-best-eye</code>,{' '}
                <code className="font-mono-raw">3d-best-eye</code>) удалены из корня в коммите <code className="font-mono-raw">68ba755</code>, но сохранены в{' '}
                <code className="font-mono-raw">cfa1788</code> и побайтно продублированы во всех 5 папках <code className="font-mono-raw">v4/legacy/</code>.
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
                <table className="w-full min-w-[780px] border-collapse text-left text-[11px]">
                  <thead className="bg-white/[0.04] font-mono-raw text-[9.5px] uppercase tracking-wider text-white/45">
                    <tr>
                      <th className="px-3 py-2">Каталог</th>
                      <th className="px-2 py-2">LOC (Rs/TS)</th>
                      <th className="px-2 py-2">WASM / dist</th>
                      <th className="px-2 py-2">Сборка / Тесты</th>
                      <th className="px-2 py-2">rAF / ASCII</th>
                      <th className="px-2 py-2">Палитры</th>
                      <th className="px-3 py-2">Ключевые выводы</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {INVENTORY.map((p) => (
                      <tr key={p.id} className="align-top hover:bg-white/[0.02]">
                        <td className="px-3 py-2.5">
                          <div className="font-mono-raw font-medium text-[#f2eee7]">{p.dir}</div>
                          <div className="mt-0.5 text-[10px] text-white/40">{p.stack}</div>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2.5 font-mono-raw text-white/70">
                          {p.rustLoc ? `${p.rustLoc.toLocaleString()} / ` : '— / '}
                          {p.tsLoc ? p.tsLoc.toLocaleString() : '880 py'}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2.5 font-mono-raw text-white/70">
                          <div>{p.wasmKB ? `${p.wasmKB} KB` : '—'}</div>
                          <div className="text-[10px] text-white/40">
                            {p.distKB ? `${p.distKB} kB` : 'FAIL'}
                            {p.gzipKB ? ` (${p.gzipKB} gz)` : ''}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2.5 font-mono-raw">
                          <span
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] ${
                              p.buildStatus === 'ok'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : p.buildStatus === 'broken'
                                  ? 'bg-red-500/20 text-red-300'
                                  : 'bg-white/10 text-white/65'
                            }`}
                          >
                            {p.buildStatus === 'ok' ? 'vite ok' : p.buildStatus === 'broken' ? 'TS2307 FAIL' : 'py3'}
                          </span>
                          <div className="mt-0.5 text-[10px] text-white/45">{p.tests}</div>
                        </td>
                        <td className="px-2 py-2.5 text-[10.5px] text-white/65">
                          <div>{p.rafCap}</div>
                          <div className="text-white/40">{p.asciiBlit}</div>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2.5 font-mono-raw text-[10px] text-white/65">
                          {p.irises}р · {p.skins}к · {p.emotions}э
                        </td>
                        <td className="max-w-[290px] px-3 py-2.5 text-[10.5px] leading-snug text-white/60">{p.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'ranking' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="font-mono-raw text-[10px] uppercase tracking-wider text-white/50">
                    Веса критериев (по умолчанию 30 / 20 / 15 / 15 / 10 / 5 / 5%)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setWeights(
                        Object.fromEntries(CRITERIA.map((c) => [c.key, c.defaultWeight])) as Record<CriterionKey, number>,
                      )
                    }
                    className="flex items-center gap-1 rounded-md border border-white/10 px-2 py-0.5 text-[10.5px] text-white/60 hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" /> Сброс
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                  {CRITERIA.map((c) => (
                    <label key={c.key} className="block text-[10.5px]">
                      <div className="flex justify-between text-white/65">
                        <span className="truncate">{c.label.split(' ')[0]}</span>
                        <span className="font-mono-raw text-[#f0d5a0]">{weights[c.key]}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={50}
                        value={weights[c.key]}
                        onChange={(e) => setWeights((w) => ({ ...w, [c.key]: Number(e.target.value) }))}
                        className="mt-1 w-full accent-[#d8b87c]"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
                <table className="w-full min-w-[740px] border-collapse text-left text-[11px]">
                  <thead className="bg-white/[0.04] font-mono-raw text-[9.5px] uppercase text-white/45">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Версия</th>
                      <th className="px-2 py-2 text-right">Виз</th>
                      <th className="px-2 py-2 text-right">Perf</th>
                      <th className="px-2 py-2 text-right">Анат</th>
                      <th className="px-2 py-2 text-right">Аним</th>
                      <th className="px-2 py-2 text-right">Функц</th>
                      <th className="px-2 py-2 text-right">UX</th>
                      <th className="px-2 py-2 text-right">Арх</th>
                      <th className="px-3 py-2 text-right text-[#d8b87c]">Итог</th>
                      <th className="px-3 py-2">Обоснование</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {ranked.map((p, idx) => (
                      <tr key={p.id} className={idx === 0 ? 'bg-[#d8b87c]/[0.06]' : 'hover:bg-white/[0.02]'}>
                        <td className="px-3 py-2 font-mono-raw text-white/45">{idx + 1}</td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono-raw font-medium text-[#f2eee7]">{p.name}</td>
                        {CRITERIA.map((c) => (
                          <td key={c.key} className="px-2 py-2 text-right font-mono-raw text-white/70">
                            {p.scores[c.key].toFixed(1)}
                          </td>
                        ))}
                        <td className="px-3 py-2 text-right font-mono-raw text-[12px] font-semibold text-[#f0d5a0]">
                          {p.total.toFixed(2)}
                        </td>
                        <td className="max-w-[280px] px-3 py-2 text-[10.5px] text-white/60">{p.verdict}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[10.5px] text-white/40">
                Примечание: <code className="font-mono-raw">src/assets/eye.py</code> — отдельный терминальный Python-скрипт (оценивается как источник CLI, не как веб-версия).
                Оценка <code className="font-mono-raw">Perf</code> учитывает и скорость WASM-шейдера, и реальный вывод в браузере (кап rAF, fillText vs атлас, размер бандла).
              </p>
            </div>
          )}

          {tab === 'matrix' && (
            <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
              <table className="w-full min-w-[720px] border-collapse text-left text-[11px]">
                <thead className="bg-white/[0.04] font-mono-raw text-[9.5px] uppercase text-white/45">
                  <tr>
                    <th className="px-3 py-2">Подсистема</th>
                    <th className="px-3 py-2">Лучший источник</th>
                    <th className="px-3 py-2">Почему выбран</th>
                    <th className="px-3 py-2">Что переиспользовано</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {COMPONENT_MATRIX.map((r) => (
                    <tr key={r.component} className="align-top hover:bg-white/[0.02]">
                      <td className="whitespace-nowrap px-3 py-2.5 font-medium text-[#f2eee7]">{r.component}</td>
                      <td className="px-3 py-2.5 font-mono-raw text-[10.5px]">
                        <span className="text-[#f0d5a0]">{r.source}</span>
                        {r.combined && <div className="text-[9.5px] text-emerald-300/80">+ {r.combined}</div>}
                      </td>
                      <td className="px-3 py-2.5 text-white/65">{r.why}</td>
                      <td className="px-3 py-2.5 font-mono-raw text-[10px] text-white/50">{r.reused}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'visual' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                <div className="mb-2 font-mono-raw text-[10px] uppercase tracking-wider text-[#d8b87c]">
                  Измеренная точность сохранения визуала: unified-rust vs неоптимизированный 1st-v4 (320×180 RGBA)
                </div>
                <div className="grid gap-2 sm:grid-cols-5">
                  {FIDELITY_ROWS.map((f) => (
                    <div key={f.scene} className="rounded-lg border border-white/[0.06] bg-black/35 p-2.5 font-mono-raw">
                      <div className="text-[10px] text-white/60">{f.scene}</div>
                      <div className="mt-1 text-[13px] font-semibold text-emerald-300">{f.sim}</div>
                      <div className="mt-0.5 text-[9.5px] text-white/45">
                        PSNR {f.psnr} · MAE {f.mae} · maxΔ {f.maxD}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 text-[11.5px] text-white/60">
                  Живые превью из собранного <code className="font-mono-raw text-[#f0d5a0]">unified-rust</code> WASM — нажмите любую карточку, чтобы открыть на главной сцене:
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {SHOWCASES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        s.apply(controller);
                        onNotify(`Открыто: ${s.title}`);
                        onClose();
                      }}
                      className="group overflow-hidden rounded-xl border border-white/[0.08] bg-[#07080b] text-left transition hover:border-[#d8b87c]/60"
                    >
                      <div className="aspect-[16/9] w-full overflow-hidden bg-black">
                        <EyeThumbnail
                          controller={controller}
                          anatomy={s.anatomy}
                          emotion={s.emotion}
                          iris={s.iris}
                          skin={s.skin}
                          organism={s.organism}
                          width={200}
                          height={112}
                          zoom={1.08}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="p-2.5">
                        <div className="text-[11.5px] font-medium text-[#f2eee7] group-hover:text-[#f0d5a0]">{s.title}</div>
                        <div className="mt-0.5 text-[10px] text-white/45">{s.sub}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'bench' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
                <div className="text-[11px] text-white/60">
                  <div className="font-medium text-[#f2eee7]">Среда эталонного замера (все 10 движков в одном процессе)</div>
                  <div className="font-mono-raw text-[10px] text-white/45">{REPO_META.env} · Бюджет 180 FPS = 5.56 ms</div>
                </div>
                <button
                  type="button"
                  disabled={running}
                  onClick={runLive}
                  className="flex items-center gap-1.5 rounded-lg bg-[#d8b87c] px-3 py-1.5 text-[11.5px] font-semibold text-[#141009] transition hover:bg-[#e7ca94] disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  {running ? 'Замеряю…' : 'Замерить в этом браузере'}
                </button>
              </div>

              {liveRows && (
                <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.04] p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 font-mono-raw text-[10px] uppercase tracking-wider text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Результат на вашем устройстве (unified-rust WASM, 28 кадров + 6 прогрев)
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    {liveRows.map((r) => (
                      <div key={r.id} className="flex items-center justify-between rounded-lg bg-black/40 px-2.5 py-1.5 font-mono-raw text-[10.5px]">
                        <div>
                          <div className="text-white/85">{r.label}</div>
                          <div className="text-[9.5px] text-white/40">{r.grid} · p95 {r.p95Ms}ms</div>
                        </div>
                        <div className="text-right">
                          <div className={r.fps >= 180 ? 'font-semibold text-emerald-300' : 'text-[#f0d5a0]'}>{r.fps} FPS</div>
                          <div className="text-[9.5px] text-white/45">{r.avgMs} ms</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick bar chart */}
              <div className="rounded-xl border border-white/[0.08] bg-black/25 p-3.5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-raw text-[10px] uppercase tracking-wider text-white/50">
                    Время кадра, мс (меньше — лучше; зелёная черта = 5.56 ms / 180 FPS)
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        ['asciiFem', 'ASCII Fem 160×50'],
                        ['pix2Fem', 'Pixel Fem 200×120'],
                        ['pix2Ent', 'Pixel Ent 200×120'],
                        ['pix3Masc', 'Pixel Masc 320×180'],
                        ['pix3Fem', 'Pixel Fem 320×180'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setBenchMetric(k)}
                        className={`rounded-md px-2 py-0.5 font-mono-raw text-[10px] ${
                          benchMetric === k ? 'bg-[#d8b87c] text-[#141009]' : 'bg-white/[0.05] text-white/55 hover:text-white'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                {(() => {
                  const maxV = Math.max(6, ...BENCHMARKS.map((b) => b[benchMetric] ?? 0));
                  const linePct = (5.556 / maxV) * 100;
                  return (
                    <div className="relative space-y-1.5">
                      {BENCHMARKS.map((b) => {
                        const v = b[benchMetric];
                        if (v === null) return null;
                        const pct = Math.min(100, (v / maxV) * 100);
                        const ok = v <= 5.556;
                        return (
                          <div key={b.project} className="grid grid-cols-[165px_1fr_92px] items-center gap-2 font-mono-raw text-[10.5px]">
                            <span className={b.highlight ? 'font-semibold text-[#f0d5a0]' : 'truncate text-white/65'}>
                              {b.project}
                            </span>
                            <div className="relative h-3.5 overflow-hidden rounded bg-white/[0.05]">
                              <div
                                className={`h-full rounded ${
                                  b.highlight ? (ok ? 'bg-emerald-400' : 'bg-[#d8b87c]') : ok ? 'bg-emerald-500/55' : 'bg-white/25'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                              <div
                                className="pointer-events-none absolute bottom-0 top-0 w-px bg-emerald-300/80"
                                style={{ left: `${linePct}%` }}
                              />
                            </div>
                            <span className="text-right text-white/70">
                              {v.toFixed(2)}ms · {Math.round(1000 / v)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
                <table className="w-full min-w-[760px] border-collapse text-right font-mono-raw text-[10.5px]">
                  <thead className="bg-white/[0.04] text-[9px] uppercase text-white/45">
                    <tr>
                      <th className="px-3 py-2 text-left">Версия (avg ms)</th>
                      <th className="px-2 py-2">A·Ent</th>
                      <th className="px-2 py-2">A·Masc</th>
                      <th className="px-2 py-2">A·Fem</th>
                      <th className="px-2 py-2">200·Ent</th>
                      <th className="px-2 py-2">200·Masc</th>
                      <th className="px-2 py-2">200·Fem</th>
                      <th className="px-2 py-2">320·Ent</th>
                      <th className="px-2 py-2">320·Masc</th>
                      <th className="px-2 py-2">320·Fem</th>
                      <th className="px-2 py-2">Init / RAM</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {BENCHMARKS.map((b) => (
                      <tr key={b.project} className={b.highlight ? 'bg-[#d8b87c]/[0.07] text-[#f2eee7]' : 'text-white/65'}>
                        <td className="whitespace-nowrap px-3 py-1.5 text-left">
                          <span>{b.project}</span>
                          {b.note && <span className="ml-1.5 text-[9px] text-white/35">({b.note})</span>}
                        </td>
                        {[b.asciiEnt, b.asciiMasc, b.asciiFem, b.pix2Ent, b.pix2Masc, b.pix2Fem, b.pix3Ent, b.pix3Masc, b.pix3Fem].map(
                          (v, i) => (
                            <td key={i} className={`px-2 py-1.5 ${v !== null && v <= 5.556 ? 'text-emerald-300' : ''}`}>
                              {fmtMs(v)}
                            </td>
                          ),
                        )}
                        <td className="whitespace-nowrap px-2 py-1.5 text-white/45">
                          {b.initMs ? `${b.initMs}ms` : '—'} / {b.memMB ? `${b.memMB}M` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[10.5px] text-white/45">
                Композитинг ASCII-атласа 1440×800 (160×50 × 9×16): <strong className="text-emerald-300">unified-rust 1.31 ms (766 FPS)</strong> против{' '}
                <strong>180-frames 3.06 ms (327 FPS)</strong>; в режиме WebGL2 композитинг перенесён на GPU (загружаются только ~64 KB ячеек вместо 4.6 MB RGBA, и 4.6 MB буфер атласа в WASM не выделяется).
                С флагом <code className="font-mono-raw">+simd128</code> Entity 200×120 = <strong>5.47 ms (182.9 FPS)</strong>.
              </p>
            </div>
          )}

          {tab === 'arch' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/[0.08] bg-black/35 p-4 font-mono-raw text-[11px] leading-relaxed text-white/75">
                <div className="mb-1.5 text-[10px] uppercase tracking-wider text-[#d8b87c]">
                  Изолированный Cargo Workspace: unified-rust/ (0 внешних крейтов, 20/20 тестов)
                </div>
                <pre className="overflow-x-auto whitespace-pre text-[10.5px] text-white/70">{`unified-rust/
├── Cargo.toml                  # opt-level=3, lto="fat", codegen-units=1, panic="abort", strip
├── crates/
│   ├── uncanny-eye-core/       # #![forbid(unsafe_code)], 0 deps: anatomy, renderer, math (FastFloat),
│   │   └── tests/              # emotions (departing_exit_tau + preview), palettes (27/16/8), 20 тестов
│   ├── uncanny-eye-wasm/       # C-ABI cdylib (383.8 KB raw, без wasm-bindgen/serde bloat ~280 KB)
│   └── uncanny-eye-cli/        # --once, --text, --hd, --bench, --dump-ppm, --stdin-json, diff-ANSI
└── scripts/build-wasm.sh       # wasm32-unknown-unknown → inline base64 для офлайн dist/index.html
src/                            # Тонкая оболочка React 19 + Tailwind 4 (оригинальный UI best-eye)
├── eye/webglBlitter.ts         # GPU-блиттер WebGL2 (RGBA + R8 glyph atlas, 0 fillText)
├── eye/glyphAtlas.ts           # Растеризация шрифта + автосортировка по плотности (180-frames)
└── components/EyeCanvas.tsx    # rAF без капа 60 FPS, p95, WebGL2 ↔ Rust Atlas 2D fallback`}</pre>
              </div>

              <div className="space-y-2.5">
                {RISKS_AND_QUESTIONS.map((item) => (
                  <div
                    key={item.title}
                    className={`rounded-xl border p-3.5 text-[11.5px] leading-relaxed ${
                      item.severity === 'high'
                        ? 'border-red-400/25 bg-red-500/[0.04]'
                        : item.severity === 'medium'
                          ? 'border-amber-400/25 bg-amber-500/[0.04]'
                          : item.severity === 'info'
                            ? 'border-[#d8b87c]/30 bg-[#d8b87c]/[0.05]'
                            : 'border-white/[0.08] bg-white/[0.02]'
                    }`}
                  >
                    <div className="mb-1 flex items-center gap-1.5 font-medium text-[#f2eee7]">
                      <AlertTriangle
                        className={`h-3.5 w-3.5 shrink-0 ${
                          item.severity === 'high'
                            ? 'text-red-300'
                            : item.severity === 'medium'
                              ? 'text-amber-300'
                              : 'text-[#d8b87c]'
                        }`}
                      />
                      {item.title}
                    </div>
                    <p className="text-white/65">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
