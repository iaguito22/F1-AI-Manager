// Vuelta entera en capturas: cada `step` metros, vista de TV (al borde, en alto) y a bordo. Una sola carga del juego.
//   node tools/nature/tour.mjs track=mount step=400 out=shots/tour [modes=tv,on] [from=0 to=9999]
//   vistas sueltas: views="x,y,z>x,y,z@fov;s:d:h>s:d:h@fov"   (h sobre el suelo de la pista; en x,y,z y puede ser +12 = sobre el terreno)
import fs from 'node:fs'; import path from 'node:path'; import { acquireGPU, releaseGPU, serve, launch } from '../lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; })), track = a.track || 'mount', out = a.out || 'shots/tour', [W, H] = (a.size || '1280x720').split('x').map(Number); fs.mkdirSync(out, { recursive: true });
await acquireGPU({}); const srv = await serve(), b = await launch({}); let code = 0;
try {
  const p = await b.newPage({ viewport: { width: W, height: H } }), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) errs.push(m.text()); if (a.log && m.type() === 'info') console.log(m.text()); });
  await p.goto(srv.url + '?' + new URLSearchParams({ track, autostart: a.start || 'RACE', laps: '10', wx: a.wx || 'dry', q: a.q || 'high' })); await p.waitForFunction(() => window.__app && window.__sim?.session, null, { timeout: 200000 }); await p.addStyleTag({ content: '#hud,.modal,#mgr{display:none!important}' });
  const L = await p.evaluate((t) => { for (let i = 0; i < t * 60; i++) __app.stepOnce(); __dir.setAuto(false); __dir.focus = __sim.cars[0]; window.__v = null; const u = __dir.update; __dir.update = function (...q) { if (!window.__v) return u.apply(this, q); const m = this.cam || this.camera, v = window.__v; m.position.set(...v.p); m.fov = v.f; m.updateProjectionMatrix(); m.lookAt(...v.l); }; return __app.T.L; }, +(a.t || 12)); if (a.eval) console.log('eval', JSON.stringify(await p.evaluate(a.eval)));
  const V = [];
  if (a.views) a.views.split(';').forEach((v, k) => { const [q, f] = v.split('@'), [x, y] = q.split('>'); V.push({ n: (a.name || 'v') + k, a: x, b: y, f: +(f || 50) }); });
  else for (let s = +(a.from || 0); s < Math.min(L, +(a.to || 1e9)); s += +(a.step || 400)) for (const m of (a.modes || 'tv,on').split(',')) { const n = String(Math.round(s)).padStart(4, '0'), sd = Math.round(s / 400) % 2 ? 1 : -1; V.push(m === 'tv' ? { n: n + '-tv', a: `${s}:b${sd}:8`, b: `${s + 90}:0:1`, f: 48 } : { n: n + '-on', a: `${s}:1:1.3`, b: `${s + 40}:0:1.1`, f: 62 }); }
  for (const v of V) {
    await p.evaluate(({ a, b, f }) => { const T = __app.T, P = [0, 0, 0], w = __world, pt = (t) => { if (t.includes(':')) { let [s, d, h] = t.split(':'); s = T.wrap(+s); if (d[0] === 'b') { const k = +d.slice(1); d = k * (w.barrier(s, k) + 3); } T.pos(s, +d, P); return [P[0], P[1] + +h, P[2]]; } const [x, y, z] = t.split(','); return [+x, y[0] === '+' ? w.groundY(+x, +z) + +y.slice(1) : +y, +z]; }; window.__v = { p: pt(a), l: pt(b), f }; const g = window.__v.p; if (b.includes(':') && a.includes('b')) g[1] = Math.max(g[1], w.groundY(g[0], g[2]) + 3); }, v);
    await p.waitForTimeout(+(a.wait || 260)); await p.screenshot({ path: path.join(out, v.n + '.jpg'), type: 'jpeg', quality: 88 });
  }
  console.log(V.length, 'vistas en', path.resolve(out)); if (errs.length) { code = 1; console.log('ERRORES', [...new Set(errs)].slice(0, 8).join('\n')); }
} catch (e) { code = 2; console.error(e); } finally { await b.close(); srv.close(); releaseGPU(); } process.exit(code);
