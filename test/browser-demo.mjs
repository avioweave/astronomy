// Headless browser check for the demo: no console errors, canvas actually draws, event presets look sane.
//   NODE_PATH=/home/ai/dev/anywhere-store/node_modules node test/browser-demo.mjs [baseUrl] [outDir] [--gpu]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const args = process.argv.slice(2);
const pos = args.filter((a) => !a.startsWith('--'));
const base = (pos[0] || 'http://127.0.0.1:18771').replace(/\/$/, '');
const out = pos[1] || path.resolve('test/out');
const gpu = args.includes('--gpu');
fs.mkdirSync(out, { recursive: true });

const launchArgs = gpu
  ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launchArgs });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(base + '/docs/', { waitUntil: 'load' });
// Sanity-check this is actually OUR demo before trusting anything below --
// window.demo is a convention shared by several AvioWeave repos' own demos
// (different schema/renderer each), so a stale/wrong server on `base`
// (e.g. a leftover static server from an unrelated repo still listening on
// the default port) would otherwise silently run every check against the
// WRONG page's window.demo and report misleading "canvas fully black"
// failures that look like a real app bug but are actually just "we never
// loaded this repo's page" (confirmed hitting this exact failure mode
// during the 2027-01-01 cross-audit).
const title = await page.title();
if (!title.includes('AvioWeave Astronomy')) {
  throw new Error(
    `test/browser-demo.mjs: page at ${base}/docs/ is not this repo's demo ` +
      `(document.title was "${title}", expected it to include "AvioWeave Astronomy"). ` +
      `Check you passed the right baseUrl / started the right static server.`,
  );
}
await page.waitForFunction(() => window.demo, null, { timeout: 120000 });
await page.evaluate(() => window.demo.pause());

async function readPixels() {
  return page.evaluate(() => {
    const { renderer } = window.demo;
    const gl = renderer.getContext();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const n = 9, pts = [];
    for (let i = 0; i < n; i++) {
      const x = Math.floor(w * (0.2 + 0.6 * (i % 3) / 2)), y = Math.floor(h * (0.2 + 0.6 * Math.floor(i / 3) / 2));
      const px = new Uint8Array(4); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      pts.push([...px]);
    }
    return pts;
  });
}
function summarize(pts) {
  const nonBlack = pts.filter(([r, g, b]) => r + g + b > 4).length;
  const distinct = new Set(pts.map((p) => p.join(','))).size;
  return { nonBlack, distinct };
}

const fails = [];
async function shot(name, setArgs) {
  await page.evaluate((a) => window.demo.set(a), setArgs);
  const px = await readPixels();
  const s = summarize(px);
  await page.screenshot({ path: path.join(out, name + '.png') });
  console.log(name.padEnd(20), JSON.stringify(s));
  if (s.nonBlack < 1) fails.push(`${name}: canvas looks fully black (${JSON.stringify(s)})`);
  return s;
}

await shot('default', { time: '2026-12-29T23:00:00Z' });
await shot('daytime', { time: '2026-12-29T17:00:00Z' });
await shot('eclipse2024', { event: 'eclipse2024' });
await shot('eclipse2026', { event: 'eclipse2026' });
await shot('lunar2025', { event: 'lunar2025' });
await shot('perseids', { event: 'perseids' });
await shot('aurora', { event: 'aurora' });
await shot('iss', { event: 'iss' });
await shot('telescope', { event: 'telescope' });
await shot('bortle1', { bortle: 1, time: '2026-12-29T23:00:00Z' });
await shot('bortle9', { bortle: 9, time: '2026-12-29T23:00:00Z' });

await page.evaluate(() => window.demo.advance(60 * 60, 300)); // advance 1 hour
await shot('after-advance', {});

console.log('console errors:', errors.length);
for (const e of errors.slice(0, 20)) console.log('  ERR:', e);
if (errors.length) fails.push(`${errors.length} console errors`);

fs.writeFileSync(path.join(out, 'result.json'), JSON.stringify({ fails, errors }, null, 2));
await browser.close();
if (fails.length) { console.log('FAILS:', fails); process.exit(1); }
console.log('OK');
