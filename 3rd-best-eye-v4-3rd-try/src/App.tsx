import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Columns2,
  Cpu,
  Eye,
  FolderSearch,
  HelpCircle,
  Layers,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  X,
} from 'lucide-react';
import {
  COMPONENT_MATRIX,
  PROJECTS,
  type LiveEngineId,
} from './data/auditData';
import {
  DEFAULT_SHARED_STATE,
  PROFILE_DEFAULT_IRIS,
  SHARED_EMOTIONS,
  type SharedAnatomy,
  type SharedEyeState,
} from './engines/unifiedAdapter';
import {
  InventoryPanel,
  MatrixPanel,
  RankingPanel,
  RisksPanel,
  RustBenchPanel,
} from './components/AuditPanels';
import { ControlDrawer, type CompareLayout } from './components/ControlDrawer';
import {
  LiveEyeViewport,
  type EyeCommand,
  type LiveTelemetry,
} from './components/LiveEyeViewport';
import { VisualRefStrip } from './components/VisualRefStrip';

type MainTab = 'stage' | 'compare' | 'inventory' | 'ranking' | 'matrix' | 'bench' | 'risks';

const NAV_ITEMS: { id: MainTab; label: string; icon: typeof Eye; badge?: string }[] = [
  { id: 'stage', label: 'Обзор', icon: Eye },
  { id: 'compare', label: 'A / B', icon: Columns2 },
  { id: 'inventory', label: 'Аудит', icon: FolderSearch, badge: '11' },
  { id: 'ranking', label: 'Рейтинг', icon: Award },
  { id: 'matrix', label: 'Матрица', icon: Layers },
  { id: 'bench', label: 'Rust/180', icon: Cpu },
  { id: 'risks', label: 'Риски', icon: AlertTriangle },
];

const ALL_LIVE_IDS: LiveEngineId[] = ['v4_4', 'v1_4', 'v2_4', 'v5_4', 'v180', 'v1_3'];

const DEFAULT_SELECTIONS: Record<string, string> = Object.fromEntries(
  COMPONENT_MATRIX.map((c) => [c.id, c.recommended]),
);

function resolveEngineFromSelection(compId: string, selectedLabel: string, fallback: LiveEngineId): LiveEngineId {
  const row = COMPONENT_MATRIX.find((c) => c.id === compId);
  const opt = row?.options.find((o) => o.label === selectedLabel);
  return opt?.engineId ?? fallback;
}

export function App() {
  const [tab, setTab] = useState<MainTab>('stage');
  const [state, setState] = useState<SharedEyeState>(DEFAULT_SHARED_STATE);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [mobileDrawer, setMobileDrawer] = useState(false);
  const [zen, setZen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // Engine routing
  const [stageEngine, setStageEngine] = useState<LiveEngineId | 'unified'>('unified');
  const [compareLayout, setCompareLayout] = useState<CompareLayout>('ab');
  const [leftEngine, setLeftEngine] = useState<LiveEngineId>('v4_4');
  const [rightEngine, setRightEngine] = useState<LiveEngineId>('v180');
  const [selections, setSelections] = useState<Record<string, string>>(DEFAULT_SELECTIONS);

  // Shared command bus for synchronized multi-eye viewports
  const seqRef = useRef(0);
  const [command, setCommand] = useState<EyeCommand | null>(null);
  const [stageTel, setStageTel] = useState<LiveTelemetry | null>(null);

  const emitCmd = useCallback(
    (
      cmd:
        | { type: 'blink'; double?: boolean }
        | { type: 'tear' }
        | { type: 'startle' }
        | { type: 'poke' }
        | { type: 'pointer'; nx: number; ny: number },
    ) => {
      seqRef.current += 1;
      setCommand({ ...cmd, seq: seqRef.current });
    },
    [],
  );

  const patchState = useCallback((patch: Partial<SharedEyeState>) => {
    setState((prev) => ({ ...prev, ...patch }));
  }, []);

  const selectAnatomy = useCallback((a: SharedAnatomy) => {
    setState((prev) => ({
      ...prev,
      anatomy: a,
      ...(prev.syncLook ? { iris: PROFILE_DEFAULT_IRIS[a] } : {}),
    }));
  }, []);

  const handleAction = useCallback(
    (type: 'blink' | 'double-blink' | 'tear' | 'startle' | 'poke') => {
      if (type === 'blink') emitCmd({ type: 'blink', double: false });
      else if (type === 'double-blink') emitCmd({ type: 'blink', double: true });
      else emitCmd({ type });
    },
    [emitCmd],
  );

  const unifiedRouting = useMemo<Record<SharedAnatomy, LiveEngineId>>(
    () => ({
      masculine: resolveEngineFromSelection('masculine', selections.masculine, 'v4_4'),
      feminine: resolveEngineFromSelection('feminine', selections.feminine, 'v4_4'),
      entity: resolveEngineFromSelection('entity', selections.entity, 'v1_4'),
    }),
    [selections],
  );

  const activeStageEngineId: LiveEngineId =
    stageEngine === 'unified' ? unifiedRouting[state.anatomy] : stageEngine;

  const activeStageMeta = PROJECTS.find((p) => p.liveId === activeStageEngineId);
  const activeEmoMeta = SHARED_EMOTIONS.find((e) => e.id === state.emotion) ?? SHARED_EMOTIONS[0];
  const isPixel = state.renderMode.startsWith('pixel');
  const isLiveTab = tab === 'stage' || tab === 'compare';

  // Russian-layout-safe e.code hotkeys (adopted from 180-frames-best-eye!)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.code === 'Space' && isLiveTab) {
        e.preventDefault();
        emitCmd({ type: 'blink', double: e.shiftKey });
      } else if (e.code === 'KeyP') {
        setState((prev) => ({ ...prev, paused: !prev.paused }));
      } else if (e.code === 'KeyZ' && isLiveTab) {
        setZen((z) => !z);
      } else if (e.code === 'KeyT' && isLiveTab) {
        emitCmd({ type: 'tear' });
      } else if (e.code === 'KeyG' && isLiveTab) {
        setState((prev) => ({
          ...prev,
          renderMode: prev.renderMode.startsWith('pixel') ? 'ascii' : 'pixel-halfblock',
        }));
      } else if (e.code === 'Digit1' && isLiveTab) {
        selectAnatomy('entity');
      } else if (e.code === 'Digit2' && isLiveTab) {
        selectAnatomy('masculine');
      } else if (e.code === 'Digit3' && isLiveTab) {
        selectAnatomy('feminine');
      } else if (e.code === 'Escape') {
        setZen(false);
        setHelpOpen(false);
        setMobileDrawer(false);
      } else if (e.code === 'Slash' && e.shiftKey) {
        setHelpOpen((h) => !h);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [emitCmd, isLiveTab, selectAnatomy]);

  const launchEngine = useCallback((id: LiveEngineId) => {
    setStageEngine(id);
    setTab('stage');
    setZen(false);
  }, []);

  const gridState = useMemo<SharedEyeState>(
    () => ({ ...state, density: Math.min(state.density, 0.78) }),
    [state],
  );

  return (
    <div className="flex h-full w-full flex-col lg:flex-row overflow-hidden bg-[#060709] text-[#ece8e1]">
      {/* Main workspace column */}
      <main className="relative flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[#060709]">
        {/* Floating Top HUD (live tabs) or slim sticky header (report tabs) */}
        {!zen && (
          <header
            className={`${
              isLiveTab
                ? 'pointer-events-none absolute top-3.5 left-3.5 right-3.5 z-20 flex flex-wrap items-center justify-between gap-2'
                : 'shrink-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.075] bg-[#080a0e]/92 backdrop-blur-md px-4 py-2.5'
            }`}
          >
            {/* Brand capsule */}
            <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-white/[0.09] bg-[#090b10]/85 backdrop-blur-md px-3.5 py-1.5 shadow-lg">
              <span className="h-2 w-2 rounded-full bg-[#d8b87c] pulse-live" />
              <span className="text-[11.5px] font-semibold tracking-[0.2em] text-[#ece8e1]">
                UNCANNY EYE
              </span>
              <span className="hidden sm:inline text-[11px] text-white/40 border-l border-white/10 pl-2.5">
                {tab === 'stage'
                  ? stageEngine === 'unified'
                    ? `превью сборки · ${activeStageMeta?.shortName}`
                    : activeStageMeta?.folder
                  : tab === 'compare'
                  ? 'синхронное сравнение WASM'
                  : 'аудит репозитория · Этап 1'}
              </span>
            </div>

            {/* Center anatomy pill on live tabs */}
            {isLiveTab && (
              <div className="pointer-events-auto hidden md:flex items-center rounded-full border border-white/[0.09] bg-[#090b10]/85 backdrop-blur-md p-1">
                {(
                  [
                    { id: 'entity', label: 'Entity' },
                    { id: 'masculine', label: 'Masculine' },
                    { id: 'feminine', label: 'Feminine' },
                  ] as const
                ).map((a) => (
                  <button
                    key={a.id}
                    onClick={() => selectAnatomy(a.id)}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                      state.anatomy === a.id
                        ? 'bg-[#d8b87c] text-[#090a0d]'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            )}

            {/* Right controls */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              {isLiveTab ? (
                <>
                  <div className="hidden sm:flex items-center rounded-full border border-white/[0.09] bg-[#090b10]/85 backdrop-blur-md p-0.5 text-[10.5px] font-medium">
                    <button
                      onClick={() => patchState({ renderMode: 'ascii' })}
                      className={`rounded-full px-2.5 py-1 transition ${
                        !isPixel ? 'bg-white/14 text-white' : 'text-white/50 hover:text-white'
                      }`}
                    >
                      ASCII
                    </button>
                    <button
                      onClick={() => patchState({ renderMode: 'pixel-halfblock' })}
                      className={`rounded-full px-2.5 py-1 transition ${
                        isPixel ? 'bg-white/14 text-white' : 'text-white/50 hover:text-white'
                      }`}
                    >
                      PIXEL
                    </button>
                  </div>
                  <button
                    onClick={() => setZen(true)}
                    title="Zen-режим (Z)"
                    className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.09] bg-[#090b10]/85 backdrop-blur-md text-white/65 hover:text-white hover:border-white/25 transition"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      if (window.innerWidth < 1024) setMobileDrawer((v) => !v);
                      else setDrawerOpen((v) => !v);
                    }}
                    title="Панель управления"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.09] bg-[#090b10]/85 backdrop-blur-md text-white/65 hover:text-white hover:border-white/25 transition"
                  >
                    {drawerOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setTab('stage')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#d8b87c] px-3 py-1 text-[11px] font-medium text-[#090a0d] hover:bg-[#e5ca92] transition"
                >
                  <Eye className="h-3.5 w-3.5" /> К живому глазу
                </button>
              )}
              <button
                onClick={() => setHelpOpen(true)}
                title="Справка и клавиши (?)"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.09] bg-[#090b10]/85 backdrop-blur-md text-white/65 hover:text-white hover:border-white/25 transition"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </div>
          </header>
        )}

        {/* Zen exit button */}
        {zen && (
          <button
            onClick={() => setZen(false)}
            className="fixed top-4 right-4 z-30 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#090b10]/80 backdrop-blur-md px-3 py-1.5 text-[11px] text-white/75 hover:text-white"
          >
            <Minimize2 className="h-3.5 w-3.5" /> Выход из Zen (Z)
          </button>
        )}

        {/* Tab content */}
        {tab === 'stage' && (
          <div className="relative flex-1 min-h-0 w-full">
            <LiveEyeViewport
              engineId={activeStageEngineId}
              state={state}
              command={command}
              onTelemetry={setStageTel}
              onClickPoke={() => handleAction('poke')}
              onDoubleBlink={() => handleAction('double-blink')}
            />
            {!zen && (
              <div className="pointer-events-none absolute bottom-3.5 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="font-mono-raw text-white/50 tabular-nums">
                  <span className="text-white/80 capitalize">{state.anatomy}</span>
                  {' · '}
                  <span>{activeEmoMeta.ru}</span>
                  {' · '}
                  <span>{stageTel?.asciiPath === 'rust-atlas' ? 'Rust GlyphAtlas' : stageTel?.asciiPath === 'fillText' ? 'ASCII (fillText)' : isPixel ? (state.renderMode === 'pixel-hd' ? 'Pixel HD' : 'Pixel Half-Block') : 'ASCII'}</span>
                  {stageTel && (
                    <>
                      {' · '}
                      <span className={stageTel.totalMs <= 5.56 ? 'text-emerald-300' : 'text-[#d8b87c]'}>
                        {stageTel.totalMs.toFixed(1)} мс (~{Math.round(stageTel.procFps)} proc / {Math.round(stageTel.rafFps)} rAF)
                      </span>
                      {' · '}
                      <span>{stageTel.pixW}×{stageTel.pixH}</span>
                    </>
                  )}
                </div>
                <div className="pointer-events-auto flex items-center gap-1.5">
                  <button
                    onClick={() => handleAction('blink')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#090b10]/85 backdrop-blur-md px-3 py-1 text-[11px] text-white/80 hover:border-[#d8b87c]/45 hover:text-white transition"
                  >
                    <Eye className="h-3 w-3" /> Моргнуть
                  </button>
                  <button
                    onClick={() => setTab('inventory')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#d8b87c]/35 bg-[#d8b87c]/12 backdrop-blur-md px-3 py-1 text-[11px] text-[#f0d8a8] hover:bg-[#d8b87c]/22 transition"
                  >
                    Отчёт аудита →
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'compare' && (
          <div className={`flex-1 min-h-0 w-full ${zen ? 'pt-0' : 'pt-14'} pb-2 px-2.5 flex flex-col gap-2.5 overflow-hidden`}>
            {compareLayout === 'ab' && (
              <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div className="min-h-0 rounded-2xl border border-white/[0.08] overflow-hidden">
                  <LiveEyeViewport
                    engineId={leftEngine}
                    state={state}
                    command={command}
                    showBadge
                    badgeSub="A"
                    onPointerGlobal={(nx, ny) => emitCmd({ type: 'pointer', nx, ny })}
                    onClickPoke={() => handleAction('poke')}
                    onDoubleBlink={() => handleAction('double-blink')}
                  />
                </div>
                <div className="min-h-0 rounded-2xl border border-white/[0.08] overflow-hidden">
                  <LiveEyeViewport
                    engineId={rightEngine}
                    state={state}
                    command={command}
                    showBadge
                    badgeSub="B"
                    onPointerGlobal={(nx, ny) => emitCmd({ type: 'pointer', nx, ny })}
                    onClickPoke={() => handleAction('poke')}
                    onDoubleBlink={() => handleAction('double-blink')}
                  />
                </div>
              </div>
            )}

            {compareLayout === 'grid6' && (
              <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                {ALL_LIVE_IDS.map((id) => (
                  <div key={id} className="min-h-[160px] rounded-2xl border border-white/[0.08] overflow-hidden">
                    <LiveEyeViewport
                      engineId={id}
                      state={gridState}
                      command={command}
                      compact
                      showBadge
                      onPointerGlobal={(nx, ny) => emitCmd({ type: 'pointer', nx, ny })}
                      onClickPoke={() => handleAction('poke')}
                      onDoubleBlink={() => handleAction('double-blink')}
                    />
                  </div>
                ))}
              </div>
            )}

            {compareLayout === 'refs' && (
              <div className="ui-scroll flex-1 overflow-y-auto px-2 py-2 pb-10">
                <div className="mx-auto max-w-5xl">
                  <VisualRefStrip />
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'inventory' && (
          <div className="ui-scroll flex-1 min-h-0 overflow-y-auto">
            <InventoryPanel onLaunchEngine={launchEngine} />
          </div>
        )}

        {tab === 'ranking' && (
          <div className="ui-scroll flex-1 min-h-0 overflow-y-auto">
            <RankingPanel onLaunchEngine={launchEngine} />
          </div>
        )}

        {tab === 'matrix' && (
          <div className="ui-scroll flex-1 min-h-0 overflow-y-auto">
            <MatrixPanel
              selections={selections}
              onSelect={(id, val) => setSelections((prev) => ({ ...prev, [id]: val }))}
              onReset={() => setSelections(DEFAULT_SELECTIONS)}
            />
          </div>
        )}

        {tab === 'bench' && (
          <div className="ui-scroll flex-1 min-h-0 overflow-y-auto">
            <RustBenchPanel />
          </div>
        )}

        {tab === 'risks' && (
          <div className="ui-scroll flex-1 min-h-0 overflow-y-auto">
            <RisksPanel />
          </div>
        )}
      </main>

      {/* Desktop Right Inspector Drawer (only on live tabs) */}
      {!zen && isLiveTab && drawerOpen && (
        <div className="hidden lg:flex h-full shrink-0">
          <ControlDrawer
            mode={tab}
            state={state}
            onChange={patchState}
            onReset={() => setState(DEFAULT_SHARED_STATE)}
            onAction={handleAction}
            onGaze={(nx, ny) => {
              if (state.behavior !== 'follow' && state.behavior !== 'manual') {
                patchState({ behavior: 'follow' });
              }
              emitCmd({ type: 'pointer', nx, ny });
            }}
            stageEngine={stageEngine}
            onStageEngineChange={setStageEngine}
            unifiedRouting={unifiedRouting}
            compareLayout={compareLayout}
            onCompareLayoutChange={setCompareLayout}
            leftEngine={leftEngine}
            rightEngine={rightEngine}
            onLeftEngineChange={setLeftEngine}
            onRightEngineChange={setRightEngine}
            onOpenTab={(t) => setTab(t)}
          />
        </div>
      )}

      {/* Mobile Drawer Overlay */}
      {mobileDrawer && isLiveTab && (
        <div className="fixed inset-0 z-40 lg:hidden flex justify-end bg-black/65 backdrop-blur-sm">
          <div className="relative h-full w-full max-w-[392px] flex flex-col">
            <button
              onClick={() => setMobileDrawer(false)}
              className="absolute top-3.5 right-3.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#0a0c10] text-white/80"
            >
              <X className="h-4 w-4" />
            </button>
            <ControlDrawer
              mode={tab}
              state={state}
              onChange={patchState}
              onReset={() => setState(DEFAULT_SHARED_STATE)}
              onAction={handleAction}
              onGaze={(nx, ny) => emitCmd({ type: 'pointer', nx, ny })}
              stageEngine={stageEngine}
              onStageEngineChange={setStageEngine}
              unifiedRouting={unifiedRouting}
              compareLayout={compareLayout}
              onCompareLayoutChange={setCompareLayout}
              leftEngine={leftEngine}
              rightEngine={rightEngine}
              onLeftEngineChange={setLeftEngine}
              onRightEngineChange={setRightEngine}
              onOpenTab={(t) => {
                setTab(t);
                setMobileDrawer(false);
              }}
            />
          </div>
        </div>
      )}

      {/* Iconic 62px vertical right icon rail (desktop) + bottom bar (mobile) */}
      {!zen && (
        <nav className="shrink-0 z-30 flex lg:flex-col items-center justify-around lg:justify-start gap-1 border-t lg:border-t-0 lg:border-l border-white/[0.075] bg-[#080a0e] px-1.5 py-1.5 lg:py-3 lg:w-[66px]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const on = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setTab(item.id);
                  setMobileDrawer(false);
                }}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 lg:w-full lg:py-2.5 text-[9.5px] font-medium transition ${
                  on
                    ? 'bg-[#d8b87c]/14 text-[#f0d8a8] border border-[#d8b87c]/35'
                    : 'text-white/48 hover:text-white/85 hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                {on && (
                  <span className="hidden lg:block absolute -left-1.5 top-2.5 bottom-2.5 w-[2.5px] rounded-r-full bg-[#d8b87c]" />
                )}
                <Icon className="h-4 w-4" />
                <span className="leading-none whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Help / Hotkeys Modal */}
      {helpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="modal-in w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#0b0d12] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-[0.2em] text-[#d8b87c]">Справка</div>
                <h3 className="text-[16px] font-semibold text-[#ece8e1]">UNCANNY EYE · Среда аудита</h3>
              </div>
              <button
                onClick={() => setHelpOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 text-white/60 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="text-[12px] text-white/65 leading-relaxed">
              На сцене и в A/B-сравнении запущены <b className="text-white/90">настоящие предсобранные Rust/WASM-бинарники</b> из 6 собираемых папок репозитория <code className="text-[#d8b87c]">zorander08/eyesimulation</code> (ни один глаз не перерисован с нуля). 7-я версия (<code className="text-rose-300">3d-v4</code>) не собирается из-за отсутствующего <code className="text-rose-300">src/wasm/pkg/</code>, поэтому её реальные рендеры из raw WASM показаны на вкладке <b>A / B → TS + 3d-v4</b>.
            </p>
            <div className="space-y-1.5 text-[11.5px]">
              <div className="text-[10px] uppercase tracking-wider text-white/45 mb-1">
                Горячие клавиши (через e.code — работают и в RU-раскладке!)
              </div>
              {[
                ['Space / Shift+Space', 'Моргнуть / двойное моргание'],
                ['Клик / Двойной клик', 'Тычок / двойное моргание по холсту'],
                ['1 / 2 / 3', 'Entity / Masculine / Feminine'],
                ['G (П)', 'Переключить ASCII ↔ Pixel RGB'],
                ['T (Е)', 'Пустить слезу'],
                ['P (З)', 'Пауза / продолжить'],
                ['Z (Я)', 'Zen-режим (во весь экран)'],
                ['Esc', 'Выйти из Zen / закрыть окно'],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between py-1 border-b border-white/[0.05]">
                  <kbd className="rounded bg-white/[0.07] border border-white/10 px-1.5 py-0.5 font-mono-raw text-[10px] text-[#f0d8a8]">
                    {k}
                  </kbd>
                  <span className="text-white/70">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
