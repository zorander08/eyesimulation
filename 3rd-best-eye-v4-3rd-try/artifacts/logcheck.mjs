import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('http://127.0.0.1:4175/index.html');
await page.waitForFunction(() => !!window.__UNCANNY_EYE__, { timeout: 20000 });
await page.waitForTimeout(500);
const res = await page.evaluate(() => {
  const eye = window.__UNCANNY_EYE__;
  const samples = {};
  samples.shortHelp = eye.command('help');
  samples.unknownCyr = eye.command('привет');
  samples.longCyr = eye.command('привет ' + 'я'.repeat(430) + ' ёж');
  samples.longAscii = eye.command('x'.repeat(900));
  return samples;
});
for (const [k, v] of Object.entries(res)) console.log(k, '=>', v.ok, '|', String(v.message).slice(0, 160), '| len', String(v.message).length, '| action', v.action || '(none)');
await browser.close();
