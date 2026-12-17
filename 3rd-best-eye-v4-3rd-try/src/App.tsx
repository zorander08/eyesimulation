import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  Code2,
  Eye,
  Gauge,
  HelpCircle,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Terminal,
  Zap,
} from 'lucide-react';
import { ApiModal } from './components/ApiModal';
import { BenchModal } from './components/BenchModal';
import { CliDrawer } from './components/CliDrawer';
import { EyeCanvas, type EyeCanvasHandle } from './components/EyeCanvas';
import { HelpModal } from './components/HelpModal';
import { Inspector } from './components/Inspector';
import { Modal } from './components/Modal';
import {
  ANATOMIES,
  EMOTIONS,
  EyeController,
  loadSavedConfig,
  RENDER_MODES,
  WASM_BYTES_LEN,
  WASM_VERSION,
  type AnatomyId,
  type CustomSkinPreset,
  type ExportKind,
  type EyeConfig,
  type EyePreset,
  type EyeTelemetry,
  type InspectorTab,
  type LogEntry,
} from '@/eye';

function downloadFile(name: string, content: BlobPart, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

const ANATOMY_ORDER: AnatomyId[] = ['entity', 'masculine', 'feminine'];
const HUD_BTN =
  'flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-white/[0.08] bg-[#0b0d12]/78 px-2.5 text-[11.5px] text-white/65 backdrop-blur-md transition-all hover:border-white/20 hover:bg-[#13161e]/90 hover:text-white';

export default function App() {
  const canvasHandleRef = useRef<EyeCanvasHandle>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [controller, setController] = useState<EyeController | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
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
  const [cliOpen, setCliOpen] = useState(false);
  const [apiOpen, setApiOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [benchOpen, setBenchOpen] = useState(false);
  const [useAtlas, setUseAtlas] = useState(true);
  const [auto180Hz, setAuto180Hz] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Boot the single Rust/WASM engine. The embedded blob is compiled once per document.
  useEffect(() => {
    let cancelled = false;
    let created: EyeController | null = null;
    EyeController.create(loadSavedConfig() ?? undefined)
      .then((ctrl) => {
        if (cancelled) {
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
        setPaused(ctrl.isPaused());
      })
      .catch((error: unknown) => {
        if (!cancelled) setBootError(error instanceof Error ? error.message : String(error));
      });
    return () => {
      cancelled = true;
      if (created) created.dispose();
    };
  }, []);

  // Subscribe to controller state and expose the agent facade for as long as the controller lives.
  useEffect(() => {
    if (!controller) return;
    const unsubscribe = controller.subscribe((event) => {
      if (event.type === 'config') setConfig({ ...event.config });
      else setLogs([...event.logs]);
    });
    const detachAgentBridge = controller.attachAgentBridge();
    return () => {
      unsubscribe();
      detachAgentBridge();
    };
  }, [controller]);

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const handleExport = useCallback(
    (kind: ExportKind) => {
      if (!controller) return;
      const cfg = controller.getConfig();
      const base = `uncanny-eye-v${WASM_VERSION}-${cfg.anatomy}`;
      if (kind === 'json') {
        downloadFile(`${base}.json`, JSON.stringify(cfg, null, 2), 'application/json');
        notify('Конфигурация JSON сохранена');
        return;
      }
      if (kind === 'png') {
        const canvas = canvasHandleRef.current?.canvas;
        if (!canvas) {
          notify('Холст ещё не готов');
          return;
        }
        canvas.toBlob((blob) => {
          if (!blob) {
            notify('Не удалось создать PNG');
            return;
          }
          downloadFile(`${base}-${cfg.renderMode}.png`, blob, 'image/png');
          notify('Снимок PNG сохранён');
        }, 'image/png');
        return;
      }
      if (kind === 'ansi') {
        downloadFile(`${base}.ans`, controller.exportANSI('truecolor'));
        notify('Экспортирован ANSI 24-bit (.ans)');
      } else if (kind === 'ansi256') {
        downloadFile(`${base}-256.ans`, controller.exportANSI('ansi256'));
        notify('Экспортирован ANSI-256 (.ans)');
      } else if (kind === 'text') {
        downloadFile(`${base}.txt`, controller.exportText());
        notify('Экспортирован текст (.txt)');
      } else if (kind === 'copy') {
        void copyToClipboard(controller.exportANSI(cfg.colorMode)).then((ok) => {
          notify(ok ? 'ANSI-кадр скопирован в буфер' : 'Нет доступа к буферу обмена');
        });
      }
    },
    [controller, notify],
  );

  const runCommand = useCallback(
    (raw: string) => {
      if (!controller) return;
      const cmd = raw.trim().toLowerCase();

      // UI-level commands that are not part of the Rust engine command grammar.
      if (cmd === 'export ansi256' || cmd === 'ansi256' || cmd === 'save ansi256') {
        controller.log(raw.trim(), 'input');
        controller.log('Экспорт ANSI 256…', 'eye');
        handleExport('ansi256');
        return;
      }
      if (cmd === 'export json' || cmd === 'json' || cmd === 'save json') {
        controller.log(raw.trim(), 'input');
        controller.log('Экспорт JSON…', 'eye');
        handleExport('json');
        return;
      }
      if (cmd === 'export copy' || cmd === 'copy' || cmd === 'copy ansi') {
        controller.log(raw.trim(), 'input');
        controller.log('Копирую ANSI в буфер…', 'eye');
        handleExport('copy');
        return;
      }
      if (cmd === 'zen' || cmd === 'zen on' || cmd === 'zen off') {
        controller.log(raw.trim(), 'input');
        setZen((value) => (cmd === 'zen on' ? true : cmd === 'zen off' ? false : !value));
        controller.log('Zen-режим переключён (клавиша H).', 'system');
        return;
      }
      if (cmd === 'bench' || cmd === 'benchmark') {
        controller.log(raw.trim(), 'input');
        controller.log('Открываю замеры производительности…', 'eye');
        setBenchOpen(true);
        return;
      }
      if (cmd === 'fullscreen') {
        controller.log(raw.trim(), 'input');
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => undefined);
        } else {
          void document.documentElement.requestFullscreen?.().catch(() => undefined);
        }
        return;
      }

      const result = controller.executeCommand(raw);
      if (result.action === 'api') setApiOpen(true);
      else if (result.action === 'snapshot') handleExport('png');
      else if (result.action === 'ansi') handleExport('ansi');
      else if (result.action === 'text') handleExport('text');
      else if (result.action === 'pause') {
        controller.setPaused(true);
        setPaused(true);
      } else if (result.action === 'resume') {
        controller.setPaused(false);
        setPaused(false);
      }
    },
    [controller, handleExport],
  );

  const togglePause = useCallback(() => {
    if (!controller) return;
    const next = !controller.isPaused();
    controller.setPaused(next);
    setPaused(next);
  }, [controller]);

  const enterZen = useCallback(
    (next: boolean) => {
      setZen(next);
      if (next) setCliOpen(false);
    },
    [],
  );

  // Global keyboard shortcuts (physical e.code so the Russian layout also works).
  useEffect(() => {
    if (!controller) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      const editable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!target?.isContentEditable;
      const anyModalOpen = apiOpen || helpOpen || benchOpen;

      if (event.key === 'Escape') {
        if (apiOpen) setApiOpen(false);
        else if (helpOpen) setHelpOpen(false);
        else if (benchOpen) setBenchOpen(false);
        else if (zen) setZen(false);
        else if (mobilePanelOpen) setMobilePanelOpen(false);
        else if (cliOpen) setCliOpen(false);
        else if (editable) target?.blur();
        else {
          controller.setPreview(null);
          controller.setPreviewEmotion(null);
        }
        return;
      }
      if (anyModalOpen || editable) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      // Space on a focused control should activate that control, not blink.
      if (event.code === 'Space') {
        if (target?.closest('button, a, [role="button"], [role="switch"], [role="tab"]')) return;
        event.preventDefault();
        controller.blink();
        return;
      }
      if (event.key === '?') {
        event.preventDefault();
        setHelpOpen(true);
        return;
      }

      switch (event.code) {
        case 'ArrowLeft':
          event.preventDefault();
          controller.lookAt(-0.62, 0, { duration: 1.9 });
          break;
        case 'ArrowRight':
          event.preventDefault();
          controller.lookAt(0.62, 0, { duration: 1.9 });
          break;
        case 'ArrowUp':
          event.preventDefault();
          controller.lookAt(0, -0.38, { duration: 1.9 });
          break;
        case 'ArrowDown':
          event.preventDefault();
          controller.lookAt(0, 0.38, { duration: 1.9 });
          break;
        case 'Digit1':
          controller.setAnatomy('entity');
          break;
        case 'Digit2':
          controller.setAnatomy('masculine');
          break;
        case 'Digit3':
          controller.setAnatomy('feminine');
          break;
        case 'KeyP':
          controller.togglePixelMode();
          break;
        case 'KeyH':
        case 'KeyZ':
          enterZen(!zen);
          break;
        case 'Slash':
        case 'Backquote':
          event.preventDefault();
          setCliOpen((value) => !value);
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [apiOpen, benchOpen, cliOpen, controller, enterZen, helpOpen, mobilePanelOpen, zen]);

  const activeEmotion = config ? EMOTIONS[config.emotion] : EMOTIONS.neutral;
  const activeRender = config ? RENDER_MODES[config.renderMode] : RENDER_MODES.ascii;
  const isPixel = config?.renderMode === 'pixel';
  const isZoomed = config ? Math.abs(config.zoom - 1) > 0.03 : false;
  const ready = controller !== null && config !== null;

  return (
    <div className="relative flex h-dvh w-screen overflow-hidden bg-[#060709] text-[#ece8e1]">
      <main className="relative min-w-0 flex-1" aria-label="Сцена процедурного глаза">
        {ready ? (
          <EyeCanvas
            ref={canvasHandleRef}
            controller={controller}
            onTelemetry={setTelemetry}
            useAtlas={useAtlas}
            auto180Hz={auto180Hz}
            className="h-full w-full"
          />
        ) : (
          <div
            className="flex h-full w-full flex-col items-center justify-center gap-4 bg-[#060709] px-6 text-center"
            role="status"
            aria-live="polite"
          >
            {bootError ? (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-red-400/30 bg-red-500/10 text-2xl text-red-300">
                  !
                </div>
                <div>
                  <h1 className="text-[15px] font-semibold text-[#f2eee7]">Rust/WASM не загрузилось</h1>
                  <p className="mx-auto mt-2 max-w-lg break-words font-mono-raw text-[11px] leading-relaxed text-red-200/80">
                    {bootError}
                  </p>
                </div>
                <p className="max-w-md text-[11.5px] leading-relaxed text-white/45">
                  Встроенный WASM-модуль не прошёл инициализацию. Проверьте, что браузер поддерживает WebAssembly, и
                  перезагрузите страницу. Файл dist/index.html работает без сети и без внешних ассетов.
                </p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="rounded-lg bg-[#d8b87c] px-3.5 py-2 text-[12px] font-medium text-[#141009] transition-colors hover:bg-[#e6c992]"
                >
                  Перезагрузить
                </button>
              </>
            ) : (
              <>
                <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#d8b87c]/25 border-t-[#d8b87c]" />
                <div className="font-mono-raw text-[11px] uppercase tracking-[0.2em] text-[#d8b87c]">
                  Загрузка Rust/WASM {WASM_VERSION}
                </div>
                <p className="text-[11.5px] text-white/40">
                  Инициализация ядра uncanny-eye-core · {(WASM_BYTES_LEN / 1024).toFixed(1)} KiB встроенного WASM
                </p>
              </>
            )}
          </div>
        )}

        {/* Soft readability gradients over the live canvas (never interactive). */}
        {!zen && ready ? (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 z-10 h-28"
              style={{ background: 'linear-gradient(to bottom, rgba(3,4,6,0.58), rgba(3,4,6,0.12) 55%, transparent)' }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-24"
              style={{ background: 'linear-gradient(to top, rgba(3,4,6,0.55), transparent)' }}
            />
          </>
        ) : null}

        {/* Top HUD */}
        {!zen && ready ? (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-wrap items-start justify-between gap-2 p-3 sm:p-4">
            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
              <div className="flex h-9 items-center gap-2 rounded-full border border-white/[0.08] bg-[#0b0d12]/80 px-3 backdrop-blur-md">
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
                <span className="whitespace-nowrap rounded bg-[#d8b87c]/16 px-1.5 py-0.5 font-mono-raw text-[9px] text-[#e6c992]">
                  v{WASM_VERSION}
                </span>
                <span className="hidden max-w-[190px] truncate border-l border-white/10 pl-2 text-[10.5px] text-white/45 lg:inline">
                  {paused ? 'пауза' : telemetry?.activity || 'Rust/WASM'}
                </span>
              </div>

              <div
                className="hidden items-center rounded-lg border border-white/[0.08] bg-[#0b0d12]/78 p-0.5 backdrop-blur-md xl:flex"
                role="group"
                aria-label="Быстрый выбор анатомии"
              >
                {ANATOMY_ORDER.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={config.anatomy === id}
                    onClick={() => controller.setAnatomy(id)}
                    className={`whitespace-nowrap rounded-md px-2 py-1 text-[10.5px] font-medium transition-all ${
                      config.anatomy === id
                        ? 'bg-[#d8b87c] text-[#141009]'
                        : 'text-white/50 hover:text-white/85'
                    }`}
                  >
                    {ANATOMIES[id].label}
                  </button>
                ))}
              </div>

              <div
                className="hidden items-center rounded-lg border border-white/[0.08] bg-[#0b0d12]/78 p-0.5 backdrop-blur-md sm:flex"
                role="group"
                aria-label="Режим рендера"
              >
                <button
                  type="button"
                  aria-pressed={!isPixel}
                  onClick={() => controller.togglePixelMode(false)}
                  className={`rounded-md px-2.5 py-1 font-mono-raw text-[10.5px] font-medium transition-all ${
                    !isPixel ? 'bg-white/[0.14] text-[#f4efe6]' : 'text-white/45 hover:text-white/80'
                  }`}
                >
                  ASCII
                </button>
                <button
                  type="button"
                  aria-pressed={isPixel}
                  onClick={() => controller.togglePixelMode(true)}
                  className={`rounded-md px-2.5 py-1 font-mono-raw text-[10.5px] font-medium transition-all ${
                    isPixel ? 'bg-[#d8b87c] text-[#141009]' : 'text-white/45 hover:text-white/80'
                  }`}
                >
                  PIXEL
                </button>
              </div>
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
              <button
                type="button"
                aria-pressed={auto180Hz}
                onClick={() => {
                  setAuto180Hz((value) => {
                    const next = !value;
                    notify(next ? 'Auto 180 Hz: адаптивный масштаб включён' : 'Обычный режим: 100% исходное разрешение');
                    return next;
                  });
                }}
                title="Адаптивный масштаб для удержания 180 FPS (≤ 5.56 мс). Цель, а не гарантия; по умолчанию выключено."
                className={`${HUD_BTN} hidden px-2 font-mono-raw text-[10px] md:flex ${
                  auto180Hz ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200' : ''
                }`}
              >
                <Zap className="h-3 w-3" />
                180Hz
              </button>

              {!isPixel ? (
                <button
                  type="button"
                  aria-pressed={useAtlas}
                  onClick={() => {
                    setUseAtlas((value) => {
                      const next = !value;
                      notify(next ? 'Rust GlyphAtlas: 1× putImageData' : 'Canvas2D fillText fallback');
                      return next;
                    });
                  }}
                  title="Rust GlyphAtlas (1× putImageData) против резервного Canvas2D fillText"
                  className={`${HUD_BTN} hidden px-2 font-mono-raw text-[10px] xl:flex ${
                    useAtlas ? 'border-[#d8b87c]/35 text-[#e6c992]' : ''
                  }`}
                >
                  <Gauge className="h-3 w-3" />
                  Atlas
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => handleExport('png')}
                title="Сохранить PNG"
                aria-label="Сохранить снимок PNG"
                className={`${HUD_BTN} hidden w-9 px-0 md:flex`}
              >
                <Camera className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setApiOpen(true)}
                title="API агента и экспорт"
                aria-label="Открыть API агента и экспорт"
                className={`${HUD_BTN} hidden w-9 px-0 md:flex`}
              >
                <Code2 className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setBenchOpen(true)}
                title="Замеры производительности"
                aria-label="Открыть замеры производительности"
                className={`${HUD_BTN} hidden w-9 px-0 sm:flex`}
              >
                <Activity className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={togglePause}
                aria-pressed={paused}
                aria-label={paused ? 'Продолжить анимацию' : 'Поставить глаз на паузу'}
                title={paused ? 'Продолжить анимацию' : 'Пауза'}
                className={`${HUD_BTN} w-9 px-0`}
              >
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                title="Справка (?)"
                aria-label="Открыть справку"
                className={`${HUD_BTN} w-9 px-0`}
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => enterZen(true)}
                title="Чистый экран (H / Z)"
                aria-label="Войти в Zen-режим"
                className={`${HUD_BTN} w-9 px-0`}
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setMobilePanelOpen(true)}
                title="Открыть инспектор"
                aria-label="Открыть инспектор"
                aria-haspopup="dialog"
                className={`${HUD_BTN} w-9 px-0 lg:hidden`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#d8b87c]" />
              </button>
              <button
                type="button"
                onClick={() => setPanelOpen((value) => !value)}
                aria-expanded={panelOpen}
                title={panelOpen ? 'Свернуть инспектор' : 'Открыть инспектор'}
                aria-label={panelOpen ? 'Свернуть инспектор' : 'Открыть инспектор'}
                className={`${HUD_BTN} hidden w-9 px-0 lg:flex`}
              >
                {panelOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        ) : null}

        {/* Exit Zen */}
        {zen && ready ? (
          <button
            type="button"
            onClick={() => setZen(false)}
            title="Показать интерфейс (H / Z)"
            aria-label="Выйти из Zen-режима и показать интерфейс"
            className={`${HUD_BTN} absolute right-4 top-4 z-30 w-9 px-0 opacity-50 hover:opacity-100`}
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
        ) : null}

        {/* Bottom-left telemetry */}
        {!zen && !cliOpen && ready && telemetry ? (
          <div className="pointer-events-none absolute bottom-4 left-3 z-20 hidden items-center gap-2 font-mono-raw text-[10.5px] text-white/45 sm:bottom-5 sm:left-5 sm:flex">
            <span className="text-white/65">{ANATOMIES[config.anatomy].label}</span>
            <span>·</span>
            <span>{activeEmotion.label}</span>
            <span>·</span>
            <span>{activeRender.label}</span>
            <span>·</span>
            <span className="text-[#e6c992]" title="Расчётная скорость рендерера Rust/WASM (не частота экрана)">
              Render {telemetry.renderFps ?? Math.round(1000 / Math.max(0.1, telemetry.frameMs))} FPS (
              {telemetry.frameMs.toFixed(1)} мс)
            </span>
            <span>·</span>
            <span title="Частота кадров, запрошенных через requestAnimationFrame; ограничена вашим дисплеем">
              rAF {telemetry.fps} Гц
            </span>
            {telemetry.cols > 0 ? (
              <>
                <span>·</span>
                <span>
                  {telemetry.cols}×{telemetry.rows}
                  {telemetry.usedAtlas ? ' · atlas' : ''}
                </span>
              </>
            ) : null}
            {isZoomed ? (
              <button
                type="button"
                onClick={() => controller.setConfig({ zoom: 1 })}
                aria-label={`Сбросить зум, сейчас ${config.zoom.toFixed(2)}×`}
                className="pointer-events-auto ml-1 flex items-center gap-1 rounded-md border border-white/10 bg-black/50 px-1.5 py-0.5 text-[10px] text-white/65 hover:text-white"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                {config.zoom.toFixed(2)}×
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Bottom-right quick actions */}
        {!zen && !cliOpen && ready ? (
          <div className="absolute bottom-4 right-3 z-20 flex items-center gap-1.5 sm:bottom-5 sm:right-5">
            <button
              type="button"
              onClick={() => controller.blink()}
              title="Моргнуть (Пробел)"
              className={`${HUD_BTN} h-8 px-2 text-[11px] text-white/60`}
            >
              <Eye className="h-3 w-3" />
              <span className="hidden sm:inline">Моргнуть</span>
            </button>
            <button
              type="button"
              onClick={() => setCliOpen(true)}
              title="Консоль команд ( / или ` )"
              aria-label="Открыть консоль команд"
              aria-expanded={cliOpen}
              className={`${HUD_BTN} h-8 w-8 px-0 text-white/60`}
            >
              <Terminal className="h-3 w-3" />
            </button>
          </div>
        ) : null}

        {!zen && cliOpen && ready ? (
          <CliDrawer
            logs={logs}
            onRun={runCommand}
            onTyping={(len) => controller.noticeTyping(len)}
            onClose={() => setCliOpen(false)}
          />
        ) : null}

        {!zen && ready ? (
          <div
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className={
              toast
                ? 'panel-in pointer-events-none absolute bottom-16 left-1/2 z-40 max-w-[90vw] -translate-x-1/2 rounded-full border border-[#d8b87c]/35 bg-[#0f1218]/94 px-3.5 py-1.5 text-center text-[11.5px] text-[#f2e2c2] shadow-xl backdrop-blur-md'
                : 'sr-only'
            }
          >
            {toast}
          </div>
        ) : null}
      </main>

      {/* Desktop Inspector (always mounted for keyboard users when open) */}
      {ready && !zen && panelOpen ? (
        <div className="hidden h-full shrink-0 lg:block">
          <Inspector
            controller={controller}
            config={config}
            telemetry={telemetry ?? controller.getTelemetry()}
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
      ) : null}

      {/* Mobile Inspector bottom sheet — accessible dialog with focus trap */}
      {ready && !zen && mobilePanelOpen ? (
        <Modal
          title="Инспектор глаза"
          ariaLabel="Инспектор глаза"
          variant="sheet"
          size="xl"
          hideHeader
          onClose={() => setMobilePanelOpen(false)}
          bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <Inspector
            controller={controller}
            config={config}
            telemetry={telemetry ?? controller.getTelemetry()}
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
        </Modal>
      ) : null}

      {apiOpen && ready ? (
        <ApiModal
          onExport={(kind) => {
            handleExport(kind);
            if (kind !== 'png') setApiOpen(false);
          }}
          onClose={() => setApiOpen(false)}
        />
      ) : null}
      {helpOpen ? <HelpModal onClose={() => setHelpOpen(false)} /> : null}
      {benchOpen && ready ? (
        <BenchModal
          controller={controller}
          displayHz={telemetry?.fps ?? 60}
          onClose={() => setBenchOpen(false)}
          onNotify={notify}
        />
      ) : null}
    </div>
  );
}
