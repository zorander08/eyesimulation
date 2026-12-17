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
import { CliDrawer } from './components/CliDrawer';
import { EyeCanvas, type EyeCanvasHandle } from './components/EyeCanvas';
import { HelpModal } from './components/HelpModal';
import { Inspector } from './components/Inspector';
import { ANATOMIES, EMOTIONS, RENDER_MODES } from './eye/catalog';
import type {
  CustomSkinPreset,
  ExportKind,
  EyeConfig,
  EyeTelemetry,
  InspectorTab,
  LogEntry,
  UserPreset,
} from './eye/types';
import { ensureWasmReady, EyeBridge } from './wasm/bridge';

function downloadFile(name: string, content: BlobPart, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 800);
}

function EyeStudio({ bridge }: { bridge: EyeBridge }) {
  const canvasHandleRef = useRef<EyeCanvasHandle>(null);
  const saveTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const logIdRef = useRef(1);

  const [config, setConfig] = useState<EyeConfig>(() => bridge.getConfig());
  const [telemetry, setTelemetry] = useState<EyeTelemetry>(() => bridge.getTelemetry());
  const [userPresets, setUserPresets] = useState<UserPreset[]>(() => bridge.getUserPresets());
  const [customSkins, setCustomSkins] = useState<CustomSkinPreset[]>(() => bridge.getCustomSkins());
  const [tab, setTab] = useState<InspectorTab>('overview');
  const [panelOpen, setPanelOpen] = useState(true);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [zen, setZen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [apiOpen, setApiOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [cliOpen, setCliOpen] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([
    { id: 0, kind: 'sys', text: 'UNCANNY EYE v4.0 · Rust/WASM ядро готово. Введите help для списка команд.' },
  ]);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  useEffect(() => {
    const unsub = bridge.subscribe((ev) => {
      if (ev.type === 'config') {
        setConfig(ev.config);
        if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = window.setTimeout(() => bridge.saveToStorage(), 240);
      } else {
        setLogs((prev) => [...prev.slice(-60), { id: logIdRef.current++, kind: ev.kind, text: ev.text }]);
      }
    });
    const detach = bridge.attachAgentBridge(() => setUserPresets(bridge.getUserPresets()));
    return () => {
      unsub();
      detach();
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [bridge]);

  const handleExport = useCallback(
    (kind: ExportKind) => {
      const cfg = bridge.getConfig();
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
        downloadFile(`uncanny-eye-${cfg.anatomy}.ans`, bridge.engine.export_ansi('truecolor'));
        notify('Экспортирован ANSI 24-bit (.ans)');
      } else if (kind === 'ansi256') {
        downloadFile(`uncanny-eye-${cfg.anatomy}-256.ans`, bridge.engine.export_ansi('ansi256'));
        notify('Экспортирован ANSI-256 (.ans)');
      } else if (kind === 'text') {
        downloadFile(`uncanny-eye-${cfg.anatomy}.txt`, bridge.engine.export_text());
        notify('Экспортирован текст (.txt)');
      } else if (kind === 'copy') {
        navigator.clipboard
          ?.writeText(bridge.engine.export_ansi(cfg.colorMode))
          .then(() => notify('ANSI-кадр скопирован в буфер'))
          .catch(() => notify('Нет доступа к буферу обмена'));
      }
    },
    [bridge, notify],
  );

  const runCommand = useCallback(
    (raw: string) => {
      const res = bridge.executeCommand(raw);
      if (res.action === 'api') {
        setCliOpen(false);
        setApiOpen(true);
      } else if (res.action === 'clear') {
        setLogs([]);
      } else if (res.action === 'fullscreen') {
        document.documentElement.requestFullscreen?.().catch(() => undefined);
      } else if (res.action === 'snapshot') handleExport('png');
      else if (res.action === 'ansi') handleExport('ansi');
      else if (res.action === 'ansi256') handleExport('ansi256');
      else if (res.action === 'text') handleExport('text');
      else if (res.action === 'copy') handleExport('copy');
    },
    [bridge, handleExport],
  );

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      bridge.engine.set_paused(next);
      return next;
    });
  }, [bridge]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        bridge.setPreview(null);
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

      const dirs: Record<string, [number, number]> = {
        ArrowLeft: [-0.62, 0],
        ArrowRight: [0.62, 0],
        ArrowUp: [0, -0.38],
        ArrowDown: [0, 0.38],
      };
      if (dirs[e.key]) {
        e.preventDefault();
        const [y, p] = dirs[e.key];
        bridge.engine.look_at(y, p, 1.9, false);
      } else if (e.key === ' ') {
        e.preventDefault();
        bridge.engine.blink(1, 1, false);
      } else if (e.key === '1') {
        bridge.setAnatomy('entity');
      } else if (e.key === '2') {
        bridge.setAnatomy('masculine');
      } else if (e.key === '3') {
        bridge.setAnatomy('feminine');
      } else if (e.key === 'p' || e.key === 'P') {
        bridge.togglePixelMode();
      } else if (e.key === 'h' || e.key === 'H') {
        setZen((v) => !v);
      } else if (e.key === '/') {
        e.preventDefault();
        setCliOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [apiOpen, bridge, cliOpen, helpOpen, mobilePanelOpen, zen]);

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
          bridge={bridge}
          onTelemetry={setTelemetry}
          className="h-full w-full"
        />

        {/* Top-left identity & live status pill (best-eye) */}
        {!zen && (
          <div className="pointer-events-none absolute left-3.5 top-3.5 flex items-center gap-3 sm:left-5 sm:top-5">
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
              <span className="hidden h-3 w-px bg-white/12 md:block" />
              <span className="hidden max-w-[180px] truncate text-[11px] text-white/48 md:block">
                {paused ? 'на паузе' : telemetry.activity}
              </span>
            </div>
          </div>
        )}

        {/* Top-right stage actions (best-eye) */}
        <div className="absolute right-3.5 top-3.5 flex items-center gap-1.5 sm:right-5 sm:top-5">
          {!zen && (
            <>
              <div className="hidden items-center rounded-lg border border-white/[0.08] bg-[#0b0d12]/70 p-0.5 backdrop-blur-md sm:flex">
                <button
                  type="button"
                  onClick={() => bridge.togglePixelMode(false)}
                  className={`rounded-md px-2.5 py-1 font-mono-raw text-[10.5px] font-medium transition-all ${
                    !isPixel ? 'bg-white/[0.13] text-[#f4efe6]' : 'text-white/45 hover:text-white/80'
                  }`}
                >
                  ASCII
                </button>
                <button
                  type="button"
                  onClick={() => bridge.togglePixelMode(true)}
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
              <button type="button" onClick={() => setApiOpen(true)} title="API для AI-агента и экспорт" aria-label="API" className={`${hudBtn} hidden w-8 px-0 sm:flex`}>
                <Code2 className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => setHelpOpen(true)} title="Справка и горячие клавиши" aria-label="Справка" className={`${hudBtn} hidden w-8 px-0 sm:flex`}>
                <HelpCircle className="h-3.5 w-3.5" />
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
              <button
                type="button"
                onClick={() => setMobilePanelOpen(true)}
                aria-label="Открыть настройки"
                className={`${hudBtn} lg:hidden`}
              >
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
              onClick={() => bridge.togglePixelMode(false)}
              className={`rounded-md px-2.5 py-1 font-mono-raw text-[10px] font-medium transition-all ${
                !isPixel ? 'bg-white/[0.13] text-[#f4efe6]' : 'text-white/45'
              }`}
            >
              ASCII
            </button>
            <button
              type="button"
              onClick={() => bridge.togglePixelMode(true)}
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
            <span className="text-white/55">{activeAnatomy.label}</span>
            <span>·</span>
            <span>{activeEmotion.label}</span>
            <span>·</span>
            <span>{activeRender.label}</span>
            <span>·</span>
            <span>{Math.round(telemetry.fps)} fps</span>
            {isZoomed && (
              <button
                type="button"
                onClick={() => bridge.setConfig({ zoom: 1 })}
                className="pointer-events-auto ml-1 flex items-center gap-1 rounded-md border border-white/10 bg-black/40 px-1.5 py-0.5 text-[10px] text-white/60 hover:text-white"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                {config.zoom.toFixed(2)}×
              </button>
            )}
          </div>
        )}

        {/* Quiet bottom-right blink & CLI console trigger */}
        {!zen && (
          <div className="absolute bottom-4 right-4 flex items-center gap-1.5 sm:bottom-5 sm:right-5">
            <button
              type="button"
              onClick={() => bridge.engine.blink(1, 1, false)}
              title="Моргнуть (Space)"
              className={`${hudBtn} h-7 px-2 text-[11px] text-white/55`}
            >
              <Eye className="h-3 w-3" />
              <span className="hidden sm:inline">Моргнуть</span>
            </button>
            <button
              type="button"
              onClick={() => setCliOpen((v) => !v)}
              title="Консоль команд (/)"
              aria-label="Консоль команд"
              className={`${hudBtn} h-7 w-7 px-0 ${cliOpen ? 'border-[#d8b87c]/50 text-[#d8b87c]' : 'text-white/55'}`}
            >
              <Terminal className="h-3 w-3" />
            </button>
          </div>
        )}

        {!zen && cliOpen && (
          <CliDrawer
            logs={logs}
            onRun={runCommand}
            onTyping={(len) => bridge.engine.notice_typing(len)}
            onClose={() => setCliOpen(false)}
          />
        )}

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
            bridge={bridge}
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
            onExport={handleExport}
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
              bridge={bridge}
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
              onExport={handleExport}
              onCloseMobile={() => setMobilePanelOpen(false)}
              onNotify={notify}
            />
          </div>
        </div>
      )}

      {apiOpen && <ApiModal bridge={bridge} onExport={handleExport} onClose={() => setApiOpen(false)} />}
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
    </div>
  );
}

export function App() {
  const [bridge, setBridge] = useState<EyeBridge | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    ensureWasmReady()
      .then(() => {
        if (alive) setBridge(new EyeBridge());
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      alive = false;
    };
  }, []);

  if (error) {
    return (
      <div className="flex h-dvh w-screen items-center justify-center bg-[#060709] p-6 text-center">
        <div className="max-w-md space-y-2 rounded-2xl border border-red-400/30 bg-red-500/10 p-5">
          <div className="font-mono-raw text-[11px] uppercase tracking-[0.16em] text-red-300">
            WASM Init Error
          </div>
          <p className="text-[12.5px] text-white/75">{error}</p>
        </div>
      </div>
    );
  }

  if (!bridge) {
    return (
      <div className="flex h-dvh w-screen items-center justify-center bg-[#060709]">
        <div className="flex items-center gap-2.5 rounded-full border border-white/[0.08] bg-[#0b0d12] px-4 py-2 font-mono-raw text-[11px] tracking-[0.18em] text-[#d8b87c]">
          <span className="pulse-live h-2 w-2 rounded-full bg-[#d8b87c]" />
          <span>LOADING RUST / WASM…</span>
        </div>
      </div>
    );
  }

  return <EyeStudio bridge={bridge} />;
}

export default App;
