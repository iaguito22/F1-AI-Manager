// Prueba del modo foto: congela en t, aplica ajustes, captura la página con el panel y guarda el archivo que descargaría el jugador.
// node tools/photo.mjs track=gp t=40 wx=dry back=1.2 cam=track  -> shots/show/photo/*.png
import fs from 'node:fs';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
const A = Object.fromEntries(process.argv.slice(2).map((s) => s.split(/=(.*)/s).slice(0, 2)));
const { track = 'gp', wx = 'dry', q = 'high', cam = 'track', out = 'shots/show/photo', name = `${track}-${wx}-${cam}` } = A, set = JSON.parse(A.set || '{}'); fs.mkdirSync(out, { recursive: true });
let server, br; await acquireGPU();
try {
  server = await serve(); br = await launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio'] });
  const p = await br.newPage({ viewport: { width: 1600, height: 900 } }), err = []; p.on('response', (r) => { if (r.status() === 404 && /\.js$/.test(r.url())) { console.error('fatal404: falta ' + r.url()); process.exit(1); } }); p.on('pageerror', (e) => err.push(e.stack)); p.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.location().url) && err.push(m.text()));
  await p.goto(`${server.url}?track=${track}&autostart=RACE&laps=10&wx=${wx}&q=${q}&seed=${A.seed || 417}`); await p.waitForFunction(() => window.__sim?.session, null, { timeout: 200000 });
  await p.evaluate(({ t, cam, pos }) => { const a = __app; for (let k = 0; k < (t - 9) * 60; k++) a.stepOnce(); for (let k = 0; k < 540; k++) { a.stepOnce(); if (k % 1.5 < 1) a.replay.record(); } __dir.setAuto(false); __dir.setFocus(__sim.raceOrder[pos]); __dir.setType(cam); }, { t: +(A.t || 40), cam, pos: +(A.pos || 3) });
  await p.waitForTimeout(2500); await p.keyboard.press('f'); await p.waitForTimeout(400);
  const info = await p.evaluate(({ back, set, orbit }) => { const P = __app.photo, t0 = performance.now(), o = __app.roll; __app.roll = (...x) => { const s = performance.now(); o(...x); window.__roll = performance.now() - s; }; P.seek(P.t - back); Object.assign(P.S, set); P.apply();
    if (orbit) { const [az, h, r] = orbit, c = __dir.controls, v = __vis[__dir.focus.i].root, y = v.rotation.y + az; c.target.copy(v.position); c.target.y += 0.5; __dir.cam.position.set(v.position.x + Math.sin(y) * r, v.position.y + h, v.position.z + Math.cos(y) * r); } return { on: P.on, count: __app.replay.count, simT: __sim.t }; }, { back: +(A.back || 0.5), set, orbit: A.orbit && A.orbit.split(',').map(Number) });
  await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/${name}-panel.png` });
  await p.keyboard.press('Enter'); await p.waitForFunction(() => __app.photo.blob, null, { timeout: 15000 });
  const r = await p.evaluate(async () => { const b = __app.photo.blob, u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { d: btoa(s), size: __app.photo.lastSize, roll: window.__roll, t: __sim.t }; });
  fs.writeFileSync(`${out}/${name}.png`, Buffer.from(r.d, 'base64')); await p.waitForTimeout(300); await p.keyboard.press('f'); await p.waitForTimeout(700);
  const end = await p.evaluate(() => ({ on: __app.photo.on, type: __dir.type, t: __sim.t, cv: [__renderer.domElement.width, __renderer.domElement.height] }));
  console.log(JSON.stringify({ info, size: r.size, rollMs: Math.round(r.roll), tFoto: r.t, end })); if (err.length) console.log([...new Set(err)].slice(0, 4).join('\n'));
} finally { await br?.close(); server?.close(); releaseGPU(); }
