import {
  Activity,
  BookmarkPlus,
  Check,
  ChevronRight,
  Crosshair,
  Download,
  Droplets,
  Eye,
  EyeOff,
  Grid3x3,
  HeartPulse,
  LayoutGrid,
  Palette,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ScanEye,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  ANATOMIES,
  ANATOMY_LIST,
  BACKGROUNDS,
  BEHAVIOR_MODES,
  CELL_FILLS,
  COLOR_MODE_LIST,
  CURATED_PRESETS,
  CUSTOM_GLYPH_PRESETS,
  DEFAULT_CONFIG,
  EMOTION_LIST,
  EMOTIONS,
  IRIS_LIST,
  IRISES,
  LASH_COLOR_LIST,
  loadUserPresets,
  ORGANISM_LIST,
  PUPIL_SHAPES,
  RENDER_STYLE_LIST,
  RENDER_STYLES,
  SKIN_TONE_LIST,
  type EmotionId,
  type EyeConfig,
  type EyeController,
  type EyeTelemetry,
  type RenderStyleId,
  type StudioTabId,
  type UserPreset,
} from '../eye';
import { EyeThumbnail } from './EyeThumbnail';
import { Accordion, GazePad, SectionTitle, Segmented, Slider, Toggle } from './StudioControls';

const NAV_ITEMS: { id: StudioTabId; label: string; en: string; icon: typeof Eye }[] = [
  { id: 'overview', label: 'Обзор', en: 'OVERVIEW', icon: LayoutGrid },
  { id: 'anatomy', label: 'Анатомия', en: 'ANATOMY', icon: ScanEye },
  { id: 'rendering', label: 'Рендер', en: 'RENDERING', icon: Grid3x3 },
  { id: 'emotions', label: 'Эмоции', en: 'EMOTIONS', icon: HeartPulse },
  { id: 'appearance', label: 'Вид', en: 'APPEARANCE', icon: Palette },
  { id: 'animation', label: 'Движение', en: 'ANIMATION', icon: Activity },
  { id: 'customization', label: 'Пресеты', en: 'CUSTOM', icon: SlidersHorizontal },
];

const QUICK_EMOTIONS: EmotionId[] = ['neutral', 'rage', 'hunt', 'love', 'shock', 'fear', 'sadness', 'focus'];
const QUICK_STYLES: RenderStyleId[] = ['ascii', 'dense', 'fullcolor-ascii', 'pixel'];

interface ControlPanelProps {
  controller: EyeController;
  config: EyeConfig;
  telemetry: EyeTelemetry;
  tab: StudioTabId;
  paused: boolean;
  onTogglePause: () => void;
  onTabChange: (tab: StudioTabId) => void;
  onExportJson: () => void;
  onNotify: (msg: string) => void;
}

export function ControlPanel({
  controller,
  config,
  telemetry,
  tab,
  paused,
  onTogglePause,
  onTabChange,
  onExportJson,
  onNotify,
}: ControlPanelProps) {
  const [userPresets, setUserPresets] = useState<UserPreset[]>(() => loadUserPresets());
  const [presetName, setPresetName] = useState('');
  const [savingQuick, setSavingQuick] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const anatomyMeta = ANATOMIES[config.anatomy];
  const anatomyParams = config.anatomyParams[config.anatomy];
  const anatomyDefaults = anatomyMeta.defaults;
  const activeEmotion = EMOTIONS[config.emotion];
  const activeStyle = RENDER_STYLES[config.renderStyle];
  const activeIris = IRISES[config.iris];
  const curatedForAnatomy = CURATED_PRESETS.filter((p) => p.anatomy === config.anatomy);
  const isHuman = anatomyMeta.isHuman;
  const isPixel = config.renderStyle === 'pixel';

  const clearHoverPreview = () => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    controller.setPreview(null);
  };

  const scheduleHoverPreview = (patch: Partial<EyeConfig>) => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      controller.setPreview(patch);
    }, 95);
  };

  useEffect(() => {
    clearHoverPreview();
    scrollRef.current?.scrollTo({ top: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => () => clearHoverPreview(), /* eslint-disable-next-line react-hooks/exhaustive-deps */ []);

  const handleSavePreset = (nameInput?: string) => {
    const created = controller.saveCurrentPreset(nameInput ?? presetName);
    setUserPresets((prev) => [created, ...prev.filter((p) => p.id !== created.id)].slice(0, 32));
    setPresetName('');
    setSavingQuick(false);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1400);
  };

  const handleDeletePreset = (id: string) => {
    controller.deleteUserPreset(id);
    setUserPresets((prev) => prev.filter((p) => p.id !== id));
  };

  const handleImportFile = (file: File | undefined) => {
    if (!file) return;
    file
      .text()
      .then((txt) => {
        if (controller.importConfigJson(txt)) {
          onNotify('Конфигурация JSON загружена');
        } else {
          onNotify('Некорректный JSON-файл');
        }
      })
      .catch(() => onNotify('Ошибка чтения файла'));
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === tab)!;

  return (
    <aside className="flex h-full min-h-0 flex-col border-t border-white/[0.08] bg-[#0a0c11] md:flex-row md:border-t-0 md:border-l">
      {/* Slim Vertical Icon Rail (horizontal strip on mobile) */}
      <nav
        aria-label="Разделы настроек"
        className="studio-scroll flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-white/[0.07] bg-[#07090d] px-1.5 py-1.5 md:w-[68px] md:flex-col md:overflow-x-hidden md:overflow-y-auto md:border-r md:border-b-0 md:px-1.5 md:py-2.5"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.id === tab;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              title={`${item.en} · ${item.label}`}
              className={`group relative flex shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 transition md:w-full md:px-1 md:py-2.5 ${
                active
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-zinc-500 hover:bg-white/[0.035] hover:text-zinc-200'
              }`}
            >
              {active && (
                <span className="absolute right-2 bottom-0 left-2 h-[2px] rounded-full bg-[var(--accent)] md:inset-y-2 md:right-auto md:left-0 md:h-auto md:w-[2.5px]" />
              )}
              <Icon className="h-[16px] w-[16px]" strokeWidth={active ? 2 : 1.75} />
              <span className="text-[9.5px] leading-none font-medium tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Scrollable Column */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-baseline justify-between border-b border-white/[0.06] px-4 py-3">
          <div>
            <div className="font-mono text-[10px] font-semibold tracking-[0.14em] text-[var(--accent)]">
              {currentNav.en}
            </div>
            <h2 className="text-[14.5px] font-semibold text-zinc-100">{currentNav.label}</h2>
          </div>
          <span className="rounded-md border border-white/[0.08] bg-white/[0.025] px-2 py-0.5 font-mono text-[10px] text-zinc-400">
            {anatomyMeta.id.toUpperCase()}
          </span>
        </div>

        <div ref={scrollRef} className="studio-scroll panel-in min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4" key={tab}>
          {/* ========================================================= OVERVIEW */}
          {tab === 'overview' && (
            <>
              <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.03] to-transparent">
                <div className="flex items-center gap-3 p-3">
                  <EyeThumbnail
                    anatomy={config.anatomy}
                    emotion={config.emotion}
                    renderStyle="pixel"
                    colorMode={config.colorMode}
                    iris={config.iris}
                    skinTone={config.skinTone}
                    organism={config.organism}
                    lashColor={config.lashColor}
                    pupilShape={anatomyParams.pupilShape}
                    width={132}
                    height={72}
                    zoom={1.18}
                    className="h-[58px] w-[104px] shrink-0 rounded-xl border border-white/[0.08]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-[9.5px] tracking-[0.12em] text-[var(--accent)]">
                      {anatomyMeta.code}
                    </div>
                    <div className="truncate text-[14px] font-semibold text-zinc-100">{anatomyMeta.label}</div>
                    <div className="truncate text-[11px] text-zinc-400">{anatomyMeta.tagline}</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-zinc-300">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: activeEmotion.accent }} />
                        {activeEmotion.label}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: activeIris.swatch }} />
                        {telemetry.pupilShape}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3-Model Anatomy Strip */}
              <div className="space-y-2">
                <SectionTitle
                  action={
                    <button
                      type="button"
                      onClick={() => onTabChange('anatomy')}
                      className="inline-flex items-center gap-0.5 text-[10.5px] text-zinc-500 transition hover:text-[var(--accent)]"
                    >
                      подробнее <ChevronRight className="h-3 w-3" />
                    </button>
                  }
                >
                  Анатомический профиль
                </SectionTitle>
                <div className="grid grid-cols-3 gap-2">
                  {ANATOMY_LIST.map((m) => {
                    const active = m.id === config.anatomy;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => controller.setAnatomy(m.id)}
                        className={`group overflow-hidden rounded-xl border text-left transition ${
                          active
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                            : 'border-white/[0.075] bg-white/[0.015] hover:border-white/20'
                        }`}
                      >
                        <EyeThumbnail
                          anatomy={m.id}
                          emotion={active ? config.emotion : 'neutral'}
                          renderStyle="pixel"
                          iris={active ? config.iris : m.defaultIris}
                          skinTone={active ? config.skinTone : m.defaultSkin}
                          organism={active ? config.organism : m.defaultOrganism}
                          lashColor={active ? config.lashColor : 'auto'}
                          pupilShape={config.anatomyParams[m.id].pupilShape}
                          width={120}
                          height={66}
                          zoom={1.18}
                          className="aspect-[16/10] w-full"
                        />
                        <div className="px-2 py-1.5">
                          <div className={`truncate text-[11px] font-medium ${active ? 'text-zinc-100' : 'text-zinc-300'}`}>
                            {m.label}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Emotions */}
              <div className="space-y-2">
                <SectionTitle
                  action={
                    <button
                      type="button"
                      onClick={() => onTabChange('emotions')}
                      className="inline-flex items-center gap-0.5 text-[10.5px] text-zinc-500 transition hover:text-[var(--accent)]"
                    >
                      все 11 <ChevronRight className="h-3 w-3" />
                    </button>
                  }
                >
                  Быстрые эмоции
                </SectionTitle>
                <div className="grid grid-cols-2 gap-1.5" onMouseLeave={clearHoverPreview}>
                  {QUICK_EMOTIONS.map((id) => {
                    const em = EMOTIONS[id];
                    const active = config.emotion === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onMouseEnter={() => scheduleHoverPreview({ emotion: id })}
                        onClick={() => {
                          clearHoverPreview();
                          controller.setEmotion(id);
                        }}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[12px] transition ${
                          active
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] font-medium text-zinc-100'
                            : 'border-white/[0.065] bg-white/[0.018] text-zinc-300 hover:border-white/15 hover:bg-white/[0.04]'
                        }`}
                      >
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: em.accent }} />
                        <span className="truncate">{em.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Render Mode */}
              <div className="space-y-2">
                <SectionTitle
                  action={
                    <button
                      type="button"
                      onClick={() => onTabChange('rendering')}
                      className="inline-flex items-center gap-0.5 text-[10.5px] text-zinc-500 transition hover:text-[var(--accent)]"
                    >
                      все 9 <ChevronRight className="h-3 w-3" />
                    </button>
                  }
                >
                  Режим рендеринга · {activeStyle.shortLabel}
                </SectionTitle>
                <Segmented
                  size="xs"
                  value={QUICK_STYLES.includes(config.renderStyle) ? config.renderStyle : 'ascii'}
                  onChange={(id) => controller.setRenderStyle(id)}
                  options={[
                    { id: 'ascii', label: 'ASCII' },
                    { id: 'dense', label: 'Dense' },
                    { id: 'fullcolor-ascii', label: 'Color' },
                    { id: 'pixel', label: 'Pixel' },
                  ]}
                />
              </div>

              {/* Curated Presets */}
              <div className="space-y-2">
                <SectionTitle>Образы профиля</SectionTitle>
                <div className="grid grid-cols-2 gap-1.5">
                  {curatedForAnatomy.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => controller.applyPreset(pr)}
                      className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.018] px-2.5 py-2 text-left transition hover:border-white/20 hover:bg-white/[0.04]"
                    >
                      <span
                        className="h-5 w-5 shrink-0 rounded-full border border-white/15"
                        style={{ background: `linear-gradient(135deg, ${pr.swatches[0]} 35%, ${pr.swatches[1]})` }}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[11.5px] font-medium text-zinc-200">{pr.label}</div>
                        <div className="truncate text-[9.5px] text-zinc-500">{pr.subtitle}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Actions */}
              <div className="space-y-2">
                <SectionTitle>Действия</SectionTitle>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => controller.blink()}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.025] py-2 text-[11.5px] text-zinc-200 transition hover:border-white/20 hover:bg-white/[0.05]"
                  >
                    <EyeOff className="h-3.5 w-3.5 text-zinc-400" />
                    Моргнуть
                  </button>
                  <button
                    type="button"
                    onClick={() => controller.startle(0.92)}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.025] py-2 text-[11.5px] text-zinc-200 transition hover:border-white/20 hover:bg-white/[0.05]"
                  >
                    <Zap className="h-3.5 w-3.5 text-zinc-400" />
                    Испуг
                  </button>
                  <button
                    type="button"
                    onClick={() => controller.triggerTear()}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.025] py-2 text-[11.5px] text-zinc-200 transition hover:border-white/20 hover:bg-white/[0.05]"
                  >
                    <Droplets className="h-3.5 w-3.5 text-sky-400/80" />
                    Пустить слезу
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      controller.setTarget(0, 0, { duration: 2.0 });
                      controller.setConfig({ zoom: 1.0 }, true);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.025] py-2 text-[11.5px] text-zinc-200 transition hover:border-white/20 hover:bg-white/[0.05]"
                  >
                    <Crosshair className="h-3.5 w-3.5 text-zinc-400" />
                    В центр
                  </button>
                </div>
              </div>
            </>
          )}

          {/* ========================================================= ANATOMY */}
          {tab === 'anatomy' && (
            <>
              <div className="space-y-3">
                {ANATOMY_LIST.map((m) => {
                  const active = m.id === config.anatomy;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => controller.setAnatomy(m.id)}
                      className={`group block w-full overflow-hidden rounded-2xl border text-left transition ${
                        active
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] shadow-[0_0_24px_-12px_var(--accent)]'
                          : 'border-white/[0.08] bg-white/[0.016] hover:border-white/20 hover:bg-white/[0.03]'
                      }`}
                    >
                      <EyeThumbnail
                        anatomy={m.id}
                        emotion={active ? config.emotion : 'neutral'}
                        renderStyle="pixel"
                        colorMode={active ? config.colorMode : 'truecolor'}
                        iris={active ? config.iris : m.defaultIris}
                        skinTone={active ? config.skinTone : m.defaultSkin}
                        organism={active ? config.organism : m.defaultOrganism}
                        lashColor={active ? config.lashColor : 'auto'}
                        pupilShape={config.anatomyParams[m.id].pupilShape}
                        width={290}
                        height={130}
                        zoom={1.15}
                        className="aspect-[2.25/1] w-full border-b border-white/[0.06]"
                      />
                      <div className="p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-mono text-[9.5px] tracking-[0.12em] text-zinc-400">{m.code}</div>
                            <div className="text-[13.5px] font-semibold text-zinc-100">
                              {m.label}{' '}
                              <span className="text-[11px] font-normal text-zinc-400">· {m.en}</span>
                            </div>
                          </div>
                          {active && (
                            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[#07080b]">
                              <Check className="h-3 w-3" strokeWidth={2.75} />
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">{m.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Quick Pupil Shape selector right inside Anatomy */}
              <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                <SectionTitle>Форма зрачка · {anatomyMeta.label}</SectionTitle>
                <Segmented
                  size="xs"
                  value={anatomyParams.pupilShape === 'ovoid' ? 'expressive' : anatomyParams.pupilShape}
                  onChange={(id) => controller.setAnatomyParams({ pupilShape: id })}
                  options={PUPIL_SHAPES}
                />
                <p className="text-[10.5px] text-zinc-500">
                  {PUPIL_SHAPES.find((p) => p.id === anatomyParams.pupilShape)?.hint ??
                    'В режиме «Авто» у мужской и женской моделей зрачок круглый в покое и плавно сужается в кошачью щель при ярости и охоте.'}
                </p>
              </div>

              <div className="space-y-2">
                <SectionTitle>Визуальные пресеты · {anatomyMeta.label}</SectionTitle>
                <div className="grid grid-cols-2 gap-2">
                  {curatedForAnatomy.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => controller.applyPreset(pr)}
                      className="flex items-center gap-2.5 rounded-xl border border-white/[0.075] bg-white/[0.02] p-2.5 text-left transition hover:border-white/20 hover:bg-white/[0.045]"
                    >
                      <span
                        className="h-6 w-6 shrink-0 rounded-full border border-white/15"
                        style={{ background: `radial-gradient(circle at 35% 35%, ${pr.swatches[1]}, ${pr.swatches[0]} 70%, #090b10)` }}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[11.5px] font-medium text-zinc-200">{pr.label}</div>
                        <div className="truncate text-[10px] text-zinc-500">{pr.subtitle}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onTabChange('customization')}
                className="flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-2.5 text-[12px] font-medium text-zinc-200 transition hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
              >
                <span>Настроить пропорции и геометрию</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}

          {/* ========================================================= RENDERING */}
          {tab === 'rendering' && (
            <>
              <div className="space-y-2" onMouseLeave={clearHoverPreview}>
                <SectionTitle>Движок и стиль символов</SectionTitle>
                <div className="grid grid-cols-2 gap-2">
                  {RENDER_STYLE_LIST.map((st) => {
                    const active = config.renderStyle === st.id;
                    const spanFull = st.id === 'pixel';
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onMouseEnter={() => scheduleHoverPreview({ renderStyle: st.id })}
                        onClick={() => {
                          clearHoverPreview();
                          controller.setRenderStyle(st.id);
                        }}
                        className={`group overflow-hidden rounded-xl border text-left transition ${
                          spanFull ? 'col-span-2' : ''
                        } ${
                          active
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                            : 'border-white/[0.075] bg-white/[0.016] hover:border-white/20 hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className={spanFull ? 'flex items-center gap-3 p-2' : ''}>
                          <EyeThumbnail
                            anatomy={config.anatomy}
                            emotion={config.emotion}
                            renderStyle={st.id}
                            colorMode={config.colorMode}
                            iris={config.iris}
                            skinTone={config.skinTone}
                            organism={config.organism}
                            lashColor={config.lashColor}
                            pupilShape={anatomyParams.pupilShape}
                            customGlyphs={config.customGlyphs}
                            customGlyphAutoSort={config.customGlyphAutoSort}
                            customGlyphInvert={config.customGlyphInvert}
                            width={spanFull ? 160 : 148}
                            height={spanFull ? 82 : 72}
                            zoom={st.isPixel ? 1.2 : 1.48}
                            className={
                              spanFull
                                ? 'h-[66px] w-[124px] shrink-0 rounded-lg border border-white/[0.08]'
                                : 'aspect-[2.05/1] w-full border-b border-white/[0.05]'
                            }
                          />
                          <div className={spanFull ? 'min-w-0 flex-1 pr-1' : 'px-2.5 py-2'}>
                            <div className="flex items-center justify-between gap-1.5">
                              <span className={`truncate text-[11.5px] font-semibold ${active ? 'text-zinc-100' : 'text-zinc-200'}`}>
                                {st.shortLabel}
                              </span>
                              {st.badge && (
                                <span className="shrink-0 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[var(--accent)]">
                                  {st.badge}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-[10px] text-zinc-400">
                              {spanFull ? 'Half-Block ▀▄ (2×Y) и HD RGB' : st.en}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {config.renderStyle === 'custom' && (
                <div className="space-y-3 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)]/50 p-3">
                  <SectionTitle>Редактор своих символов</SectionTitle>
                  <div className="space-y-1.5">
                    <label className="block text-[11px] text-zinc-300">
                      Символы от тёмного к светлому (слева направо)
                    </label>
                    <input
                      type="text"
                      value={config.customGlyphs}
                      onChange={(e) => controller.setConfig({ customGlyphs: e.target.value }, true)}
                      placeholder=" .,:;-=+*#%@"
                      className="font-mono-ascii w-full rounded-lg border border-white/15 bg-black/50 px-2.5 py-1.5 text-[13px] tracking-widest text-zinc-100 outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CUSTOM_GLYPH_PRESETS.map((gp) => (
                      <button
                        key={gp.label}
                        type="button"
                        onClick={() => controller.setCustomGlyphs(gp.ramp)}
                        className="rounded-md border border-white/10 bg-black/40 px-2 py-1 text-[10.5px] text-zinc-300 transition hover:border-[var(--accent-border)] hover:text-zinc-100"
                      >
                        {gp.label}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-0.5 pt-1">
                    <Toggle
                      label="Автосортировка по плотности"
                      desc="Измеряет реальную яркость каждого глифа"
                      checked={config.customGlyphAutoSort}
                      onChange={(v) => controller.setConfig({ customGlyphAutoSort: v }, true)}
                    />
                    <Toggle
                      label="Инвертировать порядок"
                      checked={config.customGlyphInvert}
                      onChange={(v) => controller.setConfig({ customGlyphInvert: v }, true)}
                    />
                    <Toggle
                      label="Сохранять контуры и ресницы"
                      checked={config.customGlyphContours}
                      onChange={(v) => controller.setConfig({ customGlyphContours: v }, true)}
                    />
                  </div>
                </div>
              )}

              {isPixel ? (
                <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                  <SectionTitle>Параметры Pixel RGB</SectionTitle>
                  <Segmented
                    size="xs"
                    value={config.pixelMode}
                    onChange={(id) => controller.setPixelOptions({ mode: id })}
                    options={[
                      { id: 'halfblock', label: 'ANSI Half-Block ▀▄' },
                      { id: 'hd', label: 'HD Smooth RGB' },
                    ]}
                  />
                  <div className="space-y-0.5">
                    <Toggle
                      label="Сглаживание границ (AA)"
                      desc="Мягкие переходы век, радужки и ресниц"
                      checked={config.pixelAA}
                      onChange={(v) => controller.setConfig({ pixelAA: v }, true)}
                    />
                    {config.pixelMode === 'halfblock' && (
                      <>
                        <Toggle
                          label="Дизеринг Байера 4×4"
                          desc="Убирает ступеньки на плавных градиентах"
                          checked={config.pixelDither}
                          onChange={(v) => controller.setConfig({ pixelDither: v }, true)}
                        />
                        <Toggle
                          label="Сетка ячеек терминала"
                          desc="Тонкая разлиновка ANSI-строк"
                          checked={config.pixelGrid}
                          onChange={(v) => controller.setConfig({ pixelGrid: v }, true)}
                        />
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <SectionTitle>Фон символов (ANSI Cell Fill)</SectionTitle>
                  <Segmented
                    value={config.renderStyle === 'fullcolor-ascii' ? 'solid' : config.cellFill}
                    onChange={(id) => {
                      if (config.renderStyle === 'fullcolor-ascii' && id !== 'solid') {
                        controller.setConfig({ renderStyle: 'dense', cellFill: id }, true);
                      } else {
                        controller.setCellFill(id);
                      }
                    }}
                    options={CELL_FILLS.map((f) => ({ id: f.id, label: f.label }))}
                  />
                  <p className="text-[10.5px] text-zinc-500">
                    {CELL_FILLS.find((f) => f.id === (config.renderStyle === 'fullcolor-ascii' ? 'solid' : config.cellFill))?.desc}
                  </p>
                </div>
              )}

              <Slider
                label={isPixel ? 'Плотность пикселей' : 'Плотность символов'}
                value={2.23 - config.density}
                min={0.68}
                max={1.55}
                step={0.02}
                defaultValue={1.23}
                format={(v) => `${Math.round(((v - 0.68) / 0.87) * 100)}%`}
                onChange={(v) => controller.setConfig({ density: 2.23 - v }, true)}
              />
            </>
          )}

          {/* ========================================================= EMOTIONS */}
          {tab === 'emotions' && (
            <>
              <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                <Slider
                  label="Интенсивность эмоции"
                  hint="В ярости/охоте плавно сужает зрачок от круга к кошачьей щели"
                  value={config.intensity}
                  min={0.1}
                  max={1.0}
                  step={0.02}
                  defaultValue={0.9}
                  onChange={(v) => controller.setIntensity(v)}
                />
                <Toggle
                  label="Плавный возврат к нейтрали"
                  desc="Через ~18 сек эмоция естественно стихает"
                  checked={config.autoReturn}
                  onChange={(v) => controller.setConfig({ autoReturn: v }, true)}
                />
                <button
                  type="button"
                  onClick={() => controller.triggerTear()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-black/30 py-1.5 text-[11.5px] text-zinc-200 transition hover:border-sky-400/40 hover:text-sky-200"
                >
                  <Droplets className="h-3.5 w-3.5 text-sky-400" />
                  Пустить каплю слезы
                </button>
              </div>

              <div className="space-y-2" onMouseLeave={clearHoverPreview}>
                <SectionTitle>Состояния ({EMOTION_LIST.length})</SectionTitle>
                <div className="space-y-1.5">
                  {EMOTION_LIST.map((em) => {
                    const active = config.emotion === em.id;
                    return (
                      <button
                        key={em.id}
                        type="button"
                        onMouseEnter={() => scheduleHoverPreview({ emotion: em.id })}
                        onClick={() => {
                          clearHoverPreview();
                          controller.setEmotion(active && em.id !== 'neutral' ? 'neutral' : em.id);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl border p-1.5 text-left transition ${
                          active
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                            : 'border-white/[0.065] bg-white/[0.015] hover:border-white/18 hover:bg-white/[0.035]'
                        }`}
                      >
                        <EyeThumbnail
                          anatomy={config.anatomy}
                          emotion={em.id}
                          renderStyle="pixel"
                          colorMode={config.colorMode}
                          iris={config.iris}
                          skinTone={config.skinTone}
                          organism={config.organism}
                          lashColor={config.lashColor}
                          pupilShape={anatomyParams.pupilShape}
                          width={116}
                          height={60}
                          zoom={1.16}
                          className="h-[46px] w-[84px] shrink-0 rounded-lg border border-white/[0.07]"
                        />
                        <div className="min-w-0 flex-1 pr-1">
                          <div className="flex items-center gap-1.5">
                            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: em.accent }} />
                            <span className={`truncate text-[12.5px] font-medium ${active ? 'text-zinc-100' : 'text-zinc-200'}`}>
                              {em.label}
                            </span>
                            <span className="font-mono text-[9.5px] text-zinc-500">{em.en}</span>
                          </div>
                          <div className="mt-0.5 line-clamp-1 text-[10.5px] text-zinc-400">{em.cue}</div>
                        </div>
                        <span
                          className={`mr-1.5 h-2 w-2 shrink-0 rounded-full border transition ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent)] shadow-[0_0_8px_var(--accent)]'
                              : 'border-white/20 bg-transparent'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* ========================================================= APPEARANCE */}
          {tab === 'appearance' && (
            <>
              <div className="space-y-2" onMouseLeave={clearHoverPreview}>
                <SectionTitle>Цветовая палитра ({COLOR_MODE_LIST.length})</SectionTitle>
                <div className="grid grid-cols-2 gap-1.5">
                  {COLOR_MODE_LIST.map((cm) => {
                    const active = config.colorMode === cm.id;
                    return (
                      <button
                        key={cm.id}
                        type="button"
                        onMouseEnter={() => scheduleHoverPreview({ colorMode: cm.id })}
                        onClick={() => {
                          clearHoverPreview();
                          controller.setColorMode(cm.id);
                        }}
                        className={`rounded-lg border p-2 text-left transition ${
                          active
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                            : 'border-white/[0.07] bg-white/[0.016] hover:border-white/20'
                        }`}
                      >
                        <div
                          className="h-2 w-full rounded-full"
                          style={{ background: `linear-gradient(to right, ${cm.stops.join(', ')})` }}
                        />
                        <div className={`mt-1.5 truncate text-[11px] font-medium ${active ? 'text-zinc-100' : 'text-zinc-300'}`}>
                          {cm.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <SectionTitle>Цвет радужки ({IRIS_LIST.length})</SectionTitle>
                <div className="grid grid-cols-4 gap-1.5">
                  {IRIS_LIST.map((ir) => {
                    const active = config.iris === ir.id;
                    return (
                      <button
                        key={ir.id}
                        type="button"
                        onClick={() => controller.setIris(ir.id)}
                        title={ir.label}
                        className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 transition ${
                          active
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                            : 'border-white/[0.065] bg-white/[0.015] hover:border-white/20'
                        }`}
                      >
                        <span
                          className="relative h-6 w-6 rounded-full border border-white/15"
                          style={{
                            background: `radial-gradient(circle at 50% 62%, rgb(${ir.glow.join(',')}) 0%, ${ir.swatch} 48%, rgb(${ir.deep.join(',')}) 100%)`,
                          }}
                        >
                          <span className="absolute inset-[7px] rounded-full bg-[#07080d]" />
                          <span className="absolute top-[5px] left-[6px] h-1.5 w-1.5 rounded-full bg-white" />
                        </span>
                        <span className="w-full truncate text-center text-[9.5px] text-zinc-400">{ir.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {isHuman ? (
                <>
                  <div className="space-y-2">
                    <SectionTitle>Тон кожи век ({SKIN_TONE_LIST.length})</SectionTitle>
                    <div className="grid grid-cols-3 gap-1.5">
                      {SKIN_TONE_LIST.map((sk) => {
                        const active = config.skinTone === sk.id;
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            onClick={() => controller.setSkinTone(sk.id)}
                            className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition ${
                              active
                                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-zinc-100'
                                : 'border-white/[0.07] bg-white/[0.015] text-zinc-300 hover:border-white/20'
                            }`}
                          >
                            <span className="h-4 w-4 shrink-0 rounded-full border border-white/15" style={{ background: sk.swatch }} />
                            <span className="truncate text-[10.5px]">{sk.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <SectionTitle>Цвет ресниц и брови</SectionTitle>
                    <div className="flex flex-wrap gap-1.5">
                      {LASH_COLOR_LIST.map((lc) => {
                        const active = config.lashColor === lc.id;
                        return (
                          <button
                            key={lc.id}
                            type="button"
                            onClick={() => controller.setLashColor(lc.id)}
                            className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10.5px] transition ${
                              active
                                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-zinc-100'
                                : 'border-white/[0.08] bg-white/[0.015] text-zinc-400 hover:border-white/20'
                            }`}
                          >
                            <span className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ background: lc.swatch }} />
                            <span>{lc.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <SectionTitle>Ткань организма</SectionTitle>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ORGANISM_LIST.map((or) => {
                      const active = config.organism === or.id;
                      return (
                        <button
                          key={or.id}
                          type="button"
                          onClick={() => controller.setOrganism(or.id)}
                          className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition ${
                            active
                              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-zinc-100'
                              : 'border-white/[0.07] bg-white/[0.015] text-zinc-300 hover:border-white/20'
                          }`}
                        >
                          <span className="h-4 w-4 shrink-0 rounded-full border border-white/15" style={{ background: or.swatch }} />
                          <span className="truncate text-[10.5px]">{or.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <SectionTitle>Фон</SectionTitle>
                <div className="flex flex-wrap items-center gap-1.5">
                  {BACKGROUNDS.map((bg) => {
                    const active = config.backgroundMode === bg.id;
                    if (bg.id === 'custom') {
                      return (
                        <label
                          key={bg.id}
                          title="Свой цвет фона"
                          className={`relative flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[10.5px] transition ${
                            active
                              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-zinc-100'
                              : 'border-white/[0.08] bg-white/[0.015] text-zinc-400 hover:border-white/20'
                          }`}
                        >
                          <span className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ background: active ? config.customBg : bg.swatch }} />
                          <span>Свой</span>
                          <input
                            type="color"
                            value={config.customBg}
                            onChange={(e) => controller.setBackground('custom', e.target.value)}
                            className="absolute inset-0 cursor-pointer opacity-0"
                          />
                        </label>
                      );
                    }
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => controller.setBackground(bg.id)}
                        className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10.5px] transition ${
                          active
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-zinc-100'
                            : 'border-white/[0.08] bg-white/[0.015] text-zinc-400 hover:border-white/20'
                        }`}
                      >
                        <span className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ background: bg.swatch }} />
                        <span>{bg.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-white/[0.075] bg-white/[0.018] p-3">
                <SectionTitle className="mb-1">Оптика и тон</SectionTitle>
                <Slider
                  label="Освещённость (рефлекс зрачка)"
                  value={config.light}
                  min={0.05}
                  max={1.0}
                  step={0.01}
                  defaultValue={DEFAULT_CONFIG.light}
                  onChange={(v) => controller.setConfig({ light: v }, true)}
                />
                <Slider
                  label="Яркость"
                  value={config.brightness}
                  min={0.55}
                  max={1.5}
                  step={0.02}
                  defaultValue={1.0}
                  onChange={(v) => controller.setConfig({ brightness: v }, true)}
                />
                <Slider
                  label="Контрастность"
                  value={config.contrast}
                  min={0.6}
                  max={1.5}
                  step={0.02}
                  defaultValue={1.0}
                  onChange={(v) => controller.setConfig({ contrast: v }, true)}
                />
                <Slider
                  label="Насыщенность"
                  value={config.saturation}
                  min={0.0}
                  max={1.7}
                  step={0.02}
                  defaultValue={1.0}
                  onChange={(v) => controller.setConfig({ saturation: v }, true)}
                />
                <Slider
                  label="Отражения и блики"
                  value={config.reflections}
                  min={0.0}
                  max={1.75}
                  step={0.02}
                  defaultValue={1.0}
                  onChange={(v) => controller.setConfig({ reflections: v }, true)}
                />
                <Slider
                  label="Детализация волокон"
                  value={config.detail}
                  min={0.35}
                  max={1.45}
                  step={0.02}
                  defaultValue={1.0}
                  onChange={(v) => controller.setConfig({ detail: v }, true)}
                />
              </div>
            </>
          )}

          {/* ========================================================= ANIMATION */}
          {tab === 'animation' && (
            <>
              <div className="space-y-2">
                <SectionTitle>Режим взгляда</SectionTitle>
                <div className="grid grid-cols-2 gap-1.5">
                  {BEHAVIOR_MODES.map((bm) => {
                    const active = config.behavior === bm.id;
                    return (
                      <button
                        key={bm.id}
                        type="button"
                        onClick={() => controller.setBehavior(bm.id)}
                        className={`rounded-xl border px-2.5 py-2 text-left transition ${
                          active
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                            : 'border-white/[0.07] bg-white/[0.015] hover:border-white/20'
                        }`}
                      >
                        <div className={`text-[12px] font-medium ${active ? 'text-zinc-100' : 'text-zinc-200'}`}>
                          {bm.label}
                        </div>
                        <div className="mt-0.5 truncate text-[10px] text-zinc-500">{bm.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <GazePad
                yaw={telemetry.yaw}
                pitch={telemetry.pitch}
                onAim={(nx, ny) => {
                  if (config.behavior !== 'manual') controller.setBehavior('manual');
                  controller.setTarget(nx, ny, { pin: true });
                }}
                onCenter={() => {
                  controller.clearGaze();
                  controller.setTarget(0, 0, { duration: 1.4 });
                }}
              />

              <div className="space-y-3 rounded-xl border border-white/[0.075] bg-white/[0.018] p-3">
                <SectionTitle className="mb-1">Динамика и живость</SectionTitle>
                <Toggle
                  label="Автономное поведение"
                  desc="Самостоятельные фиксации и поиск целей"
                  checked={config.autonomous}
                  onChange={(v) => controller.setAutonomous(v)}
                />
                <Slider
                  label="Скорость времени"
                  value={config.speed}
                  min={0.25}
                  max={2.4}
                  step={0.05}
                  defaultValue={1.0}
                  format={(v) => `${v.toFixed(2)}×`}
                  onChange={(v) => controller.setConfig({ speed: v }, true)}
                />
                <Slider
                  label="Частота моргания"
                  value={config.blinkRate}
                  min={0.0}
                  max={2.8}
                  step={0.05}
                  defaultValue={1.0}
                  format={(v) => (v < 0.03 ? 'выкл' : `${v.toFixed(1)}×`)}
                  onChange={(v) => controller.setConfig({ blinkRate: v }, true)}
                />
                <Slider
                  label="Интенсивность микродвижений"
                  value={config.organicity}
                  min={0.0}
                  max={1.0}
                  step={0.02}
                  defaultValue={0.78}
                  onChange={(v) => controller.setConfig({ organicity: v }, true)}
                />
                <Slider
                  label="Плавность переходов эмоций"
                  value={config.transitionSmoothness}
                  min={0.35}
                  max={2.2}
                  step={0.05}
                  defaultValue={1.0}
                  format={(v) => `${v.toFixed(1)}×`}
                  onChange={(v) => controller.setConfig({ transitionSmoothness: v }, true)}
                />
              </div>

              <div className="space-y-1 rounded-xl border border-white/[0.075] bg-white/[0.018] p-3">
                <SectionTitle className="mb-1">Среда</SectionTitle>
                {!isHuman && (
                  <Toggle
                    label="Внешние реснички и нити"
                    desc="Плавающие биологические филаменты"
                    checked={config.showFilaments}
                    onChange={(v) => controller.setConfig({ showFilaments: v }, true)}
                  />
                )}
                <Toggle
                  label={isHuman ? 'Лёгкая пыльца в фоне' : 'Споры в пустоте'}
                  desc="Едва заметные дрейфующие частицы"
                  checked={config.showSpores}
                  onChange={(v) => controller.setConfig({ showSpores: v }, true)}
                />
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onTogglePause}
                  className="flex items-center justify-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.025] py-2 text-[11px] text-zinc-200 transition hover:border-white/20"
                >
                  {paused ? <Play className="h-3.5 w-3.5 text-emerald-400" /> : <Pause className="h-3.5 w-3.5 text-zinc-400" />}
                  {paused ? 'Пуск' : 'Пауза'}
                </button>
                <button
                  type="button"
                  onClick={() => controller.doubleBlink()}
                  className="flex items-center justify-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.025] py-2 text-[11px] text-zinc-200 transition hover:border-white/20"
                >
                  <Sparkles className="h-3.5 w-3.5 text-zinc-400" />
                  2× морг
                </button>
                <button
                  type="button"
                  onClick={() => controller.reboot()}
                  className="flex items-center justify-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.025] py-2 text-[11px] text-zinc-200 transition hover:border-white/20"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-zinc-400" />
                  Заново
                </button>
              </div>
            </>
          )}

          {/* ========================================================= CUSTOMIZATION */}
          {tab === 'customization' && (
            <>
              <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                <SectionTitle
                  action={
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={onExportJson}
                        title="Экспорт конфигурации JSON"
                        className="rounded p-1 text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        title="Импорт конфигурации JSON"
                        className="rounded p-1 text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100"
                      >
                        <Upload className="h-3.5 w-3.5" />
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={(e) => {
                          handleImportFile(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </div>
                  }
                >
                  Мои пресеты
                </SectionTitle>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSavePreset();
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Название пресета…"
                    maxLength={32}
                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/45 px-2.5 py-1.5 text-[12px] text-zinc-100 placeholder-zinc-500 outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-[11.5px] font-semibold text-[#07080b] transition hover:brightness-110"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Сохранить
                  </button>
                </form>
                {userPresets.length === 0 ? (
                  <p className="text-[11px] text-zinc-500">
                    Сохранённые пресеты хранятся локально в браузере. Также доступен экспорт/импорт JSON.
                  </p>
                ) : (
                  <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
                    {userPresets.map((up) => (
                      <div
                        key={up.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-black/30 px-2.5 py-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => controller.loadUserPreset(up)}
                          className="min-w-0 flex-1 text-left transition hover:text-[var(--accent)]"
                        >
                          <div className="truncate text-[11.5px] font-medium text-zinc-200">{up.name}</div>
                          <div className="font-mono text-[9.5px] text-zinc-500">
                            {up.anatomy} · {up.renderStyle}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePreset(up.id)}
                          aria-label={`Удалить ${up.name}`}
                          className="rounded p-1 text-zinc-500 transition hover:bg-white/[0.06] hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <SectionTitle>Геометрия · {anatomyMeta.label}</SectionTitle>

                <Accordion title="Форма и пропорции" subtitle="Ширина, раскрытие, наклон уголка" defaultOpen>
                  <Slider
                    label="Ширина глаза"
                    value={anatomyParams.eyeWidth}
                    min={0.78}
                    max={1.24}
                    step={0.01}
                    defaultValue={anatomyDefaults.eyeWidth}
                    onChange={(v) => controller.setAnatomyParams({ eyeWidth: v })}
                  />
                  <Slider
                    label="Высота раскрытия"
                    value={anatomyParams.eyeHeight}
                    min={0.70}
                    max={1.32}
                    step={0.01}
                    defaultValue={anatomyDefaults.eyeHeight}
                    onChange={(v) => controller.setAnatomyParams({ eyeHeight: v })}
                  />
                  <Slider
                    label="Наклон внешнего уголка"
                    value={anatomyParams.canthalTilt}
                    min={-0.35}
                    max={0.45}
                    step={0.01}
                    defaultValue={anatomyDefaults.canthalTilt}
                    format={(v) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}`}
                    onChange={(v) => controller.setAnatomyParams({ canthalTilt: v })}
                  />
                  <Slider
                    label="Масштаб камеры"
                    value={config.zoom}
                    min={0.7}
                    max={1.8}
                    step={0.02}
                    defaultValue={1.0}
                    format={(v) => `${v.toFixed(2)}×`}
                    onChange={(v) => controller.setConfig({ zoom: v }, true)}
                  />
                </Accordion>

                <Accordion
                  title={isHuman ? 'Веки и бровь' : 'Мантия и складки'}
                  subtitle={isHuman ? 'Нависание, двойное веко, форма брови' : 'Рельеф капюшона и радиальные складки'}
                >
                  <Slider
                    label={isHuman ? 'Нависание верхнего века' : 'Рельеф капюшона'}
                    value={anatomyParams.hoodDepth}
                    min={0.0}
                    max={1.4}
                    step={0.02}
                    defaultValue={anatomyDefaults.hoodDepth}
                    onChange={(v) => controller.setAnatomyParams({ hoodDepth: v })}
                  />
                  <Slider
                    label={isHuman ? 'Высота складки века' : 'Размах воротника'}
                    value={anatomyParams.creaseHeight}
                    min={0.5}
                    max={1.55}
                    step={0.02}
                    defaultValue={anatomyDefaults.creaseHeight}
                    onChange={(v) => controller.setAnatomyParams({ creaseHeight: v })}
                  />
                  {!isHuman && (
                    <Slider
                      label="Глубина складок мантии"
                      value={anatomyParams.mantlePleats}
                      min={0.2}
                      max={1.65}
                      step={0.02}
                      defaultValue={anatomyDefaults.mantlePleats}
                      onChange={(v) => controller.setAnatomyParams({ mantlePleats: v })}
                    />
                  )}
                  {isHuman && (
                    <>
                      <Toggle
                        label="Показывать бровь"
                        checked={anatomyParams.browVisible}
                        onChange={(v) => controller.setAnatomyParams({ browVisible: v })}
                      />
                      {anatomyParams.browVisible && (
                        <>
                          <Slider
                            label="Изгиб брови"
                            value={anatomyParams.browArch}
                            min={-0.35}
                            max={0.6}
                            step={0.02}
                            defaultValue={anatomyDefaults.browArch}
                            format={(v) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}`}
                            onChange={(v) => controller.setAnatomyParams({ browArch: v })}
                          />
                          <Slider
                            label="Толщина брови"
                            value={anatomyParams.browThickness}
                            min={0.5}
                            max={1.55}
                            step={0.02}
                            defaultValue={anatomyDefaults.browThickness}
                            onChange={(v) => controller.setAnatomyParams({ browThickness: v })}
                          />
                        </>
                      )}
                    </>
                  )}
                </Accordion>

                <Accordion
                  title={isHuman ? 'Ресницы и подводка' : 'Реснички и био-нити'}
                  subtitle={isHuman ? 'Длина, густота, стрелка и линия роста' : 'Длина, густота и филаменты'}
                >
                  <Slider
                    label="Длина"
                    value={anatomyParams.lashLength}
                    min={0.0}
                    max={1.6}
                    step={0.02}
                    defaultValue={anatomyDefaults.lashLength}
                    onChange={(v) => controller.setAnatomyParams({ lashLength: v })}
                  />
                  <Slider
                    label="Густота"
                    value={anatomyParams.lashDensity}
                    min={0.0}
                    max={1.5}
                    step={0.02}
                    defaultValue={anatomyDefaults.lashDensity}
                    onChange={(v) => controller.setAnatomyParams({ lashDensity: v })}
                  />
                  {isHuman ? (
                    <>
                      <Slider
                        label="Толщина подводки"
                        value={anatomyParams.lashLine}
                        min={0.25}
                        max={1.6}
                        step={0.02}
                        defaultValue={anatomyDefaults.lashLine}
                        onChange={(v) => controller.setAnatomyParams({ lashLine: v })}
                      />
                      <Slider
                        label="Длина стрелки уголка"
                        value={anatomyParams.wingLength}
                        min={0.0}
                        max={1.55}
                        step={0.02}
                        defaultValue={anatomyDefaults.wingLength}
                        onChange={(v) => controller.setAnatomyParams({ wingLength: v })}
                      />
                      <Slider
                        label="Нижние ресницы"
                        value={anatomyParams.lowerLashes}
                        min={0.0}
                        max={1.5}
                        step={0.02}
                        defaultValue={anatomyDefaults.lowerLashes}
                        onChange={(v) => controller.setAnatomyParams({ lowerLashes: v })}
                      />
                    </>
                  ) : (
                    <Slider
                      label="Длина био-нитей"
                      value={anatomyParams.filamentLength}
                      min={0.25}
                      max={1.6}
                      step={0.02}
                      defaultValue={anatomyDefaults.filamentLength}
                      onChange={(v) => controller.setAnatomyParams({ filamentLength: v })}
                    />
                  )}
                </Accordion>

                <Accordion title="Радужка и зрачок" subtitle="Размер, лимб, свечение, сосуды, форма зрачка">
                  <Slider
                    label="Размер радужки"
                    value={anatomyParams.irisSize}
                    min={0.78}
                    max={1.22}
                    step={0.01}
                    defaultValue={anatomyDefaults.irisSize}
                    onChange={(v) => controller.setAnatomyParams({ irisSize: v })}
                  />
                  <Slider
                    label="Вертикальная овальность"
                    value={anatomyParams.irisOval}
                    min={0.92}
                    max={1.16}
                    step={0.01}
                    defaultValue={anatomyDefaults.irisOval}
                    format={(v) => `1:${v.toFixed(2)}`}
                    onChange={(v) => controller.setAnatomyParams({ irisOval: v })}
                  />
                  <Slider
                    label="Толщина лимбального кольца"
                    value={anatomyParams.limbalStrength}
                    min={0.25}
                    max={1.75}
                    step={0.02}
                    defaultValue={anatomyDefaults.limbalStrength}
                    onChange={(v) => controller.setAnatomyParams({ limbalStrength: v })}
                  />
                  <Slider
                    label="Масштаб зрачка"
                    value={config.pupilScale}
                    min={0.48}
                    max={1.75}
                    step={0.02}
                    defaultValue={1.0}
                    onChange={(v) => controller.setConfig({ pupilScale: v }, true)}
                  />
                  <Slider
                    label="Внутреннее свечение радужки"
                    value={anatomyParams.irisGlow}
                    min={0.3}
                    max={1.65}
                    step={0.02}
                    defaultValue={anatomyDefaults.irisGlow}
                    onChange={(v) => controller.setAnatomyParams({ irisGlow: v })}
                  />
                  <Slider
                    label="Капилляры склеры"
                    value={anatomyParams.veinAmount}
                    min={0.0}
                    max={1.6}
                    step={0.02}
                    defaultValue={anatomyDefaults.veinAmount}
                    onChange={(v) => controller.setAnatomyParams({ veinAmount: v })}
                  />
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11.5px] text-zinc-300">Форма зрачка</div>
                    <Segmented
                      size="xs"
                      value={anatomyParams.pupilShape === 'ovoid' ? 'expressive' : anatomyParams.pupilShape}
                      onChange={(id) => controller.setAnatomyParams({ pupilShape: id })}
                      options={PUPIL_SHAPES}
                    />
                  </div>
                </Accordion>
              </div>

              <button
                type="button"
                onClick={() => controller.resetAnatomyParams()}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] py-2 text-[11.5px] text-zinc-300 transition hover:border-white/20 hover:text-zinc-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Сбросить геометрию «{anatomyMeta.label}»
              </button>
            </>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 border-t border-white/[0.07] bg-[#080a0f] px-3.5 py-2.5">
          {savingQuick ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSavePreset();
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                autoFocus
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setSavingQuick(false)}
                placeholder="Имя пресета…"
                className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/60 px-2.5 py-1 text-[11.5px] text-zinc-100 outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-[#07080b]"
              >
                OK
              </button>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSavingQuick(true)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.025] py-1.5 text-[11.5px] font-medium text-zinc-200 transition hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
              >
                {savedFlash ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Сохранено</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Сохранить пресет</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => controller.reset()}
                title="Сбросить все настройки"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-1.5 text-[11.5px] text-zinc-400 transition hover:border-white/20 hover:text-zinc-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Сброс</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
