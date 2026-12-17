import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookmarkPlus,
  Check,
  Code2,
  Cpu,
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
  BACKDROP_LIST,
  BEHAVIOR_MODES,
  BUILTIN_PRESETS,
  CELL_FILLS,
  COLOR_MODE_LIST,
  CUSTOM_GLYPH_PRESETS,
  DEFAULT_ANATOMY_PARAMS,
  DEFAULT_CONFIG,
  DEFAULT_PUPIL_REACTIONS,
  DEFAULT_SKIN_ADJUST,
  EMOTION_LIST,
  EMOTIONS,
  HEART_COLOR_SWATCHES,
  IRIS_LIST,
  IRISES,
  LASH_COLOR_LIST,
  ORGANISM_LIST,
  RENDER_MODE_LIST,
  SKIN_LIST,
} from '../wasm/catalog';
import type { EyeController } from '../wasm/controller';
import type {
  AnatomyId,
  CustomSkinPreset,
  EmotionId,
  EyeConfig,
  EyePreset,
  EyeTelemetry,
  InspectorTab,
  PupilShapeMode,
} from '../wasm/types';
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
  customSkins: CustomSkinPreset[];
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

const PUPIL_MODES: { value: PupilShapeMode; label: string }[] = [
  { value: 'auto', label: 'Авто' },
  { value: 'round', label: 'Круг' },
  { value: 'slit', label: 'Щель' },
  { value: 'heart', label: 'Сердце' },
  { value: 'w-bar', label: 'W-бар' },
  { value: 'diamond', label: 'Ромб' },
];

const QUICK_EMOTIONS: EmotionId[] = [
  'neutral',
  'strongly-in-love',
  'love',
  'rage',
  'sadness',
  'shock',
  'fear',
  'focus',
];

function makePreviewConfig(id: AnatomyId, base: EyeConfig, emotion: EmotionId = 'neutral'): EyeConfig {
  const meta = ANATOMIES[id];
  const isCurrent = base.anatomy === id;
  return {
    ...DEFAULT_CONFIG,
    anatomy: id,
    anatomyParams: base.anatomyParams,
    emotion,
    intensity: 1.0,
    renderMode: 'pixel',
    pixelMode: 'halfblock',
    pixelSmoothing: true,
    colorMode: 'truecolor',
    backdrop: 'studio-halo',
    iris: isCurrent ? base.iris : meta.defaultIris,
    organism: isCurrent ? base.organism : meta.defaultOrganism,
    skin: isCurrent ? base.skin : meta.defaultSkin,
    lashColor: isCurrent ? base.lashColor : 'obsidian',
    skinAdjust: isCurrent ? base.skinAdjust : { ...DEFAULT_SKIN_ADJUST },
    pupilReactions: base.pupilReactions,
    showFilaments: true,
    showSpores: id === 'entity',
    light: 0.6,
  };
}

export function Inspector({
  controller,
  config,
  telemetry,
  tab,
  onTabChange,
  userPresets,
  customSkins,
  paused,
  onTogglePause,
  onOpenApi,
  onCloseMobile,
  onNotify,
}: InspectorProps) {
  const [hoverPreview, setHoverPreview] = useState(true);
  const [irisFilter, setIrisFilter] = useState<'recommended' | 'all' | 'feminine' | 'masculine' | 'entity'>('recommended');
  const [presetName, setPresetName] = useState('');
  const [skinPresetName, setSkinPresetName] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeNav = NAV_ITEMS.find((n) => n.id === tab) ?? NAV_ITEMS[0];
  const activeAnatomy = ANATOMIES[config.anatomy];
  const activeEmotion = EMOTIONS[config.emotion];
  const params = config.anatomyParams[config.anatomy];
  const defaultParams = DEFAULT_ANATOMY_PARAMS[config.anatomy];
  const pr = config.pupilReactions;
  const isEntity = config.anatomy === 'entity';
  const isPixel = config.renderMode === 'pixel';

  const profilePresets = useMemo(
    () => BUILTIN_PRESETS.filter((p) => p.anatomy === config.anatomy),
    [config.anatomy],
  );

  const visibleIrises = useMemo(() => {
    if (irisFilter === 'all') return IRIS_LIST;
    if (irisFilter === 'recommended') return IRIS_LIST.filter((i) => i.group === config.anatomy);
    return IRIS_LIST.filter((i) => i.group === irisFilter);
  }, [irisFilter, config.anatomy]);

  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const mul = (v: number) => `${v.toFixed(2)}×`;
  const deg = (v: number) => `${v >= 0 ? '+' : ''}${Math.round(v)}°`;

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
        reflections: 1.05,
        detail: 1,
        light: 0.6,
        colorMode: 'truecolor',
        backdrop: 'auto',
        skinAdjust: { ...DEFAULT_SKIN_ADJUST },
      });
      onNotify('Внешний вид сброшен');
    } else if (tab === 'animation') {
      controller.setConfig({ speed: 1, blinkRate: 1, organicity: 0.75, smoothness: 1, autoReturn: false, behavior: 'follow' });
      controller.clearGaze();
      onNotify('Анимация сброшена');
    } else if (tab === 'customization' || tab === 'anatomy') {
      controller.resetAnatomy(config.anatomy);
      onNotify(`Геометрия ${activeAnatomy.label} сброшена`);
    } else if (tab === 'emotions') {
      controller.setEmotion('neutral', { intensity: 0.92, silent: true });
      controller.setPupilReactions({ ...DEFAULT_PUPIL_REACTIONS });
      onNotify('Эмоции и реакции зрачка сброшены');
    } else if (tab === 'rendering') {
      controller.setConfig({
        renderMode: 'pixel',
        cellFill: 'veil',
        pixelMode: 'halfblock',
        pixelSmoothing: true,
        pixelDither: false,
        pixelGrid: false,
        density: 1.12,
        zoom: 1,
      });
      onNotify('Рендеринг сброшен');
    }
  };

  const handleSavePreset = () => {
    const label = presetName.trim() || `${activeAnatomy.label} · ${IRISES[config.iris].label}`;
    controller.savePreset(label);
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
    window.setTimeout(() => URL.revokeObjectURL(url), 600);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const created = controller.importPreset(String(reader.result ?? ''));
      onNotify(created ? `Импортирован пресет «${created.name}»` : 'Не удалось прочитать JSON');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveSkin = () => {
    const sk = controller.saveCustomSkin(skinPresetName);
    setSkinPresetName('');
    onNotify(`Оттенок «${sk.name}» сохранён`);
  };

  const activeSkinMeta = SKIN_LIST.find((s) => s.id === config.skin) ?? SKIN_LIST[2];
  const skinModified =
    Math.abs(config.skinAdjust.hue) > 0.5 ||
    Math.abs(config.skinAdjust.brightness - 1) > 0.01 ||
    Math.abs(config.skinAdjust.saturation - 1) > 0.01 ||
    Math.abs(config.skinAdjust.temperature) > 0.01;

  return (
    <aside
      className="flex h-full w-full flex-col border-white/[0.075] bg-[#0a0c10]/94 backdrop-blur-xl lg:w-[404px] lg:flex-row lg:border-l"
      onMouseLeave={() => controller.setPreview(null)}
    >
      {/* Mobile horizontal tab strip */}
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

      {/* Scrollable content column */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
          <div className="min-w-0">
            <div className="font-mono-raw text-[9.5px] tracking-[0.18em] text-[#d8b87c]/80">{activeNav.en}</div>
            <h2 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#f2eee7]">{activeNav.label}</h2>
          </div>
          <div className="flex items-center gap-1.5">
            {tab !== 'overview' && (
              <button
                type="button"
                onClick={resetSection}
                title="Сбросить раздел"
                className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[10.5px] text-white/55 transition-colors hover:border-white/20 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Сброс</span>
              </button>
            )}
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Закрыть панель"
                className="rounded-lg border border-white/[0.08] p-1 text-white/55 hover:text-white lg:hidden"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </header>

        <div key={tab} className="ui-scroll panel-in min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
          {/* ==================== OVERVIEW ==================== */}
          {tab === 'overview' && (
            <>
              {/* Quick anatomy profile switcher with live Rust thumbnails */}
              <div className="space-y-2">
                <SectionLabel
                  action={
                    <button type="button" onClick={() => selectTab('anatomy')} className="text-[10.5px] text-[#d8b87c]/80 hover:text-[#f0d5a0]">
                      Подробнее →
                    </button>
                  }
                >
                  Анатомическая модель
                </SectionLabel>
                <div className="grid grid-cols-3 gap-2">
                  {ANATOMY_LIST.map((m) => {
                    const active = config.anatomy === m.id;
                    const pCfg = makePreviewConfig(m.id, config);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => controller.setAnatomy(m.id)}
                        className={`group overflow-hidden rounded-xl border text-left transition-all ${
                          active
                            ? 'border-[#d8b87c]/75 bg-[#d8b87c]/[0.1] ring-1 ring-[#d8b87c]/30'
                            : 'border-white/[0.075] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <EyeThumbnail
                          config={pCfg}
                          cacheKey={`ov:${m.id}:${pCfg.iris}:${pCfg.skin}:${pCfg.organism}`}
                          width={120}
                          height={66}
                          zoom={1.18}
                          className="h-12 w-full"
                          alt={m.label}
                        />
                        <div className="px-2 py-1.5">
                          <div className="truncate text-[11px] font-medium text-[#f0ece4]">{m.label}</div>
                          <div className="truncate font-mono-raw text-[8.5px] text-white/40">{m.source.split(' · ')[1] ?? 'core'}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick emotions */}
              <div className="space-y-2">
                <SectionLabel
                  action={
                    <button type="button" onClick={() => selectTab('emotions')} className="text-[10.5px] text-[#d8b87c]/80 hover:text-[#f0d5a0]">
                      Все 12 →
                    </button>
                  }
                >
                  Эмоция
                </SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {QUICK_EMOTIONS.map((id) => {
                    const em = EMOTIONS[id];
                    const active = config.emotion === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => controller.setEmotion(id)}
                        onMouseEnter={() => hoverPreview && controller.setPreview(null, id)}
                        onMouseLeave={() => controller.setPreview(null)}
                        className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-left text-[11.5px] transition-all ${
                          active
                            ? 'border-[#d8b87c]/75 bg-[#d8b87c]/12 text-[#f7e7c8]'
                            : 'border-white/[0.065] bg-white/[0.02] text-white/68 hover:border-white/18 hover:text-white'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: em.accent }} />
                          <span className="truncate">{em.label}</span>
                        </span>
                        {em.badge && (
                          <span className="shrink-0 rounded bg-white/[0.06] px-1 py-0.5 font-mono-raw text-[8px] text-white/50">
                            {em.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {config.emotion !== 'neutral' && (
                  <div className="pt-1">
                    <SliderRow
                      label="Интенсивность"
                      value={config.intensity}
                      min={0}
                      max={1}
                      defaultValue={0.92}
                      format={pct}
                      accent={activeEmotion.accent}
                      onChange={(v) => controller.setIntensity(v)}
                    />
                  </div>
                )}
              </div>

              {/* Quick render switch */}
              <div className="space-y-2">
                <SectionLabel
                  action={
                    <button type="button" onClick={() => selectTab('rendering')} className="text-[10.5px] text-[#d8b87c]/80 hover:text-[#f0d5a0]">
                      Все 9 →
                    </button>
                  }
                >
                  Режим рендеринга
                </SectionLabel>
                <Segmented
                  value={isPixel ? 'pixel' : config.renderMode === 'extended' ? 'extended' : config.renderMode === 'fullcolor-ascii' ? 'fullcolor-ascii' : 'ascii'}
                  options={[
                    { value: 'pixel', label: 'Pixel RGB' },
                    { value: 'ascii', label: 'ASCII' },
                    { value: 'extended', label: 'Unicode' },
                    { value: 'fullcolor-ascii', label: 'Color' },
                  ]}
                  onChange={(v) => controller.setRenderMode(v)}
                />
              </div>

              {/* Curated presets for active anatomy */}
              <div className="space-y-2">
                <SectionLabel>Готовые образы · {activeAnatomy.label}</SectionLabel>
                <div className="grid grid-cols-2 gap-2">
                  {profilePresets.map((prItem) => (
                    <button
                      key={prItem.id}
                      type="button"
                      onClick={() => {
                        controller.applyPreset(prItem.id);
                        onNotify(`Образ «${prItem.name}»`);
                      }}
                      className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] p-2.5 text-left transition-all hover:border-[#d8b87c]/50 hover:bg-white/[0.045]"
                    >
                      <span
                        className="h-7 w-7 shrink-0 rounded-full ring-1 ring-white/20"
                        style={{ background: `linear-gradient(135deg, ${prItem.swatch[0]}, ${prItem.swatch[1]})` }}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[11.5px] font-medium text-[#ece8e1]">{prItem.name}</div>
                        <div className="truncate text-[10px] text-white/42">{prItem.subtitle}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Live telemetry & Rust/WASM status */}
              <div className="space-y-2 rounded-xl border border-white/[0.07] bg-[#07090d] p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-mono-raw text-[10px] font-medium text-[#d8b87c]">
                    <Cpu className="h-3 w-3" />
                    RUST / WASM · {(telemetry.wasmBytes / 1024).toFixed(0)} KB
                  </span>
                  <span className="font-mono-raw text-[10px] text-white/45">
                    {telemetry.fps} FPS · {telemetry.frameMs.toFixed(1)} ms
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 font-mono-raw text-[10px]">
                  <div className="rounded-lg bg-white/[0.025] px-2 py-1.5">
                    <div className="text-[8.5px] text-white/35">ЗРАЧОК</div>
                    <div className="truncate text-white/80">{telemetry.pupilMm.toFixed(1)} мм</div>
                  </div>
                  <div className="rounded-lg bg-white/[0.025] px-2 py-1.5">
                    <div className="text-[8.5px] text-white/35">ФОРМА</div>
                    <div className="truncate text-white/80">{telemetry.pupilShape}</div>
                  </div>
                  <div className="rounded-lg bg-white/[0.025] px-2 py-1.5">
                    <div className="text-[8.5px] text-white/35">БУФЕР</div>
                    <div className="truncate text-white/80">{telemetry.cols}×{telemetry.rows}</div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ==================== ANATOMY ==================== */}
          {tab === 'anatomy' && (
            <>
              <div className="space-y-2.5">
                {ANATOMY_LIST.map((m) => {
                  const active = config.anatomy === m.id;
                  const pCfg = makePreviewConfig(m.id, config);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => controller.setAnatomy(m.id)}
                      className={`w-full overflow-hidden rounded-2xl border text-left transition-all ${
                        active
                          ? 'border-[#d8b87c]/80 bg-[#d8b87c]/[0.09] ring-1 ring-[#d8b87c]/25'
                          : 'border-white/[0.075] bg-white/[0.02] hover:border-white/20'
                      }`}
                    >
                      <div className="relative h-24 w-full bg-[#060709]">
                        <EyeThumbnail
                          config={pCfg}
                          cacheKey={`an:${m.id}:${pCfg.iris}:${pCfg.skin}:${pCfg.organism}`}
                          width={320}
                          height={120}
                          zoom={1.1}
                          className="h-full w-full"
                          alt={m.label}
                        />
                        <span className="absolute right-2 top-2 rounded-md border border-white/15 bg-black/70 px-1.5 py-0.5 font-mono-raw text-[9px] text-white/75 backdrop-blur-sm">
                          {m.source}
                        </span>
                      </div>
                      <div className="space-y-1.5 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-[13px] font-semibold text-[#f2eee7]">{m.label}</div>
                            <div className="text-[10.5px] text-white/48">{m.en}</div>
                          </div>
                          {active && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#d8b87c] text-[#141009]">
                              <Check className="h-3 w-3" strokeWidth={2.5} />
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] leading-relaxed text-white/55">{m.desc}</p>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {m.traits.map((tr) => (
                            <span key={tr} className="rounded-md bg-white/[0.05] px-1.5 py-0.5 text-[9.5px] text-white/60">
                              {tr}
                            </span>
                          ))}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <ToggleRow
                label="Запоминать палитру для каждой модели"
                hint="Отдельные радужка и кожа при переключении профилей"
                checked={config.syncAnatomyLook}
                onChange={(v) => controller.setConfig({ syncAnatomyLook: v })}
              />

              <div className="space-y-2">
                <SectionLabel>Форма зрачка ({activeAnatomy.label})</SectionLabel>
                <div className="grid grid-cols-3 gap-1.5">
                  {PUPIL_MODES.map((pm) => {
                    const active = params.pupilMode === pm.value;
                    return (
                      <button
                        key={pm.value}
                        type="button"
                        onClick={() => controller.setPupilMode(pm.value)}
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-[#d8b87c]/75 bg-[#d8b87c] text-[#141009]'
                            : 'border-white/[0.07] bg-white/[0.02] text-white/62 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        {pm.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* ==================== RENDERING ==================== */}
          {tab === 'rendering' && (
            <>
              <div className="space-y-1.5">
                <SectionLabel>Движок отображения (единая Rust-сцена)</SectionLabel>
                <div className="space-y-1.5">
                  {RENDER_MODE_LIST.map((rm) => {
                    const active = config.renderMode === rm.id;
                    return (
                      <button
                        key={rm.id}
                        type="button"
                        onClick={() => controller.setRenderMode(rm.id)}
                        className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-all ${
                          active
                            ? 'border-[#d8b87c]/75 bg-[#d8b87c]/12'
                            : 'border-white/[0.07] bg-white/[0.02] hover:border-white/18'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[12px] font-medium text-[#f0ece4]">{rm.label}</span>
                            {rm.badge && (
                              <span className="rounded bg-[#d8b87c]/18 px-1 py-0.5 font-mono-raw text-[8.5px] text-[#e6c992]">
                                {rm.badge}
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[10.5px] text-white/42">{rm.desc}</div>
                        </div>
                        <span className="hidden shrink-0 font-mono-raw text-[9.5px] text-white/32 sm:block">{rm.sample.slice(0, 12)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {isPixel ? (
                <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                  <SectionLabel>Параметры Pixel RGB</SectionLabel>
                  <Segmented
                    value={config.pixelMode}
                    options={[
                      { value: 'halfblock', label: 'Полублоки ▀/▄' },
                      { value: 'hd', label: 'HD Smooth' },
                    ]}
                    onChange={(v) => controller.setPixelOptions({ mode: v })}
                  />
                  <ToggleRow
                    label="Сглаживание краёв (AA)"
                    hint="Смягчает диагонали, сохраняя чёткие блики"
                    checked={config.pixelSmoothing}
                    onChange={(v) => controller.setPixelOptions({ smoothing: v })}
                  />
                  <ToggleRow
                    label="Дизеринг Байера 4×4"
                    hint="Убирает ступенчатость мягких градиентов"
                    checked={config.pixelDither}
                    onChange={(v) => controller.setPixelOptions({ dither: v })}
                  />
                  <ToggleRow
                    label="Сетка полублоков"
                    checked={config.pixelGrid}
                    onChange={(v) => controller.setPixelOptions({ grid: v })}
                  />
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                  <SectionLabel>Подложка ячеек (FG / BG)</SectionLabel>
                  <Segmented value={config.cellFill} options={CELL_FILLS} onChange={(v) => controller.setCellFill(v)} />
                </div>
              )}

              {config.renderMode === 'custom' && (
                <div className="space-y-2.5 rounded-xl border border-[#d8b87c]/30 bg-[#d8b87c]/[0.04] p-3">
                  <SectionLabel>Пользовательские символы</SectionLabel>
                  <input
                    type="text"
                    value={config.customGlyphs}
                    onChange={(e) => controller.setCustomGlyphs(e.target.value)}
                    className="font-mono-raw w-full rounded-lg border border-white/[0.1] bg-black/50 px-2.5 py-1.5 text-[12px] text-[#f2eee7] outline-none focus:border-[#d8b87c]/60"
                  />
                  <div className="flex flex-wrap gap-1">
                    {CUSTOM_GLYPH_PRESETS.map((gp) => (
                      <button
                        key={gp.label}
                        type="button"
                        onClick={() => controller.setCustomGlyphs(gp.glyphs)}
                        className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] text-white/60 hover:border-[#d8b87c]/40 hover:text-white"
                      >
                        {gp.label}
                      </button>
                    ))}
                  </div>
                  <ToggleRow
                    label="Сортировать по плотности"
                    checked={config.customGlyphsAutoSort}
                    onChange={(v) => controller.setCustomGlyphs(config.customGlyphs, { autoSort: v })}
                  />
                  <ToggleRow
                    label="Инвертировать яркость"
                    checked={config.customGlyphsInvert}
                    onChange={(v) => controller.setCustomGlyphs(config.customGlyphs, { invert: v })}
                  />
                  <ToggleRow
                    label="Направленные контуры (/ \\ | -)"
                    checked={config.customGlyphsContours}
                    onChange={(v) => controller.setCustomGlyphs(config.customGlyphs, { contours: v })}
                  />
                </div>
              )}

              <div className="space-y-3">
                <SectionLabel>Детализация и масштаб</SectionLabel>
                <SliderRow label="Плотность сетки" value={config.density} min={0.55} max={1.65} defaultValue={1.12} format={mul} onChange={(v) => controller.setConfig({ density: v }, true)} />
                <SliderRow label="Масштаб (Zoom)" value={config.zoom} min={0.55} max={2.2} defaultValue={1.0} format={mul} onChange={(v) => controller.setConfig({ zoom: v }, true)} />
              </div>
            </>
          )}

          {/* ==================== EMOTIONS ==================== */}
          {tab === 'emotions' && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <SectionLabel>Эмоциональные состояния (12)</SectionLabel>
                  <button
                    type="button"
                    onClick={() => setHoverPreview((v) => !v)}
                    className={`text-[10px] transition-colors ${hoverPreview ? 'text-[#d8b87c]' : 'text-white/35'}`}
                  >
                    Предпросмотр: {hoverPreview ? 'вкл' : 'выкл'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {EMOTION_LIST.map((em) => {
                    const active = config.emotion === em.id;
                    return (
                      <button
                        key={em.id}
                        type="button"
                        onClick={() => controller.setEmotion(em.id)}
                        onMouseEnter={() => hoverPreview && controller.setPreview(null, em.id)}
                        onMouseLeave={() => controller.setPreview(null)}
                        title={em.cue}
                        className={`flex flex-col gap-0.5 rounded-xl border px-2.5 py-2 text-left transition-all ${
                          active
                            ? 'border-[#d8b87c]/80 bg-[#d8b87c]/12 text-[#f7e7c8]'
                            : 'border-white/[0.07] bg-white/[0.02] text-white/70 hover:border-white/18 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="flex min-w-0 items-center gap-1.5">
                            {em.id === 'strongly-in-love' ? (
                              <Heart className="h-3 w-3 shrink-0 fill-[#ff5c97] text-[#ff5c97]" />
                            ) : (
                              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: em.accent }} />
                            )}
                            <span className="truncate text-[11.5px] font-medium">{em.label}</span>
                          </span>
                          {em.badge && (
                            <span className="shrink-0 rounded bg-white/[0.07] px-1 py-0.5 font-mono-raw text-[7.5px] text-white/55">
                              {em.badge}
                            </span>
                          )}
                        </div>
                        <span className="truncate text-[9.5px] text-white/38">{em.en}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <div className="text-[11px] leading-snug text-white/60">{activeEmotion.cue}</div>
                <SliderRow
                  label="Интенсивность эмоции"
                  value={config.intensity}
                  min={0}
                  max={1}
                  defaultValue={0.92}
                  format={pct}
                  accent={activeEmotion.accent}
                  onChange={(v) => controller.setIntensity(v)}
                />
                {config.emotion === 'sadness' && (
                  <button
                    type="button"
                    onClick={() => controller.triggerTear()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#7ea2cc]/40 bg-[#7ea2cc]/12 py-1.5 text-[11.5px] text-[#cfe2f8] hover:bg-[#7ea2cc]/20"
                  >
                    <Droplets className="h-3.5 w-3.5" />
                    Выпустить каплю слезы
                  </button>
                )}
              </div>

              {/* Dedicated Heart Pupil settings (Strongly in Love) */}
              <Accordion
                title="Сердцевидный зрачок"
                subtitle="Эмоция Strongly in Love · SDF-геометрия"
                badge={pr.heartEnabled ? 'ВКЛ' : 'ВЫКЛ'}
                defaultOpen={config.emotion === 'strongly-in-love' || params.pupilMode === 'heart'}
              >
                <ToggleRow
                  label="Включить зрачок-сердце"
                  checked={pr.heartEnabled}
                  onChange={(v) => controller.setPupilReactions({ heartEnabled: v })}
                />
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11.5px] text-[#d7d3cb]">
                    <span>Цвет сердца</span>
                    <label className="flex cursor-pointer items-center gap-1.5 font-mono-raw text-[10.5px] text-white/55">
                      <span>{pr.heartColor}</span>
                      <input
                        type="color"
                        value={pr.heartColor}
                        onChange={(e) => controller.setPupilReactions({ heartColor: e.target.value })}
                        className="h-5 w-5 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-8 gap-1.5">
                    {HEART_COLOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => controller.setPupilReactions({ heartColor: hex })}
                        className={`aspect-square rounded-full transition-transform hover:scale-110 ${
                          pr.heartColor.toLowerCase() === hex ? 'ring-2 ring-[#d8b87c] ring-offset-1 ring-offset-[#0a0c10]' : 'ring-1 ring-white/20'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
                <SliderRow label="Размер сердца" value={pr.heartSize} min={0.2} max={0.82} defaultValue={0.5} format={pct} accent={pr.heartColor} onChange={(v) => controller.setPupilReactions({ heartSize: v })} />
                <SliderRow label="Интенсивность цвета" value={pr.heartIntensity} min={0.1} max={1.5} defaultValue={1.0} format={pct} accent={pr.heartColor} onChange={(v) => controller.setPupilReactions({ heartIntensity: v })} />
                <SliderRow label="Интенсивность свечения" value={pr.heartGlow} min={0} max={1.8} defaultValue={0.95} format={pct} accent={pr.heartColor} onChange={(v) => controller.setPupilReactions({ heartGlow: v })} />
                <SliderRow label="Скорость пульсации" value={pr.heartPulseSpeed} min={0} max={5.0} defaultValue={1.45} format={(v) => `${v.toFixed(1)} Гц`} accent={pr.heartColor} onChange={(v) => controller.setPupilReactions({ heartPulseSpeed: v })} />
                <SliderRow label="Выраженность пульсации" value={pr.heartPulseAmount} min={0} max={0.45} defaultValue={0.14} format={pct} accent={pr.heartColor} onChange={(v) => controller.setPupilReactions({ heartPulseAmount: v })} />
              </Accordion>

              {/* Rage slit & Love dilation tuning */}
              <Accordion
                title="Реакции зрачка (Rage & Love)"
                subtitle="Кошачья щель и сильное расширение"
                defaultOpen={config.emotion === 'rage' || config.emotion === 'love'}
              >
                <SliderRow
                  label="Сужение щели при Rage"
                  value={pr.rageSlitStrength}
                  min={0}
                  max={1}
                  defaultValue={1.0}
                  format={pct}
                  accent="#e05344"
                  onChange={(v) => controller.setPupilReactions({ rageSlitStrength: v })}
                />
                <SliderRow
                  label="Макс. расширение при Love"
                  value={pr.loveDilationMax}
                  min={0.55}
                  max={0.95}
                  defaultValue={0.88}
                  format={pct}
                  accent="#f0b88a"
                  onChange={(v) => controller.setPupilReactions({ loveDilationMax: v })}
                />
                <SliderRow
                  label="Интенсивность Love-расширения"
                  value={pr.loveDilationIntensity}
                  min={0}
                  max={1}
                  defaultValue={1.0}
                  format={pct}
                  accent="#f0b88a"
                  onChange={(v) => controller.setPupilReactions({ loveDilationIntensity: v })}
                />
              </Accordion>
            </>
          )}

          {/* ==================== APPEARANCE ==================== */}
          {tab === 'appearance' && (
            <>
              {/* Skin system (best-eye v1 visual swatches + 14 merged extremes + HSV/Temp + saved) OR Entity organism */}
              {isEntity ? (
                <div className="space-y-2">
                  <SectionLabel>Ткань мантии (Entity)</SectionLabel>
                  <div className="grid grid-cols-2 gap-1.5">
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
                    <SectionLabel action={<span className="truncate text-[10.5px] text-white/60">{activeSkinMeta.label}</span>}>
                      Оттенок кожи век (14)
                    </SectionLabel>
                    <div className="grid grid-cols-7 gap-2">
                      {SKIN_LIST.map((sk) => {
                        const active = config.skin === sk.id;
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            title={`${sk.label} (${sk.en})`}
                            onClick={() => controller.setSkin(sk.id)}
                            className={`aspect-square rounded-full transition-transform hover:scale-110 ${
                              active
                                ? 'ring-2 ring-[#d8b87c] ring-offset-2 ring-offset-[#0a0c10]'
                                : 'ring-1 ring-white/25'
                            }`}
                            style={{ backgroundColor: sk.swatch }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Fine skin tuning (never tints sclera/iris/pupil!) */}
                  <Accordion
                    title="Тонкая настройка кожи"
                    subtitle="Оттенок, яркость, насыщенность, температура"
                    badge={skinModified ? 'ИЗМ.' : undefined}
                  >
                    <SliderRow label="Оттенок (Hue)" value={config.skinAdjust.hue} min={-60} max={60} step={1} defaultValue={0} format={deg} onChange={(v) => controller.setSkinAdjust({ hue: v })} />
                    <SliderRow label="Яркость кожи" value={config.skinAdjust.brightness} min={0.25} max={1.75} defaultValue={1.0} format={pct} onChange={(v) => controller.setSkinAdjust({ brightness: v })} />
                    <SliderRow label="Насыщенность" value={config.skinAdjust.saturation} min={0} max={1.9} defaultValue={1.0} format={pct} onChange={(v) => controller.setSkinAdjust({ saturation: v })} />
                    <SliderRow label="Температура (хол. ↔ тёпл.)" value={config.skinAdjust.temperature} min={-1} max={1} defaultValue={0} format={(v) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}`} onChange={(v) => controller.setSkinAdjust({ temperature: v })} />
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="text"
                        value={skinPresetName}
                        onChange={(e) => setSkinPresetName(e.target.value)}
                        placeholder="Название оттенка…"
                        className="min-w-0 flex-1 rounded-lg border border-white/[0.09] bg-black/40 px-2.5 py-1 text-[11px] text-[#f2eee7] placeholder:text-white/30 outline-none focus:border-[#d8b87c]/50"
                      />
                      <button
                        type="button"
                        onClick={handleSaveSkin}
                        className="flex shrink-0 items-center gap-1 rounded-lg bg-[#d8b87c]/18 px-2.5 py-1 text-[11px] font-medium text-[#f0d5a0] hover:bg-[#d8b87c]/30"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                        Сохранить
                      </button>
                    </div>
                    {skinModified && (
                      <button
                        type="button"
                        onClick={() => controller.resetSkinAdjust()}
                        className="w-full rounded-lg border border-white/[0.08] py-1 text-[10.5px] text-white/50 hover:text-white"
                      >
                        Сбросить тон кожи
                      </button>
                    )}
                    {customSkins.length > 0 && (
                      <div className="space-y-1 pt-1">
                        {customSkins.map((cs) => (
                          <div key={cs.id} className="flex items-center gap-1.5 rounded-lg border border-white/[0.06] bg-black/30 px-2 py-1">
                            <span className="h-3 w-3 shrink-0 rounded-full ring-1 ring-white/25" style={{ backgroundColor: cs.swatch }} />
                            <button
                              type="button"
                              onClick={() => controller.applyCustomSkin(cs.id)}
                              className="min-w-0 flex-1 truncate text-left text-[11px] text-white/75 hover:text-white"
                            >
                              {cs.name}
                            </button>
                            <button
                              type="button"
                              onClick={() => controller.deleteCustomSkin(cs.id)}
                              className="rounded p-0.5 text-white/35 hover:text-red-300"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </Accordion>

                  {/* Lash / brow tint */}
                  <div className="space-y-2">
                    <SectionLabel action={<span className="text-[10.5px] text-white/55">{LASH_COLOR_LIST.find((l) => l.id === config.lashColor)?.label}</span>}>
                      Цвет ресниц и бровей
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
                            className={`aspect-square rounded-full transition-transform hover:scale-110 ${
                              active ? 'ring-2 ring-[#d8b87c] ring-offset-2 ring-offset-[#0a0c10]' : 'ring-1 ring-white/25'
                            }`}
                            style={{ backgroundColor: lc.swatch }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Iris palette (22 merged) */}
              <div className="space-y-2">
                <SectionLabel action={<span className="text-[10.5px] text-white/55">{IRISES[config.iris].label}</span>}>
                  Радужка (22)
                </SectionLabel>
                <div className="no-scrollbar flex gap-1 overflow-x-auto pb-0.5">
                  {(
                    [
                      ['recommended', 'Для модели'],
                      ['all', 'Все'],
                      ['feminine', 'Драгоценные'],
                      ['masculine', 'Сталь / хищн.'],
                      ['entity', 'Органика'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setIrisFilter(id)}
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] transition-colors ${
                        irisFilter === id ? 'bg-[#d8b87c]/20 text-[#f0d5a0]' : 'bg-white/[0.03] text-white/48 hover:text-white/80'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {visibleIrises.map((ir) => {
                    const active = config.iris === ir.id;
                    return (
                      <button
                        key={ir.id}
                        type="button"
                        title={ir.label}
                        onClick={() => controller.setIris(ir.id)}
                        className={`aspect-square rounded-full transition-transform hover:scale-110 ${
                          active ? 'ring-2 ring-[#d8b87c] ring-offset-2 ring-offset-[#0a0c10]' : 'ring-1 ring-white/20'
                        }`}
                        style={{ background: `radial-gradient(circle at 35% 35%, ${ir.swatchAlt}, ${ir.swatch} 65%, #090b10 100%)` }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Color mode */}
              <div className="space-y-2">
                <SectionLabel>Цветовая система (10)</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {COLOR_MODE_LIST.map((cm) => {
                    const active = config.colorMode === cm.id;
                    return (
                      <button
                        key={cm.id}
                        type="button"
                        onClick={() => controller.setColorMode(cm.id)}
                        className={`space-y-1.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                          active ? 'border-[#d8b87c]/75 bg-[#d8b87c]/12 text-[#f4dfb6]' : 'border-white/[0.07] bg-white/[0.02] text-white/65 hover:border-white/20'
                        }`}
                      >
                        <div className="truncate text-[11px] font-medium">{cm.label}</div>
                        <div className="flex h-1.5 w-full overflow-hidden rounded-full">
                          {cm.stops.map((st, idx) => (
                            <span key={idx} className="flex-1" style={{ backgroundColor: st }} />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Backdrop */}
              <div className="space-y-2">
                <SectionLabel>Фон сцены</SectionLabel>
                <div className="grid grid-cols-7 gap-1.5">
                  {BACKDROP_LIST.map((bd) => {
                    const active = config.backdrop === bd.id;
                    return (
                      <button
                        key={bd.id}
                        type="button"
                        title={bd.label}
                        onClick={() => controller.setBackdrop(bd.id)}
                        className={`flex flex-col items-center gap-1 rounded-lg border py-1.5 text-[8.5px] transition-colors ${
                          active ? 'border-[#d8b87c]/75 bg-[#d8b87c]/12 text-[#f0d5a0]' : 'border-white/[0.06] text-white/45 hover:border-white/20'
                        }`}
                      >
                        <span
                          className="h-4 w-4 rounded-full ring-1 ring-white/20"
                          style={{
                            background: bd.halo ? `radial-gradient(circle, ${bd.swatch}, #050608)` : bd.swatch,
                          }}
                        />
                        <span className="truncate">{bd.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Lighting & tone */}
              <div className="space-y-2.5">
                <SectionLabel>Освещение и тон</SectionLabel>
                <SliderRow label="Освещённость (рефлекс)" value={config.light} min={0} max={1} defaultValue={0.6} format={pct} onChange={(v) => controller.setConfig({ light: v }, true)} />
                <SliderRow label="Яркость" value={config.brightness} min={0.5} max={1.6} defaultValue={1.0} format={pct} onChange={(v) => controller.setConfig({ brightness: v }, true)} />
                <SliderRow label="Контраст" value={config.contrast} min={0.6} max={1.6} defaultValue={1.0} format={pct} onChange={(v) => controller.setConfig({ contrast: v }, true)} />
                <SliderRow label="Насыщенность" value={config.saturation} min={0} max={1.8} defaultValue={1.0} format={pct} onChange={(v) => controller.setConfig({ saturation: v }, true)} />
                <SliderRow label="Блики и влажность" value={config.reflections} min={0} max={2.0} defaultValue={1.05} format={pct} onChange={(v) => controller.setConfig({ reflections: v }, true)} />
                <SliderRow label="Детализация" value={config.detail} min={0.25} max={1.8} defaultValue={1.0} format={pct} onChange={(v) => controller.setConfig({ detail: v }, true)} />
                <SliderRow label="Масштаб зрачка" value={config.pupilScale} min={0.45} max={1.8} defaultValue={1.0} format={mul} onChange={(v) => controller.setConfig({ pupilScale: v }, true)} />
              </div>
            </>
          )}

          {/* ==================== ANIMATION ==================== */}
          {tab === 'animation' && (
            <>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onTogglePause}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] py-2 text-[12px] font-medium text-[#f0ece4] transition-colors hover:border-[#d8b87c]/50"
                >
                  {paused ? <Play className="h-3.5 w-3.5 text-[#d8b87c]" /> : <Pause className="h-3.5 w-3.5 text-[#d8b87c]" />}
                  {paused ? 'Возобновить' : 'Пауза'}
                </button>
                <button
                  type="button"
                  onClick={() => controller.blink()}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2 text-[11.5px] text-white/75 hover:border-white/20 hover:text-white"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Моргнуть
                </button>
                <button
                  type="button"
                  onClick={() => controller.startle(1)}
                  title="Вздрогнуть"
                  className="flex items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.025] px-2.5 py-2 text-white/70 hover:border-white/20 hover:text-white"
                >
                  <Zap className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => controller.triggerTear()}
                  title="Выпустить слезу"
                  className="flex items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.025] px-2.5 py-2 text-white/70 hover:border-white/20 hover:text-white"
                >
                  <Droplets className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="space-y-2">
                <SectionLabel>Режим поведения</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {BEHAVIOR_MODES.map((bm) => {
                    const active = config.behavior === bm.id;
                    return (
                      <button
                        key={bm.id}
                        type="button"
                        title={bm.desc}
                        onClick={() => controller.setBehavior(bm.id)}
                        className={`rounded-lg border px-2.5 py-2 text-left text-[11.5px] font-medium transition-colors ${
                          active ? 'border-[#d8b87c]/75 bg-[#d8b87c]/12 text-[#f4dfb6]' : 'border-white/[0.07] bg-white/[0.02] text-white/65 hover:border-white/20'
                        }`}
                      >
                        {bm.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <SectionLabel>Направление взгляда</SectionLabel>
                <GazePad controller={controller} yaw={telemetry.yaw} pitch={telemetry.pitch} isManual={config.behavior === 'manual'} />
              </div>

              <div className="space-y-2.5">
                <SectionLabel>Динамика и микродвижения</SectionLabel>
                <SliderRow label="Скорость симуляции" value={config.speed} min={0.15} max={3.0} defaultValue={1.0} format={mul} onChange={(v) => controller.setConfig({ speed: v }, true)} />
                <SliderRow label="Частота моргания" value={config.blinkRate} min={0} max={2.8} defaultValue={1.0} format={mul} onChange={(v) => controller.setConfig({ blinkRate: v }, true)} />
                <SliderRow label="Органичность" value={config.organicity} min={0} max={1.4} defaultValue={0.75} format={pct} onChange={(v) => controller.setConfig({ organicity: v }, true)} />
                <SliderRow label="Плавность переходов" value={config.smoothness} min={0.3} max={2.2} defaultValue={1.0} format={mul} onChange={(v) => controller.setConfig({ smoothness: v }, true)} />
                <ToggleRow
                  label="Автовозврат в Neutral"
                  hint="Постепенно успокаивает эмоцию через ~18 с"
                  checked={config.autoReturn}
                  onChange={(v) => controller.setConfig({ autoReturn: v })}
                />
                {isEntity && (
                  <ToggleRow
                    label="Био-нити и реснички"
                    checked={config.showFilaments}
                    onChange={(v) => controller.setConfig({ showFilaments: v })}
                  />
                )}
                <ToggleRow
                  label="Дрейфующие споры / пыльца"
                  checked={config.showSpores}
                  onChange={(v) => controller.setConfig({ showSpores: v })}
                />
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-[11px]">
                <span className="text-white/55">Seed (детерминизм)</span>
                <input
                  type="number"
                  value={config.seed}
                  onChange={(e) => controller.setSeed(Number.parseInt(e.target.value || '0', 10))}
                  className="font-mono-raw w-24 rounded-md border border-white/[0.1] bg-black/45 px-2 py-1 text-right text-[11px] text-[#f0ece4] outline-none focus:border-[#d8b87c]/50"
                />
              </div>
            </>
          )}

          {/* ==================== CUSTOMIZATION ==================== */}
          {tab === 'customization' && (
            <>
              <div className="space-y-2.5">
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => controller.resetAnatomy(config.anatomy)}
                      className="text-[10.5px] text-white/45 hover:text-[#d8b87c]"
                    >
                      Сбросить профиль
                    </button>
                  }
                >
                  Геометрия · {activeAnatomy.label}
                </SectionLabel>
                <SliderRow label="Ширина разреза" value={params.eyeWidth} min={0.78} max={1.24} defaultValue={defaultParams.eyeWidth} format={mul} onChange={(v) => controller.setAnatomyParams({ eyeWidth: v })} />
                <SliderRow label="Высота открытия" value={params.eyeHeight} min={0.65} max={1.35} defaultValue={defaultParams.eyeHeight} format={mul} onChange={(v) => controller.setAnatomyParams({ eyeHeight: v })} />
                <SliderRow label="Кантальный наклон" value={params.canthalTilt} min={-0.18} max={0.28} defaultValue={defaultParams.canthalTilt} onChange={(v) => controller.setAnatomyParams({ canthalTilt: v })} />
                <SliderRow label="Нависание века" value={params.hoodDepth} min={0} max={1.45} defaultValue={defaultParams.hoodDepth} format={pct} onChange={(v) => controller.setAnatomyParams({ hoodDepth: v })} />
                <SliderRow label="Высота складки" value={params.creaseHeight} min={0.4} max={1.65} defaultValue={defaultParams.creaseHeight} format={mul} onChange={(v) => controller.setAnatomyParams({ creaseHeight: v })} />
                <SliderRow label="Размер радужки" value={params.irisSize} min={0.72} max={1.28} defaultValue={defaultParams.irisSize} format={mul} onChange={(v) => controller.setAnatomyParams({ irisSize: v })} />
                <SliderRow label="Овал радужки" value={params.irisOval} min={0.9} max={1.16} defaultValue={defaultParams.irisOval} format={mul} onChange={(v) => controller.setAnatomyParams({ irisOval: v })} />
                <SliderRow label="Свечение радужки" value={params.irisGlow} min={0} max={1.8} defaultValue={defaultParams.irisGlow} format={pct} onChange={(v) => controller.setAnatomyParams({ irisGlow: v })} />
                <SliderRow label="Лимбальное кольцо" value={params.limbusStrength} min={0.2} max={1.6} defaultValue={defaultParams.limbusStrength} format={pct} onChange={(v) => controller.setAnatomyParams({ limbusStrength: v })} />
                <SliderRow label="Капилляры склеры" value={params.capillaries} min={0} max={1.6} defaultValue={defaultParams.capillaries} format={pct} onChange={(v) => controller.setAnatomyParams({ capillaries: v })} />
              </div>

              {!isEntity ? (
                <div className="space-y-2.5">
                  <SectionLabel>Ресницы, стрелка и бровь</SectionLabel>
                  <SliderRow label="Длина ресниц" value={params.lashLength} min={0} max={1.8} defaultValue={defaultParams.lashLength} format={mul} onChange={(v) => controller.setAnatomyParams({ lashLength: v })} />
                  <SliderRow label="Густота ресниц" value={params.lashDensity} min={0} max={1.6} defaultValue={defaultParams.lashDensity} format={pct} onChange={(v) => controller.setAnatomyParams({ lashDensity: v })} />
                  {config.anatomy === 'feminine' && (
                    <SliderRow label="Изгиб ресниц" value={params.lashCurl} min={0} max={1.6} defaultValue={defaultParams.lashCurl} format={mul} onChange={(v) => controller.setAnatomyParams({ lashCurl: v })} />
                  )}
                  <SliderRow label="Толщина подводки" value={params.eyelinerWeight} min={0.15} max={1.6} defaultValue={defaultParams.eyelinerWeight} format={mul} onChange={(v) => controller.setAnatomyParams({ eyelinerWeight: v })} />
                  <ToggleRow label="Показать бровь" checked={params.browVisible} onChange={(v) => controller.setAnatomyParams({ browVisible: v })} />
                  {params.browVisible && (
                    <>
                      <SliderRow label="Плотность брови" value={params.browStrength} min={0} max={1.4} defaultValue={defaultParams.browStrength} format={pct} onChange={(v) => controller.setAnatomyParams({ browStrength: v })} />
                      <SliderRow label="Изгиб брови" value={params.browArch} min={-0.35} max={0.45} defaultValue={defaultParams.browArch} onChange={(v) => controller.setAnatomyParams({ browArch: v })} />
                      {config.anatomy === 'masculine' && (
                        <SliderRow label="Толщина брови" value={params.browThickness} min={0.35} max={1.65} defaultValue={defaultParams.browThickness} format={mul} onChange={(v) => controller.setAnatomyParams({ browThickness: v })} />
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <SectionLabel>Био-нити и реснички Entity</SectionLabel>
                  <SliderRow label="Длина нитей" value={params.lashLength} min={0} max={1.8} defaultValue={defaultParams.lashLength} format={mul} onChange={(v) => controller.setAnatomyParams({ lashLength: v })} />
                  <SliderRow label="Плотность ресничек" value={params.lashDensity} min={0} max={1.5} defaultValue={defaultParams.lashDensity} format={pct} onChange={(v) => controller.setAnatomyParams({ lashDensity: v })} />
                </div>
              )}

              {/* Saved user presets */}
              <div className="space-y-2.5">
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-1 text-[10.5px] text-white/50 hover:text-[#d8b87c]"
                    >
                      <Upload className="h-3 w-3" /> Импорт
                    </button>
                  }
                >
                  Мои пресеты ({userPresets.length})
                </SectionLabel>
                <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={handleImportFile} />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Название образа…"
                    className="min-w-0 flex-1 rounded-lg border border-white/[0.09] bg-black/40 px-2.5 py-1.5 text-[11.5px] text-[#f2eee7] placeholder:text-white/30 outline-none focus:border-[#d8b87c]/50"
                  />
                  <button
                    type="button"
                    onClick={handleSavePreset}
                    className="flex shrink-0 items-center gap-1 rounded-lg bg-[#d8b87c] px-3 py-1.5 text-[11.5px] font-medium text-[#141009] hover:bg-[#e5c992]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Сохранить
                  </button>
                </div>

                {userPresets.length > 0 && (
                  <div className="space-y-1.5">
                    {userPresets.map((up) => (
                      <div key={up.id} className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-2.5 py-2">
                        <span className="h-5 w-5 shrink-0 rounded-full ring-1 ring-white/20" style={{ background: `linear-gradient(135deg, ${up.swatch[0]}, ${up.swatch[1]})` }} />
                        <button
                          type="button"
                          onClick={() => {
                            controller.applyPreset(up.id);
                            onNotify(`Пресет «${up.name}»`);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate text-[11.5px] font-medium text-[#ece8e1] hover:text-white">{up.name}</div>
                          <div className="truncate text-[9.5px] text-white/40">{up.subtitle}</div>
                        </button>
                        <button type="button" title="Экспорт JSON" onClick={() => handleExportPreset(up)} className="rounded p-1 text-white/40 hover:bg-white/10 hover:text-white">
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Удалить"
                          onClick={() => {
                            controller.deletePreset(up.id);
                            onNotify(`Пресет «${up.name}» удалён`);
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
                    Сбросить все настройки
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

        {/* Minimal footer */}
        <footer className="flex shrink-0 items-center justify-between border-t border-white/[0.06] px-4 py-2 text-[10.5px] text-white/40">
          <span className="truncate">Автосохранение · Rust/WASM</span>
          <button
            type="button"
            onClick={onOpenApi}
            className="flex items-center gap-1 font-mono-raw text-[10px] text-white/55 transition-colors hover:text-[#d8b87c]"
          >
            <Code2 className="h-3 w-3" /> API v4.0
          </button>
        </footer>
      </div>

      {/* Desktop sleek vertical icon rail (pinned on outer right edge — best-eye v1 signature) */}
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
