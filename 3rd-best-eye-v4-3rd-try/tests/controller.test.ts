import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ANATOMY_INDEX,
  BUILTIN_PRESETS,
  DEFAULT_CONFIG,
  EMOTION_LIST,
  EyeController,
  WASM_SHA256,
  WASM_VERSION,
  sanitizeConfig,
  type AnatomyId,
  type EmotionId,
  type EyeConfig,
  type LogEntry,
} from '@/eye';

const ANATOMIES_FOR_TESTS: AnatomyId[] = ['entity', 'masculine', 'feminine'];

const controllers: EyeController[] = [];

async function make(initial?: Partial<EyeConfig>): Promise<EyeController> {
  const cfg = sanitizeConfig({ ...DEFAULT_CONFIG, ...(initial ?? {}) });
  const ctrl = await EyeController.create(cfg);
  controllers.push(ctrl);
  return ctrl;
}

afterEach(() => {
  while (controllers.length) controllers.pop()?.dispose();
});

function frame(ctrl: EyeController, steps = 1, cols = 64, rows = 32) {
  for (let i = 0; i < steps; i += 1) ctrl.stepAndShade(cols, rows, cols * 4, rows * 8, 4, 8, 1, 1 / 60);
  const f = ctrl.readPixelFrame();
  return { w: f.pw, h: f.ph, bytes: Uint8Array.from(f.rgba) };
}

describe('EyeController ↔ embedded Rust/WASM', () => {
  it('boots, logs the embedded module fingerprint and exposes version metadata', async () => {
    const ctrl = await make();
    expect(ctrl.getConfig().seed).toBe(1977);
    const logs = ctrl.getLogs();
    expect(logs.length).toBeGreaterThan(0);
    expect(logs[0].text).toContain(WASM_VERSION);
    expect(logs[0].text).toContain(WASM_SHA256.slice(0, 12));
    expect(ctrl.getTelemetry().activity.length).toBeGreaterThan(0);
  });

  it('is deterministic with a fixed seed: identical pixel buffers across two instances', async () => {
    const run = async () => {
      const ctrl = await make({
        seed: 4242,
        anatomy: 'feminine',
        renderMode: 'pixel',
        pixelMode: 'halfblock',
        behavior: 'manual',
        emotion: 'neutral',
      });
      ctrl.setEmotion('strongly-in-love', { intensity: 0.9 });
      const out: Uint8Array[] = [];
      for (let i = 0; i < 4; i += 1) out.push(frame(ctrl, 6).bytes);
      return out;
    };
    const a = await run();
    const b = await run();
    for (let i = 0; i < a.length; i += 1) expect(Array.from(a[i])).toEqual(Array.from(b[i]));
  });

  it('renders all 3 anatomies × 12 emotions as non-blank pixel frames', async () => {
    const ctrl = await make({ renderMode: 'pixel', pixelMode: 'halfblock', behavior: 'manual' });
    for (const anatomy of ANATOMIES_FOR_TESTS) {
      ctrl.setAnatomy(anatomy, { applyLook: true });
      for (const { id } of EMOTION_LIST) {
        ctrl.setEmotion(id as EmotionId, { intensity: 0.95 });
        const f = frame(ctrl, 2, 48, 24);
        expect(f.bytes.byteLength, `${anatomy}/${id} buffer size`).toBe(f.w * f.h * 4);
        let bright = 0;
        for (let i = 0; i < f.bytes.length; i += 4 * 11) {
          if (f.bytes[i] + f.bytes[i + 1] + f.bytes[i + 2] > 30) bright += 1;
        }
        expect(bright, `${anatomy}/${id} must not be blank`).toBeGreaterThan(4);
      }
    }
  });

  it('keeps emergency slit for rage and symmetric heart weighting for strongly-in-love (telemetry)', async () => {
    const ctrl = await make({ renderMode: 'pixel', behavior: 'manual', seed: 7 });
    ctrl.setEmotion('rage', { intensity: 1 });
    frame(ctrl, 30, 64, 32);
    expect(ctrl.getTelemetry().slitWeight).toBeGreaterThan(0.5);
    ctrl.setEmotion('strongly-in-love', { intensity: 1 });
    frame(ctrl, 60, 64, 32);
    expect(ctrl.getTelemetry().heartWeight).toBeGreaterThan(0.5);
  });

  it('accepts an 1800-byte Cyrillic command without corrupting the scratch buffer or the engine', async () => {
    const ctrl = await make();
    const long = `неведомо ${'я'.repeat(888)} ёж`;
    expect(long.length).toBeLessThanOrEqual(900);
    expect(new TextEncoder().encode(long).byteLength).toBeGreaterThan(1024);
    const bad = ctrl.executeCommand(long);
    expect(bad.ok).toBe(false);
    expect(bad.message).toContain('Неизвестная команда');
    // Still alive and responsive afterwards:
    const help = ctrl.executeCommand('help');
    expect(help.ok).toBe(true);
    expect(help.message).toContain('anatomy <entity|masculine|feminine>');
    // A long custom glyph string (multi-byte UTF-8) is also safe:
    ctrl.setCustomGlyphs('🙂'.repeat(180) + '漢'.repeat(60), { activate: true });
    ctrl.stepAndShade(48, 24, 288, 288, 6, 12, 1, 1 / 60);
    const f = ctrl.readAsciiFrame();
    expect(f.cols).toBeGreaterThan(10);
    expect(Array.from(f.chars).some((cp) => cp !== 0 && cp !== 32)).toBe(true);
  });

  it('does not require a server: presets, custom skins and deletion stay in localStorage', async () => {
    const fetchSpy = typeof globalThis.fetch === 'function' ? vi.spyOn(globalThis, 'fetch') : null;
    const ctrl = await make();
    expect(ctrl.getConfig().seed).toBe(1977);
    const total = ctrl.listPresets().length;
    expect(total).toBeGreaterThanOrEqual(BUILTIN_PRESETS.length);

    const saved = ctrl.savePreset('Мой тестовый взгляд');
    expect(ctrl.listPresets()).toHaveLength(total + 1);
    expect(ctrl.listPresets().some((p) => p.id === saved.id)).toBe(true);
    expect(localStorage.getItem('uncanny-eye:presets:v4')).toContain(saved.id);

    // Built-in presets still apply and mutate the live Rust config.
    const preset = BUILTIN_PRESETS.find((p) => p.emotion === 'strongly-in-love') ?? BUILTIN_PRESETS[0];
    expect(ctrl.applyPreset(preset.id)).toBe(true);
    if (preset.emotion) expect(ctrl.getConfig().emotion).toBe(preset.emotion);

    const skins = ctrl.saveCustomSkin('Тёплый фарфор');
    expect(skins.length).toBeGreaterThan(0);
    expect(ctrl.saveCustomSkin('Второй').length).toBe(2);

    expect(ctrl.deletePreset(saved.id).some((p) => p.id === saved.id)).toBe(false);
    expect(ctrl.deleteCustomSkin(skins[0].id).length).toBe(1);
    expect(fetchSpy?.mock.calls.length ?? 0).toBe(0);
  });

  it('exports ASCII/text/ANSI from the live frame and reports the pixel size after rendering', async () => {
    const ctrl = await make({ renderMode: 'ascii', anatomy: 'masculine', behavior: 'manual', seed: 5 });
    ctrl.setEmotion('focus', { intensity: 0.8 });
    for (let i = 0; i < 4; i += 1) ctrl.stepAndShade(80, 28, 640, 392, 8, 14, 1, 1 / 60);
    const ascii = ctrl.readAsciiFrame();
    expect(ascii.cols).toBeGreaterThan(10);
    expect(ascii.rows).toBeGreaterThan(5);
    expect(Array.from(ascii.chars).some((cp) => cp !== 0 && cp !== 32)).toBe(true);

    const ansi = ctrl.exportANSI('truecolor');
    expect(ansi).toContain('\u001b[');
    expect(ansi.length).toBeGreaterThan(200);
    const text = ctrl.exportText();
    expect(text.split('\n').length).toBeGreaterThan(5);
    // ANSI-256 must produce a different escape sequence than truecolor.
    const ansi256 = ctrl.exportANSI('ansi256');
    expect(ansi256).toContain('\u001b[38;5;');
    expect(ansi256).not.toBe(ansi);
  });

  it('exposes a complete agent facade and answers iframe postMessage requests', async () => {
    const ctrl = await make();
    const detach = ctrl.attachAgentBridge();
    const api = (window as unknown as { __UNCANNY_EYE__: Record<string, unknown> }).__UNCANNY_EYE__;
    expect(api.version).toBe(WASM_VERSION);
    for (const method of [
      'setAnatomy', 'setAnatomyParams', 'applyPreset', 'savePreset', 'deletePreset', 'listPresets', 'setEmotion',
      'pulseEmotion', 'setRageSlit', 'setLoveDilation', 'setHeartPupil', 'triggerTear', 'setBehavior', 'lookAt',
      'setTarget', 'clearGaze', 'setRenderMode', 'setPixelOptions', 'setCellFill', 'setColorMode', 'setBackdrop',
      'setIris', 'setOrganism', 'setSkin', 'setSkinAdjust', 'setSeed', 'setPaused', 'blink', 'startle', 'poke',
      'reboot', 'setConfig', 'getConfig', 'getTelemetry', 'getState', 'exportANSI', 'exportText', 'command', 'reset',
    ]) {
      expect(typeof api[method], `api.${method}`).toBe('function');
    }
    expect(api.irises).toHaveLength(26);
    expect(api.emotions).toHaveLength(12);
    expect(api.skins).toHaveLength(15);

    (api.setEmotion as (e: string, i?: number) => void)('focus', 0.7);
    expect(ctrl.getConfig().emotion).toBe('focus');
    expect((api.getState as () => { config: EyeConfig }).call(api).config.emotion).toBe('focus');

    // The returned state must be a copy: mutating it cannot corrupt controller state.
    const copy = (api.getConfig as () => EyeConfig).call(api);
    copy.anatomy = 'entity';
    expect(ctrl.getConfig().anatomy).not.toBe('entity');

    const received: Array<Record<string, unknown>> = [];
    const postSpy = vi.spyOn(window, 'postMessage').mockImplementation(((message: Record<string, unknown>) => {
      received.push(message);
    }) as unknown as typeof window.postMessage);

    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'uncanny-eye-agent', id: 'req-1', method: 'setRenderMode', args: ['pixel'] },
        source: window,
      }),
    );
    expect(ctrl.getConfig().renderMode).toBe('pixel');
    expect(received.at(-1)).toEqual({ source: 'uncanny-eye', id: 'req-1', result: undefined });

    // Unknown methods and throwing handlers must not break the page; errors are reported, not thrown.
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'uncanny-eye-agent', id: 'req-2', method: 'setRenderMode', args: ['not-a-mode'] },
        source: window,
      }),
    );
    expect(received.at(-1)).toMatchObject({ source: 'uncanny-eye', id: 'req-2' });

    // A genuinely throwing API call is caught, logged and answered with an error object.
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'uncanny-eye-agent', id: 'req-3', method: 'savePreset', args: [[1, 2, 3]] },
        source: window,
      }),
    );
    expect(received.at(-1)).toMatchObject({ source: 'uncanny-eye', id: 'req-3' });
    expect(typeof (received.at(-1) as { error?: unknown }).error).toBe('string');

    const logs: LogEntry[] = ctrl.getLogs();
    expect(logs.some((l) => l.kind === 'api')).toBe(true);

    detach();
    expect((window as unknown as { __UNCANNY_EYE__?: unknown }).__UNCANNY_EYE__).toBeUndefined();
    expect(postSpy).toHaveBeenCalled();
  });

  it('sanitizes hostile/partial config patches and reports WASM memory usage', async () => {
    const ctrl = await make();
    ctrl.setConfig({ iris: 'does-not-exist', skin: 'nope', zoom: 999, density: -5, intensity: 42, seed: 7 } as Partial<EyeConfig>);
    const cfg = ctrl.getConfig();
    expect(cfg.iris).toBe(DEFAULT_CONFIG.iris);
    expect(cfg.zoom).toBeLessThanOrEqual(2);
    expect(cfg.intensity).toBeLessThanOrEqual(1);
    expect(cfg.seed).toBe(7);
    expect(ctrl.getWasmMemoryMb()).toBeGreaterThan(1);
    expect(ANATOMY_INDEX.entity).toBe(0);
  });

  it('runs the real live benchmark without leaving the current config behind', async () => {
    const ctrl = await make({ anatomy: 'masculine', iris: 'steel', renderMode: 'extended', seed: 11 });
    const before = ctrl.getConfig();
    const rows = ctrl.runLiveBenchmark(60);
    expect(rows).toHaveLength(9);
    for (const row of rows) {
      expect(row.avgMs).toBeGreaterThan(0);
      expect(row.p95Ms).toBeGreaterThanOrEqual(row.p50Ms * 0.99);
      expect(row.rendererFps).toBeGreaterThan(0);
      expect(row.resolution).toMatch(/^\d+×\d+$/);
    }
    expect(ctrl.getConfig()).toEqual(before);
  });
});
