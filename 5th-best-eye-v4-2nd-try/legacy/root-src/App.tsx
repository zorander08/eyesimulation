import { useEffect, useRef, useState } from 'react';
import {
  Activity, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, ChevronUp,
  CircleDot, Code2, Download, Eye, HelpCircle, Layers, Maximize, Palette,
  Power, RotateCcw, SlidersHorizontal, Sparkles, Terminal, Zap,
} from 'lucide-react';
import eyePy from './assets/eye.py?raw';
import { ApiDocsModal } from './components/ApiDocsModal';
import { EyeCanvas, type EyeCanvasHandle } from './components/EyeCanvas';
import { HelpModal } from './components/HelpModal';
import { VisualStudioModal } from './components/VisualStudioModal';
import {
  BEHAVIOR_MODES, CELL_FILLS, CLI_COMPLETIONS, COLOR_MODE_LIST, COLOR_MODES,
  EMOTION_LIST, EMOTIONS, EyeController, GLYPH_STYLE_LIST, GLYPH_STYLES,
  IRIS_LIST, ORGANISM_LIST,
  type EyeConfig, type EyeLogKind, type EyeTelemetry,
} from './eye';

interface LogEntry {
  id: number;
  kind: EyeLogKind;
  text: string;
}

type DockTab = 'emotions' | 'visual' | 'behavior';
type PanelId = 'studio' | 'help' | 'api' | null;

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
  const logRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<string[]>([]);
  const historyIdxRef = useRef(-1);

  const [config, setConfig] = useState<EyeConfig>(() => controller.getConfig());
  const [telemetry, setTelemetry] = useState<EyeTelemetry>(() => controller.getTelemetry());
  const [powered, setPowered] = useState(true);
  const [panel, setPanel] = useState<PanelId>(null);
  const [tab, setTab] = useState<DockTab>('emotions');
  const [collapsed, setCollapsed] = useState(false);
  const [command, setCommand] = useState('');
  const [logs, setLogs] = useState<LogEntry[]>([
    makeLog('sys', '[boot] uncanny-eye v2.0 · автономный организм · 0 изображений'),
    makeLog('sys', '[ok] ASCII-рендерер · 14 эмоций · 8×10 режимов · API window.__UNCANNY_EYE__'),
    makeLog('eye', 'створки расходятся в темноте…'),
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
    inputRef.current?.focus();
    return () => {
      unsub();
      detachBridge();
    };
  }, [controller]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logs]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        controller.setPreview(null);
        setPanel(null);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const dirs: Record<string, [number, number, string]> = {
        ArrowLeft: [-0.66, 0, 'смотрит влево'],
        ArrowRight: [0.66, 0, 'смотрит вправо'],
        ArrowUp: [0, -0.4, 'смотрит вверх'],
        ArrowDown: [0, 0.44, 'смотрит вниз'],
      };
      if (dirs[e.key]) {
        e.preventDefault();
        const [y, p, label] = dirs[e.key];
        controller.lookAt(y, p, { duration: 1.9, label });
      } else if (e.key === ' ') {
        e.preventDefault();
        controller.blink();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        controller.nictitate(0.92);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [controller]);

  const handleExport = (kind: 'python' | 'ansi' | 'ansi256' | 'text' | 'copy' | 'png') => {
    const handle = canvasHandleRef.current;
    if (kind === 'python') {
      downloadFile('eye.py', eyePy, 'text/x-python;charset=utf-8');
      appendLog('eye.py сохранён. запуск: python eye.py (0 зависимостей, Windows/Unix).', 'sys');
      return;
    }
    if (!handle) return;
    if (kind === 'ansi') {
      downloadFile('uncanny-eye.ans', handle.renderer.toANSI('truecolor'));
      appendLog('сохранён uncanny-eye.ans — откройте командой cat uncanny-eye.ans.', 'sys');
    } else if (kind === 'ansi256') {
      downloadFile('uncanny-eye-256.ans', handle.renderer.toANSI('ansi256'));
      appendLog('сохранён uncanny-eye-256.ans (xterm-256).', 'sys');
    } else if (kind === 'text') {
      downloadFile('uncanny-eye.txt', handle.renderer.toText());
      appendLog('сохранён чистый ASCII без цветов: uncanny-eye.txt.', 'sys');
    } else if (kind === 'copy') {
      navigator.clipboard
        ?.writeText(handle.renderer.toANSI(config.colorMode))
        .then(() => appendLog('ANSI-кадр скопирован в буфер обмена.', 'sys'))
        .catch(() => appendLog('браузер запретил доступ к буферу обмена.', 'error'));
    } else if (kind === 'png') {
      handle.canvas?.toBlob((blob) => blob && downloadFile('uncanny-eye.png', blob, 'image/png'));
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
    if (res.action === 'help') setPanel('help');
    else if (res.action === 'studio') setPanel('studio');
    else if (res.action === 'api') setPanel('api');
    else if (res.action === 'fullscreen') document.documentElement.requestFullscreen?.().catch(() => undefined);
    else if (res.action === 'python') handleExport('python');
    else if (res.action === 'ansi') handleExport('ansi');
    else if (res.action === 'ansi256') handleExport('ansi256');
    else if (res.action === 'text') handleExport('text');
    else if (res.action === 'copy') handleExport('copy');
    else if (res.action === 'snapshot') handleExport('png');
  };

  const activeEmotion = EMOTIONS[config.emotion];
  const activeStyle = GLYPH_STYLES[config.glyphStyle];
  const activeColor = COLOR_MODES[config.colorMode];
  const voidRgb = activeColor.voidBg;

  const chip = (active: boolean) =>
    `border px-2 py-1 text-[10.5px] leading-none transition-colors whitespace-nowrap ${
      active
        ? 'border-[#d1aa68] bg-[#d1aa68] font-semibold text-[#120e08]'
        : 'border-[#22262e] bg-[#101217] text-[#a9afb8] hover:border-[#4c5360] hover:text-[#ece7de]'
    }`;

  const tabBtn = (id: DockTab, label: string, Icon: typeof Sparkles) => {
    const active = tab === id;
    return (
      <button
        onClick={() => {
          setTab(id);
          if (collapsed) setCollapsed(false);
        }}
        className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-[10.5px] font-medium uppercase tracking-[0.12em] transition-colors ${
          active && !collapsed
            ? 'border-[#d1aa68] text-[#f0d399]'
            : 'border-transparent text-[#787f8a] hover:text-[#cfd4dc]'
        }`}
      >
        <Icon className="h-3.5 w-3.5" />
        {label}
      </button>
    );
  };

  const nudgeGaze = (nx: number, ny: number) => {
    controller.setTarget(nx, ny, { duration: 2.8, pin: config.behavior === 'manual' });
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#060709] font-mono text-[#e4dfd6]">
      {/* -------------------------------------------------- terminal top bar */}
      <header className="flex h-10 shrink-0 items-center gap-2.5 border-b border-[#1b1e24] bg-[#0b0c0f] px-3">
        <div className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#7a3e38]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#9a733b]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#4b6352]" />
        </div>

        <div className="flex items-center gap-2 border border-[#22262e] bg-[#060709] px-2.5 py-1 text-[11px]">
          <span
            className="pulse-dot h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: powered ? activeEmotion.accent : '#4a4f57' }}
          />
          <span className="text-[#e6e1d8]">uncanny-eye</span>
          <span className="hidden text-[#6f7680] sm:inline">— образец · pid 1977</span>
        </div>

        <div className="ml-auto hidden text-[10px] tracking-[0.14em] text-[#666d78] lg:block">
          {activeStyle.en.toUpperCase()} × {activeColor.en.toUpperCase()} · {telemetry.cols}×{telemetry.rows} · 0 КАРТИНОК
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setPanel(panel === 'studio' ? null : 'studio')}
            title="Студия режимов (8×10 сочетаний)"
            className={`flex h-7 items-center gap-1.5 border px-2 text-[10.5px] transition-colors ${
              panel === 'studio'
                ? 'border-[#d1aa68] bg-[#1e1a12] text-[#f0d399]'
                : 'border-[#22262e] bg-[#111318] text-[#b4bac2] hover:border-[#4c5360] hover:text-[#ece7de]'
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">студия</span>
          </button>
          <button
            onClick={() => setPanel(panel === 'api' ? null : 'api')}
            title="API для AI-агента и eye.py"
            className={`flex h-7 items-center gap-1.5 border px-2 text-[10.5px] transition-colors ${
              panel === 'api'
                ? 'border-[#d1aa68] bg-[#1e1a12] text-[#f0d399]'
                : 'border-transparent text-[#8c939d] hover:bg-[#171a21] hover:text-[#ece7de]'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">API / eye.py</span>
          </button>
          <button
            onClick={() => setPanel(panel === 'help' ? null : 'help')}
            title="Команды и клавиши"
            className="flex h-7 w-7 items-center justify-center text-[#8c939d] transition-colors hover:bg-[#171a21] hover:text-[#ece7de]"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
          <button
            onClick={() => document.documentElement.requestFullscreen?.().catch(() => undefined)}
            title="Полный экран"
            className="flex h-7 w-7 items-center justify-center text-[#8c939d] transition-colors hover:bg-[#171a21] hover:text-[#ece7de]"
          >
            <Maximize className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => {
              if (powered) setPowered(false);
              else {
                setPowered(true);
                controller.reboot();
                appendLog('процесс перезапущен. организм пробуждается.', 'sys');
              }
            }}
            title={powered ? 'Остановить процесс' : 'Запустить снова'}
            className="flex h-7 w-7 items-center justify-center text-[#8c939d] transition-colors hover:bg-[#171a21] hover:text-[#ece7de]"
          >
            <Power className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* -------------------------------------------------- central organism */}
      <main
        className="relative min-h-[46dvh] flex-1 overflow-hidden"
        style={{ backgroundColor: `rgb(${voidRgb[0]},${voidRgb[1]},${voidRgb[2]})` }}
      >
        <EyeCanvas
          ref={canvasHandleRef}
          controller={controller}
          powered={powered}
          onTelemetry={setTelemetry}
          className="h-full w-full"
        />

        {/* Subtle HUD corners */}
        <div className="pointer-events-none absolute left-4 top-3 text-[11px] leading-relaxed text-[#7c838d]">
          <div>
            <span className="text-[#d1aa68]">$</span> python eye.py --style {config.glyphStyle} --color {config.colorMode} --fill {config.cellFill}
          </div>
          <div className="hidden text-[10px] text-[#555c66] sm:block">
            [самостоятельный символьный организм · только ASCII и ANSI-цвет]
          </div>
        </div>

        <div className="pointer-events-none absolute right-4 top-3 text-right text-[11px] leading-relaxed">
          <div className="flex items-center justify-end gap-2 text-[#ddd7cc]">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full" style={{ backgroundColor: activeEmotion.accent }} />
            <span>{telemetry.activity}</span>
          </div>
          <div className="text-[10px] text-[#757c86]">
            {activeEmotion.label} {config.emotion === 'neutral' ? '' : `${Math.round(config.intensity * 100)}% · `}
            зрачок {telemetry.pupilMm.toFixed(1)} мм ({telemetry.pupilShape}) · {telemetry.fps} fps
          </div>
        </div>

        <div className="pointer-events-none absolute bottom-3 left-4 hidden text-[10px] text-[#535a64] lg:block">
          курсор — взгляд · клик в центр — ткнуть · колесо — зум · Space — моргнуть · M — третье веко
        </div>
        <div className="pointer-events-none absolute bottom-3 right-4 hidden text-[10px] text-[#535a64] sm:block">
          морганий {telemetry.blinkCount} · плёнка {telemetry.nictitateCount} · кадр {telemetry.frameMs.toFixed(0)} мс
        </div>

        {!powered && (
          <div className="absolute inset-0 flex flex-col items-start justify-center gap-3 bg-[#060709]/96 px-8">
            <div className="text-[12px] text-[#6d747e]">$ python eye.py</div>
            <div className="text-[12px] text-[#b0b6be]">створки сомкнулись. процесс остановлен, терминал восстановлен.</div>
            <button
              onClick={() => {
                setPowered(true);
                controller.reboot();
              }}
              className="mt-2 flex items-center gap-2 border border-[#d1aa68] px-3 py-2 text-[12px] text-[#d1aa68] hover:bg-[#d1aa68] hover:text-[#120e08]"
            >
              <Power className="h-3.5 w-3.5" /> запустить снова<span className="caret">▊</span>
            </button>
          </div>
        )}
      </main>

      {/* -------------------------------------------------- bottom dock */}
      <section className="shrink-0 border-t border-[#1b1e24] bg-[#0b0c0f]">
        <div className="grid lg:grid-cols-[minmax(320px,38%)_1fr]">
          {/* Left: terminal log + interactive prompt */}
          <div className="flex min-w-0 flex-col border-b border-[#1b1e24] lg:border-b-0 lg:border-r">
            {!collapsed && (
              <div ref={logRef} className="h-[92px] overflow-y-auto px-3.5 pb-1 pt-2 text-[11.5px] leading-[18px] term-scroll">
                {logs.map((l) => (
                  <div
                    key={l.id}
                    className={
                      l.kind === 'input'
                        ? 'text-[#ebe6dd]'
                        : l.kind === 'eye'
                          ? 'text-[#c9b48d]'
                          : l.kind === 'api'
                            ? 'text-[#7dbdb0]'
                            : l.kind === 'error'
                              ? 'text-[#cc786a]'
                              : 'text-[#6e7580]'
                    }
                  >
                    {l.kind === 'input' && <span className="text-[#d1aa68]">$ </span>}
                    {l.text}
                  </div>
                ))}
              </div>
            )}
            <form
              className="flex h-10 items-center gap-2 border-t border-[#171a20] px-3.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (command.trim()) {
                  historyRef.current.unshift(command.trim());
                  historyIdxRef.current = -1;
                }
                runCommand(command);
                setCommand('');
              }}
            >
              <Terminal className="h-3.5 w-3.5 shrink-0 text-[#d1aa68]" />
              <span className="hidden shrink-0 text-[11px] text-[#6d747e] sm:inline">you@specimen:~$</span>
              <input
                ref={inputRef}
                value={command}
                onChange={(e) => {
                  setCommand(e.target.value);
                  controller.noticeTyping(e.target.value.length);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Tab') {
                    e.preventDefault();
                    const low = command.toLowerCase();
                    const hit = CLI_COMPLETIONS.find((c) => c.startsWith(low) && c !== low);
                    if (hit) setCommand(hit);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    historyIdxRef.current = Math.min(historyRef.current.length - 1, historyIdxRef.current + 1);
                    if (historyRef.current[historyIdxRef.current]) setCommand(historyRef.current[historyIdxRef.current]);
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    historyIdxRef.current = Math.max(-1, historyIdxRef.current - 1);
                    setCommand(historyIdxRef.current < 0 ? '' : historyRef.current[historyIdxRef.current]);
                  }
                }}
                placeholder="help, emotion rage, style etching, color biolum… (Tab)"
                className="min-w-0 flex-1 bg-transparent text-[12px] text-[#f0ebe2] outline-none placeholder:text-[#4e555f]"
                aria-label="Команда организму"
                autoComplete="off"
                spellCheck={false}
              />
              <span className="caret text-[#d1aa68]">▊</span>
            </form>
          </div>

          {/* Right: tabbed controls + quick action bar */}
          <div className="flex min-w-0 flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#171a20] px-2">
              <div className="flex items-center">
                {tabBtn('emotions', 'Эмоции', Sparkles)}
                {tabBtn('visual', 'Символы и цвет', Palette)}
                {tabBtn('behavior', 'Поведение', SlidersHorizontal)}
              </div>
              <div className="flex items-center gap-1 py-1 pr-1">
                <button className={chip(false)} onClick={() => controller.blink()} title="Моргнуть (Space)">
                  <Eye className="inline h-3 w-3 align-[-1px]" /> <span className="hidden sm:inline">моргнуть</span>
                </button>
                <button className={chip(false)} onClick={() => controller.nictitate(0.95)} title="Третье веко (M)">
                  <Layers className="inline h-3 w-3 align-[-1px]" /> <span className="hidden sm:inline">плёнка</span>
                </button>
                <button
                  className={chip(false)}
                  onClick={() => {
                    controller.startle(1);
                    appendLog('вздрогнуло! короткое замирание.', 'eye');
                  }}
                  title="Вспугнуть"
                >
                  <Zap className="inline h-3 w-3 align-[-1px]" /> <span className="hidden sm:inline">бу!</span>
                </button>
                <button className={chip(false)} onClick={() => handleExport('ansi')} title="Сохранить кадр .ans">
                  <Download className="inline h-3 w-3 align-[-1px]" /> .ans
                </button>
                <button
                  onClick={() => setCollapsed((c) => !c)}
                  title={collapsed ? 'Развернуть панель' : 'Свернуть панель (режим наблюдения)'}
                  className="ml-0.5 flex h-6 w-6 items-center justify-center border border-[#22262e] bg-[#101217] text-[#8b929c] hover:text-[#ece7de]"
                >
                  {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {!collapsed && (
              <div className="max-h-[34dvh] overflow-y-auto px-3.5 py-2.5 term-scroll lg:max-h-[126px]">
                {tab === 'emotions' && (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap gap-1">
                      {EMOTION_LIST.map((em) => {
                        const active = config.emotion === em.id;
                        return (
                          <button
                            key={em.id}
                            title={em.cue}
                            onClick={() => controller.setEmotion(em.id)}
                            className={`flex items-center gap-1.5 border px-2 py-1 text-[10.5px] leading-none transition-colors ${
                              active
                                ? 'border-[#d1aa68] bg-[#1e1a12] font-semibold text-[#f3dfb8]'
                                : 'border-[#20242c] bg-[#101217] text-[#a9afb8] hover:border-[#4b5260] hover:text-[#ece7de]'
                            }`}
                          >
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: em.accent }} />
                            {em.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-0.5 text-[10px] text-[#838a94]">
                      <label className="flex min-w-[200px] flex-1 items-center gap-2.5">
                        <span className="shrink-0 uppercase tracking-[0.12em]">интенсивность</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round(config.intensity * 100)}
                          onChange={(e) => controller.setIntensity(Number(e.target.value) / 100)}
                          className="w-full max-w-[200px]"
                        />
                        <span className="w-8 text-right text-[#d8d2c7]">{Math.round(config.intensity * 100)}%</span>
                      </label>
                      <button
                        onClick={() => controller.setConfig({ autoReturn: !config.autoReturn })}
                        className={`flex items-center gap-1.5 border px-2 py-1 text-[10px] ${
                          config.autoReturn
                            ? 'border-[#d1aa68]/70 bg-[#1c1811] text-[#e8cb92]'
                            : 'border-[#20242c] bg-[#101217] text-[#7f8690]'
                        }`}
                      >
                        <Activity className="h-3 w-3" /> авто-возврат: {config.autoReturn ? 'вкл' : 'выкл'}
                      </button>
                      <span className="hidden text-[#666d78] xl:inline">{activeEmotion.cue}</span>
                    </div>
                  </div>
                )}

                {tab === 'visual' && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="mr-1 text-[9.5px] uppercase tracking-[0.14em] text-[#6d747e]">символы:</span>
                      {GLYPH_STYLE_LIST.map((st) => (
                        <button
                          key={st.id}
                          onMouseEnter={() => controller.setPreview({ glyphStyle: st.id })}
                          onMouseLeave={() => controller.setPreview(null)}
                          onClick={() => {
                            controller.setPreview(null);
                            controller.setStyle(st.id);
                          }}
                          className={chip(config.glyphStyle === st.id)}
                          title={st.desc}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="mr-1 text-[9.5px] uppercase tracking-[0.14em] text-[#6d747e]">цвет:</span>
                      {COLOR_MODE_LIST.map((cm) => (
                        <button
                          key={cm.id}
                          onMouseEnter={() => controller.setPreview({ colorMode: cm.id })}
                          onMouseLeave={() => controller.setPreview(null)}
                          onClick={() => {
                            controller.setPreview(null);
                            controller.setColorMode(cm.id);
                          }}
                          className={`flex items-center gap-1.5 border px-2 py-1 text-[10.5px] leading-none transition-colors ${
                            config.colorMode === cm.id
                              ? 'border-[#d1aa68] bg-[#1e1a12] font-semibold text-[#f3dfb8]'
                              : 'border-[#20242c] bg-[#101217] text-[#a9afb8] hover:border-[#4b5260] hover:text-[#ece7de]'
                          }`}
                          title={cm.desc}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ background: cm.stops[cm.stops.length - 2] }}
                          />
                          {cm.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5">
                      <div className="flex items-center gap-1">
                        <span className="mr-1 text-[9.5px] uppercase tracking-[0.14em] text-[#6d747e]">фон:</span>
                        {CELL_FILLS.map((f) => (
                          <button
                            key={f.id}
                            onMouseEnter={() => controller.setPreview({ cellFill: f.id })}
                            onMouseLeave={() => controller.setPreview(null)}
                            onClick={() => {
                              controller.setPreview(null);
                              controller.setCellFill(f.id);
                            }}
                            className={chip(config.cellFill === f.id)}
                            title={f.desc}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="mr-0.5 text-[9.5px] uppercase tracking-[0.14em] text-[#6d747e]">радужка:</span>
                        {IRIS_LIST.map((ir) => (
                          <button
                            key={ir.id}
                            title={ir.label}
                            onMouseEnter={() => controller.setPreview({ iris: ir.id })}
                            onMouseLeave={() => controller.setPreview(null)}
                            onClick={() => {
                              controller.setPreview(null);
                              controller.setIris(ir.id);
                            }}
                            className={`h-4 w-4 border ${config.iris === ir.id ? 'scale-110 border-[#f0ebe2]' : 'border-[#2e333c]'}`}
                            style={{
                              background: `radial-gradient(circle, #060709 0 28%, ${ir.swatch} 36% 80%, #101216 100%)`,
                            }}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="mr-0.5 text-[9.5px] uppercase tracking-[0.14em] text-[#6d747e]">ткань:</span>
                        {ORGANISM_LIST.map((org) => (
                          <button
                            key={org.id}
                            title={org.label}
                            onMouseEnter={() => controller.setPreview({ organism: org.id })}
                            onMouseLeave={() => controller.setPreview(null)}
                            onClick={() => {
                              controller.setPreview(null);
                              controller.setOrganism(org.id);
                            }}
                            className={`h-4 w-5 border ${config.organism === org.id ? 'border-[#f0ebe2]' : 'border-[#2e333c]'}`}
                            style={{ backgroundColor: org.swatch }}
                          />
                        ))}
                      </div>
                      <button
                        onClick={() => setPanel('studio')}
                        className="ml-auto text-[10px] text-[#d1aa68] underline decoration-[#d1aa68]/40 underline-offset-4 hover:text-[#f0d399]"
                      >
                        открыть студию →
                      </button>
                    </div>
                  </div>
                )}

                {tab === 'behavior' && (
                  <div className="grid gap-3 md:grid-cols-[1.15fr_1fr_auto]">
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1">
                        {BEHAVIOR_MODES.map((bm) => (
                          <button
                            key={bm.id}
                            title={bm.desc}
                            onClick={() => controller.setBehavior(bm.id)}
                            className={chip(config.behavior === bm.id)}
                          >
                            {bm.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          onClick={() => controller.setConfig({ showFilaments: !config.showFilaments })}
                          className={chip(config.showFilaments)}
                        >
                          нити и реснички
                        </button>
                        <button
                          onClick={() => controller.setConfig({ showMembrane: !config.showMembrane })}
                          className={chip(config.showMembrane)}
                        >
                          третье веко
                        </button>
                        <button
                          onClick={() => controller.setConfig({ showSpores: !config.showSpores })}
                          className={chip(config.showSpores)}
                        >
                          споры
                        </button>
                        <button
                          onClick={() => controller.reset()}
                          title="Сбросить настройки"
                          className="flex items-center gap-1 border border-[#22262e] bg-[#101217] px-2 py-1 text-[10px] text-[#838a94] hover:text-[#ece7de]"
                        >
                          <RotateCcw className="h-3 w-3" /> сброс
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[9.5px] text-[#838a94]">
                      <label className="flex flex-col gap-0.5">
                        <span className="flex justify-between"><span>зрачок</span><span className="text-[#d6d0c5]">{config.pupilScale.toFixed(2)}×</span></span>
                        <input type="range" min={45} max={185} value={Math.round(config.pupilScale * 100)}
                          onChange={(e) => controller.setConfig({ pupilScale: Number(e.target.value) / 100 })} />
                      </label>
                      <label className="flex flex-col gap-0.5">
                        <span className="flex justify-between"><span>свет</span><span className="text-[#d6d0c5]">{Math.round(config.light * 100)}%</span></span>
                        <input type="range" min={0} max={100} value={Math.round(config.light * 100)}
                          onChange={(e) => controller.setConfig({ light: Number(e.target.value) / 100 })} />
                      </label>
                      <label className="flex flex-col gap-0.5">
                        <span className="flex justify-between"><span>скорость</span><span className="text-[#d6d0c5]">{config.speed.toFixed(1)}×</span></span>
                        <input type="range" min={20} max={250} value={Math.round(config.speed * 100)}
                          onChange={(e) => controller.setConfig({ speed: Number(e.target.value) / 100 })} />
                      </label>
                      <label className="flex flex-col gap-0.5">
                        <span className="flex justify-between"><span>моргание</span><span className="text-[#d6d0c5]">{config.blinkRate.toFixed(1)}×</span></span>
                        <input type="range" min={10} max={300} value={Math.round(config.blinkRate * 100)}
                          onChange={(e) => controller.setConfig({ blinkRate: Number(e.target.value) / 100 })} />
                      </label>
                      <label className="col-span-2 flex flex-col gap-0.5">
                        <span className="flex justify-between"><span>органичность поведения</span><span className="text-[#d6d0c5]">{Math.round(config.organicity * 100)}%</span></span>
                        <input type="range" min={0} max={100} value={Math.round(config.organicity * 100)}
                          onChange={(e) => controller.setConfig({ organicity: Number(e.target.value) / 100 })} />
                      </label>
                    </div>

                    {/* Compact directional gaze pad */}
                    <div className="hidden grid-cols-3 gap-0.5 self-center md:grid" aria-label="Направление взгляда">
                      <span />
                      <button onClick={() => nudgeGaze(0, -0.85)} className="flex h-6 w-6 items-center justify-center border border-[#22262e] bg-[#101217] text-[#9aa0a8] hover:border-[#d1aa68] hover:text-[#f0d399]" title="Вверх"><ArrowUp className="h-3 w-3" /></button>
                      <span />
                      <button onClick={() => nudgeGaze(-0.92, 0)} className="flex h-6 w-6 items-center justify-center border border-[#22262e] bg-[#101217] text-[#9aa0a8] hover:border-[#d1aa68] hover:text-[#f0d399]" title="Влево"><ArrowLeft className="h-3 w-3" /></button>
                      <button onClick={() => nudgeGaze(0, 0)} className="flex h-6 w-6 items-center justify-center border border-[#22262e] bg-[#101217] text-[#9aa0a8] hover:border-[#d1aa68] hover:text-[#f0d399]" title="В центр"><CircleDot className="h-3 w-3" /></button>
                      <button onClick={() => nudgeGaze(0.92, 0)} className="flex h-6 w-6 items-center justify-center border border-[#22262e] bg-[#101217] text-[#9aa0a8] hover:border-[#d1aa68] hover:text-[#f0d399]" title="Вправо"><ArrowRight className="h-3 w-3" /></button>
                      <span />
                      <button onClick={() => nudgeGaze(0, 0.85)} className="flex h-6 w-6 items-center justify-center border border-[#22262e] bg-[#101217] text-[#9aa0a8] hover:border-[#d1aa68] hover:text-[#f0d399]" title="Вниз"><ArrowDown className="h-3 w-3" /></button>
                      <span />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* -------------------------------------------------- modals & studio */}
      {panel === 'studio' && (
        <VisualStudioModal config={config} controller={controller} onClose={() => setPanel(null)} />
      )}
      {panel === 'help' && <HelpModal onRun={runCommand} onClose={() => setPanel(null)} />}
      {panel === 'api' && (
        <ApiDocsModal controller={controller} onExport={handleExport} onClose={() => setPanel(null)} />
      )}
    </div>
  );
}
