import { Layers, Palette, Sparkles, Type, X } from 'lucide-react';
import { CELL_FILLS, IRIS_LIST, ORGANISM_LIST } from '../eye/config';
import type { EyeController } from '../eye/controller';
import { GLYPH_STYLE_LIST } from '../eye/glyphs';
import { COLOR_MODE_LIST } from '../eye/palettes';
import type { EyeConfig } from '../eye/types';

interface Props {
  config: EyeConfig;
  controller: EyeController;
  onClose: () => void;
}

const CURATED_COMBOS: { label: string; patch: Partial<EyeConfig> }[] = [
  { label: 'Абиссаль · ASCII', patch: { glyphStyle: 'ascii', colorMode: 'truecolor', cellFill: 'veil', organism: 'abyssal', iris: 'ochre' } },
  { label: 'Чистый офорт', patch: { glyphStyle: 'etching', colorMode: 'mono', cellFill: 'void' } },
  { label: 'Биолюм · Символы', patch: { glyphStyle: 'symbolic', colorMode: 'biolum', cellFill: 'veil' } },
  { label: 'Термограмма · Плотный', patch: { glyphStyle: 'dense', colorMode: 'thermal', cellFill: 'veil' } },
  { label: 'Геометрия · Янтарь', patch: { glyphStyle: 'geometric', colorMode: 'amber', cellFill: 'void' } },
  { label: 'Геном · Холод', patch: { glyphStyle: 'genome', colorMode: 'cold-organic', cellFill: 'veil' } },
  { label: 'Сангвина · Препарат', patch: { glyphStyle: 'ascii', colorMode: 'sanguine', cellFill: 'void' } },
  { label: 'Мицелий · Смешанный', patch: { glyphStyle: 'hybrid', colorMode: 'mycelium', cellFill: 'veil' } },
  { label: 'Классика ANSI-16', patch: { glyphStyle: 'ascii', colorMode: 'ansi16', cellFill: 'veil' } },
  { label: 'Сигнал HEX · 256', patch: { glyphStyle: 'signal', colorMode: 'ansi256', cellFill: 'void' } },
];

export function VisualStudioModal({ config, controller, onClose }: Props) {
  const clearPreview = () => controller.setPreview(null);
  const preview = (patch: Partial<EyeConfig>) => controller.setPreview(patch);

  const sectionTitle = 'mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8a9099]';

  return (
    <div
      className="fixed inset-0 z-30 flex justify-end bg-black/30"
      onClick={() => {
        clearPreview();
        onClose();
      }}
    >
      <aside
        className="rise flex h-full w-full max-w-[440px] flex-col border-l border-[#23272e] bg-[#0b0c0f]/95 shadow-2xl backdrop-blur-md"
        onClick={(e) => e.stopPropagation()}
        onMouseLeave={clearPreview}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#1d2026] px-4 py-3">
          <div className="flex items-center gap-2 text-[12px] font-medium text-[#e4dfd6]">
            <Palette className="h-4 w-4 text-[#d1aa68]" />
            студия визуализации · {GLYPH_STYLE_LIST.length}×{COLOR_MODE_LIST.length} режимов
          </div>
          <button
            onClick={() => {
              clearPreview();
              onClose();
            }}
            className="text-[#8a9099] hover:text-[#e4dfd6]"
            aria-label="Закрыть"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 term-scroll">
          <p className="text-[11px] leading-relaxed text-[#7c828b]">
            Наведите курсор на любую карточку для мгновенного предпросмотра на живом организме.
            Набор символов и цветовая система полностью независимы.
          </p>

          {/* Curated combinations */}
          <div>
            <div className={sectionTitle}>
              <Sparkles className="h-3 w-3 text-[#d1aa68]" /> быстрые сочетания
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CURATED_COMBOS.map((combo) => (
                <button
                  key={combo.label}
                  onMouseEnter={() => preview(combo.patch)}
                  onMouseLeave={clearPreview}
                  onClick={() => {
                    clearPreview();
                    controller.setConfig(combo.patch);
                  }}
                  className="border border-[#242830] bg-[#12141a] px-2 py-1 text-[10px] text-[#c2c7cf] transition-colors hover:border-[#d1aa68] hover:text-[#f0ebe2]"
                >
                  {combo.label}
                </button>
              ))}
            </div>
          </div>

          {/* A. Glyph Style */}
          <div>
            <div className={sectionTitle}>
              <Type className="h-3 w-3 text-[#d1aa68]" /> A · способ формирования (символы)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {GLYPH_STYLE_LIST.map((st) => {
                const active = config.glyphStyle === st.id;
                return (
                  <button
                    key={st.id}
                    onMouseEnter={() => preview({ glyphStyle: st.id })}
                    onMouseLeave={clearPreview}
                    onClick={() => {
                      clearPreview();
                      controller.setStyle(st.id);
                    }}
                    className={`flex flex-col border p-2 text-left transition-colors ${
                      active
                        ? 'border-[#d1aa68] bg-[#1b1812]'
                        : 'border-[#20242c] bg-[#101217] hover:border-[#49505e]'
                    }`}
                  >
                    <pre className="mb-1.5 overflow-hidden bg-[#060709] px-1.5 py-1 text-center text-[8px] leading-[9px] text-[#c9c2b5] select-none">
                      {st.preview.join('\n')}
                    </pre>
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-[11px] font-medium ${active ? 'text-[#f0d399]' : 'text-[#dcd7ce]'}`}>
                        {st.label}
                      </span>
                      {st.pureAscii && (
                        <span className="border border-[#2c313b] px-1 text-[8px] text-[#7e8590]">7-bit</span>
                      )}
                    </div>
                    <span className="mt-0.5 text-[9.5px] leading-snug text-[#767c86]">{st.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* B. Color System */}
          <div>
            <div className={sectionTitle}>
              <Palette className="h-3 w-3 text-[#d1aa68]" /> B · цветовая система
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {COLOR_MODE_LIST.map((cm) => {
                const active = config.colorMode === cm.id;
                return (
                  <button
                    key={cm.id}
                    onMouseEnter={() => preview({ colorMode: cm.id })}
                    onMouseLeave={clearPreview}
                    onClick={() => {
                      clearPreview();
                      controller.setColorMode(cm.id);
                    }}
                    className={`flex flex-col border p-2 text-left transition-colors ${
                      active
                        ? 'border-[#d1aa68] bg-[#1b1812]'
                        : 'border-[#20242c] bg-[#101217] hover:border-[#49505e]'
                    }`}
                  >
                    <div
                      className="mb-1.5 h-2.5 w-full"
                      style={{ background: `linear-gradient(90deg, ${cm.stops.join(', ')})` }}
                    />
                    <span className={`text-[11px] font-medium ${active ? 'text-[#f0d399]' : 'text-[#dcd7ce]'}`}>
                      {cm.label}
                    </span>
                    <span className="mt-0.5 text-[9.5px] leading-snug text-[#767c86]">{cm.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* C. Cell fill & density */}
          <div>
            <div className={sectionTitle}>
              <Layers className="h-3 w-3 text-[#d1aa68]" /> C · заполнение клетки и зерно
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {CELL_FILLS.map((f) => {
                const active = config.cellFill === f.id;
                return (
                  <button
                    key={f.id}
                    onMouseEnter={() => preview({ cellFill: f.id })}
                    onMouseLeave={clearPreview}
                    onClick={() => {
                      clearPreview();
                      controller.setCellFill(f.id);
                    }}
                    className={`border px-2 py-2 text-left transition-colors ${
                      active
                        ? 'border-[#d1aa68] bg-[#1b1812] text-[#f0d399]'
                        : 'border-[#20242c] bg-[#101217] text-[#c2c7cf] hover:border-[#49505e]'
                    }`}
                  >
                    <div className="text-[11px] font-medium">{f.label}</div>
                    <div className="mt-0.5 text-[9px] leading-tight text-[#747a84]">{f.desc}</div>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex items-center justify-between text-[10px] text-[#8a9099]">
              <span>размер символа (зерно ASCII)</span>
              <span className="text-[#dcd7ce]">{Math.round(config.density * 100)}%</span>
            </div>
            <input
              type="range"
              min={80}
              max={150}
              value={Math.round(config.density * 100)}
              onChange={(e) => controller.setConfig({ density: Number(e.target.value) / 100 })}
              className="mt-1.5 w-full"
            />
          </div>

          {/* D. Biological pigments (TrueColor / 256 / 16) */}
          <div className="space-y-3 border-t border-[#1d2026] pt-3">
            <div>
              <div className={sectionTitle}>пигмент радужки</div>
              <div className="grid grid-cols-4 gap-1.5">
                {IRIS_LIST.map((ir) => {
                  const active = config.iris === ir.id;
                  return (
                    <button
                      key={ir.id}
                      onMouseEnter={() => preview({ iris: ir.id })}
                      onMouseLeave={clearPreview}
                      onClick={() => {
                        clearPreview();
                        controller.setIris(ir.id);
                      }}
                      className={`flex flex-col items-center gap-1 border p-1.5 transition-colors ${
                        active ? 'border-[#d1aa68] bg-[#1b1812]' : 'border-[#20242c] bg-[#101217] hover:border-[#49505e]'
                      }`}
                    >
                      <span
                        className="h-5 w-5 border border-white/15"
                        style={{
                          background: `radial-gradient(circle, #060709 0 28%, ${ir.swatch} 34% 78%, #101216 100%)`,
                        }}
                      />
                      <span className="truncate text-[9px] text-[#c2c7cf]">{ir.label.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className={sectionTitle}>ткань и мантия организма</div>
              <div className="grid grid-cols-3 gap-1.5">
                {ORGANISM_LIST.map((org) => {
                  const active = config.organism === org.id;
                  return (
                    <button
                      key={org.id}
                      onMouseEnter={() => preview({ organism: org.id })}
                      onMouseLeave={clearPreview}
                      onClick={() => {
                        clearPreview();
                        controller.setOrganism(org.id);
                      }}
                      className={`flex items-center gap-2 border px-2 py-1.5 transition-colors ${
                        active ? 'border-[#d1aa68] bg-[#1b1812]' : 'border-[#20242c] bg-[#101217] hover:border-[#49505e]'
                      }`}
                    >
                      <span className="h-3.5 w-3.5 shrink-0 border border-white/15" style={{ background: org.swatch }} />
                      <span className="truncate text-[10px] text-[#c2c7cf]">{org.label.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
