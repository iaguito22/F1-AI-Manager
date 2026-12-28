// Lo que cuesta dibujar las gomas: GPU (primer plano, ms por fotograma) y CPU (22 coches en el pool, ms por actualización).
// node tools/gomas-coste.mjs [antes=carpeta]   la carpeta lleva otra versión de rubber.js, wheels.js y carModel.js
// Las versiones se alternan por rondas en el mismo navegador, y se da la mediana.
import fs from 'node:fs';
import path from 'node:path';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((s) => s.split('=')));
const versions = { ahora: null };
for (const dir of (args.antes || '').split(',').filter(Boolean)) versions[path.basename(dir)] = dir;
await acquireGPU({ exclusive: true });
let server, browser;
try {
  server = await serve(); browser = await launch();
  const pages = {};
  for (const [name, dir] of Object.entries(versions)) {
    const page = pages[name] = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    page.on('pageerror', (e) => { console.error(name, e.message); process.exitCode = 1; });
    page.on('console', (m) => { if (m.type() === 'error') { console.error(name, m.text()); process.exitCode = 1; } });
    if (dir) for (const f of ['rubber.js', 'wheels.js', 'carModel.js']) await page.route('**/js/car/' + f + '*', (r) => r.fulfill({ body: fs.readFileSync(path.join(dir, f), 'utf8'), contentType: 'text/javascript' }));
    if (dir) await page.route('**/js/carModel.js', (r) => r.fulfill({ body: fs.readFileSync(path.join(dir, 'carModel.js'), 'utf8'), contentType: 'text/javascript' }));
    await page.goto(server.url + 'tools/carview.html?d=0&hud=0');
    await page.waitForFunction(() => window.carview, null, { timeout: 30000 });
    await page.evaluate(async () => {
      const THREE = await import('three'), M = await import('/js/carModel.js'), { DRIVERS, teamById } = await import('/js/teams.js');
      const { renderer, scene } = window.carview, gl = renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
      // Solo la rueda delantera izquierda, llenando la pantalla: el peor caso para el sombreado.
      window.gpu = async (w, dt) => {
        const car = window.carview.car, cam = new THREE.PerspectiveCamera(20, 16 / 9, 0.05, 50);
        cam.position.set(0.86, 0.5, 3.6); cam.lookAt(0.8, 0.36, 1.8);
        const state = { v: 60, tyre: { c: 'M', wear: 0.2 }, w: [0, 1, 2, 3].map(() => ({ wear: 0.2, omega: dt ? 160 : 0, ...w })) };
        car.update(state, { dt, time: 1, steer: 0, lod: 0, studio: true });
        const q = [];
        for (let i = 0; i < 14; i++) {
          const id = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, id);
          for (let k = 0; k < 6; k++) renderer.render(scene, cam);
          gl.endQuery(ext.TIME_ELAPSED_EXT); q.push(id); gl.flush();
          await new Promise((r) => setTimeout(r));
        }
        const out = [];
        for (const id of q.slice(2)) { while (!gl.getQueryParameter(id, gl.QUERY_RESULT_AVAILABLE)) await new Promise((r) => setTimeout(r, 1)); out.push(gl.getQueryParameter(id, gl.QUERY_RESULT) / 6e6); }
        return med(out);
      };
      let pool, vis; const room = new THREE.Scene(), far = new THREE.PerspectiveCamera();
      window.cpu = () => {
        if (!pool) { vis = DRIVERS.slice(0, 22).map((d) => M.buildCar(teamById[d.team], d)); vis.forEach((V, i) => { V.root.position.x = i * 3; room.add(V.root); }); pool = M.createCarPool(room, vis); }
        const st = vis.map(() => ({ v: 60, tyre: { c: 'M', wear: 0.2 }, w: [0, 1, 2, 3].map(() => ({ wear: 0.2, omega: 160, grain: 0.05, blister: 0.03, flat: 0.04 })) }));
        // El reloj del navegador redondea a 0,1 ms: se suman 200 pasadas.
        const move = () => { for (let k = 0; k < 22; k++) vis[k].update(st[k], { dt: 1 / 60, time: 1, steer: 0, lod: 0 }); }, N = 200;
        const run = (f) => { const t = performance.now(); for (let i = 0; i < N; i++) f(); return (performance.now() - t) / N; };
        move(); pool.update(); return [run(move), run(() => pool.update())];
      };
    });
  }
  const none = { grain: 0, blister: 0, flat: 0 }, bad = { grain: 0.2, blister: 0.2, flat: 0.1 };
  const cases = { sana: [none, 0], 'dañada girando': [bad, 1 / 60], 'dañada parada': [bad, 0], 'graining girando': [{ ...none, grain: 0.03 }, 1 / 60] };
  const R = {}, med = (a) => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(3);
  const put = (n, k, v) => ((R[n] ??= {})[k] ??= []).push(v);
  for (let round = 0; round < 7; round++) for (const [name, page] of Object.entries(pages)) {
    await page.bringToFront();
    for (const [k, c] of Object.entries(cases)) put(name, 'GPU ' + k, await page.evaluate((c) => window.gpu(...c), c));
    const [u, p] = await page.evaluate(() => window.cpu()); put(name, 'CPU coches', u); put(name, 'CPU pool', p);
    put(name, 'mapa al cargar', await page.evaluate(async (k) => { const M = await import('/js/car/rubber.js?frio' + k); if (!M.scars) return 0; const t = performance.now(); M.scars(); return performance.now() - t; }, round));
  }
  for (const n in R) for (const k in R[n]) R[n][k] = med(R[n][k]);
  console.table(R);
} finally { await browser?.close(); server?.close(); releaseGPU(); }
