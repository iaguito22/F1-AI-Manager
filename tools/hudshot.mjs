// Capturas de la página entera (con interfaz) durante una carrera real. node tools/hudshot.mjs track=gp t=60 n=4 every=6 [size=1600x900] [eval=js]
import fs from 'node:fs';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
const A = Object.fromEntries(process.argv.slice(2).map((s) => s.split(/=(.*)/s).slice(0, 2))), { track = 'gp', wx = 'dry', start = 'RACE', out = 'shots/show/hud', name = `${track}-${start}-${wx}` } = A, [width, height] = (A.size || '1600x900').split('x').map(Number);
fs.mkdirSync(out, { recursive: true }); let server, br; await acquireGPU();
try {
  server = await serve(); br = await launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio'] });
  const p = await br.newPage({ viewport: { width, height } }), err = new Set(); p.on('response', (r) => { if (r.status() === 404 && /\.js$/.test(r.url())) { console.error('fatal404: falta ' + r.url()); process.exit(1); } }); p.on('pageerror', (e) => err.add(e.stack)); p.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.location().url) && err.add(m.text()));
  await p.goto(`${server.url}?track=${track}&autostart=${start}&laps=${A.laps || 10}&wx=${wx}&q=${A.q || 'high'}&seed=${A.seed || 417}`); await p.waitForFunction(() => window.__sim?.session, null, { timeout: 200000 });
  await p.evaluate((t) => { for (let k = 0; k < t * 60; k++) __app.stepOnce(); }, +(A.t || 60)); if (A.eval) await p.evaluate(A.eval);
  for (let i = 0; i < +(A.n || 3); i++) { await p.waitForTimeout(1000 * (A.every || 5)); await p.screenshot({ path: `${out}/${name}-${i}.png` }); }
  if (A.log) console.log(JSON.stringify(await p.evaluate(A.log))); if (err.size) console.log([...err].slice(0, 5).join('\n'));
} finally { await br?.close(); server?.close(); releaseGPU(); }
