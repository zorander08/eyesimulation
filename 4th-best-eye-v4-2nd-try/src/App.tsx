import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Code2,
  Eye,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react';
import { ApiModal } from './components/ApiModal';
import { CliDrawer } from './components/CliDrawer';
import { EyeCanvas, type EyeCanvasHandle } from './components/EyeCanvas';
import { Inspector } from './components/Inspector';
import { ANATOMIES, EMOTIONS, RENDER_MODES } from './wasm/catalog';
import { EyeController, loadSavedConfig, saveConfig } from './wasm/controller';
import type {
  CustomSkinPreset,
  ExportKind,
  EyeConfig,
  EyePreset,
  EyeTelemetry,
  InspectorTab,
  LogEntry,
} from './wasm/types';

function downloadFile(name: string, content: BlobPart, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 800);
}

export function App() {
  const controllerRef = useRef<EyeController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new EyeController(loadSavedConfig() ?? undefined);
  }
  const controller = controllerRef.current;

  const canvasHandleRef = useRef<EyeCanvasHandle>(null);
  const saveTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const logIdRef = useRef(1);

  const [config, setConfig] = useState<EyeConfig>(() => controller.getConfig());
  const [telemetry, setTelemetry] = useState<EyeTelemetry>(() => controller.getTelemetry());
  const [userPresets, setUserPresets] = useState<EyePreset[]>(() => controller.getUserPresets());
  const [customSkins, setCustomSkins] = useState<CustomSkinPreset[]>(() => controller.getCustomSkins());
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [tab, setTab] = useState<InspectorTab>('overview');
  const [panelOpen, setPanelOpen] = useState(true);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [zen, setZen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [apiOpen, setApiOpen] = useState(false);
  const [cliOpen, setCliOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const appendLog = useCallback((kind: LogEntry['kind'], text: string) => {
    if (!text) return;
    setLogs((prev) => [...prev.slice(-80), { id: logIdRef.current++, kind, text }]);
  }, []);

  useEffect(() => {
    const unsub = controller.subscribe((ev) => {
      if (ev.type === 'configChange') {
        setConfig(ev.config);
        if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = window.setTimeout(() => saveConfig(ev.config), 240);
      } else if (ev.type === 'log') {
        appendLog(ev.kind, ev.text);
      } else if (ev.type === 'presetsChange') {
        setUserPresets(ev.presets);
      } else if (ev.type === 'customSkinsChange') {
        setCustomSkins(ev.skins);
      }
    });
    const detach = controller.attachAgentBridge();
    return () => {
      unsub();
      detach();
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [appendLog, controller]);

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
            downloadFile(`uncanny-eye-${cfg.anatomy}-${cfg.emotion}-${cfg.renderMode}.png`, blob, 'image/png');
            notify('Снимок PNG сохранён');
          }
        });
      } else if (kind === 'ansi') {
        downloadFile(`uncanny-eye-${cfg.anatomy}.ans`, controller.exportANSI('truecolor'));
        notify('Экспортирован ANSI 24-bit (.ans)');
      } else if (kind === 'ansi256') {
        downloadFile(`uncanny-eye-${cfg.anatomy}-256.ans`, controller.exportANSI('ansi256'));
        notify('Экспортирован ANSI-256 (.ans)');
      } else if (kind === 'text') {
        downloadFile(`uncanny-eye-${cfg.anatomy}.txt`, controller.exportText());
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
      appendLog('input', raw);
      const res = controller.executeCommand(raw);
      if (res.action === 'clear') {
        setLogs([]);
        return;
      }
      if (res.message) appendLog(res.ok ? 'eye' : 'error', res.message);
      if (res.action === 'api') setApiOpen(true);
      else if (res.action === 'fullscreen') document.documentElement.requestFullscreen?.().catch(() => undefined);
      else if (res.action === 'snapshot') handleExport('png');
      else if (res.action === 'ansi') handleExport('ansi');
      else if (res.action === 'ansi256') handleExport('ansi256');
      else if (res.action === 'text') handleExport('text');
      else if (res.action === 'copy') handleExport('copy');
      else if (res.action === 'tab' && res.tab) setTab(res.tab);
      setPaused(controller.isPaused());
    },
    [appendLog, controller, handleExport],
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
        else if (cliOpen) setCliOpen(false);
        else if (zen) setZen(false);
        else if (mobilePanelOpen) setMobilePanelOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'ArrowLeft') { e.preventDefault(); controller.lookAt(-0.62, 0, { duration: 1.9 }); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); controller.lookAt(0.62, 0, { duration: 1.9 }); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); controller.lookAt(0, -0.38, { duration: 1.9 }); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); controller.lookAt(0, 0.38, { duration: 1.9 }); }
      else if (e.key === ' ') { e.preventDefault(); controller.blink(); }
      else if (e.key === '1') controller.setAnatomy('entity');
      else if (e.key === '2') controller.setAnatomy('masculine');
      else if (e.key === '3') controller.setAnatomy('feminine');
      else if (e.key === 'p' || e.key === 'P') controller.togglePixelMode();
      else if (e.key === 'h' || e.key === 'H') setZen((v) => !v);
      else if (e.key === '/' || e.key === '`') { e.preventDefault(); setCliOpen((v) => !v); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [apiOpen, cliOpen, controller, mobilePanelOpen, zen]);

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
        <EyeCanvas ref={canvasHandleRef} controller={controller} onTelemetry={setTelemetry} className="h-full w-full" />

        {/* Subtle top-left identity & live status (best-eye v1 pill) */}
        {!zen && (
          <div className="pointer-events-none absolute left-3.5 top-3.5 flex items-center gap-2.5 sm:left-5 sm:top-5">
            <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/[0.075] bg-[#0b0d12]/68 px-3 py-1.5 backdrop-blur-md sm:gap-2.5 sm:px-3.5">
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
              <span className="hidden rounded bg-[#d8b87c]/15 px-1.5 py-0.5 font-mono-raw text-[8.5px] font-medium text-[#e6c992] sm:inline">
                RUST
              </span>
              <span className="hidden h-3 w-px bg-white/12 md:block" />
              <span className="hidden max-w-[190px] truncate text-[11px] text-white/48 md:block">
                {paused ? 'на паузе' : telemetry.activity}
              </span>
            </div>
          </div>
        )}

        {/* Minimal top-right stage actions */}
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
              <button type="button" onClick={() => handleExport('png')} title="Сохранить снимок PNG" aria-label="Снимок PNG" className={`${hudBtn} hidden w-8 px-0 sm:flex`}>
                <Camera className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => setApiOpen(true)} title="API и экспорт" aria-label="API и экспорт" className={`${hudBtn} hidden w-8 px-0 sm:flex`}>
                <Code2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setZen((v) => !v)}
            title={zen ? 'Показать интерфейс (H)' : 'Чистый экран (H)'}
            aria-label={zen ? 'Показать интерфейс' : 'Чистый экран'}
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
                aria-label={panelOpen ? 'Свернуть панель' : 'Открыть панель'}
                className={`${hudBtn} hidden w-8 px-0 lg:flex`}
              >
                {panelOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
              </button>
              <button type="button" onClick={() => setMobilePanelOpen(true)} aria-label="Открыть настройки" className={`${hudBtn} lg:hidden`}>
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#d8b87c]" />
                <span>Панель</span>
              </button>
            </>
          )}
        </div>

        {/* Mobile bottom-left ASCII / Pixel toggle */}
        {!zen && (
          <div className="absolute bottom-4 left-3.5 flex items-center rounded-lg border border-white/[0.08] bg-[#0b0d12]/72 p-0.5 backdrop-blur-md sm:hidden">
            <button
              type="button"
              onClick={() => controller.togglePixelMode(false)}
              className={`rounded-md px-2.5 py-1 font-mono-raw text-[10px] font-medium transition-all ${
                !isPixel ? 'bg-white/[0.13] text-[#f4efe6]' : 'text-white/45'
              }`}
            >
              ASCII
            </button>
            <button
              type="button"
              onClick={() => controller.togglePixelMode(true)}
              className={`rounded-md px-2.5 py-1 font-mono-raw text-[10px] font-medium transition-all ${
                isPixel ? 'bg-[#d8b87c] text-[#141009]' : 'text-white/45'
              }`}
            >
              PIXEL
            </button>
          </div>
        )}

        {/* Quiet bottom-left status readout */}
        {!zen && (
          <div className="pointer-events-none absolute bottom-4 left-4 hidden items-center gap-2 font-mono-raw text-[10.5px] text-white/35 sm:bottom-5 sm:left-5 sm:flex">
            <span className="text-white/58">{activeAnatomy.label}</span>
            <span>·</span>
            <span>{activeEmotion.label}</span>
            <span>·</span>
            <span>{activeRender.label}</span>
            {telemetry.fps > 0 && (
              <>
                <span>·</span>
                <span>{telemetry.fps} FPS</span>
              </>
            )}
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

        {/* Bottom-right quick blink & CLI drawer toggle */}
        {!zen && (
          <div className="absolute bottom-4 right-4 flex items-center gap-1.5 sm:bottom-5 sm:right-5">
            <button type="button" onClick={() => controller.blink()} title="Моргнуть (Space)" className={`${hudBtn} h-7 px-2 text-[11px] text-white/55`}>
              <Eye className="h-3 w-3" />
              <span className="hidden sm:inline">Моргнуть</span>
            </button>
            <button
              type="button"
              onClick={() => setCliOpen((v) => !v)}
              title="Консоль (/)"
              aria-label="Консоль"
              className={`${hudBtn} h-7 w-7 px-0 ${cliOpen ? 'border-[#d8b87c]/55 text-[#d8b87c]' : 'text-white/55'}`}
            >
              <Terminal className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Interactive CLI drawer (3d-best-eye UX in best-eye visual style) */}
        {!zen && cliOpen && (
          <CliDrawer
            logs={logs}
            onRun={runCommand}
            onTyping={(len) => controller.noticeTyping(len)}
            onClose={() => setCliOpen(false)}
          />
        )}

        {/* Toast notification */}
        {toast && (
          <div className="panel-in pointer-events-none absolute bottom-14 left-1/2 z-30 -translate-x-1/2 rounded-full border border-[#d8b87c]/35 bg-[#0f1218]/92 px-3.5 py-1.5 text-[11.5px] text-[#f2e2c2] shadow-xl backdrop-blur-md">
            {toast}
          </div>
        )}
      </main>

      {/* ======================== DESKTOP INSPECTOR ======================== */}
      {!zen && panelOpen && (
        <div className="hidden h-full shrink-0 lg:block">
          <Inspector
            controller={controller}
            config={config}
            telemetry={telemetry}
            tab={tab}
            onTabChange={setTab}
            userPresets={userPresets}
            customSkins={customSkins}
            paused={paused}
            onTogglePause={togglePause}
            onOpenApi={() => setApiOpen(true)}
            onNotify={notify}
          />
        </div>
      )}

      {/* ======================== MOBILE BOTTOM SHEET ======================== */}
      {!zen && mobilePanelOpen && (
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
              customSkins={customSkins}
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

      {/* ======================== API & EXPORT MODAL ======================== */}
      {apiOpen && <ApiModal controller={controller} onExport={handleExport} onClose={() => setApiOpen(false)} />}
    </div>
  );
}

export default App;
