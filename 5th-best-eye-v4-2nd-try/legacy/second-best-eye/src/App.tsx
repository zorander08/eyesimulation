import {
  Code2,
  Copy,
  Download,
  EyeOff,
  FileCode2,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Minus,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Power,
  Terminal,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ApiDocsModal } from './components/ApiDocsModal';
import { ControlPanel, type StudioTabId } from './components/ControlPanel';
import { EyeCanvas, type EyeCanvasHandle } from './components/EyeCanvas';
import { HelpModal } from './components/HelpModal';
import {
  ANATOMIES,
  ANATOMY_LIST,
  CLI_COMPLETIONS,
  EMOTIONS,
  EyeController,
  RENDER_STYLES,
  type EyeConfig,
  type EyeLogKind,
  type EyeTelemetry,
  type RenderStyleId,
} from './eye';

interface LogEntry {
  id: number;
  kind: EyeLogKind;
  text: string;
}

type ModalId = 'api' | 'help' | null;

let nextLogId = 0;
const makeLog = (kind: EyeLogKind, text: string): LogEntry => ({ id: ++nextLogId, kind, text });

function downloadFile(name: string, content: BlobPart, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 800);
}

export default function App() {
  const controllerRef = useRef<EyeController | null>(null);
  if (!controllerRef.current) controllerRef.current = new EyeController();
  const controller = controllerRef.current;

  const canvasHandleRef = useRef<EyeCanvasHandle>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastAsciiStyleRef = useRef<RenderStyleId>('ascii');
  const historyRef = useRef<string[]>([]);
  const historyIdxRef = useRef(-1);

  const [config, setConfig] = useState<EyeConfig>(() => controller.getConfig());
  const [telemetry, setTelemetry] = useState<EyeTelemetry>(() => controller.getTelemetry());
  const [powered, setPowered] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [tab, setTab] = useState<StudioTabId>('overview');
  const [modal, setModal] = useState<ModalId>(null);
  const [cliOpen, setCliOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [command, setCommand] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([
    makeLog('sys', 'uncanny-eye v3.0 · 3 анатомические модели · 11 эмоций · ASCII & Pixel RGB'),
    makeLog('sys', 'API доступен через window.__UNCANNY_EYE__ и postMessage'),
  ]);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2200);
  };

  const appendLog = (text: string, kind: EyeLogKind = 'sys') => {
    if (!text) return;
    setLogs((prev) => [...prev.slice(-36), makeLog(kind, text)]);
  };

  useEffect(() => {
    if (config.renderStyle !== 'pixel') {
      lastAsciiStyleRef.current = config.renderStyle;
    }
  }, [config.renderStyle]);

  useEffect(() => {
    const unsub = controller.subscribe((ev) => {
      if (ev.type === 'configChange') setConfig(ev.config);
      else if (ev.type === 'log') appendLog(ev.text, ev.kind);
    });
    const detach = controller.attachAgentBridge();
    return () => {
      unsub();
      detach();
    };
  }, [controller]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => undefined);
    else document.exitFullscreen?.().catch(() => undefined);
  };

  const toggleAsciiPixel = () => {
    if (config.renderStyle === 'pixel') {
      controller.setRenderStyle(lastAsciiStyleRef.current || 'ascii');
    } else {
      lastAsciiStyleRef.current = config.renderStyle;
      controller.setRenderStyle('pixel');
    }
  };

  const runExport = (kind: 'ansi' | 'ansi256' | 'text' | 'copy' | 'snapshot') => {
    setExportOpen(false);
    const handle = canvasHandleRef.current;
    if (!handle) return;
    if (kind === 'ansi') {
      downloadFile('uncanny-eye.ans', handle.renderer.toANSI('truecolor'));
      showToast('Сохранён uncanny-eye.ans (True Color)');
      appendLog('сохранён uncanny-eye.ans — откройте командой cat uncanny-eye.ans.', 'sys');
    } else if (kind === 'ansi256') {
      downloadFile('uncanny-eye-256.ans', handle.renderer.toANSI('ansi256'));
      showToast('Сохранён uncanny-eye-256.ans (256 цветов)');
    } else if (kind === 'text') {
      downloadFile('uncanny-eye.txt', handle.renderer.toText());
      showToast('Сохранён uncanny-eye.txt');
    } else if (kind === 'copy') {
      navigator.clipboard?.writeText(handle.renderer.toANSI('truecolor')).catch(() => undefined);
      showToast('ANSI-кадр скопирован в буфер');
    } else if (kind === 'snapshot') {
      handle.canvas?.toBlob((blob) => {
        if (blob) {
          downloadFile(`uncanny-eye-${config.anatomy}.png`, blob, 'image/png');
          showToast('Снимок PNG сохранён');
        }
      });
    }
  };

  const handleCommand = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    appendLog(`> ${trimmed}`, 'input');
    historyRef.current = [trimmed, ...historyRef.current.slice(0, 39)];
    historyIdxRef.current = -1;
    const res = controller.executeCommand(trimmed);
    if (res.message) appendLog(res.message, res.kind);
    if (res.action === 'clear') setLogs([]);
    else if (res.action === 'api') setModal('api');
    else if (res.action === 'help') setModal('help');
    else if (res.action === 'fullscreen') toggleFullscreen();
    else if (res.action === 'ansi' || res.action === 'ansi256' || res.action === 'text' || res.action === 'copy' || res.action === 'snapshot') {
      runExport(res.action);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (e.key === 'Escape') {
        if (modal) setModal(null);
        else if (exportOpen) setExportOpen(false);
        else if (cliOpen) setCliOpen(false);
        return;
      }
      if (inInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        controller.blink();
      } else if (e.key === '1') {
        controller.setAnatomy('entity');
      } else if (e.key === '2') {
        controller.setAnatomy('masculine');
      } else if (e.key === '3') {
        controller.setAnatomy('feminine');
      } else if (e.key.toLowerCase() === 'p') {
        toggleAsciiPixel();
      } else if (e.key.toLowerCase() === 'h') {
        setSidebarOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      } else if (e.key.toLowerCase() === 'r') {
        controller.setConfig({ zoom: 1.0 }, true);
        controller.clearGaze();
        controller.setTarget(0, 0, { duration: 1.4 });
      } else if (e.key === '`' || e.key === '/') {
        e.preventDefault();
        setCliOpen(true);
        setTimeout(() => inputRef.current?.focus(), 30);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller, modal, cliOpen, exportOpen, config.renderStyle]);

  const anatomyMeta = ANATOMIES[config.anatomy];
  const isPixel = config.renderStyle === 'pixel';
  const activeEmotion = EMOTIONS[config.emotion];
  const activeStyle = RENDER_STYLES[config.renderStyle];

  const themeVars = {
    '--accent': anatomyMeta.accent,
    '--accent-soft': anatomyMeta.accentSoft,
    '--accent-border': anatomyMeta.accentBorder,
  } as CSSProperties;

  return (
    <div style={themeVars} className="flex h-full w-full flex-col overflow-hidden bg-[#06070a] text-[#e7e5e0]">
      {/* Minimal Top Bar */}
      <header className="relative z-20 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/[0.075] bg-[#080a0f]/95 px-3 backdrop-blur-md">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)]">
            <svg viewBox="0 0 24 24" className="h-4 w-4 text-[var(--accent)]" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M2.5 12s3.8-6 9.5-6 9.5 6 9.5 6-3.8 6-9.5 6-9.5-6-9.5-6Z" />
              <circle cx="12" cy="12" r="2.7" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[12.5px] font-semibold tracking-[0.12em] text-zinc-100">
              UNCANNY EYE
            </span>
            <span className="hidden rounded border border-white/10 bg-white/[0.03] px-1.5 py-0.5 font-mono text-[9.5px] text-zinc-400 sm:inline">
              v3.0
            </span>
          </div>
          <div className="ml-2 hidden items-center gap-1.5 text-[11px] text-zinc-400 xl:flex">
            <span className={`h-1.5 w-1.5 rounded-full ${powered ? 'pulse-soft bg-emerald-400' : 'bg-zinc-600'}`} />
            <span className="max-w-[200px] truncate">{powered ? telemetry.activity : 'ожидание'}</span>
          </div>
        </div>

        {/* Center Instant Anatomy Switcher (desktop) */}
        <div className="hidden items-center rounded-lg border border-white/[0.08] bg-black/45 p-0.5 lg:flex">
          {ANATOMY_LIST.map((m) => {
            const active = config.anatomy === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => controller.setAnatomy(m.id)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] shadow-[inset_0_0_0_1px_var(--accent-border)]'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: m.accent, opacity: active ? 1 : 0.4 }} />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Utility Actions */}
        <div className="flex shrink-0 items-center gap-1">
          {/* Quick ASCII <-> Pixel RGB pill */}
          <button
            type="button"
            onClick={toggleAsciiPixel}
            title="Переключить ASCII / Pixel RGB (клавиша P)"
            className="mr-0.5 inline-flex items-center overflow-hidden rounded-lg border border-white/[0.09] bg-black/45 p-0.5 font-mono text-[10.5px]"
          >
            <span
              className={`rounded-md px-2 py-1 transition ${
                !isPixel ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold' : 'text-zinc-500'
              }`}
            >
              ASCII
            </span>
            <span
              className={`rounded-md px-2 py-1 transition ${
                isPixel ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold' : 'text-zinc-500'
              }`}
            >
              PIXEL
            </span>
          </button>

          {/* Export dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((o) => !o)}
              title="Экспорт кадра"
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                exportOpen
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-transparent text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
              }`}
            >
              <Download className="h-4 w-4" />
            </button>
            {exportOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setExportOpen(false)} />
                <div className="panel-in absolute right-0 z-40 mt-1.5 w-52 overflow-hidden rounded-xl border border-white/12 bg-[#0d1017] p-1 shadow-2xl">
                  <button
                    type="button"
                    onClick={() => runExport('snapshot')}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] text-zinc-200 transition hover:bg-white/[0.06]"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Скачать PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => runExport('ansi')}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] text-zinc-200 transition hover:bg-white/[0.06]"
                  >
                    <FileCode2 className="h-3.5 w-3.5 text-zinc-400" />
                    <span>ANSI True Color (.ans)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => runExport('ansi256')}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] text-zinc-200 transition hover:bg-white/[0.06]"
                  >
                    <FileCode2 className="h-3.5 w-3.5 text-zinc-400" />
                    <span>ANSI xterm-256 (.ans)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => runExport('text')}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] text-zinc-200 transition hover:bg-white/[0.06]"
                  >
                    <FileText className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Чистый текст (.txt)</span>
                  </button>
                  <div className="my-1 h-px bg-white/[0.06]" />
                  <button
                    type="button"
                    onClick={() => runExport('copy')}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] text-zinc-200 transition hover:bg-white/[0.06]"
                  >
                    <Copy className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Копировать ANSI</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setModal('api')}
            title="Agent API v3.0"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/[0.05] hover:text-zinc-100"
          >
            <Code2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setModal('help')}
            title="Справка и горячие клавиши"
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/[0.05] hover:text-zinc-100 sm:inline-flex"
          >
            <HelpCircle className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Полноэкранный режим (F)"
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/[0.05] hover:text-zinc-100 sm:inline-flex"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            title={sidebarOpen ? 'Скрыть панель (H)' : 'Показать панель (H)'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/[0.05] hover:text-zinc-100"
          >
            {sidebarOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setPowered((p) => {
                if (!p) controller.reboot();
                return !p;
              });
            }}
            title={powered ? 'Приостановить' : 'Включить'}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition ${
              powered
                ? 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
                : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
            }`}
          >
            <Power className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Live Eye Stage */}
        <main className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
          <EyeCanvas
            ref={canvasHandleRef}
            controller={controller}
            powered={powered}
            interactive={powered}
            onTelemetry={setTelemetry}
            className="h-full w-full"
          />

          {!powered && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#050608]/92 backdrop-blur-sm">
              <div className="font-mono text-[11px] tracking-[0.2em] text-zinc-500">STANDBY</div>
              <button
                type="button"
                onClick={() => {
                  setPowered(true);
                  controller.reboot();
                }}
                className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-2 text-[12px] font-medium text-[var(--accent)] transition hover:brightness-110"
              >
                Пробудить глаз
              </button>
            </div>
          )}

          {/* Subtle Toast */}
          {toast && (
            <div className="panel-in pointer-events-none absolute top-4 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/12 bg-[#0d1017]/90 px-3.5 py-1.5 text-[11.5px] text-zinc-100 shadow-lg backdrop-blur-md">
              {toast}
            </div>
          )}

          {/* Bottom-left minimal telemetry pill */}
          {powered && !cliOpen && (
            <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden items-center gap-2 rounded-full border border-white/[0.07] bg-black/50 px-3 py-1 font-mono text-[10px] text-zinc-400 backdrop-blur-md sm:flex">
              <span className="text-[var(--accent)]">{anatomyMeta.id}</span>
              <span className="text-zinc-600">·</span>
              <span className="text-zinc-300">{activeEmotion.label.toLowerCase()}</span>
              <span className="text-zinc-600">·</span>
              <span>{activeStyle.shortLabel}</span>
              <span className="text-zinc-600">·</span>
              <span>{telemetry.pupilMm.toFixed(1)} мм</span>
              {telemetry.tearPool > 0.12 && (
                <>
                  <span className="text-zinc-600">·</span>
                  <span className="text-sky-300">влага {Math.round(telemetry.tearPool * 100)}%</span>
                </>
              )}
              <span className="text-zinc-600">·</span>
              <span>
                {telemetry.cols}×{isPixel ? telemetry.rows * 2 : telemetry.rows}
              </span>
              <span className="text-zinc-600">·</span>
              <span>{telemetry.fps} fps</span>
            </div>
          )}

          {/* Bottom-right compact stage controls */}
          {powered && !cliOpen && (
            <div className="absolute right-3 bottom-3 z-10 flex items-center gap-1 rounded-full border border-white/[0.08] bg-black/55 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={() => controller.blink()}
                title="Моргнуть (Space)"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100"
              >
                <EyeOff className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => controller.setConfig({ zoom: config.zoom - 0.15 }, true)}
                title="Отдалить"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => controller.setConfig({ zoom: config.zoom + 0.15 }, true)}
                title="Приблизить"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <div className="mx-0.5 h-3.5 w-px bg-white/10" />
              <button
                type="button"
                onClick={() => {
                  setCliOpen(true);
                  setTimeout(() => inputRef.current?.focus(), 30);
                }}
                title="Командная строка (`)"
                className="inline-flex h-7 items-center gap-1 rounded-full px-2 font-mono text-[10.5px] text-zinc-300 transition hover:bg-white/[0.08] hover:text-[var(--accent)]"
              >
                <Terminal className="h-3 w-3" />
                <span className="hidden sm:inline">CLI</span>
              </button>
            </div>
          )}

          {/* Collapsible Sleek Terminal CLI Overlay */}
          {cliOpen && (
            <div className="panel-in absolute inset-x-3 bottom-3 z-20 mx-auto max-w-2xl overflow-hidden rounded-xl border border-white/12 bg-[#090b10]/94 shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-1.5">
                <div className="flex items-center gap-1.5 font-mono text-[10px] text-zinc-400">
                  <Terminal className="h-3 w-3 text-[var(--accent)]" />
                  <span>CONSOLE · Tab — дополнение · help — команды</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCliOpen(false)}
                  className="rounded p-0.5 text-zinc-500 transition hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="studio-scroll max-h-24 space-y-0.5 overflow-y-auto px-3 py-1.5 font-mono text-[11px]">
                {logs.slice(-6).map((entry) => (
                  <div
                    key={entry.id}
                    className={
                      entry.kind === 'error'
                        ? 'text-rose-400'
                        : entry.kind === 'input'
                          ? 'text-zinc-200'
                          : entry.kind === 'api'
                            ? 'text-sky-300'
                            : entry.kind === 'eye'
                              ? 'text-[var(--accent)]'
                              : 'text-zinc-500'
                    }
                  >
                    {entry.text}
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCommand(command);
                  setCommand('');
                }}
                className="flex items-center gap-2 border-t border-white/[0.06] bg-black/40 px-3 py-2"
              >
                <span className="font-mono text-[12px] text-[var(--accent)]">&gt;</span>
                <input
                  ref={inputRef}
                  type="text"
                  value={command}
                  onChange={(e) => {
                    setCommand(e.target.value);
                    controller.noticeTyping(e.target.value.length);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Tab') {
                      e.preventDefault();
                      const low = command.trim().toLowerCase();
                      const hit = CLI_COMPLETIONS.find((c) => c.startsWith(low));
                      if (hit) setCommand(hit + ' ');
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      const next = Math.min(historyRef.current.length - 1, historyIdxRef.current + 1);
                      if (historyRef.current[next] !== undefined) {
                        historyIdxRef.current = next;
                        setCommand(historyRef.current[next]);
                      }
                    } else if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      const next = historyIdxRef.current - 1;
                      if (next < 0) {
                        historyIdxRef.current = -1;
                        setCommand('');
                      } else {
                        historyIdxRef.current = next;
                        setCommand(historyRef.current[next]);
                      }
                    }
                  }}
                  placeholder="anatomy feminine · style pixel · sadness 95 · help"
                  className="min-w-0 flex-1 bg-transparent font-mono text-[12px] text-zinc-100 placeholder-zinc-600 outline-none"
                />
              </form>
            </div>
          )}
        </main>

        {/* Redesigned 7-Section Control Panel */}
        {sidebarOpen && (
          <div className="h-[48vh] w-full shrink-0 md:h-full md:w-[392px] lg:w-[416px]">
            <ControlPanel
              controller={controller}
              config={config}
              telemetry={telemetry}
              tab={tab}
              onTabChange={setTab}
            />
          </div>
        )}
      </div>

      {/* Modals */}
      {modal === 'api' && <ApiDocsModal controller={controller} onClose={() => setModal(null)} />}
      {modal === 'help' && <HelpModal onClose={() => setModal(null)} />}
    </div>
  );
}
