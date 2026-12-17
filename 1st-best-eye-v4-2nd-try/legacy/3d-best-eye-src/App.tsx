import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Code2,
  Download,
  Eye,
  HelpCircle,
  Maximize,
  PanelRightClose,
  PanelRightOpen,
  Terminal,
} from 'lucide-react';
import { ApiDocsModal } from './components/ApiDocsModal';
import { CliDrawer, type LogEntry } from './components/CliDrawer';
import { ControlPanel, type NavSectionId } from './components/ControlPanel';
import { EyeCanvas, type EyeCanvasHandle } from './components/EyeCanvas';
import { HelpModal } from './components/HelpModal';
import {
  ANATOMY_PROFILE_LIST,
  ANATOMY_PROFILES,
  COLOR_MODES,
  EMOTIONS,
  EyeController,
  GLYPH_STYLES,
  loadUserPresets,
  resolveVoidBg,
  saveUserPresets,
  type EyeConfig,
  type EyeLogKind,
  type EyeTelemetry,
  type UserPreset,
} from './eye';

type ModalId = 'help' | 'api' | null;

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

  const [config, setConfig] = useState<EyeConfig>(() => controller.getConfig());
  const [telemetry, setTelemetry] = useState<EyeTelemetry>(() => controller.getTelemetry());
  const [section, setSection] = useState<NavSectionId>('overview');
  const [panelOpen, setPanelOpen] = useState(true);
  const [cliOpen, setCliOpen] = useState(false);
  const [modal, setModal] = useState<ModalId>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [presets, setPresets] = useState<UserPreset[]>(() => loadUserPresets());
  const [logs, setLogs] = useState<LogEntry[]>([
    makeLog('sys', '[boot] uncanny-eye v3.0 · 3 анатомии · 11 эмоций · ASCII + Pixel RGB'),
    makeLog('sys', '[api] window.__UNCANNY_EYE__ готов к подключению AI-агента'),
  ]);

  const appendLog = (text: string, kind: EyeLogKind = 'eye') => {
    if (!text) return;
    setLogs((prev) => [...prev.slice(-70), makeLog(kind, text)]);
  };

  useEffect(() => {
    const unsub = controller.subscribe((ev) => {
      if (ev.type === 'configChange') setConfig(ev.config);
      else if (ev.type === 'log') appendLog(ev.text, ev.kind);
    });
    const detachBridge = controller.attachAgentBridge();
    return () => {
      unsub();
      detachBridge();
    };
  }, [controller]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        controller.setPreview(null);
        setModal(null);
        setExportOpen(false);
        setCliOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const dirs: Record<string, [number, number, string]> = {
        ArrowLeft: [-0.62, 0, 'смотрит влево'],
        ArrowRight: [0.62, 0, 'смотрит вправо'],
        ArrowUp: [0, -0.36, 'смотрит вверх'],
        ArrowDown: [0, 0.38, 'смотрит вниз'],
      };
      if (dirs[e.key]) {
        e.preventDefault();
        const [y, p, label] = dirs[e.key];
        controller.lookAt(y, p, { duration: 1.9, label });
      } else if (e.key === ' ') {
        e.preventDefault();
        controller.blink();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [controller]);

  const handleExport = (kind: 'ansi' | 'ansi256' | 'text' | 'copy' | 'png') => {
    setExportOpen(false);
    const handle = canvasHandleRef.current;
    if (!handle) return;
    if (kind === 'ansi') {
      downloadFile(`uncanny-eye-${config.anatomy}.ans`, handle.renderer.toANSI('truecolor'));
      appendLog('Сохранён 24-битный ANSI-кадр (.ans).', 'sys');
    } else if (kind === 'ansi256') {
      downloadFile(`uncanny-eye-${config.anatomy}-256.ans`, handle.renderer.toANSI('ansi256'));
      appendLog('Сохранён 256-цветный ANSI-кадр (.ans).', 'sys');
    } else if (kind === 'text') {
      downloadFile(`uncanny-eye-${config.anatomy}.txt`, handle.renderer.toText());
      appendLog('Сохранён текстовый кадр (.txt).', 'sys');
    } else if (kind === 'copy') {
      navigator.clipboard
        ?.writeText(handle.renderer.toANSI(config.colorMode))
        .then(() => appendLog('ANSI-кадр скопирован в буфер обмена.', 'sys'))
        .catch(() => appendLog('Нет доступа к буферу обмена.', 'error'));
    } else if (kind === 'png') {
      handle.canvas?.toBlob((blob) => blob && downloadFile(`uncanny-eye-${config.anatomy}.png`, blob, 'image/png'));
    }
  };

  const runCommand = (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    appendLog(text, 'input');
    const res = controller.executeCommand(text);
    if (res.action === 'clear') {
      setLogs([]);
      return;
    }
    if (res.message) appendLog(res.message, res.kind);
    if (res.action === 'help') setModal('help');
    else if (res.action === 'api') setModal('api');
    else if (res.action === 'fullscreen') document.documentElement.requestFullscreen?.().catch(() => undefined);
    else if (res.action === 'ansi') handleExport('ansi');
    else if (res.action === 'ansi256') handleExport('ansi256');
    else if (res.action === 'text') handleExport('text');
    else if (res.action === 'copy') handleExport('copy');
    else if (res.action === 'snapshot') handleExport('png');
  };

  const handleSavePreset = (name: string) => {
    const snap = controller.getConfig();
    const next: UserPreset = {
      id: `p_${Date.now()}`,
      name,
      createdAt: Date.now(),
      anatomy: snap.anatomy,
      renderMode: snap.renderMode,
      iris: snap.iris,
      skin: snap.skin,
      organism: snap.organism,
      config: snap,
    };
    const updated = [next, ...presets].slice(0, 24);
    setPresets(updated);
    saveUserPresets(updated);
    appendLog(`Пресет «${name}» сохранён.`, 'sys');
  };

  const handleLoadPreset = (preset: UserPreset) => {
    controller.setConfig(preset.config);
    controller.blink({ depth: 0.9, slow: 0.85 });
    appendLog(`Загружен пресет «${preset.name}».`, 'sys');
  };

  const handleDeletePreset = (id: string) => {
    const updated = presets.filter((p) => p.id !== id);
    setPresets(updated);
    saveUserPresets(updated);
  };

  const activeProfile = ANATOMY_PROFILES[config.anatomy];
  const activeEmotion = EMOTIONS[config.emotion];
  const activeColor = COLOR_MODES[config.colorMode];
  const activeStyle = GLYPH_STYLES[config.glyphStyle];
  const voidRgb = resolveVoidBg(config.colorMode, config.bgMode);

  const renderLabel =
    config.renderMode === 'pixel'
      ? 'PIXEL RGB · ▀▄'
      : config.cellFill === 'solid'
        ? 'FULL COLOR ASCII'
        : activeStyle.en.toUpperCase();

  const iconBtn =
    'flex h-8 w-8 items-center justify-center rounded-lg text-[#8c94a3] transition-colors hover:bg-[#151922] hover:text-[#ece8e1]';

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#060709] text-[#ece8e1]">
      {/* Top sleek instrument header */}
      <header className="relative z-30 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#161a22] bg-[#080a0e]/95 px-3.5 backdrop-blur-md">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#252a36] bg-[#0e1117]">
            <Eye className="h-3.5 w-3.5 text-[#d4af6a]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-[12.5px] font-semibold tracking-[0.08em] text-[#f2eee7]">UNCANNY EYE</span>
            <span className="hidden font-mono-plain text-[10px] text-[#666e7c] sm:inline">v3.0</span>
          </div>
        </div>

        {/* Center quick 3-profile pill */}
        <div className="hidden items-center rounded-xl border border-[#1a1f28] bg-[#0c0f15] p-0.5 md:flex">
          {ANATOMY_PROFILE_LIST.map((prof) => {
            const active = config.anatomy === prof.id;
            return (
              <button
                key={prof.id}
                type="button"
                onClick={() => controller.setAnatomy(prof.id)}
                className={`rounded-lg px-3 py-1 text-[10.5px] font-semibold tracking-[0.08em] transition-all ${
                  active
                    ? 'bg-[#d4af6a] text-[#110d06] shadow-sm'
                    : 'text-[#848c9b] hover:text-[#ece8e1]'
                }`}
              >
                {prof.name}
              </button>
            );
          })}
        </div>

        {/* Right utility controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setCliOpen((v) => !v)}
            title="Консоль команд (CLI)"
            className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
              cliOpen
                ? 'border-[#d4af6a]/70 bg-[#19150e] text-[#f3d9a2]'
                : 'border-transparent text-[#8c94a3] hover:bg-[#151922] hover:text-[#ece8e1]'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">CLI</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              title="Экспорт кадра"
              className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                exportOpen
                  ? 'border-[#d4af6a]/70 bg-[#19150e] text-[#f3d9a2]'
                  : 'border-transparent text-[#8c94a3] hover:bg-[#151922] hover:text-[#ece8e1]'
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Экспорт</span>
            </button>
            {exportOpen && (
              <div
                className="rise absolute right-0 top-10 z-40 w-44 overflow-hidden rounded-xl border border-[#232834] bg-[#0c0f15] p-1 shadow-2xl"
                onMouseLeave={() => setExportOpen(false)}
              >
                {[
                  ['png', 'Снимок PNG', Camera],
                  ['ansi', 'ANSI 24-bit (.ans)', Download],
                  ['ansi256', 'ANSI 256 (.ans)', Download],
                  ['text', 'Текст (.txt)', Download],
                  ['copy', 'Копировать ANSI', Download],
                ].map(([id, label, Icon]) => {
                  const Ic = Icon as typeof Download;
                  return (
                    <button
                      key={id as string}
                      type="button"
                      onClick={() => handleExport(id as 'png' | 'ansi' | 'ansi256' | 'text' | 'copy')}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11.5px] text-[#cfd4dc] hover:bg-[#161a24] hover:text-[#f3d9a2]"
                    >
                      <Ic className="h-3.5 w-3.5 text-[#d4af6a]" />
                      {label as string}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setModal(modal === 'api' ? null : 'api')}
            title="API для AI-агента"
            className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-medium transition-colors ${
              modal === 'api'
                ? 'bg-[#19150e] text-[#f3d9a2]'
                : 'text-[#8c94a3] hover:bg-[#151922] hover:text-[#ece8e1]'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">API</span>
          </button>

          <button type="button" onClick={() => setModal('help')} title="Справка и клавиши" className={iconBtn}>
            <HelpCircle className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => document.documentElement.requestFullscreen?.().catch(() => undefined)}
            title="Полный экран"
            className={`hidden sm:flex ${iconBtn}`}
          >
            <Maximize className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            title={panelOpen ? 'Скрыть панель управления' : 'Открыть панель управления'}
            className={iconBtn}
          >
            {panelOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main split workspace: Dominant Live Viewport + Docked Control Panel */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <main
          className={`relative min-w-0 overflow-hidden transition-all ${
            panelOpen ? 'h-[44dvh] shrink-0 lg:h-auto lg:flex-1' : 'flex-1'
          }`}
          style={{ backgroundColor: `rgb(${voidRgb[0]},${voidRgb[1]},${voidRgb[2]})` }}
        >
          <EyeCanvas
            ref={canvasHandleRef}
            controller={controller}
            onTelemetry={setTelemetry}
            className="h-full w-full"
          />

          {/* Quiet minimal HUD — top left */}
          <div className="pointer-events-none absolute left-4 top-3.5 flex items-center gap-2 font-mono-plain text-[10.5px] tracking-[0.06em] text-[#7a8290]">
            <span className="text-[#d9d4cb]">{activeProfile.name}</span>
            <span className="text-[#3b414d]">/</span>
            <span>{renderLabel}</span>
            <span className="hidden text-[#3b414d] sm:inline">/</span>
            <span className="hidden text-[#646c7a] sm:inline">{activeColor.en.toUpperCase()}</span>
          </div>

          {/* Quiet minimal HUD — top right */}
          <div className="pointer-events-none absolute right-4 top-3.5 text-right">
            <div className="flex items-center justify-end gap-1.5 text-[11.5px] font-medium text-[#dcd7ce]">
              <span className="pulse-dot h-1.5 w-1.5 rounded-full" style={{ backgroundColor: activeEmotion.accent }} />
              <span>{activeEmotion.label}</span>
              {config.emotion !== 'neutral' && (
                <span className="font-mono-plain text-[10px] text-[#7c8492]">
                  {Math.round(config.intensity * 100)}%
                </span>
              )}
            </div>
            <div className="mt-0.5 hidden text-[10px] text-[#666e7c] sm:block">{telemetry.activity}</div>
          </div>

          {/* Quiet gesture hint — bottom left */}
          {!cliOpen && (
            <div className="pointer-events-none absolute bottom-3.5 left-4 hidden text-[10.5px] text-[#4c5360] lg:block">
              Курсор — взгляд · клик в центр — реакция · колесо — зум · Space — моргнуть
            </div>
          )}

          {/* Compact telemetry — bottom right */}
          {!cliOpen && (
            <div className="pointer-events-none absolute bottom-3.5 right-4 hidden font-mono-plain text-[10px] text-[#4c5360] sm:block">
              {telemetry.cols}×{telemetry.rows} · {telemetry.fps} fps
            </div>
          )}

          {/* Floating quick pill when panel is collapsed (Focus Mode) */}
          {!panelOpen && !cliOpen && (
            <div className="rise absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#222733] bg-[#0a0c11]/88 px-2 py-1 shadow-2xl backdrop-blur-md">
              <button
                type="button"
                onClick={() => controller.setRenderMode(config.renderMode === 'pixel' ? 'ascii' : 'pixel')}
                className="rounded-full px-3 py-1 text-[11px] font-medium text-[#d4d8e0] hover:bg-[#171b24]"
              >
                {config.renderMode === 'pixel' ? 'ASCII' : 'Pixel RGB'}
              </button>
              <button
                type="button"
                onClick={() => controller.blink()}
                className="rounded-full px-3 py-1 text-[11px] font-medium text-[#d4d8e0] hover:bg-[#171b24]"
              >
                Моргнуть
              </button>
              <button
                type="button"
                onClick={() => setPanelOpen(true)}
                className="rounded-full bg-[#d4af6a] px-3 py-1 text-[11px] font-semibold text-[#110d06] hover:bg-[#e5c484]"
              >
                Панель
              </button>
            </div>
          )}

          {/* Collapsible CLI console drawer */}
          {cliOpen && (
            <CliDrawer
              logs={logs}
              onRun={runCommand}
              onTyping={(len) => controller.noticeTyping(len)}
              onClose={() => setCliOpen(false)}
            />
          )}
        </main>

        {/* Docked 7-section studio control panel */}
        {panelOpen && (
          <ControlPanel
            section={section}
            onSectionChange={setSection}
            config={config}
            telemetry={telemetry}
            controller={controller}
            presets={presets}
            onSavePreset={handleSavePreset}
            onLoadPreset={handleLoadPreset}
            onDeletePreset={handleDeletePreset}
          />
        )}
      </div>

      {modal === 'api' && (
        <ApiDocsModal controller={controller} onExport={handleExport} onClose={() => setModal(null)} />
      )}
      {modal === 'help' && <HelpModal onRun={runCommand} onClose={() => setModal(null)} />}
    </div>
  );
}
