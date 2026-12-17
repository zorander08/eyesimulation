'use client';

import { AlertCircle, Cpu, Download, GitBranch, Layers, Shield, Zap } from 'lucide-react';

export function ArchitectureView() {
  return (
    <div className="ui-scroll h-full w-full overflow-y-auto px-4 pb-16 pt-20 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <p className="font-mono-raw text-[10.5px] uppercase tracking-[0.22em] text-[#d8b87c]">
              SECTIONS D · E · F · G · UNIFIED-RUST v4.1
            </p>
            <h1 className="mt-1.5 text-2xl font-semibold text-[#f4efe6]">
              Архитектура, план 180 FPS и риски интеграции
            </h1>
          </div>
          <a
            href="/api/export/blueprint"
            className="flex items-center gap-2 rounded-lg border border-[#d8b87c]/35 bg-[#d8b87c]/12 px-3.5 py-2 text-[12px] font-medium text-[#f2dfb7] hover:bg-[#d8b87c]/20"
          >
            <Download className="h-3.5 w-3.5" />
            Скачать blueprint JSON
          </a>
        </div>

        {/* D & E */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-white/[0.08] bg-[#0b0d12]/90 p-5">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-[#f4efe6]">
              <Layers className="h-4 w-4 text-[#d8b87c]" />
              D. План сохранения визуального дизайна
            </div>
            <ul className="mt-3 list-disc space-y-2 pl-4 text-[12.5px] leading-relaxed text-white/70">
              <li>
                Никаких новых эскизов глаза: перенесена исходная геометрия и шейдеры{' '}
                <code className="font-mono-raw text-[11px] text-[#e6c992]">1st-best-eye-v4-2nd-try</code>{' '}
                (Masculine из v2 с исправленным швом ватерлинии, Feminine из v3 с 11×5 пучками ресниц, Entity из v1/v2).
              </li>
              <li>
                Оригинальный CSS (<code className="font-mono-raw text-[11px]">#060709</code>,{' '}
                <code className="font-mono-raw text-[11px]">#d8b87c</code>,{' '}
                <code className="font-mono-raw text-[11px]">#ece8e1</code>, ползунки{' '}
                <code className="font-mono-raw text-[11px]">.eye-slider</code>) и все 6 оригинальных компонентов (
                <code className="font-mono-raw text-[11px]">Inspector</code>,{' '}
                <code className="font-mono-raw text-[11px]">EyeThumbnail</code>,{' '}
                <code className="font-mono-raw text-[11px]">GazePad</code>,{' '}
                <code className="font-mono-raw text-[11px]">CliDrawer</code>,{' '}
                <code className="font-mono-raw text-[11px]">ApiModal</code>,{' '}
                <code className="font-mono-raw text-[11px]">ui.tsx</code>) переиспользованы напрямую.
              </li>
              <li>
                Визуальная идентичность оптимизаций доказана попиксельно: PSNR{' '}
                <strong className="text-emerald-300">54.17–66.84 дБ</strong>, MAE{' '}
                <strong className="text-emerald-300">0.013–0.045 / 255</strong> (сходство 99.98–99.99%).
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#0b0d12]/90 p-5">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-[#f4efe6]">
              <Cpu className="h-4 w-4 text-[#d8b87c]" />
              E. Rust-воркспейс (<code className="font-mono-raw text-[12px]">unified-rust/</code>)
            </div>
            <pre className="mt-3 overflow-x-auto rounded-lg border border-white/[0.06] bg-black/50 p-3 font-mono-raw text-[11px] leading-relaxed text-white/75">
{`unified-rust/                  # Изолирован, v4.1.0, 0 ext crates
├── Cargo.toml                 # opt-level=3, lto=fat, panic=abort
├── README.md                  # Документация и замеры
├── 0001-unified-rust-v41.patch
├── scripts/build-wasm.sh      # Сборка wasm32-unknown-unknown
└── crates/
    ├── uncanny-eye-core/      # 0 unsafe! Ядро, 26 радужек, 15 кож,
    │                          # 16 пресетов, FastF32, GlyphAtlas,
    │                          # 11 интеграционных тестов
    ├── uncanny-eye-wasm/      # Zero-dep C-ABI (366.7 KB raw WASM)
    │                          # 0 внешних JS-импортов
    └── uncanny-eye-cli/       # 779 KB: --once, --stdin-cmd,
                               # --bench <N>, --dump-raw, diff-ANSI`}
            </pre>
            <p className="mt-2 text-[11.5px] text-white/55">
              Выбран C-ABI без <code className="font-mono-raw">wasm-bindgen</code> и <code className="font-mono-raw">serde</code>: WASM на 30% меньше (367 KB vs 521 KB у 5th-v4), компилируется за 3.1 с и не ломается из-за отсутствующей папки <code className="font-mono-raw">pkg/</code>. UI оставлен в минимальном React-слое, чтобы не переписывать и не ухудшать готовый 1 374-строчный инспектор.
            </p>
          </div>
        </div>

        {/* F: 180 FPS Plan */}
        <div className="rounded-xl border border-white/[0.08] bg-[#0b0d12]/90 p-5">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#f4efe6]">
            <Zap className="h-4 w-4 text-[#d8b87c]" />
            F. Реализованные оптимизации для цели 180 FPS (≤ 5.56 мс/кадр)
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-[12px]">
            {[
              [
                '1. FastF32 полиномы',
                'Замена программного wasm32 libm (powf/exp/sin/cos/atan2) на ветвяще-свободные f32-полиномы (ошибка < 2e-4). Дало 1.42–1.71× в WASM.',
              ],
              [
                '2. Rust GlyphAtlas',
                'Порт из 180-frames: альфа-маски символов (вкл. ♥♡) загружаются один раз, композитинг в RGBA за 1.18 мс + 1× putImageData вместо 8 000 fillText.',
              ],
              [
                '3. Снятие лимита 60 FPS',
                'Удалены if (elapsed < 14.5) return и Math.min(60, fps). Корректный dt на 120/144/180/240 Гц без двукратного замедления.',
              ],
              [
                '4. Ранние отсечения',
                'Отсечение пустой виньетки по квадрату радиуса до sqrt/powf/atan2 и порог spec_dot > 0.88 перед возведением в степень 280.',
              ],
              [
                '5. Ленивый ANSI & фон',
                'Зеркалирование half-block в Pixel-режиме выполняется только при экспорте. Однотонный фон и TrueColor вынесены из внутреннего цикла.',
              ],
              [
                '6. Auto 180 Hz (опц.)',
                'В обычном режиме — 100% оригинальное разрешение. При включении 180Hz-тумблера масштаб плавно адаптируется (0.55–1.0), если p95 > 5.2 мс.',
              ],
            ].map(([t, d]) => (
              <div key={t} className="rounded-lg border border-white/[0.06] bg-white/[0.03] p-3">
                <div className="font-semibold text-[#e6c992]">{t}</div>
                <p className="mt-1 text-white/65">{d}</p>
              </div>
            ))}
          </div>
        </div>

        {/* G: Risks & Git */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-white/[0.08] bg-[#0b0d12]/90 p-5">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-[#f4efe6]">
              <AlertCircle className="h-4 w-4 text-amber-300" />
              G. Риски и несовместимости
            </div>
            <ul className="mt-3 list-disc space-y-2 pl-4 text-[12px] text-white/70">
              <li>
                <strong className="text-white/90">Конфликт имён крейтов:</strong> исходные папки используют одинаковые имена{' '}
                <code className="font-mono-raw text-[11px]">eye-core v4.0.0</code> и{' '}
                <code className="font-mono-raw text-[11px]">uncanny-eye-core v4.0.0</code> — их нельзя подключать в один Cargo.lock без разделения.
              </li>
              <li>
                <strong className="text-white/90">Потолок CPU Pixel HD:</strong> при 320×180 (57 600 px) WASM на 1 потоке CPU занимает 9.0–14.8 мс. Для честных 180 FPS в Pixel HD без снижения разрешения следующим этапом потребуется WebGL2 фрагментный шейдер или WASM Threads/SIMD.
              </li>
              <li>
                <strong className="text-white/90">Studio Halo + GlyphAtlas:</strong> при радиальном градиенте фона <code className="font-mono-raw">studio-halo</code> ASCII автоматически переключается на Canvas2D fallback для сохранения прозрачного градиента.
              </li>
              <li>
                <strong className="text-white/90">3d-v4 missing pkg/:</strong> <code className="font-mono-raw">3d-best-eye-v4-2nd-try</code> не пересобирался как веб-бандл из-за <code className="font-mono-raw">.gitignore</code>; проверен через нативный Rust (9/9 тестов) и скриншоты в его <code className="font-mono-raw">docs/</code>.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#0b0d12]/90 p-5">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-[#f4efe6]">
              <GitBranch className="h-4 w-4 text-[#d8b87c]" />
              Git-ветка и безопасность
            </div>
            <div className="mt-3 space-y-2 text-[12px] text-white/70">
              <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-3 py-2 font-mono-raw text-[11px]">
                <span className="text-white/45">Базовая ветка</span>
                <span className="text-white/85">main @ e33ceef (не тронута)</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-3 py-2 font-mono-raw text-[11px]">
                <span className="text-white/45">Новая ветка</span>
                <span className="text-[#e6c992]">feat/unified-rust-180fps @ 7cfd281</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-3 py-2 font-mono-raw text-[11px]">
                <span className="text-white/45">Push на GitHub</span>
                <span className="text-amber-200">нет токена в sandbox</span>
              </div>
              <p className="pt-1 leading-relaxed text-white/60">
                Ни один оригинальный проект не изменён и не удалён. Готовый коммит и патч{' '}
                <code className="font-mono-raw text-[11px] text-[#e6c992]">
                  unified-rust/0001-unified-rust-v41.patch
                </code>{' '}
                сохранены в проекте — для открытия Pull Request достаточно выполнить{' '}
                <code className="font-mono-raw text-[11px]">git am</code> и{' '}
                <code className="font-mono-raw text-[11px]">git push -u origin feat/unified-rust-180fps</code>.
              </p>
              <div className="flex items-center gap-1.5 pt-1 text-[11px] text-emerald-300/85">
                <Shield className="h-3.5 w-3.5" />
                <span>0 unsafe в ядре · 0 внешних Rust-крейтов · 11/11 тестов пройдены</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
