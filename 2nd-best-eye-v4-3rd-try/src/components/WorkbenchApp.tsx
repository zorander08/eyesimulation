'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Code2,
  Eye,
  Gauge,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  SlidersHorizontal,
  Terminal,
  Zap,
} from 'lucide-react';
import { ArchitectureView } from './audit/ArchitectureView';
import { AuditView } from './audit/AuditView';
import { BenchmarksView } from './audit/BenchmarksView';
import { CompareView } from './audit/CompareView';
import { ApiModal } from './studio/ApiModal';
import { CliDrawer } from './studio/CliDrawer';
import { EyeCanvas, type EyeCanvasHandle } from './studio/EyeCanvas';
import { Inspector } from './studio/Inspector';
import {
  ANATOMIES,
  EMOTIONS,
  EyeController,
  loadSavedConfig,
  RENDER_MODES,
  type AnatomyId,
  type CustomSkinPreset,
  type ExportKind,
  type EyeConfig,
  type EyePreset,
  type EyeTelemetry,
  type InspectorTab,
  type LogEntry,
} from '@/eye';
import type {
  AuditVersion,
  AuditWeights,
  BenchmarkRow,
  ComponentMatrixRow,
} from '@/lib/auditTypes';

type WorkspaceMode = 'studio' | 'audit' | 'compare' | 'benchmarks' | 'architecture';

interface AuditPayload {
  versions: AuditVersion[];
  matrix: ComponentMatrixRow[];
  weights: AuditWeights;
  benchmarks: BenchmarkRow[];
}

function downloadFile(name: string, content: BlobPart, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 800);
}

const DEFAULT_AUDIT: AuditPayload = {
  versions: [],
  matrix: [],
  weights: {
    id: 1,
    visual: 30,
    performance: 20,
    anatomy: 15,
    animation: 15,
    features: 10,
    ux: 5,
    architecture: 5,
    blueprintNote: '',
  },
  benchmarks: [],
};

const WORKSPACE_TABS: Array<{ id: WorkspaceMode; label: string }> = [
  { id: 'studio', label: 'Студия' },
  { id: 'audit', label: 'Аудит' },
  { id: 'compare', label: 'Сравнение' },
  { id: 'benchmarks', label: 'Бенчмарки' },
  { id: 'architecture', label: 'Архитектура' },
];

export function WorkbenchApp({ initialAudit }: { initialAudit?: AuditPayload }) {
  const canvasHandleRef = useRef<EyeCanvasHandle>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [controller, setController] = useState<EyeController | null>(null);
  const [wasmError, setWasmError] = useState<string | null>(null);
  const [mode, setMode] = useState<WorkspaceMode>('studio');
  const [audit, setAudit] = useState<AuditPayload>(initialAudit ?? DEFAULT_AUDIT);

  const [config, setConfig] = useState<EyeConfig | null>(null);
  const [telemetry, setTelemetry] = useState<EyeTelemetry | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [userPresets, setUserPresets] = useState<EyePreset[]>([]);
  const [customSkins, setCustomSkins] = useState<CustomSkinPreset[]>([]);

  const [tab, setTab] = useState<InspectorTab>('overview');
  const [panelOpen, setPanelOpen] = useState(true);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [zen, setZen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [apiOpen, setApiOpen] = useState(false);
  const [cliOpen, setCliOpen] = useState(false);
  const [useAtlas, setUseAtlas] = useState(true);
  const [auto180Hz, setAuto180Hz] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Boot real Rust/WASM engine v4.1 + load PostgreSQL presets/skins/audit
  useEffect(() => {
    let active = true;
    let created: EyeController | null = null;

    EyeController.create(loadSavedConfig() ?? undefined)
      .then((ctrl) => {
        if (!active) {
          ctrl.dispose();
          return;
        }
        created = ctrl;
        setController(ctrl);
        setConfig(ctrl.getConfig());
        setTelemetry(ctrl.getTelemetry());
        setLogs(ctrl.getLogs());
        setUserPresets(ctrl.getUserPresets());
        setCustomSkins(ctrl.getCustomSkins());

        // Hydrate PostgreSQL user presets & custom skins
        Promise.all([
          fetch('/api/presets').then((r) => (r.ok ? r.json() : null)),
          fetch('/api/skins').then((r) => (r.ok ? r.json() : null)),
        ])
          .then(([pData, sData]) => {
            if (!active || !created) return;
            if (pData?.presets?.length) {
              created.hydrateServerPresets(pData.presets);
              setUserPresets(pData.presets);
            }
            if (sData?.skins?.length) {
              created.hydrateServerSkins(sData.skins);
              setCustomSkins(sData.skins);
            }
          })
          .catch(() => {});
      })
      .catch((err) => {
        if (active) setWasmError(String(err));
      });

    if (!initialAudit || initialAudit.versions.length === 0) {
      fetch('/api/audit')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (active && data?.versions) setAudit(data);
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (created) created.dispose();
    };
  }, [initialAudit]);

  useEffect(() => {
    if (!controller) return;
    const unsub = controller.subscribe((ev) => {
      if (ev.type === 'config') setConfig({ ...ev.config });
      else if (ev.type === 'log') setLogs([...ev.logs]);
    });
    const detach = controller.attachAgentBridge();
    return () => {
      unsub();
      detach();
    };
  }, [controller]);

  const handleExport = useCallback(
    (kind: ExportKind) => {
      if (!controller) return;
      const cfg = controller.getConfig();
      if (kind === 'json') {
        downloadFile(`uncanny-eye-v41-${cfg.anatomy}.json`, JSON.stringify(cfg, null, 2), 'application/json');
        notify('Конфигурация JSON сохранена');
        return;
      }
      if (kind === 'png') {
        canvasHandleRef.current?.canvas?.toBlob((blob) => {
          if (blob) {
            downloadFile(`uncanny-eye-v41-${cfg.anatomy}-${cfg.renderMode}.png`, blob, 'image/png');
            notify('Снимок PNG сохранён');
          }
        });
      } else if (kind === 'ansi') {
        downloadFile(`uncanny-eye-v41-${cfg.anatomy}.ans`, controller.exportANSI('truecolor'));
        notify('Экспортирован ANSI 24-bit (.ans)');
      } else if (kind === 'ansi256') {
        downloadFile(`uncanny-eye-v41-${cfg.anatomy}-256.ans`, controller.exportANSI('ansi256'));
        notify('Экспортирован ANSI-256 (.ans)');
      } else if (kind === 'text') {
        downloadFile(`uncanny-eye-v41-${cfg.anatomy}.txt`, controller.exportText());
        notify('Экспортирован текст (.txt)');
      } else if (kind === 'copy') {
        navigator.clipboard
          ?.writeText(controller.exportANSI(cfg.colorMode))
          .then(() => notify('ANSI-кадр скопирован в буфер'))
          .catch(() => notify('Нет доступа к буферу обмена'));
      }
    },
    [controller, notify],
  );

  const runCommand = useCallback(
    (raw: string) => {
      if (!controller) return;
      const res = controller.executeCommand(raw);
      if (res.action === 'api') {
        setCliOpen(false);
        setApiOpen(true);
      } else if (res.action === 'snapshot') handleExport('png');
      else if (res.action === 'ansi') handleExport('ansi');
      else if (res.action === 'text') handleExport('text');
      else if (res.action === 'pause') setPaused(true);
      else if (res.action === 'resume') setPaused(false);
    },
    [controller, handleExport],
  );

  const togglePause = useCallback(() => {
    if (!controller) return;
    setPaused((prev) => {
      const next = !prev;
      controller.setPaused(next);
      return next;
    });
  }, [controller]);

  // Physical `e.code` hotkeys ported from 180-frames-best-eye (works on Russian keyboard layout!)
  useEffect(() => {
    if (!controller) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        controller.setPreview(null);
        controller.setPreviewEmotion(null);
        if (apiOpen) setApiOpen(false);
        else if (cliOpen) setCliOpen(false);
        else if (zen) setZen(false);
        else if (mobilePanelOpen) setMobilePanelOpen(false);
        return;
      }
      if (mode !== 'studio') return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const dirs: Record<string, [number, number]> = {
        ArrowLeft: [-0.62, 0],
        ArrowRight: [0.62, 0],
        ArrowUp: [0, -0.38],
        ArrowDown: [0, 0.38],
      };
      if (dirs[e.code]) {
        e.preventDefault();
        const [y, p] = dirs[e.code];
        controller.lookAt(y, p, { duration: 1.9 });
      } else if (e.code === 'Space') {
        e.preventDefault();
        controller.blink();
      } else if (e.code === 'Digit1') {
        controller.setAnatomy('entity');
      } else if (e.code === 'Digit2') {
        controller.setAnatomy('masculine');
      } else if (e.code === 'Digit3') {
        controller.setAnatomy('feminine');
      } else if (e.code === 'KeyP') {
        controller.togglePixelMode();
      } else if (e.code === 'KeyH' || e.code === 'KeyZ') {
        setZen((v) => !v);
      } else if (e.code === 'Slash' || e.code === 'Backquote') {
        e.preventDefault();
        setCliOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [apiOpen, cliOpen, controller, mobilePanelOpen, mode, zen]);

  const activeAnatomy = config ? ANATOMIES[config.anatomy] : ANATOMIES.entity;
  const activeEmotion = config ? EMOTIONS[config.emotion] : EMOTIONS.neutral;
  const activeRender = config ? RENDER_MODES[config.renderMode] : RENDER_MODES.ascii;
  const isPixel = config ? config.renderMode === 'pixel' : false;
  const isZoomed = config ? Math.abs(config.zoom - 1) > 0.03 : false;

  const hudBtn =
    'flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0b0d12]/78 px-2.5 text-[11.5px] text-white/65 backdrop-blur-md transition-all hover:border-white/20 hover:bg-[#13161e]/90 hover:text-white whitespace-nowrap';

  return (
    <div className="relative flex h-dvh w-screen overflow-hidden bg-[#060709]">
      {/* Main stage (studio canvas kept mounted for instant switching, paused when off-tab) */}
      <main className="relative min-w-0 flex-1">
        {controller && config ? (
          <EyeCanvas
            ref={canvasHandleRef}
            controller={controller}
            onTelemetry={setTelemetry}
            active={mode === 'studio'}
            useAtlas={useAtlas}
            auto180Hz={auto180Hz}
            className={`h-full w-full ${mode === 'studio' ? 'block' : 'hidden'}`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#060709]">
            {wasmError ? (
              <div className="max-w-md rounded-xl border border-rose-400/30 bg-rose-500/10 p-5 text-center text-[13px] text-rose-200">
                <div className="font-semibold">Ошибка загрузки Rust/WASM</div>
                <p className="mt-1 font-mono-raw text-[11px] opacity-80">{wasmError}</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#d8b87c]/30 border-t-[#d8b87c]" />
                <div className="font-mono-raw text-[11px] uppercase tracking-[0.2em] text-[#d8b87c]">
                  Загрузка Rust/WASM v4.1 (367 KB)…
                </div>
              </div>
            )}
          </div>
        )}

        {/* Audit / Compare / Benchmarks / Architecture views */}
        {mode === 'audit' && (
          <div className="absolute inset-0 z-10 bg-[#060709]">
            <AuditView
              versions={audit.versions}
              matrix={audit.matrix}
              weights={audit.weights}
              onWeightsChange={(w) => setAudit((prev) => ({ ...prev, weights: w }))}
              onMatrixRowChange={(row) =>
                setAudit((prev) => ({
                  ...prev,
                  matrix: prev.matrix.map((m) => (m.id === row.id ? row : m)),
                }))
              }
              onNotify={notify}
            />
          </div>
        )}
        {mode === 'compare' && (
          <div className="absolute inset-0 z-10 bg-[#060709]">
            <CompareView />
          </div>
        )}
        {mode === 'benchmarks' && (
          <div className="absolute inset-0 z-10 bg-[#060709]">
            <BenchmarksView
              controller={controller}
              displayHz={telemetry?.fps ?? 60}
              benchmarks={audit.benchmarks}
              onBenchmarksAdded={(rows) =>
                setAudit((prev) => ({ ...prev, benchmarks: [...rows, ...prev.benchmarks] }))
              }
              onNotify={notify}
            />
          </div>
        )}
        {mode === 'architecture' && (
          <div className="absolute inset-0 z-10 bg-[#060709]">
            <ArchitectureView />
          </div>
        )}

        {/* Top floating HUD bar */}
        {!zen && (
          <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2 sm:inset-x-5 sm:top-4">
            {/* Left identity + workspace mode tabs */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#0b0d12]/80 px-3 py-1.5 backdrop-blur-md">
                <span
                  className="pulse-live h-2 w-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor: paused ? '#7a808c' : activeEmotion.accent,
                    boxShadow: paused ? 'none' : `0 0 10px ${activeEmotion.accent}`,
                  }}
                />
                <span className="font-mono-raw whitespace-nowrap text-[10.5px] font-semibold tracking-[0.16em] text-[#f2eee7]">
                  UNCANNY EYE
                </span>
                <span className="rounded bg-[#d8b87c]/16 px-1.5 py-0.5 font-mono-raw text-[9px] text-[#e6c992] whitespace-nowrap">
                  v4.1
                </span>
              </div>

              <nav
                aria-label="Режимы рабочей среды"
                className="flex items-center rounded-lg border border-white/[0.08] bg-[#0b0d12]/82 p-0.5 backdrop-blur-md"
              >
                {WORKSPACE_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setMode(t.id)}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-all ${
                      mode === t.id
                        ? 'bg-[#d8b87c] text-[#141009]'
                        : 'text-white/55 hover:text-white/90'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </nav>
            </div>

            {/* Right studio controls (only in studio mode) */}
            {mode === 'studio' && controller && config && (
              <div className="pointer-events-auto flex items-center gap-1.5">
                {/* Quick anatomy pill (from 3d-v4) */}
                <div className="hidden items-center rounded-lg border border-white/[0.08] bg-[#0b0d12]/78 p-0.5 backdrop-blur-md xl:flex">
                  {(['entity', 'masculine', 'feminine'] as AnatomyId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => controller.setAnatomy(id)}
                      className={`whitespace-nowrap rounded-md px-2 py-1 text-[10.5px] font-medium transition-all ${
                        config.anatomy === id
                          ? 'bg-[#d8b87c] text-[#141009]'
                          : 'text-white/50 hover:text-white/85'
                      }`}
                    >
                      {id === 'entity' ? 'Entity' : id === 'masculine' ? 'Masculine' : 'Feminine'}
                    </button>
                  ))}
                </div>

                {/* ASCII / PIXEL */}
                <div className="hidden items-center rounded-lg border border-white/[0.08] bg-[#0b0d12]/78 p-0.5 backdrop-blur-md sm:flex">
                  <button
                    type="button"
                    onClick={() => controller.togglePixelMode(false)}
                    className={`rounded-md px-2.5 py-1 font-mono-raw text-[10.5px] font-medium transition-all ${
                      !isPixel ? 'bg-white/[0.14] text-[#f4efe6]' : 'text-white/45 hover:text-white/80'
                    }`}
                  >
                    ASCII
                  </button>
                  <button
                    type="button"
                    onClick={() => controller.togglePixelMode(true)}
                    className={`rounded-md px-2.5 py-1 font-mono-raw text-[10.5px] font-medium transition-all ${
                      isPixel ? 'bg-[#d8b87c] text-[#141009]' : 'text-white/45 hover:text-white/80'
                    }`}
                  >
                    PIXEL
                  </button>
                </div>

                {/* Auto 180 Hz toggle */}
                <button
                  type="button"
                  onClick={() => {
                    setAuto180Hz((v) => {
                      const next = !v;
                      notify(next ? 'Auto 180 Hz: адаптивный масштаб включён' : 'Обычный режим: 100% оригинальное разрешение');
                      return next;
                    });
                  }}
                  title="Адаптивное масштабирование для удержания 180 FPS (≤ 5.56 мс)"
                  className={`${hudBtn} hidden px-2 font-mono-raw text-[10px] md:flex ${
                    auto180Hz ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200' : ''
                  }`}
                >
                  <Zap className="h-3 w-3" />
                  180Hz
                </button>

                {/* Atlas toggle (for ASCII) */}
                {!isPixel && (
                  <button
                    type="button"
                    onClick={() => {
                      setUseAtlas((v) => {
                        const next = !v;
                        notify(next ? 'Rust GlyphAtlas (1× putImageData)' : 'Canvas2D fillText fallback');
                        return next;
                      });
                    }}
                    title="Переключить Rust GlyphAtlas (1× putImageData) vs Canvas2D fillText"
                    className={`${hudBtn} hidden px-2 font-mono-raw text-[10px] xl:flex ${
                      useAtlas ? 'border-[#d8b87c]/35 text-[#e6c992]' : ''
                    }`}
                  >
                    <Gauge className="h-3 w-3" />
                    Atlas
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleExport('png')}
                  title="Сохранить PNG"
                  aria-label="Сохранить PNG"
                  className={`${hudBtn} hidden w-8 px-0 sm:flex`}
                >
                  <Camera className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setApiOpen(true)}
                  title="API и экспорт"
                  aria-label="API и экспорт"
                  className={`${hudBtn} hidden w-8 px-0 sm:flex`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZen(true)}
                  title="Чистый экран (H / Z)"
                  aria-label="Чистый экран"
                  className={`${hudBtn} w-8 px-0`}
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPanelOpen((v) => !v)}
                  title={panelOpen ? 'Свернуть панель' : 'Открыть панель'}
                  aria-label="Переключить панель"
                  className={`${hudBtn} hidden w-8 px-0 lg:flex`}
                >
                  {panelOpen ? (
                    <PanelRightClose className="h-3.5 w-3.5" />
                  ) : (
                    <PanelRightOpen className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePanelOpen(true)}
                  className={`${hudBtn} lg:hidden`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#d8b87c]" />
                  <span>Панель</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Exit Zen button */}
        {zen && (
          <button
            type="button"
            onClick={() => setZen(false)}
            title="Показать интерфейс (H / Z)"
            aria-label="Показать интерфейс"
            className={`${hudBtn} absolute right-4 top-4 z-20 w-8 px-0 opacity-40 hover:opacity-100`}
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
        )}

        {/* Bottom-left honest separated telemetry (studio mode only) */}
        {mode === 'studio' && !zen && !cliOpen && controller && config && telemetry && (
          <div className="pointer-events-none absolute bottom-4 left-4 z-10 hidden items-center gap-2 font-mono-raw text-[10.5px] text-white/45 sm:bottom-5 sm:left-5 sm:flex">
            <span className="text-white/65">{activeAnatomy.label}</span>
            <span>·</span>
            <span>{activeEmotion.label}</span>
            <span>·</span>
            <span>{activeRender.label}</span>
            <span>·</span>
            <span className="text-[#e6c992]" title="Расчётная скорость рендерера Rust/WASM">
              Render {telemetry.renderFps ?? telemetry.fps} FPS ({telemetry.frameMs.toFixed(1)} мс)
            </span>
            <span>·</span>
            <span title="Фактическая частота экрана rAF">rAF {telemetry.fps} Гц</span>
            {telemetry.cols > 0 && (
              <>
                <span>·</span>
                <span>
                  {telemetry.cols}×{telemetry.rows}
                  {telemetry.usedAtlas ? ' · atlas' : ''}
                </span>
              </>
            )}
            {isZoomed && (
              <button
                type="button"
                onClick={() => controller.setConfig({ zoom: 1 })}
                className="pointer-events-auto ml-1 flex items-center gap-1 rounded-md border border-white/10 bg-black/50 px-1.5 py-0.5 text-[10px] text-white/65 hover:text-white"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                {config.zoom.toFixed(2)}×
              </button>
            )}
          </div>
        )}

        {/* Bottom-right blink & CLI drawer */}
        {mode === 'studio' && !zen && !cliOpen && controller && (
          <div className="absolute bottom-4 right-4 z-10 flex items-center gap-1.5 sm:bottom-5 sm:right-5">
            <button
              type="button"
              onClick={() => controller.blink()}
              title="Моргнуть (Space)"
              className={`${hudBtn} h-7 px-2 text-[11px] text-white/60`}
            >
              <Eye className="h-3 w-3" />
              <span className="hidden sm:inline">Моргнуть</span>
            </button>
            <button
              type="button"
              onClick={() => setCliOpen(true)}
              title="Консоль CLI (/ или `)"
              aria-label="Консоль CLI"
              className={`${hudBtn} h-7 w-7 px-0 text-white/60`}
            >
              <Terminal className="h-3 w-3" />
            </button>
          </div>
        )}

        {mode === 'studio' && cliOpen && !zen && controller && (
          <CliDrawer
            logs={logs}
            onRun={runCommand}
            onTyping={(len) => controller.noticeTyping(len)}
            onClose={() => setCliOpen(false)}
          />
        )}

        {toast && (
          <div className="panel-in pointer-events-none absolute bottom-14 left-1/2 z-40 -translate-x-1/2 rounded-full border border-[#d8b87c]/35 bg-[#0f1218]/94 px-3.5 py-1.5 text-[11.5px] text-[#f2e2c2] shadow-xl backdrop-blur-md">
            {toast}
          </div>
        )}
      </main>

      {/* Desktop original 7-tab Inspector (studio mode only) */}
      {mode === 'studio' && !zen && panelOpen && controller && config && telemetry && (
        <div className="hidden h-full shrink-0 lg:block">
          <Inspector
            controller={controller}
            config={config}
            telemetry={telemetry}
            tab={tab}
            onTabChange={setTab}
            userPresets={userPresets}
            onPresetsChange={setUserPresets}
            customSkins={customSkins}
            onCustomSkinsChange={setCustomSkins}
            paused={paused}
            onTogglePause={togglePause}
            onOpenApi={() => setApiOpen(true)}
            onNotify={notify}
          />
        </div>
      )}

      {/* Mobile bottom sheet */}
      {mode === 'studio' && !zen && mobilePanelOpen && controller && config && telemetry && (
        <div
          className="fixed inset-0 z-30 flex items-end bg-black/45 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobilePanelOpen(false)}
        >
          <div
            className="modal-in h-[70dvh] w-full overflow-hidden rounded-t-2xl border-t border-white/[0.12] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <Inspector
              controller={controller}
              config={config}
              telemetry={telemetry}
              tab={tab}
              onTabChange={setTab}
              userPresets={userPresets}
              onPresetsChange={setUserPresets}
              customSkins={customSkins}
              onCustomSkinsChange={setCustomSkins}
              paused={paused}
              onTogglePause={togglePause}
              onOpenApi={() => {
                setMobilePanelOpen(false);
                setApiOpen(true);
              }}
              onCloseMobile={() => setMobilePanelOpen(false)}
              onNotify={notify}
            />
          </div>
        </div>
      )}

      {apiOpen && <ApiModal onExport={handleExport} onClose={() => setApiOpen(false)} />}
    </div>
  );
}
