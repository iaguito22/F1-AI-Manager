// Dónde se va el tiempo de un fotograma: mide procesador y total (con gl.finish) quitando piezas una a una.
//   node tools/render/prof.mjs track=gp views="chase;heli" [q=high] [wx=wet] [t=15]
import { acquireGPU, releaseGPU, serve, launch } from '../lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
await acquireGPU({ exclusive: true }); const srv = await serve(), b = await launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
try {
  for (const track of (a.track || 'gp').split(',')) {
    const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); await p.goto(srv.url + '?' + new URLSearchParams({ track, autostart: 'RACE', laps: '10', wx: a.wx || 'dry', q: a.q || 'high' })); await p.waitForFunction(() => window.__app && window.__dir && window.__sim?.session, null, { timeout: 60000 });
    await p.evaluate((t) => { for (let i = 0; i < t * 60; i++) __app.stepOnce(); __dir.setAuto(false); __dir.focus = __sim.raceOrder?.[0] || __sim.cars[0]; }, +(a.t || 15));
    for (const v of (a.views || 'chase;heli').split(';')) {
      await p.evaluate((v) => { __dir.type = v; __dir.first = true; }, v); await p.waitForTimeout(700);
      const r = await p.evaluate(async () => {
        const R = __render, gl = R.renderer.getContext(), px = new Uint8Array(4), real = R.render, focus = null, out = []; let args; const wait = () => new Promise(requestAnimationFrame);
        const fin = () => { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
        const med = (l) => l.sort((x, y) => x - y)[l.length >> 1];
        // se congela la escena: se repite el mismo fotograma
        R.render = (...q) => { args = q; real(...q); }; await wait(); await wait();
        const run = (name, on, off, n = 14) => { on?.(); real(...args); fin(); const cpu = [], tot = []; for (let i = 0; i < n; i++) { const t0 = performance.now(); real(...args); const t1 = performance.now(); fin(); cpu.push(t1 - t0); tot.push(performance.now() - t0); } off?.(); const i = R.renderer.info.render; out.push(`${name.padEnd(26)} js ${med(cpu).toFixed(1)}  total ${med(tot).toFixed(1)} ms   ${i.calls} llamadas ${(i.triangles / 1e6).toFixed(2)} Mtri`); };
        const S = R.renderer.shadowMap, sc = R.scene, L = R.sun.lights;
        run('todo'); run('sin sombras (sin repintar)', () => { S.autoUpdate = false; }, () => { S.autoUpdate = true; });
        run('solo posproceso', () => { R._skip = true; }, () => { R._skip = false; });
        const hide = (name, f) => { const h = []; run(name, () => sc.traverse((o) => { if (o.visible && (o.isMesh || o.isPoints) && f(o)) { o.visible = false; h.push(o); } }), () => h.forEach((o) => { o.visible = true; })); };
        hide('sin público', (o) => o.name === 'publico'); hide('sin transparentes', (o) => [].concat(o.material).some((m) => m.transparent)); hide('sin suelo (road)', (o) => o.material.defines && 'ROAD' in o.material.defines); hide('sin coches', (o) => o.layers.mask === 2); hide('sin instanciados', (o) => o.isInstancedMesh);
        // los que más triángulos piden
        const T = {}; sc.traverseVisible((o) => { if (!o.isMesh || !o.geometry) return; const g = o.geometry, n = ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : g.instanceCount !== undefined && isFinite(g.instanceCount) ? g.instanceCount : 1), k = (o.name || o.material.name || o.material.type) + ' ' + g.type; (T[k] ||= [0, 0]); T[k][0] += n; T[k][1]++; });
        R.render = real; return out.join('\n') + '\n' + Object.entries(T).sort((x, y) => y[1][0] - x[1][0]).slice(0, 8).map(([k, [n, c]]) => `   ${(n / 1e3).toFixed(0)} k tri en ${c} mallas: ${k}`).join('\n');
      });
      console.log(`== ${track} ${v}\n${r}`);
    }
    await p.close();
  }
} finally { await b.close(); srv.close(); releaseGPU(); } process.exit(0);
