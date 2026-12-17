import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Code2,
  Eye,
  HelpCircle,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react';
import { ApiModal } from './components/ApiModal';
import { CliDrawer, type CliEntry } from './components/CliDrawer';
import { EyeCanvas, type EyeCanvasHandle } from './components/EyeCanvas';
import { HelpModal } from './components/HelpModal';
import { Inspector } from './components/Inspector';
import { ANATOMIES, ANATOMY_LIST, EMOTIONS, RENDER_MODES } from './eye/metadata';
import type {
  CustomSkinPreset,
  ExportKind,
  EyeConfig,
  EyePreset,
  EyeTelemetry,
  InspectorTab,
} from './eye/types';
import { ensureWasmReady, EyeController } from './eye/wasmBridge';

function downloadFile(name: string, content: BlobPart, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 800);
}

function EyeStudio({ controller }: { controller: EyeController }) {
  const canvasHandleRef = useRef<EyeCanvasHandle>(null);
  const toastTimerRef = useRef<number | null>(null);
  const logIdRef = useRef(1);

  const [config, setConfig] = useState<EyeConfig>(() => controller.getConfig());
  const [telemetry, setTelemetry] = useState<EyeTelemetry>(() => controller.getTelemetry());
  const [userPresets, setUserPresets] = useState<EyePreset[]>(() => controller.getUserPresets());
  const [customSkins, setCustomSkins] = useState<CustomSkinPreset[]>(() => controller.getCustomSkins());
  const [tab, setTab] = useState<InspectorTab>('overview');
  const [panelOpen, setPanelOpen] = useState(true);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [zen, setZen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [apiOpen, setApiOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [cliOpen, setCliOpen] = useState(false);
  const [logs, setLogs] = useState<CliEntry[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  useEffect(() => {
    const unsub = controller.subscribe((ev) => {
      if (ev.type === 'configChange') setConfig(ev.config);
      else if (ev.type === 'log') {
        setLogs((prev) => [...prev.slice(-60), { id: logIdRef.current++, text: ev.text, kind: ev.ok === false ? 'err' : 'ok' }]);
      }
    });
    const detach = controller.attachAgentBridge();
    return () => {
      unsub();
      detach();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [controller]);

  const handleExport = useCallback(
    (kind: ExportKind) => {
      const cfg = controller.getConfig();
      if (kind === 'json') {
        downloadFile(`uncanny-eye-${cfg.anatomy}.json`, JSON.stringify(cfg, null, 2), 'application/json');
        notify('Конфигурация JSON сохранена');
        return;
      }
      if (kind === 'png') {
        canvasHandleRef.current?.canvas?.toBlob((blob) => {
          if (blob) {
            downloadFile(`uncanny-eye-${cfg.anatomy}-${cfg.renderMode}.png`, blob, 'image/png');
            notify('Снимок PNG сохранён');
          }
        });
      } else if (kind === 'ansi') {
        downloadFile(`uncanny-eye-${cfg.anatomy}.ans`, controller.toANSI());
        notify('Экспортирован ANSI 24-bit (.ans)');
      } else if (kind === 'text') {
        downloadFile(`uncanny-eye-${cfg.anatomy}.txt`, controller.toText());
        notify('Экспортирован текст (.txt)');
      } else if (kind === 'copy') {
        navigator.clipboard
          ?.writeText(controller.toANSI())
          .then(() => notify('ANSI-кадр скопирован в буфер'))
          .catch(() => notify('Нет доступа к буферу обмена'));
      }
    },
    [controller, notify],
  );

  const runCommand = useCallback(
    (raw: string) => {
      setLogs((prev) => [...prev.slice(-60), { id: logIdRef.current++, text: raw, kind: 'in' }]);
      const res = controller.executeCommand(raw);
      if (res.action === 'api') {
        setCliOpen(false);
        setApiOpen(true);
      } else if (res.action === 'snapshot') handleExport('png');
      else if (res.action === 'ansi') handleExport('ansi');
      else if (res.action === 'text') handleExport('text');
      else if (res.action === 'copy') handleExport('copy');
    },
    [controller, handleExport],
  );

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      controller.setPaused(next);
      return next;
    });
  }, [controller]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        controller.setPreview(null);
        if (apiOpen) setApiOpen(false);
        else if (helpOpen) setHelpOpen(false);
        else if (cliOpen) setCliOpen(false);
        else if (zen) setZen(false);
        else if (mobilePanelOpen) setMobilePanelOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const dirs: Record<string, [number, number, string]> = {
        ArrowLeft: [-0.62, 0, 'смотрит влево'],
        ArrowRight: [0.62, 0, 'смотрит вправо'],
        ArrowUp: [0, -0.38, 'смотрит вверх'],
        ArrowDown: [0, 0.38, 'смотрит вниз'],
      };
      if (dirs[e.key]) {
        e.preventDefault();
        const [y, p, label] = dirs[e.key];
        controller.lookAt(y, p, { duration: 1.9, label });
      } else if (e.key === ' ') {
        e.preventDefault();
        controller.blink();
      } else if (e.key === '1') controller.setAnatomy('entity');
      else if (e.key === '2') controller.setAnatomy('masculine');
      else if (e.key === '3') controller.setAnatomy('feminine');
      else if (e.key === 'p' || e.key === 'P') controller.togglePixelMode();
      else if (e.key === 'h' || e.key === 'H') setZen((v) => !v);
      else if (e.key === '?') setHelpOpen((v) => !v);
      else if (e.key === '/') {
        e.preventDefault();
        setCliOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [apiOpen, cliOpen, controller, helpOpen, mobilePanelOpen, zen]);

  const activeAnatomy = ANATOMIES[config.anatomy];
  const activeEmotion = EMOTIONS[config.emotion];
  const activeRender = RENDER_MODES[config.renderMode];
  const isPixel = config.renderMode === 'pixel';
  const isZoomed = Math.abs(config.zoom - 1) > 0.03;

  const hudBtn =
    'flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0b0d12]/70 px-2.5 text-[11.5px] text-white/65 backdrop-blur-md transition-all hover:border-white/20 hover:bg-[#13161e]/85 hover:text-white';

  return (
    <div className="relative flex h-dvh w-screen overflow-hidden bg-[#060709]">
      {/* ======================== MAIN LIVING EYE STAGE ======================== */}
      <main className="relative min-w-0 flex-1">
        <EyeCanvas
          ref={canvasHandleRef}
          controller={controller}
          onTelemetry={setTelemetry}
          className="h-full w-full"
        />

        {/* Top-left floating identity pill (exact best-eye visual style) */}
        {!zen && (
          <div className="pointer-events-none absolute left-3.5 top-3.5 flex items-center gap-2.5 sm:left-5 sm:top-5">
            <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/[0.075] bg-[#0b0d12]/70 px-3 py-1.5 backdrop-blur-md sm:gap-2.5 sm:px-3.5">
              <span
                className="pulse-live h-2 w-2 shrink-0 rounded-full"
                style={{
                  backgroundColor: paused ? '#7a808c' : activeEmotion.accent,
                  boxShadow: paused ? 'none' : `0 0 10px ${activeEmotion.accent}`,
                }}
              />
              <span className="font-mono-raw whitespace-nowrap text-[10.5px] font-semibold tracking-[0.16em] text-[#f2eee7] sm:text-[11px] sm:tracking-[0.2em]">
                UNCANNY EYE
              </span>
              <span className="hidden h-3 w-px bg-white/12 md:block" />
              <span className="hidden max-w-[180px] truncate text-[11px] text-white/48 md:block">
                {paused ? 'на паузе' : telemetry.activity}
              </span>
            </div>
          </div>
        )}

        {/* Top-center quick profile switcher (best of v2/v3, styled in best-eye's pill aesthetic) */}
        {!zen && (
          <div className="absolute left-1/2 top-5 hidden -translate-x-1/2 items-center rounded-full border border-white/[0.075] bg-[#0b0d12]/70 p-0.5 backdrop-blur-md xl:flex">
            {ANATOMY_LIST.map((a) => {
              const active = config.anatomy === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => controller.setAnatomy(a.id)}
                  className={`rounded-full px-3 py-1 text-[11px] font-medium transition-all ${
                    active ? 'bg-[#d8b87c] text-[#141009]' : 'text-white/50 hover:text-white/85'
                  }`}
                >
                  {a.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Top-right compact HUD (exact best-eye style) */}
        <div className="absolute right-3.5 top-3.5 flex items-center gap-1.5 sm:right-5 sm:top-5">
          {!zen && (
            <>
              <div className="hidden items-center rounded-lg border border-white/[0.08] bg-[#0b0d12]/70 p-0.5 backdrop-blur-md sm:flex">
                <button
                  type="button"
                  onClick={() => controller.togglePixelMode(false)}
                  className={`rounded-md px-2.5 py-1 font-mono-raw text-[10.5px] font-medium transition-all ${
                    !isPixel ? 'bg-white/[0.13] text-[#f4efe6]' : 'text-white/45 hover:text-white/80'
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
              <button type="button" onClick={() => handleExport('png')} title="Сохранить PNG" className={`${hudBtn} hidden w-8 px-0 sm:flex`}>
                <Camera className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => setApiOpen(true)} title="API и экспорт" className={`${hudBtn} hidden w-8 px-0 sm:flex`}>
                <Code2 className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => setHelpOpen(true)} title="Горячие клавиши (?)" className={`${hudBtn} hidden w-8 px-0 md:flex`}>
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setZen((v) => !v)}
            title={zen ? 'Показать интерфейс (H)' : 'Чистый экран (H)'}
            className={`${hudBtn} w-8 px-0 ${zen ? 'opacity-35 hover:opacity-100' : ''}`}
          >
            {zen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          {!zen && (
            <>
              <button
                type="button"
                onClick={() => setPanelOpen((v) => !v)}
                title={panelOpen ? 'Свернуть панель' : 'Открыть панель'}
                className={`${hudBtn} hidden w-8 px-0 lg:flex`}
              >
                {panelOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
              </button>
              <button type="button" onClick={() => setMobilePanelOpen(true)} className={`${hudBtn} lg:hidden`}>
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#d8b87c]" />
                <span>Панель</span>
              </button>
            </>
          )}
        </div>

        {/* Bottom-left quiet status readout */}
        {!zen && (
          <div className="pointer-events-none absolute bottom-4 left-4 hidden items-center gap-2 font-mono-raw text-[10.5px] text-white/35 sm:bottom-5 sm:left-5 sm:flex">
            <span className="text-white/58">{activeAnatomy.label}</span>
            <span>·</span>
            <span>{activeEmotion.label}</span>
            <span>·</span>
            <span>{activeRender.label}</span>
            <span className="hidden md:inline">·</span>
            <span className="hidden md:inline">{telemetry.fps} fps</span>
            {isZoomed && (
              <button
                type="button"
                onClick={() => controller.setConfig({ zoom: 1 }, true)}
                className="pointer-events-auto ml-1 flex items-center gap-1 rounded-md border border-white/10 bg-black/40 px-1.5 py-0.5 text-[10px] text-white/60 hover:text-white"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                {config.zoom.toFixed(2)}×
              </button>
            )}
          </div>
        )}

        {/* Bottom-right blink & CLI trigger */}
        {!zen && (
          <div className="absolute bottom-4 right-4 flex items-center gap-1.5 sm:bottom-5 sm:right-5">
            <button type="button" onClick={() => controller.blink()} title="Моргнуть (Space)" className={`${hudBtn} h-7 px-2 text-[11px] text-white/60`}>
              <Eye className="h-3 w-3" />
              <span className="hidden sm:inline">Моргнуть</span>
            </button>
            <button
              type="button"
              onClick={() => setCliOpen((v) => !v)}
              title="Консоль CLI (/)"
              className={`${hudBtn} h-7 w-7 px-0 ${cliOpen ? 'border-[#d8b87c]/60 text-[#e8ca8e]' : 'text-white/60'}`}
            >
              <Terminal className="h-3 w-3" />
            </button>
          </div>
        )}

        {cliOpen && (
          <CliDrawer
            logs={logs}
            onRun={runCommand}
            onClear={() => setLogs([])}
            onClose={() => setCliOpen(false)}
          />
        )}

        {toast && (
          <div className="panel-in pointer-events-none absolute bottom-14 left-1/2 z-20 -translate-x-1/2 rounded-full border border-[#d8b87c]/35 bg-[#0f1218]/92 px-3.5 py-1.5 text-[11.5px] text-[#f2e2c2] shadow-xl backdrop-blur-md">
            {toast}
          </div>
        )}
      </main>

      {/* Desktop Inspector */}
      {!zen && panelOpen && (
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

      {/* Mobile Bottom Sheet */}
      {!zen && mobilePanelOpen && (
        <div
          className="fixed inset-0 z-30 flex items-end bg-black/50 backdrop-blur-[2px] lg:hidden"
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
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
    </div>
  );
}

export function App() {
  const [controller, setController] = useState<EyeController | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    ensureWasmReady()
      .then(() => {
        if (mounted) setController(new EyeController(1977));
      })
      .catch((err) => {
        if (mounted) setError(String(err));
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (error) {
    return (
      <div className="flex h-dvh w-screen items-center justify-center bg-[#060709] p-6 text-center text-rose-300">
        <div>
          <div className="font-mono-raw text-xs uppercase tracking-widest">WASM Init Error</div>
          <p className="mt-2 max-w-md text-sm text-white/70">{error}</p>
        </div>
      </div>
    );
  }

  if (!controller) {
    return (
      <div className="flex h-dvh w-screen items-center justify-center bg-[#060709]">
        <div className="font-mono-raw text-[11px] uppercase tracking-[0.25em] text-[#d8b87c]/70">
          UNCANNY EYE · LOADING RUST/WASM…
        </div>
      </div>
    );
  }

  return <EyeStudio controller={controller} />;
}

export default App;
