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
  BACKDROP_LIST,
  BEHAVIOR_MODES,
  BUILTIN_PRESETS,
  CELL_FILLS,
  COLOR_MODE_LIST,
  CUSTOM_GLYPH_PRESETS,
  EMOTION_LIST,
  EMOTIONS,
  HEART_COLOR_SWATCHES,
  IRIS_LIST,
  IRISES,
  LASH_COLOR_LIST,
  ORGANISM_LIST,
  PUPIL_SHAPES,
  RENDER_MODE_LIST,
  SKIN_LIST,
  SKINS,
} from '../eye/catalog';
import type {
  AnatomyId,
  CustomSkinPreset,
  EmotionId,
  ExportKind,
  EyeConfig,
  EyeTelemetry,
  InspectorTab,
  UserPreset,
} from '../eye/types';
import type { EyeBridge } from '../wasm/bridge';
import { EyeThumbnail } from './EyeThumbnail';
import { GazePad } from './GazePad';
import { Accordion, SectionLabel, Segmented, SliderRow, ToggleRow } from './ui';

interface InspectorProps {
  bridge: EyeBridge;
  config: EyeConfig;
  telemetry: EyeTelemetry;
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  userPresets: UserPreset[];
  onPresetsChange: (presets: UserPreset[]) => void;
  customSkins: CustomSkinPreset[];
  onCustomSkinsChange: (skins: CustomSkinPreset[]) => void;
  paused: boolean;
  onTogglePause: () => void;
  onOpenApi: () => void;
  onExport: (kind: ExportKind) => void;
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

const QUICK_EMOTIONS: EmotionId[] = [
  'neutral',
  'love',
  'strongly-in-love',
  'rage',
  'sadness',
  'shock',
  'hunt',
  'dream',
];

function makeThumbConfig(id: AnatomyId, base: EyeConfig, defaults: EyeConfig): EyeConfig {
  const meta = ANATOMIES[id];
  const isCurrent = base.anatomy === id;
  return {
    ...defaults,
    anatomy: id,
    anatomyParams: base.anatomyParams,
    emotion: 'neutral',
    renderMode: 'pixel',
    pixelMode: 'halfblock',
    pixelSmoothing: true,
    pixelDither: false,
    colorMode: 'truecolor',
    backdrop: 'studio-halo',
    iris: isCurrent ? base.iris : base.profileIris[id] ?? meta.defaultIris,
    organism: isCurrent ? base.organism : meta.defaultOrganism,
    skin: isCurrent
      ? base.skin
      : id === 'masculine'
        ? base.profileSkin.masculine
        : id === 'feminine'
          ? base.profileSkin.feminine
          : meta.defaultSkin,
    lashColor: isCurrent ? base.lashColor : 'obsidian',
    showFilaments: id === 'entity',
    showSpores: false,
    light: 0.6,
  };
}

export function Inspector({
  bridge,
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
  onExport,
  onCloseMobile,
  onNotify,
}: InspectorProps) {
  const [hoverPreview, setHoverPreview] = useState(true);
  const [presetName, setPresetName] = useState('');
  const [skinName, setSkinName] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const defaults = bridge.defaults;
  const activeNav = NAV_ITEMS.find((n) => n.id === tab) ?? NAV_ITEMS[0];
  const activeAnatomy = ANATOMIES[config.anatomy];
  const activeEmotion = EMOTIONS[config.emotion];
  const params = config.anatomyParams[config.anatomy];
  const defParams = defaults.anatomyParams[config.anatomy];
  const isEntity = config.anatomy === 'entity';
  const isMasc = config.anatomy === 'masculine';
  const isFem = config.anatomy === 'feminine';
  const isPixel = config.renderMode === 'pixel';

  const profilePresets = useMemo(
    () => BUILTIN_PRESETS.filter((p) => p.anatomy === config.anatomy),
    [config.anatomy],
  );
  const femIrises = useMemo(() => IRIS_LIST.filter((i) => i.group === 'feminine'), []);
  const mascIrises = useMemo(() => IRIS_LIST.filter((i) => i.group === 'masculine'), []);
  const orgIrises = useMemo(() => IRIS_LIST.filter((i) => i.group === 'organic'), []);

  const irisGroups = useMemo(() => {
    if (isFem) {
      return [
        { title: 'Женские · сияющие (v3)', items: femIrises },
        { title: 'Мужские · Hunter', items: mascIrises },
        { title: 'Органические', items: orgIrises },
      ];
    }
    if (isMasc) {
      return [
        { title: 'Мужские · Hunter (v2)', items: mascIrises },
        { title: 'Сияющие / драгоценные', items: femIrises },
        { title: 'Органические', items: orgIrises },
      ];
    }
    return [
      { title: 'Органические (Entity)', items: orgIrises },
      { title: 'Мужские · Hunter', items: mascIrises },
      { title: 'Сияющие / драгоценные', items: femIrises },
    ];
  }, [femIrises, isFem, isMasc, mascIrises, orgIrises]);

  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const mul = (v: number) => `${v.toFixed(2)}×`;

  const selectTab = (next: InspectorTab) => {
    bridge.setPreview(null);
    setConfirmReset(false);
    onTabChange(next);
  };

  const resetSection = () => {
    if (tab === 'appearance') {
      bridge.setConfig({
        brightness: 1,
        contrast: 1,
        saturation: 1,
        reflections: 1.02,
        detail: 1,
        light: defaults.light,
        pupilScale: 1,
        colorMode: 'truecolor',
        backdrop: 'auto',
        skinHue: 0,
        skinBrightness: 1,
        skinSaturation: 1,
        skinTemperature: 0,
      });
      onNotify('Внешний вид сброшен');
    } else if (tab === 'animation') {
      bridge.setConfig({
        speed: 1,
        blinkRate: 1,
        organicity: defaults.organicity,
        smoothness: 1,
        behavior: 'follow',
      });
      bridge.engine.clear_gaze();
      onNotify('Анимация сброшена');
    } else if (tab === 'customization' || tab === 'anatomy') {
      bridge.resetAnatomy(config.anatomy);
      onNotify(`Профиль ${activeAnatomy.label} сброшен`);
    } else if (tab === 'emotions') {
      bridge.setConfig({
        intensity: 0.9,
        autoReturn: false,
        rageSlitEnabled: true,
        rageSlitStrength: 1.0,
        lovePupilMax: defaults.lovePupilMax,
        lovePupilIntensity: 1.0,
        heartEnabled: true,
        heartSize: defaults.heartSize,
        heartColor: defaults.heartColor,
        heartIntensity: defaults.heartIntensity,
        heartGlow: defaults.heartGlow,
        heartPulseSpeed: defaults.heartPulseSpeed,
        heartPulseAmp: defaults.heartPulseAmp,
      });
      bridge.setEmotion('neutral', 0.9);
      onNotify('Эмоции и параметры зрачка сброшены');
    } else if (tab === 'rendering') {
      bridge.setConfig({
        renderMode: 'pixel',
        cellFill: 'veil',
        pixelMode: 'halfblock',
        pixelSmoothing: true,
        pixelDither: true,
        pixelGrid: false,
        density: defaults.density,
        zoom: 1,
        customGlyphs: defaults.customGlyphs,
        customGlyphsAutoSort: true,
        customGlyphsInvert: false,
        customGlyphsContours: true,
      });
      onNotify('Рендеринг сброшен');
    }
  };

  const handleSavePreset = () => {
    const label = presetName.trim() || `${activeAnatomy.label} · ${IRISES[config.iris]?.label ?? config.iris}`;
    bridge.saveUserPreset(label);
    onPresetsChange(bridge.getUserPresets());
    setPresetName('');
    onNotify(`Пресет «${label}» сохранён`);
  };

  const handleSaveSkin = () => {
    const label = skinName.trim() || SKINS[config.skin].short;
    bridge.saveCustomSkin(label);
    onCustomSkinsChange(bridge.getCustomSkins());
    setSkinName('');
    onNotify(`Оттенок «${label}» сохранён`);
  };

  const handleExportPreset = (preset: UserPreset) => {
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
      const created = bridge.importUserPreset(String(reader.result ?? ''));
      if (created) {
        onPresetsChange(bridge.getUserPresets());
        onNotify(`Импортирован пресет «${created.name}»`);
      } else {
        onNotify('Не удалось прочитать файл пресета');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const renderGeometrySliders = () => (
    <div className="space-y-3">
      <SliderRow label="Ширина разреза" value={params.eyeWidth} min={0.78} max={1.24} defaultValue={defParams.eyeWidth} format={mul} onChange={(v) => bridge.setAnatomyParams({ eyeWidth: v })} />
      <SliderRow label="Раскрытие / высота" value={params.eyeHeight} min={0.68} max={1.34} defaultValue={defParams.eyeHeight} format={mul} onChange={(v) => bridge.setAnatomyParams({ eyeHeight: v })} />
      <SliderRow label="Наклон уголка (canthal tilt)" value={params.canthalTilt} min={-0.24} max={0.32} defaultValue={defParams.canthalTilt} format={(v) => (v >= 0 ? `+${v.toFixed(2)}` : v.toFixed(2))} onChange={(v) => bridge.setAnatomyParams({ canthalTilt: v })} />
      <SliderRow label="Нависание века" value={params.hoodDepth} min={0} max={1.4} defaultValue={defParams.hoodDepth} format={pct} onChange={(v) => bridge.setAnatomyParams({ hoodDepth: v })} />
      <SliderRow label="Высота складки" value={params.creaseHeight} min={0.45} max={1.6} defaultValue={defParams.creaseHeight} format={mul} onChange={(v) => bridge.setAnatomyParams({ creaseHeight: v })} />
      <SliderRow label="Размер радужки" value={params.irisSize} min={0.74} max={1.26} defaultValue={defParams.irisSize} format={mul} onChange={(v) => bridge.setAnatomyParams({ irisSize: v })} />
      <SliderRow label="Овал радужки" value={params.irisOval} min={0.92} max={1.16} defaultValue={defParams.irisOval} format={mul} onChange={(v) => bridge.setAnatomyParams({ irisOval: v })} />
      <SliderRow label="Свечение радужки" value={params.irisGlow} min={0} max={1.85} defaultValue={defParams.irisGlow} format={pct} onChange={(v) => bridge.setAnatomyParams({ irisGlow: v })} />
      <SliderRow label="Лимбальное кольцо" value={params.limbusStrength} min={0.2} max={1.7} defaultValue={defParams.limbusStrength} format={pct} onChange={(v) => bridge.setAnatomyParams({ limbusStrength: v })} />
      <SliderRow label="Капилляры склеры" value={params.capillaries} min={0} max={1.5} defaultValue={defParams.capillaries} format={pct} onChange={(v) => bridge.setAnatomyParams({ capillaries: v })} />

      {!isEntity ? (
        <>
          <div className="border-t border-white/[0.06] pt-2" />
          <SliderRow label="Длина ресниц" value={params.lashLength} min={0} max={1.75} defaultValue={defParams.lashLength} format={pct} onChange={(v) => bridge.setAnatomyParams({ lashLength: v })} />
          <SliderRow label="Густота ресниц" value={params.lashDensity} min={0} max={1.55} defaultValue={defParams.lashDensity} format={pct} onChange={(v) => bridge.setAnatomyParams({ lashDensity: v })} />
          {isFem && (
            <SliderRow label="Изгиб ресниц" value={params.lashCurl} min={0} max={1.65} defaultValue={defParams.lashCurl} format={pct} onChange={(v) => bridge.setAnatomyParams({ lashCurl: v })} />
          )}
          <SliderRow label="Толщина подводки" value={params.eyelinerWeight} min={0} max={1.6} defaultValue={defParams.eyelinerWeight} format={pct} onChange={(v) => bridge.setAnatomyParams({ eyelinerWeight: v })} />
          <ToggleRow label="Показывать бровь" checked={params.browVisible} onChange={(v) => bridge.setAnatomyParams({ browVisible: v })} />
          {params.browVisible && (
            <>
              <SliderRow label="Выраженность брови" value={params.browStrength} min={0} max={1.3} defaultValue={defParams.browStrength} format={pct} onChange={(v) => bridge.setAnatomyParams({ browStrength: v })} />
              {isMasc && (
                <>
                  <SliderRow label="Изгиб брови" value={params.browArch} min={-0.3} max={0.5} defaultValue={defParams.browArch} format={(v) => (v >= 0 ? `+${v.toFixed(2)}` : v.toFixed(2))} onChange={(v) => bridge.setAnatomyParams({ browArch: v })} />
                  <SliderRow label="Толщина брови" value={params.browThickness} min={0.5} max={1.55} defaultValue={defParams.browThickness} format={pct} onChange={(v) => bridge.setAnatomyParams({ browThickness: v })} />
                </>
              )}
            </>
          )}
        </>
      ) : (
        <>
          <div className="border-t border-white/[0.06] pt-2" />
          <SliderRow label="Глубина складок мантии" value={params.mantlePleats} min={0.2} max={1.65} defaultValue={defParams.mantlePleats} format={pct} onChange={(v) => bridge.setAnatomyParams({ mantlePleats: v })} />
          <SliderRow label="Длина био-нитей" value={params.filamentLength} min={0.25} max={1.65} defaultValue={defParams.filamentLength} format={pct} onChange={(v) => bridge.setAnatomyParams({ filamentLength: v })} />
        </>
      )}
    </div>
  );

  return (
    <aside
      className="flex h-full w-full flex-col border-white/[0.075] bg-[#0a0c10]/94 backdrop-blur-xl lg:w-[404px] lg:flex-row lg:border-l"
      onMouseLeave={() => bridge.setPreview(null)}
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

        <div key={tab} className="ui-scroll panel-in min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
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
                    const tCfg = makeThumbConfig(m.id, config, defaults);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => bridge.setAnatomy(m.id)}
                        className={`group overflow-hidden rounded-xl border text-left transition-all ${
                          active
                            ? 'border-[#d8b87c]/80 bg-[#d8b87c]/[0.08] shadow-[0_0_0_1px_rgba(216,184,124,0.2)]'
                            : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="aspect-[16/10] w-full overflow-hidden bg-[#06070a]">
                          <EyeThumbnail config={tCfg} width={116} height={72} className="h-full w-full" />
                        </div>
                        <div className="px-2 py-1.5">
                          <div className={`truncate text-[11px] font-medium ${active ? 'text-[#f3d9a4]' : 'text-[#e5e0d8]'}`}>
                            {m.label}
                          </div>
                          <div className="truncate font-mono-raw text-[9px] text-white/38">{m.source}</div>
                        </div>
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
                      onClick={() => selectTab('emotions')}
                      className="flex items-center gap-0.5 text-[11px] text-[#d8b87c]/85 hover:text-[#f0d5a0]"
                    >
                      Все 12 <ArrowRight className="h-3 w-3" />
                    </button>
                  }
                >
                  Состояние и эмоции
                </SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {QUICK_EMOTIONS.map((id) => {
                    const em = EMOTIONS[id];
                    const active = config.emotion === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => bridge.setEmotion(id)}
                        onMouseEnter={() => hoverPreview && bridge.setPreview({ emotion: id })}
                        onMouseLeave={() => bridge.setPreview(null)}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11.5px] transition-all ${
                          active
                            ? 'border-[#d8b87c]/75 bg-[#d8b87c]/12 text-[#f6e1b6]'
                            : 'border-white/[0.065] bg-white/[0.02] text-[#d6d2ca] hover:border-white/18 hover:bg-white/[0.045]'
                        }`}
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: em.accent, boxShadow: active ? `0 0 8px ${em.accent}` : 'none' }}
                        />
                        <span className="truncate">{em.label}</span>
                        {em.badge && <span className="ml-auto text-[10.5px] text-[#ff7aae]">{em.badge}</span>}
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
                      Настроить <ArrowRight className="h-3 w-3" />
                    </button>
                  }
                >
                  Движок рендеринга
                </SectionLabel>
                <Segmented
                  value={isPixel ? 'pixel' : config.renderMode === 'fullcolor-ascii' ? 'fullcolor-ascii' : 'ascii'}
                  options={[
                    { value: 'ascii', label: 'ASCII' },
                    { value: 'fullcolor-ascii', label: 'Color ASCII' },
                    { value: 'pixel', label: 'Pixel RGB' },
                  ]}
                  onChange={(v) => bridge.setRenderMode(v)}
                />
                {!isEntity && (
                  <div className="pt-1">
                    <SectionLabel
                      className="mb-1.5"
                      action={
                        <button
                          type="button"
                          onClick={() => selectTab('appearance')}
                          className="flex items-center gap-0.5 text-[11px] text-[#d8b87c]/85 hover:text-[#f0d5a0]"
                        >
                          Все 13 <ArrowRight className="h-3 w-3" />
                        </button>
                      }
                    >
                      Быстрый оттенок кожи
                    </SectionLabel>
                    <div className="flex items-center gap-1.5">
                      {(['porcelain-white', 'porcelain', 'ivory-rose', 'warm-sand', 'bronze', 'espresso', 'deep-obsidian', 'stylized-noir'] as const).map((sid) => {
                        const s = SKINS[sid];
                        const active = config.skin === sid;
                        return (
                          <button
                            key={sid}
                            type="button"
                            title={s.label}
                            onClick={() => bridge.setConfig({ skin: sid })}
                            onMouseEnter={() => hoverPreview && bridge.setPreview({ skin: sid })}
                            onMouseLeave={() => bridge.setPreview(null)}
                            className={`h-6 flex-1 rounded-md border transition-transform hover:scale-105 ${
                              active ? 'border-[#d8b87c] ring-1 ring-[#d8b87c]/60' : 'border-white/15'
                            }`}
                            style={{ backgroundColor: s.swatch }}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Quick actions */}
              <div className="space-y-2">
                <SectionLabel>Быстрые действия</SectionLabel>
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={onTogglePause}
                    className="flex flex-col items-center gap-1 rounded-xl border border-white/[0.075] bg-white/[0.025] py-2 text-[10px] text-white/65 transition-colors hover:border-white/20 hover:text-white"
                  >
                    {paused ? <Play className="h-3.5 w-3.5 text-[#d8b87c]" /> : <Pause className="h-3.5 w-3.5" />}
                    <span>{paused ? 'Пуск' : 'Пауза'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => bridge.engine.blink(1, 0.85, true)}
                    className="flex flex-col items-center gap-1 rounded-xl border border-white/[0.075] bg-white/[0.025] py-2 text-[10px] text-white/65 transition-colors hover:border-white/20 hover:text-white"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>×2 морг.</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { bridge.setEmotion('sadness', 0.95); bridge.engine.trigger_tear(); }}
                    className="flex flex-col items-center gap-1 rounded-xl border border-white/[0.075] bg-white/[0.025] py-2 text-[10px] text-white/65 transition-colors hover:border-white/20 hover:text-white"
                  >
                    <Droplets className="h-3.5 w-3.5 text-sky-300/80" />
                    <span>Слеза</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => bridge.engine.startle(0.95)}
                    className="flex flex-col items-center gap-1 rounded-xl border border-white/[0.075] bg-white/[0.025] py-2 text-[10px] text-white/65 transition-colors hover:border-white/20 hover:text-white"
                  >
                    <Zap className="h-3.5 w-3.5 text-amber-300/80" />
                    <span>Испуг</span>
                  </button>
                </div>
              </div>

              {/* Telemetry card */}
              <div className="rounded-xl border border-white/[0.07] bg-black/30 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono-raw text-[9.5px] uppercase tracking-[0.14em] text-white/40">
                    Телеметрия ядра
                  </span>
                  <span className="rounded-full border border-[#d8b87c]/30 bg-[#d8b87c]/10 px-2 py-0.5 font-mono-raw text-[9px] text-[#e8c98e]">
                    Rust → WASM
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono-raw text-[10.5px]">
                  <div>
                    <div className="text-[9px] text-white/35">FPS / ms</div>
                    <div className="text-[#ece8e1]">{Math.round(telemetry.fps)} · {telemetry.frameMs.toFixed(1)}</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-white/35">Сетка</div>
                    <div className="text-[#ece8e1]">{telemetry.cols}×{telemetry.rows}</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-white/35">Зрачок</div>
                    <div className="truncate text-[#ece8e1]">{telemetry.pupilMm.toFixed(1)} мм</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-white/35">Форма</div>
                    <div className="truncate text-[#e6c992]">{telemetry.pupilShape}</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-white/35">Морганий</div>
                    <div className="text-[#ece8e1]">{telemetry.blinkCount}</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-white/35">Саккад</div>
                    <div className="text-[#ece8e1]">{telemetry.saccadeCount}</div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ===================================================== ANATOMY */}
          {tab === 'anatomy' && (
            <>
              <div className="space-y-2">
                <SectionLabel>Три независимые модели</SectionLabel>
                <div className="space-y-2">
                  {ANATOMY_LIST.map((m) => {
                    const active = config.anatomy === m.id;
                    const tCfg = makeThumbConfig(m.id, config, defaults);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => bridge.setAnatomy(m.id)}
                        className={`flex w-full items-stretch gap-3 overflow-hidden rounded-xl border p-2 text-left transition-all ${
                          active
                            ? 'border-[#d8b87c]/80 bg-[#d8b87c]/[0.08]'
                            : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="h-[68px] w-[108px] shrink-0 overflow-hidden rounded-lg border border-white/[0.06] bg-[#06070a]">
                          <EyeThumbnail config={tCfg} width={144} height={90} className="h-full w-full" />
                        </div>
                        <div className="min-w-0 flex-1 py-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-[12.5px] font-semibold ${active ? 'text-[#f3d9a4]' : 'text-[#f2eee7]'}`}>
                              {m.label}
                            </span>
                            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono-raw text-[9px] text-white/55">
                              {m.source}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[10.5px] leading-snug text-white/50">{m.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <ToggleRow
                  label="Запоминать радужку и кожу для профиля"
                  hint="Автоматически восстанавливать облик при переключении"
                  checked={config.syncAnatomyLook}
                  onChange={(v) => bridge.setConfig({ syncAnatomyLook: v })}
                />
              </div>

              <div className="space-y-2">
                <SectionLabel>Готовые образы ({activeAnatomy.label})</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {profilePresets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => { bridge.applyBuiltinPreset(p.id); onNotify(`Образ: ${p.name}`); }}
                      className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] p-2 text-left transition-colors hover:border-[#d8b87c]/50 hover:bg-white/[0.05]"
                    >
                      <span
                        className="h-7 w-7 shrink-0 rounded-lg border border-white/15"
                        style={{ background: `linear-gradient(135deg, ${p.swatch[0]} 45%, ${p.swatch[1]} 100%)` }}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[11px] font-medium text-[#ece8e1]">{p.name}</div>
                        <div className="truncate text-[9.5px] text-white/42">{p.subtitle}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <SectionLabel>Форма зрачка</SectionLabel>
                <div className="flex flex-wrap gap-1.5">
                  {PUPIL_SHAPES.map((s) => {
                    const active = params.pupilShape === s.value;
                    return (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => bridge.setAnatomyParams({ pupilShape: s.value })}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-[#d8b87c] bg-[#d8b87c]/18 text-[#f4d9a3]'
                            : 'border-white/[0.08] bg-white/[0.025] text-white/60 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <Accordion title="Параметры анатомии" subtitle={`Независимый тюнинг для ${activeAnatomy.label}`} defaultOpen>
                {renderGeometrySliders()}
              </Accordion>
            </>
          )}

          {/* ===================================================== RENDERING */}
          {tab === 'rendering' && (
            <>
              <div className="space-y-2">
                <SectionLabel>Режим отображения (9 движков)</SectionLabel>
                <div className="space-y-1.5">
                  {RENDER_MODE_LIST.map((m) => {
                    const active = config.renderMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => bridge.setRenderMode(m.id)}
                        onMouseEnter={() => hoverPreview && bridge.setPreview({ renderMode: m.id })}
                        onMouseLeave={() => bridge.setPreview(null)}
                        className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-all ${
                          active
                            ? 'border-[#d8b87c]/80 bg-[#d8b87c]/10'
                            : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-[12px] font-medium ${active ? 'text-[#f3d9a4]' : 'text-[#ece8e1]'}`}>
                              {m.label}
                            </span>
                            {m.badge && (
                              <span className="rounded bg-[#d8b87c]/16 px-1.5 py-0.5 font-mono-raw text-[8.5px] text-[#e8c888]">
                                {m.badge}
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[10.5px] text-white/42">{m.desc}</div>
                        </div>
                        <span className="font-mono-raw shrink-0 rounded-md border border-white/[0.07] bg-black/45 px-2 py-1 text-[9.5px] text-white/55">
                          {m.sample.slice(0, 10)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {isPixel ? (
                <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                  <SectionLabel>Параметры Pixel RGB</SectionLabel>
                  <Segmented
                    value={config.pixelMode}
                    options={[
                      { value: 'halfblock', label: 'Half-block ▀/▄' },
                      { value: 'hd', label: 'HD Smooth' },
                    ]}
                    onChange={(v) => bridge.setConfig({ pixelMode: v })}
                  />
                  <ToggleRow label="Сглаживание краёв (Edge AA)" checked={config.pixelSmoothing} onChange={(v) => bridge.setConfig({ pixelSmoothing: v })} />
                  <ToggleRow label="Байер-дизеринг 4×4" checked={config.pixelDither} onChange={(v) => bridge.setConfig({ pixelDither: v })} />
                  <ToggleRow label="Сетка ячеек / пикселей" checked={config.pixelGrid} onChange={(v) => bridge.setConfig({ pixelGrid: v })} />
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                  <SectionLabel>Подложка ячеек (FG / BG)</SectionLabel>
                  <Segmented
                    value={config.renderMode === 'fullcolor-ascii' ? 'solid' : config.cellFill}
                    options={CELL_FILLS}
                    onChange={(v) => bridge.setConfig({ cellFill: v })}
                  />
                </div>
              )}

              {config.renderMode === 'custom' && (
                <div className="space-y-2.5 rounded-xl border border-[#d8b87c]/30 bg-[#d8b87c]/[0.05] p-3">
                  <SectionLabel>Свой набор символов</SectionLabel>
                  <input
                    type="text"
                    value={config.customGlyphs}
                    onChange={(e) => bridge.setConfig({ customGlyphs: e.target.value })}
                    placeholder="@ # $ % & * + = - / \\ |"
                    className="font-mono-raw w-full rounded-lg border border-white/[0.12] bg-black/50 px-2.5 py-2 text-[12px] text-[#f2eee7] outline-none focus:border-[#d8b87c]"
                  />
                  <div className="flex flex-wrap gap-1">
                    {CUSTOM_GLYPH_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => bridge.setConfig({ customGlyphs: p.glyphs })}
                        className="rounded-md border border-white/[0.08] bg-black/35 px-2 py-0.5 text-[10px] text-white/60 hover:border-[#d8b87c]/50 hover:text-white"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <ToggleRow label="Автосортировка по плотности" checked={config.customGlyphsAutoSort} onChange={(v) => bridge.setConfig({ customGlyphsAutoSort: v })} />
                  <ToggleRow label="Инвертировать шкалу" checked={config.customGlyphsInvert} onChange={(v) => bridge.setConfig({ customGlyphsInvert: v })} />
                  <ToggleRow label="Сохранять направленные контуры" checked={config.customGlyphsContours} onChange={(v) => bridge.setConfig({ customGlyphsContours: v })} />
                </div>
              )}

              <div className="space-y-3">
                <SectionLabel>Плотность и масштаб</SectionLabel>
                <SliderRow label="Плотность сетки" value={config.density} min={0.6} max={1.55} defaultValue={defaults.density} format={pct} onChange={(v) => bridge.setConfig({ density: v })} />
                <SliderRow label="Масштаб камеры (Zoom)" value={config.zoom} min={0.65} max={1.9} defaultValue={1.0} format={mul} onChange={(v) => bridge.setConfig({ zoom: v })} />
              </div>

              <div className="space-y-2">
                <SectionLabel>Экспорт кадра</SectionLabel>
                <div className="grid grid-cols-3 gap-1.5">
                  {([['png', 'PNG'], ['ansi', 'ANSI'], ['text', 'TXT']] as [ExportKind, string][]).map(([k, l]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => onExport(k)}
                      className="flex items-center justify-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] py-1.5 text-[11px] text-white/70 hover:border-[#d8b87c]/45 hover:text-white"
                    >
                      <Download className="h-3 w-3 text-[#d8b87c]" /> {l}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ===================================================== EMOTIONS */}
          {tab === 'emotions' && (
            <>
              <div className="space-y-2">
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => setHoverPreview((v) => !v)}
                      className={`text-[10.5px] ${hoverPreview ? 'text-[#d8b87c]' : 'text-white/38'}`}
                    >
                      Предпросмотр: {hoverPreview ? 'вкл' : 'выкл'}
                    </button>
                  }
                >
                  Все 12 эмоций
                </SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {EMOTION_LIST.map((em) => {
                    const active = config.emotion === em.id;
                    return (
                      <button
                        key={em.id}
                        type="button"
                        onClick={() => bridge.setEmotion(em.id)}
                        onMouseEnter={() => hoverPreview && bridge.setPreview({ emotion: em.id })}
                        onMouseLeave={() => bridge.setPreview(null)}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all ${
                          active
                            ? 'border-[#d8b87c]/80 bg-[#d8b87c]/12'
                            : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.045]'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: em.accent, boxShadow: active ? `0 0 10px ${em.accent}` : 'none' }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className={`truncate text-[11.5px] font-medium ${active ? 'text-[#f6e1b6]' : 'text-[#e5e0d8]'}`}>
                            {em.label}
                          </div>
                          <div className="truncate font-mono-raw text-[9px] text-white/38">{em.en}</div>
                        </div>
                        {em.badge && <span className="text-[11px] text-[#ff6ba3]">{em.badge}</span>}
                      </button>
                    );
                  })}
                </div>
                <div className="rounded-xl border border-white/[0.06] bg-black/30 px-3 py-2 text-[11px] text-white/60">
                  {activeEmotion.cue}
                </div>
              </div>

              <div className="space-y-3">
                <SliderRow label="Интенсивность эмоции" value={config.intensity} min={0} max={1} defaultValue={0.9} accent={activeEmotion.accent} format={pct} onChange={(v) => bridge.setConfig({ intensity: v })} />
                <ToggleRow label="Автовозврат к нейтральной" hint="Постепенно успокаивается через ~18 секунд" checked={config.autoReturn} onChange={(v) => bridge.setConfig({ autoReturn: v })} />
              </div>

              {/* Dedicated controls for Strongly in Love heart pupil */}
              <Accordion
                title="Сердцевидный зрачок"
                subtitle="Эмоция Strongly in Love"
                badge="♥"
                defaultOpen={config.emotion === 'strongly-in-love' || params.pupilShape === 'heart'}
              >
                <ToggleRow label="Включить сердцевидный зрачок" checked={config.heartEnabled} onChange={(v) => bridge.setConfig({ heartEnabled: v })} />
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[12px] text-[#d7d3cb]">
                    <span>Цвет сердца</span>
                    <label className="flex cursor-pointer items-center gap-1.5 font-mono-raw text-[10.5px] text-white/55">
                      <span>{config.heartColor}</span>
                      <input
                        type="color"
                        value={config.heartColor}
                        onChange={(e) => bridge.setConfig({ heartColor: e.target.value })}
                        className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                    </label>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {HEART_COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        title={sw.label}
                        onClick={() => bridge.setConfig({ heartColor: sw.hex })}
                        className={`h-5 flex-1 rounded-md border ${
                          config.heartColor.toLowerCase() === sw.hex ? 'border-white ring-1 ring-[#ff6ba3]' : 'border-white/15'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                </div>
                <SliderRow label="Размер сердца" value={config.heartSize} min={0.22} max={0.82} defaultValue={defaults.heartSize} accent="#ff6ba3" format={pct} onChange={(v) => bridge.setConfig({ heartSize: v })} />
                <SliderRow label="Интенсивность цвета" value={config.heartIntensity} min={0} max={1.4} defaultValue={defaults.heartIntensity} accent="#ff6ba3" format={pct} onChange={(v) => bridge.setConfig({ heartIntensity: v })} />
                <SliderRow label="Интенсивность свечения" value={config.heartGlow} min={0} max={2.0} defaultValue={defaults.heartGlow} accent="#ff6ba3" format={pct} onChange={(v) => bridge.setConfig({ heartGlow: v })} />
                <SliderRow label="Скорость пульсации" value={config.heartPulseSpeed} min={0} max={4.0} step={0.05} defaultValue={defaults.heartPulseSpeed} accent="#ff6ba3" format={(v) => `${v.toFixed(2)} Hz`} onChange={(v) => bridge.setConfig({ heartPulseSpeed: v })} />
                <SliderRow label="Выраженность пульсации" value={config.heartPulseAmp} min={0} max={1.0} defaultValue={defaults.heartPulseAmp} accent="#ff6ba3" format={pct} onChange={(v) => bridge.setConfig({ heartPulseAmp: v })} />
                <button
                  type="button"
                  onClick={() => bridge.setEmotion('strongly-in-love', 1)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#ff6ba3]/40 bg-[#ff6ba3]/12 py-1.5 text-[11px] font-medium text-[#ffb0cf] hover:bg-[#ff6ba3]/20"
                >
                  <Heart className="h-3 w-3" /> Активировать Strongly in Love
                </button>
              </Accordion>

              {/* Rage slit pupil */}
              <Accordion
                title="Кошачья щель при Rage"
                subtitle="Плавное сужение для всех профилей"
                badge="RAGE"
                defaultOpen={config.emotion === 'rage'}
              >
                <ToggleRow
                  label="Вертикальная щель при злости"
                  hint="Работает на Masculine, Feminine и Entity"
                  checked={config.rageSlitEnabled}
                  onChange={(v) => bridge.setConfig({ rageSlitEnabled: v })}
                />
                <SliderRow
                  label="Сила сужения щели"
                  value={config.rageSlitStrength}
                  min={0}
                  max={1.5}
                  defaultValue={1.0}
                  accent="#d95342"
                  format={pct}
                  onChange={(v) => bridge.setConfig({ rageSlitStrength: v })}
                />
              </Accordion>

              {/* Love dilation */}
              <Accordion
                title="Расширение зрачка при Love"
                subtitle="Заполнение радужки в режиме Нежности"
                badge="LOVE"
                defaultOpen={config.emotion === 'love'}
              >
                <SliderRow
                  label="Максимальный размер зрачка"
                  value={config.lovePupilMax}
                  min={0.55}
                  max={0.94}
                  defaultValue={defaults.lovePupilMax}
                  accent="#f0b89e"
                  format={pct}
                  onChange={(v) => bridge.setConfig({ lovePupilMax: v })}
                />
                <SliderRow
                  label="Интенсивность расширения"
                  value={config.lovePupilIntensity}
                  min={0}
                  max={1.5}
                  defaultValue={1.0}
                  accent="#f0b89e"
                  format={pct}
                  onChange={(v) => bridge.setConfig({ lovePupilIntensity: v })}
                />
              </Accordion>
            </>
          )}

          {/* ===================================================== APPEARANCE */}
          {tab === 'appearance' && (
            <>
              {isEntity ? (
                <div className="space-y-2">
                  <SectionLabel>Ткань организма (Entity)</SectionLabel>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ORGANISM_LIST.map((o) => {
                      const active = config.organism === o.id;
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => bridge.setConfig({ organism: o.id })}
                          className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[11.5px] transition-all ${
                            active
                              ? 'border-[#d8b87c]/80 bg-[#d8b87c]/12 text-[#f3d9a4]'
                              : 'border-white/[0.07] bg-white/[0.02] text-[#e0dcd4] hover:border-white/20'
                          }`}
                        >
                          <span className="h-4 w-4 shrink-0 rounded-full border border-white/20" style={{ backgroundColor: o.swatch }} />
                          <span className="truncate">{o.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <SectionLabel
                    action={
                      <span className="text-[10.5px] text-white/45">{SKINS[config.skin].label}</span>
                    }
                  >
                    Цвет кожи (13 оттенков)
                  </SectionLabel>
                  <div className="grid grid-cols-7 gap-1.5">
                    {SKIN_LIST.map((s) => {
                      const active = config.skin === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          title={s.label}
                          onClick={() => bridge.setConfig({ skin: s.id })}
                          onMouseEnter={() => hoverPreview && bridge.setPreview({ skin: s.id })}
                          onMouseLeave={() => bridge.setPreview(null)}
                          className={`group relative aspect-square rounded-lg border transition-transform hover:scale-105 ${
                            active ? 'border-[#d8b87c] ring-2 ring-[#d8b87c]/45' : 'border-white/15'
                          }`}
                          style={{ backgroundColor: s.swatch }}
                        >
                          {active && (
                            <Check className="absolute inset-0 m-auto h-3.5 w-3.5 text-[#d8b87c] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap gap-1 text-[9.5px] text-white/40">
                    <span>от фарфорово-белого до стилизованного чёрного · не окрашивает склеру и радужку</span>
                  </div>

                  <Accordion title="Тонкая настройка оттенка кожи" subtitle="Оттенок, яркость, насыщенность, температура">
                    <SliderRow label="Оттенок (Hue)" value={config.skinHue} min={-180} max={180} step={1} defaultValue={0} format={(v) => `${Math.round(v)}°`} onChange={(v) => bridge.setConfig({ skinHue: v })} />
                    <SliderRow label="Яркость кожи" value={config.skinBrightness} min={0.25} max={1.65} defaultValue={1.0} format={pct} onChange={(v) => bridge.setConfig({ skinBrightness: v })} />
                    <SliderRow label="Насыщенность кожи" value={config.skinSaturation} min={0} max={1.8} defaultValue={1.0} format={pct} onChange={(v) => bridge.setConfig({ skinSaturation: v })} />
                    <SliderRow label="Температура (холод ↔ тепло)" value={config.skinTemperature} min={-1} max={1} defaultValue={0} format={(v) => (v >= 0 ? `+${Math.round(v * 100)}` : `${Math.round(v * 100)}`)} onChange={(v) => bridge.setConfig({ skinTemperature: v })} />
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="text"
                        value={skinName}
                        onChange={(e) => setSkinName(e.target.value)}
                        placeholder="Сохранить свой тон…"
                        className="min-w-0 flex-1 rounded-lg border border-white/[0.1] bg-black/40 px-2.5 py-1.5 text-[11px] text-[#ece8e1] placeholder:text-white/30 outline-none focus:border-[#d8b87c]"
                      />
                      <button
                        type="button"
                        onClick={handleSaveSkin}
                        className="rounded-lg bg-[#d8b87c]/18 px-2.5 py-1.5 text-[11px] text-[#f0d5a0] hover:bg-[#d8b87c]/28"
                      >
                        Сохранить
                      </button>
                      <button
                        type="button"
                        onClick={() => bridge.setConfig({ skinHue: 0, skinBrightness: 1, skinSaturation: 1, skinTemperature: 0 })}
                        title="Сбросить коррекцию кожи"
                        className="rounded-lg border border-white/[0.08] p-1.5 text-white/50 hover:text-white"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    </div>
                    {customSkins.length > 0 && (
                      <div className="space-y-1 pt-1">
                        {customSkins.map((cs) => (
                          <div key={cs.id} className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-black/30 px-2 py-1">
                            <span className="h-3.5 w-3.5 rounded border border-white/20" style={{ backgroundColor: cs.swatch }} />
                            <button
                              type="button"
                              onClick={() => bridge.applyCustomSkin(cs.id)}
                              className="flex-1 truncate text-left text-[11px] text-white/75 hover:text-white"
                            >
                              {cs.name}
                            </button>
                            <button
                              type="button"
                              onClick={() => { bridge.deleteCustomSkin(cs.id); onCustomSkinsChange(bridge.getCustomSkins()); }}
                              className="text-white/35 hover:text-red-300"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </Accordion>

                  {/* Lash color */}
                  <div className="space-y-1.5">
                    <SectionLabel>Цвет ресниц и бровей</SectionLabel>
                    <div className="grid grid-cols-6 gap-1.5">
                      {LASH_COLOR_LIST.map((lc) => {
                        const active = config.lashColor === lc.id;
                        return (
                          <button
                            key={lc.id}
                            type="button"
                            title={lc.label}
                            onClick={() => bridge.setConfig({ lashColor: lc.id })}
                            className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 text-[9px] transition-colors ${
                              active ? 'border-[#d8b87c] bg-[#d8b87c]/12 text-[#f0d5a0]' : 'border-white/[0.07] bg-white/[0.02] text-white/50 hover:border-white/20'
                            }`}
                          >
                            <span className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ backgroundColor: lc.swatch }} />
                            <span className="truncate">{lc.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Irises */}
              <div className="space-y-2.5">
                <SectionLabel
                  action={<span className="text-[10.5px] text-white/45">{IRISES[config.iris]?.label}</span>}
                >
                  Радужка (22 палитры)
                </SectionLabel>
                {irisGroups.map((grp) => (
                  <div key={grp.title} className="space-y-1.5">
                    <div className="text-[10px] text-white/38">{grp.title}</div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {grp.items.map((ir) => {
                        const active = config.iris === ir.id;
                        return (
                          <button
                            key={ir.id}
                            type="button"
                            title={ir.label}
                            onClick={() => bridge.setConfig({ iris: ir.id })}
                            onMouseEnter={() => hoverPreview && bridge.setPreview({ iris: ir.id })}
                            onMouseLeave={() => bridge.setPreview(null)}
                            className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1.5 text-left transition-all ${
                              active ? 'border-[#d8b87c] bg-[#d8b87c]/12' : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                            }`}
                          >
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/20"
                              style={{ background: `radial-gradient(circle at 60% 65%, ${ir.swatchAlt}, ${ir.swatch} 65%)` }}
                            />
                            <span className="truncate text-[9.5px] text-white/70">{ir.label.split(' ')[0]}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Color modes */}
              <Accordion title="Цветовая палитра терминала" subtitle={COLOR_MODE_LIST.find((c) => c.id === config.colorMode)?.label}>
                <div className="grid grid-cols-2 gap-1.5">
                  {COLOR_MODE_LIST.map((cm) => {
                    const active = config.colorMode === cm.id;
                    return (
                      <button
                        key={cm.id}
                        type="button"
                        onClick={() => bridge.setConfig({ colorMode: cm.id })}
                        onMouseEnter={() => hoverPreview && bridge.setPreview({ colorMode: cm.id })}
                        onMouseLeave={() => bridge.setPreview(null)}
                        className={`overflow-hidden rounded-lg border p-2 text-left transition-all ${
                          active ? 'border-[#d8b87c] bg-[#d8b87c]/12' : 'border-white/[0.07] bg-black/30 hover:border-white/20'
                        }`}
                      >
                        <div className="mb-1.5 h-1.5 w-full rounded-full" style={{ background: `linear-gradient(90deg, ${cm.stops.join(',')})` }} />
                        <div className="truncate text-[10.5px] font-medium text-[#ece8e1]">{cm.label}</div>
                      </button>
                    );
                  })}
                </div>
              </Accordion>

              {/* Backdrop */}
              <div className="space-y-2">
                <SectionLabel>Фон сцены</SectionLabel>
                <div className="grid grid-cols-4 gap-1.5">
                  {BACKDROP_LIST.map((b) => {
                    const active = config.backdrop === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => bridge.setConfig({ backdrop: b.id })}
                        className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] transition-colors ${
                          active ? 'border-[#d8b87c] bg-[#d8b87c]/12 text-[#f0d5a0]' : 'border-white/[0.07] bg-white/[0.02] text-white/60 hover:border-white/20'
                        }`}
                      >
                        <span className="h-3 w-3 shrink-0 rounded-sm border border-white/20" style={{ background: b.swatch }} />
                        <span className="truncate">{b.label}</span>
                      </button>
                    );
                  })}
                </div>
                {config.backdrop === 'custom' && (
                  <label className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-black/35 px-3 py-1.5 text-[11px] text-white/65">
                    <span>Свой цвет фона</span>
                    <input
                      type="color"
                      value={config.customBg}
                      onChange={(e) => bridge.setConfig({ customBg: e.target.value })}
                      className="h-5 w-7 cursor-pointer bg-transparent"
                    />
                  </label>
                )}
              </div>

              {/* Optical grading */}
              <div className="space-y-3">
                <SectionLabel>Освещение и оптика</SectionLabel>
                <SliderRow label="Освещение (рефлекс зрачка)" value={config.light} min={0} max={1} defaultValue={defaults.light} format={pct} onChange={(v) => bridge.setConfig({ light: v })} />
                <SliderRow label="Блики и влажность" value={config.reflections} min={0} max={1.85} defaultValue={defaults.reflections} format={pct} onChange={(v) => bridge.setConfig({ reflections: v })} />
                <SliderRow label="Детализация волокон" value={config.detail} min={0.3} max={1.55} defaultValue={1.0} format={pct} onChange={(v) => bridge.setConfig({ detail: v })} />
                <SliderRow label="Масштаб зрачка" value={config.pupilScale} min={0.45} max={1.85} defaultValue={1.0} format={mul} onChange={(v) => bridge.setConfig({ pupilScale: v })} />
                <SliderRow label="Яркость" value={config.brightness} min={0.55} max={1.5} defaultValue={1.0} format={pct} onChange={(v) => bridge.setConfig({ brightness: v })} />
                <SliderRow label="Контраст" value={config.contrast} min={0.6} max={1.6} defaultValue={1.0} format={pct} onChange={(v) => bridge.setConfig({ contrast: v })} />
                <SliderRow label="Насыщенность" value={config.saturation} min={0} max={1.8} defaultValue={1.0} format={pct} onChange={(v) => bridge.setConfig({ saturation: v })} />
              </div>
            </>
          )}

          {/* ===================================================== ANIMATION */}
          {tab === 'animation' && (
            <>
              <div className="space-y-2">
                <SectionLabel>Режим поведения</SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {BEHAVIOR_MODES.map((b) => {
                    const active = config.behavior === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => bridge.setBehavior(b.id)}
                        className={`rounded-xl border px-2.5 py-2 text-left transition-all ${
                          active ? 'border-[#d8b87c]/80 bg-[#d8b87c]/12' : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <div className={`text-[11.5px] font-medium ${active ? 'text-[#f3d9a4]' : 'text-[#ece8e1]'}`}>{b.label}</div>
                        <div className="mt-0.5 line-clamp-1 text-[9.5px] text-white/42">{b.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <SectionLabel>Трекпад взгляда</SectionLabel>
                <GazePad bridge={bridge} yaw={telemetry.yaw} pitch={telemetry.pitch} isManual={config.behavior === 'manual'} />
              </div>

              <div className="space-y-3">
                <SectionLabel>Динамика и микродвижения</SectionLabel>
                <SliderRow label="Скорость симуляции" value={config.speed} min={0.2} max={2.5} defaultValue={1.0} format={mul} onChange={(v) => bridge.setConfig({ speed: v })} />
                <SliderRow label="Частота моргания" value={config.blinkRate} min={0} max={3.0} defaultValue={1.0} format={mul} onChange={(v) => bridge.setConfig({ blinkRate: v })} />
                <SliderRow label="Органичность (дрейф/гиппус)" value={config.organicity} min={0} max={1.4} defaultValue={defaults.organicity} format={pct} onChange={(v) => bridge.setConfig({ organicity: v })} />
                <SliderRow label="Плавность переходов эмоций" value={config.smoothness} min={0.3} max={2.2} defaultValue={1.0} format={mul} onChange={(v) => bridge.setConfig({ smoothness: v })} />
              </div>

              <div className="space-y-2 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                <ToggleRow label="Пауза анимации" checked={paused} onChange={onTogglePause} />
                {isEntity && (
                  <ToggleRow label="Био-нити и реснички" checked={config.showFilaments} onChange={(v) => bridge.setConfig({ showFilaments: v })} />
                )}
                <ToggleRow label="Плавающие споры / пылинки" checked={config.showSpores} onChange={(v) => bridge.setConfig({ showSpores: v })} />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => bridge.engine.reboot()}
                  className="rounded-xl border border-white/[0.08] bg-white/[0.03] py-2 text-[11px] text-white/70 hover:border-white/20 hover:text-white"
                >
                  Пробуждение
                </button>
                <button
                  type="button"
                  onClick={() => { bridge.engine.clear_gaze(); bridge.setBehavior('follow'); }}
                  className="rounded-xl border border-white/[0.08] bg-white/[0.03] py-2 text-[11px] text-white/70 hover:border-white/20 hover:text-white"
                >
                  Сбросить взгляд
                </button>
              </div>
            </>
          )}

          {/* ===================================================== CUSTOMIZATION */}
          {tab === 'customization' && (
            <>
              <div className="space-y-2.5">
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-1 text-[10.5px] text-[#d8b87c] hover:text-[#f0d5a0]"
                    >
                      <Upload className="h-3 w-3" /> Импорт
                    </button>
                  }
                >
                  Мои пресеты
                </SectionLabel>
                <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={handleImportFile} />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSavePreset()}
                    placeholder="Название пресета…"
                    className="min-w-0 flex-1 rounded-xl border border-white/[0.1] bg-black/40 px-3 py-2 text-[11.5px] text-[#ece8e1] placeholder:text-white/30 outline-none focus:border-[#d8b87c]"
                  />
                  <button
                    type="button"
                    onClick={handleSavePreset}
                    className="flex items-center gap-1 rounded-xl bg-[#d8b87c] px-3 py-2 text-[11.5px] font-medium text-[#141009] hover:bg-[#e5c992]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    <span>Сохранить</span>
                  </button>
                </div>

                {userPresets.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/[0.1] px-3 py-4 text-center text-[11px] text-white/38">
                    Сохранённых пресетов пока нет. Настройте глаз и нажмите «Сохранить».
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {userPresets.map((p) => (
                      <div key={p.id} className="flex items-center gap-2 rounded-xl border border-white/[0.075] bg-white/[0.025] p-2">
                        <span
                          className="h-7 w-7 shrink-0 rounded-lg border border-white/15"
                          style={{ background: `linear-gradient(135deg, ${p.swatch[0]} 45%, ${p.swatch[1]} 100%)` }}
                        />
                        <button
                          type="button"
                          onClick={() => { bridge.applyUserPreset(p.id); onNotify(`Пресет «${p.name}» загружен`); }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate text-[11.5px] font-medium text-[#ece8e1] hover:text-[#f0d5a0]">{p.name}</div>
                          <div className="truncate text-[9.5px] text-white/40">{p.subtitle}</div>
                        </button>
                        <button
                          type="button"
                          title="Экспорт JSON"
                          onClick={() => handleExportPreset(p)}
                          className="rounded-lg p-1.5 text-white/40 hover:bg-white/[0.06] hover:text-white"
                        >
                          <Download className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title="Удалить"
                          onClick={() => { bridge.deleteUserPreset(p.id); onPresetsChange(bridge.getUserPresets()); }}
                          className="rounded-lg p-1.5 text-white/40 hover:bg-red-500/15 hover:text-red-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <Accordion title="Встроенные образы (все профили)" subtitle={`${BUILTIN_PRESETS.length} кураторских пресетов`}>
                <div className="grid grid-cols-1 gap-1.5">
                  {BUILTIN_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => { bridge.applyBuiltinPreset(p.id); onNotify(`Образ: ${p.name}`); }}
                      className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-black/30 px-2.5 py-1.5 text-left hover:border-[#d8b87c]/45"
                    >
                      <span
                        className="h-5 w-5 shrink-0 rounded-md border border-white/15"
                        style={{ background: `linear-gradient(135deg, ${p.swatch[0]}, ${p.swatch[1]})` }}
                      />
                      <span className="flex-1 truncate text-[11px] text-[#ece8e1]">{p.name}</span>
                      <span className="font-mono-raw text-[9px] uppercase text-white/38">{p.anatomy}</span>
                    </button>
                  ))}
                </div>
              </Accordion>

              <Accordion title="Полная геометрия" subtitle={activeAnatomy.label}>
                {renderGeometrySliders()}
              </Accordion>

              <button
                type="button"
                onClick={() => onExport('json')}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] py-2 text-[11.5px] text-white/70 hover:border-[#d8b87c]/45 hover:text-white"
              >
                <Download className="h-3.5 w-3.5 text-[#d8b87c]" />
                Экспортировать полную конфигурацию JSON
              </button>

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
                        bridge.reset();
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

        {/* Footer (best-eye) */}
        <footer className="flex shrink-0 items-center justify-between border-t border-white/[0.06] px-4 py-2 text-[10.5px] text-white/40">
          <span className="truncate">Rust/WASM · автосохранение</span>
          <button
            type="button"
            onClick={onOpenApi}
            className="flex items-center gap-1 font-mono-raw text-[10px] text-white/55 transition-colors hover:text-[#d8b87c]"
          >
            <Code2 className="h-3 w-3" /> API v4.0
          </button>
        </footer>
      </div>

      {/* Desktop sleek vertical icon rail (pinned on outer right edge, best-eye signature) */}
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
