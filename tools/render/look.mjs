// Revisión rápida de imagen: varios circuitos y muchas vistas con un solo navegador; si la carga falla, sale en segundos.
//   node tools/render/look.mjs track=gp,night views="chase;heli;1200,25,6,1270;tcam@focus=3" [wx=wet] [t=15] [q=high] [out=shots/x] [eval=código] [perf=1]
// vista: nombre de cámara, o s,d,h[,s de la mira,d de la mira,h de la mira,fov]
import fs from 'node:fs'; import path from 'node:path';
import { acquireGPU, releaseGPU, serve, launch } from '../lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return i < 0 ? [x, '1'] : [x.slice(0, i), x.slice(i + 1)]; }));
const out = a.out || 'shots', [W, H] = (a.size || '1600x900').split('x').map(Number), perf = a.perf === '1'; fs.mkdirSync(out, { recursive: true });
await acquireGPU({ exclusive: perf }); const t00 = Date.now();
const srv = await serve(), b = await launch(perf ? { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit'] } : {});
let code = 0;
for (const track of (a.track || 'gp').split(',')) {
  const p = await b.newPage({ viewport: { width: W, height: H } }), errs = new Set();
  const err = (m) => { if (errs.has(m)) return; errs.add(m); if (errs.size < 8) console.log('ERROR', m.slice(0, 1500)); };
  p.on('pageerror', (e) => err(e.stack || e.message)); p.on('console', (m) => { if ((m.type() === 'error' || /THREE|WebGL/.test(m.text())) && !/favicon|fonts\.g/.test(m.text() + m.location().url)) err(m.text()); });
  try {
    const t0 = Date.now(); await p.goto(srv.url + '?' + new URLSearchParams({ track, autostart: a.start || 'RACE', laps: a.laps || '10', wx: a.wx || 'dry', q: a.q || 'high' }));
    await p.waitForFunction(() => (window.__app && window.__dir && window.__sim?.session) || /^Error/.test(document.getElementById('loadMsg')?.textContent || ''), null, { timeout: +(a.wait || 60) * 1000 });
    const bad = await p.evaluate(() => (window.__app ? '' : document.getElementById('loadMsg').textContent)); if (bad) throw new Error(bad);
    const load = ((Date.now() - t0) / 1000).toFixed(1);
    await p.evaluate((t) => { for (let i = 0; i < t * 60 && !__sim.session.done; i++) __app.stepOnce(); __dir.setAuto(false); __dir.focus = __sim.raceOrder?.[0] || __sim.cars[0]; __dir._upd = __dir.update; }, +(a.t || 15));
    if (a.eval) console.log('eval:', JSON.stringify(await p.evaluate(a.eval)));
    if (a.hud !== '1') await p.addStyleTag({ content: '#hud,.modal,#mgr{display:none!important}' });
    let n = 0;
    for (const vw of (a.views || 'chase').split(';')) {
      let [v, opt] = vw.split('@'); if (v[0] === '#') v = await p.evaluate(([k, i, b, q]) => { const w = __world, a = k === 'marshal' ? [w.marshal[i].s, 12] : w.spots[k][i % w.spots[k].length], n = +(b || 16), d = a[1]; return [a[0] - n, Math.sign(d) * Math.max(0, Math.abs(d) - (+q || 14)), 2.2, a[0], d, a[2] ?? 2, 45].join(); }, v.slice(1).split('.'));   // «#tv.0.16.10»: mueble, número, metros antes, metros hacia la pista
      const num = v.split(',').map(Number), fixed = num.length > 1;
      await p.evaluate(({ v, num, fixed, opt }) => {
        const f = /focus=(\d+)/.exec(opt || ''); __dir.focus = f ? __sim.raceOrder?.[+f[1]] || __sim.cars[+f[1]] : __sim.raceOrder?.[0] || __sim.cars[0];
        if (!fixed) { __dir.update = __dir._upd; __dir.type = v; __dir.first = true; return; }
        const T = __app.T, P = [0, 0, 0], [s, d, h, ls = s + 60, ld = 0, lh = 0.5, fov = 50] = num; T.pos(s, d, P); const c = [P[0], P[1] + h, P[2]]; T.pos(ls, ld, P); const l = [P[0], P[1] + lh, P[2]];
        if (/sol/.test(opt || '')) { const D = __world.sunDir, k = +(/sol(-?[\d.]+)/.exec(opt)?.[1] || 0) * Math.PI / 180, x = D.x * Math.cos(k) - D.z * Math.sin(k), z = D.x * Math.sin(k) + D.z * Math.cos(k), q = Math.hypot(x, z); l[0] = c[0] + x / q * 50; l[2] = c[2] + z / q * 50; l[1] = c[1] + 50 * lh; }   // «@sol20»: de cara al sol, girada 20°; h de la mira = pendiente
        __dir.type = 'track'; __dir.update = function () { const m = this.cam; m.position.set(...c); m.fov = fov; m.updateProjectionMatrix(); m.lookAt(...l); };
      }, { v, num, fixed, opt });
      await p.waitForTimeout(perf ? 1500 : 900);
      const st = await p.evaluate(async (ms) => { const ts = []; let t0 = performance.now(), l = t0; while (l - t0 < ms) { const n = await new Promise((ok) => { const f0 = __render.frames, t0 = performance.now(), w = (t) => (__render.frames === f0 && t - t0 < 1000 ? requestAnimationFrame(w) : ok(t)); requestAnimationFrame(w); }); ts.push(n - l); l = n; } ts.sort((x, y) => x - y); const i = __renderer.info; return `${(1000 * ts.length / (l - t0)).toFixed(0)} fps · p95 ${ts[Math.floor(ts.length * 0.95)].toFixed(1)} ms · ${i.render.calls} llamadas · ${(i.render.triangles / 1e6).toFixed(2)} Mtri · ${i.memory.textures} tex`; }, perf ? 3500 : 400);
      const f = path.join(out, `${track}-${++n}-${fixed ? 'fija' : v}.png`); await p.screenshot({ path: f }); console.log(f, '·', st);
    }
    console.log(`${track}: carga ${load} s`);
  } catch (e) { code = 1; console.log('FALLO', track, String(e.message).slice(0, 600), '|', await p.evaluate(() => document.getElementById('loadMsg')?.textContent).catch(() => '')); }
  if (errs.size) code = 1; await p.close();
}
await b.close(); srv.close(); releaseGPU(); console.log(((Date.now() - t00) / 1000).toFixed(0) + ' s'); process.exit(code);
