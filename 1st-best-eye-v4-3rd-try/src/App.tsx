import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Code2,
  Eye,
  FileSearch,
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
import { AuditModal } from './components/AuditModal';
import { CliDrawer } from './components/CliDrawer';
import { EyeCanvas, type EyeCanvasHandle } from './components/EyeCanvas';
import { HelpModal } from './components/HelpModal';
import { Inspector } from './components/Inspector';
import {
  ANATOMIES,
  EMOTIONS,
  EyeController,
  loadSavedConfig,
  RENDER_MODES,
  type CustomSkinPreset,
  type ExportKind,
  type EyeConfig,
  type EyePreset,
  type EyeTelemetry,
  type InspectorTab,
  type LogEntry,
} from './eye';

function downloadFile(name: string, content: BlobPart, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 800);
}

function StudioShell({ controller }: { controller: EyeController }) {
  const canvasHandleRef = useRef<EyeCanvasHandle>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [config, setConfig] = useState<EyeConfig>(() => controller.getConfig());
  const [telemetry, setTelemetry] = useState<EyeTelemetry>(() => controller.getTelemetry());
  const [logs, setLogs] = useState<LogEntry[]>(() => controller.getLogs());
  const [userPresets, setUserPresets] = useState<EyePreset[]>(() => controller.getUserPresets());
  const [customSkins, setCustomSkins] = useState<CustomSkinPreset[]>(() => controller.getCustomSkins());
  const [tab, setTab] = useState<InspectorTab>('overview');
  const [panelOpen, setPanelOpen] = useState(true);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [zen, setZen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [apiOpen, setApiOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [cliOpen, setCliOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  useEffect(() => {
    const unsub = controller.subscribe((ev) => {
      if (ev.type === 'config') setConfig(ev.config);
      else if (ev.type === 'log') setLogs(ev.logs);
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
    setPaused((prev) => {
      const next = !prev;
      controller.setPaused(next);
      return next;
    });
  }, [controller]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        controller.setPreview(null);
        if (auditOpen) setAuditOpen(false);
        else if (helpOpen) setHelpOpen(false);
        else if (apiOpen) setApiOpen(false);
        else if (cliOpen) setCliOpen(false);
        else if (zen) setZen(false);
        else if (mobilePanelOpen) setMobilePanelOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // Layout-independent `e.code` shortcuts (works in RU & EN — merged from `180-frames-best-eye`)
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
      } else if (e.code === 'KeyA') {
        setAuditOpen((v) => !v);
      } else if (e.code === 'Slash' || e.code === 'Backquote') {
        e.preventDefault();
        setCliOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [apiOpen, auditOpen, cliOpen, controller, helpOpen, mobilePanelOpen, zen]);

  const activeAnatomy = ANATOMIES[config.anatomy];
  const activeEmotion = EMOTIONS[config.emotion];
  const activeRender = RENDER_MODES[config.renderMode];
  const isPixel = config.renderMode === 'pixel';
  const isZoomed = Math.abs(config.zoom - 1) > 0.03;

  const hudBtn =
    'flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0b0d12]/70 px-2.5 text-[11.5px] text-white/65 backdrop-blur-md transition-all hover:border-white/20 hover:bg-[#13161e]/85 hover:text-white';

  return (
    <div className="relative flex h-dvh w-screen overflow-hidden bg-[#060709]">
      <main className="relative min-w-0 flex-1">
        <EyeCanvas ref={canvasHandleRef} controller={controller} onTelemetry={setTelemetry} className="h-full w-full" />

        {/* Top-left identity pill */}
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
              <span className="hidden rounded bg-[#d8b87c]/14 px-1.5 py-0.5 font-mono-raw text-[9px] text-[#e6c992] sm:inline">
                RUST
              </span>
              <span className="hidden h-3 w-px bg-white/12 md:block" />
              <span className="hidden max-w-[200px] truncate text-[11px] text-white/48 md:block">
                {paused ? 'на паузе' : telemetry.activity}
              </span>
            </div>
          </div>
        )}

        {/* Top-right stage actions */}
        <div className="absolute right-3.5 top-3.5 flex items-center gap-1.5 sm:right-5 sm:top-5">
          {!zen && (
            <>
              {/* Quick anatomy switcher (merged from 3d-best-eye-v4-2nd-try, shown when stage is wide enough) */}
              <div className={`hidden items-center rounded-full border border-white/[0.08] bg-[#0b0d12]/70 p-0.5 backdrop-blur-md ${panelOpen ? '2xl:flex' : 'xl:flex'}`}>
                {(['entity', 'masculine', 'feminine'] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => controller.setAnatomy(id)}
                    className={`rounded-full px-2.5 py-1 text-[10.5px] font-medium transition-all ${
                      config.anatomy === id ? 'bg-[#d8b87c] text-[#141009]' : 'text-white/50 hover:text-white/85'
                    }`}
                  >
                    {ANATOMIES[id].label}
                  </button>
                ))}
              </div>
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
              <button type="button" onClick={() => handleExport('png')} title="Сохранить PNG" aria-label="Сохранить PNG" className={`${hudBtn} hidden w-8 px-0 sm:flex`}>
                <Camera className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setAuditOpen(true)}
                title="Аудит репозитория и бенчмарки 180 FPS (A)"
                className={`${hudBtn} border-[#d8b87c]/30 text-[#f0d5a0] hover:border-[#d8b87c]/60`}
              >
                <FileSearch className="h-3.5 w-3.5" />
                <span className="hidden text-[11px] sm:inline">Аудит</span>
              </button>
              <button type="button" onClick={() => setApiOpen(true)} title="API и экспорт" aria-label="API и экспорт" className={`${hudBtn} hidden w-8 px-0 sm:flex`}>
                <Code2 className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => setHelpOpen(true)} title="Справка и клавиши" aria-label="Справка и клавиши" className={`${hudBtn} hidden w-8 px-0 sm:flex`}>
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setZen((v) => !v)}
            title={zen ? 'Показать интерфейс (H)' : 'Чистый экран (H)'}
            aria-label="Чистый экран"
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
                aria-label="Переключить панель"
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

        {/* Bottom-left status readout */}
        {!zen && !cliOpen && (
          <div className="pointer-events-none absolute bottom-4 left-4 hidden items-center gap-2 font-mono-raw text-[10.5px] text-white/35 sm:bottom-5 sm:left-5 sm:flex">
            <span className="text-white/55">{activeAnatomy.label}</span>
            <span>·</span>
            <span>{activeEmotion.label}</span>
            <span>·</span>
            <span>{activeRender.label}</span>
            <span>·</span>
            <span className="text-white/50">{telemetry.fps} Hz</span>
            {telemetry.procFps > 0 && (
              <span className={telemetry.procFps >= 180 ? 'text-emerald-300/70' : 'text-[#d8b87c]/70'}>
                (ядро {telemetry.procFps} fps · {telemetry.frameMs.toFixed(1)}ms)
              </span>
            )}
            {isZoomed && (
              <button
                type="button"
                onClick={() => controller.setConfig({ zoom: 1 })}
                className="pointer-events-auto ml-1 flex items-center gap-1 rounded-md border border-white/10 bg-black/40 px-1.5 py-0.5 text-[10px] text-white/60 hover:text-white"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                {config.zoom.toFixed(2)}×
              </button>
            )}
          </div>
        )}

        {/* Mobile bottom-left ASCII/Pixel toggle */}
        {!zen && !cliOpen && (
          <div className="absolute bottom-4 left-3.5 flex items-center rounded-lg border border-white/[0.08] bg-[#0b0d12]/72 p-0.5 backdrop-blur-md sm:hidden">
            <button type="button" onClick={() => controller.togglePixelMode(false)} className={`rounded-md px-2.5 py-1 font-mono-raw text-[10px] font-medium ${!isPixel ? 'bg-white/[0.13] text-[#f4efe6]' : 'text-white/45'}`}>
              ASCII
            </button>
            <button type="button" onClick={() => controller.togglePixelMode(true)} className={`rounded-md px-2.5 py-1 font-mono-raw text-[10px] font-medium ${isPixel ? 'bg-[#d8b87c] text-[#141009]' : 'text-white/45'}`}>
              PIXEL
            </button>
          </div>
        )}

        {/* Bottom-right quick blink & CLI drawer trigger */}
        {!zen && !cliOpen && (
          <div className="absolute bottom-4 right-4 flex items-center gap-1.5 sm:bottom-5 sm:right-5">
            <button type="button" onClick={() => controller.blink()} title="Моргнуть (Space)" className={`${hudBtn} h-7 px-2 text-[11px] text-white/55`}>
              <Eye className="h-3 w-3" />
              <span className="hidden sm:inline">Моргнуть</span>
            </button>
            <button type="button" onClick={() => setCliOpen(true)} title="Консоль CLI (/)" aria-label="Консоль CLI" className={`${hudBtn} h-7 w-7 px-0 text-white/55`}>
              <Terminal className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Interactive CLI Drawer (merged from 3d-best-eye, styled in best-eye theme) */}
        {cliOpen && !zen && (
          <CliDrawer
            logs={logs}
            onRun={runCommand}
            onTyping={(len) => controller.noticeTyping(len)}
            onClose={() => setCliOpen(false)}
          />
        )}

        {toast && (
          <div className="panel-in pointer-events-none absolute bottom-14 left-1/2 z-30 -translate-x-1/2 rounded-full border border-[#d8b87c]/35 bg-[#0f1218]/92 px-3.5 py-1.5 text-[11.5px] text-[#f2e2c2] shadow-xl backdrop-blur-md">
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

      {/* Mobile bottom sheet */}
      {!zen && mobilePanelOpen && (
        <div className="fixed inset-0 z-30 flex items-end bg-black/45 backdrop-blur-[2px] lg:hidden" onClick={() => setMobilePanelOpen(false)}>
          <div className="modal-in h-[70dvh] w-full overflow-hidden rounded-t-2xl border-t border-white/[0.12] shadow-2xl" onClick={(e) => e.stopPropagation()}>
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
      {auditOpen && <AuditModal controller={controller} onClose={() => setAuditOpen(false)} onNotify={notify} />}
    </div>
  );
}

export function App() {
  const [controller, setController] = useState<EyeController | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      })
      .catch((err) => {
        if (active) setError(String(err));
      });
    return () => {
      active = false;
      created?.dispose();
    };
  }, []);

  if (error) {
    return (
      <div className="flex h-dvh w-screen items-center justify-center bg-[#060709] p-6 text-center">
        <div className="max-w-md rounded-2xl border border-red-400/30 bg-[#0d1016] p-6">
          <div className="font-mono-raw text-[11px] uppercase tracking-widest text-red-300">WASM INIT ERROR</div>
          <p className="mt-2 text-[13px] text-white/70">{error}</p>
        </div>
      </div>
    );
  }

  if (!controller) {
    return (
      <div className="flex h-dvh w-screen items-center justify-center bg-[#060709]">
        <div className="flex items-center gap-2.5 rounded-full border border-white/[0.08] bg-[#0b0d12] px-4 py-2 font-mono-raw text-[11px] tracking-[0.18em] text-[#e6c992]">
          <span className="pulse-live h-2 w-2 rounded-full bg-[#d8b87c]" />
          UNCANNY EYE · LOADING RUST/WASM
        </div>
      </div>
    );
  }

  return <StudioShell controller={controller} />;
}

export default App;
