// Coste de cada parte de una ciudad: tiempo de procesador y total por fotograma quitando piezas una a una.
//   node tools/ciudad/perfil.mjs track=urban views="chase;1500,26,6,1560" [q=high] [size=1600x900] [excl=0]
import { acquireGPU, releaseGPU, serve, launch } from '../lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; })), [W, H] = (a.size || '1600x900').split('x').map(Number);
await acquireGPU({ exclusive: a.excl !== '0' }); const srv = await serve(), b = await launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
try {
  const p = await b.newPage({ viewport: { width: W, height: H } }); await p.goto(srv.url + '?' + new URLSearchParams({ track: a.track || 'urban', autostart: 'RACE', laps: '10', wx: 'dry', q: a.q || 'high' })); await p.waitForFunction(() => window.__app && window.__sim?.session, null, { timeout: 90000 });
  await p.evaluate((t) => { for (let i = 0; i < t * 60; i++) __app.stepOnce(); __dir.setAuto(false); __dir.focus = __sim.raceOrder?.[0] || __sim.cars[0]; __dir._upd = __dir.update; }, +(a.t || 20));
  for (const v of (a.views || 'chase').split(';')) {
    await p.evaluate((v) => {
      const n = v.split(',').map(Number); if (n.length < 2) { __dir.update = __dir._upd; __dir.type = v; __dir.first = true; return; }
      const T = __app.T, [s, d, h, ls = s + 60, ld = 0, lh = 1, fov = 50] = n, c = T.pos(s, d), l = T.pos(ls, ld); __dir.update = function () { const m = this.cam; m.position.set(c[0], c[1] + h, c[2]); m.fov = fov; m.updateProjectionMatrix(); m.lookAt(l[0], l[1] + lh, l[2]); };
    }, v); await p.waitForTimeout(900); if (a.evalv) console.log(await p.evaluate((await import("fs")).readFileSync(a.evalv, "utf8")));
    console.log(`== ${v}\n` + await p.evaluate(async () => {
      const R = __render, gl = R.renderer.getContext(), px = new Uint8Array(4), real = R.render, out = [], wait = () => new Promise(requestAnimationFrame); let args; const fin = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), med = (l) => l.sort((x, y) => x - y)[l.length >> 1];
      let ts = [], l0 = performance.now(); for (let i = 0; i < 90; i++) { const n = await wait(); ts.push(n - l0); l0 = n; } out.push('fotograma real: ' + med(ts).toFixed(1) + ' ms');
      R.render = (...q) => { args = q; real(...q); }; await wait(); await wait();
      const run = (name, on, off, n = 12) => { on?.(); real(...args); fin(); const c = [], t = []; for (let i = 0; i < n; i++) { const t0 = performance.now(); real(...args); const t1 = performance.now(); fin(); c.push(t1 - t0); t.push(performance.now() - t0); } const I = R.renderer.info.render; out.push(`${name.padEnd(26)} cpu ${med(c).toFixed(1)}  total ${med(t).toFixed(1)} ms  ${I.calls} llamadas  ${(I.triangles / 1e6).toFixed(2)} Mtri`); off?.(); };
      const D = (o) => o.material?.defines || {}, hide = (name, f) => { const h = []; run(name, () => __scene.traverse((o) => { if (o.visible && (o.isMesh || o.isPoints) && f(o)) { o.visible = false; h.push(o); } }), () => h.forEach((o) => { o.visible = true; })); };
      run('todo'); const S = R.renderer.shadowMap; run('sin repintar sombras', () => { S.autoUpdate = false; }, () => { S.autoUpdate = true; });
      hide('sin agua (ni reflejo)', (o) => o.material?.uniforms?.tW); hide('sin módulos', (o) => 'C_MODULE' in D(o)); hide('sin fachadas planas', (o) => 'C_FLAT' in D(o)); hide('sin tejados y monumentos', (o) => 'C_STATIC' in D(o)); hide('sin hojas', (o) => 'C_LEAF' in D(o)); hide('sin piezas', (o) => 'C_INST' in D(o) && !('C_MODULE' in D(o))); hide('sin público', (o) => o.name === 'publico'); hide('sin terreno', (o) => o === __world.terrain); hide('sin nada de ciudad', (o) => o.material?.userData?.city || o.material?.uniforms?.tW || o.name === 'publico');
      R.render = real; return out.join('\n');
    }));
  }
} finally { await b.close(); srv.close(); releaseGPU(); } process.exit(0);
