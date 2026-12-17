import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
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
  DEFAULT_HEART_CONFIG,
  EMOTION_LIST,
  EMOTIONS,
  HEART_COLOR_SWATCHES,
  IRIS_LIST,
  IRISES,
  LASH_COLOR_LIST,
  ORGANISM_LIST,
  RENDER_MODE_LIST,
  RENDER_MODES,
  SKIN_LIST,
  SKINS,
  type CustomSkinPreset,
  type EmotionId,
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
  customSkins: CustomSkinPreset[];
  onCustomSkinsChange: (list: CustomSkinPreset[]) => void;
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

const QUICK_EMOTIONS: EmotionId[] = ['neutral', 'rage', 'love', 'strongly-in-love', 'sadness', 'shock'];
const QUICK_RENDERS: { id: RenderModeId; label: string }[] = [
  { id: 'ascii', label: 'ASCII' },
  { id: 'dense', label: 'Dense' },
  { id: 'extended', label: 'Unicode' },
  { id: 'fullcolor-ascii', label: 'Color' },
  { id: 'pixel', label: 'Pixel ▀▄' },
];

const PUPIL_SHAPES: { value: PupilShapeMode; label: string }[] = [
  { value: 'auto', label: 'Авто' },
  { value: 'round', label: 'Круг' },
  { value: 'expressive', label: 'Мягкий' },
  { value: 'ovoid', label: 'Овоид' },
  { value: 'slit', label: 'Щель' },
  { value: 'heart', label: 'Сердце ♥' },
  { value: 'diamond', label: 'Ромб' },
  { value: 'w-bar', label: 'W-форма' },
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
}: InspectorProps) {
  const [hoverPreview, setHoverPreview] = useState(true);
  const [presetName, setPresetName] = useState('');
  const [skinName, setSkinName] = useState('');
  const [seedInput, setSeedInput] = useState(String(config.seed));
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeNav = NAV_ITEMS.find((n) => n.id === tab) ?? NAV_ITEMS[0];
  const activeAnatomy = ANATOMIES[config.anatomy];
  const activeEmotion = EMOTIONS[config.emotion];
  const activeRender = RENDER_MODES[config.renderMode];
  const params = config.anatomyParams[config.anatomy];
  const defP = DEFAULT_ANATOMY_PARAMS[config.anatomy];
  const isEntity = config.anatomy === 'entity';
  const isPixel = config.renderMode === 'pixel';

  const jewelIrises = useMemo(() => IRIS_LIST.filter((i) => i.group === 'jewel'), []);
  const idealIrises = useMemo(() => IRIS_LIST.filter((i) => i.group === 'idealized'), []);
  const orgIrises = useMemo(() => IRIS_LIST.filter((i) => i.group === 'organic'), []);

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
        light: DEFAULT_CONFIG.light,
        colorMode: 'truecolor',
        backdrop: 'auto',
        useCustomLashColor: false,
      });
      controller.resetSkinAdjust();
      onNotify('Внешний вид сброшен');
    } else if (tab === 'animation') {
      controller.setConfig({
        speed: 1,
        blinkRate: 1,
        organicity: DEFAULT_CONFIG.organicity,
        smoothness: 1,
        autoReturn: false,
        autonomous: true,
        behavior: 'follow',
      });
      controller.clearGaze();
      onNotify('Анимация сброшена');
    } else if (tab === 'anatomy') {
      controller.resetAnatomy(config.anatomy);
      onNotify(`Геометрия ${activeAnatomy.label} сброшена`);
    } else if (tab === 'emotions') {
      controller.setConfig({
        intensity: 0.9,
        rageSlitStrength: 1.0,
        felineLenticular: true,
        loveDilationMax: DEFAULT_CONFIG.loveDilationMax,
        loveDilationStrength: 1.0,
      });
      controller.resetHeartPupil();
      controller.setEmotion('neutral', { intensity: 0.9 });
      onNotify('Эмоции и зрачок сброшены');
    } else if (tab === 'rendering') {
      controller.setConfig({
        renderMode: 'pixel',
        pixelMode: 'halfblock',
        pixelSmoothing: true,
        pixelDither: false,
        pixelGrid: false,
        adaptiveQuality: false,
        fpsCap: 0,
        blitBackend: 'auto',
        cellFill: 'veil',
        density: DEFAULT_CONFIG.density,
        customGlyphs: DEFAULT_CONFIG.customGlyphs,
        customAutoSort: true,
        customInvert: false,
        customContours: true,
      });
      onNotify('Рендеринг сброшен');
    }
  };

  const handleSavePreset = () => {
    const label = presetName.trim() || `${activeAnatomy.label} · ${IRISES[config.iris]?.label ?? config.iris}`;
    controller.savePreset(label);
    onPresetsChange(controller.getUserPresets());
    setPresetName('');
    onNotify(`Пресет «${label}» сохранён`);
  };

  const handleExportPreset = (pr: EyePreset) => {
    const blob = new Blob([JSON.stringify(pr, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pr.name.toLowerCase().replace(/[^a-zа-я0-9]+/gi, '-') || 'preset'}.json`;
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
        onNotify(`Импортирован «${created.name}»`);
      } else {
        onNotify('Не удалось прочитать JSON');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveSkin = () => {
    const label = skinName.trim() || `${SKINS[config.skin]?.label ?? 'Кожа'} · свой`;
    onCustomSkinsChange(controller.saveCustomSkin(label));
    setSkinName('');
    onNotify(`Оттенок «${label}» сохранён`);
  };

  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const mul = (v: number) => `${v.toFixed(2)}×`;

  const renderIrisGroup = (title: string, items: typeof IRIS_LIST) => (
    <div className="space-y-1.5">
      <div className="text-[10px] font-medium uppercase tracking-[0.12em] text-white/38">{title}</div>
      <div className="grid grid-cols-4 gap-1.5">
        {items.map((ir) => {
          const active = config.iris === ir.id;
          return (
            <button
              key={ir.id}
              type="button"
              onClick={() => controller.setIris(ir.id)}
              onMouseEnter={() => hoverPreview && controller.setPreview({ iris: ir.id })}
              onMouseLeave={() => controller.setPreview(null)}
              title={ir.label}
              className={`group flex flex-col items-center gap-1 rounded-lg border p-1.5 transition-all ${
                active
                  ? 'border-[#d8b87c]/85 bg-[#d8b87c]/12'
                  : 'border-white/[0.06] bg-white/[0.02] hover:border-white/20'
              }`}
            >
              <span
                className="h-5 w-5 rounded-full ring-1 ring-white/20"
                style={{ background: `radial-gradient(circle at 60% 68%, ${ir.swatchAlt}, ${ir.swatch} 55%, #0c1018 100%)` }}
              />
              <span className="w-full truncate text-center text-[9.5px] text-white/70">{ir.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <aside
      className="flex h-full w-full flex-col border-white/[0.075] bg-[#0a0c10]/94 backdrop-blur-xl lg:w-[412px] lg:flex-row lg:border-l"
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
            {tab !== 'overview' && tab !== 'customization' && (
              <button
                type="button"
                onClick={resetSection}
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
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] text-white/55 hover:border-white/20 hover:text-white lg:hidden"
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
                    const iris = config.anatomy === m.id ? config.iris : config.profileIris[m.id] ?? m.defaultIris;
                    const skin = config.anatomy === m.id ? config.skin : config.profileSkin[m.id] ?? m.defaultSkin;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => controller.setAnatomy(m.id)}
                        className={`overflow-hidden rounded-xl border text-left transition-all ${
                          active
                            ? 'border-[#d8b87c]/80 bg-[#d8b87c]/[0.08] shadow-[0_0_0_1px_rgba(216,184,124,0.2)]'
                            : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
                        }`}
                      >
                        <EyeThumbnail
                          controller={controller}
                          anatomy={m.id}
                          iris={iris}
                          skin={skin}
                          organism={config.organism}
                          className="h-14 w-full"
                          alt={m.label}
                        />
                        <div className="px-2 py-1.5">
                          <div className={`truncate text-[11.5px] font-medium ${active ? 'text-[#f3d9a4]' : 'text-[#e2ded6]'}`}>
                            {m.label}
                          </div>
                          <div className="truncate font-mono-raw text-[9px] text-white/40">{m.source}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.075] bg-white/[0.025] p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-[0.14em] text-white/40">Активная эмоция</div>
                    <div className="mt-1 flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: activeEmotion.accent, boxShadow: `0 0 10px ${activeEmotion.accent}` }}
                      />
                      <span className="truncate text-[13.5px] font-semibold text-[#f2eee7]">
                        {activeEmotion.label}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectTab('emotions')}
                    className="shrink-0 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[10.5px] text-white/60 hover:text-white"
                  >
                    Все 12 →
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {QUICK_EMOTIONS.map((id) => {
                    const em = EMOTIONS[id];
                    const active = config.emotion === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => controller.setEmotion(id)}
                        className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-all ${
                          active
                            ? 'border-[#d8b87c]/80 bg-[#d8b87c]/16 text-[#f5dfb2]'
                            : 'border-white/[0.07] bg-black/25 text-white/65 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        {id === 'strongly-in-love' && <Heart className="h-3 w-3 text-[#ff5c9e]" />}
                        <span className="truncate">{em.label}</span>
                      </button>
                    );
                  })}
                </div>
                <SliderRow
                  label="Интенсивность"
                  value={config.intensity}
                  min={0}
                  max={1}
                  defaultValue={0.9}
                  format={pct}
                  accent={activeEmotion.accent}
                  onChange={(v) => controller.setIntensity(v)}
                />
              </div>

              <div className="space-y-2">
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => selectTab('rendering')}
                      className="flex items-center gap-0.5 text-[11px] text-[#d8b87c]/85 hover:text-[#f0d5a0]"
                    >
                      Все режимы <ArrowRight className="h-3 w-3" />
                    </button>
                  }
                >
                  Режим рендеринга
                </SectionLabel>
                <div className="grid grid-cols-5 gap-1">
                  {QUICK_RENDERS.map((r) => {
                    const active = config.renderMode === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => controller.setRenderMode(r.id)}
                        className={`rounded-lg border px-1 py-1.5 font-mono-raw text-[10px] font-medium transition-all ${
                          active
                            ? 'border-[#d8b87c]/80 bg-[#d8b87c] text-[#141009]'
                            : 'border-white/[0.07] bg-white/[0.025] text-white/60 hover:text-white'
                        }`}
                      >
                        {r.label}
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
                      onClick={() => selectTab('customization')}
                      className="flex items-center gap-0.5 text-[11px] text-[#d8b87c]/85 hover:text-[#f0d5a0]"
                    >
                      Пресеты <ArrowRight className="h-3 w-3" />
                    </button>
                  }
                >
                  Быстрые образы
                </SectionLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {BUILTIN_PRESETS.slice(0, 6).map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => {
                        controller.applyPreset(pr.id);
                        onNotify(`Образ «${pr.name}»`);
                      }}
                      className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-2 text-left transition-colors hover:border-white/20 hover:bg-white/[0.05]"
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-full ring-1 ring-white/20"
                        style={{ background: `linear-gradient(135deg, ${pr.swatch[0]} 50%, ${pr.swatch[1]} 50%)` }}
                      />
                      <span className="min-w-0 truncate text-[11px] text-[#e2ded6]">{pr.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Honest 3-tier telemetry readout (display rAF vs renderer processing FPS vs p95) */}
              <div className="space-y-2 rounded-xl border border-white/[0.06] bg-black/30 p-3 font-mono-raw text-[10px]">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <div className="text-white/35">rAF FPS</div>
                    <div className="mt-0.5 text-[11px] text-[#f0d5a0]">{telemetry.fps} Hz</div>
                  </div>
                  <div>
                    <div className="text-white/35">ЯДРО FPS</div>
                    <div className={`mt-0.5 text-[11px] ${telemetry.procFps >= 180 ? 'text-emerald-300' : 'text-[#f0d5a0]'}`}>
                      {telemetry.procFps || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-white/35">AVG / P95</div>
                    <div className="mt-0.5 text-[10.5px] text-white/80">
                      {telemetry.frameMs.toFixed(1)}/{telemetry.p95Ms.toFixed(1)}ms
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-white/[0.05] pt-2 text-white/60">
                  <div>
                    <div className="text-white/30">СЕТКА</div>
                    <div className="mt-0.5 text-white/75">{telemetry.cols}×{telemetry.rows}</div>
                  </div>
                  <div>
                    <div className="text-white/30">ВЫВОД</div>
                    <div className="mt-0.5 uppercase text-white/75">{telemetry.backend === 'webgl2' ? 'WebGL2' : 'Atlas 2D'}</div>
                  </div>
                  <div>
                    <div className="text-white/30">ЗРАЧОК / RAM</div>
                    <div className="mt-0.5 text-white/75">{Math.round(telemetry.pupil * 100)}% · {telemetry.wasmMemMB.toFixed(1)}M</div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ===================================================== ANATOMY */}
          {tab === 'anatomy' && (
            <>
              <div className="space-y-2.5">
                {ANATOMY_LIST.map((m) => {
                  const active = config.anatomy === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => controller.setAnatomy(m.id)}
                      className={`w-full overflow-hidden rounded-xl border text-left transition-all ${
                        active
                          ? 'border-[#d8b87c]/85 bg-[#d8b87c]/[0.07]'
                          : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                      }`}
                    >
                      <EyeThumbnail
                        controller={controller}
                        anatomy={m.id}
                        iris={config.profileIris[m.id] ?? m.defaultIris}
                        skin={config.profileSkin[m.id] ?? m.defaultSkin}
                        organism={config.organism}
                        width={240}
                        height={108}
                        className="h-24 w-full"
                        alt={m.label}
                      />
                      <div className="p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-[13px] font-semibold ${active ? 'text-[#f3d9a4]' : 'text-[#ece8e1]'}`}>
                            {m.label}
                          </span>
                          <span className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono-raw text-[9.5px] text-white/55">
                            {m.source}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-white/52">{m.desc}</p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {m.traits.map((tr) => (
                            <span
                              key={tr}
                              className="rounded-md border border-white/[0.07] bg-black/30 px-1.5 py-0.5 text-[9.5px] text-white/60"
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

              <ToggleRow
                label="Синхронизировать палитру профиля"
                hint="Запоминает радужку и оттенок кожи отдельно для каждой модели"
                checked={config.syncAnatomyLook}
                onChange={(v) => controller.setConfig({ syncAnatomyLook: v })}
              />

              <Accordion title="Геометрия разреза" subtitle={activeAnatomy.tagline} defaultOpen>
                <SliderRow label="Ширина глаза" value={params.eyeWidth} min={0.76} max={1.28} defaultValue={defP.eyeWidth} format={mul} onChange={(v) => controller.setAnatomyParams({ eyeWidth: v })} />
                <SliderRow label="Высота раскрытия" value={params.eyeHeight} min={0.62} max={1.38} defaultValue={defP.eyeHeight} format={mul} onChange={(v) => controller.setAnatomyParams({ eyeHeight: v })} />
                <SliderRow label="Кантальный наклон" value={params.canthalTilt} min={-0.22} max={0.28} defaultValue={defP.canthalTilt} onChange={(v) => controller.setAnatomyParams({ canthalTilt: v })} />
                <SliderRow label="Нависание века" value={params.hoodDepth} min={0} max={1.45} defaultValue={defP.hoodDepth} format={pct} onChange={(v) => controller.setAnatomyParams({ hoodDepth: v })} />
                <SliderRow label="Высота складки" value={params.creaseHeight} min={0.4} max={1.6} defaultValue={defP.creaseHeight} format={mul} onChange={(v) => controller.setAnatomyParams({ creaseHeight: v })} />
              </Accordion>

              <Accordion title="Радужка и ресницы" defaultOpen>
                <SliderRow label="Размер радужки" value={params.irisSize} min={0.72} max={1.28} defaultValue={defP.irisSize} format={mul} onChange={(v) => controller.setAnatomyParams({ irisSize: v })} />
                <SliderRow label="Вытянутость радужки" value={params.irisOval} min={0.9} max={1.18} defaultValue={defP.irisOval} format={mul} onChange={(v) => controller.setAnatomyParams({ irisOval: v })} />
                <SliderRow label="Свечение радужки" value={params.irisGlow} min={0} max={1.85} defaultValue={defP.irisGlow} format={pct} onChange={(v) => controller.setAnatomyParams({ irisGlow: v })} />
                <SliderRow label="Лимбальное кольцо" value={params.limbusStrength} min={0.2} max={1.8} defaultValue={defP.limbusStrength} format={pct} onChange={(v) => controller.setAnatomyParams({ limbusStrength: v })} />
                {!isEntity ? (
                  <>
                    <SliderRow label="Длина ресниц" value={params.lashLength} min={0} max={1.8} defaultValue={defP.lashLength} format={pct} onChange={(v) => controller.setAnatomyParams({ lashLength: v })} />
                    <SliderRow label="Густота ресниц" value={params.lashDensity} min={0} max={1.6} defaultValue={defP.lashDensity} format={pct} onChange={(v) => controller.setAnatomyParams({ lashDensity: v })} />
                    {config.anatomy === 'feminine' && (
                      <SliderRow label="Изгиб ресниц" value={params.lashCurl} min={0} max={1.7} defaultValue={defP.lashCurl} format={pct} onChange={(v) => controller.setAnatomyParams({ lashCurl: v })} />
                    )}
                    <SliderRow label="Подводка / контур" value={params.eyelinerWeight} min={0} max={1.6} defaultValue={defP.eyelinerWeight} format={pct} onChange={(v) => controller.setAnatomyParams({ eyelinerWeight: v })} />
                    <ToggleRow label="Показывать бровь" checked={params.browVisible} onChange={(v) => controller.setAnatomyParams({ browVisible: v })} />
                    {params.browVisible && (
                      <>
                        <SliderRow label="Выраженность брови" value={params.browStrength} min={0} max={1.5} defaultValue={defP.browStrength} format={pct} onChange={(v) => controller.setAnatomyParams({ browStrength: v })} />
                        <SliderRow label="Изгиб брови" value={params.browArch} min={-0.45} max={0.65} defaultValue={defP.browArch} onChange={(v) => controller.setAnatomyParams({ browArch: v })} />
                        <SliderRow label="Толщина брови" value={params.browThickness} min={0.35} max={1.65} defaultValue={defP.browThickness} format={mul} onChange={(v) => controller.setAnatomyParams({ browThickness: v })} />
                      </>
                    )}
                    <SliderRow label="Капилляры склеры" value={params.capillaries} min={0} max={1.6} defaultValue={defP.capillaries} format={pct} onChange={(v) => controller.setAnatomyParams({ capillaries: v })} />
                  </>
                ) : (
                  <>
                    <SliderRow label="Длина био-нитей" value={params.filamentLength} min={0.2} max={1.7} defaultValue={defP.filamentLength} format={mul} onChange={(v) => controller.setAnatomyParams({ filamentLength: v })} />
                    <SliderRow label="Рельеф складок мантии" value={params.mantlePleats} min={0.15} max={1.7} defaultValue={defP.mantlePleats} format={mul} onChange={(v) => controller.setAnatomyParams({ mantlePleats: v })} />
                  </>
                )}
              </Accordion>
            </>
          )}

          {/* ===================================================== RENDERING */}
          {tab === 'rendering' && (
            <>
              <div className="space-y-1.5">
                {RENDER_MODE_LIST.map((rm) => {
                  const active = config.renderMode === rm.id;
                  return (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => controller.setRenderMode(rm.id)}
                      onMouseEnter={() => hoverPreview && controller.setPreview({ renderMode: rm.id })}
                      onMouseLeave={() => controller.setPreview(null)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-all ${
                        active
                          ? 'border-[#d8b87c]/85 bg-[#d8b87c]/12'
                          : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-[12.5px] font-medium ${active ? 'text-[#f3d9a4]' : 'text-[#ece8e1]'}`}>
                            {rm.label}
                          </span>
                          {rm.badge && (
                            <span className="rounded bg-[#d8b87c]/18 px-1.5 py-0.5 font-mono-raw text-[9px] text-[#f0d5a0]">
                              {rm.badge}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-[10.5px] text-white/45">{rm.desc}</div>
                      </div>
                      <span className="shrink-0 font-mono-raw text-[10px] text-white/35">{rm.sample.slice(0, 9)}</span>
                    </button>
                  );
                })}
              </div>

              {isPixel ? (
                <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                  <SectionLabel>Движок Pixel RGB</SectionLabel>
                  <Segmented
                    value={config.pixelMode}
                    options={[
                      { value: 'halfblock', label: 'ANSI Half-Block ▀▄' },
                      { value: 'hd', label: 'HD Smooth' },
                    ]}
                    onChange={(v) => controller.setPixelOptions({ mode: v })}
                  />
                  <ToggleRow
                    label="Адаптивное сглаживание (AA)"
                    hint="Сглаживает края век, зрачка и сердца в HD-режиме"
                    checked={config.pixelSmoothing}
                    onChange={(v) => controller.setPixelOptions({ smoothing: v })}
                  />
                  <ToggleRow
                    label="Дизеринг Байера 4×4"
                    hint="Без шума на пустом фоне (180-frames)"
                    checked={config.pixelDither}
                    onChange={(v) => controller.setConfig({ pixelDither: v })}
                  />
                  <ToggleRow
                    label="Сетка полублоков"
                    checked={config.pixelGrid}
                    onChange={(v) => controller.setPixelOptions({ grid: v })}
                  />
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                  <SectionLabel>Заливка ячеек (FG / BG)</SectionLabel>
                  <Segmented
                    value={config.cellFill}
                    options={CELL_FILLS.map((f) => ({ value: f.id, label: f.label, hint: f.desc }))}
                    onChange={(v) => controller.setCellFill(v)}
                  />
                </div>
              )}

              {/* 180 FPS pipeline & blitter controls (merged from 180-frames + WebGL2 GPU atlas) */}
              <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                <SectionLabel>Частота кадров · цель 180 FPS (5.56 ms)</SectionLabel>
                <Segmented
                  value={String(config.fpsCap)}
                  options={[
                    { value: '0', label: 'Макс' },
                    { value: '180', label: '180' },
                    { value: '120', label: '120' },
                    { value: '60', label: '60' },
                  ]}
                  onChange={(v) => controller.setConfig({ fpsCap: Number(v) as 0 | 60 | 120 | 180 })}
                />
                <Segmented
                  value={config.blitBackend}
                  options={[
                    { value: 'auto', label: 'Авто' },
                    { value: 'webgl2', label: 'WebGL2' },
                    { value: 'atlas-2d', label: 'Rust Atlas' },
                  ]}
                  onChange={(v) => controller.setConfig({ blitBackend: v as 'auto' | 'webgl2' | 'atlas-2d' })}
                />
                <ToggleRow
                  label="Адаптивное качество 180 FPS"
                  hint="Выкл. = 100% исходное разрешение"
                  checked={config.adaptiveQuality}
                  onChange={(v) => controller.setConfig({ adaptiveQuality: v })}
                />
                <div className="flex items-center justify-between border-t border-white/[0.06] pt-2 font-mono-raw text-[10px] text-white/45">
                  <span>WASM {telemetry.wasmMs.toFixed(2)}ms · Blit {telemetry.blitMs.toFixed(2)}ms</span>
                  <span className={telemetry.over180Pct <= 5 ? 'text-emerald-300/85' : 'text-amber-300/85'}>
                    &gt;5.56ms: {telemetry.over180Pct}%
                  </span>
                </div>
              </div>

              {config.renderMode === 'custom' && (
                <div className="space-y-2.5 rounded-xl border border-[#d8b87c]/30 bg-[#d8b87c]/[0.05] p-3.5">
                  <SectionLabel>Пользовательские символы</SectionLabel>
                  <input
                    type="text"
                    value={config.customGlyphs}
                    onChange={(e) => controller.setCustomGlyphs(e.target.value)}
                    className="w-full rounded-lg border border-white/12 bg-black/50 px-3 py-2 font-mono-raw text-[12px] text-[#f2eee7] outline-none focus:border-[#d8b87c]"
                    placeholder=".:-=+*#%@"
                  />
                  <div className="flex flex-wrap gap-1">
                    {CUSTOM_GLYPH_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => controller.setCustomGlyphs(p.glyphs)}
                        className="rounded-md border border-white/10 bg-black/35 px-2 py-0.5 text-[10px] text-white/65 hover:border-[#d8b87c]/50 hover:text-white"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <ToggleRow label="Автосортировка по плотности" checked={config.customAutoSort} onChange={(v) => controller.setConfig({ customAutoSort: v })} />
                  <ToggleRow label="Инвертировать шкалу" checked={config.customInvert} onChange={(v) => controller.setConfig({ customInvert: v })} />
                  <ToggleRow label="Контурные штрихи (/ \\ | -)" checked={config.customContours} onChange={(v) => controller.setConfig({ customContours: v })} />
                </div>
              )}

              <SliderRow
                label="Плотность сетки / разрешение"
                value={config.density}
                min={0.55}
                max={1.6}
                defaultValue={DEFAULT_CONFIG.density}
                format={pct}
                onChange={(v) => controller.setConfig({ density: v })}
              />
              <SliderRow
                label="Масштаб (Zoom)"
                value={config.zoom}
                min={0.6}
                max={2.0}
                defaultValue={1.0}
                format={mul}
                onChange={(v) => controller.setConfig({ zoom: v })}
              />
              <ToggleRow label="Предпросмотр при наведении" checked={hoverPreview} onChange={setHoverPreview} />
            </>
          )}

          {/* ===================================================== EMOTIONS */}
          {tab === 'emotions' && (
            <>
              <div className="grid grid-cols-2 gap-1.5">
                {EMOTION_LIST.map((em) => {
                  const active = config.emotion === em.id;
                  return (
                    <button
                      key={em.id}
                      type="button"
                      onClick={() => controller.setEmotion(em.id)}
                      className={`flex flex-col rounded-xl border px-3 py-2 text-left transition-all ${
                        active
                          ? 'border-[#d8b87c]/85 bg-[#d8b87c]/12'
                          : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: em.accent, boxShadow: active ? `0 0 8px ${em.accent}` : 'none' }}
                          />
                          <span className={`truncate text-[11.5px] font-medium ${active ? 'text-[#f4dbb0]' : 'text-[#e5e1d8]'}`}>
                            {em.label}
                          </span>
                        </span>
                        {em.badge && (
                          <span className="shrink-0 rounded bg-white/[0.08] px-1 py-0.5 font-mono-raw text-[8.5px] text-white/65">
                            {em.badge}
                          </span>
                        )}
                      </div>
                      <span className="mt-0.5 truncate text-[9.5px] text-white/38">{em.en}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                <div className="text-[11px] leading-snug text-white/55">{activeEmotion.cue}</div>
                <SliderRow
                  label="Интенсивность эмоции"
                  value={config.intensity}
                  min={0}
                  max={1}
                  defaultValue={0.9}
                  format={pct}
                  accent={activeEmotion.accent}
                  onChange={(v) => controller.setIntensity(v)}
                />
                <ToggleRow
                  label="Автовозврат к нейтральной"
                  hint="Через 18 сек. плавно угасает"
                  checked={config.autoReturn}
                  onChange={(v) => controller.setConfig({ autoReturn: v })}
                />
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  <button type="button" onClick={() => controller.startle(0.95)} className="flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-black/30 py-1.5 text-[11px] text-white/70 hover:text-white">
                    <Zap className="h-3 w-3 text-[#d8b87c]" /> Испуг
                  </button>
                  <button type="button" onClick={() => controller.triggerTear()} className="flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-black/30 py-1.5 text-[11px] text-white/70 hover:text-white">
                    <Droplets className="h-3 w-3 text-[#7ea2cc]" /> Слеза
                  </button>
                  <button type="button" onClick={() => controller.blink({ double: true })} className="flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-black/30 py-1.5 text-[11px] text-white/70 hover:text-white">
                    <Eye className="h-3 w-3 text-white/60" /> 2× морг
                  </button>
                </div>
              </div>

              {/* Pupil shape & Rage/Love mechanics */}
              <Accordion title="Зрачок: Rage-щель и Love-расширение" badge="NEW" defaultOpen>
                <div className="space-y-1.5">
                  <div className="text-[11px] text-white/50">Форма зрачка (переопределение)</div>
                  <div className="flex flex-wrap gap-1">
                    {PUPIL_SHAPES.map((ps) => {
                      const active = params.pupilShape === ps.value;
                      return (
                        <button
                          key={ps.value}
                          type="button"
                          onClick={() => controller.setAnatomyParams({ pupilShape: ps.value })}
                          className={`rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors ${
                            active
                              ? 'border-[#d8b87c] bg-[#d8b87c] text-[#141009]'
                              : 'border-white/[0.08] bg-black/30 text-white/65 hover:text-white'
                          }`}
                        >
                          {ps.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <SliderRow label="Базовый размер зрачка" value={config.pupilScale} min={0.4} max={2.0} defaultValue={1.0} format={mul} onChange={(v) => controller.setConfig({ pupilScale: v })} />
                <SliderRow label="Сужение щели при Rage" value={config.rageSlitStrength} min={0} max={1.5} defaultValue={1.0} format={pct} accent="#d95342" onChange={(v) => controller.setConfig({ rageSlitStrength: v })} />
                <ToggleRow
                  label="Кошачья линза (180-frames)"
                  hint="Выкл. — тонкий суперэллипс 1st-v4"
                  checked={config.felineLenticular}
                  onChange={(v) => controller.setConfig({ felineLenticular: v })}
                />
                <SliderRow label="Макс. зрачок при Love" value={config.loveDilationMax} min={0.58} max={0.94} defaultValue={DEFAULT_CONFIG.loveDilationMax} format={pct} accent="#f0b89e" onChange={(v) => controller.setConfig({ loveDilationMax: v })} />
                <SliderRow label="Сила расширения Love" value={config.loveDilationStrength} min={0.2} max={1.5} defaultValue={1.0} format={pct} accent="#f0b89e" onChange={(v) => controller.setConfig({ loveDilationStrength: v })} />
              </Accordion>

              {/* Strongly in Love heart pupil settings (all 7 required controls) */}
              <Accordion title="Сердцевидный зрачок" subtitle="Strongly in Love · SDF-геометрия" badge="♥" defaultOpen={config.emotion === 'strongly-in-love' || params.pupilShape === 'heart'}>
                <ToggleRow
                  label="Включить зрачок-сердце"
                  hint="Геометрический SDF внутри радужки (Pixel RGB + ASCII)"
                  checked={config.heart.enabled}
                  onChange={(v) => controller.setHeartPupil({ enabled: v })}
                />
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11.5px] text-white/65">
                    <span>Цвет сердца</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={config.heart.color}
                        onChange={(e) => controller.setHeartPupil({ color: e.target.value })}
                        className="h-5 w-7 cursor-pointer rounded border border-white/15 bg-transparent"
                      />
                      <span className="font-mono-raw text-[10px] text-white/45">{config.heart.color}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {HEART_COLOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => controller.setHeartPupil({ color: hex })}
                        className={`h-5 w-5 rounded-full ring-1 transition-transform hover:scale-110 ${
                          config.heart.color === hex ? 'ring-2 ring-white' : 'ring-white/20'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={hex}
                      />
                    ))}
                  </div>
                </div>
                <SliderRow label="Размер сердца" value={config.heart.size} min={0.22} max={0.84} defaultValue={DEFAULT_HEART_CONFIG.size} format={pct} accent={config.heart.color} onChange={(v) => controller.setHeartPupil({ size: v })} />
                <SliderRow label="Интенсивность" value={config.heart.intensity} min={0} max={1.5} defaultValue={DEFAULT_HEART_CONFIG.intensity} format={pct} accent={config.heart.color} onChange={(v) => controller.setHeartPupil({ intensity: v })} />
                <SliderRow label="Свечение и ореол" value={config.heart.glow} min={0} max={2.0} defaultValue={DEFAULT_HEART_CONFIG.glow} format={pct} accent={config.heart.color} onChange={(v) => controller.setHeartPupil({ glow: v })} />
                <SliderRow label="Скорость пульсации" value={config.heart.pulseSpeed} min={0.2} max={4.0} defaultValue={DEFAULT_HEART_CONFIG.pulseSpeed} format={(v) => `${v.toFixed(2)} Hz`} accent={config.heart.color} onChange={(v) => controller.setHeartPupil({ pulseSpeed: v })} />
                <SliderRow label="Выраженность пульсации" value={config.heart.pulseAmount} min={0} max={1.5} defaultValue={DEFAULT_HEART_CONFIG.pulseAmount} format={pct} accent={config.heart.color} onChange={(v) => controller.setHeartPupil({ pulseAmount: v })} />
                <SliderRow label="Бархатный контур (4th-v4)" value={config.heart.darkRim} min={0} max={1} defaultValue={0} format={pct} accent={config.heart.color} onChange={(v) => controller.setHeartPupil({ darkRim: v })} />
                <button
                  type="button"
                  onClick={() => {
                    controller.setHeartPupil({ enabled: true });
                    controller.setEmotion('strongly-in-love', { intensity: 1.0 });
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#ff4c94]/20 py-1.5 text-[11.5px] font-medium text-[#ff9ec4] ring-1 ring-[#ff4c94]/40 transition-colors hover:bg-[#ff4c94]/30"
                >
                  <Heart className="h-3.5 w-3.5" /> Включить Strongly in Love
                </button>
              </Accordion>
            </>
          )}

          {/* ===================================================== APPEARANCE */}
          {tab === 'appearance' && (
            <>
              {!isEntity ? (
                <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                  <SectionLabel
                    action={
                      <button
                        type="button"
                        onClick={() => controller.resetSkinAdjust()}
                        className="text-[10.5px] text-[#d8b87c]/80 hover:text-[#f0d5a0]"
                      >
                        Сброс тона
                      </button>
                    }
                  >
                    Цвет кожи ({SKIN_LIST.length} пресетов)
                  </SectionLabel>
                  <div className="grid grid-cols-7 gap-1.5">
                    {SKIN_LIST.map((sk) => {
                      const active = config.skin === sk.id;
                      return (
                        <button
                          key={sk.id}
                          type="button"
                          title={`${sk.label} (${sk.tier})`}
                          onClick={() => controller.setSkin(sk.id)}
                          onMouseEnter={() => hoverPreview && controller.setPreview({ skin: sk.id })}
                          onMouseLeave={() => controller.setPreview(null)}
                          className={`relative flex h-7 w-full items-center justify-center rounded-lg border transition-transform hover:scale-105 ${
                            active ? 'border-[#d8b87c] ring-1 ring-[#d8b87c]' : 'border-white/15'
                          }`}
                          style={{ backgroundColor: sk.swatch }}
                        >
                          {active && <Check className={`h-3.5 w-3.5 ${sk.index <= 5 || sk.index === 13 ? 'text-black' : 'text-white'}`} />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-[#ece8e1]">{SKINS[config.skin]?.label}</span>
                    <span className="font-mono-raw text-[9.5px] text-white/40">{SKINS[config.skin]?.tier}</span>
                  </div>
                  <p className="text-[10px] leading-snug text-white/40">
                    Влияет только на кожу и веки — склера, радужка и зрачок не окрашиваются.
                  </p>
                  <div className="space-y-2 border-t border-white/[0.06] pt-2.5">
                    <SliderRow label="Оттенок (Hue)" value={config.skinAdjust.hue} min={-180} max={180} step={1} defaultValue={0} format={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}°`} onChange={(v) => controller.setSkinAdjust({ hue: v })} />
                    <SliderRow label="Яркость кожи" value={config.skinAdjust.brightness} min={-0.45} max={0.45} defaultValue={0} format={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`} onChange={(v) => controller.setSkinAdjust({ brightness: v })} />
                    <SliderRow label="Насыщенность" value={config.skinAdjust.saturation} min={-0.85} max={0.85} defaultValue={0} format={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`} onChange={(v) => controller.setSkinAdjust({ saturation: v })} />
                    <SliderRow label="Температура (холод ↔ тепло)" value={config.skinAdjust.temperature} min={-1} max={1} defaultValue={0} format={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`} onChange={(v) => controller.setSkinAdjust({ temperature: v })} />
                  </div>
                  {/* Save custom skin preset */}
                  <div className="flex gap-1.5 pt-1">
                    <input
                      type="text"
                      value={skinName}
                      onChange={(e) => setSkinName(e.target.value)}
                      placeholder="Название своего оттенка…"
                      className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-[11px] text-[#ece8e1] placeholder-white/30 outline-none focus:border-[#d8b87c]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveSkin}
                      className="rounded-lg border border-[#d8b87c]/40 bg-[#d8b87c]/14 px-2.5 py-1.5 text-[11px] font-medium text-[#f0d5a0] hover:bg-[#d8b87c]/25"
                    >
                      Сохранить
                    </button>
                  </div>
                  {customSkins.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {customSkins.map((cs) => (
                        <div key={cs.id} className="flex items-center gap-1 rounded-md border border-white/10 bg-black/35 pl-1.5 pr-1 py-0.5 text-[10px]">
                          <button type="button" onClick={() => controller.applyCustomSkin(cs)} className="flex items-center gap-1 text-white/75 hover:text-white">
                            <span className="h-2.5 w-2.5 rounded-full border border-white/25" style={{ backgroundColor: cs.swatch }} />
                            <span>{cs.name}</span>
                          </button>
                          <button type="button" onClick={() => onCustomSkinsChange(controller.deleteCustomSkin(cs.id))} className="text-white/35 hover:text-red-300" aria-label="Удалить">
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                  <SectionLabel>Органическая палитра Entity</SectionLabel>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ORGANISM_LIST.map((org) => {
                      const active = config.organism === org.id;
                      return (
                        <button
                          key={org.id}
                          type="button"
                          onClick={() => controller.setOrganism(org.id)}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] transition-all ${
                            active ? 'border-[#d8b87c] bg-[#d8b87c]/12 text-[#f3d9a4]' : 'border-white/[0.07] bg-black/25 text-white/65 hover:text-white'
                          }`}
                        >
                          <span className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-white/20" style={{ backgroundColor: org.swatch }} />
                          <span className="truncate">{org.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <Accordion title="Радужка (22 палитры)" defaultOpen>
                {renderIrisGroup('Драгоценные · v3', jewelIrises)}
                {renderIrisGroup('Идеализированные · v2 / v1', idealIrises)}
                {renderIrisGroup('Органические · Entity', orgIrises)}
              </Accordion>

              {!isEntity && (
                <Accordion title="Цвет ресниц и бровей">
                  <ToggleRow
                    label="Свой цвет ресниц"
                    hint="Переопределяет цвет ресниц из выбранной палитры кожи"
                    checked={config.useCustomLashColor}
                    onChange={(v) => controller.setConfig({ useCustomLashColor: v })}
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    {LASH_COLOR_LIST.map((lc) => {
                      const active = config.lashColor === lc.id && config.useCustomLashColor;
                      return (
                        <button
                          key={lc.id}
                          type="button"
                          onClick={() => controller.setConfig({ lashColor: lc.id, useCustomLashColor: true })}
                          className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-[11px] ${
                            active ? 'border-[#d8b87c] bg-[#d8b87c]/14 text-[#f3d9a4]' : 'border-white/[0.07] bg-black/30 text-white/65'
                          }`}
                        >
                          <span className="h-3.5 w-3.5 rounded-full ring-1 ring-white/25" style={{ backgroundColor: lc.swatch }} />
                          <span className="truncate">{lc.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </Accordion>
              )}

              <Accordion title="Цветовой режим (10 палитр)">
                <div className="space-y-1">
                  {COLOR_MODE_LIST.map((cm) => {
                    const active = config.colorMode === cm.id;
                    return (
                      <button
                        key={cm.id}
                        type="button"
                        onClick={() => controller.setColorMode(cm.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11.5px] ${
                          active ? 'border-[#d8b87c]/80 bg-[#d8b87c]/12 text-[#f3d9a4]' : 'border-white/[0.06] bg-black/25 text-white/65 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{cm.label}</span>
                        <span
                          className="h-3 w-16 shrink-0 rounded-full ring-1 ring-white/15"
                          style={{ background: `linear-gradient(to right, ${cm.stops.join(', ')})` }}
                        />
                      </button>
                    );
                  })}
                </div>
              </Accordion>

              <Accordion title="Фон и освещение" defaultOpen>
                <div className="grid grid-cols-8 gap-1.5">
                  {BACKDROP_LIST.map((b) => {
                    const active = config.backdrop === b.id;
                    const bg = b.id === 'custom' ? config.customBg : b.swatch;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        title={b.label}
                        onClick={() => controller.setBackdrop(b.id)}
                        className={`h-7 rounded-lg border transition-transform hover:scale-105 ${
                          active ? 'border-[#d8b87c] ring-1 ring-[#d8b87c]' : 'border-white/15'
                        }`}
                        style={{ backgroundColor: bg }}
                      />
                    );
                  })}
                </div>
                {config.backdrop === 'custom' && (
                  <div className="flex items-center justify-between rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-[11px]">
                    <span className="text-white/65">Свой цвет фона</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-raw text-[10.5px] text-white/55">{config.customBg}</span>
                      <input
                        type="color"
                        value={config.customBg}
                        onChange={(e) => controller.setConfig({ customBg: e.target.value })}
                        className="h-6 w-8 cursor-pointer rounded border border-white/15 bg-transparent"
                      />
                    </div>
                  </div>
                )}
                <SliderRow label="Освещённость (рефлекс)" value={config.light} min={0} max={1} defaultValue={DEFAULT_CONFIG.light} format={pct} onChange={(v) => controller.setConfig({ light: v })} />
                <SliderRow label="Яркость" value={config.brightness} min={0.5} max={1.6} defaultValue={1} format={pct} onChange={(v) => controller.setConfig({ brightness: v })} />
                <SliderRow label="Контраст" value={config.contrast} min={0.55} max={1.65} defaultValue={1} format={pct} onChange={(v) => controller.setConfig({ contrast: v })} />
                <SliderRow label="Насыщенность" value={config.saturation} min={0} max={1.85} defaultValue={1} format={pct} onChange={(v) => controller.setConfig({ saturation: v })} />
                <SliderRow label="Блики и отражения" value={config.reflections} min={0} max={1.85} defaultValue={1.05} format={pct} onChange={(v) => controller.setConfig({ reflections: v })} />
                <SliderRow label="Детализация волокон" value={config.detail} min={0.25} max={1.6} defaultValue={1} format={pct} onChange={(v) => controller.setConfig({ detail: v })} />
              </Accordion>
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
                        onClick={() => controller.setBehavior(b.id)}
                        className={`rounded-xl border px-3 py-2 text-left transition-all ${
                          active ? 'border-[#d8b87c]/85 bg-[#d8b87c]/12 text-[#f3d9a4]' : 'border-white/[0.07] bg-white/[0.02] text-white/65 hover:text-white'
                        }`}
                      >
                        <div className="text-[11.5px] font-medium">{b.label}</div>
                        <div className="mt-0.5 truncate text-[9.5px] text-white/40">{b.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <SectionLabel>Направление взгляда</SectionLabel>
                <GazePad controller={controller} yaw={telemetry.yaw} pitch={telemetry.pitch} isManual={config.behavior === 'manual'} />
              </div>

              <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                <SliderRow label="Скорость симуляции" value={config.speed} min={0.15} max={3.0} defaultValue={1.0} format={mul} onChange={(v) => controller.setConfig({ speed: v })} />
                <SliderRow label="Частота моргания" value={config.blinkRate} min={0} max={3.0} defaultValue={1.0} format={mul} onChange={(v) => controller.setConfig({ blinkRate: v })} />
                <SliderRow label="Органичность" value={config.organicity} min={0} max={1.4} defaultValue={DEFAULT_CONFIG.organicity} format={pct} onChange={(v) => controller.setConfig({ organicity: v })} />
                <SliderRow label="Плавность переходов" value={config.smoothness} min={0.3} max={2.2} defaultValue={1.0} format={mul} onChange={(v) => controller.setConfig({ smoothness: v })} />
                <ToggleRow label="Автономные саккады и моргание" checked={config.autonomous} onChange={(v) => controller.setConfig({ autonomous: v })} />
                {isEntity && (
                  <>
                    <ToggleRow label="Показывать био-нити и реснички" checked={config.showFilaments} onChange={(v) => controller.setConfig({ showFilaments: v })} />
                    <ToggleRow label="Плавающие споры" checked={config.showSpores} onChange={(v) => controller.setConfig({ showSpores: v })} />
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onTogglePause}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] py-2 text-[11.5px] font-medium text-[#ece8e1] hover:border-[#d8b87c]/50"
                >
                  {paused ? <Play className="h-3.5 w-3.5 text-[#d8b87c]" /> : <Pause className="h-3.5 w-3.5 text-[#d8b87c]" />}
                  {paused ? 'Продолжить' : 'Пауза'}
                </button>
                <button
                  type="button"
                  onClick={() => controller.reboot()}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] py-2 text-[11.5px] font-medium text-[#ece8e1] hover:border-[#d8b87c]/50"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-white/60" /> Пробуждение
                </button>
              </div>
            </>
          )}

          {/* ===================================================== CUSTOMIZATION */}
          {tab === 'customization' && (
            <>
              <div className="space-y-2">
                <SectionLabel>Встроенные пресеты</SectionLabel>
                <div className="space-y-1.5">
                  {BUILTIN_PRESETS.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => {
                        controller.applyPreset(pr.id);
                        onNotify(`Применён «${pr.name}»`);
                      }}
                      className="flex w-full items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-left transition-colors hover:border-[#d8b87c]/50 hover:bg-white/[0.04]"
                    >
                      <span
                        className="h-6 w-6 shrink-0 rounded-full ring-1 ring-white/20"
                        style={{ background: `linear-gradient(135deg, ${pr.swatch[0]} 50%, ${pr.swatch[1]} 50%)` }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12px] font-medium text-[#ece8e1]">{pr.name}</div>
                        <div className="truncate text-[10px] text-white/42">{pr.subtitle}</div>
                      </div>
                      <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono-raw text-[9px] text-white/45">
                        {pr.anatomy}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                <SectionLabel
                  action={
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-1 text-[10.5px] text-[#d8b87c]/85 hover:text-[#f0d5a0]"
                    >
                      <Upload className="h-3 w-3" /> Импорт JSON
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
                    placeholder="Название нового пресета…"
                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-[11.5px] text-[#ece8e1] placeholder-white/30 outline-none focus:border-[#d8b87c]"
                  />
                  <button
                    type="button"
                    onClick={handleSavePreset}
                    className="flex items-center gap-1 rounded-lg bg-[#d8b87c] px-2.5 py-1.5 text-[11px] font-medium text-[#141009] hover:bg-[#e5c891]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" /> Сохранить
                  </button>
                </div>
                {userPresets.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {userPresets.map((pr) => (
                      <div key={pr.id} className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-black/30 px-2.5 py-1.5">
                        <button type="button" onClick={() => { controller.applyPreset(pr.id); onNotify(`Применён «${pr.name}»`); }} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                          <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: `linear-gradient(135deg, ${pr.swatch[0]} 50%, ${pr.swatch[1]} 50%)` }} />
                          <span className="truncate text-[11.5px] text-[#e6e2da]">{pr.name}</span>
                        </button>
                        <button type="button" onClick={() => handleExportPreset(pr)} title="Скачать JSON" className="rounded p-1 text-white/40 hover:text-white">
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => { onPresetsChange(controller.deletePreset(pr.id)); onNotify(`Удалён «${pr.name}»`); }} title="Удалить" className="rounded p-1 text-white/40 hover:text-red-300">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
                <SectionLabel>Детерминированный Seed (Rust PRNG)</SectionLabel>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={0}
                    value={seedInput}
                    onChange={(e) => setSeedInput(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono-raw text-[11.5px] text-[#ece8e1] outline-none focus:border-[#d8b87c]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const n = Math.max(0, Math.floor(Number(seedInput) || 0));
                      controller.setConfig({ seed: n });
                      onNotify(`Seed установлен: ${n}`);
                    }}
                    className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[11px] text-white/75 hover:text-white"
                  >
                    Применить
                  </button>
                </div>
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
          <span className="flex items-center gap-1.5 truncate font-mono-raw text-[9.5px] text-[#d8b87c]/75">
            <Cpu className="h-3 w-3" /> RUST/WASM · {activeRender.en}
          </span>
          <button
            type="button"
            onClick={onOpenApi}
            className="flex items-center gap-1 font-mono-raw text-[10px] text-white/55 transition-colors hover:text-[#d8b87c]"
          >
            <Code2 className="h-3 w-3" /> API v4.0
          </button>
        </footer>
      </div>

      {/* Desktop sleek vertical icon rail (exact `best-eye/` aesthetic) */}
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
                active ? 'bg-[#d8b87c]/14 text-[#f0d5a0]' : 'text-white/42 hover:bg-white/[0.045] hover:text-white/80'
              }`}
            >
              {active && <span className="absolute -left-[6px] top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-r bg-[#d8b87c]" />}
              <Icon className="h-[17px] w-[17px]" strokeWidth={active ? 2 : 1.7} />
              <span className="text-[9px] font-medium leading-none tracking-[-0.01em]">{item.short}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
