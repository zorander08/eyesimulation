import { useState, type ComponentType } from 'react';
import {
  Activity,
  BookmarkPlus,
  Droplets,
  Eye,
  Grid2x2,
  Heart,
  LayoutGrid,
  Moon,
  Palette,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  ANATOMIES,
  ANATOMY_LIST,
  BACKDROPS,
  BEHAVIOR_MODES,
  BUILTIN_PRESETS,
  CELL_FILLS,
  COLOR_MODES,
  CUSTOM_GLYPH_PRESETS,
  EMOTIONS,
  EMOTION_LIST,
  IRIS_LIST,
  LASH_COLOR_LIST,
  ORGANISM_LIST,
  PUPIL_SHAPES,
  RENDER_MODES,
  RENDER_MODE_LIST,
  SKIN_LIST,
} from '../eye/metadata';
import type {
  CustomSkinPreset,
  EyeConfig,
  EyePreset,
  EyeTelemetry,
  InspectorTab,
} from '../eye/types';
import type { EyeController } from '../eye/wasmBridge';
import { EyeThumbnail } from './EyeThumbnail';
import { GazePad } from './GazePad';
import { Accordion, SectionLabel, Segmented, SliderRow, ToggleRow } from './ui';

const TABS: { id: InspectorTab; label: string; en: string; short: string; icon: ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Обзор', en: 'OVERVIEW', short: 'Обзор', icon: LayoutGrid },
  { id: 'anatomy', label: 'Анатомия', en: 'ANATOMY', short: 'Модель', icon: Eye },
  { id: 'rendering', label: 'Рендеринг', en: 'RENDERING', short: 'Рендер', icon: Grid2x2 },
  { id: 'emotions', label: 'Эмоции', en: 'EMOTIONS', short: 'Эмоции', icon: Smile },
  { id: 'appearance', label: 'Внешний вид', en: 'APPEARANCE', short: 'Вид', icon: Palette },
  { id: 'animation', label: 'Анимация', en: 'ANIMATION', short: 'Движ.', icon: Activity },
  { id: 'customization', label: 'Тюнинг', en: 'CUSTOMIZATION', short: 'Тюнинг', icon: SlidersHorizontal },
];

export function Inspector({
  controller,
  config,
  telemetry,
  tab,
  onTabChange,
  userPresets,
  onPresetsChange,
  customSkins,
  onCustomSkinsChange,
  paused,
  onTogglePause,
  onOpenApi,
  onCloseMobile,
  onNotify,
}: {
  controller: EyeController;
  config: EyeConfig;
  telemetry: EyeTelemetry;
  tab: InspectorTab;
  onTabChange: (t: InspectorTab) => void;
  userPresets: EyePreset[];
  onPresetsChange: (list: EyePreset[]) => void;
  customSkins: CustomSkinPreset[];
  onCustomSkinsChange: (list: CustomSkinPreset[]) => void;
  paused: boolean;
  onTogglePause: () => void;
  onOpenApi: () => void;
  onCloseMobile?: () => void;
  onNotify: (msg: string) => void;
}) {
  const [presetName, setPresetName] = useState('');
  const [skinName, setSkinName] = useState('');

  const activeTab = TABS.find((t) => t.id === tab) ?? TABS[0];
  const activeEmotion = EMOTIONS[config.emotion];
  const activeRender = RENDER_MODES[config.renderMode];
  const params = config.anatomyParams[config.anatomy];
  const isHuman = config.anatomy !== 'entity';
  const activeSkinMeta = SKIN_LIST.find((s) => s.id === config.skin) ?? SKIN_LIST[2];
  const isPixel = config.renderMode === 'pixel';

  const renderGroup = isPixel ? 'pixel' : config.renderMode === 'fullcolor-ascii' ? 'fullcolor-ascii' : 'ascii';
  const thumbKey = `${config.iris}-${config.skin}-${config.organism}-${config.colorMode}-${config.skinBrightness.toFixed(2)}-${config.skinHue.toFixed(0)}`;

  return (
    <aside className="flex h-full w-full border-l border-white/[0.075] bg-[#0a0c10]/95 backdrop-blur-xl lg:w-[408px]">
      {/* ======================== MAIN INSPECTOR COLUMN ======================== */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header (exact best-eye visual style) */}
        <header className="flex items-start justify-between border-b border-white/[0.06] px-4 pb-3 pt-4">
          <div>
            <div className="font-mono-raw text-[10px] font-medium uppercase tracking-[0.2em] text-[#d8b87c]">
              {activeTab.en}
            </div>
            <h1 className="mt-0.5 text-[17px] font-semibold leading-tight text-[#f4f0e8]">
              {activeTab.label}
            </h1>
          </div>
          {onCloseMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-lg p-1 text-white/45 hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <span className="mt-1 rounded-md border border-white/[0.07] bg-white/[0.025] px-2 py-0.5 font-mono-raw text-[9.5px] uppercase tracking-[0.12em] text-white/45">
              {ANATOMIES[config.anatomy].label}
            </span>
          )}
        </header>

        {/* Scrollable body */}
        <div
          key={tab}
          className="ui-scroll panel-in flex-1 space-y-3 overflow-y-auto px-4 py-3"
        >
          {/* ---------------------- 1. OVERVIEW ---------------------- */}
          {tab === 'overview' && (
            <>
              <div>
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => onTabChange('anatomy')}
                      className="text-[11px] text-[#d8b87c] hover:text-[#f0d8a8]"
                    >
                      Подробнее →
                    </button>
                  }
                >
                  Анатомический профиль
                </SectionLabel>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {ANATOMY_LIST.map((a) => {
                    const active = config.anatomy === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => controller.setAnatomy(a.id)}
                        className={`group overflow-hidden rounded-xl border text-left transition-all ${
                          active
                            ? 'border-[#d8b87c] bg-[#d8b87c]/[0.09] shadow-[0_0_0_1px_rgba(216,184,124,0.2)]'
                            : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <div className="h-12 w-full overflow-hidden bg-black">
                          <EyeThumbnail
                            controller={controller}
                            anatomy={a.id}
                            emotion="neutral"
                            width={108}
                            height={54}
                            refreshKey={active ? thumbKey : a.id}
                          />
                        </div>
                        <div className="px-2 py-1.5">
                          <div className={`truncate text-[11.5px] font-medium ${active ? 'text-[#f2d69d]' : 'text-[#ece8e1]'}`}>
                            {a.label}
                          </div>
                          <div className="truncate text-[9.5px] text-white/40">{a.short}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Emotion card (exact best-eye design, all 12 emotions!) */}
              <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => onTabChange('emotions')}
                      className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10.5px] text-white/65 hover:border-white/20 hover:text-white"
                    >
                      Все 12
                    </button>
                  }
                >
                  Активная эмоция
                </SectionLabel>
                <div>
                  <div className="flex items-baseline gap-2">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: activeEmotion.accent, boxShadow: `0 0 8px ${activeEmotion.accent}` }}
                    />
                    <span className="text-[14px] font-semibold text-[#f4f0e8]">{activeEmotion.label}</span>
                    <span className="text-[11px] text-white/38">{activeEmotion.en}</span>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-snug text-white/48">{activeEmotion.cue}</p>
                </div>

                <SliderRow
                  label="Интенсивность"
                  value={config.intensity}
                  min={0}
                  max={1}
                  step={0.01}
                  defaultValue={0.9}
                  accent={activeEmotion.accent}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => controller.setIntensity(v)}
                />

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {EMOTION_LIST.map((em) => {
                    const active = config.emotion === em.id;
                    return (
                      <button
                        key={em.id}
                        type="button"
                        onClick={() => controller.setEmotion(em.id)}
                        onMouseEnter={() => controller.setPreview({ emotion: em.id })}
                        onMouseLeave={() => controller.setPreview(null)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-all ${
                          active
                            ? 'border-[#d8b87c] bg-[#d8b87c]/16 text-[#f5dfb0]'
                            : 'border-white/[0.08] bg-white/[0.025] text-white/65 hover:border-white/22 hover:text-white'
                        }`}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: em.accent }}
                        />
                        <span>{em.id === 'strongly-in-love' ? 'Влюблённость ♥' : em.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Render Mode segmented */}
              <div className="space-y-2">
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => onTabChange('rendering')}
                      className="text-[11px] text-[#d8b87c] hover:text-[#f0d8a8]"
                    >
                      9 режимов →
                    </button>
                  }
                >
                  Режим рендеринга
                </SectionLabel>
                <Segmented
                  value={renderGroup}
                  options={[
                    { value: 'ascii', label: 'ASCII' },
                    { value: 'fullcolor-ascii', label: 'Full Color' },
                    { value: 'pixel', label: 'Pixel RGB' },
                  ]}
                  onChange={(v) => {
                    if (v === 'ascii') controller.togglePixelMode(false);
                    else controller.setRenderMode(v);
                  }}
                />
                <div className="flex items-center justify-between text-[11px] text-white/45">
                  <span>Текущий: <span className="text-white/75">{activeRender.label}</span></span>
                  <span className="font-mono-raw text-[10.5px]">
                    {isPixel ? (config.pixelMode === 'hd' ? 'HD RGB' : 'ANSI ▀/▄') : config.cellFill}
                  </span>
                </div>
              </div>

              {/* Gaze & quick actions */}
              <div className="space-y-2">
                <SectionLabel>Взгляд и действия</SectionLabel>
                <Segmented
                  value={
                    config.behavior === 'follow' || config.behavior === 'auto' || config.behavior === 'stare'
                      ? config.behavior
                      : 'follow'
                  }
                  options={[
                    { value: 'follow', label: 'Курсор' },
                    { value: 'auto', label: 'Автономно' },
                    { value: 'stare', label: 'В глаза' },
                  ]}
                  onChange={(v) => controller.setBehavior(v)}
                />
                <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => controller.blink()}
                    className="flex flex-col items-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.025] py-2 text-[10px] text-white/65 hover:border-white/20 hover:text-white"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#d8b87c]" />
                    <span>Моргнуть</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => controller.doubleBlink()}
                    className="flex flex-col items-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.025] py-2 text-[10px] text-white/65 hover:border-white/20 hover:text-white"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#d8b87c]" />
                    <span>Двойное</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => controller.startle()}
                    className="flex flex-col items-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.025] py-2 text-[10px] text-white/65 hover:border-white/20 hover:text-white"
                  >
                    <Zap className="h-3.5 w-3.5 text-amber-300" />
                    <span>Испуг</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => controller.triggerTear()}
                    className="flex flex-col items-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.025] py-2 text-[10px] text-white/65 hover:border-white/20 hover:text-white"
                  >
                    <Droplets className="h-3.5 w-3.5 text-sky-300" />
                    <span>Слеза</span>
                  </button>
                </div>
              </div>

              {/* Compact telemetry */}
              <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/[0.06] bg-black/35 p-2.5 font-mono-raw text-[10px]">
                <div>
                  <div className="text-white/35">ЗРАЧОК</div>
                  <div className="mt-0.5 text-white/80">{telemetry.pupilMm.toFixed(1)} мм</div>
                </div>
                <div>
                  <div className="text-white/35">ФОРМА</div>
                  <div className="mt-0.5 truncate text-white/80">{telemetry.pupilShape}</div>
                </div>
                <div>
                  <div className="text-white/35">RUST FPS</div>
                  <div className="mt-0.5 text-[#e6c992]">{telemetry.fps} · {telemetry.frameMs.toFixed(1)}ms</div>
                </div>
              </div>
            </>
          )}

          {/* ---------------------- 2. ANATOMY ---------------------- */}
          {tab === 'anatomy' && (
            <>
              <div className="space-y-2.5">
                {ANATOMY_LIST.map((a) => {
                  const active = config.anatomy === a.id;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => controller.setAnatomy(a.id)}
                      className={`w-full overflow-hidden rounded-2xl border text-left transition-all ${
                        active
                          ? 'border-[#d8b87c] bg-[#d8b87c]/[0.08]'
                          : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20'
                      }`}
                    >
                      <div className="flex gap-3 p-3">
                        <div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-white/[0.08] bg-black">
                          <EyeThumbnail
                            controller={controller}
                            anatomy={a.id}
                            emotion="neutral"
                            width={144}
                            height={96}
                            refreshKey={active ? thumbKey : a.id}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-semibold text-[#f4f0e8]">{a.label}</span>
                            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono-raw text-[9px] text-white/50">
                              {a.source}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-[#d8b87c]/85">{a.en}</div>
                          <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-white/50">{a.desc}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1 border-t border-white/[0.05] px-3 py-1.5">
                        {a.traits.map((tr) => (
                          <span key={tr} className="rounded-md bg-white/[0.04] px-1.5 py-0.5 text-[9.5px] text-white/55">
                            {tr}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5">
                <ToggleRow
                  label="Синхронизировать образ профиля"
                  hint="Автоматически подставлять фирменную радужку и кожу/мантию"
                  checked={config.syncAnatomyLook}
                  onChange={(v) => controller.setConfig({ syncAnatomyLook: v }, true)}
                />
              </div>

              <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => controller.resetAnatomy(config.anatomy)}
                      className="flex items-center gap-1 text-[10.5px] text-white/50 hover:text-[#d8b87c]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Сброс</span>
                    </button>
                  }
                >
                  Быстрая геометрия ({ANATOMIES[config.anatomy].label})
                </SectionLabel>
                <SliderRow label="Ширина разреза" value={params.eyeWidth} min={0.78} max={1.25} defaultValue={1.0} onChange={(v) => controller.setAnatomyParams({ eyeWidth: v })} />
                <SliderRow label="Раскрытие век" value={params.eyeOpenness} min={0.65} max={1.35} defaultValue={1.0} onChange={(v) => controller.setAnatomyParams({ eyeOpenness: v })} />
                <SliderRow label="Наклон уголка (tilt)" value={params.canthalTilt} min={-0.18} max={0.26} onChange={(v) => controller.setAnatomyParams({ canthalTilt: v })} />
                <SliderRow label="Размер радужки" value={params.irisSize} min={0.75} max={1.28} onChange={(v) => controller.setAnatomyParams({ irisSize: v })} />
              </div>
            </>
          )}

          {/* ---------------------- 3. RENDERING ---------------------- */}
          {tab === 'rendering' && (
            <>
              <div className="space-y-1.5">
                <SectionLabel>Методы отображения</SectionLabel>
                <div className="space-y-1.5 pt-1">
                  {RENDER_MODE_LIST.map((m) => {
                    const active = config.renderMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => controller.setRenderMode(m.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all ${
                          active
                            ? 'border-[#d8b87c] bg-[#d8b87c]/12'
                            : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-[12px] font-medium ${active ? 'text-[#f4dca6]' : 'text-[#eae6de]'}`}>
                              {m.label}
                            </span>
                            {m.badge && (
                              <span className="rounded bg-white/[0.08] px-1 py-0.2 font-mono-raw text-[9px] text-[#d8b87c]">
                                {m.badge}
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[10.5px] text-white/42">{m.desc}</div>
                        </div>
                        <span className="hidden max-w-[78px] shrink-0 truncate font-mono-raw text-[9.5px] text-white/35 sm:block">
                          {m.sample}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {isPixel ? (
                <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                  <SectionLabel>Параметры Pixel RGB</SectionLabel>
                  <Segmented
                    value={config.pixelMode}
                    options={[
                      { value: 'hd', label: 'HD TrueColor' },
                      { value: 'halfblock', label: 'Полублоки ▀/▄' },
                    ]}
                    onChange={(v) => controller.setConfig({ pixelMode: v }, true)}
                  />
                  <ToggleRow
                    label="Сглаживание пикселей"
                    checked={config.pixelSmoothing}
                    onChange={(v) => controller.setConfig({ pixelSmoothing: v }, true)}
                  />
                  <ToggleRow
                    label="Пиксельная сетка"
                    checked={config.pixelGrid}
                    onChange={(v) => controller.setConfig({ pixelGrid: v }, true)}
                  />
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                  <SectionLabel>Заливка ячеек ASCII</SectionLabel>
                  <Segmented
                    value={config.cellFill}
                    options={CELL_FILLS.map((f) => ({ value: f.id, label: f.label, hint: f.desc }))}
                    onChange={(v) => controller.setConfig({ cellFill: v }, true)}
                  />
                </div>
              )}

              {config.renderMode === 'custom' && (
                <div className="space-y-2.5 rounded-xl border border-[#d8b87c]/30 bg-[#d8b87c]/[0.04] p-3.5">
                  <SectionLabel>Пользовательские символы</SectionLabel>
                  <input
                    value={config.customGlyphs}
                    onChange={(e) => controller.setConfig({ customGlyphs: e.target.value }, true)}
                    className="w-full rounded-lg border border-white/[0.1] bg-black/50 px-2.5 py-1.5 font-mono-raw text-[12px] text-[#f2eee7] focus:border-[#d8b87c] focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1">
                    {CUSTOM_GLYPH_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => controller.setConfig({ customGlyphs: p.glyphs }, true)}
                        className="rounded-md border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-white/60 hover:text-white"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <ToggleRow label="Автосортировка по плотности" checked={config.customGlyphsAutoSort} onChange={(v) => controller.setConfig({ customGlyphsAutoSort: v }, true)} />
                  <ToggleRow label="Инвертировать шкалу" checked={config.customGlyphsInvert} onChange={(v) => controller.setConfig({ customGlyphsInvert: v }, true)} />
                  <ToggleRow label="Направленные контуры" checked={config.customGlyphsContours} onChange={(v) => controller.setConfig({ customGlyphsContours: v }, true)} />
                </div>
              )}

              <div className="space-y-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <SectionLabel>Цветовая система</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {COLOR_MODES.map((cm) => {
                    const active = config.colorMode === cm.id;
                    return (
                      <button
                        key={cm.id}
                        type="button"
                        onClick={() => controller.setColorMode(cm.id)}
                        className={`rounded-lg border p-2 text-left transition-all ${
                          active
                            ? 'border-[#d8b87c] bg-[#d8b87c]/12'
                            : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <div className="mb-1.5 flex h-1.5 overflow-hidden rounded-full">
                          {cm.stops.map((s, idx) => (
                            <span key={idx} className="flex-1" style={{ backgroundColor: s }} />
                          ))}
                        </div>
                        <div className="truncate text-[11px] font-medium text-[#ece8e1]">{cm.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <SectionLabel>Фон и детализация</SectionLabel>
                <div className="grid grid-cols-7 gap-1">
                  {BACKDROPS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      title={b.label}
                      onClick={() => controller.setConfig({ backdrop: b.id }, true)}
                      className={`h-7 rounded-lg border transition-transform ${
                        config.backdrop === b.id ? 'scale-105 border-[#d8b87c]' : 'border-white/15 hover:scale-105'
                      }`}
                      style={{ backgroundColor: b.swatch }}
                    />
                  ))}
                </div>
                <SliderRow
                  label="Плотность сетки"
                  value={config.density}
                  min={0.55}
                  max={1.55}
                  defaultValue={1.08}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => controller.setConfig({ density: v }, true)}
                />
                <SliderRow
                  label="Детализация текстур"
                  value={config.detail}
                  min={0.25}
                  max={1.5}
                  defaultValue={1.0}
                  onChange={(v) => controller.setConfig({ detail: v }, true)}
                />
                <SliderRow
                  label="Масштаб (Zoom)"
                  value={config.zoom}
                  min={0.65}
                  max={1.9}
                  defaultValue={1.0}
                  format={(v) => `${v.toFixed(2)}×`}
                  onChange={(v) => controller.setConfig({ zoom: v }, true)}
                />
              </div>
            </>
          )}

          {/* ---------------------- 4. EMOTIONS & PUPIL MECHANICS ---------------------- */}
          {tab === 'emotions' && (
            <>
              <div className="space-y-2">
                <SectionLabel>12 эмоциональных состояний</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {EMOTION_LIST.map((em) => {
                    const active = config.emotion === em.id;
                    return (
                      <button
                        key={em.id}
                        type="button"
                        onClick={() => controller.setEmotion(em.id)}
                        onMouseEnter={() => controller.setPreview({ emotion: em.id })}
                        onMouseLeave={() => controller.setPreview(null)}
                        className={`rounded-xl border p-2.5 text-left transition-all ${
                          active
                            ? 'border-[#d8b87c] bg-[#d8b87c]/14'
                            : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: em.accent }} />
                            <span className="truncate text-[11.5px] font-medium text-[#f0ece4]">{em.label}</span>
                          </div>
                          {em.badge && <span className="text-[11px] text-pink-400">{em.badge}</span>}
                        </div>
                        <div className="mt-0.5 truncate text-[9.5px] text-white/38">{em.en}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <SliderRow
                  label="Интенсивность эмоции"
                  value={config.intensity}
                  min={0}
                  max={1}
                  defaultValue={0.9}
                  accent={activeEmotion.accent}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => controller.setIntensity(v)}
                />
                <ToggleRow
                  label="Автовозврат в Neutral"
                  hint="Мягкое затухание эмоции через ~9 секунд"
                  checked={config.autoReturn}
                  onChange={(v) => controller.setConfig({ autoReturn: v }, true)}
                />
              </div>

              {/* Rage vertical cat-slit controls */}
              <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                <SectionLabel>Ярость · Вертикальный зрачок</SectionLabel>
                <ToggleRow
                  label="Кошачья щель при Rage"
                  hint="Реальная геометрия щели для Masculine, Feminine и Entity"
                  checked={config.rageSlitEnabled}
                  onChange={(v) => controller.setPupil({ rageSlitEnabled: v })}
                />
                <SliderRow
                  label="Сила сужения щели"
                  value={config.rageSlitStrength}
                  min={0}
                  max={1.25}
                  defaultValue={1.0}
                  accent="#e05344"
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => controller.setPupil({ rageSlitStrength: v })}
                />
              </div>

              {/* Love / Affection dramatic dilation controls */}
              <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                <SectionLabel>Привязанность · Расширение зрачка</SectionLabel>
                <SliderRow
                  label="Макс. размер зрачка"
                  value={config.loveDilation}
                  min={0.5}
                  max={0.94}
                  defaultValue={0.84}
                  accent="#f0b88a"
                  format={(v) => `${Math.round(v * 100)}% радужки`}
                  onChange={(v) => controller.setPupil({ loveDilation: v })}
                />
                <SliderRow
                  label="Интенсивность расширения"
                  value={config.loveIntensity}
                  min={0}
                  max={1.5}
                  defaultValue={1.0}
                  accent="#f0b88a"
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => controller.setPupil({ loveIntensity: v })}
                />
              </div>

              {/* Strongly in Love — Heart-Shaped Pupil controls */}
              <div className="space-y-2.5 rounded-xl border border-pink-400/25 bg-pink-500/[0.04] p-3.5">
                <div className="flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-[0.14em] text-pink-300">
                  <Heart className="h-3 w-3 fill-pink-400 text-pink-400" />
                  <span>Зрачок-сердечко · Strongly in Love</span>
                </div>
                <ToggleRow
                  label="Включить сердцевидный зрачок"
                  hint="Геометрическая форма внутри радужки во всех рендерерах"
                  checked={config.heartEnabled}
                  onChange={(v) => controller.setHeart({ enabled: v })}
                />
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-[#d7d3cb]">Цвет сердца</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={config.heartColor}
                      onChange={(e) => controller.setHeart({ color: e.target.value })}
                      className="h-6 w-8 cursor-pointer rounded border border-white/20 bg-transparent"
                    />
                    <span className="font-mono-raw text-[10.5px] text-white/55">{config.heartColor}</span>
                  </div>
                </div>
                <SliderRow label="Размер сердца" value={config.heartSize} min={0.25} max={0.82} defaultValue={0.56} accent={config.heartColor} onChange={(v) => controller.setHeart({ size: v })} />
                <SliderRow label="Интенсивность цвета" value={config.heartIntensity} min={0} max={1.5} defaultValue={1.0} accent={config.heartColor} onChange={(v) => controller.setHeart({ intensity: v })} />
                <SliderRow label="Свечение" value={config.heartGlow} min={0} max={1.5} defaultValue={0.88} accent={config.heartColor} onChange={(v) => controller.setHeart({ glow: v })} />
                <SliderRow label="Скорость пульсации" value={config.heartPulseSpeed} min={0.2} max={5.0} defaultValue={1.6} accent={config.heartColor} format={(v) => `${v.toFixed(1)} Гц`} onChange={(v) => controller.setHeart({ pulseSpeed: v })} />
                <SliderRow label="Выраженность пульсации" value={config.heartPulseAmp} min={0} max={0.35} defaultValue={0.1} accent={config.heartColor} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => controller.setHeart({ pulseAmp: v })} />
              </div>

              <div className="space-y-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <SectionLabel>Принудительная форма зрачка</SectionLabel>
                <div className="grid grid-cols-3 gap-1">
                  {PUPIL_SHAPES.map((ps) => (
                    <button
                      key={ps.id}
                      type="button"
                      onClick={() => controller.setPupil({ shape: ps.id })}
                      className={`rounded-lg border py-1.5 text-[11px] transition-all ${
                        params.pupilShape === ps.id
                          ? 'border-[#d8b87c] bg-[#d8b87c] font-medium text-[#141009]'
                          : 'border-white/[0.07] bg-white/[0.02] text-white/65 hover:text-white'
                      }`}
                    >
                      {ps.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ---------------------- 5. APPEARANCE & SKIN SYSTEM ---------------------- */}
          {tab === 'appearance' && (
            <>
              {isHuman ? (
                <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                  <SectionLabel
                    action={<span className="text-[10.5px] text-white/55">{activeSkinMeta.label}</span>}
                  >
                    Цвет кожи (15 оттенков)
                  </SectionLabel>
                  <div className="grid grid-cols-5 gap-1.5">
                    {SKIN_LIST.map((sk) => {
                      const active = config.skin === sk.id;
                      return (
                        <button
                          key={sk.id}
                          type="button"
                          title={sk.label}
                          onClick={() => controller.setSkin(sk.id)}
                          onMouseEnter={() => controller.setPreview({ skin: sk.id, skinHue: 0, skinBrightness: 1, skinSaturation: 1, skinTemp: 0 })}
                          onMouseLeave={() => controller.setPreview(null)}
                          className={`group flex flex-col items-center gap-1 rounded-lg border p-1 transition-all ${
                            active
                              ? 'border-[#d8b87c] bg-[#d8b87c]/14'
                              : 'border-white/[0.07] bg-white/[0.015] hover:border-white/25'
                          }`}
                        >
                          <span
                            className="h-6 w-full rounded-md border border-white/20"
                            style={{ backgroundColor: sk.swatch }}
                          />
                          <span className="w-full truncate text-center text-[8.5px] text-white/55 group-hover:text-white">
                            {sk.short}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-white/38">
                    От фарфорово-белого до глубокого и стилизованного чёрного. Склера, радужка и зрачок не окрашиваются.
                  </p>

                  <div className="space-y-2 border-t border-white/[0.06] pt-2.5">
                    <SliderRow label="Оттенок (Hue)" value={config.skinHue} min={-180} max={180} step={1} defaultValue={0} format={(v) => `${Math.round(v)}°`} onChange={(v) => controller.setSkinGrade({ hue: v })} />
                    <SliderRow label="Яркость кожи" value={config.skinBrightness} min={0.35} max={1.65} defaultValue={1.0} onChange={(v) => controller.setSkinGrade({ brightness: v })} />
                    <SliderRow label="Насыщенность" value={config.skinSaturation} min={0} max={1.8} defaultValue={1.0} onChange={(v) => controller.setSkinGrade({ saturation: v })} />
                    <SliderRow label="Температура (хол ↔ тёпл)" value={config.skinTemp} min={-1} max={1} defaultValue={0} onChange={(v) => controller.setSkinGrade({ temp: v })} />
                  </div>

                  {/* Save custom skin */}
                  <div className="flex gap-1.5 border-t border-white/[0.06] pt-2.5">
                    <input
                      value={skinName}
                      onChange={(e) => setSkinName(e.target.value)}
                      placeholder="Имя своего оттенка..."
                      className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-black/45 px-2.5 py-1 text-[11px] text-white placeholder:text-white/30 focus:border-[#d8b87c] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onCustomSkinsChange(controller.saveCustomSkin(skinName, activeSkinMeta.swatch));
                        setSkinName('');
                        onNotify('Оттенок кожи сохранён');
                      }}
                      className="flex items-center gap-1 rounded-lg bg-[#d8b87c] px-2.5 py-1 text-[11px] font-medium text-[#141009] hover:bg-[#e5c88e]"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      <span>Сохранить</span>
                    </button>
                  </div>
                  {customSkins.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {customSkins.map((cs) => (
                        <div key={cs.id} className="flex items-center gap-1 rounded-full border border-white/[0.1] bg-white/[0.03] pl-1.5 pr-1 py-0.5 text-[10px]">
                          <button
                            type="button"
                            onClick={() => controller.setConfig({ skin: cs.skin, skinHue: cs.skinHue, skinBrightness: cs.skinBrightness, skinSaturation: cs.skinSaturation, skinTemp: cs.skinTemp }, true)}
                            className="flex items-center gap-1 text-white/75 hover:text-white"
                          >
                            <span className="h-2.5 w-2.5 rounded-full border border-white/25" style={{ backgroundColor: cs.swatch }} />
                            <span>{cs.name}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onCustomSkinsChange(controller.deleteCustomSkin(cs.id))}
                            className="text-white/30 hover:text-rose-400"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                  <SectionLabel>Органическая мантия Entity</SectionLabel>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ORGANISM_LIST.map((org) => (
                      <button
                        key={org.id}
                        type="button"
                        onClick={() => controller.setOrganism(org.id)}
                        className={`flex items-center gap-2 rounded-lg border p-2 text-left transition-all ${
                          config.organism === org.id ? 'border-[#d8b87c] bg-[#d8b87c]/14' : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <span className="h-4 w-4 shrink-0 rounded-full border border-white/20" style={{ backgroundColor: org.swatch }} />
                        <span className="truncate text-[10.5px] text-[#eae6de]">{org.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Iris palette */}
              <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                <SectionLabel>Радужка ({IRIS_LIST.length})</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {IRIS_LIST.map((ir) => {
                    const active = config.iris === ir.id;
                    return (
                      <button
                        key={ir.id}
                        type="button"
                        onClick={() => controller.setIris(ir.id)}
                        onMouseEnter={() => controller.setPreview({ iris: ir.id })}
                        onMouseLeave={() => controller.setPreview(null)}
                        className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-all ${
                          active ? 'border-[#d8b87c] bg-[#d8b87c]/14' : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <span
                          className="h-4 w-4 shrink-0 rounded-full border border-white/25"
                          style={{ background: `radial-gradient(circle at 60% 70%, ${ir.swatchAlt}, ${ir.swatch} 58%, #0a0c12)` }}
                        />
                        <span className="truncate text-[11px] text-[#eae6de]">{ir.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {isHuman && (
                <div className="space-y-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                  <SectionLabel>Цвет ресниц</SectionLabel>
                  <div className="grid grid-cols-6 gap-1.5">
                    {LASH_COLOR_LIST.map((lc) => (
                      <button
                        key={lc.id}
                        type="button"
                        title={lc.label}
                        onClick={() => controller.setConfig({ lashColor: lc.id }, true)}
                        className={`h-7 rounded-lg border ${
                          config.lashColor === lc.id ? 'border-[#d8b87c] ring-1 ring-[#d8b87c]/40' : 'border-white/15'
                        }`}
                        style={{ backgroundColor: lc.swatch }}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <SectionLabel>Освещение и цветокоррекция</SectionLabel>
                <SliderRow label="Свет (рефлекс зрачка)" value={config.light} min={0} max={1} defaultValue={0.58} onChange={(v) => controller.setConfig({ light: v }, true)} />
                <SliderRow label="Блики и влажность" value={config.reflections} min={0} max={1.8} defaultValue={1.0} onChange={(v) => controller.setConfig({ reflections: v }, true)} />
                <SliderRow label="Яркость" value={config.brightness} min={0.55} max={1.5} defaultValue={1.0} onChange={(v) => controller.setConfig({ brightness: v }, true)} />
                <SliderRow label="Контраст" value={config.contrast} min={0.6} max={1.6} defaultValue={1.0} onChange={(v) => controller.setConfig({ contrast: v }, true)} />
                <SliderRow label="Насыщенность" value={config.saturation} min={0} max={1.8} defaultValue={1.0} onChange={(v) => controller.setConfig({ saturation: v }, true)} />
              </div>
            </>
          )}

          {/* ---------------------- 6. ANIMATION & GAZE ---------------------- */}
          {tab === 'animation' && (
            <>
              <div className="space-y-2">
                <SectionLabel>Режим поведения</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {BEHAVIOR_MODES.map((bm) => (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() => controller.setBehavior(bm.id)}
                      className={`rounded-xl border p-2.5 text-left transition-all ${
                        config.behavior === bm.id
                          ? 'border-[#d8b87c] bg-[#d8b87c]/14'
                          : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                      }`}
                    >
                      <div className="text-[11.5px] font-medium text-[#f0ece4]">{bm.label}</div>
                      <div className="mt-0.5 line-clamp-1 text-[9.5px] text-white/40">{bm.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <SectionLabel>Ручное наведение взгляда</SectionLabel>
                <GazePad
                  yaw={telemetry.yaw}
                  pitch={telemetry.pitch}
                  onChange={(y, p) => controller.setManualGaze(y, p)}
                />
              </div>

              <div className="space-y-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <SectionLabel>Динамика и микродвижения</SectionLabel>
                <SliderRow label="Скорость симуляции" value={config.speed} min={0.2} max={2.5} defaultValue={1.0} format={(v) => `${v.toFixed(1)}×`} onChange={(v) => controller.setConfig({ speed: v }, true)} />
                <SliderRow label="Частота моргания" value={config.blinkRate} min={0} max={3.0} defaultValue={1.0} format={(v) => `${v.toFixed(1)}×`} onChange={(v) => controller.setConfig({ blinkRate: v }, true)} />
                <SliderRow label="Органика / микросаккады" value={config.organicity} min={0} max={1.4} defaultValue={0.78} onChange={(v) => controller.setConfig({ organicity: v }, true)} />
                <SliderRow label="Плавность переходов" value={config.smoothness} min={0.3} max={2.2} defaultValue={1.0} onChange={(v) => controller.setConfig({ smoothness: v }, true)} />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onTogglePause}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] py-2 text-[12px] text-[#f0ece4] hover:border-[#d8b87c]/45"
                >
                  {paused ? <Play className="h-3.5 w-3.5 text-[#d8b87c]" /> : <Pause className="h-3.5 w-3.5 text-[#d8b87c]" />}
                  <span>{paused ? 'Продолжить' : 'Пауза'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => controller.setEmotion(config.emotion === 'dream' ? 'neutral' : 'dream')}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] py-2 text-[12px] text-[#f0ece4] hover:border-[#d8b87c]/45"
                >
                  <Moon className="h-3.5 w-3.5 text-indigo-300" />
                  <span>{config.emotion === 'dream' ? 'Разбудить' : 'Сон REM'}</span>
                </button>
              </div>
            </>
          )}

          {/* ---------------------- 7. CUSTOMIZATION & PRESETS ---------------------- */}
          {tab === 'customization' && (
            <>
              <div className="space-y-2.5">
                <SectionLabel>Фирменные пресеты</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {BUILTIN_PRESETS.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => controller.applyPreset(pr)}
                      className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5 text-left transition-all hover:border-[#d8b87c]/45"
                    >
                      <div className="mb-1 flex items-center gap-1.5">
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/25"
                          style={{ background: `linear-gradient(135deg, ${pr.swatch[0]}, ${pr.swatch[1]})` }}
                        />
                        <span className="truncate text-[11.5px] font-medium text-[#f0ece4]">{pr.name}</span>
                      </div>
                      <div className="truncate text-[9.5px] text-white/40">{pr.subtitle}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <SectionLabel>Мои пресеты</SectionLabel>
                <div className="flex gap-1.5">
                  <input
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Название образа..."
                    className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-black/45 px-2.5 py-1.5 text-[11.5px] text-white placeholder:text-white/30 focus:border-[#d8b87c] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onPresetsChange(controller.savePreset(presetName));
                      setPresetName('');
                      onNotify('Пресет сохранён');
                    }}
                    className="rounded-lg bg-[#d8b87c] px-3 py-1.5 text-[11.5px] font-medium text-[#141009] hover:bg-[#e5c88e]"
                  >
                    Сохранить
                  </button>
                </div>
                {userPresets.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {userPresets.map((up) => (
                      <div key={up.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-black/30 px-2.5 py-1.5">
                        <button
                          type="button"
                          onClick={() => controller.applyPreset(up)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate text-[11.5px] text-[#f0ece4] hover:text-[#f2d69d]">{up.name}</div>
                          <div className="truncate text-[9.5px] text-white/35">{up.subtitle}</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPresetsChange(controller.deletePreset(up.id))}
                          className="p-1 text-white/30 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <Accordion title="Веки и радужка" subtitle="Тонкая подстройка анатомии" defaultOpen>
                <SliderRow label="Высота складки века" value={params.creaseHeight} min={0.4} max={1.6} onChange={(v) => controller.setAnatomyParams({ creaseHeight: v })} />
                <SliderRow label="Нависание (hooding)" value={params.hooding} min={0} max={1.4} onChange={(v) => controller.setAnatomyParams({ hooding: v })} />
                <SliderRow label="Овал радужки" value={params.irisOval} min={0.9} max={1.2} onChange={(v) => controller.setAnatomyParams({ irisOval: v })} />
                <SliderRow label="Свечение радужки" value={params.irisGlow} min={0} max={1.85} onChange={(v) => controller.setAnatomyParams({ irisGlow: v })} />
                <SliderRow label="Лимбальное кольцо" value={params.limbalStrength} min={0.2} max={1.8} onChange={(v) => controller.setAnatomyParams({ limbalStrength: v })} />
                <SliderRow label="Капилляры склеры" value={params.veinAmount} min={0} max={1.6} onChange={(v) => controller.setAnatomyParams({ veinAmount: v })} />
                <SliderRow label="Множитель зрачка" value={config.pupilScale} min={0.45} max={1.8} defaultValue={1.0} onChange={(v) => controller.setPupil({ scale: v })} />
              </Accordion>

              {isHuman ? (
                <Accordion title="Ресницы и брови" subtitle="Длина, густота, стрелка">
                  <SliderRow label="Длина ресниц" value={params.lashLength} min={0} max={1.8} onChange={(v) => controller.setAnatomyParams({ lashLength: v })} />
                  <SliderRow label="Густота ресниц" value={params.lashDensity} min={0} max={1.6} onChange={(v) => controller.setAnatomyParams({ lashDensity: v })} />
                  <SliderRow label="Изгиб ресниц" value={params.lashCurl} min={0} max={1.7} onChange={(v) => controller.setAnatomyParams({ lashCurl: v })} />
                  <SliderRow label="Подводка / стрелка" value={params.eyelinerWeight} min={0} max={1.6} onChange={(v) => controller.setAnatomyParams({ eyelinerWeight: v })} />
                  <ToggleRow label="Показывать бровь" checked={params.browVisible} onChange={(v) => controller.setAnatomyParams({ browVisible: v })} />
                  <SliderRow label="Выраженность брови" value={params.browStrength} min={0} max={1.4} onChange={(v) => controller.setAnatomyParams({ browStrength: v })} />
                  <SliderRow label="Изгиб брови" value={params.browArch} min={-0.35} max={0.55} onChange={(v) => controller.setAnatomyParams({ browArch: v })} />
                  <SliderRow label="Толщина брови" value={params.browThickness} min={0.4} max={1.6} onChange={(v) => controller.setAnatomyParams({ browThickness: v })} />
                </Accordion>
              ) : (
                <Accordion title="Органика Entity" subtitle="Нити, споры и складки мантии">
                  <ToggleRow label="Био-нити и реснички" checked={config.showFilaments} onChange={(v) => controller.setConfig({ showFilaments: v }, true)} />
                  <ToggleRow label="Дрейфующие споры" checked={config.showSpores} onChange={(v) => controller.setConfig({ showSpores: v }, true)} />
                  <SliderRow label="Длина био-нитей" value={params.filamentLength} min={0.2} max={1.7} onChange={(v) => controller.setAnatomyParams({ filamentLength: v })} />
                  <SliderRow label="Глубина складок" value={params.mantlePleats} min={0.15} max={1.7} onChange={(v) => controller.setAnatomyParams({ mantlePleats: v })} />
                </Accordion>
              )}

              <button
                type="button"
                onClick={() => {
                  controller.reset();
                  onNotify('Все настройки сброшены');
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.025] py-2 text-[11.5px] text-white/65 hover:border-rose-400/40 hover:text-rose-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Сбросить все настройки</span>
              </button>
            </>
          )}
        </div>

        {/* Footer (exact best-eye bottom strip) */}
        <footer className="flex items-center justify-between border-t border-white/[0.06] px-4 py-2 text-[10.5px] text-white/38">
          <span>Автосохранение активно</span>
          <button
            type="button"
            onClick={onOpenApi}
            className="font-mono-raw text-white/50 transition-colors hover:text-[#d8b87c]"
          >
            &lt;/&gt; API v4.0
          </button>
        </footer>
      </div>

      {/* ======================== FAR-RIGHT VERTICAL ICON RAIL (exact best-eye!) ======================== */}
      <nav
        aria-label="Разделы панели"
        className="flex w-[62px] shrink-0 flex-col items-center gap-1 border-l border-white/[0.06] bg-[#08090d] px-1.5 py-2.5"
      >
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              title={t.label}
              className={`relative flex w-full flex-col items-center gap-1 rounded-xl py-2 transition-all ${
                active
                  ? 'bg-[#d8b87c]/14 text-[#e8ca8e]'
                  : 'text-white/42 hover:bg-white/[0.04] hover:text-white/80'
              }`}
            >
              {active && (
                <span className="absolute -left-[7px] top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-[#d8b87c]" />
              )}
              <Icon className="h-4 w-4" />
              <span className="text-[9.5px] leading-none">{t.short}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
