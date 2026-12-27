// Cambios bruscos del decorado al avanzar. En cada punto se dibuja la MISMA vista dos veces: con el detalle (modelos, piezas,
// fachadas) elegido un fotograma antes y con el recién elegido. Lo que difiere es solo lo que cambia de golpe, sin el movimiento.
//   node tools/entorno.mjs track=urban s=900,2600 [m=44 paso=1.1 fov=60 h=1.6 d=0 q=high out=shots/entorno]
//   giro=40 fov=12 paso=0.5  cámara quieta de TV que barre esos grados · zoom=30 fov=60  cámara quieta que cierra el plano
//   sombras=1       cuenta también lo que cambia en las sombras (por defecto se congelan entre las dos vistas)
//   coste=1         ms por fotograma a 1600×900 sobre los mismos puntos (ocupa toda la GPU)
// Resultado por fotograma: % de la imagen (en bloques de 4×4, como lo promedia el ojo) que cambia más de 10/255.
import fs from 'node:fs'; import path from 'node:path';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return i < 0 ? [x, '1'] : [x.slice(0, i), x.slice(i + 1)]; }));
const track = a.track || 'gp', S = (a.s || '900').split(',').map(Number), M = +(a.m || 44), paso = +(a.paso || 1.1), coste = a.coste === '1', out = a.out || 'shots/entorno';
fs.mkdirSync(out, { recursive: true }); await acquireGPU({ exclusive: coste }); let srv, b, code = 0;
try {
  srv = await serve(); b = await launch();
  const p = await b.newPage({ viewport: coste ? { width: 1600, height: 900 } : { width: 960, height: 540 } }), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) errs.push(m.text()); });
  await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__q = []; window.requestAnimationFrame = (f) => (window.__manual ? window.__q.push(f) : raf(f)); window.__raf = raf; });
  await p.goto(`${srv.url}?${new URLSearchParams({ track, autostart: 'RACE', laps: '5', wx: a.wx || 'dry', q: a.q || 'high' })}`);
  await p.waitForFunction(() => window.__app && window.__sim?.session, null, { timeout: 240000 }); await p.addStyleTag({ content: '#hud,.modal,#mgr{display:none!important}' }); await p.waitForTimeout(1500);
  await p.evaluate(async ({ fov, h, d, giro }) => {
    window.__manual = true; await new Promise((r) => setTimeout(r, 200)); let now = performance.now();
    const T = __app.T, P = [0, 0, 0], R = __render; __app.speed = 0;
    for (const v of __vis) v.root.visible = false;
    window.__via = { s: 0, a: 0, s0: 0, fov };
    __dir.update = function () { const c = this.cam || this.camera, v = window.__via; if (giro) { T.pos(v.s0, d, P); c.position.set(P[0], P[1] + h, P[2]); const an = v.a * Math.PI / 180; c.lookAt(P[0] + Math.cos(an) * 100, P[1] + h - 2, P[2] + Math.sin(an) * 100); } else { T.pos(v.s, d, P); c.position.set(P[0], P[1] + h, P[2]); T.pos(v.s + 60, d * 0.5, P); c.lookAt(P[0], P[1] + h, P[2]); } if (c.fov !== v.fov) { c.fov = v.fov; c.updateProjectionMatrix(); } };
    window.__paso = (ms) => { now += ms; const q = window.__q; window.__q = []; for (const f of q) f(now); };
  }, { fov: +(a.fov || 60), h: +(a.h || 1.6), d: +(a.d || 0), giro: +(a.giro || 0) });
  for (const s of S) {
    if (coste) {
      const r = await p.evaluate(async ({ s, M }) => {
        const g = __renderer.getContext(), px = new Uint8Array(4), fin = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px), ts = [], cp = []; let tri = 0, calls = 0; __via.s = __via.s0 = s; for (let k = 0; k < 60; k++) { __paso(16.7); fin(); } await new Promise((r) => setTimeout(r, 100));
        for (let x = 0; x < M; x += 1.1) { __via.s = s + x; const t = performance.now(); __paso(16.7); cp.push(performance.now() - t); fin(); ts.push(performance.now() - t); tri += __renderer.info.render.triangles; calls += __renderer.info.render.calls; }
        const o = (l, q) => { const z = [...l].sort((a, b) => a - b); return +z[Math.floor(z.length * q)].toFixed(2); }; return { ms: o(ts, 0.5), p95: o(ts, 0.95), cpu: o(cp, 0.5), cpu95: o(cp, 0.95), Mtri: +(tri / ts.length / 1e6).toFixed(2), llamadas: Math.round(calls / ts.length) };
      }, { s, M }); console.log(track, 's=' + s, JSON.stringify(r)); continue;
    }
    const t0 = Date.now(), r = await p.evaluate(async ({ s, M, paso, giro, zoom, fov, sombras }) => {
      const bw = 240, bh = 135, N = Math.round((giro || M) / paso), cv = new OffscreenCanvas(bw, bh), g = cv.getContext('2d', { willReadFrequently: true }), src = __renderer.domElement, R = __render; g.imageSmoothingQuality = 'high';
      const read = () => { g.drawImage(src, 0, 0, bw, bh); const D = g.getImageData(0, 0, bw, bh).data, L = new Float32Array(bw * bh * 3); for (let k = 0; k < bw * bh; k++) for (let c = 0; c < 3; c++) L[k * 3 + c] = D[k * 4 + c]; return L; };
      const v = __via, pon = (k) => { v.s0 = s; v.s = s + (giro || zoom ? 0 : k * paso); v.a = giro ? k * paso : 0; v.fov = zoom ? fov * Math.pow(zoom / fov, k / N) : fov; __dir.update(0); (__dir.cam || __dir.camera).updateMatrixWorld(); };
      const foco = __vis[0].root.position; v.fov = fov; pon(0); for (let k = 0; k < 90; k++) __paso(16.7);
      const cx = () => new OffscreenCanvas(src.width, src.height), ca = cx(), cb = cx(), cp = cx(); const res = [], llenos = new Set(); let peor = { n: -1 };
      for (let k = 1; k <= N; k++) {
        pon(k); R.render(1e-4, foco); R.render(1e-4, foco); const A = read(); ca.getContext('2d').drawImage(src, 0, 0); if (!sombras) __renderer.shadowMap.autoUpdate = false;
        __paso(0.01); R.render(1e-4, foco); __renderer.shadowMap.autoUpdate = true; const B = read(); let n = 0, sx = 0, sy = 0; for (let q = 0; q < bw * bh; q++) { const e = Math.max(Math.abs(A[q * 3] - B[q * 3]), Math.abs(A[q * 3 + 1] - B[q * 3 + 1]), Math.abs(A[q * 3 + 2] - B[q * 3 + 2])); if (e > 10) { n++; sx += q % bw; sy += Math.floor(q / bw); } }
        for (const nm of ['bosque', 'suelo']) __scene.getObjectByName(nm)?.traverse((m) => { if (m.isInstancedMesh && m.layers.mask < 512 && m.count && m.count >= m.instanceMatrix.count) llenos.add(nm + ':' + m.id); });
        const o = { k, n, x: n ? Math.round(sx / n * 4) : null, y: n ? Math.round(sy / n * 4) : null }; res.push(o); if (n > peor.n) { peor = o; cb.getContext('2d').drawImage(src, 0, 0); cp.getContext('2d').drawImage(ca, 0, 0); } if (k % 10 === 0) await new Promise((r) => setTimeout(r));
      }
      window.__fotos = [cp, cb]; const T = bw * bh / 100, l = res.map((o) => o.n / T).sort((a, b) => a - b); return { media: +(l.reduce((a, b) => a + b, 0) / l.length).toFixed(3), p95: +l[Math.floor(l.length * 0.95)].toFixed(3), max: +l[l.length - 1].toFixed(3), peor, llenos: llenos.size };
    }, { s, M, paso, giro: +(a.giro || 0), zoom: +(a.zoom || 0), fov: +(a.fov || 60), sombras: a.sombras === '1' });
    console.log(track, 's=' + s, JSON.stringify(r), `${((Date.now() - t0) / 1000).toFixed(1)} s`);
    if (r.peor.n > 0 && a.fotos !== '0') {   // el peor: la misma vista con el detalle de antes y el de después
      const u = await p.evaluate(() => Promise.all(__fotos.map(async (c) => { const b = new Uint8Array(await (await c.convertToBlob()).arrayBuffer()); let t = ''; for (let k = 0; k < b.length; k += 8192) t += String.fromCharCode(...b.subarray(k, k + 8192)); return btoa(t); })));
      u.forEach((x, i) => fs.writeFileSync(path.join(out, `${track}-${s}${a.giro ? '-giro' : a.zoom ? '-zoom' : ''}-${'ab'[i]}.png`), Buffer.from(x, 'base64')));
    }
  }
  if (errs.length) { code = 1; console.log('ERRORES:\n' + [...new Set(errs)].slice(0, 10).join('\n')); }
} catch (e) { code = 2; console.error(e); } finally { try { await b?.close(); } finally { srv?.close(); releaseGPU(); } }
process.exit(code);
