// Lámina de lesiones de la goma en el estudio: graining, ampollas y planos, de leve a extremo.
// node tools/gomas-foto.mjs out=shots/gomas [casos=grain,flatx]
import fs from 'node:fs';
import path from 'node:path';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((s) => s.split('=')));
const out = args.out || 'shots/gomas';
const CASES = {
  sano: { wear: 0.2 }, grain: { wear: 0.15, grain: 0.05 }, grainx: { wear: 0.2, grain: 0.4 },
  bl: { wear: 0.4, blister: 0.08 }, blx: { wear: 0.5, blister: 0.5 },
  flat: { wear: 0.15, flat: 0.05 }, flatx: { wear: 0.2, flat: 0.4 },
  lluvia: { compound: 'I', wear: 0.3, flat: 0.2, blister: 0.2 },
  girando: { wear: 0.2, grain: 0.1, blister: 0.1, flat: 0.1, speed: 250 },
};
const zero = { compound: 'M', wear: 0, grain: 0, blister: 0, flat: 0, speed: 0, light: args.light || 'flat', hud: 0 };
await acquireGPU();
let server, browser;
try {
  server = await serve(); browser = await launch();
  const page = await browser.newPage({ viewport: { width: 720, height: 540 } });
  const fail = (m) => { console.error(m); process.exitCode = 1; };
  page.on('pageerror', (e) => fail(e.message));
  page.on('console', (m) => { if (m.type() === 'error') fail(m.text()); });
  await page.goto(server.url + 'tools/carview.html?d=0');
  await page.waitForFunction(() => window.carview, null, { timeout: 30000 });
  for (const name of args.casos ? args.casos.split(',') : Object.keys(CASES)) for (const view of ['band', 'bandRear']) {
    await page.evaluate((o) => window.carview.configure(o), { ...zero, ...CASES[name], view });
    if (CASES[name].speed) await page.waitForTimeout(250);
    fs.mkdirSync(path.join(out, name), { recursive: true });
    await page.screenshot({ path: path.join(out, name, `aur-0-${view}.png`) });
  }
} finally { await browser?.close(); server?.close(); releaseGPU(); }
