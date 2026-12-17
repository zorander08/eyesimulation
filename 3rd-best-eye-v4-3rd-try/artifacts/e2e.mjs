// Extended browser E2E for UNCANNY EYE. Requires Playwright + Chromium (dev-only helper).
// Usage: node artifacts/e2e.mjs http://127.0.0.1:4175/index.html
import { chromium } from 'playwright';

const URL = process.argv[2] || 'http://127.0.0.1:4175/index.html';
const results = [];
let failed = 0;
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const browser = await chromium.launch({ headless: true });

async function boot(viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const errors = [];
  const requests = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector('canvas[role="img"]', { timeout: 30000 });
  await page.waitForFunction(() => !!window.__UNCANNY_EYE__, { timeout: 20000 });
  await page.waitForTimeout(700);
  return { page, errors, requests };
}

// ------------------------------------------------------------------ desktop
{
  const { page, errors, requests } = await boot({ width: 1440, height: 900 });
  const apiInfo = await page.evaluate(() => ({ version: window.__UNCANNY_EYE__.version, keys: Object.keys(window.__UNCANNY_EYE__).length, wasm: window.__UNCANNY_EYE__.wasm }));
  check('WASM core boots and exposes API', apiInfo.version === '4.2.0' && apiInfo.keys > 50, `v${apiInfo.version}, ${apiInfo.keys} members, wasm ${apiInfo.wasm.bytes} bytes`);
  check('all network requests stay same-origin (offline single file)', requests.every((u) => u.startsWith('http://127.0.0.1:4175/') || u.startsWith('data:') || u.startsWith('blob:')), `${requests.length} requests`);

  // Canvas actually painted
  const paint = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let nonblack = 0;
    for (let i = 0; i < d.length; i += 4 * 101) if (d[i] + d[i + 1] + d[i + 2] > 30) nonblack += 1;
    return { w: c.width, h: c.height, nonblack };
  });
  check('canvas shows a painted eye', paint.nonblack > 50, `${paint.w}x${paint.h}, ${paint.nonblack} bright samples`);
  check('canvas is accessible (role=img + aria-label)', await page.locator('canvas[role="img"]').getAttribute('aria-label') !== null);

  // API drives the engine
  const apiState = await page.evaluate(() => {
    const eye = window.__UNCANNY_EYE__;
    eye.setEmotion('rage', 1);
    eye.setAnatomy('masculine');
    eye.setRenderMode('extended');
    eye.setColorMode('biolum');
    eye.setIris('steel');
    eye.setSkin('porcelain-white');
    eye.setPupilShapeForTest = undefined;
    eye.command('pupil slit');
    return eye.getState();
  });
  await page.waitForTimeout(900);
  const tel = await page.evaluate(() => window.__UNCANNY_EYE__.getTelemetry());
  check('agent API mutates config', apiState.config.emotion === 'rage' && apiState.config.anatomy === 'masculine' && apiState.config.renderMode === 'extended' && apiState.config.colorMode === 'biolum' && apiState.config.iris === 'steel' && apiState.config.skin === 'porcelain-white', `emotion=${apiState.config.emotion}, anatomy=${apiState.config.anatomy}, render=${apiState.config.renderMode}`);
  check('pupil shape command applied through Rust engine', apiState.config.anatomyParams.masculine.pupilShape === 'slit', `pupilShape=${apiState.config.anatomyParams.masculine.pupilShape}`);
  check('telemetry is alive (pupil/slit + time advancing)', tel.pupil > 0 && tel.slitWeight > 0 && tel.time > 0, `pupil=${tel.pupil.toFixed(2)}, slit=${tel.slitWeight.toFixed(2)}, time=${tel.time.toFixed(2)}`);

  await page.waitForTimeout(400);
  await page.screenshot({ path: 'artifacts/desktop-extended.png' });

  // Inspector: all seven tabs
  const tabs = ['Обзор', 'Анатомия', 'Рендеринг', 'Эмоции', 'Внешний вид', 'Анимация', 'Кастомизация'];
  for (const title of tabs) {
    const rail = page.locator('nav[aria-label="Навигация панели"] button').filter({ hasText: '' });
    const btn = page.locator(`nav[aria-label="Навигация панели"] button[title^="${title}"]`);
    await btn.first().click();
    await page.waitForTimeout(180);
    const heading = await page.locator('aside h2').first().innerText();
    check(`Inspector tab "${title}" opens`, heading.trim() === title, `heading="${heading.trim()}"`);
  }
  await page.screenshot({ path: 'artifacts/desktop-inspector-customization.png' });

  // Hotkeys: P toggles ASCII/Pixel, Digit2 anatomy, Space blinks
  const before = await page.evaluate(() => window.__UNCANNY_EYE__.getConfig());
  await page.locator('body').click({ position: { x: 600, y: 120 } }).catch(() => {});
  await page.keyboard.press('p');
  await page.waitForTimeout(250);
  const afterP = await page.evaluate(() => window.__UNCANNY_EYE__.getConfig().renderMode);
  check('hotkey P toggles render mode', afterP !== before.renderMode, `${before.renderMode} -> ${afterP}`);
  await page.keyboard.press('p');
  await page.keyboard.press('Digit2');
  await page.waitForTimeout(250);
  const afterDigit = await page.evaluate(() => window.__UNCANNY_EYE__.getConfig());
  check('hotkey 2 selects masculine', afterDigit.anatomy === 'masculine', `anatomy=${afterDigit.anatomy}`);
  const blinkBefore = (await page.evaluate(() => window.__UNCANNY_EYE__.getTelemetry())).blinkCount;
  await page.keyboard.press('Space');
  await page.waitForTimeout(1200);
  const blinkAfter = (await page.evaluate(() => window.__UNCANNY_EYE__.getTelemetry())).blinkCount;
  check('Space triggers a blink in Rust', blinkAfter >= blinkBefore + 1, `${blinkBefore} -> ${blinkAfter}`);

  // Console: long Cyrillic command must not overflow scratch buffer
  await page.keyboard.press('Slash');
  await page.waitForTimeout(250);
  const cliInput = page.locator('form input').first();
  check('console opens with /', await cliInput.isVisible());
  const longCyrillic = 'неведомо ' + 'я'.repeat(888) + ' ёж';
  await cliInput.fill('help');
  await cliInput.press('Enter');
  await page.waitForTimeout(350);
  await cliInput.fill(longCyrillic);
  await cliInput.press('Enter');
  await page.waitForTimeout(500);
  const logText = await page.locator('main .ui-scroll').first().innerText();
  check('console executes "help"', /Команды: anatomy/.test(logText), 'Rust engine returned the help text');
  check('long Cyrillic command survives dynamic strScratch', /Неизвестная команда/.test(logText), `${longCyrillic.length} chars / ${new TextEncoder().encode(longCyrillic).length} UTF-8 bytes accepted and answered`);
  await page.screenshot({ path: 'artifacts/desktop-console.png' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);

  // Zen mode
  await page.keyboard.press('KeyH');
  await page.waitForTimeout(300);
  const zenVisible = await page.locator('button[aria-label="Выйти из Zen-режима и показать интерфейс"]').isVisible();
  const hudHidden = !(await page.locator('text=Загрузка Rust/WASM').first().isVisible().catch(() => false));
  check('H enters Zen and hides the HUD', zenVisible && hudHidden);
  await page.screenshot({ path: 'artifacts/desktop-zen.png' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  // API modal: dialog semantics, focus trap, Escape + focus restore, export PNG
  const apiBtn = page.locator('button[aria-label="Открыть API агента и экспорт"]').first();
  await apiBtn.click();
  await page.waitForTimeout(350);
  const dialog = page.locator('[role="dialog"]');
  check('API modal is role=dialog + aria-modal', (await dialog.getAttribute('aria-modal')) === 'true' && (await dialog.isVisible()));
  const focusInDialog = await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  check('focus moves into the dialog and is trapped (initial)', focusInDialog);
  let trapped = true;
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press('Tab');
    if (!(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')))) { trapped = false; break; }
  }
  check('Tab focus remains inside the modal for 40 presses', trapped);
  await page.screenshot({ path: 'artifacts/desktop-api-modal.png' });
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    page.locator('[role="dialog"] button', { hasText: 'Снимок PNG' }).click(),
  ]);
  check('PNG export triggers a download', /\.png$/.test(download.suggestedFilename()), download.suggestedFilename());
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check('Escape closes the modal and returns focus to the opener', (await dialog.count()) === 0 && (await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'Открыть API агента и экспорт');

  // Help modal opens with ?
  await page.locator('body').click({ position: { x: 620, y: 140 } }).catch(() => {});
  await page.keyboard.press('Shift+Slash');
  await page.keyboard.press('?');
  await page.waitForTimeout(350);
  check('? opens the Help dialog', (await page.locator('[role="dialog"] h2', { hasText: 'Справка' }).count()) === 1);
  await page.screenshot({ path: 'artifacts/desktop-help.png' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);

  // Benchmark modal: real in-browser measurement
  await page.locator('button[aria-label="Открыть замеры производительности"]').first().click();
  await page.waitForTimeout(300);
  await page.locator('[role="dialog"] button', { hasText: 'Запустить замер' }).click();
  await page.waitForSelector('[role="dialog"] table tbody tr', { timeout: 90000 });
  const bench = await page.locator('[role="dialog"] table tbody tr').allInnerTexts();
  check('benchmark modal measures real scenarios', bench.length === 9, `${bench.length} rows; first: ${bench[0].replace(/\s+/g, ' ').slice(0, 90)}`);
  await page.screenshot({ path: 'artifacts/desktop-bench.png' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  check('no console errors during desktop session', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
}

// ------------------------------------------------------------------ mobile
{
  const { page, errors } = await boot({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'artifacts/mobile.png' });
  const openBtn = page.locator('button[aria-label="Открыть инспектор"]').first();
  check('mobile shows the Inspector button', await openBtn.isVisible());
  await openBtn.click();
  await page.waitForTimeout(400);
  const dialog = page.locator('[role="dialog"]');
  check('mobile Inspector opens as an accessible dialog', (await dialog.count()) === 1 && (await dialog.getAttribute('aria-modal')) === 'true' && (await dialog.isVisible()));
  await page.screenshot({ path: 'artifacts/mobile-inspector.png' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  check('Escape closes the mobile Inspector', (await dialog.count()) === 0);
  check('no console errors during mobile session', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
}

await browser.close();
console.log(`\nE2E summary: ${results.length - failed}/${results.length} checks passed`);
process.exit(failed === 0 ? 0 : 1);
