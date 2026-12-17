import { useState } from 'react';
import {
  Droplets,
  Eye,
  Heart,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Zap,
} from 'lucide-react';
import { PROJECTS, type LiveEngineId } from '../data/auditData';
import {
  DEFAULT_SHARED_STATE,
  PROFILE_DEFAULT_IRIS,
  SHARED_COLOR_MODES,
  SHARED_EMOTIONS,
  SHARED_IRISES,
  SHARED_PUPIL_SHAPES,
  SHARED_RENDER_MODES,
  SHARED_SKINS,
  type SharedAnatomy,
  type SharedBehavior,
  type SharedEyeState,
} from '../engines/unifiedAdapter';
import { EyeSlider } from './EyeSlider';
import { GazePad } from './GazePad';
import { REF_IMAGES } from './VisualRefStrip';

export type CompareLayout = 'ab' | 'grid6' | 'refs';

interface ControlDrawerProps {
  mode: 'stage' | 'compare';
  state: SharedEyeState;
  onChange: (patch: Partial<SharedEyeState>) => void;
  onReset: () => void;
  onAction: (type: 'blink' | 'double-blink' | 'tear' | 'startle' | 'poke') => void;
  onGaze: (nx: number, ny: number) => void;
  // Stage mode engine selection
  stageEngine: LiveEngineId | 'unified';
  onStageEngineChange: (e: LiveEngineId | 'unified') => void;
  unifiedRouting: Record<SharedAnatomy, LiveEngineId>;
  // Compare mode
  compareLayout: CompareLayout;
  onCompareLayoutChange: (l: CompareLayout) => void;
  leftEngine: LiveEngineId;
  rightEngine: LiveEngineId;
  onLeftEngineChange: (e: LiveEngineId) => void;
  onRightEngineChange: (e: LiveEngineId) => void;
  onOpenTab: (tab: 'matrix' | 'bench') => void;
}

const LIVE_PROJECTS = PROJECTS.filter((p): p is typeof p & { liveId: LiveEngineId } => !!p.liveId);

type SubSection = 'main' | 'look' | 'pupil' | 'render';

export function ControlDrawer({
  mode,
  state,
  onChange,
  onReset,
  onAction,
  onGaze,
  stageEngine,
  onStageEngineChange,
  unifiedRouting,
  compareLayout,
  onCompareLayoutChange,
  leftEngine,
  rightEngine,
  onLeftEngineChange,
  onRightEngineChange,
  onOpenTab,
}: ControlDrawerProps) {
  const [sub, setSub] = useState<SubSection>('main');
  const activeEmo = SHARED_EMOTIONS.find((e) => e.id === state.emotion) ?? SHARED_EMOTIONS[0];
  const isPixel = state.renderMode.startsWith('pixel');
  const isFullColor = state.renderMode === 'fullcolor-ascii';

  const selectAnatomy = (a: SharedAnatomy) => {
    onChange({
      anatomy: a,
      ...(state.syncLook ? { iris: PROFILE_DEFAULT_IRIS[a] } : {}),
    });
  };

  const activeResolvedEngine =
    stageEngine === 'unified' ? unifiedRouting[state.anatomy] : stageEngine;
  const activeResolvedMeta = PROJECTS.find((p) => p.liveId === activeResolvedEngine);

  return (
    <aside className="flex h-full w-full lg:w-[392px] shrink-0 flex-col border-l border-white/[0.075] bg-[#0a0c10]/94 backdrop-blur-xl">
      {/* Header matching best-eye */}
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-white/[0.07]">
        <div>
          <div className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#d8b87c]/85">
            {mode === 'stage' ? 'LIVE STAGE · WASM' : 'COMPARE · A/B & 6×'}
          </div>
          <h2 className="mt-0.5 text-[18px] font-semibold tracking-tight text-[#ece8e1]">
            {mode === 'stage' ? 'Обзор и превью' : 'Сравнение движков'}
          </h2>
        </div>
        <button
          onClick={onReset}
          title="Сбросить параметры сцены"
          className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1 text-[10.5px] text-[#ece8e1]/70 hover:border-white/20 hover:text-[#ece8e1] transition"
        >
          <RotateCcw className="h-3 w-3" />
          Сброс
        </button>
      </div>

      {/* Sub-section pills */}
      <div className="grid grid-cols-4 gap-1 px-4 py-2.5 border-b border-white/[0.06] bg-[#080a0e]">
        {(
          [
            { id: 'main', label: 'Обзор', icon: Eye },
            { id: 'look', label: 'Палитра', icon: Palette },
            { id: 'pupil', label: 'Зрачок', icon: Heart },
            { id: 'render', label: 'Рендер', icon: Sliders },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const on = sub === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSub(t.id)}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition ${
                on
                  ? 'bg-[#d8b87c]/16 text-[#f0d8a8] border border-[#d8b87c]/35'
                  : 'text-[#ece8e1]/55 hover:text-[#ece8e1]/85 border border-transparent hover:bg-white/[0.04]'
              }`}
            >
              <Icon className="h-3 w-3" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable body */}
      <div className="ui-scroll flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5">
        {sub === 'main' && (
          <>
            {/* Engine source selector (Stage) or Compare selector */}
            {mode === 'stage' ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0d1016]/85 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/48">
                    Активное Rust/WASM ядро
                  </span>
                  <button
                    onClick={() => onOpenTab('matrix')}
                    className="text-[10.5px] text-[#d8b87c] hover:underline"
                  >
                    Матрица →
                  </button>
                </div>
                <select
                  value={stageEngine}
                  onChange={(e) => onStageEngineChange(e.target.value as LiveEngineId | 'unified')}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#07090d] px-3 py-2 text-[12px] text-[#ece8e1] outline-none focus:border-[#d8b87c]/50"
                >
                  <option value="unified">
                    ★ Превью сборки (авто-маршрут по Матрице)
                  </option>
                  {LIVE_PROJECTS.map((p) => (
                    <option key={p.liveId} value={p.liveId}>
                      {p.shortName} — {p.wasmRawBytes ? `${Math.round(p.wasmRawBytes / 1024)} KB` : ''} WASM
                    </option>
                  ))}
                </select>
                {stageEngine === 'unified' && (
                  <div className="rounded-lg bg-white/[0.025] border border-white/[0.06] px-2.5 py-2 text-[10.5px] text-white/60 leading-relaxed">
                    Сейчас для <span className="text-[#ece8e1] capitalize">{state.anatomy}</span> запущен реальный WASM из{' '}
                    <span className="text-[#d8b87c] font-medium">{activeResolvedMeta?.shortName}</span> + цикл rAF без 60 FPS-капа (из 180-frames).
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0d1016]/85 p-3.5 space-y-2.5">
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/48 block">
                  Режим сравнения
                </span>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#07090d] p-1 border border-white/[0.06]">
                  {(
                    [
                      { id: 'ab', label: 'A / B (2×)' },
                      { id: 'grid6', label: 'Сетка (6×)' },
                      { id: 'refs', label: 'TS + 3d-v4' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      onClick={() => onCompareLayoutChange(item.id)}
                      className={`rounded-lg py-1.5 text-[11px] font-medium transition ${
                        compareLayout === item.id
                          ? 'bg-[#d8b87c] text-[#090a0d]'
                          : 'text-white/60 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                {compareLayout === 'ab' && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <div className="text-[10px] text-white/45 mb-1">Левый (A)</div>
                      <select
                        value={leftEngine}
                        onChange={(e) => onLeftEngineChange(e.target.value as LiveEngineId)}
                        className="w-full rounded-lg border border-white/[0.1] bg-[#07090d] px-2 py-1.5 text-[11px] text-[#ece8e1] outline-none"
                      >
                        {LIVE_PROJECTS.map((p) => (
                          <option key={p.liveId} value={p.liveId}>{p.shortName}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <div className="text-[10px] text-white/45 mb-1">Правый (B)</div>
                      <select
                        value={rightEngine}
                        onChange={(e) => onRightEngineChange(e.target.value as LiveEngineId)}
                        className="w-full rounded-lg border border-white/[0.1] bg-[#07090d] px-2 py-1.5 text-[11px] text-[#ece8e1] outline-none"
                      >
                        {LIVE_PROJECTS.map((p) => (
                          <option key={p.liveId} value={p.liveId}>{p.shortName}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Anatomy profile cards (exact best-eye look) */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0d1016]/85 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/48">
                  Анатомический профиль
                </span>
                <label className="inline-flex items-center gap-1.5 text-[10px] text-white/50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.syncLook}
                    onChange={(e) => onChange({ syncLook: e.target.checked })}
                    className="accent-[#d8b87c] h-3 w-3"
                  />
                  авто-радужка
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'entity', name: 'Entity', sub: 'Организм · v1', img: REF_IMAGES.origEnt },
                    { id: 'masculine', name: 'Masculine', sub: 'Hunter · v2', img: REF_IMAGES.origMasc },
                    { id: 'feminine', name: 'Feminine', sub: 'Anime · v3', img: REF_IMAGES.origFem },
                  ] as const
                ).map((a) => {
                  const on = state.anatomy === a.id;
                  return (
                    <button
                      key={a.id}
                      onClick={() => selectAnatomy(a.id)}
                      className={`group overflow-hidden rounded-xl border text-left transition ${
                        on
                          ? 'border-[#d8b87c]/75 bg-[#d8b87c]/[0.08] shadow-[0_0_20px_rgba(216,184,124,0.12)]'
                          : 'border-white/[0.07] bg-[#07090d] hover:border-white/20'
                      }`}
                    >
                      <div className="h-12 w-full bg-[#050608] overflow-hidden">
                        <img src={a.img} alt={a.name} className="h-full w-full object-cover opacity-90 group-hover:scale-105 transition" />
                      </div>
                      <div className="px-2 py-1.5">
                        <div className={`text-[11px] font-medium ${on ? 'text-[#f0d8a8]' : 'text-[#ece8e1]/85'}`}>
                          {a.name}
                        </div>
                        <div className="text-[9.5px] text-white/42 truncate">{a.sub}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Emotions card (matching best-eye) */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0d1016]/85 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/48">
                  Активная эмоция
                </span>
                <span className="text-[10px] font-mono-raw text-white/45 rounded-full border border-white/10 px-2 py-0.5">
                  12 (+3 в root)
                </span>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: activeEmo.dot }} />
                  <span className="text-[13px] font-semibold text-[#ece8e1]">{activeEmo.ru}</span>
                  <span className="text-[11px] text-white/40">{activeEmo.en}</span>
                </div>
                <p className="mt-1 text-[11px] text-white/50 leading-snug">{activeEmo.desc}</p>
              </div>
              <EyeSlider
                label="Интенсивность"
                value={state.intensity}
                min={0}
                max={1}
                step={0.01}
                defaultValue={0.95}
                display={`${Math.round(state.intensity * 100)}%`}
                accent={activeEmo.dot}
                onChange={(v) => onChange({ intensity: v })}
              />
              <div className="flex flex-wrap gap-1.5">
                {SHARED_EMOTIONS.map((em) => {
                  const on = state.emotion === em.id;
                  return (
                    <button
                      key={em.id}
                      onClick={() => onChange({ emotion: em.id })}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] transition ${
                        on
                          ? 'border-[#d8b87c]/75 bg-[#d8b87c]/14 text-[#f4e2bd]'
                          : 'border-white/[0.08] bg-[#07090d] text-[#ece8e1]/70 hover:border-white/20 hover:text-white'
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: em.dot }} />
                      {em.ru}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick render mode + FPS cap toggle */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0d1016]/85 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/48">
                  Режим рендеринга
                </span>
                <button onClick={() => setSub('render')} className="text-[10.5px] text-[#d8b87c] hover:underline">
                  Все стили →
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#07090d] p-1 border border-white/[0.06]">
                <button
                  onClick={() => onChange({ renderMode: 'ascii' })}
                  className={`rounded-lg py-1.5 text-[11px] font-medium transition ${
                    !isPixel && !isFullColor ? 'bg-[#d8b87c] text-[#090a0d]' : 'text-white/60 hover:text-white'
                  }`}
                >
                  ASCII
                </button>
                <button
                  onClick={() => onChange({ renderMode: 'fullcolor-ascii' })}
                  className={`rounded-lg py-1.5 text-[11px] font-medium transition ${
                    isFullColor ? 'bg-[#d8b87c] text-[#090a0d]' : 'text-white/60 hover:text-white'
                  }`}
                >
                  Full Color
                </button>
                <button
                  onClick={() => onChange({ renderMode: 'pixel-halfblock' })}
                  className={`rounded-lg py-1.5 text-[11px] font-medium transition ${
                    isPixel ? 'bg-[#d8b87c] text-[#090a0d]' : 'text-white/60 hover:text-white'
                  }`}
                >
                  Pixel RGB
                </button>
              </div>
              <label className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#07090d] px-3 py-2 cursor-pointer">
                <div>
                  <div className="text-[11px] text-[#ece8e1]/88">Снять 60 FPS-кап (до 260 Гц rAF)</div>
                  <div className="text-[9.5px] text-white/42">
                    {state.uncapFps ? 'Активно · как в 180-frames (dt ≥ 3.8 мс)' : 'Кап 14.5 мс · как в 1st/2nd/4th/5th-v4'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={state.uncapFps}
                  onChange={(e) => onChange({ uncapFps: e.target.checked })}
                  className="accent-[#d8b87c] h-3.5 w-3.5"
                />
              </label>
            </div>

            {/* Behavior & quick actions */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0d1016]/85 p-3.5 space-y-2.5">
              <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/48 block">
                Взгляд и действия
              </span>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#07090d] p-1 border border-white/[0.06]">
                {(
                  [
                    { id: 'follow', label: 'Курсор' },
                    { id: 'auto', label: 'Автономно' },
                    { id: 'stare', label: 'В глаза' },
                  ] as { id: SharedBehavior; label: string }[]
                ).map((b) => (
                  <button
                    key={b.id}
                    onClick={() => onChange({ behavior: b.id })}
                    className={`rounded-lg py-1.5 text-[11px] font-medium transition ${
                      state.behavior === b.id ? 'bg-[#d8b87c] text-[#090a0d]' : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              <GazePad onMove={onGaze} />
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  onClick={() => onAction('blink')}
                  className="flex items-center justify-center gap-1 rounded-lg border border-white/[0.09] bg-[#07090d] py-1.5 text-[10.5px] text-white/80 hover:border-[#d8b87c]/40 hover:text-white transition"
                >
                  <Eye className="h-3 w-3" /> Морг
                </button>
                <button
                  onClick={() => onAction('tear')}
                  className="flex items-center justify-center gap-1 rounded-lg border border-white/[0.09] bg-[#07090d] py-1.5 text-[10.5px] text-white/80 hover:border-[#d8b87c]/40 hover:text-white transition"
                >
                  <Droplets className="h-3 w-3" /> Слеза
                </button>
                <button
                  onClick={() => onAction('startle')}
                  className="flex items-center justify-center gap-1 rounded-lg border border-white/[0.09] bg-[#07090d] py-1.5 text-[10.5px] text-white/80 hover:border-[#d8b87c]/40 hover:text-white transition"
                >
                  <Zap className="h-3 w-3" /> Испуг
                </button>
                <button
                  onClick={() => onChange({ paused: !state.paused })}
                  className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[10.5px] transition ${
                    state.paused
                      ? 'border-[#d8b87c]/50 bg-[#d8b87c]/15 text-[#f0d8a8]'
                      : 'border-white/[0.09] bg-[#07090d] text-white/80 hover:border-white/25'
                  }`}
                >
                  {state.paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                  {state.paused ? 'Пуск' : 'Пауза'}
                </button>
              </div>
            </div>
          </>
        )}

        {sub === 'look' && (
          <>
            <div className="rounded-2xl border border-white/[0.08] bg-[#0d1016]/85 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/48">
                  Палитра радужки
                </span>
                <span className="text-[10px] text-white/40">29 уникальных в аудите</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {SHARED_IRISES.map((ir) => {
                  const on = state.iris === ir.id;
                  return (
                    <button
                      key={ir.id}
                      onClick={() => onChange({ iris: ir.id })}
                      title={`${ir.ru} (${ir.id})`}
                      className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 transition ${
                        on ? 'border-[#d8b87c]/80 bg-[#d8b87c]/12' : 'border-white/[0.06] bg-[#07090d] hover:border-white/20'
                      }`}
                    >
                      <span
                        className="h-5 w-5 rounded-full border-2 shadow-inner"
                        style={{ backgroundColor: ir.swatch, borderColor: ir.ring }}
                      />
                      <span className="text-[8.5px] text-white/60 truncate w-full text-center">
                        {ir.ru.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#0d1016]/85 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/48">
                  Оттенок кожи (строго без склеры)
                </span>
                <span className="text-[10px] text-white/40">13 основных</span>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {SHARED_SKINS.map((sk) => {
                  const on = state.skin === sk.id;
                  return (
                    <button
                      key={sk.id}
                      onClick={() => onChange({ skin: sk.id })}
                      title={sk.ru}
                      className={`h-7 rounded-lg border transition ${
                        on ? 'border-[#d8b87c] ring-2 ring-[#d8b87c]/35 scale-105' : 'border-white/15 hover:scale-105'
                      }`}
                      style={{ backgroundColor: sk.swatch }}
                    />
                  );
                })}
              </div>
              <div className="space-y-2.5 pt-1">
                <EyeSlider label="Оттенок (Hue)" value={state.skinHue} min={-30} max={30} step={1} defaultValue={0} display={`${state.skinHue}°`} onChange={(v) => onChange({ skinHue: v })} />
                <EyeSlider label="Яркость кожи" value={state.skinBrightness} min={-0.35} max={0.35} step={0.01} defaultValue={0} onChange={(v) => onChange({ skinBrightness: v })} />
                <EyeSlider label="Насыщенность" value={state.skinSaturation} min={0} max={1.8} step={0.02} defaultValue={1} onChange={(v) => onChange({ skinSaturation: v })} />
                <EyeSlider label="Температура" value={state.skinTemperature} min={-0.5} max={0.5} step={0.01} defaultValue={0} onChange={(v) => onChange({ skinTemperature: v })} />
              </div>
              <p className="text-[10px] text-white/40 leading-snug">
                В 180-frames HSV-грейдинг и крайние тона (porcelain-white / stylized-black) отсутствуют — сравните на вкладке A/B!
              </p>
            </div>
          </>
        )}

        {sub === 'pupil' && (
          <>
            <div className="rounded-2xl border border-white/[0.08] bg-[#0d1016]/85 p-3.5 space-y-2.5">
              <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/48 block">
                Форма зрачка (7 режимов)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {SHARED_PUPIL_SHAPES.map((p) => {
                  const on = state.pupilShape === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => onChange({ pupilShape: p.id })}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] text-left transition ${
                        on
                          ? 'border-[#d8b87c]/75 bg-[#d8b87c]/14 text-[#f0d8a8]'
                          : 'border-white/[0.07] bg-[#07090d] text-white/70 hover:border-white/20'
                      }`}
                    >
                      {p.ru}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#0d1016]/85 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/48">
                  Реакции Rage / Love / Heart
                </span>
                <button
                  onClick={() => onChange({ emotion: 'strongly-in-love' })}
                  className="inline-flex items-center gap-1 text-[10px] text-pink-300 hover:underline"
                >
                  <Sparkles className="h-3 w-3" /> Показать ♥
                </button>
              </div>
              <EyeSlider label="Сужение щели при Rage" value={state.rageSlit} min={0} max={1.4} step={0.02} defaultValue={1} onChange={(v) => onChange({ rageSlit: v })} />
              <EyeSlider label="Расширение при Love" value={state.loveDilation} min={0.55} max={0.94} step={0.01} defaultValue={0.88} display={`${Math.round(state.loveDilation * 100)}%`} onChange={(v) => onChange({ loveDilation: v })} />
              <EyeSlider label="Размер сердца (SDF)" value={state.heartSize} min={0.35} max={0.85} step={0.01} defaultValue={0.56} accent="#ff3b86" onChange={(v) => onChange({ heartSize: v })} />
              <EyeSlider label="Свечение сердца" value={state.heartGlow} min={0} max={2.0} step={0.05} defaultValue={1.15} accent="#ff3b86" onChange={(v) => onChange({ heartGlow: v })} />
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-white/70">Цвет сердца</span>
                <div className="flex items-center gap-1.5">
                  {['#ff3b86', '#e11d48', '#f472b6', '#c026d3', '#fb7185'].map((hex) => (
                    <button
                      key={hex}
                      onClick={() => onChange({ heartColor: hex })}
                      className={`h-5 w-5 rounded-full border ${state.heartColor === hex ? 'border-white scale-110' : 'border-white/20'}`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={state.heartColor}
                    onChange={(e) => onChange({ heartColor: e.target.value })}
                    className="h-5 w-6 cursor-pointer rounded bg-transparent border border-white/15"
                  />
                </div>
              </div>
            </div>
          </>
        )}

        {sub === 'render' && (
          <>
            <div className="rounded-2xl border border-white/[0.08] bg-[#0d1016]/85 p-3.5 space-y-2.5">
              <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/48 block">
                Стиль вывода
              </span>
              <div className="space-y-1">
                {SHARED_RENDER_MODES.map((rm) => {
                  const on = state.renderMode === rm.id;
                  return (
                    <button
                      key={rm.id}
                      onClick={() => onChange({ renderMode: rm.id })}
                      className={`w-full flex items-center justify-between rounded-lg border px-3 py-1.5 text-[11px] transition ${
                        on
                          ? 'border-[#d8b87c]/75 bg-[#d8b87c]/14 text-[#f0d8a8]'
                          : 'border-white/[0.06] bg-[#07090d] text-white/70 hover:border-white/20'
                      }`}
                    >
                      <span>{rm.ru}</span>
                      <span className="text-[9.5px] uppercase text-white/35">{rm.group}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#0d1016]/85 p-3.5 space-y-2.5">
              <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/48 block">
                Цветовая система
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {SHARED_COLOR_MODES.map((cm) => (
                  <button
                    key={cm.id}
                    onClick={() => onChange({ colorMode: cm.id })}
                    className={`rounded-lg border px-2.5 py-1.5 text-[10.5px] text-left transition ${
                      state.colorMode === cm.id
                        ? 'border-[#d8b87c]/75 bg-[#d8b87c]/14 text-[#f0d8a8]'
                        : 'border-white/[0.06] bg-[#07090d] text-white/70 hover:border-white/20'
                    }`}
                  >
                    {cm.ru}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#0d1016]/85 p-3.5 space-y-2.5">
              <EyeSlider label="Масштаб (Zoom)" value={state.zoom} min={0.7} max={1.45} step={0.02} defaultValue={DEFAULT_SHARED_STATE.zoom} display={`${Math.round(state.zoom * 100)}%`} onChange={(v) => onChange({ zoom: v })} />
              <EyeSlider label="Плотность сетки" value={state.density} min={0.65} max={1.45} step={0.02} defaultValue={DEFAULT_SHARED_STATE.density} display={`${Math.round(state.density * 100)}%`} onChange={(v) => onChange({ density: v })} />
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {(
                  [
                    { key: 'pixelAA', label: 'Edge AA' },
                    { key: 'pixelDither', label: 'Bayer 4×4' },
                    { key: 'pixelGrid', label: 'Сетка' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() => onChange({ [opt.key]: !state[opt.key] })}
                    className={`rounded-lg border py-1.5 text-[10.5px] transition ${
                      state[opt.key]
                        ? 'border-[#d8b87c]/60 bg-[#d8b87c]/12 text-[#f0d8a8]'
                        : 'border-white/[0.07] bg-[#07090d] text-white/55'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Footer matching best-eye */}
      <div className="flex items-center justify-between px-4 py-2.5 border-t border-white/[0.07] bg-[#080a0e] text-[10.5px] text-white/45">
        <span>Реальные Rust/WASM бинарники</span>
        <button onClick={() => onOpenTab('bench')} className="text-[#d8b87c] hover:underline font-mono-raw">
          Бенчмарк →
        </button>
      </div>
    </aside>
  );
}
