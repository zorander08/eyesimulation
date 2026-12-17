'use client';

import { useState } from 'react';
import { Columns2, X } from 'lucide-react';

interface Shot {
  id: string;
  src: string;
  title: string;
  source: string;
  category: 'masculine' | 'feminine' | 'entity' | 'heart' | 'rage' | 'dashboard';
  badge?: string;
  note: string;
}

const SHOTS: Shot[] = [
  // Unified v4.1
  {
    id: 'u-masc',
    src: '/audit/unified/masc.png',
    title: 'Unified v4.1 · Masculine Neutral',
    source: 'unified-rust v4.1',
    category: 'masculine',
    badge: 'PSNR 66.84 дБ · 99.99%',
    note: 'Без шва ватерлинии, мягкая виньетка, 1.71× быстрее в WASM.',
  },
  {
    id: 'u-fem',
    src: '/audit/unified/fem.png',
    title: 'Unified v4.1 · Feminine Neutral',
    source: 'unified-rust v4.1',
    category: 'feminine',
    badge: 'PSNR 61.76 дБ · 99.99%',
    note: 'Точные 11×5 пучки ресниц 3d-best-eye и 3-зонная радужка.',
  },
  {
    id: 'u-ent',
    src: '/audit/unified/entity.png',
    title: 'Unified v4.1 · Entity Neutral',
    source: 'unified-rust v4.1',
    category: 'entity',
    badge: 'PSNR 54.17 дБ · 99.98%',
    note: 'Мышечная мантия, 256-LUT, папиллы, реснички и золотой воротничок.',
  },
  {
    id: 'u-heart',
    src: '/audit/unified/fem_heart.png',
    title: 'Unified v4.1 · Strongly in Love ♥',
    source: 'unified-rust v4.1',
    category: 'heart',
    badge: 'PSNR 48.45 дБ · бархат',
    note: 'SDF-сердце 1st-v4 + бархатное затемнение края из 4th-v4.',
  },
  {
    id: 'u-rage',
    src: '/audit/unified/masc_rage.png',
    title: 'Unified v4.1 · Masculine Rage',
    source: 'unified-rust v4.1',
    category: 'rage',
    badge: 'PSNR 65.29 дБ · 99.99%',
    note: 'Острая вертикальная щель и тонкая сетка капилляров.',
  },
  {
    id: 'u-silver',
    src: '/audit/unified/masc_silver_ebony.png',
    title: 'Unified v4.1 · Silver Wolf + Deep Ebony',
    source: 'unified-rust v4.1 (+2nd-v4)',
    category: 'masculine',
    badge: 'Радужка #26 · Кожа #15',
    note: 'Дополнительная радужка и тон кожи из 2nd-v4; склера не окрашена.',
  },
  // Originals
  {
    id: 'o-masc',
    src: '/audit/orig/orig_second_masculine.png',
    title: 'Оригинал TS v2 · Masculine',
    source: 'legacy/second-best-eye',
    category: 'masculine',
    badge: 'Эталон v2',
    note: 'Виден мелкий синий пиксельный шов внизу ватерлинии и резкий край овала.',
  },
  {
    id: 'o-fem',
    src: '/audit/orig/orig_3d_feminine.png',
    title: 'Оригинал TS v3 · Feminine',
    source: 'legacy/3d-best-eye',
    category: 'feminine',
    badge: 'Эталон v3',
    note: 'Первоисточник перьевых пучков ресниц и аниме-реализма.',
  },
  {
    id: 'o-ent',
    src: '/audit/orig/orig_best_entity.png',
    title: 'Оригинал TS v1 · Entity',
    source: 'legacy/best-eye',
    category: 'entity',
    badge: 'Эталон v1',
    note: 'Первоисточник органической мантии (5–8 FPS в HD на TS).',
  },
  {
    id: 'o-dash',
    src: '/audit/orig/01_best_default.png',
    title: 'Оригинал TS v1 · Dashboard',
    source: 'legacy/best-eye',
    category: 'dashboard',
    badge: 'Эталон UI',
    note: 'Обсидианово-золотая палитра, полностью сохранённая в v4.1.',
  },
  // 1st-v4
  {
    id: '1-sheet8',
    src: '/audit/v4_1st/sheet_emotions_8.png',
    title: '1st-v4 · Матрица 8 эмоций',
    source: '1st-best-eye-v4-2nd-try',
    category: 'heart',
    badge: 'База v4.1',
    note: 'Neutral, Rage, Love, Strongly in Love для Masculine и Feminine.',
  },
  {
    id: '1-sheet6',
    src: '/audit/v4_1st/sheet_entity_skins_6.png',
    title: '1st-v4 · Entity, кожа и слёзы',
    source: '1st-best-eye-v4-2nd-try',
    category: 'entity',
    note: 'Porcelain white, stylized black, deep obsidian и реалистичная слеза.',
  },
  // 2nd-v4
  {
    id: '2-masc',
    src: '/audit/v4_2nd/rust_masc_neutral.png',
    title: '2nd-v4 · Masculine Neutral',
    source: '2nd-best-eye-v4-2nd-try',
    category: 'masculine',
    note: 'Тонкая светлая линия-шов на нижней ватерлинии сохранена от оригинала.',
  },
  {
    id: '2-heart',
    src: '/audit/v4_2nd/rust_fem_strongly.png',
    title: '2nd-v4 · Strongly in Love ♥',
    source: '2nd-best-eye-v4-2nd-try',
    category: 'heart',
    note: 'Красивое тёмное ядро внутри сердца.',
  },
  // 3d-v4
  {
    id: '3-dash',
    src: '/audit/v4_3d/new_01_dashboard_default.png',
    title: '3d-v4 · Dashboard (24 fps)',
    source: '3d-best-eye-v4-2nd-try',
    category: 'dashboard',
    badge: 'Верхняя пилюля',
    note: 'Заимствован быстрый переключатель Entity / Masculine / Feminine вверху.',
  },
  {
    id: '3-heart',
    src: '/audit/v4_3d/new_09_fem_heart.png',
    title: '3d-v4 · Heart (21 fps)',
    source: '3d-best-eye-v4-2nd-try',
    category: 'heart',
    note: 'Слегка пересвеченный ореол и мыльный билинейный апскейл.',
  },
  // 4th-v4
  {
    id: '4-heart',
    src: '/audit/v4_4th/fem_heart.png',
    title: '4th-v4 · Strongly in Love ♥',
    source: '4th-best-eye-v4-2nd-try',
    category: 'heart',
    badge: 'Донор бархата',
    note: 'Лучший бархатно-бордовый объём сердца — перенесён в unified-rust v4.1.',
  },
  {
    id: '4-masc',
    src: '/audit/v4_4th/masc.png',
    title: '4th-v4 · Masculine Neutral',
    source: '4th-best-eye-v4-2nd-try',
    category: 'masculine',
    note: 'Быстрый (6.49 мс native), лёгкий тонкий шов внизу ватерлинии.',
  },
  // 5th-v4
  {
    id: '5-masc',
    src: '/audit/v4_5th/masc.png',
    title: '5th-v4 · Masculine Neutral',
    source: '5th-best-eye-v4-2nd-try',
    category: 'masculine',
    note: '99.77% сходства с v2, включая мелкий шов ватерлинии.',
  },
  // 180-frames
  {
    id: '180-fem',
    src: '/audit/v3_180/fem.png',
    title: '180-frames · Feminine (v2)',
    source: '180-frames-best-eye',
    category: 'feminine',
    note: 'Старые одиночные ресницы без 11×5 пучков из 3d-best-eye.',
  },
  {
    id: '180-rage',
    src: '/audit/v3_180/fem_rage.png',
    title: '180-frames · Feminine Rage',
    source: '180-frames-best-eye',
    category: 'rage',
    badge: 'Параболическая щель',
    note: 'Очень выразительная чечевицеобразная кошачья щель.',
  },
  // 1st-v3
  {
    id: 'v3-heart',
    src: '/audit/v3_1st/fem_heart.png',
    title: '1st-v3 · Feminine Heart',
    source: '1st-best-eye-v3-1st-try',
    category: 'heart',
    badge: 'Баг карункула',
    note: 'Заметен вертикальный шов отсечения у внутреннего уголка (слезного мясца).',
  },
];

export function CompareView() {
  const [cat, setCat] = useState<'all' | Shot['category']>('all');
  const [leftId, setLeftId] = useState<string>('o-masc');
  const [rightId, setRightId] = useState<string>('u-masc');
  const [zoomShot, setZoomShot] = useState<Shot | null>(null);

  const leftShot = SHOTS.find((s) => s.id === leftId) ?? SHOTS[0];
  const rightShot = SHOTS.find((s) => s.id === rightId) ?? SHOTS[1];
  const filtered = cat === 'all' ? SHOTS : SHOTS.filter((s) => s.category === cat);

  return (
    <div className="ui-scroll h-full w-full overflow-y-auto px-4 pb-16 pt-20 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="border-b border-white/[0.08] pb-4">
          <p className="font-mono-raw text-[10.5px] uppercase tracking-[0.22em] text-[#d8b87c]">
            VISUAL PRESERVATION PROOF · PSNR / MAE
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold text-[#f4efe6]">
            Визуальное сравнение: оригиналы vs 7 попыток vs <span className="text-[#d8b87c]">Unified v4.1</span>
          </h1>
          <p className="mt-1 text-[13px] text-white/55">
            Все PNG отрендерены напрямую реальными Rust/TS движками (без макетов и аппроксимаций).
          </p>
        </div>

        {/* Interactive Side-by-Side */}
        <section className="rounded-xl border border-[#d8b87c]/30 bg-[#0b0d12]/90 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[#f4efe6]">
              <Columns2 className="h-4 w-4 text-[#d8b87c]" />
              Сравнение двух кадров рядом
            </div>
            <div className="flex flex-wrap gap-1.5 text-[10.5px]">
              {[
                ['Masculine: v2 vs Unified', 'o-masc', 'u-masc'],
                ['Feminine: v3 vs Unified', 'o-fem', 'u-fem'],
                ['Entity: v1 vs Unified', 'o-ent', 'u-ent'],
                ['Сердце: 4th-v4 vs Unified', '4-heart', 'u-heart'],
                ['Feminine: 180-frames vs Unified', '180-fem', 'u-fem'],
              ].map(([lbl, l, r]) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => {
                    setLeftId(l);
                    setRightId(r);
                  }}
                  className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-white/70 hover:border-[#d8b87c]/40 hover:text-white"
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {[
              { shot: leftShot, val: leftId, set: setLeftId, side: 'Левый кадр' },
              { shot: rightShot, val: rightId, set: setRightId, side: 'Правый кадр' },
            ].map(({ shot, val, set, side }) => (
              <div key={side} className="space-y-2">
                <select
                  aria-label={side}
                  value={val}
                  onChange={(e) => set(e.target.value)}
                  className="w-full rounded-lg border border-white/12 bg-black/60 px-3 py-1.5 text-[12px] text-[#f4efe6] outline-none"
                >
                  {SHOTS.map((s) => (
                    <option key={s.id} value={s.id} className="bg-[#0c0e12]">
                      {s.title}
                    </option>
                  ))}
                </select>
                <div
                  onClick={() => setZoomShot(shot)}
                  className="group relative aspect-video cursor-zoom-in overflow-hidden rounded-lg border border-white/10 bg-[#040507]"
                >
                  <img
                    src={shot.src}
                    alt={shot.title}
                    className="h-full w-full object-contain transition duration-300 group-hover:scale-[1.02]"
                  />
                  {shot.badge && (
                    <span className="absolute left-2.5 top-2.5 rounded-md border border-[#d8b87c]/35 bg-black/75 px-2 py-0.5 font-mono-raw text-[10px] text-[#f0d6a3] backdrop-blur-sm">
                      {shot.badge}
                    </span>
                  )}
                </div>
                <div className="text-[11.5px] text-white/60">
                  <strong className="text-white/85">{shot.source}:</strong> {shot.note}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Filter pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `Все (${SHOTS.length})`],
              ['masculine', 'Masculine'],
              ['feminine', 'Feminine'],
              ['entity', 'Entity'],
              ['heart', 'Сердце ♥'],
              ['rage', 'Ярость'],
              ['dashboard', 'Dashboard'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setCat(k)}
              className={`rounded-lg border px-3 py-1 text-[11.5px] transition ${
                cat === k
                  ? 'border-[#d8b87c] bg-[#d8b87c] font-medium text-[#141009]'
                  : 'border-white/10 bg-[#0b0d12] text-white/65 hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => (
            <div
              key={s.id}
              onClick={() => setZoomShot(s)}
              className="group cursor-zoom-in overflow-hidden rounded-xl border border-white/[0.08] bg-[#0b0d12]/90 transition hover:border-[#d8b87c]/40"
            >
              <div className="relative aspect-video bg-[#040507]">
                <img
                  src={s.src}
                  alt={s.title}
                  className="h-full w-full object-contain transition duration-300 group-hover:scale-[1.03]"
                />
                {s.badge && (
                  <span className="absolute right-2 top-2 rounded bg-black/75 px-1.5 py-0.5 font-mono-raw text-[9.5px] text-[#e6c992] backdrop-blur-sm">
                    {s.badge}
                  </span>
                )}
              </div>
              <div className="p-3">
                <div className="text-[12.5px] font-semibold text-[#f4efe6]">{s.title}</div>
                <div className="font-mono-raw text-[10px] text-[#d8b87c]/80">{s.source}</div>
                <p className="mt-1 text-[11.5px] leading-snug text-white/55">{s.note}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {zoomShot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setZoomShot(null)}
        >
          <div
            className="modal-in max-w-4xl space-y-3 rounded-2xl border border-white/15 bg-[#0a0c10] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-[14px] font-semibold text-[#f4efe6]">{zoomShot.title}</div>
                <div className="font-mono-raw text-[11px] text-[#d8b87c]">{zoomShot.source}</div>
              </div>
              <button
                type="button"
                onClick={() => setZoomShot(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-white/60 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={zoomShot.src}
              alt={zoomShot.title}
              className="max-h-[70vh] w-full rounded-lg border border-white/10 bg-black object-contain"
            />
            <p className="text-[12px] text-white/70">{zoomShot.note}</p>
          </div>
        </div>
      )}
    </div>
  );
}
