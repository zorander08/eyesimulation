import { useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  Check,
  CircleDot,
  Eye,
  Grid3x3,
  HeartPulse,
  LayoutGrid,
  Moon,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  ANATOMY_PRESETS,
  ANATOMY_PROFILE_LIST,
  ANATOMY_PROFILES,
  BEHAVIOR_MODES,
  BG_MODES,
  CELL_FILLS,
  COLOR_MODE_LIST,
  COLOR_MODES,
  CUSTOM_GLYPH_PRESETS,
  EMOTION_LIST,
  EMOTIONS,
  GLYPH_STYLE_LIST,
  IRIS_LIST,
  ORGANISM_LIST,
  SKIN_LIST,
  type EyeConfig,
  type EyeController,
  type EyeTelemetry,
  type GlyphStyleId,
  type PupilShapeMode,
  type UserPreset,
} from '../eye';
import { EyePreview } from './EyePreview';
import { Accordion, GroupLabel, SectionTitle, StudioSlider, StudioToggle } from './UiPrimitives';

export type NavSectionId =
  | 'overview'
  | 'anatomy'
  | 'rendering'
  | 'emotions'
  | 'appearance'
  | 'animation'
  | 'customization';

const NAV_ITEMS: { id: NavSectionId; label: string; en: string; icon: typeof LayoutGrid }[] = [
  { id: 'overview', label: 'Обзор', en: 'OVERVIEW', icon: LayoutGrid },
  { id: 'anatomy', label: 'Анатомия', en: 'ANATOMY', icon: Eye },
  { id: 'rendering', label: 'Рендер', en: 'RENDERING', icon: Grid3x3 },
  { id: 'emotions', label: 'Эмоции', en: 'EMOTIONS', icon: HeartPulse },
  { id: 'appearance', label: 'Вид', en: 'APPEARANCE', icon: Palette },
  { id: 'animation', label: 'Анимация', en: 'ANIMATION', icon: Activity },
  { id: 'customization', label: 'Тюнинг', en: 'CUSTOM', icon: SlidersHorizontal },
];

const SHOWCASE_LOOKS: { label: string; sub: string; patch: Partial<EyeConfig> }[] = [
  {
    label: 'Лазурная ария',
    sub: 'Feminine · Pixel',
    patch: { anatomy: 'feminine', renderMode: 'pixel', iris: 'cerulean-aria', skin: 'ivory-rose', colorMode: 'truecolor' },
  },
  {
    label: 'Стальной охотник',
    sub: 'Masculine · Pixel',
    patch: { anatomy: 'masculine', renderMode: 'pixel', iris: 'steel-ice', skin: 'cool-alabaster', colorMode: 'truecolor' },
  },
  {
    label: 'Абиссаль',
    sub: 'Entity · ASCII',
    patch: { anatomy: 'entity', renderMode: 'ascii', glyphStyle: 'ascii', cellFill: 'veil', iris: 'ochre', organism: 'abyssal', colorMode: 'truecolor' },
  },
  {
    label: 'Медный офорт',
    sub: 'Etching · Mono',
    patch: { renderMode: 'ascii', glyphStyle: 'etching', cellFill: 'void', colorMode: 'mono' },
  },
];

const PUPIL_MODES: { id: PupilShapeMode; label: string }[] = [
  { id: 'auto', label: 'Авто' },
  { id: 'round', label: 'Круглый' },
  { id: 'slit', label: 'Щель' },
  { id: 'w-bar', label: 'W-волна' },
  { id: 'diamond', label: 'Ромб' },
];

interface ControlPanelProps {
  section: NavSectionId;
  onSectionChange: (s: NavSectionId) => void;
  config: EyeConfig;
  telemetry: EyeTelemetry;
  controller: EyeController;
  presets: UserPreset[];
  onSavePreset: (name: string) => void;
  onLoadPreset: (preset: UserPreset) => void;
  onDeletePreset: (id: string) => void;
}

export function ControlPanel({
  section,
  onSectionChange,
  config,
  telemetry,
  controller,
  presets,
  onSavePreset,
  onLoadPreset,
  onDeletePreset,
}: ControlPanelProps) {
  const [showAllIrises, setShowAllIrises] = useState(false);
  const [presetName, setPresetName] = useState('');

  const activeProfile = ANATOMY_PROFILES[config.anatomy];
  const activeEmotion = EMOTIONS[config.emotion];
  const activeColor = COLOR_MODES[config.colorMode];
  const params = config.anatomyParams[config.anatomy];
  const isHuman = config.anatomy !== 'entity';

  const filteredIrises = showAllIrises ? IRIS_LIST : IRIS_LIST.filter((ir) => ir.category === config.anatomy);
  const profilePresets = ANATOMY_PRESETS.filter((p) => p.anatomy === config.anatomy);

  const preview = (patch: Partial<EyeConfig>) => controller.setPreview(patch);
  const clearPreview = () => controller.setPreview(null);

  const nudgeGaze = (nx: number, ny: number) => {
    controller.setTarget(nx, ny, { duration: 2.8, pin: config.behavior === 'manual' });
  };

  const handleSave = () => {
    const trimmed = presetName.trim() || `${activeProfile.name} ${new Date().toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}`;
    onSavePreset(trimmed);
    setPresetName('');
  };

  return (
    <aside
      className="flex min-h-0 flex-1 flex-col border-t border-[#181c24] bg-[#0a0c10] lg:w-[408px] lg:flex-none lg:flex-row lg:border-l lg:border-t-0 xl:w-[432px]"
      onMouseLeave={clearPreview}
    >
      {/* Navigation rail (horizontal bar on mobile, slim vertical rail on desktop) */}
      <nav
        aria-label="Разделы управления"
        className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-[#161a22] bg-[#07090c] px-1.5 py-1.5 studio-scroll lg:w-[66px] lg:flex-col lg:overflow-x-visible lg:border-b-0 lg:border-r lg:px-1.5 lg:py-3"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSectionChange(item.id)}
              title={`${item.label} (${item.en})`}
              className={`relative flex shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-[9.5px] font-medium transition-colors lg:w-full lg:px-1 lg:py-2.5 ${
                active
                  ? 'bg-[#171510] text-[#f0d69f]'
                  : 'text-[#6c7482] hover:bg-[#101319] hover:text-[#cfd4dc]'
              }`}
            >
              {active && (
                <span className="absolute bottom-0 left-1/2 h-[2px] w-5 -translate-x-1/2 rounded-full bg-[#d4af6a] lg:bottom-auto lg:left-0 lg:top-1/2 lg:h-6 lg:w-[2.5px] lg:-translate-x-0 lg:-translate-y-1/2" />
              )}
              <Icon className="h-[17px] w-[17px]" strokeWidth={active ? 2 : 1.7} />
              <span className="leading-none tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main section pane + sticky footer */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto px-4 py-4 studio-scroll">
          {/* ===================================================== OVERVIEW */}
          {section === 'overview' && (
            <div className="rise space-y-5">
              <SectionTitle
                title="Обзор"
                subtitle="Текущее состояние и быстрый доступ к ключевым режимам."
              />

              {/* Compact active state card */}
              <div className="rounded-2xl border border-[#1c212b] bg-gradient-to-b from-[#11141c] to-[#0c0f15] p-3.5">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <button
                    type="button"
                    onClick={() => onSectionChange('anatomy')}
                    className="rounded-xl border border-[#1c212c] bg-[#0a0d12]/80 px-2 py-2 transition-colors hover:border-[#343c4d]"
                  >
                    <div className="text-[9.5px] uppercase tracking-[0.1em] text-[#6d7584]">Профиль</div>
                    <div className="mt-1 truncate text-[11.5px] font-semibold text-[#ece8e1]">{activeProfile.name}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSectionChange('emotions')}
                    className="rounded-xl border border-[#1c212c] bg-[#0a0d12]/80 px-2 py-2 transition-colors hover:border-[#343c4d]"
                  >
                    <div className="text-[9.5px] uppercase tracking-[0.1em] text-[#6d7584]">Эмоция</div>
                    <div className="mt-1 flex items-center justify-center gap-1.5 truncate text-[11.5px] font-semibold text-[#ece8e1]">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: activeEmotion.accent }} />
                      <span className="truncate">{activeEmotion.label}</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSectionChange('rendering')}
                    className="rounded-xl border border-[#1c212c] bg-[#0a0d12]/80 px-2 py-2 transition-colors hover:border-[#343c4d]"
                  >
                    <div className="text-[9.5px] uppercase tracking-[0.1em] text-[#6d7584]">Рендер</div>
                    <div className="mt-1 truncate text-[11.5px] font-semibold text-[#ece8e1]">
                      {config.renderMode === 'pixel' ? 'Pixel RGB' : 'ASCII'}
                    </div>
                  </button>
                </div>

                {/* Instant ASCII / Pixel RGB segmented switch */}
                <div className="mt-3 grid grid-cols-2 rounded-xl border border-[#1b2029] bg-[#080a0e] p-1">
                  <button
                    type="button"
                    onClick={() => controller.setRenderMode('ascii')}
                    className={`rounded-lg py-1.5 text-[11.5px] font-medium transition-all ${
                      config.renderMode === 'ascii'
                        ? 'bg-[#d4af6a] text-[#110d06] shadow-sm'
                        : 'text-[#8c94a3] hover:text-[#ece8e1]'
                    }`}
                  >
                    ASCII / Символы
                  </button>
                  <button
                    type="button"
                    onClick={() => controller.setRenderMode('pixel')}
                    className={`rounded-lg py-1.5 text-[11.5px] font-medium transition-all ${
                      config.renderMode === 'pixel'
                        ? 'bg-[#d4af6a] text-[#110d06] shadow-sm'
                        : 'text-[#8c94a3] hover:text-[#ece8e1]'
                    }`}
                  >
                    Pixel RGB · ▀▄
                  </button>
                </div>
              </div>

              {/* Quick 3-anatomy strip with real mini previews */}
              <div>
                <GroupLabel>Анатомическая модель</GroupLabel>
                <div className="grid grid-cols-3 gap-2">
                  {ANATOMY_PROFILE_LIST.map((prof) => {
                    const active = config.anatomy === prof.id;
                    return (
                      <button
                        key={prof.id}
                        type="button"
                        onClick={() => controller.setAnatomy(prof.id)}
                        className={`group overflow-hidden rounded-xl border text-left transition-all ${
                          active
                            ? 'border-[#d4af6a] bg-[#17140f] shadow-[0_0_0_1px_rgba(212,175,106,0.28)]'
                            : 'border-[#1b2029] bg-[#0e1117] hover:border-[#343c4c]'
                        }`}
                      >
                        <EyePreview
                          anatomy={prof.id}
                          iris={config.profileIris[prof.id]}
                          skin={prof.id === 'masculine' ? config.profileSkin.masculine : config.profileSkin.feminine}
                          organism={config.organism}
                          renderMode={config.renderMode}
                          glyphStyle={config.glyphStyle}
                          width={120}
                          height={66}
                          zoom={1.08}
                          className="h-[52px] w-full"
                        />
                        <div className="px-2 py-1.5">
                          <div className={`text-[10.5px] font-semibold tracking-wide ${active ? 'text-[#f3d9a2]' : 'text-[#dcd8d0]'}`}>
                            {prof.name}
                          </div>
                          <div className="truncate text-[9px] text-[#727a88]">{prof.ru.split(' · ')[0]}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick emotions */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <GroupLabel>Быстрые эмоции</GroupLabel>
                  <button
                    type="button"
                    onClick={() => onSectionChange('emotions')}
                    className="mb-2 text-[10.5px] text-[#c9a562] hover:text-[#f0d69f]"
                  >
                    все 11 →
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {EMOTION_LIST.map((em) => {
                    const active = config.emotion === em.id;
                    return (
                      <button
                        key={em.id}
                        type="button"
                        onClick={() => controller.setEmotion(em.id)}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-[#d4af6a] bg-[#1a160f] text-[#f3d9a2]'
                            : 'border-[#1b2029] bg-[#0e1117] text-[#9ea6b4] hover:border-[#353d4e] hover:text-[#ece8e1]'
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: em.accent }} />
                        {em.label}
                      </button>
                    );
                  })}
                </div>
                {config.emotion !== 'neutral' && (
                  <div className="mt-3 rounded-xl border border-[#191d26] bg-[#0d1016] px-3 py-2.5">
                    <StudioSlider
                      label="Интенсивность эмоции"
                      value={config.intensity}
                      min={0}
                      max={1}
                      step={0.01}
                      display={`${Math.round(config.intensity * 100)}%`}
                      onChange={(v) => controller.setIntensity(v)}
                    />
                  </div>
                )}
              </div>

              {/* Quick triggers */}
              <div>
                <GroupLabel>Быстрые действия</GroupLabel>
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => controller.blink()}
                    className="flex flex-col items-center gap-1 rounded-xl border border-[#1b2029] bg-[#0e1117] py-2 text-[10.5px] text-[#c3c8d2] transition-colors hover:border-[#d4af6a]/60 hover:text-[#f3efe8]"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#d4af6a]" />
                    Моргнуть
                  </button>
                  <button
                    type="button"
                    onClick={() => controller.blink({ double: true })}
                    className="flex flex-col items-center gap-1 rounded-xl border border-[#1b2029] bg-[#0e1117] py-2 text-[10.5px] text-[#c3c8d2] transition-colors hover:border-[#d4af6a]/60 hover:text-[#f3efe8]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#d4af6a]" />
                    Двойное
                  </button>
                  <button
                    type="button"
                    onClick={() => controller.startle(1)}
                    className="flex flex-col items-center gap-1 rounded-xl border border-[#1b2029] bg-[#0e1117] py-2 text-[10.5px] text-[#c3c8d2] transition-colors hover:border-[#d4af6a]/60 hover:text-[#f3efe8]"
                  >
                    <Zap className="h-3.5 w-3.5 text-[#d4af6a]" />
                    Вспугнуть
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      controller.setEmotion(config.emotion === 'dream' ? 'neutral' : 'dream')
                    }
                    className="flex flex-col items-center gap-1 rounded-xl border border-[#1b2029] bg-[#0e1117] py-2 text-[10.5px] text-[#c3c8d2] transition-colors hover:border-[#d4af6a]/60 hover:text-[#f3efe8]"
                  >
                    {config.emotion === 'dream' ? (
                      <>
                        <Sun className="h-3.5 w-3.5 text-[#d4af6a]" />
                        Разбудить
                      </>
                    ) : (
                      <>
                        <Moon className="h-3.5 w-3.5 text-[#d4af6a]" />
                        Сон REM
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Signature curated looks */}
              <div>
                <GroupLabel>Фирменные образы</GroupLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {SHOWCASE_LOOKS.map((look) => (
                    <button
                      key={look.label}
                      type="button"
                      onMouseEnter={() => preview(look.patch)}
                      onMouseLeave={clearPreview}
                      onClick={() => {
                        clearPreview();
                        controller.setConfig(look.patch);
                      }}
                      className="rounded-xl border border-[#1b2029] bg-[#0e1117] px-3 py-2 text-left transition-colors hover:border-[#d4af6a]/65 hover:bg-[#131720]"
                    >
                      <div className="text-[11.5px] font-medium text-[#e6e1d9]">{look.label}</div>
                      <div className="font-mono-plain text-[9.5px] text-[#727a88]">{look.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Quiet live telemetry line */}
              <div className="flex items-center justify-between rounded-xl border border-[#151922] bg-[#080a0e] px-3 py-2 font-mono-plain text-[10px] text-[#6d7584]">
                <span>зрачок {telemetry.pupilMm.toFixed(1)} мм</span>
                <span>{telemetry.cols}×{telemetry.rows}</span>
                <span>{telemetry.fps} fps</span>
              </div>
            </div>
          )}

          {/* ===================================================== ANATOMY */}
          {section === 'anatomy' && (
            <div className="rise space-y-5">
              <SectionTitle
                title="Анатомия"
                subtitle="Три самостоятельные геометрические модели с независимыми пропорциями, веками и радужкой."
              />

              <div className="space-y-3">
                {ANATOMY_PROFILE_LIST.map((prof) => {
                  const active = config.anatomy === prof.id;
                  return (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => controller.setAnatomy(prof.id)}
                      className={`group w-full overflow-hidden rounded-2xl border text-left transition-all ${
                        active
                          ? 'border-[#d4af6a] bg-[#15120d] shadow-[0_0_0_1px_rgba(212,175,106,0.25)]'
                          : 'border-[#1b2029] bg-[#0e1117] hover:border-[#343c4d]'
                      }`}
                    >
                      <div className="relative">
                        <EyePreview
                          anatomy={prof.id}
                          iris={config.profileIris[prof.id]}
                          skin={prof.id === 'masculine' ? config.profileSkin.masculine : config.profileSkin.feminine}
                          organism={config.organism}
                          renderMode="pixel"
                          width={320}
                          height={138}
                          zoom={1.12}
                          className="h-[108px] w-full"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#0e1117] to-transparent" />
                        {active && (
                          <span className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-full bg-[#d4af6a] px-2 py-0.5 text-[9.5px] font-semibold text-[#110d06]">
                            <Check className="h-3 w-3" /> Активен
                          </span>
                        )}
                      </div>
                      <div className="px-3.5 pb-3.5 pt-1.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className={`text-[13px] font-semibold tracking-wide ${active ? 'text-[#f3d9a2]' : 'text-[#ece8e1]'}`}>
                            {prof.name}
                          </span>
                          <span className="font-mono-plain text-[10px] text-[#7a8290]">{prof.subtitle}</span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#8d95a3]">{prof.desc}</p>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {prof.traits.map((tr) => (
                            <span
                              key={tr}
                              className="rounded-md border border-[#1f2530] bg-[#0a0c11] px-2 py-0.5 text-[9.5px] text-[#9aa2b0]"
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

              {/* Curated presets for selected profile */}
              <div>
                <GroupLabel>Пресеты профиля {activeProfile.name}</GroupLabel>
                <div className="grid grid-cols-2 gap-2">
                  {profilePresets.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onMouseEnter={() =>
                        preview({
                          iris: pr.iris,
                          ...(pr.skin ? { skin: pr.skin } : {}),
                          ...(pr.organism ? { organism: pr.organism } : {}),
                        })
                      }
                      onMouseLeave={clearPreview}
                      onClick={() => {
                        clearPreview();
                        controller.applyAnatomyPreset(pr.id);
                      }}
                      className={`rounded-xl border p-2.5 text-left transition-colors ${
                        config.iris === pr.iris
                          ? 'border-[#d4af6a]/75 bg-[#17140f]'
                          : 'border-[#1b2029] bg-[#0e1117] hover:border-[#343c4d]'
                      }`}
                    >
                      <div
                        className="mb-2 h-2 w-full rounded-full"
                        style={{ background: `linear-gradient(90deg, ${pr.swatch.join(', ')})` }}
                      />
                      <div className="text-[11.5px] font-medium text-[#e8e4dc]">{pr.label}</div>
                      <div className="font-mono-plain text-[9.5px] text-[#707886]">{pr.en}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===================================================== RENDERING */}
          {section === 'rendering' && (
            <div className="rise space-y-5">
              <SectionTitle
                title="Рендеринг"
                subtitle="Переключайтесь между символьными наборами ASCII и полноцветным пиксельным движком на полублоках ▀/▄."
              />

              {/* Engine segmented switcher */}
              <div className="grid grid-cols-2 rounded-xl border border-[#1c212b] bg-[#07090c] p-1">
                <button
                  type="button"
                  onClick={() => controller.setRenderMode('ascii')}
                  className={`rounded-lg py-2 text-[12px] font-medium transition-all ${
                    config.renderMode === 'ascii'
                      ? 'bg-[#d4af6a] text-[#110d06]'
                      : 'text-[#8a92a1] hover:text-[#ece8e1]'
                  }`}
                >
                  ASCII / Символы
                </button>
                <button
                  type="button"
                  onClick={() => controller.setRenderMode('pixel')}
                  className={`rounded-lg py-2 text-[12px] font-medium transition-all ${
                    config.renderMode === 'pixel'
                      ? 'bg-[#d4af6a] text-[#110d06]'
                      : 'text-[#8a92a1] hover:text-[#ece8e1]'
                  }`}
                >
                  Pixel RGB
                </button>
              </div>

              {/* Pixel RGB standalone engine card */}
              <div>
                <GroupLabel>Полноцветный пиксельный движок</GroupLabel>
                <button
                  type="button"
                  onMouseEnter={() => preview({ renderMode: 'pixel' })}
                  onMouseLeave={clearPreview}
                  onClick={() => {
                    clearPreview();
                    controller.setRenderMode('pixel');
                  }}
                  className={`flex w-full items-center gap-3 overflow-hidden rounded-2xl border p-2.5 text-left transition-all ${
                    config.renderMode === 'pixel'
                      ? 'border-[#d4af6a] bg-[#16130e]'
                      : 'border-[#1b2029] bg-[#0e1117] hover:border-[#343c4d]'
                  }`}
                >
                  <EyePreview
                    anatomy={config.anatomy}
                    iris={config.iris}
                    skin={config.skin}
                    organism={config.organism}
                    colorMode={config.colorMode}
                    renderMode="pixel"
                    width={136}
                    height={82}
                    className="h-[64px] w-[106px] shrink-0 rounded-xl border border-[#1d222c]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12.5px] font-semibold text-[#f0ece4]">Pixel RGB</span>
                      <span className="rounded bg-[#1b202a] px-1.5 py-0.5 font-mono-plain text-[9px] text-[#d4af6a]">
                        24-bit ▀▄
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10.5px] leading-snug text-[#828a98]">
                      ANSI True Color (FG + BG), двойная вертикальная плотность, плавные градиенты и сглаживание.
                    </p>
                  </div>
                </button>
                {config.renderMode === 'pixel' && (
                  <div className="mt-2.5 space-y-2">
                    <StudioToggle
                      label="Аналитическое сглаживание"
                      desc="Мягкие края зрачка, радужки, век и ресниц"
                      checked={config.pixelSmoothing}
                      onChange={(v) => controller.setConfig({ pixelSmoothing: v }, true)}
                    />
                    <StudioToggle
                      label="Сетка полублоков"
                      desc="Тонкая терминальная решётка поверх RGB-пикселей"
                      checked={config.pixelGrid}
                      onChange={(v) => controller.setConfig({ pixelGrid: v }, true)}
                    />
                  </div>
                )}
              </div>

              {/* ASCII & Symbolic styles grid with live previews */}
              <div>
                <GroupLabel>Стили символьного рендеринга</GroupLabel>
                <div className="grid grid-cols-2 gap-2">
                  {GLYPH_STYLE_LIST.map((st) => {
                    const active = config.renderMode === 'ascii' && config.glyphStyle === st.id && !(st.id === 'ascii' && config.cellFill === 'solid');
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onMouseEnter={() => preview({ renderMode: 'ascii', glyphStyle: st.id })}
                        onMouseLeave={clearPreview}
                        onClick={() => {
                          clearPreview();
                          controller.setConfig({
                            renderMode: 'ascii',
                            glyphStyle: st.id,
                            ...(st.id === 'ascii' && config.cellFill === 'solid' ? { cellFill: 'veil' } : {}),
                          });
                        }}
                        className={`flex flex-col overflow-hidden rounded-xl border text-left transition-all ${
                          active
                            ? 'border-[#d4af6a] bg-[#16130e]'
                            : 'border-[#1b2029] bg-[#0e1117] hover:border-[#343c4d]'
                        }`}
                      >
                        <EyePreview
                          anatomy={config.anatomy}
                          iris={config.iris}
                          skin={config.skin}
                          organism={config.organism}
                          colorMode={config.colorMode}
                          renderMode="ascii"
                          glyphStyle={st.id as GlyphStyleId}
                          customGlyphs={config.customGlyphs}
                          cellFill={st.id === 'etching' ? 'void' : 'veil'}
                          width={168}
                          height={94}
                          className="h-[68px] w-full"
                        />
                        <div className="p-2.5">
                          <div className="flex items-center justify-between gap-1">
                            <span className={`truncate text-[11.5px] font-medium ${active ? 'text-[#f3d9a2]' : 'text-[#e6e2da]'}`}>
                              {st.label}
                            </span>
                            {st.pureAscii && (
                              <span className="shrink-0 rounded bg-[#181c24] px-1 py-0.5 font-mono-plain text-[8px] text-[#7b8391]">
                                7-bit
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate font-mono-plain text-[9.5px] text-[#6d7584]">{st.sample}</div>
                        </div>
                      </button>
                    );
                  })}

                  {/* Full Color ASCII card (solid FG + BG truecolor ANSI) */}
                  <button
                    type="button"
                    onMouseEnter={() => preview({ renderMode: 'ascii', glyphStyle: 'ascii', cellFill: 'solid', colorMode: 'truecolor' })}
                    onMouseLeave={clearPreview}
                    onClick={() => {
                      clearPreview();
                      controller.setConfig({ renderMode: 'ascii', glyphStyle: 'ascii', cellFill: 'solid', colorMode: 'truecolor' });
                    }}
                    className={`flex flex-col overflow-hidden rounded-xl border text-left transition-all ${
                      config.renderMode === 'ascii' && config.cellFill === 'solid'
                        ? 'border-[#d4af6a] bg-[#16130e]'
                        : 'border-[#1b2029] bg-[#0e1117] hover:border-[#343c4d]'
                    }`}
                  >
                    <EyePreview
                      anatomy={config.anatomy}
                      iris={config.iris}
                      skin={config.skin}
                      organism={config.organism}
                      colorMode="truecolor"
                      renderMode="ascii"
                      glyphStyle="ascii"
                      cellFill="solid"
                      width={168}
                      height={94}
                      className="h-[68px] w-full"
                    />
                    <div className="p-2.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className={`truncate text-[11.5px] font-medium ${config.renderMode === 'ascii' && config.cellFill === 'solid' ? 'text-[#f3d9a2]' : 'text-[#e6e2da]'}`}>
                          Full Color ASCII
                        </span>
                        <span className="shrink-0 rounded bg-[#181c24] px-1 py-0.5 font-mono-plain text-[8px] text-[#d4af6a]">
                          ANSI
                        </span>
                      </div>
                      <div className="mt-0.5 truncate font-mono-plain text-[9.5px] text-[#6d7584]">FG + BG 24-bit</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Custom glyph set editor */}
              {config.glyphStyle === 'custom' && (
                <div className="space-y-2.5 rounded-2xl border border-[#2a2419] bg-[#12100c] p-3.5">
                  <GroupLabel>Пользовательский набор символов</GroupLabel>
                  <input
                    type="text"
                    value={config.customGlyphs}
                    onChange={(e) => controller.setCustomGlyphs(e.target.value)}
                    placeholder="@ # $ % & * + = - / \ | ~ ^ < >"
                    className="w-full rounded-xl border border-[#262b36] bg-[#080a0e] px-3 py-2 font-mono-plain text-[12px] text-[#f2eee7] outline-none focus:border-[#d4af6a]"
                  />
                  <div className="flex flex-wrap gap-1">
                    {CUSTOM_GLYPH_PRESETS.map((pr) => (
                      <button
                        key={pr.label}
                        type="button"
                        onClick={() => controller.setCustomGlyphs(pr.value)}
                        className="rounded-lg border border-[#222733] bg-[#0c0f15] px-2 py-1 text-[10px] text-[#a5adbb] hover:border-[#d4af6a]/60 hover:text-[#f0ece4]"
                      >
                        {pr.label}
                      </button>
                    ))}
                  </div>
                  <StudioToggle
                    label="Авто-сортировка по плотности"
                    desc="Упорядочить введённые символы от светлого к плотному"
                    checked={config.customSortByDensity}
                    onChange={(v) => controller.setConfig({ customSortByDensity: v }, true)}
                  />
                </div>
              )}

              {/* Cell background fill (ASCII mode) */}
              {config.renderMode === 'ascii' && (
                <div>
                  <GroupLabel>Заполнение фона клетки</GroupLabel>
                  <div className="grid grid-cols-3 gap-1.5">
                    {CELL_FILLS.map((f) => {
                      const active = config.cellFill === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onMouseEnter={() => preview({ cellFill: f.id })}
                          onMouseLeave={clearPreview}
                          onClick={() => {
                            clearPreview();
                            controller.setCellFill(f.id);
                          }}
                          className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                            active
                              ? 'border-[#d4af6a] bg-[#16130e] text-[#f3d9a2]'
                              : 'border-[#1b2029] bg-[#0e1117] text-[#b4bcc9] hover:border-[#343c4d]'
                          }`}
                        >
                          <div className="text-[11px] font-medium">{f.label}</div>
                          <div className="mt-0.5 text-[9.5px] leading-tight text-[#6e7684]">{f.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <StudioSlider
                label="Плотность сетки (размер элемента)"
                value={config.density}
                min={0.65}
                max={1.55}
                step={0.02}
                display={`${Math.round(config.density * 100)}%`}
                onChange={(v) => controller.setConfig({ density: v }, true)}
              />
            </div>
          )}

          {/* ===================================================== EMOTIONS */}
          {section === 'emotions' && (
            <div className="rise space-y-4">
              <SectionTitle
                title="Эмоции"
                subtitle="11 выразительных состояний с живой реакцией век, зрачка, взгляда и слёз."
              />

              <div className="space-y-3 rounded-2xl border border-[#1b2029] bg-[#0e1117] p-3.5">
                <StudioSlider
                  label="Общая интенсивность"
                  value={config.intensity}
                  min={0}
                  max={1}
                  step={0.01}
                  display={`${Math.round(config.intensity * 100)}%`}
                  onChange={(v) => controller.setIntensity(v)}
                />
                <StudioToggle
                  label="Авто-возврат к покою"
                  desc="Через ~18 сек эмоция плавно затухает к нейтральной"
                  checked={config.autoReturn}
                  onChange={(v) => controller.setConfig({ autoReturn: v }, true)}
                />
              </div>

              <div className="space-y-2">
                {EMOTION_LIST.map((em) => {
                  const active = config.emotion === em.id;
                  return (
                    <div
                      key={em.id}
                      className={`overflow-hidden rounded-2xl border transition-all ${
                        active
                          ? 'border-[#d4af6a] bg-[#16130e]'
                          : 'border-[#1a1f28] bg-[#0e1117] hover:border-[#31394a]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => controller.setEmotion(em.id)}
                        className="flex w-full items-center gap-3 p-2 text-left"
                      >
                        <EyePreview
                          anatomy={config.anatomy}
                          emotion={em.id}
                          iris={config.iris}
                          skin={config.skin}
                          organism={config.organism}
                          renderMode="pixel"
                          width={116}
                          height={68}
                          zoom={1.08}
                          className="h-[52px] w-[86px] shrink-0 rounded-xl border border-[#1d222c]"
                        />
                        <div className="min-w-0 flex-1 pr-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: em.accent }} />
                              <span className={`text-[12px] font-semibold ${active ? 'text-[#f3d9a2]' : 'text-[#ece8e1]'}`}>
                                {em.label}
                              </span>
                            </div>
                            <span className="font-mono-plain text-[9.5px] text-[#6d7584]">{em.en}</span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-[#828a98]">{em.cue}</p>
                        </div>
                      </button>
                      {active && em.id !== 'neutral' && (
                        <div className="border-t border-[#292216] bg-[#100e0a] px-3 py-2">
                          <StudioSlider
                            label="Сила состояния"
                            value={config.intensity}
                            min={0.05}
                            max={1}
                            step={0.01}
                            display={`${Math.round(config.intensity * 100)}%`}
                            onChange={(v) => controller.setIntensity(v)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===================================================== APPEARANCE */}
          {section === 'appearance' && (
            <div className="rise space-y-5">
              <SectionTitle
                title="Внешний вид"
                subtitle="Палитры радужки, ткани, цветовые режимы, фон и тонкая настройка изображения."
              />

              {/* Iris pigment picker */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <GroupLabel>Пигмент радужки</GroupLabel>
                  <button
                    type="button"
                    onClick={() => setShowAllIrises((v) => !v)}
                    className="mb-2 text-[10px] text-[#c9a562] hover:text-[#f0d69f]"
                  >
                    {showAllIrises ? 'только профиль' : `все (${IRIS_LIST.length})`}
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {filteredIrises.map((ir) => {
                    const active = config.iris === ir.id;
                    return (
                      <button
                        key={ir.id}
                        type="button"
                        onMouseEnter={() => preview({ iris: ir.id })}
                        onMouseLeave={clearPreview}
                        onClick={() => {
                          clearPreview();
                          controller.setIris(ir.id);
                        }}
                        title={ir.label}
                        className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 transition-colors ${
                          active
                            ? 'border-[#d4af6a] bg-[#17140f]'
                            : 'border-[#1b2029] bg-[#0e1117] hover:border-[#343c4d]'
                        }`}
                      >
                        <span
                          className="h-6 w-6 rounded-full border border-white/15 shadow-inner"
                          style={{
                            background: `radial-gradient(circle, #060709 0 26%, rgb(${ir.centre.join(',')}) 32%, ${ir.swatch} 58%, rgb(${ir.limbus.join(',')}) 100%)`,
                          }}
                        />
                        <span className="w-full truncate text-center text-[9.5px] text-[#b8c0cd]">
                          {ir.label.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Skin (Human) or Mantle (Entity) picker */}
              {isHuman ? (
                <div>
                  <GroupLabel>Тон кожи и век</GroupLabel>
                  <div className="grid grid-cols-4 gap-1.5">
                    {SKIN_LIST.map((sk) => {
                      const active = config.skin === sk.id;
                      return (
                        <button
                          key={sk.id}
                          type="button"
                          onMouseEnter={() => preview({ skin: sk.id })}
                          onMouseLeave={clearPreview}
                          onClick={() => {
                            clearPreview();
                            controller.setSkin(sk.id);
                          }}
                          className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 transition-colors ${
                            active
                              ? 'border-[#d4af6a] bg-[#17140f]'
                              : 'border-[#1b2029] bg-[#0e1117] hover:border-[#343c4d]'
                          }`}
                        >
                          <span
                            className="h-5 w-8 rounded-lg border border-white/10"
                            style={{ background: `linear-gradient(135deg, ${sk.swatch}, rgb(${sk.shadow.join(',')}))` }}
                          />
                          <span className="w-full truncate text-center text-[9.5px] text-[#b8c0cd]">
                            {sk.label.split(' ')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div>
                  <GroupLabel>Оболочка организма</GroupLabel>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ORGANISM_LIST.map((org) => {
                      const active = config.organism === org.id;
                      return (
                        <button
                          key={org.id}
                          type="button"
                          onMouseEnter={() => preview({ organism: org.id })}
                          onMouseLeave={clearPreview}
                          onClick={() => {
                            clearPreview();
                            controller.setOrganism(org.id);
                          }}
                          className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                            active
                              ? 'border-[#d4af6a] bg-[#17140f] text-[#f3d9a2]'
                              : 'border-[#1b2029] bg-[#0e1117] text-[#b8c0cd] hover:border-[#343c4d]'
                          }`}
                        >
                          <span className="h-4 w-4 shrink-0 rounded-md border border-white/15" style={{ backgroundColor: org.swatch }} />
                          <span className="truncate text-[10.5px]">{org.label.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Background */}
              <div>
                <GroupLabel>Фон</GroupLabel>
                <div className="flex flex-wrap gap-1.5">
                  {BG_MODES.map((bg) => {
                    const active = config.bgMode === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onMouseEnter={() => preview({ bgMode: bg.id })}
                        onMouseLeave={clearPreview}
                        onClick={() => {
                          clearPreview();
                          controller.setBgMode(bg.id);
                        }}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10.5px] transition-colors ${
                          active
                            ? 'border-[#d4af6a] bg-[#17140f] text-[#f3d9a2]'
                            : 'border-[#1b2029] bg-[#0e1117] text-[#9ea6b4] hover:border-[#343c4d]'
                        }`}
                      >
                        <span className="h-3 w-3 rounded-full border border-white/20" style={{ background: bg.swatch }} />
                        {bg.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 10 Color Palettes (preserved) */}
              <div>
                <GroupLabel>Цветовая палитра ({activeColor.en})</GroupLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {COLOR_MODE_LIST.map((cm) => {
                    const active = config.colorMode === cm.id;
                    return (
                      <button
                        key={cm.id}
                        type="button"
                        onMouseEnter={() => preview({ colorMode: cm.id })}
                        onMouseLeave={clearPreview}
                        onClick={() => {
                          clearPreview();
                          controller.setColorMode(cm.id);
                        }}
                        className={`rounded-xl border p-2 text-left transition-colors ${
                          active
                            ? 'border-[#d4af6a] bg-[#16130e]'
                            : 'border-[#1b2029] bg-[#0e1117] hover:border-[#343c4d]'
                        }`}
                      >
                        <div
                          className="mb-1.5 h-2 w-full rounded-full"
                          style={{ background: `linear-gradient(90deg, ${cm.stops.join(', ')})` }}
                        />
                        <div className={`truncate text-[11px] font-medium ${active ? 'text-[#f3d9a2]' : 'text-[#e0dcd4]'}`}>
                          {cm.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Image tone sliders */}
              <div className="space-y-3 rounded-2xl border border-[#1b2029] bg-[#0e1117] p-3.5">
                <StudioSlider
                  label="Насыщенность"
                  value={config.saturation}
                  min={0}
                  max={1.8}
                  step={0.02}
                  display={`${Math.round(config.saturation * 100)}%`}
                  onChange={(v) => controller.setAppearance({ saturation: v })}
                />
                <StudioSlider
                  label="Контрастность"
                  value={config.contrast}
                  min={0.6}
                  max={1.6}
                  step={0.02}
                  display={`${Math.round(config.contrast * 100)}%`}
                  onChange={(v) => controller.setAppearance({ contrast: v })}
                />
                <StudioSlider
                  label="Яркость"
                  value={config.brightness}
                  min={0.5}
                  max={1.55}
                  step={0.02}
                  display={`${Math.round(config.brightness * 100)}%`}
                  onChange={(v) => controller.setAppearance({ brightness: v })}
                />
                <StudioSlider
                  label="Плотность символов / пикселей"
                  value={config.density}
                  min={0.65}
                  max={1.55}
                  step={0.02}
                  display={`${Math.round(config.density * 100)}%`}
                  onChange={(v) => controller.setAppearance({ density: v })}
                />
                <StudioSlider
                  label="Отражения и блики"
                  value={config.reflections}
                  min={0}
                  max={1.8}
                  step={0.02}
                  display={`${Math.round(config.reflections * 100)}%`}
                  onChange={(v) => controller.setAppearance({ reflections: v })}
                />
                <StudioSlider
                  label="Детализация"
                  value={config.detail}
                  min={0.3}
                  max={1.55}
                  step={0.02}
                  display={`${Math.round(config.detail * 100)}%`}
                  onChange={(v) => controller.setAppearance({ detail: v })}
                />
                <StudioSlider
                  label="Освещённость (рефлекс зрачка)"
                  value={config.light}
                  min={0}
                  max={1}
                  step={0.01}
                  display={`${Math.round(config.light * 100)}%`}
                  onChange={(v) => controller.setAppearance({ light: v })}
                />
              </div>
            </div>
          )}

          {/* ===================================================== ANIMATION */}
          {section === 'animation' && (
            <div className="rise space-y-5">
              <SectionTitle
                title="Анимация и поведение"
                subtitle="Ритм морганий, микродвижения, плавность переходов и управление взглядом."
              />

              <StudioToggle
                label="Автономное поведение"
                desc="Самостоятельные фиксации взгляда и спонтанные моргания"
                checked={config.autonomous}
                onChange={(v) => controller.setAnimation({ autonomous: v })}
              />

              <div>
                <GroupLabel>Режим взгляда</GroupLabel>
                <div className="grid grid-cols-2 gap-1.5">
                  {BEHAVIOR_MODES.map((bm) => {
                    const active = config.behavior === bm.id;
                    return (
                      <button
                        key={bm.id}
                        type="button"
                        onClick={() => controller.setBehavior(bm.id)}
                        className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-[#d4af6a] bg-[#16130e]'
                            : 'border-[#1b2029] bg-[#0e1117] hover:border-[#343c4d]'
                        }`}
                      >
                        <div className={`text-[11.5px] font-medium ${active ? 'text-[#f3d9a2]' : 'text-[#e5e1d9]'}`}>
                          {bm.label}
                        </div>
                        <div className="mt-0.5 text-[9.5px] leading-snug text-[#737b89]">{bm.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-[#1b2029] bg-[#0e1117] p-3.5">
                <StudioSlider
                  label="Скорость анимации"
                  value={config.speed}
                  min={0.2}
                  max={2.5}
                  step={0.05}
                  display={`${config.speed.toFixed(2)}×`}
                  onChange={(v) => controller.setAnimation({ speed: v })}
                />
                <StudioSlider
                  label="Частота моргания"
                  value={config.blinkRate}
                  min={0.1}
                  max={3.0}
                  step={0.05}
                  display={`${config.blinkRate.toFixed(2)}×`}
                  onChange={(v) => controller.setAnimation({ blinkRate: v })}
                />
                <StudioSlider
                  label="Интенсивность микродвижений"
                  value={config.organicity}
                  min={0}
                  max={1}
                  step={0.01}
                  display={`${Math.round(config.organicity * 100)}%`}
                  onChange={(v) => controller.setAnimation({ organicity: v })}
                />
                <StudioSlider
                  label="Плавность переходов"
                  value={config.smoothness}
                  min={0.4}
                  max={2.2}
                  step={0.05}
                  display={`${config.smoothness.toFixed(2)}×`}
                  onChange={(v) => controller.setAnimation({ smoothness: v })}
                />
                <StudioSlider
                  label="Масштаб зрачка"
                  value={config.pupilScale}
                  min={0.45}
                  max={1.85}
                  step={0.02}
                  display={`${config.pupilScale.toFixed(2)}×`}
                  onChange={(v) => controller.setConfig({ pupilScale: v }, true)}
                />
                <StudioSlider
                  label="Приближение (зум)"
                  value={config.zoom}
                  min={0.65}
                  max={1.9}
                  step={0.02}
                  display={`${config.zoom.toFixed(2)}×`}
                  onChange={(v) => controller.setConfig({ zoom: v }, true)}
                />
              </div>

              {/* Compact directional gaze pad */}
              <div className="flex items-center justify-between rounded-2xl border border-[#1b2029] bg-[#0e1117] px-4 py-3">
                <div>
                  <div className="text-[12px] font-medium text-[#e6e2da]">Направление взгляда</div>
                  <div className="mt-0.5 font-mono-plain text-[10px] text-[#737b89]">
                    yaw {telemetry.yaw.toFixed(2)} · pitch {telemetry.pitch.toFixed(2)}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <span />
                  <button type="button" onClick={() => nudgeGaze(0, -0.82)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#232834] bg-[#090b10] text-[#9ea6b4] hover:border-[#d4af6a] hover:text-[#f3d9a2]" title="Вверх"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <span />
                  <button type="button" onClick={() => nudgeGaze(-0.88, 0)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#232834] bg-[#090b10] text-[#9ea6b4] hover:border-[#d4af6a] hover:text-[#f3d9a2]" title="Влево"><ArrowLeft className="h-3.5 w-3.5" /></button>
                  <button type="button" onClick={() => nudgeGaze(0, 0)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#232834] bg-[#090b10] text-[#9ea6b4] hover:border-[#d4af6a] hover:text-[#f3d9a2]" title="В центр"><CircleDot className="h-3.5 w-3.5" /></button>
                  <button type="button" onClick={() => nudgeGaze(0.88, 0)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#232834] bg-[#090b10] text-[#9ea6b4] hover:border-[#d4af6a] hover:text-[#f3d9a2]" title="Вправо"><ArrowRight className="h-3.5 w-3.5" /></button>
                  <span />
                  <button type="button" onClick={() => nudgeGaze(0, 0.82)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#232834] bg-[#090b10] text-[#9ea6b4] hover:border-[#d4af6a] hover:text-[#f3d9a2]" title="Вниз"><ArrowDown className="h-3.5 w-3.5" /></button>
                  <span />
                </div>
              </div>

              {config.anatomy === 'entity' && (
                <div className="space-y-2">
                  <StudioToggle
                    label="Био-нити и реснички"
                    desc="Плавающие чувствительные филаменты по краю мантии Entity"
                    checked={config.showFilaments}
                    onChange={(v) => controller.setConfig({ showFilaments: v }, true)}
                  />
                  <StudioToggle
                    label="Споры в пустоте"
                    desc="Лёгкие дрейфующие частицы вокруг организма"
                    checked={config.showSpores}
                    onChange={(v) => controller.setConfig({ showSpores: v }, true)}
                  />
                </div>
              )}
            </div>
          )}

          {/* ===================================================== CUSTOMIZATION */}
          {section === 'customization' && (
            <div className="rise space-y-4">
              <SectionTitle
                title="Тонкая настройка"
                subtitle={`Независимые параметры геометрии для профиля ${activeProfile.name} и ваши пресеты.`}
              />

              <Accordion title="Форма глаза и веки" badge={activeProfile.name} defaultOpen>
                <StudioSlider
                  label="Ширина разреза"
                  value={params.eyeWidth}
                  min={0.75}
                  max={1.25}
                  step={0.01}
                  display={`${Math.round(params.eyeWidth * 100)}%`}
                  onChange={(v) => controller.setAnatomyParams({ eyeWidth: v })}
                />
                <StudioSlider
                  label="Высота раскрытия"
                  value={params.eyeHeight}
                  min={0.7}
                  max={1.32}
                  step={0.01}
                  display={`${Math.round(params.eyeHeight * 100)}%`}
                  onChange={(v) => controller.setAnatomyParams({ eyeHeight: v })}
                />
                <StudioSlider
                  label="Наклон внешнего уголка"
                  value={params.canthalTilt}
                  min={-0.3}
                  max={0.32}
                  step={0.01}
                  display={`${params.canthalTilt >= 0 ? '+' : ''}${Math.round(params.canthalTilt * 100)}`}
                  onChange={(v) => controller.setAnatomyParams({ canthalTilt: v })}
                />
                {isHuman && (
                  <>
                    <StudioSlider
                      label="Нависание верхнего века"
                      value={params.hoodDepth}
                      min={0}
                      max={1}
                      step={0.01}
                      display={`${Math.round(params.hoodDepth * 100)}%`}
                      onChange={(v) => controller.setAnatomyParams({ hoodDepth: v })}
                    />
                    <StudioSlider
                      label="Высота складки века"
                      value={params.creaseHeight}
                      min={0.5}
                      max={1.5}
                      step={0.01}
                      display={`${Math.round(params.creaseHeight * 100)}%`}
                      onChange={(v) => controller.setAnatomyParams({ creaseHeight: v })}
                    />
                    <StudioSlider
                      label="Выразительность надбровья"
                      value={params.browStrength}
                      min={0}
                      max={1}
                      step={0.01}
                      display={`${Math.round(params.browStrength * 100)}%`}
                      onChange={(v) => controller.setAnatomyParams({ browStrength: v })}
                    />
                  </>
                )}
              </Accordion>

              <Accordion title="Радужка и зрачок">
                <StudioSlider
                  label="Размер радужки"
                  value={params.irisSize}
                  min={0.78}
                  max={1.22}
                  step={0.01}
                  display={`${Math.round(params.irisSize * 100)}%`}
                  onChange={(v) => controller.setAnatomyParams({ irisSize: v })}
                />
                <StudioSlider
                  label="Свечение и каустика"
                  value={params.irisGlow}
                  min={0}
                  max={1.65}
                  step={0.02}
                  display={`${Math.round(params.irisGlow * 100)}%`}
                  onChange={(v) => controller.setAnatomyParams({ irisGlow: v })}
                />
                <StudioSlider
                  label="Чёткость лимба"
                  value={params.limbusStrength}
                  min={0.3}
                  max={1.45}
                  step={0.02}
                  display={`${Math.round(params.limbusStrength * 100)}%`}
                  onChange={(v) => controller.setAnatomyParams({ limbusStrength: v })}
                />
                <StudioSlider
                  label="Капилляры склеры"
                  value={params.capillaries}
                  min={0}
                  max={1.5}
                  step={0.02}
                  display={`${Math.round(params.capillaries * 100)}%`}
                  onChange={(v) => controller.setAnatomyParams({ capillaries: v })}
                />
                <div>
                  <div className="mb-1.5 text-[11px] text-[#9ea6b4]">Форма зрачка</div>
                  <div className="grid grid-cols-3 gap-1">
                    {PUPIL_MODES.map((pm) => {
                      const active = params.pupilMode === pm.id;
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => controller.setAnatomyParams({ pupilMode: pm.id })}
                          className={`rounded-lg border px-2 py-1.5 text-[10.5px] transition-colors ${
                            active
                              ? 'border-[#d4af6a] bg-[#1a160f] text-[#f3d9a2]'
                              : 'border-[#1f242f] bg-[#090b10] text-[#9aa2b0] hover:border-[#343c4d]'
                          }`}
                        >
                          {pm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Accordion>

              {isHuman && (
                <Accordion title="Ресницы и линия века">
                  <StudioSlider
                    label="Длина ресниц"
                    value={params.lashLength}
                    min={0.25}
                    max={1.65}
                    step={0.02}
                    display={`${Math.round(params.lashLength * 100)}%`}
                    onChange={(v) => controller.setAnatomyParams({ lashLength: v })}
                  />
                  <StudioSlider
                    label="Густота ресниц"
                    value={params.lashDensity}
                    min={0}
                    max={1.5}
                    step={0.02}
                    display={`${Math.round(params.lashDensity * 100)}%`}
                    onChange={(v) => controller.setAnatomyParams({ lashDensity: v })}
                  />
                  <StudioSlider
                    label="Изгиб ресниц"
                    value={params.lashCurl}
                    min={0}
                    max={1.5}
                    step={0.02}
                    display={`${Math.round(params.lashCurl * 100)}%`}
                    onChange={(v) => controller.setAnatomyParams({ lashCurl: v })}
                  />
                  <StudioSlider
                    label="Выразительность линии века"
                    value={params.eyelinerWeight}
                    min={0.2}
                    max={1.5}
                    step={0.02}
                    display={`${Math.round(params.eyelinerWeight * 100)}%`}
                    onChange={(v) => controller.setAnatomyParams({ eyelinerWeight: v })}
                  />
                </Accordion>
              )}

              <button
                type="button"
                onClick={() => controller.resetAnatomyParams()}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#202530] bg-[#0e1117] py-2 text-[11px] text-[#9ea6b4] transition-colors hover:border-[#3a4254] hover:text-[#ece8e1]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Сбросить геометрию {activeProfile.name}
              </button>

              {/* User presets */}
              <div className="space-y-3 border-t border-[#171b24] pt-4">
                <GroupLabel>Пользовательские пресеты</GroupLabel>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                    placeholder="Название пресета…"
                    className="min-w-0 flex-1 rounded-xl border border-[#1f242f] bg-[#090b10] px-3 py-2 text-[11.5px] text-[#ece8e1] placeholder-[#565e6c] outline-none focus:border-[#d4af6a]"
                  />
                  <button
                    type="button"
                    onClick={handleSave}
                    className="flex shrink-0 items-center gap-1.5 rounded-xl bg-[#d4af6a] px-3 py-2 text-[11.5px] font-semibold text-[#110d06] transition-colors hover:bg-[#e5c484]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Сохранить
                  </button>
                </div>

                {presets.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#1f242f] px-3 py-4 text-center text-[11px] text-[#666e7c]">
                    Сохранённых пресетов пока нет. Настройте глаз и сохраните вариант выше.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {presets.map((pr) => (
                      <div
                        key={pr.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#1b2029] bg-[#0e1117] px-3 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => onLoadPreset(pr)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate text-[11.5px] font-medium text-[#e8e4dc] hover:text-[#f3d9a2]">
                            {pr.name}
                          </div>
                          <div className="font-mono-plain text-[9.5px] text-[#6d7584]">
                            {pr.anatomy.toUpperCase()} · {pr.renderMode === 'pixel' ? 'Pixel RGB' : 'ASCII'}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePreset(pr.id)}
                          title="Удалить пресет"
                          className="rounded-lg p-1.5 text-[#666e7c] transition-colors hover:bg-[#1c1618] hover:text-[#e08078]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky subtle panel footer */}
        <div className="flex shrink-0 items-center gap-1.5 border-t border-[#161a22] bg-[#080a0e] px-3 py-2">
          <button
            type="button"
            onClick={() => controller.blink()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#1e232e] bg-[#0f1218] py-1.5 text-[11px] font-medium text-[#cfd4dc] transition-colors hover:border-[#d4af6a]/60 hover:text-[#f3efe8]"
          >
            <Eye className="h-3.5 w-3.5 text-[#d4af6a]" />
            Моргнуть
          </button>
          <button
            type="button"
            onClick={() => onSectionChange('customization')}
            className="flex items-center justify-center gap-1 rounded-lg border border-[#1e232e] bg-[#0f1218] px-2.5 py-1.5 text-[11px] text-[#a7afbc] transition-colors hover:border-[#343c4d] hover:text-[#f3efe8]"
            title="Перейти к пресетам"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            Пресеты
          </button>
          <button
            type="button"
            onClick={() => controller.reset()}
            className="flex items-center justify-center rounded-lg border border-[#1e232e] bg-[#0f1218] px-2.5 py-1.5 text-[11px] text-[#8d95a3] transition-colors hover:border-[#3a4254] hover:text-[#f3efe8]"
            title="Сбросить все настройки"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
