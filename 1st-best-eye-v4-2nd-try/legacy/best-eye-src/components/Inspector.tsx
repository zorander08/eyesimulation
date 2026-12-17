import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookmarkPlus,
  Check,
  Code2,
  Download,
  Droplets,
  Eye,
  Grid3x3,
  LayoutGrid,
  Palette,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  ANATOMIES,
  ANATOMY_LIST,
  BACKDROP_LIST,
  BEHAVIOR_MODES,
  BUILTIN_PRESETS,
  CELL_FILLS,
  COLOR_MODE_LIST,
  compileCustomRamp,
  CUSTOM_GLYPH_PRESETS,
  DEFAULT_ANATOMY_PARAMS,
  DEFAULT_CONFIG,
  EMOTION_LIST,
  EMOTIONS,
  IRIS_LIST,
  IRISES,
  LASH_COLOR_LIST,
  ORGANISM_LIST,
  RENDER_MODE_LIST,
  RENDER_MODES,
  SKIN_LIST,
  type AnatomyId,
  type EyeConfig,
  type EyeController,
  type EyePreset,
  type EyeTelemetry,
  type InspectorTab,
  type PupilShapeMode,
  type RenderModeId,
} from '../eye';
import { EyeThumbnail } from './EyeThumbnail';
import { GazePad } from './GazePad';
import { Accordion, SectionLabel, Segmented, SliderRow, ToggleRow } from './ui';

interface InspectorProps {
  controller: EyeController;
  config: EyeConfig;
  telemetry: EyeTelemetry;
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  userPresets: EyePreset[];
  onPresetsChange: (presets: EyePreset[]) => void;
  paused: boolean;
  onTogglePause: () => void;
  onOpenApi: () => void;
  onCloseMobile?: () => void;
  onNotify: (msg: string) => void;
}

const NAV_ITEMS: { id: InspectorTab; label: string; short: string; en: string; icon: typeof Eye }[] = [
  { id: 'overview', label: 'Обзор', short: 'Обзор', en: 'OVERVIEW', icon: LayoutGrid },
  { id: 'anatomy', label: 'Анатомия', short: 'Модель', en: 'ANATOMY', icon: Eye },
  { id: 'rendering', label: 'Рендеринг', short: 'Рендер', en: 'RENDERING', icon: Grid3x3 },
  { id: 'emotions', label: 'Эмоции', short: 'Эмоции', en: 'EMOTIONS', icon: Sparkles },
  { id: 'appearance', label: 'Внешний вид', short: 'Вид', en: 'APPEARANCE', icon: Palette },
  { id: 'animation', label: 'Анимация', short: 'Движ.', en: 'ANIMATION', icon: Activity },
  { id: 'customization', label: 'Кастомизация', short: 'Тюнинг', en: 'CUSTOMIZATION', icon: SlidersHorizontal },
];

const ENTITY_PUPIL_SHAPES: { value: PupilShapeMode; label: string }[] = [
  { value: 'auto', label: 'Авто' },
  { value: 'ovoid', label: 'Овоид' },
  { value: 'slit', label: 'Щель' },
  { value: 'w-bar', label: 'W-форма' },
  { value: 'diamond', label: 'Ромб' },
  { value: 'round', label: 'Круг' },
];

const HUMAN_PUPIL_SHAPES: { value: PupilShapeMode; label: string }[] = [
  { value: 'round', label: 'Круглый' },
  { value: 'expressive', label: 'Живой' },
  { value: 'ovoid', label: 'Овоид' },
  { value: 'diamond', label: 'Ромб' },
  { value: 'slit', label: 'Щель' },
];

function makeAnatomyPreviewConfig(id: AnatomyId, base: EyeConfig): EyeConfig {
  const meta = ANATOMIES[id];
  const isCurrent = base.anatomy === id;
  return {
    ...DEFAULT_CONFIG,
    anatomy: id,
    anatomyParams: base.anatomyParams,
    emotion: 'neutral',
    renderMode: 'pixel',
    pixelMode: 'halfblock',
    pixelSmoothing: true,
    pixelGrid: false,
    colorMode: 'truecolor',
    backdrop: 'studio-halo',
    iris: isCurrent ? base.iris : meta.defaultIris,
    organism: isCurrent ? base.organism : meta.defaultOrganism,
    skin: isCurrent ? base.skin : meta.defaultSkin,
    lashColor: isCurrent ? base.lashColor : meta.defaultLashColor,
    showFilaments: true,
    showSpores: false,
    light: 0.62,
  };
}

export function Inspector({
  controller,
  config,
  telemetry,
  tab,
  onTabChange,
  userPresets,
  onPresetsChange,
  paused,
  onTogglePause,
  onOpenApi,
  onCloseMobile,
  onNotify,
}: InspectorProps) {
  const [hoverPreview, setHoverPreview] = useState(true);
  const [presetName, setPresetName] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeNav = NAV_ITEMS.find((n) => n.id === tab) ?? NAV_ITEMS[0];
  const activeAnatomy = ANATOMIES[config.anatomy];
  const activeEmotion = EMOTIONS[config.emotion];
  const activeRender = RENDER_MODES[config.renderMode];
  const params = config.anatomyParams[config.anatomy];
  const defaultParams = DEFAULT_ANATOMY_PARAMS[config.anatomy];
  const isEntity = config.anatomy === 'entity';
  const isPixel = config.renderMode === 'pixel';

  const compiledCustom = useMemo(
    () => compileCustomRamp(config.customGlyphs, config.customGlyphsAutoSort, config.customGlyphsInvert),
    [config.customGlyphs, config.customGlyphsAutoSort, config.customGlyphsInvert],
  );

  const profilePresets = useMemo(
    () => BUILTIN_PRESETS.filter((p) => p.anatomy === config.anatomy),
    [config.anatomy],
  );

  const idealizedIrises = useMemo(() => IRIS_LIST.filter((i) => i.group === 'idealized'), []);
  const organicIrises = useMemo(() => IRIS_LIST.filter((i) => i.group === 'organic'), []);

  const handleSavePreset = () => {
    const label = presetName.trim() || `${activeAnatomy.label} · ${IRISES[config.iris].label}`;
    controller.savePreset(label);
    onPresetsChange(controller.getUserPresets());
    setPresetName('');
    onNotify(`Пресет «${label}» сохранён`);
  };

  const handleExportPreset = (preset: EyePreset) => {
    const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${preset.name.toLowerCase().replace(/[^a-zа-я0-9]+/gi, '-') || 'preset'}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 600);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const created = controller.importPreset(String(reader.result ?? ''));
      if (created) {
        onPresetsChange(controller.getUserPresets());
        onNotify(`Импортирован пресет «${created.name}»`);
      } else {
        onNotify('Не удалось прочитать файл пресета');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const resetSection = () => {
    if (tab === 'appearance') {
      controller.setConfig({
        brightness: 1,
        contrast: 1,
        saturation: 1,
        reflections: 1,
        detail: 1,
        light: DEFAULT_CONFIG.light,
        density: DEFAULT_CONFIG.density,
        colorMode: 'truecolor',
        backdrop: 'auto',
        cellFill: 'veil',
        zoom: 1,
      });
      onNotify('Внешний вид сброшен');
    } else if (tab === 'animation') {
      controller.setConfig({
        speed: 1,
        blinkRate: 1,
        organicity: DEFAULT_CONFIG.organicity,
        smoothness: 1,
        autoReturn: false,
        behavior: 'follow',
      });
      controller.clearGaze();
      onNotify('Анимация сброшена');
    } else if (tab === 'customization' || tab === 'anatomy') {
      controller.resetAnatomy(config.anatomy);
      onNotify(`Профиль ${activeAnatomy.label} сброшен`);
    } else if (tab === 'emotions') {
      controller.setEmotion('neutral', { intensity: 0.9, silent: true });
      onNotify('Эмоция: нейтрально');
    } else if (tab === 'rendering') {
      controller.setConfig({
        renderMode: 'ascii',
        cellFill: 'veil',
        pixelMode: 'halfblock',
        pixelSmoothing: true,
        pixelGrid: false,
        customGlyphs: DEFAULT_CONFIG.customGlyphs,
        customGlyphsAutoSort: true,
        customGlyphsInvert: false,
        customGlyphsContours: true,
      });
      onNotify('Рендеринг сброшен');
    }
  };

  const selectTab = (next: InspectorTab) => {
    controller.setPreview(null);
    setConfirmReset(false);
    onTabChange(next);
  };

  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const mul = (v: number) => `${v.toFixed(2)}×`;

  return (
    <aside
      className="flex h-full w-full flex-col border-white/[0.075] bg-[#0a0c10]/94 backdrop-blur-xl lg:w-[404px] lg:flex-row lg:border-l"
      onMouseLeave={() => controller.setPreview(null)}
    >
      {/* Mobile / tablet horizontal tab strip */}
      <nav
        aria-label="Разделы настроек"
        className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b border-white/[0.07] bg-[#080a0d] px-2.5 py-2 lg:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.id === tab;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium transition-colors ${
                active
                  ? 'bg-[#d8b87c]/16 text-[#f0d5a0] ring-1 ring-[#d8b87c]/40'
                  : 'text-white/55 hover:bg-white/[0.05] hover:text-white/85'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.short}</span>
            </button>
          );
        })}
      </nav>

      {/* Main scrollable inspector column */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Section header */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
          <div className="min-w-0">
            <div className="font-mono-raw text-[9.5px] tracking-[0.18em] text-[#d8b87c]/80">
              {activeNav.en}
            </div>
            <h2 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#f2eee7]">
              {activeNav.label}
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            {tab !== 'overview' && (
              <button
                type="button"
                onClick={resetSection}
                title="Сбросить этот раздел"
                className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-white/60 transition-colors hover:border-white/20 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Сброс</span>
              </button>
            )}
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Скрыть панель"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] text-white/55 transition-colors hover:border-white/20 hover:text-white lg:hidden"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* Section body */}
        <div key={tab} className="ui-scroll panel-in min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
          {/* ===================================================== OVERVIEW */}
          {tab === 'overview' && (
            <>
              {/* Quick 3-model anatomy selector with real rendered previews */}
              <div className="space-y-2">
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => selectTab('anatomy')}
                      className="flex items-center gap-0.5 text-[11px] text-[#d8b87c]/85 hover:text-[#f0d5a0]"
                    >
                      Подробнее <ArrowRight className="h-3 w-3" />
                    </button>
                  }
                >
                  Анатомический профиль
                </SectionLabel>
                <div className="grid grid-cols-3 gap-2">
                  {ANATOMY_LIST.map((m) => {
                    const active = config.anatomy === m.id;
                    const pCfg = makeAnatomyPreviewConfig(m.id, config);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => controller.setAnatomy(m.id)}
                        className={`group overflow-hidden rounded-xl border text-left transition-all ${
                          active
                            ? 'border-[#d8b87c]/80 bg-[#d8b87c]/[0.08] shadow-[0_0_0_1px_rgba(216,184,124,0.2)]'
                            : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
                        }`}
                      >
                        <EyeThumbnail
                          config={pCfg}
                          cacheKey={`ov-anat-${m.id}-${pCfg.iris}-${pCfg.skin}-${pCfg.organism}-${pCfg.lashColor}`}
                          width={176}
                          height={92}
                          cellW={1.7}
                          zoom={1.08}
                          className="h-14 w-full"
                          alt={m.label}
                        />
                        <div className="px-2 py-1.5">
                          <div className={`truncate text-[11.5px] font-medium ${active ? 'text-[#f3d9a4]' : 'text-[#e2ded6]'}`}>
                            {m.label}
                          </div>
                          <div className="truncate text-[9.5px] text-white/40">
                            {m.id === 'entity' ? 'Организм' : m.id === 'masculine' ? 'Hunter Eye' : 'Anime · Real'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active status snapshot */}
              <div className="rounded-xl border border-white/[0.075] bg-white/[0.025] p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.14em] text-white/40">Активная эмоция</div>
                    <div className="mt-1 flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: activeEmotion.accent, boxShadow: `0 0 8px ${activeEmotion.accent}` }}
                      />
                      <span className="text-[14px] font-semibold text-[#f3efe8]">{activeEmotion.label}</span>
                      <span className="text-[11px] text-white/40">{activeEmotion.en}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectTab('emotions')}
                    className="rounded-md border border-white/[0.08] px-2 py-1 text-[10.5px] text-white/60 hover:border-white/20 hover:text-white"
                  >
                    Все 11
                  </button>
                </div>
                <p className="mt-1.5 text-[11.5px] leading-snug text-white/50">{activeEmotion.cue}</p>
                <div className="mt-3">
                  <SliderRow
                    label="Интенсивность"
                    value={config.intensity}
                    min={0}
                    max={1}
                    step={0.01}
                    defaultValue={0.9}
                    accent={activeEmotion.accent}
                    format={pct}
                    onChange={(v) => controller.setIntensity(v)}
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {EMOTION_LIST.map((em) => {
                    const active = config.emotion === em.id;
                    return (
                      <button
                        key={em.id}
                        type="button"
                        onClick={() => controller.setEmotion(em.id)}
                        className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-all ${
                          active
                            ? 'border-[#d8b87c]/75 bg-[#d8b87c]/16 font-medium text-[#f6e2b8]'
                            : 'border-white/[0.07] bg-black/25 text-white/60 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: em.accent, opacity: active ? 1 : 0.7 }}
                        />
                        {em.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick rendering mode switch */}
              <div className="space-y-2">
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => selectTab('rendering')}
                      className="flex items-center gap-0.5 text-[11px] text-[#d8b87c]/85 hover:text-[#f0d5a0]"
                    >
                      9 режимов <ArrowRight className="h-3 w-3" />
                    </button>
                  }
                >
                  Режим рендеринга
                </SectionLabel>
                <Segmented<string>
                  value={
                    config.renderMode === 'pixel'
                      ? 'pixel'
                      : config.renderMode === 'fullcolor-ascii'
                        ? 'fullcolor-ascii'
                        : 'ascii-group'
                  }
                  options={[
                    { value: 'ascii-group', label: 'ASCII' },
                    { value: 'fullcolor-ascii', label: 'Full Color' },
                    { value: 'pixel', label: 'Pixel RGB' },
                  ]}
                  onChange={(v) => {
                    if (v === 'pixel') controller.setRenderMode('pixel');
                    else if (v === 'fullcolor-ascii') controller.setRenderMode('fullcolor-ascii');
                    else {
                      const prev = controller.getLastAsciiMode();
                      controller.setRenderMode(prev === 'fullcolor-ascii' ? 'ascii' : prev);
                    }
                  }}
                />
                <div className="flex items-center justify-between px-0.5 text-[11px] text-white/45">
                  <span>Текущий: <span className="text-white/75">{activeRender.label}</span></span>
                  <span className="font-mono-raw text-[10px]">
                    {isPixel ? (config.pixelMode === 'hd' ? 'HD RGB' : 'ANSI ▀/▄') : config.cellFill}
                  </span>
                </div>
              </div>

              {/* Quick toggles & actions */}
              <div className="space-y-2">
                <SectionLabel>Взгляд и действия</SectionLabel>
                <Segmented
                  value={config.behavior === 'follow' || config.behavior === 'auto' || config.behavior === 'stare' ? config.behavior : 'auto'}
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
                    className="flex flex-col items-center gap-1 rounded-lg border border-white/[0.07] bg-white/[0.025] py-2 text-[10.5px] text-white/70 transition-colors hover:border-white/20 hover:bg-white/[0.05] hover:text-white"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#d8b87c]" />
                    Моргнуть
                  </button>
                  <button
                    type="button"
                    onClick={() => controller.triggerTear()}
                    className="flex flex-col items-center gap-1 rounded-lg border border-white/[0.07] bg-white/[0.025] py-2 text-[10.5px] text-white/70 transition-colors hover:border-white/20 hover:bg-white/[0.05] hover:text-white"
                  >
                    <Droplets className="h-3.5 w-3.5 text-[#8cb8e0]" />
                    Слеза
                  </button>
                  <button
                    type="button"
                    onClick={() => controller.startle(0.9)}
                    className="flex flex-col items-center gap-1 rounded-lg border border-white/[0.07] bg-white/[0.025] py-2 text-[10.5px] text-white/70 transition-colors hover:border-white/20 hover:bg-white/[0.05] hover:text-white"
                  >
                    <Zap className="h-3.5 w-3.5 text-[#e6d19a]" />
                    Импульс
                  </button>
                  <button
                    type="button"
                    onClick={onTogglePause}
                    className={`flex flex-col items-center gap-1 rounded-lg border py-2 text-[10.5px] transition-colors ${
                      paused
                        ? 'border-[#d8b87c]/60 bg-[#d8b87c]/15 text-[#f3d9a4]'
                        : 'border-white/[0.07] bg-white/[0.025] text-white/70 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    {paused ? 'Пуск' : 'Пауза'}
                  </button>
                </div>
              </div>

              {/* Compact biometric telemetry */}
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/[0.06] bg-black/25 p-2.5 text-center">
                <div>
                  <div className="font-mono-raw text-[12px] font-medium tabular-nums text-[#ece8e1]">
                    {telemetry.pupilMm.toFixed(1)} мм
                  </div>
                  <div className="truncate text-[9.5px] text-white/40">{telemetry.pupilShape}</div>
                </div>
                <div className="border-x border-white/[0.06]">
                  <div className="font-mono-raw text-[12px] font-medium tabular-nums text-[#ece8e1]">
                    {telemetry.cols}×{telemetry.rows}
                  </div>
                  <div className="text-[9.5px] text-white/40">{isPixel ? 'пикселей' : 'символов'}</div>
                </div>
                <div>
                  <div className="font-mono-raw text-[12px] font-medium tabular-nums text-[#ece8e1]">
                    {telemetry.fps} <span className="text-[10px] text-white/40">fps</span>
                  </div>
                  <div className="text-[9.5px] text-white/40">{telemetry.blinkCount} морг.</div>
                </div>
              </div>
            </>
          )}

          {/* ====================================================== ANATOMY */}
          {tab === 'anatomy' && (
            <>
              <div className="space-y-3">
                {ANATOMY_LIST.map((m) => {
                  const active = config.anatomy === m.id;
                  const pCfg = makeAnatomyPreviewConfig(m.id, config);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => controller.setAnatomy(m.id)}
                      className={`group w-full overflow-hidden rounded-2xl border text-left transition-colors duration-150 ${
                        active
                          ? 'border-[#d8b87c]/80 bg-[#d8b87c]/[0.07] shadow-[0_8px_28px_rgba(0,0,0,0.4)]'
                          : 'border-white/[0.075] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.035]'
                      }`}
                    >
                      <div className="relative">
                        <EyeThumbnail
                          config={pCfg}
                          cacheKey={`anat-card-${m.id}-${pCfg.iris}-${pCfg.skin}-${pCfg.organism}-${pCfg.lashColor}`}
                          width={300}
                          height={132}
                          cellW={1.55}
                          zoom={1.06}
                          className="h-[114px] w-full"
                          alt={m.label}
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#0a0c10]/85 to-transparent" />
                        {active && (
                          <span className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-full bg-[#d8b87c] px-2 py-0.5 text-[10px] font-semibold text-[#130f08]">
                            <Check className="h-3 w-3" /> Активна
                          </span>
                        )}
                      </div>
                      <div className="p-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[14px] font-semibold text-[#f3efe8]">{m.label}</span>
                          <span className="font-mono-raw text-[10px] text-white/42">{m.en}</span>
                        </div>
                        <p className="mt-1 text-[11.5px] leading-relaxed text-white/55">{m.desc}</p>
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {m.traits.map((tr) => (
                            <span
                              key={tr}
                              className="rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 text-[10px] text-white/60"
                            >
                              {tr}
                            </span>
                          ))}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5">
                <ToggleRow
                  label="Своя палитра у каждого профиля"
                  hint="Запоминает радужку и оттенок тканей отдельно для каждой модели"
                  checked={config.syncAnatomyLook}
                  onChange={(v) => controller.setConfig({ syncAnatomyLook: v })}
                />
              </div>

              {/* Curated visual presets for active anatomy */}
              <div className="space-y-2">
                <SectionLabel>Образы · {activeAnatomy.label}</SectionLabel>
                <div className="grid grid-cols-2 gap-2">
                  {profilePresets.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => {
                        controller.applyPreset(pr);
                        onNotify(`Образ «${pr.name}»`);
                      }}
                      className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] p-2.5 text-left transition-all hover:border-[#d8b87c]/50 hover:bg-white/[0.05]"
                    >
                      <span
                        className="h-7 w-7 shrink-0 rounded-full border border-white/15 shadow-inner"
                        style={{
                          background: `radial-gradient(circle at 60% 60%, ${pr.swatch[1]} 0%, ${pr.swatch[1]} 44%, ${pr.swatch[0]} 46%, ${pr.swatch[0]} 100%)`,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[11.5px] font-medium text-[#ece8e1]">{pr.name}</div>
                        <div className="truncate text-[10px] text-white/40">{pr.subtitle}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => selectTab('customization')}
                className="flex w-full items-center justify-between rounded-xl border border-white/[0.09] bg-white/[0.03] px-3.5 py-2.5 text-[12px] font-medium text-[#e6c992] transition-colors hover:border-[#d8b87c]/50 hover:bg-[#d8b87c]/[0.07]"
              >
                <span>Тонкая настройка геометрии и ресниц</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </>
          )}

          {/* ==================================================== RENDERING */}
          {tab === 'rendering' && (
            <>
              {/* Featured standalone Pixel RGB card */}
              {(() => {
                const pm = RENDER_MODES.pixel;
                const active = config.renderMode === 'pixel';
                const pCfg: EyeConfig = {
                  ...config,
                  emotion: 'neutral',
                  renderMode: 'pixel',
                  pixelMode: 'halfblock',
                  pixelGrid: false,
                  showSpores: false,
                };
                return (
                  <div className="space-y-2">
                    <SectionLabel>Пиксельный движок</SectionLabel>
                    <button
                      type="button"
                      onClick={() => controller.setRenderMode('pixel')}
                      onMouseEnter={() => hoverPreview && controller.setPreview({ renderMode: 'pixel' })}
                      onMouseLeave={() => controller.setPreview(null)}
                      className={`flex w-full items-center gap-3 overflow-hidden rounded-xl border p-2 text-left transition-all ${
                        active
                          ? 'border-[#d8b87c]/85 bg-[#d8b87c]/[0.09]'
                          : 'border-white/[0.08] bg-white/[0.025] hover:border-white/20'
                      }`}
                    >
                      <EyeThumbnail
                        config={pCfg}
                        cacheKey={`rm-pixel-${config.anatomy}-${config.iris}-${config.skin}-${config.organism}-${config.colorMode}`}
                        width={150}
                        height={78}
                        cellW={2.0}
                        zoom={1.25}
                        className="h-14 w-28 shrink-0 rounded-lg border border-white/[0.06]"
                        alt={pm.label}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-semibold text-[#f3efe8]">{pm.label}</span>
                          <span className="rounded bg-[#d8b87c]/20 px-1.5 py-0.5 font-mono-raw text-[9.5px] text-[#f0d5a0]">
                            ANSI ▀▄
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10.5px] leading-snug text-white/50">{pm.desc}</p>
                      </div>
                    </button>

                    {active && (
                      <div className="space-y-2.5 rounded-xl border border-[#d8b87c]/25 bg-[#d8b87c]/[0.04] p-3">
                        <Segmented
                          value={config.pixelMode}
                          options={[
                            { value: 'halfblock', label: 'Полублоки ▀ / ▄', hint: '2 вертикальных пикселя на клетку терминала' },
                            { value: 'hd', label: 'HD плотность', hint: 'Высокая плотность RGB-пикселей' },
                          ]}
                          onChange={(v) => controller.setPixelOptions({ mode: v })}
                        />
                        <ToggleRow
                          label="Сглаживание (AA)"
                          hint="Адаптивный суперсэмплинг контуров, радужки и бликов"
                          checked={config.pixelSmoothing}
                          onChange={(v) => controller.setPixelOptions({ smoothing: v })}
                        />
                        <ToggleRow
                          label="Сетка полублоков"
                          hint="Тонкие границы между терминальными пикселями"
                          checked={config.pixelGrid}
                          onChange={(v) => controller.setPixelOptions({ grid: v })}
                        />
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Symbolic / ASCII engines grid with real previews */}
              <div className="space-y-2">
                <SectionLabel>Символьные стили</SectionLabel>
                <div className="grid grid-cols-2 gap-2">
                  {RENDER_MODE_LIST.filter((m) => m.id !== 'pixel').map((m) => {
                    const active = config.renderMode === m.id;
                    const pCfg: EyeConfig = {
                      ...config,
                      emotion: 'neutral',
                      renderMode: m.id as RenderModeId,
                      showSpores: false,
                    };
                    const customSig =
                      m.id === 'custom'
                        ? `${config.customGlyphs}|${config.customGlyphsAutoSort}|${config.customGlyphsInvert}`
                        : '';
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => controller.setRenderMode(m.id)}
                        onMouseEnter={() => hoverPreview && controller.setPreview({ renderMode: m.id })}
                        onMouseLeave={() => controller.setPreview(null)}
                        className={`overflow-hidden rounded-xl border text-left transition-all ${
                          active
                            ? 'border-[#d8b87c]/85 bg-[#d8b87c]/[0.09]'
                            : 'border-white/[0.075] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <EyeThumbnail
                          config={pCfg}
                          cacheKey={`rm-${m.id}-${config.anatomy}-${config.iris}-${config.skin}-${config.organism}-${config.colorMode}-${config.cellFill}-${customSig}`}
                          width={184}
                          height={90}
                          cellW={4.1}
                          zoom={1.26}
                          className="h-[70px] w-full"
                          alt={m.label}
                        />
                        <div className="p-2.5">
                          <div className="flex items-center justify-between gap-1">
                            <span className={`truncate text-[11.5px] font-medium ${active ? 'text-[#f3d9a4]' : 'text-[#eae6de]'}`}>
                              {m.label}
                            </span>
                            {m.badge && (
                              <span className="shrink-0 rounded bg-white/[0.08] px-1 py-0.5 font-mono-raw text-[8.5px] text-white/65">
                                {m.badge}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate font-mono-raw text-[9.5px] text-white/38">
                            {m.id === 'custom' ? compiledCustom.glyphs.join('') : m.sample}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom glyph set editor */}
              <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
                <SectionLabel
                  action={
                    config.renderMode !== 'custom' ? (
                      <button
                        type="button"
                        onClick={() => controller.setRenderMode('custom')}
                        className="text-[10.5px] font-medium text-[#d8b87c] hover:underline"
                      >
                        Включить
                      </button>
                    ) : (
                      <span className="font-mono-raw text-[10px] text-[#d8b87c]">
                        {compiledCustom.glyphs.length} симв.
                      </span>
                    )
                  }
                >
                  Свой набор символов
                </SectionLabel>
                <input
                  type="text"
                  value={config.customGlyphs}
                  onChange={(e) => controller.setCustomGlyphs(e.target.value, { activate: true })}
                  placeholder="@ # $ % & * + = - / \ | ~ ^ < >"
                  spellCheck={false}
                  className="font-mono-raw w-full rounded-lg border border-white/[0.1] bg-black/50 px-2.5 py-2 text-[12px] text-[#f2eee7] outline-none transition-colors focus:border-[#d8b87c]"
                />
                <div className="flex items-center justify-between gap-2 rounded-md bg-black/35 px-2.5 py-1.5 font-mono-raw text-[10.5px]">
                  <span className="text-white/35">тень → свет</span>
                  <span className="truncate text-[#e6c992]">{compiledCustom.glyphs.join(' ')}</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {CUSTOM_GLYPH_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => controller.setCustomGlyphs(p.glyphs, { activate: true })}
                      className="rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[10px] text-white/65 transition-colors hover:border-[#d8b87c]/45 hover:text-white"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="space-y-1 border-t border-white/[0.06] pt-2">
                  <ToggleRow
                    label="Автосортировка по плотности"
                    checked={config.customGlyphsAutoSort}
                    onChange={(v) => controller.setConfig({ customGlyphsAutoSort: v })}
                  />
                  <ToggleRow
                    label="Инвертировать порядок"
                    checked={config.customGlyphsInvert}
                    onChange={(v) => controller.setConfig({ customGlyphsInvert: v })}
                  />
                  <ToggleRow
                    label="Направленные контуры (/ \ | -)"
                    checked={config.customGlyphsContours}
                    onChange={(v) => controller.setConfig({ customGlyphsContours: v })}
                  />
                </div>
              </div>

              {/* Cell fill & density */}
              <div className="space-y-3">
                {!isPixel && config.renderMode !== 'fullcolor-ascii' && (
                  <div className="space-y-1.5">
                    <SectionLabel>Подложка символа</SectionLabel>
                    <Segmented
                      value={config.cellFill}
                      options={CELL_FILLS.map((f) => ({ value: f.id, label: f.label, hint: f.desc }))}
                      onChange={(v) => controller.setCellFill(v)}
                    />
                  </div>
                )}
                <SliderRow
                  label={isPixel ? 'Плотность пикселей' : 'Плотность символов'}
                  value={config.density}
                  min={0.6}
                  max={1.5}
                  step={0.02}
                  defaultValue={DEFAULT_CONFIG.density}
                  format={mul}
                  onChange={(v) => controller.setConfig({ density: v }, true)}
                />
              </div>
            </>
          )}

          {/* ===================================================== EMOTIONS */}
          {tab === 'emotions' && (
            <>
              <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                <SliderRow
                  label={`Интенсивность · ${activeEmotion.label}`}
                  value={config.intensity}
                  min={0}
                  max={1}
                  step={0.01}
                  defaultValue={0.9}
                  accent={activeEmotion.accent}
                  format={pct}
                  onChange={(v) => controller.setIntensity(v)}
                />
                {config.emotion === 'sadness' && (
                  <button
                    type="button"
                    onClick={() => controller.triggerTear()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#7ea2cc]/45 bg-[#7ea2cc]/14 py-1.5 text-[11.5px] font-medium text-[#b9d6f5] transition-colors hover:bg-[#7ea2cc]/24"
                  >
                    <Droplets className="h-3.5 w-3.5" />
                    Пустить слезу сейчас
                  </button>
                )}
                <div className="space-y-1 border-t border-white/[0.06] pt-2">
                  <ToggleRow
                    label="Предпросмотр при наведении"
                    checked={hoverPreview}
                    onChange={(v) => {
                      setHoverPreview(v);
                      if (!v) controller.setPreview(null);
                    }}
                  />
                  <ToggleRow
                    label="Автовозврат к нейтральной"
                    hint="Плавное затухание эмоции спустя ~18 секунд"
                    checked={config.autoReturn}
                    onChange={(v) => controller.setConfig({ autoReturn: v })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                {EMOTION_LIST.map((em) => {
                  const active = config.emotion === em.id;
                  const pCfg: EyeConfig = {
                    ...config,
                    emotion: em.id,
                    renderMode: 'pixel',
                    pixelMode: 'halfblock',
                    pixelSmoothing: true,
                    pixelGrid: false,
                    showSpores: false,
                  };
                  return (
                    <button
                      key={em.id}
                      type="button"
                      onClick={() => {
                        controller.setPreview(null);
                        controller.setEmotion(em.id);
                      }}
                      onMouseEnter={() => {
                        if (hoverPreview && !active) controller.setPreview({ emotion: em.id });
                      }}
                      onMouseLeave={() => controller.setPreview(null)}
                      className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left transition-all ${
                        active
                          ? 'border-[#d8b87c]/80 bg-[#d8b87c]/[0.08]'
                          : 'border-white/[0.07] bg-white/[0.02] hover:border-white/18 hover:bg-white/[0.04]'
                      }`}
                    >
                      <EyeThumbnail
                        config={pCfg}
                        cacheKey={`em-${em.id}-${config.anatomy}-${config.iris}-${config.skin}-${config.organism}-${config.lashColor}-${config.colorMode}`}
                        width={126}
                        height={68}
                        cellW={1.8}
                        zoom={1.25}
                        className="h-[52px] w-[92px] shrink-0 rounded-lg border border-white/[0.06]"
                        alt={em.label}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: em.accent }}
                          />
                          <span className={`truncate text-[12.5px] font-medium ${active ? 'text-[#f6e1b5]' : 'text-[#ece8e1]'}`}>
                            {em.label}
                          </span>
                          <span className="ml-auto shrink-0 font-mono-raw text-[9.5px] text-white/35">
                            {active ? `${Math.round(config.intensity * 100)}%` : em.en}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-white/48">
                          {em.cue}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* =================================================== APPEARANCE */}
          {tab === 'appearance' && (
            <>
              {/* Iris pigment */}
              <div className="space-y-2.5">
                <SectionLabel action={<span className="text-[11px] text-white/60">{IRISES[config.iris].label}</span>}>
                  Радужка
                </SectionLabel>
                <div className="space-y-2">
                  <div className="text-[10px] text-white/35">Идеализированные</div>
                  <div className="grid grid-cols-6 gap-2">
                    {idealizedIrises.map((ir) => {
                      const active = config.iris === ir.id;
                      return (
                        <button
                          key={ir.id}
                          type="button"
                          title={ir.label}
                          onClick={() => controller.setIris(ir.id)}
                          className={`group relative aspect-square rounded-full p-0.5 transition-transform hover:scale-105 ${
                            active ? 'ring-2 ring-[#d8b87c] ring-offset-2 ring-offset-[#0a0c10]' : 'ring-1 ring-white/15'
                          }`}
                        >
                          <span
                            className="block h-full w-full rounded-full"
                            style={{
                              background: `radial-gradient(circle at 50% 50%, #090b10 0 22%, ${ir.swatch} 26% 62%, ${ir.swatchAlt} 95%)`,
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <div className="pt-0.5 text-[10px] text-white/35">Органические</div>
                  <div className="grid grid-cols-8 gap-1.5">
                    {organicIrises.map((ir) => {
                      const active = config.iris === ir.id;
                      return (
                        <button
                          key={ir.id}
                          type="button"
                          title={ir.label}
                          onClick={() => controller.setIris(ir.id)}
                          className={`aspect-square rounded-full transition-transform hover:scale-105 ${
                            active ? 'ring-2 ring-[#d8b87c] ring-offset-2 ring-offset-[#0a0c10]' : 'ring-1 ring-white/15'
                          }`}
                          style={{
                            background: `radial-gradient(circle at 50% 50%, #090b10 0 22%, ${ir.swatch} 28% 68%, ${ir.swatchAlt} 100%)`,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Tissue / skin & lash color */}
              {isEntity ? (
                <div className="space-y-2">
                  <SectionLabel>Оболочка организма</SectionLabel>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ORGANISM_LIST.map((o) => {
                      const active = config.organism === o.id;
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => controller.setOrganism(o.id)}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] transition-colors ${
                            active
                              ? 'border-[#d8b87c]/75 bg-[#d8b87c]/12 text-[#f4dfb6]'
                              : 'border-white/[0.07] bg-white/[0.02] text-white/65 hover:border-white/20'
                          }`}
                        >
                          <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/20" style={{ backgroundColor: o.swatch }} />
                          <span className="truncate">{o.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <SectionLabel action={<span className="text-[11px] text-white/55">{SKIN_LIST.find((s) => s.id === config.skin)?.label}</span>}>
                      Оттенок кожи век
                    </SectionLabel>
                    <div className="grid grid-cols-7 gap-2">
                      {SKIN_LIST.map((sk) => {
                        const active = config.skin === sk.id;
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            title={sk.label}
                            onClick={() => controller.setSkin(sk.id)}
                            className={`aspect-square rounded-full transition-transform hover:scale-105 ${
                              active ? 'ring-2 ring-[#d8b87c] ring-offset-2 ring-offset-[#0a0c10]' : 'ring-1 ring-white/15'
                            }`}
                            style={{ backgroundColor: sk.swatch }}
                          />
                        );
                      })}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <SectionLabel action={<span className="text-[11px] text-white/55">{LASH_COLOR_LIST.find((l) => l.id === config.lashColor)?.label}</span>}>
                      Цвет ресниц
                    </SectionLabel>
                    <div className="grid grid-cols-6 gap-2">
                      {LASH_COLOR_LIST.map((lc) => {
                        const active = config.lashColor === lc.id;
                        return (
                          <button
                            key={lc.id}
                            type="button"
                            title={lc.label}
                            onClick={() => controller.setLashColor(lc.id)}
                            className={`h-7 rounded-lg border transition-all ${
                              active ? 'border-[#d8b87c] ring-1 ring-[#d8b87c]/60' : 'border-white/15 hover:border-white/35'
                            }`}
                            style={{ backgroundColor: lc.swatch }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Color palette (all 10 preserved modes) */}
              <div className="space-y-2">
                <SectionLabel>Цветовая палитра</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {COLOR_MODE_LIST.map((cm) => {
                    const active = config.colorMode === cm.id;
                    return (
                      <button
                        key={cm.id}
                        type="button"
                        onClick={() => controller.setColorMode(cm.id)}
                        onMouseEnter={() => hoverPreview && controller.setPreview({ colorMode: cm.id })}
                        onMouseLeave={() => controller.setPreview(null)}
                        className={`rounded-lg border p-2 text-left transition-all ${
                          active
                            ? 'border-[#d8b87c]/80 bg-[#d8b87c]/10'
                            : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <div
                          className="h-2 w-full rounded-full"
                          style={{ background: `linear-gradient(90deg, ${cm.stops.join(', ')})` }}
                        />
                        <div className={`mt-1.5 truncate text-[11px] font-medium ${active ? 'text-[#f3d9a4]' : 'text-white/75'}`}>
                          {cm.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Backdrop */}
              <div className="space-y-2">
                <SectionLabel>Фон сцены</SectionLabel>
                <div className="flex flex-wrap gap-1.5">
                  {BACKDROP_LIST.map((bd) => {
                    const active = config.backdrop === bd.id;
                    return (
                      <button
                        key={bd.id}
                        type="button"
                        onClick={() => controller.setBackdrop(bd.id)}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] transition-colors ${
                          active
                            ? 'border-[#d8b87c]/75 bg-[#d8b87c]/12 text-[#f3d9a4]'
                            : 'border-white/[0.07] bg-white/[0.02] text-white/60 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-white/20"
                          style={{
                            background: bd.halo
                              ? `radial-gradient(circle, ${bd.swatch}, #060709)`
                              : bd.swatch,
                          }}
                        />
                        {bd.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Grading, optics & density */}
              <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <SectionLabel>Свет, цвет и детали</SectionLabel>
                <SliderRow label="Освещение (рефлекс)" value={config.light} min={0} max={1} defaultValue={DEFAULT_CONFIG.light} format={pct} onChange={(v) => controller.setConfig({ light: v }, true)} />
                <SliderRow label="Яркость" value={config.brightness} min={0.55} max={1.5} defaultValue={1} format={pct} onChange={(v) => controller.setConfig({ brightness: v }, true)} />
                <SliderRow label="Контрастность" value={config.contrast} min={0.6} max={1.6} defaultValue={1} format={pct} onChange={(v) => controller.setConfig({ contrast: v }, true)} />
                <SliderRow label="Насыщенность" value={config.saturation} min={0} max={1.8} defaultValue={1} format={pct} onChange={(v) => controller.setConfig({ saturation: v }, true)} />
                <SliderRow label="Отражения и блики" value={config.reflections} min={0} max={1.8} defaultValue={1} format={pct} onChange={(v) => controller.setConfig({ reflections: v }, true)} />
                <SliderRow label="Детализация" value={config.detail} min={0.25} max={1.5} defaultValue={1} format={pct} onChange={(v) => controller.setConfig({ detail: v }, true)} />
                <SliderRow label={isPixel ? 'Плотность пикселей' : 'Плотность символов'} value={config.density} min={0.6} max={1.5} step={0.02} defaultValue={DEFAULT_CONFIG.density} format={mul} onChange={(v) => controller.setConfig({ density: v }, true)} />
                <SliderRow label="Масштаб" value={config.zoom} min={0.65} max={1.9} step={0.02} defaultValue={1} format={mul} onChange={(v) => controller.setConfig({ zoom: v }, true)} />
              </div>
            </>
          )}

          {/* ==================================================== ANIMATION */}
          {tab === 'animation' && (
            <>
              <div className="space-y-2">
                <SectionLabel>Автономное поведение</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {BEHAVIOR_MODES.map((bm) => {
                    const active = config.behavior === bm.id;
                    return (
                      <button
                        key={bm.id}
                        type="button"
                        onClick={() => controller.setBehavior(bm.id)}
                        className={`rounded-xl border p-2.5 text-left transition-all ${
                          active
                            ? 'border-[#d8b87c]/80 bg-[#d8b87c]/10'
                            : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <div className={`text-[12px] font-medium ${active ? 'text-[#f3d9a4]' : 'text-[#eae6de]'}`}>
                          {bm.label}
                        </div>
                        <div className="mt-0.5 text-[10px] leading-snug text-white/42">{bm.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <SectionLabel
                  action={
                    config.behavior === 'manual' ? (
                      <button
                        type="button"
                        onClick={() => controller.clearGaze()}
                        className="text-[10.5px] text-[#d8b87c] hover:underline"
                      >
                        Отпустить
                      </button>
                    ) : (
                      <span className="text-[10px] text-white/35">потяните для фиксации</span>
                    )
                  }
                >
                  Направление взгляда
                </SectionLabel>
                <GazePad
                  controller={controller}
                  yaw={telemetry.yaw}
                  pitch={telemetry.pitch}
                  isManual={config.behavior === 'manual'}
                />
              </div>

              <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <SectionLabel>Динамика</SectionLabel>
                <SliderRow label="Скорость анимации" value={config.speed} min={0.2} max={2.5} step={0.05} defaultValue={1} format={mul} onChange={(v) => controller.setConfig({ speed: v }, true)} />
                <SliderRow label="Частота моргания" value={config.blinkRate} min={0} max={3} step={0.05} defaultValue={1} format={(v) => (v <= 0.01 ? 'выкл' : mul(v))} onChange={(v) => controller.setConfig({ blinkRate: v }, true)} />
                <SliderRow label="Микродвижения" value={config.organicity} min={0} max={1.4} step={0.02} defaultValue={DEFAULT_CONFIG.organicity} format={pct} onChange={(v) => controller.setConfig({ organicity: v }, true)} />
                <SliderRow label="Плавность переходов" value={config.smoothness} min={0.3} max={2.2} step={0.05} defaultValue={1} format={mul} onChange={(v) => controller.setConfig({ smoothness: v }, true)} />
                <div className="border-t border-white/[0.06] pt-2">
                  <ToggleRow
                    label="Автовозврат к нейтральной"
                    checked={config.autoReturn}
                    onChange={(v) => controller.setConfig({ autoReturn: v })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <SectionLabel>Реакции</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    ['Моргнуть', () => controller.blink()],
                    ['Двойное моргание', () => controller.blink({ double: true })],
                    ['Медленное моргание', () => controller.blink({ slow: 2.4 })],
                    ['Пустить слезу', () => controller.triggerTear()],
                    ['Испугать', () => controller.startle(0.95)],
                    [paused ? 'Возобновить' : 'Пауза', onTogglePause],
                  ].map(([label, fn]) => (
                    <button
                      key={label as string}
                      type="button"
                      onClick={fn as () => void}
                      className="rounded-lg border border-white/[0.075] bg-white/[0.025] px-3 py-2 text-[11.5px] text-white/75 transition-colors hover:border-[#d8b87c]/45 hover:bg-white/[0.05] hover:text-white"
                    >
                      {label as string}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ================================================ CUSTOMIZATION */}
          {tab === 'customization' && (
            <>
              <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-2.5">
                <div>
                  <div className="text-[10px] uppercase tracking-[0.12em] text-white/40">Редактируемый профиль</div>
                  <div className="text-[13px] font-semibold text-[#f0d5a0]">
                    {activeAnatomy.label} <span className="font-normal text-white/45">· {activeAnatomy.en}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    controller.resetAnatomy(config.anatomy);
                    onNotify(`Геометрия ${activeAnatomy.label} сброшена`);
                  }}
                  className="rounded-md border border-white/[0.08] px-2 py-1 text-[10.5px] text-white/60 hover:border-white/20 hover:text-white"
                >
                  Сбросить
                </button>
              </div>

              <div className="space-y-2.5">
                <Accordion title="Форма глаза и веки" subtitle="Пропорции, наклон уголка, складка и нависание" defaultOpen>
                  <SliderRow label="Ширина разреза" value={params.eyeWidth} min={0.8} max={1.2} defaultValue={defaultParams.eyeWidth} format={pct} onChange={(v) => controller.setAnatomyParams({ eyeWidth: v })} />
                  <SliderRow label="Раскрытие глаза" value={params.eyeOpenness} min={0.7} max={1.3} defaultValue={defaultParams.eyeOpenness} format={pct} onChange={(v) => controller.setAnatomyParams({ eyeOpenness: v })} />
                  <SliderRow label="Наклон внешнего уголка" value={params.canthalTilt} min={-0.16} max={0.22} defaultValue={defaultParams.canthalTilt} format={(v) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}`} onChange={(v) => controller.setAnatomyParams({ canthalTilt: v })} />
                  <SliderRow label="Изгиб верхнего века" value={params.upperArch} min={0.6} max={1.4} defaultValue={defaultParams.upperArch} format={pct} onChange={(v) => controller.setAnatomyParams({ upperArch: v })} />
                  <SliderRow label="Изгиб нижнего века" value={params.lowerCurve} min={0.45} max={1.45} defaultValue={defaultParams.lowerCurve} format={pct} onChange={(v) => controller.setAnatomyParams({ lowerCurve: v })} />
                  <SliderRow label="Высота складки века" value={params.creaseHeight} min={0.4} max={1.6} defaultValue={defaultParams.creaseHeight} format={pct} onChange={(v) => controller.setAnatomyParams({ creaseHeight: v })} />
                  {!isEntity && (
                    <SliderRow label="Нависание верхнего века" value={params.hooding} min={0} max={1.25} defaultValue={defaultParams.hooding} format={pct} onChange={(v) => controller.setAnatomyParams({ hooding: v })} />
                  )}
                </Accordion>

                <Accordion title="Радужка и зрачок" subtitle="Размер, лимбальное кольцо, свечение и форма">
                  <SliderRow label="Размер радужки" value={params.irisSize} min={0.72} max={1.26} defaultValue={defaultParams.irisSize} format={pct} onChange={(v) => controller.setAnatomyParams({ irisSize: v })} />
                  {!isEntity && (
                    <SliderRow label="Вертикальный овал" value={params.irisOval} min={0.92} max={1.14} defaultValue={defaultParams.irisOval} format={mul} onChange={(v) => controller.setAnatomyParams({ irisOval: v })} />
                  )}
                  <SliderRow label="Масштаб зрачка" value={config.pupilScale} min={0.45} max={1.85} defaultValue={1} format={mul} onChange={(v) => controller.setConfig({ pupilScale: v }, true)} />
                  <SliderRow label="Лимбальное кольцо" value={params.limbalStrength} min={0.2} max={1.8} defaultValue={defaultParams.limbalStrength} format={pct} onChange={(v) => controller.setAnatomyParams({ limbalStrength: v })} />
                  <SliderRow label="Свечение / каустика" value={params.irisGlow} min={0} max={1.8} defaultValue={defaultParams.irisGlow} format={pct} onChange={(v) => controller.setAnatomyParams({ irisGlow: v })} />
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] text-white/55">Форма зрачка</div>
                    <div className="flex flex-wrap gap-1">
                      {(isEntity ? ENTITY_PUPIL_SHAPES : HUMAN_PUPIL_SHAPES).map((ps) => {
                        const active = params.pupilShape === ps.value;
                        return (
                          <button
                            key={ps.value}
                            type="button"
                            onClick={() => controller.setAnatomyParams({ pupilShape: ps.value })}
                            className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${
                              active
                                ? 'border-[#d8b87c] bg-[#d8b87c] font-medium text-[#141009]'
                                : 'border-white/[0.08] bg-black/25 text-white/60 hover:text-white'
                            }`}
                          >
                            {ps.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </Accordion>

                {!isEntity ? (
                  <Accordion title="Ресницы и склера" subtitle="Длина, густота, изгиб, линия века и капилляры">
                    <SliderRow label="Длина ресниц" value={params.lashLength} min={0} max={1.6} defaultValue={defaultParams.lashLength} format={pct} onChange={(v) => controller.setAnatomyParams({ lashLength: v })} />
                    <SliderRow label="Густота ресниц" value={params.lashDensity} min={0} max={1.5} defaultValue={defaultParams.lashDensity} format={pct} onChange={(v) => controller.setAnatomyParams({ lashDensity: v })} />
                    <SliderRow label="Изгиб ресниц" value={params.lashCurl} min={0.3} max={1.6} defaultValue={defaultParams.lashCurl} format={pct} onChange={(v) => controller.setAnatomyParams({ lashCurl: v })} />
                    <SliderRow label="Нижние ресницы" value={params.lowerLashes} min={0} max={1.5} defaultValue={defaultParams.lowerLashes} format={pct} onChange={(v) => controller.setAnatomyParams({ lowerLashes: v })} />
                    <SliderRow label="Линия роста ресниц" value={params.lashLine} min={0.2} max={1.6} defaultValue={defaultParams.lashLine} format={pct} onChange={(v) => controller.setAnatomyParams({ lashLine: v })} />
                    <SliderRow label="Внешний уголок (стрелка)" value={params.wingLength} min={0} max={1.5} defaultValue={defaultParams.wingLength} format={pct} onChange={(v) => controller.setAnatomyParams({ wingLength: v })} />
                    <SliderRow label="Капилляры склеры" value={params.veinAmount} min={0} max={1.6} defaultValue={defaultParams.veinAmount} format={pct} onChange={(v) => controller.setAnatomyParams({ veinAmount: v })} />
                    <ToggleRow label="Парящие частицы на фоне" checked={config.showSpores} onChange={(v) => controller.setConfig({ showSpores: v })} />
                  </Accordion>
                ) : (
                  <Accordion title="Мантия и био-нити" subtitle="Складки, реснички, споры и капилляры">
                    <ToggleRow label="Био-нити и реснички" checked={config.showFilaments} onChange={(v) => controller.setConfig({ showFilaments: v })} />
                    <ToggleRow label="Парящие споры" checked={config.showSpores} onChange={(v) => controller.setConfig({ showSpores: v })} />
                    <SliderRow label="Длина био-нитей" value={params.filamentLength} min={0.3} max={1.6} defaultValue={defaultParams.filamentLength} format={pct} onChange={(v) => controller.setAnatomyParams({ filamentLength: v })} />
                    <SliderRow label="Рельеф складок мантии" value={params.mantlePleats} min={0.2} max={1.6} defaultValue={defaultParams.mantlePleats} format={pct} onChange={(v) => controller.setAnatomyParams({ mantlePleats: v })} />
                    <SliderRow label="Капилляры склеры" value={params.veinAmount} min={0} max={1.6} defaultValue={defaultParams.veinAmount} format={pct} onChange={(v) => controller.setAnatomyParams({ veinAmount: v })} />
                  </Accordion>
                )}
              </div>

              {/* User presets */}
              <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-1 text-[10.5px] text-white/55 hover:text-[#f0d5a0]"
                    >
                      <Upload className="h-3 w-3" /> Импорт JSON
                    </button>
                  }
                >
                  Мои пресеты
                </SectionLabel>
                <input ref={fileInputRef} type="file" accept="application/json,.json" onChange={handleImportFile} className="hidden" />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSavePreset()}
                    placeholder="Название пресета…"
                    className="min-w-0 flex-1 rounded-lg border border-white/[0.1] bg-black/45 px-2.5 py-1.5 text-[12px] text-[#f2eee7] placeholder:text-white/30 outline-none focus:border-[#d8b87c]"
                  />
                  <button
                    type="button"
                    onClick={handleSavePreset}
                    className="flex shrink-0 items-center gap-1 rounded-lg bg-[#d8b87c] px-3 py-1.5 text-[11.5px] font-semibold text-[#141009] transition-colors hover:bg-[#e6c992]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Сохранить
                  </button>
                </div>

                {userPresets.length === 0 ? (
                  <p className="py-2 text-center text-[11px] text-white/35">
                    Сохраняйте собственные комбинации анатомии, цветов и рендера — они хранятся локально.
                  </p>
                ) : (
                  <div className="space-y-1.5 pt-1">
                    {userPresets.map((pr) => (
                      <div
                        key={pr.id}
                        className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-black/25 px-2.5 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            controller.applyPreset(pr);
                            onNotify(`Применён «${pr.name}»`);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span
                            className="h-5 w-5 shrink-0 rounded-full border border-white/15"
                            style={{
                              background: `radial-gradient(circle, ${pr.swatch[1]} 45%, ${pr.swatch[0]} 48%)`,
                            }}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-[12px] font-medium text-[#ece8e1] hover:text-[#f0d5a0]">
                              {pr.name}
                            </div>
                            <div className="truncate text-[10px] text-white/40">{pr.subtitle}</div>
                          </div>
                        </button>
                        <button
                          type="button"
                          title="Экспортировать JSON"
                          onClick={() => handleExportPreset(pr)}
                          className="rounded p-1 text-white/40 hover:bg-white/[0.06] hover:text-white"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Удалить"
                          onClick={() => {
                            onPresetsChange(controller.deletePreset(pr.id));
                            onNotify(`Пресет «${pr.name}» удалён`);
                          }}
                          className="rounded p-1 text-white/40 hover:bg-red-500/15 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Full reset */}
              <div className="pt-1">
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] py-2 text-[11.5px] text-white/50 transition-colors hover:border-red-400/40 hover:text-red-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Сбросить все настройки проекта
                  </button>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-red-400/35 bg-red-500/10 p-2">
                    <span className="flex-1 pl-1 text-[11px] text-red-200">Сбросить всё?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rounded-md px-2.5 py-1 text-[11px] text-white/70 hover:bg-white/10"
                    >
                      Отмена
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        controller.reset();
                        setConfirmReset(false);
                        onNotify('Все настройки сброшены');
                      }}
                      className="rounded-md bg-red-500/85 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-red-500"
                    >
                      Сбросить
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Minimal footer */}
        <footer className="flex shrink-0 items-center justify-between border-t border-white/[0.06] px-4 py-2 text-[10.5px] text-white/40">
          <span className="truncate">Автосохранение активно</span>
          <button
            type="button"
            onClick={onOpenApi}
            className="flex items-center gap-1 font-mono-raw text-[10px] text-white/55 transition-colors hover:text-[#d8b87c]"
          >
            <Code2 className="h-3 w-3" /> API v3.0
          </button>
        </footer>
      </div>

      {/* Desktop sleek vertical icon rail (pinned on outer right edge) */}
      <nav
        aria-label="Навигация панели"
        className="hidden w-[62px] shrink-0 flex-col items-center gap-1 border-l border-white/[0.07] bg-[#07090c] py-3 lg:flex"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.id === tab;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              title={`${item.label} (${item.en})`}
              className={`group relative flex w-[50px] flex-col items-center gap-1 rounded-xl py-2 transition-all ${
                active
                  ? 'bg-[#d8b87c]/14 text-[#f0d5a0]'
                  : 'text-white/42 hover:bg-white/[0.045] hover:text-white/80'
              }`}
            >
              {active && (
                <span className="absolute -left-[6px] top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-r bg-[#d8b87c]" />
              )}
              <Icon className="h-[17px] w-[17px]" strokeWidth={active ? 2 : 1.7} />
              <span className="text-[9px] font-medium leading-none tracking-[-0.01em]">{item.short}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
