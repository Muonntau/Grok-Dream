import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const base = process.env.DREAM_URL ?? 'http://127.0.0.1:4173/';
const shots = new Set(['hub', 'attention', 'ascent', 'galaxy', 'nave', 'bloch', 'dyson', 'differentiality']);

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome',
  headless: true,
  args: [
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--enable-webgl',
    '--disable-dev-shm-usage',
  ],
});

const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
});

await mkdir('/opt/cursor/artifacts', { recursive: true });
await page.goto(base, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForFunction(() => window.__GROK_DREAM__?.sample?.().varied === true, null, { timeout: 20000 });
await page.waitForTimeout(900);
await page.screenshot({ path: '/opt/cursor/artifacts/01-hub.png' });

const ids = await page.evaluate(() => window.__GROK_DREAM__.catalog);
const results = [];

for (const id of ids) {
  const before = await page.evaluate(() => window.__GROK_DREAM__.reacted);
  await page.click(`[data-enter="${id}"]`);
  await page.waitForFunction((experience) => {
    const dream = window.__GROK_DREAM__;
    return dream?.mode === experience && dream.sample().varied === true;
  }, id, { timeout: 25000 });
  if (shots.has(id)) {
    if (id !== 'differentiality') await page.waitForTimeout(900);
    const order = ['attention', 'ascent', 'galaxy', 'nave', 'bloch', 'dyson', 'differentiality'];
    const index = order.indexOf(id) + 2;
    await page.screenshot({ path: `/opt/cursor/artifacts/${String(index).padStart(2, '0')}-${id}.png` });
  }
  await page.mouse.move(760, 340);
  await page.mouse.down();
  await page.mouse.move(980, 460, { steps: 10 });
  await page.mouse.up();
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(180);
  await page.keyboard.up('KeyD');
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(280);
  const after = await page.evaluate(() => ({
    reacted: window.__GROK_DREAM__.reacted,
    sample: window.__GROK_DREAM__.sample(),
    mode: window.__GROK_DREAM__.mode,
  }));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__GROK_DREAM__?.mode === 'hub' && window.__GROK_DREAM__.sample().varied, null, {
    timeout: 15000,
  });
  const reacted = after.reacted > before;
  results.push({ id, reacted, varied: after.sample.varied, mode: after.mode, sig: after.sample.sig });
  if (!reacted) errors.push(`input: ${id} did not react (${before} -> ${after.reacted})`);
}

await page.setViewportSize({ width: 390, height: 844 });
await page.reload({ waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__GROK_DREAM__?.sample?.().varied === true, null, { timeout: 20000 });
await page.waitForTimeout(700);
await page.screenshot({ path: '/opt/cursor/artifacts/09-hub-mobile.png' });
const mobileBefore = await page.evaluate(() => window.__GROK_DREAM__.reacted);
await page.click('[data-enter="nave"]');
await page.waitForFunction(() => window.__GROK_DREAM__?.mode === 'nave' && window.__GROK_DREAM__.sample().varied, null, { timeout: 20000 });
await page.screenshot({ path: '/opt/cursor/artifacts/10-nave-mobile.png' });
await page.mouse.move(200, 420);
await page.mouse.down();
await page.mouse.move(300, 520, { steps: 6 });
await page.mouse.up();
await page.keyboard.press('ArrowUp');
await page.waitForTimeout(200);
const mobileAfter = await page.evaluate(() => window.__GROK_DREAM__.reacted);
if (mobileAfter <= mobileBefore) errors.push('input: mobile nave did not react');
const fps = await page.evaluate(() => new Promise((resolve) => {
  const start = performance.now();
  let frames = 0;
  function tick(now) {
    frames += 1;
    if (now - start >= 900) resolve(frames / ((now - start) / 1000));
    else requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}));
results.push({ id: 'mobile-nave', reacted: mobileAfter > mobileBefore, varied: true, mode: 'nave', fps: Math.round(fps) });
if (fps < 4) errors.push(`fps: nave mobile ${fps.toFixed(1)}`);

console.log(JSON.stringify({ results, errors }, null, 2));
await browser.close();
if (errors.length || results.some((item) => !item.reacted || !item.varied)) process.exit(1);
