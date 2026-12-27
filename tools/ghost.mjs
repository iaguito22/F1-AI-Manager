// Fantasma de la mejor vuelta: ¿se ve en cada cámara? Dibuja el mismo instante con y sin él y cuenta los píxeles que cambian.
//   node tools/ghost.mjs track=gp start=Q1 [cam=wide,aerial,…] [gap=5] [q=high] [out=shots/ghost]
// gap: metros que se buscan entre el coche y el fantasma. Sale con 1 si falta en alguna cámara o si falla la activación.
import fs from 'node:fs'; import path from 'node:path';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return i < 0 ? [x, '1'] : [x.slice(0, i), x.slice(i + 1)]; }));
const out = a.out || 'shots/ghost', track = a.track || 'gp', start = a.start || 'Q1', [width, height] = (a.size || '1280x720').split('x').map(Number);
const cams = (a.cam || 'wide,aerial,track,heli').split(',');
fs.mkdirSync(out, { recursive: true });
await acquireGPU(); let srv, b, bad = 0;
try {
  srv = await serve(); b = await launch();
  const p = await b.newPage({ viewport: { width, height } }), errs = new Set();
  p.on('pageerror', (e) => errs.add(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) errs.add(m.text()); });
  await p.addInitScript(() => {   // el bucle lo mueve la prueba, fotograma a fotograma
    let st = 418; Math.random = () => ((st = (Math.imul(st, 1664525) + 1013904223) >>> 0) / 4294967296);
    const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { if (f.name === 'loop') { window.renderFrame = f; return 0; } return raf(f); };
  });
  await p.goto(srv.url + '?' + new URLSearchParams({ track, autostart: start, laps: '10', wx: a.wx || 'dry', q: a.q || 'high', seed: a.seed || '417' }));
  await p.waitForFunction(() => window.__app && window.__sim?.session && window.renderFrame, null, { timeout: 240000 });
  const found = await p.evaluate(({ gap }) => {
    const s = __sim, d = __dir, G = window.__ghost; __app.replay.auto = false; __app.setSpeed(1); d.setAuto(false);
    let t = performance.now(); window.F = (n = 1, draw = false) => { const R = __render, r = window.__draw ||= R.render; R.render = (...x) => { if (draw) return r(...x); }; while (n--) renderFrame(t += 1000 / 60); R.render = r; };
    const near = (c) => { if (s.t < 220 || !s.bestCP || c.lapKind !== 'push' || !c.lapClean || c.inPit || c.state !== 'track' || c.v < 40 || s.t - c.lapStart < 12 || s.t - c.lapStart > 60) return false; const g = G.at(s.t - c.lapStart); if (g == null || __app.T.inTunnel(c.s)) return false; const r = Math.abs(__app.T.rel(g, c.s)); return r > gap * 0.6 && r < gap * 1.5; };
    let c = null; for (let k = 0; k < 60 * 1500 && !c && !s.session.done; k++) { __app.stepOnce(); if (k % 6 === 0) c = s.cars.find(near); }
    if (!c) return null; d.setFocus(c); __app.setSpeed(0); return { car: c.code, t: +s.t.toFixed(1), s: Math.round(c.s) };
  }, { gap: +(a.gap || 5) });
  if (!found) throw Error('no hay vuelta lanzada con fantasma cerca'); console.log(track, start, JSON.stringify(found));
  for (const cam of cams) {
    const r = await p.evaluate((cam) => {
      const d = __dir, G = window.__ghost, cv = __renderer.domElement, m = G.mesh, T = __app.T;
      __app.ui.setTV(cam === "track"); d.setType(cam); if (cam === 'free') F(1);
      F(82); F(2, true);                       // el fundido termina con la simulación parada: todas ven el mismo punto
      const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; const g = o.getContext('2d', { willReadFrequently: true });
      const px = () => { g.drawImage(cv, 0, 0); return g.getImageData(0, 0, o.width, o.height).data; };
      F(1, true); const A = px(), url = o.toDataURL('image/png'), k = G.k, vis = m.visible;
      const z = m.children[0], S = [m, z].map((x) => x.layers.mask); m.layers.mask = z.layers.mask = 0; F(3, true); const B = px(); [m, z].forEach((x, i) => { x.layers.mask = S[i]; });
      const v = m.position.clone(); v.y += 0.5; const w = v.clone().project(d.cam), dist = v.distanceTo(d.cam.position), on = Math.abs(w.x) < 1 && Math.abs(w.y) < 1 && w.z < 1;
      // solo alrededor del fantasma: el grano y la hierba del resto no cuentan
      const R = Math.min(cv.width / 3, 5 * cv.height / (dist * 2 * Math.tan(d.cam.fov * Math.PI / 360))), X = (w.x + 1) / 2 * cv.width, Y = (1 - w.y) / 2 * cv.height; let n = 0, sum = 0;
      for (let y = Math.max(0, Y - R | 0); y < Math.min(cv.height, Y + R); y++) for (let x = Math.max(0, X - R | 0); x < Math.min(cv.width, X + R); x++) { const i = (y * cv.width + x) * 4, e = Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]); if (e > 24) { n++; sum += e; } }
      return { url, r: { cam, tv: __app.ui.tv, real: d.actualType, on, vis, k: +k.toFixed(2), dist: Math.round(dist), gap: +T.rel(__sim.cars[d.focus.i].s, T.wrap(G.at(__sim.t - d.focus.lapStart) ?? 0)).toFixed(1), px: n, media: n ? Math.round(sum / n) : 0, blocked: __world.losBlocked(d.cam.position, v), box: [X, Y, R].map(Math.round), size: [cv.width, cv.height] } };
    }, cam);
    const f = path.join(out, `${track}-${start}-${cam}.png`); fs.writeFileSync(f, Buffer.from(r.url.split(',')[1], 'base64'));
    const ok = r.r.vis && r.r.on && r.r.px > 40; if (!ok) bad++; console.log(ok ? 'bien ' : 'FALLA', JSON.stringify(r.r));
  }
  // activación: nada en vuelta anulada, boxes, enfriamiento o carrera; vuelve al ser válida; y cambiar de cámara no lo apaga
  const act = await p.evaluate(() => {
    const d = __dir, G = window.__ghost, c = d.focus, out = {}; __app.setSpeed(0); d.setType('wide'); F(90); out.valida = G.mesh.visible;
    const t = (k, v) => { const o = c[k]; c[k] = v; F(120); const r = !G.mesh.visible; c[k] = o; F(120); return r && G.mesh.visible; };
    out.anulada = t('lapClean', false); out.enfriando = t('lapKind', 'cool'); out.boxes = t('inPit', true);
    const id = __sim.session.id; __sim.session.id = 'RACE'; G.update(3); out.carrera = !G.mesh.visible; __sim.session.id = id; F(120);
    out.cambios = true; for (const x of ['aerial', 'track', 'wide', 'chase', 'wide', 'heli', 'wide']) { d.setType(x); for (let i = 0; i < 20; i++) { F(1); if (!G.mesh.visible) out.cambios = false; } }
    const z = G.mesh.children[0].material, mat = G.mesh.material;
    out.profundidad = z.depthTest && z.depthWrite && !z.colorWrite && mat.depthTest && !mat.depthWrite;
    // Verifica el tiempo de consulta incluso entre dos pasos de f?sica.
    const at = G.at;
    let elapsed = NaN;
    G.at = function (t) { elapsed = t; return at.call(this, t); };
    __app.ui.setTV(true);
    __app.setSpeed(1);
    out.reloj = true;
    for (let i = 0; i < 45; i++) {
      F();
      if (!G.mesh.visible || !Number.isFinite(elapsed) || Math.abs(elapsed - (d.renderTime - c.lapStart)) > 1e-8) out.reloj = false;
    }
    G.at = at;
    out.tv = __app.ui.tv && G.mesh.visible;
    return out;
  });
  console.log('activación', JSON.stringify(act)); for (const k in act) if (act[k] === false) { bad++; console.log('FALLA', k); }
  if (errs.size) { bad++; console.log('ERRORES:\n' + [...errs].slice(0, 10).join('\n')); }
} catch (e) { bad++; console.error(e); } finally { await b?.close(); srv?.close(); releaseGPU(); }
process.exit(bad ? 1 : 0);
