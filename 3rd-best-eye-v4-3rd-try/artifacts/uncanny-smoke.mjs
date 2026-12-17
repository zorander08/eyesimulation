import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); console.log('[console]', m.type(), m.text().slice(0, 400)); });
page.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message); });
await page.goto('http://127.0.0.1:4175/index.html', { waitUntil: 'load' });
try {
  await page.waitForSelector('canvas[role="img"]', { timeout: 20000 });
} catch (e) {
  console.log('CANVAS_NOT_FOUND', e.message);
  console.log('BODY_TEXT', (await page.locator('body').innerText()).slice(0, 1500));
  await page.screenshot({ path: 'artifacts/smoke-failure.png' });
  await browser.close();
  process.exit(1);
}
await page.waitForTimeout(1800);
console.log('title:', await page.title());
console.log('body chars:', (await page.locator('body').innerText()).length);
console.log('body text head:', (await page.locator('body').innerText()).slice(0, 900).replace(/\n/g, ' | '));
const stats = await page.evaluate(() => {
  const c = document.querySelector('canvas');
  const ctx = c.getContext('2d');
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  let sum = 0, max = 0, nonblack = 0;
  for (let i = 0; i < data.length; i += 4 * 97) { const v = data[i] + data[i + 1] + data[i + 2]; sum += v; if (v > max) max = v; if (v > 24) nonblack++; }
  const eye = window.__UNCANNY_EYE__;
  return { w: c.width, h: c.height, avg: sum / (data.length / (4 * 97)), max, nonblack, samples: data.length / (4 * 97), apiVersion: eye?.version, apiKeys: eye ? Object.keys(eye).length : 0, telemetry: eye?.getTelemetry() };
});
console.log('stats:', JSON.stringify({ ...stats, telemetry: { fps: stats.telemetry?.fps, renderFps: stats.telemetry?.renderFps, frameMs: stats.telemetry?.frameMs, p95Ms: stats.telemetry?.p95Ms, cols: stats.telemetry?.cols, rows: stats.telemetry?.rows, usedAtlas: stats.telemetry?.usedAtlas, activity: stats.telemetry?.activity } }, null, 2));
await page.screenshot({ path: 'artifacts/desktop.png' });
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
