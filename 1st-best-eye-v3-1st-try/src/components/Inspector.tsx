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
  Heart,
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
  BACKDROPS,
  BEHAVIOR_MODES,
  BUILTIN_PRESETS,
  CELL_FILLS,
  COLOR_MODES,
  CUSTOM_GLYPH_PRESETS,
  DEFAULT_ANATOMY_PARAMS,
  DEFAULT_CONFIG,
  EMOTION_LIST,
  EMOTIONS,
  IRIS_LIST,
  IRISES,
  LASH_COLORS,
  ORGANISM_LIST,
  RENDER_MODE_LIST,
  RENDER_MODES,
  resolveSkinPreviewHex,
  SKINS,
  sortCustomGlyphsPreview,
  type AnatomyId,
  type CustomSkinPreset,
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
  skinPresets: CustomSkinPreset[];
  onSkinPresetsChange: (presets: CustomSkinPreset[]) => void;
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
  { value: 'heart', label: 'Сердце' },
  { value: 'round', label: 'Круг' },
];

const HUMAN_PUPIL_SHAPES: { value: PupilShapeMode; label: string }[] = [
  { value: 'auto', label: 'Авто (эмоции)' },
  { value: 'round', label: 'Круглый' },
  { value: 'ovoid', label: 'Овоид' },
  { value: 'slit', label: 'Щель' },
  { value: 'diamond', label: 'Ромб' },
  { value: 'heart', label: 'Сердце' },
];

const HEART_SWATCHES = ['#ff609e', '#ff2e63', '#ff8fb8', '#d946ef', '#ff4d4d', '#ffb86c', '#7dd3fc', '#ffffff'];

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
    pixelSmoothing: false,
    colorMode: 'truecolor',
    backdrop: 'studio-halo',
    iris: isCurrent ? base.iris : meta.defaultIris,
    organism: isCurrent ? base.organism : meta.defaultOrganism,
    skin: isCurrent
      ? base.skin
      : {
          preset: meta.defaultSkin,
          customHex: SKINS.find((s) => s.id === meta.defaultSkin)?.swatch ?? '#dfc0ac',
          brightness: 0,
          saturation: 1,
          warmth: 0,
        },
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
  skinPresets,
  onSkinPresetsChange,
  paused,
  onTogglePause,
  onOpenApi,
  onCloseMobile,
  onNotify,
}: InspectorProps) {
  const [hoverPreview, setHoverPreview] = useState(true);
  const [presetName, setPresetName] = useState('');
  const [skinPresetName, setSkinPresetName] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeNav = NAV_ITEMS.find((n) => n.id === tab) ?? NAV_ITEMS[0];
  const activeAnatomy = ANATOMIES[config.anatomy];
  const activeEmotion = EMOTIONS[config.emotion];
  const activeRender = RENDER_MODES[config.renderMode];
  const params = config.anatomyParams[config.anatomy];
  const defaultParams = DEFAULT_ANATOMY_PARAMS[config.anatomy];
  const isEntity = config.anatomy === 'entity';
  const isFem = config.anatomy === 'feminine';
  const isPixel = config.renderMode === 'pixel';

  const compiledCustom = useMemo(
    () => sortCustomGlyphsPreview(config.customGlyphs, config.customGlyphsAutoSort, config.customGlyphsInvert),
    [config.customGlyphs, config.customGlyphsAutoSort, config.customGlyphsInvert],
  );
  const profilePresets = useMemo(
    () => BUILTIN_PRESETS.filter((p) => p.anatomy === config.anatomy),
    [config.anatomy],
  );
  const idealizedIrises = useMemo(() => IRIS_LIST.filter((i) => i.group === 'idealized'), []);
  const organicIrises = useMemo(() => IRIS_LIST.filter((i) => i.group === 'organic'), []);
  const resolvedSkinHex = useMemo(() => resolveSkinPreviewHex(config.skin), [config.skin]);
  const skinSig = `${config.skin.preset}-${config.skin.customHex}-${config.skin.brightness.toFixed(2)}-${config.skin.saturation.toFixed(2)}-${config.skin.warmth.toFixed(2)}`;

  const activeSkinLabel =
    config.skin.preset === 'custom'
      ? `Свой (${resolvedSkinHex})`
      : (SKINS.find((s) => s.id === config.skin.preset)?.label ?? config.skin.preset);

  const skinIsTuned =
    Math.abs(config.skin.brightness) > 0.008 ||
    Math.abs(config.skin.saturation - 1) > 0.008 ||
    Math.abs(config.skin.warmth) > 0.008;

  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const signedPct = (v: number) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`;
  const mul = (v: number) => `${v.toFixed(2)}×`;

  const selectTab = (next: InspectorTab) => {
    controller.setPreview(null);
    setConfirmReset(false);
    onTabChange(next);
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
        skin: { ...DEFAULT_CONFIG.skin },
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
      controller.setHeart({ ...DEFAULT_CONFIG.heart });
      controller.setPupilEmotions({ ...DEFAULT_CONFIG.pupilEmotions });
      onNotify(`Профиль ${activeAnatomy.label} сброшен`);
    } else if (tab === 'emotions') {
      controller.setEmotion('neutral', 0.9);
      onNotify('Эмоция: нейтрально');
    } else if (tab === 'rendering') {
      controller.setConfig({
        renderMode: 'ascii',
        cellFill: 'veil',
        pixelMode: 'hd',
        pixelSmoothing: true,
        pixelDither: true,
        pixelGrid: false,
        customGlyphs: DEFAULT_CONFIG.customGlyphs,
        customGlyphsAutoSort: true,
        customGlyphsInvert: false,
        customGlyphsContours: true,
      });
      onNotify('Рендеринг сброшен');
    }
  };

  const handleSavePreset = () => {
    const label = presetName.trim() || `${activeAnatomy.label} · ${IRISES[config.iris].label}`;
    controller.savePreset(label);
    onPresetsChange(controller.getUserPresets());
    setPresetName('');
    onNotify(`Пресет «${label}» сохранён`);
  };

  const handleSaveSkinPreset = () => {
    const label = skinPresetName.trim() || activeSkinLabel.slice(0, 22);
    onSkinPresetsChange(controller.saveCustomSkinPreset(label));
    setSkinPresetName('');
    onNotify(`Оттенок «${label}» сохранён`);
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

  const heartControls = (
    <div className="space-y-3">
      <ToggleRow
        label="Сердцевидный зрачок"
        hint="Включает геометрическое сердце в режиме «Влюблённость»"
        checked={config.heart.enabled}
        onChange={(v) => controller.setHeart({ enabled: v })}
      />
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[12px]">
          <span className="text-[#d7d3cb]">Цвет сердца</span>
          <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-white/12 bg-black/40 px-2 py-0.5 font-mono-raw text-[10.5px] text-white/75">
            <span className="h-3 w-3 rounded-sm border border-white/25" style={{ backgroundColor: config.heart.colorHex }} />
            {config.heart.colorHex.toUpperCase()}
            <input
              type="color"
              value={config.heart.colorHex}
              onChange={(e) => controller.setHeart({ colorHex: e.target.value })}
              className="sr-only"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {HEART_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => controller.setHeart({ colorHex: hex })}
              className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                config.heart.colorHex.toLowerCase() === hex ? 'ring-2 ring-[#ff609e] ring-offset-1 ring-offset-[#0a0c10]' : 'border-white/20'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </div>
      <SliderRow label="Размер сердца" value={config.heart.size} min={0.24} max={0.72} defaultValue={0.48} accent={config.heart.colorHex} format={pct} onChange={(v) => controller.setHeart({ size: v })} />
      <SliderRow label="Интенсивность эффекта" value={config.heart.intensity} min={0} max={1.5} defaultValue={1.0} accent={config.heart.colorHex} format={pct} onChange={(v) => controller.setHeart({ intensity: v })} />
      <SliderRow label="Свечение" value={config.heart.glow} min={0} max={1.8} defaultValue={0.85} accent={config.heart.colorHex} format={pct} onChange={(v) => controller.setHeart({ glow: v })} />
      <SliderRow label="Скорость пульсации" value={config.heart.pulseSpeed} min={0} max={3.2} defaultValue={1.25} accent={config.heart.colorHex} format={(v) => `${v.toFixed(2)} Гц`} onChange={(v) => controller.setHeart({ pulseSpeed: v })} />
      <SliderRow label="Выраженность пульсации" value={config.heart.pulseAmount} min={0} max={0.22} step={0.005} defaultValue={0.075} accent={config.heart.colorHex} format={pct} onChange={(v) => controller.setHeart({ pulseAmount: v })} />
    </div>
  );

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
                className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[10.5px] text-white/60 transition-colors hover:border-white/20 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" /> Сброс
              </button>
            )}
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="rounded-lg border border-white/[0.08] p-1 text-white/60 hover:text-white lg:hidden"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </header>

        <div key={tab} className="panel-in ui-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3.5">
          {/* ===================================================== OVERVIEW */}
          {tab === 'overview' && (
            <>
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
                        className={`overflow-hidden rounded-xl border text-left transition-all ${
                          active
                            ? 'border-[#d8b87c]/85 bg-[#d8b87c]/12'
                            : 'border-white/[0.075] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <EyeThumbnail
                          config={pCfg}
                          cacheKey={`ov-an-${m.id}-${pCfg.iris}-${pCfg.organism}-${m.id === 'entity' ? 'e' : skinSig}`}
                          width={140}
                          height={84}
                          zoom={1.25}
                          className="h-[52px] w-full"
                          alt={m.label}
                        />
                        <div className="px-2 py-1.5">
                          <div className={`truncate text-[11px] font-medium ${active ? 'text-[#f3d9a4]' : 'text-[#eae6de]'}`}>
                            {m.label}
                          </div>
                          <div className="truncate font-mono-raw text-[8.5px] text-white/38">
                            {m.id === 'feminine' ? 'v2 base' : 'v1 base'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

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
                    className="shrink-0 rounded-md border border-white/[0.08] px-2 py-1 text-[10.5px] text-white/60 hover:border-white/20 hover:text-white"
                  >
                    Все 12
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
                          style={{ backgroundColor: em.accent, opacity: active ? 1 : 0.72 }}
                        />
                        {em.label}
                      </button>
                    );
                  })}
                </div>
              </div>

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
                  <span>
                    Текущий: <span className="text-white/75">{activeRender.label}</span>
                  </span>
                  <span className="font-mono-raw text-[10px]">
                    {isPixel ? (config.pixelMode === 'hd' ? 'HD RGB' : 'ANSI ▀/▄') : config.cellFill}
                  </span>
                </div>
              </div>

              {!isEntity && (
                <div className="space-y-2">
                  <SectionLabel
                    action={
                      <button
                        type="button"
                        onClick={() => selectTab('appearance')}
                        className="flex items-center gap-0.5 text-[11px] text-[#d8b87c]/85 hover:text-[#f0d5a0]"
                      >
                        Настроить <ArrowRight className="h-3 w-3" />
                      </button>
                    }
                  >
                    Оттенок кожи · {activeSkinLabel}
                  </SectionLabel>
                  <div className="grid grid-cols-9 gap-1.5">
                    {SKINS.map((sk) => {
                      const active = config.skin.preset === sk.id;
                      return (
                        <button
                          key={sk.id}
                          type="button"
                          title={sk.label}
                          onClick={() => controller.setSkinPreset(sk.id)}
                          className={`aspect-square rounded-full transition-transform hover:scale-110 ${
                            active
                              ? 'ring-2 ring-[#d8b87c] ring-offset-2 ring-offset-[#0a0c10]'
                              : sk.id === 'deep-black'
                                ? 'ring-1 ring-white/40'
                                : 'ring-1 ring-white/20'
                          }`}
                          style={{ backgroundColor: sk.swatch }}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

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
                  <div className="text-[9.5px] text-white/40">{telemetry.frameMs.toFixed(1)} мс</div>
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
                      className={`group w-full overflow-hidden rounded-2xl border text-left transition-colors ${
                        active
                          ? 'border-[#d8b87c]/85 bg-[#d8b87c]/[0.08]'
                          : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20'
                      }`}
                    >
                      <EyeThumbnail
                        config={pCfg}
                        cacheKey={`an-card-${m.id}-${pCfg.iris}-${pCfg.organism}-${m.id === 'entity' ? 'e' : skinSig}`}
                        width={300}
                        height={138}
                        zoom={1.18}
                        className="h-[112px] w-full"
                        alt={m.label}
                      />
                      <div className="p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className={`text-[14px] font-semibold ${active ? 'text-[#f3d9a4]' : 'text-[#f0ece4]'}`}>
                              {m.label}
                            </span>
                            <span className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono-raw text-[9px] text-white/60">
                              {m.origin}
                            </span>
                          </div>
                          {active && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#d8b87c] text-[#141009]">
                              <Check className="h-3 w-3" strokeWidth={2.6} />
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-white/50">{m.desc}</p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {m.traits.map((tr) => (
                            <span
                              key={tr}
                              className="rounded-md border border-white/[0.07] bg-black/30 px-2 py-0.5 text-[9.5px] text-white/60"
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

              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2">
                <ToggleRow
                  label="Подбирать фирменный стиль при смене"
                  hint="Сохраняет выбранные вами крайние оттенки кожи при смене Masculine ↔ Feminine"
                  checked={config.syncAnatomyLook}
                  onChange={(v) => controller.setConfig({ syncAnatomyLook: v })}
                />
              </div>

              <div className="space-y-2">
                <SectionLabel>Готовые образы · {activeAnatomy.label}</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {profilePresets.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => {
                        controller.applyPreset(pr);
                        onNotify(`Применён образ «${pr.name}»`);
                      }}
                      className="flex items-center gap-2 rounded-xl border border-white/[0.075] bg-white/[0.025] p-2 text-left transition-colors hover:border-[#d8b87c]/55 hover:bg-white/[0.05]"
                    >
                      <span
                        className="h-6 w-6 shrink-0 rounded-full border border-white/20"
                        style={{ background: `radial-gradient(circle, ${pr.swatch[1]} 44%, ${pr.swatch[0]} 48%)` }}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[11px] font-medium text-[#ece8e1]">{pr.name}</div>
                        <div className="truncate text-[9.5px] text-white/40">{pr.subtitle}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ==================================================== RENDERING */}
          {tab === 'rendering' && (
            <>
              <button
                type="button"
                onClick={() => controller.setRenderMode('pixel')}
                className={`w-full overflow-hidden rounded-2xl border text-left transition-all ${
                  isPixel ? 'border-[#d8b87c]/85 bg-[#d8b87c]/10' : 'border-white/[0.08] bg-white/[0.025] hover:border-white/20'
                }`}
              >
                <EyeThumbnail
                  config={{ ...config, emotion: 'neutral', renderMode: 'pixel', showSpores: false }}
                  cacheKey={`rm-pix-${config.anatomy}-${config.iris}-${config.organism}-${skinSig}-${config.colorMode}`}
                  width={300}
                  height={118}
                  zoom={1.2}
                  className="h-[96px] w-full"
                  alt="Pixel RGB"
                />
                <div className="p-3">
                  <div className="flex items-center justify-between">
                    <span className={`text-[13.5px] font-semibold ${isPixel ? 'text-[#f3d9a4]' : 'text-[#f0ece4]'}`}>
                      Pixel RGB (24-bit)
                    </span>
                    <span className="rounded bg-[#d8b87c]/20 px-1.5 py-0.5 font-mono-raw text-[9.5px] text-[#f0d5a0]">
                      RUST RGBA
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-white/48">
                    Прямой вывод буфера Rust/WASM в Canvas без лишних аллокаций, с адаптивным AA и дизерингом.
                  </p>
                </div>
              </button>

              {isPixel && (
                <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
                  <Segmented
                    value={config.pixelMode}
                    options={[
                      { value: 'halfblock', label: 'Half-block ▀/▄' },
                      { value: 'hd', label: 'HD RGB' },
                    ]}
                    onChange={(v) => controller.setConfig({ pixelMode: v })}
                  />
                  <ToggleRow
                    label="Сглаживание краёв (AA)"
                    checked={config.pixelSmoothing}
                    onChange={(v) => controller.setConfig({ pixelSmoothing: v })}
                  />
                  <ToggleRow
                    label="Дизеринг Bayer 4×4"
                    checked={config.pixelDither}
                    onChange={(v) => controller.setConfig({ pixelDither: v })}
                  />
                  <ToggleRow
                    label="Сетка пикселей"
                    checked={config.pixelGrid}
                    onChange={(v) => controller.setConfig({ pixelGrid: v })}
                  />
                </div>
              )}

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
                          cacheKey={`rm-${m.id}-${config.anatomy}-${config.iris}-${config.organism}-${skinSig}-${config.colorMode}-${config.cellFill}-${customSig}`}
                          width={176}
                          height={84}
                          cellW={4.1}
                          zoom={1.26}
                          className="h-[66px] w-full"
                          alt={m.label}
                        />
                        <div className="p-2">
                          <div className="flex items-center justify-between gap-1">
                            <span className={`truncate text-[11px] font-medium ${active ? 'text-[#f3d9a4]' : 'text-[#eae6de]'}`}>
                              {m.label}
                            </span>
                            {m.badge && (
                              <span className="shrink-0 rounded bg-white/[0.08] px-1 py-0.5 font-mono-raw text-[8.5px] text-white/65">
                                {m.badge}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate font-mono-raw text-[9.5px] text-white/38">
                            {m.id === 'custom' ? compiledCustom.join('') : m.sample}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
                <SectionLabel
                  action={
                    <span className="font-mono-raw text-[10px] text-[#d8b87c]">
                      {compiledCustom.length} симв.
                    </span>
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
                  className="font-mono-raw w-full rounded-lg border border-white/[0.1] bg-black/50 px-2.5 py-2 text-[12px] text-[#f2eee7] outline-none focus:border-[#d8b87c]"
                />
                <div className="flex items-center justify-between gap-2 rounded-md bg-black/35 px-2.5 py-1.5 font-mono-raw text-[10.5px]">
                  <span className="text-white/35">тень → свет</span>
                  <span className="truncate text-[#e6c992]">{compiledCustom.join(' ')}</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {CUSTOM_GLYPH_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => controller.setCustomGlyphs(p.glyphs, { activate: true })}
                      className="rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[10px] text-white/65 hover:border-[#d8b87c]/45 hover:text-white"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="space-y-1 border-t border-white/[0.06] pt-2">
                  <ToggleRow label="Автосортировка по плотности" checked={config.customGlyphsAutoSort} onChange={(v) => controller.setConfig({ customGlyphsAutoSort: v })} />
                  <ToggleRow label="Инвертировать порядок" checked={config.customGlyphsInvert} onChange={(v) => controller.setConfig({ customGlyphsInvert: v })} />
                  <ToggleRow label="Направленные контуры (/ \ | -)" checked={config.customGlyphsContours} onChange={(v) => controller.setConfig({ customGlyphsContours: v })} />
                </div>
              </div>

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
                  onChange={(v) => controller.setConfig({ density: v })}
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
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#7ea2cc]/45 bg-[#7ea2cc]/14 py-1.5 text-[11.5px] font-medium text-[#b9d6f5] hover:bg-[#7ea2cc]/24"
                  >
                    <Droplets className="h-3.5 w-3.5" />
                    Пустить слезу сейчас
                  </button>
                )}
                {config.emotion === 'rage' && !isEntity && (
                  <ToggleRow
                    label="Узкий вертикальный зрачок"
                    hint={`Степень сужения сейчас: ${Math.round(telemetry.rageSlit * 100)}%`}
                    checked={config.pupilEmotions.rageSlitEnabled}
                    onChange={(v) => controller.setPupilEmotions({ rageSlitEnabled: v })}
                  />
                )}
                {config.emotion === 'love' && (
                  <div className="space-y-2.5 border-t border-white/[0.06] pt-2.5">
                    <SliderRow
                      label="Макс. расширение зрачка"
                      value={config.pupilEmotions.loveMaxDilation}
                      min={0.60}
                      max={0.92}
                      defaultValue={0.87}
                      accent="#f0b88a"
                      format={pct}
                      onChange={(v) => controller.setPupilEmotions({ loveMaxDilation: v })}
                    />
                    <SliderRow
                      label="Интенсивность эффекта"
                      value={config.pupilEmotions.loveIntensity}
                      min={0}
                      max={1.5}
                      defaultValue={1.0}
                      accent="#f0b88a"
                      format={pct}
                      onChange={(v) => controller.setPupilEmotions({ loveIntensity: v })}
                    />
                  </div>
                )}
                {config.emotion === 'strongly-in-love' && (
                  <div className="border-t border-white/[0.06] pt-2.5">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-[#ff9cc2]">
                      <Heart className="h-3.5 w-3.5 fill-[#ff609e]/40 text-[#ff609e]" />
                      Настройки зрачка-сердечка
                    </div>
                    {heartControls}
                  </div>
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
                    showSpores: false,
                  };
                  return (
                    <button
                      key={em.id}
                      type="button"
                      onClick={() => controller.setEmotion(em.id)}
                      onMouseEnter={() => hoverPreview && controller.setPreview({ emotion: em.id })}
                      onMouseLeave={() => controller.setPreview(null)}
                      className={`flex w-full items-center gap-3 overflow-hidden rounded-xl border p-1.5 text-left transition-all ${
                        active
                          ? 'border-[#d8b87c]/85 bg-[#d8b87c]/10'
                          : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                      }`}
                    >
                      <EyeThumbnail
                        config={pCfg}
                        emotion={em.id}
                        cacheKey={`em-${em.id}-${config.anatomy}-${config.iris}-${config.organism}-${skinSig}-${config.heart.colorHex}-${config.pupilEmotions.loveMaxDilation.toFixed(2)}`}
                        width={126}
                        height={74}
                        zoom={1.24}
                        className="h-[54px] w-[90px] shrink-0 rounded-lg"
                        alt={em.label}
                      />
                      <div className="min-w-0 flex-1 pr-1">
                        <div className="flex items-center gap-1.5">
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: em.accent }} />
                          <span className={`truncate text-[12.5px] font-medium ${active ? 'text-[#f3d9a4]' : 'text-[#ece8e1]'}`}>
                            {em.label}
                          </span>
                          {em.badge && (
                            <span
                              className="shrink-0 rounded px-1 py-0.5 font-mono-raw text-[8px] font-semibold"
                              style={{ backgroundColor: `${em.accent}25`, color: em.accent }}
                            >
                              {em.badge}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-white/45">{em.cue}</p>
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
              <div className="space-y-3">
                <div className="space-y-2">
                  <SectionLabel action={<span className="text-[11px] text-white/55">{IRISES[config.iris].label}</span>}>
                    Радужка · Идеализированные
                  </SectionLabel>
                  <div className="grid grid-cols-7 gap-2">
                    {idealizedIrises.map((ir) => {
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
                <div className="space-y-2">
                  <SectionLabel>Радужка · Органические</SectionLabel>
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
                <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                  <SectionLabel
                    action={
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/30"
                          style={{ backgroundColor: resolvedSkinHex }}
                        />
                        <span className="max-w-[140px] truncate text-[11px] text-white/65">{activeSkinLabel}</span>
                      </div>
                    }
                  >
                    Цвет кожи век
                  </SectionLabel>

                  {/* 9 curated presets from porcelain-white to deep-black */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {SKINS.map((sk) => {
                      const active = config.skin.preset === sk.id;
                      return (
                        <button
                          key={sk.id}
                          type="button"
                          onClick={() => controller.setSkinPreset(sk.id)}
                          onMouseEnter={() =>
                            hoverPreview &&
                            controller.setPreview({
                              skin: { ...config.skin, preset: sk.id, customHex: sk.swatch },
                            })
                          }
                          onMouseLeave={() => controller.setPreview(null)}
                          className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-[10.5px] transition-colors ${
                            active
                              ? 'border-[#d8b87c]/85 bg-[#d8b87c]/14 text-[#f4dfb6]'
                              : 'border-white/[0.07] bg-black/25 text-white/65 hover:border-white/25 hover:text-white'
                          }`}
                        >
                          <span
                            className={`h-4 w-4 shrink-0 rounded-full ${
                              sk.id === 'deep-black' ? 'ring-1 ring-white/45' : 'ring-1 ring-white/25'
                            }`}
                            style={{ backgroundColor: sk.swatch }}
                          />
                          <span className="truncate">{sk.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom color picker + Brightness / Saturation / Warmth */}
                  <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-[12px]">
                    <span className="text-[#d7d3cb]">Свой базовый оттенок</span>
                    <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/14 bg-black/45 px-2.5 py-1 font-mono-raw text-[10.5px] text-white/80 hover:border-[#d8b87c]/60">
                      <span
                        className="h-3.5 w-3.5 rounded-sm border border-white/30"
                        style={{ backgroundColor: config.skin.customHex }}
                      />
                      {config.skin.customHex.toUpperCase()}
                      <input
                        type="color"
                        value={config.skin.customHex}
                        onChange={(e) => controller.setSkin({ preset: 'custom', customHex: e.target.value })}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div className="space-y-2.5">
                    <SliderRow label="Яркость кожи" value={config.skin.brightness} min={-0.5} max={0.5} step={0.01} defaultValue={0} format={signedPct} onChange={(v) => controller.setSkin({ brightness: v })} />
                    <SliderRow label="Насыщенность кожи" value={config.skin.saturation} min={0} max={1.8} step={0.01} defaultValue={1} format={pct} onChange={(v) => controller.setSkin({ saturation: v })} />
                    <SliderRow label="Теплота (холод ↔ тепло)" value={config.skin.warmth} min={-1} max={1} step={0.02} defaultValue={0} format={signedPct} onChange={(v) => controller.setSkin({ warmth: v })} />
                  </div>

                  {skinIsTuned && (
                    <button
                      type="button"
                      onClick={() => controller.setSkin({ brightness: 0, saturation: 1, warmth: 0 })}
                      className="text-[10.5px] text-[#d8b87c]/85 hover:underline"
                    >
                      Сбросить тон кожи к базе пресета
                    </button>
                  )}

                  {/* Save custom skin preset */}
                  <div className="space-y-2 border-t border-white/[0.06] pt-2.5">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={skinPresetName}
                        onChange={(e) => setSkinPresetName(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSaveSkinPreset()}
                        placeholder="Название оттенка…"
                        className="min-w-0 flex-1 rounded-lg border border-white/[0.09] bg-black/45 px-2.5 py-1.5 text-[11.5px] text-[#f0ece4] outline-none placeholder:text-white/30 focus:border-[#d8b87c]"
                      />
                      <button
                        type="button"
                        onClick={handleSaveSkinPreset}
                        className="flex shrink-0 items-center gap-1 rounded-lg border border-[#d8b87c]/45 bg-[#d8b87c]/14 px-2.5 py-1.5 text-[11px] font-medium text-[#f3d9a4] hover:bg-[#d8b87c]/24"
                      >
                        <BookmarkPlus className="h-3.5 w-3.5" /> Сохранить
                      </button>
                    </div>
                    {skinPresets.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {skinPresets.map((sp) => (
                          <div
                            key={sp.id}
                            className="flex items-center gap-1 rounded-full border border-white/[0.1] bg-black/35 py-0.5 pl-1 pr-1.5 text-[10.5px]"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                controller.setSkin(sp.settings);
                                onNotify(`Оттенок «${sp.name}»`);
                              }}
                              className="flex items-center gap-1.5 text-white/75 hover:text-white"
                            >
                              <span className="h-3.5 w-3.5 rounded-full border border-white/30" style={{ backgroundColor: sp.swatch }} />
                              <span>{sp.name}</span>
                            </button>
                            <button
                              type="button"
                              title="Удалить оттенок"
                              onClick={() => onSkinPresetsChange(controller.deleteCustomSkinPreset(sp.id))}
                              className="text-white/35 hover:text-red-300"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Lash color */}
                  <div className="space-y-2 border-t border-white/[0.06] pt-2.5">
                    <SectionLabel action={<span className="text-[11px] text-white/55">{LASH_COLORS.find((l) => l.id === config.lashColor)?.label}</span>}>
                      Цвет ресниц
                    </SectionLabel>
                    <div className="grid grid-cols-6 gap-2">
                      {LASH_COLORS.map((lc) => {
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

              <div className="space-y-2">
                <SectionLabel>Цветовая палитра (ANSI / стилизованные)</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {COLOR_MODES.map((cm) => {
                    const active = config.colorMode === cm.id;
                    return (
                      <button
                        key={cm.id}
                        type="button"
                        onClick={() => controller.setColorMode(cm.id)}
                        onMouseEnter={() => hoverPreview && controller.setPreview({ colorMode: cm.id })}
                        onMouseLeave={() => controller.setPreview(null)}
                        className={`rounded-lg border p-2 text-left transition-all ${
                          active ? 'border-[#d8b87c]/80 bg-[#d8b87c]/10' : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <div className="h-2 w-full rounded-full" style={{ background: `linear-gradient(90deg, ${cm.stops.join(', ')})` }} />
                        <div className={`mt-1.5 truncate text-[11px] font-medium ${active ? 'text-[#f3d9a4]' : 'text-white/75'}`}>
                          {cm.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <SectionLabel>Фон сцены</SectionLabel>
                <div className="flex flex-wrap gap-1.5">
                  {BACKDROPS.map((bd) => {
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
                  {config.backdrop === 'custom' && (
                    <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-black/45 px-2.5 py-1 font-mono-raw text-[10.5px] text-white/75">
                      <span className="h-3 w-3 rounded-sm border border-white/25" style={{ backgroundColor: config.customBgHex }} />
                      {config.customBgHex}
                      <input
                        type="color"
                        value={config.customBgHex}
                        onChange={(e) => controller.setConfig({ customBgHex: e.target.value })}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <SectionLabel>Свет, цвет и детали</SectionLabel>
                <SliderRow label="Освещение (рефлекс)" value={config.light} min={0} max={1} defaultValue={DEFAULT_CONFIG.light} format={pct} onChange={(v) => controller.setConfig({ light: v })} />
                <SliderRow label="Яркость" value={config.brightness} min={0.55} max={1.5} defaultValue={1} format={pct} onChange={(v) => controller.setConfig({ brightness: v })} />
                <SliderRow label="Контрастность" value={config.contrast} min={0.6} max={1.6} defaultValue={1} format={pct} onChange={(v) => controller.setConfig({ contrast: v })} />
                <SliderRow label="Насыщенность" value={config.saturation} min={0} max={1.8} defaultValue={1} format={pct} onChange={(v) => controller.setConfig({ saturation: v })} />
                <SliderRow label="Отражения и блики" value={config.reflections} min={0} max={1.8} defaultValue={1} format={pct} onChange={(v) => controller.setConfig({ reflections: v })} />
                <SliderRow label="Детализация" value={config.detail} min={0.25} max={1.5} defaultValue={1} format={pct} onChange={(v) => controller.setConfig({ detail: v })} />
                <SliderRow label={isPixel ? 'Плотность пикселей' : 'Плотность символов'} value={config.density} min={0.6} max={1.5} step={0.02} defaultValue={DEFAULT_CONFIG.density} format={mul} onChange={(v) => controller.setConfig({ density: v })} />
                <SliderRow label="Масштаб" value={config.zoom} min={0.65} max={1.9} step={0.02} defaultValue={1} format={mul} onChange={(v) => controller.setConfig({ zoom: v })} />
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
                        className={`rounded-xl border p-2.5 text-left transition-colors ${
                          active ? 'border-[#d8b87c]/80 bg-[#d8b87c]/12' : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <div className={`text-[12px] font-medium ${active ? 'text-[#f3d9a4]' : 'text-[#ece8e1]'}`}>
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
                    <button
                      type="button"
                      onClick={() => {
                        controller.clearGaze();
                        controller.setBehavior('follow');
                      }}
                      className="text-[10.5px] text-[#d8b87c]/85 hover:underline"
                    >
                      Сбросить фиксацию
                    </button>
                  }
                >
                  Управление взглядом
                </SectionLabel>
                <GazePad
                  yaw={telemetry.yaw}
                  pitch={telemetry.pitch}
                  onChange={(y, p, pin) => {
                    controller.setBehavior('manual');
                    controller.lookAt(y, p, { pin });
                  }}
                />
              </div>

              <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <SectionLabel>Динамика и микродвижения</SectionLabel>
                <SliderRow label="Скорость анимации" value={config.speed} min={0.2} max={2.5} defaultValue={1} format={mul} onChange={(v) => controller.setConfig({ speed: v })} />
                <SliderRow label="Частота моргания" value={config.blinkRate} min={0} max={3} defaultValue={1} format={mul} onChange={(v) => controller.setConfig({ blinkRate: v })} />
                <SliderRow label="Органичность" value={config.organicity} min={0} max={1.4} defaultValue={DEFAULT_CONFIG.organicity} format={pct} onChange={(v) => controller.setConfig({ organicity: v })} />
                <SliderRow label="Плавность эмоций" value={config.smoothness} min={0.3} max={2.2} defaultValue={1} format={mul} onChange={(v) => controller.setConfig({ smoothness: v })} />
                <div className="space-y-1 border-t border-white/[0.06] pt-2">
                  {isEntity && (
                    <ToggleRow label="Био-нити и реснички" checked={config.showFilaments} onChange={(v) => controller.setConfig({ showFilaments: v })} />
                  )}
                  <ToggleRow label="Плавающие частицы / споры" checked={config.showSpores} onChange={(v) => controller.setConfig({ showSpores: v })} />
                </div>
              </div>
            </>
          )}

          {/* ================================================ CUSTOMIZATION */}
          {tab === 'customization' && (
            <>
              <Accordion title="Форма и пропорции век" subtitle={activeAnatomy.label} defaultOpen>
                <SliderRow label="Ширина разреза" value={params.eyeWidth} min={0.78} max={1.24} defaultValue={defaultParams.eyeWidth} format={mul} onChange={(v) => controller.setAnatomyParams({ eyeWidth: v })} />
                <SliderRow label="Открытость" value={params.eyeOpenness} min={0.65} max={1.35} defaultValue={defaultParams.eyeOpenness} format={mul} onChange={(v) => controller.setAnatomyParams({ eyeOpenness: v })} />
                <SliderRow label="Наклон уголка (canthal tilt)" value={params.canthalTilt} min={-0.18} max={0.26} defaultValue={defaultParams.canthalTilt} onChange={(v) => controller.setAnatomyParams({ canthalTilt: v })} />
                <SliderRow label="Дуга верхнего века" value={params.upperArch} min={0.6} max={1.4} defaultValue={defaultParams.upperArch} format={mul} onChange={(v) => controller.setAnatomyParams({ upperArch: v })} />
                <SliderRow label="Изгиб нижнего века" value={params.lowerCurve} min={0.45} max={1.45} defaultValue={defaultParams.lowerCurve} format={mul} onChange={(v) => controller.setAnatomyParams({ lowerCurve: v })} />
                <SliderRow label="Высота складки" value={params.creaseHeight} min={0.4} max={1.6} defaultValue={defaultParams.creaseHeight} format={mul} onChange={(v) => controller.setAnatomyParams({ creaseHeight: v })} />
                <SliderRow label="Нависание (hooding)" value={params.hooding} min={0} max={1.3} defaultValue={defaultParams.hooding} format={pct} onChange={(v) => controller.setAnatomyParams({ hooding: v })} />
              </Accordion>

              <Accordion title="Радужка и зрачок" subtitle="Геометрия, Love и Rage">
                <div className="space-y-1.5">
                  <SectionLabel>Форма зрачка</SectionLabel>
                  <div className="flex flex-wrap gap-1.5">
                    {(isEntity ? ENTITY_PUPIL_SHAPES : HUMAN_PUPIL_SHAPES).map((sh) => {
                      const active = params.pupilShape === sh.value;
                      return (
                        <button
                          key={sh.value}
                          type="button"
                          onClick={() => controller.setAnatomyParams({ pupilShape: sh.value })}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] transition-colors ${
                            active ? 'border-[#d8b87c] bg-[#d8b87c]/16 text-[#f3d9a4]' : 'border-white/[0.08] bg-black/30 text-white/60 hover:text-white'
                          }`}
                        >
                          {sh.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <SliderRow label="Масштаб зрачка" value={config.pupilScale} min={0.4} max={2.0} defaultValue={1} format={mul} onChange={(v) => controller.setConfig({ pupilScale: v })} />
                <SliderRow label="Размер радужки" value={params.irisSize} min={0.72} max={1.28} defaultValue={defaultParams.irisSize} format={mul} onChange={(v) => controller.setAnatomyParams({ irisSize: v })} />
                {!isEntity && (
                  <SliderRow label="Овальность радужки" value={params.irisOval} min={0.9} max={1.16} defaultValue={defaultParams.irisOval} format={mul} onChange={(v) => controller.setAnatomyParams({ irisOval: v })} />
                )}
                <SliderRow label="Лимбальное кольцо" value={params.limbalStrength} min={0.2} max={1.8} defaultValue={defaultParams.limbalStrength} format={mul} onChange={(v) => controller.setAnatomyParams({ limbalStrength: v })} />
                <SliderRow label="Свечение радужки" value={params.irisGlow} min={0} max={1.85} defaultValue={defaultParams.irisGlow} format={pct} onChange={(v) => controller.setAnatomyParams({ irisGlow: v })} />
                <SliderRow label="Капилляры склеры" value={params.veinAmount} min={0} max={1.6} defaultValue={defaultParams.veinAmount} format={pct} onChange={(v) => controller.setAnatomyParams({ veinAmount: v })} />
                <div className="space-y-2 border-t border-white/[0.06] pt-2">
                  {!isEntity && (
                    <ToggleRow
                      label="Щелевидный зрачок при ярости"
                      checked={config.pupilEmotions.rageSlitEnabled}
                      onChange={(v) => controller.setPupilEmotions({ rageSlitEnabled: v })}
                    />
                  )}
                  <SliderRow
                    label="Love: макс. расширение"
                    value={config.pupilEmotions.loveMaxDilation}
                    min={0.60}
                    max={0.92}
                    defaultValue={0.87}
                    accent="#f0b88a"
                    format={pct}
                    onChange={(v) => controller.setPupilEmotions({ loveMaxDilation: v })}
                  />
                  <SliderRow
                    label="Love: интенсивность"
                    value={config.pupilEmotions.loveIntensity}
                    min={0}
                    max={1.5}
                    defaultValue={1.0}
                    accent="#f0b88a"
                    format={pct}
                    onChange={(v) => controller.setPupilEmotions({ loveIntensity: v })}
                  />
                </div>
              </Accordion>

              <Accordion title="Зрачок-сердечко" subtitle="Strongly in Love" badge="♥">
                {heartControls}
              </Accordion>

              {isEntity ? (
                <Accordion title="Оболочка и био-нити" subtitle="Параметры Entity">
                  <SliderRow label="Длина нитей" value={params.filamentLength} min={0.25} max={1.65} defaultValue={1} format={mul} onChange={(v) => controller.setAnatomyParams({ filamentLength: v })} />
                  <SliderRow label="Глубина складок мантии" value={params.mantlePleats} min={0.15} max={1.7} defaultValue={1} format={mul} onChange={(v) => controller.setAnatomyParams({ mantlePleats: v })} />
                </Accordion>
              ) : (
                <Accordion title={isFem ? 'Ресницы, стрелка и бровь' : 'Ресницы и контур век'}>
                  <SliderRow label="Длина ресниц" value={params.lashLength} min={0} max={1.7} defaultValue={defaultParams.lashLength} format={mul} onChange={(v) => controller.setAnatomyParams({ lashLength: v })} />
                  <SliderRow label="Густота ресниц" value={params.lashDensity} min={0} max={1.5} defaultValue={defaultParams.lashDensity} format={pct} onChange={(v) => controller.setAnatomyParams({ lashDensity: v })} />
                  <SliderRow label="Изгиб ресниц" value={params.lashCurl} min={0.25} max={1.7} defaultValue={defaultParams.lashCurl} format={mul} onChange={(v) => controller.setAnatomyParams({ lashCurl: v })} />
                  <SliderRow label="Нижние ресницы" value={params.lowerLashes} min={0} max={1.6} defaultValue={defaultParams.lowerLashes} format={pct} onChange={(v) => controller.setAnatomyParams({ lowerLashes: v })} />
                  <SliderRow label="Линия роста / подводка" value={params.lashLine} min={0.2} max={1.6} defaultValue={defaultParams.lashLine} format={mul} onChange={(v) => controller.setAnatomyParams({ lashLine: v })} />
                  <SliderRow label="Стрелка внешнего уголка" value={params.wingLength} min={0} max={1.6} defaultValue={defaultParams.wingLength} format={pct} onChange={(v) => controller.setAnatomyParams({ wingLength: v })} />
                  {isFem && (
                    <div className="space-y-2 border-t border-white/[0.06] pt-2">
                      <ToggleRow
                        label="Отображать бровь (v2)"
                        hint="По умолчанию скрыто — только отдельный глаз"
                        checked={params.browVisible}
                        onChange={(v) => controller.setAnatomyParams({ browVisible: v })}
                      />
                      {params.browVisible && (
                        <>
                          <SliderRow label="Изгиб брови" value={params.browArch} min={-0.3} max={0.6} defaultValue={defaultParams.browArch} onChange={(v) => controller.setAnatomyParams({ browArch: v })} />
                          <SliderRow label="Толщина брови" value={params.browThickness} min={0.5} max={1.5} defaultValue={defaultParams.browThickness} format={mul} onChange={(v) => controller.setAnatomyParams({ browThickness: v })} />
                        </>
                      )}
                    </div>
                  )}
                </Accordion>
              )}

              {/* User Presets */}
              <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-1 text-[10.5px] text-white/60 hover:text-white"
                    >
                      <Upload className="h-3 w-3" /> Импорт
                    </button>
                  }
                >
                  Мои пресеты
                </SectionLabel>
                <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={handleImportFile} className="hidden" />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSavePreset()}
                    placeholder="Название нового пресета…"
                    className="min-w-0 flex-1 rounded-lg border border-white/[0.09] bg-black/45 px-2.5 py-1.5 text-[11.5px] text-[#f0ece4] outline-none placeholder:text-white/30 focus:border-[#d8b87c]"
                  />
                  <button
                    type="button"
                    onClick={handleSavePreset}
                    className="flex shrink-0 items-center gap-1 rounded-lg bg-[#d8b87c] px-2.5 py-1.5 text-[11px] font-medium text-[#141009] hover:bg-[#e5c88e]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" /> Сохранить
                  </button>
                </div>
                {userPresets.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {userPresets.map((pr) => (
                      <div key={pr.id} className="flex items-center gap-1 rounded-lg border border-white/[0.07] bg-black/30 px-2.5 py-1.5">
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
                            style={{ background: `radial-gradient(circle, ${pr.swatch[1]} 45%, ${pr.swatch[0]} 48%)` }}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-[12px] font-medium text-[#ece8e1] hover:text-[#f0d5a0]">{pr.name}</div>
                            <div className="truncate text-[10px] text-white/40">{pr.subtitle}</div>
                          </div>
                        </button>
                        <button type="button" title="Экспорт JSON" onClick={() => handleExportPreset(pr)} className="rounded p-1 text-white/40 hover:bg-white/[0.06] hover:text-white">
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
                    <button type="button" onClick={() => setConfirmReset(false)} className="rounded-md px-2.5 py-1 text-[11px] text-white/70 hover:bg-white/10">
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

        <footer className="flex shrink-0 items-center justify-between border-t border-white/[0.06] px-4 py-2 text-[10.5px] text-white/40">
          <span className="truncate font-mono-raw text-[10px]">Rust/WASM Core · автосохранение</span>
          <button
            type="button"
            onClick={onOpenApi}
            className="flex items-center gap-1 font-mono-raw text-[10px] text-white/55 transition-colors hover:text-[#d8b87c]"
          >
            <Code2 className="h-3 w-3" /> API v4.0
          </button>
        </footer>
      </div>

      {/* Desktop sleek vertical icon rail (from `best-eye/`) */}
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
